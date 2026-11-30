// Checks of the published site as a whole, served under /arun/ the way GitHub Pages serves it.
// node tools/site.mjs --docs dist/site && node test/site/run.mjs [dist/site]      writes test/results/site.json
//
// A  the build: twice gives the same sitemap, llms.txt and pages; sibling apps are byte-equal to docs/
// B  links: every href and src in the platform pages answers 200 under /arun/; none points outside the base by path
// C  metadata, read from the HTML the server sends (no browser): title, description, canonical, og tags, card file
// D  older addresses: /arun/#e01 … #e21 and the eight page names land in the Laboratory on the right page;
//    Back leaves; an unknown name is named on screen; an unknown path gets the not-found page
// E  first screen: in English, Khmer and Thai, at 360×640 and 1366×768, the name of the city and the button into
//    the city are inside the first screen; nothing scrolls sideways
// F  language and motion: a choice made on one page is the choice on the next, in the Laboratory too
// G  the river line: with the feed answering, stale, silent, or sending something malformed
// H  the Laboratory at its new address: all 21 exhibits open from the catalogue's 21 cards, each under one topic
// I  the city page still opens directly, and a story link opens the card it names
import { serveSite, BASE } from '../../tools/serve-site.mjs';
import { launchChromium } from '../../tools/chromium.mjs';
import { ROUTES, STORIES, SITE, cityHash } from '../../site/routes.mjs';
import { HASH_MOVES } from '../../site/legacy.mjs';
import { EXHIBIT_TOPICS, TOPICS } from '../../src/taxonomy.js';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = resolve(process.argv[2] || join(ROOT, 'dist/site'));
const skipCity = process.argv.includes('--no-city');
const results = [];
const record = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])) : []);
const platform = ROUTES.filter((r) => r.built === 'platform');
const siblings = ROUTES.filter((r) => r.built === 'sibling');
const pagePaths = [...platform.map((r) => r.path), ...STORIES.map((s) => `s/${s.id}/`)];

