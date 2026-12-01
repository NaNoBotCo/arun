// A built city page, opened as a phone and as a laptop in both worlds: node test/touch-city.mjs --city <id> [--json out.json]
// (--all: every city that has dist/arun-<id>.html). Needs node tools/build-touch.mjs --city <id> first. Chrome for Testing on a Mac, GPU on; not a phone.
// Checks, per screen size (390 x 844, 1366 x 768) and world (?what=today, ?what=storm): no console errors, the city's own name in the
// header, buildings drawn, the river card with this city's gauge and its own readings or a plain line that there is none, the time zone,
// a share link that opens the same view, and no request to anything outside the page. Probes (phone, storm) feed the receipt's
// capabilities: the rise, shade, reach, the evidence trail and the three languages.
// The page server sets nothing: the world comes from the query, as on the published page.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paths } from '../tools/city-lib.mjs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ids = process.argv.includes('--all') ? readdirSync(join(ROOT, 'cities'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(ROOT, `dist/arun-${d.name}.html`))).map(d => d.name) : [arg('--city')];
if (!ids[0]) { console.error('needs --city <id> or --all'); process.exit(2); }
const EXE = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const MIME = { '.jpg': 'image/jpeg', '.json': 'application/json', '.webp': 'image/webp' };
const results = [], probes = {};
let CUR = '';
const check = (name, ok, detail = '') => { results.push({ city: CUR, name, ok: !!ok, detail: String(detail) }); console.log(ok ? 'ok  ' : 'FAIL', CUR, name, detail); };

