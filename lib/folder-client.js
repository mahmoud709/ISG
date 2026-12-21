export async function createWorkspaceFolder(name, parentId) {
  const response = await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ name, parentId }),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The server returned an invalid response while creating the folder.');
  }

  if (!response.ok) {
    const messages = {
      NO_PERMISSION: 'You do not have permission to create folders here.',
      PARENT_FOLDER_NOT_FOUND: 'The parent folder no longer exists.',
      FOLDER_NAME_EXISTS: 'A folder with this name already exists here.',
      FOLDER_CREATE_FAILED: 'The folder could not be created in the storage provider.',
    };
    throw new Error(messages[result.error] || result.error || 'Could not create folder');
  }
  if (!result.folder?.name) throw new Error('The server did not confirm folder creation.');

  return result.folder;
}
