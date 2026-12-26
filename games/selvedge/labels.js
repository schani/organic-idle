// Letters knotted on a 5×7 grid, woven labels, card and chalk.
import { DYES } from './motif.js';
import { makeRng } from '../../shared/rng.js';

const GLYPHS = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110', D: '11110100011000110001100011000111110',
  E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01110100011000010111100011000101110', H: '10001100011000111111100011000110001',
  I: '01110001000010000100001000010001110', J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
  M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000',
  Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100',
  U: '10001100011000110001100011000101110', V: '10001100011000110001100010101000100', W: '10001100011000110101101011101110001', X: '10001100010101000100010101000110001',
  Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111',
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111', 3: '11110000010000101110000010000111110',
  4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '01110100001000011110100011000101110', 7: '11111000010001000100010000100001000',
  8: '01110100011000101110100011000101110', 9: '01110100011000101111000010000101110',
  '.': '00000000000000000000000000110001100', '·': '00000000000000000100000000000000000', '-': '00000000000000011111000000000000000', "'": '00100001000000000000000000000000000', '+': '00000001000010011111001000010000000', '/': '00001000010001000100010001000010000',
};

/** A sewn-in label: satin ground, letters in raised thread. Returns a canvas; css size = knots × scale. */
export function woven(lines, { ground = 2, thread = 0, trim = 3, pad = 5, scale = 2, width = 0 } = {}) {
  const w = Math.max(width, ...lines.map((l) => l.length * 6 - 1)) + pad * 2, h = lines.length * 10 - 3 + pad * 2, k = Math.max(4, Math.round(scale * Math.min(2, devicePixelRatio || 1)));
  const px = new Uint8Array(w * h);
  lines.forEach((l, j) => {
    const x0 = Math.round((w - (l.length * 6 - 1)) / 2);
    [...l.toUpperCase()].forEach((ch, i) => { const g = GLYPHS[ch]; if (g) for (let n = 0; n < 35; n++) if (g[n] === '1') px[(pad + j * 10 + ((n / 5) | 0)) * w + x0 + i * 6 + (n % 5)] = 1; });
  });
  for (let x = 0; x < w; x++) for (const y of [1, h - 2]) px[y * w + x] = x % 4 < 2 ? 2 : 0;
  const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; c.style.width = `${w * scale}px`; c.style.height = `${h * scale}px`;
  const g = c.getContext('2d'), rng = makeRng(lines.join('').length * 31 + w);
  const col = [ground, thread, trim].map((d) => DYES[d].rgb);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x], [r, gg, b] = col[v], s = 0.86 + 0.2 * rng.next() + (v ? 0.06 : ((x + y * 2) % 5 === 0 ? 0.12 : -0.02)), fold = Math.min(1, 0.72 + Math.min(x, w - 1 - x) * 0.07);
    g.fillStyle = `rgb(${r * s * fold},${gg * s * fold},${b * s * fold})`; g.fillRect(x * k, y * k, k, k);
    g.fillStyle = 'rgba(0,0,0,.20)'; if (v) g.fillRect(x * k, y * k + k - 1, k, 1); else g.fillRect(x * k + k - 1, y * k, 1, k);
    g.fillStyle = 'rgba(255,255,255,.13)'; if (v) g.fillRect(x * k, y * k, k, Math.max(1, k * 0.35)); else g.fillRect(x * k, y * k, Math.max(1, k * 0.3), k);
  }
  return c;
}

/** Card stock for swing tickets, as a data URL. */
export function card(tint = [236, 224, 197]) {
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const g = c.getContext('2d'), rng = makeRng(5), img = g.createImageData(160, 160);
  for (let i = 0; i < 160 * 160; i++) { const n = (rng.next() - 0.5) * 11; for (let j = 0; j < 3; j++) img.data[i * 4 + j] = tint[j] + n; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 90; i++) { g.strokeStyle = rng.chance(0.5) ? 'rgba(120,90,50,.16)' : 'rgba(255,250,235,.4)'; g.lineWidth = 0.7; const x = rng.next() * 160, y = rng.next() * 160, a = rng.next() * 6.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5, x + Math.cos(a + 0.7) * 9, y + Math.sin(a + 0.7) * 9); g.stroke(); }
  return c.toDataURL();
}

/** A few repeats of a motif, knot by knot. slip: how far neighbouring threads may lie out of step. */
export function swatch(tile, pal, size, colour, knots = 56, slip = 0) {
  const c = document.createElement('canvas'), k = Math.max(2, Math.round((size * Math.min(2, devicePixelRatio || 1)) / knots)); c.width = c.height = knots * k; c.style.width = c.style.height = `${size}px`;
  const g = c.getContext('2d'), rng = makeRng(tile.w * 7 + tile.h);
  const off = Array.from({ length: knots }, () => Math.round((rng.next() - 0.5) * 2 * slip));
  for (let y = 0; y < knots; y++) for (let x = 0; x < knots; x++) {
    const [r, gg, b] = colour(pal[tile.get(x - (knots >> 1), (knots >> 1) - y + off[x])]), s = 0.88 + 0.2 * rng.next();
    g.fillStyle = `rgb(${r * s},${gg * s},${b * s})`; g.fillRect(x * k, y * k, k, k);
    g.fillStyle = 'rgba(20,10,5,.22)'; g.fillRect(x * k, y * k + k - 1, k, 1);
    if (k > 2) { g.fillStyle = 'rgba(20,10,5,.12)'; g.fillRect(x * k + k - 1, y * k, 1, k); g.fillStyle = 'rgba(255,245,225,.10)'; g.fillRect(x * k, y * k, k, 1); }
  }
  return c;
}
