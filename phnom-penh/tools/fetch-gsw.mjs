// JRC Global Surface Water v1.4 (1984–2021) occurrence, same window as the DEM, by HTTP range requests.
// Writes data/raw/gsw.json: {west,south,east,north,w,h,occ:[0..100, 255 = no data]}
import { fromUrl } from 'geotiff';
import { writeFileSync, readFileSync } from 'node:fs';
import { RAWP, ensure } from './city-lib.mjs';
const dem = JSON.parse(readFileSync(RAWP('dem.json')));
// the 10 degree tile that holds the window: 100E_20N covers 100-110 E, 10-20 N
const tileE = Math.floor(dem.west / 10) * 10, tileN = Math.ceil(dem.north / 10) * 10;
if (Math.floor(dem.east / 10) * 10 !== tileE || Math.ceil(dem.south / 10) * 10 !== tileN) throw new Error('the window crosses a 10 degree tile edge; one tile is read');
const SRC = `https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_${tileE}E_${tileN}Nv1_4_2021.tif`;
const tif = await fromUrl(SRC);
const img = await tif.getImage();
const [ox, oy] = img.getOrigin();
const [rx, ry] = img.getResolution();
console.log('tile', img.getWidth(), img.getHeight(), 'res', rx, ry, 'tiled', img.isTiled);
const x0 = Math.round((dem.west - ox) / rx), x1 = Math.round((dem.east - ox) / rx);
const y0 = Math.round((dem.north - oy) / ry), y1 = Math.round((dem.south - oy) / ry);
const r = await img.readRasters({ window: [x0, y0, x1, y1] });
const occ = Array.from(r[0]);
const out = { source: SRC, credit: 'Source: EC JRC/Google (Global Surface Water v1.4, 1984–2021)', west: ox + x0 * rx, north: oy + y0 * ry, east: ox + x1 * rx, south: oy + y1 * ry, w: x1 - x0, h: y1 - y0, occ };
writeFileSync(ensure(RAWP('gsw.json')), JSON.stringify(out));
const seen = occ.filter(v => v > 0 && v <= 100).length;
console.log('gsw', out.w, 'x', out.h, 'seen once', (seen / occ.length * 100).toFixed(1) + '%');
