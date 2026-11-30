// Structure check for a city provisioning receipt (arun.city.provision.v1), from the handoff's tools/validate-city.mjs.
// node tools/validate-city.mjs cities/<id>/receipt.json
// It checks shape only. Artifact hashes are checked against the files in test/kernels/city-pack.test.mjs and by tools/city-build.mjs.
// Added to the handoff's checks, all structural: a feature's hash is empty or a sha256; each test result is pass or fail;
// start and finish are UTC timestamps; a completed receipt has features.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const path = process.argv[2];
if (!path) throw Error('Usage: node tools/validate-city.mjs cities/<id>/receipt.json');
const r = JSON.parse(await readFile(path, 'utf8'));
const isSha = v => typeof v === 'string' && /^[a-f0-9]{64}$/i.test(v);

assert.equal(r.schema, 'arun.city.provision.v1');
assert.ok(r.city);
assert.ok(['not_started', 'in_progress', 'completed', 'failed'].includes(r.status));
assert.ok(Array.isArray(r.features));
assert.ok(Array.isArray(r.tests));
assert.ok(Array.isArray(r.limitations));
assert.ok(new Set(r.features.map(f => f.id)).size === r.features.length, 'feature ids repeat');
for (const k of ['geometry', 'observations', 'forecast', 'scenarios', 'localization', 'sharing']) assert.ok(r.features.some(f => f.id === k), 'Missing ' + k);
for (const f of r.features) {
  assert.ok(['verified', 'partial', 'unavailable', 'failed'].includes(f.status), `${f.id}: status ${f.status}`);
  assert.ok(f.note, `${f.id}: note`);
  assert.ok(f.artifact_sha256 === null || f.artifact_sha256 === undefined || isSha(f.artifact_sha256), `${f.id}: artifact_sha256 is not a sha256`);
  if (f.status === 'verified') assert.ok(f.source && f.license && isSha(f.artifact_sha256), `${f.id}: verified needs source, license and sha256`);
}
for (const t of r.tests) assert.ok(['pass', 'fail'].includes(t.result), `test ${t.id}: result ${t.result}`);

if (r.status === 'completed') {
  assert.ok(r.engine_commit && isSha(r.artifact_sha256));
  const a = Date.parse(r.started_at), b = Date.parse(r.finished_at);
  assert.ok(Number.isFinite(a) && Number.isFinite(b) && b >= a);
  assert.ok(/Z$/.test(r.started_at) && /Z$/.test(r.finished_at), 'times are UTC');
  assert.ok(Number.isFinite(r.manual_minutes) && r.manual_minutes >= 0);
  assert.ok(typeof r.engine_changes === 'string');
  assert.ok(r.tests.length && r.tests.every(t => t.id && t.result && t.evidence));
  const hours = (b - a) / 3600000;
  console.log({
    city: r.city, hours, under24Hours: hours < 24,
    allFeaturesVerified: r.features.every(f => f.status === 'verified'),
    allTestsPass: r.tests.every(t => t.result === 'pass'),
    warning: 'Schema check only; verify artifact hashes, actual scope, rights and timing.',
  });
} else console.log({ city: r.city, status: r.status, warning: 'Not a completed deployment; no portability claim.' });
