import './globals.css';
import { getSettings } from '../lib/repo';

export async function generateMetadata() {
  try {
    const { branding } = await getSettings();
    return { title: branding.appName, description: `${branding.companyName} — ${branding.tagline}` };
  } catch {
    return { title: 'File portal' };
  }
}

export const dynamic = 'force-dynamic';

export default function RootLayout({ children }) {
  return (
    <html lang="en" dir="ltr">
      <body>{children}</body>
    </html>
  );
}
