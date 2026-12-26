// Painters of the far shore. Each fills four layers, far to near, as the channels of one picture.
import { makeRng } from '../../shared/rng.js';

export const BACK = { x0: -14, x1: 32, y1: 13, z: 16.4, trees: 9 };

const pack = (layers, w, h) => {
  const px = layers.map((g) => g.getImageData(0, 0, w, h).data), data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; for (let k = 0; k < 4; k++) data[o + k] = px[k][i + 3]; }
  return data;
};

// A leaf-shaped brush, so edges look painted rather than computed.
function brushes(w, h, seed) {
  const rng = makeRng(seed), sx = w / (BACK.x1 - BACK.x0), sy = h / BACK.trees;
  const X = (x) => (x - BACK.x0) * sx, Y = (y) => h - y * sy;
  const layer = () => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; return g; };
  const dab = (g, x, y, r, a, flat = 0.6) => { g.globalAlpha = a; g.beginPath(); g.ellipse(X(x), Y(y), r * sx, r * flat * sy, rng.gauss() * 0.5, 0, 7); g.fill(); };
  const limb = (g, x, y, ang, len, wd, n) => {
    if (n < 0 || len < 0.04) return;
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    g.globalAlpha = 0.95; g.lineWidth = Math.max(0.7, wd * sx);
    g.beginPath(); g.moveTo(X(x), Y(y)); g.quadraticCurveTo(X((x + x2) / 2 + rng.gauss() * len * 0.08), Y((y + y2) / 2 + rng.gauss() * len * 0.05), X(x2), Y(y2)); g.stroke();
    const k = 2 + (rng.next() < 0.4);
    for (let i = 0; i < k; i++) limb(g, x2, y2, ang + rng.gauss() * 0.42, len * rng.range(0.62, 0.84), wd * 0.66, n - 1);
  };
  const crown = (g, x, y, rx, ry, n, r, a = 0.8) => {
    // clumps of clumps: a crown with holes in it
    const k = Math.max(4, (rx * 7) | 0);
    for (let c = 0; c < k; c++) {
      const an = rng.next() * 6.283, d = Math.sqrt(rng.next());
      const cx = x + Math.cos(an) * d * rx * 0.8, cy = y + Math.sin(an) * d * ry * 0.8, cr = rng.range(0.22, 0.45) * Math.min(rx, ry);
      for (let i = 0; i < n / k; i++) { const b = rng.next() * 6.283, e = Math.pow(rng.next(), 0.6) * 1.15; dab(g, cx + Math.cos(b) * e * cr * 1.25, cy + Math.sin(b) * e * cr, r * rng.range(0.5, 1.3), a); }
    }
  };
  const broad = (g, x, tall, r, n) => {
    const w = tall * rng.range(0.22, 0.34);
    limb(g, x, 0, 1.571 + rng.gauss() * 0.05, tall * 0.34, 0.032 * tall, 3);
    crown(g, x, tall * 0.62, w, tall * 0.30, n * 0.6, r, 0.9);
    crown(g, x + rng.gauss() * w * 0.4, tall * 0.78, w * 0.62, tall * 0.19, n * 0.4, r * 0.8, 0.85);
  };
  const pine = (g, x, tall, n, r) => {
    const lean = rng.gauss() * 0.05 * tall;
    g.globalAlpha = 1; g.lineWidth = Math.max(1, 0.03 * tall * sx);
    g.beginPath(); g.moveTo(X(x), Y(0)); g.quadraticCurveTo(X(x + lean * 0.2), Y(tall * 0.5), X(x + lean), Y(tall * 0.98)); g.stroke();
    const tiers = 6 + rng.int(4);
    for (let t = 0; t < tiers; t++) {
      const f = 0.34 + 0.64 * (t / (tiers - 1)), side = t % 2 ? 1 : -1, wd = (1.12 - f) * tall * rng.range(0.3, 0.52);
      const bx = x + lean * f * f, by = tall * f;
      g.lineWidth = Math.max(0.8, 0.012 * tall * sx); g.globalAlpha = 1;
      g.beginPath(); g.moveTo(X(bx), Y(by - 0.04 * tall)); g.quadraticCurveTo(X(bx + side * wd * 0.5), Y(by - 0.01), X(bx + side * wd), Y(by + 0.02 * tall)); g.stroke();
      for (let i = 0; i < n / tiers; i++) { const u = rng.next() * 1.25 - 0.2; dab(g, bx + side * wd * u + rng.gauss() * 0.05, by + 0.03 * tall * (1 - Math.abs(u - 0.5)) + rng.gauss() * 0.028 * tall, r * rng.range(0.6, 1.4), 0.75, 0.34); }
    }
  };
  const willow = (g, x, tall, spread, n) => {
    limb(g, x, 0, 1.571 + (rng.next() - 0.5) * 0.3, tall * 0.4, 0.05 * tall, 4);
    crown(g, x, tall * 0.78, spread * 0.8, tall * 0.18, n * 0.7, 0.07);
    for (let i = 0; i < n * 0.22; i++) {
      const u = rng.next() * 2 - 1, bx = x + u * spread, top = tall * (0.95 - 0.3 * u * u) - rng.next() * tall * 0.16, len = tall * rng.range(0.22, 0.62) * (0.5 + 0.6 * Math.abs(u));
      g.globalAlpha = rng.range(0.35, 0.8); g.lineWidth = rng.range(0.6, 1.5) * sx / 60;
      g.beginPath(); g.moveTo(X(bx), Y(top)); g.quadraticCurveTo(X(bx + u * 0.25), Y(top - len * 0.4), X(bx + u * 0.2 + rng.gauss() * 0.05), Y(top - len)); g.stroke();
      for (let k = 0; k < 5; k++) dab(g, bx + u * 0.2 + rng.gauss() * 0.04, top - len * rng.next(), 0.028, 0.6, 1.6);
    }
  };

  return { rng, X, Y, sx, layer, dab, limb, crown, broad, pine, willow };
}

