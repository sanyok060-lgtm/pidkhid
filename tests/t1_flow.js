const { tap, launch, onboard, dump, BASE } = require('./lib');
const assert = require('assert');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  await page.goto(BASE);
  await page.waitForSelector('#onb');
  await page.screenshot({ path: 'shots/01-onboarding.png' });
  await onboard(page, 'A');
  await page.screenshot({ path: 'shots/02-home.png' });
  let d = await dump(page);
  assert.equal(d.meta.onboarded, true); assert.equal(d.meta.queueStart, 'A'); assert.equal(d.meta.schemaVersion, 1);
  assert.equal(d.programs.length, 1); assert.ok(d.exercises.length >= 39);
  console.log('exercises', d.exercises.length, 'days', d.programs[0].days.map((x) => x.id + ':' + x.slots.length).join(' '));
  // Safari-банер має бути (не standalone)
  assert.ok(await page.locator('text=Відкрито в Safari').count());
  // старт
  await page.click('#btn-start');
  await page.waitForSelector('#dock:not(.hidden)');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'shots/03-workout-start.png' });
  // розминкові підтягування: 2 підходи тапом на RIR 4+
  await tap(page, '.rir:has-text("4+")'); await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/04-after-first-set.png' });
  await page.click('.rir:has-text("4+")'); await page.waitForTimeout(400);
  // тепер активний жим: 4×
  const name = await page.locator('.ex.active .ex-name').innerText();
  console.log('active after warmup:', name);
  assert.ok(name.includes('Жим штанги лежачи'));
  await page.screenshot({ path: 'shots/05-bench.png' });
  // розминкова драбинка: тап на перший чип
  const ladder = await page.locator('.ladder .chip').allInnerTexts();
  console.log('ladder', ladder);
  await tap(page, '.ladder .chip >> nth=0'); await page.waitForTimeout(150);
  // запис: RIR 2 → 60×10
  await tap(page, '.rir >> text="2"'); await page.waitForTimeout(150);
  // + вага, − повтор, ✓ без RIR
  await page.click('.steppers .stp >> nth=0 >> button >> nth=1');
  await page.click('.steppers .stp >> nth=1 >> button >> nth=0');
  await tap(page, '.okbtn'); await page.waitForTimeout(150);
  // введення з клавіатури з комою
  const kg = page.locator('.steppers .stp >> nth=0 >> input');
  await kg.fill('62,5'); 
  await tap(page, '.rir >> text="1"'); await page.waitForTimeout(200);
  await page.screenshot({ path: 'shots/06-bench-3sets.png' });
  d = await dump(page);
  const s = d.sessions[0];
  const bench = s.entries[1];
  console.log('bench sets', JSON.stringify(bench.sets.map((x) => [x.kg, x.reps, x.rir, x.kind])));
  assert.deepEqual(bench.sets.map((x) => [x.kg, x.reps, x.rir, x.kind]), [[30, 8, null, 'warmup'], [60, 8, 2, 'work'], [62.5, 7, null, 'work'], [62.5, 7, 1, 'work']]);
  assert.equal(s.entries[0].sets.length, 2); assert.equal(s.entries[0].sets[0].kind, 'warmup');
  // таймер
  const tm = await page.locator('.timer .t span').innerText();
  console.log('timer', tm, await page.evaluate(() => localStorage.getItem('pidkhid-timer')));
  assert.ok(/^2:\d\d$/.test(tm));
  await page.click('.timer .btn >> text="+30 с"');
  console.log('timer +30', await page.locator('.timer .t span').innerText());
  // перезапуск посеред тренування
  await page.reload();
  await page.waitForSelector('#dock:not(.hidden)');
  await page.waitForTimeout(500);
  const name2 = await page.locator('.ex.active .ex-name').innerText();
  const cnt2 = await page.locator('.ex.active .ex-count').innerText();
  console.log('after reload:', name2, cnt2, 'timer', await page.locator('.timer .t span').innerText());
  assert.ok(name2.includes('Жим штанги лежачи')); assert.equal(cnt2, '3/4');
  await page.screenshot({ path: 'shots/07-after-reload.png' });
  // скасування запису
  await tap(page, '.rir >> text="3"');
  await page.click('.notice button');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.ex.active .ex-count').innerText(), '3/4');
  d = await dump(page); assert.equal(d.sessions[0].entries[1].sets.length, 4);
  // редагування підходу
  await page.click('.ex.active .setrow >> nth=1');
  await page.waitForSelector('.sheet');
  await page.screenshot({ path: 'shots/08-set-editor.png' });
  await page.click('.sheet .stp >> nth=1 >> button >> nth=1'); // +1 повтор
  await page.click('.sheet .btn.primary');
  d = await dump(page); assert.equal(d.sessions[0].entries[1].sets[1].reps, 9);
  assert.equal(await page.locator('text=null').count(), 0, 'no literal null on screen');
  // завершення
  await page.click('#hdr .btn');
  await page.waitForSelector('.sheet');
  await page.screenshot({ path: 'shots/09-finish.png' });
  await page.fill('.sheet textarea', 'Тест <script>alert(1)</script>');
  await page.click('#btn-finish');
  await page.waitForSelector('#tabbar:not(.hidden)');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/10-home-after.png' });
  d = await dump(page);
  assert.ok(d.sessions[0].finishedAt); assert.equal(d.sessions[0].note, 'Тест <script>alert(1)</script>');
  // черга: наступний — B
  const title = await page.locator('.big-title').innerText();
  console.log('next:', title); assert.equal(title, 'День B');
  // історія
  await page.click('#tabbar button[data-tab="progress"]');
  await page.click('#history-card .li >> nth=0'); await page.waitForSelector('.sheet');
  await page.screenshot({ path: 'shots/11-session-detail.png' });
  const txt = await page.locator('.sheet').innerText();
  assert.ok(txt.includes('<script>alert(1)</script>'));
  await page.click('.sheet-head .icon-btn');
  await page.click('#tabbar button[data-tab="program"]'); await page.screenshot({ path: 'shots/12-program.png', fullPage: false });
  await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/13-settings.png' });
  console.log('errors:', errors);
  assert.equal(errors.length, 0);
  await browser.close();
  console.log('T1 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
