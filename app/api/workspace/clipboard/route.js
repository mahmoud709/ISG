import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import {
  createFolder, deleteFile, deleteFolders, getFile, insertFile, listFiles,
  loadTree, logActivity, updateFile, updateFolder,
} from '../../../../lib/repo';
import {
  canDownload, canEdit, canManage, canUpload, canView, descendantIds,
} from '../../../../lib/permissions';
import { getStorage } from '../../../../lib/storage';
import { notifyFolderChange } from '../../../../lib/notify';

export const maxDuration = 60;

function copiedName(name, existing) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = `${base} (copy)${extension}`;
  let number = 2;
  while (existing.has(candidate.toLocaleLowerCase())) candidate = `${base} (copy ${number++})${extension}`;
  return candidate;
}

function fail(error, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return fail('UNAUTHENTICATED', 401);
  const body = await req.json().catch(() => ({}));
  const { action, kind, id } = body;
  const destinationId = String(body.destinationFolderId || '');
  if (!['copy', 'cut'].includes(action) || !['file', 'folder'].includes(kind) || !id || !destinationId) return fail('INVALID_CLIPBOARD_ACTION');

  const tree = await loadTree();
  const destination = tree.folders.find((folder) => folder._id === destinationId);
  if (!destination) return fail('DESTINATION_NOT_FOUND', 404);
  const storage = await getStorage();
  const now = new Date();

  if (kind === 'file') {
    const source = await getFile(String(id));
    if (!source) return fail('FILE_NOT_FOUND', 404);
    const sourceFolder = tree.folders.find((folder) => folder._id === source.folderId);
    if (!sourceFolder) return fail('SOURCE_FOLDER_NOT_FOUND', 404);
    if (action === 'copy') {
      if (!canDownload(user, source.folderId, tree) || !canUpload(user, destinationId, tree)) return fail('NO_PERMISSION', 403);
      const inUse = new Set((await listFiles({ folderId: destinationId })).map((file) => file.name.toLocaleLowerCase()));
      const name = copiedName(source.name, inUse);
      let stored;
      let createdRecordId = null;
      try {
        stored = await storage.copy(source.key, { name, folder: destination });
        const record = await insertFile({
          name,
          mimeType: stored.mimeType || source.mimeType,
          size: stored.size ?? source.size,
          key: stored.key,
          folderId: destinationId,
          uploadedBy: user._id,
          uploadedByName: user.name || user.username,
          createdAt: now,
          updatedBy: user._id,
          updatedByName: user.name || user.username,
          updatedAt: now,
          version: 1,
          copiedFrom: source._id,
        });
        createdRecordId = record._id;
        await logActivity({ fileId: record._id, folderId: destinationId, actor: user, action: 'copy', detail: record.name, meta: { sourceFileId: source._id } });
        await notifyFolderChange({ folderId: destinationId, actor: user, kind: 'new', fileName: record.name, fileId: record._id });
        return NextResponse.json({ ok: true, item: { id: record._id, name: record.name } });
      } catch (error) {
        if (createdRecordId) await deleteFile(createdRecordId).catch(() => {});
        if (stored?.key) await storage.remove(stored.key).catch(() => {});
        console.error('file copy failed', error);
        return fail('COPY_FAILED', 502);
      }
    }

    if (!canEdit(user, source.folderId, tree) || !canUpload(user, destinationId, tree)) return fail('NO_PERMISSION', 403);
    if (source.folderId === destinationId) return fail('ALREADY_IN_THIS_FOLDER');
    let databaseMoved = false;
    try {
      await storage.moveFile(source.key, { fromFolder: sourceFolder, toFolder: destination });
      const moved = await updateFile(source._id, {
        folderId: destinationId,
        updatedBy: user._id,
        updatedByName: user.name || user.username,
        updatedAt: now,
      });
      databaseMoved = true;
      await logActivity({ fileId: source._id, folderId: destinationId, actor: user, action: 'move', detail: source.name, meta: { fromFolderId: source.folderId } });
      await notifyFolderChange({ folderId: destinationId, actor: user, kind: 'new', fileName: source.name, fileId: source._id });
      return NextResponse.json({ ok: true, item: { id: moved._id, name: moved.name } });
    } catch (error) {
      try {
        if (databaseMoved) await updateFile(source._id, { folderId: source.folderId, updatedBy: user._id, updatedByName: user.name || user.username });
        await storage.moveFile(source.key, { fromFolder: destination, toFolder: sourceFolder });
      } catch {}
      console.error('file move failed', error);
      return fail('MOVE_FAILED', 502);
    }
  }

  const sourceFolder = tree.folders.find((folder) => folder._id === String(id));
  if (!sourceFolder) return fail('FOLDER_NOT_FOUND', 404);
  const descendants = descendantIds(tree, sourceFolder._id);
  if (destinationId === sourceFolder._id || descendants.includes(destinationId)) return fail('CANNOT_MOVE_FOLDER_INSIDE_ITSELF');
  if (!canManage(user, sourceFolder._id, tree) || !canManage(user, destinationId, tree)) return fail('NO_PERMISSION', 403);
  const subtreeIds = [sourceFolder._id, ...descendants];
  const subtree = [sourceFolder, ...descendants.map((folderId) => tree.folders.find((folder) => folder._id === folderId)).filter(Boolean)];

  if (action === 'cut') {
    if (subtree.some((folder) => !canManage(user, folder._id, tree))) return fail('NO_PERMISSION', 403);
    const files = await listFiles({ folderIds: subtreeIds });
    if (files.some((file) => !canEdit(user, file.folderId, tree))) return fail('NO_PERMISSION', 403);
    const oldParent = sourceFolder.parentId ? tree.folders.find((folder) => folder._id === sourceFolder.parentId) : null;
    let sourceDriveKey = sourceFolder.driveKey;
    let databaseMoved = false;
    try {
      if (storage.driver === 'drive') {
        if (!sourceDriveKey) {
          sourceDriveKey = await storage.createFolder(sourceFolder);
          await updateFolder(sourceFolder._id, { driveKey: sourceDriveKey });
        }
        await storage.moveFolder(sourceDriveKey, { fromFolder: oldParent, toFolder: destination });
      }
      await updateFolder(sourceFolder._id, { parentId: destinationId, updatedAt: now, updatedBy: user._id });
      databaseMoved = true;
      await logActivity({ folderId: destinationId, actor: user, action: 'folder_move', detail: sourceFolder.name, meta: { fromFolderId: sourceFolder.parentId || null, folderId: sourceFolder._id } });
      return NextResponse.json({ ok: true, item: { id: sourceFolder._id, name: sourceFolder.name } });
    } catch (error) {
      try {
        if (databaseMoved) await updateFolder(sourceFolder._id, { parentId: sourceFolder.parentId || null });
        if (storage.driver === 'drive' && sourceDriveKey) await storage.moveFolder(sourceDriveKey, { fromFolder: destination, toFolder: oldParent });
      } catch {}
      console.error('folder move failed', error);
      return fail('MOVE_FAILED', 502);
    }
  }

  const included = new Set();
  for (const folder of subtree) {
    if (folder._id === sourceFolder._id) included.add(folder._id);
    else if (included.has(folder.parentId) && canView(user, folder._id, tree)) included.add(folder._id);
  }
  const includedFolders = subtree.filter((folder) => included.has(folder._id));
  const copies = new Map();
  const createdFolderIds = [];
  const createdStorageKeys = [];
  const createdDriveFolderKeys = [];
  const createdFileIds = [];
  const copiedRecords = [];
  try {
    for (const folder of includedFolders) {
      const parentId = folder._id === sourceFolder._id ? destinationId : copies.get(folder.parentId)?._id;
      const clone = await createFolder({ name: folder.name, parentId, description: folder.description || '', createdAt: now, copiedFrom: folder._id });
      copies.set(folder._id, clone);
      createdFolderIds.push(clone._id);
      if (storage.driver === 'drive') {
        const key = await storage.createFolder(clone);
        await updateFolder(clone._id, { driveKey: key });
        clone.driveKey = key;
        createdDriveFolderKeys.push(key);
      }
    }

    const sourceFiles = await listFiles({ folderIds: [...included] });
    for (const file of sourceFiles) {
      if (!canDownload(user, file.folderId, tree)) continue;
      const targetFolder = copies.get(file.folderId);
      if (!targetFolder) continue;
      const stored = await storage.copy(file.key, { name: file.name, folder: targetFolder });
      createdStorageKeys.push(stored.key);
      const clone = await insertFile({
        name: file.name,
        mimeType: stored.mimeType || file.mimeType,
        size: stored.size ?? file.size,
        key: stored.key,
        folderId: targetFolder._id,
        uploadedBy: user._id,
        uploadedByName: user.name || user.username,
        createdAt: now,
        updatedBy: user._id,
        updatedByName: user.name || user.username,
        updatedAt: now,
        version: 1,
        copiedFrom: file._id,
      });
      createdFileIds.push(clone._id);
      copiedRecords.push({ folderId: targetFolder._id, fileName: clone.name, fileId: clone._id });
      await logActivity({ fileId: clone._id, folderId: targetFolder._id, actor: user, action: 'copy', detail: clone.name, meta: { sourceFileId: file._id } });
    }
    await logActivity({ folderId: destinationId, actor: user, action: 'folder_copy', detail: sourceFolder.name, meta: { sourceFolderId: sourceFolder._id } });
    for (const record of copiedRecords) await notifyFolderChange({ ...record, actor: user, kind: 'new' });
    return NextResponse.json({ ok: true, item: { name: sourceFolder.name } });
  } catch (error) {
    for (const key of createdStorageKeys) await storage.remove(key).catch(() => {});
    for (const key of createdDriveFolderKeys) await storage.removeFolder(key).catch(() => {});
    for (const fileId of createdFileIds) await deleteFile(fileId).catch(() => {});
    if (createdFolderIds.length) await deleteFolders(createdFolderIds).catch(() => {});
    console.error('folder copy failed', error);
    return fail('COPY_FAILED', 502);
  }
}
