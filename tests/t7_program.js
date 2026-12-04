const { tap, launch, onboard, dump, putSessions, BASE } = require('./lib');
const { v2, wrap } = require('./v2fixture');
const assert = require('assert');
const DAY = 86400000;
(async () => {
  const { browser, ctx, page, errors } = await launch({ sw: false });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await page.goto(BASE); await onboard(page, 'A');
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  const row = (name) => `.editrow:has(.tx b:text-is("${name}"))`;
  const active = async () => (await dump(page)).programs.find((p) => p.active);

  // ---------- A. редактор ----------
  await tab('program');
  await page.screenshot({ path: 'shots/p1-program.png' });
  await page.click('#btn-edit-program');
  await page.click(row('Жим штанги лежачи') + ' .tx'); await page.waitForSelector('.sheet');
  await page.screenshot({ path: 'shots/p2-slot-editor.png' });
  await page.click('.sheet .stp >> nth=0 >> button >> nth=1'); // підходи 4 → 5
  await page.click('#btn-slot-done');
  await page.click(row('Жим гантелей на похилій лаві') + ' button[aria-label="Підняти вище"]');
  await page.click('.card:has(.eyebrow:has-text("День A")) .btn:has-text("Додати вправу")'); await page.waitForSelector('.sheet input');
  await page.fill('.sheet input', 'молотки'); await page.click('.sheet .li >> nth=0'); await page.waitForSelector('.sheet h2');
  assert.ok((await page.locator('.sheet h2').innerText()).includes('Молотки'));
  await page.click('#btn-slot-done');
  await page.click(row('Підйоми гантелей перед собою') + ' .tx'); await page.click('.sheet .btn.danger');
  assert.equal(await page.locator(row('Підйоми гантелей перед собою')).count(), 0);
  await page.click('.toast button'); assert.equal(await page.locator(row('Підйоми гантелей перед собою')).count(), 1, 'undo restores the slot');
  await page.click(row('Підйоми гантелей перед собою') + ' .tx'); await page.click('.sheet .btn.danger');
  await page.waitForTimeout(7300);
  assert.equal(await page.locator('.editbar span').innerText(), 'Чернетка · змін: 4'); // підходи, порядок, нова вправа, прибрана вправа
  assert.equal(await page.locator('.editrow .pill:text-is("нова")').count(), 1); assert.equal(await page.locator('.editrow .pill:text-is("змінено")').count(), 1);
  await page.screenshot({ path: 'shots/p3-editor.png' });
  // чернетка переживає перезапуск
  await page.reload(); await page.waitForSelector('#btn-start'); await page.waitForTimeout(300);
  await tab('program'); await page.waitForSelector('#btn-save-program');
  assert.ok((await page.locator(row('Жим штанги лежачи') + ' small').innerText()).startsWith('5 × 8–10'));
  assert.equal((await dump(page)).programs.length, 1, 'nothing saved yet');
  await page.click('#btn-save-program'); await page.waitForSelector('#btn-edit-program');
  let d = await dump(page); let a = d.programs.find((p) => p.active);
  assert.equal(d.programs.length, 2); assert.equal(a.version, 2); assert.equal(a.source, 'manual'); assert.equal(a.basedOnVersion, 1);
  const dayA = a.days[0].slots.map((s) => s.exerciseId);
  console.log('v2 (manual) day A:', dayA.join(', '));
  assert.deepEqual(dayA.slice(0, 3), ['pullup_bw', 'incline_db_press', 'bench_bb']); assert.ok(dayA.includes('hammer_db')); assert.ok(!dayA.includes('front_raise'));
  assert.ok(dayA.indexOf('hammer_db') < dayA.indexOf('crunch'), 'new exercise goes before abs/cardio');
  assert.equal(a.days[0].slots.find((s) => s.exerciseId === 'bench_bb').sets, 5);
  assert.equal(d.programs.find((p) => p.version === 1).active, false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pidkhid-program-draft')), null);
  // тренування йде вже за новою версією
  await tab('train'); await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await page.click('.ex:has(.ex-name:text-is("Жим штанги лежачи"))');
  assert.ok((await page.locator('.ex.active .ex-target').innerText()).includes('5 × 8–10'));
  // під час тренування програму не міняємо
  await page.click('#hdr .icon-btn'); await tab('program'); await page.click('#btn-edit-program'); await page.waitForSelector('#btn-save-program');
  await tab('train'); assert.ok(await page.locator('#btn-to-draft').count(), 'home shows the draft notice');
  await tab('program'); await page.click('#btn-cancel-edit'); await page.waitForSelector('#btn-edit-program');
  await tab('train'); await page.click('.btn:has-text("Продовжити")'); await tap(page, '.okbtn'); await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  d = await dump(page); assert.equal(d.sessions[0].programVersionId, a.versionId);
  // версії: повернення до першої і назад
  await tab('program'); await page.click('#btn-versions'); await page.waitForSelector('.sheet .li');
  await page.screenshot({ path: 'shots/p4-versions.png' });
  await page.click('.sheet .li:has-text("Версія 1")'); await page.click('#btn-activate'); await page.waitForSelector('.sheet', { state: 'detached' });
  assert.equal((await active()).version, 1);
  await page.click('.toast button'); await page.waitForTimeout(300); assert.equal((await active()).version, 2, 'undo returns to v2');
  // суперсет: «разом із наступною» — усередині без відпочинку, після останньої звичайний
  await page.click('#btn-edit-program'); await page.click(row('Розгинання рук на блоці') + ' .tx'); await page.waitForSelector('.sheet');
  assert.ok((await page.locator('.sheet').innerText()).includes('Разом із наступною: ««Молотки» з гантелями»'));
  await page.click('.sheet .chip:text-is("Так") >> nth=1'); await page.waitForTimeout(200);
  assert.ok((await page.locator('.sheet').innerText()).includes('Без відпочинку — відпочиваєш після останньої вправи суперсету'));
  await page.screenshot({ path: 'shots/p5-slot-superset.png' });
  await page.click('#btn-slot-done');
  assert.ok((await page.locator(row('Розгинання рук на блоці') + ' small').innerText()).includes('без відпочинку · суперсет 1'));
  // стрілка вниз на вправі над суперсетом переносить її через увесь суперсет
  await page.click(row('Бокові підйоми гантелей') + ' button[aria-label="Опустити нижче"]');
  let order = await page.locator('.card:has(.eyebrow:has-text("День A")) .editrow .tx b').allInnerTexts();
  assert.ok(order.findIndex((t) => t.startsWith('Бокові')) > order.findIndex((t) => t.startsWith('«Молотки»')), 'jumped over the whole superset: ' + order.join(' | '));
  await page.click(row('Бокові підйоми гантелей') + ' button[aria-label="Підняти вище"]');
  order = await page.locator('.card:has(.eyebrow:has-text("День A")) .editrow .tx b').allInnerTexts();
  assert.ok(order.findIndex((t) => t.startsWith('Бокові')) < order.findIndex((t) => t.startsWith('Розгинання рук')), 'and back');
  // «Інша вправа» скидає стартову вагу й заміни попередньої
  await page.click(row('Розведення гантелей лежачи') + ' .tx'); await page.click('.sheet .btn.small:text-is("Інша вправа")'); await page.fill('.sheet input', 'жим ногами'); await page.click('.sheet .li >> nth=0'); await page.waitForSelector('.sheet h2:has-text("Жим ногами")');
  await page.click('#btn-slot-done');
  const dayA_ = '.card:has(.eyebrow:has-text("День A")) ';
  const legLine = await page.locator(dayA_ + '.editrow:has(.tx b:has-text("Жим ногами")) small').innerText();
  assert.ok(!legLine.includes('старт') && !legLine.includes('замін'), 'start weight and alternatives reset: ' + legLine);
  await page.click(dayA_ + '.editrow:has(.tx b:has-text("Жим ногами")) .tx'); await page.click('#btn-slot-remove'); await page.waitForTimeout(300);
  await page.click('#btn-save-bar'); await page.waitForSelector('#btn-edit-program');
  a = await active(); assert.equal(a.version, 3);
  const push = a.days[0].slots.find((s) => s.exerciseId === 'pushdown_bar'), ham = a.days[0].slots.find((s) => s.exerciseId === 'hammer_db');
  assert.equal(push.group, 'S1'); assert.equal(push.restSec, 0); assert.equal(ham.group, 'S1'); assert.equal(ham.restSec, 90); assert.ok(!a.days[0].slots.some((x) => x.exerciseId === 'leg_press' || x.exerciseId === 'db_fly'));
  assert.equal((await dump(page)).programs.length, 3);

  // ---------- B. мої цілі ----------
  await page.fill('#goals', 'Набрати 2–4 кг, пріоритет — руки <b>'); await page.locator('#goals').blur(); await page.waitForTimeout(300);
  await page.reload(); await page.waitForSelector('#btn-start'); await tab('program');
  assert.equal(await page.locator('#goals').inputValue(), 'Набрати 2–4 кг, пріоритет — руки <b>');
  assert.equal((await dump(page)).meta.profile.goalsText, 'Набрати 2–4 кг, пріоритет — руки <b>');

  // ---------- C. імпорт від Claude ----------
  const snaps0 = (await dump(page)).snapshots.length;
  const tryImport = async (text, expect, name) => {
    const before = JSON.stringify((await dump(page)).programs);
    await page.click('#btn-import'); await page.waitForSelector('#import-text');
    await page.evaluate((t) => { document.getElementById('import-text').value = t; }, text);
    await page.click('#btn-import-check'); await page.waitForSelector('.sheet .errline');
    const msg = await page.locator('.sheet').innerText();
    console.log('  ✗', name, '→', (await page.locator('.sheet .errline >> nth=0').innerText()).slice(0, 150));
    assert.ok(msg.includes(expect), name + ': expected «' + expect + '» in: ' + msg.slice(0, 300));
    assert.equal(JSON.stringify((await dump(page)).programs), before, name + ': nothing changed');
    await page.click('#btn-errors-ok'); await page.waitForSelector('#import-text'); // повертає до тексту
    assert.equal((await page.locator('#import-text').inputValue()).length, text.length);
    await page.click('.sheet-head .icon-btn');
  };
  const mut = (fn) => { const o = v2(3); fn(o); return wrap(o); };
  await tryImport('привіт, програми тут немає', 'немає програми', 'без JSON');
  await tryImport(mut((o) => { o.schema = 'pidkhid.program.v2'; }), 'schema має бути', 'інша схема');
  await tryImport(mut((o) => { o.days[0].slots[1].exerciseId = 'bench_press_xyz'; }), 'немає ні в каталозі, ні в newExercises', 'невідома вправа');
  await tryImport(mut((o) => { o.days[0].slots[1].reps = [12, 8]; }), 'мінімум більший за максимум', 'reps [12, 8]');
  await tryImport(mut((o) => { o.days[1].slots[1].slotId = 'A1'; }), 'повторюється', 'дубль slotId');
  await tryImport(wrap(v2(3)).slice(0, 2400), 'JSON обрізаний', 'обрізаний JSON');
  await tryImport(mut((o) => { delete o.days[0].slots[7].group; }), 'відпочинок 0 с можливий лише всередині суперсету', '0 с поза суперсетом');
  await tryImport(mut((o) => { delete o.days[0].slots[8].group; }), 'у суперсеті S1 лише одна вправа', 'суперсет з однієї вправи');
  await tryImport(mut((o) => { o.newExercises[0].muscles.neck = 1; }), 'немає в переліку', 'невідомий м’яз');
  await tryImport(mut((o) => { o.days[0].slots[2].role = 'finisher'; }), 'role «finisher» немає в переліку', 'невідома роль');
  await tryImport(mut((o) => { o.rotation = ['A', 'B', 'D']; }), 'якого немає серед днів', 'день із черги не існує');
  await tryImport(mut((o) => { o.newExercises.push({ id: 'bench_bb', name: 'Зовсім інша вправа', equipment: 'cable', muscles: { biceps: 1 } }); }), 'уже є в каталозі — це «Жим штанги лежачи»', 'зайнятий id');
  await tryImport(mut((o) => { o.days[0].slots[1].sets = 9; o.days[0].slots[2].rir = [0, 6]; o.days[0].slots[3].restSec = 400; }), 'підходів має бути від 1 до 8', 'діапазони');
  await tryImport(mut((o) => { o.rationale = Array.from({ length: 30 }, () => 'x'.repeat(9000)); }), '200 КБ', 'понад 200 КБ');
  await tryImport(mut((o) => { o.weeklyTargets.neck = [1, 2]; }), 'weeklyTargets: м’яза «neck»', 'невідомий м’яз у цілях');
  await tryImport('```json\n[1, 2, 3]\n```', 'немає програми', 'не об’єкт');
  // те, що має пройти: типографські лапки, текст без ```json, <script> у назві, __proto__, зайві поля
  const ok = v2(3);
  ok.newExercises[0].name = 'Гравітрон <script>alert(1)</script>';
  ok.hack = 'x'; ok.days[0].slots[1].evil = { a: 1 };
  let text = 'Програма нижче {готово}\n' + JSON.stringify(ok).replace('"schema":', '"__proto__":{"polluted":1},"schema":').replace('"name":"v2 — пріоритет рук"', '\u201cname\u201d:\u201cv2 — пріоритет рук\u201d') + '\nУспіхів!';
  await page.click('#btn-import'); await page.waitForSelector('#import-text');
  await page.evaluate((t) => { document.getElementById('import-text').value = t; }, text);
  await page.click('#btn-import-check'); await page.waitForSelector('#btn-import-apply'); await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/p6-import-preview.png' });
  await page.screenshot({ path: 'shots/p6b-import-preview-full.png', fullPage: false });
  const prev = await page.locator('.sheet').innerText();
  assert.ok(prev.includes('Гравітрон <script>alert(1)</script>'), 'script shown as text');
  assert.ok(prev.includes('Розгинання з-за голови на блоці')); assert.ok(prev.includes('додано')); assert.ok(prev.includes('прибрано')); assert.ok(/Вправи: додано \d+, прибрано \d+, змінено \d+/.test(prev), prev.slice(0, 400)); assert.ok(/пояснення claude/i.test(prev));
  assert.ok(prev.includes('Біцепс')); assert.ok(prev.includes('ціль 14–18'));
  console.log('  preview excerpt:', prev.split('\n').filter((l) => /Біцепс|Трицепс|⚠/.test(l)).join(' | '));
  assert.equal(JSON.stringify((await dump(page)).programs.map((p) => p.version).sort()), '[1,2,3]', 'preview changes nothing');
  await page.click('#btn-import-apply'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(300);
  d = await dump(page); a = d.programs.find((p) => p.active);
  assert.equal(a.version, 4); assert.equal(a.source, 'claude'); assert.equal(a.name, 'v2 — пріоритет рук'); assert.equal(a.rationale.length, 2); assert.deepEqual(a.weeklyTargets, { biceps: [14, 18], triceps: [14, 18] });
  assert.equal(d.snapshots.length, snaps0 + 1, 'auto-snapshot before import');
  assert.equal(d.exercises.find((e) => e.id === 'assisted_dip').name, 'Гравітрон <script>alert(1)</script>');
  assert.ok(!('hack' in a)); assert.ok(!('evil' in a.days[0].slots[1])); assert.equal(await page.evaluate(() => ({}).polluted), undefined);
  assert.equal(d.programs.filter((p) => p.active).length, 1);
  await page.screenshot({ path: 'shots/p7-program-v2.png' });
  // тренування за імпортованою програмою: суперсет без відпочинку всередині
  await tab('train'); await page.click('#day-pick .chip >> nth=0'); await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await page.click('.ex:has(.ex-name:text-is("Розгинання на блоці з канатом"))');
  assert.ok((await page.locator('.ex.active').innerText()).includes('Суперсет із вправою ««Молотки» з гантелями»'));
  await tap(page, '.okbtn'); assert.equal(await page.locator('.timer:not(.idle)').count(), 0, 'no rest inside superset');
  assert.equal(await page.locator('.ex.active .ex-name').innerText(), '«Молотки» з гантелями', 'superset moves to the second exercise after one set');
  await tap(page, '.okbtn');
  assert.ok(/^1:(2\d|30)$/.test(await page.locator('.timer .t span').innerText()), 'rest after the round');
  assert.equal(await page.locator('.ex.active .ex-name').innerText(), 'Розгинання на блоці з канатом', 'and back to the first one for round two');
  await tap(page, '.okbtn'); await tap(page, '.okbtn');
  d = await dump(page); { const en = d.sessions.find((x) => !x.finishedAt).entries; assert.deepEqual([en.find((x) => x.exerciseId === 'pushdown_rope').sets.length, en.find((x) => x.exerciseId === 'hammer_db').sets.length], [2, 2]); }
  assert.notEqual(await page.locator('.ex.active .ex-name').innerText(), '«Молотки» з гантелями', 'superset finished → next exercise');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  // експорт активної програми як JSON → імпорт назад: «Змін немає»
  await tab('program'); await page.click('#btn-versions'); await page.click('.sheet .li:has-text("Версія 4")'); await page.click('#btn-copy-json'); await page.waitForTimeout(300);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied.startsWith('```json')); assert.equal(JSON.parse(copied.slice(7, copied.indexOf('```', 7))).schema, 'pidkhid.program.v1'); assert.ok(copied.includes('- bench_bb — Жим штанги лежачи'));
  await page.click('.sheet-head .icon-btn'); await page.click('#btn-import'); await page.waitForSelector('#import-text');
  await page.evaluate((t) => { document.getElementById('import-text').value = t; }, copied);
  await page.click('#btn-import-check'); await page.waitForSelector('.sheet:has-text("Змін немає")');
  assert.ok((await page.locator('.sheet').innerText()).includes('така сама, як активна версія 4')); assert.equal(await page.locator('#btn-import-apply').count(), 0);
  await page.click('.sheet-foot .btn');

  // ---------- D. каталог: перейменування, об'єднання, архів ----------
  const t0 = Date.now();
  const mk = (id, daysAgo, exId, sets) => ({ id, date: '2026-11-20', startedAt: t0 - daysAgo * DAY, finishedAt: t0 - daysAgo * DAY + 3600000, tzOffsetMin: 60, programVersionId: '', programVersion: 1, dayId: 'A', dayName: 'тест',
    readiness: { sleep: null, energy: null, pain: '' }, entries: [{ slotId: 'T1', exerciseId: exId, role: 'main', extra: false, group: null, target: { sets: sets.length, reps: [6, 10], rir: [2, 3], restSec: 150 },
      sets: sets.map(([kg, reps]) => ({ kg, reps, rir: 2, kind: 'work', ts: t0 })), cardio: null, skipped: false }], note: '' });
  await putSessions(page, [mk('m-bench-0001', 20, 'bench_bb', [[60, 8], [60, 8], [60, 8], [60, 8]]), mk('m-smith-0001', 0.00002, 'bench_smith', [[50, 9], [50, 9], [50, 9], [50, 9]])]);
  await page.reload(); await page.waitForSelector('#btn-start'); await tab('program');
  await page.click('#btn-catalog'); await page.waitForSelector('.sheet .li'); await page.fill('.sheet input', 'жим штанги лежачи'); await page.click('.sheet .li >> nth=0'); await page.waitForSelector('#ex-name');
  await page.screenshot({ path: 'shots/p8-exercise.png' });
  await page.fill('#ex-name', 'Жим лежачи (штанга)'); await page.locator('#ex-name').blur(); await page.waitForTimeout(200);
  await page.click('.sheet .chip:has-text("Передпліччя")'); await page.click('.sheet .chip:has-text("Передпліччя")'); // 1 → 0,5
  d = await dump(page); let bench = d.exercises.find((e) => e.id === 'bench_bb');
  assert.equal(bench.name, 'Жим лежачи (штанга)'); assert.deepEqual(bench.aliases, ['Жим штанги лежачи']); assert.equal(bench.muscles.forearms, 0.5);
  await page.click('.sheet .chip:has-text("Передпліччя")'); // прибрати
  await page.click('#btn-ex-done');
  // об'єднати Сміт із жимом лежачи
  await page.fill('.sheet input', 'сміт'); await page.click('.sheet .li >> nth=0'); await page.click('#btn-merge'); await page.waitForSelector('.sheet input');
  await page.fill('.sheet input', 'жим лежачи (штанга)'); await page.click('.sheet .li >> nth=0'); await page.waitForSelector('#btn-merge-go');
  await page.screenshot({ path: 'shots/p9-merge.png' });
  await page.click('#btn-merge-go'); await page.waitForTimeout(300);
  d = await dump(page); const smith = d.exercises.find((e) => e.id === 'bench_smith'); bench = d.exercises.find((e) => e.id === 'bench_bb');
  assert.equal(smith.mergedInto, 'bench_bb'); assert.equal(smith.archived, true); assert.ok(bench.aliases.includes('Жим лежачи в Сміті'));
  assert.equal(d.sessions.find((s) => s.id === 'm-smith-0001').entries[0].exerciseId, 'bench_smith', 'records untouched');
  await page.keyboard.press('Escape'); if (await page.locator('.sheet').count()) await page.click('.sheet-head .icon-btn');
  await tab('train'); await page.click('#day-pick .chip >> nth=0'); await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await page.click('.ex:has(.ex-name:text-is("Жим лежачи (штанга)"))');
  const card = await page.locator('.ex.active').innerText();
  console.log('  merged history:', card.split('\n').find((l) => l.startsWith('Минулого')));
  assert.ok(card.includes('50×9, 50×9, 50×9, 50×9'), 'history of the merged exercise is used');
  assert.deepEqual(await page.locator('.ex.active .chips.seg .chip').allInnerTexts(), ['Штанга', 'Похила'], 'merged alternative disappears from the switch');
  await page.click('#hdr .btn'); await page.click('.linkbtn'); await page.waitForSelector('#tabbar:not(.hidden)');
  // скасувати об'єднання
  await tab('program'); await page.click('#btn-catalog'); await page.click('.sheet .btn.small'); await page.click('.sheet .li:has-text("Жим лежачи в Сміті")'); await page.click('#btn-unmerge'); await page.waitForTimeout(200);
  d = await dump(page); assert.equal(d.exercises.find((e) => e.id === 'bench_smith').mergedInto, null); assert.equal(d.exercises.find((e) => e.id === 'bench_smith').archived, false);
  // архів: вправа зникає зі списку вибору
  await page.click('#btn-archive'); await page.click('#btn-ex-done'); await page.waitForTimeout(300);
  if (await page.locator('.sheet').count()) await page.click('.sheet-head .icon-btn');
  await page.click('#btn-edit-program'); await page.click('.card:has(.eyebrow:has-text("День A")) .btn:has-text("Додати вправу")'); await page.fill('.sheet input', 'сміт');
  assert.equal(await page.locator('.sheet .li:has-text("Жим лежачи в Сміті")').count(), 0, 'archived exercise is not offered');
  await page.click('.sheet-head .icon-btn'); await page.click('#btn-cancel-edit');
  assert.equal(await page.locator('text=null').count(), 0);
  assert.equal(dialogs, 0, 'no script executed'); assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T7 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
