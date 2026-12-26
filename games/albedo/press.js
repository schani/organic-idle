// Ink and watercolour: pressed flowers, tool vignettes, and the pieces of the hanging balance.
import { petalColours, css } from './view/palette.js';

const TAU = Math.PI * 2;
const rnd = (seed) => { let s = (seed * 2654435761) >>> 0; return () => ((s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0) / 4294967296); };
export const INK = '#2c3531';

export function bloom(ctx, l, x, y, R, { faded = 0, seed = 1, turn = 0 } = {}) {
  const c = petalColours(l), f = l.f, r = rnd((l.uid ?? 1) + seed), twice = f[5] > 0.62, n = twice ? 9 : 4 + Math.floor(f[0] * 5.99), outer = twice ? 5 : n;
  const old = (v) => { const m = v[0] * 0.3 + v[1] * 0.5 + v[2] * 0.2; return v.map((q, i) => q + (([0.5, 0.36, 0.2][i] * (0.35 + m)) - q) * faded); };
  const w = Math.tan(Math.PI / outer) * (0.55 + 0.75 * f[1]);
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn + r() * 0.5);
  const ring = (count, len, off) => {
    for (let k = 0; k < count; k++) {
      ctx.save(); ctx.rotate(((k + off) / count) * TAU + (r() - 0.5) * 0.08);
      const L = len * (0.93 + r() * 0.12), W = L * Math.min(0.62, w * 0.72), pt = f[2], g = ctx.createLinearGradient(0, 0, 0, -L);
      g.addColorStop(0, css(old(c.throat), 0.95)); g.addColorStop(0.42, css(old(c.body), 0.9)); g.addColorStop(1, css(old(c.tip), 0.88));
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(W * 0.7, -L * 0.12, W * 1.25, -L * (0.62 - 0.12 * pt), W * (0.55 * (1 - pt)), -L * (0.98 - 0.05 * (1 - pt)));
      ctx.quadraticCurveTo(0, -L * 1.04, -W * (0.55 * (1 - pt)), -L * (0.98 - 0.05 * (1 - pt)));
      ctx.bezierCurveTo(-W * 1.25, -L * (0.62 - 0.12 * pt), -W * 0.7, -L * 0.12, 0, 0);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = css(old(c.throat), 0.35); ctx.lineWidth = Math.max(0.4, R * 0.012); ctx.stroke();
      if (R > 16) for (let v = -2; v <= 2; v++) { ctx.beginPath(); ctx.moveTo(0, -L * 0.1); ctx.quadraticCurveTo(v * W * 0.26, -L * 0.45, v * W * 0.2, -L * (0.86 - Math.abs(v) * 0.08)); ctx.strokeStyle = css(old(c.throat), 0.22); ctx.lineWidth = R * 0.01; ctx.stroke(); }
      ctx.restore();
    }
  };
  ring(outer, R, 0); if (twice) ring(4, R * 0.68, 0.5);
  const h = R * (0.13 + 0.09 * f[4]); ctx.beginPath(); ctx.arc(0, 0, h, 0, TAU); ctx.fillStyle = css(old(c.heart)); ctx.fill();
  for (let i = 0; i < (R > 14 ? 16 : 0); i++) { const a = r() * TAU, q = h * Math.sqrt(r()); ctx.beginPath(); ctx.arc(Math.cos(a) * q, Math.sin(a) * q, R * 0.018, 0, TAU); ctx.fillStyle = css(old(c.throat), 0.55); ctx.fill(); }
  ctx.restore();
}

