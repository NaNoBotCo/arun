// The worker's river route with a made-up store and a made-up DHRW: what is stored, what is left alone,
// and what goes out when the source is down or serves a page that is not a bulletin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { pull } from '../../live-worker/worker.js';

const TODAY = readFileSync(new URL('../fixtures/dhrw/bulletin-2026-11-30.html', import.meta.url), 'utf8');
const PAST = readFileSync(new URL('../fixtures/dhrw/bulletin-2026-11-27.html', import.meta.url), 'utf8');
function kv() {
  const m = new Map();
  return { m, async get(k, type) { const v = m.get(k); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); } };
}
const serve = page => { globalThis.fetch = async () => (typeof page === 'number' ? new Response('down', { status: page }) : new Response(page, { status: 200 })); };
const ctx = { waitUntil() {} };
const get = (env, path = '/river', origin = 'https://nanobotco.github.io') => worker.fetch(new Request('https://arun-live.example' + path, { headers: { origin } }), env, ctx);

test('a run stores the day once, with the hash of the page it read', async () => {
  const env = { RIVER: kv(), OPENAQ_KEY: 'secret-key' };
  serve(TODAY);
  const r = await pull(env, new Date('2026-11-30T01:15:00Z'));
  assert.equal(r.ok, true);
  const b = JSON.parse(env.RIVER.m.get('dhrw:b:2026-11-30'));
  assert.equal(b.stations.find(s => s.code === '033401').level, 3.6);
  assert.match(b.raw_hash, /^[0-9a-f]{64}$/); assert.equal(b.fetched_at, '2026-11-30T01:15:00.000Z');
  assert.equal(env.RIVER.m.get('dhrw:latest'), '2026-11-30');
  assert.equal(env.RIVER.m.get('dhrw:raw:2026-11-30'), TODAY);
  await pull(env, new Date('2026-11-30T04:15:00Z'));
  assert.equal(JSON.parse(env.RIVER.m.get('dhrw:b:2026-11-30')).fetched_at, '2026-11-30T01:15:00.000Z', 'the first copy stands');
  assert.equal([...env.RIVER.m.keys()].filter(k => k.startsWith('dhrw:rev:')).length, 0);
});

test('the same day served later with other numbers goes beside the first copy, not over it', async () => {
  const env = { RIVER: kv() };
  serve(TODAY); await pull(env, new Date('2026-11-30T01:15:00Z'));
  serve(TODAY.replace('>3.60</td>', '>3.62</td>')); await pull(env, new Date('2026-11-30T09:15:00Z'));
  assert.equal(JSON.parse(env.RIVER.m.get('dhrw:b:2026-11-30')).stations.find(s => s.code === '033401').level, 3.6);
  const rev = [...env.RIVER.m.keys()].filter(k => k.startsWith('dhrw:rev:2026-11-30'));
  assert.equal(rev.length, 1);
  assert.equal(JSON.parse(env.RIVER.m.get(rev[0])).stations.find(s => s.code === '033401').level, 3.62);
});

test('an older bulletin arriving after a newer one does not move the latest day back', async () => {
  const env = { RIVER: kv() };
  serve(TODAY); await pull(env); serve(PAST); await pull(env);
  assert.equal(env.RIVER.m.get('dhrw:latest'), '2026-11-30');
  assert.ok(env.RIVER.m.has('dhrw:b:2026-11-27'));
});

test('source down, rate limited, or not a bulletin: stored days go out unchanged, with the failure beside them', async () => {
  for (const bad of [500, 429, 403, '<html><body>maintenance</body></html>' + ' '.repeat(300), '']) {
    const env = { RIVER: kv() };
    serve(TODAY); await pull(env, new Date('2026-11-30T01:15:00Z'));
    serve(bad); const r = await pull(env, new Date('2026-12-01T01:15:00Z'));
    assert.equal(r.ok, false);
    const out = await (await get(env)).json();
    assert.equal(out.ok, false); assert.equal(out.failed_at, '2026-12-01T01:15:00.000Z');
    assert.equal(out.latest, '2026-11-30');
    assert.equal(out.bulletins['2026-11-30'].stations.find(s => s.code === '033401').level, 3.6);
    assert.ok(!JSON.stringify(out).includes('"level":0,'), 'no reading turned into zero');
    assert.ok(!('2026-12-01' in out.bulletins));
  }
});

test('nothing stored and the source down: 503 and no bulletins', async () => {
  const env = { RIVER: kv() }; serve(500);
  const res = await get(env);
  assert.equal(res.status, 503);
  assert.deepEqual((await res.json()).bulletins, {});
});

test('/river: the last days, the page allowed to read it, and no secret in the reply', async () => {
  const env = { RIVER: kv(), OPENAQ_KEY: 'secret-key' };
  serve(PAST); await pull(env); serve(TODAY); await pull(env);
  const res = await get(env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://nanobotco.github.io');
  const text = await res.text(), out = JSON.parse(text);
  assert.deepEqual(Object.keys(out.bulletins).sort(), ['2026-11-27', '2026-11-30']);
  assert.equal(out.source_url, 'https://www.dhrw-cam.org/bulletintbl.php');
  assert.ok(!text.includes('secret-key'));
  const other = await get(env, '/river', 'https://elsewhere.example');
  assert.equal(other.headers.get('access-control-allow-origin'), 'https://nanobotco.github.io', 'another site is not named in the reply');
});

test('a recovered source clears the failure', async () => {
  const env = { RIVER: kv() };
  serve(500); await pull(env); assert.ok(env.RIVER.m.has('dhrw:fail'));
  serve(TODAY); await pull(env); assert.ok(!env.RIVER.m.has('dhrw:fail'));
  assert.equal((await (await get(env)).json()).ok, true);
});
