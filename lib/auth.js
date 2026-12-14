import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { getUser, findUserByEmail, findUserByUsername } from './repo';

const SECRET = process.env.SESSION_SECRET || 'isg-dev-secret-change-me';
export const COOKIE = 'app_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
export const REMEMBER_MAX_AGE = 60 * 60 * 24 * 365;

export function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), s, 64).toString('hex');
  return { salt: s, hash };
}

export function verifyPassword(password, salt, hash) {
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function sign(value) {
  return crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
}

export function createToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expected = sign(body);
  if (mac.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || !payload.uid) return null;
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookie(token, maxAge = REMEMBER_MAX_AGE) {
  return {
    name: COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge,
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1',
  };
}

export async function findLoginUser(identifier) {
  const value = String(identifier || '').trim().toLowerCase();
  if (!value) return null;
  return (await findUserByEmail(value)) || (await findUserByUsername(value)) || null;
}

export async function getSessionUser() {
  const jar = await cookies();
  const payload = verifyToken(jar.get(COOKIE)?.value);
  if (!payload) return null;
  const user = await getUser(payload.uid);
  if (!user || user.active === false) return null;
  if ((payload.ver || 0) !== (user.authVersion || 0)) return null;
  return user;
}

export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== 'admin') throw new Error('FORBIDDEN');
  return user;
}

export function tokenFor(user, maxAge = REMEMBER_MAX_AGE) {
  return createToken({ uid: user._id, ver: user.authVersion || 0, exp: Date.now() + maxAge * 1000 });
}