// ---------- A. build twice
{
  const a = join(ROOT, 'dist/site-a'), b = join(ROOT, 'dist/site-b');
  for (const d of [a, b]) { rmSync(d, { recursive: true, force: true }); execFileSync('node', [join(ROOT, 'tools/site.mjs'), '--docs', d], { cwd: ROOT, stdio: 'ignore' }); }
  const rel = (d) => Object.fromEntries(walk(d).map((f) => [relative(d, f), sha(f)]));
  const A = rel(a), B = rel(b);
  const diff = Object.keys({ ...A, ...B }).filter((k) => A[k] !== B[k]);
  record('A. two builds in a row give the same files', diff.length === 0, diff.slice(0, 6).join(', ') || `${Object.keys(A).length} files`);
  const sib = siblings.flatMap((r) => walk(join(ROOT, 'docs', r.path))).map((f) => relative(join(ROOT, 'docs'), f));
  const moved = sib.filter((f) => A[f] !== sha(join(ROOT, 'docs', f)));
  record('A. sibling apps are byte-equal to docs/', moved.length === 0 && sib.length > 0, moved.slice(0, 4).join(', ') || `${sib.length} files in ${siblings.map((r) => r.path).join(' ')}`);
  const sm = readFileSync(join(a, 'sitemap.xml'), 'utf8'), ll = readFileSync(join(a, 'llms.txt'), 'utf8');
  const missing = ROUTES.filter((r) => !sm.includes(`<loc>${SITE.origin + SITE.base + r.path}</loc><lastmod>${r.updated}</lastmod>`)).map((r) => r.id);
  record('A. sitemap lists every route with its own date', missing.length === 0 && !sm.includes(new Date().toISOString().slice(0, 10)) === !ROUTES.some((r) => r.updated === new Date().toISOString().slice(0, 10)), missing.join(', ') || `${ROUTES.length} routes + ${STORIES.length} stories`);
  const noMention = ROUTES.filter((r) => !ll.includes(SITE.origin + SITE.base + r.path)).map((r) => r.id);
  record('A. llms.txt names every route, the city page among them', noMention.length === 0 && /\/arun\/city\//.test(ll), noMention.join(', '));
  rmSync(a, { recursive: true, force: true }); rmSync(b, { recursive: true, force: true });
}

const site = await serveSite(DOCS);
const get = async (path) => { const r = await fetch(site.origin + path, { redirect: 'manual' }); return { status: r.status, text: r.status === 200 ? await r.text() : '', type: r.headers.get('content-type') || '' }; };

// ---------- B. links
{
  const seen = new Map(), bad = [], outside = [];
  for (const p of [...pagePaths, '404.html']) {
    const { text } = await get(BASE + p);
    const base = new URL(BASE + p, site.origin);
    for (const m of text.matchAll(/\b(?:href|src|srcset|data-city|data-back)="([^"]+)"/g)) {
      const raw = m[1].replace(/&amp;/g, '&').split(' ')[0];
      if (/^(https?:|data:|mailto:|#)/.test(raw)) { if (raw.startsWith(SITE.origin + SITE.base) || !raw.startsWith(SITE.origin)) continue; outside.push(`${p}: ${raw}`); continue; }
      const u = new URL(raw, base);
      if (!u.pathname.startsWith(BASE)) { outside.push(`${p}: ${raw}`); continue; }
      if (!seen.has(u.pathname)) seen.set(u.pathname, (await fetch(site.origin + u.pathname)).status);
      if (seen.get(u.pathname) !== 200) bad.push(`${p} → ${raw} (${seen.get(u.pathname)})`);
    }
    for (const m of text.matchAll(/url\(([^)]+\.woff2)\)/g)) { const u = new URL(m[1], base); if (!seen.has(u.pathname)) seen.set(u.pathname, (await fetch(site.origin + u.pathname)).status); if (seen.get(u.pathname) !== 200) bad.push(`${p} → ${m[1]}`); }
  }
  record('B. every link, picture and font in the platform pages answers under /arun/', bad.length === 0, bad.slice(0, 5).join(' | ') || `${seen.size} addresses`);
  record('B. no link leaves the base path', outside.length === 0, outside.slice(0, 4).join(' | '));
}

// ---------- C. metadata from fetched HTML
{
  const bad = [];
  const titles = new Set();
  for (const r of [...ROUTES.map((x) => ({ path: x.path, card: x.card, title: x.title })), ...STORIES.map((s) => ({ path: `s/${s.id}/`, card: `s/${s.id}/card.jpg` }))]) {
    const { status, text } = await get(BASE + r.path);
    const want = SITE.origin + SITE.base + r.path;
    const tag = (re) => (text.match(re) || [])[1];
    const title = tag(/<title>([^<]+)<\/title>/), desc = tag(/<meta name="description" content="([^"]+)"/), canon = tag(/<link rel="canonical" href="([^"]+)"/), ogu = tag(/<meta property="og:url" content="([^"]+)"/), ogi = tag(/<meta property="og:image" content="([^"]+)"/), ogt = tag(/<meta property="og:title" content="([^"]+)"/), ogd = tag(/<meta property="og:description" content="([^"]+)"/);
    const why = [];
    if (status !== 200) why.push('status ' + status);
    if (!title) why.push('title'); else { if (titles.has(title)) why.push('title repeats'); titles.add(title); }
    if (!desc || desc.length < 50) why.push('description');
    if (canon !== want) why.push('canonical ' + canon);
    if (ogu !== want) why.push('og:url');
    if (!ogt || !ogd) why.push('og text');
    if (!ogi || !ogi.startsWith(SITE.origin + SITE.base)) why.push('og:image'); else { const c = await get(ogi.replace(SITE.origin, '')); if (c.status !== 200 || !/image\/jpeg/.test(c.type)) why.push('card file ' + c.status); }
    if (/["'(]\/(?!arun\/)[a-z]/.test(text.slice(0, text.indexOf('</head>')).replace(/https?:\/\/[^"' )]+/g, ''))) why.push('root-relative address in head');
    if (why.length) bad.push(`${r.path || '/'}: ${why.join(', ')}`);
  }
  record('C. fetched HTML of every route has its own title, description, canonical, og tags and card', bad.length === 0, bad.join(' | ') || `${titles.size} pages`);
  const sm = await get(BASE + 'sitemap.xml'), rb = await get(BASE + 'robots.txt'), ll = await get(BASE + 'llms.txt');
  record('C. sitemap.xml, robots.txt and llms.txt are served', sm.status === 200 && rb.status === 200 && ll.status === 200 && rb.text.includes(SITE.origin + SITE.base + 'sitemap.xml'));
}

const { browser, version } = await launchChromium();
const open = async (path, { width = 1366, height = 768, mobile = false, locale = 'en-US', reducedMotion = 'no-preference', routes = null, storage = null } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, colorScheme: 'dark', locale, reducedMotion });
  if (storage) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) try { localStorage.setItem(k, v); } catch {} }, storage);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|CORS|net::/.test(m.text())) errors.push(m.text()); });
  // the live feed allows only the published origin, so each test says what the feed answers
  await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => { const f = routes && routes(new URL(r.request().url()).pathname); return f ? r.fulfill({ status: f.status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof f.body === 'string' ? f.body : JSON.stringify(f.body) }) : r.abort(); });
  await page.goto(site.origin + BASE + path, { waitUntil: 'load' });
  return { page, ctx, errors };
};

