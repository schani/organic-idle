// Draws the galaxy: sim cells -> polar plate -> ray-marched disc, plus stars that ride the cells.
import { NR, NC, NCELL, OFF, RAD, ROUT, DISC, OLDEN } from './sim.js';
import { makeRng } from '../../shared/rng.js';
import { PROGRAMS } from './shaders.js';

const TAU = Math.PI * 2, WRAP = 65520, CW = Math.max(...NCELL);
const NSTAR = 200000, NHII = 4096, NFIELD = 90000, NBULGE = 9000, NDWARF = 2600, HIST = 24;
const om = (c) => 2 / Math.sqrt(c * c + 25);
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
  const polar = target(2048, 360, { wrap: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE, mips: true });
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
  const onSphere = () => { const z = 2 * rnd() - 1, t = TAU * rnd(), q = Math.sqrt(1 - z * z); return [q * Math.cos(t), q * Math.sin(t), z]; };
  const far = (() => {
    const n = 15000, a = new Float32Array(n * 12);
    for (let i = 0; i < n; i++) {
      const size = 1.5 * Math.min(13, (1 - rnd()) ** -0.62), old = rnd() < 0.45, b = 0.05 + 0.10 * rnd() ** 2, red = rnd();
      const c = old ? [1, 0.72 - 0.2 * red, 0.46 - 0.25 * red] : [0.72, 0.84, 1].map((v, j) => lerp(v, [1, 0.8, 0.62][j], red * 0.9));
      a.set([...onSphere(), size, c[0] * b, c[1] * b, c[2] * b, !old && size > 4 ? 1 : 0, TAU * rnd(), old ? 0.6 + 0.4 * rnd() : 0.16 + 0.8 * rnd(), rnd() < 0.5 ? 1 : -1, rnd()], i * 12);
    }
    return buffer(n, 3, true, a);
  })();
  const near = (() => {
    const n = 5200, a = new Float32Array(n * 8), tint = [[0.62, 0.76, 1], [0.86, 0.92, 1], [1, 0.95, 0.86], [1, 0.82, 0.6], [1, 0.66, 0.42]];
    for (let i = 0; i < n; i++) {
      const f = Math.min(26, 0.045 * (1 - rnd()) ** -0.86), c = tint[(rnd() * 5) | 0];
      a.set([...onSphere(), f > 3 ? 40 + 26 * Math.log2(f) : 7 + 9 * Math.sqrt(f), ...c, f], i * 8);
    }
    return buffer(n, 2, true, a);
  })();

  // --- things that follow the sim ------------------------------------------
  const stars = pool(NSTAR, 2, false), hii = pool(NHII, 2, true);
  const sprites = buffer(600, 3, true), spriteBuf = new Float32Array(600 * 12);
  let spriteN = 0;
  const flashes = [], shells = [];
  const trails = new Map(), falls = new Map();
  let simRef = null, tick = -1, rate = 40, quasar = 0, reach = 0, frameNo = 0, exposure = 1;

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
    const s = sim.s, jump = sim !== simRef || s.t < tick || s.t - tick > 40;
    if (!jump && s.t === tick) return;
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
        born(s, c, b + rnd() - 0.5, thin); n++;
      }
      rate += (n / (s.t - tick) - rate) * 0.02;
      for (const c of s.burn) if (s.t - s.born[c] === 5 && rnd() < 0.035) { const [k, a] = cellPos(c); flashes.push({ k, a, x: gauss() * 0.4, y: gauss() * 0.4, at: s.t + rnd(), life: 3.5, amp: 5 + 14 * rnd() ** 3, c: [0.8, 0.9, 1] }); }
    }
    stars.flush(); hii.flush();
    tick = s.t;
  }

  function event(e, sim) {
    const s = sim.s; if (e.c === undefined) return;
    const [k, a] = cellPos(e.c), base = { k, a, x: gauss() * 0.3, y: gauss() * 0.3, at: s.t };
    if (e.type === 'hypernova') { flashes.push({ ...base, life: 11, amp: 150, c: [0.85, 0.92, 1] }); shells.push({ ...base, life: 130, size: 0.05, h: [rnd(), rnd()], amp: 0.75 }); }
    if (e.type === 'whitedwarf') { flashes.push({ ...base, life: 9, amp: 90, c: [1, 0.96, 0.88], z: gauss() * 0.02 }); shells.push({ ...base, life: 80, size: 0.028, h: [rnd(), rnd()], amp: 0.5 }); }
    if (e.type === 'kilonova') { flashes.push({ ...base, life: 8, amp: 70, c: [0.6, 0.75, 1], z: gauss() * 0.03 }, { ...base, life: 16, amp: 22, c: [1, 0.35, 0.18], at: s.t + 2 }); }
  }

  // --- camera ----------------------------------------------------------------
  const HOME = { tilt: 0.62, az: -0.9, roll: 0.42, zoom: 1, x: 0, y: 0 };
  const cam = { ...HOME }, goal = { ...HOME }; let idle = 0, sway = 0, W = 1, H = 1, px = 1, win = [-1.1, -1.1, 1.1, 1.1];
  const eye = [0, 0, 5], right = [1, 0, 0], up = [0, 1, 0], fwd = [0, 0, -1], tan = [0.25, 0.25];
  function place(dt) {
    const f = 1 - Math.exp(-dt * 7);
    for (const k in cam) cam[k] += (goal[k] - cam[k]) * f;
    idle += dt; sway += dt * clamp((idle - 8) / 20, 0, 1);
    const tilt = cam.tilt + 0.07 * Math.sin(sway * 0.021), az = cam.az + 0.16 * Math.sin(sway * 0.013);
    const fit = Math.max(1, (0.80 * H) / W), z = Math.sqrt(cam.zoom), T0 = 0.24;
    tan[1] = T0 / z; tan[0] = (tan[1] * W) / H;
    const dist = (0.985 * fit) / T0 / z;
    const st = Math.sin(tilt), ct = Math.cos(tilt), ca = Math.cos(az), sa = Math.sin(az);
    fwd[0] = -st * ca; fwd[1] = -st * sa; fwd[2] = -ct;
    eye[0] = cam.x - fwd[0] * dist; eye[1] = cam.y - fwd[1] * dist; eye[2] = -fwd[2] * dist;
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
  function project(x, y, z = 0) {
    const d = [x - eye[0], y - eye[1], z - eye[2]], dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], w = dot(fwd);
    return w > 0.01 ? [(dot(right) / (w * tan[0]) * 0.5 + 0.5) * W, (0.5 - dot(up) / (w * tan[1]) * 0.5) * H] : null;
  }

  // --- targets -----------------------------------------------------------------
  let hdr, vol, map, bloom = [], quality = 1, slow = 0;
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; px = dpr;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    build();
  }
  function build() {
    for (const t of [hdr, vol, map, ...bloom]) drop(t);
    const w = canvas.width, h = canvas.height, vs = Math.min(1, (px > 1.4 ? 0.62 : 1) * quality);
    hdr = target(w, h); vol = target(Math.round(w * vs), Math.round(h * vs));
    const m = Math.max(W, H) < 1000 ? 1024 : quality < 0.8 ? 1152 : 1536; map = target(m, m, { mips: true });
    bloom = []; for (let i = 1; i <= 7; i++) bloom.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
  }
  addEventListener('resize', resize);

  // --- frame ---------------------------------------------------------------------
  const band = [1, 0, 0, 0]; let bandAt = 0, veil = 1;
  const cellXYZ = (o, now, ph) => { const rc = RAD[o.k], r = rc + o.x, age = Math.max(0, now - o.at), a = TAU * (o.a + ph[o.k]) + o.y / rc + (om(r) - om(rc)) * age; return [(Math.cos(a) * r) / ROUT, (Math.sin(a) * r) / ROUT, o.z ?? 0]; };
  // kind: 0 glow, 1 flash, 2 shell, 3 cloud. size > 0 in disc radii, < 0 in pixels.
  function sprite(p, size, col, kind, h = [0, 0]) { if (spriteN < 600) { spriteBuf.set([p[0], p[1], p[2], size, col[0], col[1], col[2], kind, h[0], h[1], 0, 0], spriteN * 12); spriteN++; } }

  function frame(h, { dt, alpha }) {
    const sim = h.sim, s = sim.s;
    follow(sim); place(dt); frameNo++;
    const now = s.t - 1 + alpha, back = 1 - alpha, ph = s.phase.map((p, k) => p - (om(RAD[k]) / TAU) * back);
    for (let k = 0; k < NR; k++) ringBuf.set([ph[k] - Math.floor(ph[k]), NCELL[k], s.old[k], s.Z[k]], k * 4);
    gl.bindTexture(gl.TEXTURE_2D, ringTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NR, 1, gl.RGBA, gl.FLOAT, ringBuf);
    for (let i = 0; i < 4; i++) band[i] += ((i === bandAt ? 1 : 0) - band[i]) * (1 - Math.exp(-dt * 3.5));
    quasar += ((s.core.lit ? 0.35 + s.core.power * 0.35 : 0) - quasar) * (1 - Math.exp(-dt * 0.9));
    reach = s.core.lit ? Math.min(0.95, reach + dt * 0.03 * Math.max(1, h.speed)) : reach * Math.exp(-dt * 0.02);
    veil += ((h.catchup ? 0.55 : 0) - veil) * (1 - Math.exp(-dt * 1.6));

    Object.assign(shared, {
      uNoise: noise, uRing: ringTex, uPolar: polar, uMap: map, uNow: ((now % WRAP) + WRAP) % WRAP, uWin: win, uBand: band, uTexel: (win[2] - win[0]) / map.w, uMapPx: map.w / (win[2] - win[0]),
      uEye: eye, uRight: right, uUp: up, uFwd: fwd, uTan: tan, uView: [canvas.width, canvas.height], uPx: px, uFrame: frameNo % 1024, uDust: 1.0, uThin: lerp(1, 0.16, clamp((Math.abs(fwd[2]) - 0.1) / 0.45, 0, 1)),
      uGain: 1.9 * cam.zoom ** 0.45 * clamp(Math.min(W / 0.8, H) / 900, 0.3, 1.15) ** 1.2 * (0.72 + 0.28 * clamp(Math.abs(Math.cos(cam.tilt)) / 0.4, 0, 1)), uSteps: 26 * Math.sqrt(quality), uBar: [s.bar.a, TAU * (s.bar.ph - 0.0075 * back), 0, 0], uCore: [quasar, Math.max(0.15, reach), now % 5000, 0],
      uHalo: [0.25 + 0.42 * (s.halo.T - 1), 0.34, 1.15 - 0.12 * s.halo.T].map((v) => (v * s.halo.m) / 3000),
    });

    over();
    into(polar); use('unwrap', { uA: cellsA, uB: cellsB, uMix: alpha }); quad(); mips(polar);
    into(map); use('map'); quad();
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    use('hii'); gl.bindVertexArray(hii.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NHII);
    mips(map);

    into(hdr); over(); use('sky'); quad();
    over(gl.ONE, gl.ONE); use('far'); gl.bindVertexArray(far.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, far.count);
    over(); into(vol); use('volume'); quad();
    into(hdr); over(gl.ONE, gl.SRC_ALPHA); use('copy', { uTex: vol }); quad();

    over(gl.ONE, gl.ONE);
    use('field'); gl.bindVertexArray(field.vao); gl.drawArrays(gl.POINTS, 0, field.count);
    use('cluster'); gl.bindVertexArray(stars.vao); gl.drawArrays(gl.POINTS, 0, NSTAR);
    visitors(sim, now, dt);
    things(sim, now, ph, back);
    if (spriteN) {
      gl.bindBuffer(gl.ARRAY_BUFFER, sprites.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spriteBuf, 0, spriteN * 12);
      use('sprite'); gl.bindVertexArray(sprites.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spriteN); spriteN = 0;
    }
    use('near'); gl.bindVertexArray(near.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, near.count);

    over();
    let src = hdr;
    bloom.forEach((b, i) => { into(b); use('down', { uTex: src, uPix: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); quad(); src = b; });
    over(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) { into(bloom[i - 1]); use('up', { uTex: bloom[i], uPix: [1 / bloom[i].w, 1 / bloom[i].h], uGain: 0.85 }); quad(); }
    over(); into(null);
    use('develop', { uTex: hdr, uBloom: bloom[0], uFrame: Math.floor(performance.now() / 70) % 997, uExp: exposure, uVeil: clamp(veil, 0, 1) }); quad();
    adapt(h);
  }

  function visitors(sim, now, dt) {
    const s = sim.s, live = new Set(), draw = (id, pos, size, gain, spread) => {
      live.add(id);
      let t = trails.get(id); if (!t) trails.set(id, t = { pts: Array.from({ length: HIST }, () => pos.slice()), at: now });
      if (now - t.at > spread) { t.pts.pop(); t.pts.splice(1, 0, pos.slice()); t.at = now; }
      t.pts[0] = pos;
      const buf = new Float32Array(HIST * 4); t.pts.forEach((p, i) => buf.set([...p, HIST - 1], i * 4));
      use('dwarf', { uTrail: buf, uSize: size, uSpin: now * 0.05, uGain: shared.uGain * gain });
      gl.bindVertexArray(dwarfStars.vao); gl.drawArrays(gl.POINTS, 0, NDWARF);
    };
    const back = s.t - now;
    for (const d of s.dwarfs) {
      const p = [d.x - d.vx * back, d.y - d.vy * back, d.z - d.vz * back].map((v) => v / ROUT), big = Math.sqrt(d.m);
      draw(d.id, p, 0.062 * big, 0.95, 1.6);
      const lit = d.kin ? 1 : 0.55;
      sprite(p, 0.17 * big, [0.15 * lit, 0.13 * lit, 0.11 * lit], 0); sprite(p, 0.03 * big, [0.9 * lit, 0.72 * lit, 0.5 * lit], 0);
      if (d.gas > 30) sprite(p, 0.10 * big, [0.10, 0.22, 0.34], 3, [d.id * 0.37 % 1, 0.3]);
    }
    for (const b of s.globs) {
      const q = sim.globAt({ ...b, ph: b.ph - b.om * back, node: b.node - b.prec * back }), p = [q.x / ROUT, q.y / ROUT, q.z / ROUT];
      draw(b.id, p, 0.009 * Math.sqrt(b.m), 0.9, 1e9); trails.get(b.id).pts.forEach((v, i, a) => { a[i] = p; });
      sprite(p, 0.022, [0.55, 0.42, 0.26].map((v) => v * b.m), 0);
    }
    for (const id of trails.keys()) if (!live.has(id)) trails.delete(id);
  }

  function things(sim, now, ph) {
    lastPh = ph; lastNow = now;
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
    for (const c of s.clouds) {
      const u = clamp(1 - (c.at - now) / 24, 0, 1); let f = falls.get(c.id); if (!f) falls.set(c.id, f = { side: rnd() < 0.5 ? 1 : -1, h: [rnd(), rnd()] });
      const a = TAU * c.a - (1 - u) * 0.35, r = (c.r / ROUT) * (1 + 0.12 * (1 - u)), q = Math.sin(Math.PI * Math.min(1, u * 1.02)) * (0.05 + c.m * 0.0006) * (band[0] + band[1] + 6 * band[2]);
      if (q > 0.001) sprite([Math.cos(a) * r, Math.sin(a) * r, f.side * 0.42 * (1 - u) ** 2], 0.05 + 0.006 * Math.sqrt(c.m), [0.35 * q, 0.75 * q, 1.0 * q], 3, f.h);
    }
    if (falls.size > 60) for (const id of falls.keys()) if (!s.clouds.some((c) => c.id === id)) falls.delete(id);
    for (const p of pours) { p.u += p.dt; const q = Math.sin(Math.PI * clamp(p.u, 0, 1)) * 0.5; sprite([p.x, p.y, 0.26 * (1 - Math.min(1, p.u)) ** 2], 0.10, [0.7 * q, 1.9 * q, 2.6 * q], 3, p.h); }
    pours = pours.filter((p) => p.u < 1);
    if (quasar > 0.01) { const f = quasar * (0.92 + 0.08 * Math.sin(now * 9)); sprite([0, 0, 0], -290 * px, [15 * f, 18 * f, 23 * f], 1); sprite([0, 0, 0], 0.04, [1.2 * f, 1.5 * f, 2.2 * f], 0); }
  }
  let pours = [], lastPh = null, lastNow = 0;

  // Drop resolution if the machine cannot keep up.
  function adapt(h) {
    if (h.catchup || document.hidden || frameNo < 240) return;
    slow = h.stats.fps < 45 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 240 && quality > 0.55) { quality *= 0.8; slow = 0; build(); }
  }

  resize();
  const touch = () => { idle = 0; };
  const api = {
    frame, event, cam: goal,
    orbit(dx, dy) { touch(); goal.az -= dx * 0.006; goal.tilt = clamp(goal.tilt - dy * 0.006, 0, Math.PI); },
    spin(a) { touch(); goal.roll += a; },
    zoom(f, sx = W / 2, sy = H / 2) {
      touch();
      const z = clamp(goal.zoom * f, 0.45, 60), p = hit(sx, sy), k = 1 - goal.zoom / z;
      if (p && Math.hypot(...p) < 1.6 && k > 0) { goal.x += (p[0] - goal.x) * k; goal.y += (p[1] - goal.y) * k; }
      if (k < 0) { const q = z <= 1 ? 1 : 1 - (z - 1) / (goal.zoom - 1 || 1); goal.x *= 1 - q; goal.y *= 1 - q; }
      goal.zoom = z;
    },
    look(x, y, zoom) { touch(); goal.x = x; goal.y = y; goal.zoom = zoom; },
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
    pour(x, y) { pours.push({ x: (x - 0.5) / DISC, y: (y - 0.5) / DISC, u: 0, dt: 1 / 80, h: [rnd(), rnd()] }); },
    band(i) { bandAt = i; }, get bandAt() { return bandAt; },
    stats: () => ({ quality, zoom: cam.zoom }),
  };
  return api;
}
