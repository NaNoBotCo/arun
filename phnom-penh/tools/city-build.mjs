// The city factory: node tools/city-build.mjs --city <id> [--only a,b] [--redo a,b] [--no-browser]
// Reads cities/<id>/city.json, runs the adapters in order for that pack's extent, writes each artifact into cities/<id>/data/,
// builds dist/arun-<id>.html, runs the browser check, and writes cities/<id>/manifest.json and cities/<id>/receipt.json
// (arun.city.provision.v1). A step that fails is recorded and the run goes on; what is missing is listed in the receipt.
// The run's state is cities/<id>/run-state.json, so a step that needed a fix can be run again without losing the first start time.
//   node tools/city-build.mjs --city kampong-cham --note-manual 6 "moved the gauge marker onto the water"
//   node tools/city-build.mjs --city kampong-cham --note-change "tools/make-geo.mjs: <what changed and why>"
//   node tools/city-build.mjs --city phnom-penh --inventory     (manifest of today's page; nothing fetched)
//   node tools/city-build.mjs --city battambang                  (a template pack: receipt not_started, nothing built)
import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync, appendFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, sha256File, sha256, loadPack, paths } from './city-lib.mjs';
import { readings, pairs, score } from '../src/kernels/river.js';
import { makeFixture } from '../src/touch/fixture.js';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const has = k => process.argv.includes(k);
const ID = arg('--city');
if (!ID) { console.error('needs --city <id>'); process.exit(2); }
const P = paths(ID), pack = P.pack, DIR = P.dir, DATA = P.data, RAW = P.raw;
const dP = rel => join(DATA, rel), rP = rel => join(RAW, rel);
const jr = f => JSON.parse(readFileSync(f, 'utf8'));
const jw = (f, o) => writeFileSync(f, JSON.stringify(o, null, 1) + '\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => new Date().toISOString();
const rel = p => relative(ROOT, p);
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } };

// ---------- notes the person doing the run adds ----------
const MANUAL = join(DIR, 'manual.json'), CHANGES = join(DIR, 'engine-changes.json');
if (has('--note-manual')) {
  const i = process.argv.indexOf('--note-manual'), list = existsSync(MANUAL) ? jr(MANUAL) : [];
  list.push({ at: now(), minutes: +process.argv[i + 1], what: process.argv[i + 2] }); jw(MANUAL, list); console.log('noted', list.length, 'manual steps,', list.reduce((a, b) => a + b.minutes, 0), 'min'); process.exit(0);
}
if (has('--note-change')) {
  const i = process.argv.indexOf('--note-change'), list = existsSync(CHANGES) ? jr(CHANGES) : [];
  list.push({ at: now(), change: process.argv[i + 1] }); jw(CHANGES, list); console.log('noted', list.length, 'engine or tool changes'); process.exit(0);
}

const PACK_SHA = sha256File(join(DIR, 'city.json'));
const GIT = { commit: sh('git', ['rev-parse', 'HEAD']), dirty: sh('git', ['status', '--porcelain', '--', 'src', 'tools']).split('\n').filter(Boolean) };
const licenceOf = ids => ids.map(i => (pack.sources.find(s => s.id === i) || { licence: '?' }).licence);
const sourceOf = ids => ids.map(i => { const s = pack.sources.find(x => x.id === i); return s ? `${i} (${s.url || 'no url'})` : i; });

