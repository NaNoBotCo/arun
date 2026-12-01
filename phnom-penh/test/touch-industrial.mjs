// Browser checks for the industrial pass: the way out to the other ARUN pages and back, the stored language, the link
// to a source's own page, the raised river in a link, the share box, and the region view.
// Chrome for Testing on a Mac, GPU on; not an Android phone.
//   node tools/build-touch.mjs && node test/touch-industrial.mjs   → test/results/touch/industrial.json
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { compare, compareStopped, at, clearedAt } from '../src/kernels/region.js';
mkdirSync('test/results/touch/industrial', { recursive: true });
const HTML = readFileSync('dist/arun-touch.html', 'utf8');
const stub = name => `<!doctype html><meta charset="utf-8"><title>${name}</title><h1 id="stub">${name}</h1><script>window.__back = sessionStorage.getItem('arun.return'); window.__lang = localStorage.getItem('arun.lang');</script>`;
const srv = createServer((q, r) => {
  const path = q.url.split('?')[0];
  r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  r.end(/^\/(observatory|laboratory|infrastructure|evidence)\/$/.test(path) ? stub(path) : HTML);
}).listen(0);
const origin = `http://localhost:${srv.address().port}`, base = origin + '/city/';
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [], errs = [], outside = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail) }); console.log(ok ? 'ok  ' : 'FAIL', name, detail); };
const LIVE = /^https:\/\/(arun-live\.nanobotco\.workers\.dev|api\.mapbox\.com)\//;
async function open(vp, q = '', extra = {}, url = base) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: vp.width < 900, isMobile: vp.width < 700, ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await ctx.route(LIVE, r => r.abort());      // the live routes are refused here, so the page stays on its saved copy
  page.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:') && !LIVE.test(u)) outside.push(u); });
  await page.goto(url + q); await ready(page);
  return { ctx, page, cdp: await ctx.newCDPSession(page) };
}
const ready = async page => { await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await page.waitForFunction(() => window.__error || !window.__S.opening, null, { timeout: 20000 }); await page.waitForTimeout(500); };
const Q = '?nocoach&noflow&lang=en';
const cam = page => page.evaluate(() => { const c = __world.ctrl; return { x: Math.round(c.target.x), y: Math.round(-c.target.z), dist: Math.round(c.dist), az: +c.az.toFixed(3), el: +c.el.toFixed(3) }; });
const near = (a, b, tol) => Math.abs(a - b) <= tol;

