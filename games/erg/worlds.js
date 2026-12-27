// The four deserts: how the wind blows, how much sand there is, where the rock and the water lie.
import { makeRng } from '../../shared/rng.js';
import { N, M } from './sand.js';
import { G, K } from './land.js';

export const WORLDS = {
  home: {
    title: 'The Sand Sea', custom: 'hedge',
    desc: 'More sand than ground. For a lifetime or two one wind heaps it in long waves, then two winds comb it, then three pile it into stars.',
    winds: ['steady', 'double', 'triple'], era: [200, 80], turn: 0.0012, gale: [0.0028, 0.5], lines: 16,
    sand: { lift: 0.15 }, mean: 1.05, piles: null, rock: [2.1, 0.9, 0.25], outcrops: [6, 3.5, 8, 2.5, 6], water: [0.4, 5.8, 1.1], lakes: 0, brine: 4.6, leaf: 1.3, crew: 3.3, // how much sand a town digs whatever its size: more where dunes walk through
  },
  reg: {
    title: 'The Black Plain', custom: 'flit',
    desc: 'Hard ground, little sand and one wind. Every dune is a crescent on the march, and every town has met them before.',
    winds: ['steady'], era: [120, 200], turn: 0.0015, gale: [0.006, 1.2], lines: 22,
    sand: { lift: 0.05 }, mean: 0.34, piles: [7, 14], rock: [1.5, 0.7, 0.3], outcrops: [15, 3, 6.5, 3, 7], water: [0.35, 7, 1], lakes: 0, brine: 4.6, leaf: 1, crew: 2.8,
  },
  seif: {
    title: 'The Swords', custom: 'measure',
    desc: 'Two winds take turns, and draw the sand out into blades a day’s march long. Towns and roads live in the lanes between.',
    winds: ['double'], era: [150, 200], turn: 0.0022, gale: [0.0028, 0.4], lines: 16,
    sand: { lift: 0.14 }, mean: 0.92, piles: null, rock: [1.6, 0.6, 0.2], outcrops: [5, 3, 7, 3, 8], water: [0.4, 6.5, 1], lakes: 0, brine: 4.6, leaf: 0.8, crew: 2,
  },
  stars: {
    title: 'The Star Basin', custom: 'night',
    desc: 'Three winds meet and none of them wins. The sand stands up in mountains that hardly move. It is the lakes that come and go, and the towns follow the shore.',
    winds: ['triple'], era: [150, 200], turn: 0.0012, gale: [0.0028, 0.3], lines: 14,
    sand: { lift: 0.3, keen: 3 }, mean: 0.95, piles: [18, 26], rock: [1.4, 0.6, 0.2], outcrops: [4, 3, 6, 3, 6], water: [0.5, 7, 0.95], lakes: 7, brine: 3.8, tide: 0.75, salt: 1.8, leaf: 10, crew: 2.6, // wells deeper than the brine turn salt; the lakes rise and fall by the tide; watered ground salts up; `leaf` is the usual cover, percent, that herds are used to
  },
};

export const CUSTOMS = {
  hedge: { name: 'Hedge-keeping', note: 'Towns plant tamarisk to windward by themselves.', how: 'to plant to windward' },
  flit: { name: 'Moving house', note: 'A town the sand has reached packs up and rebuilds upwind, under the same name.', how: 'to pack a town and carry it' },
  measure: { name: 'The water clock', note: 'Each family draws by the measure. Wells hold out, and towns stay smaller.', how: 'to share a well by the clock' },
  night: { name: 'Star roads', note: 'Caravans walk by night. They are quicker, and storms do not lose them.', how: 'to travel by the stars' },
};

export function noise(rng, k, out, amp) {
  const g = Float32Array.from({ length: k * k }, rng.next);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x / N) * k, Y = (y / N) * k, a = X | 0, b = Y | 0; let u = X - a, v = Y - b; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const c = (a + 1) % k, d = (b + 1) % k;
    out[y * N + x] += amp * ((g[b * k + a] * (1 - u) + g[b * k + c] * u) * (1 - v) + (g[d * k + a] * (1 - u) + g[d * k + c] * u) * v);
  }
}

