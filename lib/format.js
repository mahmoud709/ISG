export function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(d);
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Cairo',
  }).format(d);
}

export function fileKind(name = '', mime = '') {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (mime.includes('pdf') || ext === 'pdf') return { cls: 'pdf', label: 'PDF' };
  if (['xls', 'xlsx', 'csv'].includes(ext) || mime.includes('sheet')) return { cls: 'xls', label: ext.toUpperCase() };
  if (['doc', 'docx'].includes(ext) || mime.includes('word')) return { cls: 'doc', label: ext.toUpperCase() };
  if (['dwg', 'dxf', 'rvt'].includes(ext)) return { cls: 'dwg', label: ext.toUpperCase() };
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(ext) || mime.startsWith('image/')) return { cls: 'img', label: 'IMG' };
  return { cls: '', label: ext ? ext.toUpperCase().slice(0, 4) : 'FILE' };
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.slice(0, 2).map((p) => p[0]).join('');
}

export function timeAgo(value) {
  const then = value instanceof Date ? value.getTime() : new Date(value).getTime();
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(value);
}

export const ACTION_LABEL = {
  upload: 'Upload',
  download: 'Download',
  copy: 'Copy',
  move: 'Move',
  folder_copy: 'Copy folder',
  folder_move: 'Move folder',
  rename: 'Rename',
  delete: 'Delete',
  folder_create: 'New folder',
  folder_share: 'Edit permissions',
  folder_delete: 'Delete folder',
  user_create: 'Create user',
  brand_update: 'Edit company identity',
};

export const ACTION_ICON = {
  upload: 'upload',
  download: 'download',
  copy: 'files',
  move: 'files',
  folder_copy: 'folder',
  folder_move: 'folder',
  rename: 'files',
  delete: 'trash',
  folder_create: 'folder',
  folder_share: 'shield',
  folder_delete: 'trash',
  user_create: 'users',
  brand_update: 'check',
};
