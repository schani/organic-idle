// Outlines derived once from the sim's world: cells, vessel, crypts. View only.
import { makeRng } from '../../shared/rng.js';
import { W, H } from './sim.js';

export const RAYS = 64;

export function anatomy(world) {
  const { slots, nc, vd, cd, vessels, crypts, plates, P } = world, leaf = P.cells;
  const rng = makeRng(world.seed ^ 0xb0d1);
  // Distances to vessel and crypt, on a grid fine enough to stay smooth at any zoom.
  const Q = 8, X0 = -4, Y0 = -4, DW = (W + 8) * Q, DH = (H + 8) * Q;
  const walls = new Float32Array(DW * DH * 4);
  for (let j = 0; j < DH; j++) for (let i = 0; i < DW; i++) {
    const x = X0 + (i + .5) / Q, y = Y0 + (j + .5) / Q, o = (j * DW + i) * 4;
    walls[o] = vd(x, y); walls[o + 1] = cd(x, y); walls[o + 2] = 0; walls[o + 3] = 1;
  }
  const wall = (x, y) => {
    const u = Math.max(0, Math.min(DW - 1.01, (x - X0) * Q - .5)), v = Math.max(0, Math.min(DH - 1.01, (y - Y0) * Q - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b;
    const g = (k) => { const o = (b * DW + a) * 4 + k; return (walls[o] * (1 - s) + walls[o + 4] * s) * (1 - t) + (walls[o + DW * 4] * (1 - s) + walls[o + DW * 4 + 4] * s) * t; };
    return [g(0), g(1)];
  };
  // How far each cell reaches in each direction before a neighbour or a wall stops it.
  const radii = [];
  const outer = slots.map((s, i) => {
    const r = new Float32Array(RAYS), near = slots.filter((q, k) => k !== i && (q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2 < 60);
    for (let k = 0; k < RAYS; k++) {
      const a = k / RAYS * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a), K = leaf ? 5 : 3.6;
      let sum = Math.exp(-K * P.reach);
      for (const q of near) {
        const dx = q[0] - s[0], dy = q[1] - s[1], L = Math.hypot(dx, dy), p = (c * dx + d * dy) / L;
        if (p > .02) sum += Math.exp(-K * Math.max(.1, (L / 2 - (leaf ? .15 : .13)) / p));
      }
      let t = .2;
      for (; t < P.reach + .25; t += .06) { const [v, z] = wall(s[0] + c * t, s[1] + d * t); if (v < P.skin || z < P.wall) break; }
      sum += Math.exp(-K * t);
      r[k] = -Math.log(sum) / K;
    }
    const sm = r.map((_, k) => (r[(k + 63) % 64] + 2 * r[k] + r[(k + 1) % 64]) / 4);
    const f1 = rng.range(0, 6.28), f2 = rng.range(0, 6.28);
    for (let k = 0; k < RAYS; k++) sm[k] *= 1 + .022 * Math.sin(k / RAYS * 6.283 * 5 + f1) + .016 * Math.sin(k / RAYS * 6.283 * 9 + f2);
    return sm;
  });
  const cells = slots.map((s, i) => {
    const r = outer[i];
    let mean = 0, mx = 0, my = 0;
    for (let k = 0; k < RAYS; k++) { mean += r[k] / RAYS; const a = k / RAYS * 6.2832; mx += Math.cos(a) * r[k] / RAYS; my += Math.sin(a) * r[k] / RAYS; }
    if (leaf) { // most of a leaf cell is one bag of water; its shape follows the wall
      const rim = Array.from(r, (q, k) => [Math.cos(k / RAYS * 6.2832) * q, Math.sin(k / RAYS * 6.2832) * q]), deep = Math.min(.46, mean * .5), a = rng.range(0, 6.28);
      const nuc = r.map((q, k) => { const c = Math.cos(k / RAYS * 6.2832), d = Math.sin(k / RAYS * 6.2832); let t = q; while (t > .12 && rim.some((o) => (o[0] - c * t) ** 2 + (o[1] - d * t) ** 2 < deep * deep)) t -= .03; return t; });
      return { x: s[0], y: s[1], r, mean, nuc, nx: 0, ny: 0, nr: mean * .5, na: a, hue: rng.next(), tone: rng.next(), row: s[1] < 2 ? 0 : s[1] < 11.5 ? 1 : 2 };
    }
    const nr = mean * rng.range(.36, .44), na = rng.range(0, 6.28), nuc = new Float32Array(RAYS), sq = rng.range(.1, .24), f = rng.range(0, 6.28);
    for (let k = 0; k < RAYS; k++) { const a = k / RAYS * 6.2832; nuc[k] = nr * (1 + sq * Math.cos(2 * (a - na)) + .035 * Math.sin(3 * a + f)); }
    return { x: s[0], y: s[1], r, mean, nuc, nx: mx * .9 + rng.range(-.12, .12), ny: my * .9 + rng.range(-.12, .12), nr, hue: rng.next(), tone: rng.next() };
  });
  // Offset contours of a tube: left side, blind end, right side.
  const contour = (pts, r, cap) => {
    const n = pts.length, L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const g = r[i] ?? r;
      L.push([pts[i][0] + dy / l * g, pts[i][1] - dx / l * g]); R.push([pts[i][0] - dy / l * g, pts[i][1] + dx / l * g]);
    }
    if (!cap) return [L, R.reverse()];
    const e = pts[n - 1], p = pts[n - 2], t = Math.atan2(e[1] - p[1], e[0] - p[0]), arc = [], z = r[n - 1] ?? r;
    for (let k = 1; k < 14; k++) { const a = t - Math.PI / 2 + k / 14 * Math.PI; arc.push([e[0] + Math.cos(a) * z, e[1] + Math.sin(a) * z]); }
    return [[...L, ...arc, ...R.reverse()]];
  };
  // Even spacing keeps beads and brush borders regular.
  const resample = (pts, step) => {
    const out = [pts[0]];
    let left = step;
    for (let i = 1; i < pts.length; i++) {
      let [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      let L = Math.hypot(bx - ax, by - ay);
      while (L > left) { const k = left / L; ax += (bx - ax) * k; ay += (by - ay) * k; out.push([ax, ay]); L -= left; left = step; }
      left -= L;
    }
    return out;
  };
  const lines = [
    ...vessels.flatMap((v) => contour(v.pts, v.r, !!plates.length).map((p) => ({ kind: 'vessel', pts: resample(p, .3) }))),
    ...(leaf ? [] : crypts).flatMap((c) => contour(c.pts, c.r, true).map((p) => ({ kind: 'crypt', pts: resample(p, .3) }))),
    ...plates.flatMap((c) => contour(c.pts, c.rs, true).map((p) => ({ kind: 'crypt', pts: resample(p.reverse(), .3) }))),
  ];
  const along = (pts) => { // arc-length lookup for flow and orientation
    const S = [0];
    for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = S[S.length - 1];
    let hint = 0;
    return { total, at(s) {
      s = Math.max(0, Math.min(total - 1e-4, s));
      if (S[hint] > s) hint = 0;
      while (S[hint + 1] < s) hint++;
      const k = (s - S[hint]) / (S[hint + 1] - S[hint]), a = pts[hint], b = pts[hint + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [a[0] + dx * k, a[1] + dy * k, dx / l, dy / l];
    } };
  };
  const flowDir = (x, y, pts) => {
    let b = 0, bd = 1e9;
    for (let i = 0; i < pts.length - 1; i++) { const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2; if (d < bd) { bd = d; b = i; } }
    return Math.atan2(pts[b + 1][1] - pts[b][1], pts[b + 1][0] - pts[b][0]);
  };
  return { walls, DW, DH, X0, Y0, wall, cells, lines, vesselLines: vessels.map((v) => along(v.pts)), flowDir };
}
