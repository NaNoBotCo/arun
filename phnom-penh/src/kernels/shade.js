// Shade at a point: which building (if any) stands between a spot on the ground and the sun, at one
// moment and across a day. Pure functions on the decoded building list; no three.js, no DOM.
// Map coordinates are metres, x east and y north. Heights come from the building file, so each
// answer carries the height class of the building that casts it.
import { sunPosition } from '../render/sun.js';
import { site } from './site.js';

const RAD = Math.PI / 180;
export const MAX_RAY = 2500;            // metres: a shadow longer than this is not followed
export const ICT_OFFSET_MIN = 420;      // Phnom Penh's offset, UTC+7 all year; site.offsetMin is the city page's

// The building file: per building u8 corners, u8 height (m), u8 flags, then corners as i16 pairs in half metres.
export function decodeBuildings(buf) {
  const dv = new DataView(buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf), out = [];
  let o = 0;
  while (o < dv.byteLength) {
    const n = dv.getUint8(o), h = dv.getUint8(o + 1), f = dv.getUint8(o + 2); o += 3;
    const xs = new Float32Array(n), ys = new Float32Array(n);
    for (let k = 0; k < n; k++) { xs[k] = dv.getInt16(o, true) / 2; ys[k] = dv.getInt16(o + 2, true) / 2; o += 4; }
    out.push({ n, h, f, xs, ys });
  }
  return out;
}

// How the height was found: bit 0 measured, bit 1 from the floor count, bit 2 from the surface model, else estimated.
export function heightClass(f) { return f & 1 ? 'measured' : f & 2 ? 'floors' : f & 4 ? 'surface' : 'estimated'; }

// The sun as a horizontal unit direction toward it (dx east, dy north) plus its angles in degrees.
export function sunVector(date, lat = site.lat, lon = site.lon) {
  const { elevation, azimuth } = sunPosition(date, lat, lon), a = azimuth * RAD;
  return { az: azimuth, el: elevation, dx: Math.sin(a), dy: Math.cos(a) };
}

// Length of the shadow of something h metres tall on flat ground; null with the sun at or below the horizon.
export function shadowLength(h, elDeg) { return elDeg > 0 ? h / Math.tan(elDeg * RAD) : null; }

// Local midnight of a calendar day in the city (site.offsetMin east of UTC), as UTC milliseconds.
export const dayStartUtc = (year, month, day) => Date.UTC(year, month - 1, day) - site.offsetMin * 60000;

// A uniform grid over the footprints. Each cell lists the buildings whose bounding box touches it and the tallest of them.
export function createShadeIndex(list, cell = 100) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, hmax = 0;
  const box = new Float32Array(list.length * 4);
  for (let b = 0; b < list.length; b++) {
    const B = list[b]; let a = Infinity, c = Infinity, d = -Infinity, e = -Infinity;
    for (let k = 0; k < B.n; k++) { if (B.xs[k] < a) a = B.xs[k]; if (B.xs[k] > d) d = B.xs[k]; if (B.ys[k] < c) c = B.ys[k]; if (B.ys[k] > e) e = B.ys[k]; }
    box.set([a, c, d, e], b * 4);
    if (a < x0) x0 = a; if (c < y0) y0 = c; if (d > x1) x1 = d; if (e > y1) y1 = e; if (B.h > hmax) hmax = B.h;
  }
  if (!list.length) { x0 = y0 = 0; x1 = y1 = 1; }
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const cells = new Array(nx * ny), cellH = new Float32Array(nx * ny);
  for (let b = 0; b < list.length; b++) {
    const i0 = Math.floor((box[b * 4] - x0) / cell), i1 = Math.floor((box[b * 4 + 2] - x0) / cell);
    const j0 = Math.floor((box[b * 4 + 1] - y0) / cell), j1 = Math.floor((box[b * 4 + 3] - y0) / cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * nx + i; (cells[c] ||= []).push(b); if (list[b].h > cellH[c]) cellH[c] = list[b].h;
    }
  }
  return { list, cell, x0, y0, nx, ny, cells, cellH, box, hmax, stamp: new Int32Array(list.length), tick: 0 };
}

