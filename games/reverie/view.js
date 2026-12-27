// Draws the mind as gold leaf on lacquer. Reads the sim, never writes to it.
import { N, BORN, W, GX, GY, IMPS, SEGS, FULL, LARGE, P, bent } from './sim.js';
import * as arbor from './arbor.js';
import * as G from './glsl.js';
import { PALETTE } from './palette.js';

const STRIDE = 8, ROOM = [560, 420, 240, 190], LAMP = N, PEND = N + 1, BEATS = 7, IDS = 1240, WARM = 16, GLOW = 29, BODY = 13, NEAR = 2000;
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export function createView(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This needs WebGL2.');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This needs float render targets.');
  gl.getExtension('OES_texture_float_linear');

  // ---- small helpers ----
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  };
  const tex = (w, h, inner, format, type, filter = gl.LINEAR, data = null) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (w, h, specs) => {
    const f = gl.createFramebuffer(), ts = specs.map(([a, b, c]) => tex(w, h, a, b, c));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { f, t: ts, w, h };
  };
  const drop = (r) => { if (r) { gl.deleteFramebuffer(r.f); r.t.forEach((t) => gl.deleteTexture(t)); } };
  const RGBA8 = [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], HDR = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];
  const bind = (pr, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u[name], unit); };
  const quad = () => { gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  const stroke = prog(G.strokeVS, G.strokeFS), spark = prog(G.sparkVS, G.sparkFS), dust = prog(G.dustVS, G.dustFS), flare = prog(G.flareVS, G.flareFS);
  const down = prog(G.quadVS, G.downFS), up = prog(G.quadVS, G.upFS), ground = prog(G.quadVS, G.groundFS), roughen = prog(G.quadVS, G.roughFS), compose = prog(G.quadVS, G.composeFS);
  let panelled = null, inlaid = null;   // compose in two passes, made when first needed

  // ---- a buffer of strokes, drawn as one long strip ----
  function strip(cap) {
    const data = new ArrayBuffer(cap * 2 * STRIDE * 4), f = new Float32Array(data), b = new Uint8Array(data);
    const vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const S = STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, S, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, S, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, false, S, 28);
    gl.bindVertexArray(null);
    // (to WebGL a length of 0 means everything)
    return { f, b, vao, vbo, cap, wipe(from, n) { f.fill(0, from * 2 * STRIDE, (from + n) * 2 * STRIDE); }, send(from, n) { if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, from * 2 * S, f, from * 2 * STRIDE, n * 2 * STRIDE); } };
  }
  // pieces of a strip, gathered and then drawn at once; what lies between plots is empty, so near neighbours go as one
  const many = gl.getExtension('WEBGL_multi_draw'), firsts = new Int32Array(N * 2), counts = new Int32Array(N * 2);
  let pieces = 0;
  const piece = (from, n) => { const p = pieces - 1; if (p >= 0 && from * 2 - firsts[p] - counts[p] < NEAR) counts[p] = (from + n) * 2 - firsts[p]; else { firsts[pieces] = from * 2; counts[pieces++] = n * 2; } };
  const drawPieces = () => {
    if (many && pieces) many.multiDrawArraysWEBGL(gl.TRIANGLE_STRIP, firsts, 0, counts, 0, pieces);
    else for (let q = 0; q < pieces; q++) gl.drawArrays(gl.TRIANGLE_STRIP, firsts[q], counts[q]);
    pieces = 0;
  };
  const TONE = [0.60, 0.80, 0.55, 0.32];
  // writes strands at `at`; returns the next free point. mat: tone, kind, etching angle, part
  function lay(buf, at, end, strands, c, speed) {
    const etch = hash(c.i + 3), kind = (c.kind >= 2 ? 128 : 0) + 127 * (c.fade ?? 1);
    const put = (x, y, nx, ny, h, tau, m) => {
      for (let v = 0; v < 2; v++) {
        const o = (at * 2 + v) * STRIDE;
        buf.f[o] = x; buf.f[o + 1] = y; buf.f[o + 2] = nx; buf.f[o + 3] = ny; buf.f[o + 4] = h; buf.f[o + 5] = tau; buf.f[o + 6] = c.i;
        const q = (o + 7) * 4; buf.b[q] = m[0]; buf.b[q + 1] = m[1]; buf.b[q + 2] = m[2]; buf.b[q + 3] = m[3];
      }
      at++;
    };
    for (const st of strands) {
      const n = st.h.length;
      if (at + n + 2 > end) break;
      const tone = TONE[c.tier] * (st.axon ? 0.72 : st.spine ? 0.85 : 1), m = [tone * 255, kind, ((etch + hash(at) * 0.08) % 1) * 255, st.soma ? 0 : st.axon ? 255 : 127];
      if (st.seam) { m[0] = st.seam * 255; m[1] = 127; m[3] = 200; }
      let nx = 0, ny = 0;
      for (let q = 0; q < n; q++) {
        const a = Math.max(0, q - 1), b = Math.min(n - 1, q + 1);
        let dx = st.p[b * 2] - st.p[a * 2], dy = st.p[b * 2 + 1] - st.p[a * 2 + 1];
        const l = Math.hypot(dx, dy) || 1;
        nx = -dy / l; ny = dx / l;
        if (q === 0) put(st.p[0], st.p[1], nx, ny, 0, 0, m);
        put(st.p[q * 2], st.p[q * 2 + 1], nx, ny, st.h[q], st.s[q] / speed, m);
      }
      put(st.p[n * 2 - 2], st.p[n * 2 - 1], nx, ny, 0, 0, m);
    }
    return at;
  }

  // ---- state ----
  const view = { css: [1, 1], dpr: 1, tall: false, lamp: { x: 0.5, y: 0.3, tx: 0.5, ty: 0.3, idle: 99, k: 1 }, sel: -1, hud: null, trace: null, caption: null, thread: null, starts: false, veil: false, guide: null, dim: 0, cells: [], pal: PALETTE.home };
  let sim = null, limbs, axons, extra, order = [], plots = null, mindNow = null, ghosts = [], seams = null, seamKey = '', relief = null, reliefDirty = true, gr = null, rough = null, lit = null, E = [], quality = 1;
  const spikes = new Float32Array(IDS * 4).fill(-1e4), seen = new Int32Array(N);
  const blank = tex(1, 1, ...RGBA8, gl.NEAREST, new Uint8Array(4));
  const spikeT = tex(40, 31, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
  let bodyT = null, vt = 0, scan = 0, age = 0, lastFlush = 0, cool = 0, seenLamp = 0, seenBeat = 0, seenT = -1, sparked = true;
  const bodyData = new Uint8Array(GX * GY * 4), nod = new Float32Array(GX * GY), tally = new Uint8Array(GX * GY);

  // sheet → panel units (height 1 wide, or width 1 tall) → pixels
  function layout() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const tall = h > w * 1.1, was = view.tall;
    view.css = [w, h]; view.dpr = dpr; view.tall = tall;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const m = tall || w < 700 ? { l: 9, r: 9, t: 9, b: 124 } : { l: 15, r: 15, t: 15, b: 66 };
    view.mount = m;
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const s = tall ? iw : ih, long = Math.min(2.15, Math.max(1.35, (tall ? ih : iw) / s));
    const ox = m.l + (iw - (tall ? 1 : long) * s) / 2, oy = m.t + (ih - (tall ? long : 1) * s) / 2;
    // the sheet is let out a little to fill its frame
    const wasLong = view.map?.long; view.map = { s, ox, oy, long, k: long / W };
    view.xf = [2 * s / w, -2 * s / h, 2 * ox / w - 1, 1 - 2 * oy / h];
    // uv → panel units
    view.wo = [w / s, -h / s, -ox / s, (h - oy) / s];
    buffers(); view.onLayout?.();
    if (limbs && (was !== tall || Math.abs(long - wasLong) > 0.02)) build();
    return view;
  }
  // everything the panel is painted in, at `quality` of the canvas's own pixels
  const sharp = () => view.dpr * quality;
  function buffers() {
    [relief, gr, rough, lit, ...E].forEach(drop);
    view.px = view.map.s * sharp();
    const cw = Math.round(canvas.width * quality), ch = Math.round(canvas.height * quality);
    relief = target(cw, ch, [RGBA8, RGBA8]);
    gr = target(cw, ch, [RGBA8]);
    rough = target(Math.ceil(canvas.width / view.dpr), Math.ceil(canvas.height / view.dpr), [RGBA8]);
    lit = quality < 1 ? target(cw, ch, [HDR]) : null;
    E = [];
    const half = canvas.width * canvas.height > 2.6e6 ? 1 : 0;
    view.fine = half ? 0.5 : 1;
    for (let k = 0, a = cw >> half, b = ch >> half; k < 8 - half; k++) { E.push(target(Math.max(2, a), Math.max(2, b), [HDR])); a >>= 1; b >>= 1; }
    paintGround();
    reliefDirty = true;
  }
  view.toPanel = (x, y) => [(x - view.map.ox) / view.map.s, (y - view.map.oy) / view.map.s];
  view.toWorld = (x, y) => { const [a, b] = view.toPanel(x, y); const { long } = view.map; return view.tall ? { x: b / long, y: a } : { x: a / long, y: b }; };
  const panel = (x, y) => (view.tall ? [y, x * view.map.k] : [x * view.map.k, y]);
  view.fromSim = (x, y) => { const [a, b] = panel(x, y); return [a * view.map.s + view.map.ox, b * view.map.s + view.map.oy]; };

  function paintGround() {
    const m = view.mount, [w, h] = view.css, { s, ox, oy } = view.map;
    gl.disable(gl.BLEND);
    for (const [to, pr] of [[gr, ground], [rough, roughen]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
      gl.useProgram(pr.p); gl.uniform4f(pr.u.u_wo, ...view.wo); gl.uniform1f(pr.u.u_px, view.px / sharp()); gl.uniform1f(pr.u.u_day, view.pal.day);
      if (pr === roughen) gl.uniform4f(pr.u.u_frame, m.l - ox, m.t - oy, w - m.r - ox, h - m.b - oy);
      quad();
    }
  }

  // ---- raising the gold ----
  // every cell has a plot in two strips, of a size that suits its tier, so one can be redrawn alone
  const count = (strands) => strands.reduce((q, st) => q + st.h.length + 2, 0), SPARES = [16, 60, 90, 120];
  function build() {
    const { long } = view.map, cells = view.cells = Array.from({ length: N }, (_, i) => arbor.cell(i, sim, view.tall, long));
    order = cells.filter(Boolean);
    const heroes = order.filter((c) => c.tier === 0);
    for (const c of order) c.fade = view.pal.day ? 1 : arbor.fades(c, heroes);
    const strands = new Map(order.map((c) => [c.i, arbor.body(c)])), most = [9000, 700, 120, 60];
    for (const c of order) most[c.tier] = Math.max(most[c.tier], Math.ceil(count(strands.get(c.i)) * 1.1));
    if (limbs) for (const b of [limbs, axons, extra]) { gl.deleteBuffer(b.vbo); gl.deleteVertexArray(b.vao); }
    plots = [0, 1, 2, 3].map((t) => ({ held: [], free: Array.from({ length: order.filter((c) => c.tier === t).length + SPARES[t] }, (_, q) => q).reverse() }));
    let at = 0, ax = 0;
    plots.forEach((p, t) => { p.size = most[t]; p.at = at; p.ax = ax; at += most[t] * p.free.length; ax += ROOM[t] * p.free.length; });
    limbs = strip(at); axons = strip(ax);
    for (const c of order) plant(c, strands.get(c.i), false);
    for (const c of order) wire(c, false);
    limbs.send(0, at); axons.send(0, ax);
    // things that are not cells of the sheet: ink, the Lamplighter, the Pendulum
    extra = strip(60000); extra.used = 0;
    const h = view.tall ? long : 1, x0 = view.wo[2], x1 = x0 + view.wo[0], ink = arbor.inkwood(x1 - x0, h, sim.mind.s.world);
    for (const st of ink) for (let q = 0; q < st.p.length; q += 2) st.p[q] += x0;
    extra.ink = lay(extra, 0, extra.cap, ink, { i: 2000, kind: 0, tier: 3 }, 1);
    extra.used = extra.ink; extra.send(0, extra.used); extra.lamp = extra.pend = false;
    ghosts = []; seamKey = '';
    seen.set(sim.mind.A.last); spikes.fill(-1e4); seenT = -1; sparked = true;
    reliefDirty = true;
  }
  function plant(c, strands = arbor.body(c), send = true) {
    const p = plots[c.tier], q = p.free.pop();
    if (q === undefined) return false;
    p.held[q] = c; c.plot = q; c.from = p.at + q * p.size; c.n = lay(limbs, c.from, c.from + p.size, strands, c, 0.09) - c.from;
    if (send) limbs.send(c.from, c.n);
    c.slot = { at: p.ax + q * ROOM[c.tier], n: 0, late: 0, key: [] };
    return true;
  }
  function uproot(c) {
    const p = plots[c.tier];
    limbs.wipe(c.from, c.n); limbs.send(c.from, c.n);
    axons.wipe(c.slot.at, c.slot.n); axons.send(c.slot.at, c.slot.n);
    p.held[c.plot] = null; p.free.push(c.plot);
  }
  function wire(c, send = true, r = arbor.wire(c, view.cells, sim)) {
    const sl = c.slot, was = sl.n, strands = r.strands(), speed = P.speed * 1.35;
    sl.key = r.key; sl.late = 0;   // late: when a spike reaches the farthest tip
    for (const st of strands) for (const s of st.s) sl.late = Math.max(sl.late, s / speed);
    sl.n = lay(axons, sl.at, sl.at + ROOM[c.tier], strands, c, speed) - sl.at;
    if (sl.n < was) axons.wipe(sl.at + sl.n, was - sl.n);
    if (send) axons.send(sl.at, Math.max(was, sl.n));
  }
  // Cells die, are born and grow; branches come and go. Redraw what has changed, a few at a time.
  function tendCells(now) {
    const { bulk, since } = sim.mind.A;
    let changed = false;
    for (let q = 0; q < 40; q++) {
      const i = age = (age + 1) % N, c = view.cells[i], n = !c ? sim.mind.A.px[i] >= 0 : c.since !== since[i] || (bulk[i] > LARGE) !== (c.tier === 0) || (c.tier < 2 && Math.abs(bulk[i] / c.bulk - 1) > 0.18 && bulk[i] > 0.16);
      if (!n) continue;
      const d = arbor.cell(i, sim, view.tall, view.map.long), heroes = order.filter((o) => o.tier === 0);
      d.fade = view.pal.day ? 1 : arbor.fades(d, heroes);
      if (!plots[d.tier].free.length) { build(); return true; }
      if (c) {
        order.splice(order.indexOf(c), 1);
        // a great one goes slowly, from the tips inward
        if (c.tier === 0 && c.since !== since[i]) { c.dying = now; ghosts.push(c); } else uproot(c);
      }
      view.cells[i] = d; order.push(d); plant(d); wire(d);
      if (d.tier === 0) { d.born = now; d.from0 = c && c.tier === 0 && c.since === d.since ? c.R / d.R : 0; }
      for (const o of order) if (o !== d && o.slot.key.includes(i)) o.slot.key = [-1];
      changed = true;
      if (d.tier === 0) break;
    }
    for (let q = 0; q < 4; q++) {
      const c = order[scan = (scan + 1) % order.length], sl = c.slot, r = arbor.wire(c, view.cells, sim);
      const kept = r.key.filter((k) => sl.key.includes(k)).length;
      if (kept >= sl.key.length - (c.tier > 1 ? 1 : 2) && kept >= r.key.length - 2 && sl.key[0] !== -1) continue;
      wire(c, true, r);
      changed = true;
    }
    return changed;
  }

  // ---- memories: a scratch where the hand went, filled with leaf as it is learned ----
  const SEAM = 64;
  function curve(pts, n = SEAM) {   // through the points, evenly, in panel units
    const m = pts.length / 2 - 1, g = (q, a) => pts[Math.max(0, Math.min(m, q)) * 2 + a], o = [];
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1) * m, q = Math.min(m - 1, u | 0), t = u - q, z = (a) => { const p0 = g(q - 1, a), p1 = g(q, a), p2 = g(q + 1, a), p3 = g(q + 2, a); return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
      o.push(...panel(z(0), z(1)));
    }
    return o;
  }
  const grade = (m) => Math.min(1, m.hold / FULL);
  function inlay() {
    const s = sim.mind.s, mine = (m) => m.own || m.gilt;
    const key = s.imps.map((m) => (m ? `${m.id}:${Math.round(grade(m) * 12)}:${m.gilt}:${m.pts[2]},${m.pts[9]}:${s.t - m.t < 900}` : '')).join() + view.starts;
    if (key === seamKey) return;
    seamKey = key;
    seams ??= strip(IMPS * 4 * (SEAM + 4) + 2000);
    let at = 0;
    const thick = (view.tall ? 1.35 : 1) * (view.pal.day ? 1.7 : 1);
    for (const m of s.imps) {
      if (!m || !mine(m)) continue;
      const p = curve(m.pts), k = grade(m), fresh = s.t - m.t < 900, c = { i: 1210, kind: 0, tier: 0 }, own = mine(m);
      const run = (from, to, w, tone) => { const a = Math.floor(from * (SEAM - 1)), b = Math.ceil(to * (SEAM - 1)), h = [], tau = []; for (let q = a; q <= b; q++) { const f = q / (SEAM - 1); h.push(thick * w * (0.82 + 0.3 * hash(m.id * 7 + (q >> 1))) * Math.min(1, (b - q) / 5 + 0.25)); tau.push(f); } if (h.length > 1) at = lay(seams, at, seams.cap, [{ p: p.slice(a * 2, b * 2 + 2), h, s: tau, seam: tone }], c, 1); };
      if (own) run(0, 1, fresh ? 0.00075 : 0.0005, fresh ? 0.5 : 0.28);
      if (k > 0.04) run(0, m.gilt ? 1 : Math.min(1, k * 1.5), m.gilt ? 0.0032 : fresh ? 0.0011 + 0.0014 * k : 0.0007 + 0.0005 * k, m.gilt ? 1 : fresh ? 0.52 + 0.36 * k : 0.3 + 0.12 * k);
      if (own) { const r = (m.gilt ? 0.0085 : fresh ? 0.0062 : 0.0036) * thick; at = lay(seams, at, seams.cap, [{ p: [p[0] - r, p[1], p[0], p[1], p[0] + r, p[1]], h: [r * 0.55, r, r * 0.55], s: [0, 0, 0], seam: m.gilt ? 1 : 0.5 + 0.4 * k }], c, 1); }
    }
    seams.used = at; if (at) seams.send(0, at);
    lastFlush ||= -1e9;
  }
  // what is running along a memory this moment, or has just run
  const runs = new Map(); let hush = 0;
  function follow(dt, now, speed) {
    const { s } = sim.mind, pace = Math.min(3, Math.max(0, speed));
    let want = 0;
    for (const m of s.imps) {
      if (!m) continue;
      const p = m.play, live = p && p.n >= 2;
      let r = runs.get(m.id);
      if (live && (!r || r.t0 !== p.t0 || r.dir !== p.dir)) { r = { id: m.id, t0: p.t0, dir: p.dir, a: (p.dir > 0 ? p.a : p.a + 1) / SEGS, head: (p.a + 0.5) / SEGS, k: 0, end: 0 }; runs.set(m.id, r); }
      if (!r) continue;
      if (live) { r.to = (p.b + (p.dir > 0 ? 1 : 0)) / SEGS; r.cued = p.cued; r.own = m.own; r.at = p.at; r.asleep = s.dream > 0.4 || s.deep > 0.4; r.pts = m.pts; r.end = now; }
      r.head += (r.to - r.head) * Math.min(1, dt * 5 * pace); r.k = Math.min(1, r.k + dt * 3);
      const age = now - r.end, w = age < 1.6 ? 1 : Math.max(0, 1 - (age - 1.6) / 2.2);
      r.w = w * r.k;
      if (!w && !live) { runs.delete(m.id); continue; }
      want = Math.max(want, w * (r.cued ? 0.8 : r.asleep ? 0.6 : r.own ? 0.3 : 0));
    }
    for (const [id, r] of runs) if (now - r.end > 5) runs.delete(id);
    if (shine) { const m = s.imps.find((q) => q && q.id === shine.id), f = now - shine.at; if (m && f < 4) { runs.set('shine', { a: 0, head: Math.min(1, f * 0.7), dir: 1, pts: m.pts, at: [], w: Math.min(1, 4 - f), own: 1, end: now }); want = Math.max(want, 0.6 * Math.min(1, 4 - f)); } else { runs.delete('shine'); shine = null; } }
    if (view.guide && !view.guide.whole) want = Math.max(want, 0.5 * view.guide.k);
    hush += (want - hush) * Math.min(1, dt * (want > hush ? 5 : 1.4));
  }
  let flash = null;
  function flares() {
    if (!runs.size) return;
    flash ??= strip(16 * (SEAM + 4));
    gl.useProgram(flare.p); gl.uniform4f(flare.u.u_xf, ...view.xf); gl.uniform1f(flare.u.u_px, view.px * view.fine);
    let at = 0;
    const list = [...runs.values()].filter((r) => r.pts && (r.own ? r.cued || r.asleep || !r.t0 : r.asleep)).sort((a, b) => b.own - a.own || b.end - a.end).slice(0, 4);
    for (const r of list) {
      // asleep, the light goes where the firing went, not where the line was drawn
      const pts = r.asleep ? bent(r.pts, r.at) : r.pts;
      const p = curve(pts), h = [], tau = [];
      for (let q = 0; q < SEAM; q++) { h.push((r.own ? 0.0036 : 0.0022) * (0.75 + 0.5 * hash(q * 3))); tau.push(q / (SEAM - 1)); }
      r.from = at; at = lay(flash, at, flash.cap, [{ p, h, s: tau, seam: 1 }], { i: 1210, kind: 0, tier: 0 }, 1); r.n = at - r.from;
    }
    flash.send(0, at); gl.bindVertexArray(flash.vao);
    for (const r of list) { const hot = r.own ? (r.asleep ? view.pal.dreamt : view.pal.recalled) : view.pal.passing; gl.uniform4f(flare.u.u_run, r.a, r.head, r.dir, r.w); gl.uniform3f(flare.u.u_hot, ...hot); gl.drawArrays(gl.TRIANGLE_STRIP, r.from * 2, r.n * 2); }
  }
  function gifts() {
    const s = sim.mind.s;
    const from = extra.used;
    if (s.lamp && !extra.lamp) {
      const [x, y] = panel(s.lamp.x, s.lamp.y); extra.lamp = [from, 0];
      extra.used = lay(extra, extra.used, extra.cap, arbor.lamplighter(x, y, ...(view.tall ? [1, view.map.long] : [view.map.long, 1])), { i: LAMP, kind: 0, tier: 0 }, 0.6); extra.lamp[1] = extra.used - from;
    } else if (s.pendulum && !extra.pend) {
      const [x, y] = panel(s.pendulum.x, s.pendulum.y); extra.pend = [from, 0];
      arbor.pendulum(x, y, BEATS).forEach((st, q) => { extra.used = lay(extra, extra.used, extra.cap, st, { i: PEND + q, kind: 0, tier: 0 }, 0.09); }); extra.pend[1] = extra.used - from;
    } else return;
    extra.send(from, extra.used - from); reliefDirty = true;
  }

  function carve() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, relief.f); gl.viewport(0, 0, relief.w, relief.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(stroke.p); gl.uniform4f(stroke.u.u_xf, ...view.xf); gl.uniform1f(stroke.u.u_px, view.px);
    const fine = sharp() * Math.min(1, Math.max(0.55, view.map.s / 700));
    const go = (buf, from, n, gap, tone, grow = 1e9) => { if (!n) return; gl.bindVertexArray(buf.vao); gl.uniform1f(stroke.u.u_gap, gap * fine * (view.pal.day ? 0.3 : 1)); gl.uniform1f(stroke.u.u_tone, tone); gl.uniform1f(stroke.u.u_grow, grow); if (pieces) drawPieces(); else gl.drawArrays(gl.TRIANGLE_STRIP, from * 2, n * 2); };
    const all = (t, buf, gap, tone) => { for (const c of plots[t].held) if (c) buf === limbs ? piece(c.from, c.n) : piece(c.slot.at, c.slot.n); go(buf, 0, pieces, gap, tone); };
    go(extra, 0, extra.ink, 0, 0);
    for (const t of [3, 2]) { all(t, axons, 0, 1); all(t, limbs, 0, 1); }
    all(1, axons, 0, 1); all(1, limbs, 1, 0); all(1, limbs, 0, 1);
    all(0, axons, 0, 1);
    for (const k of ['lamp', 'pend']) if (extra[k]) { go(extra, ...extra[k], 1, 0); go(extra, ...extra[k], 0, 1); }
    const now = performance.now() / 1000, reach = (c) => c.R * 2.2 / 0.09;
    for (const c of ghosts) { const g = reach(c) * Math.max(0, 1 - (now - c.dying) / 7); go(axons, c.slot.at, c.slot.n, 0, 0.5, g * 2); go(limbs, c.from, c.n, 0, 0.45, g); }
    for (const c of order) if (c.tier === 0) { const f = c.born ? Math.min(1, c.from0 + (1 - c.from0) * (now - c.born) / 6) : 1, g = f < 1 ? reach(c) * f : 1e9, sl = c.slot; if (g < 1e9) go(axons, sl.at, sl.n, 0, 1, g * 3); go(limbs, c.from, c.n, 2, 0, g); go(limbs, c.from, c.n, 0, 1, g); }
    if (seams && seams.used) { go(seams, 0, seams.used, 2.2, 0); go(seams, 0, seams.used, 0, 1); }
    gl.disable(gl.BLEND);
    for (const c of ghosts) if (now - c.dying > 7) uproot(c);
    ghosts = ghosts.filter((c) => now - c.dying <= 7);
    reliefDirty = ghosts.length > 0 || order.some((c) => c.tier === 0 && now - c.born < 6.2);
  }

  // ---- dust ----
  const DUST = IMPS * 250 + 5000, dp = new Float32Array(DUST * 8), dustB = gl.createBuffer(), dustV = gl.createVertexArray();
  gl.bindVertexArray(dustV); gl.bindBuffer(gl.ARRAY_BUFFER, dustB); gl.bufferData(gl.ARRAY_BUFFER, dp.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
  const trail = []; let shine = null, dustN = 0;
  const heads = new Map();
  function sift(dt, now) {
    const s = sim.mind.s;
    let n = 0;
    const put = (x, y, size, r, a, hot) => { if (n >= DUST) return; const o = n++ * 8; dp[o] = x; dp[o + 1] = y; dp[o + 2] = size; dp[o + 3] = r; dp[o + 4] = a; dp[o + 5] = hot; };
    // what the hand has drawn and the firing has not yet reached
    for (const st of s.strokes) if (st.own) for (let q = Math.max(2, st.k); q < st.pts.length; q += 2) {
      const x0 = st.pts[q - 2], y0 = st.pts[q - 1], x1 = st.pts[q], y1 = st.pts[q + 1], c = Math.min(90, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 700));
      for (let k = 0; k < c; k++) { const f = (k + 0.5) / c, j = q * 61 + k, [a, b] = panel(lerp(x0, x1, f) + 0.007 * (hash(j) - 0.5), lerp(y0, y1, f) + 0.007 * (hash(j + 0.5) - 0.5)); put(a, b, 2 + 2.4 * hash(j * 3), hash(j * 7), 1, 0.8); if (k % 5 === 0) put(a, b, 15, 0, 0, 0.1); }
    }
    for (const st of s.strokes) {
      let h = heads.get(st.av);
      if (!h) heads.set(st.av, h = { x: st.x, y: st.y });
      const [x, y] = panel(st.x, st.y), d = Math.hypot(st.x - h.x, st.y - h.y), k = Math.min(34, 2 + (d * (st.own ? 1000 : 700)) | 0);
      if (d > 0.001) for (let q = 0; q < k; q++) { const f = Math.random(), [a, b] = panel(lerp(h.x, st.x, f), lerp(h.y, st.y, f)), an = Math.random() * 6.283, r = (st.own ? 0.009 : 0.018) * Math.sqrt(Math.random()); trail.push([a + Math.cos(an) * r, b + Math.sin(an) * r, (st.own ? 1.7 : 1) + Math.random() * 1.9, Math.random(), now, st.own ? 1.3 : 0.42]); }
      h.x = st.x; h.y = st.y;
    }
    if (view.thread) { const [x0, y0, x1, y1] = view.thread; for (let q = 0; q < 160; q++) { const f = q / 159; put(lerp(x0, x1, f) + 0.006 * (hash(q) - 0.5), lerp(y0, y1, f) + 0.006 * (hash(q + 500) - 0.5), 1.5, hash(q * 3), 0.6, 0.3 + 0.4 * Math.max(0, Math.sin(now * 6 - f * 12))); } }
    // a line to follow: a faint scratch, and a point of light showing the way
    if (view.guide) {
      const { pts, k, part = 1, whole } = view.guide, p = curve(pts), n = 150, u = (now * 0.42) % 1.5;
      for (let q = 0; q < n * part; q++) { const f = q / n * (SEAM - 1), i = f | 0, r = f - i, a = p[i * 2] + (p[Math.min(SEAM - 1, i + 1) * 2] - p[i * 2]) * r, b = p[i * 2 + 1] + (p[Math.min(SEAM - 1, i + 1) * 2 + 1] - p[i * 2 + 1]) * r, g = Math.max(0, 1 - Math.abs(u * part - q / n) * 14 / (q / n > u * part ? 3 : 1)), s0 = whole ? 0.8 : 0.5 + 0.5 * g; put(a, b, 2.2 + 2.4 * (whole ? 0.5 * hash(q) : g), hash(q), k, s0); if (!whole && q % 4 === 0) put(a, b, 13, 0, 0, 0.07 * k); if (g > 0.6) put(a, b, 20, 0, 0, 0.16 * k * g); }
      if (!whole) { const r = (10 + 2 * Math.sin(now * 3)) / view.map.s; for (let q = 0; q < 26; q++) { const an = q / 26 * 6.283; put(p[0] + Math.cos(an) * r, p[1] + Math.sin(an) * r, 1.6, hash(q * 5), k, 0.6); } }
    }
    const ring = (x, y, r, a, hot) => { const k = Math.round(6.283 * r * view.map.s / 3.2); for (let q = 0; q < k; q++) { const an = q / k * 6.283 + now * 0.2; put(x + Math.cos(an) * r, y + Math.sin(an) * r, 1.4 + hash(q), hash(q * 5), a, hot); } };
    if (view.starts) for (const m of s.imps) if (m && m.known) { const [x, y] = panel(m.pts[0], m.pts[1]), r = (9.5 + 1.2 * Math.sin(now * 2 + m.id)) / view.map.s; ring(x, y, r, 1, 0.55); ring(x, y, r * 0.4, 1, 0.45); }
    if (s.hum) { const [x, y] = panel(s.hum.x, s.hum.y); for (let q = 0; q < 4; q++) { const f = (now * 0.45 + q / 4) % 1; ring(x, y, 0.02 + 0.2 * f, 1 - f, 0.6 * (1 - f) * Math.min(1, f * 6)); } }
    if (heads.size > 12) for (const k of heads.keys()) if (!s.strokes.some((st) => st.av === k)) heads.delete(k);
    while (trail.length > 4000 || (trail.length && now - trail[0][4] > 7)) trail.shift();
    for (const p of trail) { const a = now - p[4]; put(p[0], p[1] + a * a * 0.0006, p[2], p[3], Math.max(0, 1 - a / 7) * p[5], (Math.exp(-a * 1.6) * 0.75 + 0.25 * Math.max(0, 1 - a / 7)) * p[5]); }
    dustN = n;
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, dustB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dp, 0, n * 8); }
  }
  view.shine = (id) => { shine = { id, at: performance.now() / 1000 }; };

  const paint = (pr, names) => { for (const n of names) if (pr.u[n]) gl.uniform3f(pr.u[n], ...view.pal[n.slice(2)]); };

  // ---- one frame ----
  function listen(h, dt) {
    const { s, A } = sim.mind, pace = 10 * Math.min(2.2, Math.max(h.speed, 0) || 0);
    vt += dt * pace;
    const push = (id, late) => { const o = id * 4; spikes[o + 3] = spikes[o + 2]; spikes[o + 2] = spikes[o + 1]; spikes[o + 1] = spikes[o]; spikes[o] = vt + late; sparked = true; };
    for (let i = 0; i < N; i++) if (A.last[i] !== seen[i]) { seen[i] = A.last[i]; push(i, hash(i + A.last[i]) * 0.9); }
    if (s.lamp && s.lamp.t !== seenLamp) { seenLamp = s.lamp.t; if (s.t - seenLamp < 50) push(LAMP, 0); }
    if (s.pendulum) {
      const beat = s.pendulum.last; 
      if (beat !== seenBeat) { seenBeat = beat; for (let q = 0; q < BEATS; q++) push(PEND + q, q * 0.5); }
    }
    gl.activeTexture(gl.TEXTURE0);
    if (sparked) { gl.bindTexture(gl.TEXTURE_2D, spikeT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 40, 31, gl.RGBA, gl.FLOAT, spikes); sparked = false; }
    if (s.t === seenT) return;
    seenT = s.t;
    // blood and calm under the lacquer
    nod.fill(0); if (s.arms.length) { tally.fill(0); for (let i = 0; i < BORN; i++) { const c = sim.mind.pat[i], z = sim.mind.zoneOf[i], o = z ? s.arms[z - 1] : s; nod[c] += Math.min(1, o.deep + 0.7 * o.dream); tally[c]++; } for (let c = 0; c < GX * GY; c++) if (tally[c]) nod[c] /= tally[c]; }
    const gw = view.tall ? GY : GX, gh = view.tall ? GX : GY;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const c = y * GX + x, o = (view.tall ? x * GY + y : c) * 4; bodyData[o] = Math.min(255, 255 * Math.max(0, 0.75 * A.en[c] + 0.16 * A.flow[c] - 0.18)); bodyData[o + 1] = Math.min(255, 255 * A.calm[c]); bodyData[o + 2] = Math.min(255, Math.max(42 * A.feed[c], 90 * (A.flow[c] - 1), 0)); bodyData[o + 3] = 255 * nod[c]; }
    if (!bodyT || bodyT.w !== gw) { if (bodyT) gl.deleteTexture(bodyT.t); bodyT = { t: tex(gw, gh, ...RGBA8), w: gw }; }
    gl.bindTexture(gl.TEXTURE_2D, bodyT.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.UNSIGNED_BYTE, bodyData);
  }

  function lampMoves(dt, now) {
    const l = view.lamp;
    l.idle += dt;
    const [w, h] = view.tall ? [1, view.map.long] : [view.map.long, 1];
    // left alone, the lamp wanders
    const ax = w * (0.5 + 0.40 * Math.sin(now * 0.11 + 0.8)), ay = h * (0.34 + 0.24 * Math.sin(now * 0.17));
    const k = Math.min(1, Math.max(0, (l.idle - 4) / 5)), tx = lerp(l.tx, ax, k), ty = lerp(l.ty, ay, k), f = 1 - Math.exp(-dt * (k > 0.5 ? 0.8 : 5));
    l.x += (tx - l.x) * f; l.y += (ty - l.y) * f;
  }
  view.point = (x, y) => { const [a, b] = view.toPanel(x, y); view.lamp.tx = a; view.lamp.ty = b; view.lamp.idle = 0; };

  // the panel in its light, d device pixels to a CSS pixel
  function show(c, to, d, now) {
    const { s } = sim.mind, m = view.mount, [w, hh] = view.css, cw = to ? to.w : canvas.width, ch = to ? to.h : canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to && to.f); gl.viewport(0, 0, cw, ch);
    gl.useProgram(c.p);
    Object.entries({ u_g0: relief.t[0], u_g1: relief.t[1], u_gr: gr.t[0], u_rough: rough.t[0], u_e: E[0].t[0], u_b: E[view.fine < 1 ? 1 : 2].t[0], u_b2: E[view.fine < 1 ? 3 : 4].t[0], u_body: bodyT.t, u_hud: view.hud?.tex ?? blank, u_trace: view.trace?.tex ?? blank, u_cap: view.caption?.tex ?? blank, u_panel: lit?.t[0] }).forEach(([name, t], q) => { if (c.u[name]) bind(c, name, q, t); });
    gl.uniform4f(c.u.u_wo, ...view.wo); gl.uniform4f(c.u.u_lamp, view.lamp.x, view.lamp.y, 0.34, lerp(1.25, 0.62, cool) * (1 - 0.25 * Math.max(0, s.tired - 0.5) * (1 - cool)));
    gl.uniform4f(c.u.u_frame, m.l * d, m.t * d, (w - m.r) * d, (hh - m.b) * d);
    for (const [l, u] of [[view.hud, c.u.u_hdr], [view.trace, c.u.u_trc], [view.caption, c.u.u_cpr]]) { const r = l?.rect ?? [-9, -9, 1, 1]; gl.uniform4f(u, r[0] * d, r[1] * d, r[2] * d, r[3] * d); }
    gl.uniform1f(c.u.u_cpa, view.caption?.alpha ?? 0);
    gl.uniform2f(c.u.u_res, cw, ch); gl.uniform1f(c.u.u_px, view.px / sharp() * d); gl.uniform1f(c.u.u_dpr, d); gl.uniform1f(c.u.u_cool, cool); gl.uniform1f(c.u.u_time, now % 10); gl.uniform1f(c.u.u_hush, hush); gl.uniform1f(c.u.u_day, view.pal.day); gl.uniform1f(c.u.u_dim, 1 - view.dim);
    paint(c, ['u_gold', 'u_pale', 'u_bole', 'u_moon', 'u_under', 'u_worn', 'u_lampc', 'u_inkc', 'u_fire']);
    gl.uniform4f(c.u.u_sheet, 0, 0, view.tall ? 1 : view.map.long, view.tall ? view.map.long : 1);
    quad();
  }

  view.frame = (h, { dt, now }) => {
    if (gl.isContextLost()) return;
    if (h.sim.mind !== mindNow) { sim = h.sim; mindNow = sim.mind; view.pal = PALETTE[sim.mind.s.world]; runs.clear(); trail.length = 0; heads.clear(); if (!relief) layout(); else paintGround(); build(); }
    const { s } = sim.mind;
    if (canvas.clientWidth !== view.css[0] || canvas.clientHeight !== view.css[1]) layout();
    if ((h.quality ?? 1) !== quality) { quality = h.quality ?? 1; buffers(); }
    cool += ((s.arms.length ? 0.35 : 1) * Math.min(1, s.deep + 0.72 * s.dream) - cool) * Math.min(1, dt * 0.7);
    gifts();
    listen(h, dt); lampMoves(dt, now);
    if (tendCells(now)) lastFlush ||= now;
    inlay(); follow(dt, now, h.speed);
    if (lastFlush && now - lastFlush > 2.5) { lastFlush = 0; reliefDirty = true; }
    if (reliefDirty) carve();

    // firing
    gl.bindFramebuffer(gl.FRAMEBUFFER, E[0].f); gl.viewport(0, 0, E[0].w, E[0].h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(spark.p); gl.uniform4f(spark.u.u_xf, ...view.xf); gl.uniform1f(spark.u.u_px, view.px * view.fine); gl.uniform1f(spark.u.u_now, vt); gl.uniform1f(spark.u.u_sel, view.sel); gl.uniform1f(spark.u.u_hush, hush); paint(spark, ['u_e0', 'u_e1', 'u_i0', 'u_i1', 'u_ember']);
    bind(spark, 'u_spk', 0, spikeT);
    // only what shines: an axon until the spike has left it, branches while WARM, the body (last in its plot) while it GLOWs
    for (const b of [axons, limbs]) {
      for (const p of plots) for (const c of p.held) {
        if (!c) continue;
        const ago = c.i === view.sel ? -1 : vt - spikes[c.i * 4];
        if (b === axons) { if (ago < c.slot.late + 6) piece(c.slot.at, c.slot.n); }
        else if (ago < WARM) piece(c.from, c.n);
        else if (ago < GLOW) { const n = Math.min(c.n, BODY); piece(c.from + c.n - n, n); }
      }
      gl.bindVertexArray(b.vao); drawPieces();
    }
    if (extra.used > extra.ink) { gl.bindVertexArray(extra.vao); gl.drawArrays(gl.TRIANGLE_STRIP, extra.ink * 2, (extra.used - extra.ink) * 2); }
    flares();
    gl.disable(gl.BLEND);
    // its glow, by halves and back
    gl.useProgram(down.p);
    for (let k = 1; k < E.length; k++) { gl.bindFramebuffer(gl.FRAMEBUFFER, E[k].f); gl.viewport(0, 0, E[k].w, E[k].h); bind(down, 'u_a', 0, E[k - 1].t[0]); gl.uniform2f(down.u.u_t, 1 / E[k - 1].w, 1 / E[k - 1].h); quad(); }
    gl.useProgram(up.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let k = E.length - 1; k > 1; k--) { gl.bindFramebuffer(gl.FRAMEBUFFER, E[k - 1].f); gl.viewport(0, 0, E[k - 1].w, E[k - 1].h); bind(up, 'u_a', 0, E[k].t[0]); gl.uniform2f(up.u.u_t, 1 / E[k].w, 1 / E[k].h); gl.uniform1f(up.u.u_k, 0.55); quad(); }
    gl.disable(gl.BLEND);

    // the panel
    for (const l of [view.hud, view.trace, view.caption]) {
      if (!l || !l.dirty) continue;
      gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      if (l.size !== l.canvas.width * 1e5 + l.canvas.height) { if (l.tex) gl.deleteTexture(l.tex); l.tex = tex(l.canvas.width, l.canvas.height, ...RGBA8); l.size = l.canvas.width * 1e5 + l.canvas.height; }
      gl.bindTexture(gl.TEXTURE_2D, l.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.canvas); l.dirty = false;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    }
    if (quality < 1) { panelled ??= prog(G.quadVS, G.panelFS); inlaid ??= prog(G.quadVS, G.inlayFS); show(panelled, lit, sharp(), now); show(inlaid, null, view.dpr, now); }
    else show(compose, null, view.dpr, now);

    const d = view.dpr, m = view.mount, [w, hh] = view.css;
    sift(dt, now);
    if (dustN && !view.veil) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(m.l * d, m.b * d, (w - m.l - m.r) * d, (hh - m.t - m.b) * d);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(dust.p);
      gl.uniform4f(dust.u.u_xf, ...view.xf); gl.uniform4f(dust.u.u_lamp, view.lamp.x, view.lamp.y, 0.34, 1); gl.uniform1f(dust.u.u_dpr, d); gl.uniform1f(dust.u.u_cool, cool); paint(dust, ['u_gold', 'u_moon']);
      gl.bindVertexArray(dustV); gl.drawArrays(gl.POINTS, 0, dustN); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    }
    gl.bindVertexArray(null);
  };

  // nearest cell body to a screen point; the large ones are easier to hit
  view.pick = (x, y) => {
    const [a, b] = view.toPanel(x, y);
    let best = null, bd = 1e9;
    for (const c of order) { const d = Math.hypot(c.x - a, c.y - b) - (c.somaR ?? 0) * 1.3 - (c.tier === 0 ? 0.012 : 0); if (d < bd) { bd = d; best = c; } }
    return bd < 0.03 ? best : null;
  };
  view.layout = layout;
  return view;
}
