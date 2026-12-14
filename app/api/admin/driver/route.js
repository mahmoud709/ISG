import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { saveSettings } from '../../../../lib/repo';
import { connection } from '../../../../lib/google';

export async function POST(req) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const driver = String(form.get('driver') || 'local') === 'drive' ? 'drive' : 'local';
  const url = new URL('/admin/google', req.url);

  if (driver === 'drive' && !(await connection()).connected) {
    url.searchParams.set('err', encodeURIComponent('Connect the Google account before switching to Drive.'));
    return NextResponse.redirect(url, 303);
  }

  await saveSettings({ storageDriver: driver });
  url.searchParams.set('ok', encodeURIComponent(driver === 'drive' ? 'Storage switched to Google Drive' : 'Storage is back on the local disk'));
  return NextResponse.redirect(url, 303);
}
