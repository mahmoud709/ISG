import { NextResponse } from 'next/server';
import { findLoginUser, verifyPassword, tokenFor, sessionCookie, SESSION_MAX_AGE, REMEMBER_MAX_AGE } from '../../../lib/auth';

export async function POST(req) {
  const form = await req.formData();
  const email = String(form.get('email') || '').trim();
  const remember = String(form.get('remember') || '') === '1';
  const password = String(form.get('password') || '');

  if (!email || !password) {
    return NextResponse.redirect(new URL('/login?err=missing', req.url), 303);
  }

  const user = await findLoginUser(email);
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return NextResponse.redirect(new URL(`/login?err=invalid&email=${encodeURIComponent(email)}`, req.url), 303);
  }
  if (user.active === false) {
    return NextResponse.redirect(new URL('/login?err=disabled', req.url), 303);
  }

  const res = NextResponse.redirect(new URL(user.role === 'admin' ? '/admin' : '/files', req.url), 303);
  const maxAge = remember ? REMEMBER_MAX_AGE : SESSION_MAX_AGE;
  const cookie = sessionCookie(tokenFor(user, maxAge), maxAge);
  // A checked device keeps a signed, HttpOnly session for one year.
  // Unchecked sessions remain browser-session cookies with a seven-day token expiry.
  res.cookies.set(remember ? cookie : { ...cookie, maxAge: undefined, expires: undefined });
  return res;
}
