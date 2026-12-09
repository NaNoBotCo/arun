// The compute profile: the receipt's shape, repeatable outputs, the same answer on 1 and N workers, and no local names in what is written.
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { JOBS, BATCHES, jobById, runJob, runBatch, stats, plain, hashOut, spotsFor, SCHEMA, ROOT } from '../../tools/profile.mjs';

const D = p => new URL('../../' + p, import.meta.url);
const text = p => readFileSync(D(p), 'utf8');
const HEX = /^[0-9a-f]{64}$/;
const FILES = ['data/profile.json', 'data/profile.summary.json', 'data/profile.stencil.json', 'test/results/profile/profile.txt'];

test('stats: p50 and p95 only with 20 or more trials', () => {
  const few = stats([5, 1, 3, 2, 4]);
  assert.deepEqual([few.trials, few.min_ms, few.median_ms, few.max_ms], [5, 1, 3, 5]);
  assert.equal(few.p50_ms, undefined); assert.equal(few.p95_ms, undefined);
  const many = stats(Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(many.trials, 20); assert.equal(many.p50_ms, 11); assert.equal(many.p95_ms, 19);
});

test('hashing: typed arrays and key order do not matter, the tolerance does', () => {
  assert.equal(hashOut({ a: new Float32Array([1, 2]), b: 1 }), hashOut({ b: 1, a: [1, 2] }));
  assert.equal(hashOut({ x: 1 / 3 }, 9), hashOut({ x: 1 / 3 + 1e-12 }, 9));
  assert.notEqual(hashOut({ x: 1 / 3 }), hashOut({ x: 1 / 3 + 1e-12 }));
  assert.deepEqual(plain({ n: NaN, i: Infinity }), { n: 'NaN', i: 'Infinity' });
});

test('spots are the same for the same seed', () => {
  assert.deepEqual(spotsFor(50), spotsFor(50));
  assert.notDeepEqual(spotsFor(50), spotsFor(50, 1));
});

test('a job gives the same output hash on two runs with the same seed', () => {
  for (const id of ['nowcast-one-spot', 'river-forecast-scoring', 'shade-day-spot']) {
    const a = runJob(jobById(id), { fixedTrials: 2, warmup: 0 }), b = runJob(jobById(id), { fixedTrials: 2, warmup: 1 });
    assert.equal(a.output_sha256, b.output_sha256, id);
    assert.equal(a.output_exact_sha256, b.output_exact_sha256, id);
    assert.ok(a.identical_across_trials && a.bit_identical_across_trials, id);
    assert.match(a.output_sha256, HEX);
  }
});

test('1 worker and 3 workers give identical outputs on a tiny batch', async () => {
  for (const [id, units] of [['shade', 96], ['storms', 3]]) {
    const one = await runBatch(id, { workers: 1, units }), three = await runBatch(id, { workers: 3, units });
    assert.equal(one.results.length, units);
    assert.deepEqual(three.results, one.results, id);
    assert.equal(three.output_sha256, one.output_sha256, id);
    assert.equal(three.output_exact_sha256, one.output_exact_sha256, id);
  }
});

test('every job names its kernels and inputs, and has one of the four classes', () => {
  const classes = ['latency-critical', 'embarrassingly parallel', 'persistent data', 'offline'];
  assert.ok(JOBS.length >= 8);
  for (const j of JOBS) {
    assert.ok(classes.includes(j.cls), j.id); assert.ok(j.why.length > 10, j.id); assert.ok(j.entries.length && j.inputs.length, j.id);
    for (const f of [...j.entries, ...j.inputs]) assert.ok(existsSync(D(f)), f);
  }
  for (const b of Object.values(BATCHES)) assert.ok(b.units > 0 && b.entries.length && b.inputs.length);
});

const R = JSON.parse(text('data/profile.json'));

test('the receipt has the schema, a machine, jobs, arms and the Calculated block', () => {
  assert.equal(R.schema, SCHEMA); assert.equal(SCHEMA, 'arun.compute.profile.v1');
  for (const k of ['os', 'arch', 'cpu_model', 'logical_cores', 'performance_cores', 'memory_gb', 'node']) assert.ok(R.machine[k] !== undefined && R.machine[k] !== null, k);
  assert.ok(R.machine_in_use.includes('in use'));
  assert.equal(R.tolerance.significant_digits, 9);
  assert.deepEqual(R.jobs.map(j => j.id), JOBS.map(j => j.id));
  for (const j of R.jobs) {
    for (const k of ['name', 'what', 'class', 'class_reason', 'seed', 'warmup_runs', 'trials', 'trial_ms', 'peak_rss_mb', 'baseline_rss_mb', 'output_sha256', 'tolerance', 'setup_ms']) assert.ok(j[k] !== undefined, j.id + ' ' + k);
    assert.ok(j.kernels.length >= 1 && j.kernels.every(f => HEX.test(f.sha256) && !f.file.startsWith('/')), j.id);
    assert.ok(j.inputs.length >= 1 && j.inputs.every(f => HEX.test(f.sha256) && f.bytes > 0), j.id);
    assert.match(j.output_sha256, HEX); assert.equal(j.trial_ms.length, j.trials); assert.ok(j.trials >= 5);
    assert.equal(j.p95_ms !== undefined, j.trials >= 20, j.id); assert.equal(j.p50_ms !== undefined, j.trials >= 20, j.id);
    assert.ok(j.min_ms <= j.median_ms && j.median_ms <= j.max_ms);
    assert.ok(j.identical_across_trials, j.id);
    assert.ok(j.peak_rss_mb >= j.baseline_rss_mb);
  }
  for (const [id, b] of Object.entries(R.parallel.batches)) {
    assert.deepEqual(b.arms.map(a => a.workers), [1, 2, 4, 8], id);
    for (const a of b.arms) { assert.ok(a.trials >= 3, id); assert.ok(a.identical, id + ' ' + a.workers); assert.equal(a.output_sha256, b.arms[0].output_sha256); assert.ok(a.speedup_median > 0 && a.efficiency_median > 0 && a.startup_ms_max >= 0); }
    assert.equal(b.arms[0].speedup_median, 1);
  }
  assert.equal(R.calculated.label, 'Calculated');
  for (const r of R.calculated.rows) assert.ok(r.count > 0 && r.unit_s > 0 && r.count_basis && r.cpu_hours_one_core > 0, r.id);
  assert.ok(R.not_shown.length >= 4);
});

// The receipt was measured at commit b62b814. A kernel or input that changed after it is named here; the receipt's own
// hashes are checked against the files of that commit, so the receipt stands for the code that was timed.
// Changed since, and not timed again (a second timing run on 30 Nov was stopped by the machine's memory guard):
//   src/kernels/shade.js, src/render/sun.js  the sun's place now comes from the city pack (the same place for Phnom Penh)
//   src/kernels/river.js                     the range from past misses was added; the scoring that was timed is as it was
//   src/touch/reach.js                       8 Dec: buildings tied to streets 200 at a time instead of 1,500 (same result, smaller steps on a slow phone)
const MEASURED_AT = 'b62b814', CHANGED_SINCE = ['src/kernels/shade.js', 'src/render/sun.js', 'src/kernels/river.js', 'src/touch/reach.js'];
test('the receipt\'s kernel and input hashes are those of the commit that was timed', () => {
  const at = f => { try { return createHash('sha256').update(execFileSync('git', ['show', `${MEASURED_AT}:phnom-penh/${f}`], { cwd: D('.'), maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })).digest('hex'); } catch (e) { return null; } };
  const now = f => createHash('sha256').update(readFileSync(D(f))).digest('hex');
  const seen = new Set(), moved = [];
  for (const j of R.jobs) for (const f of [...j.kernels, ...j.inputs]) if (!seen.has(f.file)) {
    seen.add(f.file); const then = at(f.file);
    if (then !== null) assert.equal(then, f.sha256, f.file + ' at ' + MEASURED_AT);      // a checkout without that commit cannot check this
    if (now(f.file) !== f.sha256) moved.push(f.file);
  }
  assert.deepEqual(moved.sort(), CHANGED_SINCE.slice().sort(), 'files changed since the timing, and not named above');
});

test('the summary is under 2 kB and names the receipt it came from', () => {
  const raw = text('data/profile.summary.json'), S = JSON.parse(raw);
  assert.ok(Buffer.byteLength(raw) < 2048, Buffer.byteLength(raw) + ' bytes');
  assert.equal(S.receipt_sha256, createHash('sha256').update(readFileSync(D('data/profile.json'))).digest('hex'));
  assert.equal(S.jobs.length, R.jobs.length);
  for (const j of S.jobs) { const r = R.jobs.find(x => x.id === j.id); assert.equal(j.class, r.class); assert.equal(j.trials, r.trials); assert.ok(Math.abs(j.median_ms - r.median_ms) < 0.06); }
  assert.ok(S.machine && S.date && S.arms);
});

test('the stencil receipt is for the handoff\'s kernel and says it is not a city model', () => {
  const S = JSON.parse(text('data/profile.stencil.json'));
  assert.equal(S.kernel_sha256, '618dd0a16946ea23ef176630ccd2b48057382a93ceaf463fdb76cad4c39b968e');
  assert.ok(S.kernel_matches_handoff); assert.ok(/not a city model/.test(S.note));
  assert.ok(S.runs.length >= 6 && S.runs.every(r => r.results.length === 12));
});

test('nothing written holds a local path, the user name or the host name', () => {
  const bad = [os.userInfo().username, os.hostname().split('.')[0], os.homedir(), ROOT, '/Users/', '/home/', 'annikapeacock', '.local'].filter(s => s && s.length > 2);
  for (const f of FILES) { const t = text(f); for (const b of bad) assert.ok(!t.includes(b), `${f} contains ${b}`); }
});
