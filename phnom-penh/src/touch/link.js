// A link to one view: the minute on the time bar, where the camera is, which card is open, the day on the river card,
// the language, and which river record the page had when the link was made (its hash and date).
// The page that opens the link shows the same view, and says so when its river record is a different one.
const KINDS = new Set(['air', 'rain', 'water', 'traffic', 'dc', 'river', 'j', 'place', 'lmk', 'stop', 'bld', 'street', 'park', 'wat', 'lake', 'signal', 'bus', 'sky']);
const AT = new Set(['place', 'bld', 'street', 'park', 'wat', 'lake']), NUM = new Set(['j', 'stop', 'signal', 'bus']);
const f = (v, d) => (Math.round(v * 10 ** d) / 10 ** d).toString();

export function encodeView(v) {
  const p = ['v=1', `m=${Math.round(v.m)}`];
  if (v.cam) p.push(`c=${[f(v.cam.x, 0), f(v.cam.y, 0), f(v.cam.dist, 0), f(v.cam.az, 3), f(v.cam.el, 3)].join(',')}`);
  if (v.sel && KINDS.has(v.sel.kind)) {
    p.push(`k=${v.sel.kind}`);
    if (NUM.has(v.sel.kind)) p.push(`i=${v.sel.i | 0}`);
    if (AT.has(v.sel.kind)) p.push(`p=${f(v.sel.x, 0)},${f(v.sel.y, 0)}`);
    if (v.sel.kind === 'lmk') p.push(`id=${encodeURIComponent(v.sel.id)}`);
  }
  if (v.what === 'today' || v.what === 'storm') p.push(`w=${v.what}`);
  if (v.at) p.push(`at=${v.at}`);
  if (v.day) p.push(`d=${v.day}`);
  if (v.lang) p.push(`l=${v.lang}`);
  if (v.hash) p.push(`s=${v.hash}`);
  if (v.recordDate) p.push(`r=${v.recordDate}`);
  return '#' + p.join('&');
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function decodeView(hash, { m0 = -Infinity, m1 = Infinity } = {}) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (q.get('v') !== '1') return null;
  const out = {}, m = Number(q.get('m'));
  if (q.has('m') && Number.isFinite(m)) out.m = Math.max(m0, Math.min(m1, Math.round(m)));
  const c = (q.get('c') || '').split(',').map(Number);
  if (c.length === 5 && c.every(Number.isFinite) && c[2] > 50 && c[2] < 2e5 && c[4] > 0 && c[4] < 1.58 && Math.abs(c[0]) < 1e5 && Math.abs(c[1]) < 1e5) out.cam = { x: c[0], y: c[1], dist: c[2], az: c[3], el: c[4] };
  const k = q.get('k');
  if (KINDS.has(k)) {
    const i = Number(q.get('i')), p = (q.get('p') || '').split(',').map(Number), id = q.get('id');
    if (NUM.has(k)) { if (Number.isInteger(i) && i >= 0 && i < 1e5) out.sel = { kind: k, i }; }
    else if (AT.has(k)) { if (p.length === 2 && p.every(Number.isFinite)) out.sel = { kind: k, x: p[0], y: p[1] }; }
    else if (k === 'lmk') { if (id && /^[a-z0-9-]{1,60}$/.test(id)) out.sel = { kind: k, id }; }
    else out.sel = { kind: k };
  }
  // a link without w was made before the page had two worlds: it shows the simulated storm it was made in
  out.what = q.get('w') === 'today' ? 'today' : 'storm';
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(q.get('at') || '') && !Number.isNaN(Date.parse(q.get('at') + ':00Z'))) out.at = q.get('at');
  if (DATE.test(q.get('d') || '') && !Number.isNaN(Date.parse(q.get('d')))) out.day = q.get('d');
  if (/^(en|km|th)$/.test(q.get('l') || '')) out.lang = q.get('l');
  if (/^[0-9a-f]{6,64}$/.test(q.get('s') || '')) out.hash = q.get('s');
  if (DATE.test(q.get('r') || '')) out.recordDate = q.get('r');
  return out;
}
