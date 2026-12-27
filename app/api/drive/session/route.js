import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { createUploadSession } from '../../../../lib/storage/drive';
import { driverName, getStorage } from '../../../../lib/storage';
import crypto from 'node:crypto';
import { sealDriveUploadSession } from '../../../../lib/drive-upload-session';
import { resolveUploadFolderPath } from '../../../../lib/upload-folders';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  if ((await driverName()) !== 'drive') return NextResponse.json({ error: 'NOT_DRIVE_MODE' }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const folderId = String(body.folderId || '');
  const name = String(body.name || '').trim();
  const mimeType = String(body.mimeType || 'application/octet-stream');
  const relativeDirectory = String(body.relativeDirectory || '');
  const size = Number(body.size);

  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 400 });
  if (!name || name.length > 255) return NextResponse.json({ error: 'INVALID_FILE_NAME' }, { status: 400 });
  if (mimeType.length > 255) return NextResponse.json({ error: 'INVALID_MIME_TYPE' }, { status: 400 });
  if (!Number.isSafeInteger(size) || size < 0) return NextResponse.json({ error: 'INVALID_FILE_SIZE' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });

  try {
    const storage = await getStorage();
    const targetFolder = await resolveUploadFolderPath({ baseFolder: folder, relativeDirectory, user, storage });
    const { uploadUrl } = await createUploadSession({ folder: targetFolder, name, mimeType, size });
    const uploadToken = sealDriveUploadSession({ uploadUrl, sessionId: crypto.randomUUID(), userId: String(user._id), folderId: targetFolder._id, name, mimeType, size, exp: Date.now() + 30 * 60 * 1000 });
    return NextResponse.json({ uploadToken, chunkSize: 4 * 1024 * 1024, folderId: targetFolder._id });
  } catch (err) {
    console.error('drive session failed', err);
    if (err.code === 'GOOGLE_REAUTH_REQUIRED') {
      return NextResponse.json({
        error: err.code,
        detail: 'Google Drive authorization expired or was revoked. Ask an administrator to reconnect the company account in Admin / Connect Google Drive, then retry.',
      }, { status: 503 });
    }
    return NextResponse.json({
      error: err.code || 'SESSION_FAILED',
      detail: err.code || String(err.message || err),
    }, { status: err.status || 502 });
  }
}
