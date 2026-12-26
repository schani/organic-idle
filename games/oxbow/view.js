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
  const mesh = { river: press.course(), bluff: press.stroke(), grid: press.stroke(), dykes: press.stroke(), wood: press.marks(), works: press.marks(), willow: press.marks(), plots: press.marks(), marsh: press.marks() };
  const groundTex = new Uint8Array(NC * 4), floodNow = new Float32Array(NC), floodTex = new Uint8Array(NC), vegNow = new Float32Array(NC);
  const edge = new Float32Array(NC), riseNow = new Float32Array(NC);
  let edition = 0, first = true, simNow = null, slow = 0, slower = 0, stale = 0, plotFade = new Map();
  let markBuf = new Float32Array(8 * 6000), markN = 0;
  const mark = (x, y, size, rot, glyph, ink, a) => { if (markN + 8 > markBuf.length) { const b = new Float32Array(markBuf.length * 2); b.set(markBuf); markBuf = b; } const m = markBuf; m[markN++] = x; m[markN++] = y; m[markN++] = size; m[markN++] = rot; m[markN++] = glyph; m[markN++] = ink; m[markN++] = a; m[markN++] = -1; };
  const flush = (to) => { to.set(markBuf, markN); markN = 0; };

  // ---- the parts that never change for a given valley ----
  function adopt(sim) {
    simNow = sim; edition = sim.edition; first = true;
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
  function layout(w, h, dpr, frame, turned) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    v.dpr = dpr; v.turned = turned; v.frame = frame; v.w = w; v.h = h;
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
    const seen = new Set();
    for (const r of sim.s.ribbons) {
      const id = r.k;
      seen.add(id);
      if (ribbons.has(id)) continue;
      const p = r.p, g = course(p.length / 2, (i) => RIB(p[i * 2]), (i) => RIB(p[i * 2 + 1]), { reach: 1.12, ...(r.w && { wide: () => Math.max(r.w, 4.6), taper: 14 }) });
      const m = press.course(); m.set(g.data, g.floats);
      ribbons.set(id, { mesh: m, t: r.t, k: r.k, a: 1 });
      stale = 1;
    }
    for (const [id, r] of ribbons) if (!seen.has(id)) { r.a -= dt / 2.5; stale = 1; if (r.a <= 0) { r.mesh.free(); ribbons.delete(id); } }
  }
  function syncLakes(sim, dt) {
    const seen = new Set();
    for (const l of sim.s.lakes) {
      seen.add(l.id);
      let q = lakes.get(l.id);
      if (!q) {
        q = { mesh: press.course(), a: sim.s.t - l.born > 3 ? 1 : 0.35, fill: l.fill, l };
        const g = course(l.p.length / 2, (i) => l.p[i * 2], (i) => l.p[i * 2 + 1], { reach: 1.12, taper: 26, ...(l.w && { wide: () => Math.max(l.w * 0.62, 3.6) }) });
        q.mesh.set(g.data, g.floats);
        lakes.set(l.id, q);
      }
      q.l = l; q.a = Math.min(1, q.a + dt / 1.2); q.fill += (l.fill - q.fill) * Math.min(1, dt * 1.5);
    }
    for (const [id, q] of lakes) if (!seen.has(id)) { q.a -= dt / 2.5; if (q.a <= 0) { q.mesh.free(); lakes.delete(id); } }
  }

  function ground(sim) {
    const { veg, farm, dist } = sim.f, { wet, scorch } = sim;
    for (let c = 0, o = 0; c < NC; c++) {
      vegNow[c] += (veg[c] / M - vegNow[c]) * 0.22;
      groundTex[o++] = vegNow[c] * 255; groundTex[o++] = farm[c] >> 4; groundTex[o++] = Math.max(wet[c] >> 4, farm[c] >> 5); groundTex[o++] = Math.min(255, dist[c]);
    }
    press.ground(groundTex);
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
    flush(mesh.willow);
  }

  // Signed distance to the shore of whatever lies over the ground, in map units, positive on land.
  function cover(sim) {
    const { kind, f, water } = sim;
    if (kind === 'valley') return;
    if (kind === 'forks') { for (let c = 0; c < NC; c++) edge[c] = ((c % NX) + 0.5) * CELL - water.front((((c / NX) | 0) + 0.5) * CELL); press.edge(edge); return; }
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
    press.edge(edge);
  }

  // The threads as one strip: each reach a thread has to itself, run a little way into the bed it joins.
  const wide = new Float32Array(1200);
  function threads(net, girth, f, tips) {
    let at = 0, data = null;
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
    if (data) mesh.river.set(data, at);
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
    flush(mesh.plots);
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
    mesh.dykes.set(dykes.data, dykes.floats);
  }

  function works(sim, h, alpha, now) {
    const { s, river } = sim, z = v.sym;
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
    if (s.party && s.owned.includes('party')) { const x = s.party.px + (s.party.x - s.party.px) * alpha, y = s.party.py + (s.party.y - s.party.py) * alpha; mark(x, y, 7 * z, 0, G.tent, 2, 1); }
    flush(mesh.works);
  }

  function marsh(sim) {
    for (const [, q] of lakes) {
      const f = q.fill, p = q.l.p;
      if (f < 0.22) continue;
      const a = clamp((f - 0.22) * 4, 0, 1) * q.a * (f > 0.85 ? (1 - f) / 0.15 : 1), n = p.length / 2;
      for (let i = 1; i < n - 1; i += 1) if (rnd(q.l.id + i, 8) < Math.min(1, f * 1.3) * 0.72) mark(p[i * 2] + (rnd(q.l.id + i, 9) - 0.5) * 8, p[i * 2 + 1] + (rnd(q.l.id + i, 10) - 0.5) * 8, 4.2 * v.sym, 0, G.tuft + (i % 3), 1, a * 0.9);
    }
    // backswamp: the lowest open ground
    flush(mesh.marsh);
  }

  function flood(sim, dt, alpha) {
    const age = sim.s.t + alpha - sim.s.flood.t, env = clamp(age / 1.2, 0, 1) * clamp(1.6 - age / 7, 0, 1), rate = Math.min(1, dt * 3.2);
    let any = false;
    for (let c = 0; c < NC; c++) {
      const want = env > 0 ? Math.min(1, sim.depth[c] / 9) * env : 0, d = floodNow[c] + (want - floodNow[c]) * rate;
      floodNow[c] = d < 0.002 ? 0 : d; floodTex[c] = d * 255; any ||= d > 0.004;
    }
    if (any) press.flood(floodTex);
    return any;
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
    const done = v.wantPrint, { dpr, w, h: tall, frame, turned, blanks } = v, { compass, extra, ghost } = labels, [fx, fy, fw, fh] = frame;
    v.wantPrint = null;
    layout(w, tall, Math.min(4, 4200 / Math.max(w, tall)), frame, turned);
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
    layout(w, tall, dpr, frame, turned);
    v.blanks = blanks; labels.busy(busy); Object.assign(labels, { compass, extra, ghost });
    done(c);
  }

  v.draw = (h, { dt, alpha, now }) => {
    if (v.wantPrint) proof(h, { dt, alpha, now });
    const sim = h.sim;
    if (sim !== simNow || sim.edition !== edition) adopt(sim);
    if (h.catchup) alpha = 1;
    const { river } = sim, f = alpha;
    if (sim.net) threads(sim.net, sim.water.girth, (((sim.s.t % YEARS) + YEARS) % YEARS + f) / YEARS, sim.kind === 'mouths');
    else { const g = course(river.n, (i) => river.ox[i] + (river.x[i] - river.ox[i]) * f, (i) => river.oy[i] + (river.y[i] - river.oy[i]) * f); mesh.river.set(g.data, g.floats); }
    const gone = h.catchup ? 9 : dt; // no slow fades while years fly past
    syncRibbons(sim, gone); syncLakes(sim, gone);
    slow -= dt; slower -= dt;
    if (slow <= 0) { slow = 0.12; ground(sim); stale = 1; }
    if (slower <= 0) { slower = 0.4; plots(sim, 0.4); lines(sim); marsh(sim); }
    works(sim, h, alpha, now);
    if (stale) { drawStill(sim); stale = 0; }

    press.begin('wet', cam, false);
    if (flood(sim, dt, alpha)) { press.print(); press.use('flood'); press.sheet(); }
    const slim = Math.max(1, 0.62 / v.k);
    press.over(); let u = press.use('water'); gl.uniform1f(u.u_core, 0); gl.uniform1f(u.u_time, now); water(u, sim, now, slim);
    press.print(); press.use('mark'); mesh.marsh.quads();
    u = press.use('stroke'); gl.uniform1f(u.u_alpha, 1); mesh.dykes.triangles();
    u = press.use('mark'); mesh.willow.quads();
    press.over(); u = press.use('water'); gl.uniform1f(u.u_time, now * (0.4 + 0.6 * Math.min(4, h.speed)) * 1); gl.uniform1f(u.u_live, 1); gl.uniform1f(u.u_fill, 0); gl.uniform1f(u.u_alpha, 1); gl.uniform1f(u.u_slim, slim);
    gl.uniform1f(u.u_core, 0); mesh.river.strip();
    if (sim.net) { gl.uniform1f(u.u_core, 1); mesh.river.strip(); gl.uniform1f(u.u_core, 0); }
    if (sim.kind === 'forks') { press.use('cover'); press.sheet(); }
    press.print(); press.use('mark'); mesh.works.quads();
    boats(sim, h, alpha, now);
    if (v.chrome) for (const b of v.blanks) press.blank(b.map((q) => Math.round(q * v.dpr)));
    press.lay(v.dpr);
    labels.draw(h, dt, now, alpha);
  };

  const boatMesh = press.marks();
  function boats(sim, h, alpha, now) {
    const { s, river } = sim;
    if (!s.boats.length) return;
    const at = (u) => { const i = clamp(u / (river.length / river.n), 0, river.n - 1.01), q = i | 0, g = i - q; return [river.x[q] + (river.x[q + 1] - river.x[q]) * g, river.y[q] + (river.y[q + 1] - river.y[q]) * g]; };
    for (const b of s.boats) { const [x, y] = at(b.pu + (b.u - b.pu) * alpha); mark(x, y - 1, 7.5 * v.sym, 0, G.boat, 0, 1); for (let i = 0; i < 3; i++) { const q = (now * 0.5 + i / 3) % 1; mark(x + 1 + q * 7, y - 6 - q * 9, (1 + q * 2) * v.sym, 0, G.ring, 0, 0.6 * (1 - q)); } }
    flush(boatMesh);
    press.print(); press.use('mark'); boatMesh.quads();
  }

  v.layout = layout; v.aim = aim; v.labels = labels; v.touch = () => { stale = 1; };
  v.print = () => new Promise((ok) => { v.wantPrint = ok; });
  v.wantPrint = null;
  return v;
}
