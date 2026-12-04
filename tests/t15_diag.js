// v0.4.4+: сторінка діагностики екрана відкривається з налаштувань через service worker, і назад
const assert = require('assert');
const { launch, onboard, BASE } = require('./lib');
(async () => {
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
  await page.click('[aria-label="Налаштування"]');
  await page.click('#btn-diag-screen');
  await page.waitForSelector('#panel');
  const txt = await page.textContent('#out');
  assert.ok(/Екран:/.test(txt) && /safe-area/.test(txt), txt);
  await page.click('#b-swipe'); await page.waitForTimeout(300);
  assert.ok(page.url().includes('#swipe-1'));
  await page.goBack(); await page.waitForTimeout(400);
  assert.ok(/Свайп «назад»: СИСТЕМНИЙ Є/.test(await page.textContent('#out')));
  await page.screenshot({ path: process.env.SHOT || '/home/claude/scratch/diag.png' });
  await page.click('#b-back'); await page.waitForSelector('#tabbar button');
  assert.ok(!page.url().includes('diag'));
  // офлайн: діагностика є в кеші
  await page.context().setOffline(true);
  await page.goto(BASE + 'diag.html'); await page.waitForSelector('#panel');
  await page.context().setOffline(false);
  assert.deepEqual(errors, []);
  console.log('t15_diag OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
