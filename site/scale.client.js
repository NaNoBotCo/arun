// The same-requests figure on the Infrastructure page. The model is src/kernels/scale.js (the E19 queue kernel)
// and it is bundled into the page by tools/site.mjs. Nothing runs until the person taps the button; after that
// each move of the slider runs the model again in the page. The words are in the page; this script fills numbers.
import { compare, publicArm } from '../src/kernels/scale.js';

(function () {
  var D = document, box = D.getElementById('scale'), go = D.getElementById('scale-go');
  if (!box || !go) return;
  var CFG = window.ARUN_SCALE || {}, W = CFG.words || {};
  var body = box.querySelector('.scale-body'), slider = D.getElementById('scale-n'), out = D.getElementById('scale-out');
  var say = D.getElementById('scale-say'), tbody = box.querySelector('.scale-data tbody');
  var line0 = box.querySelector('.scale-line0'), line1 = box.querySelector('.scale-line1'), ymax = box.querySelector('.scale-ymax');
  var LOC = { en: 'en-GB', km: 'km', th: 'th' };
  var lang = function () { return D.documentElement.getAttribute('data-lang') || 'en'; };
  var nf = function (v, d) { return new Intl.NumberFormat(LOC[lang()] || 'en-GB', { maximumFractionDigits: d === undefined ? 0 : d, minimumFractionDigits: d === undefined ? 0 : d }).format(v); };
  var state = { runs: 0, n: null, arms: null };
  window.__scale = state;
  var last = null, lastR = null;

  function path(series, ymaxv) {
    var d = '';
    series.forEach(function (p, i) { d += (i ? 'L' : 'M') + (p.t / 24 * 600).toFixed(1) + ',' + (106 - p.queued / ymaxv * 96).toFixed(1); });
    return d;
  }

  function fill(r) {
    var a = r.arms.map(publicArm);
    lastR = r;
    state.n = r.cityCount; state.arms = a.map(function (x) { return { arrived: x.arrived, completed: x.completed, running: x.running, waiting: x.waiting, wait_p95_h: x.wait_p95_h, occupied_slot_h: x.occupied_slot_h, max_queue: x.max_queue }; });
    last = a;
    a.forEach(function (x, i) {
      var set = function (k, t) { box.querySelector('[data-arm="' + i + '"][data-k="' + k + '"]').textContent = t; };
      set('arrived', nf(x.arrived)); set('completed', nf(x.completed)); set('waiting', nf(x.waiting));
      set('p95', nf(x.wait_p95_h, 1)); set('slot', nf(x.occupied_slot_h, 1));
    });
    var top = Math.max(1, Math.max.apply(null, a[0].queue.concat(a[1].queue).map(function (p) { return p.queued; })));
    line0.setAttribute('d', path(a[0].queue, top)); line1.setAttribute('d', path(a[1].queue, top));
    ymax.textContent = nf(top);
    var rows = '';
    a[0].queue.forEach(function (p, i) { if (i % 4 === 0 || i === a[0].queue.length - 1) rows += '<tr><td class="num">' + nf(p.t, 0) + '</td><td class="num">' + nf(p.queued) + '</td><td class="num">' + nf(a[1].queue[i].queued) + '</td></tr>'; });
    tbody.innerHTML = rows;
    sentence();
  }

  function sentence() {
    if (!last) return;
    var s = (W[lang()] && W[lang()].read) || (W.en && W.en.read) || '';
    say.textContent = s.replace(/\{(\w+)\}/g, function (_, k) {
      return { n: nf(state.n), total: nf(last[0].arrived), a: nf(last[0].completed), b: nf(last[1].completed), qa: nf(last[0].waiting), qb: nf(last[1].waiting) }[k];
    });
  }

  function run() {
    var n = parseInt(slider.value, 10);
    out.textContent = n;
    state.runs++;
    fill(compare(n, 8));
  }

  go.addEventListener('click', function () {
    box.setAttribute('data-state', 'on');
    body.hidden = false; go.hidden = true;
    run();
    slider.focus();
  });
  slider.addEventListener('input', run);
  new MutationObserver(function () { if (lastR) fill(lastR); }).observe(D.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
})();
