// A saved copy of the real day for the offline file: the worker's /today reply (weather model, air model, sensors),
// or, if the worker does not answer, the two models straight from Open-Meteo without sensors. -> data/today.json
import { writeFileSync } from 'node:fs';
import { here, D } from './city-lib.mjs';
// Phnom Penh asks the arun-live worker first (it adds the air sensors); another city has no worker and asks the two models directly
const LIVE = here.id && here.pack.live === null ? null : 'https://arun-live.nanobotco.workers.dev/today';
const PP = here.pack ? { lat: here.pack.weather_point.lat, lon: here.pack.weather_point.lon } : { lat: 11.5564, lon: 104.9282 }, TZ = here.pack ? here.pack.timezone.name : 'Asia/Phnom_Penh';
const get = async u => { const r = await fetch(u, { headers: { 'user-agent': 'arun-fetch/1.0', origin: 'https://nanobotco.github.io' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json(); };
let d = null;
try { if (LIVE) { d = await get(LIVE); if (!d.weather && !d.air) d = null; } } catch (e) { console.log('live route:', String(e.message).slice(0, 80)); }
if (!d) {
  const part = async (u, source) => { try { const x = await get(u); return { source, cell: { lat: x.latitude, lon: x.longitude }, utc_offset_seconds: x.utc_offset_seconds, current: x.current || null, hourly: x.hourly, units: x.hourly_units || {}, fetched_at: new Date().toISOString() }; } catch (e) { console.log(String(e.message).slice(0, 80)); return null; } };
  const weather = await part(`https://api.open-meteo.com/v1/forecast?latitude=${PP.lat}&longitude=${PP.lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,wind_direction_10m,cloud_cover,weather_code&hourly=temperature_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,cloud_cover&past_days=1&forecast_days=3&timezone=${encodeURIComponent(TZ)}`, 'Open-Meteo forecast API (weather model, not a station)');
  const air = await part(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${PP.lat}&longitude=${PP.lon}&current=pm2_5,us_aqi&hourly=pm2_5,pm10,us_aqi&past_days=1&forecast_days=3&timezone=${encodeURIComponent(TZ)}`, 'CAMS global air model through the Open-Meteo air-quality API (one cell of about 45 km for the whole city)');
  d = { at: new Date().toISOString(), place: PP, tz: TZ, weather, air, sensors: [], ok: { weather: !!weather, air: !!air, sensors: false } };
}
if (!d.weather && !d.air) { console.error('neither model answered; data/today.json left as it was'); process.exit(1); }
writeFileSync(D('today.json'), JSON.stringify(d));
console.log('data/today.json', d.at, 'weather hours', d.weather ? d.weather.hourly.time.length : 0, 'air hours', d.air ? d.air.hourly.time.length : 0, 'sensors', d.sensors.length);
