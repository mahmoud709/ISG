import Link from 'next/link';
import { getSettings } from '../lib/repo';

export default async function PublicPage({ active, eyebrow, title, intro, children }) {
  let companyName = 'ISG';
  let logo = '/isg-mark.png';
  try {
    const { branding } = await getSettings();
    companyName = branding.companyName || companyName;
    logo = branding.logo || logo;
  } catch {}

  return (
    <div className="public-site">
      <header className="public-header">
        <Link className="public-brand" href="/about" aria-label={`${companyName} workplace home`}>
          <img src={logo} alt="" />
          <span>{companyName}<small>Digital Workplace</small></span>
        </Link>
        <nav aria-label="Public pages">
          <Link className={active === 'home' ? 'active' : ''} href="/about">Home</Link>
          <Link className={active === 'privacy' ? 'active' : ''} href="/privacy">Privacy</Link>
          <Link className={active === 'terms' ? 'active' : ''} href="/terms">Terms</Link>
          <Link className="public-signin" href="/login">Staff sign in</Link>
        </nav>
      </header>
      <main className="public-main">
        <div className="public-eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p className="public-intro">{intro}</p>
        <div className="public-content">{children}</div>
      </main>
      <footer className="public-footer">
        <span>{companyName} | Digital Workplace</span>
        <nav aria-label="Legal pages">
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms of use</Link>
          <Link href="/login">Staff sign in</Link>
        </nav>
      </footer>
    </div>
  );
}
