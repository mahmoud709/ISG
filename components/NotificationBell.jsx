'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './icons';
import { timeAgo } from '../lib/format';

export default function NotificationBell({ unreadCount: initialUnread = 0, initialItems = [] }) {
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState(initialItems);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [readingIds, setReadingIds] = useState(() => new Set());
  const [markAllLoading, setMarkAllLoading] = useState(false);
  const [error, setError] = useState('');
  const rootRef = useRef(null);

  const refresh = useCallback(async () => {
    const response = await fetch('/api/notifications?limit=8', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Could not load notifications');
    const data = await response.json();
    setItems(data.items || []);
    setUnread(Number(data.unread) || 0);
    setError('');
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh().catch(() => {});
    }, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function markRead(id) {
    if (readingIds.has(id)) return;
    setReadingIds((current) => new Set(current).add(id));
    const body = new URLSearchParams({ id });
    try {
      const response = await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      if (!response.ok) throw new Error('Could not mark notification as read');
      const data = await response.json();
      setItems((current) => current.map((item) => item._id === id ? { ...item, read: true } : item));
      setUnread(Number(data.unread) || 0);
      setError('');
    } catch {
      setError('Could not update this notification. Try again.');
    } finally {
      setReadingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  async function markAllRead() {
    setMarkAllLoading(true);
    try {
      const response = await fetch('/api/notifications/read-all', {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Could not mark notifications as read');
      const data = await response.json();
      setItems((current) => current.map((item) => ({ ...item, read: true })));
      setUnread(Number(data.unread) || 0);
      setError('');
    } catch {
      setError('Could not update notifications. Try again.');
    } finally {
      setMarkAllLoading(false);
    }
  }
  async function toggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (!nextOpen) return;
    setLoading(true);
    try {
      await refresh();
    } catch {
      setError('Could not load notifications. Try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="notification-control" ref={rootRef}>
      <button
        type="button"
        className="bell"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-controls="notification-popover"
        title="Notifications"
        onClick={toggle}
      >
        {loading ? <span className="button-spinner" aria-hidden="true" /> : <Icon name="bell" size={17} />}
        {unread ? <span className="bell-dot">{unread > 99 ? '99+' : unread}</span> : null}
      </button>

      {open ? (
        <section className="notification-popover" id="notification-popover" aria-label="Notifications">
          <header className="notification-popover-head">
            <div>
              <strong>Notifications</strong>
              <span>{unread ? `${unread} unread` : 'You are all caught up'}</span>
            </div>
            {unread ? <button type="button" className="notification-text-button" onClick={markAllRead}>{markAllLoading ? <span className="button-spinner" aria-hidden="true" /> : null}Mark all read</button> : null}
          </header>

          {error ? <div className="notification-popover-error" role="status">{error}</div> : null}
          <div className="notification-popover-list">
            {loading && !items.length ? <div className="notification-popover-empty">Loading notifications…</div> : null}
            {!loading && !items.length ? <div className="notification-popover-empty">No notifications yet.</div> : null}
            {items.map((item) => (
              <article className={`notification-popover-item ${item.read ? '' : 'unread'}`} key={item._id}>
                <span className="notification-popover-dot" aria-hidden="true" />
                <div className="notification-popover-copy">
                  <strong>{item.title}</strong>
                  {item.body ? <span>{item.body}</span> : null}
                  <time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time>
                </div>
                <div className="notification-popover-actions">
                  {item.link && item.link.startsWith('/') ? (
                    <Link href={item.link} onClick={() => { if (!item.read) void markRead(item._id); }}>{readingIds.has(item._id) ? <span className="button-spinner" aria-hidden="true" /> : null}Open</Link>
                  ) : null}
                  {!item.read ? <button type="button" onClick={() => markRead(item._id)} aria-label={`Mark ${item.title} as read`} title="Mark as read">{readingIds.has(item._id) ? <span className="button-spinner" aria-hidden="true" /> : <Icon name="check" size={15} />}</button> : null}
                </div>
              </article>
            ))}
          </div>
          <Link className="notification-popover-all" href="/notifications" onClick={() => setOpen(false)}>View all notifications</Link>
        </section>
      ) : null}
    </div>
  );
}
