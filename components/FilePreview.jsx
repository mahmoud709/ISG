'use client';
import { useEffect, useRef, useState } from 'react';
const panelStyle = { border: '1px solid var(--line, #29435b)', borderRadius: 12, background: 'var(--card, #10263b)', overflow: 'hidden' };
const MAX_ROWS_LABEL = 1000, MAX_COLUMNS_LABEL = 40;
function Notice({ children }) { return <div className="file-preview-notice">{children}</div>; }
function previewErrorMessage(error) {
  if (error === 'UNAUTHORIZED') return 'Your session has expired. Sign in again, then reopen this file.';
  if (error === 'FORBIDDEN') return 'You do not have permission to preview this file.';
  if (error === 'FILE_NOT_FOUND') return 'This file record no longer exists in the portal.';
  if (error === 'PREVIEW_UNSUPPORTED') return 'Preview is not available for this file type. Download it to open it.';
  if (error === 'PREVIEW_TOO_LARGE') return 'This file is too large to preview. Download it to open it.';
  if (error === 'DRIVE_DOWNLOAD_FAILED_403') return 'Google Drive denied access to this file (403). Check access for the connected account.';
  if (error === 'DRIVE_DOWNLOAD_FAILED_401') return 'The Google Drive connection needs to be refreshed. Reconnect the account and try again.';
  if (error === 'LOCAL_FILE_MISSING') return 'This file is missing from Local disk. If it was stored in Google Drive, ask an admin to reconnect Drive and switch storage back to Google Drive before uploading a replacement.';
  if (error === 'FILE_MISSING') return 'The file is missing from storage. Upload it again or restore it in the storage provider.';
  if (error === 'PREVIEW_PARSE_FAILED') return 'The file could not be read. It may be damaged, encrypted, or have an incorrect extension.';
  if (error === 'PREVIEW_FAILED_auth') return 'Could not verify the session. Refresh the page and sign in again if needed.';
  if (error === 'PREVIEW_FAILED_lookup') return 'Could not load the file record or permissions. Check the database connection and server logs.';
  if (error === 'PREVIEW_FAILED_storage') return 'Could not load the configured storage provider. Check the server logs.';
  if (error === 'PREVIEW_FAILED_download') return 'The storage provider could not return the file. Check the server logs for the download error.';
  if (error.startsWith('PREVIEW_HTTP_')) return `The preview API returned HTTP ${error.slice('PREVIEW_HTTP_'.length)}. Check the server logs.`;
  return 'Preview could not be loaded. Download the file to open it.';
}
export default function FilePreview({ fileId, fileName }) {
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  const pdf = ext === 'pdf', office = ['docx','xlsx','xls','csv'].includes(ext);
  const [data, setData] = useState(null), [error, setError] = useState(''), [activeSheet, setActiveSheet] = useState(0), [isFullscreen, setIsFullscreen] = useState(false);
  const previewRef = useRef(null);
  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === previewRef.current);
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === previewRef.current) await document.exitFullscreen();
      else await previewRef.current?.requestFullscreen();
    } catch { /* Fullscreen may be disabled by the browser. */ }
  }
  useEffect(() => {
    if (!office) return;
    let alive = true;
    setData(null);
    setError('');
    const previewUrl = `/api/files/${encodeURIComponent(fileId)}/preview`;
    fetch(previewUrl)
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = result.error === 'DRIVE_DOWNLOAD_FAILED' && result.status
            ? `${result.error}_${result.status}`
            : result.error === 'PREVIEW_FAILED' && result.stage
              ? `${result.error}_${result.stage}`
              : result.error || `PREVIEW_HTTP_${response.status}`;
          throw new Error(error);
        }
        return result;
      })
      .then((result) => {
        if (!alive) return;
        setData(result);
      })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [fileId, office]);
  if (!pdf && !office) return null;
  return <section ref={previewRef} className="card file-preview-card" style={panelStyle} aria-label="File preview">
    <div className="card-head file-preview-head"><h3>Preview</h3><span className="meta file-preview-name">{fileName}</span><button type="button" className="btn btn-ghost btn-sm" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit full screen preview' : 'Expand preview to full screen'}>{isFullscreen ? 'Exit full screen' : '⛶ Full screen'}</button></div>
    {pdf ? <iframe className="file-preview-frame" title={`Preview of ${fileName}`} src={`/api/files/${encodeURIComponent(fileId)}/preview?format=pdf`} style={{ display: 'block', width: '100%', height: 'min(80vh, 1100px)', border: 0, background: '#fff' }} />
      : error ? <Notice>{previewErrorMessage(error)}</Notice>
      : !data ? <Notice>Preparing preview…</Notice>
      : data.type === 'docx' ? <iframe className="file-preview-frame" title={`Preview of ${fileName}`} sandbox="" srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>body{font:16px/1.6 system-ui,sans-serif;color:#172b3e;padding:28px;max-width:900px;margin:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #cbd5df;padding:6px 10px}</style></head><body>${data.html}</body></html>`} style={{ display: 'block', width: '100%', height: 'min(80vh, 1100px)', border: 0, background: '#fff' }} />
      : <div className="file-preview-sheet">
        {data.sheets.length > 1 ? <div style={{ display: 'flex', gap: 8, padding: 12, borderBottom: '1px solid var(--line, #29435b)', flexWrap: 'wrap' }}>{data.sheets.map((sheet,index) => <button className={`btn btn-sm ${index === activeSheet ? 'btn-primary' : 'btn-ghost'}`} key={sheet.name} onClick={() => setActiveSheet(index)} type="button">{sheet.name}</button>)}</div> : null}
        {data.truncated ? <div style={{ padding: '10px 14px' }}>Showing the first {data.sheets.length} sheets.</div> : null}
        <table style={{ borderCollapse: 'collapse', minWidth: '100%', color: 'var(--text, #eaf2f8)', fontSize: 13 }}><tbody>{(data.sheets[activeSheet]?.rows || []).map((row,rowIndex) => <tr key={rowIndex}>{row.map((cell,columnIndex) => { const Cell = rowIndex === 0 ? 'th' : 'td'; return <Cell key={columnIndex} style={{ borderBottom: '1px solid var(--line, #29435b)', borderRight: '1px solid var(--line, #29435b)', padding: '8px 10px', textAlign: 'left', whiteSpace: 'pre-wrap', minWidth: 90, maxWidth: 320, overflowWrap: 'anywhere' }}>{String(cell)}</Cell>; })}</tr>)}</tbody></table>
        {data.sheets[activeSheet]?.rows?.length === 0 ? <Notice>There is no readable data in this sheet.</Notice> : null}
        <div style={{ padding: '10px 14px', fontSize: 12 }}>Preview limited to the first {MAX_ROWS_LABEL} rows and {MAX_COLUMNS_LABEL} columns per sheet.</div>
      </div>}
  </section>;
}