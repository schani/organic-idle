// The chart of shapes: a hand-inked map. Hills grip the host well; blue-green is antibody; hatching is memory.
import { SG, MASK } from './sim.js';
import { makeRng } from '../../shared/rng.js';
import { css, PAPER, INK } from './palette.js';
import { trace, mix, keyForm, paperGrain } from './plates.js';
import { shortOf } from './words.js';

const TAU = Math.PI * 2, SEPIA = '#7d6348', KIND = ['plum', 'aubergine', 'vermilion'];
const dots = {};
const stipple = (n) => dots[n] ??= (() => { const r = makeRng(n), o = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.push([(i + .5 + (j & 1) * .5 + r.range(-.32, .32)) / n, (j + .5 + r.range(-.32, .32)) / n, r.next(), r.next()]); return o; })();
const at = (g, x, y) => { const u = Math.min(SG - 1.001, Math.max(0, x * SG - .5)), v = Math.min(SG - 1.001, Math.max(0, y * SG - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b, i = b * SG + a; return (g[i] * (1 - s) + g[i + 1] * s) * (1 - t) + (g[i + SG] * (1 - s) + g[i + SG + 1] * s) * t; };

export function glyph(c, kind, x, y, z, a, asleep) {
  const F = KIND[kind]; c.save(); c.translate(x, y); c.rotate(a); c.lineWidth = Math.max(1, z * .16); c.strokeStyle = css(F, 3); c.fillStyle = asleep ? PAPER : css(F, 1); c.beginPath();
  if (kind === 0) c.roundRect(-z, -z * .52, 2 * z, z * 1.04, z * .52); else if (kind === 1) c.ellipse(0, 0, z * .95, z * .8, 0, 0, TAU); else for (let k = 0; k < 6; k++) c.lineTo(Math.cos(k * TAU / 6) * z * .9, Math.sin(k * TAU / 6) * z * .9);
  c.closePath(); if (kind === 1 && !asleep) c.fillStyle = css('wax', 1); c.fill(); c.stroke();
  if (kind === 1) { c.fillStyle = css(F, asleep ? 2 : 1); c.beginPath(); c.arc(0, 0, z * .4, 0, TAU); c.fill(); }
  c.restore();
}

function inkKey(c, x, y, z, sx, sy) {
  const F = keyForm(sx, sy), L = F.len * z * 4 + 2, R = F.r * z * 4, f = F.fork * z * 4;
  c.save(); c.translate(x, y); c.strokeStyle = c.fillStyle = SEPIA; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-z * .4, 0); c.lineTo(z * .4, 0); c.moveTo(0, 0);
  if (f > .8) { c.lineTo(0, -L * .5); for (const s of [-1, 1]) { c.moveTo(0, -L * .5); c.lineTo(f * s, -L); } } else c.lineTo(0, -L); c.stroke();
  if (F.flat) { c.lineWidth = 2; c.beginPath(); c.moveTo(-R * 1.5, -L); c.lineTo(R * 1.5, -L); c.stroke(); } else for (const s of f > .8 ? [-1, 1] : [0]) { c.beginPath(); c.arc(f * s, -L, Math.max(1, R), 0, TAU); c.fill(); }
  c.restore();
}

let landOf = null, land = {};
function contours(world, n) { // the hills never move: trace them once per size
  if (landOf !== world) { landOf = world; land = {}; }
  return land[n] ??= [.52, .62, .73, .85, .95].map((l) => trace((x, y) => l - world.grip(x / n + .5, y / n + .5), n, n, n / 70));
}

// A bottle with a shape in it.
export function vial(c, x, y, z, full = 1) {
  c.save(); c.translate(x, y); c.lineJoin = 'round'; c.lineWidth = Math.max(1, z * .12); c.strokeStyle = INK; c.beginPath(); c.moveTo(-z * .28, -z * .9); c.lineTo(-z * .28, -z * .35); c.quadraticCurveTo(-z * .62, -z * .2, -z * .62, z * .25); c.lineTo(-z * .62, z * .8); c.quadraticCurveTo(-z * .6, z, -z * .4, z); c.lineTo(z * .4, z); c.quadraticCurveTo(z * .6, z, z * .62, z * .8); c.lineTo(z * .62, z * .25); c.quadraticCurveTo(z * .62, -z * .2, z * .28, -z * .35); c.lineTo(z * .28, -z * .9); c.closePath();
  c.fillStyle = '#f6f0e0'; c.fill(); if (full) { c.save(); c.clip(); c.fillStyle = css('teal', 2); c.fillRect(-z, z * (.95 - 1.05 * full), 2 * z, 2 * z); c.restore(); } c.stroke(); c.fillStyle = css('umber', 1); c.fillRect(-z * .36, -z * 1.12, z * .72, z * .26); c.strokeRect(-z * .36, -z * 1.12, z * .72, z * .26); c.restore();
}

export function drawChart(c, w, h, sim, { big = false, sel = 0, blots = [], marks = [], bottles = [], now = 0 } = {}) {
  const S = sim.state, pad = big ? 30 : 8, n = Math.min(w - pad * 2, h - pad * 2), ox = big ? pad + 6 : (w - n) / 2, oy = big ? pad - 12 : (h - n) / 2, X = (x) => ox + x * n, Y = (y) => oy + y * n;
  c.clearRect(0, 0, w, h); c.lineJoin = c.lineCap = 'round';
  c.save(); c.beginPath(); c.rect(ox, oy, n, n); c.clip();
  c.fillStyle = '#f3e9d0'; c.fillRect(ox, oy, n, n);
  c.save(); c.translate(ox + n / 2, oy + n / 2);
  const flood = (g, l, col) => { c.fillStyle = col; c.beginPath(); for (const L of trace((x, y) => l - g(x / n + .5, y / n + .5), n, n, n / 34)) { L.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.closePath(); } c.fill('evenodd'); };
  contours(sim.world, n).forEach((lines, i) => { // hills
    for (const L of lines) { if (i === 0 || i === 3) { c.fillStyle = i ? '#e2cb9d' : '#ecdcb6'; c.beginPath(); L.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p[0], p[1])); c.fill(); } }
  });
  flood((x, y) => sim.cover(x, y), .16, 'rgba(118,177,175,.42)'); flood((x, y) => sim.cover(x, y), .5, 'rgba(63,141,145,.42)');
  c.strokeStyle = SEPIA; contours(sim.world, n).forEach((lines, i) => { c.lineWidth = i % 2 ? .6 : .95; for (const L of lines) { c.beginPath(); L.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p[0], p[1])); c.stroke(); if (i === 0) { c.lineWidth = .6; c.beginPath(); for (let k = 0; k < L.length - 1; k += 2) { const [x, y] = L[k], [u, v] = L[k + 1], l = Math.hypot(u - x, v - y) || 1, z = big ? 5 : 3; c.moveTo(x, y); c.lineTo(x + (v - y) / l * z, y - (u - x) / l * z); } c.stroke(); c.lineWidth = .95; } } });
  c.restore();
  // memory: hatching
  c.strokeStyle = 'rgba(44,82,96,.55)'; c.lineWidth = big ? 1 : .8; c.beginPath();
  const gap = big ? 9 : 6.5, step = big ? 7 : 5;
  for (let d = -n; d < n; d += gap) { let on = false; for (let t = 0; t <= n; t += step) { const x = t / n, y = (t + d) / n, inn = y > 0 && y < 1 && at(sim.mem, x, y) > .12; if (inn) c[on ? 'lineTo' : 'moveTo'](X(x), Y(y)); on = inn; } } c.stroke();
  // antibody: stipple
  c.fillStyle = css('teal', 3); for (const [x, y, k, z] of stipple(big ? 74 : 34)) { const v = sim.cover(x, y); if (v > .08 + k * .8) { c.beginPath(); c.arc(X(x), Y(y), (big ? 1.1 : .75) + z * .5, 0, TAU); c.fill(); } }
  // lines of descent
  const live = S.strains.filter((s) => s && s.n + s.z > 0);
  c.lineWidth = big ? 1.1 : .8; c.strokeStyle = INK; c.globalAlpha = .6;
  for (const s of live) { const q = s.parent && sim.strain(s.parent); if (!q) continue; const ax = X(q.cx ?? q.x), ay = Y(q.cy ?? q.y), bx = X(s.cx), by = Y(s.cy), mx = (ax + bx) / 2 + (by - ay) * .18, my = (ay + by) / 2 - (bx - ax) * .18; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(mx, my, bx, by); c.stroke(); if (q.t1) { c.beginPath(); c.moveTo(ax - 2.5, ay - 2.5); c.lineTo(ax + 2.5, ay + 2.5); c.moveTo(ax + 2.5, ay - 2.5); c.lineTo(ax - 2.5, ay + 2.5); c.stroke(); } }
  c.globalAlpha = 1;
  for (const b of blots) { const t = (now - b.at) / 1.6; if (t > 1) continue; c.fillStyle = css('teal', 1); c.globalAlpha = .6 * (1 - t); c.beginPath(); for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, z = n * .07 * Math.min(1, t * 5) * (1 + .12 * Math.sin(a * 5 + b.at) + .08 * Math.sin(a * 11)); c.lineTo(X(b.x) + Math.cos(a) * z, Y(b.y) + Math.sin(a) * z); } c.fill(); c.globalAlpha = 1; }
  const order = live.sort((a, b) => a.n - b.n);
  for (const s of order) { const z = (big ? 5 : 3) + Math.min(big ? 13 : 7, Math.sqrt(s.n) * (big ? 1.35 : .8)); glyph(c, s.kind, X(s.cx), Y(s.cy), s.n ? z : z * .8, (s.id * 2.4) % 1.6 - .8, !s.n); if (s.tr & MASK && !s.bare) { c.strokeStyle = css(s.kind ? 'mustard' : 'sage', 1); c.lineWidth = big ? 3 : 2; c.setLineDash([3, 3]); c.beginPath(); c.arc(X(s.cx), Y(s.cy), z + 2.5, 0, TAU); c.stroke(); c.setLineDash([]); } if (s.id === sel) { c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.arc(X(s.cx), Y(s.cy), z + 6, .3, TAU + .1); c.stroke(); } }
  if (big) {
    c.font = 'italic 14px Alegreya'; c.textBaseline = 'middle'; const put = [];
    for (const s of order.reverse()) {
      if (put.length > 13 && s.id !== sel) break;
      const t = shortOf(s), tw = c.measureText(t).width, z = 8 + Math.min(13, Math.sqrt(s.n) * 1.35), right = X(s.cx) + z + tw < ox + n - 6, x = right ? X(s.cx) + z : X(s.cx) - z - tw, y = Y(s.cy);
      if (s.id !== sel && put.some((q) => Math.abs(q[1] - y) < 15 && x < q[0] + q[2] && q[0] < x + tw)) continue;
      put.push([x, y, tw]); c.lineWidth = 3.5; c.strokeStyle = 'rgba(243,233,208,.85)'; c.strokeText(t, x, y); c.fillStyle = INK; c.fillText(t, x, y);
    }
  }
  for (const b of bottles) vial(c, X(b.x), Y(b.y), big ? 11 : 7);
  for (const q of marks) { c.strokeStyle = INK; c.lineWidth = big ? 1.8 : 1.4; const z = big ? 26 : 13; c.beginPath(); for (let t = 0; t <= 1.08; t += .04) { const a = t * TAU - 1 + q.y * 9; c.lineTo(X(q.x) + Math.cos(a) * z * (1 + .04 * t), Y(q.y) + Math.sin(a) * z * (1 + .04 * t)); } c.stroke(); if (q.t) { c.font = `italic ${big ? 16 : 14}px Alegreya`; c.textBaseline = 'middle'; const tw = c.measureText(q.t).width, lx = Math.min(Math.max(X(q.x) - tw / 2, ox + 4), ox + n - tw - 4), ly = Y(q.y) + (q.y > .5 ? -z - 10 : z + 11); c.lineWidth = 4; c.strokeStyle = 'rgba(243,233,208,.92)'; c.strokeText(q.t, lx, ly); c.fillStyle = INK; c.fillText(q.t, lx, ly); } }
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = .5; c.fillStyle = c.createPattern(paperGrain(), 'repeat'); c.fillRect(ox, oy, n, n); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.restore();
  c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(ox, oy, n, n); c.lineWidth = .6; c.strokeRect(ox - 3, oy - 3, n + 6, n + 6);
  if (big) for (let k = 0; k <= 8; k++) { inkKey(c, X((k + .5) / 9), oy + n + 24, 11, (k + .5) / 9, .5); inkKey(c, ox - 18, Y((k + .5) / 9) + 6, 11, .5, (k + .5) / 9); }
  return { ox, oy, n };
}
