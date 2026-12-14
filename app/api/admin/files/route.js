import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { getFile, deleteFile, logActivity } from '../../../../lib/repo';
import { getStorage } from '../../../../lib/storage';

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const fileId = String(form.get('fileId') || '');
  const redirectTo = String(form.get('redirectTo') || '/admin/files');
  const file = await getFile(fileId);
  const url = new URL(redirectTo.startsWith('/') ? redirectTo : '/admin/files', req.url);

  if (!file) {
    url.searchParams.set('err', encodeURIComponent('File not found'));
    return NextResponse.redirect(url, 303);
  }

  try {
    const storage = await getStorage();
    await storage.remove(file.key);
  } catch (err) {
    console.error('storage remove failed', err);
    url.searchParams.set('err', encodeURIComponent('Could not remove the file from storage. Its record was kept; retry after storage is available.'));
    return NextResponse.redirect(url, 303);
  }
  await logActivity({ fileId: file._id, folderId: file.folderId, actor: admin, action: 'delete', detail: file.name });
  await deleteFile(fileId);
  url.searchParams.set('ok', encodeURIComponent(`"${file.name}" deleted`));
  return NextResponse.redirect(url, 303);
}
