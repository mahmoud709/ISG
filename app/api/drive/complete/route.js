import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree, insertFile, findFileByName, updateFile, logActivity } from '../../../../lib/repo';
import { getFileMeta } from '../../../../lib/storage/drive';
import { driverName } from '../../../../lib/storage';
import { openDriveUploadSession } from '../../../../lib/drive-upload-session';
import { canUpload } from '../../../../lib/permissions';
import { notifyFolderChange } from '../../../../lib/notify';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  if ((await driverName()) !== 'drive') return NextResponse.json({ error: 'NOT_DRIVE_MODE' }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const session = openDriveUploadSession(String(body.uploadToken || ''));
  if (!session || session.userId !== String(user._id)) return NextResponse.json({ error: 'INVALID_UPLOAD_SESSION' }, { status: 401 });

  const folderId = String(body.folderId || '');
  const driveFileId = String(body.driveFileId || '');
  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder || folderId !== session.folderId) return NextResponse.json({ error: 'FOLDER_MISMATCH' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });
  if (!driveFileId) return NextResponse.json({ error: 'MISSING_FILE_ID' }, { status: 400 });

  try {
    const uploaded = await getFileMeta(driveFileId);
    if (!uploaded || uploaded.trashed) return NextResponse.json({ error: 'DRIVE_FILE_NOT_FOUND' }, { status: 404 });
    if (uploaded.name !== session.name || Number(uploaded.size) !== session.size || !folder.driveKey || !uploaded.parents?.includes(folder.driveKey)) {
      return NextResponse.json({ error: 'DRIVE_UPLOAD_MISMATCH' }, { status: 400 });
    }

    const name = uploaded.name;
    const mimeType = uploaded.mimeType || session.mimeType || 'application/octet-stream';
    const size = Number(uploaded.size || 0);
    const existing = await findFileByName(folderId, name);
    if (existing?.driveUploadSessionId === session.sessionId && existing.key === driveFileId) {
      return NextResponse.json({ ok: true, id: existing._id, duplicate: true });
    }
    if (existing) {
      const updated = await updateFile(existing._id, {
        size,
        key: driveFileId,
        driveUploadSessionId: session.sessionId,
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
      driveUploadSessionId: session.sessionId,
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
  } catch (error) {
    console.error('drive upload completion failed', error);
    const status = error.status || (error.code === 'GOOGLE_REAUTH_REQUIRED' ? 503 : 502);
    return NextResponse.json({ error: error.code || 'DRIVE_UPLOAD_VERIFICATION_FAILED' }, { status });
  }
}
