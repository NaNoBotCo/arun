// The date field on the river card, on the built page: node test/touch-river-date.mjs [outDir]
// Stored day, day without a bulletin, forecast days, dates outside the record, impossible dates, typing by keyboard,
// the slider and the field agreeing, a link to a day, a newer bulletin arriving, three languages, small screens.
// ARUN_FILE=dist/arun-kampong-cham.html runs it on that city's page.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
import { addDays } from '../src/kernels/river.js';
const out = process.argv[2] || 'test/results/touch/river-date'; mkdirSync(out, { recursive: true });
const other = /arun-([a-z-]+)\.html/.exec(process.env.ARUN_FILE || ''), city = other && other[1] !== 'touch' ? other[1] : null;
const RJ = JSON.parse(readFileSync(new URL(city ? `../cities/${city}/data/river.json` : '../data/river.json', import.meta.url), 'utf8'));
const DAYS = Object.keys(RJ.bulletins).sort(), FIRST = DAYS[0], LATEST = DAYS.at(-1), END = addDays(LATEST, 3);
const srv = serve(), base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let n = 0, bad = 0; const errs = [];
const check = (name, ok, note = '') => { n++; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const NOW = Date.parse(LATEST + 'T05:00:00Z');
async function open(q, { vp = { width: 390, height: 844 }, touch = true, live = 404, now = NOW } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch && vp.width < 900, locale: 'en-US' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, now);
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => (typeof live === 'function' ? live(r) : r.fulfill({ status: live, body: 'x' })));
  await page.route(/mapbox/, r => r.abort());
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 }); await page.waitForTimeout(400);
  return { ctx, page };
}
const st = page => page.evaluate(() => { const d = document.querySelector('#rv-date'), o = document.querySelector('#rv-day-o'), r = document.querySelector('#rv-day'), R = __touch.river(); return { v: d.value, min: d.min, max: d.max, day: R.day, text: o.textContent, kind: o.dataset.kind, slider: new Date(Date.parse(R.first) + r.value * 864e5).toISOString().slice(0, 10) }; });
const pick = async (page, d) => { await page.locator('#rv-date').fill(d); await page.waitForTimeout(80); return st(page); };
const agree = s => s.v === s.day && s.slider === s.day;

