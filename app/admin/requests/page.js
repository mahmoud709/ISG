import Link from 'next/link';
import { adminUser } from '../../../lib/guard';
import { formatDateTime } from '../../../lib/format';
import { getSettings, listAccessRequests } from '../../../lib/repo';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';
import Pager from '../../../components/Pager';

const STATUSES = [
  { id: 'pending', label: 'Pending', icon: 'activity' },
  { id: 'approved', label: 'Approved', icon: 'check' },
  { id: 'rejected', label: 'Rejected', icon: 'close' },
];
const LEVELS = [
  ['view', 'View only'],
  ['download', 'View and download'],
  ['upload', 'Upload and download'],
  ['edit', 'Edit files'],
  ['manage', 'Manage folder'],
];
const RESULT_TEXT = {
  approved: 'Request approved. The employee has been notified.',
  rejected: 'Request rejected. The employee has been notified. You can approve it later from Rejected.',
  invalid: 'That request or decision is invalid. Refresh and try again.',
  'already-final': 'This request has already been approved.',
  'already-updated': 'Another administrator already updated this request. Refresh the list.',
  'user-inactive': 'The requester account is inactive. No decision was applied.',
  'folder-missing': 'The requested folder no longer exists.',
};

export default async function AdminRequestsPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const status = ['pending', 'approved', 'rejected'].includes(String(sp.status || 'pending')) ? String(sp.status || 'pending') : 'pending';
  const page = Number(sp.page) || 1;
  const [{ branding }, result] = await Promise.all([
    getSettings(),
    listAccessRequests({ status, page }),
  ]);
  const { items, total, pages, page: current, pageSize, counts } = result;
  const message = RESULT_TEXT[String(sp.result || '')];

  return (
    <Shell user={user} branding={branding} active="requests" title="Access requests" subtitle="Review employee requests, set the right access level, and track every decision.">
      {message ? <div className={`alert ${['approved', 'rejected'].includes(String(sp.result)) ? 'alert-ok' : 'alert-error'}`} role="status">{message}</div> : null}

      <div className="grid grid-3 request-stats">
        {STATUSES.map((item) => (
          <Link href={`/admin/requests?status=${item.id}`} className={`stat request-stat ${status === item.id ? 'selected' : ''}`} key={item.id}>
            <div className="label"><span className="ico"><Icon name={item.icon} size={16} /></span>{item.label}</div>
            <div className="value">{counts[item.id] || 0}</div>
          </Link>
        ))}
      </div>

      <section className="card request-card">
        <div className="card-head">
          <div><h3>{status[0].toUpperCase() + status.slice(1)} requests</h3><div className="meta">{total} {total === 1 ? 'request' : 'requests'} · newest first</div></div>
          <Link href="/admin/folders" className="btn btn-ghost btn-sm"><Icon name="folder" size={15} /> Folder permissions</Link>
        </div>
        {items.length ? (
          <div className="request-list">
            {items.map((item) => (
              <article className="request-row" key={item._id}>
                <div className="request-person">
                  <span className="request-avatar">{String(item.userName || '?').trim().slice(0, 1).toUpperCase()}</span>
                  <div className="request-main">
                    <strong>{item.userName || 'Employee'}</strong>
                    {item.userEmail ? <span className="request-email">{item.userEmail}</span> : null}
                  </div>
                </div>
                <div className="request-folder">
                  <span className="request-label">Folder</span>
                  <strong><Icon name="folder" size={15} /> {item.folderName || 'Folder removed'}</strong>
                  <span className="request-time">Requested {formatDateTime(item.createdAt)}</span>
                </div>
                <div className="request-status-block">
                  <span className={`tag request-status ${item.status}`}>{item.status}</span>
                  {item.decisionByName ? <span className="request-time">By {item.decisionByName} · {formatDateTime(item.decidedAt)}</span> : null}
                  {item.status === 'approved' && item.grantedLevel ? <span className="request-time">Granted: {LEVELS.find(([value]) => value === item.grantedLevel)?.[1] || item.grantedLevel}</span> : null}
                  {item.decisionNote ? <span className="request-note">“{item.decisionNote}”</span> : null}
                </div>
                {item.status === 'pending' || item.status === 'rejected' ? (
                  <div className="request-actions">
                    {item.status === 'rejected' ? <span className="request-time">This request can be approved now.</span> : null}
                    <form action="/api/admin/requests" method="post" className="request-decision-form">
                      <input type="hidden" name="requestId" value={item._id} />
                      <input type="hidden" name="decision" value="approve" />
                      <select name="level" aria-label={`Access level for ${item.userName}`} defaultValue="view">
                        {LEVELS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                      </select>
                      <input name="note" aria-label="Optional note to employee" maxLength={500} placeholder="Optional note" />
                      <button className="btn btn-primary btn-sm" type="submit"><Icon name="check" size={15} /> Approve</button>
                    </form>
                    {item.status === 'pending' ? (
                      <form action="/api/admin/requests" method="post" className="request-reject-form">
                        <input type="hidden" name="requestId" value={item._id} />
                        <input type="hidden" name="decision" value="reject" />
                        <input name="note" aria-label="Optional reason for rejection" maxLength={500} placeholder="Optional reason" />
                        <button className="btn btn-danger btn-sm" type="submit">Reject</button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="request-empty"><span className="ico"><Icon name="lock" size={20} /></span><strong>No {status} requests</strong><span>New employee requests will appear here with their current status.</span></div>
        )}
        <Pager page={current} pages={pages} total={total} pageSize={pageSize} basePath="/admin/requests" params={{ status }} />
      </section>
    </Shell>
  );
}
