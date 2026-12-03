// ARUN live: real readings for the Phnom Penh page (nanobotco.github.io/arun/city/).
// GET /now   → { at, air: [{ name, lat, lon, pm25, at, by, licence }], weather: { t, rain, rh, wind, at }, sources }, cached 10 minutes
// GET /today → { at, weather: { current, hourly, units }, air: { current, hourly, units }, sensors, ok }: the weather model's and the air model's
//              hours from yesterday to two days ahead (Open-Meteo; CAMS for air) and the PM2.5 sensors reporting now (OpenAQ), cached 10 minutes
// GET /river → { latest, checked_at, ok, bulletins: { 'YYYY-MM-DD': bulletin }, source_url }: DHRW's river bulletins as parsed by src/live/dhrw.js
// Pages allowed to read it: the live site, localhost, and the addresses in ALLOW_ORIGINS (comma separated, wrangler.toml).
// The OpenAQ key stays here as a secret (OPENAQ_KEY); OpenAQ's terms say not to share it.
// With a KV namespace bound as RIVER, each day's bulletin is stored once under its date and a later, different
// version of the same day goes beside it; without one, /river serves today's bulletin from the edge cache.
import { parseBulletin, SOURCE } from '../src/live/dhrw.js';

const OAQ = 'https://api.openaq.org/v3';
const PP = { lat: 11.5564, lon: 104.9282 };
const SITE = 'https://nanobotco.github.io';
const DAYS = 14;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    const more = String((env && env.ALLOW_ORIGINS) || '').split(',').map(o => o.trim()).filter(Boolean);
    const allow = origin === SITE || more.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : SITE;
    const cors = { 'access-control-allow-origin': allow, vary: 'origin' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'access-control-allow-methods': 'GET' } });
    if (url.pathname === '/river') {
      const body = await river(env, ctx);
      return new Response(JSON.stringify(body), { status: body.bulletins && Object.keys(body.bulletins).length ? 200 : 503, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } });
    }
    if (url.pathname === '/today') {
      const cache = caches.default, key = new Request('https://arun-live.cache/today');
      let res = await cache.match(key);
      if (!res) {
        const body = await today(env);
        res = new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } });
        if (body.ok.weather || body.ok.air) ctx.waitUntil(cache.put(key, res.clone()));      // the edge cache takes a reply only when a model answered
      }
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    }
    if (url.pathname !== '/now') return new Response('not found', { status: 404, headers: cors });
    const cache = caches.default, key = new Request('https://arun-live.cache/now');
    let res = await cache.match(key);
    if (!res) {
      res = new Response(JSON.stringify(await build(env)), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
  // three times a morning and afternoon in Phnom Penh; a run that fails leaves the stored days as they are
  async scheduled(event, env) { await pull(env); },
};

const hex = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');

// fetch and parse today's bulletin; store it under its date unless that date is already stored
export async function pull(env, now = new Date()) {
  const at = now.toISOString(), kv = env.RIVER;
  let b, html;
  try {
    const r = await fetch(SOURCE, { headers: { 'user-agent': 'arun-live/1.0 (daily river bulletin)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    html = await r.text(); b = parseBulletin(html);
  } catch (e) {
    if (kv) await kv.put('dhrw:fail', JSON.stringify({ at, why: String(e && e.message || e).slice(0, 200) }));
    return { ok: false, why: String(e && e.message || e) };
  }
  const rec = { ...b, via: 'bulletintbl.php', fetched_at: at, raw_hash: await hex(html), backfilled: false };
  if (kv) {
    const key = 'dhrw:b:' + b.observedDate, was = await kv.get(key, 'json');
    if (!was) { await kv.put(key, JSON.stringify(rec)); await kv.put('dhrw:raw:' + b.observedDate, html); }
    else if (JSON.stringify(was.stations) !== JSON.stringify(rec.stations)) await kv.put(`dhrw:rev:${b.observedDate}:${at}`, JSON.stringify(rec));
    const latest = await kv.get('dhrw:latest');
    if (!latest || b.observedDate > latest) await kv.put('dhrw:latest', b.observedDate);
    await kv.put('dhrw:checked', at); await kv.delete('dhrw:fail');
  }
  return { ok: true, bulletin: rec };
}

async function river(env, ctx) {
  const kv = env.RIVER;
  if (!kv) {
    const cache = caches.default, key = new Request('https://arun-live.cache/river');
    const hit = await cache.match(key);
    if (hit) return hit.json();
    const p = await pull(env);
    const body = p.ok ? { latest: p.bulletin.observedDate, checked_at: p.bulletin.fetched_at, ok: true, bulletins: { [p.bulletin.observedDate]: p.bulletin }, source_url: SOURCE } : { ok: false, why: p.why, bulletins: {}, source_url: SOURCE };
    if (p.ok) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } })));
    return body;
  }
  let latest = await kv.get('dhrw:latest');
  if (!latest) { const p = await pull(env); if (p.ok) latest = p.bulletin.observedDate; }
  const out = { latest: latest || null, checked_at: await kv.get('dhrw:checked'), ok: true, bulletins: {}, source_url: SOURCE };
  const fail = await kv.get('dhrw:fail', 'json');
  if (fail) { out.ok = false; out.failed_at = fail.at; out.why = fail.why; }       // the stored days still go out, with the failure beside them
  if (latest) for (let i = 0; i < DAYS; i++) {
    const d = new Date(Date.parse(latest + 'T00:00:00Z') - i * 864e5).toISOString().slice(0, 10), b = await kv.get('dhrw:b:' + d, 'json');
    if (b) out.bulletins[d] = b;
  }
  return out;
}

