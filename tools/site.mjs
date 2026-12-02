// The one publisher for the platform. From site/routes.mjs it writes, into docs/ (or --docs DIR):
//   index.html                    the front door (older #e02-style addresses move to the Laboratory from here)
//   observatory/ infrastructure/ evidence/     the section pages
//   laboratory/index.html         the Laboratory: the offline bundle built with links back to the platform
//   s/<story>/index.html          one share page per curated story
//   404.html, assets/, sitemap.xml, robots.txt, llms.txt
// Sibling apps (city/, phnom-penh/, resilience/) have their own builds. This tool reads them to check they are
// there and never writes inside their folders; it fails if one of their files changed during the run.
// Dates in sitemap.xml and llms.txt are each route's `updated` in the registry, not the day of the build.
//
//   node tools/site.mjs                    build into docs/
//   node tools/site.mjs --docs DIR         build into another folder (sibling apps are copied in from docs/ first)
//   node tools/site.mjs --cards            also remake the 1200×630 share cards (needs Chromium)
//   node tools/site.mjs --explicit-index   links end in index.html, for a preview opened without a web server
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync, statSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, ROUTES, BY_ID, STORIES, url, cityHash } from '../site/routes.mjs';
import { HASH_MOVES, KEEP } from '../site/legacy.mjs';
import { makePages } from '../site/pages.mjs';
import { PORTAL_FILES } from '../site/portal.mjs';
import { TOPICS, EXHIBIT_TOPICS, exhibitsByTopic, auditTaxonomy } from '../src/taxonomy.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const has = (k) => process.argv.includes(k);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SRC_DOCS = join(ROOT, 'docs');
const DOCS = resolve(arg('--docs', SRC_DOCS));
const explicitIndex = has('--explicit-index');
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])) : []);
const write = (rel, body) => { const f = join(DOCS, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, body); return f; };
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

// ----- sibling apps: copied in when building elsewhere, fingerprinted so the run can show it left them alone
const siblings = ROUTES.filter((r) => r.built === 'sibling');
if (DOCS !== SRC_DOCS) for (const r of siblings) cpSync(join(SRC_DOCS, r.path), join(DOCS, r.path), { recursive: true });
for (const r of siblings) if (!existsSync(join(DOCS, r.path, 'index.html'))) throw new Error(`site: ${r.path}index.html is missing. It is built by ${r.source}; this tool does not make it.`);
const fingerprint = () => Object.fromEntries(siblings.flatMap((r) => walk(join(DOCS, r.path)).map((f) => [relative(DOCS, f), sha(f)])));
const before = fingerprint();

// ----- words, data, test counts
const load = async (f) => (await import(join(ROOT, 'site/words', f))).default;
const words = {};
for (const l of SITE.locales) {
  words[l] = { ...(await load(`${l}.mjs`)) };
  if (existsSync(join(ROOT, 'site/words', `${l}-data.mjs`))) Object.assign(words[l], await load(`${l}-data.mjs`));
}
const city = JSON.parse(readFileSync(join(ROOT, 'site/data/city.json'), 'utf8'));
const readJson = (f) => (existsSync(join(ROOT, f)) ? JSON.parse(readFileSync(join(ROOT, f), 'utf8')) : null);
const kt = readJson('test/results/kernels.json'), bt = readJson('test/results/browser.json'), st = readJson('test/results/site.json');
const labTests = { kernel: kt ? Object.values(kt.files).reduce((a, f) => a + (f.pass || 0), 0) : 0, files: kt ? Object.keys(kt.files).length : 0, browser: bt ? bt.results.filter((x) => x.ok).length : 0 };
const siteTests = st ? { pass: st.results.filter((x) => x.ok).length, total: st.results.length } : null;

// ----- exhibits: names read from the exhibits themselves
const metas = {};
for (let i = 1; i <= 21; i++) { const id = 'e' + String(i).padStart(2, '0'); metas[id.toUpperCase()] = (await import(join(ROOT, 'src/exhibits', id + '.js'))).meta; }
const taxProblems = auditTaxonomy(Object.keys(metas));
if (taxProblems.length) throw new Error('site: taxonomy does not fit the registry: ' + taxProblems.join('; '));

