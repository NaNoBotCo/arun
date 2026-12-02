// The river card: DHRW's reading at Chaktomuk on the surveyed riverbed, a day slider that runs from the first
// stored bulletin to the last forecast day, the official forecast beside two plain guesses, how far off each has been,
// this year against other years, and the other gauges. Every number is from data/river.json (tools/fetch-dhrw.mjs)
// or worked out here from it; the tags say which.
import { readings, knownAt, baselines, pairs, score, waiting, freshness, toMsl, wetted, addDays, dayDiff, errors, range, around, rangeCheck } from '../kernels/river.js';
import { city, cityDay, tz } from './city.js';
import { recordsOf } from '../live/records.js';
import { PROVIDER, SOURCE } from '../live/dhrw.js';
import { tag } from './evidence.js';

export const CHAK = city.gauge ? city.gauge.code : '033401';
export const GAUGE_LL = city.gauge ? city.gauge.marker : { lon: 104.9365, lat: 11.5628 };   // on the water where the rivers meet; a marker, not a surveyed position
const COL = { water: '#3aa0ff', fc: '#f5c451', line: '#5fd4e6', flat: '#9aa5b5', alarm: '#f5c451', flood: '#ff5a4d', paper: '#f4f1ea', bed: '#4a4033', later: 'rgba(244,241,234,.38)' };
const RANGE = { lo: 0.1, hi: 0.9, min: 15 };       // the range: 10th to 90th of past misses, from 15 misses on
const FONT = '10px Kantumruy Pro, Noto Sans Thai, system-ui';

function size(cv) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  return { c, W, H };
}
const m2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
export function validArchiveDay(day, first, last) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < first || day > last) return false;
  const t = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === day;
}

