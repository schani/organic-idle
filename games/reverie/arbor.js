// Shapes of cells. Everything is a strand: points, half-widths, and how late light arrives at each point.
import { makeRng } from '../../shared/rng.js';
import { K, N, BORN, LARGE, PYRAMID, STELLATE, BASKET, FAN } from './sim.js';
import { SPREAD } from './worlds.js';

const TAU = Math.PI * 2, UP = -Math.PI / 2;
export const HERO = 0, MID = 1, SMALL = 2, FAR = 3;

class Tree {
  constructor(x, y) { this.x = [x]; this.y = [y]; this.up = [-1]; }
  add(x, y, up) { this.x.push(x); this.y.push(y); this.up.push(up); return this.x.length - 1; }
  // widths by the pipe rule: a limb is as thick as all it carries
  strands(tip, pow, cap = 1) {
    const n = this.x.length, r = new Float64Array(n), heir = new Int32Array(n).fill(-1), run = new Float64Array(n);
    for (let i = n - 1; i > 0; i--) {
      if (!r[i]) r[i] = tip ** pow;
      const u = this.up[i];
      r[u] += r[i];
      if (heir[u] < 0 || r[i] > r[heir[u]]) heir[u] = i;
    }
    for (let i = 1; i < n; i++) run[i] = run[this.up[i]] + Math.hypot(this.x[i] - this.x[this.up[i]], this.y[i] - this.y[this.up[i]]);
    const w = (i) => Math.min(cap, r[i] ** (1 / pow)), out = [];
    for (let i = 1; i < n; i++) {
      const u = this.up[i];
      if (heir[u] === i && u !== 0) continue;
      const p = [this.x[u], this.y[u]], h = [Math.min(w(i) * 1.25, w(u))], s = [run[u]];
      for (let k = i; k >= 0; k = heir[k]) { p.push(this.x[k], this.y[k]); h.push(w(k)); s.push(run[k]); if (heir[k] < 0) break; }
      h[h.length - 1] *= 0.35;
      out.push({ p: smooth(p), h, s });
    }
    return out;
  }
}
function smooth(p) {
  const n = p.length / 2;
  for (let r = 0; r < 2; r++) {
    const q = p.slice();
    for (let i = 1; i < n - 1; i++) for (let a = 0; a < 2; a++) p[i * 2 + a] = 0.5 * q[i * 2 + a] + 0.25 * (q[i * 2 - 2 + a] + q[i * 2 + 2 + a]);
  }
  return p;
}

// limbs reach for free space and never cross: fans and tufts
function colonise(t, starts, food, step, sense, eat, jitter, rng) {
  const m = food.length / 2, near = new Int32Array(m).fill(-1), nd = new Float64Array(m).fill(1e9);
  const kids = new Map();
  const see = (i) => { for (let q = 0; q < m; q++) { if (nd[q] < 0) continue; const d = Math.hypot(food[q * 2] - t.x[i], food[q * 2 + 1] - t.y[i]); if (d < nd[q]) { nd[q] = d; near[q] = i; } if (d < eat) nd[q] = -1; } };
  starts.forEach(see);
  for (let round = 0; round < 160; round++) {
    const pull = new Map();
    for (let q = 0; q < m; q++) {
      if (nd[q] < 0 || nd[q] > sense) continue;
      const i = near[q], e = pull.get(i) ?? [0, 0], d = nd[q] || 1;
      e[0] += (food[q * 2] - t.x[i]) / d; e[1] += (food[q * 2 + 1] - t.y[i]) / d;
      pull.set(i, e);
    }
    if (!pull.size) break;
    const fresh = [];
    for (const [i, [a, b]] of pull) {
      const l = Math.hypot(a, b);
      if (l < 0.02) { nd.forEach((d, q) => { if (near[q] === i && d > 0) nd[q] = -1; }); continue; }
      const u = t.up[i], ang = Math.atan2(b, a) + jitter * (rng.next() - 0.5);
      let dx = Math.cos(ang), dy = Math.sin(ang);
      if (u >= 0) { const ex = t.x[i] - t.x[u], ey = t.y[i] - t.y[u], el = Math.hypot(ex, ey) || 1; dx += 0.7 * ex / el; dy += 0.7 * ey / el; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl; }
      const nx = t.x[i] + dx * step, ny = t.y[i] + dy * step, k = kids.get(i) ?? [];
      // nowhere new to go: give up on whatever still pulls here
      if (k.length > 1 || k.some((c) => Math.hypot(t.x[c] - nx, t.y[c] - ny) < step * 0.75)) { for (let q = 0; q < m; q++) if (near[q] === i && nd[q] > 0) nd[q] = -1; continue; }
      const c = t.add(nx, ny, i);
      k.push(c); kids.set(i, k); fresh.push(c);
    }
    fresh.forEach(see);
  }
}

