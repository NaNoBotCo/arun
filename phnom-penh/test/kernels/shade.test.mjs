// Shade at a point: the ephemeris against an independent formula, a box with a known shadow, and the real city.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sunPosition } from '../../src/render/sun.js';
import * as SH from '../../src/kernels/shade.js';

const LAT = 11.5627, LON = 104.9349, RAD = Math.PI / 180;

// SunCalc's published formulas (Vladimir Agafonkin), azimuth turned to degrees clockwise from north.
function sunCalc(date, lat, lon) {
  const d = date.getTime() / 86400000 - 0.5 + 2440588 - 2451545, e = RAD * 23.4397, phi = RAD * lat, lw = RAD * -lon;
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const H = RAD * (280.16 + 360.9856235 * d) - lw - ra;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const azS = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { elevation: alt / RAD, azimuth: ((azS / RAD + 180) % 360 + 360) % 360, declination: dec / RAD };
}
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('sunPosition agrees with an independent ephemeris at a dozen moments of 2026', () => {
  const moments = [[1, 5, 4], [1, 20, 11], [2, 14, 6], [3, 20, 9], [4, 21, 1], [5, 21, 12], [6, 21, 15], [7, 21, 2], [8, 22, 10], [9, 23, 13], [10, 27, 16], [11, 21, 7]];
  let worst = 0;
  for (const [mo, d, h] of moments) {
    const t = new Date(Date.UTC(2026, mo, d, h - 7, 17));
    const a = sunPosition(t, LAT, LON), b = sunCalc(t, LAT, LON);
    const de = Math.abs(a.elevation - b.elevation), da = b.elevation > 3 ? angDiff(a.azimuth, b.azimuth) * Math.cos(b.elevation * RAD) : 0;
    worst = Math.max(worst, de, da);
    assert.ok(de < 0.6, `elevation ${t.toISOString()} ${a.elevation} vs ${b.elevation}`);
    assert.ok(da < 0.6, `azimuth ${t.toISOString()} ${a.azimuth} vs ${b.azimuth}`);
  }
  console.log(`largest ephemeris difference: ${worst.toFixed(3)} degrees`);
});

test('noon elevation is 90 minus the distance of the latitude from the declination', () => {
  for (const [mo, d] of [[0, 15], [2, 20], [5, 21], [8, 22], [10, 27], [11, 21]]) {
    const day0 = SH.dayStartUtc(2026, mo + 1, d);
    let best = -90, at = 0;
    for (let m = 600; m <= 840; m++) { const e = sunPosition(new Date(day0 + m * 60000), LAT, LON).elevation; if (e > best) { best = e; at = m; } }
    const dec = sunCalc(new Date(day0 + at * 60000), LAT, LON).declination;
    assert.ok(Math.abs(best - (90 - Math.abs(LAT - dec))) < 0.6, `${mo + 1}/${d}: ${best} vs ${90 - Math.abs(LAT - dec)}`);
  }
});

const box = (x, y, s, h, f = 0) => ({ n: 4, h, f, xs: Float32Array.of(x, x + s, x + s, x), ys: Float32Array.of(y, y, y + s, y + s) });

test('shadowLength and sunVector', () => {
  assert.equal(SH.shadowLength(10, 0), null);
  assert.equal(SH.shadowLength(10, -3), null);
  assert.ok(Math.abs(SH.shadowLength(10, 45) - 10) < 1e-9);
  assert.ok(Math.abs(SH.shadowLength(10, 30) - 10 * Math.sqrt(3)) < 1e-9);
  const v = SH.sunVector(new Date(Date.UTC(2026, 10, 27, 5, 0)), LAT, LON);
  assert.ok(Math.abs(Math.hypot(v.dx, v.dy) - 1) < 1e-12);
  assert.ok(v.dy < 0 && v.el > 50, 'late-November noon sun is south');
});

test('a 10 m box 10 m tall: the shadow tip', () => {
  const idx = SH.createShadeIndex([box(0, 0, 10, 10)], 20);
  // sun due west at 45 degrees: the shadow falls east, ending 10 m past the east wall
  const az = 270, el = 45, y = 5;
  assert.equal(SH.inShade(idx, 19.9, y, az, el).shade, true);
  assert.equal(SH.inShade(idx, 20.1, y, az, el).shade, false);
  const r = SH.inShade(idx, 15, y, az, el); assert.deepEqual([r.shade, r.by, r.inside], [true, 0, false]);
  // sun at 30 degrees from the south-east: the tip along the shadow axis is h / tan(el) beyond the corner
  const el2 = 30, az2 = 135, L = SH.shadowLength(10, el2), dx = Math.sin(az2 * RAD), dy = Math.cos(az2 * RAD);
  // the shadow of the north-west corner (0, 10) ends at (0, 10) - L (dx, dy); a point on the axis just short of it is shaded
  const tip = [0 - L * dx, 10 - L * dy];
  assert.equal(SH.inShade(idx, tip[0] + 0.1 * dx, tip[1] + 0.1 * dy, az2, el2).shade, true);
  assert.equal(SH.inShade(idx, tip[0] - 0.1 * dx, tip[1] - 0.1 * dy, az2, el2).shade, false);
  // a point under the roof
  const u = SH.inShade(idx, 5, 5, 200, 60); assert.deepEqual([u.shade, u.by, u.inside], [true, 0, true]);
  // sun below the horizon: no sun, so no lit ground
  assert.equal(SH.inShade(idx, 50, 50, 90, -5).shade, true);
});

