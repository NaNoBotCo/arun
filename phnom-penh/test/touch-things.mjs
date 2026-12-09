// What a tap on each kind of thing opens on the real day, on the built page: node test/touch-things.mjs [outDir]
// The clock is set to 12:00 on 30 Nov 2026 in Phnom Penh. Places, street names, parks and places of worship are read from
// the same per-block files the page fetches (data/things/), so each card can be compared with its source.
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/things'; mkdirSync(out, { recursive: true });
const NOW = Date.parse('2026-11-30T05:00:00Z');
const T00 = JSON.parse(readFileSync(new URL('../data/things/0_0.json', import.meta.url), 'utf8'));
const INFO = JSON.parse(readFileSync(new URL('../data/things.json', import.meta.url), 'utf8'));
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = [], errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
async function open(q = '?lang=en&nocoach&what=today&noopen', { tiles = true, vp = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, NOW);
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => r.fulfill({ status: 404, body: 'x' }));
  await page.route(/api\.mapbox\.com|events\.mapbox/, r => r.abort());
  if (!tiles) await page.route('**/things/*.json', r => r.fulfill({ status: 404, body: 'x' }));
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__error || (!window.__S.opening && __touch.shade()), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  return { ctx, page };
}
const card = page => page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }; return { kind: __S.sel ? __S.sel.kind : null, title: g('#th-title'), sub: g('#th-sub'), body: document.getElementById('card-body').textContent, short: [...document.querySelectorAll('#card-body button, #card-body a.pl')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 40).map(b => b.id || b.className) }; });
const kinds = {};

