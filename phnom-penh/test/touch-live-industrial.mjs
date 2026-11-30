// The published pages, over the real network: the way out and back, the region, another city's page, the film.
//   node test/touch-live-industrial.mjs [https://nanobotco.github.io/arun/]   → test/results/touch/live-industrial.json
// Mapbox is refused here, so no traffic is asked for; everything else is the live site as a visitor gets it.
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compare, at } from '../src/kernels/region.js';
const SITE = (process.argv[2] || 'https://nanobotco.github.io/arun/').replace(/\/?$/, '/'), CITY = SITE + 'city/';
mkdirSync('test/results/touch', { recursive: true });
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [], errs = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail) }); console.log(ok ? 'ok  ' : 'FAIL', name, detail); };
const sha = b => createHash('sha256').update(b).digest('hex');
const ready = async page => { await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 90000 }); await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 }); await page.waitForTimeout(500); };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await ctx.route(/^https:\/\/api\.mapbox\.com\//, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));

// the files served are the files built
for (const [url, file] of [[CITY, process.argv[3]], [CITY + 'kampong-cham/', process.argv[4]]]) {
  if (!file || !existsSync(file)) continue;
  const got = Buffer.from(await (await fetch(url, { cache: 'no-store' })).arrayBuffer());
  check(`${url.replace(SITE, '/arun/')} is byte-equal to the build`, sha(got) === sha(readFileSync(file)), `${got.length} bytes`);
}
await page.goto(CITY + '?lang=en&nocoach&noflow'); await ready(page);
await page.evaluate(() => { window.__world.flyTo({ x: 900, y: -400, dist: 4300, az: 0.6, el: 0.8 }, 0); window.__touch.open({ kind: 'river' }); }); await page.waitForTimeout(500);
const left = await page.evaluate(() => ({ sel: __S.sel.kind, m: Math.round(__S.m), dist: Math.round(__world.ctrl.dist) }));
await page.click('#brand'); await page.waitForTimeout(200);
await Promise.all([page.waitForURL(/\/arun\/observatory\/$/), page.click('.menu a[href="../observatory/"]')]); await page.waitForTimeout(600);
const obs = await page.evaluate(() => { const a = document.querySelector('.page-head .back'); return { shown: a && getComputedStyle(a).display !== 'none', href: a && a.getAttribute('href') }; });
check('the city\'s menu leads to the Observatory, which offers the way back with the view', obs.shown && /k=river/.test(obs.href || ''), obs.href);
await Promise.all([page.waitForURL(/\/arun\/city\//), page.click('.page-head .back')]); await ready(page);
const back = await page.evaluate(() => ({ sel: __S.sel && __S.sel.kind, m: Math.round(__S.m), dist: Math.round(__world.ctrl.dist) }));
check('"Back to the city" reopens the same card, minute and camera distance', back.sel === left.sel && Math.abs(back.m - left.m) <= 1 && Math.abs(back.dist - left.dist) <= 5, JSON.stringify(back));
await page.click('#card-body button.ev[data-ev="rv-now"]'); await page.waitForTimeout(200);
await Promise.all([page.waitForURL(/\/arun\/evidence\/#src-dhrw$/), page.click('#card-body .ev-box .ev-about')]); await page.waitForTimeout(1600);
check('a reading\'s source opens on the Evidence page, in view', await page.evaluate(() => { const e = document.querySelector('#src-dhrw'); return !!e && e.getBoundingClientRect().top < 600 && e.getBoundingClientRect().top > -8; }));
// the link that opens the region with three cities
await page.goto(CITY + '#v=1&m=0&k=region&n=3&w=today'); await page.reload(); await ready(page); await page.waitForTimeout(600);
const rg = await page.evaluate(() => { const r = __touch.region(); r.set({ t: 24, stopped: false }); const s = r.state(); return { active: r.active, n: r.n, end: s.end.map(a => [a.done, a.waiting]), cities: r.cities().map(c => c.id + ':' + c.status).join(' '), go: null }; });
const ref = compare(3, 8).arms.map(a => { const s = at(a, 24); return [s.done, s.waiting]; });
check('the region link opens three cities; the numbers are the kernel\'s', rg.active && rg.n === 3 && JSON.stringify(rg.end) === JSON.stringify(ref), `${rg.cities} · ${JSON.stringify(rg.end)}`);
const built = await page.evaluate(() => { const b = [...document.querySelectorAll('.rg-city.built')]; if (!b.length) return null; b[0].click(); b[0].click(); const a = document.querySelector('#rg-go'); return { small: b[0].querySelector('small').textContent, thumb: !!b[0].querySelector('.rg-thumb'), href: a && !a.hidden ? a.getAttribute('href') : null, info: document.querySelector('#rg-info').textContent }; });
check('a built city shows its build time, its own ground and a link to its page', built && /Built in \d+ min/.test(built.small) && built.thumb && /kampong-cham\/\?lang=en$/.test(built.href || ''), built ? built.info : 'no built city');
await page.screenshot({ path: 'test/results/touch/live-industrial-region.png' });
// the second city's own page
await page.goto(CITY + 'kampong-cham/?lang=en&nocoach'); await ready(page);
const kc = await page.evaluate(() => ({ title: document.title, place: document.querySelector('.brand [data-w="place"]').textContent, river: !!__touch.river(), level: __touch.river() ? __touch.river().head().s.level : null, buildings: !!window.__world }));
check('Kampong Cham\'s page opens with its own name and its own river gauge', /Kampong Cham/.test(kc.title) && /Kampong Cham/.test(kc.place) && kc.river && kc.level > 0, JSON.stringify(kc));
await page.click('#brand'); await page.waitForTimeout(200);
check('its menu reaches the other pages two folders up', (await page.$$eval('.menu a', as => as.map(a => a.getAttribute('href')))).join() === '../../observatory/,../../laboratory/,../../infrastructure/,../../evidence/');
await page.keyboard.press('Escape');
await page.screenshot({ path: 'test/results/touch/live-industrial-kampong-cham.png' });
// the film, the card, Infrastructure's measured table
for (const [name, url, type] of [['the sixty-second film', CITY + 'sixty-seconds.mp4', /video\/mp4/], ['Kampong Cham\'s card', CITY + 'kampong-cham/card.jpg', /image\/jpeg/]]) { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); check(`${name} is served`, r.status === 200 && type.test(r.headers.get('content-type') || ''), `${r.status} ${r.headers.get('content-type')} ${r.headers.get('content-length')} bytes`); }
await page.goto(SITE + 'infrastructure/?lang=en'); await page.waitForTimeout(800);
const inf = await page.evaluate(() => ({ profile: !!document.querySelector('#profile'), text: document.querySelector('#profile') ? document.querySelector('#profile').innerText.slice(0, 2000) : '', fig: !!document.querySelector('[id*="scale"], .scale') }));
check('Infrastructure shows the laptop\'s timings and the night\'s arithmetic', inf.profile && /Apple M2/.test(inf.text) && /minutes on one core/.test(inf.text), inf.text.match(/Together:[^\n]+/) ? inf.text.match(/Together:[^\n]+/)[0] : '');
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const pass = results.filter(r => r.ok).length;
writeFileSync('test/results/touch/live-industrial.json', JSON.stringify({ when: new Date().toISOString(), site: SITE, pass, of: results.length, results }, null, 1));
console.log(`\n${pass} of ${results.length}`);
await browser.close(); process.exit(pass === results.length ? 0 : 1);
