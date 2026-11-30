// The river as it was published, day by day: what was known on a given date, two plain baselines to set
// beside the official forecast, and the errors of all three once the later readings exist.
// `bulletins` is a map { 'YYYY-MM-DD': bulletin } as parsed by src/live/dhrw.js; a bulletin's date is the day of its reading
// and the day its forecast was issued. Nothing here reads a bulletin dated after the day being asked about.

const DAY = 864e5;
const ms = d => Date.parse(d + 'T00:00:00Z');
export const addDays = (iso, n) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
export const dayDiff = (a, b) => Math.round((ms(a) - ms(b)) / DAY);

// the calendar day in a city for an instant, given the city's offset from UTC in milliseconds (Phnom Penh: UTC+7, no summer time)
export const dayInCity = (t = Date.now(), offMs = 7 * 3600e3) => new Date(+t + offMs).toISOString().slice(0, 10);
export const dayInPhnomPenh = (t = Date.now()) => dayInCity(t, 7 * 3600e3);

const stationIn = (b, code) => (b && b.stations ? b.stations.find(s => s.code === code) : null) || null;

// readings published up to and including `asOf`, oldest first; days without a bulletin or a value are absent, not zero
export function readings(bulletins, code, asOf = '9999-12-31') {
  const out = [];
  for (const d of Object.keys(bulletins).sort()) {
    if (d > asOf) break;
    const s = stationIn(bulletins[d], code);
    if (s && s.level !== null && s.level !== undefined) out.push({ date: d, level: s.level });
  }
  return out;
}

// what a person holding only the bulletins up to `asOf` knew: the latest reading, its age, and that bulletin's forecast
export function knownAt(bulletins, code, asOf) {
  const days = Object.keys(bulletins).filter(d => d <= asOf).sort();
  for (let i = days.length - 1; i >= 0; i--) {
    const s = stationIn(bulletins[days[i]], code);
    if (s && s.level !== null && s.level !== undefined)
      return { issued: days[i], level: s.level, ageDays: dayDiff(asOf, days[i]), forecast: (s.forecast || []).filter(f => f.level !== null), station: s };
  }
  return null;
}

// Two baselines from the readings up to the issue day:
//   persistence — tomorrow equals today;
//   trend — a straight line through the last `window` readings, carried forward.
export function baselines(series, issue, leads = 3, window = 3) {
  const past = series.filter(r => r.date <= issue);
  const last = past[past.length - 1];
  if (!last || last.date !== issue) return null;          // no reading on the issue day: no baseline from that day
  const w = past.slice(-window).filter(r => dayDiff(issue, r.date) < window + 2);
  let slope = null;
  if (w.length >= 2) {
    const xs = w.map(r => dayDiff(r.date, issue)), mx = xs.reduce((a, b) => a + b, 0) / w.length, my = w.reduce((a, r) => a + r.level, 0) / w.length;
    let sxy = 0, sxx = 0;
    w.forEach((r, i) => { sxy += (xs[i] - mx) * (r.level - my); sxx += (xs[i] - mx) ** 2; });
    slope = sxx > 0 ? sxy / sxx : null;
  }
  const out = [];
  for (let lead = 1; lead <= leads; lead++)
    out.push({ valid: addDays(issue, lead), lead, persistence: last.level, trend: slope === null ? null : Math.round((last.level + slope * lead) * 100) / 100 });
  return out;
}

// every forecast with the reading that later arrived for its day (null while that day has no bulletin yet)
export function pairs(bulletins, code, asOf = '9999-12-31') {
  const out = [], all = readings(bulletins, code, asOf), byDate = new Map(all.map(r => [r.date, r.level]));
  for (const issue of Object.keys(bulletins).sort()) {
    if (issue > asOf) break;
    const s = stationIn(bulletins[issue], code);
    if (!s) continue;
    const base = baselines(all, issue) || [];
    for (const f of s.forecast || []) {
      const b = base.find(x => x.valid === f.valid) || {};
      out.push({ issue, valid: f.valid, lead: f.lead, official: f.level, persistence: b.persistence ?? null, trend: b.trend ?? null, observed: byDate.has(f.valid) ? byDate.get(f.valid) : null });
    }
  }
  return out;
}

// mean absolute error and mean error (forecast minus reading) by lead day, over the forecasts all three methods made
export function score(pairList) {
  const leads = {};
  for (const p of pairList) {
    if (p.observed === null || p.official === null || p.persistence === null || p.trend === null) continue;
    const L = (leads[p.lead] ||= { lead: p.lead, n: 0, official: { abs: 0, sum: 0 }, persistence: { abs: 0, sum: 0 }, trend: { abs: 0, sum: 0 } });
    L.n++;
    for (const k of ['official', 'persistence', 'trend']) { const e = p[k] - p.observed; L[k].abs += Math.abs(e); L[k].sum += e; }
  }
  return Object.values(leads).sort((a, b) => a.lead - b.lead).map(L => {
    const o = { lead: L.lead, n: L.n };
    for (const k of ['official', 'persistence', 'trend']) o[k] = { mae: L[k].abs / L.n, bias: L[k].sum / L.n };
    return o;
  });
}