// ----- the Laboratory: built with relative links to the platform, at a fixed build time
const labOut = join(ROOT, 'dist/site-lab');
// The Laboratory's build time is the time of the last commit that touched what it is built from, so publishing
// something else (the city page, say) leaves laboratory/index.html the same bytes.
const LAB_INPUTS = ['src', 'assets', 'tools/build.mjs', 'site/routes.mjs', 'test/results/kernels.json'];
const epoch = process.env.SOURCE_DATE_EPOCH || git('log', '-1', '--format=%ct', '--', ...LAB_INPUTS) || String(Math.floor(Date.parse(BY_ID.laboratory.updated + 'T00:00:00Z') / 1000));
execFileSync('node', [join(ROOT, 'tools/build.mjs'), '--platform', '../', ...(explicitIndex ? ['--platform-index'] : []), '--out', labOut], { cwd: ROOT, env: { ...process.env, SOURCE_DATE_EPOCH: epoch }, stdio: ['ignore', 'ignore', 'inherit'] });
{
  const r = BY_ID.laboratory, u = url(r), page = readFileSync(join(labOut, 'index.html'), 'utf8');
  const e = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const tags = `<link rel="canonical" href="${u}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE.siteName}">
<meta property="og:title" content="${e(r.title)}">
<meta property="og:description" content="${e(r.description)}">
<meta property="og:url" content="${u}">
<meta property="og:image" content="${SITE.origin + SITE.base + r.card}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${e(r.cardAlt)}">
<meta property="og:locale" content="en_US"><meta property="og:locale:alternate" content="km_KH"><meta property="og:locale:alternate" content="th_TH">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(r.title)}"><meta name="twitter:description" content="${e(r.description)}"><meta name="twitter:image" content="${SITE.origin + SITE.base + r.card}">`;
  const a = page.indexOf('<meta name="description"');
  if (a < 0) throw new Error('site: the Laboratory build has no description meta');
  const end = page.indexOf('>', a) + 1;
  write('laboratory/index.html', page.slice(0, end) + '\n' + tags + page.slice(end));
}

// ----- platform pages
// site/data/profile.summary.json, when it exists, becomes the "Measured on one laptop" table on Infrastructure.
// ARUN_PROFILE names another file (the site tests use it with a small sample).
const profileFile = process.env.ARUN_PROFILE || join(ROOT, 'site/data/profile.summary.json');
const profile = existsSync(profileFile) ? JSON.parse(readFileSync(profileFile, 'utf8')) : null;
const missing = new Set();
const { files } = makePages({
  words, city, labTests, siteTests, missing, explicitIndex,
  css: readFileSync(join(ROOT, 'site/shell.css'), 'utf8'),
  tokens: readFileSync(join(ROOT, 'src/styles/00-tokens.css'), 'utf8'),
  client: readFileSync(join(ROOT, 'site/shell.client.js'), 'utf8').replace(/<\/script/gi, '<\\/script'),
  riverMathSrc: readFileSync(join(ROOT, 'site/river-math.mjs'), 'utf8').replace(/^export /m, ''),
  obsClient: readFileSync(join(ROOT, 'site/observatory.client.js'), 'utf8').replace(/<\/script/gi, '<\\/script'),
  scaleClient: esbuild.buildSync({ entryPoints: [join(ROOT, 'site/scale.client.js')], bundle: true, format: 'iife', target: 'es2019', write: false, legalComments: 'none' }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
  profile,
});
for (const [rel, html] of Object.entries(files)) write(rel, html);
// Copy the exact local ES modules used by the portal; no dependency or CDN required.
for (const f of PORTAL_FILES) write('portal/' + f, readFileSync(join(ROOT, f), 'utf8'));

// ----- assets: the committed stills and the fonts the pages name
mkdirSync(join(DOCS, 'assets/fonts'), { recursive: true });
for (const f of readdirSync(join(ROOT, 'site/assets'))) if (/\.(jpg|webp|png|svg)$/.test(f)) copyFileSync(join(ROOT, 'site/assets', f), join(DOCS, 'assets', f));
for (const f of ['chakra-petch-700-latin.woff2', 'chakra-petch-700-thai.woff2', 'kantumruy-pro-khmer.woff2', 'atkinson-hyperlegible-400-latin.woff2', 'atkinson-hyperlegible-700-latin.woff2', 'noto-sans-thai-looped-thai.woff2']) copyFileSync(join(ROOT, 'assets/fonts', f), join(DOCS, 'assets/fonts', f));
for (const f of readdirSync(join(ROOT, 'assets/fonts'))) if (f.startsWith('OFL-')) copyFileSync(join(ROOT, 'assets/fonts', f), join(DOCS, 'assets/fonts', f));

// ----- share cards: committed under site/cards/, remade only with --cards
const cardList = [...ROUTES.filter((r) => r.built === 'platform').map((r) => ({ card: r.card, page: r.path, lab: r.id === 'laboratory' })), ...STORIES.map((s) => ({ card: `s/${s.id}/card.jpg`, page: `s/${s.id}/` }))];
if (has('--cards')) {
  const { serveSite } = await import('./serve-site.mjs');
  const { launchChromium } = await import('./chromium.mjs');
  const site = await serveSite(DOCS);
  const { browser } = await launchChromium();
  for (const c of cardList) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: 'dark', reducedMotion: 'reduce', locale: 'en-US' });
    const p = await ctx.newPage();
    await p.goto(site.url + c.page + (c.lab ? '#home' : '?card&lang=en'));
    if (c.lab) await p.addStyleTag({ content: '.topbar, .subnav { display: none !important; } .acts-band, .home-lab, .globe-hint, .ctas { visibility: hidden !important; } .hero-globe { top: 0 !important; height: 630px !important; } .hero { min-height: 630px !important; }' });
    await p.waitForTimeout(c.lab ? 2500 : 900);
    const out = join(ROOT, 'site/cards', c.card);
    mkdirSync(dirname(out), { recursive: true });
    await p.screenshot({ path: out, type: 'jpeg', quality: 86 });
    await ctx.close();
  }
  await browser.close();
  await site.close();
}
const noCard = [];
for (const c of cardList) {
  const from = join(ROOT, 'site/cards', c.card);
  if (existsSync(from)) { mkdirSync(dirname(join(DOCS, c.card)), { recursive: true }); copyFileSync(from, join(DOCS, c.card)); } else noCard.push(c.card);
}

