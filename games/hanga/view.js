// Composes the picture: sky, mountain, water, three rows of forest, weather. Reads the sim, never writes to it.
import { WORLD, YEAR, DAY, CELLS, LEAFY, G, rise, leafing, leafFall, inBloom, formOf, unsketch, toward } from './sim.js';
import { createPress, rgba, raw } from './press.js';
import { STAMPS, BEASTS, SIZE } from './blocks.js';
import { skyInks, leafInks, barkInks, groundInks, mix, smooth, clamp01 } from './inks.js';

const ROWS = [{ s: 0.6, y: 0.712, haze: 0.46 }, { s: 0.82, y: 0.79, haze: 0.18 }, { s: 1.2, y: 0.905, haze: 0 }];
const HORIZON = 0.6;
export const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export const rowOf = (id) => { const h = hash(id * 7 + 3); return h < 0.34 ? 0 : h < 0.68 ? 1 : 2; };
const STAMP_OF = { matsu: 'pine', sugi: 'cedar', hinoki: 'cedar', kashi: 'oak', tsubaki: 'camellia', yanagi: 'willow', kaede: 'maple', sakura: 'oak', ume: 'oak' };
const WIDE = { pine: 2.75, cedar: 2.2, oak: 2.35, camellia: 2.1, willow: 2.5, maple: 2.9, blossom: 2.2, twig: 2.5 };
const BARKS = { matsu: 0, sugi: 1, hinoki: 1, sakura: 2, ume: 3, kaede: 3, kashi: 3, yanagi: 1, tsubaki: 3 };
const WHITE = [250, 248, 242];

