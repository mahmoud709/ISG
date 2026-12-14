import { NextResponse } from 'next/server';
import { getSessionUser } from '../../../../lib/auth';
import { markNotificationRead, unreadCount } from '../../../../lib/repo';

export async function POST(req) {
  const wantsJson = req.headers.get('accept')?.includes('application/json');
  const user = await getSessionUser();
  if (!user) {
    return wantsJson
      ? NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
      : NextResponse.redirect(new URL('/login?err=expired', req.url), 303);
  }

  const form = await req.formData();
  const id = String(form.get('id') || '');
  if (id) await markNotificationRead(user._id, id);

  if (wantsJson) return NextResponse.json({ ok: true, unread: await unreadCount(user._id) });
  const back = String(form.get('back') || '/notifications');
  return NextResponse.redirect(new URL(back.startsWith('/') ? back : '/notifications', req.url), 303);
}