// The front screen on real time, on the built page: node test/touch-today.mjs [outDir]
// The page's clock is set to 12:00 on 30 Nov 2026 in Phnom Penh and the live route is answered from the Open-Meteo replies
// saved that day (test/fixtures/today/), so every number on screen can be compared with its source.
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/today'; mkdirSync(out, { recursive: true });
const fx = f => JSON.parse(readFileSync(new URL('./fixtures/today/' + f, import.meta.url), 'utf8'));
const WX = fx('open-meteo-weather-2026-11-30.json'), AQ = fx('open-meteo-air-2026-11-30.json');
const RJ = JSON.parse(readFileSync(new URL('../data/river.json', import.meta.url), 'utf8'));
const NOW = Date.parse('2026-11-30T05:00:00Z');                    // 12:00 in Phnom Penh
const part = (d, source) => ({ source, cell: { lat: d.latitude, lon: d.longitude }, utc_offset_seconds: d.utc_offset_seconds, current: d.current, hourly: d.hourly, units: d.hourly_units, fetched_at: new Date(NOW).toISOString() });
const reply = ({ sensors = [14.2, 9.8, 11.0], air = AQ, weather = WX, now = NOW } = {}) => ({ at: new Date(now).toISOString(), tz: 'Asia/Phnom_Penh', weather: weather ? part(weather, 'Open-Meteo forecast API (weather model, not a station)') : null, air: air ? part(air, 'CAMS global air model through the Open-Meteo air-quality API') : null,
  sensors: sensors.map((pm25, i) => ({ name: 'Sensor ' + (i + 1), lat: 11.56 + i * 0.01, lon: 104.92, pm25, at: new Date(now - (10 + i * 7) * 60000).toISOString(), by: 'AirGradient', licence: 'CC BY-SA 4.0' })), ok: {} });
const hour = (d, key, iso) => d.hourly[key][d.hourly.time.indexOf(iso)];
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const R = [], errs = [];
const check = (name, ok, note = '') => { R.push({ name, ok: !!ok, note: String(note) }); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
async function open(q = '?lang=en&nocoach&what=today', { live = reply(), now = NOW, vp = { width: 390, height: 844 }, touch = true, mapbox = null, init = null } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch && vp.width < 900 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(t => { const real = Date.now.bind(Date), d = t - real(); Date.now = () => real() + d; }, now);
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => (r.request().url().endsWith('/today') && live ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(live) }) : r.fulfill({ status: 404, body: 'x' })));
  await page.route(/api\.mapbox\.com|events\.mapbox/, mapbox || (r => r.abort()));
  if (init) await page.addInitScript(init);
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.waitForFunction(() => !__touch.flow() || !__touch.flow().busy, null, { timeout: 25000 }).catch(() => {});   // the ask made at load has ended, one way or the other
  return { ctx, page };
}
const txt = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const front = page => page.evaluate(() => ({ what: __touch.what, m: __S.m, clock: document.getElementById('t-clock').textContent, day: document.getElementById('t-day').textContent, chips: Object.fromEntries([...document.querySelectorAll('.cchip')].map(c => [c.dataset.k, c.querySelector('b').textContent])), labels: [...document.querySelectorAll('.cchip .tl')].map(e => e.textContent), alerts: __touch.alertText(), mode: document.getElementById('status-t').textContent, traffic: __S.layers.traffic, air: __S.layers.air, dials: document.querySelectorAll('.eta').length }));
const backLive = async page => { if (!(await page.$('.simband button:visible'))) { await page.click('#modes [data-mode="sim"]'); await page.waitForTimeout(400); } await Promise.all([page.waitForNavigation(), page.click('.simband button')]); };   // 7 Dec: the simulated band's Back to live (the Simulate tab opens it when no card is up)
const aqiOf = pm => { const B = [[0, 9, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150], [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500]]; for (const [c0, c1, a0, a1] of B) if (pm <= c1) return Math.round(a0 + (pm - c0) / (c1 - c0) * (a1 - a0)); return 500; };