// ---------- the steps, in order ----------
const OVERPASS = new Set(['streets', 'signals', 'places', 'buses', 'landmarks']);
const POP_ZIP = join(ROOT, 'cities/_cache/khm_general_2020_csv.zip');
const POP_URL = 'https://data.humdata.org/dataset/a06c3e7b-8f38-4a99-85a9-f38103112a01/resource/635d132d-78ab-4ef4-8ea4-d8efeca3ef71/download/khm_general_2020_csv.zip';
const STEPS = [
  { id: 'dem', cmds: [['node', 'tools/fetch-dem.mjs']], out: ['raw/dem.json'] },
  { id: 'gsw', cmds: [['node', 'tools/fetch-gsw.mjs']], out: ['raw/gsw.json'], needs: ['dem'] },
  { id: 'buildings', cmds: [['python3', 'tools/fetch-buildings.py'], ['python3', 'tools/make-buildings.py']], out: ['raw/buildings.parquet', 'data/buildings.bin', 'data/buildings.json'], needs: ['dem'] },
  { id: 'water', cmds: [['python3', 'tools/fetch-water.py']], out: ['raw/water.json'] },
  { id: 'streets', cmds: [['node', 'tools/fetch-streets.mjs', '--roads']], out: ['raw/streets-wide.json', 'raw/roads-wide.json'] },
  { id: 'geo', cmds: [['node', 'tools/make-geo.mjs']], out: ['data/geo.json'], needs: ['water', 'streets'] },
  { id: 'terrain', cmds: [['node', 'tools/make-terrain.mjs']], out: ['data/terrain.json'], needs: ['dem', 'gsw', 'geo'] },
  { id: 'signals', cmds: [['node', 'tools/fetch-signals.mjs']], out: ['data/signals.json'], needs: ['geo'] },
  { id: 'places', cmds: [['node', 'tools/fetch-places.mjs', 'places']], out: ['data/places.json'], needs: ['geo'] },
  { id: 'buses', cmds: [['node', 'tools/fetch-places.mjs', 'buses']], out: ['data/buses.json'], needs: ['geo'] },
  { id: 'landmarks', cmds: [['node', 'tools/fetch-landmarks.mjs']], out: ['data/landmarks.json'] },
  { id: 'pop', pre: 'popzip', cmds: [['python3', 'tools/make-pop.py', POP_ZIP]], out: ['data/pop.json'], needs: ['terrain'] },
  { id: 'things', cmds: [['node', 'tools/make-things.mjs']], out: ['data/things.json'], needs: ['geo', 'terrain', 'streets'] },
  { id: 'panos', cmds: [['node', 'tools/fetch-panos.mjs']], out: ['data/panos.json'], needs: ['geo'], token: 'MAPILLARY_TOKEN' },
  { id: 'river', cmds: pack.gauge ? [['node', 'tools/fetch-dhrw.mjs', '--days', '60']] : [['node', 'tools/dhrw-find-station.mjs']], out: [pack.gauge ? 'data/river.json' : 'data/dhrw-stations.json'] },
  { id: 'today', cmds: [['node', 'tools/fetch-today.mjs']], out: ['data/today.json'] },
  { id: 'page', cmds: [['node', 'tools/build-touch.mjs']], out: [`dist/arun-${ID}.html`], needs: ['geo', 'terrain', 'buildings'], env: { ARUN_NO_MAPBOX: '1' } },
];

// ---------- state ----------
const STATE = join(DIR, 'run-state.json');
const state = existsSync(STATE) && !has('--fresh') ? jr(STATE) : { city: ID, started_at: null, steps: {}, log: [] };
const save = () => jw(STATE, state);
const redo = new Set((arg('--redo') || '').split(',').filter(Boolean)), only = new Set((arg('--only') || '').split(',').filter(Boolean));
const tail = (s, n = 12) => String(s || '').trim().split('\n').slice(-n).join('\n');