// a wandering limb that may fork
function limb(t, from, ang, len, step, rng, { bend = 0.35, fork = 0, forks = 0, spread = 0.7, lean = null, pull = 0.1 }) {
  let i = from, a = ang, k = 0, gone = 0;
  const forkAt = forks > 0 ? len * rng.range(0.25, 0.7) : 1e9;
  while (gone < len) {
    k = 0.6 * k + bend * (rng.next() - 0.5); a += k * 0.6;
    if (lean !== null) a += pull * Math.sin(lean - a);
    i = t.add(t.x[i] + Math.cos(a) * step, t.y[i] + Math.sin(a) * step, i);
    gone += step;
    if (gone >= forkAt) {
      const s = spread * rng.range(0.6, 1.2), rest = (len - gone) * rng.range(0.7, 1.15);
      limb(t, i, a - s * 0.5, rest, step, rng, { bend, forks: forks - 1, spread, lean, pull });
      limb(t, i, a + s * 0.6, rest * rng.range(0.6, 1), step, rng, { bend, forks: forks - 1, spread, lean, pull });
      return i;
    }
  }
  return i;
}

// ---- dendrites, by kind. R: reach. Returns { strands, soma }.
function dendrites(kind, tier, x, y, R, lean, rng) {
  const t = new Tree(x, y), fine = tier === HERO ? 0.0055 : tier === MID ? 0.006 : 0.008;
  const tip = tier === HERO ? 0.00055 : tier === MID ? 0.00045 : 0.0004;
  let somaR = tier === HERO ? 0.0125 : tier === MID ? 0.0062 : tier === SMALL ? 0.0036 : 0.003, somaA = lean, long = 1.7;
  if (kind === FAN && tier <= MID) {
    const trunk = limb(t, 0, lean, R * 0.13, fine, rng, { bend: 0.2 });
    const lobes = tier === HERO ? 3 : 2, starts = [trunk];
    for (let q = 0; q < lobes; q++) starts.push(limb(t, trunk, lean + (q - (lobes - 1) / 2) * 0.95 + rng.range(-0.15, 0.15), R * rng.range(0.16, 0.26), fine, rng, { bend: 0.25 }));
    const food = [], n = tier === HERO ? 3400 : 300;
    const notch = Array.from({ length: 5 }, () => [rng.range(-1.2, 1.2), rng.range(0.03, 0.09), rng.range(0.35, 0.75)]);
    for (let q = 0; q < n * 3 && food.length < n * 2; q++) {
      const a = rng.range(-1.35, 1.35), r = Math.sqrt(rng.next()), edge = 1 - 0.16 * a * a + 0.08 * Math.sin(a * 5 + x * 40);
      if (r < 0.16 || r > edge || notch.some(([c, w, d]) => r > d && Math.abs(a - c) < w)) continue;
      food.push(x + Math.cos(lean + a) * r * R, y + Math.sin(lean + a) * r * R);
    }
    colonise(t, starts, food, fine * 0.9, R, tier === HERO ? 0.0062 : 0.0105, 0.4, rng);
    somaR *= 1.15; long = 1.25;
  } else if (kind === PYRAMID) {
    const apex = R * rng.range(0.55, 0.72);
    let i = 0, a = lean, k = 0;
    const trunk = [];
    for (let g = 0; g < apex; g += fine) { k = 0.7 * k + 0.1 * (rng.next() - 0.5); a += k + 0.12 * Math.sin(lean - a); i = t.add(t.x[i] + Math.cos(a) * fine, t.y[i] + Math.sin(a) * fine, i); trunk.push(i); }
    const sides = tier === HERO ? 9 + rng.int(5) : tier === MID ? 4 + rng.int(3) : tier === SMALL ? 2 : 1;
    for (let q = 0; q < sides; q++) {
      const at = trunk[Math.floor(trunk.length * rng.range(0.12, 0.9))], sgn = q % 2 ? 1 : -1;
      limb(t, at, lean + sgn * rng.range(0.7, 1.15), R * rng.range(0.12, 0.3), fine, rng, { bend: 0.3, forks: tier === HERO ? 1 + rng.int(2) : 0, spread: 0.6, lean: lean + sgn * 0.45, pull: 0.06 });
    }
    if (tier <= MID) {
      const food = [], n = tier === HERO ? 210 : 34, cx = t.x[i] + Math.cos(a) * R * 0.17, cy = t.y[i] + Math.sin(a) * R * 0.17;
      for (let q = 0; q < n; q++) { const b = rng.next() * TAU, r = Math.sqrt(rng.next()), u = Math.cos(b) * r * R * 0.17, v = Math.sin(b) * r * R * 0.3; food.push(cx + Math.cos(a) * u - Math.sin(a) * v, cy + Math.sin(a) * u + Math.cos(a) * v); }
      colonise(t, [i], food, fine, R, tier === HERO ? 0.013 : 0.014, 0.6, rng);
    } else for (const s of [-0.45, 0.4]) limb(t, i, a + s, R * 0.2, fine, rng, { bend: 0.4 });
    const basal = tier === HERO ? 7 : tier === MID ? 5 : tier === SMALL ? 4 : 3;
    for (let q = 0; q < basal; q++) { const b = lean + Math.PI + (q - (basal - 1) / 2) * (4 / basal) + rng.range(-0.2, 0.2); limb(t, 0, b, R * rng.range(0.24, 0.42), fine, rng, { bend: 0.35, forks: tier === HERO ? 3 : tier === MID ? 2 : tier === SMALL ? 1 : 0, spread: 0.8 }); }
  } else {
    const arms = kind === BASKET ? 5 + rng.int(3) : 6 + rng.int(4), a0 = rng.next() * TAU;
    for (let q = 0; q < arms; q++) limb(t, 0, a0 + (q / arms) * TAU + rng.range(-0.3, 0.3), R * rng.range(0.45, 1), fine, rng, { bend: kind === BASKET ? 0.7 : 0.45, forks: tier === HERO ? 3 : tier === MID ? 2 : tier === SMALL ? 1 : rng.int(2), spread: 0.85 });
    long = 1.15; somaA = a0;
  }
  const strands = t.strands(tip, tier === HERO ? 2.05 : 2.2, somaR * 0.62);
  // cell body: a short fat strand
  const body = { p: [], h: [], s: [], soma: 1 };
  for (let q = 0; q <= 10; q++) { const u = q / 10 * 2 - 1, d = (u + (long - 1) * 0.35) * somaR * long; body.p.push(x + Math.cos(somaA) * d, y + Math.sin(somaA) * d); body.h.push(somaR * Math.pow(Math.max(0, 1 - u * u), 0.55) * (1 - 0.28 * (long - 1) * u)); body.s.push(0); }
  if (tier <= MID && kind !== BASKET) spines(strands, tier, rng);
  strands.push(body);
  return { strands, somaR };
}
function spines(strands, tier, rng) {
  const gap = tier === HERO ? 0.0042 : 0.008, len = tier === HERO ? 0.0036 : 0.0026;
  for (const st of strands.slice()) {
    let next = gap * 3;
    for (let q = 1; q < st.h.length - 1; q++) {
      if (st.s[q] < next) continue;
      next = st.s[q] + gap * rng.range(0.6, 1.5);
      if (st.h[q] > 0.0035) continue;
      const a = Math.atan2(st.p[q * 2 + 1] - st.p[q * 2 - 1], st.p[q * 2] - st.p[q * 2 - 2]) + (rng.next() < 0.5 ? 1 : -1) * rng.range(1.1, 1.9), l = len * rng.range(0.6, 1.2), x = st.p[q * 2], y = st.p[q * 2 + 1];
      strands.push({ p: [x, y, x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l], h: [0.0003, 0.0003, 0.0007], s: [st.s[q], st.s[q], st.s[q]], spine: 1 });
    }
  }
}

