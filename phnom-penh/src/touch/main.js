// ARUN · a city that senses (draft for the devs to riff on).
// A simulated 48 hours in Phnom Penh on the real map: junction cameras with Face Shield, traffic, PM2.5
// and AQI, rain, water at the kerb, the river, and the warnings a sensing city would issue ahead of
// each event. Drag time back and forward; touch a junction, the air, the water or the computing node.
// Every value comes from src/touch/sim.js and the existing kernels; the page says so.
import { createWorld } from '../render/world.js';
import { buildGraph } from '../kernels/route.js';
import { decodeTerrain, prepare, flood, cellAt, streetsUnder } from '../kernels/skyreach.js';
import { sunPosition, scenarioDate } from '../render/sun.js';
import * as SIM from './sim.js';
import * as K from './reach.js';
import { createStreets } from './streets.js';
import { createTraffic, createAir, createJunctions, createSignals, STATE_COL } from './layers.js';
import { createPano } from './pano.js';
import { createDrive, CONG } from './drive.js';
import { createBuses, createSpots, createArea, inRing, fetchLive, fetchRiver, fetchToday, fetchIsochrone, PLACE_COL } from './real.js';
import { createTimebar, HAZ_COL } from './timebar.js';
import { createStreetView } from './street.js';
import { createDive } from './dive.js'; let dive = null;   // dive:
import { WORDS } from './words.js';
import { createRiver, GAUGE_LL } from './river.js';
import { tag, bindEvidence, EV } from './evidence.js';
import { encodeView, decodeView } from './link.js';
import { createShade } from './shade.js';
import { createToday } from './today.js';
import { createFlow, LAPSE } from './flow.js';
import { createThings } from './things.js';
import { createRegion } from './region.js';
import { setEpoch } from '../render/sun.js';
import { city as CITY, cityDay as dayInPhnomPenh, cityWords, utcOffsetMs } from './city.js';
import './words-horizon.js';
import { createMotion } from './motion.js';
import { createWhatIf } from './whatif.js';
import './words-ux.js';

const $ = s => document.querySelector(s);
const needle = document.getElementById('needle');
const DATA = JSON.parse([...document.querySelectorAll('script.arun-data')].map(e => e.textContent).join(''));
cityWords(WORDS);
const BOOT = window.__boot || { set() {}, done() {}, fail() {} };
const Q = new URLSearchParams(location.search);
const LINK = decodeView(location.hash, { m0: SIM.M0, m1: SIM.M1 });   // a link to one view (src/touch/link.js)
// Two worlds on one map. 'today': the bar is today and tomorrow in Phnom Penh and every number is measured, calculated
// or forecast. 'storm': the simulated Friday and Saturday with its storm, cameras and warnings, reached through What if.
const WHAT = (Q.get('what') || (LINK && LINK.what) || window.__ARUN_MODE || 'today') === 'storm' ? 'storm' : 'today', REAL = WHAT === 'today';
// the camera is still unless the person turns its own movement on; the device's reduce-motion setting comes first (src/touch/motion.js)
const motion = createMotion({ query: Q, fallback: window.__ARUN_MOTION });
let reduced = motion.reduced;
const toLocal = (lon, lat) => ({ x: (lon - DATA.geo.origin.lon) * DATA.geo.kx, y: (lat - DATA.geo.origin.lat) * DATA.geo.ky });

