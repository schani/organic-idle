// The motif grammar: a genome is a short list of small integers; every genome paints a symmetric tile.
/** Eight dyes at each loom. A motif carries slot numbers, so it takes the colours of the place it is woven in. Slots 8 to 15 are what runs together on bound silk. */
export const DYESETS = {
  home: [
    { id: 'ivory', name: 'Ivory', from: 'undyed wool', rgb: [230, 216, 186] },
    { id: 'madder', name: 'Madder', from: 'madder root', rgb: [156, 46, 34] },
    { id: 'indigo', name: 'Indigo', from: 'indigo leaf', rgb: [33, 50, 84] },
    { id: 'weld', name: 'Weld', from: 'weld stalks', rgb: [205, 154, 58] },
    { id: 'walnut', name: 'Walnut', from: 'walnut husk', rgb: [66, 42, 30] },
    { id: 'green', name: 'Overdyed green', from: 'indigo over weld', rgb: [84, 101, 62] },
    { id: 'cochineal', name: 'Cochineal', from: 'cochineal, by caravan', rgb: [126, 26, 54] },
    { id: 'iron', name: 'Iron black', from: 'rust and oak gall', rgb: [30, 27, 29] },
  ],
  ikat: [
    { id: 'white', name: 'White silk', from: 'silk bound tight against the bath', rgb: [240, 231, 212] },
    { id: 'crimson', name: 'Crimson', from: 'cochineal', rgb: [184, 28, 48] },
    { id: 'blue', name: 'Deep blue', from: 'indigo', rgb: [30, 50, 112] },
    { id: 'yellow', name: 'Larkspur yellow', from: 'wild larkspur', rgb: [236, 184, 48] },
    { id: 'plum', name: 'Plum', from: 'crimson under blue', rgb: [88, 26, 66] },
    { id: 'emerald', name: 'Emerald', from: 'yellow under blue', rgb: [28, 112, 88] },
    { id: 'rose', name: 'Rose', from: 'safflower, by caravan', rgb: [222, 88, 118] },
    { id: 'ink', name: 'Ink', from: 'pomegranate rind and iron', rgb: [28, 22, 36] },
    { rgb: [222, 104, 38] }, { rgb: [100, 30, 92] }, { rgb: [62, 122, 72] }, { rgb: [232, 152, 148] }, { rgb: [136, 158, 198] }, { rgb: [242, 214, 140] }, { rgb: [70, 34, 62] }, { rgb: [136, 180, 160] },
  ],
  round: [
    { id: 'fleece', name: 'Fleece white', from: 'the white ewes', rgb: [234, 228, 214] },
    { id: 'rust', name: 'Rust', from: 'crottle, scraped off rocks', rgb: [172, 74, 44] },
    { id: 'sea', name: 'Sea blue', from: 'indigo, by boat', rgb: [34, 66, 100] },
    { id: 'gorse', name: 'Gorse', from: 'gorse flower', rgb: [218, 178, 78] },
    { id: 'moorit', name: 'Moorit', from: 'the brown ewes', rgb: [92, 58, 42] },
    { id: 'moss', name: 'Moss', from: 'gorse, then indigo', rgb: [86, 118, 96] },
    { id: 'heather', name: 'Heather', from: 'heather tips', rgb: [138, 86, 120] },
    { id: 'black', name: 'Black fleece', from: 'the one black ram', rgb: [42, 42, 50] },
  ],
};
export const DYES = DYESETS.home;
export const F = 0, O = 1, P = 2, S = 3, A = 4;

