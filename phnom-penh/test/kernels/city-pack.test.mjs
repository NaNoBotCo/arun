// City packs, their manifests and receipts: shape, the page-facing part against the engine's Phnom Penh defaults, and every hash
// re-computed from the files on disk. The page's own hash is checked when dist/arun-<id>.html is there (dist is not in git).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pagePart } from '../../tools/city-lib.mjs';
import { PHNOM_PENH, cityWords } from '../../src/touch/city.js';
import { WORDS } from '../../src/touch/words.js';
import { site } from '../../src/kernels/site.js';
import { dayInCity, dayInPhnomPenh } from '../../src/kernels/river.js';
import { sunPosition } from '../../src/render/sun.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = b => createHash('sha256').update(b).digest('hex');
const isSha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
// with ARUN_CITY=<id> (tools/city-build.mjs runs it so) the per-city tests cover that city; with none they cover every pack
const ALL = readdirSync(join(ROOT, 'cities'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(ROOT, 'cities', d.name, 'city.json'))).map(d => d.name);
const ids = process.env.ARUN_CITY ? [process.env.ARUN_CITY] : ALL;
const pack = id => JSON.parse(readFileSync(join(ROOT, 'cities', id, 'city.json'), 'utf8'));
const dataDir = id => { const p = pack(id); return p.data_dir ? join(ROOT, 'cities', id, p.data_dir) : join(ROOT, 'cities', id, 'data'); };
const GROUPS = ['geometry', 'observations', 'forecast', 'scenarios', 'localization', 'sharing'];
const STATUS = ['verified', 'partial', 'unavailable', 'failed'];

test('there are packs for Phnom Penh, two built cities and four templates', () => {
  for (const id of ['phnom-penh', 'kampong-cham', 'siem-reap', 'battambang', 'chiang-mai', 'vientiane', 'pakse']) assert.ok(ALL.includes(id), id);
});

