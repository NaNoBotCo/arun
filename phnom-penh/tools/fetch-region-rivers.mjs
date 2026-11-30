// Simplified lines of the lower Mekong, the Tonle Sap and the Bassac for the region view -> cities/_cache/region-rivers.json
//   Mekong, Tonle Sap river and lake centreline: Natural Earth 1:10m rivers and lake centrelines (public domain), cities/_cache/ne_10m_rivers_lake_centerlines.geojson
//   Bassac: Natural Earth has no Bassac above the delta; the Cambodian reach is read from OpenStreetMap through Overpass (ODbL), one request.
// node tools/fetch-region-rivers.mjs   then   node tools/make-region.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './city-lib.mjs';
const CACHE = join(ROOT, 'cities/_cache'); mkdirSync(CACHE, { recursive: true });
const NE = join(CACHE, 'ne_10m_rivers_lake_centerlines.geojson');
if (!existsSync(NE)) { console.error('missing', NE, '(https://github.com/nvkelso/natural-earth-vector, geojson/ne_10m_rivers_lake_centerlines.geojson)'); process.exit(2); }
const BOX = { west: 98.5, east: 106.8, south: 9.4, north: 19.0 };
const dp = (pts, tol) => {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1e-12;
  let best = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((bx - ax) * (pts[i][1] - ay) - (by - ay) * (pts[i][0] - ax)) / L; if (d > best) { best = d; idx = i; } }
  return best > tol ? dp(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dp(pts.slice(idx), tol)) : [pts[0], pts[pts.length - 1]];
};
const r3 = v => Math.round(v * 1000) / 1000;
const lines = f => (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]);
const out = { mekong: [], tonle_sap: [], bassac: [] };
for (const f of JSON.parse(readFileSync(NE, 'utf8')).features) {
  const n = f.properties.name || '';
  for (const l of lines(f)) {
    const k = n === 'Mekong' ? 'mekong' : n === 'Tonle Sap' ? 'tonle_sap' : null;
    if (!k) continue;
    const pts = dp(l.filter(([x, y]) => x > BOX.west && x < BOX.east && y > BOX.south && y < BOX.north), 0.004);
    if (pts.length >= 2) out[k].push(pts.map(([x, y]) => [r3(x), r3(y)]));
  }
}
// Bassac: OSM waterway relations and ways named Bassac (any spelling) between Phnom Penh and the border
const q = `[out:json][timeout:90];(way["waterway"="river"]["name:en"~"Bassac|Basak|Hau",i](10.3,104.85,11.7,105.6);way["waterway"="river"]["name"~"Bassac|Basak|បាសាក់|Hậu",i](10.3,104.85,11.7,105.6););out geom;`;
let js = null;
for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
  try { const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'arun-fetch/1.0 (map data, one request)' }, signal: AbortSignal.timeout(120000) }); if (r.ok) { js = await r.json(); break; } console.error(host, r.status); } catch (e) { console.error(host, String(e).slice(0, 80)); }
}
if (js) for (const el of js.elements) { const pts = dp((el.geometry || []).filter(Boolean).map(p => [p.lon, p.lat]), 0.003); if (pts.length >= 2) out.bassac.push(pts.map(([x, y]) => [r3(x), r3(y)])); }
out.source = {
  mekong_tonle_sap: { name: 'Natural Earth 1:10m Rivers + Lake Centerlines', url: 'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/', licence: 'Public domain', simplified: 'Douglas-Peucker, 0.004 degrees (about 450 m)' },
  bassac: js ? { name: 'OpenStreetMap through Overpass, river ways named Bassac, Basak or Hau', url: 'https://www.openstreetmap.org/', licence: 'ODbL', simplified: 'Douglas-Peucker, 0.003 degrees', ways: out.bassac.length, note: 'Natural Earth 1:10m has no Bassac above the delta.' } : { name: null, licence: null, note: 'The Overpass request failed; no Bassac line.' },
};
writeFileSync(join(CACHE, 'region-rivers.json'), JSON.stringify(out));
console.log('mekong', out.mekong.length, 'lines', out.mekong.flat().length, 'points; tonle sap', out.tonle_sap.length, 'lines; bassac', out.bassac.length, 'ways', out.bassac.flat().length, 'points');
