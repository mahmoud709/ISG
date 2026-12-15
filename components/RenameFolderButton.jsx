'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './icons';

export default function RenameFolderButton({ folderId, name, className = 'btn btn-ghost btn-sm', label = 'Rename', onStart }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function rename() {
    onStart?.();
    const nextName = window.prompt('Rename folder', name);
    if (!nextName?.trim() || nextName.trim() === name || busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/folders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ folderId, name: nextName.trim() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const messages = {
          NO_PERMISSION: 'You do not have permission to rename this folder.',
          FOLDER_NOT_FOUND: 'This folder no longer exists.',
          FOLDER_NAME_REQUIRED: 'Enter a folder name.',
          FOLDER_NAME_EXISTS: 'A folder with this name already exists here.',
          INVALID_FOLDER_NAME: 'Choose a valid folder name.',
          DRIVE_RENAME_FAILED: 'Google Drive could not rename this folder. The workspace name was not changed.',
        };
        throw new Error(messages[result.error] || result.error || 'Could not rename folder');
      }
      router.refresh();
    } catch (error) {
      window.alert(String(error.message || 'Folder rename failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={className} onClick={rename} disabled={busy}>
      {busy ? <span className="button-spinner" /> : <Icon name="edit" size={14} />} {label}
    </button>
  );
}
