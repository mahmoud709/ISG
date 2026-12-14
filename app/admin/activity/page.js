import { adminUser } from '../../../lib/guard';
import { getSettings, listActivitiesPage, filesByIds, listUsers } from '../../../lib/repo';
import { ACTION_LABEL } from '../../../lib/format';
import Shell from '../../../components/Shell';
import ActivityFeed from '../../../components/ActivityFeed';
import Pager from '../../../components/Pager';

export default async function AdminActivityPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const action = sp.action ? String(sp.action) : '';
  const actorId = sp.actor ? String(sp.actor) : '';
  const page = Number(sp.page) || 1;

  const [{ branding }, result, users] = await Promise.all([
    getSettings(),
    listActivitiesPage({ action: action || undefined, actorId: actorId || undefined, page }),
    listUsers(),
  ]);
  const { items, total, pages, page: current, pageSize } = result;

  const needNames = items.filter((i) => !i.detail && i.fileId).map((i) => i.fileId);
  const fileDocs = await filesByIds(needNames);
  const nameById = Object.fromEntries(fileDocs.map((f) => [f._id, f.name]));
  const enriched = items.map((i) => ({ ...i, detail: i.detail || nameById[i.fileId] || '' }));
  const actions = ['upload', 'download', 'rename', 'delete', 'folder_create', 'folder_share', 'user_create'];

  return (
    <Shell
      user={user}
      branding={branding}
      active="activity"
      title="Activity log"
      subtitle="Every action on company files: who uploaded, who edited, who downloaded."
      actions={
        <form method="get" className="row-form" style={{ gap: 8 }}>
          <select name="action" defaultValue={action} className="mini-input" style={{ width: 168 }}>
            <option value="">All types</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a] || a}
              </option>
            ))}
          </select>
          <select name="actor" defaultValue={actorId} className="mini-input" style={{ width: 190 }}>
            <option value="">Whole team</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name || u.username}
              </option>
            ))}
          </select>
          <button className="btn btn-primary btn-sm" type="submit">
            Filter
          </button>
        </form>
      }
    >
      <div className="card">
        <div className="card-head">
          <h3>{total} recorded entries</h3>
          <span className="meta">{action ? ACTION_LABEL[action] || action : 'All types'} — Newest first</span>
        </div>
        <ActivityFeed items={enriched} empty="No activity matches this filter" />
        <Pager page={current} pages={pages} total={total} pageSize={pageSize} basePath="/admin/activity" params={{ action, actor: actorId }} />
      </div>
    </Shell>
  );
}
