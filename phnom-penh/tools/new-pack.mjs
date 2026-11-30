// Writes a city pack: node tools/new-pack.mjs --id siem-reap --en "Siem Reap" --km "សៀមរាប" --th "เสียมเรียบ" --lon 103.8564 --lat 13.3633
//   [--country Cambodia] [--tz Asia/Phnom_Penh --offset 420] [--gauge 019802:Kampong Cham:កំពង់ចាម:กำปงจาม:Mekong:105.4745:11.9895]
//   [--profile cambodia | cambodia-gauge | template | phnom-penh] [--note "..."] [--lao]
// The drawn ground is 0.15 x 0.12 degrees round the centre (the size of Phnom Penh's), the origin is the centre. The capability
// inventory lists what the Phnom Penh page has today, each with the status expected before any run. A template pack expects none.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './city-lib.mjs';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const has = k => process.argv.includes(k);
const id = arg('--id'), profile = arg('--profile', 'template');
const lon = +arg('--lon'), lat = +arg('--lat');
const names = { en: arg('--en'), km: arg('--km'), th: arg('--th') };

const SOURCES = [
  { id: 'overture-buildings', adapter: 'tools/fetch-buildings.py, tools/make-buildings.py', url: 'https://overturemaps.org/', licence: 'Per source inside Overture (OSM, Microsoft, Google)', licence_note: 'Overture Maps buildings 2026-11-18.0; make-buildings.py records ODbL 1.0 for the theme and credits Google Open Buildings, OpenStreetMap and Microsoft ML Buildings.' },
  { id: 'overture-water', adapter: 'tools/fetch-water.py', url: 'https://overturemaps.org/', licence: 'ODbL-1.0', licence_note: 'Overture Maps base theme 2026-11-18.0, water polygons; the licence is the value in each feature\'s own sources field (OpenStreetMap).' },
  { id: 'osm-overpass', adapter: 'tools/fetch-streets.mjs, tools/fetch-signals.mjs, tools/fetch-places.mjs, tools/fetch-landmarks.mjs', url: 'https://overpass-api.de/', licence: 'ODbL', licence_note: '© OpenStreetMap contributors. Queried one request at a time with pauses, a generic user agent, and a second mirror as fallback.' },
  { id: 'copernicus-glo30', adapter: 'tools/fetch-dem.mjs', url: 'https://copernicus-dem-30m.s3.amazonaws.com/', licence: 'Free with attribution', licence_note: 'Copernicus GLO-30 DSM, read by HTTP range requests. A surface model: roofs and trees read as ground.' },
  { id: 'jrc-gsw', adapter: 'tools/fetch-gsw.mjs', url: 'https://global-surface-water.appspot.com/', licence: 'Free with attribution', licence_note: 'JRC Global Surface Water v1.4, 1984-2021, 30 m squares.' },
  { id: 'meta-hrsl', adapter: 'tools/make-pop.py', url: 'https://data.humdata.org/dataset/cambodia-high-resolution-population-density-maps-demographic-estimates', licence: 'CC BY 4.0', licence_note: 'Meta and CIESIN High Resolution Population Density Maps, Cambodia 2020 (khm_general_2020_csv.zip, 65 MB). HDX lists the dataset as Creative Commons Attribution.' },
  { id: 'mapillary', adapter: 'tools/fetch-panos.mjs', url: 'https://www.mapillary.com/', licence: 'CC BY-SA 4.0, credited per photo', licence_note: 'Needs a Mapillary token in the environment; the token is not written into any file.' },
  { id: 'dhrw', adapter: 'tools/fetch-dhrw.mjs', url: 'https://www.dhrw-cam.org/bulletintbl.php', licence: 'none stated', licence_note: 'dhrw-cam.org states no licence or terms of reuse on the pages read (data/SOURCES.md)..' },
  { id: 'open-meteo', adapter: 'tools/fetch-today.mjs', url: 'https://open-meteo.com/', licence: 'Free plan is for non-commercial use', licence_note: 'Weather model hours, a saved copy at build time. A model\'s values, not a gauge.' },
  { id: 'open-meteo-cams', adapter: 'tools/fetch-today.mjs', url: 'https://open-meteo.com/en/docs/air-quality-api', licence: 'CAMS data are free with attribution', licence_note: 'CAMS global air model through the Open-Meteo air-quality API, one cell of about 45 km.' },
  { id: 'openaq', adapter: 'live-worker /now (Phnom Penh only)', url: 'https://openaq.org/', licence: 'Per sensor provider, passed through in the reply', licence_note: 'Read through the Phnom Penh worker with a private key; a city without a worker has no sensors.' },
  { id: 'mapbox', adapter: 'src/touch/flow.js (from the phone, public token)', url: 'https://www.mapbox.com/', licence: 'Product Terms of 20 Oct 2026: without a paid order, traffic data is for internal evaluation', licence_note: 'City builds run with ARUN_NO_MAPBOX=1; live traffic is listed as unavailable.' },
  { id: 'psar-phnom-penh', adapter: 'tools/make-things.mjs (Phnom Penh only)', url: 'https://nanobotco.github.io/phnom-penh/', licence: 'CDLA-Permissive-2.0, © Overture Maps Foundation', licence_note: 'Places inside buildings; rows cover Phnom Penh only.' },
  { id: 'hand-made', adapter: 'none', url: null, licence: 'none stated', licence_note: 'Landmark photos and texts for Phnom Penh were made by hand.' },
];

