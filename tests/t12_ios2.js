// Повторна iOS-перевірка: таймер і коло суперсету, перезапуск посеред кола, пропуск у колі, номери версій після видалення, клавіатура в шторці
const { tap, launch, onboard, dump, BASE } = require('./lib');
const { v2, wrap } = require('./v2fixture');
const assert = require('assert');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  await page.goto(BASE); await onboard(page, 'A');
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  await tab('program'); await page.click('#btn-import'); await page.waitForSelector('#import-text');
  await page.evaluate((t) => { document.getElementById('import-text').value = t; }, wrap(v2(1)));
  await page.click('#btn-import-check'); await page.click('#btn-import-apply'); await page.waitForSelector('.sheet', { state: 'detached' });
  // день C: суперсет литки (4 підходи) + прес (3) — різна кількість підходів
  const p = (await dump(page)).programs.find((x) => x.active);
  const dayC = p.days.find((d) => d.id === 'C'), lastG = dayC.slots.filter((s) => s.group).pop().group, grp = dayC.slots.filter((s) => s.group === lastG);
  console.log('day C superset:', grp.map((s) => s.exerciseId + ' ' + s.sets + '×, rest ' + s.restSec).join(' + '));
  assert.equal(grp.length, 2);
  await tab('train'); await page.click('#day-pick .chip:has-text("C")'); await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  const nameA = (await dump(page)).exercises.find((e) => e.id === grp[0].exerciseId).name, nameB = (await dump(page)).exercises.find((e) => e.id === grp[1].exerciseId).name;
  const active = () => page.locator('.ex.active .ex-name').innerText();
  await page.click(`.ex:has(.ex-name:text-is("${nameA}"))`); await page.waitForTimeout(200);
  await tap(page, '.okbtn'); assert.equal(await active(), nameB); assert.equal(await page.locator('#timer-box .timer.idle').count(), 0);
  await tap(page, '.okbtn'); assert.equal(await active(), nameA); assert.equal(await page.locator('.timer:not(.idle)').count(), 1, 'rest after the round');
  // нове коло раніше, ніж закінчився відпочинок: старий таймер зупиняється
  await tap(page, '.okbtn'); assert.equal(await page.locator('.timer:not(.idle)').count(), 0, 'old timer stopped when a new round starts');
  // перезапуск посеред кола: активна наступна вправа кола
  await page.reload(); await page.waitForSelector('.ex.active'); await page.waitForTimeout(400);
  assert.equal(await active(), nameB, 'resume continues the round');
  // пропуск вправи кола → інша вправа кола, а не наступна вправа дня
  await page.click('.ex.active [aria-label="Дії з вправою"]');
  await page.waitForSelector('.sheet'); await page.click('.sheet button:has-text("Пропустити вправу сьогодні")'); await page.waitForTimeout(400);
  assert.equal(await active(), nameA, 'skip inside the round stays in the round');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  // номер видаленої версії більше не видається
  await tab('program'); await page.click('#btn-edit-program');
  await page.click('.editrow >> nth=1 >> .tx'); await page.click('.sheet .stp >> nth=0 >> button >> nth=0'); await page.click('#btn-slot-done');
  await page.click('#btn-save-bar'); await page.waitForSelector('#btn-edit-program');
  let d = await dump(page); assert.equal(d.programs.find((x) => x.active).version, 3);
  await page.click('#btn-versions'); await page.click('.sheet .li:has-text("Версія 1")'); await page.click('#btn-activate'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(7300);
  await page.click('#btn-versions'); await page.click('.sheet .li:has-text("Версія 3")'); await page.click('#btn-delete-version'); await page.waitForTimeout(7300);
  if (await page.locator('.sheet').count()) await page.click('.sheet-foot .btn');
  await page.click('#btn-edit-program'); await page.click('.editrow >> nth=1 >> .tx'); await page.click('.sheet .stp >> nth=0 >> button >> nth=0'); await page.click('#btn-slot-done');
  await page.click('#btn-save-bar'); await page.waitForSelector('#btn-edit-program');
  d = await dump(page); assert.deepEqual(d.programs.map((x) => x.version).sort(), [1, 2, 4], 'deleted number 3 is not reused');
  // клавіатура: поле в шторці не під смугою «Готово»
  await page.click('#btn-edit-program'); await page.click('.editrow >> nth=1 >> .tx'); await page.waitForSelector('#btn-slot-done');
  await page.click('#btn-slot-more'); await page.waitForTimeout(200);
  await page.evaluate(() => { document.documentElement.style.setProperty('--kb', '336px'); document.body.classList.add('kb-open'); });
  const inp = page.locator('.sheet .stp >> nth=-1 >> input');
  await inp.focus(); await page.waitForTimeout(450);
  const g = await page.evaluate(() => { const i = document.activeElement.getBoundingClientRect(), f = document.querySelector('.sheet-foot').getBoundingClientRect(); return { field: [Math.round(i.top), Math.round(i.bottom)], foot: Math.round(f.top) }; });
  console.log('keyboard:', JSON.stringify(g));
  assert.ok(g.field[1] <= g.foot, 'focused field is above the Done bar');
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T12 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
