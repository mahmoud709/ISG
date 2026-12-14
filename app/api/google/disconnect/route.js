import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { disconnect } from '../../../../lib/google';
import { saveSettings } from '../../../../lib/repo';

export async function POST(req) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }
  await disconnect();
  await saveSettings({ storageDriver: 'local' });
  const url = new URL('/admin/google', req.url);
  url.searchParams.set('ok', encodeURIComponent('Google account disconnected. Storage is back to local.'));
  return NextResponse.redirect(url, 303);
}
