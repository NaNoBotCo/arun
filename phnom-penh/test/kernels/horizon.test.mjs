// Horizon (options still open, with and without an earlier warning), the two-time records, and the motion policy.
// The handoff's two prototype files are held in test/fixtures/horizon/ as the reference: the kernels here must give
// the same values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../../src/kernels/horizon.js';
import * as T from '../../src/kernels/temporal.js';
import * as P from '../fixtures/horizon/prototype-horizon.mjs';
import * as PT from '../fixtures/horizon/prototype-temporal.mjs';
import { moveMs, createMotion } from '../../src/touch/motion.js';

const s = H.scenarioSet();
const strip = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'name' ? undefined : v)));

test('equal to the handoff prototype: scenarios, every snapshot, every comparison on a grid', () => {
  assert.deepEqual(s, P.scenarioSet());
  assert.deepEqual(H.scenarioSet(7, 31), P.scenarioSet(7, 31));
  for (let t = 0; t <= 40; t += 1) for (const th of [0.5, 0.8, 0.95, 1]) for (const b of [0, 1000, 3000, 5000])
    assert.deepEqual(strip(H.snapshot({ start: t, threshold: th, budget: b })), strip(P.snapshot({ start: t, threshold: th, budget: b })));
  for (let late = 0; late <= 36; late += 3) for (let lead = 0; lead <= 18; lead += 3)
    assert.deepEqual(strip(H.compare({ late, lead })), strip(P.compare({ late, lead })));
});
test('seeded scenarios are reproducible', () => assert.deepEqual(s, H.scenarioSet()));
test('nothing is possible once it is late enough', () => assert.equal(H.snapshot({ start: 100 }).available, 0));
test('an earlier time with the same information never has fewer open actions', () => { for (let t = 0; t < 35; t++) assert.ok(H.snapshot({ start: t }).available >= H.snapshot({ start: t + 1 }).available); });
test('no budget, no action', () => assert.equal(H.snapshot({ budget: 0 }).available, 0));
test('an action started too late still costs', () => assert.equal(H.evaluate(H.ACTIONS[0], s, 100).net, -H.ACTIONS[0].cost));
test('latest start is the exact boundary', () => { const a = H.ACTIONS[0], d = H.latestStart(a, s, 0.8); assert.ok(H.evaluate(a, s, d - 1e-8).success >= 0.8); assert.ok(H.evaluate(a, s, d + 1e-8).success < 0.8); });
test('no lead, no difference', () => { const r = H.compare({ lead: 0 }); assert.equal(r.incrementalNet, 0); assert.equal(r.additionalOptions, 0); assert.equal(r.serviceChange, 0); });
test('one action is chosen at each time: the difference is not a sum of overlapping benefits', () => { const r = H.compare({ late: 20, lead: 10 }); assert.equal(r.incrementalNet, (r.altChoice?.net ?? 0) - (r.baseChoice?.net ?? 0)); assert.ok(r.incrementalNet >= 0); });
test('lead is clipped at hour 0', () => assert.equal(H.compare({ late: 3, lead: 12 }).actualLead, 3));
test('bad input is refused', () => { assert.throws(() => H.scenarioSet(1, 0)); assert.throws(() => H.snapshot({ threshold: 0 })); assert.throws(() => H.compare({ lead: -1 })); });
test('there are cases where an earlier warning changes nothing, and the kernel reports them as nothing', () => {
  // every window still open at the late time: nothing more to open
  const a = H.compare({ late: 1, lead: 1 }); assert.equal(a.additionalOptions, 0);
  // so late that the earlier time is too late as well
  const b = H.compare({ late: 36, lead: 2 }); assert.equal(b.base.available, 0); assert.equal(b.alt.available, 0); assert.equal(b.incrementalNet, 0);
});
test('threads for the loom: one per disruption, in order of arrival, counts agree with evaluate()', () => {
  const late = 14, lead = 6, th = H.threads({ late, lead });
  assert.equal(th.length, s.length);
  for (let i = 1; i < th.length; i++) assert.ok(th[i].hour >= th[i - 1].hour);
  for (const a of H.ACTIONS) {
    const n = s.filter(x => late <= H.deadline(a, x)).length;
    assert.equal(n / s.length, H.evaluate(a, s, late).success);
  }
  // an earlier start can finish at least as many actions before any one disruption
  for (const t of th) assert.ok(t.early >= t.late);
  // an action over budget is left out of the count
  assert.ok(H.threads({ late: 0, lead: 0, budget: 1000 }).every(t => t.late <= 1));
});
test('the record of a run names everything it was made from, and its hash follows the inputs', async () => {
  const a = H.inputs({ late: 12, lead: 6 }), b = H.inputs({ late: 12, lead: 7 });
  assert.equal(a.model, H.VERSION); assert.equal(a.seed, 173); assert.equal(a.count, 240); assert.equal(a.actions.length, 5);
  assert.equal(await T.digest(a), await T.digest(H.inputs({ lead: 6, late: 12 })));
  assert.notEqual(await T.digest(a), await T.digest(b));
  assert.match(await T.digest(a), /^[0-9a-f]{64}$/);
});