// ---------- a building: the places inside it, each a link to its page on Psar Phnom Penh ----------
{
  const { ctx, page } = await open();
  const b = await page.evaluate(ps => { const th = __touch.things(); for (const p of ps) { const t = th.at(p[0], p[1]); if (t.kind === 'bld') return { t, p }; } return null; }, T00.p.slice(0, 300));
  check('a place from the block file sits inside a building', !!b, b ? `${b.p[2]} at ${b.p[0]},${b.p[1]}` : '');
  // the tap itself, through the page's own handler
  await page.evaluate(({ t }) => __world.flyTo({ x: t.x, y: t.y, dist: 420, az: 0.3, el: 0.9 }, 0), b); await page.waitForTimeout(900);
  const q = await page.evaluate(({ t }) => { const B = __touch.shade().list[t.b], r = document.getElementById('world').getBoundingClientRect(), p = __touch.project(t.x, t.y, B.h); return { x: p.x + r.left, y: p.y + r.top, h: B.h }; }, b);
  await page.touchscreen.tap(q.x, q.y); await page.waitForTimeout(900);
  await page.waitForFunction(() => document.querySelector('#th-places a.pl, #th-places p.fine:not(:only-child)') || document.querySelectorAll('#th-places p').length > 0 && !/…/.test(document.querySelector('#th-places').textContent), null, { timeout: 8000 }).catch(() => {});
  const c = await card(page), sel = await page.evaluate(() => __S.sel);
  check('a tap on a roof opens that building, not the ground behind it', c.kind === 'bld' && sel.b === b.t.b, `${c.kind} b=${sel && sel.b} want ${b.t.b}`);
  const links = await page.evaluate(() => [...document.querySelectorAll('#th-places a.pl')].map(a => ({ href: a.href, name: a.querySelector('span').textContent, cat: a.querySelector('small').textContent, target: a.target, h: a.getBoundingClientRect().height })));
  const mine = links.find(l => l.name === b.p[2]);
  check('building: the place from the file is listed', !!mine, links.map(l => l.name).slice(0, 4).join(' · '));
  check('building: each place opens its own page on Psar Phnom Penh, in a new tab', links.length > 0 && links.every(l => /^https:\/\/nanobotco\.github\.io\/phnom-penh\/#\/p\/\d+$/.test(l.href) && l.target === '_blank') && !!mine && mine.href.endsWith('#/p/' + b.p[4]), mine ? mine.href : '');
  check('building: the kind of place is the source’s own category', !!mine && mine.cat.startsWith((INFO.cats[b.p[3]] || '').replace(/_/g, ' ')), mine ? mine.cat : '');
  check('building: the title is the place, or how many places', links.length === 1 ? c.title === links[0].name : /\d+ places/.test(c.title), c.title);
  check('building: height, floors and footprint, with how the height is known', new RegExp(`^${q.h} m`).test(c.sub) && /floor/.test(c.sub) && /m²/.test(c.sub), c.sub);
  check('building: the shadow it casts at this minute', /shadow/i.test(await page.evaluate(() => document.querySelector('#th-shadow').textContent)), await page.evaluate(() => document.querySelector('#th-shadow').textContent));
  check('building: its roof is marked on the map', await page.evaluate(() => __world.scene.children.some(o => o.type === 'Group' && o.children.length === 1 && o.children[0].userData.mark)));
  check('building: every control at least 40 px tall', c.short.length === 0, c.short.join(' '));
  kinds.bld = c.body; await page.screenshot({ path: `${out}/building.png` });
  // the link carries the card
  const link = await page.evaluate(() => __touch.link());
  check('building: the share link names the building by its place on the ground', /k=bld&p=-?\d+,-?\d+/.test(link) && /w=today/.test(link), link.split('#')[1]);
  const p2 = await ctx.newPage(); await p2.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, NOW);
  await p2.route('**/arun-live.nanobotco.workers.dev/**', r => r.fulfill({ status: 404, body: 'x' })); await p2.route(/api\.mapbox\.com|events\.mapbox/, r => r.abort());
  await p2.goto(base + '?nocoach' + '#' + link.split('#')[1]);
  await p2.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await p2.waitForFunction(() => __S.sel || window.__error, null, { timeout: 30000 }).catch(() => {});
  const s2 = await p2.evaluate(() => __S.sel);
  check('building: the link opens the same building', !!s2 && s2.kind === 'bld' && s2.b === b.t.b, JSON.stringify(s2));
  await p2.close();
  // look around from here
  await page.evaluate(() => document.querySelector('#th-roof').click()); await page.waitForTimeout(1800);
  check('building: “look around” flies in close', await page.evaluate(() => __world.ctrl.dist) < 420 + 1 && await page.evaluate(() => __world.ctrl.el) < 0.6);
  await ctx.close();
}

// ---------- a street: its name, its shade through the day ----------
{
  const { ctx, page } = await open();
  const wy = T00.w.find(v => v[1] && v[2] && v[4].length >= 4), mid = [(wy[4][0] + wy[4][2]) / 2, (wy[4][1] + wy[4][3]) / 2];
  const t = await page.evaluate(([x, y]) => __touch.things().at(x, y, { want: 'street' }), mid);
  check('a named way from the block file is a street on the map', t.kind === 'street', JSON.stringify(t));
  await page.evaluate(t => __touch.open(t), t); await page.waitForFunction(n => document.querySelector('#th-title') && document.querySelector('#th-title').textContent === n, wy[1], { timeout: 6000 }).catch(() => {});
  const c = await card(page);
  check('street: the title is the street’s name', c.title === wy[1], `${c.title} · want ${wy[1]}`);
  const sh = await page.evaluate(() => { const cv = document.querySelector('#th-shade'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let sun = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 2] < 140) sun++; else if (d[i] < 60) dark++; } return { w: cv.width, sun, dark, rise: document.querySelector('#th-rise').textContent, set: document.querySelector('#th-set').textContent, note: document.querySelector('#th-shade-n').textContent }; });
  check('street: a bar for each quarter hour from sunrise to sunset', sh.w > 200 && sh.sun > 0 && /^0[56]:\d\d$/.test(sh.rise) && /^1[78]:\d\d$/.test(sh.set), `${sh.rise}–${sh.set} sun px ${sh.sun} shade px ${sh.dark}`);
  check('street: the share in shade now, as a number', /\d+%/.test(sh.note), sh.note);
  check('street: tagged Calculated, and the tag opens how', await page.evaluate(() => { const e = document.querySelector('#card-body .sub .ev'); e.click(); return e.textContent === 'Calculated' && !!document.querySelector('.ev-box'); }));
  check('street: the stretch is marked on the map', await page.evaluate(() => __world.scene.children.some(o => o.type === 'Group' && o.children.length === 1 && o.children[0].userData.mark)));
  check('street: “how far from here” is on the card', await page.evaluate(() => !!document.querySelector('#reach-b')));
  check('street: every control at least 40 px tall', c.short.length === 0, c.short.join(' '));
  kinds.street = c.body; await page.screenshot({ path: `${out}/street.png` });
  await ctx.close();
  // in Khmer the same street carries its Khmer name
  const k = await open('?lang=km&nocoach&what=today&noopen');
  await k.page.evaluate(t => __touch.open(t), t); await k.page.waitForFunction(n => document.querySelector('#th-title') && document.querySelector('#th-title').textContent === n, wy[2], { timeout: 6000 }).catch(() => {});
  check('street: in Khmer the title is the Khmer name', (await card(k.page)).title === wy[2], (await card(k.page)).title);
  await k.ctx.close();
}

