// Compute profile of the city kernels, on the Phnom Penh data, on the machine that runs it.
//   node tools/profile.mjs                       whole run: jobs, parallel arms, receipt, text, summary
//   node tools/profile.mjs --job <id>            one job in this process (JSON on the last line)
//   node tools/profile.mjs --rerender            the text and the summary again from data/profile.json
//   node tools/profile.mjs --jobs-only           the jobs, nothing else (no files written)
// Each job runs in its own Node process, one at a time, so its peak memory is its own.
// Parallel arms run one batch on 1, 2, 4 and 8 worker threads with the same inputs and seeds.
// Writes data/profile.json, data/profile.summary.json and test/results/profile/profile.txt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, relative } from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { buildGraph } from '../src/kernels/route.js';
import { PROPOSED, snapToRoads } from '../src/kernels/sensors.js';
import { makeStorm } from '../src/kernels/storm.js';
import { warning, fitMotion, members, pointSummary } from '../src/kernels/nowcast.js';
import { observe, clearObsCache } from '../src/kernels/observe.js';
import { runScenario } from '../src/kernels/scenario.js';
import { BASELINE, configOf } from '../src/kernels/experiment.js';
import { evaluateOne, evaluateSet, HELDOUT } from '../src/kernels/evaluation.js';
import { prepare, flood, streetsUnder } from '../src/kernels/skyreach.js';
import * as SH from '../src/kernels/shade.js';
import * as RV from '../src/kernels/river.js';
import * as SIM from '../src/touch/sim.js';
import { makeFixture } from '../src/touch/fixture.js';
import * as K from '../src/touch/reach.js';
import { mulberry32 } from '../src/kernels/rng.js';

export const SCHEMA = 'arun.compute.profile.v1';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const here = fileURLToPath(import.meta.url);
const P = p => resolve(ROOT, p);
const sha = b => createHash('sha256').update(b).digest('hex');
const fileSha = rel => sha(readFileSync(P(rel)));
const ms = () => performance.now();
const mb = b => Math.round(b / 1048576 * 10) / 10;

// ---------- hashing outputs ----------
// Every output is turned into plain JSON (typed arrays to arrays, keys sorted). With `sig`, each number is
// rounded to that many significant digits first: the tolerance used when comparing outputs across runs.
export const TOLERANCE_SIG = 9;
export function plain(v, sig) {
  if (ArrayBuffer.isView(v)) return Array.from(v, x => plain(x, sig));
  if (Array.isArray(v)) return v.map(x => plain(x, sig));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = plain(v[k], sig); return o; }
  if (typeof v === 'number') return !Number.isFinite(v) ? String(v) : sig ? Number(v.toPrecision(sig)) : v;
  return v;
}
export const hashOut = (v, sig) => sha(JSON.stringify(plain(v, sig)));

// ---------- statistics ----------
const q = (s, p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))];
export function stats(times) {
  const s = [...times].sort((a, b) => a - b), r = x => Math.round(x * 1000) / 1000;
  const out = { trials: s.length, min_ms: r(s[0]), median_ms: r(q(s, 0.5)), max_ms: r(s[s.length - 1]) };
  if (s.length >= 20) { out.p50_ms = r(q(s, 0.5)); out.p95_ms = r(q(s, 0.95)); }
  return out;
}

// ---------- the data and what is made from it, once per process ----------
const memo = {};
const once = (k, f) => (k in memo ? memo[k] : (memo[k] = f()));
const raw = f => once('raw:' + f, () => JSON.parse(readFileSync(P('data/' + f))));
const geo = () => raw('geo.json');
const graph = () => once('graph', () => buildGraph(geo()));
const sensors = () => once('sensors', () => snapToRoads(PROPOSED, geo()).map(({ id, kind, ring, x, y }) => ({ id, kind, ring, x: Math.round(x), y: Math.round(y) })));
const fixture = () => once('fixture', () => makeFixture(geo(), graph()));
const terrain = () => once('terrain', () => raw('terrain.json'));
const prep = () => once('prep', () => prepare(terrain()));
const buildingsBin = () => once('bin', () => readFileSync(P('data/buildings.bin')));
const city = () => once('city', () => K.prepareCity(graph(), prep(), K.buildingCentres(buildingsBin())));
const shadeIndex = () => once('shade', () => SH.createShadeIndex(SH.decodeBuildings(buildingsBin()), 100));
const DAY = SH.dayStartUtc(2026, 11, 27);
const loc = (lon, lat) => ({ x: (lon - geo().origin.lon) * geo().kx, y: (lat - geo().origin.lat) * geo().ky });
const RISES = Array.from({ length: 29 }, (_, i) => i * 0.5);
const FAC = { x: -1500, y: -600, kind: 'hotel' };
const SPOTS12 = [[-1500, -600], [-4000, 2000], [-6500, -3000], [1500, 1000], [2500, -2500], [-9000, 500], [-2500, -4500], [500, 4000], [-5500, 5000], [3500, 3500], [-12000, -6000], [-800, 800]];
const BOX = { x0: -7000, x1: 5400, y0: -5600, y1: 5600 };   // the junction box of src/touch/sim.js pickJunctions: 12.4 km by 11.2 km
export const spotsFor = (n, seed = 20261130) => { const r = mulberry32(seed); return Array.from({ length: n }, () => ({ x: Math.round(BOX.x0 + r() * (BOX.x1 - BOX.x0)), y: Math.round(BOX.y0 + r() * (BOX.y1 - BOX.y0)) })); };

