import Link from 'next/link';
import Icon from './icons';
import { ACTION_LABEL, ACTION_ICON, timeAgo } from '../lib/format';

const TONE = {
  upload: { bg: '#eefaf3', fg: '#157a4a' },
  download: { bg: '#eaf2ff', fg: '#1c56a8' },
  rename: { bg: '#fdf6e9', fg: '#a97a12' },
  delete: { bg: '#fdf1f0', fg: '#b73a34' },
  folder_create: { bg: 'rgba(201,163,77,.14)', fg: '#8a6a1c' },
  folder_share: { bg: '#f3eefc', fg: '#6b3fa0' },
  folder_delete: { bg: '#fdf1f0', fg: '#b73a34' },
  user_create: { bg: '#eef2f8', fg: '#35506d' },
  brand_update: { bg: '#eef2f8', fg: '#35506d' },
};

export default function ActivityFeed({ items, showFile = true, empty = 'No activity yet' }) {
  if (!items?.length) return <div className="empty">{empty}</div>;
  return (
    <div>
      {items.map((item) => {
        const tone = TONE[item.action] || TONE.user_create;
        return (
          <div className="act-row" key={item._id} data-act-id={item._id} data-action={item.action}>
            <span className="act-ico" style={{ background: tone.bg, color: tone.fg }}>
              <Icon name={ACTION_ICON[item.action] || 'files'} size={15} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="act-title">
                <b>{item.actorName}</b> <span className="act-verb">{ACTION_LABEL[item.action] || item.action}</span>{' '}
                {showFile && item.fileId ? (
                  <Link href={`/files/${item.fileId}`} className="act-link">
                    {item.detail || 'file'}
                  </Link>
                ) : (
                  <span>{item.detail}</span>
                )}
              </div>
              <div className="act-meta">{timeAgo(item.at)}</div>
            </div>
            <span className="act-time">{new Date(item.at).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' })}</span>
          </div>
        );
      })}
    </div>
  );
}
