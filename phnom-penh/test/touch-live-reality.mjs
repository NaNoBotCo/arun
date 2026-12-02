// The published page and the live river route together, over the real network: node test/touch-live-reality.mjs [url]
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { EXE } from './touch-sizes.mjs';
const url = process.argv[2] || 'https://nanobotco.github.io/arun/city/';
const out = 'test/results/touch/reality'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const R = [], errs = [], hosts = new Set();
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
async function open(q, vp = { width: 390, height: 844 }, touch = true) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch && vp.width < 900 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('request', r => { const h = new URL(r.url()).host; if (h && h !== new URL(url).host) hosts.add(h); });
  await page.route(/api\.mapbox\.com\/directions/, r => r.abort());   // traffic at load is checked in touch-live-things.mjs, once
  await page.goto(url + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 90000 });
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  return { ctx, page };
}
const txt = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const feed = await (await fetch('https://arun-live.nanobotco.workers.dev/river', { headers: { origin: 'https://nanobotco.github.io' } })).json();
const fb = feed.bulletins[feed.latest], fs = fb.stations.find(s => s.code === '033401');
check('live route: answers with a dated bulletin and no failure flag', feed.ok === true && /^\d{4}-\d\d-\d\d$/.test(feed.latest) && fs && fs.level !== null, `${feed.latest} · ${fs && fs.level} m · checked ${feed.checked_at}`);
{
  const { ctx, page } = await open('?lang=en&nocoach');
  const g = await page.evaluate(() => { const e = document.querySelector('.lbl.gauge'); return e ? e.textContent : null; });
  check('live page: the gauge label is on the map', g && /Chaktomuk \d\.\d\d m/.test(g), g);
  check('live page: shadows are on', await page.evaluate(() => __world.shadows === true));
  await page.evaluate(() => __touch.open({ kind: 'river' }));
  await page.waitForFunction(() => /^Checked /.test((document.querySelector('#rv-state') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const st = await txt(page, '#rv-state'), v = await txt(page, '#rv-v'), tag = await txt(page, '#sec-river .sub .ev');
  check('live page: the river card reads the live route', /^Checked \d\d:\d\d/.test(st || ''), st);
  check('live page: the reading on the card equals the live route’s latest', v === fs.level.toFixed(2), `${v} · ${tag}`);
  check('live page: the tag is Measured or, for an old bulletin, No recent data', tag === 'Measured' || tag === 'No recent data', tag);
  await page.locator('#sec-river .sub .ev').tap(); await page.waitForTimeout(200);
  check('live page: the evidence box links to DHRW', await page.evaluate(() => { const a = document.querySelector('.ev-box a.ev-src'); return a && a.href; }) === 'https://www.dhrw-cam.org/bulletintbl.php');
  await page.screenshot({ path: `${out}/live-river.png` });
  const link = await page.evaluate(() => { __touch.river().day = __touch.river().latest; return __touch.link(); }), m1 = await page.evaluate(() => Math.round(__S.m));
  check('live page: it opens on the real day', await page.evaluate(() => __touch.what) === 'today');
  const td = await page.evaluate(() => { const t = __touch.today(); return { live: t.live, air: t.air(t.mNow()), rain: t.rain(t.mNow()), n: t.sensors().n }; });
  check('live page: air and rain come from the live route', td.live && td.rain.mm !== null && td.air.aqi !== null, JSON.stringify(td));
  await ctx.close();
  const b = await open('?' + link.split('?').slice(1).join('?') + '#' + link.split('#')[1]);
  const s2 = await b.page.evaluate(() => ({ k: __S.sel && __S.sel.kind, m: __S.m, toast: !document.getElementById('toast').hidden }));
  check('live page: a shared link opens the same card and minute, with no notice about another record', s2.k === 'river' && Math.abs(s2.m - m1) <= 5 && !s2.toast, link.split('#')[1]);
  await b.ctx.close();
}
{
  const { ctx, page } = await open('?lang=km', { width: 1366, height: 768 }, false);
  await page.evaluate(() => { __touch.endOpening && __touch.endOpening(); __touch.open({ kind: 'river' }); }); await page.waitForTimeout(600);
  check('live page, laptop size, Khmer: the river card draws', await page.evaluate(() => { const c = document.querySelector('#rv-sec'); return !!c && c.width > 100; }) && !/\{\w+\}|undefined/.test(await txt(page, '#card-body')));
  await page.screenshot({ path: `${out}/live-river-wide-km.png` });
  await ctx.close();
}
check('requests leaving the page', [...hosts].every(h => /^arun-live\.nanobotco\.workers\.dev$|mapbox\.com$|fonts\.g/.test(h)), [...hosts].join(' ') || 'none');
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
const fails = R.filter(r => !r.ok).length;
writeFileSync('test/results/touch/live-reality.json', JSON.stringify({ at: new Date().toISOString(), url, checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); process.exit(fails ? 1 : 0);
