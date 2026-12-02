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
// J  the river forecasting toy   K  rain frames from NASA, and the service silent   L  text contrast, measured
// M  the same-requests figure and the measured table on Infrastructure; the dev harness is not published
// N  the city's way out and back: its menu to the other pages, "Back to the city" and the browser's Back reopening the
//    same card, minute and camera, the language carried both ways, a source's own page, the raised river from the
//    front door. Needs a city page that has the menu: --city DIR puts one over DOCS/city for the run
//    (cd phnom-penh && node tools/site-touch.mjs <dir> city, on the city branch). Without one, N says it did not run.
import { serveSite, BASE } from '../../tools/serve-site.mjs';
import { launchChromium } from '../../tools/chromium.mjs';
import { ROUTES, STORIES, SITE, cityHash } from '../../site/routes.mjs';
import { HASH_MOVES } from '../../site/legacy.mjs';
import { compare, publicArm } from '../../src/kernels/scale.js';
import { EXHIBIT_TOPICS, TOPICS } from '../../src/taxonomy.js';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : join(ROOT, 'dist/site'));
const skipCity = process.argv.includes('--no-city');
const CITY = process.argv.includes('--city') ? resolve(process.argv[process.argv.indexOf('--city') + 1]) : null;
const SHOTS = process.argv.includes('--shots') ? resolve(process.argv[process.argv.indexOf('--shots') + 1]) : null;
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

if (CITY) { if (!existsSync(join(CITY, 'index.html'))) throw new Error('--city: no index.html in ' + CITY); cpSync(CITY, join(DOCS, 'city'), { recursive: true }); }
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
      const h1 = box(document.querySelector('#arrival h1')), city = box(document.querySelector('#cta')), fact = box(document.querySelector('#arrival .arrival-value')), trace = box(document.querySelector('#arrival .spark')), row = box(document.querySelector('#arrival .arrival-fact'));
      return { h1, city, fact, trace, row, collapsed: !document.querySelector('#advanced-tools').open, href: document.querySelector('#cta').getAttribute('href'), lang: document.documentElement.lang, overflow: document.documentElement.scrollWidth > innerWidth + 1, vh: innerHeight, vw: innerWidth, text: document.querySelector('#cta').innerText.trim() };
    });
    const why = [];
    if (!(r.fact.shown && r.fact.bottom <= r.vh)) why.push('no dated fact in first viewport');
    if (!(r.trace.shown && r.trace.top >= r.row.top - 1 && r.trace.bottom <= r.row.bottom + 1 && r.trace.right <= r.row.right + 1)) why.push('river trace outside its row');
    if (!r.collapsed) why.push('advanced instruments open by default');
    if (!(r.h1.bottom <= r.vh && r.h1.top >= 0)) why.push('planetary headline off first screen');
    if (!(r.city.shown && r.city.bottom <= r.vh)) why.push('no primary city action in first viewport');
    if (r.lang !== lang) why.push('lang ' + r.lang);
    if (!r.href.includes('city/') || !r.href.includes('lang=' + lang)) why.push('href ' + r.href);
    if (r.overflow) why.push('scrolls sideways');
    if (!r.text) why.push('button has no words');
    if (errors.length) why.push(errors[0]);
    if (why.length) bad.push(`${lang}: ${why.join(', ')}`);
    await ctx.close();
  }
  record(`E. ${label}: one headline, dated fact and primary city action are on the first screen in English, Khmer and Thai`, bad.length === 0, bad.join(' | '));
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


// ---------- Startup: heavy modules are not requested until intentional exploration
{
 const {page,ctx,errors}=await open('?lang=en',{width:390,height:844,mobile:true});
 const fold=page.locator('#advanced-tools');
 const resources=()=>page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.includes('/portal/')));
 await page.waitForTimeout(300);
 const before=await resources();
 record('Startup: no instrument modules fetched on a closed arrival',before.length===0&&(await fold.getAttribute('data-load'))==='idle',before.join(' '));
 await fold.locator('> summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready');
 const after=await resources();
 record('Startup: opening instruments loads all three modules', ['portal.client.js','world-engine.client.js','region.client.js'].every(n=>after.some(x=>x.endsWith('/'+n)))&&errors.length===0,errors.join(' '));
 await fold.locator('> summary').click();await fold.locator('> summary').click();
 const entryCount=xs=>xs.filter(x=>/\/(portal|world-engine|region)\.client\.js$/.test(x)).length;
 record('Startup: reopen keeps initialized instruments without a duplicate entry-module request',entryCount(await resources())===entryCount(after)&&(await fold.getAttribute('data-load'))==='ready');
 await ctx.close();
}
{
 const {page,ctx}=await open('?lang=en',{width:390,height:844,mobile:true});
 await page.route('**/portal/site/portal.client.js',r=>r.abort());
 await page.locator('#advanced-tools > summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='failed');
 record('Startup: failed module leaves city and evidence reachable',await page.locator('#cta').isVisible()&&await page.locator('.arrival-evidence').isVisible()&&await page.locator('#instrument-status [data-failed]').isVisible());
 await ctx.close();
}

// ---------- Portal: real kernel-driven discoveries and replay
{
  const {page,ctx,errors}=await open('?lang=en',{width:390,height:844,mobile:true,reducedMotion:'reduce'});
 await page.locator('#advanced-tools > summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready');
  await page.waitForFunction(()=>document.querySelector('#p-daylight').textContent.includes(' h'));
  const before=await page.locator('#p-elevation').textContent();
  await page.locator('#p-time').evaluate(e=>{e.value=12;e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(v=>document.querySelector('#p-elevation').textContent!==v,before);
  record('Portal: solar geometry changes when time changes',before!==(await page.locator('#p-elevation').textContent()));
  const hour=await page.locator('#p-clock').textContent();
  await page.locator('#p-date').fill('2035-06-21');
  await page.locator('#p-date').dispatchEvent('change');
  await page.waitForFunction(()=>document.querySelector('#p-offset').textContent==='Saved instant');
  record('Portal: date jump preserves selected UTC hour and resets fine scrub',(await page.locator('#p-date').inputValue())==='2035-06-21'&&(await page.locator('#p-clock').textContent())===hour&&(await page.locator('#p-time').inputValue())==='0');
  const kept=await page.locator('#p-elevation').textContent();
  await page.locator('#p-date').fill('1999-01-01');
  await page.locator('#p-date').dispatchEvent('change');
  const during=await page.locator('#p-elevation').textContent();
  await page.locator('#p-date').blur();
  await page.waitForFunction(()=>document.querySelector('#p-date').value==='2035-06-21').catch(()=>{});
  record('Portal: out-of-range date does not silently change selected instant',during===kept&&(await page.locator('#p-date').inputValue())==='2035-06-21'&&(await page.locator('#p-elevation').textContent())===kept);
  await page.focus('#p-date');
  for(const k of '02292024')await page.keyboard.press(k);
  await page.locator('#p-date').blur();
  await page.waitForTimeout(100);
  record('Portal: a date typed digit by digit is reached, year included',(await page.locator('#p-date').inputValue())==='2024-02-29'&&(await page.locator('#p-clock').textContent())===hour,await page.locator('#p-date').inputValue());
  await page.locator('#p-now').click();
  await page.waitForFunction(()=>document.querySelector('#p-offset').textContent==='Now');
  await page.locator('#p-discovery').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('positive net benefit'));
  const base=await page.locator('#p-result').textContent();
  await page.locator('#p-param').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.startsWith('0.0%'));
  record('Portal: actual paired Monte Carlo responds to efficacy',base!==(await page.locator('#p-result').textContent()));
  await page.locator('[data-p-mode=sense]').click();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('held-out error'));
  const sensorBefore=await page.locator('#p-detail').textContent();
  await page.locator('#p-action').click();
  await page.waitForFunction(v=>document.querySelector('#p-detail').textContent!==v,sensorBefore);
  record('Portal: adding a sensor recomputes held-out evidence',(await page.locator('#p-detail').textContent()).includes('3/12'));
  await page.locator('[data-p-mode=garden]').click();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('137.508'));
  await page.locator('#p-param').evaluate(e=>{e.value=120;e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('120.000'));
  await page.locator('#p-share').click();
  const link=await page.locator('#p-share-url').inputValue();
  await page.goto(link,{waitUntil:'load'});
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('120.000'));
  record('Portal: replay of a shared experiment preserves its input',(await page.locator('#p-param').inputValue())==='120');
  await page.locator('[data-p-mode=time]').click();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('Lyapunov'));
  record('Portal: classical temporal experiment operates',errors.length===0,errors.join(' | '));
  await page.locator('[data-p-mode=history]').click();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes(' m · '));
  await page.locator('#p-action').click();
  await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('mean absolute miss'));
  record('Portal: archived forecast is compared only with its subsequent measurements; no browser errors',errors.length===0,errors.join(' | '));
  await ctx.close();
}

