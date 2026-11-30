// Small streets, parks and places of worship from OpenStreetMap for the whole drawn ground (the terrain grid),
// through Overpass -> data/raw/streets-wide.json. ODbL 1.0, © OpenStreetMap contributors.
// The same four street classes as the centre's layer (phnom-penh importers/core_osm.py):
// residential, pedestrian, living_street, unclassified. Then: node tools/make-geo.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const g = JSON.parse(readFileSync(new URL('../data/terrain.json', import.meta.url), 'utf8')).grid;
const box = `${g.south},${g.west},${g.north},${g.east}`;
const q = `[out:json][timeout:180];(way["highway"~"^(residential|pedestrian|living_street|unclassified)$"](${box});way["leisure"="park"](${box});way["amenity"="place_of_worship"](${box}););out tags geom;`;
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let text = null;
for (const url of MIRRORS) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'arun-fetch/1.0 (map data, one request)' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(240000) });
    if (!r.ok) { console.log(url, 'HTTP', r.status); continue; }
    text = await r.text(); JSON.parse(text); console.log('from', url); break;
  } catch (e) { console.log(url, String(e).slice(0, 120)); text = null; }
}
if (!text) { console.error('no Overpass mirror answered'); process.exit(1); }
mkdirSync(new URL('../data/raw/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/raw/streets-wide.json', import.meta.url), text);
const els = JSON.parse(text).elements, n = {};
for (const e of els) { const t = e.tags || {}, k = t.highway || (t.leisure === 'park' ? 'park' : 'worship'); n[k] = (n[k] || 0) + 1; }
console.log(els.length, 'ways', JSON.stringify(n), (text.length / 1048576).toFixed(1), 'MB', 'fetched', new Date().toISOString());
