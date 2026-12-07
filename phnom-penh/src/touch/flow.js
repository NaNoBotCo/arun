// Traffic as Mapbox measures it now, on the roads between the street corners: asked when the page is first seen, every 15 minutes while it is open and seen, and when a person taps; two requests each way
// (Mapbox Directions, driving-traffic, up to 25 points a request), each stretch with its speed and congestion level.
// Drawn as a thin line coloured by congestion and as dots that travel at the measured speed, LAPSE times faster than life.
// A dot is one slice of travel time, so dots sit close together where traffic is slow and far apart where it is fast.
// The answer lives in memory for this visit (Mapbox Product Terms 1.9, 2.10.1); the card carries the credit (1.4).
import * as THREE from 'three';
import { CONG } from './drive.js';

export const LAPSE = 12;          // times faster than life
const HEADWAY = 18;               // seconds of travel between two dots (10 until 7 Dec: fewer dots to draw, Wai Tun's review)
const SIDE = 5;                   // metres to the right of the road's line: Cambodia drives on the right

// The corners in an order that hops to the nearest one not yet visited, starting from the northernmost.
export function tour(pts) {
  const left = pts.map((p, i) => i); let cur = left.reduce((a, i) => (pts[i].y > pts[a].y ? i : a), left[0]);
  const out = [cur]; left.splice(left.indexOf(cur), 1);
  while (left.length) { let b = 0, bd = Infinity; left.forEach((i, k) => { const d = Math.hypot(pts[i].x - pts[cur].x, pts[i].y - pts[cur].y); if (d < bd) { bd = d; b = k; } }); cur = left.splice(b, 1)[0]; out.push(cur); }
  return out;
}
// runs of at most `max` points, each starting where the one before ended
export function chunks(order, max = 25) { const out = []; for (let i = 0; i < order.length - 1; i += max - 1) out.push(order.slice(i, i + max)); return out; }

// One Directions reply → { pts: [[x, y]], speed[], cong[], dur[], dist[], legs: [{ km, min, usualMin }] } or null when it is not a route.
export function readRoute(js, toLocal) {
  const rt = js && js.code === 'Ok' && js.routes && js.routes[0];
  if (!rt || !rt.geometry || !Array.isArray(rt.geometry.coordinates) || rt.geometry.coordinates.length < 2) return null;
  const pts = rt.geometry.coordinates.map(([lon, lat]) => { const p = toLocal(lon, lat); return [p.x, p.y]; });
  const speed = [], cong = [], dur = [], dist = [], legs = [];
  for (const l of rt.legs || []) {
    const a = l.annotation || {};
    for (let i = 0; i < (a.distance || []).length; i++) { dist.push(a.distance[i]); dur.push(a.duration ? a.duration[i] : null); speed.push(a.speed ? a.speed[i] : null); cong.push(a.congestion ? a.congestion[i] : 'unknown'); }
    legs.push({ km: l.distance / 1000, min: l.duration / 60, usualMin: Number.isFinite(l.duration_typical) ? l.duration_typical / 60 : null });
  }
  if (dist.length !== pts.length - 1) return null;                 // the stretches do not line up with the line: not used
  return { pts, speed, cong, dur, dist, legs };
}

// Totals over routes: kilometres, minutes now and usual, mean speed, share of length at each congestion level.
export function summary(routes) {
  let m = 0, s = 0, usual = 0, usualOk = true; const share = {};
  for (const r of routes) {
    for (let i = 0; i < r.dist.length; i++) { m += r.dist[i]; s += r.dur[i] ?? (r.speed[i] > 0 ? r.dist[i] / r.speed[i] : 0); share[r.cong[i]] = (share[r.cong[i]] || 0) + r.dist[i]; }
    for (const l of r.legs) { if (l.usualMin === null) usualOk = false; else usual += l.usualMin * 60; }
  }
  for (const k in share) share[k] /= m || 1;
  return { km: m / 1000, min: s / 60, usualMin: usualOk && usual > 0 ? usual / 60 : null, kmh: s > 0 ? m / s * 3.6 : null, share };
}

