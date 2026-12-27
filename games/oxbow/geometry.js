// Curves into triangles. All in map units; line weights are resolved in the shaders.
import { W } from './river.js';
import { MX, MY, fbm, noise } from './valley.js';

// Course strip: x, y, nx, ny, side, arc, bend, width
export const COURSE = [4, 4], CHANNEL = [4, 4, 4, 4]; // a channel: the same twice, for the start and the end of a year
const SUB = 3, REACH = 2.3;
let work = new Float32Array(1 << 17);
const px = new Float64Array(20000), py = new Float64Array(20000), sm = new Float64Array(20000);

// taper: map units over which the ends close; wide(i): width at a node; at: floats already in the buffer, to go on from.
export function course(n, xs, ys, { taper = 0, reach = REACH, swell = 0.28, wide = null, at = 0 } = {}) {
  if (n < 3) return { data: work, floats: at };
  let m = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = Math.max(0, i - 1), d = Math.min(n - 1, i + 2);
    for (let k = 0; k < SUB; k++) {
      const f = k / SUB, f2 = f * f, f3 = f2 * f, w0 = (-f + 2 * f2 - f3) / 2, w1 = (2 - 5 * f2 + 3 * f3) / 2, w2 = (f + 4 * f2 - 3 * f3) / 2, w3 = (f3 - f2) / 2;
      px[m] = w0 * xs(a) + w1 * xs(i) + w2 * xs(i + 1) + w3 * xs(d); py[m++] = w0 * ys(a) + w1 * ys(i) + w2 * ys(i + 1) + w3 * ys(d);
    }
  }
  px[m] = xs(n - 1); py[m++] = ys(n - 1);
  if (work.length < at + m * 16 + 16) { const b = new Float32Array((at + m * 16 + 16) * 2); b.set(work.subarray(0, at)); work = b; }
  // signed bend, W / radius, smoothed along the course
  let s = 0;
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 3), b = Math.min(m - 1, i + 3);
    const ax = px[i] - px[a], ay = py[i] - py[a], bx = px[b] - px[i], by = py[b] - py[i], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    sm[i] = la && lb ? (2 * W * Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / (la + lb) : 0;
  }
  for (let pass = 0; pass < 2; pass++) { let r = 0; for (let i = 0; i < m; i++) { r += (sm[i] - r) * 0.22; sm[i] = r; } r = 0; for (let i = m - 1; i >= 0; i--) { r += (sm[i] - r) * 0.22; sm[i] = r; } }
  let total = 0;
  for (let i = 1; i < m; i++) total += Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
  let o = at ? at + 16 : 0;
  const first = o;
  for (let i = 0; i < m; i++) {
    if (i) s += Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
    let tx = px[b] - px[a], ty = py[b] - py[a];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    let hw = (wide ? wide(Math.min(n - 1, i / SUB)) : W) * 0.5 * (0.94 + swell * Math.min(1, Math.abs(sm[i]) * 1.6));
    if (taper) { const e = Math.min(1, Math.min(s, total - s) / taper); hw *= Math.sqrt(Math.max(0, e * (2 - e))); }
    for (let side = -1; side <= 1; side += 2) {
      work[o++] = px[i]; work[o++] = py[i]; work[o++] = -ty; work[o++] = tx; work[o++] = side * reach; work[o++] = s; work[o++] = sm[i]; work[o++] = hw;
    }
  }
  if (at) { work.copyWithin(at, at - 8, at); work.copyWithin(at + 8, first, first + 8); } // an empty triangle between strips
  return { data: work, floats: o, length: total };
}

// Plain strokes as triangles: x, y, nx, ny, side, half-width, ink, weight. ink: 0 black, 1 blue, 2 brown.
export const STROKE = [4, 4];
export function strokes() {
  let a = new Float32Array(1 << 14), n = 0;
  const v = (x, y, nx, ny, side, w, ink, k) => { if (n + 8 > a.length) { const b = new Float32Array(a.length * 2); b.set(a); a = b; } a[n++] = x; a[n++] = y; a[n++] = nx; a[n++] = ny; a[n++] = side; a[n++] = w; a[n++] = ink; a[n++] = k; };
  return {
    // pts: flat [x, y, ...]; width(f) at fraction f along
    line(pts, width, ink = 0, k = 1) {
      const m = pts.length / 2, w = typeof width === 'function' ? width : () => width;
      let p = null;
      for (let i = 0; i < m; i++) {
        const i0 = Math.max(0, i - 1) * 2, i1 = Math.min(m - 1, i + 1) * 2, tx = pts[i1] - pts[i0], ty = pts[i1 + 1] - pts[i0 + 1], l = Math.hypot(tx, ty) || 1;
        const q = [pts[i * 2], pts[i * 2 + 1], -ty / l, tx / l, w(i / (m - 1))];
        if (p) { const A = (r, s) => v(r[0], r[1], r[2], r[3], s, r[4], ink, k); A(p, -1); A(p, 1); A(q, -1); A(q, -1); A(p, 1); A(q, 1); }
        p = q;
      }
    },
    get data() { return a; }, get floats() { return n; }, reset() { n = 0; },
  };
}

// Lehmann hachures: short strokes down the slope of an invented upland, heavier where it is steep.
export function bluffs(valley, seed) {
  const s = (seed & 0xffff) + 300, st = strokes();
  const h = (x, y) => {
    const d = Math.max(valley.top(x) - y, y - valley.bottom(x)); // how far into the high ground
    if (d <= 0) return 0;
    const ravine = Math.abs(fbm(x / 95, y / 95, s) - 0.5) * 2;
    return 30 * (1 - Math.exp(-d / 13)) + 44 * Math.min(1, d / 90) * ravine + 16 * noise(x / 40, y / 40, s + 5) * Math.min(1, d / 40);
  };
  const grad = (x, y) => [(h(x + 2, y) - h(x - 2, y)) / 4, (h(x, y + 2) - h(x, y - 2)) / 4];
  const step = 5.2;
  let k = 0;
  for (let y = -40; y < MY + 40; y += step) for (let x = -40; x < MX + 40; x += step) {
    const jx = x + (noise(k * 7.3, 1.5, s) - 0.5) * step * 1.1, jy = y + (noise(k++ * 5.1, 8.5, s) - 0.5) * step * 1.1;
    const d = Math.max(valley.top(jx) - jy, jy - valley.bottom(jx));
    if (d < 1) continue;
    const [gx, gy] = grad(jx, jy), g = Math.hypot(gx, gy);
    if (g < 0.24) continue;
    const pts = [jx, jy], len = 5 + Math.min(10, g * 8);
    let cx = jx, cy = jy;
    for (let q = 0; q < 3; q++) {
      const [ux, uy] = grad(cx, cy), l = Math.hypot(ux, uy) || 1;
      cx -= (ux / l) * len / 3; cy -= (uy / l) * len / 3;
      pts.push(cx, cy);
    }
    const w = Math.min(0.95, 0.16 + 0.62 * (g - 0.24));
    st.line(pts, (f) => w * (1 - 0.85 * f), 2, 0.9);
  }
  return st;
}

export function grid(valley) { // township lines
  const st = strokes(), P = 200;
  for (let x = 100; x < MX; x += P) st.line([x, 0, x + 6, MY], 0.28, 0, 0.3);
  for (let y = 100; y < MY; y += P) st.line([0, y + 4, MX, y - 4], 0.28, 0, 0.3);
  return st;
}
