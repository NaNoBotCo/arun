// The draft as one offline HTML file: node tools/build-touch.mjs [--out dist/arun-touch.html]
// A city page: node tools/build-touch.mjs --city <id> builds dist/arun-<id>.html from cities/<id>/city.json and cities/<id>/data/ (and the folder dist/arun-<id>/ with the page, things/ and pano/ beside it).
// Same map data as the Phnom Penh demo (streets, buildings, terrain, landmarks), plus the cached world
// (junction sites and their rain warnings from the nowcast kernel, src/touch/fixture.js). No photos.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { makeFixture } from '../src/touch/fixture.js';
import { cityArg, paths, pagePart, sha256 } from './city-lib.mjs';
import { join } from 'node:path';
import { copyFileSync, readdirSync } from 'node:fs';
const R = p => new URL('../' + p, import.meta.url);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CITY = cityArg(), CP = paths(CITY);
const out = arg('--out', CITY ? `dist/arun-${CITY}.html` : 'dist/arun-touch.html');
const DP = p => join(CP.data, p), hasD = p => existsSync(DP(p)), rdD = p => JSON.parse(readFileSync(DP(p)));   // this city's data folder (data/ for Phnom Penh)
const t0 = Date.now();
// until src/touch/street.js exists, --stub-street points the build at a stand-in
const stub = arg('--stub-street', null);
const streetPlugin = { name: 'street', setup(b) { b.onResolve({ filter: /^\.\/street\.js$/ }, a => (!existsSync(fileURLToPath(R('src/touch/street.js'))) && stub ? { path: stub } : undefined)); } };
const js = (await build({ entryPoints: [fileURLToPath(R('src/touch/main.js'))], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none', plugins: [streetPlugin] })).outputFiles[0].text;
const css = readFileSync(R('src/touch/touch.css'), 'utf8') + readFileSync(R('src/touch/dive.css'), 'utf8') + readFileSync(R('src/touch/region.css'), 'utf8');
const font = f => readFileSync(R(`data/fonts/${f}.woff2`)).toString('base64');
const KM = 'U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC', TH = 'U+0E01-0E5B, U+200C-200D, U+25CC';
const fonts = `
@font-face{font-family:'Kantumruy Pro';font-weight:300 700;font-display:swap;src:url(data:font/woff2;base64,${font('KantumruyPro-400-latin')}) format('woff2')}
@font-face{font-family:'Kantumruy Pro';font-weight:300 700;font-display:swap;src:url(data:font/woff2;base64,${font('KantumruyPro-400-khmer')}) format('woff2');unicode-range:${KM}}
@font-face{font-family:'Noto Sans Thai';font-weight:300 700;font-display:swap;src:url(data:font/woff2;base64,${font('NotoSansThai-400-thai')}) format('woff2');unicode-range:${TH}}`;
const MBF = `${process.env.HOME}/.tokens/MAPBOX_TOKEN`;
// --live-token: the public token the live page already carries, so a release build needs no Mapbox account
const LIVE = 'https://nanobotco.github.io/arun/city/';
const liveToken = async () => {
  const r = await fetch(LIVE), m = r.ok && (await r.text()).match(/pk\.[\w-]+\.[\w-]+/);
  if (!m) { console.error(`no Mapbox token found in ${LIVE} (HTTP ${r.status}); set ARUN_MAPBOX_TOKEN`); process.exit(2); }
  return m[0];
};
const MBT = process.argv.includes('--live-token') ? await liveToken()
  : process.env.ARUN_NO_MAPBOX ? '' : (process.env.ARUN_MAPBOX_TOKEN || (existsSync(MBF) ? readFileSync(MBF, 'utf8').trim() : ''));
if (MBT && !MBT.startsWith('pk.')) { console.error('MAPBOX token must be a public pk. token'); process.exit(2); }
const landmarks = (hasD('landmarks.json') ? rdD('landmarks.json') : []).map(({ id, lat, lng, en, km, th, t_en, t_km, t_th }) => ({ id, lat, lng, en, km, th, t_en, t_km, t_th }));
const geoJ = rdD('geo.json');
const tf = Date.now();
const fixture = makeFixture(geoJ);
console.log('cached world', fixture.junctions.length, 'junctions', Date.now() - tf, 'ms');
// the city pack's page-facing part; a city with no landmark labels set shows its first eight landmarks
const pack = CITY ? CP.pack : null, city = pack ? pagePart(pack) : null;
if (city && !city.labels.length) city.labels = landmarks.slice(0, 8).map(l => l.id);
if (city && city.anchor && !landmarks.some(l => l.id === city.anchor)) city.anchor = null;
if (city && !city.anchor && city.labels.length) city.anchor = city.labels[0];
const data = {
  built: new Date().toISOString(), draft: 'touch', fixture, ...(city ? { city } : {}),
  geo: geoJ,
  terrain: rdD('terrain.json'),
  buildings: gzipSync(readFileSync(DP('buildings.bin')), { level: 9 }).toString('base64'),
  landmarks,
  // real: 360° street photos at the junctions (Mapillary, CC BY-SA 4.0; files served beside the page as pano/J-xx.jpg) and OpenStreetMap traffic lights
  panos: hasD('panos.json') ? rdD('panos.json') : null,
  signals: hasD('signals.json') ? rdD('signals.json') : null,
  // real: places and bus lines (OpenStreetMap, ODbL), people per flood cell (Meta 2020, CC BY 4.0), landmark photos and Wikipedia links, older 360° photos
  places: hasD('places.json') ? rdD('places.json') : null,
  buses: hasD('buses.json') ? rdD('buses.json') : null,
  pop: hasD('pop.json') ? rdD('pop.json') : null,
  photos: hasD('photos.json') ? rdD('photos.json') : null,
  wiki: hasD('landmarks-wiki.json') ? rdD('landmarks-wiki.json') : null,
  // which blocks have places and names to fetch, and the kinds of place (tools/make-things.mjs); the block files sit beside the page
  things: hasD('things.json') ? rdD('things.json') : null,
  // the weather and air models' hours and the sensors, as fetched at build time (tools/fetch-today.mjs); the page asks the live route for newer
  today: hasD('today.json') ? rdD('today.json') : null,
  // the river as DHRW publishes it: bulletins, the Chaktomuk cross-section and hydrograph (tools/fetch-dhrw.mjs)
  river: hasD('river.json') ? rdD('river.json') : null,
  panosOld: hasD('panos-old.json') ? rdD('panos-old.json') : null,
  // the region view: where each city pack is, what was built there and how long it took, and the rivers (tools/city-build.mjs)
  region: existsSync(R('data/region.json')) ? JSON.parse(readFileSync(R('data/region.json'))) : null,
  // real: drive times asked of Mapbox when a person taps (public pk. token; ARUN_NO_MAPBOX=1 leaves it out)
  mapbox: MBT ? { token: MBT, logo: readFileSync(R('data/mapbox-logo.svg'), 'utf8') } : null,
};
// the data in pieces, each followed by one line that raises the loader's sun: on a slow connection the
// page shows how much of itself has arrived
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const PIECES = 16; let tags = '', at = 0;
for (let i = 1; i <= PIECES; i++) {
  let to = i === PIECES ? json.length : Math.round(json.length * i / PIECES);
  while (to < json.length && (json.charCodeAt(to) & 0xfc00) === 0xdc00) to++;   // not inside a surrogate pair
  tags += `<script type="application/json" class="arun-data">${json.slice(at, to)}</script><script>__boot.set(${(0.05 + 0.5 * i / PIECES).toFixed(3)})</script>\n`; at = to;
}
const boot = readFileSync(R('src/touch/boot.js'), 'utf8');
// a city page names its own city in the title, the description and the first label; the small #arun-city tag lets modules read it when they load
const cityTag = city ? `<script type="application/json" id="arun-city">${JSON.stringify(city).replace(/</g, '\\u003c')}</script>\n` : '';
const nameOf = city ? city.names.en : 'Phnom Penh';
const cityDesc = city && city.id !== 'phnom-penh' ? `${nameOf} on the real map: buildings, streets and ground from open data, ${city.gauge ? `the river as Cambodia's river office measures it at ${city.gauge.name.en}, ` : ''}air and rain from weather models, shadows from the sun. A simulated storm waits behind What if.` : null;
let tpl = readFileSync(R('src/touch/index.html'), 'utf8');
if (cityDesc) tpl = tpl.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${cityDesc.replace(/"/g, '&quot;')}">`).split('Phnom Penh').join(nameOf);
const html = tpl
  .replace('/*FONTS*/', () => fonts).replace('/*CSS*/', () => css).replace('/*BOOT*/', () => boot)
  .replace('/*DATA*/', () => cityTag + tags)
  .replace('/*JS*/', () => js.replace(/<\/script/g, '<\\/script'));
// no local paths or private links in the file
const STR = existsSync(R('private/strings.json')) ? JSON.parse(readFileSync(R('private/strings.json'))).forbidden : ['/Users/', 'claude.ai'];
const scan = [js, css, boot, readFileSync(R('src/touch/index.html'), 'utf8'), JSON.stringify(landmarks)].join('\n');
const hits = STR.filter(s => scan.includes(s));
if (hits.length) { console.error('touch build carries private strings:', hits.join(', ')); process.exit(2); }
mkdirSync(R(out.split('/').slice(0, -1).join('/') + '/'), { recursive: true });
writeFileSync(R(out), html);
if (CITY) {   // the page with its block files and photos beside it, as site-touch.mjs lays them out
  const side = R(out.replace(/\.html$/, '') + '/').pathname;
  mkdirSync(side, { recursive: true }); writeFileSync(join(side, 'index.html'), html);
  for (const [src, dst, ext] of [['panos', 'pano', '.jpg'], ['things', 'things', '.json']]) {
    if (!existsSync(DP(src))) continue;
    mkdirSync(join(side, dst), { recursive: true });
    for (const f of readdirSync(DP(src))) if (f.endsWith(ext)) copyFileSync(join(DP(src), f), join(side, dst, f));
  }
}
console.log('sha256', sha256(html));
console.log(out, (statSync(R(out)).size / 1048576).toFixed(2), 'MB', 'js', (js.length / 1024).toFixed(0), 'kB', Date.now() - t0, 'ms');
const art = html.replace(/^<!doctype html>\s*<html[^>]*>\s*<head>\s*<meta charset="utf-8">\s*<meta name="viewport"[^>]*>/i, '')
  .replace(/<\/head>\s*<body>/i, '').replace(/<\/body>\s*<\/html>\s*$/i, '');
writeFileSync(R(out.replace(/\.html$/, '.artifact.html')), art);
