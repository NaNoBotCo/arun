// An older Android phone, as near as a Mac can play one: node test/touch-android.mjs
// A 360 × 760 screen at 2× pixels, 2 GB of memory and four cores reported, the processor slowed 12× (about a 2018
// budget phone; --cpu N for another). Every layer on. Measures how long the page takes to open, how busy the processor is while the map
// sits still and while it pans, how many frames it draws, and what the graphics chip is asked to draw.
// The Mac's graphics chip is not slowed: draw calls, triangles and pixels stand in for it.
//   ARUN_FILE=… to test another build · --tier low|mid to force one
import { CHROMIUM, GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('test/results/touch', { recursive: true });
const file = process.env.ARUN_FILE || 'dist/arun-touch.html';
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const srv = createServer((q, r) => { if (/^\/(pano|photo)/.test(q.url)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/html' }); r.end('<script>window.__ARUN_MODE = "storm"</script>' + readFileSync(file, 'utf8')); }).listen(0);
const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: GPU_ARGS });
const R = []; const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const UA = 'Mozilla/5.0 (Linux; Android 9; SM-J600G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const CPU = +(arg("--cpu") || 12);

async function phone(q, { mem = 2, cores = 4, cpu = CPU } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA });
  await ctx.addInitScript(([m, c]) => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => m }); Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => c }); }, [mem, cores]);
  await ctx.route(/^https:\/\/(arun-live\.nanobotco\.workers\.dev|api\.mapbox\.com)\//, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const t0 = Date.now();
  await page.goto(base + '?lang=en&nocoach=1&noflow=1' + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 180000 });
  const boot = Date.now() - t0;
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 60000 });
  await page.evaluate(() => { for (const k of Object.keys(__S.layers)) __S.layers[k] = true; });
  await page.waitForTimeout(2500);
  return { ctx, page, cdp, errs, boot };
}
const menuOf = page => page.evaluate(async () => { document.querySelector('#layers').click(); await new Promise(r => setTimeout(r, 300)); const m = [...document.querySelectorAll('.menu [role^="menuitem"]')].map(e => e.textContent.trim() + (e.getAttribute('aria-checked') === 'true' ? ' ✓' : '')); document.querySelector('#layers').click(); return m; });
const metrics = async cdp => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
// processor busy share and frames drawn over ms; `act` runs during the window (a pan)
async function sample(page, cdp, ms, act) {
  await page.evaluate(() => { window.__fr = 0; const f = () => { window.__fr++; window.__frId = requestAnimationFrame(f); }; window.__frId = requestAnimationFrame(f); window.__w0 = __world.renderer.info.render.frame; });
  const a = await metrics(cdp), t0 = Date.now();
  if (act) await act(); const left = ms - (Date.now() - t0); if (left > 0) await page.waitForTimeout(left);
  const b = await metrics(cdp), dt = (Date.now() - t0) / 1000;
  const r = await page.evaluate(() => { cancelAnimationFrame(window.__frId); const i = __world.renderer.info; return { drawn: i.render.frame - window.__w0, calls: i.render.calls, tris: i.render.triangles, px: __world.renderer.getPixelRatio(), heap: performance.memory ? performance.memory.usedJSHeapSize : 0, tier: __ready.tier, light: !!(__touch.light && __touch.light()) }; });
  const busy = (b.TaskDuration - a.TaskDuration) / dt;      // share of one core, already under the 6× slowdown
  return { busy, fps: r.drawn / dt, ...r };
}
const pan = (page, cdp) => async () => {
  for (let k = 0; k < 3; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 420 }] });
    for (let i = 1; i <= 20; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180 + (k % 2 ? -1 : 1) * i * 6, y: 420 - i * 3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
};
const fmt = s => `${s.fps.toFixed(0)} frames/s, processor ${(s.busy * 100).toFixed(0)}% busy, ${s.calls} draw calls, ${(s.tris / 1000).toFixed(0)}k triangles, pixel ratio ${s.px}, heap ${(s.heap / 1e6).toFixed(0)} MB`;