{ // ---------- 1. a way out, and back to the same view ----------
  const { ctx, page } = await open({ width: 390, height: 844 }, Q);
  await page.click('#brand'); await page.waitForTimeout(150);
  const links = await page.$$eval('.menu a', as => as.map(a => ({ href: a.getAttribute('href'), text: a.textContent, target: a.target, h: a.getBoundingClientRect().height })));
  check('the ARUN mark opens one menu with the four other pages', links.length === 4 && links.map(l => l.href).join() === '../observatory/,../laboratory/,../infrastructure/,../evidence/', links.map(l => l.text).join(' · '));
  check('each menu line is a link at least 44 px tall, opening in the same tab on the site', links.every(l => l.h >= 44 && !l.target));
  await page.click('#brand'); await page.waitForTimeout(100);
  check('a second press closes the menu', (await page.$$('.menu')).length === 0);
  // go somewhere particular: the river card, a moved camera
  await page.evaluate(() => { __world.flyTo({ x: 900, y: -400, dist: 4300, az: 0.6, el: 0.8 }, 0); __touch.open({ kind: 'river' }); });
  await page.waitForTimeout(400);
  const before = { cam: await cam(page), sel: await page.evaluate(() => __S.sel.kind), m: await page.evaluate(() => Math.round(__S.m)) };
  await page.click('#brand'); await page.waitForTimeout(150);
  await Promise.all([page.waitForURL(/\/observatory\/$/), page.click('.menu a[href="../observatory/"]')]);
  const back = await page.evaluate(() => window.__back);
  check('leaving stores the view for the other pages, in the form they accept', /^#v=1&[\w=&.,%-]{1,300}$/.test(back || ''), back);
  await page.goBack(); await ready(page);
  const after = { cam: await cam(page), sel: await page.evaluate(() => __S.sel && __S.sel.kind), m: await page.evaluate(() => Math.round(__S.m)) };
  check('Back reopens the same card', after.sel === before.sel, `${before.sel} → ${after.sel}`);
  check('Back reopens the same minute', near(after.m, before.m, 1), `${before.m} → ${after.m}`);
  check('Back reopens the same camera', near(after.cam.x, before.cam.x, 2) && near(after.cam.y, before.cam.y, 2) && near(after.cam.dist, before.cam.dist, 3) && near(after.cam.az, before.cam.az, 0.002) && near(after.cam.el, before.cam.el, 0.002), JSON.stringify(after.cam));
  // the stored value opens the same view when the other page sends the person back with it
  await page.goto(origin + '/observatory/'); await page.goto(base + Q + back); await ready(page);      // as the other page sends the person back: a fresh load
  const viaStore = { cam: await cam(page), sel: await page.evaluate(() => __S.sel && __S.sel.kind) };
  check('the stored view opens the same card and camera', viaStore.sel === before.sel && near(viaStore.cam.dist, before.cam.dist, 3) && near(viaStore.cam.x, before.cam.x, 2), JSON.stringify(viaStore));
  await ctx.close();
}
{ // a copy of the page that is not under /city/ links to the published pages
  const { ctx, page } = await open({ width: 390, height: 844 }, Q, {}, origin + '/elsewhere/page.html');
  await page.click('#brand'); await page.waitForTimeout(150);
  const links = await page.$$eval('.menu a', as => as.map(a => ({ href: a.href, target: a.target, rel: a.rel })));
  check('away from /city/ the menu opens the published pages in a new tab', links.length === 4 && links.every(l => /^https:\/\/nanobotco\.github\.io\/arun\/(observatory|laboratory|infrastructure|evidence)\/$/.test(l.href) && l.target === '_blank' && /noopener/.test(l.rel)), links[0] && links[0].href);
  await ctx.close();
}

{ // ---------- 2. language ----------
  const { ctx, page } = await open({ width: 390, height: 844 }, '?nocoach&noflow', { locale: 'en-US' });
  check('with nothing stored the browser\'s language is used', (await page.evaluate(() => document.documentElement.lang)) === 'en');
  await page.click('#lang'); await page.waitForTimeout(120); await page.click('.menu button:nth-child(2)'); await page.waitForTimeout(200);
  check('picking a language stores it for all ARUN pages', (await page.evaluate(() => localStorage.getItem('arun.lang'))) === 'km');
  await page.goto(base + '?nocoach&noflow'); await ready(page);
  check('the stored language is used on the next visit', (await page.evaluate(() => document.documentElement.lang)) === 'km', await page.locator('#brand').getAttribute('aria-label'));
  await page.goto(base + '?nocoach&noflow&lang=th'); await ready(page);
  check('?lang= comes before the stored language', (await page.evaluate(() => document.documentElement.lang)) === 'th');
  await page.goto(base + '?nocoach&noflow&lang=th#v=1&m=0&l=en&w=today'); await page.reload(); await ready(page);
  check('a link\'s own language comes first, and does not replace the stored one', (await page.evaluate(() => document.documentElement.lang)) === 'en' && (await page.evaluate(() => localStorage.getItem('arun.lang'))) === 'km');
  await ctx.close();
}

{ // ---------- 3. an evidence box leads to its source's page ----------
  const { ctx, page } = await open({ width: 390, height: 844 }, Q);
  await page.evaluate(() => __touch.open({ kind: 'river' })); await page.waitForTimeout(400);
  await page.click('#card-body button.ev[data-ev="rv-now"]'); await page.waitForTimeout(150);
  const a = await page.$eval('#card-body .ev-box .ev-about', e => ({ href: e.getAttribute('href'), text: e.textContent, h: e.getBoundingClientRect().height }));
  check('the river reading\'s box links to DHRW on the Evidence page', a.href === '../evidence/#src-dhrw' && /About this source/.test(a.text) && a.h >= 40, a.href);
  const ids = await page.evaluate(() => Object.fromEntries(['rv-fc', 'td-sensors', 'td-wx', 'flow', 'sat', 'whatif', 'calc-reach', 'shade', 'sim', 'whatif-dc'].map(id => { const e = __touch.evidence(id); return [id, e ? e.src || null : 'none']; })));
  check('each kind of source has its page: sensors, weather model, traffic, satellite water, heights, streets', ids['td-sensors'] === 'openaq' && ids['td-wx'] === 'openmeteo' && ids.flow === 'mapbox' && ids.sat === 'gsw' && ids.whatif === 'glo30' && ids['calc-reach'] === 'osm', JSON.stringify(ids));
  check('a simulated value has no source page to point at', ids.sim === null && ids['whatif-dc'] === null);
  await Promise.all([page.waitForURL(/\/evidence\/#src-dhrw$/), page.click('#card-body .ev-box .ev-about')]);
  check('following it stores the view first', /^#v=1&[\w=&.,%-]{1,300}$/.test(await page.evaluate(() => window.__back) || ''));
  await ctx.close();
}

{ // ---------- 4. the raised river in a link ----------
  const { ctx, page } = await open({ width: 390, height: 844 }, Q + '&what=storm');
  await page.evaluate(() => __touch.open({ kind: 'water' })); await page.waitForTimeout(300);
  await page.$eval('#rise', e => { e.value = 9; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(300);
  const link = await page.evaluate(() => __touch.link());
  check('a link made with the river raised carries rise=', /[&#]rise=9(&|$)/.test(link) && /k=water/.test(link), link.split('#')[1]);
  const under = await page.evaluate(() => __touch.underBlue());
  await page.goto(link.replace(/\?[^#]*/, Q + '&what=storm')); await page.reload(); await ready(page);
  const s = await page.evaluate(() => ({ rise: __S.rise, sel: __S.sel && __S.sel.kind, slider: document.querySelector('#rise') && document.querySelector('#rise').value, out: document.querySelector('#rise-o') && document.querySelector('#rise-o').textContent, tag: !!document.querySelector('#card-body button.ev-whatif'), under: __touch.underBlue() }));
  check('the link reopens the Water card with the river raised, labelled What if', s.rise === 9 && s.sel === 'water' && s.slider === '9' && /\+9 m/.test(s.out) && s.tag, JSON.stringify(s));
  check('the same people and places are counted as when the link was made', JSON.stringify(s.under) === JSON.stringify(under), JSON.stringify(s.under));
  const clamp = async h => { await page.goto(base + Q + '&what=storm' + h); await page.reload(); await ready(page); return page.evaluate(() => __S.rise); };
  check('a rise beyond the slider is brought to its top; a word in its place is ignored', (await clamp('#v=1&m=-440&k=water&rise=99')) === 14 && (await clamp('#v=1&m=-440&k=water&rise=abc')) === 0 && (await clamp('#v=1&m=-440&k=water&rise=3.3')) === 3.5);
  check('rise without the Water card raises nothing', (await clamp('#v=1&m=-440&k=air&rise=9')) === 0);
  await ctx.close();
}

{ // ---------- 5. the share box: the link as made, the same place now, a record ----------
  const { ctx, page } = await open({ width: 390, height: 844 }, Q);
  await page.evaluate(() => __touch.open({ kind: 'river' })); await page.waitForTimeout(300);
  await page.click('#card-share'); await page.waitForTimeout(300);
  const box = await page.evaluate(() => { const b = document.querySelector('.share-o'); return { made: b.querySelector('input').value, now: b.querySelector('.share-now').href, nowH: b.querySelector('.share-now').getBoundingClientRect().height, rec: JSON.parse(b.querySelector('.share-rec pre').textContent) }; });
  check('the link as made carries the moment and the river record', /at=\d{4}-\d\d-\d\dT\d\d:\d\d/.test(box.made) && /&s=[0-9a-f]{6,}/.test(box.made) && /&r=\d{4}-\d\d-\d\d/.test(box.made));
  check('"This place, now" is the same card and camera without the moment or the record', /k=river/.test(box.now) && /c=/.test(box.now) && !/[&#](at|s|r|d)=/.test(box.now) && box.nowH >= 40, box.now.split('#')[1]);
  // the record's river value is the one for the day under the time bar: a reading on the record's own day, the forecast on a later day (this check failed on any day after the record's)
  const riv = await page.evaluate(day => { const R = __touch.river(); return { level: R.levelOn(day).level, hash: R.hash }; }, box.rec.river.day);
  check('the record says what the page showed, each value with its label', box.rec.schema === 'arun.view.v1' && box.rec.river && box.rec.river.level_m === riv.level && box.rec.river.record_sha256 === riv.hash && /Measured|Forecast|No recent data/.test(box.rec.river.label) && box.rec.air && 'label' in box.rec.air && box.rec.link === box.made, JSON.stringify(box.rec.river));
  check('the record carries no local path and no name', !/\/Users\/|localhost:\d+\/Users/.test(JSON.stringify(box.rec)));
  await ctx.close();
}

{ // ---------- 6. the region ----------
  const { ctx, page, cdp } = await open({ width: 1366, height: 768 }, Q);
  const home = await cam(page);
  // the wheel: pulling out stops at the far limit; pulling on past it opens the region
  const box = await page.locator('#world').boundingBox(), mx = box.x + box.width * 0.6, my = box.y + box.height * 0.5;
  await page.mouse.move(mx, my);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(120); }
  await page.waitForTimeout(500);
  const mid = await page.evaluate(() => ({ dist: __world.ctrl.dist, active: __touch.region().active }));
  let opened = mid.active, n = 0;
  while (!opened && n++ < 30) { await page.mouse.wheel(0, 300); await page.waitForTimeout(140); opened = await page.evaluate(() => __touch.region().active); }
  const far = await page.evaluate(() => __world.ctrl.dist);
  check('pulling out with the wheel stops at the far limit of the map, then opens the region', opened && near(far, 30000, 400), `distance ${Math.round(far)} m after ${n} more turns`);
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => __touch.region().cities());
  check('seven cities, the city on this page among them and switched on', st.length === 7 && st[0].id === 'phnom-penh' && st[0].status === 'active' && st[0].on, st.map(c => c.id + ':' + c.status).join(' '));
  const vis = await page.evaluate(() => ({ world: getComputedStyle(document.querySelector('#world')).visibility, chips: getComputedStyle(document.querySelector('#chips')).visibility, top: getComputedStyle(document.querySelector('#top')).visibility, hist: !!(history.state && history.state.region) }));
  check('the map\'s furniture steps back; the ARUN mark stays', vis.world === 'hidden' && vis.chips === 'hidden' && vis.top === 'visible' && vis.hist);
  // the numbers on screen are the kernel's
  for (const k of [1, 3, 6]) {
    await page.evaluate(k => __touch.region().set({ n: k, t: 24, stopped: false }), k); await page.waitForTimeout(120);
    const scr = await page.$$eval('.rg-arm', as => as.map(a => ({ waiting: a.querySelector('[data-v="waiting"]').textContent.replace(/,/g, ''), done: a.querySelector('[data-v="done"]').textContent.replace(/,/g, ''), slotH: a.querySelector('[data-v="slotH"]').textContent.replace(/,/g, ''), lit: a.querySelectorAll('.rg-slots i.on').length, cells: a.querySelectorAll('.rg-slots i').length })));
    const ref = compare(k, 8).arms.map(a => at(a, 24));
    check(`${k} ${k === 1 ? 'city' : 'cities'}: waiting, done and slot-hours on screen equal the kernel's`, scr.every((s, i) => +s.waiting === ref[i].waiting && +s.done === ref[i].done && +s.slotH === Math.round(ref[i].slotH) && s.lit === ref[i].running), scr.map((s, i) => `${i ? 8 : 1} node${i ? 's' : ''}: ${s.waiting} waiting, ${s.done} done`).join(' | '));
    if (k === 1) check('one node is drawn as 4 slots and eight nodes as 32', scr[0].cells === 4 && scr[1].cells === 32);
  }
  // the stop
  await page.evaluate(() => __touch.region().set({ n: 3, t: 10.5, stopped: true })); await page.waitForTimeout(150);
  const stopRef = compareStopped(3, 8, { from: 9, to: 12 }), mid2 = stopRef.arms.map(a => at(a, 10.5, stopRef.stop)), cl = stopRef.arms.map(a => clearedAt(a, stopRef.stop));
  const sv = await page.evaluate(() => ({ dock: document.querySelector('#rg-svc-s').textContent, notes: [...document.querySelectorAll('.rg-arm [data-v="note"]')].map(e => e.textContent), paused: document.querySelectorAll('.rg-slots i.paused').length, pressed: document.querySelector('#rg-stop').getAttribute('aria-pressed'), now: __touch.region().state().now.map(a => [a.done, a.waiting]), cleared: __touch.region().state().cleared }));
  check('with the service stopped: nothing finishes, the work in hand waits, and each side says when its last result came', sv.pressed === 'true' && /Stopped 09:00–12:00/.test(sv.dock) && sv.notes.every(t => /last result \d\d:\d\d/.test(t)) && sv.paused === mid2[0].running + mid2[1].running && JSON.stringify(sv.now) === JSON.stringify(mid2.map(a => [a.done, a.waiting])), sv.notes.join(' | '));
  await page.evaluate(() => __touch.region().set({ t: 24 })); await page.waitForTimeout(150);
  const endNotes = await page.$$eval('.rg-arm [data-v="note"]', es => es.map(e => e.textContent));
  check('after the stop: eight nodes catch up at the kernel\'s hour; one node does not by midnight', JSON.stringify(sv.cleared) === JSON.stringify(cl) && cl[0] === null && cl[1] !== null && /Not caught up/.test(endNotes[0]) && /Caught up at \d\d:\d\d/.test(endNotes[1]), endNotes.join(' | '));
  // the stepper and a city's name
  await page.evaluate(() => __touch.region().set({ n: 1, t: 24, stopped: false }));
  await page.click('#rg-more'); await page.click('#rg-more'); await page.waitForTimeout(150);
  check('the + button adds cities one at a time', (await page.evaluate(() => __touch.region().n)) === 3 && /3 cities/.test(await page.locator('#rg-n').textContent()));
  await page.click('.rg-city[data-i="0"]'); await page.waitForTimeout(100);
  check('the city on this page cannot be switched off', (await page.evaluate(() => __touch.region().n)) === 3 && /city on this page/.test(await page.locator('#rg-info').textContent()));
  const off = await page.evaluate(() => __touch.region().cities().findIndex(c => !c.on));
  await page.click(`.rg-city[data-i="${off}"]`); await page.waitForTimeout(150);
  const tmpl = await page.evaluate(i => ({ n: __touch.region().n, small: document.querySelector(`.rg-city[data-i="${i}"] small`).textContent, info: document.querySelector('#rg-info').textContent, pressed: document.querySelector(`.rg-city[data-i="${i}"]`).getAttribute('aria-pressed') }), off);
  check('a tap on a city switches it on; a template city is then marked What if and described as a template', tmpl.n === 4 && tmpl.pressed === 'true' && tmpl.small === 'What if' && /template/i.test(tmpl.info), tmpl.info);
  // the evidence tag
  await page.click('#region button.ev[data-ev="rg-sim"]'); await page.waitForTimeout(150);
  const ev = await page.evaluate(() => { const b = document.querySelector('#region .ev-box'); return { text: b.textContent, about: !!b.querySelector('.ev-about') }; });
  check('the Simulated tag says what is assumed and gives the record', /assumptions/.test(ev.text) && /6 requests an hour/.test(ev.text) && /arun\.region\.queue\.v1/.test(ev.text) && !ev.about);
  // words: no money, in three languages
  const words = {};
  for (const l of ['en', 'km', 'th']) { await page.evaluate(l => { localStorage.removeItem('arun.lang'); document.querySelector('#lang').click(); [...document.querySelectorAll('.menu button')][{ en: 0, km: 1, th: 2 }[l]].click(); }, l); await page.waitForTimeout(200); words[l] = await page.evaluate(() => document.querySelector('#region').innerText); }
  const money = /\$|usd|price|revenue|profit|roi\b|ราคา|รายได้|តម្លៃ|ចំណូល/i;
  check('no price or money word in the region, in English, Khmer or Thai', !money.test(words.en + words.km + words.th));
  check('the region is written in Khmer and in Thai', /ទីក្រុង/.test(words.km) && /សន្មត/.test(words.km) && /เมือง/.test(words.th) && /สมมติ/.test(words.th) && !/Same engine/.test(words.km + words.th));
  check('one node is not called a laptop and eight are not called a data center', !/laptop|macbook|data.?cent/i.test(words.en));
  await page.evaluate(() => { document.querySelector('#lang').click(); document.querySelectorAll('.menu button')[0].click(); }); await page.waitForTimeout(150);
  await page.screenshot({ path: 'test/results/touch/industrial/region-wide.png' });
  // leaving, four ways; the map is where it was left
  const at0 = await cam(page);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc leaves the region and the map is where it was', !(await page.evaluate(() => __touch.region().active)) && near((await cam(page)).dist, at0.dist, 5) && (await page.evaluate(() => getComputedStyle(document.querySelector('#world')).visibility)) === 'visible' && !(await page.evaluate(() => history.state && history.state.region)));
  // the − key, pressed past the limit, opens it; + leaves
  await page.locator('#world').focus().catch(() => {}); await page.evaluate(() => document.activeElement && document.activeElement.blur());
  for (let i = 0; i < 6 && !(await page.evaluate(() => __touch.region().active)); i++) { await page.keyboard.press('-'); await page.waitForTimeout(120); }
  check('the − key pressed on past the limit opens the region', await page.evaluate(() => __touch.region().active));
  await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('+'); await page.waitForTimeout(250);
  check('the + key leaves it', !(await page.evaluate(() => __touch.region().active)));
  await page.evaluate(() => __touch.openRegion()); await page.waitForTimeout(200);
  await page.goBack(); await page.waitForTimeout(300);
  check('the browser\'s Back leaves it', !(await page.evaluate(() => __touch.region().active)));
  await page.evaluate(() => __touch.openRegion()); await page.waitForTimeout(200);
  const rb = await page.locator('.rg-map').boundingBox(); await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  for (let i = 0; i < 8 && (await page.evaluate(() => __touch.region().active)); i++) { await page.mouse.wheel(0, -260); await page.waitForTimeout(100); }
  check('pushing in with the wheel leaves it', !(await page.evaluate(() => __touch.region().active)));
  await page.evaluate(() => __touch.openRegion()); await page.waitForTimeout(200); await page.click('#rg-back'); await page.waitForTimeout(250);
  check('the back button leaves it', !(await page.evaluate(() => __touch.region().active)));
  // from the data-center card
  await page.evaluate(() => __touch.open({ kind: 'dc' })); await page.waitForTimeout(250); await page.click('#region-b'); await page.waitForTimeout(300);
  check('the data-center card leads to the region', await page.evaluate(() => __touch.region().active));
  // a link to it
  await page.evaluate(() => __touch.region().set({ n: 3 }));
  const link = await page.evaluate(() => __touch.link());
  check('a link made in the region names it and its cities', /k=region/.test(link) && /n=3/.test(link), link.split('#')[1]);
  await page.goto(link.replace(/\?[^#]*/, Q)); await page.reload(); await ready(page); await page.waitForTimeout(300);
  check('the link opens the region with three cities', (await page.evaluate(() => __touch.region().active)) && (await page.evaluate(() => __touch.region().n)) === 3);
  void home; void cdp;
  await ctx.close();
}
{ // a phone: pinch, sizes, reduced motion
  const { ctx, page, cdp } = await open({ width: 390, height: 844 }, Q);
  // two fingers coming together pull the map out; on past the limit the region opens
  const pinch = async (from, to, steps = 8) => {
    const P = (d, id) => ({ x: 195 + (id ? d : -d), y: 400, id });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(from, 0), P(from, 1)] });
    for (let i = 1; i <= steps; i++) { const d = from + (to - from) * i / steps; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [P(d, 0), P(d, 1)] }); await page.waitForTimeout(30); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(200);
  };
  let n = 0; while (!(await page.evaluate(() => __touch.region().active)) && n++ < 8) await pinch(150, 40);
  check('on a phone, pinching out past the far limit opens the region', await page.evaluate(() => __touch.region().active), `${n} pinches`);
  await page.waitForTimeout(600);
  const lay = await page.evaluate(() => {
    const R = e => e.getBoundingClientRect(), labs = [...document.querySelectorAll('.rg-city')].map(R), map = R(document.querySelector('.rg-map'));
    const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    let clash = 0; for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) if (overlap(labs[i], labs[j])) clash++;
    const dock = R(document.querySelector('#rg-dock')), back = R(document.querySelector('#rg-back'));
    return { clash, inside: labs.every(l => l.left >= map.left && l.right <= map.right + 0.5 && l.top >= map.top && l.bottom <= map.bottom + 0.5), small: [...document.querySelectorAll('#region button')].filter(b => b.offsetParent && (R(b).height < 40 || R(b).width < 40)).map(b => b.id || b.className), dockHit: labs.filter(l => overlap(l, dock) || overlap(l, back)).length, scrollX: document.documentElement.scrollWidth > innerWidth, mapH: Math.round(map.height), range: R(document.querySelector('#rg-t')).height };
  });
  check('390 × 844: the seven names are whole, inside the map, and clear of each other, the dock and the back button', lay.clash === 0 && lay.inside && lay.dockHit === 0, JSON.stringify(lay));
  check('every button in the region is at least 40 px each way; nothing scrolls sideways', lay.small.length === 0 && !lay.scrollX && lay.range >= 40, lay.small.join(','));
  await page.screenshot({ path: 'test/results/touch/industrial/region-phone.png' });
  // two fingers moving apart on the region leave it
  const P = (d, id) => ({ x: 195 + (id ? d : -d), y: 250, id });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(40, 0), P(40, 1)] });
  for (let d = 50; d <= 130; d += 10) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [P(d, 0), P(d, 1)] }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
  check('pinching in on the region leaves it', !(await page.evaluate(() => __touch.region().active)));
  await ctx.close();
}
{ // a small phone, and a phone on its side
  for (const [name, vp] of [['360 × 640', { width: 360, height: 640 }], ['844 × 390, on its side', { width: 844, height: 390 }]]) {
    const { ctx, page } = await open(vp, Q);
    await page.evaluate(() => { __touch.openRegion(); __touch.region().set({ n: 4, t: 15 }); }); await page.waitForTimeout(700);
    const lay = await page.evaluate(() => { const R = e => e.getBoundingClientRect(), labs = [...document.querySelectorAll('.rg-city')].map(R), map = R(document.querySelector('.rg-map')); const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; let clash = 0; for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) if (overlap(labs[i], labs[j])) clash++; return { clash, inside: labs.every(l => l.left >= map.left && l.right <= map.right + 0.5 && l.bottom <= map.bottom + 0.5), scrollX: document.documentElement.scrollWidth > innerWidth, arms: [...document.querySelectorAll('.rg-arm')].every(a => R(a).width > 120), reach: R(document.querySelector('#rg-play')).bottom <= innerHeight + 1 || document.querySelector('.rg-panel').scrollHeight > document.querySelector('.rg-panel').clientHeight }; });
    check(`${name}: names whole and apart, both sides readable, the clock within reach`, lay.clash === 0 && lay.inside && !lay.scrollX && lay.arms && lay.reach, JSON.stringify(lay));
    await page.screenshot({ path: `test/results/touch/industrial/region-${vp.width}.png` });
    await ctx.close();
  }
}
{ // reduced motion: the day is shown finished, nothing moves by itself
  const { ctx, page } = await open({ width: 390, height: 844 }, Q, { reducedMotion: 'reduce' });
  await page.evaluate(() => __touch.openRegion()); await page.waitForTimeout(500);
  const a = await page.evaluate(() => ({ t: __touch.region().state().t, playing: __touch.region().state().playing })); await page.waitForTimeout(700);
  const b = await page.evaluate(() => __touch.region().state().t);
  check('with reduced motion the region opens on the finished day and does not play', a.t === 24 && !a.playing && b === 24);
  await ctx.close();
}
{ // the tour reaches the region and leaves it again
  const { ctx, page } = await open({ width: 390, height: 844 }, '?noflow&lang=en&noopen');
  const n = await page.evaluate(() => __touch.story());
  const iR = await page.evaluate(n => { __touch.go(n - 2); return /Pull out past the city/.test(document.querySelector('#coach-t').textContent) ? n - 2 : -1; }, n);
  await page.waitForTimeout(1700);
  const inR = await page.evaluate(() => ({ active: __touch.region().active, coach: getComputedStyle(document.querySelector('#coach')).visibility, coachTop: document.querySelector('#coach').getBoundingClientRect().top, next: document.querySelector('#coach-next').getBoundingClientRect().height }));
  check('the tour has a step for the region; the tour card stays on screen there', iR > 0 && iR === n - 2 && inR.active && inR.coach === 'visible' && inR.coachTop < 200 && inR.next >= 40, `step ${iR + 1} of ${n}`);
  await page.click('#coach-next'); await page.waitForTimeout(500);
  check('the next step leaves the region', !(await page.evaluate(() => __touch.region().active)));
  await ctx.close();
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
check('nothing asked of any other site', outside.length === 0, [...new Set(outside)].slice(0, 3).join(' '));
const pass = results.filter(r => r.ok).length;
writeFileSync('test/results/touch/industrial.json', JSON.stringify({ when: new Date().toISOString(), pass, of: results.length, results }, null, 1));
console.log(`\n${pass} of ${results.length}`);
await browser.close(); srv.close();
process.exit(pass === results.length ? 0 : 1);
