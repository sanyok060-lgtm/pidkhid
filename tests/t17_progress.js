// Етап 3: вкладка «Прогрес» — e1RM з поправкою на RIR (звірка з ручним розрахунком), підходи на м'яз, застій, календар
const assert = require('assert');
const { launch, onboard, dump, putSessions, BASE } = require('./lib');
const DAY = 86400000;
const ld = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
(async () => {
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  const pv = (await dump(page)).programs[0];
  const now = Date.now();
  const set = (kg, reps, rir, kind) => ({ kg, reps, rir, kind: kind || 'work', ts: 0 });
  const entry = (slotId, exerciseId, sets, t) => ({ slotId, exerciseId, role: 'main', extra: false, group: null, target: { sets: 4, reps: [8, 10], rir: [1, 3], restSec: 90 }, sets, cardio: null, skipped: false });
  let n = 0;
  const sess = (t, dayId, entries) => { const id = 'test-' + (++n) + '-0000-0000'; entries.forEach((e) => e.sets.forEach((x, i) => { x.ts = t + (i + 1) * 120000; })); return { id, date: ld(t), startedAt: t, finishedAt: t + 3600000, tzOffsetMin: 60, programVersionId: pv.versionId, programVersion: 1, dayId, dayName: 'Тест', readiness: { sleep: null, energy: null, pain: '' }, entries, note: '' }; };
  const S = [];
  // жим лежачи: e1RM = вага × (1 + (повтори + RIR) / 30), лише підходи ≤ 12 повторів, RIR без позначки = 0
  const bench = [[35, [set(60, 10, 2), set(60, 10, 2), set(60, 9, 1), set(60, 8, null)]],   // 60×(1+12/30) = 84
    [28, [set(60, 10, 3), set(60, 10, 2), set(60, 10, 2), set(60, 9, 2)]],                      // 60×(1+13/30) = 86
    [21, [set(62.5, 8, 2), set(62.5, 8, 2), set(62.5, 8, 1), set(62.5, 7, 1)]],                 // 62,5×(1+10/30) = 83,3
    [14, [set(62.5, 9, 2), set(62.5, 9, 2), set(62.5, 8, 2), set(62.5, 8, 1)]],                 // 62,5×(1+11/30) = 85,4
    [7, [set(62.5, 10, 2), set(62.5, 10, 2), set(62.5, 9, 2), set(62.5, 9, 1)]]];               // 62,5×(1+12/30) = 87,5
  bench.forEach(([ago, sets], i) => S.push(sess(now - ago * DAY, 'A', [entry('A1', 'bench_bb', sets),
    entry('A4', 'db_shoulder_press', [set(18, 10, 2), set(18, 10, 2), set(18, 9, 2), set(18, 9, 2)]),   // застій: 4 однакові заняття
    entry('A5', 'lateral_raise', [set(7, 15, 1), set(7, 14, 1), set(7, 13, 1)])])));               // понад 12 повторів — без e1RM
  // цей тиждень: жим 4 робочі + 1 розминковий, розгинання 3 підходи
  S.push(sess(now - 60000 - 3600000, 'A', [entry('A1', 'bench_bb', [set(40, 8, null, 'warmup'), set(65, 9, 2), set(65, 9, 2), set(65, 8, 1), set(65, 8, 1)]), // 65×(1+11/30) = 88,8
    entry('A7', 'pushdown_bar', [set(25, 12, 1), set(25, 12, 1), set(25, 11, 1)])]));
  // підтягування з вагою: вага тіла 80 на дату → (80 + 10) × (1 + 10/30) = 120
  const tp = now - 10 * DAY;
  S.push(sess(tp, 'B', [entry('B1', 'pullup_weighted', [set(10, 8, 2), set(10, 7, 2)])]));
  await putSessions(page, S);
  await page.evaluate((recs) => new Promise((res) => { const rq = indexedDB.open('pidkhid'); rq.onsuccess = () => { const t = rq.result.transaction('body', 'readwrite'); recs.forEach((r) => t.objectStore('body').put(r)); t.oncomplete = () => { rq.result.close(); res(); }; }; }),
    [ld(tp - DAY), ld(tp), ld(tp + DAY)].map((date) => ({ date, weightKg: 80, waistCm: null, chestCm: null, shouldersCm: null, bicepsLCm: null, bicepsRCm: null, forearmCm: null, thighCm: null, calfCm: null })));
  await page.reload(); await page.waitForSelector('#tabbar button');
  await page.click('#tabbar button[data-tab="progress"]'); await page.waitForSelector('#strength-card');

  const row = (name) => page.locator('#strength-card .li', { hasText: name }).first().innerText();
  const b = await row('Жим штанги лежачи');
  assert.ok(b.includes('e1RM ≈ 89 кг'), 'bench e1RM 65×(1+(9+2)/30) = 88,8 → 89: ' + b);
  // індекс сили без RIR, ~4 тижні: від заняття 28 днів тому 60×(1+10/30) = 80 до сьогоднішнього 65×(1+9/30) = 84,5 → +6 %
  assert.ok(b.includes('+6%'), 'bench change: ' + b);
  assert.ok((await row('Бокові підйоми')).includes('найкращий: 7 × 15'), 'reps + RIR > 12: no kg e1RM');
  await page.click('#strength-card .li:has-text("Жим штанги лежачи")'); await page.waitForSelector('.sheet svg.chart');
  const det = await page.locator('.sheet').innerText();
  assert.ok(det.includes('65 кг × 9 · RIR 2') && det.includes('e1RM 89'), det.slice(0, 300));
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  await page.click('#strength-card .li:has-text("Підтягування з додатковою")'); await page.waitForSelector('.sheet .kpis');
  assert.ok((await page.locator('.sheet .kpis').innerText()).includes('120'), 'bodyweight + extra');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);

  // застій
  const st = await page.locator('#stall-card').innerText();
  assert.ok(st.includes('Жим гантелей сидячи') && st.includes('можливий') && st.includes('18×38 → 18×38'), st);
  assert.ok(!st.includes('Жим штанги лежачи'), 'bench grows — no stall');
  // підходи на м'яз цього тижня (картка відкривається на минулому, повному тижні): груди 4 (розминковий не рахується), трицепс 4×0,5 + 3 = 5, передня дельта 2
  await page.click('#volume-card [aria-label="Наступний тиждень"]'); await page.waitForTimeout(300);
  const vol = await page.locator('#volume-card').innerText();
  const val = (m) => { const r = vol.split('\n').find((l) => l.startsWith(m)); const next = vol.split('\n')[vol.split('\n').indexOf(r) + 1]; return (r + ' ' + next); };
  assert.ok(/Груди\s+4 /.test(val('Груди')), val('Груди'));
  assert.ok(/Трицепс\s+5 /.test(val('Трицепс')), val('Трицепс'));
  assert.ok(/Передня дельта\s+2 /.test(val('Передня дельта')), val('Передня дельта'));
  assert.ok((await page.locator('#arms-card').innerText()).includes('Трицепс'));
  await page.click('#volume-card [aria-label="Попередній тиждень"]'); await page.waitForTimeout(300);
  assert.ok((await page.locator('#volume-card').innerText()).includes('Минулий'));
  // календар: день тренування відкриває його
  await page.locator('#cal-card .cal-d.on').first().click(); await page.waitForSelector('.sheet');
  assert.ok((await page.locator('.sheet-head b').innerText()).startsWith('День'));
  await page.click('.sheet-head .icon-btn');
  assert.deepEqual(errors, []);
  console.log('T17 OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
