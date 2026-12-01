// Before and after, at phone size, as two recordings: node test/touch-demo-horizon.mjs before <built file> | after [built file]
// before: a first visit to the page as published on 30 Nov (the opening, the tour's turn, What if as a jump to another page)
// after: the same first visit on this build (nothing moves by itself), What if as a card, the loom, a storm on a loop, back
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync } from 'node:fs';
const which = process.argv[2] || 'after';
process.env.ARUN_MOTION = 'default'; process.env.ARUN_MODE = 'today'; if (process.argv[3]) process.env.ARUN_FILE = process.argv[3];
const { serve, EXE } = await import('./touch-sizes.mjs');
const out = 'test/results/touch/horizon/video'; mkdirSync(out, { recursive: true });
const srv = serve(); const base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const page = await ctx.newPage(); const wait = ms => page.waitForTimeout(ms);
const ready = () => page.waitForFunction(() => (window.__ready && window.__ready.full) || window.__error, null, { timeout: 60000 });
const tap = async sel => { const b = await (await page.waitForSelector(sel)).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
await page.goto(base + '?lang=en&noflow=1'); await ready();
if (which === 'before') {
  await wait(9500);                        // the opening: the camera rises and turns over 7.6 s
  await tap('#coach-next'); await wait(8500);   // "Twist two fingers": the page turns the city once by itself
  await tap('#coach-next'); await wait(3500);   // the river: the camera flies to the gauge
  await Promise.all([page.waitForNavigation(), tap('#mode')]); await ready(); await wait(7000);   // What if: another page, another day, the tour again
} else {
  await wait(5000);                        // nothing moves
  await tap('#coach-next'); await wait(3000); await tap('#coach-next'); await wait(3000);
  await tap('#coach-x'); await page.evaluate(() => __touch.close()); await wait(800);
  await tap('#mode'); await wait(3500);    // What if: a card, same camera, same minute
  await page.evaluate(() => document.querySelector('#wi-loom-h').scrollIntoView({ behavior: 'smooth', block: 'start' })); await wait(2500);
  const lead = async v => { await page.evaluate(v => { const e = document.querySelector('#wi-lead'); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(450); };
  for (const v of [7, 8, 9, 10, 11, 12, 10, 8, 6, 4, 2, 0, 0, 2, 4, 6]) await lead(v);
  await wait(1200);
  await page.evaluate(() => document.querySelector('#wi-play').scrollIntoView({ behavior: 'smooth', block: 'center' })); await wait(900);
  await tap('#wi-play'); await page.evaluate(() => document.querySelector('#wi-cv').scrollIntoView({ behavior: 'smooth', block: 'center' })); await wait(6500);
  await page.evaluate(() => { __touch.whatIf().stop(); __touch.whatIf().state = { late: 12, lead: 6 }; document.querySelector('#card').scrollTo({ top: 0, behavior: 'smooth' }); }); await wait(1800);
  await Promise.all([page.waitForNavigation(), tap('.wi-row[data-i="0"]')]); await ready(); await wait(15000);   // the storm, same camera, on a loop
  await Promise.all([page.waitForNavigation(), tap('#mode')]); await ready(); await wait(3500);                  // one press back
}
const v = page.video(); await ctx.close(); renameSync(await v.path(), `${out}/${which}.webm`);
console.log('saved', `${out}/${which}.webm`);
await browser.close(); srv.close();
