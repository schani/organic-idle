// How each desert builds. Every style has the same five parts: three kinds of dwelling, a shrine, a tower.
import { Shape, M, vary, rnd, hole, parapet, room, house as mud } from './shapes.js';

const LIME = [0.80, 0.76, 0.68], WOOD = [0.24, 0.15, 0.09], F = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// black stone laid in rings, each a little further in than the last, pointed with lime
function beehive(s, x, z, r, h, face = 0) {
  const c = vary([0.115, 0.098, 0.09], 0.25), p = [[r, -3], [r, h * 0.3]], n = 9; for (let i = 1; i <= n; i++) { const t = i / n, q = r * Math.sqrt(1 - t * t * 0.97), y = h * (0.3 + 0.7 * t); p.push([q, p.at(-1)[1]], [q, y]); }
  p.push([0.001, h + 0.1]); s.turned(x, z, p, [c, c.map((v) => v * 1.15), [0.34, 0.31, 0.27], c, c.map((v) => v * 0.85)], 12); s.box(x, h, z, 0.3, 0.6, 0.3, LIME, 0.08);
  const [dx, dz] = F[face], d = r + 0.25; s.box(x + dx * (r - 0.2), 0, z + dz * (r - 0.2), dx ? 1 : 1.7, 2.3, dx ? 1.7 : 1, LIME, 0.05); hole(s, x + dx * (d + 0.05), 0, z + dz * (d + 0.05), 0.95, 1.8, F[face], 0.6);
}
const black = (k) => {
  const s = new Shape(M);
  if (k === 0) beehive(s, 0, 0, 2.5, 4.6);
  if (k === 1) { beehive(s, -1.5, 0.3, 2.2, 4.3); beehive(s, 2.1, -0.5, 1.7, 3.3, 1); s.box(0.4, 0, 2.3, 2, 1.3, 0.5, [0.13, 0.11, 0.10], 0.08); }
  if (k === 2) { beehive(s, -1.4, -1.2, 2.1, 4); for (const [x, z, a, b] of [[1.2, 2.8, 6.4, 0.5], [4.2, 0.2, 0.5, 5.6], [1.6, -2.6, 5, 0.5]]) s.box(x, -1, z, a, 2.3, b, vary([0.125, 0.105, 0.095], 0.2), 0.08); s.box(2.4, 0, -1.4, 2.4, 2.1, 2, [0.42, 0.34, 0.25], 0.06); }
  if (k === 3) { s.box(0, -3, 0, 5, 3.6, 5, [0.14, 0.12, 0.11]); s.turned(0, 0, [[2.2, 0.6], [2.2, 2.4], [1.95, 3.4], [1.5, 4.5], [0.9, 5.6], [0.25, 6.6], [0.001, 7]], LIME, 14); for (const a of [-1, 1]) for (const b of [-1, 1]) s.turned(a * 2.1, b * 2.1, [[0.34, 0.6], [0.3, 1.6], [0.001, 2.5]], LIME, 7); hole(s, 0, 0.6, 2.28, 0.9, 1.7, F[0], 0.7); }
  if (k === 4) { // a windcatcher
    const c = [0.44, 0.36, 0.26]; s.box(0, -3, 0, 3.4, 11, 3.4, c, 0.3); s.box(0, 8, 0, 3.1, 0.25, 3.1, LIME); s.box(0, 8.25, 0, 2.7, 2.8, 2.7, c, 0.02); s.box(0, 11.05, 0, 3.1, 0.3, 3.1, LIME);
    for (const q of F) for (const u of [-0.84, -0.28, 0.28, 0.84]) hole(s, q[0] * 1.35 - q[1] * u, 8.5, q[1] * 1.35 + q[0] * u, 0.32, 2.3, q, 0); for (let y = 2; y < 7; y += 2) s.box(0, y, 0, 3.9, 0.14, 0.14, WOOD); }
  return s.build();
};

