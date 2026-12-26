// A river in several threads. Each is a whole course and carries a share of the water; where two run together
// the smaller lies in the larger one's bed.
import { makeRiver, DS, bytes, unbytes } from './river.js';
import { MX, MY, CELL, NX, NY, NC } from './valley.js';

const ROOM = 900, MOST = 16;
export const YEARS = 3;                     // years to a step: threads move slowly and there are many
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const cellOf = (x, y) => clamp((y / CELL) | 0, 0, NY - 1) * NX + clamp((x / CELL) | 0, 0, NX - 1);

export function makeThreads({ girth, rate, stiff }) {
  const gx = new Float64Array(ROOM * MOST), gy = new Float64Array(ROOM * MOST), gq = new Float64Array(ROOM * MOST), gw = new Float64Array(ROOM * MOST);
  const own = new Int32Array(ROOM * MOST), seen = new Int32Array(ROOM * MOST), link = new Int32Array(ROOM * MOST), head = new Int32Array(NC);
  const N = {
    list: [], m: 0, gx, gy, gq, gw, moved: 0,

    add(xs, ys, q, id, born) {
      const r = makeRiver(ROOM, Float32Array);
      r.set(xs, ys);
      const t = { id, q, born, r, held: new Uint8Array(ROOM), at: new Int32Array(ROOM), free: r.n, len: 0, w: girth(q) };
      N.list.push(t);
      return t;
    },
    drop(t) { N.list.splice(N.list.indexOf(t), 1); },

    // Larger threads first: whatever then comes within their banks is theirs to carry.
    bind(pull = 0.65) {
      head.fill(-1);
      let m = 0;
      N.list.sort((a, b) => b.q - a.q || a.id - b.id);
      for (const t of N.list) {
        const { x, y } = t.r, n = t.r.n, w = girth(t.q), from = m;
        t.free = 0; t.len = 0; t.w = w;
        for (let i = 0; i < n; i++) {
          const cx = clamp((x[i] / CELL) | 0, 0, NX - 1), cy = clamp((y[i] / CELL) | 0, 0, NY - 1);
          let h = -1, bd = Infinity;
          for (let v = Math.max(0, cy - 1); v <= Math.min(NY - 1, cy + 1); v++) for (let u = Math.max(0, cx - 1); u <= Math.min(NX - 1, cx + 1); u++) for (let k = head[v * NX + u]; k >= 0; k = link[k]) {
            const d = (gx[k] - x[i]) ** 2 + (gy[k] - y[i]) ** 2, reach = 0.6 * (w + gw[k]);
            if (d < reach * reach && d < bd) { bd = d; h = k; }
          }
          if (h >= 0) {
            t.held[i] = 1; t.at[i] = h;
            if (seen[h] !== t.id) { seen[h] = t.id; gq[h] += t.q; }
            x[i] += (gx[h] - x[i]) * pull; y[i] += (gy[h] - y[i]) * pull;
          } else {
            t.held[i] = 0; t.at[i] = m;
            gx[m] = x[i]; gy[m] = y[i]; gq[m] = t.q; gw[m] = w; own[m] = i; seen[m] = t.id; m++;
            t.free++;
          }
        }
        t.len = t.free * DS;
        for (let k = from; k < m; k++) { const c = cellOf(gx[k], gy[k]); link[k] = head[c]; head[c] = k; }
      }
      // a guest's nodes do not fall one to one on the host's: close the gaps
      for (let pass = 0; pass < 2; pass++) for (let k = 1; k < m - 1; k++) { const v = Math.min(near(k, -1), near(k, 1)); if (v > gq[k]) gq[k] = v; }
      N.m = m;
    },

    // The same reckoning without moving anything: what is on the ground now, and what a reopened sheet would find.
    look() {
      const was = N.list.map(({ held, free, len, w }) => ({ held: held.slice(), free, len, w })), order = N.list.slice();
      N.bind(0);
      order.forEach((t, i) => Object.assign(t, was[i]));
      N.list = order;
    },

    step(give, push) {
      let moved = 0, n = 0;
      for (const t of N.list) { t.r.step(give, true, { w: Math.max(6, t.w), rate: rate * YEARS, stiff: stiff * YEARS, wane: 0.99 ** YEARS, held: t.held, push }); moved += t.r.moved * t.r.n; n += t.r.n; }
      N.moved = moved / Math.max(1, n) / YEARS;
    },

    // A thread that bends back on itself takes the short way.
    necks(cut) {
      for (const t of N.list) for (let g = 0, k; g < 6 && (k = t.r.neck(Math.max(11, 1.2 * t.w), 5)); g++) { cut(t, k[0], k[1]); t.r.splice(k[0], k[1], [], 0.6); t.held.fill(0, k[0], t.r.n); }
    },

    // Loose ground does not hold a bend: past `most` times the straight way, the water crosses the bar.
    chutes(cut, most, turn, span = 44) {
      for (const t of N.list) {
        const { r } = t, i = 4 + ((t.id * 7919 + turn * 13) % Math.max(1, r.n - 14));
        let best = null;
        for (let j = i + 8; j < Math.min(r.n - 4, i + span); j++) { const d = Math.hypot(r.x[j] - r.x[i], r.y[j] - r.y[i]), q = ((j - i) * DS) / d; if (q > most && (!best || q > best.q)) best = { j, q }; }
        if (!best) continue;
        const { x, y } = r, j = best.j, d = Math.hypot(x[j] - x[i], y[j] - y[i]), n = Math.max(1, Math.round(d / DS)), pts = [];
        for (let k = 1; k < n; k++) pts.push([x[i] + ((x[j] - x[i]) * k) / n, y[i] + ((y[j] - y[i]) * k) / n]);
        cut(t, i, j); r.splice(i, j, pts, 0.4); t.held.fill(0, i, r.n);
      }
    },

    // Reaches a thread has to itself: [first, last] node pairs.
    reaches(t, least = 6) {
      const out = [];
      let a = -1;
      for (let i = 0; i <= t.r.n; i++) {
        const free = i < t.r.n && !t.held[i];
        if (free && a < 0) a = i;
        if (!free && a >= 0) { if (i - a >= least) out.push([a, i - 1]); a = -1; }
      }
      return out;
    },

    nearest(x, y) {
      let b = null, bd = Infinity;
      for (const t of N.list) for (let i = 0; i < t.r.n; i++) { const d = (t.r.x[i] - x) ** 2 + (t.r.y[i] - y) ** 2; if (d < bd) { bd = d; b = { t, i }; } }
      return b && { ...b, d: Math.sqrt(bd), x: b.t.r.x[b.i], y: b.t.r.y[b.i], q: gq[b.t.at[b.i]] ?? b.t.q };
    },
    get length() { let l = 0; for (const t of N.list) l += t.len; return l; },

    dump: (rough) => ({ moved: N.moved, list: N.list.map(({ at, held, r, ...o }) => ({ ...o, r: r.dump(rough), held: bytes(held.slice(0, r.n)) })) }),
    load({ moved, list }) {
      N.list = []; N.moved = moved;
      for (const o of list) { const r = makeRiver(ROOM, Float32Array); r.load(o.r); const held = new Uint8Array(ROOM); held.set(unbytes(o.held)); N.list.push({ ...o, r, held, at: new Int32Array(ROOM) }); }
      N.look();
    },
  };
  const near = (k, d) => (own[k + d] === own[k] + d ? gq[k + d] : gq[k]);
  return N;
}