// ---------- a park, a place of worship, a pond ----------
{
  const { ctx, page } = await open();
  const pk = await page.evaluate(ks => { const th = __touch.things(); for (const k of ks) { const t = th.at(k[3], k[4], { want: 'park' }); if (t.kind === 'park') return { t, k }; } return null; }, T00.k);
  check('a park from the block file is a park on the map', !!pk, pk ? pk.k[1] || pk.k[0] : '');
  if (pk) {
    await page.evaluate(t => __touch.open(t), pk.t); await page.waitForTimeout(900);
    const c = await card(page), walk = await page.evaluate(() => document.querySelector('#th-walk').textContent);
    check('park: its name and its size', c.title === (pk.k[1] || pk.k[0] || pk.k[2]) && /ha/.test(c.sub), `${c.title} · ${c.sub}`);
    check('park: buildings and people within a ten-minute walk', /[\d,]+ buildings/.test(walk) && /[\d,]+ people/.test(walk), walk);
    kinds.park = c.body; await page.screenshot({ path: `${out}/park.png` });
  }
  const wt = await page.evaluate(ks => { const th = __touch.things(); for (const k of ks) { const t = th.at(k[3], k[4], { want: 'wat' }); if (t.kind === 'wat') return { t, k }; } return null; }, T00.t);
  check('a place of worship from the block file is one on the map', !!wt, wt ? wt.k[1] || wt.k[0] : '');
  if (wt) {
    await page.evaluate(t => __touch.open(t), wt.t); await page.waitForTimeout(900);
    const c = await card(page), rows = await page.evaluate(() => [...document.querySelectorAll('#th-sunrows > div')].map(d => d.textContent));
    check('worship: its name', c.title === (wt.k[1] || wt.k[0]), c.title);
    check('worship: today’s sunrise and sunset, each with its compass bearing', rows.length === 2 && rows.every(r => /\d\d:\d\d · \d+° [NESW]+/.test(r)), rows.join(' | '));
    const beams = await page.evaluate(() => { const g = __world.scene.children.find(o => o.type === 'Group' && o.children.length && o.children.every(m => m.renderOrder === 9 || m.userData.mark)); return g ? g.children.length : 0; });
    check('worship: the two lines are drawn on the map', beams === 2, beams);
    await page.screenshot({ path: `${out}/worship.png` });
    kinds.wat = c.body;
    await page.evaluate(() => __touch.close()); await page.waitForTimeout(300);
    check('worship: the lines leave with the card', await page.evaluate(() => !__world.scene.children.some(o => o.type === 'Group' && o.children.length && o.children.every(m => m.renderOrder === 9 || m.userData.mark))));
  }
  const lk = await page.evaluate(() => { const th = __touch.things(); for (let x = -8000; x <= 8000; x += 160) for (let y = -8000; y <= 8000; y += 160) { if (__touch.isRiver(x, y)) continue; const t = th.at(x, y, { want: 'lake' }); if (t.kind === 'lake') return t; } return null; });
  check('standing water away from the river is found on the map', !!lk, JSON.stringify(lk));
  if (lk) {
    await page.evaluate(t => __touch.open(t), lk); await page.waitForTimeout(1900);
    const c = await card(page), was = await page.evaluate(() => document.querySelector('#th-was').textContent);
    check('pond: tagged Satellite, with how often water was seen', await page.evaluate(() => document.querySelector('#card-body .sub .ev').textContent) === 'Satellite' && /%|did not see water/.test(c.sub), c.sub);
    check('pond: how many of today’s buildings stand where water used to be', /[\d,]+/.test(was) && Number(was.replace(/\D/g, '')) > 100, was);
    check('pond: the map steps back to the whole city', await page.evaluate(() => __world.ctrl.dist) > 12000);
    kinds.lake = c.body; await page.screenshot({ path: `${out}/pond.png` });
  }
  await ctx.close();
}

