import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { markAllNotificationsRead, unreadCount } from '../../../../lib/repo';

export async function POST(req) {
  const wantsJson = req.headers.get('accept')?.includes('application/json');
  const user = await getSessionUser();
  if (!user) {
    return wantsJson
      ? NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
      : NextResponse.redirect(new URL('/login?err=expired', req.url), 303);
  }

  await markAllNotificationsRead(user._id);
  if (wantsJson) return NextResponse.json({ ok: true, unread: await unreadCount(user._id) });
  return NextResponse.redirect(new URL('/notifications', req.url), 303);
}