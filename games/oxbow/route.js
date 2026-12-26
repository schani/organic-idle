// Cheapest way across the sheet on a half-resolution grid.
import { NX, NY, CELL, MX, MY } from './valley.js';

export const CX = NX / 2, CY = NY / 2, SPAN = 2 * CELL;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const coarse = (x, y) => clamp((y / SPAN) | 0, 0, CY - 1) * CX + clamp((x / SPAN) | 0, 0, CX - 1);
const cost = new Float32Array(CX * CY), from = new Int32Array(CX * CY);

// step: price of entering each cell; done(c) says whether to stop there. Returns the end cell and the points on the way.
export function route(step, src, done) {
  cost.fill(1e9); from.fill(-1);
  cost[src] = 0;
  const heap = heapOf(cost);
  let end = -1;
  heap.push(src);
  while (heap.size()) {
    const c = heap.pop(), cx = c % CX, cy = (c / CX) | 0;
    if (done(c, cx)) { end = c; break; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= CX || ny >= CY) continue;
      const e = ny * CX + nx, v = cost[c] + step[e] * (dx && dy ? 1.414 : 1);
      if (v < cost[e]) { cost[e] = v; from[e] = c; heap.push(e); }
    }
  }
  if (end < 0) return null;
  const pts = [];
  for (let c = end; c >= 0 && c !== src; c = from[c]) pts.push([((c % CX) + 0.5) * SPAN, (((c / CX) | 0) + 0.5) * SPAN]);
  return { end, pts: pts.reverse() };
}

// Chaikin, then even spacing.
export function round(line, gap, passes = 3) {
  for (let k = 0; k < passes; k++) {
    const o = [line[0]];
    for (let q = 0; q < line.length - 1; q++) { const [a, b] = line[q], [c, d] = line[q + 1]; o.push([a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]); }
    o.push(line.at(-1)); line = o;
  }
  const even = [];
  let carry = 0;
  for (let q = 1; q < line.length; q++) {
    const [a, b] = line[q - 1], [c, d] = line[q], l = Math.hypot(c - a, d - b);
    while (carry + gap <= l) { carry += gap; even.push([a + ((c - a) * carry) / l, b + ((d - b) * carry) / l]); }
    carry -= l;
  }
  return even.slice(0, -1);
}

function heapOf(key) { // binary heap of cell indices; stale entries allowed
  const h = [], k = [];
  return {
    size: () => h.length,
    push(c) { let i = h.length; const v = key[c]; h.push(c); k.push(v); while (i) { const p = (i - 1) >> 1; if (k[p] <= v) break; h[i] = h[p]; k[i] = k[p]; i = p; } h[i] = c; k[i] = v; },
    pop() {
      const top = h[0], c = h.pop(), v = k.pop(), n = h.length;
      if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && k[q + 1] < k[q]) q++; if (k[q] >= v) break; h[i] = h[q]; k[i] = k[q]; i = q; } h[i] = c; k[i] = v; }
      return top;
    },
  };
}
