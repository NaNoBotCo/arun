// One word on each output saying what kind of thing it is, and what stands behind it a tap away:
// who, when, where, unit and the source; then the record; then the check of the stored file.
export const EV = { measured: 'evMeasured', satellite: 'evSatellite', calc: 'evCalc', forecast: 'evForecast', whatif: 'evWhatIf', none: 'evNone', sim: 'evSim' };

export const tag = (w, kind, id) => `<button type="button" class="ev ev-${kind}" data-ev="${id}" aria-expanded="false"><span>${w(EV[kind])}</span></button>`;

// lookup(id) → { kind, rows: [[label, text]], link: { href, text }, record, hash, got }
export function bindEvidence(root, { w, esc, lookup }) {
  const shut = () => {
    root.querySelectorAll('.ev-box').forEach(x => x.remove());
    root.querySelectorAll('button.ev[aria-expanded="true"]').forEach(x => x.setAttribute('aria-expanded', 'false'));
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button.ev');
    if (!b || !root.contains(b)) return;
    const wasOpen = b.getAttribute('aria-expanded') === 'true';
    shut();
    if (wasOpen) return;
    const ev = lookup(b.dataset.ev);
    if (!ev) return;
    b.setAttribute('aria-expanded', 'true');
    const box = document.createElement('div');
    box.className = 'ev-box ev-' + (ev.kind || 'measured'); box.dataset.for = b.dataset.ev;
    const rows = (ev.rows || []).filter(r => r && r[1]).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    const rec = ev.record ? `<details class="ev-more"><summary>${esc(w('evRecord'))}</summary><pre>${esc(JSON.stringify(ev.record, null, 1))}</pre>
      ${ev.hash ? `<details class="ev-more"><summary>${esc(w('evFile'))}</summary><pre>${esc(ev.hash)}</pre>${ev.got ? `<p class="fine">${esc(ev.got)}</p>` : ''}</details>` : ''}</details>` : '';
    box.innerHTML = `<dl>${rows}</dl>${ev.link ? `<a class="ev-src" href="${esc(ev.link.href)}" target="_blank" rel="noopener">${esc(ev.link.text || w('evOpen'))} ↗</a>` : ''}${rec}`;
    (b.closest('.sub, h3, h2, p, .evrow') || b).insertAdjacentElement('afterend', box);
  });
  return { shut };
}
