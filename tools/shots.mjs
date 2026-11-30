// Screenshots of a docs folder served under /arun/, at phone and desktop sizes.
// node tools/shots.mjs <docs dir> <out dir> <name=path[#hash]>...
import { serveSite } from './serve-site.mjs';
import { launch } from '../test/browser/browser.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [docs, out, ...items] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const site = await serveSite(docs);
const { browser } = await launch();
const SIZES = [['phone', 390, 844, true], ['desktop', 1366, 820, false]];
for (const item of items) {
  const cut = item.indexOf('='), name = cut < 0 ? item : item.slice(0, cut), path = cut < 0 ? '' : item.slice(cut + 1);
  for (const [label, width, height, mobile] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, colorScheme: 'dark', locale: 'en-US' });
    const page = await ctx.newPage();
    await page.goto(site.url + path, { waitUntil: 'load' }).catch((e) => console.log('goto', item, e.message));
    await page.waitForTimeout(/city|phnom/.test(path) ? 9000 : 2500);
    await page.screenshot({ path: join(out, `${name}-${label}.png`), fullPage: process.env.FULL === '1' });
    await ctx.close();
    console.log(`${name}-${label}.png`);
  }
}
await browser.close();
await site.close();