function home(w, h) {
  const { rng, X, Y, sx, layer, dab, crown, broad, pine, willow } = brushes(w, h, 4242);
  const far = layer(), mid = layer(), near = layer(), bank = layer();
  // far hills and a soft wood along them
  far.globalAlpha = 1; far.beginPath(); far.moveTo(0, h);
  const ridge = (x) => 1.9 + 0.75 * Math.sin(x * 0.17 + 1.2) + 0.35 * Math.sin(x * 0.41) + 0.12 * Math.sin(x * 1.3 + 2);
  for (let x = BACK.x0; x <= BACK.x1; x += 0.1) far.lineTo(X(x), Y(ridge(x)));
  far.lineTo(w, h); far.fill();
  for (let i = 0; i < 9000; i++) { const x = rng.range(BACK.x0, BACK.x1); dab(far, x, ridge(x) + rng.gauss() * 0.1 + 0.05, rng.range(0.03, 0.11), 0.4, 0.8); }
  for (let x = BACK.x0; x < BACK.x1; x += rng.range(0.25, 0.8)) crown(far, x, ridge(x) + 0.05, rng.range(0.25, 0.55), rng.range(0.2, 0.42), 90, 0.08, 0.6);
  // middle wood: heights leave a valley for the moon to cross
  const tallAt = (x) => 2.0 + 1.7 * Math.pow(Math.abs((x - 8.4) / 11), 1.35) + 0.35 * Math.sin(x * 0.9);
  for (let x = BACK.x0; x < BACK.x1; x += rng.range(0.34, 0.85)) {
    const t = tallAt(x) * rng.range(0.72, 1.22);
    if (rng.next() < 0.3) pine(mid, x, t * 1.15, 420, 0.07); else broad(mid, x, t, 0.085, 1100);
  }
  for (let i = 0; i < 9000; i++) dab(mid, rng.range(BACK.x0, BACK.x1), Math.min(1, Math.abs(rng.gauss()) * 0.42), rng.range(0.04, 0.12), 0.8);
  // near trees frame the picture on both sides
  willow(near, -5.4, 7.2, 3.6, 4600); willow(near, -8.8, 6, 2.6, 3000); pine(near, -1.7, 4.6, 620, 0.075); pine(near, 0.1, 3.3, 420, 0.06);
  pine(near, 19.6, 6.3, 900, 0.085); pine(near, 21.3, 7.7, 1100, 0.09); pine(near, 17.9, 4.4, 560, 0.07); broad(near, 24.6, 6.6, 0.075, 2600); willow(near, 28.5, 7.4, 3, 3600); pine(near, 16.7, 3.0, 360, 0.055);
  broad(near, -12, 6.5, 0.08, 2400);
  // reeds, sedge and brush along the far water
  for (let x = BACK.x0; x < BACK.x1; x += 0.012) {
    const k = 0.35 + 0.35 * Math.sin(x * 0.7 + 1) * Math.sin(x * 0.23) + 0.18 * Math.sin(x * 2.1), t = Math.max(0.12, k) * rng.range(0.5, 1.5), lean = rng.gauss() * 0.16;
    bank.globalAlpha = rng.range(0.5, 1); bank.lineWidth = rng.range(0.7, 1.9) * sx / 60;
    bank.beginPath(); bank.moveTo(X(x), Y(0)); bank.quadraticCurveTo(X(x + lean * 0.2), Y(t * 0.7), X(x + lean), Y(t)); bank.stroke();
  }
  for (let i = 0; i < 5200; i++) { const x = rng.range(BACK.x0, BACK.x1); dab(bank, x, Math.min(0.3, Math.abs(rng.gauss()) * (0.13 + 0.08 * Math.sin(x * 1.1))), rng.range(0.025, 0.07), 0.85); }

  return pack([far, mid, near, bank], w, h);
}

