import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import { getSettings, saveBranding, logActivity } from '../../../../lib/repo';

const MAX_LOGO_BYTES = 400 * 1024;

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const appName = String(form.get('appName') || '').trim();
  const companyName = String(form.get('companyName') || '').trim();
  const tagline = String(form.get('tagline') || '').trim();
  const logoFile = form.get('logo');

  const url = new URL('/admin/settings', req.url);
  if (!appName || !companyName) {
    url.searchParams.set('err', encodeURIComponent('Application name and company name are required'));
    return NextResponse.redirect(url, 303);
  }

  const { branding } = await getSettings();
  const next = { ...branding, appName, companyName, tagline: tagline || branding.tagline };

  if (logoFile && typeof logoFile === 'object' && 'arrayBuffer' in logoFile && logoFile.size > 0) {
    if (logoFile.size > MAX_LOGO_BYTES) {
      url.searchParams.set('err', encodeURIComponent('Logo file is too large. Keep it under 400 KB.'));
      return NextResponse.redirect(url, 303);
    }
    const buffer = Buffer.from(await logoFile.arrayBuffer());
    const mime = logoFile.type || 'image/png';
    next.logo = `data:${mime};base64,${buffer.toString('base64')}`;
  }

  await saveBranding(next);
  await logActivity({ actor: admin, action: 'brand_update', detail: `${companyName} — ${appName}` });
  url.searchParams.set('ok', encodeURIComponent('Company identity updated'));
  return NextResponse.redirect(url, 303);
}
