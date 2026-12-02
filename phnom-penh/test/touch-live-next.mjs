// The published page, checked where it lives: node test/touch-live-next.mjs [url] [docsDir]
// Same bytes as the publish copy, starts on a phone and a laptop with no errors, the street photo loads.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EXE } from './touch-sizes.mjs';
const url = process.argv[2] || 'https://nanobotco.github.io/arun/city/', docs = process.argv[3] || '../../arun-publish/docs/city';
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const R = []; const check = (name, ok, note = '') => { R.push(ok); console.log(ok ? 'ok  ' : 'FAIL', name, note); };
for (const f of ['index.html', 'card.jpg', 'pano/J-01.jpg']) {
  const live = Buffer.from(await (await fetch(url + (f === 'index.html' ? '' : f), { cache: 'no-store' })).arrayBuffer()), local = readFileSync(`${docs}/${f}`);
  check(`live ${f} is the publish copy`, sha(live) === sha(local), `${live.length} bytes, ${sha(live)}`);
}
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const s of [{ id: 'phone', w: 390, h: 844, touch: true }, { id: 'laptop', w: 1366, h: 768, touch: false }]) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.touch ? 2 : 1, hasTouch: s.touch, isMobile: s.touch });
  const page = await ctx.newPage(); const errs = [], outside = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('request', q => { const h = new URL(q.url()).host; if (h !== new URL(url).host && !q.url().startsWith('data:') && !q.url().startsWith('blob:')) outside.push(h); });
  const t0 = Date.now(); await page.goto(url + '?lang=en'); await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 90000 });
  // 1 Dec: a first visit opens still, with the title for a moment and the tour offered; the sunrise opening is part of
  // "Camera moves by itself" (checked below with ?motion=cine)
  const r = await page.evaluate(() => ({ ready: window.__ready && window.__ready.ms, err: window.__error || null, opening: window.__S && __S.opening, cine: __ready.cine, tour: __S.tour, title: !document.getElementById('title').classList.contains('gone'), mode: __touch.mode() }));
  check(`${s.id}: starts still, with the title and the tour offered`, !r.err && !r.opening && !r.cine && r.tour && r.title && r.mode === (s.w >= 900 ? 'wide' : 'tall'), `ready in ${r.ready} ms (page in ${Date.now() - t0} ms), ${r.mode}`);
  { const p2 = await ctx.newPage(); await p2.goto(url + '?lang=en&motion=cine'); await p2.waitForFunction(() => window.__ready || window.__error, null, { timeout: 90000 });
    const o = await p2.evaluate(() => ({ opening: __S.opening, cine: __ready.cine })); await p2.evaluate(() => localStorage.removeItem('arun.motion')); await p2.close();
    check(`${s.id}: with the camera moving by itself, day breaks`, o.opening && o.cine, JSON.stringify(o)); }
  await page.waitForFunction(() => !__S.opening, null, { timeout: 20000 }); await page.waitForTimeout(800);
  const ok = await page.evaluate(() => __touch.dive(0)); const landed = await page.waitForFunction(() => { const d = __dive.state(); return d.phase === 'open' && d.loaded; }, null, { timeout: 20000 }).then(() => true, () => false);
  check(`${s.id}: the street photo loads from the site`, ok && landed);
  await page.screenshot({ path: `test/results/touch/live-${s.id}.png` });
  check(`${s.id}: no errors; at start the page asks its own live route and Mapbox for traffic, nothing else outside`, errs.length === 0 && outside.every(h => h === 'arun-live.nanobotco.workers.dev' || h === 'api.mapbox.com'), JSON.stringify({ errs: errs.slice(0, 3), outside: [...new Set(outside)] }));
  await ctx.close();
}
await browser.close();
console.log(`${R.filter(Boolean).length}/${R.length}`);
