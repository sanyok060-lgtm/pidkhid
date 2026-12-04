const { tap, launch, onboard, dump, BASE } = require('./lib');
const assert = require('assert');
(async () => {
  // 1) таймер: годинник під контролем
  let { browser, page, errors } = await launch({ sw: false, clock: true });
  await page.clock.install({ time: new Date('2026-12-05T09:00:00') });
  const click = async (sel, ms = 700) => { await page.click(sel); await page.clock.runFor(ms); };
  await page.goto(BASE);
  await page.waitForSelector('#onb'); await page.clock.runFor(500);
  for (let i = 0; i < 3; i++) await click('#onb-next', 500);
  await click('#onb-done', 600); await page.waitForSelector('#onb', { state: 'detached' }); await page.clock.runFor(600);
  await click('#btn-start', 700);
  await page.waitForSelector('#dock:not(.hidden)');
  // без таймера на його місці кнопка ручного запуску
  assert.ok((await page.locator('.timer.idle').innerText()).includes('1:30'));
  await click('.rir:has-text("4+")', 500);
  assert.equal(await page.locator('.timer .t span').innerText(), '1:30');
  await page.clock.runFor(29500);
  assert.equal(await page.locator('.timer .t span').innerText(), '1:00');
  // згортання на 45 с: після повернення час правильний
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.fastForward(45000);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(300);
  console.log('after 45 s hidden:', await page.locator('.timer .t span').innerText());
  assert.equal(await page.locator('.timer .t span').innerText(), '0:15');
  await click('.timer .btn >> text="+30 с"', 300);
  assert.ok(['0:44', '0:45'].includes(await page.locator('.timer .t span').innerText()));
  await click('.timer .btn >> text="−30 с"', 300);
  assert.ok(['0:14', '0:15'].includes(await page.locator('.timer .t span').innerText()));
  await click('.timer .btn >> text="−30 с"', 300); // не нижче 5 с
  console.log('−30 with 14 s left →', await page.locator('.timer .t span').innerText());
  assert.ok(['0:06', '0:05', '0:04'].includes(await page.locator('.timer .t span').innerText()));
  await page.clock.runFor(7000);
  assert.ok((await page.locator('.timer').getAttribute('class')).includes('over'));
  await page.screenshot({ path: 'shots/22-timer-over.png' });
  await click('.timer .skip', 600); // «Готово»
  assert.ok(await page.locator('.timer.idle').count());
  // «Досить» посеред відпочинку можна повернути
  await click('.timer.idle', 300);
  await page.clock.runFor(10000);
  await click('.timer .skip', 600);
  assert.ok((await page.locator('.notice').innerText()).includes('Відпочинок пропущено'));
  await click('.notice button', 300);
  console.log('rest restored:', await page.locator('.timer .t span').innerText());
  assert.ok(/^1:(1\d|20)$/.test(await page.locator('.timer .t span').innerText()));
  // закрився застосунок посеред відпочинку, минуло 4,5 хв
  await click('.ex:has(.ex-name:text-is("Жим штанги лежачи"))', 700);
  await click('.rir >> text="3"', 300);
  await page.clock.fastForward(270000);
  await page.reload(); await page.waitForSelector('#dock:not(.hidden)'); await page.clock.runFor(700);
  console.log('after relaunch +4,5 min:', await page.locator('.timer .t span').innerText(), '| active:', await page.locator('.ex.active .ex-name').innerText(), await page.locator('.ex.active .ex-count').innerText());
  assert.ok((await page.locator('.timer').getAttribute('class')).includes('over'));
  await click('.timer .skip', 700);
  await click('.ex:has(.ex-name:text-is("Жим штанги лежачи"))', 700);
  // подвійний тап: другий запис ігнорується
  await page.click('.rir >> text="2"'); await page.click('.rir >> text="2"'); await page.clock.runFor(300);
  let d = await dump(page);
  assert.equal(d.sessions[0].entries[1].sets.length, 2, 'double tap logs once');
  // розминковий підхід окремою шторкою
  await page.clock.runFor(700);
  await click('.ex.active .btn.small', 600);
  assert.equal(await page.locator('.sheet .stp >> nth=0 >> input').inputValue(), '30');
  await click('.sheet .btn.primary', 700);
  d = await dump(page);
  const bench = d.sessions[0].entries[1].sets; assert.equal(bench[bench.length - 1].kind, 'warmup'); assert.equal(bench[bench.length - 1].kg, 30);
  // подвійний тап по «Завершити» не має нічого видаляти
  await page.click('#hdr .btn'); await page.mouse.click(196, 780); await page.mouse.click(196, 740); await page.clock.runFor(700);
  d = await dump(page); assert.equal(d.sessions.length, 1, 'session still there after stray taps'); assert.ok(!d.meta.trash);
  await page.screenshot({ path: 'shots/09-finish.png' });
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close();

  // 2) Wake Lock: відмова без дотику → попередження і повтор із кожним дотиком; відео — лише запасна спроба
  ({ browser, page, errors } = await launch({ sw: false }));
  await page.addInitScript(() => {
    window.__wl = 0; window.__allow = false; window.__vp = 0;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl++; if (!window.__allow) return Promise.reject(new DOMException('no activation', 'NotAllowedError')); const l = new EventTarget(); l.released = false; l.release = () => { l.released = true; l.dispatchEvent(new Event('release')); return Promise.resolve(); }; return Promise.resolve(l); } } });
    const orig = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__vp++; return orig.call(this); };
  });
  await page.goto(BASE); await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)'); await page.waitForTimeout(500);
  let st = await page.evaluate(() => ({ wl: window.__wl, vp: window.__vp, note: !!document.querySelector('#awake-box .awake'), loop: document.querySelector('video') && document.querySelector('video').loop }));
  console.log('wake lock denied →', st);
  assert.ok(st.wl >= 1); assert.equal(st.note, true, 'warning shown while there is no real wake lock'); assert.ok(st.vp >= 1); assert.equal(st.loop, false);
  await page.screenshot({ path: 'shots/23-awake-note.png' });
  // кожен дотик повторює запит
  const before = st.wl;
  await tap(page, '.rir:has-text("4+")');
  st = await page.evaluate(() => ({ wl: window.__wl, note: !!document.querySelector('#awake-box .awake') }));
  assert.ok(st.wl > before, 'retried on touch'); assert.equal(st.note, true);
  await page.evaluate(() => { window.__allow = true; });
  await tap(page, '.rir:has-text("4+")'); await page.waitForTimeout(300);
  st = await page.evaluate(() => ({ note: !!document.querySelector('#awake-box .awake'), paused: document.querySelector('video').paused }));
  console.log('wake lock granted after a touch →', st); assert.equal(st.note, false); assert.equal(st.paused, true);
  // після перезапуску посеред тренування: без дотику відмова, після дотику — є
  await page.evaluate(() => { window.__allow = false; });
  await page.reload(); await page.waitForSelector('#dock:not(.hidden)'); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => !!document.querySelector('#awake-box .awake')), true);
  await page.evaluate(() => { window.__allow = true; });
  await page.click('.ex.active .ex-name'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => !!document.querySelector('#awake-box .awake')), false);
  assert.equal(errors.length, 0, errors.join('\n'));
  await browser.close();

  // 3) з'єднання з базою обірвалось посеред тренування → застосунок відкриває базу заново, нічого не губиться
  ({ browser, page, errors } = await launch({ sw: false }));
  await page.addInitScript(() => {
    window.__dbs = []; const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) { const rq = open.apply(this, a); rq.addEventListener('success', () => { if (a[0] === 'pidkhid') window.__dbs.push(rq.result); }); return rq; };
  });
  await page.goto(BASE); await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir:has-text("4+")');
  const n0 = await page.evaluate(() => { const n = window.__dbs.length; window.__dbs.forEach((d) => d.close()); return n; }); // імітація: система закрила з'єднання
  await tap(page, '.rir:has-text("4+")'); await tap(page, '.rir >> text="3"'); await tap(page, '.rir >> text="3"');
  await page.click('#hdr .btn'); await page.click('#btn-finish'); await page.waitForSelector('#tabbar:not(.hidden)'); await page.waitForTimeout(400);
  const n1 = await page.evaluate(() => window.__dbs.length);
  await page.reload(); await page.waitForSelector('#btn-start');
  d = await dump(page);
  console.log('db reopened:', n0, '→', n1, '| sets after relaunch:', d.sessions[0].entries.map((e) => e.sets.length).slice(0, 3), 'finished:', !!d.sessions[0].finishedAt);
  assert.ok(n1 > n0); assert.equal(d.sessions[0].entries[0].sets.length, 2); assert.equal(d.sessions[0].entries[1].sets.length, 2); assert.ok(d.sessions[0].finishedAt);
  assert.equal(await page.evaluate(() => localStorage.getItem('pidkhid-journal')), null);
  await browser.close();

  // 4) база не відповідає взагалі → тренування їде в журнал і повертається після перезапуску
  ({ browser, page, errors } = await launch({ sw: false }));
  await page.addInitScript(() => { window.__dead = false; const tr = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (...a) { if (window.__dead) throw new DOMException('Connection to Indexed Database server lost', 'UnknownError'); return tr.apply(this, a); }; });
  await page.goto(BASE); await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir:has-text("4+")');
  await page.evaluate(() => { window.__dead = true; });
  await tap(page, '.rir:has-text("4+")'); await tap(page, '.rir >> text="3"');
  await page.waitForTimeout(300);
  const warn = await page.locator('.toast.err').count();
  const j = await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('pidkhid-journal') || '{}'); return Object.values(all)[0] || null; });
  console.log('dead db → warning shown:', !!warn, '| journal sets:', j && j.entries.map((e) => e.sets.length).slice(0, 2));
  assert.ok(warn); assert.deepEqual(j.entries.map((e) => e.sets.length).slice(0, 2), [2, 1]);
  await page.reload(); await page.waitForSelector('#dock:not(.hidden)'); await page.waitForTimeout(300); // після перезапуску база жива (addInitScript скидає прапорець)
  d = await dump(page);
  assert.deepEqual(d.sessions[0].entries.map((e) => e.sets.length).slice(0, 2), [2, 1], 'journal flushed into the database');
  assert.equal(await page.evaluate(() => localStorage.getItem('pidkhid-journal')), null);
  await browser.close();

  // 5) база зависла (нічого не відповідає): підходи вже в журналі, після тайм-ауту — попередження
  ({ browser, page, errors } = await launch({ sw: false }));
  await page.addInitScript(() => { window.__hang = false; const tr = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (...a) { const t = tr.apply(this, a); if (window.__hang) { Object.defineProperty(t, 'oncomplete', { set() {}, get() { return null; } }); Object.defineProperty(t, 'onerror', { set() {}, get() { return null; } }); Object.defineProperty(t, 'onabort', { set() {}, get() { return null; } }); } return t; };
    const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { const rq = open.apply(this, a); if (window.__hang) { Object.defineProperty(rq, 'onsuccess', { set() {}, get() { return null; } }); Object.defineProperty(rq, 'onerror', { set() {}, get() { return null; } }); } return rq; }; });
  await page.goto(BASE); await onboard(page, 'A');
  await page.click('#btn-start'); await page.waitForSelector('#dock:not(.hidden)');
  await tap(page, '.rir:has-text("4+")');
  await page.evaluate(() => { window.__hang = true; });
  await tap(page, '.rir:has-text("4+")'); await tap(page, '.rir >> text="3"');
  const j2 = await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('pidkhid-journal') || '{}'); return Object.values(all)[0] || null; });
  assert.deepEqual(j2.entries.map((e) => e.sets.length).slice(0, 2), [2, 1], 'journal written before the database answers');
  await page.waitForSelector('.toast.err', { timeout: 20000 });
  console.log('hung db → journal first, warning after timeout:', await page.locator('.toast.err').innerText());
  await page.reload(); await page.waitForSelector('#dock:not(.hidden)'); await page.waitForTimeout(300);
  d = await dump(page);
  assert.deepEqual(d.sessions[0].entries.map((e) => e.sets.length).slice(0, 2), [2, 1]);
  assert.equal(await page.evaluate(() => localStorage.getItem('pidkhid-journal')), null);
  await browser.close();
  console.log('T5 OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