// ---------- the front screen at noon on a quiet day ----------
{
  const { ctx, page } = await open();
  const f = await front(page);
  check('the page opens on the real day, at now', f.what === 'today' && f.clock === '12:00' && /30 Nov/.test(f.day), `${f.day} ${f.clock}`);
  check('the date line says this is now', /^Now · /.test(f.day), f.day);
  check('ahead of now the date line says Forecast, behind it Earlier, and a Now button leads back', await page.evaluate(async () => { const d = () => document.getElementById('t-day').textContent, nb = document.getElementById('now-b'), hid0 = nb.hidden; /* 7 Dec: the bar folds on a phone; the Now button lives in it */ __touch.openTb(); await new Promise(r => setTimeout(r, 450)); __touch.setTime(__S.m + 600); const a = d(), shown = !nb.hidden && nb.getBoundingClientRect().height >= 40; __touch.setTime(__S.m - 900); const b = d(); nb.click(); await new Promise(r => setTimeout(r, 1400)); return hid0 && shown && /^Forecast · /.test(a) && /^Earlier · /.test(b) && /^Now · /.test(d()) && nb.hidden; }));
  check('no alert on a day when the sensors and the forecasts are calm', f.alerts.length === 0, f.alerts.join(' | ') || 'none');
  check('no simulated layers on the front: no modelled cars, no PM field, no dials', f.traffic === false && f.air === false && f.dials === 0);
  check('the air reading is the median of the sensors that reported (11.0 µg/m³ → Moderate)', f.chips.air === 'OK' || f.chips.air === 'Moderate', f.chips.air);
  // 1 Dec: rain and the river are one reading, Water: the hour's rain (or Dry), then the river's level
  check('the Water reading ends with DHRW’s river level for the day', f.chips.water.endsWith(' · ' + RJ.bulletins['2026-11-30'].stations.find(s => s.code === '033401').level.toFixed(2) + ' m') && f.labels.includes('Water') && !f.labels.includes('Rain'), f.chips.water);
  { const mm = hour(WX, 'precipitation', '2026-11-30T12:00'); check('and starts with the weather model’s rain for the hour', f.chips.water.startsWith(mm < 0.2 ? 'Dry' : mm.toFixed(1) + ' mm'), `${f.chips.water} (${mm} mm)`); }
  await page.screenshot({ path: `${out}/front.png` });
  // air card
  await page.evaluate(() => __touch.open({ kind: 'air' })); await page.waitForTimeout(400);
  const a = await page.evaluate(() => ({ v: document.querySelector('#ta-v').textContent, tag: document.querySelector('#ta-sub .ev').textContent, sub: document.querySelector('#ta-sub').textContent, rows: [...document.querySelectorAll('#ta-list .list > div')].map(d => d.textContent), note: document.querySelector('#ta-n').textContent, sim: document.getElementById('card-body').textContent.includes('Simulated') }));
  check('air card: the number is the sensors’ median, tagged Measured', a.v === String(aqiOf(11.0)) && a.tag === 'Measured' && /3 sensors/.test(a.sub), `${a.v} · ${a.sub}`);
  check('air card: each sensor with its own time and value', a.rows.length === 3 && a.rows[0].includes('14.2') && /\d\d:\d\d/.test(a.rows[0]), a.rows[0]);
  check('air card: model and sensors both given, not merged', a.note.includes(`model says AQI ${Math.round(hour(AQ, 'us_aqi', '2026-11-30T12:00'))}`) && a.note.includes(`sensors say ${aqiOf(11.0)}`), a.note);
  check('air card: nothing on it is labelled Simulated', !a.sim);
  await page.evaluate(() => document.querySelector('[data-ev="td-air"]').click()); await page.waitForTimeout(100);
  check('air card: the forecast tag leads to the model and its one-cell limit', /CAMS/.test(await txt(page, '.ev-box')) && /45 km/.test(await txt(page, '.ev-box')));
  await page.screenshot({ path: `${out}/air.png` });
  // tomorrow afternoon: forecasts
  await page.evaluate(() => __touch.setTime(1440 + 16 * 60 - 900)); await page.waitForTimeout(300);
  const t = await page.evaluate(() => ({ v: document.querySelector('#ta-v').textContent, tag: document.querySelector('#ta-sub .ev').textContent, sub: document.querySelector('#ta-sub').textContent }));
  check('tomorrow 16:00: the air number is the model’s hour, tagged Forecast', t.v === String(Math.round(hour(AQ, 'us_aqi', '2026-12-01T16:00'))) && t.tag === 'Forecast', `${t.v} · ${t.sub}`);
  const f2 = await front(page);
  check('tomorrow: the Water reading ends with DHRW’s forecast for 1 Dec', f2.chips.water.endsWith(RJ.bulletins['2026-11-30'].stations.find(s => s.code === '033401').forecast[0].level.toFixed(2) + ' m'), f2.chips.water);
  await page.evaluate(() => __touch.open({ kind: 'rain' })); await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ v: document.querySelector('#tr2-v').textContent, tag: document.querySelector('#tr-sub .ev').textContent, p: document.querySelector('#tr2-p').textContent, next: document.querySelector('#tr2-s').textContent }));
  check('rain card tomorrow 16:00: the model’s millimetres and chance for that hour, tagged Forecast', r.v === hour(WX, 'precipitation', '2026-12-01T16:00').toFixed(1) && r.tag === 'Forecast' && r.p.startsWith(String(hour(WX, 'precipitation_probability', '2026-12-01T16:00'))), `${r.v} mm · ${r.p}`);
  await page.evaluate(() => __touch.setTime(-180 - 240)); await page.waitForTimeout(300);
  check('an hour gone (08:00 today): the model’s value is tagged Calculated, not Forecast', await txt(page, '#tr-sub .ev') === 'Calculated', await txt(page, '#tr-sub'));
  await page.screenshot({ path: `${out}/rain.png` });
  // a corner: the photo, and no numbers a camera would send
  await page.evaluate(() => { __touch.setTime(-180); __touch.open({ kind: 'j', i: 0 }); }); await page.waitForTimeout(500);
  const j = await page.evaluate(() => ({ sends: !!document.querySelector('#jnums'), tabs: [...document.querySelectorAll('.tabs [data-v]')].map(b => b.dataset.v), what: !!document.querySelector('#whatif-b') }));
  check('a street corner on the real day: the photo, no simulated camera numbers, a way to the what-if', !j.sends && j.tabs.join() === 'photo' && j.what, JSON.stringify(j));
  // links
  await page.evaluate(() => { __touch.open({ kind: 'air' }); __touch.setTime(300); }); await page.waitForTimeout(200);
  const link = await page.evaluate(() => __touch.link());
  check('a link from the real day names the world and the wall-clock minute', /&w=today&at=2026-11-30T20:00/.test(link), link.split('#')[1]);
  await ctx.close();
  const b = await open('#' + link.split('#')[1]);
  const s2 = await b.page.evaluate(() => ({ what: __touch.what, m: __S.m, k: __S.sel && __S.sel.kind, toast: !document.getElementById('toast').hidden }));
  check('the link opens the same world, minute and card', s2.what === 'today' && s2.m === 300 && s2.k === 'air' && !s2.toast, JSON.stringify(s2));
  await b.ctx.close();
  const c = await open('#' + link.split('#')[1], { now: NOW + 4 * 864e5 });
  check('the same link four days on: the page shows now and says which moment the link was for', await c.page.evaluate(() => __S.m) === -180 && /made for 2026-11-30 20:00/.test(await c.page.evaluate(() => new Promise(r => setTimeout(() => r(document.getElementById('toast').textContent), 1800)))));
  await c.ctx.close();
}

