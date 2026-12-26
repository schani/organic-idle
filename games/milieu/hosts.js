// The bodies a drop can be taken from. Geometry is a pure function of host and seed.
import { makeRng } from '../../shared/rng.js';

export const W = 48, H = 30, N = W * H; // world units; one unit is one field cell
export const SG = 24;                   // shape space is SG × SG
export const CM = 160;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// wander: white cells crawl here · cells: tissue carries the memory itself · water: the lumen flows
export const HOSTS = {
  home: { title: 'Gut wall', wander: 1, cells: 0, water: 0, own: 'follicle', gap: 7.6, wall: .72, skin: .52, reach: 2.75 },
  leaf: { title: 'Leaf', wander: 0, cells: 1, water: 0, own: 'prune', gap: 5.2, wall: .16, skin: .3, reach: 3.3 },
  gill: { title: 'Gill', wander: 1, cells: 0, water: 1, own: 'shed', gap: 4.6, wall: .42, skin: .42, reach: 2.75 },
};
export const seedOf = (seed, host) => (host === 'home' ? seed : (seed ^ (host === 'leaf' ? 0x1eaf17 : 0x9111aa)) >>> 0);

// Some shapes grip any host: three of the six hills are common to all, slightly moved.
export function hillsOf(seed, host) {
  const base = (s) => {
    const r = makeRng(s ^ 0x4111), hills = [];
    for (let tries = 0; hills.length < 6 && tries < 3000; tries++) {
      const x = r.range(.14, .86), y = r.range(.14, .86);
      if (hills.every((h) => Math.hypot(h[0] - x, h[1] - y) > (tries < 400 ? .27 : .23))) hills.push([x, y, r.range(.6, 1), r.range(.1, .15)]);
    }
    return hills;
  };
  const home = base(seed);
  if (host === 'home') return home;
  const r = makeRng(seedOf(seed, host) ^ 0x77), out = home.slice(0, 3).map(([x, y, a, b]) => [clamp(x + r.gauss() * .02, .1, .9), clamp(y + r.gauss() * .02, .1, .9), a, b]);
  for (let tries = 0; out.length < 6 && tries < 600; tries++) {
    const x = r.range(.12, .88), y = r.range(.12, .88);
    if (out.every((h) => Math.hypot(h[0] - x, h[1] - y) > .25) && home.every((h) => Math.hypot(h[0] - x, h[1] - y) > .1)) out.push([x, y, r.range(.6, 1), r.range(.1, .15)]);
  }
  return out;
}
// relatives climb the same hill
export function genusIndex(hills, x, y) {
  let b = 0, bd = 9;
  hills.forEach((h, i) => { const d = (h[0] - x) ** 2 + (h[1] - y) ** 2; if (d < bd) { bd = d; b = i; } });
  return b;
}
export const gripOf = (hills) => (x, y) => {
  let g = 0;
  for (const h of hills) g += h[2] * Math.exp(-((x - h[0]) ** 2 + (y - h[1]) ** 2) / (2 * h[3] * h[3]));
  return .42 + .58 * Math.min(1, g);
};

const line = (pts, n) => { // Catmull–Rom
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((d) => .5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * t + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * t * t + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * t ** 3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
};
const near2 = (tube, x, y) => { // signed distance to a tube whose girth may vary along it
  const { pts, r, rs } = tube;
  let best = 1e9, k = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], bx = pts[i + 1][0] - ax, by = pts[i + 1][1] - ay;
    const t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1), 0, 1);
    const d = (x - ax - t * bx) ** 2 + (y - ay - t * by) ** 2;
    if (d < best) { best = d; k = i + t; }
  }
  const i = k | 0;
  return Math.sqrt(best) - (rs ? rs[i] + ((rs[i + 1] ?? rs[i]) - rs[i]) * (k - i) : r);
};

