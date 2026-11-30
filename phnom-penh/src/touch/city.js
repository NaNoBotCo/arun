// The facts that make this page one city's page: the city pack's page-facing part (cities/<id>/city.json, put into the
// page by tools/build-touch.mjs as DATA.city and again as the small #arun-city tag, so that modules that need a value
// when they load can read it). A page built without a pack gets Phnom Penh's values below.
import { setSite } from '../kernels/site.js';
import { dayInCity } from '../kernels/river.js';

export const PHNOM_PENH = {
  id: 'phnom-penh',
  names: { en: 'Phnom Penh', km: 'ភ្នំពេញ', th: 'พนมเปญ' },
  tz: 'Asia/Phnom_Penh', offsetMin: 420,
  sun: { lat: 11.5627, lon: 104.9349 },
  camera: {
    pose: { x: -1700, y: 300, dist: 11500, az: -0.3, el: 0.78 },
    high: { x: -900, y: 400, dist: 4200, az: -1.92, el: 0.2 },
    rise: { x: -600, y: 700, dist: 15000, az: -0.3, el: 0.9 },
  },
  dc: { x: 0, y: 1800, h: 900 },
  labels: ['central-market', 'royal-palace', 'wat-phnom', 'independence', 'russian-market', 'koh-pich', 'chroy-changvar', 'olympic'],
  anchor: 'central-market',
  traffic_extent: { x0: -12000, x1: 9000, y0: -9000, y1: 9000 },
  gauge: { code: '033401', name: { en: 'Chaktomuk', km: 'ចតុមុខ', th: 'จตุมุข' }, river: 'Bassac', marker: { lon: 104.9365, lat: 11.5628 } },
  live: { now: 'https://arun-live.nanobotco.workers.dev/now' },
  psar: { url: 'https://nanobotco.github.io/phnom-penh/', name: 'Psar Phnom Penh' },
};

function read() {
  try { const e = typeof document !== 'undefined' && document.getElementById('arun-city'); return e ? JSON.parse(e.textContent) : null; } catch (e) { return null; }
}
const given = read();
export const city = given ? { ...PHNOM_PENH, ...given, camera: { ...PHNOM_PENH.camera, ...(given.camera || {}) } } : PHNOM_PENH;
// a pack with no river gauge or no live route says so with null; the defaults above must not fill those in
if (given) { if (!('gauge' in given)) city.gauge = null; if (!('live' in given)) city.live = null; if (!('psar' in given)) city.psar = null; }

setSite({ lat: city.sun.lat, lon: city.sun.lon, offsetMin: city.offsetMin });

export const utcOffsetMs = city.offsetMin * 60000;
export const tz = city.tz;
// the calendar day in this city for an instant
export const cityDay = (t = Date.now()) => dayInCity(t, utcOffsetMs);
// a clock time in this city
export const cityTime = (date, locale, opts = { hour: '2-digit', minute: '2-digit' }) => new Date(date).toLocaleTimeString(locale, { ...opts, timeZone: tz });

// Place names in the page's words: Phnom Penh's name and its river gauge's name become this city's, in each language.
// New words for a city page sit at the end of words.js; this only swaps names.
const PP_NAMES = { en: ['Phnom Penh', 'Chaktomuk'], km: ['ភ្នំពេញ', 'ចតុមុខ'], th: ['พนมเปญ', 'จตุมุข'] };
const RIVER = { en: 'River', km: 'ទន្លេ', th: 'แม่น้ำ' };
export function cityWords(WORDS) {
  if (city.id === 'phnom-penh') return WORDS;
  for (const L of Object.keys(PP_NAMES)) {
    const [pp, ck] = PP_NAMES[L], put = city.names[L] || city.names.en, gauge = city.gauge ? (city.gauge.name[L] || city.gauge.name.en) : null, W = WORDS[L];
    for (const k of Object.keys(W)) {
      if (typeof W[k] !== 'string') continue;
      let s = W[k].replace(new RegExp('(?<!Psar )' + pp, 'g'), put);
      if (gauge) s = s.split(ck).join(gauge);
      else if (s.includes(ck)) s = k === 'rvTitle' || k === 'riverNow' ? RIVER[L] : s.split(/(?<=[.។]) /).filter(x => !x.includes(ck)).join(' ') || s;   // no gauge: the card is just 'River'; a sentence about the gauge goes
      W[k] = s;
    }
  }
  return WORDS;
}
