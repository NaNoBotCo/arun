// The route registry. The global nav, the footer, each page's metadata, sitemap.xml and llms.txt are generated
// from this file by tools/site.mjs. A route that is not here is not published by that tool and is left alone.
//
// path          under the base path, with its trailing slash ('' is the front door)
// built         'platform'  made by tools/site.mjs
//               'sibling'   an app with its own build; tools/site.mjs reads it and does not write it
// source        where a sibling is built from, for the person publishing
// updated       the day the page's content last changed (not the day of a build). Set by hand with the change.
// aliases       older addresses that land here; hash aliases are handled in the browser (site/legacy.mjs)

export const SITE = {
  name: 'ARUN',
  siteName: 'NaNoBotCo',   // og:site_name, as on the city page and the other NaNoBotCo sites
  origin: 'https://nanobotco.github.io',
  base: '/arun/',
  repo: 'https://github.com/NaNoBotCo/arun',
  locales: ['en', 'km', 'th'],
  ogLocales: { en: 'en_US', km: 'km_KH', th: 'th_TH' },
  lines: ['A thousand tomorrows. One better today.', 'A laboratory for possible worlds.'],
};

export const ROUTES = [
  {
    id: 'home', path: '', built: 'platform', nav: false, category: 'platform', updated: '2026-12-02', card: 'card.jpg',
    label: { en: 'ARUN', km: 'អរុណ', th: 'อรุณ' },
    title: 'ARUN · A laboratory for possible worlds',
    description: 'Explore a calculated Earth, three mapped Cambodian cities, branching simulated futures and interactive mathematical instruments. English, Khmer, Thai.',
    cardAlt: 'Phnom Penh from above at first light, where the Tonle Sap, the Mekong and the Bassac meet, with the words See your city. See what could happen next.',
  },
  {
    id: 'city', path: 'city/', built: 'sibling', nav: true, primary: true, category: 'flagship', updated: '2026-12-02', card: 'city/card.jpg',
    source: 'branch touch-draft · phnom-penh/tools/site-touch.mjs',
    label: { en: 'City', km: 'ទីក្រុង', th: 'เมือง' },
    title: 'ARUN · Phnom Penh, ready for tomorrow',
    description: 'Phnom Penh as it is now, in 3D on the mapped city: the river at Chaktomuk as DHRW publishes it with a three-day forecast, air from sensors and a forecast, rain from a weather model, live traffic from Mapbox, building shadows from the sun, 360° street photos, and a card for each building, street, park or temple you tap. Behind “What if”: made-up events, each with how far ahead it is seen, and a simulated storm on the same map.',
  },
  {
    id: 'kampong-cham', path: 'city/kampong-cham/', built: 'sibling', nav: false, category: 'city', updated: '2026-12-02', card: 'city/kampong-cham/card.jpg',
    source: 'branch touch-draft · phnom-penh/tools/site-touch.mjs <docs> city/kampong-cham --city kampong-cham',
    label: { en: 'Kampong Cham', km: 'កំពង់ចាម', th: 'กำปงจาม' },
    title: 'ARUN · Kampong Cham, ready for tomorrow',
    description: 'Kampong Cham on the Mekong, made by the engine behind the Phnom Penh page from Kampong Cham’s own data in a timed build of 22 minutes: buildings, streets, ground heights, the satellite water record and the river gauge as DHRW publishes it. No street photos, bus lines or traffic lights were found for it; the page’s build record lists what is missing.',
  },
  {
    id: 'siem-reap', path: 'city/siem-reap/', built: 'sibling', nav: false, category: 'city', updated: '2026-12-02', card: 'city/siem-reap/card.jpg',
    source: 'branch touch-draft · phnom-penh/tools/site-touch.mjs <docs> city/siem-reap --city siem-reap',
    label: { en: 'Siem Reap', km: 'សៀមរាប', th: 'เสียมราฐ' },
    title: 'ARUN · Siem Reap, ready for tomorrow',
    description: 'Siem Reap, made by the engine behind the Phnom Penh page from Siem Reap’s own data in a timed build of 54 minutes with no step by hand: buildings, streets, ground heights, the satellite water record, traffic lights and 360° street photos at 23 corners. DHRW publishes no river gauge for Siem Reap, so the page has no river reading and no river-rise what-if.',
  },
  {
    id: 'observatory', path: 'observatory/', built: 'platform', nav: true, category: 'platform', updated: '2026-12-02', card: 'observatory/card.jpg',
    label: { en: 'Observatory', km: 'អង្កេតដ្ឋាន', th: 'หอสังเกตการณ์' },
    title: 'ARUN Observatory · Phnom Penh by the numbers that have a source',
    description: 'The river at Chaktomuk day by day since 1 October 2026, forecasts scored against the readings that followed, a retrospective temporal evidence ledger and downloadable receipts, counts from the mapped city, the gaps in the data, and corrections. Each number names its source and date.',
    cardAlt: 'A chart of the river level at Chaktomuk from 1 October to 30 November 2026, falling from the wet season.',
  },
  {
    id: 'laboratory', path: 'laboratory/', built: 'platform', nav: true, category: 'platform', updated: '2026-11-30', card: 'laboratory/card.jpg',
    label: { en: 'Laboratory', km: 'មន្ទីរពិសោធន៍', th: 'ห้องทดลอง' },
    title: 'ARUN Laboratory · a laboratory for possible worlds',
    description: 'Twenty-one experiments you can run in the browser, grouped by what they show: earth, water and sky; signals and sensing; possible futures; trust and resilience; mathematical curiosities. Fictional places, seeded and repeatable. Opens offline.',
    cardAlt: 'A night globe with the dawn line crossing it, and the words A laboratory for possible worlds.',
    aliases: ['#lab', '#tour', '#desk', '#trust', '#sources', '#compare', '#ideas', '#status', '#e01 … #e21'],
  },
  {
    id: 'infrastructure', path: 'infrastructure/', built: 'platform', nav: true, category: 'platform', updated: '2026-11-30', card: 'infrastructure/card.jpg',
    label: { en: 'Infrastructure', km: 'ហេដ្ឋារចនាសម្ព័ន្ធ', th: 'โครงสร้างพื้นฐาน' },
    title: 'ARUN Infrastructure · what runs today and what is proposed',
    description: 'For city services, utilities and data-center operators: what these pages compute today, and the sensing, warning and shared-computing design that is proposed and not yet built or tested in the field.',
    cardAlt: 'Two columns: what runs in these pages today, and what is proposed.',
  },
  {
    id: 'evidence', path: 'evidence/', built: 'platform', nav: true, category: 'platform', updated: '2026-11-30', card: 'evidence/card.jpg',
    label: { en: 'Evidence', km: 'ភស្តុតាង', th: 'หลักฐาน' },
    title: 'ARUN Evidence · sources, methods, limits and corrections',
    description: 'Each source these pages read, with its date, licence and limits; how a number is labelled measured, satellite, calculated, forecast, what-if, simulated or unavailable; test results; feed status; corrections.',
    cardAlt: 'A list of sources with the date each was checked and its licence.',
  },
  {
    id: 'phnom-penh', path: 'phnom-penh/', built: 'sibling', nav: false, category: 'sandbox', updated: '2026-11-30', card: 'phnom-penh/card.jpg',
    source: 'main · phnom-penh/tools/site.mjs',
    label: { en: 'Storm forecasting sandbox', km: 'កន្លែង​សាកល្បង​ព្យាករ​ព្យុះ', th: 'สนามทดลองพยากรณ์พายุ' },
    title: 'ARUN · Storm forecasting sandbox, Phnom Penh',
    description: 'An illustrative storm over the mapped city. Place proposed gauges and cameras, watch a 48-member forecast form, compare networks on storms set aside for testing, inspect the evidence behind a notice. One offline page.',
  },
  {
    id: 'resilience', path: 'resilience/', built: 'sibling', nav: false, category: 'sandbox', updated: '2026-11-30', card: 'resilience/card.jpg',
    source: 'main · phnom-penh/tools/site-resilience.mjs',
    label: { en: 'Infrastructure resilience simulator', km: 'កម្មវិធី​ក្លែង​ធ្វើ​ភាព​ធន់​នៃ​ហេដ្ឋារចនាសម្ព័ន្ធ', th: 'ตัวจำลองความทนทานของโครงสร้างพื้นฐาน' },
    title: 'ARUN · Infrastructure resilience simulator (synthetic)',
    description: 'Fictional facilities and synthetic data: how soon an alert arrives, what a data gap hides, and what a battery and a message cost when water, cold rooms, power, air sensors or links are disrupted.',
  },
];

