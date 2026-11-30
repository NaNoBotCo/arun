// Reads the daily river bulletin of Cambodia's Department of Hydrology and River Works (DHRW),
// https://www.dhrw-cam.org/bulletintbl.php, and the three small feeds behind its charts.
// Pure text in, plain objects out: the same code runs in Node (tools/fetch-dhrw.mjs), in the worker and in tests.
// A value the page does not give comes back as null, not 0. Anything odd is listed in `problems`.

export const SOURCE = 'https://www.dhrw-cam.org/bulletintbl.php';
export const PROVIDER = 'Ministry of Water Resources and Meteorology of Cambodia · Department of Hydrology and River Works (DHRW)';

// Station codes are the ones in DHRW's own links (they match the Mekong River Commission's station numbers).
// `order` runs downstream along each river; `aliases` are the spellings seen on DHRW's pages.
export const STATIONS = {
  '014501': { name: 'Stung Treng', river: 'Mekong', order: 1, aliases: ['stung treng', 'stungtreng'] },
  '014901': { name: 'Kratie', river: 'Mekong', order: 2, aliases: ['kratie'] },
  '019802': { name: 'Kampong Cham', river: 'Mekong', order: 3, aliases: ['kg.cham', 'kg cham', 'kompong cham', 'kampong cham'] },
  '020102': { name: 'Prek Kdam', river: 'Tonle Sap', order: 4, aliases: ['prek kdam', 'prekkdam'] },
  '033401': { name: 'Chaktomuk', river: 'Bassac', order: 5, aliases: ['chaktomuk', 'chaktomouk', 'chak tomuk'] },
  '019806': { name: 'Neak Loeung', river: 'Mekong', order: 6, aliases: ['neak loeung', 'neak luong', 'neakloeung', 'neak leung'] },
  '033402': { name: 'Koh Khel', river: 'Bassac', order: 7, aliases: ['koh khel', 'kohkhel'] },
};
const norm = s => String(s || '').toLowerCase().replace(/[^a-z. ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function stationCode(latinName) {
  const n = norm(latinName), tight = n.replace(/[. ]/g, '');
  for (const [code, s] of Object.entries(STATIONS)) if (s.aliases.some(a => a === n || a.replace(/[. ]/g, '') === tight)) return code;
  return null;
}

export class DhrwError extends Error { constructor(msg) { super(msg); this.name = 'DhrwError'; } }

const KHMER_DIGITS = '០១២៣៤៥៦៧៨៩';
const western = s => String(s).replace(/[០-៩]/g, d => KHMER_DIGITS.indexOf(d));
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
const text = h => western(String(h).replace(/<[^>]*>/g, ' ').replace(/&(#?\w+);/g, (m, k) => ENT[k] ?? (k[0] === '#' ? String.fromCodePoint(+k.slice(1) || 32) : ' ')).replace(/\s+/g, ' ').trim());

// "30-11-2026", "30/11/2026" → "2026-11-30"; null when it is not a calendar day
export function isoDate(s) {
  const m = /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(western(s || ''));
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3], t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);

// a number as the page prints it ("+0.00", " -1.93 ", "11.7"); null for an empty or non-numeric cell
export function num(s) {
  const t = western(String(s ?? '')).replace(/\s+/g, '');
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return null;
  return +t;
}

const rowsOf = html => [...String(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
const cellsOf = row => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => m[1]);
const latinOf = name => { const m = /\(([^)]*[A-Za-z][^)]*)\)/.exec(name); return m ? m[1].trim() : (name.match(/[A-Za-z][A-Za-z. ]+/) || [''])[0].trim(); };

// Khmer words in the column headings, used to find each column wherever it sits
const COLS = [
  ['level', 'ទឹកមានកម្ពស់'], ['change', 'ម្សិលមិញ'], ['vsLastYear', 'ឆ្នាំមុន'], ['vsMean', 'មធ្យម'], ['rainMm', 'ភ្លៀង'], ['alarm', 'ប្រុងប្រយ័ត្ន'],
];
const POSITIONAL = ['level', 'change', 'vsLastYear', 'vsMean', 'rainMm', 'alarm'];
const LIMIT = { level: [-5, 40], change: [-10, 10], vsLastYear: [-25, 25], vsMean: [-25, 25], rainMm: [0, 1000], alarm: [0, 40] };

export function parseBulletin(html) {
  if (typeof html !== 'string' || html.length < 200) throw new DhrwError('empty page');
  const problems = [], rows = rowsOf(html);
  if (!rows.length) throw new DhrwError('no table on the page');
  let cols = null, dates = {}, fDates = null, section = null;
  const obs = [], fc = [];
  for (const row of rows) {
    const raw = cellsOf(row), cells = raw.map(text);
    if (cells.length < 2) continue;
    const dated = cells.map(isoDate);
    const first = cells[0], latin = latinOf(first);
    const numeric = cells.slice(1).filter(c => c !== '').every(c => num(c) !== null) && cells.slice(1).some(c => c !== '');
    if (!numeric) {
      // a heading row: the forecast heading is a name cell followed by dates alone
      const rest = cells.slice(1).filter(c => c !== '');
      if (rest.length >= 2 && rest.every(c => /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(c))) { fDates = rest.map(isoDate); section = 'forecast'; continue; }
      if (dated.filter(Boolean).length >= 1 && cells.length >= 5) {
        cols = cells.map(() => null);
        for (let i = 1; i < cells.length; i++) for (const [k, word] of COLS) if (cells[i].includes(word) && !cols.includes(k)) { cols[i] = k; break; }
        if (cols.filter(Boolean).length < 4) { cols = cells.map((c, i) => (i ? POSITIONAL[i - 1] ?? null : null)); problems.push('column headings not recognised; columns read by position'); }
        cols.forEach((k, i) => { if (k && dated[i]) dates[k] = dated[i]; });
        section = 'observed';
      }
      continue;
    }
    if (!/[A-Za-z]/.test(first)) { problems.push(`row without a station name: ${first.slice(0, 40)}`); continue; }
    const codeLink = (/StCode=(\d{6})/.exec(row) || [])[1] || null;
    const code = codeLink && STATIONS[codeLink] ? codeLink : stationCode(latin);
    if (codeLink && !STATIONS[codeLink]) problems.push(`station code ${codeLink} is new (${latin})`);
    if (!code) problems.push(`station not recognised: ${latin || first.slice(0, 40)}`);
    if (codeLink && stationCode(latin) && stationCode(latin) !== codeLink) problems.push(`name ${latin} and link code ${codeLink} disagree`);
    if (section === 'forecast') {
      const vals = cells.slice(1).filter(c => c !== '').map(num);
      if (!fDates || vals.length !== fDates.length) { problems.push(`forecast row for ${latin}: ${vals.length} values for ${fDates ? fDates.length : 0} dates`); continue; }
      fc.push({ code, latin, vals });
    } else if (section === 'observed' && cols) {
      const o = { code, latin, nameKm: first.replace(/\([^)]*\)/, '').trim() };
      cols.forEach((k, i) => {
        if (!k) return;
        let v = num(cells[i]);
        if (v !== null && (v < LIMIT[k][0] || v > LIMIT[k][1])) { problems.push(`${latin} ${k} ${v} is outside ${LIMIT[k][0]}…${LIMIT[k][1]}`); v = null; }
        o[k] = v;
      });
      obs.push(o);
    }
  }
  if (!cols || !dates.level) throw new DhrwError('no dated water-level column');
  if (!obs.length) throw new DhrwError('no station rows');
  // the section heading repeats the day; if the two differ the page is inconsistent
  const head = /ពិនិត្យឃើញ[^<\d០-៩]*([\d០-៩]{1,2}[-/.][\d០-៩]{1,2}[-/.][\d០-៩]{4})/.exec(html);
  if (head && isoDate(head[1]) && isoDate(head[1]) !== dates.level) problems.push(`heading says ${isoDate(head[1])}, column says ${dates.level}`);
  if (fDates) {
    if (fDates.some(d => !d)) { problems.push('a forecast date could not be read'); fDates = null; }
    else if (fDates.some((d, i) => dayDiff(d, dates.level) !== i + 1)) problems.push(`forecast days ${fDates.join(', ')} do not follow ${dates.level}`);
  }
  const seen = new Set(), stations = [];
  for (const o of obs) {
    const id = o.code || 'name:' + norm(o.latin);
    if (seen.has(id)) { problems.push(`station listed twice: ${o.latin}; first row used`); continue; }
    seen.add(id);
    const f = fc.find(x => (o.code && x.code === o.code) || (!o.code && norm(x.latin) === norm(o.latin)));
    const meta = o.code ? STATIONS[o.code] : null;
    stations.push({
      code: o.code, name: meta ? meta.name : o.latin, river: meta ? meta.river : null, nameAsPrinted: o.latin, nameKm: o.nameKm,
      level: o.level ?? null, change: o.change ?? null, vsLastYear: o.vsLastYear ?? null, vsMean: o.vsMean ?? null, rainMm: o.rainMm ?? null, alarm: o.alarm ?? null,
      forecast: f && fDates ? fDates.map((d, i) => ({ valid: d, lead: i + 1, level: f.vals[i] !== null && f.vals[i] >= LIMIT.level[0] && f.vals[i] <= LIMIT.level[1] ? f.vals[i] : null })) : [],
    });
  }
  for (const f of fc) if (!obs.some(o => (o.code && o.code === f.code) || norm(o.latin) === norm(f.latin))) problems.push(`forecast without an observation row: ${f.latin}`);
  stations.sort((a, b) => ((STATIONS[a.code] || {}).order ?? 99) - ((STATIONS[b.code] || {}).order ?? 99));
  return {
    observedDate: dates.level, previousDate: dates.change ?? null, lastYearDate: dates.vsLastYear ?? null, rainDate: dates.rainMm ?? null,
    forecastDates: fDates || [], stations, problems,
  };
}

// The feeds behind DHRW's charts are JavaScript object literals, not JSON. Read them as text; nothing is evaluated.
const objects = t => [...String(t).matchAll(/\{([^{}]*)\}/g)].map(m => {
  const o = {};
  for (const p of m[1].matchAll(/([A-Za-z_]\w*|\d{4})\s*:\s*("([^"]*)"|[^,]+)/g)) o[p[1]] = p[3] !== undefined ? p[3] : p[2].trim();
  return o;
});

// fetch_trend.php: the last ten daily readings. Its last three points echo the forecast values sent in the URL,
// so only days up to `observedDate` are kept as readings.
export function parseTrend(textIn, observedDate) {
  const out = [];
  for (const o of objects(textIn)) {
    const d = isoDate(o.f_date), v = num(o.val);
    if (!d || (observedDate && d > observedDate)) continue;
    out.push({ date: d, level: v === 0 ? null : v });   // the chart script treats 0 as "no reading"
  }
  out.sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = objects(textIn)[0] || {};
  return { days: out, alarm: num(first.alarm), flood: num(first.flood) };
}

// fetch_cs.php: the surveyed cross-section at the gauge, heights in metres above mean sea level (Ha Tien datum),
// with today's water line and the alarm and flood stages on the same datum.
export function parseCrossSection(textIn) {
  const o = objects(textIn), pts = [];
  for (const p of o) { const x = num(p.x), y = num(p.y); if (x !== null && y !== null) pts.push([x, y]); }
  if (pts.length < 3) throw new DhrwError('cross-section has fewer than three points');
  for (let i = 1; i < pts.length; i++) if (pts[i][0] < pts[i - 1][0]) throw new DhrwError('cross-section points are out of order');
  return { points: pts, waterMsl: num(o[0].w), alarmMsl: num(o[0].a), floodMsl: num(o[0].f) };
}

// fetch_data.php: one row per calendar day with the long-term mean and several years. 0.00 marks a missing day.
export function parseHydrograph(textIn) {
  const days = [];
  let alarm = null, flood = null;
  for (const o of objects(textIn)) {
    if (!/^\d\d-\d\d$/.test(o.Date || '')) continue;
    alarm ??= num(o.alarm); flood ??= num(o.flood);
    const years = {};
    for (const [k, v] of Object.entries(o)) if (/^\d{4}$/.test(k)) { const n = num(v); years[k] = n === null || n === 0 ? null : n; }
    const mean = num(o.Mean);
    days.push({ md: o.Date, mean: mean === 0 ? null : mean, years });
  }
  if (days.length < 300) throw new DhrwError(`hydrograph has ${days.length} days`);
  return { alarm, flood, days };
}

// "Zero Gauge Height = -1.02m MSL" on a station page → -1.02
export function parseGaugeZero(html) {
  const m = /Zero\s+(?:Gauge\s+Height|datuu?m)\s*=\s*([+-]?\d+(?:\.\d+)?)\s*m/i.exec(String(html));
  return m ? +m[1] : null;
}
