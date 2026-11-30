// Start-up time and frame rate with the CPU slowed, for the built page or any URL: node test/touch-load.mjs [url]
// Headless Chrome on this machine's GPU with the frame cap off; a phone needs its own run.
import { chromium } from 'playwright-core';
import { serve, EXE } from './touch-sizes.mjs';
const arg = process.argv[2];
const srv = arg ? null : serve(); const base = arg || `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const POSES = { whole: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, far: { x: 0, y: 0, dist: 16000, az: 0.2, el: 0.7 }, close: { x: -1500, y: 200, dist: 2500, az: 0.5, el: 0.45 }, edge: { x: -6500, y: -3500, dist: 2500, az: 0.5, el: 0.45 } };
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
for (const tier of ['mid', 'low']) {
  const ready = [], fps = {};
  for (let r = 0; r < 3; r++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: tier === 'low' ? 1 : 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.route(/api\.mapbox\.com/, r => r.abort());   // start-up is timed without the traffic the page asks for at load
    await page.goto(base + `?nocoach&lang=en&tier=${tier}`);
    await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 120000 });
    ready.push(await page.evaluate(() => window.__ready.full));
    await page.waitForTimeout(1500);
    for (const [pn, pose] of Object.entries(POSES)) {
      await page.evaluate(p => { __world.flyTo(p, 0); __touch.setTime(8 * 60 - 900); __touch.play(false); }, pose);
      await page.waitForTimeout(4200);
      (fps[pn] ||= []).push(await page.evaluate(() => __world.fps));
    }
    if (r === 0) console.log(tier, 'buildings', await page.evaluate(() => { let n = 0; __world.scene.traverse(o => { if (o.isMesh && o.geometry.userData && o.geometry.userData.farCount !== undefined) n++; }); return n + ' blocks with a far run'; }), 'triangles drawn at the last pose', await page.evaluate(() => __world.renderer.info.render.triangles));
    await ctx.close();
  }
  console.log(`tier ${tier}, CPU slowed 4x: ready ${med(ready)} ms; fps ` + Object.entries(fps).map(([k, v]) => `${k} ${med(v).toFixed(0)}`).join(', '));
}
await browser.close(); if (srv) srv.close();
