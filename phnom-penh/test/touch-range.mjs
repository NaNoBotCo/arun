// The range on the river card: node test/touch-range.mjs [outDir]
// The band around DHRW's forecast on today's view and on a past day, the counts on the card against the kernel's,
// a day with too few misses, a day with no forecast, Khmer and Thai, a phone and a laptop screen, no console errors.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
import { rangeCheck, errors, range } from '../src/kernels/river.js';
const out = process.argv[2] || 'test/results/touch/range'; mkdirSync(out, { recursive: true });
const RJ = JSON.parse(readFileSync(new URL('../data/river.json', import.meta.url), 'utf8')), C = '033401', KC = '019802';
const LATEST = Object.keys(RJ.bulletins).sort().pop();
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const R = [], errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const NOW = Date.parse(LATEST + 'T05:00:00Z');
async function open(q = '?lang=en&nocoach&open=river', { vp = { width: 390, height: 844 }, touch = true } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch && vp.width < 900 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(t => {
    const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d;
    // count the band fills drawn on the forecast chart
    window.__band = 0; const f = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill = function (...a) { if (this.canvas && this.canvas.id === 'rv-line' && this.fillStyle === 'rgba(245, 196, 81, 0.2)') window.__band++; return f.apply(this, a); };
  }, NOW);
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => r.fulfill({ status: 404, body: 'x' }));
  await page.route(/api\.mapbox\.com|events\.mapbox/, r => r.abort());
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  return { ctx, page };
}
const txt = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const setDay = async (page, d) => { await page.evaluate(() => { window.__band = 0; }); await page.evaluate(d => { const r = __touch.river(), i = document.querySelector('#rv-day'); i.value = String(Math.round((Date.parse(d) - Date.parse(r.first)) / 864e5)); i.dispatchEvent(new Event('input', { bubbles: true })); }, d); await page.waitForTimeout(150); };
const upTo = d => Object.fromEntries(Object.entries(RJ.bulletins).filter(([k]) => k <= d));
const lineEn = chk => `Range from the forecast’s past misses · ${chk.inside} of ${chk.tested} later readings fell inside (tested on days it had not seen)`;
const leadsEn = chk => [1, 2, 3].map(n => chk.leads[n]).filter(L => L.tested).map(L => `${L.lead === 1 ? '1 day ahead' : L.lead + ' days ahead'}: ${L.inside} of ${L.tested}`).join(' · ');
const shown = page => page.evaluate(() => { const t = document.querySelector('#rv-range-t'), l = document.querySelector('#rv-range-l'); return { t: t.textContent.trim(), l: l.textContent.trim(), band: window.__band }; });
const BANNED = /probab|likely|chance|confiden/i;

// ---------- today, a phone ----------
{
  const { ctx, page } = await open();
  const kc = rangeCheck(RJ.bulletins, C);
  let s = await shown(page);
  check('today: the line under the chart has the kernel’s counts', s.t === lineEn(kc), s.t);
  check('today: the counts for each day ahead equal the kernel’s', s.l === leadsEn(kc), s.l);
  check('today: the band is drawn on the forecast chart', s.band > 0, `${s.band} fill`);
  check('today: the line is tagged Calculated', await txt(page, '#rv-range .ev') === 'Calculated');
  check('today: no word of chance on the band', !BANNED.test(s.t + s.l + await txt(page, '.rv-key')), '');
  const box = await page.evaluate(() => { const e = document.querySelector('#rv-range .ev').getBoundingClientRect(), c = document.getElementById('card'); return { h: e.height, w: e.width, over: c.scrollWidth > c.clientWidth + 1 }; });
  check('phone: the tag is at least 40 px to tap, the card does not scroll sideways', box.h >= 40 && box.w >= 40 && !box.over, `${box.w}x${box.h}`);
  await page.evaluate(() => document.querySelector('#rv-line').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/t-today.png` });
  // the evidence
  await page.locator('#rv-range .ev').tap(); await page.waitForTimeout(200);
  const ev = await page.evaluate(() => { const b = document.querySelector('.ev-box'); return b ? { t: b.textContent, rec: b.querySelector('.ev-more pre') && b.querySelector('.ev-more pre').textContent } : null; });
  const rec = ev && ev.rec ? JSON.parse(ev.rec) : null;
  check('evidence: says how it is made, with the counts for each day ahead', ev && /A miss is the forecast minus the reading that came later/.test(ev.t) && ev.t.includes(leadsEn(kc)), ev && ev.t.slice(0, 60));
  check('evidence: the record carries the quantiles, the minimum and the tested counts', rec && rec.algorithm_version === 'river-range 1' && rec.quantiles.join() === '0.1,0.9' && rec.min_misses === 15 && JSON.stringify(rec.tested.map(x => [x.tested, x.inside])) === JSON.stringify([1, 2, 3].map(n => [kc.leads[n].tested, kc.leads[n].inside])), rec && JSON.stringify(rec.tested));
  check('evidence: no word of chance', !BANNED.test(ev ? ev.t : ''));

  // a past day: the band as it would have been drawn that day
  await page.evaluate(() => document.querySelectorAll('.ev-box').forEach(x => x.remove()));
  await setDay(page, '2026-11-10');
  const k10 = rangeCheck(upTo('2026-11-10'), C);
  s = await shown(page);
  check('past day 10 Nov: the band is drawn', s.band > 0, `${s.band} fill`);
  check('past day 10 Nov: the counts use only the days up to then', s.t === lineEn(k10) && s.l === leadsEn(k10) && k10.tested < kc.tested, s.t);
  await page.evaluate(() => document.querySelector('#rv-line').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/t-pastday.png` });
  // too few misses
  const few = '2026-10-10', n1 = errors(RJ.bulletins, C, few)[1].length;
  await setDay(page, few); s = await shown(page);
  check(`a day with too few misses (${few}): the too-few line, no band, no counts`, s.band === 0 && s.t === `Too few past misses on 10 Oct to draw a range: ${n1} so far, 15 needed.` && s.l === '' && n1 < 15, s.t);
  const first = Object.keys(range(RJ.bulletins, C, '2026-10-17')).length && Object.keys(RJ.bulletins).sort().find(d => range(RJ.bulletins, C, d)[1]);
  await setDay(page, first); s = await shown(page);
  check(`the first day with a range (${first}): a band, and no reading yet to test it on`, s.band > 0 && /^Range from the forecast’s past misses\. No later readings/.test(s.t) || (s.band > 0 && s.t.includes('later readings fell inside')), s.t);
  await setDay(page, '2026-11-05'); s = await shown(page);
  check('a day with no bulletin (5 Nov): no band, and the line says no forecast was made', s.band === 0 && /^No forecast was made on 5 Nov/.test(s.t), s.t);
  await setDay(page, '2026-12-02'); s = await shown(page);
  check('a day past the last reading: the band of the last bulletin, counts as of the last reading', s.band > 0 && s.t === lineEn(kc), s.t);
  await ctx.close();
}