function measure(set) {
  const lab = set.slice(0, 8).map(({ rgb }) => {
    const [r, g, b] = rgb.map((v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  });
  return { lum: lab.map((c) => c[0] / 100), contrast: lab.map((a) => lab.map((b) => Math.min(1, Math.hypot(1.35 * (a[0] - b[0]), 0.6 * (a[1] - b[1]), 0.6 * (a[2] - b[2])) / 90))) };
}
/** contrast: 0 = same colour, about 1 = ivory against black. */
export const EYE = Object.fromEntries(Object.entries(DYESETS).map(([k, v]) => [k, measure(v)]));
const { lum, contrast: CONTRAST } = EYE.home;

// name: [lowest, highest]
const GENES = {
  kind: [0, 9], rx: [6, 17], ry: [6, 20], step: [1, 3], ring: [0, 8], hook: [0, 5], quarter: [0, 2], centre: [0, 6],
  minor: [0, 11], msize: [3, 6], mring: [0, 3], layout: [0, 4], gap: [2, 13], filler: [0, 6], alt: [1, 3],
  f: [0, 7], o: [0, 7], p: [0, 7], s: [0, 7], a: [0, 7],
  habit: [1, 4], guard: [0, 5], hard: [0, 9],
};
export const GENE_NAMES = Object.keys(GENES);
const IDX = Object.fromEntries(GENE_NAMES.map((n, i) => [n, i]));
export const gene = (g, n) => g[IDX[n]];
export const set = (g, n, v) => { g[IDX[n]] = v; };
const COLOURS = ['f', 'o', 'p', 's', 'a'];
export const palette = (g) => COLOURS.map((c) => g[IDX[c]]);
export const encode = (g) => g.map((v) => v.toString(36)).join('');
export const decode = (s) => Array.from(s, (c) => parseInt(c, 36));

// Genes packed by mixed radix into a few characters, for the save.
const GROUPS = [[]];
for (const n of GENE_NAMES) { const size = (l) => l.reduce((a, k) => a * (GENES[k][1] - GENES[k][0] + 1), 1); if (size([...GROUPS.at(-1), n]) > 50000) GROUPS.push([]); GROUPS.at(-1).push(n); }
export const ZIPPED = GROUPS.length;
export const zip = (g) => GROUPS.map((l) => String.fromCharCode(40 + l.reduce((a, n) => a * (GENES[n][1] - GENES[n][0] + 1) + gene(g, n) - GENES[n][0], 0))).join('');
export function unzip(s) {
  const g = new Array(GENE_NAMES.length);
  GROUPS.forEach((l, i) => { let v = s.charCodeAt(i) - 40; for (const n of l.slice().reverse()) { const k = GENES[n][1] - GENES[n][0] + 1; set(g, n, GENES[n][0] + (v % k)); v = Math.floor(v / k); } });
  return g;
}

export const KIND_NAMES = ['Diamond', 'Gul', 'Star', 'Serrated leaf', 'Ram’s horn', 'Boteh', 'Tree', 'Rosette', 'Eye-dazzler', 'Stripes'];

// ---------- shapes ----------
const stairs = (v, s) => Math.floor(Math.abs(v) / s) * s;
function hornPath(rx, ry) {
  const a = Math.max(3, Math.round(rx * 0.72)), b = Math.max(3, Math.round(ry * 0.5)), c = Math.max(1, Math.round(rx * 0.34));
  return [[0, 0, 0, ry], [0, ry, a, ry], [a, ry, a, ry - b], [a, ry - b, a - c, ry - b], [a - c, ry - b, a - c, ry - b + Math.max(1, b >> 1)]];
}
const onPath = (segs, x, y, t) => segs.some(([x0, y0, x1, y1]) => x >= Math.min(x0, x1) - t && x <= Math.max(x0, x1) + t && y >= Math.min(y0, y1) - t && y <= Math.max(y0, y1) + t);
const boteh = (rx, ry) => {
  const c = [];
  for (let i = 0; i <= 26; i++) {
    const s = i / 26, bend = Math.max(0, s - 0.42) / 0.58;
    c.push([rx * (-0.18 + 1.0 * bend ** 1.5), ry * (-0.42 + 1.42 * Math.sin(Math.min(1, s * 1.06) * 1.9) ** 1.2 * (s < 0.86 ? 1 : 1 - (s - 0.86) * 1.5)), rx * 0.8 * (1 - s) ** 0.62 + 0.55]);
  }
  return c;
};
const SHAPES = [
  (rx, ry, s) => (x, y) => stairs(x, s) / (rx + 0.5) + stairs(y, s) / (ry + 0.5) <= 1,
  (rx, ry, s) => (x, y) => Math.abs(x) <= rx && Math.abs(y) <= ry && stairs(x, s) / rx + stairs(y, s) / ry <= 1.42,
  (rx, ry) => (x, y) => { const u = Math.abs(x) / rx, v = Math.abs(y) / ry; return Math.max(u, v) <= 0.7 || u + v <= 1.02; },
  (rx, ry, s) => (x, y) => { const v = Math.abs(y), p = s + 2; return v <= ry && Math.abs(x) <= Math.max(0, (1 - v / (ry + 1)) * (rx - 2)) + (v % p < p >> 1 ? 0 : 2); },
  (rx, ry) => { const v = hornPath(rx, ry), h = hornPath(ry, rx); return (x, y) => { const u = Math.abs(x), w = Math.abs(y); return onPath(v, u, w, 0) || onPath(h, w, u, 0) || u + w <= Math.min(rx, ry) * 0.42; }; },
  (rx, ry) => { const c = boteh(rx, ry); return (x, y) => c.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r); },
  (rx, ry, s) => (x, y) => {
    const u = Math.abs(x), t = (y + ry) / (2 * ry), p = 4 + s;
    if (u <= 0 && t >= 0 && t <= 1) return true;
    if (t < 0.12) return u <= 3 - (y + ry) && y >= -ry;
    const len = Math.round(rx * (1 - t) ** 0.7 + 1.4);
    if (u > len || y > ry) return false;
    const k = (((y - (u >> 1) + ry) % p) + p) % p;
    return k === 0 || (u >= len - 1 && (k === 1 || k === p - 1));
  },
  (rx, ry) => (x, y) => { const r = Math.hypot(x / rx, y / ry); return r <= 0.8 + 0.2 * Math.cos(8 * Math.atan2(y / ry, x / rx)); },
];
const RINGS = [
  [[P, 99]],
  [[P, 3], [O, 1], [S, 99]],
  [[P, 2], [O, 1], [S, 3], [O, 1], [A, 99]],
  [[A, 1], [P, 4], [O, 1], [F, 2], [O, 1], [S, 99]],
  [[P, 2], [S, 2], [A, 2], [P, 2], [S, 2], [A, 99]],
  [[F, 1], [O, 1], [P, 5], [A, 1], [S, 99]],
  [[S, 1], [P, 5], [O, 1], [A, 3], [O, 1], [P, 99]],
  [[P, 4], [A, 1], [S, 99]],
  [[P, 1], [A, 1], [P, 4], [O, 1], [S, 2], [A, 99]],
];
const STENCILS = {
  cross: ['.P.', 'PAP', '.P.'],
  star: ['...P...', '.P.P.P.', '..PSP..', 'PPSASPP', '..PSP..', '.P.P.P.', '...P...'],
  ess: ['PPPPP', 'P...P', 'P....', 'PPPPP', '....P', 'P...P', 'PPPPP'],
  comb: ['P.P.P.P', 'P.P.P.P', 'P.P.P.P', 'PPPPPPP', '...A...', '..AAA..'],
  tulip: ['P..A..P', 'PP.A.PP', 'PPPSPPP', '.PPSPP.', '...O...', '.O.O.O.', '..OOO..', '...O...'],
  bird: ['......PP.', '.....PPAP', 'P....PP..', 'PP.PPPP..', 'PPPSSPP..', '.PPSSP...', '..PPP....', '...O.O...'],
  goat: ['.O......O', '..O....O.', '...OOOO..', '.....PP..', 'P....PPP.', 'PPPPPPP..', '.PPPPPP..', '.P.PP.P..', '.P.P..P..'],
  knot4: ['.PP.PP.', 'P..P..P', 'P.PAP.P', '.PAAAP.', 'P.PAP.P', 'P..P..P', '.PP.PP.'],
};
const ROLE = { '.': -1, F, O, P, S, A };

const wrap = (v, n) => (v >= 0 && v < n ? v : ((v % n) + n) % n);
export function painter(w, h) {
  const px = new Uint8Array(w * h);
  const put = (x, y, r) => { px[wrap(y, h) * w + wrap(x, w)] = r; };
  return { w, h, px, put, get: (x, y) => px[wrap(y, h) * w + wrap(x, w)] };
}

const swap = (r, n, k) => (r < P || !k || n < 2 ? r : n === 2 ? (r === P ? S : r === S ? P : r) : P + ((r - P + k) % 3));

const stamp = (t, cx, cy, dots, n = 1, k = 0) => { for (let i = 0; i < dots.length; i += 4) t.put(cx + dots[i], cy + dots[i + 1], swap(dots[i + 2], n, k + dots[i + 3])); };
/** The knots of one device in the order they are tied: x, y, role, extra turn of the colours. */
function form({ inside, rx, ry, ring, metric, hook = 0, hookGap = 4, quarter = 0, centre = 0, flip = 1, outline = O, nested = false, halo = true }) {
  const R = Math.max(rx, ry) + 4, W = 2 * R + 1, dots = [];
  const mask = new Uint8Array(W * W);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (inside(x * flip, y)) mask[(y + R) * W + x + R] = 1;
  const at = (x, y) => (x < -R || y < -R || x > R || y > R ? 0 : mask[(y + R) * W + x + R]);
  const put = (x, y, r, turn = 0) => dots.push(x, y, r, turn);

  const depth = new Uint8Array(W * W), gap = new Uint8Array(W * W).fill(9), step = metric ? [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1] : [-W, -1, 1, W];
  let edge = [], max = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (at(x, y) && !(at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1) && (!metric || (at(x - 1, y - 1) && at(x + 1, y - 1) && at(x - 1, y + 1) && at(x + 1, y + 1))))) {
      const i = (y + R) * W + x + R;
      depth[i] = max = 1; edge.push(i);
      for (let b = Math.max(-R, y - 2); b <= Math.min(R, y + 2); b++) for (let a = Math.max(-R, x - 2); a <= Math.min(R, x + 2); a++) {
        const u = Math.abs(a - x), v = Math.abs(b - y), d = metric ? Math.max(u, v) : u + v, q = (b + R) * W + a + R;
        if (d < gap[q]) gap[q] = d;
      }
    }
  }
  while (edge.length && max < 19) {
    const next = [];
    for (const i of edge) for (const d of step) if (mask[i + d] && !depth[i + d]) { depth[i + d] = max + 1; next.push(i + d); }
    if (next.length) max++;
    edge = next;
  }

  if (halo) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (!at(x, y) && gap[(y + R) * W + x + R] <= 2) put(x, y, F);
  if (hook) {
    const len = 2 + (hook > 2), up = hook % 2 ? 1 : -1;
    for (let y = 2; y <= ry - 1; y += hookGap) {
      let ex = 0;
      while (at(ex, y)) ex++;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        for (let i = 0; i <= len; i++) put(sx * (ex + i), sy * y, outline);
        for (let j = 1; j <= 2; j++) put(sx * (ex + len), sy * (y + up * j), outline);
        if (hook > 3) put(sx * (ex + len - 1), sy * (y + up * 2), outline);
      }
    }
  }
  const prog = RINGS[max > 6 && ring === 0 ? 7 : ring], roles = [0];
  for (const [r, w] of prog) for (let i = 0; i < w && roles.length <= max; i++) roles.push(r);
  if (max >= 2 && (roles[max] === O || roles[max] === F)) roles[max] = roles[max - 1] === O ? A : roles[max - 1];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = depth[(y + R) * W + x + R];
    if (d) {
      let r = roles[d];
      if (quarter === 1 && x * y > 0) r = r === P ? S : r === S ? P : r;
      if (quarter === 2 && (x > 0) !== (y > 0) && r === P) r = A;
      put(x, y, r);
    } else if (mask[(y + R) * W + x + R] || gap[(y + R) * W + x + R] <= 1) put(x, y, outline);
  }
  if (max >= 7 && !nested) {
    const r = Math.min(6, max - 3), i = [2, 0, 7, 2, 0, 7, 1][centre];
    const q = form({ inside: SHAPES[i](r, r, 1), rx: r, ry: r, ring: r > 4 ? 1 : 0, metric: i > 0, centre: centre % 3 ? 1 : 4, outline, nested: true, halo: false });
    for (let j = 0; j < q.length; j += 4) put(q[j], q[j + 1], q[j + 2], 1);
  } else if (centre && max >= 4) {
    const big = max >= 6;
    const c = [null, ['.O.', 'OAO', '.O.'], ['O.O', '.A.', 'O.O'], STENCILS.star, ['..O..', '.OAO.', 'OAPAO', '.OAO.', '..O..'], STENCILS.knot4, ['O...O', '.OOO.', '.OAO.', '.OOO.', 'O...O']][centre];
    if (big || c.length < 5) print(put, c, 0, 0);
  }
  return dots;
}
function print(put, rows, cx, cy, flip = 1) {
  const h = rows.length, w = rows[0].length;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = ROLE[rows[j][i]]; if (r >= 0) put(cx + flip * (i - (w >> 1)), cy + (h >> 1) - j, r); }
}
const MINOR_STENCIL = [null, null, null, null, 'ess', 'tulip', 'bird', 'goat', 'star', 'knot4', 'comb', 'cross'];

