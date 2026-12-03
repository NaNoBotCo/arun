// The worker's /today route with made-up upstreams: both models and the sensors, one model down, everything down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { today } from '../../live-worker/worker.js';

const fx = f => readFileSync(new URL('../fixtures/today/' + f, import.meta.url), 'utf8');
const WX = fx('open-meteo-weather-2026-11-30.json'), AQ = fx('open-meteo-air-2026-11-30.json');
const upstream = ({ wx = WX, aq = AQ, oaq = true } = {}) => { globalThis.fetch = async u => {
  const url = String(u);
  if (url.includes('air-quality-api.open-meteo.com')) return typeof aq === 'number' ? new Response('x', { status: aq }) : new Response(aq);
  if (url.includes('api.open-meteo.com')) return typeof wx === 'number' ? new Response('x', { status: wx }) : new Response(wx);
  if (url.includes('api.openaq.org')) {
    if (!oaq) return new Response('x', { status: 401 });
    if (url.includes('/latest')) return new Response(JSON.stringify({ results: [{ sensorsId: 7, value: 12.3, datetime: { utc: new Date().toISOString() } }] }));
    return new Response(JSON.stringify({ results: [{ id: 1, name: 'Test sensor', datetimeLast: { utc: new Date().toISOString() }, sensors: [{ id: 7, parameter: { name: 'pm25' } }], coordinates: { latitude: 11.56, longitude: 104.92 }, provider: { name: 'AirGradient' }, licenses: [{ name: 'CC BY-SA 4.0' }] }] }));
  }
  return new Response('x', { status: 404 });
}; };
globalThis.caches = { default: { m: new Map(), async match(k) { const v = this.m.get(k.url); return v ? v.clone() : undefined; }, async put(k, v) { this.m.set(k.url, v); } } };

test('both models and the sensors: hours from yesterday to two days ahead, as the sources gave them', async () => {
  upstream();
  const t = await today({ OPENAQ_KEY: 'secret-key' });
  assert.deepEqual(t.ok, { weather: true, air: true, sensors: true });
  assert.equal(t.weather.hourly.time.length, 96); assert.equal(t.weather.hourly.time[0], '2026-11-29T00:00');
  assert.equal(t.weather.current.temperature_2m, 32.1); assert.equal(t.weather.utc_offset_seconds, 25200);
  assert.equal(t.air.current.us_aqi, 30); assert.equal(t.air.current.pm2_5, 3.6);
  assert.equal(Math.max(...t.air.hourly.us_aqi), 50);
  assert.match(t.air.source, /CAMS/); assert.match(t.weather.source, /not a station/);
  assert.equal(t.sensors[0].pm25, 12.3); assert.equal(t.sensors[0].by, 'AirGradient');
  assert.ok(!JSON.stringify(t).includes('secret-key'));
});

test('the air model down: its part is null and flagged; the rest stands', async () => {
  upstream({ aq: 503 });
  const t = await today({ OPENAQ_KEY: 'k' });
  assert.equal(t.air, null); assert.equal(t.ok.air, false); assert.equal(t.ok.weather, true);
  assert.equal(t.weather.hourly.precipitation.length, 96);
});

test('a reply that is not a forecast is refused, not passed on', async () => {
  upstream({ wx: '{"error":true,"reason":"too many requests"}', aq: '<html>' });
  const t = await today({ OPENAQ_KEY: 'k' });
  assert.equal(t.weather, null); assert.equal(t.air, null);
});

test('sensors refused (key problem): no sensors, models stand, no key in the reply', async () => {
  upstream({ oaq: false });
  const t = await today({ OPENAQ_KEY: 'secret-key' });
  assert.deepEqual(t.sensors, []); assert.equal(t.ok.sensors, false); assert.equal(t.ok.air, true);
  assert.ok(!JSON.stringify(t).includes('secret-key'));
});

test('GET /today: JSON for the page, cached only when a model answered', async () => {
  globalThis.caches.default.m.clear(); upstream({ wx: 500, aq: 500, oaq: false });
  const ctx = { waitUntil(p) { return p; } };
  const r1 = await worker.fetch(new Request('https://x.example/today', { headers: { origin: 'https://nanobotco.github.io' } }), { OPENAQ_KEY: 'k' }, ctx);
  assert.equal(r1.status, 200); assert.equal(r1.headers.get('access-control-allow-origin'), 'https://nanobotco.github.io');
  assert.deepEqual((await r1.json()).ok, { weather: false, air: false, sensors: false });
  assert.equal(globalThis.caches.default.m.size, 0, 'an empty reply is not stored');
  upstream();
  const r2 = await worker.fetch(new Request('https://x.example/today'), { OPENAQ_KEY: 'k' }, ctx);
  assert.equal((await r2.json()).ok.weather, true);
  assert.equal(globalThis.caches.default.m.size, 1);
});

test('the feed answers the live site, this computer and the listed staging pages, and nobody else', async () => {
  upstream();
  const env = { ALLOW_ORIGINS: 'https://one.github.io, https://two.github.io' };
  const got = async (origin, e = env) => (await worker.fetch(new Request('https://x/none', { headers: { origin } }), e, {})).headers.get('access-control-allow-origin');
  for (const o of ['https://nanobotco.github.io', 'http://localhost:8790', 'http://127.0.0.1:8790', 'https://one.github.io', 'https://two.github.io']) assert.equal(await got(o), o);
  for (const o of ['https://three.github.io', 'http://127.0.0.1.evil.example', '']) assert.equal(await got(o), 'https://nanobotco.github.io');
  assert.equal(await got('https://one.github.io', {}), 'https://nanobotco.github.io');
});
