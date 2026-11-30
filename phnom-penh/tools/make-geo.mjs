// Decode Mot Dang's Phnom Penh map files (NaNoBotCo/phnom-penh docs/data/base.js + core.js,
// © OpenStreetMap contributors, ODbL 1.0) into local metres around Chaktomuk.
// Writes data/geo.json. Paths stay paths: water rings are closed (nonzero fill, outer CCW,
// holes CW, per importers/harvest_osm.py); roads and streets are polylines; parks and wats are rings.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { here, D, RAWP } from './city-lib.mjs';
// A city pack (--city <id>) has no Mot Dang map files: water comes from Overture (tools/fetch-water.py), main and secondary
// roads from OpenStreetMap through Overpass (tools/fetch-streets.mjs --roads), and small streets, parks and places of worship
// from the same Overpass file the Phnom Penh edge uses. Phnom Penh without --city is made as before.
const CITY = !!here.id;
const REPO = process.env.PP_REPO || `${process.env.HOME}/Developer/claude code projects/phnom-penh`;
export const ORIGIN = CITY ? here.origin : { lon: 104.93, lat: 11.56 };
export const KX = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180); // m per degree lon
export const KY = 110574;                                         // m per degree lat
const EXT = CITY ? { ...here.extent } : { west: 104.72, south: 11.40, east: 105.05, north: 11.72 }; // Phnom Penh: wider than dem.json for the outer ring; a city: its drawn ground
const blob = b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
function load(name) {
  const b = readFileSync(`${REPO}/docs/data/${name}.js`);
  const s = b.toString('utf8');
  return { obj: JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)), sha: blob(b) };
}
function decode(obj, paths) {
  const [south, west] = obj.box, q = obj.q;
  return paths.map(p => { let x = 0, y = 0; const out = []; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([west + x / q, south + y / q]); } return out; });
}
const inExt = pts => pts.some(([lo, la]) => lo >= EXT.west && lo <= EXT.east && la >= EXT.south && la <= EXT.north);
const toM = pts => pts.flatMap(([lo, la]) => [Math.round((lo - ORIGIN.lon) * KX * 10) / 10, Math.round((la - ORIGIN.lat) * KY * 10) / 10]);
// A city's water and its main and secondary roads, from the raw files the fetch tools wrote (local metres, simplified to 1.5 m).
function cityWaterAndRoads() {
  const dpm = (pts, tol) => {   // Douglas-Peucker on [x, y] pairs
    if (pts.length < 3) return pts;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((bx - ax) * (pts[i][1] - ay) - (by - ay) * (pts[i][0] - ax)) / L; if (d > best) { best = d; idx = i; } }
    return best > tol ? dpm(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dpm(pts.slice(idx), tol)) : [pts[0], pts[pts.length - 1]];
  };
  const m = ([lo, la]) => [(lo - ORIGIN.lon) * KX, (la - ORIGIN.lat) * KY];
  const flat = pts => pts.flatMap(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  const roads = RAWP('roads-wide.json');
  if (existsSync(roads)) {
    let n = 0;
    for (const el of JSON.parse(readFileSync(roads, 'utf8')).elements) {
      const hw = (el.tags || {}).highway || '', pts = (el.geometry || []).filter(Boolean).map(p => [p.lon, p.lat]);
      if (pts.length < 2 || !inExt(pts)) continue;
      const line = dpm(pts.map(m), 1.5);
      if (line.length >= 2) { out[/^(motorway|trunk|primary)/.test(hw) ? 'major' : 'minor'].push(flat(line)); n++; }
    }
    out.source.roads = { from: 'OpenStreetMap through Overpass, tools/fetch-streets.mjs --roads', ways: n, major: 'motorway, trunk, primary and their links', minor: 'secondary, tertiary and their links' };
  }
  const water = RAWP('water.json');
  if (existsSync(water)) {
    const W = JSON.parse(readFileSync(water, 'utf8')); let n = 0;
    for (const f of W.features) {
      const wkt = f.wkt, multi = wkt.startsWith('MULTIPOLYGON');
      const polys = multi ? wkt.slice(wkt.indexOf('(((') + 3, wkt.lastIndexOf(')))')).split(')), ((') : [wkt.slice(wkt.indexOf('((') + 2, wkt.lastIndexOf('))'))];
      for (const poly of polys) poly.split('), (').forEach((r, i) => {
        let ring = r.split(',').map(t => t.trim().split(/\s+/).map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)).map(m);
        if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
        if (ring.length < 3) return;
        let far = 0, fd = -1; ring.forEach((p, k) => { const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (d > fd) { fd = d; far = k; } });
        ring = dpm(ring.slice(0, far + 1), 1.5).slice(0, -1).concat(dpm(ring.slice(far).concat([ring[0]]), 1.5).slice(0, -1));
        let a = 0; for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } a /= 2;
        if (ring.length < 3 || (i === 0 && Math.abs(a) < 300)) return;
        if ((i === 0) !== (a > 0)) ring.reverse();     // outer rings run counter-clockwise, holes clockwise
        out.water.push(flat(ring)); n++;
      });
    }
    out.source.water = { from: 'Overture Maps base theme, water polygons, tools/fetch-water.py', release: W.release, rings: n };
  }
}
const base = CITY ? null : load('base'), core = CITY ? null : load('core');
const out = { origin: ORIGIN, kx: KX, ky: KY, extent: EXT, units: 'metres east (x) and north (y) of origin; flat arrays [x0,y0,x1,y1,...]',
  credit: CITY ? '© OpenStreetMap contributors, ODbL 1.0; water: Overture Maps Foundation (base theme, ODbL)' : '© OpenStreetMap contributors, ODbL 1.0', source: CITY ? { city: here.id } : { repo: 'NaNoBotCo/phnom-penh', base_blob: base.sha, core_blob: core.sha } };
