// The review of 30 Nov, item by item, as checks on the built page: node test/touch-next.mjs [outDir]
// Major 1–7 (tour, twist, phone on its side, stray taps, loader, wheel zoom, wide screens), minor 1–3
// (whole-city button, layers menu, header backdrop), and what was added with them (the opening, dials on
// warned corners, press and hold, keys). Touch input goes in as real touch events.
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/next'; mkdirSync(out, { recursive: true }); const out_ = out;
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = []; const errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
async function open(vp, q = '?lang=en', { touch = true, wait = true, state } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch && vp.width < 900, storageState: state });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  if (wait) await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}
const cam = page => page.evaluate(() => { const c = __world.ctrl; return { az: c.az, el: c.el, dist: c.dist, x: c.target.x, y: -c.target.z }; });
const ground = (page, x, y) => page.evaluate(([x, y]) => __world.pickGround(x, y), [x, y]);
const sel = page => page.evaluate(() => __S.sel && __S.sel.kind !== 'map' && __S.sel.kind);   // 7 Dec: the Map panel is the resting state, not a card
const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
async function two(cdp, page, from, to, steps = 14) {
  await touch(cdp, 'touchStart', from);
  for (let s = 1; s <= steps; s++) { const u = s / steps; await touch(cdp, 'touchMove', from.map(([x, y], i) => [x + (to[i][0] - x) * u, y + (to[i][1] - y) * u])); await page.waitForTimeout(16); }
  await touch(cdp, 'touchEnd', []); await page.waitForTimeout(250);
}
const T = (d, h, mi = 0) => d * 1440 + h * 60 + mi - 900;

