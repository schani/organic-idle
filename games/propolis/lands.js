// The three grounds: shape of the nest, weather, flowers, and where the numbers differ from the hive at home.
import { FLORA } from './flora.js';

export const COLS = 62, ROWS = 38, W = COLS + 2, R = ROWS + 2, N = W * R;
export const HY = Math.sqrt(3) / 2, SPAN_X = COLS + 0.5, SPAN_Y = (ROWS - 1) * HY + 2 / Math.sqrt(3);
// neighbours counter-clockwise from the right, on even and odd rows
export const EV = [1, -W, -W - 1, -1, W - 1, W], OD = [1, -W + 1, -W, -1, W, W + 1];
export const PX = new Float32Array(N), PY = new Float32Array(N);
for (let c = 0; c < N; c++) { const r = (c / W) | 0; PX[c] = (c % W) - 1 + 0.5 * (r & 1) + 0.5; PY[c] = (r - 1) * HY + 1 / Math.sqrt(3); }

function geo(inside, DOORC) {
  const OPEN = new Uint8Array(N), NB = new Int16Array(N * 6), DOORD = new Float32Array(N);
  for (let c = 0; c < N; c++) { const r = (c / W) | 0, q = c % W; OPEN[c] = r > 0 && r < R - 1 && q > 0 && q < W - 1 && inside(PX[c], PY[c]) ? 1 : 0; }
  for (let c = 0; c < N; c++) {
    DOORD[c] = Math.hypot(PX[c] - PX[DOORC], PY[c] - PY[DOORC]);
    for (let k = 0; k < 6; k++) NB[c * 6 + k] = OPEN[c] ? c + (((c / W) | 0) & 1 ? OD : EV)[k] : c;
  }
  return { OPEN, NB, DOORD, DOORC };
}
const SILL = (R - 2) * W + (W >> 1), of = (land) => FLORA.map((f, i) => (f.land === land ? i : -1)).filter((i) => i >= 0);
const cl = (x) => Math.max(0, Math.min(1, x)), wave = (p, at) => Math.sin(2 * Math.PI * (p - at));

export const LANDS = {
  home: {
    geo: geo(() => true, SILL), flora: of('home'), k: {}, edge: true, // comb may hang from any side of the frame
    air: (p) => 11.6 + 12 * wave(p, 0.075), cloud: () => 0.42, shelter: 2,
    // the queen's nurses follow the length of the day; stores are kept back for winter
    light: (p) => (p < 0.5 || p > 0.94 ? 1 : p < 0.62 ? (0.62 - p) / 0.12 : 0), keep: (p) => 0.13 * cl((p - 0.3) / 0.15),
    swarms: (p) => p > 0.1 && p < 0.38, mates: (p) => p < 0.5, drones: (p) => p < 0.38, guard: (p) => 0.27 * cl((p - 0.12) / 0.25),
  },
  cliff: {
    geo: geo((x, y) => ((x - SPAN_X / 2) / 30.2) ** 2 + (y / (SPAN_Y + 0.4)) ** 2 < 1, SILL), flora: of('cliff'), edge: false,
    k: { roam: 9, apart: 2.1, hearth: 0.05, loss: 0.0052, nectar: 2.2, groom: 4, stray: 2, fert: 2.1, wary: 2 },
    air: (p) => 21 + 6 * wave(p, 0.02) - 3 * cl(1 - Math.abs(p - 0.42) / 0.14), cloud: (p) => 0.34 + 0.42 * cl(1.4 * (1 - Math.abs(p - 0.42) / 0.16)), shelter: 0,
    light: (p) => 1 - 0.55 * cl(1.5 * (1 - Math.abs(p - 0.42) / 0.14)), keep: (p) => 0.06 * cl((p - 0.15) / 0.1) * cl((0.55 - p) / 0.1),
    swarms: (p) => p < 0.24 || (p > 0.62 && p < 0.8), mates: () => true, drones: (p) => p < 0.3 || p > 0.6, guard: () => 0.28,
  },
  hollow: {
    geo: geo((x, y) => { const u = (x - SPAN_X / 2) / 31.4, v = (y - 16.2) / 16.4, a = Math.atan2(v, u); return (Math.abs(u) ** 2.7 + Math.abs(v) ** 2.7) ** (1 / 2.7) < 0.985 + 0.045 * Math.sin(5 * a + 1) + 0.03 * Math.sin(9 * a) || (Math.abs(x - SPAN_X / 2) < 2.2 && y > 26); }, SILL), flora: of('hollow'), k: {}, edge: true,
    air: (p) => 21.5 + 5.5 * wave(p, 0.6), cloud: (p) => 0.36 + 0.14 * wave(p, 0.62),
  },
};
