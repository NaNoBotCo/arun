// What a tap on a building, a street, a park or a place of worship can name: per-block files under data/things/.
//   places  from Psar Phnom Penh (NaNoBotCo/phnom-penh docs/data/places.js: Overture places; the page links each one to
//           its entry there, https://nanobotco.github.io/phnom-penh/#/p/<row>)
//   names   of streets, parks and places of worship from OpenStreetMap (data/raw/streets-wide.json, roads-wide.json; ODbL)
// One file per 2.2 km block, the same blocks the buildings are drawn in; the page fetches a block when it is first touched.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { here, D, RAWP } from './city-lib.mjs';
const REPO = process.env.PP_REPO || `${process.env.HOME}/Developer/claude code projects/phnom-penh`;
const geo = JSON.parse(readFileSync(D('geo.json'), 'utf8')), g = JSON.parse(readFileSync(D('terrain.json'), 'utf8')).grid;
// places inside buildings come from Psar Phnom Penh, which covers Phnom Penh only; a city pack with psar: null gets named ways, parks and places of worship
const WITH_PLACES = !here.pack || !!here.pack.psar;
const TILE = 2200, LAT0 = 11.30, LNG0 = 104.60;                       // the places file counts 1e-5 degrees from this corner
const X = lon => (lon - geo.origin.lon) * geo.kx, Y = lat => (lat - geo.origin.lat) * geo.ky;
const inGrid = (lon, lat) => lon >= g.west && lon <= g.east && lat >= g.south && lat <= g.north;
const key = (x, y) => Math.floor(x / TILE) + '_' + Math.floor(y / TILE);
const tiles = new Map(), T = k => { if (!tiles.has(k)) tiles.set(k, { p: [], w: [], k: [], t: [] }); return tiles.get(k); };

// ---- places
const src = WITH_PLACES ? readFileSync(`${REPO}/docs/data/places.js`) : Buffer.alloc(0), text = src.toString('utf8');
const grab = name => JSON.parse(text.slice(text.indexOf(`window.${name}=`) + name.length + 8, text.indexOf(';', text.indexOf(`window.${name}=`) + 1) > 0 && name === 'PP_CATS' ? text.lastIndexOf(']') + 1 : text.indexOf('";\n') + 1 || undefined));
const rowsStr = !WITH_PLACES ? '' : (() => { const a = text.indexOf('window.PP_ROWS=') + 15; let i = a + 1; while (i < text.length) { if (text[i] === '\\') i += 2; else if (text[i] === '"') break; else i++; } return JSON.parse(text.slice(a, i + 1)); })();
const cats = WITH_PLACES ? JSON.parse(text.slice(text.indexOf('window.PP_CATS=') + 15).replace(/;\s*$/, '')) : [];
const rows = WITH_PLACES ? rowsStr.split('\n') : []; let nP = 0;
rows.forEach((row, r) => {
  const c = row.split('\t'); if (c.length < 5 || !c[0]) return;
  const lat = LAT0 + parseInt(c[3], 36) / 1e5, lon = LNG0 + parseInt(c[4], 36) / 1e5;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inGrid(lon, lat)) return;
  const x = Math.round(X(lon)), y = Math.round(Y(lat));
  T(key(x, y)).p.push([x, y, c[0], c[1] === '' ? -1 : parseInt(c[1], 36), r]); nP++;
});

// ---- names
const nm = t => [t.name || '', t['name:en'] || '', t['name:km'] || ''];
let nW = 0, nK = 0, nT = 0;
for (const [file, cls] of [['streets-wide.json', 2], ['roads-wide.json', 0]]) {
  if (!existsSync(RAWP(file))) { console.log('not on disk:', file); continue; }
  for (const el of JSON.parse(readFileSync(RAWP(file), 'utf8')).elements) {
    const t = el.tags || {}, pts = (el.geometry || []).filter(Boolean);
    if (!pts.length) continue;
    if (t.highway) {
      if (!t.name && !t['name:en']) continue;
      const line = []; for (const p of pts) line.push(Math.round(X(p.lon)), Math.round(Y(p.lat)));
      const hit = new Set(); for (const p of pts) if (inGrid(p.lon, p.lat)) hit.add(key(X(p.lon), Y(p.lat)));
      const c = cls === 0 ? (/^(tertiary|secondary)/.test(t.highway) ? 1 : 0) : 2;
      for (const k of hit) T(k).w.push([...nm(t), c, line]); if (hit.size) nW++;
    } else {
      const cx = pts.reduce((a, p) => a + p.lon, 0) / pts.length, cy = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
      if (!inGrid(cx, cy) || (!t.name && !t['name:en'])) continue;
      const x = Math.round(X(cx)), y = Math.round(Y(cy));
      if (t.leisure === 'park') { T(key(x, y)).k.push([...nm(t), x, y]); nK++; } else { T(key(x, y)).t.push([...nm(t), x, y, t.religion || '']); nT++; }
    }
  }
}
const dir = pathToFileURL(D('things/')); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
let bytes = 0; const index = {};
for (const [k, v] of tiles) { const s = JSON.stringify(v); writeFileSync(new URL(k + '.json', dir), s); bytes += s.length; index[k] = [v.p.length, v.w.length, v.k.length, v.t.length]; }
writeFileSync(D('things.json'), JSON.stringify({ tile: TILE, cats, tiles: index, places: !WITH_PLACES ? null : { from: 'Psar Phnom Penh, NaNoBotCo/phnom-penh docs/data/places.js', sha256: createHash('sha256').update(src).digest('hex'), rows: rows.length, kept: nP, link: 'https://nanobotco.github.io/phnom-penh/#/p/' }, names: { from: 'OpenStreetMap through Overpass (ODbL)', ways: nW, parks: nK, worship: nT } }));
console.log(`${tiles.size} blocks, ${(bytes / 1048576).toFixed(1)} MB: ${nP} places of ${rows.length}, ${nW} named ways, ${nK} named parks, ${nT} named places of worship; ${cats.length} kinds`);
