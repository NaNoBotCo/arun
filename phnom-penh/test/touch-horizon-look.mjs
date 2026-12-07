// Pictures of the 1 Dec pass at phone and laptop sizes: node test/touch-horizon-look.mjs [outDir]
import { GPU_ARGS } from '../tools/chromium.mjs';
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
process.env.ARUN_MOTION = 'default'; process.env.ARUN_MODE = 'today';
const { serve, EXE } = await import('./touch-sizes.mjs');
const out = process.argv[2] || 'test/results/touch/horizon/look'; mkdirSync(out, { recursive: true });
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: GPU_ARGS });
const errs = [];
async function open(vp, q, touch = true) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch && vp.width < 900 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(base + q); await page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
  await page.waitForTimeout(900); return { ctx, page };
}
const P = { width: 390, height: 844 }, L = { width: 1366, height: 768 };
const lang = process.argv[3] || 'en';
{ const { ctx, page } = await open(P, `?lang=${lang}&noflow=1`); await page.screenshot({ path: `${out}/1-open-${lang}.png` });
  await page.click('#coach-x'); await page.click('#modes [data-mode="sim"]'); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/2-whatif-${lang}.png` });
  await page.evaluate(() => { document.querySelector('#card').scrollTop = document.querySelector('#wi-loom-h').offsetTop - 8; }); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/3-loom-${lang}.png` });
  await page.evaluate(() => __touch.whatIf().state = { late: 18, lead: 0 }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/4-loom-nolead-${lang}.png` });
  await page.evaluate(() => __touch.open({ kind: 'water' })); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/5-water-${lang}.png` });
  await page.evaluate(() => __touch.open({ kind: 'river' })); await page.waitForTimeout(900); await page.screenshot({ path: `${out}/6-water-river-${lang}.png` });
  await ctx.close(); }
{ const { ctx, page } = await open(L, `?lang=${lang}&noflow=1&nocoach=1`, false); await page.click('#modes [data-mode="sim"]'); await page.waitForTimeout(600); await page.screenshot({ path: `${out}/7-wide-whatif-${lang}.png` });
  await ctx.close(); }
{ const { ctx, page } = await open(P, `?lang=${lang}&what=storm&nocoach=1#v=1&m=40&lp=40,104&w=storm`); await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/8-storm-loop-${lang}.png` });
  await page.evaluate(() => __touch.open({ kind: 'water' })); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/9-storm-water-${lang}.png` }); await ctx.close(); }
console.log('errors', errs.length, errs.slice(0, 6));
await browser.close(); srv.close();
