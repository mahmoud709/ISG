import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../lib/auth';
import { getFolder, loadTree, insertFile, findFileByName, updateFile, logActivity } from '../../../lib/repo';
import { canUpload } from '../../../lib/permissions';
import { getStorage } from '../../../lib/storage';
import { notifyFolderChange } from '../../../lib/notify';
import { resolveUploadFolderPath } from '../../../lib/upload-folders';

export const maxDuration = 60;

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  const form = await req.formData();
  const folderId = String(form.get('folderId') || '');
  const files = form.getAll('file').filter((f) => f && typeof f === 'object' && 'arrayBuffer' in f);
  const relativeDirectories = form.getAll('relativeDirectory').map((value) => String(value || ''));

  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });
  if (!files.length) return NextResponse.json({ error: 'NO_FILE' }, { status: 400 });

  const storage = await getStorage();
  const saved = [];

  for (const [index, file] of files.entries()) {
    const name = file.name || 'file';
    try {
      const targetFolder = await resolveUploadFolderPath({
        baseFolder: folder,
        relativeDirectory: relativeDirectories[index] || relativeDirectories[0] || '',
        user,
        storage,
      });
      const buffer = Buffer.from(await file.arrayBuffer());
      const stored = await storage.upload({ name, mimeType: file.type || 'application/octet-stream', buffer, folder: targetFolder });
      const existing = await findFileByName(targetFolder._id, name);
      if (existing) {
        const previousKey = existing.key;
        const updated = await updateFile(existing._id, {
          size: stored.size,
          key: stored.key,
          mimeType: file.type || 'application/octet-stream',
          version: (existing.version || 1) + 1,
          updatedBy: user._id,
          updatedByName: user.name || user.username,
          updatedAt: new Date(),
        });
        if (previousKey && previousKey !== stored.key) {
          try {
            await storage.remove(previousKey);
          } catch (cleanupError) {
            try {
              const { _id, ...previousRecord } = existing;
              await updateFile(existing._id, previousRecord);
              await storage.remove(stored.key);
            } catch (rollbackError) {
              console.error('replacement rollback failed', rollbackError);
            }
            throw new Error('Could not replace the stored file. The previous version was kept; try again later.');
          }
        }
        await logActivity({ fileId: existing._id, folderId: targetFolder._id, actor: user, action: 'upload', detail: name, meta: { version: updated.version } });
        await notifyFolderChange({ folderId: targetFolder._id, actor: user, kind: 'update', fileName: name, fileId: existing._id });
        saved.push(updated);
      } else {
        const record = await insertFile({
          name,
          mimeType: file.type || 'application/octet-stream',
          size: stored.size,
          key: stored.key,
          folderId: targetFolder._id,
          uploadedBy: user._id,
          uploadedByName: user.name || user.username,
          createdAt: new Date(),
          updatedBy: user._id,
          updatedByName: user.name || user.username,
          updatedAt: new Date(),
        });
        await logActivity({ fileId: record._id, folderId: targetFolder._id, actor: user, action: 'upload', detail: name, meta: { version: 1 } });
        await notifyFolderChange({ folderId: targetFolder._id, actor: user, kind: 'new', fileName: name, fileId: record._id });
        saved.push(record);
      }
    } catch (err) {
      console.error('upload failed', err);
      return NextResponse.json({
        error: err.code || 'UPLOAD_FAILED',
        detail: err.code || String(err.message || err),
      }, { status: err.status || 500 });
    }
  }

  return NextResponse.json({ ok: true, count: saved.length, files: saved.map((f) => ({ id: f._id, name: f.name, size: f.size })) });
}
