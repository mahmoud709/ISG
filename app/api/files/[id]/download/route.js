import { Readable } from 'node:stream';
import { getSessionUser } from '../../../../../lib/auth';
import { getFile, loadTree, logActivity } from '../../../../../lib/repo';
import { canDownload } from '../../../../../lib/permissions';
import { getStorage } from '../../../../../lib/storage';

export async function GET(req, { params }) {
  const user = await getSessionUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { id } = await params;
  const [file, tree] = await Promise.all([getFile(id), loadTree()]);
  if (!file) return new Response('Not found', { status: 404 });
  if (!canDownload(user, file.folderId, tree)) return new Response('Forbidden', { status: 403 });

  await logActivity({ fileId: file._id, folderId: file.folderId, actor: user, action: 'download', detail: file.name });

  try {
    const storage = await getStorage();
    const result = await storage.download(file.key);
    const body = result.stream?.getReader ? result.stream : Readable.toWeb(result.stream);
    const encoded = encodeURIComponent(file.name);
    return new Response(body, {
      headers: {
        'Content-Type': file.mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encoded}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('download failed', err);
    return new Response('Storage error', { status: 502, headers: { 'Cache-Control': 'private, no-store' } });
  }
}
