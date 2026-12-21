import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { getFolder, loadTree } from '../../../../lib/repo';
import { canUpload } from '../../../../lib/permissions';
import { getStorage } from '../../../../lib/storage';
import { resolveUploadFolderPath } from '../../../../lib/upload-folders';

export const maxDuration = 60;

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const folderId = String(body.folderId || '');
  const relativeDirectories = Array.isArray(body.relativeDirectories) ? body.relativeDirectories : [];
  if (relativeDirectories.length > 2000 || relativeDirectories.some((path) => typeof path !== 'string')) {
    return NextResponse.json({ error: 'INVALID_DIRECTORY_LIST' }, { status: 400 });
  }

  const [folder, tree] = await Promise.all([getFolder(folderId), loadTree()]);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 404 });
  if (!canUpload(user, folderId, tree)) return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });

  try {
    const storage = await getStorage();
    for (const relativeDirectory of relativeDirectories) {
      await resolveUploadFolderPath({ baseFolder: folder, relativeDirectory, user, storage });
    }
    return NextResponse.json({ ok: true, count: relativeDirectories.length });
  } catch (error) {
    console.error('upload directories failed', error);
    return NextResponse.json({ error: error.code || 'DIRECTORY_CREATE_FAILED' }, { status: error.status || 502 });
  }
}
