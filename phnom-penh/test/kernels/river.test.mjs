// What was known when, the baselines, and the scores, on the bulletins in data/river.json (fetched from DHRW)
// and on small made-up sets where the right answer can be worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readings, knownAt, baselines, pairs, score, waiting, freshness, toMsl, wetted, dayInPhnomPenh, addDays } from '../../src/kernels/river.js';

const R = JSON.parse(readFileSync(new URL('../../data/river.json', import.meta.url), 'utf8'));
const C = '033401';
const mk = (levels, start = '2026-01-01', fc = () => []) => Object.fromEntries(levels.map((v, i) => {
  const d = addDays(start, i);
  return [d, { observedDate: d, stations: [{ code: 'X', level: v, forecast: fc(d, v, i) }] }];
}));

test('the fetched record: 30 Nov reading 3.60 m, forecasts for 1–3 Dec still waiting for their days', () => {
  const k = knownAt(R.bulletins, C, '2026-11-30');
  assert.equal(k.issued, '2026-11-30'); assert.equal(k.level, 3.6); assert.equal(k.ageDays, 0);
  assert.deepEqual(k.forecast.map(f => [f.valid, f.level]), [['2026-12-01', 3.56], ['2026-12-02', 3.49], ['2026-12-03', 3.41]]);
  const p = pairs(R.bulletins, C).filter(x => x.issue === '2026-11-30');
  assert.equal(p.length, 3); assert.ok(p.every(x => x.observed === null));
});

test('a day without a bulletin (5 Nov 2026): the last reading is a day old, not zero', () => {
  assert.ok(!R.bulletins['2026-11-05'] && R.missing['2026-11-05']);
  const k = knownAt(R.bulletins, C, '2026-11-05');
  assert.equal(k.issued, '2026-11-04'); assert.equal(k.ageDays, 1); assert.equal(k.level, 4.3);
  assert.ok(!readings(R.bulletins, C).some(r => r.date === '2026-11-05'));
});

test('no reading before the first bulletin', () => {
  assert.equal(knownAt(R.bulletins, C, '2026-09-01'), null);
});

test('cutoff: bulletins dated after the cutoff change nothing known at the cutoff', () => {
  const cut = '2026-11-10';
  const before = JSON.stringify([knownAt(R.bulletins, C, cut), pairs(R.bulletins, C, cut), baselines(readings(R.bulletins, C, cut), cut)]);
  // rewrite every later bulletin and add one more
  const later = structuredClone(R.bulletins);
  for (const d of Object.keys(later)) if (d > cut) later[d].stations.forEach(s => { s.level = 99; s.forecast.forEach(f => { f.level = 99; }); });
  later['2026-12-25'] = { observedDate: '2026-12-25', stations: [{ code: C, level: 1, forecast: [] }] };
  assert.equal(JSON.stringify([knownAt(later, C, cut), pairs(later, C, cut), baselines(readings(later, C, cut), cut)]), before);
});

test('a forecast is not rewritten when its day arrives: the pair has both numbers', () => {
  const p = pairs(R.bulletins, C).find(x => x.issue === '2026-11-27' && x.lead === 3);
  assert.equal(p.valid, '2026-11-30'); assert.equal(p.official, 3.48); assert.equal(p.observed, 3.6);
  assert.equal(R.bulletins['2026-11-27'].stations.find(s => s.code === C).forecast[2].level, 3.48);
});

test('baselines by hand: persistence carries the last reading; trend carries the line through the last three', () => {
  const b = baselines([{ date: '2026-01-01', level: 5.0 }, { date: '2026-01-02', level: 4.9 }, { date: '2026-01-03', level: 4.8 }], '2026-01-03');
  assert.deepEqual(b, [
    { valid: '2026-01-04', lead: 1, persistence: 4.8, trend: 4.7 },
    { valid: '2026-01-05', lead: 2, persistence: 4.8, trend: 4.6 },
    { valid: '2026-01-06', lead: 3, persistence: 4.8, trend: 4.5 },
  ]);
  assert.equal(baselines([{ date: '2026-01-01', level: 5 }], '2026-01-03'), null, 'no reading on the issue day');
  assert.equal(baselines([{ date: '2026-01-03', level: 5 }], '2026-01-03')[0].trend, null, 'one reading has no slope');
});

