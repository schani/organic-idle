import { makePress } from './print.js';
import { course, strokes, bluffs, grid } from './geometry.js';
import { G } from './glyphs.js';
import { MX, MY, CELL, NX, NY, NC, noise } from './valley.js';
import { RIB, M } from './sim.js';
import { makeLabels } from './labels.js';
import { PALETTES } from './palettes.js';
import { SEA } from './mouths.js';
import { YEARS } from './threads.js';

const PATTERN = [0, 1, 0, 0, 3, 0, 0, 2, 0, 4, 0, 1, 0];
export const KIND = { valley: 0, forks: 1, mouths: 2 };
const ribbonInk = (pal, k) => pal.ribbons[(k * 5) % pal.ribbons.length];
export function cssInk(place, k, f = 0.9) {
  const pal = PALETTES[place], [c, o, t] = ribbonInk(pal, k), lay = (u, ink, q) => u.map((v, i) => v * (1 - q + q * ink[i]));
  const col = lay(lay(lay(pal.paper, pal.tints[1], o * f), pal.tints[0], c * f), pal.tints[2], t * f);
  return `rgb(${col.map((v) => Math.round(v * 255)).join(',')})`;
}
const rnd = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 11, 668265263); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function makeView(canvas, overlay) {
  const press = makePress(canvas), { gl } = press;
  const cam = { mat: new Float32Array(4), ox: 0, oy: 0, px: 1, w: 0, h: 0, frame: [0, 0, 0, 0] };
  const v = {
    cam, dpr: 1, k: 1, zoom: 1, cx: MX / 2, cy: MY / 2, turned: false, frame: [0, 0, 0, 0], blanks: [], glow: -1, chrome: true, sym: 1, pal: PALETTES.valley, place: 'valley',
    toScreen: (x, y) => { const m = cam.mat, d = v.dpr; return [(m[0] * x + m[2] * y + cam.ox) / d, (m[1] * x + m[3] * y + cam.oy) / d]; },
    toWorld: (sx, sy) => { const m = cam.mat, X = sx * v.dpr - cam.ox, Y = sy * v.dpr - cam.oy, det = m[0] * m[3] - m[1] * m[2]; return [(m[3] * X - m[2] * Y) / det, (-m[1] * X + m[0] * Y) / det]; },
  };
  const labels = makeLabels(overlay, v);
  const ribbons = new Map(), lakes = new Map();
  const mesh = { river: press.channel(), spots: press.course(), boats: press.marks(), bluff: press.stroke(), grid: press.stroke(), dykes: press.stroke(true), wood: press.marks(), works: press.marks(), willow: press.marks(), plots: press.marks(), marsh: press.marks() };
  const groundTex = new Uint8Array(NC * 4), groundNow = new Uint8Array(NC * 4), floodNow = new Float32Array(NC), floodTex = new Uint8Array(NC), vegNow = new Float32Array(NC);
  const edge = new Float32Array(NC), edgeTex = new Float32Array(NC), riseNow = new Float32Array(NC);
  // stale: the still sheet is out of date. all: something besides the moving water is. stirred: how far that has run since it was last printed, in pixels
  let edition = 0, first = true, simNow = null, slow = 0, slower = 0, stale = 0, all = 0, stirred = 0, year = '', quality = 1, flooded = false, blanked = null, plotFade = new Map();
  let markBuf = new Float32Array(8 * 6000), markN = 0;
  const mark = (x, y, size, rot, glyph, ink, a) => { if (markN + 8 > markBuf.length) { const b = new Float32Array(markBuf.length * 2); b.set(markBuf); markBuf = b; } const m = markBuf; m[markN++] = x; m[markN++] = y; m[markN++] = size; m[markN++] = rot; m[markN++] = glyph; m[markN++] = ink; m[markN++] = a; m[markN++] = -1; };
  const flush = (to) => { const news = to.set(markBuf, markN); markN = 0; return news; };

  // ---- the parts that never change for a given valley ----
  function adopt(sim) {
    simNow = sim; edition = sim.edition; first = true; year = '';
    v.place = sim.kind; v.pal = PALETTES[sim.kind]; press.inks(v.pal, KIND[sim.kind]);
    for (let c = 0; c < NC; c++) riseNow[c] = sim.f.rise[c];
    for (const r of ribbons.values()) r.mesh.free();
    for (const l of lakes.values()) l.mesh.free();
    ribbons.clear(); lakes.clear(); plotFade.clear();
    const { valley, s } = sim, w = 640, h = 400, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = 255 * valley.rock(((x + 0.5) * MX) / w, ((y + 0.5) * MY) / h);
    press.mask(w, h, m);
    let g = bluffs(valley, s.seed); mesh.bluff.set(g.data, g.floats);
    g = grid(valley); mesh.grid.set(g.data, g.floats);
    const P = 8.2, wood = [];
    for (let j = 0, i = 0; j * P < MY; j++) for (let q = 0; q * P < MX; q++, i++) {
      const x = (q + 0.5 + (rnd(i, 1) - 0.5) * 0.95) * P, y = (j + 0.5 + (rnd(i, 2) - 0.5) * 0.95) * P, up = valley.rock(x, y);
      if (up > 0.3) { if (up > 0.95 && noise(x / 60, y / 60, 5) > 0.55 && rnd(i, 6) < 0.3) wood.push(x, y, 5 + rnd(i, 5) * 1.6, 0, G.tree + ((rnd(i, 4) * G.treeN) | 0), 2, 0.55, -1); continue; }
      const thr = 0.28 + 0.68 * rnd(i, 3), big = thr > 0.6;
      wood.push(x, y, big ? 4.6 + 1.7 * rnd(i, 5) : 3.4, 0, big ? G.tree + ((rnd(i, 4) * G.treeN) | 0) : G.stub + (rnd(i, 4) > 0.5 ? 1 : 0), 3, big ? 0.62 : 0.5, Math.floor(rnd(i, 7) * 999) + thr);
    }
    mesh.wood.set(Float32Array.from(wood));
    for (let c = 0; c < NC; c++) vegNow[c] = sim.f.veg[c] / M;
    labels.adopt(sim);
    slow = slower = 0;
  }

  // ---- camera ----
  function layout(w, h, dpr, frame, turned, share = quality) {
    canvas.width = Math.round(w * dpr * share); canvas.height = Math.round(h * dpr * share);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    v.dpr = dpr * share; v.sharp = dpr; v.turned = turned; v.frame = frame; v.w = w; v.h = h;
    labels.size(w, h, dpr);
    aim();
  }
  function aim() {
    const [fx, fy, fw, fh] = v.frame, long = v.turned ? fh : fw, tall = v.turned ? fw : fh;
    const base = Math.max(long / MX, tall / MY);
    v.base = base;
    v.zoom = clamp(v.zoom, 1, 6);
    v.k = base * v.zoom;
    const hx = long / v.k / 2, hy = tall / v.k / 2;
    v.cx = clamp(v.cx, hx, MX - hx); v.cy = clamp(v.cy, hy, MY - hy);
    const d = v.dpr, K = v.k * d, m = cam.mat;
    if (v.turned) { m[0] = 0; m[1] = K; m[2] = -K; m[3] = 0; } else { m[0] = K; m[1] = 0; m[2] = 0; m[3] = K; }
    cam.ox = (fx + fw / 2) * d - (m[0] * v.cx + m[2] * v.cy); cam.oy = (fy + fh / 2) * d - (m[1] * v.cx + m[3] * v.cy);
    cam.px = K; cam.w = canvas.width; cam.h = canvas.height;
    cam.frame = [fx, fy, fw, fh].map((q) => Math.round(q * d));
    v.sym = Math.max(1, 0.74 / v.k) / Math.max(1, v.k / 2.2);
    stale = 1;
  }
  v.zoomAt = (sx, sy, f) => { const a = v.toWorld(sx, sy); v.zoom = clamp(v.zoom * f, 1, 6); aim(); const b = v.toWorld(sx, sy); v.cx += a[0] - b[0]; v.cy += a[1] - b[1]; aim(); };
  v.pan = (dx, dy) => { const a = v.toWorld(0, 0), b = v.toWorld(dx, dy); v.cx -= b[0] - a[0]; v.cy -= b[1] - a[1]; aim(); };
  v.home = () => { v.zoom = 1; v.cx = MX / 2; v.cy = MY / 2; aim(); };

  // ---- the parts that change slowly ----
  function syncRibbons(sim, dt) {
    for (const q of ribbons.values()) q.on = false;
    for (const r of sim.s.ribbons) {
      const id = r.k, q = ribbons.get(id);
      if (q) { q.on = true; continue; }
      const p = r.p, g = course(p.length / 2, (i) => RIB(p[i * 2]), (i) => RIB(p[i * 2 + 1]), { reach: 1.12, ...(r.w && { wide: () => Math.max(r.w, 4.6), taper: 14 }) });
      const m = press.course(); m.set(g.data, g.floats);
      ribbons.set(id, { mesh: m, t: r.t, k: r.k, a: 1, seen: 1, on: true });
      stale = 1;
    }
    for (const [id, r] of ribbons) if (!r.on) { r.a -= dt / 2.5; if (r.seen - r.a > 0.05) { r.seen = r.a; stale = 1; } if (r.a <= 0) { stale = 1; r.mesh.free(); ribbons.delete(id); } }
  }
  function syncLakes(sim, dt) {
    for (const q of lakes.values()) q.on = false;
    for (const l of sim.s.lakes) {
      let q = lakes.get(l.id);
      if (!q) {
        q = { mesh: press.course(), a: sim.s.t - l.born > 3 ? 1 : 0.35, fill: l.fill, shown: -1, seen: 0, l };
        const g = course(l.p.length / 2, (i) => l.p[i * 2], (i) => l.p[i * 2 + 1], { reach: 1.12, taper: 26, ...(l.w && { wide: () => Math.max(l.w * 0.62, 3.6) }) });
        q.mesh.set(g.data, g.floats);
        lakes.set(l.id, q);
      }
      q.l = l; q.on = true;
      q.a = Math.min(1, q.a + dt / 1.2);
      q.fill += (l.fill - q.fill) * Math.min(1, dt * 1.5);
      if (Math.abs(q.fill - q.shown) > 0.003 || q.a - q.seen > (q.a < 1 ? 0.05 : 0)) { q.shown = q.fill; q.seen = q.a; all = 1; }
    }
    for (const [id, q] of lakes) if (!q.on) { q.a -= dt / 2.5; if (q.seen - q.a > 0.05) { q.seen = q.a; all = 1; } if (q.a <= 0) { all = 1; q.mesh.free(); lakes.delete(id); } }
  }

  // Whether the eye could tell the ground from what is printed: woods to one part in fifty, water and fields, the river's edge.
  function differs() {
    for (let o = 0; o < NC * 4; o += 4) if (Math.abs(groundNow[o] - groundTex[o]) > 4 || Math.abs(groundNow[o + 2] - groundTex[o + 2]) > 4 || Math.min(16, groundNow[o + 3]) !== Math.min(16, groundTex[o + 3])) return true;
    return false;
  }
  function ground(sim) {
    const { veg, farm, dist } = sim.f, { wet, scorch } = sim;
    for (let c = 0, o = 0; c < NC; c++) {
      vegNow[c] += (veg[c] / M - vegNow[c]) * 0.22;
      groundNow[o++] = vegNow[c] * 255; groundNow[o++] = farm[c] >> 4; groundNow[o++] = Math.max(wet[c] >> 4, farm[c] >> 5); groundNow[o++] = Math.min(255, dist[c]);
    }
    if (first || differs()) { groundTex.set(groundNow); press.ground(groundTex); stale = 1; }
    cover(sim);
    // willows and burnt timber stand where the fields say
    const { willow } = sim.f, t = sim.s.t, z = v.sym;
    for (let c = 0; c < NC; c++) {
      const w = willow[c];
      if (w > 250) {
        const a = clamp(w / 1300, 0, 1);
        for (let n = 0; n < 2; n++) mark(((c % NX) + 0.5 + (rnd(c, 20 + n) - 0.5) * 0.9) * CELL, (((c / NX) | 0) + 0.5 + (rnd(c, 30 + n) - 0.5) * 0.9) * CELL, (5.2 + 1.4 * rnd(c, 40 + n)) * z, 0, G.willow + n, 5, a);
      }
      const b = t - scorch[c];
      if (b < 130) mark(((c % NX) + 0.2 + 0.6 * rnd(c, 21)) * CELL, (((c / NX) | 0) + 0.2 + 0.6 * rnd(c, 22)) * CELL, 4 * z, 0, G.burnt, b < 9 ? 2 : 0, (1 - b / 130) * (b < 9 ? 1 : 0.7));
    }
    if (flush(mesh.willow)) all = 1;
  }

  function shifted() { // the shore, by a tenth of a pixel or more
    let news = first;
    for (let c = 0; c < NC && !news; c++) news = Math.abs(edge[c] - edgeTex[c]) * v.k > 0.1 && Math.abs(edge[c]) < 150;
    if (news) { edgeTex.set(edge); press.edge(edgeTex); }
    return news;
  }

  // Signed distance to the shore of whatever lies over the ground, in map units, positive on land.
  function cover(sim) {
    const { kind, f, water } = sim;
    if (kind === 'valley') return;
    if (kind === 'forks') { for (let c = 0; c < NC; c++) edge[c] = ((c % NX) + 0.5) * CELL - water.front((((c / NX) | 0) + 0.5) * CELL); if (shifted()) all = 1; return; }
    for (let c = 0; c < NC; c++) { riseNow[c] += (f.rise[c] - riseNow[c]) * 0.3; edge[c] = 1e3; }
    for (let c = 0; c < NC; c++) for (const d of [1, NX]) {
      const e = c + d;
      if (e >= NC || (d === 1 && c % NX === NX - 1)) continue;
      const a = riseNow[c] - SEA, b = riseNow[e] - SEA;
      if (a >= 0 === b >= 0) continue;
      const q = (a / (a - b)) * CELL;
      if (q < edge[c]) edge[c] = q;
      if (CELL - q < edge[e]) edge[e] = CELL - q;
    }
    const S = CELL, D = CELL * 1.414, low = (c, e, d) => { if (edge[e] + d < edge[c]) edge[c] = edge[e] + d; };
    for (let c = 0; c < NC; c++) { const x = c % NX; if (x) low(c, c - 1, S); if (c >= NX) { low(c, c - NX, S); if (x) low(c, c - NX - 1, D); if (x < NX - 1) low(c, c - NX + 1, D); } }
    for (let c = NC - 1; c >= 0; c--) { const x = c % NX; if (x < NX - 1) low(c, c + 1, S); if (c < NC - NX) { low(c, c + NX, S); if (x < NX - 1) low(c, c + NX + 1, D); if (x) low(c, c + NX - 1, D); } }
    for (let c = 0; c < NC; c++) edge[c] = Math.min(400, edge[c]) * (riseNow[c] >= SEA ? 1 : -1);
    if (shifted()) stale = 1;
  }

  // The threads as one strip: each reach a thread has to itself, run a little way into the bed it joins.
  const wide = new Float32Array(1200);
  function threads(net, girth, f, tips) {
    let at = 0, data = pair;
    for (const t of net.list) for (const [a, b] of net.reaches(t, 1)) {
      const { x, y, ox, oy, n: len } = t.r, i0 = Math.max(0, a - 2), i1 = Math.min(len - 1, b + 2), n = i1 - i0 + 1;
      for (let i = 0; i < n; i++) wide[i] = girth(net.gq[t.at[i0 + i]]);
      wide[0] = wide[1] = wide[Math.min(2, n - 1)]; wide[n - 1] = wide[n - 2] = wide[Math.max(0, n - 3)];
      for (let pass = 0; pass < 2; pass++) { for (let i = 1; i < n; i++) wide[i] += (wide[i - 1] - wide[i]) * 0.6; for (let i = n - 2; i >= 0; i--) wide[i] += (wide[i + 1] - wide[i]) * 0.6; }
      if (tips && b === len - 1) for (let i = 1; i < 5 && i < n; i++) wide[n - i] *= 0.16 + 0.2 * i;
      const w = (u) => wide[u | 0] + (wide[Math.min(n - 1, (u | 0) + 1)] - wide[u | 0]) * (u - (u | 0));
      const g = course(n, (i) => ox[i0 + i] + (x[i0 + i] - ox[i0 + i]) * f, (i) => oy[i0 + i] + (y[i0 + i] - oy[i0 + i]) * f, { wide: w, at, reach: 1.7 });
      at = g.floats; data = g.data;
    }
    return { data, floats: at };
  }

  // Where the water lies when the year begins and when it ends, corner by corner; the shader goes from the one to the other.
  let pair = new Float32Array(1 << 17), shift = 0;
  function channel(sim) {
    const { river, net } = sim;
    let n = 0;
    for (const f of [0, 1]) {
      const g = net ? threads(net, sim.water.girth, f, sim.kind === 'mouths') : course(river.n, (i) => (f ? river.x[i] : river.ox[i]), (i) => (f ? river.y[i] : river.oy[i]));
      n = g.floats;
      if (pair.length < n * 2) pair = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 8) for (let q = 0; q < 8; q++) pair[2 * i + 8 * f + q] = g.data[i + q];
    }
    shift = 0; // the furthest it goes
    for (let i = 0; i < 2 * n; i += 16) shift = Math.max(shift, Math.hypot(pair[i + 8] - pair[i], pair[i + 9] - pair[i + 1]));
    mesh.river.set(pair, 2 * n);
  }

  function plots(sim, dt) {
    const { farm, dist, fert } = sim.f, live = new Set();
    for (const t of sim.s.towns) {
      // a patchwork: square blocks, each cut into two to four strips one way or the other
      const a = (rnd(t.id, 1) - 0.5) * 1.5, s = Math.sin(a), k = Math.cos(a), B = 27;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) for (let e = 0, n = 2 + ((rnd(t.id + i * 7, j + 50) * 3) | 0), across = rnd(t.id * 3 + i, j + 60) > 0.5; e < n; e++) {
        const o = ((e + 0.5) / n - 0.5) * B, jog = (rnd(t.id + i, 70) - 0.5) * 9;
        const u = i * B + (across ? o : 0), w = j * B + jog + (across ? 0 : o), x = t.x + u * k - w * s, y = t.y + u * s + w * k, r2 = u * u + w * w;
        if (r2 > 84 * 84 || r2 < 12 * 12 || rnd(t.id * 5 + i * 11 + e, j + 80) < 0.1) continue;
        const U = across ? B / n : B, V = across ? B : B / n;
        const c = sim.cellAt(x, y);
        if (c < 0) continue;
        const on = farm[c] > 900 && dist[c] > 11 && sim.wet[c] < 300 && !sim.valley.upland[c];
        const key = t.id * 1024 + ((j + 3) * 7 + i + 3) * 4 + e;
        let p = plotFade.get(key);
        if (!p && !on) continue;
        if (!p) { p = { a: 0, x, y, u: U, v: V, r: a, seed: rnd(key, 3) * 7, kind: 0 }; plotFade.set(key, p); }
        p.on = on;
        if (on) { const f = fert[c] / M; p.kind = f < 0.24 ? 3 : ((rnd(key, 4) * 3) | 0) + (across ? 10 : 0); }
        live.add(key);
      }
    }
    for (const [key, p] of plotFade) { if (!live.has(key)) p.on = false; p.a = clamp(p.a + (p.on ? dt : -dt) / 2, 0, 1); if (!p.on && p.a <= 0) { plotFade.delete(key); continue; } mark(p.x, p.y, p.u * 0.48, p.v * 0.48, p.r, p.seed, p.a, 0); markBuf[markN - 1] = p.kind; }
    if (flush(mesh.plots)) stale = 1;
  }

  const dykes = strokes();
  function lines(sim) {
    dykes.reset();
    for (const d of sim.s.dykes) {
      const p = d.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const c = sim.cellAt(p[i], p[i + 1]), a = c < 0 ? 0 : sim.f.levee[c] / M;
        if (a < 0.04) continue;
        const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], l = Math.hypot(dx, dy) || 1;
        if (l > 30) continue;
        const nx = -dy / l, ny = dx / l, z = Math.min(1.5, v.sym);
        dykes.line([p[i], p[i + 1], p[i + 2], p[i + 3]], 0.75 * z, 0, Math.min(1, 0.3 + a));
        for (let q = 0; q < l; q += 3.4) { const x = p[i] + (dx * q) / l, y = p[i + 1] + (dy * q) / l; for (const s of [-1, 1]) dykes.line([x + nx * s * 0.8, y + ny * s * 0.8, x + nx * s * 3.6 * z, y + ny * s * 3.6 * z], (f) => 0.36 * (1 - 0.7 * f), 0, Math.min(1, 0.2 + a)); }
      }
    }
    if (mesh.dykes.set(dykes.data, dykes.floats)) all = 1;
  }

  function works(sim, alpha) {
    const { s } = sim, z = v.sym;
    for (const t of s.towns) {
      const a = (rnd(t.id, 1) - 0.5) * 1.5, sn = Math.sin(a), k = Math.cos(a), n = clamp(Math.round(t.pop / 17), 2, 60), grow = Math.min(1, (s.t + alpha - t.born) / 2);
      mark(t.x, t.y, (5 + Math.sqrt(n) * 1.9) * z * grow, 0, G.dot, 4, 0.55);
      let put = 0;
      for (let ring = 0; put < n && ring < 9; ring++) for (let j = -ring; j <= ring && put < n; j++) for (let i = -ring; i <= ring && put < n; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring || j === 0 || i % 4 === 0 || rnd(t.id * 31 + i * 17 + j, 5) < 0.3) continue;
        const u = (i * 3.7 + (rnd(t.id + i * 3, j) - 0.5) * 1.3) * z, w = (j * 3.9 - Math.sign(j) * 1.4 + (rnd(t.id + i, j + 9) - 0.5) * 0.9) * z;
        mark(t.x + u * k - w * sn, t.y + u * sn + w * k, (1.5 + 1.1 * rnd(t.id + i, j + 40)) * z * grow, a + (v.turned ? Math.PI / 2 : 0), G.house, 0, 0.95); put++;
      }
      if (t.pop > 150) mark(t.x, t.y - 1.5 * z, 4.6 * z, 0, G.church, 0, 1);
    }
    for (const l of s.lakes) {
      if (l.beaver) mark(l.p[2 * ((l.p.length / 8) | 0)], l.p[2 * ((l.p.length / 8) | 0) + 1], 6.5 * z, 0, G.lodge, 0, 1);
    }
    for (const q of s.sites) { const a = clamp(1.25 - (s.t - q.t) / 1200, 0, 1); if (a > 0) mark(q.x, q.y, 3.6 * z, 0, G.cross, 2, a); }
    for (const w of s.wrecks) mark(w.x, w.y, 7 * z, 0, G.wreck, 0, 0.95);
    for (const b of s.bridges) mark(b.x, b.y, 11 * z, b.a + (v.turned ? Math.PI : Math.PI / 2), G.bridge, 0, 1);
    for (const g of s.groves) { const n = 34; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; mark(g.x + Math.cos(a) * g.r * CELL, g.y + Math.sin(a) * g.r * CELL, 1.9 * z, 0, G.dot, 2, 1); } }
    if (flush(mesh.works)) all = 1;
  }

  function marsh(sim) {
    for (const [, q] of lakes) {
      const f = q.shown, p = q.l.p;
      if (f < 0.22) continue;
      const a = clamp((f - 0.22) * 4, 0, 1) * q.a * (f > 0.85 ? (1 - f) / 0.15 : 1), n = p.length / 2;
      for (let i = 1; i < n - 1; i += 1) if (rnd(q.l.id + i, 8) < Math.min(1, f * 1.3) * 0.72) mark(p[i * 2] + (rnd(q.l.id + i, 9) - 0.5) * 8, p[i * 2 + 1] + (rnd(q.l.id + i, 10) - 0.5) * 8, 4.2 * v.sym, 0, G.tuft + (i % 3), 1, a * 0.9);
    }
    // backswamp: the lowest open ground
    if (flush(mesh.marsh)) all = 1;
  }

  function flood(sim, dt, alpha) {
    const age = sim.s.t + alpha - sim.s.flood.t, env = clamp(age / 1.2, 0, 1) * clamp(1.6 - age / 7, 0, 1), rate = Math.min(1, dt * 3.2);
    if (env <= 0 && !flooded) return;
    let any = false, news = false;
    for (let c = 0; c < NC; c++) {
      const want = env > 0 ? Math.min(1, sim.depth[c] / 9) * env : 0, d = floodNow[c] + (want - floodNow[c]) * rate;
      floodNow[c] = d < 0.002 ? 0 : d; news ||= Math.abs(d * 255 - floodTex[c]) > 5; any ||= d > 0.004;
    }
    if (!news && any === flooded) return;
    for (let c = 0; c < NC; c++) floodTex[c] = floodNow[c] * 255;
    press.flood(floodTex); flooded = any; all = 1;
  }

  // ---- drawing ----
  function drawStill(sim) {
    press.begin('still', cam, true);
    press.over(); gl.disable(gl.BLEND);
    press.use('ground'); press.sheet();
    gl.enable(gl.BLEND);
    press.print(); let u = press.use('stroke'); gl.uniform1f(u.u_alpha, 1); mesh.grid.triangles();
    press.over(); u = press.use('ribbon'); gl.uniform1f(u.u_slim, 1);
    const old = [...ribbons.values()].sort((a, b) => a.t - b.t || a.k - b.k), t = sim.s.t;
    old.forEach((r, i) => {
      const age = i / Math.max(1, old.length - 1), ink = ribbonInk(v.pal, r.k);
      gl.uniform3f(u.u_ink, ink[0], ink[1], ink[2]);
      gl.uniform1f(u.u_fade, 0.50 + 0.50 * age); gl.uniform1f(u.u_alpha, r.a); gl.uniform1f(u.u_glow, r.k === v.glow ? 1 : 0);
      gl.uniform1i(u.u_pat, PATTERN[(r.k * 5) % PATTERN.length]); gl.uniform1f(u.u_seed, (r.k * 13.7) % 97);
      r.mesh.strip();
    });
    press.use('plot'); mesh.plots.quads();
    if (sim.kind === 'mouths') { press.over(); press.use('cover'); press.sheet(); }
    press.print(); u = press.use('stroke'); gl.uniform1f(u.u_alpha, 1); mesh.bluff.triangles();
    u = press.use('mark'); gl.uniform1f(u.u_dense, clamp((v.k * 8.2 / 9) ** 2, 0, 1)); mesh.wood.quads();
  }

  function water(u, sim, now, slim) {
    for (const q of lakes.values()) {
      if (q.fill >= 1) continue;
      gl.uniform1f(u.u_live, 0); gl.uniform1f(u.u_fill, q.fill); gl.uniform1f(u.u_alpha, q.a * clamp((1 - q.fill) * (q.l.w ? 1.4 : 5), 0, 1)); gl.uniform1f(u.u_slim, (1 - 0.45 * q.fill) * slim);
      q.mesh.strip();
    }
  }

  // A proof: the same sheet at print size, its furniture lifted off and a cartouche engraved instead.
  function proof(h, f) {
    const done = v.wantPrint, { sharp, w, h: tall, frame, turned, blanks } = v, { compass, extra, ghost } = labels, [fx, fy, fw, fh] = frame;
    v.wantPrint = null;
    layout(w, tall, Math.min(4, 4200 / Math.max(w, tall)), frame, turned, 1);
    const d = v.dpr, box = turned || fw < 700 ? null : [fx + 14, fy + 14, 322, 172];
    v.blanks = box ? [[box[0] - 3, box[1] - 3, box[2] + 6, box[3] + 6]] : [];
    const at = box && [box[0] + box[2] + 58, fy + 62, 36], busy = labels.busy(box ? [...v.blanks, [at[0] - 36, at[1] - 54, 72, 90]] : []);
    labels.extra = labels.ghost = null; labels.compass = at;
    for (let i = 0; i < 3; i++) labels.draw(h, 0.8, f.now, 1);
    v.draw(h, { ...f, dt: 0 });
    const c = document.createElement('canvas'), g = c.getContext('2d'), top = Math.max(0, fy - 24), foot = Math.min(tall, fy + fh + 38) - top;
    c.width = canvas.width; c.height = Math.round(foot * d);
    g.drawImage(canvas, 0, -top * d); g.drawImage(overlay, 0, -top * d);
    g.setTransform(d, 0, 0, d, 0, -top * d);
    labels.title(g, h.sim, box);
    layout(w, tall, sharp, frame, turned);
    v.blanks = blanks; labels.busy(busy); Object.assign(labels, { compass, extra, ghost });
    done(c);
  }

  v.draw = (h, { dt, alpha, now }) => {
    if (v.wantPrint) proof(h, { dt, alpha, now });
    const sim = h.sim, { s } = sim;
    if (sim !== simNow || sim.edition !== edition) adopt(sim);
    if (h.quality !== quality) { quality = h.quality; layout(v.w, v.h, v.sharp, v.frame, v.turned); }
    if (h.catchup) alpha = 1;
    const today = `${s.t} ${s.stage} ${sim.net ? sim.net.m : sim.river.n} ${sim.length}`, turn = today !== year;
    if (turn) { year = today; channel(sim); all = 1; }
    const gone = h.catchup ? 9 : dt; // no slow fades while years fly past
    syncRibbons(sim, gone); syncLakes(sim, gone);
    slow -= dt; slower -= dt;
    if (slow <= 0) { slow = 0.12; ground(sim); works(sim, alpha); first = false; } else if (turn || stale || s.towns.some((t) => s.t - t.born < 2)) works(sim, alpha);
    if (slower <= 0) { slower = 0.4; plots(sim, 0.4); lines(sim); marsh(sim); }
    flood(sim, dt, alpha);
    if (v.blanks !== blanked) { blanked = v.blanks; all = 1; }
    all ||= stale;

    const pace = 0.4 + 0.6 * Math.min(4, h.speed);
    stirred += dt * v.k * Math.max(15 * pace, h.speed * (s.boats.length ? 22 : mesh.boats.count ? 9 : 0));
    if (all || stirred >= 0.5) print(sim, alpha, now, now * pace);
    labels.draw(h, dt, now, alpha);
  };

  // Everything, or only where the water and what travels on it may have moved.
  function print(sim, alpha, now, time) {
    const slim = Math.max(1, 0.62 / v.k), part = sim.net ? (((sim.s.t % YEARS) + YEARS) % YEARS + alpha) / YEARS : alpha;
    travellers(sim, alpha, now);
    const moving = (grow) => (u) => {
      gl.uniform1f(u.u_grow, grow);
      gl.uniform1f(u.u_part, part); gl.uniform1f(u.u_slim, slim); mesh.river.strip();
      gl.uniform1f(u.u_part, 0); gl.uniform1f(u.u_slim, 1); mesh.spots.strip();
    };
    if (stale) drawStill(sim);
    press.begin('wet', cam, false, all ? null : moving(shift));
    if (flooded) { press.print(); press.use('flood'); press.sheet(); }
    press.over(); let u = press.use('water'); gl.uniform1f(u.u_part, 0); gl.uniform1f(u.u_core, 0); gl.uniform1f(u.u_time, now); water(u, sim, now, slim);
    press.print(); press.use('mark'); mesh.marsh.quads();
    u = press.use('stroke'); gl.uniform1f(u.u_alpha, 1); mesh.dykes.triangles();
    u = press.use('mark'); mesh.willow.quads();
    press.over(); u = press.use('water'); gl.uniform1f(u.u_part, part); gl.uniform1f(u.u_time, time); gl.uniform1f(u.u_live, 1); gl.uniform1f(u.u_fill, 0); gl.uniform1f(u.u_alpha, 1); gl.uniform1f(u.u_slim, slim);
    gl.uniform1f(u.u_core, 0); mesh.river.strip();
    if (sim.net) { gl.uniform1f(u.u_core, 1); mesh.river.strip(); gl.uniform1f(u.u_core, 0); }
    if (sim.kind === 'forks') { press.use('cover'); press.sheet(); }
    press.print(); press.use('mark'); mesh.works.quads(); mesh.boats.quads();
    if (v.chrome) for (const b of v.blanks) press.blank(b.map((q) => Math.round(q * v.dpr)));
    press.lay(v.dpr, all ? null : moving(shift + 3 / v.k)); // the inks lie up to three pixels off
    stale = all = stirred = 0;
  }

  // Boats and the field party, and the ground each covers now or did when it was last printed.
  let stood = [];
  const spots = new Float32Array(12 * 48);
  function travellers(sim, alpha, now) {
    const { s, river } = sim, z = v.sym, at = [];
    if (s.boats.length) {
      const along = (u) => { const i = clamp(u / (river.length / river.n), 0, river.n - 1.01), q = i | 0, g = i - q; return [river.x[q] + (river.x[q + 1] - river.x[q]) * g, river.y[q] + (river.y[q + 1] - river.y[q]) * g]; };
      for (const b of s.boats) { const [x, y] = along(b.pu + (b.u - b.pu) * alpha); at.push([x - 8 * z, y - 16 - 3 * z, x + 8 + 8 * z, y + 8 * z]); mark(x, y - 1, 7.5 * z, 0, G.boat, 0, 1); for (let i = 0; i < 3; i++) { const q = (now * 0.5 + i / 3) % 1; mark(x + 1 + q * 7, y - 6 - q * 9, (1 + q * 2) * z, 0, G.ring, 0, 0.6 * (1 - q)); } }
    }
    if (s.party && s.owned.includes('party')) { const x = s.party.px + (s.party.x - s.party.px) * alpha, y = s.party.py + (s.party.y - s.party.py) * alpha; at.push([x - 7 * z, y - 7 * z, x + 7 * z, y + 7 * z]); mark(x, y, 7 * z, 0, G.tent, 2, 1); }
    flush(mesh.boats);
    let n = 0;
    const pad = 4 / v.k, corner = (x, y, side, half) => { spots[n] = x; spots[n + 1] = y; spots[n + 2] = 0; spots[n + 3] = 1; spots[n + 4] = side; spots[n + 7] = half; n += 8; };
    for (const [x0, y0, x1, y1] of [...at, ...stood]) { // one strip, with empty triangles from box to box
      const y = (y0 + y1) / 2, half = (y1 - y0) / 2;
      if (n) corner(x0 - pad, y, -1, half);
      corner(x0 - pad, y, -1, half); corner(x0 - pad, y, 1, half); corner(x1 + pad, y, -1, half); corner(x1 + pad, y, 1, half);
      corner(x1 + pad, y, 1, half);
    }
    mesh.spots.set(spots, n);
    stood = at;
  }

  v.layout = layout; v.aim = aim; v.labels = labels; v.touch = () => { stale = 1; };
  v.print = () => new Promise((ok) => { v.wantPrint = ok; });
  v.wantPrint = null;
  return v;
}