// Point in polygon (even-odd).
function contains(B, x, y) {
  let inside = false;
  for (let k = 0, j = B.n - 1; k < B.n; j = k++) {
    const xi = B.xs[k], yi = B.ys[k], xj = B.xs[j], yj = B.ys[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The building whose footprint contains (x, y), or -1.
export function buildingAt(index, x, y) {
  const { cell, x0, y0, nx, ny, cells, list } = index;
  const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell);
  if (i < 0 || j < 0 || i >= nx || j >= ny) return -1;
  const c = cells[j * nx + i]; if (!c) return -1;
  for (const b of c) if (contains(list[b], x, y)) return b;
  return -1;
}

// Distance along the ray (x, y) + s (dx, dy) at which it first enters polygon B; Infinity if it misses.
function entry(B, x, y, dx, dy) {
  let best = Infinity;
  for (let k = 0, j = B.n - 1; k < B.n; j = k++) {
    const ax = B.xs[j], ay = B.ys[j], ex = B.xs[k] - ax, ey = B.ys[k] - ay;
    const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const s = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
    if (s > 1e-6 && u >= 0 && u <= 1 && s < best) best = s;
  }
  return best;
}

// Is the ground point in shade? The ray toward the sun leaves the ground at slope tan(el); it is blocked by
// the building it first meets at distance s when s * tan(el) is below that building's height. Returns the
// nearest blocker. A point under a roof reports inside = true and is shaded by that building.
export function inShade(index, x, y, az, el) {
  const own = buildingAt(index, x, y);
  if (!(el > 0)) return { shade: true, by: own >= 0 ? own : -1, inside: own >= 0 };
  if (own >= 0) return { shade: true, by: own, inside: true };
  const t = Math.tan(el * RAD), a = az * RAD, dx = Math.sin(a), dy = Math.cos(a);
  const { cell, x0, y0, nx, ny, cells, cellH, list } = index;
  const reach = Math.min(MAX_RAY, index.hmax / t);
  const stamp = index.stamp, tick = ++index.tick;
  let bestS = Infinity, by = -1;
  // walk the grid cell by cell along the ray (every cell the ray crosses, in order); a cell entered farther
  // along than the nearest blocker found so far cannot hold a nearer one
  let i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell);
  const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1;
  const ddx = dx !== 0 ? cell / Math.abs(dx) : Infinity, ddy = dy !== 0 ? cell / Math.abs(dy) : Infinity;
  let tx = dx !== 0 ? (dx > 0 ? x0 + (i + 1) * cell - x : x - (x0 + i * cell)) / Math.abs(dx) : Infinity;
  let ty = dy !== 0 ? (dy > 0 ? y0 + (j + 1) * cell - y : y - (y0 + j * cell)) / Math.abs(dy) : Infinity;
  for (let enter = 0; enter <= reach && enter <= bestS;) {
    if (i >= 0 && j >= 0 && i < nx && j < ny) {
      const lst = cells[j * nx + i];
      if (lst) for (const b of lst) {
        if (stamp[b] === tick) continue; stamp[b] = tick;
        const B = list[b]; if (B.h <= 0) continue;
        const s = entry(B, x, y, dx, dy);
        if (s < bestS && s <= MAX_RAY && s * t < B.h) { bestS = s; by = b; }
      }
    } else if ((i < 0 && si < 0) || (i >= nx && si > 0) || (j < 0 && sj < 0) || (j >= ny && sj > 0)) break;   // leaving the grid for good
    if (tx < ty) { enter = tx; tx += ddx; i += si; } else { enter = ty; ty += ddy; j += sj; }
  }
  return by >= 0 ? { shade: true, by, inside: false } : { shade: false, by: -1, inside: false };
}

// Sunrise and sunset of the local day, in minutes since local midnight (elevation crossing 0, linear between minutes).
function sunTimes(dayStartMs, lat, lon) {
  let rise = null, set = null, prev = sunPosition(new Date(dayStartMs), lat, lon).elevation;
  for (let m = 1; m <= 1440; m++) {
    const e = sunPosition(new Date(dayStartMs + m * 60000), lat, lon).elevation;
    if (prev <= 0 && e > 0 && rise === null) rise = m - 1 + (0 - prev) / (e - prev);
    if (prev > 0 && e <= 0 && set === null) set = m - 1 + (prev - 0) / (prev - e);
    prev = e;
  }
  return { sunrise: rise, sunset: set };
}

// One local day at a ground point, sampled every stepMin minutes between sunrise and sunset (each slice is
// judged at its middle). intervals are runs of shade by one building: [fromMin, toMin, by], minutes since local midnight.
export function shadeDay(index, x, y, dayStartUtcMs, stepMin = 5, lat = site.lat, lon = site.lon) {
  const { sunrise, sunset } = sunTimes(dayStartUtcMs, lat, lon);
  const out = { sunrise, sunset, intervals: [], sunMinutes: 0, shadeMinutes: 0, byClass: { measured: 0, floors: 0, surface: 0, estimated: 0 } };
  if (sunrise === null || sunset === null) return out;
  out.sunMinutes = sunset - sunrise;
  for (let a = sunrise; a < sunset - 1e-9; a += stepMin) {
    const b = Math.min(sunset, a + stepMin), mid = (a + b) / 2;
    const v = sunVector(new Date(dayStartUtcMs + mid * 60000), lat, lon);
    const r = inShade(index, x, y, v.az, v.el);
    if (!r.shade) continue;
    const len = b - a; out.shadeMinutes += len; out.byClass[heightClass(index.list[r.by].f)] += len;
    const last = out.intervals[out.intervals.length - 1];
    if (last && last[2] === r.by && Math.abs(last[1] - a) < 1e-9) last[1] = b; else out.intervals.push([a, b, r.by]);
  }
  return out;
}

const xy = p => (Array.isArray(p) ? p : [p.x, p.y]);

// Share (0..1) of a polyline's length in shade at one moment, judged at the middle of each stepM piece.
export function shadeAlong(index, pts, az, el, stepM = 10) {
  let total = 0, shaded = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = xy(pts[k - 1]), [bx, by] = xy(pts[k]), L = Math.hypot(bx - ax, by - ay);
    if (L === 0) continue;
    const n = Math.max(1, Math.round(L / stepM));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      total += L / n; if (inShade(index, ax + (bx - ax) * u, ay + (by - ay) * u, az, el).shade) shaded += L / n;
    }
  }
  return total ? shaded / total : 0;
}

// The polyline's shaded share through the day: one entry per stepMin clock step (on the clock, 0, 15, 30 ...) in daylight.
export function shadeAlongDay(index, pts, dayStartUtcMs, stepMin = 15, lat = site.lat, lon = site.lon) {
  const { sunrise, sunset } = sunTimes(dayStartUtcMs, lat, lon), out = [];
  if (sunrise === null || sunset === null) return out;
  for (let m = Math.ceil(sunrise / stepMin) * stepMin; m <= sunset; m += stepMin) {
    const v = sunVector(new Date(dayStartUtcMs + m * 60000), lat, lon);
    out.push({ min: m, share: shadeAlong(index, pts, v.az, v.el) });
  }
  return out;
}
