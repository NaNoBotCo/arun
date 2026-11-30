// The region: pull out past the city and the same engine is shown in other cities, each sending requests to a shared
// service. One simulated day, the same requests on one assumed node and on eight; then the same day with the service
// stopped for three hours. The arithmetic is src/kernels/region.js (the laboratory's E19 queue, as it is).
//
// What is drawn from data: where each city is, the rivers, a built city's own built-up ground and what its build
// receipt says. What is simulated, and labelled so: every request, node, slot and hour.
// All words are DOM text (they follow the page's language and a screen reader); the canvas carries no words.
import { compare, compareStopped, at, line, clearedAt, receipt, ASSUMED, MAX_CITIES } from '../kernels/region.js';
import { tag } from './evidence.js';

const NODES = 8, STOP = { from: 9, to: 12 }, DAY = ASSUMED.horizon_h, PLAY_S = 26;      // one simulated day plays in 26 s
const KIND_COL = ['#f5c451', '#5fd4e6', '#b99cff'];
const hh = t => { const m = Math.round(t * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

export function createRegion({ root, data, here = 'phnom-penh', cityHref = () => null, w, esc, dur, num, lang, reduced, head, onEnter, onLeave }) {
  // 'active' is the city this page is; on another city's page the file's own active city is one more built city
  const cities = (data && data.cities ? data.cities : []).slice(0, MAX_CITIES).map(c => ({ ...c, status: c.id === here ? 'active' : c.status === 'active' ? 'built' : c.status, first: c.status === 'active' && c.id !== here }));
  if (!cities.length) return null;
  const el = document.createElement('section'); el.id = 'region'; el.hidden = true;
  el.innerHTML = `<div class="rg-map"><canvas id="rg-cv" aria-hidden="true"></canvas><div id="rg-labels"></div>
      <div class="rg-dock" id="rg-dock"><i>⬡</i><span><b id="rg-svc"></b><small id="rg-svc-s"></small></span></div>
      <button id="rg-back" class="round" type="button"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
    <div class="rg-panel" id="rg-panel">
      <div class="rg-head"><h2 id="rg-title"></h2><p class="rg-tagrow" id="rg-tag"></p></div>
      <p class="rg-info" id="rg-info" aria-live="polite"></p><a class="rg-go" id="rg-go" hidden></a>
      <div class="rg-ctl"><button id="rg-less" class="round sm" type="button">−</button><output id="rg-n"></output><button id="rg-more" class="round sm" type="button">+</button>
        <button id="rg-stop" class="rg-pill" type="button" aria-pressed="false"></button></div>
      <div class="rg-arms">${[0, 1].map(i => `<div class="rg-arm" data-arm="${i}"><h3><b></b> <small></small></h3><div class="rg-slots" aria-hidden="true"></div>
        <div class="rg-q" aria-hidden="true"><i></i></div><dl><div><dt data-k="rgWaiting"></dt><dd data-v="waiting"></dd></div><div><dt data-k="rgDone"></dt><dd data-v="done"></dd></div>
        <div><dt data-k="rgLongest"></dt><dd data-v="oldest"></dd></div><div><dt data-k="rgSlotH"></dt><dd data-v="slotH"></dd></div></dl><p class="rg-note" data-v="note"></p></div>`).join('')}</div>
      <canvas class="chart" id="rg-chart" aria-hidden="true"></canvas>
      <div class="rg-time"><button id="rg-play" class="round sm" type="button"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path id="rg-play-i" d="M7 4v16l13-8z" fill="currentColor"/></svg></button><b id="rg-clock">00:00</b><input id="rg-t" type="range" min="0" max="${DAY}" step="${1 / 12}" value="0"></div>
      <p class="credit rg-credit" id="rg-credit"></p>
      <div class="sr" id="rg-live" aria-live="polite"></div>
    </div>`;
  root.append(el);
  const $ = s => el.querySelector(s), cv = $('#rg-cv'), chart = $('#rg-chart');
  const S = { active: false, on: new Set([0]), sel: 0, t: 0, playing: false, stopped: false, c: null, lines: null, born: 0, cache: new Map() };
  // the city on this page is first; then built cities, then templates, in the file's order
  const order = cities.map((c, i) => i).sort((a, b) => rank(cities[a]) - rank(cities[b]) || a - b);
  function rank(c) { return c.status === 'active' ? 0 : c.status === 'built' ? 1 : 2; }
  S.on = new Set([order[0]]); S.sel = order[0];      // the city this page is
  const name = c => { const n = c.names || c.name; return (n && (n[lang()] || n.en)) || c.id; }, mins = c => c.elapsed_minutes ?? c.elapsed_min ?? 0;

  // ---------- the arithmetic for the cities now switched on ----------
  function model() {
    const k = S.on.size, key = k + (S.stopped ? 's' : '');
    if (!S.cache.has(key)) { const c = S.stopped ? compareStopped(k, NODES, STOP) : compare(k, NODES); S.cache.set(key, { c, lines: c.arms.map(a => line(a, 96)), cleared: S.stopped ? c.arms.map(a => clearedAt(a, STOP)) : null }); }
    const m = S.cache.get(key); S.c = m.c; S.lines = m.lines; S.cleared = m.cleared;
    // which switched-on city each request comes from: the model takes turns among k cities
    S.from = [...S.on].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }

  // ---------- the map: cities where they are, rivers, requests on their way ----------
  let P = null, W = 0, H = 0, labels = [];
  function fit() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of cities) { x0 = Math.min(x0, c.lon); x1 = Math.max(x1, c.lon); y0 = Math.min(y0, c.lat); y1 = Math.max(y1, c.lat); }
    const kx = Math.cos(((y0 + y1) / 2) * Math.PI / 180), padT = 66, padB = 30, padX = 46;
    const sc = Math.min((W - 2 * padX) / Math.max(0.5, (x1 - x0) * kx), (H - padT - padB) / Math.max(0.5, y1 - y0));
    const ox = (W - (x1 - x0) * kx * sc) / 2, oy = padT + ((H - padT - padB) - (y1 - y0) * sc) / 2;
    P = (lon, lat) => ({ x: ox + (lon - x0) * kx * sc, y: oy + (y1 - lat) * sc }); P.sc = sc;
    const d = $('#rg-dock').getBoundingClientRect(); P.dock = { x: d.right - r.left - 6, y: d.top - r.top + d.height / 2 };
    placeLabels();
  }
  function makeLabels() {
    const box = $('#rg-labels'); box.innerHTML = ''; labels = [];
    cities.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rg-city ' + c.status; b.dataset.i = i; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = (c.outline && c.outline.grid && c.status !== 'template' ? '<canvas class="rg-thumb" width="80" height="64" aria-hidden="true"></canvas>' : '') + '<span><b></b><small></small></span>'; b.addEventListener('click', () => toggle(i)); box.append(b); labels.push(b);
    });
  }
  // A name sits as near its city's dot as there is room: clear of the other names, the other dots, the back button
  // and the service's dock. Where it has to sit away from the dot, a thin line joins them. Cities that lie close
  // together compete for the room, so the names are placed in many different orders and the tightest result is used.
  const DIRS = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]), RADII = [10, 18, 28, 40, 54, 70, 90, 114, 142, 176];
  let leads = [];
  function placeLabels() {
    if (!P) return; const rr = cv.getBoundingClientRect(), pts = cities.map(c => P(c.lon, c.lat)), size = labels.map(b => [b.offsetWidth || 110, b.offsetHeight || 44]), fixed = [];
    for (const sel of ['#rg-back', '#rg-dock']) { const r = $(sel).getBoundingClientRect(); fixed.push({ x: r.left - rr.left - 6, y: r.top - rr.top - 6, w: r.width + 12, h: r.height + 12 }); }
    pts.forEach((p, k) => fixed.push({ x: p.x - 7, y: p.y - 7, w: 14, h: 14, dot: k }));
    const run = ord => {
      const taken = fixed.slice(), out = []; let cost = 0;
      const hit = (x, y, bw, bh, me) => x < 4 || x + bw > W - 4 || y < 58 || y + bh > H - 4 || taken.some(q => q.dot !== me && x < q.x + q.w + 2 && x + bw + 2 > q.x && y < q.y + q.h + 2 && y + bh + 2 > q.y);
      for (const i of ord) {
        const p = pts[i], [bw, bh] = size[i]; let at = null;
        find: for (const r of RADII) for (const [ux, uy] of DIRS) {
          // the box touches a circle of radius r round the dot, on the side (ux, uy)
          const x = p.x + ux * (r + bw / 2) - bw / 2, y = p.y + uy * (r + bh / 2) - bh / 2;
          if (!hit(x, y, bw, bh, i)) { at = { x, y, r }; break find; }
        }
        if (!at) { at = { x: Math.max(4, Math.min(W - bw - 4, p.x + 10)), y: Math.max(58, Math.min(H - bh - 4, p.y - bh / 2)), r: 400 }; }
        cost += at.r * at.r; taken.push({ x: at.x, y: at.y, w: bw, h: bh }); out[i] = at;
      }
      return { out, cost };
    };
    let best = run(order), seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let k = 0; k < 160 && best.cost > cities.length * 100; k++) { const ord = order.slice(); for (let a = ord.length - 1; a > 0; a--) { const b2 = Math.floor(rnd() * (a + 1)); [ord[a], ord[b2]] = [ord[b2], ord[a]]; } const t = run(ord); if (t.cost < best.cost) best = t; }
    leads = [];
    cities.forEach((_, i) => { const at = best.out[i], [bw, bh] = size[i], p = pts[i]; labels[i].style.translate = `${Math.round(at.x)}px ${Math.round(at.y)}px`;
      leads[i] = at.r > 12 ? { x: Math.max(at.x, Math.min(at.x + bw, p.x)), y: Math.max(at.y, Math.min(at.y + bh, p.y)) } : null; });
  }
  const bow = p => ({ x: (p.x + P.dock.x) / 2, y: (p.y + P.dock.y) / 2 + 26 });
  function draw(now) {
    if (!P) return; const c = cv.getContext('2d'), dpr = cv.width / Math.max(1, W); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    // rivers
    c.lineCap = 'round'; c.lineJoin = 'round';
    { const R = data.rivers || {}, WIDE = { mekong: 2.4, tonle_sap: 1.7, bassac: 1.3 };
      for (const k of Object.keys(R)) { c.strokeStyle = 'rgba(58,160,255,.55)'; c.lineWidth = WIDE[k] || 1.5; for (const ln of R[k]) { c.beginPath(); ln.forEach(([lo, la], n) => { const p = P(lo, la); n ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }); c.stroke(); } } }
    thumbs(now);
    const grow = reduced ? 1 : Math.min(1, (now - S.born) / 1600), stopNow = S.stopped && S.t >= STOP.from && S.t < STOP.to;
    // lines to the service, and each city's own ground where there is a build to draw it from
    cities.forEach((ct, i) => {
      const p = P(ct.lon, ct.lat), on = S.on.has(i);
      if (on) { c.strokeStyle = stopNow ? 'rgba(255,90,77,.35)' : 'rgba(244,241,234,.2)'; c.lineWidth = 1.2; c.setLineDash(ct.status === 'template' ? [3, 5] : []); const m = bow(p); c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(m.x, m.y, P.dock.x, P.dock.y); c.stroke(); c.setLineDash([]); }
    });
    // each city's dot where the city is, and the line to its name when the name sits apart
    cities.forEach((ct, i) => {
      const p = P(ct.lon, ct.lat), on = S.on.has(i), L = leads[i];
      if (L) { c.strokeStyle = 'rgba(244,241,234,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(L.x, L.y); c.stroke(); }
      c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 5.5, 0, 6.2832);
      if (ct.status === 'active') { c.fillStyle = '#f5c451'; c.fill(); }
      else if (ct.status === 'built') { c.fillStyle = on ? '#5fd4e6' : '#0b1220'; c.fill(); c.strokeStyle = '#5fd4e6'; c.stroke(); }
      else { c.fillStyle = on ? 'rgba(244,241,234,.6)' : '#0b1220'; c.fill(); c.setLineDash([3, 3]); c.strokeStyle = 'rgba(244,241,234,.7)'; c.stroke(); c.setLineDash([]); }
    });
    // requests on their way: each leaves its city when it arrives in the model and takes a moment to cross
    if (S.c) {
      const a = S.c.arms[1], cross = 0.45;
      for (let j = 0; j < a.n; j++) {
        const t0 = a.arrival[j]; if (t0 > S.t) break; const u = (S.t - t0) / cross; if (u > 1) continue;
        const ct = cities[S.from[a.city[j] % S.from.length]], p = P(ct.lon, ct.lat), stuck = S.stopped && t0 >= STOP.from && t0 < STOP.to, e = stuck ? Math.min(u, 0.82) : u;
        const m = bow(p), x = (1 - e) * (1 - e) * p.x + 2 * (1 - e) * e * m.x + e * e * P.dock.x, y = (1 - e) * (1 - e) * p.y + 2 * (1 - e) * e * m.y + e * e * P.dock.y;
        c.fillStyle = KIND_COL[a.type[j]]; c.globalAlpha = 0.9; c.beginPath(); c.arc(x, y, 2.6, 0, 6.2832); c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  // A city's own built-up ground beside its name: building counts on a small grid, from the city's build. The city on
  // this page is whole; a built city arrives block by block when the view opens.
  let thumbsDone = false;
  function thumbs(now) {
    if (thumbsDone) return; const grow = reduced ? 1 : Math.min(1, (now - S.born) / 1900); thumbsDone = grow >= 1;
    cities.forEach((ct, i) => {
      const cv2 = labels[i] && labels[i].querySelector('.rg-thumb'), g = ct.outline; if (!cv2 || !g || !g.grid) return;
      const c = cv2.getContext('2d'), cw = cv2.width / g.cols, ch = cv2.height / g.rows, n = g.cols * g.rows, shown = Math.floor(n * (ct.status === 'active' ? 1 : grow)), col = ct.status === 'active' ? '245,196,81' : '95,212,230';
      c.clearRect(0, 0, cv2.width, cv2.height);
      for (let r = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++) { const v = +g.grid[r][q], k = r * g.cols + q; if (!v || ((k * 7919) % n) >= shown) continue; c.fillStyle = `rgba(${col},${(0.2 + 0.8 * v / 9).toFixed(2)})`; c.fillRect(q * cw, r * ch, cw - 0.5, ch - 0.5); }
    });
  }

  // ---------- the two sides ----------
  function slots() {
    el.querySelectorAll('.rg-arm').forEach((A, i) => { const n = i ? NODES * ASSUMED.slotsPerNode : ASSUMED.slotsPerNode, box = A.querySelector('.rg-slots'); if (box.children.length !== n) box.innerHTML = '<i></i>'.repeat(n); });
  }
  function paint() {
    if (!S.c) return; const stopNow = S.stopped && S.t >= STOP.from && S.t < STOP.to, end = S.t >= DAY - 1e-6;
    el.dataset.stop = stopNow ? '1' : '';
    const worst = Math.max(1, ...S.lines[0].map(p => p.waiting));
    S.c.arms.forEach((a, i) => {
      const s = at(a, S.t, S.stopped ? STOP : null), A = el.querySelector(`.rg-arm[data-arm="${i}"]`);
      const cells = A.querySelector('.rg-slots').children; for (let k = 0; k < cells.length; k++) cells[k].className = k < s.running ? (stopNow ? 'paused' : 'on') : '';
      A.querySelector('.rg-q i').style.width = Math.min(100, (s.waiting / worst) * 100).toFixed(1) + '%';
      A.querySelector('[data-v="waiting"]').textContent = num(s.waiting); A.querySelector('[data-v="done"]').textContent = num(s.done);
      A.querySelector('[data-v="oldest"]').textContent = s.waiting ? dur(s.oldest * 60) : '·'; A.querySelector('[data-v="slotH"]').textContent = num(s.slotH);
      A.querySelector('[data-v="note"]').textContent = !S.stopped ? '' : stopNow ? w('rgStopped', { a: hh(STOP.from), b: hh(STOP.to) }) + (s.lastDone >= 0 ? ' · ' + w('rgLast', { t: hh(s.lastDone) }) : '') : S.t >= STOP.to ? (S.cleared[i] !== null && S.cleared[i] <= S.t ? w('rgCleared', { t: hh(S.cleared[i]) }) : end ? w('rgNotCleared') : '') : '';
      A.dataset.behind = s.waiting > (i ? NODES : 1) * ASSUMED.slotsPerNode ? '1' : '';
    });
    $('#rg-clock').textContent = hh(Math.min(S.t, DAY - 1 / 60)); const r = $('#rg-t'); if (document.activeElement !== r || !S.drag) r.value = S.t; r.setAttribute('aria-valuetext', hh(S.t));
    $('#rg-svc-s').textContent = stopNow ? w('rgStopped', { a: hh(STOP.from), b: hh(STOP.to) }) : w('rgProposed');
    drawChart();
  }
  function drawChart() {
    const dpr = Math.min(2, devicePixelRatio || 1), Wd = chart.clientWidth, Hd = chart.clientHeight; if (!Wd) return;
    if (chart.width !== Math.round(Wd * dpr)) { chart.width = Math.round(Wd * dpr); chart.height = Math.round(Hd * dpr); }
    const c = chart.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wd, Hd);
    const max = Math.max(8, ...S.lines.flatMap(L => L.map(p => p.waiting))), X = t => 4 + (t / DAY) * (Wd - 8), Y = v => Hd - 14 - (v / max) * (Hd - 22);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, 0, Wd, Hd);
    if (S.stopped) { c.fillStyle = 'rgba(255,90,77,.16)'; c.fillRect(X(STOP.from), 0, X(STOP.to) - X(STOP.from), Hd - 14); }
    S.lines.forEach((L, i) => { c.strokeStyle = i ? '#5fd4e6' : '#ffb347'; c.lineWidth = 2; c.beginPath(); L.forEach((p, k) => { k ? c.lineTo(X(p.t), Y(p.waiting)) : c.moveTo(X(p.t), Y(p.waiting)); }); c.stroke(); });
    c.fillStyle = 'rgba(11,18,32,.55)'; c.fillRect(X(S.t), 0, Wd - X(S.t), Hd); c.fillStyle = '#f5c451'; c.fillRect(X(S.t) - 1, 0, 2, Hd);
    c.fillStyle = '#b7c0cf'; c.font = '10px Kantumruy Pro, system-ui'; for (let h = 0; h <= DAY; h += 6) c.fillText(hh(h % 24), Math.min(Wd - 30, X(h) + 2), Hd - 3);
  }

  // ---------- words ----------
  function info(i) {
    const c = cities[i], n = name(c), f = c.features || [], ok = f.filter(x => x.status === 'verified').length, gaps = f.filter(x => x.status === 'unavailable' || x.status === 'failed').map(x => String(x.id).replace(/-/g, ' '));
    if (c.status === 'active') { const h = head ? head() : null; return w('rgInfoActive', { c: n }) + (h ? ' ' + h : ''); }
    if (c.first) return w('rgInfoFirst', { c: n });
    if (c.status === 'built') return w('rgInfoBuilt', { c: n, t: dur(mins(c)), a: ok, b: f.length, g: gaps.length ? gaps.join(', ') : '·' });
    return w('rgInfoTemplate', { c: n });
  }
  function text() {
    el.setAttribute('aria-label', w('rgA')); $('#rg-title').textContent = w('rgTitle'); $('#rg-tag').innerHTML = tag(w, 'sim', 'rg-sim');
    $('#rg-back').setAttribute('aria-label', w('rgBack')); $('#rg-less').setAttribute('aria-label', w('rgFewer')); $('#rg-more').setAttribute('aria-label', w('rgMore'));
    $('#rg-credit').innerHTML = `${esc(w('rgRivers'))}: <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>`;
    $('#rg-svc').textContent = w('rgService'); $('#rg-t').setAttribute('aria-label', w('rgHour')); $('#rg-stop').textContent = w('rgStop', { a: hh(STOP.from).slice(0, 2), b: hh(STOP.to).slice(0, 2) });
    el.querySelectorAll('[data-k]').forEach(d => { d.textContent = w(d.dataset.k); });
    el.querySelectorAll('.rg-arm').forEach((A, i) => { A.querySelector('h3 b').textContent = i ? w('rgNodeN', { n: NODES }) : w('rgNode1'); A.querySelector('h3 small').textContent = w('rgAssumed'); });
    cities.forEach((c, i) => { const b = labels[i], on = S.on.has(i); b.querySelector('b').textContent = name(c); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on);
      b.querySelector('small').textContent = c.status === 'active' ? (head ? head(true) || '' : '') : c.first ? w('rgFirst') : c.status === 'built' ? w('rgBuilt', { t: dur(mins(c)) }) : on ? w('evWhatIf') : w('rgTemplate'); });
    $('#rg-n').textContent = S.on.size === 1 ? w('rgCity1') : w('rgCities', { n: S.on.size }); $('#rg-less').disabled = S.on.size <= 1; $('#rg-more').disabled = S.on.size >= cities.length;
    $('#rg-info').textContent = info(S.sel);
    // a built city has a page of its own
    { const c = cities[S.sel], go = $('#rg-go'), h = c.status !== 'active' && c.status !== 'template' ? cityHref(c) : null; go.hidden = !h; if (h) { go.href = h; go.textContent = w('rgOpenCity', { c: name(c) }) + ' ›'; } }
    $('#rg-play').setAttribute('aria-label', w(S.playing ? 'pause' : 'play'));
    placeLabels();
  }
  function say() { if (!S.c) return; const e = S.c.arms.map(a => at(a, DAY, S.stopped ? STOP : null)); $('#rg-live').textContent = `${$('#rg-n').textContent}. ${w('rgNode1')}: ${w('rgWaiting')} ${e[0].waiting}. ${w('rgNodeN', { n: NODES })}: ${w('rgWaiting')} ${e[1].waiting}.`; }

  // ---------- what a person does ----------
  function changed(restart) { model(); text(); if (restart && !reduced) { if (S.t >= DAY - 1e-6) S.t = 0; setPlaying(true); } paint(); say(); }
  function toggle(i) {
    S.sel = i;
    if (cities[i].status === 'active') { text(); return; }                       // the city on this page stays on
    if (S.on.has(i)) S.on.delete(i); else S.on.add(i);
    changed(true);
  }
  function step(d) {
    if (d > 0) { const i = order.find(k => !S.on.has(k)); if (i === undefined) return; S.on.add(i); S.sel = i; }
    else { const i = [...order].reverse().find(k => S.on.has(k) && cities[k].status !== 'active'); if (i === undefined) return; S.on.delete(i); S.sel = order.find(k => S.on.has(k)); }
    changed(true);
  }
  function setPlaying(p) { S.playing = !!p && !reduced; $('#rg-play-i').setAttribute('d', S.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z'); $('#rg-play').setAttribute('aria-label', w(S.playing ? 'pause' : 'play')); }
  $('#rg-less').addEventListener('click', () => step(-1)); $('#rg-more').addEventListener('click', () => step(1));
  $('#rg-stop').addEventListener('click', () => { S.stopped = !S.stopped; $('#rg-stop').setAttribute('aria-pressed', String(S.stopped)); if (S.stopped && !reduced) { S.t = Math.max(0, STOP.from - 1.5); setPlaying(true); model(); text(); paint(); say(); } else changed(false); });
  $('#rg-play').addEventListener('click', () => { if (S.t >= DAY - 1e-6) S.t = 0; setPlaying(!S.playing); });
  const range = $('#rg-t'); range.addEventListener('input', () => { S.drag = true; setPlaying(false); S.t = +range.value; paint(); }); range.addEventListener('change', () => { S.drag = false; });
  $('#rg-back').addEventListener('click', () => leave());
  // pushing in again leaves, as pulling out arrived: the wheel, a pinch, or the + key
  let pull = 0, pinch = null;
  $('.rg-map').addEventListener('wheel', e => { e.preventDefault(); const dy = (e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY) * (e.ctrlKey ? 0.011 : 0.0015); pull = dy < 0 ? pull - dy : 0; if (pull > 0.45) leave(); }, { passive: false });
  const pts = new Map(), mapEl = $('.rg-map');
  mapEl.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } });
  mapEl.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; if (Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) > pinch * 1.5) { pinch = null; leave(); } } });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) mapEl.addEventListener(ev, e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; });

  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (S.active) { fit(); paint(); } }).observe(mapEl);
  let last = 0;
  function frame(now) {
    if (!S.active) return; const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.playing) { S.t = Math.min(DAY, S.t + dt * DAY / PLAY_S); if (S.t >= DAY) setPlaying(false); paint(); }
    draw(now);
  }
  function enter(opts = {}) {
    if (S.active) return; S.active = true; el.hidden = false; document.documentElement.classList.add('regional'); pull = 0;
    if (opts.n) { S.on = new Set(order.slice(0, Math.max(1, Math.min(cities.length, opts.n)))); }
    else if (S.on.size === 1) { const b = order.find(k => cities[k].status === 'built'); if (b !== undefined) { S.on.add(b); S.sel = b; } }   // the built city joins as the view opens
    if (!labels.length) makeLabels(); slots(); model(); text(); fit();
    S.born = performance.now(); thumbsDone = false; S.t = reduced ? DAY : 0; setPlaying(!reduced); paint(); say(); last = performance.now();
    if (onEnter) onEnter(opts); $('#rg-back').focus({ preventScroll: true });
  }
  function leave(silent) { if (!S.active) return; S.active = false; setPlaying(false); el.hidden = true; document.documentElement.classList.remove('regional'); if (onLeave) onLeave(!!silent); }
  const evidence = () => ({ kind: 'sim', rows: [[w('evHow'), w('rgHow', { r: ASSUMED.per_city_per_h, a: ASSUMED.service_h[0], b: ASSUMED.service_h[1], c: ASSUMED.service_h[2] })], [w('evUnit'), w('rgKinds').join(' · ')], [w('evWhere'), w('rgWhere')]], record: S.c ? receipt(S.c) : null });
  return { el, enter, leave, frame, resize: () => { if (S.active) { fit(); paint(); } }, setLang: () => { if (labels.length) { text(); paint(); } }, evidence, get active() { return S.active; }, get n() { return S.on.size; }, state: () => ({ ...S, on: [...S.on], end: S.c ? S.c.arms.map(a => at(a, DAY, S.stopped ? STOP : null)) : null, now: S.c ? S.c.arms.map(a => at(a, S.t, S.stopped ? STOP : null)) : null, cleared: S.cleared, receipt: S.c ? receipt(S.c) : null }), set: o => { if (o.t !== undefined) { setPlaying(false); S.t = Math.max(0, Math.min(DAY, o.t)); } if (o.stopped !== undefined && o.stopped !== S.stopped) { S.stopped = o.stopped; $('#rg-stop').setAttribute('aria-pressed', String(S.stopped)); } if (o.n) S.on = new Set(order.slice(0, Math.max(1, Math.min(cities.length, o.n)))); model(); text(); paint(); say(); }, cities: () => cities.map((c, i) => ({ id: c.id, status: c.status, on: S.on.has(i) })) };
}
