// Carves the woodblocks: foliage stamps, scenery and creatures, drawn once on canvas and packed into textures.
// Every block has four plates: tone (light over dark), line (key ink), cap (where snow lies), body (coverage).
import { makeRng } from '../../shared/rng.js';

const CELL = 256;
const COLS = 8;

export function plates(w, h) {
  const make = () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.lineCap = 'round'; g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = '#fff';
    return g;
  };
  const p = { w, h, tone: make(), line: make(), cap: make(), body: make() };
  p.all = [p.tone, p.line, p.cap, p.body];
  p.each = (f) => { for (const g of p.all) { g.save(); f(g); g.restore(); } };
  p.pack = () => {
    const [t, l, c, b] = p.all.map((g) => g.getImageData(0, 0, w, h).data);
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < out.length; i += 4) {
      out[i] = (t[i] * t[i + 3]) / 255; out[i + 1] = (l[i] * l[i + 3]) / 255; out[i + 2] = (c[i] * c[i + 3]) / 255; out[i + 3] = b[i + 3];
    }
    return out;
  };
  return p;
}

const TAU = Math.PI * 2;

// A stroke whose width swells and thins, as a knife leaves it.
function stroke(g, pts, w0, w1 = 0, swell = 0) {
  const n = pts.length;
  if (n < 2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = i / (n - 1);
    const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * t + swell * Math.sin(Math.PI * t)) / 2;
    L.push([pts[i][0] - (dy / m) * w, pts[i][1] + (dx / m) * w]); R.unshift([pts[i][0] + (dy / m) * w, pts[i][1] - (dx / m) * w]);
  }
  g.beginPath();
  for (const [x, y] of [...L, ...R]) g.lineTo(x, y);
  g.closePath(); g.fill();
}
const curve = (x0, y0, cx, cy, x1, y1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]; });
const blob = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };

function leafShape(g, x, y, l, w, a) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill();
  g.restore();
}
function starLeaf(g, x, y, r, a, points = 5) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath();
  for (let i = 0; i < points; i++) {
    const t = ((i / (points - 1)) - 0.5) * 4.1, len = r * (1 - 0.42 * Math.abs(i / (points - 1) - 0.5) * 2);
    g.lineTo(Math.sin(t - 0.32) * r * 0.32, -Math.cos(t - 0.32) * r * 0.32);
    g.lineTo(Math.sin(t) * len, -Math.cos(t) * len);
    g.lineTo(Math.sin(t + 0.32) * r * 0.32, -Math.cos(t + 0.32) * r * 0.32);
  }
  g.closePath(); g.fill(); g.fillRect(-r * 0.03, 0, r * 0.06, r * 0.45);
  g.restore();
}
function flower(p, x, y, r, a, open = 1) {
  const petal = (g, k) => { for (let i = 0; i < 5; i++) { const t = a + (i / 5) * TAU; blob(g, x + Math.cos(t) * r * 0.52, y + Math.sin(t) * r * 0.52, r * 0.46 * k, r * 0.4 * k, t); } };
  petal(p.body, 1.12); p.line.globalCompositeOperation = 'destination-out'; petal(p.line, 1.0); p.line.globalCompositeOperation = 'source-over';
  p.tone.fillStyle = '#fff'; petal(p.tone, 1);
  if (open) { p.line.globalAlpha = 0.75; blob(p.line, x, y, r * 0.12, r * 0.12); for (let i = 0; i < 5; i++) { const t = a + ((i + 0.5) / 5) * TAU; blob(p.line, x + Math.cos(t) * r * 0.3, y + Math.sin(t) * r * 0.3, r * 0.045, r * 0.045); } p.line.globalAlpha = 1; }
}

/* ---------- foliage: each draws inside a unit box centred on 0,0 (-1..1) ---------- */