function run(cmd, env = {}) {
  const t = Date.now();
  const r = spawnSync(cmd[0], cmd.slice(1), { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ARUN_CITY: ID, ...env }, maxBuffer: 1 << 28, timeout: 40 * 60 * 1000 });
  return { code: r.status === null ? -1 : r.status, out: (r.stdout || '') + (r.stderr || ''), seconds: (Date.now() - t) / 1000 };
}
function popZip() {
  if (existsSync(POP_ZIP) && statSync(POP_ZIP).size > 50e6) return { note: `reused the stored zip, sha256 ${sha256File(POP_ZIP).slice(0, 12)}`, seconds: 0 };
  mkdirSync(join(ROOT, 'cities/_cache'), { recursive: true });
  const t = Date.now(), r = spawnSync('curl', ['-fsSL', '-A', 'arun-fetch/1.0', '-o', POP_ZIP, POP_URL], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('download failed: ' + tail(r.stderr, 2));
  return { note: `downloaded ${(statSync(POP_ZIP).size / 1048576).toFixed(0)} MB from HDX, sha256 ${sha256File(POP_ZIP).slice(0, 12)}`, seconds: (Date.now() - t) / 1000 };
}

async function runSteps() {
  if (!state.started_at) { state.started_at = now(); state.engine_commit = GIT.commit; state.dirty_at_start = GIT.dirty; save(); }
  let lastOverpass = 0;
  for (const st of STEPS) {
    if (only.size && !only.has(st.id)) continue;
    const prev = state.steps[st.id];
    if (prev && prev.status === 'ok' && !redo.has(st.id)) { console.log('has', st.id); continue; }
    const missing = (st.needs || []).filter(n => !state.steps[n] || state.steps[n].status !== 'ok');
    const rec = state.steps[st.id] = { ...(prev || {}), id: st.id, attempts: [...((prev && prev.attempts) || [])] };
    if (!st.cmds.length) { rec.status = 'skipped'; rec.note = 'no adapter for this pack (no gauge)'; save(); console.log('skip', st.id); continue; }
    if (missing.length) { rec.status = 'blocked'; rec.note = 'needs ' + missing.join(', '); save(); console.log('blocked', st.id, rec.note); continue; }
    if (st.token && !process.env[st.token]) {
      try { process.env[st.token] = execFileSync(join(process.env.HOME, '.claude/bin/token'), ['get', st.token], { encoding: 'utf8' }).trim(); } catch { /* reported below */ }
      if (!process.env[st.token]) { rec.status = 'failed'; rec.note = `${st.token} is not set and the token tool gave none`; save(); console.log('fail', st.id, rec.note); continue; }
    }
    if (OVERPASS.has(st.id)) { const wait = Math.max(0, lastOverpass + 15000 - Date.now()); if (wait) await sleep(wait); }
    mkdirSync(DATA, { recursive: true }); mkdirSync(RAW, { recursive: true }); mkdirSync(join(DIR, 'logs'), { recursive: true });
    const t0 = now(); let seconds = 0, status = 'ok', note = '', logs = '';
    try {
      if (st.pre === 'popzip') { const z = popZip(); seconds += z.seconds; note = z.note; }
      for (const cmd of st.cmds) {
        const r = run(cmd, { ...(st.env || {}), ...(st.token ? { [st.token]: process.env[st.token] } : {}) });
        seconds += r.seconds; logs += `$ ${cmd.join(' ')}\n${r.out}\n`;
        if (r.code !== 0) { status = 'failed'; note = `exit ${r.code}: ${tail(r.out, 3).replace(/\n/g, ' | ')}`; break; }
      }
    } catch (e) { status = 'failed'; note = String(e.message || e).slice(0, 300); }
    if (OVERPASS.has(st.id)) lastOverpass = Date.now();
    writeFileSync(join(DIR, 'logs', st.id + '.log'), logs.replaceAll(process.env[st.token] || '\u0000never', '***'));
    const outs = st.out.filter(o => o.startsWith('data/') || o.startsWith('raw/') || o.startsWith('dist/')).map(o => o.startsWith('data/') ? dP(o.slice(5)) : o.startsWith('raw/') ? rP(o.slice(4)) : join(ROOT, o));
    if (status === 'ok' && outs.some(f => !existsSync(f))) { status = 'failed'; note = 'did not write ' + outs.filter(f => !existsSync(f)).map(rel).join(', '); }
    rec.attempts.push({ started_at: t0, seconds: Math.round(seconds * 10) / 10, status, note: tail(logs, 3).replace(/\n/g, ' | ').slice(0, 300) });
    Object.assign(rec, { status, seconds: Math.round(rec.attempts.reduce((a, b) => a + b.seconds, 0) * 10) / 10, note: note || tail(logs, 2).replace(/\n/g, ' | ').slice(0, 300) });
    save(); console.log(status.padEnd(7), st.id.padEnd(10), seconds.toFixed(1) + ' s', rec.note.slice(0, 140));
  }
}

// ---------- what each capability turned out to be ----------
const readJ = f => (existsSync(f) ? jr(f) : null);
const stepOk = id => state.steps[id] && state.steps[id].status === 'ok';
const stepNote = id => (state.steps[id] ? state.steps[id].note : 'not run');
const fileSha = f => (existsSync(f) ? sha256File(f) : null);
function judge(browser) {
  const geo = readJ(dP('geo.json')), ter = readJ(dP('terrain.json')), bj = readJ(dP('buildings.json')), sig = readJ(dP('signals.json')), pl = readJ(dP('places.json')),
    bus = readJ(dP('buses.json')), lm = readJ(dP('landmarks.json')), th = readJ(dP('things.json')), pan = readJ(dP('panos.json')), riv = readJ(dP('river.json')),
    tod = readJ(dP('today.json')), pop = readJ(dP('pop.json'));
  let fx = null; if (geo) { try { fx = makeFixture(geo); } catch (e) { fx = { error: String(e.message || e).slice(0, 120) }; } }
  const R = {}, by = (id, status, note, files = [], extra = {}) => { R[id] = { status, note, file: files.find(f => existsSync(f)) || null, ...extra }; };
  const grade = (n, hi, lo = 1) => (n >= hi ? 'verified' : n >= lo ? 'partial' : 'unavailable');
  const fail = (id, step, files) => by(id, state.steps[step] && state.steps[step].status === 'failed' ? 'failed' : 'unavailable', stepNote(step), files);
  // geometry
  if (bj) by('buildings', grade(bj.count, 1000), `${bj.count} footprints kept; heights: ${bj.stats.measured} measured, ${bj.stats.floors} from floors, ${bj.stats.surface} from a surface model, ${bj.stats.estimated} estimated; ${bj.stats.dropped_small} under 25 m2 left out`, [dP('buildings.bin')]); else fail('buildings', 'buildings', []);
  if (geo) {
    by('roads', grade(geo.major.length + geo.minor.length, 40), `${geo.major.length} main and ${geo.minor.length} secondary runs from OpenStreetMap (Overpass), main = motorway to primary, secondary = secondary and tertiary`, [dP('geo.json')]);
    by('small-streets', grade(geo.streets.length, 500), `${geo.streets.length} runs`, [dP('geo.json')]);
    by('water-outlines', geo.water.length ? 'verified' : 'unavailable', `${geo.water.length} rings from Overture base water`, [dP('geo.json')]);
    by('parks-worship', grade(geo.parks.length + geo.wats.length, 5), `${geo.parks.length} parks and ${geo.wats.length} places of worship`, [dP('geo.json')]);
  } else for (const c of ['roads', 'small-streets', 'water-outlines', 'parks-worship']) fail(c, 'geo', []);
  if (ter) {
    const w = Buffer.from(ter.water, 'base64'); let river = 0; for (const v of w) if (v === 1) river++;
    const km2 = (river * ter.grid.cellKm2).toFixed(1);
    by('terrain', river > 0 ? 'verified' : 'partial', `${ter.grid.w} x ${ter.grid.h} cells of 30 m; river cells ${river} (${km2} km2)` + (river ? '' : '; no connected river water in the window'), [dP('terrain.json')], { river_cells: river });
    const o = Buffer.from(ter.occ, 'base64'); let seen = 0; for (const v of o) if (v > 0 && v <= 100) seen++;
    by('satellite-water', seen > 0 ? 'verified' : 'partial', `${(seen / o.length * 100).toFixed(1)}% of cells with water seen at least once, 1984-2021`, [dP('terrain.json')]);
  } else { fail('terrain', 'terrain', []); fail('satellite-water', 'gsw', []); }
  if (pop) by('people', pop.total > 0 ? 'verified' : 'partial', `${pop.total} people in the grid (Meta 2020)`, [dP('pop.json')]); else fail('people', 'pop', []);
  if (sig) by('traffic-lights', grade(sig.n, 10), `${sig.n} traffic lights in OpenStreetMap`, [dP('signals.json')]); else fail('traffic-lights', 'signals', []);
  if (pl) { const n = k => pl.pts.filter(p => p[2] === k).length; by('places', grade(pl.pts.length, 20), `${pl.pts.length} places: ${n('h')} hospitals, ${n('s')} schools, ${n('m')} markets`, [dP('places.json')]); } else fail('places', 'places', []);
  if (bus) by('bus-lines', bus.routes.length >= 3 ? 'verified' : bus.routes.length ? 'partial' : 'unavailable', `${bus.routes.length} routes, ${bus.stops.length} stops in OpenStreetMap`, [dP('buses.json')]); else fail('bus-lines', 'buses', []);
  if (pan) { const n = Object.keys(pan.panos).length, j = fx && fx.junctions ? fx.junctions.length : 0; by('street-photos', j && n >= j / 2 ? 'verified' : n ? 'partial' : 'unavailable', `${n} of ${j} junctions have a 360 degree photo within about 130 m (Mapillary)`, [dP('panos.json')]); } else fail('street-photos', 'panos', []);
  if (lm) { const c = k => lm.filter(l => l[k]).length; const full = lm.filter(l => l.en && l.km && l.th).length; by('landmark-names', full >= 8 ? 'verified' : lm.length ? 'partial' : 'unavailable', `${lm.length} named places from OpenStreetMap: English ${c('en')}, Khmer ${c('km')}, Thai ${c('th')}, all three ${full}; no photos or texts`, [dP('landmarks.json')]); } else fail('landmark-names', 'landmarks', []);
  by('landmark-photos', 'unavailable', 'no permitted automatic source; Phnom Penh\'s were made by hand', []);
  by('landmark-texts', 'unavailable', 'texts stay a gap; Phnom Penh\'s were written by hand', []);
  if (th) by('street-names', grade(th.names.ways, 50), `${th.names.ways} named ways, ${th.names.parks} named parks, ${th.names.worship} named places of worship`, [dP('things.json')]); else fail('street-names', 'things', []);
  by('place-cards', 'unavailable', 'places inside buildings come from Psar Phnom Penh rows, which cover Phnom Penh only', []);
  // observations and forecast
  if (!pack.gauge) {
    const ds = readJ(dP('dhrw-stations.json')), why = ds ? `DHRW's bulletin of ${ds.bulletin_date} (read ${ds.read_at.slice(0, 10)}) lists ${ds.stations.length} stations (${ds.stations.map(x => x.name).join(', ')}); ${ds.match.length ? 'match: ' + ds.match.map(x => x.name).join(', ') : 'none at ' + ds.city}` : 'the DHRW station list was not read';
    for (const c of ['river-readings', 'river-section', 'river-forecast']) by(c, 'unavailable', why + '; the page says there is no river gauge', [dP('dhrw-stations.json')]);
  } else if (riv) {
    const code = pack.gauge.station_code, n = Object.keys(riv.bulletins).length, all = readings(riv.bulletins, code);
    by('river-readings', n >= 30 && all.length >= 30 ? 'verified' : all.length ? 'partial' : 'unavailable', `${all.length} readings at ${pack.gauge.name.en} in ${n} bulletins, ${all[0] ? all[0].date : '-'} to ${all.length ? all[all.length - 1].date : '-'}; latest ${all.length ? all[all.length - 1].level + ' m' : '-'}`, [dP('river.json')]);
    const ch = riv.station_charts || {}, parts = ['cross', 'hydro', 'trend'].filter(k => ch[k]);
    by('river-section', parts.length >= 2 ? 'verified' : parts.length ? 'partial' : 'unavailable', parts.length ? `chart feeds present: ${parts.join(', ')}` : 'DHRW gave no cross-section or yearly chart feeds for this station', [dP('river.json')]);
    const P = pairs(riv.bulletins, code), S = score(P), pc = v => (v === null || v === undefined ? '-' : (v * 100).toFixed(1));
    by('river-forecast', P.length >= 20 ? 'verified' : P.length ? 'partial' : 'unavailable', `${P.length} forecast-reading pairs; mean error in cm by days ahead, DHRW / straight line / no change: ${S.map(x => `${x.lead}: ${pc(x.official.mae)} / ${pc(x.trend.mae)} / ${pc(x.persistence.mae)} (n ${x.n})`).join('; ')}`, [dP('river.json')], { pairs: P.length });
  } else for (const c of ['river-readings', 'river-section', 'river-forecast']) fail(c, 'river', []);
  const hrs = k => (tod && tod[k] && tod[k].hourly ? tod[k].hourly.time.length : 0);
  by('weather-model', hrs('weather') >= 48 ? 'verified' : hrs('weather') ? 'partial' : 'unavailable', `${hrs('weather')} hours from the weather model at ${pack.weather_point.lat}, ${pack.weather_point.lon}`, [dP('today.json')]);
  by('air-model', hrs('air') >= 48 ? 'verified' : hrs('air') ? 'partial' : 'unavailable', `${hrs('air')} hours from the CAMS air model`, [dP('today.json')]);
  if (!tod) { fail('weather-model', 'today', []); fail('air-model', 'today', []); }
  by('air-sensors', 'unavailable', 'sensor readings come through the Phnom Penh worker only; this page has none and shows the air model\'s hours', []);
  by('live-route', 'unavailable', 'no worker for this city; the page asks nothing and stays on the copy saved at build time', []);
  by('live-traffic', 'unavailable', 'built with ARUN_NO_MAPBOX=1: Mapbox terms allow evaluation only', []);
  // scenarios, localization, sharing
  by('storm-world', fx && fx.junctions && fx.junctions.length >= 10 ? 'verified' : fx && fx.junctions && fx.junctions.length ? 'partial' : 'unavailable', fx && fx.junctions ? `${fx.junctions.length} junction sites picked from this city's streets; ${fx.junctions.filter(j => j.tWarn >= 0).length} warned by the nowcast kernel; labelled Simulated on the page` : 'no fixture: ' + (fx && fx.error), [], { junctions: fx && fx.junctions ? fx.junctions.length : 0 });
  const pr = (browser && browser.probes) || {}, ok = (k, yes, no) => (pr[k] && pr[k].ok ? ['verified', yes + (pr[k].detail ? ': ' + pr[k].detail : '')] : browser ? ['failed', no + (pr[k] && pr[k].detail ? ': ' + pr[k].detail : '')] : ['unavailable', 'the browser check did not run']);
  for (const [cid, k, yes, no] of [['rise-scenario', 'rise', 'the river raised 9 m on the page floods low ground and counts streets under water', 'the rise did not flood'], ['shadows', 'shade', 'a building\'s shadow and a spot\'s shade for the day', 'no shade answer'], ['reach', 'reach', 'press and hold lights streets reached in ten minutes', 'no reach answer'], ['share-link', 'share', 'a link made on the page opens the same view', 'the link did not round trip'], ['evidence-trail', 'evidence', 'an evidence word opens its source rows', 'no evidence rows'], ['three-languages', 'languages', 'English, Khmer and Thai each show the city\'s own name', 'the city name is missing in a language']]) {
    const [s, n] = ok(k, yes, no);
    by(cid, cid === 'three-languages' && s === 'verified' ? 'partial' : s, n + (cid === 'three-languages' ? '; names and the new words written by the session, no native review' : ''), []);
  }
  return R;
}

// ---------- manifest, receipt ----------
const ROLL = { geometry: ['buildings', 'roads', 'small-streets', 'water-outlines', 'parks-worship', 'terrain', 'satellite-water', 'people', 'traffic-lights', 'places', 'bus-lines', 'street-photos', 'landmark-names', 'landmark-photos', 'landmark-texts', 'street-names', 'place-cards'],
  observations: ['river-readings', 'river-section', 'weather-model', 'air-model', 'air-sensors', 'live-route', 'live-traffic'], forecast: ['river-forecast', 'weather-model'], scenarios: ['storm-world', 'rise-scenario', 'shadows', 'reach'], localization: ['three-languages'], sharing: ['share-link', 'evidence-trail'] };
const rollup = (ids, R) => { const s = ids.map(i => R[i] ? R[i].status : 'unavailable'); return s.every(x => x === 'verified') ? 'verified' : s.some(x => x === 'verified' || x === 'partial') ? 'partial' : s.some(x => x === 'failed') ? 'failed' : 'unavailable'; };

function listFiles(dir, base = dir) { const out = []; if (!existsSync(dir)) return out; for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); if (f.isDirectory()) out.push(...listFiles(p, base)); else out.push(p); } return out; }

