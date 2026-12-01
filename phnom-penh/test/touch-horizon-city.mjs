// The Water card in a city with no river gauge (Siem Reap): rain stays, the river part says there is no gauge, nothing is made up.
// node test/touch-horizon-city.mjs   (needs node tools/build-touch.mjs --city siem-reap first)
import { chromium } from 'playwright-core';
process.env.ARUN_MOTION = 'default'; process.env.ARUN_MODE = 'today'; process.env.ARUN_FILE = 'dist/arun-siem-reap.html';
const { serve, EXE } = await import('./touch-sizes.mjs');
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto(base + '?lang=en&noflow=1&nocoach=1'); await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 }); await page.waitForTimeout(600);
let fail = 0; const check = (n, ok, note = '') => { if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', n, note); };
const chip = await page.evaluate(() => document.querySelector('#c-water').textContent);
check('no gauge: the Water reading shows rain alone, with no river level', /(Dry|mm)/.test(chip) && !/\d m\b/.test(chip), chip);
await page.evaluate(() => __touch.open({ kind: 'river' })); await page.waitForTimeout(500);
const c = await page.evaluate(() => ({ row: document.querySelector('#river-v').textContent, none: (document.querySelector('#rv-none') || {}).textContent || '', rise: !!document.querySelector('#rise'), riseNone: (document.querySelector('#rise-none') || {}).textContent || '', rain: !!document.querySelector('#sec-rain #tr2-chart'), rainRow: document.querySelector('#wt-rain').textContent, rvTag: document.querySelector('#wt-river-t').textContent }));
check('no gauge: the river row and the river part say there is none, with no number and no tag', /No gauge/.test(c.row) && !/\d/.test(c.row) && c.none.length > 10 && c.rvTag === '', `${c.row} | ${c.none}`);
check('no gauge: no river-rise ruler, and a line saying why', !c.rise && /no river gauge/.test(c.riseNone), c.riseNone);
check('no gauge: rain is still there, hour by hour', c.rain && /mm this hour|·/.test(c.rainRow), c.rainRow);
await page.evaluate(() => __touch.open({ kind: 'whatif' })); await page.waitForTimeout(400);
const rows = await page.evaluate(() => [...document.querySelectorAll('.wi-row b')].map(b => b.textContent));
check('no gauge: What if does not offer "The river rises"', !rows.includes('The river rises') && rows.includes('A storm crosses the city'), rows.join(' | '));
check('no page errors', errs.length === 0, errs.join(' | '));
await page.screenshot({ path: 'test/results/touch/horizon/b-water-no-gauge.png' });
console.log(fail ? `${fail} failed` : 'all ok'); await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
