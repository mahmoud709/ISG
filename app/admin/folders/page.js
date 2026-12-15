import Link from 'next/link';
import { adminUser } from '../../../lib/guard';
import { getSettings, loadTree, fileCounts } from '../../../lib/repo';
import { folderPath, rollupCounts } from '../../../lib/permissions';
import { formatBytes } from '../../../lib/format';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';
import FormGuard from '../../../components/FormGuard';
import RenameFolderButton from '../../../components/RenameFolderButton';

function Rows({ tree, counts, parentId, depth = 0 }) {
  const items = tree.folders.filter((f) => (f.parentId || null) === (parentId || null));
  return items.map((folder) => {
    const stat = counts[folder._id] || { count: 0, size: 0 };
    const shares = tree.permissions.filter((p) => p.folderId === folder._id);
    return (
      <Fragment key={folder._id}>
        <tr>
          <td>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, paddingInlineStart: depth * 20 }}>
              <span className="file-ico" style={{ width: 30, height: 30, background: 'rgba(201,163,77,.14)', color: '#8a6a1c' }}>
                <Icon name="folder" size={15} />
              </span>
              <div>
                <div className="file-name">{folder.name}</div>
                <div className="file-meta">{folderPath(tree, folder._id) === folder.name ? 'Root folder' : folderPath(tree, folder._id)}</div>
              </div>
            </div>
          </td>
          <td>{stat.count}</td>
          <td>{formatBytes(stat.size)}</td>
          <td>{shares.length ? <span className="tag tag-emp">{shares.length} employee</span> : <span className="tag tag-off">Administrators only</span>}</td>
          <td style={{ textAlign: 'left' }}>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
              <Link href={`/admin/folders/${folder._id}`} className="btn btn-ghost btn-sm"><Icon name="shield" size={14} /> Permissions</Link>
              <RenameFolderButton folderId={folder._id} name={folder.name} />
              <form action="/api/admin/folders" method="post">
                <input type="hidden" name="action" value="delete" />
                <input type="hidden" name="folderId" value={folder._id} />
                <button className="btn btn-danger btn-sm" type="submit"><Icon name="trash" size={14} /></button>
              </form>
            </div>
          </td>
        </tr>
        <Rows tree={tree} counts={counts} parentId={folder._id} depth={depth + 1} />
      </Fragment>
    );
  });
}

import { Fragment } from 'react';

export default async function FoldersPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;
  const [{ branding }, tree] = await Promise.all([getSettings(), loadTree()]);
  const counts = rollupCounts(tree, await fileCounts());

  return (
    <Shell user={user} branding={branding} active="folders" title="Folders and permissions" subtitle="Build the folder tree and decide what each employee can see">
      <FormGuard />
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, marginBottom: 14 }}>Start with the standard document library</h3>
        <p className="note" style={{ marginTop: 0, marginBottom: 12 }}>Create the nine department folders from the workspace design. Existing root folders with these names are skipped.</p>
        <form action="/api/admin/folders" method="post">
          <input type="hidden" name="action" value="create-standard" />
          <button className="btn btn-primary" type="submit"><Icon name="folder" size={15} /> Create standard folders</button>
        </form>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, marginBottom: 14 }}>New folder</h3>
        <form action="/api/admin/folders" method="post" className="row-form" data-validate>
          <input type="hidden" name="action" value="create" />
          <div className="field"><label>Folder name</label><input name="name" required placeholder="Example: THE PYLON project" data-v="folder" /></div>
          <div className="field">
            <label>inside a folder</label>
            <select name="parentId" defaultValue="">
              <option value="">— Root folder —</option>
              {tree.folders.map((f) => (
                <option key={f._id} value={f._id}>{folderPath(tree, f._id)}</option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary" type="submit"><Icon name="plus" size={16} /> Create</button>
        </form>
        <p className="note" style={{ marginTop: 10 }}>
          Access to a folder applies to everything inside it. You can give an employee view access, or upload and download access.
        </p>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Folder tree ({tree.folders.length})</h3>
          <span className="meta">Administrators see everything</span>
        </div>
        <div className="table-scroll"><table>
          <thead>
            <tr><th>Folder</th><th>files</th><th>Size</th><th>Sharing</th><th style={{ textAlign: 'left' }}>Actions</th></tr>
          </thead>
          <tbody>
            <Rows tree={tree} counts={counts} parentId={null} />
            {!tree.folders.length ? (
              <tr><td colSpan={5}><div className="empty">No folders yet. Create the standard library or add your own folders.</div></td></tr>
            ) : null}
          </tbody>
        </table></div>
      </div>
    </Shell>
  );
}