// ---------- D. older addresses
{
  const bad = [];
  const { page, ctx, errors } = await open('');
  for (const [hash, to] of Object.entries(HASH_MOVES)) {
    await page.goto(site.origin + BASE + '#' + hash, { waitUntil: 'load' });
    await page.waitForFunction((t) => location.pathname.endsWith('/laboratory/') && location.hash === '#' + t, to.split('#')[1], { timeout: 8000 }).catch(() => {});
    const at = await page.evaluate(() => location.pathname + location.hash);
    if (at !== BASE + to) { bad.push(`#${hash} → ${at}`); continue; }
    await page.waitForSelector('#main > *', { timeout: 10000 });
    const ok = /^e\d\d$/.test(hash) ? await page.locator(`.ex[data-ex="${hash.toUpperCase()}"]`).count() : await page.evaluate(() => document.documentElement.dataset.route);
    if (/^e\d\d$/.test(hash) ? ok !== 1 : ok !== hash) bad.push(`#${hash} opened ${ok}`);
  }
  record(`D. ${Object.keys(HASH_MOVES).length} older addresses (/arun/#e01 … #status) open the same page in the Laboratory`, bad.length === 0 && errors.length === 0, bad.slice(0, 6).join(' | ') + (errors[0] ? ' ' + errors[0] : ''));
  // Back: from a blank page to an old link, then Back must leave, not bounce
  await page.goto('about:blank');
  await page.goto(site.origin + BASE + 'evidence/', { waitUntil: 'load' });
  await page.goto(site.origin + BASE + '#e09', { waitUntil: 'load' });
  await page.waitForFunction(() => location.pathname.endsWith('/laboratory/'));
  await page.goBack();
  await page.waitForTimeout(600);
  record('D. Back from a moved address returns to the page before it', (await page.evaluate(() => location.pathname)).endsWith('/evidence/'), await page.evaluate(() => location.pathname + location.hash));
  await page.goto(site.origin + BASE + '?lang=km&x=1#e03', { waitUntil: 'load' });
  await page.waitForFunction(() => location.pathname.endsWith('/laboratory/'));
  record('D. the move carries ?lang and drops other parameters', (await page.evaluate(() => location.search)) === '?lang=km', await page.evaluate(() => location.search));
  await page.goto(site.origin + BASE + '#no-such-thing', { waitUntil: 'load' });
  const named = await page.locator('.unknown').isVisible() && (await page.locator('.unknown [data-unknown-name]').first().textContent()) === 'no-such-thing' && (await page.locator('.unknown a').count()) >= 5;
  record('D. an unknown name on the front door is named on screen with the pages listed', named);
  await page.goto(site.origin + BASE + 'laboratory/#e99', { waitUntil: 'load' });
  await page.waitForSelector('.notfound');
  record('D. an unknown name in the Laboratory gets its not-found page with the catalogue', (await page.locator('.notfound code').textContent()) === '#e99' && (await page.locator('.notfound .ex-card').count()) === 21);
  const nf = await fetch(site.origin + BASE + 'old/path/');
  const nft = await nf.text();
  record('D. an unknown path gets the not-found page with links under /arun/', nf.status === 404 && nft.includes(`href="${BASE}city/"`) && nft.includes(`href="${BASE}laboratory/"`));
  await ctx.close();
}

