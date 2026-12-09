// Fall into the street. From the 3D map a person lands inside the real 360° photo at a camera corner
// (Mapillary, CC BY-SA 4.0), full size: the map flies down to the corner while the photo opens from the
// camera's dot; moving the phone turns the view; the simulated hour's rain, evening light and water are
// drawn over the photo and say so; this corner's simulated readings sit under it; a pinch, the round
// button, Esc or the phone's back button rises back to the sky. The photo is real, everything drawn over
// it and every number is simulated (src/touch/sim.js).
import * as THREE from 'three';
import { createPano } from './pano.js';
import { HEAVY, KERB, QUEUE_ALERT, AQI_ALERT, catOf } from './sim.js';

export const DIVE_WORDS = {
  en: {
    up: 'Up to the sky', move: 'Move the phone to look around', hint: 'Drag to look around. Pinch to go back up.', hintGyro: 'Move the phone to look around. Pinch to go back up.',
    sim: 'Simulated', veh: 'vehicles', perMin: '/min', queue: 'queue', rain: 'rain', water: 'water',
    wx: 'Rain, water and evening light are drawn over the photo: simulated',
    photoBy: 'Real photo · {d} · {by} · Mapillary · CC BY-SA 4.0', fromCorner: '{m} m from the corner',
    then: 'See {y}', now: 'Back to {y}', street: 'Street view at {id}',
  },
  km: {
    up: 'ឡើង​ទៅ​លើ​មេឃ', move: 'រំកិល​ទូរស័ព្ទ​ដើម្បី​មើល​ជុំវិញ', hint: 'អូស​ដើម្បី​មើល​ជុំវិញ។ ច្បិច​ម្រាមដៃ​ពីរ​ចូល​គ្នា​ដើម្បី​ឡើង​វិញ។', hintGyro: 'រំកិល​ទូរស័ព្ទ​ដើម្បី​មើល​ជុំវិញ។ ច្បិច​ម្រាមដៃ​ពីរ​ចូល​គ្នា​ដើម្បី​ឡើង​វិញ។',
    sim: 'ក្លែង​ធ្វើ', veh: 'យានយន្ត', perMin: '/នាទី', queue: 'ជួរ', rain: 'ភ្លៀង', water: 'ទឹក',
    wx: 'ភ្លៀង ទឹក និង​ពន្លឺ​ពេល​ល្ងាច​ត្រូវ​បាន​គូរ​ពី​លើ​រូបថត៖ ក្លែង​ធ្វើ',
    photoBy: 'រូបថត​ពិត · {d} · {by} · Mapillary · CC BY-SA 4.0', fromCorner: '{m} ម៉ែត្រ​ពី​ផ្លូវ​ប្រសព្វ',
    then: 'មើល​ឆ្នាំ {y}', now: 'ត្រឡប់​ទៅ​ឆ្នាំ {y}', street: 'ទិដ្ឋភាព​ផ្លូវ​នៅ {id}',
  },
  th: {
    up: 'ขึ้นไปบนฟ้า', move: 'ขยับโทรศัพท์เพื่อมองรอบ ๆ', hint: 'ลากเพื่อมองรอบ ๆ หุบสองนิ้วเข้าหากันเพื่อกลับขึ้นไป', hintGyro: 'ขยับโทรศัพท์เพื่อมองรอบ ๆ หุบสองนิ้วเข้าหากันเพื่อกลับขึ้นไป',
    sim: 'จำลอง', veh: 'รถ', perMin: '/นาที', queue: 'แถว', rain: 'ฝน', water: 'น้ำ',
    wx: 'ฝน น้ำ และแสงยามค่ำ วาดทับบนภาพถ่าย: จำลอง',
    photoBy: 'ภาพจริง · {d} · {by} · Mapillary · CC BY-SA 4.0', fromCorner: 'ห่างจากทางแยก {m} ม.',
    then: 'ดูปี {y}', now: 'กลับไปปี {y}', street: 'มุมมองถนนที่ {id}',
  },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap180 = d => ((d + 180) % 360 + 360) % 360 - 180;
const inOut = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const outCubic = u => 1 - Math.pow(1 - u, 3);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CAM_H = 2.3;                       // metres: about where a 360° camera on a vehicle sits; sets how the drawn water lies on the street
const FLY = { dist: 330, el: 0.35, ms: 900 };
const LAND = -32;                        // degrees: the first glimpse looks down the street, then levels out

// where the phone points, from its orientation angles (radians): compass-free yaw (right is positive) and pitch (up is positive), degrees
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), _z = new THREE.Vector3(0, 0, 1), _f = new THREE.Vector3();
export function phoneLook(alpha, beta, gamma, orient = 0) {
  _e.set(beta, alpha, -gamma, 'YXZ'); _q.setFromEuler(_e).multiply(_q1).multiply(_q0.setFromAxisAngle(_z, -orient));
  _f.set(0, 0, -1).applyQuaternion(_q);
  return { yaw: Math.atan2(_f.x, -_f.z) * 180 / Math.PI, pitch: Math.asin(clamp(_f.y, -1, 1)) * 180 / Math.PI };
}

