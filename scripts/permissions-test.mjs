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
const mona = await login('mona@isg.ae', 'Demo@2026');

const folders = await db.collection('folders').find({}).toArray();
const byName = (n) => folders.find((f) => f.name === n);
const projects = byName('Projects');
const towerA = byName('Tower A');
const finance = byName('Finance & Admin');
const saraUser = await db.collection('users').findOne({ email: 'sara@isg.ae' });

const towerFile = await db.collection('files').findOne({ folderId: towerA._id });
const drawFile = await db.collection('files').findOne({ folderId: byName('Drawings')._id });

const deniedPage = await (await fetch(`${BASE}/files?folder=${towerA._id}`, { headers: { cookie: sara } })).text();
ok('narrowed subfolder shows the no-access screen', deniedPage.includes('do not have access to this folder'));

const parentPage = await (await fetch(`${BASE}/files?folder=${projects._id}`, { headers: { cookie: sara } })).text();
ok('parent folder still opens', parentPage.includes('Projects') && !parentPage.includes('do not have access to this folder'));

const dl = await fetch(`${BASE}/api/files/${towerFile._id}/download`, { headers: { cookie: sara }, redirect: 'manual' });
ok('download refused in the carved-out subfolder', dl.status === 403, `status ${dl.status}`);

const dl2 = await fetch(`${BASE}/api/files/${drawFile._id}/download`, { headers: { cookie: sara }, redirect: 'manual' });
ok('download allowed where she has access', dl2.status < 400, `status ${dl2.status}`);

await fetch(`${BASE}/api/files/${towerFile._id}/rename`, {
  method: 'POST', headers: { cookie: sara }, body: new URLSearchParams({ name: 'hack.txt' }), redirect: 'manual',
});
const towerAfter = await db.collection('files').findOne({ _id: towerFile._id });
ok('rename refused in the carved-out subfolder', towerAfter.name !== 'hack.txt', towerAfter.name);

const up = await fetch(`${BASE}/api/upload`, {
  method: 'POST', headers: { cookie: sara },
  body: (() => { const f = new FormData(); f.append('folderId', towerA._id); f.append('file', new Blob(['x']), 'x.txt'); return f; })(),
});
ok('upload refused in the carved-out subfolder', up.status === 403, `status ${up.status}`);

const overrideRow = await db.collection('permissions').findOne({ folderId: towerA._id, userId: saraUser._id });
await fetch(`${BASE}/api/admin/permissions`, {
  method: 'POST', headers: { cookie: admin },
  body: new URLSearchParams({ folderId: towerA._id, [`perm_${saraUser._id}`]: 'inherit' }), redirect: 'manual',
});
const cleared = await db.collection('permissions').findOne({ folderId: towerA._id, userId: saraUser._id });
const afterClear = await (await fetch(`${BASE}/files?folder=${towerA._id}`, { headers: { cookie: sara } })).text();
ok('clearing the override restores inheritance', Boolean(overrideRow) && !cleared && !afterClear.includes('do not have access to this folder'));

await fetch(`${BASE}/api/admin/permissions`, {
  method: 'POST', headers: { cookie: admin },
  body: new URLSearchParams({ folderId: towerA._id, [`perm_${saraUser._id}`]: 'none' }), redirect: 'manual',
});
const afterSet = await (await fetch(`${BASE}/files?folder=${towerA._id}`, { headers: { cookie: sara } })).text();
ok('setting the override again narrows it', afterSet.includes('do not have access to this folder'));

const parentGrant = await db.collection('permissions').findOne({ folderId: projects._id, userId: saraUser._id });
ok('parent permission untouched by the child override', parentGrant?.level === 'download', `level ${parentGrant?.level}`);

const monaPage = await (await fetch(`${BASE}/files?folder=${finance._id}`, { headers: { cookie: mona } })).text();
ok('another employee is unaffected', monaPage.includes('do not have access to this folder'));

const audit = await (await fetch(`${BASE}/admin/users/${saraUser._id}`, { headers: { cookie: admin } })).text();
ok('per-person access audit page lists inheritance', audit.includes('Inherited from') && audit.includes('Effective access'));
await client.close();