// Rock, resting water and the first lie of the sand. The same seed always gives the same ground, so saves leave it out.
export function ground(world, seed) {
  const W = WORLDS[world], rng = makeRng((seed ^ (Object.keys(WORLDS).indexOf(world) * 0x9e3779b1)) >>> 0);
  const rock = new Float32Array(N * N), rest = new Float32Array(G * G), sand = new Float32Array(N * N), d = new Float32Array(N * N), e = new Float32Array(N * N);
  noise(rng, 4, rock, W.rock[0]); noise(rng, 9, rock, W.rock[1]); noise(rng, 23, rock, W.rock[2]);
  const pools = [];
  for (let k = 0; k < W.lakes; k++) { // hollows that hold open water, in low places clear of one another
    let best = null, low = 1e9;
    for (let n = 0; n < 60; n++) { const x = rng.next() * N, y = rng.next() * N, v = rock[(y | 0) * N + (x | 0)] + (pools.some((p) => gap(p.x, x) ** 2 + gap(p.y, y) ** 2 < 58 * 58) ? 9 : 0); if (v < low) { low = v; best = { x, y }; } }
    if (low < 8) pools.push({ ...best, r: rng.range(7, 13), q: rng.next() * 6.28, level: low - 0.15 });
  }
  const shore = (p, x, y) => { const u = way(p.x, x), v = way(p.y, y), a = Math.atan2(v, u); return Math.hypot(u, v) / (p.r * (1 + 0.24 * Math.sin(2 * a + p.q) + 0.12 * Math.sin(3 * a + p.q * 2.7) + 0.06 * Math.sin(7 * a + p.q * 5))); };
  for (const p of pools) for (let j = -24; j <= 24; j++) for (let i = -24; i <= 24; i++) {
    const x = (p.x | 0) + i, y = (p.y | 0) + j, D = shore(p, x, y), at = (y & M) * N + (x & M), t = Math.max(0, Math.min(1, (1.7 - D) / 0.75));
    rock[at] += (Math.max(p.level - 1.5, p.level + (D - 1) * 1.5) - rock[at]) * t * t * (3 - 2 * t);
  }
  for (let k = 0; k < W.outcrops[0]; k++) {
    const [, r0, r1, h0, h1] = W.outcrops, x = rng.next() * N, y = rng.next() * N, r = rng.range(r0, r1), h = rng.range(h0, h1), q = rng.range(0, 6.28), long = rng.range(1, 2.2);
    if (pools.some((p) => shore(p, x, y) < 2.6)) continue;
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) {
      const u = (i * Math.cos(q) + j * Math.sin(q)) / long, v = -i * Math.sin(q) + j * Math.cos(q), D = Math.hypot(u, v) / r + 0.22 * Math.sin(i * 0.9 + k) * Math.cos(j * 0.8);
      rock[(((y | 0) + j) & M) * N + (((x | 0) + i) & M)] += h * Math.max(0, Math.min(1, (1.15 - D) * 2.4));
    }
  }
  if (W.piles) {
    let v = 0; const [r0, r1] = W.piles;
    while (v < W.mean * N * N) {
      const x = rng.int(N), y = rng.int(N), r = rng.range(r0, r1), h = r * 0.28;
      if (pools.some((p) => shore(p, x, y) < 1.2 + r / p.r)) { v += 1; continue; }
      for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) { const q = Math.max(0, 1 - (i * i + j * j) / (r * r)) * h; sand[((y + j) & M) * N + ((x + i) & M)] += q; v += q; }
    }
  } else {
    noise(rng, 5, d, 1.2); noise(rng, 16, d, 0.8); noise(rng, 40, d, 0.4);
    let m = 0; for (const v of d) m += Math.max(0, v - 0.6); m /= N * N;
    for (let i = 0; i < N * N; i++) sand[i] = (Math.max(0, d[i] - 0.6) * W.mean) / m;
  }
  noise(rng, 6, e, 1); noise(rng, 13, e, 0.5);
  const b = Float32Array.from({ length: G * G }, (_, i) => { let a = 0; for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) a += rock[((i / G | 0) * K + y) * N + (i % G) * K + x]; return a / 16; });
  const rank = Float32Array.from({ length: G * G }, (_, i) => b[i] * 0.45 + e[((i / G | 0) * K + 2) * N + (i % G) * K + 2]), sorted = rank.slice().sort(), [lip, fall, bend] = W.water;
  for (let i = 0; i < G * G; i++) {
    let lo = 0, hi = G * G; while (lo < hi) { const q = (lo + hi) >> 1; if (sorted[q] < rank[i]) lo = q + 1; else hi = q; }
    rest[i] = Math.min(b[i], 3.4) - lip - fall * Math.pow(lo / (G * G), bend);
    for (const p of pools) { const D = shore(p, (i % G) * K + 2, (i / G | 0) * K + 2), t = Math.max(0, Math.min(1, (3 - D) / 1.6)); if (t > 0) rest[i] += (Math.max(rest[i], p.level) - rest[i]) * t; }
  }
  return { rock, rest, sand };
}
const way = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
const gap = (a, b) => Math.abs(way(a, b));
