// Fetches DHRW's river bulletin (today's and, by date, earlier ones) and the three feeds behind its Chaktomuk charts,
// stores the raw pages under data/raw/dhrw/ with their SHA-256, and writes data/river.json for the page.
//   node tools/fetch-dhrw.mjs            today's bulletin + charts
//   node tools/fetch-dhrw.mjs --days 60  also the bulletins of the last 60 days, one request every 1.5 s
// A day already in data/river.json is left as first fetched; if DHRW now serves different numbers for it,
// the earlier version moves to `revisions` and both are there to compare.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBulletin, parseTrend, parseCrossSection, parseHydrograph, parseGaugeZero, STATIONS, PROVIDER, SOURCE, addDays, DhrwError } from '../src/live/dhrw.js';
import { ALGORITHM, canonical } from '../src/live/records.js';
import { dayInPhnomPenh } from '../src/kernels/river.js';
import { here, D, RAWP } from './city-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://www.dhrw-cam.org/';
const UA = 'arun-fetch/1.0 (research; daily river bulletin)';
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const DAYS = +(arg('--days') || 0), PAUSE = 1500;
// the gauge whose chart feeds are read: Chaktomuk unless a city pack names another (--station <code>, or the pack's gauge)
const C = arg('--station') || (here.pack && here.pack.gauge ? here.pack.gauge.station_code : '033401');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = s => createHash('sha256').update(s).digest('hex');

