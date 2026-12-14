// Exercises the failure path of every form at the endpoint level, then takes
// screenshots of the inline validation states in the browser.
import puppeteer from 'puppeteer-core';

const BASE = 'http://localhost:3000';
let pass = 0; let fail = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };

const login = async (email, password) => {
  const r = await fetch(BASE + '/api/login', { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  const c = (r.headers.getSetCookie() || []).find((x) => x.startsWith('app_session='));
  return c ? c.split(';')[0] : null;
};
const post = async (path, fields, cookie) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: cookie ? { cookie } : {}, body: new URLSearchParams(fields), redirect: 'manual' });
  return { status: r.status, location: r.headers.get('location') || '' };
};
const dec = (v) => { let out = v || ''; for (let i = 0; i < 3; i++) { try { const d = decodeURIComponent(out); if (d === out) break; out = d; } catch { break; } } return out; };
const errOf = (loc) => { try { return dec(new URL(loc).searchParams.get('err')); } catch { return ''; } };
const okOf = (loc) => { try { return dec(new URL(loc).searchParams.get('ok')); } catch { return ''; } };

const admin = await login('admin@gmail.com', '12345678');
check('admin signs in', !!admin);

// 1. login form
let r = await post('/api/login', { email: '', password: '' });
check('login: empty fields rejected', errOf(r.location) === 'missing', r.location);
r = await post('/api/login', { email: 'admin@gmail.com', password: 'wrong-password' });
check('login: wrong password rejected', errOf(r.location) === 'invalid', r.location);

// 2. create user
r = await post('/api/admin/users', { action: 'create', name: '', email: '', password: '' }, admin);
check('user create: empty fields rejected', !!errOf(r.location), r.location);
r = await post('/api/admin/users', { action: 'create', name: 'Test Person', email: 'not-an-email', password: '12345678' }, admin);
check('user create: bad email rejected', /not valid/i.test(errOf(r.location)), r.location);
r = await post('/api/admin/users', { action: 'create', name: 'Test Person', email: 'admin@gmail.com', password: '12345678' }, admin);
check('user create: duplicate email rejected', errOf(r.location) === 'taken', r.location);
r = await post('/api/admin/users', { action: 'create', name: 'Test Person', email: 'new.person@isg.ae', password: '123' }, admin);
check('user create: short password rejected', /6 characters/i.test(errOf(r.location)), r.location);

// 3. reset another user's password
const users = await (await fetch(BASE + '/api/admin/users', { headers: { cookie: admin } })).text().catch(() => '');
r = await post('/api/admin/users', { action: 'reset', userId: 'usr_nope', password: '12345678' }, admin);
check('reset: unknown user rejected', !!errOf(r.location), r.location);

// 4. folder create
r = await post('/api/admin/folders', { action: 'create', name: '' }, admin);
check('folder create: empty name rejected', !!errOf(r.location), r.location);
r = await post('/api/admin/folders', { action: 'create', name: 'Bad/Name' }, admin);
check('folder create: illegal characters rejected', /cannot contain/i.test(errOf(r.location)), r.location);

// 5. settings
r = await post('/api/admin/settings', { appName: '', companyName: '' }, admin);
check('settings: empty identity rejected', !!errOf(r.location), r.location);

// 6. own password change (admin resetting himself)
r = await post('/api/account/password', { current: 'wrong', password: 'abcdef12', confirm: 'abcdef12' }, admin);
check('own password: wrong current rejected', /not correct/i.test(errOf(r.location)), r.location);
r = await post('/api/account/password', { current: '12345678', password: 'abcdef12', confirm: 'zzzzzzzz' }, admin);
check('own password: mismatch rejected', /do not match/i.test(errOf(r.location)), r.location);
r = await post('/api/account/password', { current: '12345678', password: '123', confirm: '123' }, admin);
check('own password: too short rejected', /at least 6/i.test(errOf(r.location)), r.location);
r = await post('/api/account/password', { current: '12345678', password: 'abcdef12', confirm: 'abcdef12' }, admin);
check('own password: change accepted', /changed/i.test(okOf(r.location)), r.location);
const relogin = await login('admin@gmail.com', 'abcdef12');
check('own password: new password works at login', !!relogin);
const restore = await post('/api/account/password', { current: 'abcdef12', password: '12345678', confirm: '12345678' }, relogin || admin);
check('own password: restored to demo password', /changed/i.test(okOf(restore.location)), restore.location);
check('own password: demo password works again', !!(await login('admin@gmail.com', '12345678')));

// ---- browser screenshots of inline validation ----
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950, deviceScaleFactor: 2 });
const setCookie = async (c) => page.setCookie(...c.split('; ').map((kv) => { const p = kv.split('='); const k = p.shift(); return { name: k, value: p.join('='), domain: 'localhost', path: '/' }; }));

// login: bad email + short password
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', 'admin@');
await page.type('#password', '12');
await page.click('.ws-submit');
await new Promise((r2) => setTimeout(r2, 400));
const loginErrs = await page.$$eval('.field-err', (n) => n.map((x) => x.textContent.trim()).filter(Boolean));
const loginDisabled = await page.$eval('.ws-submit', (b) => b.disabled);
check('login UI: inline messages appear', loginErrs.length >= 1, JSON.stringify(loginErrs));
check('login UI: submit disabled while invalid', loginDisabled === true);
await page.screenshot({ path: '/downloads/v9-08-login-validation.png' });

// users page: bad email in the create form
await setCookie(admin);
await page.goto(BASE + '/admin/users', { waitUntil: 'networkidle2' });
await page.type('input[name="name"]', 'A');
await page.type('input[name="email"]', 'ahmed@isg');
await page.type('input[name="password"]', '123');
await page.click('form.row-form button[type="submit"]');
await new Promise((r2) => setTimeout(r2, 400));
const userErrs = await page.$$eval('.row-form .field-err', (n) => n.map((x) => x.textContent.trim()).filter(Boolean));
check('user create UI: inline messages appear', userErrs.length >= 2, JSON.stringify(userErrs));
await page.screenshot({ path: '/downloads/v9-09-user-validation.png' });

// duplicate email, server-side, rendered inline
await page.goto(BASE + '/admin/users?err=taken', { waitUntil: 'networkidle2' });
const dup = await page.$$eval('.field-err', (n) => n.map((x) => x.textContent.trim()).filter(Boolean));
check('user create UI: duplicate email shown inline', dup.some((t) => /already has an account/i.test(t)), JSON.stringify(dup));
await page.screenshot({ path: '/downloads/v9-10-duplicate-email.png' });

// folders page: illegal characters
await page.goto(BASE + '/admin/folders', { waitUntil: 'networkidle2' });
await page.type('input[name="name"]', 'Projects/2026');
await page.click('form.row-form button[type="submit"]');
await new Promise((r2) => setTimeout(r2, 400));
const folderErrs = await page.$$eval('.row-form .field-err', (n) => n.map((x) => x.textContent.trim()).filter(Boolean));
check('folder create UI: illegal characters shown inline', folderErrs.some((t) => /cannot contain/i.test(t)), JSON.stringify(folderErrs));
await page.screenshot({ path: '/downloads/v9-11-folder-validation.png' });

// account page
await page.goto(BASE + '/account', { waitUntil: 'networkidle2' });
await page.screenshot({ path: '/downloads/v9-12-account.png', fullPage: true });

await browser.close();
console.log(`\nRESULT ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