// the nearest point on a 20 m lattice that is outside every building footprint, searched outward from (x, y)
function openSpot(idx, at) {
  for (let r = 0; r < 40; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = Math.round(at.x / 20) * 20 + dx * 20, y = Math.round(at.y / 20) * 20 + dy * 20;
    if (SH.buildingAt(idx, x, y) < 0) return { x, y };
  }
  return at;
}

// ---------- the jobs ----------
// run() returns the output that is hashed. before() runs untimed before each trial.
export const JOBS = [
  {
    id: 'sim-48h', name: 'The 48 simulated hours', seed: 1,
    what: 'Traffic, queues, air quality and rain at 28 junctions for Friday and Saturday, in 5-minute steps (SIM.simulate). The page runs this at start-up.',
    entries: ['src/touch/sim.js'], inputs: ['data/geo.json', 'data/terrain.json'],
    setup() { const g = geo(), t = terrain().grid, o = g.origin; return { fx: fixture(), grid: { nx: 64, ny: 52, x0: (t.west - o.lon) * g.kx, x1: (t.east - o.lon) * g.kx, y0: (t.south - o.lat) * g.ky, y1: (t.north - o.lat) * g.ky } }; },
    run(c) { const S = SIM.simulate(geo(), { junctions: c.fx.junctions }, c.grid); return { N: S.N, J: S.J.map(j => ({ id: j.id, pm: j.pm, queue: j.queue, flow: j.flow, rain: j.rain, water: j.water })) }; },
    cls: 'latency-critical', why: 'Runs on the visitor\'s own device while the page opens; a person is waiting for the first frame.',
  },
  {
    id: 'junction-warnings', name: 'Rain warnings at 28 junctions', seed: 1,
    what: 'The nowcast ensemble for every junction against the simulated storm: when each junction is warned (makeFixture).',
    entries: ['src/touch/fixture.js'], inputs: ['data/geo.json'],
    setup() { return { g: geo(), gr: graph() }; },
    run(c) { clearObsCache(); return makeFixture(c.g, c.gr); },
    before() { clearObsCache(); },
    cls: 'offline', why: 'The page opens on a fixture made when the page is built (tools/build-touch.mjs); nothing waits for it.',
  },
  {
    id: 'nowcast-one-spot', name: 'Rain forecast at one spot', seed: 1,
    what: 'One 48-member nowcast ensemble at one place: the warning minute from the readings, then the forecast range at that minute (warning, members, pointSummary).',
    entries: ['src/kernels/nowcast.js'], inputs: ['data/geo.json'],
    setup() { const s = sensors(), roof = { id: 'roof', kind: 'roof', x: FAC.x, y: FAC.y }; return { obs: observe(makeStorm(1), [...s, roof], 1) }; },
    run(c) {
      const w = warning(c.obs, FAC, { p: 0.5, seed: 1 }), tq = w.tWarn >= 0 ? w.tWarn : 60, fit = fitMotion(c.obs.filter(o => o.kind !== 'roof'), tq);
      return { tWarn: w.tWarn, chance: w.chance, ps: fit ? pointSummary(c.obs.filter(o => o.kind !== 'roof'), tq, members(fit, 1), FAC.x, FAC.y, 60, 2) : null };
    },
    cls: 'latency-critical', why: 'A tap on a spot asks for it; it is short enough to run on the device.',
  },
  {
    id: 'storm-sweep-24', name: '24 practice storms', seed: 1,
    what: 'Each of the 24 practice storms, from the sensors\' readings to the warning and the lead time at one hotel (tools/sweep.mjs, runScenario).',
    entries: ['src/kernels/scenario.js'], inputs: ['data/geo.json'],
    setup() { return { s: sensors() }; },
    run(c) { return Array.from({ length: 24 }, (_, i) => { const r = runScenario({ seed: i + 1, sensors: c.s, facility: FAC }); return [i + 1, r.storm.headingDeg, r.storm.speedKmh, r.tHeavy, r.tWater, r.peakCm, r.network.tWarn, r.alone.tWarn, r.network.prep, r.alone.prep, r.gain]; }); },
    before() { clearObsCache(); },
    cls: 'embarrassingly parallel', why: 'Every storm is its own run with its own seed; a nightly batch needs no result from another storm.',
  },
  {
    id: 'unseen-storms-48', name: '48 unseen storms scored', seed: 101,
    what: 'The 48 held-out storms (seeds 101 to 148) at one hotel: warning, lead, forecast error and spread against what fell (evaluateSet, as the Laboratory and tools/spots.mjs).',
    entries: ['src/kernels/evaluation.js'], inputs: ['data/geo.json'],
    setup() { return { cfg: configOf(BASELINE, sensors()) }; },
    run(c) { return evaluateSet({ ...c.cfg, facility: FAC }, HELDOUT).rows; },
    before() { clearObsCache(); },
    cls: 'embarrassingly parallel', why: 'Independent storms and independent spots; the batch below runs 48 storms at 12 spots on 1 to 8 workers.',
  },
  {
    id: 'river-rise-ladder', name: 'What if the river rises', seed: 0,
    what: 'The flooded ground at each 0.5 m rise from 0 to 14 m, and the kilometres of mapped street under water at each (skyreach flood and streetsUnder, 29 steps).',
    entries: ['src/kernels/skyreach.js'], inputs: ['data/geo.json', 'data/terrain.json'],
    setup() { return { p: prep(), g: geo(), m: new Uint8Array(prep().N) }; },
    run(c) { return RISES.map(r => { flood(c.p, r, c.m); const u = streetsUnder(c.p, c.m, c.g); let n = 0; for (let i = 0; i < c.m.length; i++) n += c.m[i]; return { rise: r, cells: n, km: u.km, totalKm: u.totalKm }; }); },
    cls: 'latency-critical', why: 'The slider on the page re-runs one step per drag; the full ladder is shown here as 29 steps, a tap is one of them.',
  },
  {
    id: 'shade-day-spot', name: 'A day of shade at a spot', seed: 0,
    what: 'Is the open ground nearest the central market in shade, every 5 minutes from sunrise to sunset on 27 Nov 2026, with the building that casts it (shadeDay on 160,000 buildings).',
    entries: ['src/kernels/shade.js'], inputs: ['data/buildings.bin'],
    setup() { return { idx: shadeIndex(), at: openSpot(shadeIndex(), loc(104.921022, 11.569575)) }; },
    run(c) { return SH.shadeDay(c.idx, c.at.x, c.at.y, DAY, 5); },
    cls: 'latency-critical', why: 'A tap on the ground asks for it.',
  },
  {
    id: 'shade-day-street', name: 'A day of shade along a street', seed: 0,
    what: 'The shaded share of the longest mapped main road inside the junction box, every 15 minutes from sunrise to sunset (shadeAlongDay).',
    entries: ['src/kernels/shade.js'], inputs: ['data/geo.json', 'data/buildings.bin'],
    setup() {
      const g = geo(); let best = null, bl = 0;
      for (const p of g.major) { if (Math.abs(p[0] + 800) > 6200 || Math.abs(p[1]) > 5600) continue; let L = 0; for (let i = 2; i + 1 < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (L > bl) { bl = L; best = p; } }
      const pts = []; for (let i = 0; i + 1 < best.length; i += 2) pts.push([best[i], best[i + 1]]);
      return { idx: shadeIndex(), pts, metres: Math.round(bl) };
    },
    run(c) { return SH.shadeAlongDay(c.idx, c.pts, DAY, 15); },
    cls: 'latency-critical', why: 'Asked for on a street the visitor is looking at.',
  },
  {
    id: 'street-reach-spot', name: 'Ten minutes by tuk-tuk from a spot', seed: 0,
    what: 'Shortest times over the 31,868-node street graph from the market, with streets closed at a 5 m river rise, and the buildings reached in 10 minutes (reach, doorTimes).',
    entries: ['src/touch/reach.js'], inputs: ['data/geo.json', 'data/terrain.json', 'data/buildings.bin'],
    setup() { const c = city(), at = loc(104.921022, 11.569575); return { c, start: K.startAt(c, at.x, at.y), dist: new Float64Array(c.nN), closed: K.closedAt(c, 5), times: new Float32Array(c.nB) }; },
    run(c) { const settled = K.reach(c.c, c.start, 'tuk', c.closed, 600, c.dist); K.doorTimes(c.c, c.dist, 5, c.times); return { nodes: c.c.nN, settled, within: K.countWithin(c.times, 600) }; },
    cls: 'latency-critical', why: 'A tap on the ground asks for it.',
  },
  {
    id: 'reach-ladder-spot', name: 'Reach at every river rise from a spot', seed: 0,
    what: 'The same ten-minute reach from the market at each of 29 river rises, 0 to 14 m (reach sweep).',
    entries: ['src/touch/reach.js'], inputs: ['data/geo.json', 'data/terrain.json', 'data/buildings.bin'],
    setup() { const c = city(), at = loc(104.921022, 11.569575); return { c, start: K.startAt(c, at.x, at.y) }; },
    run(c) { return K.sweep(c.c, c.start, 'tuk', 600, RISES); },
    cls: 'embarrassingly parallel', why: 'One spot is independent of the next; the batch below runs it for hundreds of spots on 1 to 8 workers.',
  },
  {
    id: 'river-forecast-scoring', name: 'River forecasts scored', seed: 0,
    what: 'The official forecast and two plain baselines against the readings that came later, for all 7 gauges over 60 days of bulletins (river pairs and score).',
    entries: ['src/kernels/river.js'], inputs: ['data/river.json'],
    setup() { const b = raw('river.json').bulletins, codes = [...new Set(Object.values(b).flatMap(x => x.stations.map(s => s.code)))].sort(); return { b, codes }; },
    run(c) { return c.codes.map(code => { const pr = RV.pairs(c.b, code); return { code, pairs: pr.length, score: RV.score(pr) }; }); },
    cls: 'persistent data', why: 'It needs the stored bulletins of earlier days, and grows with each day\'s bulletin; it runs when a bulletin arrives.',
  },
];
export const jobById = id => JOBS.find(j => j.id === id);

// ---------- which source files a job reads ----------
function closure(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const src = readFileSync(P(entry), 'utf8');
  for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) closure(relative(ROOT, resolve(dirname(P(entry)), m[1])), seen);
  return seen;
}
export const kernelFiles = job => [...new Set(job.entries.flatMap(e => [...closure(e)]))].sort().map(file => ({ file, sha256: fileSha(file) }));
export const inputFiles = job => job.inputs.map(file => ({ file, bytes: readFileSync(P(file)).length, sha256: fileSha(file) }));

