// Імпорт: випадки, знайдені критиками (цілі на тиждень, вибір блоку, дублі назв, черга, суперсети, подвійний тап)
const { tap, launch, onboard, dump, BASE } = require('./lib');
const { v2, wrap } = require('./v2fixture');
const assert = require('assert');
const fence = (o) => '```json\n' + JSON.stringify(o, null, 1) + '\n```';
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await page.goto(BASE); await onboard(page, 'A');
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  await tab('program');
  const active = async () => (await dump(page)).programs.find((p) => p.active);
  const open = async (text) => {
    if (await page.locator('.sheet').count() && !(await page.locator('#import-text').count())) { await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(150); }
    if (!(await page.locator('#import-text').count())) await page.click('#btn-import');
    await page.waitForSelector('#import-text');
    await page.evaluate((t) => { const ta = document.getElementById('import-text'); ta.value = t; ta.dispatchEvent(new Event('input')); }, text);
    await page.click('#btn-import-check'); await page.waitForTimeout(350);
    return page.locator('.sheet').innerText();
  };
  const expectError = async (text, part, name) => {
    const before = JSON.stringify((await dump(page)).programs);
    const t = await open(text);
    assert.ok(await page.locator('.sheet .errline').count(), name + ': expected an error, got: ' + t.slice(0, 200));
    assert.ok(t.includes(part), name + ': expected «' + part + '» in: ' + t.slice(0, 500));
    assert.equal(JSON.stringify((await dump(page)).programs), before, name + ': nothing changed');
    console.log('  ✗', name, '→', (await page.locator('.sheet .errline >> nth=0').innerText()).slice(0, 170));
  };
  const expectPreview = async (text, name) => { const t = await open(text); assert.ok(await page.locator('#btn-import-apply').count(), name + ': expected preview, got: ' + t.slice(0, 400)); return t; };
  const applyNow = async () => { await page.click('#btn-import-apply'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(300); };

  // 11. збереження без змін не плодить версій
  await page.click('#btn-edit-program'); await page.click('#btn-save-program'); await page.waitForSelector('#btn-edit-program');
  assert.equal((await dump(page)).programs.length, 1, 'saving an untouched draft keeps one version');

  // базова програма з цілями
  await expectPreview(wrap(v2(1)), 'v2'); await applyNow();
  let a = await active(); assert.equal(a.version, 2); assert.deepEqual(a.weeklyTargets, { biceps: [14, 18], triceps: [14, 18] });
  assert.ok(a.days.every((d) => d.estMin > 40), 'estMin is the app’s own estimate');
  // 14. головний екран показує розрахунок застосунку, а не estMin від Claude
  await tab('train'); const home = await page.locator('#scroller').innerText(); assert.ok(/близько (7\d|8\d) хв/.test(home), home.slice(0, 300)); await tab('program');

  // 1. цілі на тиждень: зміна й вилучення видно; без поля — лишаються
  let o = v2(2); o.weeklyTargets = {};
  let t = await expectPreview(fence(o), 'targets removed');
  assert.ok(/цілі на тиждень/i.test(t) && t.includes('14–18 → прибрано'), t.slice(0, 600));
  o = v2(2); o.weeklyTargets = { biceps: [6, 8] };
  t = await expectPreview(fence(o), 'targets changed');
  assert.ok(t.includes('14–18 → 6–8') && t.includes('14–18 → прибрано'), 'changed and removed targets are both listed');
  o = v2(2); delete o.weeklyTargets;
  t = await open(fence(o)); assert.ok(t.includes('Змін немає'), 'no weeklyTargets field → targets inherited: ' + t.slice(0, 200));
  await page.click('.sheet-foot .btn');

  // 2. вибір блоку
  const A = v2(2), B = v2(2); A.name = 'ВАРІАНТ ПЕРШИЙ'; B.name = 'ВАРІАНТ ДРУГИЙ';
  t = await expectPreview(fence(A) + '\n' + fence(B), 'two blocks back to back');
  assert.ok(t.includes('ВАРІАНТ ДРУГИЙ') && t.includes('кілька блоків'), 'the last block wins and the user is told');
  await expectError(fence(A) + '\n\n```json\n' + JSON.stringify(B).slice(0, 900) + '\n```', 'обрізаний', 'last block truncated → error, not the previous program');
  await expectError(fence(A) + '\n\n```json\n' + JSON.stringify(B).replace(/\}$/, ',}') + '\n```', 'синтаксична помилка', 'last block with a trailing comma');
  t = await expectPreview(fence(A) + '\n\nОсь виправлена:\n```\n' + JSON.stringify(B, null, 1) + '\n```', 'answer in a fence without a language');
  assert.ok(t.includes('ВАРІАНТ ДРУГИЙ'));
  t = await expectPreview('Програма для {12" грифа}:\n' + JSON.stringify(B), 'odd braces with a quote before the JSON'); assert.ok(t.includes('ВАРІАНТ ДРУГИЙ'));
  t = await expectPreview('İİİ ```json\n' + JSON.stringify(B) + '\n```', 'İ before the block'); assert.ok(t.includes('ВАРІАНТ ДРУГИЙ'));
  t = await expectPreview('```jsonc\n﻿' + JSON.stringify(B) + '\n```', 'jsonc + BOM'); assert.ok(t.includes('ВАРІАНТ ДРУГИЙ'));

  // 4. нова вправа з назвою, яка вже є в каталозі, не дублюється
  o = v2(2); o.newExercises.push({ id: 'bench_press', name: 'Жим штанги лежачи', equipment: 'barbell', muscles: { chest: 1 } }); o.days[0].slots[1].exerciseId = 'bench_press';
  t = await open(fence(o)); assert.ok(t.includes('Змін немає'), 'the twin maps to the same exercise, so nothing changes: ' + t.slice(0, 300));
  await page.click('.sheet-foot .btn');
  o.days[0].slots[1].sets = 5;
  t = await expectPreview(fence(o), 'name twin'); assert.ok(t.includes('у каталозі це «bench_bb»'), t.slice(0, 700)); await applyNow();
  let d = await dump(page); a = d.programs.find((p) => p.active);
  assert.equal(a.days[0].slots[1].exerciseId, 'bench_bb'); assert.ok(!d.exercises.some((e) => e.id === 'bench_press'), 'no duplicate exercise'); assert.equal(a.days[0].slots[1].startKg, 60, 'start weight inherited');
  o = v2(3); o.newExercises.push({ id: 'aaa_one', name: 'Нова тяга', muscles: { lats: 1 } }, { id: 'aaa_two', name: 'нова тяга', muscles: { lats: 1 } });
  await expectError(fence(o), 'така сама назва в новій вправі', 'two new exercises with one name');

  // 5–6. черга й id днів
  await expectError(fence(Object.assign(v2(3), { rotation: ['A', 'B', 'A', 'C'] })), 'повторюється — кожен день має бути в черзі один раз', 'rotation repeat');
  await expectError(fence(Object.assign(v2(3), { rotation: ['A', 'B', 3, 'C'] })), 'є не рядок', 'rotation non-string');
  t = await expectPreview(fence(Object.assign(v2(3), { rotation: ['A', 'B'] })), 'day outside rotation'); assert.ok(t.includes('День C не входить у чергу'));
  o = v2(3); o.days.forEach((x) => { x.id = { A: 'А', B: 'В', C: 'С' }[x.id]; }); o.rotation = ['А', 'В', 'С'];
  t = await open(fence(o)); assert.ok(!(await page.locator('.sheet .errline').count()), 'cyrillic day ids accepted: ' + t.slice(0, 300));
  o = v2(3); o.days[0].id = 'Перший';
  await expectError(fence(o), 'id дня «Перший» не підходить', 'bad day id shows the value');

  // 9. суперсети
  o = v2(3); o.days[0].slots[7].restSec = 90;
  t = await open(fence(o)); assert.ok(!(await page.locator('.sheet .errline').count()), 'rest inside a superset is fixed, not rejected: ' + t.slice(0, 300));
  o = v2(3); o.days[0].slots[8].restSec = 0;
  await expectError(fence(o), 'остання вправа суперсету S1', 'last superset exercise with rest 0');
  o = v2(3); const mv = o.days[0].slots.splice(8, 1)[0]; o.days[0].slots.splice(2, 0, mv);
  await expectError(fence(o), 'стоять не поруч', 'superset members not adjacent');
  o = v2(3); o.days[0].slots[10].group = 'S1';
  await expectError(fence(o), 'кардіо не може бути в суперсеті', 'cardio in a superset');

  // 12–13. зрозумілі тексти й нові вправи
  o = v2(3); o.days[0].slots[1].sets = '4';
  await expectError(fence(o), 'sets має бути числом, а тут "4" (рядок)', 'sets as a string');
  o = v2(3); delete o.days[0].slots[1].slotId;
  await expectError(fence(o), 'немає slotId', 'missing slotId');
  o = v2(3); o.newExercises.push({ id: 'side_plank', name: 'Бокова планка', muscles: { abs: 1 } }); o.days[2].slots.splice(1, 0, { slotId: 'C9x', exerciseId: 'side_plank', sets: 2, reps: [30, 60], rir: [1, 3], restSec: 60 });
  await expectError(fence(o), '"measure": "sec"', 'timed exercise without measure gets a hint');
  o.newExercises[o.newExercises.length - 1].measure = 'sec';
  t = await expectPreview(fence(o), 'timed exercise'); assert.ok(t.includes('2 × 30–60 с'), 'seconds are marked in the preview'); assert.ok(t.includes('на час'));
  o = v2(3); o.newExercises.push({ id: 'sled_push', name: 'Сани', muscles: { quads: 1 } });
  o.days[0].slots.splice(1, 0, { slotId: 'A9s', exerciseId: 'sled_push', sets: 2, reps: [8, 12], rir: [1, 3], restSec: 60 }); o.days[1].slots.push({ slotId: 'B9s', exerciseId: 'sled_push', role: 'cardio' });
  await expectError(fence(o), 'і як силову, і як кардіо', 'new exercise used both ways');
  o = v2(3); o.days[0].slots[10].cardio = { min: '20', km: -5, inclinePct: 1e999 };
  await expectError(fence(o), 'cardio має бути об’єктом', 'garbage cardio');
  o = v2(3); o.name = 'Прог\u0000рама\n\n# Заголовок ‮кінець'; o.rationale = 'один рядок замість списку';
  t = await expectPreview(fence(o), 'control chars'); await applyNow();
  a = await active(); assert.equal(a.name, 'Програма # Заголовок кінець'); assert.deepEqual(a.rationale, ['один рядок замість списку']);

  // 7–8. ціль кардіо успадковується з того самого дня
  o = v2(a.version); o.name = 'кардіо різне'; o.days[0].slots[10].cardio = { min: 30, km: 3, inclinePct: 5 }; o.days[1].slots[o.days[1].slots.length - 1].cardio = { min: 10, km: 1, inclinePct: 2 };
  await expectPreview(fence(o), 'cardio per day'); await applyNow();
  a = await active(); const cardioOf = (p) => p.days.map((x) => x.slots.find((s) => s.role === 'cardio').cardio.min);
  assert.deepEqual(cardioOf(a), [30, 10, 15]);
  o = v2(a.version); o.name = 'кардіо різне'; o.days[0].slots[1].sets = 3;
  t = await expectPreview(fence(o), 'cardio inherited'); assert.ok(!t.includes('Доріжка з нахилом'), 'cardio slots unchanged: ' + t.slice(0, 300));
  // 3. подвійний тап по «Застосувати» — одна версія
  const before = (await dump(page)).programs.length;
  await page.evaluate(() => { const b = document.getElementById('btn-import-apply'); b.click(); b.click(); });
  await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(500);
  d = await dump(page);
  assert.equal(d.programs.length, before + 1, 'double tap creates one version'); assert.equal(d.programs.filter((p) => p.active).length, 1);
  assert.equal(new Set(d.programs.map((p) => p.version)).size, d.programs.length, 'version numbers are unique');
  assert.deepEqual(cardioOf(d.programs.find((p) => p.active)), [30, 10, 15], 'cardio goals stay per day');
  assert.ok(d.snapshots.filter((x) => x.reason === 'перед імпортом програми').length <= 2, 'at most two import snapshots are kept');

  // 10. прибраний слот, вправа якого лишилась в інших днях, — «прибрано», а не «перенесено»
  a = await active(); o = v2(a.version); o.name = a.name; o.days[1].slots = o.days[1].slots.filter((s) => s.role !== 'cardio');
  t = await expectPreview(fence(o), 'cardio removed from one day');
  const blockB = t.slice(t.search(/ДЕНЬ B/i), t.search(/ДЕНЬ C/i));
  assert.ok(/Доріжка з нахилом\s*\n?\s*прибрано/i.test(blockB), 'removed, not moved: ' + blockB.slice(-200));
  await page.click('.sheet-foot .btn >> nth=0');

  // дві активні версії в базі (наслідок старого збою) лікуються під час запуску
  await page.evaluate(() => new Promise((res) => { const rq = indexedDB.open('pidkhid'); rq.onsuccess = () => { const db = rq.result, tx = db.transaction(['programs'], 'readwrite'), st = tx.objectStore('programs'); st.getAll().onsuccess = (ev) => { const first = ev.target.result.find((p) => p.version === 1); first.active = true; st.put(first); }; tx.oncomplete = () => { db.close(); res(); }; }; }));
  await page.reload(); await page.waitForSelector('#btn-start'); await page.waitForTimeout(400);
  d = await dump(page); assert.equal(d.programs.filter((p) => p.active).length, 1); assert.equal(d.programs.find((p) => p.active).version, Math.max(...d.programs.map((p) => p.version)), 'the newest active version wins');

  assert.equal(dialogs, 0); assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T10 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