function finish(browser) {
  const R = judge(browser), caps = pack.capabilities, page0 = join(ROOT, `dist/arun-${ID}.html`);   // a feature the page computes carries the page's hash
  const features = caps.map(c => {
    const r = R[c.id] || { status: 'unavailable', note: 'no judge', file: null };
    const spec = c.sources || [];
    return { id: c.id, group: c.group, status: r.status, source: spec.length ? sourceOf(spec).join('; ') : (r.status === 'verified' ? 'computed on the page from this city\'s own data' : null), license: spec.length ? licenceOf(spec).join('; ') : (r.status === 'verified' ? 'not applicable (computed)' : null), artifact_sha256: r.file ? sha256File(r.file) : (r.status === 'verified' && existsSync(page0) ? sha256File(page0) : null), expected: c.expected.status, note: r.note || 'none' };
  });
  for (const [id, ids] of Object.entries(ROLL)) {
    const parts = ids.map(i => features.find(f => f.id === i)).filter(Boolean), st = rollup(ids, R);
    const hashes = parts.filter(p => p.status !== 'unavailable' && p.artifact_sha256).map(p => p.artifact_sha256).sort();
    features.push({ id, group: 'rollup', status: st, source: [...new Set(parts.flatMap(p => (p.source || '').split('; ')).filter(Boolean))].slice(0, 6).join('; ') || null, license: st === 'verified' ? 'see the parts' : (st === 'partial' ? 'see the parts' : null), artifact_sha256: hashes.length ? sha256(Buffer.from(hashes.join('\n'))) : null, note: `${st}; ${ids.length} parts: ${parts.map(p => p.id + ' ' + p.status).join(', ')}`.slice(0, 700) });
  }
  const page = join(ROOT, `dist/arun-${ID}.html`);
  const artifacts = [];
  for (const f of listFiles(DATA)) if (!f.includes('/things/') && !f.includes('/panos/')) artifacts.push({ path: rel(f), bytes: statSync(f).size, sha256: sha256File(f) });
  const dirHash = d => { const fs = listFiles(d).sort(); return { files: fs.length, bytes: fs.reduce((a, f) => a + statSync(f).size, 0), sha256: sha256(Buffer.from(fs.map(f => rel(f) + ' ' + sha256File(f)).join('\n'))) }; };
  const folders = { things: dirHash(join(DATA, 'things')), panos: dirHash(join(DATA, 'panos')) };
  if (existsSync(page)) artifacts.push({ path: rel(page), bytes: statSync(page).size, sha256: sha256File(page) });
  const manual = readJ(MANUAL) || [], changes = readJ(CHANGES) || [];
  const finished = now(), a = Date.parse(state.started_at), b = Date.parse(finished);
  const manifest = { schema: 'arun.city.manifest.v1', city: ID, names: pack.names, pack_sha256: PACK_SHA, engine_commit: state.engine_commit, built_with: { node: process.version, python: sh('python3', ['--version']), machine: sh('uname', ['-sm']), os: sh('sw_vers', ['-productVersion']) },
    extent: pack.extent, origin: pack.origin, artifacts, folders,
    capabilities: caps.map(c => { const f = features.find(x => x.id === c.id); return { id: c.id, expected: c.expected, got: { status: f.status, note: f.note, source: f.source, licence: f.license, artifact_sha256: f.artifact_sha256 } }; }),
    sources: pack.sources.filter(s => caps.some(c => (c.sources || []).includes(s.id))),
    steps: Object.values(state.steps).map(s => ({ id: s.id, status: s.status, seconds: s.seconds, attempts: s.attempts.length, note: s.note })) };
  jw(join(DIR, 'manifest.json'), manifest);
  const missing = features.filter(f => f.group !== 'rollup' && (f.status === 'unavailable' || f.status === 'failed'));
  const pageOk = existsSync(page);
  const receipt = {
    schema: 'arun.city.provision.v1', city: pack.names.en, city_id: ID, status: pageOk && stepOk('page') ? 'completed' : 'failed',
    engine_commit: state.engine_commit, engine_dirty_at_start: state.dirty_at_start && state.dirty_at_start.length ? state.dirty_at_start : 'none',
    started_at: state.started_at, finished_at: finished, elapsed_minutes: Math.round((b - a) / 600) / 100,
    manual_minutes: manual.reduce((x, y) => x + y.minutes, 0), manual_steps: manual,
    engine_changes: changes.length ? changes.map(c => c.change).join(' | ') : 'none', engine_change_list: changes,
    operator: 'an AI session (Claude) on an M2 MacBook, driving the commands itself', pack_sha256: PACK_SHA, manifest_sha256: sha256File(join(DIR, 'manifest.json')),
    features, tests: [], artifact_sha256: pageOk ? sha256File(page) : null,
    artifact: pageOk ? { path: rel(page), bytes: statSync(page).size } : null,
    step_seconds: Object.fromEntries(Object.values(state.steps).map(s => [s.id, s.seconds])),
    missing: missing.map(f => ({ id: f.id, status: f.status, note: f.note })),
    limitations: [
      'Measures end-to-end elapsed wall clock, manual effort and reuse for this one run by one AI session on one M2 MacBook with a warm network; it is not a field-validated warning network.',
      'The page shows open data and models. Its storm world is simulated and labelled Simulated; the junction cameras and gauges are illustrative sites.',
      ...(pack.gauge ? ['The river gauge marker is placed on the water beside the town by hand and is not a surveyed position. DHRW states no licence.'] : ['No river gauge: the page says so.']),
      'Mapbox live traffic and the OpenAQ sensor feed are not part of a city build; the page makes no outside request of its own.',
      'Names of the city in Khmer and Thai, and the new words, were written by the session and have not been read by native speakers.',
      'Pack authoring (one tools/new-pack.mjs command per city, then the capability inventory) happened before started_at, in commit 5ffa124; it is not counted in elapsed_minutes or manual_minutes.',
    ],
  };
  return { receipt, features, manifest };
}