let lang = 'en';
const w = (k, v = {}) => { if (k === 'nJ' && +v.n === 1) k = 'nJ1'; const s = WORDS[lang][k] ?? WORDS.en[k] ?? k; return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '') : s; };
const num = n => Math.round(n).toLocaleString('en-US');
const dur = min => { min = Math.round(min); return min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ' ' + (min % 60) + ' min' : ''}` : `${min} min`; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let START = LINK && LINK.m !== undefined ? LINK.m : +(Q.get('m') ?? -440);                 // Fri 27 Nov 07:40
const DC = CITY.dc;                 // the shared computing node, drawn in the sky above the city
const POSE = CITY.camera.pose;
// "What if the river rises" needs a river level to rise from. A city whose data has no river gauge does not offer it:
// low ground filled from a small stream's height says nothing about that city (Siem Reap, 30 Nov).
const RISES = !!CITY.gauge;
const FAR = 30000;                                    // as far out as the city map goes; pull out past it for the region
const LABELS = CITY.labels;

export const S = { m: START, playing: false, sel: null, layers: { air: !REAL, traffic: !REAL, cams: true, signals: true, buses: true, shade: true, names: true }, dismissed: new Set(), jview: null, orbit: null, story: 0, rise: 0, divider: 0.5, ready: false, tour: false, opening: false, hold: null, touched: false, loop: null };
const coarse = matchMedia('(pointer: coarse)').matches;
// remembered for this visit only: the tour was seen, the panel's width
const store = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
// the other ARUN pages. Under /city/ on the published site they are one folder up; a copy of this page anywhere else
// (one offline file, a preview) opens the published pages in a new tab.
// another city's page sits one folder further in: /city/<id>/
const AT = location.pathname.match(/\/city\/(?:([a-z][a-z-]*)\/)?(index\.html)?$/), SITE_HERE = !!AT, SITE = AT ? (AT[1] ? '../../' : '../') : 'https://nanobotco.github.io/arun/';
// a copy opened as /city/index.html (a preview with no web server behind it) names index.html in its links too
const INDEX = SITE_HERE && /index\.html$/.test(location.pathname) ? 'index.html' : '';
const WAYS = [['observatory', 'navObs'], ['laboratory', 'navLab'], ['infrastructure', 'navInfra'], ['evidence', 'navEv']];
let region = null;
// a short buzz in the hand, where the phone has one
const buzz = p => { try { if (S.touched && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no motor */ } };

// ---------- three layouts: phone upright, phone on its side, wide (tablet, laptop, wall) ----------
let MODE = 'tall', PW = 0;
const RAIL = 76;      // the modes rail on a wide screen (touch.css --railW)
function layout() {
  const W = innerWidth, H = innerHeight, root = document.documentElement;
  MODE = W > H && H <= 520 ? 'side' : W >= 900 ? 'wide' : 'tall';
  root.dataset.mode = MODE;
  if (Q.has('shot')) root.dataset.panel = 'off';
  if (!root.dataset.sheet) root.dataset.sheet = 's';
  if (MODE === 'wide' && root.dataset.panel !== 'off') { const share = Math.max(0.25, Math.min(0.5, +(store.get('arun.pw') || 1 / 3))), Wp = W - RAIL; PW = Math.round(Math.max(Math.min(300, Wp * 0.5), Wp * share)); }
  else PW = 0;
  root.style.setProperty('--pw', PW + 'px'); areaV = null;
  if (MODE === 'wide' && PW && PW < 430) root.dataset.narrow = '1'; else delete root.dataset.narrow;
}
const cardOpen = () => !!S.sel && !$('#card').hidden;
const tbIsOpen = () => MODE !== 'wide' && document.documentElement.classList.contains('tb-open');
// the part of the screen the map can be seen in, in pixels from each edge
let areaNo = -1, areaV = null, frameNo = 0;
function openArea() {
  if (areaNo === frameNo && areaV) return areaV;
  // the time bar is along the bottom on a wide screen; elsewhere it folds into a button at the top and opens across the top
  const tb = $('#timebar').offsetHeight, top = tbIsOpen() ? tb + 12 : 0;
  areaV = MODE === 'wide' ? { l: RAIL + PW, r: 0, t: 0, b: tb } : MODE === 'side' ? { l: $('#modes').offsetWidth, r: cardOpen() ? $('#card').offsetWidth : 0, t: top, b: 0 } : { l: 0, r: 0, t: top, b: $('#modes').offsetHeight + (cardOpen() ? $('#card').offsetHeight : 0) };
  areaNo = frameNo; return areaV;
}
layout();
let pano = null, panoThen = null, signals = null, drive = null, buses = null, spots = null, area = null, popArr = null, placeCells = null; const panoFail = new Set();
let world, sim, ALERTS = [], FX, grid, airBuf, airLayer, traffic, junc, tbar, prepR, city, reachLayer, scene = null, simMs = 0;
let lastAirM = 1e9, lastCard = 0, river = null, shade = null, BLD = null, makeCity = null, today = null, flow = null, flowSum = null, flowErr = null, things = null, whatIf = null, hypA = null;
// rain, the river and water in the streets are one card; the kind says which part was asked for
const WATER = new Set(['water', 'rain', 'river']);
const THINGS = ['bld', 'street', 'park', 'wat', 'lake', 'signal', 'bus', 'sky'];
const dayNames = () => (REAL && today ? [today.dayName(0), today.dayName(1), today.dayName(2)] : w('days'));
const LMK = {};

// ---------- the city at minute m ----------
const nightOf = m => { const el = sunPosition(scenarioDate(m)).elevation; return Math.max(0, Math.min(1, (4 - el) / 10)); };
function cityNow(m) {
  const k = sim.idx(m);
  let aqiMax = 0, worst = sim.J[0], rainMax = 0, wet = 0, waterMax = 0, queues = 0, qSum = 0; const aq = [];
  for (const j of sim.J) {
    const a = sim.aqiAt(j, m); aq.push(a); if (a > aqiMax) { aqiMax = a; worst = j; }
    rainMax = Math.max(rainMax, j.rain[k]); if (j.water[k] >= SIM.KERB) wet++; waterMax = Math.max(waterMax, j.water[k]);
    if (j.queue[k] >= SIM.QUEUE_ALERT) queues++; qSum += j.queue[k];
  }
  aq.sort((a, b) => a - b);
  return { k, aqiMax, aqiMed: aq[aq.length >> 1], worst, rainMax, wet, waterMax, queues, qMean: qSum / sim.J.length, traffic: SIM.trafficProfile(m) * (1 - 0.35 * Math.min(1, rainMax / 40)) };
}
function jState(i, m, k) {
  const j = sim.J[i], f = FX.junctions[i];
  const rain = j.rain[k], water = j.water[k], queue = j.queue[k];
  const warned = f.tWarn >= 0 && m >= f.tWarn && ((f.tHeavy >= 0 && m < f.tHeavy) || (f.tWater >= 0 && m < f.tWater && water < SIM.KERB) || (f.tHeavy < 0 && f.tWater < 0 && m < f.tWarn + 90));
  const a = sim.aqiAt(j, m);
  const state = water >= SIM.KERB || queue >= SIM.QUEUE_ALERT ? 'alert' : rain >= SIM.HEAVY ? 'rain' : warned ? 'warn' : a >= SIM.AQI_ALERT ? 'air' : 'ok';  // stylecheck: allow — early-warning state
  return { state, rain, water, queue, aqi: a, showWater: true, sel: S.sel && S.sel.kind === 'j' && S.sel.i === i };
}

let EDGES = [];
function setTime(m, user) {
  const prev = S.m;
  S.m = Math.max(SIM.M0, Math.min(SIM.M1, m));
  if (S.touched && !S.opening && prev !== S.m) { const lo = Math.min(prev, S.m), hi = Math.max(prev, S.m); for (const e of EDGES) if (e.m > lo && e.m <= hi) { buzz(e.ev ? [16, 50, 16] : 9); break; } }
  world.setTime(S.m);
  const C = cityNow(S.m);
  // haze: by day the sky and the far city go brown-grey as the air gets worse (world.js leaves the night alone)
  if (REAL) { const a = today.air(S.m).aqi; world.setHaze(a === null ? 0 : (a - 60) / 94); junc.set(sim.J.map((_, i) => ({ state: 'ok', rain: 0, water: 0, queue: 0, aqi: 0, showWater: false, sel: S.sel && S.sel.kind === 'j' && S.sel.i === i }))); }
  else {
  world.setHaze((C.aqiMed - 60) / 94);
  if (Math.abs(S.m - lastAirM) >= 5 || user === 'force') { sim.air.field(S.m, airBuf); airLayer.set(airBuf); lastAirM = S.m; }
  junc.set(sim.J.map((_, i) => jState(i, S.m, C.k)));
  }
  if (!REAL && S.playing && Math.floor(S.m / 5) !== Math.floor(prev / 5)) {
    const step = Math.floor(S.m / 5);
    sim.J.forEach((j, i) => { if ((i * 7 + step) % 4 === 0) junc.packet(i, STATE_COL[jState(i, S.m, C.k).state]); });
  }
  renderAlerts(); chips(C);
  if (REAL) $('#now-b').hidden = Math.abs(S.m - today.mNow()) < 12;       // away from now: a way back
  const L = SIM.label(S.m);
  // on the real day the date line says where on the bar this is: now, earlier today, or a forecast
  const dOff = REAL ? S.m - today.mNow() : 0, lead = !REAL ? '' : Math.abs(dOff) < 12 ? w('tdNowB') : dOff > 0 ? w('evForecast') : w('tdEarlier');
  $('#t-day').textContent = (lead ? lead + ' · ' : '') + (dayNames()[L.day] || ''); $('#t-day').dataset.when = !REAL ? '' : Math.abs(dOff) < 12 ? 'now' : dOff > 0 ? 'ahead' : 'before'; $('#t-clock').textContent = L.hhmm;
  tbar.set(S.m, `${dayNames()[L.day]} ${L.hhmm}`);
  statusPill(C);
  const now = performance.now();
  if (S.sel && (now - lastCard > 120 || !S.playing)) { lastCard = now; updateCard(C); }
}

// ---------- alerts ----------
function activeAlerts(m) {
  return ALERTS.filter(a => (a.issue ?? a.event) <= m && m <= (a.end ?? SIM.M1)).map(a => ({ ...a, phase: a.event == null || m < a.event ? 'w' : 'a' }))
    .sort((a, b) => (a.phase === b.phase ? 0 : a.phase === 'a' ? -1 : 1));
}
function alertText(a, m) {
  const k = sim.idx(m);
  if (a.kind === 'air') return a.phase === 'w' ? [w('wAir'), w('next3h')] : [w('aAir'), `${w('nJ', { n: sim.J.filter(j => sim.aqiAt(j, m) >= SIM.AQI_ALERT).length })}${a.issue != null ? ' · ' + w('ahead', { t: dur(a.event - a.issue) }) : ''}`];
  if (a.kind === 'rain') {
    if (a.phase === 'w') return [w('wRain'), w('nJ', { n: FX.junctions.filter(f => f.tWarn >= 0 && f.tWarn <= m).length })];
    return [w('aRain'), `${w('nJ', { n: sim.J.filter(j => j.rain[k] >= SIM.HEAVY).length })} · ${w('leadMed', { t: dur(a.lead) })}`];
  }
  if (a.kind === 'water') return a.phase === 'w' ? [w('wWater'), w('nJ', { n: a.n })] : [w('aWater'), `${w('nJ', { n: sim.J.filter(j => j.water[k] >= SIM.KERB).length })} · ${w('leadMed', { t: dur(a.lead) })}`];
  return [w('aTraffic'), w('nJ', { n: sim.J.filter(j => j.queue[k] >= SIM.QUEUE_ALERT).length })];
}
let lastAlertKey = '', lastToastAt = 0;
// on the real day: what the sensors read now and what the forecasts say is coming; nothing on a quiet day
const todayText = a => (a.kind === 'air' ? (a.phase === 'a' ? [w('aAir'), `AQI ${a.aqi} · ${w('tdSensorsN', { n: a.n })} · ${w('evMeasured')}`] : [w('tdAirSoon', { c: w(SIM.catOf(a.aqi).key) }), `${w('tdFrom', { t: today.whenOf(a.m) })} · ${w('evForecast')}`]) : [w('tdRainSoon'), `${today.whenOf(a.m)} · ${a.mm.toFixed(1)} mm · ${a.prob ?? '·'}% · ${w('evForecast')}`]);
function alertsNow() {
  if (REAL) { junc.alerts([]); return today.alerts().map(a => { const [t1, t2] = todayText(a); return { key: a.kind + a.phase, kind: a.kind, phase: a.phase, t1, t2, col: HAZ_COL[a.kind], sel: { kind: a.kind } }; }); }
  const act = activeAlerts(S.m);
  junc.alerts(act.filter(a => a.phase === 'a').slice(0, 4).map(a => ({ x: a.x, y: a.y, col: HAZ_COL[a.kind] })));
  return act.map(a => { const [t1, t2] = alertText(a, S.m); return { key: a.kind + a.phase, kind: a.kind, phase: a.phase, t1, t2, col: HAZ_COL[a.kind], sel: a.kind === 'traffic' ? { kind: 'j', i: Math.max(0, sim.J.findIndex(j => j.id === a.at)) } : { kind: a.kind } }; });
}
function renderAlerts() {
  const list = alertsNow();
  const key = list.map(a => a.key + a.t1 + a.t2).join('|') + lang + [...S.dismissed].join();
  if (key === lastAlertKey) return; lastAlertKey = key;
  const n = list.filter(a => !S.dismissed.has(a.key)).length, badge = $('#al-n');
  badge.hidden = !n; badge.textContent = n;
  if (S.sel && S.sel.kind === 'alerts') fillAlerts(list);
  if (list.length) $('#live').textContent = list.map(a => a.t1 + ', ' + a.t2).join('. ');
  // a new alert while time moves: a short note at the top, at most one every few seconds
  const fresh = S.alertSeen && S.ready && !S.opening && !(S.sel && S.sel.kind === 'alerts') ? list.find(a => !S.alertSeen.has(a.key) && !S.dismissed.has(a.key)) : null;
  if (fresh && performance.now() - lastToastAt > 4000) { lastToastAt = performance.now(); toast(`${fresh.t1} · ${fresh.t2}`, 5000); }
  S.alertSeen = new Set(list.map(a => a.key));
}
function fillAlerts(list = alertsNow()) {
  const box = $('#al-list'); if (!box) return;
  const shown = list.filter(a => !S.dismissed.has(a.key)), hid = list.length - shown.length;
  box.innerHTML = (shown.length ? shown.map(a => `<div class="alc ${a.phase}" style="--c:${a.col}"><span class="ic">${a.phase === 'w' ? '!' : '●'}</span><button class="tx" data-k="${a.key}"><b>${esc(a.t1)}</b><small>${esc(a.t2)}</small></button><button class="dx" data-x="${a.key}" aria-label="${esc(w('alDismiss'))}">×</button></div>`).join('') : `<p class="fine">${esc(w('alNone'))}</p>`)
    + (hid ? `<button class="lab" id="al-show">${esc(w('alHidden', { n: hid }))}</button>` : '');
  box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const a = list.find(x => x.key === b.dataset.k); if (a) openCard(a.sel); });
  box.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { S.dismissed.add(b.dataset.x); lastAlertKey = ''; renderAlerts(); fillAlerts(); });
  if ($('#al-show')) $('#al-show').onclick = () => { S.dismissed.clear(); lastAlertKey = ''; renderAlerts(); fillAlerts(); };
}
// what is on screen, in one word or two: measured now, a forecast, earlier today, or the simulated storm and what it is doing
function statusPill(C) {
  const el = $('#status'), t = $('#status-t'); let k, txt;
  if (!REAL) { k = 'sim'; const now = C.wet ? 'pillFlood' : C.rainMax >= 0.5 ? 'pillRain' : C.queues ? 'pillJam' : C.aqiMax >= SIM.AQI_ALERT ? 'pillAir' : null; txt = w('pillSim') + (now ? ' · ' + w(now) : ''); }
  else { const when = $('#t-day').dataset.when; k = when === 'ahead' ? 'ahead' : when === 'before' ? 'before' : 'live'; txt = w(k === 'live' ? 'pillLive' : k === 'ahead' ? 'evForecast' : 'tdEarlier'); }
  if (el.dataset.k !== k) el.dataset.k = k; if (t.textContent !== txt) t.textContent = txt;
}

// ---------- chips ----------
function chips(C) {
  const put = (k, word, col) => { $('#c-' + k).textContent = word; $('#c-' + k).closest('.cchip').style.setProperty('--dc', col); };
  if (REAL) {
    const a = today.air(S.m), r = today.rain(S.m), GREY = '#8a93a3';
    put('air', today.airWord(a.aqi), a.aqi === null ? GREY : SIM.catOf(a.aqi).col);
    const L = river ? river.levelOn(dayInPhnomPenh(+scenarioDate(S.m))) : null, lev = L && L.level !== null ? L.level.toFixed(2) + ' m' : '', wet = r.mm !== null && r.mm >= 0.2;
    put('water', [r.mm === null ? '' : wet ? r.mm.toFixed(1) + ' mm' : w('vDry'), lev].filter(Boolean).join(' · ') || '·', r.mm !== null && r.mm >= 10 ? '#ff5a4d' : wet ? '#7aa7ff' : lev ? (L.kind === 'fc' ? '#f5c451' : '#3aa0ff') : r.mm === null ? GREY : '#3ccf6e');
    if (flow && flowSum && !flow.busy && Date.now() - flowSum.at > FLOW_OLD) { flow.clear(); flowSum = null; }      // a reading that was not renewed (a hidden tab, a failed ask) is taken off the map
    const gap = flowSum && flowSum.sum.usualMin ? flowSum.sum.min / flowSum.sum.usualMin - 1 : null;
    put('traffic', flowSum ? w('flowSpeed', { v: Math.round(flowSum.sum.kmh) }) : flow && flow.busy ? '…' : w(flow && flow.on ? 'tdTap' : 'vNone'), !flowSum ? GREY : gap === null ? '#3aa0ff' : gap > 0.25 ? CONG.heavy : gap > 0.05 ? CONG.moderate : CONG.low);
    return;
  }
  const cat = SIM.catOf(C.aqiMax);
  const AQW = { good: 'vGood', moderate: 'vOk', usg: 'vPoor', unhealthy: 'vUnhealthy', veryUnhealthy: 'vVeryBad', hazardous: 'vHazardous' };
  put('air', w(AQW[cat.key] || 'vOk'), cat.col);
  const r = C.rainMax;
  put('water', C.wet ? w('vFlooding') : r >= 0.5 ? `${Math.round(r)} mm/h` : w(C.waterMax >= 3 ? 'vWet' : 'vDry'), C.wet || r >= SIM.HEAVY ? '#ff5a4d' : r >= 0.5 ? '#7aa7ff' : C.waterMax >= 3 ? '#3aa0ff' : '#3ccf6e');
  const t = C.traffic;
  put('traffic', w(C.queues ? 'vJammed' : t < 0.35 ? 'vClear' : t < 0.75 ? 'vBusy' : 'vThick'), C.queues ? '#ff5a4d' : t < 0.35 ? '#3ccf6e' : t < 0.75 ? '#f5c451' : '#ffb347');
}

// ---------- cards ----------
function killViews() { if (scene) { scene.destroy(); scene = null; } if (panoThen) { panoThen.destroy(); panoThen = null; } if (pano) { pano.destroy(); pano = null; } }
const mapBearing = () => -world.ctrl.az * 180 / Math.PI;
const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
// the five modes (7 Dec, Wai Tun's review): each owns the one panel; the Map panel is the one under all the others
const WX = new Set(['air', 'rain', 'river', 'water', 'traffic']);
const modeOf = k => (k === 'alerts' ? 'alerts' : k === 'cams' || k === 'j' ? 'cams' : WX.has(k) ? 'weather' : k === 'whatif' ? 'sim' : 'map');
function setModes() { const m = S.sel ? modeOf(S.sel.kind) : null; document.querySelectorAll('#modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m))); document.documentElement.classList.toggle('based', !!(S.sel && S.sel.kind === 'map')); }
const sheet = k => { document.documentElement.dataset.sheet = k; areaV = null; };
function openCard(sel, o = {}) {
  const base = sel.kind === 'map';
  killViews(); if (drive) drive.clear(); clearReal(); if (things) things.leave(); if (whatIf) whatIf.leave();
  if (reachLayer && !(sel.kind === 'place' && sel.held)) reachLayer.visible(false);
  if (!base) { hideTitle(); endOpening(); }
  if (!(sel.kind === 'place' && sel.held)) clearHold();
  if (document.documentElement.dataset.panel === 'off') { delete document.documentElement.dataset.panel; layout(); }
  if (!base && !(history.state && history.state.card)) history.pushState({ card: 1 }, '');
  // on a phone the Map panel opens small; the others at half, or full if the panel was already full
  sheet(o.size || (base ? 's' : document.documentElement.dataset.sheet === 'l' && cardOpen() ? 'l' : 'm'));
  S.sel = sel; document.documentElement.classList.add('carded');
  if (WX.has(sel.kind)) S.wxLast = sel.kind;
  document.querySelectorAll('.cchip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === sel.kind || (b.dataset.k === 'water' && WATER.has(sel.kind)))));
  setModes();
  $('#card').hidden = false; $('#card').scrollTop = 0;
  buildCard(); updateCard(cityNow(S.m));
  lastAlertKey = ''; renderAlerts();
}
let skipPop = false;
function closeCard() {
  if (!S.sel || S.sel.kind === 'map') return;      // the Map panel is under the others; closeSheet() takes it away
  dropCard();
  if (history.state && history.state.card) { skipPop = true; history.back(); }
}
addEventListener('popstate', () => { if (skipPop) { skipPop = false; return; } if (region && region.active) { region.leave(true); return; } dropCard(); });
// the panel away altogether: the map alone
function closeSheet() { dropCard(true); if (history.state && history.state.card) { skipPop = true; history.back(); } }
// closing a panel goes back to the Map panel; closing the Map panel leaves the map alone
function dropCard(alone) {
  if (!S.sel) return;
  const was = S.sel.kind;
  killViews(); if (drive) drive.clear(); clearReal(); if (things) things.leave(); if (whatIf) whatIf.leave();
  if (reachLayer) reachLayer.visible(false);
  if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); }
  clearHold();
  S.sel = null; $('#card').hidden = true; document.documentElement.classList.remove('carded'); lastAlertKey = ''; renderAlerts();
  document.querySelectorAll('.cchip').forEach(b => b.setAttribute('aria-pressed', 'false')); setModes();
  if (!REAL) junc.set(sim.J.map((_, i) => jState(i, S.m, sim.idx(S.m))));
  if (!alone && was !== 'map' && MODE !== 'side' && S.ready && !Q.has('shot')) openCard({ kind: 'map' });      // a phone on its side keeps the map whole; the Map tab opens the panel
  else if (MODE === 'wide' && S.ready) { document.documentElement.dataset.panel = 'off'; relayout(); }      // a wide screen folds the empty panel away
}
function nearName(x, y) {
  let best = null, bd = 900;
  for (const l of Object.values(LMK)) { const p = toLocal(l.lng, l.lat), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = l; } }
  return best ? w('near', { p: (best[lang] || best.en).split(' · ')[0] }) : '';
}
const WX_SEG = [['air', 'tAir'], ['rain', 'wxRain'], ['river', 'tWater'], ['traffic', 'tTraffic']];
const camState = { ok: 'camOk', warn: 'camWarn', rain: 'camRain', air: 'camAir', alert: 'camAlert' };
function buildCard() {
  // the readings live in the Map panel; parked while another panel is built
  { const ch = $('#chips'); if (ch.parentNode !== $('#panel')) $('#panel').insertBefore(ch, $('#steps')); }
  buildBody();
  const el = $('#card-body'), s = S.sel;
  if (WX.has(s.kind)) {
    const on = s.kind === 'water' ? 'river' : s.kind;
    el.insertAdjacentHTML('afterbegin', `<div class="seg" role="tablist" aria-label="${esc(w('wxA'))}">${WX_SEG.map(([k, l]) => `<button role="tab" data-wx="${k}" aria-selected="${k === on}">${esc(w(l))}</button>`).join('')}</div>`);
    el.querySelectorAll('[data-wx]').forEach(b => b.onclick = () => { if (b.getAttribute('aria-selected') !== 'true') openCard({ kind: b.dataset.wx }); });
  }
  if (!REAL && s.kind !== 'map') {      // the Map panel has the status pill above it
    el.insertAdjacentHTML('afterbegin', `<div class="simband"><span>${esc(w('simBand'))}</span><button type="button">${esc(w('backLive'))}</button></div>`);
    el.querySelector('.simband button').onclick = () => switchWorld('today');
  }
}
function buildBody() {
  const el = $('#card-body'), s = S.sel;
  if (s.kind === 'map') {
    const place = document.querySelector('.brand [data-w="place"]').textContent;
    el.innerHTML = `<div class="mh"><h2>${esc(w('mMap'))}</h2><small>${esc(place)} · ${esc(w('uxMapSub'))}</small></div><div id="chips-slot"></div>
      <label class="find"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input id="find" type="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(w('uxFind'))}" aria-label="${esc(w('uxFind'))}"></label>
      <div class="list" id="find-o" aria-live="polite"></div>
      <h3 class="sec">${esc(w('uxHowH'))}</h3><p class="fine">${esc(w(coarse ? 'uxHowT' : 'uxHowTM'))}</p>
      ${STORY.length ? `<button class="btn" id="tour-b">${esc(w('uxTourB'))}</button>` : ''}`;
    el.querySelector('#chips-slot').replaceWith($('#chips'));
    const f = $('#find');
    f.addEventListener('focus', () => { if (MODE === 'tall') sheet('l'); });
    f.addEventListener('input', () => findPlaces(f.value));
    if ($('#tour-b')) $('#tour-b').onclick = () => { closeSheet(); tourOn(); };
    return;
  }
  if (s.kind === 'alerts') {
    el.innerHTML = `<div class="mh"><h2>${esc(w('mAlerts'))}</h2><small>${esc(w(REAL ? 'alSubT' : 'alSubS'))}</small></div><div id="al-list"></div>
      <h3 class="sec">${esc(w('alHowH'))}</h3><p class="fine">${esc(REAL ? w('alHowT') : w('rainNote') + ' ' + w('dialNote'))}</p>`;
    fillAlerts(); return;
  }
  if (s.kind === 'cams') {
    const P = DATA.panos ? DATA.panos.panos : {};
    el.innerHTML = `<div class="mh"><h2>${esc(w('mCams'))}</h2><small>${esc(w('camsSub', { n: sim.J.length }))}</small></div>
      <div class="cams">${sim.J.map((j, i) => `<button class="cam" data-i="${i}">${P[j.id] && !panoFail.has(j.id) ? `<img class="th" alt="" loading="lazy" decoding="async" src="pano/${j.id}.jpg">` : '<span class="th"></span>'}<span class="cb"><span><b>${j.id}</b><br><small>${esc(nearName(j.x, j.y))}</small></span><span class="st" id="cs-${i}"></span></span></button>`).join('')}</div>`;
    el.querySelectorAll('.cam img').forEach(im => im.addEventListener('error', () => { const sp = document.createElement('span'); sp.className = 'th'; im.replaceWith(sp); }));
    el.querySelectorAll('.cam').forEach(b => b.onclick = () => { const i = +b.dataset.i; openCard({ kind: 'j', i, from: 'cams' }); world.flyTo(poseNear(sim.J[i]), 600, 'button'); });
    updateCams(); return;
  }
  if (s.kind === 'j') {
    const j = sim.J[s.i];
    const pn = DATA.panos && !panoFail.has(j.id) ? DATA.panos.panos[j.id] : null;
    if (!pn) S.jview = 'shield'; else if (!S.jview || REAL) S.jview = 'photo';
    el.innerHTML = `${s.from === 'cams' ? `<button class="lab back" id="cams-back">${esc(w('camsBack'))}</button>` : ''}<h2>${j.id} <span style="font-weight:400;color:var(--muted)">${esc(nearName(j.x, j.y))}</span></h2>
      <div class="tabs" role="tablist">${pn ? `<button role="tab" data-v="photo">${w('vPhoto')}</button>` : ''}${REAL && pn ? '' : `<button role="tab" data-v="shield">${w('tShield')}</button>`}${pn && dive && dive.has(s.i) ? `<button class="go" id="dive-b">${w('standHere')}</button>` : ''}</div>
      <div class="street" id="street"><canvas></canvas><span class="hint">↔ ${esc(w('st1p').split(/[.។]/)[1] || '')}</span></div>
      <div class="credit" id="credit"></div>
      ${drive && drive.on ? `<div class="drive"><h3 class="sec">${w('liveH')} <span class="tagreal">${w('real')}</span></h3><div id="drive-o" aria-live="polite"></div><button class="btn" id="drive-b"></button></div>` : ''}
      ${REAL ? `<p class="fine">${esc(w('whatIfCam'))}</p><button class="btn" id="whatif-b">${esc(w('whatIfB'))}</button>` : `<div class="sends-h"><b>${w('sends')}</b><span id="pbytes"></span></div>
      <div class="nums" id="jnums"></div>
      <p class="fine">${w('numbersOnly')}</p>
      <details class="raw"><summary>${w('raw')}</summary><pre class="pkt" id="pkt"></pre></details>`}`;
    if ($('#whatif-b')) $('#whatif-b').onclick = () => openCard({ kind: 'whatif' });
    if ($('#cams-back')) $('#cams-back').onclick = () => openCard({ kind: 'cams' });
    const box = $('#street'), cv = box.querySelector('canvas');
    const dpr = Math.min(2, devicePixelRatio || 1), r = box.getBoundingClientRect();
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    scene = createStreetView(cv, { seed: 11 + s.i, node: j.id, lang });
    scene.set({ divider: S.divider, still: reduced });
    if (!reduced && !(REAL && pn)) scene.start();      // on the real day a corner with a photo offers no simulated view: nothing runs under the photo
    if (pn) pano = createPano(box, { url: `pano/${j.id}.jpg`, heading: pn.heading, bearing: mapBearing(),
      onFail: () => { panoFail.add(j.id); if (S.sel && S.sel.kind === 'j' && S.sel.i === s.i) { S.jview = 'shield'; killViews(); buildCard(); updateCard(cityNow(S.m)); } },
      onLoad: () => { if (S.sweepPano && pano && motion.cine) pano.sweep(360, 7000); S.sweepPano = false; setTimeout(() => { const h = box.querySelector('.hint'); if (h) h.style.opacity = 0; }, 3500); } });
    const pt = pn && DATA.panosOld ? DATA.panosOld.panos[j.id] : null;
    if (pano && pt) {
      // then and now: the same corner years apart, a handle to drag between them
      panoThen = createPano(box, { url: `pano-then/${j.id}.jpg`, heading: pt.heading, bearing: mapBearing(), follow: pano, cls: 'then', onFail: () => box.classList.remove('tn') });
      box.classList.add('tn');
      box.insertAdjacentHTML('beforeend', `<span class="tn-y l">${pt.date.slice(0, 4)}</span><span class="tn-y r">${pn.date.slice(0, 4)}</span><span class="tn-h" role="slider" aria-label="${esc(w('thenNowA'))}" tabindex="0"><i>‹ ›</i></span>`);
      const H = box.querySelector('.tn-h'), thenCv = box.querySelector('.pano-cv.then');
      const setThen = x => { S.thenX = Math.max(0, Math.min(1, x)); thenCv.style.clipPath = `inset(0 ${((1 - S.thenX) * 100).toFixed(1)}% 0 0)`; H.style.left = (S.thenX * 100).toFixed(1) + '%'; H.setAttribute('aria-valuenow', Math.round(S.thenX * 100)); };
      setThen(S.thenX ?? 0.5);
      const mv = e => { const rr = box.getBoundingClientRect(); setThen((e.clientX - rr.left) / rr.width); };
      H.addEventListener('pointerdown', e => { e.stopPropagation(); H.setPointerCapture(e.pointerId); mv(e); });
      H.addEventListener('pointermove', e => { if (H.hasPointerCapture(e.pointerId)) mv(e); });
      H.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setThen(S.thenX + (e.key === 'ArrowLeft' ? -0.05 : 0.05)); });
    }
    const setView = v => {
      S.jview = v; box.classList.toggle('shield', v === 'shield');
      el.querySelectorAll('.tabs button[data-v]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === v)));
      const pt = pn && panoThen && DATA.panosOld ? DATA.panosOld.panos[j.id] : null;
      $('#credit').innerHTML = v === 'photo' && pn ? `<a href="https://www.mapillary.com/app/?pKey=${pn.id}" target="_blank" rel="noopener">${esc(w('photoBy', { d: fmtDate(pn.date), by: pn.by }))}</a>${pt ? ` · <a href="https://www.mapillary.com/app/?pKey=${pt.id}" target="_blank" rel="noopener">${esc(w('thenBy', { d: fmtDate(pt.date), by: pt.by }))}</a>` : ''}${pn.dist > 40 ? ' · ' + esc(w('fromCorner', { m: pn.dist })) : ''}`
        : `<span class="tagsim">${w('camSim')}</span>`;
    };
    el.querySelectorAll('.tabs button[data-v]').forEach(b => b.addEventListener('click', () => setView(b.dataset.v)));
    if ($('#dive-b')) $('#dive-b').onclick = () => dive.enter(s.i, { bearing: pano ? pano.bearing() : undefined, from: 'card' });
    setView(S.jview);
    if (S.dkFor !== s.i) { S.dk = 0; S.dkFor = s.i; }
    if ($('#drive-b')) { driveLabel(s.i); $('#drive-b').onclick = () => runDrive(s.i); }
    const div = e => { if (S.jview === 'photo') return; const rr = box.getBoundingClientRect(); S.divider = Math.max(0, Math.min(1, (e.clientX - rr.left) / rr.width)); scene.set({ divider: S.divider }); sweep = null; };
    box.addEventListener('pointerdown', e => { if (S.jview === 'photo') return; box.setPointerCapture(e.pointerId); div(e); });
    box.addEventListener('pointermove', e => { if (box.hasPointerCapture(e.pointerId)) div(e); });
  } else if (s.kind === 'whatif') {
    el.innerHTML = whatIf.html(); whatIf.mount(el);
  } else if (WATER.has(s.kind)) {
    buildWater(el, s);
  } else if (REAL && s.kind === 'air') {
    el.innerHTML = today.airHtml();
  } else if (s.kind === 'air') {
    el.innerHTML = `<h2>${w('airTitle')}</h2><div class="sub">${tag(w, 'sim', 'sim')}<span>PM2.5 · US EPA AQI</span></div>
      <div class="big"><b id="aqi-v"></b><span class="cat" id="aqi-c"></span></div><div class="fine" id="aqi-s"></div>
      <canvas class="chart" id="achart"></canvas><p class="fine">${w('airNote')}</p>
      <h3 class="sec">${w('liveTitle')} ${tag(w, 'measured', 'live-air')}</h3><div id="live-air"><p class="fine">${w('liveWaitAll')}</p></div>`;
    loadLive('air');
  } else if (s.kind === 'dc') {
    el.innerHTML = `<h2>${w('dcTitle')}</h2><div class="sub">${tag(w, REAL ? 'whatif' : 'sim', REAL ? 'whatif-dc' : 'sim')}</div>
      <div class="flow">
        <div class="st"><i>◉</i><span>${w('dc1')} · ${sim.J.length} + ${FX.gauges.length}</span></div><div class="ar">↓</div>
        <div class="st"><i>⬡</i><span>${w('dc2')}</span></div><div class="ar">↓</div>
        <div class="st"><i>{ }</i><span>${w('dc3')} · <span id="dc-bytes"></span></span></div><div class="ar">↓</div>
        <div class="st"><i>▦</i><span>${w('dc4')}</span></div><div class="ar">↓</div>
      </div>
      <div class="uses">${w('uses').map(u => `<span>${esc(u)}</span>`).join('')}</div>
      <h3 class="sec">${w('dcWho')}</h3><div class="who">${w('who').map(u => `<div>${esc(u)}</div>`).join('')}</div>
      <h3 class="sec">${w('dcWhy')}</h3><div class="uses">${w('why').map(u => `<span>${esc(u)}</span>`).join('')}</div>
      <p class="fine">${w('dcNote')}</p>${region ? `<button class="btn" id="region-b">${esc(w('rgOpen'))}</button>` : ''}${REAL ? `<p class="fine">${esc(w('whatIfT'))}</p><button class="btn" id="whatif-b">${esc(w('whatIfB'))}</button>` : ''}`;
    if ($('#whatif-b')) $('#whatif-b').onclick = () => openCard({ kind: 'whatif' });
    if ($('#region-b')) $('#region-b').onclick = () => openRegion('card');
  } else if (REAL && s.kind === 'traffic') {
    const yrs = DATA.panos ? Object.values(DATA.panos.panos).map(p => +p.date.slice(0, 4)) : [];
    el.innerHTML = `<h2>${w('trafficTitle')}</h2><div class="sub">${tag(w, flow && flow.on ? 'measured' : 'none', 'flow')}<span>Mapbox · ${esc(w('flowLive'))}</span></div>
      <div id="flow-o" aria-live="polite"></div>
      ${flow && flow.on ? `<button class="btn" id="flow-b">${esc(w('flowB'))}</button>` : `<p class="fine">${esc(w('liveOff'))}</p>`}
      <h3 class="sec">${w('realH')}</h3><p class="fine">${esc(w('realT', { n: signals ? signals.n : 0, y: yrs.length ? (Math.min(...yrs) === Math.max(...yrs) ? Math.max(...yrs) : Math.min(...yrs) + '–' + Math.max(...yrs)) : '' }))}</p>`;
    if ($('#flow-b')) $('#flow-b').onclick = runFlow;
    fillFlow();
    if (flow && flow.on && !flow.busy && !(flowSum && Date.now() - flowSum.at < 120000)) runFlow();      // the tap that opened the card is the ask
  } else if (s.kind === 'traffic') {
    const yrs = DATA.panos ? Object.values(DATA.panos.panos).map(p => +p.date.slice(0, 4)) : [];
    el.innerHTML = `<h2>${w('trafficTitle')}</h2><div class="sub"><span class="tagsim">${w('modelled')}</span></div>
      <div class="big"><b id="tr-v" style="font-size:30px"></b></div>
      <h3 class="sec">${w('busiest')}</h3><div class="list" id="tr-list"></div>
      ${drive && drive.on ? `<h3 class="sec">${w('liveTitle')} <span class="tagreal">${w('real')}</span></h3><p class="fine">${w('liveT')}</p><button class="btn" id="tr-live">${w('trLive')}</button>` : ''}
      <h3 class="sec">${w('realH')}</h3><p class="fine">${esc(w('realT', { n: signals ? signals.n : 0, y: yrs.length ? (Math.min(...yrs) === Math.max(...yrs) ? Math.max(...yrs) : Math.min(...yrs) + '–' + Math.max(...yrs)) : '' }))}</p>
      <h3 class="sec">${w('modelH')}</h3><p class="fine">${w('modelT')}</p>`;
    if ($('#tr-live')) $('#tr-live').onclick = () => { const i = busiestAt(S.m); openCard({ kind: 'j', i }); runDrive(i); };
  } else if (s.kind === 'lmk') {
    const l = LMK[s.id], ph = DATA.photos && DATA.photos[s.id], wk = (DATA.wiki && DATA.wiki[s.id]) || {}, wl = wk[lang] || wk.en;
    el.innerHTML = `<h2>${esc((l[lang] || l.en).split(' · ')[0])}</h2>
      ${ph ? `<img class="lmk-img" src="photo/${s.id}.webp" alt="" width="${ph.w}" height="${ph.h}">` : ''}
      <p class="lmk-t">${esc(l['t_' + lang] || l.t_en || '')}</p>
      <div class="credit">${ph ? `<a href="${esc(ph.page)}" target="_blank" rel="noopener">${esc(w('photoCredit', { by: ph.author, lic: ph.licence }))}</a>` : ''}${wl ? ` · <a href="${esc(wl)}" target="_blank" rel="noopener">Wikipedia</a>` : ''}</div>`;
    const im = el.querySelector('.lmk-img'); if (im) im.onerror = () => im.remove();
  } else if (s.kind === 'stop') {
    const st = DATA.buses.stops[s.i]; if (buses) buses.select(s.i);
    el.innerHTML = `<h2>${esc((lang === 'km' && st.km) || st.n || w('busStop'))}</h2>
      <div class="sub"><span class="tagreal">${w('real')}</span><span>${esc(w(st.r.length === 1 ? 'busLines1' : 'busLines', { n: st.r.length }))}</span></div>
      <div class="list">${st.r.map(ri => { const r = DATA.buses.routes[ri]; return `<div><span><i class="bdot" style="background:${buses ? buses.colOf(ri) : '#4fc3f7'}"></i>${esc([r.ref, r.name].filter(Boolean).join(' · '))}</span></div>`; }).join('')}</div>
      <p class="fine">${w('busNote')}</p>`;
  } else if (things && THINGS.includes(s.kind)) {
    el.innerHTML = things.html(s); things.mount(el, s, { reach: (x, y) => { clearHold(); runReach(x, y); }, wide: () => world.flyTo({ x: POSE.x, y: POSE.y, dist: 15000, az: world.ctrl.az, el: 0.95 }, 1400, 'button') });
  } else if (s.kind === 'place') {
    const c = prepR ? cellAt(prepR, s.x, s.y) : -1;
    if (c < 0) { el.innerHTML = `<h2>${w('hereTitle')}</h2><p class="fine">${w('unavailable')}</p>`; return; }
    const occ = prepR.t.occ[c], har = prepR.har[c];
    el.innerHTML = `<h2>${w('hereTitle')} <span style="font-weight:400;color:var(--muted)">${esc(nearName(s.x, s.y))}</span></h2>
      <div class="sub">${REAL ? tag(w, 'forecast', 'td-air') + `<span>${esc(w('tdCity'))}</span>` : tag(w, 'sim', 'sim')}</div>
      <div class="list"><div><span>AQI</span><b id="p-aqi"></b></div><div><span>${w('rain')}</span><b id="p-rain"></b></div>
        <div><span>${w('water')}</span><b>${Number.isFinite(har) ? w('har', { m: har.toFixed(1) }) : '·'}</b></div></div>
      <p class="fine">${occ === 255 ? '' : tag(w, 'satellite', 'sat') + ' ' + (occ > 0 ? w('satWater', { p: occ }) : w('satNone'))}</p>
      ${shadeOf() ? shade.html() : ''}
      ${s.held ? `<p class="verdict" style="color:var(--paper)">${tag(w, 'calc', 'calc-reach')} ${esc(w('holdCard', { t: dur(s.sec / 60), n: num(s.n) }))}</p><p class="fine">${esc(w('holdMore'))}</p>` : ''}
      <button class="btn" id="reach-b">${w(drive && drive.on ? 'reach10' : 'reach')}</button><div class="fine" id="reach-o"></div>`;
    $('#reach-b').onclick = () => { clearHold(); runReach(s.x, s.y); };
  }
}
// ---------- Water: rain, the river and water in the streets on one card (1 Dec: "water and rain belong in one drawer") ----------
// Three rows at the top say what each is now and how often it is read: rain hour by hour, the river once a day,
// street water from sensors that do not exist yet. Under them the three parts, in one scroll. A row, an old link
// (k=rain, k=river, k=water) or a tap on the river all land on their part of the same card.
function buildWater(el, s) {
  const ra = ALERTS.find(a => a.kind === 'rain'), wa = ALERTS.find(a => a.kind === 'water');
  const rainSec = REAL ? today.rainHtml()
    : `<h2>${w('rainTitle')}</h2><div class="sub">${tag(w, 'sim', 'sim')}</div>
        <div class="big"><b id="rain-v"></b><span>mm/h</span></div>
        <div class="list">${ra ? `<div><span>${w('wRain')}</span><b>${SIM.label(ra.issue).hhmm} · ${w('nJ', { n: ra.warned })}</b></div>
          <div><span>${w('aRain')}</span><b>${SIM.label(ra.event).hhmm} · ${w('nJ', { n: ra.n })}</b></div>
          <div><span>${w('leadMed', { t: '' }).trim()}</span><b>${dur(ra.lead)}</b></div>
          <div><span>${w('late', { n: ra.missed })}</span><b>${ra.missed}/${ra.n}</b></div>` : ''}
          ${wa ? `<div><span>${w('aWater')}</span><b>${SIM.label(wa.event).hhmm} · ${w('nJ', { n: wa.n })} · ${w('leadMed', { t: dur(wa.lead) })}</b></div>` : ''}</div>
        <canvas class="chart" id="rchart"></canvas><p class="fine">${w('rainNote')}</p><p class="fine">${w('dialNote')}</p>
        <h3 class="sec">${w('liveTitle')} ${tag(w, 'calc', 'live-wx')}</h3><div id="live-rain"><p class="fine">${w('liveWaitAll')}</p></div>`;
  const riverSec = river ? river.html() : `<h2>${w('rvTitle')}</h2><p class="fine" id="rv-none">${w('rvNone')}</p>`;
  const groundSec = `<h2>${w('wtGround')}</h2>` + (REAL ? `<div class="sub">${tag(w, 'none', 'wt-kerb')}<span>${esc(w('wtNoKerb'))}</span></div><p class="fine">${esc(w('wtKerbNote'))}</p>`
    : `<div class="sub">${tag(w, 'sim', 'sim')}</div><div class="list"><div class="evrow"><span>${w('streetWater')}</span><b id="sw-v"></b></div></div><canvas class="chart" id="wchart"></canvas>`)
    + (RISES ? `<h3 class="sec" id="rise-h">${w('possible')} ${tag(w, 'whatif', 'whatif')}</h3>
        <div class="ruler"><input id="rise" type="range" min="0" max="14" step="0.5" value="${S.rise}" aria-label="${w('possible')}"><output id="rise-o">+${S.rise} m</output></div>
        <div class="fine" id="rise-s"></div><p class="fine">${w('possibleNote')}</p>` : `<p class="fine" id="rise-none">${esc(w('riseNone'))}</p>`);
  el.innerHTML = `<div class="wtop"><h2>${w('wtTitle')}</h2><span id="wt-time"></span></div>
    <div class="list wsum">
      <div class="evrow tapr" role="button" tabindex="0" data-sec="rain"><span>${w('wtRain')} <small>${w('wtHourly')}</small> <span id="wt-rain-t"></span></span><b id="wt-rain"></b></div>
      <div class="evrow tapr" role="button" tabindex="0" data-sec="river" id="river-row"><span>${w('wtRiver')} <small>${w('wtDaily')}</small> <span id="wt-river-t"></span></span><b id="river-v"></b></div>
      <div class="evrow tapr" role="button" tabindex="0" data-sec="water"><span>${w('wtGround')} ${tag(w, REAL ? 'none' : 'sim', REAL ? 'wt-kerb' : 'sim')}</span><b id="wt-ground"></b></div>
    </div>
    <section class="wsec" id="sec-rain">${rainSec}</section><section class="wsec" id="sec-river">${riverSec}</section><section class="wsec" id="sec-water">${groundSec}</section>`;
  if (river) { river.mount(el.querySelector('#sec-river')); loadRiver(); }
  if (!REAL) loadLive('rain');
  if ($('#rise')) $('#rise').addEventListener('input', e => setRise(+e.target.value));
  // a row leads to its part; the card's kind follows, so a link made now opens on that part
  const to = (k, smooth) => { const t = el.querySelector('#sec-' + k); if (t) t.scrollIntoView({ block: 'start', behavior: smooth && !reduced ? 'smooth' : 'auto' }); };
  el.querySelectorAll('.wsum [data-sec]').forEach(row => {
    const go = e => { if (e.target.closest('.ev')) return; S.sel = { kind: row.dataset.sec }; to(row.dataset.sec, true); };
    row.addEventListener('click', go); row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
  });
  S.wday = dayInPhnomPenh(+scenarioDate(S.m));
  if (s.kind !== 'water' || s.part) requestAnimationFrame(() => { if (S.sel === s) to(s.part || s.kind); });
}
function updateWater(C) {
  const el = $('#card-body'), m = S.m; if (!el.querySelector('#sec-rain')) return;
  const L = SIM.label(m); $('#wt-time').textContent = `${dayNames()[L.day] || ''} · ${L.hhmm}`;
  // the river row is DHRW's reading for the calendar day under the time bar
  // a day with no reading yet shows that day's forecast, labelled as one; a day with neither shows the newest reading and its date
  const rd = dayInPhnomPenh(+scenarioDate(m)), rv = river ? river.reading(rd) : null, fc = river && rv === null ? river.levelOn(rd) : null, hd = river ? river.head() : null;
  const rShow = rv !== null ? { v: rv, d: rd, kind: 'measured' } : fc && fc.level !== null ? { v: fc.level, d: rd, kind: fc.kind === 'fc' ? 'forecast' : 'measured' } : hd && hd.s.level !== null ? { v: hd.s.level, d: hd.date, kind: hd.kind } : null;
  $('#river-v').textContent = (rShow ? w('rvRow', { v: rShow.v.toFixed(2), d: river.dShort(rShow.d) }) : river ? '·' : w('rvNoGauge')) + ' ›';
  { const k = rShow ? rShow.kind : 'none', t = $('#wt-river-t'); if (t.dataset.k !== k) { t.dataset.k = k; t.innerHTML = river ? tag(w, k, 'rv-now') : ''; } }
  // the time bar moved to another day: the river's own chart goes to that day too (a reading, or a forecast)
  if (REAL && river && rd !== S.wday) { S.wday = rd; river.day = rd; }
  if (REAL) {
    const r = today.rain(m);
    { const k = r.kind === 'none' || !r.kind ? 'none' : r.kind, t = $('#wt-rain-t'); if (t.dataset.k !== k) { t.dataset.k = k; t.innerHTML = tag(w, k, 'td-wx'); } }
    $('#wt-rain').textContent = (r.mm === null ? '·' : w('wtRainNow', { mm: r.mm.toFixed(1) })) + ' ›';
    $('#wt-ground').textContent = '›';
    today.update(el, 'rain', m);
  } else {
    { const t = $('#wt-rain-t'); if (t.dataset.k !== 'sim') { t.dataset.k = 'sim'; t.innerHTML = tag(w, 'sim', 'sim'); } }
    $('#wt-rain').textContent = w('wtRainSim', { mm: Math.round(C.rainMax) }) + ' ›';
    $('#wt-ground').textContent = w('wtKerbSim', { n: C.wet, cm: C.waterMax.toFixed(0) }) + ' ›';
    $('#rain-v').textContent = Math.round(C.rainMax);
    drawSeries($('#rchart'), sim.J.slice(0, 6).map((j, i) => ({ a: j.rain, col: ['#7aa7ff', '#9fd0ff', '#5fd4e6', '#a98bff', '#c9d1dc', '#3aa0ff'][i], max: 120 })), { from: -60, to: 300, mark: 25 });
    $('#sw-v').textContent = `${w('nJ', { n: C.wet })} · ${C.waterMax.toFixed(0)} cm`;
    drawSeries($('#wchart'), sim.J.slice(0, 6).map((j, i) => ({ a: j.water, col: ['#3aa0ff', '#5fd4e6', '#7aa7ff', '#9fd0ff', '#2f7fd6', '#a0e6ff'][i], max: 60 })), { from: -30, to: 360, mark: SIM.KERB });
  }
}
function updateCard(C) {
  const s = S.sel; if (!s) return;
  const m = S.m, k = C.k;
  if (s.kind === 'cams') { updateCams(); return; }
  if (s.kind === 'j' && scene) {
    const j = sim.J[s.i];
    scene.set({ minute: m, volume: Math.round(j.flow[k]), rain: Math.round(j.rain[k] * 10) / 10, water: Math.round(j.water[k] * 10) / 10, pm25: Math.round(j.pm[k]), lang });
    const a = sim.aqiAt(j, m), p = scene.packet();
    if (!$('#jnums')) return;
    $('#jnums').innerHTML = [[num(p.vehiclesPerMin ?? j.flow[k]), w('vpm')], [num(j.queue[k]) + ' m', w('queue')], [a, 'AQI'], [j.water[k].toFixed(0) + ' cm', w('water')]]
      .map(([v, l]) => `<div class="num"><b>${v}</b><span>${l}</span></div>`).join('');
    $('#pkt').textContent = '{\n' + Object.entries(p).map(([kk, v]) => `  "${kk}": ${JSON.stringify(v)}`).join(',\n') + '\n}';
    $('#pbytes').textContent = w('bytes', { n: scene.packetBytes() });
    drawSeries($('#jchart'), [{ a: j.flow, col: '#ffb347', max: j.peak * 1.15 }, { a: j.queue, col: '#ff5a4d', max: 600 }]);
  } else if (things && s.kind === 'sky') {
    things.update($('#card-body'), s, m);
  } else if (WATER.has(s.kind)) {
    updateWater(C);
  } else if (REAL && s.kind === 'air') {
    today.update($('#card-body'), 'air', m);
  } else if (s.kind === 'air') {
    const j = C.worst, cat = SIM.catOf(C.aqiMax);
    $('#aqi-v').textContent = C.aqiMax; $('#aqi-c').textContent = w(cat.key); $('#aqi-c').style.background = cat.col;
    $('#aqi-s').textContent = `${w('airWorst', { n: sim.J.length })} · ${j.id} ${nearName(j.x, j.y)} · ${j.pm[k].toFixed(0)} µg/m³`;
    drawAir($('#achart'), j);
  } else if (REAL && s.kind === 'traffic') {
    /* filled when the answer arrives */
  } else if (s.kind === 'traffic') {
    $('#tr-v').textContent = $('#c-traffic').textContent;
    const top = sim.J.map((j, i) => ({ j, i, q: j.queue[k] })).sort((a, b) => b.q - a.q).slice(0, 4);
    $('#tr-list').innerHTML = top.map(t => `<div role="button" tabindex="0" data-i="${t.i}" style="cursor:pointer"><span>${t.j.id} ${esc(nearName(t.j.x, t.j.y))}</span><b>${num(t.q)} m</b></div>`).join('');
    $('#tr-list').querySelectorAll('[data-i]').forEach(d => d.onclick = () => openCard({ kind: 'j', i: +d.dataset.i }));
  } else if (s.kind === 'dc') {
    const bytes = new TextEncoder().encode(JSON.stringify({ t: '07:40', node: 'J-01', vehiclesPerMin: 64, peoplePerMin: 12, queueM: 120, rainMmH: 0, waterCm: 0, pm25: 72, quality: 'ok' })).length;
    $('#dc-bytes').textContent = w('bytes', { n: bytes });
  } else if (s.kind === 'place') {
    if (!prepR || cellAt(prepR, s.x, s.y) < 0 || !$('#p-aqi')) return;
    if (REAL) { const a = today.air(m), r = today.rain(m); $('#p-aqi').textContent = a.aqi === null ? '·' : `${a.aqi}${a.pm25 === null || a.pm25 === undefined ? '' : ' · ' + a.pm25.toFixed(0) + ' µg/m³'}`; $('#p-rain').textContent = r.mm === null ? '·' : `${r.mm.toFixed(1)} mm`; }
    else { const pm = sim.air.at(s.x, s.y, m);
    $('#p-aqi').textContent = `${SIM.aqi(pm)} · ${pm.toFixed(0)} µg/m³`; $('#p-rain').textContent = `${SIM.rainAtM(s.x, s.y, m).toFixed(0)} mm/h`; }
    if (shade) shade.update($('#card-body'), s.x, s.y, m);
  }
}

// each corner's state in the camera list: in the storm, what the corner is seeing; on the real day, whether it has a photo
function updateCams() {
  const P = DATA.panos ? DATA.panos.panos : {}, k = sim.idx(S.m);
  sim.J.forEach((j, i) => {
    const el = $('#cs-' + i); if (!el) return;
    const st = REAL ? (P[j.id] && !panoFail.has(j.id) ? 'photo' : '') : jState(i, S.m, k).state;
    if (el.dataset.st === st) return; el.dataset.st = st;
    el.textContent = st ? w(st === 'photo' ? 'camPhoto' : camState[st]) : ''; el.style.setProperty('--sc', st === 'photo' ? 'var(--cyan)' : STATE_COL[st] || 'var(--muted)');
  });
}
// a place or a camera by name, from the Map panel
function findPlaces(q) {
  const o = $('#find-o'); if (!o) return;
  q = q.trim().toLowerCase(); if (!q) { o.innerHTML = ''; return; }
  const name = l => (l[lang] || l.en).split(' · ')[0];
  const hits = [...Object.values(LMK).filter(l => name(l).toLowerCase().includes(q) || (l.en || '').toLowerCase().includes(q)).map(l => ({ t: name(l), sub: '', go: () => { openLandmark(l.id); const p = toLocal(l.lng, l.lat); world.flyTo({ x: p.x, y: p.y, dist: Math.min(world.ctrl.dist, 3200), az: world.ctrl.az, el: Math.max(world.ctrl.el, 0.75) }, 600, 'button'); } })),
    ...sim.J.map((j, i) => ({ j, i, near: nearName(j.x, j.y) })).filter(x => x.j.id.toLowerCase().includes(q) || x.near.toLowerCase().includes(q)).map(x => ({ t: x.j.id, sub: x.near, go: () => { openCard({ kind: 'j', i: x.i }); world.flyTo(poseNear(x.j), 600, 'button'); } }))].slice(0, 8);
  o.innerHTML = hits.length ? hits.map((h, n) => `<div class="tapr" role="button" tabindex="0" data-n="${n}"><span>${esc(h.t)} <small>${esc(h.sub)}</small></span><b>›</b></div>`).join('') : `<p class="fine">${esc(w('uxFindNone'))}</p>`;
  o.querySelectorAll('[data-n]').forEach(d => { const go = () => hits[+d.dataset.n].go(); d.onclick = go; d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
}
// the modes: a press opens that mode's panel; a press on the mode already open goes back to the map
function pressMode(m) {
  const cur = S.sel && cardOpen() ? modeOf(S.sel.kind) : null;
  if (cur === m) { if (m === 'map') closeSheet(); else closeCard(); return; }
  hideTitle();
  openCard(m === 'map' ? { kind: 'map' } : m === 'alerts' ? { kind: 'alerts' } : m === 'cams' ? { kind: 'cams' } : m === 'weather' ? { kind: S.wxLast || 'air' } : { kind: 'whatif' });
}
// the time bar on a phone: a round button that opens across the top
function tbLabel() {
  const p = $('#play'); if (!p) return;
  p.setAttribute('aria-label', MODE !== 'wide' && !tbIsOpen() ? w('tbOpen') : w(S.playing ? 'pause' : 'play'));
}
function openTb() {
  if (MODE === 'wide' || tbIsOpen()) return;
  document.documentElement.classList.add('tb-open'); areaV = null; tbLabel();
  requestAnimationFrame(() => tbar.resize()); setTimeout(() => { tbar.resize(); areaV = null; }, reduced ? 0 : 360);
}
function closeTb() { if (!tbIsOpen()) return; document.documentElement.classList.remove('tb-open'); areaV = null; tbLabel(); }

// ---------- real drive times from Mapbox, asked when a person taps ----------
const KEYW = { low: 'kLow', moderate: 'kMod', heavy: 'kHeavy', severe: 'kSevere', unknown: 'kNone' };
const busiestAt = m => { const k = sim.idx(m); let b = 0; sim.J.forEach((j, i) => { if (j.queue[k] > sim.J[b].queue[k]) b = i; }); return b; };
function destsFor(i) {
  const a = sim.J[i];
  return sim.J.map((j, k) => ({ k, d: Math.hypot(j.x - a.x, j.y - a.y) })).filter(o => o.d >= 1000).sort((p, q) => p.d - q.d).slice(0, 4).map(o => o.k);
}
const ppTime = () => new Date().toLocaleTimeString(lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: CITY.tz });
function driveLabel(i) { const b = $('#drive-b'), ds = destsFor(i); if (b && ds.length) b.textContent = w('liveB', { to: sim.J[ds[S.dk % ds.length]].id }); }
// a pose that fits the route into the part of the map the card leaves visible
function fitRoute(pts) {
  const c = world.ctrl, az = c.az, el = 1.0, cam = world.camera, ca = Math.cos(az), sa = Math.sin(az);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) {
    const u = p.x * ca + p.y * sa, v = -p.x * sa + p.y * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  const H = cam.view && cam.view.enabled ? cam.view.fullHeight : innerHeight, k = H / (2 * Math.tan(cam.fov * Math.PI / 360));
  const A = openArea(), visW = innerWidth - A.l - A.r, visH = innerHeight - A.t - A.b - 60;
  const dist = Math.max(900, k * Math.max((u1 - u0) / (visW * 0.78), (v1 - v0) * Math.sin(el) / (Math.max(160, visH) * 0.78)));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, dist, az, el };
}
async function runDrive(i) {
  const o = $('#drive-o'), b = $('#drive-b'); if (!o || !b || !drive || drive.busy) return;
  const ds = destsFor(i); if (!ds.length) return;
  const a = sim.J[i], z = sim.J[ds[S.dk % ds.length]];
  b.disabled = true; o.innerHTML = `<p class="fine">${esc(w('liveWait'))}</p>`;
  try {
    const r = await drive.ask(a, z);
    if (!(S.sel && S.sel.kind === 'j' && S.sel.i === i) || !document.body.contains(o)) { drive.clear(); return; }
    const gap = r.usualMin ? r.min / r.usualMin - 1 : null;
    const verdict = gap == null ? '' : Math.abs(gap) < 0.05 ? w('usual') : w(gap > 0 ? 'slower' : 'faster', { p: Math.round(Math.abs(gap) * 100) });
    const vcol = gap == null ? 'var(--muted)' : gap > 0.25 ? CONG.heavy : gap > 0.05 ? CONG.moderate : CONG.low;
    const key = ['low', 'moderate', 'heavy', 'severe', 'unknown'].filter(c => r.share[c] > 0.005)
      .map(c => `<span><i style="background:${CONG[c]}"></i>${esc(w(KEYW[c]))} ${Math.round(r.share[c] * 100)}%</span>`).join('');
    o.innerHTML = `<div class="list"><div><span>${a.id} → ${z.id} · ${r.km.toFixed(1)} km</span><b>${esc(w('liveNow'))} ${Math.round(r.min)} min</b></div>${r.usualMin ? `<div><span>${esc(w('liveUsual'))}</span><b>${Math.round(r.usualMin)} min</b></div>` : ''}</div>
      ${verdict ? `<p class="verdict" style="color:${vcol}">${esc(verdict)}</p>` : ''}<div class="ckey">${key}</div>
      <div class="credit mb"><a class="mb-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener" aria-label="Mapbox"></a><span><a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">© Mapbox</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> <a href="${drive.feedback(a.x, a.y)}" target="_blank" rel="noopener"><b>Improve this map</b></a></span></div>
      <p class="fine">${esc(w('liveAt', { t: ppTime() }))} ${esc(w('liveNote'))}</p>`;
    showFit(o, fitRoute(r.pts));
    o.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    S.dk++;
  } catch (e) {
    if (document.body.contains(o)) o.innerHTML = `<p class="fine">${esc(w({ offline: 'liveOff', limit: 'liveLimit' }[e && e.why] || 'liveFail'))}</p>`;
  } finally { if (document.body.contains(b)) { b.disabled = false; driveLabel(i); } }
}

// a small chart of one or more series over the window (or a part), with the playhead
function sizeChart(cv) {
  const dpr = Math.min(2, devicePixelRatio || 1), Wd = cv.clientWidth, Hd = cv.clientHeight;
  if (cv.width !== Math.round(Wd * dpr)) { cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wd, Hd);
  return { c, Wd, Hd };
}
function axis(c, X, Hd, Wd, from, to) {
  c.fillStyle = 'rgba(11,18,32,.55)'; c.fillRect(X(S.m), 0, Wd - X(S.m), Hd);
  c.fillStyle = '#f5c451'; c.fillRect(X(S.m) - 1, 0, 2, Hd);
  c.fillStyle = '#b7c0cf'; c.font = '10px Kantumruy Pro, system-ui';
  const stepM = to - from > 1000 ? 360 : 60;
  for (let m = Math.ceil(from / stepM) * stepM; m <= to; m += stepM) c.fillText(SIM.label(m).hhmm, X(m) + 2, Hd - 3);
}
function drawSeries(cv, series, { from = SIM.M0, to = SIM.M1, mark = null } = {}) {
  if (!cv) return;
  const { c, Wd, Hd } = sizeChart(cv);
  const X = m => 4 + (m - from) / (to - from) * (Wd - 8);
  c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, Wd, Hd);
  series.forEach((s, si) => {
    const Y = v => Hd - 14 - Math.min(1, v / s.max) * (Hd - 24);
    if (mark != null && si === 0) { c.strokeStyle = 'rgba(255,90,77,.7)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, Y(mark)); c.lineTo(Wd, Y(mark)); c.stroke(); c.setLineDash([]); }
    c.strokeStyle = s.col; c.lineWidth = 1.8; c.beginPath();
    for (let m = from; m <= to; m += SIM.STEP) { const x = X(m), y = Y(s.a[sim.idx(m)]); m === from ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
  });
  axis(c, X, Hd, Wd, from, to);
}
// AQI at one sensor: what happened up to now, and the forecast made now for the next 3 hours
function drawAir(cv, j) {
  const from = Math.max(SIM.M0, Math.min(SIM.M1 - 1440, S.m - 720)), to = from + 1440, { c, Wd, Hd } = sizeChart(cv);
  const X = m => 4 + (m - from) / (to - from) * (Wd - 8), Y = a => Hd - 14 - Math.min(1, a / 220) * (Hd - 24);
  let lo = 0;
  for (const cat of SIM.CATS.slice(0, 5)) { const hi = Math.min(220, cat.max); c.fillStyle = cat.col + '40'; c.fillRect(0, Y(hi), Wd, Y(lo) - Y(hi)); lo = hi; }
  c.strokeStyle = '#f4f1ea'; c.lineWidth = 2; c.beginPath();
  for (let m = from; m <= S.m; m += 10) { const y = Y(sim.aqiAt(j, m)); m === from ? c.moveTo(X(m), y) : c.lineTo(X(m), y); }
  c.stroke();
  const now = sim.hourMean(j.pm, S.m), base = sim.air.shape(j.rd, S.m - 30);
  c.strokeStyle = '#f5c451'; c.setLineDash([5, 4]); c.lineWidth = 2; c.beginPath(); c.moveTo(X(S.m), Y(sim.aqiAt(j, S.m)));
  for (let k = 20; k <= 180; k += 20) c.lineTo(X(S.m + k), Y(SIM.aqi(now * sim.air.shape(j.rd, S.m + k) / base)));
  c.stroke(); c.setLineDash([]);
  axis(c, X, Hd, Wd, from, to);
}

// ---------- possible water level and reach ----------
let mask = null;
function setRise(r) {
  S.rise = r; const o = $('#rise-o'), t = $('#rise-s'); if (o) o.textContent = `+${r} m`;
  if (r > 0) {
    flood(prepR, r, mask); world.setFlood(mask); const u = streetsUnder(prepR, mask, DATA.geo), c = underBlue(mask);
    if (spots) spots.set(c.list);
    if (t) t.innerHTML = `${esc(w('streetsUnder', { km: u.km.toFixed(0) }))}<br><b>${esc(w('inBlue', c.w))}</b>${placeKey()}<span class="credit">${esc(w('popSrc'))}</span>`;
    return u.km;
  }
  world.setFlood(null); if (spots) spots.clear(); if (t) t.textContent = ''; return 0;
}
const roundP = n => n < 1000 ? Math.round(n / 10) * 10 : n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000;
const countWords = (people, list) => {
  const k = { s: 0, h: 0, m: 0 }; for (const p of list) k[p[2]]++;
  const parts = ['s', 'h', 'm'].filter(c => k[c]).map(c => w('n' + c.toUpperCase() + (k[c] === 1 ? '1' : ''), { n: k[c] }));
  return { p: num(roundP(people)), rest: parts.length ? w('sep') + parts.join(w('sep')) : '' };
};
// what lies under a possible river level: people (population map) and places (OpenStreetMap)
function underBlue(mask) {
  let people = 0; if (popArr) for (let i = 0; i < mask.length; i++) if (mask[i]) people += popArr[i];
  const list = DATA.places && placeCells ? DATA.places.pts.filter((_, k) => placeCells[k] >= 0 && mask[placeCells[k]]) : [];
  return { list, w: countWords(people / 10, list) };
}
// what lies inside the ten-minute drive
function insideRings(rings) {
  const pts = rings.flat(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && rings.some(r => inRing(r, x, y));
  let people = 0;
  if (popArr && prepR) {
    const g = prepR.t.grid, o = DATA.geo.origin, kx = DATA.geo.kx, ky = DATA.geo.ky, dl = (g.east - g.west) / g.w, dt = (g.north - g.south) / g.h;
    for (let r = 0; r < g.h; r++) { const y = (g.north - (r + 0.5) * dt - o.lat) * ky; if (y < y0 || y > y1) continue;
      for (let c = 0; c < g.w; c++) { const v = popArr[r * g.w + c]; if (!v) continue; const x = (g.west + (c + 0.5) * dl - o.lon) * kx; if (inside(x, y)) people += v; } }
  }
  const list = DATA.places ? DATA.places.pts.filter(p => inside(p[0], p[1])) : [];
  return { list, w: countWords(people / 10, list) };
}
const placeKey = () => `<div class="ckey">${['s', 'h', 'm'].map(k => `<span><i style="background:${PLACE_COL[k]};height:9px;width:9px"></i>${esc(w('pk' + k.toUpperCase()))}</span>`).join('')}</div>`;
const mbCredit = (x, y) => `<div class="credit mb"><a class="mb-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener" aria-label="Mapbox"></a><span><a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">© Mapbox</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> <a href="${drive.feedback(x, y)}" target="_blank" rel="noopener"><b>Improve this map</b></a></span></div>`;
const ppHM = iso => new Date(iso).toLocaleTimeString(lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: CITY.tz });
let sensorEls = [];
function clearReal() {
  if (buses) buses.select(-1); if (area) area.clear(); if (spots && !S.rise) spots.clear();
  for (const L of sensorEls) { L.el.remove(); const k = labelEls.indexOf(L); if (k >= 0) labelEls.splice(k, 1); } sensorEls = [];
}
async function loadLive(kind) {
  const box = $('#live-' + kind); if (!box) return;
  try {
    const d = await fetchLive();
    if (!document.body.contains(box)) return;
    if (kind === 'air') {
      box.innerHTML = d.air && d.air.length
        ? `<div class="list">${d.air.map(a => { const aq = SIM.aqi(a.pm25), cat = SIM.catOf(aq); return `<div><span>${esc(a.name)} · ${esc(ppHM(a.at))}</span><b><i class="bdot" style="background:${cat.col}"></i>${a.pm25} µg/m³ · AQI ${aq}</b></div>`; }).join('')}</div>
          <p class="credit">${esc(w('airSrc'))} · <a href="https://openaq.org/" target="_blank" rel="noopener">OpenAQ</a></p>`
        : `<p class="fine">${esc(w('noSensors'))}</p>`;
      for (const a of d.air || []) {
        const el = document.createElement('div'), aq = SIM.aqi(a.pm25), cat = SIM.catOf(aq);
        el.className = 'lbl sensor'; el.innerHTML = `<i style="background:${cat.col}"></i>PM2.5 ${a.pm25}`; $('#labels').append(el);
        const L = { el, p: toLocal(a.lon, a.lat), id: 'sensor', h: 40, w: 0 }; labelEls.unshift(L); sensorEls.push(L);
      }
    } else {
      const x = d.weather;
      box.innerHTML = x ? `<div class="list"><div><span>${esc(w('temp'))}</span><b>${x.t} °C</b></div><div><span>${esc(w('rain'))}</span><b>${x.rain} mm</b></div>
          <div><span>${esc(w('humid'))}</span><b>${x.rh}%</b></div><div><span>${esc(w('windW'))}</span><b>${x.wind} km/h</b></div></div>
          <p class="credit">${esc(w('wxSrc', { t: x.at.slice(11, 16) }))} · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p>`
        : `<p class="fine">${esc(w('liveFailAll'))}</p>`;
    }
  } catch (e) {
    if (document.body.contains(box)) box.innerHTML = `<p class="fine">${esc(w(e && e.why === 'offline' ? 'liveOffAll' : 'liveFailAll'))}</p>`;
  }
}
let rd = null, reachAnim = null;
let reachNote = '';
async function runReach(x, y) {
  reachNote = '';
  if (drive && drive.on && navigator.onLine) {
    const o = $('#reach-o'), b = $('#reach-b'); if (!o || !b || b.disabled) return;
    b.disabled = true; o.textContent = w('liveWait');
    try {
      const rings = await fetchIsochrone(DATA.mapbox.token, DATA.geo, x, y, 10);
      if (!(S.sel && S.sel.kind === 'place') || !document.body.contains(o)) return;
      area.set(rings); if (reachLayer) reachLayer.visible(false);
      const c = insideRings(rings); if (spots) spots.set(c.list);
      o.innerHTML = `<b class="verdict">${esc(w('reach10Out', c.w))}</b>${placeKey()}${mbCredit(x, y)}<p class="fine">${esc(w('liveAt', { t: ppTime() }))} ${esc(w('liveNote'))} ${esc(w('popSrc'))}</p>`;
      showFit(o, fitRoute(rings.flat().map(([px, py]) => ({ x: px, y: py }))));
      if (document.body.contains(b)) b.disabled = false;
      return;
    } catch (e) {
      if (document.body.contains(b)) b.disabled = false;
      if (!(S.sel && S.sel.kind === 'place') || !document.body.contains(o)) return;
      reachNote = w({ offline: 'liveOff', limit: 'liveLimit' }[e && e.why] || 'liveFail') + ' ' + w('modelInstead');
    }
  }
  if (!city && makeCity) makeCity();
  if (!city) return;
  if (!rd) rd = { dist: new Float64Array(city.nN), times: new Float32Array(city.nB) };
  const st = K.startAt(city, x, y);
  K.reach(city, st, 'tuk', null, 720, rd.dist); K.doorTimes(city, rd.dist, 0, rd.times);
  reachLayer.set(rd.dist, city.cost.tuk, null, null); reachLayer.pin(x, y); reachLayer.U.uBudget.value = 600;
  reachLayer.visible(true); reachAnim = reduced ? null : { t0: performance.now() }; if (reduced) reachLayer.U.uFront.value = 600;
  $('#reach-o').textContent = (reachNote ? reachNote + ' ' : '') + w('reachOut', { n: num(K.countWithin(rd.times, 600)) });
}

