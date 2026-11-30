// Sun and shade at a touched spot, on the day under the time bar: in the sun or in shade at this minute, the building
// whose shadow it is and how its height is known, and the whole day as a strip from sunrise to sunset.
// All of it is worked out on the phone by src/kernels/shade.js from the sun's position and the building outlines.
import { createShadeIndex, decodeBuildings, buildingAt, inShade, shadeDay, sunVector, shadowLength, heightClass } from '../kernels/shade.js';
import { utcOffsetMs } from './city.js';
import { scenarioDate } from '../render/sun.js';
import { tag } from './evidence.js';

const CLASS_W = { measured: 'hcMeasured', floors: 'hcFloors', surface: 'hcSurface', estimated: 'hcEstimated' };
const hhmm = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;

export function createShade(buf, { w, esc, dur, dateText }) {
  const list = decodeBuildings(buf), index = createShadeIndex(list);
  const counts = { measured: 0, floors: 0, surface: 0, estimated: 0 };
  for (const b of list) counts[heightClass(b.f)]++;
  const days = new Map();
  // the local day a scenario minute falls in, and the minute within it
  function clock(m) {
    const t = +scenarioDate(m), off = utcOffsetMs, start = Math.floor((t + off) / 864e5) * 864e5 - off;
    return { start, min: (t - start) / 60000, date: new Date(start + off).toISOString().slice(0, 10) };
  }
  function dayAt(x, y, start) {
    const k = `${Math.round(x)},${Math.round(y)},${start}`;
    if (!days.has(k)) { if (days.size > 40) days.clear(); days.set(k, shadeDay(index, x, y, start)); }
    return days.get(k);
  }
  const html = () => `<h3 class="sec">${esc(w('shT'))} ${tag(w, 'calc', 'shade')}</h3>
    <p class="verdict sh-now" id="sh-now"></p><p class="fine" id="sh-by"></p>
    <canvas class="chart sh-strip" id="sh-strip" role="img" aria-label="${esc(w('shT'))}"></canvas>
    <div class="sh-ends"><span id="sh-rise"></span><span id="sh-set"></span></div>
    <p class="fine" id="sh-day"></p>`;

  function update(root, x, y, m) {
    const now = root.querySelector('#sh-now'); if (!now) return null;
    const c = clock(m), v = sunVector(scenarioDate(m)), own = buildingAt(index, x, y);
    const by = root.querySelector('#sh-by'), cv = root.querySelector('#sh-strip'), dayEl = root.querySelector('#sh-day');
    let state;
    if (own >= 0) {
      const B = list[own], L = shadowLength(B.h, v.el);
      state = 'roof'; now.textContent = w('shRoof');
      by.textContent = L === null ? w('shBldNight', { h: B.h, c: w(CLASS_W[heightClass(B.f)]) }) : w('shBld', { h: B.h, c: w(CLASS_W[heightClass(B.f)]), l: Math.round(L) });
      cv.style.display = 'none'; root.querySelector('.sh-ends').style.display = 'none'; dayEl.textContent = '';
      now.dataset.state = state; return { state, h: B.h, cls: heightClass(B.f), len: L };
    }
    const r = inShade(index, x, y, v.az, v.el);
    state = !(v.el > 0) ? 'night' : r.shade ? 'shade' : 'sun';
    now.textContent = w(state === 'night' ? 'shNight' : state === 'shade' ? 'shShade' : 'shSun'); now.dataset.state = state;
    by.textContent = state === 'shade' && r.by >= 0 ? w('shBy', { h: list[r.by].h, c: w(CLASS_W[heightClass(list[r.by].f)]) }) : '';
    const D = dayAt(x, y, c.start);
    // the strip: sunrise at the left, sunset at the right; dark where the spot is in a building's shadow
    cv.style.display = ''; root.querySelector('.sh-ends').style.display = '';
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (D.sunrise !== null) {
      const X = t => (t - D.sunrise) / (D.sunset - D.sunrise) * W;
      g.fillStyle = '#f5c451'; g.fillRect(0, 4, W, H - 8);
      g.fillStyle = '#1d2a44'; for (const [a, b] of D.intervals) g.fillRect(X(a), 4, Math.max(1, X(b) - X(a)), H - 8);
      g.fillStyle = 'rgba(11,18,32,.5)'; for (let t = Math.ceil(D.sunrise / 60) * 60; t < D.sunset; t += 60) g.fillRect(Math.round(X(t)), H - 8, 1, 4);
      if (c.min >= D.sunrise && c.min <= D.sunset) { g.fillStyle = '#fff'; g.fillRect(Math.round(X(c.min)) - 1, 0, 3, H); g.fillStyle = '#0b1220'; g.fillRect(Math.round(X(c.min)), 0, 1, H); }
      root.querySelector('#sh-rise').textContent = hhmm(D.sunrise); root.querySelector('#sh-set').textContent = hhmm(D.sunset);
      const est = D.shadeMinutes > 0 ? Math.round(100 * D.byClass.estimated / D.shadeMinutes) : 0;
      dayEl.textContent = w('shDay', { a: dur(D.shadeMinutes), b: dur(D.sunMinutes), d: dateText(c.date) }) + (D.shadeMinutes > 0 ? ' ' + w('shEst', { p: est }) : '');
    }
    return { state, by: r.by, day: D, min: c.min };
  }
  const evidence = () => ({ kind: 'calc', rows: [[w('evHow'), w('shHow', { n: list.length.toLocaleString('en-US') })], [w('evUnit'), w('shHeights', { a: counts.measured, b: counts.floors, c: counts.surface, d: counts.estimated.toLocaleString('en-US') })]],
    record: { type: 'derived', algorithm_version: 'shade 1', inputs: ['solar position (NOAA simplified equations)', 'Overture Maps buildings 2026-11-18.0'], buildings: list.length, heights: counts, ground: 'flat', left_out: ['trees', 'awnings', 'cloud', 'shade on walls'] } });
  return { html, update, evidence, index, list, counts, clock };
}
