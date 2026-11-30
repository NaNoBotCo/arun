// The light through the day, checked by its numbers: node test/touch-light.mjs
// Night is blue and lit, the haze leaves the night alone, lightning strikes in heavy rain a few seconds apart
// and not at all with reduced motion, and a small phone's settings load without errors.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const EXE = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const file = process.env.ARUN_FILE || 'dist/arun-touch.html';
const srv = createServer((q, r) => { if (/^\/(pano|photo)/.test(q.url)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/html' }); r.end('<script>window.__ARUN_MODE = "storm"</script>' + readFileSync(file, 'utf8')); }).listen(0);
const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;
const R = []; const check = (name, ok, note = '') => { R.push({ name, ok, note }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
async function open(q) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '?nocoach&lang=en' + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 40000 });
  return { ctx, page, errs };
}
const U = (page, m) => page.evaluate(m => { __touch.setTime(m); const u = __world.U, c = v => [v.r, v.g, v.b].map(x => +x.toFixed(3));
  const lamps = __world.scene.children.find(o => o.isPoints && o.geometry.attributes.aK);
  return { night: u.uNight.value, twi: u.uTwi.value, gold: u.uGold.value, dusk: u.uDusk.value, amb: c(u.uAmb.value), sun: c(u.uSunCol.value), hor: c(u.uSkyHor.value), fog: c(__world.scene.fog.color), lamps: lamps && lamps.visible, n: lamps && lamps.geometry.attributes.aK.count, lights: !!u.uLights.value, exp: __world.renderer.toneMappingExposure }; }, m);
{
  const { ctx, page, errs } = await open('');
  const noon = await U(page, T(0, 12, 0)), night = await U(page, T(0, 20, 30)), dawn = await U(page, T(0, 6, 25)), storm = await U(page, T(0, 16, 25)), pre = await U(page, T(0, 5, 20));
  check('noon: full day, lamps off', noon.night === 0 && noon.dusk === 0 && noon.lamps === false && noon.gold === 0 && noon.exp === 1, JSON.stringify({ night: noon.night, lamps: noon.lamps }));
  check('night: dark, blue light, lamps on', night.night === 1 && night.dusk === 1 && night.lamps === true && night.amb[2] > night.amb[0] * 2 && night.amb[2] < 0.2, `amb ${night.amb}`);
  check('night: the far city fades to blue, not brown', night.fog[2] > night.fog[0] * 1.5, `fog ${night.fog}`);
  check('the city\'s light is a picture, and there are lamps along the roads', noon.lights && noon.n > 3000, `${noon.n} lamps`);
  check('first light: gold hour on, sun low and warm, lamps still on', dawn.gold > 0.5 && dawn.sun[0] > dawn.sun[2] * 2.5 && dawn.dusk > 0 && dawn.exp > 1.2, `gold ${dawn.gold.toFixed(2)} sun ${dawn.sun} exposure ${dawn.exp.toFixed(2)}`);
  check('before dawn at 05:20: still night', pre.night > 0.9 && pre.lamps === true, `night ${pre.night.toFixed(2)}`);
  check('storm at 16:25: lamps come on under it', storm.lamps === true && storm.dusk < 0.2, `dusk ${storm.dusk.toFixed(2)}`);
  // haze: changes the day's horizon, leaves the night's alone
  const hz = async m => page.evaluate(m => { __touch.setTime(m); __world.setHaze(0); const a = __world.U.uSkyHor.value.clone(); __world.setHaze(1); const b = __world.U.uSkyHor.value.clone(); __world.setHaze(0); return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b); }, m);
  const hd = await hz(T(0, 12, 0)), hn = await hz(T(1, 2, 0));
  check('bad air veils the day sky', hd > 0.15, `change ${hd.toFixed(3)}`);
  check('bad air leaves the night sky alone', hn < 1e-6, `change ${hn.toExponential(1)}`);
  // lightning by hand
  const man = await page.evaluate(async () => { const got = []; __world.onFlash = k => got.push(k); __touch.setTime(-200); const ok = __world.flash(0.8, 100, 200);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const on = __world.U.uFlash.value; await new Promise(r => setTimeout(r, 400)); return { ok, got, on, off: __world.U.uFlash.value, pos: [__world.U.uFlashPos.value.x, __world.U.uFlashPos.value.y] }; });
  check('flash(): one stroke, onFlash told, over within 0.4 s', man.ok === true && man.got.length === 1 && Math.abs(man.got[0] - 0.8) < 1e-9 && man.on > 0 && man.off === 0 && man.pos[0] === 100 && man.pos[1] === 200, JSON.stringify(man));
  // lightning by itself in the storm, and none in dry weather
  const auto = await page.evaluate(async m => { const at = []; __world.onFlash = () => at.push(performance.now()); __touch.setTime(m); await new Promise(r => setTimeout(r, 16000)); return at; }, T(0, 16, 25));
  const gaps = auto.slice(1).map((t, i) => t - auto[i]);
  check('heavy rain: lightning by itself', auto.length >= 1 && auto.length <= 5, `${auto.length} strokes in 16 s`);
  check('strokes are at least 4 s apart', gaps.every(g => g >= 3990), `gaps ${gaps.map(g => Math.round(g)).join(', ') || 'one stroke'}`);
  const dry = await page.evaluate(async m => { let n = 0; __world.onFlash = () => n++; __touch.setTime(m); await new Promise(r => setTimeout(r, 6000)); return n; }, T(0, 12, 0));
  check('dry weather: no lightning', dry === 0, `${dry}`);
  check('no page errors', errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}
{
  const { ctx, page, errs } = await open('&still');
  const r = await page.evaluate(async m => { let n = 0; __world.onFlash = () => n++; __touch.setTime(m); const ok = __world.flash(1); await new Promise(r => setTimeout(r, 7000)); return { ok, n, u: __world.U.uFlash.value }; }, T(0, 16, 25));
  check('reduced motion: no lightning at all', r.ok === false && r.n === 0 && r.u === 0, JSON.stringify(r));
  check('reduced motion: no page errors', errs.length === 0, JSON.stringify(errs));
  await ctx.close();
}
{
  const { ctx, page, errs } = await open('&tier=low');
  const night = await U(page, T(0, 20, 30)); await page.waitForTimeout(800);
  const px = await page.evaluate(() => { const t = __world.U.uLights.value; return [t.image.width, t.image.height]; });
  check('small phone settings: night loads, smaller light picture', night.lamps === true && px[0] === 1024 && errs.length === 0, `${px.join(' × ')} ${JSON.stringify(errs)}`);
  await ctx.close();
}
mkdirSync('test/results/touch', { recursive: true });
writeFileSync('test/results/touch/light.json', JSON.stringify(R, null, 1));
console.log(`${R.filter(r => r.ok).length}/${R.length}`);
await browser.close(); srv.close();
process.exit(R.every(r => r.ok) ? 0 : 1);
