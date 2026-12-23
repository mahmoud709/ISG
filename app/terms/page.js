import PublicPage from '../../components/PublicPage';

export const metadata = {
  title: 'Terms of Use',
  description: 'Terms for authorized staff using the company Digital Workplace.',
};

export default function TermsPage() {
  return (
    <PublicPage
      active="terms"
      eyebrow="Terms"
      title="Terms of Use"
      intro="Effective December 23, 2026. These terms apply to authorized staff using the company Digital Workplace."
    >
      <section className="public-section">
        <h2>Authorized use</h2>
        <p>The portal is for personnel authorized by the company. Use only your own account, keep your credentials confidential, and use the workspace for legitimate company work. Do not attempt to access folders or information beyond your permissions.</p>
      </section>
      <section className="public-section">
        <h2>Documents and account security</h2>
        <p>Upload and share material only when you are authorized to do so and follow company confidentiality, records, and security requirements. Do not upload unlawful content, malware, or material that violates another person's rights. Report suspected account misuse or accidental disclosure to the company administrator or IT team promptly.</p>
      </section>
      <section className="public-section">
        <h2>Permissions and monitoring</h2>
        <p>Company administrators control accounts, folder access, and storage settings. Access can be changed or suspended when required. The portal records file and administration activity to support security and accountability.</p>
      </section>
      <section className="public-section">
        <h2>Company records and service availability</h2>
        <p>Documents stored in the portal remain company records. Removing a user's access does not necessarily delete documents or copies held in company-managed storage. The service depends on internet connectivity and third-party hosting, database, and storage providers, so uninterrupted availability cannot be guaranteed.</p>
      </section>
      <section className="public-section">
        <h2>Questions</h2>
        <p>For access help, document requests, or questions about these terms, contact the company administrator or IT team that provided your account. The company may update these terms as the workspace changes; continued use after an update is subject to the current version.</p>
      </section>
    </PublicPage>
  );
}
