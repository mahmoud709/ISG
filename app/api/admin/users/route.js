import { NextResponse } from 'next/server';
import { requireAdmin, hashPassword } from '../../../../lib/auth';
import { findUserByEmail, createUser, updateUser, deleteUser, getUser, logActivity } from '../../../../lib/repo';

function back(req, params) {
  const url = new URL('/admin/users', req.url);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, encodeURIComponent(v)));
  return NextResponse.redirect(url, 303);
}

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const action = String(form.get('action') || '');

  if (action === 'create') {
    const name = String(form.get('name') || '').trim();
    const email = String(form.get('email') || '').trim().toLowerCase();
    const password = String(form.get('password') || '');
    const jobTitle = String(form.get('jobTitle') || '').trim();
    const role = String(form.get('role') || 'employee') === 'admin' ? 'admin' : 'employee';

    if (!name || !email || password.length < 6) return back(req, { err: 'Enter a name, an email and a password of at least 6 characters' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return back(req, { err: 'Email is not valid. Example: ahmed@isg.ae' });
    if (await findUserByEmail(email)) return back(req, { err: 'taken' });

    const { salt, hash } = hashPassword(password);
    const created = await createUser({
      name, email, username: email.split('@')[0], jobTitle, role, salt, passwordHash: hash,
      active: true, createdAt: new Date(), createdBy: admin._id,
    });
    await logActivity({ actor: admin, action: 'user_create', detail: `${name} (${email})`, meta: { userId: created._id } });
    return back(req, { ok: `Account created for ${name}` });
  }

  const userId = String(form.get('userId') || '');
  const target = await getUser(userId);
  if (!target) return back(req, { err: 'User not found' });

  if (action === 'toggle') {
    if (target._id === admin._id) return back(req, { err: 'You cannot suspend your own account' });
    await updateUser(userId, { active: target.active === false });
    return back(req, { ok: 'Account status updated' });
  }

  if (action === 'reset') {
    const password = String(form.get('password') || '');
    if (password.length < 6) return back(req, { err: 'Password is too short. Use at least 6 characters.' });
    const { salt, hash } = hashPassword(password);
    await updateUser(userId, { salt, passwordHash: hash, passwordChangedAt: new Date(), authVersion: (target.authVersion || 0) + 1 });
    return back(req, { ok: 'Password changed' });
  }

  if (action === 'delete') {
    if (target._id === admin._id) return back(req, { err: 'You cannot delete your own account' });
    await deleteUser(userId);
    return back(req, { ok: 'Account deleted' });
  }

  return back(req, { err: 'Unknown action' });
}