for (const id of ids) {
  test(`${id}: pack shape`, () => {
    const p = pack(id);
    assert.equal(p.schema, 'arun.city.pack.v1'); assert.equal(p.id, id);
    for (const l of ['en', 'km', 'th']) assert.ok(p.names[l] && p.names[l].length > 1, 'name ' + l);
    const e = p.extent; assert.ok(e.west < e.east && e.south < e.north && e.east - e.west < 0.5 && e.north - e.south < 0.5);
    assert.ok(p.origin.lon > e.west && p.origin.lon < e.east && p.origin.lat > e.south && p.origin.lat < e.north, 'origin inside the extent');
    assert.ok(p.centre_box.west >= e.west && p.centre_box.east <= e.east, 'centre box inside the extent');
    assert.ok(typeof p.timezone.name === 'string' && Number.isInteger(p.timezone.utc_offset_minutes));
    assert.deepEqual(p.languages, ['en', 'km', 'th']);
    for (const k of ['home', 'opening_from', 'rise']) for (const f of ['x', 'y', 'dist', 'az', 'el']) assert.ok(Number.isFinite(p.camera[k][f]), `camera ${k}.${f}`);
    assert.ok(Number.isFinite(p.sun.lat) && Number.isFinite(p.sun.lon));
    const t = p.traffic_extent; assert.ok(t.x0 < 0 && t.x1 > 0 && t.y0 < 0 && t.y1 > 0);
    if (p.gauge) { assert.match(p.gauge.station_code, /^\d{6}$/); assert.ok(p.gauge.marker.lon > e.west && p.gauge.marker.lon < e.east && p.gauge.marker.lat > e.south && p.gauge.marker.lat < e.north, 'marker inside the extent'); assert.match(p.gauge.marker_note || 'marker', /marker/); for (const l of ['en', 'km', 'th']) assert.ok(p.gauge.name[l]); }
    const srcIds = new Set(p.sources.map(s => s.id)); assert.equal(srcIds.size, p.sources.length);
    for (const s of p.sources) { assert.ok(s.id && s.adapter && s.licence && s.licence_note !== undefined, 'source ' + s.id); assert.ok(s.url === null || /^https:\/\//.test(s.url), 'url ' + s.id); }
    assert.ok(p.sources.find(s => s.id === 'dhrw').licence === 'none stated', 'DHRW states no licence');
    const cids = new Set(p.capabilities.map(c => c.id)); assert.equal(cids.size, p.capabilities.length);
    for (const c of p.capabilities) { assert.ok(STATUS.includes(c.expected.status) && c.expected.note, 'expected ' + c.id); assert.ok(GROUPS.includes(c.group), c.group); for (const s of c.sources) assert.ok(srcIds.has(s), `${c.id} names unknown source ${s}`); assert.equal(c.got, null, 'the pack keeps its expectation; the result is in manifest.json'); }
    for (const g of GROUPS) assert.ok(p.capabilities.some(c => c.group === g), 'group ' + g);
  });
}

test('the page-facing part of the Phnom Penh pack is the engine default', () => {
  const part = pagePart(pack('phnom-penh'));
  assert.equal(part.id, PHNOM_PENH.id); assert.deepEqual(part.names, PHNOM_PENH.names); assert.equal(part.tz, PHNOM_PENH.tz); assert.equal(part.offsetMin, PHNOM_PENH.offsetMin);
  assert.deepEqual(part.sun, PHNOM_PENH.sun); assert.deepEqual(part.camera, PHNOM_PENH.camera); assert.deepEqual(part.dc, PHNOM_PENH.dc);
  assert.deepEqual(part.labels, PHNOM_PENH.labels); assert.equal(part.anchor, PHNOM_PENH.anchor); assert.deepEqual(part.traffic_extent, PHNOM_PENH.traffic_extent);
  assert.deepEqual(part.gauge, PHNOM_PENH.gauge); assert.deepEqual(part.live, PHNOM_PENH.live); assert.deepEqual(part.psar, PHNOM_PENH.psar);
});

test('engine defaults read from one place: the sun site and the clock', () => {
  assert.deepEqual({ ...site }, { lat: 11.5627, lon: 104.9349, offsetMin: 420 });
  const t = Date.UTC(2026, 10, 30, 18, 30);
  assert.equal(dayInPhnomPenh(t), '2026-12-01'); assert.equal(dayInCity(t, 7 * 3600e3), '2026-12-01'); assert.equal(dayInCity(t, 0), '2026-11-30'); assert.equal(dayInCity(t, 5.5 * 3600e3), '2026-12-01');
  assert.equal(sunPosition(new Date(t)).elevation, sunPosition(new Date(t), 11.5627, 104.9349).elevation);
  assert.notEqual(sunPosition(new Date(t), 13.36, 103.86).elevation, sunPosition(new Date(t)).elevation);
});

test('words: Phnom Penh and its gauge become the city\'s names in each language, the page without a pack is unchanged', () => {
  const before = JSON.stringify(WORDS);
  assert.equal(JSON.stringify(cityWords(WORDS)), before, 'Phnom Penh: nothing swapped');   // city.js has no pack in Node, so it is Phnom Penh
  assert.ok(WORDS.en.place === 'Phnom Penh' && WORDS.km.place === 'ភ្នំពេញ' && WORDS.th.place === 'พนมเปญ');
});

for (const id of ids) {
  const dir = join(ROOT, 'cities', id);
  test(`${id}: receipt and manifest`, t => {
    if (!existsSync(join(dir, 'receipt.json'))) { if (id === 'phnom-penh') return t.skip('Phnom Penh has a manifest of today\'s page, no timed receipt'); if (!existsSync(join(dir, 'data'))) return t.skip('a pack whose build has not been run to the end here: no receipt yet'); assert.fail('no receipt.json'); }
    const r = JSON.parse(readFileSync(join(dir, 'receipt.json'), 'utf8')), p = pack(id);
    const v = spawnSync('node', ['tools/validate-city.mjs', join(dir, 'receipt.json')], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(v.status, 0, v.stderr.slice(0, 300));
    assert.equal(r.pack_sha256, sha(readFileSync(join(dir, 'city.json'))), 'receipt names this pack file');
    const ids6 = r.features.map(f => f.id); for (const g of GROUPS) assert.ok(ids6.includes(g));
    for (const c of p.capabilities) assert.ok(ids6.includes(c.id), 'receipt lists ' + c.id);
    if (r.status === 'not_started') { assert.ok(r.features.every(f => f.status === 'unavailable' && f.artifact_sha256 === null)); assert.equal(r.started_at, null); return; }
    // completed: the manifest, every artifact hash re-computed, the rollups re-derived
    const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    assert.equal(r.manifest_sha256, sha(readFileSync(join(dir, 'manifest.json'))), 'receipt names this manifest file');
    assert.equal(m.pack_sha256, r.pack_sha256);
    for (const a of m.artifacts) { if (a.path.startsWith('dist/')) continue; const f = join(ROOT, a.path); assert.ok(existsSync(f), a.path); assert.equal(statSync(f).size, a.bytes, a.path + ' size'); assert.equal(sha(readFileSync(f)), a.sha256, a.path + ' sha256'); }
    const page = join(ROOT, `dist/arun-${id}.html`);
    if (existsSync(page)) assert.equal(sha(readFileSync(page)), r.artifact_sha256, 'the built page in dist is the one the receipt names');
    const byId = Object.fromEntries(r.features.map(f => [f.id, f])), hashes = new Set([...m.artifacts.map(a => a.sha256), r.artifact_sha256]);
    for (const f of r.features) if (f.group !== 'rollup' && f.artifact_sha256) assert.ok(hashes.has(f.artifact_sha256), `${f.id} names a hash that is in the manifest or is the page`);
    const ROLL = { geometry: 'geometry', observations: 'observations', forecast: 'forecast', scenarios: 'scenarios', localization: 'localization', sharing: 'sharing' };
    for (const g of Object.keys(ROLL)) {
      const parts = p.capabilities.filter(c => c.group === g || (g === 'forecast' && c.id === 'weather-model')).map(c => byId[c.id]);
      const hs = parts.filter(x => x.status !== 'unavailable' && x.artifact_sha256).map(x => x.artifact_sha256).sort();
      assert.equal(byId[g].artifact_sha256, hs.length ? sha(Buffer.from(hs.join('\n'))) : null, `rollup ${g}`);
    }
    for (const c of m.capabilities) assert.equal(c.got.status, byId[c.id].status, 'manifest and receipt agree on ' + c.id);
    assert.ok(Date.parse(r.finished_at) >= Date.parse(r.started_at));
  });
}

test('region.json: one entry per pack, with the status the receipt gives', t => {
  const f = join(ROOT, 'data/region.json'); if (!existsSync(f) || process.env.ARUN_CITY) return t.skip('data/region.json not made yet, or a single city is under test');
  const R = JSON.parse(readFileSync(f, 'utf8'));
  assert.deepEqual(R.cities.map(c => c.id).sort(), [...ALL].sort());
  for (const c of R.cities) {
    const p = pack(c.id), rp = join(ROOT, 'cities', c.id, 'receipt.json'), r = existsSync(rp) ? JSON.parse(readFileSync(rp, 'utf8')) : null;
    assert.ok(['active', 'built', 'template'].includes(c.status)); assert.equal(c.lon, p.origin.lon); assert.equal(c.lat, p.origin.lat); assert.deepEqual(c.names, p.names);
    assert.equal(c.pack_sha256, sha(readFileSync(join(ROOT, 'cities', c.id, 'city.json'))));
    assert.equal(c.status, c.id === 'phnom-penh' ? 'active' : r && r.status === 'completed' ? 'built' : 'template');
    assert.equal(c.features.length, p.capabilities.length);
    if (c.status === 'built') { assert.equal(c.elapsed_minutes, r.elapsed_minutes); assert.equal(c.manual_minutes, r.manual_minutes); assert.equal(c.manifest_sha256, sha(readFileSync(join(ROOT, 'cities', c.id, 'manifest.json')))); }
    if (c.status !== 'template') { assert.ok(c.outline && JSON.stringify(c.outline).length < 3000, 'outline under 3 kB'); }
  }
  for (const k of ['mekong', 'tonle_sap', 'bassac']) assert.ok(R.rivers[k].length >= 1 && R.rivers[k].every(l => l.length >= 2 && l.every(p => p.length === 2)), k);
  assert.ok(R.rivers_source && R.rivers_source.licence);
});
