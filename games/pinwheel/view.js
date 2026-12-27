// Draws the galaxy: sim cells -> polar plate -> ray-marched disc, plus stars that ride the cells.
import { NR, NC, NCELL, OFF, RAD, ROUT, DISC, OLDEN, FADE, spinAt } from './sim.js';
import { GROUNDS } from './worlds.js';
import { SJ, SI, SF, restAt } from './bodies.js';
import { LOOKS } from './looks.js';
import { makeRng } from '../../shared/rng.js';
import { PROGRAMS } from './shaders.js';

const TAU = Math.PI * 2, WRAP = 65520, CW = Math.max(...NCELL);
const NSTAR = 200000, NHII = 4096, NFIELD = 90000, NBULGE = 9000, NDWARF = 2600, HIST = 24, NSHEET = SJ * SI * 34, KNOT = 30, NLOOSE = 210 * KNOT, NSPRITE = 1100;
let spin = GROUNDS.home.spin;
const om = (c) => TAU * spinAt(spin, c);
const lerp = (a, b, f) => a + (b - a) * f;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rnd = makeRng(11).next; // decoration only, seeded so the plate is always framed the same
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
export const BANDS = ['visible', 'infrared', 'radio', 'xray'];

export function createView(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This galaxy needs WebGL 2 with float buffers.');
  const prog = {};
  for (const [name, [vs, fs]] of Object.entries(PROGRAMS)) prog[name] = compile(name, vs, fs);

  function compile(name, vs, fs) {
    const p = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; };
    const a = add(gl.VERTEX_SHADER, vs), b = add(gl.FRAGMENT_SHADER, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(a)}${gl.getShaderInfoLog(b)}${gl.getProgramInfoLog(p)}`);
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i), key = q.name.replace('[0]', ''); u[key] = { loc: gl.getUniformLocation(p, q.name), type: q.type }; }
    return { p, u };
  }
  let cur;
  function use(name, vals = {}) { cur = prog[name]; gl.useProgram(cur.p); set(vals); }
  function set(vals) {
    let unit = 0;
    for (const [k, { loc, type }] of Object.entries(cur.u)) {
      const v = vals[k] ?? shared[k];
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex ?? v); gl.uniform1i(loc, unit++); }
      else if (v === undefined) continue;
      else if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, v);
    }
  }
  const shared = {};

  function target(w, h, { fmt = gl.RGBA16F, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, wrapT = wrap, mips = false } = {}) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } };
  const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); };
  const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
  const emptyVao = gl.createVertexArray();
  const quad = () => { gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const over = (s, d) => { if (s === undefined) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(s, d); } };

  // attributes: list of vec4s; divisor 1 for instanced quads
  function buffer(count, vecs, instanced, data) {
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), F = vecs * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); else gl.bufferData(gl.ARRAY_BUFFER, count * F * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < vecs; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); if (instanced) gl.vertexAttribDivisor(i, 1); }
    return { vao, vbo, count, F };
  }
  // Ring buffer of particles written in batches.
  function pool(count, vecs, instanced) {
    const b = buffer(count, vecs, instanced), F = b.F;
    const clear = new Float32Array(count * F); for (let i = 0; i < count; i++) clear[i * F + 4] = -1e6;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, clear);
    let head = 0; const batch = [];
    return { ...b, add(...v) { batch.push(...v); }, flush() {
      if (!batch.length) return;
      const all = new Float32Array(batch.length > count * F ? batch.slice(-count * F) : batch); batch.length = 0;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
      const n = all.length / F, first = Math.min(n, count - head);
      gl.bufferSubData(gl.ARRAY_BUFFER, head * F * 4, all, 0, first * F);
      if (first < n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, all, first * F);
      head = (head + n) % count;
    }, reset() { batch.length = 0; head = 0; gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, clear); } };
  }

  // --- static scenery -------------------------------------------------------
  const noise = target(1024, 1024, { fmt: gl.RGBA8, wrap: gl.REPEAT, mips: true });
  into(noise); over(); use('noise'); quad(); mips(noise);
  const polar = target(1024, 180, { wrap: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE, mips: true });
  const data = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); return t; };
  let cellsA = data(CW, NR), cellsB = data(CW, NR);
  const cellBuf = new Float32Array(CW * NR * 4), ringTex = data(NR, 1), ringBuf = new Float32Array(NR * 4);

  const field = (() => {
    const a = new Float32Array((NFIELD + NBULGE) * 8); let o = 0;
    for (let i = 0; i < NFIELD; i++) {
      let r; do r = -0.24 * Math.log(1 - rnd()) - 0.24 * Math.log(1 - rnd()); while (r > 1.06 || r < 0.05);
      const k = clamp(Math.round(r * ROUT - 3.5), 0, NR - 1);
      a.set([k, rnd(), gauss() * 1.1, gauss() * 1.6, gauss() * 0.026, 0.009 * Math.min(26, rnd() ** -0.8), 4300 + 3200 * rnd(), 0], o); o += 8;
    }
    for (let i = 0; i < NBULGE; i++) {
      const r = 0.085 / Math.sqrt(rnd() ** (-2 / 3) - 1), z = 2 * rnd() - 1, t = TAU * rnd(), q = Math.sqrt(1 - z * z);
      a.set([r * q * Math.cos(t), r * q * Math.sin(t), r * z * 0.72, 0, 0, r > 0.9 ? 0 : 0.02 * Math.min(12, rnd() ** -0.8), 4000 + 1500 * rnd(), 1], o); o += 8;
    }
    return buffer(NFIELD + NBULGE, 2, false, a);
  })();
  const dwarfStars = (() => {
    const a = new Float32Array(NDWARF * 8);
    for (let i = 0; i < NDWARF; i++) {
      const r = Math.min(3, 0.5 / Math.sqrt(rnd() ** (-2 / 3) - 1)), z = 2 * rnd() - 1, t = TAU * rnd(), q = Math.sqrt(1 - z * z);
      a.set([r * q * Math.cos(t), r * q * Math.sin(t) * 0.7, r * z * 0.55, 0, 0, 0.03 * Math.min(14, rnd() ** -0.8), rnd() < 0.25 ? 9000 + 9000 * rnd() : 3800 + 2200 * rnd(), i % 3 ? 0 : rnd() ** 1.4], i * 8);
    }
    return buffer(NDWARF, 2, false, a);
  })();
  const sheetStars = (() => {
    const a = new Float32Array(NSHEET * 8);
    for (let i = 0; i < NSHEET; i++) a.set([i % SJ, rnd() * SI, gauss() * 0.75, gauss(), 0, 0.016 * Math.min(22, rnd() ** -0.85), 3700 + 3000 * rnd(), gauss()], i * 8);
    return buffer(NSHEET, 2, false, a);
  })();
  const sheetTex = [0, 1].map(() => data(SI, SJ * 2)), sheetBuf = new Float32Array(SI * SJ * 2 * 4);
  const loose = buffer(NLOOSE, 2, false), looseBuf = new Float32Array(NLOOSE * 8);
  const knotStars = Array.from({ length: 997 }, () => [gauss(), gauss(), gauss(), 0.05 * Math.min(30, rnd() ** -0.95), rnd()]);

  // Foreground stars and distant galaxies differ from place to place.
  // Only those near the view are sent to the GPU.
  let near, far;
  const crowd = (n, vecs, all) => { const b = buffer(n, vecs, true); return { ...b, all, some: new Float32Array(n * b.F), n: 0 }; };
  const aimed = { fwd: [0, 0, 0], wide: 0 };
  function pickOut() {
    const wide = Math.hypot(...tan); if (fwd[0] * aimed.fwd[0] + fwd[1] * aimed.fwd[1] + fwd[2] * aimed.fwd[2] > Math.cos(0.04) && Math.abs(wide / aimed.wide - 1) < 0.05) return;
    aimed.fwd = [...fwd]; aimed.wide = wide; const least = Math.cos(Math.atan(1.26 * wide) + 0.05);
    for (const b of [near, far]) {
      const { all, some, F } = b; b.n = 0;
      for (let o = 0; o < all.length; o += F) if (all[o] * fwd[0] + all[o + 1] * fwd[1] + all[o + 2] * fwd[2] > least) { for (let i = 0; i < F; i++) some[b.n * F + i] = all[o + i]; b.n++; }
      gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, some, 0, b.n * F);
    }
  }
  function heavens(seed, look) {
  for (const b of [near, far]) if (b) { gl.deleteBuffer(b.vbo); gl.deleteVertexArray(b.vao); }
  aimed.wide = 0;
  const rnd = makeRng(seed).next, onSphere = () => { const z = 2 * rnd() - 1, t = TAU * rnd(), q = Math.sqrt(1 - z * z); return [q * Math.cos(t), q * Math.sin(t), z]; };
  near = (() => {
    const n = 5200, a = new Float32Array(n * 8), tint = [[0.62, 0.76, 1], [0.86, 0.92, 1], [1, 0.95, 0.86], [1, 0.82, 0.6], [1, 0.66, 0.42]];
    for (let i = 0; i < n; i++) {
      const f = Math.min(26, 0.045 * (1 - rnd()) ** -0.86), c = tint[(rnd() * 5) | 0];
      a.set([...onSphere(), f > 3 ? 40 + 26 * Math.log2(f) : 7 + 9 * Math.sqrt(f), ...c, f], i * 8);
    }
    return crowd(n, 2, a);
  })();
  far = (() => {
    const kin = look.crowd ? 420 : 0, n = 15000 + kin, a = new Float32Array(n * 12), c0 = look.crowd && ray(W * 0.3, H * 0.32);
    for (let i = 0; i < n; i++) {
      const own = i >= 15000, size = own ? 3 * Math.min(16, (1 - rnd()) ** -0.55) : 1.5 * Math.min(13, (1 - rnd()) ** -0.62), old = own ? rnd() < 0.9 : rnd() < 0.45, b = own ? 0.16 + 0.22 * rnd() : 0.05 + 0.10 * rnd() ** 2, red = own ? 0.15 + 0.3 * rnd() : rnd();
      const c = old ? [1, 0.72 - 0.2 * red, 0.46 - 0.25 * red] : [0.72, 0.84, 1].map((v, j) => lerp(v, [1, 0.8, 0.62][j], red * 0.9));
      let d = onSphere();
      if (own) { const q = 0.03 + 0.34 * rnd() ** 1.4, l = Math.hypot(...c0); d = d.map((v, j) => c0[j] / l + v * q); const m = Math.hypot(...d); d = d.map((v) => v / m); }
      a.set([...d, size, c[0] * b, c[1] * b, c[2] * b, !old && size > 4 ? 1 : 0, TAU * rnd(), old ? 0.6 + 0.4 * rnd() : 0.16 + 0.8 * rnd(), rnd() < 0.5 ? 1 : -1, rnd()], i * 12);
    }
    return crowd(n, 3, a);
  })();
  }

  // --- things that follow the sim ------------------------------------------
  const stars = pool(NSTAR, 2, false), hii = pool(NHII, 2, true);
  const sprites = buffer(NSPRITE, 3, true), spriteBuf = new Float32Array(NSPRITE * 12);
  let spriteN = 0;
  const flashes = [], shells = [];
  const trails = new Map(), falls = new Map();
  let simRef = null, world = null, look = LOOKS.home, tick = -1, rate = 40, quasar = 0, reach = 0, frameNo = 0, exposure = 1;

  const cellPos = (c) => { const k = ringIndex(c); return [k, (c - OFF[k] + 0.5) / NCELL[k]]; };
  const ringIndex = (c) => { let a = 0, b = NR - 1; while (a < b) { const m = (a + b + 1) >> 1; if (OFF[m] <= c) a = m; else b = m - 1; } return a; };

  function cellsAt(s) {
    const t = s.t;
    for (let k = 0; k < NR; k++) {
      let o = k * CW * 4;
      for (let c = OFF[k], e = c + NCELL[k]; c < e; c++, o += 4) {
        const age = t - s.born[c], y = s.y[c] * 12;
        cellBuf[o] = s.g[c] + s.w[c] * 0.3;
        if (age > 600) { cellBuf[o + 1] = cellBuf[o + 2] = cellBuf[o + 3] = 0; continue; }
        cellBuf[o + 1] = y * (1 - Math.exp(-age / 6)) * Math.exp(-age / 20) * 1.6;
        cellBuf[o + 2] = y * Math.exp(-age / 48) * Math.min(1, 0.08 + age / 16) + s.m[c] * 12 * Math.exp(-age / OLDEN) * 0.45;
        cellBuf[o + 3] = age < 15 ? y * Math.min(1, age / 2) * (1 - age / 15) : 0;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, cellsB);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CW, NR, gl.RGBA, gl.FLOAT, cellBuf);
  }

  // Stars and glowing gas for a cell that ignited `age` seconds ago.
  function born(s, c, when, thin) {
    const [k, a0] = cellPos(c), mass = s.y[c], n = clamp(mass * 330 * thin, 3, 70), at = ((when % WRAP) + WRAP) % WRAP, step = 1 / NCELL[k];
    const cx = gauss() * 0.3, cy = gauss() * 0.3 * step;
    for (let i = 0; i < n; i++) {
      const lum = Math.min(4, 0.042 * (1 - rnd()) ** -0.95 * (0.7 + mass * 3)), life = clamp(150 * (lum / 0.042) ** -0.36, 20, 165) * (0.8 + 0.4 * rnd());
      const loose = i % 4 === 0 ? 1.9 : 0.8;
      stars.add(k, a0 + cy, cx + gauss() * loose, gauss() * loose, (at + 1.5 * rnd()) % WRAP, lum, life, gauss() * 0.35);
    }
    const knots = mass > 0.11 ? 4 : mass > 0.06 ? 3 : 2;
    for (let i = 0; i < knots; i++) hii.add(k, a0 + cy, cx + gauss() * 0.6 * i ** 0.5, gauss() * 0.7 * i ** 0.5, (at + 2 * i * rnd()) % WRAP, (0.4 + 2.2 * Math.sqrt(mass)) * (0.22 + 1.0 * rnd() ** 3.2), rnd(), 9 + 11 * rnd());
  }

  function follow(sim) {
    const s = sim.s, mate = s.dwarfs.find((d) => d.mate); beside = mate ? [mate.x / ROUT, mate.y / ROUT] : null;
    const jump = sim !== simRef || s.t < tick || s.t - tick > 40 || world !== s.world;
    if (!jump && s.t === tick) return false;
    if (world !== s.world || sim !== simRef) settleIn(s);
    sheetTex.reverse(); sheets(s); if (jump) { sheetTex.reverse(); sheets(s); }
    [cellsA, cellsB] = [cellsB, cellsA];
    cellsAt(s);
    if (jump) {
      simRef = sim; gl.bindTexture(gl.TEXTURE_2D, cellsA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CW, NR, gl.RGBA, gl.FLOAT, cellBuf);
      stars.reset(); hii.reset(); flashes.length = shells.length = 0; trails.clear(); falls.clear();
      const recent = []; for (let c = 0; c < NC; c++) if (s.t - s.born[c] < 170) recent.push(c);
      recent.sort((a, b) => s.born[a] - s.born[b]);
      const thin = Math.min(1, 5200 / recent.length);
      for (const c of recent) born(s, c, s.born[c] - 0.5, thin);
      rate = s.avg.births;
    } else {
      const thin = Math.min(1, 42 / Math.max(10, rate));
      let n = 0;
      for (let q = s.burn.length - 1; q >= 0; q--) {
        const c = s.burn[q], b = s.born[c]; if (b <= tick) break;
        const lit = s.fuse || s.t < fused, when = lit ? b - 1 + (q % 9) / 9 : b + rnd() - 0.5;
        born(s, c, when, thin); n++;
        if (lit && flashes.length < 260) { const [k, a] = cellPos(c); flashes.push({ k, a, x: 0, y: 0, at: when, life: 2.2, amp: 9, c: [1, 0.55, 0.62] }); }
      }
      rate += (n / (s.t - tick) - rate) * 0.02;
      for (const c of s.burn) if (s.t - s.born[c] === 5 && rnd() < 0.035) { const [k, a] = cellPos(c); flashes.push({ k, a, x: gauss() * 0.4, y: gauss() * 0.4, at: s.t + rnd(), life: 3.5, amp: 5 + 14 * rnd() ** 3, c: [0.8, 0.9, 1] }); }
    }
    fused = s.fuse ? s.t + 2 : fused; stars.flush(); hii.flush();
    tick = s.t; return jump;
  }

  let fused = -1;
  const shine = (s, j) => { const due = j < SJ ? s.due : s.mateDue; return Math.min(1, (s.t - s.laid[j]) / FADE) * (due?.j === j % SJ ? clamp((due.at - s.t) / FADE, 0, 1) : 1); };
  const sheetRow = (f, row, s) => { for (let o = 0, q = row * SI * 4; o < f.length; o += SF, q += 4) { sheetBuf[q] = f[o] / ROUT; sheetBuf[q + 1] = f[o + 1] / ROUT; sheetBuf[q + 2] = f[o + 2] / ROUT; sheetBuf[q + 3] = shine(s, row + ((o / SF / SI) | 0)); } };
  function sheets(s) {
    sheetRow(s.fringe, 0, s); if (s.mateSheet) sheetRow(s.mateSheet, SJ, s);
    gl.bindTexture(gl.TEXTURE_2D, sheetTex[1]); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SI, SJ * 2, gl.RGBA, gl.FLOAT, sheetBuf);
  }
  // A new galaxy: its rotation, its light, its sky.
  function settleIn(s) {
    const first = world === null; world = s.world; look = LOOKS[world]; spin = GROUNDS[world].spin;
    Object.assign(HOME, look.home); Object.assign(goal, HOME); Object.assign(cam, HOME); if (!first) cam.zoom = 0.06;
    place(0); if (!first) { const z = cam.zoom; cam.zoom = HOME.zoom; place(0); heavens(s.seed * 31 + look.kind, look); cam.zoom = z; } else heavens(s.seed * 31 + look.kind, look);
    skyDirs();
  }

  function event(e, sim) {
    const s = sim.s; if (e.c === undefined) return;
    const [k, a] = cellPos(e.c), base = { k, a, x: gauss() * 0.3, y: gauss() * 0.3, at: s.t };
    if (e.type === 'hypernova') { flashes.push({ ...base, life: 11, amp: 150, c: [0.85, 0.92, 1] }); shells.push({ ...base, life: 130, size: 0.05, h: [rnd(), rnd()], amp: 0.75 }); }
    if (e.type === 'whitedwarf') { flashes.push({ ...base, life: 9, amp: 90, c: [1, 0.96, 0.88], z: gauss() * 0.02 }); shells.push({ ...base, life: 80, size: 0.028, h: [rnd(), rnd()], amp: 0.5 }); }
    if (e.type === 'kilonova') { flashes.push({ ...base, life: 8, amp: 70, c: [0.6, 0.75, 1], z: gauss() * 0.03 }, { ...base, life: 16, amp: 22, c: [1, 0.35, 0.18], at: s.t + 2 }); }
  }

  // --- camera ----------------------------------------------------------------
  const HOME = { ...LOOKS.home.home };
  const cam = { ...HOME }, goal = { ...HOME }; let idle = 0, sway = 0, W = 1, H = 1, px = 1, win = [-1.1, -1.1, 1.1, 1.1];
  const eye = [0, 0, 5], right = [1, 0, 0], up = [0, 1, 0], fwd = [0, 0, -1], tan = [0.25, 0.25];
  const lean = [0, 0]; // at rest beside a neighbour, the camera leans towards it
  let kept = null, beside = null; // a cell the camera stays with
  function place(dt) {
    if (kept !== null && lastPh && dt) { const p = api.cellPlace(kept); goal.x = p[0]; goal.y = p[1]; if (Math.abs(cam.zoom / goal.zoom - 1) < 0.1) { cam.x += (p[0] - cam.x) * 0.2; cam.y += (p[1] - cam.y) * 0.2; } }
    const f = 1 - Math.exp(-dt * 7);
    for (const k in cam) cam[k] += (goal[k] - cam[k]) * f;
    idle += dt; sway += dt * clamp((idle - 8) / 20, 0, 1);
    const tilt = cam.tilt + 0.07 * Math.sin(sway * 0.021), az = cam.az + 0.16 * Math.sin(sway * 0.013);
    const by = beside && kept === null && goal.zoom === HOME.zoom ? 0.3 * Math.min(1, 3.2 / Math.hypot(...beside)) : 0;
    for (const i of [0, 1]) lean[i] += ((by ? beside[i] * by : 0) - lean[i]) * (1 - Math.exp(-dt * 0.12));
    const fit = Math.max(1, (0.80 * H) / W), z = Math.sqrt(cam.zoom), T0 = 0.24;
    tan[1] = T0 / z; tan[0] = (tan[1] * W) / H;
    const dist = (0.985 * fit) / T0 / z;
    const st = Math.sin(tilt), ct = Math.cos(tilt), ca = Math.cos(az), sa = Math.sin(az);
    fwd[0] = -st * ca; fwd[1] = -st * sa; fwd[2] = -ct;
    eye[0] = cam.x + lean[0] - fwd[0] * dist; eye[1] = cam.y + lean[1] - fwd[1] * dist; eye[2] = -fwd[2] * dist;
    const u = [-ct * ca, -ct * sa, st], r = [fwd[1] * u[2] - fwd[2] * u[1], fwd[2] * u[0] - fwd[0] * u[2], fwd[0] * u[1] - fwd[1] * u[0]];
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    for (let i = 0; i < 3; i++) { right[i] = cr * r[i] + sr * u[i]; up[i] = cr * u[i] - sr * r[i]; }
    if (H > W * 1.3) for (let i = 0; i < 3; i++) eye[i] -= up[i] * 0.1 * dist * tan[1]; // make room for the notes
    window_();
  }
  const ray = (sx, sy) => { const nx = (sx / W) * 2 - 1, ny = 1 - (sy / H) * 2; return [0, 1, 2].map((i) => fwd[i] + right[i] * nx * tan[0] + up[i] * ny * tan[1]); };
  const hit = (sx, sy, z = 0) => { const d = ray(sx, sy), t = (z - eye[2]) / d[2]; return t > 0 && t < 60 ? [eye[0] + d[0] * t, eye[1] + d[1] * t] : null; };
  // Part of the disc in view, so the plate always matches screen resolution.
  function window_() {
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    for (let i = 0; i <= 16; i++) for (let j = 0; j <= 12; j++) for (const z of [-0.03, 0.03]) {
      const p = hit((i / 16) * W, (j / 12) * H, z); if (!p) { x0 = y0 = -1.12; x1 = y1 = 1.12; continue; }
      const r = Math.hypot(...p), q = r > 1.12 ? 1.12 / r : 1;
      x0 = Math.min(x0, p[0] * q); x1 = Math.max(x1, p[0] * q); y0 = Math.min(y0, p[1] * q); y1 = Math.max(y1, p[1] * q);
    }
    const m = 0.06 + 0.12 * Math.max(x1 - x0, y1 - y0), s = Math.max(x1 - x0, y1 - y0) / 2 + m, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    win = s > 1.12 ? [-1.12, -1.12, 1.12, 1.12] : [cx - s, cy - s, cx + s, cy + s];
  }
  // The other galaxies hang at fixed places in the sky, chosen so they can be seen from where the camera rests.
  const others = [];
  function skyDirs() {
    const keep = { ...cam }; Object.assign(cam, HOME); const i0 = idle; idle = 0; place(0);
    const spots = H > W * 1.2 ? [[0.2, 0.235], [0.82, 0.27], [0.86, 0.66]] : [[0.285, 0.13], [0.735, 0.105], [0.93, 0.44]];
    others.length = 0; Object.keys(LOOKS).filter((id) => id !== world).forEach((id, i) => { const d = ray(spots[i][0] * W, spots[i][1] * H), l = Math.hypot(...d); others.push({ id, dir: d.map((v) => v / l), size: [30, 24, 30, 34][LOOKS[id].kind] * (H > W * 1.2 ? 0.8 : 1) }); });
    Object.assign(cam, keep); idle = i0; place(0);
  }
  const skyAt = (d) => { const w = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2]; if (w < 0.1) return null; return [((d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / (w * tan[0]) * 0.5 + 0.5) * W, (0.5 - (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / (w * tan[1]) * 0.5) * H]; };

  function project(x, y, z = 0) {
    const d = [x - eye[0], y - eye[1], z - eye[2]], dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], w = dot(fwd);
    return w > 0.01 ? [(dot(right) / (w * tan[0]) * 0.5 + 0.5) * W, (0.5 - dot(up) / (w * tan[1]) * 0.5) * H] : null;
  }

  // --- targets -----------------------------------------------------------------
  let hdr, map, dome, glow, discs = [], bloom = [], quality = 1;
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; px = dpr * quality;
    canvas.width = Math.round(W * px); canvas.height = Math.round(H * px);
    for (const t of [hdr, map, dome, glow, ...bloom, ...discs.flatMap((d) => [d.disc, d.wind])]) drop(t);
    const w = canvas.width, h = canvas.height, part = (k, o) => target(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), o), vs = dpr > 1.4 ? 0.62 : 1;
    hdr = target(w, h); dome = part(0.25); glow = part(vs / 4);
    discs = [0, 1].map(() => ({ disc: part(vs), wind: part(vs * 0.75) })); shown = false;
    const m = Math.max(W, H) < 1000 ? 1024 : quality < 0.8 ? 1152 : 1536; map = target(m, m, { mips: true });
    bloom = []; for (let i = 1; i <= 7; i++) bloom.push(target(Math.max(2, w >> i), Math.max(2, h >> i), { fmt: gl.R11F_G11F_B10F }));
    if (world) skyDirs();
  }
  addEventListener('resize', resize);

  // --- frame ---------------------------------------------------------------------
  const band = [1, 0, 0, 0]; let bandAt = 0, veil = 1;
  const cellXYZ = (o, now, ph) => { const rc = RAD[o.k], r = rc + o.x, age = Math.max(0, now - o.at), a = TAU * (o.a + ph[o.k]) + o.y / rc + (om(r) - om(rc)) * age; return [(Math.cos(a) * r) / ROUT, (Math.sin(a) * r) / ROUT, o.z ?? 0]; };
  // kind: 0 glow, 1 flash, 2 shell, 3 cloud. size > 0 in disc radii, < 0 in pixels.
  function sprite(p, size, col, kind, h = [0, 0]) { if (spriteN < NSPRITE) { spriteBuf.set([p[0], p[1], p[2], size, col[0], col[1], col[2], kind, h[0], h[1], h[2] ?? 0, h[3] ?? 0], spriteN * 12); spriteN++; } }

  // The plate and the disc change slowly. They are drawn in turns, a part per frame, all parts at one moment and from one
  // camera (`still`), and carried along in between (uLag). discs[0] is the one shown, discs[1] the one being drawn.
  let still = null, turn = 0, shown = false, plate = null;
  const EYE = ['uEye', 'uRight', 'uUp', 'uFwd', 'uTan', 'uThin', 'uFrame'], copy = (v) => (Array.isArray(v) ? v.slice() : v);
  const strip = (t, i, n) => { into(t); gl.enable(gl.SCISSOR_TEST); const y = Math.round((t.h * i) / n); gl.scissor(0, y, t.w, Math.round((t.h * (i + 1)) / n) - y); quad(); gl.disable(gl.SCISSOR_TEST); };
  const ground = (i, n) => () => { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ZERO); use('map', still); strip(map, i, n); };
  const slab = (i, n) => () => { over(); use('volume', still); strip(discs[1].disc, i, n); };
  const gust = (i, n) => () => { const on = still.uCore[0] > 0.003 || still.uBand[3] > 0.01; discs[1].blow = on ? 1 : 0; if (on) { over(); use('wind', still); strip(discs[1].wind, i, n); } };
  const TURNS = [
    () => {
      still = Object.fromEntries(Object.entries(shared).map(([k, v]) => [k, copy(v)])); still.at = lastNow;
      over(); into(polar); use('unwrap', { uA: cellsA, uB: cellsB }); quad(); mips(polar);
      into(map); gl.clear(gl.COLOR_BUFFER_BIT); over(gl.ONE, gl.ONE); use('hii', still); gl.bindVertexArray(hii.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NHII);
    },
    ground(0, 3), ground(1, 3),
    () => { ground(2, 3)(); mips(map); plate = { at: still.at, win: still.uWin }; }, // the stars read only the smaller copies, which change here
    gust(0, 2), gust(1, 2),
    slab(0, 5), slab(1, 5), slab(2, 5), slab(3, 5),
    () => { slab(4, 5)(); discs.reverse(); discs[0].still = still; shown = true; },
  ];
  const DISCS = 4; // the first turn that needs the camera
  function next(n) { while (n--) { TURNS[turn](); turn = (turn + 1) % TURNS.length; } }
  // How far the camera has moved since a disc was drawn, in halves of the screen.
  function moved(a) {
    const q = Math.hypot(...eye), o = [0, 1, 2].map((i) => eye[i] - a.uEye[i]), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return Math.max(Math.hypot(dot(o, right), dot(o, up)) / (q * tan[1]), Math.hypot(...fwd.map((v, i) => v - a.uFwd[i])), Math.hypot(...right.map((v, i) => v - a.uRight[i])), Math.abs(Math.log(tan[1] / a.uTan[1])));
  }
  function refresh(now, step, jump) {
    const size = (w) => w[2] - w[0], slack = plate && 0.05 * size(plate.win);
    if (jump || !shown || now < still.at || now - plate.at > 0.8 || size(plate.win) > 1.4 * size(win) || [0, 1].some((i) => win[i] < plate.win[i] - slack || win[i + 2] > plate.win[i + 2] + slack)) { turn = 0; next(TURNS.length); }
    else if (moved(discs[0].still) > 0.02) {
      if (turn && turn < DISCS) next(DISCS - turn);
      for (const k of EYE) still[k] = copy(shared[k]);
      turn = DISCS; next(TURNS.length - DISCS);
    } else next(clamp(Math.ceil(step * 30), 1, TURNS.length)); // a round at least every 0.4 seconds of the galaxy, if the frames allow
  }

  let lastAlpha = 0;
  function frame(h, { dt, alpha }) {
    lastAlpha = alpha;
    const sim = h.sim, s = sim.s;
    if (h.quality !== quality) { quality = h.quality; resize(); }
    const jump = follow(sim); place(dt); frameNo++;
    const elder = RAD.map(GROUNDS[world].elder), fine = clamp(Math.log2(cam.zoom / 2.2) / 2.2, 0, 1);
    const now = s.t - 1 + alpha, back = 1 - alpha, ph = s.phase.map((p, k) => p - (om(RAD[k]) / TAU) * back);
    for (let k = 0; k < NR; k++) ringBuf.set([ph[k] - Math.floor(ph[k]), NCELL[k], s.old[k] + elder[k] * 0.45, s.Z[k]], k * 4);
    gl.bindTexture(gl.TEXTURE_2D, ringTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NR, 1, gl.RGBA, gl.FLOAT, ringBuf);
    for (let i = 0; i < 4; i++) band[i] += ((i === bandAt ? 1 : 0) - band[i]) * (1 - Math.exp(-dt * 3.5));
    quasar += ((s.core.lit ? 0.35 + s.core.power * 0.35 : 0) - quasar) * (1 - Math.exp(-dt * 0.9));
    reach = s.core.lit ? Math.min(0.95, (s.t - 1 + alpha - s.core.since) * 0.024) : reach * Math.exp(-dt * 0.02);
    veil += ((h.catchup ? 0.55 : 0) - veil) * (1 - Math.exp(-dt * 1.6));

    Object.assign(shared, {
      uNoise: noise, uRing: ringTex, uPolar: polar, uMap: map, uNow: ((now % WRAP) + WRAP) % WRAP, uWin: win, uBand: band, uTexel: (win[2] - win[0]) / map.w, uMapPx: map.w / (win[2] - win[0]),
      uEye: eye, uRight: right, uUp: up, uFwd: fwd, uTan: tan, uView: [canvas.width, canvas.height], uPx: px, uFrame: frameNo % 1024, uDust: 1.0, uThin: lerp(1, 0.16, clamp((Math.abs(fwd[2]) - 0.1) / 0.45, 0, 1)),
      uGain: 1.9 * cam.zoom ** 0.45 * clamp(Math.min(W / 0.8, H) / 900, 0.3, 1.15) ** 1.2 * (0.72 + 0.28 * clamp(Math.abs(Math.cos(cam.tilt)) / 0.4, 0, 1)), uSteps: 26 * Math.sqrt(quality), uLag: 0, uBar: [s.bar.a, TAU * (s.bar.ph - 0.0075 * back), 0, 0], uCore: [quasar, Math.max(0.15, reach), now % 5000, 0],
      uSpin: spin, uLook: [look.bulge, look.dust, 0, 0], uFine: fine, uSkyA: look.sky[0], uSkyB: look.sky[1], uSheetA: sheetTex[0], uSheetB: sheetTex[1], uMix: alpha,
      uHalo: [0.25 + 0.42 * (s.halo.T - 1), 0.34, 1.15 - 0.12 * s.halo.T].map((v) => (v * s.halo.m) / 3000),
    });

    const step = Math.max(0, now - lastNow); lastNow = now;
    refresh(now, step, jump);
    shared.uWin = plate.win; shared.uLag = now - plate.at; pickOut();

    over(); into(dome); use('sky'); quad();
    into(glow); gl.clear(gl.COLOR_BUFFER_BIT); over(gl.ONE, gl.ONE); drawSheets(s, true);
    const { disc, wind, blow, still: seen } = discs[0];
    over(); into(hdr); use('disc', { uTex: disc, uWind: wind, uGlow: glow, uSky: dome, uBlow: blow, uLag: now - seen.at, uEye0: seen.uEye, uRight0: seen.uRight, uUp0: seen.uUp, uFwd0: seen.uFwd, uTan0: seen.uTan }); quad();
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE); // behind the dust
    use('far', { uView: [canvas.width / quality, canvas.height / quality] }); gl.bindVertexArray(far.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, far.n);
    for (const o of others) { const L = s.left[o.id], q = LOOKS[o.id]; use('smudge', { uDir: [...o.dir, o.size * px], uKind: [q.kind, 0.31 * q.kind + 0.17, 0, 0], uTone: [L ? (L.mood === 'red' || L.mood === 'quiet' ? 0.1 : 0.7) : q.young, L ? 0.30 : 0.17, 0, 0] }); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

    over(gl.ONE, gl.ONE);
    use('field'); gl.bindVertexArray(field.vao); gl.drawArrays(gl.POINTS, 0, field.count);
    use('cluster'); gl.bindVertexArray(stars.vao); gl.drawArrays(gl.POINTS, 0, NSTAR);
    drawSheets(s, false); drawMicro(now, fine); drawKnots(s, now, back);
    visitors(sim, now, dt);
    things(sim, now, ph, dt);
    if (spriteN) {
      gl.bindBuffer(gl.ARRAY_BUFFER, sprites.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spriteBuf, 0, spriteN * 12);
      use('sprite'); gl.bindVertexArray(sprites.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spriteN); spriteN = 0;
    }
    if (quasar > 0.01) for (const side of [1, -1]) { use('beam', { uBeam: [side * (0.10 + 1.35 * reach), quasar * clamp(s.core.big / 60, 0.5, 1.8) * 1.6 * (side * fwd[2] < 0 ? 1.15 : 0.55), now % 5000, 0] }); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    use('near'); gl.bindVertexArray(near.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, near.n);

    over();
    let src = hdr;
    bloom.forEach((b, i) => { into(b); use('down', { uTex: src, uPix: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); quad(); src = b; });
    over(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) { into(bloom[i - 1]); use('up', { uTex: bloom[i], uPix: [1 / bloom[i].w, 1 / bloom[i].h], uGain: 0.85 }); quad(); }
    over(); into(null);
    use('develop', { uTex: hdr, uBloom: bloom[0], uFrame: Math.floor(performance.now() / 70) % 997, uExp: exposure, uVeil: clamp(veil, 0, 1) }); quad();
  }

  const hub = [0, 0, 0];
  function drawSheets(s, soft) {
    const mate = s.dwarfs.find((d) => d.mate), k = GROUNDS[world].mates ? 2.6 : 0.8, one = (row, gain, young, center, step, fall, wave = [0, 0, 0, 0]) => {
      use('sheet', { uWave: wave, uSheet: [row, gain, young, step / ROUT], uHub: center, uFall: fall, uSoft: soft ? Math.sqrt(cam.zoom) * (discs[0].disc.w / canvas.width) * clamp(H / 900, 0.5, 1.2) : 0 });
      gl.bindVertexArray(sheetStars.vao); gl.drawArrays(gl.POINTS, 0, soft ? NSHEET / 2 : NSHEET);
    };
    const [lo, hi] = GROUNDS[world].fringe;
    one(0, k * (0.75 + Math.min(1, s.strain * 4)), 0.35, [0, 0, 0], (hi - lo) / SJ, GROUNDS[world].mates ? 0.10 : 0.26);
    if (mate) { const b = s.t - lastNow; for (const [i, q] of ['x', 'y', 'z'].entries()) hub[i] = (mate[q] - mate['v' + q] * b) / ROUT; }
    if (s.mateSheet) one(SJ, (soft ? 0.4 : 1.6) * clamp((s.mateAt - s.t) / 400, mate ? 1 : 0, 1), 0.45, mate ? hub : [0, 0, 0], 1.6, 0.14, mate ? [mate.node, mate.inc, (lastNow * 0.02 * mate.turn) % TAU, mate.turn] : undefined);
  }
  function drawMicro(now, fine) {
    if (fine < 0.02) return;
    const half = (Math.max(win[2] - win[0], win[3] - win[1]) / 2) * ROUT * 0.92, level = Math.floor(Math.log2(cam.zoom)), h0 = 1.15 / 2 ** level * clamp(1100 / H, 0.8, 1.6), M = Math.min(150, Math.ceil((2 * half) / h0) + 2);
    const cx = (win[0] + win[2]) / 2, cy = (win[1] + win[3]) / 2, T = 480, u = now / T, gen = (q) => { const f = q - Math.floor(q); return [f * T - T / 2, 1 - Math.abs(2 * f - 1)]; }, [a0, w0] = gen(u), [a1, w1] = gen(u + 0.5);
    use('micro', { uGrid: [Math.hypot(cx, cy) * ROUT, Math.atan2(cy, cx), h0, Math.log2(cam.zoom) - level], uGen: [a0, a1, Math.sqrt(w0), Math.sqrt(w1)], uMN: [M, M], uLevel: level });
    gl.bindVertexArray(emptyVao); gl.drawArrays(gl.POINTS, 0, M * M * 6);
  }
  // Gas torn off by the wind, with the clusters it lights on the way.
  function drawKnots(s, now, back) {
    if (!s.knots.length) return;
    let n = 0; const wx = Math.cos(s.wind.a), wy = Math.sin(s.wind.a);
    for (const q of s.knots) {
      const x = (q.x - q.vx * back) / ROUT, y = (q.y - q.vy * back) / ROUT, z = (q.z - q.vz * back) / ROUT, age = now - q.at, lit = now - q.lit, big = Math.cbrt(q.m);
      const sp = Math.hypot(q.vx - wx, q.vy - wy, q.vz) + 0.3, L = (0.10 + 0.10 * Math.min(1.5, age / 60)) * big * 0.55, d = [(-q.vx * 0.5 + wx * 1.6) / sp, (-q.vy * 0.5 + wy * 1.6) / sp, (-q.vz * 0.5 + 0.5) / sp], a = Math.min(1, age / 8) * Math.min(1, q.m / 3), vis = band[0] + 0.4 * band[1];
      const hot = lit < 40 ? Math.exp(-lit / 16) : 0, end = [x + d[0] * L, y + d[1] * L, z + d[2] * L, (q.id * 0.618) % 1];
      sprite([x, y, z], 0.030 * big, [(0.045 + 0.34 * hot) * a * vis, (0.085 + 0.07 * hot) * a * vis + 0.25 * band[2] * a, (0.13 + 0.13 * hot) * a * vis + 0.3 * band[2] * a], 4, end);
      if (lit > 170) continue;
      const grow = Math.min(1, lit / 3), sz = (0.006 + 0.00011 * lit) * big * 1.3, f = grow * Math.exp(-lit / 90);
      if (lit < 14) sprite([x, y, z], 0.020 * big, [0.8, 0.16, 0.28].map((v) => v * grow * (1 - lit / 14) * 1.3 * vis), 3, [(q.id * 0.37) % 1, (q.lit * 0.13) % 1]);
      for (let i = 0; i < KNOT; i++, n++) {
        const g = knotStars[(q.id * 131 + q.lit * 17 + i) % 997], st = i > 18 ? 2.2 : 1;
        looseBuf.set([x + g[0] * sz * st + d[0] * (i > 12 ? g[4] * L * 0.45 : 0), y + g[1] * sz * st + d[1] * (i > 12 ? g[4] * L * 0.45 : 0), z + g[2] * sz + d[2] * (i > 12 ? g[4] * L * 0.45 : 0), 0, 0, g[3] * f * 1.5, 9000 + 14000 * g[4], 2], n * 8);
      }
    }
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, loose.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, looseBuf, 0, n * 8);
    use('field'); gl.bindVertexArray(loose.vao); gl.drawArrays(gl.POINTS, 0, n);
  }

  function visitors(sim, now, dt) {
    const s = sim.s, live = new Set(), draw = (id, pos, size, gain, spread) => {
      live.add(id);
      let t = trails.get(id); if (!t) trails.set(id, t = { pts: Array.from({ length: HIST }, () => pos.slice()), at: now });
      if (now - t.at > spread) { t.pts.pop(); t.pts.splice(1, 0, pos.slice()); t.at = now; }
      t.pts[0] = pos;
      const buf = new Float32Array(HIST * 4); t.pts.forEach((p, i) => buf.set([...p, HIST - 1], i * 4));
      use('dwarf', { uTrail: buf, uSize: size, uTurn: now * 0.05, uGain: shared.uGain * gain });
      gl.bindVertexArray(dwarfStars.vao); gl.drawArrays(gl.POINTS, 0, NDWARF);
    };
    const back = s.t - now;
    for (const d of s.dwarfs) {
      const p = [d.x - d.vx * back, d.y - d.vy * back, d.z - d.vz * back].map((v) => v / ROUT), big = Math.sqrt(d.m);
      if (d.mate) { draw(d.id, p, 0.040 * big, 0.8, 1e9); trails.get(d.id).pts.forEach((v, i, a) => { a[i] = p; }); sprite(p, 0.17 * big, [0.16, 0.115, 0.07], 0); sprite(p, 0.05 * big, [0.75, 0.52, 0.30], 0); sprite(p, 0.016 * big, [2.2, 1.7, 1.15], 0); continue; }
      draw(d.id, p, 0.062 * big, 0.95, 1.6);
      const lit = d.kin ? 1 : 0.55;
      sprite(p, 0.17 * big, [0.15 * lit, 0.13 * lit, 0.11 * lit], 0); sprite(p, 0.03 * big, [0.9 * lit, 0.72 * lit, 0.5 * lit], 0);
      if (d.kin) sprite(p, 0.011 * big, [1.7, 1.3, 0.85], 0);
      if (d.gas > 30) sprite(p, 0.10 * big, [0.10, 0.22, 0.34], 3, [d.id * 0.37 % 1, 0.3]);
    }
    for (const b of s.globs) {
      const q = sim.globAt({ ...b, ph: b.ph - b.om * back, node: b.node - b.prec * back }), p = [q.x / ROUT, q.y / ROUT, q.z / ROUT];
      draw(b.id, p, 0.009 * Math.sqrt(b.m), 0.9, 1e9); trails.get(b.id).pts.forEach((v, i, a) => { a[i] = p; });
      sprite(p, 0.022, [0.55, 0.42, 0.26].map((v) => v * b.m), 0);
    }
    for (const id of trails.keys()) if (!live.has(id)) trails.delete(id);
  }

  function things(sim, now, ph, dt) {
    lastPh = ph;
    const s = sim.s, vis = band[0] + 0.4 * band[1] + 0.7 * band[3];
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i], u = now - f.at; if (u > f.life) { flashes.splice(i, 1); continue; } if (u < 0) continue;
      const q = Math.min(1, u / 0.35) * Math.exp((-4.2 * u) / f.life) * (1 - u / f.life), a = f.amp * q * vis;
      sprite(cellXYZ(f, now, ph), -clamp(12 * px * Math.sqrt(f.amp) * cam.zoom ** 0.2, 16, 240 * px), f.c.map((v) => v * a), 1);
    }
    for (let i = shells.length - 1; i >= 0; i--) {
      const f = shells[i], u = (now - f.at) / f.life; if (u > 1) { shells.splice(i, 1); continue; } if (u < 0) continue;
      const a = f.amp * Math.min(1, u * 14) * (1 - u) ** 1.4 * vis;
      sprite(cellXYZ(f, now, ph), f.size * (0.12 + 0.88 * u ** 0.45), [a, a, a], 2, f.h);
    }
    const near = clamp((cam.zoom - 1.6) / 4, 0, 1); // named remnants stay, thinning over the years
    for (let i = s.atlas.length - 1, n = 0; i >= 0 && n < 40; i--) {
      const q = s.atlas[i]; if (q.w !== s.world || (q.kind !== 'remnant' && q.kind !== 'kilonova')) continue; n++;
      const [k, a] = cellPos(q.c), age = now - s.start - q.t, f = (0.05 + 0.4 * near) * clamp((age - 20) / 90, 0, 1) * (0.3 + 0.7 * Math.exp(-age / 5000)) * vis;
      sprite(cellXYZ({ k, a, x: 0, y: 0, at: now }, now, ph), (q.kind === 'remnant' ? 0.05 : 0.026) * (0.65 + 0.35 * ((q.id * 0.713) % 1) + 0.5 * Math.min(1, age / 4000)), [f, f, f], 2, [(q.id * 0.618) % 1, (q.id * 0.377) % 1, 0.35 + 0.65 * ((q.id * 0.443) % 1), 0.01 + (q.id * 0.291) % 0.98]);
    }
    for (const c of s.clouds) {
      const u = clamp(1 - (c.at - now) / 24, 0, 1); let f = falls.get(c.id); if (!f) falls.set(c.id, f = { side: rnd() < 0.5 ? 1 : -1, h: [rnd(), rnd()] });
      const a = TAU * c.a - (1 - u) * 0.35, r = (c.r / ROUT) * (1 + 0.12 * (1 - u)), q = Math.sin(Math.PI * Math.min(1, u * 1.02)) * (0.05 + c.m * 0.0006) * (band[0] + band[1] + 6 * band[2]);
      if (q > 0.001) sprite([Math.cos(a) * r, Math.sin(a) * r, f.side * 0.42 * (1 - u) ** 2], 0.05 + 0.006 * Math.sqrt(c.m), [0.35 * q, 0.75 * q, 1.0 * q], 3, f.h);
    }
    if (falls.size > 60) for (const id of falls.keys()) if (!s.clouds.some((c) => c.id === id)) falls.delete(id);
    for (const p of pours) {
      p.u += dt / 1.5; const q = Math.sin(Math.PI * clamp(p.u, 0, 1)) ** 1.3 * (band[0] + band[1] + 2 * band[2]), z = 0.34 * (1 - Math.min(1, p.u * 1.25)) ** 2, tip = [p.x, p.y, z];
      sprite(tip, 0.034, [0.10 * q, 0.34 * q, 0.50 * q], 4, [p.x + p.h[2] * (0.05 + z), p.y + p.h[3] * (0.05 + z), z + 0.10 + 0.16 * (1 - p.u), p.h[0]]);
      sprite(tip, 0.03 + 0.03 * p.u, [0.05 * q, 0.15 * q, 0.22 * q], 3, p.h);
    }
    pours = pours.filter((p) => p.u < 1);
    const hoard = s.core.fuel / s.core.need; // the fuller the core, the whiter its point
    if (!s.core.lit && hoard > 0.3) { const f = (hoard - 0.3) ** 2 * vis; sprite([0, 0, 0], 0.012 + 0.012 * hoard, [5 * f, 5.4 * f, 6 * f], 0); }
    for (const p of sinks) {
      p.u += dt / 2.6; const e = 1 - Math.min(1, p.u), r = 0.012 + 0.24 * e, a = p.a + 6.5 * (1 - e) ** 0.8, a2 = a - 1.1 * (0.35 + e), r2 = r + 0.05 * e + 0.014, q = Math.sin(Math.PI * clamp(p.u, 0, 1)) * vis * p.s;
      sprite([Math.cos(a) * r, Math.sin(a) * r, 0.01], 0.018 + 0.016 * e, [2.4 * q, 3.4 * q, 5.4 * q], 4, [Math.cos(a2) * r2, Math.sin(a2) * r2, 0.012, p.h]);
    }
    if (sinks.some((p) => p.u > 0.8)) gulp += (1 - gulp) * Math.min(1, dt * 3); else gulp *= Math.exp(-dt * 1.2);
    if (gulp > 0.01) sprite([0, 0, 0], -190 * px * Math.sqrt(cam.zoom), [17, 21, 31].map((v) => v * gulp * vis * (0.4 + hoard)), 1);
    sinks = sinks.filter((p) => p.u < 1);
    if (quasar > 0.01) { const f = quasar * (0.92 + 0.08 * Math.sin(now * 9)); sprite([0, 0, 0], -300 * px, [3 * f, 3.8 * f, 5.4 * f], 1); sprite([0, 0, 0], 0.022, [2.2 * f, 3 * f, 5 * f], 0); }

  }
  let pours = [], sinks = [], gulp = 0, lastPh = null, lastNow = 0;

  resize();
  const touch = () => { idle = 0; kept = null; };
  const api = {
    frame, event, cam: goal,
    orbit(dx, dy) { touch(); goal.az -= dx * 0.006; goal.tilt = clamp(goal.tilt - dy * 0.006, 0, Math.PI); },
    spin(a) { touch(); goal.roll += a; },
    zoom(f, sx = W / 2, sy = H / 2) {
      touch();
      const z = clamp(goal.zoom * f, 0.4, 30), p = hit(sx, sy), k = 1 - goal.zoom / z;
      if (p && Math.hypot(...p) < 1.6 && k > 0) { goal.x += (p[0] - goal.x) * k; goal.y += (p[1] - goal.y) * k; }
      if (k < 0) { const q = z <= 1 ? 1 : 1 - (z - 1) / (goal.zoom - 1 || 1); goal.x *= 1 - q; goal.y *= 1 - q; }
      goal.zoom = z;
    },
    visit(c, zoom) { touch(); kept = c; goal.zoom = zoom; },
    home() { touch(); Object.assign(goal, HOME); },
    settle() { Object.assign(cam, goal); },
    set(v) { Object.assign(goal, v); Object.assign(cam, goal); },
    // screen <-> sim world (0..1)
    pick(sx, sy) { const p = hit(sx, sy); return p && { x: 0.5 + p[0] * DISC, y: 0.5 + p[1] * DISC, r: Math.hypot(...p) }; },
    where(x, y, z = 0) { return project((x - 0.5) / DISC, (y - 0.5) / DISC, z); },
    at: (x, y, z) => project(x, y, z),
    // screen position of a sim cell, moving with it
    cell(c) { if (!lastPh) return null; const [k, a] = cellPos(c); return project(...cellXYZ({ k, a, x: 0, y: 0, at: lastNow }, lastNow, lastPh)); },
    cellPlace(c) { const [k, a] = cellPos(c), p = cellXYZ({ k, a, x: 0, y: 0, at: lastNow }, lastNow, lastPh); return p; },
    scale: () => { const a = project(cam.x, cam.y), b = project(cam.x + right[0] * 0.1, cam.y + right[1] * 0.1, right[2] * 0.1); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) * 10 : 400; },
    pour(x, y) { const a = TAU * rnd(); pours.push({ x: (x - 0.5) / DISC, y: (y - 0.5) / DISC, u: 0, h: [rnd(), rnd(), Math.cos(a), Math.sin(a)] }); },
    feed() { for (let i = 0; i < 16; i++) sinks.push({ u: -0.5 * rnd(), a: TAU * rnd(), h: rnd(), s: 0.5 + rnd() }); },
    // One picture with another camera, taken between two frames. null: the whole galaxy, as it is framed at rest.
    snap(h, at, w2, h2) {
      if (veil > 0.02) return null;
      const held = { ...cam }, sw = sway; Object.assign(cam, HOME, { zoom: HOME.zoom * 1.12 }, at ?? {}); if (!at) sway = 0;
      shown = false; frame(h, { dt: 0, alpha: lastAlpha });
      const c = document.createElement('canvas'), k = Math.min(canvas.width / w2, canvas.height / h2) * (at ? 0.8 : 1), sw2 = w2 * k, sh2 = h2 * k; c.width = w2; c.height = h2;
      c.getContext('2d').drawImage(canvas, (canvas.width - sw2) / 2, (canvas.height - sh2) / 2, sw2, sh2, 0, 0, w2, h2);
      Object.assign(cam, held); sway = sw; shown = false; frame(h, { dt: 0, alpha: lastAlpha }); return c;
    },
    // Another galaxy near a point of the screen, if there is one.
    other(sx, sy, d = 34) { for (const o of others) { const p = skyAt(o.dir); if (p && Math.hypot(p[0] - sx, p[1] - sy) < d) return o.id; } return null; },
    otherAt(id) { const o = others.find((q) => q.id === id); return o && skyAt(o.dir); },
    band(i) { bandAt = i; }, get bandAt() { return bandAt; },
    stats: () => ({ quality, zoom: cam.zoom }),
  };
  return api;
}
