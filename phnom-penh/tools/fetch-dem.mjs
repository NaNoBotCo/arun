// Copernicus GLO-30 DSM window for a city's drawn ground, read by HTTP range requests (one tile or, where the window
// crosses a whole degree, a mosaic of tiles). Phnom Penh without --city: 104.85-105.00 E, 11.50-11.62 N.
// Writes data/raw/dem.json (cities/<id>/raw/dem.json with --city): {west,south,east,north,w,h,z:[...metres]}
import { fromUrl } from 'geotiff';
import { writeFileSync } from 'node:fs';
import { here, RAWP, ensure } from './city-lib.mjs';
const { west: W, south: S, east: E, north: N } = here.extent;
const RES = 3600;                                          // pixels per degree: GLO-30 is 1 arc second
const gx0 = Math.round(W * RES), gx1 = Math.round(E * RES), gy0 = Math.round(-N * RES), gy1 = Math.round(-S * RES);   // global pixel columns and rows (row grows southward)
const w = gx1 - gx0, h = gy1 - gy0, z = new Float32Array(w * h);
const name = (lat, lon) => `Copernicus_DSM_COG_10_${lat < 0 ? 'S' : 'N'}${String(Math.abs(lat)).padStart(2, '0')}_00_${lon < 0 ? 'W' : 'E'}${String(Math.abs(lon)).padStart(3, '0')}_00_DEM`;
const urls = [];
for (let lat = Math.floor(S); lat < N; lat++) for (let lon = Math.floor(W); lon < E; lon++) {
  const SRC = `https://copernicus-dem-30m.s3.amazonaws.com/${name(lat, lon)}/${name(lat, lon)}.tif`; urls.push(SRC);
  const tif = await fromUrl(SRC), img = await tif.getImage();
  if (img.getWidth() !== RES || img.getHeight() !== RES) throw new Error(`${name(lat, lon)} is ${img.getWidth()} x ${img.getHeight()}, not ${RES} square`);
  const tx = lon * RES, ty = -(lat + 1) * RES;            // this tile's first column and row in the global grid
  const a = Math.max(gx0, tx), b = Math.min(gx1, tx + RES), c = Math.max(gy0, ty), d = Math.min(gy1, ty + RES);
  const r = await img.readRasters({ window: [a - tx, c - ty, b - tx, d - ty] }), pw = b - a;
  for (let y = c; y < d; y++) for (let x = a; x < b; x++) z[(y - gy0) * w + (x - gx0)] = r[0][(y - c) * pw + (x - a)];
}
const zz = Array.from(z, v => Math.round(v * 100) / 100);
const out = { source: urls.length === 1 ? urls[0] : urls, credit: 'Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA', kind: 'DSM (surface: rooftops and trees read as ground)', west: gx0 / RES, north: -gy0 / RES, east: gx1 / RES, south: -gy1 / RES, w, h, z: zz };
writeFileSync(ensure(RAWP('dem.json')), JSON.stringify(out));
const s = [...zz].sort((a, b) => a - b);
console.log('dem', out.w, 'x', out.h, 'tiles', urls.length, 'min', s[0], 'p50', s[s.length >> 1], 'p95', s[Math.floor(s.length * .95)], 'max', s[s.length - 1]);
