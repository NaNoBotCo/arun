// Drawn shadows against the shade kernel: node test/touch-shade.mjs [outDir]
// Picks a tall building with clear ground downwind of its shadow at three times of day, then compares the
// built page's picture with shadows on and off along the shadow's axis. The last darkened step on that line is
// the drawn shadow's far edge; it has to sit where the kernel's shadow tip is. Frames go to the out folder.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
import * as SH from '../src/kernels/shade.js';

const out = process.argv[2] || 'test/results/touch/shade'; mkdirSync(out, { recursive: true });
const T = (h, mi = 0) => h * 60 + mi - 900;                       // minutes from the scenario's zero (15:00 on 27 Nov)
const DAY = SH.dayStartUtc(2026, 11, 27);
const dateAt = (h, mi = 0) => new Date(DAY + (h * 60 + mi) * 60000);
const list = SH.decodeBuildings(readFileSync(new URL('../data/buildings.bin', import.meta.url)));
const idx = SH.createShadeIndex(list, 100);
const R = []; const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };

// ---- a tall building whose shadow axis is clear of every other building at the three test times ----
const TIMES = [[8, 0], [12, 0], [15, 0]];
const convex = B => { let sg = 0; for (let k = 0; k < B.n; k++) { const a = k, c = (k + 1) % B.n, d = (k + 2) % B.n, cr = (B.xs[c] - B.xs[a]) * (B.ys[d] - B.ys[c]) - (B.ys[c] - B.ys[a]) * (B.xs[d] - B.xs[c]); if (Math.abs(cr) < 1e-6) continue; if (!sg) sg = Math.sign(cr); else if (Math.sign(cr) !== sg) return false; } return true; };
function pick() {
  const rows = [];
  for (let b = 0; b < list.length; b++) { const B = list[b]; if (B.h < 40 || B.h > 120 || B.n > 6 || !convex(B)) continue; let cx = 0, cy = 0; for (let k = 0; k < B.n; k++) { cx += B.xs[k]; cy += B.ys[k]; } cx /= B.n; cy /= B.n; if (Math.hypot(cx, cy) > 9000 || SH.buildingAt(idx, cx, cy) !== b) continue; rows.push({ b, cx, cy, B }); }
  rows.sort((p, q) => Math.hypot(p.cx, p.cy) - Math.hypot(q.cx, q.cy));
  for (const r of rows) {
    const axes = [];
    for (const [h, mi] of TIMES) {
      const v = SH.sunVector(dateAt(h, mi)), L = SH.shadowLength(r.B.h, v.el);
      let tip = -1, gap = false; const foreign = [];
      for (let s = 0; s <= L + 40; s += 0.25) {
        const x = r.cx - v.dx * s, y = r.cy - v.dy * s, q = SH.inShade(idx, x, y, v.az, v.el), at = SH.buildingAt(idx, x, y);
        if (q.shade && q.by === r.b) { if (tip >= 0 && s - tip > 0.3) gap = true; tip = s; }
        else if (q.shade || (at >= 0 && at !== r.b)) foreign.push(s);
      }
      // nothing else may shade or stand on the axis up to 16 m past the tip (the window the picture is read in)
      const other = gap || foreign.some(s => s < tip + 16);
      if (other || tip < 0 || L > 300) break;
      axes.push({ h, mi, v, L, tip });
    }
    if (axes.length === TIMES.length) return { ...r, axes };
  }
  throw new Error('no isolated tall building');
}
const P = pick();
console.log(`building ${P.b}: ${P.B.h} m at ${P.cx.toFixed(0)}, ${P.cy.toFixed(0)}; tips ${P.axes.map(a => a.tip.toFixed(1)).join(' / ')} m`);

const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
await page.goto(base + '?nocoach&lang=en&shot&tier=high');
await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 30000 });
await page.evaluate(() => __touch.play(false));
const frames = n => page.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
check('shadows are on, the context has a stencil buffer', await page.evaluate(() => __world.shadows && __world.renderer.getContext().getContextAttributes().stencil));

// keep the canvas as pixels inside the page (the page holds its drawing buffer with ?shot) and read ratios there
const grab = async name => { await frames(3); return page.evaluate(name => { const c = document.querySelector('#world'), t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const g = t.getContext('2d'); g.drawImage(c, 0, 0); (window.__imgs ||= {})[name] = g.getImageData(0, 0, c.width, c.height); return c.width / c.getBoundingClientRect().width; }, name); };
// picture with shadows on / picture with shadows off, along the axis points (css pixels): ratio of 3 x 3 mean luminances
const ratios = (axis, from, to, step = 0.5) => page.evaluate(([cx, cy, dx, dy, from, to, step]) => {
  const A = __imgs.on, B = __imgs.off, k = A.width / document.querySelector('#world').getBoundingClientRect().width;
  const lum = (I, px, py) => { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = Math.round(px) + i, y = Math.round(py) + j; if (x < 0 || y < 0 || x >= I.width || y >= I.height) continue; const o = (y * I.width + x) * 4; s += I.data[o] * 0.3 + I.data[o + 1] * 0.55 + I.data[o + 2] * 0.15; n++; } return n ? s / n : NaN; };
  const o = []; for (let s = from; s <= to; s += step) { const p = __world.project(cx - dx * s, cy - dy * s, 0); o.push({ s, vis: p.on, r: p.on ? lum(A, p.x * k, p.y * k) / Math.max(1, lum(B, p.x * k, p.y * k)) : NaN }); }
  return o;
}, [P.cx, P.cy, axis.v.dx, axis.v.dy, from, to, step]);

