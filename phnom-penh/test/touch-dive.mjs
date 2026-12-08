// Falling into the street (src/touch/dive.js): in from the map, the phone turns the view, the simulated hour
// is drawn over the real photo, and every way back up. node test/touch-dive.mjs [outDir]
// Phone upright, phone on its side, laptop; then reduced motion and Khmer. Screenshots go to outDir to look at.
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/dive';
mkdirSync(out, { recursive: true });
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = []; const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
const lumOf = rgb => { const m = rgb.match(/[\d.]+/g).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
const angle = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

async function open(size, { query = '?nocoach', reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.dsf, hasTouch: size.touch, isMobile: size.touch, reducedMotion });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + query);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 40000 });
  const cdp = await ctx.newCDPSession(page);
  const cam = () => page.evaluate(() => { const c = __world.ctrl; return { az: c.az, el: c.el, dist: c.dist, x: c.target.x, z: c.target.z }; });
  const st = () => page.evaluate(() => __dive.state());
  const isOpen = () => page.waitForFunction(() => { const s = __dive.state(); return s.phase === 'open' && s.loaded; }, null, { timeout: 8000 });
  const closed = () => page.waitForFunction(() => __dive.active === -1 && document.querySelector('#dive').hidden && !__world.ctrl.anim, null, { timeout: 5000 }).then(() => true, () => false);
  return { ctx, page, errs, cdp, cam, st, isOpen, closed };
}
const samePose = (a, b) => Math.abs(a.az - b.az) < 0.01 && Math.abs(a.el - b.el) < 0.01 && Math.abs(a.dist - b.dist) / a.dist < 0.01 && Math.hypot(a.x - b.x, a.z - b.z) < 0.01 * a.dist;

