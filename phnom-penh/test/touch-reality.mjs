// The reality layer on the built page: node test/touch-reality.mjs [outDir]
// The river card against the stored DHRW payload (data/river.json), reading and forecast told apart, a day with no
// bulletin, an old record, the live copy arriving / failing / malformed, the evidence behind a tag, and links to one view.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
import { pairs, score, addDays } from '../src/kernels/river.js';
const out = process.argv[2] || 'test/results/touch/reality'; mkdirSync(out, { recursive: true });
const RJ = JSON.parse(readFileSync(new URL('../data/river.json', import.meta.url), 'utf8')), C = '033401';
const LATEST = Object.keys(RJ.bulletins).sort().pop(), ST = RJ.bulletins[LATEST].stations.find(s => s.code === C);
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const R = [], errs = [], outside = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
// the page is opened as if it were the day after the stored record, unless a check says otherwise
const NOW = Date.parse(LATEST + 'T05:00:00Z');
async function open(q = '?lang=en&nocoach', { vp = { width: 390, height: 844 }, touch = true, live = 404, now = NOW, reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch && vp.width < 900, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(u); });
  await page.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, now);
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => (typeof live === 'function' ? live(r) : r.fulfill({ status: live, body: 'x' })));
  await page.route(/api\.mapbox\.com|events\.mapbox/, r => r.abort());
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  return { ctx, page };
}
const txt = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const setDay = (page, d) => page.evaluate(d => { const r = __touch.river(), i = document.querySelector('#rv-day'); i.value = String(Math.round((Date.parse(d) - Date.parse(r.first)) / 864e5)); i.dispatchEvent(new Event('input', { bubbles: true })); }, d);
const m2 = v => v.toFixed(2);

