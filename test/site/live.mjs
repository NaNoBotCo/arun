// After a publish: the live site against docs/, over the real network, on the real address.
// node test/site/live.mjs            writes test/results/site-live.json
// The published address is the only one the project's feed answers, so this is where the live river,
// air and satellite checks are seen working, not stood in for.
import { launchChromium } from '../../tools/chromium.mjs';
import { ROUTES, STORIES, SITE } from '../../site/routes.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LIVE = SITE.origin + SITE.base;
const results = [];
const record = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const sha = (b) => createHash('sha256').update(b).digest('hex');

// 1. the files served are the files in docs/
{
  const files = ['index.html', 'observatory/index.html', 'laboratory/index.html', 'infrastructure/index.html', 'evidence/index.html', 'city/index.html', 'phnom-penh/index.html', 'resilience/index.html', '404.html', 'sitemap.xml', 'llms.txt', 'card.jpg', 'assets/hero-tall.jpg', ...STORIES.map((s) => `s/${s.id}/index.html`)];
  const bad = [];
  for (const f of files) {
    const r = await fetch(LIVE + f + '?t=' + Date.now(), { cache: 'no-store' });
    const got = Buffer.from(await r.arrayBuffer());
    if (r.status !== 200 || sha(got) !== sha(readFileSync(join(ROOT, 'docs', f)))) bad.push(`${f} (${r.status}, ${got.length} bytes)`);
  }
  record(`live files equal docs/ (${files.length} checked)`, bad.length === 0, bad.join(', '));
  const nf = await fetch(LIVE + 'no/such/page/');
  record('a path that does not exist gets the not-found page', nf.status === 404 && (await nf.text()).includes(`href="${SITE.base}city/"`));
}

const { browser, version } = await launchChromium();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push(e.message));
const outside = new Set();
page.on('request', (r) => { const h = new URL(r.url()).host; if (h && h !== 'nanobotco.github.io') outside.add(h); });

// 2. the front door, with the real feed
await page.goto(LIVE, { waitUntil: 'load' });
await page.waitForFunction(() => { const e = document.querySelector('[data-live="river"]'); return e && e.dataset.state && e.dataset.state !== 'wait'; }, null, { timeout: 20000 }).catch(() => {});
const door = await page.evaluate(() => ({ state: document.querySelector('[data-live="river"]').dataset.state, line: document.querySelector('[data-live="river"]').innerText, level: document.querySelector('[data-river="level"]').innerText, ev: document.querySelector('[data-river="ev"]').className, cta: document.querySelector('#cta').getAttribute('href'), ctaBottom: document.querySelector('#cta').getBoundingClientRect().bottom, vh: innerHeight }));
record('front door: the river line is answered by the live feed, and the button into the city is on the first screen', (door.state === 'ok' || door.state === 'old') && /^\d+\.\d\d$/.test(door.level) && door.ctaBottom <= door.vh && door.cta.includes('city/'), JSON.stringify(door));

// 3. an older address
await page.goto(LIVE + '#e02', { waitUntil: 'load' });
await page.waitForFunction(() => location.pathname.endsWith('/laboratory/') && location.hash === '#e02', null, { timeout: 10000 }).catch(() => {});
await page.waitForSelector('.ex[data-ex="E02"]', { timeout: 15000 }).catch(() => {});
record('an older address, /arun/#e02, opens the exhibit in the Laboratory', (await page.evaluate(() => location.pathname + location.hash)) === SITE.base + 'laboratory/#e02' && (await page.locator('.ex[data-ex="E02"]').count()) === 1);
await page.goto(LIVE + '#tour', { waitUntil: 'load' });
await page.waitForFunction(() => location.pathname.endsWith('/laboratory/'), null, { timeout: 10000 }).catch(() => {});
record('/arun/#tour opens the tour', (await page.evaluate(() => location.pathname + location.hash)) === SITE.base + 'laboratory/#tour');

// 4. the Observatory: live feeds, the toy, rain and clouds from NASA
await page.goto(LIVE + 'observatory/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__rain && window.__rain.state('rain') !== 'wait' && document.querySelector('[data-live="now"][data-part="air"]').dataset.state !== 'wait', null, { timeout: 40000 }).catch(() => {});
const obs = await page.evaluate(() => ({ river: document.querySelector('[data-live="river"]').dataset.state, air: document.querySelector('[data-live="now"][data-part="air"]').innerText, wx: document.querySelector('[data-live="now"][data-part="wx"]').innerText, rain: window.__rain.state('rain'), frames: window.__rain.frames('rain').length, note: document.querySelector('.rain-note').innerText }));
record('Observatory: river, air and weather are answered live; NASA’s rain frames load', (obs.river === 'ok' || obs.river === 'old') && !/did not answer/.test(obs.air + obs.wx) && obs.rain === 'ok' && obs.frames >= 4, JSON.stringify(obs));
await page.click('.rain-kind button[data-kind="clouds"]');
await page.waitForFunction(() => window.__rain.state('clouds') !== 'wait', null, { timeout: 40000 }).catch(() => {});
const cl = await page.evaluate(() => ({ state: window.__rain.state('clouds'), frames: window.__rain.frames('clouds').length, note: document.querySelector('.rain-note').innerText }));
record('Observatory: cloud frames load', cl.state === 'ok' && cl.frames >= 3, JSON.stringify(cl));
await page.click('#rt-start');
await page.click('.rt-show');
record('Observatory: the river toy plays', (await page.locator('.rt-out li').count()) === 4);
record('platform pages asked only the project’s feed and NASA’s map service beyond this site', [...outside].every((h) => ['arun-live.nanobotco.workers.dev', 'gibs.earthdata.nasa.gov'].includes(h)), [...outside].join(', '));
await ctx.close();
await browser.close();

// 5. the city page from the front door's own link
{
  const { browser: gb } = await launchChromium({ gpu: true });
  const c2 = await gb.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const p2 = await c2.newPage();
  const e2 = [];
  p2.on('pageerror', (e) => e2.push(e.message));
  await p2.goto(LIVE + '?lang=km', { waitUntil: 'load' });
  await p2.click('#cta');
  await p2.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 90000 }).catch(() => {});
  record('the button on the front door opens the city page, in Khmer', (await p2.evaluate(() => location.pathname)) === SITE.base + 'city/' && (await p2.evaluate(() => document.documentElement.lang)) === 'km' && (await p2.evaluate(() => !!(window.__ready && window.__ready.full))) && e2.length === 0, e2[0] || '');
  await p2.goBack();
  await p2.waitForTimeout(800);
  record('Back from the city returns to the front door', (await p2.evaluate(() => location.pathname)) === SITE.base);
  await gb.close();
}

record('no page errors on the platform pages', errs.length === 0, errs.slice(0, 2).join(' | '));
const pass = results.filter((r) => r.ok).length;
writeFileSync(join(ROOT, 'test/results/site-live.json'), JSON.stringify({ at: new Date().toISOString(), live: LIVE, browser: version, results }, null, 2) + '\n');
console.log(`${pass} passed, ${results.length - pass} failed · live ${LIVE}`);
process.exit(pass === results.length ? 0 : 1);