// A whole plant, flattened and dried.
export function specimen(ctx, l, w, h) {
  const r = rnd(l.uid ?? 1), f = l.f, R = Math.min(w, h) * (0.17 + 0.07 * f[4]), top = h * 0.27, cx = w * (0.46 + 0.1 * r()), foot = h * 0.93, bend = (r() - 0.5) * w * 0.3;
  const stem = (x0, y0, x1, y1, b, t) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + b, (y0 + y1) / 2, x1, y1); ctx.strokeStyle = '#6d7347'; ctx.lineWidth = t; ctx.lineCap = 'round'; ctx.stroke(); };
  const leaf = (x, y, a, L) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); const W = L * (0.12 + 0.2 * f[1]);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(W, -L * 0.25, W * 0.9, -L * 0.7, 0, -L); ctx.bezierCurveTo(-W * 0.9, -L * 0.7, -W, -L * 0.25, 0, 0);
    ctx.fillStyle = ['rgba(118,128,74,.9)', 'rgba(98,112,68,.9)', 'rgba(136,130,78,.9)'][Math.floor(r() * 3)]; ctx.fill();
    ctx.strokeStyle = 'rgba(60,66,36,.45)'; ctx.lineWidth = Math.max(0.5, L * 0.012); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L * 0.92); for (let i = 1; i < 5; i++) { const q = -L * i * 0.18; ctx.moveTo(0, q); ctx.lineTo(W * 0.55, q - L * 0.09); ctx.moveTo(0, q); ctx.lineTo(-W * 0.55, q - L * 0.09); } ctx.stroke(); ctx.restore();
  };
  const at = (t) => { const mx = (cx + w * 0.5) / 2 + bend, my = (top + foot) / 2, u = 1 - t; return [u * u * cx + 2 * u * t * mx + t * t * w * 0.5, u * u * top + 2 * u * t * my + t * t * foot]; };
  stem(cx, top, w * 0.5, foot, bend, w * 0.012);
  const pairs = 2 + Math.floor(f[3] * 3);
  for (let i = 0; i < pairs; i++) { const [x, y] = at(0.42 + (i / pairs) * 0.5), L = h * (0.13 + 0.09 * r()); leaf(x, y, 0.75 + r() * 0.5, L); leaf(x, y, -0.75 - r() * 0.5, L * 0.95); }
  const buds = 1 + Math.floor(f[6] * 2.6);
  for (let i = 0; i < buds; i++) { const [x, y] = at(0.22 + 0.17 * i), side = i % 2 ? 1 : -1, ex = x + side * w * (0.15 + 0.08 * r()), ey = y - h * (0.05 + 0.07 * r()); stem(ex, ey, x, y, 0, w * 0.007); bloom(ctx, l, ex, ey, R * (0.42 + 0.16 * r()), { faded: 0.22, seed: i + 2 }); }
  bloom(ctx, l, cx, top, R, { faded: 0.14 });
}

export function paper(ctx, w, h, tone = [246, 238, 219], seed = 3) {
  const r = rnd(seed); ctx.fillStyle = `rgb(${tone})`; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 90; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(120,96,56,.05)' : 'rgba(255,255,255,.12)'; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
}

const line = (ctx, pts, close) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath(); };
const blob = (ctx, x, y, R, col) => { ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fillStyle = col; ctx.fill(); };

