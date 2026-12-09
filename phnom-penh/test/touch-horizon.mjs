// The pass of 1 Dec 2026, as checks on the built page: node test/touch-horizon.mjs [outDir]
// A · the camera is still unless the person moves it (a fresh visit watched for a minute, the tour, What if, time, cards)
// B · Water is one card (rain, river, water in the streets), old links land on their part
// C · What if opens in place with its list and loom; a press shows that event on the same map, on a loop; one press back
// D · the report of 1 Dec from the Human Futures Lab: the simulated camera showed while the panel's edge was dragged
// E · the device's reduce-motion setting; cinematic mode when the person turns it on
// The page is served as a visitor gets it (ARUN_MOTION=default), on the real day. Camera poses are read from the
// page's own camera, not from pictures.
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
process.env.ARUN_MOTION = 'default'; process.env.ARUN_MODE = 'today';
const { serve, EXE } = await import('./touch-sizes.mjs');
const out = process.argv[2] || 'test/results/touch/horizon'; mkdirSync(out, { recursive: true });
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = [], errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
const NOW = Date.parse('2026-11-30T05:00:00Z');
const PHONE = { width: 390, height: 844 }, LAPTOP = { width: 1440, height: 900 };
async function open(vp, q = '?lang=en&noflow=1', { touch = vp.width < 900, media = null } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch, reducedMotion: media || 'no-preference' });
  // the page's clock at 12:00 on 30 Nov 2026 in Phnom Penh, the day of the river and weather copies saved with it (8 Dec: B2 failed on any later day)
  await ctx.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, NOW);
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  return { ctx, page };
}
const ready = page => page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
const pose = page => page.evaluate(() => { const c = __world.ctrl; return [c.target.x, c.target.z, c.dist, c.az, c.el].map(v => Math.round(v * 1000) / 1000).join(','); });
const moving = page => page.evaluate(() => !!(__world.ctrl.anim || __S.orbit));
const sel = page => page.evaluate(() => __S.sel && __S.sel.kind);
// watch the camera: start a recorder in the page that notes every frame on which the pose differs from the frame before
const watch = page => page.evaluate(() => { const W = window.__watch = { frames: 0, moved: 0, eased: 0, last: null, on: true }; const f = () => { if (!W.on) return; const c = __world.ctrl, p = [c.target.x, c.target.z, c.dist, c.az, c.el].map(v => v.toFixed(3)).join(','); W.frames++; if (W.last !== null && p !== W.last) W.moved++; if (c.anim || __S.orbit) W.eased++; W.last = p; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const watched = page => page.evaluate(() => { const W = window.__watch; W.on = false; return { frames: W.frames, moved: W.moved, eased: W.eased }; });

// ---------- A · the camera ----------
{
  const { ctx, page } = await open(PHONE);
  const r0 = await page.evaluate(() => ({ cine: __ready.cine, opening: __S.opening, mode: __touch.motion.mode, tour: __S.tour }));
  check('A1 a first visit opens with no cinematic opening and no tour', r0.cine === false && r0.opening === false && r0.mode === 'still' && r0.tour === false, JSON.stringify(r0));
  await watch(page); await page.waitForTimeout(60000); const w1 = await watched(page);
  check('A2 sixty seconds untouched: the camera does not move on any frame', w1.frames > 600 && w1.moved === 0 && w1.eased === 0, JSON.stringify(w1));
  await page.screenshot({ path: `${out}/a-first-visit.png` });
  // the tour, step by step: the view may change in one cut on a Next press and is never eased or turned
  const n = await page.evaluate(() => __touch.story()); let eased = 0, cuts = 0, dived = 0, lastP = await pose(page);
  await watch(page);
  for (let i = 1; i < n; i++) {
    await page.evaluate(() => __touch.next()); await page.waitForTimeout(700);
    if (await moving(page)) eased++;
    if (await page.evaluate(() => __dive.active >= 0)) dived++;
    const p = await pose(page); if (p !== lastP) cuts++; lastP = p;
    if (await page.evaluate(() => !!(__touch.region() && __touch.region().active))) await page.evaluate(() => __touch.closeRegion());
  }
  const w2 = await watched(page);
  check('A3 the tour never eases or turns the camera, and drops into no street by itself', eased === 0 && w2.eased === 0 && dived === 0, `steps ${n}, views changed in a cut ${cuts}, frames with a pose change ${w2.moved}`);
  check('A4 a cut is one frame: no more frames with a changed pose than cuts', w2.moved <= cuts, `${w2.moved} <= ${cuts}`);
  await page.evaluate(() => { __touch.tourOff(true); __touch.close(); __touch.setTime(__touch.today().mNow()); }); await page.waitForTimeout(300);
  // cards, the time bar and the river label do not move the camera
  const p0 = await pose(page); await watch(page);
  for (const k of ['air', 'water', 'rain', 'river', 'traffic', 'dc', 'whatif']) { await page.evaluate(k => __touch.open({ kind: k }), k); await page.waitForTimeout(250); }
  await page.evaluate(() => __touch.close());
  await page.evaluate(() => __touch.openTb()); await page.waitForTimeout(450);   // 7 Dec: the bar folds on a phone
  const tb = await (await page.$('#tb-cv')).boundingBox();
  await page.touchscreen.tap(tb.x + tb.width * 0.8, tb.y + 10); await page.waitForTimeout(300);
  await page.click('#now-b'); await page.waitForTimeout(2600);
  const g = await page.evaluate(() => { const e = document.querySelector('.lbl.gauge'); const r = e && e.getBoundingClientRect(); return r && e.style.display !== 'none' ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
  if (g) { await page.touchscreen.tap(g[0], g[1]); await page.waitForTimeout(500); }
  const w3 = await watched(page);
  check('A5 opening seven cards, scrubbing time, pressing Now and tapping the river label leave the camera where it was', w3.moved === 0 && w3.eased === 0 && (await pose(page)) === p0, JSON.stringify(w3) + (g ? ' · gauge tapped → ' + await sel(page) : ' · gauge label not in view'));
  await page.evaluate(() => __touch.close());
  // the person's own camera buttons: one short step
  await page.evaluate(() => { __world.ctrl.az += 1.2; }); await page.click('#compass'); await page.waitForTimeout(120);
  const mid = await page.evaluate(() => __world.ctrl.anim ? __world.ctrl.anim.ms : 0); await page.waitForTimeout(900);
  check('A6 north-up eases for at most 0.6 s and ends north', mid > 0 && mid <= 600 && Math.abs(await page.evaluate(() => Math.sin(__world.ctrl.az))) < 0.01 && !(await moving(page)), `ease ${mid} ms`);
  await ctx.close();
}

// ---------- B · Water ----------
{
  const { ctx, page } = await open(PHONE, '?lang=en&noflow=1&nocoach=1');
  const chips = await page.evaluate(() => [...document.querySelectorAll('.cchip')].map(b => b.dataset.k));
  check('B1 three readings: air, water, traffic', chips.join() === 'air,water,traffic', chips.join());
  const cw = await page.evaluate(() => document.querySelector('#c-water').textContent);
  check('B2 the Water reading names rain and the river together', /(Dry|mm)/.test(cw) && /\d\.\d\d m/.test(cw), cw);
  await page.touchscreen.tap(...(await page.evaluate(() => { const r = document.querySelector('.cchip[data-k="water"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }))); await page.waitForTimeout(500);
  const parts = await page.evaluate(() => ({ sel: __S.sel.kind, secs: [...document.querySelectorAll('#card .wsec')].map(s => s.id), rows: [...document.querySelectorAll('.wsum .evrow')].map(r => r.innerText.replace(/\s+/g, ' ').trim()), sticky: getComputedStyle(document.querySelector('.wtop')).position, time: document.querySelector('#wt-time').textContent, scrollers: [...document.querySelectorAll('#card *')].filter(e => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4 && e.tagName !== 'PRE').length }));
  check('B3 one card with rain, river and street water in one scroll, title and time fixed at its top', parts.sel === 'water' && parts.secs.join() === 'sec-rain,sec-river,sec-water' && parts.sticky === 'sticky' && parts.scrollers === 0 && /\d\d:\d\d/.test(parts.time), JSON.stringify(parts.secs) + ' ' + parts.time);
  check('B4 the top rows say how often each is read and what kind of number it is', /hour by hour/.test(parts.rows[0]) && /(Calculated|Forecast|No recent data)/.test(parts.rows[0]) && /one reading a day/.test(parts.rows[1]) && /(Measured|Forecast|No recent data)/.test(parts.rows[1]) && /\d\.\d\d m/.test(parts.rows[1]) && /No recent data/.test(parts.rows[2]), parts.rows.join(' | '));
  await page.screenshot({ path: `${out}/b-water.png` });
  // a row leads to its part
  await page.evaluate(() => document.querySelector('.wsum [data-sec="river"]').click()); await page.waitForTimeout(700);
  const at = id => page.evaluate(id => { const c = document.querySelector('#card').getBoundingClientRect(), s = document.querySelector(id).getBoundingClientRect(); return Math.round(s.top - c.top); }, id);
  const riverTop = await at('#sec-river');
  check('B5 the River row scrolls to the river, under the fixed title; the card\'s kind follows', riverTop >= 30 && riverTop < 90 && (await sel(page)) === 'river', `top ${riverTop}px`);
  const rv = await page.evaluate(() => ({ day: !!document.querySelector('#sec-river #rv-day'), sec: !!document.querySelector('#sec-river #rv-sec'), rise: !!document.querySelector('#sec-water #rise'), rain: !!document.querySelector('#sec-rain #tr2-chart') }));
  check('B6 the river\'s own chart and day slider, the rain chart and the river-rise ruler are all on this card', rv.day && rv.sec && rv.rise && rv.rain, JSON.stringify(rv));
  await page.evaluate(() => __touch.close());
  // opened and closed ten times: one of each part, one answer to a slider move
  for (let i = 0; i < 10; i++) { await page.evaluate(() => __touch.open({ kind: 'water' })); await page.evaluate(() => __touch.close()); }
  await page.evaluate(() => __touch.open({ kind: 'water' })); await page.waitForTimeout(300);
  const once = await page.evaluate(() => { let n = 0; const r = __touch.river(), was = r.onDay; r.onDay = () => { n++; }; const inp = document.querySelector('#rv-day'); inp.value = String(+inp.value - 3); inp.dispatchEvent(new Event('input', { bubbles: true })); r.onDay = was; return { n, days: document.querySelectorAll('#rv-day').length, charts: document.querySelectorAll('#tr2-chart').length }; });
  check('B7 after ten opens and closes a move of the river\'s day slider is answered once', once.n === 1 && once.days === 1 && once.charts === 1, JSON.stringify(once));
  await page.evaluate(() => __touch.close());
  // the link the page makes for a part of the card, and the older kinds of link
  await ctx.close();
  for (const [k, id] of [['rain', '#sec-rain'], ['river', '#sec-river'], ['water', '.wtop']]) {
    const { ctx: c2, page: p2 } = await open(PHONE, `?lang=km&noflow=1#v=1&c=0,-1200,5200,0.4,0.9&k=${k}&w=today&l=km${k === 'water' ? '&rise=3' : ''}${k === 'river' ? '&d=2026-11-20' : ''}`);
    await p2.waitForTimeout(900);
    const got = await p2.evaluate(id => { const c = document.querySelector('#card').getBoundingClientRect(), e = document.querySelector(id), s = e && e.getBoundingClientRect(); return { sel: __S.sel && __S.sel.kind, top: s ? Math.round(s.top - c.top) : null, lang: document.documentElement.lang, cam: Math.round(__world.ctrl.dist), rise: __S.rise, day: __touch.river().day, title: document.querySelector('.wtop h2').textContent }; }, id);
    check(`B8 an old link with k=${k} opens the Water card at that part, with its camera and language`, got.sel === k && got.top !== null && got.top < 90 && got.lang === 'km' && got.cam === 5200 && got.title === 'ទឹក' && (k !== 'water' || got.rise === 3) && (k !== 'river' || got.day === '2026-11-20'), JSON.stringify(got));
    await c2.close();
  }
}

const backLive = async page => { if (!(await page.$('.simband button:visible'))) { await page.click('#modes [data-mode="sim"]'); await page.waitForTimeout(400); } await Promise.all([page.waitForNavigation(), page.click('.simband button')]); };   // 7 Dec: the simulated band's Back to live (the Simulate tab opens it when no card is up)
// ---------- C · What if ----------
{
  const { ctx, page } = await open(PHONE, '?lang=en&noflow=1&nocoach=1');
  await page.evaluate(() => { __world.flyTo({ x: 300, y: -900, dist: 4100, az: 0.7, el: 0.8 }, 0); __touch.setTime(__touch.today().mNow() + 180); }); await page.waitForTimeout(200);
  const before = { pose: await pose(page), m: await page.evaluate(() => __S.m) };
  await watch(page); await page.click('#modes [data-mode="sim"]'); await page.waitForTimeout(600);
  const w1 = await watched(page);
  const st = await page.evaluate(() => ({ sel: __S.sel.kind, m: __S.m, rows: [...document.querySelectorAll('.wi-row')].map(b => b.innerText.replace(/\s+/g, ' ').trim()), bars: document.querySelectorAll('.wi-row .wi-bar').length, a: document.querySelector('#wi-a').textContent, b: document.querySelector('#wi-b').textContent, say: document.querySelector('#wi-say').textContent, res: document.querySelector('#wi-res').textContent, tags: [...document.querySelectorAll('#wi .ev')].map(e => e.innerText.trim()), href: location.href }));
  check('C1 What if opens as a card: same page, same camera, same minute', st.sel === 'whatif' && (await pose(page)) === before.pose && st.m === before.m && w1.moved === 0 && !/what=storm/.test(st.href), `frames moved ${w1.moved}`);
  check('C2 the list: storm, flood, air, traffic, river, computer, each with how far ahead it is seen', st.rows.length === 6 && /Warned about 17 min before, at 28 corners/.test(st.rows[0]) && /Warned about 28 min before/.test(st.rows[1]) && /Warned 4 h 10 min before/.test(st.rows[2]) && /Seen as it happens/.test(st.rows[3]) && st.bars === 4, st.rows.join(' | '));
  check('C3 the loom opens on a pair: 1 thing to do now, 4 with the warning 6 h earlier; labelled What if and Simulated', st.a === '1' && st.b === '4' && /6 h earlier, 4 of 5/.test(st.say) && /only the earlier warning/.test(st.res) && st.tags.some(t => /What if/.test(t)) && st.tags.some(t => /Simulated/.test(t)), `${st.a} → ${st.b} · ${st.say} · ${st.res}`);
  await page.evaluate(() => { document.querySelector('#card').scrollTop = document.querySelector('#wi-loom-h').offsetTop - 8; }); await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/c-loom.png` });
  // one slider makes a different result; cases with no gain say so
  const drag = async (id, v) => page.evaluate(([id, v]) => { const e = document.querySelector(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); return { a: document.querySelector('#wi-a').textContent, b: document.querySelector('#wi-b').textContent, say: document.querySelector('#wi-say').textContent, res: document.querySelector('#wi-res').textContent }; }, [id, v]);
  const l0 = await drag('#wi-lead', 0), l12 = await drag('#wi-lead', 12);
  check('C4 no earlier warning: no difference, and the words ask for the slider; 12 h earlier: all five', l0.a === l0.b && /Slide it/.test(l0.say) && l0.res === '' && l12.b === '5', `${l0.a}→${l0.b} "${l0.say}" · ${l12.a}→${l12.b}`);
  const late36 = await drag('#wi-late', 36); await drag('#wi-lead', 2); const none = await drag('#wi-lead', 2);
  check('C5 found out at hour 36 with 2 h of warning: nothing opens, and the card says it is still too late', none.a === '0' && none.b === '0' && /still too late/.test(none.say), `${late36.a}→${late36.b} · ${none.say}`);
  const early = await drag('#wi-late', 1); await drag('#wi-lead', 1); const all = await drag('#wi-lead', 1);
  check('C6 found out at hour 1: everything was still possible, and the card says there is no difference', all.a === '5' && all.b === '5' && /No difference/.test(all.say), all.say);
  await page.screenshot({ path: `${out}/c-loom-no-gain.png` });
  // a finger on the loom moves the moment of finding out
  await drag('#wi-lead', 6);
  const box = await page.evaluate(() => { const r = document.querySelector('#wi-cv').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await page.touchscreen.tap(box[0] + 6 + (box[2] - 12) * 18 / 36, box[1] + box[3] * 0.4); await page.waitForTimeout(200);
  const tapped = await page.evaluate(() => __touch.whatIf().state.late);
  check('C7 a touch on the loom at hour 18 sets the moment of finding out to 18', tapped === 18, tapped);
  // the windows closing, played by the person and stopped
  await page.evaluate(() => document.querySelector('#wi-play').click()); await page.waitForTimeout(1500);
  const pl = await page.evaluate(() => ({ playing: __touch.whatIf().playing, late: __touch.whatIf().state.late }));
  await page.evaluate(() => document.querySelector('#wi-play').click());
  check('C8 "Watch the windows close" runs the hour forward and stops on a second press', pl.playing && pl.late > 18 && !(await page.evaluate(() => __touch.whatIf().playing)), JSON.stringify(pl));
  // the record of a run: what it was made from, and a hash that follows the inputs
  const rec = await page.evaluate(async () => { const W = __touch.whatIf(); W.state = { late: 12, lead: 6, threshold: 0.8, budget: 3000 }; await new Promise(r => setTimeout(r, 300)); const a = W.record(); W.state = { late: 12, lead: 7 }; await new Promise(r => setTimeout(r, 300)); const b = W.record(); W.state = { late: 12, lead: 6 }; await new Promise(r => setTimeout(r, 300)); return { a, b, again: W.record().input_sha256, link: __touch.link(), ev: __touch.evidence('wi-loom') }; });
  check('C9 a run\'s record names its seed, count and inputs; its hash changes with them and comes back with them', rec.a.inputs.seed === 173 && rec.a.inputs.count === 240 && rec.a.kind === 'synthetic' && /^[0-9a-f]{64}$/.test(rec.a.input_sha256) && rec.a.input_sha256 !== rec.b.input_sha256 && rec.again === rec.a.input_sha256 && rec.a.result.open_now === 1 && rec.a.result.open_with_warning === 4, rec.a.input_sha256.slice(0, 16));
  check('C10 the link to this view carries the card and the loom\'s four settings; the evidence box says nothing was measured', /k=whatif/.test(rec.link) && /hz=12,6,80,3000/.test(rec.link) && rec.ev && rec.ev.kind === 'sim' && /Nothing here was measured/.test(JSON.stringify(rec.ev.rows)), rec.link.split('#')[1]);
  await drag('#wi-late', 12); await drag('#wi-lead', 6);
  // no prices and no currency on the card
  const txt = await page.evaluate(() => document.querySelector('#card').innerText);
  check('C11 no currency sign, price or tier on the card', !/[$฿៛€]|US\$|USD|per month|price/i.test(txt), '');
  // the storm, on the same map: one press
  const camBefore = await pose(page);
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('.wi-row[data-i="0"]').click())]);
  await ready(page); await page.waitForTimeout(1200);
  const storm = await page.evaluate(() => ({ what: __touch.what, loop: __touch.loop(), playing: __S.playing, m: __S.m, tour: __S.tour, toast: document.querySelector('#toast').textContent, loopB: !document.querySelector('#loop-b').hidden, place: document.querySelector('.brand [data-w="place"]').textContent }));
  check('C12 "A storm crosses the city" opens the simulated storm at the same camera, labelled, playing that stretch', storm.what === 'storm' && (await pose(page)) === camBefore && storm.loop && storm.loop.a === 40 && storm.loop.b === 124 && storm.playing && !storm.tour && /simulated/i.test(storm.toast) && storm.loopB && /Simulated/.test(storm.place), JSON.stringify(storm));
  await watch(page);
  const seen = await page.evaluate(() => new Promise(res => { let max = -1e9, wraps = 0, last = __S.m, warn = false, heavy = false; const t0 = performance.now(); const f = () => { const m = __S.m; if (m < last - 20) wraps++; last = m; max = Math.max(max, m); for (const t of __touch.alertText()) { const b = t.split('\n')[0]; if (/coming/.test(b)) warn = true; if (/now/.test(b)) heavy = true; } if (wraps >= 2 || performance.now() - t0 > 40000) res({ wraps, max, warn, heavy, dials: document.querySelectorAll('.eta').length }); else requestAnimationFrame(f); }; f(); }));
  const w2 = await watched(page);
  check('C13 the stretch repeats: the warning, then the event, then back to the start, with the camera still', seen.wraps >= 2 && seen.max <= 126 && seen.warn && seen.heavy && w2.moved === 0, JSON.stringify(seen) + ` frames moved ${w2.moved}`);
  await page.screenshot({ path: `${out}/c-storm-loop.png` });
  await page.click('#loop-b'); await page.waitForTimeout(200);
  check('C14 the loop button releases the stretch', await page.evaluate(() => __touch.loop() === null && document.querySelector('#loop-b').hidden), '');
  // one press back to today: the same camera, the What if card open again with the loom as it was left
  await backLive(page);
  await ready(page); await page.waitForTimeout(900);
  const back = await page.evaluate(() => ({ what: __touch.what, sel: __S.sel && __S.sel.kind, st: __touch.whatIf().state, now: Math.abs(__S.m - __touch.today().mNow()) < 12 }));
  check('C15 "‹ Today" returns to the real day at the same camera, What if open, the loom as it was left', back.what === 'today' && back.sel === 'whatif' && (await pose(page)) === camBefore && back.st.late === 12 && back.st.lead === 6 && back.now, JSON.stringify(back));
  // Back closes the card and leaves the camera
  await page.goBack(); await page.waitForTimeout(400);
  check('C16 the browser\'s Back does not move the camera', (await pose(page)) === camBefore, await sel(page));
  // "The river rises" lands on the ruler in the Water card
  await page.evaluate(() => __touch.pick('river')); await page.waitForTimeout(700);
  const rz = await page.evaluate(() => { const c = document.querySelector('#card').getBoundingClientRect(), s = document.querySelector('#rise').getBoundingClientRect(); return { sel: __S.sel.kind, inView: s.top > c.top && s.bottom < c.bottom + 4 }; });
  check('C17 "The river rises" opens the Water card with the ruler in view', rz.sel === 'water' && rz.inView, JSON.stringify(rz));
  await ctx.close();
  // Khmer and Thai: every word of the card comes from that language's list
  for (const lang of ['km', 'th']) {
    const { ctx: c2, page: p2 } = await open(PHONE, `?lang=${lang}&noflow=1&nocoach=1&open=whatif`); await p2.waitForTimeout(700);
    const t = await p2.evaluate(() => ({ text: document.querySelector('#wi').innerText, over: [...document.querySelectorAll('#wi *')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible' && e.children.length === 0).length, wide: document.documentElement.scrollWidth > innerWidth }));
    const latin = (t.text.match(/[A-Za-z]{4,}/g) || []).filter(x => !/^(ARUN)$/.test(x));
    check(`C18 ${lang}: no English left on the card, nothing runs off the side`, latin.length === 0 && !t.wide, latin.slice(0, 6).join(' '));
    await p2.evaluate(() => { document.querySelector('#card').scrollTop = document.querySelector('#wi-loom-h').offsetTop - 8; }); await p2.waitForTimeout(250);
    await p2.screenshot({ path: `${out}/c-loom-${lang}.png` });
    await c2.close();
  }
}

// ---------- D · the report of 1 Dec: the simulated camera under a street photo ----------
{
  const { ctx, page } = await open(LAPTOP, '?lang=en&noflow=1&nocoach=1');
  await page.evaluate(() => __touch.open({ kind: 'j', i: 3 })); await page.waitForTimeout(2500);
  const under = await page.evaluate(() => { const cv = document.querySelector('#street > canvas:not(.pano-cv)'); return { vis: getComputedStyle(cv).visibility, view: __S.jview }; });
  check('D1 under a street photo the simulated camera is not shown', under.view === 'photo' && under.vis === 'hidden', JSON.stringify(under));
  // while the panel's edge is dragged, the photo's canvas has its picture on every frame that is painted
  const g = await (await page.$('#grip')).boundingBox();
  // a second resize observer on the same box, made after the photo's own, runs after it in the same frame: what it reads is what gets painted
  await page.evaluate(() => { const cv = document.querySelector('#street .pano-cv'), gl = cv.getContext('webgl2') || cv.getContext('webgl'), W = window.__blank = { frames: -1, blank: 0, on: true }, px = new Uint8Array(4);
    // (an observer's first call comes when it starts, not after a resize: it is not counted)
    new ResizeObserver(() => { if (!W.on) return; if (W.frames < 0) { W.frames = 0; return; } let s = 0; for (let a = 1; a < 4; a++) for (let b = 1; b < 4; b++) { gl.readPixels(Math.floor(gl.drawingBufferWidth * a / 4), Math.floor(gl.drawingBufferHeight * b / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); s += px[0] + px[1] + px[2]; } W.frames++; if (s === 0) W.blank++; }).observe(document.querySelector('#street')); });
  await page.mouse.move(g.x + g.width / 2, g.y + 300); await page.mouse.down();
  for (let i = 1; i <= 60; i++) { await page.mouse.move(g.x + g.width / 2 + i * 2, g.y + 300); await page.waitForTimeout(16); }
  const mid = await (await page.$('#street')).boundingBox(); await page.screenshot({ path: `${out}/d-photo-while-dragging.png`, clip: mid });
  await page.mouse.up(); await page.waitForTimeout(300);
  const bl = await page.evaluate(() => { window.__blank.on = false; return window.__blank; });
  check('D2 dragging the panel\'s edge: the street photo is drawn after every resize, never left empty', bl.frames >= 20 && bl.blank === 0, `${bl.frames} resizes, ${bl.blank} left empty`);
  // a wheel over the panel scrolls the panel, not the map
  await page.evaluate(() => __touch.open({ kind: 'whatif' })); await page.waitForTimeout(400);
  const d0 = await page.evaluate(() => __world.ctrl.dist); const cb = await (await page.$('#card')).boundingBox();
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await page.mouse.wheel(0, 500); await page.waitForTimeout(500);
  const sc = await page.evaluate(() => ({ dist: __world.ctrl.dist, top: document.querySelector('#card').scrollTop }));
  check('D3 a wheel over the panel scrolls the card and leaves the map\'s zoom alone', sc.dist === d0 && sc.top > 100, JSON.stringify(sc));
  await page.screenshot({ path: `${out}/d-laptop-whatif.png` });
  await ctx.close();
}

// ---------- E · reduce motion, and cinematic mode ----------
{
  const { ctx, page } = await open(PHONE, '?lang=en&noflow=1', { media: 'reduce' });
  const r = await page.evaluate(() => ({ reduced: __touch.motion.reduced, cine: __touch.motion.cine, opening: __S.opening }));
  await page.evaluate(() => { __world.ctrl.az += 1; }); await page.click('#compass');
  const inst = await page.evaluate(() => !__world.ctrl.anim && Math.abs(Math.sin(__world.ctrl.az)) < 0.01);
  await page.click('#layers'); const offered = await page.evaluate(() => [...document.querySelectorAll('.menu button')].some(b => /Camera moves/.test(b.textContent))); await page.keyboard.press('Escape');
  await page.evaluate(() => __touch.go(3)); await page.waitForTimeout(300); const auto = await page.evaluate(() => __S.playing);
  await page.evaluate(() => { __touch.tourOff(true); __touch.openTb(); }); await page.waitForTimeout(450); await page.click('#play'); await page.waitForTimeout(400); const byHand = await page.evaluate(() => __S.playing); await page.click('#play');
  check('E1 with the device set to reduce motion: no easing, cinematic mode not offered, nothing plays by itself, the play button still plays', r.reduced && !r.cine && !r.opening && inst && !offered && !auto && byHand, JSON.stringify({ ...r, inst, offered, auto, byHand }));
  // the setting changes while the page is open
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.waitForTimeout(200);
  const live = await page.evaluate(() => __touch.motion.reduced);
  check('E2 the device setting is read again when it changes', live === false, live);
  await ctx.close();
}
{
  const { ctx, page } = await open(PHONE, '?lang=en&noflow=1&nocoach=1');
  await page.click('#layers'); await page.evaluate(() => [...document.querySelectorAll('.menu button')].find(b => /Camera moves/.test(b.textContent)).click()); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  const on = await page.evaluate(() => ({ mode: __touch.motion.mode, stored: localStorage.getItem('arun.motion') }));
  await page.evaluate(() => { __touch.tourOn(); __touch.go(1); }); await page.waitForTimeout(1600);
  const turning = await page.evaluate(() => !!__S.orbit);
  await page.click('#coach-x'); await page.waitForTimeout(100);
  const stopped = await page.evaluate(() => !__S.orbit && !__world.ctrl.anim && !__S.playing);
  check('E3 "Camera moves by itself" in the layers menu turns cinematic mode on and stores the choice; the tour then turns the city', on.mode === 'cine' && on.stored === 'cine' && turning, JSON.stringify(on));
  check('E4 closing the tour stops what it had set moving', stopped, '');
  await page.reload(); await ready(page);
  check('E5 the choice holds on the next visit', await page.evaluate(() => __touch.motion.mode === 'cine'), '');
  await ctx.close();
}

check('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
const fail = R.filter(r => !r.ok).length;
writeFileSync(`${out}/check.json`, JSON.stringify({ at: new Date().toISOString(), browser: 'Chrome for Testing (playwright chromium-1228), emulated sizes on a Mac', pass: R.length - fail, fail, checks: R }, null, 1));
console.log(`${R.length - fail}/${R.length}`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
