import Link from 'next/link';
import { redirect } from 'next/navigation';
import { anyUser } from '../../lib/guard';
import { getSettings, loadTree, listFiles, fileCounts, lastActivityByFile, listNotifications } from '../../lib/repo';
import { canUpload, canView, childFolders, breadcrumb, visibleFolderIds, rollupCounts } from '../../lib/permissions';
import { formatBytes, formatDate, fileKind, timeAgo, ACTION_LABEL } from '../../lib/format';
import Shell from '../../components/Shell';
import Icon from '../../components/icons';
import UploadBox from '../../components/UploadBox';

function Tree({ tree, counts, parentId, user, activeId, depth = 0 }) {
  const items = childFolders(tree, parentId, user);
  if (!items.length) return null;
  return (
    <div>
      {items.map((folder) => {
        const c = counts[folder._id]?.count || 0;
        return (
          <div key={folder._id}>
            {canView(user, folder._id, tree) ? (
              <Link
                href={`/files?folder=${folder._id}`}
                className={`tree-item ${activeId === folder._id ? 'active' : ''}`}
                style={{ paddingInlineStart: 16 + depth * 18 }}
              >
                <Icon name="folder" />
                <span>{folder.name}</span>
                {c ? <span className="tree-count">{c}</span> : null}
              </Link>
            ) : (
              <div className="tree-item tree-path" aria-label={`Path to shared folder through ${folder.name}`} style={{ paddingInlineStart: 16 + depth * 18 }}>
                <Icon name="folder" />
                <span>{folder.name}</span>
                <span className="tree-count">Shared subfolder below</span>
              </div>
            )}
            <Tree tree={tree} counts={counts} parentId={folder._id} user={user} activeId={activeId} depth={depth + 1} />
          </div>
        );
      })}
    </div>
  );
}

function sectionIcon(name = '') {
  const n = name.toLowerCase();
  if (n.includes('human') || n.includes('hr')) return 'users';
  if (n.includes('document')) return 'folder';
  if (n.includes('tender') || n.includes('proposal')) return 'files';
  if (n.includes('project')) return 'dashboard';
  if (n.includes('hse') || n.includes('quality')) return 'shield';
  if (n.includes('finance') || n.includes('admin')) return 'cloud';
  if (n.includes('form') || n.includes('request')) return 'edit';
  if (n.includes('management')) return 'activity';
  return 'folder';
}

