// Small streets, parks and places of worship from OpenStreetMap for the whole drawn ground (the terrain grid),
// through Overpass -> data/raw/streets-wide.json. ODbL 1.0, © OpenStreetMap contributors.
// The same four street classes as the centre's layer (phnom-penh importers/core_osm.py):
// residential, pedestrian, living_street, unclassified. Then: node tools/make-geo.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { here, D, RAWP, ensure } from './city-lib.mjs';
// the drawn ground: the terrain grid for Phnom Penh, the pack's extent for a city (terrain is made after the streets there)
const g = here.id && !existsSync(D('terrain.json')) ? here.extent : JSON.parse(readFileSync(D('terrain.json'), 'utf8')).grid;
const box = `${g.south},${g.west},${g.north},${g.east}`;
const q = `[out:json][timeout:180];(way["highway"~"^(residential|pedestrian|living_street|unclassified)$"](${box});way["leisure"="park"](${box});way["amenity"="place_of_worship"](${box}););out tags geom;`;
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let text = null;
const roadsOnly = process.argv.includes('--roads-only');
for (const url of roadsOnly ? [] : MIRRORS) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'arun-fetch/1.0 (map data, one request)' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(240000) });
    if (!r.ok) { console.log(url, 'HTTP', r.status); continue; }
    text = await r.text(); JSON.parse(text); console.log('from', url); break;
  } catch (e) { console.log(url, String(e).slice(0, 120)); text = null; }
}
if (!text && !roadsOnly) { console.error('no Overpass mirror answered'); process.exit(1); }
if (text) {
writeFileSync(ensure(RAWP('streets-wide.json')), text);
const els = JSON.parse(text).elements, n = {};
for (const e of els) { const t = e.tags || {}, k = t.highway || (t.leisure === 'park' ? 'park' : 'worship'); n[k] = (n[k] || 0) + 1; }
console.log(els.length, 'ways', JSON.stringify(n), (text.length / 1048576).toFixed(1), 'MB', 'fetched', new Date().toISOString());
}
// main and secondary roads with their tags, for names only (their lines come from the Phnom Penh map files): --roads
if (process.argv.includes('--roads') || roadsOnly) {
  const q2 = `[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"](${box});out tags geom;`;
  for (const url of MIRRORS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'arun-fetch/1.0 (map data, one request)' }, body: 'data=' + encodeURIComponent(q2), signal: AbortSignal.timeout(240000) });
      if (!r.ok) { console.log(url, 'HTTP', r.status); continue; }
      const t = await r.text(); const e2 = JSON.parse(t).elements;
      writeFileSync(ensure(RAWP('roads-wide.json')), t);
      console.log(e2.length, 'main and secondary road ways,', e2.filter(e => e.tags && e.tags.name).length, 'named'); break;
    } catch (e) { console.log(url, String(e).slice(0, 120)); }
  }
}
