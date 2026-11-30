// Paths and facts shared by the city tools. A tool run with --city <id> (or ARUN_CITY=<id>) works on that city pack's
// extent and writes into cities/<id>/data/ (raw downloads in cities/<id>/raw/). With no city it works on Phnom Penh as before:
// extent 104.85-105.00 E, 11.50-11.62 N, files in data/ and data/raw/.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sha256 = b => createHash('sha256').update(b).digest('hex');
export const sha256File = p => sha256(readFileSync(p));
export const cityArg = () => { const i = process.argv.indexOf('--city'); return i > 0 ? process.argv[i + 1] : process.env.ARUN_CITY || null; };
export const packPath = id => join(ROOT, 'cities', id, 'city.json');
export const loadPack = id => JSON.parse(readFileSync(packPath(id), 'utf8'));
export const PP_EXTENT = { west: 104.85, south: 11.50, east: 105.00, north: 11.62 };

// where a city's files are: Phnom Penh's pack points at the repository's data/ folder, every other pack at its own folder
export function paths(id) {
  if (!id) return { id: null, pack: null, data: join(ROOT, 'data'), raw: join(ROOT, 'data/raw'), extent: PP_EXTENT, origin: { lon: 104.93, lat: 11.56 }, dir: ROOT };
  const pack = loadPack(id), dir = join(ROOT, 'cities', id);
  const data = pack.data_dir ? join(dir, pack.data_dir) : join(dir, 'data');
  const raw = pack.data_dir ? join(ROOT, 'data/raw') : join(dir, 'raw');
  return { id, pack, data, raw, extent: pack.extent, origin: pack.origin, dir };
}
export const here = paths(cityArg());
export const D = rel => join(here.data, rel);
export const RAWP = rel => join(here.raw, rel);
export const ensure = p => { mkdirSync(dirname(p), { recursive: true }); return p; };

// the part of a pack the page reads (DATA.city and the #arun-city tag)
export function pagePart(pack) {
  const cam = pack.camera || {};
  const out = {
    id: pack.id, names: pack.names, tz: pack.timezone.name, offsetMin: pack.timezone.utc_offset_minutes, languages: pack.languages,
    sun: pack.sun, camera: { pose: cam.home, high: cam.opening_from, rise: cam.rise }, dc: cam.dc, labels: pack.labels || [], anchor: pack.anchor || null,
    traffic_extent: pack.traffic_extent, gauge: pack.gauge ? { code: pack.gauge.station_code, name: pack.gauge.name, river: pack.gauge.river, marker: pack.gauge.marker } : null,
    live: pack.live || null, psar: pack.psar || null,
  };
  return out;
}