async function get(path, { post } = {}) {
  let last;
  for (let tryN = 0; tryN < 3; tryN++) {
    if (tryN) await sleep(2000 * tryN);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(BASE + path, {
        method: post ? 'POST' : 'GET', signal: ctl.signal,
        headers: { 'user-agent': UA, ...(post ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
        body: post ? new URLSearchParams(post).toString() : undefined,
      });
      if (r.status === 429 || r.status >= 500) { last = new Error(`${path}: HTTP ${r.status}`); continue; }
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return await r.text();
    } catch (e) { last = e; if (e.message && /HTTP 4/.test(e.message)) break; }
    finally { clearTimeout(t); }
  }
  throw last;
}

const fetchedAt = new Date().toISOString(), today = dayInPhnomPenh();
const rawDir = join(RAWP('dhrw'), fetchedAt.slice(0, 10));
await mkdir(rawDir, { recursive: true });
const keep = async (name, body) => { await writeFile(join(rawDir, name), body); return sha(body); };

const outPath = D('river.json');
let prev = null;
try { prev = JSON.parse(await readFile(outPath, 'utf8')); } catch { /* first run */ }
const out = prev || { schema: 1, bulletins: {}, revisions: [], missing: {} };
const log = [];

function put(day, parsed, meta) {
  const body = { ...parsed, ...meta };
  const was = out.bulletins[day];
  if (was) {
    if (canonical(was.stations) === canonical(parsed.stations)) return 'same';
    out.revisions.push({ day, replaced_at: fetchedAt, earlier: was });
    log.push(`${day}: numbers differ from the copy fetched ${was.fetched_at}; earlier copy moved to revisions`);
  }
  out.bulletins[day] = body; delete out.missing[day];
  return was ? 'revised' : 'new';
}

// today's bulletin
{
  const html = await get('bulletintbl.php'), hash = await keep('bulletintbl.html', html);
  const b = parseBulletin(html);
  const how = put(b.observedDate, b, { via: 'bulletintbl.php', fetched_at: fetchedAt, raw_hash: hash, backfilled: false });
  log.push(`bulletin ${b.observedDate}: ${how}, ${b.stations.length} stations${b.problems.length ? ', problems: ' + b.problems.join('; ') : ''}`);
  if (b.observedDate !== today) log.push(`the page's latest reading is dated ${b.observedDate}; today in Phnom Penh is ${today}`);
}
const latest = Object.keys(out.bulletins).sort().pop();

// earlier bulletins, by date, through the page's own date form
for (let i = 1; i <= DAYS; i++) {
  const day = addDays(latest, -i);
  if (out.bulletins[day]) continue;
  await sleep(PAUSE);
  try {
    const html = await get('bulletintable_cond.php', { post: { From: day } }), hash = await keep(`bulletin-${day}.html`, html);
    const b = parseBulletin(html);
    if (b.observedDate !== day) { out.missing[day] = `asked for ${day}, the page answered with ${b.observedDate}`; log.push(out.missing[day]); continue; }
    put(day, b, { via: 'bulletintable_cond.php', fetched_at: fetchedAt, raw_hash: hash, backfilled: true });
  } catch (e) {
    if (!(e instanceof DhrwError)) throw e;
    out.missing[day] = e.message; log.push(`${day}: no bulletin (${e.message})`);
  }
}

// Chaktomuk: ten-day readings, the surveyed cross-section, the year-by-year hydrograph, the gauge zero
const cur = out.bulletins[latest], st = cur.stations.find(s => s.code === C);
const chak = (C === '033401' ? out.chaktomuk : out.station_charts) || {};
try {
  await sleep(PAUSE);
  const f = st.forecast.map(x => x.level);
  const t = await get(`fetch_trend.php?StCode=${C}&f_date=${latest}&fd1=${f[0]}&fd2=${f[1]}&fd3=${f[2]}`);
  chak.trend = { ...parseTrend(t, latest), as_of: latest, fetched_at: fetchedAt, raw_hash: await keep(`trend-${C}.txt`, t), source_url: `${BASE}forecasting_trend.php?StCode=${C}` };
  await sleep(PAUSE);
  const c = await get(`fetch_cs.php?StCode=${C}`);
  chak.cross = { ...parseCrossSection(c), as_of: latest, fetched_at: fetchedAt, raw_hash: await keep(`cross-${C}.txt`, c), source_url: `${BASE}Schematic.php?StCode=${C}&StName=${encodeURIComponent(STATIONS[C].name)}` };
  await sleep(PAUSE);
  const h = await get(`fetch_data.php?StCode=${C}`);
  chak.hydro = { ...parseHydrograph(h), as_of: latest, fetched_at: fetchedAt, raw_hash: await keep(`hydro-${C}.txt`, h), source_url: `${BASE}stations.php?StCode=${C}&StName=${encodeURIComponent(STATIONS[C].name)}` };
  await sleep(PAUSE);
  const s = await get(`stations.php?StCode=${C}&StName=${encodeURIComponent(STATIONS[C].name)}`);
  const z = parseGaugeZero(s);
  if (z !== null) chak.zeroMsl = z;
  await keep(`station-${C}.html`, s);
} catch (e) { log.push(`${STATIONS[C].name} charts: ${e.message}; the earlier copy stays`); }

out.schema = 1; out.provider = PROVIDER; out.source_url = SOURCE; out.license = null;
out.license_note = 'dhrw-cam.org states no licence or terms of reuse (read 30 Nov 2026).';
out.algorithm_version = ALGORITHM; out.fetched_at = fetchedAt; out.latest = latest;
out.stations = Object.fromEntries(Object.entries(STATIONS).map(([k, s]) => [k, { name: s.name, river: s.river, order: s.order }]));
if (C === '033401') out.chaktomuk = chak; else { out.station_charts = chak; out.station_code = C; }
out.bulletins = Object.fromEntries(Object.keys(out.bulletins).sort().map(k => [k, out.bulletins[k]]));
delete out.hash;
out.hash = sha(canonical({ bulletins: out.bulletins, chaktomuk: out.chaktomuk, revisions: out.revisions }));

await writeFile(outPath + '.tmp', JSON.stringify(out));
await rename(outPath + '.tmp', outPath);
console.log(log.join('\n'));
console.log(`data/river.json: ${Object.keys(out.bulletins).length} bulletins, ${Object.keys(out.missing).length} days without one, ${out.revisions.length} revisions, snapshot ${out.hash.slice(0, 12)}`);