// a result on the map that may reach past the screen: in cinematic mode the map goes to it; otherwise a button offers to
function showFit(box, pose) {
  if (motion.cine) { world.flyTo(pose, 1200); return; }
  const b = document.createElement('button'); b.className = 'btn fit-b'; b.textContent = w('showMap'); b.onclick = () => world.flyTo(pose, 600, 'button'); box.append(b);
}
// a view the tour would like but does not need: taken in cinematic mode, left alone otherwise
const soft = (pose, ms) => { if (motion.cine) world.flyTo(pose, ms); };
// everything the page set moving by itself stops at once
function stopMoves() {
  S.orbit = null; tween = null; sweep = null; clearTimeout(tourT); clearTimeout(demoT);
  if (world) world.ctrl.anim = null; if (pano) pano.stop(); if (things) things.stopRide();
  if (rise) { rise = null; world.setRise(1); }
  if (S.hold && S.hold.auto) clearHold();
  setPlaying(false);
}

// ---------- story: one button through the day ----------
let tween = null, sweep = null, STORY = [];
function tweenTime(to) {
  setPlaying(false);
  if (reduced || Math.abs(to - S.m) < 1) { tween = null; setTime(to); return; }
  tween = { from: S.m, to, t0: performance.now(), ms: Math.min(2400, Math.max(900, 1600 * Math.abs(to - S.m) / 600)) };
}
const poseNear = (j, d = 2600) => ({ x: j.x, y: j.y - d * 0.3, dist: d, az: POSE.az, el: 0.72 });
const RISE = +(Q.get('rise') || 9), RISE_POSE = CITY.camera.rise;
function makeStory() {
  const AL = k => ALERTS.find(a => a.kind === k);
  const air = AL('air'), rain = AL('rain'), water = AL('water'), tr = AL('traffic');
  const worstAir = () => { let b = 0; sim.J.forEach((j, i) => { if (sim.aqiAt(j, START) > sim.aqiAt(sim.J[b], START)) b = i; }); return b; };
  const st = [];
  st.push({ cap: () => w('st0'), go: () => { if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); } closeCard(); tweenTime(START); soft(POSE, 1400); } });
  st.push({ cap: () => w(coarse ? 'stTurn' : 'stTurnM'), go: () => { closeCard(); tweenTime(START); soft(POSE, 1000); if (motion.cine) S.orbit = { left: 2 * Math.PI, wait: performance.now() + 1100, rate: 0.9 }; } });
  const i1 = worstAir(), hasPano = () => DATA.panos && DATA.panos.panos[sim.J[i1].id] && !panoFail.has(sim.J[i1].id);
  const canDive = () => !!(dive && hasPano() && dive.has(i1)), iDive = st.length;
  st.push({ cap: () => w(canDive() && motion.cine ? (coarse ? 'stDive' : 'stDiveM') : hasPano() ? 'st1p' : 'st1'), dive: true, go: () => {
    S.orbit = null; tweenTime(START);
    if (canDive() && motion.cine) { dropCard(); world.flyTo(poseNear(sim.J[i1], 1700), 900); clearTimeout(demoT); demoT = setTimeout(() => { if (S.story === iDive && dive.active < 0) dive.enter(i1, { from: 'tour' }); }, reduced ? 0 : 950); return; }
    soft(poseNear(sim.J[i1]), 1400); S.jview = hasPano() ? 'photo' : 'shield'; S.sweepPano = motion.cine; if (S.sel && S.sel.kind === 'j') { killViews(); S.sel = { kind: 'j', i: i1 }; buildCard(); updateCard(cityNow(S.m)); } else openCard({ kind: 'j', i: i1 }); if (!hasPano() && !reduced) sweep = { t0: performance.now() + 500 }; } });
  st.push({ cap: () => w('st1'), go: () => { soft(poseNear(sim.J[i1]), 1200); S.jview = 'shield'; if (!(S.sel && S.sel.kind === 'j')) openCard({ kind: 'j', i: i1 }); else { const b = document.querySelector('.tabs [data-v="shield"]'); if (b) b.click(); } if (!reduced) sweep = { t0: performance.now() + 300 }; } });
  if (air && air.issue != null && air.event != null) st.push({ cap: () => w('st2', { t: dur(air.event - air.issue) }), go: () => { soft(POSE, 1400); tweenTime(START); openCard({ kind: 'air' }); } });
  if (rain && rain.issue != null) st.push({ cap: () => w('st3'), go: () => { closeCard(); soft(POSE, 1400); tweenTime(rain.issue + 1); } });
  if (rain && rain.event != null && rain.lead != null) st.push({ cap: () => w('st4', { t: dur(rain.lead) }), go: () => { closeCard(); tweenTime(rain.event + 20); } });
  if (water && water.lead != null) st.push({ cap: () => w('st5', { t: dur(water.lead) }), go: () => { closeCard(); tweenTime(water.event + 30); } });
  if (tr) {
    const t = tr.event + Math.min(45, ((tr.end ?? SIM.M1) - tr.event) / 2);
    st.push({ cap: () => w('st6'), go: () => { const b = busiestAt(t); tweenTime(t); soft(poseNear(sim.J[b]), 1400); S.jview = 'shield'; openCard({ kind: 'j', i: b }); } });
    if (drive && drive.on) st.push({ cap: () => w('stLive'), go: () => { const b = busiestAt(t); if (!(S.sel && S.sel.kind === 'j' && S.sel.i === b)) openCard({ kind: 'j', i: b }); runDrive(b); } });
  }
  // the river as measured, before the river as a question
  if (river) st.push({ cap: () => { const h = river.head(); return w('stRiver', { v: h.s.level === null ? '·' : h.s.level.toFixed(2), d: river.dShort(h.date) }); }, go: () => { if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); } tweenTime(START); openRiver(true); } });
  if (RISES) st.push({ cap: () => w('st7', { r: RISE }), go: () => { closeCard(); world.flyTo(RISE_POSE, 1400); if (prepR) setRise(RISE); } });
  const cm = LMK[CITY.anchor] ? toLocal(LMK[CITY.anchor].lng, LMK[CITY.anchor].lat) : { x: POSE.x, y: POSE.y };
  st.push({ cap: () => w(coarse ? 'stHold' : 'stHoldM'), go: () => { if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); } closeCard(); tweenTime(START); world.flyTo({ x: cm.x, y: cm.y - 900, dist: 6200, az: POSE.az, el: 0.86 }, 1300); clearTimeout(demoT); demoT = setTimeout(() => holdAt(cm.x, cm.y, 600), motion.cine ? 1200 : 80); } });
  // shadows from the sun and the building outlines, swung through one day
  if (world.shadows) st.push({ cap: () => w('stShade'), go: () => { if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); } closeCard(); clearHold(); world.flyTo({ x: cm.x + 300, y: cm.y - 200, dist: 1500, az: 0.5, el: 0.62 }, 1300); setPlaying(false); setTime(1440 + 7 * 60 - 900, true); if (!reduced) tween = { from: S.m, to: 1440 + 16.5 * 60 - 900, t0: performance.now(), ms: 8500 }; else setTime(1440 + 15 * 60 - 900, true); } });
  st.push({ cap: () => w('st8'), go: () => { if (S.rise) { S.rise = 0; world.setFlood(null); if (spots) spots.clear(); } soft(POSE, 1400); openCard({ kind: 'dc' }); } });
  if (region) st.push(regionStep());
  st.push({ cap: () => w('st9'), go: () => { closeCard(); soft(POSE, 1400); tween = null; setPlaying(true); clearTimeout(tourT); tourT = setTimeout(() => { if (S.tour && S.story === STORY.length - 1) tourOff(true); }, 9000); } });
  return st;
}
// the real day's tour: the river, the sun, a street, the air and the rain as they are, then the door to the what-if
function makeStoryToday() {
  const st = [], home = () => { closeCard(); tweenTime(START); soft(POSE, 1400); };
  st.push({ cap: () => w('stT0', { t: today.clockOf(START) }), go: home });
  st.push({ cap: () => w(coarse ? 'stTurn' : 'stTurnM'), go: () => { home(); if (motion.cine) S.orbit = { left: 2 * Math.PI, wait: performance.now() + 1100, rate: 0.9 }; } });
  if (river) st.push({ cap: () => { const h = river.head(); return w('stRiver', { v: h.s.level === null ? '·' : h.s.level.toFixed(2), d: river.dShort(h.date) }); }, go: () => { tweenTime(START); openRiver(true); } });
  const cm = LMK[CITY.anchor] ? toLocal(LMK[CITY.anchor].lng, LMK[CITY.anchor].lat) : { x: POSE.x, y: POSE.y };
  if (world.shadows) st.push({ cap: () => w('stShade'), go: () => { closeCard(); clearHold(); world.flyTo({ x: cm.x + 300, y: cm.y - 200, dist: 1500, az: 0.5, el: 0.62 }, 1300); setPlaying(false); setTime(7 * 60 - 900, true); if (!reduced) tween = { from: S.m, to: 16.5 * 60 - 900, t0: performance.now(), ms: 8500 }; else setTime(15 * 60 - 900, true); } });
  const i1 = sim.J.findIndex((j, i) => DATA.panos && DATA.panos.panos[j.id] && dive && dive.has(i)), iDive = st.length;
  if (i1 >= 0) st.push({ cap: () => w(motion.cine ? (coarse ? 'stDive' : 'stDiveM') : 'st1p'), dive: true, go: () => { S.orbit = null; tweenTime(START); if (!motion.cine) { S.jview = 'photo'; openCard({ kind: 'j', i: i1 }); return; } dropCard(); world.flyTo(poseNear(sim.J[i1], 1700), 900); clearTimeout(demoT); demoT = setTimeout(() => { if (S.story === iDive && dive.active < 0) dive.enter(i1, { from: 'tour' }); }, reduced ? 0 : 950); } });
  st.push({ cap: () => { const a = today.air(today.mNow()); return a.aqi === null ? w('stTAir0') : w(a.kind === 'measured' ? 'stTAir' : 'stTAirM', { a: a.aqi, n: a.n || 0 }); }, go: () => { soft(POSE, 1400); tweenTime(START); openCard({ kind: 'air' }); } });
  st.push({ cap: () => { const nx = today.nextRain(); return nx ? w('tdNextRain', { t: today.whenOf(nx.m), mm: nx.mm.toFixed(1), p: nx.prob ?? '·' }) : w('tdNoRain'); }, go: () => { tweenTime(START); openCard({ kind: 'rain' }); } });
  if (flow && flow.on) st.push({ cap: () => w('stFlow'), go: () => { clearHold(); tweenTime(START); soft(POSE, 1400); openCard({ kind: 'traffic' }); } });
  st.push({ cap: () => w(coarse ? 'stHold' : 'stHoldM'), go: () => { closeCard(); tweenTime(START); world.flyTo({ x: cm.x, y: cm.y - 900, dist: 6200, az: POSE.az, el: 0.86 }, 1300); clearTimeout(demoT); demoT = setTimeout(() => holdAt(cm.x, cm.y, 600), motion.cine ? 1500 : 80); } });
  const iThings = st.length;
  if (things) st.push({ cap: () => w('stThings'), go: () => { clearHold(); tweenTime(START); world.flyTo({ x: cm.x + 200, y: cm.y - 300, dist: 1300, az: 0.5, el: 0.7 }, 1300); clearTimeout(demoT); demoT = setTimeout(() => { if (S.story !== iThings) return; const t = things.at(cm.x, cm.y); if (t.kind !== 'river') openCard(t); }, motion.cine ? 1400 : 80); } });
  st.push({ cap: () => w('stTWhat2'), go: () => { clearHold(); openCard({ kind: 'whatif' }); } });
  if (region) st.push(regionStep());
  st.push({ cap: () => w('st9'), go: () => { closeCard(); soft(POSE, 1400); clearTimeout(tourT); tourT = setTimeout(() => { if (S.tour && S.story === STORY.length - 1) tourOff(true); }, 9000); } });
  return st;
}
// ---------- the region: past the far limit of the map, the same engine in other cities (src/touch/region.js) ----------
function openRegion(from) {
  if (!region || region.active) return;
  closeCard(); clearHold(); S.orbit = null; hideTitle(); setPlaying(false);
  if (!(history.state && history.state.region)) history.pushState({ region: 1 }, '');
  region.enter({ from });
}
function closeRegion() { if (region && region.active) region.leave(); }
// the tour's step: the map pulls out to its far limit, then the region opens (the Next press is the person's action)
function regionStep() {
  return { cap: () => w('stRegion'), region: true, go: () => { closeCard(); tweenTime(START); soft({ ...POSE, dist: FAR, el: 1.1 }, 1100); clearTimeout(demoT); const k = S.story; demoT = setTimeout(() => { if (S.story === k && S.tour) openRegion('tour'); }, motion.cine ? 1150 : 0); } };
}
// traffic as Mapbox measures it now on the roads between the corners (src/touch/flow.js): asked when the page is first seen
// (her word, 30 Nov: "Load with page"), again every 15 minutes while the page is open and seen (her word, 30 Nov: "Refresh by
// itself"), and by a tap. A tab nobody is looking at asks nothing; when it is seen again and its reading is due, it asks at once.
const FLOW_EVERY = 15 * 60000, FLOW_OLD = 16 * 60000;
let flowAsked = 0, flowAuto = false;

