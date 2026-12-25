// Everything that stands on the sand, built from code. One unit is a cell (8 m); most shapes are drawn in metres and scaled.
import * as THREE from 'three';

export class Shape {
  constructor(scale = 1) { this.p = []; this.n = []; this.c = []; this.x = []; this.k = scale; this.tag = [0, 0]; }
  tri(a, b, c, col, glow = 0, na, nb, nc) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    [[a, na], [b, nb], [c, nc]].forEach(([q, m]) => { this.p.push(q[0] * this.k, q[1] * this.k, q[2] * this.k); this.n.push(...(m ?? n)); this.c.push(...col, glow); this.x.push(...this.tag); });
  }
  quad(a, b, c, d, col, glow) { this.tri(a, b, c, col, glow); this.tri(a, c, d, col, glow); }
  box(x, y, z, w, h, d, col, taper = 0, glow = 0) { // centre of the base; walls lean in by taper
    const X = w / 2, Z = d / 2, u = X - taper, v = Z - taper, P = [[x - X, y, z - Z], [x + X, y, z - Z], [x + X, y, z + Z], [x - X, y, z + Z], [x - u, y + h, z - v], [x + u, y + h, z - v], [x + u, y + h, z + v], [x - u, y + h, z + v]];
    this.quad(P[4], P[7], P[6], P[5], col, glow); this.quad(P[0], P[4], P[5], P[1], col, glow); this.quad(P[1], P[5], P[6], P[2], col, glow); this.quad(P[2], P[6], P[7], P[3], col, glow); this.quad(P[3], P[7], P[4], P[0], col, glow);
  }
  ball(x, y, z, a, b, c, col, m = 7, k = 5, from = 0) {
    const q = (i, j) => { const t = (i / m) * 2 * Math.PI, e = from + (1 - from) * (j / k), v = Math.PI * (e - 0.5); const s = [Math.cos(v) * Math.cos(t), Math.sin(v), Math.cos(v) * Math.sin(t)]; const n = [s[0] / a, s[1] / b, s[2] / c], l = Math.hypot(...n); return [[x + a * s[0], y + b * s[1], z + c * s[2]], n.map((w) => w / l)]; };
    for (let j = 0; j < k; j++) for (let i = 0; i < m; i++) { const [A, na] = q(i, j), [B, nb] = q(i + 1, j), [C, nc] = q(i + 1, j + 1), [D, nd] = q(i, j + 1); this.tri(A, C, B, col, 0, na, nc, nb); this.tri(A, D, C, col, 0, na, nd, nc); }
  }
  tube(path, col, m = 5) { // path of [x, y, z, radius]
    const ring = path.map((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map((q) => q / l);
      const s = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]; const g = Math.hypot(...u); u = u.map((q) => q / g); const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: m }, (_, k) => { const w = (k / m) * 2 * Math.PI, n = [0, 1, 2].map((q) => u[q] * Math.cos(w) + v[q] * Math.sin(w)); return [[p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n]; });
    });
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < m; k++) { const [A, na] = ring[i][k], [B, nb] = ring[i][(k + 1) % m], [C, nc] = ring[i + 1][(k + 1) % m], [D, nd] = ring[i + 1][k]; const c = Array.isArray(col[0]) ? col[i % col.length] : col; this.tri(A, B, C, c, 0, na, nb, nc); this.tri(A, C, D, c, 0, na, nc, nd); }
  }
  build() {
    const g = new THREE.InstancedBufferGeometry(); const f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('tint', f(this.c, 4)); g.setAttribute('tag', f(this.x, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
  }
}

const M = 1 / 8;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // fixed shapes, same every run
const vary = (c, a) => { const k = 1 + (rnd() - 0.5) * a; return c.map((v) => v * k); };
const MUD = [0.56, 0.36, 0.215], MUD2 = [0.62, 0.42, 0.26], DARK = [0.06, 0.04, 0.03], WOOD = [0.24, 0.15, 0.09], WHITE = [0.82, 0.77, 0.68];

export function palm(fine) {
  const s = new Shape(M), h = 9.5, top = [1.3, h, 0.3], n = fine ? 7 : 3, m = fine ? 6 : 3; const at = (t) => [1.3 * t * t, h * t, 0.3 * t * t, 0.24 - 0.09 * t + (t === 0 ? 0.12 : 0)];
  s.tag = [0, 0]; const path = Array.from({ length: n + 1 }, (_, i) => at(i / n)); s.tube(path, fine ? [[0.27, 0.19, 0.13], [0.33, 0.24, 0.16]] : [0.30, 0.215, 0.145], m);
  const fronds = fine ? 26 : 11;
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.39996, up = 1.15 - (i / fronds) * 1.75, len = 3.1 + rnd() * 0.9, dead = i > fronds * 0.88, col = dead ? [0.36, 0.25, 0.13] : [0.13 + 0.06 * rnd(), 0.165 + 0.05 * rnd(), 0.082];
    const seg = fine ? 7 : 3; let p = top.slice(), el = up, q = []; for (let k = 0; k <= seg; k++) { q.push([p[0], p[1], p[2], el]); const d = len / seg; p = [p[0] + Math.cos(a) * Math.cos(el) * d, p[1] + Math.sin(el) * d, p[2] + Math.sin(a) * Math.cos(el) * d]; el -= (1.9 / seg) * (0.6 + 0.4 * rnd()); }
    const side = [-Math.sin(a), 0, Math.cos(a)];
    for (let k = 0; k < seg; k++) {
      const A = q[k], B = q[k + 1], t0 = k / seg, t1 = (k + 1) / seg, w = (t) => 0.62 * Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI * 0.86) + 0.03, sw = (t) => t * t;
      if (fine) for (const g of [-1, 1]) for (let e = 0; e < 3; e++) { // leaflets
        const f0 = (e + 0.1) / 3, f1 = (e + 0.72) / 3, C = [0, 1, 2].map((c) => A[c] + (B[c] - A[c]) * f0), D = [0, 1, 2].map((c) => A[c] + (B[c] - A[c]) * f1), W = w(t0 + f0 * (t1 - t0)) * 1.5; const F = [D[0] + side[0] * g * W + (B[0] - A[0]) * 0.75, D[1] - W * 0.38, D[2] + side[2] * g * W + (B[2] - A[2]) * 0.75];
        s.tag = [1, sw(t0)]; s.tri(C, D, F, vary(col, 0.35), 0, null, null, null);
      } else for (const g of [-1, 1]) { s.tag = [1, sw(t1)]; const Wa = w(t0) * 0.8, Wb = w(t1) * 0.8; s.quad(A.slice(0, 3), B.slice(0, 3), [B[0] + side[0] * g * Wb, B[1] - Wb * 0.5, B[2] + side[2] * g * Wb], [A[0] + side[0] * g * Wa, A[1] - Wa * 0.5, A[2] + side[2] * g * Wa], vary(col, 0.3)); }
    }
  }
  if (fine) for (let i = 0; i < 6; i++) { const a = i * 1.05; s.tag = [1, 0.05]; s.ball(top[0] + Math.cos(a) * 0.45, top[1] - 0.55, top[2] + Math.sin(a) * 0.45, 0.2, 0.42, 0.2, [0.42, 0.17, 0.05], 5, 3); }
  return s.build();
}

