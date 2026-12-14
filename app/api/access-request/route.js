import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../lib/auth';
import { getFolder, listAdmins, createNotifications } from '../../../lib/repo';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL('/login?err=expired', req.url), 303);

  const form = await req.formData();
  const folderId = String(form.get('folderId') || '');
  const folder = await getFolder(folderId);
  if (!folder) return NextResponse.redirect(new URL('/files?err=folder_missing', req.url), 303);

  const admins = await listAdmins();
  await createNotifications(
    admins.map((admin) => ({
      userId: admin._id,
      type: 'request',
      title: `Access request: ${user.name || user.email}`,
      body: `${user.name || user.email} is requesting access to "${folder.name}". You can grant it from the folder page.`,
      link: `/admin/folders/${folder._id}`,
      actorName: user.name || user.email,
    })),
  );

  return NextResponse.redirect(new URL(`/files?folder=${folderId}&requested=1`, req.url), 303);
}