// ----- sitemap, robots, llms.txt: from the registry, with each route's own date
const listed = [...ROUTES, ...STORIES.map((s) => ({ path: `s/${s.id}/`, updated: s.updated }))];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map((r) => `  <url><loc>${SITE.origin + SITE.base + r.path}</loc><lastmod>${r.updated}</lastmod></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE.origin + SITE.base}sitemap.xml\n`);
const R = city.river, en = words.en;
const fillEn = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] !== undefined ? v[k] : `{${k}}`));
write('llms.txt', `# ARUN · អរុណ · อรุณ

${SITE.lines[0]}

ARUN is a set of pages about one city, Phnom Penh, and the tools behind them. The city page is the way in. English, Khmer and Thai. ARUN is a working name; it means dawn.

## Pages

${ROUTES.map((r) => `- ${r.label.en === 'ARUN' ? 'Front door' : r.label.en}: ${url(r)} — ${r.description} (content of ${r.updated})`).join('\n')}

## What is measured, and what is not

- Measured: the river level at Chaktomuk, published each day by Cambodia's Department of Hydrology and River Works (DHRW). Stored reading: ${R.latest.level_m.toFixed(2)} m on ${R.latest.observed}. ${R.bulletins} of ${R.days_expected} days from ${R.first_day} to ${R.latest_day} are stored. DHRW states no licence on the pages read.
- Measured, from open data: ${city.counts.buildings.n} building outlines (Overture Maps ${city.counts.buildings.release.replace(/^Overture | buildings$/g, '')}), ${city.counts.traffic_lights.n} traffic lights, ${city.counts.bus_lines.n} bus lines and ${city.counts.bus_lines.stops} stops (OpenStreetMap), ${city.counts.street_photos.corners} corners with a 360° street photo (Mapillary, CC BY-SA 4.0).
- Calculated: building shadows; forecast scores (DHRW's average miss one, two and three days ahead: ${R.scores.map((s) => s.official_cm.toFixed(1)).join(', ')} cm over ${R.scores[0].n} forecasts).
- Simulated: the 48 hours of air, rain, street water and traffic on the city page; the storm in the storm forecasting sandbox; every facility in the resilience simulator; every place in the Laboratory.
- What if: the higher river on the city page. It is a scenario a person sets, not a forecast.
- Not connected: no rain gauge, street-water gauge, camera feed or city system. Nothing here has been tested in the field.

## Stories

${STORIES.map((s) => `- ${en[`home.story.${s.id}.t`]} (${en['ev.' + s.kind]}) ${SITE.origin + SITE.base}s/${s.id}/ — ${fillEn(en[`home.story.${s.id}.d`], { lights: city.counts.traffic_lights.n })}`).join('\n')}

## Laboratory

${SITE.lines[1]} Twenty-one experiments that run in the browser on fictional places, seeded and repeatable. The Laboratory page is one file whose own page settings block network requests; it opens offline. Each experiment exports a JSON run record checked against schemas/run-record.schema.json in the repository.

${exhibitsByTopic().map((t) => `${t.label.en}: ${t.ids.map((id) => `${metas[id].title} (${id})`).join(' · ')}.`).join('\n')}

Mathematical curiosities are research only: no city use is shown for them.

Older addresses such as ${SITE.origin + SITE.base}#e02 open ${SITE.origin + SITE.base}laboratory/#e02.

## Source and licences

Repository: ${SITE.repo}
Text CC BY 4.0, code MIT, fonts SIL OFL 1.1. Map data and photos carry their own licences, listed at ${url('evidence')}#sources.
`);

