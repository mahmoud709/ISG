import { createNotifications, getFolder, userIdsWithAccess } from './repo';

/**
 * Tell everyone who can see a folder that a file changed, except the person
 * who changed it. In-app only; email is deliberately out of scope for now.
 */
export async function notifyFolderChange({ folderId, actor, kind, fileName, fileId }) {
  if (!folderId || !actor?._id) return;
  const [recipients, folder] = await Promise.all([userIdsWithAccess(folderId), getFolder(folderId)]);
  if (!folder) return;
  const userIds = recipients.filter((id) => id !== actor._id);
  if (!userIds.length) return;

  const folderName = folder?.name || 'folder';
  const actorName = actor.name || actor.username || 'user';
  const title = kind === 'update' ? `File updated in ${folderName}` : `New file in ${folderName}`;

  await createNotifications(
    userIds.map((userId) => ({
      userId,
      type: 'file',
      title,
      body: `${fileName} — ${actorName}`,
      link: fileId ? `/files/${fileId}` : `/files?folder=${folderId}`,
      actorName,
    })),
  );
}
