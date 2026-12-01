// Horizon: how many ways to act are still open at a given moment, and how many would be open with an earlier warning.
// A made-up fixture, not a forecast and not advice: one fictional civilian service operator, a set of possible
// disruptions drawn from a seeded generator, and a few actions that each take time to finish.
// The same disruptions are used for both decision times, so the difference between them is the warning alone.
// Ported from the handoff of 1 Dec 2026 (prototype/horizon.mjs); test/kernels/horizon.test.mjs holds that file as the
// reference and checks this one against it value for value.
//
// What the fixture leaves out, and the page says so: the quality of the information is the same at both times, each
// action is judged by itself, one action is chosen (no combinations), and nothing here was measured.

export const VERSION = 'horizon-fixture-0.1.0';
export const SEED = 173, COUNT = 240, SPAN = 36;      // hours shown; every disruption falls between hour 12 and hour 36

// duration in hours, cost and loss avoided in made-up units, service gain in service-unit-hours
export const ACTIONS = Object.freeze([
  { id: 'buffer', duration: 5, cost: 1200, lossAvoid: 9500, serviceGain: 70 },
  { id: 'supplier', duration: 9, cost: 1800, lossAvoid: 15000, serviceGain: 110 },
  { id: 'backup', duration: 3, cost: 900, lossAvoid: 6000, serviceGain: 45 },
  { id: 'maintenance', duration: 14, cost: 2800, lossAvoid: 23000, serviceGain: 170 },
  { id: 'staff', duration: 7, cost: 1300, lossAvoid: 10500, serviceGain: 75 },
].map(Object.freeze));

export function scenarioSet(seed = SEED, n = COUNT) {
  if (!Number.isInteger(seed) || !Number.isInteger(n) || n < 1 || n > 100000) throw Error('invalid seed/count');
  let x = seed >>> 0;
  const rand = () => { x = (Math.imul(1664525, x) + 1013904223) >>> 0; return x / 4294967296; };
  return Array.from({ length: n }, (_, i) => ({ id: i, disruptionHour: 12 + 24 * rand(), severity: 0.5 + rand(), setupFactor: 0.8 + 0.4 * rand() }));
}

// the last hour an action can start and still be finished when this disruption arrives
export const deadline = (action, s) => s.disruptionHour - action.duration * s.setupFactor;

export function evaluate(action, scenarios, start) {
  if (!Number.isFinite(start) || start < 0 || !scenarios.length) throw Error('invalid time or empty scenarios');
  let complete = 0, avoided = 0, service = 0;
  for (const s of scenarios) {
    if (start + action.duration * s.setupFactor <= s.disruptionHour) { complete++; avoided += action.lossAvoid * s.severity; service += action.serviceGain * s.severity; }
  }
  const n = scenarios.length;
  // an action started too late still costs what it costs
  return { id: action.id, success: complete / n, expectedAvoided: avoided / n, net: avoided / n - action.cost, serviceHours: service / n, attemptCost: action.cost };
}

// the latest start that still finishes in time in at least `threshold` of the disruptions: the exact boundary, not interpolated
export function latestStart(action, scenarios, threshold) {
  if (!scenarios.length || !(threshold > 0 && threshold <= 1)) throw Error('invalid scenarios/threshold');
  const d = scenarios.map(s => deadline(action, s)).sort((a, b) => b - a);
  return d[Math.ceil(threshold * d.length) - 1];
}

export function snapshot({ actions = ACTIONS, scenarios = scenarioSet(), start = 0, threshold = 0.8, budget = 3000 } = {}) {
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1 || !Number.isFinite(budget) || budget < 0) throw Error('invalid threshold/budget');
  const rows = actions.map(a => { const e = evaluate(a, scenarios, start); return { ...a, ...e, latestStart: latestStart(a, scenarios, threshold), feasible: a.cost <= budget && e.success >= threshold }; });
  return { start, threshold, budget, rows, available: rows.filter(r => r.feasible).length };
}

// two decision times on the same disruptions: `late`, and `lead` hours before it (never before hour 0)
export function compare({ actions = ACTIONS, scenarios = scenarioSet(), late = 12, lead = 6, threshold = 0.8, budget = 3000 } = {}) {
  if (!Number.isFinite(lead) || lead < 0 || !Number.isFinite(late) || late < 0) throw Error('invalid lead/late');
  const early = Math.max(0, late - lead);
  const base = snapshot({ actions, scenarios, start: late, threshold, budget }), alt = snapshot({ actions, scenarios, start: early, threshold, budget });
  // one action is chosen at each time, so overlapping benefits are not added together
  const choose = s => s.rows.filter(r => r.feasible && r.net > 0).sort((a, b) => b.net - a.net || a.id.localeCompare(b.id))[0] || null;
  const b = choose(base), a = choose(alt);
  return { early, late, actualLead: late - early, base, alt, baseChoice: b, altChoice: a, incrementalNet: (a?.net ?? 0) - (b?.net ?? 0), additionalOptions: alt.available - base.available, serviceChange: (a?.serviceHours ?? 0) - (b?.serviceHours ?? 0) };
}

// for the loom: the disruptions in the order they arrive, each with how many of the given actions could still be
// finished before it from each of the two starts
export function threads({ actions = ACTIONS, scenarios = scenarioSet(), late = 12, lead = 6, budget = 3000 } = {}) {
  const early = Math.max(0, late - lead), can = actions.filter(a => a.cost <= budget);
  return scenarios.map(s => ({ id: s.id, hour: s.disruptionHour, late: can.filter(a => late <= deadline(a, s)).length, early: can.filter(a => early <= deadline(a, s)).length }))
    .sort((p, q) => p.hour - q.hour || p.id - q.id);
}

// what a run was made from, in a fixed shape, for its record and its hash (src/kernels/temporal.js)
export const inputs = ({ late = 12, lead = 6, threshold = 0.8, budget = 3000, seed = SEED, count = COUNT } = {}) =>
  ({ model: VERSION, seed, count, late, lead, threshold, budget, actions: ACTIONS.map(a => ({ ...a })) });
