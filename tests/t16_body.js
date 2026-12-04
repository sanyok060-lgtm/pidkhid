// Етап 3: вкладка «Тіло» — вага, обхвати, чек-ін, фото; нагадування на головному
const assert = require('assert');
const fs = require('fs');
const { tap, launch, onboard, dump, BASE } = require('./lib');
const DIR = '/home/claude/tests/';
const ld = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
(async () => {
  for (const f of ['photo1.jpg', 'photo2.jpg', 'pidkhid-foto-2026-11-01-front.jpg']) assert.ok(fs.existsSync(DIR + f), 'fixture ' + f + ' (див. tests/README.md)');
  const { browser, page, errors } = await launch();
  await page.goto(BASE); await onboard(page);
  const today = ld(new Date()), yest = ld(new Date(Date.now() - 86400000));
  // нагадування про обхвати з’являється після першого тренування
  assert.equal(await page.locator('#girth-due').count(), 0, 'no reminder before any workout');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="2"');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  await page.waitForSelector('#girth-due');
  await page.click('#girth-due [aria-label="Пізніше"]'); await page.waitForTimeout(200);
  assert.equal(await page.locator('#girth-due').count(), 0, 'snoozed');

  // ---- вага
  await page.click('#tabbar button[data-tab="body"]'); await page.waitForSelector('#weight-card');
  const kg = page.locator('#weight-card .stp input');
  await kg.click(); await kg.fill('80,4'); await kg.press('Enter');
  await page.click('#btn-weight-save'); await page.waitForTimeout(300);
  let d = await dump(page);
  assert.deepEqual(d.body.map((r) => [r.date, r.weightKg]), [[today, 80.4]]);
  assert.equal(Object.keys(d.body[0]).length, 10, 'full record shape: date, weightKg + 8 girths');
  await page.click('.toast button'); await page.waitForTimeout(300); // «Скасувати»
  d = await dump(page); assert.equal(d.body.length, 0, 'undo removes the record');
  await kg.click(); await kg.fill('80,4'); await kg.press('Enter'); await page.click('#btn-weight-save'); await page.waitForTimeout(300);
  await page.click('#weight-card .chip:has-text("Вчора")');
  await page.locator('#weight-card .stp input').fill('80,1'); await page.click('#btn-weight-save'); await page.waitForTimeout(300);
  d = await dump(page);
  assert.deepEqual(d.body.map((r) => [r.date, r.weightKg]).sort(), [[yest, 80.1], [today, 80.4]].sort());
  await page.waitForSelector('#weight-card svg.chart');
  const kpi = await page.locator('#weight-card .kpis').innerText();
  assert.ok(kpi.includes('80,3'), '7-day average (80,1 + 80,4) / 2 = 80,25 → 80,3: ' + kpi);

  // ---- обхвати: помилка, чернетка, збереження
  await page.click('#btn-girth'); await page.waitForSelector('.girth-in');
  await page.fill('.girth-in[data-f="waistCm"]', '82,5');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  await page.click('#btn-girth'); await page.waitForSelector('.girth-in');
  assert.equal(await page.inputValue('.girth-in[data-f="waistCm"]'), '82,5', 'draft survives closing the sheet');
  await page.fill('.girth-in[data-f="bicepsLCm"]', '35');
  await page.fill('.girth-in[data-f="bicepsRCm"]', 'abc');
  await page.click('#btn-girth-save'); await page.waitForTimeout(300);
  assert.ok(await page.locator('.sheet .errline').count(), 'error shown');
  d = await dump(page); assert.ok(!d.body.some((r) => r.waistCm), 'nothing saved on error');
  await page.fill('.girth-in[data-f="bicepsRCm"]', '35.5');
  await page.click('#btn-girth-save'); await page.waitForSelector('.sheet', { state: 'detached' });
  d = await dump(page);
  const rt = d.body.find((r) => r.date === today);
  assert.deepEqual([rt.weightKg, rt.waistCm, rt.bicepsLCm, rt.bicepsRCm, rt.chestCm], [80.4, 82.5, 35, 35.5, null], 'girths merged into the same day record');
  assert.ok((await page.locator('#girth-card').innerText()).includes('Наступний через 14'));

  // ---- чек-ін
  await page.click('#btn-checkin'); await page.waitForSelector('.ci-in');
  await page.fill('.ci-in[data-k="sleepScore"]', '82');
  await page.click('.sheet .chip:has-text("Збалансований")');
  await page.fill('.ci-in[data-k="restingHr"]', '300');
  await page.fill('.ci-in[data-k="steps"]', '11 200');
  await page.fill('.sheet textarea', 'Білка вистачало');
  await page.click('#btn-checkin-save'); await page.waitForTimeout(300);
  assert.ok(await page.locator('.sheet .errline').count(), 'resting HR 300 rejected');
  await page.fill('.ci-in[data-k="restingHr"]', '55');
  await page.click('#btn-checkin-save'); await page.waitForSelector('.sheet', { state: 'detached' });
  d = await dump(page);
  assert.equal(d.checkins.length, 1);
  const ci = d.checkins[0];
  assert.deepEqual(ci.garmin, { sleepScore: 82, hrvStatus: 'balanced', restingHr: 55, steps: 11200 });
  assert.equal(ci.nutritionNote, 'Білка вистачало');
  assert.equal(new Date(ci.weekStart + 'T12:00').getDay(), 1, 'week starts on Monday');
  assert.ok((await page.locator('#checkin-card').innerText()).includes('Заповнено'));

  // ---- фото
  await page.waitForSelector('#btn-photo-add'); await page.click('#btn-photo-add'); await page.waitForSelector('#photo-file', { state: 'attached' });
  for (const pose of ['Спереду', 'Збоку', 'Ззаду']) {
    assert.ok((await page.locator('#lbl-photo-file').innerText()).toLowerCase().includes(pose.toLowerCase()), 'next pose preselected: ' + pose);
    await page.setInputFiles('#photo-file', DIR + 'photo1.jpg');
    await page.waitForFunction((p) => document.querySelector('.toast') && document.querySelector('.toast').textContent.includes(p), pose, { timeout: 15000 });
  }
  await page.fill('.sheet input[type=date]', '2026-11-01'); await page.dispatchEvent('.sheet input[type=date]', 'change');
  await page.click('.sheet .chip:has-text("Спереду")');
  await page.setInputFiles('#photo-file', DIR + 'photo2.jpg'); await page.waitForTimeout(1500);
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(400);
  d = await dump(page);
  assert.equal(d.photos.length, 4); assert.equal(d.photoFull.length, 4);
  const big = d.photos.find((p) => p.date === today && p.pose === 'front');
  assert.ok(big.w === 1080 && big.h === 1440, 'resized to 1080×1440: ' + big.w + '×' + big.h);
  assert.ok(big.bytes < 400000, 'compressed: ' + big.bytes);
  await page.waitForSelector('#photo-card .thumb img');
  await page.click('#btn-photo-compare'); await page.waitForSelector('.cmp img');
  assert.equal(await page.locator('.cmp img').count(), 2);
  const sel = await page.locator('.cmp-sel').evaluateAll((els) => els.map((e) => e.value));
  assert.deepEqual(sel, ['2026-11-01', today], 'earliest vs latest by default');
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  // видалення й «Скасувати»
  await page.click('#photo-card .thumb >> nth=1'); await page.waitForSelector('.photo-full');
  await page.click('.sheet .linkbtn:has-text("Видалити фото")'); await page.waitForTimeout(400);
  assert.equal((await dump(page)).photos.length, 3);
  await page.click('.toast button'); await page.waitForTimeout(400);
  d = await dump(page); assert.equal(d.photos.length, 4); assert.equal(d.photoFull.length, 4);
  // експорт: файли готуються заздалегідь
  await page.click('#btn-photo-export'); await page.waitForFunction(() => { const b = document.getElementById('btn-photo-share'); return b && !b.disabled; }, null, { timeout: 15000 });
  assert.ok((await page.locator('#btn-photo-share').innerText()).includes('4 фото'));
  // відновлення з файлів: дата й ракурс — з назви, дублікати пропускаються
  await page.setInputFiles('#photo-import', [DIR + 'pidkhid-foto-2026-11-01-front.jpg', DIR + 'photo1.jpg']); await page.waitForTimeout(1500);
  assert.ok((await page.locator('.toast').innerText()).includes('Додано 1'), await page.locator('.toast').innerText());
  await page.click('#btn-photo-export'); await page.waitForSelector('#photo-import', { state: 'attached' });
  await page.setInputFiles('#photo-import', DIR + 'pidkhid-foto-2026-11-01-front.jpg'); await page.waitForTimeout(1200);
  assert.ok((await page.locator('.toast').innerText()).includes('уже були 1'));
  d = await dump(page); assert.equal(d.photos.length, 5);

  // ---- копія без фото; скидання видаляє фото
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-backup'); await page.waitForTimeout(500);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-backup')]);
  await dl.saveAs(DIR + 'bk-body.json');
  const bk = JSON.parse(fs.readFileSync(DIR + 'bk-body.json', 'utf8'));
  assert.equal(bk.schemaVersion, 1); assert.ok(!('photos' in bk)); assert.equal(bk.body.length, 2); assert.equal(bk.checkins.length, 1);
  await page.click('.sheet-head .icon-btn'); await page.waitForTimeout(300);
  await page.click('#hdr .icon-btn'); await page.click('.btn.danger:has-text("Скинути всі дані")');
  await page.fill('.sheet input.field', 'скинути'); await page.click('.sheet .btn.danger:has-text("Скинути назавжди")');
  await page.waitForSelector('#onb'); await page.waitForTimeout(500);
  d = await dump(page);
  assert.equal(d.photos.length + d.photoFull.length + d.body.length + d.checkins.length, 0, 'reset clears photos, body, check-ins');
  assert.deepEqual(errors, []);
  console.log('T16 OK'); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