// ---------- E. first screen in three languages at two sizes
for (const [w, h, mobile, label] of [[360, 640, true, 'phone 360×640'], [1366, 768, false, 'desktop 1366×768'], [640, 360, true, 'phone on its side 640×360']]) {
  const bad = [];
  for (const lang of SITE.locales) {
    const { page, ctx, errors } = await open('?lang=' + lang, { width: w, height: h, mobile });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, shown: getComputedStyle(el).display !== 'none' && b.width > 0 }; };
      const cta = box(document.querySelector('#cta')), h1 = box(document.querySelector('.hero h1')), place = box(document.querySelector('.place')), pill = document.querySelector('.city-pill'), navCity = document.querySelector('.nav a.city');
      return { cta, h1, place, anyCity: [pill, navCity].some((e) => e && box(e).shown && box(e).bottom <= innerHeight), href: document.querySelector('#cta').getAttribute('href'), lang: document.documentElement.lang, overflow: document.documentElement.scrollWidth > innerWidth + 1, vh: innerHeight, vw: innerWidth, text: document.querySelector('#cta').innerText.trim() };
    });
    const why = [];
    if (!(r.cta.shown && r.cta.top >= 0 && r.cta.bottom <= r.vh && r.cta.right <= r.vw)) why.push(`button at ${Math.round(r.cta.top)}–${Math.round(r.cta.bottom)} of ${r.vh}`);
    if (!(r.h1.bottom <= r.vh && r.place.top >= 0)) why.push('city name or headline off the first screen');
    if (!r.anyCity) why.push('no City link in the bar');
    if (r.lang !== lang) why.push('lang ' + r.lang);
    if (!r.href.includes('city/') || !r.href.includes('lang=' + lang)) why.push('href ' + r.href);
    if (r.overflow) why.push('scrolls sideways');
    if (!r.text) why.push('button has no words');
    if (errors.length) why.push(errors[0]);
    if (why.length) bad.push(`${lang}: ${why.join(', ')}`);
    await ctx.close();
  }
  record(`E. ${label}: city name, headline and the button into the city are on the first screen in English, Khmer and Thai`, bad.length === 0, bad.join(' | '));
}
{
  const bad = [];
  for (const p of pagePaths.filter((x) => x && x !== 'laboratory/')) for (const [w, h, mobile] of [[360, 640, true], [1366, 768, false]]) for (const lang of SITE.locales) {
    const { page, ctx, errors } = await open(p + '?lang=' + lang, { width: w, height: h, mobile });
    await page.waitForTimeout(150);
    const o = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, h1: !!document.querySelector('h1') && document.querySelector('h1').innerText.trim().length > 0, left: [...document.querySelectorAll('main .l')].filter((e) => getComputedStyle(e).display !== 'none' && e.dataset.l !== document.documentElement.dataset.lang).length }));
    if (o.over || !o.h1 || o.left || errors.length) bad.push(`${p} ${w} ${lang}: ${o.over ? 'sideways scroll ' : ''}${o.h1 ? '' : 'no h1 '}${o.left ? o.left + ' strings in another language ' : ''}${errors[0] || ''}`);
    await ctx.close();
  }
  record('E. section and story pages: no sideways scroll, one language at a time, no errors, at phone and desktop sizes', bad.length === 0, bad.slice(0, 5).join(' | '));
}

