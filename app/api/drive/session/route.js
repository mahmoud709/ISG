import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { createUploadSession } from '../../../../lib/storage/drive';
import { driverName } from '../../../../lib/storage';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  if ((await driverName()) !== 'drive') return NextResponse.json({ error: 'NOT_DRIVE_MODE' }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const folderId = String(body.folderId || '');
  const name = String(body.name || 'file');
  const mimeType = String(body.mimeType || 'application/octet-stream');

  const tree = await loadTree();
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 400 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });

  try {
    const { uploadUrl } = await createUploadSession({ folder, name, mimeType });
    return NextResponse.json({ uploadUrl });
  } catch (err) {
    console.error('drive session failed', err);
    return NextResponse.json({ error: 'SESSION_FAILED', detail: String(err.message || err) }, { status: 502 });
  }
}
