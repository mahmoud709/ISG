import { MongoClient } from 'mongodb';

const BASE = process.env.BASE || 'http://localhost:3000';
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');
const ok = (label, cond, extra = '') => console.log(`${cond ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`);

async function login(email, password) {
  const res = await fetch(`${BASE}/api/login`, { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  const line = (res.headers.getSetCookie() || []).find((c) => c.startsWith('app_session='));
  if (!line) throw new Error(`login failed ${email}`);
  return line.split(';')[0];
}

const admin = await login('admin@gmail.com', '12345678');
const sara = await login('sara@isg.ae', 'Demo@2026');
const khaled = await login('khaled@isg.ae', 'Demo@2026');

const users = await db.collection('users').find({}).toArray();
const khaledUser = users.find((u) => u.email === 'khaled@isg.ae');
const adminUser = users.find((u) => u.email === 'admin@gmail.com');
const folders = await db.collection('folders').find({}).toArray();
const tenders = folders.find((f) => f.name === 'Tenders & Proposals');
const finance = folders.find((f) => f.name === 'Finance & Admin');

const unread = async (userId) => db.collection('notifications').countDocuments({ userId, read: false });
const bell = async (cookie) => {
  const html = await (await fetch(`${BASE}/files`, { headers: { cookie } })).text();
  const m = html.match(/bell-dot[^>]*>(\d+)</) || html.match(/bell-badge[^>]*>(\d+)</);
  return m ? Number(m[1]) : 0;
};

const khaledBefore = await unread(khaledUser._id);
const bellBefore = await bell(khaled);

// 1) admin uploads into Tenders & Proposals; khaled has view access there
const form = new FormData();
form.append('folderId', tenders._id);
form.append('file', new Blob([Buffer.from('proof of notification')], { type: 'text/plain' }), `proof-${Date.now()}.txt`);
const up = await fetch(`${BASE}/api/upload`, { method: 'POST', headers: { cookie: admin }, body: form });
const upJson = await up.json();
ok('upload by admin succeeded', up.ok && upJson.ok, `count ${upJson.count}`);

const khaledAfter = await unread(khaledUser._id);
ok('recipient with access got a notification', khaledAfter === khaledBefore + 1, `${khaledBefore} → ${khaledAfter}`);
const bellAfter = await bell(khaled);
ok('bell count changed for the recipient', bellAfter === bellBefore + 1, `${bellBefore} → ${bellAfter}`);

const note = await db.collection('notifications').find({ userId: khaledUser._id, read: false }).sort({ createdAt: -1 }).limit(1).toArray();
ok('notification names the folder and the file', note[0]?.title?.includes('Tenders & Proposals') && note[0]?.body?.includes('proof-'), note[0]?.title);

const page = await (await fetch(`${BASE}/notifications`, { headers: { cookie: khaled } })).text();
ok('notification is listed on the notifications page', page.includes('proof-') || page.includes('Tenders & Proposals'));

const read = await fetch(`${BASE}/api/notifications/read`, {
  method: 'POST', headers: { cookie: khaled, 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ id: note[0]._id }), redirect: 'manual',
});
const afterRead = await db.collection('notifications').findOne({ _id: note[0]._id });
ok('opening it marks it read', afterRead.read === true, `status ${read.status}`);
const bellAfterRead = await bell(khaled);
ok('bell count drops after reading', bellAfterRead === bellAfter - 1, `${bellAfter} → ${bellAfterRead}`);

// 2) the uploader is never notified of their own upload
const adminUnreadFromUpload = await db.collection('notifications').countDocuments({
  userId: adminUser._id, read: false, title: /Tenders & Proposals/,
});
ok('uploader is not notified about their own upload', adminUnreadFromUpload === 0, `found ${adminUnreadFromUpload}`);

// 3) request access reaches the admin
const adminBefore = await unread(adminUser._id);
const req = await fetch(`${BASE}/api/access-request`, {
  method: 'POST', headers: { cookie: sara }, body: new URLSearchParams({ folderId: finance._id }), redirect: 'manual',
});
const adminAfter = await unread(adminUser._id);
ok('access request reaches the admin', adminAfter === adminBefore + 1, `${adminBefore} → ${adminAfter}`);
const reqNote = await db.collection('notifications').find({ userId: adminUser._id, type: 'request' }).sort({ createdAt: -1 }).limit(1).toArray();
ok('request notification is typed and linked to the folder', reqNote[0]?.title?.includes('Access request') && reqNote[0]?.link?.includes(finance._id), reqNote[0]?.title);

// 4) mark-all-read
await fetch(`${BASE}/api/notifications/read-all`, { method: 'POST', headers: { cookie: khaled }, redirect: 'manual' });
ok('mark all as read clears the recipient badge', (await unread(khaledUser._id)) === 0);

await client.close();
