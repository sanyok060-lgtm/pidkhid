const { chromium, devices } = require('playwright');
const BASE = process.env.PIDKHID_BASE || 'http://127.0.0.1:8765/pidkhid/';
async function launch(opts = {}) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
    locale: 'uk-UA', timezoneId: 'Europe/Warsaw', serviceWorkers: opts.sw === false ? 'block' : 'allow',
    acceptDownloads: true
  });
  const page = await ctx.newPage();
  if (opts.slowClicks !== false) { const click = page.click.bind(page); page.click = async (...a) => { const r = await click(...a); await page.waitForTimeout(opts.clock ? 0 : 480); return r; }; } // захист від подвійного тапу: 450 мс після зміни екрана
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return { browser, ctx, page, errors };
}
async function onboard(page, day = 'A') {
  await page.waitForSelector('#onb'); await page.waitForTimeout(400);
  for (let i = 0; i < 3; i++) await page.click('#onb-next');
  await page.click(`#onb .chip:has-text("День ${day}")`);
  await page.click('#onb-done');
  await page.waitForSelector('#onb', { state: 'detached' });
}
const dump = (page) => page.evaluate(() => new Promise((res, rej) => {
  const rq = indexedDB.open('pidkhid');
  rq.onsuccess = () => {
    const db = rq.result, out = {};
    const names = Array.from(db.objectStoreNames);
    const t = db.transaction(names, 'readonly');
    names.forEach((n) => {
      if (n === 'meta') { out.meta = {}; const c = t.objectStore(n).openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.meta[cur.key] = cur.value; cur.continue(); } }; }
      else { const g = t.objectStore(n).getAll(); g.onsuccess = () => { out[n] = g.result; }; }
    });
    t.oncomplete = () => { db.close(); res(out); };
    t.onerror = () => rej(t.error);
  };
  rq.onerror = () => rej(rq.error);
}));
const putSessions = (page, sessions) => page.evaluate((sessions) => new Promise((res, rej) => {
  const rq = indexedDB.open('pidkhid');
  rq.onsuccess = () => { const db = rq.result; const t = db.transaction(['sessions'], 'readwrite'); sessions.forEach((s) => t.objectStore('sessions').put(s)); t.oncomplete = () => { db.close(); res(); }; t.onerror = () => rej(t.error); };
}), sessions);
const tap = async (page, sel) => { await page.click(sel); await page.waitForTimeout(680); };
module.exports = { tap, launch, onboard, dump, putSessions, BASE };
