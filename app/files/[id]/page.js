import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { anyUser } from '../../../lib/guard';
import { getSettings, getFile, loadTree, listActivitiesPage } from '../../../lib/repo';
import { canEdit, canView, canDownload, breadcrumb } from '../../../lib/permissions';
import { formatBytes, formatDateTime, fileKind, timeAgo, ACTION_LABEL, ACTION_ICON } from '../../../lib/format';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';
import Pager from '../../../components/Pager';
import FilePreview from '../../../components/FilePreview';

const TONE = {
  upload: { bg: '#eefaf3', fg: '#157a4a' },
  download: { bg: '#eaf2ff', fg: '#1c56a8' },
  rename: { bg: '#fdf6e9', fg: '#a97a12' },
  delete: { bg: '#fdf1f0', fg: '#b73a34' },
};

export default async function FilePage({ params, searchParams }) {
  const user = await anyUser();
  const { id } = await params;
  const sp = (await searchParams) || {};
  const [{ branding }, tree, file] = await Promise.all([getSettings(), loadTree(), getFile(id)]);
  if (!file) notFound();
  if (!canView(user, file.folderId, tree)) redirect('/files');

  const page = Number(sp.page) || 1;
  const trail = await listActivitiesPage({ fileId: file._id, page });
  const acts = trail.items;
  const kind = fileKind(file.name, file.mimeType);
  const crumbs = breadcrumb(tree, file.folderId);
  const editable = canEdit(user, file.folderId, tree);
  const downloadable = canDownload(user, file.folderId, tree);
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;

  return (
    <Shell
      user={user}
      branding={branding}
      active="files"
      title={file.name}
      subtitle={`${crumbs.map((c) => c.name).join(' / ')}`}
      actions={
        <>
          {downloadable ? (
            <a className="btn btn-primary" href={'/api/files/' + file._id + '/download'}>
              <Icon name="download" size={16} /> Download
            </a>
          ) : null}
          <Link className="btn btn-ghost" href={`/files?folder=${file.folderId}`}>
            Back to folder
          </Link>
        </>
      }
    >
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="grid" style={{ gridTemplateColumns: '1fr 1.35fr', alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
              <div className={`file-ico ${kind.cls}`} style={{ width: 46, height: 46, fontSize: 12 }}>
                {kind.label}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{file.name}</div>
                <div className="file-meta">
                  {formatBytes(file.size)} · v{file.version || 1}
                </div>
              </div>
            </div>

            <div className="kv">
              <span>Folder</span>
              <span>{crumbs.map((c) => c.name).join(' / ')}</span>
            </div>
            <div className="kv">
              <span>uploaded</span>
              <span>{file.uploadedByName || '—'}</span>
            </div>
            <div className="kv">
              <span>Uploaded</span>
              <span>{formatDateTime(file.createdAt)}</span>
            </div>
            <div className="kv">
              <span>Last edited by</span>
              <span>{file.updatedByName || file.uploadedByName || '—'}</span>
            </div>
            <div className="kv">
              <span>Last edited</span>
              <span>{formatDateTime(file.updatedAt || file.createdAt)}</span>
            </div>
            <div className="kv">
              <span>Type</span>
              <span className="mono" style={{ fontSize: 12, maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.mimeType}>
                {file.mimeType || '—'}
              </span>
            </div>
          </div>

          {editable ? (
            <div className="card card-pad">
              <h3 style={{ fontSize: 14.5, marginBottom: 12 }}>Edit</h3>
              <form action={`/api/files/${file._id}/rename`} method="post" className="row-form" data-validate>
                <div className="field" style={{ flex: 1 }}>
                  <label>File name</label>
                  <input name="name" defaultValue={file.name} required data-v="filename" />
                </div>
                <button className="btn btn-primary" type="submit">
                  <Icon name="edit" size={15} /> Save
                </button>
              </form>
              {user.role === 'admin' ? (
                <form action="/api/admin/files" method="post" style={{ marginTop: 10 }}>
                  <input type="hidden" name="fileId" value={file._id} />
                  <input type="hidden" name="redirectTo" value={`/files?folder=${file.folderId}`} />
                  <button className="btn btn-danger btn-sm" type="submit">
                    <Icon name="trash" size={14} /> Delete file
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <FilePreview fileId={file._id} fileName={file.name} />
          <div className="card">
          <div className="card-head">
            <h3>File log</h3>
            <span className="meta">{trail.total} entries — newest first</span>
          </div>
          {acts.length ? (
            <div className="timeline">
              {acts.map((a) => {
                const tone = TONE[a.action] || TONE.upload;
                return (
                  <div className="tl-item" key={a._id} data-act-id={a._id} data-action={a.action}>
                    <span className="tl-dot" style={{ background: tone.bg, color: tone.fg }}>
                      <Icon name={ACTION_ICON[a.action] || 'files'} size={15} />
                    </span>
                    <div className="tl-body">
                      <div className="tl-title">
                        <b>{a.actorName}</b> — {ACTION_LABEL[a.action] || a.action}
                        {a.meta?.version ? ` (v${a.meta.version})` : ''}
                      </div>
                      <div className="tl-meta">
                        {formatDateTime(a.at)} · {timeAgo(a.at)}
                        {a.detail && a.detail !== file.name ? ` · ${a.detail}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty">No activity recorded on this file</div>
          )}
          <Pager page={trail.page} pages={trail.pages} total={trail.total} pageSize={trail.pageSize} basePath={'/files/' + file._id} />
          </div>
        </div>
      </div>
    </Shell>
  );
}