const shapes = {
  home(j, fx) {
    const vessels = [{ r: 2.05, pts: line([[-3, 24 + j(1.5)], [6, 23.5 + j(1)], [15, 18.5 + j(1.2)], [23, 17.5 + j(1.2)], [32, 13 + j(1.2)], [40, 6.5 + j(1)], [51, 4 + j(1.5)]].map(([x, y]) => [fx(x), y]), 14) }];
    const crypts = [
      { r: 2.5, pts: line([[8 + j(1), -3], [9 + j(1), 4], [13 + j(1), 9 + j(.6)], [20 + j(1), 9.5 + j(.6)], [25.5 + j(.8), 6.5 + j(.8)]].map(([x, y]) => [fx(x), y]), 12) },
      { r: 2.35, pts: line([[51, 21 + j(1)], [44, 20.5 + j(1)], [37.5 + j(1), 22.5 + j(.6)], [30.5 + j(1), 24.5 + j(.5)]].map(([x, y]) => [fx(x), y]), 12) },
    ];
    return { vessels, crypts, plates: [] };
  },
  // A slice through a leaf: skin, two rows of columns, a vein, then loose cells round air that opens below.
  leaf(j, fx) {
    const vessels = [{ r: 1.25, pts: line([[-3, 14.2 + j(.5)], [8, 14.6 + j(.5)], [19, 13.9 + j(.4)], [30, 14.7 + j(.5)], [41, 14.1 + j(.4)], [51, 14.6 + j(.5)]].map(([x, y]) => [fx(x), y]), 12) }];
    const air = (x, l, a) => ({ r: 1, pts: line([[x, 33], [x + j(.3), 28.6], [x + a * .4 + j(.4), 25], [x + a + j(.5), 21.6], [x + a * 1.9 + j(.5), l]].map(([u, v]) => [fx(u), v]), 8) });
    const crypts = [air(6 + j(.8), 18.6, 1.5), air(17.5 + j(.8), 18.2, -1.9), air(29.5 + j(.8), 18.4, 1.8), air(41 + j(.8), 18.5, -1.7)];
    for (const c of crypts) c.rs = c.pts.map((_, i) => { const t = i / (c.pts.length - 1); return .62 + 1.15 * Math.sin(Math.min(1, Math.max(0, t - .2) * 1.45) * Math.PI) ** .7 * (1 + .12 * Math.sin(i * 1.3)) + (t > .8 ? .2 : 0); });
    // side chambers join the towers
    crypts.push({ r: .85, pts: line([[8.5, 22.4 + j(.5)], [12, 21.2 + j(.6)], [15.6, 22.2 + j(.5)]].map(([u, v]) => [fx(u), v]), 6) }, { r: .85, pts: line([[32, 22.2 + j(.5)], [35.6, 23 + j(.6)], [39.2, 21.8 + j(.5)]].map(([u, v]) => [fx(u), v]), 6) });
    return { vessels, crypts, plates: [] };
  },
  // Three gill plates reach into the sea from alternate sides.
  gill(j, fx) {
    const arm = (from, y, tip) => { const s = from < 0 ? 1 : -1, a = from < 0 ? -3 : 51; return line([[a, y + j(.5)], [a + s * 11, y + j(.7)], [a + s * 23, y + j(.7)], [tip - s * 7, y + j(.6)], [tip, y + j(.5)]].map(([u, v]) => [fx(u), v]), 22); };
    const plates = [arm(-1, 4.7, 37.5 + j(1.2)), arm(1, 15, 10.5 + j(1.2)), arm(-1, 25.3, 37 + j(1.2))].map((pts, k) => ({ r: 3, pts, rs: pts.map((_, i) => 2.95 + .27 * Math.sin(i * .95 + k * 2)) }));
    const vessels = plates.map((p) => ({ r: .78, pts: p.pts.slice(0, -7) }));
    return { vessels, crypts: [], plates };
  },
};

// Water: potential flow round the plates, solved once.
function current(cd, flip) {
  const psi = new Float64Array(N), fixed = new Uint8Array(N), g = (x, y) => y * W + x;
  const lev = [.07, .5, .93]; // what share of the sea passes above each plate
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = g(x, y), solid = cd(x + .5, y + .5) > 0;
    psi[i] = y / H;
    if (solid) { psi[i] = lev[y < 10 ? 0 : y < 20 ? 1 : 2]; fixed[i] = 1; }
    if (y === 0 || y === H - 1) { psi[i] = y ? 1 : 0; fixed[i] = 1; }
  }
  for (let it = 0; it < 420; it++) for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const i = g(x, y);
    if (!fixed[i]) psi[i] = ((x ? psi[i - 1] : psi[i]) + (x < W - 1 ? psi[i + 1] : psi[i]) + psi[i - W] + psi[i + W]) / 4;
  }
  const u = new Float32Array(N), v = new Float32Array(N), s = flip ? -1 : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = g(x, y), a = Math.max(0, y - 1), b = Math.min(H - 1, y + 1), l = Math.max(0, x - 1), r = Math.min(W - 1, x + 1);
    if (cd(x + .5, y + .5) > 0) continue;
    u[i] = clamp(s * (psi[g(x, b)] - psi[g(x, a)]) / (b - a) * 9, -1, 1); v[i] = clamp(-s * (psi[g(r, y)] - psi[g(l, y)]) / (r - l) * 9, -1, 1);
  }
  return { u, v };
}