if (!CITY) {
for (const k of ['water', 'major', 'minor']) out[k] = decode(base.obj, base.obj[k]).filter(inExt).map(toM);
for (const k of ['streets', 'parks', 'wats']) out[k] = decode(core.obj, core.obj[k]).filter(inExt).map(toM);
} else {
  Object.assign(out, { water: [], major: [], minor: [], streets: [], parks: [], wats: [] });
  cityWaterAndRoads();
}

// Beyond the centre's box: small streets, parks and places of worship for the rest of the drawn ground (the terrain
// grid), from OpenStreetMap through tools/fetch-streets.mjs. Same 1e-4 degree grid and the same simplification as
// the centre's layer (phnom-penh importers/core_osm.py), cut at the box's edge so that the two sets meet there.
const WIDE = RAWP('streets-wide.json');
if (existsSync(WIDE)) {
  const Q = CITY ? 1e4 : core.obj.q, [cS, cW, cN, cE] = CITY ? [0, 0, 0, 0] : core.obj.box.map(v => v * Q);
  const g = CITY ? here.extent : JSON.parse(readFileSync(new URL('../data/terrain.json', import.meta.url), 'utf8')).grid;
  const G = [g.west * Q, g.south * Q, g.east * Q, g.north * Q], C = CITY ? null : [cW, cS, cE, cN];   // C: the Phnom Penh centre's box, which the wide set leaves out
  // the part of segment a→b inside a box, as [t0, t1] along it, or null
  const inside = (a, b, [x0, y0, x1, y1]) => {
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
      if (p === 0) { if (q < 0) return null; continue; }
      const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return t0 < t1 ? [t0, t1] : null;
  };
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // a polyline as the runs that pass keep(segment) → list of [t0, t1] pieces to keep
  const runs = (pts, pieces) => {
    const out = []; let cur = null;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      for (const [t0, t1] of pieces(a, b)) {
        const p = at(a, b, t0), q = at(a, b, t1);
        if (cur && t0 === 0 && cur[cur.length - 1][0] === p[0] && cur[cur.length - 1][1] === p[1]) cur.push(q); else { cur = [p, q]; out.push(cur); }
        if (t1 < 1) cur = null;
      }
      if (!pieces(a, b).length) cur = null;
    }
    return out;
  };
  const inGrid = (a, b) => { const r = inside(a, b, G); return r ? [r] : []; };
  const offCore = (a, b) => { if (!C) return [[0, 1]]; const r = inside(a, b, C); if (!r) return [[0, 1]]; const o = []; if (r[0] > 1e-9) o.push([0, r[0]]); if (r[1] < 1 - 1e-9) o.push([r[1], 1]); return o; };
  // Douglas-Peucker, as harvest_osm.py's dp()
  const dp = (pts, tol) => {
    if (pts.length < 3) return pts;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((bx - ax) * (pts[i][1] - ay) - (by - ay) * (pts[i][0] - ax)) / L; if (d > best) { best = d; idx = i; } }
    return best > tol ? dp(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dp(pts.slice(idx), tol)) : [pts[0], pts[pts.length - 1]];
  };
  const snap = pts => { const o = []; for (const [x, y] of pts) { const p = [Math.round(x), Math.round(y)]; if (!o.length || o[o.length - 1][0] !== p[0] || o[o.length - 1][1] !== p[1]) o.push(p); } return o; };
  const deg = pts => pts.map(([x, y]) => [x / Q, y / Q]);
  const TOL = 1.5 * 0.7, MIN_AREA = 40 / 4;
  const els = JSON.parse(readFileSync(WIDE, 'utf8')).elements, added = { streets: 0, parks: 0, wats: 0 };
  for (const el of els) {
    const t = el.tags || {}, pts = (el.geometry || []).filter(Boolean).map(p => [p.lon * Q, p.lat * Q]);
    if (t.highway) {
      for (const r1 of runs(pts, inGrid)) for (const r2 of runs(r1, offCore)) {
        const line = snap(dp(r2, TOL));
        if (line.length >= 2) { out.streets.push(toM(deg(line))); added.streets++; }
      }
      continue;
    }
    if (pts.length < 4 || pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) continue;
    let ring = pts.slice(0, -1);
    const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    if (cx < G[0] || cx > G[2] || cy < G[1] || cy > G[3] || (C && cx >= C[0] && cx <= C[2] && cy >= C[1] && cy <= C[3])) continue;
    // a closed ring has no chord to measure from: split it at the point farthest from its first, simplify both halves
    { let far = 0, fd = -1; ring.forEach((p, i) => { const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (d > fd) { fd = d; far = i; } });
      ring = snap(dp(ring.slice(0, far + 1), TOL).slice(0, -1).concat(dp(ring.slice(far).concat([ring[0]]), TOL).slice(0, -1))); }
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } a /= 2;
    if (ring.length < 3 || Math.abs(a) < MIN_AREA) continue;
    if (a < 0) ring.reverse();
    const k = t.leisure === 'park' ? 'parks' : 'wats'; out[k].push(toM(deg(ring))); added[k]++;
  }
  out.source.wide = { from: 'OpenStreetMap through Overpass, tools/fetch-streets.mjs', box: [g.south, g.west, g.north, g.east], centre_box: CITY ? null : core.obj.box, added };
  console.log('beyond the centre box:', JSON.stringify(added));
}
writeFileSync(D('geo.json'), JSON.stringify(out));
console.log('geo', Object.fromEntries(['water', 'major', 'minor', 'streets', 'parks', 'wats'].map(k => [k, out[k].length])), base ? base.sha.slice(0, 8) : '', core ? core.sha.slice(0, 8) : '');