// ---------- F. language and motion carry across pages
{
  const { page, ctx } = await open('', { width: 390, height: 844, mobile: true });
  await page.click('.menu-btn');
  await page.click('.langs button[data-code="km"]');
  const stored = await page.evaluate(() => localStorage.getItem('arun.lang'));
  await page.goto(site.origin + BASE + 'observatory/', { waitUntil: 'load' });
  const obs = await page.evaluate(() => document.documentElement.lang);
  await page.goto(site.origin + BASE + 'laboratory/', { waitUntil: 'load' });
  await page.waitForSelector('#main > *');
  const lab = await page.evaluate(() => document.documentElement.lang);
  const cityHref = await page.evaluate(() => document.querySelector('.city-pill').getAttribute('href'));
  record('F. Khmer chosen on the front door is Khmer on the Observatory and in the Laboratory, and rides the link into the city', stored === 'km' && obs === 'km' && lab === 'km' && /city\/\?lang=km/.test(cityHref), `${stored} ${obs} ${lab} ${cityHref}`);
  await page.click('.menu-btn');
  await page.click('.motion-btn');
  const m1 = await page.evaluate(() => [document.documentElement.dataset.motion, localStorage.getItem('arun.motion')]);
  await page.goto(site.origin + BASE + 'evidence/', { waitUntil: 'load' });
  const m2 = await page.evaluate(() => document.documentElement.dataset.motion);
  record('F. calm motion set in the Laboratory is calm motion on the platform pages', m1[0] === 'reduced' && m1[1] === 'reduced' && m2 === 'reduced', `${m1} ${m2}`);
  await ctx.close();
  const k = await open('', { width: 390, height: 844, mobile: true });
  await k.page.keyboard.press('Tab'); await k.page.keyboard.press('Tab');
  const order = [];
  for (let i = 0; i < 6; i++) { order.push(await k.page.evaluate(() => (document.activeElement.id || document.activeElement.className || document.activeElement.tagName).toString().split(' ')[0])); await k.page.keyboard.press('Tab'); }
  record('F. keyboard: Tab reaches the City link, the menu and the button into the city', order.includes('city-pill') && order.includes('menu-btn') && (order.includes('cta') || order.includes('river-line')), order.join(' → '));
  await k.ctx.close();
}

