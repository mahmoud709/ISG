'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './icons';
import FolderNameDialog from './FolderNameDialog';

export default function RenameFolderButton({ folderId, name, className = 'btn btn-ghost btn-sm', label = 'Rename', onStart }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);

  async function rename(nextName) {
    const response = await fetch('/api/folders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ folderId, name: nextName }),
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
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setDialogOpen(true)}>
        <Icon name="edit" size={14} /> {label}
      </button>
      {dialogOpen ? (
        <FolderNameDialog
          title="Rename folder"
          initialName={name}
          submitLabel="Save name"
          onConfirm={rename}
          onClose={() => { setDialogOpen(false); onStart?.(); }}
        />
      ) : null}
    </>
  );
}
