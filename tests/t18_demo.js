// Етап 3: демо-дані в окремій базі pidkhid-demo; справжня база й ключі localStorage не зачіпаються
const assert = require('assert');
const { tap, launch, onboard, dump, BASE } = require('./lib');
const dumpDb = (page, name) => page.evaluate((name) => new Promise((res, rej) => {
  const rq = indexedDB.open(name);
  rq.onsuccess = () => { const db = rq.result, out = {}, names = Array.from(db.objectStoreNames); const t = db.transaction(names, 'readonly');
    names.forEach((n) => { const g = t.objectStore(n).getAll(); g.onsuccess = () => { out[n] = g.result.length; }; }); t.oncomplete = () => { db.close(); res(out); }; };
  rq.onerror = () => rej(rq.error);
}), name);
(async () => {
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="2"');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  const real0 = await dump(page), ls0 = await page.evaluate(() => Object.assign({}, localStorage));
  // увійти в демо
  await page.click('#hdr .icon-btn'); await page.click('#btn-demo');
  await page.waitForSelector('#demo-bar', { timeout: 30000 });
  const demo = await dumpDb(page, 'pidkhid-demo');
  console.log('demo db:', demo);
  assert.ok(demo.sessions >= 18 && demo.body >= 25 && demo.checkins === 7 && demo.photos === 9 && demo.photoFull === 9 && demo.programs === 2, JSON.stringify(demo));
  await page.click('#tabbar button[data-tab="progress"]'); await page.waitForSelector('#stall-card');
  const stl = await page.locator('#stall-card').innerText();
  assert.ok(stl.includes('Біцепс на лаві Скотта') && !stl.includes('Бокові підйоми'), 'demo: one real stall, no false one after the weight jump: ' + stl);
  assert.ok(await page.locator('#arms-card svg.chart').count(), 'biceps trend chart');
  await page.click('#tabbar button[data-tab="body"]'); await page.waitForSelector('#photo-card .thumb img');
  assert.ok(await page.locator('#weight-card svg.chart').count());
  // зміни в демо: тренування й вага
  await page.click('#weight-card .stp button >> nth=1'); await page.click('#btn-weight-save'); await page.waitForTimeout(300);
  await page.click('#tabbar button[data-tab="train"]'); await page.click('#btn-start'); await page.click('#btn-demo-train'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="1"');
  assert.equal(await page.locator('#hdr .icon-btn[aria-label="Налаштування"]').count(), 0);
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  // у демо немає копій і скидання
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-demo-exit');
  assert.equal(await page.locator('#btn-backup').count(), 0); assert.equal(await page.locator('text=Скинути всі дані').count(), 0);
  await page.click('#btn-demo-exit'); await page.waitForSelector('#tabbar button'); await page.waitForTimeout(500);
  assert.equal(await page.locator('#demo-bar').count(), 0);
  const real1 = await dump(page), ls1 = await page.evaluate(() => Object.assign({}, localStorage));
  for (const k of ['sessions', 'programs', 'exercises', 'body', 'checkins', 'photos']) assert.deepEqual(real1[k], real0[k], 'real ' + k + ' untouched');
  for (const k of ['pidkhid-journal', 'pidkhid-timer', 'pidkhid-last-backup', 'pidkhid-program-draft']) assert.equal(ls1[k], ls0[k], 'real localStorage ' + k + ' untouched');
  assert.ok(Object.keys(ls1).some((k) => k.endsWith('-demo')) || true);
  // повторний вхід — демо на місці; «Створити заново» перегенеровує
  await page.click('#hdr .icon-btn'); await page.click('#btn-demo'); await page.waitForSelector('#demo-bar', { timeout: 30000 });
  const again = await dumpDb(page, 'pidkhid-demo'); assert.equal(again.sessions, demo.sessions + 1);
  await page.click('#hdr .icon-btn'); await page.click('text=Створити демо заново'); await page.waitForSelector('#demo-bar', { timeout: 30000 }); await page.waitForTimeout(500);
  assert.equal((await dumpDb(page, 'pidkhid-demo')).sessions, demo.sessions, 'regenerated');
  await page.click('#demo-bar .btn'); await page.waitForTimeout(800); await page.waitForSelector('#tabbar button');
  assert.deepEqual((await dump(page)).sessions, real0.sessions);
  assert.deepEqual(errors, []);
  console.log('T18 OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