// ---------- a traffic light, a bus line, the sky ----------
{
  const { ctx, page } = await open('?nocoach#v=1&m=-180&k=signal&i=0&w=today&l=en');
  await page.waitForFunction(() => __S.sel, null, { timeout: 10000 }).catch(() => {});
  const s = await page.evaluate(() => __S.sel), c = await card(page);
  check('traffic light: a link opens it, with its place', !!s && s.kind === 'signal' && Number.isFinite(s.x) && Number.isFinite(s.y), JSON.stringify(s));
  check('traffic light: with no traffic asked for yet, one button asks', await page.evaluate(() => !!document.querySelector('#th-ask')) && /OpenStreetMap/.test(c.body), c.body.slice(0, 80));
  kinds.signal = c.body; await page.screenshot({ path: `${out}/light.png` });
  // the tap itself
  await page.evaluate(() => __touch.close()); await page.evaluate(s => __world.flyTo({ x: s.x, y: s.y, dist: 500, az: 0.2, el: 1.2 }, 0), s); await page.waitForTimeout(900);
  const q = await page.evaluate(s => { const r = document.getElementById('world').getBoundingClientRect(), p = __touch.project(s.x, s.y, 0); return { x: p.x + r.left, y: p.y + r.top }; }, s);
  await page.touchscreen.tap(q.x, q.y); await page.waitForTimeout(700);
  const s1 = await page.evaluate(() => __S.sel);
  check('traffic light: a tap on it opens it', !!s1 && s1.kind === 'signal' && s1.i === s.i, JSON.stringify(s1));
  // bus line
  await page.evaluate(() => __touch.open({ kind: 'bus', i: 0, x: 0, y: 0 })); await page.waitForTimeout(500);
  const b = await card(page);
  check('bus line: its stops and its length', /Stops\s*\d+/.test(b.body.replace(/\s+/g, ' ')) && /\d+\.\d km/.test(b.body), b.title);
  await page.evaluate(() => document.querySelector('#th-ride').click()); await page.waitForTimeout(2600);
  const r0 = await page.evaluate(() => ({ riding: __touch.things().riding, x: __world.ctrl.target.x, z: __world.ctrl.target.z })); await page.waitForTimeout(900);
  const r1 = await page.evaluate(() => ({ x: __world.ctrl.target.x, z: __world.ctrl.target.z }));
  check('bus line: the ride moves the view along the line, at a pace the eye can follow', r0.riding && Math.hypot(r1.x - r0.x, r1.z - r0.z) > 20 && Math.hypot(r1.x - r0.x, r1.z - r0.z) < 260, `${Math.round(Math.hypot(r1.x - r0.x, r1.z - r0.z))} m in 0.9 s`);
  await page.touchscreen.tap(195, 300); await page.waitForTimeout(300);
  check('bus line: a touch on the map ends the ride', await page.evaluate(() => !__touch.things().riding));
  kinds.bus = b.body; await page.screenshot({ path: `${out}/bus.png` });
  // the sky
  await page.evaluate(() => { __touch.close(); __world.flyTo({ x: 0, y: 0, dist: 2500, az: 0.3, el: 0.12 }, 0); __touch.setTime(-180); }); await page.waitForTimeout(900);
  await page.touchscreen.tap(195, 150); await page.waitForTimeout(700);
  const k = await card(page), el = await page.evaluate(() => document.querySelector('#th-el') && document.querySelector('#th-el').textContent), rows = await page.evaluate(() => [...document.querySelectorAll('#th-sunrows > div')].map(d => d.textContent));
  check('a tap on the sky opens the sun’s day', k.kind === 'sky' && /^\d+°$/.test(el || ''), `${k.kind} ${el}`);
  check('sky: sunrise, highest point, sunset and hours of daylight', rows.length === 4 && /\d+ h \d+ min/.test(rows[3]), rows.join(' | '));
  await page.evaluate(() => __touch.setTime(-900 + 22 * 60)); await page.waitForTimeout(400);
  check('sky: the card follows the time bar into the night', await page.evaluate(() => document.querySelector('#th-el').textContent) !== el, await page.evaluate(() => document.querySelector('#th-el').textContent));
  kinds.sky = k.body; await page.screenshot({ path: `${out}/sky.png` });
  await ctx.close();
}

