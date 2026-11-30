// Frames per second of one or more builds on a heavy picture (2560 × 1600 drawn, the screen's cap off), so a
// costlier shader shows: node test/touch-fps.mjs <build.html> [<other.html> ...] [--rounds 3]
// Noon, the storm and night at the opening view and close in; builds take turns so drift cancels.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const EXE = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const files = process.argv.slice(2).filter(a => a.endsWith('.html'));
const ri = process.argv.indexOf('--rounds'), rounds = ri > 0 ? +process.argv[ri + 1] : 3;
const oi = process.argv.indexOf('--only'), onlyScenes = oi > 0 ? process.argv[oi + 1].split(',') : null;   // --only close-storm,open-night
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
const SCENES = [['noon', T(0, 12, 0)], ['dawn', T(0, 6, 25)], ['storm', T(0, 16, 25)], ['night', T(0, 20, 30)]];
const POSES = { open: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, close: { x: -1500, y: 200, dist: 2500, az: 0.5, el: 0.45 } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const sum = {};
for (let r = 0; r < rounds; r++) for (const f of files) {
  const srv = createServer((q, res) => { res.writeHead(q.url.startsWith('/pano') || q.url.startsWith('/photo') ? 404 : 200, { 'content-type': 'text/html' }); res.end(q.url.startsWith('/p') ? '' : readFileSync(f)); }).listen(0);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${srv.address().port}/?nocoach&lang=en&tier=high`);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 40000 });
  await page.waitForTimeout(3000);                                      // let the first frames and uploads settle
  for (const [pn, pose] of Object.entries(POSES)) for (const [name, m] of SCENES) {
    if (onlyScenes && !onlyScenes.includes(`${pn}-${name}`)) continue;
    await page.evaluate(([m, p]) => { __world.flyTo(p, 0); __touch.setTime(m); __touch.play(false); }, [m, pose]);
    await page.waitForTimeout(3300);
    const v = await page.evaluate(() => __world.fps);
    ((sum[f] ||= {})[`${pn}-${name}`] ||= []).push(v);
  }
  await ctx.close(); srv.close();
}
await browser.close();
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const keys = Object.keys(sum[files[0]]);
console.log('scene'.padEnd(14), files.map((f, i) => `build ${i + 1}`.padStart(9)).join(''), files.length > 1 ? '   change' : '');
if (process.argv.includes('--all')) for (const f of files) console.log(f.slice(-40), JSON.stringify(Object.fromEntries(Object.entries(sum[f]).map(([k, a]) => [k, a.map(x => Math.round(x))]))));
for (const k of keys) { const v = files.map(f => med(sum[f][k])); console.log(k.padEnd(14), v.map(x => x.toFixed(0).padStart(9)).join(''), files.length > 1 ? `${((v[v.length - 1] / v[0] - 1) * 100).toFixed(0).padStart(7)}%` : ''); }