const SIZES = [{ id: 'phone', w: 390, h: 844, touch: true, dsf: 2 }, { id: 'side', w: 844, h: 390, touch: true, dsf: 2 }, { id: 'laptop', w: 1366, h: 768, touch: false, dsf: 1 }];
for (const size of SIZES) {
  const P = `${size.id}: `;
  const { ctx, page, errs, cdp, cam, st, isOpen, closed } = await open(size);
  const shot = name => page.screenshot({ path: `${out}/${size.id}-${name}.png` });
  const pose0 = await cam(), mapBearing = ((-pose0.az * 180 / Math.PI) % 360 + 360) % 360;
  // in
  check(P + 'enter says yes for a corner with a photo', await page.evaluate(() => __touch.dive(0)) === true);
  await page.waitForFunction(() => __dive.state().phase === 'in', null, { timeout: 8000 }); await page.waitForTimeout(330); await shot('1-iris');
  await isOpen(); await page.waitForTimeout(1100);
  let s = await st();
  // 7 Dec: the photo stops at the tab bar on a phone, starts after the mode rail on its side and on a laptop, and stops at the time bar on a laptop
  const box = await page.evaluate(() => { const r = document.querySelector('#dive').getBoundingClientRect(), md = document.querySelector('#modes').getBoundingClientRect(), tb = document.querySelector('#timebar').getBoundingClientRect(), m = __touch.mode(); return { w: r.width, h: r.height, left: r.left, bottom: r.bottom, wantL: m === 'tall' ? 0 : md.right + (m === 'wide' ? __touch.panel() : 0), wantB: m === 'tall' ? md.top : m === 'side' ? innerHeight : tb.top, clip: document.querySelector('#dive').style.clipPath }; });
  check(P + 'the photo fills the map and leaves the tabs and the time bar', Math.abs(box.left - box.wantL) < 2 && Math.abs(box.left + box.w - size.w) < 2 && Math.abs(box.bottom - box.wantB) < 2 && !box.clip, `${box.w} × ${box.h} from x=${box.left} (want ${box.wantL}), bottom ${box.bottom} (want ${box.wantB})`);
  check(P + 'the photo is drawn (not black)', s.lum > 25, `mean brightness ${s.lum.toFixed(0)}`);
  check(P + 'it faces the way the map faced', angle(s.bearing, mapBearing) < 1, `photo ${s.bearing.toFixed(1)}°, map ${mapBearing.toFixed(1)}°`);
  check(P + 'the view has levelled out', Math.abs(s.lat) < 0.5, `lat ${s.lat.toFixed(1)}°, fov ${s.fov.toFixed(0)}°`);
  const fits = await page.evaluate(() => { const B = document.querySelector('#dive').getBoundingClientRect(); return [...document.querySelectorAll('#dive .dv-strip, #dive .dv-up, #dive .dv-n, #dive .dv-credit')].every(e => { const r = e.getBoundingClientRect(); return r.left >= B.left - 0.5 && r.right <= B.right + 0.5 && r.bottom <= B.bottom + 0.5 && r.top >= B.top - 0.5; }); });
  const up = await page.evaluate(() => { const r = document.querySelector('.dv-up').getBoundingClientRect(); return [r.width, r.height, document.querySelector('.dv-up').getAttribute('aria-label')]; });
  check(P + 'readings and buttons sit inside the box; the way up is 48 px and named', fits && up[0] >= 44 && up[1] >= 44 && !!up[2], `up ${up[0]} × ${up[1]} "${up[2]}"`);
  // 8 Dec: the folded time bar's round button stays over the photo; nothing of the photo's sits under it
  const under = await page.evaluate(() => { const p = document.querySelector('#play').getBoundingClientRect(); if (!p.width) return []; return [...document.querySelectorAll('#dive button:not([hidden]), #dive a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom; }).map(e => e.className); });
  check(P + 'no photo button sits under the time bar button', under.length === 0, under.join(' '));
  const credit = await page.evaluate(() => { const a = document.querySelector('.dv-credit'), r = a.getBoundingClientRect(); return { t: a.textContent, href: a.href, h: r.height }; });
  check(P + 'the photo credit links to Mapillary with its licence', /Mapillary · CC BY-SA 4\.0/.test(credit.t) && /mapillary\.com\/app\/\?pKey=\d+/.test(credit.href) && credit.h >= 44, `${credit.t} (${credit.h.toFixed(0)} px tall)`);
  const cut = await page.evaluate(() => [...document.querySelectorAll('#dive .dv-n b, #dive .dv-n span')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.textContent));
  check(P + 'no reading is cut short', cut.length === 0, cut.join(' | '));
  const nums0740 = await page.evaluate(() => document.querySelector('.dv-nums').innerText);
  const tint0740 = lumOf(s.tint);
  await shot('2-0740');
  // the phone turns the view
  await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta: 90, gamma: 0 }); await page.waitForTimeout(250);
  const b0 = (await st()).bearing;
  await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 330, beta: 90, gamma: 0 }); await page.waitForTimeout(700);
  let g = await st();
  check(P + 'turning the phone 30° right turns the view 30° right', g.gyro && angle(g.bearing, b0 + 30) < 2, `${b0.toFixed(1)}° → ${g.bearing.toFixed(1)}°`);
  await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 330, beta: 70, gamma: 0 }); await page.waitForTimeout(700);
  g = await st();
  check(P + 'tipping the phone 20° down looks 20° down', Math.abs(g.lat + 20) < 2, `lat ${g.lat.toFixed(1)}°`);
  await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta: 90, gamma: 0 }); await page.waitForTimeout(600);
  await cdp.send('DeviceOrientation.clearDeviceOrientationOverride');
  // the simulated hour over the photo
  await page.evaluate(m => __touch.setTime(m), T(0, 16, 25)); await page.waitForTimeout(2200);
  s = await st();
  const nums1625 = await page.evaluate(() => document.querySelector('.dv-nums').innerText);
  check(P + '16:25: rain is drawn over the photo and said to be simulated', s.rain > 5 && s.wxPixels > 300 && await page.evaluate(() => !document.querySelector('.dv-wxn').hidden), `rain ${s.rain.toFixed(1)} mm/h, water ${s.water.toFixed(1)} cm, ${s.wxPixels} drawn samples`);
  check(P + 'readings follow the time bar', nums1625 !== nums0740, nums1625.replace(/\n/g, ' '));
  await shot('3-1625');
  await page.evaluate(m => __touch.setTime(m), T(0, 17, 10)); await page.waitForTimeout(2200); await shot('4-1710');
  await page.evaluate(m => __touch.setTime(m), T(0, 20, 30)); await page.waitForTimeout(2200);
  s = await st();
  check(P + '20:30: the photo is darker than at 07:40', lumOf(s.tint) < tint0740 * 0.6, `light ${tint0740.toFixed(0)} → ${lumOf(s.tint).toFixed(0)}`);
  await shot('5-2030');
  // then and now
  if (await page.evaluate(() => !document.querySelector('.dv-then').hidden)) {
    await page.evaluate(m => __touch.setTime(m), T(0, 7, 40)); await page.waitForTimeout(1500);
    await page.click('.dv-then'); await page.waitForTimeout(1200);
    const th = await page.evaluate(() => ({ on: __dive.state().then, credit: document.querySelector('.dv-credit').textContent, label: document.querySelector('.dv-then').textContent }));
    check(P + 'the older photo of the same corner, with its own credit', th.on && /2023/.test(th.credit), `${th.label} · ${th.credit}`);
    await shot('6-then');
    await page.click('.dv-then'); await page.waitForTimeout(900);
  }
  // back up: the round button, and the map is where it was
  await page.evaluate(m => __touch.setTime(m), T(0, 7, 40));
  await page.click('.dv-up'); await page.waitForTimeout(380); await shot('7-rising');
  check(P + 'the round button rises back to the sky', await closed());
  let pose1 = await cam();
  check(P + 'the map is where it was', samePose(pose0, pose1), JSON.stringify(Object.fromEntries(Object.entries(pose1).map(([k, v]) => [k, +v.toFixed(3)]))));
  // back up: the phone's back button
  await page.evaluate(() => __touch.dive(4)); await isOpen();
  const pushed = (await st()).pushed;
  await page.evaluate(() => history.back());
  check(P + 'the back button rises back to the sky', pushed && await closed());
  check(P + 'the map is where it was (2)', samePose(pose0, await cam()));
  // back up: Esc
  await page.evaluate(() => __touch.dive(7)); await isOpen();
  await page.keyboard.press('Escape');
  check(P + 'Esc rises back to the sky', await closed());
  // back up: a pinch past the widest view (touch), or the wheel (mouse)
  await page.evaluate(() => __touch.dive(0)); await isOpen(); await page.waitForTimeout(1500);
  if (size.touch) {
    const cx = size.w / 2, cy = size.h * 0.4;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 110, y: cy, id: 0 }, { x: cx + 110, y: cy, id: 1 }] });
    for (let k = 1; k <= 12; k++) { const d = 110 - 6.5 * k; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - d, y: cy, id: 0 }, { x: cx + d, y: cy, id: 1 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(size.w / 2, size.h * 0.4);
    for (let k = 0; k < 14; k++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(30); }
  }
  check(P + (size.touch ? 'a pinch past the widest view rises back to the sky' : 'wheeling out past the widest view rises back to the sky'), await closed());
  { const c3 = await cam(); check(P + 'the map is where it was (3)', samePose(pose0, c3), JSON.stringify(Object.fromEntries(Object.entries(c3).map(([k, v]) => [k, +v.toFixed(3)])))); }
  // a corner whose photo will not load
  await page.route('**/pano/J-03.jpg', r => r.abort());
  const first = await page.evaluate(() => __touch.dive(2));
  const gone = await closed();
  const after = await page.evaluate(() => ({ has: __dive.has(2), again: __touch.dive(2) }));
  check(P + 'a corner whose photo will not load closes by itself and then says no', gone && after.has === false && after.again === false && samePose(pose0, await cam()), `first ${first}, then has ${after.has}, enter ${after.again}`);
  check(P + 'a corner that does not exist says no', await page.evaluate(() => __touch.dive(99)) === false);
  check(P + 'no page errors', errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}