function minorForm(g) {
  const m = gene(g, 'minor'), r = gene(g, 'msize');
  return MINOR_STENCIL[m] ? null : form({ inside: SHAPES[[0, 1, 2, 7][m]](r, r, 1), rx: r, ry: r, ring: [0, 1, 7, 2][gene(g, 'mring')], metric: m > 0, centre: r > 4 ? 1 : 0 });
}
function drawMinor(t, g, dots, cx, cy, n, k, flip) {
  const name = MINOR_STENCIL[gene(g, 'minor')];
  if (name) {
    const c = STENCILS[name], h = c.length, w = c[0].length;
    const put = (x, y, role) => t.put(cx + x, cy + y, swap(role, n, k));
    for (let y = -(h >> 1) - 1; y <= (h >> 1) + 1; y++) for (let x = -(w >> 1) - 1; x <= (w >> 1) + 1; x++) put(x, y, F);
    print(put, c, 0, 0, flip);
    return;
  }
  stamp(t, cx, cy, dots, n, k);
}
function drawFiller(t, g, x, y, k) {
  const c = [null, ['P'], STENCILS.cross, ['.S.', 'S.S', '.S.'], ['S.S', '.O.', 'S.S'], ['PP.', '.S.', '.PP'], ['A']][gene(g, 'filler')];
  if (c) print((a, b, r) => t.put(a, b, swap(r, 2, k)), c, x, y);
}