// how many forecasts are still waiting for their day
export const waiting = pairList => pairList.filter(p => p.observed === null && p.official !== null).length;

// A daily bulletin read on its own day or the day after counts as current; older than that, the layer says so.
export function freshness(observedDate, today) {
  const age = dayDiff(today, observedDate);
  return { ageDays: age, state: age <= 1 ? 'current' : 'old' };
}

// gauge reading → height above mean sea level, only for a station whose gauge zero is published
export const toMsl = (level, zeroMsl) => (level === null || zeroMsl === null || zeroMsl === undefined ? null : Math.round((level + zeroMsl) * 100) / 100);

// width of water across a surveyed cross-section at a given height (same datum as the section), and the wetted area
export function wetted(points, h) {
  let width = 0, area = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (y0 >= h && y1 >= h) continue;
    let a = x0, b = x1, ya = y0, yb = y1;
    if (y0 > h) { a = x0 + (x1 - x0) * (y0 - h) / (y0 - y1); ya = h; }
    if (y1 > h) { b = x0 + (x1 - x0) * (h - y0) / (y1 - y0); yb = h; }
    width += b - a; area += (b - a) * ((h - ya) + (h - yb)) / 2;
  }
  return { width, area };
}

// ---- a range from the forecast's own past misses, and a test of that range on days it had not seen ----
// A miss is the forecast minus the reading that came later. A range around a new forecast f is [f − q_hi, f − q_lo],
// because reading = forecast − miss. It says where readings landed relative to past forecasts; it is not a probability.

// signed misses by lead (1, 2, 3 days) of every forecast whose day had a published reading on or before `asOf`.
// `method` picks what is scored: 'official' (the forecast), 'persistence' (no change) or 'trend' (the straight line).
export function errors(bulletins, station, asOf, method = 'official') {
  const out = { 1: [], 2: [], 3: [] };
  for (const p of pairs(bulletins, station, asOf)) {
    const f = p[method], lead = p.lead ?? dayDiff(p.valid, p.issue);
    if (p.observed === null || f === null || f === undefined || !out[lead]) continue;
    out[lead].push(Math.round((f - p.observed) * 1e4) / 1e4);
  }
  return out;
}

// quantile q (0..1) of a list: sort, then interpolate linearly between the two nearest places, at position q·(n−1)
export function quantile(list, q) {
  const s = [...list].sort((a, b) => a - b), n = s.length;
  if (!n) return null;
  const pos = q * (n - 1), i = Math.floor(pos), t = pos - i;
  return i + 1 < n ? s[i] + (s[i + 1] - s[i]) * t : s[i];
}

// per lead: the lo and hi quantiles of the misses known on `asOf` and how many there were; null for a lead with fewer than `min`
export function range(bulletins, station, asOf, { lo = 0.1, hi = 0.9, min = 15, method = 'official' } = {}) {
  const e = errors(bulletins, station, asOf, method), out = {};
  for (const lead of [1, 2, 3]) out[lead] = e[lead].length < min ? null : { lead, n: e[lead].length, lo: Math.round(quantile(e[lead], lo) * 1e4) / 1e4, hi: Math.round(quantile(e[lead], hi) * 1e4) / 1e4 };
  return out;
}

// the range around one forecast value, from one lead's entry of range(); null when that lead has no range
export const around = (r, f) => (r && f !== null && f !== undefined ? { lo: Math.round((f - r.hi) * 1e4) / 1e4, hi: Math.round((f - r.lo) * 1e4) / 1e4 } : null);

// Walk forward. For every forecast made on day d: build the range from the misses known on day d only, and once the
// forecast's day has a reading, record whether the reading fell inside. Per lead: tested, inside, share, and the list.
export function rangeCheck(bulletins, station, { lo = 0.1, hi = 0.9, min = 15, method = 'official' } = {}) {
  const all = pairs(bulletins, station), items = [];
  const byIssue = new Map();
  for (const p of all) (byIssue.get(p.issue) || byIssue.set(p.issue, []).get(p.issue)).push(p);
  for (const d of [...byIssue.keys()].sort()) {
    const r = range(bulletins, station, d, { lo, hi, min, method });
    for (const p of byIssue.get(d)) {
      const f = p[method], b = r[p.lead] ? around(r[p.lead], f) : null;
      if (!b || p.observed === null) continue;
      items.push({ day: d, valid: p.valid, lead: p.lead, forecast: f, lo: b.lo, hi: b.hi, reading: p.observed, inside: p.observed >= b.lo - 1e-9 && p.observed <= b.hi + 1e-9 });
    }
  }
  const leads = {};
  for (const lead of [1, 2, 3]) {
    const l = items.filter(x => x.lead === lead), inside = l.filter(x => x.inside).length;
    leads[lead] = { lead, tested: l.length, inside, share: l.length ? inside / l.length : null };
  }
  const tested = items.length, inside = items.filter(x => x.inside).length;
  return { leads, tested, inside, share: tested ? inside / tested : null, items };
}