// ---------- Kampong Cham: the kernel's counts for another gauge are not on the card; the card is Chaktomuk's ----------
{
  const kk = rangeCheck(RJ.bulletins, KC);
  check('kernel: Kampong Cham tested and inside, per day ahead', [1, 2, 3].every(n => kk.leads[n].tested > 30), [1, 2, 3].map(n => `${kk.leads[n].inside}/${kk.leads[n].tested}`).join(' '));
}

// ---------- Khmer and Thai ----------
for (const [l, re, a, b] of [['km', /[ក-៿]/, 'ក្នុង', 'ចន្លោះ'], ['th', /[฀-๿]/, 'จาก', 'ช่วง']]) {
  const { ctx, page } = await open(`?lang=${l}&nocoach&open=river`);
  const kc = rangeCheck(RJ.bulletins, C), s = await shown(page);
  check(`${l}: the range line is in the language, with the kernel’s numbers`, re.test(s.t) && s.t.includes(b) && s.t.includes(String(kc.inside)) && s.t.includes(String(kc.tested)) && !/\{\w+\}|undefined|NaN/.test(s.t + s.l), s.t);
  check(`${l}: the counts for each day ahead are there`, [1, 2, 3].every(n => s.l.includes(`${kc.leads[n].inside}`) && s.l.includes(`${kc.leads[n].tested}`)) && s.l.includes(a), s.l);
  await page.evaluate(() => document.querySelector('#rv-range .ev').click()); await page.waitForTimeout(150);
  const t = await page.evaluate(() => document.querySelector('.ev-box').textContent);
  check(`${l}: the evidence has no unfilled words`, !/\{\w+\}|undefined|NaN/.test(t) && re.test(t), t.slice(0, 30));
  await page.setViewportSize({ width: 390, height: 844 });
  const lang = await page.evaluate(() => { const c = document.getElementById('card'); return c.scrollWidth <= c.clientWidth + 1; });
  check(`${l}: no sideways scroll on the card`, lang);
  await ctx.close();
}

// ---------- a laptop ----------
{
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { vp: { width: 1366, height: 768 }, touch: false });
  const kc = rangeCheck(RJ.bulletins, C), s = await shown(page);
  const box = await page.evaluate(() => { const c = document.querySelector('#rv-line').getBoundingClientRect(), k = document.getElementById('card').getBoundingClientRect(), t = document.querySelector('#rv-range').getBoundingClientRect(); return { in: c.left >= k.left && c.right <= k.right + 1 && t.right <= k.right + 1, w: c.width }; });
  check('laptop 1366x768: band drawn, counts equal the kernel’s, the chart and the line fit the panel', s.band > 0 && s.t === lineEn(kc) && box.in, `${Math.round(box.w)} px`);
  await page.evaluate(() => document.querySelector('#rv-line').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/t-laptop.png` });
  await ctx.close();
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));

const fails = R.filter(r => !r.ok).length;
writeFileSync(`${out}/../range.json`, JSON.stringify({ at: new Date().toISOString(), record: { latest: LATEST, hash: RJ.hash.slice(0, 12) }, checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
