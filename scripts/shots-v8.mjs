import puppeteer from 'puppeteer-core';
import { MongoClient } from 'mongodb';

const BASE = 'http://localhost:3000';
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'isg_files');

const login = async (email, password) => {
  const r = await fetch(BASE + '/api/login', { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  return (r.headers.getSetCookie() || []).find((x) => x.startsWith('app_session=')).split(';')[0];
};
const admin = await login('admin@gmail.com', '12345678');
const khaled = await login('khaled@isg.ae', 'Demo@2026');

const folders = await db.collection('folders').find({}).toArray();
const towerA = folders.find((f) => f.name === 'Tower A');
const saraUser = await db.collection('users').findOne({ email: 'sara@isg.ae' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
const setCookie = async (c) => page.setCookie(...c.split('; ').map((kv) => { const parts = kv.split('='); const k = parts.shift(); return { name: k, value: parts.join('='), domain: 'localhost', path: '/' }; }));

const plan = [
  ['v8-01-employee-workspace', '/files', khaled],
  ['v8-02-permissions-inherit', '/admin/folders/' + towerA._id, admin],
  ['v8-03-user-access-audit', '/admin/users/' + saraUser._id, admin],
];
for (const item of plan) {
  await setCookie(item[2]);
  await page.goto(BASE + item[1], { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: '/downloads/' + item[0] + '.png', fullPage: true });
  console.log('shot', item[0]);
}
await browser.close();
await client.close();
