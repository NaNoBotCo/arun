// ARUN shell: top bar, hash router, language and motion switches.

import { h, announce } from './core/ui.js';
import { t, initLang, setLang, lang, onLang, SWITCHABLE, LOCALES } from './core/i18n.js';
import { BY_ID } from './exhibits/index.js';
import { renderExhibit } from './core/frame.js';
import { restoreRuns } from './core/tray.js';
import { CONFIG } from './config.js';
import { PAGES } from './pages/index.js';
import { PLATFORM_NAV, LAB_ID, routeLabel, platformHref } from './platform.js';

// The top bar is ARUN's: City · Observatory · Laboratory · Infrastructure · Evidence, from site/routes.mjs.
// The Laboratory's own pages sit in a second row under it. Every older #route still answers.
const SUBNAV = [['lab', 'nav.topics'], ['tour', 'nav.tour'], ['compare', 'nav.compare'], ['ideas', 'nav.ideas'], ['sources', 'nav.sources'], ['trust', 'nav.trust'], ['status', 'nav.status'], ['desk', 'nav.desk']];
let current = null;

function setMotion(mode) {
  document.documentElement.dataset.motion = mode;
  try {
    localStorage.setItem('arun.motion', mode);
  } catch {}
}

function initMotion() {
  let m = null;
  try {
    m = localStorage.getItem('arun.motion');
  } catch {}
  if (!m) m = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
  setMotion(m);
}

function buildChrome() {
  const app = document.getElementById('app');
  const navList = h('ul', { class: 'nav-list', id: 'nav-list' });
  const menuBtn = h('button', { type: 'button', class: 'menu-btn', 'aria-expanded': 'false', 'aria-controls': 'nav-panel' }, h('span', { 'aria-hidden': 'true' }, '☰ '), h('span', { class: 'menu-label' }, t('nav.menu')));
  menuBtn.addEventListener('click', () => {
    const open = menuBtn.getAttribute('aria-expanded') !== 'true';
    menuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('nav-open', open);
  });
  const cityPill = h('a', { class: 'city-pill', href: platformHref('city') });
  const langSel = h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
    SWITCHABLE.map((c) => {
      const b = h('button', { type: 'button', class: 'lang-btn', lang: c, 'aria-pressed': String(c === lang()), dataset: { code: c } }, LOCALES[c].meta.native);
      b.addEventListener('click', () => setLang(c));
      return b;
    }));
  const motionBtn = h('button', { type: 'button', class: 'motion-btn', 'aria-pressed': 'false' });
  const paintMotion = () => {
    const full = document.documentElement.dataset.motion !== 'reduced';
    motionBtn.textContent = full ? t('motion.on') : t('motion.off');
    motionBtn.setAttribute('aria-pressed', String(!full));
  };
  motionBtn.addEventListener('click', () => {
    setMotion(document.documentElement.dataset.motion === 'reduced' ? 'full' : 'reduced');
    paintMotion();
    route();
  });
  const bar = h('header', { class: 'topbar' },
    h('div', { class: 'topbar-in' },
      h('a', { href: platformHref('home'), class: 'brand', 'aria-label': CONFIG.name },
        h('span', { class: 'brand-sun', 'aria-hidden': 'true' }), h('span', { class: 'brand-word' }, CONFIG.name)),
      cityPill,
      menuBtn,
      // one panel: on a wide screen it is the bar itself; on a narrow one it opens under the bar from the menu button
      h('div', { class: 'nav-panel', id: 'nav-panel' },
        h('nav', { 'aria-label': CONFIG.name }, navList),
        h('div', { class: 'top-tools' }, langSel, motionBtn))));
  const subList = h('ul', { class: 'subnav-list' });
  const sub = h('nav', { class: 'subnav', 'aria-label': 'Laboratory' }, subList);
  const main = h('main', { id: 'main', tabindex: '-1' });
  const announcer = h('div', { id: 'announcer', class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  const toast = h('div', { id: 'toast', class: 'toast', hidden: true, 'aria-hidden': 'true' });
  const skip = h('a', { href: '#main', class: 'skip', onclick: (e) => { e.preventDefault(); main.focus(); } }, 'Skip to content');
  app.replaceChildren(skip, bar, sub, main, announcer, toast);
  const paintNav = () => {
    navList.replaceChildren(...PLATFORM_NAV.map((r) => h('li', {}, r.id === LAB_ID
      ? h('a', { href: '#home', dataset: { platform: r.id }, 'aria-current': 'page' }, routeLabel(r))
      : h('a', { href: platformHref(r.id), class: r.primary ? 'city' : null, dataset: { platform: r.id } }, routeLabel(r)))));
    cityPill.textContent = routeLabel(PLATFORM_NAV.find((r) => r.primary));
    cityPill.href = platformHref('city');
    subList.replaceChildren(...SUBNAV.map(([k, key]) => h('li', {}, h('a', { href: '#' + k, dataset: { route: k } }, t(key)))));
    menuBtn.querySelector('.menu-label').textContent = t('nav.menu');
    langSel.querySelectorAll('.lang-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.code === lang())));
    paintMotion();
    markNav();
  };
  paintNav();
  onLang(() => {
    paintNav();
    route();
  });
  return main;
}

function markNav() {
  const r = (location.hash || '#home').slice(1).toLowerCase();
  document.querySelectorAll('.subnav-list a').forEach((a) => {
    const on = a.dataset.route === r || (a.dataset.route === 'lab' && /^e\d\d$/.test(r));
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

let mainEl = null;

function route() {
  const name = (location.hash || '#home').slice(1).toLowerCase() || 'home';
  if (current) {
    try {
      current.destroy();
    } catch (e) {
      console.error(e);
    }
    current = null;
  }
  document.body.classList.remove('nav-open');
  const mb = document.querySelector('.menu-btn');
  if (mb) mb.setAttribute('aria-expanded', 'false');
  const exId = /^e(\d\d)$/.test(name) ? 'E' + name.slice(1) : null;
  document.documentElement.dataset.route = exId ? 'exhibit' : name;
  if (exId && BY_ID[exId]) {
    current = renderExhibit(mainEl, BY_ID[exId]);
    document.title = `${BY_ID[exId].meta.id} ${BY_ID[exId].meta.title} · ${CONFIG.name}`;
  } else if (PAGES[name] && name !== 'notfound') {
    current = PAGES[name](mainEl) || { destroy() {} };
    document.title = name === 'home' ? `${CONFIG.name} · ${t('strap2')}` : `${t('nav.' + name)} · ${CONFIG.name}`;
  } else {
    // an address this page does not know: say so on the page and list where to go
    document.documentElement.dataset.route = 'notfound';
    current = PAGES.notfound(mainEl, name) || { destroy() {} };
    announce(`${t('nf.title')}: ${name}`);
    document.title = `${t('nf.title')} · ${CONFIG.name}`;
  }
  markNav();
  if (!exId) window.scrollTo(0, 0);
}

function boot() {
  initMotion();
  initLang();
  mainEl = buildChrome();
  restoreRuns();
  window.addEventListener('hashchange', route);
  route();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

// For tests and debugging: a read-only view of what is running.
window.__arun = { BY_ID, route: () => location.hash };