// ---------- light: older phones (8 Dec) ----------
// every layer stays, on as before; what changes is the cost of each picture: 30 frames a second instead of 60, one pixel
// drawn per screen pixel, fewer moving dots and a softer ground picture (the low tier). An older phone gets it by itself:
// the browser reports little memory or few cores, or the phone draws under about 22 frames a second once settled.
// "Light version" in the layers menu switches either way at the person's word (her ask, 8 Dec); the phone keeps the choice.
// localStorage arun.light: '1' light chosen, '0' full chosen, 'slow' found slow here, none = decide by the device
const LIGHT = { on: false, why: '', auto: false, probe: null,
  choice() { try { return localStorage.getItem('arun.light'); } catch (e) { return null; } },
  save(v) { try { localStorage.setItem('arun.light', v); } catch (e) { /* private mode: for this visit only */ } } };
function goLight(why) {
  if (LIGHT.on) return; LIGHT.on = true; LIGHT.why = why; LIGHT.auto = false;
  world.renderer.setPixelRatio(1); world.resize();
  if (why === 'slow') LIGHT.save('slow');
}
// the menu's switch: saved, then the page opens again at the same view (the dots and ground are made at the start)
function chooseLight(on) {
  LIGHT.save(on ? '1' : '0'); const u = viewLink();
  // a link that differs only after its # would not open the page again by itself
  if (u.split('#')[0] === location.href.split('#')[0]) { history.replaceState(history.state, '', u); location.reload(); } else location.replace(u);
}
function flowTick() {
  if (!flowAuto || !flow || flow.busy || document.visibilityState !== 'visible') return;
  if (!flowAsked || Date.now() - flowAsked >= FLOW_EVERY) runFlow();
}
function flowAtLoad() {
  if (!REAL || !flow || !flow.on || Q.has('shot') || Q.has('noflow')) return;
  flowAuto = true; flowTick();
  document.addEventListener('visibilitychange', flowTick);
  setInterval(flowTick, 20000);
}
async function runFlow() {
  if (!flow || !flow.on || flow.busy) return;
  flowAsked = Date.now();
  flowErr = null; const b = $('#flow-b'), o = $('#flow-o'); if (b) b.disabled = true; if (o && !flowSum) o.innerHTML = `<p class="fine">${esc(w('liveWait'))}</p>`;
  const ask = flow.ask(sim.J.map(j => ({ x: j.x, y: j.y })), { whole: !!flowSum }); chips(cityNow(S.m));      // the reading shows that an answer is on its way
  try { flowSum = await ask; }
  catch (e) { flowErr = (e && e.why) || 'fail'; flow.clear(); flowSum = null; }      // part of an answer is not shown as the city's traffic
  chips(cityNow(S.m)); fillFlow();
}
function fillFlow() {
  const o = $('#flow-o'), b = $('#flow-b'); if (!o) return;
  if (b) { b.disabled = !!(flow && flow.busy); b.textContent = w(flowSum ? 'flowAgain' : 'flowB'); }
  if (!flowSum) { o.innerHTML = flowErr ? `<p class="fine">${esc(w({ offline: 'liveOff', limit: 'liveLimit' }[flowErr] || 'liveFail'))}</p>` : (flow && flow.busy ? `<p class="fine">${esc(w('liveWait'))}</p>` : ''); return; }
  const s = flowSum.sum, gap = s.usualMin ? s.min / s.usualMin - 1 : null;
  const verdict = gap == null ? '' : Math.abs(gap) < 0.05 ? w('usual') : w(gap > 0 ? 'slower' : 'faster', { p: Math.round(Math.abs(gap) * 100) });
  const vcol = gap == null ? 'var(--muted)' : gap > 0.25 ? CONG.heavy : gap > 0.05 ? CONG.moderate : CONG.low;
  const key = ['low', 'moderate', 'heavy', 'severe', 'unknown'].filter(c => s.share[c] > 0.005).map(c => `<span><i style="background:${CONG[c]}"></i>${esc(w(KEYW[c]))} ${Math.round(s.share[c] * 100)}%</span>`).join('');
  const slow = flowSum.legs.filter(l => l.usualMin && l.km > 0.4).map(l => ({ ...l, extra: l.min - l.usualMin })).sort((p, q) => q.extra - p.extra).slice(0, 5);
  o.innerHTML = `<div class="big"><b>${Math.round(s.kmh)}</b><span>km/h</span>${verdict ? `<span class="cat" style="background:${vcol}">${esc(verdict)}</span>` : ''}</div>
    <p class="fine">${esc(w('flowMean', { km: Math.round(s.km) }))}</p><div class="ckey">${key}</div>
    <h3 class="sec">${esc(w('flowSlow'))}</h3><div class="list">${slow.map(l => `<div role="button" tabindex="0" data-a="${l.from}" data-b="${l.to}" style="cursor:pointer"><span>${sim.J[l.from].id} → ${sim.J[l.to].id} <small style="color:var(--muted)">${esc(nearName(sim.J[l.to].x, sim.J[l.to].y))}</small></span><b>${Math.round(l.kmh)} km/h · ${l.extra >= 0.5 ? w('flowPlus', { m: Math.round(l.extra) }) : w('usual')}</b></div>`).join('')}</div>
    <div class="credit mb"><a class="mb-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener" aria-label="Mapbox"></a><span><a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">© Mapbox</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> <a href="${flow.feedback(POSE.x, POSE.y)}" target="_blank" rel="noopener">Improve this map</a></span></div>
    <p class="fine">${esc(w('liveAt', { t: new Date(flowSum.at).toLocaleTimeString(lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: CITY.tz }) }))} ${esc(w('flowNote', { x: LAPSE }))}${flowErr ? ' ' + esc(w('liveFail')) : ''}</p>`;
  o.querySelectorAll('[data-a]').forEach(d => d.onclick = () => { const a = sim.J[+d.dataset.a], z = sim.J[+d.dataset.b]; world.flyTo({ x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, dist: Math.max(2200, Math.hypot(a.x - z.x, a.y - z.y) * 2.2), az: world.ctrl.az, el: 0.9 }, 1100, 'button'); });
}
// ten minutes on foot from a spot: the streets lit, the buildings and (from the population map) the people within reach
function walkFrom(x, y) {
  if (!city && makeCity) makeCity();
  if (!city) return null;
  if (!rd) rd = { dist: new Float64Array(city.nN), times: new Float32Array(city.nB) };
  const st = K.startAt(city, x, y); if (!st || st.node < 0) return null;
  K.reach(city, st, 'foot', null, 660, rd.dist); K.doorTimes(city, rd.dist, 0, rd.times);
  reachLayer.set(rd.dist, city.cost.foot, null, null); reachLayer.pin(x, y); reachLayer.U.uBudget.value = 600; reachLayer.U.uFront.value = 600; reachLayer.visible(true);
  let buildings = 0, people = 0; const seen = new Set();
  for (let b = 0; b < city.nB; b++) if (rd.times[b] <= 600) { buildings++; const c = cellAt(prepR, city.centres.x[b], city.centres.y[b]); if (c >= 0 && !seen.has(c)) { seen.add(c); if (popArr) people += popArr[c] / 10; } }
  return { buildings, people };
}
// the sensors that reported, as dots on the map with their reading; a tap opens the air card
let todaySensorEls = [];
function showSensors() {
  for (const L of todaySensorEls) { L.el.remove(); const i = labelEls.indexOf(L); if (i >= 0) labelEls.splice(i, 1); } todaySensorEls = [];
  for (const a of today.sensors().list) {
    const el = document.createElement('div'), cat = SIM.catOf(SIM.aqi(a.pm25)); el.className = 'lbl tap sensor'; el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.innerHTML = `<i style="background:${cat.col}"></i>PM2.5 ${a.pm25}`; el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard({ kind: 'air' }); } }); $('#labels').append(el);
    const L = { el, p: toLocal(a.lon, a.lat), id: 'sensor', h: 40, w: 0 }; labelEls.splice(2, 0, L); todaySensorEls.push(L);
  }
}
// newer hours and sensors from the live route; without it the page stays on the copy saved when it was built
async function loadToday() {
  try { if (today.merge(await fetchToday())) { lastAlertKey = ''; setTime(S.m, 'force'); tbar.redraw(); if (S.tour) renderStory(); } } catch (e) { /* the saved copy stands */ }
  showSensors();
}
function renderStory(animate) {
  const t = $('#coach-t'), b = $('#coach-next'), last = S.story >= STORY.length - 1;
  t.textContent = STORY.length ? STORY[S.story].cap() : '';
  b.textContent = w(last ? 'done' : 'next'); b.classList.toggle('last', last);
  $('#coach-n').textContent = STORY.length ? `${S.story + 1}/${STORY.length}` : '';
  if (animate) { t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); }
  renderSteps();
}
// on a wide screen the tour is also a list at the side: every step in view, any of them one click away
function renderSteps() {
  const ol = $('#steps'); ol.hidden = !S.tour; if (!STORY.length) return;
  if (ol.children.length !== STORY.length) {
    ol.innerHTML = '';
    STORY.forEach((st, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.innerHTML = `<i>${i + 1}</i><span></span>`; b.onclick = () => storyGo(i); li.append(b); ol.append(li); });
  }
  [...ol.children].forEach((li, i) => { const b = li.firstChild; b.lastChild.textContent = STORY[i].cap(); if (i === S.story && (S.tour || S.stepped)) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}
let tourT = 0, demoT = 0, coachB = '';
function storyGo(i) {
  hideTitle(); endOpening(); clearTimeout(tourT); clearTimeout(demoT);
  if (!STORY.length) return;
  if (S.hold && S.hold.auto) clearHold();
  const k = S.story = Math.max(0, Math.min(STORY.length - 1, i)); S.stepped = true;
  if (region && region.active && !STORY[k].region) closeRegion();
  const run = () => { if (S.story === k) STORY[k].go(); };
  if (dive && dive.active >= 0) {
    // leaving the street steps back in the browser's history; the next step waits for that to land
    const waits = !!(history.state && history.state.dive); let done = false;
    const once = () => { if (done) return; done = true; removeEventListener('popstate', once); run(); };
    dive.exit();
    if (waits) { addEventListener('popstate', once); setTimeout(once, 400); } else run();
  } else run();
  renderStory(true);
  $('#coach-next').classList.remove('glow');
  $('#live').textContent = STORY[S.story].cap();
}
function storyNext() {
  if (S.story >= STORY.length - 1) { tourOff(true); return; }
  storyGo(S.story + 1);
}
// the tour can be left at any step; this visit remembers it was seen
function tourOff(remember) { document.documentElement.classList.remove('touring'); if (region && region.active && S.tour && STORY[S.story] && STORY[S.story].region && remember !== 'stay') closeRegion(); S.tour = false; clearTimeout(tourT); clearTimeout(demoT); $('#coach').hidden = true; if (remember) store.set('arun.tour', 'seen'); renderSteps(); }
function tourOn() { document.documentElement.classList.add('touring'); S.tour = true; $('#coach').hidden = false; storyGo(0); }

// ---------- the opening: day breaks over the city, and the buildings come up with the sun ----------
// it starts low over the rooftops before first light, looking east-north-east into the sunrise across the river,
// and rises and turns to the whole city as the sun comes up
const DAWN = -575, HIGH = CITY.camera.high;
let openT = 0, rise = null;
function startOpening() { S.opening = true; document.documentElement.classList.add('opening'); world.flyTo(HIGH, 0); world.setRise(0.02); setTime(Math.min(DAWN, START), 'force'); }
function playOpening() {
  const now = performance.now();
  world.flyTo(POSE, 7600); tween = { from: Math.min(DAWN, START), to: START, t0: now, ms: 7200 }; rise = { t0: now + 200, ms: 4200 };
  setTimeout(() => { if (S.opening) $('#title').classList.remove('gone'); }, 2600);
  openT = setTimeout(endOpening, 7800);
}
function endOpening(hurry) {
  if (!S.opening) return;
  S.opening = false; clearTimeout(openT); document.documentElement.classList.remove('opening');
  if (hurry) { world.flyTo(POSE, 800); tween = { from: S.m, to: START, t0: performance.now(), ms: 800 }; if (rise) rise = { t0: performance.now() - 3400, ms: 4200 }; }
  clearTimeout(titleT); titleT = setTimeout(hideTitle, hurry ? 900 : 1600);
  if (S.tour) setTimeout(() => $('#coach-next').classList.add('glow'), 1500);
}

// ---------- press and hold: light runs through the streets as far as a tuk-tuk gets ----------
const HOLD_MAX = 900, HOLD_RATE = 200;      // seconds of travel in all; seconds of travel per second of holding
function holdAt(x, y, auto) {
  if (!S.ready) return false;
  if (!city && makeCity) makeCity();
  if (!city || !reachLayer) return false;
  const st = K.startAt(city, x, y); if (!st || st.node < 0) return false;
  closeCard(); clearHold(); if (drive) drive.clear(); if (area) area.clear();
  if (!rd) rd = { dist: new Float64Array(city.nN), times: new Float32Array(city.nB) };
  K.reach(city, st, 'tuk', null, HOLD_MAX + 60, rd.dist); K.doorTimes(city, rd.dist, 0, rd.times);
  reachLayer.set(rd.dist, city.cost.tuk, null, null); reachLayer.pin(x, y); reachLayer.U.uBudget.value = HOLD_MAX; reachLayer.U.uFront.value = 0; reachLayer.visible(true); reachAnim = null;
  S.hold = { x, y, live: true, auto: auto || 0, sec: 0, min: 0, n: 0 };
  $('#holdtag').hidden = false; buzz(12);
  return true;
}
function holdStart(cx, cy) { if (S.opening) return false; const g = world.pickGround(cx, cy); if (!g) return false; hideTitle(); S.orbit = null; return holdAt(g.x, g.y, 0); }
function holdEnd(cancelled) {
  const h = S.hold; if (!h || !h.live) return;
  h.live = false; $('#holdtag').hidden = true;
  if (cancelled || h.sec < 45) { clearHold(); return; }
  openCard({ kind: 'place', x: h.x, y: h.y, held: true, sec: h.sec, n: h.n });
}
function clearHold() { if (!S.hold) return; S.hold = null; $('#holdtag').hidden = true; if (reachLayer) reachLayer.visible(false); }
function stepHold(dt) {
  const h = S.hold; if (!h || !h.live) return;
  h.sec = Math.min(h.auto || HOLD_MAX, h.sec + dt * HOLD_RATE * (reduced ? 6 : 1)); reachLayer.U.uFront.value = h.sec;
  const min = Math.floor(h.sec / 60); if (min !== h.min) { h.min = min; buzz(7); }
  h.n = K.countWithin(rd.times, h.sec);
  const tag = $('#holdtag'), q = world.project(h.x, h.y, 300), A = openArea();
  tag.textContent = w('holdTag', { t: dur(Math.max(1, Math.round(h.sec / 60))), n: num(h.n) });
  const tw = tag.offsetWidth || 150;
  tag.style.translate = `${Math.round(Math.max(A.l + 8, Math.min(innerWidth - A.r - tw - 72, q.x - tw / 2)))}px ${Math.round(Math.max(64, Math.min(innerHeight - A.b - 44, q.y - 46)))}px`;
  if (h.auto && h.sec >= h.auto) { h.live = false; setTimeout(() => { if (S.hold === h) $('#holdtag').hidden = true; }, 3200); }
}
// keep pushing in on a camera and you land in its street photo (the dive, when it is part of the build)
function zoomLimit(cx, cy) {
  if (!dive || !S.ready || S.opening || dive.active >= 0) return;
  const g = world.pickGround(cx, cy); if (!g) return;
  let best = -1, bd = 450; sim.J.forEach((j, i) => { const d = Math.hypot(j.x - g.x, j.y - g.y); if (d < bd && dive.has(i)) { bd = d; best = i; } });
  if (best >= 0) { dropCard(); dive.enter(best, { from: 'zoom' }); }
}

// ---------- dials on warned corners: each drains from its warning to the moment the rain, then the water, arrives ----------
const etaEls = [], etaBoxes = [], ETA_COL = { rain: '#ffb347', water: '#5fb4ff' };
function makeEtas() {
  for (let i = 0; i < FX.junctions.length; i++) {
    const d = document.createElement('div'), n = document.createElement('div'); d.className = 'eta'; n.className = 'etan'; d.style.display = n.style.display = 'none';
    $('#labels').append(d, n); etaEls.push({ d, n, on: false, txt: '', p: -1, kind: '', x: 0, y: 0 });
  }
}
function etaOf(i, m) {
  const f = FX.junctions[i]; if (!(f.tWarn >= 0)) return null;
  if (f.tHeavy > f.tWarn && m >= f.tWarn && m < f.tHeavy) return { kind: 'rain', left: f.tHeavy - m, p: (f.tHeavy - m) / (f.tHeavy - f.tWarn) };
  if (f.tWater > f.tWarn && m >= f.tWarn && m < f.tWater && (f.tHeavy < 0 || m >= f.tHeavy)) return { kind: 'water', left: f.tWater - m, p: (f.tWater - m) / (f.tWater - f.tWarn) };
  return null;
}
let lastEtaM = 0;
function placeEtas() {
  if (REAL) return;
  if (!etaEls.length) return;
  const A = openArea(), top = (MODE === 'tall' ? 100 : 52) + A.t, fwd = S.m > lastEtaM && S.m - lastEtaM < 12; lastEtaM = S.m;
  const act = []; let hit = false;
  etaEls.forEach((E, i) => {
    const e = S.layers.cams && !S.opening ? etaOf(i, S.m) : null, j = sim.J[i];
    let vis = false;
    if (e) { const q = world.project(j.x, j.y, 120); vis = q.on && q.y > top && q.y < innerHeight - A.b - 4 && q.x > A.l + 4 && q.x < innerWidth - A.r - 4; if (vis) { E.x = q.x; E.y = q.y; } }
    if (vis) {
      if (!E.on || E.d.classList.contains('hit')) { E.d.classList.remove('hit'); E.d.style.display = ''; E.on = true; }
      if (E.kind !== e.kind) { E.kind = e.kind; E.d.style.setProperty('--c', ETA_COL[e.kind]); E.n.style.setProperty('--c', ETA_COL[e.kind]); }
      const p = Math.round(e.p * 200) / 200; if (p !== E.p) { E.p = p; E.d.style.setProperty('--p', p); }
      E.d.style.translate = `${E.x.toFixed(1)}px ${E.y.toFixed(1)}px`;
      act.push({ E, left: e.left });
    } else if (E.on) {
      E.on = false; E.n.style.display = 'none';
      if (!e && fwd && !reduced) { hit = true; E.d.classList.add('hit'); setTimeout(() => { if (!E.on) { E.d.style.display = 'none'; E.d.classList.remove('hit'); } }, 700); }
      else E.d.style.display = 'none';
    }
  });
  if (hit) buzz(14);
  // the minutes left, on as many dials as fit without touching, soonest first
  act.sort((a, b) => a.left - b.left); const put = []; etaBoxes.length = 0;
  for (const { E, left } of act) {
    const bx = E.x + 12, by = E.y - 44, free = put.length < 12 && !put.some(q => Math.abs(q.x - bx) < 60 && Math.abs(q.y - by) < 22);
    etaBoxes.push({ x: E.x, y: E.y + 10, w: 50 });
    if (free) { put.push({ x: bx, y: by }); etaBoxes.push({ x: E.x + 38, y: E.y - 24, w: 56 }); const txt = w('minN', { n: Math.max(1, Math.ceil(left)) }); if (txt !== E.txt) { E.txt = txt; E.n.textContent = txt; } E.n.style.display = ''; E.n.style.translate = `${E.x.toFixed(1)}px ${E.y.toFixed(1)}px`; }
    else E.n.style.display = 'none';
  }
}
let titleT = 0;
function hideTitle() { clearTimeout(titleT); $('#title').classList.add('gone'); }
function pulseTime() { const tb = $('#timebar'); tb.classList.remove('pulse'); void tb.offsetWidth; tb.classList.add('pulse'); }

// ---------- menus, labels, language ----------
let menuFor = null;
function menu(anchor, items, multi) {
  if (menuFor === anchor) { closeMenu(); return; }          // a second press on the button closes it
  closeMenu(); menuFor = anchor; anchor.setAttribute('aria-expanded', 'true');
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
  for (const it of items) {
    if (it.href) {      // a way to another page: a link, so it can also be opened in a new tab
      const a = document.createElement('a'); a.href = it.href; a.textContent = it.label; a.setAttribute('role', 'menuitem');
      if (it.out) { a.target = '_blank'; a.rel = 'noopener'; }
      a.addEventListener('click', () => { if (it.go) it.go(); closeMenu(); }); m.append(a); continue;
    }
    if (it.head) { const h = document.createElement('div'); h.className = 'mh-l'; h.textContent = it.head; m.append(h); continue; }
    if (it.radio) { const b = document.createElement('button'); b.textContent = it.label; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(it.on)); b.onclick = () => { closeMenu(); it.fn(); }; m.append(b); continue; }
    const [label, on, fn, act] = it;
    const b = document.createElement('button'); b.textContent = label;
    if (act) { b.className = 'act'; b.setAttribute('role', 'menuitem'); b.onclick = () => { closeMenu(); fn(); }; m.append(b); continue; }
    b.setAttribute('role', multi ? 'menuitemcheckbox' : 'menuitemradio'); b.setAttribute('aria-checked', String(on));
    b.onclick = () => { fn(); if (multi) b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')); else closeMenu(); };
    m.append(b);
  }
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
  m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 6)) + 'px';
  setTimeout(() => addEventListener('pointerdown', outside, true), 0);
}
function outside(e) {
  if (e.target.closest('.menu')) return;
  const onAnchor = !!(menuFor && menuFor.contains(e.target));
  closeMenu(onAnchor);
  if (!onAnchor && e.target.id === 'world') e.stopPropagation();   // closing a menu is not a touch on the map
}
function closeMenu(hold) {
  document.querySelectorAll('.menu').forEach(m => m.remove()); removeEventListener('pointerdown', outside, true);
  if (menuFor) menuFor.setAttribute('aria-expanded', 'false');
  if (hold) { const a = menuFor; setTimeout(() => { if (menuFor === a) menuFor = null; }, 400); } else menuFor = null;
}
const labelEls = [];
function makeLabels() {
  const d = document.createElement('div'); d.className = 'lbl dc'; $('#labels').append(d); labelEls.push({ el: d, p: DC, id: 'dc', h: DC.h, w: 0 });
  if (river) {
    const g = document.createElement('div'); g.className = 'lbl tap gauge'; g.setAttribute('role', 'button'); g.tabIndex = 0; $('#labels').append(g);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRiver(true); } });
    labelEls.push({ el: g, p: toLocal(GAUGE_LL.lon, GAUGE_LL.lat), id: 'gauge', h: 16, w: 0 });
  }
  for (const id of [...LABELS, ...Object.keys(LMK).filter(k => !LABELS.includes(k))]) {
    const l = LMK[id]; if (!l) continue; const d = document.createElement('div'); d.className = 'lbl tap'; d.setAttribute('role', 'button'); d.tabIndex = 0; $('#labels').append(d);
    d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLandmark(id); } });
    labelEls.push({ el: d, p: toLocal(l.lng, l.lat), id, w: 0, minor: !LABELS.includes(id) });
  }
  labelText();
}
function openRiver(fly) {
  hideTitle(); openCard({ kind: 'river' });
  if (fly && motion.cine) { const p = toLocal(GAUGE_LL.lon, GAUGE_LL.lat); world.flyTo({ x: p.x, y: p.y, dist: Math.min(world.ctrl.dist, 5200), az: world.ctrl.az, el: Math.max(world.ctrl.el, 0.7) }, 1100); }
}
// newer bulletins, when the live copy can be reached; without it the card stays on the copy saved in the page
let riverAsked = false;
async function loadRiver() {
  if (riverAsked || !river) return; riverAsked = true;
  // a newer bulletin: the map label, the Water reading and the open card's rows are written again from it (2 Dec: they stayed on the saved copy until time moved)
  try { if (river.merge(await fetchRiver())) { labelText(); if (S.ready) setTime(S.m, 'force'); } } catch (e) { if (e && e.why === 'offline') riverAsked = false; }
}
// sun and shade at a touched spot: the index over the building outlines is made the first time it is asked for
function shadeOf() { if (!shade && BLD) { try { shade = createShade(BLD, { w, esc, dur, dateText: d => (river ? river.dShort(d) : d) }); } catch (e) { BLD = null; } } return shade; }
// what stands behind a tag: the river card answers for its own; the rest are answered here
// the source's id on the Evidence page (site/data/sources.mjs), for "About this source"
const srcOf = id => (id.startsWith('rv-') ? 'dhrw' : id === 'td-sensors' || id === 'live-air' ? 'openaq' : id === 'td-air' ? (today && today.air(S.m).kind === 'measured' ? 'openaq' : 'openmeteo') : id === 'td-wx' || id === 'live-wx' ? 'openmeteo'
  : id === 'flow' ? 'mapbox' : id === 'sat' ? 'gsw' : id === 'whatif' ? 'glo30' : id === 'calc-reach' ? 'osm' : id === 'shade' ? 'overture' : null);
