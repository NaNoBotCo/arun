// Stills of the published city page, for the front door and the story cards: the page itself, its own geometry,
// at a named minute and camera position, with the page's controls and markers hidden.
// node tools/capture-city.mjs [--docs docs] [--out site/assets] [--only hero-wide,...] [--try "x,y,dist,az,el@m"]
// The stills are committed. Run this again only when the city page changes; site/assets/stills.json records
// which city file (sha256) each still came from.
import { serveSite } from './serve-site.mjs';
import { launchChromium } from './chromium.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DOCS = resolve(arg('--docs', join(ROOT, 'docs')));
const OUT = resolve(arg('--out', join(ROOT, 'site/assets')));
const only = arg('--only', '') ? arg('--only', '').split(',') : null;

// m = minutes on the city page's time bar (−440 = Fri 27 Nov 07:40). Camera: metres east/north of the page's origin.
export const STILLS = {
  'hero-wide': { w: 1600, h: 900, m: -505, cam: [300, 0, 6500, 0.9, 0.5], keep: ['shade'] },
  'hero-tall': { w: 900, h: 1300, m: -505, cam: [500, 100, 7000, 0.9, 0.62], keep: ['shade'] },
  'story-river': { w: 960, h: 600, m: -440, cam: [709, 310, 3400, 0.9, 0.55], keep: ['shade'] },
  'story-air': { w: 960, h: 600, m: -460, cam: [-1700, 300, 11500, -0.3, 0.78], keep: ['air', 'shade'] },
  'story-movement': { w: 960, h: 600, m: 130, cam: [-1700, 300, 5200, -0.3, 0.62], keep: ['traffic', 'signals'] },
  'story-futures': { w: 960, h: 600, m: -440, cam: [-600, 700, 15000, -0.3, 0.9], keep: ['shade'], k: 'water', rise: 9 },
};
const HIDE = '#panel,#labels,#alerts,#rail,#title,#timebar,#holdtag,#toast,#boot{display:none!important}';

const trial = arg('--try', null);
const jobs = trial
  ? [['try', { w: Number(arg('--w', 1600)), h: Number(arg('--h', 900)), m: Number(trial.split('@')[1] ?? -440), cam: trial.split('@')[0].split(',').map(Number) }]]
  : Object.entries(STILLS).filter(([k]) => !only || only.includes(k));

mkdirSync(OUT, { recursive: true });
const cityFile = readFileSync(join(DOCS, 'city/index.html'));
const citySha = createHash('sha256').update(cityFile).digest('hex');
const site = await serveSite(DOCS);
const { browser } = await launchChromium({ gpu: true });
const made = {};
for (const [name, s] of jobs) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, locale: 'en-US' });
  const page = await ctx.newPage();
  const hash = `#v=1&m=${s.m}&c=${s.cam.join(',')}${s.k ? '&k=' + s.k : ''}`;
  await page.goto(`${site.url}city/?shot&nocoach&still&lang=en${hash}`);
  await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 60000 });
  await page.addStyleTag({ content: HIDE });
  // markers off: the stills show the mapped city and its water, not cameras, buses, traffic or sensors
  const layers = await page.evaluate((keep) => { const L = window.__S.layers; for (const k of Object.keys(L)) if (!keep.includes(k)) L[k] = false; return L; }, s.keep || ['shadows']);
  if (trial) console.log('layers', JSON.stringify(layers));
  // the what-if river: the Water card's own slider, moved as a person would move it
  if (s.rise) await page.evaluate((r) => { const el = document.querySelector('#rise'); if (el) { el.value = String(r); el.dispatchEvent(new Event('input', { bubbles: true })); } }, s.rise);
  await page.waitForTimeout(2500);
  const file = join(OUT, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
  made[name] = { w: s.w, h: s.h, minute: s.m, camera: s.cam, layers: s.keep || [], ...(s.rise ? { river_raised_m: s.rise } : {}), bytes: readFileSync(file).length };
  console.log(`${name}.jpg ${s.w}×${s.h} ${(made[name].bytes / 1024).toFixed(0)} KB`);
  await ctx.close();
}
await browser.close();
await site.close();
if (!trial) {
  const file = join(OUT, 'stills.json');
  let prev = {};
  try { prev = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  writeFileSync(file, JSON.stringify({ city_sha256: citySha, city_page: 'docs/city/index.html', stills: { ...(prev.stills || {}), ...made } }, null, 2) + '\n');
}
