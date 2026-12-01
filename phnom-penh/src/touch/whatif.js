// The What if card: made-up events on the real map, each with the warning that comes before it, and a loom of
// possible futures that shows what an earlier warning changes.
//
// The list comes from the page's own simulated storm (src/touch/sim.js): when each warning is issued, when the event
// arrives, and the time between. A press opens that storm on the same map, at the same camera, playing that stretch
// on a loop. Nothing in the list is a forecast, and the card says so.
//
// The loom is src/kernels/horizon.js: one made-up pumping station, 240 possible arrivals of one flood, five things the
// station could do, each taking hours. A thread is one possible future and ends where the flood arrives. Move the
// moment you find out; slide the warning earlier; the threads and the windows under them answer at once.
// The camera does not move for any of it.
import * as H from '../kernels/horizon.js';
import { digest } from '../kernels/temporal.js';
import { tag } from './evidence.js';

const COL = { open: '#35c6a8', early: '#f5c451', shut: '#56617a', now: '#f4f1ea', knot: '#ff6b5e', ink: '#b7c0cf' };
const LEAD_MAX = 18, DEF = { late: 12, lead: 6, threshold: 0.8, budget: 3000 };
const clampState = s => ({
  late: Math.max(0, Math.min(H.SPAN, Math.round(Number.isFinite(+s.late) ? +s.late : DEF.late))),
  lead: Math.max(0, Math.min(LEAD_MAX, Math.round(Number.isFinite(+s.lead) ? +s.lead : DEF.lead))),
  threshold: Math.max(0.5, Math.min(1, Math.round((Number.isFinite(+s.threshold) ? +s.threshold : DEF.threshold) * 20) / 20)),
  budget: Math.max(0, Math.min(5000, Math.round((Number.isFinite(+s.budget) ? +s.budget : DEF.budget) / 100) * 100)),
});

// what the words say for one comparison; also used by the checks
export function verdict(r, n) {
  const a = r.base.available, b = r.alt.available;
  if (!r.actualLead) return { key: 'wiSay0', v: {} };
  if (b > a) return { key: 'wiSay', v: { l: r.actualLead, a, b, n } };
  if (a === n) return { key: 'wiSameAll', v: {} };
  if (b === 0) return { key: 'wiSameNone', v: { l: r.actualLead } };
  return { key: 'wiSame', v: { a, n } };
}