// ---------- major 5: something on screen while the page arrives ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 1.2e6 / 8 * 4, uploadThroughput: 1e6 });   // about 600 kB/s
  const seen = []; let done = false;
  const nav = page.goto(base + '?lang=en', { waitUntil: 'commit' });
  const poll = (async () => { while (!done) { try { seen.push(await page.evaluate(() => { const b = document.getElementById('boot'); return { boot: !!b && getComputedStyle(b).opacity === '1', p: window.__boot ? window.__boot.p : -1, step: b ? b.querySelector('#b-step').textContent : '', ready: !!window.__ready, t: Math.round(performance.now()) }; })); } catch (e) { /* navigating */ } await new Promise(r => setTimeout(r, 120)); } })();
  await nav; await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 90000 });
  const early = seen.filter(s => s.boot && !s.ready), ps = [...new Set(early.map(s => s.p.toFixed(2)))];
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}/loader-end.png` });
  done = true; await poll;
  check('loader: on screen within a second of the first bytes', early.length && early[0].t < 1000, `first seen at ${early[0] && early[0].t} ms, words "${early[0] && early[0].step}"`);
  check('loader: its sun rises as the page arrives', ps.length >= 5, `${ps.length} steps of progress seen before start: ${ps.slice(0, 12).join(' ')}`);
  check('loader: names what it is doing', new Set(early.map(s => s.step)).size >= 2, [...new Set(early.map(s => s.step))].join(' → '));
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 8000 }).then(() => check('loader: gone once the city is drawn', true), () => check('loader: gone once the city is drawn', false));
  await ctx.close();
}

// ---------- calm arrival: no automatic tour or camera motion ----------
for(const [vp,touch] of [[{width:390,height:844},true],[{width:1366,height:768},false]]) {
  const {ctx,page}=await open(vp,'?lang=en&motion=cine',{touch,wait:false});
  await page.waitForTimeout(400);
  const a=await page.evaluate(()=>({tour:__S.tour,opening:__S.opening,cine:__ready.cine,coach:document.querySelector('#coach').hidden,steps:document.querySelector('#steps').hidden,title:document.querySelector('#title').classList.contains('gone'),visible:getComputedStyle(document.querySelector('#timebar')).opacity}));
  check('calm entry '+vp.width+': no automatic guidance even with saved cinematic preference',!a.tour&&!a.opening&&!a.cine&&a.coach&&a.steps&&a.title&&+a.visible===1,JSON.stringify(a));
  if(!touch){
    await page.locator('#tb-in').focus();
    const before=await page.locator('#tb-in').evaluate(e=>({value:+e.value,max:+e.max}));
    const ring=await page.locator('#tb-cv').evaluate(e=>getComputedStyle(e).outlineStyle);
    await page.keyboard.press(before.value<before.max?'ArrowRight':'ArrowLeft');
    const after=await page.locator('#tb-in').evaluate(e=>+e.value);
    check('timeline: native keyboard focus is visible on canvas, arrow moves time',ring==='solid'&&after!==before.value&&await page.evaluate(v=>Math.abs(__S.m-v)<1,after),JSON.stringify({before,after,ring}));
  }
  await page.locator('#layers').click();await page.locator('.menu button').filter({hasText:/^Tour$/}).click();
  check('calm entry '+vp.width+': tour remains available on demand',await page.evaluate(()=>__S.tour&&!document.querySelector('#coach').hidden&&!document.querySelector('#steps').hidden));
  await page.locator('#coach-x').click();
  check('calm entry '+vp.width+': leaving tour hides both guidance surfaces',await page.evaluate(()=>!__S.tour&&document.querySelector('#coach').hidden&&document.querySelector('#steps').hidden));
  await ctx.close();
}

// ---------- the opening, major 1: the tour ----------
{
  const { ctx, page, cdp } = await open({ width: 390, height: 844 }, '?lang=en&what=storm&tour=1&motion=cine', { wait: false });
  const o = await page.evaluate(() => ({ opening: __S.opening, m: __S.m, cine: __ready.cine }));
  check('explicit cinematic tour: day breaks over the city', o.opening && o.cine && o.m < -440, `opening ${o.opening}, minute ${Math.round(o.m)}`);
  await page.waitForTimeout(2600); await page.screenshot({ path: `${out}/opening.png` });
  const mid = await page.evaluate(() => ({ title: !document.querySelector('#title').classList.contains('gone'), ui: getComputedStyle(document.querySelector('#timebar')).opacity }));
  check('opening: the city and its name only', mid.title && +mid.ui < 0.2, `title ${mid.title}, time bar opacity ${mid.ui}`);
  await page.waitForFunction(() => !__S.opening, null, { timeout: 12000 }); await page.waitForTimeout(900);
  const e = await page.evaluate(() => ({ m: __S.m, coach: !document.querySelector('#coach').hidden, x: !!document.querySelector('#coach-x'), tb: getComputedStyle(document.querySelector('#timebar')).opacity }));
  const c = await cam(page), P = await page.evaluate(() => __touch.pose());
  check('opening ends at 07:40 on the whole city, tour offered', near(e.m, -440, 0.5) && e.coach && near(c.dist, P.dist, P.dist * 0.02), `minute ${e.m}, dist ${Math.round(c.dist)}`);
  check('tour: a Skip button', e.x && await page.evaluate(() => { const r = document.querySelector('#coach-x').getBoundingClientRect(); return r.width >= 36 && r.height >= 40; }));
  await page.tap('#coach-next'); await page.waitForTimeout(500);
  check('tour: Next still walks it', await page.evaluate(() => __S.story) === 1);
  await page.tap('#coach-x'); await page.waitForTimeout(200);
  check('tour: Skip closes it', await page.evaluate(() => document.querySelector('#coach').hidden && sessionStorage.getItem('arun.tour') === 'seen'));
  await page.reload(); await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 }); await page.waitForTimeout(600);
  const again = await page.evaluate(() => ({ coach: document.querySelector('#coach').hidden, opening: __S.opening, cine: __ready.cine, m: __S.m }));
  check('tour: seen once, not shown again in the same visit (nor the opening)', again.coach && !again.opening && !again.cine && near(again.m, -440, 0.5), JSON.stringify(again));
  await page.tap('#layers'); await page.waitForTimeout(200);
  const items = await page.evaluate(() => [...document.querySelectorAll('.menu button')].map(b => b.textContent));
  await page.evaluate(() => [...document.querySelectorAll('.menu button')].find(b => b.textContent === 'Tour').click()); await page.waitForTimeout(400);
  check('tour: can be started again from the layers menu', items.includes('Tour') && await page.evaluate(() => !document.querySelector('#coach').hidden && __S.story === 0), items.join(', '));
  const n = await page.evaluate(() => __touch.story());
  await page.evaluate(n => __touch.go(n - 1), n); await page.waitForTimeout(400);
  const lastTxt = await page.evaluate(() => document.querySelector('#coach-next').textContent);
  await page.tap('#coach-next'); await page.waitForTimeout(300);
  check('tour: the last card ("Your turn") closes with Done', lastTxt === 'Done' && await page.evaluate(() => document.querySelector('#coach').hidden), `button "${lastTxt}"`);
  await page.evaluate(n => { __touch.tourOn(); __touch.go(n - 1); }, n); await page.waitForTimeout(9800);
  check('tour: left alone, "Your turn" goes away by itself', await page.evaluate(() => document.querySelector('#coach').hidden));
  await ctx.close();
}
{ // a touch during the opening skips it and does nothing else
  const { ctx, page, cdp } = await open({ width: 390, height: 844 }, '?lang=en&what=storm&tour=1&motion=cine', { wait: false });
  await page.waitForTimeout(1500);
  await touch(cdp, 'touchStart', [[200, 420]]); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(1400);
  const s = await page.evaluate(() => ({ opening: __S.opening, m: __S.m, sel: __S.sel }));
  const c = await cam(page), P = await page.evaluate(() => __touch.pose());
  check('opening: one touch skips it, opens nothing', !s.opening && !(s.sel && s.sel.kind !== 'map') && near(s.m, -440, 0.5) && near(c.dist, P.dist, P.dist * 0.03), `minute ${s.m}, card ${s.sel && s.sel.kind}, dist ${Math.round(c.dist)}`);
  await ctx.close();
}

// ---------- major 2, 4; minor 1, 2, 3; hold; glide (phone, upright) ----------
{
  const { ctx, page, cdp } = await open({ width: 390, height: 844 }, '?lang=en&nocoach');
  let a = await cam(page);
  // twist: the fingers turn 50° clockwise about a point; y grows downward on screen, so a growing angle is clockwise
  const c = [195, 420], rad = 90, t0 = -0.4, t1 = t0 + 0.87;
  const fr = t => [[c[0] + rad * Math.cos(t), c[1] + rad * Math.sin(t)], [c[0] - rad * Math.cos(t), c[1] - rad * Math.sin(t)]];
  const g0 = await ground(page, c[0], c[1]);
  // a landmark to the right of the centre: where it is on screen before and after
  const east = { x: g0.x + 900 * Math.cos(a.az), y: g0.y + 900 * Math.sin(a.az) };
  const s0 = await page.evaluate(p => __touch.project(p.x, p.y, 0), east);
  await two(cdp, page, fr(t0), fr(t1));
  let b = await cam(page); const g1 = await ground(page, c[0], c[1]), s1 = await page.evaluate(p => __touch.project(p.x, p.y, 0), east);
  const ang0 = Math.atan2(s0.y - c[1], s0.x - c[0]), ang1 = Math.atan2(s1.y - c[1], s1.x - c[0]);
  let dA = ang1 - ang0; if (dA > Math.PI) dA -= 2 * Math.PI; if (dA < -Math.PI) dA += 2 * Math.PI;
  check('twist: clockwise fingers turn the map clockwise', dA > 0.3, `a point right of the fingers moved ${(dA * 180 / Math.PI).toFixed(0)}° clockwise on screen (fingers 50°)`);
  check('twist: the ground between the fingers stays there', Math.hypot(g1.x - g0.x, g1.y - g0.y) < b.dist * 0.03, `${Math.hypot(g1.x - g0.x, g1.y - g0.y).toFixed(0)} m off at ${Math.round(b.dist)} m`);
  // pinch about a point off-centre: that point stays under the fingers
  const pc = [120, 300], pg0 = await ground(page, pc[0], pc[1]);
  await two(cdp, page, [[pc[0] - 25, pc[1]], [pc[0] + 25, pc[1]]], [[pc[0] - 90, pc[1]], [pc[0] + 90, pc[1]]]);
  const pg1 = await ground(page, pc[0], pc[1]); a = b; b = await cam(page);
  check('pinch: zooms about the fingers, not the middle of the screen', b.dist < a.dist * 0.5 && Math.hypot(pg1.x - pg0.x, pg1.y - pg0.y) < b.dist * 0.03, `dist ${Math.round(a.dist)} → ${Math.round(b.dist)}, point ${Math.hypot(pg1.x - pg0.x, pg1.y - pg0.y).toFixed(0)} m off`);
  // minor 1: one button back to the whole city
  const P = await page.evaluate(() => __touch.pose());
  await page.tap('#home'); await page.waitForTimeout(1300); b = await cam(page);
  check('whole-city button: back to the opening view', near(b.dist, P.dist, P.dist * 0.01) && near(b.x, P.x, 30) && near(b.y, P.y, 30) && near(Math.cos(b.az - P.az), 1, 1e-3), `dist ${Math.round(b.dist)}, az ${b.az.toFixed(2)}`);
  // major 4: gestures that are not taps
  await touch(cdp, 'touchStart', [[150, 400], [240, 400]]); await page.waitForTimeout(60);
  await touch(cdp, 'touchEnd', [[150, 400]].slice(0, 0)); await page.waitForTimeout(350);
  check('two fingers down and up: no card', !(await sel(page)));
  await touch(cdp, 'touchStart', [[150, 400], [240, 400]]); await page.waitForTimeout(40);
  await touch(cdp, 'touchMove', [[150, 400]]); await page.waitForTimeout(40);          // one finger lifts first
  await touch(cdp, 'touchEnd', []); await page.waitForTimeout(350);
  check('two fingers, lifted one after the other: no card', !(await sel(page)));
  await touch(cdp, 'touchStart', [[200, 430]]); await page.waitForTimeout(40); await touch(cdp, 'touchCancel', []); await page.waitForTimeout(350);
  check('a touch the system cancels: no card', !(await sel(page)));
  // minor 2: the layers button closes its own menu; a touch outside closes it and opens nothing
  await page.tap('#layers'); await page.waitForTimeout(200); const m1 = await page.evaluate(() => document.querySelectorAll('.menu').length);
  await page.tap('#layers'); await page.waitForTimeout(500); const m2 = await page.evaluate(() => document.querySelectorAll('.menu').length);
  check('layers button: a second press closes the menu', m1 === 1 && m2 === 0, `${m1} → ${m2}`);
  await page.tap('#layers'); await page.waitForTimeout(200);
  await touch(cdp, 'touchStart', [[150, 560]]); await page.waitForTimeout(40); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(450);
  check('a touch outside the menu closes it and does not open "Here"', await page.evaluate(() => document.querySelectorAll('.menu').length) === 0 && !(await sel(page)), `card ${await sel(page)}`);
  await touch(cdp, 'touchStart', [[150, 560]]); await page.waitForTimeout(40); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(450);
  check('the next touch on the map is a touch again', (await sel(page)) === 'place' || (await sel(page)) === 'j' || (await sel(page)) === 'lmk' || (await sel(page)) === 'stop', `card ${await sel(page)}`);
  await page.evaluate(() => __touch.close()); await page.waitForTimeout(200);
  // minor 3: the header has a backdrop
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.brand')).backgroundColor);
  check('header: ARUN sits on a dark backdrop', /rgba?\(11, 18, 32(, 0\.[6-9]\d*)?\)/.test(bg), bg);
  // glide: a flick keeps the map moving for a moment
  a = await cam(page);
  await touch(cdp, 'touchStart', [[120, 420]]);
  for (let s = 1; s <= 6; s++) { await touch(cdp, 'touchMove', [[120 + 30 * s, 420 + 12 * s]]); await page.waitForTimeout(16); }
  await touch(cdp, 'touchEnd', []); const r0 = await cam(page); await page.waitForTimeout(500); const r1 = await cam(page); await page.waitForTimeout(1500); const r2 = await cam(page); await page.waitForTimeout(300); const r3 = await cam(page);
  check('flick: the map glides on, then rests; no card', Math.hypot(r1.x - r0.x, r1.y - r0.y) > 20 && Math.hypot(r3.x - r2.x, r3.y - r2.y) < 1 && !(await sel(page)), `${Math.hypot(r1.x - r0.x, r1.y - r0.y).toFixed(0)} m after letting go`);
  // press and hold: light runs through the streets
  await page.tap('#home'); await page.waitForTimeout(1200); a = await cam(page);
  await touch(cdp, 'touchStart', [[200, 430]]); await page.waitForTimeout(700);
  const h1 = await page.evaluate(() => __S.hold && { live: __S.hold.live, sec: __S.hold.sec, n: __S.hold.n, tag: !document.querySelector('#holdtag').hidden });
  await touch(cdp, 'touchMove', [[230, 470]]); await page.waitForTimeout(1300);
  const h2 = await page.evaluate(() => __S.hold && { sec: __S.hold.sec, n: __S.hold.n, tag: document.querySelector('#holdtag').textContent }); b = await cam(page);
  await page.screenshot({ path: `${out}/hold.png` });
  await touch(cdp, 'touchEnd', []); await page.waitForTimeout(500);
  const h3 = await page.evaluate(() => ({ sel: __S.sel && __S.sel.kind, held: __S.sel && __S.sel.held, text: document.querySelector('#card-body').innerText, lit: !!__S.hold }));
  check('hold: light starts from the finger', h1 && h1.live && h1.tag && h1.sec > 20, JSON.stringify(h1));
  check('hold: it runs farther the longer the hold; the map does not slide', h2 && h2.sec > h1.sec + 150 && h2.n > h1.n && near(b.x, a.x, 1) && near(b.y, a.y, 1), JSON.stringify(h2));
  check('hold: letting go says how far and how many', h3.sel === 'place' && h3.held && /min by tuk-tuk from here: [\d,]+ buildings/.test(h3.text) && h3.lit, h3.text.split('\n').find(l => /tuk-tuk from here/.test(l)) || h3.text.slice(0, 80));
  await page.evaluate(() => __touch.close()); await page.waitForTimeout(200);
  check('hold: closing the card puts the light out', await page.evaluate(() => !__S.hold));
  await touch(cdp, 'touchStart', [[200, 430]]); await page.waitForTimeout(120); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(400);
  check('a short touch is still a tap', !!(await sel(page)) && !(await page.evaluate(() => __S.sel.held)));
  await page.evaluate(() => __touch.close());
  // dials on warned corners
  await page.tap('#home'); await page.waitForTimeout(1200);
  const fx = await page.evaluate(() => __touch.sim().J.map(j => ({ w: j.tWarn, h: j.tHeavy, wa: j.tWater })));
  const tMid = Math.round(fx.filter(f => f.w >= 0 && f.h > f.w).map(f => (f.w + f.h) / 2).sort((p, q) => p - q)[Math.floor(fx.length / 3)]);
  await page.evaluate(m => __touch.setTime(m), tMid); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/dials.png` });
  const d = await page.evaluate(() => ({ rings: [...document.querySelectorAll('.eta')].filter(e => e.style.display !== 'none').map(e => +e.style.getPropertyValue('--p')), nums: [...document.querySelectorAll('.etan')].filter(e => e.style.display !== 'none').map(e => e.textContent), calc: __touch.sim().J.map((j, i) => __touch.eta(i)) }));
  const want = fx.map(f => f.w >= 0 && f.h > f.w && tMid >= f.w && tMid < f.h ? (f.h - tMid) / (f.h - f.w) : null);
  const okCalc = d.calc.every((e, i) => (e && e.kind === 'rain') ? want[i] != null && near(e.p, want[i], 1e-6) : true) && want.filter(v => v != null).length === d.calc.filter(e => e && e.kind === 'rain').length;
  check('dials: on the corners warned and not yet rained on', d.rings.length > 0 && d.rings.every(p => p > 0 && p <= 1) && d.nums.length > 0 && d.nums.every(t => /^\d+ min$/.test(t)), `${d.rings.length} dials, ${d.nums.length} with minutes (${d.nums.slice(0, 5).join(', ')}) at minute ${tMid}`);
  check('dials: each shows the share of its warning time left', okCalc, `${want.filter(v => v != null).length} corners between warning and rain`);
  await page.evaluate(() => __touch.setTime(-440)); await page.waitForTimeout(300);
  check('dials: none on a quiet morning', await page.evaluate(() => [...document.querySelectorAll('.eta')].every(e => e.style.display === 'none')));
  await ctx.close();
}