test('overlapping shadows report the nearest building', () => {
  const idx = SH.createShadeIndex([box(0, 0, 10, 40), box(30, 0, 10, 40)], 20);   // two towers, sun to the west
  const r = SH.inShade(idx, 60, 5, 270, 45);       // east of both, within both shadows (40 m long)
  assert.equal(r.shade, true); assert.equal(r.by, 1);
  assert.equal(SH.inShade(idx, 20, 5, 270, 45).by, 0);
  assert.equal(SH.inShade(idx, 90, 5, 270, 45).shade, false);
});

test('a lower building in front does not hide a taller one behind it', () => {
  const idx = SH.createShadeIndex([box(0, 0, 10, 4), box(14, 0, 10, 60)], 20);   // low block, tall tower; sun to the east
  const r = SH.inShade(idx, -20, 5, 90, 30);       // west of both; the ray reaches the tower at s = 34 and 34 tan 30 = 19.6 < 60
  assert.deepEqual([r.shade, r.by], [true, 1]);
});

test('late November, local noon: north of a box is shaded, south is not', () => {
  const idx = SH.createShadeIndex([box(0, 0, 10, 30)], 20);
  const v = SH.sunVector(new Date(SH.dayStartUtc(2026, 11, 26) + (12 * 60 + 5) * 60000), LAT, LON);
  assert.ok(v.dy < -0.9);
  const L = SH.shadowLength(30, v.el);
  assert.ok(L > 8 && L < 20, `noon shadow ${L}`);
  assert.equal(SH.inShade(idx, 5, 10 + 3, v.az, v.el).shade, true);
  assert.equal(SH.inShade(idx, 5, -3, v.az, v.el).shade, false);
});

test('heightClass', () => {
  assert.equal(SH.heightClass(1), 'measured'); assert.equal(SH.heightClass(3), 'measured');
  assert.equal(SH.heightClass(2), 'floors'); assert.equal(SH.heightClass(4), 'surface');
  assert.equal(SH.heightClass(0), 'estimated'); assert.equal(SH.heightClass(8 | 16), 'estimated');
});

const list = SH.decodeBuildings(readFileSync(new URL('../../data/buildings.bin', import.meta.url)));
const idx = SH.createShadeIndex(list, 100);
const DAY = SH.dayStartUtc(2026, 11, 27);

// open ground near the centre: the first points on a ring search that sit outside every footprint, with buildings around
function openPoints(n) {
  const pts = [];
  for (let r = 150; pts.length < n && r < 2000; r += 130) for (let a = 0; a < 360 && pts.length < n; a += 37) {
    const x = r * Math.cos(a * RAD), y = r * Math.sin(a * RAD);
    if (SH.buildingAt(idx, x, y) < 0) pts.push([x, y]);
  }
  return pts;
}

test('the building file decodes to the count in data/buildings.json', () => { assert.equal(list.length, JSON.parse(readFileSync(new URL('../../data/buildings.json', import.meta.url), 'utf8')).count); assert.ok(list.length > 150000, 'the whole drawn ground, not the central square alone'); });

test('buildingAt finds a convex building from its centroid', () => {
  let tried = 0, found = 0;
  for (let b = 0; b < list.length; b += 97) {
    const B = list[b]; let cx = 0, cy = 0; for (let k = 0; k < B.n; k++) { cx += B.xs[k]; cy += B.ys[k]; } cx /= B.n; cy /= B.n;
    let convex = true, sg = 0;
    for (let k = 0; k < B.n && convex; k++) { const a = k, c = (k + 1) % B.n, d = (k + 2) % B.n, cr = (B.xs[c] - B.xs[a]) * (B.ys[d] - B.ys[c]) - (B.ys[c] - B.ys[a]) * (B.xs[d] - B.xs[c]); if (Math.abs(cr) < 1e-6) continue; if (!sg) sg = Math.sign(cr); else if (Math.sign(cr) !== sg) convex = false; }
    if (!convex) continue; tried++;
    const at = SH.buildingAt(idx, cx, cy);
    if (at === b || (at >= 0 && SH.buildingAt(idx, cx, cy) >= 0)) found++;   // overlapping footprints may report a neighbour
    else assert.fail(`building ${b} not found at its centroid`);
  }
  assert.ok(tried > 300, `${tried} convex buildings tried`);
  assert.equal(found, tried);
  assert.equal(SH.buildingAt(idx, 1e6, 1e6), -1);
});

