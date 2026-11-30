// Same requests, one node and several nodes: a queue comparison on top of the E19 kernel.
// Carried over from the handoff prototype (prototype/model.js) with the same numbers.
//
// Every number here is an assumption or a simulation:
//  - 6 requests an hour for each activated city. Invented. No city sends these requests.
//  - Three service classes with service hours 0.5, 1.5 and 0.75, shares 40, 30 and 30 percent,
//    and memory 8, 32 and 16 GB. Invented.
//  - One node has 4 slots and 128 GB. It is an assumed size. It describes no laptop and no one's computer.
//  - The wider arm has `nodes` of the same assumed node. It describes no one's data center.
//  - One 24-hour window, first in first out, the same seed and the same arrivals in both arms.
//    Only the capacity differs between the arms.
//  - Completed counts are counts of simulated requests. They are not income and not demand.
// The result carries the kernel's money fields because the handoff's `compare` returns them.
// `publicArm` leaves them out; the pages show only what it returns.
import { simulate, timeSeries, byType } from './e19.js';

export const cities = ['Phnom Penh', 'Siem Reap', 'Battambang', 'Chiang Mai', 'Vientiane', 'Pakse'];
export const serviceNames = ['Forecast ensembles', 'Environmental analysis', 'Geospatial processing'];

export const ASSUMED = Object.freeze({
  requests_per_city_per_h: 6,
  window_h: 24,
  slots_per_node: 4,
  service_h: Object.freeze([0.5, 1.5, 0.75]),
  mix: Object.freeze([0.4, 0.3, 0.3]),
  seed: 271828,
});

export function compare(cityCount = 1, nodes = 8) {
  if (!Number.isInteger(cityCount) || cityCount < 1 || cityCount > cities.length) throw Error('cityCount');
  if (!Number.isInteger(nodes) || nodes < 1 || nodes > 32) throw Error('nodes');
  const config = { horizon_h: 24, arrivals_per_h: 6 * cityCount, slotsPerNode: 4, gpuNodes: 0, policy: 'fifo', service_h: [0.5, 1.5, 0.75], mix: [0.4, 0.3, 0.3], memory_gb: [8, 32, 16], nodeMemory_gb: 128, drain: false };
  // Identical workload seed and configuration apart from capacity.
  const results = [1, nodes].map((cpuNodes) => simulate({ ...config, cpuNodes }, 271828));
  return { cityCount, nodes, assumptions: config, seed: 271828, arms: results.map((r) => ({ digest: r.digest, metrics: r.metrics, series: timeSeries(r, 48), types: byType(r) })) };
}

// The part of one arm the pages show: counts, waits, occupied slot-hours and the queue line.
export function publicArm(arm) {
  const m = arm.metrics;
  return {
    arrived: m.arrivals,
    completed: m.completed,
    running: m.running,
    waiting: m.queued,
    wait_p95_h: m.wait_p95_h,
    max_queue: m.max_queue,
    occupied_slot_h: m.allocated_slot_h,
    queue: arm.series.map((s) => ({ t: s.t, queued: s.queued })),
  };
}
