// Draws the hive: comb, bees, meadow slit, wooden frame. Reads the sim, keeps only decorative state of its own.
import { makeGL } from './gl.js';
import { COMB_FS, FAR_FS, LAY_FS, NOISE_FS } from './comb.glsl.js';
import { HOLLOW_FS } from './hollow.glsl.js';
import { buildBee, wingTexture, BODY_VS, BODY_FS, HAIR_VS, HAIR_FS, WING_VS, WING_FS } from './bee.js';
import { POST } from './post.glsl.js';
import { makeMeadow, skyOf } from './meadow.js';
import { FLORA } from './flora.js';
import { HUB, LIFE } from './hollow.js';
import * as S from './sim.js';

const { W, R, N, MAXB, PX, PY, SPAN_X, SPAN_Y, STAGE } = S;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix3 = (a, b, t) => [0, 1, 2].map((k) => lerp(a[k], b[k], t));
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

// light and garden through the year: [season, back light, window light, garden top, garden bottom, garden spots]
const YEARLIGHT = [
  [0.00, [0.86, 0.90, 0.98], [0.78, 0.84, 0.92], [0.80, 0.84, 0.88], [0.52, 0.58, 0.58], [0.72, 0.74, 0.64]],
  [0.12, [1.00, 0.96, 0.84], [0.84, 0.88, 0.90], [0.92, 0.92, 0.78], [0.55, 0.64, 0.36], [0.96, 0.80, 0.82]],
  [0.30, [1.08, 1.00, 0.82], [0.90, 0.92, 0.90], [0.98, 0.95, 0.76], [0.50, 0.62, 0.28], [0.98, 0.90, 0.55]],
  [0.45, [1.12, 1.00, 0.76], [0.94, 0.92, 0.84], [1.00, 0.92, 0.66], [0.62, 0.62, 0.28], [1.00, 0.84, 0.44]],
  [0.58, [1.08, 0.92, 0.66], [0.92, 0.86, 0.76], [0.98, 0.82, 0.54], [0.58, 0.44, 0.22], [0.96, 0.60, 0.24]],
  [0.70, [0.92, 0.86, 0.80], [0.80, 0.82, 0.86], [0.82, 0.80, 0.78], [0.46, 0.42, 0.38], [0.66, 0.56, 0.46]],
  [0.82, [0.78, 0.86, 1.00], [0.74, 0.82, 0.94], [0.84, 0.90, 0.98], [0.60, 0.68, 0.78], [0.90, 0.94, 1.00]],
  [1.00, [0.86, 0.90, 0.98], [0.78, 0.84, 0.92], [0.80, 0.84, 0.88], [0.52, 0.58, 0.58], [0.72, 0.74, 0.64]],
];
// the same for the two far grounds, where the year has a wet and a dry half: [dry, wet]
const FAR = {
  cliff: [[[1.10, 1.02, 0.84], [0.92, 0.90, 0.84], [0.72, 0.80, 0.88], [0.44, 0.56, 0.40], [0.98, 0.96, 0.92]], [[0.80, 0.90, 0.94], [0.72, 0.80, 0.84], [0.74, 0.82, 0.84], [0.24, 0.40, 0.34], [0.80, 0.88, 0.88]]],
  hollow: [[[1.06, 0.98, 0.82], [1.06, 1.00, 0.88], [0.94, 0.88, 0.70], [0.62, 0.56, 0.34], [0.98, 0.80, 0.50]], [[0.98, 0.98, 0.86], [1.00, 1.00, 0.90], [0.86, 0.90, 0.80], [0.44, 0.54, 0.34], [0.98, 0.84, 0.60]]],
};
export function yearLight(p, land = 'home') {
  if (FAR[land]) { const w = land === 'cliff' ? clamp(1.5 * (1 - Math.abs(p - 0.42) / 0.16), 0, 1) : 0.5 + 0.5 * Math.sin(2 * Math.PI * (p - 0.62)); return FAR[land][0].map((a, j) => mix3(a, FAR[land][1][j], w)); }
  let k = 1; while (YEARLIGHT[k][0] < p) k++;
  const a = YEARLIGHT[k - 1], b = YEARLIGHT[k], t = (p - a[0]) / (b[0] - a[0]);
  return [1, 2, 3, 4, 5].map((j) => mix3(a[j], b[j], t));
}

