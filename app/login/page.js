import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '../../lib/auth';
import { getSettings } from '../../lib/repo';
import Icon from '../../components/icons';
import FormGuard from '../../components/FormGuard';

const ERRORS = {
  invalid: 'Email or password is incorrect. Check them and try again.',
  disabled: 'This account is suspended. Contact your administrator to reactivate it.',
  missing: 'Enter your email and password first.',
  expired: 'Your session has expired. Sign in again.',
};

const SECTIONS = [
  ['01', 'Human Resources', 'People, policies and records'],
  ['02', 'Document Control', 'Controlled documents and registers'],
  ['03', 'Tenders & Proposals', 'Bids, submissions and pricing'],
  ['04', 'Projects', 'Drawings, schedules and site files'],
  ['05', 'HSE & Quality', 'Inspections, procedures and audits'],
  ['06', 'Finance & Admin', 'Invoices, payments and assets'],
  ['07', 'Forms & Requests', 'Internal forms and approvals'],
  ['08', 'Management', 'Reports and board papers'],
];

export default async function LoginPage({ searchParams }) {
  const user = await getSessionUser();
  if (user) redirect(user.role === 'admin' ? '/admin' : '/files');

  const sp = (await searchParams) || {};
  const { branding } = await getSettings();
  const error = ERRORS[sp.err] || null;
  const email = sp.email ? String(sp.email) : '';
  const showHelp = String(sp.help || '') === '1';

  return (
    <div className="ws">
      <FormGuard />
      <div className="ws-grid" aria-hidden="true" />

      <main className="ws-stage">
        <div className="ws-cards" aria-hidden="true">
          {SECTIONS.map(([num, en, sub]) => (
            <div className="ws-card" key={num}>
              <span className="ws-card-num">{num}</span>
              <span className="ws-card-ico"><Icon name="folder" size={17} /></span>
              <span className="ws-card-en">{en}</span>
              <span className="ws-card-ar">{sub}</span>
            </div>
          ))}
        </div>

        <section className="ws-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
          <div className="ws-modal-head">
            <img className="ws-logo" src="/isg-mark.png" alt="ISG" />
            <h1 id="welcome-title">Welcome to ISG</h1>
            <p>{branding.companyName} — Secure Portal</p>
          </div>

          {error ? <div className="ws-error">{error}</div> : null}
          {showHelp ? (
            <div className="ws-note ws-note-info">
              Passwords are set by your administrator. Ask IT for a reset and they will change it for you from the Users page.
            </div>
          ) : null}

          <form action="/api/login" method="post" data-validate>
            <label className="ws-label" htmlFor="email">Email / username</label>
            <div className="ws-input">
              <span aria-hidden="true"><Icon name="user" size={15} /></span>
              <input id="email" name="email" type="text" dir="ltr" required defaultValue={email} data-v="required"
                autoComplete="username" placeholder="name@isg.ae or username" />
            </div>

            <label className="ws-label" htmlFor="password">Password</label>
            <div className="ws-input">
              <span aria-hidden="true"><Icon name="lockSmall" size={15} /></span>
              <input id="password" name="password" type="password" required autoComplete="current-password" placeholder="••••••••" data-v="password" data-min="1" />
            </div>

            <div className="ws-row">
              <label className="ws-check">
                <input type="checkbox" name="remember" value="1" defaultChecked />
                <span>Keep me signed in for one year</span>
              </label>
            </div>

            <button type="submit" className="ws-submit">Sign in to Workspace →</button>
          </form>

          <div className="ws-note">
            <b>Authorized access only:</b> this system is for {branding.companyName} staff. All access and
            activity is recorded, and unauthorised use is prohibited.
          </div>

        </section>
      </main>

      <footer className="ws-foot">
        <span>Secure SSL connection</span>
        <span>·</span>
        <span>ISG IT Department</span>
        <span>·</span>
        <span><Link href="/privacy">Privacy Policy</Link> and <Link href="/terms">Terms</Link></span>
      </footer>
    </div>
  );
}