// tall houses of brick, limed from the top down, with rows of framed windows
function high(s, x, z, w, d, floors) {
  const c = vary([0.55, 0.37, 0.23], 0.16), H = floors * 2.55, tap = 0.09 * floors, at = (y, side) => (side / 2 - tap * (y / H)); s.box(x, -3, z, w, 3.02, d, c); s.box(x, 0, z, w, H, d, c, tap);
  const tw = w - 2 * tap, td = d - 2 * tap, cap = 1.1; for (const q of F) { const L = q[0] ? td : tw, D = (q[0] ? tw : td) / 2 + 0.02; const P = (u, v) => [x + q[0] * D - q[1] * u, v, z + q[1] * D + q[0] * u]; s.quad(P(-L / 2, H - cap), P(-L / 2, H), P(L / 2, H), P(L / 2, H - cap), LIME); }
  parapet(s, x, H, z, tw, td, LIME, 0.6, 0.25); for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(x + a * (tw / 2 - 0.15), H + 0.6, z + b * (td / 2 - 0.15), 0.32, 0.5, 0.32, LIME, 0.1);
  s.box(x + w * 0.1, H, z - d * 0.1, tw * 0.42, 1.7, td * 0.42, LIME, 0.04);
  for (const q of F) { const L = q[0] ? d : w; for (let f = 1; f < floors; f++) for (const u of w > 4.5 ? [-0.3, 0, 0.3] : [-0.24, 0.24]) if (rnd() < 0.86) { const y = f * 2.55 + 0.35, D = at(y, q[0] ? w : d); hole(s, x + q[0] * D - q[1] * u * L, y, z + q[1] * D + q[0] * u * L, 0.42, 0.95, q, 0.3 + 0.6 * rnd(), LIME); } }
  hole(s, x + w * 0.1, 0, z + d / 2, 1, 2, F[0], 0.5, [0.30, 0.19, 0.11]);
}
const tall = (k) => {
  const s = new Shape(M);
  if (k === 0) high(s, 0, 0, 4.6, 4.4, 3);
  if (k === 1) high(s, 0, 0, 5, 5, 5);
  if (k === 2) { high(s, -1.4, -0.4, 4.2, 4.2, 4); high(s, 2.3, 0.6, 3.4, 3.6, 2); }
  if (k === 3) { s.box(0, -3, 0, 6, 5.6, 6, LIME, 0.06); parapet(s, 0, 2.6, 0, 5.8, 5.8, LIME, 0.5); s.turned(0, 0, [[2.1, 2.6], [2.1, 3.4], [2.2, 3.9], [2, 4.9], [1.3, 5.8], [0.4, 6.3], [0.001, 6.4]], LIME, 14); s.turned(0, 0, [[0.06, 6.3], [0.06, 7.4]], [0.6, 0.42, 0.1], 4); hole(s, 0, 0, 2.96, 1.2, 2, F[0], 0.8); }
  if (k === 4) { const B = [0.56, 0.38, 0.24], p = []; for (let i = 0; i <= 12; i++) p.push([1.35 - i * 0.045, i * 1.15]); s.turned(0, 0, [[1.4, -3], ...p], [B, B, LIME], 10); s.turned(0, 0, [[0.85, 13.8], [1.35, 14.3], [1.35, 14.9], [1.1, 14.9]], LIME, 10); s.turned(0, 0, [[0.62, 13.8], [0.62, 16.4], [0.75, 16.5], [0.55, 17.4], [0.001, 18.2]], LIME, 9); for (let i = 0; i < 4; i++) hole(s, F[i][0] * 0.63, 14.9, F[i][1] * 0.63, 0.4, 1.1, F[i], 1); }
  return s.build();
};

