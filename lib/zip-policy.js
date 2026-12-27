export const MAX_ZIP_FILES = 1000;
export const MAX_ZIP_BYTES = 512 * 1024 * 1024;

export function getZipLimitViolation(files = []) {
  const totalBytes = files.reduce((total, file) => total + Math.max(0, Number(file.size) || 0), 0);
  if (files.length <= MAX_ZIP_FILES && totalBytes <= MAX_ZIP_BYTES) return null;
  return { maxFiles: MAX_ZIP_FILES, maxBytes: MAX_ZIP_BYTES, fileCount: files.length, totalBytes };
}