// ---------- one job, in this process ----------
export function runJob(job, { warmup = 2, minTrials = 5, maxTrials = 30, budgetMs = 12000, fixedTrials = 0 } = {}) {
  const base = process.resourceUsage().maxRSS * 1024;
  const t0 = ms(); const ctx = job.setup(); const setup_ms = ms() - t0;
  const one = () => { if (job.before) job.before(ctx); const a = ms(); const out = job.run(ctx); const t = ms() - a; return { t, out }; };
  for (let i = 0; i < warmup; i++) one();
  const times = [], exact = new Set(), tol = new Set();
  let n = fixedTrials || 0;
  for (let i = 0; !n || i < n; i++) {
    const r = one();
    times.push(r.t); exact.add(hashOut(r.out)); tol.add(hashOut(r.out, TOLERANCE_SIG));
    if (!fixedTrials && i === 0) n = Math.max(minTrials, Math.min(maxTrials, Math.ceil(budgetMs / Math.max(r.t, 0.05))));
  }
  const peak = process.resourceUsage().maxRSS * 1024;
  return {
    id: job.id, setup_ms: Math.round(setup_ms * 10) / 10, warmup_runs: warmup, ...stats(times), trial_ms: times.map(t => Math.round(t * 1000) / 1000),
    peak_rss_mb: mb(peak), baseline_rss_mb: mb(base),
    output_sha256: [...tol][0], output_exact_sha256: [...exact][0], identical_across_trials: tol.size === 1, bit_identical_across_trials: exact.size === 1,
    ...(job.id === 'shade-day-street' ? { note: `street of ${ctx.metres} m` } : {}),
  };
}

