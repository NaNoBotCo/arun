// Links to one view: what goes in comes out; anything malformed is dropped, not guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeView, decodeView } from '../../src/touch/link.js';

test('a river view survives the round trip', () => {
  const v = { what: 'today', at: '2026-11-30T07:40', m: -440, cam: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, sel: { kind: 'river' }, day: '2026-12-03', lang: 'km', hash: 'b4024e5a2dbd', recordDate: '2026-11-30' };
  const h = encodeView(v);
  assert.equal(h, '#v=1&m=-440&c=-1700,300,11500,-0.3,0.78&k=river&w=today&at=2026-11-30T07:40&d=2026-12-03&l=km&s=b4024e5a2dbd&r=2026-11-30');
  assert.deepEqual(decodeView(h), v);
});

test('cards that carry a place, a camera or a landmark', () => {
  for (const sel of [{ kind: 'j', i: 12 }, { kind: 'place', x: -250, y: 1310 }, { kind: 'lmk', id: 'wat-phnom' }, { kind: 'stop', i: 3 }, { kind: 'air' }])
    assert.deepEqual(decodeView(encodeView({ m: 0, sel })).sel, sel);
});

test('no card, no camera: the minute alone', () => {
  assert.deepEqual(decodeView(encodeView({ m: 600 })), { m: 600, what: 'storm' }, 'a link with no world named is one from the simulated storm');
  assert.equal(decodeView('#v=1&m=5&w=today&at=2026-11-30T25:99').at, undefined);
});

test('the minute stays inside the time bar', () => {
  assert.equal(decodeView('#v=1&m=999999', { m0: -900, m1: 1980 }).m, 1980);
  assert.equal(decodeView('#v=1&m=-999999', { m0: -900, m1: 1980 }).m, -900);
});

test('malformed parts are dropped', () => {
  assert.equal(decodeView(''), null);
  assert.equal(decodeView('#m=10'), null, 'no version, not one of these links');
  assert.equal(decodeView('#v=2&m=10'), null);
  const d = decodeView('#v=1&m=abc&c=1,2,3&k=<script>&d=2026-13-45&l=xx&s=zzzz&r=tomorrow&i=-4');
  assert.deepEqual(d, { what: 'storm' });
  assert.equal(decodeView('#v=1&k=j&i=1.5').sel, undefined);
  assert.equal(decodeView('#v=1&k=lmk&id=../../etc').sel, undefined);
  assert.equal(decodeView('#v=1&k=place&p=1,NaN').sel, undefined);
  assert.equal(decodeView('#v=1&c=0,0,11500,0,9').cam, undefined, 'a camera looking from under the ground');
  assert.equal(decodeView('#v=1&c=0,0,1e9,0,0.8').cam, undefined);
});

test('a card for a tapped thing travels in the link', () => {
  for (const kind of ['bld', 'street', 'park', 'wat', 'lake']) {
    const d = decodeView(encodeView({ m: -180, sel: { kind, x: 1234.4, y: -987.6, b: 5, layer: 2 }, what: 'today' }));
    assert.deepEqual(d.sel, { kind, x: 1234, y: -988 }, kind + ': the place on the ground, and nothing the page can find again from it');
    assert.equal(d.what, 'today');
  }
  for (const kind of ['signal', 'bus']) assert.deepEqual(decodeView(encodeView({ m: 0, sel: { kind, i: 7, x: 1, y: 2 } })).sel, { kind, i: 7 });
  assert.deepEqual(decodeView(encodeView({ m: 0, sel: { kind: 'sky' } })).sel, { kind: 'sky' });
  assert.equal(decodeView('#v=1&k=bld&p=12').sel, undefined);
  assert.equal(decodeView('#v=1&k=signal&i=-1').sel, undefined);
});
