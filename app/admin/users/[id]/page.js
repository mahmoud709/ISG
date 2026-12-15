import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adminUser } from '../../../../lib/guard';
import { getSettings, getUser, loadTree } from '../../../../lib/repo';
import { accessTable, LEVEL_LABELS } from '../../../../lib/permissions';
import Shell from '../../../../components/Shell';
import Icon from '../../../../components/icons';

export default async function UserAccessPage({ params }) {
  const admin = await adminUser();
  const { id } = await params;
  const [{ branding }, user, tree] = await Promise.all([getSettings(), getUser(id), loadTree()]);
  if (!user) notFound();

  const rows = accessTable(tree, user);
  const granted = rows.filter((r) => r.level !== 'none');
  const explicitCount = rows.filter((r) => r.explicit).length;

  return (
    <Shell
      user={admin}
      branding={branding}
      active="users"
      title={user.name}
      subtitle={`${user.email || user.username} — ${granted.length} of ${rows.length} folders reachable`}
      actions={<Link href="/admin/users" className="btn btn-ghost">Back to users</Link>}
    >
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <p className="note" style={{ margin: 0 }}>
          Effective access for this person on every folder and subfolder. {explicitCount} folder(s) carry a setting
          of their own; everything else follows the nearest parent above it. A folder showing “No access” is hidden
          from this person entirely, and the server refuses uploads, downloads and renames there.
        </p>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Effective access ({rows.length} folders)</h3>
          <Link href="/admin/folders" className="meta">Open folder permissions</Link>
        </div>
        <div className="table-scroll">
        <table>
          <thead>
            <tr><th>Folder</th><th>Path</th><th>Effective access</th><th>Where it comes from</th></tr>
          </thead>
          <tbody>
            {rows.map(({ folder, level, explicit, inherited, sourceName, path }) => (
              <tr key={folder._id}>
                <td>
                  <Link href={`/admin/folders/${folder._id}`} className="file-name" style={{ fontSize: 13.5 }}>
                    {folder.name}
                  </Link>
                </td>
                <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{path}</td>
                <td>
                  <span className={`tag ${level === 'none' ? 'tag-off' : 'tag-ok'}`}>{LEVEL_LABELS[level]}</span>
                </td>
                <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>
                  {explicit ? 'Set on this folder' : inherited ? `Inherited from ${sourceName}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Icon name="lockSmall" size={16} />
          <span className="note" style={{ margin: 0 }}>
            To change any of this, open the folder and set the level for this person there.
          </span>
        </div>
      </div>
    </Shell>
  );
}
