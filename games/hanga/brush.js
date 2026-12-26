// Lays stamps, creatures, limbs and mist into the press's batch of quads.
import { rgba, raw } from './press.js';
import { BEASTS, SIZE } from './blocks.js';

export function createBrush(press) {
  const { F, U } = press;
  function put(o, k, x, y, u, v, c0, c1, cap, misc) { o += k * 8; F[o] = x; F[o + 1] = y; F[o + 2] = u; F[o + 3] = v; U[o + 4] = c0; U[o + 5] = c1; U[o + 6] = cap; U[o + 7] = misc; }
  function stamp(kind, cell, x, y, hx, hy, rot, c0, c1, cap, misc) {
    const o = press.quad(); if (o < 0) return;
    const t = kind ? press.tex.beasts : press.tex.leaves, cols = t.cols, u0 = (cell % cols) / cols, v0 = Math.floor(cell / cols) / t.rows, du = 1 / cols, dv = 1 / t.rows;
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let k = 0; k < 4; k++) { const a = k & 1 ? hx : -hx, b = k & 2 ? hy : -hy; put(o, k, x + a * c - b * s, y + a * s + b * c, u0 + (k & 1 ? du : 0), v0 + (k & 2 ? dv : 0), c0, c1, cap, misc); }
  }
  // Creatures stand on (x, y), `tall` px high for one unit.
  function beast(name, frame, x, y, tall, flip, c0, c1, cap = 0, line = 1, lit = 0, self = 0, rot = 0) {
    const list = BEASTS[name], size = tall / (SIZE[name] ?? SIZE[name.replace(/Walk|Graze|Stand/, '')] ?? 0.72) / 2, foot = size * (1 - 16 / 256);
    stamp(1, list[frame % list.length], x + Math.sin(rot) * foot, y - Math.cos(rot) * foot, flip ? -size : size, size, rot, c0, c1, cap, raw(1, line, self, lit * 255));
  }
  function quadXY(x0, y0, x1, y1, kind, c0, c1, cap, misc) {
    const o = press.quad(); if (o < 0) return;
    put(o, 0, x0, y0, -1, -1, c0, c1, cap, misc); put(o, 1, x1, y0, 1, -1, c0, c1, cap, misc); put(o, 2, x0, y1, -1, 1, c0, c1, cap, misc); put(o, 3, x1, y1, 1, 1, c0, c1, cap, misc);
  }
  const mist = (x, y, hw, hh, col, a, round = 1) => quadXY(x - hw, y - hh, x + hw, y + hh, 4, rgba(col, a), rgba(col, 0.6), 0, raw(4, round, 1, Math.min(255, Math.max(1, hw / hh))));
  // Light that falls off with distance and adds to what is under it.
  const glow = (x, y, rx, ry, col, a) => quadXY(x - rx, y - ry, x + rx, y + ry, 6, rgba(col, a), 0, 0, raw(6, 0, 1, 0));

  // A limb through the first n of sx, sy with half-widths sr, smoothed.
  const sx = new Float32Array(200), sy = new Float32Array(200), sr = new Float32Array(200), lx = new Float32Array(900), ly = new Float32Array(900), lr = new Float32Array(900);
  function limb(n, sub, c0, c1, cap, misc, unit) {
    let m = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = i ? i - 1 : 0, d = i + 2 < n ? i + 2 : n - 1;
      for (let k = 0; k < sub; k++) {
        const t = k / sub, t2 = t * t, t3 = t2 * t, q0 = -0.5 * t3 + t2 - 0.5 * t, q1 = 1.5 * t3 - 2.5 * t2 + 1, q2 = -1.5 * t3 + 2 * t2 + 0.5 * t, q3 = 0.5 * t3 - 0.5 * t2;
        lx[m] = q0 * sx[a] + q1 * sx[i] + q2 * sx[i + 1] + q3 * sx[d]; ly[m] = q0 * sy[a] + q1 * sy[i] + q2 * sy[i + 1] + q3 * sy[d]; lr[m] = sr[i] + (sr[i + 1] - sr[i]) * t; m++;
      }
    }
    lx[m] = sx[n - 1]; ly[m] = sy[n - 1]; lr[m] = sr[n - 1]; m++;
    let run = 0, px = 0, py = 0, pv = 0, bx = 0, by = 0, pu = 0;
    for (let i = 0; i < m; i++) {
      const a = i ? i - 1 : 0, b = i < m - 1 ? i + 1 : i, dx = lx[b] - lx[a], dy = ly[b] - ly[a], l = Math.hypot(dx, dy) || 1, r = lr[i], e = (r + 1.4) / r, nx = -dy / l * r * e, ny = dx / l * r * e;
      if (i) run += Math.hypot(lx[i] - lx[i - 1], ly[i] - ly[i - 1]) / unit;
      if (i) { const o = press.quad(); if (o < 0) return; put(o, 0, px, py, pu, -pv, c0, c1, cap, misc); put(o, 1, bx, by, pu, pv, c0, c1, cap, misc); put(o, 2, lx[i] + nx, ly[i] + ny, run, -e, c0, c1, cap, misc); put(o, 3, lx[i] - nx, ly[i] - ny, run, e, c0, c1, cap, misc); }
      px = lx[i] + nx; py = ly[i] + ny; bx = lx[i] - nx; by = ly[i] - ny; pv = e; pu = run;
    }
  }
  return { put, stamp, beast, quadXY, mist, glow, limb, sx, sy, sr, quad: () => press.quad() };
}
