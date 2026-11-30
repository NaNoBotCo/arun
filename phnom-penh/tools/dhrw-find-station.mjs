// Does DHRW's daily bulletin have a station at this city? Reads the bulletin once and compares each station's names with the pack's names.
// ARUN_CITY=<id> node tools/dhrw-find-station.mjs → cities/<id>/data/dhrw-stations.json
import { writeFileSync } from 'node:fs';
import { parseBulletin } from '../src/live/dhrw.js';
import { here, D } from './city-lib.mjs';
const r = await fetch('https://www.dhrw-cam.org/bulletintbl.php', { headers: { 'user-agent': 'arun-fetch/1.0 (research; daily river bulletin)' }, signal: AbortSignal.timeout(30000) });
if (!r.ok) throw new Error('HTTP ' + r.status);
const b = parseBulletin(await r.text());
const n = here.pack ? here.pack.names : { en: '' };
const norm = s => String(s || '').toLowerCase().replace(/[^a-zក-៿]+/g, '');
const hit = b.stations.filter(s => [n.en, n.km].some(x => x && (norm(s.name).includes(norm(x)) || norm(s.nameKm || '').includes(norm(x)) || norm(x).includes(norm(s.name)))));
const out = { source: 'https://www.dhrw-cam.org/bulletintbl.php', read_at: new Date().toISOString(), bulletin_date: b.observedDate, stations: b.stations.map(s => ({ code: s.code, name: s.name, river: s.river })), city: n.en, match: hit.map(s => ({ code: s.code, name: s.name })) };
writeFileSync(D('dhrw-stations.json'), JSON.stringify(out, null, 1));
console.log(`${b.stations.length} stations in the bulletin of ${b.observedDate}: ${b.stations.map(s => s.name).join(', ')}; at ${n.en}: ${hit.length ? hit.map(s => s.name).join(', ') : 'none'}`);
