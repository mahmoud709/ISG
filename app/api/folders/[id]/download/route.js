import yazl from 'yazl';
import { NextResponse } from 'next/server';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { getSessionUser } from '../../../../../lib/auth';
import { breadcrumb, canDownload, canView, descendantIds } from '../../../../../lib/permissions';
import { getFolder, listFiles, loadTree, logActivity } from '../../../../../lib/repo';
import { getStorage } from '../../../../../lib/storage';
import { getZipLimitViolation } from '../../../../../lib/zip-policy';

export const runtime = 'nodejs';
export const maxDuration = 300;


function safeZipSegment(value) {
  const segment = String(value || '').replace(/[\\/\0-\x1f\x7f]/g, '_').trim();
  return !segment || segment === '.' || segment === '..' ? '_' : segment;
}

function uniqueZipPath(path, usedPaths) {
  const parts = path.split('/');
  const originalName = parts.pop();
  let name = originalName;
  const extensionIndex = originalName.lastIndexOf('.');
  const stem = extensionIndex > 0 ? originalName.slice(0, extensionIndex) : originalName;
  const extension = extensionIndex > 0 ? originalName.slice(extensionIndex) : '';
  let suffix = 2;
  let candidate = [...parts, name].join('/');
  while (usedPaths.has(candidate.toLocaleLowerCase())) {
    name = `${stem} (${suffix++})${extension}`;
    candidate = [...parts, name].join('/');
  }
  usedPaths.add(candidate.toLocaleLowerCase());
  return candidate;
}

function rfc5987(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

function nodeReadable(stream) {
  return stream?.getReader ? Readable.fromWeb(stream) : stream;
}

async function addStreamEntry(zip, name, source) {
  zip.addReadStream(source, name, { compressionLevel: 6 });
  await finished(source);
}

export async function GET(_request, { params }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  const { id } = await params;
  const [folder, tree] = await Promise.all([getFolder(id), loadTree()]);
  if (!folder) return NextResponse.json({ error: 'FOLDER_NOT_FOUND' }, { status: 404 });
  if (!canView(user, id, tree) || !canDownload(user, id, tree)) {
    return NextResponse.json({ error: 'NO_PERMISSION' }, { status: 403 });
  }

  const folderIds = [id, ...descendantIds(tree, id)].filter((folderId) => canView(user, folderId, tree));
  const files = await listFiles({ folderIds });
  if (files.some((file) => !canDownload(user, file.folderId, tree))) {
    return NextResponse.json({ error: 'FOLDER_CONTAINS_FILES_WITHOUT_DOWNLOAD_ACCESS' }, { status: 403 });
  }
  const totalBytes = files.reduce((total, file) => total + Math.max(0, Number(file.size) || 0), 0);
  const preflight = new URL(_request.url).searchParams.get('preflight') === '1';
  const limitViolation = getZipLimitViolation(files);
  if (limitViolation) {
    return NextResponse.json({
      error: 'ZIP_LIMIT_EXCEEDED',
      ...limitViolation,
      fileCount: files.length,
      totalBytes,
      message: `This folder has ${files.length} files totaling ${totalBytes} bytes. ZIP downloads are limited to ${limitViolation.maxFiles} files and 512 MiB; download smaller subfolders or individual files.`,
    }, { status: 413 });
  }

  if (preflight) return NextResponse.json({ ok: true, fileCount: files.length, totalBytes });

  const storage = await getStorage();
  let firstDownload = null;
  if (files.length) {
    try {
      firstDownload = await storage.download(files[0].key);
    } catch (error) {
      console.error('folder ZIP first file download failed', error);
      return NextResponse.json({ error: error?.message === 'FILE_MISSING' ? 'FILE_MISSING' : 'ZIP_SOURCE_FAILED' }, {
        status: error?.message === 'FILE_MISSING' ? 404 : 502,
      });
    }
  }

  await logActivity({
    folderId: id,
    actor: user,
    action: 'download',
    detail: `${folder.name}.zip`,
    meta: { fileCount: files.length },
  });

  const rootName = safeZipSegment(folder.name);
  const treeById = new Map(tree.folders.map((item) => [item._id, item]));
  const archivePaths = new Map([[id, rootName]]);
  const usedPaths = new Set([rootName.toLocaleLowerCase()]);
  const zip = new yazl.ZipFile();
  let failureLogged = false;
  const failArchive = (error) => {
    if (!failureLogged) {
      failureLogged = true;
      console.error('folder ZIP generation failed', error);
    }
    if (!zip.outputStream.destroyed) zip.outputStream.destroy(error);
  };
  zip.on('error', failArchive);
  zip.addEmptyDirectory(`${rootName}/`);

  const visibleDescendants = folderIds
    .filter((folderId) => folderId !== id)
    .map((folderId) => ({ folderId, chain: breadcrumb(tree, folderId) }))
    .sort((left, right) => left.chain.length - right.chain.length);

  for (const { folderId, chain } of visibleDescendants) {
    const item = treeById.get(folderId);
    if (!item) continue;
    const parentPath = archivePaths.get(item.parentId) || rootName;
    const path = uniqueZipPath(`${parentPath}/${safeZipSegment(item.name)}`, usedPaths);
    archivePaths.set(folderId, path);
    zip.addEmptyDirectory(`${path}/`);
  }

  void (async () => {
    try {
      for (const [index, file] of files.entries()) {
        const downloaded = index === 0 ? firstDownload : await storage.download(file.key);
        const parentPath = archivePaths.get(file.folderId);
        if (!parentPath) throw new Error('ZIP_FOLDER_PATH_MISSING');
        const entryName = uniqueZipPath(`${parentPath}/${safeZipSegment(file.name)}`, usedPaths);
        await addStreamEntry(zip, entryName, nodeReadable(downloaded.stream));
      }
      zip.end();
    } catch (error) {
      failArchive(error);
    }
  })();

  const encodedName = rfc5987(`${folder.name}.zip`);
  return new Response(Readable.toWeb(zip.outputStream), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="folder.zip"; filename*=UTF-8''${encodedName}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Archive-File-Count': String(files.length),
    },
  });
}