export function createWhatIf({ w, esc, dur, num, reduced = () => false, list = () => [], onPick = () => {}, onState = () => {} }) {
  const scenarios = H.scenarioSet();
  let st = clampState(DEF), root = null, cv = null, raf = 0, playing = false, last = 0, run = null, hash = '', hashFor = '';
  const N = H.ACTIONS.length;

  const compute = () => { run = { r: H.compare({ scenarios, ...st }), th: H.threads({ scenarios, late: st.late, lead: st.lead, budget: st.budget }) }; return run; };
  const record = () => ({ schema: 'arun.horizon.run.v1', kind: 'synthetic', inputs: H.inputs(st), result: { early: run.r.early, late: run.r.late, open_now: run.r.base.available, open_with_warning: run.r.alt.available, futures_only_the_warning_reaches: run.th.filter(t => !t.late && t.early).length, futures: run.th.length, service_unit_hours_more: Math.round(run.r.serviceChange * 10) / 10, modelled_net_more: Math.round(run.r.incrementalNet), chosen_now: run.r.baseChoice ? run.r.baseChoice.id : null, chosen_with_warning: run.r.altChoice ? run.r.altChoice.id : null }, input_sha256: hash || null });

  function rowHtml(h, i) {
    // the alert as the time bar draws it: a thin line from the warning to the event, a thick one while it lasts
    const span = Math.max(1, h.t1 - h.t0), x = t => ((t - h.t0) / span * 100).toFixed(1);
    const bar = h.event == null ? '' : `<span class="wi-bar" aria-hidden="true">${h.issue != null && h.event > h.issue ? `<i class="warn" style="left:${x(h.issue)}%;width:${(x(h.event) - x(h.issue)).toFixed(1)}%"></i>` : ''}<i class="ev" style="left:${x(h.event)}%;width:${Math.max(4, x(h.end) - x(h.event)).toFixed(1)}%"></i></span>`;
    return `<button class="wi-row" data-i="${i}" style="--c:${h.col}"><span class="wi-t"><b>${esc(h.title)}</b><small>${esc(h.sub)}</small></span>${bar}<span class="wi-go" aria-hidden="true">›</span></button>`;
  }
  function html() {
    const L = list();
    return `<div class="wi" id="wi"><h2>${esc(w('wiTitle'))}</h2><div class="sub">${tag(w, 'whatif', 'wi-list')}<span>${esc(w('wiSub'))}</span></div>
      <div class="wi-list" id="wi-list">${L.map(rowHtml).join('')}</div>
      <h3 class="sec" id="wi-loom-h">${esc(w('wiLoomH'))} ${tag(w, 'sim', 'wi-loom')}</h3>
      <p class="fine">${esc(w('wiLoomSub', { n: scenarios.length }))}</p>
      <div class="wi-nums" aria-live="polite"><div><b id="wi-a"></b><span>${esc(w('wiOpenA'))}</span></div><div class="arrow" aria-hidden="true">→</div><div class="b"><b id="wi-b"></b><span>${esc(w('wiOpenB'))}</span></div></div>
      <canvas class="wi-cv" id="wi-cv" role="img"></canvas>
      <div class="ckey wi-key"><span><i style="background:${COL.open}"></i>${esc(w('wiKeyOpen'))}</span><span><i style="background:${COL.early}"></i>${esc(w('wiKeyEarly'))}</span><span><i style="background:${COL.shut}"></i>${esc(w('wiKeyShut'))}</span></div>
      <label class="wi-sl"><span>${esc(w('wiLeadL'))} <output id="wi-lead-o"></output></span><input id="wi-lead" type="range" min="0" max="${LEAD_MAX}" step="1" value="${st.lead}"></label>
      <label class="wi-sl"><span>${esc(w('wiLateL'))} <output id="wi-late-o"></output></span><input id="wi-late" type="range" min="0" max="${H.SPAN}" step="1" value="${st.late}"></label>
      <p class="verdict" id="wi-say"></p><p class="fine" id="wi-res"></p>
      <button class="btn" id="wi-play"></button>
      <details class="ev-more wi-more"><summary>${esc(w('wiMore'))}</summary>
        <label class="wi-sl"><span>${esc(w('wiSure'))} <output id="wi-thr-o"></output></span><input id="wi-thr" type="range" min="50" max="100" step="5" value="${Math.round(st.threshold * 100)}"></label>
        <label class="wi-sl"><span>${esc(w('wiBudget'))} <output id="wi-bud-o"></output></span><input id="wi-bud" type="range" min="0" max="5000" step="100" value="${st.budget}"></label>
        <div class="list" id="wi-rows2"></div>
        <p class="fine">${esc(w('wiHow', { seed: H.SEED, n: scenarios.length }))}</p>
        <p class="fine wi-hash">${esc(w('wiHash'))}: <code id="wi-hash"></code></p>
        <button class="btn" id="wi-save">${esc(w('wiSave'))}</button>
      </details></div>`;
  }

  // ---------- the loom ----------
  function draw() {
    if (!cv || !run) return;
    const dpr = Math.min(2, devicePixelRatio || 1), Wd = cv.clientWidth, Hd = cv.clientHeight; if (!Wd || !Hd) return;
    if (cv.width !== Math.round(Wd * dpr) || cv.height !== Math.round(Hd * dpr)) { cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wd, Hd);
    const PL = 6, PR = 6, top = 16, rowH = 22, rowsH = N * rowH, loomH = Hd - top - rowsH - 26;
    const X = h => PL + h / H.SPAN * (Wd - PL - PR);
    const { r, th } = run, xL = X(r.late), xE = X(r.early), n = th.length;
    c.font = '10px Kantumruy Pro, Noto Sans Thai, system-ui'; c.textBaseline = 'alphabetic';
    // hours along the bottom
    c.fillStyle = COL.ink;
    for (let h = 0; h <= H.SPAN; h += 6) { c.globalAlpha = 0.25; c.fillRect(Math.round(X(h)), top, 1, loomH + rowsH + 6); c.globalAlpha = 0.8; c.textAlign = h === 0 ? 'left' : h === H.SPAN ? 'right' : 'center'; c.fillText(h === 0 ? '0' : '+' + h + ' h', X(h), Hd - 4); }
    c.globalAlpha = 1;
    // the two moments, under everything else
    const line = (x, col, label, side) => {
      c.fillStyle = col; c.fillRect(Math.round(x) - 1, top - 4, 2, loomH + rowsH + 12);
      c.beginPath(); c.arc(x, top - 4, 4, 0, Math.PI * 2); c.fill();
      c.textAlign = side; c.fillText(label, x + (side === 'left' ? 7 : -7), top - 5);
    };
    // threads: one for each possible future, the earliest arrival at the top, each ending where the flood arrives.
    // From the moment of finding out a thread is brighter the more can still be finished in that future; the stretch
    // between the earlier warning and that moment is gold where the warning lets more be finished.
    const can = Math.max(1, H.ACTIONS.filter(a => a.cost <= st.budget).length), gap = loomH / n;
    c.lineWidth = Math.max(0.5, Math.min(1.4, gap * 0.55));
    const seg = (y, a, b, col, al) => { if (b <= a) return; c.strokeStyle = col; c.globalAlpha = al; c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); };
    for (let i = 0; i < n; i++) {
      const t = th[i], y = top + (i + 0.5) * gap, x1 = X(t.hour), a = Math.min(xE, x1), b = Math.min(xL, x1);
      seg(y, X(0), a, COL.shut, 0.55);
      seg(y, a, b, t.early > t.late ? COL.early : COL.shut, t.early > t.late ? 0.9 : 0.55);
      seg(y, b, x1, t.late ? COL.open : COL.shut, t.late ? 0.35 + 0.65 * t.late / can : 0.55);
      c.globalAlpha = 1; c.fillStyle = COL.knot; c.fillRect(x1 - 1, y - 0.75, 2, 1.5);
    }
    c.globalAlpha = 1;
    if (r.actualLead > 0) line(xE, COL.early, w('wiEarly'), xE > Wd * 0.3 ? 'right' : 'left');
    line(xL, COL.now, w('wiNow'), r.actualLead > 0 || xL < Wd * 0.7 ? 'left' : 'right');
    // the five windows: an action can start anywhere on its bar and still be finished in time
    const act = new Map(r.base.rows.map(a => [a.id, a])), alt = new Map(r.alt.rows.map(a => [a.id, a]));
    H.ACTIONS.forEach((a, i) => {
      const y = top + loomH + 8 + i * rowH, A = act.get(a.id), B = alt.get(a.id), xs = X(Math.max(0, Math.min(H.SPAN, A.latestStart)));
      const state = A.feasible ? 'open' : B.feasible ? 'early' : 'shut', label = `${w('wiA_' + a.id)} · ${w('wiHours', { n: a.duration })}`;
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(X(0), y + 10, Wd - PL - PR, 5);
      c.fillStyle = COL[state]; c.globalAlpha = state === 'shut' ? 0.55 : 1; if (xs > X(0)) c.fillRect(X(0), y + 10, xs - X(0), 5);
      c.globalAlpha = 1; c.textAlign = 'left';
      c.fillStyle = '#0a101c'; c.fillRect(X(0), y - 3, c.measureText(label).width + 5, 12);      // the words stay readable where a line crosses them
      c.fillStyle = state === 'shut' ? COL.ink : '#f4f1ea'; c.fillText(label, X(0) + 1, y + 7);
    });
    const lost = th.filter(t => !t.late && t.early).length;
    cv.setAttribute('aria-label', w('wiCvA', { a: r.base.available, b: r.alt.available, n: N, k: lost, m: n, l: r.actualLead, t: r.late }));
  }
  function fill() {
    if (!root) return;
    const { r, th } = compute(), q = s => root.querySelector(s), v = verdict(r, N), lost = th.filter(t => !t.late && t.early).length;
    q('#wi-a').textContent = r.base.available; q('#wi-b').textContent = r.alt.available;
    q('.wi-nums').dataset.gain = r.alt.available > r.base.available ? '1' : '0';
    q('#wi-lead-o').textContent = w('wiHours', { n: r.actualLead }); q('#wi-late-o').textContent = '+' + w('wiHours', { n: r.late });
    q('#wi-lead').setAttribute('aria-valuetext', q('#wi-lead-o').textContent); q('#wi-late').setAttribute('aria-valuetext', q('#wi-late-o').textContent);
    q('#wi-say').textContent = w(v.key, v.v);
    q('#wi-res').textContent = lost ? w('wiRescued', { k: lost, n: th.length }) : '';
    q('#wi-thr-o').textContent = Math.round(st.threshold * 100) + '%'; q('#wi-bud-o').textContent = num(st.budget);
    const name = a => (a ? w('wiA_' + a.id) : w('wiNone'));
    q('#wi-rows2').innerHTML = [[w('wiChoiceA'), name(r.baseChoice)], [w('wiChoiceB'), name(r.altChoice)], [w('wiService'), (r.serviceChange >= 0 ? '+' : '−') + Math.abs(r.serviceChange).toFixed(1)], [w('wiNet'), (r.incrementalNet >= 0 ? '+' : '−') + num(Math.abs(r.incrementalNet))]].map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('');
    q('#wi-play').textContent = w(playing ? 'wiStop' : 'wiPlay'); q('#wi-play').setAttribute('aria-pressed', String(playing));
    draw();
    // the hash of what this run was made from, for its record
    const key = JSON.stringify(st);
    if (key !== hashFor) { hashFor = key; hash = ''; q('#wi-hash').textContent = '…'; digest(H.inputs(st)).then(h => { if (hashFor !== key) return; hash = h; if (root && root.isConnected) q('#wi-hash').textContent = h.slice(0, 16); }).catch(() => { if (root && root.isConnected) q('#wi-hash').textContent = '·'; }); }
  }
  function set(patch, quiet) { st = clampState({ ...st, ...patch }); if (root) { const q = s => root.querySelector(s); q('#wi-lead').value = st.lead; q('#wi-late').value = st.late; q('#wi-thr').value = Math.round(st.threshold * 100); q('#wi-bud').value = st.budget; fill(); } if (!quiet) onState(st); }
  // the moment of finding out, run forward on a loop: the windows close one after another
  function stop() { if (!playing) return; playing = false; cancelAnimationFrame(raf); if (root && root.isConnected) fill(); onState(st); }
  function tick(now) {
    if (!playing || !root || !root.isConnected) { playing = false; return; }
    raf = requestAnimationFrame(tick);
    if (now - last < 300) return; last = now;
    set({ late: st.late >= H.SPAN ? 0 : st.late + 1 }, true);
  }
  function play() { if (playing) return stop(); playing = true; last = 0; fill(); raf = requestAnimationFrame(tick); }

  function mount(el) {
    root = el.querySelector('#wi'); if (!root) return;
    cv = root.querySelector('#wi-cv');
    root.querySelectorAll('.wi-row').forEach(b => b.addEventListener('click', () => { const h = list()[+b.dataset.i]; if (h) onPick(h); }));
    const on = (id, f) => root.querySelector(id).addEventListener('input', e => { stop(); set(f(+e.target.value)); });
    on('#wi-lead', v => ({ lead: v })); on('#wi-late', v => ({ late: v })); on('#wi-thr', v => ({ threshold: v / 100 })); on('#wi-bud', v => ({ budget: v }));
    // a finger on the loom moves the moment of finding out
    let drag = null; const at = e => { const r = cv.getBoundingClientRect(); return Math.round((e.clientX - r.left - 6) / Math.max(1, r.width - 12) * H.SPAN); };
    cv.addEventListener('pointerdown', e => { drag = e.pointerId; cv.setPointerCapture(e.pointerId); stop(); set({ late: at(e) }); });
    cv.addEventListener('pointermove', e => { if (drag === e.pointerId) set({ late: at(e) }); });
    const up = e => { if (drag === e.pointerId) drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    root.querySelector('#wi-play').addEventListener('click', play);
    root.querySelector('#wi-save').addEventListener('click', () => { const b = new Blob([JSON.stringify(record(), null, 1)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'arun-horizon-run.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); });
    if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (root && root.isConnected) draw(); else ro.disconnect(); }); ro.observe(cv); }
    fill();
  }
  compute();
  return {
    html, mount, redraw: () => { if (root && root.isConnected) fill(); },
    leave() { stop(); root = null; cv = null; },
    get state() { return { ...st }; }, set state(s) { set(s || {}, true); },
    get playing() { return playing; }, play, stop,
    result: () => run, record,
    evidence: id => (id === 'wi-loom' ? { kind: 'sim', rows: [[w('evHow'), w('wiHow', { seed: H.SEED, n: scenarios.length })], [w('wiHash'), hash ? hash.slice(0, 16) : '…']], record: record() }
      : { kind: 'whatif', rows: [[w('evHow'), w('wiListHow')]] }),
  };
}
