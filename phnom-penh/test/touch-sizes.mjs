// The same moments at every screen size, to look at side by side: node test/touch-sizes.mjs [outDir] [lang]
// Phone upright, phone on its side, tablet, laptop, projector. Serves the build with its photo folders.
// ARUN_FILE=dist/other.html picks another build; a fourth argument (phone,laptop) picks sizes.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = process.argv[2] || 'test/results/touch/sizes';
const lang = process.argv[3] || 'en';
mkdirSync(out, { recursive: true });
const DIRS = { pano: 'data/panos', 'pano-then': 'data/panos-old', photo: 'data/photos', things: 'data/things' };
export function serve(file = process.env.ARUN_FILE || 'dist/arun-touch.html') {
  return createServer((q, r) => {
    const m = q.url.split('?')[0].match(/^\/(pano|pano-then|photo|things)\/([\w.-]+)$/);
    if (m) { const p = `${DIRS[m[1]]}/${m[2]}`; if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': p.endsWith('.json') ? 'application/json' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg' }); return r.end(readFileSync(p)); }
    // the suites written for the simulated storm open that world unless the URL names the other (?what=today)
    // and the suites written before 1 Dec expect the camera to move by itself (the opening, the tour's flights): they run in
    // cinematic mode. ARUN_MOTION=default serves the page as a visitor gets it, with the camera still (test/touch-horizon.mjs).
    r.writeHead(200, { 'content-type': 'text/html' }); r.end(`<script>window.__ARUN_MODE = ${JSON.stringify(process.env.ARUN_MODE || 'storm')}; window.__ARUN_MOTION = ${JSON.stringify(process.env.ARUN_MOTION === 'default' ? null : process.env.ARUN_MOTION || 'cine')}</script>` + readFileSync(file, 'utf8'));
  }).listen(0);
}
export const EXE = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
export const SIZES = [
  { id: 'phone', w: 390, h: 844, touch: true, dsf: 2 },
  { id: 'small', w: 360, h: 640, touch: true, dsf: 2 },
  { id: 'side', w: 844, h: 390, touch: true, dsf: 2 },
  { id: 'tablet', w: 1024, h: 768, touch: true, dsf: 1 },
  { id: 'laptop', w: 1366, h: 768, touch: false, dsf: 1 },
  { id: 'wall', w: 1920, h: 1080, touch: false, dsf: 1 },
];
if (realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const only = process.argv[4] ? process.argv[4].split(',') : null;
  const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
  for (const s of SIZES) {
    if (only && !only.includes(s.id)) continue;
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.dsf, hasTouch: s.touch, isMobile: s.touch && s.w < 900 });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(base + '?lang=' + lang);
    await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 40000 });
    const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${s.id}-${name}.png` }); };
    await shot('0-dawn', 2600);
    await page.waitForFunction(() => !__S.opening, null, { timeout: 15000 });
    await shot('1-open', 1800);
    await page.evaluate(() => { __touch.go(2); }); await shot('2-tour-camera', 3200);
    await page.evaluate(m => { __touch.close(); __touch.setTime(m); }, T(0, 15, 50)); await shot('3-dials', 1500);
    await page.evaluate(m => { __touch.setTime(m); }, T(0, 16, 25)); await shot('3-storm', 1500);
    await page.evaluate(() => __touch.open({ kind: 'air' })); await shot('4-air-card', 1200);
    await page.evaluate(m => { __touch.close(); __touch.setTime(m); }, T(0, 20, 30)); await shot('5-night', 1500);
    await page.evaluate(() => { const p = __touch.pose(); __touch.setTime(-440); __touch.hold(p.x + 600, p.y + 200, 600); }); await shot('6-hold', 3600);
    console.log(s.id, 'errors', JSON.stringify(errs));
    await ctx.close();
  }
  await browser.close(); srv.close();
}