export function makeWorld(seed0, host = 'home') {
  const P = HOSTS[host], seed = seedOf(seed0, host), r = makeRng(seed ^ 0x5eed);
  const flip = r.chance(.5), fx = (x) => (flip ? W - x : x), j = (a) => r.range(-a, a);
  const { vessels, crypts, plates } = shapes[host](j, fx);
  const vd = (x, y) => { let b = 1e9; for (const q of vessels) b = Math.min(b, near2(q, x, y)); return b; };
  const cd = plates.length ? (x, y) => { let b = 1e9; for (const q of plates) b = Math.min(b, near2(q, x, y)); return -b; } : (x, y) => { let b = 1e9; for (const q of crypts) b = Math.min(b, near2(q, x, y)); return b; };

  // Tissue slots: blue-noise points relaxed inside the room left by vessel and lumen.
  const room = [], slots = [], still = P.wall * .36;
  const top = host === 'leaf' ? 11.4 : -1.75;
  for (let y = -1.75; y < H + 2; y += .5) for (let x = -1.75; x < W + 2; x += .5) if (y > top - .01 && vd(x, y) > .25 && cd(x, y) > Math.max(.12, still)) room.push(x, y);
  if (host === 'leaf') {
    for (let x = -1.2; x < W + 1.5; x += 2.9) slots.push([x + j(.25), .75 + j(.12)]);
    for (const [y, o] of [[4.6, 0], [9.4, .9]]) for (let x = -1.2 + o; x < W + 1.4; x += 2) slots.push([x + j(.16), y + j(.22)]);
  }
  const set = slots.length;
  for (let tries = 0; tries < 6000 && slots.length < CM; tries++) {
    const k = r.int(room.length / 2) * 2, x = room[k] + j(.25), y = room[k + 1] + j(.25);
    if (slots.every((s) => (s[0] - x) ** 2 + (s[1] - y) ** 2 > P.gap)) slots.push([x, y]);
  }
  for (let it = 0; it < 6; it++) {
    const acc = slots.map(() => [0, 0, 0]);
    for (let k = 0; k < room.length; k += 2) {
      let b = 0, bd = 1e9;
      for (let s = 0; s < slots.length; s++) { const d = (slots[s][0] - room[k]) ** 2 + (slots[s][1] - room[k + 1]) ** 2; if (d < bd) { bd = d; b = s; } }
      acc[b][0] += room[k]; acc[b][1] += room[k + 1]; acc[b][2]++;
    }
    slots.forEach((s, i) => { if (i >= set && acc[i][2]) { s[0] = acc[i][0] / acc[i][2]; s[1] = acc[i][1] / acc[i][2]; } });
  }
  const nc = slots.length;
  const near = slots.map((s, i) => slots.map((q, k) => [(q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2, k]).filter(([d, k]) => k !== i && d < 24).sort((a, b) => a[0] - b[0]).slice(0, 6).map((a) => a[1]));

  const ves = new Float32Array(N), lum = new Float32Array(N), own = new Int16Array(N), hold = new Float32Array(N), vcells = [], lcells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dv = vd(x + .5, y + .5), dc = cd(x + .5, y + .5);
    ves[i] = clamp(.5 - dv, 0, 1); lum[i] = clamp(.5 - dc, 0, 1); own[i] = -1; hold[i] = clamp(1.6 + dc, 0, 1);
    if (ves[i] > .5) vcells.push(i);
    if (lum[i] > .5) lcells.push(i);
    if (ves[i] < .5 && lum[i] < .5) {
      let bd = 1e9;
      for (let s = 0; s < nc; s++) { const d = (slots[s][0] - x - .5) ** 2 + (slots[s][1] - y - .5) ** 2; if (d < bd) { bd = d; own[i] = s; } }
    }
  }
  const at = (x, y) => clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);
  const cg = slots.map((s) => at(s[0], s[1]));
  const inside = slots.map((s) => s[0] > 0 && s[0] < W && s[1] > 0 && s[1] < H);
  const bleeds = slots.map((s) => vd(s[0], s[1]) < 2.1);
  // Where outsiders get in: anywhere at home, the pores of a leaf, the seaward edge of a gill.
  const ways = host === 'leaf' ? lcells.filter((i) => i >= (H - 2) * W) : host === 'gill' ? lcells.filter((i) => (flip ? i % W > W - 3 : i % W < 2)) : lcells;

  // Footholds: shapes that grip the host well. The chart draws them as hills.
  const hills = hillsOf(seed0, host), grip = gripOf(hills), fit = new Float32Array(SG * SG);
  for (let y = 0; y < SG; y++) for (let x = 0; x < SG; x++) fit[y * SG + x] = grip((x + .5) / SG, (y + .5) / SG);
  const flow = P.water ? current(cd, flip) : null;
  return { host, seed, flip, vessels, crypts, plates, slots, nc, near, ves, lum, own, hold, vcells, lcells, ways, cg, inside, bleeds, hills, fit, grip, vd, cd, flow, P };
}