// ---------- alerts come from readings and forecasts ----------
{
  const hot = structuredClone(AQ); const i0 = hot.hourly.time.indexOf('2026-11-30T19:00'); for (let i = i0; i < i0 + 6; i++) hot.hourly.us_aqi[i] = 132;
  const a = await open(undefined, { live: reply({ air: hot }) });
  const al = (await front(a.page)).alerts;
  check('an air forecast over 100 in the next day raises one alert, worded as a forecast with its hour', al.length === 1 && /Air forecast/.test(al[0]) && /19:00/.test(al[0]) && /Forecast/.test(al[0]), al.join(' | '));
  await a.ctx.close();
  const b = await open(undefined, { live: reply({ sensors: [62, 71, 58] }) });
  const bl = (await front(b.page)).alerts;
  check('sensors reading unhealthy now raise an alert worded as measured', bl.length >= 1 && /Measured/.test(bl[0]) && /3 sensors/.test(bl[0]), bl.join(' | '));
  await b.ctx.close();
  const wet = structuredClone(WX); const j0 = wet.hourly.time.indexOf('2026-11-30T17:00'); wet.hourly.precipitation[j0] = 6.4; wet.hourly.precipitation_probability[j0] = 80;
  const c = await open(undefined, { live: reply({ weather: wet }) });
  const cl = (await front(c.page)).alerts;
  check('rain of 6.4 mm at 80% at 17:00 raises a rain alert with hour, amount and chance', cl.some(x => /Rain likely/.test(x) && /17:00/.test(x) && /6\.4 mm/.test(x) && /80%/.test(x)), cl.join(' | '));
  await c.ctx.close();
}

