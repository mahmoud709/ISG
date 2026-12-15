import Link from 'next/link';
import { adminUser } from '../../../lib/guard';
import { getSettings, listFiles, lastActivityByFile, loadTree } from '../../../lib/repo';
import { folderPath } from '../../../lib/permissions';
import { formatBytes, formatDateTime, fileKind, timeAgo, ACTION_LABEL } from '../../../lib/format';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';

export default async function AdminFilesPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const q = String(sp.q || '').trim();
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;

  const [{ branding }, tree, files] = await Promise.all([getSettings(), loadTree(), listFiles({ q, limit: 300 })]);
  const lastActs = await lastActivityByFile(files.map((f) => f._id));

  return (
    <Shell
      user={user}
      branding={branding}
      active="files"
      title="All files"
      subtitle={`${files.length} files in ${tree.folders.length} folders`}
      actions={
        <form method="get" className="search">
          <Icon name="search" />
          <input name="q" defaultValue={q} placeholder="Search by file name…" />
        </form>
      }
    >
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="card">
        <div className="card-head">
          <h3>Files ({files.length})</h3>
          <span className="meta">{formatBytes(files.reduce((s, f) => s + (f.size || 0), 0))} total</span>
        </div>
        <div className="table-scroll">
        <table>
          <thead>
            <tr><th>file</th><th>Folder</th><th>Size</th><th>uploaded</th><th>Last action</th><th style={{ textAlign: 'left' }}>Actions</th></tr>
          </thead>
          <tbody>
            {files.map((file) => {
              const kind = fileKind(file.name, file.mimeType);
              const last = lastActs[file._id];
              return (
                <tr key={file._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span className={`file-ico ${kind.cls}`} style={{ width: 30, height: 30, fontSize: 10 }}>{kind.label}</span>
                      <Link href={`/files/${file._id}`} style={{ fontWeight: 600 }}>{file.name}</Link>
                    </div>
                  </td>
                  <td style={{ color: 'var(--muted)' }}>{folderPath(tree, file.folderId) || '—'}</td>
                  <td style={{ color: 'var(--muted)' }}>{formatBytes(file.size)}</td>
                  <td style={{ color: 'var(--muted)' }}>{file.uploadedByName || '—'}</td>
                  <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>
                    {last ? `${ACTION_LABEL[last.action] || last.action} — ${last.actorName} · ${timeAgo(last.at)}` : formatDateTime(file.createdAt)}
                  </td>
                  <td style={{ textAlign: 'left' }}>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <a className="btn btn-ghost btn-sm" href={`/api/files/${file._id}/download`}><Icon name="download" size={14} /></a>
                      <form action="/api/admin/files" method="post">
                        <input type="hidden" name="fileId" value={file._id} />
                        <input type="hidden" name="redirectTo" value="/admin/files" />
                        <button className="btn btn-danger btn-sm" type="submit"><Icon name="trash" size={14} /></button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!files.length ? <tr><td colSpan={6}><div className="empty">No files{q ? ' with that name' : ' yet'}</div></td></tr> : null}
          </tbody>
        </table>
        </div>
      </div>
    </Shell>
  );
}
