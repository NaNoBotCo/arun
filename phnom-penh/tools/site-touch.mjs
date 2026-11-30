// The test build as a published page: node tools/site-touch.mjs <docs dir> [path]   e.g. ../../arun-publish/docs city
// Copies dist/arun-touch.html with share tags, and makes card.jpg (1200 × 630) from the page itself.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
// Another city's page, from its pack: node tools/site-touch.mjs <docs dir> city/<id> --city <id>
//   (after node tools/build-touch.mjs --city <id>). It takes its name, its river gauge and its gaps from the pack.
const args = process.argv.slice(2), ci = args.indexOf('--city'), CITY_ID = ci >= 0 ? args[ci + 1] : null;
if (ci >= 0) args.splice(ci, 2);
const [docs, path = 'city'] = args;
const PACK = CITY_ID ? JSON.parse(readFileSync(new URL(`../cities/${CITY_ID}/city.json`, import.meta.url), 'utf8')) : null;
const NAME = PACK ? (PACK.names || PACK.name).en : 'Phnom Penh';
const DATA_DIR = CITY_ID ? `../cities/${CITY_ID}/data/` : '../data/', DIST = CITY_ID ? `../dist/arun-${CITY_ID}.html` : '../dist/arun-touch.html';
const url = `https://nanobotco.github.io/arun/${path}/`;
const title = PACK ? `ARUN · ${NAME}, ready for tomorrow` : 'ARUN · Phnom Penh, ready for tomorrow';
const descPP = 'Phnom Penh as it is now, on the real map, for a phone, a laptop or a wall: the river as Cambodia\'s river office measures it, air from sensors and a forecast, rain from a weather model, live traffic from Mapbox, building shadows that turn with the sun, a 360° street photo at each corner. Tap a building for the places inside it, a street for its shade. A simulated storm waits behind "What if". English, Khmer, Thai.';
const gaugeName = PACK && PACK.gauge ? (PACK.gauge.name.en || PACK.gauge.name) : null;
const desc = PACK ? `${NAME} on the mapped city, made by the engine behind ARUN's Phnom Penh page from ${NAME}'s own data: buildings, streets, ground heights, the satellite water record${gaugeName ? `, and the river at ${gaugeName} as Cambodia's river office publishes it` : ''}. A simulated storm waits behind What if. Its build record lists what is missing.` : descPP;
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const tags = `<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="NaNoBotCo">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${url}card.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(PACK ? `${NAME} in 3D from above, with the words A city ready for tomorrow` : 'Phnom Penh in 3D from above, its rivers meeting at Chaktomuk, with the words A city ready for tomorrow')}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${url}card.jpg">`;
const html = readFileSync(new URL(DIST, import.meta.url), 'utf8').replace(/(<title>[^<]*<\/title>)/, `$1\n${tags}`);
mkdirSync(`${docs}/${path}`, { recursive: true });
writeFileSync(`${docs}/${path}/index.html`, html);
// beside the page: the 360° street photos now and then, the landmark photos, and the per-block places and street names
// a tap reads (tools/make-things.mjs). A city without one of them has no such folder.
for (const [src, dst, ext] of [['panos', 'pano', '.jpg'], ['panos-old', 'pano-then', '.jpg'], ['photos', 'photo', '.webp'], ['things', 'things', '.json']]) {
  const from = new URL(DATA_DIR + src + '/', import.meta.url);
  if (!existsSync(from)) continue;
  const list = readdirSync(from).filter(f => f.endsWith(ext)); if (!list.length) continue;
  mkdirSync(`${docs}/${path}/${dst}`, { recursive: true });
  for (const f of list) copyFileSync(new URL(DATA_DIR + src + '/' + f, import.meta.url), `${docs}/${path}/${dst}/${f}`);
}
const srv = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(0);  // the card needs no photos
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`http://localhost:${srv.address().port}/?shot&nocoach&lang=en`);
await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 30000 });
await page.addStyleTag({ content: '#chips,#timebar,#rail,#lang,#alerts,#panel,#steps,.lbl.gauge{display:none!important} #title{top:40%!important} #title span{font-size:64px!important;max-width:900px!important}' });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${docs}/${path}/card.jpg`, type: 'jpeg', quality: 86 });
await browser.close(); srv.close();
console.log(`${docs}/${path}/index.html`, (html.length / 1048576).toFixed(2), 'MB + card.jpg');
