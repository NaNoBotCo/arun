// The look of the map through the day, to stare at: node test/touch-times.mjs [outDir] [sizes] [--fps]
// Phone and laptop, eleven moments (dawn, noon, the storm, dusk, night), two camera poses, the tour
// and the bottom tiles hidden so the scene shows. --fps also prints frames per second, plain and
// with the processor slowed four times. ARUN_FILE=dist/other.html picks another build.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve, EXE, SIZES } from './touch-sizes.mjs';
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const out = args[0] || 'test/results/touch/times';
const only = (args[1] || 'phone,laptop').split(',');
const noShots = process.argv.includes('--no-shots');
const wantFps = process.argv.includes('--fps');
mkdirSync(out, { recursive: true });
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
export const TIMES = [['0520', T(0, 5, 20)], ['0550', T(0, 5, 50)], ['0620', T(0, 6, 20)], ['0740', T(0, 7, 40)], ['1200', T(0, 12, 0)], ['1555', T(0, 15, 55)],
  ['1625', T(0, 16, 25)], ['1710', T(0, 17, 10)], ['1810', T(0, 18, 10)], ['2030', T(0, 20, 30)], ['0200', T(1, 2, 0)]];
// --dawn: the opening sweep instead, 05:20 to 07:40 in eleven steps
const DAWN = [[5, 20], [5, 40], [5, 50], [6, 0], [6, 10], [6, 20], [6, 30], [6, 45], [7, 0], [7, 20], [7, 40]];
if (process.argv.includes('--dawn')) TIMES.splice(0, TIMES.length, ...DAWN.map(([h, mi]) => [`${String(h).padStart(2, '0')}${String(mi).padStart(2, '0')}`, T(0, h, mi)]));
export const POSES = { open: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, close: { x: -1500, y: 200, dist: 2500, az: 0.5, el: 0.45 }, low: { x: -900, y: 400, dist: 4200, az: -0.9, el: 0.2 } };
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
// --fps runs without the screen's 60-a-second cap, so a heavier picture shows as a lower number
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...(wantFps ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
const report = {};
for (const s of SIZES) {
  if (!only.includes(s.id)) continue;
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.dsf, hasTouch: s.touch, isMobile: s.touch && s.w < 900 });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '?nocoach&lang=en' + (process.env.ARUN_Q ? '&' + process.env.ARUN_Q : ''));   // ARUN_Q=tier=low for a small phone's settings
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 40000 });
  await page.addStyleTag({ content: '#alerts,#chips,#coach,#title,#labels{display:none!important}' });
  if (!noShots) for (const [pn, pose] of Object.entries(POSES)) {
    await page.evaluate(p => __world.flyTo(p, 0), pose);
    for (const [name, m] of TIMES) {
      await page.evaluate(m => __touch.setTime(m), m);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/${s.id}-${pn}-${name}.png` });
    }
  }
  if (process.argv.includes('--sky')) {
    // the night sky: low over the river looking toward the moon, and the dawn looking toward the sun
    for (const [name, m, az] of [['night-moon', T(0, 22, 0), 1.16], ['dawn-sun', T(0, 5, 55), -1.92], ['dawn-sun-0625', T(0, 6, 25), -1.92]]) {
      await page.evaluate(([m, az]) => { __world.flyTo({ x: 600, y: 300, dist: 3800, az, el: 0.12 }, 0); __touch.setTime(m); }, [m, az]);
      await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${s.id}-${name}.png` });
    }
  }
  if (process.argv.includes('--flash')) {
    // hold one stroke on (the clock the stroke reads is stopped while it is started), over the middle of the view
    for (const [pn, pose] of Object.entries(POSES)) for (const [name, m] of [['1625', T(0, 16, 25)], ['1700', T(0, 17, 0)]]) {
      await page.evaluate(([m, p]) => { __world.flyTo(p, 0); __touch.setTime(m); const pn = performance.now; performance.now = () => 1e12; __world.flash(1); performance.now = pn; }, [m, pose]);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/${s.id}-${pn}-${name}-flash.png` });
      await page.evaluate(() => { const pn = performance.now; performance.now = () => -1e12; __world.flash(1); performance.now = pn; });
    }
  }
  if (wantFps) {
    const fps = {};
    const cdp = await ctx.newCDPSession(page);
    for (const rate of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      for (const [name, m] of [['noon', T(0, 12, 0)], ['storm', T(0, 16, 25)], ['night', T(0, 20, 30)]]) {
        await page.evaluate(([m, p]) => { __world.flyTo(p, 0); __touch.setTime(m); __touch.play(false); }, [m, POSES.open]);
        await page.waitForTimeout(3200);
        fps[`${name}@${rate}x`] = +(await page.evaluate(() => __world.fps)).toFixed(1);
      }
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    report[s.id] = fps; console.log(s.id, 'fps', JSON.stringify(fps));
  }
  console.log(s.id, 'errors', JSON.stringify(errs));
  await ctx.close();
}
if (wantFps) writeFileSync(`${out}/fps.json`, JSON.stringify(report, null, 1));
await browser.close(); srv.close();
