import { adminUser } from '../../../lib/guard';
import { getSettings } from '../../../lib/repo';
import { driverName } from '../../../lib/storage';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';
import FormGuard from '../../../components/FormGuard';

export default async function SettingsPage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;
  const settings = await getSettings();
  const driver = await driverName();
  const b = settings.branding;

  return (
    <Shell user={user} branding={b} active="settings" title="Settings and identity" subtitle="Company name and logo are managed here. They are not tied to any particular company.">
      <FormGuard />
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}

      <div className="grid" style={{ gridTemplateColumns: '1.25fr 1fr', alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 style={{ fontSize: 15, marginBottom: 4 }}>Company identity</h3>
          <p className="note" style={{ marginBottom: 16 }}>
            Your name and logo appear on the sign-in screen and in the sidebar. Any company using this system sets its own name and uploads its own logo here.
          </p>

          <form action="/api/admin/settings" method="post" encType="multipart/form-data" data-validate>
            <div className="field">
              <label>Application name (shown at the top of the sign-in screen)</label>
              <input name="appName" defaultValue={b.appName} required data-v="required" />
            </div>
            <div className="field">
              <label>Company name</label>
              <input name="companyName" defaultValue={b.companyName} required data-v="required" />
            </div>
            <div className="field">
              <label>Tagline</label>
              <input name="tagline" defaultValue={b.tagline} />
            </div>
            <div className="field">
              <label>Company logo (PNG or SVG, transparent background preferred)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid var(--line)', borderRadius: 10, padding: '10px 14px', background: '#fff' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.logo} alt="logo" style={{ height: 30, maxWidth: 90, objectFit: 'contain' }} />
                <span className="file-meta" style={{ flex: 1 }}>Current logo. Choose a new file to replace it.</span>
                <label htmlFor="logoInput" className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                  Choose logo
                </label>
                <input id="logoInput" type="file" name="logo" accept="image/png,image/svg+xml,image/jpeg,image/webp" style={{ display: 'none' }} />
              </div>
            </div>
            <button className="btn btn-primary" type="submit">
              <Icon name="check" size={16} /> Save identity
            </button>
          </form>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card card-pad">
            <h3 style={{ fontSize: 15, marginBottom: 12 }}>Preview</h3>
            <div className="brand-preview" style={{ marginBottom: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.logo} alt={b.companyName} />
              <div>
                <div style={{ fontWeight: 700 }}>{b.appName}</div>
                <div className="file-meta">{b.companyName}</div>
              </div>
            </div>
            <p className="note">{b.tagline}</p>
          </div>

          <div className="card card-pad">
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>Storage</h3>
            <div className="kv">
              <span>Current mode</span>
              <span className={`tag ${driver === 'drive' ? 'tag-drive' : 'tag-local'}`}>{driver === 'drive' ? 'Google Drive' : 'Local disk'}</span>
            </div>
            <div className="kv">
              <span>Google account</span>
              <span className={`tag ${settings.google?.refreshTokenEnc ? 'tag-ok' : 'tag-off'}`}>
                {settings.google?.refreshTokenEnc ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="note" style={{ marginTop: 10 }}>
              Switch between local storage and Drive from the <b>Connect Google Drive</b>.
            </p>
          </div>
        </div>
      </div>
    </Shell>
  );
}