export const BY_ID = Object.fromEntries(ROUTES.map((r) => [r.id, r]));
export const NAV = ROUTES.filter((r) => r.nav);
export const url = (r, extra = '') => SITE.origin + SITE.base + (typeof r === 'string' ? BY_ID[r].path : r.path) + extra;

// Curated stories: each opens one state of the city page through that page's own link format (#v=1&m=…&c=…&k=…&w=…),
// and each has its own share page at s/<id>/ so a pasted link shows its own picture and words.
// kind is the evidence word the story's main number carries on the city page.
export const STORIES = [
  { id: 'river', kind: 'measured', still: 'story-river.jpg', updated: '2026-11-30', view: { m: -440, cam: [709, 310, 5200, -0.3, 0.7], k: 'river', w: 'today' } },
  { id: 'air', kind: 'simulated', still: 'story-air.jpg', updated: '2026-11-30', view: { m: -460, cam: [-1700, 300, 11500, -0.3, 0.78], k: 'air' } },
  { id: 'movement', kind: 'simulated', still: 'story-movement.jpg', updated: '2026-11-30', view: { m: 130, cam: [-1700, 300, 9000, -0.3, 0.7], k: 'traffic' } },
  { id: 'futures', kind: 'whatif', still: 'story-futures.jpg', updated: '2026-11-30', view: { m: -440, cam: [-600, 700, 15000, -0.3, 0.9], k: 'water', rise: 9 } },
];
// w is the city page's world: 'today' is the real day; without it a link opens the simulated storm, as older links do
// rise is the Water card's raised river in metres (0–14 in steps of 0.5); a city page from before 30 Nov 2026 ignores it
export const cityHash = (v) => `#v=1&m=${v.m}&c=${v.cam.join(',')}${v.k ? '&k=' + v.k : ''}${v.rise ? '&rise=' + v.rise : ''}${v.w ? '&w=' + v.w : ''}`;
