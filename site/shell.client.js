// Runs on the platform pages. Plain script, no build step: tools/site.mjs inlines it.
// Storage contract shared with the Laboratory (and read by the city page once it adopts it):
//   localStorage 'arun.lang'    'en' | 'km' | 'th'       set when a person picks a language
//   localStorage 'arun.motion'  'full' | 'reduced'       set when a person presses the motion button
//   sessionStorage 'arun.return' a city link (#v=1&…)     set by the city page when a person leaves it for one of
//                                                        these pages; read here to offer the way back
// Order for language: ?lang= in the address, then the stored choice, then the browser's languages, then English.
(function () {
  var D = document, R = D.documentElement, LANGS = ['en', 'km', 'th'], CFG = window.ARUN || {};
  var get = function (s, k) { try { return s.getItem(k); } catch (e) { return null; } };
  var put = function (s, k, v) { try { s.setItem(k, v); } catch (e) { /* private mode */ } };
  var q = new URLSearchParams(location.search);

  function pickLang() {
    var a = q.get('lang');
    if (LANGS.indexOf(a) >= 0) return a;
    a = get(localStorage, 'arun.lang');
    if (LANGS.indexOf(a) >= 0) return a;
    var n = navigator.languages || [navigator.language || 'en'];
    for (var i = 0; i < n.length; i++) { var c = String(n[i]).slice(0, 2).toLowerCase(); if (LANGS.indexOf(c) >= 0) return c; }
    return 'en';
  }
  var lang = pickLang();
  var listeners = [];
  function setLang(l, store) {
    if (LANGS.indexOf(l) < 0) return;
    lang = l; R.lang = l; R.setAttribute('data-lang', l);
    if (store) put(localStorage, 'arun.lang', l);
    D.querySelectorAll('.langs button[data-code]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.code === l)); });
    // links into the city carry the language, because the published city page reads it from the address
    D.querySelectorAll('a[data-city]').forEach(function (a) { var p = a.getAttribute('data-city').split('#'); a.href = p[0] + '?lang=' + l + (p[1] ? '#' + p[1] + '&l=' + l : ''); });
    D.querySelectorAll('a[data-lab]').forEach(function (a) { a.href = a.getAttribute('data-lab'); });
    var t = D.querySelector('meta[name="arun-title-' + l + '"]'); if (t) D.title = t.content;
    listeners.forEach(function (f) { f(l); });
  }
  function motion() {
    var m = get(localStorage, 'arun.motion') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full');
    R.setAttribute('data-motion', m); return m;
  }
  if (q.has('card')) R.setAttribute('data-card', '1');
  R.setAttribute('data-lang', lang); R.lang = lang; motion();

  // words for values that arrive after the page is built
  var W = CFG.words || {};
  var w = function (k, v) { var s = (W[lang] && W[lang][k]) || (W.en && W.en[k]) || k; return s.replace(/\{(\w+)\}/g, function (_, n) { return v && v[n] !== undefined ? v[n] : ''; }); };
  var LOC = { en: 'en-GB', km: 'km', th: 'th' };
  var day = function (iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  // an instant, shown on Phnom Penh's clock whatever the device's own clock or zone
  var when = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(LOC[lang], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Phnom_Penh' }) + ' ICT'; };
  var dayDiff = function (a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5); };
  var ppDay = function (iso) { return new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10); };

  function live(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 9000);
    return fetch(url, { signal: c.signal, cache: 'no-store' }).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  var river = null, now = null;
  function paintRiver() {
    D.querySelectorAll('[data-live="river"]').forEach(function (el) {
      var snap = CFG.river, mode = el.dataset.mode || 'line';
      if (!river) { el.dataset.state = 'wait'; el.textContent = w(mode === 'line' ? 'home.river.snap' : 'obs.river.live.wait'); return; }
      if (river.fail) { el.dataset.state = 'fail'; el.textContent = mode === 'feed' ? w('evi.feed.fail') : mode === 'line' ? w('home.river.failed', { date: day(snap.observed) }) : w('obs.river.live.fail'); return; }
      // the feed's own clock says how old its newest reading is; the device's clock is not trusted for this
      var age = dayDiff(ppDay(river.checked_at), river.observed), old = age > 1;
      el.dataset.state = old ? 'old' : 'ok';
      if (mode === 'feed') { el.textContent = old ? w('evi.feed.old', { obs: day(river.observed) }) : w('evi.feed.ok', { obs: day(river.observed), got: when(river.checked_at) }); return; }
      if (old) { el.textContent = w('home.river.old', { date: day(river.observed) }) + ' ' + w('home.river.checked', { time: when(river.checked_at) }); return; }
      if (mode === 'line') { el.textContent = w('home.river.checked', { time: when(river.checked_at) }); return; }
      el.textContent = river.observed > snap.observed ? w('obs.river.live.newer', { v: river.level.toFixed(2), date: day(river.observed), time: when(river.checked_at) }) : w('obs.river.live.same', { time: when(river.checked_at) });
    });
    if (river && !river.fail && CFG.river && river.observed > CFG.river.observed) {
      D.querySelectorAll('[data-river="level"]').forEach(function (el) { el.textContent = river.level.toFixed(2); });
      D.querySelectorAll('[data-river="date"]').forEach(function (el) { el.textContent = w('home.river.on', { date: day(river.observed) }); });
      D.querySelectorAll('[data-river="next"]').forEach(function (el) { var f = river.forecast && river.forecast[0]; el.textContent = f ? w('home.river.next', { date: day(f.valid), v: f.level.toFixed(2) }) : ''; });
      D.querySelectorAll('[data-river="tag"]').forEach(function (el) { el.hidden = false; });
    }
    if (river && !river.fail && dayDiff(ppDay(river.checked_at), river.observed) > 1) D.querySelectorAll('[data-river="ev"]').forEach(function (el) { el.className = 'ev ev-none'; el.textContent = w('ev.none'); });
  }
  function paintNow() {
    D.querySelectorAll('[data-live="now"]').forEach(function (el) {
      var part = el.dataset.part;
      if (!now) { el.dataset.state = 'wait'; el.textContent = w(part === 'feed' ? 'evi.feed.wait' : 'obs.now.wait'); return; }
      if (now.fail) { el.dataset.state = 'fail'; el.textContent = w(part === 'feed' ? 'evi.feed.fail' : 'obs.now.fail'); return; }
      // air: a list of sensors, each { pm25, at }; weather: { t, rain, wind, at } with `at` on Phnom Penh's clock
      var air = (now.air || []).filter(function (s) { return s && typeof s.pm25 === 'number' && s.pm25 >= 0 && !isNaN(Date.parse(s.at)); });
      var x = now.weather || {}, xAt = x.at ? (/[zZ]|[+-]\d\d:?\d\d$/.test(x.at) ? x.at : x.at + ':00+07:00') : null;
      var newest = air.map(function (s) { return s.at; }).sort().pop() || null;
      if (part === 'air') {
        if (!air.length) { el.dataset.state = 'old'; el.textContent = w('obs.now.air.none'); return; }
        var v = air.map(function (s) { return s.pm25; }).sort(function (p, r) { return p - r; }), med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
        el.dataset.state = 'ok'; el.textContent = (Math.round(med * 10) / 10) + ' µg/m³ · ' + w('obs.now.air.n', { n: air.length }) + ' · ' + w('obs.now.at', { obs: when(newest), got: when(now.at) });
      } else if (part === 'wx') {
        if (typeof x.t !== 'number') { el.dataset.state = 'old'; el.textContent = w('obs.now.fail'); return; }
        el.dataset.state = 'ok'; el.textContent = Math.round(x.t) + ' °C · ' + (x.rain || 0) + ' mm · ' + Math.round(x.wind || 0) + ' km/h · ' + w('obs.now.at', { obs: when(xAt), got: when(now.at) });
      } else { el.dataset.state = 'ok'; el.textContent = w('evi.feed.ok', { obs: when(newest || xAt || now.at), got: when(now.at) }); }
    });
  }
  function askFeeds() {
    if (!CFG.feed || q.has('card')) return;
    if (D.querySelector('[data-live="river"]')) {
      paintRiver();
      live(CFG.feed + 'river').then(function (j) {
        var b = j && j.bulletins && j.bulletins[j.latest], s = b && b.stations && b.stations.filter(function (x) { return x.code === '033401'; })[0];
        if (!s || typeof s.level !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(j.latest) || isNaN(Date.parse(j.checked_at))) throw new Error('shape');
        river = { observed: b.observedDate || j.latest, level: s.level, forecast: (s.forecast || []).filter(function (f) { return typeof f.level === 'number'; }), checked_at: j.checked_at };
      }).catch(function () { river = { fail: true }; }).then(paintRiver);
    }
    if (D.querySelector('[data-live="now"]')) {
      paintNow();
      live(CFG.feed + 'now').then(function (j) { if (!j || typeof j !== 'object') throw new Error('shape'); now = j; }).catch(function () { now = { fail: true }; }).then(paintNow);
    }
  }
  listeners.push(function () { paintRiver(); paintNow(); });

  function ready() {
    D.querySelectorAll('.langs button[data-code]').forEach(function (b) { b.addEventListener('click', function () { setLang(b.dataset.code, true); }); });
    var mb = D.querySelector('.motion');
    var paintMotion = function () { if (!mb) return; var red = R.getAttribute('data-motion') === 'reduced'; mb.setAttribute('aria-pressed', String(red)); mb.querySelectorAll('[data-m]').forEach(function (s) { s.hidden = (s.dataset.m === 'on') === red; }); };
    if (mb) mb.addEventListener('click', function () { put(localStorage, 'arun.motion', R.getAttribute('data-motion') === 'reduced' ? 'full' : 'reduced'); motion(); paintMotion(); });
    paintMotion();
    var menu = D.querySelector('.menu-btn');
    if (menu) {
      menu.addEventListener('click', function () { var o = !D.body.classList.contains('open'); D.body.classList.toggle('open', o); menu.setAttribute('aria-expanded', String(o)); });
      D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && D.body.classList.contains('open')) { D.body.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.focus(); } });
    }
    var sun = D.querySelector('.brand .sun');
    if (sun) sun.parentNode.addEventListener('pointerdown', function () { sun.classList.add('pop'); setTimeout(function () { sun.classList.remove('pop'); }, 500); });
    var un = R.getAttribute('data-unknown');
    if (un) D.querySelectorAll('[data-unknown-name]').forEach(function (el) { el.textContent = un; });
    // the way back to the city, with the view the person left
    var back = get(sessionStorage, 'arun.return');
    if (back && /^#v=1&[\w=&.,%-]{1,300}$/.test(back)) { R.setAttribute('data-from-city', '1'); D.querySelectorAll('a[data-back]').forEach(function (a) { a.setAttribute('data-city', a.getAttribute('data-back') + back); }); }
    setLang(lang, q.has('lang') && LANGS.indexOf(q.get('lang')) >= 0);
    // the words have now changed length: a link to a part of the page (evidence/#src-dhrw) is brought back into view
    if (location.hash.length > 1) { try { var at = D.getElementById(decodeURIComponent(location.hash.slice(1))); if (at) at.scrollIntoView(); } catch (e) { /* an address that is not an id */ } }
    askFeeds();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready); else ready();
  window.__arunShell = { lang: function () { return lang; }, setLang: setLang, river: function () { return river; }, now: function () { return now; } };
})();
