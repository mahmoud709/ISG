import { getDb, newId } from './mongo';
import { cache } from 'react';
import { effectiveAccess, atLeast } from './permissions';

export const DEFAULT_BRANDING = {
  appName: 'Project file portal',
  companyName: 'Client company',
  tagline: 'One place for people, projects and knowledge',
  companyTagline: 'Intelligent Safety, Safe Solutions',
  logo: '/logo-placeholder.svg',
  accent: '#c9a34d',
  navy: '#0b2545',
};

const APP_ID = 'app';

async function col(name) {
  const db = await getDb();
  return db.collection(name);
}

/* ---------------- settings & branding ---------------- */

export const getSettings = cache(async function getSettings() {
  const settings = await col('settings');
  const doc = await settings.findOne({ _id: APP_ID });
  return {
    branding: { ...DEFAULT_BRANDING, ...(doc?.branding || {}) },
    storageDriver: doc?.storageDriver || process.env.STORAGE_DRIVER || 'local',
    google: doc?.google || {},
  };
});

export async function saveSettings(patch) {
  const settings = await col('settings');
  await settings.updateOne({ _id: APP_ID }, { $set: patch }, { upsert: true });
}

export async function saveBranding(branding) {
  const settings = await col('settings');
  await settings.updateOne({ _id: APP_ID }, { $set: { branding } }, { upsert: true });
}

export async function saveGoogleConnection(google) {
  const settings = await col('settings');
  await settings.updateOne({ _id: APP_ID }, { $set: { google } }, { upsert: true });
}

/* ---------------- users ---------------- */

export async function findUserByUsername(username) {
  const users = await col('users');
  return users.findOne({ username: String(username).toLowerCase() });
}

export async function findUserByEmail(email) {
  const users = await col('users');
  return users.findOne({ email: String(email).trim().toLowerCase() });
}

export async function getUser(id) {
  if (!id) return null;
  const users = await col('users');
  return users.findOne({ _id: id });
}

export async function listUsers() {
  const users = await col('users');
  return users.find({}).sort({ createdAt: 1 }).toArray();
}

export async function createUser(doc) {
  const users = await col('users');
  const user = { _id: doc._id || newId('user'), active: true, createdAt: new Date(), ...doc };
  await users.insertOne(user);
  return user;
}

export async function updateUser(id, patch) {
  const users = await col('users');
  await users.updateOne({ _id: id }, { $set: patch });
}

export async function deleteUser(id) {
  const users = await col('users');
  await users.deleteOne({ _id: id });
  const permissions = await col('permissions');
  await permissions.deleteMany({ userId: id });
}

/* ---------------- folders & permissions ---------------- */

export async function listFolders() {
  const folders = await col('folders');
  return folders.find({}).sort({ createdAt: 1 }).toArray();
}

export async function getFolder(id) {
  const folders = await col('folders');
  return folders.findOne({ _id: id });
}

export async function findFolderByDriveKey(driveKey) {
  if (!driveKey) return null;
  const folders = await col('folders');
  return folders.findOne({ driveKey });
}

export async function createFolder(doc) {
  const folders = await col('folders');
  const folder = { _id: doc._id || newId('folder'), parentId: null, createdAt: new Date(), driveKey: null, ...doc };
  await folders.insertOne(folder);
  return folder;
}

export async function updateFolder(id, patch) {
  const folders = await col('folders');
  await folders.updateOne({ _id: id }, { $set: patch });
}

export async function deleteFolders(ids) {
  const files = await col('files');
  await files.deleteMany({ folderId: { $in: ids } });
  const folders = await col('folders');
  await folders.deleteMany({ _id: { $in: ids } });
  const permissions = await col('permissions');
  await permissions.deleteMany({ folderId: { $in: ids } });
}

export async function listPermissions() {
  const permissions = await col('permissions');
  return permissions.find({}).toArray();
}

/** Set one person's explicit level on one folder. */
export async function setPermission(folderId, userId, level, userName) {
  const permissions = await col('permissions');
  await permissions.updateOne(
    { folderId, userId },
    { $set: { level, userName, updatedAt: new Date() }, $unset: { canUpload: '' } },
    { upsert: true },
  );
}

/** Remove one person's explicit row so the folder falls back to its parent. */
export async function clearPermission(folderId, userId) {
  const permissions = await col('permissions');
  await permissions.deleteOne({ folderId, userId });
}

export async function listUserPermissions(userId) {
  const permissions = await col('permissions');
  return permissions.find({ userId }).toArray();
}

