const BASE = process.env.BASE || 'http://localhost:3000';

function cookieFrom(res, name = 'app_session') {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const line = raw.find((c) => c.startsWith(name + '='));
  return line ? line.split(';')[0] : null;
}
async function login(email, password) {
  const res = await fetch(`${BASE}/api/login`, { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  const cookie = cookieFrom(res);
  if (!cookie) throw new Error(`login failed for ${email}: ${res.status}`);
  return cookie;
}
const ok = (label, cond, extra = '') => console.log(`${cond ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`);

const admin = await login('admin@gmail.com', '12345678');
ok('admin login', true);

const stamp = Date.now().toString(36);
let res = await fetch(`${BASE}/api/admin/users`, {
  method: 'POST', headers: { cookie: admin },
  body: new URLSearchParams({ action: 'create', name: 'Test Employee', email: `t${stamp}@isg.ae`, password: 'Test@1234', jobTitle: 'Test role', role: 'employee' }),
  redirect: 'manual',
});
ok('create user', res.status === 303);

const employee = await login(`t${stamp}@isg.ae`, 'Test@1234');
ok('employee login', true);

res = await fetch(`${BASE}/api/admin/folders`, {
  method: 'POST', headers: { cookie: admin },
  body: new URLSearchParams({ action: 'create', name: `Test Folder ${stamp}`, parentId: '' }),
  redirect: 'manual',
});
ok('create folder', res.status === 303);

const { MongoClient } = await import('mongodb');
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');
const folder = await db.collection('folders').findOne({ name: `Test Folder ${stamp}` });
const testUser = await db.collection('users').findOne({ email: `t${stamp}@isg.ae` });

res = await fetch(`${BASE}/files?folder=${folder._id}`, { headers: { cookie: employee }, redirect: 'manual' });
{
  const body = await res.text();
  ok('no-access folder shows the deny screen', res.status === 200 && body.includes('do not have access to this folder'));
}

res = await fetch(`${BASE}/api/admin/permissions`, {
  method: 'POST', headers: { cookie: admin },
  body: new URLSearchParams({ folderId: folder._id, [`perm_${testUser._id}`]: 'edit' }),
  redirect: 'manual',
});
ok('grant permission', res.status === 303);

const form = new FormData();
form.append('folderId', folder._id);
form.append('file', new Blob(['test content ' + stamp], { type: 'text/plain' }), 'test-file.txt');
res = await fetch(`${BASE}/api/upload`, { method: 'POST', headers: { cookie: employee }, body: form });
const upload = await res.json();
ok('employee upload', res.status === 200 && upload.count === 1, JSON.stringify(upload).slice(0, 80));

const fileId = upload.files[0].id;
res = await fetch(`${BASE}/api/files/${fileId}/download`, { headers: { cookie: employee } });
const body = await res.text();
ok('download', res.status === 200 && body.includes(stamp));

let acts = await db.collection('activities').find({ fileId }).sort({ at: -1 }).toArray();
ok('activity trail written', acts.length >= 2 && acts.some((a) => a.action === 'upload') && acts.some((a) => a.action === 'download'), `${acts.length} entries`);

res = await fetch(`${BASE}/files/${fileId}`, { headers: { cookie: employee } });
const html = await res.text();
ok('file detail page shows trail', html.includes('File log') && html.includes('Test Employee'));

res = await fetch(`${BASE}/api/files/${fileId}/rename`, {
  method: 'POST', headers: { cookie: employee },
  body: new URLSearchParams({ name: 'renamed-file.txt' }), redirect: 'manual',
});
const renamed = await db.collection('files').findOne({ _id: fileId });
ok('rename + activity', res.status === 303 && renamed.name === 'renamed-file.txt' && renamed.updatedByName === 'Test Employee');

const mona = await login('mona@isg.ae', 'Demo@2026');
res = await fetch(`${BASE}/api/files/${fileId}/download`, { headers: { cookie: mona } });
ok('other employee blocked', res.status === 403);

res = await fetch(`${BASE}/api/upload`, {
  method: 'POST', headers: { cookie: mona },
  body: (() => { const f = new FormData(); f.append('folderId', folder._id); f.append('file', new Blob(['x']), 'x.txt'); return f; })(),
});
ok('upload blocked without rights', res.status === 403);

res = await fetch(`${BASE}/admin/activity`, { headers: { cookie: admin } });
const actHtml = await res.text();
ok('admin activity page', res.status === 200 && actHtml.includes('Activity log'));

// branding is editable, not hard-coded
res = await fetch(`${BASE}/api/admin/settings`, {
  method: 'POST', headers: { cookie: admin },
  body: (() => {
    const f = new FormData();
    f.append('appName', 'Test Workspace');
    f.append('companyName', 'Test Company L.L.C');
    f.append('tagline', 'Test tagline');
    return f;
  })(),
  redirect: 'manual',
});
const settings = await db.collection('settings').findOne({ _id: 'app' });
const loginHtml = await (await fetch(`${BASE}/login`)).text();
ok('branding change applied', res.status === 303 && settings.branding.companyName === 'Test Company L.L.C' && loginHtml.includes('Test Company L.L.C'));

await fetch(`${BASE}/api/admin/settings`, {
  method: 'POST', headers: { cookie: admin },
  body: (() => {
    const f = new FormData();
    f.append('appName', 'ISG Digital Workplace');
    f.append('companyName', 'Intelligent Solution Group L.L.C');
    f.append('tagline', 'One place for people, projects and knowledge');
    return f;
  })(),
  redirect: 'manual',
});

res = await fetch(`${BASE}/api/admin/files`, { method: 'POST', headers: { cookie: admin }, body: new URLSearchParams({ fileId }), redirect: 'manual' });
const gone = await db.collection('files').findOne({ _id: fileId });
ok('delete file', res.status === 303 && !gone);

res = await fetch(`${BASE}/api/logout`, { method: 'POST', headers: { cookie: admin }, redirect: 'manual' });
ok('logout', res.status === 303);
await client.close();