const S = {
  // Flat-bottomed cushion of needle fans.
  pine(p, r) {
    const fans = [];
    for (let i = 0; i < 9; i++) { const t = i / 8 * 2 - 1; fans.push([t * 0.72, 0.1 - 0.26 * (1 - t * t) + r.range(-0.05, 0.05)]); }
    for (let i = 0; i < 7; i++) { const t = i / 6 * 2 - 1; fans.push([t * 0.6 + r.range(-0.05, 0.05), 0.2 + r.range(-0.04, 0.04)]); }
    p.body.beginPath(); p.body.ellipse(0, 0.12, 0.76, 0.2, 0, 0, TAU); p.body.fill();
    for (const [x, y] of fans) {
      const R = r.range(0.2, 0.27);
      blob(p.body, x, y, R * 0.8, R * 0.62);
      for (let k = 0; k < 15; k++) {
        const a = -Math.PI * (0.04 + 0.92 * (k + r.range(-0.25, 0.25)) / 14), l = R * r.range(0.85, 1.15);
        const tip = [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.92];
        stroke(p.body, [[x, y], tip], 0.03, 0.012);
      }
    }
    fans.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of fans) {
      const R = r.range(0.17, 0.23);
      p.tone.save(); p.tone.globalAlpha = 0.85;
      for (let k = 0; k < 11; k++) { const a = -Math.PI * (0.08 + 0.84 * k / 10 + r.range(-0.02, 0.02)); stroke(p.tone, [[x + Math.cos(a) * R * 0.25, y + Math.sin(a) * R * 0.25], [x + Math.cos(a) * R, y + Math.sin(a) * R * 0.92]], 0.016, 0.008); }
      p.tone.restore();
      p.line.globalAlpha = 0.6;
      for (let k = 0; k < 6; k++) { const a = -Math.PI * (0.12 + 0.76 * k / 5 + r.range(-0.03, 0.03)); stroke(p.line, [[x, y], [x + Math.cos(a) * R * 1.05, y + Math.sin(a) * R]], 0.012, 0.004); }
      p.line.globalAlpha = 1;
      blob(p.cap, x, y - R * 0.55, R * 0.95, R * 0.5);
    }
  },
  // Drooping fronds in ragged tiers.
  cedar(p, r) {
    const tufts = [];
    for (let row = 0; row < 4; row++) {
      const y = -0.52 + row * 0.27, half = 0.34 + row * 0.15, n = 4 + row;
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 2 - 1; tufts.push([t * half + r.range(-0.06, 0.06), y + 0.1 * t * t + r.range(-0.06, 0.06), t, r.range(0.26, 0.38)]); }
    }
    for (const [x, y, t, R] of tufts) {
      blob(p.body, x, y + 0.02, R * 0.55, R * 0.42, t * 0.5);
      for (let k = 0; k < 9; k++) { const a = Math.PI / 2 - t * 0.55 + (k / 8 - 0.5) * 1.7, l = R * r.range(0.8, 1.15); stroke(p.body, curve(x, y - 0.05, x + Math.cos(a) * l * 0.6 + t * 0.05, y + Math.sin(a) * l * 0.35, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.95, 6), 0.075, 0.012); }
    }
    tufts.sort((a, b) => a[1] - b[1]);
    for (const [x, y, t, R] of tufts) {
      for (let k = 0; k < 7; k++) { const a = Math.PI / 2 - t * 0.55 + (k / 6 - 0.5) * 1.5, l = R * r.range(0.6, 0.92); p.tone.globalAlpha = 0.9; stroke(p.tone, curve(x + Math.cos(a) * 0.05, y - 0.03, x + Math.cos(a) * l * 0.6 + t * 0.05, y + Math.sin(a) * l * 0.35, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.9, 6), 0.02, 0.007); }
      p.tone.globalAlpha = 1; p.line.globalAlpha = 0.65;
      for (let k = 0; k < 3; k++) { const a = Math.PI / 2 - t * 0.55 + (k / 2 - 0.5) * 1.9, l = R * r.range(0.85, 1.02); stroke(p.line, curve(x, y, x + Math.cos(a) * l * 0.65, y + Math.sin(a) * l * 0.4, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.95, 6), 0.006, 0.018); }
      p.line.globalAlpha = 1;
      blob(p.cap, x, y - R * 0.22, R * 0.62, R * 0.3, t * 0.4);
    }
  },
  // Billow of small leaves.
  oak(p, r) {
    const lumps = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r.range(-0.3, 0.3), d = r.range(0.8, 1.15); lumps.push([Math.cos(a) * 0.54 * d, Math.sin(a) * 0.27 * d, r.range(0.17, 0.32)]); }
    lumps.push([r.range(-0.1, 0.1), 0, 0.36]);
    for (const [x, y, R] of lumps) {
      blob(p.body, x, y, R, R * 0.86);
      const n = 13;
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU + r.range(-0.1, 0.1); leafShape(p.body, x + Math.cos(a) * R * 0.82, y + Math.sin(a) * R * 0.7, 0.17, 0.055, a + r.range(-0.5, 0.5)); }
    }
    for (const [x, y, R] of lumps.sort((a, b) => a[1] - b[1])) {
      for (let k = 0; k < 11; k++) {
        const a = r.range(0, TAU), d = Math.sqrt(r.next()) * R * 0.85, lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d * 0.8;
        const dir = -Math.PI / 2 + (lx - x) * 3 + r.range(-0.5, 0.5);
        p.tone.globalAlpha = ly < y ? 1 : 0.55; leafShape(p.tone, lx, ly, 0.13, 0.042, dir); p.tone.globalAlpha = 1;
        if (k % 3 === 0) { p.line.globalAlpha = 0.5; stroke(p.line, [[lx, ly], [lx + Math.cos(dir) * 0.12, ly + Math.sin(dir) * 0.12]], 0.012, 0.004); p.line.globalAlpha = 1; }
      }
      p.line.globalAlpha = 0.55; p.line.lineWidth = 0.013; p.line.beginPath(); p.line.ellipse(x, y, R * 0.98, R * 0.84, 0, Math.PI * 0.15, Math.PI * 0.85); p.line.stroke(); p.line.globalAlpha = 1;
      blob(p.cap, x, y - R * 0.45, R * 0.92, R * 0.45);
    }
  },
  // Level sprays of star leaves.
  maple(p, r) {
    const L = [];
    for (let i = 0; i < 30; i++) { const t = r.range(-1, 1); L.push([t * 0.8, r.gauss() * 0.17 * (1.1 - 0.5 * Math.abs(t)) + 0.05 * t * t, r.range(0.15, 0.21), r.range(-0.9, 0.9)]); }
    for (let i = 0; i < 4; i++) { const y = r.range(-0.15, 0.15); stroke(p.body, curve(-0.7, y + 0.08, 0, y - 0.1, 0.7, y + 0.06), 0.025, 0.01); }
    L.sort((a, b) => a[1] - b[1]);
    for (const [x, y, R, a] of L) {
      starLeaf(p.body, x, y, R * 1.12, a);
      p.line.globalAlpha = 0.6; starLeaf(p.line, x, y, R * 1.12, a); p.line.globalAlpha = 1;
      p.line.globalCompositeOperation = 'destination-out'; starLeaf(p.line, x, y, R, a); p.line.globalCompositeOperation = 'source-over';
      p.tone.fillStyle = r.chance(0.5) ? '#fff' : r.chance(0.5) ? '#999' : '#222'; starLeaf(p.tone, x, y, R * 1.05, a);
      starLeaf(p.cap, x, y - 0.02, R * (y < 0 ? 1.1 : 0.5), a);
    }
  },
  blossom(p, r) {
    const L = [];
    blob(p.body, 0, 0, 0.5, 0.26); p.tone.fillStyle = '#555'; blob(p.tone, 0, 0, 0.5, 0.26);
    for (let i = 0; i < 40; i++) { const a = r.range(0, TAU), d = Math.sqrt(r.next()); L.push([Math.cos(a) * d * 0.72, Math.sin(a) * d * 0.42, r.range(0.1, 0.145), r.range(0, TAU)]); }
    for (const [x, y, R] of L) blob(p.body, x, y, R * 1.05, R * 1.05);
    L.sort((a, b) => a[1] - b[1]);
    for (const [x, y, R, a] of L) { p.line.globalAlpha = 0.28; blob(p.line, x, y, R * 1.02, R * 1.02); p.line.globalAlpha = 1; p.tone.fillStyle = '#000'; blob(p.tone, x + 0.01, y + 0.02, R * 1.05, R * 1.05); flower(p, x, y, R, a); }
    for (let i = 0; i < 8; i++) { const a = r.range(0, TAU); blob(p.body, Math.cos(a) * 0.82, Math.sin(a) * 0.5, 0.03, 0.03); blob(p.tone, Math.cos(a) * 0.82, Math.sin(a) * 0.5, 0.03, 0.03); }
    for (const [x, y, R] of L) if (y < 0) blob(p.cap, x, y - R * 0.3, R, R * 0.7);
  },
  // Trailing withies, hung from the top edge.
  willow(p, r) {
    for (let i = 0; i < 9; i++) {
      const x0 = (i / 8 * 2 - 1) * 0.42 + r.range(-0.05, 0.05), len = r.range(1.25, 1.85) * (1 - 0.22 * Math.abs(i / 4 - 1)), sway = r.range(-0.12, 0.12);
      const pts = curve(x0 * 0.6, -0.96, x0 * 1.25, -0.6, x0 * 1.3 + sway, -0.95 + len, 16);
      stroke(p.body, pts, 0.03, 0.014);
      p.line.globalAlpha = 0.45; stroke(p.line, pts, 0.014, 0.006); p.line.globalAlpha = 1;
      const light = i % 2;
      for (let k = 1; k < 17; k++) for (const s of [-1, 1]) {
        const [x, y] = pts[Math.min(16, k)], a = Math.PI / 2 - s * r.range(0.35, 0.75), l = r.range(0.12, 0.17) * (1 - 0.4 * (k / 16) ** 2);
        leafShape(p.body, x, y + r.range(-0.03, 0.03), l, 0.03, a);
        if (light || k % 2) { p.tone.globalAlpha = light ? 1 : 0.6; leafShape(p.tone, x, y, l * 0.85, 0.018, a); p.tone.globalAlpha = 1; }
      }
      blob(p.cap, x0 * 0.9, -0.86, 0.09, 0.09);
    }
  },
  // Close round shrub, some of it in flower.
  camellia(p, r) {
    S.oak(p, r);
    for (let i = 0; i < 4; i++) {
      const x = r.range(-0.55, 0.55), y = r.range(-0.3, 0.25), R = r.range(0.085, 0.11);
      p.tone.fillStyle = '#000'; blob(p.tone, x, y, R * 1.3, R * 1.3);
      p.line.globalCompositeOperation = 'destination-out'; blob(p.line, x, y, R * 1.3, R * 1.3); p.line.globalCompositeOperation = 'source-over';
    }
  },
  // Winter twigs, growing up from the bottom edge.
  twig(p, r) {
    const go = (x, y, a, l, w, d) => {
      const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l, m = r.range(-0.12, 0.12);
      const pts = curve(x, y, (x + x1) / 2 - Math.sin(a) * m * l * 2, (y + y1) / 2 + Math.cos(a) * m * l * 2, x1, y1, 6);
      stroke(p.body, pts, w * 1.15, w * 0.62); stroke(p.line, pts, w, w * 0.5);
      p.cap.save(); p.cap.translate(0, -w * 0.5); stroke(p.cap, pts, w * 1.1, w * 0.5); p.cap.restore();
      if (d <= 0) return;
      const n = d > 2 ? 3 : 2;
      for (let k = 0; k < n; k++) go(x1 - Math.cos(a) * l * 0.35 * k / n, y1 - Math.sin(a) * l * 0.35 * k / n, a + (k - (n - 1) / 2) * r.range(0.45, 0.85) + r.range(-0.12, 0.12), l * r.range(0.62, 0.82), w * 0.62, d - 1);
    };
    go(0, 0.95, -Math.PI / 2 + r.range(-0.1, 0.1), 0.5, 0.05, 4);
  },
  // Undergrowth: grass, fern, reed. Rooted at the bottom edge.
  grass(p, r) {
    for (let i = 0; i < 17; i++) {
      const t = i / 16 * 2 - 1, x = t * 0.34 + r.range(-0.03, 0.03), h = r.range(0.7, 1.75) * (1 - 0.35 * t * t), b = t * r.range(0.25, 0.6);
      const pts = curve(x, 0.98, x + b * 0.15, 0.98 - h * 0.7, x + b, 0.98 - h, 9);
      stroke(p.body, pts, 0.05, 0.008, 0.012); if (i % 2) stroke(p.tone, pts, 0.034, 0.004); p.line.globalAlpha = 0.5; stroke(p.line, pts, 0.012, 0.004); p.line.globalAlpha = 1;
      stroke(p.cap, pts.slice(5), 0.035, 0.02);
    }
  },
  fern(p, r) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5 * 2 - 1, h = r.range(0.75, 1.25), pts = curve(0.05 * t, 0.96, t * 0.25, 0.96 - h, t * 0.92, 0.96 - h * r.range(0.5, 0.85), 14);
      p.line.globalAlpha = 0.6; stroke(p.line, pts, 0.02, 0.006); p.line.globalAlpha = 1; stroke(p.body, pts, 0.03, 0.01);
      for (let k = 2; k < 15; k++) { const a = Math.atan2(pts[k][1] - pts[k - 1][1], pts[k][0] - pts[k - 1][0]), l = 0.24 * Math.sin(Math.PI * (k / 15) ** 0.7) + 0.03; for (const s of [-1, 1]) { leafShape(p.body, pts[k][0], pts[k][1], l, 0.03, a + s * 1.05); if (s < 0) leafShape(p.tone, pts[k][0], pts[k][1], l * 0.9, 0.02, a + s * 1.05); } }
      blob(p.cap, pts[8][0], pts[8][1] - 0.02, 0.13, 0.05);
    }
  },
  reed(p, r) {
    for (let i = 0; i < 7; i++) {
      const t = i / 6 * 2 - 1, x = t * 0.3, h = r.range(1.2, 1.85), b = r.range(-0.1, 0.4);
      const pts = curve(x, 0.98, x, 0.98 - h * 0.6, x + b, 0.98 - h, 10);
      stroke(p.body, pts, 0.028, 0.012); p.line.globalAlpha = 0.7; stroke(p.line, pts, 0.016, 0.006); p.line.globalAlpha = 1;
      const [hx, hy] = pts[10];
      for (let k = 0; k < 14; k++) { const a = -Math.PI / 2 + 0.5 + r.range(-0.7, 0.9), l = r.range(0.1, 0.2); stroke(p.body, [[hx, hy + k * 0.012], [hx + Math.cos(a) * l, hy + Math.sin(a) * l + k * 0.01]], 0.02, 0.006); stroke(p.tone, [[hx, hy + k * 0.012], [hx + Math.cos(a) * l, hy + Math.sin(a) * l + k * 0.01]], 0.014, 0.004); }
      for (let k = 0; k < 2; k++) { const q = pts[3 + k * 3], s = k ? 1 : -1, l = curve(q[0], q[1], q[0] + s * 0.18, q[1] - 0.3, q[0] + s * 0.42, q[1] - 0.12, 8); stroke(p.body, l, 0.035, 0.006, 0.02); stroke(p.tone, l, 0.02, 0.004, 0.01); }
    }
  },
  stone(p, r) {
    const n = 9, pts = [], w = r.range(0.6, 0.9), h = r.range(0.35, 0.62);
    for (let i = 0; i <= n; i++) { const a = Math.PI * (1 + i / n); pts.push([Math.cos(a) * w * r.range(0.9, 1.05), 0.94 + Math.sin(a) * h * 1.5 * r.range(0.82, 1.08)]); }
    const path = (g) => { g.beginPath(); g.moveTo(pts[0][0], 0.96); for (let i = 0; i < n; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(pts[n][0], 0.96); g.closePath(); };
    path(p.body); p.body.fill(); p.tone.save(); path(p.tone); p.tone.clip(); blob(p.tone, -0.15 * w, 0.94 - h * 1.05, w * 0.8, h * 0.75, -0.2); p.tone.restore();
    p.cap.save(); path(p.cap); p.cap.clip(); blob(p.cap, 0, 0.94 - h * 1.5, w * 1.1, h * 0.75); p.cap.restore();
    p.line.lineWidth = 0.05; path(p.line); p.line.stroke();
    for (let i = 0; i < 4; i++) { const x = r.range(0, 0.6) * w, y = 0.94 - h * r.range(0.2, 0.9); p.line.globalAlpha = 0.7; stroke(p.line, [[x, y], [x + 0.13, y + 0.1], [x + 0.18, y + 0.24]], 0.03, 0.01); p.line.globalAlpha = 1; }
  },
  // Clipped-looking shrub, wider than tall.
  bush(p, r) {
    const lumps = []; for (let i = 0; i < 9; i++) { const t = i / 8 * 2 - 1; lumps.push([t * 0.62, 0.62 - 0.36 * (1 - t * t) + r.range(-0.06, 0.06), r.range(0.2, 0.3)]); }
    for (const [x, y, R] of lumps) { blob(p.body, x, y, R, R * 0.8); for (let k = 0; k < 11; k++) { const a = r.range(-Math.PI, 0); leafShape(p.body, x + Math.cos(a) * R * 0.8, y + Math.sin(a) * R * 0.66, 0.15, 0.045, a); } }
    p.body.fillRect(-0.66, 0.6, 1.32, 0.34);
    for (const [x, y, R] of lumps.sort((a, b) => a[1] - b[1])) {
      for (let k = 0; k < 12; k++) { const a = r.range(0, TAU), d = Math.sqrt(r.next()) * R * 0.85, lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d * 0.8; p.tone.globalAlpha = ly < y ? 1 : 0.5; leafShape(p.tone, lx, ly, 0.11, 0.035, -Math.PI / 2 + (lx - x) * 3); p.tone.globalAlpha = 1; }
      p.line.globalAlpha = 0.45; p.line.lineWidth = 0.014; p.line.beginPath(); p.line.ellipse(x, y, R, R * 0.8, 0, Math.PI * 1.1, Math.PI * 1.9); p.line.stroke(); p.line.globalAlpha = 1; blob(p.cap, x, y - R * 0.4, R * 0.9, R * 0.42);
    }
  },
  // Dwarf bamboo: broad striped blades on short canes.
  sasa(p, r) {
    for (let i = 0; i < 8; i++) {
      const t = i / 7 * 2 - 1, x = t * 0.5 + r.range(-0.05, 0.05), h = r.range(0.6, 1.25) * (1 - 0.25 * t * t), top = [x + t * 0.12, 0.96 - h];
      stroke(p.body, [[x, 0.98], top], 0.024, 0.014); p.line.globalAlpha = 0.6; stroke(p.line, [[x, 0.98], top], 0.012, 0.006); p.line.globalAlpha = 1;
      for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k / 5 - 0.5) * 3.3 + r.range(-0.15, 0.15), l = r.range(0.36, 0.52), y = top[1] + 0.05 * k / 5; leafShape(p.body, top[0], y, l, 0.075, a); leafShape(p.tone, top[0] + Math.cos(a) * 0.03, y + Math.sin(a) * 0.03, l * 0.86, 0.034, a); p.line.globalAlpha = 0.5; stroke(p.line, [[top[0], y], [top[0] + Math.cos(a) * l * 0.95, y + Math.sin(a) * l * 0.95]], 0.01, 0.004); p.line.globalAlpha = 1; blob(p.cap, top[0] + Math.cos(a) * l * 0.45, y + Math.sin(a) * l * 0.45 - 0.02, 0.1, 0.035, a); }
    }
  },
  // A seedling, half conifer half anything.
  sprig(p, r) {
    const lean = r.range(-0.2, 0.2), h = r.range(1.1, 1.6), pts = curve(0, 0.98, lean * 0.3, 0.98 - h * 0.6, lean, 0.98 - h, 10);
    stroke(p.body, pts, 0.05, 0.02); stroke(p.line, pts, 0.03, 0.01);
    for (let k = 1; k < 10; k++) { const [x, y] = pts[k], w = 0.5 * (1 - k / 11) + 0.08; for (const q of [-1, 1]) { const a = -Math.PI / 2 + q * r.range(0.95, 1.35); for (let j = 0; j < 4; j++) { const l = w * (1 - j * 0.16), b = a + q * (j - 1.5) * 0.2; leafShape(p.body, x, y, l, 0.05, b); if (j % 2) leafShape(p.tone, x, y, l * 0.85, 0.022, b); } blob(p.cap, x + Math.cos(a) * w * 0.5, y + Math.sin(a) * w * 0.5 - 0.02, w * 0.4, 0.045); } }
  },
  shroom(p, r) {
    for (let i = 0; i < 4; i++) {
      const x = (i / 3 * 2 - 1) * 0.5 + r.range(-0.08, 0.08), h = r.range(0.25, 0.62), w = r.range(0.16, 0.26);
      stroke(p.body, [[x, 0.98], [x, 0.98 - h]], 0.11, 0.08); stroke(p.cap, [[x, 0.98], [x, 0.98 - h]], 0.09, 0.07);
      for (const g of [p.body, p.tone, p.line]) { if (g === p.line) clear(g, (q) => { q.beginPath(); q.ellipse(x, 0.98 - h, w, w * 0.8, 0, Math.PI, TAU); q.fill(); }); g.beginPath(); g.ellipse(x, 0.98 - h, w, w * 0.8, 0, Math.PI, TAU); g.closePath(); if (g === p.line) { g.lineWidth = 0.03; g.stroke(); } else { if (g === p.tone) g.fillStyle = '#777'; g.fill(); } }
      p.tone.fillStyle = '#fff'; blob(p.tone, x - w * 0.3, 0.98 - h - w * 0.4, w * 0.3, w * 0.2);
    }
  },
  // A spray at the end of a bamboo branch.
  bamboo(p, r) {
    for (let i = 0; i < 7; i++) {
      const a0 = (i / 6 - 0.5) * 2.3 + Math.PI / 2 * 0.25, d = r.range(0.15, 0.5), x = Math.cos(a0) * d * (i % 2 ? 1 : -1), y = -0.35 + i * 0.12;
      stroke(p.body, [[0, -0.5], [x, y]], 0.014, 0.008);
      for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + (k / 5 - 0.5) * 2.0 + r.range(-0.15, 0.15) + (x > 0 ? -0.35 : 0.35), l = r.range(0.34, 0.52); leafShape(p.body, x, y, l, 0.05, a); if (k % 2 || i % 2) leafShape(p.tone, x, y, l * 0.88, 0.026, a); p.line.globalAlpha = 0.4; stroke(p.line, [[x, y], [x + Math.cos(a) * l * 0.9, y + Math.sin(a) * l * 0.9]], 0.009, 0.003); p.line.globalAlpha = 1; }
      blob(p.cap, x, y + 0.02, 0.2, 0.06);
    }
  },
  fan(p, r) {   // one leaf, one petal, one needle sprig: for things that fall
    leafShape(p.body, -0.7, 0, 1.4, 0.4, 0); leafShape(p.tone, -0.6, 0, 1.1, 0.22, 0);
  },
};

