import Link from 'next/link';
import { anyUser } from '../../lib/guard';
import { getSettings, listNotifications } from '../../lib/repo';
import { timeAgo } from '../../lib/format';
import Shell from '../../components/Shell';
import Icon from '../../components/icons';
import Pager from '../../components/Pager';

const TONE = {
  file: { bg: '#eefaf3', fg: '#157a4a', icon: 'files' },
  access: { bg: 'rgba(201,163,77,.16)', fg: '#8a6a1c', icon: 'shield' },
  request: { bg: '#eaf2ff', fg: '#1c56a8', icon: 'user' },
  info: { bg: '#eef2f8', fg: '#35506d', icon: 'bell' },
};

export default async function NotificationsPage({ searchParams }) {
  const user = await anyUser();
  const sp = (await searchParams) || {};
  const page = Number(sp.page) || 1;
  const [{ branding }, result] = await Promise.all([getSettings(), listNotifications(user._id, { page })]);
  const { items, total, pages, pageSize, page: current } = result;

  return (
    <Shell
      user={user}
      branding={branding}
      active="notifications"
      title="Notifications"
      subtitle="Everything related to the files you can access"
      actions={
        total ? (
          <form action="/api/notifications/read-all" method="post">
            <button className="btn btn-ghost btn-sm" type="submit">
              <Icon name="check" size={15} /> Mark all as read
            </button>
          </form>
        ) : null
      }
    >
      <div className="card">
        <div className="card-head">
          <h3>{total ? `${total} notifications` : 'No notifications'}</h3>
          <span className="meta">Newest first</span>
        </div>
        {items.length ? (
          items.map((n) => {
            const tone = TONE[n.type] || TONE.info;
            return (
              <div className={`ntf-row ${n.read ? '' : 'unread'}`} key={n._id}>
                {n.read ? <span className="ntf-dot" style={{ background: 'transparent' }} /> : <span className="ntf-dot" />}
                <span className="ntf-ico" style={{ background: tone.bg, color: tone.fg }}>
                  <Icon name={tone.icon} size={16} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="ntf-title">{n.title}</div>
                  {n.body ? <div className="ntf-body">{n.body}</div> : null}
                  <div className="ntf-meta">{timeAgo(n.createdAt)}</div>
                </div>
                <div className="ntf-actions">
                  {n.link ? <Link className="btn btn-ghost btn-sm" href={n.link}>open</Link> : null}
                  {!n.read ? (
                    <form action="/api/notifications/read" method="post">
                      <input type="hidden" name="id" value={n._id} />
                      <button className="btn btn-ghost btn-sm" type="submit" title="Mark as read">
                        <Icon name="check" size={14} />
                      </button>
                    </form>
                  ) : null}
                </div>
              </div>
            );
          })
        ) : (
          <div className="empty">
            <div className="big">🔔</div>
            No notifications yet. When a file arrives in a folder you can access, it will appear here.
          </div>
        )}
        <Pager page={current} pages={pages} total={total} pageSize={pageSize} basePath="/notifications" />
      </div>
    </Shell>
  );
}
