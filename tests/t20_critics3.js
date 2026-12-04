// Етап 3: випадки, знайдені критиками (тренер, UX) — чек-ін за минулий тиждень, редагування старих обхватів,
// «Вчора» не залипає, вкладені шторки повертають на рівень вище, демо виходить після 3 год бездіяльності
const assert = require('assert');
const { launch, onboard, dump, BASE } = require('./lib');
const ld = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
(async () => {
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)), prevMon = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7);
  await page.click('#tabbar button[data-tab="body"]'); await page.waitForSelector('#checkin-card');
  // 1. чек-ін «за минулий тиждень» — понеділок минулого тижня
  await page.click('#btn-checkin-prev'); await page.waitForSelector('.ci-in');
  await page.fill('.ci-in[data-k="sleepScore"]', '77'); await page.click('#btn-checkin-save'); await page.waitForSelector('.sheet', { state: 'detached' });
  let d = await dump(page);
  assert.deepEqual(d.checkins.map((c) => c.weekStart), [ld(prevMon)], 'previous week starts on Monday');
  // 2. «Вчора» після збереження повертається на «Сьогодні»
  await page.click('#weight-card .chip:has-text("Вчора")'); await page.click('#btn-weight-save'); await page.waitForTimeout(400);
  assert.ok((await page.locator('#weight-card .chip.on').innerText()).startsWith('Сьогодні'));
  assert.ok((await page.locator('#btn-weight-save').innerText()).includes('сьогодні'));
  // 3. редагування старого заміру не підміняє новий
  const old = ld(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 20));
  await page.evaluate((date) => new Promise((res) => { const rq = indexedDB.open('pidkhid'); rq.onsuccess = () => { const t = rq.result.transaction('body', 'readwrite'); t.objectStore('body').put({ date, weightKg: null, waistCm: 81.5, chestCm: null, shouldersCm: null, bicepsLCm: 35, bicepsRCm: null, forearmCm: null, thighCm: null, calfCm: null }); t.oncomplete = () => { rq.result.close(); res(); }; }; }), old);
  await page.reload(); await page.waitForSelector('#tabbar button'); await page.click('#tabbar button[data-tab="body"]'); await page.waitForSelector('#girth-card');
  await page.click('#btn-girth'); await page.waitForSelector('.girth-in');
  await page.fill('.girth-in[data-f="waistCm"]', '82'); await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300); // чернетка на сьогодні
  await page.click('#girth-card .li:has-text("Талія")'); await page.waitForSelector('.sheet .li:has-text("Змінити")');
  await page.click('.sheet .li:has-text("Змінити")'); await page.waitForSelector('.girth-in');
  assert.equal(await page.inputValue('.girth-in[data-f="waistCm"]'), '81,5', 'edit sheet shows the old record');
  await page.fill('.girth-in[data-f="waistCm"]', '81,7'); await page.click('.sheet-foot .btn.primary'); await page.waitForTimeout(400);
  assert.ok((await page.locator('.sheet-head b').innerText()).startsWith('Талія'), 'saving an old record returns to the chart');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  await page.click('#btn-girth'); await page.waitForSelector('.girth-in');
  assert.equal(await page.inputValue('.girth-in[data-f="waistCm"]'), '82', 'new entry keeps today’s draft, not the old record');
  assert.equal(await page.locator('.sheet input[type=date]').inputValue(), ld(now), 'new entry is for today');
  // зміна дати не стирає введене
  await page.fill('.sheet input[type=date]', ld(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))); await page.dispatchEvent('.sheet input[type=date]', 'change'); await page.waitForTimeout(200);
  assert.equal(await page.inputValue('.girth-in[data-f="waistCm"]'), '82', 'date change keeps typed values');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  d = await dump(page); assert.equal(d.body.find((r) => r.date === old).waistCm, 81.7);
  // 4. вкладена шторка: запис ваги → хрестик і системний «назад» повертають до списку
  await page.click('#weight-card .btn:has-text("Усі записи")'); await page.waitForSelector('.sheet .li');
  await page.click('.sheet .li >> nth=0'); await page.waitForSelector('.sheet .linkbtn:has-text("Видалити запис")');
  assert.equal(await page.evaluate(() => history.state && history.state.pidkhid), 2);
  await page.goBack(); await page.waitForSelector('.sheet-head b:has-text("усі записи")');
  await page.waitForTimeout(500);
  await page.click('.sheet .li >> nth=0'); await page.waitForSelector('.sheet .linkbtn');
  await page.click('.sheet-head .icon-btn'); await page.waitForSelector('.sheet-head b:has-text("усі записи")');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => history.state && history.state.pidkhid), 1);
  await page.click('.sheet-foot .btn:has-text("Закрити")'); await page.waitForSelector('.sheet', { state: 'detached' });
  // 5. чернетка чек-іну переживає вивантаження застосунку; ручний нижній відступ
  await page.click('#btn-checkin'); await page.waitForSelector('.ci-in');
  await page.fill('.ci-in[data-k="restingHr"]', '57'); await page.waitForTimeout(500);
  await page.reload(); await page.waitForSelector('#tabbar button'); await page.click('#tabbar button[data-tab="body"]');
  await page.click('#btn-checkin'); await page.waitForSelector('.ci-in');
  assert.equal(await page.inputValue('.ci-in[data-k="restingHr"]'), '57', 'check-in draft survives a reload');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  await page.click('#hdr .icon-btn'); await page.click('#bottom-mode .chip:has-text("Без відступу")');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--sab')), '0px');
  await page.click('#bottom-mode .chip:has-text("Авто")');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--sab')), '');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(400);
  // 6. демо виходить саме після 3 год бездіяльності
  await page.click('#hdr .icon-btn'); await page.click('#btn-demo'); await page.waitForSelector('#demo-bar', { timeout: 30000 });
  assert.ok((await page.locator('#hdr').innerText()).includes('ДЕМО'));
  await page.evaluate(() => { sessionStorage.setItem('pidkhid-demo-at', String(Date.now() - 4 * 3600000)); });
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); })]);
  await page.waitForSelector('#tabbar button'); await page.waitForTimeout(400);
  assert.equal(await page.locator('#demo-bar').count(), 0, 'idle demo exits to the real data');
  assert.deepEqual(errors, []);
  console.log('T20 OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