export const STAMPS = {};     // name → list of cell indices
export function carveFoliage() {
  const names = [['pine', 5], ['cedar', 5], ['oak', 5], ['maple', 5], ['blossom', 5], ['willow', 5], ['camellia', 4], ['twig', 6], ['grass', 5], ['fern', 4], ['reed', 3], ['fan', 1], ['stone', 4], ['bush', 4], ['sasa', 4], ['sprig', 4], ['shroom', 2], ['bamboo', 5]];
  const total = names.reduce((a, [, n]) => a + n, 0), rows = Math.ceil(total / COLS);
  const P = plates(CELL * COLS, CELL * rows);
  let i = 0;
  for (const [name, n] of names) {
    STAMPS[name] = [];
    for (let k = 0; k < n; k++, i++) {
      const cx = (i % COLS + 0.5) * CELL, cy = (Math.floor(i / COLS) + 0.5) * CELL;
      for (const g of P.all) { g.save(); g.beginPath(); g.rect(cx - CELL / 2 + 3, cy - CELL / 2 + 3, CELL - 6, CELL - 6); g.clip(); g.translate(cx, cy); g.scale(CELL * 0.48, CELL * 0.48); }
      S[name](P, makeRng(101 + i * 37));
      for (const g of P.all) { g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#fff'; }
      STAMPS[name].push(i);
    }
  }
  return { w: P.w, h: P.h, cols: COLS, rows, data: P.pack(), canvases: P.all.map((g) => g.canvas) };
}
export { stroke, curve, blob, leafShape };

/* ---------- scenery ---------- */

const again = (W, f) => { for (const dx of [-W, 0, W]) f(dx); };

export function carveMountain() {
  const W = 1536, H = 640, P = plates(W, H), r = makeRng(7);
  const cx = W * 0.47, peak = 46, foot = H;
  const slope = (x) => {
    const d = x - cx, s = d < 0 ? 1.0 : 0.88, a = Math.abs(d);
    if (a < 46) return peak + 10 * Math.sin(d * 0.11) + 6 * Math.sin(d * 0.31) - (a > 34 ? 0 : 3);
    const u = (a - 46) / 700 * s;
    return peak + (foot - peak) * (1 - Math.exp(-u * 2.55)) * 1.06 + 3 * Math.sin(x * 0.05) * Math.min(1, u * 5);
  };
  const edge = []; for (let x = 0; x <= W; x += 4) edge.push([x, slope(x)]);
  P.body.beginPath(); P.body.moveTo(0, H); for (const [x, y] of edge) P.body.lineTo(x, y); P.body.lineTo(W, H); P.body.fill();
  // ribs running down from the crater
  const ribs = [];
  for (let i = 0; i < 64; i++) {
    const t = i / 63 * 2 - 1, x0 = cx + t * 42, x1 = cx + Math.sign(t) * Math.abs(t) ** 1.25 * 640 + r.range(-8, 8);
    const pts = [];
    for (let k = 0; k <= 26; k++) { const u = k / 26, x = x0 + (x1 - x0) * u ** 1.45; const top = slope(x); pts.push([x + r.range(-1.5, 1.5), top + 4 + (H - top) * 0.02 + (H * 1.02 - top) * u * (1 - Math.abs(t) ** 3) * 0.9]); }
    ribs.push(pts);
    const a = Math.floor(r.range(4, 14)), b = a + Math.floor(r.range(5, 13));
    P.line.globalAlpha = r.range(0.1, 0.26); stroke(P.line, pts.slice(a, b), 0.6, 0.5, 1.7); P.line.globalAlpha = 1;
    if (i % 2) { P.tone.globalAlpha = 0.22; stroke(P.tone, pts.slice(1, 9 + r.int(12)).map(([x, y]) => [x + 5, y]), 3, 1, 6); P.tone.globalAlpha = 1; }
  }
  // snow lies in tongues between the ribs
  P.cap.beginPath(); P.cap.moveTo(cx - 60, 0);
  for (let i = 0; i < 40; i++) {
    const t = i / 39 * 2 - 1, half = 60 + 150 * Math.abs(t);
    const x = cx + t * 205, y = slope(x), down = (i % 2 ? 34 : 108 + r.range(-34, 60)) * (1 - 0.5 * Math.abs(t));
    P.cap.lineTo(x + t * down * 0.55, y + down);
  }
  P.cap.lineTo(cx + 60, 0); P.cap.closePath(); P.cap.fill();
  stroke(P.line, edge, 3, 3, 3.5);
  return { w: W, h: H, data: P.pack(), repeat: false };
}

// Far ranges: flat blue shapes, one behind another.
export function carveRange() {
  const W = 2048, H = 256, P = plates(W, H), r = makeRng(21);
  const ph = Array.from({ length: 8 }, () => r.range(0, TAU));
  const crest = (x, k) => { const a = x / W * TAU; return Math.abs(Math.sin(a * (2 + k) + ph[k])) * 0.5 + Math.abs(Math.sin(a * (5 + k) + ph[k + 2])) * 0.3 + 0.1 * Math.sin(a * 13 + ph[k + 4]) + 0.05 * Math.sin(a * 31 + ph[5]); };
  for (let k = 0; k < 2; k++) {
    const pts = []; for (let x = -8; x <= W + 8; x += 6) pts.push([x, H * (0.62 + 0.2 * k) - crest((x + W) % W, k) * H * (0.62 - 0.14 * k)]);
    const shape = (g) => { g.beginPath(); g.moveTo(-8, H); for (const q of pts) g.lineTo(...q); g.lineTo(W + 8, H); g.fill(); };
    shape(P.body); P.tone.fillStyle = k ? '#000' : '#fff'; shape(P.tone);
    P.line.globalCompositeOperation = 'destination-out'; shape(P.line); P.line.globalCompositeOperation = 'source-over';
    P.line.globalAlpha = 0.5; stroke(P.line, pts, 1.6, 1.6, 0.5); P.line.globalAlpha = 1;
    P.cap.globalCompositeOperation = 'destination-out'; shape(P.cap); P.cap.globalCompositeOperation = 'source-over';
    for (let i = 4; i < pts.length - 4; i++) if (pts[i][1] < pts[i - 4][1] && pts[i][1] < pts[i + 4][1]) { const [x, y] = pts[i]; P.cap.save(); shape({ beginPath: () => P.cap.beginPath(), moveTo: (...q) => P.cap.moveTo(...q), lineTo: (...q) => P.cap.lineTo(...q), fill: () => P.cap.clip() }); P.cap.beginPath(); P.cap.moveTo(x, y); P.cap.lineTo(x - 38, y + 34); P.cap.lineTo(x - 20, y + 27); P.cap.lineTo(x - 8, y + 44); P.cap.lineTo(x + 6, y + 26); P.cap.lineTo(x + 20, y + 40); P.cap.lineTo(x + 34, y + 28); P.cap.closePath(); P.cap.fill(); P.cap.restore(); }
  }
  return { w: W, h: H, data: P.pack(), repeat: true };
}

// Near hills across the water: humps with stippled woods.
export function carveHills() {
  const W = 2048, H = 300, P = plates(W, H), r = makeRng(33);
  const humps = [];
  for (let i = 0; i < 15; i++) humps.push({ x: (i + r.range(-0.3, 0.3)) / 15 * W, w: r.range(150, 330), h: r.range(70, 200) * (i % 4 === 0 ? 1.1 : 0.7), base: H * r.range(0.86, 1.0) });
  humps.sort((a, b) => b.h - a.h);
  for (const m of humps) again(W, (dx) => {
    const x = m.x + dx; if (x + m.w < -60 || x - m.w > W + 60) return;
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * 2 - 1; pts.push([x + t * m.w, m.base - m.h * Math.cos(t * Math.PI / 2) ** 1.3 * (1 + 0.05 * Math.sin(t * 9 + m.w))]); }
    const shape = (g) => { g.beginPath(); g.moveTo(x - m.w, H); for (const q of pts) g.lineTo(...q); g.lineTo(x + m.w, H); g.fill(); };
    shape(P.body);
    for (const g of [P.line, P.cap]) { g.globalCompositeOperation = 'destination-out'; shape(g); g.globalCompositeOperation = 'source-over'; }
    const gr = P.tone.createLinearGradient(0, m.base - m.h, 0, m.base); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); P.tone.fillStyle = gr; shape(P.tone);
    P.line.globalAlpha = 0.8; stroke(P.line, pts, 1.2, 1.2, 1.8); P.line.globalAlpha = 1;
    P.cap.save(); P.cap.globalAlpha = 0.8; shape(P.cap); P.cap.restore();
  });
  const rr = makeRng(5);
  for (const m of humps) for (let i = 0; i < 46; i++) {
    const t = rr.range(-0.9, 0.9), u = rr.next() ** 1.6, x = m.x + t * m.w, top = m.base - m.h * Math.cos(t * Math.PI / 2) ** 1.3, y = top + 4 + u * m.h * 0.6, s = rr.range(3, 6.5);
    again(W, (dx) => { P.line.globalAlpha = 0.5; blob(P.line, x + dx, y, s, s * 0.62); P.line.globalAlpha = 1; if (i % 3 === 0) stroke(P.line, [[x + dx, y], [x + dx, y + s * 1.3]], 1.1, 0.8); });
  }
  return { w: W, h: H, data: P.pack(), repeat: true };
}

