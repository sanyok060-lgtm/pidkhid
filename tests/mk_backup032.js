// Готує /home/claude/tests/pidkhid-backup-2026-12-03.json — резервну копію, зроблену збіркою 0.3.2 (для t8 і t13).
// Потрібно: /home/claude/old032/ (git archive 29978cd) і сервер site2 на 8766.
const { tap, launch, onboard } = require('./lib');
const fs = require('fs');
const BASE2 = 'http://127.0.0.1:8766/pidkhid/', ROOT = '/home/claude/site2/pidkhid/', OLD = '/home/claude/old032/';
(async () => {
  for (const f of ['sw.js', 'index.html']) fs.copyFileSync(OLD + f, ROOT + f);
  const { browser, page } = await launch({ sw: false });
  await page.goto(BASE2); await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir >> text="2"'); await tap(page, '.rir >> text="2"');
  await page.click('.ex:has(.ex-name:text-is("Жим штанги лежачи"))'); await tap(page, '.rir >> text="2"'); await tap(page, '.okbtn');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)');
  await page.click('#hdr .icon-btn'); await page.waitForSelector('#btn-backup'); await page.waitForTimeout(500);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-backup')]);
  await dl.saveAs('/home/claude/tests/pidkhid-backup-2026-12-03.json');
  const o = JSON.parse(fs.readFileSync('/home/claude/tests/pidkhid-backup-2026-12-03.json', 'utf8'));
  console.log('backup 0.3.2:', o.appVersion, 'sessions', o.sessions.length);
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
