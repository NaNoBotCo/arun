// The platform pages as HTML strings. tools/site.mjs calls makePages() and writes what it returns.
// A page is built for three languages at once: each string is three spans and CSS shows the chosen one
// (site/shell.css `.l`). Values counted from data are filled here; values that arrive in the browser
// (the live river and air checks) are filled by site/shell.client.js.
import { SITE, ROUTES, BY_ID, NAV, STORIES, cityHash } from './routes.mjs';
import { legacyScript, HASH_MOVES } from './legacy.mjs';
import { SOURCES, NOT_USED, CORRECTIONS } from './data/sources.mjs';
import { riverMath } from './river-math.mjs';

const LANGS = SITE.locales;
const LOC = { en: 'en-GB', km: 'km', th: 'th' };
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (iso, l) => new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC[l], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayShort = (iso, l) => new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC[l], { day: 'numeric', month: 'short', timeZone: 'UTC' });
const num = (n, l) => new Intl.NumberFormat(LOC[l]).format(n);
const m2 = (v) => (v === null || v === undefined ? '·' : v.toFixed(2));
const signed = (v) => (v === null || v === undefined ? '·' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2));
// a value that differs by language: D(iso) for a date, N(n) for a count
const D = (iso) => ({ __f: (l) => day(iso, l) });
const N = (n) => ({ __f: (l) => num(n, l) });
const FEED = 'https://arun-live.nanobotco.workers.dev/';
const GIBS = 'https://gibs.earthdata.nasa.gov';
const OBS_KEYS = ['rt.ask', 'rt.handle', 'rt.you', 'rt.dhrw', 'rt.line', 'rt.same', 'rt.tally', 'rain.note', 'rain.fail', 'rain.alt', 'rain.legend', 'clouds.alt', 'clouds.legend', 'obs.now.wait'];
const RUNTIME_KEYS = ['home.river.snap', 'home.river.checked', 'home.river.failed', 'home.river.old', 'home.river.on', 'home.river.next', 'obs.river.live.wait', 'obs.river.live.same', 'obs.river.live.newer', 'obs.river.live.fail', 'obs.now.wait', 'obs.now.fail', 'obs.now.air.none', 'obs.now.air.n', 'obs.now.at', 'evi.feed.ok', 'evi.feed.old', 'evi.feed.fail', 'evi.feed.wait', 'ev.none'];