export function createRiver(R, { w, esc, locale, now = () => Date.now() }) {
  const B = { ...R.bulletins };
  const ch = R.station_charts || R.chaktomuk || {}, zero = ch.zeroMsl ?? null;
  let live = null, added = 0, root = null, sel = null;
  let typing = false;   // a half-typed or out-of-range date stays in the field until the field is left; the day shown does not change
  const latest = () => Object.keys(B).sort().pop();
  const first = () => Object.keys(B).sort()[0];
  const lastDay = () => addDays(latest(), 3);
  const nDays = () => dayDiff(lastDay(), first()) + 1;
  const dShort = d => new Date(d + 'T00:00:00Z').toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dLong = d => new Date(d + 'T00:00:00Z').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const stOf = (d, code = CHAK) => (B[d] ? B[d].stations.find(s => s.code === code) : null) || null;
  const today = () => cityDay(now());
  const asOf = () => (sel > latest() ? latest() : sel);
  // the range as it was on day `as` (misses known that day), and its test on the readings that came after each forecast, up to that day
  let rmemo = null;
  function rangeOn(as) {
    const key = as + '|' + Object.keys(B).length;
    if (rmemo && rmemo.key === key) return rmemo.v;
    const Bt = Object.fromEntries(Object.entries(B).filter(([d]) => d <= as));
    return (rmemo = { key, v: { rg: range(B, CHAK, as, RANGE), chk: rangeCheck(Bt, CHAK, RANGE), n1: errors(B, CHAK, as)[1].length } }).v;
  }

  // the level on the selected day: a reading, a forecast from the last bulletin, or nothing
  function levelOn(d) {
    if (d <= latest()) { const s = stOf(d); return s && s.level !== null ? { kind: 'obs', level: s.level } : { kind: 'none', level: null }; }
    const f = (stOf(latest()).forecast || []).find(x => x.valid === d);
    return f && f.level !== null ? { kind: 'fc', level: f.level } : { kind: 'none', level: null };
  }
  function head() {
    const L = latest(), s = stOf(L), fr = freshness(L, today());
    return { date: L, s, fresh: fr, kind: fr.state === 'current' ? 'measured' : 'none' };
  }

  function html() {
    const h = head(), s = h.s, gap = s.alarm !== null && s.level !== null ? s.alarm - s.level : null;
    sel ??= h.date;
    const chg = s.change === null ? '' : s.change === 0 ? w('rvSame') : s.change > 0 ? w('rvUp', { m: m2(s.change) }) : w('rvDown', { m: m2(-s.change) });
    const avg = s.vsMean === null ? '' : s.vsMean < 0 ? w('rvUnderAvg', { m: m2(-s.vsMean) }) : w('rvOverAvg', { m: m2(s.vsMean) });
    return `<h2>${esc(w('rvTitle'))}</h2>
      <div class="sub">${tag(w, h.kind, 'rv-now')}<span>${esc(w('rvBy'))} · ${esc(dLong(h.date))}</span></div>
      <div class="big"><b id="rv-v">${s.level === null ? '·' : m2(s.level)}</b><span>m</span>${gap === null ? '' : `<span class="cat" style="background:${gap > 0 ? '#3ccf6e' : COL.flood}">${esc(gap >= 0 ? w('rvBelow', { m: m2(gap) }) : w('rvAbove', { m: m2(-gap) }))}</span>`}</div>
      <p class="fine" id="rv-facts">${esc([h.fresh.state === 'old' ? w('rvOld', { n: h.fresh.ageDays }) : '', chg, avg].filter(Boolean).join(' · '))}</p>
      <p class="fine" id="rv-state"></p>
      <h3 class="sec">${esc(w('rvSecT'))} ${tag(w, 'measured', 'rv-sec')}</h3>
      <canvas class="chart rv-sec" id="rv-sec" role="img" aria-label="${esc(w('rvSecT'))}"></canvas>
      <div class="rv-day"><input id="rv-date" type="date" min="${first()}" max="${lastDay()}" value="${sel}" aria-label="${esc(w('rvDay'))}" style="font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;min-height:44px;max-width:100%;color-scheme:dark"><output id="rv-day-o" aria-live="polite"></output>
        <input id="rv-day" type="range" min="0" max="${nDays() - 1}" step="1" value="${dayDiff(sel, first())}" aria-label="${esc(w('rvDay'))}"></div>
      <p class="fine" id="rv-sec-n"></p>
      <p class="fine">${esc(w('rvDrag'))}</p>
      <h3 class="sec">${esc(w('rvLineT'))} ${tag(w, 'forecast', 'rv-fc')} ${tag(w, 'calc', 'rv-calc')}</h3>
      <canvas class="chart" id="rv-line" role="img" aria-label="${esc(w('rvLineT'))}"></canvas>
      <div class="rv-key"><span><i style="background:${COL.paper}"></i>${esc(w('rvL1'))}</span><span><i class="dash" style="--c:${COL.fc}"></i>${esc(w('rvL2'))}</span><span><i class="dot" style="--c:${COL.line}"></i>${esc(w('rvL3'))}</span><span><i class="dash" style="--c:${COL.flat}"></i>${esc(w('rvL4'))}</span><span><i style="background:${COL.later}"></i>${esc(w('rvL5'))}</span><span><i class="band"></i>${esc(w('rvRangeKey'))}</span><span><i class="ring"></i>${esc(w('rvRangeOut'))}</span></div>
      <p class="fine" id="rv-known"></p>
      <p class="fine rv-range" id="rv-range">${tag(w, 'calc', 'rv-range')} <span id="rv-range-t"></span></p>
      <p class="fine" id="rv-range-l"></p>
      <h3 class="sec">${esc(w('rvScoreT'))} ${tag(w, 'calc', 'rv-score')}</h3>
      <div id="rv-score"></div>
      <h3 class="sec">${esc(w('rvYearT'))} ${tag(w, 'measured', 'rv-year')}</h3>
      <canvas class="chart" id="rv-year" role="img" aria-label="${esc(w('rvYearT'))}"></canvas>
      <div class="rv-key" id="rv-year-k"></div>
      <p class="fine" id="rv-year-n"></p>
      <h3 class="sec">${esc(w('rvOthersT'))} ${tag(w, 'measured', 'rv-others')}</h3>
      <div class="list" id="rv-others"></div>
      <p class="fine">${esc(w('rvOthersNote'))}</p>`;
  }

  function drawSection() {
    const cv = root.querySelector('#rv-sec'), x = ch.cross; if (!cv || !x) return;
    const { c, W, H } = size(cv), SW = 58, PL = 4, PT = 16, PB = 6, PW = W - SW - PL - 6;
    const pts = x.points, xMax = pts[pts.length - 1][0], yLo = Math.min(...pts.map(p => p[1])) - 0.6, yHi = x.floodMsl + 0.9;
    const X = v => PL + v / xMax * PW, Y = v => PT + (yHi - v) / (yHi - yLo) * (H - PT - PB);
    const L = levelOn(sel), hMsl = L.level === null ? null : toMsl(L.level, zero), tMsl = toMsl(stOf(latest()).level, zero);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, W - SW, H);
    if (hMsl !== null) {
      c.fillStyle = L.kind === 'fc' ? 'rgba(245,196,81,.30)' : 'rgba(58,160,255,.62)';
      c.fillRect(X(0), Y(hMsl), X(xMax) - X(0), H - Y(hMsl));
    }
    c.fillStyle = COL.bed; c.beginPath(); c.moveTo(X(0), H);
    for (const [px, py] of pts) c.lineTo(X(px), Y(py));
    c.lineTo(X(xMax), H); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(244,241,234,.5)'; c.lineWidth = 1; c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(X(px), Y(py)) : c.moveTo(X(px), Y(py)))); c.stroke();
    c.font = FONT; c.textBaseline = 'bottom';
    for (const [v, col, key, g] of [[x.floodMsl, COL.flood, 'rvFlood', ch.hydro ? ch.hydro.flood : null], [x.alarmMsl, COL.alarm, 'rvAlarm', ch.hydro ? ch.hydro.alarm : null]]) {
      c.strokeStyle = col; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(X(0), Y(v)); c.lineTo(X(xMax), Y(v)); c.stroke(); c.setLineDash([]);
      c.fillStyle = col; c.fillText(`${w(key)}${g === null ? '' : ' ' + m2(g) + ' m'}`, X(0) + 4, Y(v) - 2);
    }
    if (hMsl !== null) {
      if (sel !== latest() && tMsl !== null) { c.strokeStyle = 'rgba(244,241,234,.55)'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(X(0), Y(tMsl)); c.lineTo(X(xMax), Y(tMsl)); c.stroke(); c.setLineDash([]); }
      c.strokeStyle = L.kind === 'fc' ? COL.fc : '#9fd0ff'; c.lineWidth = 2; if (L.kind === 'fc') c.setLineDash([6, 4]);
      c.beginPath(); c.moveTo(X(0), Y(hMsl)); c.lineTo(X(xMax), Y(hMsl)); c.stroke(); c.setLineDash([]); c.lineWidth = 1;
    }
    // the gauge, close up: a tape that slides under a fixed pointer, a tick every 10 cm
    const sx = W - SW, mid = H / 2, PX = (H - 24) / 1.0;             // one metre fills the tape
    c.fillStyle = 'rgba(11,18,32,.9)'; c.fillRect(sx, 0, SW, H);
    c.strokeStyle = 'rgba(244,241,234,.25)'; c.strokeRect(sx + 0.5, 0.5, SW - 1, H - 1);
    if (L.level !== null) {
      c.textBaseline = 'middle';
      for (let t = Math.ceil((L.level - 0.55) * 10); t <= Math.floor((L.level + 0.55) * 10); t++) {
        const v = t / 10, y = mid - (v - L.level) * PX, big = t % 5 === 0;
        c.fillStyle = big ? 'rgba(244,241,234,.9)' : 'rgba(244,241,234,.4)'; c.fillRect(sx + 4, Math.round(y), big ? 12 : 7, 1);
        if (big && y > 22) c.fillText(v.toFixed(1), sx + 20, y);
      }
      const mark = (v, col, wide) => { const y = mid - (v - L.level) * PX; if (y < 6 || y > H - 6) return; c.fillStyle = col; c.fillRect(sx + SW - (wide ? 16 : 10), Math.round(y) - 1, wide ? 14 : 8, 2); };
      for (const f of stOf(latest()).forecast || []) if (f.level !== null) mark(f.level, COL.fc, false);
      mark(stOf(latest()).level, COL.paper, true);
      c.fillStyle = L.kind === 'fc' ? COL.fc : COL.water; c.beginPath(); c.moveTo(sx + 2, mid); c.lineTo(sx - 7, mid - 6); c.lineTo(sx - 7, mid + 6); c.closePath(); c.fill();
      c.fillRect(sx, Math.round(mid) - 1, SW, 2);
    }
    c.fillStyle = 'rgba(244,241,234,.6)'; c.textBaseline = 'top'; c.fillText(w('rvStaff'), sx + 4, 3);
    const note = root.querySelector('#rv-sec-n');
    if (note) { const wt = hMsl === null ? null : wetted(pts, hMsl); note.textContent = wt ? w('rvSecNote', { w: Math.round(wt.width), d: (hMsl - Math.min(...pts.map(p => p[1]))).toFixed(1) }) : ''; }
  }

  function drawLine() {
    const cv = root.querySelector('#rv-line'); if (!cv) return;
    const { c, W, H } = size(cv), as = asOf(), all = readings(B, CHAK);
    let x1 = addDays(as, 6); if (x1 > lastDay()) x1 = lastDay();
    let x0 = addDays(x1, -24); if (x0 < first()) x0 = first();
    const known = all.filter(r => r.date >= x0 && r.date <= as), later = all.filter(r => r.date > as && r.date <= x1);
    const k = knownAt(B, CHAK, as), fc = k && k.issued === as ? k.forecast : [], base = baselines(all, as) || [];
    const rc = rangeOn(as), band = fc.map(f => { const b = around(rc.rg[f.lead], f.level); return b ? { ...b, valid: f.valid, f: f.level } : null; }).filter(Boolean).filter(b => b.valid <= x1);
    const vals = [...known, ...later].map(r => r.level).concat(fc.map(f => f.level), base.flatMap(b => [b.persistence, b.trend]).filter(v => v !== null), band.flatMap(b => [b.lo, b.hi]));
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 0.4) { const mid = (hi + lo) / 2; lo = mid - 0.2; hi = mid + 0.2; } lo -= 0.05; hi += 0.05;
    const n = dayDiff(x1, x0), X = d => 26 + dayDiff(d, x0) / n * (W - 34), Y = v => 8 + (hi - v) / (hi - lo) * (H - 28);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, W, H);
    c.font = FONT; c.textBaseline = 'middle'; c.fillStyle = 'rgba(183,192,207,.9)';
    const stepV = hi - lo > 2 ? 1 : hi - lo > 0.8 ? 0.5 : 0.1;
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi; v += stepV) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(26, Math.round(Y(v)), W - 34, 1); c.fillStyle = 'rgba(183,192,207,.9)'; c.fillText(v.toFixed(1), 2, Y(v)); }
    c.textBaseline = 'bottom';
    for (let i = 0; i <= n; i++) { const d = addDays(x0, i), dd = +d.slice(8); if (dd % 5 === 0 || dd === 1) c.fillText(dd === 1 || i === 0 ? dShort(d) : String(dd), X(d) - 6, H - 2); }
    c.fillStyle = 'rgba(11,18,32,.42)'; c.fillRect(X(as), 0, W - X(as), H - 16);          // not yet known on that day
    const path = (pts, col, dash, wd = 1.8) => { if (pts.length < 2) return; c.strokeStyle = col; c.lineWidth = wd; c.setLineDash(dash); c.beginPath(); pts.forEach(([d, v], i) => (i ? c.lineTo(X(d), Y(v)) : c.moveTo(X(d), Y(v)))); c.stroke(); c.setLineDash([]); };
    const dots = (pts, col, r = 2.2) => { c.fillStyle = col; for (const [d, v] of pts) { c.beginPath(); c.arc(X(d), Y(v), r, 0, 6.3); c.fill(); } };
    const lastK = known[known.length - 1];
    if (band.length && lastK && lastK.date === as) {      // the range around the forecast: a soft ribbon, a cap on each day
      c.fillStyle = 'rgba(245,196,81,.2)'; c.beginPath();
      const first = band[0].valid === addDays(as, 1) ? [[as, lastK.level, lastK.level]] : [];
      const rib = first.concat(band.map(b => [b.valid, b.lo, b.hi]));
      rib.forEach(([d, l], i) => (i ? c.lineTo(X(d), Y(l)) : c.moveTo(X(d), Y(l))));
      for (let i = rib.length - 1; i >= 0; i--) c.lineTo(X(rib[i][0]), Y(rib[i][2]));
      c.closePath(); c.fill();
      c.strokeStyle = 'rgba(245,196,81,.75)'; c.lineWidth = 1.4;
      for (const b of band) for (const v of [b.lo, b.hi]) { c.beginPath(); c.moveTo(X(b.valid) - 5, Y(v)); c.lineTo(X(b.valid) + 5, Y(v)); c.stroke(); }
    }
    if (later.length) { const lp = (lastK ? [[lastK.date, lastK.level]] : []).concat(later.map(r => [r.date, r.level])); path(lp, COL.later, [], 1.4); dots(later.map(r => [r.date, r.level]), COL.later, 2);
      c.strokeStyle = COL.paper; c.lineWidth = 1.5;                  // a later reading outside its day's range gets a ring
      for (const b of band) { const r = later.find(x => x.date === b.valid); if (r && (r.level < b.lo - 1e-9 || r.level > b.hi + 1e-9)) { c.beginPath(); c.arc(X(r.date), Y(r.level), 5, 0, 6.3); c.stroke(); } }
    }
    if (lastK && lastK.date === as) {
      path([[as, lastK.level], ...base.map(b => [b.valid, b.persistence])].filter(p => p[0] <= x1), COL.flat, [3, 4], 1.4);
      if (base[0] && base[0].trend !== null) path([[as, lastK.level], ...base.map(b => [b.valid, b.trend])].filter(p => p[0] <= x1), COL.line, [1, 3], 2);
      if (fc.length) { const fp = [[as, lastK.level], ...fc.map(f => [f.valid, f.level])].filter(p => p[0] <= x1); path(fp, COL.fc, [6, 4], 2); dots(fp.slice(1), COL.fc, 2.6); }
    }
    path(known.map(r => [r.date, r.level]), COL.paper, [], 2); dots(known.map(r => [r.date, r.level]), COL.paper, 2);
    if (sel >= x0 && sel <= x1) { c.fillStyle = COL.water; c.fillRect(Math.round(X(sel)) - 1, 0, 2, H - 16); }
    const kn = root.querySelector('#rv-known'); if (kn) kn.textContent = w('rvKnown', { d: dLong(as) }) + (B[as] ? '' : ' · ' + w('rvMissing', { d: dShort(as) }));
    drawRange(as, fc.length > 0, rc);
  }

  // the line under the chart: how often the range held on readings it had not seen, or why there is none
  function drawRange(as, hasFc, rc) {
    const t = root.querySelector('#rv-range-t'), l = root.querySelector('#rv-range-l'); if (!t || !l) return;
    const live = [1, 2, 3].filter(n => rc.rg[n]);
    const lead = L => (L.lead === 1 ? w('rvAhead1') : w('rvAheadN', { n: L.lead }));
    if (!hasFc) { t.textContent = w('rvRangeNone', { d: dShort(as) }); l.textContent = ''; }
    else if (!live.length) { t.textContent = w('rvRangeFew', { d: dShort(as), n: rc.n1, k: RANGE.min }); l.textContent = ''; }
    else if (!rc.chk.tested) { t.textContent = w('rvRangeUntested'); l.textContent = ''; }
    else {
      t.textContent = w('rvRangeLine', { n: rc.chk.inside, m: rc.chk.tested });
      l.textContent = [1, 2, 3].map(n => rc.chk.leads[n]).filter(L => L.tested).map(L => w('rvRangeLead', { l: lead(L), n: L.inside, m: L.tested })).join(' · ');
    }
  }

  function drawScore() {
    const el = root.querySelector('#rv-score'); if (!el) return;
    const as = asOf(), P = pairs(B, CHAK, as), sc = score(P), cm = v => w('rvCm', { n: (v * 100).toFixed(v < 0.0995 ? 1 : 0) });
    if (!sc.length) { el.innerHTML = `<p class="fine">·</p>`; return; }
    const scored = P.filter(p => p.observed !== null && p.official !== null && p.trend !== null);
    const best = L => Math.min(L.official.mae, L.trend.mae, L.persistence.mae);
    const row = (key, name, col) => `<tr><th scope="row"><i style="background:${col}"></i>${esc(name)}</th>${sc.map(L => `<td${L[key].mae === best(L) ? ' class="best"' : ''}>${esc(cm(L[key].mae))}</td>`).join('')}</tr>`;
    el.innerHTML = `<table class="rv-t"><thead><tr><td></td>${sc.map(L => `<th scope="col">${esc(L.lead === 1 ? w('rvAhead1') : w('rvAheadN', { n: L.lead }))}</th>`).join('')}</tr></thead>
      <tbody>${row('official', w('rvL2'), COL.fc)}${row('trend', w('rvL3'), COL.line)}${row('persistence', w('rvL4'), COL.flat)}</tbody></table>
      <p class="fine">${esc(w('rvScoreN', { n: scored.length, a: dShort(scored[0].issue), b: dShort(scored[scored.length - 1].valid), k: waiting(P) }))}</p>
      <p class="fine">${esc(w('rvScoreHow'))}</p>`;
  }

  function drawYear() {
    const cv = root.querySelector('#rv-year'), hy = ch.hydro; if (!cv || !hy) return;
    const { c, W, H } = size(cv), D = hy.days, yr = latest().slice(0, 4), hi = (hy.flood ?? 12) + 0.5;
    const X = i => 22 + i / (D.length - 1) * (W - 28), Y = v => 6 + (hi - v) / hi * (H - 22);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, W, H);
    c.font = FONT; c.textBaseline = 'middle';
    for (let v = 0; v <= hi; v += 4) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(22, Math.round(Y(v)), W - 28, 1); c.fillStyle = 'rgba(183,192,207,.9)'; c.fillText(String(v), 4, Y(v)); }
    c.textBaseline = 'bottom';
    D.forEach((d, i) => { if (d.md.endsWith('-01') && (+d.md.slice(0, 2)) % 2 === 1) c.fillText(new Date(`2024-${d.md}T00:00:00Z`).toLocaleDateString(locale(), { month: 'short', timeZone: 'UTC' }), X(i), H - 1); });
    for (const [v, col] of [[hy.flood, COL.flood], [hy.alarm, COL.alarm]]) if (v !== null) { c.strokeStyle = col; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(22, Y(v)); c.lineTo(W - 6, Y(v)); c.stroke(); c.setLineDash([]); }
    const line = (get, col, wd, dash = []) => { c.strokeStyle = col; c.lineWidth = wd; c.setLineDash(dash); c.beginPath(); let pen = false; D.forEach((d, i) => { const v = get(d); if (v === null || v === undefined) { pen = false; return; } pen ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)); pen = true; }); c.stroke(); c.setLineDash([]); };
    const years = Object.keys(D[0].years).filter(y => y !== yr);
    for (const y of years) line(d => d.years[y], 'rgba(244,241,234,.2)', 1);
    line(d => d.mean, 'rgba(244,241,234,.85)', 1.6, [4, 3]);
    line(d => d.years[yr], COL.water, 2.4);
    const md = sel.slice(5), i = D.findIndex(d => d.md === md), L = levelOn(sel);
    if (i >= 0 && L.level !== null) { c.fillStyle = L.kind === 'fc' ? COL.fc : COL.water; c.beginPath(); c.arc(X(i), Y(L.level), 4, 0, 6.3); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 1.5; c.stroke(); }
    const key = root.querySelector('#rv-year-k');
    if (key) key.innerHTML = `<span><i style="background:${COL.water}"></i>${yr}</span><span><i class="dash" style="--c:${COL.paper}"></i>${esc(w('rvMean'))}</span><span><i style="background:rgba(244,241,234,.3)"></i>${esc(years.join(' · '))}</span><span><i class="dash" style="--c:${COL.alarm}"></i>${esc(w('rvAlarm'))}</span><span><i class="dash" style="--c:${COL.flood}"></i>${esc(w('rvFlood'))}</span>`;
    const s = stOf(latest()), dm = D.find(d => d.md === latest().slice(5)), note = root.querySelector('#rv-year-n');
    if (note) note.textContent = s && s.vsMean !== null && s.level !== null && dm && dm.mean !== null && Math.abs((s.level - s.vsMean) - dm.mean) > 0.005
      ? w('rvYearNote', { a: m2(dm.mean), b: m2(s.level - s.vsMean), d: dShort(latest()) }) : '';
  }

  function drawOthers() {
    const el = root.querySelector('#rv-others'); if (!el) return;
    const b = B[asOf()] || B[latest()];
    el.innerHTML = b.stations.map(s => {
      const bits = [s.change === null ? '' : (s.change > 0 ? '+' : s.change < 0 ? '−' : '±') + m2(Math.abs(s.change)), s.vsMean === null ? '' : s.vsMean < 0 ? w('rvStUnder', { m: m2(-s.vsMean) }) : w('rvStOver', { m: m2(s.vsMean) })].filter(Boolean).join(' · ');
      return `<div${s.code === CHAK ? ' class="me"' : ''}><span>${esc(s.name)}<small> · ${esc(s.river || '')}</small><br><small>${esc(bits)}</small></span><b>${s.level === null ? '·' : m2(s.level) + ' m'}</b></div>`;
    }).join('');
  }

  function drawDay() {
    const o = root.querySelector('#rv-day-o'), L = levelOn(sel); if (!o) return;
    o.textContent = L.kind === 'obs' ? w('rvDayObs', { d: dLong(sel), v: m2(L.level) }) : L.kind === 'fc' ? w('rvDayFc', { d: dLong(sel), v: m2(L.level), i: dShort(latest()) }) : w('rvDayNone', { d: dLong(sel) });
    o.dataset.kind = L.kind;
    const inp = root.querySelector('#rv-day'); if (inp) { inp.value = String(dayDiff(sel, first())); inp.setAttribute('aria-valuetext', o.textContent); }
    const date = root.querySelector('#rv-date'); if (date) { if (date.min !== first()) date.min = first(); if (date.max !== lastDay()) date.max = lastDay(); if (!typing && date.value !== sel) date.value = sel; }
    const st = root.querySelector('#rv-state');
    if (st) st.textContent = live && live.at ? w('rvFresh', { t: new Date(live.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: tz }) }) : w('rvSaved', { d: dLong((R.fetched_at || latest()).slice(0, 10)) });
  }
  function draw() { if (!root || !root.querySelector('#rv-sec')) return; drawDay(); drawSection(); drawLine(); drawScore(); drawYear(); drawOthers(); }

  function mount(el) {
    root = el; typing = false;
    const inp = root.querySelector('#rv-day');
    inp.addEventListener('input', () => { typing = false; sel = addDays(first(), +inp.value); draw(); if (api.onDay) api.onDay(sel); });
    const date = root.querySelector('#rv-date');
    date.addEventListener('change', () => {
      const d = date.value;
      if (!date.validity.valid || !validArchiveDay(d, first(), lastDay())) { typing = true; return; }
      typing = false; sel = d; draw(); if (api.onDay) api.onDay(sel);
    });
    date.addEventListener('blur', () => { typing = false; if (date.value !== sel) date.value = sel; });
    draw();
  }

  // what stands behind each tag on the card
  function evidence(id) {
    const L = latest(), b = B[L], s = stOf(L), meta = { raw_hash: b.raw_hash, fetched_at: b.fetched_at, zeroMsl: zero === null ? {} : { [CHAK]: zero } };
    const recs = recordsOf(b, meta), got = `${w('evGot')}: ${b.fetched_at || R.fetched_at} · ${b.via || ''}`;
    const datum = zero === null ? w('rvDatumNone') : w('rvDatum', { z: m2(-zero), v: m2(s.level ?? 0), s: m2(toMsl(s.level ?? 0, zero)) });
    const who = [w('evWho'), PROVIDER], lic = [w('evLicence'), w('rvNoLicence')];
    if (id === 'rv-now') return { kind: head().kind, rows: [who, [w('evWhen'), `${dLong(L)} · ${w('rvHour')}`], [w('evWhere'), `${city.gauge ? city.gauge.name.en : 'Chaktomuk'} · ${city.gauge ? city.gauge.river : 'Bassac'} · ${CHAK}. ${w('rvPlace')}`], [w('evUnit'), datum], lic],
      link: { href: SOURCE }, record: recs.find(r => r.station_code === CHAK && r.type === 'observed'), hash: b.raw_hash, got };
    if (id === 'rv-fc') { const f = (s.forecast || [])[0]; return { kind: 'forecast', rows: [who, [w('evHow'), f ? w('rvFcHow', { i: dLong(L), d: `${dShort(s.forecast[0].valid)} – ${dShort(s.forecast[s.forecast.length - 1].valid)}` }) : ''], [w('evUnit'), datum], lic],
      link: { href: SOURCE }, record: recs.filter(r => r.station_code === CHAK && r.type === 'forecast'), hash: b.raw_hash, got }; }
    if (id === 'rv-calc' || id === 'rv-score') { const as = asOf(), used = Object.keys(B).filter(d => d <= as); return { kind: 'calc', rows: [[w('evHow'), `${w('rvCalcHow')} ${w('rvScoreHow')}`]],
      record: { type: 'derived', algorithm_version: 'river-baselines 1', as_of: as, input_ids: used.map(d => `dhrw:${CHAK}:obs:${d}`), snapshot: (R.hash || '').slice(0, 12) } }; }
    if (id === 'rv-range') { const as = asOf(), rc = rangeOn(as), used = Object.keys(B).filter(d => d <= as), lead = n => (n === 1 ? w('rvAhead1') : w('rvAheadN', { n }));
      const rows = [[w('evHow'), w('rvRangeHow', { k: RANGE.min })], [w('rvRangeTested'), [1, 2, 3].map(n => rc.chk.leads[n]).map(L => w('rvRangeLead', { l: lead(L.lead), n: L.inside, m: L.tested })).join(' · ')], [w('rvRangeTestHow'), w('rvRangeTestHow2')]];
      return { kind: 'calc', rows, record: { type: 'derived', algorithm_version: 'river-range 1', as_of: as, quantiles: [RANGE.lo, RANGE.hi], min_misses: RANGE.min, misses_known: [1, 2, 3].map(n => rc.rg[n] ? rc.rg[n].n : null),
        tested: [1, 2, 3].map(n => ({ lead: n, tested: rc.chk.leads[n].tested, inside: rc.chk.leads[n].inside })), input_ids: used.map(d => `dhrw:${CHAK}:obs:${d}`), snapshot: (R.hash || '').slice(0, 12) } }; }
    if (id === 'rv-sec') return { kind: 'measured', rows: [who, [w('evHow'), w('rvSecHow')], [w('evUnit'), datum], lic], link: ch.cross ? { href: ch.cross.source_url } : null,
      record: ch.cross ? { type: 'observed', variable: 'river cross-section', points: ch.cross.points.length, vertical_datum: 'mean sea level, Ha Tien', water_line_as_of: ch.cross.as_of, survey_date: null, unknown: ['survey_date', 'license'] } : null, hash: ch.cross ? ch.cross.raw_hash : null, got: ch.cross ? `${w('evGot')}: ${ch.cross.fetched_at}` : '' };
    if (id === 'rv-year') return { kind: 'measured', rows: [who, [w('evUnit'), datum], lic], link: ch.hydro ? { href: ch.hydro.source_url } : null,
      record: ch.hydro ? { type: 'observed', variable: 'daily water level by year, and the long-term mean', years: Object.keys(ch.hydro.days[0].years), missing_value: '0.00 in the source, read as no reading', mean_period: null, unknown: ['mean_period', 'license'] } : null, hash: ch.hydro ? ch.hydro.raw_hash : null, got: ch.hydro ? `${w('evGot')}: ${ch.hydro.fetched_at}` : '' };
    if (id === 'rv-others') return { kind: 'measured', rows: [who, [w('evWhen'), `${dLong(asOf() in B ? asOf() : L)} · ${w('rvHour')}`], [w('evUnit'), w('rvDatumNone')], lic], link: { href: SOURCE },
      record: recordsOf(B[asOf()] || b, { raw_hash: (B[asOf()] || b).raw_hash, fetched_at: (B[asOf()] || b).fetched_at }).filter(r => r.type === 'observed'), hash: (B[asOf()] || b).raw_hash, got };
    return null;
  }

  // newer bulletins from the live copy; a day already stored here is left as first fetched
  function merge(d) {
    if (!d || !d.bulletins) return 0;
    let n = 0; const was = latest();
    for (const [day, b] of Object.entries(d.bulletins)) if (!B[day] && b && Array.isArray(b.stations) && b.observedDate === day) { B[day] = b; n++; }
    live = { at: d.checked_at || d.fetched_at || null }; added += n;
    // a newer bulletin: a card that was on the newest day moves to the new one, and its heading (the number, its tag and
    // date) is written again; before 2 Dec only the charts were redrawn, so the heading kept the saved copy's reading
    if (n && (sel === null || sel === was)) sel = latest();
    if (root && root.isConnected && root.querySelector('#rv-day')) { if (n) { root.innerHTML = html(); mount(root); } else { const inp = root.querySelector('#rv-day'); inp.max = String(nDays() - 1); draw(); } }
    return n;
  }

  const api = {
    html, mount, draw, evidence, merge, onDay: null,
    get day() { return sel ?? latest(); }, set day(d) { if (validArchiveDay(d, first(), lastDay())) { sel = d; draw(); } },
    get latest() { return latest(); }, get first() { return first(); }, get added() { return added; },
    head, levelOn, reading: d => { const s = stOf(d); return s ? s.level : null; },
    get hash() { return (R.hash || '').slice(0, 12); }, get recordDate() { return (R.fetched_at || '').slice(0, 10); },
    dShort, dLong,
  };
  return api;
}
