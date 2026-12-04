const { tap, launch, onboard, dump, putSessions, BASE } = require('./lib');
const assert = require('assert');
const DAYMS = 86400000;
let uid = 0;
function sess(daysAgo, dayId, exId, sets, extra = {}) {
  const t = Date.now() - daysAgo * DAYMS;
  return Object.assign({ id: 'test-' + (++uid) + '-0000', date: new Date(t).toISOString().slice(0, 10), startedAt: t, finishedAt: t + 3600000, tzOffsetMin: 60,
    programVersionId: '', programVersion: 1, dayId, dayName: 'тест', readiness: { sleep: null, energy: null, pain: '' },
    entries: [{ slotId: 'T1', exerciseId: exId, role: 'main', extra: false, group: null, target: { sets: sets.length, reps: [8, 10], rir: [1, 3], restSec: 90 },
      sets: sets.map(([kg, reps, rir]) => ({ kg, reps, rir: rir == null ? null : rir, kind: 'work', ts: t })), cardio: null, skipped: false }], note: '' }, extra);
}
function fixWarm(s) { if (s.warmRole) { s.entries[0].role = 'warmup'; s.entries[0].sets.forEach((x) => { x.kind = 'warmup'; }); delete s.warmRole; } return s;
}
async function scenario(name, sessions, day, exName, check, pre) {
  const { browser, page, errors } = await launch({ sw: false });
  await page.goto(BASE); await onboard(page, 'A');
  await putSessions(page, sessions.map(fixWarm));
  await page.reload(); await page.waitForSelector('#btn-start');
  const queued = await page.locator('.big-title').innerText();
  if (day) { await page.click('#day-pick .chip >> nth=' + 'ABC'.indexOf(day)); }
  if (pre && pre.sleep) await page.click('.card .chips.seg >> nth=1 >> .chip >> nth=' + (pre.sleep - 1));
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  if (exName) { await page.click(`.ex:has(.ex-name:text-is("${exName}"))`); await page.waitForTimeout(100); }
  const hint = await page.locator('.ex.active .hint').innerText();
  const last = (await page.locator('.ex.active .ex-last').allInnerTexts()).filter((x) => x.startsWith('Минулого')).join('');
  const kg = await page.locator('#dock .stp >> nth=0 >> input').inputValue();
  const reps = await page.locator('#dock .stp >> nth=1 >> input').inputValue();
  console.log(`\n[${name}] queued=${queued}\n  last: ${last}\n  hint: ${hint}\n  dock: ${kg} × ${reps}`);
  await check({ hint, last, kg, reps, queued, page });
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close();
}
(async () => {
  await scenario('a: усі на верхній межі → +крок', [sess(7, 'A', 'bench_bb', [[60, 10, 2], [60, 10, 2], [60, 10, 1], [60, 10, 1]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('+ крок ваги')); assert.equal(r.kg, '62,5'); assert.equal(r.reps, '8'); });
  await scenario('b: не всі → та сама вага, +1 у найслабшому', [sess(7, 'A', 'bench_bb', [[60, 10], [60, 10], [60, 9], [60, 8]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('Вага та сама')); assert.ok(r.hint.includes('4-й: 8 → 9')); assert.equal(r.kg, '60'); assert.equal(r.reps, '10');
      // після 1-го підходу 60×10 префіл 2-го — 10; після 3-го (9) префіл 4-го — 9
      await tap(r.page, '.okbtn'); await tap(r.page, '.okbtn'); await tap(r.page, '.okbtn'); await r.page.waitForTimeout(100);
      // вправа ще активна (3/4)
      assert.equal(await r.page.locator('#dock .stp >> nth=1 >> input').inputValue(), '9'); });
  await scenario('b2: лише 3 підходи з 4 → не підвищуємо', [sess(7, 'A', 'bench_bb', [[60, 10], [60, 10], [60, 10]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('було 3 підходи з 4')); assert.equal(r.kg, '60'); });
  await scenario('c: двічі перший підхід нижче межі → −5–10%', [sess(7, 'A', 'bench_bb', [[60, 7], [60, 6], [60, 6], [60, 5]]), sess(14, 'A', 'bench_bb', [[60, 7], [60, 7], [60, 6], [60, 6]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('Знизь вагу до 55 кг')); assert.ok(r.hint.includes('−8%')); assert.equal(r.kg, '55'); });
  await scenario('d: те саме, але сон «погано» → без зниження', [sess(7, 'A', 'bench_bb', [[60, 7], [60, 6], [60, 6], [60, 5]], { readiness: { sleep: 1, energy: 2, pain: '' } }), sess(14, 'A', 'bench_bb', [[60, 7], [60, 7], [60, 6], [60, 6]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(!r.hint.includes('Знизь')); assert.ok(r.hint.includes('Вагу не знижую')); assert.equal(r.kg, '60'); });
  await scenario('d2: один раз нижче межі → без зниження', [sess(7, 'A', 'bench_bb', [[60, 7], [60, 6], [60, 6], [60, 5]]), sess(14, 'A', 'bench_bb', [[60, 9], [60, 8], [60, 8], [60, 8]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(!r.hint.includes('Знизь')); assert.equal(r.kg, '60'); assert.equal(r.reps, '7'); });
  await scenario('e: гантелі, великий крок, усі по 15 → ще ні', [sess(7, 'A', 'lateral_raise', [[7, 15], [7, 15], [7, 15]])], 'A', 'Бокові підйоми гантелей',
    async (r) => { assert.ok(r.hint.includes('Спершу дійди до 17')); assert.equal(r.kg, '7'); assert.equal(r.reps, '16'); });
  await scenario('e2: гантелі, усі по 17 → +крок', [sess(7, 'A', 'lateral_raise', [[7, 17], [7, 17], [7, 17]])], 'A', 'Бокові підйоми гантелей',
    async (r) => { assert.ok(r.hint.includes('+ крок ваги')); assert.equal(r.kg, '8'); assert.equal(r.reps, '12'); });
  await scenario('f: підтягування з власною вагою, усі по 10 → обтяження', [sess(7, 'B', 'pullup_weighted', [[0, 10], [0, 10], [0, 10], [0, 10]])], 'B', null,
    async (r) => { assert.ok(r.hint.includes('обтяження 2,5 кг')); assert.equal(r.kg, '2,5'); assert.equal(r.reps, '6'); });

  // --- випадки з рев'ю тренера ---
  await scenario('ж: вага падала між підходами → вирівняти, без +1', [sess(7, 'A', 'bench_bb', [[60, 8], [57.5, 10], [57.5, 10], [55, 10]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('вага змінювалась')); assert.equal(r.kg, '57,5'); assert.equal(r.reps, '8'); });
  await scenario('ж2: пристрілка 50,55,60,60 → 60 на всі', [sess(7, 'A', 'bench_bb', [[50, 10], [55, 10], [60, 10], [60, 9]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('60 кг на всі')); assert.equal(r.kg, '60'); assert.equal(r.reps, '8'); });
  await scenario('bw: підтягування +2,5 × 10 ×4 → +крок без «+100%»', [sess(7, 'B', 'pullup_weighted', [[2.5, 10], [2.5, 10], [2.5, 10], [2.5, 10]])], 'B', null,
    async (r) => { assert.ok(!r.hint.includes('%')); assert.ok(r.hint.includes('+ крок ваги')); assert.equal(r.kg, '5'); assert.equal(r.reps, '6'); });
  await scenario('rir: запас 0 у найслабшому при цілі ≥2 → без +1', [sess(7, 'A', 'bench_bb', [[60, 10, 2], [60, 10, 1], [60, 9, 0], [60, 8, 0]]), sess(14, 'A', 'bench_bb', [[60, 9, 2], [60, 9, 2], [60, 8, 2], [60, 8, 2]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('запас був 0')); assert.ok(r.hint.includes('зупиняйся за 2 повтори до відмови')); assert.equal(r.kg, '60'); assert.equal(r.reps, '10');
      const card = await r.page.locator('.ex.active').innerText(); assert.ok(card.includes('Без страхувальника'));
      const rec = await r.page.locator('.rir.rec').allInnerTexts(); assert.deepEqual(rec, ['2', '3']); });
  await scenario('fresh: друге тренування з вправою → підсвічено RIR 3', [sess(7, 'A', 'bench_bb', [[60, 9, 3], [60, 9, 3], [60, 8, 3], [60, 8, 3]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('Перші два тренування')); const rec = await r.page.locator('.rir.rec').allInnerTexts(); assert.deepEqual(rec, ['3']); });
  await scenario('iso: RIR 0 підсвічено лише в останньому підході', [sess(7, 'A', 'pushdown_bar', [[25, 11], [25, 11], [25, 10]]), sess(14, 'A', 'pushdown_bar', [[25, 10], [25, 10], [25, 10]])], 'A', 'Розгинання рук на блоці',
    async (r) => { assert.deepEqual(await r.page.locator('.rir.rec').allInnerTexts(), ['1', '2']);
      await tap(r.page, '.okbtn'); await tap(r.page, '.okbtn');
      assert.deepEqual(await r.page.locator('.rir.rec').allInnerTexts(), ['0', '1', '2']); });
  await scenario('big+low: гантелі після справжнього великого кроку двічі нижче межі → без зниження', [sess(7, 'B', 'db_curl_seated', [[14, 9], [14, 8], [14, 8]]), sess(14, 'B', 'db_curl_seated', [[14, 8], [14, 8], [14, 7]]), sess(21, 'B', 'db_curl_seated', [[12, 14], [12, 14], [12, 14]])], 'B', 'Підйом гантелей на біцепс сидячи',
    async (r) => { assert.ok(!r.hint.includes('Знизь')); assert.ok(r.hint.includes('Після великого кроку')); assert.equal(r.kg, '14'); });
  await scenario('big, кроку не було: 18 кг зі старту, двічі нижче межі → мінус крок', [sess(7, 'A', 'db_shoulder_press', [[18, 6], [18, 5], [18, 5], [18, 4]]), sess(14, 'A', 'db_shoulder_press', [[18, 6], [18, 5], [18, 5], [18, 4]])], 'A', 'Жим гантелей сидячи',
    async (r) => { assert.ok(r.hint.includes('Знизь вагу до 16 кг на руку')); assert.ok(r.hint.includes('на один крок, −11%')); assert.equal(r.kg, '16'); });
  await scenario('big, крок був, але 4 тренування без руху → мінус крок', [sess(7, 'B', 'db_curl_seated', [[14, 7], [14, 6], [14, 5]]), sess(14, 'B', 'db_curl_seated', [[14, 7], [14, 6], [14, 5]]), sess(21, 'B', 'db_curl_seated', [[14, 7], [14, 6], [14, 5]]), sess(28, 'B', 'db_curl_seated', [[14, 7], [14, 6], [14, 5]]), sess(35, 'B', 'db_curl_seated', [[12, 14], [12, 14], [12, 14]])], 'B', 'Підйом гантелей на біцепс сидячи',
    async (r) => { assert.ok(r.hint.includes('Чотири тренування')); assert.ok(r.hint.includes('Знизь вагу до 12 кг на руку')); assert.equal(r.kg, '12'); });
  await scenario('easy: 60×8 ×4 із запасом 4+ → +крок одразу', [sess(7, 'A', 'bench_bb', [[60, 8, 4], [60, 8, 4], [60, 8, 4], [60, 8, 4]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('було легко')); assert.ok(r.hint.includes('+ крок ваги')); assert.equal(r.kg, '62,5'); assert.equal(r.reps, '8'); });
  await scenario('easy, великий крок: бокові 7×12 ×3 із запасом 4+ → +2 повтори', [sess(7, 'A', 'lateral_raise', [[7, 12, 4], [7, 12, 4], [7, 12, 4]])], 'A', 'Бокові підйоми гантелей',
    async (r) => { assert.ok(r.hint.includes('було легко')); assert.equal(r.kg, '7'); assert.equal(r.reps, '14'); });
  await scenario('tired today: усі на межі, але сон «погано» → без підвищення', [sess(7, 'A', 'bench_bb', [[60, 10], [60, 10], [60, 10], [60, 10]]), sess(14, 'A', 'bench_bb', [[60, 9], [60, 9], [60, 9], [60, 9]])], 'A', 'Жим штанги лежачи',
    async (r) => { assert.ok(r.hint.includes('без підвищення') || r.hint.includes('Сьогодні без')); assert.equal(r.kg, '60'); }, { sleep: 1 });
  await scenario('warm: розминкові підтягування 8, 6 → зменшити', [sess(7, 'A', 'pullup_bw', [[0, 8], [0, 6]], { warmRole: true })], 'A', null,
    async (r) => { assert.ok(r.hint.includes('повтори впали')); assert.equal(r.reps, '5'); });
  await scenario('dips: віджимання від лави 15×3 → бруси, без ваги', [sess(7, 'B', 'bench_dip', [[0, 15], [0, 15], [0, 15]]), sess(14, 'B', 'bench_dip', [[0, 14], [0, 14], [0, 14]])], 'B', 'Зворотні віджимання від лави',
    async (r) => { assert.ok(r.hint.includes('бруси')); assert.equal(r.kg, '0'); });
  // черга: A зроблено вчора → B; A і B → C; A,B,C → A; пропуск тижня нічого не ламає
  await scenario('q1', [sess(1, 'A', 'bench_bb', [[60, 8]])], null, null, async (r) => { assert.equal(r.queued, 'День B'); });
  await scenario('q2', [sess(20, 'A', 'bench_bb', [[60, 8]]), sess(18, 'B', 'row_bb', [[55, 8]])], null, null, async (r) => { assert.equal(r.queued, 'День C'); });
  await scenario('q3', [sess(9, 'A', 'bench_bb', [[60, 8]]), sess(7, 'B', 'row_bb', [[55, 8]]), sess(5, 'C', 'squat_bb', [[70, 8]])], null, null, async (r) => { assert.equal(r.queued, 'День A'); });
  await scenario('q4: вручну A, C → далі B', [sess(9, 'A', 'bench_bb', [[60, 8]]), sess(7, 'C', 'squat_bb', [[70, 8]])], null, null, async (r) => { assert.equal(r.queued, 'День B'); });
  console.log('\nT2 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