// ---------- the parallel batches ----------
// A batch is a list of independent units. The result of unit i is small and plain, so outputs can be hashed.
export const BATCHES = {
  'storms': {
    name: '48 unseen storms at 12 spots', units: 48, chunk: 1, seed: 101,
    what: 'Each unit is one held-out storm scored at the 12 hotel spots of tools/spots.mjs (576 storm-and-spot runs in all; the readings of a storm are made once and shared by its 12 spots).',
    entries: ['src/kernels/evaluation.js'], inputs: ['data/geo.json'], pairsPerUnit: 12,
    setup() { return { cfg: configOf(BASELINE, sensors()) }; },
    unit(c, i) { clearObsCache(); return SPOTS12.map(([x, y]) => { const r = evaluateOne({ ...c.cfg, facility: { x, y, kind: 'hotel' } }, HELDOUT[i]); return [r.seed, r.tWater, r.net, r.alone, r.prepNet, r.prepAlone, r.gain, r.netClass, r.aloneClass, r.err, r.spread, r.cover]; }); },
  },
  'ladder': {
    name: 'River-rise ladder at 192 spots', units: 192, chunk: 2, seed: 20261130,
    what: 'Each unit is the ten-minute reach from one spot at each of 29 river rises (reach sweep). The spots are drawn at random from the 12.4 km by 11.2 km junction box with the seed shown.',
    entries: ['src/touch/reach.js'], inputs: ['data/geo.json', 'data/terrain.json', 'data/buildings.bin'], pairsPerUnit: 1,
    setup() { return { c: city(), spots: spotsFor(192) }; },
    unit(c, i) { const s = c.spots[i], st = K.startAt(c.c, s.x, s.y); return K.sweep(c.c, st, 'tuk', 600, RISES).map(r => r.count); },
  },
  'shade': {
    name: 'A day of shade at 8,192 spots', units: 8192, chunk: 128, seed: 20261130,
    what: 'Each unit is one day of shade, every 5 minutes, at one spot drawn from the junction box with the seed shown (shadeDay).',
    entries: ['src/kernels/shade.js'], inputs: ['data/buildings.bin'], pairsPerUnit: 1,
    setup() { return { idx: shadeIndex(), spots: spotsFor(8192) }; },
    unit(c, i) { const s = c.spots[i], r = SH.shadeDay(c.idx, s.x, s.y, DAY, 5); return [r.sunMinutes, r.shadeMinutes, r.intervals.length]; },
  },
};

