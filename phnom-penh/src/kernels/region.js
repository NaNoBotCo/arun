// The region view's arithmetic: the same requests sent to one assumed node and to several, and the same again with
// the shared service stopped for a few hours. Pure functions, no DOM.
//
// The queue is the laboratory's E19 kernel (src/kernels/e19.js at the repo root), used as it is. Every number here is
// an assumption or a simulation: requests per city per hour, hours of work per request, slots per node, the seed.
// Nothing in it is a count of real requests, real customers, real machines or anyone's facility.
import { simulate, makeWorkload, normalizeConfig, timeSeries } from '../../../src/kernels/e19.js';

export const SEED = 271828;
export const MAX_CITIES = 7;   // the handoff's prototype stops at six; a seventh city is the same rule carried one further
// the three kinds of request, in E19's order (its type 0, 1, 2)
export const KINDS = ['ensembles', 'analysis', 'geospatial'];
// carried over from the handoff's prototype/model.js without change
export const ASSUMED = Object.freeze({ horizon_h: 24, per_city_per_h: 6, slotsPerNode: 4, service_h: [0.5, 1.5, 0.75], mix: [0.4, 0.3, 0.3], memory_gb: [8, 32, 16], nodeMemory_gb: 128 });

export function config(cityCount, cpuNodes) {
  if (!Number.isInteger(cityCount) || cityCount < 1 || cityCount > MAX_CITIES) throw new Error('cityCount');
  if (!Number.isInteger(cpuNodes) || cpuNodes < 1 || cpuNodes > 32) throw new Error('nodes');
  return { horizon_h: ASSUMED.horizon_h, arrivals_per_h: ASSUMED.per_city_per_h * cityCount, slotsPerNode: ASSUMED.slotsPerNode, gpuNodes: 0, policy: 'fifo', service_h: ASSUMED.service_h.slice(), mix: ASSUMED.mix.slice(), memory_gb: ASSUMED.memory_gb.slice(), nodeMemory_gb: ASSUMED.nodeMemory_gb, drain: false, cpuNodes };
}

// One arm as the page reads it: when each request arrived, started and ended (hours from 0), which city sent it,
// and E19's own digest of the run.
function arm(res, cityCount, nodes) {
  const { arrival, start, end, type } = res.jobs;
  // which city a request came from: the cities take turns in the order the requests arrive. Any rule would do, since
  // the requests are one stream; this one is fixed and the same in both arms.
  const city = Uint8Array.from(arrival, (_, j) => j % cityCount);
  return { nodes, slots: res.totalSlots, n: res.n, arrival, start, end, type, city, digest: res.digest, metrics: res.metrics };
}

// The same requests (same seed, so the same arrival times and the same hours of work) on one node and on `nodes`.
export function compare(cityCount = 1, nodes = 8) {
  const out = [1, nodes].map(k => { const r = simulate(config(cityCount, k), SEED); if (!r.ok) throw new Error(r.reason); return r; });
  return { cityCount, nodes, seed: SEED, assumed: ASSUMED, arms: out.map((r, i) => arm(r, cityCount, i ? nodes : 1)), series: out.map(r => timeSeries(r, 48)) };
}

// The same requests with the whole service stopped from `from` to `to` (hours). Work in hand is put down and picked up
// again where it stopped; requests that arrive while it is stopped wait. Done with E19 itself: on the service's own
// clock the stopped hours do not exist, so the arrivals are moved onto that clock, E19 runs them as an explicit list,
// and the start and end times are moved back.
export function compareStopped(cityCount = 1, nodes = 8, stop = { from: 9, to: 12 }) {
  const { from, to } = stop, gap = to - from, T = ASSUMED.horizon_h;
  if (!(from >= 0 && to > from && to <= T)) throw new Error('stop');
  const onClock = t => (t <= from ? t : t < to ? from : t - gap), back = x => (x >= from ? x + gap : x), backEnd = x => (x > from ? x + gap : x);
  const arms = [1, nodes].map(k => {
    const cfg = config(cityCount, k), wl = makeWorkload(normalizeConfig(cfg), SEED);
    const jobs = wl.t.map((t, j) => ({ t: onClock(t), type: wl.type[j], service_h: wl.svc[j] }));
    const r = simulate({ ...cfg, horizon_h: T - gap, jobs }, SEED); if (!r.ok) throw new Error(r.reason);
    const a = arm(r, cityCount, k);
    a.arrival = Float64Array.from(wl.t);
    a.start = Float64Array.from(r.jobs.start, x => (x < 0 ? -1 : back(x)));
    a.end = Float64Array.from(r.jobs.end, (x, j) => (r.jobs.start[j] < 0 ? -1 : backEnd(x)));
    return a;
  });
  return { cityCount, nodes, seed: SEED, assumed: ASSUMED, stop: { from, to }, arms };
}

// What an arm looks like at hour t: arrived, done, in hand, waiting, the longest any waiting request has waited,
// slot-hours of work done so far, and when the newest finished result came back.
export function at(a, t, stop = null) {
  let arrived = 0, done = 0, running = 0, waiting = 0, oldest = 0, lastDone = -1, slotH = 0;
  const lost = (s, e) => (stop ? Math.max(0, Math.min(e, stop.to) - Math.max(s, stop.from)) : 0);   // stopped hours inside [s, e]
  for (let j = 0; j < a.n; j++) {
    if (a.arrival[j] > t) break;
    arrived++;
    const s = a.start[j], e = a.end[j];
    if (s >= 0 && s <= t) {
      const upto = Math.min(e, t); slotH += upto - s - lost(s, upto);
      if (e <= t) { done++; if (e > lastDone) lastDone = e; } else running++;
    } else { waiting++; oldest = Math.max(oldest, t - a.arrival[j]); }
  }
  return { t, arrived, done, running, waiting, oldest, lastDone, slotH };
}

// Waiting and in hand on an even grid of hours, for the chart.
export function line(a, points = 96, T = ASSUMED.horizon_h) {
  const out = [];
  for (let k = 0; k <= points; k++) { const s = at(a, (T * k) / points); out.push({ t: s.t, waiting: s.waiting, running: s.running, done: s.done }); }
  return out;
}

// After a stop: the hour the queue is first empty again, or null if it is not empty by the end of the day.
export function clearedAt(a, stop, T = ASSUMED.horizon_h, step = 1 / 12) {
  for (let t = stop.to; t <= T + 1e-9; t += step) if (at(a, t).waiting === 0) return Math.round(t / step) * step;
  return null;
}

// A short record of a comparison, for the evidence box and for a file a person can save.
export function receipt(c) {
  const end = ASSUMED.horizon_h;
  return {
    schema: 'arun.region.queue.v1', label: 'Simulated', seed: c.seed, cities: c.cityCount,
    assumed: { requests_per_city_per_hour: ASSUMED.per_city_per_h, hours_of_work_by_kind: ASSUMED.service_h, share_by_kind: ASSUMED.mix, slots_per_node: ASSUMED.slotsPerNode, window_hours: end },
    stopped: c.stop || null,
    arms: c.arms.map(a => { const s = at(a, end, c.stop || null); return { nodes: a.nodes, slots: a.slots, arrived: s.arrived, done: s.done, in_hand: s.running, waiting: s.waiting, longest_wait_h: Math.round(s.oldest * 100) / 100, slot_hours: Math.round(s.slotH * 10) / 10, e19_digest: a.digest }; }),
    note: 'Requests, nodes and hours of work are assumptions. No real request, customer, machine or facility is counted.',
  };
}
