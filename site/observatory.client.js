// Two things a person can do on the Observatory, both inside sections that were already there.
//  1. Forecast the river: one past day is picked, the days after it are covered, the person drags a dot to
//     where they think the level will be three days on, and the page shows what happened beside DHRW's own
//     forecast and the two plain ones. Arithmetic: site/river-math.mjs (inlined above this script as riverMath).
//  2. Rain seen from orbit: the newest half-hour frames of NASA's satellite rain estimate over Cambodia.
//     It is not ground radar and it is hours behind; the page says both.
(function () {
  var D = document, CFG = window.ARUN_OBS || {}, W = CFG.words || {};
  var lang = function () { return D.documentElement.getAttribute('data-lang') || 'en'; };
  var w = function (k, v) { var s = (W[lang()] && W[lang()][k]) || (W.en && W.en[k]) || k; return s.replace(/\{(\w+)\}/g, function (_, n) { return v && v[n] !== undefined ? v[n] : ''; }); };
  var LOC = { en: 'en-GB', km: 'km', th: 'th' };
  var day = function (iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC[lang()], { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
  var calm = function () { return D.documentElement.getAttribute('data-motion') === 'reduced'; };
  var NS = 'http://www.w3.org/2000/svg';
  var el = function (n, a, t) { var e = D.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; return e; };

  // ---------- 1. forecast the river ----------
  (function () {
    var box = D.getElementById('rt'), start = D.getElementById('rt-start');
    if (!box || !start || !CFG.days || typeof riverMath !== 'function') return;
    var days = CFG.days, M = riverMath(days), pool = M.playable(), tally = { n: 0, beat: 0 }, st = null;
    var svg = box.querySelector('svg'), ask = box.querySelector('.rt-ask'), out = box.querySelector('.rt-out'), show = box.querySelector('.rt-show'), next = box.querySelector('.rt-next'), score = box.querySelector('.rt-tally');
    var Wd = 640, H = 300, L = 44, R = 20, T = 20, B = 30, BACK = 9;
    // the drawing is as many units wide as the panel is pixels, so labels are their stated size on a phone too
    function fit() { var cw = svg.clientWidth || 640; Wd = Math.max(300, Math.min(640, Math.round(cw))); H = Wd < 480 ? 270 : 300; BACK = Wd < 480 ? 6 : 9; svg.setAttribute('viewBox', '0 0 ' + Wd + ' ' + H); }
    function pick() {
      fit();
      var i = pool[Math.floor(Math.random() * pool.length)];
      if (st && pool.length > 1) while (i === st.i) i = pool[Math.floor(Math.random() * pool.length)];
      var vals = [];
      for (var k = i - BACK; k <= i + 3; k++) if (M.has(k)) vals.push(days[k].v);
      [1, 2, 3].forEach(function (l) { var f = M.forecasts(i, l); vals.push(f.official, f.trend); });
      var lo = Math.min.apply(null, vals) - 0.25, hi = Math.max.apply(null, vals) + 0.25;
      st = { i: i, lo: lo, hi: hi, guess: days[i].v, done: false };
      fit(); draw(); say();
    }
    var X = function (k) { return L + (k - (st.i - BACK)) / (BACK + 3) * (Wd - L - R); };
    var Y = function (v) { return T + (1 - (v - st.lo) / (st.hi - st.lo)) * (H - T - B); };
    var V = function (y) { return st.lo + (1 - (y - T) / (H - T - B)) * (st.hi - st.lo); };
    function path(from, to) { var d = '', pen = false; for (var k = from; k <= to; k++) { if (!M.has(k)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(k).toFixed(1) + ',' + Y(days[k].v).toFixed(1); pen = true; } return d; }
    function draw() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var i = st.i, g0 = Math.ceil(st.lo * 4) / 4;
      for (var v = g0; v <= st.hi; v += 0.25) { svg.appendChild(el('line', { class: 'g', x1: L, x2: Wd - R, y1: Y(v), y2: Y(v) })); svg.appendChild(el('text', { class: 'ax', x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, v.toFixed(2))); }
      [i - BACK, i, i + 3].forEach(function (k) { if (k >= 0 && k < days.length) svg.appendChild(el('text', { class: 'ax', x: X(k), y: H - 8, 'text-anchor': 'middle' }, day(days[k].d))); });
      svg.appendChild(el('rect', { class: 'veil', x: X(i) + 1, y: T, width: X(i + 3) - X(i) + R - 2, height: H - T - B }));
      svg.appendChild(el('path', { class: 'm', d: path(i - BACK, i) }));
      if (st.done) {
        svg.appendChild(el('path', { class: 'm', d: path(i, i + 3) }));
        var f = 'M' + X(i) + ',' + Y(days[i].v);
        [1, 2, 3].forEach(function (l) { f += 'L' + X(i + l).toFixed(1) + ',' + Y(M.forecasts(i, l).official).toFixed(1); });
        svg.appendChild(el('path', { class: 'f', d: f }));
        svg.appendChild(el('circle', { class: 'dot', cx: X(i + 3), cy: Y(days[i + 3].v), r: 5, fill: 'var(--c-meas)' }));
      }
      svg.appendChild(el('line', { class: 'you', x1: X(i), y1: Y(days[i].v), x2: X(i + 3), y2: Y(st.guess) }));
      svg.appendChild(el('circle', { class: 'dot', cx: X(i), cy: Y(days[i].v), r: 5, fill: 'var(--c-meas)' }));
      var h = el('circle', { class: 'handle', id: 'rt-handle', cx: X(i + 3), cy: Y(st.guess), r: 13, tabindex: st.done ? -1 : 0, role: 'slider', 'aria-label': w('rt.handle'), 'aria-valuemin': st.lo.toFixed(2), 'aria-valuemax': st.hi.toFixed(2), 'aria-valuenow': st.guess.toFixed(2), 'aria-valuetext': st.guess.toFixed(2) + ' m' });
      svg.appendChild(h);
      svg.appendChild(el('text', { class: 'lb', x: X(i + 3) - 18, y: Y(st.guess) - 18, 'text-anchor': 'end' }, st.guess.toFixed(2) + ' m'));
      if (!st.done) h.addEventListener('keydown', function (e) { var s = e.shiftKey ? 0.1 : 0.01, d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? s : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -s : 0; if (!d) return; e.preventDefault(); set(st.guess + d); D.getElementById('rt-handle').focus(); });
    }
    function set(v) { st.guess = Math.round(Math.max(st.lo, Math.min(st.hi, v)) * 100) / 100; draw(); }
    function say() {
      var i = st.i;
      ask.textContent = w('rt.ask', { date: day(days[i].d), v: days[i].v.toFixed(2), to: day(days[i + 3].d) });
      show.hidden = st.done; next.hidden = !st.done; out.hidden = !st.done;
      if (!st.done) return;
      var m = M.judge(i, st.guess), cm = function (x) { return (Math.round(x * 10) / 10).toFixed(1); };
      out.textContent = '';
      [['rt.you', m.you, 'you'], ['rt.dhrw', m.official, 'f'], ['rt.line', m.trend, ''], ['rt.same', m.persistence, '']].sort(function (a, b) { return a[1] - b[1]; }).forEach(function (r) {
        var li = D.createElement('li'); if (r[2] === 'you') li.className = 'me';
        var b = D.createElement('b'); b.textContent = cm(r[1]) + ' cm'; li.appendChild(b); li.appendChild(D.createTextNode(' ' + w(r[0]))); out.appendChild(li);
      });
      score.textContent = w('rt.tally', { beat: tally.beat, n: tally.n });
    }
    function point(e) { var r = svg.getBoundingClientRect(); set(V((e.clientY - r.top) / r.height * H)); }
    var dragging = false;
    svg.addEventListener('pointerdown', function (e) { if (!st || st.done) return; dragging = true; try { svg.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } point(e); e.preventDefault(); });
    svg.addEventListener('pointermove', function (e) { if (dragging) point(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { svg.addEventListener(n, function () { dragging = false; }); });
    start.addEventListener('click', function () { box.hidden = false; start.hidden = true; pick(); box.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); });
    show.addEventListener('click', function () { st.done = true; var m = M.judge(st.i, st.guess); tally.n++; if (m.you < m.official) tally.beat++; draw(); say(); out.focus(); });
    next.addEventListener('click', pick);
    new MutationObserver(function () { if (st) { draw(); say(); } }).observe(D.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    window.__riverToy = { state: function () { return st; }, set: set, math: M, pool: pool };
  })();

  // ---------- 2. rain and clouds seen from orbit ----------
  // One picture, two kinds. Each kind asks NASA's service which frame times exist, takes the newest and five
  // more about half an hour apart (only times the service names), and loads them when the kind is first chosen.
  (function () {
    var box = D.getElementById('rain');
    if (!box || !CFG.rain) return;
    var C = CFG.rain, stage = box.querySelector('.rain-stage'), note = box.querySelector('.rain-note'), legend = box.querySelector('.rain-legend'), range = box.querySelector('input'), label = box.querySelector('.rain-time'), play = box.querySelector('.rain-play'), kinds = box.querySelectorAll('.rain-kind button');
    var P = {}, kind = null, timer = null;
    var icd = function (iso) { return new Date(iso).toLocaleString(LOC[lang()], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Phnom_Penh' }) + ' ICT'; };
    var pad = function (n) { return String(n).padStart(2, '0'); }, ymd = function (d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
    // "start/end/PT10M,start/end/PT30M" → every time those spans name, oldest first
    function timesIn(xml) {
      var out = [], re = /(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}Z)?)\/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\/PT(\d+)M/g, m;
      while ((m = re.exec(xml))) {
        var a = Date.parse(m[1].length === 10 ? m[1] + 'T00:00:00Z' : m[1]), b = Date.parse(m[2]), step = +m[3] * 6e4;
        if (isNaN(a) || isNaN(b) || !step || b < a) continue;
        for (var t = Math.max(a, b - 12 * 36e5); t <= b; t += step) out.push(t);
      }
      return out.sort(function (x, y) { return x - y; }).filter(function (t, k, arr) { return !k || t !== arr[k - 1]; });
    }
    function choose(all) {
      var picked = [all[all.length - 1]];
      for (var k = 1; k < C.frames; k++) { var want = picked[0] - k * C.spacing * 6e4, best = null; for (var j = all.length - 1; j >= 0; j--) if (all[j] <= want) { best = all[j]; break; } if (best !== null && picked.indexOf(best) < 0) picked.push(best); }
      return picked.sort(function (x, y) { return x - y; }).map(function (t) { return new Date(t).toISOString().slice(0, 19) + 'Z'; });
    }
    // a frame the service has named but not yet filled comes back black: mean brightness under 6 of 255
    function empty(img) {
      try { var c = D.createElement('canvas'); c.width = 24; c.height = 18; var g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 18); var d = g.getImageData(0, 0, 24, 18).data, sum = 0; for (var i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum / (d.length / 4 * 3) < 6; } catch (e) { return false; }
    }
    function paint() {
      var p = P[kind]; if (!p) return;
      box.dataset.state = p.state; box.dataset.kind = kind;
      for (var k in P) P[k].frames.forEach(function (f, j) { f.img.style.opacity = k === kind && P[k].state === 'ok' && j === P[k].at ? 1 : 0; });
      kinds.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.kind === kind)); });
      stage.setAttribute('aria-label', w(kind === 'rain' ? 'rain.alt' : 'clouds.alt'));
      legend.textContent = w(kind === 'rain' ? 'rain.legend' : 'clouds.legend');
      var ok = p.state === 'ok';
      range.disabled = !ok; play.disabled = !ok;
      if (p.state === 'fail') { note.textContent = w('rain.fail'); label.textContent = ''; return; }
      if (!ok) { note.textContent = w('obs.now.wait'); label.textContent = ''; return; }
      range.max = p.frames.length - 1; range.value = p.at;
      label.textContent = icd(p.frames[p.at].t); range.setAttribute('aria-valuetext', label.textContent);
      note.textContent = w('rain.note', { time: icd(p.frames[p.frames.length - 1].t) });
    }
    function stop() { clearInterval(timer); timer = null; play.setAttribute('aria-pressed', 'false'); }
    function go() { stop(); timer = setInterval(function () { var p = P[kind]; if (!p || p.state !== 'ok') return; p.at = (p.at + 1) % p.frames.length; paint(); }, 800); play.setAttribute('aria-pressed', 'true'); }
    function load(k) {
      var p = P[k] = { state: 'wait', frames: [], at: 0 }, c = C.products[k], now = new Date();
      var ctl = new AbortController(); setTimeout(function () { ctl.abort(); }, 10000);
      var fail = function () { p.state = 'fail'; if (kind === k) paint(); };
      fetch(c.times.replace('{a}', ymd(new Date(now - 2 * 864e5))).replace('{b}', ymd(new Date(+now + 864e5))), { signal: ctl.signal, cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (xml) {
        var all = timesIn(xml); if (!all.length) throw 0;
        var want = choose(all), left = want.length, bad = 0;
        want.forEach(function (t) {
          var img = new Image(); img.alt = ''; img.decoding = 'async'; img.crossOrigin = 'anonymous';
          img.onload = img.onerror = function (e) {
            if (e.type === 'error' || empty(img)) { bad++; img.dataset.bad = '1'; }
            if (--left) return;
            p.frames = p.frames.filter(function (f) { if (f.img.dataset.bad) { f.img.remove(); return false; } return true; });
            if (!p.frames.length) return fail();
            p.state = 'ok'; p.at = p.frames.length - 1; if (kind === k) { paint(); if (!calm() && !timer) go(); }
          };
          img.src = c.image.replace('{t}', encodeURIComponent(t));
          p.frames.push({ t: t, img: img }); stage.appendChild(img);
        });
      }).catch(fail);
    }
    function pick(k) { kind = k; if (!P[k]) load(k); paint(); }
    kinds.forEach(function (b) { b.addEventListener('click', function () { pick(b.dataset.kind); }); });
    range.addEventListener('input', function () { stop(); P[kind].at = +range.value; paint(); });
    play.addEventListener('click', function () { if (timer) stop(); else go(); });
    new MutationObserver(paint).observe(D.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    pick('rain');
    window.__rain = { frames: function (k) { var p = P[k || kind]; return p ? p.frames.map(function (f) { return f.t; }) : []; }, state: function (k) { var p = P[k || kind]; return p ? p.state : null; }, kind: function () { return kind; }, timesIn: timesIn };
  })();
})();