// the worker side
if (!isMainThread && workerData && workerData.profileBatch) {
  const B = BATCHES[workerData.profileBatch], t0 = ms(), c = B.setup();
  parentPort.postMessage({ t: 'ready', setup_ms: ms() - t0 });
  let busy = 0;
  parentPort.on('message', m => {
    if (m.t === 'stop') { parentPort.postMessage({ t: 'bye', busy_ms: busy }); process.exit(0); }
    const a = ms(), out = []; for (let i = m.from; i < m.to; i++) out.push(B.unit(c, i));
    const d = ms() - a; busy += d;
    parentPort.postMessage({ t: 'res', from: m.from, out });
  });
}

// the main side: one batch on n workers. The clock starts before the workers are made and stops when the
// last result is in; worker start-up and each worker's own data loading are inside it.
export function runBatch(id, { workers, units, chunk }) {
  const B = BATCHES[id], N = units ?? B.units; chunk = chunk ?? B.chunk ?? 1;
  return new Promise((ok, fail) => {
    const t0 = ms(), res = new Array(N), ws = [], exits = [], info = { ready: [], setup: [], busy: [] };
    let next = 0, got = 0, bye = 0;
    const give = w => { if (next >= N) { w.postMessage({ t: 'stop' }); return; } const from = next; next = Math.min(N, next + chunk); w.postMessage({ t: 'go', from, to: next }); };
    for (let k = 0; k < workers; k++) {
      const w = new Worker(here, { workerData: { profileBatch: id } });
      ws.push(w); exits.push(new Promise(r => w.once('exit', r)));
      w.on('error', fail);
      w.on('message', m => {
        if (m.t === 'ready') { info.ready.push(ms() - t0); info.setup.push(m.setup_ms); give(w); }
        else if (m.t === 'res') { m.out.forEach((o, j) => { res[m.from + j] = o; }); got += m.out.length; give(w); if (got === N) done(); }
        else if (m.t === 'bye') info.busy.push(m.busy_ms);
      });
    }
    function done() {
      const elapsed = ms() - t0, rss = process.memoryUsage().rss;
      Promise.all(exits).then(() => ok({ workers, units: N, elapsed_ms: elapsed, startup_ms_max: Math.max(...info.ready), data_load_ms_mean: info.setup.reduce((a, b) => a + b, 0) / info.setup.length, rss_mb: mb(rss), results: res, output_sha256: hashOut(res, TOLERANCE_SIG), output_exact_sha256: hashOut(res) }));
    }
  });
}

// ---------- the machine ----------
const sysctl = k => { try { return execFileSync('sysctl', ['-n', k], { encoding: 'utf8' }).trim(); } catch { return null; } };
export function machineInfo() {
  const c = os.cpus();
  const perf = sysctl('hw.perflevel0.logicalcpu'), eff = sysctl('hw.perflevel1.logicalcpu');
  return {
    os: `${os.type()} ${os.release()}`, arch: os.arch(), cpu_model: c[0] ? c[0].model : null, logical_cores: c.length,
    performance_cores: perf ? +perf : null, efficiency_cores: eff ? +eff : null, memory_gb: Math.round(os.totalmem() / 2 ** 30), node: process.version,
  };
}