// ---------- when the live route is not there, and when the saved copy is old ----------
{
  const a = await open(undefined, { live: null });
  await a.page.evaluate(() => __touch.open({ kind: 'air' })); await a.page.waitForTimeout(300);
  const saved = await a.page.evaluate(() => ({ t: document.getElementById('card-body').textContent, tag: document.querySelector('#ta-sub .ev').textContent, v: document.querySelector('#ta-v').textContent, n: __touch.today().sensors().n }));
  check('live route down: the copy saved with the page is used and named as saved', /Saved copy of/.test(saved.t) && saved.v !== '·', `${saved.v} · ${saved.tag}`);
  await a.ctx.close();
  const b = await open(undefined, { live: null, now: NOW + 6 * 864e5 });
  const f = await front(b.page);
  await b.page.evaluate(() => __touch.open({ kind: 'air' })); await b.page.waitForTimeout(300);
  check('six days on with no live route: no air or rain number, no alert, tag No recent data', f.chips.air === '·' && f.chips.water === '·' && f.alerts.length === 0 && await txt(b.page, '#ta-sub .ev') === 'No recent data', JSON.stringify(f.chips));
  await b.ctx.close();
  const c = await open(undefined, { live: reply({ air: null, sensors: [] }) });
  const g = await front(c.page);
  check('the air model and the sensors both missing from the live reply: air shows no number, rain still does', g.chips.air === '·' && g.chips.rain !== '·', JSON.stringify(g.chips));
  await c.ctx.close();
}

// ---------- the door to the simulated storm, and back ----------
{
  const { ctx, page } = await open();
  check('the Simulate tab offers the what-if', await txt(page, '#modes [data-mode="sim"]') === 'Simulate');
  // 1 Dec: What if is a card on the same page; the simulated storm is one press further, from its list
  await page.locator('#modes [data-mode="sim"]').tap(); await page.waitForTimeout(400);
  check('What if opens as a card on the real day, with its list', await page.evaluate(() => __S.sel && __S.sel.kind === 'whatif' && __touch.what === 'today' && document.querySelectorAll('.wi-row').length >= 4));
  await Promise.all([page.waitForNavigation(), page.evaluate(() => __touch.pick('air'))]);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  // the stretch starts half an hour before the warning and plays: the warning shows within a few seconds
  await page.waitForFunction(() => __touch.alertText().some(a => /Bad air/.test(a)), null, { timeout: 15000 }).catch(() => {});
  const s = await front(page);
  check('“Bad air builds”: the simulated Friday opens, labelled, with its warnings', s.what === 'storm' && /Simulated/.test(s.mode) && /Simulated storm/.test(await txt(page, '.brand')) && /27 Nov/.test(s.day) && s.alerts.some(a => /Bad air/.test(a)), `${s.day} · ${s.mode} · ${s.alerts[0] || ''}`);
  await backLive(page);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await page.waitForTimeout(600);
  check('and back to today', (await front(page)).what === 'today');
  const small = await page.evaluate(() => [...document.querySelectorAll('button, input:not(.sr-range)')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 40 && !b.closest('.menu')).map(b => b.textContent.trim().slice(0, 20) || b.id));
  check('controls at least 40 px tall', small.length === 0, small.join(', '));
  await ctx.close();
}