for (const a of P.axes) {
  const name = `${String(a.h).padStart(2, '0')}:${String(a.mi).padStart(2, '0')}`, m = T(a.h, a.mi);
  const mid = [P.cx - a.v.dx * a.L / 2, P.cy - a.v.dy * a.L / 2];
  const pose = { x: mid[0], y: mid[1], dist: Math.max(260, a.L * 2.6), az: Math.atan2(a.v.dy, a.v.dx), el: 1.0 };
  await page.evaluate(([m, p]) => { document.querySelector('#title').classList.add('gone'); __world.flyTo(p, 0); __touch.setTime(m); }, [m, pose]);
  await page.evaluate(() => __world.setShadows(true));
  await grab('on'); await page.screenshot({ path: `${out}/close-${name.replace(':', '')}.png` });
  await page.evaluate(() => __world.setShadows(false)); const scale = await grab('off'); await page.evaluate(() => __world.setShadows(true));
  const ratio = await ratios(a, Math.max(0, a.tip - 14), a.tip + 14);
  // far edge: the last darkened step of the run that reaches the kernel's tip
  let edge = -1; for (const q of ratio) { if (q.vis && q.r < 0.9) edge = q.s; else if (q.s > a.tip + 2) break; }
  const inside = ratio.filter(q => q.vis && q.s > a.tip - 12 && q.s < a.tip - 2).map(q => q.r), beyond = ratio.filter(q => q.vis && q.s > a.tip + 3 && q.s < a.tip + 13).map(q => q.r);
  const pxm = 1 / (scale * (await page.evaluate(([cx, cy, dx, dy, s]) => { const p = __world.project(cx - dx * s, cy - dy * s, 0), q = __world.project(cx - dx * (s + 1), cy - dy * (s + 1), 0); return Math.hypot(p.x - q.x, p.y - q.y); }, [P.cx, P.cy, a.v.dx, a.v.dy, a.tip])));
  check(`${name}: drawn far edge at the kernel tip`, edge >= 0 && Math.abs(edge - a.tip) <= 1.5 + pxm, `kernel ${a.tip.toFixed(1)} m, drawn ${edge} m, one pixel = ${(pxm / scale).toFixed(2)} m, shadow ${a.L.toFixed(0)} m, sun ${a.v.el.toFixed(1)}°`);
  check(`${name}: dark inside the tip, unchanged beyond`, inside.length > 5 && Math.max(...inside) < 0.9 && beyond.length > 5 && Math.min(...beyond) > 0.97, `inside ${Math.min(...inside).toFixed(2)}–${Math.max(...inside).toFixed(2)}, beyond ${Math.min(...beyond).toFixed(2)}–${Math.max(...beyond).toFixed(2)}`);
  check(`${name}: one even tone through the shadow (stencil: no double darkening)`, Math.max(...inside) - Math.min(...inside) < 0.08, `spread ${(Math.max(...inside) - Math.min(...inside)).toFixed(3)}`);
}

// night: the ground where the 08:00 shadow lay is unchanged by the shadow pass
{
  const a = P.axes[0], pose = { x: P.cx - a.v.dx * a.L / 2, y: P.cy - a.v.dy * a.L / 2, dist: Math.max(260, a.L * 2.6), az: Math.atan2(a.v.dy, a.v.dx), el: 1.0 };
  await page.evaluate(([m, p]) => { __world.flyTo(p, 0); __touch.setTime(m); }, [T(22, 0), pose]);
  await grab('on'); await page.evaluate(() => __world.setShadows(false)); await grab('off'); await page.evaluate(() => __world.setShadows(true));
  const q = (await ratios(a, a.tip - 12, a.tip - 2)).filter(x => x.vis);
  check('22:00: no shadows under the moon', q.length > 10 && Math.min(...q.map(x => x.r)) > 0.98, `ratios ${Math.min(...q.map(x => x.r)).toFixed(2)}–${Math.max(...q.map(x => x.r)).toFixed(2)}`);
  check('22:00: shadow group hidden', await page.evaluate(() => __world.scene.children.filter(c => c.type === 'Group').every(g => !g.visible)));
}

// frames: three times at the opening view and close in
for (const [h, mi] of [[8, 0], [12, 0], [16, 30]]) {
  const name = `${String(h).padStart(2, '0')}${String(mi).padStart(2, '0')}`;
  await page.evaluate(m => { __world.flyTo({ x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, 0); __touch.setTime(m); }, T(h, mi)); await frames(4); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/open-${name}.png` });
  await page.evaluate(m => { __world.flyTo({ x: -1500, y: 200, dist: 1600, az: 0.5, el: 0.55 }, 0); }, 0); await frames(4); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/city-${name}.png` });
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
writeFileSync(`${out}/check.json`, JSON.stringify({ building: P.b, height: P.B.h, results: R }, null, 1));
await browser.close(); srv.close();
const bad = R.filter(r => !r.ok); console.log(`${R.length - bad.length}/${R.length} checks`); process.exit(bad.length ? 1 : 0);
