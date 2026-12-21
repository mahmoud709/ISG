import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import sanitizeHtml from 'sanitize-html';
import { Readable } from 'node:stream';
import { getSessionUser } from '../../../../../lib/auth';
import { getFile, loadTree } from '../../../../../lib/repo';
import { canView } from '../../../../../lib/permissions';
import { getStorage } from '../../../../../lib/storage';

export const runtime = 'nodejs';
const MAX_OFFICE_BYTES = 12 * 1024 * 1024;
const MAX_ROWS = 1000, MAX_COLUMNS = 40, MAX_SHEETS = 20;
function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
function previewError(request, code, status = 502) {
  if (new URL(request.url).searchParams.get('format') !== 'pdf') return json({ error: code }, status);

  const messages = {
    UNAUTHORIZED: 'Your session has expired. Sign in again, then reopen this file.',
    FORBIDDEN: 'You do not have permission to preview this file.',
    FILE_NOT_FOUND: 'This file record no longer exists in the portal.',
    LOCAL_FILE_MISSING: 'The file record exists, but its contents are missing from Local disk. Restore it from backup or upload it again.',
    FILE_MISSING: 'The file contents are missing from the configured storage provider. Restore or upload the file again.',
    PREVIEW_UNSUPPORTED: 'Preview is not available for this file type.',
    PREVIEW_TOO_LARGE: 'This file is too large to preview.',
    DRIVE_DOWNLOAD_FAILED_401: 'The Google Drive connection needs to be refreshed. Reconnect the account and try again.',
    DRIVE_DOWNLOAD_FAILED_403: 'Google Drive denied access to this file. Check access for the connected account.',
  };
  const message = messages[code] || 'The PDF preview could not be loaded. Check the server logs for the storage error.';
  const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#10263b;color:#eaf1f8;font:15px/1.6 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}.message{max-width:640px}</style></head><body><main class="message">${message}</main></body></html>`;
  return new Response(page, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'",
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
async function readLimited(stream, limit) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > limit) throw new Error('PREVIEW_TOO_LARGE');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, size);
}
export async function GET(request, { params }) {
  let stage = 'auth';
  let activeStorageDriver = null;
  try {
    const user = await getSessionUser();
    if (!user) return previewError(request, 'UNAUTHORIZED', 401);

    stage = 'lookup';
    const { id } = await params;
    const [file, tree] = await Promise.all([getFile(id), loadTree()]);
    if (!file) return previewError(request, 'FILE_NOT_FOUND', 404);
    if (!canView(user, file.folderId, tree)) return previewError(request, 'FORBIDDEN', 403);

    const ext = String(file.name || '').split('.').pop().toLowerCase();
    const isPdf = ext === 'pdf' || String(file.mimeType || '').toLowerCase() === 'application/pdf';
    if (!isPdf && !['docx', 'xlsx', 'xls', 'csv'].includes(ext)) return previewError(request, 'PREVIEW_UNSUPPORTED', 415);
    if (!isPdf && Number(file.size) > MAX_OFFICE_BYTES) return previewError(request, 'PREVIEW_TOO_LARGE', 413);

    stage = 'storage';
    const storage = await getStorage();
    activeStorageDriver = storage.driver;
    stage = 'download';
    const { stream } = await storage.download(file.key);
    if (isPdf) {
      return new Response(stream?.getReader ? stream : Readable.toWeb(stream), { headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      } });
    }
    if (Number(file.size) > MAX_OFFICE_BYTES) return json({ error: 'PREVIEW_TOO_LARGE' }, 413);
    stage = 'parse';
    const buffer = await readLimited(stream, MAX_OFFICE_BYTES);
    if (ext === 'docx') {
      const result = await mammoth.convertToHtml({ buffer });
      const html = sanitizeHtml(result.value, {
        allowedTags: ['p','br','strong','b','em','i','u','s','h1','h2','h3','h4','ul','ol','li','table','thead','tbody','tr','th','td','blockquote','sup','sub'],
        allowedAttributes: { th: ['colspan','rowspan'], td: ['colspan','rowspan'] },
        disallowedTagsMode: 'discard',
      });
      return json({ type: 'docx', html });
    }
    const workbook = XLSX.read(buffer, { type: 'buffer', sheetRows: MAX_ROWS + 1 });
    const sheets = workbook.SheetNames.slice(0, MAX_SHEETS).map((name) => {
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], {
        header: 1, defval: '', raw: false, blankrows: false,
        range: { s: { r: 0, c: 0 }, e: { r: MAX_ROWS - 1, c: MAX_COLUMNS - 1 } },
      });
      return { name, rows: rows.map((row) => row.slice(0, MAX_COLUMNS)) };
    });
    return json({ type: 'spreadsheet', sheets, truncated: workbook.SheetNames.length > MAX_SHEETS });
  } catch (error) {
    if (error?.message === 'PREVIEW_TOO_LARGE') return previewError(request, 'PREVIEW_TOO_LARGE', 413);
    console.error(`file preview failed during ${stage}`, error);
    const driveDownloadFailure = /^DRIVE_DOWNLOAD_FAILED(?:\s+(\d{3}))?/.exec(String(error?.message || ''));
    if (driveDownloadFailure) {
      const code = `DRIVE_DOWNLOAD_FAILED_${driveDownloadFailure[1] || ''}`;
      return new URL(request.url).searchParams.get('format') === 'pdf'
        ? previewError(request, code, 502)
        : json({ error: 'DRIVE_DOWNLOAD_FAILED', status: Number(driveDownloadFailure[1]) || null }, 502);
    }
    if (error?.message === 'FILE_MISSING') {
      return previewError(request, activeStorageDriver === 'local' ? 'LOCAL_FILE_MISSING' : 'FILE_MISSING', 404);
    }
    const code = stage === 'parse' ? 'PREVIEW_PARSE_FAILED' : 'PREVIEW_FAILED';
    return new URL(request.url).searchParams.get('format') === 'pdf'
      ? previewError(request, code, 502)
      : json({ error: code, stage }, 502);
  }
}