// The region view's arithmetic: node --test test/kernels/region.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { compare, compareStopped, at, line, clearedAt, receipt, config, SEED, ASSUMED } from '../../src/kernels/region.js';
import { simulate } from '../../../src/kernels/e19.js';

const sha = p => createHash('sha256').update(readFileSync(new URL(p, import.meta.url))).digest('hex');

test('the queue kernel is the laboratory file the handoff used', () => {
  assert.equal(sha('../../../src/kernels/e19.js'), '618dd0a16946ea23ef176630ccd2b48057382a93ceaf463fdb76cad4c39b968e');
});

test('both arms see the same requests, and every request is accounted for', () => {
  for (let n = 1; n <= 6; n++) {
    const c = compare(n, 8), [a, b] = c.arms;
    assert.equal(a.n, b.n);
    assert.deepEqual(Array.from(a.arrival), Array.from(b.arrival));
    for (const x of c.arms) for (const t of [0, 3.5, 12, 24]) { const s = at(x, t); assert.equal(s.arrived, s.done + s.running + s.waiting); }
    for (const x of c.arms) { const s = at(x, 24), m = x.metrics; assert.equal(s.arrived, m.arrivals); assert.equal(s.done, m.completed); assert.equal(s.running, m.running); assert.equal(s.waiting, m.queued); }
  }
});

test('the same capacity in both arms gives the same run', () => {
  const c = compare(3, 1);
  assert.equal(c.arms[0].digest, c.arms[1].digest);
});

test('repeatable, and bad inputs are refused', () => {
  assert.deepEqual(receipt(compare(6, 8)), receipt(compare(6, 8)));
  assert.throws(() => compare(0, 8)); assert.throws(() => compare(8, 8)); assert.throws(() => compare(1, 33)); assert.throws(() => compare(1.5, 8));
  assert.throws(() => compareStopped(1, 8, { from: 12, to: 9 }));
});

test('equal to the handoff prototype for one to six cities', async () => {
  // the handoff's own model, when its folder is on this machine (it is outside the repository)
  const p = new URL('../../../../arun/spec/industrial/handoff/prototype/model.js', import.meta.url);
  // the digests it gave on 30 Nov 2026, so the test still holds without that folder
  const REF = JSON.parse(readFileSync(new URL('./region.reference.json', import.meta.url)));
  for (let n = 1; n <= 6; n++) assert.deepEqual(compare(n, 8).arms.map(a => a.digest), REF[n], 'cities ' + n);
  if (existsSync(p)) { const m = await import(p.href); for (let n = 1; n <= 6; n++) assert.deepEqual(compare(n, 8).arms.map(a => a.digest), m.compare(n, 8).arms.map(a => a.digest)); }
});

test('slot-hours at the end of the day equal the kernel\'s own figure', () => {
  for (const n of [1, 4, 6]) for (const x of compare(n, 8).arms) assert.ok(Math.abs(at(x, 24).slotH - x.metrics.allocated_slot_h) < 1e-6);
});

test('a stop of no length changes nothing', () => {
  // the explicit job list is E19's own workload: with the clock untouched the run is the same run
  for (const n of [1, 3, 6]) {
    const c = compare(n, 8), cfgs = [1, 8].map(k => config(n, k));
    cfgs.forEach((cfg, i) => assert.equal(simulate(cfg, SEED).digest, c.arms[i].digest));
    const s = compareStopped(n, 8, { from: 9, to: 9 + 1e-12 });
    s.arms.forEach((a, i) => { for (const t of [6, 12, 18, 24]) { const p = at(a, t), q = at(c.arms[i], t); assert.equal(p.done, q.done); assert.equal(p.waiting, q.waiting); } });
  }
});

test('while the service is stopped nothing starts and nothing finishes', () => {
  const stop = { from: 9, to: 12 };
  for (const n of [1, 3, 6]) for (const a of compareStopped(n, 8, stop).arms) {
    for (let j = 0; j < a.n; j++) {
      if (a.start[j] >= 0) assert.ok(!(a.start[j] > stop.from && a.start[j] < stop.to), 'a start inside the stop');
      if (a.end[j] >= 0) assert.ok(!(a.end[j] > stop.from && a.end[j] < stop.to), 'an end inside the stop');
      if (a.start[j] >= 0) assert.ok(a.start[j] >= a.arrival[j] - 1e-9, 'started before it arrived');
    }
    const before = at(a, stop.from), mid = at(a, 10.5), after = at(a, stop.to - 1e-9);
    assert.equal(mid.done, before.done); assert.equal(after.done, before.done);
    assert.ok(after.waiting >= before.waiting);
    for (const t of [0, 5, 9, 10, 12, 15, 24]) { const s = at(a, t); assert.equal(s.arrived, s.done + s.running + s.waiting); }
  }
});

test('before the stop the run is the run without one', () => {
  const stop = { from: 9, to: 12 };
  for (const n of [2, 5]) { const c = compare(n, 8), s = compareStopped(n, 8, stop); s.arms.forEach((a, i) => { for (const t of [1, 4, 8.99]) { const p = at(a, t), q = at(c.arms[i], t); assert.deepEqual([p.arrived, p.done, p.running, p.waiting], [q.arrived, q.done, q.running, q.waiting]); } }); }
});

test('work done over the day is not created or lost by a stop', () => {
  // every request keeps its own hours of work; a stop only moves them later
  const stop = { from: 9, to: 12 }, n = 4, c = compare(n, 8), s = compareStopped(n, 8, stop);
  const a = s.arms[1], b = c.arms[1];
  for (let j = 0; j < a.n; j++) if (a.start[j] >= 0 && a.end[j] >= 0 && b.start[j] >= 0) {
    const lost = Math.max(0, Math.min(a.end[j], stop.to) - Math.max(a.start[j], stop.from));
    assert.ok(Math.abs((a.end[j] - a.start[j] - lost) - (b.end[j] - b.start[j])) < 1e-9);
  }
});

test('eight nodes clear the backlog after a stop; the chart and the receipt are plain data', () => {
  const stop = { from: 9, to: 12 }, s = compareStopped(3, 8, stop);
  const t8 = clearedAt(s.arms[1], stop);
  assert.ok(t8 !== null && t8 >= stop.to && t8 <= 24);
  const L = line(s.arms[1], 96); assert.equal(L.length, 97); assert.equal(L[0].waiting, 0);
  const r = receipt(s); assert.equal(r.label, 'Simulated'); assert.equal(r.arms.length, 2); assert.deepEqual(r.stopped, stop);
  assert.ok(!/usd|\$|price|revenue/i.test(JSON.stringify(r)), 'no money in the record');
  assert.equal(ASSUMED.per_city_per_h, 6);
});
