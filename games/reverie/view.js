// Draws the mind as gold leaf on lacquer. Reads the sim, never writes to it.
import { N, W, GX, GY, IMPS, P, pointAt } from './sim.js';
import * as arbor from './arbor.js';
import * as G from './glsl.js';

const STRIDE = 8, ROOM = [560, 420, 240, 190], LAMP = N, PEND = N + 1, BEATS = 7, IDS = 1240;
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

  const stroke = prog(G.strokeVS, G.strokeFS), spark = prog(G.sparkVS, G.sparkFS), dust = prog(G.dustVS, G.dustFS);
  const down = prog(G.quadVS, G.downFS), up = prog(G.quadVS, G.upFS), ground = prog(G.quadVS, G.groundFS), compose = prog(G.quadVS, G.composeFS);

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
    return { f, b, vao, vbo, cap, send(from, n) { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, from * 2 * S, f, from * 2 * STRIDE, n * 2 * STRIDE); } };
  }
  const TONE = [1, 0.80, 0.50, 0.30];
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
      const tone = TONE[c.tier] * (st.axon ? 0.72 : st.spine ? 0.85 : 1), m = [tone * 255, kind, ((etch + hash(at) * 0.08) % 1) * 255, st.soma ? 0 : st.axon ? 1 : 0.5 * 255];
      if (st.axon) m[3] = 255;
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
  const view = { css: [1, 1], dpr: 1, tall: false, lamp: { x: 0.5, y: 0.3, tx: 0.5, ty: 0.3, idle: 99, k: 1 }, sel: -1, hud: null, trace: null, caption: null, thread: null, starts: false, veil: false, cells: [] };
  let sim = null, limbs, axons, extra, order = [], ranges = {}, slots = null, relief = null, reliefDirty = true, gr = null, E = [], grown = 0, graftAt = [];
  const spikes = new Float32Array(IDS * 4).fill(-1e4), seen = new Int32Array(N);
  const blank = tex(1, 1, ...RGBA8, gl.NEAREST, new Uint8Array(4));
  const spikeT = tex(40, 31, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
  let bodyT = null, vt = 0, scan = 0, lastFlush = 0, cool = 0, seenLamp = 0, seenBeat = 0;
  const bodyData = new Uint8Array(GX * GY * 4);

  // sheet → panel units (height 1 wide, or width 1 tall) → pixels
  function layout() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const tall = h > w * 1.1, was = view.tall;
    view.css = [w, h]; view.dpr = dpr; view.tall = tall;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const m = tall || w < 700 ? { l: 9, r: 9, t: 9, b: 104 } : { l: 15, r: 15, t: 15, b: 66 };
    view.mount = m;
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const s = tall ? iw : ih, long = Math.min(2.15, Math.max(1.35, (tall ? ih : iw) / s));
    const ox = m.l + (iw - (tall ? 1 : long) * s) / 2, oy = m.t + (ih - (tall ? long : 1) * s) / 2;
    // the sheet is let out a little to fill its frame
    const wasLong = view.map?.long; view.map = { s, ox, oy, long, k: long / W };
    view.xf = [2 * s / w, -2 * s / h, 2 * ox / w - 1, 1 - 2 * oy / h];
    view.px = s * dpr;
    // uv → panel units
    view.wo = [w / s, -h / s, -ox / s, (h - oy) / s];
    drop(relief); drop(gr); E.forEach(drop);
    const cw = canvas.width, ch = canvas.height;
    relief = target(cw, ch, [RGBA8, RGBA8]);
    gr = target(cw, ch, [RGBA8]);
    E = [];
    const half = cw * ch > 2.6e6 ? 1 : 0;
    view.fine = half ? 0.5 : 1;
    for (let k = 0, a = cw >> half, b = ch >> half; k < 8 - half; k++) { E.push(target(Math.max(2, a), Math.max(2, b), [HDR])); a >>= 1; b >>= 1; }
    paintGround();
    reliefDirty = true; view.onLayout?.();
    if (sim && (was !== tall || Math.abs(long - wasLong) > 0.02)) build();
    return view;
  }
  view.toPanel = (x, y) => [(x - view.map.ox) / view.map.s, (y - view.map.oy) / view.map.s];
  view.toWorld = (x, y) => { const [a, b] = view.toPanel(x, y); const { long } = view.map; return view.tall ? { x: b / long, y: a } : { x: a / long, y: b }; };
  const panel = (x, y) => (view.tall ? [y, x * view.map.k] : [x * view.map.k, y]);
  view.fromSim = (x, y) => { const [a, b] = panel(x, y); return [a * view.map.s + view.map.ox, b * view.map.s + view.map.oy]; };

  function paintGround() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, gr.f); gl.viewport(0, 0, gr.w, gr.h); gl.disable(gl.BLEND);
    gl.useProgram(ground.p); gl.uniform4f(ground.u.u_wo, ...view.wo); gl.uniform1f(ground.u.u_px, view.px / view.dpr);
    quad();
  }

  // ---- raising the gold ----
  function build() {
    const cells = view.cells = arbor.cast(sim, view.tall, view.map.long);
    order = cells.filter(Boolean).sort((a, b) => b.tier - a.tier || a.y - b.y);
    const strands = order.map((c) => arbor.body(c));
    const total = strands.reduce((s, x) => s + x.reduce((q, st) => q + st.h.length + 2, 0), 0);
    if (limbs) for (const b of [limbs, axons, extra]) { gl.deleteBuffer(b.vbo); gl.deleteVertexArray(b.vao); }
    limbs = strip(total + 10 * 6000); slots = new Map();
    let at = 0; ranges = { limbs: [], axons: [] };
    order.forEach((c, q) => { const from = at; at = lay(limbs, at, limbs.cap, strands[q], c, 0.09); c.from = from; c.n = at - from; });
    limbs.used = at; limbs.send(0, at);
    axons = strip(order.reduce((s, c) => s + ROOM[c.tier], 0) + 10 * ROOM[0]);
    at = 0;
    for (const c of order) { slots.set(c.i, { at, n: ROOM[c.tier], key: [] }); at += ROOM[c.tier]; }
    axons.used = at;
    for (const c of order) wire(c, false);
    axons.send(0, axons.used);
    // things that are not cells of the sheet: ink trees, the Lamplighter, the Pendulum
    extra = strip(60000); extra.used = 0;
    const [w, h] = view.tall ? [1, view.map.long] : [view.map.long, 1], x0 = view.wo[2], x1 = x0 + view.wo[0], ink = arbor.inkwood(x1 - x0, h);
    for (const st of ink) for (let q = 0; q < st.p.length; q += 2) st.p[q] += x0;
    extra.ink = lay(extra, 0, extra.cap, ink, { i: 2000, kind: 0, tier: 3 }, 1);
    extra.used = extra.ink; extra.send(0, extra.used); extra.lamp = extra.pend = false;
    grown = sim.mind.s.grafts; graftAt = [];
    ranges.limbs = tiers(order, (c) => c.from, limbs.used); ranges.axons = tiers(order, (c) => slots.get(c.i).at, axons.used);
    seen.set(sim.mind.A.last); spikes.fill(-1e4);
    reliefDirty = true;
  }
  function tiers(list, at, end) { const out = []; for (let t = 3; t >= 0; t--) { const k = list.findIndex((c) => c.tier === t), n = list.findIndex((c) => c.tier < t); out[t] = k < 0 ? [0, 0] : [at(list[k]), (n < 0 ? end : at(list[n])) - at(list[k])]; } return out; }
  function wire(c, send = true) {
    const sl = slots.get(c.i), r = arbor.wire(c, view.cells, sim);
    sl.key = r.key;
    axons.f.fill(0, sl.at * 2 * STRIDE, (sl.at + sl.n) * 2 * STRIDE);
    lay(axons, sl.at, sl.at + sl.n, r.strands, c, P.speed * 1.35);
    if (send) axons.send(sl.at, sl.n);
  }
  // branches come and go; redraw the few whose reach has changed
  function rewire() {
    let changed = false;
    for (let q = 0; q < 3; q++) {
      const c = order[scan = (scan + 1) % order.length], sl = slots.get(c.i), r = arbor.wire(c, view.cells, sim);
      const kept = r.key.filter((k) => sl.key.includes(k)).length;
      if (kept >= sl.key.length - (c.tier > 1 ? 1 : 2) && kept >= r.key.length - 2) continue;
      sl.key = r.key;
      axons.f.fill(0, sl.at * 2 * STRIDE, (sl.at + sl.n) * 2 * STRIDE);
      lay(axons, sl.at, sl.at + sl.n, r.strands, c, P.speed * 1.35);
      axons.send(sl.at, sl.n);
      changed = true;
    }
    return changed;
  }
  function graft() {
    const i = N - 10 + grown++, x = sim.mind.A.px[i], y = sim.mind.A.py[i], [a, b] = panel(x, y);
    const c = arbor.grafted(i, a, b);
    view.cells[i] = c; order.push(c);
    c.from = limbs.used; limbs.used = lay(limbs, limbs.used, limbs.cap, arbor.body(c), c, 0.09); c.n = limbs.used - c.from; limbs.send(c.from, c.n);
    slots.set(i, { at: axons.used, n: ROOM[0], key: [] }); axons.used += ROOM[0]; wire(c);
    c.born = performance.now() / 1000; graftAt.push(c);
    reliefDirty = true;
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
    const fine = view.dpr * Math.min(1, Math.max(0.55, view.map.s / 700));
    const go = (buf, from, n, gap, tone, grow = 1e9) => { if (!n) return; gl.bindVertexArray(buf.vao); gl.uniform1f(stroke.u.u_gap, gap * fine); gl.uniform1f(stroke.u.u_tone, tone); gl.uniform1f(stroke.u.u_grow, grow); gl.drawArrays(gl.TRIANGLE_STRIP, from * 2, n * 2); };
    go(extra, 0, extra.ink, 0, 0);
    for (const t of [3, 2]) { go(axons, ...ranges.axons[t], 0, 1); go(limbs, ...ranges.limbs[t], 0, 1); }
    go(axons, ...ranges.axons[1], 0, 1); go(limbs, ...ranges.limbs[1], 1, 0); go(limbs, ...ranges.limbs[1], 0, 1);
    go(axons, ...ranges.axons[0], 0, 1);
    for (const k of ['lamp', 'pend']) if (extra[k]) { go(extra, ...extra[k], 1, 0); go(extra, ...extra[k], 0, 1); }
    const now = performance.now() / 1000;
    for (const c of order) if (c.tier === 0) { const g = c.born ? Math.max(0, (now - c.born) * 0.9) : 1e9; if (c.born && g < 1e9) { const sl = slots.get(c.i); go(axons, sl.at, sl.n, 0, 1, g * 3); } go(limbs, c.from, c.n, 2, 0, g); go(limbs, c.from, c.n, 0, 1, g); }
    gl.disable(gl.BLEND);
    reliefDirty = graftAt.some((c) => now - c.born < 6);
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
    for (const m of s.imps) {
      if (!m) continue;
      const lit = shine && shine.id === m.id ? Math.max(0, 1 - (now - shine.at) / 5) : 0, k = Math.min(1.3, m.hold) * 0.75 + (m.own ? 0.08 : 0);
      if (k < 0.05 && !lit) continue;
      const count = Math.min(220, Math.round(150 * m.len + 40));
      for (let q = 0; q < count; q++) {
        const a = hash(m.id * 331 + q), b = hash(m.id * 97 + q * 3 + 1), c = hash(q * 7 + m.id);
        if (c > k + 0.15 + lit) continue;
        const [x, y] = pointAt(m.pts, a), an = b * 6.283, r = 0.011 * Math.sqrt(hash(q * 13 + m.id * 5)) * (1 + 0.7 * c), [u, v] = panel(x + Math.cos(an) * r, y + Math.sin(an) * r);
        put(u, v, 1.2 + 2 * c * c, b, 0.4 + 0.9 * Math.min(1, k), (view.starts ? 0.3 : 0.05) * k);
      }
      // a replay, a recall: its line lights from beginning to end
      if (lit) for (let q = 0, c = Math.round(m.len * 260); q < c; q++) {
        const f = q / c, [x, y] = pointAt(m.pts, f), [u, v] = panel(x + 0.005 * (hash(q) - 0.5), y + 0.005 * (hash(q + 0.5) - 0.5)), p = (now - shine.at) * 0.8 - f, g = p < 0 ? 0 : Math.exp(-p * 1.6) * Math.min(1, lit * 2);
        put(u, v, 1.6 + 2 * hash(q * 3), hash(q * 7), lit, 0.15 * lit + 0.7 * g);
      }
    }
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
    const ring = (x, y, r, a, hot) => { const k = Math.round(6.283 * r * view.map.s / 3.2); for (let q = 0; q < k; q++) { const an = q / k * 6.283 + now * 0.2; put(x + Math.cos(an) * r, y + Math.sin(an) * r, 1.4 + hash(q), hash(q * 5), a, hot); } };
    if (view.starts) for (const m of s.imps) if (m && m.hold > 0.1) { const [x, y] = panel(m.pts[0], m.pts[1]), r = (9.5 + 1.2 * Math.sin(now * 2 + m.id)) / view.map.s; ring(x, y, r, 1, 0.55); ring(x, y, r * 0.4, 1, 0.45); }
    if (s.hum) { const [x, y] = panel(s.hum.x, s.hum.y); for (let q = 0; q < 4; q++) { const f = (now * 0.45 + q / 4) % 1; ring(x, y, 0.02 + 0.2 * f, 1 - f, 0.6 * (1 - f) * Math.min(1, f * 6)); } }
    if (heads.size > 12) for (const k of heads.keys()) if (!s.strokes.some((st) => st.av === k)) heads.delete(k);
    while (trail.length > 4000 || (trail.length && now - trail[0][4] > 7)) trail.shift();
    for (const p of trail) { const a = now - p[4]; put(p[0], p[1] + a * a * 0.0006, p[2], p[3], Math.max(0, 1 - a / 7) * p[5], (Math.exp(-a * 1.6) * 0.75 + 0.25 * Math.max(0, 1 - a / 7)) * p[5]); }
    dustN = n;
    gl.bindBuffer(gl.ARRAY_BUFFER, dustB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dp, 0, n * 8);
  }
  view.shine = (id) => { shine = { id, at: performance.now() / 1000 }; };

  // ---- one frame ----
  function listen(h, dt) {
    const { s, A } = sim.mind, pace = 10 * Math.min(2.2, Math.max(h.speed, 0) || 0);
    vt += dt * pace;
    const push = (id, late) => { const o = id * 4; spikes[o + 3] = spikes[o + 2]; spikes[o + 2] = spikes[o + 1]; spikes[o + 1] = spikes[o]; spikes[o] = vt + late; };
    for (let i = 0; i < N; i++) if (A.last[i] !== seen[i]) { seen[i] = A.last[i]; push(i, hash(i + A.last[i]) * 0.9); }
    if (s.lamp && s.lamp.t !== seenLamp) { seenLamp = s.lamp.t; if (s.t - seenLamp < 50) push(LAMP, 0); }
    if (s.pendulum) {
      const beat = s.pendulum.last; 
      if (beat !== seenBeat) { seenBeat = beat; for (let q = 0; q < BEATS; q++) push(PEND + q, q * 0.5); }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, spikeT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 40, 31, gl.RGBA, gl.FLOAT, spikes);
    // blood and calm under the lacquer
    const gw = view.tall ? GY : GX, gh = view.tall ? GX : GY;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const c = y * GX + x, o = (view.tall ? x * GY + y : c) * 4; bodyData[o] = Math.min(255, 255 * Math.max(0, 0.75 * A.en[c] + 0.16 * A.flow[c] - 0.18)); bodyData[o + 1] = Math.min(255, 255 * A.calm[c]); bodyData[o + 2] = Math.min(255, Math.max(42 * A.feed[c], 90 * (A.flow[c] - 1), 0)); }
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

  view.frame = (h, { dt, now }) => {
    if (gl.isContextLost()) return;
    if (h.sim !== sim) { sim = h.sim; if (!relief) layout(); build(); }
    const { s } = sim.mind;
    if (canvas.clientWidth !== view.css[0] || canvas.clientHeight !== view.css[1]) layout();
    cool += (Math.min(1, s.deep + 0.72 * s.dream) - cool) * Math.min(1, dt * 0.7);
    while (grown < s.grafts) graft();
    gifts();
    listen(h, dt); lampMoves(dt, now);
    if (rewire()) lastFlush ||= now;
    if (lastFlush && now - lastFlush > 2.5) { lastFlush = 0; reliefDirty = true; }
    if (reliefDirty) carve();

    // firing
    gl.bindFramebuffer(gl.FRAMEBUFFER, E[0].f); gl.viewport(0, 0, E[0].w, E[0].h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(spark.p); gl.uniform4f(spark.u.u_xf, ...view.xf); gl.uniform1f(spark.u.u_px, view.px * view.fine); gl.uniform1f(spark.u.u_now, vt); gl.uniform1f(spark.u.u_sel, view.sel);
    bind(spark, 'u_spk', 0, spikeT);
    for (const b of [axons, limbs]) { gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, b.used * 2); }
    if (extra.used > extra.ink) { gl.bindVertexArray(extra.vao); gl.drawArrays(gl.TRIANGLE_STRIP, extra.ink * 2, (extra.used - extra.ink) * 2); }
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
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    const c = compose, d = view.dpr, m = view.mount, [w, hh] = view.css;
    gl.useProgram(c.p);
    ['u_g0', 'u_g1', 'u_gr', 'u_e', 'u_b', 'u_b2', 'u_body'].forEach((name, q) => bind(c, name, q, [relief.t[0], relief.t[1], gr.t[0], E[0].t[0], E[view.fine < 1 ? 1 : 2].t[0], E[view.fine < 1 ? 3 : 4].t[0], bodyT.t][q]));
    bind(c, 'u_hud', 7, view.hud?.tex ?? blank); bind(c, 'u_trace', 8, view.trace?.tex ?? blank); bind(c, 'u_cap', 9, view.caption?.tex ?? blank);
    gl.uniform4f(c.u.u_wo, ...view.wo); gl.uniform4f(c.u.u_lamp, view.lamp.x, view.lamp.y, 0.34, lerp(1.25, 0.62, cool) * (1 - 0.25 * Math.max(0, s.tired - 0.5) * (1 - cool)));
    gl.uniform4f(c.u.u_frame, m.l * d, m.t * d, (w - m.r) * d, (hh - m.b) * d);
    for (const [l, u] of [[view.trace, c.u.u_trc], [view.caption, c.u.u_cpr]]) { const r = l?.rect ?? [-9, -9, 1, 1]; gl.uniform4f(u, r[0] * d, r[1] * d, r[2] * d, r[3] * d); }
    gl.uniform1f(c.u.u_cpa, view.caption?.alpha ?? 0);
    gl.uniform2f(c.u.u_res, canvas.width, canvas.height); gl.uniform1f(c.u.u_px, view.px); gl.uniform1f(c.u.u_dpr, d); gl.uniform1f(c.u.u_cool, cool); gl.uniform1f(c.u.u_time, now % 10);
    gl.uniform4f(c.u.u_sheet, 0, 0, view.tall ? 1 : view.map.long, view.tall ? view.map.long : 1);
    quad();

    sift(dt, now);
    if (dustN && !view.veil) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(m.l * d, m.b * d, (w - m.l - m.r) * d, (hh - m.t - m.b) * d);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(dust.p);
      gl.uniform4f(dust.u.u_xf, ...view.xf); gl.uniform4f(dust.u.u_lamp, view.lamp.x, view.lamp.y, 0.34, 1); gl.uniform1f(dust.u.u_dpr, d); gl.uniform1f(dust.u.u_cool, cool);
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