function evidenceFor(id) { const ev = evidenceOf(id); if (ev && !ev.src) ev.src = srcOf(id); return ev; }
function evidenceOf(id) {
  if (id === 'rg-sim') return region ? region.evidence() : null;
  if (id.startsWith('wi-')) return whatIf ? whatIf.evidence(id) : null;
  if (id === 'wt-kerb') return { kind: 'none', rows: [[w('evHow'), w('wtKerbNote')]] };
  if (id.startsWith('rv-')) return river ? river.evidence(id) : null;
  if (id === 'shade') return shade ? shade.evidence() : null;
  if (id.startsWith('td-')) return today ? today.evidence(id) : null;
  if (id === 'th-sun') return things ? things.evidence(id) : null;
  if (id === 'flow') return { kind: 'measured', rows: [[w('evHow'), w('flowHow')], [w('evWho'), 'Mapbox'], [w('evWhen'), flowSum ? new Date(flowSum.at).toISOString() : '']], link: { href: 'https://www.mapbox.com/about/maps/' }, record: flowSum ? { type: 'derived from live vehicle and phone traces by the provider', variable: 'speed and congestion level by stretch of road', requests: flow.routes.length, km: Math.round(flowSum.sum.km * 10) / 10, stored: false, time_lapse_on_map: LAPSE } : null };
  if (id === 'whatif-dc') return { kind: 'whatif', rows: [[w('evHow'), w('whatIfT')]] };
  if (id === 'sim') return { kind: 'sim', rows: [[w('evHow'), w('simHow', { ms: Math.round(simMs) })], [w('evWhere'), w('simNote')]] };
  if (id === 'sat') return { kind: 'satellite', rows: [[w('evHow'), w('satHow')]], link: { href: 'https://global-surface-water.appspot.com/' } };
  if (id === 'whatif') return { kind: 'whatif', rows: [[w('evHow'), w('whatIfHow')]] };
  if (id === 'calc-reach') return { kind: 'calc', rows: [[w('evHow'), w('calcReach')]], link: { href: 'https://www.openstreetmap.org/copyright' } };
  if (id === 'live-air') return { kind: 'measured', rows: [[w('evHow'), w('airHow')]], link: { href: 'https://openaq.org/' } };
  if (id === 'live-wx') return { kind: 'calc', rows: [[w('evHow'), w('wxHow')]], link: { href: 'https://open-meteo.com/' } };
  return null;
}
// a link to this view: the minute, the camera, the open card, the day on the river card, and which river record the page has
function viewState() {
  const c = world.ctrl;
  return { what: WHAT, at: REAL && today ? new Date(today.epoch + Math.round(S.m) * 60000 + utcOffsetMs).toISOString().slice(0, 16) : null, m: S.m, cam: { x: c.target.x, y: -c.target.z, dist: c.dist, az: c.az, el: c.el }, sel: region && region.active ? { kind: 'region', n: region.n } : S.sel, rise: S.sel && S.sel.kind === 'water' && S.rise > 0 ? S.rise : null, day: river && S.sel && WATER.has(S.sel.kind) ? river.day : null, hz: S.sel && S.sel.kind === 'whatif' && whatIf ? whatIf.state : null, loop: S.loop, lang, hash: river ? river.hash : null, recordDate: river ? river.recordDate : null };
}
const viewLink = o => location.href.split('#')[0].split('?')[0] + encodeView(viewState(), o);
// leaving for another ARUN page: the address bar and this visit remember the view, so Back (and that page's
// "Back to the city") reopen the same minute, camera and card. The stored value has no clock time in it: the other
// pages accept only letters, digits and = & . , % - there.
function leaveFor() {
  const v = viewState();
  try { history.replaceState(history.state, '', encodeView(v)); } catch (e) { /* a sandboxed frame */ }
  // the other pages' "Back to the city" leads to Phnom Penh, so only Phnom Penh's page leaves a view for it
  if (CITY.id === 'phnom-penh') store.set('arun.return', encodeView({ ...v, at: null, lang: null }));      // the other page adds the language it is in
  else { try { sessionStorage.removeItem('arun.return'); } catch (e) { /* private mode */ } }
}
// what the page showed when the link was made: each value with its label, the river record's hash, the page's build
function viewRecord(url) {
  const v = viewState(), r = { schema: 'arun.view.v1', made_at: new Date().toISOString(), link: url, page_built: DATA.built, world: REAL ? 'today' : 'simulated storm', shows: REAL ? v.at + ` (UTC${utcOffsetMs >= 0 ? '+' : '−'}${Math.abs(utcOffsetMs) / 3600e3})` : (dayNames()[SIM.label(S.m).day] || '') + ' ' + SIM.label(S.m).hhmm + ' (simulated)' };
  if (river) { const d = REAL ? dayInPhnomPenh(+scenarioDate(S.m)) : river.head().date, L = river.levelOn(d); r.river = { gauge: CITY.gauge ? CITY.gauge.name.en : null, day: d, level_m: L && L.level !== null ? L.level : null, label: L && L.level !== null ? (L.kind === 'fc' ? 'Forecast' : 'Measured') : 'No recent data', by: 'DHRW', record_date: river.recordDate, record_sha256: river.hash }; }
  if (REAL && today) {
    const a = today.air(S.m), rn = today.rain(S.m), lab = k => ({ measured: 'Measured', calc: 'Calculated', forecast: 'Forecast', none: 'No recent data' }[k] || k || 'No recent data');
    r.air = { aqi: a.aqi, pm25: a.pm25 ?? null, label: lab(a.kind) }; r.rain = { mm_per_hour: rn.mm, label: rn.mm === null ? 'No recent data' : lab(rn.kind || (S.m > today.mNow() ? 'forecast' : 'calc')) };
    if (flowSum) r.traffic = { km_per_hour: Math.round(flowSum.sum.kmh * 10) / 10, km_of_road: Math.round(flowSum.sum.km), at: new Date(flowSum.at).toISOString(), label: 'Measured', by: 'Mapbox' };
  } else r.note = 'Air, rain, street water and traffic on this view are simulated.';
  if (v.rise) r.what_if = { river_rise_m: v.rise, label: 'What if' };
  if (region && region.active) r.region = region.state().receipt;
  if (S.sel && S.sel.kind === 'whatif' && whatIf) r.what_if_run = whatIf.record();
  if (S.loop) r.loop = { from: SIM.label(S.loop.a).hhmm, to: SIM.label(S.loop.b).hhmm };
  return r;
}
async function shareView() {
  const url = viewLink();
  try { history.replaceState(history.state, '', encodeView(viewState())); } catch (e) { /* a sandboxed frame */ }
  // the link goes on the card first; copying and the phone's own share sheet follow and may be refused
  const el = $('#card-body'); el.querySelectorAll('.share-o').forEach(x => x.remove());
  const nowUrl = viewLink({ now: true });
  el.insertAdjacentHTML('afterbegin', `<div class="share-o" role="status"><b>${esc(w('share'))}</b><input readonly value="${esc(url)}" aria-label="${esc(w('share'))}"><span>${esc(w('shareHow', { d: river ? river.dLong(river.recordDate) : '' }))}</span>
    <a class="share-now" href="${esc(nowUrl)}">${esc(w('shareNow'))} ›</a><details class="ev-more share-rec"><summary>${esc(w('shareRec'))}</summary><pre>${esc(JSON.stringify(viewRecord(url), null, 1))}</pre></details></div>`);
  const box = el.querySelector('.share-o'), inp = box.querySelector('input'); inp.addEventListener('focus', () => inp.select());
  $('#card').scrollTop = 0;
  try { await navigator.clipboard.writeText(url); if (box.isConnected) box.querySelector('b').textContent = w('shareDone'); } catch (e) { /* no clipboard here: the link is on the card to copy by hand */ }
  if (navigator.share && coarse) navigator.share({ title: document.title, url }).catch(() => {});
}
// a stretch of the bar that plays again and again
function setLoop(v) {
  S.loop = v && v.b > v.a ? { a: Math.max(SIM.M0, v.a), b: Math.min(SIM.M1, v.b) } : null;
  if (tbar) tbar.loop(S.loop);
  const b = $('#loop-b'); b.hidden = !S.loop; b.setAttribute('aria-label', w('loopOffA'));
}
// the made-up events on the What if card: each with its warning, its arrival and the time between, from the page's own
// simulated storm (the real day runs the same simulation at start-up and shows none of it on the map)
function hypList() {
  const A = REAL ? (hypA || (hypA = SIM.alerts(sim))) : ALERTS, L = [];
  const add = (kind, title, pad0, pad1) => {
    const a = A.find(x => x.kind === kind); if (!a || a.event == null) return;
    const t0 = Math.max(SIM.M0, (a.issue ?? a.event) - pad0), t1 = Math.min(SIM.M1, Math.max(a.event + pad1, Math.min(a.end ?? a.event, a.event + 90)));
    const sub = a.issue != null && a.event > a.issue ? (a.lead != null ? w('wiWarnedMed', { t: dur(a.lead), n: a.n }) : w('wiWarned', { t: dur(a.event - a.issue) })) : w('wiSeen', { n: a.n });
    L.push({ id: kind, go: 'storm', title: w(title), sub, col: HAZ_COL[kind], issue: a.issue ?? null, event: a.event, end: Math.min(a.end ?? t1, t1), t0, t1 });
  };
  add('rain', 'wiStorm', 20, 40); add('water', 'wiFlood', 15, 45); add('air', 'wiAir', 30, 60); add('traffic', 'wiJam', 30, 60);
  if (RISES && prepR) L.push({ id: 'river', go: 'rise', title: w('wiRiver'), sub: w('wiRiverSub'), col: '#3aa0ff' });
  if (region) L.push({ id: 'node', go: 'region', title: w('wiNode'), sub: w('wiNodeSub'), col: '#f5c451' });
  return L;
}
function pickHyp(h) {
  if (h.go === 'rise') { openCard({ kind: 'water', part: 'water' }); requestAnimationFrame(() => { const r = $('#rise'); if (r) r.focus({ preventScroll: true }); }); return; }
  if (h.go === 'region') return openRegion('card');
  if (!REAL) { closeCard(); playLoop({ a: h.t0, b: h.t1 }); return; }      // already in the storm: that stretch, here
  switchWorld('storm', { m: h.t0, loop: { a: h.t0, b: h.t1 } });
}
function playLoop(lp) {
  setLoop(lp); if (!S.loop) return;
  tween = null; setTime(S.loop.a, 'force'); setPlaying(true);
  toast(w('loopOn', { a: SIM.label(S.loop.a).hhmm, b: SIM.label(S.loop.b).hhmm }), 7000);
}
// the other world on the same map: the camera stays where it is; coming back, the What if card is open again
function switchWorld(to, o = {}) {
  const storm = to === 'storm', u = new URL(location.href);
  u.searchParams.set('what', storm ? 'storm' : 'today'); u.searchParams.set('noopen', '1'); u.searchParams.set('lang', lang); u.searchParams.delete('m'); u.searchParams.delete('open');
  const c = world ? world.ctrl : null;
  u.hash = c ? encodeView({ what: storm ? 'storm' : 'today', m: o.m ?? (storm ? -440 : 0), cam: { x: c.target.x, y: -c.target.z, dist: c.dist, az: c.az, el: c.el }, sel: storm ? null : { kind: 'whatif' }, loop: o.loop || null, lang }) : '';
  location.href = u.toString();
}
let toastT = 0;
function toast(text, ms = 9000) { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); }
function openLandmark(id) {
  const l = LMK[id]; if (!l) return; hideTitle(); openCard({ kind: 'lmk', id });
  if (motion.cine) { const p = toLocal(l.lng, l.lat); world.flyTo({ x: p.x, y: p.y, dist: Math.min(world.ctrl.dist, 3200), az: world.ctrl.az, el: Math.max(world.ctrl.el, 0.75) }, 1100); }
}
// a tap on a place name: its box, grown to a 40 px target
function labelAt(cx, cy) {
  for (const L of labelEls) {
    if (!L.el.classList.contains('tap') || L.el.style.display === 'none') continue;
    const r = L.el.getBoundingClientRect(), pad = Math.max(0, (40 - r.height) / 2);
    if (cx >= r.left - 6 && cx <= r.right + 6 && cy >= r.top - pad && cy <= r.bottom + pad) return L.id;
  }
  return null;
}
function labelText() { for (const L of labelEls) { if (L.id === 'sensor') continue; if (L.id === 'dc') { L.el.textContent = w('dc4'); L.w = 0; continue; } if (L.id === 'gauge') { const h = river.head(); L.el.textContent = w('rvGauge', { v: h.s.level === null ? '·' : h.s.level.toFixed(2) }) + (h.fresh.state === 'old' ? ' · ' + river.dShort(h.date) : ''); L.el.dataset.kind = h.kind; L.w = 0; continue; } const l = LMK[L.id]; L.el.textContent = (l[lang] || l.en).split(' · ')[0]; L.w = 0; } }
function placeLabels() {
  const A = openArea(), taken = etaBoxes.slice(), bottom = innerHeight - A.b - 6, top = (MODE === 'tall' ? 104 : MODE === 'side' ? 84 : 58) + A.t;
  const rr = $('#rail').getBoundingClientRect();
  for (const L of labelEls) {
    const q = world.project(L.p.x, L.p.y, L.h || 30), wd = L.w || (L.w = L.el.offsetWidth || 80);
    if (L.id === 'dc') q.y += 34;
    let show = q.on && q.y > top && q.y < bottom && q.x > A.l + 12 && q.x < innerWidth - A.r - 12 && !(L.minor && world.ctrl.dist > 7000) && (S.layers.names || L.id === 'dc' || L.id === 'gauge' || L.id === 'sensor');
    // a name stays whole: clear of the round buttons and of both edges
    if (show) { const edge = q.y > rr.top - 16 && q.y < rr.bottom + 16 ? rr.left - 8 : innerWidth - A.r - 10; if (q.x + wd / 2 > edge) q.x = edge - wd / 2; if (q.x - wd / 2 < A.l + 8) q.x = A.l + 8 + wd / 2; }
    if (show) for (const t of taken) if (Math.abs(t.x - q.x) < (t.w + wd) / 2 + 4 && Math.abs(t.y - q.y) < 22) { show = false; break; }
    L.el.style.display = show ? '' : 'none';
    if (show) { L.el.style.transform = `translate(${(q.x - wd / 2).toFixed(0)}px, ${(q.y - 10).toFixed(0)}px)`; taken.push({ x: q.x, y: q.y, w: wd }); }
  }
}
function applyLang(l) {
  lang = WORDS[l] ? l : 'en'; document.documentElement.lang = lang;
  $('#lang').textContent = { en: 'EN', km: 'ខ្មែរ', th: 'ไทย' }[lang];
  document.querySelectorAll('[data-w]').forEach(el => { el.textContent = w(el.dataset.w); });
  $('#world').setAttribute('aria-label', w('simNote'));
  $('#layers').setAttribute('aria-label', w('layers')); $('#card-share').setAttribute('aria-label', w('share'));
  $('#now-b').querySelector('b').textContent = w('tdNowB'); $('#now-b').setAttribute('aria-label', w('tdNowA'));
  if (!REAL) document.querySelector('.brand [data-w="place"]').textContent = w('placeStorm'); $('#loop-b').setAttribute('aria-label', w('loopOffA')); $('#compass').setAttribute('aria-label', w('north')); $('#orbit').setAttribute('aria-label', w('orbit'));
  for (const [id, k] of [['#layers', 'layers'], ['#compass', 'north'], ['#home', 'home'], ['#orbit', 'orbit']]) $(id).dataset.tip = w(k);
  $('#tb-x').setAttribute('aria-label', w('tbClose')); $('#sheet-grip').setAttribute('aria-label', w('sheetA')); $('#modes').setAttribute('aria-label', w('modesA')); tbLabel();
  $('#modes [data-mode="sim"]').classList.toggle('sim-on', !REAL);
  $('#home').setAttribute('aria-label', w('home')); $('#coach-x').setAttribute('aria-label', w('skipTour')); $('#grip').setAttribute('aria-label', w('panelW')); $('#steps').setAttribute('aria-label', w('tour'));
  for (const E of etaEls) E.txt = '';
  if (STORY.length) renderStory(); labelText(); lastAlertKey = '';
  if (dive) dive.setLang();   // dive:
  if (region) region.setLang(); $('#brand').setAttribute('aria-label', w('navA'));
  if (S.ready) { tbar.redraw(); if (S.sel) { killViews(); buildCard(); } setTime(S.m); }
}

