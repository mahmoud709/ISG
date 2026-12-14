import puppeteer from 'puppeteer-core';
const BASE = 'http://localhost:3000';
const login = async (email, password) => {
  const r = await fetch(BASE + '/api/login', { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  return (r.headers.getSetCookie() || []).find((x) => x.startsWith('app_session=')).split(';')[0];
};
const admin = await login('admin@gmail.com', '12345678');
const khaled = await login('khaled@isg.ae', 'Demo@2026');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const setCookie = async (c) => page.setCookie(...c.split('; ').map((kv) => { const p = kv.split('='); const k = p.shift(); return { name: k, value: p.join('='), domain: 'localhost', path: '/' }; }));

await page.setViewport({ width: 1440, height: 950, deviceScaleFactor: 2 });
await setCookie(khaled);
await page.goto(BASE + '/files', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: '/downloads/v10-03-employee-workspace.png', fullPage: true });
await page.screenshot({ path: '/downloads/v10-04-sidebar-logo.png', clip: { x: 0, y: 0, width: 280, height: 220 } });

await setCookie(admin);
for (const w of [1280, 1024]) {
  await page.setViewport({ width: w, height: 900, deviceScaleFactor: 2 });
  await page.goto(BASE + '/admin/users', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: `/downloads/v10-05-users-${w}.png`, fullPage: true });
}
await page.setViewport({ width: 1440, height: 950, deviceScaleFactor: 2 });
await page.goto(BASE + '/account', { waitUntil: 'networkidle2' });
await page.screenshot({ path: '/downloads/v10-06-account.png', fullPage: true });
console.log('shots done');
await browser.close();