export function createView(canvas) {
  const press = createPress(canvas);
  const { F, U } = press;
  const view = { cam: WORLD * 0.5, dpr: 1, pic: [0, 0, 1, 1], pick, region, project, spot, worldX, resize, draw, print, layout, U: 10, margins: [26, 26, 42, 26] };
  let plate = null, sized = '';
  const kept = new Map();       // eased limb lengths per living tree
  const drift = [];             // petals, leaves, embers, smoke

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    const key = `${W} ${H} ${view.margins}`; if (key === sized) return;
    sized = key; if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H; view.dpr = dpr;
    const [mt, mr, mb, ml] = view.margins.map((v) => Math.round(v * dpr));
    view.pic = [ml, mt, W - ml - mr, H - mt - mb];
    plate?.free(); plate = press.target(view.pic[2], view.pic[3]);
  }

  /* ---------- primitives ---------- */

  function put(o, k, x, y, u, v, c0, c1, cap, misc) { o += k * 8; F[o] = x; F[o + 1] = y; F[o + 2] = u; F[o + 3] = v; U[o + 4] = c0; U[o + 5] = c1; U[o + 6] = cap; U[o + 7] = misc; }
  function stamp(kind, cell, x, y, hx, hy, rot, c0, c1, cap, misc) {
    const o = press.quad(); if (o < 0) return;
    const t = kind ? press.tex.beasts : press.tex.leaves, cols = t.cols, u0 = (cell % cols) / cols, v0 = Math.floor(cell / cols) / t.rows, du = 1 / cols, dv = 1 / t.rows;
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let k = 0; k < 4; k++) { const a = k & 1 ? hx : -hx, b = k & 2 ? hy : -hy; put(o, k, x + a * c - b * s, y + a * s + b * c, u0 + (k & 1 ? du : 0), v0 + (k & 2 ? dv : 0), c0, c1, cap, misc); }
  }
  // Creatures stand on (x, y), `tall` px high for one unit.
  function beast(name, frame, x, y, tall, flip, c0, c1, cap = 0, line = 1, lit = 0, self = 0, rot = 0) {
    const list = BEASTS[name], size = tall / (SIZE[name] ?? SIZE[name.replace(/Walk|Graze|Stand/, '')] ?? 0.72) / 2, foot = size * (1 - 16 / 256);
    stamp(1, list[frame % list.length], x + Math.sin(rot) * foot, y - Math.cos(rot) * foot, flip ? -size : size, size, rot, c0, c1, cap, raw(1, line, self, lit * 255));
  }
  function quadXY(x0, y0, x1, y1, kind, c0, c1, cap, misc) {
    const o = press.quad(); if (o < 0) return;
    put(o, 0, x0, y0, -1, -1, c0, c1, cap, misc); put(o, 1, x1, y0, 1, -1, c0, c1, cap, misc); put(o, 2, x0, y1, -1, 1, c0, c1, cap, misc); put(o, 3, x1, y1, 1, 1, c0, c1, cap, misc);
  }
  const mist = (x, y, hw, hh, col, a, round = 1) => quadXY(x - hw, y - hh, x + hw, y + hh, 4, rgba(col, a), rgba(col, 0.6), 0, raw(4, round, 1, Math.min(255, Math.max(1, hw / hh))));

  // A limb through points sx, sy with half-widths sr, smoothed.
  const sx = new Float32Array(200), sy = new Float32Array(200), sr = new Float32Array(200), lx = new Float32Array(900), ly = new Float32Array(900), lr = new Float32Array(900);
  function limb(n, sub, c0, c1, cap, misc, unit) {
    let m = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = i ? i - 1 : 0, d = i + 2 < n ? i + 2 : n - 1;
      for (let k = 0; k < sub; k++) {
        const t = k / sub, t2 = t * t, t3 = t2 * t, q0 = -0.5 * t3 + t2 - 0.5 * t, q1 = 1.5 * t3 - 2.5 * t2 + 1, q2 = -1.5 * t3 + 2 * t2 + 0.5 * t, q3 = 0.5 * t3 - 0.5 * t2;
        lx[m] = q0 * sx[a] + q1 * sx[i] + q2 * sx[i + 1] + q3 * sx[d]; ly[m] = q0 * sy[a] + q1 * sy[i] + q2 * sy[i + 1] + q3 * sy[d]; lr[m] = sr[i] + (sr[i + 1] - sr[i]) * t; m++;
      }
    }
    lx[m] = sx[n - 1]; ly[m] = sy[n - 1]; lr[m] = sr[n - 1]; m++;
    let run = 0, px = 0, py = 0, pv = 0, bx = 0, by = 0, pu = 0;
    for (let i = 0; i < m; i++) {
      const a = i ? i - 1 : 0, b = i < m - 1 ? i + 1 : i, dx = lx[b] - lx[a], dy = ly[b] - ly[a], l = Math.hypot(dx, dy) || 1, r = lr[i], e = (r + 1.4) / r, nx = -dy / l * r * e, ny = dx / l * r * e;
      if (i) run += Math.hypot(lx[i] - lx[i - 1], ly[i] - ly[i - 1]) / unit;
      if (i) { const o = press.quad(); if (o < 0) return; put(o, 0, px, py, pu, -pv, c0, c1, cap, misc); put(o, 1, bx, by, pu, pv, c0, c1, cap, misc); put(o, 2, lx[i] + nx, ly[i] + ny, run, -e, c0, c1, cap, misc); put(o, 3, lx[i] - nx, ly[i] - ny, run, e, c0, c1, cap, misc); }
      px = lx[i] + nx; py = ly[i] + ny; bx = lx[i] - nx; by = ly[i] - ny; pv = e; pu = run;
    }
  }

  /* ---------- a tree ---------- */

  const X = new Float32Array(200), Y = new Float32Array(200), A = new Float32Array(200), main = new Int16Array(200), order = [];
  function tree(sc, T, L) {
    const p = T.p, g = p.g, n = p.n; if (!n) return;
    const row = ROWS[T.row], S = L.U * row.s, form = T.form, id = p.id ?? T.seed, ph = sc.ph;
    const x0 = T.x, y0 = T.y, flipBark = BARKS[form];
    let keep = T.keep;
    const flex = g[G.trop] < 0.27 ? 1.7 : 1, gust = sc.wind * (0.6 + 0.4 * Math.sin(sc.time * 0.7 + x0 * 0.004 / L.dpr)) + 0.05 * Math.sin(sc.time * 0.45 + id);
    let fall = 0;
    if (p.fall) { const u = clamp01((sc.t - p.fellAt) / 3.2); fall = p.fall * (u * u * 1.5 - 0.02 * Math.sin(u * 20) * (1 - u)); if (u >= 1) fall = p.fall * 1.5; }
    const cf = Math.cos(fall), sf = Math.sin(fall);
    for (let i = 0; i < n; i++) {
      const q = p.par[i], len = (keep ? keep[i] : p.len[i]) * S, rad = p.rad[i];
      const a = p.ang[i] + (p.dead ? 0 : gust * flex * 0.055 / (rad + 0.12) * (1 + 0.45 * Math.sin(sc.time * (1.3 + (id % 5) * 0.12) + i * 0.7 + id)));
      A[i] = a + fall;
      const dx = Math.sin(a) * len, dy = -Math.cos(a) * len;
      X[i] = (q < 0 ? x0 : X[q]) + dx * cf - dy * sf; Y[i] = (q < 0 ? y0 : Y[q]) + dx * sf + dy * cf;
      main[i] = -1;
    }
    for (let i = 1; i < n; i++) { const q = p.par[i]; if (q >= 0 && (main[q] < 0 || p.tips[i] > p.tips[main[q]])) main[q] = i; }

    const haze = row.haze * sc.hazeAmt, lost = p.dead && p.fall ? smooth(150, 258, sc.t - p.fellAt) : 0, alpha = 1 - lost;
    const on = p.dead ? 0 : p.leaf ?? leafing(g, ph), ever = g[G.hold] > 0.5;
    const off = leafFall(g), turn = ever ? 0 : smooth(off - 0.075, off + 0.0, ph) * (ph < 0.95 ? 1 : 0), bloom = T.form === 'sakura' || T.form === 'ume' ? inBloom(g, ph) : 0;
    let [ld, ll] = leafInks(form, g[G.hue], ph, turn, bloom > 0.35 ? 1 : 0, p.sick, ever);
    let [bd, bl] = barkInks(form);
    if (p.dead) { bd = mix(bd, [122, 116, 108], 0.6); bl = mix(bl, [190, 184, 172], 0.6); }
    if (p.char > 0.02) { const c = Math.min(1, p.char * 1.4); bd = mix(bd, [30, 28, 32], c); bl = mix(bl, [78, 72, 72], c); }
    bd = mix(bd, sc.hazeCol, haze); bl = mix(bl, sc.hazeCol, haze);
    const snow = smooth(0.05, 0.55, sc.snow), cap = rgba(WHITE, snow * 0.96), line = 1 - haze * 0.75;
    const bark0 = rgba(bd, alpha), bark1 = rgba(bl, 0.35), barkM = raw(2, line, 0, flipBark);

    // crown
    const kind = bloom > 0.35 ? 'blossom' : STAMP_OF[form], cells = STAMPS[kind], twigs = STAMPS.twig;
    order.length = 0;
    for (let i = 0; i < n; i++) if (LEAFY[p.up[i]] && !p.dead) order.push(i);
    order.sort((a, b) => Y[b] - Y[a]);
    const top = p.top || 1, wide = WIDE[kind] * S, full = Math.max(on, bloom);
    const crown = (back) => {
      for (const i of order) {
        const hh = hash(id * 131 + i * 17), isBack = hh < 0.42; if (isBack !== back) continue;
        const a = LEAFY[p.up[i]], grown = clamp01((p.age[i] + 1) / 4);
        if (full < 0.98 && !ever) {
          const s = WIDE.twig * S * (0.55 + 0.45 * a) * (0.6 + 0.4 * grown) * (0.85 + 0.3 * hash(id + i * 5));
          if (full < 0.75) stamp(0, twigs[(i + id) % twigs.length], X[i] + Math.sin(A[i]) * s * 0.55, Y[i] - Math.cos(A[i]) * s * 0.55, hh > 0.7 ? -s : s, s, A[i] * 0.85, bark0, bark1, cap, raw(0, line, 0, 0));
          if (hash(id * 7 + i * 31) > full * 1.05) continue;
        }
        const s = wide * (0.62 + 0.42 * a) * (0.45 + 0.55 * grown) * (0.88 + 0.28 * hash(id * 3 + i * 11)) * (1 - 0.25 * p.sick);
        const t = clamp01((p.py[i] / top - 0.35) / 0.65), k = (back ? 0.72 : 0.9) + 0.14 * t;
        const d = mix([ld[0] * k, ld[1] * k, ld[2] * k], sc.hazeCol, haze), l = mix(mix(ld, ll, back ? 0.35 : 0.55 + 0.45 * t), sc.hazeCol, haze);
        const lean = kind === 'willow' ? sc.wind * -0.22 + 0.05 * Math.sin(sc.time + i) : kind === 'pine' ? clamp01(Math.abs(Math.sin(A[i]))) * Math.sign(A[i]) * 0.14 : kind === 'cedar' ? Math.sin(A[i]) * 0.3 : Math.sin(A[i]) * 0.25;
        const oy = kind === 'willow' ? s * 0.86 : kind === 'pine' ? -s * 0.06 : kind === 'cedar' ? s * 0.18 : 0;
        const c0 = rgba(d, 1), c1 = rgba(l, 0.6), m0 = raw(0, line * (back ? 0.7 : 1), 0, 0), tallness = kind === 'willow' ? 1.1 : form === 'hinoki' ? 1.2 : 1;
        const pair = kind === 'willow' ? 1 : a > 0.9 && p.n > 8 ? 2 : 1;
        for (let v = pair; v-- > 0;) {
          const sd = v ? (hh * 97 % 1 > 0.5 ? 1 : -1) : 0, z = v ? 0.7 : 1;
          stamp(0, cells[(i * 3 + id + v) % cells.length], X[i] + sd * s * (0.62 + 0.3 * hh), Y[i] + oy + (v ? s * (0.16 + 0.2 * hh) : 0), hash(id + i + v) > 0.5 ? s * z : -s * z, s * z * tallness, lean + fall, c0, c1, cap, m0);
        }
      }
    };
    crown(true);
    for (let i = 0; i < n; i++) {
      const q = p.par[i]; if (q >= 0 && main[q] === i) continue;
      let m = 0;
      const r0 = p.rad[i]; if (fall && q >= 0 && r0 < 0.12 + 0.0022 * (sc.t - p.fellAt)) continue;
      if (q < 0) { sx[0] = x0 - Math.sin(A[i]) * S * 0.25; sy[0] = y0 + S * 0.28; sr[0] = Math.max(0.6 * L.dpr, r0 * S * 1.75); sx[1] = x0 + (X[i] - x0) * 0.22; sy[1] = y0 + (Y[i] - y0) * 0.22; sr[1] = r0 * S * 1.18; m = 2; }
      else { sx[0] = X[q]; sy[0] = Y[q]; sr[0] = Math.min(p.rad[q] * 0.8, r0 * 1.15) * S; m = 1; }
      for (let j = i; j >= 0 && m < 190; j = main[j]) { sx[m] = X[j]; sy[m] = Y[j]; const tip = main[j] < 0; sr[m] = Math.max(0.45 * L.dpr, p.rad[j] * S * (tip ? 0.45 : 1)); m++; }
      if (m > 1) limb(m, p.ord[i] === 0 ? 4 : 3, bark0, bark1, cap, barkM, S);
    }
    if (p.rope) beast('rope', 0, x0 + (X[0] - x0) * 1.2, y0 - S * 1.05, Math.max(S * 1.7, p.rad[0] * S * 2.7), 0, rgba([150, 116, 62]), rgba([232, 208, 146]), rgba([252, 250, 244], 1));
    crown(false);
    T.sx = x0; T.sy = y0; T.topY = Y.slice(0, n).reduce((a, b) => Math.min(a, b), y0);
  }

  /* ---------- the picture ---------- */

  function layout(W, H, dpr) { return { W, H, dpr, U: Math.max(H * 0.0182, W * 0.0092), hz: H * HORIZON }; }
  const groundY = (L, land, r, wx) => { const a = (wx / WORLD) * Math.PI * 2; return L.H * (ROWS[r].y - rise(land, wx) * 0.026 - 0.007 * Math.sin(a * (7 + r) + r * 2.1) - 0.0024 * Math.sin(a * 23 + r * 4)); };
  const across = (L, cam, r, wx) => L.W * 0.5 + toward(cam, wx) * L.U * ROWS[r].s;

  function compose(sc, L) {
    const { W, H, dpr, hz } = L, I = sc.inks, cam = sc.cam;
    const [gd, gl] = groundInks(sc.ph, sc.snow, I.night);
    sc.hazeCol = mix(I.low, I.mid, 0.5).map((v, i) => Math.min(255, v / Math.max(0.35, I.light[i]))); sc.hazeAmt = 1 + 0.35 * sc.mist;
    const c3 = (c) => [c[0] / 255, c[1] / 255, c[2] / 255], light = I.light;
    // sun and moon ride opposite arcs
    const hr = sc.hour, day = hr < 0.6, up = day ? clamp01((hr + 0.03) / 0.6) : clamp01((hr - 0.6) / 0.38);
    const alt = Math.sin(Math.PI * up), sunx = day ? 0.2 + 0.12 * up : 0.24 + 0.2 * up, rad = day ? 0.052 : 0.062;
    const suny = HORIZON - 0.03 - alt * (day ? 0.62 : 0.42), show = (day ? 1 - smooth(0.35, 0.62, alt) : smooth(0.05, 0.3, alt)) * (1 - 0.92 * sc.wet);
    const sunCol = day ? [216, 62, 40] : [246, 238, 206];
    press.sky({ top: c3(I.top), mid: c3(I.mid), low: c3(I.low), glow: c3(I.glow), sunCol: c3(sunCol), sun: [sunx * W / H, suny, rad, show], hz: HORIZON, asp: W / H, stars: I.night * (1 - sc.wet), band: 0.75, cam: 0, seed: sc.seed });
    // cloud bars
    const bars = sc.bars ?? 3;
    for (let i = 0; i < bars; i++) {
      const a = hash(i * 17 + 5 + (sc.seed | 0)), y = H * (0.17 + 0.3 * ((i + a) / bars)), wdt = H * (0.2 + 0.24 * hash(i * 7 + 1)), per = W * 1.5 + wdt * 5;
      const x = ((hash(i * 13 + 2) * per + sc.time * (1 + 2 * a) * dpr * (0.5 + sc.wind) - cam * L.U * 0.05) % per + per) % per - wdt * 2.5;
      const glowing = hr < 0.14 || hr > 0.9 || (hr > 0.4 && hr < 0.64), col = mix(I.low, I.glow, glowing ? 0.2 + 0.3 * a : 0.1), al = (glowing ? 0.85 : 0.6) * (1 - 0.55 * I.night), t = H * 0.012;
      for (let k = 0; k < 4; k++) { const q = hash(i * 41 + k * 7), hw = wdt * (0.45 + 0.75 * q) * (k === 1 ? 1.5 : 1); mist(x + (q - 0.5) * wdt * 1.6, y + (k - 1.5) * t * 1.55, hw, t * (0.8 + 0.5 * hash(i + k * 3)), col, al); }
    }
    press.ink({ light: [1, 1, 1], dpr, time: sc.time });

    // Fuji, the ranges, the hills, the far shore; each once upright and once in the water
    const sheets = [];
    const big = sc.fuji?.size ?? 1, mw = Math.max(H * 1.5, W * 0.78) * big, mh = Math.min(H * 0.37 * big, mw * 0.29), per = Math.max(W * 1.5, W + mw), mx = ((W * (sc.fuji?.x ?? 0.66) - (cam - sc.cam0) * L.U * 0.03 - mw * 0.5 + mw) % per + per) % per - mw;
    const winter = sc.ph > 0.7 || sc.ph < 0.2 ? 1 : sc.ph < 0.35 ? 0.75 : sc.ph > 0.55 ? 0.85 : 0.45;
    const red = sc.ph > 0.25 && sc.ph < 0.7 ? Math.max(0, 1 - Math.abs(hr - 0.02) / 0.09) : 0;
    const mountD = mix(I.mount, [172, 84, 62], red * 0.85);
    if (big) sheets.push([press.tex.mount, [mx, hz - mh, mw, mh], [1, 0, 1, 0], mountD, mix(mountD, I.low, 0.28), I.low, I.white, [winter, 0.62, 0.75, 0], 0.7, 0.34]);
    const strip = (t, y, hh, k, dark, pale, foot, opt, grain, refl) => { const wu = W / (hh * t.w / t.h); sheets.push([t, [0, y - hh, W, hh], [wu, (cam * L.U * k) / (hh * t.w / t.h) + 0.3, 0, 0], dark, pale, foot, I.white, opt, grain, refl]); };
    strip(press.tex.range, hz + H * 0.004, H * (big ? 0.13 : 0.2), 0.06, mix(I.mount, I.mid, 0.3), mix(I.mount, I.low, 0.6), I.low, [sc.ph > 0.7 || sc.ph < 0.14 ? 0.9 : 0, 0.45, 0.6, 0], 0.7, 0.2);
    strip(press.tex.hills, hz + H * 0.006, H * 0.125, 0.14, I.hill, I.pale, mix(I.low, I.pale, 0.2), [sc.snow * 0.7, 0.66, 0.6, 0], 0.7, 0.26);
    for (const s of sheets) press.sheet(s[0], { box: s[1], map: s[2], dark: c3(s[3]), pale: c3(s[4]), foot: c3(s[5]), cap: c3(s[6]), light: [1, 1, 1], opt: s[7], grain: s[8], time: sc.time });
    const low = 0.45 + 0.55 * sc.mist;
    mist(W * 0.5, hz - H * 0.012, W * 0.95, H * 0.036, I.low, 0.85 * low, 0);
    press.ink({ light: [1, 1, 1], dpr, time: sc.time });

    const wy = hz, wh = H * 0.24;
    press.water({ box: [0, wy, W, wh], far: c3(I.far), near: c3(I.near), glow: c3(day ? mix(sunCol, I.glow, 0.5) : [226, 224, 200]), sun: [sunx * W / H, suny, rad * 1.1, show], time: sc.time, cam: cam * L.U * 0.3, wind: sc.wind });
    for (const s of sheets) { const [x, , bw, bh] = s[1]; press.sheet(s[0], { box: [x, wy, bw, bh * 0.8], map: s[2], dark: c3(s[3]), pale: c3(s[4]), foot: c3(s[5]), cap: c3(s[6]), light: [1, 1, 1], opt: [s[7][0], 0.7, 0, s[9]], grain: 0.5, time: sc.time }); }
    const shoreD = mix(mix([40, 66, 60], I.hill, 0.35), I.low, 0.12 + 0.2 * sc.mist), shoreP = mix([112, 136, 104], I.pale, 0.4), sh = H * 0.082, st = press.tex.shore, sw = sh * st.w / st.h, smap = [W / sw, cam * L.U * 0.24 / sw + 0.1, 0, 0];
    const far = { map: smap, dark: c3(shoreD), pale: c3(shoreP), foot: c3(shoreD), cap: c3(WHITE), light, grain: 0.6, time: sc.time };
    press.sheet(st, { ...far, box: [0, hz - sh * 0.93, W, sh], opt: [smooth(0.05, 0.5, sc.snow) * 0.95, 2, 0.85, 0] });
    press.sheet(st, { ...far, box: [0, hz + sh * 0.07, W, sh * 0.8], opt: [0, 2, 0, 0.42] });

    boats(sc, L);
    sky(sc, L);
    // three rows, each on its own bank, with mist lying between
    for (let r = 0; r < 3; r++) {
      bank(sc, L, r, gd, gl);
      for (const T of sc.trees) if (T.row === r && !T.p.dead) carpet(sc, T, L);
      for (const T of sc.trees) if (T.row === r && T.p.dead && T.p.fall) tree(sc, T, L);
      for (const T of sc.trees) if (T.row === r && !(T.p.dead && T.p.fall)) tree(sc, T, L);
      for (const o of sc.props) if (r === 2) prop(sc, L, o);
      beasts(sc, L, r);
      flames(sc, L, r);
      if (r < 2 && sc.mist > 0.02) mist(W * 0.5, H * (ROWS[r].y + 0.012), W * 0.95, H * (0.05 + 0.03 * sc.mist), mix(sc.hazeCol, WHITE, 0.2), sc.mist * (r ? 0.5 : 0.8), 0);
    }
    foreground(sc, L, gd);
    if (sc.live) particles(sc, L);
    press.ink({ light, dpr, time: sc.time });
  }

  const soft = (f, wx) => { const q = (((wx % WORLD) + WORLD) % WORLD) / (WORLD / CELLS) - 0.5, i = Math.floor(q), t = q - i; return f[(i + CELLS) % CELLS] * (1 - t) + f[(i + 1) % CELLS] * t; };
  const wide = (f, wx) => (soft(f, wx - 6) + 2 * soft(f, wx - 3) + 3 * soft(f, wx) + 2 * soft(f, wx + 3) + soft(f, wx + 6)) / 9;
  function bank(sc, L, r, gd, gl) {
    const { W, H, dpr } = L, row = ROWS[r], S = L.U * row.s, step = Math.max(6 * dpr, W / 150), haze = row.haze * sc.hazeAmt * 0.9, bottom = r < 2 ? H * (ROWS[r + 1].y + 0.05) : H + 4;
    let pc0, pc1, pe0, pe1, pcap, py;
    const wearCol = [60, 50, 46], snow = smooth(0.03, 0.4, sc.snow);
    for (let x = -step; x <= W + step; x += step) {
      const wx = sc.cam + (x - W * 0.5) / S;
      const y = groundY(L, sc.land, r, wx), sco = sc.scorch ? wide(sc.scorch, wx) * (1 - snow) : 0, lit = sc.litter ? clamp01(soft(sc.litter, wx) * 0.5 - 0.1) * (sc.ph > 0.5 ? 1 : 0.5) : 0;
      const a0 = mix(gd, [142, 100, 56], lit * (1 - snow) * 0.7), b0 = mix(gl, [186, 146, 88], lit * (1 - snow) * 0.6), a = mix(mix(a0, wearCol, sco * 0.8), sc.hazeCol, haze), b = mix(mix(b0, wearCol, sco * 0.7), sc.hazeCol, haze);
      const c0 = rgba(a), c1 = rgba(b, 0.75), e0 = rgba(mix(a0, sc.hazeCol, haze)), e1 = rgba(mix(b0, sc.hazeCol, haze), 0.75), cap = rgba(WHITE, snow * 0.8 * (1 - haze));
      if (x > -step) {
        const o = press.quad(); if (o < 0) return; const m = raw(3, 1 - haze * 0.8, 0, 0), X0 = x - step;
        put(o, 0, X0, py - 1.5, X0 + sc.cam * S, -1.5, pc0, pc1, pcap, m); put(o, 1, x, y - 1.5, x + sc.cam * S, -1.5, c0, c1, cap, m); put(o, 2, X0, bottom, X0 + sc.cam * S, bottom - py, pe0, pe1, pcap, m); put(o, 3, x, bottom, x + sc.cam * S, bottom - y, e0, e1, cap, m);
      }
      pc0 = c0; pc1 = c1; pe0 = e0; pe1 = e1; pcap = cap; py = y;
    }
    // undergrowth, set out along the crest and down the near slope
    const every = r === 2 ? 2.1 : 2.6, half = W * 0.5 / S + 3, i0 = Math.floor((sc.cam - half) / every), i1 = Math.ceil((sc.cam + half) / every), N = Math.round(WORLD / every);
    const dry = sc.ph > 0.55 || sc.ph < 0.04;
    for (let layer = 0; layer < (r === 2 ? 3 : 1); layer++) for (let i = i0; i <= i1; i++) {
      const k = ((i % N) + N) % N + r * 1000 + layer * 5000, h1 = hash(k), h2 = hash(k + 77), wx = i * every + (h1 - 0.5) * every, x = W * 0.5 + (wx - sc.cam) * S;
      const c = Math.floor((((wx % WORLD) + WORLD) % WORLD) / (WORLD / CELLS)) % CELLS, lush = (sc.grass ? sc.grass[c] * 2.2 : 0.8) * (1 - (sc.scorch ? sc.scorch[c] : 0)) + (layer === 2 ? 0.5 : 0);
      if (h2 > lush + 0.12) continue;
      const down = layer * H * 0.045 + (layer ? h2 * H * 0.02 : 0), y = groundY(L, sc.land, r, wx) + down + 3 * dpr, type = (layer === 2 && h1 > 0.6) || (r === 0 && h1 > 0.55) ? 'reed' : h1 > 0.72 ? 'fern' : h1 < 0.09 ? 'stone' : 'grass';
      const s = S * (type === 'fern' ? 0.95 : type === 'reed' ? 1.9 : 0.8) * (0.55 + 0.7 * hash(k + 9)) * (1 + layer * 0.35), cells = STAMPS[type];
      let a = mix(gd, [40, 66, 48], 0.62 - 0.1 * layer), b = mix(gl, [128, 152, 86], 0.35); if (dry) { a = mix(gd, [120, 88, 48], 0.6); b = mix(gl, [206, 176, 112], 0.5); } if (type === 'stone') { a = [104, 108, 106]; b = [172, 172, 160]; }
      a = mix(a, sc.hazeCol, haze); b = mix(b, sc.hazeCol, haze);
      stamp(0, cells[k % cells.length], x, y - s * 0.9, h1 > 0.36 ? s : -s, s, type === 'stone' ? 0 : sc.wind * 0.16 + 0.03 * Math.sin(sc.time * 1.4 + i), rgba(a), rgba(b, 0.6), rgba(WHITE, snow * 0.9), raw(0, (1 - haze) * 0.8, 0, 0));
      // flowers come in drifts: rape in spring, iris in early summer, bush clover in autumn
      const patch = hash(Math.floor(wx / 9) * 3 + r * 50), kind = sc.ph < 0.05 || snow > 0.05 ? null : sc.ph < 0.24 ? [[232, 190, 54], [248, 222, 110]] : sc.ph < 0.42 ? [[84, 74, 150], [168, 156, 206]] : sc.ph < 0.66 ? [[176, 84, 120], [226, 160, 180]] : null;
      if (kind && patch > 0.45 && type === 'grass' && r > 0) for (let q = 0; q < 4; q++) { const h3 = hash(k * 5 + q); beast('petal', 0, x + (h3 - 0.5) * s * 1.7, y - s * (0.55 + 0.9 * hash(k * 9 + q)), S * (0.3 + 0.16 * h3), h3 > 0.5, rgba(mix(kind[0], sc.hazeCol, haze)), rgba(mix(kind[1], sc.hazeCol, haze)), 0, 0.45, 0, 0, h3 * 6); }
    }
  }

  // What has come down from a tree and not yet rotted.
  function carpet(sc, T, L) {
    const p = T.p, g = p.g, ph = sc.ph, flowers = T.form === 'sakura' || T.form === 'ume', on = 0.05 + 0.1 * g[G.flush], off = leafFall(g);
    if (g[G.hold] > 0.5 || p.top < 4 || sc.snow > 0.25) return;
    const petals = flowers ? smooth(on, on + 0.05, ph) * (1 - smooth(on + 0.12, on + 0.2, ph)) : 0, leaves = smooth(off - 0.01, off + 0.08, ph) * (1 - smooth(0.88, 0.99, ph)), much = Math.max(petals, leaves); if (much < 0.03) return;
    const [a, b] = leafInks(T.form, g[G.hue], ph, 1, petals > leaves ? 1 : 0, 0, false), S = L.U * ROWS[T.row].s, haze = ROWS[T.row].haze * sc.hazeAmt, n = Math.min(34, p.all * 1.3) * much, id = p.id ?? 1;
    for (let i = 0; i < n; i++) {
      const h1 = hash(id * 53 + i * 7), h2 = hash(id * 31 + i * 13), h3 = hash(id + i * 91), x = T.x + (p.lo - 1 + h1 * (p.hi - p.lo + 2)) * S, y = T.y + (h2 - 0.2) * L.H * 0.034 * ROWS[T.row].s, s = S * (0.17 + 0.13 * h3), c0 = rgba(mix(h3 > 0.5 ? a : b, sc.hazeCol, haze)), c1 = rgba(mix(b, sc.hazeCol, haze), 0.4);
      if (petals > leaves) beast('petal', 0, x, y, s * 1.5, h1 > 0.5, c0, c1, 0, 0.3, 0, 0, h2 * 6); else stamp(0, STAMPS.fan[0], x, y, s, s * 0.6, h2 * 6, c0, c1, 0, raw(0, 0.5, 0, 0));
    }
  }

  // Things so near that the frame crops them.
  function foreground(sc, L, gd) {
    const { W, H, dpr } = L, k = 1.75, S = L.U * k, every = 15, half = W * 0.5 / S + 6, i0 = Math.floor((sc.cam - half) / every), i1 = Math.ceil((sc.cam + half) / every), N = WORLD / every;
    const dry = sc.ph > 0.55 || sc.ph < 0.05, snow = smooth(0.05, 0.5, sc.snow), a = dry ? [74, 58, 40] : [24, 50, 44], b = dry ? [176, 142, 86] : [84, 124, 84];
    for (let i = i0; i <= i1; i++) {
      const q = ((i % N) + N) % N + 9000, h1 = hash(q); if (h1 > 0.72) continue;
      const x = W * 0.5 + (i * every + h1 * 9 - sc.cam) * S;
      if (h1 < 0.3) stamp(0, STAMPS.stone[q % 4], x + S * 1.8, H * 0.99 - S * 1.1, S * 1.7, S * 1.7, 0, rgba([88, 92, 92]), rgba([150, 152, 144], 0.7), rgba(WHITE, snow), raw(0, 1, 0, 0));
      const n = 2 + (h1 * 30 | 0) % 3;
      for (let j = 0; j < n; j++) { const h2 = hash(q * 7 + j), type = h1 > 0.45 ? 'reed' : 'grass', s = S * (type === 'reed' ? 3.1 : 1.7) * (0.75 + 0.5 * h2); stamp(0, STAMPS[type][(q + j) % STAMPS[type].length], x + (j - n / 2) * S * 1.5 + h2 * S, H * 1.012 - s * 0.9, h2 > 0.5 ? s : -s, s, sc.wind * 0.2 + 0.035 * Math.sin(sc.time * 1.1 + i + j), rgba(a), rgba(b, 0.6), rgba(WHITE, snow * 0.9), raw(0, 1, 0, 0)); }
    }
  }

  function prop(sc, L, o) {
    const x = across(L, sc.cam, 2, o.x), S = L.U; if (x < -90 * L.dpr || x > L.W + 90 * L.dpr) return;
    const y = groundY(L, sc.land, 2, o.x) + L.H * 0.012, snow = smooth(0.05, 0.4, sc.snow);
    if (o.k === 'lantern') {
      const lit = sc.inks.night > 0.2 || sc.hour > 0.5;
      if (lit) { const f = 0.9 + 0.1 * Math.sin(sc.time * 7 + o.x); for (let i = 3; i > 0; i--) quadXY(x - S * 1.5 * i * f, y - S * 2.75 - S * 1.5 * i * f, x + S * 1.5 * i * f, y - S * 2.75 + S * 1.5 * i * f, 5, rgba([255, 206, 118], 0.085), rgba([0, 0, 0], 0.3), 0, raw(5, 0, 1, 0)); }
      beast('lantern', 0, x, y, S * 4.7, 0, rgba([112, 116, 112]), rgba([188, 190, 178]), rgba(lit ? [255, 226, 150] : [84, 84, 86], 1), 1, 1, 0);
    } else {
      beast('torii', 0, x - S * 3.4, y + L.H * 0.008, S * 5.6, 0, rgba([194, 62, 40]), rgba([232, 116, 78]), 0);
      beast('shrine', 0, x + S * 1.4, y - L.H * 0.002, S * 4.6, 0, rgba([116, 84, 60]), rgba([206, 176, 128]), rgba([250, 248, 240], 1));
    }
    if (snow > 0.3) quadXY(x - S * 1.3, y - S * (o.k === 'lantern' ? 4.05 : 0.2), x + S * 1.3, y - S * (o.k === 'lantern' ? 3.7 : 0), 5, rgba(WHITE, 0), 0, 0, raw(5, 0, 0, 0));
  }

  function beasts(sc, L, r) {
    for (const d of sc.deer) {
      const row = 1 + (hash(d.id) > 0.5 ? 1 : 0); if (row !== r) continue;
      const e = d.view, x = across(L, sc.cam, r, e.x), S = L.U * ROWS[r].s; if (x < -60 * L.dpr || x > L.W + 60 * L.dpr) continue;
      const y = groundY(L, sc.land, r, e.x) + L.H * (0.004 + 0.018 * hash(d.id * 3)), haze = ROWS[r].haze, moving = Math.abs(e.v) > 0.12, fawn = d.age < YEAR * 0.6;
      const name = moving ? 'deerWalk' : (Math.floor(sc.time * 0.23 + hash(d.id) * 9) % 3 ? 'deerGraze' : d.id % 3 === 0 && !fawn && sc.ph > 0.3 ? 'stag' : 'deer');
      const winter = sc.ph > 0.7 || sc.ph < 0.1;
      beast(name, moving ? Math.floor(e.step * 1.1) : 0, x, y, S * (fawn ? 1.9 : 2.9), e.dir < 0, rgba(mix(winter ? [112, 90, 74] : [162, 96, 54], sc.hazeCol, haze)), rgba(mix([244, 226, 196], sc.hazeCol, haze)), 0, 1 - haze);
    }
    for (const q of sc.wolves) {
      if (r !== 1) continue; const e = q.view, x = across(L, sc.cam, 1, e.x), S = L.U * ROWS[1].s; if (x < -60 * L.dpr || x > L.W + 60 * L.dpr) continue;
      beast('wolf', Math.floor(e.step * 0.8), x, groundY(L, sc.land, 1, e.x) + L.H * 0.012, S * 2.3, e.dir < 0, rgba([92, 92, 98]), rgba([206, 200, 188]), 0);
    }
    if (r === 2) for (const c of sc.cranes) if (c.home) {
      const T = sc.trees.find((q) => q.p.id === c.home); if (!T || !T.topY) continue;
      const S = L.U * ROWS[T.row].s; let bx = T.x, by = T.topY; if (T.nx !== undefined) { bx = T.nx; by = T.ny; }
      beast('craneStand', 0, bx, by + S * 0.4, S * 3.1, c.id & 1, rgba([238, 236, 228]), rgba([253, 251, 245]), rgba([206, 44, 36], 1));
      const f = (sc.time * 0.02 + hash(c.id)) % 1; if (f < 0.5) flyCrane(sc, L, T.x + (f - 0.25) * L.W * 2.4, T.topY - L.H * (0.06 + 0.05 * Math.sin(f * 9)), S * 4.2, 1);
    }
  }
  const flyCrane = (sc, L, x, y, s, dir) => beast('crane', [0, 1, 2, 1][Math.floor(sc.time * 2.6 + x * 0.001) % 4], x, y, s, dir < 0, rgba([236, 234, 226]), rgba([253, 251, 245]), rgba([206, 44, 36], 1), 1, 0, 0.35);

  function sky(sc, L) {
    const { W, H, dpr } = L, slot = Math.floor(sc.time / 70 + sc.seed), u = (sc.time / 70 + sc.seed) % 1, k = hash(slot * 13 + 1);
    if (sc.wet > 0.5 || !sc.birds) return;
    if (sc.ph > 0.45 && sc.ph < 0.8 && k < 0.75) for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, j = Math.ceil(i / 2); beast('goose', Math.floor(sc.time * 3 + i * 0.7), W * (1.15 - u * 1.5) + j * H * 0.028, H * (0.2 + 0.08 * k) + side * j * H * 0.011 + j * H * 0.006 + 3 * dpr * Math.sin(sc.time + i), H * 0.026, 1, rgba(sc.inks.ink), rgba(sc.inks.ink), 0, 1, 0, 0.5); }
    else if (k < 0.5) for (let i = 0; i < 2 + (slot % 2); i++) flyCrane(sc, L, W * (-0.15 + u * 1.45) - i * H * 0.07, H * (0.24 + 0.05 * i + 0.04 * Math.sin(u * 7 + i)), H * 0.075, 1);
  }
  function boats(sc, L) {
    const { W, H } = L, n = 3, per = W * 1.6 + H * 0.4;
    for (let i = 0; i < n; i++) {
      const k = hash(i * 11 + 3 + (sc.seed | 0)), depth = 0.018 + 0.05 * k, s = H * (0.032 + depth * 0.62), dir = k > 0.5 ? 1 : -1;
      const x = ((k * per * 3 + dir * sc.time * (0.9 + k) * L.dpr * 1.6 - sc.cam * L.U * (0.26 + depth)) % per + per) % per - H * 0.2, y = H * (HORIZON + depth) + Math.sin(sc.time * 0.8 + i) * 0.7 * L.dpr;
      const col = mix([242, 236, 220], sc.inks.low, 0.25), dark = mix([66, 58, 58], sc.inks.low, 0.15);
      if (i < 2) { beast('sail', 0, x, y, s * 1.5, dir < 0, rgba(col), rgba(col), 0, 0.9); stamp(1, BEASTS.sail[0], x, y + s * 0.62, dir * s * 0.88, -s * 0.72, 0, rgba(col, 0.22), rgba(col, 0), 0, raw(1, 0.1, 0, 0)); }
      else beast('boat', 0, x, y + H * 0.012, s * 1.25, dir < 0, rgba(dark), rgba([196, 176, 140]), rgba([216, 190, 130], 1));
    }
  }

  /* ---------- things that move on the air ---------- */

  function flames(sc, L, r) {
    if (!sc.burn) return; const S = L.U * ROWS[r].s;
    for (let c = 0; c < CELLS; c++) if (sc.burn[c] > 0 && hash(c * 7 + r * 311) < 0.62) for (let k = 0; k < 3; k++) {
      const wx = (c + 0.2 + k * 0.3) * (WORLD / CELLS), x = across(L, sc.cam, r, wx); if (x < -40 || x > L.W + 40) continue;
      const f = Math.sin(sc.time * (7 + k) + c * 3 + k) * 0.5 + 0.5, y = groundY(L, sc.land, r, wx) + 4 * L.dpr, s = S * (2 + 2.4 * f) * Math.min(1, sc.burn[c] / 3);
      beast('flame', 0, x, y, s, f > 0.5, rgba([214, 66, 34]), rgba([246, 160, 62]), rgba([255, 234, 160], 1), 0, 1, 1, sc.wind * 0.35);
      if (sc.live && Math.random() < 0.05 && drift.length < 260) drift.push({ k: Math.random() < 0.55 ? 'puff' : 'ember', x: wx, r, y: y - s, vx: sc.wind * 30, vy: -26, a: 0, life: 4 + Math.random() * 3, s: S * (0.7 + Math.random()), rot: Math.random() * 6, col: 0 });
    }
  }
  function shedLeaves(sc, L) {
    if (drift.length > 240) return;
    for (const T of sc.trees) {
      const p = T.p; if (p.dead || p.top < 5 || T.x < -80 || T.x > L.W + 80) continue;
      const g = p.g, bloom = inBloom(g, sc.ph), off = leafFall(g), falling = g[G.hold] <= 0.5 && sc.ph > off - 0.015 && sc.ph < off + 0.085;
      const rate = (bloom > 0.3 ? 0.045 : falling ? 0.06 : sc.wind * sc.wind > 0.3 ? 0.02 : 0.0012) * Math.min(3, p.all / 8) * sc.dt * 60;
      if (Math.random() > rate) continue;
      const [a, b] = leafInks(T.form, g[G.hue], sc.ph, falling ? 1 : 0, bloom > 0.3 ? 1 : 0, 0, g[G.hold] > 0.5), S = L.U * ROWS[T.row].s;
      drift.push({ k: bloom > 0.3 ? 'petal' : T.form === 'kaede' ? 'star' : 'leaf', x: p.x + p.lo + Math.random() * (p.hi - p.lo), r: T.row, y: T.topY + Math.random() * (T.y - T.topY) * 0.45, vx: 0, vy: 18, a: 0, life: 16, s: S * (0.2 + 0.16 * Math.random()) * (T.form === 'kaede' ? 1.5 : 1.15), rot: Math.random() * 6, col: Math.random() < 0.5 ? a : b, col2: b });
    }
  }
  function particles(sc, L) {
    shedLeaves(sc, L);
    const dt = sc.dt, d = L.dpr;
    for (let i = drift.length - 1; i >= 0; i--) {
      const q = drift[i]; q.a += dt; const S = L.U * ROWS[q.r].s, x = across(L, sc.cam, q.r, q.x);
      if (q.a > q.life || x < -60 || x > L.W + 60) { drift[i] = drift[drift.length - 1]; drift.pop(); continue; }
      const floor = groundY(L, sc.land, q.r, q.x) + 6 * d;
      if (q.k === 'puff') { q.y += q.vy * d * dt; q.x += (sc.wind * 5 + 0.4) * dt; q.s += dt * S * 0.5; beast('puff', q.life * 10 | 0, x, q.y, q.s, 0, rgba([96, 92, 96], 0.42 * (1 - q.a / q.life)), rgba([150, 146, 146], 0.5), 0, 0); continue; }
      if (q.k === 'ember') { q.y += q.vy * 1.6 * d * dt; q.x += (sc.wind * 6 + Math.sin(q.a * 4 + q.rot)) * dt; beast('ember', 0, x, q.y, S * 0.24, 0, rgba([250, 150, 60], 1 - q.a / q.life), 0, rgba([255, 226, 140], 1), 0, 1, 1); continue; }
      if (q.y < floor) { q.y += (q.vy + 9 * Math.sin(q.a * 2.6 + q.rot)) * d * dt; q.x += (sc.wind * 7 + 1.1 * Math.sin(q.a * 1.9 + q.rot)) * dt; q.rot += dt * (1.4 + sc.wind * 2); }
      const al = clamp01((q.life - q.a) / 3), c0 = rgba(q.col, al), c1 = rgba(q.col2, 0.4);
      if (q.k === 'leaf') stamp(0, STAMPS.fan[0], x, q.y, q.s, q.s * (0.5 + 0.5 * Math.abs(Math.sin(q.rot * 1.3))), q.rot, c0, c1, 0, raw(0, 0.6, 0, 0));
      else beast(q.k, 0, x, q.y + q.s, q.s * 2, 0, c0, c1, 0, 0.5, 0, 0, q.rot);
    }
  }

  /* ---------- from the sim to a scene ---------- */

  let lastSim = null, wet = 0, mistNow = 0.4, windNow = 0;
  function ease(list, dt, alpha) {
    for (const d of list) {
      const e = (d.view = seen.get(d.id) ?? { x: d.x, v: 0, dir: 1, step: hash(d.id) * 4 }); seen.set(d.id, e);
      const to = toward(e.x, d.x); if (Math.abs(to) > 12) e.x = d.x; const v = to * Math.min(1, dt * 2.2); e.x += v; const sp = dt > 0 ? v / dt : 0; e.v += (sp - e.v) * 0.12; if (Math.abs(e.v) > 0.15) e.dir = Math.sign(e.v); e.step += Math.abs(v) * 1.5; e.mark = tick;
    }
  }
  const seen = new Map(); let tick = 0;

  // Where to stand first: a great tree near at one side, the mountain clear.
  function stand(s) {
    const L = layout(view.pic[2], view.pic[3], view.dpr); let best = WORLD * 0.5, most = -1e9;
    for (let cam = 0; cam < WORLD; cam += 3) {
      let v = 0;
      for (const p of s.plants) {
        if (p.dead || p.top < 6) continue; const row = rowOf(p.id), x = across(L, cam, row, p.x) / L.W; if (x < 0 || x > 1) continue;
        const near = row === 2, side = Math.max(0, 1 - Math.abs(x - 0.2) / 0.16), over = x > 0.5 && x < 0.86;
        v += (p.top / 20) ** 2 * (near ? 3 * side - (over ? 2 : 0) : row === 1 ? 0.6 - (over ? 0.5 : 0) : 0.4);
      }
      if (v > most) { most = v; best = cam; }
    }
    return best;
  }

  function draw(sim, { dt, now, alpha, speed }) {
    const s = sim.state; resize(); tick++;
    if (lastSim !== sim) { lastSim = sim; view.cam = stand(s); kept.clear(); seen.clear(); drift.length = 0; wet = s.falling ? 1 : 0; }
    const t = s.t + alpha, ph = ((t % YEAR) + YEAR) % YEAR / YEAR, hour = ((t % DAY) + DAY) % DAY / DAY;
    const k = 1 - Math.exp(-dt * 0.9 * Math.max(1, speed));
    wet += ((s.falling ? 1 : 0) - wet) * k; windNow += (s.wind - windNow) * k;
    const wantMist = Math.max(hour < 0.12 || hour > 0.93 ? 0.85 : hour > 0.6 ? 0.4 : 0.14, s.falling === 1 ? 0.6 : 0, ph > 0.5 && ph < 0.72 && hour < 0.2 ? 1 : 0); mistNow += (wantMist - mistNow) * k * 0.5;
    const L = layout(view.pic[2], view.pic[3], view.dpr); view.U = L.U; view.L = L;
    const sc = (view.scene = { live: true, birds: true, t, time: now, dt, ph, hour, cam: view.cam, cam0: WORLD * 0.5, seed: Math.floor(s.land[0] * 100) % 17, land: s.land, wind: windNow, wet, snow: s.snow, mist: mistNow, inks: skyInks(hour, ph, wet, s.falling === 2, s.snow), grass: s.grass, litter: s.litter, scorch: s.scorch, burn: s.burn, props: s.props, deer: s.deer, wolves: s.wolves, cranes: s.cranes, trees: [] });
    ease(s.deer, dt, alpha); ease(s.wolves, dt, alpha);
    if (tick % 300 === 0) { for (const [id, e] of seen) if (e.mark < tick - 5) seen.delete(id); const live = new Set(s.plants.map((p) => p.id)); for (const id of kept.keys()) if (!live.has(id)) kept.delete(id); }
    const grow = 1 - Math.exp(-dt * 0.55 * Math.max(1, speed));
    for (const p of s.plants) {
      const row = rowOf(p.id), x = across(L, sc.cam, row, p.x), S = L.U * ROWS[row].s;
      let q = kept.get(p.id); if (!q || q.length < p.n) { const z = new Float32Array(Math.max(16, p.par.length)); if (q) { z.set(q); for (let i = q.n; i < p.n; i++) z[i] = 0; } else z.set(p.len.subarray(0, p.n)); z.n = p.n; kept.set(p.id, z); q = z; }
      if (p.n < q.n) q.set(p.len.subarray(0, p.n)); else if (p.n > q.n) for (let i = q.n; i < p.n; i++) q[i] = 0;
      q.n = p.n; for (let i = 0; i < p.n; i++) q[i] += (p.len[i] - q[i]) * grow;
      if (x + (p.hi + p.top) * S < -60 || x + (p.lo - p.top) * S > L.W + 60) continue;
      sc.trees.push({ p, x, y: groundY(L, s.land, row, p.x) + L.H * (0.002 + 0.02 * hash(p.id * 5) * (row === 2 ? 1.6 : 0.7)), row, form: formOf(p.g), keep: q });
    }
    sc.trees.sort((a, b) => a.y - b.y);
    press.begin(plate); compose(sc, L);
    press.pull(plate, null, { off: [0.9, -0.7], pic: view.pic, ink: sc.inks.ink.map((v) => v / 255), paper: [0.953, 0.922, 0.856], dpr: view.dpr, time: now, rain: s.falling === 2 ? 0 : wet * (ph > 0.75 || ph < 0.015 ? 0 : 1), snowing: ph > 0.75 || ph < 0.015 ? wet : 0, slant: windNow, flash: 0, night: sc.inks.night, seed: 0, edge: 1 });
  }

  /* ---------- a pulled print, from the album ---------- */

  function print(rec, W, H) {
    const plain = (s) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; return [...s].map((c) => A.indexOf(c) / 63); };
    const dpr = W / 420, m = Math.round(W * 0.045), pic = [m, m, W - 2 * m, H - 2 * m - Math.round(W * 0.05)], L = layout(pic[2], pic[3], dpr), R = (k) => hash(rec.n * 97 + k);
    const ph = ((rec.t % YEAR) + YEAR) % YEAR / YEAR, hour = ((rec.t % DAY) + DAY) % DAY / DAY, lead = unsketch(rec.sk), lean = lead.lo + lead.hi, side = Math.abs(lean) > 3 ? -Math.sign(lean) : rec.nb ? -Math.sign(rec.nb[0]) || 1 : R(1) > 0.5 ? 1 : -1;
    const close = rec.top > 15 && R(12) < 0.24, fit = 0.62 / (rec.top * 0.0182 * ROWS[2].s); L.U = L.H * 0.0182 * (close ? 1.25 + 0.4 * R(14) : Math.max(0.72, Math.min(1.7, fit)));
    const trees = [], add = (sk, gene, x, row, dy) => { const p = unsketch(sk, x); p.g = plain(gene); p.id = rec.n * 31 + trees.length; p.sick = trees.length ? 0 : rec.sick; p.char = trees.length ? 0 : rec.char; p.dead = 0; p.rope = trees.length ? 0 : rec.rope; p.age.fill(60); p.leaf = leafing(p.g, ph); trees.push({ p, x, row, form: formOf(p.g), dy }); return p; };
    const land = [R(2) * 6, R(3) * 6, R(4) * 6, R(5) * 6], cam = R(6) * WORLD;
    if (rec.nb) add(rec.nb[2], rec.nb[1], cam - side * (5 + 4 * R(7)), R(8) > 0.5 ? 1 : 0, 0.004);
    add(rec.sk, rec.g, cam + side * (close ? L.W * 0.4 / (L.U * ROWS[2].s) : 1.5 + 3 * R(9)), 2, close ? 0.09 : 0.012);
    const sc = { live: false, birds: rec.k !== 'rain', t: rec.t, time: rec.n * 13.7, dt: 0, ph, hour, cam, cam0: cam - R(10) * 60, seed: rec.n % 23, land, wind: rec.wind * 0.8, wet: rec.sky ? 1 : 0, snow: rec.snow, mist: hour < 0.12 || rec.sky ? 0.8 : 0.35, inks: skyInks(hour, ph, rec.sky ? 1 : 0, rec.sky === 2, rec.snow), props: rec.k === 'lantern' ? [{ k: 'lantern', x: cam - side * 7 }] : rec.k === 'sacred' ? [{ k: 'shrine', x: cam - side * 9 }] : [], deer: [], wolves: [], cranes: rec.k === 'crane' ? [{ id: 2, home: trees.at(-1).p.id, x: cam }] : [], trees, bars: 3, fuji: R(13) < 0.26 ? { x: 0, size: 0 } : { x: 0.5 - side * (0.02 + 0.3 * R(15)), size: 0.8 + 0.5 * R(16) } };
    if (rec.k === 'survivor' || rec.k === 'resprout') sc.scorch = new Float32Array(CELLS).fill(0.85);
    if (rec.k === 'deer') for (let i = 0; i < 3; i++) sc.deer.push({ id: i * 2 + 5, age: i === 2 ? 20 : 400, view: { x: cam - side * (2 + i * 4.5), v: 0, dir: i % 2 ? 1 : -1, step: 0 } });
    if (rec.k === 'wolves') for (let i = 0; i < 2; i++) sc.wolves.push({ id: i, view: { x: cam - side * (4 + i * 6), v: 1, dir: side, step: i * 1.4 } });
    for (const T of trees) { T.x = across(L, cam, T.row, T.p.x); T.y = groundY(L, land, T.row, T.p.x) + L.H * T.dy; }
    const tg = press.target(pic[2], pic[3]), out = press.target(W, H, 1);
    press.begin(tg); compose(sc, L);
    press.pull(tg, out, { off: [0.9, -0.7], pic, ink: sc.inks.ink.map((v) => v / 255), paper: [0.953, 0.922, 0.856], dpr, time: rec.n * 3.1, rain: rec.sky === 1 ? 1 : 0, snowing: rec.sky === 2 ? 1 : 0, slant: rec.wind * 0.8, flash: 0, night: sc.inks.night, seed: R(11), edge: 1 });
    const data = press.read(out); tg.free(); out.free();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(data.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(im, 0, 0); c.side = side;
    return c;
  }

  /* ---------- pointing ---------- */

  function worldX(px, row = 2) { const x = px * view.dpr - view.pic[0]; return (((view.cam + (x - view.pic[2] * 0.5) / (view.U * ROWS[row].s)) % WORLD) + WORLD) % WORLD; }
  function project(p) { const T = view.scene?.trees.find((q) => q.p === p || q.p.id === p.id); if (!T || T.topY === undefined) return null; return { x: (T.x + view.pic[0]) / view.dpr, y: (T.y + view.pic[1]) / view.dpr, top: (T.topY + view.pic[1]) / view.dpr }; }
  function spot({ type, it }) {
    const sc = view.scene, L = view.L, r = type === 'deer' ? 1 + (hash(it.id) > 0.5 ? 1 : 0) : type === 'wolf' ? 1 : 2, x = it.view?.x ?? it.x;
    const px = (across(L, sc.cam, r, x) + view.pic[0]) / view.dpr, y = (groundY(L, sc.land, r, x) + view.pic[1]) / view.dpr;
    return { x: px, y, top: y - 70 };
  }
  function region(cx, cy) {
    const L = view.L, y = cy * view.dpr - view.pic[1];
    return y < L.hz ? 'sky' : y < groundY(L, view.scene.land, 0, worldX(cx, 0)) ? 'water' : 'ground';
  }
  function pick(cx, cy) {
    const sc = view.scene, L = view.L; if (!sc) return null;
    const x = cx * view.dpr - view.pic[0], y = cy * view.dpr - view.pic[1], d = view.dpr;
    if (x < 0 || y < 0 || x > L.W || y > L.H) return null;
    for (const o of sc.props) { const ox = across(L, sc.cam, 2, o.x), oy = groundY(L, sc.land, 2, o.x); if (Math.abs(x - ox) < L.U * (o.k === 'shrine' ? 4 : 1.4) && y > oy - L.U * 5 && y < oy + 14 * d) return { type: 'prop', it: o, x: ox / d + view.pic[0] / d, y: (oy + view.pic[1]) / d }; }
    for (const [type, list, rowf] of [['deer', sc.deer, (q) => 1 + (hash(q.id) > 0.5 ? 1 : 0)], ['wolf', sc.wolves, () => 1]]) for (const q of list) { const r = rowf(q), ox = across(L, sc.cam, r, q.view.x), oy = groundY(L, sc.land, r, q.view.x); if (Math.abs(x - ox) < L.U * 1.5 && y > oy - L.U * 3 && y < oy + 22 * d) return { type, it: q, x: (ox + view.pic[0]) / d, y: (oy + view.pic[1]) / d }; }
    let best = null, bd = 26 * d;
    for (let i = sc.trees.length - 1; i >= 0; i--) {
      const T = sc.trees[i], p = T.p, S = L.U * ROWS[T.row].s; let q = Math.abs(x - T.x) < Math.max(9 * d, p.rad[0] * S * 1.6) && y < T.y + 6 * d && y > T.topY ? 3 * d : 1e9;
      if (!p.fall) for (let k = 0; k < p.n; k++) { const dx = T.x + p.px[k] * S - x, dy = T.y - p.py[k] * S - y, e = Math.hypot(dx * 0.7, dy) - (LEAFY[p.up[k]] ? S * 1.3 : 0); if (e < q) q = e; }
      else q = Math.abs(y - T.y) < 14 * d && (x - T.x) * p.fall > 0 && (x - T.x) * p.fall < p.top * S ? 2 * d : 1e9;
      q += (2 - T.row) * 4 * d; if (q < bd) { bd = q; best = T; }
    }
    return best && { type: 'tree', it: best.p, form: best.form, ...project(best.p) };
  }
  view.press = press;
  return view;
}
