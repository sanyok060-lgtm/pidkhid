const { tap, launch, onboard, dump, BASE } = require('./lib');
const assert = require('assert');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  const t0 = Date.now();
  await page.goto(BASE); await page.waitForSelector('#onb');
  console.log('cold open to first screen, ms:', Date.now() - t0);
  await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  // 30 підходів: вимірюємо час обробки тапу (запис + повний перерендер)
  const times = [];
  for (let i = 0; i < 30; i++) {
    const dt = await page.evaluate(() => new Promise((res) => {
      const b = document.querySelector('.okbtn') || document.querySelector('#dock .btn.primary');
      const t = performance.now(); b.click(); requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t)));
    }));
    times.push(dt); await page.waitForTimeout(650);
  }
  const d = await dump(page);
  const total = d.sessions[0].entries.reduce((a, e) => a + e.sets.length + (e.cardio ? 1 : 0), 0);
  console.log('logged', total, 'tap→2 frames ms: avg', (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1), 'max', Math.max(...times).toFixed(1));
  assert.equal(total, 29); await page.click('.sheet-head .icon-btn');
  await page.screenshot({ path: 'shots/24-all-done.png' });
  // перезапуск із 30 підходами
  const t1 = Date.now(); await page.reload(); await page.waitForSelector('#dock:not(.hidden)'); console.log('reload with 30 sets, ms:', Date.now() - t1);
  // великий системний шрифт (Dynamic Type)
  await page.click('.ex >> nth=1'); await page.waitForTimeout(300);
  await page.addStyleTag({ content: 'html{font-size:20px !important}' }); await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/25-large-type.png' });
  const over = await page.evaluate(() => { const d = document.getElementById('dock'); return { dockH: d.offsetHeight, scrollW: document.documentElement.scrollWidth, dockScrollW: d.scrollWidth, dockW: d.clientWidth }; });
  console.log('large type:', over);
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T6 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
