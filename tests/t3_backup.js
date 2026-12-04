const { tap, launch, onboard, dump, BASE } = require('./lib');
const assert = require('assert');
const fs = require('fs');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await page.goto(BASE); await onboard(page, 'B');
  assert.equal(await page.locator('.big-title').innerText(), 'День B');
  // тренування B: 2 підходи підтягувань, додана вправа, кардіо, пропуск
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="2"'); await tap(page, '.rir >> text="1"');
  // власна вправа з небезпечною назвою
  await page.click('text=Додати вправу'); await page.waitForSelector('.sheet input');
  await page.fill('.sheet input', '<img src=x onerror=alert(1)> Тяга');
  await page.click('.sheet .li:has-text("Створити")'); await page.waitForTimeout(200);
  const nm = await page.locator('.ex.active .ex-name').innerText();
  assert.equal(nm, '<img src=x onerror=alert(1)> Тяга');
  await page.locator('#dock .stp >> nth=0 >> input').fill('37,5');
  await tap(page, '.okbtn'); await page.waitForTimeout(100);
  // кардіо
  await page.click('.ex:has(.ex-name:text-is("Доріжка з нахилом"))'); await page.waitForTimeout(100);
  await page.screenshot({ path: 'shots/14-cardio.png' });
  await tap(page, '#dock .btn.primary'); await page.waitForTimeout(100);
  // пропуск вправи через меню
  await page.click('.ex:has(.ex-name:text-is("Пуловер з гантеллю"))'); await page.click('.ex.active .icon-btn'); await page.waitForSelector('.sheet');
  await page.screenshot({ path: 'shots/15-entry-menu.png' });
  await page.click('.sheet .btn:has-text("Пропустити вправу")'); await page.waitForTimeout(100);
  // свайп ліворуч видаляє підхід (і «Скасувати» повертає)
  await page.click('.ex:has(.ex-name:text-is("Підтягування з додатковою вагою"))'); await page.waitForTimeout(150);
  const row = page.locator('.ex.active .setrow >> nth=0'); const bb = await row.boundingBox();
  await page.mouse.move(bb.x + bb.width - 30, bb.y + bb.height / 2); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(bb.x + bb.width - 30 - i * 20, bb.y + bb.height / 2);
  await page.mouse.up(); await page.waitForTimeout(150);
  let d = await dump(page); assert.equal(d.sessions[0].entries[0].sets.length, 1, 'swipe deleted');
  await page.click('.notice button'); await page.waitForTimeout(150);
  d = await dump(page); assert.equal(d.sessions[0].entries[0].sets.length, 2, 'undo restored');
  assert.deepEqual(d.sessions[0].entries[0].sets.map((x) => x.rir), [2, 1]);
  // завершити
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)'); await page.waitForTimeout(200);
  assert.ok(await page.locator('text=Зроби резервну копію').count(), 'backup reminder after first workout');
  await page.screenshot({ path: 'shots/16-home-backup.png' });
  const A = await dump(page);
  assert.equal(A.sessions.length, 1); assert.ok(A.sessions[0].finishedAt);
  assert.deepEqual(A.sessions[0].entries.find((e) => e.exerciseId === 'treadmill_incline').cardio, { min: 15, km: 1.5, inclinePct: 8 });
  // копія (у headless немає Web Share → запасний шлях: завантаження)
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-backup'); await page.waitForTimeout(300);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-backup')]);
  const file = '/home/claude/tests/' + dl.suggestedFilename(); await dl.saveAs(file);
  console.log('backup file', dl.suggestedFilename(), fs.statSync(file).size, 'bytes');
  assert.ok(/^pidkhid-backup-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()));
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(bk.app, 'pidkhid'); assert.equal(bk.schemaVersion, 1); assert.equal(bk.sessions.length, 1);
  // скидання
  await page.click('.sheet .btn.danger:has-text("Скинути всі дані")'); await page.waitForSelector('.sheet input[placeholder="СКИНУТИ"]');
  assert.ok(await page.locator('.sheet .btn.danger:has-text("Скинути назавжди")').isDisabled());
  await page.fill('.sheet input[placeholder="СКИНУТИ"]', 'скинути');
  await page.click('.sheet .btn.danger:has-text("Скинути назавжди")');
  await page.waitForSelector('#onb');
  let R = await dump(page);
  assert.equal(R.sessions.length, 0); assert.equal(R.programs.length, 1); assert.ok(!R.meta.onboarded); assert.equal(R.snapshots.length, 1);
  assert.ok(!R.exercises.some((e) => e.id.startsWith('custom_')));
  await onboard(page, 'C');
  // зіпсовані файли
  const tryFile = async (name, content, expect) => {
    fs.writeFileSync('/home/claude/tests/' + name, content);
    await page.click('#hdr .icon-btn'); await page.waitForSelector('#restore-file', { state: 'attached' });
    await page.setInputFiles('#restore-file', '/home/claude/tests/' + name); await page.waitForTimeout(600);
    await page.waitForSelector('.sheet:has-text("' + expect + '")');
    console.log('  bad file', name, '→', (await page.locator('.sheet p >> nth=0').innerText()).slice(0, 110));
    await page.click('.sheet-head .icon-btn');
  };
  await tryFile('bad1.json', 'не json', 'пошкоджений');
  await tryFile('bad2.json', JSON.stringify({ app: 'other' }), 'не резервна копія');
  await tryFile('bad3.json', JSON.stringify(Object.assign({}, bk, { schemaVersion: 2 })), 'новішою версією');
  const evil = JSON.parse(JSON.stringify(bk)); evil.sessions[0].entries[0].sets[0].kg = 'DROP'; 
  await tryFile('bad4.json', JSON.stringify(evil), 'некоректне число');
  const evil2 = JSON.parse(JSON.stringify(bk)); evil2.exercises.push({ id: 'BAD ID!', name: 'x' });
  await tryFile('bad5.json', JSON.stringify(evil2), 'некоректний id');
  const evil3 = JSON.parse(JSON.stringify(bk)); evil3.sessions.push(evil3.sessions[0]);
  await tryFile('bad6.json', JSON.stringify(evil3), 'повторюється');
  R = await dump(page); assert.equal(R.sessions.length, 0, 'bad files changed nothing');
  // файл із зайвими полями і __proto__: приймається, зайве відкидається
  const odd = JSON.parse(JSON.stringify(bk)); odd.sessions[0].hack = '<script>'; odd.exercises[0].evil = { a: 1 };
  const oddTxt = JSON.stringify(odd).replace('"app":"pidkhid"', '"app":"pidkhid","__proto__":{"polluted":true}');
  fs.writeFileSync('/home/claude/tests/odd.json', oddTxt);
  // відновлення
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#restore-file', { state: 'attached' });
  await page.setInputFiles('#restore-file', '/home/claude/tests/odd.json');
  await page.waitForSelector('#btn-restore-go'); await page.waitForTimeout(600); await page.screenshot({ path: 'shots/17-restore-preview.png' });
  await page.click('#btn-restore-go'); await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(300);
  const B = await dump(page);
  const norm = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(norm(B.sessions), norm(A.sessions), 'sessions identical');
  assert.deepEqual(norm(B.programs), norm(A.programs), 'programs identical');
  const byId = (a, b) => a.id.localeCompare(b.id);
  assert.deepEqual(norm(B.exercises).sort(byId), norm(A.exercises).sort(byId), 'exercises identical');
  assert.deepEqual(B.meta.profile, A.meta.profile);
  assert.equal(B.meta.queueStart, 'B'); assert.equal(B.meta.onboarded, true); assert.equal(B.meta.createdAt, A.meta.createdAt);
  assert.equal(B.snapshots.length, 2);
  assert.ok(!('hack' in B.sessions[0])); assert.equal(await page.evaluate(() => ({}).polluted), undefined);
  assert.equal(await page.locator('.big-title').innerText(), 'День C'); // після B за чергою B→C→A
  // автознімок: повернутися до стану «порожньо після скидання + онбординг C»
  await page.click('#hdr .icon-btn'); await page.waitForSelector('.sheet .li'); await page.screenshot({ path: 'shots/18-settings-snapshots.png' });
  await page.click('.sheet .li >> nth=0'); await page.waitForSelector('#btn-restore-go'); await page.click('#btn-restore-go');
  await page.waitForSelector('.sheet', { state: 'detached' }); await page.waitForTimeout(300);
  const C = await dump(page); assert.equal(C.sessions.length, 0); assert.equal(C.meta.queueStart, 'C'); assert.equal(C.snapshots.length, 3);
  assert.equal(dialogs, 0, 'no alert executed'); assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T3 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