// ---------- the nightly arithmetic ----------
// Every count is an assumption declared here. Unit times come from the measurements above. No other hardware.
export function calculate({ jobs, arms }) {
  const J = id => jobs.find(j => j.id === id), A = (b, n) => arms[b].arms.find(a => a.workers === n);
  const hours = s => s / 3600;
  const perUnit = b => { const a1 = A(b, 1); return (a1.median_ms - a1.startup_ms_max) / a1.units / 1000; };   // seconds, measured in the 1-worker arm
  const box = Math.round((BOX.x1 - BOX.x0) / 100) * Math.round((BOX.y1 - BOX.y0) / 100);
  const rows = [
    { id: 'storms-at-junctions', what: 'Every stored storm scored at every junction', count_basis: '72 stored storms (24 practice + 48 held-out) x 28 junctions = 2,016 storm-and-spot runs', count: 72 * 28, unit_s: perUnit('storms') / BATCHES.storms.pairsPerUnit, unit_from: 'storms batch, 1-worker arm, per storm-and-spot run, start-up taken out', batch: 'storms' },
    { id: 'ladder-every-cell', what: 'River-rise reach ladder for every 100 m cell', count_basis: `${box.toLocaleString('en')} cells of 100 m in the 12.4 km by 11.2 km junction box, 29 rises each`, count: box, unit_s: perUnit('ladder'), unit_from: 'ladder batch, 1-worker arm, per spot, start-up taken out', batch: 'ladder' },
    { id: 'shade-every-cell', what: 'A day of shade for every 100 m cell', count_basis: `${box.toLocaleString('en')} cells of 100 m in the same box, one day (27 Nov 2026)`, count: box, unit_s: perUnit('shade'), unit_from: 'shade batch, 1-worker arm, per spot, start-up taken out', batch: 'shade' },
    { id: 'river-scoring', what: 'River forecasts scored for all gauges, once a night', count_basis: '1 run of 7 gauges over the 60 stored days', count: 1, unit_s: J('river-forecast-scoring').median_ms / 1000, unit_from: 'job river-forecast-scoring, median', batch: null },
    { id: 'rise-ladder-global', what: 'The river-rise ladder for the whole city, once a night', count_basis: '1 run of 29 steps', count: 1, unit_s: J('river-rise-ladder').median_ms / 1000, unit_from: 'job river-rise-ladder, median', batch: null },
  ];
  for (const r of rows) {
    r.cpu_seconds = r.count * r.unit_s; r.cpu_hours_one_core = hours(r.cpu_seconds);
    if (r.batch) for (const n of [4, 8]) { const a = A(r.batch, n); r['wall_hours_' + n + '_workers'] = hours(r.cpu_seconds / a.speedup_median); r['speedup_used_' + n] = a.speedup_median; }
    else for (const n of [4, 8]) { r['wall_hours_' + n + '_workers'] = hours(r.cpu_seconds); r['speedup_used_' + n] = 1; }
  }
  const tot = k => rows.reduce((s, r) => s + r[k], 0);
  return { label: 'Calculated', note: 'Measured unit time x assumed count. Counts are assumptions, not demand. Wall time divides CPU time by the speed-up measured on this machine for the same kind of batch; the river rows are single runs and are not divided. Worker start-up is paid once per night and is under 5 seconds in the arms above.', rows, total_cpu_hours_one_core: tot('cpu_hours_one_core'), total_wall_hours_4_workers: tot('wall_hours_4_workers'), total_wall_hours_8_workers: tot('wall_hours_8_workers') };
}

// ---------- the readable text ----------
const f1 = x => (Math.round(x * 10) / 10).toLocaleString('en'), f2 = x => (Math.round(x * 100) / 100).toLocaleString('en');
export function render(R) {
  const L = [];
  const m = R.machine;
  L.push('ARUN compute profile, Phnom Penh city kernels', `Schema ${R.schema}, made ${R.created_at}`, '');
  L.push(`Machine: ${m.cpu_model}, ${m.performance_cores} performance + ${m.efficiency_cores} efficiency cores, ${m.memory_gb} GB, ${m.os} ${m.arch}, Node ${m.node}.`);
  L.push(R.machine_in_use, '');
  L.push('MEASURED: JOBS', 'One job per Node process, run one at a time. Milliseconds are for the job itself; set-up (reading data, building the street graph) is listed apart and runs once.', '');
  for (const j of R.jobs) {
    L.push(`${j.id}  ${j.name}`, `  ${j.what}`);
    const sp = j.p95_ms !== undefined ? `p50 ${f1(j.p50_ms)}  p95 ${f1(j.p95_ms)}` : `min ${f1(j.min_ms)}  median ${f1(j.median_ms)}  max ${f1(j.max_ms)}`;
    L.push(`  ${j.trials} timed trials after ${j.warmup_runs} warm-ups: ${sp} ms.  Set-up ${f1(j.setup_ms)} ms.  Peak memory ${f1(j.peak_rss_mb)} MB (a bare start is ${f1(j.baseline_rss_mb)} MB).`);
    L.push(`  Class: ${j.class}. ${j.class_reason}`);
    L.push(`  Output ${j.output_sha256.slice(0, 16)}, same in every trial: ${j.identical_across_trials ? 'yes' : 'NO'} (numbers rounded to ${R.tolerance.significant_digits} digits), bit for bit: ${j.bit_identical_across_trials ? 'yes' : 'no'}.  Seed ${j.seed}.`, '');
  }
  L.push('MEASURED: THE SAME BATCH ON 1, 2, 4 AND 8 WORKERS', R.parallel.note, '');
  for (const [id, b] of Object.entries(R.parallel.batches)) {
    L.push(`${id}  ${b.name}  (${b.units} units, seed ${b.seed})`, `  ${b.what}`, '  workers  median ms  min..max ms        speed-up  efficiency  start-up ms  same output');
    for (const a of b.arms) L.push(`  ${String(a.workers).padStart(7)}  ${String(Math.round(a.median_ms)).padStart(9)}  ${(Math.round(a.min_ms) + '..' + Math.round(a.max_ms)).padEnd(17)}  ${f2(a.speedup_median).padStart(8)}  ${(Math.round(a.efficiency_median * 100) + '%').padStart(10)}  ${String(Math.round(a.startup_ms_max)).padStart(11)}  ${a.identical ? 'yes' : 'NO'}`);
    L.push('');
  }
  L.push('CALCULATED: A DECLARED NIGHTLY BATCH', R.calculated.note, '');
  const sec = h => { const s = h * 3600; return s >= 120 ? f1(s / 60) + ' min' : f1(s) + ' s'; };
  L.push('  batch                                              count   unit ms    one core    4 workers    8 workers');
  for (const r of R.calculated.rows) L.push(`  ${r.what.padEnd(50)} ${r.count.toLocaleString('en').padStart(7)}  ${f2(r.unit_s * 1000).padStart(8)}  ${sec(r.cpu_hours_one_core).padStart(10)}  ${sec(r['wall_hours_4_workers']).padStart(11)}  ${sec(r['wall_hours_8_workers']).padStart(11)}`);
  L.push(`  ${'Total'.padEnd(50)} ${''.padStart(7)}  ${''.padStart(8)}  ${sec(R.calculated.total_cpu_hours_one_core).padStart(10)}  ${sec(R.calculated.total_wall_hours_4_workers).padStart(11)}  ${sec(R.calculated.total_wall_hours_8_workers).padStart(11)}`, '');
  L.push('  Columns: CPU time on one core of this machine, then wall time on 4 and on 8 workers using the speed-up measured above.', '');
  for (const r of R.calculated.rows) L.push(`  ${r.id}: ${r.count_basis}. Unit: ${r.unit_from}.`);
  L.push('', 'WHAT THIS DOES NOT SHOW', ...R.not_shown.map(s => '  ' + s), '');
  return L.join('\n');
}