// Smooth noise on a small table, for rock.
function rock(seed) {
  const r = makeRng(seed), T = Float32Array.from({ length: 4096 }, () => r.next());
  const at = (i, j) => T[((i * 73 + j * 1949) % 4096 + 4096) % 4096];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  return { n, ridged: (x, y, o = 4) => { let s = 0, a = 0.5; for (let k = 0; k < o; k++) { s += a * (1 - Math.abs(2 * n(x, y) - 1)); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.5; } return s; } };
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Fills one channel from f(x, y) in 0..1, on a coarser grid, and smooths between.
function wash(data, w, h, channel, f, q = 2) {
  const nx = Math.ceil(w / q) + 1, ny = Math.ceil(h / q) + 1, g = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = f(BACK.x0 + i * q / w * (BACK.x1 - BACK.x0), j * q / h * BACK.trees);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (x / q) | 0, j = (y / q) | 0, u = x / q - i, v = y / q - j, k = j * nx + i; data[(y * w + x) * 4 + channel] = 255 * ((g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + nx] * (1 - u) + g[k + nx + 1] * u) * v); }
}
// Coverage below 0.3, light and shade above it.
const solid = (inside, shade) => (inside <= 0 ? 0 : clamp(inside) * (0.3 + 0.7 * clamp(shade)));

