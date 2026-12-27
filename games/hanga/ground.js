// The ground: banks, what grows low on them, beach, lava, bamboo, and what lies about.
import { WORLD, YEAR, CELLS, G, rise, leafFall, toward } from './sim.js';
import { rgba, raw } from './press.js';
import { STAMPS } from './blocks.js';
import { leafInks, groundInks, mix, smooth, clamp01 } from './inks.js';
import { hash } from './trees.js';

const WHITE = [250, 248, 242];
const BARE = { home: [[150, 128, 96], [196, 176, 138]], iso: [[196, 180, 146], [232, 220, 190]], kazan: [[72, 64, 68], [122, 110, 106]], take: [[104, 92, 66], [160, 146, 104]] };
const SEA = 3;                   // where on a coast the water comes right in
const RELIEF = { home: 0.026, iso: 0.022, kazan: 0.042, take: 0.036 };
export const soft = (f, wx) => { const q = (((wx % WORLD) + WORLD) % WORLD) / (WORLD / CELLS) - 0.5, i = Math.floor(q), t = q - i; return f[(i + CELLS) % CELLS] * (1 - t) + f[(i + 1) % CELLS] * t; };
const wide = (f, wx) => (soft(f, wx - 6) + 2 * soft(f, wx - 3) + 3 * soft(f, wx) + 2 * soft(f, wx + 3) + soft(f, wx + 6)) / 9;
export const across = (L, cam, r, wx) => L.W * 0.5 + toward(cam, wx) * L.U * L.rows[r].s;
// The first and last of the places `every` paces apart that show on ground drawn `s` large: the same ones in a scene and in the same scene a moment on.
const span = ({ from }, L, s, every, spare) => { const half = L.W * 0.5 / (from.U * s) + spare; return [Math.floor((from.cam - half) / every), Math.ceil((from.cam + half) / every)]; };
// The bay opens wider the further off the bank.
export const beach = (world, wx, r = 3) => (world === 'iso' ? 1 - smooth(...[[0, 1], [10, 40], [8, 30], [5, 24]][r], Math.abs(toward(SEA, wx))) : 0);

export function groundY(L, land, r, wx) {
  const a = (wx / WORLD) * Math.PI * 2, dip = r === 3 ? beach(L.world, wx, r) : 0;
  return L.H * (L.rows[r].y - rise(land, wx) * RELIEF[L.world] * (1 - dip) - 0.007 * Math.sin(a * (7 + r) + r * 2.1) - 0.0024 * Math.sin(a * 23 + r * 4) + dip * 0.045);
}

// The two farther banks end in a headland on each side of the bay. `edge` is where the turf stops, `out` how far the rock
// goes on from there, both from the middle of the bay; `shore` how fast the waterline comes round towards the viewer.
const CAPE = { 1: { edge: [27, 32], out: [7, 11], shore: [0.3, 34, 1.4] }, 2: { edge: [20, 24], out: [6, 9], shore: [0.2, 16, 1.3] } };
const capes = new Map();
function cape(land, r, side) {
  const id = (Math.round(land[0] * 1e4) * 4 + r * 2 + (side > 0 ? 1 : 0)) | 0; let c = capes.get(id); if (c) return c;
  const h = (k) => hash(id * 61 + k), { edge, out, shore } = CAPE[r], e = edge[0] + (edge[1] - edge[0]) * h(1), t = out[0] + (out[1] - out[0]) * h(2), n = h(3) > 0.5 ? 4 : 3, cols = [[0, 0]];
  // up by risers and ledges to the crag, then back down to the turf
  let o = t * 0.05, up = 0.06; cols.push([o, up]);
  for (let i = 0; i < n; i++) {
    o += t * (0.02 + 0.06 * h(10 + i)); up += (1.06 - up) / (n - i) * (0.75 + 0.5 * h(20 + i)); cols.push([o, up]);
    const lie = (t - o) / (n - i) * (0.6 + 0.6 * h(30 + i)); cols.push([o + lie * 0.45, up + 0.05 * h(35 + i)]); o += lie; up += 0.07 * h(40 + i) - 0.03; cols.push([o, up]);
  }
  cols.push([o + 0.7, up + 0.05 + 0.12 * h(4)], [o + 1.7, up + 0.1 * h(5)], [o + 2.6, up - 0.02]); const crag = cols.length; o += 3.4;
  // where the turf breaks off: `fall` goes from 1 at the crag to 0, by ledges
  for (let k = 0, from = o, fall = 1; o < shore[1]; k++) { cols.push([o, null, fall]); o += 0.25 + 0.3 * h(90 + k); fall = Math.max(0, 1 - (o + 0.9 - from) / 9) ** 1.2 + 0.05 * h(70 + k); cols.push([o, null, fall]); o += 0.7 + 1.3 * h(50 + k) + 0.08 * k; }
  if (capes.size > 60) capes.clear(); capes.set(id, (c = { id, h, side, e, t, tip: e - t, cols, crag, shore })); return c;
}
export const footOf = (L, r) => L.H * (L.rows[r].y + (L.rows[r + 1].y - L.rows[r].y) * 0.72);
const shoreY = (L, r, c, o) => footOf(L, r) + L.H * c.shore[0] * (Math.max(0, o) / c.shore[1]) ** c.shore[2];
// Whether a point of the picture lies on dry land.
export function dry(L, land, cam, x, y) {
  for (let r = 1; r < 4; r++) {
    const wx = cam + (x - L.W * 0.5) / (L.U * L.rows[r].s), d = toward(SEA, wx); if (y < groundY(L, land, r, wx)) continue;
    if (r === 3 || L.world !== 'iso') return true;
    const c = cape(land, r, Math.sign(d) || 1), o = Math.abs(d) - c.tip; if (o > c.t * 0.5 && y < shoreY(L, r, c, o)) return true;
  }
  return false;
}