/** Vertical stripe: u runs along it, v across it, w is its width. */
export function strip(id, u, v, w) {
  const m = w - 1 - v;
  switch (id) {
    case 0: return ((u + v) % 6 + 6) % 6 < 3 ? P : A;
    case 1: return v === w >> 1 && u % 4 < 2 ? P : F;
    case 2: { const p = 2 * w, t = Math.abs((((u % p) + p) % p) - w); return v < t ? P : F; }
    case 3: {
      const p = Math.max(5, w + 1), q = ((u % p) + p) % p;
      if (v === 0) return P;
      if (q < 2) return m >= 1 ? P : F;
      if (m === 1 && q < p - 2) return P;
      if (q === p - 3 && m > 1 && m < 4 && v > 1) return P;
      return F;
    }
    case 4: {
      const p = 2 * (w - 1), q = ((u % p) + p) % p, z = q < w ? q : p - q;
      if (Math.abs(z - v) <= (w > 5 ? 1 : 0)) return P;
      const near = (c, e) => Math.abs(q - c) + Math.abs(v - e);
      const a = near(0, w - 2), b = Math.min(near(w - 1, 1), near(w - 1 + p, 1), near(p, w - 2));
      return Math.min(a, b) <= (w > 6 ? 1 : 0) ? S : F;
    }
    case 5: { const q = (((u + v) % 16) + 16) % 16; return q < 3 ? P : q < 4 ? O : q < 7 ? S : q < 8 ? O : q < 11 ? A : q < 12 ? O : q < 15 ? F : O; }
    case 6: { const p = 9, q = ((u % p) + p) % p, y = q - 4, x = v - (w >> 1), d = Math.abs(x) + Math.abs(y); return d > 4 ? F : d === 4 || d === 3 ? P : d === 0 ? A : S; }
    default: return F;
  }
}

