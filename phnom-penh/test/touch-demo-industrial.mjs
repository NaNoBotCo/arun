// Sixty seconds with no words added: the city, the river and its forecast's range, where a number comes from, then
// out past the city to the region, the shared service, and a stop. Phone size, driven by touch events.
//   node tools/build-touch.mjs && node test/touch-demo-industrial.mjs [outDir] → <outDir>/industrial.webm (+ .mp4 with ffmpeg)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdirSync, renameSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const out = process.argv[2] || 'test/results/touch/video'; mkdirSync(out, { recursive: true });
const HTML = readFileSync('dist/arun-touch.html', 'utf8');
const srv = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(HTML); }).listen(0);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errs = [], marks = []; page.on('pageerror', e => errs.push(e.message));
await ctx.route(/^https:\/\/(arun-live\.nanobotco\.workers\.dev|api\.mapbox\.com)\//, r => r.abort());     // the page stays on its saved copy
// a ring where a finger lands, so a person watching can follow the touches
await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.fg{position:fixed;z-index:99;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(255,255,255,.25);pointer-events:none;transition:opacity .35s}'; document.head.append(s); }); window.__fg = (pts) => { document.querySelectorAll('.fg').forEach(e => e.remove()); for (const [x, y] of pts) { const d = document.createElement('div'); d.className = 'fg'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); } }; });
const wait = ms => page.waitForTimeout(ms), t0 = Date.now(), mark = name => marks.push({ s: +((Date.now() - t0) / 1000).toFixed(1), name });
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); await page.evaluate(p => window.__fg && window.__fg(p), type === 'touchEnd' ? [] : pts); };
const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(90); await touch('touchEnd', []); await wait(120); };
const tapEl = async sel => { const b = await page.locator(sel).first().boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
const slide = async (from, to, ms = 900) => { const n = Math.max(6, Math.round(ms / 30)); await touch('touchStart', [from]); for (let i = 1; i <= n; i++) { const u = i / n; await touch('touchMove', [[from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u]]); await wait(30); } await touch('touchEnd', []); await wait(150); };
const pinch = async (a, b, ms = 700, y = 420) => { const n = Math.round(ms / 28), P = d => [[195 - d, y], [195 + d, y]]; await touch('touchStart', P(a)); for (let i = 1; i <= n; i++) { await touch('touchMove', P(a + (b - a) * i / n)); await wait(28); } await touch('touchEnd', []); await wait(160); };

await page.goto(`http://localhost:${srv.address().port}/city/?lang=en&noopen&noflow`);
await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
// 0–5 s: the city, its river and the day
mark('the city'); await wait(1800); await tapEl('#coach-x'); await wait(1400);
// 5–15 s: the river as measured, then back through the days: the forecast, its range, the readings that followed
mark('the river'); await tapEl('.lbl.gauge'); await wait(2200);
await page.evaluate(() => { const c = document.querySelector('#card'); const e = document.querySelector('#rv-day'); if (e) c.scrollTop = Math.max(0, e.getBoundingClientRect().top - c.getBoundingClientRect().top - 250); }); await wait(500);
{ const b = await page.locator('#rv-day').boundingBox(); if (b) { const y = b.y + b.height / 2; await slide([b.x + b.width * 0.93, y], [b.x + b.width * 0.55, y], 2600); await wait(900); await slide([b.x + b.width * 0.55, y], [b.x + b.width * 0.8, y], 1500); await wait(900); } }
// 15–25 s: where the number comes from
mark('where a number comes from'); await page.evaluate(() => { document.querySelector('#card').scrollTop = 0; }); await wait(400);
await tapEl('#card-body button.ev[data-ev="rv-now"]'); await wait(2400);
await page.evaluate(() => { const d = document.querySelector('#card-body .ev-box details'); if (d) d.open = true; }); await wait(1900);
await tapEl('#card-x'); await wait(700);
// 25–40 s: out past the city
mark('out past the city'); for (let i = 0; i < 6 && !(await page.evaluate(() => __touch.region().active)); i++) await pinch(150, 38, 620);
await wait(4200);
// 40–50 s: more cities, the same requests on one node and on eight
mark('more cities'); await tapEl('#rg-more'); await wait(2300); await tapEl('#rg-more'); await wait(4200);
// 50–60 s: the service stops for three hours and starts again
mark('a stop'); await tapEl('#rg-stop'); await wait(7600);
{ const b = await page.locator('#rg-t').boundingBox(); await slide([b.x + b.width * 0.62, b.y + b.height / 2], [b.x + b.width * 0.985, b.y + b.height / 2], 1500); } await wait(1600);
mark('end');
const state = await page.evaluate(() => { const s = __touch.region().state(); return { cities: s.on.length, stopped: s.stopped, end: s.end.map(a => [a.done, a.waiting]) }; });
await ctx.close(); await browser.close(); srv.close();
const f = readdirSync(out).filter(x => x.endsWith('.webm') && x !== 'industrial.webm').map(x => `${out}/${x}`).pop();
if (f) renameSync(f, `${out}/industrial.webm`);
try { execSync(`ffmpeg -y -loglevel error -i "${out}/industrial.webm" -c:v libx264 -pix_fmt yuv420p -crf 26 -movflags +faststart "${out}/industrial.mp4"`); } catch (e) { console.log('no mp4: ffmpeg did not run'); }
writeFileSync(`${out}/industrial.json`, JSON.stringify({ marks, state, errors: errs }, null, 1));
console.log(marks.map(m => `${m.s}s ${m.name}`).join(' · '), JSON.stringify(state), errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors');
