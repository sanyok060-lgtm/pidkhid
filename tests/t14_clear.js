// Кнопка «Очистити» в імпорті: одним тапом, з поверненням; текст після закриття шторки лишається, доки не очистиш
const { launch, onboard, BASE } = require('./lib');
const assert = require('assert');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  await page.goto(BASE); await onboard(page, 'A');
  await page.click('#tabbar button[data-tab="program"]'); await page.click('#btn-import'); await page.waitForSelector('#import-text');
  const big = 'старий текст '.repeat(4000);
  await page.evaluate((t) => { const ta = document.getElementById('import-text'); ta.value = t; ta.dispatchEvent(new Event('input')); }, big);
  await page.click('.sheet-head .icon-btn'); await page.click('#btn-import'); await page.waitForSelector('#import-text');
  assert.equal((await page.locator('#import-text').inputValue()).length, big.length, 'text kept after closing');
  await page.screenshot({ path: 'shots/y1-import-clear.png' });
  await page.click('#btn-import-clear');
  assert.equal(await page.locator('#import-text').inputValue(), '');
  await page.click('.toast button:has-text("Повернути")');
  assert.equal((await page.locator('#import-text').inputValue()).length, big.length, 'undo restores');
  await page.click('#btn-import-clear');
  await page.click('.sheet-head .icon-btn'); await page.click('#btn-import'); await page.waitForSelector('#import-text');
  assert.equal(await page.locator('#import-text').inputValue(), '', 'cleared text stays cleared after reopening');
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T14 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