// ----- the migration manifest and the exhibit mapping, for the people publishing
const manifest = {
  base: SITE.base,
  routes: ROUTES.map((r) => ({ id: r.id, path: SITE.base + r.path, built: r.built, source: r.source || 'tools/site.mjs', updated: r.updated, card: SITE.base + r.card, aliases: r.aliases || [] })),
  stories: STORIES.map((s) => ({ id: s.id, share_page: `${SITE.base}s/${s.id}/`, opens: `${SITE.base}city/${cityHash(s.view)}`, label: s.kind })),
  hash_moves: Object.fromEntries(Object.entries(HASH_MOVES).map(([k, v]) => [`${SITE.base}#${k}`, SITE.base + v])),
  query_parameters_carried: KEEP,
  unknown_hash: 'the front door names it and lists the pages; the Laboratory shows its own not-found page',
  unknown_path: `${SITE.base}404.html`,
  storage: { 'localStorage arun.lang': 'en | km | th', 'localStorage arun.motion': 'full | reduced', 'localStorage arun.runs': 'saved Laboratory runs; same origin, so they follow the move to /laboratory/', 'sessionStorage arun.return': 'a city view link, set by the city page when it adopts the contract' },
  exhibits: Object.fromEntries(Object.keys(metas).map((id) => [id, { title: metas[id].title, technical_name: metas[id].subtitle || null, old: `${SITE.base}#${id.toLowerCase()}`, now: `${SITE.base}laboratory/#${id.toLowerCase()}`, topic: EXHIBIT_TOPICS[id].topic, tags: EXHIBIT_TOPICS[id].tags, question: EXHIBIT_TOPICS[id].q.en, level: EXHIBIT_TOPICS[id].level, city_subject: EXHIBIT_TOPICS[id].city ? EXHIBIT_TOPICS[id].city.subject : null, runs_city_model: false, research_only: !!(EXHIBIT_TOPICS[id].research || metas[id].researchOnly), data_status: metas[id].dataStatus, method_version: metas[id].methodVersion }])),
  topics: TOPICS.map((t) => ({ id: t.id, label: t.label.en })),
};
mkdirSync(join(ROOT, 'team/flagship'), { recursive: true });
writeFileSync(join(ROOT, 'team/flagship/migration-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// ----- siblings untouched?
const after = fingerprint();
const changed = Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k]);
if (changed.length) throw new Error('site: sibling files changed during the run: ' + changed.join(', '));

// ----- registry dates against the files' own history, as a notice
const notes = [];
if (DOCS === SRC_DOCS) for (const r of siblings) { const d = git('log', '-1', '--format=%cs', '--', `docs/${r.path}index.html`); if (d && d !== r.updated) notes.push(`${r.id}: registry says ${r.updated}, the file was last committed ${d}`); }
console.log(`site: ${Object.keys(files).length + 1} pages into ${relative(ROOT, DOCS) || '.'}/ · siblings left alone: ${siblings.map((r) => r.path).join(' ')} (${Object.keys(before).length} files) · lab ${(statSync(join(DOCS, 'laboratory/index.html')).size / 1024).toFixed(0)} KB · front door ${(statSync(join(DOCS, 'index.html')).size / 1024).toFixed(0)} KB`);
if (missing.size) console.log(`site: ${missing.size} strings fell back to English:\n  ` + [...missing].join('\n  '));
if (noCard.length) console.log('site: no share card yet for ' + noCard.join(', ') + ' (run with --cards)');
if (notes.length) console.log('site: dates to look at:\n  ' + notes.join('\n  '));
