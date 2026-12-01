// One policy for motion on the city page (1 Dec: people liked the animation and felt vertigo).
// What moves is one of four kinds, and the policy restricts the first:
//   camera   the map's point of view travelling or turning
//   data     traffic, rain, light spreading through streets, a chart: small and local, left as they are
//   time     the bar playing
//   change   one picture giving way to another
// 'still' is how the page opens. The camera moves under the person's fingers, and in one short step when they press a
// camera button (north up, whole city). Where the tour needs another view, the view changes in one cut on their Next.
// 'cine' is the sunrise opening, the tour's flights and turns, and the drop into a street: on when the person turns it on.
// The device's own "reduce motion" setting comes first: no easing anywhere, and the page starts no playback by itself.

const ok = v => (v === 'cine' || v === 'still' ? v : null);

// how long a camera move may take. who: 'button' (the person pressed a camera button) or 'auto' (anything else)
export function moveMs({ reduced, cine }, who, ms) {
  if (reduced || !(ms > 0)) return 0;
  if (cine) return ms;
  return who === 'button' ? Math.min(ms, 600) : 0;
}

export function createMotion({ query = null, fallback = null, storage = null } = {}) {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const box = storage || (() => { try { return localStorage; } catch (e) { return null; } })();
  const read = () => { try { return box ? box.getItem('arun.motion') : null; } catch (e) { return null; } };
  // a link's or a test's ?motion= first, then what the person picked on any ARUN page, then the page's own default
  let mode = ok(query && query.get('motion')) || ok(read()) || ok(fallback) || 'still';
  const forced = !!(query && query.has('still')), subs = [];
  const tell = () => subs.forEach(f => f());
  const api = {
    get os() { return !!(mq && mq.matches); },
    get reduced() { return api.os || forced; },
    get mode() { return mode; },
    get cine() { return mode === 'cine' && !api.reduced; },
    ms(who, ms) { return moveMs(api, who, ms); },
    set(v) { v = ok(v) || 'still'; if (v === mode) return; mode = v; try { if (box) box.setItem('arun.motion', v); } catch (e) { /* private mode */ } tell(); },
    on(f) { subs.push(f); },
  };
  // the device setting can change while the page is open
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', tell); else if (mq.addListener) mq.addListener(tell); }
  return api;
}
