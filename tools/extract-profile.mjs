// The "Measured on one laptop" table on Infrastructure comes from the compute receipt on the city branch
// (phnom-penh/data/profile.json, written by phnom-penh/tools/profile.mjs there), read out of git at a named commit.
//   node tools/extract-profile.mjs --ref <city commit or branch>   → site/data/profile.summary.json
// The numbers are copied, not typed. Without the file the page draws no table.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg('--ref', 'origin/touch-draft'), BATCH = arg('--batch', 'storms');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const raw = git('show', `${REF}:phnom-penh/data/profile.json`), p = JSON.parse(raw.toString('utf8'));
const m = p.machine, batch = p.parallel.batches[BATCH];
if (!batch) throw new Error(`extract-profile: no batch "${BATCH}" in the receipt`);
const out = {
  schema: 'arun.compute.profile.summary.v2',
  from: { commit: git('rev-parse', REF).toString().trim(), file: 'phnom-penh/data/profile.json' },
  date: p.created_at.slice(0, 10),
  receipt_sha256: createHash('sha256').update(raw).digest('hex'),
  machine: `${m.cpu_model}, ${m.performance_cores} performance and ${m.efficiency_cores} efficiency cores, ${m.memory_gb} GB, Node ${m.node}`,
  in_use: /in use/.test(p.machine_in_use || ''),
  jobs: p.jobs.map((j) => ({ id: j.id, name: j.name, class: j.class, median_ms: j.timing ? j.timing.median_ms ?? j.timing.p50_ms : j.median_ms, trials: j.timing ? j.timing.trials : j.trials })),
  parallel_name: batch.name,
  parallel: batch.arms.map((a) => ({ workers: a.workers, elapsed_ms: a.median_ms, speedup: a.speedup_median })),
  // the arithmetic block: measured unit time × a stated count. The counts are assumptions.
  calculated: { one_core_minutes: Math.round(p.calculated.total_cpu_hours_one_core * 600) / 10, four_workers_minutes: Math.round(p.calculated.total_wall_hours_4_workers * 600) / 10, rows: p.calculated.rows.map((r) => ({ id: r.id, what: r.what, count: r.count, count_basis: r.count_basis, unit_ms: Math.round(r.unit_s * 10000) / 10, cpu_seconds: Math.round(r.cpu_seconds * 10) / 10 })) },
};
if (out.jobs.some((j) => !(j.median_ms >= 0) || !(j.trials > 0))) throw new Error('extract-profile: a job has no median or trial count: ' + JSON.stringify(out.jobs.find((j) => !(j.median_ms >= 0) || !(j.trials > 0))));
writeFileSync(join(ROOT, 'site/data/profile.summary.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`profile: ${out.jobs.length} jobs, ${out.parallel.length} arms of "${out.parallel_name}", from ${out.from.commit.slice(0, 7)} → site/data/profile.summary.json`);