// id, label, group, step that makes it, sources, expectation by profile: [status, note]
const V = (note = 'expected from the source') => ['verified', note], P = (n) => ['partial', n], U = (n) => ['unavailable', n];
const CAPS = [
  ['buildings', 'Building footprints and heights', 'geometry', 'buildings', ['overture-buildings'], { pp: V('189,258 footprints'), cam: V(), nogauge: V() }],
  ['roads', 'Main and secondary roads', 'geometry', 'streets', ['osm-overpass'], { pp: V(), cam: V(), nogauge: V() }],
  ['small-streets', 'Small streets', 'geometry', 'streets', ['osm-overpass'], { pp: V(), cam: V(), nogauge: V() }],
  ['water-outlines', 'River, lake and pond outlines', 'geometry', 'water', ['overture-water'], { pp: V(), cam: V(), nogauge: V() }],
  ['parks-worship', 'Parks and places of worship', 'geometry', 'streets', ['osm-overpass'], { pp: V(), cam: V(), nogauge: V() }],
  ['terrain', 'Ground heights', 'geometry', 'terrain', ['copernicus-glo30'], { pp: V(), cam: V(), nogauge: V() }],
  ['satellite-water', 'Satellite water record', 'geometry', 'terrain', ['jrc-gsw'], { pp: V(), cam: V(), nogauge: V() }],
  ['people', 'People per flood cell', 'geometry', 'pop', ['meta-hrsl'], { pp: V(), cam: V(), nogauge: V() }],
  ['traffic-lights', 'Traffic lights', 'geometry', 'signals', ['osm-overpass'], { pp: V(), cam: P('OSM maps few traffic lights in a small city'), nogauge: P('OSM maps few traffic lights in a small city') }],
  ['places', 'Schools, hospitals and markets', 'geometry', 'places', ['osm-overpass'], { pp: V(), cam: P('OSM coverage is thinner than in the capital'), nogauge: V() }],
  ['bus-lines', 'Bus lines and stops', 'geometry', 'buses', ['osm-overpass'], { pp: V(), cam: U('no bus relations expected in OSM'), nogauge: U('no bus relations expected in OSM') }],
  ['street-photos', '360 degree street photos at the junctions', 'geometry', 'panos', ['mapillary'], { pp: V(), cam: P('Mapillary coverage is uneven'), nogauge: P('Mapillary coverage is uneven') }],
  ['landmark-names', 'Landmark names in three languages', 'geometry', 'landmarks', ['osm-overpass'], { pp: V(), cam: P('names from OSM tags; Khmer and Thai names are often missing'), nogauge: P('names from OSM tags; Khmer and Thai names are often missing') }],
  ['landmark-photos', 'Landmark photos', 'geometry', null, ['hand-made'], { pp: V('made by hand'), cam: U('no permitted automatic source'), nogauge: U('no permitted automatic source') }],
  ['landmark-texts', 'Landmark texts', 'geometry', null, ['hand-made'], { pp: V('written by hand'), cam: U('texts stay a gap'), nogauge: U('texts stay a gap') }],
  ['street-names', 'Names of streets, parks and places of worship', 'geometry', 'things', ['osm-overpass'], { pp: V(), cam: P('many ways carry no name tag'), nogauge: P('many ways carry no name tag') }],
  ['place-cards', 'Places inside a tapped building', 'geometry', null, ['psar-phnom-penh'], { pp: V('59,782 places'), cam: U('Psar rows cover Phnom Penh only'), nogauge: U('Psar rows cover Phnom Penh only') }],
  ['river-readings', 'River readings at a gauge', 'observations', 'river', ['dhrw'], { pp: V('Chaktomuk'), cam: V('Kampong Cham gauge in the stored bulletins'), nogauge: U('no DHRW station expected at Siem Reap') }],
  ['river-section', 'Gauge cross-section and yearly chart', 'observations', 'river', ['dhrw'], { pp: V(), cam: P('chart feeds may not exist for this station'), nogauge: U('no gauge') }],
  ['weather-model', 'Weather model hours (saved copy)', 'observations', 'today', ['open-meteo'], { pp: V(), cam: V(), nogauge: V() }],
  ['air-model', 'Air model hours (saved copy)', 'observations', 'today', ['open-meteo-cams'], { pp: V(), cam: V(), nogauge: V() }],
  ['air-sensors', 'PM2.5 sensors reporting now', 'observations', null, ['openaq'], { pp: V('through the Phnom Penh worker'), cam: U('no worker for this city'), nogauge: U('no worker for this city') }],
  ['live-route', 'Live route for newer readings', 'observations', null, [], { pp: V('arun-live worker'), cam: U('no worker for this city'), nogauge: U('no worker for this city') }],
  ['live-traffic', 'Live traffic on main roads', 'observations', null, ['mapbox'], { pp: V('Mapbox, asked from the phone'), cam: U('Mapbox terms: evaluation only'), nogauge: U('Mapbox terms: evaluation only') }],
  ['river-forecast', 'River forecast against two plain guesses, scored', 'forecast', 'river', ['dhrw'], { pp: V(), cam: V('forecasts are in the stored bulletins'), nogauge: U('no gauge') }],
  ['storm-world', 'Simulated storm world on the city\'s own geometry', 'scenarios', 'page', [], { pp: V('Simulated'), cam: V('Simulated'), nogauge: V('Simulated') }],
  ['rise-scenario', 'Possible water level (What if)', 'scenarios', 'page', ['copernicus-glo30', 'jrc-gsw'], { pp: V(), cam: V(), nogauge: V() }],
  ['shadows', 'Shadows from the sun and the buildings', 'scenarios', 'page', [], { pp: V(), cam: V(), nogauge: V() }],
  ['reach', 'How far from here', 'scenarios', 'page', [], { pp: V(), cam: V(), nogauge: V() }],
  ['three-languages', 'English, Khmer and Thai on the page', 'localization', 'page', [], { pp: V(), cam: P('city names written by the session; no native review'), nogauge: P('city names written by the session; no native review') }],
  ['share-link', 'Share link that opens the same view', 'sharing', 'page', [], { pp: V(), cam: V(), nogauge: V() }],
  ['evidence-trail', 'Evidence words and source links', 'sharing', 'page', [], { pp: V(), cam: V(), nogauge: V() }],
];
const profKey = { 'phnom-penh': 'pp', cambodia: 'nogauge', 'cambodia-gauge': 'cam' }[profile];
const capabilities = CAPS.map(([cid, label, group, step, sources, ex]) => {
  const [status, note] = profKey ? ex[profKey] : ['unavailable', 'Template only; nothing built or expected yet.'];
  return { id: cid, label, group, step, sources, expected: { status, note }, got: null };
});

