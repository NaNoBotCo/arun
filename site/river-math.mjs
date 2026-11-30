// The arithmetic behind the river forecasting toy on the Observatory. Pure functions over a calendar of days:
// D[i] = { v: reading or null, f: [DHRW forecast for i+1, i+2, i+3] or nulls }.
// The two plain forecasts follow src/kernels/river.js on the city branch line for line (window of 3 readings,
// a reading counts if it is under 5 days old, results to the centimetre); tools/site.mjs fails the build if the
// scores computed here differ from that kernel's. This file is also inlined into the page, so it has no imports.
export function riverMath(D) {
  const has = (i) => i >= 0 && i < D.length && D[i].v !== null && D[i].v !== undefined;
  const r2 = (x) => Math.round(x * 100) / 100;
  // straight line through the last three readings up to and including day i; null when there are not two
  function slope(i) {
    const past = [];
    for (let j = 0; j <= i; j++) if (has(j)) past.push(j);
    const w = past.slice(-3).filter((j) => i - j < 5);
    if (w.length < 2) return null;
    const mx = w.reduce((a, j) => a + (j - i), 0) / w.length, my = w.reduce((a, j) => a + D[j].v, 0) / w.length;
    let sxy = 0, sxx = 0;
    for (const j of w) { sxy += (j - i - mx) * (D[j].v - my); sxx += (j - i - mx) ** 2; }
    return sxx > 0 ? sxy / sxx : null;
  }
  // the three methods' values for day i + lead, issued on day i (a day with a reading)
  function forecasts(i, lead) {
    const s = slope(i), f = D[i].f ? D[i].f[lead - 1] : null;
    return { official: f === undefined ? null : f, persistence: D[i].v, trend: s === null ? null : r2(D[i].v + s * lead) };
  }
  // mean absolute miss by lead over every forecast all three methods made and whose day has a reading
  function scores() {
    const L = [1, 2, 3].map((lead) => ({ lead, n: 0, official: 0, trend: 0, persistence: 0 }));
    for (let i = 0; i < D.length; i++) {
      if (!has(i)) continue;
      for (const row of L) {
        const k = i + row.lead;
        if (!has(k)) continue;
        const f = forecasts(i, row.lead);
        if (f.official === null || f.trend === null) continue;
        row.n++;
        for (const m of ['official', 'trend', 'persistence']) row[m] += Math.abs(f[m] - D[k].v);
      }
    }
    return L.map((r) => ({ lead: r.lead, n: r.n, official_cm: r.n ? r.official / r.n * 100 : null, trend_cm: r.n ? r.trend / r.n * 100 : null, persistence_cm: r.n ? r.persistence / r.n * 100 : null }));
  }
  // days a person can be asked to forecast from: a reading that day, readings on the next three, all three
  // methods able to answer
  function playable() {
    const out = [];
    for (let i = 3; i < D.length - 3; i++) {
      if (![0, 1, 2, 3].every((k) => has(i + k))) continue;
      if ([1, 2, 3].every((l) => { const f = forecasts(i, l); return f.official !== null && f.trend !== null; })) out.push(i);
    }
    return out;
  }
  // a person's guess for day i + 3 becomes a straight line from day i; its mean miss over the three days, in cm,
  // beside the other three methods'
  function judge(i, guess3) {
    const miss = { you: 0, official: 0, trend: 0, persistence: 0 };
    for (let l = 1; l <= 3; l++) {
      const obs = D[i + l].v, f = forecasts(i, l), you = D[i].v + (guess3 - D[i].v) * l / 3;
      miss.you += Math.abs(you - obs); miss.official += Math.abs(f.official - obs); miss.trend += Math.abs(f.trend - obs); miss.persistence += Math.abs(f.persistence - obs);
    }
    for (const k of Object.keys(miss)) miss[k] = miss[k] / 3 * 100;
    return miss;
  }
  return { has, slope, forecasts, scores, playable, judge };
}
