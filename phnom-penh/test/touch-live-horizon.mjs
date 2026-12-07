// The pass of 1–2 Dec on the published page: node test/touch-live-horizon.mjs [url]
// A first visit holds still; What if opens in place with its list and loom; Water is one card; the street photo stays
// drawn while the panel's edge is dragged (the report of 1 Dec).
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { EXE } from './touch-sizes.mjs';
const url = process.argv[2] || 'https://nanobotco.github.io/arun/city/', out = 'test/results/touch/horizon'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = [], errs = []; const check = (n, ok, note = '') => { R.push({ n, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', n, note); };
const open = async (vp, q, touch) => { const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch }); const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(url + q); await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 90000 }); return { ctx, page }; };
{
  const { ctx, page } = await open({ width: 390, height: 844 }, '?lang=en&noflow=1', true);
  const moved = await page.evaluate(() => new Promise(res => { let n = 0, f = 0, last = null; const t0 = performance.now(); const tick = () => { const c = __world.ctrl, p = [c.target.x, c.target.z, c.dist, c.az, c.el].map(v => v.toFixed(3)).join(); if (last !== null && p !== last) n++; last = p; f++; if (performance.now() - t0 < 15000) requestAnimationFrame(tick); else res({ frames: f, moved: n }); }; tick(); }));
  check('live: a first visit holds still for 15 s', moved.frames > 200 && moved.moved === 0, JSON.stringify(moved));
  await page.evaluate(() => { __touch.tourOff(true); document.querySelector('#modes [data-mode="sim"]').click(); }); await page.waitForTimeout(500);
  const w = await page.evaluate(() => ({ sel: __S.sel && __S.sel.kind, rows: document.querySelectorAll('.wi-row').length, a: document.querySelector('#wi-a').textContent, b: document.querySelector('#wi-b').textContent, what: __touch.what }));
  check('live: What if opens in place with its list and the loom (1 → 4)', w.sel === 'whatif' && w.what === 'today' && w.rows === 6 && w.a === '1' && w.b === '4', JSON.stringify(w));
  await page.evaluate(() => __touch.open({ kind: 'water' })); await page.waitForTimeout(600);
  const water = await page.evaluate(() => ({ chips: document.querySelectorAll('.cchip').length, secs: document.querySelectorAll('#card .wsec').length, river: document.querySelector('#river-v').textContent }));
  check('live: three readings, and Water as one card with rain, river and streets', water.chips === 3 && water.secs === 3 && /\d\.\d\d m/.test(water.river), JSON.stringify(water));
  await page.screenshot({ path: `${out}/live-water.png` }); await ctx.close();
}
{
  const { ctx, page } = await open({ width: 1440, height: 900 }, '?lang=en&noflow=1&nocoach=1', false);
  await page.evaluate(() => __touch.open({ kind: 'j', i: 3 })); await page.waitForFunction(() => __touch.panoBearing() !== null, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(2500);
  await page.evaluate(() => { const cv = document.querySelector('#street .pano-cv'), gl = cv.getContext('webgl2') || cv.getContext('webgl'), W = window.__blank = { frames: -1, blank: 0, on: true }, px = new Uint8Array(4);
    new ResizeObserver(() => { if (!W.on) return; if (W.frames < 0) { W.frames = 0; return; } let s = 0; for (let a = 1; a < 4; a++) for (let b = 1; b < 4; b++) { gl.readPixels(Math.floor(gl.drawingBufferWidth * a / 4), Math.floor(gl.drawingBufferHeight * b / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); s += px[0] + px[1] + px[2]; } W.frames++; if (s === 0) W.blank++; }).observe(document.querySelector('#street')); });
  const g = await (await page.$('#grip')).boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + 300); await page.mouse.down();
  for (let i = 1; i <= 50; i++) { await page.mouse.move(g.x + g.width / 2 + i * 2, g.y + 300); await page.waitForTimeout(16); }
  await page.mouse.up();
  const bl = await page.evaluate(() => { window.__blank.on = false; return { ...window.__blank, sim: getComputedStyle(document.querySelector('#street > canvas:not(.pano-cv)')).visibility }; });
  check('live: dragging the panel\'s edge leaves the street photo drawn, the simulated camera hidden', bl.frames >= 20 && bl.blank === 0 && bl.sim === 'hidden', JSON.stringify(bl));
  await ctx.close();
}
check('live: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
const fail = R.filter(r => !r.ok).length;
writeFileSync(`${out}/live.json`, JSON.stringify({ at: new Date().toISOString(), url, pass: R.length - fail, fail, checks: R }, null, 1));
console.log(`${R.length - fail}/${R.length}`); await browser.close(); process.exit(fail ? 1 : 0);
