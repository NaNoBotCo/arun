// Named landmarks from OpenStreetMap through Overpass (ODbL 1.0): attractions, museums, monuments, markets, large places of worship
// that carry a name. Names in English, Khmer and Thai are the tags name:en, name:km and name:th; where one is missing the field is
// empty and the page falls back to English. There are no photos and no descriptions: those were written by hand for Phnom Penh.
// ARUN_CITY=<id> node tools/fetch-landmarks.mjs → cities/<id>/data/landmarks.json (array in the shape of data/landmarks.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { here, D } from './city-lib.mjs';
import { overpass } from './overpass.mjs';
if (!here.id) { console.error('needs --city <id>'); process.exit(2); }
const e = here.extent, bb = `(${e.south},${e.west},${e.north},${e.east})`;
const q = `[out:json][timeout:90];(nwr["tourism"~"^(attraction|museum|gallery)$"]["name"]${bb};nwr["historic"~"^(monument|memorial|castle|ruins|archaeological_site)$"]["name"]${bb};nwr["amenity"="marketplace"]["name"]${bb};nwr["amenity"="place_of_worship"]["name"]["name:en"]${bb};nwr["leisure"="stadium"]["name"]${bb};);out center tags;`;
const js = await overpass(q);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
// rank: names in all three languages first, then Khmer and English, then English only; ties by how many tags describe the place
const rank = t => (t['name:en'] ? 1 : 0) + (t['name:km'] ? 1 : 0) + (t['name:th'] ? 1 : 0) + (t.wikidata ? 1 : 0) + (t.wikipedia ? 1 : 0);
const seen = new Set(), list = [];
for (const el of js.elements) {
  const c = el.type === 'node' ? el : el.center, t = el.tags || {}; if (!c) continue;
  const en = t['name:en'] || t['name:latin'] || '', km = t['name:km'] || '', th = t['name:th'] || '', nm = t.name || '';
  if (!(en || km || th || nm)) continue;
  let id = slug(en || nm) || 'place-' + el.id; if (seen.has(id)) id += '-' + el.id; seen.add(id);
  list.push({ id, lat: +c.lat.toFixed(6), lng: +c.lon.toFixed(6), en: en || nm, km: km || '', th: th || '', t_en: '', t_km: '', t_th: '', osm: `${el.type}/${el.id}`, rank: rank(t) });
}
list.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id));
const top = list.slice(0, 40);
writeFileSync(D('landmarks.json'), JSON.stringify(top));
const n = k => top.filter(l => l[k]).length;
console.log(js.elements.length, 'named elements,', top.length, 'kept; with English', n('en'), 'Khmer', n('km'), 'Thai', n('th'), '; first:', top.slice(0, 8).map(l => l.id).join(' '));
