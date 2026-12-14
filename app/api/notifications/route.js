import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../lib/auth';
import { listNotifications, unreadCount } from '../../../lib/repo';

export async function GET(req) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  const requested = Number(new URL(req.url).searchParams.get('limit')) || 8;
  const pageSize = Math.min(Math.max(requested, 1), 10);
  const [result, unread] = await Promise.all([
    listNotifications(user._id, { pageSize }),
    unreadCount(user._id),
  ]);

  return NextResponse.json({
    unread,
    total: result.total,
    items: result.items.map((item) => ({
      _id: item._id,
      title: item.title,
      body: item.body || '',
      link: item.link || null,
      type: item.type || 'info',
      read: Boolean(item.read),
      createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : null,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
