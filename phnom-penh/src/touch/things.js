// What a tap lands on, and where each kind of thing leads. A building lists the places inside it (Psar Phnom Penh);
// a street shows its shade through the day; a park, who can walk to it in ten minutes; a pond, where satellites used to
// see water; a place of worship, the lines of today's sunrise and sunset; a traffic light, the speeds through it now;
// a bus line, a ride along it; the sky, the sun's day. Names and places come from per-block files (tools/make-things.mjs)
// fetched when a block is first touched; without them (the one-file copy) the cards show what the page itself can work out.
import * as THREE from 'three';
import { buildingAt, sunVector, shadowLength, heightClass, shadeAlong } from '../kernels/shade.js';
import { city, utcOffsetMs } from './city.js';
import { scenarioDate } from '../render/sun.js';
import { tag } from './evidence.js';

const CLASS_W = { measured: 'hcMeasured', floors: 'hcFloors', surface: 'hcSurface', estimated: 'hcEstimated' };
const pad = n => String(n).padStart(2, '0'), hhmm = min => `${pad(Math.floor(min / 60) % 24)}:${pad(Math.floor(min % 60))}`;
const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0; return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
const inFlat = (f, x, y) => { let c = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if ((f[i + 1] > y) !== (f[j + 1] > y) && x < (f[j] - f[i]) * (y - f[i + 1]) / (f[j + 1] - f[i + 1]) + f[i]) c = !c; return c; };
const areaFlat = f => { let a = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += f[j] * f[i + 1] - f[i] * f[j + 1]; return Math.abs(a) / 2; };
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const PSAR = city.psar ? city.psar.url : null;   // places inside buildings come from Psar Phnom Penh, which covers Phnom Penh only

