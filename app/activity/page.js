import { anyUser } from '../../lib/guard';
import { getSettings, listActivitiesPage, filesByIds } from '../../lib/repo';
import Shell from '../../components/Shell';
import ActivityFeed from '../../components/ActivityFeed';
import Pager from '../../components/Pager';

export default async function MyActivityPage({ searchParams }) {
  const user = await anyUser();
  const sp = (await searchParams) || {};
  const page = Number(sp.page) || 1;
  const [{ branding }, result] = await Promise.all([getSettings(), listActivitiesPage({ actorId: user._id, page })]);
  const { items, total, pages, page: current, pageSize } = result;

  const needNames = items.filter((i) => !i.detail && i.fileId).map((i) => i.fileId);
  const fileDocs = await filesByIds(needNames);
  const nameById = Object.fromEntries(fileDocs.map((f) => [f._id, f.name]));
  const enriched = items.map((i) => ({ ...i, detail: i.detail || nameById[i.fileId] || '' }));

  return (
    <Shell user={user} branding={branding} active="activity" title="My activity" subtitle="Everything you uploaded, edited or downloaded">
      <div className="card">
        <div className="card-head">
          <h3>{total} entries</h3>
          <span className="meta">{user.name || user.username} — Newest first</span>
        </div>
        <ActivityFeed items={enriched} empty="No activity yet" />
        <Pager page={current} pages={pages} total={total} pageSize={pageSize} basePath="/activity" />
      </div>
    </Shell>
  );
}
