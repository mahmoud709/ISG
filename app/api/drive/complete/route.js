import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree, insertFile, findFileByName, updateFile, logActivity } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { notifyFolderChange } from '../../../../lib/notify';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const folderId = String(body.folderId || '');
  const driveFileId = String(body.driveFileId || '');
  const name = String(body.name || 'file');
  const mimeType = String(body.mimeType || 'application/octet-stream');
  const size = Number(body.size || 0);

  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });
  if (!driveFileId) return NextResponse.json({ error: 'MISSING_FILE_ID' }, { status: 400 });

  const existing = await findFileByName(folderId, name);
  if (existing) {
    const updated = await updateFile(existing._id, {
      size,
      key: driveFileId,
      mimeType,
      version: (existing.version || 1) + 1,
      updatedBy: user._id,
      updatedByName: user.name || user.username,
      updatedAt: new Date(),
    });
    await logActivity({ fileId: existing._id, folderId, actor: user, action: 'upload', detail: name, meta: { version: updated.version } });
    await notifyFolderChange({ folderId, actor: user, kind: 'update', fileName: name, fileId: existing._id });
    return NextResponse.json({ ok: true, id: updated._id });
  }

  const record = await insertFile({
    name,
    mimeType,
    size,
    key: driveFileId,
    folderId,
    uploadedBy: user._id,
    uploadedByName: user.name || user.username,
    createdAt: new Date(),
    updatedBy: user._id,
    updatedByName: user.name || user.username,
    updatedAt: new Date(),
  });
  await logActivity({ fileId: record._id, folderId, actor: user, action: 'upload', detail: name, meta: { version: 1 } });
  await notifyFolderChange({ folderId, actor: user, kind: 'new', fileName: name, fileId: record._id });
  return NextResponse.json({ ok: true, id: record._id });
}
