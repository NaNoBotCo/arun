// Where the rest of ARUN is, seen from the Laboratory page.
// The published page sits at <site>/laboratory/ and links with '../' so it works under any base path.
// The offline file opened from disk has no siblings beside it, so it links to the published site.
import { NAV, SITE, BY_ID } from '../site/routes.mjs';
import { lang } from './core/i18n.js';

// eslint-disable-next-line no-undef
const SET = typeof __PLATFORM__ === 'string' ? __PLATFORM__ : null;
export const PLATFORM = SET || SITE.origin + SITE.base;
// A preview opened without a web server has no folder index, so its links name index.html.
// eslint-disable-next-line no-undef
const TAIL = typeof __PLATFORM_INDEX__ !== 'undefined' && __PLATFORM_INDEX__ ? 'index.html' : '';
export const PLATFORM_NAV = NAV;
export const LAB_ID = 'laboratory';
export const routeLabel = (r) => r.label[lang()] || r.label.en;
// The published city page reads its language from the address, so the link carries it.
export const platformHref = (id) => (id === 'home' ? PLATFORM + TAIL : PLATFORM + BY_ID[id].path + TAIL + (id === 'city' ? '?lang=' + lang() : ''));
