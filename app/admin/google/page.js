import { adminUser } from '../../../lib/guard';
import { getSettings } from '../../../lib/repo';
import { connection, isConfigured, googleConfig } from '../../../lib/google';
import { driverName } from '../../../lib/storage';
import { formatDateTime } from '../../../lib/format';
import Shell from '../../../components/Shell';
import Icon from '../../../components/icons';

function En({ children }) {
  return <span className="mono" dir="ltr">{children}</span>;
}

export default async function GooglePage({ searchParams }) {
  const user = await adminUser();
  const sp = (await searchParams) || {};
  const ok = sp.ok ? decodeURIComponent(String(sp.ok)) : null;
  const err = sp.err ? decodeURIComponent(String(sp.err)) : null;
  const syncMessage = sp.sync ? String(sp.sync) : null;
  const syncError = sp.syncError ? String(sp.syncError) : null;
  const [{ branding }, conn, driver] = await Promise.all([getSettings(), connection(), driverName()]);
  const configured = isConfigured();
  const cfg = googleConfig();

  return (
    <Shell user={user} branding={branding} active="google" title="Connect Google Drive" subtitle="The company account holds the files. Employees never need a Google account.">
      {ok ? <div className="alert alert-ok">{ok}</div> : null}
      {err ? <div className="alert alert-error">{err}</div> : null}
      {syncMessage ? <div className="alert alert-ok">{syncMessage}</div> : null}
      {syncError ? <div className="alert alert-error">Drive sync failed: {syncError}</div> : null}

      <div className="grid" style={{ gridTemplateColumns: '1fr 1.3fr', alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: 15 }}>Connection status</h3>
              <span className={`tag ${conn.connected ? 'tag-ok' : 'tag-off'}`}>{conn.connected ? 'Connected' : 'Not connected'}</span>
            </div>
            <div style={{ display: 'grid', gap: 10, fontSize: 13.4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Google account</span>
                <span dir="ltr">{conn.email || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Connected on</span>
                <span>{conn.connectedAt ? formatDateTime(conn.connectedAt) : '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Files folder on Drive</span>
                <span className="mono">{conn.rootFolderId ? `${conn.rootFolderId.slice(0, 10)}…` : 'first upload'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Current storage</span>
                <span className={`tag ${driver === 'drive' ? 'tag-drive' : 'tag-local'}`}>{driver === 'drive' ? 'Google Drive' : 'Local disk (demo)'}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              {conn.connected ? (
                <>
                  {driver !== 'drive' ? (
                    <form action="/api/admin/driver" method="post">
                      <input type="hidden" name="driver" value="drive" />
                      <button className="btn btn-primary btn-sm" type="submit"><Icon name="cloud" size={15} /> Switch storage to Drive</button>
                    </form>
                  ) : (
                    <form action="/api/admin/driver" method="post">
                      <input type="hidden" name="driver" value="local" />
                      <button className="btn btn-ghost btn-sm" type="submit">Back to local storage</button>
                    </form>
                  )}
                  {conn.driveReadEnabled ? (
                    <form action="/api/admin/drive/sync" method="post">
                      <button className="btn btn-gold btn-sm" type="submit" disabled={driver !== 'drive'} title={driver !== 'drive' ? 'Switch storage to Drive first' : undefined}>
                        <Icon name="cloud" size={15} /> Sync Drive now
                      </button>
                    </form>
                  ) : null}
                  <a className="btn btn-ghost btn-sm" href="/api/google/connect"><Icon name="link" size={15} /> Reconnect Google account</a>
                  <form action="/api/google/disconnect" method="post">
                    <button className="btn btn-danger btn-sm" type="submit">Disconnect</button>
                  </form>
                </>
              ) : configured ? (
                <a className="btn btn-gold" href="/api/google/connect"><Icon name="link" size={16} /> Connect Google account</a>
              ) : (
                <div className="alert alert-error" style={{ margin: 0, width: '100%' }}>
                  You still need to set <En>GOOGLE_CLIENT_ID</En> and <En>GOOGLE_CLIENT_SECRET</En> in the environment variables, then redeploy.
                </div>
              )}
            </div>
          </div>

          {conn.connected && !conn.driveReadEnabled ? (
            <div className="alert alert-error" style={{ margin: 0 }}>
              Reconnect the company Google account to grant the read permission required for Drive sync. Google grants this permission across the connected account; the portal sync code only scans the App Files folder.
            </div>
          ) : null}
          {conn.connected ? (
            <p className="note">If the Google OAuth app is still in Testing, Drive refresh tokens expire after 7 days. Publish the OAuth app and complete any required Google verification, or reconnect the company account when the token expires.</p>
          ) : null}

          <div className="card card-pad">
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>How upload and sync work</h3>
            <p className="note">
              The server opens a short-lived upload session for one file, and the browser sends that file to Google
              directly. No file passes through the server, so there is no file-size limit and the app runs on Vercel,
              where a single request is capped at 4.5 MB.
            </p>
            <p className="note" style={{ marginTop: 8 }}>
              Portal uploads use <En>drive.file</En>. Drive sync also needs <En>drive.readonly</En>, which Google grants for the whole account; this app only scans the <b>App Files</b> folder. The token is encrypted on the server with AES-256-GCM. Google treats drive.readonly as a restricted OAuth scope; verification and a security assessment may be required before broad external use.
            </p>
            <p className="note" style={{ marginTop: 8 }}>Files inside Drive folders sync daily from Vercel. On Hobby, the run can occur within an hour of its scheduled time; an administrator can also use <b>Sync Drive now</b>. Imported subfolders inherit their parent folder's permissions.</p>
          </div>
        </div>

        <div className="card card-pad">
          <h3 style={{ fontSize: 15, marginBottom: 4 }}>Connection steps, one time only</h3>
          <p className="note" style={{ marginBottom: 18 }}>These are the steps you need to complete yourself in <En>Google Cloud Console</En> using the company account.</p>

          <div className="steps">
            <div className="step">
              <div className="n" />
              <div>
                <h4>Create a new project</h4>
                <p>Sign in <En>console.cloud.google.com</En>, then from the top select Projects and <b>New Project</b>, name it <b>App Files</b>, press <b>Create</b>.</p>
              </div>
            </div>
            <div className="step">
              <div className="n" />
              <div>
                <h4>Enable the Google Drive API</h4>
                <p>From <En>APIs &amp; Services</En> open <En>Library</En>, search for <En>Google Drive API</En>, then press <b>Enable</b>.</p>
              </div>
            </div>
            <div className="step">
              <div className="n" />
              <div>
                <h4>consent screen</h4>
                <p>
                  From <En>APIs &amp; Services</En> open <En>OAuth consent screen</En>, select <b>External</b>, enter the
                  application name, the support email and the developer email, then press <b>Save</b>. Under
                  <En>Audience</En> press <En>Add users</En> and add the company account email as a <b>Test user</b>.
                </p>
              </div>
            </div>
            <div className="step">
              <div className="n" />
              <div>
                <h4>Create an OAuth Client ID</h4>
                <p>
                  From <En>Credentials</En> press <En>Create credentials</En>, then <En>OAuth client ID</En>, select
                  <b>Web application</b>, and under <En>Authorized redirect URIs</En> add the site's redirect URI:
                  <br />
                  <En>{cfg.redirectUri}</En>
                </p>
              </div>
            </div>
            <div className="step">
              <div className="n" />
              <div>
                <h4>Set the keys in the environment variables</h4>
                <p>
                  <En>GOOGLE_CLIENT_ID=...</En>
                  <br />
                  <En>GOOGLE_CLIENT_SECRET=...</En>
                  <br />
                  then redeploy.
                </p>
              </div>
            </div>
            <div className="step">
              <div className="n" />
              <div>
                <h4>Connect account</h4>
                <p>Press <b>Connect Google account</b>, choose the company account, press <b>Allow</b>, then <b>Switch storage to Drive</b>.</p>
              </div>
            </div>
          </div>

          <p className="note" style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
            Note: in <b>Testing</b> Google expires the token every 7 days. To prevent that, press <En>Publish app</En> on the screen <En>OAuth consent</En>.
          </p>
        </div>
      </div>
    </Shell>
  );
}