const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function one(id) {
  CUR = id;
  const P = paths(id), pack = P.pack, file = join(ROOT, `dist/arun-${id}.html`);
  if (!existsSync(file)) { check('built page exists', false, file); return; }
  const html = readFileSync(file, 'utf8'), isPP = id === 'phnom-penh';
  const dirs = { pano: join(P.data, 'panos'), things: join(P.data, 'things') };
  const srv = createServer((q, r) => {
    const m = q.url.split('?')[0].match(/^\/(pano|things)\/([\w.-]+)$/);
    if (m) { const f = join(dirs[m[1]], m[2]); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); return r.end(readFileSync(f)); }
    r.writeHead(200, { 'content-type': 'text/html' }); r.end(html);
  }).listen(0);
  const base = `http://localhost:${srv.address().port}/`;
  const gaugeData = pack.gauge && existsSync(join(P.data, 'river.json')) ? JSON.parse(readFileSync(join(P.data, 'river.json'), 'utf8')) : null;
  const latest = gaugeData ? gaugeData.latest : null;
  const latestLevel = gaugeData ? gaugeData.bulletins[latest].stations.find(s => s.code === pack.gauge.station_code).level : null;
  const nBuild = existsSync(join(P.data, 'buildings.json')) ? JSON.parse(readFileSync(join(P.data, 'buildings.json'), 'utf8')).count : 0;
  // what the page may ask for beyond itself: Phnom Penh's page asks its worker and Mapbox (both refused here); a city page asks nothing
  const ALLOW = isPP ? /^https:\/\/(arun-live\.nanobotco\.workers\.dev|api\.mapbox\.com)\// : null;

  async function open(vp, q, { hash = '' } = {}) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: vp.width < 700 });
    const page = await ctx.newPage(), errs = [], outside = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !(ALLOW && /Failed to load resource/.test(m.text()))) errs.push(m.text()); });   // Phnom Penh: the refused worker and Mapbox requests log this
    if (ALLOW) await ctx.route(ALLOW, r => r.abort());
    page.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:') && !(ALLOW && ALLOW.test(u))) outside.push(u.slice(0, 80)); });
    await page.goto(base + q + hash);
    await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 30000 });
    await page.waitForTimeout(700);
    return { ctx, page, errs, outside };
  }

  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) for (const what of ['today', 'storm']) {
    const tag = `${vp.width}x${vp.height} ${what}`;
    const { ctx, page, errs, outside } = await open(vp, `?what=${what}&lang=en&nocoach&noopen`);
    const s = await page.evaluate(() => ({ err: window.__error || null, brand: document.querySelector('.brand span').textContent, title: document.title, bc: window.__world && window.__world.buildingCount, rv: !!window.__touch.river(), tag: JSON.parse((document.getElementById('arun-city') || { textContent: 'null' }).textContent), what: window.__touch.what }));
    check(`${tag}: starts without a page error`, !s.err, s.err || 'ready');
    check(`${tag}: the world is ${what}`, s.what === what, s.what);
    // on the real day the header reads the city's name; in the simulated storm it reads "Simulated storm" (as on the Phnom Penh page), so there the title carries the name
    check(`${tag}: the city's own name in the header` + (what === 'storm' ? ' (storm: the title)' : ''), (what === 'today' ? s.brand === pack.names.en : s.brand.length > 0) && s.title.includes(pack.names.en), `${s.brand} · ${s.title}`);
    check(`${tag}: buildings drawn`, nBuild ? s.bc >= nBuild * 0.95 : s.bc > 0, `${s.bc} in the world, ${nBuild} in the file`);
    // the river: this city's gauge with its own reading, or a plain line that there is none
    if (pack.gauge) {
      await page.evaluate(() => window.__touch.open({ kind: 'river' })); await page.waitForTimeout(500);
      // 1 Dec: the river is one part of the Water card (#sec-river)
      const c = await page.evaluate(() => ({ title: (document.querySelector('#sec-river h2') || {}).textContent, v: (document.querySelector('#rv-v') || {}).textContent, tagText: (document.querySelector('#sec-river .sub .ev') || {}).textContent }));
      const mk = await page.evaluate(g => { const o = JSON.parse(document.getElementById('arun-city').textContent).gauge.marker, kx = 111320 * Math.cos(g.lat * Math.PI / 180); return window.__touch.isRiver((o.lon - g.lon) * kx, (o.lat - g.lat) * 110574); }, pack.origin);
      check(`${tag}: the gauge marker sits on river water`, mk, mk ? 'on the river' : `${JSON.stringify(pack.gauge.marker)} is not on connected river water`);
      check(`${tag}: river card shows ${pack.gauge.name.en} with its own latest reading`, s.rv && c.title && c.title.includes(pack.gauge.name.en) && Math.abs(parseFloat(c.v) - latestLevel) < 0.006, `${c.title} · ${c.v} m · data ${latestLevel} on ${latest} · ${c.tagText}`);
      await page.evaluate(() => window.__touch.close());
    } else {
      await page.evaluate(k => window.__touch.open({ kind: k }), what === 'today' ? 'river' : 'water'); await page.waitForTimeout(500);   // today: the river card; storm: the water card, whose river row reads the gauge
      const c = await page.evaluate(() => ({ none: (document.querySelector('#rv-none') || {}).textContent || '', row: (document.querySelector('#river-v') || {}).textContent || '' }));
      check(`${tag}: the river says plainly that this city has no gauge`, !s.rv && (what === 'today' ? /no river gauge/i.test(c.none) : /no gauge/i.test(c.row)), (c.none || c.row).slice(0, 90));
      await page.evaluate(() => window.__touch.close());
    }
    // the clock: the page reads the pack's zone; on the real day the bar's midnight is the city's midnight
    const clk = await page.evaluate(() => { const t = window.__touch.today && window.__touch.today(); return { tz: (JSON.parse((document.getElementById('arun-city') || { textContent: 'null' }).textContent) || {}).tz, epoch: t ? t.epoch : null, now: Date.now() }; });
    if (what === 'today') { const off = pack.timezone.utc_offset_minutes * 60000, want = Math.floor((clk.now + off) / 864e5) * 864e5 - off + 15 * 3600e3; check(`${tag}: time zone ${pack.timezone.name}: the bar's day starts at the city's midnight`, clk.tz === pack.timezone.name && clk.epoch !== null && Math.abs(clk.epoch - want) < 864e5 * 1.01 && (clk.epoch - want) % 864e5 === 0, `bar ${new Date(clk.epoch).toISOString()} · tag ${clk.tz}`); }
    else check(`${tag}: time zone ${pack.timezone.name}: the page carries it`, clk.tz === pack.timezone.name, clk.tz);
    // a share link opens the same view
    const link = await page.evaluate(() => window.__touch.link());
    const a = await page.evaluate(() => ({ m: Math.round(window.__S.m), what: window.__touch.what, lang: document.documentElement.lang }));
    const b = await open(vp, '', { hash: '#' + link.split('#')[1] });
    const a2 = await b.page.evaluate(() => ({ m: Math.round(window.__S.m), what: window.__touch.what, lang: document.documentElement.lang }));
    check(`${tag}: a share link opens the same minute, world and language`, Math.abs(a2.m - a.m) <= 1 && a2.what === a.what && a2.lang === a.lang, `${link.split('#')[1].slice(0, 70)} -> m ${a2.m} ${a2.what} ${a2.lang}`);
    await b.ctx.close();
    check(`${tag}: no console errors`, !errs.length, errs.slice(0, 2).join(' | ').slice(0, 160) || 'none');
    check(`${tag}: nothing fetched from outside the page`, !outside.length, outside.slice(0, 3).join(' ') || 'none');
    // probes for the receipt: the phone in the simulated storm
    if (vp.width === 390 && what === 'storm') {
      try {
        await page.evaluate(() => window.__touch.open({ kind: 'water' })); await page.waitForTimeout(400);
        // a city with a river gauge raises the river; one without says there is no such what-if, and offers no slider
        if (await page.$('#rise')) {
          await page.evaluate(() => { const r = document.querySelector('#rise'); r.value = 9; r.dispatchEvent(new Event('input')); }); await page.waitForTimeout(900);
          const rs = await page.locator('#rise-s').innerText(); const km = /(\d+)\s*km/.exec(rs);
          probes.rise = { ok: !!km && +km[1] > 0, detail: rs.split('\n')[0] };
        } else { const t = await page.locator('#rise-none').innerText().catch(() => ''); probes.rise = { ok: /no river gauge/.test(t), detail: 'not offered: ' + t.slice(0, 60) }; }
        await page.evaluate(() => window.__touch.close());
      } catch (e) { probes.rise = { ok: false, detail: String(e.message).slice(0, 100) }; }
      try {
        await page.evaluate(() => window.__touch.open({ kind: 'place', x: 0, y: 0 })); await page.waitForTimeout(600);
        const sh = await page.evaluate(() => ({ now: (document.querySelector('#sh-now') || {}).textContent, by: (document.querySelector('#sh-by') || {}).textContent, day: (document.querySelector('#sh-day') || {}).textContent }));
        probes.shade = { ok: !!(sh.now && sh.now.length > 2), detail: `${sh.now}${sh.by ? ' · ' + sh.by : ''}${sh.day ? ' · ' + sh.day.slice(0, 60) : ''}` }; await page.evaluate(() => window.__touch.close());
      } catch (e) { probes.shade = { ok: false, detail: String(e.message).slice(0, 100) }; }
      try {
        await page.evaluate(() => window.__touch.hold(0, 0, 600)); await page.waitForTimeout(2500);
        const h = await page.evaluate(() => window.__S.hold ? { live: window.__S.hold.live, sec: window.__S.hold.sec, n: window.__S.hold.n } : null);
        probes.reach = { ok: !!(h && h.n > 0), detail: h ? `${h.n} buildings within ${Math.round(h.sec / 60)} min of the centre` : 'no hold answer' }; await page.evaluate(() => { window.__touch.holdEnd(); window.__touch.close(); });
      } catch (e) { probes.reach = { ok: false, detail: String(e.message).slice(0, 100) }; }
      try {
        await page.evaluate(() => window.__touch.open({ kind: 'air' })); await page.waitForTimeout(500);
        await page.locator('#card-body .sub .ev').first().tap(); await page.waitForTimeout(300);
        const ev = await page.evaluate(() => { const bx = document.querySelector('.ev-box'); return bx ? { rows: bx.querySelectorAll('div, p, li, tr').length, text: bx.textContent.slice(0, 80) } : null; });
        probes.evidence = { ok: !!(ev && ev.text.length > 10), detail: ev ? ev.text.replace(/\s+/g, ' ').slice(0, 70) : 'no evidence box' };
      } catch (e) { probes.evidence = { ok: false, detail: String(e.message).slice(0, 100) }; }
      check('probes: rise, shade, reach, evidence', ['rise', 'shade', 'reach', 'evidence'].every(k => probes[k] && probes[k].ok), ['rise', 'shade', 'reach', 'evidence'].map(k => `${k}: ${probes[k] && probes[k].ok ? 'ok' : 'no'}`).join(' · '));
    }
    await ctx.close();
  }
  // the three languages: the city's own name in each
  const lang = {};
  for (const l of ['km', 'th']) { const o = await open({ width: 390, height: 844 }, `?what=today&lang=${l}&nocoach&noopen`); lang[l] = await o.page.evaluate(() => document.querySelector('.brand span').textContent); await o.ctx.close(); }
  probes.languages = { ok: lang.km === pack.names.km && lang.th === pack.names.th, detail: `${lang.km} · ${lang.th}` };
  check('languages: Khmer and Thai headers carry the city\'s own name', probes.languages.ok, probes.languages.detail);
  probes.share = { ok: results.filter(r => r.city === id && /share link/.test(r.name)).every(r => r.ok), detail: 'checked at both sizes in both worlds' };
  probes.evidence = probes.evidence || { ok: false, detail: 'not run' };
  srv.close();
}

for (const id of ids) await one(id);
await browser.close();
const passed = results.filter(r => r.ok).length;
console.log(`\n${passed} of ${results.length} checks`);
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ cities: ids, passed, total: results.length, probes, results }, null, 1));
process.exit(passed === results.length ? 0 : 1);