// a small phone: everything still fits, in the storm when the numbers are longest
{
  const { ctx, page, errs, isOpen } = await open({ id: 'small', w: 360, h: 640, touch: true, dsf: 2 });
  await page.evaluate(() => __touch.dive(0)); await isOpen(); await page.waitForTimeout(1500);
  let cutAll = [];
  for (const m of [T(0, 7, 40), T(0, 16, 15), T(0, 16, 40), T(0, 17, 30)]) {
    await page.evaluate(m => __touch.setTime(m), m); await page.waitForTimeout(500);
    cutAll.push(...await page.evaluate(() => [...document.querySelectorAll('#dive .dv-n b, #dive .dv-n span')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.textContent)));
  }
  const fits = await page.evaluate(() => { const B = document.querySelector('#dive').getBoundingClientRect(), r = document.querySelector('.dv-strip').getBoundingClientRect(); return r.left >= B.left && r.right <= B.right && r.bottom <= B.bottom && r.height < B.height * 0.36; });
  check('small phone (360 × 640): no reading is cut short and the strip takes under 36% of the photo', cutAll.length === 0 && fits, cutAll.join(' | '));
  await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/small-1730.png` });
  check('small phone: no page errors', errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}
// reduced motion: a plain fade, no flight, no gyroscope
{
  const { ctx, page, errs, cdp, cam, st, isOpen, closed } = await open(SIZES[0], { reducedMotion: 'reduce' });
  const pose0 = await cam();
  await page.evaluate(() => __touch.dive(0)); await isOpen(); await page.waitForTimeout(400);
  const pose1 = await cam(), s = await st(), clip = await page.evaluate(() => document.querySelector('#dive').style.clipPath);
  await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 300, beta: 90, gamma: 0 }); await page.waitForTimeout(400);
  const s2 = await st();
  check('reduced motion: the photo fades in, the map stays put, the phone does not turn the view', samePose(pose0, pose1) && !clip && s.lum > 25 && Math.abs(s.lat) < 0.5 && !s2.gyro && angle(s2.bearing, s.bearing) < 0.1, `lat ${s.lat}, clip "${clip}"`);
  await page.click('.dv-up');
  check('reduced motion: the round button closes it', await closed());
  check('reduced motion: no page errors', errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}
// Khmer and Thai words
for (const lang of ['km', 'th']) {
  const { ctx, page, errs, isOpen } = await open(SIZES[0], { query: `?nocoach&lang=${lang}` });
  await page.evaluate(() => __touch.dive(0)); await isOpen(); await page.waitForTimeout(1500);
  await page.evaluate(m => __touch.setTime(m), T(0, 16, 40)); await page.waitForTimeout(2000);
  const t = await page.evaluate(() => ({ sim: document.querySelector('.dv-sim').textContent, wx: document.querySelector('.dv-wxn').textContent, up: document.querySelector('.dv-up').getAttribute('aria-label'), nums: document.querySelector('.dv-nums').innerText, credit: document.querySelector('.dv-credit').textContent }));
  const script = lang === 'km' ? /[ក-៿]/ : /[฀-๿]/;
  const cut = await page.evaluate(() => [...document.querySelectorAll('#dive .dv-n b, #dive .dv-n span')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.textContent));
  check(`${lang}: no reading is cut short`, cut.length === 0, cut.join(' | '));
  check(`${lang}: the words are in the reader's language`, [t.sim, t.wx, t.up, t.nums, t.credit].every(x => script.test(x)), `${t.sim} · ${t.up}`);
  await page.screenshot({ path: `${out}/phone-${lang}-1640.png` });
  check(`${lang}: no page errors`, errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}
writeFileSync('test/results/touch/dive.json', JSON.stringify(R, null, 1));
console.log(`${R.filter(r => r.ok).length}/${R.length}`);
await browser.close(); srv.close();
