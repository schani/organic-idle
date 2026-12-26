// Weather and what grows outside. Each patch fills with nectar and pollen while it flowers; what goes unvisited sets less seed.
import { FLORA, F } from './flora.js';
import { DT, YEAR, clamp } from './state.js';

export const FILL = 24; // nectar standing in a full patch
const GUM = 20;

export const newPatch = (sp, x, d, size, grown, h, sown = 0) => ({ sp, x, d, size, grown, s: 0, p: 0, v: 0, seen: 0, open: 0, frost: 0, sown, h });

export function makeCountry({ s, land, rng, say, bees, rich, sprayed }) {
  const rnd = rng.next, { patch } = bees;
  function sky() {
    const p = (s.t / YEAR) % 1, dt = 4 * DT;
    s.sun = (s.sun + dt / 300) % 1;
    const goal = land.air(p) + s.warmYear - 3.5 * (s.cloud - 0.4) - (s.snap > 0 ? 16 : 0);
    if (s.snap > 0) s.snap -= dt;
    s.air += (goal - s.air) * 0.02 * dt + 0.22 * Math.sqrt(dt) * rng.gauss();
    s.cloud = clamp(s.cloud + (land.cloud(p) - s.cloud) * 0.012 * dt + 0.045 * Math.sqrt(dt) * rng.gauss(), 0, 1);
    const wet = s.cloud > 0.72 ? (s.cloud - 0.72) * 3.4 : 0;
    s.rain += (wet - s.rain) * 0.12 * dt;
    for (const o of s.patches) {
      const f = FLORA[o.sp], w = o.sp === F.honeydew ? (s.aphids ? 1 : 0) : 1;
      const len = f.to - f.from, u = (p + (p < f.to - 1 ? 1 : 0) - f.from - s.late) / len;
      const open = w && u > 0 && u < 1 && o.grown >= 1 ? Math.min(1, 5 * u, 5 * (1 - u)) * (1 - o.frost) : 0;
      if (open > 0.05 && o.open <= 0.05 && !s.flags['b' + o.sp]) { s.flags['b' + o.sp] = 1; say('bloom', { sp: o.sp, x: o.x }); }
      o.open = open;
      if (o.field && open > 0.5 && o.field === 1 && rnd() < 0.002 * dt) { o.field = 2; if (rnd() < 0.3) sprayed(o); }
      if (o.field && !open && o.seen > 0.5) o.size = 0.1;
      const warm = clamp((s.air - 7) / 12, 0, 1.15) * (1 - 0.6 * Math.min(1, s.rain)) * s.luck[o.sp];
      const nr = (o.sp === F.honeydew ? 1.5 : f.nectar) * rich.nectar * o.size * open * warm, pr = f.pollen * rich.pollen * o.size * open * warm;
      const full = 1 / (FILL * o.size); // a flower that is full stops giving
      o.s = Math.max(0, o.s + dt * (nr * (1 - o.s * full) - o.s * (open ? 0.004 : 0.06)));
      o.p = Math.max(0, o.p + dt * (pr * (1 - o.p * full) - o.p * (open ? 0.004 : 0.06)));
      if (f.resin) o.g = Math.min(GUM * o.size, (o.g ?? 0) + dt * f.resin * o.size * (o.grown >= 1 ? 1 : 0) * clamp((s.air - 14) / 12, 0.1, 1.2)); // it runs in the heat
      o.seen += Math.min(nr + (f.resin ?? 0), 0.6) * dt;
    }
    if (rnd() < 0.0008 * dt) seedWind();
  }
  const missing = () => land.flora.filter((sp) => !s.patches.some((o) => o.sp === sp));
  function seedWind() { // birds and wind bring back first of all what the valley has lost
    const lost = missing(); if (s.patches.length >= (lost.length ? 18 : 14)) return;
    const sp = rng.pick(lost.length && rnd() < 0.6 ? lost : land.flora), x = rng.range(0.06, 0.94), d = rng.range(0.15, 1);
    s.patches.push(newPatch(sp, x, d, 0.35, FLORA[sp].tree ? 0.5 : 1, rng.int(1e6))); say('seedling', { sp, x });
  }

  function newYear() {
    s.warmYear = 0.35 * s.warmYear + 1.15 * rng.gauss();
    s.late = 0.012 * rng.gauss();
    s.aphids = rnd() < 0.4 ? 1 : 0;
    s.luck = FLORA.map(() => clamp(1 + 0.35 * rng.gauss(), 0.25, 1.9));
    let area = 0; for (const o of s.patches) area += o.size;
    const keep = [];
    s.patches.forEach((o) => {
      const f = FLORA[o.sp], set = Math.min(1, o.v / (0.35 * o.seen + 0.5));
      o.grown = Math.min(1, o.grown + 0.34);
      if (o.grown >= 1 && !o.field) o.size *= f.tree ? (0.93 + 0.13 * set) * clamp(1.9 - area / 7.5, 0.95, 1.06) : (0.72 + 0.62 * set) * clamp(1.9 - area / 7.5, 0.6, 1.35);
      o.size = Math.min(2.2, o.size); o.v = o.seen = 0; o.frost = 0; keep.push(o);
    });
    // indices are what bees remember, so gaps are kept until every memory of them is gone
    for (let k = keep.length - 1; k >= 0; k--) if (keep[k].size < 0.14) {
      say('faded', { sp: keep[k].sp, x: keep[k].x });
      keep.splice(k, 1);
      for (let i = 0; i < s.hi; i++) if (patch[i] === k) patch[i] = -1; else if (patch[i] > k) patch[i]--;
    }
    s.patches = keep;
    const herbs = keep.filter((o) => !FLORA[o.sp].tree).length;
    if (keep.length < 7 || herbs < 3 || missing().length > 3) seedWind();
    for (const k of Object.keys(s.flags)) if (k[0] === 'b' || k[0] === 'y') delete s.flags[k];
    say('year', { year: Math.floor(s.t / YEAR) });
  }
  return { sky, newYear };
}

/** nectar standing in the flowers, and what they would hold if nobody came */
export function meadow(s) { let nectar = 0, brim = 0; for (const o of s.patches) { nectar += o.s; if (o.open > 0.05) brim += FILL * o.size; } return { nectar, brim }; }
export const fullness = (almanac) => 100 * Math.min(1, almanac.mean('nectar') / Math.max(1, almanac.mean('brim')));

/** each number averaged over the last twelve months, or as many as there have been */
export function makeAlmanac(s, keys) {
  const a = s.almanac ??= { m: -1, n: 0, sum: {}, by: {} }, LEN = YEAR / 12 / 8;
  return {
    note(now) {
      const m = Math.floor(s.t / YEAR * 12) % 12;
      if (m !== a.m) { for (const k of keys) { a.by[k] ??= Array(12).fill(null); if (a.n) a.by[k][a.m] = a.sum[k] / a.n; a.sum[k] = 0; } a.m = m; a.n = 0; }
      a.n++; for (const k of keys) a.sum[k] = (a.sum[k] ?? 0) + now[k];
    },
    mean(k) {
      if (!a.by[k]) return 0; const f = Math.min(1, a.n / LEN), old = a.by[k][a.m]; let sum = a.sum[k] / LEN + (old === null ? 0 : old * (1 - f)), n = old === null ? f : 1;
      a.by[k].forEach((v, j) => { if (j !== a.m && v !== null) { sum += v; n++; } }); return sum / n;
    },
  };
}
