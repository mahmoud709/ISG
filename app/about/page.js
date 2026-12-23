import PublicPage from '../../components/PublicPage';

export const metadata = {
  title: 'About the Digital Workplace',
  description: 'The company workspace for project folders, controlled documents, file previews, and team activity.',
};

export default function AboutPage() {
  return (
    <PublicPage
      active="home"
      eyebrow="Company workspace"
      title="One secure place for company documents and project work."
      intro="The Digital Workplace helps authorized company staff find, organize, share, and work with project documents through permission-controlled folders."
    >
      <section className="public-feature-grid" aria-label="Workspace features">
        <article><span>01</span><h2>Organized project files</h2><p>Browse department and project folders, upload files, and preserve nested folder structures.</p></article>
        <article><span>02</span><h2>Access managed by the company</h2><p>Folder permissions determine who can view, download, upload, or manage documents.</p></article>
        <article><span>03</span><h2>Previews and activity</h2><p>Preview supported documents in the workspace and review relevant file activity and notifications.</p></article>
      </section>
      <section className="public-section">
        <h2>For authorized staff</h2>
        <p>This is a private workplace service. Accounts are created and managed by the company. Employees sign in with their workspace credentials; they do not need a personal Google account to use the portal.</p>
        <Link className="public-primary" href="/login">Staff sign in</Link>
      </section>
      <section className="public-section public-google-disclosure">
        <h2>Google Drive use</h2>
        <p>When the company administrator connects Google Drive, the workspace uses the connected company account to store and manage portal files. Google Drive access is used to provide file upload, download, preview, and the optional sync of the configured the App Files folder. The Google authorization screen describes the permissions requested by the connected account.</p>
        <p>Information received from Google APIs is used only to provide or improve user-facing features in this workspace, is not sold, and is handled in accordance with the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including its Limited Use requirements. See our <Link href="/privacy">Privacy Policy</Link>.</p>
      </section>
    </PublicPage>
  );
}
