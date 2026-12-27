// Everything behind the forest: sky, mountains, water, boats, and what is seen there once in a while.
import { WORLD, DAY, toward, moonOf } from './sim.js';
import { mix, smooth, clamp01 } from './inks.js';
import { rgba, raw } from './press.js';
import { BEASTS } from './blocks.js';
import { hash } from './trees.js';

const WHITE = [250, 248, 242];
const c3 = (c) => [c[0] / 255, c[1] / 255, c[2] / 255];
// Four views to each ground, a quarter of the way round from one another. hz: horizon; land: how much of the far side is ground.
const FLAT = { hz: 0.6, zoom: 1, land: 0, range: 0, hills: 0, shore: 0, wood: 0, stacks: 0, gorge: 0, boats: 0, veil: 0.4 };
const VIEWS = {
  home: [
    { at: 0, hz: 0.545, zoom: 1.12, land: 1, wood: 1, veil: 0.8 },
    { at: 60, hz: 0.625, land: 0.97, hills: 0.7, veil: 0.7, peak: { tex: 'mount', x: 0.42, size: 1.85 } },
    { at: 120, land: 0.2, range: 1, hills: 1, shore: 1, boats: 1, peak: { tex: 'mount', x: 0.66, size: 1 } },
    { at: 180, hz: 0.48, zoom: 0.92, land: 0.5, range: 0.8, shore: 0.5, boats: 1, peak: { tex: 'mount', x: 0.24, size: 0.5 } },
  ],
  iso: [
    { at: 0, hz: 0.45, land: 0, stacks: 1, boats: 1, veil: 0.2 },
    { at: 60, hz: 0.52, zoom: 0.95, land: 0.34, stacks: 0.8, boats: 1, veil: 0.2, peak: { tex: 'mount', x: 0.7, size: 0.42 } },
    { at: 120, hz: 0.57, land: 0.62, hills: 0.9, range: 0.7, boats: 0.6 },
    { at: 180, hz: 0.49, land: 0.45, stacks: 0.6, range: 0.5, boats: 1, veil: 0.3 },
  ],
  kazan: [
    { at: 0, hz: 0.56, zoom: 1.05, land: 1, wood: 0.75, veil: 0.6, peak: { tex: 'cone', x: 0.76, size: 0.8 } },
    { at: 60, hz: 0.64, land: 1, veil: 0.35, peak: { tex: 'cone', x: 0.4, size: 1.8 } },
    { at: 120, hz: 0.6, land: 1, range: 0.8, veil: 0.35, peak: { tex: 'cone', x: 0.64, size: 1.15 } },
    { at: 180, hz: 0.55, zoom: 0.94, land: 0.25, shore: 0.6, range: 1, hills: 0.5, veil: 0.4, peak: { tex: 'cone', x: 0.26, size: 0.62 } },
  ],
  take: [
    { at: 0, hz: 0.6, zoom: 1.1, land: 1, gorge: 1, wood: 0.5, veil: 1 },
    { at: 60, hz: 0.56, land: 0.42, gorge: 1, boats: 0.4, veil: 0.9 },
    { at: 120, hz: 0.6, land: 0.3, gorge: 1, boats: 0.6, veil: 0.8 },
    { at: 180, hz: 0.52, zoom: 0.95, land: 0.8, gorge: 0.9, range: 0.8, veil: 1 },
  ],
};
// The view from a place: its nearest two, blended, with the seam under mist.
export function viewAt(world, cam) {
  const list = VIEWS[world], k = Math.floor((((cam % WORLD) + WORLD) % WORLD) / 60) % 4, a = { ...FLAT, ...list[k] }, b = { ...FLAT, ...list[(k + 1) % 4] }, u = smooth(0.34, 0.66, toward(a.at, cam) / 60), D = { u, seam: 4 * u * (1 - u), peaks: [] };
  for (const key in FLAT) D[key] = a[key] + (b[key] - a[key]) * u;
  for (const [v, w] of [[a, 1 - u], [b, u]]) if (v.peak && w > 0.02) D.peaks.push({ ...v.peak, a: smooth(0.45, 0.95, w), off: toward(v.at, cam) });
  return D;
}

