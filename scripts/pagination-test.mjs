import { MongoClient } from 'mongodb';

const BASE = process.env.BASE || 'http://localhost:3000';
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');

const ok = (label, cond, extra = '') => console.log(`${cond ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`);

async function login(email, password) {
  const res = await fetch(`${BASE}/api/login`, { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  const line = (res.headers.getSetCookie() || []).find((c) => c.startsWith('app_session='));
  if (!line) throw new Error(`login failed for ${email}: ${res.status}`);
  return line.split(';')[0];
}
const admin = await login('admin@gmail.com', '12345678');

const file = await db.collection('files').findOne({ name: /Payment Certificate/ });
const before = await db.collection('activities').countDocuments({ fileId: file._id });

// 45 extra entries so the trail needs three pages
const extra = Array.from({ length: 45 }, (_, i) => ({
  _id: `act_seed_page_${i}`,
  fileId: file._id,
  folderId: file.folderId,
  actorId: null,
  actorName: 'Pagination Test',
  action: i % 2 ? 'download' : 'upload',
  detail: file.name,
  meta: {},
  at: new Date(Date.now() - i * 60000),
}));
await db.collection('activities').insertMany(extra);
const total = await db.collection('activities').countDocuments({ fileId: file._id });

function rowsFromHtml(html) {
  const names = [...html.matchAll(/class="act-title"[\s\S]*?<b>(.*?)<\/b>/g)].map((m) => m[1]);
  return names;
}

const p1 = await (await fetch(`${BASE}/files/${file._id}`, { headers: { cookie: admin } })).text();
const p2 = await (await fetch(`${BASE}/files/${file._id}?page=2`, { headers: { cookie: admin } })).text();
const p3 = await (await fetch(`${BASE}/files/${file._id}?page=3`, { headers: { cookie: admin } })).text();

const c1 = (p1.match(/class="tl-item"/g) || []).length;
const c2 = (p2.match(/class="tl-item"/g) || []).length;
const c3 = (p3.match(/class="tl-item"/g) || []).length;
ok('file trail page 1 has 20 rows', c1 === 20, `rows=${c1}, total in db=${total}, before=${before}`);
ok('file trail page 2 has 20 rows', c2 === 20, `rows=${c2}`);
ok('file trail page 3 holds the remainder', c3 === total - 40, `rows=${c3}`);
ok('file trail shows the total', p1.includes(`${total} entries`) || p1.includes(`${total}<!-- --> entries`), `looking for ${total}`);

const ids1 = [...p1.matchAll(/data-act-id="([^"]+)"/g)].map((m) => m[1]);
const ids2 = [...p2.matchAll(/data-act-id="([^"]+)"/g)].map((m) => m[1]);
ok('pages do not overlap', ids1.length && ids2.length && !ids1.some((id) => ids2.includes(id)), `${ids1.length}/${ids2.length} ids`);

// admin feed
const a1 = await (await fetch(`${BASE}/admin/activity`, { headers: { cookie: admin } })).text();
const a2 = await (await fetch(`${BASE}/admin/activity?page=2`, { headers: { cookie: admin } })).text();
const a1rows = (a1.match(/class="act-row"/g) || []).length;
const a2rows = (a2.match(/class="act-row"/g) || []).length;
ok('admin feed page 1 has 20 rows', a1rows === 20, `rows=${a1rows}`);
ok('admin feed page 2 has 20 rows', a2rows === 20, `rows=${a2rows}`);
ok('admin feed pager present', a1.includes('pager-btn') && a1.includes('of'));

// filters survive paging
const f1 = await (await fetch(`${BASE}/admin/activity?action=download`, { headers: { cookie: admin } })).text();
const f2 = await (await fetch(`${BASE}/admin/activity?action=download&page=2`, { headers: { cookie: admin } })).text();
const downloadCount = await db.collection('activities').countDocuments({ action: 'download' });
const verbs = f2.split('class="act-verb">').slice(1).map((chunk) => chunk.split('<')[0]);
ok('filtered feed stays filtered on page 2', verbs.length > 0 && verbs.every((v) => v === 'Download'), `verbs=${[...new Set(verbs)].join(',')}, downloads in db=${downloadCount}`);
ok('filtered feed pager keeps the filter in its links', f1.includes('action=download'));

// nothing prunes: total only grew
const after = await db.collection('activities').countDocuments({});
ok('activity collection keeps every row', after >= total, `${after} rows in collection`);

// cleanup the synthetic rows so screenshots show real data
await db.collection('activities').deleteMany({ _id: { $regex: '^act_seed_page_' } });
await client.close();