// Vignettes, drawn in a unit box around 0,0.
export const VIGNETTE = {
  sow(ctx, l) { if (l) bloom(ctx, l, 0, -0.05, 0.62); },
  herd(ctx) { ctx.fillStyle = '#d9c6a2'; for (const [x, y, r] of [[-0.2, -0.05, 0.3], [0.1, -0.12, 0.32], [0.3, 0.02, 0.24], [-0.05, 0.08, 0.34]]) blob(ctx, x, y, r, '#dcc9a6'); ctx.strokeStyle = INK; ctx.lineWidth = 0.045; for (const x of [-0.28, -0.1, 0.14, 0.32]) { line(ctx, [[x, 0.3], [x, 0.58]]); ctx.stroke(); } ctx.beginPath(); ctx.ellipse(0.56, -0.02, 0.15, 0.2, 0.5, 0, TAU); ctx.fillStyle = '#443730'; ctx.fill(); ctx.strokeStyle = 'rgba(44,53,49,.55)'; ctx.lineWidth = 0.03; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-0.3 + i * 0.13, -0.05 + (i % 2) * 0.12, 0.08, 0.3, 3.4); ctx.stroke(); } },
  acorn(ctx) { ctx.save(); ctx.rotate(0.35); ctx.beginPath(); ctx.ellipse(0, 0.14, 0.27, 0.42, 0, 0, TAU); ctx.fillStyle = '#a9743a'; ctx.fill(); ctx.beginPath(); ctx.ellipse(-0.07, 0.1, 0.06, 0.25, 0.1, 0, TAU); ctx.fillStyle = 'rgba(255,235,190,.4)'; ctx.fill(); ctx.beginPath(); ctx.ellipse(0, -0.17, 0.35, 0.2, 0, 0, TAU); ctx.fillStyle = '#6a5a34'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.05; line(ctx, [[0, -0.34], [0.05, -0.6]]); ctx.stroke(); ctx.lineWidth = 0.022; for (let i = -3; i <= 3; i++) { line(ctx, [[i * 0.09, -0.3], [i * 0.07, -0.02]]); ctx.stroke(); } ctx.restore(); },
  wake(ctx) { for (const [x, y, r] of [[0.02, -0.5, 0.17], [0.2, -0.62, 0.2], [-0.14, -0.62, 0.15]]) blob(ctx, x, y, r, 'rgba(120,108,110,.55)'); line(ctx, [[-0.7, 0.5], [-0.32, 0.1], [-0.14, -0.28], [0.16, -0.28], [0.34, 0.08], [0.7, 0.5]], true); ctx.fillStyle = '#7b5a50'; ctx.fill(); line(ctx, [[-0.14, -0.28], [-0.04, -0.12], [-0.1, 0.12], [0.02, 0.02], [0.1, 0.24], [0.08, -0.1], [0.16, -0.28]], true); ctx.fillStyle = '#d4552a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; line(ctx, [[-0.7, 0.5], [-0.32, 0.1], [-0.14, -0.28], [0.16, -0.28], [0.34, 0.08], [0.7, 0.5]]); ctx.stroke(); },
  whale(ctx) { ctx.beginPath(); ctx.moveTo(-0.62, 0.05); ctx.bezierCurveTo(-0.6, -0.42, 0.15, -0.42, 0.42, -0.02); ctx.bezierCurveTo(0.5, 0.05, 0.56, -0.1, 0.52, -0.3); ctx.bezierCurveTo(0.6, -0.22, 0.66, -0.2, 0.76, -0.28); ctx.bezierCurveTo(0.74, 0, 0.5, 0.36, 0.05, 0.38); ctx.bezierCurveTo(-0.3, 0.4, -0.6, 0.35, -0.62, 0.05); ctx.fillStyle = '#41606f'; ctx.fill(); ctx.beginPath(); ctx.moveTo(-0.6, 0.14); ctx.bezierCurveTo(-0.3, 0.2, 0, 0.22, 0.3, 0.2); ctx.bezierCurveTo(0, 0.42, -0.55, 0.44, -0.6, 0.14); ctx.fillStyle = '#d5d8cc'; ctx.fill(); blob(ctx, -0.4, 0.05, 0.03, INK); ctx.strokeStyle = '#6d99a6'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(-0.42, -0.38, 0.13, -0.2, 2.6, true); ctx.moveTo(-0.18, -0.4); ctx.arc(-0.05, -0.42, 0.13, 3.3, 0.4); ctx.stroke(); },
  comet(ctx) { const g = ctx.createLinearGradient(-0.2, 0.25, 0.7, -0.6); g.addColorStop(0, 'rgba(120,180,200,.85)'); g.addColorStop(1, 'rgba(120,180,200,0)'); ctx.fillStyle = g; line(ctx, [[-0.42, 0.02], [0.72, -0.72], [0.02, 0.5]], true); ctx.fill(); blob(ctx, -0.18, 0.24, 0.3, '#d9ebec'); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.arc(-0.18, 0.24, 0.3, 0, TAU); ctx.stroke(); blob(ctx, -0.26, 0.16, 0.07, 'rgba(90,140,160,.5)'); blob(ctx, -0.08, 0.34, 0.09, 'rgba(90,140,160,.4)'); },
  moth(ctx) { for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(0, 0.05); ctx.bezierCurveTo(s * 0.25, -0.65, s * 0.85, -0.6, s * 0.66, -0.12); ctx.bezierCurveTo(s * 0.5, 0.12, s * 0.2, 0.08, 0, 0.05); ctx.fillStyle = '#d9a45a'; ctx.fill(); ctx.beginPath(); ctx.moveTo(0, 0.05); ctx.bezierCurveTo(s * 0.5, 0.05, s * 0.56, 0.42, s * 0.3, 0.55); ctx.bezierCurveTo(s * 0.12, 0.52, 0, 0.3, 0, 0.05); ctx.fillStyle = '#c07f5a'; ctx.fill(); blob(ctx, s * 0.46, -0.24, 0.1, '#5b3e4c'); blob(ctx, s * 0.46, -0.24, 0.045, '#f3e3b0'); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(0, -0.2); ctx.quadraticCurveTo(s * 0.12, -0.5, s * 0.26, -0.56); ctx.stroke(); } ctx.beginPath(); ctx.ellipse(0, 0.08, 0.07, 0.3, 0, 0, TAU); ctx.fillStyle = '#5a4634'; ctx.fill(); },
  tilt(ctx) { blob(ctx, 0, 0, 0.4, '#a9c4b4'); ctx.save(); ctx.rotate(0.42); ctx.strokeStyle = INK; ctx.lineWidth = 0.045; line(ctx, [[0, -0.75], [0, -0.4]]); ctx.stroke(); line(ctx, [[0, 0.4], [0, 0.75]]); ctx.stroke(); ctx.lineWidth = 0.03; ctx.beginPath(); ctx.ellipse(0, 0, 0.4, 0.12, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.4, 0, TAU); ctx.stroke(); ctx.restore(); ctx.beginPath(); ctx.arc(0, 0, 0.66, -1.35, -0.75); ctx.stroke(); line(ctx, [[0.42, -0.56], [0.5, -0.43], [0.35, -0.42]]); ctx.stroke(); },
  glass(ctx) { ctx.strokeStyle = '#7d5a36'; ctx.lineWidth = 0.12; ctx.lineCap = 'round'; line(ctx, [[0.24, 0.24], [0.62, 0.62]]); ctx.stroke(); blob(ctx, -0.1, -0.1, 0.42, 'rgba(214,232,226,.75)'); ctx.strokeStyle = '#a8823f'; ctx.lineWidth = 0.075; ctx.beginPath(); ctx.arc(-0.1, -0.1, 0.42, 0, TAU); ctx.stroke(); blob(ctx, -0.05, -0.04, 0.13, 'rgba(255,196,70,.9)'); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(-0.1, -0.1, 0.3, 3.4, 4.4); ctx.stroke(); },
  steeple(ctx, l) { ctx.beginPath(); ctx.ellipse(0, 0.98, 0.95, 0.34, 0, Math.PI, TAU); ctx.fillStyle = '#93a862'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.stroke(); ctx.lineCap = 'round'; for (const [c, w] of [[INK, 0.13], ['#7f9150', 0.075]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0.02, 0.7); ctx.quadraticCurveTo(0.16, 0.2, -0.02, -0.25); ctx.stroke(); } for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(0.06, 0.5); ctx.quadraticCurveTo(s * 0.3, 0.12, s * 0.56, 0.34); ctx.quadraticCurveTo(s * 0.3, 0.42, 0.06, 0.5); ctx.fillStyle = '#7f9150'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.022; ctx.stroke(); } if (l) bloom(ctx, l, -0.02, -0.34, 0.56); },
  moon(ctx) { blob(ctx, 0, 0, 0.46, '#e4dccb'); for (const [x, y, r] of [[-0.15, -0.12, 0.12], [0.17, 0.1, 0.09], [-0.05, 0.24, 0.07], [0.2, -0.2, 0.06]]) blob(ctx, x, y, r, 'rgba(130,118,100,.35)'); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.arc(0, 0, 0.46, 0, TAU); ctx.stroke(); },
  ring(ctx) { ctx.strokeStyle = '#8d9ea0'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.ellipse(0, 0, 0.74, 0.2, -0.3, Math.PI, TAU); ctx.stroke(); blob(ctx, 0, 0, 0.36, '#b9cdb8'); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.arc(0, 0, 0.36, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#8d9ea0'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.ellipse(0, 0, 0.74, 0.2, -0.3, 0, Math.PI); ctx.stroke(); },
  pod(ctx) { ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(250,246,234,.95)'; ctx.lineWidth = 0.035; for (let i = -5; i <= 5; i++) { const a = i * 0.21, x = Math.sin(a) * 0.62, y = -0.12 - Math.cos(a) * 0.5; line(ctx, [[0, 0.08], [x, y]]); ctx.stroke(); for (let k = -1; k < 2; k++) { line(ctx, [[x, y], [x + Math.sin(a + k * 0.7) * 0.13, y - Math.cos(a + k * 0.7) * 0.13]]); ctx.stroke(); } } ctx.strokeStyle = 'rgba(44,53,49,.5)'; ctx.lineWidth = 0.018; for (let i = -5; i <= 5; i++) { const a = i * 0.21; line(ctx, [[0, 0.08], [Math.sin(a) * 0.62, -0.12 - Math.cos(a) * 0.5]]); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(0, 0.04); ctx.bezierCurveTo(0.3, 0.2, 0.22, 0.62, 0, 0.74); ctx.bezierCurveTo(-0.22, 0.62, -0.3, 0.2, 0, 0.04); ctx.fillStyle = '#8a5a3a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke(); ctx.beginPath(); ctx.moveTo(-0.08, 0.2); ctx.quadraticCurveTo(-0.14, 0.4, -0.04, 0.6); ctx.strokeStyle = 'rgba(255,226,180,.55)'; ctx.lineWidth = 0.05; ctx.stroke(); },
  hand(ctx) { ctx.strokeStyle = INK; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(0, 0, 0.44, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 0.44, 0.15, 0, 0, TAU); ctx.moveTo(0, -0.44); ctx.ellipse(0, 0, 0.17, 0.44, 0, -Math.PI / 2, Math.PI * 1.5); ctx.stroke(); },
};
// The other worlds as they hang in the sky, a unit across the radius.
const orb = (ctx, fill, inside) => {
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.clip(); ctx.fillStyle = fill; ctx.fillRect(-1, -1, 2, 2); inside();
  const g = ctx.createRadialGradient(-0.4, -0.45, 0.2, 0, 0, 1.05); g.addColorStop(0, 'rgba(255,250,235,.28)'); g.addColorStop(0.55, 'rgba(255,250,235,0)'); g.addColorStop(1, 'rgba(30,30,60,.42)'); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.strokeStyle = 'rgba(44,53,49,.55)'; ctx.lineWidth = 0.025; ctx.stroke();
};
const isle = (ctx, x, y, R, seed, col) => { const r = rnd(seed); ctx.beginPath(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU, q = R * (0.8 + 0.35 * Math.sin(a * 2 + seed) * 0.5 + 0.18 * r() * (i % 14 ? 1 : 0)); ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9); } ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
const dots = (ctx, seed, n, at, cols, R = 0.045) => { const r = rnd(seed); for (let i = 0; i < n; i++) { const [x, y] = at(r); blob(ctx, x, y, R * (0.7 + 0.7 * r()), cols[Math.floor(r() * cols.length)]); } };
export const GLOBE = {
  home(ctx) { orb(ctx, '#2f83a3', () => { isle(ctx, -0.35, -0.1, 0.5, 5, '#8bb244'); isle(ctx, 0.45, 0.45, 0.48, 9, '#7ba53f'); isle(ctx, 0, -1.02, 0.5, 3, '#f4f6f4'); dots(ctx, 4, 16, (r) => [-0.35 + (r() - 0.5) * 0.7, -0.1 + (r() - 0.5) * 0.6], ['#e58bb8', '#a57ad8', '#f0ead8']); dots(ctx, 8, 14, (r) => [0.45 + (r() - 0.5) * 0.6, 0.45 + (r() - 0.5) * 0.5], ['#d2559a', '#6c8fe0']); }); },
  everdawn(ctx) { const g = ctx.createLinearGradient(-1, 0, 1, 0); g.addColorStop(0, '#f0b48c'); g.addColorStop(0.34, '#d98a68'); g.addColorStop(0.44, '#7d9a55'); g.addColorStop(0.6, '#5f8154'); g.addColorStop(0.68, '#e9eef6'); g.addColorStop(1, '#a9a6d6'); orb(ctx, g, () => dots(ctx, 6, 34, (r) => { const y = (r() - 0.5) * 1.9; return [0.05 + (r() - 0.5) * 0.24 - 0.12 * y * y, y]; }, ['#33172e', '#5c1a38', '#241a35', '#b4365e'], 0.05)); },
  driftmead(ctx) { orb(ctx, '#23988e', () => { for (const [x, y, R, s] of [[-0.45, -0.3, 0.3, 2], [0.3, 0.05, 0.36, 7], [-0.2, 0.6, 0.26, 11], [0.62, -0.55, 0.2, 4], [0.7, 0.62, 0.17, 6]]) { isle(ctx, x, y + 0.035, R * 1.12, s, 'rgba(226,250,232,.65)'); isle(ctx, x, y, R, s, '#93bd4c'); dots(ctx, s, 6, (r) => [x + (r() - 0.5) * R * 1.2, y + (r() - 0.5) * R], ['#ec6fa8', '#f0a048', '#fff2dc'], 0.04); } isle(ctx, 0.05, -1.03, 0.36, 3, '#f4f8f6'); }); },
};
// What hangs from the balance.
export const CHARM = {
  glare(ctx) { ctx.strokeStyle = '#5d93a8'; ctx.lineWidth = 0.09; ctx.lineCap = 'round'; for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate((i / 6) * TAU); line(ctx, [[0, 0], [0, -0.9]]); ctx.stroke(); line(ctx, [[-0.2, -0.72], [0, -0.5], [0.2, -0.72]]); ctx.stroke(); ctx.restore(); } blob(ctx, 0, 0, 0.2, '#e8f3f3'); },
  cloud(ctx) { for (const [x, y, r] of [[-0.45, 0.12, 0.38], [0.05, -0.18, 0.5], [0.5, 0.14, 0.36], [0, 0.2, 0.42]]) blob(ctx, x, y, r, '#fbf8f0'); ctx.strokeStyle = 'rgba(44,53,49,.6)'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(-0.45, 0.12, 0.38, 1.7, 4.4); ctx.moveTo(-0.32, -0.46); ctx.arc(0.05, -0.18, 0.5, 3.9, 6.0); ctx.moveTo(0.62, -0.2); ctx.arc(0.5, 0.14, 0.36, 5.1, 7.6); ctx.stroke(); },
  carbon(ctx) { for (const [x, y, r] of [[-0.3, 0.2, 0.42], [0.25, 0.05, 0.5], [-0.05, -0.35, 0.4]]) blob(ctx, x, y, r, 'rgba(92,80,78,.72)'); ctx.strokeStyle = 'rgba(44,53,49,.7)'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(0.1, 0, 0.3, 0.4, 4.6); ctx.stroke(); },
  star(ctx) { blob(ctx, 0, 0, 0.42, '#e9a83c'); ctx.strokeStyle = '#d08a2a'; ctx.lineWidth = 0.09; ctx.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = i % 2 ? 0.95 : 0.78; line(ctx, [[Math.cos(a) * 0.56, Math.sin(a) * 0.56], [Math.cos(a) * q, Math.sin(a) * q]]); ctx.stroke(); } },
  haze(ctx) { ctx.strokeStyle = 'rgba(110,92,84,.7)'; ctx.lineWidth = 0.14; ctx.lineCap = 'round'; for (let i = -1; i < 2; i++) { ctx.beginPath(); ctx.moveTo(-0.7, i * 0.4); ctx.bezierCurveTo(-0.3, i * 0.4 - 0.3, 0.3, i * 0.4 + 0.3, 0.7, i * 0.4); ctx.stroke(); } },
};