// The two models' hours for the city centre, and the sensors. A source that fails is null with ok false; nothing is made up for it.
const WX = `https://api.open-meteo.com/v1/forecast?latitude=${PP.lat}&longitude=${PP.lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,wind_direction_10m,cloud_cover,weather_code&hourly=temperature_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,cloud_cover&past_days=1&forecast_days=3&timezone=Asia%2FPhnom_Penh`;
const AQ = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${PP.lat}&longitude=${PP.lon}&current=pm2_5,us_aqi&hourly=pm2_5,pm10,us_aqi&past_days=1&forecast_days=3&timezone=Asia%2FPhnom_Penh`;
async function model(url, source) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'arun-live/1.0' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d || !d.hourly || !Array.isArray(d.hourly.time) || !d.hourly.time.length) return null;
    return { source, cell: { lat: d.latitude, lon: d.longitude }, utc_offset_seconds: d.utc_offset_seconds, current: d.current || null, hourly: d.hourly, units: d.hourly_units || {}, fetched_at: new Date().toISOString() };
  } catch { return null; }
}
export async function today(env) {
  const [weather, air, now] = await Promise.all([
    model(WX, 'Open-Meteo forecast API (weather model, not a station)'),
    model(AQ, 'CAMS global air model through the Open-Meteo air-quality API (one cell of about 45 km for the whole city)'),
    build(env).catch(() => ({ air: [] })),
  ]);
  return { at: new Date().toISOString(), place: PP, tz: 'Asia/Phnom_Penh', weather, air, sensors: now.air || [], ok: { weather: !!weather, air: !!air, sensors: (now.air || []).length > 0 } };
}

async function build(env) {
  const H = { 'X-API-Key': env.OPENAQ_KEY, 'user-agent': 'arun-live/1.0' };
  const air = [];
  try {
    const locs = await (await fetch(`${OAQ}/locations?coordinates=${PP.lat},${PP.lon}&radius=25000&parameters_id=2&limit=100`, { headers: H })).json();
    const fresh = (locs.results || []).filter(l => l.datetimeLast && Date.now() - Date.parse(l.datetimeLast.utc) < 3 * 3600e3);
    for (const l of fresh.slice(0, 8)) {
      const pm = (l.sensors || []).find(s => s.parameter && s.parameter.name === 'pm25'); if (!pm) continue;
      const lt = await (await fetch(`${OAQ}/locations/${l.id}/latest`, { headers: H })).json();
      const m = (lt.results || []).find(r => r.sensorsId === pm.id); if (!m || m.value < 0) continue;
      air.push({ name: l.name, lat: l.coordinates.latitude, lon: l.coordinates.longitude, pm25: Math.round(m.value * 10) / 10, at: m.datetime.utc,
        by: (l.provider && l.provider.name) || '', licence: (l.licenses && l.licenses[0] && l.licenses[0].name) || '' });
    }
  } catch { /* the page shows what came back */ }
  let weather = null;
  try {
    const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${PP.lat}&longitude=${PP.lon}&current=temperature_2m,rain,relative_humidity_2m,wind_speed_10m&timezone=Asia%2FPhnom_Penh`)).json();
    const c = w.current; weather = { t: c.temperature_2m, rain: c.rain, rh: c.relative_humidity_2m, wind: c.wind_speed_10m, at: c.time };
  } catch { /* none */ }
  return { at: new Date().toISOString(), air, weather, sources: { air: 'OpenAQ', weather: 'Open-Meteo' } };
}