export function makePages({ words, city, labTests, siteTests, css, tokens, client, riverMathSrc, obsClient, scaleClient = '', profile = null, missing, explicitIndex = false }) {
  const idx = explicitIndex ? 'index.html' : '';
  const fill = (s, vars, l) => s.replace(/\{(\w+)\}/g, (_, k) => {
    const v = vars ? vars[k] : undefined;
    if (v === undefined) return `{${k}}`;
    return esc(v && v.__f ? v.__f(l) : v);
  });
  const text = (key, l) => {
    if (words[l][key] === undefined) { missing.add(`${l}: ${key}`); return words.en[key] ?? key; }
    return words[l][key];
  };
  // T: one string in three languages. vars are escaped; the string itself is trusted copy and escaped too.
  const T = (key, vars) => LANGS.map((l) => `<span class="l" data-l="${l}"${l === 'en' ? '' : ` lang="${l}"`}>${fill(esc(text(key, l)), vars, l)}</span>`).join('');
  const TL = (obj) => LANGS.map((l) => `<span class="l" data-l="${l}"${l === 'en' ? '' : ` lang="${l}"`}>${esc(obj[l] ?? obj.en)}</span>`).join('');
  const TD = (iso, short) => LANGS.map((l) => `<span class="l" data-l="${l}"${l === 'en' ? '' : ` lang="${l}"`}>${esc((short ? dayShort : day)(iso, l))}</span>`).join('');
  const plain = (key, vars) => fill(text(key, 'en'), vars, 'en');
  const ev = (kind, attrs = '') => `<span class="ev ev-${kind}"${attrs}>${T('ev.' + kind)}</span>`;
  const rel = (depth) => '../'.repeat(depth);
  const href = (depth, id, extra = '') => rel(depth) + BY_ID[id].path + idx + extra;
  const home = (depth) => (depth ? rel(depth) + idx : explicitIndex ? 'index.html' : './');
  const cityLink = (depth, hash = '') => `${rel(depth)}city/${idx}${hash}`;
  const labLink = (depth, hash = '') => `${rel(depth)}laboratory/${idx}${hash}`;

  const fontFaces = (depth) => [
    ['ARUN Display', 'chakra-petch-700-latin.woff2', 700, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'],
    ['ARUN Display', 'chakra-petch-700-thai.woff2', 700, 'U+0E01-0E5B,U+200C-200D,U+25CC'],
    ['ARUN Display', 'kantumruy-pro-khmer.woff2', '100 700', 'U+1780-17FF,U+19E0-19FF,U+200B-200D,U+25CC'],
    ['ARUN Text', 'atkinson-hyperlegible-400-latin.woff2', 400, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'],
    ['ARUN Text', 'atkinson-hyperlegible-700-latin.woff2', 700, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'],
    ['ARUN Text', 'noto-sans-thai-looped-thai.woff2', '100 900', 'U+0E01-0E5B,U+200C-200D,U+25CC'],
    ['ARUN Text', 'kantumruy-pro-khmer.woff2', '100 700', 'U+1780-17FF,U+19E0-19FF,U+200B-200D,U+25CC'],
  ].map(([fam, file, weight, range]) => `@font-face{font-family:'${fam}';src:url(${rel(depth)}assets/fonts/${file}) format('woff2');font-weight:${weight};font-style:normal;font-display:swap;unicode-range:${range}}`).join('\n');

  const runtime = {};
  for (const l of LANGS) runtime[l] = Object.fromEntries(RUNTIME_KEYS.map((k) => [k, text(k, l)]));
  const R = city.river;
  const cfg = { feed: FEED, river: { observed: R.latest.observed, level: R.latest.level_m }, words: runtime };

  function head({ route, depth, title, desc, card, cardAlt, canonical, extra = '', front = false, noindex = false, hosts = '' }) {
    const canon = canonical || SITE.origin + SITE.base + route.path;
    const img = SITE.origin + SITE.base + card;
    const titles = LANGS.filter((l) => l !== 'en').map((l) => `<meta name="arun-title-${l}" content="${esc(route.label ? `${SITE.name} · ${route.label[l]}` : title)}">`).join('');
    return `<!doctype html>
<html lang="en" data-lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:${hosts}; font-src 'self'; connect-src ${FEED.slice(0, -1)}${hosts}; base-uri 'none'; form-action 'none'">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="arun-title-en" content="${esc(title)}">${titles}
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canon}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE.siteName}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canon}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(cardAlt || title)}">
<meta property="og:locale" content="en_US"><meta property="og:locale:alternate" content="km_KH"><meta property="og:locale:alternate" content="th_TH">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${img}">
<meta name="theme-color" content="#0b0d26">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%230b0d26'/%3E%3Ccircle cx='16' cy='30' r='12' fill='%23ffb84d'/%3E%3C/svg%3E">
${front ? `<script>${legacyScript()}</script>\n` : ''}<script>window.ARUN=${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>
<style>
${fontFaces(depth)}
${tokens}
:root{--c-meas:#2496c0;--c-fc:#c98420}
@media (prefers-color-scheme: light){:root:not([data-theme='dark']){--c-meas:#0369a1;--c-fc:#b86200}}
${css}
</style>
${extra}</head>`;
  }

  function header(depth, current) {
    const items = NAV.map((r) => `<li><a href="${r.id === 'city' ? cityLink(depth) : href(depth, r.id)}"${r.id === 'city' ? ` class="city" data-city="${cityLink(depth)}"` : ''}${r.id === current ? ' aria-current="page"' : ''}>${TL(r.label)}</a></li>`).join('');
    return `<a class="sr" href="#main">${T('skip')}</a>
<header class="top"><div class="top-in wrap">
<a class="brand" href="${home(depth)}" aria-label="ARUN"><span class="sun" aria-hidden="true"></span><span>ARUN</span></a>
<a class="city-pill" href="${cityLink(depth)}" data-city="${cityLink(depth)}">${TL(BY_ID.city.label)}</a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="drawer"><span aria-hidden="true">☰</span><span class="sr">${T('menu')}</span></button>
<div class="drawer" id="drawer">
<nav aria-label="ARUN"><ul class="nav">${items}</ul></nav>
<div class="tools"><div class="langs" role="group" aria-label="Language"><button type="button" data-code="en" aria-pressed="true">EN</button><button type="button" data-code="km" lang="km" aria-pressed="false">ខ្មែរ</button><button type="button" data-code="th" lang="th" aria-pressed="false">ไทย</button></div>
<button class="motion" type="button" aria-pressed="false"><span data-m="on">${T('motion.on')}</span><span data-m="off" hidden>${T('motion.off')}</span></button></div>
</div>
</div></header>
<hr class="dawnline" aria-hidden="true">`;
  }

  function footer(depth, route) {
    const pages = NAV.map((r) => `<li><a href="${r.id === 'city' ? cityLink(depth) : href(depth, r.id)}"${r.id === 'city' ? ` data-city="${cityLink(depth)}"` : ''}>${TL(r.label)}</a></li>`).join('');
    const also = ROUTES.filter((r) => r.category === 'sandbox').map((r) => `<li><a href="${href(depth, r.id)}">${TL(r.label)}</a></li>`).join('');
    return `<footer class="foot"><div class="wrap">
<div><p class="lines"><span>${T('line.1')}</span><span>${T('line.2')}</span></p><p class="small">${T('foot.name')}</p></div>
<div><h2>${T('foot.pages')}</h2><ul>${pages}</ul></div>
<div><h2>${T('foot.more')}</h2><ul>${also}<li><a href="${SITE.repo}">${T('foot.code')}</a></li></ul></div>
<div><p class="small">${T('foot.licence')}</p>${route ? `<p class="small">${T('updated', { date: D(route.updated) })}</p>` : ''}</div>
</div></footer>
<script>${client}</script>`;
  }

  const cardFace = (pic, title, sub, depth, top = '') => `<div class="cardface" aria-hidden="true"${pic ? ` style="--cardpic:url(${rel(depth)}assets/${pic})"` : ''}>${top}<b><span class="sun"></span>ARUN</b><strong>${title}</strong><em>${sub}</em></div>`;
  const pageHead = (h1, lede, depth) => `<div class="page-head wrap"><a class="btn quiet back" href="${cityLink(depth)}" data-back="${cityLink(depth)}" data-city="${cityLink(depth)}">← ${T('back.city')}</a><h1>${h1}</h1><p class="lede">${lede}</p></div>`;

  // the last three weeks at Chaktomuk and DHRW's forecast, drawn small: a picture of the same stored numbers
  function spark() {
    const S = R.series.slice(-21).filter((p) => p.level !== null), fc = R.latest.forecast.filter((f) => f.level !== null);
    const all = [...S.map((p) => p.level), ...fc.map((f) => f.level)], lo = Math.min(...all), hi = Math.max(...all), n = S.length + fc.length - 1;
    const X = (i) => (4 + i / n * 104).toFixed(1), Y = (v) => (36 - (v - lo) / (hi - lo || 1) * 32).toFixed(1);
    const a = S.map((p, i) => `${i ? 'L' : 'M'}${X(i)},${Y(p.level)}`).join(''), last = S.length - 1;
    const b = `M${X(last)},${Y(S[last].level)}` + fc.map((f, i) => `L${X(last + 1 + i)},${Y(f.level)}`).join('');
    return `<svg class="spark" viewBox="0 0 112 40" aria-hidden="true"><path d="${a}"/><path class="fc" d="${b}"/><circle class="now" cx="${X(last)}" cy="${Y(S[last].level)}" r="3.5"/></svg>`;
  }

  // ---------- front door ----------
  function frontDoor() {
    const r = BY_ID.home, f1 = R.latest.forecast[0];
    const portalCss = "<style>\n.portal-hero .hero-in{max-width:920px;gap:12px}.portal-hero h1{max-width:15ch;font-size:clamp(2.3rem,5.7vw,5rem);line-height:1.04}.portal-hero .portal-sub{font-size:clamp(1.12rem,2.1vw,1.65rem);color:#e5e5ff;margin:0;text-shadow:0 2px 10px #090b25}.portal-hero .ctas{margin:0}.portal-hero .place{letter-spacing:.12em}.portal-atlas{max-width:760px;border:1px solid #9da8e75c;border-radius:18px;overflow:hidden;padding:12px;background:linear-gradient(130deg,#11152eee,#11152ebd);box-shadow:0 16px 48px #06081970;backdrop-filter:blur(7px);color:#f1f2ff}.portal-atlas-head{display:flex;align-items:baseline;gap:6px 14px;flex-wrap:wrap}.portal-atlas-head h2{margin:0;font-size:clamp(1.1rem,2.2vw,1.6rem)}.portal-atlas-head>span,.portal-note{font-size:.78rem;color:#c8cbed}.portal-constellation{display:block;width:100%;height:auto;max-height:156px}.portal-cities{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.portal-city{display:flex;flex-direction:column;justify-content:space-between;gap:4px;padding:10px;border:1px solid #9da8e74d;border-radius:10px;text-decoration:none;color:#f1f2ff;background:#141a38}.portal-city:hover,.portal-city:focus-visible{border-color:#ffbf69;color:#fff;background:#20274e}.portal-flagship{border-color:#ffbf69}.portal-kicker{font-size:.73rem;letter-spacing:.07em;text-transform:uppercase;font-weight:700;color:var(--dawn-text)}.portal-city strong{font-size:clamp(.91rem,1.8vw,1.12rem);overflow-wrap:anywhere;line-height:1.3}.portal-city strong>span:last-child{color:#ffc670}.portal-number{font:700 clamp(1.15rem,3vw,1.9rem)/1.1 var(--font-data);color:#ffcb80}.portal-number small{font:400 .73rem/1.25 var(--font-text);display:block;color:#d8dcf5}.portal-note{margin:7px 0 0;max-width:none}.portal-doors{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:18px}.portal-door{display:flex;flex-direction:column;min-height:190px;padding:14px;border:1px solid var(--line);border-radius:16px;text-decoration:none;color:var(--fg);background:var(--panel)}.portal-door:hover,.portal-door:focus-visible{border-color:var(--dawn);color:var(--fg)}.portal-door svg{width:100%;max-height:85px;margin:4px 0;color:var(--water)}.portal-door:nth-child(2) svg{color:var(--jade)}.portal-door:nth-child(3) svg{color:var(--dawn-text)}.portal-door:nth-child(4) svg{color:var(--violet)}.portal-door h3{margin-top:auto}.portal-door p{color:var(--muted);font-size:.9rem;margin:5px 0 0}.portal-chain{display:flex;align-items:stretch;gap:8px;margin:18px 0 0}.portal-chain a{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:16px;border-radius:14px;border:1px solid var(--line);background:var(--panel);color:var(--fg);font-family:var(--font-display);font-size:1.15rem;font-weight:700;text-decoration:none;overflow-wrap:anywhere}.portal-chain a:hover{border-color:var(--dawn)}.portal-chain a span{font:400 .9rem/1.45 var(--font-text);color:var(--muted)}.portal-chain b{align-self:center;color:var(--dawn-text)}.portal-outcomes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:20px 0 8px;position:relative}.portal-outcomes:before{content:\"\";position:absolute;top:-12px;left:12%;right:12%;border-top:1px solid var(--dawn)}.portal-outcomes span{padding:8px;text-align:center;border-top:2px solid var(--dawn);font-size:.9rem;background:var(--panel)}.portal-story-river{margin:12px 0 18px}.portal-story-river .river-line{--fg:#f1f2ff;--muted:#c9cdf2;--line:#9da8e75c;--jade:#5cf0b0;--dawn-text:#ffc670}.portal-hero{min-height:calc(100svh - 56px)}@media(max-width:700px){.portal-doors{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-chain{flex-direction:column}.portal-chain b{line-height:1}.portal-outcomes{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-hero h1{font-size:clamp(2rem,7vw,3rem)}.portal-constellation{max-height:110px}.portal-city{padding:7px}.portal-kicker{font-size:.67rem}.portal-number{font-size:1.1rem}.portal-atlas{padding:8px}.portal-hero .hero-in{gap:8px}.portal-hero .btn{padding:9px 15px;min-height:44px}}@media(max-width:360px){.portal-cities{grid-template-columns:1fr}.portal-city{display:grid;grid-template-columns:1fr 1fr;align-items:center}.portal-city .portal-kicker{grid-column:1/-1}.portal-number{text-align:right}}@media(prefers-reduced-motion:reduce){.portal-city,.portal-door{transition:none}}\n</style>";
    const portalAtlas = "<div class=\"portal-atlas\"><div class=\"portal-atlas-head\"><h2><span class=\"l\" data-l=\"en\">Three cities. One engine.</span><span class=\"l\" data-l=\"km\" lang=\"km\">ទីក្រុងបី។ ម៉ាស៊ីនតែមួយ។</span><span class=\"l\" data-l=\"th\" lang=\"th\">สามเมือง หนึ่งระบบ</span></h2><span><span class=\"l\" data-l=\"en\">Cambodia · first three worlds</span><span class=\"l\" data-l=\"km\" lang=\"km\">កម្ពុជា · ពិភពបីដំបូង</span><span class=\"l\" data-l=\"th\" lang=\"th\">กัมพูชา · สามโลกแรก</span></span></div>\n<svg class=\"portal-constellation\" viewBox=\"0 0 620 190\" aria-hidden=\"true\"><defs><radialGradient id=\"portalGlow\"><stop stop-color=\"#ffbf69\" stop-opacity=\".45\"/><stop offset=\"1\" stop-color=\"#ffbf69\" stop-opacity=\"0\"/></radialGradient><pattern id=\"portalGrid\" width=\"28\" height=\"28\" patternUnits=\"userSpaceOnUse\"><path d=\"M28 0H0V28\" fill=\"none\" stroke=\"#9aa8eb\" stroke-opacity=\".12\"/></pattern></defs><rect width=\"620\" height=\"190\" fill=\"url(#portalGrid)\"/><path d=\"M356 -10C352 23 383 43 363 78S296 125 317 155 360 182 353 205M138 50Q186 76 220 85T317 155\" fill=\"none\" stroke=\"#55c8ed\" stroke-width=\"7\" opacity=\".24\"/><path d=\"M317 155Q400 94 368 65M317 155Q220 100 138 50M138 50Q242 18 368 65\" fill=\"none\" stroke=\"#ffcc84\" stroke-width=\"1.7\" stroke-dasharray=\"5 7\" opacity=\".8\"/><g fill=\"url(#portalGlow)\"><circle cx=\"317\" cy=\"155\" r=\"44\"/><circle cx=\"368\" cy=\"65\" r=\"34\"/><circle cx=\"138\" cy=\"50\" r=\"34\"/></g><g fill=\"none\" stroke=\"#ffca80\" opacity=\".65\"><circle cx=\"317\" cy=\"155\" r=\"20\"/><circle cx=\"368\" cy=\"65\" r=\"14\"/><circle cx=\"138\" cy=\"50\" r=\"14\"/></g><g fill=\"#ffdb9e\"><circle cx=\"317\" cy=\"155\" r=\"5\"/><circle cx=\"368\" cy=\"65\" r=\"4\"/><circle cx=\"138\" cy=\"50\" r=\"4\"/></g><g fill=\"#e4e8ff\" font-size=\"13\" font-family=\"system-ui\"><text x=\"335\" y=\"159\">Phnom Penh</text><text x=\"385\" y=\"68\">Kampong Cham</text><text x=\"155\" y=\"44\">Siem Reap</text></g><g stroke=\"#a796ff\" stroke-opacity=\".45\" fill=\"none\"><path d=\"M368 65Q440 16 526 29M317 155Q452 158 550 124M138 50Q77 18 35 65\" stroke-dasharray=\"3 8\"/><circle cx=\"526\" cy=\"29\" r=\"5\"/><circle cx=\"550\" cy=\"124\" r=\"5\"/><circle cx=\"35\" cy=\"65\" r=\"5\"/></g></svg>\n<div class=\"portal-cities\"><a class=\"portal-city portal-flagship\" href=\"city/\" data-city=\"city/\"><span class=\"portal-kicker\"><span class=\"l\" data-l=\"en\">Flagship</span><span class=\"l\" data-l=\"km\" lang=\"km\">ទីក្រុងគំរូ</span><span class=\"l\" data-l=\"th\" lang=\"th\">เมืองต้นแบบ</span></span><strong><span class=\"l\" data-l=\"en\">Phnom Penh</span><span class=\"l\" data-l=\"km\" lang=\"km\">ភ្នំពេញ</span><span class=\"l\" data-l=\"th\" lang=\"th\">พนมเปญ</span> <span aria-hidden=\"true\">↗</span></strong><span class=\"portal-number\">189 258 <small><span class=\"l\" data-l=\"en\">mapped buildings</span><span class=\"l\" data-l=\"km\" lang=\"km\">គ្រោងអគារក្នុងផែនទី</span><span class=\"l\" data-l=\"th\" lang=\"th\">โครงอาคารบนแผนที่</span></small></span></a><a class=\"portal-city\" href=\"city/kampong-cham/\" data-city=\"city/kampong-cham/\"><span class=\"portal-kicker\"><span class=\"l\" data-l=\"en\">Timed build</span><span class=\"l\" data-l=\"km\" lang=\"km\">ពេលវេលាសាងសង់</span><span class=\"l\" data-l=\"th\" lang=\"th\">เวลาสร้างระบบ</span></span><strong><span class=\"l\" data-l=\"en\">Kampong Cham</span><span class=\"l\" data-l=\"km\" lang=\"km\">កំពង់ចាម</span><span class=\"l\" data-l=\"th\" lang=\"th\">กำปงจาม</span> <span aria-hidden=\"true\">↗</span></strong><span class=\"portal-number\">22 <small><span class=\"l\" data-l=\"en\">minutes</span><span class=\"l\" data-l=\"km\" lang=\"km\">នាទី</span><span class=\"l\" data-l=\"th\" lang=\"th\">นาที</span></small></span></a><a class=\"portal-city\" href=\"city/siem-reap/\" data-city=\"city/siem-reap/\"><span class=\"portal-kicker\"><span class=\"l\" data-l=\"en\">Timed build</span><span class=\"l\" data-l=\"km\" lang=\"km\">ពេលវេលាសាងសង់</span><span class=\"l\" data-l=\"th\" lang=\"th\">เวลาสร้างระบบ</span></span><strong><span class=\"l\" data-l=\"en\">Siem Reap</span><span class=\"l\" data-l=\"km\" lang=\"km\">សៀមរាប</span><span class=\"l\" data-l=\"th\" lang=\"th\">เสียมราฐ</span> <span aria-hidden=\"true\">↗</span></strong><span class=\"portal-number\">54 <small><span class=\"l\" data-l=\"en\">minutes</span><span class=\"l\" data-l=\"km\" lang=\"km\">នាទី</span><span class=\"l\" data-l=\"th\" lang=\"th\">นาที</span></small></span></a></div><p class=\"portal-note\"><span class=\"l\" data-l=\"en\">Build times recorded by the project; local data coverage differs. Diagram is schematic.</span><span class=\"l\" data-l=\"km\" lang=\"km\">ពេលវេលាសាងសង់កត់ត្រាដោយគម្រោង។ ទិន្នន័យក្នុងតំបន់នីមួយៗខុសគ្នា។ រូបនេះជាគំនូសតាង។</span><span class=\"l\" data-l=\"th\" lang=\"th\">เวลาสร้างตามบันทึกของโครงการ ข้อมูลแต่ละเมืองมีไม่เท่ากัน ภาพเป็นแผนผัง</span></p></div>";
    const portalDoors = "<section class=\"sheet portal-worlds\" id=\"more\"><div class=\"wrap\"><h2><span class=\"l\" data-l=\"en\">Follow your curiosity.</span><span class=\"l\" data-l=\"km\" lang=\"km\">តាមដានការចង់ដឹងរបស់អ្នក។</span><span class=\"l\" data-l=\"th\" lang=\"th\">ออกเดินทางตามความอยากรู้</span></h2><div class=\"portal-doors\">\n<a class=\"portal-door\" href=\"laboratory/#lab\"><span class=\"portal-kicker\">01</span><svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M6 40H36Q58 40 92 9M36 40Q60 40 92 27M36 40H92M36 40Q60 40 92 57M36 40Q58 40 92 74\"/></svg><h3><span class=\"l\" data-l=\"en\">What if?</span><span class=\"l\" data-l=\"km\" lang=\"km\">ចុះបើ?</span><span class=\"l\" data-l=\"th\" lang=\"th\">ถ้าหาก?</span></h3><p><span class=\"l\" data-l=\"en\">Run 21 experiments</span><span class=\"l\" data-l=\"km\" lang=\"km\">សាកល្បង 21 ពិសោធន៍</span><span class=\"l\" data-l=\"th\" lang=\"th\">เล่นการทดลอง 21 แบบ</span> →</p></a><a class=\"portal-door\" href=\"observatory/\"><span class=\"portal-kicker\">02</span><svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M0 44Q9 4 20 44T40 44T60 44T80 44T100 44\"/><path d=\"M0 58Q15 28 30 58T60 58T90 58\" opacity=\".5\"/></svg><h3><span class=\"l\" data-l=\"en\">What is real?</span><span class=\"l\" data-l=\"km\" lang=\"km\">អ្វីជាការពិត?</span><span class=\"l\" data-l=\"th\" lang=\"th\">อะไรคือความจริง?</span></h3><p><span class=\"l\" data-l=\"en\">Read the signals of a city</span><span class=\"l\" data-l=\"km\" lang=\"km\">អានសញ្ញានៃទីក្រុង</span><span class=\"l\" data-l=\"th\" lang=\"th\">อ่านสัญญาณของเมือง</span> →</p></a><a class=\"portal-door\" href=\"infrastructure/\"><span class=\"portal-kicker\">03</span><svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M10 15L50 40 90 15M10 65L50 40 90 65M50 6V74\"/><circle cx=\"50\" cy=\"40\" r=\"12\"/><circle cx=\"10\" cy=\"15\" r=\"4\"/><circle cx=\"90\" cy=\"15\" r=\"4\"/><circle cx=\"10\" cy=\"65\" r=\"4\"/><circle cx=\"90\" cy=\"65\" r=\"4\"/></svg><h3><span class=\"l\" data-l=\"en\">What could scale?</span><span class=\"l\" data-l=\"km\" lang=\"km\">អ្វីអាចពង្រីកបាន?</span><span class=\"l\" data-l=\"th\" lang=\"th\">อะไรขยายผลได้?</span></h3><p><span class=\"l\" data-l=\"en\">Compare shared computing</span><span class=\"l\" data-l=\"km\" lang=\"km\">ប្រៀបធៀបការគណនារួម</span><span class=\"l\" data-l=\"th\" lang=\"th\">เปรียบเทียบการประมวลผลร่วมกัน</span> →</p></a><a class=\"portal-door\" href=\"evidence/\"><span class=\"portal-kicker\">04</span><svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><circle cx=\"50\" cy=\"40\" r=\"31\"/><circle cx=\"50\" cy=\"40\" r=\"19\"/><path d=\"M36 40L46 50 65 29\"/></svg><h3><span class=\"l\" data-l=\"en\">How do we know?</span><span class=\"l\" data-l=\"km\" lang=\"km\">តើយើងដឹងដោយរបៀបណា?</span><span class=\"l\" data-l=\"th\" lang=\"th\">เรารู้ได้อย่างไร?</span></h3><p><span class=\"l\" data-l=\"en\">Inspect sources and limits</span><span class=\"l\" data-l=\"km\" lang=\"km\">ពិនិត្យប្រភពនិងដែនកំណត់</span><span class=\"l\" data-l=\"th\" lang=\"th\">ตรวจสอบแหล่งข้อมูลและข้อจำกัด</span> →</p></a></div></div></section>";
    const portalPartners = "<section class=\"sheet dawn portal-partners\"><div class=\"wrap\"><p class=\"portal-kicker\"><span class=\"l\" data-l=\"en\">From prototype to public utility · proposed</span><span class=\"l\" data-l=\"km\" lang=\"km\">ពីគំរូសាកល្បងទៅសេវាសាធារណៈ · សំណើ</span><span class=\"l\" data-l=\"th\" lang=\"th\">จากต้นแบบสู่บริการสาธารณะ · แนวคิด</span></p><h2><span class=\"l\" data-l=\"en\">Built to travel. Designed to work together.</span><span class=\"l\" data-l=\"km\" lang=\"km\">បង្កើតដើម្បីពង្រីក។ រចនាដើម្បីធ្វើការរួមគ្នា។</span><span class=\"l\" data-l=\"th\" lang=\"th\">สร้างให้ขยายไปได้ ออกแบบให้ทำงานร่วมกัน</span></h2><div class=\"portal-chain\"><a href=\"https://motdang.net/\">Motdang<span><span class=\"l\" data-l=\"en\">Models · software · sensors</span><span class=\"l\" data-l=\"km\" lang=\"km\">ម៉ូដែល · កម្មវិធី · ឧបករណ៍ចាប់សញ្ញា</span><span class=\"l\" data-l=\"th\" lang=\"th\">แบบจำลอง · ซอฟต์แวร์ · เซนเซอร์</span></span></a><b aria-hidden=\"true\">+</b><a href=\"https://hongdam.net/\">Hongdam<span><span class=\"l\" data-l=\"en\">Regional project partnerships</span><span class=\"l\" data-l=\"km\" lang=\"km\">ភាពជាដៃគូគម្រោងក្នុងតំបន់</span><span class=\"l\" data-l=\"th\" lang=\"th\">พันธมิตรโครงการระดับภูมิภาค</span></span></a><b aria-hidden=\"true\">+</b><a href=\"infrastructure/\"><span class=\"l\" data-l=\"en\">Local infrastructure</span><span class=\"l\" data-l=\"km\" lang=\"km\">ហេដ្ឋារចនាសម្ព័ន្ធមូលដ្ឋាន</span><span class=\"l\" data-l=\"th\" lang=\"th\">โครงสร้างพื้นฐานในพื้นที่</span><span><span class=\"l\" data-l=\"en\">Compute · storage · operations</span><span class=\"l\" data-l=\"km\" lang=\"km\">ការគណនា · ការផ្ទុក · ប្រតិបត្តិការ</span><span class=\"l\" data-l=\"th\" lang=\"th\">ประมวลผล · จัดเก็บ · ปฏิบัติการ</span></span></a></div><div class=\"portal-outcomes\"><span><span class=\"l\" data-l=\"en\">Water &amp; weather</span><span class=\"l\" data-l=\"km\" lang=\"km\">ទឹក និងអាកាសធាតុ</span><span class=\"l\" data-l=\"th\" lang=\"th\">น้ำและอากาศ</span></span><span><span class=\"l\" data-l=\"en\">Resilient services</span><span class=\"l\" data-l=\"km\" lang=\"km\">សេវាធន់នឹងវិបត្តិ</span><span class=\"l\" data-l=\"th\" lang=\"th\">บริการที่รับมือวิกฤต</span></span><span><span class=\"l\" data-l=\"en\">Research &amp; planning</span><span class=\"l\" data-l=\"km\" lang=\"km\">ស្រាវជ្រាវ និងផែនការ</span><span class=\"l\" data-l=\"th\" lang=\"th\">วิจัยและวางแผน</span></span><span><span class=\"l\" data-l=\"en\">Recurring compute</span><span class=\"l\" data-l=\"km\" lang=\"km\">ការគណនាបន្ត</span><span class=\"l\" data-l=\"th\" lang=\"th\">งานประมวลผลต่อเนื่อง</span></span></div><p class=\"small muted\"><span class=\"l\" data-l=\"en\">A proposed collaboration model, not a claim of installed sensors, contracted customers or deployed shared infrastructure.</span><span class=\"l\" data-l=\"km\" lang=\"km\">គំរូសហការដែលបានស្នើ មិនមែនជាការអះអាងថាមានឧបករណ៍ចាប់សញ្ញា អតិថិជនតាមកិច្ចសន្យា ឬហេដ្ឋារចនាសម្ព័ន្ធរួមដែលដំណើរការរួចទេ។</span><span class=\"l\" data-l=\"th\" lang=\"th\">รูปแบบความร่วมมือที่เสนอ ไม่ได้อ้างว่ามีเซนเซอร์ติดตั้งแล้ว ลูกค้าตามสัญญา หรือโครงสร้างพื้นฐานร่วมที่ใช้งานจริง</span></p></div></section>";
    const portalIntro = "<p class=\"place\"><span class=\"l\" data-l=\"en\">ARUN · A region of possibilities</span><span class=\"l\" data-l=\"km\" lang=\"km\">អរុណ · តំបន់នៃលទ្ធភាព</span><span class=\"l\" data-l=\"th\" lang=\"th\">อรุณ · ภูมิภาคแห่งความเป็นไปได้</span></p><h1><span class=\"l\" data-l=\"en\">A thousand tomorrows. One better today.</span><span class=\"l\" data-l=\"km\" lang=\"km\">ថ្ងៃស្អែករាប់ពាន់។ ថ្ងៃនេះដែលល្អជាង។</span><span class=\"l\" data-l=\"th\" lang=\"th\">พรุ่งนี้นับพัน วันนี้ที่ดีกว่า</span></h1><p class=\"portal-sub\"><span class=\"l\" data-l=\"en\">A laboratory for possible worlds.</span><span class=\"l\" data-l=\"km\" lang=\"km\">មន្ទីរពិសោធន៍សម្រាប់ពិភពលោកដែលអាចកើតមាន។</span><span class=\"l\" data-l=\"th\" lang=\"th\">ห้องทดลองของโลกที่เป็นไปได้</span></p>";
    // Preserve explicit index mode for the offline preview as well as normal Pages links.
    const portalLinks = (markup) => explicitIndex ? markup.replace(/href="(city\/[^"#]*|laboratory\/|observatory\/|infrastructure\/|evidence\/)(#[^"]*)?"/g, (_, path, hash) => 'href="' + path + 'index.html' + (hash || '') + '"').replace(/data-city="(city\/[^"]*)"/g, (_, path) => 'data-city="' + path + 'index.html"') : markup;

    const riverView = cityHash(STORIES.find((s) => s.id === 'river').view);
    const stories = STORIES.map((s) => `<a class="card" href="${cityLink(0, cityHash(s.view))}" data-city="${cityLink(0, cityHash(s.view))}" data-story="${s.id}">
<img src="assets/${s.still}" width="960" height="600" alt="" loading="lazy" decoding="async">
<span class="in">${ev(s.kind)}<h3>${T(`home.story.${s.id}.t`)}</h3><p>${T(`home.story.${s.id}.d`, { lights: N(city.counts.traffic_lights.n) })}</p><span class="go">${T('open.city')} →</span></span></a>`).join('\n');
    const doors = ['observatory', 'laboratory', 'infrastructure', 'evidence'].map((id) => `<a class="card door" href="${href(0, id)}"><span class="in"><span class="mark ${id.slice(0, 3)}" aria-hidden="true"></span><h3>${TL(BY_ID[id].label)}</h3><p>${id === 'laboratory' ? `${T('line.2')} ` : ''}${T('home.door.' + id)}</p></span></a>`).join('\n');
    const all = NAV.map((n) => `<li><a href="${n.id === 'city' ? cityLink(0) : href(0, n.id)}">${TL(n.label)}</a></li>`).join('');
    return head({ route: r, depth: 0, title: r.title, desc: r.description, card: r.card, cardAlt: r.cardAlt, front: true, extra: '<link rel="preload" as="image" href="assets/hero-wide.jpg" media="(min-width: 901px), (orientation: landscape)">\n<link rel="preload" as="image" href="assets/hero-tall.jpg" media="(max-width: 900px) and (orientation: portrait)">\n' + portalCss }) + `
<body>
<div class="hero-pic" aria-hidden="true"><picture><source media="(max-width: 900px) and (orientation: portrait)" srcset="assets/hero-tall.jpg" width="900" height="1300"><img src="assets/hero-wide.jpg" width="1600" height="900" alt="" fetchpriority="high" decoding="async"></picture></div>
<div class="front">
${header(0, 'home')}
<main id="main">
<section class="hero portal-hero"><div class="wrap"><div class="hero-in">
${portalIntro}
<div class="unknown" role="status"><b>${T('home.unknown.t', { name: '\u0001' }).replace(/\u0001/g, '<span data-unknown-name></span>')}</b><span> ${T('home.unknown.d')}</span><ul>${all}</ul></div>
<div class="ctas"><a class="btn gold" id="cta" href="${cityLink(0)}" data-city="${cityLink(0)}">${T('cta.city')}</a><a class="btn quiet" href="${labLink(0, '#lab')}"><span class="l" data-l="en">Enter the laboratory</span><span class="l" data-l="km" lang="km">ចូលមន្ទីរពិសោធន៍</span><span class="l" data-l="th" lang="th">เข้าสู่ห้องทดลอง</span></a></div>
${portalLinks(portalAtlas.replace("189 258", city.counts.buildings.n.toLocaleString("en-GB")))}
</div></div></section>
<p class="cap wrap">${T('home.hero.cap', { n: N(city.counts.buildings.n) })}</p>
</main>
</div>
${portalLinks(portalDoors)}
${portalLinks(portalPartners)}
<section class="sheet" id="stories"><div class="wrap"><h2><span class="l" data-l="en">Inside Phnom Penh</span><span class="l" data-l="km" lang="km">នៅក្នុងភ្នំពេញ</span><span class="l" data-l="th" lang="th">ภายในพนมเปญ</span></h2><div class="portal-story-river"><a class="river-line" href="${cityLink(0, riverView)}" data-city="${cityLink(0, riverView)}">
${spark()}<span class="big"><span class="lab">${T('home.river.label')}</span><span class="v"><span data-river="level">${m2(R.latest.level_m)}</span> m</span><span data-river="ev" class="ev ev-measured">${T('ev.measured')}</span></span>
<span class="sub"><span data-river="date">${T('home.river.on', { date: D(R.latest.observed) })}</span> · ${T('home.river.src')}</span>
${f1 ? `<span class="sub more"><span class="ev ev-forecast">${T('ev.forecast')}</span> <span data-river="next">${T('home.river.next', { date: D(f1.valid), v: m2(f1.level) })}</span></span>` : ''}
<span class="sub more" data-live="river" data-mode="line" role="status">${T('home.river.snap')}</span>
</a>
</div><div class="grid">${stories}</div></div></section>
<section class="sheet dawn" id="how"><div class="wrap"><h2>${T('home.how')}</h2>
<ol class="steps">
<li>${ev('measured')}<h3>${T('home.how.1.t')}</h3><p>${T('home.how.1.d')}</p></li>
<li>${ev('calculated')}<h3>${T('home.how.2.t')}</h3><p>${T('home.how.2.d')}</p></li>
<li>${ev('whatif')} ${ev('simulated')}<h3>${T('home.how.3.t')}</h3><p>${T('home.how.3.d')}</p></li>
</ol>
<p><a href="${href(0, 'evidence')}">${T('home.how.more')} →</a></p></div></section>
${cardFace('hero-wide.jpg', esc(words.en['line.1']), esc(words.en['line.2']), 0)}
${footer(0, r)}
</body></html>
`;
  }

  // ---------- observatory ----------
  function riverChart() {
    const S = R.series, last = S[S.length - 1], fc = last.forecast.filter((f) => f.level !== null);
    const days = [];
    const t0 = Date.parse(S[0].date + 'T00:00:00Z');
    const endIso = fc.length ? fc[fc.length - 1].valid : last.date;
    const nDays = Math.round((Date.parse(endIso + 'T00:00:00Z') - t0) / 864e5);
    for (let i = 0; i <= nDays; i++) days.push(new Date(t0 + i * 864e5).toISOString().slice(0, 10));
    const byDate = new Map(S.map((p) => [p.date, p.level]));
    const vals = [...S.map((p) => p.level).filter((v) => v !== null), ...fc.map((f) => f.level)];
    const lo = Math.floor(Math.min(...vals)), hi = Math.ceil(Math.max(...vals));
    const W = 760, H = 320, L = 46, Rr = 96, Tp = 18, B = 34;
    const X = (i) => L + (i / nDays) * (W - L - Rr), Y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B);
    let d = '', pen = false;
    days.forEach((iso, i) => { const v = byDate.get(iso); if (v === null || v === undefined) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
    const known = days.map((iso, i) => [i, byDate.get(iso)]).filter(([, v]) => v !== null && v !== undefined);
    const area = `M${X(known[0][0]).toFixed(1)},${(H - B).toFixed(1)}` + known.map(([i, v]) => `L${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('') + `L${X(known[known.length - 1][0]).toFixed(1)},${(H - B).toFixed(1)}Z`;
    const li = days.indexOf(last.date);
    const fd = `M${X(li).toFixed(1)},${Y(last.level).toFixed(1)}` + fc.map((f) => `L${X(days.indexOf(f.valid)).toFixed(1)},${Y(f.level).toFixed(1)}`).join('');
    const yt = []; for (let v = lo; v <= hi; v++) yt.push(v);
    const xt = days.map((iso, i) => ({ iso, i })).filter(({ iso }) => iso.endsWith('-01') || iso.endsWith('-15'));
    const lx = X(days.length - 1);
    const pts = days.map((iso, i) => ({ d: iso, v: byDate.get(iso) ?? null, f: (fc.find((f) => f.valid === iso) || {}).level ?? null, x: +X(i).toFixed(1) }));
    const svgText = (x, y, key, cls, anchor = 'start') => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${LANGS.map((l) => `<tspan class="l" data-l="${l}">${esc(text(key, l))}</tspan>`).join('')}</text>`;
    return `<figure><div class="chartbox" style="position:relative">
<svg class="chart" id="riverchart" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="rc-t"><title id="rc-t">${esc(plain('obs.river.chart.alt', { first: day(S[0].date, 'en'), last: day(last.date, 'en') }))}</title>
<style>.g{stroke:var(--grid);stroke-width:1}.ax{fill:var(--muted);font:12px var(--font-data)}.lb{fill:var(--fg);font:700 13px var(--font-text)}.m{fill:none;stroke:var(--c-meas);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.f{fill:none;stroke:var(--c-fc);stroke-width:2;stroke-dasharray:5 4;stroke-linecap:round}.dot{stroke:var(--panel-solid);stroke-width:2}.x{stroke:var(--fg);stroke-width:1;opacity:.5}</style>
${yt.map((v) => `<line class="g" x1="${L}" x2="${W - Rr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`).join('')}
${xt.map(({ iso, i }) => `<text class="ax" x="${X(i).toFixed(1)}" y="${H - 12}" text-anchor="middle">${LANGS.map((l) => `<tspan class="l" data-l="${l}">${esc(dayShort(iso, l))}</tspan>`).join('')}</text>`).join('')}
<defs><linearGradient id="rc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c-meas)" stop-opacity="0.3"/><stop offset="1" stop-color="var(--c-meas)" stop-opacity="0"/></linearGradient></defs>
<path fill="url(#rc-g)" d="${area}"/><path class="m" d="${d}"/><path class="f" d="${fd}"/>
<circle class="dot" cx="${X(li).toFixed(1)}" cy="${Y(last.level).toFixed(1)}" r="5" fill="var(--c-meas)"/>
${fc.length ? `<circle class="dot" cx="${lx.toFixed(1)}" cy="${Y(fc[fc.length - 1].level).toFixed(1)}" r="5" fill="var(--c-fc)"/>` : ''}
${svgText(X(Math.round(li * 0.42)), Y(byDate.get(days[Math.round(li * 0.42)]) ?? last.level) - 14, 'ev.measured', 'lb')}
${svgText(lx + 10, Y(last.level) - 6, 'ev.forecast', 'lb')}
<text class="ax" x="${(lx + 10).toFixed(1)}" y="${(Y(last.level) + 10).toFixed(1)}">${m2(last.level)} → ${fc.length ? m2(fc[fc.length - 1].level) : ''} m</text>
<line class="x" id="rc-x" y1="${Tp}" y2="${H - B}" x1="-10" x2="-10"/>
</svg>
<div id="rc-tip" class="tip" hidden></div></div>
<figcaption>${T('obs.river.chart')} · ${ev('measured')} ${ev('forecast')} · ${esc(R.provider.split('·').pop().trim())}</figcaption></figure>
<style>.tip{position:absolute;top:8px;pointer-events:none;background:var(--panel-solid);border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-size:.9rem;box-shadow:var(--shadow);white-space:nowrap}.tip b{font-family:var(--font-data)}</style>
<script>(function(){var P=${JSON.stringify(pts)},s=document.getElementById('riverchart'),x=document.getElementById('rc-x'),t=document.getElementById('rc-tip');if(!s)return;
var W=${W},LOC={en:'en-GB',km:'km',th:'th'},lab=${JSON.stringify(Object.fromEntries(LANGS.map((l) => [l, [text('ev.measured', l), text('ev.forecast', l), text('obs.river.gap', l)]])))};
function at(e){var r=s.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*W,b=P[0];for(var i=0;i<P.length;i++)if(Math.abs(P[i].x-px)<Math.abs(b.x-px))b=P[i];
var l=document.documentElement.getAttribute('data-lang')||'en',d=new Date(b.d+'T00:00:00Z').toLocaleDateString(LOC[l],{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
x.setAttribute('x1',b.x);x.setAttribute('x2',b.x);t.hidden=false;t.textContent='';var n=document.createElement('span');n.textContent=d+' · ';t.appendChild(n);var v=document.createElement('b');
v.textContent=b.v!==null?b.v.toFixed(2)+' m':b.f!==null?b.f.toFixed(2)+' m':'·';t.appendChild(v);var k=document.createElement('span');k.textContent=' · '+(b.v!==null?lab[l][0]:b.f!==null?lab[l][1]:lab[l][2]);t.appendChild(k);
var left=b.x/W*r.width;t.style.left=Math.max(4,Math.min(r.width-t.offsetWidth-4,left+10))+'px'}
s.addEventListener('pointermove',at);s.addEventListener('pointerdown',at);s.addEventListener('pointerleave',function(){t.hidden=true;x.setAttribute('x1',-10);x.setAttribute('x2',-10)});})();</script>`;
  }

  function observatory() {
    const r = BY_ID.observatory, c = city.counts, lt = R.latest;
    const view = (v) => cityLink(1, cityHash(v));
    const tile = (v, kKey, dKey, vars, link, kind) => `<a class="tile" href="${link}" data-city="${link}"><span class="v">${v}</span><span class="k">${T(kKey)}</span>${kind ? ev(kind) : ''}<span class="d">${T(dKey, vars)}</span><span class="go">${T('open.city')} →</span></a>`;
    const riverLink = view(STORIES[0].view);
    const rows = [...R.series].reverse().map((p) => `<tr><td>${TD(p.date)}</td><td class="num">${p.level === null ? T('obs.river.gap') : m2(p.level)}</td><td class="num">${p.forecast.filter((f) => f.level !== null).map((f) => m2(f.level)).join(' · ') || '·'}</td></tr>`).join('');
    const firstMissing = R.gaps.filter((g) => !g.station);
    // the calendar the forecasting toy plays on: one entry per day, a missing bulletin is a day with no reading
    const cal = [], by = new Map(R.series.map((p) => [p.date, p]));
    for (let t = Date.parse(R.first_day + 'T00:00:00Z'); t <= Date.parse(R.latest_day + 'T00:00:00Z'); t += 864e5) {
      const d = new Date(t).toISOString().slice(0, 10), p = by.get(d);
      cal.push({ d, v: p ? p.level : null, f: [1, 2, 3].map((l) => { const f = p && p.forecast.find((x) => x.lead === l); return f && f.level !== null ? f.level : null; }) });
    }
    const mine = riverMath(cal).scores();
    for (const k of R.scores) { const m = mine.find((x) => x.lead === k.lead); for (const f of ['official_cm', 'trend_cm', 'persistence_cm']) if (!m || m.n !== k.n || Math.abs(m[f] - k[f]) > 0.06) throw new Error(`pages: the toy's arithmetic gives ${m && m[f]} for ${f} at ${k.lead} days, the city's kernel gives ${k[f]}`); }
    const obsWords = Object.fromEntries(LANGS.map((l) => [l, Object.fromEntries(OBS_KEYS.map((k) => [k, text(k, l)]))]));
    const WMS = `${GIBS}/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&STYLES=&CRS=EPSG:4326&BBOX=7.5,99.5,15.5,110.5&WIDTH=660&HEIGHT=480&FORMAT=image/jpeg`;
    const obsCfg = { days: cal, words: obsWords, rain: { frames: 6, spacing: 30, products: {
      rain: { times: `${GIBS}/wmts/epsg4326/best/1.0.0/IMERG_Precipitation_Rate_30min/default/2km/all/{a}--{b}.xml`, image: `${WMS}&LAYERS=BlueMarble_ShadedRelief_Bathymetry,IMERG_Precipitation_Rate_30min,Reference_Features_15m&TIME={t}` },
      clouds: { times: `${GIBS}/wmts/epsg4326/best/1.0.0/Himawari_AHI_Band13_Clean_Infrared/default/2km/all/{a}--{b}.xml`, image: `${WMS}&LAYERS=Himawari_AHI_Band13_Clean_Infrared,Coastlines_15m&TIME={t}` },
    } } };
    const stationGaps = R.gaps.filter((g) => g.station);
    return head({ route: r, depth: 1, title: r.title, desc: r.description, card: r.card, cardAlt: r.cardAlt, hosts: ' ' + GIBS }) + `
<body>
${header(1, 'observatory')}
<main id="main">
${pageHead(T('obs.h1'), T('obs.lede'), 1)}
<section class="wrap" id="river"><h2>${T('obs.river')}</h2>
<p>${T('obs.river.lede', { n: R.bulletins, total: R.days_expected, first: D(R.first_day), last: D(R.latest_day) })}</p>
<div class="tiles">
<a class="tile" href="${riverLink}" data-city="${riverLink}"><span class="v">${m2(lt.level_m)} m</span><span class="k">${T('obs.river.latest')}</span>${ev('measured')}<span class="d">${TD(lt.observed)}</span><span class="go">${T('open.city')} →</span></a>
<div class="tile"><span class="v">${signed(lt.change_m)} m</span><span class="k">${T('obs.river.change')}</span>${ev('calculated')}</div>
<div class="tile"><span class="v">${signed(lt.vs_mean_m)} m</span><span class="k">${T('obs.river.mean')}</span>${ev('calculated')}</div>
<div class="tile"><span class="v">${signed(lt.vs_last_year_m)} m</span><span class="k">${T('obs.river.lastyear')}</span>${ev('historical')}</div>
<div class="tile"><span class="v">${m2(R.station.alarm_m)} m</span><span class="k">${T('obs.river.alarm')}</span></div>
<div class="tile"><span class="v">${lt.forecast.map((f) => m2(f.level)).join(' · ')}</span><span class="k">${T('obs.river.fc')}</span>${ev('forecast')}<span class="d">${lt.forecast.length ? `${TD(lt.forecast[0].valid, true)} – ${TD(lt.forecast[lt.forecast.length - 1].valid, true)}` : ''}</span></div>
</div>
<p class="live" data-live="river" data-mode="obs" role="status"><b>${T('obs.river.live')}</b></p>
${riverChart()}
<button class="btn quiet rt-start" id="rt-start" type="button">${T('rt.start')} →</button>
<div class="rt" id="rt" hidden><p class="rt-ask" aria-live="polite"></p>
<svg viewBox="0 0 640 300" role="group" aria-label="${esc(plain('rt.start'))}"></svg>
<div class="rt-row"><button class="btn gold rt-show" type="button">${T('rt.show')}</button><button class="btn rt-next" type="button" hidden>${T('rt.next')}</button></div>
<p class="small muted">${T('rt.miss')}</p><ul class="rt-out" tabindex="-1" aria-live="polite" hidden></ul><p class="rt-tally small" aria-live="polite"></p></div>
<details><summary>${T('obs.river.table')}</summary><div class="tablewrap"><table><thead><tr><th>${T('obs.river.th.date')}</th><th class="num">${T('obs.river.th.level')}</th><th class="num">${T('obs.river.th.fc')}</th></tr></thead><tbody>${rows}</tbody></table></div></details>
<p class="small muted"><a href="${R.source_url}" rel="noopener">${esc(R.provider)}</a> · ${esc(R.parser)} · sha256 ${R.file_sha256.slice(0, 12)}…</p>
</section>
<section class="wrap" id="scores"><h2>${T('obs.scores')}</h2><p>${T('obs.scores.lede')}</p>
<div class="tablewrap"><table><thead><tr><th>${T('obs.scores.th.lead')}</th><th class="num">${T('obs.scores.th.official')}</th><th class="num">${T('obs.scores.th.trend')}</th><th class="num">${T('obs.scores.th.persist')}</th><th class="num">${T('obs.scores.th.n')}</th></tr></thead><tbody>
${R.scores.map((s) => `<tr><td class="num">${s.lead}</td><td class="num">${s.official_cm.toFixed(1)}</td><td class="num">${s.trend_cm.toFixed(1)}</td><td class="num">${s.persistence_cm.toFixed(1)}</td><td class="num">${s.n}</td></tr>`).join('')}
</tbody></table></div>
<p class="small">${ev('calculated')} ${T('obs.scores.wait', { n: R.forecasts_waiting })} ${T('obs.scores.note')}</p></section>
<section class="wrap" id="gauges"><h2>${T('obs.gauges')}</h2><p>${T('obs.gauges.lede')}</p>
<div class="tablewrap"><table><thead><tr><th>${T('obs.gauges.th.name')}</th><th>${T('obs.gauges.th.river')}</th><th class="num">${T('obs.gauges.th.level')}</th><th class="num">${T('obs.gauges.th.change')}</th><th class="num">${T('obs.gauges.th.alarm')}</th></tr></thead><tbody>
${R.gauges.map((g) => `<tr><td>${esc(g.name)}</td><td>${esc(g.river)}</td><td class="num">${m2(g.level_m)}</td><td class="num">${signed(g.change_m)}</td><td class="num">${m2(g.alarm_m)}</td></tr>`).join('')}
</tbody></table></div><p class="small">${ev('measured')} ${TD(lt.observed)}</p></section>
<section class="wrap" id="city"><h2>${T('obs.city')}</h2><p>${T('obs.city.lede', { commit: city.from.commit.slice(0, 7), date: D(city.from.committed) })}</p>
<div class="tiles">
${tile(TL(Object.fromEntries(LANGS.map((l) => [l, num(c.buildings.n, l)]))), 'obs.fact.buildings', 'obs.fact.buildings.d', { measured: N(c.buildings.heights.measured), floors: N(c.buildings.heights.floors), surface: N(c.buildings.heights.surface) }, view({ m: -440, cam: [-1700, 300, 11500, -0.3, 0.78] }), 'measured')}
${tile(num(c.traffic_lights.n, 'en'), 'obs.fact.lights', 'obs.fact.lights.d', {}, view(STORIES[2].view), 'measured')}
${tile(num(c.bus_lines.n, 'en'), 'obs.fact.bus', 'obs.fact.bus.d', { stops: N(c.bus_lines.stops) }, view({ m: -440, cam: [-1700, 300, 2800, -0.3, 0.8] }), 'measured')}
${tile(num(c.street_photos.corners, 'en'), 'obs.fact.photos', 'obs.fact.photos.d', { y2026: c.street_photos.by_year['2026'] || 0, y2023: c.street_photos.by_year['2023'] || 0, old: c.street_photos.older_set }, cityLink(1, '#v=1&m=-440&k=j&i=0'), 'historical')}
${tile(TL(Object.fromEntries(LANGS.map((l) => [l, num(c.places.school + c.places.hospital + c.places.market, l)]))), 'obs.fact.places', 'obs.fact.places.d', { school: N(c.places.school), hospital: N(c.places.hospital), market: N(c.places.market) }, view(STORIES[3].view), 'measured')}
${tile(TL(Object.fromEntries(LANGS.map((l) => [l, num(c.people.n, l)]))), 'obs.fact.people', 'obs.fact.people.d', {}, view(STORIES[3].view), 'calculated')}
${tile(num(c.landmarks.n, 'en'), 'obs.fact.landmarks', 'obs.fact.landmarks.d', {}, cityLink(1, '#v=1&m=-440&k=lmk&id=royal-palace'), 'historical')}
</div></section>
<section class="wrap" id="now"><h2>${T('obs.now')}</h2><p>${T('obs.now.lede')}</p>
<p><b>${T('obs.now.air')}</b> ${ev('measured')}</p><p class="live" data-live="now" data-part="air" role="status">${T('obs.now.wait')}</p>
<p><b>${T('obs.now.wx')}</b> ${ev('calculated')} <span class="small muted">${T('obs.now.wx.note')}</span></p><p class="live" data-live="now" data-part="wx" role="status">${T('obs.now.wait')}</p>
<h3 id="rain-h">${T('rain.h')} ${ev('satellite')}</h3><p>${T('rain.lede')}</p>
<figure class="rain" id="rain" data-state="wait"><div class="rain-kind" role="group" aria-label="${esc(plain('rain.h'))}"><button type="button" data-kind="rain" aria-pressed="true">${T('rain.kind.rain')}</button><button type="button" data-kind="clouds" aria-pressed="false">${T('rain.kind.clouds')}</button></div>
<div class="rain-stage" role="img" aria-label="${esc(plain('rain.alt'))}"><span class="rain-pp" aria-hidden="true"><span>${T('rain.pp')}</span></span><span class="rain-time" aria-hidden="true"></span></div>
<div class="rain-ctl"><button class="rain-play" type="button" aria-pressed="false" disabled aria-label="${esc(plain('rain.play'))}"><span class="p1" aria-hidden="true">▶</span><span class="p2" aria-hidden="true">❚❚</span></button><input type="range" min="0" max="5" step="1" value="5" disabled aria-label="${esc(plain('rain.scrub'))}"></div>
<figcaption><span class="rain-note" role="status">${T('obs.now.wait')}</span> <span class="rain-legend">${T('rain.legend')}</span> <a href="https://nasa-gibs.github.io/gibs-api-docs/" rel="noopener">${T('rain.credit')}</a></figcaption></figure></section>
<section class="wrap" id="gaps"><h2>${T('obs.gaps')}</h2><p>${T('obs.gaps.lede')}</p><ul class="gaps">
${firstMissing.map((g) => `<li>${ev('none')} ${T('obs.gap.day', { date: D(g.date) })}</li>`).join('')}
${stationGaps.map((g) => `<li>${ev('none')} ${TD(g.date)} · ${esc(g.station)}</li>`).join('')}
${['coords', 'mean', 'mrc', 'traffic', 'rain', 'licence'].map((k) => `<li>${T('obs.gap.' + k)}</li>`).join('')}
</ul></section>
<section class="wrap" id="corrections"><h2>${T('obs.corr')}</h2><ul class="gaps">
${CORRECTIONS.slice(0, 3).map((x) => `<li><b>${TD(x.date)}</b> · ${T(`corr.${x.id}.was`)} ${T(`corr.${x.id}.now`)}</li>`).join('')}
</ul><p><a href="${href(1, 'evidence', '#corrections')}">${T('obs.corr.more')} →</a></p></section>
</main>
<script>${riverMathSrc}</script>
<script>window.ARUN_OBS=${JSON.stringify(obsCfg).replace(/</g, '\\u003c')};</script>
<script>${obsClient}</script>
${cardFace('story-river.jpg', 'Observatory', esc(`Chaktomuk ${m2(lt.level_m)} m on ${day(lt.observed, 'en')} · DHRW`), 1)}
${footer(1, r)}
</body></html>
`;
  }

  // ---------- infrastructure ----------
  function infrastructure() {
    const r = BY_ID.infrastructure;
    const cap = (id, links) => `<article class="two"><header><h3>${T(`inf.cap.${id}.t`)}</h3></header>
<div class="now"><span class="tag">${T('inf.today')}</span><p>${T(`inf.cap.${id}.now`)}</p>${links.length ? `<p class="links">${links.map(([hrefTo, key, isCity]) => `<a href="${hrefTo}"${isCity ? ` data-city="${hrefTo}"` : ''}>${T(key)} →</a>`).join('')}</p>` : ''}</div>
<div class="next"><span class="tag">${T('inf.proposed')}</span><p>${T(`inf.cap.${id}.next`)}</p></div></article>`;
    return head({ route: r, depth: 1, title: r.title, desc: r.description, card: r.card, cardAlt: r.cardAlt }) + `
<body>
${header(1, 'infrastructure')}
<main id="main">
${pageHead(T('inf.h1'), T('inf.lede'), 1)}
<section class="wrap"><p class="note">${T('inf.note')}</p>
${cap('river', [[cityLink(1, cityHash(STORIES[0].view)), 'open.city', true], [href(1, 'observatory', '#scores'), 'obs.scores']])}
${cap('warn', [[href(1, 'phnom-penh'), 'inf.open.sandbox'], [cityLink(1), 'open.city', true]])}
${cap('privacy', [[labLink(1, '#e05'), 'inf.open.e05'], [cityLink(1, '#v=1&m=-440&k=j&i=0'), 'open.city', true]])}
${cap('resilience', [[href(1, 'resilience'), 'inf.open.sim'], [labLink(1, '#e17'), 'inf.open.e17']])}
${cap('compute', [[labLink(1, '#e19'), 'inf.open.e19'], [cityLink(1, '#v=1&m=-440&k=dc'), 'open.city', true]])}
${scale()}
${profile ? profileTable() : ''}
</section>
<section class="wrap" id="institutions"><h2>${T('inf.partners')}</h2><p class="muted">${T('inf.partners.lede')}</p>
<ul class="gaps"><li>${T('inf.partners.1')}</li><li>${T('inf.partners.2')}</li><li>${T('inf.partners.3')}</li></ul>
<p><a href="${SITE.repo}/issues">${T('inf.partners.contact')}</a></p></section>
</main>
${cardFace('story-futures.jpg', 'Infrastructure', 'What runs today · what is proposed', 1)}
<script>window.ARUN_SCALE=${JSON.stringify({ words: Object.fromEntries(LANGS.map((l) => [l, { read: text('inf.scale.read', l) }])) }).replace(/</g, '\\u003c')};</script>
<script>${scaleClient}</script>
${footer(1, r)}
</body></html>
`;
  }

  // The same-requests figure. Nothing is computed until the button is tapped; scale.client.js fills the numbers.
  function scale() {
    const row = (k, cls = '') => `<tr><th scope="row">${T('inf.scale.' + k)}</th><td class="num" data-arm="0" data-k="${cls || k}"></td><td class="num" data-arm="1" data-k="${cls || k}"></td></tr>`;
    return `<figure class="scale" id="scale" data-state="idle" aria-labelledby="scale-h">
<h3 id="scale-h">${T('inf.scale.h')} ${ev('simulated')}</h3>
<p>${T('inf.scale.lede')}</p>
<button class="btn gold" id="scale-go" type="button">${T('inf.scale.start')}</button>
<div class="scale-body" hidden>
<div class="scale-pick"><label for="scale-n">${T('inf.scale.cities')}: <output id="scale-out" for="scale-n">1</output></label><input id="scale-n" type="range" min="1" max="6" step="1" value="1"><span class="small muted">${T('inf.scale.help')}</span></div>
<div class="tablewrap"><table class="scale-t"><thead><tr><th scope="col">${T('inf.scale.th.measure')}</th><th scope="col">${T('inf.scale.th.one')}</th><th scope="col">${T('inf.scale.th.eight')}</th></tr></thead><tbody>
${row('arrived')}${row('done', 'completed')}${row('waiting')}${row('p95')}${row('slot')}
</tbody></table></div>
<div class="scale-plot"><p class="small muted" id="scale-cap">${T('inf.scale.chart')}</p>
<div class="scale-y small muted">${T('inf.scale.y')} <span class="num scale-ymax"></span></div>
<svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-labelledby="scale-cap" focusable="false"><path class="scale-axis" d="M0 116H600"/><path class="scale-line0" d=""/><path class="scale-line1" d=""/></svg>
<div class="scale-x small muted"><span>${T('inf.scale.x0')}</span><span>${T('inf.scale.x24')}</span></div>
<p class="scale-key small"><span class="k0" aria-hidden="true"></span>${T('inf.scale.legend.one')} <span class="k1" aria-hidden="true"></span>${T('inf.scale.legend.eight')}</p></div>
<details class="scale-data"><summary>${T('inf.scale.table')}</summary><div class="tablewrap"><table><thead><tr><th scope="col">${T('inf.scale.th.hour')}</th><th scope="col">${T('inf.scale.legend.one')}</th><th scope="col">${T('inf.scale.legend.eight')}</th></tr></thead><tbody></tbody></table></div></details>
<p class="live" id="scale-say" role="status" aria-live="polite"></p>
</div>
<figcaption><p class="small">${T('inf.scale.assume')}</p><p class="small muted">${T('inf.scale.note')}</p></figcaption>
</figure>`;
  }

  // The measured table, drawn only when site/data/profile.summary.json exists.
  function profileTable() {
    const f = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '·');
    const jobs = (profile.jobs || []).map((j) => `<tr><td>${esc(j.name)}</td><td>${esc(j.class)}</td><td class="num">${f(j.median_ms, 1)}</td><td class="num">${esc(j.trials)}</td></tr>`).join('');
    const par = (profile.parallel || []).map((p) => `<tr><td class="num">${esc(p.workers)}</td><td class="num">${f(p.elapsed_ms, 0)}</td><td class="num">${f(p.speedup, 2)}×</td></tr>`).join('');
    // measured time for one run × a stated number of runs: arithmetic, labelled Calculated; the counts are assumptions
    const C = profile.calculated, n0 = (v) => Number(v).toLocaleString('en-US');
    const calc = C && C.rows && C.rows.length ? `<h4>${T('inf.scale.calc.h')} ${ev('calculated')}</h4><p>${T('inf.scale.calc.lede')}</p>
<div class="tablewrap"><table><thead><tr><th scope="col">${T('inf.scale.calc.th.what')}</th><th scope="col">${T('inf.scale.calc.th.count')}</th><th scope="col">${T('inf.scale.calc.th.unit')}</th><th scope="col">${T('inf.scale.calc.th.cpu')}</th></tr></thead><tbody>${C.rows.map((r) => `<tr><td>${esc(r.what)}<br><span class="small muted">${esc(r.count_basis || '')}</span></td><td class="num">${n0(r.count)}</td><td class="num">${f(r.unit_ms, 1)}</td><td class="num">${f(r.cpu_seconds, 1)}</td></tr>`).join('')}</tbody></table></div>
<p><strong>${T('inf.scale.calc.total', { a: f(C.one_core_minutes, 1), b: f(C.four_workers_minutes, 1) })}</strong></p>` : '';
    return `<section class="profile" id="profile"><h3>${T('inf.scale.prof.h')} ${ev('measured')}</h3>
<p>${T('inf.scale.prof.lede')}</p>
<p class="small">${T('inf.scale.prof.machine', { machine: profile.machine })} · ${T('inf.scale.prof.date', { date: profile.date })}</p>
<div class="tablewrap"><table><thead><tr><th scope="col">${T('inf.scale.prof.th.job')}</th><th scope="col">${T('inf.scale.prof.th.class')}</th><th scope="col">${T('inf.scale.prof.th.median')}</th><th scope="col">${T('inf.scale.prof.th.trials')}</th></tr></thead><tbody>${jobs}</tbody></table></div>
${par ? `<h4>${T('inf.scale.prof.par')}</h4><div class="tablewrap"><table><thead><tr><th scope="col">${T('inf.scale.prof.th.workers')}</th><th scope="col">${T('inf.scale.prof.th.elapsed')}</th><th scope="col">${T('inf.scale.prof.th.speedup')}</th></tr></thead><tbody>${par}</tbody></table></div>` : ''}
${par && profile.parallel_name ? `<p class="small muted">${esc(profile.parallel_name)}${profile.in_use ? ' · ' + T('inf.scale.prof.busy') : ''}</p>` : ''}
${calc}
<p class="small muted">${T('inf.scale.prof.receipt', { hash: String(profile.receipt_sha256 || '').slice(0, 16) })} · ${T('inf.scale.prof.note')}</p></section>`;
  }

  // ---------- evidence ----------
  function evidence() {
    const r = BY_ID.evidence, lt = R.latest, c = city.counts;
    const srcVars = { corners: c.street_photos.corners, old: c.street_photos.older_set, m: c.street_photos.max_dist_m, lights: N(c.traffic_lights.n), lines: c.bus_lines.n, stops: c.bus_lines.stops, measured: c.buildings.heights.measured, n: c.landmarks.n };
    const kinds = ['measured', 'historical', 'satellite', 'calculated', 'forecast', 'whatif', 'simulated', 'none'];
    const receipt = [
      ['observed_at', lt.observed], ['fetched_at', lt.fetched_at], ['source', `${R.provider} · ${R.source_url}`],
      ['coverage', `${R.station.name} (${R.station.code}), ${R.station.river}, Phnom Penh`], ['units', 'metres on the gauge; gauge zero ' + R.station.gauge_zero_m_msl + ' m above mean sea level (Ha Tien)'],
      ['version', R.parser], ['limitation', null], ['hash', 'sha256 ' + R.file_sha256],
    ];
    const cityT = city.tests.check || { pass: 0, total: 0 };
    return head({ route: r, depth: 1, title: r.title, desc: r.description, card: r.card, cardAlt: r.cardAlt }) + `
<body>
${header(1, 'evidence')}
<main id="main">
${pageHead(T('evi.h1'), T('evi.lede'), 1)}
<section class="wrap" id="words"><h2>${T('evi.words')}</h2><p>${T('evi.words.lede')}</p>
<ul class="words">${kinds.map((k) => `<li>${ev(k)}<p>${T(`ev.${k}.d`)}</p></li>`).join('')}</ul></section>
<section class="wrap" id="receipt"><h2>${T('evi.receipt')}</h2><p>${T('evi.receipt.lede', { date: D(lt.observed) })}</p>
<dl class="receipt">${receipt.map(([k, v]) => `<div><dt>${T('evi.receipt.' + k)}</dt><dd>${v === null ? T('src.dhrw.limit') : esc(v)}</dd></div>`).join('')}
<div><dt>${T('home.river.label')}</dt><dd>${m2(lt.level_m)} m ${ev('measured')}</dd></div></dl></section>
<section class="wrap" id="sources"><h2>${T('evi.sources')}</h2><p>${T('evi.sources.lede')}</p>
<div class="src">${SOURCES.map((s) => `<article id="src-${s.id}"><h3><a href="${s.url}" rel="noopener">${esc(s.name)}</a></h3>
<div class="meta">${s.kinds.map((k) => ev(k)).join(' ')}<span>${T('evi.src.th.checked')}: ${TD(s.checked)}</span></div>
<p class="small muted">${esc(s.by)}${s.coverage ? ' · ' + esc(s.coverage) : ''}${s.units ? ' · ' + esc(s.units) : ''}</p>
<p><span class="k">${T('evi.src.th.use')}</span>${T(`src.${s.id}.use`, srcVars)}</p>
<p><span class="k">${T('evi.src.th.limit')}</span>${T(`src.${s.id}.limit`, srcVars)}</p>
<p><span class="k">${T('evi.src.th.licence')}</span>${s.licence ? esc(s.licence) : T('obs.gap.licence')}</p></article>`).join('\n')}</div>
<h3>${T('evi.notused')}</h3><ul class="gaps">${NOT_USED.map((s) => `<li><b>${esc(s.name)}</b> · ${TD(s.checked)} · ${T('notused.' + s.id)}</li>`).join('')}</ul></section>
<section class="wrap" id="methods"><h2>${T('evi.methods')}</h2><p>${T('evi.methods.lede')}</p>
<ul class="gaps">${['river', 'shade', 'sim', 'reach'].map((k) => `<li>${T('evi.method.' + k)}</li>`).join('')}</ul>
<p><a href="${labLink(1)}">${TL(BY_ID.laboratory.label)} →</a></p></section>
<section class="wrap" id="privacy"><h2>${T('evi.privacy')}</h2><p>${T('evi.privacy.lede')}</p>
<ul class="gaps">${['platform', 'lab', 'city', 'cameras'].map((k) => `<li>${T('evi.privacy.' + k)}</li>`).join('')}</ul>
<p><a href="${labLink(1, '#trust')}">${T('evi.lab.trust')} →</a></p></section>
<section class="wrap" id="tests"><h2>${T('evi.tests')}</h2><p>${T('evi.tests.lede')}</p>
<ul class="gaps"><li>${T('evi.tests.lab', { k: N(labTests.kernel), f: labTests.files, b: labTests.browser })} <a href="${labLink(1, '#status')}">${T('evi.lab.status')} →</a></li>
<li>${T('evi.tests.city', { commit: city.from.commit.slice(0, 7), n: cityT.pass, t: cityT.total })}</li>
${siteTests ? `<li>${T('evi.tests.site', { n: siteTests.pass })}</li>` : ''}
<li>${T('evi.tests.not')}</li></ul></section>
<section class="wrap" id="feeds"><h2>${T('evi.feeds')}</h2><p>${T('evi.feeds.lede')}</p>
<p><b>${T('evi.feed.river')}</b></p><p class="live" data-live="river" data-mode="feed" role="status">${T('evi.feed.wait')}</p>
<p><b>${T('evi.feed.now')}</b></p><p class="live" data-live="now" data-part="feed" role="status">${T('evi.feed.wait')}</p></section>
<section class="wrap" id="corrections"><h2>${T('evi.corr')}</h2><p>${T('evi.corr.lede')}</p>
<div class="tablewrap"><table><tbody>${CORRECTIONS.map((x) => `<tr><td style="white-space:nowrap">${TD(x.date)}<br><span class="small muted">${esc(x.page)}</span></td><td>${T(`corr.${x.id}.was`)}</td><td>${T(`corr.${x.id}.now`)}</td></tr>`).join('')}</tbody></table></div></section>
<section class="wrap" id="code"><h2>${T('evi.code')}</h2><p>${T('evi.code.d')}</p>
<p><a href="${SITE.repo}">${SITE.repo.replace('https://', '')}</a> · <a href="${labLink(1, '#sources')}">${T('evi.lab.sources')} →</a></p></section>
</main>
${cardFace(null, 'Evidence', 'Sources · methods · limits · corrections', 1, `<div class="chips">${kinds.map((k) => ev(k)).join('')}</div>`)}
${footer(1, r)}
</body></html>
`;
  }

  // ---------- one share page per curated story ----------
  function story(s) {
    const title = `ARUN · ${words.en[`home.story.${s.id}.t`]}`;
    const kindWord = words.en['ev.' + s.kind];
    const desc = `${kindWord}. ${fill(words.en[`home.story.${s.id}.d`], { lights: city.counts.traffic_lights.n }, 'en')} Phnom Penh.`;
    const route = { path: `s/${s.id}/`, updated: s.updated, label: null };
    const go = cityLink(2, cityHash(s.view));
    return head({ route, depth: 2, title, desc, card: `s/${s.id}/card.jpg`, cardAlt: `${words.en[`home.story.${s.id}.t`]} A view of Phnom Penh on the ARUN city page, labelled ${kindWord}.` }) + `
<body>
${header(2, null)}
<main id="main"><div class="wrap story">
<div class="page-head"><p>${ev(s.kind)}</p><h1>${T(`home.story.${s.id}.t`)}</h1><p class="lede">${T(`home.story.${s.id}.d`, { lights: N(city.counts.traffic_lights.n) })}</p></div>
<p><a class="btn gold" href="${go}" data-city="${go}">${T('story.go')}</a></p>
<a href="${go}" data-city="${go}"><img src="${rel(2)}assets/${s.still}" width="960" height="600" alt=""></a>
<p class="small muted">${T('story.kind')} ${ev(s.kind)} · ${T(`ev.${s.kind}.d`)}</p>
</div></main>
${cardFace(s.still, esc(words.en[`home.story.${s.id}.t`]), esc(`${kindWord} · Phnom Penh`), 2)}
${footer(2, route)}
</body></html>
`;
  }

  // ---------- not found (served by GitHub Pages for any missing path; links are absolute under the base) ----------
  function notFound() {
    const abs = (p) => SITE.base + p;
    const css404 = css;
    return `<!doctype html>
<html lang="en" data-lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · ARUN</title><meta name="robots" content="noindex">
<script>window.ARUN={words:{}};</script>
<style>
${fontFaces(0).replace(/url\(assets\//g, `url(${SITE.base}assets/`)}
${tokens}
${css404}
</style></head>
<body>
<header class="top"><div class="top-in wrap"><a class="brand" href="${abs('')}"><span class="sun" aria-hidden="true"></span><span>ARUN</span></a>
<div class="tools"><div class="langs" role="group" aria-label="Language"><button type="button" data-code="en" aria-pressed="true">EN</button><button type="button" data-code="km" lang="km" aria-pressed="false">ខ្មែរ</button><button type="button" data-code="th" lang="th" aria-pressed="false">ไทย</button></div></div></div></header>
<main id="main"><div class="wrap page-head"><h1>${T('nf.t')}</h1><p class="lede">${T('nf.d')}</p>
<p><a class="btn gold" href="${abs('city/')}">${T('cta.city')}</a></p>
<ul class="gaps">${ROUTES.map((r) => `<li><a href="${abs(r.path)}">${TL(r.label)}</a> <span class="muted small">${abs(r.path)}</span></li>`).join('')}</ul>
<h2>${T('nf.old')}</h2><p>${T('nf.old.lab')}</p></div></main>
<script>${client}</script>
</body></html>
`;
  }

  const files = {
    'index.html': frontDoor(),
    'observatory/index.html': observatory(),
    'infrastructure/index.html': infrastructure(),
    'evidence/index.html': evidence(),
    '404.html': notFound(),
  };
  for (const s of STORIES) files[`s/${s.id}/index.html`] = story(s);
  return { files, moves: HASH_MOVES };
}