// ---------- G. the river line under four kinds of feed
{
  const bulletin = (date, level, checked) => ({ latest: date, checked_at: checked, ok: true, bulletins: { [date]: { observedDate: date, stations: [{ code: '033401', name: 'Chaktomuk', level, forecast: [{ valid: '2026-12-02', lead: 1, level: 3.5 }] }] } } });
  const cases = [
    ['a newer reading', () => ({ body: bulletin('2026-12-01', 3.55, '2026-12-01T04:15:00.000Z') }), { level: '3.55', state: 'ok', ev: 'ev-measured' }],
    ['the same reading', () => ({ body: bulletin('2026-11-30', 3.6, '2026-11-30T09:15:00.000Z') }), { level: '3.60', state: 'ok', ev: 'ev-measured' }],
    ['a feed whose newest reading is three days old', () => ({ body: bulletin('2026-11-30', 3.6, '2026-12-03T09:15:00.000Z') }), { level: '3.60', state: 'old', ev: 'ev-none' }],
    ['no answer', () => null, { level: '3.60', state: 'fail', ev: 'ev-measured' }],
    ['an error page', () => ({ status: 500, body: 'no' }), { level: '3.60', state: 'fail', ev: 'ev-measured' }],
    ['a reply with a wrong date and no level', () => ({ body: { latest: 'tomorrow', checked_at: 'x', bulletins: {} } }), { level: '3.60', state: 'fail', ev: 'ev-measured' }],
  ];
  const bad = [];
  for (const [name, feed, want] of cases) {
    const { page, ctx, errors } = await open('', { routes: (p) => (p === '/river' ? feed() : null) });
    await page.waitForFunction(() => { const e = document.querySelector('[data-live="river"]'); return e && e.dataset.state && e.dataset.state !== 'wait'; }, null, { timeout: 12000 }).catch(() => {});
    const got = await page.evaluate(() => ({ level: document.querySelector('[data-river="level"]').textContent, state: document.querySelector('[data-live="river"]').dataset.state, ev: document.querySelector('[data-river="ev"]').className.split(' ').pop(), line: document.querySelector('[data-live="river"]').textContent }));
    if (got.level !== want.level || got.state !== want.state || got.ev !== want.ev || errors.length) bad.push(`${name}: ${JSON.stringify(got)} ${errors[0] || ''}`);
    await ctx.close();
  }
  record('G. river line: newer, same, three days old, silent, error page, malformed — each shows a dated reading and says which it is', bad.length === 0, bad.join(' | '));
  // a device clock set a year wrong must not change what the page says about freshness
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { const off = 400 * 864e5, N = Date.now; Date.now = () => N() + off; });
  const page = await ctx.newPage();
  await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(bulletin('2026-11-30', 3.6, '2026-11-30T09:15:00.000Z')) }));
  await page.goto(site.origin + BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-live="river"]').dataset.state !== 'wait');
  record('G. a device clock a year wrong does not turn a current reading stale', (await page.evaluate(() => document.querySelector('[data-live="river"]').dataset.state)) === 'ok');
  await ctx.close();
  const obs = await open('observatory/', { routes: (p) => (p === '/now' ? { body: { at: '2026-11-30T04:04:40.785Z', air: [{ pm25: 63.3, at: '2026-11-30T03:00:00Z' }, { pm25: 3.8, at: '2026-11-30T03:00:00Z' }, { pm25: 4.4, at: '2026-11-30T03:00:00Z' }, { pm25: 'x', at: 'y' }], weather: { t: 31.7, rain: 0, wind: 10.1, at: '2026-11-30T11:00' } } } : p === '/river' ? { body: bulletin('2026-11-30', 3.6, '2026-11-30T09:15:00.000Z') } : null) });
  await obs.page.waitForFunction(() => document.querySelector('[data-live="now"][data-part="air"]').dataset.state === 'ok', null, { timeout: 8000 }).catch(() => {});
  const air = await obs.page.evaluate(() => [document.querySelector('[data-live="now"][data-part="air"]').textContent, document.querySelector('[data-live="now"][data-part="wx"]').textContent]);
  record('G. Observatory: air is the median of the sensors that sent a number, with observed and fetched times', /^4\.4 µg\/m³ · median of 3 sensors · Observed 30 Nov, 10:00 ICT · fetched 30 Nov, 11:04 ICT$/.test(air[0]) && /^32 °C/.test(air[1]) && /Observed 30 Nov, 11:00 ICT/.test(air[1]), air.join(' | '));
  await obs.ctx.close();
  const none = await open('observatory/', { routes: (p) => (p === '/now' ? { body: { at: '2026-11-30T04:04:40.785Z', air: [], weather: {} } } : null) });
  await none.page.waitForFunction(() => document.querySelector('[data-live="now"][data-part="air"]').dataset.state !== 'wait', null, { timeout: 8000 }).catch(() => {});
  record('G. Observatory: no sensor reporting reads as no report, not as zero', (await none.page.evaluate(() => document.querySelector('[data-live="now"][data-part="air"]').textContent)).startsWith('No sensor has reported'));
  await none.ctx.close();
}

