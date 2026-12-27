import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../lib/auth';
import { getFolder, listAdmins, createNotifications, createAccessRequest } from '../../../lib/repo';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL('/login?err=expired', req.url), 303);

  const form = await req.formData();
  const folderId = String(form.get('folderId') || '');
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.redirect(new URL('/files?err=folder_missing', req.url), 303);

  const { created } = await createAccessRequest({ user, folder });
  if (created) {
    const admins = await listAdmins();
    await createNotifications(
      admins.map((admin) => ({
        userId: admin._id,
        type: 'request',
        title: `Access request: ${user.name || user.email}`,
        body: `${user.name || user.email} requested access to "${folder.name}".`,
        link: '/admin/requests',
        actorName: user.name || user.email,
      })),
    );
  }

  return NextResponse.redirect(new URL(`/files?folder=${folderId}&requested=1`, req.url), 303);
}
