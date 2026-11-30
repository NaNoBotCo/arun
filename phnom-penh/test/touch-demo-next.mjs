// A captioned recording of the build after the 30 Nov review, at phone size, driven by real touch events:
// node test/touch-demo-next.mjs [outDir] → <outDir>/next.webm and, with ffmpeg, next.mp4
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/video'; mkdirSync(out, { recursive: true });
const srv = serve();
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#cap{position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 150px);z-index:99;padding:8px 12px;border-radius:12px;background:rgba(245,196,81,.96);color:#0b1220;font:600 14px/1.35 Kantumruy Pro,system-ui;pointer-events:none;transition:opacity .3s;text-align:center} #cap.top{bottom:auto;top:calc(env(safe-area-inset-top) + 70px)}'; document.head.append(s); }); });
const cap = (t, top) => page.evaluate(([t, top]) => { let d = document.getElementById('cap'); if (!d) { d = document.createElement('div'); d.id = 'cap'; document.body.append(d); } d.className = top ? 'top' : ''; d.style.opacity = t ? 1 : 0; d.textContent = t || ''; }, [t, top]);
const wait = ms => page.waitForTimeout(ms);
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const two = async (from, to, steps = 30, ms = 22) => { await touch('touchStart', from); for (let s = 1; s <= steps; s++) { const u = s / steps, e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; await touch('touchMove', from.map(([x, y], i) => [x + (to[i][0] - x) * e, y + (to[i][1] - y) * e])); await wait(ms); } await touch('touchEnd', []); };
const scrub = async (a, b, ms) => { const n = Math.max(2, Math.round(ms / 40)); for (let i = 1; i <= n; i++) { await page.evaluate(m => __touch.setTime(m), a + (b - a) * i / n); await wait(40); } };

await page.goto(`http://localhost:${srv.address().port}/?lang=en`);
await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
await wait(600); await cap('First visit: day breaks over Phnom Penh.', true);
await page.waitForFunction(() => !__S.opening, null, { timeout: 15000 }); await wait(1400);
await page.tap('#coach-x'); await wait(300);
// twist: the map follows the fingers
await cap('Twist two fingers. The city turns with them.');
const c = [195, 400], rad = 95, fr = t => [[c[0] + rad * Math.cos(t), c[1] + rad * Math.sin(t)], [c[0] - rad * Math.cos(t), c[1] - rad * Math.sin(t)]];
await touch('touchStart', fr(-0.3)); for (let s = 1; s <= 40; s++) { await touch('touchMove', fr(-0.3 + 1.1 * Math.sin(s / 40 * Math.PI))); await wait(28); } await touch('touchEnd', []); await wait(500);
// the storm: dials count down on warned corners
await cap('Afternoon. A storm is on its way.'); await scrub(-440, T(0, 15, 52), 1600); await wait(500);
await cap('Each dial drains from a corner’s warning to the minute the rain reaches it.'); await scrub(T(0, 15, 52), T(0, 16, 20), 5200); await wait(600);
await cap('Blue dials: minutes until water is at the kerb.'); await scrub(T(0, 16, 20), T(0, 16, 44), 3600); await wait(700);
// into the street
const j = await page.evaluate(() => { const J = __touch.sim().J; let b = 0; J.forEach((q, i) => { if (__dive.has(i) && Math.hypot(q.x + 1500, q.y - 200) < Math.hypot(J[b].x + 1500, J[b].y - 200)) b = i; }); return { i: b, x: J[b].x, y: J[b].y }; });
await cap('Keep zooming in on a camera…');
await page.evaluate(j => __world.flyTo({ x: j.x, y: j.y - 300, dist: 2600, az: __world.ctrl.az, el: 0.8 }, 900), j); await wait(1200);
for (let k = 0; k < 5 && await page.evaluate(() => __dive.active) < 0; k++) { const q = await page.evaluate(j => __touch.project(j.x, j.y, 0), j); await two([[q.x - 28, q.y], [q.x + 28, q.y]], [[q.x - 150, q.y], [q.x + 150, q.y]], 14, 20); await wait(150); }
await page.waitForFunction(() => { const s = __dive.state(); return s.phase === 'open' && s.loaded; }, null, { timeout: 8000 }).catch(() => {});
await cap('…and you are standing on that street. The photo is real; the rain is the simulated hour.', true); await wait(1800);
await touch('touchStart', [[300, 380]]); for (let s = 1; s <= 40; s++) { await touch('touchMove', [[300 - 5.5 * s, 380 + 10 * Math.sin(s / 6)]]); await wait(30); } await touch('touchEnd', []); await wait(600);
await cap('Time still moves here.', true); await scrub(T(0, 16, 44), T(0, 18, 20), 3200); await wait(900);
await page.evaluate(() => __touch.diveOut()); await wait(1500);
// press and hold
await cap('Morning again. Press and hold any street.'); await page.tap('#home'); await scrub(T(0, 18, 20), -440, 900); await wait(900);
await touch('touchStart', [[190, 430]]); await wait(3600); await cap('Light runs as far as a tuk-tuk gets, and counts the buildings.', true); await wait(1400); await touch('touchEnd', []); await wait(2600);
await cap(''); await page.evaluate(() => __touch.close()); await wait(600);
await ctx.close(); await browser.close(); srv.close();
const f = readdirSync(out).filter(n => n.endsWith('.webm') && n !== 'next.webm').sort().pop(); if (f) renameSync(`${out}/${f}`, `${out}/next.webm`);
try { execSync(`ffmpeg -y -loglevel error -i "${out}/next.webm" -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart "${out}/next.mp4"`); } catch (e) { console.log('no mp4:', String(e.message).slice(0, 120)); }
console.log('errors', JSON.stringify(errs)); console.log(`${out}/next.mp4`);
