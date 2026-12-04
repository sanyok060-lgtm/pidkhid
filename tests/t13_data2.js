// Повторна перевірка даних: знімки при відновленнях поспіль, блоки після програми, підстановка за назвою, групування помилок
const { launch, onboard, dump, BASE } = require('./lib');
const { v2 } = require('./v2fixture');
const assert = require('assert');
const fence = (o, lang = 'json') => '```' + lang + '\n' + JSON.stringify(o, null, 1) + '\n```';
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await page.goto(BASE); await onboard(page, 'A');
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  await tab('program');
  const open = async (text) => {
    if (await page.locator('.sheet').count() && !(await page.locator('#import-text').count())) { await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(150); }
    if (!(await page.locator('#import-text').count())) await page.click('#btn-import');
    await page.waitForSelector('#import-text');
    await page.evaluate((t) => { const ta = document.getElementById('import-text'); ta.value = t; ta.dispatchEvent(new Event('input')); }, text);
    await page.click('#btn-import-check'); await page.waitForTimeout(350);
    return page.locator('.sheet').innerText();
  };
  const ok = async (text, name) => { const t = await open(text); assert.ok(await page.locator('#btn-import-apply').count(), name + ': expected preview, got ' + t.slice(0, 500)); console.log('  ✓', name); return t; };
  const bad = async (text, part, name) => { const t = await open(text); assert.ok(await page.locator('.sheet .errline').count() && t.includes(part), name + ': expected «' + part + '», got ' + t.slice(0, 600)); console.log('  ✗', name, '→', (await page.locator('.sheet .errline >> nth=0').innerText()).slice(0, 200)); return t; };

  // блок коду без програми після неї — пропускається з попередженням; згадка ```json у реченні — не огорожа
  let t = await ok(fence(v2(1)) + '\n\nНаприклад, запис:\n```\n{ вага: 60, повтори: 10 }\n```', 'code block after the program');
  assert.ok(t.includes('блок коду без програми — їх пропущено'));
  t = await ok('Скопіюй блок ```json нижче.\n' + fence(v2(1)) + '\n```json\n{"kg": 60} // приклад\n```', 'fence mention in a sentence + commented example');
  await bad(fence(v2(1)) + '\n```json\n' + JSON.stringify(v2(1)).slice(0, 500) + '\n```', 'обрізаний', 'broken second program is still an error');
  // підстановка за назвою — лише того самого типу; лапки в назві не заважають
  let o = v2(1); o.newExercises.push({ id: 'incline_walk', name: 'Доріжка з нахилом', measure: 'reps' }); o.days[2].slots.splice(1, 0, { slotId: 'C9w', exerciseId: 'incline_walk', sets: 3, reps: [10, 12], rir: [1, 3], restSec: 60 });
  await bad(fence(o), 'назва збігається з наявною вправою «Доріжка з нахилом»', 'name twin of another type');
  o = v2(1); o.newExercises.push({ id: 'hammer2', name: '"Молотки" з гантелями', equipment: 'dumbbell', muscles: { biceps: 1 } }); o.days[1].slots.splice(1, 0, { slotId: 'B9h', exerciseId: 'hammer2', sets: 3, reps: [10, 12], rir: [1, 3], restSec: 60 });
  t = await ok(fence(o), 'quotes in a name'); assert.ok(t.includes('у каталозі це «hammer_db»'));
  o = v2(1); o.newExercises.push({ id: 'db_kickback', name: 'Розгинання з гантеллю в нахилі', equipment: 'dumbbell', muscles: { triceps: 1 } }); o.days[0].slots.splice(1, 0, { slotId: 'A9k', exerciseId: 'db_kickback', sets: 3, reps: [10, 12], rir: [1, 3], restSec: 60 });
  t = await ok(fence(o), 'dumbbell without loadType'); assert.ok(t.includes('Гантелі · вага однієї гантелі'), t.slice(t.indexOf('Нові вправи'), t.indexOf('Нові вправи') + 200));
  // заміна іншого типу
  o = v2(1); o.days[0].slots[1].alternatives = ['treadmill_incline'];
  await bad(fence(o), 'іншого типу (кардіо)', 'cardio as an alternative for a strength exercise');
  // каскади й групування
  o = v2(1); o.days = [];
  t = await bad(fence(o), 'У програмі немає днів', 'no days'); assert.ok(!t.includes('У черзі є день'), 'no rotation cascade');
  o = v2(1); o.days[0].slots.forEach((sl) => { delete sl.rir; });
  t = await bad(fence(o), 'у ' + o.days[0].slots.filter((s) => s.role !== 'cardio').length + ' місцях', 'grouped rir errors');
  o = v2(1); o.newExercises[0].name = ''; 
  t = await bad(fence(o), 'немає назви', 'rejected new exercise'); assert.ok(!t.includes('немає ні в каталозі'), 'no cascade for the rejected exercise');
  // керівні символи видаляються
  o = v2(1); o.name = 'Прог\u0000рама​ ‮v3';
  t = await ok(fence(o), 'control chars'); assert.ok(t.includes('Програма v3'), t.slice(0, 200));
  await page.click('.sheet-foot .btn >> nth=0');

  // три відновлення копії поспіль не губять знімок справжніх даних
  await page.fill('#goals', 'СПРАВЖНІ ДАНІ'); await page.locator('#goals').blur(); await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) {
    await page.click('#hdr .icon-btn'); await page.waitForSelector('#restore-file', { state: 'attached' });
    await page.setInputFiles('#restore-file', '/home/claude/tests/pidkhid-backup-2026-12-03.json'); await page.waitForSelector('#btn-restore-go'); await page.waitForTimeout(600);
    await page.click('#btn-restore-go'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(400);
  }
  const d = await dump(page);
  console.log('  snapshots:', d.snapshots.map((x) => x.reason + (x.data.profile && x.data.profile.goalsText ? ' [' + x.data.profile.goalsText + ']' : '')).join(' | '));
  assert.ok(d.snapshots.some((x) => x.data.profile && x.data.profile.goalsText === 'СПРАВЖНІ ДАНІ'), 'the snapshot with the real data survives three restores');
  assert.equal(dialogs, 0); assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T13 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