function tarn(w, h) {
  const { rng, X, Y, sx, layer, dab, pine } = brushes(w, h, 77), { n, ridged } = rock(5);
  const near = layer(), blank = layer();
  pine(near, -6.4, 4.6, 520, 0.07); pine(near, -8.6, 5.6, 700, 0.08); pine(near, -3.9, 2.9, 300, 0.055); pine(near, 21.2, 3.7, 420, 0.06); pine(near, 23.4, 5.2, 620, 0.075); pine(near, 26.6, 4.4, 520, 0.07); pine(near, 19.4, 2.2, 240, 0.045);
  for (let i = 0; i < 1500; i++) { const x = rng.range(BACK.x0, BACK.x1); if (Math.abs(x - 9) < 7) continue; dab(near, x, rng.next() * 0.28, rng.range(0.03, 0.08), 0.8); }
  const data = pack([blank, blank, near, blank], w, h);
  const peak = (x) => 2.5 + 0.9 * step(0, 9, Math.abs(x - 8.6)) + 4.4 * step(0.5, 15, Math.abs(x - 8.6)) * ridged(x * 0.16 + 2.2, 0.5, 2) + 1.7 * ridged(x * 0.34, 3.3, 3) - 0.9 + 0.35 * ridged(x * 1.3, 1.1, 3);
  // Spurs run down from the crest; one side of each is lit, the other in shade.
  const spur = (x, d, f, k) => { const u = x * f + 1.1 * n(x * 0.5 * f + k, d * 0.45) + 0.35 * n(x * 2.2 * f, d * 1.6 + k), v = u - Math.floor(u); return v < 0.42 ? 0.62 + 0.9 * v : 0.40 - 0.45 * (v - 0.42); };
  const face = (x, y, d) => clamp(0.62 * spur(x + d * 0.30, d, 0.62, 3) + 0.38 * spur(x - d * 0.18, d, 1.9, 11) + 0.14 * (n(x * 5, y * 5) - 0.5));
  // Rock shows in streaks where it is too steep to hold snow.
  const crag = (x, d, k) => step(0.60, 0.74, n(x * 2.6 + d * 0.5, d * 0.55 + k) * 0.7 + 0.35 * n(x * 7 + d * 1.5, d * 1.3));
  wash(data, w, h, 0, (x, y) => { const d = peak(x) - y; if (d < 0) return 0; const l = face(x, y, d); return solid(d * 22, mix(0.22 + 0.95 * l, 0.10 + 0.25 * l, 0.8 * crag(x, d, 2) * step(-0.2, 1.2, d))); });
  const hill = (x) => 0.55 + 1.5 * step(1, 13, Math.abs(x - 8.8)) * (0.5 + n(x * 0.35, 9)) + 0.45 * ridged(x * 0.7, 6.1, 3);
  wash(data, w, h, 1, (x, y) => { const d = hill(x) - y; if (d < 0) return 0; const l = face(x * 1.6 + 9, y, d * 1.6); return solid(d * 22, mix(0.10 + 0.75 * l, 0.03, step(0.35, 0.65, 0.55 * crag(x + 5, d, 7) + 0.6 * n(x * 1.8, d * 2.5)))); });
  // boulders along the water, snow on their backs
  const stones = Array.from({ length: 260 }, () => ({ x: rng.range(BACK.x0, BACK.x1), r: 0.08 + 0.34 * rng.next() ** 3 })), cell = new Map();
  for (const q of stones) for (let i = Math.floor(q.x - q.r); i <= Math.floor(q.x + q.r); i++) cell.set(i, [...(cell.get(i) ?? []), q]);
  wash(data, w, h, 3, (x, y) => { if (y > 0.6) return 0; let v = y < 0.05 + 0.07 * n(x * 2, 1) ? 0.6 : 0; for (const q of cell.get(Math.floor(x)) ?? []) { const u = (x - q.x) / q.r, t = 1 - u * u; if (t <= 0) continue; const top = q.r * 0.95 * Math.sqrt(t) * (0.85 + 0.3 * n(x * 7, q.x)); if (y < top) v = Math.max(v, solid((top - y) * 30, y > top - 0.055 ? 0.95 : 0.12 + 0.2 * (1 + u))); } return v; }, 1);
  return data;
}

