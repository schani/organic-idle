// Geodesic grid and terrain. Pure geometry: used by the sim for its cells and by the view for its finer mesh.
import { makeRng } from '../../shared/rng.js';

export function icosphere(levels) {
  const p = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]]
    .map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
  // Tip the solid so that no seam runs along the axis.
  const ca = Math.cos(0.41), sa = Math.sin(0.41), cb = Math.cos(0.23), sb = Math.sin(0.23);
  const pos = [];
  for (const [x, y, z] of v) { const y1 = y * ca - z * sa, z1 = y * sa + z * ca; pos.push(x * cb - y1 * sb, x * sb + y1 * cb, z1); }
  let f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let l = 0; l < levels; l++) {
    const mid = new Map(), out = [];
    const m = (a, b) => {
      const k = a < b ? a * 4194304 + b : b * 4194304 + a;
      let i = mid.get(k);
      if (i === undefined) {
        const x = pos[a * 3] + pos[b * 3], y = pos[a * 3 + 1] + pos[b * 3 + 1], z = pos[a * 3 + 2] + pos[b * 3 + 2], n = 1 / Math.sqrt(x * x + y * y + z * z);
        i = pos.length / 3; pos.push(x * n, y * n, z * n); mid.set(k, i);
      }
      return i;
    };
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i], b = f[i + 1], c = f[i + 2], ab = m(a, b), bc = m(b, c), ca2 = m(c, a);
      out.push(a, ab, ca2, b, bc, ab, c, ca2, bc, ab, bc, ca2);
    }
    f = out;
  }
  return { pos: Float32Array.from(pos), faces: Uint32Array.from(f), n: pos.length / 3 };
}

export function neighbours(n, faces) {
  const sets = Array.from({ length: n }, () => []);
  for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) sets[faces[i + k]].push(faces[i + (k + 1) % 3]);
  const out = new Int32Array(n * 6);
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) out[i * 6 + k] = sets[i][k % sets[i].length];
  return out;
}

export function noise3(seed) {
  const rng = makeRng(seed), P = new Uint8Array(512), perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = rng.int(i + 1); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  const g = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  const s = (t) => t * t * t * (t * (t * 6 - 15) + 10), L = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255, u = s(x), v = s(y), w = s(z);
    const A = P[xi] + yi, B = P[xi + 1] + yi, AA = P[A] + zi, AB = P[A + 1] + zi, BA = P[B] + zi, BB = P[B + 1] + zi;
    return L(L(L(g(P[AA], x, y, z), g(P[BA], x - 1, y, z), u), L(g(P[AB], x, y - 1, z), g(P[BB], x - 1, y - 1, z), u), v),
      L(L(g(P[AA + 1], x, y, z - 1), g(P[BA + 1], x - 1, y, z - 1), u), L(g(P[AB + 1], x, y - 1, z - 1), g(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
}

const LEVEL = 4;
let shared;
export function grid() {
  if (shared) return shared;
  const { pos, faces, n } = icosphere(LEVEL);
  const nb = neighbours(n, faces), lat = new Float32Array(n);
  for (let i = 0; i < n; i++) lat[i] = Math.asin(pos[i * 3 + 1]);
  // Trade winds and westerlies: each cell drinks from its most upwind neighbour.
  const up = new Int32Array(n), up2 = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], l = Math.hypot(x, z) || 1;
    const ex = z / l, ez = -x / l, nx = -y * x / l, ny = l, nz = -y * z / l; // east, north
    const e = -Math.cos(3 * lat[i]) * 1.2, m = 0.5 * Math.sin(6 * lat[i]) + 0.35 * Math.sin(3 * Math.atan2(x, z) + 4 * lat[i]);
    const wx = e * ex + m * nx, wy = m * ny, wz = e * ez + m * nz;
    const rank = [0, 1, 2, 3, 4, 5].map((k) => { const j = nb[i * 6 + k]; return [-(wx * (pos[j * 3] - x) + wy * (pos[j * 3 + 1] - y) + wz * (pos[j * 3 + 2] - z)), j]; }).sort((a, b) => b[0] - a[0]);
    up[i] = rank[0][1]; up2[i] = rank[1][1];
  }
  return (shared = { n, pos, faces, nb, lat, up, up2 });
}

export function terrain(seed, share = 0.48, pull = 0) {
  const { n, pos } = grid(), f = noise3(seed * 31 + 7), r = noise3(seed * 17 + 3), raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const wx = x + 0.35 * f(x * 1.7 + 9, y * 1.7, z * 1.7), wy = y + 0.35 * f(x * 1.7, y * 1.7 + 9, z * 1.7), wz = z + 0.35 * f(x * 1.7, y * 1.7, z * 1.7 + 9);
    let h = 0, a = 1, k = 1.45;
    for (let o = 0; o < 4; o++) { h += a * f(wx * k + o * 5, wy * k, wz * k); a *= 0.5; k *= 2.05; }
    const ridge = 1 - Math.abs(r(wx * 1.9, wy * 1.9, wz * 1.9)) * 2.4;
    raw[i] = h + 0.34 * Math.max(0, ridge) ** 2 * Math.max(0, h + 0.35) + pull * Math.exp(-(((z - 0.2) / 0.4) ** 2));
  }
  const s = Float32Array.from(raw).sort(), sea = s[Math.floor(n * share)], top = s[n - 1] - sea, bot = sea - s[0];
  const elev = new Float32Array(n);
  for (let i = 0; i < n; i++) { const d = raw[i] - sea; elev[i] = d > 0 ? 0.03 + 0.97 * (d / top) ** 1.35 : -0.03 - 0.97 * (-d / bot) ** 0.9; }
  return elev;
}

// A world with no rock above water: only deeps and less deep.
export function seabed(seed) {
  const { n, pos } = grid(), f = noise3(seed * 31 + 7), elev = new Float32Array(n);
  for (let i = 0; i < n; i++) elev[i] = -0.5 + 0.12 * f(pos[i * 3] * 2.2, pos[i * 3 + 1] * 2.2, pos[i * 3 + 2] * 2.2);
  return elev;
}