// ---------- first screen, an ordinary dry day ----------
{
  const { ctx, page } = await open();
  const g = await page.evaluate(() => { const e = document.querySelector('.lbl.gauge'); const r = e.getBoundingClientRect(); return { t: e.textContent, shown: e.style.display !== 'none', x: r.left + r.width / 2, y: r.top + r.height / 2, right: r.right, kind: e.dataset.kind }; });
  check('map: the gauge label carries the stored reading', g.shown && g.t.includes(m2(ST.level)) && g.kind === 'measured', g.t);
  check('map: the gauge label is whole on a 390 px screen', g.right <= 390 - 60, `right edge ${Math.round(g.right)}`);
  const alerts = await page.evaluate(() => [...document.querySelectorAll('#alerts .al')].map(a => a.textContent));
  check('first screen: no river alert on a river 6.90 m under its alarm level', !alerts.some(a => /river|Chaktomuk|flood/i.test(a)), alerts.join(' | '));
  await page.touchscreen.tap(g.x, g.y); await page.waitForTimeout(700);
  check('tap the gauge label: the river card opens', await page.evaluate(() => __S.sel && __S.sel.kind) === 'river');
  check('card: the reading equals the payload', await txt(page, '#rv-v') === m2(ST.level), await txt(page, '#rv-v'));
  // 1 Dec: the river is one part of the Water card; its own tags and numbers are read from that part (#sec-river)
  check('card: the reading is tagged Measured', await txt(page, '#sec-river .sub .ev') === 'Measured');
  check('card: metres under the alarm level worked out from the payload', (await txt(page, '#sec-river .big .cat')).includes(m2(ST.alarm - ST.level)), await txt(page, '#sec-river .big .cat'));
  check('card: saved copy named with its date when the live copy is not there', /Saved copy of 30 Nov 2026/.test(await txt(page, '#rv-state')), await txt(page, '#rv-state'));
  await page.screenshot({ path: `${out}/t-river.png` });

  // reading and forecast told apart on the day slider
  const lastFc = ST.forecast[ST.forecast.length - 1];
  await setDay(page, lastFc.valid);
  let o = await page.evaluate(() => { const e = document.querySelector('#rv-day-o'); return { t: e.textContent, k: e.dataset.kind }; });
  check(`day slider at ${lastFc.valid}: ${m2(lastFc.level)} m is a forecast with its issue day`, o.k === 'fc' && o.t.includes('forecast ' + m2(lastFc.level)) && o.t.includes('made 30 Nov') && !/measured/.test(o.t), o.t);
  check('header still shows the last reading while a forecast day is selected', await txt(page, '#rv-v') === m2(ST.level));
  const kinds = await page.evaluate(() => { const r = __touch.river(), out = {}; for (let d = r.first; d <= '2026-12-03'; d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)) out[d] = r.levelOn(d); return out; });
  const wrong = Object.entries(kinds).filter(([d, k]) => { const b = RJ.bulletins[d], s = b && b.stations.find(x => x.code === C); return d <= LATEST ? (s && s.level !== null ? !(k.kind === 'obs' && k.level === s.level) : k.kind !== 'none') : k.kind !== 'fc'; });
  check('every day on the slider: a stored reading, a forecast after the last reading, or nothing', wrong.length === 0, `${Object.keys(kinds).length} days${wrong.length ? ', wrong: ' + wrong.map(x => x[0]).join(' ') : ''}`);
  const gap = Object.keys(RJ.missing || {})[0];
  if (gap) { await setDay(page, gap); o = await page.evaluate(() => { const e = document.querySelector('#rv-day-o'); return { t: e.textContent, k: e.dataset.kind }; }); check(`a day without a bulletin (${gap}) says so and shows no number`, o.k === 'none' && /no bulletin/.test(o.t) && !/\d\.\d\d m/.test(o.t), o.t); }
  // what was known on a past day
  await setDay(page, '2026-11-10');
  check('a past day: the card says what was known then', /As known on 10 Nov 2026/.test(await txt(page, '#rv-known')), await txt(page, '#rv-known'));
  const want10 = score(pairs(RJ.bulletins, C, '2026-11-10')), got10 = await page.evaluate(() => [...document.querySelectorAll('.rv-t tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent)));
  const cm = v => `${(v * 100).toFixed(v < 0.0995 ? 1 : 0)} cm`;
  check('a past day: the scores use only bulletins up to that day', JSON.stringify(got10) === JSON.stringify(['official', 'trend', 'persistence'].map(k => want10.map(L => cm(L[k].mae)))), JSON.stringify(got10));
  await setDay(page, LATEST);
  const want = score(pairs(RJ.bulletins, C)), got = await page.evaluate(() => [...document.querySelectorAll('.rv-t tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent)));
  check('scores on the page equal the kernel on the stored payload', JSON.stringify(got) === JSON.stringify(['official', 'trend', 'persistence'].map(k => want.map(L => cm(L[k].mae)))), JSON.stringify(got));
  const others = await page.evaluate(() => [...document.querySelectorAll('#rv-others > div')].map(d => d.querySelector('b').textContent));
  check('other gauges: seven rows, each its own stored reading', JSON.stringify(others) === JSON.stringify(RJ.bulletins[LATEST].stations.map(s => m2(s.level) + ' m')), others.join(' '));

  // evidence: one tap to the source, then the record, then the file check
  await page.locator('#sec-river .sub .ev').tap(); await page.waitForTimeout(150);
  const ev = await page.evaluate(() => { const b = document.querySelector('.ev-box'); return b ? { text: b.textContent, href: b.querySelector('a.ev-src') && b.querySelector('a.ev-src').href, rec: b.querySelector('.ev-more pre') && b.querySelector('.ev-more pre').textContent, hash: b.querySelectorAll('.ev-more pre')[1] && b.querySelectorAll('.ev-more pre')[1].textContent } : null; });
  check('evidence: one tap gives who, when, unit and the source link', ev && ev.href === 'https://www.dhrw-cam.org/bulletintbl.php' && /Department of Hydrology and River Works/.test(ev.text) && /the day, not the hour/.test(ev.text) && /1\.02 m below mean sea level/.test(ev.text), ev && ev.href);
  const rec = ev && ev.rec ? JSON.parse(ev.rec) : null;
  check('evidence: the record is an observation with no invented hour', rec && rec.type === 'observed' && rec.value === ST.level && rec.measured_at === null && rec.valid_start === LATEST && rec.license === null, rec && rec.id);
  check('evidence: the file check is the stored SHA-256 of the fetched page', ev && ev.hash === RJ.bulletins[LATEST].raw_hash, ev && ev.hash && ev.hash.slice(0, 16));
  await page.evaluate(() => document.querySelector('[data-ev="rv-fc"]').click()); await page.waitForTimeout(100);
  const fr = await page.evaluate(() => JSON.parse(document.querySelector('.ev-box .ev-more pre').textContent));
  check('evidence: forecasts are records of type forecast with issue day and lead', fr.length === 3 && fr.every(r => r.type === 'forecast' && r.issued_at === LATEST) && fr[2].value === lastFc.level && fr[2].lead_days === 3, fr.map(r => r.value).join(' '));
  check('one evidence box at a time', await page.evaluate(() => document.querySelectorAll('.ev-box').length) === 1);
  await page.evaluate(() => { document.getElementById('card').scrollTop = 0; }); await page.screenshot({ path: `${out}/t-evidence.png` });
  // keyboard
  await page.evaluate(() => { document.querySelectorAll('.ev-box').forEach(x => x.remove()); document.querySelector('#rv-day').focus(); });
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(80);
  check('keyboard: the day slider moves a day at a time', (await page.evaluate(() => __touch.river().day)) === addDays(LATEST, -1));
  await page.evaluate(() => document.querySelector('#sec-river .sub .ev').focus()); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  check('keyboard: Enter on a tag opens its evidence', await page.evaluate(() => !!document.querySelector('.ev-box')));
  await ctx.close();
}

// ---------- tap the river itself; the water card's river row ----------
{
  const { ctx, page } = await open();
  const p = await page.evaluate(() => { const g = document.querySelector('.lbl.gauge').getBoundingClientRect(); const w = __world, r = document.getElementById('world').getBoundingClientRect(); let best = null; for (let y = 150; y < 700; y += 12) for (let x = 20; x < 370; x += 12) { if (y > g.top - 30 && y < g.bottom + 30) continue; const q = w.pickGround(x, y); if (!q) continue; const e = document.elementFromPoint(x, y); if (e && e.id === 'world' && __touch.isRiver(q.x, q.y)) { best = { x, y }; } } return best; });
  if (p) { await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(600); }
  check('tap the river on the map: the river card opens', p && await page.evaluate(() => __S.sel && __S.sel.kind) === 'river', p ? `${p.x},${p.y}` : 'no river point found on screen');
  await page.evaluate(() => { __touch.close(); __touch.open({ kind: 'water' }); }); await page.waitForTimeout(300);
  const want27 = RJ.bulletins['2026-11-27'].stations.find(s => s.code === C).level, want28 = RJ.bulletins['2026-11-28'].stations.find(s => s.code === C).level;
  check('water card on Fri 27 Nov: the river row is that day’s DHRW reading, tagged Measured', (await txt(page, '#river-v')).startsWith(`${m2(want27)} m · 27 Nov`) && await txt(page, '#river-row .ev') === 'Measured', await txt(page, '#river-v'));
  await page.evaluate(() => __touch.setTime(1440 - 900 + 12 * 60)); await page.waitForTimeout(200);
  check('water card on Sat 28 Nov: the row follows the time bar', (await txt(page, '#river-v')).startsWith(`${m2(want28)} m · 28 Nov`), await txt(page, '#river-v'));
  const tags = await page.evaluate(() => [...document.querySelectorAll('#card-body .ev')].map(e => e.textContent));
  check('water card: kerb water Simulated, the rise slider What if', tags.includes('Simulated') && tags.includes('What if'), tags.join(' · '));
  await page.locator('#river-row b').tap(); await page.waitForTimeout(500);
  check('the river row opens the river card', await page.evaluate(() => __S.sel && __S.sel.kind) === 'river');
  await ctx.close();
}

// ---------- an old record says so, and raises nothing ----------
{
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { now: NOW + 5 * 864e5 });
  check('five days after the record: the tag reads No recent data', await txt(page, '#sec-river .sub .ev') === 'No recent data', await txt(page, '#sec-river .sub .ev'));
  check('five days after: the last reading and its age stay on the card', await txt(page, '#rv-v') === m2(ST.level) && /Last reading 5 days ago/.test(await txt(page, '#rv-facts')), await txt(page, '#rv-facts'));
  const g = await page.evaluate(() => { const e = document.querySelector('.lbl.gauge'); return { t: e.textContent, k: e.dataset.kind }; });
  check('five days after: the map label carries the date and the no-data look', g.k === 'none' && /30 Nov/.test(g.t), g.t);
  check('five days after: no alert appears because the feed went quiet', !(await page.evaluate(() => [...document.querySelectorAll('#alerts .al')].map(a => a.textContent))).some(a => /river|Chaktomuk/i.test(a)));
  await ctx.close();
}

// ---------- the live copy: arriving, failing, malformed ----------
{
  const next = addDays(LATEST, 1), nb = structuredClone(RJ.bulletins[LATEST]); nb.observedDate = next; nb.stations.forEach(s => { s.level = Math.round((s.level - 0.05) * 100) / 100; s.forecast.forEach(f => { f.valid = addDays(f.valid, 1); }); });
  const liveOk = r => (r.request().url().endsWith('/river') ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ latest: next, checked_at: new Date(NOW + 864e5).toISOString(), ok: true, bulletins: { [next]: nb, [LATEST]: { ...RJ.bulletins[LATEST], stations: RJ.bulletins[LATEST].stations.map(s => ({ ...s, level: 9.99 })) } } }) }) : r.fulfill({ status: 404, body: 'x' }));
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { live: liveOk, now: NOW + 864e5 });
  await page.waitForFunction(() => __touch.river().latest > '2026-11-30', null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(150);
  // 2 Dec: the card was open when the newer bulletin arrived; its heading moves to it without being reopened (on the live page it kept 30 Nov)
  check('live copy with a newer day: the open card\'s heading moves to it as it arrives', await txt(page, '#rv-v') === m2(nb.stations.find(s => s.code === C).level) && /1 Dec 2026/.test(await txt(page, '#sec-river .sub')) && await page.evaluate(d => __touch.river().day === d, next), await txt(page, '#rv-v'));
  // on the real day the page asks for the newest bulletin as it opens: the Water reading under the map shows it before any card is opened,
  // and the Water card's river row shows it for today (2 Dec: both stayed on the saved copy's forecast)
  { const want = m2(nb.stations.find(s => s.code === C).level), r = await open('?lang=en&nocoach&what=today&noflow=1', { live: liveOk, now: NOW + 864e5 });
    await r.page.waitForFunction(() => __touch.river().latest > '2026-11-30', null, { timeout: 8000 }).catch(() => {}); await r.page.waitForTimeout(200);
    const chip = await txt(r.page, '#c-water'); await r.page.evaluate(() => __touch.open({ kind: 'water' })); await r.page.waitForTimeout(300);
    const row = await txt(r.page, '#river-v');
    check('live copy with a newer day, on the real day: the Water reading and the card\'s river row show it with no card opened first', chip.endsWith(want + ' m') && row.startsWith(want + ' m'), `${chip} · ${row}`);
    await r.ctx.close(); }
  await page.evaluate(() => { __touch.close(); __touch.open({ kind: 'river' }); }); await page.waitForTimeout(300);
  check('live copy with a newer day: the card moves to it', await txt(page, '#rv-v') === m2(nb.stations.find(s => s.code === C).level) && /1 Dec 2026/.test(await txt(page, '#sec-river .sub')), await txt(page, '#rv-v'));
  check('live copy: a day already in the page is not replaced by a different version', await page.evaluate(d => __touch.river().reading(d), LATEST) === ST.level);
  check('live copy: the card says when it was checked', /^Checked /.test(await txt(page, '#rv-state')), await txt(page, '#rv-state'));
  check('live copy: the forecast issued on 30 Nov is still there beside the reading that came', await page.evaluate(() => { const r = __touch.river(); return r.levelOn('2026-12-01').kind; }) === 'obs' && RJ.bulletins[LATEST].stations.find(s => s.code === C).forecast[0].level === ST.forecast[0].level);
  await ctx.close();
  for (const [name, live] of [['HTTP 500', 500], ['rate limited (429)', 429], ['denied (403)', 403], ['not JSON', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '<html>oops' })], ['JSON without bulletins', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })], ['bulletin with nulls and a wrong date', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ bulletins: { '2026-12-01': { observedDate: '2026-12-09', stations: [] }, '2026-12-02': null, '2026-12-03': { observedDate: '2026-12-03' } } }) })], ['network refused', r => r.abort()]]) {
    const n0 = errs.length, { ctx, page } = await open('?lang=en&nocoach&open=river', { live });
    await page.waitForTimeout(500);
    const v = await txt(page, '#rv-v'), st = await txt(page, '#rv-state'), tag = await txt(page, '#sec-river .sub .ev');
    check(`live copy ${name}: the saved reading stays, labelled as saved, no error`, v === m2(ST.level) && /Saved copy/.test(st) && tag === 'Measured' && errs.length === n0, `${v} · ${st}`);
    await ctx.close();
  }
}

