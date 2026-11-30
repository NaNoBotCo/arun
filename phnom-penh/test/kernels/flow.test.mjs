// Live traffic: the order corners are visited in, the reading of a Directions reply, and the totals. Made-up replies only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tour, chunks, readRoute, summary, LAPSE } from '../../src/touch/flow.js';

const toLocal = (lon, lat) => ({ x: lon * 1000, y: lat * 1000 });
const reply = (over = {}) => ({ code: 'Ok', routes: [{ geometry: { coordinates: [[0, 0], [1, 0], [2, 0], [2, 1]] }, legs: [
  { distance: 2000, duration: 400, duration_typical: 300, annotation: { distance: [1000, 1000], duration: [100, 300], speed: [10, 3.33], congestion: ['low', 'heavy'] } },
  { distance: 1000, duration: 100, duration_typical: 100, annotation: { distance: [1000], duration: [100], speed: [10], congestion: ['unknown'] } }], ...over }] });

test('corners are visited nearest first from the northernmost, each once', () => {
  const pts = [{ x: 0, y: 0 }, { x: 10, y: 100 }, { x: 0, y: 10 }, { x: 50, y: 90 }, { x: 5, y: 60 }];
  const o = tour(pts);
  assert.equal(o[0], 1); assert.deepEqual(o.slice().sort(), [0, 1, 2, 3, 4]);
  assert.deepEqual(o, [1, 4, 2, 0, 3]);
});

test('28 corners go out as 25 and 4, the second starting where the first ended', () => {
  const c = chunks([...Array(28).keys()], 25);
  assert.deepEqual(c.map(x => x.length), [25, 4]); assert.equal(c[1][0], c[0][24]);
  assert.deepEqual(chunks([0, 1, 2], 25), [[0, 1, 2]]);
});

test('a reply is read stretch by stretch, legs joined end to end', () => {
  const r = readRoute(reply(), toLocal);
  assert.equal(r.pts.length, 4); assert.deepEqual(r.dist, [1000, 1000, 1000]); assert.deepEqual(r.cong, ['low', 'heavy', 'unknown']);
  assert.deepEqual(r.legs.map(l => [l.km, Math.round(l.min * 60), Math.round(l.usualMin * 60)]), [[2, 400, 300], [1, 100, 100]]);
});

test('replies that are not a route, or whose stretches do not line up, are refused', () => {
  assert.equal(readRoute(null, toLocal), null);
  assert.equal(readRoute({ code: 'NoRoute', routes: [] }, toLocal), null);
  assert.equal(readRoute({ code: 'Ok', routes: [{ geometry: { coordinates: [[0, 0]] }, legs: [] }] }, toLocal), null);
  const bad = reply(); bad.routes[0].legs[1].annotation.distance = [];
  assert.equal(readRoute(bad, toLocal), null);
});

test('totals: kilometres, minutes now and usual, mean speed, share of length by congestion', () => {
  const s = summary([readRoute(reply(), toLocal)]);
  assert.equal(s.km, 3); assert.equal(Math.round(s.min * 60), 500); assert.equal(Math.round(s.usualMin * 60), 400);
  assert.ok(Math.abs(s.kmh - 3000 / 500 * 3.6) < 1e-9);
  assert.deepEqual(Object.fromEntries(Object.entries(s.share).map(([k, v]) => [k, Math.round(v * 100)])), { low: 33, heavy: 33, unknown: 33 });
});

test('a leg without a usual time: no usual total, not a zero', () => {
  const r = reply(); delete r.routes[0].legs[1].duration_typical;
  assert.equal(summary([readRoute(r, toLocal)]).usualMin, null);
});

test('the time lapse is stated as a number the page can show', () => { assert.ok(Number.isInteger(LAPSE) && LAPSE > 1); });