const half = { lon: 0.075, lat: 0.06 };
const KX = 111320 * Math.cos(lat * Math.PI / 180), KY = 110574;
const r4 = v => Math.round(v * 1e4) / 1e4;
let pack;
if (profile === 'phnom-penh') {
  pack = {
    schema: 'arun.city.pack.v1', id: 'phnom-penh', names: { en: 'Phnom Penh', km: 'ភ្នំពេញ', th: 'พนมเปญ' }, country: 'Cambodia',
    extent: { west: 104.85, south: 11.50, east: 105.00, north: 11.62 }, centre_box: { west: 104.875, south: 11.515, east: 104.95, north: 11.605 },
    origin: { lon: 104.93, lat: 11.56 }, timezone: { name: 'Asia/Phnom_Penh', utc_offset_minutes: 420 }, languages: ['en', 'km', 'th'],
    camera: { home: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 }, opening_from: { x: -900, y: 400, dist: 4200, az: -1.92, el: 0.2 }, rise: { x: -600, y: 700, dist: 15000, az: -0.3, el: 0.9 }, dc: { x: 0, y: 1800, h: 900 } },
    labels: ['central-market', 'royal-palace', 'wat-phnom', 'independence', 'russian-market', 'koh-pich', 'chroy-changvar', 'olympic'], anchor: 'central-market',
    sun: { lat: 11.5627, lon: 104.9349 }, traffic_extent: { x0: -12000, x1: 9000, y0: -9000, y1: 9000 },
    gauge: { station_code: '033401', name: { en: 'Chaktomuk', km: 'ចតុមុខ', th: 'จตุมุข' }, river: 'Bassac', marker: { lon: 104.9365, lat: 11.5628 }, marker_note: 'On the water where the rivers meet; a marker, not a surveyed position.' },
    live: { now: 'https://arun-live.nanobotco.workers.dev/now' }, psar: { url: 'https://nanobotco.github.io/phnom-penh/', name: 'Psar Phnom Penh' },
    weather_point: { lat: 11.5564, lon: 104.9282 }, height_centre_m: [-900, 300], data_dir: '../../data',
  };
} else {
  const g = arg('--gauge');
  let gauge = null;
  if (g) { const [code, en, km, th, river, glon, glat] = g.split(':'); gauge = { station_code: code, name: { en, km, th }, river, marker: { lon: +glon, lat: +glat }, marker_note: 'A marker placed on the river water beside the town; it is not a surveyed gauge position. The DHRW pages read give no coordinates.' }; }
  pack = {
    schema: 'arun.city.pack.v1', id, names, country: arg('--country', 'Cambodia'),
    extent: { west: r4(lon - half.lon), south: r4(lat - half.lat), east: r4(lon + half.lon), north: r4(lat + half.lat) },
    centre_box: { west: r4(lon - half.lon / 2), south: r4(lat - half.lat / 2), east: r4(lon + half.lon / 2), north: r4(lat + half.lat / 2) },
    origin: { lon, lat }, timezone: { name: arg('--tz', 'Asia/Phnom_Penh'), utc_offset_minutes: +arg('--offset', 420) },
    languages: ['en', 'km', 'th'],
    camera: { home: { x: 0, y: 0, dist: 9500, az: -0.3, el: 0.78 }, opening_from: { x: 0, y: 0, dist: 3600, az: -1.92, el: 0.2 }, rise: { x: 0, y: 0, dist: 13000, az: -0.3, el: 0.9 }, dc: { x: 0, y: 1800, h: 900 } },
    labels: [], anchor: null, sun: { lat, lon },
    traffic_extent: { x0: -Math.round(half.lon * KX), x1: Math.round(half.lon * KX), y0: -Math.round(half.lat * KY), y1: Math.round(half.lat * KY) },
    gauge, live: null, psar: null, weather_point: { lat, lon }, height_centre_m: [0, 0],
  };
  if (has('--lao')) pack.language_note = 'The local language is Lao; the page has English, Khmer and Thai only.';
  if (profile === 'template') pack.status = 'template';
}
pack.sources = SOURCES; pack.capabilities = capabilities;
if (arg('--note')) pack.note = arg('--note');
const dir = join(ROOT, 'cities', pack.id); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'city.json'), JSON.stringify(pack, null, 1) + '\n');
console.log('cities/' + pack.id + '/city.json', capabilities.filter(c => c.expected.status !== 'unavailable').length, 'capabilities expected to build of', capabilities.length);