// ---------- traffic: asked of Mapbox once when the page is first seen, and again by a tap; drawn from the answer ----------
{
  // a stand-in for Mapbox: straight lines between the points asked for, 5 stretches each, every third stretch slow
  const asked = [];
  const standIn = mode => r => {
    const u = new URL(r.request().url()); if (!u.pathname.includes('/directions/v5/mapbox/driving-traffic/')) return r.abort();
    const pts = decodeURIComponent(u.pathname.split('/driving-traffic/')[1]).split(';').map(p => p.split(',').map(Number));
    asked.push({ n: pts.length, ann: u.searchParams.get('annotations'), overview: u.searchParams.get('overview') });
    if (mode === 'limit') return r.fulfill({ status: 429, body: '{}' });
    if (mode === 'second-fails' && asked.length >= 2) return r.fulfill({ status: 500, body: '{}' });
    if (mode === 'junk') return r.fulfill({ status: 200, contentType: 'application/json', body: '{"code":"Ok","routes":[{"geometry":{"coordinates":[[104.9,11.5],[104.91,11.5]]},"legs":[{"distance":10,"duration":5,"annotation":{"distance":[]}}]}]}' });
    const coords = [], legs = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], dist = [], dur = [], speed = [], cong = [];
      for (let k = 0; k < 5; k++) { if (i === 0 && k === 0) coords.push(a); coords.push([a[0] + (b[0] - a[0]) * (k + 1) / 5, a[1] + (b[1] - a[1]) * (k + 1) / 5]); const slow = k % 3 === 0, v = slow ? 2 : 10; dist.push(200); speed.push(v); dur.push(200 / v); cong.push(slow ? 'heavy' : 'low'); }
      legs.push({ distance: 1000, duration: dur.reduce((x, y) => x + y, 0), duration_typical: 100, annotation: { distance: dist, duration: dur, speed, congestion: cong } });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'Ok', routes: [{ geometry: { coordinates: coords }, legs }] }) });
  };
  const start = async (mode, q, init) => { asked.length = 0; return open(q, { mapbox: standIn(mode), init }); };
  {
    const { ctx, page } = await start('ok');
    await page.waitForFunction(() => __touch.flowSum() && !__touch.flow().busy, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(300);
    check('traffic is asked for when the page opens, with no tap: two runs of corners each way, at most 25 points, with speeds and congestion', asked.length === 4 && asked.every(a => a.n <= 25 && /speed/.test(a.ann) && /congestion/.test(a.ann) && a.overview === 'full') && asked.map(a => a.n).join() === '25,4,25,4', asked.map(a => a.n).join());
    // every stand-in leg: 1 km in 2×100 s + 3×20 s = 260 s → 13.8 km/h, usual 100 s → 160% slower
    const f0 = await front(page);
    check('the reading on the first screen is the mean speed of the answer (13.8 → 14 km/h)', f0.chips.traffic === '14 km/h', f0.chips.traffic);
    check('dots and lines are on the map, and the modelled cars are not', await page.evaluate(() => __touch.flow().shown && __S.layers.traffic === false && __touch.flow().routes.length === 4));
    await page.screenshot({ path: `${out}/front-traffic.png` });
    await page.locator('.cchip[data-k="traffic"]').tap(); await page.waitForTimeout(700);
    const card = await txt(page, '#flow-o');
    check('opening the card soon after does not ask again', asked.length === 4, asked.length);
    check('the card: speed, against usual, share by congestion, slowest stretches, Mapbox credit, the time lapse stated', /14\s*km\/h/.test(card) && /160% slower than usual/.test(card) && /Heavy 40%/.test(card) && /Light 60%/.test(card) && /J-\d\d → J-\d\d/.test(card) && /12 times faster than life/.test(card) && await page.evaluate(() => !!document.querySelector('#flow-o .mb-logo') && /Mapbox/.test(document.querySelector('#flow-o .credit').textContent)), card.slice(0, 80));
    check('the card is tagged Measured and the tag says where the speeds come from, and when they were asked for', await txt(page, '#card-body .sub .ev') === 'Measured' && /Mapbox/.test(JSON.stringify(await page.evaluate(() => __touch.evidence('flow')))) && /when this page opened/.test(JSON.stringify(await page.evaluate(() => __touch.evidence('flow')))));
    await page.screenshot({ path: `${out}/traffic.png` });
    await page.locator('#flow-b').tap(); await page.waitForFunction(() => !__touch.flow().busy, null, { timeout: 20000 }); await page.waitForTimeout(200);
    check('“Check again” asks again', asked.length === 8, asked.length);
    await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 14 * 60000; __touch.flowTick(); __touch.setTime(__S.m + 5); }); await page.waitForTimeout(700);
    check('fourteen minutes after the last ask nothing more has been asked', asked.length === 8 && (await front(page)).chips.traffic === '14 km/h', asked.length);
    const mid = await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 90000; __touch.flowTick(); return { busy: __touch.flow().busy, shown: __touch.flow().shown, chip: document.querySelector('.cchip[data-k="traffic"] b').textContent }; });
    await page.waitForFunction(() => !__touch.flow().busy, null, { timeout: 20000 }); await page.waitForTimeout(300);
    check('a quarter of an hour after the last ask, a page that is open and seen asks again by itself', asked.length === 12 && (await front(page)).chips.traffic === '14 km/h' && await page.evaluate(() => __touch.flow().shown && __touch.flow().routes.length === 4), asked.length);
    check('while the new answer is on its way the roads and the number already there stay', mid.busy && mid.shown && mid.chip === '14 km/h', JSON.stringify(mid));
    await ctx.close();
  }
  for (const [mode, words] of [['limit', /limit|later|many/i], ['junk', /could not|no answer|not/i]]) {
    const n0 = errs.length, { ctx, page } = await start(mode), f0 = await front(page);
    check(`at load Mapbox ${mode === 'limit' ? 'refuses (429)' : 'answers with something that is not a route'}: the first screen shows no number, no dots and no error; the chip asks for a tap`, asked.length >= 1 && f0.chips.traffic === 'Tap' && f0.alerts.length === 0 && !(await page.evaluate(() => __touch.flow().shown)) && errs.length === n0, f0.chips.traffic);
    if (mode === 'limit') {
      const n1 = asked.length; await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 10 * 60000; __touch.flowTick(); }); await page.waitForTimeout(500);
      const n2 = asked.length; await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 6 * 60000; __touch.flowTick(); }); await page.waitForFunction(() => !__touch.flow().busy, null, { timeout: 20000 }); await page.waitForTimeout(300);
      check('a refused ask is tried again a quarter of an hour later, not sooner, and still shows no number', n2 === n1 && asked.length === n1 + 1 && (await front(page)).chips.traffic === 'Tap', `${n1} ${n2} ${asked.length}`);
    }
    await page.locator('.cchip[data-k="traffic"]').tap(); await page.waitForFunction(() => !__touch.flow().busy && document.querySelector('#flow-o').textContent.length > 5, null, { timeout: 20000 }).catch(() => {});
    const t = await txt(page, '#flow-o'), f = await front(page);
    check(`then a tap, and Mapbox ${mode === 'limit' ? 'refuses' : 'answers the same'} again: no number, a plain line, no dots, no error`, f.chips.traffic === 'Tap' && !/km\/h/.test(t) && t.length > 5 && !(await page.evaluate(() => __touch.flow().shown)) && errs.length === n0, t.slice(0, 70));
    await ctx.close();
  }
  {
    const { ctx, page } = await start('second-fails');
    check('the first answer arrives and the second fails: nothing is shown from part of the roads', (await front(page)).chips.traffic === 'Tap' && asked.length === 2 && !(await page.evaluate(() => __touch.flow().shown)), asked.length);
    await ctx.close();
  }
  {
    // a tab nobody is looking at
    const { ctx, page } = await start('ok', undefined, () => { let v = 'hidden'; Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); window.__vis = s => { v = s; document.dispatchEvent(new Event('visibilitychange')); }; window.__see = () => window.__vis('visible'); });
    await page.waitForTimeout(1500);
    const n = asked.length; await page.evaluate(() => window.__see());
    await page.waitForFunction(() => __touch.flowSum() && !__touch.flow().busy, null, { timeout: 20000 }).catch(() => {});
    check('a page opened in a hidden tab asks nothing until it is seen', n === 0 && asked.length === 4, `${n} then ${asked.length}`);
    // hidden again for 17 minutes: nothing is asked, the old reading comes off; seen again, it asks at once
    await page.evaluate(() => { window.__vis('hidden'); const real = Date.now; Date.now = () => real() + 17 * 60000; __touch.flowTick(); __touch.setTime(__S.m + 5); }); await page.waitForTimeout(700);
    const hid = { n: asked.length, chip: (await front(page)).chips.traffic, shown: await page.evaluate(() => __touch.flow().shown) };
    await page.evaluate(() => window.__vis('visible')); await page.waitForFunction(() => __touch.flowSum() && !__touch.flow().busy, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(300);
    check('hidden for 17 minutes: nothing asked and the old reading taken off; seen again: asked at once', hid.n === 4 && hid.chip === 'Tap' && !hid.shown && asked.length === 8 && (await front(page)).chips.traffic === '14 km/h', JSON.stringify(hid) + ' then ' + asked.length);
    await ctx.close();
  }
  {
    const { ctx, page } = await start('ok', '?lang=en&nocoach&what=today&shot');
    await page.waitForTimeout(1800);
    check('the share-card picture asks nothing of Mapbox', asked.length === 0, asked.length);
    await ctx.close();
  }
  {
    const { ctx, page } = await start('ok', '?lang=en&nocoach&what=storm');
    await page.waitForTimeout(1500);
    check('the simulated storm asks nothing of Mapbox on load', asked.length === 0, asked.length);
    await ctx.close();
  }
}

