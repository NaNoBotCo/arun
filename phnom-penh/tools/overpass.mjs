// One Overpass request at a time, with mirrors, a generic user agent and a pause before trying again when a mirror answers with an error page.
// import { overpass } from './overpass.mjs';  const json = await overpass(query, { tries: 4 });
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function overpass(q, { tries = 4, timeoutMs = 180000, pauseMs = 20000 } = {}) {
  let last = 'no answer';
  for (let t = 0; t < tries; t++) {
    for (const host of MIRRORS) {
      try {
        const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'arun-fetch/1.0 (map data, one request at a time)' }, signal: AbortSignal.timeout(timeoutMs) });
        const text = await r.text();
        if (r.ok) { const js = JSON.parse(text); if (js.elements) return js; }
        last = `${host} HTTP ${r.status}`;
      } catch (e) { last = `${host} ${String(e.message || e).slice(0, 60)}`; }
      console.error('overpass:', last);
    }
    await sleep(pauseMs * (t + 1));
  }
  throw new Error('no Overpass mirror answered: ' + last);
}
