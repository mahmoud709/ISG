import { NextResponse } from 'next/server';
import { getSessionUser, verifyPassword, hashPassword } from '../../../../lib/auth';
import { updateUser, logActivity } from '../../../../lib/repo';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL('/login', req.url), 303);

  const form = await req.formData();
  const current = String(form.get('current') || '');
  const password = String(form.get('password') || '');
  const confirm = String(form.get('confirm') || '');

  const back = (params) => {
    const url = new URL('/account', req.url);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, encodeURIComponent(v)));
    return NextResponse.redirect(url, 303);
  };

  if (!verifyPassword(current, user.salt, user.passwordHash)) {
    return back({ err: 'Your current password is not correct.' });
  }
  if (password.length < 6) return back({ err: 'The new password must be at least 6 characters.' });
  if (password !== confirm) return back({ err: 'The two new passwords do not match.' });
  if (password === current) return back({ err: 'The new password must be different from the current one.' });

  const { salt, hash } = hashPassword(password);
  await updateUser(user._id, { salt, passwordHash: hash, passwordChangedAt: new Date(), authVersion: (user.authVersion || 0) + 1 });
  await logActivity({ actor: user, action: 'password_change', detail: 'Changed their own password', meta: { self: true } });

  return back({ ok: 'Your password has been changed.' });
}
