// The front screen on real time: what is measured now and what the models say hour by hour, for today and tomorrow
// in Phnom Penh. Air: PM2.5 sensors reporting to OpenAQ (measured) and the CAMS air model's hours (calculated for
// hours gone, forecast for hours to come). Rain, temperature, wind: a weather model's hours (Open-Meteo), not a gauge.
// Nothing here is simulated; a source that did not answer shows as no recent data.
import * as SIM from './sim.js';
import { tag } from './evidence.js';
import { utcOffsetMs, tz } from './city.js';

const OFF = utcOffsetMs;                     // the city's offset from UTC (Phnom Penh: UTC+7 all year)
const pad = n => String(n).padStart(2, '0');
const hhmmOf = min => `${pad(Math.floor(((min % 1440) + 1440) % 1440 / 60))}:${pad(Math.floor(((min % 60) + 60) % 60))}`;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const AIR_NOTICE = 101;                     // US AQI 101: the start of "unhealthy for sensitive groups", where air advisories begin

export function createToday(saved, { w, esc, locale, now = () => Date.now() }) {
  let D = saved && (saved.weather || saved.air) ? saved : null, live = false;
  // the time bar's minute 0 is 15:00 today in Phnom Penh, so its left end (SIM.M0) is today's midnight
  const midnight = Math.floor((now() + OFF) / 864e5) * 864e5 - OFF, epoch = midnight + 15 * 3600e3;
  const mNow = () => (now() - epoch) / 60000;
  const isoHour = m => new Date(epoch + Math.floor(m / 60) * 3600e3 + OFF).toISOString().slice(0, 13) + ':00';
  const clockOf = m => hhmmOf(m + 900);
  const dayName = i => new Date(midnight + OFF + i * 864e5).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const at = (part, key, m) => { const h = D && D[part] && D[part].hourly; if (!h || !h[key]) return null; const i = h.time.indexOf(isoHour(m)); const v = i < 0 ? null : h[key][i]; return v === undefined ? null : v; };
  const kindAt = m => (m > mNow() + 30 ? 'forecast' : 'calc');     // the hour now and hours gone are the model's own reckoning, not a forecast
  const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  // sensors that reported in the last three hours
  function sensors() {
    const list = ((D && D.sensors) || []).filter(s => Number.isFinite(s.pm25) && now() - Date.parse(s.at) < 3 * 3600e3 && now() - Date.parse(s.at) > -3600e3);
    const pm = median(list.map(s => s.pm25));
    return { list, n: list.length, pm25: pm, aqi: pm === null ? null : SIM.aqi(pm), at: list.length ? list.map(s => s.at).sort().pop() : null };
  }
  // the air at minute m: the sensors when m is now and some reported, else the air model's hour
  function air(m) {
    const s = Math.abs(m - mNow()) <= 45 ? sensors() : { n: 0 };
    if (s.n) return { aqi: s.aqi, pm25: s.pm25, kind: 'measured', n: s.n };
    const a = at('air', 'us_aqi', m), pm = at('air', 'pm2_5', m);
    return a === null ? { aqi: null, pm25: null, kind: 'none' } : { aqi: Math.round(a), pm25: pm, kind: kindAt(m) };
  }
  function rain(m) {
    const mm = at('weather', 'precipitation', m);
    if (mm === null) return { mm: null, kind: 'none' };
    return { mm, prob: at('weather', 'precipitation_probability', m), temp: at('weather', 'temperature_2m', m), wind: at('weather', 'wind_speed_10m', m), dir: at('weather', 'wind_direction_10m', m), cloud: at('weather', 'cloud_cover', m), kind: kindAt(m) };
  }
  // what the forecasts say is coming in the next 24 hours; an empty list on a quiet day
  function alerts() {
    const out = [], m0 = Math.ceil(mNow() / 60) * 60;
    const s = sensors();
    if (s.n && s.aqi >= AIR_NOTICE) out.push({ kind: 'air', phase: 'a', m: mNow(), aqi: s.aqi, n: s.n });
    else for (let m = m0; m <= m0 + 1440 && m <= SIM.M1; m += 60) { const a = at('air', 'us_aqi', m); if (a !== null && a >= AIR_NOTICE) { out.push({ kind: 'air', phase: 'w', m, aqi: Math.round(a) }); break; } }
    for (let m = m0; m <= m0 + 1440 && m <= SIM.M1; m += 60) { const r = rain(m); if (r.mm !== null && r.mm >= 2 && (r.prob ?? 100) >= 50) { out.push({ kind: 'rain', phase: 'w', m, mm: r.mm, prob: r.prob }); break; } }
    return out;
  }
  const nextRain = () => { for (let m = Math.ceil(mNow() / 60) * 60; m <= SIM.M1; m += 60) { const r = rain(m); if (r.mm !== null && r.mm >= 0.3) return { m, ...r }; } return null; };
  const rainWord = mm => (mm === null ? '·' : mm < 0.2 ? w('vNone') : mm < 2.5 ? w('vLight') : mm < 10 ? w('vRain') : w('vHeavy'));
  const AQW = { good: 'vGood', moderate: 'vOk', usg: 'vPoor', unhealthy: 'vUnhealthy', veryUnhealthy: 'vVeryBad', hazardous: 'vHazardous' };
  const airWord = aqi => (aqi === null ? '·' : w(AQW[SIM.catOf(aqi).key] || 'vOk'));
  const whenOf = m => `${m >= 540 ? dayName(1).split(' ')[0] + ' ' : ''}${clockOf(m)}`;      // "16:00" today, "Tue 09:00" tomorrow

  function size(cv) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    return { c, W, H };
  }
  const FONT = '10px Kantumruy Pro, Noto Sans Thai, system-ui';
  function axis(c, X, W, H, m) {
    c.font = FONT; c.textBaseline = 'bottom'; c.fillStyle = 'rgba(183,192,207,.9)';
    for (let t = SIM.M0; t <= SIM.M1; t += 360) c.fillText(t === SIM.M0 || t === 540 ? dayName(t === 540 ? 1 : 0).split(' ')[0] : clockOf(t), X(t) + 2, H - 1);
    const n = mNow(); if (n >= SIM.M0 && n <= SIM.M1) { c.fillStyle = 'rgba(11,18,32,.38)'; c.fillRect(X(n), 0, W - X(n), H - 14); c.fillStyle = 'rgba(244,241,234,.8)'; c.fillRect(Math.round(X(n)), 0, 1, H - 14); }
    c.fillStyle = '#f5c451'; c.fillRect(Math.round(X(m)) - 1, 0, 2, H - 14);
  }
  function drawAir(cv, m) {
    if (!cv) return; const { c, W, H } = size(cv), X = t => 4 + (t - SIM.M0) / (SIM.M1 - SIM.M0) * (W - 8);
    let top = 60; for (let t = SIM.M0; t <= SIM.M1; t += 60) { const a = at('air', 'us_aqi', t); if (a !== null) top = Math.max(top, a); }
    const s = sensors(); if (s.n) top = Math.max(top, s.aqi); top = Math.min(320, top * 1.25);
    const Y = a => H - 16 - Math.min(1, a / top) * (H - 24);
    let lo = 0; for (const cat of SIM.CATS) { const hi = Math.min(top, cat.max); if (hi <= lo) break; c.fillStyle = cat.col + '38'; c.fillRect(0, Y(hi), W, Y(lo) - Y(hi)); lo = hi; }
    for (const [from, to, dash] of [[SIM.M0, mNow(), []], [mNow(), SIM.M1, [5, 4]]]) {
      c.strokeStyle = '#f4f1ea'; c.lineWidth = 2; c.setLineDash(dash); c.beginPath(); let pen = false;
      for (let t = Math.floor(from / 60) * 60; t <= to + 59; t += 60) { const a = at('air', 'us_aqi', t); if (a === null || t < SIM.M0 || t > SIM.M1) { pen = false; continue; } pen ? c.lineTo(X(t), Y(a)) : c.moveTo(X(t), Y(a)); pen = true; }
      c.stroke(); c.setLineDash([]);
    }
    if (s.n) for (const q of s.list) { const a = SIM.aqi(q.pm25); c.fillStyle = SIM.catOf(a).col; c.beginPath(); c.arc(X(mNow()), Y(a), 4, 0, 6.3); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 1.5; c.stroke(); }
    axis(c, X, W, H, m);
  }
  function drawRain(cv, m) {
    if (!cv) return; const { c, W, H } = size(cv), X = t => 4 + (t - SIM.M0) / (SIM.M1 - SIM.M0) * (W - 8);
    let top = 4; for (let t = SIM.M0; t <= SIM.M1; t += 60) { const r = at('weather', 'precipitation', t); if (r !== null) top = Math.max(top, r); }
    const Y = v => H - 16 - Math.min(1, v / top) * (H - 26), bw = Math.max(2, (W - 8) / 48 - 1);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, W, H - 14);
    for (let t = SIM.M0; t < SIM.M1; t += 60) { const r = at('weather', 'precipitation', t); if (r === null || r <= 0) continue; c.fillStyle = t > mNow() ? 'rgba(122,167,255,.75)' : '#7aa7ff'; c.fillRect(X(t), Y(r), bw, H - 16 - Y(r)); }
    c.strokeStyle = 'rgba(244,241,234,.55)'; c.lineWidth = 1.2; c.setLineDash([2, 3]); c.beginPath(); let pen = false;
    for (let t = SIM.M0; t <= SIM.M1; t += 60) { const p = at('weather', 'precipitation_probability', t); if (p === null) { pen = false; continue; } const y = H - 16 - p / 100 * (H - 26); pen ? c.lineTo(X(t) + bw / 2, y) : c.moveTo(X(t) + bw / 2, y); pen = true; }
    c.stroke(); c.setLineDash([]);
    c.font = FONT; c.textBaseline = 'top'; c.fillStyle = 'rgba(183,192,207,.9)'; c.fillText(`${top.toFixed(top < 10 ? 1 : 0)} mm`, 4, 2); c.textAlign = 'right'; c.fillText('100%', W - 4, 2); c.textAlign = 'left';
    axis(c, X, W, H, m);
  }

  const stamp = () => { const t = D && D.at ? new Date(D.at) : null; return t ? (live ? w('rvFresh', { t: t.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: tz }) }) : w('rvSaved', { d: t.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }) })) : ''; };
  const airHtml = () => `<h2>${esc(w('airTitle'))}</h2><div class="sub" id="ta-sub"></div>
    <div class="big"><b id="ta-v"></b><span class="cat" id="ta-c"></span></div><p class="fine" id="ta-s"></p>
    <div id="ta-list"></div>
    <h3 class="sec">${esc(w('tdTwoDays'))} ${tag(w, 'forecast', 'td-air')}</h3>
    <canvas class="chart" id="ta-chart" role="img" aria-label="${esc(w('tdTwoDays'))}"></canvas>
    <p class="fine" id="ta-n"></p><p class="fine">${esc(stamp())}</p>`;
  const rainHtml = () => `<h2>${esc(w('tRain'))}</h2><div class="sub" id="tr-sub"></div>
    <div class="big"><b id="tr2-v"></b><span>mm</span><span class="cat" id="tr2-p" style="background:#7aa7ff"></span></div><p class="fine" id="tr2-s"></p>
    <canvas class="chart" id="tr2-chart" role="img" aria-label="${esc(w('tRain'))}"></canvas>
    <div class="rv-key"><span><i style="background:#7aa7ff"></i>${esc(w('tdMm'))}</span><span><i class="dot" style="--c:rgba(244,241,234,.7)"></i>${esc(w('tdChance'))}</span></div>
    <div class="list" id="tr2-list"></div>
    <p class="fine">${esc(w('wxHow'))}</p><p class="fine">${esc(stamp())}</p>`;

  function update(root, kind, m) {
    if (kind === 'air') {
      const a = air(m), el = root.querySelector('#ta-v'); if (!el) return;
      root.querySelector('#ta-sub').innerHTML = tag(w, a.kind === 'none' ? 'none' : a.kind, a.kind === 'measured' ? 'td-sensors' : 'td-air') + `<span>${esc(a.kind === 'measured' ? w('tdSensorsN', { n: a.n }) : w('tdModelAir'))} · ${esc(whenOf(m))}</span>`;
      el.textContent = a.aqi === null ? '·' : a.aqi;
      const cat = a.aqi === null ? null : SIM.catOf(a.aqi), cc = root.querySelector('#ta-c'); cc.textContent = cat ? w(cat.key) : ''; cc.style.background = cat ? cat.col : 'transparent';
      root.querySelector('#ta-s').textContent = a.pm25 === null || a.pm25 === undefined ? '' : `PM2.5 ${a.pm25.toFixed(1)} µg/m³ · US EPA AQI`;
      const s = sensors(), box = root.querySelector('#ta-list');
      if (box.dataset.n !== String(s.n)) { box.dataset.n = String(s.n); box.innerHTML = s.n ? `<h3 class="sec">${esc(w('tdSensors'))} ${tag(w, 'measured', 'td-sensors')}</h3><div class="list">${s.list.map(q => { const aq = SIM.aqi(q.pm25), c = SIM.catOf(aq); return `<div><span>${esc(q.name)} · ${esc(new Date(q.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: tz }))}</span><b><i class="bdot" style="background:${c.col}"></i>${q.pm25} µg/m³ · AQI ${aq}</b></div>`; }).join('')}</div><p class="credit">${esc(w('airSrc'))} · <a href="https://openaq.org/" target="_blank" rel="noopener">OpenAQ</a></p>` : `<p class="fine">${esc(w('noSensors'))}</p>`; }
      const mod = at('air', 'us_aqi', mNow());
      root.querySelector('#ta-n').textContent = w('tdAirNote') + (s.n && mod !== null ? ' ' + w('tdAirBoth', { a: Math.round(mod), b: s.aqi }) : '');
      drawAir(root.querySelector('#ta-chart'), m);
    } else if (kind === 'rain') {
      const r = rain(m), el = root.querySelector('#tr2-v'); if (!el) return;
      root.querySelector('#tr-sub').innerHTML = tag(w, r.kind === 'none' ? 'none' : r.kind, 'td-wx') + `<span>${esc(w('tdModelWx'))} · ${esc(whenOf(m))}</span>`;
      el.textContent = r.mm === null ? '·' : r.mm.toFixed(1);
      const p = root.querySelector('#tr2-p'); p.textContent = r.prob === null || r.prob === undefined ? '' : w('tdChanceP', { p: r.prob }); p.style.display = p.textContent ? '' : 'none';
      const nx = nextRain(); root.querySelector('#tr2-s').textContent = nx ? w('tdNextRain', { t: whenOf(nx.m), mm: nx.mm.toFixed(1), p: nx.prob ?? '·' }) : (D && D.weather ? w('tdNoRain') : '');
      root.querySelector('#tr2-list').innerHTML = r.mm === null ? '' : [[w('temp'), `${r.temp} °C`], [w('windW'), `${r.wind} km/h · ${COMPASS[Math.round((r.dir ?? 0) / 45) % 8]}`], [w('tdCloud'), `${r.cloud}%`]].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
      drawRain(root.querySelector('#tr2-chart'), m);
    }
  }
  function evidence(id) {
    const got = D && D.at ? `${w('evGot')}: ${D.at}` : '';
    if (id === 'td-sensors') return { kind: 'measured', rows: [[w('evHow'), w('airHow')], [w('evUnit'), 'PM2.5 µg/m³ → US EPA AQI (2024)']], link: { href: 'https://openaq.org/' }, record: sensors().list.map(s => ({ type: 'observed', variable: 'PM2.5', value: s.pm25, unit: 'µg/m³', station: s.name, measured_at: s.at, provider: s.by, license: s.licence || null, geometry: [s.lon, s.lat] })) };
    if (id === 'td-air') return { kind: 'forecast', rows: [[w('evHow'), w('tdAirNote')], [w('evWho'), (D && D.air && D.air.source) || 'CAMS · Open-Meteo']], link: { href: 'https://open-meteo.com/en/docs/air-quality-api' }, record: D && D.air ? { type: 'forecast for hours ahead, modeled for hours gone', variable: 'PM2.5, US AQI', spatial_support: 'one model cell, about 45 km', cell: D.air.cell, fetched_at: D.air.fetched_at, hours: D.air.hourly.time.length } : null, got };
    if (id === 'td-wx') return { kind: 'forecast', rows: [[w('evHow'), w('wxHow')], [w('evWho'), (D && D.weather && D.weather.source) || 'Open-Meteo']], link: { href: 'https://open-meteo.com/' }, record: D && D.weather ? { type: 'forecast for hours ahead, modeled for hours gone', variable: 'precipitation, temperature, wind, cloud', spatial_support: 'one model cell', cell: D.weather.cell, fetched_at: D.weather.fetched_at, hours: D.weather.hourly.time.length } : null, got };
    return null;
  }
  return {
    epoch, midnight, mNow, clockOf, dayName, whenOf, air, rain, sensors, alerts, nextRain, airWord, rainWord, airHtml, rainHtml, update, evidence, drawAir, drawRain,
    merge(d) { if (d && (d.weather || d.air)) { D = d; live = true; return true; } return false; },
    get live() { return live; }, get data() { return D; }, get at() { return D ? D.at : null; },
    // hours of rain on the bar, for the time bar's rain lane
    rainHours() { const o = []; for (let m = SIM.M0; m < SIM.M1; m += 60) { const r = at('weather', 'precipitation', m); if (r !== null && r >= 0.3) o.push([m, r]); } return o; },
  };
}