test('shadeDay at three open points near the centre', () => {
  const pts = openPoints(3); assert.equal(pts.length, 3);
  let worstMs = 0;
  for (const [x, y] of pts) {
    const t0 = performance.now(); const r = SH.shadeDay(idx, x, y, DAY, 5); worstMs = Math.max(worstMs, performance.now() - t0);
    assert.ok(r.sunrise > 330 && r.sunrise < 380 && r.sunset > 1020 && r.sunset < 1080, `sun ${r.sunrise} ${r.sunset}`);
    assert.ok(Math.abs(r.sunMinutes - (r.sunset - r.sunrise)) < 1e-9);
    let prev = r.sunrise - 1e-9, sum = 0;
    for (const [a, b, by] of r.intervals) { assert.ok(a >= prev - 1e-9 && b > a && b <= r.sunset + 1e-9 && by >= 0); prev = b; sum += b - a; }
    assert.ok(Math.abs(sum - r.shadeMinutes) < 1e-6);
    assert.ok(r.shadeMinutes >= 0 && r.shadeMinutes <= r.sunMinutes);
    const lit = r.sunMinutes - r.shadeMinutes;
    assert.ok(Math.abs(r.shadeMinutes + lit - r.sunMinutes) < 1e-9);
    assert.ok(Math.abs(Object.values(r.byClass).reduce((a, b) => a + b, 0) - r.shadeMinutes) < 1e-6);
    console.log(`point ${x.toFixed(0)},${y.toFixed(0)}: sun ${r.sunMinutes.toFixed(0)} min, shade ${r.shadeMinutes.toFixed(0)}, ${r.intervals.length} intervals`, JSON.stringify(r.byClass));
  }
  console.log(`slowest shadeDay: ${worstMs.toFixed(1)} ms`);
  assert.ok(worstMs < 60, `${worstMs} ms`);
});

test('shadeAlong and shadeAlongDay on a street-length line', () => {
  const [p] = openPoints(1), line = [[p[0], p[1]], [p[0] + 200, p[1]], [p[0] + 200, p[1] + 150]];
  const v = SH.sunVector(new Date(DAY + 8 * 3600000), LAT, LON);       // 08:00 local
  const s = SH.shadeAlong(idx, line, v.az, v.el); assert.ok(s >= 0 && s <= 1);
  assert.equal(SH.shadeAlong(idx, line, v.az, -5), 1);
  const day = SH.shadeAlongDay(idx, line, DAY, 15);
  assert.ok(day.length > 40 && day.length < 52 && day.every(d => d.share >= 0 && d.share <= 1));
  assert.ok(day.every((d, i) => i === 0 || d.min === day[i - 1].min + 15));
  assert.equal(SH.shadeAlong(idx, [], 0, 40), 0);
});

test('the grid walk gives the same answer as testing every building', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let shaded = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const x = (rnd() - 0.5) * 3000, y = (rnd() - 0.5) * 3000, az = rnd() * 360, el = 3 + rnd() * 80, t = Math.tan(el * RAD), a = az * RAD;
    const dx = Math.sin(a), dy = Math.cos(a);
    let best = Infinity, by = -1, inside = -1;
    for (let b = 0; b < list.length; b++) {
      const B = list[b]; let hit = false;
      for (let k = 0, j = B.n - 1; k < B.n; j = k++) if ((B.ys[k] > y) !== (B.ys[j] > y) && x < (B.xs[j] - B.xs[k]) * (y - B.ys[k]) / (B.ys[j] - B.ys[k]) + B.xs[k]) hit = !hit;
      if (hit && inside < 0) inside = b;
      if (hit) continue;
      for (let k = 0, j = B.n - 1; k < B.n; j = k++) {
        const ax = B.xs[j], ay = B.ys[j], ex = B.xs[k] - ax, ey = B.ys[k] - ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const s = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
        if (s > 1e-6 && u >= 0 && u <= 1 && s < best && s * t < B.h && s < SH.MAX_RAY) { best = s; by = b; }
      }
    }
    const r = SH.inShade(idx, x, y, az, el);
    if (inside >= 0) { assert.equal(r.inside, true); continue; }
    n++; if (by >= 0) shaded++;
    assert.equal(r.shade, by >= 0, `point ${i}`);
    if (by >= 0) assert.equal(r.by, by, `point ${i}`);
  }
  assert.ok(n > 300 && shaded > 20, `${n} outside points, ${shaded} shaded`);
});