function stripes(g) {
  const w1 = 5 + (gene(g, 'rx') % 7), w2 = 3 + (gene(g, 'step') % 3) * 2, w3 = gene(g, 'layout') > 2 ? 5 + (gene(g, 'gap') % 4) : 0;
  const pats = [2, 3, 4, 6, 5, 4, 3], a = pats[gene(g, 'ring') % 7], b = [0, 1, 2, 1][gene(g, 'mring')], c = pats[gene(g, 'filler')];
  const bands = [[w1 | 1, a, 0], [w2, b, 1], ...(w3 ? [[w3 | 1, c, 2], [w2, b, 1]] : [])];
  const w = bands.reduce((s, x) => s + x[0] + 1, 0);
  const h = [2, 3, 4, 5, 6].includes(a) || w3 ? lcm(bands.map(([bw, id]) => [6, 4, 2 * bw, Math.max(5, bw + 1), 2 * (bw - 1), 16, 9][id])) : 12;
  const t = painter(w, h);
  let x0 = 0;
  for (const [bw, id, tone] of bands) {
    for (let y = 0; y < h; y++) {
      t.put(x0, y, O);
      for (let v = 0; v < bw; v++) { const r = strip(id, y, v, bw); t.put(x0 + 1 + v, y, tone === 1 ? [A, O, S, F, P][r] : tone === 2 ? [P, O, F, A, S][r] : r); }
    }
    x0 += bw + 1;
  }
  return t;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a) => a.reduce((x, y) => (x * y) / gcd(x, y), 1);

function dazzler(g) {
  const s = gene(g, 'step'), rx = gene(g, 'rx') + 6, ry = gene(g, 'ry') + 6, w = 2 * rx, h = 2 * ry, t = painter(w, h);
  const seq = [[P, P, O, S, S, O], [P, P, A, S, S, O], [F, F, O, P, P, O, S, S, O], [P, O, F, F, O, S], [P, S, A, S, P, O, F, O]][gene(g, 'ring') % 5];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = stairs(x - rx, s), v = stairs(y - ry, s) * (rx / ry);
    const d = Math.floor((u + v) / (1.4 + 0.4 * s));
    t.put(x, y, seq[d % seq.length]);
  }
  return t;
}