export async function setFolderPermissions(folderId, grants) {
  const permissions = await col('permissions');
  await permissions.deleteMany({ folderId });
  if (grants.length) await permissions.insertMany(grants.map((g) => ({ folderId, ...g })));
}

export async function loadTree() {
  const [folders, permissions] = await Promise.all([listFolders(), listPermissions()]);
  return { folders, permissions };
}

/* ---------------- files ---------------- */

export async function listFiles({ folderId, folderIds, q, limit } = {}) {
  const files = await col('files');
  const filter = {};
  if (folderId) filter.folderId = folderId;
  if (folderIds) filter.folderId = { $in: folderIds };
  if (q) filter.name = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  let cursor = files.find(filter).sort({ createdAt: -1 });
  if (limit) cursor = cursor.limit(limit);
  return cursor.toArray();
}

export async function getFile(id) {
  const files = await col('files');
  return files.findOne({ _id: id });
}

export async function findFileByName(folderId, name) {
  const files = await col('files');
  return files.findOne({ folderId, name });
}

export async function findFileByKey(key) {
  if (!key) return null;
  const files = await col('files');
  return files.findOne({ key });
}


export async function insertFile(doc) {
  const files = await col('files');
  const file = { _id: doc._id || newId('file'), version: 1, createdAt: new Date(), ...doc };
  await files.insertOne(file);
  return file;
}

export async function updateFile(id, patch) {
  const files = await col('files');
  await files.updateOne({ _id: id }, { $set: patch });
  return getFile(id);
}

export async function deleteFile(id) {
  const files = await col('files');
  await files.deleteOne({ _id: id });
}

export async function fileCounts(folderIds) {
  const files = await col('files');
  const pipeline = [];
  if (folderIds) pipeline.push({ $match: { folderId: { $in: folderIds } } });
  pipeline.push({ $group: { _id: '$folderId', count: { $sum: 1 }, size: { $sum: '$size' } } });
  return files.aggregate(pipeline).toArray();
}

/* ---------------- activity ---------------- */

export async function logActivity({ fileId = null, folderId = null, actor, action, detail = '', meta = {} }) {
  const activities = await col('activities');
  const entry = {
    _id: newId('act'),
    fileId,
    folderId,
    actorId: actor?._id || null,
    actorName: actor?.name || actor?.username || 'system',
    action,
    detail,
    meta,
    at: new Date(),
  };
  await activities.insertOne(entry);
  return entry;
}

export const ACTIVITY_PAGE_SIZE = 20;

function activityFilter({ fileId, folderId, folderIds, actorId, action }) {
  const filter = {};
  if (fileId) filter.fileId = fileId;
  if (folderId) filter.folderId = folderId;
  if (folderIds) filter.folderId = { $in: folderIds };
  if (actorId) filter.actorId = actorId;
  if (action) filter.action = action;
  return filter;
}

/**
 * One page of the activity trail, newest first. Nothing is ever pruned:
 * the collection keeps every entry and only the view is paged.
 */
export async function listActivitiesPage({ fileId, folderId, actorId, action, page = 1, pageSize = ACTIVITY_PAGE_SIZE } = {}) {
  const activities = await col('activities');
  const filter = activityFilter({ fileId, folderId, actorId, action });
  const total = await activities.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const items = await activities
    .find(filter)
    .sort({ at: -1, _id: -1 })
    .skip((current - 1) * pageSize)
    .limit(pageSize)
    .toArray();
  return { items, total, pages, page: current, pageSize };
}

/** Small "latest N" panel for a dashboard card. The full trail is paged. */
export async function listActivities({ fileId, folderId, folderIds, actorId, action, limit = 7 } = {}) {
  const activities = await col('activities');
  return activities.find(activityFilter({ fileId, folderId, folderIds, actorId, action })).sort({ at: -1, _id: -1 }).limit(limit).toArray();
}

export async function filesByIds(ids) {
  if (!ids?.length) return [];
  const files = await col('files');
  return files.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray();
}