test('scores by hand: a river falling 0.1 m a day, an official forecast that is always 0.02 m high', () => {
  const B = mk([5, 4.9, 4.8, 4.7, 4.6, 4.5, 4.4, 4.3], '2026-01-01', (d, v) => [1, 2, 3].map(l => ({ valid: addDays(d, l), lead: l, level: Math.round((v - 0.1 * l + 0.02) * 100) / 100 })));
  const s = score(pairs(B, 'X'));
  assert.equal(s.length, 3);
  for (const L of s) {
    assert.ok(Math.abs(L.official.mae - 0.02) < 1e-9); assert.ok(Math.abs(L.official.bias - 0.02) < 1e-9);
    assert.ok(Math.abs(L.persistence.mae - 0.1 * L.lead) < 1e-9);
    assert.ok(L.trend.mae < 1e-9, 'a straight river is a straight line');
  }
  assert.deepEqual(s.map(L => L.n), [6, 5, 4], 'issue days with two readings or more behind them and a reading ahead');
  assert.equal(waiting(pairs(B, 'X')), 6);
});

test('scores on the fetched record are finite, counted, and persistence is the worst of the three at Chaktomuk', () => {
  const s = score(pairs(R.bulletins, C));
  assert.equal(s.length, 3);
  for (const L of s) {
    assert.ok(L.n >= 50);
    for (const k of ['official', 'persistence', 'trend']) assert.ok(Number.isFinite(L[k].mae) && L[k].mae >= 0 && L[k].mae < 1);
    assert.ok(L.official.mae < L.persistence.mae);
  }
  assert.ok(s[0].official.mae < s[2].official.mae, 'three days ahead is harder than one');
});

test('a null reading or forecast is left out of the scores, not counted as zero', () => {
  const B = mk([5, 4.9, null, 4.7, 4.6], '2026-01-01', (d, v) => (v === null ? [] : [{ valid: addDays(d, 1), lead: 1, level: v }]));
  const p = pairs(B, 'X');
  assert.ok(p.every(x => x.observed !== 0 && x.official !== 0));
  assert.ok(score(p).every(L => Number.isFinite(L.official.mae)));
  assert.equal(p.find(x => x.valid === '2026-01-03').observed, null);
});

test('freshness: today or yesterday is current; older says how old', () => {
  assert.deepEqual(freshness('2026-11-30', '2026-11-30'), { ageDays: 0, state: 'current' });
  assert.deepEqual(freshness('2026-11-30', '2026-12-01'), { ageDays: 1, state: 'current' });
  assert.deepEqual(freshness('2026-11-30', '2026-12-04'), { ageDays: 4, state: 'old' });
});

test('the day in Phnom Penh turns at 17:00 UTC', () => {
  assert.equal(dayInPhnomPenh(Date.UTC(2026, 10, 30, 16, 59)), '2026-11-30');
  assert.equal(dayInPhnomPenh(Date.UTC(2026, 10, 30, 17, 0)), '2026-12-01');
});

test('gauge to sea level only where the zero is published', () => {
  assert.equal(toMsl(3.6, -1.02), 2.58); assert.equal(toMsl(3.6, null), null); assert.equal(toMsl(null, -1.02), null);
});

test('water width across a section', () => {
  const V = [[0, 10], [10, 0], [20, 10]];
  assert.deepEqual(wetted(V, 5), { width: 10, area: 25 });
  assert.deepEqual(wetted(V, 0), { width: 0, area: 0 });
  const x = R.chaktomuk.cross, w = wetted(x.points, x.waterMsl);
  assert.ok(w.width > 350 && w.width < 420, `Chaktomuk at 2.58 m: ${w.width.toFixed(0)} m of water`);
});