const old = { id: 'a', availableAt: '2026-12-01T00:00:00Z', ingestedAt: '2026-12-01T01:00:00Z' }, late = { id: 'b', availableAt: '2026-12-01T00:00:00Z', ingestedAt: '2026-12-02T00:00:00Z' };
const f = { issuedAt: '2026-12-01T02:00:00Z', targetAt: '2026-12-02T02:00:00Z', modelVersion: 'fixture', seed: 1, inputs: [old], prediction: { x: 1 } };
test('what was known then leaves out what was taken in later', () => assert.deepEqual(T.knownAt([old, late], f.issuedAt), [old]));
test('a forecast cannot name an input taken in after it was issued', () => assert.throws(() => T.forecastRecord({ ...f, inputs: [late] })));
test('a forecast is about a later time than its own', () => assert.throws(() => T.forecastRecord({ ...f, targetAt: f.issuedAt })));
test('a time without its offset is refused', () => { assert.throws(() => T.knownAt([old], '2026-12-01T02:00:00')); assert.throws(() => T.knownAt([{ ...old, ingestedAt: '2026-12-01' }], f.issuedAt)); });
test('hash: the same for any key order, different after any change, equal to the prototype', async () => {
  assert.equal(T.canonical({ b: 2, a: 1 }), T.canonical({ a: 1, b: 2 }));
  const r = T.forecastRecord(f);
  assert.equal(await T.digest(r), await T.digest({ ...r }));
  assert.notEqual(await T.digest(r), await T.digest({ ...r, prediction: { x: 2 } }));
  assert.equal(await T.digest(r), await PT.digest(PT.forecastRecord(f)));
  assert.throws(() => T.canonical({ a: undefined })); assert.throws(() => T.canonical({ a: NaN }));
});

test('motion: the camera eases only in cinematic mode, or for a short step when a camera button is pressed', () => {
  const still = { reduced: false, cine: false }, cine = { reduced: false, cine: true }, red = { reduced: true, cine: false };
  assert.equal(moveMs(still, 'auto', 1400), 0);
  assert.equal(moveMs(still, 'button', 900), 600);
  assert.equal(moveMs(still, 'button', 400), 400);
  assert.equal(moveMs(cine, 'auto', 1400), 1400);
  assert.equal(moveMs(red, 'button', 900), 0);
  assert.equal(moveMs(red, 'auto', 1400), 0);
  assert.equal(moveMs(cine, 'auto', 0), 0);
});
test('motion: still unless the person chose otherwise; the choice is stored for the other pages', () => {
  const mem = new Map(), storage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  const q = s => new URLSearchParams(s);
  const m = createMotion({ query: q(''), storage });
  assert.equal(m.mode, 'still'); assert.equal(m.cine, false);
  let told = 0; m.on(() => told++);
  m.set('cine'); assert.equal(m.mode, 'cine'); assert.equal(mem.get('arun.motion'), 'cine'); assert.equal(told, 1);
  assert.equal(createMotion({ query: q(''), storage }).mode, 'cine');
  assert.equal(createMotion({ query: q('motion=still'), storage }).mode, 'still');
  assert.equal(createMotion({ query: q(''), fallback: 'cine', storage: { getItem: () => null, setItem() {} } }).mode, 'cine');
  const st = createMotion({ query: q('still=1&motion=cine'), storage });
  assert.equal(st.reduced, true); assert.equal(st.cine, false); assert.equal(st.ms('button', 500), 0);
  assert.equal(createMotion({ query: q('motion=whatever'), storage: { getItem: () => 'nonsense', setItem() {} } }).mode, 'still');
});