export function createGround(brush) {
  const { put, stamp, beast, quad, mist, glow, limb, sx, sy, sr } = brush;

  // Land across the water: a cape, or an unbroken plain when `land` is near 1.
  function far(sc, L) {
    const { W, H, dpr } = L, row = L.rows[0], S = L.U * row.s, D = L.D; if (D.land < 0.04) return;
    const [gd, gl] = groundInks(sc.ph, sc.snow), a = rgba(sc.dye(mix(gd, [52, 84, 66], 0.45), 0)), b = rgba(sc.dye(mix(gl, [120, 146, 104], 0.4), 0), 0.75), cap = rgba(sc.dye(WHITE, 0, 0, 0.6), smooth(0.03, 0.4, sc.snow) * 0.7), step = W / 90; let px = 0, py = 0, pb = 0, was = 0;
    for (let x = -step; x <= W + step; x += step) {
      const wx = sc.cam + (x - W * 0.5) / S, h = coast(L, sc.land, wx), base = H * row.y, y = base - Math.min(1, h) * H * 0.02 - H * 0.004 * Math.sin(wx * 0.19), low = base + Math.max(0, h) ** 0.5 * H * 0.008 + smooth(0.72, 1, D.land) * H * (L.rows[1].y - row.y + 0.04);
      // where there is water a piece has no height
      if (x >= 0) { const o = quad(); if (o < 0) return; const m = raw(3, 0.3, 0, 120), k = was > 0 && h > 0 ? 1 : 0; put(o, 0, px, pb + (py - 1.5 - pb) * k, px, -1.5, a, b, cap, m); put(o, 1, x, low + (y - 1.5 - low) * k, x, -1.5, a, b, cap, m); put(o, 2, px, pb, px, pb - py, a, b, cap, m); put(o, 3, x, low, x, low - y, a, b, cap, m); }
      px = x; py = y; pb = low; was = h;
    }
    void dpr;
  }
  const coast = (L, land, wx) => { const a = (wx / WORLD) * Math.PI * 2; return L.D.land * 2.6 - 1.15 + 0.62 * Math.sin(a * 2 + land[1]) + 0.36 * Math.sin(a * 5 + land[2]) + 0.12 * Math.sin(a * 13); };
  const farY = (L, land, wx) => { const h = coast(L, land, wx); return h < 0.12 ? null : L.H * L.rows[0].y - Math.min(1, h) * L.H * 0.02 - L.H * 0.004 * Math.sin(wx * 0.19) + L.H * 0.003; };

  function bank(sc, L, r) {
    const { W, H, dpr, world } = L, S = L.U * L.rows[r].s, turf = { kazan: [[88, 78, 74], 0.34], take: [[74, 98, 54], 0.4] }[world], step = Math.max(6 * dpr, W / 150), bottom = r < 3 && world !== 'iso' ? H * (L.rows[r + 1].y + (world === 'home' ? 0.05 : 0.075)) : H + 4, [gd, gl] = groundInks(sc.ph, sc.snow), bare = BARE[world], snow = smooth(0.03, 0.4, sc.snow), dry = sc.ph > 0.5 ? 1 : 0.5, snowInk = sc.dye(WHITE, r, 0, 0.6);
    let pc0, pc1, pe0, pe1, pcap, py, px, pb, off = true;
    const open = world === 'iso' && r < 3 ? [cape(sc.land, r, -1), cape(sc.land, r, 1)] : null, mid = across(L, sc.cam, r, SEA), xl = open ? mid - open[0].e * S : 0, xr = open ? mid + open[1].e * S : 0, gone = across(L, sc.from.cam, r, SEA) - mid;
    for (let at = -step, x; at <= W + step; at += step) {
      x = at; if (open && at > xl + gone && at < xr + gone) { if (off) { if (at + step < xr + gone) continue; x = xr; } else x = xl; }
      const wx = sc.cam + (x - W * 0.5) / S, low = open ? Math.min(bottom, shoreY(L, r, open[x < mid ? 0 : 1], Math.abs(x - mid) / S - open[x < mid ? 0 : 1].tip) - H * 0.006) : bottom, y = Math.min(low, groundY(L, sc.land, r, wx)), sand = world === 'iso' && r === 3 ? 1 - smooth(12, 26, Math.abs(toward(SEA, wx)) + 3 * Math.sin(wx * 0.7)) : 0;
      const poor = Math.max(sand, sc.soil ? 1 - smooth(world === 'kazan' ? 0.12 : 0.05, world === 'kazan' ? 0.7 : 0.26, wide(sc.soil, wx)) : 0) * (1 - snow), sco = sc.scorch ? wide(sc.scorch, wx) ** 2 * (1 - snow) : 0, lit = (sc.litter ? clamp01(soft(sc.litter, wx) * 0.5 - 0.1) * dry : 0) * (1 - snow) * (1 - sand), dim = sc.floor ? 1 - wide(sc.floor, wx) : 0.4;
      let a = mix(mix(gd, bare[0], poor * 0.85), [142, 100, 56], lit * 0.62), b = mix(mix(gl, bare[1], poor * 0.85), [186, 146, 88], lit * 0.55); if (turf) { a = mix(a, turf[0], turf[1] * (1 - snow)); b = mix(b, turf[0].map((v) => v * 1.6), turf[1] * (1 - snow)); } a = mix(a, [30, 52, 44], dim * 0.4 * (1 - snow * 0.7)); b = mix(b, [70, 96, 62], dim * 0.42 * (1 - snow * 0.7));
      const lamp = sc.lampAt(x, y, r), e0 = rgba(sc.dye(a, r, lamp * 0.5)), e1 = rgba(sc.dye(b, r, lamp * 0.5), 0.75); a = sc.dye(mix(a, [60, 50, 46], sco * 0.8), r, lamp); b = sc.dye(mix(b, [60, 50, 46], sco * 0.7), r, lamp);
      const c0 = rgba(a), c1 = rgba(b, 0.75), cap = rgba(snowInk, snow * 0.8 * (1 - L.rows[r].haze * 0.6)), shift = sc.cam * S;
      if (!off) { const o = quad(); if (o < 0) return; const m = raw(3, L.rows[r].line, 0, 255 * (1 - L.rows[r].haze)), X0 = px; put(o, 0, X0, py - 1.5, X0 + shift, -1.5, pc0, pc1, pcap, m); put(o, 1, x, y - 1.5, x + shift, -1.5, c0, c1, cap, m); put(o, 2, X0, pb, X0 + shift, pb - py, pe0, pe1, pcap, m); put(o, 3, x, low, x + shift, low - y, e0, e1, cap, m); }
      pc0 = c0; pc1 = c1; pe0 = e0; pe1 = e1; pcap = cap; py = y; px = x; pb = low; off = open && x === xl;
    }
  }
  // What lies and grows on it.
  function cover(sc, L, r) { if (sc.lava) flows(sc, L, r); growth(sc, L, r, ...groundInks(sc.ph, sc.snow), smooth(0.03, 0.4, sc.snow)); }

  // The headlands of a bank: f for the one on each side of the bay, with its outline worked out.
  const gx = [], top = [], foot = [];
  const headlands = (f) => (sc, L, r) => {
    if (L.world === 'iso' && r < 3) for (const side of [-1, 1]) {
      const { W, H } = L, S = L.U * L.rows[r].s, c = cape(sc.land, r, side), { h, t, cols, crag } = c, base = footOf(L, r), mid = across(L, sc.cam, r, SEA), at = (o) => mid + side * (c.tip + o) * S, turf = (o) => groundY(L, sc.land, r, SEA + side * (c.tip + o)), high = base - turf(t);
      if (Math.max(at(0), at(CAPE[r].shore[1])) < -S * 4 || Math.min(at(0), at(CAPE[r].shore[1])) > W + S * 4) continue;
      const back = turf(cols[crag][0]);
      cols.forEach(([o, up, fall], k) => {
        gx[k] = at(o); foot[k] = shoreY(L, r, c, o) + H * 0.017 * h(100 + k) * Math.min(1, k / 2);
        top[k] = up !== null ? base - high * up : Math.max(back, foot[k] - high * (0.2 + 0.16 * h(150 + k)) - (foot[k] - back) * 0.72 * fall);
      });
      f(sc, L, r, c, cols.length, S, base, at);
    }
  };
  // Broken rock in planes of light and shade, cut round with ink.
  const rocks = headlands((sc, L, r, c, n, S) => {
    const { dpr } = L, line = L.rows[r].line, { h, side, t, cols, crag } = c, [gd, gl] = groundInks(sc.ph, sc.snow), snow = smooth(0.03, 0.4, sc.snow);
    // planes: one side of a crooked ridge faces the light, the other does not
    const ROWS = 4, [tones, dusted] = [0, snow * 0.7].map((u) => [[70, 66, 72], [98, 90, 92], [146, 132, 116], [178, 162, 138]].map((q) => rgba(sc.dye(mix(q, WHITE, u), r, 0, 0.7)))), wet = rgba(sc.dye([52, 54, 62], r, 0, 0.5)), white = rgba(sc.dye(WHITE, r, 0, 0.6), snow), m = raw(3, 0, 0, 0), ridge = t * (0.7 + 0.5 * h(6)), ink = rgba(sc.dye([30, 28, 36], r)), ruled = raw(2, line, 0, 4);
    const vy = (k, j) => { const v = j / ROWS; return top[k] + (foot[k] - top[k]) * (j && j < ROWS ? v + 0.16 * (h(300 + k * 5 + j) - 0.5) : v); };
    const vx = (k, j) => (j && j < ROWS && k && k < n - 1 ? gx[k] + (h(420 + k * 5 + j) - 0.5) * 0.9 * (h(420 + k * 5 + j) > 0.5 ? gx[k + 1] - gx[k] : gx[k] - gx[k - 1]) : gx[k]);
    const tone = (k, j) => { if (j < 0 || k < 0 || k > n - 2) return -1; const o = (cols[k][0] + cols[k + 1][0]) / 2, q = h(500 + k * 7 + j), sun = (o + (j - 1.5) * t * 0.1 + (q - 0.5) * 2.2 > ridge) === (side < 0); return Math.max(0, Math.min(3, (sun ? 3 : side > 0 && o > ridge + 5 ? 1 : 0) + (q > 0.82 ? (sun ? -1 : 1) : 0) - (j === ROWS - 1 && sun ? 1 : 0))); };
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < ROWS; j++) {
      const o = quad(); if (o < 0) return; const c0 = tones[tone(k, j)], last = j === ROWS - 1 ? wet : c0, lid = j ? c0 : dusted[tone(k, j)], d = 60 * dpr;
      for (let q = 0; q < 4; q++) { const a = k + (q & 1), b = j + (q >> 1), ink = q > 1 ? last : lid, x = vx(a, b); put(o, q, x, vy(a, b), x, d, ink, ink, 0, m); }
    }
    const cut = (a, b, x1, y1, w = 0.05) => { sx[0] = a; sy[0] = b; sr[0] = Math.max(0.5 * dpr, S * w); sx[1] = x1; sy[1] = y1; sr[1] = Math.max(0.35 * dpr, S * w * 0.5); limb(2, 1, ink, ink, 0, ruled, S); };
    // the knife follows where a lit plane meets a dark one, and opens the joints
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < ROWS; j++) {
      const a = Math.abs(tone(k, j) - tone(k - 1, j)), b = Math.abs(tone(k, j) - tone(k, j - 1));
      if (k && (a > 1 || (a && Math.min(cols[k + 1][0] - cols[k][0], cols[k][0] - cols[k - 1][0]) > 0.7))) cut(vx(k, j), vy(k, j), vx(k, j + 1), vy(k, j + 1), a > 1 ? 0.045 : 0.02);
      if (j && b) cut(vx(k, j), vy(k, j), vx(k + 1, j), vy(k + 1, j), b > 1 ? 0.035 : 0.02);
    }
    for (let i = 0; i < 4 + t * 1.2; i++) {
      const k = Math.floor(h(700 + i) ** 1.3 * (n - 3)), v = 0.1 + 0.6 * h(740 + i), x = gx[k] + (gx[k + 1] - gx[k]) * h(760 + i), y = top[k] + (foot[k] - top[k]) * v, s = S * (0.5 + 0.7 * h(780 + i)), room = foot[k] - y; if (room < s) continue;
      sx[0] = x; sy[0] = y; sr[0] = Math.max(0.5 * dpr, S * 0.06); sx[1] = x - side * s * 0.6; sy[1] = y + s * 0.3; sr[1] = sr[0]; sx[2] = x - side * s * 0.5; sy[2] = y + Math.min(room * 0.8, s * 1.5); sr[2] = 0.35 * dpr; limb(3, 1, ink, ink, 0, ruled, S);
    }
    if (snow > 0.05) { for (let k = 0; k < crag; k++) { sx[k] = gx[k]; sy[k] = top[k] + S * 0.2; sr[k] = S * (0.14 + 0.2 * h(820 + k)); } limb(crag, 1, white, white, 0, raw(2, 0, 0, 4), S); }
    for (let k = 0; k < n; k++) { sx[k] = gx[k]; sy[k] = top[k]; sr[k] = Math.max(0.5 * dpr, S * (k < crag ? 0.09 : 0.055) * (0.7 + 0.6 * h(840 + k))); } limb(n, 1, ink, ink, 0, ruled, S);
    // turf hangs over the edge
    const g0 = rgba(sc.dye(mix(gd, [36, 62, 46], 0.4), r)), g1 = rgba(sc.dye(mix(gl, [124, 150, 84], 0.4), r), 0.6);
    for (let k = crag - 2; k < n; k++) { const s = S * (0.5 + 0.4 * h(860 + k)); stamp(0, STAMPS.grass[k % STAMPS.grass.length], gx[k], top[k] - s * 0.5, h(880 + k) > 0.5 ? s : -s, s, sc.wind * 0.12, g0, g1, snow > 0.05 ? sc.cap(r) : 0, raw(0, line * 0.8, 0, 0)); }
  });
  // Foam along the foot, and boulders standing off the point.
  const wash = headlands((sc, L, r, c, n, S, base, at) => {
    const { H, dpr } = L, { h, side } = c, foam = sc.dye(WHITE, r, 0, 0.72), rough = clamp01(0.25 + Math.abs(sc.wind) * 0.5 + sc.surge), T = sc.time, a0 = rgba(sc.dye([92, 88, 92], r, 0, 0.3)), a1 = rgba(sc.dye([170, 156, 136], r, 0, 0.3), 0.7), ring = raw(2, 0, 0, 3);
    mist(at(2), base + S * 0.5, S * 5, S * 0.9, sc.dye([16, 52, 84], r), 0.4, 0);
    const lap = (up, wide, a, k0) => { let m = 0; sx[m] = gx[0] - side * S * (0.9 + up); sy[m] = base + S * up * 0.6; sr[m++] = 0.4 * dpr; for (let k = 0; k < n; k++) { const b = Math.sin(T * 0.7 + k * 1.3 + k0); sx[m] = gx[k] - side * S * up * 0.5; sy[m] = foot[k] + S * (up + 0.07 * b); sr[m++] = Math.max(0.35 * dpr, S * wide * (0.25 + 1.1 * h(900 + k + k0) + 0.25 * b)); } limb(m, 2, rgba(foam, a), rgba(foam, 0.3), 0, ring, S); };
    lap(0.02, 0.16, 0.95, 0); lap(0.55 + 0.12 * Math.sin(T * 0.45), 0.06, 0.6, 40);
    for (let i = 0; i < 3 + 2 * h(7); i++) {
      const o = -4.5 * h(920 + i) + (i > 2 ? 2.5 : -0.4), x = at(o), y = base + H * (0.002 + 0.02 * h(930 + i)), s = S * (0.45 + 0.8 * h(940 + i));
      stamp(0, STAMPS.stone[i % 4], x, y - s * 0.55, h(950 + i) > 0.5 ? s : -s, s, 0, a0, a1, sc.snow > 0.05 ? sc.cap(r) : 0, raw(0, L.rows[r].line, 0, 0));
      for (let z = 0; z < 5; z++) { const q = z / 2 - 1; sx[z] = x + q * s * 1.25; sy[z] = y + s * (0.12 + 0.12 * (1 - q * q)) + S * 0.04 * Math.sin(T * 0.8 + i + z); sr[z] = Math.max(0.35 * dpr, (1 - Math.abs(q) * 0.8) * S * 0.13); } limb(5, 2, rgba(foam, 0.95), rgba(foam, 0.3), 0, ring, S);
    }
    // spray, when a swell is running
    const burst = Math.max(0, Math.sin(T * 0.6 + side + r * 2)) ** 6 * rough; if (burst > 0.05) for (let i = 0; i < 6; i++) beast('puff', i, at(0.2 + 0.9 * h(960 + i)), base - S * (0.2 + 2.4 * h(970 + i)) * burst, S * (0.8 + 0.9 * h(980 + i)), i & 1, rgba(foam, 0.75 * burst), rgba(foam, 0.5), 0, 0.15);
  });

  // Lava: a glowing tongue under slabs that close over it as it cools.
  function flows(sc, L, r) {
    const S = L.U * L.rows[r].s, cw = WORLD / CELLS, deep = (r < 3 ? L.rows[r + 1].y - L.rows[r].y : 0.095) * L.H, [i0, i1] = span(sc, L, L.rows[r].s, cw, 4), at = (i) => sc.lava[((i % CELLS) + CELLS) % CELLS], line = L.rows[r].line;
    for (let i = i0; i <= i1; i++) {
      if (at(i) < 0.03) continue; let j = i; while (j < i1 && at(j + 1) >= 0.03) j++;
      const m = j - i + 1, hot = smooth(0.3, 0.95, at((i + j) >> 1)), wide = deep * (0.2 + 0.2 * Math.min(1, m / 9)), y = (wx) => groundY(L, sc.land, r, wx) + deep * 0.06 + wide, beat = 0.5 + 0.5 * Math.sin(sc.time * 0.8 + i), fire = mix([224, 62, 26], [250, 128, 44], 0.4 + 0.4 * beat), taper = (c) => Math.sqrt(clamp01((c - i + 0.6) / 2.4) * clamp01((j - c + 0.6) / 2.4));
      if (hot > 0.05) glow(L.W * 0.5 + ((i + j + 1) / 2 * cw - sc.cam) * S, y((i + j) / 2 * cw), m * cw * S * 0.6 + S * 4, deep * 1.2, [255, 96, 36], (0.1 + 0.35 * sc.inks.night) * hot);
      for (let from = i; from <= j; from += 40) { const to = Math.min(j, from + 40), n = Math.max(3, Math.min(60, to - from + 2)); for (let z = 0; z < n; z++) { const c = from - 0.3 + (to - from + 0.6) * z / (n - 1), wx = (c + 0.5) * cw; sx[z] = L.W * 0.5 + (wx - sc.cam) * S; sy[z] = y(wx); sr[z] = Math.max(0.6, wide * taper(c) * (0.92 + 0.12 * Math.sin(wx * 0.8))); } limb(n, 3, rgba(mix(sc.dye([66, 56, 60], r), fire, hot)), rgba(mix(sc.dye([104, 92, 92], r), [255, 190, 84], hot), 0.2), 0, raw(2, line * (1 - hot * 0.7), 0, 1), S); }
      const slab = rgba(mix(sc.dye([44, 38, 44], r), [70, 26, 28], hot * 0.6)), top = rgba(mix(sc.dye([104, 92, 94], r), [150, 62, 48], hot * 0.6), 0.6);
      for (let row = 0; row < 4; row++) for (let c = i; c <= j; c++) for (let k = 0; k < 2; k++) { const q = c * 29 + row * 7 + k * 3 + r * 101, h = hash(q), h2 = hash(q + 1), t = taper(c); if (h2 > 1.05 - 0.55 * hot) continue; const wx = (c + (k + h) / 2) * cw, s = wide * (0.22 + 0.16 * h2) * t * (1.25 - 0.25 * hot); stamp(0, STAMPS.stone[(q & 3)], L.W * 0.5 + (wx - sc.cam) * S, y(wx) + wide * t * (-0.62 + 0.42 * row + 0.15 * h) - s * 0.5, (h > 0.5 ? s : -s) * 1.7, s, 0, slab, top, 0, raw(0, line, 0, 0)); }
      i = j;
    }
  }

  // What grows low depends on how much light the crowns let down.
  function growth(sc, L, r, gd, gl, snow) {
    const { W, H, dpr, world } = L, S = L.U * L.rows[r].s, every = r === 3 ? 2 : 2.5, [i0, i1] = span(sc, L, L.rows[r].s, every, 3), N = Math.round(WORLD / every), dry = sc.ph > 0.55 || sc.ph < 0.04, cap = sc.snow > 0.05 ? sc.cap(r) : 0, line = L.rows[r].line * 0.85, deep = (r < 3 ? L.rows[r + 1].y - L.rows[r].y : 0.095) * H;
    for (let layer = 0; layer < (r === 1 ? 2 : 3); layer++) for (let i = i0; i <= i1; i++) {
      const k = ((i % N) + N) % N + (r - 1) * 1000 + layer * 5000, h1 = hash(k), h2 = hash(k + 77), h3 = hash(k + 9), wx = i * every + (h1 - 0.5) * every, x = W * 0.5 + (wx - sc.cam) * S;
      if (beach(world, wx, r) > (r < 3 ? 0.06 : 0.35) || (sc.lava && soft(sc.lava, wx) > 0.02)) continue;
      const shade = sc.floor ? 1 - soft(sc.floor, wx) : 0.4, rich = sc.soil ? clamp01(soft(sc.soil, wx) * 2.2) : 1, lush = ((sc.grass ? soft(sc.grass, wx) * 2.4 : 0.8) + shade * 0.8 + (layer === 2 ? 0.3 : 0)) * (1 - (sc.scorch ? soft(sc.scorch, wx) ** 2 : 0)) * rich;
      let type = h1 < (world === 'kazan' ? 0.3 : 0.07) ? 'stone' : shade > 0.5 + 0.3 * (h2 - 0.5) ? (h1 < 0.38 ? 'fern' : h1 < 0.66 ? 'sasa' : h1 < 0.8 ? 'bush' : h1 < 0.87 ? 'sprig' : h1 < 0.92 ? 'shroom' : 'fern') : h1 < 0.5 ? 'grass' : h1 < 0.62 ? 'bush' : h1 < 0.7 ? 'fern' : h1 < 0.86 ? (sc.ph > 0.42 || sc.ph < 0.05 ? 'reed' : 'grass') : h1 < 0.93 ? 'sasa' : 'grass';
      if (type === 'shroom' && !(sc.ph > 0.4 && sc.ph < 0.75)) type = 'fern'; if (type !== 'stone' && h2 > lush + 0.1) continue; if (sc.snow > 0.5 && (type === 'grass' || type === 'fern' || type === 'shroom')) continue;
      const down = deep * (0.02 + 0.3 * layer + 0.26 * h2), y = groundY(L, sc.land, r, wx) + down + 3 * dpr, slope = world === 'iso' && r < 3 ? cape(sc.land, r, Math.sign(toward(SEA, wx))) : null, tall = { fern: 0.95, reed: 1.8, bush: 1.35, sasa: 1.1, sprig: 1.2, shroom: 0.42, stone: world === 'kazan' ? 1.1 : 0.85, grass: 0.8 }[type], s = S * tall * (0.55 + 0.7 * h3) * (1 + layer * 0.16), cells = STAMPS[type];
      if (slope && y > shoreY(L, r, slope, Math.abs(toward(SEA, wx)) - slope.tip) - H * 0.035) continue;
      let a = mix(gd, [36, 62, 46], 0.66 - 0.06 * layer), b = mix(gl, [124, 150, 84], 0.4);
      if (type === 'bush' || type === 'sprig' || type === 'sasa') { a = [38, 70, 48]; b = type === 'sasa' ? [150, 172, 96] : [112, 144, 82]; if (sc.ph > 0.5 && sc.ph < 0.78 && type === 'bush' && h3 > 0.5) { a = [150, 56, 38]; b = [214, 116, 66]; } } else if (type === 'shroom') { a = [168, 96, 56]; b = [226, 184, 134]; } else if (dry) { a = mix(gd, [120, 88, 48], 0.6); b = mix(gl, [206, 176, 112], 0.5); }
      if (type === 'stone') { a = world === 'kazan' ? [52, 46, 52] : [96, 104, 100]; b = world === 'kazan' ? [116, 104, 104] : mix([172, 172, 160], [132, 152, 96], shade * 0.7); }
      const lamp = sc.lampAt(x, y - s, r); a = sc.dye(a, r, lamp); b = sc.dye(b, r, lamp);
      stamp(0, cells[k % cells.length], x, y - s * 0.9, h1 * 91 % 1 > 0.5 ? s : -s, s, type === 'stone' || type === 'shroom' ? 0 : sc.wind * (type === 'bush' ? 0.05 : 0.16) + 0.03 * Math.sin(sc.time * 1.4 + i), rgba(a), rgba(b, 0.6), type === 'shroom' ? rgba(sc.dye([238, 230, 212], r, lamp), 1) : cap, raw(0, line, 0, 0));
      flowers(sc, L, r, k, wx, x, y, s, S, type, snow, h3);
    }
  }
  // Flowers come in drifts: rape in spring, azalea after it, iris in early summer, bush clover in autumn.
  function flowers(sc, L, r, k, wx, x, y, s, S, type, snow, h) {
    const ph = sc.ph; if (snow > 0.05 || ph < 0.05 || ph > 0.66) return; const patch = hash(Math.floor(wx / 9) * 3 + r * 50); let ink = null, n = 4;
    if (type === 'bush' && ph > 0.16 && ph < 0.34 && h > 0.35) { ink = patch > 0.5 ? [[196, 52, 74], [238, 130, 144]] : [[206, 84, 132], [244, 178, 200]]; n = 9; }
    else if (type === 'grass' && patch > 0.45 && r > 1 && L.world !== 'kazan') ink = ph < 0.24 ? [[232, 190, 54], [248, 222, 110]] : ph < 0.42 ? [[84, 74, 150], [168, 156, 206]] : [[176, 84, 120], [226, 160, 180]];
    if (!ink) return; const c0 = rgba(sc.dye(ink[0], r, 0, 0.3)), c1 = rgba(sc.dye(ink[1], r, 0, 0.3));
    for (let q = 0; q < n; q++) { const h3 = hash(k * 5 + q), h4 = hash(k * 9 + q), up = type === 'bush' ? 0.35 + 1.05 * h4 * (1 - (h3 * 2 - 1) ** 2 * 0.6) : 0.55 + 0.9 * h4; beast('petal', 0, x + (h3 - 0.5) * s * 1.7, y - s * up, S * (0.3 + 0.16 * h3), h3 > 0.5, c0, c1, 0, 0.45, 0, 0, h3 * 6); }
  }

  // What has come down from a tree and not yet rotted.
  function carpet(sc, T, L) {
    const p = T.p, g = p.g, ph = sc.ph, r = T.row, flowers = T.form === 'sakura' || T.form === 'ume', on = 0.05 + 0.1 * g[G.flush], off = leafFall(g); if (g[G.hold] > 0.5 || p.top < 4 || sc.snow > 0.25) return;
    const petals = flowers ? smooth(on, on + 0.05, ph) * (1 - smooth(on + 0.12, on + 0.2, ph)) : 0, leaves = smooth(off - 0.01, off + 0.08, ph) * (1 - smooth(0.88, 0.99, ph)), much = Math.max(petals, leaves); if (much < 0.03) return;
    const [a, b] = leafInks(T.form, g[G.hue], ph, 1, petals > leaves ? 1 : 0, 0, false), S = L.U * L.rows[r].s, n = Math.min(40, p.all * 1.6) * much, id = p.id ?? 1, d0 = rgba(sc.dye(a, r)), d1 = rgba(sc.dye(b, r)), c1 = rgba(sc.dye(b, r), 0.4), deep = (r < 3 ? L.rows[r + 1].y - L.rows[r].y : 0.09) * L.H * 0.55;
    for (let i = 0; i < n; i++) { const h1 = hash(id * 53 + i * 7), h2 = hash(id * 31 + i * 13), h3 = hash(id + i * 91), x = T.x + (p.lo - 1 + h1 * (p.hi - p.lo + 2)) * S, y = T.y + (h2 - 0.15) * deep, s = S * (0.17 + 0.13 * h3), c0 = h3 > 0.5 ? d0 : d1; if (petals > leaves) beast('petal', 0, x, y, s * 1.5, h1 > 0.5, c0, c1, 0, 0.3, 0, 0, h2 * 6); else stamp(0, STAMPS.fan[0], x, y, s, s * 0.6, h2 * 6, c0, c1, 0, raw(0, 0.5, 0, 0)); }
  }

  // Things so near that the frame crops them.
  function foreground(sc, L) {
    const { W, H, world } = L, S = L.U * 1.75, every = 13, [i0, i1] = span(sc, L, 1.75, every, 6), N = Math.floor(WORLD / every), dry = sc.ph > 0.55 || sc.ph < 0.05, cap = sc.snow > 0.05 ? sc.cap(4) : 0;
    const wood = L.D.wood > 0.5 || world === 'take';
    for (let i = i0; i <= i1; i++) {
      const q = ((i % N) + N) % N + 9000, h1 = hash(q); if (h1 > 0.66 || beach(world, i * every) > 0.1) continue; const x = W * 0.5 + (i * every + h1 * 9 - sc.cam) * S;
      if (h1 < 0.26) stamp(0, STAMPS.stone[q % 4], x + S * 1.8, H * 0.99 - S * 1.1, S * 1.7, S * 1.7, 0, rgba(sc.dye([74, 82, 80], 4)), rgba(sc.dye([140, 146, 132], 4), 0.7), cap, raw(0, 1, 0, 0));
      if (world === 'kazan' && h1 > 0.26) continue;
      const kind = wood ? (h1 > 0.4 ? 'sasa' : 'fern') : h1 > 0.5 ? 'reed' : h1 > 0.3 ? 'grass' : 'sasa', n = 2 + (h1 * 30 | 0) % 3, brown = dry && kind !== 'sasa', a = rgba(sc.dye(brown ? [74, 58, 40] : [22, 46, 40], 4)), b = rgba(sc.dye(brown ? [176, 142, 86] : [84, 124, 80], 4), 0.6);
      for (let j = 0; j < n; j++) { const h2 = hash(q * 7 + j), s = S * ({ reed: 2.7, grass: 1.7, sasa: 1.9, fern: 1.7 }[kind]) * (0.75 + 0.5 * h2); stamp(0, STAMPS[kind][(q + j) % STAMPS[kind].length], x + (j - n / 2) * S * 1.5 + h2 * S, H * 1.015 - s * 0.9, h2 > 0.5 ? s : -s, s, sc.wind * 0.2 + 0.035 * Math.sin(sc.time * 1.1 + i + j), a, b, cap, raw(0, 1, 0, 0)); }
    }
  }

  const GREEN = [[[70, 104, 52], [156, 184, 96]], [[60, 100, 66], [138, 176, 116]], [[104, 122, 48], [192, 200, 100]]];
  function bamboo(sc, L, r) {
    if (!sc.bam) return; const { W, H, dpr } = L, S = L.U * L.rows[r].s, cw = WORLD / CELLS, [i0, i1] = span(sc, L, L.rows[r].s, cw, 3), line = L.rows[r].line, snow = sc.cap(r), deep = (r < 3 ? L.rows[r + 1].y - L.rows[r].y : 0.08) * H;
    for (let layer = 0; layer < 2; layer++) for (let i = i0; i <= i1; i++) {
      const c = ((i % CELLS) + CELLS) % CELLS, b = sc.bam[c]; if (b < 0.05) continue;
      const clan = sc.clans?.[sc.clan[c]], id = sc.clan[c], dying = clan?.ends ? smooth(0, YEAR * 0.7, sc.t - clan.ends) : 0, [ga, gb] = GREEN[id % 3], ca = mix(ga, [150, 122, 66], dying), cb = mix(gb, [222, 196, 128], dying), lamp = sc.lampAt(across(L, sc.cam, r, (c + 0.5) * cw), H * L.rows[r].y - S * 4, r), dark = layer ? 1 : 0.76;
      const c0 = rgba(sc.dye([ca[0] * dark, ca[1] * dark, ca[2] * dark], r, lamp)), c1 = rgba(sc.dye(cb, r, lamp), 0.35), l0 = rgba(sc.dye([ca[0] * 0.8 * dark, ca[1] * 0.82 * dark, ca[2] * 0.8 * dark], r, lamp)), l1 = rgba(sc.dye(mix(ca, cb, layer ? 0.9 : 0.5), r, lamp), 0.6);
      for (let k = 0; k < 2; k++) {
        const q = c * 13 + r * 997 + layer * 31 + k * 7, h1 = hash(q), h2 = hash(q + 3); if (hash(q + 5) > b * 1.3) continue;
        const wx = (i + (k + h1) / 2) * cw, x = W * 0.5 + (wx - sc.cam) * S, y = groundY(L, sc.land, r, wx) + deep * (0.05 + 0.3 * layer + 0.2 * h2), tall = 24 * Math.sqrt(b) * (0.82 + 0.4 * h2) * S, sway = (sc.wind * 0.16 + 0.02 * Math.sin(sc.time * 0.7 + wx * 0.3) + (h1 - 0.5) * 0.16) * tall, w = S * (0.17 + 0.09 * h1) * Math.sqrt(b);
        for (let z = 0; z < 5; z++) { const u = z / 4; sx[z] = x + sway * u * u * (1 + u * 0.4); sy[z] = y - tall * (u - 0.05 * u ** 3 * Math.abs(sway) / tall * 4); sr[z] = Math.max(0.5 * dpr, w * (1 - 0.72 * u)); }
        limb(5, 2, c0, c1, snow, raw(2, line, 0, 4), S * 0.8);
        const n = dying > 0.85 ? 2 : r === 1 ? 4 : 6; for (let z = 0; z < n; z++) { const u = 0.42 + 0.58 * (z + h2) / n, s = S * (1.9 + 0.9 * hash(q + z)) * (1 - 0.3 * (u - 0.4)), side = z % 2 ? 1 : -1; stamp(0, STAMPS.bamboo[(q + z) % 5], x + sway * u * u * (1 + u * 0.4) + side * s * 0.55, y - tall * u + s * 0.2, side * s, s, sc.wind * 0.15 + 0.05 * Math.sin(sc.time * 1.2 + z + q), l0, l1, snow, raw(0, line * 0.8, 0, 0)); }
      }
      // shoots in spring
      if (sc.ph > 0.03 && sc.ph < 0.22 && layer && !dying && hash(c * 7 + r) < 0.4) { const wx = (i + 0.5) * cw, x = W * 0.5 + (wx - sc.cam) * S, y = groundY(L, sc.land, r, wx) + deep * 0.5, h = S * 2.6 * smooth(0.03, 0.2, sc.ph); sx[0] = x; sy[0] = y; sr[0] = S * 0.42; sx[1] = x + 1; sy[1] = y - h * 0.6; sr[1] = S * 0.3; sx[2] = x; sy[2] = y - h; sr[2] = 0.5; limb(3, 2, rgba(sc.dye([92, 66, 44], r)), rgba(sc.dye([190, 156, 98], r), 0.35), 0, raw(2, line, 0, 3), S); }
    }
  }

  // The sea running up a beach, and what it does in a gale.
  function surf(sc, L, r) {
    if (L.world !== 'iso') return; const { W, H, dpr } = L, S = L.U * L.rows[r].s, mid = across(L, sc.cam, r, SEA), foam = sc.dye(WHITE, r, 0, 0.72), rough = clamp01(0.25 + Math.abs(sc.wind) * 0.5 + sc.surge), reach = S * 12;
    if (mid < -reach * 1.6 || mid > W + reach * 1.6) return;
    if (r === 3) {
      const base = H * (L.rows[3].y + 0.05);
      for (let k = 0; k < 4; k++) {
        const u = (sc.time * 0.055 + k / 4) % 1, y = base + H * (-0.055 + 0.085 * Math.sin(u * Math.PI * 0.62) + 0.02 * sc.surge), al = Math.sin(u * Math.PI) ** 0.6;
        for (let z = 0; z < 24; z++) { const t = z / 23 * 2 - 1; sx[z] = mid + t * reach * 1.25; sy[z] = y + H * (0.006 * Math.sin(z * 0.6 + k * 2 + sc.time * 0.2) + 0.003 * Math.sin(z * 1.25 + k)) - H * 0.03 * t * t; sr[z] = Math.max(0.6, (1 - t * t) * S * (0.11 + 0.14 * al)); }
        limb(24, 2, rgba(foam, al * 0.95), rgba(foam, 0.3), 0, raw(2, 0, 0, 3), S);
      }
      return;
    }
    // breakers, larger as they near
    const n = 13, y0 = L.hz + H * 0.03, y1 = H * L.rows[3].y;
    const list = []; for (let k = 0; k < n; k++) { const h = hash(k * 31 + 5), u = (sc.time * 0.016 * (1 + rough) + h + k / n) % 1; list.push([u, h, k]); }
    list.sort((a, b) => a[0] - b[0]);
    for (const [u, h, k] of list) {
      const y = y0 + (y1 - y0) * u ** 1.5, s = S * (0.8 + 3.4 * u) * (0.55 + 1.1 * rough) * (0.75 + 0.5 * h), x = mid + (hash(k * 7 + 1) * 2 - 1) * reach * (1.5 - 0.75 * u), rise = Math.min(1, u * 5) * (1 - smooth(0.9, 1, u));
      beast('wave', 0, x, y + s * 0.12, s * (0.5 + 0.5 * rise), h > 0.5, rgba(sc.dye([26, 78, 116], 2, 0, 0.45), rise), rgba(sc.dye([110, 172, 188], 2, 0, 0.45)), rgba(foam, 1), 1);
      mist(x - (h > 0.5 ? -1 : 1) * s * 0.1, y + s * 0.09, s * 0.85, s * 0.09, foam, 0.55 * rise, 0);
    }
    void dpr; void glow;
  }
  return { far, farY, bank, rocks, wash, cover, bamboo, carpet, foreground, surf };
}
