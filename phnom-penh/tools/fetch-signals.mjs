// Traffic lights from OpenStreetMap (ODbL) inside the map's extent → data/signals.json (local metres).
// node tools/fetch-signals.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { D } from './city-lib.mjs';
import { overpass } from './overpass.mjs';
const geo = JSON.parse(readFileSync(D('geo.json'))), e = geo.extent;
const q = `[out:json][timeout:60];node["highway"="traffic_signals"](${e.south},${e.west},${e.north},${e.east});out;`;
const js = await overpass(q);
const pts = js.elements.map(n => [Math.round((n.lon - geo.origin.lon) * geo.kx), Math.round((n.lat - geo.origin.lat) * geo.ky), n.id % 997]);
writeFileSync(D('signals.json'), JSON.stringify({ source: 'OpenStreetMap contributors', licence: 'ODbL 1.0', fetched: new Date().toISOString().slice(0, 10), n: pts.length, pts }));
console.log('traffic lights', pts.length, 'extent', JSON.stringify(e));
