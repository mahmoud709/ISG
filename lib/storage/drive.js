import { getAccessToken, connection, clearTokenCache } from '../google';
import { getFolder, updateFolder, getSettings, saveGoogleConnection } from '../repo';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const ROOT_NAME = 'App Files';

async function authFetch(url, init = {}, retry = true) {
  const token = await getAccessToken();
  const headers = { ...(init.headers || {}), Authorization: `Bearer ${token}` };
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && retry) {
    clearTokenCache();
    return authFetch(url, init, false);
  }
  return res;
}

async function ensureRoot() {
  const conn = await connection();
  if (conn.rootFolderId) return conn.rootFolderId;
  const { google } = await getSettings();
  const q = encodeURIComponent(`name='${ROOT_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`);
  const res = await authFetch(`${API}/files?q=${q}&fields=files(id,name)&spaces=drive`);
  const json = await res.json().catch(() => ({}));
  const existing = json.files?.[0]?.id;
  if (existing) {
    await saveGoogleConnection({ ...google, rootFolderId: existing });
    return existing;
  }
  const created = await authFetch(`${API}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: ROOT_NAME, mimeType: FOLDER_MIME }),
  });
  if (!created.ok) throw new Error(`DRIVE_ROOT_FAILED ${created.status} ${await created.text()}`);
  const folder = await created.json();
  await saveGoogleConnection({ ...google, rootFolderId: folder.id });
  return folder.id;
}

export async function getDriveRootId() {
  return ensureRoot();
}

export async function listDriveChildren(parentId) {
  const escapedParentId = String(parentId).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${escapedParentId}' in parents and trashed=false`,
    fields: 'nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,md5Checksum,parents)',
    pageSize: '1000',
    spaces: 'drive',
  });
  const files = [];
  let pageToken = '';
  do {
    if (pageToken) params.set('pageToken', pageToken);
    else params.delete('pageToken');
    const res = await authFetch(`${API}/files?${params}`);
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      if (res.status === 403) throw new Error(`DRIVE_READ_SCOPE_REQUIRED ${detail}`);
      throw new Error(`DRIVE_LIST_FAILED ${res.status} ${detail}`);
    }
    const json = await res.json();
    files.push(...(json.files || []));
    pageToken = json.nextPageToken || '';
  } while (pageToken);
  return files;
}

export async function driveFolderFor(folder) {
  if (folder.driveKey) return folder.driveKey;
  const parentId = folder.parentId ? await ensureDriveFolderById(folder.parentId) : await ensureRoot();
  const res = await authFetch(`${API}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: folder.name, mimeType: FOLDER_MIME, parents: [parentId] }),
  });
  if (!res.ok) throw new Error(`DRIVE_FOLDER_FAILED ${res.status} ${await res.text()}`);
  const created = await res.json();
  await updateFolder(folder._id, { driveKey: created.id });
  return created.id;
}

async function ensureDriveFolderById(folderId) {
  const folder = await getFolder(folderId);
  if (!folder) return ensureRoot();
  return driveFolderFor(folder);
}

/** Create a resumable upload session; file bytes are relayed by the chunk API. */
export async function createUploadSession({ folder, name, mimeType, size }) {
  const parentId = folder ? await driveFolderFor(folder) : await ensureRoot();
  const token = await getAccessToken();
  const res = await fetch(`${UPLOAD}/files?uploadType=resumable&fields=id,name,size,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType || 'application/octet-stream',
      'X-Upload-Content-Length': String(size || 0),
    },
    body: JSON.stringify({ name, parents: [parentId], mimeType: mimeType || 'application/octet-stream' }),
  });
  if (!res.ok) throw new Error(`DRIVE_SESSION_FAILED ${res.status} ${(await res.text()).slice(0, 300)}`);
  const uploadUrl = res.headers.get('location');
  if (!uploadUrl) throw new Error('DRIVE_SESSION_NO_URL');
  return { uploadUrl };
}

