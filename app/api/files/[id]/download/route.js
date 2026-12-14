import { getSessionUser } from '../../../../../lib/auth';
import { getFile, loadTree, logActivity } from '../../../../../lib/repo';
import { canDownload } from '../../../../../lib/permissions';
import { getStorage } from '../../../../../lib/storage';
import { temporaryDownloadUrl } from '../../../../../lib/storage/drive';

export async function GET(req, { params }) {
  const user = await getSessionUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { id } = await params;
  const [file, tree] = await Promise.all([getFile(id), loadTree()]);
  if (!file) return new Response('Not found', { status: 404 });
  if (!canDownload(user, file.folderId, tree)) return new Response('Forbidden', { status: 403 });

  await logActivity({ fileId: file._id, folderId: file.folderId, actor: user, action: 'download', detail: file.name });

  const storage = await getStorage();
  if (storage.driver === 'drive') {
    const url = await temporaryDownloadUrl(file.key);
    return Response.redirect(url, 302);
  }

  try {
    const result = await storage.download(file.key);
    const encoded = encodeURIComponent(file.name);
    return new Response(result.stream, {
      headers: {
        'Content-Type': file.mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encoded}`,
        'Cache-Control': 'private, max-age=0',
      },
    });
  } catch (err) {
    console.error('download failed', err);
    return new Response('Storage error', { status: 502 });
  }
}
