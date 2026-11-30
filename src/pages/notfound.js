// An address this page does not know. It names what was asked for and lists every place there is.
import { h } from '../core/ui.js';
import { t } from '../core/i18n.js';
import { labGrid } from './lab.js';
import { PLATFORM_NAV, LAB_ID, routeLabel, platformHref } from '../platform.js';

export function notfound(main, name = '') {
  const shown = String(name).slice(0, 40);
  main.replaceChildren(h('div', { class: 'wrap page notfound' },
    h('h1', {}, t('nf.title')),
    h('p', { class: 'lede' }, t('nf.asked'), ' ', h('code', {}, '#' + shown)),
    h('p', {}, t('nf.go')),
    h('ul', { class: 'nf-list' },
      PLATFORM_NAV.map((r) => h('li', {}, h('a', { href: r.id === LAB_ID ? '#home' : platformHref(r.id) }, routeLabel(r)))),
      ['tour', 'compare', 'ideas', 'sources', 'trust', 'status', 'desk'].map((k) => h('li', {}, h('a', { href: '#' + k }, t('nav.' + k))))),
    labGrid()));
  return { destroy() {} };
}
