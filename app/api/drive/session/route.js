import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { createUploadSession } from '../../../../lib/storage/drive';
import { driverName } from '../../../../lib/storage';
import { sealDriveUploadSession } from '../../../../lib/drive-upload-session';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  if ((await driverName()) !== 'drive') return NextResponse.json({ error: 'NOT_DRIVE_MODE' }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const folderId = String(body.folderId || '');
  const name = String(body.name || 'file');
  const mimeType = String(body.mimeType || 'application/octet-stream');
  const size = Number(body.size);

  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 400 });
  if (!Number.isSafeInteger(size) || size < 0) return NextResponse.json({ error: 'INVALID_FILE_SIZE' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });

  try {
    const { uploadUrl } = await createUploadSession({ folder, name, mimeType, size });
    const uploadToken = sealDriveUploadSession({ uploadUrl, userId: String(user._id), folderId, name, mimeType, size, exp: Date.now() + 30 * 60 * 1000 });
    return NextResponse.json({ uploadToken, chunkSize: 4 * 1024 * 1024 });
  } catch (err) {
    console.error('drive session failed', err);
    return NextResponse.json({ error: 'SESSION_FAILED', detail: String(err.message || err) }, { status: 502 });
  }
}
