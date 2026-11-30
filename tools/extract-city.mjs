// What the platform pages say about the city comes from the city page's own data files, read out of git at a named
// commit, so a count on the Observatory is the count in the file the city page was built from.
// node tools/extract-city.mjs --ref <published city commit>   → site/data/city.json
// Run when the city page is republished from a newer commit. The numbers are counted here, not typed.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
// Without --ref the same city commit is read again: the one recorded in site/data/city.json. The city branch
// runs ahead of what is published, so its tip is not the default; name the published commit with --ref.
let recorded = null;
try { recorded = JSON.parse(readFileSync(join(ROOT, 'site/data/city.json'), 'utf8')).from.commit; } catch { /* first run */ }
const REF = arg('--ref', recorded || 'origin/touch-draft');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const show = (path) => git('show', `${REF}:phnom-penh/${path}`);
const json = (path) => JSON.parse(show(path).toString('utf8'));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const commit = git('rev-parse', REF).toString().trim();
const committed = git('log', '-1', '--format=%cs', REF).toString().trim();

// the river kernel of that commit scores the forecasts, so these numbers equal the city page's
const dir = mkdtempSync(join(tmpdir(), 'arun-extract-'));
writeFileSync(join(dir, 'river.mjs'), show('src/kernels/river.js'));
const K = await import(pathToFileURL(join(dir, 'river.mjs')).href);

const riverBuf = show('data/river.json');
const R = JSON.parse(riverBuf.toString('utf8'));
const CODE = '033401'; // Chaktomuk, DHRW's own station number
const days = Object.keys(R.bulletins).sort();
const series = days.map((d) => {
  const s = (R.bulletins[d].stations || []).find((x) => x.code === CODE);
  return { date: d, level: s && s.level !== null && s.level !== undefined ? s.level : null, forecast: s ? (s.forecast || []).map((f) => ({ valid: f.valid, lead: f.lead, level: f.level })) : [] };
});
const pairs = K.pairs(R.bulletins, CODE);
const scores = K.score(pairs).map((L) => ({ lead: L.lead, n: L.n, official_cm: +(L.official.mae * 100).toFixed(1), trend_cm: +(L.trend.mae * 100).toFixed(1), persistence_cm: +(L.persistence.mae * 100).toFixed(1) }));
const latest = R.bulletins[R.latest];
const st = latest.stations.find((x) => x.code === CODE);
const gaps = [];
for (const [d, why] of Object.entries(R.missing || {})) gaps.push({ date: d, station: null, what: why });
for (const d of days) for (const s of R.bulletins[d].stations || []) if (s.level === null || s.level === undefined) gaps.push({ date: d, station: s.name, what: 'no reading' });
const first = days[0], last = days[days.length - 1];
const expected = K.dayDiff(last, first) + 1;

const buildings = json('data/buildings.json');
const signals = json('data/signals.json');
const buses = json('data/buses.json');
const panos = json('data/panos.json');
const panosOld = json('data/panos-old.json');
const landmarks = json('data/landmarks.json');
const places = json('data/places.json');
const pop = json('data/pop.json');
const year = (p) => String(p.date || '').slice(0, 4);
const kinds = {};
for (const p of places.pts) kinds[places.kinds[p[2]] || p[2]] = (kinds[places.kinds[p[2]] || p[2]] || 0) + 1;
const panoYears = {};
for (const p of Object.values(panos.panos)) panoYears[year(p)] = (panoYears[year(p)] || 0) + 1;

// Stored browser-check results on the city branch. A file is either { checks: [...] } or a bare list; each
// entry has ok. A result file that is not in that commit is left out, without a count of zero.
const tests = {};
const inCommit = new Set(git('ls-tree', '-r', '--name-only', REF, 'phnom-penh/test/results/touch/').toString().split('\n'));
for (const f of ['check', 'dive', 'gestures', 'light', 'reality', 'live-reality']) {
  if (!inCommit.has(`phnom-penh/test/results/touch/${f}.json`)) continue;
  const t = json(`test/results/touch/${f}.json`);
  const list = Array.isArray(t) ? t : t.checks || t.results || [];
  if (!list.length) continue;
  tests[f] = { at: Array.isArray(t) ? null : t.at || null, pass: list.filter((c) => c && c.ok === true).length, total: list.length };
}

const out = {
  from: { ref: REF, commit, committed, repo_path: 'phnom-penh/' },
  river: {
    provider: R.provider, source_url: R.source_url, licence: R.license, licence_note: R.license_note,
    station: { code: CODE, name: 'Chaktomuk', river: st.river, alarm_m: st.alarm, gauge_zero_m_msl: R.chaktomuk.zeroMsl },
    file_sha256: sha(riverBuf), record_hash: R.hash, fetched_at: R.fetched_at, parser: R.algorithm_version,
    first_day: first, latest_day: R.latest, bulletins: days.length, days_expected: expected,
    latest: { observed: latest.observedDate, level_m: st.level, change_m: st.change, vs_mean_m: st.vsMean, vs_last_year_m: st.vsLastYear, forecast: st.forecast, fetched_at: latest.fetched_at || R.fetched_at },
    gauges: latest.stations.map((s) => ({ code: s.code, name: s.name, river: s.river, level_m: s.level, change_m: s.change, alarm_m: s.alarm })),
    series, scores, forecasts_waiting: K.waiting(pairs), gaps,
  },
  counts: {
    buildings: { n: buildings.count, release: buildings.release, licence: buildings.licence, heights: buildings.stats || null },
    traffic_lights: { n: signals.n ?? signals.pts.length, fetched: signals.fetched, source: signals.source, licence: signals.licence },
    bus_lines: { n: buses.routes.length, stops: buses.stops.length, fetched: buses.fetched, source: buses.source, licence: buses.licence },
    street_photos: { corners: Object.keys(panos.panos).length, by_year: panoYears, max_dist_m: Math.max(...Object.values(panos.panos).map((p) => p.dist || 0)), older_set: Object.keys(panosOld.panos).length, fetched: panos.fetched, source: panos.source, licence: panos.licence },
    landmarks: { n: landmarks.length },
    places: { ...kinds, fetched: places.fetched, source: places.source, licence: places.licence },
    people: { n: pop.total, source: pop.source, licence: pop.licence },
  },
  tests,
};
mkdirSync(join(ROOT, 'site/data'), { recursive: true });
writeFileSync(join(ROOT, 'site/data/city.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`site/data/city.json from ${REF} ${commit.slice(0, 7)} (${committed}): Chaktomuk ${st.level} m on ${latest.observedDate}; ${days.length}/${expected} days; scores ${JSON.stringify(scores)}; buildings ${buildings.count}; gaps ${gaps.length}`);
