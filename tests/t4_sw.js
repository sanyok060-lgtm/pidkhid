const { tap, launch, onboard, dump, putSessions } = require('./lib');
const assert = require('assert');
const fs = require('fs');
const BASE2 = 'http://127.0.0.1:8766/pidkhid/';
const ROOT = '/home/claude/site2/pidkhid/';
const bump = (from, to) => { for (const f of ['sw.js', 'index.html']) { const p = ROOT + f; fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split("'" + from + "'").join("'" + to + "'")); } };
(async () => {
  const { browser, ctx, page, errors } = await launch({ sw: true });
  await page.goto(BASE2); await onboard(page, 'A');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(800);
  await page.reload(); await page.waitForSelector('#btn-start');
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'controlled by SW');
  const caches1 = await page.evaluate(() => caches.keys()); console.log('caches', caches1);
  assert.deepEqual(caches1, ['pidkhid-v0.4.4']);
  // офлайн: застосунок відкривається і тренування пишеться
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('#btn-start');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="3"'); await page.waitForTimeout(100);
  let d = await dump(page); assert.equal(d.sessions[0].entries[0].sets.length, 1);
  console.log('offline workout ok; bg image served from cache:', await page.evaluate(() => fetch('bg/test-bg.jpg').then((r) => r.ok)), 'video:', await page.evaluate(() => fetch('media/keepawake.mp4').then((r) => r.ok)));
  await ctx.setOffline(false);
  // нова версія виходить посеред тренування: банера немає
  bump('0.4.4', '0.4.9');
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r.waiting), null, { timeout: 15000 });
  assert.equal(await page.locator('text=Доступна нова версія').count(), 0, 'no banner in workout view');
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-start, .card.note');  // назад на головний
  assert.equal(await page.locator('text=Доступна нова версія').count(), 0, 'no banner on home while session active');
  assert.ok(await page.locator('text=Тренування триває').count());
  await page.screenshot({ path: 'shots/19-home-active.png' });
  // завершити → банер з'являється
  await page.click('.btn:has-text("Продовжити")'); await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  await page.waitForSelector('text=Доступна нова версія');
  await page.screenshot({ path: 'shots/20-update-banner.png' });
  const before = await dump(page);
  await Promise.all([page.waitForEvent('load'), page.click('.btn:has-text("Оновити зараз")')]);
  await page.waitForSelector('#btn-start');
  await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(500);
  const ver = await page.locator('.sheet p:has-text("Версія")').innerText(); console.log(ver);
  assert.ok(ver.includes('0.4.9'));
  const caches2 = await page.evaluate(() => caches.keys()); console.log('caches after update', caches2); assert.deepEqual(caches2, ['pidkhid-v0.4.9']);
  const after = await dump(page);
  assert.deepEqual(JSON.parse(JSON.stringify(after.sessions)), JSON.parse(JSON.stringify(before.sessions)), 'data kept across update');
  await page.click('.sheet-head .icon-btn');
  bump('0.4.9', '0.4.4');
  // незавершене тренування понад 3 години → пропозиція завершити
  const t = Date.now() - 5 * 3600000;
  await putSessions(page, [{ id: 'stale-0001-0000', date: '2026-12-03', startedAt: t, finishedAt: null, tzOffsetMin: 60, programVersionId: before.programs[0].versionId, programVersion: 1, dayId: 'B', dayName: 'Спина · біцепс',
    readiness: { sleep: null, energy: null, pain: '' }, entries: [{ slotId: 'B2', exerciseId: 'row_bb', role: 'main', extra: false, group: null, target: { sets: 4, reps: [8, 10], rir: [1, 3], restSec: 150 },
      sets: [{ kg: 55, reps: 9, rir: 2, kind: 'work', ts: t + 600000 }], cardio: null, skipped: false }], note: '' }]);
  await page.reload(); await page.waitForSelector('.sheet:has-text("Тренування не завершене")');
  await page.screenshot({ path: 'shots/21-stale.png' });
  await page.click('.sheet .btn.primary'); await page.waitForSelector('#tabbar:not(.hidden)');
  d = await dump(page); const st = d.sessions.find((s) => s.id === 'stale-0001-0000');
  assert.equal(st.finishedAt, t + 600000, 'finished at last set time');
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T4 OK');
})().catch((e) => { console.error('FAIL', e); try { bump('0.4.9', '0.4.4'); } catch (x) {} process.exit(1); });