function littlePine(P, x, y, h, r, lean) {
  const pts = curve(x, y, x + lean * h * 0.1, y - h * 0.5, x + lean * h * 0.42, y - h, 12);
  for (const g of [P.body, P.line]) stroke(g, pts, h * 0.075, h * 0.03);
  const pads = 4 + r.int(3);
  for (let k = 0; k < pads; k++) {
    const q = pts[12 - Math.floor(k * 7 / pads)], s = k === 0 ? 0 : k % 2 ? 1 : -1, w = h * r.range(0.16, 0.27), px = q[0] + s * w * 0.95, py = q[1] + k * h * 0.012;
    if (s) for (const g of [P.body, P.line]) stroke(g, [q, [px, py + 1]], h * 0.03, h * 0.012);
    for (let j = 0; j < 5; j++) { const bx = px + (j / 2 - 1) * w * 0.62, by = py - (1 - Math.abs(j / 2 - 1)) * w * 0.2; blob(P.body, bx, by, w * 0.42, w * 0.24); if (j % 2 === 0) blob(P.tone, bx, by - w * 0.08, w * 0.24, w * 0.09); }
    blob(P.cap, px, py - w * 0.16, w * 0.85, w * 0.16);
  }
}
function hut(P, x, y, s, r) {
  const roof = [[x - s, y - s * 0.52], [x - s * 0.55, y - s * 1.08], [x + s * 0.55, y - s * 1.08], [x + s, y - s * 0.52]];
  for (const g of P.all) { g.globalCompositeOperation = 'destination-out'; g.fillRect(x - s * 0.72, y - s * 0.6, s * 1.44, s * 0.6); g.beginPath(); roof.forEach((q) => g.lineTo(...q)); g.fill(); g.globalCompositeOperation = 'source-over'; }
  P.body.fillRect(x - s * 0.72, y - s * 0.6, s * 1.44, s * 0.6); P.body.beginPath(); roof.forEach((q) => P.body.lineTo(...q)); P.body.fill();
  P.tone.fillStyle = '#fff'; P.tone.fillRect(x - s * 0.72, y - s * 0.55, s * 1.44, s * 0.55);
  P.cap.beginPath(); roof.forEach((q) => P.cap.lineTo(...q)); P.cap.fill();
  P.line.fillRect(x - s * 0.14, y - s * 0.42, s * 0.3, s * 0.42);
  stroke(P.line, [roof[0], roof[1], roof[2], roof[3], roof[0]], s * 0.05, s * 0.05);
}

// The far shore: a spit of pines, a few roofs.
export function carveShore() {
  const W = 2048, H = 160, P = plates(W, H), r = makeRng(64);
  const land = (x) => { const a = x / W * TAU; return H - 14 - 15 * Math.max(0, Math.sin(a * 2 + 0.6) + 0.35) - 5 * Math.sin(a * 7); };
  const pts = []; for (let x = -4; x <= W + 4; x += 8) pts.push([x, land((x + W) % W)]);
  P.body.beginPath(); P.body.moveTo(-4, H); pts.forEach((q) => P.body.lineTo(...q)); P.body.lineTo(W + 4, H); P.body.fill();
  P.cap.beginPath(); P.cap.moveTo(-4, H - 5); pts.forEach((q) => P.cap.lineTo(...q)); P.cap.lineTo(W + 4, H - 5); P.cap.fill();
  for (const at of [380, 1240, 1290, 1345]) hut(P, at, land(at) + 6, at === 1290 ? 24 : 18, r);
  stroke(P.line, pts, 1.5, 1.5, 1);
  for (let i = 0; i < 62; i++) {
    const x = r.next() * W; if (Math.sin(x / W * TAU * 2 + 0.6) < r.range(-0.6, 0.5)) continue;
    const h = r.range(38, 92), st = r.state(), lean = r.range(-1, 1);
    again(W, (dx) => littlePine(P, x + dx, land(x) + 5, h, makeRng(st), lean));
  }
  return { w: W, h: H, data: P.pack(), repeat: true };
}

