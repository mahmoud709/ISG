import Link from 'next/link';
import { anyUser } from '../../lib/guard';
import { getSettings, listActivities } from '../../lib/repo';
import { formatDate, initials } from '../../lib/format';
import Shell from '../../components/Shell';
import Icon from '../../components/icons';
import FormGuard from '../../components/FormGuard';

export default async function AccountPage({ searchParams }) {
  const user = await anyUser();
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;
  const [{ branding }, acts] = await Promise.all([
    getSettings(),
    listActivities({ actorId: user._id, limit: 8 }),
  ]);

  return (
    <Shell
      user={user}
      branding={branding}
      active="account"
      title="My account"
      subtitle="Your details and your password. Nobody can see your password, not even the administrator."
      actions={<Link href={user.role === 'admin' ? '/admin' : '/files'} className="btn btn-ghost">Back</Link>}
    >
      <FormGuard />
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'start' }}>
        <div className="card card-pad">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span className="avatar" style={{ width: 44, height: 44, fontSize: 15 }}>{initials(user.name || user.email)}</span>
            <div>
              <div style={{ fontWeight: 700 }}>{user.name || user.email}</div>
              <div className="file-meta">{user.role === 'admin' ? 'Administrator' : user.jobTitle || 'Employee'}</div>
            </div>
          </div>
          <div className="kv"><span>Email</span><span className="mono">{user.email}</span></div>
          <div className="kv"><span>Job title</span><span>{user.jobTitle || '—'}</span></div>
          <div className="kv"><span>Account created</span><span>{formatDate(user.createdAt)}</span></div>
          <div className="kv"><span>Status</span><span className={`tag ${user.active === false ? 'tag-off' : 'tag-ok'}`}>{user.active === false ? 'Suspended' : 'Active'}</span></div>
          <p className="note" style={{ marginTop: 14 }}>
            Your name, job title and email are set by the administrator. Ask them to change those. You can change your own password here.
          </p>
        </div>

        <div className="card card-pad">
          <h3 style={{ fontSize: 15, marginBottom: 4 }}>Change your password</h3>
          <p className="note" style={{ marginBottom: 14 }}>You stay signed in after changing it. Anyone signed in elsewhere with the old password will need the new one.</p>
          <form action="/api/account/password" method="post" data-validate>
            <div className="field">
              <label>Current password</label>
              <input name="current" type="password" required autoComplete="current-password" data-v="password" data-min="1" dir="ltr" />
            </div>
            <div className="field">
              <label>New password</label>
              <input id="newPassword" name="password" type="password" required autoComplete="new-password" data-v="password" data-min="6" placeholder="At least 6 characters" dir="ltr" />
            </div>
            <div className="field">
              <label>Repeat new password</label>
              <input name="confirm" type="password" required autoComplete="new-password" data-v="match" data-match="#newPassword" dir="ltr" />
            </div>
            <button className="btn btn-primary" type="submit"><Icon name="lockSmall" size={15} /> Update password</button>
          </form>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>My recent activity</h3>
          <span className="meta">Last 8 actions recorded under your name</span>
        </div>
        <div className="table-scroll compact-table-scroll">
        <table className="account-activity-table">
          <tbody>
            {acts.length ? acts.map((a) => (
              <tr key={a._id}>
                <td style={{ width: 170, color: 'var(--muted)', fontSize: 13 }}>{formatDate(a.at)}</td>
                <td>{a.detail || a.action}</td>
              </tr>
            )) : <tr><td><div className="empty">No activity recorded yet.</div></td></tr>}
          </tbody>
        </table>
        </div>
      </div>
    </Shell>
  );
}
