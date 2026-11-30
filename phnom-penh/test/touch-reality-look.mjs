// Frames of the river card and the evidence behind its tags: node test/touch-reality-look.mjs [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/reality'; mkdirSync(out, { recursive: true });
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
async function open(vp, q, touch = true) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch && vp.width < 900 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route('**/arun-live.nanobotco.workers.dev/**', r => r.fulfill({ status: 404, body: 'not found' }));
  await page.goto(base + q);
  await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForFunction(() => { const b = document.getElementById('boot'); return !b || getComputedStyle(b).opacity === '0' || b.hidden; }, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(900);
  return { ctx, page };
}
const phone = { width: 390, height: 844 };
{
  const { ctx, page } = await open(phone, '?lang=en&nocoach');
  await page.screenshot({ path: `${out}/01-map.png` });
  await page.evaluate(() => __touch.open({ kind: 'river' })); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/02-river.png` });
  // the card is taller than the phone: one frame per screenful
  const full = async name => { await page.evaluate(() => __touch.river().draw()); const h = await page.evaluate(() => { const c = document.getElementById('card'); return [c.scrollHeight, c.clientHeight]; }); let i = 0; for (let y = 0; y < h[0] - 40; y += h[1] - 60) { await page.evaluate(v => { document.getElementById('card').scrollTop = v; }, y); await page.waitForTimeout(120); await page.screenshot({ path: `${out}/${name.replace('.png', '-' + (++i) + '.png')}` }); } await page.evaluate(() => { document.getElementById('card').scrollTop = 0; }); };
  await full('03-river-card.png');
  await page.evaluate(() => { __touch.river().day = '2026-12-03'; }); await full('04-river-dec3.png');
  await page.evaluate(() => { __touch.river().day = '2026-10-20'; }); await full('05-river-oct20.png');
  await page.evaluate(() => { __touch.river().day = '2026-11-30'; document.querySelector('[data-ev="rv-now"]').click(); document.querySelector('.ev-more summary').click(); }); await full('06-evidence.png');
  await ctx.close();
}
for (const l of ['km', 'th']) { const { ctx, page } = await open(phone, `?lang=${l}&nocoach&open=river`); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/07-river-${l}.png` }); await ctx.close(); }
{ const { ctx, page } = await open({ width: 1366, height: 768 }, '?lang=en&nocoach&open=river', false); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/08-wide.png` }); await ctx.close(); }
{ const { ctx, page } = await open(phone, '?lang=en&nocoach&open=water'); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/09-water.png` }); await ctx.close(); }
console.log(errs.length ? 'errors:\n' + errs.join('\n') : 'no page errors');
await browser.close(); srv.close();