// Rows of tall conifers, one behind another in mist.
export function carveWood() {
  const W = 2048, H = 512, P = plates(W, H), r = makeRng(91);
  for (let k = 0; k < 2; k++) {
    const list = Array.from({ length: k ? 34 : 44 }, (_, i) => ({ x: (i + r.range(-0.35, 0.35)) / (k ? 34 : 44) * W, h: H * (k ? r.range(0.44, 0.76) : r.range(0.62, 0.95)), w: r.range(26, 46), st: r.int(1e6) }));
    for (const m of list) again(W, (dx) => {
      const x = m.x + dx; if (x < -90 || x > W + 90) return; const q = makeRng(m.st), top = H - m.h;
      clear(P.line, (g) => g.fillRect(x - 6, top, 12, m.h)); P.body.fillRect(x - 3.5 - k, top + 20, 7 + 2 * k, m.h);
      P.tone.fillStyle = k ? '#000' : '#fff'; P.tone.fillRect(x - 3.5 - k, top + 20, 7 + 2 * k, m.h);
      const tiers = 11, skirt = m.h * 0.62;
      for (let i = 0; i < tiers; i++) {
        const u = i / (tiers - 1), y = top + u * skirt, hw = m.w * (0.12 + 0.88 * u ** 0.8) * q.range(0.8, 1.12), hh = skirt / tiers * 1.5, pts = [[x, y - hh * 0.5]]; for (let j = 0; j <= 6; j++) { const t = 1 - j / 3; pts.push([x + t * hw, y + hh * (0.6 + 0.35 * Math.abs(t)) + (j % 2 ? -hh * 0.22 : 0)]); }
        for (const g of [P.body, P.tone]) { g.beginPath(); pts.forEach((v) => g.lineTo(...v)); g.fill(); }
        clear(P.line, (g) => { g.beginPath(); pts.forEach((v) => g.lineTo(...v)); g.fill(); }); P.cap.globalAlpha = 1; stroke(P.cap, [[x - hw * 0.8, y + hh * 0.4], [x, y - hh * 0.4], [x + hw * 0.8, y + hh * 0.4]], 3, 3, 5);
        P.line.globalAlpha = k ? 0.5 : 0.2; stroke(P.line, pts.slice(1), 1, 1, 1.4); P.line.globalAlpha = 1;
      }
    });
  }
  P.tone.fillStyle = '#fff'; return { w: W, h: H, data: P.pack(), repeat: true };
}

// A young volcano: steep, notched at the top, scored by old flows.
export function carveCone() {
  const W = 1536, H = 640, P = plates(W, H), r = makeRng(77), cx = W * 0.5;
  const slope = (x) => { const d = x - cx, a = Math.abs(d); if (a < 70) return 58 + 26 * (1 - (a / 70) ** 2) + 5 * Math.sin(d * 0.3); const u = (a - 70) / 620 * (d < 0 ? 1.08 : 0.94); return 58 + (H - 58) * (1 - Math.exp(-u * 2.1)) * 1.14 + 5 * Math.sin(x * 0.07) + 3 * Math.sin(x * 0.19); };
  const edge = []; for (let x = 0; x <= W; x += 4) edge.push([x, slope(x)]);
  P.body.beginPath(); P.body.moveTo(0, H); edge.forEach((q) => P.body.lineTo(...q)); P.body.lineTo(W, H); P.body.fill();
  for (let i = 0; i < 74; i++) {
    const t = i / 73 * 2 - 1, x1 = cx + Math.sign(t) * Math.abs(t) ** 1.2 * 640, pts = [];
    for (let k = 0; k <= 26; k++) { const u = k / 26, x = cx + t * 66 + (x1 - cx - t * 66) * u ** 1.3, top = slope(x); pts.push([x + r.range(-3, 3), top + 5 + (H * 1.02 - top) * u * (1 - Math.abs(t) ** 3) * 0.95]); }
    const a = Math.floor(r.range(0, 12)), b = a + Math.floor(r.range(6, 15));
    P.line.globalAlpha = r.range(0.25, 0.6); stroke(P.line, pts.slice(a, b), 1, 0.6, 3); P.line.globalAlpha = 1;
    if (i % 2) { P.tone.globalAlpha = 0.4; stroke(P.tone, pts.slice(1, 9 + r.int(16)).map(([x, y]) => [x + 6, y]), 4, 2, 9); P.tone.globalAlpha = 1; }
    if (i % 9 === 4) stroke(P.cap, pts.slice(0, 7 + r.int(17)), 9, 3, 4);        // the cap plate carries fresh lava here
  }
  blob(P.cap, cx, 84, 60, 9); stroke(P.line, edge, 3.5, 3.5, 3.5);
  return { w: W, h: H, data: P.pack(), repeat: false };
}

// Steep green walls standing in cloud.
export function carveGorge() {
  const W = 2048, H = 640, P = plates(W, H), r = makeRng(58), peaks = [];
  for (let i = 0; i < 13; i++) peaks.push({ x: (i + r.range(-0.3, 0.3)) / 13 * W, w: r.range(90, 190), h: H * (i % 3 === 0 ? r.range(0.7, 0.94) : r.range(0.34, 0.66)), st: r.int(1e6) });
  peaks.sort((a, b) => b.h - a.h);
  for (const m of peaks) again(W, (dx) => {
    const x = m.x + dx, q = makeRng(m.st); if (x + m.w < -40 || x - m.w > W + 40) return;
    const pts = []; for (let i = 0; i <= 36; i++) { const t = i / 36 * 2 - 1; pts.push([x + Math.sign(t) * Math.abs(t) ** 0.72 * m.w + q.range(-4, 4), H - m.h * (1 - Math.abs(t) ** 3.2) + q.range(-3, 3)]); }
    const shape = (g) => { g.beginPath(); pts.forEach((v) => g.lineTo(...v)); g.lineTo(x + m.w, H); g.lineTo(x - m.w, H); g.fill(); };
    shape(P.body); for (const g of [P.line, P.cap]) clear(g, shape);
    const gr = P.tone.createLinearGradient(0, H - m.h, 0, H - m.h * 0.25); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); P.tone.fillStyle = gr; shape(P.tone); P.tone.fillStyle = '#fff';
    P.line.globalAlpha = 0.85; stroke(P.line, pts, 1.6, 1.6, 2.4); P.line.globalAlpha = 0.45;
    for (let i = 0; i < 13; i++) { const s = pts[4 + q.int(28)], l = q.range(40, 150); stroke(P.line, curve(s[0], s[1] + 4, s[0] + q.range(-9, 9), s[1] + l * 0.5, s[0] + (s[0] - x) * 0.12, s[1] + l, 8), 1, 0.6, 3); } P.line.globalAlpha = 1;
    P.cap.save(); P.cap.globalAlpha = 0.9; stroke(P.cap, pts.map(([u, v]) => [u, v + 6]), 9, 9, 8); P.cap.restore();
    for (let i = 0; i < 11; i++) { const s = pts[7 + q.int(22)]; littlePine(P, s[0], s[1] + 4, q.range(18, 38), q, q.range(-1, 1)); }
  });
  return { w: W, h: H, data: P.pack(), repeat: true };
}

// Rocks standing in the sea, each with what it can hold.
export function carveStacks() {
  const W = 2048, H = 384, P = plates(W, H), r = makeRng(44);
  for (const [cx, w, h] of [[250, 74, 250], [372, 36, 120], [840, 40, 96], [1330, 120, 170], [1470, 48, 270], [1560, 26, 70], [1880, 30, 60]]) {
    const pts = [[cx - w, H]]; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; pts.push([cx + Math.sign(t) * Math.abs(t) ** 0.6 * w * (0.92 + r.range(-0.09, 0.09)), H - h * (1 - Math.abs(t) ** 4 * 0.86) + r.range(-6, 6)]); } pts.push([cx + w, H]);
    const shape = (g) => { g.beginPath(); pts.forEach((q) => g.lineTo(...q)); g.fill(); };
    shape(P.body); P.tone.save(); P.tone.beginPath(); pts.forEach((q) => P.tone.lineTo(...q)); P.tone.clip(); P.tone.fillRect(cx - w, H - h * 1.1, w * 0.8, h * 1.1); P.tone.restore(); stroke(P.line, pts, 2.4, 2.4, 1.5);
    for (let i = 0; i < h / 13; i++) { const y = H - r.range(0.04, 0.92) * h, x = cx + r.range(-0.6, 0.5) * w; stroke(P.line, [[x, y], [x + r.range(8, 22), y + r.range(3, 10)], [x + r.range(10, 26), y + r.range(16, 34)]], 2.6, 0.8); }
    stroke(P.cap, pts.slice(4, 14), 7, 7, 5); for (let i = 0; i < Math.round(w / 20); i++) littlePine(P, cx + r.range(-0.6, 0.6) * w, H - h + 10, r.range(34, 74), r, r.range(0.3, 1.2));
    for (let i = -4; i <= 4; i++) { clear(P.line, (g) => blob(g, cx + i * w * 0.27, H - 4, w * 0.2, 8)); blob(P.tone, cx + i * w * 0.27, H - 4, w * 0.2, 6 + r.range(0, 4)); blob(P.body, cx + i * w * 0.27, H - 4, w * 0.2, 9); }
  }
  return { w: W, h: H, data: P.pack(), repeat: true };
}

/* ---------- creatures and built things: feet at the bottom edge, one unit tall ---------- */

function smooth(g, pts, closed = true) {
  const n = pts.length, at = (i) => pts[(i + n) % n];
  g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = 1 / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, c[0], c[1]);
  }
}
const outline = (P, pts, w = 0.014) => { smooth(P.body, pts); P.body.fill(); P.body.lineWidth = w * 2; P.body.stroke(); smooth(P.line, pts); P.line.lineWidth = w; P.line.stroke(); };
const clear = (g, f) => { g.globalCompositeOperation = 'destination-out'; f(g); g.globalCompositeOperation = 'source-over'; };

function legs(P, list, w) {
  for (const pts of list) { stroke(P.body, pts, w * 1.9, w * 0.95); clear(P.line, (g) => stroke(g, pts, w * 1.9, w)); P.line.globalAlpha = 0.8; stroke(P.line, pts.map(([x, y]) => [x + w * 0.75, y]), w * 0.35, w * 0.2); P.line.globalAlpha = 1; const f = pts[pts.length - 1]; blob(P.line, f[0] + w * 0.3, f[1] - 0.012, w * 0.75, 0.016); }
}
const gait = (ph, far) => { const a = Math.sin(ph) * 0.13 * far; return a; };