// ---------- boot ----------
async function gunzip(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
function onTap(cx, cy) {
  if (!S.ready || S.opening) return;
  const r = $('#world').getBoundingClientRect();
  const lb = labelAt(cx, cy); if (lb) return lb === 'gauge' ? openRiver(true) : lb === 'sensor' ? openCard({ kind: 'air' }) : openLandmark(lb);
  const hit = junc.pick(world.project, cx - r.left, cy - r.top, 34);
  if (hit === 'dc') return openCard({ kind: 'dc' });
  if (hit >= 0) return openCard({ kind: 'j', i: hit });
  const stp = buses ? buses.pick(world.project, cx - r.left, cy - r.top) : -1;
  if (stp >= 0) return openCard({ kind: 'stop', i: stp });
  // on the real day each kind of thing has its own card (src/touch/things.js); in the simulated storm a tap on the ground is as before
  if (things) {
    const th = things.pick(cx, cy, { busesNear: !!(buses && buses.near), signalsOn: S.layers.signals });
    if (th.kind === 'sky') pulseTime();
    return th.kind === 'river' && river ? openRiver() : openCard(th.kind === 'river' ? { kind: 'place', x: 0, y: 0 } : th);
  }
  const g = world.pickGround(cx, cy); if (!g) { pulseTime(); return; }
  if (river && prepR) { const c = cellAt(prepR, g.x, g.y); if (c >= 0 && prepR.t.water[c] === 1) return openRiver(); }
  openCard({ kind: 'place', x: g.x, y: g.y });
}
function setPlaying(p, asked) {
  S.playing = !!p && (!reduced || !!asked);
  $('#play-i').setAttribute('d', S.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z');
  if (S.playing && S.ready) openTb();
  tbLabel();
}
async function boot() {
  const t0 = performance.now(), T = {};
  for (const l of DATA.landmarks) LMK[l.id] = l;
  FX = DATA.fixture;
  if (REAL) {
    today = createToday(DATA.today, { w, esc, locale: () => (lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB') });
    setEpoch(today.epoch);
    // the bar opens at now; a link made on this same day opens at its own minute
    const atM = LINK && LINK.at ? (Date.parse(LINK.at + ':00Z') - utcOffsetMs - today.epoch) / 60000 : null;
    START = atM !== null && atM >= SIM.M0 && atM <= SIM.M1 ? Math.round(atM) : Math.max(SIM.M0, Math.min(SIM.M1, Math.round(today.mNow() / 5) * 5)); S.m = START;
    if (LINK && LINK.at && (atM === null || atM < SIM.M0 || atM > SIM.M1)) setTimeout(() => toast(w('linkPast', { t: LINK.at.replace('T', ' ') })), 1500);
  }
  if (DATA.river && DATA.river.bulletins) river = createRiver(DATA.river, { w, esc, locale: () => (lang === 'km' ? 'km-KH' : lang === 'th' ? 'th-TH' : 'en-GB') });
  tbar = createTimebar($('#timebar'), { onTime: (m, u) => { tween = null; setPlaying(false); if (S.loop && (m < S.loop.a - 5 || m > S.loop.b + 5)) setLoop(null); setTime(m, u); hideTitle(); }, alerts: () => (REAL ? [] : ALERTS), dayNames, marks: REAL ? () => ({ now: today.mNow(), rain: today.rainHours() }) : null });
  // the language: a link's own, then ?lang=, then the one the person picked on any ARUN page, then the browser's
  const picked = (() => { try { return localStorage.getItem('arun.lang'); } catch (e) { return null; } })();
  applyLang((LINK && LINK.lang) || Q.get('lang') || (WORDS[picked] ? picked : null) || (navigator.language || 'en').slice(0, 2).replace(/^(?!km|th).*/, 'en'));
  S.tour = Q.get('tour') === '1' && !(LINK || Q.has('nocoach') || Q.has('shot') || Q.has('m') || Q.has('open') || store.get('arun.tour') === 'seen');
  document.documentElement.classList.toggle('touring', S.tour);
  // day breaks over the city the first time; later in the same visit, and for tests and pictures, straight in
  const nightNow = REAL && nightOf(START) > 0.5;      // after dark the real day opens where it is, without the sunrise
  const first = S.tour && !reduced && !Q.has('noopen');
  const cine = first && motion.cine && !nightNow;
  if (cine) document.documentElement.classList.add('opening');   // under the loader, so nothing is seen to leave
  BOOT.set(0.6, 1); await frame();
  const buildings = await gunzip(DATA.buildings); BLD = buildings; T.unzip = performance.now() - t0;
  const terrain = decodeTerrain(DATA.terrain);
  const lc = Q.has('tier') ? null : LIGHT.choice(), lightChosen = lc === '1' || lc === 'slow';
  const tier = Q.get('tier') || (lc === '0' ? 'mid' : lightChosen ? 'low' : (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ? 'low' : 'mid');
  world = createWorld($('#world'), { geo: DATA.geo, terrain, buildings }, { tier, look: 'city', shadows: true, lod: Q.has('lod') ? +Q.get('lod') : tier === 'low' ? 4000 : 6000, farRoofs: Q.has('far') ? +Q.get('far') : 0.5, lazyBuildings: 5200, get reducedMotion() { return reduced; }, preserve: Q.has('shot'), onTap, minDist: 300, twoFingerModes: true,
    onHold: holdStart, onHoldEnd: holdEnd, onZoomLimit: zoomLimit, maxDist: FAR, onZoomOutLimit: () => { if (S.ready && !S.opening && !(dive && dive.active >= 0)) openRegion('zoom'); } });
  // every move of the camera that is not under a finger goes through the motion policy: who asked, and for how long
  { const fly = world.flyTo; world.flyTo = (pose, ms = 1600, who = 'auto') => fly(pose, motion.ms(who, ms)); }
  // light: ?tier=low, the person's choice, the phone found slow here before, or a low tier where the browser says how much memory it has (Chrome, so Android)
  if (Q.get('tier') === 'low') goLight('asked');
  else if (!Q.has('tier') && lightChosen) goLight(lc === '1' ? 'chosen' : 'before');
  else if (!Q.has('tier') && lc === null && tier === 'low' && navigator.deviceMemory) goLight('device');
  LIGHT.auto = !LIGHT.on && !Q.has('tier') && lc === null;      // the slow-phone check runs only while nobody has chosen
  world.setStorm(REAL ? { ...SIM.storm, cells: [] } : SIM.storm); world.setRise(1); world.flyTo(LINK && LINK.cam ? LINK.cam : POSE, 0);
  world.onFlash = k => buzz(k > 0.75 ? [24, 40, 70] : [18, 30, 40]);   // lightning, felt in the hand
  window.__world = world; window.__S = S;
  T.world = performance.now() - t0;
  BOOT.set(0.8, 2); await frame();
  // simulate the 48 hours on the phone
  const t1 = performance.now();
  const tg = terrain.grid, o = DATA.geo.origin;
  grid = { nx: 64, ny: 52, x0: (tg.west - o.lon) * DATA.geo.kx, x1: (tg.east - o.lon) * DATA.geo.kx, y0: (tg.south - o.lat) * DATA.geo.ky, y1: (tg.north - o.lat) * DATA.geo.ky };
  sim = SIM.simulate(DATA.geo, { junctions: FX.junctions }, grid);
  sim.J.forEach((j, i) => { const f = FX.junctions[i]; Object.assign(j, { tWarn: f.tWarn, tHeavy: f.tHeavy, tHeavyEnd: f.tHeavyEnd, tWater: f.tWater, tDry: f.tDry }); });
  ALERTS = REAL ? [] : SIM.alerts(sim);
  EDGES = ALERTS.flatMap(a => [a.issue != null ? { m: a.issue, ev: false } : null, a.event != null ? { m: a.event, ev: true } : null]).filter(Boolean).sort((p, q) => p.m - q.m);
  simMs = performance.now() - t1; T.sim = simMs;
  BOOT.set(0.9); await frame();
  airBuf = new Float32Array(grid.nx * grid.ny);
  airLayer = createAir(world, grid);
  traffic = createTraffic(world, DATA.geo, { count: tier === 'low' ? 900 : 1800, extent: CITY.traffic_extent });
  junc = createJunctions(world, FX.junctions, DC);
  // dive: fall into the real street photo at a camera corner (src/touch/dive.js)
  dive = createDive({ root: $('#app'), world, getSim: () => sim, panos: DATA.panos, panosOld: DATA.panosOld, getLang: () => lang, getTime: () => S.m, reduced, calm: () => !motion.cine, nameOf: i => nearName(sim.J[i].x, sim.J[i].y), nightOf,
    onEnter: () => { S.orbit = null; clearHold(); hideTitle(); document.documentElement.classList.add('diving'); if (S.sel && S.sel.kind === 'j') killViews(); buzz([10, 60, 24]); },
    onExit: () => { document.documentElement.classList.remove('diving'); if (S.sel && S.sel.kind === 'j' && !$('#card').hidden) { killViews(); buildCard(); updateCard(cityNow(S.m)); } } });
  window.__dive = dive; window.__touch.dive = (i, o) => dive.enter(i, o); window.__touch.diveOut = () => dive.exit();
  if (DATA.signals) signals = createSignals(world, DATA.signals.pts);
  if (DATA.buses) buses = createBuses(world, DATA.buses);
  spots = createSpots(world); area = createArea(world);
  if (DATA.mapbox && DATA.mapbox.token) {
    drive = createDrive(world, DATA.geo, DATA.mapbox.token);
    if (REAL) flow = createFlow(world, DATA.geo, DATA.mapbox.token);
    document.documentElement.style.setProperty('--mb-logo', `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(DATA.mapbox.logo)}")`);
  }
  // the river model and the street graph for "what if the river rises", "how far from here" and press-and-hold
  T.layers = performance.now() - t0;
  prepR = prepare(terrain); mask = new Uint8Array(prepR.N); T.ground = performance.now() - t0;
  if (DATA.pop) popArr = new Uint16Array(await gunzip(DATA.pop.pop));
  if (DATA.places) placeCells = DATA.places.pts.map(p => cellAt(prepR, p[0], p[1]));
  // the street graph, the buildings' nearest streets and the light-in-the-streets layer are made once the page is up
  // and still (or at the first press that needs them): on a slow phone they would otherwise hold up the first picture
  makeCity = () => {
    if (city) return;
    city = K.prepareCity(buildGraph(DATA.geo), prepR, K.buildingCentres(new Uint8Array(BLD)), { lazy: true });
    const pump = () => { if (!city.snap(6)) setTimeout(pump, 30); }; setTimeout(pump, 200);
    reachLayer = createStreets(world, city); reachLayer.visible(false);
  };
  { const later = () => { if (city) return; if (S.opening || S.playing || tween) return setTimeout(later, 1200); makeCity(); }; setTimeout(later, 2500); }
  T.city = performance.now() - t0;
  BOOT.set(0.97); await frame();
  if (REAL) things = createThings({ world, DATA, w, esc, lang: () => lang, getM: () => S.m, prep: () => prepR, shadeOf, flow: () => flow, cell: (x, y) => cellAt(prepR, x, y), walkFrom, askFlow: () => runFlow(),
    orbit: wait => { if (motion.cine) S.orbit = { left: 2 * Math.PI, wait: performance.now() + wait, rate: 0.3 }; } });
  if (DATA.region) {
    const head = short => { if (!river) return ''; const h = river.head(); return h.s.level === null ? '' : `${short || !CITY.gauge ? '' : (CITY.gauge.name[lang] || CITY.gauge.name.en) + ' '}${h.s.level.toFixed(2)} m · ${w(EV[h.kind] || 'evMeasured')}`; };
    // where another city's own page is, from this one: Phnom Penh's is /city/, the others /city/<id>/
    const cityHref = c => (SITE_HERE ? (AT[1] ? '../' : './') : 'https://nanobotco.github.io/arun/city/') + (c.id === 'phnom-penh' ? '' : c.id + '/') + INDEX + '?lang=' + lang;
    region = createRegion({ root: $('#app'), data: DATA.region, here: CITY.id, cityHref, w, esc, dur, num, lang: () => lang, reduced, head,
      onLeave: silent => { if (!silent && history.state && history.state.region) { skipPop = true; history.back(); } world.resetLimit(); world.resize(); setTime(S.m, 'force'); } });
    if (region) bindEvidence(region.el, { w, esc, lookup: evidenceFor });
  }
  whatIf = createWhatIf({ w, esc, dur, num, reduced: () => reduced, list: hypList, onPick: pickHyp, onState: st => store.set('arun.hz', JSON.stringify(st)) });
  { let hz = LINK && LINK.hz; if (!hz) { try { hz = JSON.parse(store.get('arun.hz') || 'null'); } catch (e) { hz = null; } } if (hz) whatIf.state = hz; }
  motion.on(() => { reduced = motion.reduced; if (!motion.cine) { S.orbit = null; world.ctrl.anim = null; if (pano) pano.stop(); } if (reduced) { tween = null; setPlaying(false); if (whatIf) whatIf.stop(); } });
  makeLabels(); if (!REAL) makeEtas(); tbar.resize();
  STORY = REAL ? makeStoryToday() : makeStory(); renderStory();
  // on the real day the newest river bulletin is asked for with the page, not only when the Water card opens (2 Dec)
  if (REAL) { loadToday(); loadRiver(); }
  $('#coach').hidden = !S.tour;
  S.ready = true; $('#app').classList.add('ready');
  if (cine) startOpening(); else { setTime(S.m, 'force'); if (Q.has('shot') || first) $('#title').classList.remove('gone'); if (first && !Q.has('shot')) titleT = setTimeout(hideTitle, 4200); }
  let last = performance.now();
  const loop = now => {
    if (LIGHT.on && now - last < 30) { requestAnimationFrame(loop); return; }      // light: every other frame at 60 Hz, every fourth at 120
    const dt = Math.min(0.1, (now - last) / 1000); last = now; frameNo++;
    // once settled, 60 frames are timed; if the middle one took over 45 ms the light settings come on
    if (LIGHT.auto && S.ready && !S.opening && !document.hidden && !world.blocksWaiting) {
      const p = LIGHT.probe || (LIGHT.probe = { t0: now + 5000, d: [] });
      if (now > p.t0) { p.d.push(dt); if (p.d.length >= 60) { p.d.sort((a, b) => a - b); LIGHT.auto = false; if (p.d[30] > 0.045) goLight('slow'); } }
    }
    if (tween) { const u = Math.min(1, (now - tween.t0) / tween.ms), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; setTime(tween.from + (tween.to - tween.from) * e); if (u >= 1) tween = null; }
    if (rise) { const u = Math.max(0, Math.min(1, (now - rise.t0) / rise.ms)); world.setRise(0.02 + 0.98 * (1 - Math.pow(1 - u, 2.4))); if (u >= 1) rise = null; }
    if (sweep && scene && now > sweep.t0) { const u = Math.min(1, (now - sweep.t0) / 1800), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; S.divider = 0.92 - 0.6 * e; scene.set({ divider: S.divider }); if (u >= 1) sweep = null; }
    if (S.orbit && now > (S.orbit.wait || 0) && !world.ctrl.anim) { const da = Math.min(S.orbit.left, dt * (S.orbit.rate || 0.35)); world.ctrl.az += da; S.orbit.left -= da; if (S.orbit.left <= 1e-6) S.orbit = null; }
    $('#orbit').setAttribute('aria-pressed', String(!!(S.orbit && S.orbit.left === Infinity)));
    needle.setAttribute('transform', `rotate(${(world.ctrl.az * 180 / Math.PI).toFixed(1)} 12 12)`);
    if (signals) signals.frame(reduced ? 0 : now, S.layers.signals);
    if (drive) drive.frame(world.ctrl.dist, world.camera);
    const root = document.documentElement, still = reduced || root.classList.contains('sheet-drag') || root.classList.contains('gripping') || (MODE === 'tall' && root.dataset.sheet === 'l' && cardOpen());
    if (flow) flow.frame(still ? 0 : dt, world.ctrl.dist, world.camera);
    if (things) things.frame(dt);
    if (buses) buses.frame(world.ctrl.dist, world.camera, S.layers.buses);
    if (area) area.frame(world.ctrl.dist, world.camera);
    if (S.playing) { const rate = S.m >= -30 && S.m <= 240 ? 5 : 30; setTime(S.m + dt * rate); if (S.loop && S.m >= S.loop.b) setTime(S.loop.a); else if (S.m >= SIM.M1) setPlaying(false); }
    const k = sim.idx(S.m);
    let qm = 0, rmax = 0; for (const j of sim.J) { qm += j.queue[k]; rmax = Math.max(rmax, j.rain[k]); } qm /= sim.J.length;
    traffic.frame(still ? 0 : dt, SIM.trafficProfile(S.m) * (1 - 0.35 * Math.min(1, rmax / 40)), nightOf(S.m), 1 - Math.min(0.75, qm / 300), S.layers.traffic);
    airLayer.frame(reduced ? 0 : dt, S.layers.air);
    junc.frame(reduced ? 0 : dt, { cams: S.layers.cams, quiet: REAL });
    stepHold(dt);
    if (reachLayer && reachAnim) { const u = Math.min(1, (now - reachAnim.t0) / 1400); reachLayer.U.uFront.value = 600 * (1 - Math.pow(1 - u, 2.2)); if (u >= 1) reachAnim = null; }
    if (reachLayer) reachLayer.frame(world.ctrl.dist, dt);
    const A = openArea(); world.setOcclusion(A.r, A.b, A.l, A.t);
    const cb = MODE === 'tall' && cardOpen() && !(dive && dive.active >= 0) ? `calc(${$('#card').offsetHeight + 84}px + env(safe-area-inset-bottom))` : '';
    if (cb !== coachB) { coachB = cb; $('#coach').style.bottom = cb; }
    // inside a street photo the city under it is not drawn
    if (region && region.active) region.frame(now);      // the map under the region is not drawn
    else if (!(dive && dive.covering)) { world.frame(now); placeEtas(); placeLabels(); }
    if (dive) dive.frame(now);   // dive:
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  T.ready = performance.now() - t0;
  window.__ready = { ms: Math.round(T.ready), full: Math.round(T.ready), steps: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v)])), junctions: sim.J.length, alerts: ALERTS.map(a => ({ kind: a.kind, issue: a.issue, event: a.event, end: a.end, n: a.n, lead: a.lead })), tier, cine };
  // two frames under the loader, so the first thing seen is a drawn city
  await frame(); await frame();
  BOOT.done();
  setTimeout(flowAtLoad, 600);
  if (cine) playOpening();
  if (Q.get('open')) openCard(Q.get('open') === 'j' ? { kind: 'j', i: +(Q.get('i') || 0) } : { kind: Q.get('open') });
  if (LINK) {
    const s = LINK.sel;
    if (s && things && ['bld', 'street', 'park', 'wat', 'lake'].includes(s.kind)) { const t = things.at(s.x, s.y, { want: s.kind }); Object.assign(s, t.kind === s.kind ? t : { kind: 'place' }); }
    if (s && s.kind === 'signal') { const p = DATA.signals && DATA.signals.pts[s.i]; if (p) Object.assign(s, { x: p[0], y: p[1] }); else s.kind = 'place'; }
    if (s && !things && THINGS.includes(s.kind)) Object.assign(s, { kind: 'place', x: s.x || 0, y: s.y || 0 });
    const ok = s && !(s.kind === 'bus' && !(DATA.buses && s.i < DATA.buses.routes.length)) && !(s.kind === 'j' && s.i >= sim.J.length) && !(s.kind === 'river' && !river) && !(s.kind === 'lmk' && !LMK[s.id]) && !(s.kind === 'stop' && !(DATA.buses && s.i < DATA.buses.stops.length));
    if (s && s.kind === 'region') { if (region) region.enter({ n: s.n, from: 'link' }); }
    else if (ok) { openCard(s); if (WATER.has(s.kind) && river && LINK.day) river.day = LINK.day; if (s.kind === 'water' && LINK.rise && prepR && RISES) { const r = $('#rise'); if (r) r.value = LINK.rise; setRise(LINK.rise); } }
    if (LINK.loop && !REAL) playLoop(LINK.loop);
    if (river && LINK.hash && LINK.hash !== river.hash) toast(w('linkOld', { a: LINK.recordDate ? river.dLong(LINK.recordDate) : LINK.hash, b: river.dLong(river.recordDate) }));
  }
  if (!S.sel && MODE !== 'side' && !Q.has('shot') && !(region && region.active) && !(dive && dive.active >= 0)) openCard({ kind: 'map' });
  if (S.loop || S.playing) openTb();
}

$('#play').addEventListener('click', () => { tween = null; hideTitle(); if (S.m >= SIM.M1) setTime(SIM.M0); setPlaying(!S.playing, true); });
$('#card-x').addEventListener('click', () => (S.sel && S.sel.kind === 'map' ? closeSheet() : closeCard()));
$('#card-share').addEventListener('click', shareView);
document.querySelectorAll('#modes [data-mode]').forEach(b => b.addEventListener('click', () => pressMode(b.dataset.mode)));
// folded on a phone, the time bar's first touch opens it; the play button plays once it is open
$('#timebar').addEventListener('click', e => { if (MODE !== 'wide' && !tbIsOpen()) { e.stopPropagation(); e.preventDefault(); hideTitle(); openTb(); } }, true);
$('#tb-x').addEventListener('click', closeTb);
// the panel's top edge on a phone: drag it to small, half or full, or down to close; a tap steps through the sizes
{
  const g = $('#sheet-grip'), card = $('#card'), root = document.documentElement; let d = null;
  const tops = () => { const tab = $('#modes').offsetHeight, top = tbIsOpen() ? $('#timebar').offsetHeight + 12 : 0; return { s: 150, m: Math.min(innerHeight * 0.56, card.scrollHeight), l: innerHeight - tab - top - 52 }; };
  g.addEventListener('pointerdown', e => { if (MODE !== 'tall') return; e.preventDefault(); g.setPointerCapture(e.pointerId); d = { y: e.clientY, h: card.offsetHeight, moved: false }; root.classList.add('sheet-drag'); });
  g.addEventListener('pointermove', e => { if (!d) return; const dy = e.clientY - d.y; if (Math.abs(dy) > 4) d.moved = true; if (d.moved) { card.style.height = Math.max(40, Math.min(tops().l, d.h - dy)) + 'px'; areaV = null; } });
  const up = () => {
    if (!d) return; root.classList.remove('sheet-drag'); const h = card.offsetHeight, moved = d.moved; d = null; card.style.height = ''; areaV = null;
    if (!moved) { sheet({ s: 'm', m: 'l', l: 's' }[root.dataset.sheet] || 'm'); return; }
    if (h < 100) { if (S.sel && S.sel.kind === 'map') closeSheet(); else closeCard(); return; }
    const T = tops(); sheet(Object.entries(T).sort((a, b) => Math.abs(a[1] - h) - Math.abs(b[1] - h))[0][0]);
  };
  g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  g.addEventListener('keydown', e => { const k = root.dataset.sheet; if (e.key === 'ArrowUp') { e.preventDefault(); sheet(k === 's' ? 'm' : 'l'); } else if (e.key === 'ArrowDown') { e.preventDefault(); sheet(k === 'l' ? 'm' : 's'); } });
}
$('#loop-b').addEventListener('click', () => setLoop(null));
$('#now-b').addEventListener('click', () => { if (!REAL || !today) return; hideTitle(); setPlaying(false); tweenTime(Math.max(SIM.M0, Math.min(SIM.M1, Math.round(today.mNow())))); });
const aboutSrc = id => ({ href: SITE + 'evidence/' + INDEX + '#src-' + id, out: !SITE_HERE });
bindEvidence($('#card-body'), { w, esc, lookup: evidenceFor, about: aboutSrc, leaving: () => leaveFor() });
$('#compass').addEventListener('click', () => { hideTitle(); S.orbit = null; const c = world.ctrl; world.flyTo({ x: c.target.x, y: -c.target.z, dist: c.dist, az: Math.round(c.az / (2 * Math.PI)) * 2 * Math.PI, el: c.el }, 700, 'button'); });
const goHome = () => { if (!world) return; hideTitle(); S.orbit = null; world.flyTo({ ...POSE, az: POSE.az + Math.round((world.ctrl.az - POSE.az) / (2 * Math.PI)) * 2 * Math.PI }, 900, 'button'); };
$('#home').addEventListener('click', goHome);
$('#orbit').addEventListener('click', () => { hideTitle(); S.orbit = S.orbit && S.orbit.left === Infinity ? null : { left: Infinity, rate: 0.35 }; });
$('#world').addEventListener('pointerdown', () => { if (S.orbit) S.orbit = null; if (things) things.stopRide(); });
$('#coach-next').addEventListener('click', storyNext);
$('#coach-x').addEventListener('click', () => { stopMoves(); tourOff(true); });
// the first touch of all skips the opening and does nothing else
addEventListener('pointerdown', e => {
  S.touched = true;
  if (S.opening) { endOpening(true); e.stopPropagation(); return; }
  if (!e.target.closest('#coach')) hideTitle();
}, { capture: true });
$('#lang').addEventListener('click', e => menu(e.currentTarget, [['English', 'en'], ['ខ្មែរ', 'km'], ['ไทย', 'th']].map(([n, l]) => [n, l === lang, () => setLang(l)])));
// the ARUN mark: one quiet menu to the other pages
$('#brand').addEventListener('click', e => menu(e.currentTarget, WAYS.map(([path, k]) => ({ href: SITE + path + '/' + INDEX, label: w(k), out: !SITE_HERE, go: leaveFor }))));
const setLang = l => { applyLang(l); try { localStorage.setItem('arun.lang', l); } catch (err) { /* private mode */ } };
$('#layers').addEventListener('click', e => menu(e.currentTarget, [...[...(REAL ? [] : [['lAir', 'air'], ['lTraffic', 'traffic']]), ['lSignals', 'signals'], ['lNames', 'names'], ['lBusesZoom', 'buses'], [REAL ? 'lPhotos' : 'lCams', 'cams'], ['lShade', 'shade']].map(([k, id]) => [w(k), S.layers[id], () => { S.layers[id] = !S.layers[id]; if (id === 'shade') world.setShadows(S.layers.shade); }]), [w('lLight'), LIGHT.on, () => chooseLight(!LIGHT.on)], ...(motion.os ? [] : [[w('lCine'), motion.mode === 'cine', () => motion.set(motion.mode === 'cine' ? 'still' : 'cine')]]),
  { head: w('lLang') }, ...[['English', 'en'], ['ខ្មែរ', 'km'], ['ไทย', 'th']].map(([n, l]) => ({ radio: true, label: n, on: l === lang, fn: () => setLang(l) })), [w('tour'), false, tourOn, true]], true));
document.querySelectorAll('.cchip').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.k, same = S.sel && (S.sel.kind === k || (k === 'water' && WATER.has(S.sel.kind)));
  if (same) closeCard(); else openCard({ kind: k });
}));
const relayout = () => { layout(); if (world) { world.resize(); tbar.resize(); lastAlertKey = ''; if (S.ready) renderAlerts(); } if (region) region.resize(); };
addEventListener('resize', relayout);
// the panel's edge on a wide screen: drag it between a quarter and half of the screen, or fold it away
{
  const grip = $('#grip'), root = document.documentElement; let drag = null;
  const setShare = v => { if (v < 0.14) root.dataset.panel = 'off'; else { delete root.dataset.panel; store.set('arun.pw', String(Math.max(0.25, Math.min(0.5, v)))); } relayout(); };
  grip.addEventListener('pointerdown', e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); drag = { x: e.clientX, moved: false }; root.classList.add('gripping'); });
  grip.addEventListener('pointermove', e => { if (!drag) return; if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true; if (drag.moved) setShare((e.clientX - RAIL) / (innerWidth - RAIL)); });
  const up = () => { if (!drag) return; root.classList.remove('gripping'); if (!drag.moved && root.dataset.panel === 'off') setShare(+(store.get('arun.pw') || 1 / 3)); drag = null; };
  grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  grip.addEventListener('dblclick', () => { const v = PW / (innerWidth - RAIL); setShare(v < 0.29 ? 1 / 3 : v < 0.42 ? 0.5 : 0.25); });
  grip.addEventListener('keydown', e => { const v = PW / (innerWidth - RAIL); if (e.key === 'ArrowLeft') setShare(v <= 0.26 ? 0 : v - 0.04); else if (e.key === 'ArrowRight' || e.key === 'Enter') setShare(root.dataset.panel === 'off' ? +(store.get('arun.pw') || 1 / 3) : v + 0.04); });
}
// keys, for a laptop or a wall: space plays, arrows move time, + and − zoom, 0 shows the whole city, N is the tour's next step
addEventListener('keydown', e => {
  const inStreet = !!(dive && dive.active >= 0);
  if (region && region.active) { if (e.key === 'Escape' || ((e.key === '+' || e.key === '=') && !/^(INPUT|BUTTON)$/.test(e.target.tagName))) { closeMenu(); closeRegion(); } return; }
  if (e.key === 'Escape') { closeMenu(); if (inStreet) return; if (S.opening) endOpening(true); else if (tbIsOpen()) closeTb(); else if (S.sel) { if (S.sel.kind === 'map') closeSheet(); else closeCard(); } else clearHold(); return; }
  if (!S.ready || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(e.target.tagName) || e.target.closest('#grip, .tn-h, #card')) return;
  if (S.opening) { endOpening(true); return; }
  const A = openArea(), cx = A.l + (innerWidth - A.l - A.r) / 2, cy = A.t + (innerHeight - A.t - A.b) / 2;
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tween = null; setPlaying(false); setTime(S.m + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 60 : 10), true); }
  else if (inStreet) return;
  else if (e.key === '+' || e.key === '=') { world.ctrl.anim = null; world.zoomAbout(cx, cy, 0.8); }
  else if (e.key === '-' || e.key === '_') { world.ctrl.anim = null; world.zoomAbout(cx, cy, 1.25); }
  else if (e.key === '0' || e.key === 'Home') goHome();
  else if (e.key === 'n' || e.key === 'N') { if (S.tour) storyNext(); }
});

