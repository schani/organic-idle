// The world through the slit: weather, flower patches, foragers on their way. Painted in dabs on a 2D canvas.
import { FLORA, F } from './flora.js';
import * as S from './sim.js';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const css = (c, a = 1, k = 1) => `rgba(${c.map((v) => Math.round(clamp(v * k, 0, 1) * 255)).join(',')},${a})`;
const mix = (a, b, t) => [0, 1, 2].map((k) => lerp(a[k], b[k], t));
function dice(seed) { let x = (seed * 2654435761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
// [season, field near, field far, leaf]
const FIELD = [
  [0.00, [0.34, 0.36, 0.20], [0.46, 0.50, 0.44], [0.42, 0.34, 0.24]],
  [0.12, [0.28, 0.42, 0.14], [0.50, 0.60, 0.42], [0.52, 0.62, 0.22]],
  [0.30, [0.26, 0.42, 0.12], [0.48, 0.60, 0.38], [0.28, 0.44, 0.14]],
  [0.46, [0.46, 0.44, 0.16], [0.68, 0.64, 0.38], [0.26, 0.38, 0.13]],
  [0.58, [0.46, 0.36, 0.14], [0.66, 0.54, 0.32], [0.62, 0.34, 0.09]],
  [0.70, [0.34, 0.29, 0.17], [0.52, 0.48, 0.40], [0.40, 0.26, 0.14]],
  [0.85, [0.36, 0.35, 0.28], [0.56, 0.58, 0.58], [0.34, 0.27, 0.22]],
  [1.00, [0.34, 0.36, 0.20], [0.46, 0.50, 0.44], [0.42, 0.34, 0.24]],
];
const field = (p) => { let k = 1; while (FIELD[k][0] < p) k++; const a = FIELD[k - 1], b = FIELD[k], t = (p - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => mix(a[j], b[j], t)); };

export function makeMeadow(G) {
  const { gl } = G;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const land = document.createElement('canvas'), lg = land.getContext('2d');
  let tex = null, landAt = -9, snow = 0, spots = [], h0 = 0;

  // d 0 near … 1 at the horizon
  const HZ = 0.44, ground = (d, H) => H * (HZ + (0.95 - HZ) * (1 - d) ** 1.25);
  const near = (d) => 0.2 + 0.8 * (1 - d) ** 1.2;

  function paintLand(sim, W, H, Y) {
    const s = sim.s, p = sim.season(), [fn, ff, leaf] = field(p), hz = H * HZ, r = dice(77);
    const wet = 0.30 * s.cloud, grey = [0.62, 0.66, 0.70], sky0 = mix([0.36, 0.56, 0.80], grey, clamp(s.cloud * 1.1 - 0.1, 0, 1)), low = Math.abs(s.sun * 2 - 1) ** 4;
    const winter = clamp(1 - Math.abs(p - 0.84) / 0.2, 0, 1), base = mix(sky0, [0.80, 0.82, 0.84], winter * 0.45);
    const hzc = mix(mix([0.90, 0.92, 0.88], [0.98, 0.72, 0.42], low * (1 - s.cloud)), grey, s.cloud * 0.6);
    const sky = lg.createLinearGradient(0, 0, 0, hz * 1.1); sky.addColorStop(0, css(mix(base, [0.90, 0.62, 0.44], low * 0.35 * (1 - s.cloud)))); sky.addColorStop(1, css(hzc));
    lg.fillStyle = sky; lg.fillRect(0, 0, W, H);
    const sx = lerp(-0.04, 1.04, s.sun) * W, sy = hz * (0.98 - 0.86 * Math.sin(Math.PI * s.sun)), vis = clamp(1.15 - s.cloud * 1.2, 0, 1);
    const halo = lg.createRadialGradient(sx, sy, 0, sx, sy, H * 1.5); halo.addColorStop(0, `rgba(255,240,200,${0.85 * vis})`); halo.addColorStop(0.07, `rgba(255,232,180,${0.55 * vis})`); halo.addColorStop(1, 'rgba(255,220,170,0)');
    lg.fillStyle = halo; lg.fillRect(0, 0, W, H);
    // cloud: many soft dabs, lit above
    const drift = s.t * 0.0022;
    for (let k = 0; k < 26; k++) {
      const a = r(), b = r(), c = r(); if (c > 0.12 + s.cloud * 1.05) continue;
      const x = (((a + drift * (0.6 + b)) % 1.3) - 0.15) * W, y = hz * (0.05 + 0.7 * b), w = H * (0.5 + 1.1 * r()) * (0.6 + 0.6 * s.cloud);
      for (let j = 0; j < 9; j++) { const u = r() - 0.5, v = r() - 0.5; lg.fillStyle = css(mix(mix([1, 0.98, 0.94], [0.52, 0.55, 0.60], clamp(s.cloud * 0.8 + v * 0.8, 0, 1)), hzc, 0.25), 0.16); lg.beginPath(); lg.ellipse(x + u * w * 1.6, y + v * w * 0.16, w * (0.35 - 0.3 * Math.abs(u)), w * 0.075, 0, 0, TAU); lg.fill(); }
    }
    // hills and a far wood
    const sn = snow, white = [0.90, 0.93, 0.97];
    for (let k = 0; k < 3; k++) {
      lg.fillStyle = css(mix(mix(mix(ff, hzc, 0.72 - 0.2 * k), [0.42, 0.52, 0.60], 0.25), white, sn * 0.5)); lg.beginPath(); lg.moveTo(0, H);
      for (let x = 0; x <= W + 4; x += 4) { const u = x / W; lg.lineTo(x, hz * (0.86 + 0.07 * k) - H * (0.05 * Math.sin(u * (5 + 3 * k) + k * 2) + 0.022 * Math.sin(u * (17 + 6 * k) + k))); }
      lg.lineTo(W, H); lg.fill();
    }
    const gr = lg.createLinearGradient(0, hz * 0.96, 0, H), tone = (c, k, a = 1) => css(mix(c, white, sn * 0.86), a, k);
    gr.addColorStop(0, tone(mix(ff, hzc, 0.30), 1)); gr.addColorStop(0.3, tone(ff, 0.98)); gr.addColorStop(0.7, tone(mix(ff, fn, 0.7), 0.95)); gr.addColorStop(1, tone(fn, 0.72));
    lg.fillStyle = gr; lg.fillRect(0, hz * 0.97, W, H);
    // broad swathes, then hedges, then grass that shortens with distance
    for (let k = 0; k < 60; k++) { const d = r(), y = ground(d, H), z = near(d); lg.fillStyle = tone(mix(r() < 0.5 ? [0.72, 0.70, 0.34] : [0.16, 0.26, 0.10], ff, 0.4 + 0.4 * d), 1, 0.13); lg.beginPath(); lg.ellipse(r() * W, y, H * (0.8 + 2.4 * r()) * z, H * 0.05 * z, 0, 0, TAU); lg.fill(); }
    for (let row = 0; row < 3; row++) {
      const d = 0.985 - 0.09 * row, y = ground(d, H), a = row ? r() * 0.7 : -0.1, e = row ? a + 0.2 + 0.3 * r() : 1.1;
      for (let k = 0; k < (e - a) * 190; k++) { const x = (a + (e - a) * r()) * W, w = H * (0.022 + 0.035 * r()) * (1 + 0.25 * row), lit = r(); lg.fillStyle = css(mix(mix(mix(leaf, lit > 0.6 ? [0.80, 0.78, 0.42] : [0.10, 0.17, 0.10], 0.35), hzc, 0.42 - 0.14 * row), white, sn * 0.4), 0.85); lg.beginPath(); lg.ellipse(x, y - w * (0.4 + 0.9 * lit) * (0.6 + 0.8 * r()), w, w * 0.75, 0, 0, TAU); lg.fill(); }
    }
    const lean = 0.25 + 0.5 * Math.min(1, s.rain);
    for (let k = 0; k < 2600; k++) {
      const d = r() ** 1.2, y = ground(d, H) + H * 0.02, z = near(d), x = r() * W, u = r(), c = mix(mix(fn, ff, d * 0.8), u < 0.45 ? [0.10, 0.18, 0.06] : u < 0.8 ? [0.62, 0.68, 0.28] : [0.86, 0.80, 0.50], 0.45 * r());
      lg.strokeStyle = tone(c, 1, 0.55); lg.lineWidth = Math.max(0.6, H * 0.012 * z); lg.beginPath(); lg.moveTo(x, y); lg.quadraticCurveTo(x, y - H * 0.06 * z, x + (r() - 0.5 + lean) * H * 0.09 * z, y - H * (0.05 + 0.13 * r()) * z); lg.stroke();
    }
    lg.fillStyle = `rgba(50,55,65,${wet * 0.35})`; lg.fillRect(0, 0, W, H);
    // patches, far ones first
    spots = s.patches.map((o, i) => ({ o, i })).sort((a, b) => b.o.d - a.o.d);
    for (const { o } of spots) patch(o, W, H, leaf, ff, hzc, sn, p);
    // the landing board, and grass so close to the hive that it is only shade
    lg.fillStyle = css(mix([0.46, 0.31, 0.18], white, sn * 0.7)); lg.beginPath(); lg.moveTo(W * 0.5 - H * 1.05, H); lg.lineTo(W * 0.5 - H * 0.86, H * 0.925); lg.lineTo(W * 0.5 + H * 0.86, H * 0.925); lg.lineTo(W * 0.5 + H * 1.05, H); lg.fill();
    lg.fillStyle = 'rgba(255,220,160,.30)'; lg.fillRect(W * 0.5 - H * 0.86, H * 0.922, H * 1.72, H * 0.012);
    lg.lineCap = 'round';
    for (let k = 0; k < 90; k++) { const e = r() < 0.5 ? r() ** 1.8 * 0.36 : 1 - r() ** 1.8 * 0.36, x = e * W, h = H * (0.10 + 0.34 * r() * Math.abs(e * 2 - 1)); lg.strokeStyle = css(mix(mix(fn, [0.05, 0.09, 0.04], 0.72), white, sn * 0.25), 0.72); lg.lineWidth = H * (0.010 + 0.014 * r()); lg.beginPath(); lg.moveTo(x, H * 1.02); lg.quadraticCurveTo(x, H - h * 0.6, x + (r() - 0.35) * h * 0.8, H - h); lg.stroke(); }
  }

  function patch(o, W, H, leaf, ff, hzc, sn) {
    const f = FLORA[o.sp], r = dice(o.h + 11), y = ground(o.d, H), z = near(o.d), x = o.x * W, air = o.d * 0.42;
    const lush = o.open * (0.35 + 0.65 * clamp(o.s / (3 + o.s) * 1.5, 0, 1)); // drained blossom looks tired
    const petal = (k) => mix(mix(f.petal, [1, 1, 1], 0.25 * k), hzc, air * 0.6);
    if (f.tree) {
      const g0 = clamp(o.grown, 0.25, 1), top = H * (0.26 + 0.44 * z) * g0 * (0.75 + 0.25 * o.size), w = top * 0.52;
      lg.strokeStyle = css(mix([0.20, 0.14, 0.10], hzc, air)); lg.lineCap = 'round';
      const twig = (a, b, an, len, wd, n) => { const c = a + Math.cos(an) * len, e = b + Math.sin(an) * len; lg.lineWidth = Math.max(0.5, wd); lg.beginPath(); lg.moveTo(a, b); lg.lineTo(c, e); lg.stroke(); if (n) for (let k = 0; k < 3; k++) twig(c, e, an + (r() - 0.5) * 1.5, len * (0.62 + 0.2 * r()), wd * 0.6, n - 1); };
      const ever = o.sp === F.honeydew; twig(x, y, -Math.PI / 2 + (ever ? 0 : (r() - 0.5) * 0.15), top * 0.38, top * 0.06, ever ? 0 : 3);
      const bare = ever ? 0 : clamp(1 - Math.abs(leafSeason - 0.36) / 0.27, 0, 1);
      const n = Math.round((ever ? 1 : clamp(bare * 1.8, 0, 1)) * 110 * g0);
      const lc = mix(ever ? [0.12, 0.23, 0.17] : leaf, hzc, air);
      const spot = () => { const a = r() * TAU, q = Math.sqrt(r()); return ever ? [x + Math.cos(a) * q * w * 0.55 * (0.25 + 0.75 * r()), y - top * (0.15 + 0.9 * r())] : [x + Math.cos(a) * q * w, y - top * 0.66 + Math.sin(a) * q * top * 0.38]; };
      for (let k = 0; k < n; k++) { const [a, b] = spot(), l = (y - b) / top; lg.fillStyle = css(mix(lc, l > 0.7 ? [0.95, 0.92, 0.55] : [0.05, 0.09, 0.05], 0.28 * r()), 0.75); lg.beginPath(); lg.ellipse(a, b, top * 0.055, top * 0.04, r() * 3, 0, TAU); lg.fill(); }
      for (let k = 0; k < 130 * lush * g0; k++) { const [a, b] = spot(); lg.fillStyle = css(petal(r()), 0.9); lg.beginPath(); lg.arc(a, b, top * (0.022 + 0.018 * r()), 0, TAU); lg.fill(); }
      if (sn > 0.2) for (let k = 0; k < 40; k++) { const [a, b] = spot(); lg.fillStyle = `rgba(240,245,252,${0.6 * sn})`; lg.beginPath(); lg.ellipse(a, b, top * 0.04, top * 0.014, 0, 0, TAU); lg.fill(); }
      return;
    }
    const w = H * 1.35 * z * Math.sqrt(o.size) + H * 0.10, dp = H * 0.12 * z * Math.sqrt(o.size), tall = H * (o.sp === F.sunflower ? 0.42 : o.sp === F.lavender || o.sp === F.borage || o.sp === F.buckwheat ? 0.22 : o.sp === F.ivy ? 0.28 : 0.13) * z;
    const n = Math.round(90 + 200 * z), up = clamp(1.6 - Math.abs(leafSeason - 0.38) / 0.24, 0.12, 1);
    const pts = []; for (let k = 0; k < n; k++) { const a = r() * TAU, q = Math.sqrt(r()); pts.push([x + Math.cos(a) * q * w, y + Math.sin(a) * q * dp, r(), r()]); }
    pts.sort((a, b) => a[1] - b[1]);
    for (const [a, b, u, v] of pts) {
      const h = tall * (0.6 + 0.6 * u) * up, c = mix(mix(leaf, [0.10, 0.18, 0.07], 0.5 * v), mix(ff, hzc, 0.5), air);
      lg.strokeStyle = css(mix(c, [0.92, 0.94, 0.98], sn * 0.6), 0.85); lg.lineWidth = Math.max(0.6, H * 0.013 * z); lg.beginPath(); lg.moveTo(a, b); lg.lineTo(a + (v - 0.5) * h * 0.4, b - h); lg.stroke();
      if (v < 0.25 + 0.75 * lush && lush > 0.04) {
        const q = H * z * (o.sp === F.sunflower ? 0.042 : 0.020) * (0.7 + 0.6 * u) + 0.5; lg.fillStyle = css(petal(v), 0.95); 
        if (o.sp === F.lavender || o.sp === F.heather) { lg.beginPath(); lg.ellipse(a + (v - 0.5) * h * 0.4, b - h, q * 0.6, q * 1.9, 0, 0, TAU); lg.fill(); }
        else { lg.beginPath(); lg.arc(a + (v - 0.5) * h * 0.4, b - h, q, 0, TAU); lg.fill(); if (o.sp === F.sunflower) { lg.fillStyle = 'rgba(70,38,14,.9)'; lg.beginPath(); lg.arc(a + (v - 0.5) * h * 0.4, b - h, q * 0.42, 0, TAU); lg.fill(); } }
      }
    }
  }
  let leafSeason = 0;

  function bee(x, y, z, a, now, load) {
    const q = Math.max(1.0 * h0, 3.6 * z * h0);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgba(235,240,245,${0.38 + 0.2 * Math.sin(now * 90 + x)})`; g.beginPath(); g.ellipse(0, -q * 0.7, q * 0.55, q * 0.95, 0.5, 0, TAU); g.ellipse(0, q * 0.7, q * 0.55, q * 0.95, -0.5, 0, TAU); g.fill();
    g.fillStyle = '#2a1608'; g.beginPath(); g.ellipse(-q * 0.35, 0, q * 0.95, q * 0.42, 0, 0, TAU); g.fill();
    if (q > 2.4) { g.fillStyle = '#b06a1c'; g.fillRect(-q * 0.75, -q * 0.38, q * 0.24, q * 0.76); g.fillRect(-q * 0.28, -q * 0.40, q * 0.22, q * 0.8); g.fillStyle = '#6b4a22'; g.beginPath(); g.arc(q * 0.5, 0, q * 0.40, 0, TAU); g.fill(); }
    if (load) { g.fillStyle = load; g.beginPath(); g.arc(-q * 0.1, q * 0.45, q * 0.28, 0, TAU); g.fill(); }
    g.restore();
  }

  function render(sim, W, H, { now, dt, light: Y }) {
    const s = sim.s, p = sim.season(); leafSeason = p;
    const goal = s.air < 2.5 && p > 0.6 ? 1 : 0; snow += (goal - snow) * (landAt < 0 ? 1 : 1 - Math.exp(-dt * (goal ? 0.12 + s.rain * 0.3 : 0.25)));
    if (cv.width !== W || cv.height !== H) { cv.width = land.width = W; cv.height = land.height = H; landAt = -9; if (tex) gl.deleteTexture(tex.tex); tex = G.texture(W, H, { ifmt: gl.SRGB8_ALPHA8 }); }
    h0 = H / 86;
    if (now - landAt > 0.8 || now < landAt) { paintLand(sim, W, H, Y); landAt = now; }
    g.drawImage(land, 0, 0);
    // foragers, each on her own trip
    const b = sim.bees, gx = W * 0.5, gy = H * 1.06;
    for (let i = 0; i < s.hi; i++) {
      if (b.st[i] !== S.OUT || b.kind[i] === S.NOBEE || b.kind[i] === S.QUEEN) continue;
      const u = clamp(1 - b.tm[i] / Math.max(1, b.q[i]), 0, 1), o = s.patches[b.patch[i]], k = b.serial[i], r1 = ((k * 0.6180339) % 1), r2 = ((k * 0.7548776) % 1);
      let tx, ty, z;
      if (o) { z = near(o.d); const f = FLORA[o.sp], w = H * (f.tree ? 0.2 : 0.8 * z); tx = o.x * W + (r1 - 0.5) * 2 * w; ty = ground(o.d, H) - H * (f.tree ? (0.26 + 0.44 * z) * (0.35 + 0.6 * r2) : (0.06 + 0.14 * r2) * z); }
      else { z = 0.3 + 0.4 * r2; tx = W * (0.06 + 0.88 * r1); ty = H * (0.25 + 0.5 * r2); }
      const v = u < 0.36 ? u / 0.36 : u > 0.64 ? (1 - u) / 0.36 : 1, e = 1 - (1 - v) * (1 - v), wob = Math.sin(now * (2 + r1 * 2) + k) * H * 0.05;
      let x = lerp(gx + (r1 - 0.5) * W * 0.05, tx, e) + wob * (v < 1 ? 1 : 0.6), y = lerp(gy, ty, e) - Math.sin(v * Math.PI) * H * (0.12 + 0.18 * r2) + Math.cos(now * 1.7 + k) * H * 0.02;
      const zz = lerp(1.25, z, e), back = u > 0.64;
      bee(x, y, zz, Math.atan2(ty - gy, (tx - gx) || 1) + (back ? Math.PI : 0) + (v >= 1 ? Math.sin(now + k) * 2 : 0), now, null);
    }
    if (s.rain > 0.06) {
      const cold = s.air < 1.5, n = Math.round(W / 9 * Math.min(1.4, s.rain));
      if (cold) { g.fillStyle = 'rgba(248,250,255,.9)'; for (let k = 0; k < n; k++) { const a = (k * 0.618) % 1, f = (now * (0.16 + 0.12 * ((k * 0.37) % 1)) + (k * 0.7549) % 1) % 1; g.beginPath(); g.arc(((a + 0.03 * Math.sin(now + k) + f * 0.1) % 1) * W, f * H, (0.6 + 1.1 * ((k * 0.29) % 1)) * h0, 0, TAU); g.fill(); } }
      else { g.strokeStyle = 'rgba(220,230,240,.38)'; g.lineWidth = 0.8 * h0; g.beginPath(); for (let k = 0; k < n * 1.5; k++) { const a = (k * 0.618) % 1, f = (now * (2.2 + ((k * 0.37) % 1)) + (k * 0.7549) % 1) % 1, x = a * W - f * H * 0.12, y = f * H * 1.2; g.moveTo(x, y); g.lineTo(x - H * 0.025, y + H * 0.20); } g.stroke(); }
    }
    gl.bindTexture(gl.TEXTURE_2D, tex.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    return tex;
  }
  /** patch under a point given in 0..1 of the slit */
  function patchAt(sim, u, v, aspect) {
    let best = -1, bd = 0.32; sim.s.patches.forEach((o, i) => { const t = FLORA[o.sp].tree, y = ground(o.d, 1) - (t ? 0.25 : 0.05), d = Math.hypot((u - o.x) * aspect * 0.6, (v - y) * (t ? 0.6 : 1)); if (d < bd) { bd = d; best = i; } }); return best;
  }
  /** depth of the ground under v */
  const depthAt = (v) => { let a = 0, b = 1; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (ground(m, 1) > v) a = m; else b = m; } return a; };
  return { render, patchAt, depthAt, ground };
}