// ---------- the whole run ----------
function rerender() {
  const json = readFileSync(P('data/profile.json'), 'utf8'), R = JSON.parse(json);
  writeFileSync(P('test/results/profile/profile.txt'), render(R));
  writeFileSync(P('data/profile.summary.json'), JSON.stringify(summary(R, sha(json))));
}

async function main() {
  const argv = process.argv.slice(2), has = k => argv.includes(k), arg = k => argv[argv.indexOf(k) + 1];
  if (has('--rerender')) { rerender(); return; }
  if (has('--job')) { const j = jobById(arg('--job')); if (!j) throw new Error('no job ' + arg('--job')); console.log('@@' + JSON.stringify(runJob(j, has('--trials') ? { fixedTrials: +arg('--trials') } : {}))); return; }
  const loads = [];
  const load = () => Math.round(os.loadavg()[0] * 100) / 100;
  loads.push(load());
  const jobs = [];
  for (const j of JOBS) {
    if (has('--only') && j.id !== arg('--only')) continue;
    const t = ms();
    const out = execFileSync(process.execPath, [here, '--job', j.id], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const r = JSON.parse(out.split('\n').find(l => l.startsWith('@@')).slice(2));
    jobs.push({ id: j.id, name: j.name, what: j.what, class: j.cls, class_reason: j.why, seed: j.seed, kernels: kernelFiles(j), inputs: inputFiles(j), tolerance: `numbers rounded to ${TOLERANCE_SIG} significant digits before hashing`, ...r, load_1min_before: load() });
    console.log(j.id, 'median', r.median_ms, 'ms', r.trials, 'trials', Math.round(ms() - t), 'ms wall');
  }
  if (has('--jobs-only')) return;

  // parallel arms: warm-up once per arm, then trials interleaved across arms so a busy minute hits all of them
  const WORKERS = [1, 2, 4, 8], TRIALS = +(has('--arm-trials') ? arg('--arm-trials') : 5);
  const batches = {};
  for (const id of Object.keys(BATCHES)) {
    const B = BATCHES[id], raw = Object.fromEntries(WORKERS.map(n => [n, []]));
    for (const n of WORKERS) await runBatch(id, { workers: n });
    for (let t = 0; t < TRIALS; t++) for (const n of WORKERS) { const l = load(); const r = await runBatch(id, { workers: n }); raw[n].push({ ...r, load: l }); }
    const ref = raw[1][0].output_sha256;
    const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
    const t1 = raw[1].map(r => r.elapsed_ms), m1 = med(t1);
    const arms = WORKERS.map(n => {
      const rs = raw[n], t = rs.map(r => r.elapsed_ms), mn = med(t);
      return { workers: n, units: B.units, trials: rs.length, trial_ms: t.map(Math.round), median_ms: Math.round(mn * 10) / 10, min_ms: Math.round(Math.min(...t) * 10) / 10, max_ms: Math.round(Math.max(...t) * 10) / 10,
        speedup_median: Math.round(m1 / mn * 100) / 100, speedup_best: Math.round(Math.min(...t1) / Math.min(...t) * 100) / 100, efficiency_median: Math.round(m1 / mn / n * 100) / 100,
        startup_ms_max: Math.round(med(rs.map(r => r.startup_ms_max)) * 10) / 10, data_load_ms_mean: Math.round(med(rs.map(r => r.data_load_ms_mean)) * 10) / 10, rss_mb_at_end: Math.max(...rs.map(r => r.rss_mb)),
        output_sha256: rs[0].output_sha256, identical: rs.every(r => r.output_sha256 === ref), bit_identical: rs.every(r => r.output_exact_sha256 === raw[1][0].output_exact_sha256), load_1min: rs.map(r => r.load) };
    });
    batches[id] = { name: B.name, what: B.what, units: B.units, units_per_message: B.chunk, seed: B.seed, kernels: kernelFiles(B), inputs: inputFiles(B), arms };
    console.log(id, arms.map(a => `${a.workers}w ${Math.round(a.median_ms)}ms x${a.speedup_median}`).join('  '));
  }
  loads.push(load());
  const arms = Object.fromEntries(Object.entries(batches).map(([k, b]) => [k, { arms: b.arms.map(a => ({ ...a, startup_ms_max: a.startup_ms_max })), units: b.units }]));
  const calculated = calculate({ jobs, arms });
  const R = {
    schema: SCHEMA, status: 'Measured, except the block labelled Calculated', created_at: new Date().toISOString(),
    machine: machineInfo(),
    machine_in_use: `The machine was in use by other work during timing (1-minute load average ${loads.join(' then ')}, ${os.cpus().length} logical cores). Timings carry that noise; the spread of every trial is in the receipt.`,
    harness: { file: 'tools/profile.mjs', sha256: fileSha('tools/profile.mjs'), commit_note: 'run from the working tree' },
    tolerance: { significant_digits: TOLERANCE_SIG, rule: 'Every number in an output is rounded to this many significant digits, then the output is hashed. The exact hash is stored too, and the same-machine trials are compared on both.' },
    method: { job_runs: 'One Node process per job, run one at a time. Warm-up runs are not timed. Trials count is set so about 12 s of trials are run (5 to 30). p50 and p95 appear only with 20 or more trials. Set-up (reading data, building graphs) is timed apart and left out of the trial time.', memory: 'Peak resident memory of the job\'s process (maxRSS), with the bare start for comparison.', arms: `One batch, same inputs and seeds, on 1, 2, 4 and 8 worker threads. One warm-up run per arm, then ${TRIALS} timed trials per arm, interleaved across arms. Elapsed time starts before the workers are made and stops when the last result is in, so worker start-up and each worker's data loading are inside it. Units are handed out one at a time to whichever worker is free.` },
    jobs,
    parallel: { note: 'Speed-up is the 1-worker median over the N-worker median, same machine, same batch. 4 workers is the 4 performance cores; 8 adds the 4 efficiency cores.', batches },
    calculated,
    not_shown: [
      'One laptop only. Nothing here says how any other machine, mini-PC, server or data centre would run these jobs.',
      'The machine was shared with other work, so times are likely slower than on an idle machine, and the spread is wide.',
      'The jobs run on a simulated storm, simulated sensors and simulated traffic. Nothing here is field-validated, and the counts in the Calculated block are declared by the author, not observed demand.',
      'No network, no disk beyond reading the data once, no browser, no phone. The page runs the latency-critical jobs on a phone, which is slower than this laptop.',
      'No GPU job was run; none of these kernels uses one.',
      'Storage and history growth, retries, alert delivery and uptime are not measured.',
    ],
  };
  const dataDir = P('data'), outDir = P('test/results/profile');
  mkdirSync(outDir, { recursive: true });
  const json = JSON.stringify(R, null, 1);
  writeFileSync(P('data/profile.json'), json);
  writeFileSync(P('test/results/profile/profile.txt'), render(R));
  writeFileSync(P('data/profile.summary.json'), JSON.stringify(summary(R, sha(json))));
  console.log('written', P('data/profile.json'));
}

export function summary(R, receiptSha) {
  const m = R.machine;
  return {
    schema: 'arun.compute.profile.summary.v1', date: R.created_at.slice(0, 10), receipt_sha256: receiptSha,
    machine: `${m.cpu_model}, ${m.performance_cores}P+${m.efficiency_cores}E cores, ${m.memory_gb} GB, Node ${m.node}`,
    jobs: R.jobs.map(j => ({ id: j.id, name: j.name, median_ms: Math.round(j.median_ms * 10) / 10, trials: j.trials, class: j.class })),
    arms: Object.fromEntries(Object.entries(R.parallel.batches).map(([k, b]) => [k, b.arms.map(a => [a.workers, a.speedup_median])])),
  };
}

if (isMainThread && process.argv[1] && resolve(process.argv[1]) === here) main().catch(e => { console.error(e); process.exit(1); });
