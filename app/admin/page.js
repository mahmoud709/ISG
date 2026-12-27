import Link from 'next/link';
import { adminUser } from '../../lib/guard';
import { getSettings, counts, listFiles, listUsers, listActivities, listAccessRequests } from '../../lib/repo';
import { getStorage, driverName } from '../../lib/storage';
import { formatBytes, formatDateTime, fileKind } from '../../lib/format';
import Shell from '../../components/Shell';
import Icon from '../../components/icons';
import ActivityFeed from '../../components/ActivityFeed';

export default async function AdminDashboard() {
  const user = await adminUser();
  const settings = await getSettings();
  const [stats, files, users, activities, pendingRequests] = await Promise.all([
    counts(),
    listFiles({ limit: 6 }),
    listUsers(),
    listActivities({ limit: 7 }),
    listAccessRequests({ status: 'pending', pageSize: 1 }),
  ]);

  let usage = { used: stats.size, limit: 15 * 1024 ** 3 };
  try {
    const storage = await getStorage();
    usage = await storage.usage();
  } catch {}

  const employees = users.filter((u) => u.role !== 'admin');
  const pct = usage.used && usage.limit ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  const driver = await driverName();
  const connected = Boolean(settings.google?.refreshTokenEnc);

  return (
    <Shell
      user={user}
      branding={settings.branding}
      active="dashboard"
      title={`Welcome, ${user.name || user.username}`}
      subtitle="A quick view of company files and team access"
      actions={
        <>
          <Link href="/admin/requests" className="btn btn-ghost">
            <Icon name="lock" size={16} /> Access requests{pendingRequests.total ? ` (${pendingRequests.total})` : ''}
          </Link>
          <Link href="/admin/users" className="btn btn-ghost">
            <Icon name="users" size={16} /> New user
          </Link>
          <Link href="/admin/folders" className="btn btn-primary">
            <Icon name="plus" size={16} /> New folder
          </Link>
        </>
      }
    >
      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="label"><span className="ico"><Icon name="users" /></span> Employees</div>
          <div className="value">{employees.length} <small>accounts</small></div>
        </div>
        <div className="stat">
          <div className="label"><span className="ico"><Icon name="folder" /></span> Folders</div>
          <div className="value">{stats.folders}</div>
        </div>
        <div className="stat">
          <div className="label"><span className="ico"><Icon name="files" /></span> Files</div>
          <div className="value">{stats.files}</div>
        </div>
        <div className="stat">
          <div className="label"><span className="ico"><Icon name="cloud" /></span> Storage used</div>
          <div className="usage-line">
            <b>{formatBytes(usage.used)}</b>
          </div>
          <div className="usage-sub">of {formatBytes(usage.limit)} available</div>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1.55fr 1fr', alignItems: 'start' }}>
        <div className="card">
          <div className="card-head">
            <h3>Recent activity</h3>
            <Link href="/admin/activity" className="meta">Full log</Link>
          </div>
          <ActivityFeed items={activities} />
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ fontSize: 15 }}>Storage status</h3>
              <span className={`tag ${driver === 'drive' ? 'tag-drive' : 'tag-local'}`}>{driver === 'drive' ? 'Google Drive' : 'Local disk'}</span>
            </div>
            <p className="note">{driver === 'drive' ? 'Files go straight from the browser to Drive.' : 'Demo mode: files are stored on the server disk.'}</p>
            <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>Google account</span>
                <span className={`tag ${connected ? 'tag-ok' : 'tag-off'}`}>{connected ? 'Connected' : 'Not connected'}</span>
              </div>
              <Link href="/admin/google" className="btn btn-ghost btn-sm" style={{ justifyContent: 'center' }}>
                <Icon name="link" size={15} /> Manage connection
              </Link>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Recent files</h3>
              <Link href="/admin/files" className="meta">View all</Link>
            </div>
            {files.length ? (
              files.map((file) => {
                const kind = fileKind(file.name, file.mimeType);
                return (
                  <div className="file-row" key={file._id} style={{ padding: '9px 22px' }}>
                    <div className={`file-ico ${kind.cls}`} style={{ width: 30, height: 30, fontSize: 10 }}>{kind.label}</div>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/files/${file._id}`} className="file-name" style={{ fontSize: 13.5 }}>{file.name}</Link>
                      <div className="file-meta">{file.uploadedByName} · {formatDateTime(file.createdAt)}</div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">No files yet</div>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