export function bush(fine) { // tamarisk: arching stems hung with feathery grey-green plumes, some in pink flower
  const s = new Shape(M), stems = fine ? 10 : 6, out = (p) => { const l = Math.hypot(p[0], p[1] - 0.6, p[2]) || 1; return [p[0] / l, (p[1] - 0.6) / l + 0.35, p[2] / l]; };
  for (let i = 0; i < stems; i++) {
    const a = i * 2.39996 + rnd() * 0.5, lean = 0.35 + 0.65 * rnd(), h = 1.9 + 1.3 * rnd() * (1.2 - lean * 0.5), at = (t) => [Math.cos(a) * lean * h * 0.72 * t * (0.5 + 0.6 * t), h * (t - 0.22 * lean * t * t * t), Math.sin(a) * lean * h * 0.72 * t * (0.5 + 0.6 * t)];
    if (fine) { s.tag = [0, 0]; s.tube([0, 0.35, 0.7, 1].map((t) => [...at(t), 0.055 * (1.15 - t)]), [0.27, 0.17, 0.12], 3); }
    const plumes = fine ? 8 : 3; for (let k = 0; k < plumes; k++) {
      const t = 0.25 + (0.75 * (k + rnd() * 0.6)) / plumes, p = at(Math.min(1, t)), b = a + (rnd() - 0.5) * 4.2, len = (fine ? 0.75 : 1.15) * (0.75 + 0.6 * rnd()), rise = 0.75 - 0.5 * rnd(), wide = fine ? 0.05 : 0.26, flower = rnd() < 0.16, base = vary(flower ? [0.40, 0.27, 0.23] : [0.20, 0.23, 0.13], 0.3), tip = vary(flower ? [0.56, 0.37, 0.34] : [0.29, 0.315, 0.19], 0.25);
      for (let w = 0; w < (fine ? 6 : 1); w++) {
        const c = b + (w - 2.5) * 0.24 * (fine ? 1 : 0), l = len * (1 - 0.1 * Math.abs(w - 2.5) * (fine ? 1 : 0)), dx = Math.cos(c), dz = Math.sin(c), S = [-dz * wide, 0.02, dx * wide], m = [p[0] + dx * l * 0.5, p[1] + rise * l * 0.62, p[2] + dz * l * 0.5], e = [p[0] + dx * l, p[1] + rise * l * 0.62 - 0.12 * l, p[2] + dz * l], n = out(m);
        s.tag = [1, 0.12 + 0.3 * t]; s.tri(p, [m[0] - S[0], m[1], m[2] - S[2]], [m[0] + S[0], m[1] + S[1], m[2] + S[2]], base, 0, n, n, n); s.tag = [1, 0.35 + 0.4 * t]; s.tri([m[0] - S[0], m[1], m[2] - S[2]], e, [m[0] + S[0], m[1] + S[1], m[2] + S[2]], tip, 0, n, n, n);
      }
    }
  }
  return s.build();
}

