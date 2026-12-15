import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { googleConfig, saveConnection } from '../../../../lib/google';

function emailFromIdToken(idToken) {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
    return payload.email || null;
  } catch {
    return null;
  }
}

export async function GET(req) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const denied = url.searchParams.get('error');
  const jar = await cookies();
  const expectedState = jar.get('oauth_state')?.value;

  const fail = (msg) => {
    const target = new URL('/admin/google', req.url);
    target.searchParams.set('err', encodeURIComponent(msg));
    return NextResponse.redirect(target, 303);
  };

  if (denied) return fail('You cancelled the Google consent');
  if (!code) return fail('Google did not return an authorization code');
  if (!state || state !== expectedState) return fail('State check did not match. Try again.');

  const cfg = googleConfig();
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    console.error('token exchange failed', await tokenRes.text());
    return fail(`Token exchange with Google failed (${tokenRes.status})`);
  }

  const tokens = await tokenRes.json();
  if (!tokens.refresh_token) return fail("Google did not return a refresh token. Remove the app access from the Google account and try again.");

  await saveConnection({
    refreshToken: tokens.refresh_token,
    email: tokens.id_token ? emailFromIdToken(tokens.id_token) : null,
    accessToken: tokens.access_token,
    scopes: tokens.scope,
  });

  const res = NextResponse.redirect(new URL(`/admin/google?ok=${encodeURIComponent('Google account connected')}`, req.url), 303);
  res.cookies.set({ name: 'oauth_state', value: '', path: '/', maxAge: 0 });
  return res;
}
