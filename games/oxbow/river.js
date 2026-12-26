// The centreline: migration by upstream-weighted curvature (Howard & Knutson 1984), regridding, neck search.
export const W = 13;      // channel width, map units
export const DS = 9;      // node spacing
export const X0 = -330, X1 = 1930; // the river is simulated beyond the sheet so bends arrive fully grown
const LAG = 1.6;          // how far a bend is felt downstream, in widths
const RATE = 4.6;
const STIFF = 0.05;

const KEYS = ['x', 'y', 'ox', 'oy', 'k'];
export function makeRiver(CAP = 6000, Real = Float64Array) {
  const buffers = () => Object.fromEntries(KEYS.map((k) => [k, new Real(CAP)]));
  let a = buffers(), b = buffers();
  const len = new Float64Array(CAP), v = new Float64Array(CAP), d = new Float64Array(CAP), nx = new Float64Array(CAP), ny = new Float64Array(CAP);
  const HX = 120, HY = 64, HC = 20;
  const head = new Int32Array(HX * HY), link = new Int32Array(CAP);
  const r = {
    n: 0, length: 0, moved: 0, grew: 0,
    get x() { return a.x; }, get y() { return a.y; }, get ox() { return a.ox; }, get oy() { return a.oy; }, get k() { return a.k; },

    set(xs, ys) {
      r.n = xs.length;
      for (let i = 0; i < r.n; i++) { a.x[i] = a.ox[i] = xs[i]; a.y[i] = a.oy[i] = ys[i]; a.k[i] = 0; }
      r.regrid();
    },

    // erode(x, y) is the give of the ground at a point; 0 is rock.
    // For one thread of several: w its width, held[i] where it runs in another's bed, push(x, y, nx, ny) a sideways lean.
    step(erode, curvature, { w = W, rate = RATE, stiff = STIFF, wane = 0.99, held = null, push = null } = {}) {
      const { x, y, ox, oy, k } = a, n = r.n;
      let total = 0;
      for (let i = 0; i < n - 1; i++) { ox[i] = x[i]; oy[i] = y[i]; const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i]; total += len[i] = Math.sqrt(dx * dx + dy * dy); }
      ox[n - 1] = x[n - 1]; oy[n - 1] = y[n - 1];
      const slope = Math.pow((X1 - X0) / total, 0.75);
      const lag = LAG * w;
      let up = 0, moved = 0;
      for (let i = 1; i < n - 1; i++) {
        const ax = x[i] - x[i - 1], ay = y[i] - y[i - 1], bx = x[i + 1] - x[i], by = y[i + 1] - y[i];
        const c = (2 * w * Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / (len[i - 1] + len[i]);
        const r0 = c / (1 + (c / 0.62) ** 2);
        const q = len[i - 1] / lag, e = 1 / (1 + q + q * q / 2);
        up = up * e + r0 * (1 - e);
        v[i] = 2.5 * up - r0;
      }
      for (let i = 3; i < n - 3; i++) {
        let tx = ox[i + 1] - ox[i - 1], ty = oy[i + 1] - oy[i - 1];
        const l = Math.sqrt(tx * tx + ty * ty) || 1, side = v[i] > 0 ? w * 0.8 : -w * 0.8;
        tx /= l; ty /= l;
        nx[i] = ty; ny[i] = -tx;
        d[i] = held?.[i] ? 0 : curvature ? rate * slope * (1 + k[i]) * erode(ox[i] + ty * side, oy[i] - tx * side) * v[i] : 0;
        if (push && !held[i]) d[i] += push(ox[i], oy[i], ty, -tx);
        k[i] *= wane;
      }
      d[0] = d[1] = d[2] = d[n - 1] = d[n - 2] = d[n - 3] = 0;
      for (let i = 3; i < n - 3; i++) {
        // a reach gives way together, and a little stiffness keeps kinks from ringing
        const e = i > 4 && i < n - 5 ? (d[i - 2] + 2 * d[i - 1] + 3 * d[i] + 2 * d[i + 1] + d[i + 2]) / 9 : d[i];
        moved += Math.abs(e);
        x[i] += nx[i] * e + stiff * (ox[i - 1] + ox[i + 1] - 2 * ox[i]);
        y[i] += ny[i] * e + stiff * (oy[i - 1] + oy[i + 1] - 2 * oy[i]);
      }
      r.moved = moved / n;
      r.regrid();
      r.grew = r.length - total;
    },

    regrid() {
      const n = r.n, { x, y, ox, oy, k } = a, X = b.x, Y = b.y, OX = b.ox, OY = b.oy, K = b.k;
      let m = 1, total = 0;
      X[0] = x[0]; Y[0] = y[0]; OX[0] = ox[0]; OY[0] = oy[0]; K[0] = k[0];
      for (let i = 1; i < n; i++) {
        let px = X[m - 1], py = Y[m - 1], dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
        if (d2 < 0.36 * DS * DS && i < n - 1) continue;
        if (d2 > 2.1 * DS * DS && m < CAP - 4) {
          const d = Math.sqrt(d2), parts = Math.min(400, Math.ceil(d / (DS * 1.1))), f0 = m - 1;
          const bend = d < DS * 4 && i > 1 && i < n - 1; // Catmull-Rom sag, so new nodes land on the curve
          for (let q = 1; q < parts && m < CAP - 4; q++) {
            const f = q / parts, g = 1 - f;
            const w0 = bend ? (-f + 2 * f * f - f * f * f) / 2 : 0, w3 = bend ? (f * f * f - f * f) / 2 : 0;
            const w1 = bend ? (2 - 5 * f * f + 3 * f * f * f) / 2 : g, w2 = bend ? (f + 4 * f * f - 3 * f * f * f) / 2 : f;
            const h = bend ? i - 2 : i, j = bend ? i + 1 : i;
            X[m] = w0 * x[h] + w1 * X[f0] + w2 * x[i] + w3 * x[j]; Y[m] = w0 * y[h] + w1 * Y[f0] + w2 * y[i] + w3 * y[j];
            OX[m] = w0 * ox[h] + w1 * OX[f0] + w2 * ox[i] + w3 * ox[j]; OY[m] = w0 * oy[h] + w1 * OY[f0] + w2 * oy[i] + w3 * oy[j];
            K[m] = K[f0] * g + k[i] * f;
            total += Math.hypot(X[m] - X[m - 1], Y[m] - Y[m - 1]);
            m++;
          }
          px = X[m - 1]; py = Y[m - 1]; dx = x[i] - px; dy = y[i] - py; d2 = dx * dx + dy * dy;
        }
        X[m] = x[i]; Y[m] = y[i]; OX[m] = ox[i]; OY[m] = oy[i]; K[m] = k[i]; m++;
        total += Math.sqrt(d2);
      }
      [a, b] = [b, a];
      r.n = m; r.length = total;
    },

    // First pair of limbs closer than `gap` with at least `arc` nodes of river between them.
    neck(gap, arc, from = 0) {
      const { x, y } = a, n = r.n;
      head.fill(-1);
      const cell = (i) => {
        const cx = Math.max(1, Math.min(HX - 2, ((x[i] - X0) / HC) | 0)), cy = Math.max(1, Math.min(HY - 2, ((y[i] + 100) / HC) | 0));
        return cy * HX + cx;
      };
      const g2 = gap * gap;
      for (let j = from; j < n; j++) {
        const c = cell(j);
        let best = -1, bd = g2;
        for (let oy2 = -HX; oy2 <= HX; oy2 += HX) for (let o = -1; o <= 1; o++) {
          for (let i = head[c + oy2 + o]; i >= 0; i = link[i]) {
            if (j - i < arc) continue;
            const d = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2;
            if (d < bd) { bd = d; best = i; }
          }
        }
        if (best >= 0) return [best, j];
        link[j] = head[c]; head[c] = j;
      }
      return null;
    },

    // Drop nodes strictly between i and j, optionally run through pts instead. Returns the dropped course.
    splice(i, j, pts = [], kick = 1.4) {
      const lost = { x: Array.from(a.x.subarray(i, j + 1)), y: Array.from(a.y.subarray(i, j + 1)) };
      let m = 0;
      const add = (px, py, k) => { b.x[m] = b.ox[m] = px; b.y[m] = b.oy[m] = py; b.k[m] = k; m++; };
      for (let q = 0; q <= i; q++) add(a.x[q], a.y[q], a.k[q]);
      const cut = m;
      for (const [px, py] of pts) add(px, py, kick);
      for (let q = j; q < r.n; q++) add(a.x[q], a.y[q], a.k[q]);
      r.n = m;
      [a, b] = [b, a];
      for (let q = -22; q <= pts.length + 22; q++) if (a.k[cut + q] !== undefined && cut + q < m && cut + q >= 0) a.k[cut + q] = Math.max(a.k[cut + q], kick * (1 - Math.max(0, Math.abs(q - pts.length / 2) - pts.length / 2) / 24));
      // ease the joints
      for (let pass = 0; pass < 24; pass++) for (let q = Math.max(2, cut - 9); q < Math.min(m - 2, cut + pts.length + 9); q++) {
        if (q > cut + 9 && q < cut + pts.length - 9) continue;
        a.x[q] += 0.25 * (a.x[q - 1] + a.x[q + 1] - 2 * a.x[q]); a.y[q] += 0.25 * (a.y[q - 1] + a.y[q + 1] - 2 * a.y[q]);
      }
      for (let q = Math.max(0, cut - 10); q < Math.min(m, cut + pts.length + 10); q++) { a.ox[q] = a.x[q]; a.oy[q] = a.y[q]; }
      r.regrid();
      return lost;
    },

    grow(px, py) { if (r.n >= CAP - 4) return; const i = r.n++; a.x[i] = a.ox[i] = px; a.y[i] = a.oy[i] = py; a.k[i] = 0; r.length += Math.hypot(px - a.x[i - 1], py - a.y[i - 1]); },

    nearest(px, py) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < r.n; i++) { const d = (a.x[i] - px) ** 2 + (a.y[i] - py) ** 2; if (d < bd) { bd = d; bi = i; } }
      return { i: bi, d: Math.sqrt(bd) };
    },

    // rough: in single precision, for a sheet that is put away
    dump: (rough) => ({ n: r.n, moved: r.moved, grew: r.grew, length: r.length, ...(rough && { rough }), ...Object.fromEntries(['x', 'y', 'k'].map((k) => [k, bytes(rough ? new Uint8Array(Float32Array.from(a[k].subarray(0, r.n)).buffer) : new Uint8Array(a[k].buffer, 0, r.n * Real.BYTES_PER_ELEMENT))])) }),
    load(o) {
      r.n = o.n; r.moved = o.moved; r.grew = o.grew; r.length = o.length;
      for (const k of ['x', 'y', 'k']) o.rough ? a[k].set(new Float32Array(unbytes(o[k]).buffer)) : new Uint8Array(a[k].buffer).set(unbytes(o[k]));
      a.ox.set(a.x.subarray(0, r.n)); a.oy.set(a.y.subarray(0, r.n));
    },
  };
  return r;
}

export function bytes(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return btoa(s);
}
export function unbytes(str) {
  const s = atob(str), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
