import crypto from 'node:crypto';

const SECRET = process.env.SESSION_SECRET || 'isg-dev-secret-change-me';
const KEY = crypto.createHash('sha256').update(SECRET).digest();

export function sealDriveUploadSession(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

export function openDriveUploadSession(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
    decipher.setAuthTag(tag);
    const payload = JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
    const uploadUrl = new URL(payload.uploadUrl);
    const trustedGoogleHost = uploadUrl.hostname === 'googleapis.com' || uploadUrl.hostname.endsWith('.googleapis.com');
    if (uploadUrl.protocol !== 'https:' || !trustedGoogleHost || uploadUrl.pathname !== '/upload/drive/v3/files') return null;
    if (!payload.userId || !payload.folderId || !payload.exp || Date.now() > payload.exp) return null;
    if (!Number.isSafeInteger(payload.size) || payload.size < 0) return null;
    return payload;
  } catch {
    return null;
  }
}