// felt tents that stay, timber and turquoise tile
function yurt(s, x, z, r, face = 0) {
  const W = [0.80, 0.76, 0.69], R = [0.52, 0.10, 0.07]; s.turned(x, z, [[r, -1], [r, 1.5], [r + 0.03, 1.5], [r + 0.03, 1.72]], [W, W, R], 14); s.turned(x, z, [[r + 0.08, 1.72], [r * 0.62, 2.55], [r * 0.26, 2.95]], [W.map((v) => v * 1.06), W], 14); s.turned(x, z, [[r * 0.27, 2.9], [r * 0.27, 3.08], [r * 0.2, 3.12]], WOOD, 10);
  for (let i = 0; i < 7; i++) { const a = i * 0.8976 + 0.2; s.tube([[x + Math.cos(a) * (r + 0.05), 1.7, z + Math.sin(a) * (r + 0.05), 0.03], [x + Math.cos(a) * r * 0.28, 2.98, z + Math.sin(a) * r * 0.28, 0.03]], R, 3); }
  const [dx, dz] = F[face]; s.box(x + dx * (r - 0.1), 0, z + dz * (r - 0.1), dx ? 0.4 : 1.25, 1.75, dx ? 1.25 : 0.4, [0.06, 0.24, 0.42]); hole(s, x + dx * (r + 0.1), 0.05, z + dz * (r + 0.1), 0.8, 1.45, F[face], 0.8, [0.62, 0.36, 0.05]);
}
const felt = (k) => {
  const s = new Shape(M), blue = [0.03, 0.33, 0.40], clay = [0.60, 0.46, 0.33];
  if (k === 0) yurt(s, 0, 0, 2.5);
  if (k === 1) { yurt(s, -1.2, 0, 2.7); yurt(s, 3, 1, 1.7, 1); for (let i = 0; i < 9; i++) s.tube([[-3 + i * 0.8, 0, 4, 0.05], [-3 + i * 0.8, 1.1, 4, 0.05]], WOOD, 3); s.tube([[-3.2, 0.9, 4, 0.05], [3.8, 0.9, 4, 0.05]], WOOD, 3); }
  if (k === 2) { room(s, 0, 0, 0, 6.2, 2.7, 4.4, clay); for (let i = 0; i < 5; i++) s.ball(-1.8 + i * 0.9, 2.9, -0.4, 0.75, 0.55, 1.4, [0.52, 0.40, 0.14], 6, 3); for (let i = -2; i <= 2; i++) s.tube([[i * 1.3, 0, 3.4, 0.08], [i * 1.3, 2.4, 3.4, 0.07]], WOOD, 4); s.box(0, 2.4, 2.8, 6.2, 0.14, 1.6, [0.40, 0.28, 0.16]); }
  if (k === 3) { s.box(0, -3, 0, 5.4, 6.4, 5.4, clay, 0.05); s.box(0, 0, 2.7, 3.6, 5.2, 0.8, clay, 0.03); s.box(0, 5.2, 2.7, 3.7, 0.4, 0.9, blue); hole(s, 0, 0, 3.1, 1.9, 3.6, F[0], 0.8, blue); s.turned(0, 0, [[2, 3.4], [2, 4.6], [2.25, 5.1], [2.2, 6], [1.7, 7.1], [0.8, 8.1], [0.001, 8.8]], [clay, blue, blue, blue, blue, blue], 14); s.turned(0, 0, [[0.05, 8.7], [0.05, 9.7]], [0.7, 0.5, 0.12], 4); }
  if (k === 4) { // a cairn hung with streamers
    let y = -0.4; for (let i = 0; i < 6; i++) { s.ball(0, y + 0.4, 0, 2.3 - i * 0.33, 0.42, 2.1 - i * 0.3, vary([0.36, 0.32, 0.29], 0.3), 9, 3); y += 0.5; } s.tube([[0, y, 0, 0.1], [0, y + 6, 0, 0.05]], WOOD, 5);
    for (let i = 0; i < 7; i++) { const a = i * 0.8976, X = Math.cos(a) * 4.2, Z = Math.sin(a) * 4.2, c = [[0.05, 0.22, 0.55], [0.8, 0.77, 0.7], [0.6, 0.08, 0.08], [0.75, 0.48, 0.06]][i % 4]; s.tag = [0, 0]; s.tube([[0, y + 5.6, 0, 0.02], [X, 0.1, Z, 0.02]], WOOD, 3); for (let j = 1; j < 7; j++) { const q = j / 7, px = X * q, py = y + 5.6 + (0.1 - y - 5.6) * q, pz = Z * q; s.tag = [7, 0.5]; s.tri([px, py, pz], [px + X * 0.07, py - 0.42, pz + Z * 0.07], [px + X * 0.03, py - 1, pz + Z * 0.03], c); } } }
  return s.build();
};

export const HOUSE = { home: mud, reg: black, seif: tall, stars: felt };