// ---- axon: a tree that visits the cells it speaks to, and curls round them if it is a basket cell
function axon(i, kind, tier, x, y, lean, ends, somaR, rng) {
  const t = new Tree(x, y), step = 0.009, last = [];
  ends.sort((a, b) => a.d - b.d);
  let from = 0;
  if (ends.length) {
    let mx = 0, my = 0;
    for (const e of ends) { mx += (e.x - x) / e.d; my += (e.y - y) / e.d; }
    const a = Math.atan2(my - Math.sin(lean) * 0.8, mx - Math.cos(lean) * 0.8);
    from = limb(t, 0, a, somaR + 0.012, 0.006, rng, { bend: 0.3 });
  }
  for (const e of ends) {
    let best = from, bd = 1e9;
    for (let q = from; q < t.x.length; q++) { const d = Math.hypot(t.x[q] - e.x, t.y[q] - e.y) + (last[q] ?? 0) * 0.45; if (d < bd) { bd = d; best = q; } }
    const u = t.up[best], ax = t.x[best], ay = t.y[best], D = Math.hypot(e.x - ax, e.y - ay), n = Math.max(3, Math.round(D / step));
    const ha = u >= 0 ? Math.atan2(ay - t.y[u], ax - t.x[u]) : Math.atan2(e.y - ay, e.x - ax), bow = rng.range(-0.22, 0.22) * D;
    const c1x = ax + Math.cos(ha) * D * 0.33, c1y = ay + Math.sin(ha) * D * 0.33, nx = -(e.y - ay) / (D || 1), ny = (e.x - ax) / (D || 1);
    const c2x = ax + (e.x - ax) * 0.66 + nx * bow, c2y = ay + (e.y - ay) * 0.66 + ny * bow, ph = rng.next() * TAU, wob = Math.min(0.004, D * 0.05);
    let at = best;
    for (let k = 1; k <= n; k++) {
      const f = k / n, g = 1 - f, w = Math.sin(f * D * 90 + ph) * wob * f * g * 4;
      const px = g * g * g * ax + 3 * g * g * f * c1x + 3 * g * f * f * c2x + f * f * f * e.x + nx * w, py = g * g * g * ay + 3 * g * g * f * c1y + 3 * g * f * f * c2y + f * f * f * e.y + ny * w;
      const id = t.add(px, py, at); last[id] = (last[at] ?? 0) + Math.hypot(px - t.x[at], py - t.y[at]); at = id;
    }
    if (kind === BASKET && tier <= SMALL) { const a0 = Math.atan2(t.y[at] - e.sy, t.x[at] - e.sx), r = Math.max(0.0035, Math.hypot(t.y[at] - e.sy, t.x[at] - e.sx)), dir = rng.next() < 0.5 ? 1 : -1; for (let k = 1; k <= 9; k++) { const b = a0 + dir * k * 0.55; const id = t.add(e.sx + Math.cos(b) * r * (1 + 0.1 * Math.sin(k)), e.sy + Math.sin(b) * r, at); last[id] = last[at] + r * 0.5; at = id; } }
  }
  const thin = tier === HERO ? 0.00052 : tier === MID ? 0.0004 : 0.00032;
  const out = t.strands(thin, 3.2, thin * 2.4);
  for (const st of out.slice()) {
    st.axon = 1;
    const e = st.p.length;   // a bead where it ends
    if (kind !== BASKET) { const x1 = st.p[e - 2], y1 = st.p[e - 1], a = Math.atan2(y1 - st.p[e - 3], x1 - st.p[e - 4]), b = thin * 2.6, s = st.s.at(-1); out.push({ p: [x1 - Math.cos(a) * b, y1 - Math.sin(a) * b, x1, y1, x1 + Math.cos(a) * b, y1 + Math.sin(a) * b], h: [b * 0.3, b, b * 0.3], s: [s, s, s], axon: 1, bead: 1 }); }
  }
  return out;
}

