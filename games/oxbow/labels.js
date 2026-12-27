// Lettering, neatline and north arrow, on a 2D canvas above the press. The lettering is kept on a sheet of its own,
// so that what moves over it (flags, pencil, pen) can be drawn again without it.
import { MX } from './valley.js';
import { RIB, M } from './sim.js';
import { W } from './river.js';
import { SEA } from './mouths.js';

const ROMAN = '"Ox Roman"', ITALIC = 'italic', GOTHIC = '"Ox Gothic"';
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function makeLabels(canvas, v) {
  const top = canvas.getContext('2d'), sheet = document.createElement('canvas'), g = sheet.getContext('2d');
  const set = new Map();                 // key → label
  let widths = new Map(), w = 0, h = 0, dpr = 1, due = 0, rush = true, dirty = true, awake = true, planning = null, numbered = -1, numbers = [], legible = [], lastCam = '', busy = [];
  const width = (font, ch) => { const k = font + ch; let q = widths.get(k); if (q === undefined) { g.font = font; q = g.measureText(ch).width; widths.set(k, q); } return q; };
  const measure = (font, text, gap) => { let t = 0; for (const ch of text) t += width(font, ch) + gap; return t - gap; };

  // glyph positions along a screen polyline, starting at arc `from`, `lift` pixels to its left
  function along(pts, font, text, gap, from, lift) {
    const out = [];
    let i = 0, at = 0, seg = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), pos = from;
    for (const ch of text) {
      const cw = width(font, ch), mid = pos + cw / 2;
      while (at + seg < mid && i < pts.length - 2) { at += seg; i++; seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); }
      const f = (mid - at) / (seg || 1), ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const p = Math.max(0, i - 1), q = Math.min(pts.length - 1, i + 2), a = Math.atan2(pts[q][1] - pts[p][1], pts[q][0] - pts[p][0]);
      out.push({ ch, x: ax + (bx - ax) * f + Math.sin(a) * lift, y: ay + (by - ay) * f - Math.cos(a) * lift, a, w: cw });
      pos += cw + gap;
    }
    return out;
  }
  const smooth = (pts, n) => { for (let k = 0; k < n; k++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4] : p)); return pts; };

  // ---- collision, by circles ----
  let taken = [], claimed = [];         // claimed: by the plan in hand
  const inFrame = (x, y, r) => { const [fx, fy, fw, fh] = v.frame; return x - r > fx + 5 && y - r > fy + 5 && x + r < fx + fw - 5 && y + r < fy + fh - 5 && !busy.some(([bx, by, bw, bh]) => x + r > bx && x - r < bx + bw && y + r > by && y - r < by + bh); };
  const free = (c) => c.every(([x, y, r]) => inFrame(x, y, r) && claimed.every(([a, b, q]) => (a - x) ** 2 + (b - y) ** 2 > (q + r) ** 2 * 0.86));
  const discs = (gl, r) => gl.filter((_, i) => i % 2 === 0 || i === gl.length - 1).map((q) => [q.x, q.y, r]);

  function placeCurve(l, sim) { // along the lake, on whichever stretch and side reads best
    const p = l.src.p, raw = [];
    for (let i = 0; i < p.length; i += 2) raw.push(v.toScreen(p[i], p[i + 1]));
    const need = measure(l.font, l.text, l.gap), lane = (l.src.w ?? W) * 0.5 * v.k * Math.max(1, 0.62 / v.k) + 2 + l.size * 0.36;
    let best = null;
    for (const flip of [false, true]) {
      const pts = smooth(flip ? raw.slice().reverse() : raw, 6);
      let total = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (total < need * 0.8) continue;
      for (let f = 0; f <= 10; f++) for (const [n, lift] of [lane, -lane, lane * 1.8, -lane * 1.8].entries()) {
        const gl = along(pts, l.font, l.text, l.gap, ((Math.max(0, total - need)) * f) / 10, lift);
        const upright = gl.reduce((a, q) => a + Math.cos(q.a), 0) / gl.length;
        if (upright < 0.45) continue;
        let bend = 0, tight = false;
        for (let i = 1; i < gl.length; i++) { const d = Math.hypot(gl[i].x - gl[i - 1].x, gl[i].y - gl[i - 1].y), want = (gl[i].w + gl[i - 1].w) / 2 + l.gap; if (d < want * 0.8 || d > want * 1.45) tight = true; bend += Math.abs(Math.sin(gl[i].a - gl[i - 1].a)); }
        if (tight) continue;
        const c = discs(gl, l.size * (0.5 + (l.room ?? 0)));
        if (!free(c)) continue;
        const wet = gl.reduce((a, q) => { const [x, y] = v.toWorld(q.x, q.y), k = sim.cellAt(x, y); return a + (k >= 0 && sim.f.dist[k] < 12 ? 1 : 0); }, 0) / gl.length;
        const score = upright * 1.4 - bend * 0.5 - wet * 3.2 - (n > 1 ? 0.25 : 0), slot = (flip ? 100 : 0) + f * 4 + n, held = score + (l.slot === slot ? 0.35 : 0);
        if (!best || held > best.score) best = { score: held, glyphs: gl, c, slot };
      }
    }
    return best && best.score > -0.4 ? best : null;
  }

  function placeTown(l, sim) {
    const t = l.src, [x, y] = v.toScreen(t.x, t.y), need = measure(l.font, l.text, l.gap), r = (6 + Math.sqrt(Math.min(80, t.pop / 13)) * 1.5) * Math.max(0.75, v.k) + 3;
    let best = null;
    [[r, l.size * 0.32, 0], [-r - need, l.size * 0.32, 0.15], [-need / 2, -r - 2, 0.1], [-need / 2, r + l.size * 0.75, 0.12], [r * 0.7, -r * 0.6, 0.1], [r * 0.7, r * 0.6 + l.size * 0.6, 0.1], [-need - r * 0.7, -r * 0.6, 0.2], [-need - r * 0.7, r * 0.6 + l.size * 0.6, 0.2]].forEach(([dx, dy, pen], i) => {
      const gl = [];
      let q = x + dx;
      for (const ch of l.text) { const cw = width(l.font, ch); gl.push({ ch, x: q + cw / 2, y: y + dy - l.size * 0.32, a: 0, w: cw }); q += cw + l.gap; }
      const c = discs(gl, l.size * 0.48);
      if (!free(c)) return;
      const wet = gl.reduce((a, p) => { const [wx, wy] = v.toWorld(p.x, p.y), k = sim.cellAt(wx, wy); return a + (k >= 0 && sim.f.dist[k] < 12 ? 1 : 0); }, 0) / gl.length;
      const score = 1 - pen - wet * 2.2 + (l.slot === i ? 0.35 : 0);
      if (!best || score > best.score) best = { score, glyphs: gl, c, slot: i };
    });
    return best;
  }

  function placeRiver(l, sim) { // the river's name, large and loose, across the bottoms
    const { valley, f } = sim, need = measure(l.font, l.text, l.gap);
    let best = null;
    for (let f0 = 0; f0 < 9; f0++) for (const lane of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const x0 = 90 + f0 * 130, pts = [];
      for (let x = x0; x < Math.min(MX - 60, x0 + (need / v.k) * 1.35); x += 25) { const a = valley.top(x), b = valley.bottom(x); pts.push(v.toScreen(x, a + (b - a) * (lane + 0.05 * Math.sin(x / 140 + f0)))); }
      if (pts.length < 6) continue;
      const line = smooth(pts, 12), gl = along(line, l.font, l.text, l.gap, 0, 0);
      const c = discs(gl, l.size * 0.55);
      if (!free(c)) continue;
      const wet = gl.reduce((a, q) => { const [x, y] = v.toWorld(q.x, q.y), k = sim.cellAt(x, y); return a + (k >= 0 ? (f.dist[k] < 16 ? 1.6 : 0) + (sim.wet[k] > 1000 ? 0.8 : 0) + 0.7 * (1 - f.veg[k] / M) + (sim.valley.upland[k] || sim.water.covers(k) ? 3 : 0) : 5); }, 0) / gl.length;
      const score = -wet + (l.slot === f0 * 10 + lane ? 0.12 : 0);
      if (!best || score > best.score) best = { score, glyphs: gl, c, slot: f0 * 10 + lane };
    }
    return best && best.score > -1.1 ? best : null;
  }

  // Names that lie over what is not land: letters set one under another down the ice, or wide across open water.
  function placeCover(l, sim) {
    const need = measure(l.font, l.text, l.gap), ice = sim.kind === 'forks', R = l.size * 0.6;
    let best = null;
    for (let u = 0; u < 7; u++) for (let q = 0; q < 9; q++) {
      const pts = [];
      if (ice) { const x = 34 + u * 11, y0 = 940 - q * 40; for (let y = y0; y > Math.max(40, y0 - (need / v.k) * 1.2); y -= 20) pts.push(v.toScreen(x + 7 * Math.sin(y / 90), y)); }
      else { const x0 = 780 + u * 90, y0 = 90 + q * 100; for (let x = x0; x < Math.min(MX - 20, x0 + (need / v.k) * 1.2); x += 20) pts.push(v.toScreen(x, y0 + 26 * Math.sin((x - x0) / 150 + q))); }
      if (pts.length < 5) continue;
      const gl = along(smooth(pts, 8), l.font, l.text, l.gap, 0, 0), c = discs(gl, R);
      if (!free(c)) continue;
      const dry = gl.reduce((a, p) => { const [x, y] = v.toWorld(p.x, p.y); let n = 0; for (const [dx, dy] of [[0, 0], [22, 0], [-14, 0], [0, 26], [0, -26]]) { const k = sim.cellAt(x + dx, y + dy); n += k < 0 || !sim.water.covers(k); } return a + n; }, 0) / gl.length;
      const slot = u * 10 + q, score = -dry - 0.02 * u + (l.slot === slot ? 0.3 : 0);
      if (!best || score > best.score) best = { score, glyphs: gl, c, slot };
    }
    return best && best.score > -0.5 ? best : null;
  }

  // Fathoms, where the sea is open.
  function sound(sim) {
    for (let j = 0; j < 9; j++) for (let i = 0; i < 15; i++) {
      const h = Math.sin(i * 127.1 + j * 311.7 + sim.s.seed) * 43758.5453, r = h - Math.floor(h), x = 70 + i * 104 + 60 * (r - 0.5), y = 70 + j * 106 + 54 * (((r * 57) % 1) - 0.5), c = sim.cellAt(x, y);
      if (c < 0 || [0, 3, -3, 384, -384].some((d) => sim.f.rise[c + d] === undefined || sim.f.rise[c + d] > SEA - 90)) continue;
      numbers.push({ x, y, text: String(Math.max(1, Math.round((SEA - sim.f.rise[c]) / 95))), a: 0, sea: true });
    }
  }

  // Stage numbers sit on courses that still show.
  function renumber(sim) {
    const rs = sim.s.ribbons;
    numbers = [];
    if (sim.kind === 'mouths') sound(sim);
    for (let r = rs.length - 3; r >= 0; r -= 1) {
      const p = rs[r].p, n = p.length / 2;
      let got = 0;
      for (let t = 0; t < 7 && got < 1; t++) {
        const i = 4 + ((rs[r].k * 37 + t * 53) % Math.max(1, n - 8)), x = RIB(p[i * 2]), y = RIB(p[i * 2 + 1]);
        if (x < 40 || x > MX - 40 || sim.near(x, y).d < 16 || numbers.some((q) => Math.hypot(q.x - x, q.y - y) < 95)) continue;
        let seen = true;
        for (let k = r + 1; k < rs.length && seen; k++) { const q = rs[k].p; for (let j = 0; j < q.length; j += 2) if (Math.abs(RIB(q[j]) - x) < 9 && Math.abs(RIB(q[j + 1]) - y) < 9) { seen = false; break; } }
        if (!seen) continue;
        const a = Math.atan2(p[i * 2 + 3] - p[i * 2 - 1], p[i * 2 + 2] - p[i * 2 - 2]);
        numbers.push({ x, y, text: String(rs[r].k + 1), a }); got++;
      }
    }
  }

  // One label at a time, the weightiest first; it stops for breath after each.
  function* plan(sim) {
    const s = sim.s, seen = new Set(), z = clamp(v.zoom ** 0.35, 1, 1.7) * (v.turned ? 0.86 : 1), want = [];
    const add = (key, spec) => { seen.add(key); let l = set.get(key); if (!l) { l = { key, a: 0, n: 0, slot: -1 }; set.set(key, l); } Object.assign(l, spec); want.push(l); };
    for (const t of s.towns) if (t.known) { const size = Math.round((t.pop > 700 ? 15 : t.pop > 300 ? 14 : t.pop > 90 ? 13 : 12) * z * 2) / 2; add(t.id, { text: t.pop > 700 ? t.name.toUpperCase() : t.name, size: t.pop > 700 ? size * 0.88 : size, gap: t.pop > 700 ? 1.1 : 0.15, font: `${t.pop > 700 ? 13 * z : size}px ${ROMAN}`, ink: v.pal.ink, src: t, place: placeTown, rank: 1000 + t.pop }); }
    const room = Math.round(7 * v.zoom ** 1.6), lakes = s.lakes.filter((l) => l.known && l.fill < 0.75 && l.len > 100).sort((a, b) => b.len * (1 - b.fill) - a.len * (1 - a.fill)).slice(0, room); // a full sheet cannot carry every name
    for (const l of lakes) { const size = Math.round((l.len > 420 ? 14 : 13) * z * 2) / 2; add(l.id, { text: l.name, size, gap: 0.7, room: v.zoom < 1.6 ? 0.5 : 0, font: `${ITALIC} ${size}px ${ROMAN}`, ink: v.pal.blue, src: l, place: placeCurve, rank: 200 + l.len * (1 - l.fill) }); }
    for (const q of s.sites.slice(-5)) if (s.t - q.t < 500) add(`x${q.name}${q.t}`, { text: `${q.name} (lost)`, size: 12 * z, gap: 0.2, font: `${ITALIC} ${12 * z}px ${ROMAN}`, ink: v.pal.red, src: { x: q.x, y: q.y, pop: 1 }, place: placeTown, rank: 100 - (s.t - q.t) / 20 });
    for (const q of s.wrecks) add(`w${q.name}${q.t}`, { text: `wreck of the ${q.name}`, size: 12 * z, gap: 0.2, font: `${ITALIC} ${12 * z}px ${ROMAN}`, ink: v.pal.ink, src: { x: q.x, y: q.y, pop: 1 }, place: placeTown, rank: 60 });
    for (const q of s.groves) add(`g${q.t}${q.x}`, { text: q.name, size: 12.5 * z, gap: 0.8, font: `${ITALIC} ${12.5 * z}px ${ROMAN}`, ink: v.pal.red, src: { x: q.x, y: q.y + 20, pop: 1 }, place: placeTown, rank: 300 });
    for (const q of sim.water.streams()) if (q.known) { const size = Math.round(13 * z * 2) / 2; add(`s${q.id}`, { text: q.name, size, gap: 0.8, font: `${ITALIC} ${size}px ${ROMAN}`, ink: v.pal.blue, src: q, place: placeCurve, rank: 900 + 2000 * q.q }); }
    if (sim.kind !== 'valley' && v.zoom < 2.4) { const ice = sim.kind === 'forks', size = (ice ? 22 : 30) * z * (v.turned ? 0.66 : 1); add('cover', { text: ice ? `The ${sim.ground.ices[s.seed % 5]} Ice`.toUpperCase() : `${sim.ground.seas[s.seed % 5]}`.toUpperCase(), size, gap: 0.48 * size, font: `${ITALIC} ${size}px ${ROMAN}`, ink: v.pal.blue, faint: 0.75, src: null, place: placeCover, rank: 6000 }); }
    if (v.zoom < 1.8) add('river', { text: `${s.name} River`.toUpperCase(), size: 25 * z, gap: 17 * z, font: `${ITALIC} ${25 * z}px ${ROMAN}`, ink: v.pal.blue, faint: 0.8, src: null, place: placeRiver, rank: 5000 });
    claimed = furniture.keep.slice();
    for (const t of s.towns) { const [x, y] = v.toScreen(t.x, t.y); claimed.push([x, y, (4 + Math.sqrt(Math.min(80, t.pop / 13)) * 1.2) * v.k]); }
    want.sort((a, b) => b.rank - a.rank);
    for (const l of want) {
      const r = l.place(l, sim);
      yield;
      l.want = !!r;
      if (!r) continue;
      if (l.glyphs && l.a > 0.05 && r.slot !== undefined && l.slot !== r.slot && l.slot !== -1) { l.next = r; l.want = false; if (l.a < 0.1) take(l, r); } else take(l, r);
      claimed.push(...r.c);
    }
    taken = claimed;
    sift();
    for (const [k, l] of set) if (!seen.has(k)) { l.want = false; l.gone = true; }
  }
  function sift() { // the numbers no label lies over
    const was = legible;
    legible = v.turned ? [] : numbers.filter((q) => { const [x, y] = v.toScreen(q.x, q.y); return inFrame(x, y, 5) && !taken.some(([a, b, r]) => (a - x) ** 2 + (b - y) ** 2 < (r + 5) ** 2); });
    if (was.length !== legible.length || was.some((q, i) => q !== legible[i])) dirty = true;
  }
  const still = (a, b) => a?.length === b.length && a.every((p, i) => { const q = b[i]; return p.ch === q.ch && p.w === q.w && Math.abs(p.x - q.x) < 0.25 && Math.abs(p.y - q.y) < 0.25 && Math.abs(p.a - q.a) < 0.02; });
  const take = (l, r) => { if (still(l.glyphs, r.glyphs)) { l.slot = r.slot ?? 0; l.next = null; return; } l.glyphs = r.glyphs; l.slot = r.slot ?? 0; l.next = null; dirty = true; };

  function text(l) {
    const a = l.a * (l.faint ?? 1), n = Math.min(l.glyphs.length, l.n);
    g.font = l.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const pass of [0, 1]) for (let i = 0; i < n; i++) {
      const q = l.glyphs[i], c = Math.cos(q.a), s = Math.sin(q.a);
      g.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, q.x * dpr, q.y * dpr);
      if (!pass) { g.strokeStyle = `rgba(${v.pal.halo}${0.72 * a})`; g.lineWidth = l.size * 0.24; g.strokeText(q.ch, 0, 0); } else { g.globalAlpha = a; g.fillStyle = l.ink; g.fillText(q.ch, 0, 0); if (dpr < 1.5 && l.size < 16) { g.strokeStyle = l.ink; g.lineWidth = 0.28; g.strokeText(q.ch, 0, 0); } g.globalAlpha = 1; }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const degrees = (from, q) => { const m = from * 60 - q * 2; return `${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′`; };
  function neatline() {
    const [x, y, fw, fh] = v.frame, small = v.w < 700, t = small ? 3 : 5;
    g.strokeStyle = v.pal.ink; g.fillStyle = v.pal.ink;
    g.lineWidth = 0.7; g.strokeRect(x, y, fw, fh);
    g.strokeRect(x - t, y - t, fw + 2 * t, fh + 2 * t);
    g.lineWidth = small ? 1.2 : 2; g.strokeRect(x - t - 2.5, y - t - 2.5, fw + 2 * t + 5, fh + 2 * t + 5);
    // the zebra border counts map distance; it moves with the sheet
    const a = v.toWorld(x, y), b = v.toWorld(x + fw, y + fh), P = v.zoom > 2.4 ? 25 : 50;
    const bars = (from, to, at) => { const lo = Math.min(from, to), hi = Math.max(from, to); for (let q = Math.floor(lo / P); q * P < hi; q++) at(q, Math.max(lo, q * P), Math.min(hi, (q + 1) * P)); };
    g.font = `10.5px ${GOTHIC}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const X = (u) => (v.turned ? v.toScreen(0, u)[0] : v.toScreen(u, 0)[0]), Y = (u) => (v.turned ? v.toScreen(u, 0)[1] : v.toScreen(0, u)[1]);
    bars(v.turned ? a[1] : a[0], v.turned ? b[1] : b[0], (q, u0, u1) => {
      const p = X(u0), r = X(u1);
      if (q & 1) { g.fillRect(Math.min(p, r), y - t, Math.abs(r - p), t); g.fillRect(Math.min(p, r), y + fh, Math.abs(r - p), t); }
      if (!small && q % 4 === 0 && u0 === q * P && p > x + 20) g.fillText(degrees(92, q), p, y - t - 10);
    });
    bars(v.turned ? a[0] : a[1], v.turned ? b[0] : b[1], (q, u0, u1) => {
      const p = Y(u0), r = Y(u1);
      if (q & 1) { g.fillRect(x - t, p, t, r - p); g.fillRect(x + fw, p, t, r - p); }
      if (!small && q % 4 === 0 && u0 === q * P && p > y + 20) for (const s of [-1, 1]) { g.save(); g.translate(s < 0 ? x - t - 10 : x + fw + t + 10, p); g.rotate((s * Math.PI) / 2); g.fillText(degrees(35, q), 0, 0); g.restore(); }
    });
  }

  function arrow(x, y, r) { // north
    g.save(); g.translate(x, y); if (v.turned) g.rotate(Math.PI / 2);
    g.strokeStyle = g.fillStyle = v.pal.ink; g.lineWidth = 0.8;
    g.beginPath(); g.arc(0, 0, r * 0.52, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.46, 0, 7); g.stroke();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46); g.lineTo(Math.cos(a) * r * (i % 4 ? 0.41 : 0.36), Math.sin(a) * r * (i % 4 ? 0.41 : 0.36)); g.stroke(); }
    for (const [n, R, q] of [[4, 0.42, 0.785], [4, 0.72, 0]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + q - Math.PI / 2, L = i === 0 && !q ? r * 1.0 : r * R, b = r * (q ? 0.09 : 0.12), t = [Math.cos(a) * L, Math.sin(a) * L];
      for (const s of [-1, 1]) { const c = a + s * 0.785; g.beginPath(); g.moveTo(0, 0); g.lineTo(...t); g.lineTo(Math.cos(c) * b * 1.41, Math.sin(c) * b * 1.41); g.closePath(); if (s > 0) g.fill(); else { g.fillStyle = v.pal.card; g.fill(); g.fillStyle = v.pal.ink; } g.stroke(); }
    }
    g.font = `${r * 0.36}px ${ROMAN}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('N', 0, -r * 1.08);
    g.restore();
  }

  const furniture = {
    ghost: null, compass: null, extra: null, keep: [], // keep: places the pen has spoken for, [x, y, r]
    title(c, sim, box) { // the lettering a proof carries in place of the furniture
      const name = `THE ${sim.s.name.toUpperCase()} RIVER`, year = `Surveyed to the year ${sim.s.t.toLocaleString('en-US')}`;
      c.fillStyle = c.strokeStyle = v.pal.ink; c.textBaseline = 'alphabetic';
      const put = (font, t, x, y, gap = 0) => { c.font = font; c.letterSpacing = `${gap}px`; c.fillText(t, x + (c.textAlign === 'center' ? gap / 2 : 0), y); c.letterSpacing = '0px'; };
      if (!box) {
        const [x, y, fw, fh] = v.frame;
        c.textAlign = 'left'; put(`15px ${ROMAN}`, name, x, y + fh + 26, 0.6); c.textAlign = 'right'; put(`${ITALIC} 12.5px ${ROMAN}`, year, x + fw, y + fh + 26);
        return;
      }
      const [x, y, bw, bh] = box, m = x + bw / 2;
      c.lineWidth = 1; c.strokeRect(x, y, bw, bh); c.lineWidth = 0.6; c.strokeRect(x + 3.5, y + 3.5, bw - 7, bh - 7);
      c.textAlign = 'center';
      put(`9.5px ${GOTHIC}`, sim.ground.survey.toUpperCase(), m, y + 26, 1.2);
      c.font = `27px ${ROMAN}`; c.letterSpacing = '1.5px'; const fit = Math.min(1, (bw - 40) / c.measureText(name).width);
      put(`${27 * fit}px ${ROMAN}`, name, m, y + 58, 1.5 * fit);
      put(`${ITALIC} 14.5px ${ROMAN}`, sim.ground.sub, m, y + 80);
      c.fillRect(m - 27, y + 91, 54, 0.7); c.fillRect(m - 27, y + 94, 54, 0.7);
      put(`13.5px ${ROMAN}`, year, m, y + 115);
      const mile = 30 * v.k, L = 5 * mile * Math.max(1, Math.round(150 / (5 * mile))), n = 5, miles = L / mile; // thirty map units to the mile
      for (let i = 0; i < n; i++) { c.strokeRect(m - L / 2 + (i * L) / n, y + 133, L / n, 5); c.fillRect(m - L / 2 + (i * L) / n, y + 133 + (i & 1 ? 2.5 : 0), L / n, 2.5); }
      put(`11px ${GOTHIC}`, '0', m - L / 2, y + 151); put(`11px ${GOTHIC}`, String(miles), m + L / 2, y + 151); put(`9px ${GOTHIC}`, 'MILES', m, y + 151, 0.8);
    },
    busy(rects) { const was = busy; busy = rects; rush = true; return was; },
    size(W_, H_, d) { w = W_; h = H_; dpr = d; canvas.width = sheet.width = Math.round(w * d); canvas.height = sheet.height = Math.round(h * d); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; dirty = rush = true; },
    adopt() { set.clear(); numbered = -1; dirty = rush = true; },
    fonts() { widths = new Map(); dirty = rush = true; },
    wake() { awake = true; }, // something over the lettering has changed
    draw(h_, dt, now, alpha) {
      const sim = h_.sim, c = `${v.k.toFixed(4)},${v.cx.toFixed(1)},${v.cy.toFixed(1)}`;
      if (c !== lastCam) { lastCam = c; dirty = rush = true; for (const l of set.values()) l.slot = -1; }
      due -= dt;
      if (rush || (due <= 0 && !planning)) { due = 0.7; planning = plan(sim); }
      for (let i = 0; planning && (rush || i < 2); i++) if (planning.next().done) planning = null;
      rush = false;
      if (numbered !== sim.s.stage) { numbered = sim.s.stage; renumber(sim); sift(); }
      for (const [k, l] of set) {
        const to = l.want ? 1 : 0;
        if (l.a !== to) { l.a = clamp(l.a + (to > l.a ? dt : -dt) / 0.45, 0, 1); dirty = true; }
        if (l.want && l.glyphs && l.n < l.glyphs.length) { l.n += dt * 22; dirty = true; }
        if (!l.want && l.a <= 0) { if (l.next) take(l, l.next), (l.want = true); else if (l.gone) set.delete(k); }
      }
      if (!dirty && !awake && !this.ghost) return;
      if (dirty) letter();
      dirty = awake = false;
      top.setTransform(1, 0, 0, 1, 0, 0); top.clearRect(0, 0, canvas.width, canvas.height); top.drawImage(sheet, 0, 0);
      top.setTransform(dpr, 0, 0, dpr, 0, 0);
      top.save(); top.beginPath(); top.rect(...v.frame); top.clip();
      this.extra?.(top);
      if (this.ghost) { top.setTransform(dpr, 0, 0, dpr, 0, 0); this.ghost(top, now); }
      top.restore();
    },
  };

  function letter() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (v.chrome) neatline();
    g.save(); g.beginPath(); g.rect(...v.frame); g.clip();
    const small = `${9 * clamp(v.zoom ** 0.5, 1, 1.8)}px ${GOTHIC}`, deep = `${ITALIC} ${13 * clamp(v.zoom ** 0.5, 1, 1.8)}px ${ROMAN}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const q of legible) { const [x, y] = v.toScreen(q.x, q.y); g.font = q.sea ? deep : small; g.fillStyle = q.sea ? v.pal.blue : v.pal.ink; g.globalAlpha = 0.85; g.fillText(q.text, x, y + 0.5); g.globalAlpha = 1; }
    for (const l of [...set.values()].sort((a, b) => b.rank - a.rank)) if (l.glyphs && l.a > 0.01) text(l);
    if (furniture.compass && v.chrome) arrow(...furniture.compass);
    g.restore();
  }
  return furniture;
}
