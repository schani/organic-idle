// How a motif looks on other looms: stretched along a bound warp, or worked small in two yarns.
import { tile, painter, gene, set } from './motif.js';

const mod = (a, n) => ((a % n) + n) % n;

/** Bound silk: few, tall shapes. The binder ties a dozen threads at once, so everything is coarse across and long. */
export function silkTile(g) {
  const q = g.slice();
  set(q, 'rx', 7 + (gene(g, 'rx') % 7)); set(q, 'ry', 7 + (gene(g, 'ry') % 8));
  set(q, 'alt', 1 + (gene(g, 'alt') > 1)); set(q, 'msize', 3); set(q, 'filler', gene(g, 'filler') > 3 ? 6 : 0);
  set(q, 'gap', 3 + (gene(g, 'gap') % 5)); set(q, 'layout', [1, 3, 1, 0, 1][gene(g, 'layout')]); set(q, 'hook', gene(g, 'hook') % 3);
  const t = tile(q), X = 2, Y = 3, big = painter(t.w * X, t.h * Y);
  for (let y = 0; y < big.h; y++) for (let x = 0; x < big.w; x++) big.px[y * big.w + x] = t.px[Math.floor(y / Y) * t.w + Math.floor(x / X)];
  return big;
}

const TURNS = [4, 6, 8, 10, 12, 16, 20, 24, 30, 40]; // repeats that come out even round the tube
const even = (w) => TURNS.find((n) => n >= w) ?? 40;
export const FLOAT = 7; // stitches a strand may pass behind before it has to be caught
const DEVICES = {
  anchor: ['....X....', '...X.X...', '....X....', '..XXXXX..', '....X....', 'X...X...X', 'XX..X..XX', '.XXXXXXX.', '...XXX...'],
  heart: ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXX.X.XXX', '.XXX.XXX.', '..XXXXX..', '...XXX...', '....X....'],
  snow: ['.....X.....', '..X.XXX.X..', '...X.X.X...', '.X.XXXXX.X.', 'XXX.X.X.XXX', '.XXX.X.XXX.', 'XXX.X.X.XXX', '.X.XXXXX.X.', '...X.X.X...', '..X.XXX.X..', '.....X.....'],
  tree: ['.....X.....', '....XXX....', '...X.X.X...', '....XXX....', '..XX.X.XX..', '....XXX....', '.XXX.X.XXX.', '....XXX....', 'XXXX.X.XXXX', '.....X.....', '....XXX....'],
  cross: ['.X.', 'XXX', '.X.'], ex: ['X.X', '.X.', 'X.X'], dot: ['X'], box: ['XXX', 'X.X', 'XXX'], wee: ['..X..', '.X.X.', 'X.X.X', '.X.X.', '..X..'],
};
/** Which of the two yarns a stitch of the main device takes, or -1 outside it. */
const KNIT = [
  (r, p) => (x, y) => { const d = r - Math.abs(x) - Math.abs(y); return d < 0 ? -1 : [1, d % 2 ? 0 : 1, d === 1 ? 0 : 1, d % 3 ? 1 : 0][p]; },
  (r, p) => (x, y) => { const u = Math.abs(x), v = Math.abs(y), c = 2 * r - 2 - u - v, d = Math.min(r - u, r - v, c); return d < 0 ? -1 : [d === 1 ? 0 : 1, d === 1 || d === 2 ? 0 : 1, d % 2 ? 0 : 1, d ? (x + y) % 2 ? 0 : 1 : 1][p]; },
  (r, p) => (x, y) => { let u = Math.abs(x), v = Math.abs(y); if (v > u) [u, v] = [v, u]; const h = r >> 1; return v >= 1 && u - v >= 1 && u - v <= h && v <= h ? (p % 2 && u - v === 2 && v === 2 ? 0 : 1) : u + v === 0 ? 1 : u <= r && v <= r ? 0 : -1; },
  (r, p) => (x, y) => { const v = Math.abs(y), w = r - v + (v % 3 === 0 ? 2 : 0), u = Math.abs(x); return v > r || u > w ? -1 : u === 0 || (p % 2 && u === 2) ? 0 : 1; },
];
/** Stranded knitting: 0 is the ground yarn, 1 the figure. */
export function knitTile(g) {
  const kind = gene(g, 'kind'), p = gene(g, 'ring') % 4, r = 4 + (gene(g, 'rx') % 4), gap = gene(g, 'gap') % 4, fill = gene(g, 'filler');
  if (kind === 8) { // waves
    const w = even(8 + 2 * (gene(g, 'rx') % 5)), h = [6, 8, 10][gene(g, 'ry') % 3], t = painter(w, h), seq = [[1, 1, 0, 1, 0, 0], [1, 1, 1, 0, 0, 1, 0, 0], [1, 1, 0, 0, 1, 0, 1, 0, 1, 0]][gene(g, 'ry') % 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t.put(x, y, seq[mod(y - (p % 2 ? Math.min(x, w - x) : Math.min(x, w - x) >> 1), h)]);
    return t;
  }
  if (kind === 9) { // little checks and ladders
    const w = [4, 6, 8, 6][p], h = [4, 6, 8, 4][p], t = painter(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t.put(x, y, [x % 4 < 2 === y % 4 < 2, x % 6 === 0 || y % 6 === 0 || (x % 6 === 3 && y % 6 === 3), (x + y) % 8 < 2 || mod(x - y, 8) < 2, x % 6 < 3 ? y % 2 : 1 - (y % 2)][p] ? 1 : 0);
    return t;
  }
  const dev = kind === 4 ? DEVICES.anchor : kind === 5 ? DEVICES.heart : kind === 6 ? DEVICES.tree : kind === 7 ? DEVICES.snow : null;
  const R = dev ? dev.length >> 1 : kind === 2 ? 2 * (r >> 1) + 2 : r, W2 = dev ? dev[0].length >> 1 : R, brick = gene(g, 'layout') % 2 === 1;
  const tw = even(2 * W2 + 2 + gap + (gap % 2)), th = (2 * R + 2 + gap + (gap % 2)) * (brick ? 2 : 1), t = painter(tw, th);
  const put = (rows, cx, cy, over) => { const h = rows.length, w = rows[0].length; rows.forEach((l, j) => [...l].forEach((c, i) => { const x = cx + i - (w >> 1), y = cy + (h >> 1) - j; if (c === 'X') t.put(x, y, 1); else if (over) t.put(x, y, 0); })); };
  const main = (cx, cy) => {
    if (dev) return put(dev, cx, cy);
    const f = KNIT[kind](R, p);
    for (let y = -R - 2; y <= R + 2; y++) for (let x = -R - 2; x <= R + 2; x++) { const v = f(x, y); if (v >= 0) t.put(cx + x, cy + y, v); }
  };
  const wee = [DEVICES.cross, DEVICES.dot, DEVICES.ex, DEVICES.wee, DEVICES.box, DEVICES.cross, DEVICES.dot][fill];
  if (!brick) put(wee, tw >> 1, th >> 1); else if (tw > 12) { put(DEVICES.dot, tw >> 1, 0); put(DEVICES.dot, 0, th >> 1); }
  main(0, 0);
  if (brick) main(tw >> 1, th >> 1);
  // catch long strands, evenly about the middle of each device
  for (let y = 0; y < th; y++) for (const v of [0, 1]) for (let x = 0; x < tw; x++) {
    if (t.get(x, y) !== v || t.get(x - 1, y) === v) continue;
    let n = 1; while (n < tw && t.get(x + n, y) === v) n++;
    if (n > FLOAT) for (let k = (n >> 1) % 4; k < n; k += 4) if (k > 0 && k < n - 1 && (n % 2 || k !== n >> 1)) t.put(x + k, y, 1 - v);
  }
  return t;
}
/** Mean length of the strands behind the cloth: long ones pull the tube in. */
export function floats(t) {
  let changes = 0;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) changes += t.get(x, y) !== t.get(x + 1, y);
  return Math.min(8, (t.w * t.h) / Math.max(1, changes));
}
