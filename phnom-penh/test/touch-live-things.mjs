// The published page, its block files and the places site together, over the real network: node test/touch-live-things.mjs [url]
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { EXE } from './touch-sizes.mjs';
const url = process.argv[2] || 'https://nanobotco.github.io/arun/city/';
const out = 'test/results/touch/things'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const R = [], errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
await page.goto(url + '?lang=en&nocoach&noopen');
await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 90000 });
await page.waitForFunction(() => window.__error || (!window.__S.opening && __touch.shade()), null, { timeout: 60000 });
const f = await page.evaluate(() => ({ what: __touch.what, day: document.getElementById('t-day').textContent, icons: [...document.querySelectorAll('.cchip .ci')].filter(e => e.getBoundingClientRect().width > 8).length, cut: [...document.querySelectorAll('.cchip b')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent) }));
check('live: the page opens on the real day, and its date line says Now', f.what === 'today' && /^Now · /.test(f.day), f.day);
check('live: a picture on each of the three readings (air, water, traffic), no value cut short', f.icons === 3 && f.cut.length === 0, `${f.icons} pictures; cut: ${f.cut.join(' ') || 'none'}`);
// traffic, asked of Mapbox by the page itself as it opened (four real requests)
await page.waitForFunction(() => __touch.flowSum() && !__touch.flow().busy, null, { timeout: 30000 }).catch(() => {});
const tr = await page.evaluate(() => ({ chip: document.querySelector('.cchip[data-k="traffic"] b').textContent, shown: __touch.flow().shown, sum: __touch.flowSum() && __touch.flowSum().sum }));
check('live: traffic arrives with the page, no tap', /^\d+ km\/h$/.test(tr.chip) && tr.shown && tr.sum && tr.sum.km > 50, `${tr.chip} on ${tr.sum ? Math.round(tr.sum.km) : 0} km`);
await page.screenshot({ path: `${out}/live-front-traffic.png` });
// a quarter of an hour on (the page's clock moved forward), it asks again by itself: four more real requests
const mb = []; page.on('request', r => { if (/api\.mapbox\.com\/directions/.test(r.url())) mb.push(Date.now()); });
const at0 = await page.evaluate(() => __touch.flowSum().at);
const mid = await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 15.5 * 60000; __touch.flowTick(); return { busy: __touch.flow().busy, shown: __touch.flow().shown }; });
await page.waitForFunction(a => __touch.flowSum() && __touch.flowSum().at > a && !__touch.flow().busy, at0, { timeout: 30000 }).catch(() => {});
const tr2 = await page.evaluate(() => ({ chip: document.querySelector('.cchip[data-k="traffic"] b').textContent, shown: __touch.flow().shown, at: __touch.flowSum() && __touch.flowSum().at }));
check('live: a quarter of an hour on, the page asks again by itself and the roads stay drawn meanwhile', mb.length === 4 && mid.busy && mid.shown && /^\d+ km\/h$/.test(tr2.chip) && tr2.shown && tr2.at > at0, `${mb.length} requests · ${tr2.chip}`);
await page.evaluate(() => { const now = Date.now; Date.now = () => now() - 15.5 * 60000; });   // the clock back where it was for the rest
// a building with a place in it, found from the live block file
const b = await page.evaluate(async () => { const t = await (await fetch('things/0_0.json')).json(), th = __touch.things(); for (const p of t.p.slice(0, 300)) { const s = th.at(p[0], p[1]); if (s.kind === 'bld') return { s, p }; } return null; });
check('live: the block file is served beside the page', !!b, b ? b.p[2] : '');
await page.evaluate(({ s }) => __world.flyTo({ x: s.x, y: s.y, dist: 420, az: 0.3, el: 0.9 }, 0), b); await page.waitForTimeout(1200);
const q = await page.evaluate(({ s }) => { const B = __touch.shade().list[s.b], r = document.getElementById('world').getBoundingClientRect(), p = __touch.project(s.x, s.y, B.h); return { x: p.x + r.left, y: p.y + r.top }; }, b);
await page.touchscreen.tap(q.x, q.y);
await page.waitForFunction(() => document.querySelector('#th-places a.pl'), null, { timeout: 15000 }).catch(() => {});
const links = await page.evaluate(() => [...document.querySelectorAll('#th-places a.pl')].map(a => ({ href: a.href, name: a.querySelector('span').textContent })));
const mine = links.find(l => l.name === b.p[2]);
check('live: a tap on the roof lists the places inside', !!mine, links.map(l => l.name).slice(0, 3).join(' · '));
await page.screenshot({ path: `${out}/live-building.png` });
// the place's own page, on the places site
if (mine) {
  const p2 = await ctx.newPage(); await p2.goto(mine.href); await p2.waitForTimeout(6000);
  const body = await p2.evaluate(() => document.body.innerText);
  check('live: the link opens that place on Psar Phnom Penh', body.includes(b.p[2]), `${mine.href} · ${body.includes(b.p[2]) ? 'name on the page' : body.slice(0, 80)}`);
  await p2.screenshot({ path: `${out}/live-psar.png` }); await p2.close();
}
// a street, the sky
await page.evaluate(() => __touch.close());
const st = await page.evaluate(async () => { const t = await (await fetch('things/0_0.json')).json(), wy = t.w.find(v => v[1] && v[4].length >= 4), th = __touch.things(), s = th.at((wy[4][0] + wy[4][2]) / 2, (wy[4][1] + wy[4][3]) / 2, { want: 'street' }); __touch.open(s); return { kind: s.kind, name: wy[1] }; });
await page.waitForFunction(n => document.querySelector('#th-title') && document.querySelector('#th-title').textContent === n, st.name, { timeout: 10000 }).catch(() => {});
check('live: a street card carries the street’s name and its shade for today', st.kind === 'street' && await page.evaluate(() => document.querySelector('#th-title').textContent) === st.name && /\d+%/.test(await page.evaluate(() => document.querySelector('#th-shade-n').textContent)), st.name);
await page.evaluate(() => { __touch.close(); __world.flyTo({ x: 0, y: 0, dist: 2500, az: 0.3, el: 0.12 }, 0); }); await page.waitForTimeout(900);
await page.touchscreen.tap(195, 150); await page.waitForTimeout(700);
check('live: a tap on the sky opens the sun’s day', await page.evaluate(() => __S.sel && __S.sel.kind) === 'sky');
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
const fails = R.filter(r => !r.ok).length;
writeFileSync(`${out}/../live-things.json`, JSON.stringify({ at: new Date().toISOString(), url, checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); process.exit(fails ? 1 : 0);
