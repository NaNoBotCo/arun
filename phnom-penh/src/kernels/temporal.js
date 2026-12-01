// Records with two times each: when a thing became available, and when this system took it in.
// knownAt() answers "what was known then" without later corrections or back-filled values; forecastRecord() refuses
// a forecast that names an input from after its own issue time. digest() is a SHA-256 of the record in a fixed key
// order. A hash made on this device shows the record was not changed afterwards; it does not show when it was made
// (that needs a signed log or a timestamp service outside this page, which does not exist yet).
// Ported from the handoff of 1 Dec 2026 (prototype/temporal.mjs); the tests hold that file as the reference.

export function canonical(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' && Number.isFinite(v)) return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && Object.getPrototypeOf(v) === Object.prototype) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  throw Error('non-JSON value');
}

const STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
function instant(x) {
  if (typeof x !== 'string' || !STAMP.test(x) || !Number.isFinite(Date.parse(x))) throw Error('invalid offset-aware timestamp');
  return Date.parse(x);
}

export function knownAt(records, cutoff) {
  const t = instant(cutoff);
  return records.filter(r => instant(r.availableAt) <= t && instant(r.ingestedAt) <= t);
}

export function forecastRecord({ issuedAt, targetAt, modelVersion, seed, inputs, prediction, kind = 'synthetic' }) {
  if (instant(targetAt) <= instant(issuedAt)) throw Error('target must follow issue');
  if (!['synthetic', 'forecast'].includes(kind) || typeof modelVersion !== 'string' || !modelVersion || !Number.isInteger(seed)) throw Error('invalid metadata');
  if (!Array.isArray(inputs) || inputs.some(i => instant(i.availableAt) > instant(issuedAt) || instant(i.ingestedAt) > instant(issuedAt))) throw Error('future input leakage');
  const rec = { schema: 'arun.temporal.forecast.v0.1', issuedAt, targetAt, modelVersion, seed, inputs, prediction, kind };
  canonical(rec);
  return rec;
}

export async function digest(record) {
  const bytes = new TextEncoder().encode(canonical(record));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, '0')).join('');
}