// A room in the limestone. Shapes hang from the roof and rise from the floor; the light is on their right.
function cave(w, h) {
  const r = makeRng(21), { n, ridged } = rock(8), data = new Uint8Array(w * h * 4), T = BACK.trees;
  const drip = (x, top, len, rad, up) => ({ x, top, len, rad, up, k: r.next() * 40 });
  const cones = (list) => {
    const cell = new Map(); for (const c of list) for (let i = Math.floor(c.x - c.rad * 1.6); i <= Math.floor(c.x + c.rad * 1.6); i++) cell.set(i, [...(cell.get(i) ?? []), c]);
    return (x, y) => { let v = 0; for (const c of cell.get(Math.floor(x)) ?? []) { const t = c.up ? (c.len - y) / c.len : (y - (c.top - c.len)) / c.len; if (t <= 0) continue; const rad = c.rad * (0.06 + 0.94 * Math.min(1.5, t) ** 1.25) * (0.86 + 0.28 * n(y * 3.4 + c.k, 2)), u = (x - c.x - 0.10 * (n(y * 0.8, c.k) - 0.5)) / rad; if (Math.abs(u) >= 1) continue; const rib = 0.55 + 0.7 * n(u * 3 + c.k, y * 0.5); v = Math.max(v, solid((1 - Math.abs(u)) * rad * 30, (0.15 + 0.75 * step(-0.9, 0.7, u) * Math.sqrt(1 - u * u)) * rib)); } return v; };
  };
  const roof = (x, base, k) => base + 0.9 * n(x * 0.4, k) + 0.5 * n(x * 1.3, k + 3) - 1.7 * step(4, 17, Math.abs(x - 9));
  wash(data, w, h, 0, (x, y) => solid(1, 0.10 + 1.25 * (ridged(x * 0.42 + 0.3 * n(y * 0.4, 3), y * 0.10 + 4, 4) - 0.36) * (0.5 + 0.7 * n(x * 0.3, y * 0.4))));
  const mids = [], nears = [], low = [];
  for (let i = 0; i < 70; i++) { const x = r.range(-14, 32), out = step(1, 12, Math.abs(x - 9)); mids.push(drip(x, T + 0.2, 0.7 + (1.2 + 3.6 * out) * r.next() ** 1.4, 0.10 + 0.30 * r.next(), false)); }
  for (let i = 0; i < 26; i++) { const x = r.range(-14, 32); if (Math.abs(x - 9) < 3.5) continue; mids.push(drip(x, 0, 0.5 + 2.4 * r.next() ** 2, 0.14 + 0.34 * r.next(), true)); }
  for (const [x, rad] of [[-4.6, 0.9], [0.9, 0.42], [17.6, 0.55], [22.9, 1.0]]) { mids.push(drip(x, T + 0.4, 6.4, rad, false), drip(x + 0.1, 0, 5.2, rad * 1.1, true)); }
  for (let i = 0; i < 46; i++) { const x = r.range(-14, 32), out = step(2, 13, Math.abs(x - 9)); nears.push(drip(x, T + 0.3, 0.8 + (0.9 + 4.4 * out) * r.next(), 0.16 + (0.18 + 0.5 * out) * r.next(), false)); }
  for (const [x, rad] of [[-8.6, 1.5], [27.3, 1.6]]) nears.push(drip(x, T + 1, 9.5, rad, false), drip(x, 0, 7, rad * 1.2, true));
  for (let i = 0; i < 130; i++) low.push(drip(r.range(-14, 32), 0, 0.12 + 0.75 * r.next() ** 2.5, 0.05 + 0.20 * r.next(), true));
  const m = cones(mids), q = cones(nears), b = cones(low);
  wash(data, w, h, 1, (x, y) => Math.max(m(x, y), solid((y - roof(x, 8.0, 1)) * 14, 0.12 + 0.5 * n(x * 1.6, y * 1.2))));
  wash(data, w, h, 2, (x, y) => Math.max(q(x, y), solid((y - roof(x, 8.5, 7)) * 14, 0.05 + 0.4 * n(x * 2.2, y * 1.6))));
  wash(data, w, h, 3, (x, y) => (y > 1.2 ? 0 : Math.max(b(x, y), y < 0.10 + 0.12 * n(x * 1.7, 5) ? 0.5 : 0)));
  return data;
}

export const PAINT = { home, tarn, cave };