window.__touch = { cityReady: () => !!(city && city.snap(0)), light: () => LIGHT.on, lightWhy: () => LIGHT.why, goLight, chooseLight, region: () => region, openRegion: f => openRegion(f || 'test'), closeRegion, record: () => viewRecord(viewLink()), leaveFor, things: () => things, what: WHAT, today: () => today, flow: () => flow, flowSum: () => flowSum, runFlow: () => runFlow(), flowTick: () => flowTick(), switchWorld, shade: () => shadeOf(), river: () => river, isRiver: (x, y) => { const c = prepR ? cellAt(prepR, x, y) : -1; return c >= 0 && prepR.t.water[c] === 1; }, link: () => viewLink(), share: () => shareView(), evidence: id => evidenceFor(id), panoBearing: () => pano ? pano.bearing() : null, busesNear: () => !!(buses && buses.near), underBlue: () => S.rise ? underBlue(mask).w : null, live: k => loadLive(k), drive: i => runDrive(i), dests: i => destsFor(i), route: () => !!(drive && drive.shown), next: storyNext, go: i => storyGo(i), story: () => STORY.length, S, setTime: m => setTime(m, true), open: sel => openCard(sel), close: closeCard, play: p => setPlaying(p), alerts: () => ALERTS, active: () => activeAlerts(S.m), sim: () => sim, project: (x, y, h) => world.project(x, y, h),
  motion, whatIf: () => whatIf, hyp: () => hypList(), pick: id => { const h = hypList().find(x => x.id === id); if (h) pickHyp(h); }, loop: () => S.loop, setLoop, playLoop, stopMoves,
  mode: () => MODE, panel: () => PW, alertText: () => alertsNow().map(a => a.t1 + '\n' + a.t2), openTb, closeTb, sheet, pressMode, closeSheet, tourOn, tourOff, hold: (x, y, auto = 600) => holdAt(x, y, auto), holdEnd: () => holdEnd(false), eta: i => etaOf(i, S.m), endOpening: () => endOpening(true), pose: () => POSE };
boot().catch(e => { console.error(e); window.__error = String(e && e.stack || e); BOOT.fail(w('bootFail')); });