export function camel() { // tags: 1–4 legs, 5 load, 6 rider
  const s = new Shape(M * 1.45), C = [0.50, 0.335, 0.20], D = [0.40, 0.26, 0.15];
  s.ball(0, 1.5, 0, 0.88, 0.4, 0.35, C, 9, 6); s.ball(-0.05, 1.88, 0, 0.42, 0.44, 0.23, C, 7, 5, 0.3);
  s.tube([[0.66, 1.5, 0, 0.24], [0.98, 1.34, 0, 0.17], [1.24, 1.46, 0, 0.135], [1.38, 1.82, 0, 0.115], [1.44, 2.14, 0, 0.105]], C, 6);
  s.ball(1.62, 2.19, 0, 0.27, 0.12, 0.105, C, 6, 4); s.tube([[-0.84, 1.6, 0, 0.05], [-0.98, 1.2, 0, 0.03], [-0.95, 0.95, 0, 0.05]], D, 4);
  [[0.5, 0.17], [0.5, -0.17], [-0.52, 0.17], [-0.52, -0.17]].forEach(([x, z], i) => { s.tag = [i + 1, 1.4]; s.tube([[x, 1.45, z, 0.16], [x + (x > 0 ? 0.02 : 0.06), 0.78, z, 0.075], [x, 0.4, z, 0.055], [x, 0.09, z, 0.05], [x + 0.05, 0, z, 0.1]], D, 5); });
  s.tag = [5, 0]; for (const g of [-1, 1]) { s.ball(0.05, 1.42, g * 0.52, 0.55, 0.36, 0.23, [1, 1, 1], 7, 5); } s.box(-0.02, 1.76, 0, 0.75, 0.12, 0.72, [0.5, 0.42, 0.4]);
  s.tag = [6, 0]; s.tube([[0.06, 1.95, 0, 0.32], [0.04, 2.3, 0, 0.23], [0.02, 2.62, 0, 0.13]], [1, 1, 1], 6); s.ball(0.03, 2.76, 0, 0.12, 0.13, 0.12, [0.75, 0.72, 0.66], 6, 4);
  return s.build();
}
export function goat() { const s = new Shape(M * 1.4); s.ball(0, 0.55, 0, 0.42, 0.2, 0.16, [1, 1, 1], 6, 4); s.ball(0.5, 0.78, 0, 0.15, 0.09, 0.08, [1, 1, 1], 5, 3); s.tube([[0.3, 0.6, 0, 0.1], [0.45, 0.78, 0, 0.07]], [1, 1, 1], 4); [[0.25, 0.09], [0.25, -0.09], [-0.25, 0.09], [-0.25, -0.09]].forEach(([x, z], i) => { s.tag = [i + 1, 0.5]; s.tube([[x, 0.5, z, 0.05], [x, 0, z, 0.03]], [0.5, 0.5, 0.5], 4); }); return s.build(); }
export function figure() { const s = new Shape(M * 1.45); s.tube([[0, 0.02, 0, 0.3], [0, 0.5, 0, 0.22], [0, 1.1, 0, 0.21], [0, 1.42, 0, 0.09]], [1, 1, 1], 7); s.ball(0, 1.58, 0, 0.13, 0.15, 0.13, [0.85, 0.8, 0.72], 6, 4); s.tube([[0, 1.25, 0.2, 0.07], [0.12, 0.85, 0.24, 0.05]], [0.9, 0.9, 0.9], 4); return s.build(); }

