// Three minds: where cells may sit, whom they may reach, and how each differs from the first.
export const W = 1.6;
export const PYRAMID = 0, STELLATE = 1, BASKET = 2, FAN = 3;
export const SPREAD = [0.62, 0.15, 0.13, 0.42];   // reach of a full-grown crown, by kind
const TAU = Math.PI * 2, UP = -Math.PI / 2;

// ---- the octopus: a small centre and eight arms that curl away from it ----
export const HUB = { x: 0.79, y: 0.485, r: 0.115 };
const LIMB = [
  [0.69, 0.43, 0.58, 0.34, 0.47, 0.25, 0.35, 0.24, 0.23, 0.30, 0.11, 0.24, 0.10, 0.11, 0.21, 0.08, 0.24, 0.16],
  [0.755, 0.375, 0.70, 0.25, 0.75, 0.13, 0.88, 0.08, 0.98, 0.15, 0.94, 0.24, 0.87, 0.20],
  [0.87, 0.41, 0.97, 0.32, 1.09, 0.34, 1.19, 0.26, 1.18, 0.14, 1.28, 0.06, 1.41, 0.10, 1.42, 0.22, 1.33, 0.22],
  [0.905, 0.485, 1.04, 0.50, 1.16, 0.56, 1.29, 0.52, 1.41, 0.58, 1.53, 0.53, 1.52, 0.41, 1.43, 0.42],
  [0.87, 0.565, 0.96, 0.68, 1.08, 0.70, 1.15, 0.81, 1.27, 0.90, 1.42, 0.87, 1.44, 0.75, 1.34, 0.74],
  [0.79, 0.60, 0.77, 0.72, 0.65, 0.80, 0.66, 0.92, 0.79, 0.95, 0.86, 0.87, 0.79, 0.83],
  [0.71, 0.575, 0.61, 0.65, 0.49, 0.65, 0.39, 0.74, 0.40, 0.87, 0.28, 0.94, 0.18, 0.86, 0.24, 0.78],
  [0.675, 0.505, 0.55, 0.50, 0.43, 0.45, 0.30, 0.47, 0.21, 0.58, 0.10, 0.62, 0.06, 0.51, 0.13, 0.45],
];
const ARMS = LIMB.map((c) => {
  const m = c.length / 2 - 1, at = (q, a) => c[Math.max(0, Math.min(m, q)) * 2 + a], raw = [];
  for (let q = 0; q < m; q++) for (let k = 0; k < 40; k++) {
    const t = k / 40, z = (a) => { const [p0, p1, p2, p3] = [at(q - 1, a), at(q, a), at(q + 1, a), at(q + 2, a)]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
    raw.push([z(0), z(1)]);
  }
  raw.push([at(m, 0), at(m, 1)]);
  const run = [0]; for (let q = 1; q < raw.length; q++) run.push(run[q - 1] + Math.hypot(raw[q][0] - raw[q - 1][0], raw[q][1] - raw[q - 1][1]));
  const p = [];
  for (let q = 0, r = 0; q <= 90; q++) { const d = run.at(-1) * q / 90; while (r < raw.length - 2 && run[r + 1] < d) r++; const f = (d - run[r]) / (run[r + 1] - run[r]), [x, y] = raw[r], [u, v] = raw[r + 1]; p.push([x + (u - x) * f, y + (v - y) * f, Math.atan2(v - y, u - x)]); }
  return p;
});
const alongArm = (k, f) => { const p = ARMS[k], u = Math.min(0.9999, Math.max(0, f)) * (p.length - 1), q = u | 0, r = u - q; return [p[q][0] + (p[q + 1][0] - p[q][0]) * r, p[q][1] + (p[q + 1][1] - p[q][1]) * r, p[q][2]]; };
const armWide = (f) => 0.046 * (1 - 0.72 * f);
function armAt(r, x, y) { let b = 0, bd = 9; for (let q = 0; q < 91; q++) { const p = ARMS[r - 1][q], d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = q; } } return b / 90; }

// ---- the songbird: seven round nuclei, each a syllable ----
export const NUCLEI = [[0.20, 0.60, 0.115], [0.415, 0.30, 0.098], [0.60, 0.665, 0.112], [0.80, 0.29, 0.105], [1.005, 0.69, 0.108], [1.19, 0.315, 0.1], [1.405, 0.60, 0.115]];

const inside = (x, y) => x > 0.015 && x < W - 0.015 && y > 0.015 && y < 0.985;
const disc = (rng, x, y, r) => { const a = rng.next() * TAU, d = Math.sqrt(rng.next()) * r; return [x + Math.cos(a) * d, y + Math.sin(a) * d]; };

