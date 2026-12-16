import { canUpload } from './permissions';
import { createFolder, deleteFolders, loadTree, logActivity, updateFolder } from './repo';
import { checkFolderName } from './validate';

const MAX_UPLOAD_FOLDER_DEPTH = 50;

export class UploadFolderPathError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function parseUploadDirectoryPath(value) {
  const path = String(value || '');
  if (!path) return [];
  if (path.length > 2000 || path.startsWith('/') || path.includes('\\') || path.includes('\0')) {
    throw new UploadFolderPathError('INVALID_DIRECTORY_PATH');
  }

  const segments = path.split('/');
  if (segments.length > MAX_UPLOAD_FOLDER_DEPTH || segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new UploadFolderPathError('INVALID_DIRECTORY_PATH');
  }

  return segments.map((segment) => {
    const name = segment.trim();
    if (checkFolderName(name)) throw new UploadFolderPathError('INVALID_DIRECTORY_PATH');
    return name;
  });
}

export async function resolveUploadFolderPath({ baseFolder, relativeDirectory, user, storage }) {
  const segments = parseUploadDirectoryPath(relativeDirectory);
  let tree = await loadTree();
  let folder = tree.folders.find((item) => item._id === baseFolder._id);
  if (!folder) throw new UploadFolderPathError('FOLDER_NOT_FOUND', 404);

  for (const name of segments) {
    if (!canUpload(user, folder._id, tree)) throw new UploadFolderPathError('NO_PERMISSION', 403);

    const existing = tree.folders.find((item) =>
      (item.parentId || null) === folder._id
      && item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase()
    );
    if (existing) {
      folder = existing;
      continue;
    }

    const created = await createFolder({ name, parentId: folder._id, createdAt: new Date() });
    let driveKey = null;
    try {
      if (storage.driver === 'drive') {
        driveKey = await storage.createFolder(created);
        await updateFolder(created._id, { driveKey });
      }
      await logActivity({ folderId: created._id, actor: user, action: 'folder_create', detail: name });
    } catch (error) {
      if (driveKey) await storage.removeFolder(driveKey).catch(() => {});
      await deleteFolders([created._id]).catch(() => {});
      console.error('upload folder creation failed', error);
      throw new UploadFolderPathError('FOLDER_CREATE_FAILED', 502);
    }

    tree = await loadTree();
    folder = tree.folders.find((item) => item._id === created._id);
    if (!folder) throw new UploadFolderPathError('FOLDER_CREATE_FAILED', 502);
  }

  if (!canUpload(user, folder._id, tree)) throw new UploadFolderPathError('NO_PERMISSION', 403);
  return folder;
}
