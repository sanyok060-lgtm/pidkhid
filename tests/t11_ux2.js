// Повторна UX-перевірка: смуга чернетки над таб-баром, «Повернути» після збереження, нагадування на головній, суперсет без розминки,
// «Додати вправу» з позначкою, каталог тримає пошук, імпорт тексту без програми, об'єднання з поверненням
const { launch, onboard, dump, BASE } = require('./lib');
const assert = require('assert');
(async () => {
  const { browser, page, errors } = await launch({ sw: false });
  await page.goto(BASE); await onboard(page, 'A');
  const tab = (t) => page.click(`#tabbar button[data-tab="${t}"]`);
  const row = (name) => `.editrow:has(.tx b:text-is("${name}"))`;
  await tab('program'); await page.click('#btn-edit-program');
  // смуга стоїть прямо над таб-баром
  const geo = await page.evaluate(() => { const e = document.querySelector('.editbar').getBoundingClientRect(), t = document.getElementById('tabbar').getBoundingClientRect(); return { barBottom: e.bottom, tabTop: t.top, barTop: e.top }; });
  console.log('editbar', JSON.stringify(geo));
  assert.ok(geo.tabTop - geo.barBottom >= 4 && geo.tabTop - geo.barBottom <= 14, 'bar sits right above the tab bar');
  // стрілки під смугою не ховаються: прокрутка до кінця — останній рядок над смугою
  await page.evaluate(() => { document.getElementById('scroller').scrollTop = 1e6; }); await page.waitForTimeout(150);
  const last = await page.evaluate(() => { const r = Array.from(document.querySelectorAll('.editrow')).pop().getBoundingClientRect(), b = document.querySelector('.editbar').getBoundingClientRect(); return r.bottom <= b.top; });
  assert.ok(last, 'last row is above the bar at the end of the list');
  await page.screenshot({ path: 'shots/x1-editbar.png' });
  // «Додати вправу» показує «вже є в цьому дні»
  await page.click('.card:has(.eyebrow:has-text("День A")) .btn:has-text("Додати вправу")'); await page.waitForSelector('.sheet .li');
  assert.ok((await page.locator('.sheet .li:has-text("Жим штанги лежачи")').innerText()).includes('вже є в цьому дні'));
  await page.click('.sheet-head .icon-btn');
  // суперсет не пропонується з розминкою
  await page.evaluate(() => { document.getElementById('scroller').scrollTop = 0; });
  await page.click(row('Жим штанги лежачи') + ' .tx'); await page.waitForSelector('#btn-slot-done');
  assert.ok(!(await page.locator('.sheet').innerText()).includes('Разом із попередньою'), 'no superset with the warm-up');
  await page.click('.sheet .stp >> nth=0 >> button >> nth=0'); await page.click('#btn-slot-done');
  // збереження → «Повернути» повертає чернетку й попередню версію
  await page.click('#btn-save-bar'); await page.waitForSelector('#btn-edit-program');
  assert.equal((await dump(page)).programs.length, 2);
  await page.click('.toast button:has-text("Повернути")'); await page.waitForSelector('#btn-save-program'); await page.waitForTimeout(300);
  let d = await dump(page); assert.equal(d.programs.length, 1); assert.equal(d.programs[0].active, true);
  assert.ok((await page.locator(row('Жим штанги лежачи') + ' small').innerText()).startsWith('3 ×'), 'draft is back');
  // головна: нагадування над карткою дня
  await tab('train'); await page.waitForSelector('#btn-to-draft');
  const order = await page.evaluate(() => { const a = document.getElementById('btn-to-draft').getBoundingClientRect().top, b = document.getElementById('btn-start').getBoundingClientRect().top; return a < b; });
  assert.ok(order, 'draft notice is above the start button');
  await page.screenshot({ path: 'shots/x2-home-draft.png' });
  await tab('program'); await page.click('#btn-save-bar'); await page.waitForSelector('#btn-edit-program'); await page.waitForTimeout(7200);
  // версії: однаковий підрахунок і зрозуміла назва
  await page.click('#btn-versions'); await page.waitForSelector('.sheet .li');
  const v2t = await page.locator('.sheet .li:has-text("Версія 2")').innerText();
  console.log('  version 2:', v2t.replace(/\n/g, ' | '));
  assert.ok(v2t.includes('мої зміни до версії 1') && v2t.includes('змінено 1 проти версії 1'));
  await page.click('.sheet-foot .btn');
  // імпорт: текст без програми
  await page.click('#btn-import'); await page.evaluate(() => { const ta = document.getElementById('import-text'); ta.value = 'Ось {приклад} тексту'; });
  await page.click('#btn-import-check'); await page.waitForSelector('.sheet .errline');
  const t = await page.locator('.sheet').innerText();
  assert.ok(t.includes('Програми не знайдено') && t.includes('немає програми') && !t.includes('Скопіювати помилки'), t.slice(0, 300));
  await page.click('#btn-errors-ok'); await page.click('.sheet-head .icon-btn');
  // каталог тримає пошук після «Готово» у вправі; об'єднання можна повернути
  await page.click('#btn-catalog'); await page.fill('.sheet input', 'сміт'); await page.click('.sheet .li >> nth=0'); await page.waitForSelector('#btn-ex-done');
  await page.click('#btn-ex-done'); await page.waitForSelector('.sheet input');
  assert.equal(await page.locator('.sheet input').inputValue(), 'сміт', 'search kept');
  await page.click('.sheet .li >> nth=0'); await page.click('#btn-merge'); await page.fill('.sheet input', 'жим штанги лежачи'); await page.click('.sheet .li >> nth=0'); await page.click('#btn-merge-go'); await page.waitForTimeout(300);
  assert.equal((await dump(page)).exercises.find((e) => e.id === 'bench_smith').mergedInto, 'bench_bb');
  await page.click('.toast button:has-text("Повернути")'); await page.waitForTimeout(400);
  d = await dump(page); const sm = d.exercises.find((e) => e.id === 'bench_smith'), bb = d.exercises.find((e) => e.id === 'bench_bb');
  assert.equal(sm.mergedInto, null); assert.equal(sm.archived, false); assert.ok(!(bb.aliases || []).includes('Жим лежачи в Сміті'));
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close(); console.log('T11 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