function hole(s, x, y, z, w, h, face, lit = 1) { // a door or window, glowing at night if lit
  const e = 0.03, [dx, dz] = face, P = (u, v) => [x + dx * e - dz * u, v, z + dz * e + dx * u]; s.quad(P(-w / 2, y), P(-w / 2, y + h), P(w / 2, y + h), P(w / 2, y), DARK, lit);
}
function parapet(s, x, y, z, w, d, col, r = 0.28, k = 0.3) { s.box(x, y, z - d / 2 + k / 2, w, r, k, col); s.box(x, y, z + d / 2 - k / 2, w, r, k, col); s.box(x - w / 2 + k / 2, y, z, k, r, d - 2 * k, col); s.box(x + w / 2 - k / 2, y, z, k, r, d - 2 * k, col); }
function room(s, x, y, z, w, h, d, col, doors = 1) {
  s.box(x, y, z, w, h, d, col, 0.16); parapet(s, x, y + h, z, w - 0.32, d - 0.32, vary(col, 0.1), 0.45);
  const f = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  if (doors) hole(s, x + w * 0.12, y, z + d / 2 - 0.02, 0.9, 1.9, f[0], 0.4);
  for (const [i, q] of f.entries()) { const L = i % 2 ? d : w; for (let a = -1; a <= 1; a += 2) if (rnd() < 0.55) hole(s, x + q[0] * (w / 2 - 0.1) - q[1] * a * L * 0.27, y + h * 0.62, z + q[1] * (d / 2 - 0.1) + q[0] * a * L * 0.27, 0.42, 0.55, q, 0.5 + 0.5 * rnd()); }
  for (let i = -2; i <= 2; i++) if (w > 4) s.box(x + i * w * 0.17, y + h - 0.35, z + d / 2 + 0.02, 0.14, 0.14, 0.7, WOOD); // roof beams
}
export function house(k) {
  const s = new Shape(M), c = vary(MUD, 0.14), e = vary(MUD2, 0.14);
  s.box(0, -4, 0, 5.6, 4.02, 5.2, c);
  if (k === 0) room(s, 0, 0, 0, 5.4, 3.3, 4.8, c);
  if (k === 1) { room(s, 0.4, 0, 0, 6.2, 3.1, 4.4, e); room(s, -1, 3.1, 0.2, 3.2, 2.7, 3.6, c, 0); }
  if (k === 2) { room(s, -1.6, 0, 0, 3, 3.0, 6.4, c); room(s, 1.7, 0, -1.9, 3.4, 2.7, 2.6, e, 0); s.box(3.2, 0, 1.2, 0.35, 1.7, 3.6, e, 0.05); s.box(1.5, 0, 3, 3.4, 1.7, 0.35, e, 0.05); }
  if (k === 3) { room(s, 0, 0, 0, 4.4, 2.8, 4.4, e); s.ball(0, 3.0, 0, 1.75, 1.7, 1.75, WHITE, 12, 6, 0.5); s.ball(0, 4.75, 0, 0.14, 0.3, 0.14, WHITE, 5, 3); }
  if (k === 4) { s.box(0, 0, 0, 3.1, 9.2, 3.1, c, 0.55); parapet(s, 0, 9.2, 0, 2.0, 2.0, e, 0.7, 0.28); for (let y = 2.4; y < 8.6; y += 2) for (const q of [[0, 1], [1, 0], [0, -1], [-1, 0]]) hole(s, q[0] * (1.5 - y * 0.058), y, q[1] * (1.5 - y * 0.058), 0.34, 0.85, q, 0.6); for (let y = 2; y < 9; y += 1.8) for (const a of [-0.7, 0.7]) { s.box(a, y, 0, 0.12, 0.12, 3.6 - y * 0.1, WOOD); s.box(0, y + 0.3, a, 3.6 - y * 0.1, 0.12, 0.12, WOOD); } }
  return s.build();
}
export function ruin(k) {
  const s = new Shape(M), c = vary(MUD, 0.16).map((v) => v * 0.9), W = 5 + k * 0.4, D = 4.4; s.box(0, -4, 0, W, 4.05, D, c);
  const wall = (x0, z0, x1, z1) => { const n = 7, dx = (x1 - x0) / n, dz = (z1 - z0) / n; let h = 1.2 + rnd() * 2.2; for (let i = 0; i < n; i++) { h = Math.max(0.15, Math.min(3.4, h + (rnd() - 0.5) * 1.5)); s.box(x0 + dx * (i + 0.5), 0, z0 + dz * (i + 0.5), Math.abs(dx) + 0.42, h, Math.abs(dz) + 0.42, vary(c, 0.12), 0.03); } };
  wall(-W / 2, -D / 2, W / 2, -D / 2); wall(-W / 2, D / 2, W / 2 - 1.6, D / 2); wall(-W / 2, -D / 2, -W / 2, D / 2); if (k) wall(W / 2, -D / 2, W / 2, D / 2); if (k === 2) wall(0, -D / 2, 0, D / 2 - 1.4);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 1 + rnd() * 3.4; s.box(Math.cos(a) * r, -0.1, Math.sin(a) * r, 0.3 + rnd() * 0.7, 0.2 + rnd() * 0.4, 0.3 + rnd() * 0.6, vary(c, 0.2), 0.06); }
  return s.build();
}
export function tent(dark) { const s = new Shape(M), c = dark ? [0.075, 0.06, 0.05] : [0.68, 0.58, 0.44], b = dark ? [0.35, 0.10, 0.06] : [0.5, 0.2, 0.1], R = [[-3.4, 0.25, -1.9], [0, 0.35, -2.4], [3.4, 0.25, -1.9], [3.4, 0.6, 1.7], [0, 1.1, 2.3], [-3.4, 0.6, 1.7]], A = [-1.5, 2.1, 0], B = [1.5, 2.1, 0];
  s.tag = [7, 0]; s.tri(R[0], A, R[1], c); s.tri(R[1], A, B, c); s.tri(R[1], B, R[2], c); s.tri(R[2], B, R[3], c); s.tri(R[3], B, R[4], b); s.tri(R[4], B, A, c); s.tri(R[4], A, R[5], b); s.tri(R[5], A, R[0], c); s.tag = [0, 0]; for (const q of R) s.tube([[q[0], 0, q[2], 0.05], [q[0], q[1], q[2], 0.05]], WOOD, 3); return s.build(); }
