// Draws trees: limbs and crown while they live, then the snag, the log and what grows on it.
import { YEAR, LEAFY, G, leafing, leafFall, inBloom, shapeOf } from './sim.js';
import { rgba, raw } from './press.js';
import { STAMPS } from './blocks.js';
import { leafInks, barkInks, mix, smooth, clamp01 } from './inks.js';

export const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const STAMP_OF = { matsu: 'pine', sugi: 'cedar', hinoki: 'cedar', kashi: 'oak', tsubaki: 'camellia', yanagi: 'willow', kaede: 'maple', sakura: 'oak', ume: 'oak' };
const WIDE = { pine: 2.7, cedar: 2.3, oak: 2.3, camellia: 2.1, willow: 2.5, maple: 2.9, blossom: 2.2, twig: 2.5 };
const BARKS = { matsu: 0, sugi: 1, hinoki: 1, sakura: 2, ume: 3, kaede: 3, kashi: 3, yanagi: 1, tsubaki: 3 };
const FILL = [1, 0.72, 0.5, 0.42];
const MOSS = [[58, 88, 44], [132, 156, 78]];
const LIFE = (p) => (p.top > 9 ? 240 : 90);
const RAMP = 6;

export function createTrees(brush) {
  const { stamp, beast, mist, limb, sx, sy, sr, quadXY } = brush;
  const X = new Float32Array(200), Y = new Float32Array(200), A = new Float32Array(200), main = new Int16Array(200), order = [];
  const stem = [];              // node indices from root to leader
  let lead = 0, upper = [];     // the leader, and the upper half of the stem

  function spine(p) {
    for (let i = 0; i < p.n; i++) main[i] = -1;
    for (let i = 1; i < p.n; i++) { const q = p.par[i]; if (q >= 0 && (main[q] < 0 || p.tips[i] > p.tips[main[q]])) main[q] = i; }
  }

  function tree(sc, T, L) {
    const p = T.p, g = p.g, n = p.n; if (!n) return;
    if (p.fall && sc.t - p.fellAt > 3.4) return log(sc, T, L);
    const r = T.row, S = L.U * L.rows[r].s, far = r === 0 && T.far, form = T.form, id = p.id ?? 1, ph = sc.ph, x0 = T.x, y0 = T.y, keep = T.keep;
    const flex = g[G.trop] < 0.27 ? 1.7 : 1, gust = sc.wind * (0.6 + 0.4 * Math.sin(sc.time * 0.7 + x0 * 0.004 / L.dpr)) + 0.05 * Math.sin(sc.time * 0.45 + id);
    let fall = 0; if (p.fall) { const u = clamp01((sc.t - p.fellAt) / 3.2); fall = p.fall * (u * u * 1.5 - 0.02 * Math.sin(u * 20) * (1 - u)); }
    const cf = Math.cos(fall), sf = Math.sin(fall); let topY = y0, left = x0, right = x0;
    for (let i = 0; i < n; i++) {
      const q = p.par[i], len = (keep ? keep[i] : p.len[i]) * S, rad = p.rad[i];
      const a = p.ang[i] + (p.dead ? 0 : gust * flex * 0.055 / (rad + 0.12) * (1 + 0.45 * Math.sin(sc.time * (1.3 + (id % 5) * 0.12) + i * 0.7 + id)));
      A[i] = a + fall; const dx = Math.sin(a) * len, dy = -Math.cos(a) * len;
      X[i] = (q < 0 ? x0 : X[q]) + dx * cf - dy * sf; Y[i] = (q < 0 ? y0 : Y[q]) + dx * sf + dy * cf;
      if (Y[i] < topY) topY = Y[i]; if (X[i] < left) left = X[i]; if (X[i] > right) right = X[i];
    }
    spine(p);
    const years = p.age && p.born !== undefined ? (sc.t - p.born) / YEAR : 12, stout = 1.12 + 0.5 * smooth(5, 22, years), since = p.dead ? sc.t - p.died : 0;
    const ever = g[G.hold] > 0.5, on = p.dead ? 0 : p.leaf ?? leafing(g, ph), off = leafFall(g), turn = ever ? 0 : smooth(off - 0.075, off, ph) * (ph < 0.95 ? 1 : 0), bloom = form === 'sakura' || form === 'ume' ? inBloom(g, ph) : 0, full = Math.max(on, bloom);
    const [ld, ll] = leafInks(form, g[G.hue], ph, turn, bloom > 0.35 ? 1 : 0, p.sick, ever);
    let [bd, bl] = barkInks(form);
    if (p.dead) { const k = 0.35 + 0.4 * smooth(0, 60, since); bd = mix(bd, [118, 114, 108], k); bl = mix(bl, [196, 190, 178], k); }
    if (p.char > 0.02) { const c = Math.min(1, p.char * 1.4); bd = mix(bd, [30, 28, 32], c); bl = mix(bl, [78, 72, 72], c); }
    const lamp = sc.lampAt(x0, y0 - S * 4, r), line = L.rows[r].line, cap = sc.cap(r), warm = lamp > 0.01;
    const bark0 = rgba(sc.dye(bd, r, lamp)), bark1 = rgba(sc.dye(bl, r, lamp), 0.35), barkM = raw(2, line, 0, BARKS[form]);

    if (!far && y0 < L.H) mist(x0 + S * 0.6, y0 + S * 0.35, Math.max(S * 2, (right - left) * 0.42), S * 0.75, sc.dye([44, 62, 52], r), 0.3 * (1 - 0.6 * sc.snow), 0);

    // crown
    const kind = bloom > 0.35 ? 'blossom' : STAMP_OF[form], cells = STAMPS[kind], twigs = STAMPS.twig, shape = shapeOf(g), cone = kind === 'cedar' && (shape === 'spire' || shape === 'columnar' || p.top > 16);
    const big = WIDE[kind] * S * (0.86 + 0.34 * g[G.leaf]) * (far ? 1.35 : 1), top = p.top || 1, cx = (left + right) / 2, half = Math.max(S, (right - left) / 2);
    const ink0 = [], ink1 = [];
    for (let k = 0; k < RAMP * 2; k++) { const back = k < RAMP, t = (k % RAMP) / (RAMP - 1), q = (back ? 0.62 : 0.86) + 0.2 * t; ink0.push(rgba(sc.dye([ld[0] * q, ld[1] * q, ld[2] * q], r))); ink1.push(rgba(sc.dye(mix(ld, ll, back ? 0.12 + 0.3 * t : 0.4 + 0.62 * t), r), 0.6)); }
    const shadeOf = (y, x) => clamp01((y0 - y) / Math.max(1, y0 - topY) * 1.35 - 0.38 + 0.2 * (cx - x) / half * sc.side);
    const tuft = (cell, x, y, hx, hy, rot, back) => {
      const t = shadeOf(y, x), k = (back ? 0 : RAMP) + Math.min(RAMP - 1, Math.floor(t * RAMP)); let c0 = ink0[k], c1 = ink1[k];
      if (warm) { const w = sc.lampAt(x, y, r); if (w > 0.02) { c0 = rgba(sc.dye(ld, r, w)); c1 = rgba(sc.dye(mix(ld, ll, 0.5 + 0.5 * t), r, w), 0.6); } }
      stamp(0, cell, x, y, hx, hy, rot, c0, c1, cap, raw(0, line * (back ? 0.55 : 1), 0, 0));
    };
    const deep = kind === 'willow' || far ? 2 : 3;
    // as it will be, a tree has the order and the leader of a moment before, so that every tuft meets itself
    if (!sc.ahead) { order.length = 0; if (!p.dead) for (let i = 0; i < n; i++) if (p.up[i] <= deep && (LEAFY[p.up[i]] || (p.ord[i] > 0 && p.py[i] > p.top * 0.45) || p.top < 10)) order.push(i); order.sort((a, b) => Y[b] - Y[a]); }
    const crown = (back) => {
      for (const i of order) {
        const hh = hash(id * 131 + i * 17), inner = !LEAFY[p.up[i]]; if ((inner || hh < 0.42) !== back) continue;
        const a = FILL[p.up[i]], grown = clamp01((p.age[i] + 1) / 4);
        if (full < 0.98 && !ever) {
          const s = WIDE.twig * S * (0.55 + 0.45 * a) * (0.6 + 0.4 * grown) * (0.85 + 0.3 * hash(id + i * 5));
          if (full < 0.75 && !inner) stamp(0, twigs[(i + id) % twigs.length], X[i] + Math.sin(A[i]) * s * 0.55, Y[i] - Math.cos(A[i]) * s * 0.55, hh > 0.7 ? -s : s, s, A[i] * 0.85, bark0, bark1, cap, raw(0, line, 0, 0));
          if (hash(id * 7 + i * 31) > full * 1.05) continue;
        }
        const s = big * (0.66 + 0.42 * a) * (0.45 + 0.55 * grown) * (0.88 + 0.28 * hash(id * 3 + i * 11)) * (1 - 0.25 * p.sick);
        const lean = kind === 'willow' ? sc.wind * -0.22 + 0.05 * Math.sin(sc.time + i) : kind === 'pine' ? clamp01(Math.abs(Math.sin(A[i]))) * Math.sign(A[i]) * 0.14 : kind === 'cedar' ? Math.sin(A[i]) * 0.3 : Math.sin(A[i]) * 0.25;
        const oy = kind === 'willow' ? s * 0.86 : kind === 'pine' ? -s * 0.06 : kind === 'cedar' ? s * 0.18 : 0, tallness = kind === 'willow' ? 1.1 : form === 'hinoki' ? 1.2 : 1;
        const pair = kind === 'willow' || far || inner ? 1 : a > 0.7 && p.n > 8 ? 2 : 1;
        for (let v = pair; v-- > 0;) { const sd = v ? (hh * 97 % 1 > 0.5 ? 1 : -1) : 0, z = v ? 0.72 : 1; tuft(cells[(i * 3 + id + v) % cells.length], X[i] + sd * s * (0.6 + 0.3 * hh), Y[i] + oy + (v ? s * (0.14 + 0.2 * hh) : 0), hash(id + i + v) > 0.5 ? s * z : -s * z, s * z * tallness, lean + fall, back); }
      }
    };
    // conifers wear a skirt of boughs down the stem, as wide as their own branches reach
    const skirt = (back) => {
      if (!cone || p.dead || p.top < 6 || fall) return;
      const tall = y0 - Y[lead], rich = clamp01(p.all / (p.top * 0.55)), low = 0.34 + 0.3 * (1 - rich), wide = Math.min(half * 0.95, tall * (shape === 'columnar' ? 0.11 : 0.17)) * (0.6 + 0.4 * rich);
      const step = 1.75 * (far ? 1.7 : 1), m = Math.max(3, Math.round(p.top * (1 - low) / step));
      for (let k = m; k >= 0; k--) {
        const u = k / m, y = y0 - tall * (low + (1 - low) * u), w = wide * (1 - u) ** 0.85 + S * 0.35; let a = stem[0], b = stem[0]; for (const j of stem) { b = j; if (Y[j] <= y) break; a = j; }
        const t = a === b ? 0 : clamp01((Y[a] - y) / Math.max(1, Y[a] - Y[b])), x = X[a] + (X[b] - X[a]) * t, h = hash(id * 17 + k);
        for (const d of far ? [0] : [-1, 1]) { const s = Math.max(S * 1.1, w * (0.78 + 0.3 * h)) * (0.9 + 0.2 * hash(id + k * 3 + d)); if (back === (hash(id * 5 + k + d) < 0.5)) tuft(cells[(k * 2 + d + 1 + id) % cells.length], x + d * w * 0.46, y + s * 0.3, d < 0 ? -s : s, s * (form === 'hinoki' ? 1.15 : 0.95), d * 0.12, back); }
      }
    };
    // the tiers follow the leader as it is drawn, which lags behind the wood while it grows in
    if (cone && !p.dead) {
      if (!sc.ahead) { lead = 0; for (let i = 1; i < n; i++) if (Y[i] < Y[lead]) lead = i; stem.length = 0; for (let j = lead; j >= 0; j = p.par[j]) stem.unshift(j); upper = stem.filter((j) => y0 - Y[j] > (y0 - Y[lead]) * 0.5); }
      if (!far && !fall) { let m = 0; for (const j of upper) { sx[m] = X[j]; sy[m] = Y[j]; sr[m++] = Math.max(0.6 * L.dpr, S * (0.09 + 0.16 * (Y[j] - Y[lead]) / (y0 - Y[lead]))); } if (m > 1) limb(m, 2, bark0, bark1, cap, barkM, S); }
    }
    skirt(true); crown(true);
    const cut = p.dead ? top * (1 - 0.4 * smooth(20, 100, since) * hash(id * 3)) : 1e9;
    for (let i = 0; i < n; i++) {
      const q = p.par[i]; if (q >= 0 && main[q] === i) continue;
      let m = 0; const r0 = p.rad[i];
      if (p.dead && q >= 0 && (r0 < 0.085 + 0.0016 * since || p.py[i] > cut)) continue; if (far && q >= 0 && r0 < 0.13) continue;
      if (q < 0) { const w = r0 * S * stout; sx[0] = x0 - Math.sin(A[i]) * S * 0.25; sy[0] = y0 + S * 0.28; sr[0] = Math.max(0.6 * L.dpr, w * 1.75); sx[1] = x0 + (X[i] - x0) * 0.22; sy[1] = y0 + (Y[i] - y0) * 0.22; sr[1] = w * 1.18; m = 2; }
      else { sx[0] = X[q]; sy[0] = Y[q]; sr[0] = Math.min(p.rad[q] * 0.8, r0 * 1.15) * S * (0.5 + 0.5 * stout); m = 1; }
      for (let j = i; j >= 0 && m < 190; j = main[j]) { if (p.dead && p.py[j] > cut) break; sx[m] = X[j]; sy[m] = Y[j]; sr[m] = Math.max(0.45 * L.dpr, p.rad[j] * S * (main[j] < 0 ? 0.45 : p.ord[j] === 0 ? stout : 0.5 + 0.5 * stout)); m++; }
      if (m > 1) limb(m, far ? 2 : p.ord[i] === 0 ? 4 : 3, bark0, bark1, cap, barkM, S);
    }
    if (p.rope) beast('rope', 0, x0 + (X[0] - x0) * 1.2, y0 - S * 1.05, Math.max(S * 1.7, p.rad[0] * S * 2.7 * stout), 0, rgba(sc.dye([150, 116, 62], r, lamp)), rgba(sc.dye([232, 208, 146], r, lamp)), rgba(sc.dye([252, 250, 244], r, lamp, 0.6), 1));
    if (p.dead && since > 40 && !far) for (let k = 0; k < 3; k++) { const j = main[0] < 0 ? 0 : main[0], y = y0 - S * p.top * (0.12 + 0.12 * k); if (y > topY) stamp(0, STAMPS.shroom[k % 2], (X[0] + X[j]) / 2 + (k & 1 ? 1 : -1) * p.rad[0] * S * 1.1, y, S * 0.42, S * 0.36, 0, rgba(sc.dye([150, 120, 86], r)), rgba(sc.dye([216, 190, 146], r)), 0, raw(0, line, 0, 0)); }
    crown(false); skirt(false);
    T.topY = topY; if (keep && !far && !sc.ahead) keep.rise = y0 - topY;
  }

  // A thrown trunk lies along the ground, breaks, takes moss and seedlings, and goes under.
  function log(sc, T, L) {
    const p = T.p, r = T.row, S = L.U * L.rows[r].s, age = sc.t - p.fellAt, u = age / LIFE(p), d = p.fall, id = p.id, line = L.rows[r].line, fade = 1 - smooth(0.86, 1, u); if (T.keep) T.keep.rise = undefined; if (fade <= 0) return;
    spine(p);
    const gone = Math.max(0.1 + 0.0012 * age, p.rad[0] * 0.5), pts = []; let w0 = 0;
    for (let j = 0, k = 0; j >= 0 && k < 60; j = main[j], k++) { const rad = p.rad[j]; if ((rad < gone || p.py[j] > p.top * 0.62) && k > 1) break; w0 = Math.max(w0, rad); pts.push([p.py[j], p.px[j], rad]); }
    if (!pts.length) return; pts.unshift([0, 0, p.rad[0] * 1.15]);
    const long = pts.at(-1)[0], thick = 1.45 * (1 - 0.3 * u), sink = S * w0 * 1.1 * u * u, at = (y) => T.groundAt(T.x + d * y * S) + (T.y - T.groundAt(T.x)) - sink * -1;
    let [bd, bl] = barkInks(T.form); const k = 0.3 + 0.4 * smooth(0, 120, age); bd = mix(bd, [92, 88, 76], k); bl = mix(bl, [168, 160, 138], k); if (p.char > 0.02) { const c = Math.min(1, p.char * 1.4); bd = mix(bd, [30, 28, 32], c); bl = mix(bl, [78, 72, 72], c); }
    const lamp = sc.lampAt(T.x + d * long * S * 0.4, T.y, r), mossy = smooth(0.08, 0.42, u) * (1 - 0.7 * (p.char || 0)), snowy = smooth(0.05, 0.4, sc.snow), cap = rgba(mix(sc.dye(mix(MOSS[0], MOSS[1], 0.55), r, lamp), sc.dye([250, 248, 242], r, lamp, 0.6), snowy), Math.max(mossy, snowy) * fade);
    const c0 = rgba(sc.dye(bd, r, lamp), fade), c1 = rgba(sc.dye(bl, r, lamp), 0.35), m = raw(2, line, 0, BARKS[T.form]);
    mist(T.x + d * long * S * 0.5, at(long / 2) + S * 0.2, long * S * 0.55, S * 0.55, sc.dye([40, 54, 46], r), 0.4 * fade, 0);
    if (p.top > 9 && p.dead === 7) beast('roots', 0, T.x, at(0) + S * 0.55, S * (1.6 + w0 * 3.4), d < 0, c0, c1, cap, line);
    // branch stubs first, then the trunk over them
    if (p.top > 9) for (let i = 1, q = 0; i < p.n && q < 6; i++) if (p.par[i] >= 0 && main[p.par[i]] !== i && p.rad[i] > gone * 1.1 && p.py[p.par[i]] < long * 0.95) { const b = p.par[i], x = T.x + d * p.py[b] * S, y = at(p.py[b]) - p.px[b] * S * 0.1, l = S * (1 + 2.2 * hash(id + i)) * (1 - 0.55 * u), a = -Math.PI / 2 + d * (0.35 + 0.8 * hash(id * 3 + i)); sx[0] = x; sy[0] = y; sr[0] = p.rad[i] * S * 1.2; sx[1] = x + Math.cos(a) * l * 0.6; sy[1] = y + Math.sin(a) * l * 0.55; sr[1] = p.rad[i] * S * 0.9; sx[2] = x + Math.cos(a) * l; sy[2] = y + Math.sin(a) * l; sr[2] = p.rad[i] * S * 0.55; limb(3, 2, c0, c1, cap, m, S); q++; }
    if (age < 55) for (let i = 0; i < 7; i++) { const y = p.top * (0.5 + 0.5 * i / 7), s = S * 2.6 * (0.7 + 0.5 * hash(id + i)); stamp(0, STAMPS.twig[(id + i) % STAMPS.twig.length], T.x + d * y * S, at(y) - s * 0.42, s, s * 0.8, d * (0.5 + 0.7 * hash(id * 5 + i)), rgba(sc.dye(bd, r, lamp), 1 - smooth(25, 55, age)), c1, 0, raw(0, line, 0, 0)); }
    const parts = u > 0.2 && long > 8 ? (long > 14 && u > 0.4 ? 3 : 2) : 1;
    for (let q = 0; q < parts; q++) {
      const from = long * q / parts + (q ? long * 0.02 + 0.3 : 0), to = long * (q + 1) / parts - (q < parts - 1 ? 0.25 : 0), drop = q ? (hash(id + q) - 0.3) * S * 0.5 * smooth(0.2, 0.5, u) : 0; let c = 0;
      for (let z = 0; z <= 5; z++) { const y = from + (to - from) * z / 5; let e = 0; while (e < pts.length - 2 && pts[e + 1][0] < y) e++; const A0 = pts[e], B0 = pts[Math.min(pts.length - 1, e + 1)], t = B0[0] > A0[0] ? clamp01((y - A0[0]) / (B0[0] - A0[0])) : 0, rad = A0[2] + (B0[2] - A0[2]) * t; sx[c] = T.x + d * y * S; sy[c] = at(y) + drop - rad * S * thick * 0.55 - (A0[1] + (B0[1] - A0[1]) * t) * S * 0.12 * (1 - u); sr[c] = Math.max(0.6 * L.dpr, rad * S * thick); c++; }
      if (d < 0) { for (const arr of [sx, sy, sr]) for (let i = 0, j = c - 1; i < j; i++, j--) { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } }
      limb(c, 3, c0, c1, cap, m, S);
      const e = d < 0 ? 0 : c - 1; if (sr[e] > 2.5 * L.dpr && (q < parts - 1 || p.dead === 8)) quadXY(sx[e] - sr[e] * 0.45, sy[e] - sr[e], sx[e] + sr[e] * 0.45, sy[e] + sr[e], 5, rgba(sc.dye([204, 176, 130], r, lamp), fade), 0, 0, raw(5, 0, 0, 0));
    }
    if (p.top < 10 || snowy > 0.7) return;
    // what the log feeds
    const n = Math.min(9, Math.round(long / 2.4)); for (let i = 0; i < n; i++) {
      const h = hash(id * 19 + i), h2 = hash(id * 7 + i * 5); if (u < 0.12 + 0.4 * h) continue; const y = long * (0.06 + 0.88 * (i + h2 * 0.8) / n), x = T.x + d * y * S, gy = at(y), up = w0 * S * thick * (1 - 0.6 * y / long), grown = smooth(0.12 + 0.4 * h, 0.5 + 0.4 * h, u);
      if (h < 0.34) { const s = S * (0.55 + 0.9 * grown) * (0.8 + 0.4 * h2); stamp(0, STAMPS.sprig[(id + i) % 4], x, gy - up * 1.3 - s * 0.86, s * 0.75, s, sc.wind * 0.08, rgba(sc.dye([44, 78, 48], r, lamp)), rgba(sc.dye([138, 166, 88], r, lamp), 0.6), 0, raw(0, line, 0, 0)); }
      else if (h < 0.6) { const s = S * 0.5 * (0.6 + 0.5 * h2); stamp(0, STAMPS.shroom[i % 2], x, gy - up * (0.4 + h2) - s * 0.7, s, s, 0, rgba(sc.dye(h2 > 0.5 ? [186, 92, 48] : [146, 112, 78], r, lamp)), rgba(sc.dye([232, 206, 164], r, lamp)), rgba(sc.dye([236, 226, 204], r, lamp), 1), raw(0, line, 0, 0)); }
      else { const s = S * (0.7 + 0.5 * h2) * (0.5 + 0.5 * grown); stamp(0, STAMPS.fern[(id + i) % 4], x, gy + S * 0.25 - s * 0.9, h2 > 0.5 ? s : -s, s, 0, rgba(sc.dye([48, 80, 46], r, lamp)), rgba(sc.dye([142, 168, 86], r, lamp), 0.6), 0, raw(0, line, 0, 0)); }
    }
  }
  return { tree };
}