export default async function FilesPage({ searchParams }) {
  const user = await anyUser();
  const sp = (await searchParams) || {};
  const folderId = sp.folder ? String(sp.folder) : null;
  const q = String(sp.q || '').trim();
  const recent = sp.view === 'recent';

  const [{ branding, storageDriver }, tree] = await Promise.all([getSettings(), loadTree()]);
  const deniedFolder = folderId && !canView(user, folderId, tree) ? tree.folders.find((f) => f._id === folderId) : null;
  if (deniedFolder) {
    const requested = String(sp.requested || '') === '1';
    return (
      <Shell user={user} branding={branding} active="files" title={deniedFolder.name} subtitle="Locked folder">
        {requested ? <div className="alert alert-ok">Access request sent. Your administrator has been notified and will respond.</div> : null}
        <div className="card card-pad deny-card">
          <span className="deny-ico"><Icon name="lockSmall" size={26} /></span>
          <h2>You do not have access to this folder</h2>
          <p>
            The folder <b>{deniedFolder.name}</b> exists in this workspace, but you do not have permission to open it. If your work needs it, request access and an administrator will review the request.
          </p>
          <form action="/api/access-request" method="post" className="deny-form">
            <input type="hidden" name="folderId" value={deniedFolder._id} />
            <button type="submit" className="btn btn-primary">Request access</button>
            <Link href="/files" className="btn btn-ghost">Back to folders</Link>
          </form>
          <div className="deny-note">Permissions are set by the administrator for each employee individually.</div>
        </div>
      </Shell>
    );
  }

  const folder = folderId ? tree.folders.find((f) => f._id === folderId) : null;
  const crumbs = folder ? breadcrumb(tree, folder._id) : [];
  // Inaccessible ancestors stay as navigation paths only; their contents remain private.
  const sortByName = (a, b) => a.name.localeCompare(b.name, 'ar');
  const visible = visibleFolderIds(user, tree);
  const navigationFolders = new Set(visible);
  for (const id of visible) {
    for (const ancestor of breadcrumb(tree, id)) navigationFolders.add(ancestor._id);
  }
  const subFolders = (recent
    ? []
    : folder
      ? tree.folders.filter((f) => (f.parentId || null) === folder._id).sort(sortByName)
      : tree.folders.filter((f) => !f.parentId).sort(sortByName)
  ).filter((f) => canView(user, f._id, tree) || !navigationFolders.has(f._id));
  const counts = rollupCounts(tree, await fileCounts());

  let files;
  if (recent) files = await listFiles({ folderIds: visible, q, limit: 25 });
  else if (folder) files = await listFiles({ folderId: folder._id, q });
  else files = await listFiles({ folderIds: visible, q, limit: 8 });

  const lastActs = await lastActivityByFile(files.map((f) => f._id));
  const notes = await listNotifications(user._id, { pageSize: 3 }).catch(() => ({ items: [] }));
  const firstName = String(user.name || user.email || '').split(' ')[0];
  const hour = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const openFolders = visible.length;
  const totalFiles = Object.entries(counts).filter(([id]) => visible.includes(id)).reduce((sum, [, v]) => sum + (v.count || 0), 0);
  const unreadNotes = notes.items.filter((n) => !n.read).length;
  const canPut = folder ? canUpload(user, folder._id, tree) : false;
  const directUpload = storageDriver === 'drive';

  const title = recent ? 'Recent files' : folder ? folder.name : `${greeting}, ${firstName}`;
  const subtitle = recent
    ? 'The latest files in the places you can access'
    : folder
      ? `Folder: ${crumbs.map((c) => c.name).join(' / ')}`
      : `${openFolders} folders and ${totalFiles} files are open to you${unreadNotes ? `, and ${unreadNotes} new notification${unreadNotes > 1 ? 's are' : ' is'} waiting` : ''}.`;

  return (
    <Shell user={user} branding={branding} active={recent ? 'recent' : 'files'} title={title} subtitle={subtitle}>
      {String(sp.requested || '') === '1' ? (
        <div className="alert alert-ok">Access request sent. Your administrator has been notified and will respond.</div>
      ) : null}
      {sp.err === 'folder_missing' ? (
        <div className="alert alert-error">This folder no longer exists. It may have been deleted, or the link is out of date. Go back to the folders and try again.</div>
      ) : null}
      <div className="split">
        <div style={{ display: 'grid', gap: 16 }}>
        <div className="card">
          <div className="card-head">
            <h3>Folders</h3>
            <span className="meta">{visible.length} available</span>
          </div>
          <div className="tree">
            <Link href="/files" className={`tree-item ${!folderId && !recent ? 'active' : ''}`}>
              <Icon name="home" />
              <span>My files</span>
            </Link>
            <Tree tree={tree} counts={counts} parentId={null} user={user} activeId={folderId} />
          </div>
        </div>

        {!folder && !recent ? (
          <div className="card">
            <div className="card-head">
              <h3>Latest for you</h3>
              <Link href="/notifications" className="meta">All</Link>
            </div>
            <div style={{ padding: '6px 0 10px' }}>
              {notes.items.length ? notes.items.map((n) => (
                <Link key={n._id} href={n.link || '/notifications'} className="note-item">
                  <span className={`note-dot ${n.read ? 'read' : ''}`} />
                  <span style={{ minWidth: 0 }}>
                    <span className="note-title">{n.title}</span>
                    <span className="note-meta">{timeAgo(n.createdAt)}</span>
                  </span>
                </Link>
              )) : <div className="empty" style={{ padding: '18px 16px' }}>Nothing new. Uploads and changes in your folders show up here.</div>}
            </div>
          </div>
        ) : null}
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div className="card-head">
              <div className="crumbs" style={{ margin: 0 }}>
                <Link href="/files">My files</Link>
                {crumbs.map((c) => (
                  <span key={c._id} style={{ display: 'contents' }}>
                    <span className="sep">/</span>
                    <Link href={`/files?folder=${c._id}`} className={c._id === folderId ? 'current' : ''}>
                      {c.name}
                    </Link>
                  </span>
                ))}
              </div>
              <form method="get" className="search">
                <Icon name="search" />
                <input name="q" defaultValue={q} placeholder="Search by file name…" />
                {folderId ? <input type="hidden" name="folder" value={folderId} /> : null}
              </form>
            </div>

            {canPut ? (
              <div className="card-pad" style={{ paddingBottom: 6 }}>
                <UploadBox folderId={folder._id} directUpload={directUpload} />
              </div>
            ) : null}

            {!folder && !recent ? (
              <div className="card-pad" style={{ paddingBottom: 0 }}>
                <div className="wp-hero">
                  <div className="wp-hero-logo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={branding.logo} alt={branding.companyName} />
                  </div>
                  <div className="wp-hero-name">{branding.companyName}</div>
                  <div className="wp-hero-tag">{branding.companyTagline || branding.tagline}</div>
                  <div className="wp-hero-divider" />
                  <div className="wp-hero-title">Company Digital Workplace</div>
                  <div className="wp-hero-sub">One place for people, projects and knowledge</div>
                </div>
              </div>
            ) : null}

            {subFolders.length ? (
              <div className="card-pad" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: 14 }}>
                {subFolders.map((f) => {
                  const allowed = canView(user, f._id, tree);
                  const icon = sectionIcon(f.name);
                  return (
                    <Link
                      key={f._id}
                      href={`/files?folder=${f._id}`}
                      className={`section-card ${allowed ? '' : 'locked'}`}
                    >
                      <span className="section-ico"><Icon name={allowed ? icon : 'lockSmall'} size={19} /></span>
                      <span className="section-title">{f.name}</span>
                      <span className="section-sub">
                        {allowed
                          ? f.description || `${counts[f._id]?.count || 0} file${(counts[f._id]?.count || 0) === 1 ? '' : 's'}`
                          : 'Locked — open to request access'}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : null}

            <div style={{ paddingTop: 4 }}>
              {files.length ? (
                files.map((file) => {
                  const kind = fileKind(file.name, file.mimeType);
                  const last = lastActs[file._id];
                  return (
                    <div className="file-row" key={file._id}>
                      <div className={`file-ico ${kind.cls}`}>{kind.label}</div>
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/files/${file._id}`} className="file-name" style={{ display: 'block' }}>
                          {file.name}
                        </Link>
                        <div className="file-meta">
                          {formatBytes(file.size)} · uploaded {file.uploadedByName || '—'} · {formatDate(file.createdAt)}
                          {recent ? ` · ${tree.folders.find((f) => f._id === file.folderId)?.name || ''}` : ''}
                        </div>
                        {last ? (
                          <div className="file-meta" style={{ color: '#8a6a1c' }}>
                            Last action: {ACTION_LABEL[last.action] || last.action} — {last.actorName} {timeAgo(last.at)}
                          </div>
                        ) : null}
                      </div>
                      <div className="file-actions">
                        <Link className="btn btn-ghost btn-sm" href={`/files/${file._id}`}>
                          <Icon name="activity" size={15} /> Log
                        </Link>
                        <a className="btn btn-ghost btn-sm" href={`/api/files/${file._id}/download`}>
                          <Icon name="download" size={15} /> Download
                        </a>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="empty">
                  <div className="big">🗂️</div>
                  {q ? 'No files match that name' : folder ? 'This folder is empty' : 'No files available to you yet'}
                </div>
              )}
            </div>
          </div>

          {!recent ? (
            <div className="card card-pad" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span style={{ width: 34, height: 34, borderRadius: 9, background: '#eef2f8', display: 'grid', placeItems: 'center', color: 'var(--navy-2)' }}>
                <Icon name="shield" size={17} />
              </span>
              <p className="note" style={{ margin: 0 }}>
                You only see the folders administration has granted you. If you need another folder, contact your administrator.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}