function writeTemplate() {
  const features = pack.capabilities.map(c => ({ id: c.id, group: c.group, status: 'unavailable', source: null, license: null, artifact_sha256: null, expected: c.expected.status, note: 'Template only: nothing built.' }));
  for (const id of Object.keys(ROLL)) features.push({ id, group: 'rollup', status: 'unavailable', source: null, license: null, artifact_sha256: null, note: 'Template only: nothing built.' });
  const receipt = { schema: 'arun.city.provision.v1', city: pack.names.en, city_id: ID, status: 'not_started', engine_commit: null, started_at: null, finished_at: null, manual_minutes: null, engine_changes: null, pack_sha256: PACK_SHA, features, tests: [], artifact_sha256: null, limitations: ['Template pack only: no source selected, nothing fetched, no build, no validation.', ...(pack.language_note ? [pack.language_note] : [])] };
  jw(join(DIR, 'receipt.json'), receipt);
  const manifest = { schema: 'arun.city.manifest.v1', city: ID, names: pack.names, pack_sha256: PACK_SHA, status: 'template', extent: pack.extent, origin: pack.origin, artifacts: [], capabilities: pack.capabilities.map(c => ({ id: c.id, expected: c.expected, got: { status: 'unavailable', note: 'Template only: nothing built.' } })) };
  jw(join(DIR, 'manifest.json'), manifest);
  console.log(ID, 'template: receipt not_started,', features.length, 'features unavailable');
}