/** Border of a carpet: strips and small motifs run round all four sides. [main, guard, size, f, o, p, s, a] */
export const BAND = 20;
export function borderTile(b) {
  const [main, gd, size] = b, w = BAND, inner = 10, r = 3 + (size % 2);
  const shapes = [2, 7, 0, 1, 2];
  const h = main < 5 ? 2 * (r + 3) * (main === 4 ? 1 : 2) : [40, 18, 36, 11, 48][main - 5];
  const per = lcm([h, 12]), t = painter(w, per);
  const guard = (v, u) => [strip(0, u, v, 3), strip(1, u, v, 3), v === 1 && u % 4 < 2 ? A : S, strip(2, u, v, 3)][gd];
  for (let u = 0; u < per; u++) for (let v = 0; v < w; v++) {
    let role = O;
    if (v > 0 && v < 4) role = guard(v - 1, u);
    else if (v > 15 && v < 19) role = guard(v - 16, u);
    else if (v > 4 && v < 15) {
      const q = v - 5;
      if (main < 5) role = F;
      else if (main === 5) role = strip(4, u, q, 11) ;
      else if (main === 6) role = strip(2, u, q, 9);
      else if (main === 7) role = [P, P, P, P, P, O, S, S, S, S, S, O, A, A, A, A, A, O, F, F, F, F, F, O][(u + q) % 24];
      else if (main === 8) role = strip(3, u, q, 10);
      else { const z = (u + q) % 12, k = (Math.floor((u + q) / 12) % 2); role = z < 6 ? (z === 0 || z === 5 ? O : k ? P : S) : F; if (z === 8 && q % 3 === 1) role = A; }
    }
    t.put(v, u, role);
  }
  if (main < 5) {
    const step = 2 * (r + 3), n = per / step, dots = form({ inside: SHAPES[shapes[main]](r + 1, r + 1, 1), rx: r + 1, ry: r + 1, ring: 1, metric: main > 0, centre: 1, halo: false });
    for (let i = 0; i < n; i++) {
      const cu = i * step + (step >> 1), alt = main !== 4 && i % 2;
      if (alt && size > 1) print((x, y, role) => t.put(x, y, role), STENCILS[size > 2 ? 'ess' : 'knot4'], 10, cu);
      else stamp(t, 10, cu, dots, 2, alt ? 1 : 0);
    }
  }
  return t;
}

/** Twice the knots, with the corners of the steps cut in rather than doubled (Scale2x). */
export function great(t) {
  const { w, h, px } = t, q = painter(w * 2, h * 2), to = q.px;
  for (let y = 0; y < h; y++) {
    const row = y * w, up = (y + 1 < h ? y + 1 : 0) * w, down = (y ? y - 1 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      const p = px[row + x], a = px[up + x], b = px[row + (x + 1 < w ? x + 1 : 0)], c = px[row + (x ? x - 1 : w - 1)], d = px[down + x], i = 4 * row + 2 * x, j = i + 2 * w;
      to[j] = c === a && c !== d && a !== b ? a : p; to[j + 1] = a === b && a !== c && b !== d ? b : p;
      to[i] = d === c && d !== b && c !== a ? c : p; to[i + 1] = b === d && b !== a && d !== c ? d : p;
    }
  }
  return q;
}

