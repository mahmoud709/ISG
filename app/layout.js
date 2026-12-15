import './globals.css';
import LoadingFeedback from '../components/LoadingFeedback';
import { getSettings } from '../lib/repo';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
};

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
      <body><LoadingFeedback />{children}</body>
    </html>
  );
}