// ---------- Portal 2570: no brochure grids; every preview selects its matching instrument
{
 const {page,ctx,errors}=await open('?lang=en',{width:1366,height:768});
 await page.locator('#advanced-tools > summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready');
 await page.locator('#p-discovery').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('positive net benefit'));
 const state=await page.evaluate(()=>({old:document.querySelectorAll('.sheet#stories,.sheet#how,.sheet#more').length,previews:document.querySelectorAll('[data-p-preview]').length,links:document.querySelectorAll('[data-story]').length,closed:!document.querySelector('.p-terminal details').open}));
 record('2570: no brochure panels; five instrument previews; four city deep links; compact footer',state.old===0&&state.previews===5&&state.links===4&&state.closed,JSON.stringify(state));
 await page.locator('#p-next').click();
 await page.waitForFunction(()=>document.querySelector('#p-result').textContent.includes('held-out error'));
 record('2570: next discovery changes actual computation',errors.length===0,errors.join(' | '));
 await ctx.close();
}

// ---------- World engine first view and interaction
{
 const {page,ctx,errors}=await open('?lang=en',{width:390,height:844,mobile:true});
 await page.locator('#advanced-tools > summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready');
 await page.waitForFunction(()=>document.querySelector('#x-life-d').textContent==='0.1790');
 await page.locator('#x-life-time').evaluate(e=>{e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForFunction(()=>document.querySelector('#x-life-d').textContent==='0.0000');
 await page.locator('#x-plant').click();
 await page.waitForFunction(()=>Number(document.querySelector('#x-life-d').textContent)>0);
 record('World engine: seeded twin worlds diverge after a perturbation',true);
 await page.locator('#x-net-tab').click();
 await page.waitForFunction(()=>document.querySelector('#x-viable').textContent==='302/651');
 record('World engine: 651 network worlds evaluated and selected state rendered',/%$/.test(await page.locator('#x-worst').textContent())&&errors.length===0,errors.join(' | '));
 await ctx.close();
}

// a smooth scroll has stopped when the page has been at the same height for 400 ms
const settled=(page)=>page.evaluate(()=>new Promise((res)=>{let y=scrollY,t0=performance.now(),start=t0;const f=()=>{const n=performance.now();if(scrollY!==y){y=scrollY;t0=n;}if(n-t0>400||n-start>6000)res();else requestAnimationFrame(f);};requestAnimationFrame(f);}));

// ---------- A shared link to a past instant; older anchors; the folded menu
{
 const p=encodeURIComponent(JSON.stringify({schema:'arun-portal/1',mode:'planet',epoch:Date.UTC(2024,1,29,3,17),offset:-2,lat:11.99,lon:105.46,viewLat:11.99,viewLon:105.46}));
 const {page,ctx,errors}=await open('?lang=en&p='+p+'#home',{width:390,height:844,mobile:true});
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready'&&document.querySelector('#p-date').value!=='');
 await settled(page);
 const s=await page.evaluate(()=>({open:document.querySelector('#advanced-tools').open,date:document.querySelector('#p-date').value,clock:document.querySelector('#p-clock').textContent,time:document.querySelector('#p-time').value,coords:document.querySelector('#p-coords').textContent,top:document.querySelector('#p-planet').getBoundingClientRect().top,vh:innerHeight}));
 record('Links: a shared past instant opens its instrument at its own date, hour, offset and place',s.open&&s.date==='2024-02-29'&&s.clock==='01:17 UTC'&&s.time==='-2'&&s.coords.includes('105.46')&&s.top>=-1&&s.top<s.vh&&errors.length===0,JSON.stringify(s)+errors.join(' | '));
 await ctx.close();
 const bad=[];
 for(const h of ['home','stories','how','p-worlds','p-discovery','p-planet','x-worlds','r-region']){
  const o=await open('?lang=en#'+h,{width:390,height:844,mobile:true});
  await settled(o.page);
  const v=await o.page.evaluate(id=>{const e=document.getElementById(id),b=e.getBoundingClientRect();return document.querySelector('#advanced-tools').open&&e.checkVisibility()&&b.top>=-1&&b.top<innerHeight;},h);
  if(!v)bad.push(h);await o.ctx.close();
 }
 record('Links: every older anchor inside the fold opens it and is on screen',bad.length===0,bad.join(', '));
 const m=await open('?lang=en',{width:1366,height:768});
 const links=()=>m.page.evaluate(()=>[...document.querySelectorAll('#drawer a')].filter(e=>e.checkVisibility()).length);
 const shut=await links();await m.page.focus('.menu-btn');await m.page.keyboard.press('Enter');const opened=await links();
 await m.page.keyboard.press('Tab');const inside=await m.page.evaluate(()=>document.querySelector('#drawer').contains(document.activeElement));
 await m.page.keyboard.press('Escape');const after=await m.page.evaluate(()=>[document.activeElement.className,document.querySelector('.menu-btn').getAttribute('aria-expanded')].join(' '));
 record('Menu: on a desktop it opens with Enter, Tab goes into it, Escape closes it and returns to the button',shut===0&&opened>=5&&inside&&after==='menu-btn false'&&(await links())===0,`${shut} ${opened} ${inside} ${after}`);
 await m.ctx.close();
}

// ---------- Temporal evidence discovery and deep-link continuity
{
 const {page,ctx,errors}=await open('?lang=en',{width:390,height:844,mobile:true});
 const link=page.locator('#arrival .arrival-evidence');
 record('Temporal: dated evidence link is visible without opening advanced tools',await link.isVisible()&&!(await page.locator('#advanced-tools').evaluate(e=>e.open)));const href=await link.getAttribute('href');
 await link.click();
 await page.waitForSelector('#temporal-ledger');
 record('Temporal: archive has honest trust label',(await page.locator('#temporal-ledger').textContent()).includes('not independently timestamped'));
 const id=new URL(href,site.origin+BASE).hash.slice(1);
 await page.waitForFunction(id=>document.getElementById(id)&&document.getElementById('temporal-rows').open,id);
 const json=await get(BASE+'observatory/temporal-ledger.json'), a=JSON.parse(json.text);
 record('Temporal: deep link opens exact receipt and export carries it',json.status===200&&a.entries.some(e=>'receipt-'+e.comparison_id===id)&&a.integrity.witness===null);
 record('Temporal: technical archive summary closed by default',!(await page.locator('#temporal-summary').evaluate(e=>e.open)));
 await page.locator('#temporal-summary > summary').click();
 const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#temporal-ledger a[download]').click()]);
 const saved=JSON.parse(readFileSync(await dl.path(),'utf8'));
 record('Temporal: the download link saves the evidence file the page was built with',saved.integrity.root===a.integrity.root&&(await page.locator('#temporal-ledger').textContent()).includes(saved.integrity.root),dl.suggestedFilename());
 for(const how of ['a fresh tab','a refresh']){
  const q=how==='a refresh'?page:await ctx.newPage();
  if(q===page){await page.evaluate(()=>document.getElementById(location.hash.slice(1)).scrollIntoView({behavior:'instant'}));await page.reload();}else await q.goto(page.url());
  await q.waitForFunction(()=>document.getElementById('temporal-rows').open);
  await settled(q);
  const row=await q.evaluate(()=>{const e=document.getElementById(location.hash.slice(1)),b=e.getBoundingClientRect(),c=e.firstElementChild.getBoundingClientRect();return{top:Math.round(b.top),bottom:Math.round(b.bottom),vh:innerHeight,uncovered:e.contains(document.elementFromPoint(c.left+4,b.top+4))};});
  record(`Temporal: a receipt link in ${how} shows its own row, clear of the top bar`,row.uncovered&&row.bottom<=row.vh,JSON.stringify(row));
  if(q!==page)await q.close();
 }
 await page.goBack();
 await page.waitForSelector('#arrival');
 record('Temporal: Back returns to the collapsed arrival',!(await page.locator('#advanced-tools').evaluate(e=>e.open)));
 record('Temporal: archive statuses partition forecasts',a.summary.total===a.summary.resolved+a.summary.pending+a.summary.missing);
 record('Temporal: no browser errors',errors.length===0,errors.join(' | '));
 await ctx.close();
}

// ---------- Regional exploration
{
 const {page,ctx,errors}=await open('?lang=en',{width:1366,height:768});
 await page.locator('#advanced-tools > summary').click();
 await page.waitForFunction(()=>document.querySelector('#advanced-tools').dataset.load==='ready');
 await page.waitForFunction(()=>document.querySelector('#r-summary').textContent.includes('simulated requests'));
 const initial=await page.locator('#r-many').textContent();
 await page.locator('#r-nodes').evaluate(e=>{e.value=1;e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForFunction(()=>document.querySelector('#r-one').textContent===document.querySelector('#r-many').textContent);
 record('Regional: identical workloads on identical assumed capacity produce identical counts',initial!==(await page.locator('#r-many').textContent()));
 record('Regional: first-stage physical proof is present and labelled calculated',(await page.locator('#r-shadow-proof').textContent()).includes('Calculated'));
 await page.locator('[data-r-city="1"]').click();
 await page.waitForFunction(()=>document.querySelector('#p-coords').textContent.includes('105.46'));
 record('Regional: city selection changes planetary coordinates',(await page.locator('#r-shadow-proof').textContent()).includes('Kampong Cham'));
 record('Regional: deployed city opens its existing route',(await page.locator('#r-city-open').getAttribute('href')).includes('city/kampong-cham/'));
 await page.locator('[data-r-city="4"]').click();
 record('Regional: candidate city does not claim an existing app',await page.locator('#r-city-open').isHidden());
 record('Regional: no browser errors',errors.length===0,errors.join(' | '));
 await ctx.close();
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
  for (let i = 0; i < 14; i++) { order.push(await k.page.evaluate(() => (document.activeElement.id || document.activeElement.className || document.activeElement.tagName).toString().split(' ')[0])); await k.page.keyboard.press('Tab'); }
  record('F. keyboard: Tab reaches primary city action and menu, without hidden instrument controls', order.includes('cta') && order.includes('menu-btn') && !order.includes('p-time') && !order.includes('p-date'), order.join(' → '));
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
  const cards = await page.evaluate(() => [...document.querySelectorAll('.lab-grid .ex-card')].map((a) => ({ href: a.getAttribute('href'), topic: a.dataset.topic, q: (a.querySelector('.ex-card-q') || {}).textContent || '', id: a.querySelector('.ex-id').textContent })));
  const heads = await page.evaluate(() => [...document.querySelectorAll('.lab-h')].map((h) => h.id));
  const wrong = cards.filter((c) => EXHIBIT_TOPICS_HAS(c));
  function EXHIBIT_TOPICS_HAS(c) { const x = EXHIBIT_TOPICS[c.id]; return !x || x.topic !== c.topic || x.q.en !== c.q || c.href !== '#' + c.id.toLowerCase(); }
  record('H. catalogue: 21 cards under five topics, each led by its question, none sorted by priority', cards.length === 21 && new Set(cards.map((c) => c.id)).size === 21 && wrong.length === 0 && heads.length === TOPICS.length && !(await page.locator('.lab-grid.core').count()), wrong.map((c) => c.id).join(', '));
  record('H. only the first topic is expanded initially',await page.locator('.lab-topic').count()===5&&await page.locator('.lab-topic[open]').count()===1);
  const bad = [];
  for (const c of cards) {
    const link=page.locator(`.lab-grid .ex-card[href="${c.href}"]`);
    const group=page.locator('.lab-topic').filter({has:link});
    if(!(await group.evaluate(e=>e.open)))await group.locator('summary').click();
    await link.click();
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

// ---------- J. forecast the river: the toy on the Observatory
{
  const { page, ctx, errors } = await open('observatory/', { width: 390, height: 844, mobile: true });
  const before = await page.evaluate(() => ({ btn: getComputedStyle(document.querySelector('#rt-start')).display !== 'none', box: getComputedStyle(document.querySelector('#rt')).display }));
  await page.click('#rt-start');
  const st = await page.evaluate(() => { const t = window.__riverToy, s = t.state(); return { i: s.i, guess: s.guess, level: t.math.forecasts(s.i, 1).persistence, pool: t.pool.length, veil: !!document.querySelector('#rt .veil'), future: document.querySelectorAll('#rt path.m').length, vb: document.querySelector('#rt svg').getAttribute('viewBox') }; });
  // the days after the chosen day are not drawn until the person asks
  await page.focus('#rt-handle');
  for (let k = 0; k < 7; k++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  const g = await page.evaluate(() => window.__riverToy.state().guess);
  await page.click('.rt-show');
  const out = await page.evaluate(() => { const t = window.__riverToy, s = t.state(), j = t.math.judge(s.i, s.guess); return { rows: [...document.querySelectorAll('.rt-out li')].map((li) => li.innerText.trim()), me: document.querySelector('.rt-out li.me b').innerText, you: j.you, off: j.official, shown: document.querySelectorAll('#rt path.m').length, showHidden: getComputedStyle(document.querySelector('.rt-show')).display === 'none', tally: document.querySelector('.rt-tally').innerText }; });
  const sorted = out.rows.map((r) => parseFloat(r)).every((v, i, a) => !i || a[i - 1] <= v);
  record('J. river toy: hidden until asked, the days ahead are covered, keys move the guess a centimetre at a time', before.btn && before.box === 'none' && st.pool > 20 && st.veil && st.future === 1 && Math.abs(st.guess - st.level) < 1e-9 && Math.abs(g - (st.guess - 0.17)) < 1e-9 && /^0 0 3\d\d 270$/.test(st.vb), JSON.stringify(st) + ' ' + g);
  record('J. river toy: the reveal draws what happened and lists four misses, closest first, with the person’s own', out.shown === 2 && out.rows.length === 4 && sorted && out.me === (Math.round(out.you * 10) / 10).toFixed(1) + ' cm' && out.showHidden && /of 1 days/.test(out.tally) && errors.length === 0, JSON.stringify(out) + (errors[0] || ''));
  await ctx.close();
}

// ---------- K. rain and clouds seen from orbit
{
  const GREY = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwC9RRRQB//Z', 'base64'), BLACK = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDzCiiigD//2Q==', 'base64');
  const run = async (mode) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage(); const asked = [];
    await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.abort());
    await page.route('https://gibs.earthdata.nasa.gov/**', (r) => {
      const u = r.request().url(); asked.push(u);
      if (mode === 'down') return r.abort();
      const cors = { 'access-control-allow-origin': '*' };
      if (u.includes('/wmts/')) return r.fulfill({ status: 200, contentType: 'text/xml', headers: cors, body: u.includes('IMERG') ? '<Domain>2026-11-29/2026-11-29T23:30:00Z/PT30M</Domain>' : '<Domain>2026-11-30T01:50:00Z/2026-11-30T03:20:00Z/PT10M,2026-11-30T03:40:00Z/2026-11-30T05:00:00Z/PT10M</Domain>' });
      // the newest cloud frame is named by the service and has nothing in it yet
      return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: u.includes('Himawari') && decodeURIComponent(u).includes('TIME=2026-11-30T05:00:00Z') ? BLACK : GREY });
    });
    await page.goto(site.origin + BASE + 'observatory/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__rain.state('rain') !== 'wait', null, { timeout: 15000 }).catch(() => {});
    const rain = await page.evaluate(() => ({ state: window.__rain.state('rain'), frames: window.__rain.frames('rain'), note: document.querySelector('.rain-note').innerText, time: document.querySelector('.rain-time').innerText, ctl: getComputedStyle(document.querySelector('.rain-ctl')).display, chip: !!document.querySelector('#rain-h .ev-satellite'), labels: [...document.querySelectorAll('.rain-kind button')].map((b) => b.innerText.trim()) }));
    await page.click('.rain-kind button[data-kind="clouds"]');
    await page.waitForFunction(() => window.__rain.state('clouds') !== 'wait', null, { timeout: 15000 }).catch(() => {});
    const clouds = await page.evaluate(() => ({ state: window.__rain.state('clouds'), frames: window.__rain.frames('clouds'), note: document.querySelector('.rain-note').innerText, legend: document.querySelector('.rain-legend').innerText, lang: document.documentElement.getAttribute('data-lang'), stored: localStorage.getItem('arun.lang'), pressed: document.querySelector('.rain-kind button[data-kind="clouds"]').getAttribute('aria-pressed'), shown: [...document.querySelectorAll('.rain-stage img')].filter((i) => i.style.opacity === '1').length }));
    await ctx.close();
    return { rain, clouds, asked };
  };
  const ok = await run('up'), down = await run('down');
  record('K. rain: six half-hour frames ending at the newest the service names, labelled Satellite, with the frame time on Phnom Penh’s clock', ok.rain.state === 'ok' && ok.rain.frames.length === 6 && ok.rain.frames[5] === '2026-11-29T23:30:00Z' && ok.rain.frames[0] === '2026-11-29T21:00:00Z' && /30 Nov, 06:30 ICT/.test(ok.rain.note) && /06:30 ICT/.test(ok.rain.time) && ok.rain.chip && ok.rain.labels.join() === 'Rain,Clouds', JSON.stringify(ok.rain));
  record('K. clouds: one tap; only times the service names (03:30 is not one); the empty newest frame is dropped; the page’s language is untouched', ok.clouds.state === 'ok' && ok.clouds.frames.join() === ['02:30', '03:00', '03:20', '04:00', '04:30'].map((t) => `2026-11-30T${t}:00Z`).join() && /30 Nov, 11:30 ICT/.test(ok.clouds.note) && /Grey is cloud/.test(ok.clouds.legend) && ok.clouds.lang === 'en' && ok.clouds.stored === null && ok.clouds.pressed === 'true' && ok.clouds.shown === 1, JSON.stringify(ok.clouds));
  record('K. rain and clouds: when the image service is silent the page says so and shows no controls', down.rain.state === 'fail' && down.rain.frames.length === 0 && /did not answer/.test(down.rain.note) && down.rain.ctl === 'none' && down.clouds.state === 'fail', JSON.stringify(down.rain));
}

// ---------- L. contrast, measured from the pixels behind each piece of text, in dark and in light
{
  const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const helper = await (await browser.newContext()).newPage();
  const worst = [];
  let checked = 0;
  for (const scheme of ['dark', 'light']) for (const path of ['', 'observatory/', 'infrastructure/', 'evidence/', 's/river/']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.abort());
    await page.route('https://gibs.earthdata.nasa.gov/**', (r) => r.abort());
    await page.goto(site.origin + BASE + path, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    const full = path !== '';   // the front door's picture is fixed to the screen, so only its first screen is measured
    const items = await page.evaluate((full) => {
      const out = [], H = full ? document.documentElement.scrollHeight : innerHeight;
      for (const el of document.querySelectorAll('main *, header.top *, .front *, footer *')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (cs.visibility === 'hidden' || cs.display === 'none' || r.width < 4 || r.height < 4 || el.closest('.cardface, .sr, [hidden], svg') || (el.closest('details:not([open])') && !el.closest('summary'))) continue;   // a closed fold's contents are not drawn
        const top = r.top + scrollY;
        if (top < 0 || top + r.height > H || r.left < 0 || r.right > innerWidth + 1) continue;
        const clip = cs.webkitBackgroundClip === 'text' || cs.backgroundClip === 'text' || /rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(cs.color);   // gradient text: judged by its dimmer end
        const m = (clip ? getComputedStyle(document.documentElement).getPropertyValue('--dawn-text') : cs.color).trim();
        out.push({ x: Math.round(r.left), y: Math.round(top), w: Math.round(r.width), h: Math.round(r.height), color: clip ? m : cs.color, px: parseFloat(cs.fontSize), bold: parseInt(cs.fontWeight, 10) >= 700, text: (el.innerText.trim() || `<${el.tagName.toLowerCase()} class=${el.className}> ${el.textContent.trim()}`).slice(0, 60), clip });
      }
      return out;
    }, full);
    await page.addStyleTag({ content: '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } .page-head h1 { background: none !important; } .ev, .ev::before { border-color: transparent !important; background: transparent !important; box-shadow: none !important; } a { text-decoration-color: transparent !important; } .sun, .steps li::before, .sheet h2::before, main > section > h2::before, .spark, .mark { visibility: hidden !important; }' });
    const shot = (await page.screenshot({ fullPage: full, type: 'png' })).toString('base64');
    const res = await helper.evaluate(async ({ shot, items }) => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
      const parse = (s) => { const m = s.match(/[\d.]+/g) || []; if (s.startsWith('#')) { const h = s.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); } if (s.startsWith('color(')) return m.slice(0, 3).map((v) => Math.round(Number(v) * 255)); return m.slice(0, 3).map(Number); };
      return items.map((it) => {
        const w = Math.min(it.w, bmp.width - it.x), h = Math.min(it.h, bmp.height - it.y);
        if (w < 2 || h < 2) return null;
        const d = g.getImageData(it.x, it.y, w, h).data, pix = [];
        for (let i = 0; i < d.length; i += 4 * 3) pix.push([d[i], d[i + 1], d[i + 2]]);
        return { ...it, fg: parse(it.color), pix };
      });
    }, { shot, items });
    for (const it of res) {
      if (!it) continue;
      const lf = lum(...it.fg), ratios = it.pix.map((p) => { const lb = lum(...p); return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05); }).sort((a, b) => a - b);
      const r = ratios[Math.floor(ratios.length * 0.03)], need = it.px >= 24 || (it.px >= 18.66 && it.bold) ? 3 : 4.5;
      checked++;
      if (r < need) worst.push(`${scheme} /${path} “${it.text}” ${r.toFixed(2)}:1 (needs ${need})`);
    }
    await ctx.close();
  }
  record(`L. contrast: ${checked} pieces of text measured against the pixels behind them, dark and light, at phone width`, worst.length === 0, worst.slice(0, 8).join(' | ') + (worst.length > 8 ? ` … ${worst.length} in all` : ''));
}

// ---------- M. the same-requests figure on Infrastructure, and the measured table
{
  const nfE = (v, d = 0) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
  const expect = (n) => compare(n, 8).arms.map(publicArm).map((a) => [nfE(a.arrived), nfE(a.completed), nfE(a.waiting), nfE(a.wait_p95_h, 1), nfE(a.occupied_slot_h, 1)]);
  const read = (page) => page.evaluate(() => [0, 1].map((i) => ['arrived', 'completed', 'waiting', 'p95', 'slot'].map((k) => document.querySelector(`#scale [data-arm="${i}"][data-k="${k}"]`).textContent)));
  const seen = [];
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...opts });
    const page = await ctx.newPage();
    const asked = [], errs = [];
    page.on('request', (r) => { const u = r.url(); if (!u.startsWith(site.origin) && !u.startsWith('data:') && !u.startsWith('blob:')) asked.push(u); });
    page.on('pageerror', (e) => errs.push(e.message));
    await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.abort());
    await page.goto(site.origin + BASE + 'infrastructure/', { waitUntil: 'load' });
    await page.waitForTimeout(400);
    return { ctx, page, asked, errs };
  };
  // before a tap, the keyboard, the numbers, dark and light, reduced motion
  for (const scheme of ['dark', 'light']) {
    const { ctx, page, asked, errs } = await open({ colorScheme: scheme, reducedMotion: 'reduce' });
    const before = await page.evaluate(() => ({ runs: window.__scale.runs, hidden: document.querySelector('#scale .scale-body').hidden, go: !!document.getElementById('scale-go') && !document.getElementById('scale-go').hidden }));
    await page.focus('#scale-go');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#scale .scale-body:not([hidden])');
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
    const one = await read(page);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    const three = await read(page);
    await page.keyboard.press('End');
    const six = await read(page);
    const n6 = await page.evaluate(() => window.__scale.n);
    await page.keyboard.press('Home');
    const one2 = await read(page);
    const st = await page.evaluate(() => ({ runs: window.__scale.runs, say: document.getElementById('scale-say').textContent, out: document.getElementById('scale-out').textContent }));
    record(`M. figure (${scheme}, calm motion): no run before the tap; Enter on the button opens it and the slider takes the keyboard`, before.runs === 0 && before.hidden && before.go && focused === 'scale-n' && st.runs === 5 && JSON.stringify(one) === JSON.stringify(expect(1)), JSON.stringify({ before, focused, runs: st.runs }));
    record(`M. figure (${scheme}): arrows and End give the kernel's numbers for 1, 3 and 6 cities, both arms`, JSON.stringify(three) === JSON.stringify(expect(3)) && JSON.stringify(six) === JSON.stringify(expect(6)) && n6 === 6 && JSON.stringify(one2) === JSON.stringify(expect(1)) && /Cities: 1\. Requests: 143\. One node completed 122 and has 17 waiting\. Eight nodes completed 133 and have 0 waiting\./.test(st.say), `3: ${three.map((a) => a.join('/')).join(' | ')} · say: ${st.say}`);
    record(`M. figure (${scheme}): no request leaves the site and no script error`, asked.length === 0 && errs.length === 0, asked.concat(errs).join(' | '));
    await ctx.close();
    seen.push(scheme);
  }
  // phone width, and the pictures for the report
  for (const scheme of ['dark', 'light']) {
    const { ctx, page } = await open({ viewport: { width: 360, height: 740 }, colorScheme: scheme, deviceScaleFactor: 1 });
    await page.click('#scale-go');
    await page.evaluate(() => { const s = document.getElementById('scale-n'); s.value = 3; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => { const r = document.getElementById('scale').getBoundingClientRect(), w = document.documentElement; const b = document.querySelector('#scale .scale-t').closest('.tablewrap'); return { sw: w.scrollWidth, iw: innerWidth, left: Math.round(r.left), right: Math.round(r.right), tableScroll: b.scrollWidth > b.clientWidth + 1, key: document.querySelector('#scale .scale-key').getBoundingClientRect().right <= innerWidth }; });
    record(`M. figure at 360 px (${scheme}): nothing scrolls sideways, the table fits, the key is inside the screen`, m.sw <= m.iw && m.left >= 0 && m.right <= m.iw && !m.tableScroll && m.key, JSON.stringify(m));
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.locator('#scale').screenshot({ path: join(SHOTS, `infrastructure-figure-360-${scheme}.png`) }); }
    await ctx.close();
  }
  for (const scheme of ['dark', 'light']) {
    const { ctx, page } = await open({ viewport: { width: 1366, height: 768 }, colorScheme: scheme });
    await page.click('#scale-go');
    await page.evaluate(() => { const s = document.getElementById('scale-n'); s.value = 3; s.dispatchEvent(new Event('input', { bubbles: true })); });
    if (SHOTS) { await page.locator('#scale').screenshot({ path: join(SHOTS, `infrastructure-figure-1366-${scheme}.png`) }); await page.screenshot({ path: join(SHOTS, `infrastructure-page-1366-${scheme}.png`), fullPage: true }); }
    await ctx.close();
  }
  // words: what the figure says, in three languages, and what it does not say
  {
    const { ctx, page } = await open();
    const html = await page.evaluate(() => document.getElementById('scale').outerHTML);
    const txt = await page.evaluate(() => document.getElementById('scale').textContent);
    const banned = [/\b(price|prices|pricing|money|revenue|income|ROI|profit|dollar|US\$|customer|customers|client|benchmark|laptop|MacBook|data[- ]?cent(er|re))\b/i, /\$/, /ราคา|รายได้|เงิน|กำไร|ลูกค้า|แล็ปท็อป|ศูนย์ข้อมูล|เกณฑ์วัด/, /តម្លៃ|ចំណូល|លុយ|ប្រាក់|អតិថិជន|កុំព្យូទ័រ~?យួរ|មជ្ឈមណ្ឌល/];
    const hits = banned.map((re) => (txt.match(re) || [])[0]).filter(Boolean);
    record('M. figure words: no price, money, revenue, ROI, customer, laptop or data center, in English, Khmer or Thai', hits.length === 0, hits.join(', '));
    const assumed = await page.evaluate(() => ({ en: [...document.querySelectorAll('#scale .l[data-l="en"]')].map((e) => e.textContent).join(' ') }));
    record('M. figure words: Simulated label, both set-ups called assumed, the assumptions named in plain words', /Simulated/.test(assumed.en) && /One node \(assumed\)/.test(assumed.en) && /Eight nodes \(assumed\)/.test(assumed.en) && /6 requests an hour for each city/.test(assumed.en) && /0\.5 hours/.test(assumed.en) && /1\.5 hours/.test(assumed.en) && /0\.75 hours/.test(assumed.en) && /4 slots/.test(assumed.en) && /invented/.test(assumed.en) && /not a job that ran/.test(assumed.en), assumed.en.slice(0, 80));
    const real = await page.evaluate(() => ({ svgText: document.querySelectorAll('#scale svg text').length, canvas: document.querySelectorAll('#scale canvas').length, labelled: document.querySelector('#scale svg').getAttribute('aria-labelledby'), live: document.getElementById('scale-say').getAttribute('aria-live'), handlers: /\son[a-z]+=/i.test(document.getElementById('scale').outerHTML), tables: document.querySelectorAll('#scale table').length }));
    record('M. figure is real text: a table, a text sentence and a text table of the line, no canvas, no drawn words, no inline handlers', real.svgText === 0 && real.canvas === 0 && real.labelled === 'scale-cap' && real.live === 'polite' && !real.handlers && real.tables === 2, JSON.stringify(real));
    // translated
    await page.click('#scale-go');
    const lang = {};
    for (const l of ['km', 'th']) {
      await page.evaluate((x) => window.__arunShell.setLang(x, false), l);
      await page.waitForTimeout(100);
      lang[l] = await page.evaluate(() => ({ h: document.getElementById('scale-h').innerText, say: document.getElementById('scale-say').textContent, go: getComputedStyle(document.querySelector('#scale .scale-t th')).display }));
    }
    record('M. figure in Khmer and Thai: heading and the spoken line are in that language', /[ក-៿]/.test(lang.km.h) && /[ក-៿]/.test(lang.km.say) && /[฀-๿]/.test(lang.th.h) && /[฀-๿]/.test(lang.th.say), `${lang.km.h.replace(/\n/g, ' ')} | ${lang.th.say}`);
    await ctx.close();
  }
  // the model has no worker and no timer: a page that is not tapped runs nothing, and the page makes no second script request
  {
    const { ctx, page } = await open();
    await page.waitForTimeout(1200);
    const runs = await page.evaluate(() => window.__scale.runs);
    record('M. figure: a page left alone for a while has run nothing', runs === 0, `runs ${runs}`);
    await ctx.close();
  }
  // the measured table: drawn only when the profile file exists; checked with a sample written here, never in site/data
  {
    const tmp = join(ROOT, 'dist/site-profile'), tmp0 = join(ROOT, 'dist/site-noprofile'), sample = join(ROOT, 'dist/profile.sample.json');
    mkdirSync(join(ROOT, 'dist'), { recursive: true });
    writeFileSync(sample, JSON.stringify({ machine: 'Test machine · 8 cores · 16 GB', date: '2026-11-30', receipt_sha256: 'abcdef0123456789abcdef0123456789', jobs: [{ id: 'river', name: 'River replay', median_ms: 12.34, trials: 5, class: 'latency' }, { id: 'tile', name: 'Tile batch', median_ms: 480, trials: 3, class: 'parallel' }], parallel: [{ workers: 1, elapsed_ms: 1000, speedup: 1 }, { workers: 4, elapsed_ms: 290, speedup: 3.45 }] }));
    for (const [d, file] of [[tmp, sample], [tmp0, join(ROOT, 'dist/none.json')]]) { rmSync(d, { recursive: true, force: true }); execFileSync('node', [join(ROOT, 'tools/site.mjs'), '--docs', d], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, ARUN_PROFILE: file } }); }
    const withP = await serveSite(tmp), without = await serveSite(tmp0);
    const grab = async (s) => { const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const page = await ctx.newPage(); await page.route('https://arun-live.nanobotco.workers.dev/**', (r) => r.abort()); await page.goto(s.origin + BASE + 'infrastructure/', { waitUntil: 'load' }); const o = await page.evaluate(() => { const p = document.getElementById('profile'); return p ? { text: p.innerText, ev: !!p.querySelector('.ev-measured'), rows: p.querySelectorAll('tbody tr').length, scale: !!document.getElementById('scale') } : { none: true, scale: !!document.getElementById('scale') }; }); if (s === withP && SHOTS) await page.locator('#profile').screenshot({ path: join(SHOTS, 'infrastructure-profile-sample-1366.png') }); await ctx.close(); return o; };
    const a = await grab(withP), b = await grab(without);
    record('M. measured table: with a profile file it is drawn, labelled Measured, with the machine line, the jobs and the workers', !a.none && a.ev && a.rows === 4 && /Measured on one laptop/.test(a.text) && /Machine: Test machine · 8 cores · 16 GB/.test(a.text) && /River replay/.test(a.text) && /12\.3/.test(a.text) && /3\.45×/.test(a.text) && a.scale, (a.text || '').slice(0, 90).replace(/\n/g, ' '));
    record('M. measured table: with no profile file nothing is drawn, and the figure is still there', b.none === true && b.scale === true);
    await withP.close(); await without.close();
    rmSync(tmp, { recursive: true, force: true }); rmSync(tmp0, { recursive: true, force: true }); rmSync(sample, { force: true });
    record('M. site/data has no sample profile file written by the tests', !existsSync(join(ROOT, 'site/data/profile.sample.json')));
  }
  // the dev harness is not published and not linked
  {
    const files = walk(DOCS).map((f) => relative(DOCS, f));
    const devFiles = files.filter((f) => /(^|\/)dev\//.test(f) || /scale\/(index|ui|worker)\./.test(f));
    const linked = [];
    for (const f of files.filter((x) => x.endsWith('.html') || x.endsWith('.xml') || x.endsWith('.txt'))) { const t = readFileSync(join(DOCS, f), 'utf8'); if (/dev\/scale|dev:scale/.test(t)) linked.push(f); }
    record('M. the dev harness (dev/scale) is not in the published folder and no published page names it', devFiles.length === 0 && linked.length === 0, devFiles.concat(linked).slice(0, 5).join(', '));
  }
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
  const st = await page.evaluate(() => ({ sel: window.__S.sel && window.__S.sel.kind, card: !document.querySelector('#card').hidden, hash: location.hash.includes('w=today') }));
  record('I. the river story link opens the city on the real day with the river card', st.sel === 'river' && st.card && st.hash, JSON.stringify(st));
  await page.goto(site.origin + BASE + 's/river/', { waitUntil: 'load' });
  await page.click('main a.btn.gold');
  await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
  await page.goBack();
  await page.waitForTimeout(500);
  record('I. Back from the city returns to the story page', (await page.evaluate(() => location.pathname)).endsWith('/s/river/'));
  await ctx.close();

  // ---------- N. the city's way out and back
  {
    const ctx = await gb.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.route(/^https:\/\/(arun-live\.nanobotco\.workers\.dev|api\.mapbox\.com)\//, (r) => r.abort());
    const up = async () => { await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 }); await page.waitForFunction(() => !window.__S.opening, null, { timeout: 20000 }); await page.waitForTimeout(400); };
    const view = () => page.evaluate(() => { const c = window.__world.ctrl; return { sel: window.__S.sel && window.__S.sel.kind, m: Math.round(window.__S.m), x: Math.round(c.target.x), y: Math.round(-c.target.z), dist: Math.round(c.dist), az: +c.az.toFixed(2), el: +c.el.toFixed(2), lang: document.documentElement.lang }; });
    const same = (a, b) => a.sel === b.sel && Math.abs(a.m - b.m) <= 1 && Math.abs(a.x - b.x) <= 3 && Math.abs(a.y - b.y) <= 3 && Math.abs(a.dist - b.dist) <= 5 && Math.abs(a.az - b.az) <= 0.01 && Math.abs(a.el - b.el) <= 0.01;
    await page.goto(site.origin + BASE + 'city/?lang=en&nocoach&noflow', { waitUntil: 'load' }); await up();
    if (!(await page.$('#brand'))) record('N. NOT RUN: the city page in this folder was published before it had a menu to the other pages (give --city DIR)', true, 'city → Observatory → Back, language both ways, source page, raised river');
    else {
      await page.evaluate(() => { window.__world.flyTo({ x: 900, y: -400, dist: 4300, az: 0.6, el: 0.8 }, 0); window.__touch.open({ kind: 'river' }); }); await page.waitForTimeout(400);
      const left = await view();
      await page.click('#brand'); await page.waitForTimeout(150);
      const menu = await page.$$eval('.menu a', (as) => as.map((a) => a.getAttribute('href')));
      record('N. the ARUN mark on the city opens a menu to Observatory, Laboratory, Infrastructure and Evidence', menu.join() === '../observatory/,../laboratory/,../infrastructure/,../evidence/', menu.join(' '));
      await Promise.all([page.waitForURL(/\/arun\/observatory\/$/), page.click('.menu a[href="../observatory/"]')]);
      await page.waitForTimeout(300);
      const obs = await page.evaluate(() => { const a = document.querySelector('.page-head .back'); return { from: document.documentElement.getAttribute('data-from-city'), shown: a && getComputedStyle(a).display !== 'none', href: a && a.getAttribute('href'), h: a && a.getBoundingClientRect().height }; });
      record('N. the Observatory then shows “Back to the city” carrying the view', obs.from === '1' && obs.shown && /city\/\?lang=en#v=1&.*k=river/.test(obs.href || ''), obs.href || '');
      await Promise.all([page.waitForURL(/\/arun\/city\//), page.click('.page-head .back')]); await up();
      const viaLink = await view();
      record('N. “Back to the city” reopens the same card, minute and camera', same(left, viaLink), JSON.stringify(viaLink));
      // the browser's own Back, from the city to the Observatory and back
      await page.click('#brand'); await page.waitForTimeout(150);
      await Promise.all([page.waitForURL(/\/arun\/evidence\/$/), page.click('.menu a[href="../evidence/"]')]);
      await page.goBack(); await up();
      record('N. the browser’s Back reopens the same card, minute and camera', same(left, await view()), JSON.stringify(await view()));
      // language: picked on the city, it is the Observatory's; picked on the Observatory, it is the city's
      await page.click('#lang'); await page.waitForTimeout(120); await page.click('.menu button:nth-child(3)'); await page.waitForTimeout(200);
      await page.click('#brand'); await page.waitForTimeout(150);
      await Promise.all([page.waitForURL(/\/arun\/observatory\/$/), page.click('.menu a[href="../observatory/"]')]); await page.waitForTimeout(300);
      const obsLang = await page.evaluate(() => document.documentElement.lang);
      await page.evaluate(() => window.__arunShell.setLang('km', true)); await page.waitForTimeout(150);
      await Promise.all([page.waitForURL(/\/arun\/city\//), page.click('.page-head .back')]); await up();
      const cityLang = (await view()).lang;
      record('N. Thai picked on the city is Thai on the Observatory; Khmer picked there is Khmer back on the city', obsLang === 'th' && cityLang === 'km', `${obsLang} → ${cityLang}`);
      // a reading's source on the Evidence page
      await page.evaluate(() => window.__touch.open({ kind: 'river' })); await page.waitForTimeout(300);
      await page.click('#card-body button.ev[data-ev="rv-now"]'); await page.waitForTimeout(150);
      await Promise.all([page.waitForURL(/\/arun\/evidence\/#src-dhrw$/), page.click('#card-body .ev-box .ev-about')]); await page.waitForTimeout(1600);      // the page scrolls to it smoothly
      const src = await page.evaluate(() => { const e = document.querySelector('#src-dhrw'); return e ? { top: Math.round(e.getBoundingClientRect().top), text: e.innerText.slice(0, 40) } : null; });
      record('N. a reading’s “About this source” lands on that source on the Evidence page, in view', !!src && src.top >= -4 && src.top < 600 && /DHRW/.test(src.text), src ? `${src.text} · ${src.top} px from the top` : 'no #src-dhrw');
      // the front door's what-if opens the river already raised
      await page.goto(site.origin + BASE + '?lang=en', { waitUntil: 'load' });
      const fut = await page.evaluate(() => document.querySelector('a[data-story="futures"]').getAttribute('href'));
      await page.goto(new URL(fut, site.origin + BASE).href, { waitUntil: 'load' }); await up();
      const risen = await page.evaluate(() => ({ rise: window.__S.rise, sel: window.__S.sel && window.__S.sel.kind, whatif: !!document.querySelector('#card-body button.ev-whatif'), out: document.querySelector('#rise-o') && document.querySelector('#rise-o').textContent }));
      record('N. the front door’s “what if the river rose” opens the river raised, labelled What if', /rise=9/.test(fut) && risen.rise === 9 && risen.sel === 'water' && risen.whatif, JSON.stringify(risen));
      record('N. no page errors on the way', errs.length === 0, errs[0] || '');
    }
    await ctx.close();
  }
  await gb.close();
}

await browser.close();
await site.close();
const pass = results.filter((r) => r.ok).length;
mkdirSync(join(ROOT, 'test/results'), { recursive: true });
writeFileSync(join(ROOT, 'test/results/site.json'), JSON.stringify({ browser: version, docs: relative(ROOT, DOCS), results }, null, 2) + '\n');
console.log(`${pass} passed, ${results.length - pass} failed · ${version}`);
process.exit(pass === results.length ? 0 : 1);
