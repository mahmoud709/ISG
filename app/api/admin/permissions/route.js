import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { getFolder, listUsers, setPermission, clearPermission, logActivity } from '../../../../lib/repo';
import { isLevel } from '../../../../lib/permissions';

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const folderId = String(form.get('folderId') || '');
  const folder = await getFolder(folderId);
  if (!folder) {
    const url = new URL('/admin/folders', req.url);
    url.searchParams.set('err', encodeURIComponent('Folder not found'));
    return NextResponse.redirect(url, 303);
  }

  const users = await listUsers();
  const changed = [];
  for (const user of users) {
    const key = `perm_${user._id}`;
    if (!form.has(key)) continue;
    const value = String(form.get(key) || 'inherit');
    if (value === 'inherit') {
      await clearPermission(folderId, user._id);
      changed.push({ userId: user._id, name: user.name, level: 'inherit' });
      continue;
    }
    if (!isLevel(value) || value === 'admin') continue; // 'admin' is the system role, not a grant
    await setPermission(folderId, user._id, value, user.name);
    changed.push({ userId: user._id, name: user.name, level: value });
  }
  await logActivity({
    folderId,
    actor: admin,
    action: 'folder_share',
    detail: `${folder.name} — ${changed.length} change(s)`,
    meta: { grants: changed },
  });

  const url = new URL(`/admin/folders/${folderId}`, req.url);
  url.searchParams.set('ok', encodeURIComponent(`Permissions updated for "${folder.name}"`));
  return NextResponse.redirect(url, 303);
}