/** Genome → { w, h, px } of roles 0..4; anchored so (0,0) is the centre of a main motif. */
export function tile(g) {
  const kind = gene(g, 'kind');
  if (kind === 9) return stripes(g);
  if (kind === 8) return dazzler(g);
  const n = gene(g, 'alt'), layout = gene(g, 'layout'), gap = gene(g, 'gap');
  const rx = gene(g, 'rx'), ry = gene(g, 'ry'), hook = [0, 1, 3].includes(kind) ? gene(g, 'hook') : 0;
  const px = rx + (hook ? 3 + (hook > 2) : 0) + 1, py = ry + 1;
  const tw = 2 * px + gap + (gap % 2 ? 1 : 0), brick = layout === 1 || layout === 3;
  const diamond = kind === 0 || kind === 3;
  const th = brick ? (diamond ? 2 * py + 2 * (gap >> 1) + 4 : 4 * py + 2 * gap) : 2 * py + gap + (gap % 2 ? 1 : 0);
  const t = painter(tw * n, th * n), W = tw * n, H = th * n;
  if (layout === 2) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + (tw >> 1)) % tw === 0 || (y + (th >> 1)) % th === 0) t.put(x, y, O);
  if (layout === 3) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs((x % tw) - tw / 2) / tw, v = Math.abs((y % th) - th / 2) / th;
    if (Math.abs(u + v - 0.25 - (u + v > 0.5 ? 0.5 : 0)) < 0.55 / Math.min(tw, th)) t.put(x, y, S);
  }
  const minor = !brick && layout !== 2 && tw + th > 30 && minorForm(g);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * tw, y = j * th, k = (i + j) % n;
    if (!brick && layout !== 2 && tw + th > 30) drawMinor(t, g, minor, x + (tw >> 1), y + (th >> 1), n, k, i % 2 ? -1 : 1);
    if (brick || layout === 2) { drawFiller(t, g, x + (tw >> 1), y, k); drawFiller(t, g, x, y + (th >> 1), k); }
  }
  const spec = { inside: SHAPES[kind](rx, ry, gene(g, 'step')), rx, ry, ring: gene(g, 'ring'), metric: kind !== 0 || gene(g, 'step') > 1, hook, hookGap: 3 + gene(g, 'step'), quarter: kind === 5 || kind === 6 ? 0 : gene(g, 'quarter'), centre: gene(g, 'centre') };
  const right = form(spec), left = kind === 5 && (brick || n > 1) ? form({ ...spec, flip: -1 }) : right;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * tw, y = j * th, k = (i + j) % n;
    stamp(t, x, y, j % 2 ? left : right, n, k);
    if (brick) stamp(t, x + (tw >> 1), y + (th >> 1), j % 2 ? right : left, n, (k + (n > 1)) % n);
  }
  if (kind < 8) scatter(t, g, tw, th);
  return t;
}
/** Weavers dislike bare ground: small devices settle wherever a mirrored spot is still empty. */
const SPRAY = [['.P.', 'PAP', '.P.'], ['P.P', '.S.', 'P.P'], ['..P..', '.PSP.', 'PSASP', '.PSP.', '..P..'], ['P...P', '.P.P.', '..A..', '.P.P.', 'P...P'], ['S'], ['.S.', 'S.S', '.S.']];
function scatter(t, g, tw, th) {
  const first = gene(g, 'filler') + gene(g, 'minor'), open = (x, y, r) => { if (t.get(x, y) !== F) return false; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (t.get(x + i, y + j) !== F) return false; return true; };
  const spots = [[0.25, 0.25], [0.5, 0], [0, 0.5], [0.25, 0], [0, 0.25], [0.5, 0.25], [0.25, 0.5], [0.125, 0.375], [0.375, 0.125]];
  spots.forEach(([u, v], n) => {
    const big = SPRAY[2 + (first % 2)], small = SPRAY[[0, 1, 4, 5][(first + n) % 4]];
    for (const c of [big, small]) {
      const r = (c.length >> 1) + (c === big ? 3 : 2);
      let any = false;
      for (let j = 0; j < t.h; j += th) for (let i = 0; i < t.w; i += tw) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const x = i + sx * Math.round(u * tw), y = j + sy * Math.round(v * th);
        if (open(x, y, r)) { print((a, b, role) => t.put(a, b, role), c, x, y); any = true; }
      }
      if (any) break;
    }
  });
}