// ---------- a link to one view ----------
{
  const { ctx, page } = await open();
  await page.evaluate(() => { __touch.setTime(300); __world.flyTo({ x: 900, y: -400, dist: 4200, az: 0.6, el: 0.9 }, 0); __touch.open({ kind: 'river' }); }); await page.waitForTimeout(400);
  await setDay(page, '2026-12-02'); await page.waitForTimeout(200);
  const link = await page.evaluate(() => __touch.link());
  check('link: carries time, camera, card, river day, language, record hash and date', /#v=1&m=300&c=900,-400,4200,0\.6,0\.9&k=river&w=storm&d=2026-12-02&l=en&s=[0-9a-f]{12}&r=2026-11-30$/.test(link), link.split('#')[1]);
  await page.locator('#card-share').tap(); await page.waitForTimeout(400);
  const sh = await page.evaluate(() => { const e = document.querySelector('.share-o'); return e ? { v: e.querySelector('input').value, t: e.textContent } : null; });
  check('share: the link is shown on the card with the date of the record', sh && sh.v === link && /river record of 30 Nov 2026/.test(sh.t), sh && sh.t);
  await ctx.close();
  const b = await open('?' + link.split('?')[1] || '', {}); await b.ctx.close();
  const two = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p2 = await two.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, NOW);
  await p2.route('**/arun-live.nanobotco.workers.dev/**', r => r.fulfill({ status: 404, body: 'x' }));
  await p2.goto(base + '#' + link.split('#')[1]);
  await p2.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await p2.waitForTimeout(900);
  const s2 = await p2.evaluate(() => { const c = __world.ctrl; return { m: __S.m, k: __S.sel && __S.sel.kind, d: __touch.river().day, x: c.target.x, y: -c.target.z, dist: c.dist, az: c.az, el: c.el, opening: __S.opening, tour: __S.tour, o: document.querySelector('#rv-day-o').textContent, toast: !document.getElementById('toast').hidden }; });
  check('link opened in a fresh page: same minute, card, river day; no opening, no tour, no notice', s2.m === 300 && s2.k === 'river' && s2.d === '2026-12-02' && !s2.opening && !s2.tour && !s2.toast && /forecast 3\.49/.test(s2.o), JSON.stringify([s2.m, s2.k, s2.d, s2.o]));
  check('link opened: same camera', Math.abs(s2.x - 900) < 2 && Math.abs(s2.y + 400) < 2 && Math.abs(s2.dist - 4200) < 5 && Math.abs(s2.az - 0.6) < 0.01 && Math.abs(s2.el - 0.9) < 0.01, `${s2.x.toFixed(0)},${s2.y.toFixed(0)},${s2.dist.toFixed(0)},${s2.az.toFixed(2)},${s2.el.toFixed(2)}`);
  await p2.screenshot({ path: `${out}/t-link.png` });
  await p2.goto('about:blank'); await p2.goto(base + '#' + link.split('#')[1].replace(/s=[0-9a-f]+/, 's=000000000000').replace('r=2026-11-30', 'r=2026-11-12'));
  await p2.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await p2.waitForTimeout(700);
  check('a link made with another river record: the page says which record it has', /made with the river record of 12 Nov 2026.*30 Nov 2026/.test(await p2.evaluate(() => (document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent))), await p2.evaluate(() => document.getElementById('toast').textContent));
  for (const bad of ['#v=1&m=abc&c=1,2&k=zzz&d=2026-99-99', '#v=1&k=j&i=99999', '#v=1&k=lmk&id=nowhere', '#garbage']) {
    const n0 = errs.length; await p2.goto('about:blank'); await p2.goto(base + '?lang=en&nocoach' + bad);
    await p2.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await p2.waitForTimeout(300);
    check(`malformed link ${bad}: the page opens as usual`, !(await p2.evaluate(() => window.__error)) && errs.length === n0 && (await p2.evaluate(() => __S.sel)) === null);
  }
  await two.close();
}