export function createFlow(world, geo, token) {
  const toLocal = (lon, lat) => ({ x: (lon - geo.origin.lon) * geo.kx, y: (lat - geo.origin.lat) * geo.ky });
  const toLL = (x, y) => [geo.origin.lon + x / geo.kx, geo.origin.lat + y / geo.ky];
  // the line
  const U = { uW: { value: 6 } };
  const lineMat = k => new THREE.ShaderMaterial({ uniforms: { uW: U.uW, uK: { value: k } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'attribute vec2 side; attribute vec3 col; varying vec3 vC; uniform float uW, uK; void main(){ vC = col; vec3 p = position; p.xz += side * uW * uK; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(${k > 1 ? 'vec3(0.03,0.05,0.09), 0.7' : 'vC, 0.9'}); }` });
  const lg = new THREE.BufferGeometry(), edge = new THREE.Mesh(lg, lineMat(1.9)), line = new THREE.Mesh(lg, lineMat(1));
  edge.renderOrder = 5; line.renderOrder = 6;
  // the dots
  const MAXP = 9000, pos = new Float32Array(MAXP * 3), pcol = new Float32Array(MAXP * 4), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('pcol', new THREE.BufferAttribute(pcol, 4));
  const dots = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uPx: { value: world.renderer.getPixelRatio() } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'attribute vec4 pcol; varying vec4 vC; uniform float uPx; void main(){ vC = pcol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = 3.4 * uPx * clamp(6000.0 / -mv.z, 0.8, 2.6); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(d < 0.36 ? vC.rgb * 1.15 : vec3(0.03, 0.05, 0.09), vC.a * (d < 0.36 ? 1.0 : 0.7)); }' }));
  dots.renderOrder = 7;
  for (const m of [edge, line, dots]) { m.frustumCulled = false; m.visible = false; world.scene.add(m); }
  let R = [], P = [], clock = 0, busy = false, at = 0, ctl = null;

  function build(routes) {
    R = routes; P = [];
    const LP = [], LS = [], LC = [], LI = [], seen = new Set();
    for (const r of R) {
      const n = r.dist.length; r.T = new Float32Array(n + 1); r.dup = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const d = r.dur[i] ?? (r.speed[i] > 0 ? r.dist[i] / r.speed[i] : r.dist[i] / 5);
        r.T[i + 1] = r.T[i] + Math.max(0.05, d);
        // a stretch already covered in the same direction by an earlier request is drawn and counted once
        const k = `${Math.round(r.pts[i][0])},${Math.round(r.pts[i][1])}>${Math.round(r.pts[i + 1][0])},${Math.round(r.pts[i + 1][1])}`;
        if (seen.has(k)) { r.dup[i] = 1; continue; } seen.add(k);
        const [ax, ay] = r.pts[i], [bx, by] = r.pts[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy); if (L < 0.5) continue;
        const rx = dy / L, ry = -dx / L, ox = rx * SIDE, oy = ry * SIDE, c = new THREE.Color(CONG[r.cong[i]] || CONG.unknown), v = LP.length / 3;
        for (const [px, py] of [[ax, ay], [bx, by]]) for (const s of [1, -1]) { LP.push(px + ox, 9, -(py + oy)); LS.push(rx * s, -ry * s); LC.push(c.r, c.g, c.b); }
        LI.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
      const total = r.T[n], count = Math.max(1, Math.floor(total / HEADWAY));
      for (let k = 0; k < count && P.length < MAXP; k++) P.push({ r, phase: k * total / count });
    }
    lg.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); lg.setAttribute('side', new THREE.Float32BufferAttribute(LS, 2)); lg.setAttribute('col', new THREE.Float32BufferAttribute(LC, 3)); lg.setIndex(LI);
    pg.setDrawRange(0, P.length); edge.visible = line.visible = dots.visible = P.length > 0;
  }

  async function one(order) {
    const coords = order.map(p => { const [lo, la] = toLL(p.x, p.y); return `${lo.toFixed(5)},${la.toFixed(5)}`; }).join(';');
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}?annotations=congestion,speed,distance,duration&overview=full&geometries=geojson&access_token=${encodeURIComponent(token)}`;
    let r; try { r = await fetch(url, { signal: ctl.signal, cache: 'no-store', referrerPolicy: 'origin' }); } catch { throw { why: navigator.onLine ? 'fail' : 'offline' }; }
    if (r.status === 429) throw { why: 'limit' };
    const js = await r.json().catch(() => null), route = r.ok ? readRoute(js, toLocal) : null;
    if (!route) throw { why: 'fail' };
    return route;
  }

  return {
    get on() { return !!token; }, get busy() { return busy; }, get shown() { return dots.visible; }, get at() { return at; }, get routes() { return R; },
    // corners: [{ x, y, name }]; resolves { at, sum, legs: [{ from, to, km, min, usualMin, kmh }] } or rejects with { why }
    // whole: put nothing on the map until every answer is in (a refresh, so the roads already drawn stay until then)
    async ask(corners, { whole = false } = {}) {
      if (!token) throw { why: 'off' };
      if (busy) throw { why: 'busy' };
      if (!navigator.onLine) throw { why: 'offline' };
      busy = true; ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
      try {
        const order = tour(corners), runs = chunks(order, 25), routes = [], legs = [];
        for (const dir of [1, -1]) for (const run of runs) {
          const seq = dir > 0 ? run : run.slice().reverse(), rt = await one(seq.map(i => corners[i]));
          routes.push(rt);
          rt.legs.forEach((l, k) => legs.push({ from: seq[k], to: seq[k + 1], km: l.km, min: l.min, usualMin: l.usualMin, kmh: l.min > 0 ? l.km / (l.min / 60) : null }));
          if (!whole) build(routes.slice());                          // what has arrived is shown while the rest is asked for
        }
        if (whole) build(routes);
        at = Date.now();
        return { at, sum: summary(routes), legs };
      } finally { clearTimeout(t); busy = false; ctl = null; }
    },
    clear() { if (ctl) ctl.abort(); R = []; P = []; at = 0; edge.visible = line.visible = dots.visible = false; },
    show(v) { const on = v && P.length > 0; edge.visible = line.visible = dots.visible = on; },
    frame(dt, dist, cam) {
      if (!dots.visible) return;
      const H = cam.view && cam.view.enabled ? cam.view.fullHeight : innerHeight;
      U.uW.value = 1.6 * 2 * dist * Math.tan(cam.fov * Math.PI / 360) / H;
      clock += dt * LAPSE;
      for (let i = 0; i < P.length; i++) {
        const { r, phase } = P[i], T = r.T, n = T.length - 1, tau = (phase + clock) % T[n];
        let lo = 0, hi = n; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (T[m] <= tau) lo = m; else hi = m; }
        const f = (tau - T[lo]) / (T[lo + 1] - T[lo]), [ax, ay] = r.pts[lo], [bx, by] = r.pts[lo + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
        pos[i * 3] = ax + dx * f + dy / L * SIDE; pos[i * 3 + 1] = 10; pos[i * 3 + 2] = -(ay + dy * f - dx / L * SIDE);
        const c = CONG_RGB[r.cong[lo]] || CONG_RGB.unknown; pcol[i * 4] = c[0]; pcol[i * 4 + 1] = c[1]; pcol[i * 4 + 2] = c[2]; pcol[i * 4 + 3] = r.dup[lo] ? 0 : 1;
      }
      pg.attributes.position.needsUpdate = true; pg.attributes.pcol.needsUpdate = true;
    },
    feedback(x, y, zoom = 13) { const [lon, lat] = toLL(x, y); return `https://apps.mapbox.com/feedback/#/${lon.toFixed(5)}/${lat.toFixed(5)}/${zoom}`; },
  };
}
const CONG_RGB = Object.fromEntries(Object.entries(CONG).map(([k, v]) => { const c = new THREE.Color(v); return [k, [c.r, c.g, c.b]]; }));