const B = {
  deer(P, { ph = 0, step = 0, graze = 0, stag = 0 }) {
    const f = (x, y) => [x, y];
    const fl = (x, k) => { const a = step * Math.sin(ph + k) * 0.14, lift = step * Math.max(0, Math.cos(ph + k)) * 0.05; return [f(x, -0.46), f(x + a * 0.5 + 0.01, -0.23), f(x + a, -lift)]; };
    const hl = (x, k) => { const a = step * Math.sin(ph + k) * 0.14, lift = step * Math.max(0, Math.cos(ph + k)) * 0.05; return [f(x + 0.02, -0.5), f(x + 0.03 + a * 0.3, -0.32), f(x - 0.055 + a * 0.6, -0.21), f(x - 0.02 + a, -lift)]; };
    legs(P, [fl(0.2, 2.2), hl(-0.32, 0.6)], 0.028);
    const head = graze ? [[0.3, -0.6], [0.42, -0.42], [0.47, -0.25], [0.53, -0.21], [0.64, -0.07], [0.635, -0.02], [0.58, -0.02], [0.46, -0.1], [0.4, -0.18], [0.37, -0.3], [0.3, -0.42]]
      : [[0.27, -0.7], [0.36, -0.87], [0.41, -0.96], [0.5, -0.955], [0.62, -0.875], [0.625, -0.84], [0.5, -0.825], [0.45, -0.74], [0.39, -0.56]];
    const body = [...(graze ? [[0.16, -0.63]] : [[0.16, -0.65]]), ...head, [0.28, -0.42], [0.08, -0.38], [-0.14, -0.385], [-0.3, -0.44], [-0.43, -0.5], [-0.46, -0.6], [-0.39, -0.665], [-0.2, -0.645], [0.0, -0.625]];
    outline(P, body);
    legs(P, [fl(0.27, 0), hl(-0.37, 3.1)], 0.03);
    P.tone.fillStyle = '#fff';
    smooth(P.tone, [[0.24, -0.41], [0.05, -0.385], [-0.16, -0.39], [-0.3, -0.45], [-0.1, -0.44], [0.15, -0.46]]); P.tone.fill();
    blob(P.tone, -0.445, -0.57, 0.035, 0.07, 0.2); if (graze) blob(P.tone, 0.59, -0.055, 0.035, 0.022, 0.8);
    const rr = makeRng(3);
    for (let i = 0; i < 13; i++) blob(P.tone, -0.34 + i * 0.042 + rr.range(-0.01, 0.01), -0.575 + (i % 3) * 0.035 + rr.range(-0.01, 0.01), 0.013, 0.011);
    const [hx, hy, ha] = graze ? [0.47, -0.24, 1.3] : [0.405, -0.94, -0.6];
    for (const s of [0, 0.35]) { leafShape(P.body, hx, hy, 0.13, 0.04, Math.PI + ha * 0.4 + s); leafShape(P.line, hx, hy, 0.1, 0.012, Math.PI + ha * 0.4 + s); }
    blob(P.line, ...(graze ? [0.52, -0.145] : [0.5, -0.905]), 0.012, 0.012); blob(P.line, ...(graze ? [0.625, -0.045] : [0.62, -0.86]), 0.016, 0.012);
    if (stag && !graze) for (const g of [P.body, P.line]) for (const s of [0, 0.05]) {
      const k = g === P.body ? 0.026 : 0.018, x = 0.42 + s;
      stroke(g, curve(x, -0.95, x - 0.16, -1.12, x - 0.05, -1.32, 10), k, k * 0.4); stroke(g, curve(x - 0.055, -1.05, x + 0.04, -1.1, x + 0.06, -1.19, 6), k * 0.8, k * 0.3); stroke(g, curve(x - 0.085, -1.16, x - 0.17, -1.2, x - 0.18, -1.29, 6), k * 0.7, k * 0.3);
    }
  },
  wolf(P, { ph = 0 }) {
    const L = (x, k, hind) => { const a = Math.sin(ph + k) * 0.2, lift = Math.max(0, Math.cos(ph + k)) * 0.09; return hind ? [[x + 0.02, -0.5], [x + 0.05 + a * 0.3, -0.34], [x - 0.05 + a * 0.6, -0.2], [x + a, -lift]] : [[x, -0.5], [x + a * 0.5, -0.25], [x + a, -lift]]; };
    legs(P, [L(0.3, 1.9), L(-0.42, 0.7, 1)], 0.036);
    outline(P, [[0.22, -0.76], [0.36, -0.82], [0.45, -0.93], [0.49, -1.02], [0.545, -0.93], [0.62, -0.87], [0.79, -0.77], [0.78, -0.725], [0.62, -0.715], [0.52, -0.66], [0.42, -0.52], [0.3, -0.42], [0.08, -0.42], [-0.18, -0.46], [-0.36, -0.46], [-0.5, -0.5], [-0.66, -0.38], [-0.88, -0.3], [-0.82, -0.44], [-0.64, -0.6], [-0.48, -0.7], [-0.3, -0.74], [-0.05, -0.72]], 0.016);
    legs(P, [L(0.36, 0), L(-0.48, 3.3, 1)], 0.04);
    smooth(P.tone, [[0.4, -0.55], [0.28, -0.44], [0.05, -0.44], [-0.2, -0.48], [0.05, -0.52], [0.3, -0.6]]); P.tone.fill();
    blob(P.tone, 0.66, -0.745, 0.08, 0.025, 0.3); blob(P.line, 0.6, -0.835, 0.014, 0.012); blob(P.line, 0.78, -0.76, 0.02, 0.016);
    for (let i = 0; i < 9; i++) stroke(P.line, [[-0.4 + i * 0.09, -0.7], [-0.47 + i * 0.09, -0.62]], 0.012, 0.004);
  },
  // White, black at neck and wing edge, red crown on the cap plate.
  crane(P, { up = 0.5 }) {
    P.tone.fillStyle = '#fff';
    const wing = (dx, k) => {
      const h = up * k, y0 = -0.52, at = (x, y) => [x + dx, y0 - y * h];
      const sh = [at(0.2, 0.02), at(0.21, 0.32), at(0.1, 0.62), at(-0.12, 0.86), at(-0.3, 0.84), at(-0.4, 0.62), at(-0.36, 0.34), at(-0.2, 0.06), at(-0.02, -0.04)];
      outline(P, sh, 0.011); smooth(P.tone, sh); P.tone.fill();
      for (let i = 0; i < 12; i++) { const t = i / 11, a = at(-0.02 + 0.06 * t - 0.2 * (1 - t), 0.8 - 0.62 * t), q = at(-0.36 - 0.06 * Math.sin(t * 3), 0.86 - 0.72 * t); if (t < 0.72) for (const g of [P.body, P.line]) stroke(g, [a, q, [q[0] - 0.07, q[1] + 0.05 * Math.sign(h)]], 0.026, 0.012, 0.022); else stroke(P.line, [a, q], 0.008, 0.004); }
    };
    wing(0.12, 0.86);
    for (const s of [0, 0.03]) for (const g of [P.body, P.line]) stroke(g, [[-0.26, -0.47 + s], [-0.68, -0.41 + s]], g === P.body ? 0.024 : 0.017, 0.01);
    const body = [[-0.32, -0.48], [-0.14, -0.55], [0.12, -0.58], [0.3, -0.61], [0.5, -0.665], [0.62, -0.7], [0.62, -0.67], [0.5, -0.625], [0.32, -0.55], [0.16, -0.45], [-0.06, -0.42], [-0.22, -0.44]];
    outline(P, body, 0.011); smooth(P.tone, body); P.tone.fill();
    stroke(P.line, [[0.28, -0.585], [0.42, -0.632], [0.55, -0.672]], 0.045, 0.036);
    blob(P.body, 0.61, -0.688, 0.046, 0.035); blob(P.tone, 0.61, -0.688, 0.04, 0.03); for (const g of [P.body, P.line]) stroke(g, [[0.64, -0.69], [0.79, -0.72]], 0.026, 0.008); blob(P.cap, 0.61, -0.714, 0.038, 0.02); blob(P.line, 0.625, -0.69, 0.009, 0.009);
    wing(-0.02, 1);
  },
  craneStand(P) {
    P.tone.fillStyle = '#fff';
    for (const x of [-0.02, 0.05]) { stroke(P.body, [[x, -0.42], [x + 0.015, -0.2], [x, 0]], 0.024, 0.018); stroke(P.line, [[x, -0.42], [x + 0.015, -0.2], [x, 0]], 0.017, 0.012); }
    const body = [[0.17, -0.62], [0.2, -0.76], [0.13, -0.88], [0.17, -0.97], [0.235, -0.97], [0.225, -0.9], [0.27, -0.78], [0.25, -0.6], [0.14, -0.44], [-0.06, -0.4], [-0.24, -0.44], [-0.08, -0.6]];
    outline(P, body, 0.012); smooth(P.tone, body); P.tone.fill();
    stroke(P.line, curve(0.225, -0.68, 0.265, -0.8, 0.18, -0.91, 8), 0.05, 0.035);
    for (let i = 0; i < 6; i++) stroke(P.line, curve(-0.1, -0.52 + i * 0.015, -0.24, -0.5 + i * 0.02, -0.33 + i * 0.018, -0.36 + i * 0.02, 6), 0.035, 0.012);
    for (let i = 0; i < 6; i++) stroke(P.body, curve(-0.1, -0.52 + i * 0.015, -0.24, -0.5 + i * 0.02, -0.33 + i * 0.018, -0.36 + i * 0.02, 6), 0.045, 0.016);
    stroke(P.body, [[0.23, -0.95], [0.39, -0.93]], 0.034, 0.01); stroke(P.line, [[0.23, -0.95], [0.39, -0.93]], 0.024, 0.006); blob(P.cap, 0.195, -0.985, 0.036, 0.018); blob(P.line, 0.215, -0.955, 0.008, 0.008);
  },
  goose(P, { up = 1 }) {
    const w = up * 0.32;
    for (const g of [P.body, P.line]) { const k = g === P.body ? 1.25 : 1; stroke(g, curve(-0.4, -0.5, 0, -0.42, 0.55, -0.58, 10), 0.05 * k, 0.03 * k, 0.12 * k); stroke(g, curve(0.05, -0.48, -0.12, -0.5 - w * 0.6, -0.42, -0.5 - w * 1.5, 8), 0.16 * k, 0.02 * k); stroke(g, curve(0.12, -0.48, 0.1, -0.5 - w * 0.8, 0.02, -0.5 - w * 1.7, 8), 0.12 * k, 0.015 * k); }
  },
  sail(P) {
    P.tone.fillStyle = '#fff';
    const s = [[-0.27, -0.95], [0.25, -0.97], [0.34, -0.55], [0.27, -0.17], [-0.3, -0.16], [-0.24, -0.55]];
    smooth(P.body, s); P.body.fill(); smooth(P.tone, s); P.tone.fill(); P.line.lineWidth = 0.013; smooth(P.line, s); P.line.stroke();
    for (let i = 1; i < 5; i++) stroke(P.line, curve(-0.27 + i * 0.104, -0.955, -0.2 + i * 0.12, -0.55, -0.3 + i * 0.114, -0.165, 8), 0.007, 0.007);
    stroke(P.line, [[0, -1], [0, -0.05]], 0.012, 0.016); stroke(P.body, [[0, -1], [0, -0.05]], 0.016, 0.02);
    const h = [[-0.55, -0.13], [-0.3, -0.07], [0.2, -0.065], [0.5, -0.15], [0.42, -0.02], [0.2, 0], [-0.3, 0], [-0.46, -0.03]];
    for (const g of [P.body, P.line]) { g.beginPath(); h.forEach((q) => g.lineTo(...q)); g.closePath(); g.fill(); } clear(P.tone, (g) => { g.beginPath(); h.forEach((q) => g.lineTo(...q)); g.fill(); });
  },
  boat(P) {
    const h = [[-0.8, -0.2], [-0.4, -0.11], [0.3, -0.1], [0.82, -0.26], [0.7, -0.05], [0.35, 0], [-0.4, 0], [-0.66, -0.06]];
    P.body.beginPath(); h.forEach((q) => P.body.lineTo(...q)); P.body.fill(); P.line.beginPath(); h.forEach((q) => P.line.lineTo(...q)); P.line.closePath(); P.line.lineWidth = 0.02; P.line.stroke();
    stroke(P.tone, [[-0.7, -0.15], [-0.35, -0.075], [0.3, -0.07], [0.72, -0.18]], 0.03, 0.03);
    const man = [[-0.42, -0.12], [-0.44, -0.4], [-0.37, -0.52], [-0.26, -0.5], [-0.2, -0.36], [-0.22, -0.12]]; smooth(P.body, man); P.body.fill(); smooth(P.line, man); P.line.fill();
    for (const g of [P.body, P.cap]) { g.beginPath(); g.moveTo(-0.5, -0.53); g.lineTo(-0.3, -0.67); g.lineTo(-0.12, -0.53); g.fill(); } P.line.lineWidth = 0.012; P.line.beginPath(); P.line.moveTo(-0.5, -0.53); P.line.lineTo(-0.3, -0.67); P.line.lineTo(-0.12, -0.53); P.line.closePath(); P.line.stroke();
    for (const g of [P.body, P.line]) stroke(g, [[-0.05, -0.95], [-0.75, 0.0]], 0.016, 0.016);
  },
  lantern(P) {
    const part = (pts) => { P.body.beginPath(); pts.forEach((q) => P.body.lineTo(...q)); P.body.closePath(); P.body.fill(); P.line.lineWidth = 0.014; P.line.beginPath(); pts.forEach((q) => P.line.lineTo(...q)); P.line.closePath(); P.line.stroke(); };
    part([[-0.2, 0], [-0.17, -0.07], [0.17, -0.07], [0.2, 0]]); part([[-0.075, -0.07], [-0.06, -0.42], [0.06, -0.42], [0.075, -0.07]]); part([[-0.09, -0.42], [-0.19, -0.5], [0.19, -0.5], [0.09, -0.42]]);
    part([[-0.13, -0.5], [-0.13, -0.68], [0.13, -0.68], [0.13, -0.5]]);
    const roof = [[-0.29, -0.67], [-0.27, -0.72], [-0.1, -0.79], [-0.05, -0.85], [0.05, -0.85], [0.1, -0.79], [0.27, -0.72], [0.29, -0.67]]; part(roof);
    smooth(P.body, [[-0.04, -0.85], [-0.055, -0.9], [0, -1], [0.055, -0.9], [0.04, -0.85]]); P.body.fill(); P.line.lineWidth = 0.012; smooth(P.line, [[-0.04, -0.85], [-0.055, -0.9], [0, -1], [0.055, -0.9], [0.04, -0.85]]); P.line.stroke();
    P.cap.fillRect(-0.075, -0.655, 0.15, 0.13); P.tone.fillRect(-0.055, -0.42, 0.04, 0.34); P.tone.fillRect(-0.12, -0.5, 0.03, 0.17); stroke(P.tone, [[-0.24, -0.71], [-0.08, -0.79]], 0.02, 0.03);
    P.line.lineWidth = 0.01; P.line.strokeRect(-0.075, -0.655, 0.15, 0.13); stroke(P.line, [[0, -0.655], [0, -0.525]], 0.01, 0.01);
    const m = makeRng(8); for (let i = 0; i < 24; i++) blob(P.line, m.range(-0.1, 0.1), -m.next() * 0.42, 0.006, 0.005);
  },
  shrine(P) {
    const poly = (g, pts) => { g.beginPath(); pts.forEach((q) => g.lineTo(...q)); g.closePath(); g.fill(); };
    const part = (pts, w = 0.012) => { clear(P.line, (g) => poly(g, pts)); poly(P.body, pts); P.line.lineWidth = w; P.line.beginPath(); pts.forEach((q) => P.line.lineTo(...q)); P.line.closePath(); P.line.stroke(); };
    part([[-0.36, 0], [-0.33, -0.1], [0.33, -0.1], [0.36, 0]]); part([[-0.28, -0.1], [-0.28, -0.17], [0.28, -0.17], [0.28, -0.1]]);
    part([[-0.2, -0.17], [-0.2, -0.5], [0.2, -0.5], [0.2, -0.17]]); P.tone.fillRect(-0.17, -0.48, 0.34, 0.3);
    for (const x of [-0.1, 0, 0.1]) stroke(P.line, [[x, -0.48], [x, -0.18]], 0.01, 0.01); stroke(P.line, [[-0.17, -0.33], [0.17, -0.33]], 0.008, 0.008);
    const roof = [[-0.42, -0.46], [-0.27, -0.57], [-0.12, -0.72], [0, -0.8], [0.12, -0.72], [0.27, -0.57], [0.42, -0.46], [0.4, -0.52], [0.2, -0.72], [0.02, -0.88], [-0.02, -0.88], [-0.2, -0.72], [-0.4, -0.52]]; poly(P.body, [[-0.42, -0.46], [0, -0.8], [0.42, -0.46]]); poly(P.tone, [[-0.3, -0.52], [0, -0.77], [0.3, -0.52]]); part(roof); poly(P.line, roof);
    for (const s of [-1, 1]) for (const g of [P.body, P.line]) stroke(g, [[0, -0.86], [s * 0.1, -1]], 0.03, 0.022);
    for (const g of [P.body, P.line]) stroke(g, curve(-0.2, -0.47, 0, -0.41, 0.2, -0.47, 8), 0.014, 0.014, 0.022);
    for (const x of [-0.1, 0, 0.1]) { P.cap.beginPath(); P.cap.moveTo(x - 0.018, -0.44); P.cap.lineTo(x + 0.018, -0.44); P.cap.lineTo(x + 0.006, -0.4); P.cap.lineTo(x + 0.026, -0.4); P.cap.lineTo(x - 0.006, -0.33); P.cap.lineTo(x, -0.385); P.cap.lineTo(x - 0.018, -0.385); P.cap.fill(); }
  },
  torii(P) {
    const poly = (pts) => { P.body.beginPath(); pts.forEach((q) => P.body.lineTo(...q)); P.body.fill(); P.line.lineWidth = 0.011; P.line.beginPath(); pts.forEach((q) => P.line.lineTo(...q)); P.line.closePath(); P.line.stroke(); };
    for (const s of [-1, 1]) { poly([[s * 0.36, 0], [s * 0.3, -0.84], [s * 0.23, -0.84], [s * 0.27, 0]]); stroke(P.line, [[s * 0.37, 0], [s * 0.355, -0.08]], 0.09, 0.09); stroke(P.tone, [[s * 0.285, -0.1], [s * 0.25, -0.8]], 0.022, 0.018); }
    poly([[-0.4, -0.66], [-0.4, -0.72], [0.4, -0.72], [0.4, -0.66]]); poly([[-0.035, -0.72], [-0.035, -0.82], [0.035, -0.82], [0.035, -0.72]]);
    const top = [...curve(-0.52, -0.95, 0, -0.84, 0.52, -0.95, 14), ...curve(0.5, -0.86, 0, -0.77, -0.5, -0.86, 14)]; poly(top);
    for (const g of [P.body, P.line]) stroke(g, curve(-0.55, -0.97, 0, -0.85, 0.55, -0.97, 14), 0.045, 0.045);
  },
  // Straw rope with folded paper, to be hung across a trunk: spans -0.5..0.5 at mid height.
  rope(P) {
    const q = curve(-0.5, -0.62, 0, -0.5, 0.5, -0.62, 16);
    stroke(P.body, q, 0.1, 0.1, 0.05); stroke(P.tone, q, 0.075, 0.075, 0.045);
    P.line.lineWidth = 0.012;
    for (let i = 0; i < 15; i++) { const [x, y] = q[i + 1], w = 0.055 + 0.02 * Math.sin(Math.PI * i / 15); stroke(P.line, [[x - 0.028, y + w], [x + 0.028, y - w]], 0.014, 0.014); }
    for (const x of [-0.27, 0, 0.27]) {
      const y = -0.53 + Math.abs(x) * 0.1, z = [[x - 0.05, y], [x + 0.05, y], [x + 0.02, y + 0.13], [x + 0.08, y + 0.13], [x + 0.01, y + 0.27], [x + 0.06, y + 0.27], [x - 0.05, y + 0.44], [x - 0.02, y + 0.3], [x - 0.07, y + 0.3], [x - 0.02, y + 0.16], [x - 0.07, y + 0.16]];
      for (const g of [P.body, P.cap]) { g.beginPath(); z.forEach((v) => g.lineTo(...v)); g.fill(); } P.line.beginPath(); z.forEach((v) => P.line.lineTo(...v)); P.line.closePath(); P.line.stroke();
    }
  },
  // Upturned root plate of a thrown tree; the trunk leaves to the right.
  roots(P) {
    const r = makeRng(12); smooth(P.body, [[0.05, 0], [-0.22, -0.02], [-0.34, -0.3], [-0.28, -0.62], [-0.08, -0.72], [0.12, -0.5], [0.2, -0.2]]); P.body.fill();
    for (let i = 0; i < 17; i++) { const a = Math.PI * (0.62 + 0.85 * i / 16) + r.range(-0.1, 0.1), l = r.range(0.2, 0.42), x = -0.1 + Math.cos(a) * 0.14, y = -0.36 + Math.sin(a) * 0.24, pts = curve(x, y, x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6 + r.range(-0.1, 0.1), x + Math.cos(a) * l, y + Math.sin(a) * l, 8); stroke(P.body, pts, 0.07, 0.012); stroke(P.line, pts.map(([u, v]) => [u + 0.008, v + 0.008]), 0.02, 0.006); }
    for (let i = 0; i < 9; i++) blob(P.tone, r.range(-0.24, 0.06), r.range(-0.6, -0.1), r.range(0.02, 0.05), 0.02);
    blob(P.cap, -0.08, -0.66, 0.16, 0.05);
  },
  // A wave about to fall, clawed at the lip; it runs to the right.
  wave(P) {
    const lip = curve(0.02, -0.92, 0.36, -0.98, 0.46, -0.56, 14), back = curve(-0.72, 0, -0.42, -0.86, 0.02, -0.92, 16), hollow = curve(0.46, -0.56, 0.1, -0.62, 0.5, 0, 12);
    P.body.beginPath(); for (const q of [...back, ...lip, ...hollow]) P.body.lineTo(...q); P.body.closePath(); P.body.fill();
    for (let i = 0; i < 7; i++) { const k = 0.12 * i; stroke(P.tone, curve(-0.62 + k * 0.9, -0.02, -0.3 + k * 0.6, -0.72 + k * 0.6, 0.12 + k * 0.2, -0.78 + k * 0.7, 14), 0.02, 0.02, 0.035); }
    stroke(P.line, back, 0.014, 0.016); stroke(P.line, hollow, 0.012, 0.014);
    const r = makeRng(31);
    for (let i = 0; i < 30; i++) { const q = i < 9 ? back[8 + (i % 9)] : lip[Math.floor((i - 9) / 21 * 14)], R = r.range(0.035, 0.075), x = q[0] + r.range(-0.03, 0.04), y = q[1] + r.range(-0.03, 0.03); for (const g of [P.body, P.cap]) blob(g, x, y, R, R); if (i > 9) { const a = Math.PI * r.range(0.25, 0.6), l = r.range(0.08, 0.17); for (const g of [P.body, P.cap]) stroke(g, curve(x, y, x + 0.05, y + l * 0.4, x + Math.cos(a) * l, y + Math.sin(a) * l, 6), 0.05, 0.012); P.line.globalAlpha = 0.55; stroke(P.line, curve(x + 0.012, y, x + 0.06, y + l * 0.4, x + Math.cos(a) * l + 0.01, y + Math.sin(a) * l, 6), 0.012, 0.004); P.line.globalAlpha = 1; } }
    for (let i = 0; i < 14; i++) { const x = r.range(0.2, 0.78), y = -r.range(0.45, 0.98); for (const g of [P.body, P.cap]) blob(g, x, y, r.range(0.008, 0.02), r.range(0.008, 0.02)); }
  },
  gull(P, { up = 1 }) { for (const g of [P.body, P.line]) { const k = g === P.body ? 1.6 : 0.7; for (const q of [-1, 1]) stroke(g, curve(0, -0.45, q * 0.25, -0.45 - 0.42 * up, q * 0.6, -0.42 - 0.16 * up, 10), 0.03 * k, 0.012 * k, 0.03 * k); } P.tone.fillStyle = '#fff'; blob(P.tone, 0, -0.45, 0.1, 0.05); },
  // A sculling boat drawn up on the bank, with its pole and a paper lamp.
  ferry(P) {
    const h = [[-0.92, -0.3], [-0.5, -0.15], [0.35, -0.13], [0.95, -0.36], [0.8, -0.07], [0.42, 0], [-0.46, 0], [-0.78, -0.08]];
    P.body.beginPath(); h.forEach((q) => P.body.lineTo(...q)); P.body.fill(); P.line.lineWidth = 0.018; P.line.beginPath(); h.forEach((q) => P.line.lineTo(...q)); P.line.closePath(); P.line.stroke();
    stroke(P.tone, [[-0.84, -0.22], [-0.46, -0.1], [0.36, -0.085], [0.86, -0.26]], 0.05, 0.05); for (const x of [-0.4, -0.05, 0.3]) stroke(P.line, [[x, -0.15], [x + 0.03, -0.02]], 0.012, 0.01);
    const m = [[-0.34, -0.12], [-0.34, -0.42], [-0.28, -0.5], [0.24, -0.5], [0.3, -0.42], [0.3, -0.12]]; P.body.beginPath(); m.forEach((q) => P.body.lineTo(...q)); P.body.fill(); P.tone.beginPath(); m.forEach((q) => P.tone.lineTo(...q)); P.tone.fill(); P.line.lineWidth = 0.012; P.line.beginPath(); m.forEach((q) => P.line.lineTo(...q)); P.line.stroke(); for (let i = 0; i < 9; i++) stroke(P.line, [[-0.3 + i * 0.07, -0.49], [-0.31 + i * 0.075, -0.14]], 0.006, 0.006);
    for (const g of [P.body, P.line]) { stroke(g, [[0.7, -0.2], [0.72, -1.0]], 0.022, 0.018); stroke(g, [[0.72, -0.98], [0.56, -0.94]], 0.014, 0.012); stroke(g, [[-0.95, -0.55], [0.5, -0.16]], 0.016, 0.022); }
    for (const g of [P.body, P.cap]) blob(g, 0.56, -0.8, 0.065, 0.1); P.line.lineWidth = 0.01; P.line.beginPath(); P.line.ellipse(0.56, -0.8, 0.065, 0.1, 0, 0, TAU); P.line.stroke();
  },
  petal(P) { P.tone.fillStyle = '#fff'; for (const g of [P.body, P.tone]) { g.beginPath(); g.moveTo(0, -0.1); g.bezierCurveTo(-0.45, -0.4, -0.35, -0.95, -0.07, -0.86); g.lineTo(0, -0.76); g.lineTo(0.07, -0.86); g.bezierCurveTo(0.35, -0.95, 0.45, -0.4, 0, -0.1); g.fill(); } },
  star(P, { k = 5 }) { const r = makeRng(k); starLeaf(P.body, 0, -0.45, 0.45, 0.1); P.line.globalAlpha = 0.5; stroke(P.line, [[0, -0.1], [0, -0.75]], 0.03, 0.01); P.line.globalAlpha = 1; starLeaf(P.tone, 0, -0.45, 0.3, 0.1 + r.range(0, 0.1)); },
  ember(P) { blob(P.body, 0, -0.5, 0.42, 0.42); blob(P.cap, 0, -0.5, 0.42, 0.42); },
  flame(P) {
    const f = (g, k) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-0.5 * k, -0.05, -0.34 * k, -0.45 * k, -0.12 * k, -0.6 * k); g.bezierCurveTo(-0.12 * k, -0.45 * k, 0.0, -0.5 * k, 0.04 * k, -1 * k); g.bezierCurveTo(0.2 * k, -0.7 * k, 0.14 * k, -0.55 * k, 0.24 * k, -0.62 * k); g.bezierCurveTo(0.46 * k, -0.3 * k, 0.4 * k, -0.04, 0, 0); g.fill(); };
    f(P.body, 1); P.tone.fillStyle = '#fff'; f(P.tone, 0.66); f(P.cap, 0.36);
  },
  puff(P, { k = 1 }) { const r = makeRng(40 + k); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; blob(P.body, Math.cos(a) * 0.26, -0.5 + Math.sin(a) * 0.2, r.range(0.14, 0.24), r.range(0.13, 0.2)); } blob(P.body, 0, -0.5, 0.3, 0.24); for (let i = 0; i < 3; i++) stroke(P.tone, curve(-0.3 + i * 0.2, -0.42 - i * 0.05, -0.1 + i * 0.15, -0.62, 0.1 + i * 0.1, -0.45, 8), 0.02, 0.006); },
};
export const BEASTS = {};
export const SIZE = { roots: 0.85, wave: 0.62, gull: 0.75, ferry: 0.5, wolf: 0.54, crane: 0.6, boat: 0.56, goose: 0.6, shrine: 0.8, torii: 0.8, lantern: 0.85, sail: 0.85 };   // share of a cell one unit takes
export function carveBeasts() {
  const list = [
    ['deerWalk', 'deer', { step: 1, ph: 0 }], ['deerWalk', 'deer', { step: 1, ph: 1.57 }], ['deerWalk', 'deer', { step: 1, ph: 3.14 }], ['deerWalk', 'deer', { step: 1, ph: 4.71 }],
    ['deer', 'deer', {}], ['deerGraze', 'deer', { graze: 1 }], ['stag', 'deer', { stag: 1 }], ['goose', 'goose', { up: 1 }],
    ['wolf', 'wolf', { ph: 0 }], ['wolf', 'wolf', { ph: 1.57 }], ['wolf', 'wolf', { ph: 3.14 }], ['wolf', 'wolf', { ph: 4.71 }],
    ['crane', 'crane', { up: 0.75 }], ['crane', 'crane', { up: 0.2 }], ['crane', 'crane', { up: -0.42 }], ['goose', 'goose', { up: -0.5 }],
    ['craneStand', 'craneStand', {}], ['sail', 'sail', {}], ['boat', 'boat', {}], ['lantern', 'lantern', {}], ['shrine', 'shrine', {}], ['torii', 'torii', {}], ['petal', 'petal', {}], ['star', 'star', {}],
    ['ember', 'ember', {}], ['flame', 'flame', {}], ['puff', 'puff', { k: 1 }], ['puff', 'puff', { k: 2 }], ['rope', 'rope', {}],
    ['roots', 'roots', {}], ['wave', 'wave', {}], ['gull', 'gull', { up: 1 }], ['gull', 'gull', { up: -0.3 }], ['ferry', 'ferry', {}],
  ];
  const rows = Math.ceil(list.length / COLS), P = plates(CELL * COLS, CELL * rows);
  list.forEach(([name, fn, o], i) => {
    const cx = (i % COLS + 0.5) * CELL, cy = (Math.floor(i / COLS) + 1) * CELL - 8;
    const k = SIZE[fn] ?? 0.72;
    for (const g of P.all) { g.save(); g.beginPath(); g.rect(cx - CELL / 2 + 2, cy - CELL + 10, CELL - 4, CELL - 4); g.clip(); g.translate(cx, cy); g.scale(CELL * k, CELL * k); }
    B[fn](P, o);
    for (const g of P.all) { g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#fff'; }
    (BEASTS[name] ??= []).push(i);
  });
  return { w: P.w, h: P.h, cols: COLS, rows, data: P.pack() };
}