export async function lastActivityByFile(fileIds) {
  if (!fileIds.length) return {};
  const activities = await col('activities');
  const rows = await activities
    .aggregate([
      { $match: { fileId: { $in: fileIds } } },
      { $sort: { at: -1 } },
      { $group: { _id: '$fileId', last: { $first: '$$ROOT' } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.last]));
}

export async function counts() {
  const db = await getDb();
  const [users, folders, files] = await Promise.all([
    db.collection('users').countDocuments(),
    db.collection('folders').countDocuments(),
    db.collection('files').countDocuments(),
  ]);
  const sizeRow = await db
    .collection('files')
    .aggregate([{ $group: { _id: null, size: { $sum: '$size' } } }])
    .toArray();
  return { users, folders, files, size: sizeRow[0]?.size || 0 };
}

/* ---------------- access requests ---------------- */

export async function createAccessRequest({ user, folder }) {
  const requests = await col('accessRequests');
  const existing = await requests.findOne({ userId: user._id, folderId: folder._id, status: 'pending' });
  if (existing) return { request: existing, created: false };
  const now = new Date();
  const request = {
    _id: newId('req'), userId: user._id, userName: user.name || user.username || user.email,
    userEmail: user.email || '', folderId: folder._id, folderName: folder.name,
    status: 'pending', createdAt: now, updatedAt: now,
  };
  await requests.insertOne(request);
  return { request, created: true };
}

export async function listAccessRequests({ status, page = 1, pageSize = 25 } = {}) {
  const requests = await col('accessRequests');
  const filter = status && ['pending', 'approved', 'rejected'].includes(status) ? { status } : {};
  const total = await requests.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const items = await requests.find(filter).sort({ createdAt: -1, _id: -1 }).skip((current - 1) * pageSize).limit(pageSize).toArray();
  const counts = await requests.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]).toArray();
  return { items, total, pages, page: current, pageSize, counts: Object.fromEntries(counts.map((row) => [row._id, row.count])) };
}

export async function getAccessRequest(id) {
  if (!id) return null;
  const requests = await col('accessRequests');
  return requests.findOne({ _id: id });
}

export async function updateAccessRequest(id, patch) {
  const requests = await col('accessRequests');
  const result = await requests.updateOne({ _id: id }, { $set: { ...patch, updatedAt: new Date() } });
  return result.modifiedCount === 1;
}

/* ---------------- notifications ---------------- */

export const NOTIFICATION_TTL_SECONDS = 90 * 24 * 60 * 60;

export async function createNotifications(entries) {
  if (!entries?.length) return [];
  const notifications = await col('notifications');
  const docs = entries.map((e) => ({
    _id: newId('ntf'),
    userId: e.userId,
    type: e.type || 'info',
    title: e.title,
    body: e.body || '',
    link: e.link || null,
    actorName: e.actorName || null,
    read: false,
    createdAt: new Date(),
  }));
  await notifications.insertMany(docs);
  return docs;
}

export async function listNotifications(userId, { page = 1, pageSize = 20 } = {}) {
  const notifications = await col('notifications');
  const filter = { userId };
  const total = await notifications.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const items = await notifications
    .find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((current - 1) * pageSize)
    .limit(pageSize)
    .toArray();
  return { items, total, pages, page: current, pageSize };
}

export async function unreadCount(userId) {
  if (!userId) return 0;
  const notifications = await col('notifications');
  return notifications.countDocuments({ userId, read: false });
}

export async function notificationSummary(userId, pageSize = 8) {
  if (!userId) return { unread: 0, items: [] };
  const notifications = await col('notifications');
  const [summary] = await notifications.aggregate([
    { $match: { userId } },
    { $facet: {
      unread: [{ $match: { read: false } }, { $count: 'count' }],
      items: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: pageSize }],
    } },
  ]).toArray();
  return { unread: summary?.unread?.[0]?.count || 0, items: summary?.items || [] };
}

export async function markNotificationRead(userId, id) {
  const notifications = await col('notifications');
  await notifications.updateOne({ _id: id, userId }, { $set: { read: true } });
}

export async function markAllNotificationsRead(userId) {
  const notifications = await col('notifications');
  await notifications.updateMany({ userId, read: false }, { $set: { read: true } });
}

/** Active users with effective view access (or admins) receive file-change notifications. */
export async function userIdsWithAccess(folderId) {
  const [tree, usersCollection] = await Promise.all([loadTree(), col('users')]);
  const users = await usersCollection.find({ active: { $ne: false } }).toArray();
  return users.filter((user) => {
    if (user.active === false) return false;
    if (user.role === 'admin') return true;
    return atLeast(effectiveAccess(tree, user, folderId).level, 'view');
  }).map((user) => user._id);
}

export async function listAdmins() {
  const users = await col('users');
  return users.find({ role: 'admin', active: { $ne: false } }).toArray();
}
