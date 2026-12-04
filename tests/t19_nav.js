// BACKLOG 1.3: «назад» системним свайпом (history) і свайпом униз за шапку шторки; записи історії не накопичуються
const assert = require('assert');
const { tap, launch, onboard, BASE } = require('./lib');
(async () => {
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  const depth = () => page.evaluate(() => (history.state && history.state.pidkhid) || 0);
  const len0 = await page.evaluate(() => history.length);
  // шторка: запис в історії, «назад» її закриває
  await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet');
  assert.equal(await depth(), 1);
  await page.goBack(); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(400); // захист від подвійного тапу після закриття
  assert.equal(await depth(), 0);
  // закриття хрестиком прибирає запис
  await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  assert.equal(await depth(), 0);
  // тренування → шторка → назад → назад
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  assert.equal(await depth(), 1);
  await tap(page, '.rir >> text="2"');
  await page.click('#hdr .btn'); await page.waitForSelector('#btn-finish');
  assert.equal(await depth(), 2);
  await page.goBack(); await page.waitForSelector('.sheet', { state: 'detached' });
  assert.ok(await page.locator('#dock:not(.hidden)').count(), 'still in the workout');
  await page.goBack(); await page.waitForSelector('#tabbar:not(.hidden)'); await page.waitForTimeout(500);
  assert.ok(await page.locator('text=Тренування триває').count(), 'home with the active workout');
  assert.equal(await depth(), 0);
  // свайп униз за шапку шторки
  await page.click('.btn:has-text("Продовжити")'); await page.waitForSelector('#dock:not(.hidden)');
  await page.click('#hdr .btn'); await page.waitForSelector('#btn-finish');
  const box = await page.locator('.sheet-head').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const tp = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + 60, y }] });
  await tp('touchStart', box.y + 20);
  for (let k = 1; k <= 8; k++) { await tp('touchMove', box.y + 20 + k * 25); await page.waitForTimeout(16); }
  await tp('touchEnd'); await page.waitForTimeout(500);
  assert.equal(await page.locator('.sheet').count(), 0, 'swipe down closes the sheet');
  assert.equal(await depth(), 1);
  // короткий свайп униз — шторка лишається
  await page.click('#hdr .btn'); await page.waitForSelector('#btn-finish');
  await tp('touchStart', box.y + 20); await tp('touchMove', box.y + 45); await tp('touchMove', box.y + 60); await page.waitForTimeout(300); await tp('touchEnd'); await page.waitForTimeout(400);
  assert.equal(await page.locator('.sheet').count(), 1, 'short drag snaps back');
  await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)'); await page.waitForTimeout(400);
  assert.equal(await depth(), 0);
  // 10 відкриттів і закриттів не роздувають історію
  for (let i = 0; i < 10; i++) { await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet'); await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(150); }
  const len1 = await page.evaluate(() => history.length);
  assert.ok(len1 <= len0 + 3, 'history length ' + len0 + ' → ' + len1);
  assert.deepEqual(errors, []);
  console.log('T19 OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
