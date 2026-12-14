import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../../lib/auth';
import { getFile, loadTree, updateFile, logActivity } from '../../../../../lib/repo';
import { canEdit } from '../../../../../lib/permissions';
import { notifyFolderChange } from '../../../../../lib/notify';

export async function POST(req, { params }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL('/login', req.url), 303);

  const { id } = await params;
  const form = await req.formData();
  const name = String(form.get('name') || '').trim();
  const [file, tree] = await Promise.all([getFile(id), loadTree()]);

  if (!file || !canEdit(user, file.folderId, tree)) {
    const url = new URL(file ? `/files/${id}` : '/files', req.url);
    url.searchParams.set('err', encodeURIComponent('You do not have permission to edit this file'));
    return NextResponse.redirect(url, 303);
  }
  if (!name) {
    const url = new URL(`/files/${id}`, req.url);
    url.searchParams.set('err', encodeURIComponent('Enter a name for the file'));
    return NextResponse.redirect(url, 303);
  }

  const previous = file.name;
  await updateFile(id, { name, updatedBy: user._id, updatedByName: user.name || user.username, updatedAt: new Date() });
  await logActivity({ fileId: id, folderId: file.folderId, actor: user, action: 'rename', detail: name, meta: { previous } });
  await notifyFolderChange({ folderId: file.folderId, actor: user, kind: 'update', fileName: name, fileId: id });

  const url = new URL(`/files/${id}`, req.url);
  url.searchParams.set('ok', encodeURIComponent('File renamed'));
  return NextResponse.redirect(url, 303);
}