const near = (d, lam) => Math.exp(-d / lam);

// spot: a random place in a region. tie: how readily a cell of region a reaches one of region b at distance d. lean: which way a crown points.
export const WORLD = {
  home: {
    regions: 1, zones: 1, region: () => 0,
    spot: (rng) => [0.015 + rng.next() * (W - 0.03), 0.015 + rng.next() * 0.97],
    mix: [0.6, 0.8, 0.96], tie: (a, b, d, lam) => near(d, lam),
    upright: true,
    lean: (x, y) => UP + 0.16 * Math.sin(x * 2.3 + 0.6) + 0.1 * Math.cos(y * 3.1),
    lamp: [0.17, 0.84], pendulum: [1.42, 0.2],
    great: [[0.16, 0.80, FAN, 0.40], [0.47, 0.93, PYRAMID, 0.60], [0.73, 0.80, PYRAMID, 0.46], [0.90, 0.94, FAN, 0.27],
      [0.90, 0.50, PYRAMID, 0.34], [0.06, 0.40, PYRAMID, 0.30], [0.42, 0.24, BASKET, 0.12], [0.76, 0.27, FAN, 0.20], [0.22, 0.30, STELLATE, 0.12]],
    P: {},
  },
  // each arm tires, sleeps and dreams by itself; only the centre touches them all
  octopus: {
    regions: 9, zones: 9, region: (i) => (i < 214 ? 0 : 1 + (i - 214) % 8),
    spot(rng, r) {
      if (!r) return disc(rng, HUB.x, HUB.y, HUB.r);
      for (;;) { const f = 1 - Math.sqrt(1 - rng.next() * 0.998), [x, y, a] = alongArm(r - 1, f), d = (rng.next() - 0.5) * 2 * armWide(f), u = x - Math.sin(a) * d, v = y + Math.cos(a) * d; if (inside(u, v)) return [u, v]; }
    },
    mix: [0.5, 0.78, 0.96], tie: (a, b, d, lam) => (a === b ? near(d, lam) : a && b ? 0 : near(d, lam)),
    lean(x, y, r, z) { return r ? alongArm(r - 1, armAt(r, x, y))[2] + (z - 0.5) * 1.1 : Math.atan2(y - HUB.y, x - HUB.x); },
    // what it feels comes in along one arm, and sometimes leaves by another
    tour(rng) {
      const a = rng.int(8), b = (a + 1 + rng.int(7)) % 8, from = rng.range(0.35, 0.9), to = rng.chance(0.5) ? 0.02 : from - 0.33, p = [];
      for (let q = 0; q < 6; q++) p.push(...alongArm(a, from + (Math.max(0.02, to) - from) * q / 5).slice(0, 2));
      if (to < 0.03 && from < 0.6) for (let q = 0; q < 4; q++) p.push(...alongArm(b, 0.04 + q * 0.07).slice(0, 2));
      return p;
    },
    lamp: [0.79, 0.485], pendulum: [0.1, 0.9], mids: 0.2, short: 0.62,
    great: [], P: { hom: 0.09, bind: 0.06 },
  },
  // a syllable is one nucleus firing as a whole; which comes next is what it learns
  bird: {
    regions: 7, zones: 1, region: (i) => i % 7,
    spot: (rng, r) => { const [x, y, d] = NUCLEI[r]; return disc(rng, x, y, d); },
    mix: [0.34, 0.8, 0.95], cross: 0.12, tie(a, b, d, lam) { return a === b ? near(d, lam * 2) : d < 0.62 ? this.cross : 0; },
    lean: (x, y, r) => Math.atan2(y - NUCLEI[r][1], x - NUCLEI[r][0]),
    // what it hears is another bird
    tour(rng) {
      const o = [rng.int(7)], n = 3 + rng.int(3);
      for (let q = 0; q < 40 && o.length < n; q++) { const r = rng.int(7), [x, y] = NUCLEI[o.at(-1)]; if (!o.includes(r) && Math.hypot(NUCLEI[r][0] - x, NUCLEI[r][1] - y) < 0.62) o.push(r); }
      return o.flatMap((r) => NUCLEI[r].slice(0, 2));
    },
    lamp: [0.8, 0.5], pendulum: [0.08, 0.14], mids: 0.26, short: 0.7,
    great: [], P: { k0: 28, u: 0.5, tr: 60, we: 0.35, r0: 0.012, gi: 1, breath: 0.3, heed: 500, wean: 0.08, fill: 30, room: 10, clasp: 0.85, pass: 0.2, tp: 12, tm: 10, tire: 0.2, adDec: 0.985 },
  },
};
