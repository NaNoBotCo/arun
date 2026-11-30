// One flat record per published number, in the shape the evidence panel and any later store read.
// Fields the source does not give are null and named in `unknown`.
import { PROVIDER, SOURCE, STATIONS } from './dhrw.js';

export const ALGORITHM = 'dhrw-parser 1';

export function recordsOf(bulletin, meta = {}) {
  const out = [], day = bulletin.observedDate;
  const base = {
    provider: PROVIDER, source_url: meta.source_url || SOURCE, attribution: 'DHRW, Ministry of Water Resources and Meteorology, Cambodia',
    license: null, unit: 'm', crs: null, geometry: null, spatial_support: 'one gauge',
    fetched_at: meta.fetched_at ?? null, available_at: meta.available_at ?? null,
    raw_hash: meta.raw_hash ?? null, algorithm_version: ALGORITHM, quality: null, uncertainty: null,
    staleness_policy: 'daily bulletin; current on its own day and the day after',
  };
  for (const s of bulletin.stations) {
    const zero = meta.zeroMsl && s.code in meta.zeroMsl ? meta.zeroMsl[s.code] : null;
    const datum = zero === null ? 'gauge zero of the station (height above sea level not published here)' : `gauge zero of the station = ${zero} m above mean sea level (Ha Tien), per DHRW`;
    const who = { station_code: s.code, station: s.name, river: s.river ?? (STATIONS[s.code] || {}).river ?? null };
    const unknown = ['license', 'geometry', 'crs', 'measured_at (hour of the reading)', 'quality', 'uncertainty'];
    if (s.level !== null) out.push({
      ...base, ...who, id: `dhrw:${s.code}:obs:${day}`, source_record_id: `${s.code}/${day}`, variable: 'water level', value: s.level, vertical_datum: datum,
      type: 'observed', measured_at: null, valid_start: day, valid_end: day, issued_at: day, input_ids: [], unknown,
    });
    for (const f of s.forecast) if (f.level !== null) out.push({
      ...base, ...who, id: `dhrw:${s.code}:fc:${day}:+${f.lead}`, source_record_id: `${s.code}/${day}/+${f.lead}`, variable: 'water level', value: f.level, vertical_datum: datum,
      type: 'forecast', measured_at: null, valid_start: f.valid, valid_end: f.valid, issued_at: day, lead_days: f.lead, input_ids: [], unknown,
    });
  }
  return out;
}

// keys in a fixed order, so the same content gives the same hash wherever it is computed
export function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