export function awning() { const s = new Shape(M); s.tag = [7, 0.4]; s.quad([-1.3, 2.3, -1], [-1.3, 2.0, 1], [1.3, 2.0, 1], [1.3, 2.3, -1], [1, 1, 1]); s.tag = [0, 0]; for (const [x, z] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) s.tube([[x, 0, z, 0.05], [x, 2.2, z, 0.05]], WOOD, 3); s.box(0, 0, 0, 1.9, 0.7, 0.8, [0.4, 0.28, 0.18]); return s.build(); }
export function line() { const s = new Shape(M); for (const x of [-2.2, 2.2]) s.tube([[x, 0, 0, 0.06], [x, 2.5, 0, 0.05]], WOOD, 3); for (let i = 0; i < 5; i++) { s.tag = [7, 0.9]; const x = -1.9 + i * 0.78, c = i % 3 === 2 ? [0.75, 0.7, 0.62] : [0.05 + 0.03 * i, 0.09 + 0.03 * i, 0.30 + 0.07 * i]; s.quad([x, 2.4, 0], [x, 0.6, 0.1], [x + 0.7, 0.6, 0.1], [x + 0.7, 2.4, 0], c); } return s.build(); }
export function salt() { const s = new Shape(M); for (let i = 0; i < 7; i++) { const x = (i % 4) * 1.25 - 1.9, z = (i / 4 | 0) * 1.4 - 0.7; s.ball(x, 0, z, 0.52, 0.85, 0.52, [0.86, 0.82, 0.77], 7, 4, 0.5); } return s.build(); }
export function kiln() { const s = new Shape(M); s.ball(0, 0, 0, 1.25, 2.1, 1.25, [0.34, 0.2, 0.13], 9, 5, 0.5); s.tube([[0, 1.8, 0, 0.42], [0, 2.6, 0, 0.34]], [0.2, 0.13, 0.1], 7); hole(s, 0, 0.1, 1.2, 0.7, 0.8, [0, 1], 1.4); for (let i = 0; i < 6; i++) s.box(2 + (i % 3) * 0.35, 0, -0.5 + (i / 3 | 0) * 0.4, 0.3, 0.3, 0.3, [0.45, 0.2, 0.09]); return s.build(); }
export function well() { const s = new Shape(M); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; s.box(Math.cos(a) * 1.05, -0.4, Math.sin(a) * 1.05, 0.62, 1.15 + 0.12 * rnd(), 0.62, vary([0.5, 0.37, 0.25], 0.2)); } s.ball(0, -0.1, 0, 0.9, 0.35, 0.9, [0.03, 0.05, 0.06], 9, 2, 0.5); for (const g of [-1, 1]) s.tube([[g * 1.25, 0, 0, 0.1], [g * 0.9, 2.5, 0, 0.08]], WOOD, 4); s.tube([[-1.1, 2.4, 0, 0.09], [1.1, 2.4, 0, 0.09]], WOOD, 4); s.tube([[0.1, 2.4, 0, 0.02], [0.1, 0.8, 0, 0.02]], WOOD, 3); return s.build(); }
export function cairn() { const s = new Shape(M * 1.2); let y = 0; for (let i = 0; i < 9; i++) { const r = 1.05 - i * 0.1, h = 0.34; s.ball((rnd() - 0.5) * 0.22, y + h * 0.4, (rnd() - 0.5) * 0.22, r, h, r * (0.8 + rnd() * 0.25), vary([0.36, 0.25, 0.17], 0.4), 7, 3); y += h * 0.92; } s.tube([[0, y - 0.2, 0, 0.05], [0.1, y + 1.5, 0, 0.04]], WOOD, 4); s.tag = [7, 1]; s.tri([0.1, y + 1.45, 0], [0.09, y + 0.85, 0], [1.15, y + 1.15, 0], [0.62, 0.10, 0.06]); return s.build(); }
export function inn() { const s = new Shape(M), c = vary(MUD2, 0.05), w = 15, h = 3.4; s.box(0, -4, 0, w, 4.02, w, c); for (const [x, z, a, b] of [[0, -6.2, w, 2.6], [0, 6.2, w, 2.6], [-6.2, 0, 2.6, w - 5.2], [6.2, 0, 2.6, w - 5.2]]) { s.box(x, 0, z, a, h, b, c, 0.08); parapet(s, x, h, z, a - 0.16, b - 0.16, vary(c, 0.08), 0.5); } for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { s.box(x * 6.6, 0, z * 6.6, 3, 5, 3, c, 0.2); } s.box(0, h, 6.4, 3.4, 1.7, 2.4, c, 0.1); hole(s, 0, 0, 7.55, 2, 3.2, [0, 1], 0.9); for (let i = -2; i <= 2; i++) { hole(s, i * 1.9, 0, -4.85, 1.2, 2.3, [0, 1], 0.7); hole(s, -4.85, 0, i * 1.7, 1.1, 2.3, [1, 0], 0.7); hole(s, 4.85, 0, i * 1.7, 1.1, 2.3, [-1, 0], 0.7); } return s.build(); }
export function shaft() { const s = new Shape(M); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; s.box(Math.cos(a) * 1.2, -0.2, Math.sin(a) * 1.2, 1.0, 0.55 + 0.2 * rnd(), 0.9, vary([0.52, 0.36, 0.22], 0.2), 0.15); } s.ball(0, -0.05, 0, 0.75, 0.25, 0.75, DARK, 8, 2, 0.5); return s.build(); }
export function brick() { const s = new Shape(1), c = [0.55, 0.37, 0.225]; s.box(0, 0, 0, 1.03, 1, 0.42, c, 0.05); s.box(0, 1, 0.13, 1.03, 0.1, 0.07, [0.58, 0.39, 0.24]); for (const x of [-0.34, 0, 0.34]) s.box(x, 1.1, 0.13, 0.17, 0.09, 0.07, [0.58, 0.39, 0.24], 0.01); s.box(0, 0, -0.26, 0.14, 0.92, 0.12, c, 0.02); return s.build(); }
export function fire() { const s = new Shape(M); for (let i = 0; i < 4; i++) { const a = i * 0.785; s.tag = [8, 0]; s.tri([-0.28 * Math.cos(a), 0, -0.28 * Math.sin(a)], [0.28 * Math.cos(a), 0, 0.28 * Math.sin(a)], [0, 1.05, 0], [1, 0.42, 0.08], 3); } s.tag = [0, 0]; for (let i = 0; i < 3; i++) s.tube([[Math.cos(i * 2.1) * 0.5, 0.05, Math.sin(i * 2.1) * 0.5, 0.06], [-Math.cos(i * 2.1) * 0.2, 0.2, -Math.sin(i * 2.1) * 0.2, 0.05]], [0.05, 0.03, 0.02], 3); return s.build(); }