// ---------- H. the Laboratory at its new address
{
  const { page, ctx, errors } = await open('laboratory/#lab');
  await page.waitForSelector('.lab-grid .ex-card');
  const cards = await page.evaluate(() => [...document.querySelectorAll('.lab-grid .ex-card')].map((a) => ({ href: a.getAttribute('href'), topic: a.dataset.topic, q: (a.querySelector('.ex-card-q') || {}).innerText || '', id: a.querySelector('.ex-id').innerText })));
  const heads = await page.evaluate(() => [...document.querySelectorAll('.lab-h')].map((h) => h.id));
  const wrong = cards.filter((c) => EXHIBIT_TOPICS_HAS(c));
  function EXHIBIT_TOPICS_HAS(c) { const x = EXHIBIT_TOPICS[c.id]; return !x || x.topic !== c.topic || x.q.en !== c.q || c.href !== '#' + c.id.toLowerCase(); }
  record('H. catalogue: 21 cards under five topics, each led by its question, none sorted by priority', cards.length === 21 && new Set(cards.map((c) => c.id)).size === 21 && wrong.length === 0 && heads.length === TOPICS.length && !(await page.locator('.lab-grid.core').count()), wrong.map((c) => c.id).join(', '));
  const bad = [];
  for (const c of cards) {
    await page.click(`.lab-grid .ex-card[href="${c.href}"]`);
    await page.waitForSelector(`.ex[data-ex="${c.id}"] [role=tab]`, { timeout: 10000 }).catch(() => bad.push(c.id));
    await page.goBack();
    await page.waitForSelector('.lab-grid .ex-card');
  }
  record('H. every card opens its exhibit and Back returns to the catalogue', bad.length === 0 && errors.length === 0, bad.join(', ') + (errors[0] || ''));
  const req = [];
  page.on('request', (r) => { if (!r.url().startsWith(site.origin) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) req.push(r.url()); });
  await page.goto(site.origin + BASE + 'laboratory/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const nav = await page.evaluate(() => [...document.querySelectorAll('.nav-list a')].map((a) => a.getAttribute('href')));
  record('H. the Laboratory page asks no other host for anything and links to the platform with relative addresses', req.length === 0 && nav.includes('../city/?lang=en') && nav.includes('../observatory/') && nav.includes('#home'), nav.join(' ') + req.slice(0, 2).join(' '));
  await ctx.close();
}

// ---------- I. the city page, untouched, still opens; a story link opens what it names
if (!skipCity) {
  const { browser: gb } = await launchChromium({ gpu: true });
  const ctx = await gb.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.abort());
  await page.goto(site.origin + BASE + 'city/?lang=km&nocoach', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
  record('I. /arun/city/ opens directly, in the language the link carries', (await page.evaluate(() => document.documentElement.lang)) === 'km' && errs.length === 0, errs[0] || '');
  const s = STORIES.find((x) => x.id === 'river');
  await page.goto(site.origin + BASE + 'city/?lang=en' + cityHash(s.view) + '&l=en', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const st = await page.evaluate(() => ({ sel: window.__S.sel && window.__S.sel.kind, m: window.__S.m, card: !document.querySelector('#card').hidden }));
  record('I. the river story link opens the city at its minute with the river card', st.sel === 'river' && st.m === s.view.m && st.card, JSON.stringify(st));
  await page.goto(site.origin + BASE + 's/river/', { waitUntil: 'load' });
  await page.click('main a.btn.gold');
  await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
  await page.goBack();
  await page.waitForTimeout(500);
  record('I. Back from the city returns to the story page', (await page.evaluate(() => location.pathname)).endsWith('/s/river/'));
  await ctx.close();
  await gb.close();
}

await browser.close();
await site.close();
const pass = results.filter((r) => r.ok).length;
mkdirSync(join(ROOT, 'test/results'), { recursive: true });
writeFileSync(join(ROOT, 'test/results/site.json'), JSON.stringify({ browser: version, docs: relative(ROOT, DOCS), results }, null, 2) + '\n');
console.log(`${pass} passed, ${results.length - pass} failed · ${version}`);
process.exit(pass === results.length ? 0 : 1);
