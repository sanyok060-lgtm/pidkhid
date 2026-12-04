// Міграція на копії справжньої резервної копії користувача (оригінал не чіпаємо)
const { tap, launch, onboard, dump, BASE } = require('./lib');
const { v2, wrap } = require('./v2fixture');
const assert = require('assert');
const fs = require('fs');
const REAL = '/home/claude/realbackup/backup.json';
const BASE2 = 'http://127.0.0.1:8766/pidkhid/', ROOT = '/home/claude/site2/pidkhid/';
const put = (from) => { for (const f of ['sw.js', 'index.html']) fs.copyFileSync(from + f, ROOT + f); };
const OLD = '/home/claude/old032/', NEW = process.argv[2] || '/home/claude/work2/';
const norm = (x) => JSON.parse(JSON.stringify(x));
const byKey = (a) => norm(a).sort((x, y) => String(x.versionId || x.id) < String(y.versionId || y.id) ? -1 : 1);
const restore = async (page, file) => {
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#restore-file', { state: 'attached' });
  await page.setInputFiles('#restore-file', file); await page.waitForSelector('#btn-restore-go'); await page.waitForTimeout(600);
  await page.click('#btn-restore-go'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(400);
};
(async () => {
  const real = JSON.parse(fs.readFileSync(REAL, 'utf8'));
  console.log('real backup: app', real.appVersion, '· schema', real.schemaVersion, '· exercises', real.exercises.length, '· programs', real.programs.length, '· sessions', real.sessions.length, '· body', real.body.length, '· checkins', real.checkins.length);
  // ---------- A. копія → 0.3.2 → оновлення до нової версії через банер ----------
  put(OLD);
  let { browser, page, errors } = await launch({ sw: true });
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  await page.goto(BASE2); await onboard(page, 'A');
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(800);
  await page.reload(); await page.waitForSelector('#btn-start');
  await restore(page, REAL);
  const before = await dump(page);
  assert.deepEqual(byKey(before.sessions), byKey(real.sessions)); assert.deepEqual(byKey(before.programs), byKey(real.programs)); assert.deepEqual(byKey(before.exercises), byKey(real.exercises));
  put(NEW);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.waitForSelector('text=Доступна нова версія', { timeout: 20000 });
  await Promise.all([page.waitForEvent('load'), page.click('.btn:has-text("Оновити зараз")')]);
  await page.waitForSelector('#btn-start');
  const ver = fs.readFileSync(NEW + 'sw.js', 'utf8').match(/VERSION = '([^']+)'/)[1];
  assert.deepEqual(await page.evaluate(() => caches.keys()), ['pidkhid-v' + ver]);
  const after = await dump(page);
  for (const k of ['sessions', 'programs', 'exercises', 'body', 'checkins']) assert.deepEqual(byKey(after[k]), byKey(before[k]), k + ' kept across update');
  assert.deepEqual(norm(after.meta.profile), norm(real.profile)); assert.equal(after.meta.queueStart, real.queueStart); assert.equal(after.meta.schemaVersion, 1);
  console.log('A. 0.3.2 with the real data → ' + ver + ' via banner: sessions, programs, exercises, profile identical');
  // головний екран і черга
  const home = await page.locator('#scroller').innerText();
  console.log('   home:', home.split('\n').filter((l) => /День|Наступн|Останнє/.test(l)).slice(0, 3).join(' | '));
  // історія зі справжнього тренування потрапляє в підказку
  await page.click('#day-pick .chip:has-text("B")'); await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  const card = await page.locator('.ex.active').innerText();
  console.log('   day B first card:', card.split('\n').filter((l) => /Минулого|×/.test(l)).slice(0, 2).join(' | '));
  assert.ok(card.includes('Минулого разу'), 'history of the real session is visible');
  await page.click('#hdr .btn'); await page.click('.linkbtn'); await page.waitForSelector('#tabbar:not(.hidden)');
  let d = await dump(page); assert.deepEqual(byKey(d.sessions), byKey(real.sessions), 'discarded test workout leaves the real session alone');
  // редактор → версія 2; імпорт → версія 3; повернення до версії 1
  await tab('program'); await page.click('#btn-edit-program');
  await page.click('.editrow:has(.tx b:text-is("Біцепс на лаві Скотта")) .tx'); await page.click('.sheet .stp >> nth=0 >> button >> nth=1'); await page.click('#btn-slot-done');
  await page.click('#btn-save-program'); await page.waitForSelector('#btn-edit-program');
  await page.click('#btn-import'); await page.waitForSelector('#import-text');
  await page.evaluate((t) => { document.getElementById('import-text').value = t; }, wrap(v2(2)));
  await page.click('#btn-import-check'); await page.waitForSelector('#btn-import-apply'); await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/r1-real-import-preview.png' });
  await page.click('#btn-import-apply'); await page.waitForSelector('.sheet', { state: 'detached' });
  d = await dump(page);
  assert.deepEqual(d.programs.map((p) => p.version).sort(), [1, 2, 3]); assert.equal(d.programs.find((p) => p.active).version, 3);
  assert.deepEqual(norm(d.programs.find((p) => p.version === 1).days), norm(real.programs[0].days), 'original program untouched');
  const snap = d.snapshots.find((x) => x.reason === 'перед імпортом програми'); assert.ok(snap, 'auto-snapshot before import'); assert.deepEqual(byKey(snap.data.sessions), byKey(real.sessions), 'auto-snapshot holds the real data'); assert.equal(snap.data.programs.length, 2);
  await page.click('#btn-versions'); await page.click('.sheet .li:has-text("Версія 1")'); await page.click('#btn-activate'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(5300);
  d = await dump(page); assert.equal(d.programs.find((p) => p.active).version, 1); assert.deepEqual(byKey(d.sessions), byKey(real.sessions));
  console.log('   editor → v2, import → v3 (auto-snapshot made), back to v1: real session and original program untouched');
  // копія з нової версії містить усе
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-backup'); await page.waitForTimeout(400);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-backup')]);
  const file = '/home/claude/tests/bk-real-new.json'; await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(bk.programs.length, 3); assert.deepEqual(byKey(bk.sessions), byKey(real.sessions));
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close();
  // ---------- B. копія напряму в чисту нову версію ----------
  ({ browser, page, errors } = await launch({ sw: false }));
  await page.goto(BASE); await onboard(page, 'A');
  await restore(page, REAL);
  d = await dump(page);
  assert.deepEqual(byKey(d.sessions), byKey(real.sessions)); assert.deepEqual(byKey(d.programs), byKey(real.programs)); assert.deepEqual(byKey(d.exercises), byKey(real.exercises));
  assert.deepEqual(norm(d.meta.profile), norm(real.profile)); assert.equal(d.meta.queueStart, real.queueStart);
  await page.click('#tabbar button[data-tab="program"]'); await page.waitForSelector('#btn-edit-program');
  await page.click('#tabbar button[data-tab="progress"]'); await page.waitForTimeout(300);
  await page.click('#tabbar button[data-tab="train"]'); await page.waitForSelector('#btn-start');
  console.log('B. real backup → clean ' + ver + ': restored 1:1, all tabs open');
  // ---------- C. копія з нової версії (3 програми) → назад у чисту нову ----------
  await restore(page, file);
  d = await dump(page); assert.equal(d.programs.length, 3); assert.equal(d.programs.find((p) => p.active).version, 1); assert.deepEqual(byKey(d.sessions), byKey(real.sessions));
  console.log('C. backup made by ' + ver + ' (3 versions) restores too');
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T9 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
