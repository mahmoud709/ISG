import puppeteer from 'puppeteer-core';
const BASE = 'http://localhost:3000';
const login = async (email, password) => {
  const r = await fetch(BASE + '/api/login', { method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual' });
  return (r.headers.getSetCookie() || []).find((x) => x.startsWith('app_session=')).split(';')[0];
};
const admin = await login('admin@gmail.com', '12345678');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
let bad = 0;
for (const width of [1280, 1024]) {
  await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
  await page.setCookie(...admin.split('; ').map((kv) => { const p = kv.split('='); const k = p.shift(); return { name: k, value: p.join('='), domain: 'localhost', path: '/' }; }));
  await page.goto(BASE + '/admin/users', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 400));
  const m = await page.evaluate(() => {
    const card = document.querySelector('.card:last-of-type');
    const scroll = document.querySelector('.table-scroll');
    const cardBox = card.getBoundingClientRect();
    const actions = Array.from(document.querySelectorAll('.row-actions'));
    const worst = actions.reduce((max, el) => Math.max(max, el.getBoundingClientRect().right), 0);
    return {
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      cardRight: Math.round(cardBox.right),
      actionsRight: Math.round(worst),
      tableScrolls: scroll ? scroll.scrollWidth - scroll.clientWidth : -1,
    };
  });
  const fits = m.pageOverflow <= 0 && m.actionsRight <= m.cardRight;
  if (!fits) bad++;
  console.log(`${width}px: pageOverflow=${m.pageOverflow} actionsRight=${m.actionsRight} cardRight=${m.cardRight} tableScroll=${m.tableScrolls} => ${fits ? 'FITS' : 'CLIPPED'}`);
  await page.screenshot({ path: `/downloads/v10-users-${width}.png`, fullPage: true });
}
await browser.close();
process.exit(bad ? 1 : 0);
