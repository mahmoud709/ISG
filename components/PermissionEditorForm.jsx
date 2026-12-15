'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './icons';

export default function PermissionEditorForm({ folderId, children }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/permissions', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(event.currentTarget),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not save permissions.');
      setFeedback({ ok: true, text: result.message || 'Permissions saved.' });
      router.refresh();
    } catch (error) {
      setFeedback({ ok: false, text: error.message || 'Could not save permissions.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={saving}>
      <input type="hidden" name="folderId" value={folderId} />
      {children}
      <div className="card-pad" style={{ borderTop: '1px solid var(--line)' }}>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? <span className="button-spinner" aria-hidden="true" /> : <Icon name="check" size={16} />}
          {saving ? 'Saving permissions?' : 'Save permissions'}
        </button>
        {feedback ? <div className={`alert ${feedback.ok ? 'alert-ok' : 'alert-error'}`} role="status">{feedback.text}</div> : null}
      </div>
    </form>
  );
}