{
  const { ctx, page } = await open('?lang=en&nocoach&open=river');
  let s = await st(page);
  check('the field opens on the card’s day and stops at the record’s first day and last forecast day', agree(s) && s.day === LATEST && s.min === FIRST && s.max === END, JSON.stringify(s));
  const past = DAYS[Math.floor(DAYS.length / 2)];
  s = await pick(page, past); check(`a stored day (${past}): field, slider and card agree, measured`, agree(s) && s.day === past && s.kind === 'obs', s.text);
  s = await pick(page, FIRST); check('the first day can be chosen', agree(s) && s.day === FIRST, s.text);
  const gap = Object.keys(RJ.missing || {}).find(d => d > FIRST && d < LATEST) || (() => { for (let d = FIRST; d < LATEST; d = addDays(d, 1)) if (!RJ.bulletins[d]) return d; })();
  if (gap) { s = await pick(page, gap); check(`a day without a bulletin (${gap}) says so, with no number`, agree(s) && s.kind === 'none' && !/\d\.\d\d/.test(s.text), s.text); } else console.log('skip no gap in this record');
  s = await pick(page, END); check(`the last day (${END}) is a forecast or says there is none, not a reading`, agree(s) && s.day === END && s.kind !== 'obs', s.text);
  await pick(page, past);
  for (const d of [addDays(END, 1), addDays(FIRST, -1), '2030-01-01']) {
    await page.locator('#rv-date').fill(d); const mid = await page.evaluate(() => __touch.river().day);
    await page.locator('#rv-date').blur(); s = await st(page);
    check(`outside the record (${d}): the day shown does not change and the field goes back`, mid === past && agree(s) && s.day === past, s.text);
  }
  await page.locator('#rv-date').fill(''); await page.locator('#rv-date').blur(); s = await st(page); check('a cleared field goes back to the day shown', agree(s) && s.day === past);
  const imp = await page.evaluate(() => { const R = __touch.river(), was = R.day; return ['2026-11-31', '2026-02-30', '2026-99-99', 'x', null, ''].filter(d => { R.day = d; return R.day !== was; }); });
  check('an impossible day from a link or code is refused', imp.length === 0, imp.join(' '));
  await page.locator('#rv-date').fill('2030-01-01'); await page.evaluate(() => { const i = document.querySelector('#rv-day'); i.value = String(+i.value - 1); i.dispatchEvent(new Event('input', { bubbles: true })); });
  s = await st(page); check('the slider still leads after a refused date', agree(s) && s.day === addDays(past, -1), s.v);
  await pick(page, past); const link = await page.evaluate(() => __touch.link()); check('the link carries the chosen day', link.includes('&d=' + past), link.split('#')[1]);
  await page.locator('#rv-date').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/phone.png` });
  await ctx.close();
  const two = await open('?lang=en&nocoach#' + link.split('#')[1]); s = await st(two.page); check('that link opens on the same day, in the field too', agree(s) && s.day === past, s.text); await two.ctx.close();
}
{
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { vp: { width: 1366, height: 768 }, touch: false });
  await page.locator('#rv-date').focus();
  const want = DAYS.find(d => d.slice(5, 7) !== LATEST.slice(5, 7) && d.slice(8) >= '12') || DAYS[1];
  for (const k of want.slice(5, 7) + want.slice(8) + want.slice(0, 4)) await page.keyboard.press(k);
  await page.locator('#rv-date').blur(); let s = await st(page);
  check(`typed digit by digit (${want}): the day is reached`, agree(s) && s.day === want, `${s.v} ${s.text}`);
  await page.locator('#rv-date').focus(); for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement.id === 'rv-day')) break; }
  check('Tab goes from the field to the slider', await page.evaluate(() => document.activeElement.id === 'rv-day'));
  await page.keyboard.press('ArrowLeft'); s = await st(page); check('the arrow key moves the slider and the field together', agree(s) && s.day === addDays(want, -1), s.v);
  await ctx.close();
}
const LIVE = city ? JSON.parse(readFileSync(new URL(`../cities/${city}/city.json`, import.meta.url), 'utf8')).live !== null : true;
if (!LIVE) console.log('skip this city has no live feed');
else {
  const next = addDays(LATEST, 1), nb = structuredClone(RJ.bulletins[LATEST]); nb.observedDate = next; nb.stations.forEach(x => (x.forecast || []).forEach(f => { f.valid = addDays(f.valid, 1); }));
  let go; const gate = new Promise(r => { go = r; });
  const live = async r => { if (!r.request().url().endsWith('/river')) return r.fulfill({ status: 404, body: 'x' }); await gate; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ latest: next, checked_at: new Date(NOW + 864e5).toISOString(), ok: true, bulletins: { [next]: nb } }) }); };
  const { ctx, page } = await open('?lang=en&nocoach&open=river', { live, now: NOW + 864e5 });
  const past = DAYS[5]; await pick(page, past); go();
  await page.waitForFunction(d => __touch.river().latest === d, next, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(200);
  let s = await st(page); check('a newer bulletin arriving: the field’s last day moves on, the chosen past day stays', s.max === addDays(next, 3) && agree(s) && s.day === past, JSON.stringify(s));
  s = await pick(page, next); check('the new day can be chosen and is a reading', agree(s) && s.day === next && s.kind === 'obs', s.text);
  await ctx.close();
}
for (const lang of ['en', 'km', 'th']) for (const vp of [{ width: 360, height: 640 }, { width: 640, height: 360 }]) {
  const { ctx, page } = await open(`?lang=${lang}&nocoach&open=river`, { vp }); await page.locator('#rv-date').scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
  const g = await page.evaluate(() => { const e = document.querySelector('#rv-date'), b = e.getBoundingClientRect(), c = document.querySelector('#card').getBoundingClientRect(); return { l: b.left, r: b.right, h: b.height, cl: c.left, cr: c.right, label: e.getAttribute('aria-label'), side: document.documentElement.scrollWidth > innerWidth + 1 }; });
  check(`${lang} ${vp.width}×${vp.height}: the field fits its card, 44 px tall, labelled`, g.l >= g.cl && g.r <= g.cr && g.h >= 44 && g.label.length > 0 && !g.side && (lang === 'en' || g.label !== 'Day'), JSON.stringify(g));
  await page.screenshot({ path: `${out}/${lang}-${vp.width}.png` }); await ctx.close();
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} checks`); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