function inventory() {   // Phnom Penh as the page has it today: hash what is on disk, fetch nothing
  const files = ['geo.json', 'terrain.json', 'buildings.bin', 'buildings.json', 'signals.json', 'places.json', 'buses.json', 'pop.json', 'panos.json', 'photos.json', 'landmarks.json', 'landmarks-wiki.json', 'things.json', 'today.json', 'river.json'];
  const artifacts = files.filter(f => existsSync(dP(f))).map(f => ({ path: rel(dP(f)), bytes: statSync(dP(f)).size, sha256: sha256File(dP(f)) }));
  const manifest = { schema: 'arun.city.manifest.v1', city: ID, names: pack.names, pack_sha256: PACK_SHA, status: 'active', note: 'The page as it stands today, listed from data/; nothing was fetched or timed for this manifest.', engine_commit: GIT.commit, extent: pack.extent, origin: pack.origin, artifacts,
    capabilities: pack.capabilities.map(c => ({ id: c.id, expected: c.expected, got: { status: c.expected.status, note: 'present in today\'s page; see data/SOURCES.md for what was checked and when', source: c.sources.join('; '), licence: licenceOf(c.sources).join('; ') } })), sources: pack.sources };
  jw(join(DIR, 'manifest.json'), manifest); console.log('phnom-penh manifest', artifacts.length, 'artifacts');
}