export function createView(canvas) {
  const G = makeGL(canvas);
  if (!G) return null;
  const { gl } = G;
  const prog = {
    noise: G.program(G.FULL_VS, NOISE_FS), far: G.program(G.FULL_VS, FAR_FS), comb: G.program(G.FULL_VS, COMB_FS), lay: G.program(G.FULL_VS, LAY_FS), hollow: G.program(G.FULL_VS, HOLLOW_FS), body: G.program(BODY_VS, BODY_FS), hair: G.program(HAIR_VS, HAIR_FS), wing: G.program(WING_VS, WING_FS),
    down: G.program(G.FULL_VS, POST.down), dof: G.program(G.FULL_VS, POST.dof), final: G.program(G.FULL_VS, POST.final), blur: G.program(G.FULL_VS, POST.blur),
  };
  const noiseT = (() => {
    const t = G.target(512, 512, { min: gl.LINEAR, wrap: gl.REPEAT });
    G.full(prog.noise, {}, t);
    gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  })();
  const wingT = (() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, wingTexture()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t; })();
  const cellTex = [0, 1, 2].map(() => G.texture(W, R, { min: gl.NEAREST, mag: gl.NEAREST }));
  const D0 = new Uint8Array(N * 4), D1 = new Uint8Array(N * 4), D2 = new Uint8Array(N * 4);
  const shown = { wax: new Float32Array(N), amt: new Float32Array(N), cap: new Float32Array(N), old: new Float32Array(N), prog: new Float32Array(N), kind: new Uint8Array(N), rgb: new Float32Array(N * 3), lens: new Float32Array(N) };

  // bee geometry
  const bee = buildBee(), small = buildBee(2), blot = buildBee(3);
  const inst = new Float32Array((MAXB + 80) * 16);
  const instB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instB); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  const vao = (verts, index) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    G.buffer(verts);
    for (const [i, n, o] of [[0, 3, 0], [1, 3, 3], [2, 4, 6]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o * 4); }
    gl.bindBuffer(gl.ARRAY_BUFFER, instB);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    if (index) G.buffer(index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return v;
  };
  const bodies = [bee, small, blot].map(({ body: [v, i] }) => ({ vao: vao(v, i), n: i.length }));
  const hairV = vao(bee.hair), wingV = vao(bee.wing[0], bee.wing[1]);
  const nHair = bee.hair.length / 10, nWing = bee.wing[1].length;

  // per-bee presentation state
  const B = { x: new Float32Array(MAXB), y: new Float32Array(MAXB), a: new Float32Array(MAXB), gait: new Float32Array(MAXB), stride: new Float32Array(MAXB), fan: new Float32Array(MAXB), pitch: new Float32Array(MAXB), serial: new Int32Array(MAXB).fill(-1), seen: new Uint8Array(MAXB), out: new Float32Array(MAXB), vis: new Float32Array(MAXB), kind: new Uint8Array(MAXB), hue: new Uint8Array(MAXB) };
  const ghosts = [];

  const cam = { x: SPAN_X / 2, y: SPAN_Y / 2, z: 1, tx: SPAN_X / 2, ty: SPAN_Y / 2, tz: 1 };
  let T = null, dpr = 1, cssW = 0, cssH = 0, first = true;
  const frame = { l: 0, t: 0, r: 0, b: 0, slit: [0, 0, 0, 0] };
  const meadow = makeMeadow(G);
  // the comb changes slowly: it is drawn in bands, one a frame
  const BANDS = 8, at = { x: 0, y: 0, z: 0 }; let turn = -1, age = 0, ground_ = null;
  let light = { back: [1, 1, 1], front: [1, 1, 1] };

  function layout() {
    cssW = innerWidth; cssH = innerHeight;
    const phone = cssW < 700;
    frame.l = frame.r = phone ? 7 : 16; frame.t = phone ? 74 : 58; frame.b = phone ? 196 : 122;
    // css px, y from the top: where the meadow shows
    frame.slit = phone ? [14, cssH - 184, cssW - 14, cssH - 104] : [Math.max(372, cssW * 0.262), cssH - 104, cssW - Math.max(372, cssW * 0.262), cssH - 18];
  }
  function resize(quality) {
    layout();
    const want = Math.min(devicePixelRatio || 1, 2) * quality;
    const w = Math.max(2, Math.round(cssW * want)), h = Math.max(2, Math.round(cssH * want));
    if (T && canvas.width === w && canvas.height === h) return;
    canvas.width = w; canvas.height = h; dpr = w / cssW;
    if (T) for (const t of Object.values(T)) t.free();
    at.z = 0;
    const half = (k) => [Math.max(1, w >> k), Math.max(1, h >> k)];
    const R8 = { ifmt: gl.R8, fmt: gl.RED }, samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    T = {
      comb: G.twin(w, h), far: G.target(...half(2)), scene: G.target(w, h), ms: G.msaa(w, h, samples), s1: G.target(...half(1), R8), s1b: G.target(...half(1), R8), s2: G.target(...half(2), R8), s2b: G.target(...half(2), R8),
      g2: G.target(...half(2)), g3: G.target(...half(3)), g4: G.target(...half(4)), g5: G.target(...half(5)),
      b2: G.target(...half(2)), b3: G.target(...half(3)), b4: G.target(...half(4)), b5: G.target(...half(5)), dof: G.target(...half(1)),
    };
  }

  const fitScale = () => Math.min((cssW - frame.l - frame.r) / (SPAN_X + 0.6), (cssH - frame.t - frame.b) / (SPAN_Y + 0.6));
  const baseScale = () => (cssW < 700 ? Math.max(fitScale(), (cssH - frame.t - frame.b) / (SPAN_Y + 0.4)) : fitScale());
  const scale = () => baseScale() * cam.z;
  const mid = () => [(frame.l + cssW - frame.r) / 2, (frame.t + cssH - frame.b) / 2];
  function clampCam() {
    cam.tz = clamp(cam.tz, Math.min(1, fitScale() / baseScale()), 7);
    const s = baseScale() * cam.tz, hw = (cssW - frame.l - frame.r) / 2 / s, hh = (cssH - frame.t - frame.b) / 2 / s;
    cam.tx = hw * 2 >= SPAN_X ? SPAN_X / 2 : clamp(cam.tx, hw - 0.3, SPAN_X - hw + 0.3);
    cam.ty = hh * 2 >= SPAN_Y ? SPAN_Y / 2 : clamp(cam.ty, hh - 0.3, SPAN_Y - hh + 0.3);
  }
  const toWorld = (sx, sy) => { const [mx, my] = mid(), s = scale(); return [cam.x + (sx - mx) / s, cam.y + (sy - my) / s]; };
  const toScreen = (x, y) => { const [mx, my] = mid(), s = scale(); return [mx + (x - cam.x) * s, my + (y - cam.y) * s]; };

  // ───────── comb cells
  const upload = () => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); [D0, D1, D2].forEach((d, i) => { gl.bindTexture(gl.TEXTURE_2D, cellTex[i].tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, R, gl.RGBA, gl.UNSIGNED_BYTE, d); }); };
  // the log: brood cells by age, pots drawn whole from any cell they cover
  const RESINCOL = [0.62, 0.16, 0.05];
  function logToTexture(sim, dt, lens) {
    const { wax, amt, age, kind, flora, cap, food, cmite, dirty, T: temp, sc } = sim.cells, { OPEN } = sim.geo, k = first ? 1 : 1 - Math.exp(-dt * 2.6);
    for (let c = 0, o = 0; c < N; c++, o += 4) {
      const kd = kind[c], h = HUB[c], pot = h >= 0;
      let code = 0, a = 0, col = null;
      if (OPEN[c]) {
        if (kd === S.BROOD) { code = cap[c] ? 2 : 1; a = cap[c] ? age[c] / LIFE : 0.25 + 0.75 * Math.min(1, food[c]); } else if (pot && kd >= S.HONEY && kd <= S.RESIN) { code = kd === S.HONEY ? 3 : kd === S.POLLEN ? 4 : 5; a = amt[c]; const f = FLORA[flora[c]]; col = kd === S.HONEY ? f.col : kd === S.POLLEN ? f.pol : RESINCOL; } else if (pot && wax[c] >= 1) code = 6; else if (dirty[c]) code = 8;
      }
      const isNew = shown.kind[c] !== code; if (isNew) { if (code !== 2 || shown.kind[c] !== 1) shown.amt[c] = code === 1 || code > 2 ? 0 : a; if (code === 2) shown.amt[c] = a; shown.kind[c] = code; }
      shown.amt[c] += (a - shown.amt[c]) * k; shown.cap[c] += ((cap[c] ? 1 : 0) - shown.cap[c]) * k * 0.5; shown.old[c] += ((cmite[c] ? 1 : 0) - shown.old[c]) * k * 0.4;
      if (col) for (let j = 0; j < 3; j++) shown.rgb[c * 3 + j] += (col[j] - shown.rgb[c * 3 + j]) * (first || isNew ? 1 : k);
      if (lens) { const l = lens === 'heat' ? (temp[c] - 12) / 26 : lens === 'scent' ? Math.log(1 + sc[c] * 60) / 5 : lens === 'mites' ? (cmite[c] ? 0.95 : kd === S.POLLEN ? 0.34 : 0.05) : lens === 'stores' ? (kd === S.HONEY ? 0.4 + 0.5 * amt[c] : kd === S.POLLEN ? 0.3 : 0.05) : lens === 'resin' ? (kd === S.RESIN ? 0.4 + 0.5 * amt[c] : 0.05) : 0; shown.lens[c] += (l - shown.lens[c]) * k; }
      D0[o] = code; D0[o + 1] = clamp(shown.amt[c], 0, 1) * 255; D0[o + 2] = (code === 1 ? clamp(shown.amt[c], 0, 1) : shown.cap[c]) * 255; D0[o + 3] = shown.old[c] * 255;
      for (let j = 0; j < 3; j++) D1[o + j] = shown.rgb[c * 3 + j] * 255; D1[o + 3] = code === 1 ? clamp(food[c], 0, 1) * 255 : 0;
      D2[o] = clamp(shown.lens[c], 0, 1) * 255; D2[o + 1] = pot ? 128 + (PX[h] - PX[c]) * 80 : 128; D2[o + 2] = pot ? 128 + (PY[h] - PY[c]) * 80 : 128;
    }
    upload();
  }
  function cellsToTexture(sim, dt, lens) {
    if (sim.land === 'hollow') return logToTexture(sim, dt, lens);
    const { OPEN } = sim.geo, wt = sim.cells.wt, now = sim.s.t;
    const { wax, amt, age, kind, flora, cap, caste, old, dirty, big, T: temp, cmite, sc } = sim.cells;
    const k = first ? 1 : 1 - Math.exp(-dt * 3.2), kc = first ? 1 : 1 - Math.exp(-dt * 2);
    for (let c = 0, o = 0; c < N; c++, o += 4) {
      const kd = kind[c];
      let code = 0, a = 0, pr = 0, col = null;
      if (OPEN[c]) {
        if (kd === S.BROOD) {
          const st = STAGE[caste[c]], g = age[c];
          if (g < st[0]) code = 1; else if (g < st[1]) { code = 2; pr = (g - st[0]) / (st[1] - st[0]); } else code = 3;
          a = 1;
        } else if (kd === S.HONEY) { code = cap[c] ? 5 : 4; a = amt[c]; col = FLORA[flora[c]].col; }
        else if (kd === S.POLLEN) { code = 6; a = amt[c]; col = FLORA[flora[c]].pol; }
      }
      // contents drain before they vanish
      const was = shown.kind[c];
      if (code !== was) {
        if (code === 0 && (was === 4 || was === 6) && shown.amt[c] > 0.03) { a = 0; code = was; }
        else {
          if (code >= 4 && was < 4) shown.amt[c] = 0;
          if ((code === 3 && was !== 3) || (code === 5 && was !== 5)) shown.cap[c] = first ? 1 : 0;
          shown.kind[c] = code;
        }
      }
      if (col) for (let j = 0; j < 3; j++) shown.rgb[c * 3 + j] += (col[j] - shown.rgb[c * 3 + j]) * (first || was < 4 ? 1 : kc);
      shown.amt[c] += (a - shown.amt[c]) * k; shown.wax[c] += (wax[c] - shown.wax[c]) * k; shown.old[c] += (Math.min(1, old[c] / 14) - shown.old[c]) * kc;
      shown.cap[c] = code === 3 || code === 5 ? Math.min(1, shown.cap[c] + (first ? 1 : dt * 0.35)) : 0;
      shown.prog[c] = pr;
      if (lens) {
        const l = lens === 'heat' ? (temp[c] - 2) / 36 : lens === 'scent' ? Math.log(1 + sc[c] * 60) / 5 : lens === 'mites' ? (kd === S.BROOD ? 0.18 + cmite[c] * 0.4 : 0.05) : lens === 'stores' ? (kd === S.HONEY ? 0.5 + amt[c] * 0.4 : kd === S.BROOD ? 0.28 : 0.05) : lens === 'crowd' ? (OPEN[c] ? 0.12 + 0.86 * Math.exp(-Math.max(0, now - wt[c]) / 4) : 0) : 0;
        shown.lens[c] += (l - shown.lens[c]) * (lens === 'crowd' ? Math.min(1, dt * 12) : kc);
      }
      D0[o] = code; D0[o + 1] = clamp(shown.wax[c], 0, 1) * 255; D0[o + 2] = clamp(shown.amt[c], 0, 1) * 255; D0[o + 3] = pr * 255;
      D1[o] = shown.rgb[c * 3] * 255; D1[o + 1] = shown.rgb[c * 3 + 1] * 255; D1[o + 2] = shown.rgb[c * 3 + 2] * 255; D1[o + 3] = shown.old[c] * 255;
      D2[o] = clamp(shown.lens[c], 0, 1) * 255; D2[o + 1] = dirty[c] ? 255 : 0; D2[o + 2] = caste[c] === 1 || big[c] ? 255 : 0; D2[o + 3] = shown.cap[c] * 255;
    }
    upload();
  }

  // ───────── bees
  const SIZES = { home: [2.12, 2.6, 3.0, 2.1], cliff: [2.42, 2.6, 3.0, 2.1], hollow: [1.62, 1.8, 2.5, 1.6] };
  let SIZE = SIZES.home;
  const turnTo = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  function dancePose(sim, i, now) {
    const p = sim.s.patches[sim.bees.patch[i]]; if (!p) return null;
    const ang = -Math.PI / 2 + (p.x - sim.s.sun) * Math.PI; // straight up means toward the sun
    const run = 0.9 + 2.2 * p.d, ret = 1.5, u0 = now / (run + ret) + hash(sim.bees.serial[i]), n = Math.floor(u0), u = (u0 - n) * (run + ret), side = n & 1 ? 1 : -1, L = 1.25;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    if (u < run) { const f = u / run - 0.5, w = Math.sin(u * 2 * Math.PI * 7) * 0.16; return [ca * L * f - sa * w, sa * L * f + ca * w, ang + Math.cos(u * 2 * Math.PI * 7) * 0.2, 1]; }
    const f = (u - run) / ret, th = f * Math.PI, rx = Math.cos(th) * L * 0.5, ry = Math.sin(th) * L * 0.55 * side;
    return [ca * rx - sa * ry, sa * rx + ca * ry, ang + side * (Math.PI / 2 + th - Math.PI / 2 + (f < 0.12 ? (f / 0.12 - 1) * 1.2 : 0)), 0];
  }
  // up in a tenth of a second, down in half: how far she stands on her head, in 63rds
  const flipped = (t) => (t < 0 || t > 0.8 ? 0 : Math.round(63 * Math.min(1, t / 0.12) * (1 - Math.max(0, t - 0.22) / 0.58)));
  const fliers = new Map();
  let count = 0;
  function bees(sim, dt, alpha, now) {
    const b = sim.bees, s = sim.s, { DOORC } = sim.geo, wt = sim.land === 'cliff' ? sim.cells.wt : null, log = sim.land === 'hollow', clock = s.t + (alpha - 1) * S.DT, sp = 1 - Math.exp(-dt * 11), sa = 1 - Math.exp(-dt * 9);
    count = 0; SIZE = SIZES[sim.land];
    const pad = 2, [vx0, vy0] = toWorld(0, 0).map((v) => v - pad), [vx1, vy1] = toWorld(cssW, cssH).map((v) => v + pad);
    const put = (x, y, a, size, gait, stride, type, fan, load, amount, hue, layer, paint, m) => {
      const o = count * 16; if (count >= MAXB + 70 || x < vx0 || x > vx1 || y < vy0 || y > vy1) return;
      inst[o] = x; inst[o + 1] = y; inst[o + 2] = a; inst[o + 3] = size; inst[o + 4] = gait; inst[o + 5] = stride; inst[o + 6] = type; inst[o + 7] = fan;
      inst[o + 8] = load[0]; inst[o + 9] = load[1]; inst[o + 10] = load[2]; inst[o + 11] = amount; inst[o + 12] = hue; inst[o + 13] = layer; inst[o + 14] = paint; inst[o + 15] = m;
      count++;
    };

    const none = [0, 0, 0];
    for (let i = 0; i < MAXB; i++) {
      const alive = i < s.hi && b.kind[i] !== S.NOBEE;
      if (B.serial[i] !== -1 && (!alive || b.serial[i] !== B.serial[i])) {
        if (!log && B.vis[i] > 0.5 && !first && ghosts.length < 60 && B.out[i] <= 0) ghosts.push({ x: B.x[i], y: B.y[i], a: B.a[i], v: 0, w: hash(i + now) - 0.5, t: 0, k: B.kind[i], h: B.hue[i] });
        B.serial[i] = -1;
      }
      if (!alive) continue;
      const st = b.st[i], k = b.kind[i], c = b.c[i], p = b.pc[i], sr = b.serial[i];
      const isNew = B.serial[i] === -1;
      const h1 = hash(sr * 3 + c * 0.37), h2 = hash(sr * 7 + c * 0.71);
      let tx = lerp(PX[p], PX[c], alpha) + (h1 - 0.5) * 0.5, ty = lerp(PY[p], PY[c], alpha) + (h2 - 0.5) * 0.5, ta = null, fan = 0, pitch = 0, direct = false;
      if (st === S.OUT) {
        if (isNew) { B.serial[i] = sr; B.x[i] = PX[DOORC]; B.y[i] = SPAN_Y + 3; B.out[i] = 9; B.vis[i] = 0; continue; }
        B.out[i] += dt; tx = PX[DOORC] + (h1 - 0.5) * 2; ty = SPAN_Y + 3;
        if (B.y[i] > SPAN_Y + 1.6) { B.vis[i] = 0; B.y[i] = SPAN_Y + 3; B.x[i] = tx; continue; }
      } else B.out[i] = 0;
      if (isNew) { B.serial[i] = sr; B.x[i] = tx; B.y[i] = ty; B.a[i] = -b.dir[i] * Math.PI / 3 + (h1 - 0.5); B.gait[i] = h1; B.stride[i] = B.fan[i] = 0; }
      B.vis[i] = 1; B.kind[i] = k; B.hue[i] = b.hue[i];
      if (st === S.DANCE) { const d = dancePose(sim, i, now); if (d) { tx = PX[c] + d[0]; ty = PY[c] + d[1]; ta = d[2]; direct = true; } }
      else if (st === S.FOLLOW) { const j = b.q[i] | 0; if (B.serial[j] >= 0) ta = Math.atan2(PY[b.c[j]] - B.y[i], PX[b.c[j]] - B.x[i]); }
      else if (st === S.RETINUE && s.queen >= 0) ta = Math.atan2(B.y[s.queen] - B.y[i], B.x[s.queen] - B.x[i]);
      else if (st === S.FAN) fan = 1;
      else if (st === S.FEED || st === S.EAT || st === S.CLEAN || st === S.BUILD || st === S.CAP) { pitch = 0.75; const a0 = B.a[i]; tx = PX[c] - Math.cos(a0) * 0.62; ty = PY[c] - Math.sin(a0) * 0.62; }
      else if (st === S.IDLE || st === S.HEAT || st === S.GUARD) ta = -b.dir[i] * Math.PI / 3 + (hash(sr) - 0.5) * 1.6;
      else if (st === S.HANG) ta = -Math.PI / 2 + Math.sin(now * 0.7 + PX[c] * 0.5) * 0.14;
      else if (st === S.SHARE || st === S.FIGHT) ta = -b.dir[i] * Math.PI / 3;
      const far = Math.abs(tx - B.x[i]) + Math.abs(ty - B.y[i]) > 9 && st !== S.OUT;
      const ox = B.x[i], oy = B.y[i], q = far || first ? 1 : direct ? Math.min(1, sp * 2.2) : sp;
      B.x[i] += (tx - ox) * q; B.y[i] += (ty - oy) * q;
      const dx = B.x[i] - ox, dy = B.y[i] - oy, dist = Math.hypot(dx, dy), speed = dist / Math.max(dt, 1e-3);
      const size = SIZE[k];
      if (!far) B.gait[i] = (B.gait[i] + dist / (0.36 * size)) % 1;
      B.stride[i] += (Math.min(1, speed * 0.9) - B.stride[i]) * sa;
      if (ta === null && speed > 0.28 && !far) ta = Math.atan2(dy, dx);
      if (ta !== null) B.a[i] = first ? ta : turnTo(B.a[i], ta, direct ? 1 - Math.exp(-dt * 26) : sa * 0.75);
      B.fan[i] += (fan - B.fan[i]) * sa; B.pitch[i] += (pitch - B.pitch[i]) * sa;
      const carry = b.load[i] > 0.02 && b.lk[i] < FLORA.length && (st === S.POLLENIN) ? Math.min(1, b.load[i] / 0.3) : 0;
      const shiver = st === S.HEAT ? Math.sin(now * 60 + i) * 0.012 : 0;
      put(B.x[i] + shiver, B.y[i], B.a[i], size * (0.94 + 0.12 * hash(sr * 5)) * (s.t - b.born[i] < 20 && k < 2 ? 0.94 : 1), B.gait[i], B.stride[i], k, B.fan[i] > 0.02 ? B.fan[i] : -B.pitch[i], carry ? FLORA[b.lk[i]].pol : none, carry, b.hue[i] / 255, (hash(sr * 11) * 0.55 + (k === S.QUEEN ? 0.35 : 0)) * 0.9, b.paint[i], (wt ? flipped(clock - wt[c]) : 0) + (b.mite[i] && !log ? 0.5 : 0));
    }
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i]; g.t += dt; g.v += 26 * dt; g.y += g.v * dt; g.x += g.w * dt * 2; g.a += g.w * 6 * dt;
      if (g.y > SPAN_Y + 4) { ghosts.splice(i, 1); continue; }
      put(g.x, g.y, g.a, SIZE[g.k] ?? 2.3, 0.2, 0.15, g.k, 0, none, 0, g.h / 255, 1.2, 0, 0);
    }
    // hornets in front of the curtain, beetles on the floor of the log
    const guests = (s.world === 'cliff' ? s.hornets : log ? s.beetles : null) ?? [];
    for (const g of guests) {
      let f = fliers.get(g.id); if (!f) fliers.set(g.id, f = { x: g.x, y: g.y, a: g.a ?? 0, gait: 0 });
      const ox = f.x, oy = f.y, e = 1 - Math.exp(-dt * 5); f.x += (g.x - f.x) * e; f.y += (g.y - f.y) * e; f.seen = now;
      if (log) { const d = Math.hypot(f.x - ox, f.y - oy); f.a = g.stuck >= 1 ? f.a : turnTo(f.a, g.a, e); f.gait = (f.gait + d / 0.4) % 1; put(f.x, f.y, f.a, 1.25 + 0.35 * g.stuck, f.gait, g.stuck > 0.6 ? 0 : 0.6, 5, 0, none, g.stuck, 0.5, 0.12, 0, 0); } else { const tx = g.gone ? g.vx : (g.tx ?? g.x) - f.x, ty = g.gone ? g.vy : (g.ty ?? g.y) - f.y; if (Math.hypot(tx, ty) > 0.8) f.a = turnTo(f.a, Math.atan2(ty, tx), e * 0.6); put(f.x + 0.2 * Math.sin(now * 5 + g.id), f.y + 0.16 * Math.sin(now * 6.7 + g.id), f.a, 5.2, 0.3, 0.1, 4, 1, none, 0, 0.6, 3.2, 0, 0); }
    }
    for (const [id, f] of fliers) if (f.seen !== now) fliers.delete(id);
  }

  function drawBees(mesh, uniforms) {
    G.use(prog.body, uniforms); gl.bindVertexArray(mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0, count);
  }

  function render(h, { dt, alpha, now }, opts = {}) {
    resize(h.quality);
    const sim = h.sim, s = sim.s, p = sim.season();
    const ease = first ? 1 : 1 - Math.exp(-dt * 7); clampCam();
    const near = 0.01 / scale(); for (const [a, b] of [['x', 'tx'], ['y', 'ty'], ['z', 'tz']]) cam[a] = Math.abs(cam[b] - cam[a]) < near ? cam[b] : lerp(cam[a], cam[b], ease);
    if (first || cam.x !== at.x || cam.y !== at.y || cam.z !== at.z) { turn = -1; at.x = cam.x; at.y = cam.y; at.z = cam.z; }
    else turn = (turn + 1) % BANDS;
    age += dt; if (turn <= 0 || opts.lens) { cellsToTexture(sim, age, opts.lens); age = 0; }
    bees(sim, dt, alpha, now);

    const landNo = { home: 0, cliff: 1, hollow: 2 }[sim.land], Y = yearLight(p, sim.land), dull = 1 - 0.34 * s.cloud - 0.16 * Math.min(1, s.rain), low = Math.pow(Math.abs(s.sun * 2 - 1), 3);
    const warm = [1 + 0.10 * low, 1 - 0.05 * low, 1 - 0.24 * low];
    light.back = Y[0].map((v, k) => v * dull * warm[k] * 1.05); light.front = Y[1].map((v, k) => v * (0.62 + 0.38 * dull) * [0.74, 0.66, 0.54][k]);
    const sq = (c) => c.map((v) => v * v);
    const w = canvas.width, hh = canvas.height, ppc = scale() * dpr, [mx, my] = mid();
    // the camera looks straight down at the middle of the glass, not of the canvas
    const cx = cam.x + (cssW / 2 - mx) / scale(), cy = cam.y + (cssH / 2 - my) / scale();
    const sk = skyOf(s, p), snow = meadow.snow(), fl = [0, 0, 0]; let fw = 0;
    for (const o of s.patches) { const k = o.open * o.size; fw += k; for (let j = 0; j < 3; j++) fl[j] += k * FLORA[o.sp].petal[j]; }
    const bloom = fl.map((v) => (fw ? v / fw : 0.6)), ground = (c) => sq(mix3(c, [0.88, 0.92, 0.98], snow * 0.8));
    const eye = 1.55 * cssW / scale() * 0.62 + 10;
    const U = { uRes: [w, hh], uCam: [cx, cy, ppc, eye], uTime: now, uNoise: noiseT, uFront: light.front, uLight: light.back, uPx: 1 / ppc, uLand: landNo }, beePx = ppc * 2.3;

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    // shadow, softer the closer the camera is
    const close = ppc > 60, [shadow, spare] = close ? [T.s2, T.s2b] : [T.s1, T.s1b];
    gl.bindBuffer(gl.ARRAY_BUFFER, instB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.subarray(0, count * 16));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb); gl.viewport(0, 0, shadow.w, shadow.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    drawBees(bodies[2], { ...U, uFlat: 1, uGlow: noiseT });
    for (const q of close ? [0.028, 0.055, 0.10] : [0.10]) { G.full(prog.blur, { uT: shadow, uD: [ppc * q / w, 0] }, spare); G.full(prog.blur, { uT: spare, uD: [0, ppc * q / hh] }, shadow); }
    // comb: whole when the camera moves, else a band at a time, each round of them in the light of its first
    if (turn <= 0) {
      ground_ = { ...U, uD0: cellTex[0], uD1: cellTex[1], uD2: cellTex[2], uGrid: [W, R], uSpan: [SPAN_X, SPAN_Y], uSun: [0.1 + 0.8 * s.sun, 0.62 - 0.42 * Math.sin(Math.PI * s.sun)], uSeasonA: ground(Y[2]), uSeasonB: ground(Y[3]), uSeasonC: ground(Y[4]), uSkyT: sq(sk.top), uSkyH: sq(sk.hzc), uSunC: [1.5 * sk.vis, (1.25 - 0.5 * sk.low) * sk.vis, (0.85 - 0.6 * sk.low) * sk.vis], uBloom: sq(bloom), uBloomN: 0.75 * Math.min(1, fw / 3) * (1 - snow), uSnow: s.air < 1.5 ? Math.min(1, s.rain * 2) : 0, uFar: T.far };
      if (landNo < 2) G.full(prog.far, { ...ground_, uFar: noiseT }, T.far);
    }
    if (turn >= 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(hh * turn / BANDS), w, Math.ceil(hh / BANDS) + 1); }
    G.full(landNo === 2 ? prog.hollow : prog.comb, ground_, T.comb); gl.disable(gl.SCISSOR_TEST);
    const L = { ...U, uComb: T.comb, uRobs: T.comb.beside, uShadow: shadow, uD2: cellTex[2], uGrid: [W, R], uLens: opts.lensAmount ?? 0 };
    G.full(prog.lay, { ...L, uWide: [1 / w, 1 / hh] }, T.g2); chain(T.g2, ['g3', 'g4', 'g5']);
    // bees over it, multisampled
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms.fb); gl.viewport(0, 0, w, hh); gl.clear(gl.DEPTH_BUFFER_BIT);
    G.use(prog.lay, { ...L, uWide: [0, 0] }); gl.bindVertexArray(G.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const V = { ...U, uGlow: T.g4, uFlat: 0 };
    drawBees(bodies[beePx > 300 ? 0 : 1], V);
    const furry = clamp(beePx / 190, 0.3, 1), hairs = furry * clamp(beePx / 320, 0.5, 1); // small bees have fewer hairs, and thicker
    G.use(prog.hair, { ...V, uThick: Math.sqrt(furry / hairs) }); gl.bindVertexArray(hairV); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3 * Math.floor(nHair / 3 * hairs), count);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    G.use(prog.wing, { ...V, uWing: wingT, uPass: 0 }); gl.bindVertexArray(wingV); gl.drawElementsInstanced(gl.TRIANGLES, nWing, gl.UNSIGNED_SHORT, 0, count);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.fb); gl.blitFramebuffer(0, 0, w, hh, 0, 0, w, hh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    chain(T.scene, ['b2', 'b3', 'b4', 'b5']);
    const focus = [mx / cssW, 1 - my / cssH];
    G.full(prog.dof, { uT: T.scene, uRes: [w, hh], uFocus: focus, uDof: 0.8 + 0.5 * clamp(cam.z - 1, 0, 1.5), uDpr: dpr }, T.dof);
    const slit = meadow.render(sim, Math.max(8, Math.round((frame.slit[2] - frame.slit[0]) * dpr)), Math.max(8, Math.round((frame.slit[3] - frame.slit[1]) * dpr)), { now, dt, light: Y });
    const px = (r) => [r[0] * dpr, r[1] * dpr, r[2] * dpr, r[3] * dpr];
    G.full(prog.final, { uT: T.scene, uDofT: T.dof, uB2: T.b2, uB3: T.b3, uB4: T.b4, uB5: T.b5, uNoise: noiseT, uSlitT: slit, uRes: [w, hh], uFocus: focus, uDof: 0.8 + 0.5 * clamp(cam.z - 1, 0, 1.5), uDpr: dpr, uTime: now, uFrame: px([frame.l, frame.t, frame.r, frame.b]), uSlit: px(frame.slit), uFront: light.front, uLand: landNo, uChrome: opts.hidden ? 0 : 1 }, null);
    first = false;
  }
  function chain(src, names) { let s = src; for (const n of names) { G.full(prog.down, { uT: s, uPx: [1 / s.w, 1 / s.h] }, T[n]); s = T[n]; } }

  return {
    render, cam, frame, toWorld, toScreen, scale, clampCam, layout, meadow,
    /** nearest drawn bee to a point in cell units */
    beeAt(sim, x, y, r = 1.4) { let best = -1, bd = r * r; for (let i = 0; i < sim.s.hi; i++) if (B.serial[i] !== -1 && B.vis[i]) { const d = (B.x[i] - x) ** 2 + (B.y[i] - y) ** 2; if (d < bd) { bd = d; best = i; } } return best; },
    beePos: (i) => [B.x[i], B.y[i]], beeAngle: (i) => B.a[i],
    reset() { first = true; ghosts.length = 0; B.serial.fill(-1); },
    light: () => light,
  };
}
