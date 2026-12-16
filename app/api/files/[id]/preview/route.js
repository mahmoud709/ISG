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
async function closePreviewStream(stream) {
  if (typeof stream?.cancel === 'function') {
    try {
      await stream.cancel();
    } catch (error) {
      console.error('pdf preview probe stream cleanup failed', error);
    }
    return;
  }
  stream?.destroy?.();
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
    if (!user) return json({ error: 'UNAUTHORIZED' }, 401);

    stage = 'lookup';
    const { id } = await params;
    const [file, tree] = await Promise.all([getFile(id), loadTree()]);
    if (!file) return json({ error: 'FILE_NOT_FOUND' }, 404);
    if (!canView(user, file.folderId, tree)) return json({ error: 'FORBIDDEN' }, 403);

    const ext = String(file.name || '').split('.').pop().toLowerCase();
    const isPdf = ext === 'pdf' || String(file.mimeType || '').toLowerCase() === 'application/pdf';
    if (!isPdf && !['docx', 'xlsx', 'xls', 'csv'].includes(ext)) return json({ error: 'PREVIEW_UNSUPPORTED' }, 415);
    if (!isPdf && Number(file.size) > MAX_OFFICE_BYTES) return json({ error: 'PREVIEW_TOO_LARGE' }, 413);

    stage = 'storage';
    const storage = await getStorage();
    activeStorageDriver = storage.driver;
    stage = 'download';
    const { stream } = await storage.download(file.key);
    if (isPdf) {
      if (new URL(request.url).searchParams.get('probe') === '1') {
        await closePreviewStream(stream);
        return json({ type: 'pdf' });
      }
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
    if (error?.message === 'PREVIEW_TOO_LARGE') return json({ error: 'PREVIEW_TOO_LARGE' }, 413);
    console.error(`file preview failed during ${stage}`, error);
    const driveDownloadFailure = /^DRIVE_DOWNLOAD_FAILED(?:\s+(\d{3}))?/.exec(String(error?.message || ''));
    if (driveDownloadFailure) {
      return json({ error: 'DRIVE_DOWNLOAD_FAILED', status: Number(driveDownloadFailure[1]) || null }, 502);
    }
    if (error?.message === 'FILE_MISSING') {
      return json({ error: activeStorageDriver === 'local' ? 'LOCAL_FILE_MISSING' : 'FILE_MISSING' }, 404);
    }
    return json({ error: stage === 'parse' ? 'PREVIEW_PARSE_FAILED' : 'PREVIEW_FAILED', stage }, 502);
  }
}