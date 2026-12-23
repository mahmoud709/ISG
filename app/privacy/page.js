import PublicPage from '../../components/PublicPage';

export const metadata = {
  title: 'Privacy Policy',
  description: 'How the Digital Workplace handles staff account, document, activity, and Google Drive data.',
};

export default function PrivacyPage() {
  return (
    <PublicPage
      active="privacy"
      eyebrow="Privacy"
      title="Privacy Policy"
      intro="Effective December 23, 2026. This policy explains how the company Digital Workplace handles information when authorized staff use the portal."
    >
      <section className="public-section">
        <h2>Who operates the workspace</h2>
        <p>The workspace is provided for staff of the company identified on this site and is administered by that company's designated administrators. For privacy questions, account requests, or concerns, contact the administrator or IT team that provided your account.</p>
      </section>
      <section className="public-section">
        <h2>Information handled by the portal</h2>
        <ul>
          <li><b>Account information:</b> name, username, work email when provided, job title, role, account status, and password verifier. Passwords are stored as salted password hashes, not as readable passwords.</li>
          <li><b>Workspace information:</b> folder and file names, file type and size, folder permissions, and file contents needed to store, preview, download, and manage documents.</li>
          <li><b>Activity and notifications:</b> records such as uploads, downloads, renames, permission changes, and related in-workspace notifications.</li>
          <li><b>Technical information:</b> the session cookie needed to keep a user signed in and information processed by the hosting, database, and storage services to operate and secure the portal.</li>
        </ul>
      </section>
      <section className="public-section">
        <h2>Google Drive data and permissions</h2>
        <p>A company administrator can connect a company-controlled Google account. The portal requests Google Drive permissions to create and manage files used by the workspace; when Drive sync is enabled, it also requests read access to list and sync files. Google may describe the read permission as covering Drive data broadly. The portal's sync routine is designed to scan the configured the App Files folder and its descendants.</p>
        <p>The connected account is used for company file storage and workspace features. Employees do not connect their own Google accounts. File and folder data is not sold or used for advertising. The portal does not send email notifications.</p>
        <p>Information received from Google APIs is used only to provide or improve user-facing features in this workspace and is handled in accordance with the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including its Limited Use requirements.</p>
      </section>
      <section className="public-section">
        <h2>Storage and service providers</h2>
        <p>Workspace account records, file metadata, permissions, activity, and notifications are stored in the database configured for the service. Depending on the company's storage setting, file contents are stored in the connected company Google Drive or the configured server storage. The service uses its hosting, database, and selected storage providers to operate the portal.</p>
        <p>For Drive uploads, file data is sent from the browser to the workspace service in short-lived chunks and forwarded to Google Drive. The portal stores the Drive file reference and related metadata so authorized staff can find and use the file.</p>
      </section>
      <section className="public-section">
        <h2>Who can access information</h2>
        <p>Access is limited by company-managed accounts and folder permissions. Company administrators can manage accounts, permissions, and documents. Employees can access files according to the effective permissions assigned to them. In-workspace activity is recorded for administration and accountability.</p>
      </section>
      <section className="public-section">
        <h2>Retention and deletion</h2>
        <p>Activity records are retained for up to 365 days and in-workspace notifications for up to 90 days. Account records, file metadata, and file contents are retained while needed by the company and until removed through the workspace or its configured storage. Deactivating an account stops that user from signing in but does not by itself delete company files.</p>
        <p>When the Google Drive connection is disconnected from the portal, the portal removes its stored connection credentials. The company may also need to revoke the application's access in Google Account settings. Contact the company administrator for account, access, correction, export, or deletion requests.</p>
      </section>
      <section className="public-section">
        <h2>Security and changes</h2>
        <p>The service uses access controls, signed sessions, password hashing, and encrypted storage for the Google refresh token. No method of internet transmission or electronic storage is completely secure. This policy may be updated when the workspace or its data practices change; the latest version will be published on this page.</p>
      </section>
    </PublicPage>
  );
}