// ---- who is large, who is far
// Bulk makes a crown great; the rest is chance that belongs to the cell.
const chance = (i, k) => { const x = Math.sin(i * 91.7 + k * 47.3 + 3.1) * 43758.5453; return x - Math.floor(x); };
export function cell(i, sim, tall, long) {
  const { A, land, of } = sim.mind, { px, py, kind, bulk, since } = A;
  if (px[i] < 0) return null;
  const kx = long / 1.6, x = tall ? py[i] : px[i] * kx, y = tall ? px[i] * kx : py[i], k = kind[i], b = bulk[i];
  const r = chance(i, since[i] % 97), q = chance(i, 7 + since[i] % 89), z = chance(i, 13 + since[i] % 83);
  const lean = land.upright ? land.lean(x, y) + (z - 0.5) * 0.5 : ((a) => (tall ? Math.PI / 2 - a : a))(land.lean(px[i], py[i], of[i], z)) + (z - 0.5) * 0.4;
  const c = { i, kind: k, x, y, lean, seed: i * 7919 + 17 + since[i] * 31, since: since[i], bulk: b };
  if (b > LARGE) return { ...c, tier: HERO, R: SPREAD[k] * b * (tall ? 0.82 : 1) };
  c.tier = b > 0.16 || r < (land.mids ?? 0.13) ? MID : r < 0.5 ? SMALL : FAR;
  c.R = c.tier === MID ? Math.max((k === PYRAMID ? 0.17 : k === FAN ? 0.13 : 0.075) * (0.75 + 0.6 * q) * (land.short ?? 1), SPREAD[k] * b) : c.tier === SMALL ? (k === PYRAMID ? 0.085 : 0.042) * (0.7 + 0.6 * q) * (land.short ?? 1) : (k === PYRAMID ? 0.1 : 0.045) * (0.7 + 0.7 * q) * (land.short ?? 1);
  return c;
}
// clearings: gold thins into the lacquer behind the great crowns, and here and there of itself
export function fades(c, heroes) {
  if (c.tier < MID) return 1;
  let f = Math.max(0, Math.min(1, 0.5 + 0.55 * Math.sin(c.x * 4.3 + 1.7 * Math.sin(c.y * 3.7) + 0.4) * Math.sin(c.y * 5.1 + 1.3 * Math.sin(c.x * 3.1) + 2.2)));
  for (const g of heroes) { const u = Math.hypot(c.x - g.x - Math.cos(g.lean) * g.R * 0.5, c.y - g.y - Math.sin(g.lean) * g.R * 0.5) / (g.R * 0.62); if (u < 1) f *= 0.45 + 0.55 * u * u; }
  return c.tier === MID ? 0.62 + 0.38 * f : 0.3 + 0.7 * f;
}