// ---------- major 3: phone on its side ----------
for (const vp of [{ width: 844, height: 390 }, { width: 640, height: 360 }]) {
  const { ctx, page } = await open(vp, '?lang=en');
  const area = () => page.evaluate(() => {
    const vis = e => e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.1;
    const els = [document.querySelector('.brand'), document.querySelector('#modes'), document.querySelector('#status'), ...document.querySelectorAll('#rail .round'), document.querySelector('#coach'), document.querySelector('#timebar'), document.querySelector('#card'), document.querySelector('#title span')].filter(vis);
    const W = innerWidth, H = innerHeight, g = 4, cov = new Uint8Array(Math.ceil(W / g) * Math.ceil(H / g)); const cw = Math.ceil(W / g);
    for (const e of els) { const r = e.getBoundingClientRect(); for (let y = Math.max(0, Math.floor(r.top / g)); y < Math.min(Math.ceil(H / g), Math.ceil(r.bottom / g)); y++) for (let x = Math.max(0, Math.floor(r.left / g)); x < Math.min(cw, Math.ceil(r.right / g)); x++) cov[y * cw + x] = 1; }
    const rect = s => { const e = document.querySelector(s); if (!vis(e)) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    return { mode: __touch.mode(), covered: cov.reduce((a, b) => a + b, 0) / cov.length, coach: rect('#coach'), chips: rect('#chips'), tb: rect('#timebar'), brand: rect('.brand'), al: rect('#alerts .al'), rail: rect('#rail'), lang: rect('#lang'), card: rect('#card'), over: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  const hit = (p, q) => p && q && p[0] < q[2] - 1 && q[0] < p[2] - 1 && p[1] < q[3] - 1 && q[1] < p[3] - 1;
  await page.waitForTimeout(3600);
  const A = await area(); await page.screenshot({ path: `${out}/side-${vp.width}.png` });
  check(`${vp.width}×${vp.height}: the map is most of the screen`, A.mode === 'side' && A.covered < (vp.width >= 800 ? 0.36 : 0.45), `${Math.round((1 - A.covered) * 100)}% of the screen is map`);
  check(`${vp.width}×${vp.height}: nothing sits on anything else`, !hit(A.coach, A.tb) && !hit(A.coach, A.al) && !hit(A.brand, A.al) && !hit(A.rail, A.lang) && !hit(A.rail, A.al) && !hit(A.coach, A.rail) && !A.over && A.tb[3] <= vp.height + 1, JSON.stringify({ coach: A.coach && A.coach.map(Math.round), rail: A.rail && A.rail.map(Math.round) }));
  await page.evaluate(() => __touch.open({ kind: 'j', i: 0 })); await page.waitForTimeout(700);
  const B = await area(); await page.screenshot({ path: `${out}/side-${vp.width}-card.png` });
  check(`${vp.width}×${vp.height}: with a card open, the map keeps a third or more`, B.covered < 0.68 && B.card && B.card[0] >= vp.width * 0.5 - 2 && !hit(B.coach, B.card) && !B.over, `${Math.round((1 - B.covered) * 100)}% map; card from x=${B.card && Math.round(B.card[0])}`);
  await ctx.close();
}

// ---------- major 6, 7: laptop ----------
{
  const { ctx, page } = await open({ width: 1366, height: 768 }, '?lang=en&what=storm&tour=1&noopen', { touch: false });
  await page.waitForTimeout(800); await page.screenshot({ path: `${out}/wide.png` });
  const L = await page.evaluate(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { mode: __touch.mode(), pw: __touch.panel(), rl: r('#modes')[2], panel: r('#panel'), tb: r('#timebar'), coach: r('#coach'), chips: r('#chips'), steps: r('#steps'), n: document.querySelectorAll('#steps button').length, rail: r('#rail'), al: document.querySelector('#alerts .al') ? r('#alerts .al') : null }; });
  const E = L.rl + L.pw;   // 7 Dec: the mode rail sits at the left, the panel after it
  check('wide: details in a panel beside the mode rail, a third of the rest', L.mode === 'wide' && near(L.pw, (1366 - L.rl) / 3, 3) && near(L.panel[0], L.rl, 2) && near(L.panel[2], E, 2), `rail ${L.rl} px, panel ${L.pw} px of 1366`);
  check('wide: the tour, the four readings and the list of steps live in the panel', L.coach[2] <= E && L.chips[2] <= E && L.steps[2] <= E + 1 && L.n >= 10, `${L.n} steps listed`);
  check('wide: the time bar, alerts and buttons stay on the map side', L.tb[0] >= E - 1 && (!L.al || L.al[0] >= E) && L.rail[0] > E);
  const P = await page.evaluate(() => __touch.pose()), pc = await page.evaluate(p => __touch.project(p.x, p.y, 0), P);
  check('wide: the city is centred in the part of the screen left open', near(pc.x, E + (1366 - E) / 2, 30), `city centre at x=${Math.round(pc.x)}, open area centre ${Math.round(E + (1366 - E) / 2)}`);
  await page.click('.cchip[data-k="air"]'); await page.waitForTimeout(400);
  const C = await page.evaluate(() => { const b = document.querySelector('#card').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, hidden: document.querySelector('#card').hidden, tbTop: document.querySelector('#timebar').getBoundingClientRect().top }; });
  await page.screenshot({ path: `${out}/wide-card.png` });
  check('wide: a card opens in the panel, the map is untouched', !C.hidden && C.r <= E + 1 && C.l >= L.rl - 1 && C.b <= 768, `card x ${Math.round(C.l)}–${Math.round(C.r)}`);
  await page.click('#modes [data-mode="map"]'); await page.waitForTimeout(300);   // 7 Dec: the readings live in the Map panel; the Map tab leads back to them
  check('wide: the Map tab leads back from a reading to the Map panel', await page.evaluate(() => __S.sel && __S.sel.kind === 'map' && !!document.querySelector('#card .cchip[data-k="air"]')));
  await page.click('#steps li:nth-child(6) button'); await page.waitForTimeout(600);
  check('wide: any step of the tour is one click away', await page.evaluate(() => __S.story === 5 && document.querySelector('#steps li:nth-child(6) button').getAttribute('aria-current') === 'step'));
  // the panel's edge
  const gy = 384, drag = async x => { const b = await page.evaluate(() => { const r = document.querySelector('#grip').getBoundingClientRect(); return r.left + r.width / 2; }); await page.mouse.move(b, gy); await page.mouse.down(); await page.mouse.move((b + x) / 2, gy, { steps: 4 }); await page.mouse.move(x, gy, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(250); return page.evaluate(() => __touch.panel()); };
  const w50 = await drag(1366 * 0.5), w60 = await drag(1366 * 0.62), w25 = await drag(1366 * 0.2);
  check('wide: drag the panel edge between a quarter and half of the space beside the rail', near(w50, 683 - L.rl, 4) && near(w60, (1366 - L.rl) / 2, 4) && near(w25, (1366 - L.rl) / 4, 4), `${w50}, ${w60}, ${w25} px`);
  const off = await drag(40); const tbL = await page.evaluate(() => document.querySelector('#timebar').getBoundingClientRect().left);
  check('wide: dragged to the edge, the panel folds away', off === 0 && tbL < L.rl + 2, `panel ${off} px, time bar from x=${tbL}`);
  await page.click('#grip'); await page.waitForTimeout(300);
  check('wide: a click on the tab brings it back', near(await page.evaluate(() => __touch.panel()), (1366 - L.rl) / 4, 4));
  // major 6: the wheel zooms toward the cursor
  await page.evaluate(() => { __touch.close(); document.querySelector('#home').click(); }); await page.waitForTimeout(1300);
  const at = [1050, 250], mid = [(await page.evaluate(() => __touch.panel()) + 1366) / 2, 350];
  const g0 = await ground(page, at[0], at[1]), m0 = await ground(page, mid[0], mid[1]), a = await cam(page);
  await page.mouse.move(at[0], at[1]); for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); } await page.waitForTimeout(700);
  const g1 = await ground(page, at[0], at[1]), m1 = await ground(page, mid[0], mid[1]), b = await cam(page);
  check('wheel: zooms toward the cursor', b.dist < a.dist * 0.7 && Math.hypot(g1.x - g0.x, g1.y - g0.y) < b.dist * 0.02 && Math.hypot(m1.x - m0.x, m1.y - m0.y) > b.dist * 0.05, `dist ${Math.round(a.dist)} → ${Math.round(b.dist)}; under the cursor moved ${Math.hypot(g1.x - g0.x, g1.y - g0.y).toFixed(0)} m, screen centre ${Math.hypot(m1.x - m0.x, m1.y - m0.y).toFixed(0)} m`);
  // right-drag turns
  await page.mouse.move(900, 400); await page.mouse.down({ button: 'right' }); await page.mouse.move(1000, 400, { steps: 5 }); await page.mouse.up({ button: 'right' }); const c2 = await cam(page);
  check('right-drag turns the city', Math.abs(c2.az - b.az) > 0.3 && !(await sel(page)), `az ${b.az.toFixed(2)} → ${c2.az.toFixed(2)}`);
  // a click is a tap; mouse hold lights the streets
  await page.evaluate(() => document.querySelector('#home').click()); await page.waitForTimeout(1200);
  await page.mouse.move(900, 380); await page.mouse.down(); await page.waitForTimeout(1500); const hm = await page.evaluate(() => __S.hold && __S.hold.sec); await page.mouse.up(); await page.waitForTimeout(400);
  check('mouse: click and hold lights the streets', hm > 100 && (await sel(page)) === 'place', `${Math.round(hm)} s of travel`);
  await page.evaluate(() => __touch.close());
  // keys
  await page.mouse.move(900, 380); await page.keyboard.press('Space'); await page.waitForTimeout(250); const pl = await page.evaluate(() => __S.playing); await page.keyboard.press('Space');
  const t0 = await page.evaluate(() => __S.m); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); const t1 = await page.evaluate(() => __S.m);
  const z0 = await cam(page); await page.keyboard.press('+'); await page.waitForTimeout(100); const z1 = await cam(page); await page.keyboard.press('0'); await page.waitForTimeout(1200); const z2 = await cam(page);
  await page.evaluate(() => __touch.open({ kind: 'rain' })); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('keys: space plays, arrows move time, + zooms, 0 is the whole city, Esc closes', pl && near(t1 - t0, 70, 6) && z1.dist < z0.dist && near(z2.dist, P.dist, P.dist * 0.01) && !(await sel(page)), `play ${pl}, time +${Math.round(t1 - t0)} min, dist ${Math.round(z0.dist)} → ${Math.round(z1.dist)} → ${Math.round(z2.dist)}`);
  await ctx.close();
}
for (const vp of [{ width: 1024, height: 768, touch: true }, { width: 1920, height: 1080, touch: false }, { width: 768, height: 1024, touch: true }]) {
  const { ctx, page } = await open({ width: vp.width, height: vp.height }, '?lang=km', { touch: vp.touch });
  await page.evaluate(() => __touch.open({ kind: 'j', i: 2 })); await page.waitForTimeout(900);
  const o = await page.evaluate(() => ({ mode: __touch.mode(), pw: __touch.panel(), rl: document.querySelector('#modes').getBoundingClientRect().right, over: document.documentElement.scrollWidth > innerWidth + 1, card: document.querySelector('#card').getBoundingClientRect().toJSON(), tb: document.querySelector('#timebar').getBoundingClientRect().toJSON() }));
  await page.screenshot({ path: `${out}/size-${vp.width}.png` });
  const wide = vp.width >= 900;
  check(`${vp.width}×${vp.height}: ${wide ? 'panel at the side' : 'phone layout'}, card and time bar on screen`, o.mode === (wide ? 'wide' : 'tall') && !o.over && o.tb.bottom <= vp.height + 1 && o.card.bottom <= vp.height + 1 && (wide ? o.card.right <= o.rl + o.pw + 1 : true), `${o.mode}, panel ${o.pw}`);
  await ctx.close();
}
// ---------- the street: keep zooming in on a camera, the card's button, the tour ----------
{
  const { ctx, page, cdp } = await open({ width: 390, height: 844 }, '?lang=en&nocoach');
  const j = await page.evaluate(() => { const J = __touch.sim().J[4]; return { x: J.x, y: J.y }; });
  const inStreet = () => page.waitForFunction(() => { const s = __dive.state(); return s.phase === 'open' && s.loaded; }, null, { timeout: 8000 }).then(() => true, () => false);
  const out = () => page.waitForFunction(() => __dive.active === -1 && document.querySelector('#dive').hidden, null, { timeout: 6000 }).then(() => true, () => false);
  await page.evaluate(j => __world.flyTo({ x: j.x, y: j.y, dist: 1400, az: 0.4, el: 0.8 }, 0), j); await page.waitForTimeout(300);
  const q = await page.evaluate(j => __touch.project(j.x, j.y, 0), j);
  for (let k = 0; k < 4 && await page.evaluate(() => __dive.active) < 0; k++) { await two(cdp, page, [[q.x - 30, q.y], [q.x + 30, q.y]], [[q.x - 150, q.y], [q.x + 150, q.y]], 10); }
  const landed = await inStreet(), where = await page.evaluate(() => __dive.active);
  await page.waitForTimeout(600); await page.screenshot({ path: `${out_}/street-zoom.png` });
  check('street: keep pinching in on a camera and you land in its photo', landed && where === 4, `corner ${where}`);
  await page.evaluate(() => __touch.diveOut()); const up = await out(); await page.waitForTimeout(900); const c = await cam(page);
  check('street: back up to a view of the corner, not the trigger again', up && c.dist >= 1400 && await page.evaluate(() => __dive.active) === -1, `dist ${Math.round(c.dist)}`);
  await page.evaluate(() => __touch.open({ kind: 'j', i: 0 })); await page.waitForTimeout(900);
  const hasB = await page.evaluate(() => !!document.querySelector('#dive-b')); if (hasB) await page.tap('#dive-b');
  const in2 = await inStreet(); await page.evaluate(() => __touch.diveOut()); await out(); await page.waitForTimeout(700);
  const back = await page.evaluate(() => ({ card: __S.sel && __S.sel.kind, photo: !!document.querySelector('#street .pano-cv') }));
  check('street: "Stand here" on a camera card; coming back, the card and its photo are there', hasB && in2 && back.card === 'j' && back.photo, JSON.stringify(back));
  await page.evaluate(() => { __touch.close(); __touch.tourOn(); __touch.go(2); });
  const in3 = await inStreet(); await page.waitForTimeout(500);
  const coach = await page.evaluate(() => { const r = document.querySelector('#coach').getBoundingClientRect(), d = document.querySelector('#dive').getBoundingClientRect(), e = document.elementFromPoint(r.left + 30, r.top + r.height / 2); return { text: document.querySelector('#coach-t').textContent, onTop: !!e && !!e.closest('#coach'), inside: r.top >= d.top && r.bottom <= d.bottom }; });
  await page.screenshot({ path: `${out_}/street-tour.png` });
  check('street: the tour lands in it, and its line stays readable on top', in3 && coach.onTop && /street is real/.test(coach.text), coach.text);
  await page.tap('#coach-next'); const up3 = await out(); await page.waitForTimeout(1200);
  check('street: Next leaves it for the camera card', up3 && await page.evaluate(() => __S.story === 3 && __S.sel && __S.sel.kind === 'j'));
  await ctx.close();
}
{
  const { ctx, page } = await open({ width: 1366, height: 768 }, '?lang=en&nocoach', { touch: false });
  const j = await page.evaluate(() => { const J = __touch.sim().J[6]; return { x: J.x, y: J.y }; });
  await page.evaluate(j => __world.flyTo({ x: j.x, y: j.y, dist: 900, az: 0, el: 0.8 }, 0), j); await page.waitForTimeout(300);
  const q = await page.evaluate(j => __touch.project(j.x, j.y, 0), j);
  await page.mouse.move(q.x, q.y); for (let k = 0; k < 40 && await page.evaluate(() => __dive.active) < 0; k++) { await page.mouse.wheel(0, -160); await page.waitForTimeout(50); }
  const ok = await page.waitForFunction(() => { const s = __dive.state(); return s.phase === 'open' && s.loaded; }, null, { timeout: 8000 }).then(() => true, () => false);
  const box = await page.evaluate(() => { const r = document.querySelector('#dive').getBoundingClientRect(); return { l: Math.round(r.left), pw: __touch.panel() + Math.round(document.querySelector('#modes').getBoundingClientRect().right) }; });   // 7 Dec: beside the rail and the panel
  await page.waitForTimeout(500); await page.screenshot({ path: `${out_}/street-wide.png` });
  check('street (wide): the wheel, held on a camera, lands in its photo beside the panel', ok && await page.evaluate(() => __dive.active) === 6 && near(box.l, box.pw, 2), JSON.stringify(box));
  await ctx.close();
}
check('no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 4)));
writeFileSync(`${out}/next.json`, JSON.stringify(R, null, 1));
console.log(`${R.filter(r => r.ok).length}/${R.length}`);
await browser.close(); srv.close();
