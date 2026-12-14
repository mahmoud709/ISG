import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import nextEnv from '@next/env';
const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}

const storageDir = path.join(process.cwd(), '.storage');
fs.mkdirSync(storageDir, { recursive: true });

const hash = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
};

const now = Date.now();
const ago = (hours) => new Date(now - hours * 3600000);

const client = new MongoClient(uri);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');

const seedCollections = ['users', 'folders', 'permissions', 'files', 'activities', 'notifications', 'settings'];
const populated = [];
for (const name of seedCollections) {
  if (await db.collection(name).estimatedDocumentCount()) populated.push(name);
}
if (populated.length) {
  await client.close();
  console.error('Refusing to seed non-empty collections: ' + populated.join(', ') + '. Use a fresh demo database.');
  process.exit(1);
}

let seq = 0;
const id = (prefix) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36).padStart(3, '0')}`;

const people = [
  { name: 'System Administrator', email: 'admin@gmail.com', password: '12345678', role: 'admin', jobTitle: 'System Administrator' },
  { name: 'Sara Youssef', email: 'sara@isg.ae', password: 'Demo@2026', role: 'employee', jobTitle: 'Document Controller' },
  { name: 'Ahmed Sami', email: 'ahmed@isg.ae', password: 'Demo@2026', role: 'employee', jobTitle: 'HR Officer' },
  { name: 'Khaled Fouad', email: 'khaled@isg.ae', password: 'Demo@2026', role: 'employee', jobTitle: 'Finance Manager' },
  { name: 'Mona Abdelrahman', email: 'mona@isg.ae', password: 'Demo@2026', role: 'employee', jobTitle: 'HSE Engineer' },
];

const users = people.map((p) => {
  const { salt, hash: h } = hash(p.password);
  return {
    _id: id('user'),
    name: p.name,
    email: p.email,
    username: p.email.split('@')[0],
    role: p.role,
    jobTitle: p.jobTitle,
    salt,
    passwordHash: h,
    active: true,
    createdAt: ago(720),
  };
});
await db.collection('users').insertMany(users);
const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));

const mkFolder = (name, description, parentId = null) => ({
  _id: id('folder'), name, description, parentId, createdAt: ago(600), driveKey: null,
});

const sections = [
  ['Human Resources', 'Employees & policies'],
  ['Document Control', 'Company files & archive'],
  ['Tenders & Proposals', 'Bids & submissions'],
  ['Projects', 'Project documentation'],
  ['HSE & Quality', 'Procedures & records'],
  ['Finance & Admin', 'Financial & admin records'],
  ['Forms & Requests', 'Internal workflows'],
  ['Management', 'Reports & decisions'],
].map(([name, description]) => mkFolder(name, description));

await db.collection('folders').insertMany(sections);
const sec = Object.fromEntries(sections.map((f) => [f.name, f]));

const subs = [
  mkFolder('Contracts', 'Signed contracts', sec['Document Control']._id),
  mkFolder('Drawings', 'Approved drawings', sec['Document Control']._id),
  mkFolder('Tower A', 'Project files', sec['Projects']._id),
  mkFolder('Villas Phase 1', 'Project files', sec['Projects']._id),
  mkFolder('Policies', 'HR policies', sec['Human Resources']._id),
  mkFolder('Staff Files', 'Employee records', sec['Human Resources']._id),
];
await db.collection('folders').insertMany(subs);
const sub = Object.fromEntries(subs.map((f) => [f.name, f]));

const grants = [
  // Document Control: Sara runs it, and keeps it inside Contracts and Drawings.
  [sec['Document Control']._id, 'sara@isg.ae', 'upload'],
  [sub['Contracts']._id, 'sara@isg.ae', 'upload'],
  [sub['Drawings']._id, 'sara@isg.ae', 'edit'],
  // Projects: Sara sees the section, but Tower A is carved out for her.
  [sec['Projects']._id, 'sara@isg.ae', 'download'],
  [sub['Tower A']._id, 'sara@isg.ae', 'none'],
  // HR: Ahmed has the section, Staff Files is carved out.
  [sec['Human Resources']._id, 'ahmed@isg.ae', 'upload'],
  [sub['Staff Files']._id, 'ahmed@isg.ae', 'none'],
  [sec['Finance & Admin']._id, 'khaled@isg.ae', 'manage'],
  [sec['Tenders & Proposals']._id, 'khaled@isg.ae', 'view'],
  [sec['HSE & Quality']._id, 'mona@isg.ae', 'upload'],
  [sec['Projects']._id, 'mona@isg.ae', 'view'],
  [sec['Forms & Requests']._id, 'sara@isg.ae', 'upload'],
  [sec['Management']._id, 'sara@isg.ae', 'view'],
];
await db.collection('permissions').insertMany(
  grants.map(([folderId, email, level]) => ({ folderId, userId: byEmail[email]._id, userName: byEmail[email].name, level })),
);

const filesSpec = [
  ['Subcontract Agreement - Tower A.pdf', sub['Contracts'], 'sara@isg.ae', 30, 'application/pdf', 1420000],
  ['Consultant Contract - Signed.pdf', sub['Contracts'], 'sara@isg.ae', 26, 'application/pdf', 986000],
  ['Tower A - Structural Drawings Rev C.pdf', sub['Drawings'], 'sara@isg.ae', 22, 'application/pdf', 5240000],
  ['Tower A - Foundation Layout Rev B.pdf', sub['Tower A'], 'mona@isg.ae', 19, 'application/pdf', 1830000],
  ['Staff File - Ahmed Sami.pdf', sub['Staff Files'], 'ahmed@isg.ae', 15, 'application/pdf', 220000],
  ['Project Schedule - Villas Phase 1.xlsx', sec['Projects'], 'sara@isg.ae', 20, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 148000],
  ['HR Policy Manual 2026.pdf', sub['Policies'], 'ahmed@isg.ae', 18, 'application/pdf', 512000],
  ['Staff List - December.xlsx', sub['Staff Files'], 'ahmed@isg.ae', 14, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 74000],
  ['Monthly Financial Report - Nov.xlsx', sec['Finance & Admin'], 'khaled@isg.ae', 10, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 96000],
  ['Payment Certificate 04.pdf', sec['Finance & Admin'], 'khaled@isg.ae', 8, 'application/pdf', 412000],
  ['HSE Inspection Report - Week 49.pdf', sec['HSE & Quality'], 'mona@isg.ae', 6, 'application/pdf', 738000],
  ['Method Statement - Excavation.docx', sec['HSE & Quality'], 'mona@isg.ae', 4, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 128000],
  ['Tender Submission - Package 12.pdf', sec['Tenders & Proposals'], 'khaled@isg.ae', 3, 'application/pdf', 2240000],
  ['Leave Request Form.docx', sec['Forms & Requests'], 'sara@isg.ae', 2, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 64000],
];

const files = [];
const activities = [];
for (const [name, folder, email, hoursAgo, mime, size] of filesSpec) {
  const key = crypto.randomBytes(16).toString('hex');
  const body = Buffer.alloc(size, 0x20);
  body.write(`Demo file: ${name}`, 0, 'utf8');
  fs.writeFileSync(path.join(storageDir, key), body);
  const owner = byEmail[email];
  const createdAt = ago(hoursAgo);
  const file = {
    _id: id('file'), name, mimeType: mime, size, key, folderId: folder._id,
    uploadedBy: owner._id, uploadedByName: owner.name,
    createdAt, version: 1, updatedBy: owner._id, updatedByName: owner.name, updatedAt: createdAt,
  };
  files.push(file);
  activities.push({ _id: id('act'), fileId: file._id, folderId: folder._id, actorId: owner._id, actorName: owner.name, action: 'upload', detail: name, meta: { version: 1 }, at: createdAt });
  activities.push({ _id: id('act'), fileId: file._id, folderId: folder._id, actorId: byEmail['admin@gmail.com']._id, actorName: 'System Administrator', action: 'download', detail: name, meta: {}, at: ago(Math.max(hoursAgo - 1, 0.5)) });
}
await db.collection('files').insertMany(files);
await db.collection('activities').insertMany(activities);

const sara = byEmail['sara@isg.ae'];
const admin = byEmail['admin@gmail.com'];
const notifications = [
  { userId: sara._id, type: 'file', title: 'New file in Contracts', body: 'Consultant Contract - Signed.pdf — uploaded by Sara Youssef', link: `/files/${files[1]._id}`, createdAt: ago(3) },
  { userId: sara._id, type: 'file', title: 'New file in Drawings', body: 'Tower A - Structural Drawings Rev C.pdf — uploaded by Sara Youssef', link: `/files/${files[2]._id}`, createdAt: ago(20) },
  { userId: sara._id, type: 'access', title: 'Access granted: Forms & Requests', body: 'You can upload and download in this folder from now on.', link: `/files?folder=${sec['Forms & Requests']._id}`, createdAt: ago(30), read: true },
  { userId: byEmail['khaled@isg.ae']._id, type: 'file', title: 'Payment Certificate 04.pdf was updated', body: 'Uploaded by Mona Abdelrahman in Finance & Admin.', link: `/files/${files[files.length - 1]._id}`, createdAt: ago(2) },
  { userId: byEmail['khaled@isg.ae']._id, type: 'file', title: 'New file in Tenders & Proposals', body: 'Tender Submission - Package 12.pdf is ready to download.', link: `/files?folder=${sec['Tenders & Proposals']._id}`, createdAt: ago(9), read: true },
  { userId: admin._id, type: 'request', title: 'Access request: Mona Abdelrahman', body: 'Requesting access to Finance & Admin.', link: `/admin/folders/${sec['Finance & Admin']._id}`, createdAt: ago(1) },
];
await db.collection('notifications').insertMany(
  notifications.map((n) => ({ _id: id('ntf'), read: false, ...n })),
);

await db.collection('settings').insertOne({
  _id: 'app',
  branding: {
    appName: 'ISG Digital Workplace',
    companyName: 'Intelligent Solution Group L.L.C',
    companyTagline: 'Intelligent Safety, Safe Solutions',
    tagline: 'One place for people, projects and knowledge',
    logo: '/isg-mark.png',
    accent: '#2f80c9',
    navy: '#16324f',
  },
  storageDriver: 'local',
  google: {},
});

await db.collection('activities').createIndex({ at: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60, name: 'activity_ttl_1y' });
await db.collection('notifications').createIndex({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60, name: 'notification_ttl_90d' });

console.log(`seeded: ${users.length} users, ${sections.length + subs.length} folders, ${files.length} files, ${notifications.length} notifications`);
console.log('demo login: admin@gmail.com / 12345678');
await client.close();
