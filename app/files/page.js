import Link from 'next/link';
import { anyUser } from '../../lib/guard';
import {
  getSettings, loadTree, listFiles, fileCounts, listActivities,
} from '../../lib/repo';
import {
  canUpload, canView, canDownload, canEdit, canManage, breadcrumb, visibleFolderIds, rollupCounts,
} from '../../lib/permissions';
import { formatBytes, formatDate, timeAgo, ACTION_LABEL } from '../../lib/format';
import Shell from '../../components/Shell';
import Icon from '../../components/icons';
import UploadBox from '../../components/UploadBox';
import EmployeeFileTable from '../../components/EmployeeFileTable';

function Stat({ icon, label, value, hint }) {
  return (
    <article className="employee-stat">
      <span className="employee-stat-icon"><Icon name={icon} size={16} /></span>
      <span className="employee-stat-label">{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

export default async function FilesPage({ searchParams }) {
  const user = await anyUser();
  const sp = (await searchParams) || {};
  const folderId = sp.folder ? String(sp.folder) : null;
  const q = String(sp.q || '').trim();
  const recent = sp.view === 'recent';

  const [{ branding, storageDriver }, tree] = await Promise.all([getSettings(), loadTree()]);
  const folder = folderId ? tree.folders.find((item) => item._id === folderId) : null;
  const deniedFolder = folder && !canView(user, folder._id, tree) ? folder : null;
  const visible = visibleFolderIds(user, tree);
  const crumbs = folder ? breadcrumb(tree, folder._id) : [];

  if (deniedFolder) {
    return (
      <Shell user={user} branding={branding} active="files" title={deniedFolder.name} subtitle="Restricted folder" backHref={deniedFolder.parentId ? `/files?folder=${encodeURIComponent(deniedFolder.parentId)}` : '/files'}>
        {String(sp.requested || '') === '1' ? <div className="alert alert-ok">Access request sent. Your administrator has been notified.</div> : null}
        <div className="card card-pad deny-card">
          <span className="deny-ico"><Icon name="lockSmall" size={26} /></span>
          <h2>You do not have access to this folder</h2>
          <p>The folder <b>{deniedFolder.name}</b> exists in this workspace, but your account cannot open it. You can request access for your work.</p>
          <form action="/api/access-request" method="post" className="deny-form">
            <input type="hidden" name="folderId" value={deniedFolder._id} />
            <button type="submit" className="btn btn-primary">Request access</button>

          </form>
          <div className="deny-note">Folder access is managed by your administrator.</div>
        </div>
      </Shell>
    );
  }

  const navigationIds = new Set(visible);
  for (const id of visible) for (const ancestor of breadcrumb(tree, id)) navigationIds.add(ancestor._id);
  const sortByName = (a, b) => a.name.localeCompare(b.name, 'en');
  const foldersByParent = new Map();
  for (const item of tree.folders) {
    const key = item.parentId || null;
    if (!foldersByParent.has(key)) foldersByParent.set(key, []);
    foldersByParent.get(key).push(item);
  }
  for (const children of foldersByParent.values()) children.sort(sortByName);
  const subFolders = (recent ? [] : (foldersByParent.get(folder?._id || null) || []))
    .filter((item) => canView(user, item._id, tree) || !navigationIds.has(item._id));
  const sidebarFolders = [];
  const addSidebarChildren = (parentId, depth) => {
    const children = foldersByParent.get(parentId || null) || [];
    for (const item of children) {
      sidebarFolders.push({
        _id: item._id,
        name: item.name,
        depth,
        allowed: canView(user, item._id, tree),
        canManage: canManage(user, item._id, tree),
        canUpload: canUpload(user, item._id, tree),
      });
      addSidebarChildren(item._id, depth + 1);
    }
  };
  addSidebarChildren(null, 0);

  const filesPromise = recent
    ? listFiles({ folderIds: visible, q, limit: 25 })
    : folder
      ? listFiles({ folderId: folder._id, q })
      : listFiles({ folderIds: visible, q, limit: 8 });
  const activityPromise = folder
    ? listActivities({ folderId: folder._id, limit: 7 })
    : listActivities({ folderIds: visible, limit: 7 });
  const [countRows, files, activities] = await Promise.all([
    fileCounts(visible),
    filesPromise,
    activityPromise.catch(() => []),
  ]);
  const counts = rollupCounts({ folders: tree.folders }, countRows);
  const lastActs = Object.fromEntries(activities.filter((activity) => activity.fileId).map((activity) => [activity.fileId, activity]));
  const sidebarWithCounts = sidebarFolders.map((item) => ({ ...item, count: counts[item._id]?.count || 0 }));
  const tableFolders = subFolders.map((item) => ({
    _id: item._id,
    name: item.name,
    description: canView(user, item._id, tree) ? item.description : 'Restricted folder',
    createdAt: item.createdAt,
    size: counts[item._id]?.size || 0,
    allowed: canView(user, item._id, tree),
    canDownload: canDownload(user, item._id, tree),
    canManage: canManage(user, item._id, tree),
    canUpload: canUpload(user, item._id, tree),
  }));
  const tableFiles = files.map((file) => ({
    ...file,
    canDownload: canDownload(user, file.folderId, tree),
    canEdit: canEdit(user, file.folderId, tree),
    canUploadParent: canUpload(user, file.folderId, tree),
    folderName: tree.folders.find((item) => item._id === file.folderId)?.name || '',
  }));
  const accessibleFileCount = countRows.reduce((sum, row) => sum + (row.count || 0), 0);
  const accessibleBytes = countRows.reduce((sum, row) => sum + (row.size || 0), 0);
  const firstName = String(user.name || user.email || '').split(' ')[0];
  const hour = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const title = recent
    ? 'Workspace Home | Recent files'
    : folder
      ? `Workspace Home | Document Library / ${folder.name}`
      : `Workspace Home | Document Library`;
  const subtitle = recent
    ? `Recent files you can access, ${firstName}`
    : folder
      ? `Folder: ${crumbs.map((item) => item.name).join(' / ')}`
      : `${greeting}, ${firstName} - Browse the folders and files shared with you.`;
  const canPut = Boolean(folder && canUpload(user, folder._id, tree));

  return (
    <Shell
      user={user}
      branding={branding}
      active={recent ? 'recent' : 'files'}
      title={title}
      subtitle={subtitle}
      sidebarFolders={sidebarWithCounts}
      folderId={folderId}
      directUpload={storageDriver === 'drive'}
      backHref={folder ? (folder.parentId ? `/files?folder=${encodeURIComponent(folder.parentId)}` : '/files') : recent ? '/files' : undefined}
    >
      {String(sp.requested || '') === '1' ? <div className="alert alert-ok">Access request sent. Your administrator has been notified and will respond.</div> : null}
      {sp.err === 'folder_missing' ? <div className="alert alert-error">This folder no longer exists. Go back to the folders and try again.</div> : null}

      <section className="employee-stats" aria-label="Workspace summary">
        <Stat icon="folder" label="Available folders" value={visible.length} hint="Folders shared with you" />
        <Stat icon="files" label="Total documents" value={accessibleFileCount} hint="In folders you can access" />
        <Stat icon="activity" label="Items in this view" value={subFolders.length + files.length} hint={q ? 'Matching your search' : 'Currently displayed'} />
        <Stat icon="cloud" label="Storage used" value={formatBytes(accessibleBytes)} hint={storageDriver === 'drive' ? 'Google Drive files' : 'Workspace storage'} />
      </section>

      <div className="employee-workspace-layout">
        <aside className="employee-activity-card">
          <div className="employee-panel-head">
            <div><strong>Recent activity</strong><span>Changes in folders you can access</span></div>
            <Link href="/activity">All activity</Link>
          </div>
          <div className="employee-activity-list">
            {activities.length ? activities.map((activity) => (
              <div className="employee-activity-item" key={activity._id}>
                <span className="employee-activity-mark"><Icon name="files" size={14} /></span>
                <div>
                  <strong>{activity.detail || ACTION_LABEL[activity.action] || activity.action}</strong>
                  <span>{activity.actorName} ? {ACTION_LABEL[activity.action] || activity.action}</span>
                  <time>{timeAgo(activity.at)}</time>
                </div>
              </div>
            )) : <div className="employee-activity-empty">Activity on files you can access will appear here.</div>}
          </div>
        </aside>

        <main className="employee-library">
          <div className="employee-library-head">
            <div className="employee-location">

              <span className="employee-folder-icon"><Icon name="folder" size={17} /></span>
              <div>
                <strong>{folder?.name || (recent ? 'Recent files' : 'Document Library')}</strong>
                <span>{folder ? `Folder - ${crumbs.map((item) => item.name).join(' / ')}` : `${visible.length} folders - ${accessibleFileCount} documents`}</span>
              </div>
            </div>
            <form method="get" className="employee-search">
              <Icon name="search" size={16} />
              <input name="q" defaultValue={q} placeholder="Search documents, drawings, transmittals..." aria-label="Search files" />
              {folderId ? <input type="hidden" name="folder" value={folderId} /> : null}
              {recent ? <input type="hidden" name="view" value="recent" /> : null}
              <button className="btn btn-ghost btn-sm" type="submit">Search</button>
            </form>
          </div>
          {canPut
            ? <div className="employee-upload"><UploadBox folderId={folder._id} directUpload={storageDriver === 'drive'} compact /></div>
            : folder ? <div className="employee-upload-denied" role="status">File upload is unavailable in this folder. Ask your administrator to grant you Upload + download access.</div> : null}
          <EmployeeFileTable files={tableFiles} folders={tableFolders} lastActs={lastActs} folderId={folderId} isRecent={recent} canManageFolder={folder ? canManage(user, folder._id, tree) : user.role === 'admin'} canUploadFolder={canPut} canDownloadFolder={Boolean(folder && canDownload(user, folder._id, tree))} />
        </main>
      </div>
    </Shell>
  );
}