export function createScenery(press, brush) {
  const { beast, mist, glow, stamp, quadXY, limb, sx, sy, sr } = brush;
  const flush = (sc, L, runs) => press.ink({ light: [1, 1, 1], dpr: L.dpr, time: sc.time }, runs);
  let summits = [];

  // Where sun or moon stands, worked out once for the sky, the water and the lit side of every tree.
  function lamp(sc, L) {
    const hr = sc.hour, day = hr < 0.6, up = day ? clamp01((hr + 0.03) / 0.6) : clamp01((hr - 0.6) / 0.38), night = Math.floor(sc.t / DAY), m = moonOf(sc.t), h = hash(night * 7 + (sc.seed | 0));
    const alt = Math.sin(Math.PI * up), x = day ? 0.16 + 0.2 * up + 0.1 * h : 0.16 + 0.5 * h + 0.2 * (up - 0.5), rad = day ? 0.05 : 0.056 + 0.018 * m, high = day ? 0.62 : 0.3 + 0.16 * h;
    return { day, x, y: Math.max(rad + 0.05, L.D.hz - 0.03 - alt * high), rad, show: (day ? 1 - smooth(0.35, 0.62, alt) : smooth(0.04, 0.24, alt) * (m > 0.02 ? 1 : 0)) * (1 - 0.92 * sc.wet), col: day ? [216, 62, 40] : [246, 238, 206], moon: day ? 0 : m, phase: day ? 1.5 : m > 0.97 ? 1.5 : (night % 8 + 8) % 8 < 4 ? m : -m };
  }

  function sky(sc, L) {
    const { W, H, dpr, D } = L, I = sc.inks, S = sc.sun, hr = sc.hour, hz = D.hz;
    press.sky({ top: c3(I.top), mid: c3(I.mid), low: c3(I.low), glow: c3(I.glow), sunCol: c3(S.col), sun: [S.x * W / H, S.y, S.rad, S.show], phase: S.phase, halo: S.day ? 0 : 0.35 + 0.65 * S.moon, hz, asp: W / H, stars: I.night * (1 - sc.wet) * (1.2 - 0.6 * S.moon), band: 0.75, seed: sc.seed });
    wonders(sc, L);
    const bars = Math.round(2 + 3 * sc.cloud);
    for (let i = 0; i < bars; i++) {
      const a = hash(i * 17 + 5 + (sc.seed | 0)), y = H * hz * (0.26 + 0.5 * ((i + a) / bars)), wdt = H * (0.18 + 0.26 * hash(i * 7 + 1)), per = W * 1.5 + wdt * 5, x = ((hash(i * 13 + 2) * per + sc.time * (1 + 2 * a) * dpr * (0.5 + sc.wind) - sc.cam * L.U * 0.05) % per + per) % per - wdt * 2.5;
      const warm = hr < 0.14 || hr > 0.9 || (hr > 0.4 && hr < 0.64), lit = !S.day ? 0.35 * S.moon * S.show : 0, col = mix(mix(I.low, I.glow, warm ? 0.2 + 0.3 * a : 0.1), [196, 208, 214], lit), al = (warm ? 0.85 : 0.6) * (1 - 0.5 * I.night), t = H * 0.011;
      for (let k = 0; k < 4; k++) { const q = hash(i * 41 + k * 7), hw = wdt * (0.45 + 0.75 * q) * (k === 1 ? 1.5 : 1); mist(x + (q - 0.5) * wdt * 1.6, y + (k - 1.5) * t * 1.55, hw, t * (0.8 + 0.5 * hash(i + k * 3)), col, al); }
    }
    flush(sc, L);
  }

  function land(sc, L) {
    const { W, H, dpr, D } = L, I = sc.inks, hz = H * D.hz, sheets = [], cam = sc.cam, light = I.light, spring = Math.max(0, 1 - Math.abs(sc.ph - 0.12) / 0.12) * (1 - I.night), hush = clamp01(0.8 * sc.wet + 0.45 * smooth(0.6, 1, sc.mist) + 0.3 * spring);
    const one = (s, extra) => press.sheet(s.tex, { box: s.box, map: s.map, dark: c3(s.dark), pale: c3(s.pale), foot: c3(s.foot), cap: c3(s.cap ?? I.white), light: s.light ?? [1, 1, 1], opt: s.opt, grain: s.grain ?? 0.7, fade: s.a, time: sc.time, ...extra });
    summits = [];
    const winter = sc.ph > 0.7 || sc.ph < 0.2 ? 1 : sc.ph < 0.35 ? 0.75 : sc.ph > 0.55 ? 0.85 : 0.45, red = sc.ph > 0.25 && sc.ph < 0.7 ? Math.max(0, 1 - Math.abs(sc.hour - 0.02) / 0.09) : 0;
    for (const q of D.peaks) {
      const cone = q.tex === 'cone', size = q.size, mw = Math.max(H * 1.5, W * 0.78) * size, mh = Math.min(H * (cone ? 0.42 : 0.37) * size, mw * 0.3, hz * 0.9), mx = W * q.x - q.off * L.U * 0.16 - mw * (cone ? 0.5 : 0.47), tall = mh / H;
      let dark = mix(I.mount, [172, 84, 62], cone ? 0 : red * 0.85); dark = mix(dark, I.mid, 0.12 * hush);
      const fire = cone ? clamp01((sc.erupt > 0 ? 0.95 : 0.12) + 0.25 * I.night) : 0;
      sheets.push({ tex: press.tex[q.tex], box: [mx, hz - mh, mw, mh], map: [1, 0, 1, 0], dark, pale: mix(dark, I.low, cone ? 0.36 : 0.28), foot: I.low, cap: cone ? [250, 116, 46] : I.white, opt: [cone ? fire : winter, 0.62 - 0.34 * hush, 0.75, 0], a: q.a * (1 - 0.72 * sc.wet), refl: 0.34 });
      summits.push({ x: mx + mw * (cone ? 0.5 : 0.47), y: hz - mh * (cone ? 0.9 : 0.93), size, tall, a: q.a, cone });
    }
    const strip = (name, y, hh, k, a, o) => { if (a < 0.02) return; const t = press.tex[name], wu = hh * t.w / t.h; sheets.push({ tex: t, box: [0, y - hh, W, hh], map: [W / wu, (cam * L.U * k) / wu + 0.3, 0, 0], a, ...o }); };
    const w = 1 - 0.5 * sc.wet;
    strip('range', hz + H * 0.004, H * 0.13, 0.06, D.range * w, { dark: mix(I.mount, I.mid, 0.3), pale: mix(I.mount, I.low, 0.6), foot: I.low, opt: [sc.ph > 0.7 || sc.ph < 0.14 ? 0.9 : 0, 0.45, 0.6, 0], refl: 0.2 });
    if (D.gorge > 0.02) { strip('gorge', hz + H * 0.01, H * 0.5, 0.05, D.gorge * 0.75 * w, { dark: mix(I.mount, I.mid, 0.45), pale: mix(I.mid, I.low, 0.5), foot: I.low, opt: [sc.snow * 0.8, 0.12, 0.5, 0], refl: 0 }); }
    strip('hills', hz + H * 0.006, H * 0.125, 0.14, D.hills, { dark: I.hill, pale: I.pale, foot: mix(I.low, I.pale, 0.2), opt: [sc.snow * 0.7, 0.66, 0.6, 0], refl: 0.26 });
    for (const s of sheets) one(s);
    clouds(sc, L, hush);
    if (D.gorge > 0.02) { mist(W * 0.5, hz - H * 0.14, W * 0.95, H * 0.07, I.low, 0.75 * D.gorge, 0); flush(sc, L); const t = press.tex.gorge, hh = H * 0.36, wu = hh * t.w / t.h; one({ tex: t, box: [0, hz - hh + H * 0.015, W, hh], map: [W / wu, cam * L.U * 0.13 / wu + 0.62, 0, 0], dark: mix(I.mount, I.hill, 0.6), pale: mix(I.hill, I.low, 0.4), foot: I.low, opt: [sc.snow, 0.35, 0.8, 0], a: D.gorge, refl: 0 }); }
    if (D.wood > 0.02) for (const [hh, k, d, at] of [[0.44, 0.1, 0.72, 0.2], [0.4, 0.19, 0.5, 0.65]]) {
      const t = press.tex.wood, wu = H * hh * t.w / t.h, base = L.world === 'kazan' ? [86, 78, 78] : [58, 92, 82], ink = mix(mix(base, [20, 36, 60], I.night * 0.8), I.low, d + 0.12 * sc.mist);
      one({ tex: t, box: [0, hz + H * (0.02 + 0.03 * k) - H * hh, W, H * hh], map: [W / wu, cam * L.U * k / wu + at, 0, 0], dark: mix(ink, base, 0.18 * (1 - I.night)), pale: ink, foot: I.low, opt: [sc.snow * 0.9, 0.42, 0.35, 0], a: D.wood });
      mist(W * 0.5, hz - H * 0.03, W * 0.95, H * 0.075, I.low, 0.6 * D.wood, 0); flush(sc, L);
    }
    mist(W * 0.5, hz - H * 0.012, W * 0.95, H * 0.036, I.low, 0.85 * (0.45 + 0.55 * sc.mist), 0); flush(sc, L);

    const S = sc.sun, open = L.world === 'iso', wh = H * (open ? 1.01 - D.hz : L.rows[1].y - D.hz + 0.09);
    press.water({ box: [0, hz, W, wh], far: c3(I.far), near: c3(I.near), glow: c3(S.day ? mix(S.col, I.glow, 0.5) : [226, 224, 200]), sun: [S.x * W / H, S.y, S.rad * 1.1, S.show * (S.day ? 1 : 0.35 + 0.65 * S.moon)], time: sc.time, cam: cam * L.U * 0.3, wind: sc.wind });
    if (D.land < 0.9) for (const s of sheets) if (s.refl) { const [x, , bw, bh] = s.box; one(s, { box: [x, hz, bw, bh * 0.8], opt: [s.opt[0], 0.7, 0, s.refl], grain: 0.5 }); }
    if (D.shore > 0.02) {
      const dark = mix(mix([40, 66, 60], I.hill, 0.35), I.low, 0.12 + 0.2 * sc.mist), sh = H * 0.082, t = press.tex.shore, sw = sh * t.w / t.h, map = [W / sw, cam * L.U * 0.24 / sw + 0.1, 0, 0], s = { tex: t, map, dark, pale: mix([112, 136, 104], I.pale, 0.4), foot: dark, cap: WHITE, light, grain: 0.6, a: D.shore };
      one({ ...s, box: [0, hz - sh * 0.93, W, sh], opt: [smooth(0.05, 0.5, sc.snow) * 0.95, 2, 0.85, 0] }); one({ ...s, box: [0, hz + sh * 0.07, W, sh * 0.8], opt: [0, 2, 0, 0.42] });
      // lamps in the huts over there
      if (I.night > 0.1) for (const at of [380, 1240, 1290, 1345]) for (let n = -1; n < 4; n++) { const x = (at / 2048 + n - (map[1] % 1)) * sw; if (x < 0 || x > W) continue; const y = hz - sh * 0.09, k = I.night * D.shore; glow(x, y, H * 0.03, H * 0.022, [255, 178, 84], 0.7 * k); quadXY(x - H * 0.0022, y - H * 0.0035, x + H * 0.0022, y + H * 0.002, 5, rgba([255, 226, 150], k), 0, 0, raw(5, 0, 0, 0)); glow(x, hz + H * 0.02, H * 0.006, H * 0.03, [255, 178, 84], 0.5 * k); }
    }
    if (D.stacks > 0.02) { const t = press.tex.stacks, hh = H * 0.24, wu = hh * t.w / t.h, map = [W / wu, cam * L.U * 0.2 / wu + 0.36, 0, 0], y = hz + H * 0.035, k = mix([78, 74, 78], [20, 34, 58], I.night * 0.85), s = { tex: t, map, dark: mix(k, I.low, 0.12), pale: mix(mix([164, 148, 130], [54, 84, 120], I.night * 0.9), I.low, 0.15), foot: k, cap: mix([116, 142, 104], [90, 120, 150], I.night), grain: 0.6, a: D.stacks }; one({ ...s, box: [0, y - hh, W, hh], opt: [0.8, 0.985, 0.9, 0] }); one({ ...s, box: [0, y, W, hh * 0.6], opt: [0, 0.985, 0, 0.3] }); }
    flush(sc, L);
    void dpr;
  }

  // Hat clouds over the summit before rain, a sash of cloud across its middle at dawn and in the rains.
  function clouds(sc, L, hush) {
    const { W, H, D } = L, I = sc.inks, white = mix(mix(WHITE, I.low, 0.35), [92, 122, 160], I.night * 0.7);
    for (const q of summits) {
      const s = H * 0.1 * Math.sqrt(q.size);
      if (q.cone) plume(sc, L, q);
      else if (sc.hat > 0.05) for (let i = 0; i < 4; i++) mist(q.x + s * (0.12 * i - 0.1), q.y - s * (0.06 + 0.13 * i), s * (1.35 - 0.24 * i), s * 0.1, white, 0.92 * sc.hat * q.a);
      const sash = Math.max(smooth(0.55, 0.95, sc.mist), 0.8 * sc.wet) * q.a; if (sash > 0.03) for (let i = 0; i < 5; i++) { const h = hash(i * 9 + sc.seed), d = Math.sin(sc.time * 0.02 + i * 2) * 0.1; mist(q.x + (h - 0.5 + d) * q.size * H * 0.9, q.y + q.tall * H * (0.36 + 0.13 * i), H * q.size * (0.34 + 0.3 * h), H * 0.013 * (1 + 0.5 * h), white, 0.85 * sash); }
    }
    if (D.seam > 0.02) for (let i = 0; i < 6; i++) mist(W * (0.1 + 0.16 * i + 0.1 * hash(i)), H * D.hz * (0.56 + 0.075 * i), W * (0.3 + 0.2 * hash(i + 4)), H * 0.035, I.low, 0.8 * D.seam, 1);
    mist(W * 0.5, H * (D.hz - 0.07), W * 0.95, H * 0.085, I.low, 0.7 * D.veil * (0.35 + 0.65 * Math.max(hush, sc.mist)), 0); flush(sc, L);
  }

  function plume(sc, L, q) {
    const { H } = L, live = sc.erupt > 0 ? 1 : 0, n = live ? 22 : 9, I = sc.inks, S = H * 0.055 * Math.sqrt(q.size), shade = mix(live ? [70, 62, 68] : [196, 190, 188], [34, 40, 62], I.night * 0.75), pale = mix(live ? [136, 122, 120] : [232, 226, 220], live ? [220, 110, 60] : [92, 110, 140], I.night * 0.7);
    if (I.night > 0.1 || live) glow(q.x, q.y, S * (live ? 5 : 2), S * (live ? 4.4 : 1.6), [255, 96, 36], (live ? 0.75 : 0.35) * q.a * (0.35 + 0.65 * I.night));
    for (let i = n; i-- > 0;) { const u = (i / n + sc.time * (live ? 0.02 : 0.006)) % 1, h = hash(i * 7 + 3), s = S * (0.5 + (live ? 4.2 : 2) * u) * (0.8 + 0.4 * h), a = q.a * Math.min(1, u * 8) * (1 - smooth(0.6, 1, u)) * (live ? 0.95 : 0.7); beast('puff', i, q.x + (sc.wind * 2.2 + 0.5) * S * u * 3.4 + (h - 0.5) * S * u * 2, q.y + s * 0.4 - S * u * (live ? 9 : 4.2), s * 1.7, h > 0.5, rgba(shade, a), rgba(pale, 0.5), 0, 0.2); }
    if (live) for (let i = 0; i < 26; i++) { const h = hash(i * 3 + 11), u = (sc.time * (0.35 + 0.3 * h) + h * 7) % 1, a = (hash(i * 5) - 0.5) * 2.4, x = q.x + a * S * 2.6 * u, y = q.y - S * (3.6 * h + 1.6) * (u * 2.4 - 2.4 * u * u * 1.15); beast('ember', 0, x, y, S * 0.16, 0, rgba([255, 150, 60], (1 - u) * q.a), 0, rgba([255, 226, 140], 1), 0, 1, 1); }
  }

  function wonders(sc, L) {
    const { W, H } = L, D = L.D, k = sc.wonder ?? {};
    if (k.comet && sc.inks.night > 0.1) {
      const x = W * 0.72, y = H * D.hz * 0.34, a = sc.inks.night * (1 - sc.wet), l = H * 0.36;
      for (let i = 0; i < 9; i++) { const b = -2.56 + (i - 4) * 0.045, n = 6; for (let z = 0; z < n; z++) { const u = z / (n - 1); sx[z] = x + Math.cos(b + 0.16 * u) * -l * u * (0.7 + 0.3 * hash(i)); sy[z] = y + Math.sin(b + 0.16 * u) * l * u * (0.7 + 0.3 * hash(i)); sr[z] = Math.max(0.5, H * 0.0034 * (1 - u * 0.75)); } limb(n, 3, rgba([214, 226, 232], a * (0.5 - 0.08 * Math.abs(i - 4))), rgba([246, 242, 220], 0.2), 0, raw(2, 0, 0, 3), H); }
      glow(x, y, H * 0.07, H * 0.07, [226, 232, 214], 0.9 * a); quadXY(x - H * 0.008, y - H * 0.008, x + H * 0.008, y + H * 0.008, 5, rgba([252, 248, 226], a), 0, 0, raw(5, 0, 0, 0));
    }
    if (k.bow > 0.01) quadXY(W * 0.5 - H * 0.62, H * D.hz - H * 0.5, W * 0.5 + H * 0.62, H * D.hz + H * 0.54, 7, rgba([255, 255, 255], 0.62 * k.bow), 0, 0, raw(7, 0, 0, 0));
    if (sc.flash > 0.02 && sc.boltAt !== undefined) {
      const x = sc.boltAt; for (let z = 0; z < 9; z++) { sx[z] = x + (z === 8 ? 0 : (hash(z * 5 + (sc.boltSeed | 0)) - 0.5) * H * 0.09); sy[z] = H * 0.7 * z / 8; sr[z] = H * 0.0028 * (1.4 - z / 9); } limb(9, 1, rgba([255, 250, 226], Math.min(1, sc.flash * 1.6)), rgba([255, 250, 226], 0), 0, raw(2, 0, 0, 3), H); glow(x, H * 0.35, H * 0.2, H * 0.5, [226, 230, 255], 0.6 * sc.flash);
    }
  }

  const crane = (sc, x, y, s, dir) => beast('crane', [0, 1, 2, 1][Math.floor(sc.time * 2.6 + x * 0.001) % 4], x, y, s, dir < 0, rgba(mix([236, 234, 226], [128, 152, 186], sc.inks.night * 0.8)), rgba(mix([253, 251, 245], [160, 182, 210], sc.inks.night * 0.8)), rgba([206, 44, 36], 1), 1);
  function birds(sc, L) {
    const { W, H, dpr } = L, slot = Math.floor(sc.time / 70 + sc.seed), u = (sc.time / 70 + sc.seed) % 1, k = hash(slot * 13 + 1), ink = rgba(sc.inks.ink); if (sc.wet > 0.5 || !sc.birds) return;
    if (L.world === 'iso') { for (let i = 0; i < 7; i++) { const h = hash(i * 7), x = W * ((h * 3 + sc.time * (0.008 + 0.006 * h)) % 1.2 - 0.1), y = H * (0.2 + 0.24 * hash(i * 3) + 0.02 * Math.sin(sc.time * 0.5 + i)); beast('gull', Math.floor(sc.time * 1.6 + i) % 3 === 0 ? 1 : 0, x, y, H * 0.03 * (0.7 + 0.6 * h), h > 0.5, ink, rgba([252, 250, 244]), 0, 1, 0, 0, Math.sin(sc.time * 0.3 + i) * 0.2); } return; }
    if (sc.ph > 0.45 && sc.ph < 0.8 && k < 0.75) for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, j = Math.ceil(i / 2); beast('goose', Math.floor(sc.time * 3 + i * 0.7), W * (1.15 - u * 1.5) + j * H * 0.028, H * (0.2 + 0.08 * k) + side * j * H * 0.011 + j * H * 0.006 + 3 * dpr * Math.sin(sc.time + i), H * 0.026, 1, ink, ink); }
    else if (k < 0.5) for (let i = 0; i < 2 + (slot % 2); i++) crane(sc, W * (-0.15 + u * 1.45) - i * H * 0.07, H * (0.24 + 0.05 * i + 0.04 * Math.sin(u * 7 + i)), H * 0.075, 1);
  }

  function boats(sc, L) {
    const { W, H, D } = L, I = sc.inks, per = W * 1.6 + H * 0.4; if (D.boats < 0.05) return;
    for (let i = 0; i < 4; i++) {
      const k = hash(i * 11 + 3 + (sc.seed | 0)), depth = (0.012 + 0.05 * k) * (1.2 - D.hz) * 2, s = H * (0.028 + depth * 0.62), dir = k > 0.5 ? 1 : -1, x = (((k * 0.2 + i * 0.27) * per + dir * sc.time * (0.9 + k) * L.dpr * 1.6 - sc.cam * L.U * (0.26 + depth)) % per + per) % per - H * 0.2, y = H * (D.hz + depth) + Math.sin(sc.time * 0.8 + i) * 0.7 * L.dpr, a = Math.min(1, D.boats * 1.6 - i * 0.12), n = I.night;
      const col = mix(mix([242, 236, 220], I.low, 0.25), [96, 126, 164], n * 0.75), dark = mix(mix([66, 58, 58], I.low, 0.15), [14, 24, 48], n * 0.8);
      if (i < 2) { beast('sail', 0, x, y, s * 1.5, dir < 0, rgba(col, a), rgba(col), 0, 0.9); stamp(1, BEASTS.sail[0], x, y + s * 0.62, dir * s * 0.88, -s * 0.72, 0, rgba(col, 0.2 * a), rgba(col, 0), 0, raw(1, 0.1, 0, 0)); }
      else {
        // night boats fish by firelight
        beast('boat', 0, x, y + H * 0.012, s * 1.25, dir < 0, rgba(dark, a), rgba(mix([196, 176, 140], dark, n * 0.6)), rgba([216, 190, 130], 1));
        if (n > 0.1) { const fx = x + dir * s * 0.62, f = 0.85 + 0.15 * Math.sin(sc.time * 9 + i); glow(fx, y - s * 0.12, s * 1.7 * f, s * 1.2 * f, [255, 146, 60], 0.85 * n * a); beast('flame', 0, fx, y - s * 0.05, s * 0.4 * f, 0, rgba([232, 96, 40], n * a), rgba([252, 178, 74]), rgba([255, 240, 180], 1), 0, 1, 1); glow(fx, y + s * 0.8, s * 0.3, s * 1.1, [255, 146, 60], 0.75 * n * a); }
      }
    }
  }
  // Rows of open sea: short white crests, more of them as the wind gets up.
  function swell(sc, L) {
    const { W, H, D } = L, foam = mix(WHITE, [120, 156, 196], sc.inks.night * 0.8), n = Math.round(40 + 90 * clamp01(Math.abs(sc.wind) * 0.6 + sc.surge));
    for (let i = 0; i < n; i++) { const h = hash(i * 3 + 1), h2 = hash(i * 5 + 2), u = h * h, y = H * (D.hz + 0.02 + (0.93 - D.hz) * u), per = W * 1.3, x = ((h2 * per * 5 + sc.time * (4 + 20 * u) * L.dpr - sc.cam * L.U * (0.3 + 0.6 * u)) % per + per) % per - W * 0.15, w = H * (0.006 + 0.04 * u) * (0.6 + 0.8 * hash(i)), a = 0.5 + 0.5 * Math.sin(sc.time * 0.9 + i * 2.1); if (a > 0.25) { for (let z = 0; z < 5; z++) { const t = z / 2 - 1; sx[z] = x + t * w; sy[z] = y - (1 - t * t) * w * 0.16; sr[z] = Math.max(0.5, (1 - Math.abs(t)) * w * 0.07 + 0.4); } limb(5, 2, rgba(foam, a * 0.8), rgba(foam, 0.2), 0, raw(2, 0, 0, 3), w); } }
  }
  const afloat = (sc, L) => { boats(sc, L); if (L.world === 'iso') swell(sc, L); };
  return { lamp, sky, land, afloat, birds, crane, flush };
}
