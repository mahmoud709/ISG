import { NextResponse } from 'next/server';
import { checkFolderName } from '../../../../lib/validate';
import { requireAdmin } from '../../../../lib/auth';
import { createFolder, deleteFolders, listFiles, listPermissions, updateFolder, logActivity, getFolder, listFolders } from '../../../../lib/repo';
import { descendantIds } from '../../../../lib/permissions';
import { loadTree } from '../../../../lib/repo';
import { getStorage } from '../../../../lib/storage';

function back(req, params, path = '/admin/folders') {
  const url = new URL(path, req.url);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, encodeURIComponent(v)));
  return NextResponse.redirect(url, 303);
}

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const action = String(form.get('action') || '');

  if (action === 'create-standard') {
    const standardNames = [
      '01 Projects Management',
      '02 Engineering',
      '03 Construction Management',
      '04 Procurement & Contracts',
      '05 Finance',
      '06 HR & Administration',
      '07 HSE & Quality',
      '08 SharePoint & Transfer',
      '09 General Documents',
    ];
    const existingRoots = new Set((await listFolders())
      .filter((folder) => !folder.parentId)
      .map((folder) => folder.name.trim().toLocaleLowerCase()));
    const storage = await getStorage();
    const createdNames = [];

    for (const name of standardNames) {
      if (existingRoots.has(name.toLocaleLowerCase())) continue;
      const folder = await createFolder({ name, parentId: null, createdAt: new Date() });
      let driveKey = null;
      try {
        if (storage.driver === 'drive') {
          driveKey = await storage.createFolder(folder);
          await updateFolder(folder._id, { driveKey });
        }
        await logActivity({ folderId: folder._id, actor: admin, action: 'folder_create', detail: name });
        existingRoots.add(name.toLocaleLowerCase());
        createdNames.push(name);
      } catch (err) {
        if (driveKey) await storage.removeFolder(driveKey).catch(() => {});
        await deleteFolders([folder._id]).catch(() => {});
        console.error('standard folder creation failed', err);
        return back(req, { err: `Created ${createdNames.length} folder(s); failed to create "${name}". Check Google Drive and retry.` });
      }
    }

    return back(req, { ok: createdNames.length ? `Created ${createdNames.length} standard folders` : 'All standard folders already exist' });
  }
  if (action === 'create') {
    const name = String(form.get('name') || '').trim();
    const parentId = String(form.get('parentId') || '') || null;
    const nameError = checkFolderName(name);
    if (nameError) return back(req, { err: nameError });
    if (parentId && !(await getFolder(parentId))) return back(req, { err: 'Parent folder does not exist' });

    const folder = await createFolder({ name, parentId, createdAt: new Date() });
    await logActivity({ folderId: folder._id, actor: admin, action: 'folder_create', detail: name });

    try {
      const storage = await getStorage();
      if (storage.driver === 'drive') {
        const key = await storage.createFolder(folder);
        await updateFolder(folder._id, { driveKey: key });
      }
    } catch (err) {
      console.error('drive folder create failed', err);
      return back(req, { err: 'The folder was created locally but failed on Drive. Check the connection.' });
    }

    return back(req, { ok: `Folder "${name}" created` });
  }

  if (action === 'delete') {
    const folderId = String(form.get('folderId') || '');
    const folder = await getFolder(folderId);
    if (!folder) return back(req, { err: 'Folder not found' });

    const tree = await loadTree();
    const ids = [folderId, ...descendantIds(tree, folderId)];
    const doomed = await listFiles({ folderIds: ids });
    const storage = await getStorage();
    try {
      for (const file of doomed) await storage.remove(file.key);
      if (storage.driver === 'drive') {
        const doomedFolders = tree.folders.filter((item) => ids.includes(item._id)).reverse();
        for (const item of doomedFolders) {
          if (item.driveKey && !(await storage.removeFolder(item.driveKey))) throw new Error('DRIVE_FOLDER_DELETE_FAILED');
        }
      }
    } catch (err) {
      console.error('folder storage cleanup failed', err);
      return back(req, { err: 'Storage cleanup failed. The folder and database records were kept; retry after storage is available.' });
    }
    await deleteFolders(ids);
    await logActivity({ actor: admin, action: 'folder_delete', detail: folder.name, meta: { folderId } });
    return back(req, { ok: `Folder deleted with ${doomed.length} file(s)` });
  }

  return back(req, { err: 'Unknown action' });
}
