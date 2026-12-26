// The definition of "long-term stable". Games declare bands; they cannot change these thresholds.
export const LIMITS = {
  outFrac: 0,          // share of samples allowed outside a declared band
  bandUse: 0.1,        // p1..p99 must span at least this share of the band (no absurdly wide bands)
  flatCv: 0.01,        // a window whose CV is below this is flat
  liveVitals: 0.5,     // share of vitals that must be non-flat in every window
  regimes: 12,         // distinct joint vital states visited in the last half
  loop: 0.85,          // autocorrelation of a repeating loop
  drift: 2,            // |mean(Q4) - mean(Q3)| in SDs, single run; a day is short enough to catch slow wandering
  soakDrift: 1.25,     // same over two weeks, where wandering averages out
  sharedDrift: 1,      // same, signed and averaged over n runs, times √n: a steady trend moves every run the same way
  policyDrift: 0.75,   // same, for one way of playing
  creep: 0.05,         // share of its band a vital may climb or sink over two weeks, in every seed alike
  eventTypes: 4,       // distinct event types in the last quarter
  slowdown: 1.6,       // late / early tick cost
  growth: 1.5,         // save size late / early: a world may fill up in its first day
  soakGrowth: 1.25,    // but not keep swelling
  recovery: 7200,      // sim seconds to recover from a shock
  shift: 1,            // ablation counts as mattering when a vital moves this many SDs
  breaks: 3,           // forces whose removal must break the system
  agency: 1.3,         // greedy score / afk score
  unlocks: 8,
};

export const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
export const sd = (a, m = mean(a)) => Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
/** rise of the straight line through a, from end to end */
export function climb(a) {
  const n = a.length, m = mean(a);
  let up = 0, all = 0;
  for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5; up += t * (a[i] - m); all += t * t; }
  return up / all;
}
export const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];
export function thin(a, n) {
  if (a.length <= n) return a.slice();
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = Math.floor((i * a.length) / n), e = Math.max(s + 1, Math.floor(((i + 1) * a.length) / n));
    let sum = 0;
    for (let j = s; j < e; j++) sum += a[j];
    out.push(sum / (e - s));
  }
  return out;
}

function loopiness(series) {
  const a = thin(series, 2000), n = a.length, m = mean(a);
  const c = a.map((x) => x - m);
  const v = mean(c.map((x) => x * x));
  if (!(v > 0)) return 1;
  let crossed = false, best = 0;
  for (let lag = 1; lag < n / 3; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += c[i] * c[i + lag];
    const r = s / (n - lag) / v;
    if (r < 0) crossed = true;
    if (crossed && r > best) best = r;
  }
  return best;
}

export function analyse({ meta, series, events, every, warm, ticks, shockAt }) {
  const names = Object.keys(meta.vitals);
  const n = series[names[0]].length;
  const vitals = {};
  let finite = true, outAny = 0;
  const bad = new Uint8Array(n);
  for (const v of names) {
    const { lo, hi } = meta.vitals[v];
    const a = series[v];
    let out = 0;
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(a[i])) finite = false;
      if (!(a[i] >= lo && a[i] <= hi)) { out++; bad[i] = 1; }
    }
    const s = a.slice().sort((x, y) => x - y);
    vitals[v] = { mean: mean(a), sd: sd(a), min: s[0], max: s[n - 1], p1: quantile(s, 0.01), p99: quantile(s, 0.99), out: out / n, use: (quantile(s, 0.99) - quantile(s, 0.01)) / (hi - lo) };
  }
  for (let i = 0; i < n; i++) outAny += bad[i];

  // Forced cycles (day, season) are averaged out before looking for loops, regimes and drift.
  const per = meta.cycle ? Math.max(1, Math.round((meta.cycle * meta.ticksPerSecond) / every)) : 1;
  const slow = {};
  for (const v of names) slow[v] = per > 1 ? thin(series[v], Math.floor(n / per) || 1) : series[v];
  const ns = slow[names[0]].length;

  const W = 20;
  let liveMin = 1, quietest = Infinity;
  for (let w = 0; w < W; w++) {
    const s = Math.floor((w * n) / W), e = Math.floor(((w + 1) * n) / W);
    const live = names.filter((v) => { const a = series[v].slice(s, e), m = mean(a); return sd(a, m) > LIMITS.flatCv * Math.max(1e-9, Math.abs(m)); }).length;
    liveMin = Math.min(liveMin, live / names.length);
  }
  const span = (ticks - warm) / W;
  const perWin = new Array(W).fill(0);
  const kinds = {}, lateKinds = new Set();
  for (const [t, type] of events) {
    perWin[Math.min(W - 1, Math.floor((t - warm) / span))]++;
    kinds[type] = (kinds[type] ?? 0) + 1;
    if (t > ticks * 0.75) lateKinds.add(type);
  }
  quietest = Math.min(...perWin);

  const key = [];
  const ranked = names.slice().sort((a, b) => vitals[b].use - vitals[a].use).slice(0, 5);
  const cuts = Object.fromEntries(ranked.map((v) => { const s = slow[v].slice().sort((a, b) => a - b); return [v, [quantile(s, 1 / 3), quantile(s, 2 / 3)]]; }));
  for (let i = 0; i < ns; i++) key.push(ranked.map((v) => (slow[v][i] > cuts[v][0]) + (slow[v][i] > cuts[v][1])).join(''));
  const regimes = new Set(key.slice(ns >> 1)).size;

  const loops = names.map((v) => loopiness(slow[v]));
  const drift = {}, creep = {};
  for (const v of names) {
    const a = slow[v], q = ns >> 2;
    drift[v] = (mean(a.slice(3 * q)) - mean(a.slice(2 * q, 3 * q))) / (sd(a) || 1);
    creep[v] = climb(a.slice(q)) / (meta.vitals[v].hi - meta.vitals[v].lo);
  }

  let recovery = null;
  if (shockAt >= 0) {
    // Recovered once every vital is back inside its band, and near its pre-shock range, for 5 samples in a row.
    const at = Math.max(0, Math.floor((shockAt - warm) / every));
    const ok = (i) => names.every((v) => {
      const pre = series[v].slice(0, at), m = mean(pre), s = sd(pre, m), x = series[v][i], { lo, hi } = meta.vitals[v];
      return x >= lo && x <= hi && Math.abs(x - m) <= 3.5 * s + 1e-9;
    });
    let hit = false, run = 0;
    recovery = Infinity;
    for (let i = at; i < n; i++) {
      if (ok(i)) { if (++run === 5) { recovery = ((i - 4 - at) * every) / meta.ticksPerSecond; break; } }
      else { run = 0; hit = true; }
    }
    return { finite, vitals, out: outAny / n, recovery, felt: hit };
  }
  return { finite, vitals, out: outAny / n, liveMin, quietest, kinds, lateKinds: [...lateKinds], regimes, loop: Math.min(...loops), loops: Object.fromEntries(names.map((v, i) => [v, loops[i]])), drift, creep };
}
