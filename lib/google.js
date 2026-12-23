import crypto from 'node:crypto';
import { getSettings, saveGoogleConnection } from './repo';

const KEY = crypto.createHash('sha256').update(process.env.SESSION_SECRET || 'isg-dev-secret-change-me').digest();

export function encrypt(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}

export function decrypt(payload) {
  if (!payload) return null;
  try {
    const [ivB64, tagB64, dataB64] = payload.split('.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function googleConfig() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/google/callback',
  };
}

export function isConfigured() {
  const c = googleConfig();
  return Boolean(c.clientId && c.clientSecret);
}

export async function connection() {
  const { google } = await getSettings();
  return {
    connected: Boolean(google?.refreshTokenEnc),
    email: google?.email || null,
    connectedAt: google?.connectedAt || null,
    rootFolderId: google?.rootFolderId || null,
    driveReadEnabled: String(google?.scopes || '').split(/\s+/).includes('https://www.googleapis.com/auth/drive.readonly'),
  };
}

export async function saveConnection({ refreshToken, email, accessToken, scopes }) {
  const { google } = await getSettings();
  const next = { ...(google || {}) };
  if (refreshToken) next.refreshTokenEnc = encrypt(refreshToken);
  if (email) next.email = email;
  if (accessToken) next.accessTokenEnc = encrypt(accessToken);
  if (scopes) next.scopes = Array.isArray(scopes) ? scopes.join(' ') : String(scopes);
  next.connectedAt = new Date().toISOString();
  await saveGoogleConnection(next);
  tokenCache = null;
}

export async function disconnect() {
  await saveGoogleConnection({});
  tokenCache = null;
}

let tokenCache = null;

export async function getAccessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const { google } = await getSettings();
  const refreshToken = decrypt(google?.refreshTokenEnc);
  if (!refreshToken) throw new Error('GOOGLE_NOT_CONNECTED');
  const cfg = googleConfig();
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    let error = null;
    try { error = JSON.parse(body); } catch {}
    if (error?.error === 'invalid_grant') {
      const authError = new Error('GOOGLE_REAUTH_REQUIRED');
      authError.code = 'GOOGLE_REAUTH_REQUIRED';
      throw authError;
    }
    throw new Error(`GOOGLE_TOKEN_FAILED: ${res.status} ${body.slice(0, 300)}`);
  }
  const json = await res.json();
  tokenCache = { token: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

export function clearTokenCache() {
  tokenCache = null;
}