export function createThings(env) {
  const { world, DATA, w, esc, lang, getM, prep, shadeOf, flow, walkFrom, orbit, cell, base = 'things/' } = env;
  const geo = DATA.geo, INFO = DATA.things || null, TILE = INFO ? INFO.tile : 2200;
  const tiles = new Map();
  const tileOf = (x, y) => {
    const k = Math.floor(x / TILE) + '_' + Math.floor(y / TILE);
    if (!tiles.has(k)) tiles.set(k, !INFO || !INFO.tiles[k] ? Promise.resolve(null) : fetch(base + k + '.json').then(r => (r.ok ? r.json() : null)).catch(() => null));
    return tiles.get(k);
  };
  const nameOf = t => (t ? (lang() === 'km' ? t[2] || t[0] || t[1] : t[1] || t[0] || t[2]) : '');
  // every street segment in a coarse grid, made at the first tap that needs it
  let grid = null;
  const LAYERS = ['major', 'minor', 'streets'];
  function segs() {
    if (grid) return grid; grid = new Map();
    LAYERS.forEach((k, li) => (geo[k] || []).forEach((p, pi) => { for (let i = 0; i + 3 < p.length; i += 2) {
      const x0 = Math.floor(Math.min(p[i], p[i + 2]) / 200), x1 = Math.floor(Math.max(p[i], p[i + 2]) / 200), y0 = Math.floor(Math.min(p[i + 1], p[i + 3]) / 200), y1 = Math.floor(Math.max(p[i + 1], p[i + 3]) / 200);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const key = gx * 100003 + gy; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(li, pi, i); }
    } }));
    return grid;
  }
  function nearestStreet(x, y, R = 16) {
    const G = segs(), gx = Math.floor(x / 200), gy = Math.floor(y / 200); let best = null, bd = R;
    for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) { const a = G.get(ix * 100003 + iy); if (!a) continue;
      for (let k = 0; k < a.length; k += 3) { const p = geo[LAYERS[a[k]]][a[k + 1]], i = a[k + 2], d = segD(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]); if (d < bd) { bd = d; best = { layer: a[k], poly: a[k + 1], seg: i, d }; } } }
    return best;
  }

  // ---------- what is under a tap ----------
  function pick(cx, cy, { busesNear = false, signalsOn = true } = {}) {
    const g = world.pickGround(cx, cy);
    if (!g) return { kind: 'sky' };
    if (signalsOn && DATA.signals) { let bi = -1, bd = 16; DATA.signals.pts.forEach((p, i) => { const d = Math.hypot(p[0] - g.x, p[1] - g.y); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) return { kind: 'signal', i: bi, x: DATA.signals.pts[bi][0], y: DATA.signals.pts[bi][1] }; }
    const sh = shadeOf(), ray = world.pickRay ? world.pickRay(cx, cy) : null;
    if (sh && ray && ray.dy < -0.02) {
      // walk down the line of sight: the first building whose roof is above the line is the one that was touched
      for (let t = Math.max(0, (260 - ray.oy) / ray.dy), t1 = -ray.oy / ray.dy; t <= t1; t += 2) {
        const hgt = ray.oy + ray.dy * t, x = ray.ox + ray.dx * t, y = -(ray.oz + ray.dz * t), b = buildingAt(sh.index, x, y);
        if (b >= 0 && sh.list[b].h >= hgt) return thing('bld', x, y, { b });
      }
    }
    return at(g.x, g.y, { busesNear });
  }
  // the kind of thing at a ground point (also how a link to a card finds its thing again)
  function at(x, y, { busesNear = false, want = null } = {}) {
    const P = prep(), c = P ? cell(x, y) : -1, sh = shadeOf();
    if (sh) { const b = buildingAt(sh.index, x, y); if (b >= 0 && (!want || want === 'bld')) return thing('bld', x, y, { b }); }
    if (c >= 0 && P.t.water[c] === 1 && !want) return { kind: 'river' };
    for (const [kind, key] of [['park', 'parks'], ['wat', 'wats']]) { const i = (geo[key] || []).findIndex(f => inFlat(f, x, y)); if (i >= 0 && (!want || want === kind)) return thing(kind, x, y, { i }); }
    if (c >= 0 && (P.t.water[c] === 2 || (P.t.occ[c] !== 255 && P.t.occ[c] >= 80)) && (!want || want === 'lake')) return thing('lake', x, y, {});
    if (busesNear && DATA.buses && !want) { let br = -1, bd = 14; DATA.buses.routes.forEach((r, ri) => r.lines.forEach(l => { for (let i = 0; i + 3 < l.length; i += 2) { const d = segD(x, y, l[i], l[i + 1], l[i + 2], l[i + 3]); if (d < bd) { bd = d; br = ri; } } })); if (br >= 0) return { kind: 'bus', i: br, x, y }; }
    const s = nearestStreet(x, y, want === 'street' ? 60 : 16);
    if (s && (!want || want === 'street')) return thing('street', x, y, s);
    return { kind: 'place', x, y };
  }
  const thing = (kind, x, y, more) => ({ kind, x: Math.round(x), y: Math.round(y), ...more });

  // ---------- overlays a card draws on the map ----------
  const over = new THREE.Group(); world.scene.add(over);
  let ride = null, flooded = false;
  function leave() { while (over.children.length) { const m = over.children.pop(); m.geometry.dispose(); m.material.dispose(); } ride = null; if (flooded) { world.setFlood(null); flooded = false; } }
  function beam(x, y, az, len, col) {
    const a = az * Math.PI / 180, dx = Math.sin(a), dy = Math.cos(a), nx = dy, ny = -dx, W = 3;
    const P = [x + nx * W, 12, -(y + ny * W), x - nx * W, 12, -(y - ny * W), x + dx * len + nx * 1.5, 12, -(y + dy * len + ny * 1.5), x + dx * len - nx * 1.5, 12, -(y + dy * len - ny * 1.5)];
    const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gm.setIndex([0, 1, 2, 1, 3, 2]);
    const m = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 9; m.frustumCulled = false; over.add(m);
  }

  // the thing a card is about, marked on the map: a building's roof, a stretch of street, the edge of a park
  const mark = (gm, col, op, depth) => { const m = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthTest: depth, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 8; m.frustumCulled = false; m.userData.mark = true; over.add(m); };
  function roof(flat, h) {
    const sh = new THREE.Shape(); for (let i = 0; i < flat.length; i += 2) (i ? sh.lineTo(flat[i], flat[i + 1]) : sh.moveTo(flat[i], flat[i + 1]));
    const gm = new THREE.ShapeGeometry(sh); gm.rotateX(-Math.PI / 2); gm.translate(0, h + 0.5, 0); mark(gm, 0xf5c451, 0.86, true);
  }
  function ribbon(pts, W, col, op) {
    const P = [], I = [];
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue; const nx = (b[1] - a[1]) / L * W / 2, ny = -(b[0] - a[0]) / L * W / 2, k = P.length / 3;
      P.push(a[0] + nx, 1.5, -(a[1] + ny), a[0] - nx, 1.5, -(a[1] - ny), b[0] + nx, 1.5, -(b[1] + ny), b[0] - nx, 1.5, -(b[1] - ny)); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    if (!I.length) return; const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gm.setIndex(I); mark(gm, col, op, false);
  }

  // ---------- the sun's day ----------
  function sunDay(m) {
    const t = +scenarioDate(m), off = utcOffsetMs, start = Math.floor((t + off) / 864e5) * 864e5 - off; let rise = null, set = null, noon = 0, top = -90, prev = sunVector(new Date(start)).el; const curve = [];
    for (let k = 1; k <= 1440; k++) { const v = sunVector(new Date(start + k * 60000)); if (prev <= 0 && v.el > 0 && rise === null) rise = { min: k, az: v.az }; if (prev > 0 && v.el <= 0 && set === null) set = { min: k, az: v.az }; if (v.el > top) { top = v.el; noon = k; } if (k % 10 === 0) curve.push([k, v.el]); prev = v.el; }
    return { start, rise, set, noon, top, curve, now: (t - start) / 60000, date: new Date(start + off).toISOString().slice(0, 10) };
  }

  // ---------- cards ----------
  const dateText = d => new Date(d + 'T00:00:00Z').toLocaleDateString(lang() === 'km' ? 'km-KH' : lang() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const placesHtml = `<h3 class="sec">${esc(w('thHere'))}</h3><div class="list th-pl" id="th-places"><p class="fine">${esc(w('liveWaitAll'))}</p></div><p class="credit" id="th-credit"></p>`;
  function html(s) {
    if (s.kind === 'bld') return `<h2 id="th-title">${esc(w('thBld'))}</h2><div class="sub">${tag(w, 'calc', 'shade')}<span id="th-sub"></span></div><p class="fine" id="th-shadow"></p>${placesHtml}<button class="btn" id="th-roof">${esc(w('thRoof'))}</button>`;
    if (s.kind === 'street') return `<h2 id="th-title">${esc(w(['thMajor', 'thMinor', 'thStreet'][s.layer] || 'thStreet'))}</h2><div class="sub">${tag(w, 'calc', 'shade')}<span id="th-sub">${esc(w(['thMajor', 'thMinor', 'thStreet'][s.layer] || 'thStreet'))}</span></div>
      <h3 class="sec">${esc(w('thShadeT'))}</h3><canvas class="chart th-bars" id="th-shade" role="img" aria-label="${esc(w('thShadeT'))}"></canvas><div class="sh-ends"><span id="th-rise"></span><span id="th-set"></span></div><p class="fine" id="th-shade-n"></p>
      <div id="th-live"></div><button class="btn" id="reach-b">${esc(w('reach'))}</button><div class="fine" id="reach-o"></div>`;
    if (s.kind === 'park') return `<h2 id="th-title">${esc(w('thPark'))}</h2><div class="sub">${tag(w, 'calc', 'calc-reach')}<span id="th-sub"></span></div><p class="verdict" id="th-walk" style="color:var(--paper)"></p><p class="fine">${esc(w('thWalkNote'))}</p>`;
    if (s.kind === 'wat') return `<h2 id="th-title">${esc(w('thWat'))}</h2><div class="sub">${tag(w, 'calc', 'th-sun')}<span id="th-sub"></span></div><div class="list" id="th-sunrows"></div><p class="fine">${esc(w('thSunLines'))}</p>${placesHtml}`;
    if (s.kind === 'lake') return `<h2 id="th-title">${esc(w('thWater'))}</h2><div class="sub">${tag(w, 'satellite', 'sat')}<span id="th-sub"></span></div><p class="verdict" id="th-was" style="color:var(--paper)"></p><p class="fine">${esc(w('thWasNote'))}</p>`;
    if (s.kind === 'signal') return `<h2 id="th-title">${esc(w('thSignal'))}</h2><div class="sub"><span>${esc(w('thSignalN', { n: DATA.signals ? DATA.signals.n : 0 }))}</span></div><div id="th-live"></div><p class="fine" id="th-roads"></p>`;
    if (s.kind === 'bus') { const r = DATA.buses.routes[s.i]; let km = 0; r.lines.forEach(l => { for (let i = 0; i + 3 < l.length; i += 2) km += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); });
      return `<h2 id="th-title">${esc(w('thBus', { r: r.ref || '' }))}</h2><div class="sub"><span>${esc(r.name || '')}</span></div><div class="list"><div><span>${esc(w('thStops'))}</span><b>${DATA.buses.stops.filter(t => t.r.includes(s.i)).length}</b></div><div><span>${esc(w('thLength'))}</span><b>${(km / 1000).toFixed(1)} km</b></div></div><button class="btn" id="th-ride">${esc(w('thRide'))}</button><p class="fine">${esc(w('busNote'))}</p>`; }
    if (s.kind === 'sky') return `<h2 id="th-title">${esc(w('thSun'))}</h2><div class="sub">${tag(w, 'calc', 'th-sun')}<span id="th-sub"></span></div><div class="big"><b id="th-el"></b><span id="th-dir"></span></div><canvas class="chart" id="th-sunc" role="img" aria-label="${esc(w('thSun'))}"></canvas><div class="list" id="th-sunrows"></div><p class="fine" id="th-len"></p>`;
    return '';
  }

  async function places(root, s, poly) {
    const box = root.querySelector('#th-places'); if (!box) return [];
    if (!PSAR) { box.innerHTML = `<p class="fine">${esc(w('thNoPlaces'))}</p>`; return []; }
    const t = await tileOf(s.x, s.y); if (!root.contains(box)) return [];
    if (!t) { box.innerHTML = `<p class="fine">${esc(w('thNoTile'))} <a href="${PSAR}" target="_blank" rel="noopener">Psar Phnom Penh ↗</a></p>`; return []; }
    const inP = p => (poly ? inFlat(poly, p[0], p[1]) : false), near = p => { if (!poly) return Math.hypot(p[0] - s.x, p[1] - s.y); let d = 1e9; for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) d = Math.min(d, segD(p[0], p[1], poly[j], poly[j + 1], poly[i], poly[i + 1])); return d; };
    let list = t.p.filter(inP); if (!list.length) list = t.p.map(p => [p, near(p)]).filter(q => q[1] <= 8).sort((a, b) => a[1] - b[1]).map(q => q[0]);
    const row = p => `<a class="pl" href="${PSAR}#/p/${p[4]}" target="_blank" rel="noopener"><span>${esc(p[2])}</span><small>${esc(p[3] >= 0 && INFO.cats[p[3]] ? INFO.cats[p[3]].replace(/_/g, ' ') : '')} ↗</small></a>`;
    if (list.length) box.innerHTML = list.slice(0, 8).map(row).join('') + (list.length > 8 ? `<p class="fine">${esc(w('thMore', { n: list.length - 8 }))}</p>` : '');
    else { const nx = t.p.map(p => [p, near(p)]).sort((a, b) => a[1] - b[1])[0]; box.innerHTML = `<p class="fine">${esc(w('thNone'))}</p>` + (nx && nx[1] < 150 ? `<p class="fine">${esc(w('thNearest', { m: Math.round(nx[1]) }))}</p>${row(nx[0])}` : ''); }
    root.querySelector('#th-credit').innerHTML = `<a href="${PSAR}" target="_blank" rel="noopener">${esc(w('thPsar'))} ↗</a>`;
    return list;
  }
  const flatOf = B => { const f = []; for (let k = 0; k < B.n; k++) f.push(B.xs[k], B.ys[k]); return f; };

  function mount(root, s, hooks = {}) {
    leave();
    const m = getM(), sh = shadeOf(), set = (sel, t) => { const e = root.querySelector(sel); if (e) e.textContent = t; };
    if (s.kind === 'bld' && sh) {
      const B = sh.list[s.b], poly = flatOf(B), v = sunVector(scenarioDate(m)), L = shadowLength(B.h, v.el);
      set('#th-sub', w('thBldSub', { h: B.h, c: w(CLASS_W[heightClass(B.f)]), f: Math.max(1, Math.round(B.h / 3.3)), a: Math.round(areaFlat(poly)).toLocaleString('en-US') }));
      set('#th-shadow', L === null ? '' : w('thShadowNow', { l: Math.round(L) }));
      roof(poly, B.h);
      places(root, s, poly).then(list => { if (list.length && root.querySelector('#th-title')) set('#th-title', list.length === 1 ? list[0][2] : w('thPlacesN', { n: list.length })); });
      root.querySelector('#th-roof').onclick = () => { world.flyTo({ x: s.x, y: s.y, dist: Math.max(240, B.h * 7), az: world.ctrl.az + 0.5, el: 0.4 }, 1400); if (orbit) orbit(1700); };
    } else if (s.kind === 'street') {
      const p = geo[LAYERS[s.layer]][s.poly], pts = [];
      // the stretch within about 300 m of the tap, along the line
      let i0 = s.seg, i1 = s.seg + 2, a = 0, b = 0; while (i0 > 0 && a < 300) { a += Math.hypot(p[i0] - p[i0 - 2], p[i0 + 1] - p[i0 - 1]); i0 -= 2; } while (i1 + 2 < p.length && b < 300) { b += Math.hypot(p[i1 + 2] - p[i1], p[i1 + 3] - p[i1 + 1]); i1 += 2; }
      for (let i = i0; i <= i1; i += 2) pts.push([p[i], p[i + 1]]);
      ribbon(pts, 7, 0xf5c451, 0.9);
      let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      tileOf(s.x, s.y).then(t => { if (!t || !root.querySelector('#th-title')) return; let bw = null, bd = 25; for (const wy of t.w) { const l = wy[4]; for (let i = 0; i + 3 < l.length; i += 2) { const d = segD(s.x, s.y, l[i], l[i + 1], l[i + 2], l[i + 3]); if (d < bd) { bd = d; bw = wy; } } } if (bw && nameOf(bw)) set('#th-title', nameOf(bw)); });
      set('#th-sub', `${w(['thMajor', 'thMinor', 'thStreet'][s.layer])} · ${w('thStretch', { m: Math.round(len / 10) * 10 })}`);
      if (sh) {
        const D = sunDay(m), cv = root.querySelector('#th-shade'), bars = [];
        for (let t = Math.ceil(D.rise.min / 15) * 15; t <= D.set.min; t += 15) { const v = sunVector(new Date(D.start + t * 60000)); bars.push([t, shadeAlong(sh.index, pts, v.az, v.el, 12)]); }
        const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#f5c451'; c.fillRect(0, 0, W, H);
        const X = t => (t - D.rise.min) / (D.set.min - D.rise.min) * W, bw = Math.max(2, W / bars.length);
        c.fillStyle = '#1d2a44'; for (const [t, sv] of bars) c.fillRect(X(t) - bw / 2, H * (1 - sv), bw + 0.5, H * sv);   // the dark rises with the share in shade
        if (D.now >= D.rise.min && D.now <= D.set.min) { c.fillStyle = '#fff'; c.fillRect(Math.round(X(D.now)) - 1, 0, 3, H); }
        set('#th-rise', hhmm(D.rise.min)); set('#th-set', hhmm(D.set.min));
        const nowB = bars.reduce((q, r) => (Math.abs(r[0] - D.now) < Math.abs(q[0] - D.now) ? r : q), bars[0]), most = bars.filter(r => r[0] > D.rise.min + 90 && r[0] < D.set.min - 90).reduce((q, r) => (r[1] > q[1] ? r : q), [0, -1]);
        set('#th-shade-n', (D.now >= D.rise.min && D.now <= D.set.min ? w('thShadeNow', { p: Math.round(nowB[1] * 100) }) + ' ' : '') + (most[1] >= 0 ? w('thShadeMost', { t: hhmm(most[0]), p: Math.round(most[1] * 100) }) : '') + ' ' + w('thShadeHow'));
      }
      liveNear(root, s.x, s.y, 30);
      if (hooks.reach) root.querySelector('#reach-b').onclick = () => hooks.reach(s.x, s.y);
    } else if (s.kind === 'park') {
      const f = geo.parks[s.i]; set('#th-sub', w('thHa', { a: (areaFlat(f) / 1e4).toFixed(1) }));
      { const ring = []; for (let i = 0; i < f.length; i += 2) ring.push([f[i], f[i + 1]]); ring.push(ring[0]); ribbon(ring, 5, 0xf5c451, 0.9); }
      tileOf(s.x, s.y).then(t => { if (!t || !root.querySelector('#th-title')) return; const n = t.k.map(k => [k, Math.hypot(k[3] - s.x, k[4] - s.y)]).sort((a, b) => a[1] - b[1])[0]; if (n && n[1] < 250 && nameOf(n[0])) set('#th-title', nameOf(n[0])); });
      const r = walkFrom ? walkFrom(s.x, s.y) : null; set('#th-walk', r ? w('thWalk', { n: r.buildings.toLocaleString('en-US'), p: (Math.round(r.people / 100) * 100).toLocaleString('en-US') }) : '');
    } else if (s.kind === 'wat') {
      const D = sunDay(m); tileOf(s.x, s.y).then(t => { if (!t || !root.querySelector('#th-title')) return; const n = t.t.map(k => [k, Math.hypot(k[3] - s.x, k[4] - s.y)]).sort((a, b) => a[1] - b[1])[0]; if (n && n[1] < 250) { if (nameOf(n[0])) set('#th-title', nameOf(n[0])); set('#th-sub', ['buddhist', 'christian', 'muslim'].includes(n[0][5]) ? w('thFaith_' + n[0][5]) : ''); } });
      root.querySelector('#th-sunrows').innerHTML = sunRows(D, false);
      if (D.rise) beam(s.x, s.y, D.rise.az, 520, 0xffd27a); if (D.set) beam(s.x, s.y, D.set.az, 520, 0xff8a4d);
      places(root, s, geo.wats[s.i]);
    } else if (s.kind === 'lake') {
      const P = prep(), c = cell(s.x, s.y), occ = c >= 0 ? P.t.occ[c] : 255; set('#th-sub', occ === 255 ? '' : occ > 0 ? w('thSeen', { p: occ }) : w('thSeen0'));
      const mask = new Uint8Array(P.N); for (let i = 0; i < P.N; i++) mask[i] = P.t.water[i] === 0 && P.t.occ[i] !== 255 && P.t.occ[i] >= 25 ? 1 : 0;
      world.setFlood(mask, true); flooded = true;
      if (hooks.wide) hooks.wide();                                   // step back to the whole city, where the blue shows
      if (sh) { let n = 0; for (const B of sh.list) { const k = cell(B.xs[0], B.ys[0]); if (k >= 0 && mask[k]) n++; } set('#th-was', w('thWas', { n: n.toLocaleString('en-US') })); }
    } else if (s.kind === 'signal') {
      liveNear(root, s.x, s.y, 80, true);
      tileOf(s.x, s.y).then(t => { if (!t || !root.querySelector('#th-roads')) return; const names = []; for (const wy of t.w) { const l = wy[4]; for (let i = 0; i + 3 < l.length; i += 2) if (segD(s.x, s.y, l[i], l[i + 1], l[i + 2], l[i + 3]) < 35) { const n = nameOf(wy); if (n && !names.includes(n)) names.push(n); break; } } set('#th-roads', names.length ? w('thRoads', { r: names.slice(0, 3).join(' · ') }) : ''); });
    } else if (s.kind === 'bus') {
      root.querySelector('#th-ride').onclick = () => startRide(s.i);
    } else if (s.kind === 'sky') update(root, s, m);
  }
  const sunRows = (D, withNoon = true) => [[w('thRise'), D.rise ? `${hhmm(D.rise.min)} · ${Math.round(D.rise.az)}° ${COMPASS[Math.round(D.rise.az / 45) % 8]}` : '·'], ...(withNoon ? [[w('thNoon'), `${hhmm(D.noon)} · ${Math.round(D.top)}°`]] : []), [w('thSet'), D.set ? `${hhmm(D.set.min)} · ${Math.round(D.set.az)}° ${COMPASS[Math.round(D.set.az / 45) % 8]}` : '·'], ...(withNoon && D.rise && D.set ? [[w('thDaylight'), `${Math.floor((D.set.min - D.rise.min) / 60)} h ${Math.round((D.set.min - D.rise.min) % 60)} min`]] : [])].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');

  // the speeds Mapbox gave on stretches near a point, when traffic has been asked for; else a button that asks
  function liveNear(root, x, y, R, button) {
    const box = root.querySelector('#th-live'), F = flow(); if (!box) return;
    if (!F || !F.on) { box.innerHTML = ''; return; }
    const sp = []; for (const r of F.routes || []) { let sum = 0, n = 0; for (let i = 0; i < r.dist.length; i++) if (!r.dup[i] && r.speed[i] !== null && segD(x, y, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < R) { sum += r.speed[i] * 3.6; n++; } if (n) sp.push(Math.round(sum / n)); }
    box.innerHTML = sp.length ? `<h3 class="sec">${esc(w('thSpeedT'))} ${tag(w, 'measured', 'flow')}</h3><div class="big"><b style="font-size:30px">${sp.join(' · ')}</b><span>km/h</span></div>` : (button ? `<button class="btn" id="th-ask">${esc(w('flowB'))}</button>` : '');
    const b = root.querySelector('#th-ask'); if (b && env.askFlow) b.onclick = () => { b.disabled = true; env.askFlow().then(() => liveNear(root, x, y, R, button)); };
  }

  function update(root, s, m) {
    if (s.kind !== 'sky' || !root.querySelector('#th-el')) return;
    const D = sunDay(m), v = sunVector(scenarioDate(m)), L = shadowLength(1, v.el), set = (sel, t) => { root.querySelector(sel).textContent = t; };
    set('#th-sub', dateText(D.date)); set('#th-el', v.el > 0 ? `${Math.round(v.el)}°` : w('shNight')); root.querySelector('#th-el').style.fontSize = v.el > 0 ? '' : '28px'; set('#th-dir', v.el > 0 ? `${w('thAbove')} · ${COMPASS[Math.round(v.az / 45) % 8]}` : '');
    root.querySelector('#th-sunrows').innerHTML = sunRows(D);
    set('#th-len', L === null ? '' : w('thOneMetre', { l: L < 10 ? L.toFixed(1) : Math.round(L) }));
    const cv = root.querySelector('#th-sunc'), dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const X = t => t / 1440 * W, Y = e => H * 0.72 - e / 90 * H * 0.66;
    c.fillStyle = 'rgba(245,196,81,.16)'; c.beginPath(); c.moveTo(0, Y(0)); for (const [t, e] of D.curve) c.lineTo(X(t), Y(Math.max(0, e))); c.lineTo(W, Y(0)); c.closePath(); c.fill();
    c.strokeStyle = '#f5c451'; c.lineWidth = 2; c.beginPath(); D.curve.forEach(([t, e], i) => (i ? c.lineTo(X(t), Y(e)) : c.moveTo(X(t), Y(e)))); c.stroke();
    c.strokeStyle = 'rgba(244,241,234,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(W, Y(0)); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(X(D.now), Y(v.el), 6, 0, 6.3); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 2; c.stroke();
    c.font = '10px Kantumruy Pro, Noto Sans Thai, system-ui'; c.fillStyle = 'rgba(183,192,207,.9)'; c.textBaseline = 'bottom'; for (const h of [6, 12, 18]) c.fillText(pad(h) + ':00', X(h * 60) - 12, H - 1);
  }

  // ---------- a ride along a bus line ----------
  function startRide(ri) {
    const lines = DATA.buses.routes[ri].lines.map(l => { const a = []; for (let i = 0; i + 1 < l.length; i += 2) a.push([l[i], l[i + 1]]); return a; }).filter(a => a.length > 1);
    if (!lines.length) return;
    // join the pieces end to end, nearest end first
    const path = lines.shift().slice();
    while (lines.length) { const e = path[path.length - 1]; let bi = 0, bd = Infinity, rev = false; lines.forEach((l, i) => { const d0 = Math.hypot(l[0][0] - e[0], l[0][1] - e[1]), d1 = Math.hypot(l[l.length - 1][0] - e[0], l[l.length - 1][1] - e[1]); if (d0 < bd) { bd = d0; bi = i; rev = false; } if (d1 < bd) { bd = d1; bi = i; rev = true; } }); const l = lines.splice(bi, 1)[0]; if (bd > 1500) break; path.push(...(rev ? l.reverse() : l)); }
    const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    ride = { path, cum, s: 0, L: cum[cum.length - 1], az: world.ctrl.az };
    world.flyTo({ x: path[0][0], y: path[0][1], dist: 900, az: world.ctrl.az, el: 0.5 }, 900);
  }
  function frame(dt) {
    if (!ride || world.ctrl.anim) return;
    ride.s += dt * Math.min(170, Math.max(110, ride.L / 40));            // a short line in about forty seconds; a long one no faster than the eye can follow
    if (ride.s >= ride.L) { ride = null; return; }
    let i = 1; while (i < ride.cum.length - 1 && ride.cum[i] < ride.s) i++;
    const f = (ride.s - ride.cum[i - 1]) / Math.max(1e-6, ride.cum[i] - ride.cum[i - 1]), a = ride.path[i - 1], b = ride.path[i], c = world.ctrl;
    c.target.x = a[0] + (b[0] - a[0]) * f; c.target.z = -(a[1] + (b[1] - a[1]) * f);
    const want = Math.atan2(b[0] - a[0], b[1] - a[1]); let d = want - ride.az; d = Math.atan2(Math.sin(d), Math.cos(d)); ride.az += d * Math.min(1, dt * 1.5); c.az = ride.az;
  }
  const evidence = id => (id === 'th-sun' ? { kind: 'calc', rows: [[w('evHow'), w('thSunHow')]], record: { type: 'derived', algorithm_version: 'solar position, NOAA simplified equations', place: 'Phnom Penh 11.5627 N 104.9349 E', left_out: ['refraction near the horizon', 'hills and buildings on the horizon'] } } : null);
  return { pick, at, html, mount, update, leave, frame, evidence, stopRide() { ride = null; }, get riding() { return !!ride; } };
}