// ---------- heredity ----------
/** Brings colours back inside the grammar: outline reads against field and fills, fills differ. */
export function mend(g, dyes, rng) {
  for (const [n, [lo, hi]] of Object.entries(GENES)) set(g, n, Math.min(hi, Math.max(lo, gene(g, n))));
  const kind = gene(g, 'kind');
  if (kind === 4 || kind === 7 || kind === 2) set(g, 'ry', Math.max(gene(g, 'rx') - 2, Math.min(gene(g, 'rx') + 2, gene(g, 'ry'))));
  if (kind === 5 || kind === 6) set(g, 'ry', Math.max(gene(g, 'ry'), gene(g, 'rx') + 2, 9));
  if (kind === 2 || kind === 4) set(g, 'rx', Math.max(7, gene(g, 'rx')));
  if (kind === 6 && gene(g, 'ring') > 0) set(g, 'ring', 0);
  const best = (ok, score) => dyes.filter(ok).map((d) => [d, score(d) + rng.next() * 0.35]).sort((a, b) => b[1] - a[1])[0]?.[0];
  const has = (d) => dyes.includes(d);
  let [f, o, p, s, a] = palette(g);
  if (!has(f)) f = rng.pick(dyes);
  if (!has(o) || CONTRAST[f][o] < 0.42) o = best((d) => d !== f, (d) => CONTRAST[f][d] + (lum[d] < 0.3 ? 0.35 : 0)) ?? o;
  if (!has(p) || p === f || p === o || CONTRAST[p][f] < 0.3 || CONTRAST[p][o] < 0.25) p = best((d) => d !== f && d !== o, (d) => Math.min(CONTRAST[d][f], CONTRAST[d][o] * 1.2)) ?? p;
  if (!has(s) || s === p || s === o || CONTRAST[s][p] < 0.3 || CONTRAST[s][o] < 0.3) s = best((d) => d !== p && d !== o, (d) => Math.min(CONTRAST[d][p], CONTRAST[d][o]) - (d === f ? 0.15 : 0)) ?? s;
  if (!has(a) || a === s || a === o || CONTRAST[a][s] < 0.3 || CONTRAST[a][p] < 0.3) a = best((d) => d !== s && d !== o, (d) => Math.min(CONTRAST[d][s], 1.3 * CONTRAST[d][p]) + (lum[d] > 0.6 ? 0.2 : 0)) ?? a;
  [f, o, p, s, a].forEach((d, i) => set(g, COLOURS[i], d));
  return g;
}
export function found(rng, dyes) {
  const g = GENE_NAMES.map((n) => GENES[n][0] + rng.int(GENES[n][1] - GENES[n][0] + 1));
  set(g, 'f', rng.pick([1, 1, 2, 0, 4, 3].filter((d) => dyes.includes(d))));
  return mend(g, dyes, rng);
}
/** A child: genes from both parents in linked blocks, then a few small changes. */
export function breed(a, b, rng, dyes, boldness = 1) {
  const cuts = [0, 8, 11, 15, 20, 23], g = [];
  for (let i = 0; i < 5; i++) { const from = rng.chance(0.5) ? a : b; for (let j = cuts[i]; j < cuts[i + 1]; j++) g[j] = from[j]; }
  const n = 1 + rng.int(1 + 2 * boldness);
  for (let i = 0; i < n; i++) {
    const name = rng.pick(GENE_NAMES), [lo, hi] = GENES[name];
    const wide = ['kind', 'ring', 'centre', 'minor', 'layout', 'filler', 'f', 'o', 'p', 's', 'a', 'guard'].includes(name);
    set(g, name, wide ? lo + rng.int(hi - lo + 1) : gene(g, name) + (rng.chance(0.5) ? 1 : -1) * (1 + rng.int(3)));
  }
  set(g, 'hard', Math.round((rng.next() + rng.next()) * 4.5)); // charm is luck, or selection would settle it
  if (rng.chance(0.4 * boldness)) set(g, 'kind', rng.int(10));
  if (rng.chance(0.55)) { const i = rng.pick(['f', 'p', 's', 'a']); set(g, i, rng.pick(dyes)); }
  return mend(g, dyes, rng);
}
/** 0..1: how far apart two motifs are to the eye. */
export function distance(a, b) {
  const w = { kind: 3, ring: 1, layout: 1.5, quarter: 0.5, minor: 1, f: 2.5, p: 1.5, s: 1, o: 0.7 };
  let d = 0, t = 0;
  for (const n in w) { t += w[n]; d += 'fpso'.includes(n) ? w[n] * CONTRAST[gene(a, n)][gene(b, n)] : w[n] * (gene(a, n) !== gene(b, n)); }
  return d / t;
}

const HEAD = ['Ba', 'Tar', 'Oru', 'Kes', 'Mi', 'Sha', 'Yal', 'Du', 'Ner', 'Ash', 'Qo', 'Lu', 'Ze', 'Var', 'Hal', 'Isk', 'Ruz', 'Ghe', 'Osh', 'Pel'];
const TAIL = ['mesh', 'gan', 'dir', 'lik', 'zar', 'bek', 'ova', 'shen', 'rud', 'tash', 'mun', 'var', 'kala', 'rin', 'dash', 'yut', 'sar', 'nik', 'mok', 'lam', 'sha', 'bul', 'dun', 'khan', 'ma', 'kesh', 'van', 'rab', 'zul', 'tepe'];
/** The first syllable goes with the shape, so kin can sound alike. */
export function nameOf(g) {
  let n = 7;
  for (const v of g) n = (n * 31 + v * 17) % 99991;
  return HEAD[(gene(g, 'kind') * 97 + gene(g, 'quarter') * 31 + gene(g, 'centre') * 5) % HEAD.length] + TAIL[n % TAIL.length];
}
export function blazon(g, world = 'home') {
  const k = gene(g, 'kind'), seen = [0, 0, 0, 0, 0];
  if (k < 8) return `${KIND_NAMES[k]} on ${DYESETS[world][gene(g, 'f')].name.toLowerCase()}`;
  for (const v of tile(g).px) seen[v]++;
  return `${KIND_NAMES[k]} in ${DYESETS[world][palette(g)[seen.indexOf(Math.max(...seen))]].name.toLowerCase()}`;
}
