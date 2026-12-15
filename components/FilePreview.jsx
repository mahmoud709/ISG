'use client';
import { useEffect, useState } from 'react';
const panelStyle = { border: '1px solid var(--line, #29435b)', borderRadius: 12, background: 'var(--card, #10263b)', overflow: 'hidden' };
const MAX_ROWS_LABEL = 1000, MAX_COLUMNS_LABEL = 40;
function Notice({ children }) { return <div style={{ padding: 24, color: 'var(--muted, #b8c9d9)', textAlign: 'center' }}>{children}</div>; }
export default function FilePreview({ fileId, fileName }) {
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  const pdf = ext === 'pdf', office = ['docx','xlsx','xls','csv'].includes(ext);
  const [data, setData] = useState(null), [error, setError] = useState(''), [activeSheet, setActiveSheet] = useState(0);
  useEffect(() => {
    if (!office) return;
    let alive = true;
    fetch(`/api/files/${encodeURIComponent(fileId)}/preview`)
      .then(async (response) => { const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'PREVIEW_FAILED'); return result; })
      .then((result) => { if (alive) setData(result); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [fileId, office]);
  if (!pdf && !office) return null;
  return <section className="card" style={panelStyle} aria-label="File preview">
    <div className="card-head"><h3>Preview</h3><span className="meta">{fileName}</span></div>
    {pdf ? <iframe title={`Preview of ${fileName}`} src={`/api/files/${encodeURIComponent(fileId)}/preview`} style={{ display: 'block', width: '100%', height: 'min(72vh, 900px)', border: 0, background: '#fff' }} />
      : error ? <Notice>{error === 'PREVIEW_TOO_LARGE' ? 'This file is too large to preview. Download it to open it.' : 'Preview could not be loaded. Download the file to open it.'}</Notice>
      : !data ? <Notice>Preparing preview…</Notice>
      : data.type === 'docx' ? <iframe title={`Preview of ${fileName}`} sandbox="" srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>body{font:16px/1.6 system-ui,sans-serif;color:#172b3e;padding:28px;max-width:900px;margin:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #cbd5df;padding:6px 10px}</style></head><body>${data.html}</body></html>`} style={{ display: 'block', width: '100%', height: 'min(72vh, 900px)', border: 0, background: '#fff' }} />
      : <div style={{ overflow: 'auto', maxHeight: 'min(72vh, 900px)' }}>
        {data.sheets.length > 1 ? <div style={{ display: 'flex', gap: 8, padding: 12, borderBottom: '1px solid var(--line, #29435b)', flexWrap: 'wrap' }}>{data.sheets.map((sheet,index) => <button className={`btn btn-sm ${index === activeSheet ? 'btn-primary' : 'btn-ghost'}`} key={sheet.name} onClick={() => setActiveSheet(index)} type="button">{sheet.name}</button>)}</div> : null}
        {data.truncated ? <div style={{ padding: '10px 14px' }}>Showing the first {data.sheets.length} sheets.</div> : null}
        <table style={{ borderCollapse: 'collapse', minWidth: '100%', color: 'var(--text, #eaf2f8)', fontSize: 13 }}><tbody>{(data.sheets[activeSheet]?.rows || []).map((row,rowIndex) => <tr key={rowIndex}>{row.map((cell,columnIndex) => { const Cell = rowIndex === 0 ? 'th' : 'td'; return <Cell key={columnIndex} style={{ borderBottom: '1px solid var(--line, #29435b)', borderRight: '1px solid var(--line, #29435b)', padding: '8px 10px', textAlign: 'left', whiteSpace: 'pre-wrap', minWidth: 90, maxWidth: 320, overflowWrap: 'anywhere' }}>{String(cell)}</Cell>; })}</tr>)}</tbody></table>
        {data.sheets[activeSheet]?.rows?.length === 0 ? <Notice>There is no readable data in this sheet.</Notice> : null}
        <div style={{ padding: '10px 14px', fontSize: 12 }}>Preview limited to the first {MAX_ROWS_LABEL} rows and {MAX_COLUMNS_LABEL} columns per sheet.</div>
      </div>}
  </section>;
}