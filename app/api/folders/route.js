import { NextResponse } from 'next/server';
import { checkFolderName } from '../../../lib/validate';
import { getSessionUser } from '../../../lib/auth';
import { createFolder, deleteFolders, getFolder, loadTree, logActivity, updateFolder } from '../../../lib/repo';
import { canManage } from '../../../lib/permissions';
import { getStorage } from '../../../lib/storage';

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const parentId = String(body.parentId || '') || null;
  const nameError = checkFolderName(name);
  if (nameError) return NextResponse.json({ error: nameError }, { status: 400 });
  const tree = await loadTree();
  if (parentId && !tree.folders.some((folder) => folder._id === parentId)) {
    return NextResponse.json({ error: 'PARENT_FOLDER_NOT_FOUND' }, { status: 404 });
  }
  if (parentId ? !canManage(user, parentId, tree) : user.role !== 'admin') {
    return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });
  }

  const folder = await createFolder({ name, parentId, createdAt: new Date() });
  const storage = await getStorage();
  let driveKey = null;
  try {
    if (storage.driver === 'drive') {
      driveKey = await storage.createFolder(folder);
      await updateFolder(folder._id, { driveKey });
    }
    await logActivity({ folderId: folder._id, actor: user, action: 'folder_create', detail: name });
    return NextResponse.json({ ok: true, folder: { id: folder._id, name: folder.name } }, { status: 201 });
  } catch (error) {
    if (driveKey) await storage.removeFolder(driveKey).catch(() => {});
    await deleteFolders([folder._id]).catch(() => {});
    console.error('workspace folder creation failed', error);
    return NextResponse.json({ error: 'FOLDER_CREATE_FAILED' }, { status: 502 });
  }
}