// ---------- the tour of the real day; Khmer and Thai; a wide screen ----------
{
  const { ctx, page } = await open('?lang=en&what=today&noopen&tour=1');
  const n = await page.evaluate(() => __touch.story()), caps = [];
  for (let i = 0; i < n; i++) { await page.evaluate(i => __touch.go(i), i); await page.waitForTimeout(200); caps.push(await txt(page, '#coach-t')); }
  check('the tour of the real day speaks of readings and forecasts, and ends at the what-if', caps.length >= 8 && /measured or forecast/.test(caps[0]) && caps.some(c => /Chaktomuk/.test(c)) && caps.some(c => /AQI/.test(c)) && caps.some(c => /^What if\?/.test(c)) && !caps.some(c => /Warned|simulated camera/i.test(c)), `${caps.length} steps`);
  writeFileSync(`${out}/tour.txt`, caps.map((c, i) => `${i + 1}. ${c}`).join('\n'));
  await ctx.close();
}
for (const l of ['km', 'th']) {
  const { ctx, page } = await open(`?lang=${l}&nocoach&what=today`);
  let t = ''; for (const k of ['air', 'rain']) { await page.evaluate(k => __touch.open({ kind: k }), k); await page.waitForTimeout(250); t += await txt(page, '#card-body'); }
  check(`${l}: the air and rain cards have no empty or unfilled words`, !/\{\w+\}|undefined|NaN/.test(t) && t.length > 200, t.slice(0, 30));
  await page.screenshot({ path: `${out}/rain-${l}.png` });
  await ctx.close();
}
{
  const { ctx, page } = await open('?lang=en&nocoach&what=today', { vp: { width: 1366, height: 768 }, touch: false });
  await page.evaluate(() => __touch.open({ kind: 'air' })); await page.waitForTimeout(300);
  check('wide screen: the air chart fits the panel', await page.evaluate(() => { const c = document.querySelector('#ta-chart').getBoundingClientRect(), k = document.getElementById('card').getBoundingClientRect(); return c.width > 200 && c.right <= k.right + 1; }));
  await page.screenshot({ path: `${out}/wide.png` });
  await ctx.close();
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
const fails = R.filter(r => !r.ok).length;
writeFileSync(`${out}/../today.json`, JSON.stringify({ at: new Date().toISOString(), checks: R }, null, 1));
console.log(`${R.length - fails}/${R.length} checks`);
await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
