import puppeteer from 'puppeteer-core';
import { MongoClient } from 'mongodb';

const BASE = 'http://localhost:3000';
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');

async function login(email, password) {
  const res = await fetch(`${BASE}/api/login`, { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  return (res.headers.getSetCookie() || []).find((c) => c.startsWith('app_session=')).split(';')[0];
}
const admin = await login('admin@gmail.com', '12345678');
const khaled = await login('khaled@isg.ae', 'Demo@2026');
const sara = await login('sara@isg.ae', 'Demo@2026');

const folders = await db.collection('folders').find({}).toArray();
const tenders = folders.find((f) => f.name === 'Tenders & Proposals');
const finance = folders.find((f) => f.name === 'Finance & Admin');

// admin uploads into a folder Khaled can see → Khaled is notified
const form = new FormData();
form.append('folderId', tenders._id);
form.append('file', new Blob([Buffer.from('proof')], { type: 'text/plain' }), 'Tender Clarification - Package 12.txt');
await fetch(`${BASE}/api/upload`, { method: 'POST', headers: { cookie: admin }, body: form });

// Sara asks for access to Finance → the admin is notified
await fetch(`${BASE}/api/access-request`, {
  method: 'POST', headers: { cookie: sara }, body: new URLSearchParams({ folderId: finance._id }), redirect: 'manual',
});

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
const setCookie = async (c) => page.setCookie(...c.split('; ').map((kv) => { const [k, ...r] = kv.split('='); return { name: k, value: r.join('='), domain: 'localhost', path: '/' }; }));

for (const [name, path, cookie, clip] of [
  ['v7-01-recipient-bell', '/files', khaled, null],
  ['v7-02-recipient-notifications', '/notifications', khaled, null],
  ['v7-03-admin-notifications', '/notifications', admin, null],
]) {
  await setCookie(cookie);
  await page.goto(BASE + path, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: `/downloads/${name}.png`, fullPage: true });
  console.log('shot', name);
}

// permissions screens
const hr = folders.find((f) => f.name === 'Human Resources');
const towerA = folders.find((f) => f.name === 'Tower A');
const saraUser = await db.collection('users').findOne({ email: 'sara@isg.ae' });
for (const [name, path] of [
  ['v7-04-permissions-inherit', `/admin/folders/${towerA._id}`],
  ['v7-05-permissions-parent', `/admin/folders/${hr._id}`],
  ['v7-06-user-access-audit', `/admin/users/${saraUser._id}`],
]) {
  await setCookie(admin);
  await page.goto(BASE + path, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: `/downloads/${name}.png`, fullPage: true });
  console.log('shot', name);
}
await browser.close();
await client.close();
