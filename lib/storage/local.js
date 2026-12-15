import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.env.STORAGE_DIR || path.join(process.cwd(), '.storage');
const LIMIT = 15 * 1024 * 1024 * 1024;

function ensure() {
  if (!fs.existsSync(ROOT)) fs.mkdirSync(ROOT, { recursive: true });
}

export const localAdapter = {
  driver: 'local',
  label: 'Local disk (demo mode)',
  directUpload: false,

  async upload({ name, mimeType, buffer }) {
    ensure();
    const key = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(path.join(ROOT, key), buffer);
    return { key, size: buffer.length, mimeType };
  },

  async download(key) {
    ensure();
    const full = path.join(ROOT, key);
    if (!fs.existsSync(full)) throw new Error('FILE_MISSING');
    return { stream: fs.createReadStream(full) };
  },

  async remove(key) {
    ensure();
    const full = path.join(ROOT, key);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  },

  async copy(key) {
    ensure();
    const source = path.join(ROOT, key);
    if (!fs.existsSync(source)) throw new Error('FILE_MISSING');
    const nextKey = crypto.randomBytes(16).toString('hex');
    fs.copyFileSync(source, path.join(ROOT, nextKey));
    return { key: nextKey, size: fs.statSync(path.join(ROOT, nextKey)).size };
  },

  async moveFile() { return true; },
  async moveFolder() { return true; },

  async renameFolder() {
    return true;
  },

  async createFolder(folder) {
    ensure();
    return `local:${folder._id}`;
  },

  async removeFolder() {
    return true;
  },

  async usage() {
    ensure();
    let used = 0;
    for (const entry of fs.readdirSync(ROOT)) {
      try {
        used += fs.statSync(path.join(ROOT, entry)).size;
      } catch {}
    }
    return { used, limit: LIMIT, source: 'local' };
  },
};