export function body(c) { const rng = makeRng(c.seed), d = dendrites(c.kind, c.tier, c.x, c.y, c.R, c.lean, rng); c.somaR = d.somaR; return d.strands; }

const REACH = [11, 7, 4, 3];
export function wire(c, cells, sim) {
  const { tgt, w, nOut } = sim.mind.A, o = c.i * K, list = [];
  for (let q = o; q < o + nOut[c.i]; q++) { const e = cells[tgt[q]]; if (e) list.push([w[q], e]); }
  list.sort((a, b) => b[0] - a[0]);
  const ends = [], key = [];
  for (const [we, e] of list) {
    const d = Math.hypot(e.x - c.x, e.y - c.y), far = d > 0.3;
    if (ends.length >= REACH[c.tier] && !far) continue;
    if (!d || (!far && ends.some((f) => Math.hypot(f.sx - e.x, f.sy - e.y) < 0.022))) continue;
    // stop at the edge of the cell body
    const r = (e.somaR ?? 0.004) + 0.001, a = Math.atan2(c.y - e.y, c.x - e.x);
    ends.push({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r, sx: e.x, sy: e.y, d, we });
    key.push(e.i);
    if (ends.length > REACH[c.tier] + 5) break;
  }
  return { key: key.sort((a, b) => a - b), strands: () => (ends.length ? axon(c.i, c.kind, c.tier, c.x, c.y, c.lean, ends, c.somaR, makeRng(c.i * 31 + 5)) : []) };
}

