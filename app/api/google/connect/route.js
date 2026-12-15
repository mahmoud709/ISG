import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { googleConfig, isConfigured } from '../../../../lib/google';
import { requireAdmin } from '../../../../lib/auth';

export async function GET(req) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }
  if (!isConfigured()) {
    const url = new URL('/admin/google', req.url);
    url.searchParams.set('err', encodeURIComponent('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.'));
    return NextResponse.redirect(url, 303);
  }
  const cfg = googleConfig();
  const state = crypto.randomBytes(16).toString('hex');
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly openid email');
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', state);

  const res = NextResponse.redirect(authUrl.toString(), 303);
  res.cookies.set({ name: 'oauth_state', value: state, httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 });
  return res;
}