// ---------- each kind has its own card; the page still answers without the block files ----------
{
  const names = Object.keys(kinds), heads = names.map(n => kinds[n].replace(/[\d.,]+/g, '#').slice(0, 400));
  check('eight kinds of thing, eight different cards', names.length === 8 && new Set(heads).size === 8, names.join(' '));
  const { ctx, page } = await open('?lang=en&nocoach&what=today&noopen', { tiles: false });
  const b = await page.evaluate(ps => { const th = __touch.things(); for (const p of ps) { const t = th.at(p[0], p[1]); if (t.kind === 'bld') return t; } return null; }, T00.p.slice(0, 300));
  await page.evaluate(t => __touch.open(t), b); await page.waitForTimeout(1200);
  const c = await card(page), box = await page.evaluate(() => ({ t: document.querySelector('#th-places').textContent, a: [...document.querySelectorAll('#th-places a')].map(a => a.href) }));
  check('without the block files a building still shows its height, and says the places did not load', /^\d+ m/.test(c.sub) && box.a.length === 1 && box.a[0] === 'https://nanobotco.github.io/phnom-penh/' && !/…$/.test(box.t), box.t);
  await ctx.close();
}

// ---------- the tour shows that things can be tapped ----------
{
  const { ctx, page } = await open('?lang=en&what=today&noopen');
  const n = await page.evaluate(() => __touch.story()); let at = -1, cap = '';
  for (let i = 0; i < n; i++) { await page.evaluate(i => __touch.go(i), i); await page.waitForTimeout(150); const t = await page.evaluate(() => document.getElementById('coach-t').textContent); if (/Tap anything/.test(t)) { at = i; cap = t; break; } }
  check('the tour has a step that says anything can be tapped', at >= 0, cap);
  if (at >= 0) { await page.waitForFunction(() => __S.sel && !['place', 'map'].includes(__S.sel.kind), null, { timeout: 6000 }).catch(() => {}); check('that step opens a thing’s own card', await page.evaluate(() => !!__S.sel && ['bld', 'park', 'wat', 'street', 'lake'].includes(__S.sel.kind)), await page.evaluate(() => __S.sel && __S.sel.kind)); await page.screenshot({ path: `${out}/tour.png` }); }
  await ctx.close();
}

check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
const fails = R.filter(r => !r.ok).length;
writeFileSync(`${out}/../things.json`, JSON.stringify({ at: new Date().toISOString(), checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
