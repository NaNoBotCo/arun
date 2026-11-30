// The range made from a forecast's own past misses, and its test on days it had not seen.
// Small sets where the quantiles are worked out by hand, then the stored DHRW record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errors, quantile, range, around, rangeCheck, addDays } from '../../src/kernels/river.js';

const R = JSON.parse(readFileSync(new URL('../../data/river.json', import.meta.url), 'utf8'));
const C = '033401', KC = '019802', KK = '033402';
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m || ''} ${a} vs ${b}`);
// 20 days of a river standing at 5.00 m; the forecast made on day i for day i+1 is 5.00 + (i − 10) / 100
const flat = (n = 20) => Object.fromEntries(Array.from({ length: n }, (_, i) => {
  const d = addDays('2026-01-01', i);
  return [d, { observedDate: d, stations: [{ code: 'X', level: 5, forecast: [{ valid: addDays(d, 1), lead: 1, level: Math.round((5 + (i - 10) / 100) * 100) / 100 }] }] }];
}));

test('quantile: sorted, linear between the two nearest places', () => {
  assert.equal(quantile([], 0.5), null);
  assert.equal(quantile([7], 0.9), 7);
  assert.equal(quantile([4, 1, 3, 2], 0), 1);
  assert.equal(quantile([4, 1, 3, 2], 1), 4);
  near(quantile([4, 1, 3, 2], 0.5), 2.5);
  near(quantile([1, 2, 3, 4, 5], 0.1), 1.4);
  near(quantile([1, 2, 3, 4, 5], 0.9), 4.6);
});

test('errors by hand: forecast minus the later reading, only for days already read', () => {
  const B = flat(), e = errors(B, 'X', '2026-01-20');
  assert.equal(e[1].length, 19, 'forecasts from days 1–19 have their day read; the one from day 20 waits');
  near(Math.min(...e[1]), -0.1); near(Math.max(...e[1]), 0.08);
  assert.deepEqual([e[2].length, e[3].length], [0, 0]);
  assert.equal(errors(B, 'X', '2026-01-11')[1].length, 10);
});

test('range by hand: 19 misses from −0.10 to +0.08, 10th and 90th percentile', () => {
  const r = range(flat(), 'X', '2026-01-20');
  assert.equal(r[1].n, 19);
  near(r[1].lo, -0.082); near(r[1].hi, 0.062);
  assert.equal(r[2], null); assert.equal(r[3], null);
  const b = around(r[1], 5.05);
  near(b.lo, 4.988); near(b.hi, 5.132);
  assert.equal(around(null, 5), null);
  assert.equal(around(r[1], null), null);
  const wide = range(flat(), 'X', '2026-01-20', { lo: 0, hi: 1 });
  near(wide[1].lo, -0.1); near(wide[1].hi, 0.08);
});

test('too few misses: null, and the minimum can be changed', () => {
  assert.equal(range(flat(), 'X', '2026-01-20', { min: 20 })[1], null);
  assert.notEqual(range(flat(), 'X', '2026-01-20', { min: 19 })[1], null);
  assert.equal(range(flat(), 'X', '2026-01-10')[1], null, '9 misses');
  assert.deepEqual(range(R.bulletins, C, '2026-10-10'), { 1: null, 2: null, 3: null });
  assert.equal(range(R.bulletins, C, '2026-09-01')[1], null, 'before the first bulletin');
});

test('no leak: rewriting every bulletin after the day changes nothing about that day’s range', () => {
  for (const [B, code, d] of [[R.bulletins, C, '2026-11-10'], [R.bulletins, KC, '2026-10-25'], [flat(), 'X', '2026-01-16']]) {
    const before = JSON.stringify([errors(B, code, d), range(B, code, d), range(B, code, d, { method: 'trend' })]);
    const later = structuredClone(B);
    for (const k of Object.keys(later)) if (k > d) later[k].stations.forEach(s => { s.level = 99; s.forecast.forEach(f => { f.level = -99; }); });
    later['2099-01-01'] = { observedDate: '2099-01-01', stations: [{ code, level: 1, forecast: [] }] };
    assert.equal(JSON.stringify([errors(later, code, d), range(later, code, d), range(later, code, d, { method: 'trend' })]), before, `${code} ${d}`);
  }
});

test('rangeCheck by hand: the first test needs 15 misses, and each range is the one made that day', () => {
  const B = flat(), r = rangeCheck(B, 'X', { min: 15 });
  assert.ok(r.items.length > 0);
  assert.equal(r.items[0].day, '2026-01-16', 'the forecasts of days 1–15 are read by day 16: 15 misses');
  for (const it of r.items) {
    const cut = Object.fromEntries(Object.entries(B).filter(([d]) => d <= it.day));
    const b = around(range(cut, 'X', it.day)[it.lead], it.forecast);
    near(b.lo, it.lo); near(b.hi, it.hi);
    assert.equal(it.inside, it.reading >= it.lo - 1e-9 && it.reading <= it.hi + 1e-9);
    assert.equal(it.reading, 5);
  }
  assert.equal(r.leads[1].tested, r.items.length); assert.equal(r.leads[2].tested, 0); assert.equal(r.leads[2].share, null);
  assert.equal(r.inside, r.items.filter(x => x.inside).length);
});

test('rangeCheck on the stored record: the same numbers on two runs, counts add up', () => {
  for (const code of [C, KC, KK]) {
    const a = rangeCheck(R.bulletins, code), b = rangeCheck(structuredClone(R.bulletins), code);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    for (const L of [1, 2, 3]) {
      const l = a.items.filter(x => x.lead === L);
      assert.equal(a.leads[L].tested, l.length); assert.equal(a.leads[L].inside, l.filter(x => x.inside).length);
      assert.ok(a.leads[L].tested > 30 && a.leads[L].inside <= a.leads[L].tested);
    }
    assert.ok(a.items.every(x => Number.isFinite(x.lo) && Number.isFinite(x.hi) && Number.isFinite(x.reading) && x.lo <= x.hi));
  }
});

test('rangeCheck, 80% range at Chaktomuk and Kampong Cham: the counts as found', () => {
  const pick = r => [1, 2, 3].map(L => [r.leads[L].tested, r.leads[L].inside]);
  assert.deepEqual(pick(rangeCheck(R.bulletins, C)), [[43, 35], [41, 27], [39, 20]]);
  assert.deepEqual(pick(rangeCheck(R.bulletins, KC)), [[43, 37], [41, 35], [39, 29]]);
});

test('days without a reading do not break it: 5 Nov (no bulletin), 31 Oct (no Koh Khel reading)', () => {
  assert.ok(!R.bulletins['2026-11-05']);
  assert.ok(R.bulletins['2026-10-31'] && !R.bulletins['2026-10-31'].stations.some(s => s.code === KK), 'Koh Khel is not in the 31 Oct bulletin');
  const a = rangeCheck(R.bulletins, C), k = rangeCheck(R.bulletins, KK);
  assert.ok(!a.items.some(x => x.valid === '2026-11-05'), 'no reading that day, nothing to test against');
  assert.ok(!k.items.some(x => x.valid === '2026-10-31'));
  assert.ok(k.tested > 100);
  const e = errors(R.bulletins, KK, '2026-11-30');
  assert.ok(Object.values(e).every(l => l.every(Number.isFinite)));
});

test('the same test for the two plain guesses', () => {
  const B = flat();
  const p = rangeCheck(B, 'X', { method: 'persistence' });
  assert.ok(p.items.length > 0 && p.items.every(x => x.forecast === 5 && x.lo === 5 && x.hi === 5 && x.inside));
  const t = rangeCheck(R.bulletins, C, { method: 'trend' });
  assert.deepEqual([1, 2, 3].map(L => [t.leads[L].tested, t.leads[L].inside]), [[42, 29], [40, 25], [38, 25]]);
});
