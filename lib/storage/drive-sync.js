import { connection } from '../google';
import {
  createFolder,
  findFileByKey,
  findFolderByDriveKey,
  insertFile,
  listFolders,
  logActivity,
  updateFile,
  updateFolder,
} from '../repo';
import { notifyFolderChange } from '../notify';
import { driverName } from './index';
import { getDriveRootId, listDriveChildren } from './drive';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const SYSTEM_ACTOR = { _id: 'google-drive-sync', name: 'Google Drive' };
const MAX_FOLDERS_PER_RUN = 5000;

export async function syncDriveFiles() {
  const conn = await connection();
  if (!conn.connected) throw new Error('GOOGLE_NOT_CONNECTED');
  if (!conn.driveReadEnabled) throw new Error('DRIVE_READ_SCOPE_REQUIRED');
  if ((await driverName()) !== 'drive') throw new Error('STORAGE_NOT_DRIVE_MODE');

  const rootDriveId = await getDriveRootId();
  const knownFolders = await listFolders();
  const folderByDriveKey = new Map(knownFolders.filter((folder) => folder.driveKey).map((folder) => [folder.driveKey, folder]));
  const queue = [{ driveId: rootDriveId, portalFolderId: null }];
  const visited = new Set();
  const result = { foldersCreated: 0, filesCreated: 0, filesUpdated: 0, skippedGoogleFiles: 0, skippedRootFiles: 0 };

  while (queue.length) {
    const current = queue.shift();
    if (visited.has(current.driveId)) continue;
    visited.add(current.driveId);
    if (visited.size > MAX_FOLDERS_PER_RUN) throw new Error('DRIVE_SYNC_FOLDER_LIMIT');

    const children = await listDriveChildren(current.driveId);
    for (const item of children) {
      if (!item.id || !item.name) continue;
      if (item.mimeType === FOLDER_MIME) {
        let folder = folderByDriveKey.get(item.id) || await findFolderByDriveKey(item.id);
        if (!folder) {
          folder = knownFolders.find((candidate) =>
            !candidate.driveKey && candidate.name === item.name && (candidate.parentId || null) === (current.portalFolderId || null),
          ) || null;
          if (folder) {
            await updateFolder(folder._id, { driveKey: item.id });
            folder = { ...folder, driveKey: item.id };
            folderByDriveKey.set(item.id, folder);
          }
        }
        if (folder) {
          const patch = {};
          if (folder.name !== item.name) patch.name = item.name;
          if ((folder.parentId || null) !== (current.portalFolderId || null)) patch.parentId = current.portalFolderId || null;
          if (Object.keys(patch).length) await updateFolder(folder._id, patch);
          folder = { ...folder, ...patch };
        } else {
          folder = await createFolder({
            name: item.name,
            parentId: current.portalFolderId || null,
            driveKey: item.id,
            createdAt: item.createdTime ? new Date(item.createdTime) : new Date(),
          });
          folderByDriveKey.set(item.id, folder);
          result.foldersCreated += 1;
        }
        queue.push({ driveId: item.id, portalFolderId: folder._id });
        continue;
      }

      if (!current.portalFolderId) {
        result.skippedRootFiles += 1;
        continue;
      }

      if (item.mimeType === SHORTCUT_MIME || item.mimeType?.startsWith('application/vnd.google-apps.')) {
        result.skippedGoogleFiles += 1;
        continue;
      }

      const size = Number(item.size) || 0;
      const modifiedTime = item.modifiedTime || null;
      const existing = await findFileByKey(item.id);
      if (existing) {
        const metadataChanged =
          existing.name !== item.name ||
          existing.mimeType !== item.mimeType ||
          Number(existing.size || 0) !== size ||
          existing.folderId !== current.portalFolderId;
        const externallyChanged = Boolean(existing.driveModifiedTime && modifiedTime && existing.driveModifiedTime !== modifiedTime);
        const changed = metadataChanged || externallyChanged;
        const patch = {
          name: item.name,
          mimeType: item.mimeType || 'application/octet-stream',
          size,
          folderId: current.portalFolderId,
          driveModifiedTime: modifiedTime || existing.driveModifiedTime || null,
        };
        if (changed) {
          patch.version = (existing.version || 1) + 1;
          patch.updatedBy = SYSTEM_ACTOR._id;
          patch.updatedByName = SYSTEM_ACTOR.name;
          patch.updatedAt = new Date();
        }
        await updateFile(existing._id, patch);
        if (changed) {
          await logActivity({
            fileId: existing._id,
            folderId: current.portalFolderId,
            actor: SYSTEM_ACTOR,
            action: 'update',
            detail: item.name,
            meta: { source: 'google_drive_sync', driveFileId: item.id },
          });
          await notifyFolderChange({
            folderId: current.portalFolderId,
            actor: SYSTEM_ACTOR,
            kind: 'update',
            fileName: item.name,
            fileId: existing._id,
          });
          result.filesUpdated += 1;
        }
        continue;
      }

      const timestamp = modifiedTime ? new Date(modifiedTime) : new Date();
      const record = await insertFile({
        name: item.name,
        mimeType: item.mimeType || 'application/octet-stream',
        size,
        key: item.id,
        folderId: current.portalFolderId,
        uploadedBy: SYSTEM_ACTOR._id,
        uploadedByName: SYSTEM_ACTOR.name,
        createdAt: item.createdTime ? new Date(item.createdTime) : timestamp,
        updatedBy: SYSTEM_ACTOR._id,
        updatedByName: SYSTEM_ACTOR.name,
        updatedAt: timestamp,
        driveModifiedTime: modifiedTime,
      });
      await logActivity({
        fileId: record._id,
        folderId: current.portalFolderId,
        actor: SYSTEM_ACTOR,
        action: 'upload',
        detail: item.name,
        meta: { source: 'google_drive_sync', driveFileId: item.id },
      });
      await notifyFolderChange({
        folderId: current.portalFolderId,
        actor: SYSTEM_ACTOR,
        kind: 'new',
        fileName: item.name,
        fileId: record._id,
      });
      result.filesCreated += 1;
    }
  }

  return { ...result, foldersScanned: visited.size };
}
