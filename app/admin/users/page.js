import Link from 'next/link';
import { adminUser } from '../../../lib/guard';
import { getSettings, listUsers } from '../../../lib/repo';
import { formatDate, initials } from '../../../lib/format';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';
import FormGuard from '../../../components/FormGuard';

export default async function UsersPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;
  const [{ branding }, users] = await Promise.all([getSettings(), listUsers()]);

  return (
    <Shell user={user} branding={branding} active="users" title="Users" subtitle="Create employee accounts, suspend an account, or reset a password. Everyone signs in with an email and a password.">
      <FormGuard />
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, marginBottom: 14 }}>Add user</h3>
        <form action="/api/admin/users" method="post" className="row-form user-create-form" data-validate>
          <input type="hidden" name="action" value="create" />
          <div className="field"><label>Full name</label><input name="name" required placeholder="Ahmed Sami" data-v="name" /></div>
          <div className="field">
            <label>Email</label>
            <input name="email" type="email" required placeholder="ahmed@isg.ae" dir="ltr" data-v="email" aria-invalid={err === 'taken' ? 'true' : undefined} className={err === 'taken' ? 'invalid' : undefined} />
            {err === 'taken' ? <div className="field-err">That email already has an account. Use a different address or edit the existing account.</div> : null}
          </div>
          <div className="field"><label>Password</label><input name="password" required minLength={6} placeholder="6 characters minimum" dir="ltr" data-v="password" data-min="6" /></div>
          <div className="field"><label>Job title</label><input name="jobTitle" placeholder="Document control engineer" /></div>
          <div className="field" style={{ maxWidth: 160 }}>
            <label>Access</label>
            <select name="role" defaultValue="employee"><option value="employee">Employee</option><option value="admin">Administrator</option></select>
          </div>
          <button type="submit" className="btn btn-primary"><Icon name="plus" size={16} /> Create account</button>
        </form>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Accounts ({users.length})</h3>
          <span className="meta">Administrators see every file automatically</span>
        </div>
        <div className="table-scroll">
        <table className="users-table">
          <thead>
            <tr>
              <th>Name</th><th>Email</th><th>Job title</th><th>Access</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>{initials(u.name || u.email)}</span>
                    <span style={{ fontWeight: 600 }}>{u.name || u.email}</span>
                  </div>
                </td>
                <td><Link href={`/admin/users/${u._id}`} className="mono">{u.email || u.username}</Link></td>
                <td style={{ color: 'var(--muted)' }}>{u.jobTitle || '—'}</td>
                <td><span className={`tag ${u.role === 'admin' ? 'tag-admin' : 'tag-emp'}`}>{u.role === 'admin' ? 'Administrator' : 'Employee'}</span></td>
                <td><span className={`tag ${u.active === false ? 'tag-off' : 'tag-ok'}`}>{u.active === false ? 'Suspended' : 'Active'}</span></td>
                <td>
                  <div className="row-actions">
                    <form action="/api/admin/users" method="post" className="inline-form">
                      <input type="hidden" name="action" value="toggle" />
                      <input type="hidden" name="userId" value={u._id} />
                      <button className="btn btn-ghost btn-sm btn-icon" type="submit" title={u.active === false ? 'Activate this account' : 'Suspend this account'} aria-label={u.active === false ? 'Activate' : 'Suspend'}>
                        <Icon name={u.active === false ? 'check' : 'lockSmall'} size={14} />
                      </button>
                    </form>
                    <form action="/api/admin/users" method="post" className="inline-form" data-validate>
                      <input type="hidden" name="action" value="reset" />
                      <input type="hidden" name="userId" value={u._id} />
                      <input className="mini-input" name="password" placeholder="New password" minLength={6} required dir="ltr" data-v="password" data-min="6" aria-label={`New password for ${u.name || u.email}`} />
                      <button className="btn btn-ghost btn-sm" type="submit">Set</button>
                    </form>
                    {u.role === 'admin' ? null : (
                      <form action="/api/admin/users" method="post" className="inline-form">
                        <input type="hidden" name="action" value="delete" />
                        <input type="hidden" name="userId" value={u._id} />
                        <button className="btn btn-danger btn-sm btn-icon" type="submit" title="Delete this account" aria-label="Delete"><Icon name="trash" size={14} /></button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </Shell>
  );
}