// ---------- three languages, reduced motion, a wide screen ----------
for (const l of ['km', 'th']) {
  const { ctx, page } = await open(`?lang=${l}&nocoach&open=river`);
  const t = await page.evaluate(() => { document.querySelector('#card-body .sub .ev').click(); return document.getElementById('card-body').textContent; });
  check(`${l}: the river card and its evidence have no empty or unfilled words`, !/\{\w+\}|undefined|NaN/.test(t) && t.includes(m2(ST.level)), t.slice(0, 40));
  await ctx.close();
}
{
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { reduced: true });
  check('reduced motion: the river card opens and draws', await txt(page, '#rv-v') === m2(ST.level) && await page.evaluate(() => { const c = document.querySelector('#rv-sec'); return c.width > 100 && c.getContext('2d').getImageData(c.width / 3 | 0, c.height * 0.8 | 0, 1, 1).data[3] > 0; }));
  await ctx.close();
}
{
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { vp: { width: 1366, height: 768 }, touch: false });
  const box = await page.evaluate(() => { const c = document.querySelector('#rv-sec').getBoundingClientRect(), k = document.getElementById('card').getBoundingClientRect(); return { cw: c.width, in: c.left >= k.left && c.right <= k.right + 1 }; });
  check('wide screen: the charts fit the panel', box.in && box.cw > 200, `${Math.round(box.cw)} px`);
  await ctx.close();
}

// ---------- what leaves the page, what is in it ----------
const html = readFileSync(new URL('../dist/arun-touch.html', import.meta.url), 'utf8');
check('page file: no OpenAQ key, no key header, no local path', !/X-API-Key|OPENAQ_KEY|\/Users\//.test(html));
check('page file: the stored river record is the fetched one', html.includes(RJ.hash.slice(0, 12)) || html.includes(RJ.bulletins[LATEST].raw_hash));
const hosts = [...new Set(outside.map(u => new URL(u).host))];
check('requests leaving the page during these checks go to the live worker and the map service only', hosts.every(h => /^arun-live\.nanobotco\.workers\.dev$|mapbox\.com$/.test(h)), hosts.join(' ') || 'none');
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));

const fails = R.filter(r => !r.ok).length;
writeFileSync(`${out}/../reality.json`, JSON.stringify({ at: new Date().toISOString(), record: { latest: LATEST, hash: RJ.hash.slice(0, 12) }, checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