export async function uploadDriveChunk({ uploadUrl, chunk, start, total, mimeType }) {
  const length = chunk.byteLength;
  const contentRange = total === 0 ? 'bytes */0' : `bytes ${start}-${start + length - 1}/${total}`;
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    redirect: 'manual',
    headers: {
      'Content-Range': contentRange,
      'Content-Type': mimeType || 'application/octet-stream',
    },
    body: Buffer.from(chunk),
  });
  if (res.status === 308) return { complete: false, range: res.headers.get('range') };
  const text = await res.text();
  if (!res.ok) throw new Error(`DRIVE_UPLOAD_FAILED ${res.status} ${text.slice(0, 500)}`);
  let file;
  try { file = JSON.parse(text); }
  catch { throw new Error('DRIVE_UPLOAD_INVALID_RESPONSE'); }
  return { complete: true, file };
}

export async function getFileMeta(fileId) {
  const res = await authFetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id,name,size,mimeType`);
  if (!res.ok) return null;
  return res.json();
}

export async function temporaryDownloadUrl(fileId) {
  const token = await getAccessToken();
  const params = new URLSearchParams({
    alt: 'media',
    access_token: token,
    supportsAllDrives: 'true',
  });
  return `${API}/files/${encodeURIComponent(fileId)}?${params}`;
}

export const driveAdapter = {
  driver: 'drive',
  label: 'Google Drive (company account)',
  directUpload: true,

  async download(key) {
    const params = new URLSearchParams({ alt: 'media', supportsAllDrives: 'true' });
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}?${params}`);
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 500);
      throw new Error(`DRIVE_DOWNLOAD_FAILED ${res.status} ${detail}`);
    }
    return { stream: res.body };
  },

  async remove(key) {
    const params = new URLSearchParams({ supportsAllDrives: 'true' });
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}?${params}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) {
      const detail = (await res.text()).slice(0, 500);
      throw new Error(`DRIVE_DELETE_FAILED ${res.status} ${detail}`);
    }
    return true;
  },

  async copy(key, { name, folder }) {
    const parentId = await driveFolderFor(folder);
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}/copy?fields=id,name,size,mimeType`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, parents: [parentId] }),
    });
    if (!res.ok) throw new Error(`DRIVE_COPY_FAILED ${res.status}`);
    const item = await res.json();
    return { key: item.id, size: Number(item.size || 0), mimeType: item.mimeType };
  },

  async moveFile(key, { fromFolder, toFolder }) {
    const [oldParent, newParent] = await Promise.all([fromFolder ? driveFolderFor(fromFolder) : ensureRoot(), driveFolderFor(toFolder)]);
    const params = new URLSearchParams({ addParents: newParent, removeParents: oldParent, fields: 'id,parents' });
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}?${params}`, { method: 'PATCH' });
    if (!res.ok) throw new Error(`DRIVE_MOVE_FAILED ${res.status}`);
    return true;
  },

  async moveFolder(key, { fromFolder, toFolder }) {
    return this.moveFile(key, { fromFolder, toFolder });
  },

  async renameFolder(key, name) {
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error(`DRIVE_RENAME_FAILED ${res.status}`);
    return true;
  },
  async createFolder(folder) {
    return driveFolderFor(folder);
  },

  async removeFolder(key) {
    if (!key || key.startsWith('local:')) return true;
    const params = new URLSearchParams({ supportsAllDrives: 'true' });
    const res = await authFetch(`${API}/files/${encodeURIComponent(key)}?${params}`, { method: 'DELETE' });
    if (res.ok || res.status === 404) return true;
    const detail = (await res.text()).slice(0, 500);
    throw new Error(`DRIVE_FOLDER_DELETE_FAILED ${res.status} ${detail}`);
  },

  async usage() {
    const res = await authFetch(`${API}/about?fields=storageQuota,user`);
    if (!res.ok) return { used: null, limit: 15 * 1024 * 1024 * 1024, source: 'Drive' };
    const json = await res.json();
    const quota = json.storageQuota || {};
    return {
      used: Number(quota.usage || 0),
      limit: Number(quota.limit || 15 * 1024 * 1024 * 1024),
      source: json.user?.emailAddress || 'Drive',
    };
  },
};
