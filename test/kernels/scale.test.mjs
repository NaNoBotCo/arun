import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { compare, publicArm, cities, serviceNames, ASSUMED } from '../../src/kernels/scale.js';
import { benchmarkStencil } from '../../src/kernels/e19.js';

test('same workload and accounting in both arms', () => {
  for (let n = 1; n <= 6; n++) {
    const r = compare(n, 8);
    assert.equal(r.arms[0].metrics.arrivals, r.arms[1].metrics.arrivals);
    for (const { metrics: m } of r.arms) assert.equal(m.arrivals, m.completed + m.running + m.queued);
  }
});

test('same capacity gives identical results', () => {
  const r = compare(3, 1);
  assert.equal(r.arms[0].digest, r.arms[1].digest);
});

test('deterministic, and bad inputs are rejected', () => {
  assert.deepEqual(compare(6, 8), compare(6, 8));
  assert.throws(() => compare(0, 8));
  assert.throws(() => compare(7, 8));
  assert.throws(() => compare(1, 33));
  assert.throws(() => compare(1, 0));
  assert.throws(() => compare(1.5, 8));
  assert.throws(() => compare('2', 8));
});

test('stencil reproducible', () => {
  assert.deepEqual(benchmarkStencil(64, 30), benchmarkStencil(64, 30));
});

// Reference: the handoff's own prototype/model.js, run from its folder on 2026-11-30 with 1 to 6 cities and 8 nodes.
// sha is the SHA-256 of JSON.stringify(compare(n, 8)).
const REFERENCE = {
  1: { sha: '839b6a66a512a991e210627dcfb8ff02b8ac6d6fe91a434173c14a4fb9ab31a8', digests: ['1c14c1739b25eca2', '53f549fddccfe342'], completed: [122, 133], queued: [17, 0], arrivals: 143 },
  2: { sha: 'e1340a776779726190a0af55800446d94fd5755176b22adbb4e2aa05348a6017', digests: ['a7996ce7aca1e6e0', '933f1c30eb389f2c'], completed: [126, 271], queued: [153, 0], arrivals: 283 },
  3: { sha: '103d7acc4c28d176d3fc7fa4e83d758af821f9a780be966ec508bd4f92892671', digests: ['55d260c2e46531fa', 'd2ff650ffeec7c9c'], completed: [126, 403], queued: [288, 0], arrivals: 418 },
  4: { sha: 'fa65abf7ca3ad04bda917f681c3581a6690249baf2e9a4fcc92aa2aeb90d13e0', digests: ['d5d6207934e1b9d0', '49bf76affb48c1db'], completed: [126, 530], queued: [434, 2], arrivals: 564 },
  5: { sha: '88519fc52acc5ace6b31b8a88b6c499c0d98621d3e83f7e09167802acc53e1fc', digests: ['011b61ad475d8d9a', '7598ffe87d6ce7b3'], completed: [126, 668], queued: [566, 0], arrivals: 696 },
  6: { sha: '09854371356ba96fe525b38806eb0ee74c8db9cac243a316030957753966bc85', digests: ['8422e40d8bb1a421', 'c58026eb581d6272'], completed: [126, 806], queued: [718, 10], arrivals: 848 },
};

test('compare() returns exactly what the handoff prototype returned for 1 to 6 cities and 8 nodes', () => {
  for (const [k, ref] of Object.entries(REFERENCE)) {
    const r = compare(Number(k), 8);
    assert.equal(createHash('sha256').update(JSON.stringify(r)).digest('hex'), ref.sha, `${k} cities`);
    assert.deepEqual(r.arms.map((a) => a.digest), ref.digests);
    assert.deepEqual(r.arms.map((a) => a.metrics.completed), ref.completed);
    assert.deepEqual(r.arms.map((a) => a.metrics.queued), ref.queued);
    assert.equal(r.arms[0].metrics.arrivals, ref.arrivals);
  }
});

test('the assumed numbers are the handoff numbers', () => {
  const r = compare(2, 8);
  assert.equal(r.assumptions.arrivals_per_h, 12);
  assert.equal(r.assumptions.slotsPerNode, 4);
  assert.equal(r.assumptions.horizon_h, 24);
  assert.deepEqual(r.assumptions.service_h, [...ASSUMED.service_h]);
  assert.equal(ASSUMED.requests_per_city_per_h * 2, r.assumptions.arrivals_per_h);
  assert.equal(cities.length, 6);
  assert.equal(serviceNames.length, 3);
});

test('publicArm carries counts, waits, slot-hours and the queue line, and no money', () => {
  const r = compare(3, 8);
  for (const arm of r.arms) {
    const p = publicArm(arm);
    assert.equal(p.arrived, p.completed + p.running + p.waiting);
    assert.equal(p.queue.length, 49);
    assert.ok(p.occupied_slot_h > 0);
    assert.ok(!/usd|revenue|price|cost|value/i.test(JSON.stringify(Object.keys(p))));
  }
});
