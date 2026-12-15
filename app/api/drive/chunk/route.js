import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { driverName } from '../../../../lib/storage';
import { openDriveUploadSession } from '../../../../lib/drive-upload-session';
import { uploadDriveChunk } from '../../../../lib/storage/drive';

export const maxDuration = 60;
const CHUNK_SIZE = 4 * 1024 * 1024;

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  if ((await driverName()) !== 'drive') return NextResponse.json({ error: 'NOT_DRIVE_MODE' }, { status: 400 });

  const session = openDriveUploadSession(req.headers.get('x-upload-token'));
  if (!session || session.userId !== String(user._id)) {
    return NextResponse.json({ error: 'INVALID_UPLOAD_SESSION' }, { status: 401 });
  }

  const startHeader = req.headers.get('x-chunk-start');
  const sizeHeader = req.headers.get('x-file-size');
  const start = Number(startHeader);
  const total = Number(sizeHeader);
  const folder = await getFolder(session.folderId);
  if (!folder || startHeader === null || sizeHeader === null || !Number.isSafeInteger(start) || !Number.isSafeInteger(total) || total !== session.size || start < 0 || start >= total) {
    return NextResponse.json({ error: 'INVALID_CHUNK' }, { status: 400 });
  }
  if (start !== total && start % CHUNK_SIZE !== 0) {
    return NextResponse.json({ error: 'INVALID_CHUNK_OFFSET' }, { status: 400 });
  }

  const tree = await loadTree();
  if (!canUpload(user, session.folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });

  const chunk = Buffer.from(await req.arrayBuffer());
  const expectedLength = Math.min(CHUNK_SIZE, total - start);
  if (chunk.byteLength !== expectedLength || chunk.byteLength > CHUNK_SIZE) {
    return NextResponse.json({ error: 'INVALID_CHUNK_SIZE' }, { status: 400 });
  }

  try {
    const result = await uploadDriveChunk({
      uploadUrl: session.uploadUrl,
      chunk,
      start,
      total,
      mimeType: session.mimeType,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('drive chunk upload failed', err);
    return NextResponse.json({ error: 'GOOGLE_UPLOAD_FAILED', detail: String(err.message || err) }, { status: 502 });
  }
}