export function createDive({ root, world, getSim, panos, panosOld, getLang = () => 'en', getTime, reduced = false, calm = () => false, onEnter, onExit, nameOf = null, nightOf = null }) {
  const P = panos ? (panos.panos || panos) : null, PO = panosOld ? (panosOld.panos || panosOld) : null;
  const failed = new Set();
  const w = (k, v = {}) => { const s = (DIVE_WORDS[getLang()] || DIVE_WORDS.en)[k] ?? DIVE_WORDS.en[k] ?? k; return s.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? ''); };
  const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number), l = getLang(); return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(l === 'km' ? 'km-KH' : l === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  const J = i => getSim().J[i];
  const has = i => { const s = getSim(), j = s && s.J[i]; return !!(P && j && P[j.id] && !failed.has(j.id)); };

  // ---------- the box, made once ----------
  let box = null, guard, guardT = 0, view, photo, tint, wx, wxc, upB, gyroB, hintEl, thenB, ring, E = {};
  function make() {
    box = document.createElement('div'); box.id = 'dive'; box.hidden = true; box.setAttribute('role', 'region');
    box.innerHTML = `<div class="dv-view"><div class="dv-photo"></div><canvas class="dv-wx" aria-hidden="true"></canvas><div class="dv-tint" aria-hidden="true"></div></div>
      <button class="dv-up" type="button"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 3.5 4.5 11H9v9.5h6V11h4.5z" fill="currentColor"/></svg></button>
      <button class="dv-then" type="button" hidden></button>
      <div class="dv-tips"><button class="dv-gyro" type="button" hidden></button><div class="dv-hint" aria-hidden="true"></div></div>
      <div class="dv-strip">
        <div class="dv-head"><b class="dv-id"></b><span class="dv-near"></span><span class="dv-sim"></span></div>
        <div class="dv-nums" role="list"></div>
        <div class="dv-foot"><span class="dv-wxn" hidden></span><a class="dv-credit" target="_blank" rel="noopener"></a></div>
      </div>`;
    guard = document.createElement('div'); guard.className = 'dv-guard'; guard.hidden = true; root.append(guard);
    // the tail of a wheel after the photo has closed: the guard stays up until the wheel has been quiet, so a long tail does not zoom the map
    guard.addEventListener('wheel', e => { e.preventDefault(); if (phase === 'closed') { clearTimeout(guardT); guardT = setTimeout(() => { if (phase === 'closed') guard.hidden = true; }, 380); } }, { passive: false });
    root.append(box);
    ring = document.createElement('div'); ring.className = 'dv-ring'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true'); root.append(ring);
    const q = s => box.querySelector(s);
    view = q('.dv-view'); photo = q('.dv-photo'); tint = q('.dv-tint'); wx = q('.dv-wx'); wxc = wx.getContext('2d');
    upB = q('.dv-up'); gyroB = q('.dv-gyro'); hintEl = q('.dv-hint'); thenB = q('.dv-then');
    E = { id: q('.dv-id'), near: q('.dv-near'), sim: q('.dv-sim'), nums: q('.dv-nums'), wxn: q('.dv-wxn'), credit: q('.dv-credit') };
    upB.addEventListener('click', () => exit());
    thenB.addEventListener('click', toggleThen);
    gyroB.addEventListener('click', askGyro);
  }

  // ---------- state ----------
  let phase = 'closed', idx = -1, pano = null, thenPano = null, showThen = false, saved = null, from = '', pushed = false, skipPop = false;
  let tEnter = 0, tA = 0, lastNow = 0, loaded = false, touched = false, landed = false, base = 76, wide = 95, over = 0, cx = 0, cy = 0, px = 0, py = 0, curR = 0, outR0 = null, hintT = 0;
  let rainS = 0, waterS = 0, nightS = 0, lastK = -1, lastLang = '', wxOn = false, wxW = 0, wxH = 0, wxDpr = 1, lastTint = '';
  let gyT = 0;
  const gy = { on: false, has: false, yaw0: null, pitch0: null, tLon: 0, tLat: 0, lon: 0, lat: 0, granted: false };
  const drops = [], rings = [];

  // a field of view that suits the shape of the box: upright phones get a taller view so the street has width
  function fovFor() { const a = box.clientWidth / Math.max(1, box.clientHeight); base = a < 0.8 ? 92 : a < 1.25 ? 80 : 70; wide = a < 0.8 ? 106 : 95; }

  function texts() {
    if (!box || idx < 0) return;
    const j = J(idx), pn = P[j.id], pt = PO && PO[j.id], near = nameOf ? nameOf(idx) : '';
    box.setAttribute('aria-label', w('street', { id: j.id }));
    upB.setAttribute('aria-label', w('up')); upB.title = w('up');
    E.id.textContent = j.id; E.near.textContent = near || ''; E.sim.textContent = w('sim');
    gyroB.textContent = w('move'); hintEl.textContent = w(gy.has ? 'hintGyro' : 'hint'); E.wxn.textContent = w('wx');
    const c = showThen && pt ? pt : pn;
    E.credit.href = `https://www.mapillary.com/app/?pKey=${c.id}`;
    E.credit.textContent = w('photoBy', { d: fmtDate(c.date), by: c.by }) + (c.dist > 40 ? ' · ' + w('fromCorner', { m: c.dist }) : '');
    thenB.hidden = !pt; if (pt) thenB.textContent = w(showThen ? 'now' : 'then', { y: (showThen ? pn : pt).date.slice(0, 4) });
    lastK = -1; lastLang = getLang();
  }
  function readings(m) {
    const s = getSim(), j = s.J[idx], k = s.idx(m);
    if (k === lastK) return; lastK = k;
    const a = s.aqiAt(j, m), r = j.rain[k], wa = j.water[k], qu = j.queue[k];
    const cells = [
      [Math.round(j.flow[k]).toLocaleString('en-US'), w('perMin'), w('veh'), ''],
      [Math.round(qu).toLocaleString('en-US'), 'm', w('queue'), qu >= QUEUE_ALERT ? '#ff5a4d' : ''],
      [String(a), '', 'AQI', a >= AQI_ALERT ? catOf(a).col : a > 100 ? '#ffb347' : ''],
      [r > 0 && r < 10 ? r.toFixed(1) : String(Math.round(r)), 'mm/h', w('rain'), r >= HEAVY ? '#7aa7ff' : ''],
      [wa.toFixed(0), 'cm', w('water'), wa >= KERB ? '#ff5a4d' : wa >= 3 ? '#3aa0ff' : ''],
    ];
    E.nums.innerHTML = cells.map(([v, u, l, c]) => `<div class="dv-n" role="listitem"${c ? ` style="--c:${c}"` : ''}><b>${esc(v)}${u ? `<i>${esc(u)}</i>` : ''}</b><span>${esc(l)}</span></div>`).join('');
  }

  // ---------- the phone's own turning ----------
  function onOrient(e) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const D = Math.PI / 180, o = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D;
    const L = phoneLook(e.alpha * D, e.beta * D, e.gamma * D, o);
    if (!gy.has) { gy.has = true; if (hintEl) hintEl.textContent = w('hintGyro'); }
    // a phone held as people read it (tipped back) starts level; one lying flat starts looking down. Turning is not read while it lies flat: there it has no steady heading.
    if (gy.pitch0 == null) gy.pitch0 = clamp(L.pitch, -45, 15);
    if (gy.yaw0 == null && Math.abs(L.pitch) < 62) gy.yaw0 = L.yaw;
    if (gy.yaw0 != null && Math.abs(L.pitch) < 75) gy.tLon = wrap180(L.yaw - gy.yaw0);
    gy.tLat = clamp(L.pitch - gy.pitch0, -70, 70);
  }
  function listen() { if (gy.on || reduced) return; gy.on = true; gy.yaw0 = null; gy.pitch0 = null; addEventListener('deviceorientation', onOrient); }
  function unlisten() { if (!gy.on) return; gy.on = false; removeEventListener('deviceorientation', onOrient); gy.tLon = gy.tLat = gy.lon = gy.lat = 0; gy.yaw0 = null; gy.pitch0 = null; }
  const needsAsk = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  function askGyro() {
    gyroB.hidden = true;
    if (!needsAsk()) return;
    DeviceOrientationEvent.requestPermission().then(s => { if (s === 'granted') { gy.granted = true; if (phase !== 'closed') listen(); } }).catch(() => {});
  }

  // ---------- then and now ----------
  function toggleThen() {
    const j = J(idx), pt = PO && PO[j.id]; if (!pt || !pano) return;
    showThen = !showThen;
    if (showThen && !thenPano) thenPano = createPano(photo, { url: `pano-then/${j.id}.jpg`, heading: pt.heading, bearing: pano.bearing(), follow: pano, cls: 'then', fov: pano.view().fov, onFail: () => { showThen = false; box.classList.remove('then'); thenB.hidden = true; } });
    // the class goes on a frame later so the older photo fades in
    requestAnimationFrame(() => box && box.classList.toggle('then', showThen));
    if (!showThen && thenPano) { const t = thenPano; thenPano = null; setTimeout(() => t.destroy(), 700); }
    texts();
  }

  // ---------- in and out ----------
  function enter(i, { bearing, from: fr = '' } = {}) {
    if (phase !== 'closed' || !has(i)) return false;
    if (!box) make();
    const j = J(i), pn = P[j.id], c = world.ctrl, now = performance.now();
    idx = i; from = fr; phase = 'load'; loaded = false; touched = false; landed = false; over = 0; showThen = false; lastK = -1; lastTint = ''; curR = 0; outR0 = null;
    saved = { x: c.target.x, y: -c.target.z, dist: c.dist, az: c.az, el: c.el };
    clearTimeout(guardT); guard.hidden = false;
    box.hidden = false; box.className = reduced ? 'fade' : ''; box.style.clipPath = reduced ? '' : 'circle(0px at 50% 50%)'; box.style.opacity = reduced ? '0' : '';
    view.style.transform = ''; view.style.borderRadius = '';
    fovFor();
    const p0 = world.project(j.x, j.y, 120);
    cx = px = p0.on ? clamp(p0.x - box.offsetLeft, 0, box.clientWidth) : box.clientWidth / 2; cy = py = p0.on ? clamp(p0.y - box.offsetTop, 0, box.clientHeight) : box.clientHeight / 2;
    const b = bearing != null ? bearing : -c.az * 180 / Math.PI;
    pano = createPano(photo, { url: `pano/${j.id}.jpg`, heading: pn.heading, bearing: b, fov: reduced || calm() ? base : wide, fovMin: 30, fovMax: wide,
      onLoad: () => { loaded = true; }, onFail: () => fail(j.id), onInput: () => { touched = true; hideHint(600); },
      onOver: (k, end) => { if (phase !== 'open') return; if (end) { over = 0; return; } over = k; if (k > 0.15) exit(); } });
    if (!reduced && !calm()) pano.setView({ lat: LAND });
    texts(); readings(getTime());
    hintEl.classList.remove('gone'); clearTimeout(hintT);
    // listen first: Android Chrome now has requestPermission too but sends readings without asking; the button shows only if none arrive (iPhone)
    gyroB.hidden = true; listen();
    clearTimeout(gyT); gyT = setTimeout(() => { if (phase !== 'closed' && !gy.has && !gy.granted && needsAsk() && !reduced) gyroB.hidden = false; }, 900);
    pushed = !(history.state && history.state.card);
    if (pushed) history.pushState({ ...(history.state || {}), dive: 1 }, '');
    if (!reduced && !calm()) world.flyTo({ x: j.x, y: j.y, dist: FLY.dist, az: c.az, el: FLY.el }, FLY.ms);      // calm: the map under the photo stays where it is
    tEnter = lastNow = now;
    rainS = waterS = nightS = 0; drops.length = 0; rings.length = 0;
    if (onEnter) onEnter(i);
    return true;
  }
  function hideHint(ms = 0) { clearTimeout(hintT); hintT = setTimeout(() => hintEl && hintEl.classList.add('gone'), ms); }
  function exit(fromPop = false) {
    if (phase === 'closed' || phase === 'out') return;
    const was = phase;
    if (!fromPop && pushed && history.state && history.state.dive) { skipPop = true; history.back(); }
    pushed = false; unlisten(); clearTimeout(hintT);
    if (!reduced && saved) world.flyTo(from === 'zoom' ? { ...saved, dist: Math.max(saved.dist, 1500), el: Math.max(saved.el, 0.7) } : saved, FLY.ms);
    if (was === 'load') return close();
    outR0 = was === 'in' ? curR : null;
    phase = 'out'; tA = performance.now(); box.classList.remove('live');
    if (reduced) { box.style.opacity = '0'; setTimeout(close, 260); }
  }
  function fail(id) {
    failed.add(id);
    if (phase === 'closed') return;
    if (pushed && history.state && history.state.dive) { skipPop = true; history.back(); }
    pushed = false; unlisten();
    if (!reduced && saved) world.flyTo(saved, 500);
    close();
  }
  function close() {
    const i = idx;
    if (thenPano) { thenPano.destroy(); thenPano = null; } if (pano) { pano.destroy(); pano = null; }
    box.hidden = true; box.classList.remove('then'); box.style.clipPath = ''; ring.hidden = true;
    clearTimeout(guardT); guardT = setTimeout(() => { if (phase === 'closed') guard.hidden = true; }, 380);   // the tail of a wheel or a pinch
    phase = 'closed'; idx = -1; saved = null;
    if (onExit) onExit(i);
  }
  addEventListener('popstate', () => {
    if (skipPop) { skipPop = false; return; }
    if (phase !== 'closed' && !(history.state && history.state.dive)) exit(true);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && phase !== 'closed') { e.stopPropagation(); exit(); } }, true);

  // ---------- rain, evening light and water, drawn over the photo ----------
  function sizeWx() {
    const W = box.clientWidth, H = box.clientHeight, d = Math.min(1.5, devicePixelRatio || 1);
    if (W === wxW && H === wxH && d === wxDpr) return false;
    wxW = W; wxH = H; wxDpr = d; wx.width = Math.round(W * d); wx.height = Math.round(H * d);
    return true;
  }
  function drawWx(now, dt, m) {
    const s = getSim(), j = s.J[idx], k = s.idx(m), ease = 1 - Math.exp(-dt / 0.45);
    rainS += (j.rain[k] - rainS) * ease; waterS += (j.water[k] - waterS) * ease; nightS += ((nightOf ? nightOf(m) : 0) - nightS) * ease;
    const storm = clamp(rainS / 35, 0, 1), W = wxW, H = wxH, c = wxc, t = now / 1000;
    // light: the photo is multiplied toward evening blue, and toward grey under heavy rain
    const n = clamp(nightS, 0, 1) * 0.88, mul = [1 + (0.19 - 1) * n, 1 + (0.24 - 1) * n, 1 + (0.42 - 1) * n].map((v, q) => Math.round(255 * v * (1 + ([0.62, 0.68, 0.78][q] - 1) * storm)));
    const tc = `rgb(${mul[0]},${mul[1]},${mul[2]})`; if (tc !== lastTint) { tint.style.backgroundColor = tc; lastTint = tc; }
    c.setTransform(wxDpr, 0, 0, wxDpr, 0, 0); c.clearRect(0, 0, W, H);
    const drawn = rainS >= 0.3 || waterS >= 0.5 || nightS > 0.12;
    if (drawn !== wxOn) { wxOn = drawn; E.wxn.hidden = !drawn; }
    if (rainS < 0.3 && waterS < 0.5) { drops.length = 0; return; }
    const v = pano.view(), f = (H / 2) / Math.tan(v.fov * Math.PI / 360), hor = H / 2 + f * Math.tan(v.lat * Math.PI / 180);
    // far street lost in rain
    if (storm > 0.03) {
      c.fillStyle = `rgba(200,212,224,${(0.1 * storm).toFixed(3)})`; c.fillRect(0, 0, W, H);
      const g = c.createLinearGradient(0, hor - H * 0.3, 0, hor + H * 0.3);
      g.addColorStop(0, 'rgba(196,208,222,0)'); g.addColorStop(0.5, `rgba(196,208,222,${(0.5 * storm).toFixed(3)})`); g.addColorStop(1, 'rgba(196,208,222,0)');
      c.fillStyle = g; c.fillRect(0, hor - H * 0.3, W, H * 0.6);
    }
    // water lying on the street: a sheen from the horizon down, ripples at even steps along the ground, rings where rain lands
    if (waterS >= 0.5 && hor < H) {
      const top = Math.max(0, hor), aMax = clamp(0.24 + waterS / 30, 0, 0.8);
      const g = c.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, 'rgba(176,196,208,0)'); g.addColorStop(0.1, `rgba(170,192,206,${(aMax * 0.62).toFixed(3)})`); g.addColorStop(0.45, `rgba(104,134,150,${(aMax * 0.86).toFixed(3)})`); g.addColorStop(1, `rgba(62,92,108,${aMax.toFixed(3)})`);
      c.fillStyle = g; c.fillRect(0, top, W, H - top);
      c.lineWidth = 1.2;
      const ph = (t * 0.22) % 1;
      for (let q = 0; q < 26; q++) {
        const d = 1.4 * Math.pow(1.19, q + ph), y = hor + f * CAM_H / d; if (y > H + 4 || y < 0) continue;
        const near = clamp((y - hor) / Math.max(1, H - hor), 0, 1), amp = 1 + near * 5, k2 = 0.012 + (1 - near) * 0.03;
        c.strokeStyle = `rgba(232,242,250,${(aMax * (0.16 + 0.4 * near)).toFixed(3)})`; c.beginPath();
        for (let x = -10; x <= W + 10; x += 12) { const yy = y + Math.sin(x * k2 + t * 1.3 + q * 1.7) * amp + Math.sin(x * k2 * 2.3 - t * 0.9 + q) * amp * 0.4; x === -10 ? c.moveTo(x, yy) : c.lineTo(x, yy); }
        c.stroke();
      }
      if (rainS > 1) {
        const want = Math.min(26, Math.round(rainS * 0.6));
        while (rings.length < want) rings.push({ x: Math.random(), d: 2.2 + Math.random() * Math.random() * 22, a: Math.random() });
        rings.length = Math.min(rings.length, want);
        for (const r of rings) {
          r.a += dt * 1.5; if (r.a >= 1) { r.a = 0; r.x = Math.random(); r.d = 2.2 + Math.random() * Math.random() * 22; }
          const y = hor + f * CAM_H / r.d, rx = (0.12 + r.a * 0.5) * f / r.d, ry = rx * clamp(CAM_H / r.d, 0.05, 0.6);
          if (y > H + 6) continue;
          c.strokeStyle = `rgba(232,242,248,${((1 - r.a) * 0.5 * aMax + 0.04).toFixed(3)})`; c.beginPath(); c.ellipse(r.x * W, y, rx, ry, 0, 0, Math.PI * 2); c.stroke();
        }
      } else rings.length = 0;
    }
    // rain: streaks in three depths, nearer ones longer, faster and brighter
    const want = Math.min(520, Math.round(rainS * 9 * Math.max(1, W * H / 330000)));
    while (drops.length < want) drops.push({ x: Math.random() * 1.25 - 0.1, y: Math.random(), z: Math.random() });
    drops.length = Math.min(drops.length, want);
    if (drops.length) {
      const slant = 0.2;
      for (let b = 0; b < 3; b++) {
        const z0 = b / 3, zc = z0 + 1 / 6;
        c.strokeStyle = `rgba(222,234,246,${(0.16 + 0.42 * zc).toFixed(3)})`; c.lineWidth = 0.8 + 1.2 * zc; c.beginPath();
        for (const p of drops) {
          if (p.z < z0 || p.z >= z0 + 1 / 3) continue;
          p.y += (0.85 + 1.7 * p.z) * dt; p.x += (0.85 + 1.7 * p.z) * dt * slant * H / W; if (p.y > 1.1) { p.y = -0.12; p.x = Math.random() * 1.25 - 0.1; }
          const len = (0.03 + 0.075 * p.z) * H * (0.65 + 0.35 * storm), x = p.x * W, y = p.y * H;
          c.moveTo(x, y); c.lineTo(x - slant * len, y - len);
        }
        c.stroke();
      }
    }
  }

  // ---------- every frame ----------
  function frame(now = performance.now()) {
    if (phase === 'closed') return;
    const dt = clamp((now - lastNow) / 1000, 0, 0.1); lastNow = now;
    const j = J(idx), W = box.clientWidth, H = box.clientHeight, m = getTime();
    if (getLang() !== lastLang) texts();
    if (sizeWx() && pano) { fovFor(); pano.setRange(30, wide); }
    // the camera's dot on the map, in the box's own frame: the iris opens from it and closes onto it
    const p = world.project(j.x, j.y, 120);
    if (p.on) { px = clamp(p.x - box.offsetLeft, 0, W); py = clamp(p.y - box.offsetTop, 0, H); }
    if (phase === 'load') {
      cx = px; cy = py;
      if (reduced) { if (loaded) { box.style.opacity = '1'; box.classList.add('live'); phase = 'open'; tA = now; hideHint(4200); } }
      else if (loaded && now - tEnter >= 160) { phase = 'in'; tA = now; }
      if (phase === 'load' && now - tEnter > 9000) return fail(j.id);
    }
    const mx = W / 2, my = H * 0.46, uIn = clamp((now - tA) / 950, 0, 1), uOut = clamp((now - tA) / 720, 0, 1);
    if (phase === 'load') { /* the dot's place, set above */ }
    else if (phase === 'in') { const e = inOut(uIn); cx = px + (mx - px) * e; cy = py + (my - py) * e; }
    else if (phase === 'out') { const e = inOut(uOut); cx = mx + (px - mx) * e; cy = my + (py - my) * e; }
    else { cx = mx; cy = my; }
    const R = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy)) + 6;
    const iris = r => { curR = r; box.style.clipPath = `circle(${r.toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`; };
    const halo = (r, a) => { ring.hidden = a <= 0.01; if (a > 0.01) { ring.style.width = ring.style.height = (2 * r).toFixed(1) + 'px'; ring.style.transform = `translate(${(cx + box.offsetLeft - r).toFixed(1)}px, ${(cy + box.offsetTop - r).toFixed(1)}px)`; ring.style.opacity = a.toFixed(3); } };
    if (phase === 'load' && !reduced) halo(22 + 5 * Math.sin((now - tEnter) / 120), 0.9);
    if (phase === 'in') {
      const u = uIn, r = 20 + (R - 20) * inOut(u);
      iris(r); halo(r, (1 - u) * 0.9);
      if (u > 0.72) box.classList.add('live');
      if (u >= 1) { box.style.clipPath = ''; ring.hidden = true; phase = 'open'; hideHint(4200); }
    }
    // landing: the view levels out from looking down, and narrows from wide, unless a finger has taken over
    if ((phase === 'in' || phase === 'open') && !touched && !reduced && !calm() && pano) {
      const v = outCubic(clamp((now - tA) / 1350, 0, 1));
      if (!landed) { pano.setView({ lat: LAND * (1 - v), fov: wide + (base - wide) * v }); landed = v >= 1; }
    }
    if (phase === 'out' && !reduced) {
      const u = uOut, e = inOut(u), r0 = outR0 ?? R, r = r0 + (18 - r0) * e;
      iris(r); halo(r, u * 0.9);
      if (pano && !calm()) { const v = pano.view(); pano.setView({ fov: v.fov + (wide - v.fov) * Math.min(1, dt * 6) }); }
      if (u >= 1) return close();
    }
    if (!pano) return;
    // the phone's turning, eased
    if (gy.on && gy.has) { const kk = 1 - Math.exp(-dt / 0.07); gy.lon += wrap180(gy.tLon - gy.lon) * kk; gy.lat += (gy.tLat - gy.lat) * kk; pano.setOffset(gy.lon, gy.lat); }
    // a pinch past the widest view lifts the photo off the screen a little; past 15% it lets go
    const sc = phase === 'open' || phase === 'out' ? 1 - Math.min(0.14, over * 0.9) : 1;
    const tf = sc < 0.999 ? `scale(${sc.toFixed(4)})` : ''; if (view.style.transform !== tf) { view.style.transform = tf; view.style.borderRadius = tf ? '26px' : ''; }
    readings(m);
    if (loaded) drawWx(now, dt, m);
  }

  return {
    enter, exit: () => exit(), frame, has,
    // fetch a corner's photo ahead of landing there; a file that is missing then counts as no photo
    prime(i) { const s = getSim(), j = s && s.J[i]; if (!P || !j || !P[j.id] || failed.has(j.id)) return; const im = new Image(); im.onerror = () => failed.add(j.id); im.src = `pano/${j.id}.jpg`; },
    setLang() { if (phase !== 'closed') texts(); },
    get active() { return phase === 'closed' ? -1 : idx; },
    // true once the photo covers the whole box (the map under it is hidden)
    get covering() { return phase === 'open' && over === 0; },
    // for checks
    state() {
      if (phase === 'closed') return { phase };
      let px = 0; if (wx.width && wx.height) { const d = wxc.getImageData(0, 0, wx.width, wx.height).data; for (let q = 3; q < d.length; q += 16) if (d[q] > 8) px++; }
      const v = pano.view();
      return { phase, i: idx, loaded, bearing: pano.bearing(), lat: v.lat, fov: v.fov, rain: rainS, water: waterS, night: nightS, tint: getComputedStyle(tint).backgroundColor, wxPixels: px, lum: loaded ? pano.probe() : 0, gyro: gy.has, then: showThen, pushed };
    },
  };
}