const out = {};
const tiers = arg('--tier') ? [arg('--tier')] : [null];
for (const t of tiers) {
  const { ctx, page, cdp, errs, boot } = await phone(t ? '&tier=' + t : '');
  const start = await sample(page, cdp, 5000);
  const t1 = Date.now(); await page.waitForFunction(() => __world.blocksWaiting === 0 && (!__touch.cityReady || __touch.cityReady()), null, { timeout: 300000, polling: 500 });
  const settle = Date.now() - t1 + 7500; await page.waitForTimeout(3000);
  const still = await sample(page, cdp, 5000), moving = await sample(page, cdp, 5000, pan(page, cdp));
  out[t || 'auto'] = { boot, settle, start, still, moving, errs };
  console.log(`\n${t || 'auto'} (${still.tier}${still.light ? ', light' : ''}) · opens in ${(boot / 1000).toFixed(1)} s`);
  console.log('  first 5 s: ' + fmt(start) + `\n  start-up work done ${(settle / 1000).toFixed(0)} s after the page opened`); console.log('  settled:   ' + fmt(still)); console.log('  panning:   ' + fmt(moving));
  if (!t) {
    check('a 2 GB, 4-core Android phone gets the light settings', still.tier === 'low' && still.light, `tier ${still.tier}`);
    check('sitting still, the light page leaves the processor mostly free (under 45% of one core)', still.busy < 0.45, `${(still.busy * 100).toFixed(0)}%`);
    check('sitting still with nothing moving but the dots, it draws at most 31 frames a second', still.fps <= 31, `${still.fps.toFixed(1)}`);
    check('panning still draws at least 20 frames a second', moving.fps >= 20, `${moving.fps.toFixed(1)}`);
    check('one screen pixel per pixel drawn', still.px === 1, `${still.px}`);
    check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
    out.menuLight = await menuOf(page);
    check('the layers menu says the light version is on', out.menuLight.includes('Light version (older phones) ✓'), out.menuLight.join(', '));
    // the person's own choice: the full version, kept after the page opens again
    const m0 = await page.evaluate(() => __S.m);
    await page.evaluate(() => { document.querySelector('#layers').click(); });
    await page.waitForTimeout(300);
    await Promise.all([page.waitForNavigation(), page.evaluate(() => [...document.querySelectorAll('.menu [role^="menuitem"]')].find(e => /^Light version/.test(e.textContent)).click())]);
    await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 180000 });
    const full = await page.evaluate(() => ({ light: __touch.light(), tier: __ready.tier, px: __world.renderer.getPixelRatio(), m: __S.m }));
    check('switched off, the old phone gets the full version at the same minute', !full.light && full.tier === 'mid' && full.px > 1 && full.m === m0, JSON.stringify(full));
    await page.reload(); await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 180000 });
    check('and keeps it the next time it opens', await page.evaluate(() => !__touch.light() && __ready.tier === 'mid'));
    await Promise.all([page.waitForNavigation(), page.evaluate(() => __touch.chooseLight(true))]);
    await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 180000 });
    check('switched on again, it is light again', await page.evaluate(() => __touch.light() && __ready.tier === 'low'));
  }
  await ctx.close();
}
if (!arg('--tier')) {
  // a newer phone (8 GB, eight cores, not slowed) keeps the full settings
  const { ctx, page, errs } = await phone('', { mem: 8, cores: 8, cpu: 1 });
  await page.waitForTimeout(9000);
  const f = await page.evaluate(() => ({ light: __touch.light(), px: __world.renderer.getPixelRatio(), shade: __S.layers.shade }));
  check('a newer phone keeps 60 frames a second and sharper pixels', !f.light && f.px > 1, JSON.stringify(f));
  const mf = await menuOf(page);
  const nl = a => a.filter(x => !/^Light version/.test(x));
  check('the light phone has every layer the newer one has, on or off the same', mf.length > 5 && JSON.stringify(nl(mf)) === JSON.stringify(nl(out.menuLight)), mf.join(', ') + ' | light: ' + (out.menuLight || []).join(', '));
  check('on the newer phone the light version is offered, not on', mf.includes('Light version (older phones)'), mf.join(', '));
  await ctx.close();
}
writeFileSync('test/results/touch/android.json', JSON.stringify({ checks: R, out }, null, 1));
await browser.close(); srv.close();
const bad = R.filter(r => !r.ok).length; console.log(`\n${R.length - bad}/${R.length}`); process.exit(bad ? 1 : 0);
