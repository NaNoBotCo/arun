// The catalogue: every exhibit, grouped by what it shows (src/taxonomy.js), each card led by the question
// a visitor brings. The exhibit's id, technical name and data status sit in a smaller line under it.
import { h, statusTag } from '../core/ui.js';
import { BY_ID } from '../exhibits/index.js';
import { t, lang } from '../core/i18n.js';
import { exTitle, exBlurb } from '../i18n/exhibits.js';
import { glyph } from '../viz/glyphs.js';
import { exhibitsByTopic, EXHIBIT_TOPICS, LEVELS } from '../taxonomy.js';

const tl = (o) => (o ? o[lang()] || o.en : '');

export function exhibitCard(m) {
  const meta = m.meta, x = EXHIBIT_TOPICS[meta.id] || {};
  return h('a', { href: '#' + meta.id.toLowerCase(), class: 'ex-card' + (meta.placeholder ? ' placeholder' : ''), dataset: { kind: meta.kind, topic: x.topic || '' } },
    h('span', { class: 'ex-card-glyph', 'aria-hidden': 'true' }, glyph(meta.id)),
    x.q ? h('span', { class: 'ex-card-q' }, tl(x.q)) : null,
    h('span', { class: 'ex-card-title' }, exTitle(meta.id, meta.title)),
    h('span', { class: 'ex-card-blurb' }, exBlurb(meta.id, meta.blurb)),
    x.city ? h('span', { class: 'ex-card-city' }, h('b', {}, t('lab.inCity')), ' ', tl(x.city.note)) : null,
    x.research ? h('span', { class: 'ex-card-buyer research' }, t('lab.researchOnly')) : null,
    h('span', { class: 'ex-card-top' }, h('span', { class: 'ex-id' }, meta.id), meta.subtitle ? h('span', { class: 'ex-card-sub' }, meta.subtitle) : null, statusTag(meta.dataStatus), x.level ? h('span', { class: 'ex-level' }, tl(LEVELS[x.level])) : null));
}

export function labGrid() {
  // One immediately playable topic; the remaining catalogue is available in four
  // native disclosures. All 21 exhibit URLs and qualifications stay intact.
  return h('div', { class: 'lab-grid-wrap' }, exhibitsByTopic().map((tp, i) =>
    h('details', { class: 'lab-topic', open: i === 0 },
      h('summary', {}, h('h2', { class: 'lab-h', id: 'topic-' + tp.id }, tl(tp.label), h('span', { class: 'count' }, ` ${tp.ids.length}`))),
      h('p', { class: 'topic-lede' }, tl(tp.lede)),
      h('div', { class: 'lab-grid' }, tp.ids.filter((id) => BY_ID[id]).map((id) => exhibitCard(BY_ID[id]))),
    )));
}

export function lab(main) {
  main.replaceChildren(h('div', { class: 'wrap page lab' },
    h('h1', {}, t('home.labTitle')),
    h('p', { class: 'lede' }, t('home.labLede')),
    labGrid()));
  return { destroy() {} };
}