// ---------- main ----------
if (pack.status === 'template' && !has('--force')) { writeTemplate(); process.exit(0); }
if (has('--inventory')) { inventory(); process.exit(0); }
await runSteps();
let browser = null;
if (!has('--no-browser') && stepOk('page')) {
  const t = Date.now(), r = run(['node', 'test/touch-city.mjs', '--city', ID, '--json', join(DIR, 'browser.json')]);
  writeFileSync(join(DIR, 'logs/browser.log'), r.out);
  state.browser = { seconds: Math.round((Date.now() - t) / 100) / 10, code: r.code }; save();
  browser = existsSync(join(DIR, 'browser.json')) ? jr(join(DIR, 'browser.json')) : null;
  console.log('browser check', browser ? `${browser.passed} of ${browser.total}` : 'no result', `${state.browser.seconds} s`);
}
let { receipt } = finish(browser);
// tests: the structure validator, the hashes checked against the files, the browser check, the pack test
const tests = [];
const verify = () => { const bad = []; for (const a of receiptArtifacts()) if (!existsSync(join(ROOT, a.path)) || sha256File(join(ROOT, a.path)) !== a.sha256) bad.push(a.path); return bad; };
function receiptArtifacts() { return jr(join(DIR, 'manifest.json')).artifacts; }
const badHash = verify();
tests.push({ id: 'artifact-hashes', result: badHash.length ? 'fail' : 'pass', evidence: `${receiptArtifacts().length} artifacts in manifest.json re-hashed from disk; ${badHash.length ? 'mismatch: ' + badHash.join(', ') : 'all match'}; page sha256 ${receipt.artifact_sha256 ? receipt.artifact_sha256.slice(0, 12) : 'none'}` });
if (browser) tests.push({ id: 'browser-check', result: browser.passed === browser.total ? 'pass' : 'fail', evidence: `test/touch-city.mjs: ${browser.passed} of ${browser.total} checks, 390x844 and 1366x768, today and storm; log cities/${ID}/logs/browser.log` });
else tests.push({ id: 'browser-check', result: 'fail', evidence: 'the browser check did not run or gave no result' });
receipt.tests = tests;
const out = join(DIR, 'receipt.json'); jw(out, receipt);
const t1 = run(['node', '--test', 'test/kernels/city-pack.test.mjs'], { ARUN_CITY: ID });
tests.push({ id: 'pack-test', result: t1.code === 0 ? 'pass' : 'fail', evidence: 'ARUN_CITY=' + ID + ' node --test test/kernels/city-pack.test.mjs (shape, receipt, manifest, every hash re-computed): ' + (t1.out.match(/ℹ (pass|fail) \d+/g) || []).join(', ') });
jw(out, receipt);
const v = run(['node', 'tools/validate-city.mjs', out]);
receipt.tests.push({ id: 'validate-city', result: v.code === 0 ? 'pass' : 'fail', evidence: 'tools/validate-city.mjs checks structure only: ' + tail(v.out, 3).replace(/\n/g, ' ') });
jw(out, receipt);
const v2 = run(['node', 'tools/validate-city.mjs', out]);
console.log(tail(v2.out, 14));
console.log(`${ID}: ${receipt.status}, ${receipt.elapsed_minutes} min elapsed, ${receipt.manual_minutes} manual min; features ${['verified', 'partial', 'unavailable', 'failed'].map(s => s + ' ' + receipt.features.filter(f => f.group !== 'rollup' && f.status === s).length).join(', ')}`);