// trees that belong to no cell: far ink behind everything
export function inkwood(w, h, world) {
  const rng = makeRng(99), out = [];
  if (world === 'octopus') {   // currents
    for (let q = 0; q < 46; q++) {
      const y0 = h * (q + rng.next()) / 46, x0 = rng.range(-0.1, 0.5) * w, n = 60 + rng.int(60), p = [], hw = [], s = [], ph = rng.next() * 6;
      for (let k = 0; k < n; k++) { const f = k / (n - 1), x = x0 + f * w * 0.75; p.push(x, y0 + 0.02 * Math.sin(x * 5 + ph) + 0.035 * Math.sin(x * 2.1 + q * 0.35)); hw.push(0.0026 * Math.sin(f * Math.PI) * (0.3 + rng.next() * 0.2 + (q % 3 === 0 ? 0.7 : 0))); s.push(0); }
      out.push({ p, h: hw, s });
    }
    return out;
  }
  if (world === 'bird') {   // reeds along the foot of the screen
    for (let q = 0; q < 130; q++) {
      const c = Math.floor(q / 13), x = w * ((c + 0.5) / 10 + 0.05 * Math.sin(c * 2.4)) + (rng.next() - 0.5) * 0.13, L = h * rng.range(0.08, 0.27), bend = rng.range(-0.5, 0.5), p = [], hw = [], s = [];
      for (let k = 0; k <= 16; k++) { const f = k / 16; p.push(x + bend * L * f * f, h * 1.01 - L * f * (1 - 0.18 * Math.abs(bend) * f)); hw.push(0.0032 * (1 - f) + 0.0002); s.push(0); }
      out.push({ p, h: hw, s });
    }
    return out;
  }
  for (let q = 0; q < 26; q++) {
    const x = (q + rng.range(0.1, 0.9)) / 26 * w, y = h * rng.range(0.62, 1.08), R = rng.range(0.45, 0.95) * Math.min(1, h);
    const t = new Tree(x, y), step = 0.014;
    let i = 0, a = UP + rng.range(-0.1, 0.1), k = 0;
    const trunk = [];
    for (let g = 0; g < R * 0.75; g += step) { k = 0.7 * k + 0.06 * (rng.next() - 0.5); a += k; i = t.add(t.x[i] + Math.cos(a) * step, t.y[i] + Math.sin(a) * step, i); trunk.push(i); }
    for (let s = 0; s < 8; s++) limb(t, trunk[Math.floor(trunk.length * rng.range(0.2, 1)) - 1] ?? i, a + (s % 2 ? 1 : -1) * rng.range(0.4, 0.9), R * rng.range(0.15, 0.32), step, rng, { bend: 0.3, forks: 2, spread: 0.7, lean: UP, pull: 0.03 });
    for (let s = 0; s < 5; s++) limb(t, 0, UP + Math.PI + (s - 2) * 0.6, R * rng.range(0.1, 0.2), step, rng, { bend: 0.4, forks: 1 });
    for (const st of t.strands(0.0009, 1.9, 0.011)) out.push({ ...st, depth: rng.next() });
  }
  return out;
}

// one cell whose axons go everywhere
export function lamplighter(x, y, w, h) {
  const rng = makeRng(7), out = [];
  const d = dendrites(STELLATE, HERO, x, y, 0.075, 0, rng);
  for (let q = 0; q < 9; q++) {
    const t = new Tree(x, y), tx = w * rng.range(0.15, 0.98), ty = h * (0.05 + 0.9 * ((q * 0.618) % 1));
    let a = Math.atan2(ty - y, tx - x) + rng.range(-0.7, 0.7), i = 0, k = 0;
    for (let s = 0; s < 260; s++) {
      const want = Math.atan2(ty - t.y[i], tx - t.x[i]);
      k = 0.85 * k + 0.05 * (rng.next() - 0.5); a += k + 0.05 * Math.sin(want - a);
      i = t.add(t.x[i] + Math.cos(a) * 0.01, t.y[i] + Math.sin(a) * 0.01, i);
      if (s > 25 && s % 34 === 0) limb(t, i, a + (rng.next() < 0.5 ? 1 : -1) * 0.8, 0.09, 0.009, rng, { bend: 0.5, forks: 1 });
      if (Math.hypot(tx - t.x[i], ty - t.y[i]) < 0.03) break;
    }
    out.push(...t.strands(0.0005, 3, 0.0016));
  }
  for (const st of out) st.axon = 1;
  return [...out, ...d.strands];
}
// a ring of cells, each handing the beat to the next
export function pendulum(x, y, n) {
  const rng = makeRng(12), all = [], R = 0.052;
  for (let q = 0; q < n; q++) {
    const a = (q / n) * TAU, cx = x + Math.cos(a) * R, cy = y + Math.sin(a) * R, d = dendrites(STELLATE, MID, cx, cy, 0.05, a, rng), p = [], h = [], s = [];
    for (let k = 0; k <= 12; k++) { const b = a + (k / 12) * (TAU / n), r = R * (1 + 0.12 * Math.sin((k / 12) * Math.PI)); p.push(x + Math.cos(b) * r, y + Math.sin(b) * r); h.push(0.0011); s.push(k * 0.004); }
    all.push([{ p, h, s, axon: 1 }, ...d.strands]);
  }
  return all;
}
