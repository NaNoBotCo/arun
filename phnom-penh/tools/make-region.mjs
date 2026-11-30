// data/region.json for the region view: one entry per city pack, and the lower Mekong, Tonle Sap and Bassac as lines.
// node tools/make-region.mjs   (reads cities/*/city.json, manifest.json, receipt.json, the buildings of built cities, cities/_cache/region-rivers.json)
// A city entry: id, names, lon, lat, status (active = the Phnom Penh page, built = a completed receipt, template = nothing built),
// features [{id, status}] (what each capability turned out to be; a template lists everything unavailable), elapsed and manual minutes of
// the receipt, the sha256 of the pack and of the manifest, and for active and built cities an outline: building counts on a 20 x 16 grid
// over the drawn ground (a digit 0-9 per cell, square-root scale against the busiest cell) so that a view can draw the city from its own data.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, sha256File, paths } from './city-lib.mjs';

const COLS = 20, ROWS = 16;
function outline(P) {
  const f = join(P.data, 'buildings.bin'); if (!existsSync(f)) return null;
  const b = readFileSync(f), e = P.extent, o = P.origin, kx = 111320 * Math.cos(o.lat * Math.PI / 180), ky = 110574;
  const x0 = (e.west - o.lon) * kx, x1 = (e.east - o.lon) * kx, y0 = (e.south - o.lat) * ky, y1 = (e.north - o.lat) * ky, cnt = new Uint32Array(COLS * ROWS);
  let i = 0, n = 0;
  while (i + 3 <= b.length) {
    const k = b[i], q = i + 3; let sx = 0, sy = 0;
    for (let j = 0; j < k; j++) { sx += b.readInt16LE(q + j * 4); sy += b.readInt16LE(q + j * 4 + 2); }
    const cx = sx / k / 2, cy = sy / k / 2, c = Math.floor((cx - x0) / (x1 - x0) * COLS), r = Math.floor((y1 - cy) / (y1 - y0) * ROWS);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) { cnt[r * COLS + c]++; n++; }
    i = q + k * 4;
  }
  const max = Math.max(...cnt);
  const rows = []; for (let r = 0; r < ROWS; r++) { let s = ''; for (let c = 0; c < COLS; c++) s += max ? Math.round(Math.sqrt(cnt[r * COLS + c] / max) * 9) : 0; rows.push(s); }
  return { kind: 'building-count grid', cols: COLS, rows: ROWS, west: e.west, south: e.south, east: e.east, north: e.north, scale: 'digit = round(9 x sqrt(count / busiest cell))', busiest_cell: max, buildings: n, grid: rows };
}
const ids = readdirSync(join(ROOT, 'cities'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(ROOT, 'cities', d.name, 'city.json'))).map(d => d.name);
const order = ['phnom-penh', 'kampong-cham', 'siem-reap', 'battambang', 'chiang-mai', 'vientiane', 'pakse'];
ids.sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
const cities = [];
for (const id of ids) {
  const P = paths(id), pack = P.pack, d = join(ROOT, 'cities', id), jr = f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
  const rec = jr(join(d, 'receipt.json')), man = jr(join(d, 'manifest.json'));
  const status = id === 'phnom-penh' ? 'active' : rec && rec.status === 'completed' ? 'built' : 'template';
  const got = {}; if (man) for (const c of man.capabilities) got[c.id] = c.got.status;
  const c = { id, names: pack.names, country: pack.country, lon: pack.origin.lon, lat: pack.origin.lat, status,
    features: pack.capabilities.map(k => ({ id: k.id, status: status === 'template' ? 'unavailable' : got[k.id] || k.expected.status })),
    elapsed_minutes: status === 'built' ? rec.elapsed_minutes : null, manual_minutes: status === 'built' ? rec.manual_minutes : null,
    pack_sha256: sha256File(join(d, 'city.json')), manifest_sha256: man ? sha256File(join(d, 'manifest.json')) : null };
  if (status !== 'template') c.outline = outline(P);
  if (status === 'template') c.note = 'Template pack: no build, no receipt of work.';
  cities.push(c);
}
const rv = JSON.parse(readFileSync(join(ROOT, 'cities/_cache/region-rivers.json'), 'utf8'));
const { source, ...lines } = rv;
const out = { schema: 'arun.region.v1', made: new Date().toISOString(), cities, rivers: lines, rivers_source: { licence: 'Mekong and Tonle Sap: public domain (Natural Earth); Bassac: ODbL (OpenStreetMap)', parts: source } };
writeFileSync(join(ROOT, 'data/region.json'), JSON.stringify(out));
console.log('data/region.json', (JSON.stringify(out).length / 1024).toFixed(1), 'kB;', cities.map(c => `${c.id} ${c.status}${c.outline ? ' outline ' + JSON.stringify(c.outline).length + ' B' : ''}`).join(', '));
