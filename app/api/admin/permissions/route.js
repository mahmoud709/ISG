import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { getFolder, listUsers, listPermissions, setPermission, clearPermission, logActivity } from '../../../../lib/repo';
import { isLevel, normalizeLevel } from '../../../../lib/permissions';

export async function POST(req) {
  const wantsJson = req.headers.get('accept')?.includes('application/json');
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return wantsJson
      ? NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
      : NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const folderId = String(form.get('folderId') || '');
  const folder = await getFolder(folderId);
  if (!folder) {
    if (wantsJson) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 404 });
    const url = new URL('/admin/folders', req.url);
    url.searchParams.set('err', encodeURIComponent('Folder not found'));
    return NextResponse.redirect(url, 303);
  }

  const [users, permissions] = await Promise.all([listUsers(), listPermissions()]);
  const current = new Map(permissions.filter((row) => row.folderId === folderId).map((row) => [row.userId, row]));
  const changed = [];
  const writes = [];
  for (const user of users) {
    const key = `perm_${user._id}`;
    if (!form.has(key)) continue;
    const value = String(form.get(key) || 'inherit');
    const existing = current.get(user._id);
    if (value === 'inherit') {
      if (!existing) continue;
      writes.push(clearPermission(folderId, user._id));
      changed.push({ userId: user._id, name: user.name, level: 'inherit' });
      continue;
    }
    if (!isLevel(value) || value === 'admin' || normalizeLevel(existing) === value) continue;
    writes.push(setPermission(folderId, user._id, value, user.name));
    changed.push({ userId: user._id, name: user.name, level: value });
  }
  await Promise.all(writes);
  if (changed.length) {
    await logActivity({
      folderId,
      actor: admin,
      action: 'folder_share',
      detail: `${folder.name} ??? ${changed.length} change(s)`,
      meta: { grants: changed },
    });
  }

  if (wantsJson) return NextResponse.json({ ok: true, message: `Permissions saved for ${folder.name}.` });

  const url = new URL(`/admin/folders/${folderId}`, req.url);
  url.searchParams.set('ok', encodeURIComponent(`Permissions updated for "${folder.name}"`));
  return NextResponse.redirect(url, 303);
}
