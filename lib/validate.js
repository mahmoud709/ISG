// One set of rules for both the browser and the server, so a form and its API
// route never disagree about what counts as valid.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const FOLDER_BAD_CHARS = /[\/\\:*?"<>|]/;
export const MIN_PASSWORD = 6;

export function checkName(value, label = 'full name') {
  const v = String(value || '').trim();
  if (!v) return `Enter a ${label}.`;
  if (v.length < 2) return 'That is too short.';
  if (v.length > 80) return 'Keep it under 80 characters.';
  return null;
}

export function checkEmail(value) {
  const v = String(value || '').trim();
  if (!v) return 'Enter an email address.';
  if (!EMAIL_RE.test(v)) return 'Enter a valid email, like name@isg.ae.';
  return null;
}

export function checkPassword(value, min = MIN_PASSWORD) {
  const v = String(value || '');
  if (!v) return 'Enter a password.';
  if (v.length < min) return `Use at least ${min} characters.`;
  return null;
}

export function checkFolderName(value) {
  const v = String(value || '').trim();
  if (!v) return 'Enter a folder name.';
  if (v.length < 2) return 'That is too short.';
  if (v.length > 80) return 'Keep it under 80 characters.';
  if (FOLDER_BAD_CHARS.test(v)) return 'A folder name cannot contain / \\ : * ? " < > |';
  return null;
}

export function checkRequired(value, label = 'this field') {
  if (!String(value || '').trim()) return `Enter ${label}.`;
  return null;
}

export function checkFileName(value) {
  const v = String(value || '').trim();
  if (!v) return 'Enter a file name.';
  if (FOLDER_BAD_CHARS.test(v)) return 'A file name cannot contain / \\ : * ? " < > |';
  return null;
}
