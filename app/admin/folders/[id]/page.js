import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adminUser } from '../../../../lib/guard';
import { getSettings, loadTree, getFolder, listFiles, listUsers, listActivities } from '../../../../lib/repo';
import { folderPath, effectiveAccess, grantFor, LEVELS, LEVEL_LABELS, normalizeLevel, folderById } from '../../../../lib/permissions';
import { formatBytes, formatDate, fileKind } from '../../../../lib/format';
import Shell from '../../../../components/Shell';
import Icon from '../../../../components/icons';
import UploadBox from '../../../../components/UploadBox';
import ActivityFeed from '../../../../components/ActivityFeed';
import PermissionBulkActions from '../../../../components/PermissionBulkActions';

export default async function FolderPermissionsPage({ params, searchParams }) {
  const user = await adminUser();
  const { id } = await params;
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const [{ branding, storageDriver }, tree, folder] = await Promise.all([getSettings(), loadTree(), getFolder(id)]);
  if (!folder) notFound();

  const [employees, files, acts] = await Promise.all([
    listUsers().then((users) => users.filter((u) => u.role !== 'admin')),
    listFiles({ folderId: folder._id }),
    listActivities({ folderId: folder._id, limit: 6 }),
  ]);


  return (
    <Shell
      user={user}
      branding={branding}
      active="folders"
      title={folder.name}
      subtitle={folderPath(tree, folder._id) === folder.name ? 'Root folder' : folderPath(tree, folder._id)}
      actions={<Link href="/admin/folders" className="btn btn-ghost">Back to folders</Link>}
    >
      {ok ? <div className="alert alert-ok">{ok}</div> : null}

      <div className="permission-layout">
        <div className="card">
          <div className="card-head">
            <h3>Who can see this folder?</h3>
            <span className="meta">Set here, inherited by subfolders</span>
          </div>
          <form action="/api/admin/permissions" method="post">
            <input type="hidden" name="folderId" value={folder._id} />
            <PermissionBulkActions />
            <div className="table-scroll"><table>
              <thead><tr><th>Employee</th><th>Effective access</th><th>Set for this folder</th></tr></thead>
              <tbody>
                {employees.map((u) => {
                  const row = grantFor(tree, u._id, folder._id);
                  const explicitLevel = normalizeLevel(row);
                  const access = effectiveAccess(tree, u, folder._id);
                  const source = access.sourceFolderId && access.sourceFolderId !== folder._id
                    ? folderById(tree, access.sourceFolderId)
                    : null;
                  return (
                    <tr key={u._id}>
                      <td>
                        <div className="file-name" style={{ fontSize: 13.5 }}>{u.name}</div>
                        <div className="file-meta">{u.jobTitle || 'Employee'}</div>
                      </td>
                      <td>
                        <span className={`tag ${access.level === 'none' ? 'tag-off' : 'tag-ok'}`}>{LEVEL_LABELS[access.level]}</span>
                        <div className="file-meta" style={{ marginTop: 3 }}>
                          {row
                            ? 'Set on this folder'
                            : source
                              ? `Inherited from ${source.name}`
                              : 'Not granted anywhere'}
                        </div>
                      </td>
                      <td>
                        <select name={`perm_${u._id}`} defaultValue={explicitLevel || 'inherit'} aria-label={`Access for ${u.name}`} className="mini-input" style={{ width: 176, maxWidth: '100%' }}>
                          <option value="inherit">
                            {source ? `Use inherited (${LEVEL_LABELS[access.level]})` : 'Use inherited (no access)'}
                          </option>
                          {LEVELS.filter((l) => l !== 'admin').map((l) => (
                            <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
                {!employees.length ? <tr><td colSpan={3}><div className="empty">No employees yet. Create accounts first.</div></td></tr> : null}
              </tbody>
            </table></div>
            <div className="card-pad" style={{ borderTop: '1px solid var(--line)' }}>
              <button className="btn btn-primary" type="submit"><Icon name="check" size={16} /> Save permissions</button>
            </div>
          </form>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div className="card-head">
              <h3>{folder.name} files ({files.length})</h3>
              <span className="meta">{formatBytes(files.reduce((s, f) => s + f.size, 0))}</span>
            </div>
            <div className="card-pad" style={{ paddingBottom: 0 }}>
              <UploadBox folderId={folder._id} directUpload={storageDriver === 'drive'} compact />
            </div>
            <div style={{ marginTop: 8 }}>
              {files.length ? (
                files.map((file) => {
                  const kind = fileKind(file.name, file.mimeType);
                  return (
                    <div className="file-row" key={file._id}>
                      <div className={`file-ico ${kind.cls}`}>{kind.label}</div>
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/files/${file._id}`} className="file-name" style={{ fontSize: 13.5 }}>{file.name}</Link>
                        <div className="file-meta">{formatBytes(file.size)} · {file.uploadedByName} · {formatDate(file.createdAt)}</div>
                      </div>
                      <div className="file-actions">
                        <a className="btn btn-ghost btn-sm" href={`/api/files/${file._id}/download`}><Icon name="download" size={15} /></a>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="empty">Folder is empty</div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Folder activity</h3>
              <Link href="/admin/activity" className="meta">Full log</Link>
            </div>
            <ActivityFeed items={acts} empty="No activity on this folder" />
          </div>
        </div>
      </div>
    </Shell>
  );
}
