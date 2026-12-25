import { makeRng } from '../../shared/rng.js';

export const W = 48, H = 30, N = W * H; // world units; one unit is one field cell
export const SG = 24;                   // shape space is SG × SG
const REACH = .068; // how far from its own shape an antibody still binds
const TPS = 3, DT = .5; // a tick is half a second of the drop's own time, which runs faster than ours
export const PACE = TPS * DT;
const PM = 640, IM = 300, CM = 160, BM = 56, GM = 14;

export const KINDS = ['swarmer', 'waxcoat', 'hijacker'];
export const MACRO = 0, NEUTRO = 1, BCELL = 2, TREG = 3, SENTRY = 4, KILLER = 5, PHAGE = 6;
export const CAUSES = ['antibody', 'engulfed', 'swarmed', 'starved', 'crowded', 'heat', 'phage', 'killer', 'spent'];

//             eats   upkeep  speed  harm   sleeps  resists  mutates
const K = [
  { eat: .030, up: .0062, v: .42, harm: .0052, sleep: .012, wax: .5, mu: .48 },
  { eat: .028, up: .0032, v: .07, harm: .0045, sleep: .013, wax: .85, mu: .42 },
  { eat: 0, up: .013, v: .34, harm: 0, sleep: 0, wax: .55, mu: .54 },
];

export const meta = {
  id: 'milieu', title: 'Milieu', tagline: 'A crowded drop of living tissue, defending itself.',
  ticksPerSecond: TPS, warmup: 3600, botEvery: 10, offlineCap: 8 * 3600,
  vitals: {
    tissue: { lo: 0.05, hi: 1, desc: 'living, healthy tissue' },
    oxygen: { lo: 0.25, hi: 0.6, desc: 'oxygen reaching the cells' },
    invaders: { lo: 1, hi: 560, desc: 'invaders, awake and asleep' },
    strains: { lo: 1, hi: 46, desc: 'strains alive, awake or asleep' },
    friends: { lo: 0.04, hi: 1.1, desc: 'friendly cover in the crypts' },
    mix: { lo: 1.02, hi: 3, desc: 'how evenly the friendly kinds share' },
    alarm: { lo: 0, hi: 1, desc: 'inflammation' },
    cover: { lo: 0.05, hi: 0.75, desc: 'share of all shapes that antibody holds' },
  },
  forces: {
    escape: 'invaders change shape',
    antibody: 'B cells learn shapes and tag them',
    fading: 'memory of old shapes fades',
    alarm: 'hurt tissue calls white cells',
    calm: 'regulatory cells quiet the alarm',
    crowding: 'friendly microbes take the food and room',
    feuds: 'friendly kinds beat each other in a circle',
    hiding: 'invaders sleep inside cells and granulomas',
  },
  shocks: {
    wound: 'a gash through the tissue',
    flood: 'a crowd of invaders in the blood',
    purge: 'an antibiotic kills most microbes, friend and foe',
    amnesia: 'memory of every shape is wiped',
  },
};

export const LEARN = [
  { id: 'feed', cost: 100 },
  { id: 'show', cost: 200 },
  { id: 'sentry', cost: 500 },
  { id: 'soothe', cost: 1000 },
  { id: 'weaver', cost: 1700 },
  { id: 'warm', cost: 2500 },
  { id: 'killer', cost: 3500 },
  { id: 'sprout', cost: 4600 },
  { id: 'phage', cost: 5800 },
  { id: 'follicle', cost: 7200 },
];
const TOOLS = {
  call: { cost: 3, tire: .5 }, feed: { cost: 6, tire: .5 }, show: { cost: 30, tire: 1 },
  soothe: { cost: 8, tire: .6 }, warm: { cost: 12, tire: .7 }, sprout: { cost: 90, tire: 1.4 },
  phage: { cost: 50, tire: 1 }, follicle: { cost: 220, tire: 1.6 },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
const frac = (v) => clamp(num(v, .5), 0, 1);

// ---- geometry, a pure function of the seed ----
export function makeWorld(seed) {
  const r = makeRng(seed ^ 0x5eed);
  const flip = r.chance(.5);
  const fx = (x) => (flip ? W - x : x);
  const line = (pts, n) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      for (let k = 0; k < n; k++) {
        const t = k / n, a = [0, 1].map((d) => .5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * t + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * t * t + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * t ** 3));
        out.push(a);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  };
  const j = (a) => r.range(-a, a);
  const vessel = { r: 2.05, pts: line([[-3, 24 + j(1.5)], [6, 23.5 + j(1)], [15, 18.5 + j(1.2)], [23, 17.5 + j(1.2)], [32, 13 + j(1.2)], [40, 6.5 + j(1)], [51, 4 + j(1.5)]].map(([x, y]) => [fx(x), y]), 14) };
  const crypts = [
    { r: 2.5, pts: line([[8 + j(1), -3], [9 + j(1), 4], [13 + j(1), 9 + j(.6)], [20 + j(1), 9.5 + j(.6)], [25.5 + j(.8), 6.5 + j(.8)]].map(([x, y]) => [fx(x), y]), 12) },
    { r: 2.35, pts: line([[51, 21 + j(1)], [44, 20.5 + j(1)], [37.5 + j(1), 22.5 + j(.6)], [30.5 + j(1), 24.5 + j(.5)]].map(([x, y]) => [fx(x), y]), 12) },
  ];
  const dist = (pts, x, y) => {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], bx = pts[i + 1][0] - ax, by = pts[i + 1][1] - ay;
      const t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1), 0, 1);
      const d = (x - ax - t * bx) ** 2 + (y - ay - t * by) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const vd = (x, y) => dist(vessel.pts, x, y) - vessel.r;
  const cd = (x, y) => Math.min(...crypts.map((c) => dist(c.pts, x, y) - c.r));

  // Tissue slots: blue-noise points relaxed inside the room left by vessel and crypts.
  const room = [];
  for (let y = -1.75; y < H + 2; y += .5) for (let x = -1.75; x < W + 2; x += .5) if (vd(x, y) > .25 && cd(x, y) > .25) room.push(x, y);
  const slots = [];
  for (let tries = 0; tries < 6000 && slots.length < CM; tries++) {
    const k = r.int(room.length / 2) * 2, x = room[k] + j(.25), y = room[k + 1] + j(.25);
    if (slots.every((s) => (s[0] - x) ** 2 + (s[1] - y) ** 2 > 7.6)) slots.push([x, y]);
  }
  for (let it = 0; it < 6; it++) {
    const acc = slots.map(() => [0, 0, 0]);
    for (let k = 0; k < room.length; k += 2) {
      let b = 0, bd = 1e9;
      for (let s = 0; s < slots.length; s++) { const d = (slots[s][0] - room[k]) ** 2 + (slots[s][1] - room[k + 1]) ** 2; if (d < bd) { bd = d; b = s; } }
      acc[b][0] += room[k]; acc[b][1] += room[k + 1]; acc[b][2]++;
    }
    slots.forEach((s, i) => { if (acc[i][2]) { s[0] = acc[i][0] / acc[i][2]; s[1] = acc[i][1] / acc[i][2]; } });
  }
  const nc = slots.length;
  const near = slots.map((s, i) => slots.map((q, k) => [(q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2, k]).filter(([d, k]) => k !== i && d < 24).sort((a, b) => a[0] - b[0]).slice(0, 6).map((a) => a[1]));

  const ves = new Float32Array(N), lum = new Float32Array(N), own = new Int16Array(N), vcells = [], lcells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dv = vd(x + .5, y + .5), dc = cd(x + .5, y + .5);
    ves[i] = clamp(.5 - dv, 0, 1); lum[i] = clamp(.5 - dc, 0, 1); own[i] = -1;
    if (ves[i] > .5) vcells.push(i);
    if (lum[i] > .5) lcells.push(i);
    if (ves[i] < .5 && lum[i] < .5) {
      let bd = 1e9;
      for (let s = 0; s < nc; s++) { const d = (slots[s][0] - x - .5) ** 2 + (slots[s][1] - y - .5) ** 2; if (d < bd) { bd = d; own[i] = s; } }
    }
  }
  const cg = slots.map((s) => clamp(s[1] | 0, 0, H - 1) * W + clamp(s[0] | 0, 0, W - 1));
  const inside = slots.map((s) => s[0] > 0 && s[0] < W && s[1] > 0 && s[1] < H);
  const bleeds = slots.map((s) => vd(s[0], s[1]) < 2.1);
  const area = new Float32Array(nc);
  for (let i = 0; i < N; i++) if (own[i] >= 0) area[own[i]]++;

  // Footholds: shapes that grip the host well. The chart draws them as hills.
  const hills = [];
  for (let tries = 0; hills.length < 6 && tries < 400; tries++) {
    const x = r.range(.14, .86), y = r.range(.14, .86);
    if (hills.every((h) => Math.hypot(h[0] - x, h[1] - y) > .27)) hills.push([x, y, r.range(.6, 1), r.range(.1, .15)]);
  }
  const grip = (x, y) => {
    let g = 0;
    for (const h of hills) g += h[2] * Math.exp(-((x - h[0]) ** 2 + (y - h[1]) ** 2) / (2 * h[3] * h[3]));
    return .42 + .58 * Math.min(1, g);
  };
  const fit = new Float32Array(SG * SG);
  for (let y = 0; y < SG; y++) for (let x = 0; x < SG; x++) fit[y * SG + x] = grip((x + .5) / SG, (y + .5) / SG);
  return { seed, flip, vessel, crypts, slots, nc, near, ves, lum, own, vcells, lcells, cg, inside, bleeds, area, hills, fit, grip, vd, cd };
}

// ---- save helpers ----
const b64 = (a) => {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
  return btoa(s);
};
const unb64 = (s, T, n) => {
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  const a = new T(n);
  a.set(new T(u.buffer));
  return a;
};
const FIELDS = ['o2', 'alarm', 'calm', 'food', 'fibre', 'scent', 'heat', 'serum', 'f0', 'f1', 'f2', 'weave'];
const AGENT = {
  p: [PM, { x: Float32Array, y: Float32Array, vx: Float32Array, vy: Float32Array, e: Float32Array, sx: Float32Array, sy: Float32Array, coat: Float32Array, kind: Int8Array, st: Int8Array, strain: Int16Array, age: Float32Array, id: Int32Array }],
  m: [IM, { x: Float32Array, y: Float32Array, vx: Float32Array, vy: Float32Array, type: Int8Array, life: Float32Array, busy: Float32Array, fed: Float32Array, sx: Float32Array, sy: Float32Array, id: Int32Array }],
};
const CELL = { hp: Float32Array, size: Float32Array, vir: Float32Array, vsx: Float32Array, vsy: Float32Array, hurt: Float32Array, vst: Int16Array, lat: Int8Array, born: Float32Array, old: Float32Array, rot: Float32Array };

export function createSim({ seed = 1, ablate = [] } = {}) {
  const S = { v: 1, seed, t: 0, ablate, blood: 1, marrow: 1, drive: 0, vigour: 0, earned: 0, tried: 0, ids: 1, sid: 1, flow: 1, gut: 1, pn: 0, mn: 0, known: [], tire: {}, strains: [], guide: [], plates: 0, ends: Array(27).fill(0), clones: [], lumps: [], caps: [], nodes: [], last: {}, blooms: 0, due: 500, kinds: [], doors: [], asleep: 0 };
  for (const f of FIELDS) S[f] = new Float32Array(N);
  for (const g of ['p', 'm']) { S[g] = {}; for (const [k, T] of Object.entries(AGENT[g][1])) S[g][k] = new T(AGENT[g][0]); }
  S.c = {};
  for (const [k, T] of Object.entries(CELL)) S.c[k] = new T(CM);
  S.ab = new Float32Array(SG * SG); S.ag = new Float32Array(SG * SG);
  const rng = makeRng(seed);
  const world = makeWorld(seed);
  for (let i = 0; i < N; i++) {
    S.o2[i] = .5; S.food[i] = .25; S.calm[i] = .1;
    if (world.lum[i] > .3) {
      const y = (i / W | 0), x = i % W, a = Math.floor((x * 1.3 + y * .7) / 5 + rng.next()) % 3;
      for (let k = 0; k < 3; k++) S['f' + k][i] = world.lum[i] * (k === a ? .55 : .08);
    }
  }
  for (let i = 0; i < world.nc; i++) { S.c.hp[i] = rng.range(.75, 1); S.c.size[i] = 1; S.c.vst[i] = -1; S.c.born[i] = -rng.range(0, 4000); S.c.old[i] = rng.range(300, 9000); }
  const sim = wrap(S, rng, world);
  sim._start();
  return sim;
}

export function loadSim(str) {
  const S = JSON.parse(str);
  for (const f of FIELDS) S[f] = unb64(S[f], Float32Array, N);
  for (const g of ['p', 'm']) for (const [k, T] of Object.entries(AGENT[g][1])) S[g][k] = unb64(S[g][k], T, AGENT[g][0]);
  for (const [k, T] of Object.entries(CELL)) S.c[k] = unb64(S.c[k], T, CM);
  S.ab = unb64(S.ab, Float32Array, SG * SG); S.ag = unb64(S.ag, Float32Array, SG * SG);
  const rng = makeRng(S.rng);
  delete S.rng;
  return wrap(S, rng, makeWorld(S.seed));
}

function wrap(S, rng, world) {
  const { ves, lum, own, vcells, lcells, near, slots, cg, inside, nc, fit } = world;
  const { o2, alarm, calm, food, fibre, scent, heat, serum, f0, f1, f2, weave, p, m, c, ab, ag } = S;
  const hurt = c.hurt;                      // damage taken since the last tissue step
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, S.ablate.includes(f)]));
  const tmp = new Float32Array(N), row = new Float32Array(SG);
  const per = new Float32Array(N);          // blood supply per field cell
  const headP = new Int16Array(N), nextP = new Int16Array(PM);
  const headM = new Int16Array(N), nextM = new Int16Array(IM);
  const mem = new Float32Array(SG * SG);    // memory cover, for the chart and the vital
  let events = [];
  const nIn = inside.filter(Boolean).length;
  const say = (type, d = {}) => { if (events.length < 400) events.push({ type, t: S.t / TPS, ...d }); };
  const has = (id) => S.known.includes(id);
  const at = (x, y) => clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);
  const shapeAt = (x, y) => clamp(y * SG | 0, 0, SG - 1) * SG + clamp(x * SG | 0, 0, SG - 1);
  const sample = (g, x, y) => {
    const u = clamp(x * SG - .5, 0, SG - 1.001), v = clamp(y * SG - .5, 0, SG - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, i = b * SG + a;
    return (g[i] * (1 - s) + g[i + 1] * s) * (1 - t) + (g[i + SG] * (1 - s) + g[i + SG + 1] * s) * t;
  };
  const wob = () => (rng.next() - .5) * 3.4;
  const cover = (x, y) => { const a = sample(ab, x, y); return a / (a + .5); };

  function plumb() {
    const share = 1 / (1 + .09 * S.caps.reduce((s, q) => s + q.flow, 0));
    for (let i = 0; i < N; i++) per[i] = ves[i] * share;
    for (const q of S.caps) {
      const L = Math.hypot(q.x2 - q.x, q.y2 - q.y), n = Math.max(2, L * 2 | 0);
      for (let k = 0; k <= n; k++) { const i = at(q.x + (q.x2 - q.x) * k / n, q.y + (q.y2 - q.y) * k / n); per[i] = Math.max(per[i], .55 * q.flow * share); }
    }
  }
  plumb();
  remember();

  // ---- fields ----
  function spread(f, D, keep) {
    for (let y = 0; y < H; y++) {
      const r = y * W, u = y ? -W : 0, d = y < H - 1 ? W : 0;
      tmp[r] = f[r] * keep + D * (f[r + 1] + f[r + u] + f[r + d] - 3 * f[r]);
      for (let i = r + 1, e = r + W - 1; i < e; i++) tmp[i] = f[i] * keep + D * (f[i - 1] + f[i + 1] + f[i + u] + f[i + d] - 4 * f[i]);
      const i = r + W - 1;
      tmp[i] = f[i] * keep + D * (f[i - 1] + f[i + u] + f[i + d] - 3 * f[i]);
    }
    f.set(tmp);
  }

  function fieldsA() {
    spread(o2, .2, 1);
    spread(alarm, .13, .982);
    spread(scent, .2, .95);
    spread(heat, .16, .9945);
    spread(serum, .16, .994);
    S.flow += (1 - S.flow) * .006 + (rng.next() - .5) * .05; // small vessels open and close as they please
    const sup = .1 * S.blood * S.flow;
    for (let i = 0; i < N; i++) {
      const s = own[i], live = s >= 0 ? c.hp[s] * c.size[s] : 0, h = heat[i], a = alarm[i];
      const o = o2[i];
      o2[i] = o + per[i] * sup * (1.05 - o) - o / (o + .12) * (.0011 + .0036 * live) * (1 + .8 * h + .5 * a);
      if (o2[i] < 0) o2[i] = 0;
      // The alarm feeds itself; only the calm signal keeps that loop below its threshold.
      const q = calm[i];
      if (!off.alarm) alarm[i] = a + .026 * a * a / (.16 + a * a) / (1 + 5 * q) - .02 * a * q;
      else alarm[i] = 0;
      serum[i] += per[i] * (.006 + .05 * a) * (1 - serum[i]);
      if (serum[i] > 1) serum[i] = 1;
    }
  }

  // Mats live in the crypts and their rim; nothing leaves that bed.
  const bed = [], beside = [];
  for (let i = 0; i < N; i++) { const x = i % W; if (lum[i] || (x && lum[i - 1]) || (x < W - 1 && lum[i + 1]) || lum[i - W] || lum[i + W]) bed.push(i); }
  { const isBed = new Set(bed); for (const i of bed) for (const [j, ok] of [[i - 1, i % W > 0], [i + 1, i % W < W - 1], [i - W, 1], [i + W, 1]]) beside.push(ok && isBed.has(j) ? j : i); }
  function creep(f, D, keep) {
    for (let k = 0, q = 0; k < bed.length; k++, q += 4) { const v = f[bed[k]]; tmp[k] = v * keep + D * (f[beside[q]] + f[beside[q + 1]] + f[beside[q + 2]] + f[beside[q + 3]] - 4 * v); }
    for (let k = 0; k < bed.length; k++) f[bed[k]] = tmp[k];
  }

  function fieldsB() {
    spread(calm, .14, .994);
    spread(food, .06, .9985); spread(fibre, .02, .9995);
    creep(f0, .006, 1); creep(f1, .006, 1); creep(f2, .006, 1);
    const weaver = has('weaver'), war = off.feuds ? 0 : .12;
    if (weaver) creep(weave, .006, .9992);
    for (let i = 0; i < N; i++) { const s = own[i]; food[i] += lum[i] * .0068 * S.gut + (s >= 0 ? c.hp[s] * c.size[s] * .0006 : 0); }
    for (const i of bed) {
      const L = lum[i];
      let g = food[i];
      const a = f0[i], b = f1[i], d = f2[i], all = a + b + d;
      if (all > 1e-5) {
        const fb = fibre[i], room = .015 + .985 * L + .5 * L * Math.min(1, fb), eat = (g + 2 * fb) / (g + 2 * fb + .18), kill = .0016 + (.010 * alarm[i] + .004 * heat[i]) * all / (all + .06); // the last few hide in the slime
        const r = .018 * eat * (1 + .8 * Math.min(1, fb)) * (1 - all / room);
        // Each kind poisons the next: 0 beats 1 beats 2 beats 0.
        f0[i] = Math.max(0, a + a * (r - kill + war * (.68 * b - d)));
        f1[i] = Math.max(0, b + b * (r - kill + war * (.68 * d - a)));
        f2[i] = Math.max(0, d + d * (r - kill + war * (.68 * a - b)));
        g -= Math.min(g, .0075 * all * eat * g / (g + 2 * fb + 1e-6)); fibre[i] = fb * (1 - .0022 * all);
        if (weaver && L > .1) {
          const w = weave[i];
          weave[i] = clamp(w + .0012 * all * (1 - w) + .004 * w * (1 - w) * all - w * (.02 * alarm[i] + .008 * heat[i]), 0, 1);
        }
      }
      food[i] = g;
    }
    S.gut += (.72 - S.gut) * .002;
    if (rng.chance(1 / 1200)) { S.gut += rng.range(.4, 1); say('meal'); }
    // A few spores of every friendly kind drift in with each meal.
    if (rng.chance(.2)) { const i = rng.pick(lcells); [f0, f1, f2][rng.int(3)][i] += .03; }
  }

  // ---- shapes, clones, memory ----
  function present(x, y, amt) {
    const i = clamp(x * SG | 0, 1, SG - 2), j = clamp(y * SG | 0, 1, SG - 2);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) ag[(j + b) * SG + i + a] += amt * (a || b ? (a && b ? .06 : .12) : .28);
  }
  function stamp(g, x, y, amt, w) {
    const cx = x * SG - .5, cy = y * SG - .5, r = Math.ceil(w * SG * 2.4), k = -1 / (2 * (w * SG) ** 2);
    const x0 = Math.max(0, Math.ceil(cx - r)), x1 = Math.min(SG - 1, cx + r | 0), y0 = Math.max(0, Math.ceil(cy - r)), y1 = Math.min(SG - 1, cy + r | 0);
    for (let i = x0; i <= x1; i++) row[i] = Math.exp(k * (i - cx) ** 2);
    for (let j = y0; j <= y1; j++) { const v = amt * Math.exp(k * (j - cy) ** 2); for (let i = x0; i <= x1; i++) g[j * SG + i] += v * row[i]; }
  }
  function learnShapes() { // every 4 ticks, dt = 2 s
    const dt = 4 * DT, B = S.clones;
    let sumN = 0, sumM = 0;
    for (const b of B) { sumN += b.n; sumM += b.m; }
    const nest = S.nodes.reduce((s, q) => s + q.grow, 0);
    const roomN = 5 + 2.5 * nest, roomM = 9 + 5 * nest;
    for (let i = 0; i < ab.length; i++) { ab[i] *= .9945; ag[i] *= .982; }
    for (const b of B) {
      const s = sample(ag, b.x, b.y), go = s / (s + .08);
      b.n += dt * (b.n * (.0165 * go / (1 + .5 * sumN / roomN) - .0042 * (1 + (1 - go) * (sumN / roomN) ** 2)) + b.m * go * .012);
      if (b.n > .15) b.m += dt * .0022 * b.n * (1 - b.m / 1.2);
      if (!off.fading) b.m -= dt * b.m * (1 / 2400) * (1 + (sumM / roomM) ** 2);
      if (!off.antibody) stamp(ab, b.x, b.y, dt * (.007 * b.n + .0036 * b.m), REACH);
      if (!b.up && b.n > .9) { b.up = 1; const s = S.strains.filter((q) => q && q.n > 2 && (q.cx - b.x) ** 2 + (q.cy - b.y) ** 2 < .008)[0]; if (s) { say('recognised', { strain: s.id, kind: s.kind }); } }
      else if (b.up && b.n < .2) b.up = 0;
      if (go > .3 && b.n > .1 && B.length < BM && rng.chance(dt * (.006 + .006 * nest) * Math.min(1, b.n))) {
        b.n *= .8;
        B.push({ x: clamp(b.x + rng.gauss() * .05, 0, 1), y: clamp(b.y + rng.gauss() * .05, 0, 1), n: b.n * .25, m: 0, t: S.t });
      }
    }
    for (let i = B.length - 1; i >= 0; i--) if (B[i].n < .012 && B[i].m < .03) B.splice(i, 1);
    // Newborn B cells wear random shapes; a rare few happen to fit.
    if (B.length < BM && rng.chance(dt * .035)) B.push({ x: rng.next(), y: rng.next(), n: .035, m: 0, t: S.t });
    if (S.t % 40 === 0) remember();
  }
  function remember() {
    mem.fill(0);
    for (const b of S.clones) stamp(mem, b.x, b.y, b.m + .3 * b.n, REACH);
  }

  // ---- strains ----
  const byId = (id) => S.strains.find((s) => s.id === id);
  function newStrain(kind, x, y, parent, wx, wy) {
    const s = { id: S.sid++, kind, x, y, cx: x, cy: y, parent, t0: S.t / TPS, wx, wy, n: 0, z: 0, peak: 0, cells: 0, big: 0, by: CAUSES.map(() => 0), show: 0 };
    let k = S.strains.findIndex((q) => !q);
    if (k < 0) k = S.strains.push(null) - 1;
    S.strains[k] = s;
    return k;
  }
  function kinOf(k, x, y) {
    const s = S.strains[k];
    if (!s || (x - s.x) ** 2 + (y - s.y) ** 2 < .0121) return k;
    for (let j = 0; j < S.strains.length; j++) { const q = S.strains[j]; if (q && q.kind === s.kind && (x - q.x) ** 2 + (y - q.y) ** 2 < .0064) return j; }
    return -1;
  }
  function blame(k, cause, w = 1) { const s = S.strains[k]; if (s) s.by[cause] += w; }

  function census() {
    const st = S.strains;
    for (const s of st) if (s) { s.n = 0; s.z = 0; s.ax = 0; s.ay = 0; for (let i = 0; i < s.by.length; i++) s.by[i] *= .985; }
    for (let i = 0; i < S.pn; i++) {
      const s = st[p.strain[i]];
      if (!s) continue;
      if (p.st[i]) s.z++; else s.n++;
      s.ax += p.sx[i]; s.ay += p.sy[i];
    }
    for (let i = 0; i < nc; i++) if (c.vst[i] >= 0) { const s = st[c.vst[i]]; if (s) { s.ax += c.vsx[i]; s.ay += c.vsy[i]; if (c.lat[i]) s.z++; else s.n += 3; if (c.lat[i] === 0) { s.ax += 2 * c.vsx[i]; s.ay += 2 * c.vsy[i]; } } }
    for (const g of S.lumps) { const s = st[g.strain]; if (s) { s.z += g.held; s.ax += g.held * g.sx; s.ay += g.held * g.sy; } }
    let awake = 0; S.asleep = 0;
    for (let k = 0; k < st.length; k++) {
      const s = st[k];
      if (!s) continue;
      const all = s.n + s.z;
      awake += s.n; S.asleep += s.z;
      if (all) { s.cx = s.ax / all; s.cy = s.ay / all; }
      delete s.ax; delete s.ay;
      s.peak = Math.max(s.peak, s.n);
      if (!s.big && s.n >= 10) {
        s.big = 1;
        const old = S.guide.find((g) => g.kind === s.kind && (g.x - s.x) ** 2 + (g.y - s.y) ** 2 < .0049);
        if (old && S.t / TPS - old.t1 > 1800) { old.back = (old.back ?? 0) + 1; say('return', { strain: s.id, kind: s.kind, x: s.wx, y: s.wy }); }
        else say(s.parent ? 'escape' : 'foothold', { strain: s.id, kind: s.kind, parent: s.parent, x: s.wx, y: s.wy });
      }
      if (!all) {
        if (s.big) archive(s);
        st[k] = null;
      }
    }
    while (st.length && !st[st.length - 1]) st.pop();
    S.awake = awake;
  }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  function archive(s) {
    let top = 0;
    for (let i = 1; i < s.by.length; i++) if (s.by[i] > s.by[top]) top = i;
    S.plates++; S.ends[s.kind * 9 + top]++;
    const g = { id: s.id, no: S.plates, kind: s.kind, x: r3(s.x), y: r3(s.y), parent: s.parent, t0: Math.round(s.t0), t1: Math.round(S.t / TPS), peak: s.peak, cells: s.cells, by: top, show: s.show ? 1 : 0 };
    S.guide.push(g);
    if (S.guide.length > 140) { // keep the notorious and the only one of its end; let the forgettable oldest go
      const fame = (q) => q.peak + 4 * q.cells + (S.guide.some((o) => o !== q && o.kind === q.kind && o.by === q.by) ? 0 : 1e6);
      let k = 0;
      for (let i = 1; i < 100; i++) if (fame(S.guide[i]) < fame(S.guide[k])) k = i;
      S.guide.splice(k, 1);
    }
    const prize = 30 + 1.2 * Math.min(120, s.peak) + (s.show ? 40 : 0);
    S.vigour += prize; S.earned += prize;
    say('plate', { strain: s.id, kind: s.kind, cause: CAUSES[top], no: S.plates });
  }

  // ---- invaders ----
  function addP(kind, x, y, sx, sy, strain, e) {
    if (S.pn >= PM) return -1;
    const i = S.pn++;
    p.x[i] = clamp(x, .1, W - .1); p.y[i] = clamp(y, .1, H - .1); p.vx[i] = 0; p.vy[i] = 0; p.e[i] = e;
    p.sx[i] = sx; p.sy[i] = sy; p.coat[i] = 0; p.kind[i] = kind; p.st[i] = 0; p.strain[i] = strain; p.age[i] = 0; p.id[i] = S.ids++;
    return i;
  }
  function delP(i) {
    const j = --S.pn;
    if (i !== j) for (const k in p) p[k][i] = p[k][j];
  }
  const fold = (x) => (x < .02 ? .04 - x : x > .98 ? 1.96 - x : x);
  function bud(kind, x, y, sx, sy, strain, e) {
    if (!off.escape && rng.chance(K[kind].mu)) {
      sx = fold(sx + rng.gauss() * .058); sy = fold(sy + rng.gauss() * .058);
      const k = kinOf(strain, sx, sy);
      strain = k >= 0 ? k : newStrain(kind, sx, sy, S.strains[strain].id, x / W, y / H);
    }
    return addP(kind, x, y, sx, sy, strain, e);
  }
  // Every kind and every hill gets its turn, in shuffled order.
  function turn(bag, n) { if (!bag.length) for (let i = 0; i < n; i++) bag.splice(rng.int(bag.length + 1), 0, i); return bag.pop(); }
  function arrive(n, kind = rng.int(3), viaBlood = true) {
    const h = world.hills[turn(S.doors, world.hills.length)], far = rng.chance(.08);
    const sx = far ? rng.range(.05, .95) : fold(h[0] + rng.gauss() * .045), sy = far ? rng.range(.05, .95) : fold(h[1] + rng.gauss() * .045);
    const i = rng.pick(viaBlood ? vcells : lcells), x = i % W + .5, y = (i / W | 0) + .5;
    const k = newStrain(kind, sx, sy, 0, x / W, y / H);
    for (let a = 0; a < n; a++) addP(kind, x + rng.gauss() * .8, y + rng.gauss() * .8, sx, sy, k, .7);
    S.strains[k].n = n;
    say('arrival', { strain: S.strains[k].id, kind, x: x / W, y: y / H });
  }

  const depth = () => S.asleep / (S.asleep + 4); // light sleepers go first, so the last few sleep deepest
  function invaders() {
    const deep = depth();
    headP.fill(-1);
    for (let i = 0; i < S.pn; i++) { const g = at(p.x[i], p.y[i]); nextP[i] = headP[g]; headP[g] = i; }
    for (let i = S.pn - 1; i >= 0; i--) {
      const kind = p.kind[i], q = K[kind], x = p.x[i], y = p.y[i], g = at(x, y), s = own[g];
      p.age[i] += DT;
      if (p.st[i]) { // asleep inside a cell
        const waking = (s < 0 || c.hp[s] < .25) ? .02 : .0016 * (1.3 - p.coat[i]) * deep;
        p.coat[i] += (cover(p.sx[i], p.sy[i]) - p.coat[i]) * .002;
        if (rng.chance(waking * DT)) { p.st[i] = 0; p.e[i] = .8; p.age[i] = 0; if (rng.chance(.3)) say('relapse', { strain: S.strains[p.strain[i]]?.id, kind, x: x / W, y: y / H }); }
        else if (rng.chance(.0003 * deep * DT)) { blame(p.strain[i], 8); delP(i); }
        continue;
      }
      const ser = serum[g], c0 = cover(p.sx[i], p.sy[i]), tgt = c0 * ser / (ser + .05);
      let coat = p.coat[i] += (tgt - p.coat[i]) * .05 * DT * 2;
      const hot = heat[g], grip = fit[shapeAt(p.sx[i], p.sy[i])];
      if (coat > .02) ab[shapeAt(p.sx[i], p.sy[i])] *= 1 - .0009 * coat;
      let e = p.e[i] - q.up * DT, dead = -1;
      const mat = f0[g] + f1[g] + f2[g], friends = off.crowding ? 0 : mat;
      if (kind < 2) {
        const fd = food[g], take = q.eat * DT * grip * fd / (fd + .22) * (1 - .55 * Math.min(1, hot)) * (1 - .45 * coat) / (1 + 2.2 * friends) / (1 + .4 * scent[g]); // scent is also waste: a crowd fouls its own nest
        e += take; food[g] = Math.max(0, fd - take * 1.6);
        if (s >= 0 && c.size[s] > .2) {
          hurt[s] += q.harm * DT * grip * (1 - .5 * coat);
          e += .009 * DT * grip * c.hp[s] * (1 - .55 * Math.min(1, hot));
        }
        scent[g] += (kind ? .016 : .03);
        if (friends > .05 && rng.chance(.006 * friends * DT)) dead = 4;
        if (lum[g] > .1) { const w = 1 - .014 * DT * mat / (mat + .06); f0[g] *= w; f1[g] *= w; f2[g] *= w; } // and they poison the mats back
      } else {
        scent[g] += .012;
        // A hijacker must get inside a cell before it falls apart; alarmed cells bar the door.
        if (s >= 0 && c.vst[s] < 0 && c.size[s] > .6 && rng.chance(.062 * grip * (1 - coat) ** 2 * (1 - .6 * weave[g]) / (1 + 2.6 * alarm[g]) / (1 + friends) * DT)) {
          c.vst[s] = p.strain[i]; c.vsx[s] = p.sx[i]; c.vsy[s] = p.sy[i]; c.vir[s] = .02;
          c.lat[s] = !off.hiding && rng.chance(.18) ? 1 : 0;
          delP(i); continue;
        }
      }
      if (dead < 0) {
        const a = alarm[g];
        if (e <= 0) dead = kind === 2 ? 8 : friends > .35 ? 4 : hot > .4 ? 5 : 3;
        else if (coat > .3 && rng.chance((coat - .3) * .02 * DT)) dead = 0;
        else if (rng.chance((.0022 * a + .004 * hot * hot) * DT)) dead = hot > a ? 5 : 2;
      }
      if (dead >= 0) { blame(p.strain[i], dead); if (dead === 0) present(p.sx[i], p.sy[i], .25); food[g] += .05; delP(i); continue; }
      if (e > 1 && kind < 2) {
        e = .48;
        bud(kind, x + rng.gauss() * .3, y + rng.gauss() * .3, p.sx[i], p.sy[i], p.strain[i], .48);
      }
      p.e[i] = e;
      if (!off.hiding && kind < 2 && s >= 0 && c.hp[s] > .5 && rng.chance(q.sleep * (coat + .15 + (e < .25 ? .6 : 0)) * DT)) { p.st[i] = 1; p.vx[i] = p.vy[i] = 0; continue; }

      // Drift up the food gradient, away from thick coats of friends; jostle neighbours apart.
      let ax = wob(), ay = wob();
      const gx = g % W, gy = g / W | 0;
      const l = gx ? g - 1 : g, r = gx < W - 1 ? g + 1 : g, u = gy ? g - W : g, d = gy < H - 1 ? g + W : g;
      const shy = off.crowding ? 0 : 5, fl = f0[l] + f1[l] + f2[l] + weave[l], fr = f0[r] + f1[r] + f2[r] + weave[r], fu = f0[u] + f1[u] + f2[u] + weave[u], fd = f0[d] + f1[d] + f2[d] + weave[d];
      if (kind === 0) { ax += 6 * (food[r] - food[l]) + 1.6 * (scent[r] - scent[l]) - shy * (fr - fl); ay += 6 * (food[d] - food[u]) + 1.6 * (scent[d] - scent[u]) - shy * (fd - fu); }
      else if (kind === 1) { ax += 3 * (scent[r] - scent[l]); ay += 3 * (scent[d] - scent[u]); }
      for (let j = headP[g], n = 0; j >= 0 && n < 5; j = nextP[j], n++) if (j !== i && j < S.pn) {
        const dx = x - p.x[j], dy = y - p.y[j], dd = dx * dx + dy * dy;
        if (dd < .3 && dd > 1e-6) { const w = .9 / (dd + .08) * .3; ax += dx * w; ay += dy * w; }
      }
      const v = q.v * (1 - .7 * coat) * (1 - .5 * weave[g]);
      p.vx[i] = p.vx[i] * .82 + ax * v * .16; p.vy[i] = p.vy[i] * .82 + ay * v * .16;
      const sp = Math.hypot(p.vx[i], p.vy[i]);
      if (sp > v * 1.6) { p.vx[i] *= v * 1.6 / sp; p.vy[i] *= v * 1.6 / sp; }
      const nx = x + p.vx[i] * DT, ny = y + p.vy[i] * DT;
      p.x[i] = clamp(nx, .1, W - .1); p.y[i] = clamp(ny, .1, H - .1);
    }
  }

  // ---- white cells ----
  function addM(type, x, y, life) {
    if (S.mn >= IM) return -1;
    const i = S.mn++;
    m.x[i] = clamp(x, .1, W - .1); m.y[i] = clamp(y, .1, H - .1); m.vx[i] = 0; m.vy[i] = 0; m.type[i] = type; m.life[i] = life; m.busy[i] = 0; m.fed[i] = 0; m.sx[i] = -1; m.sy[i] = -1; m.id[i] = S.ids++;
    return i;
  }
  function delM(i) { const j = --S.mn; if (i !== j) for (const k in m) m[k][i] = m[k][j]; }
  const tally = new Int32Array(8);
  function door(bias) { // where along the vessel a cell squeezes out
    let best = rng.pick(vcells);
    for (let k = 0; k < bias; k++) { const i = rng.pick(vcells); if (alarm[i] > alarm[best]) best = i; }
    if (S.caps.length && rng.chance(.35)) { const q = rng.pick(S.caps), t = rng.next(); return [q.x + (q.x2 - q.x) * t, q.y + (q.y2 - q.y) * t]; }
    return [best % W + rng.next(), (best / W | 0) + rng.next()];
  }
  function recruit() { // once a second
    tally.fill(0);
    for (let i = 0; i < S.mn; i++) tally[m.type[i]]++;
    let a = 0;
    for (const i of vcells) a += alarm[i];
    a /= vcells.length;
    S.drive += (a - S.drive) * .006;
    S.marrow += (1 - S.marrow) * .0035;
    const q = S.marrow;
    if (rng.chance(clamp(9 * a * q, 0, .9))) { const [x, y] = door(4); addM(NEUTRO, x, y, rng.range(130, 260)); S.marrow -= .011; }
    if (rng.chance((.012 + .14 * a) / (1 + (tally[MACRO] / 13) ** 3))) { const [x, y] = door(2); addM(MACRO, x, y, rng.range(1500, 4200)); }
    if (!off.calm && rng.chance(clamp((.003 + .5 * S.drive) / (1 + (tally[TREG] / 12) ** 2), 0, .5))) { const [x, y] = door(3); addM(TREG, x, y, rng.range(400, 900)); }
    // B cells on patrol stand for whichever clones are largest.
    let sum = 0;
    for (const b of S.clones) sum += b.n;
    if (S.clones.length && tally[BCELL] < 5 + 2.2 * sum && rng.chance(.12)) {
      let k = rng.next() * sum, b = S.clones[0];
      for (const z of S.clones) { k -= z.n; b = z; if (k <= 0) break; }
      const nd = S.nodes.length && rng.chance(.6) ? rng.pick(S.nodes) : null;
      const [x, y] = nd ? [nd.x + rng.gauss(), nd.y + rng.gauss()] : door(2);
      const i = addM(BCELL, x, y, rng.range(300, 700));
      if (i >= 0) { m.sx[i] = b.x; m.sy[i] = b.y; }
    }
    if (has('sentry') && tally[SENTRY] < 7 && rng.chance(.02)) { const [x, y] = door(0); addM(SENTRY, x, y, rng.range(1500, 3000)); }
    if (has('killer') && rng.chance(.05 / (1 + (tally[KILLER] / 6) ** 3))) { const [x, y] = door(2); addM(KILLER, x, y, rng.range(500, 1100)); }
  }

  const GIRTH = [1.15, .75, .7, .65, .9, .7, .2];
  const SPEED = [.24, .95, .3, .3, .34, .5, .5];
  function whites() {
    headM.fill(-1);
    for (let i = 0; i < S.mn; i++) { const g = at(m.x[i], m.y[i]); nextM[i] = headM[g]; headM[g] = i; }
    for (let i = S.mn - 1; i >= 0; i--) {
      const type = m.type[i], x = m.x[i], y = m.y[i], g = at(x, y), hot = heat[g];
      m.life[i] -= DT * (type === PHAGE ? 1 : 1 + .4 * hot);
      if (m.busy[i] > 0) m.busy[i] -= DT * (1 + .6 * hot);
      if (m.life[i] <= 0) {
        if (type === NEUTRO && !off.alarm) { alarm[g] += .05; if (own[g] >= 0) hurt[own[g]] += .008; }
        delM(i); continue;
      }
      const gx = g % W, gy = g / W | 0;
      const l = gx ? g - 1 : g, r = gx < W - 1 ? g + 1 : g, u = gy ? g - W : g, d = gy < H - 1 ? g + W : g;
      let ax = wob() * .6, ay = wob() * .6, v = SPEED[type] * (1 + .5 * hot);
      const pull = (f, w) => { const a = f[r] - f[l], b = f[d] - f[u], n = Math.sqrt(a * a + b * b); if (n > 1e-5) { const k = w * n / (n + .02) / n; ax += a * k; ay += b * k; } };

      if (type === NEUTRO || type === MACRO) {
        const big = type === MACRO, awake = 1 / (1 + 1.3 * calm[g]);
        pull(scent, 1.7); pull(alarm, big ? .5 : .9);
        if (m.busy[i] <= 0) {
          const reach = big ? 1.5 : .95;
          let best = -1, bd = reach * reach;
          for (let b = Math.max(0, gy - 1); b <= Math.min(H - 1, gy + 1); b++) for (let a = Math.max(0, gx - 1); a <= Math.min(W - 1, gx + 1); a++) {
            for (let j = headP[b * W + a]; j >= 0; j = nextP[j]) {
              if (j >= S.pn || p.st[j]) continue;
              const dd = (p.x[j] - x) ** 2 + (p.y[j] - y) ** 2;
              if (dd < bd) { bd = dd; best = j; }
            }
          }
          if (best >= 0) {
            const q = K[p.kind[best]], coat = p.coat[best];
            ax += (p.x[best] - x) * 1.6; ay += (p.y[best] - y) * 1.6;
            if (rng.chance(DT * awake * ((big ? .008 : .011) + .9 * coat) * (1 - q.wax * (1 - .9 * coat)))) eatP(i, best, big, g);
            else if (big && rng.chance(DT * .06)) present(p.sx[best], p.sy[best], .4); // a taste is enough to learn from
            else if (big && p.kind[best] === 1 && !off.hiding && rng.chance(DT * .008)) wall(best, x, y);
          }
        }
        if (big) { calm[g] += .0008; if (!off.alarm) alarm[g] += .24 * DT * scent[g] / (scent[g] + .5) / (1 + 2 * calm[g]); if (own[g] >= 0 && c.rot[own[g]] > 0) c.rot[own[g]] = Math.max(0, c.rot[own[g]] - .012); }
        else if (own[g] >= 0) hurt[own[g]] += .00055 * DT * (1 + alarm[g]);
      } else if (type === TREG) { pull(alarm, 1.5); if (!off.calm) calm[g] += .13 * DT * alarm[g] / (alarm[g] + .15); }
      else if (type === BCELL) { pull(scent, 1); serum[g] += .02 * DT * (1 - serum[g]); }
      else if (type === SENTRY) {
        if (m.busy[i] > 0) { // carrying a shape home to the vessel
          pull(per, 1.4); v *= 1.6;
          if (ves[g] > .4) { present(m.sx[i], m.sy[i], 2.2); m.busy[i] = 0; m.fed[i]++; m.sx[i] = -1; }
        } else {
          pull(scent, 1.1);
          const j = headP[g];
          if (j >= 0 && j < S.pn && !p.st[j]) { m.sx[i] = p.sx[j]; m.sy[i] = p.sy[j]; m.busy[i] = 90; }
        }
      } else if (type === KILLER) {
        const s = own[g];
        pull(alarm, .5);
        if (m.busy[i] > 0) v *= .15;
        else if (s >= 0 && c.vst[s] >= 0 && (!c.lat[s] || rng.chance(.02)) && c.vir[s] > .18 && rng.chance(.09)) {
          blame(c.vst[s], 7, 3); present(c.vsx[s], c.vsy[s], .5);
          c.vst[s] = -1; c.vir[s] = 0; c.lat[s] = 0; c.hp[s] = Math.min(c.hp[s], .02); hurt[s] += .1; m.busy[i] = 9; m.fed[i]++;
        } else if (s >= 0 && alarm[g] > .5 && rng.chance(.004)) { hurt[s] += .35; m.busy[i] = 6; } // mistakes happen in a panic
      } else if (type === PHAGE) {
        v = .5;
        const j = headP[g];
        if (j >= 0 && j < S.pn && !p.st[j] && p.kind[j] < 2 && rng.chance(.05)) {
          blame(p.strain[j], 6); present(p.sx[j], p.sy[j], .2);
          food[g] += .08; delP(j); m.life[i] = rng.range(150, 420);
          const n = 1 + rng.int(3);
          for (let k = 0; k < n; k++) addM(PHAGE, x + rng.gauss() * .4, y + rng.gauss() * .4, rng.range(150, 420));
          continue;
        }
      }
      const mine = GIRTH[type];
      for (let b = Math.max(0, gy - 1); b <= Math.min(H - 1, gy + 1); b++) for (let a = Math.max(0, gx - 1); a <= Math.min(W - 1, gx + 1); a++) for (let j = headM[b * W + a]; j >= 0; j = nextM[j]) {
        if (j === i || j >= S.mn) continue;
        const dx = x - m.x[j], dy = y - m.y[j], dd = dx * dx + dy * dy, R = mine + GIRTH[m.type[j]];
        if (dd < R * R && dd > 1e-6) { const D = Math.sqrt(dd), w = 5 * (1 - D / R) / D; ax += dx * w; ay += dy * w; }
      }
      if (x < 1.2) ax += 2.5; else if (x > W - 1.2) ax -= 2.5;
      if (y < 1.2) ay += 2.5; else if (y > H - 1.2) ay -= 2.5;
      const n = Math.hypot(ax, ay) || 1, go = Math.min(1, n);
      const slow = m.busy[i] > 0 && type < BCELL ? .3 : 1;
      m.vx[i] = m.vx[i] * .8 + ax / n * go * v * slow * .2; m.vy[i] = m.vy[i] * .8 + ay / n * go * v * slow * .2;
      const nx = clamp(x + m.vx[i] * DT, .1, W - .1), ny = clamp(y + m.vy[i] * DT, .1, H - .1);
      // White cells do not cross the lining into a crypt; phages do.
      if (type !== PHAGE && lum[at(nx, ny)] > .5 && lum[g] <= .5) { m.vx[i] *= -.5; m.vy[i] *= -.5; continue; }
      m.x[i] = nx; m.y[i] = ny;
    }
  }
  function eatP(i, j, big, g) {
    const coat = p.coat[j];
    blame(p.strain[j], coat > .35 ? 0 : big ? 1 : 2);
    present(p.sx[j], p.sy[j], big ? 1 : .35);
    m.busy[i] = big ? 6 : 3.5; m.fed[i]++; m.sx[i] = p.sx[j]; m.sy[i] = p.sy[j];
    if (!big) { m.life[i] -= 22; if (!off.alarm) alarm[g] += .02; if (own[g] >= 0) hurt[own[g]] += .003; }
    delP(j);
  }

  // Granulomas: macrophages wall in a waxcoat they cannot digest.
  function wall(j, x, y) {
    for (const g of S.lumps) if ((g.x - x) ** 2 + (g.y - y) ** 2 < 9) { if (g.held < 14) { g.held++; g.wall = Math.min(1, g.wall + .04); delP(j); } return; }
    if (S.lumps.length >= GM) return;
    S.lumps.push({ x: p.x[j], y: p.y[j], strain: p.strain[j], sx: p.sx[j], sy: p.sy[j], held: 1, wall: .5, t: S.t });
    say('granuloma', { strain: S.strains[p.strain[j]]?.id, kind: 1, x: p.x[j] / W, y: p.y[j] / H });
    delP(j);
  }
  function lumps() { // every 2 s
    for (let k = S.lumps.length - 1; k >= 0; k--) {
      const g = S.lumps[k], gi = at(g.x, g.y);
      let guards = 0;
      for (let i = 0; i < S.mn; i++) if (m.type[i] === MACRO && (m.x[i] - g.x) ** 2 + (m.y[i] - g.y) ** 2 < 12) guards++;
      scent[gi] += .02;
      g.wall += .0016 * Math.min(3, guards) * (1 - g.wall) - .0011 * (1 + 2 * calm[gi] + heat[gi]);
      if (rng.chance(.00035 * guards)) { g.held--; blame(g.strain, 1); }
      if (g.held <= 0) { S.lumps.splice(k, 1); continue; }
      if (g.wall < .12) {
        S.lumps.splice(k, 1);
        for (let a = 0; a < g.held; a++) bud(1, g.x + rng.gauss() * .6, g.y + rng.gauss() * .6, g.sx, g.sy, g.strain, .8);
        say('relapse', { strain: S.strains[g.strain]?.id, kind: 1, x: g.x / W, y: g.y / H });
      }
    }
  }

  // ---- tissue ----
  function tissue() { // every 4 ticks, dt = 2 s
    const dt = 4 * DT;
    for (let i = 0; i < nc; i++) {
      const g = cg[i], o = o2[g], a = alarm[g], hot = heat[g], q = calm[g];
      if (c.size[i] <= 0) { // a gap: rot first, then a neighbour divides into it
        c.rot[i] = Math.max(0, c.rot[i] - .0035 * dt);
        let live = 0;
        for (const k of near[i]) if (c.size[k] > .8 && c.hp[k] > .45) live++;
        if (c.rot[i] < .35 && live && rng.chance(dt * .0075 * live * o * (1 + 1.5 * Math.min(1, q)) / (1 + 1.2 * a))) { c.size[i] = .12; c.hp[i] = .55; c.born[i] = S.t / TPS; c.vst[i] = -1; c.vir[i] = 0; c.lat[i] = 0; }
        hurt[i] = 0;
        continue;
      }
      if (c.old[i] <= 0) c.old[i] = rng.range(3000, 9000);
      if ((c.old[i] -= dt * (1 + (1 - c.hp[i]))) <= 0 && c.size[i] >= 1 && c.vst[i] < 0) { c.hp[i] = 0; c.size[i] = 0; c.rot[i] = .4; hurt[i] = 0; continue; } // a worn-out cell bows out quietly
      const sup = o / (o + .16);
      c.size[i] = Math.min(1, c.size[i] + dt * .006 * sup);
      const burn = Math.max(0, a - .22);
      c.hp[i] += dt * (.0068 * sup * (1 - c.hp[i]) * (1 + 1.2 * Math.min(1, q)) - .0022 * burn - .0022 * Math.max(0, hot - .35) - (o < .09 ? .004 * (1 - o / .09) : 0)) - hurt[i];
      if (!off.alarm && hurt[i] > .002) alarm[g] += Math.min(.05, 3 * hurt[i]);
      hurt[i] = 0;
      if (c.vst[i] >= 0) {
        if (c.lat[i]) { if (rng.chance(dt * .0012 * depth() * (1.25 - cover(c.vsx[i], c.vsy[i])))) { c.lat[i] = 0; say('relapse', { strain: S.strains[c.vst[i]]?.id, kind: 2, x: slots[i][0] / W, y: slots[i][1] / H }); } }
        else {
          c.vir[i] += dt * .0125 * (1 - .45 * Math.min(1, hot)) / (1 + 1.2 * a);
          if (c.vir[i] > .5 && !off.alarm) alarm[g] += .0035 * dt;
          if (c.vir[i] >= 1) {
            const k = c.vst[i], st = S.strains[k];
            c.vst[i] = -1; c.vir[i] = 0; c.hp[i] = -1;
            if (st) { st.cells++; for (let a2 = 0; a2 < 7; a2++) bud(2, slots[i][0] + rng.gauss() * 1.1, slots[i][1] + rng.gauss() * 1.1, c.vsx[i], c.vsy[i], k, 1); }
          }
        }
      }
      if (c.hp[i] <= 0) {
        c.hp[i] = 0; c.size[i] = 0; c.rot[i] = 1; c.vst[i] = -1; c.vir[i] = 0; c.lat[i] = 0;
        food[g] += .3; if (!off.alarm) alarm[g] += .22;
        if (world.bleeds[i]) S.blood = Math.max(.35, S.blood - .012);
        for (let j = headP[g]; j >= 0; j = nextP[j]) if (j < S.pn) { const s = S.strains[p.strain[j]]; if (s && !p.st[j]) { s.cells++; break; } }
      }
    }
  }

  // ---- things the player has planted ----
  function planted() { // every 10 s
    let dirty = false;
    for (let k = S.caps.length - 1; k >= 0; k--) {
      const q = S.caps[k];
      let o = 0;
      for (let j = 1; j <= 4; j++) o += o2[at(q.x + (q.x2 - q.x) * j / 4, q.y + (q.y2 - q.y) * j / 4)] / 4;
      // A vessel nobody needs withers.
      q.flow = clamp(q.flow + (o < .58 ? .012 : -.004), 0, 1);
      dirty = true;
      if (q.flow <= .02) S.caps.splice(k, 1);
    }
    if (dirty) plumb();
    for (let k = S.nodes.length - 1; k >= 0; k--) {
      const q = S.nodes[k], g = at(q.x, q.y);
      q.grow += .01 * ((o2[g] > .2 ? 1 : -1) * (1 - q.grow) - .55 * S.nodes.length * q.grow * .5 - .8 * alarm[g] * q.grow);
      o2[g] *= .9;
      if (q.grow < .02) S.nodes.splice(k, 1);
    }
  }

  function income() { // once a second
    let q = 0, fr = 0, fed = 0;
    for (let i = 0; i < nc; i++) if (inside[i]) q += c.hp[i] * c.size[i] * o2[cg[i]] / (o2[cg[i]] + .2);
    for (const i of lcells) { const f = Math.min(1, f0[i] + f1[i] + f2[i]); fr += f; fed += f * Math.min(1, fibre[i]); } // mats turn fibre into food for the cells
    q /= nIn; fr /= lcells.length; fed /= lcells.length;
    S.quality = q; S.cover = fr;
    const v = 3.4 * Math.max(0, q - .3) * (.35 + fr + 1.2 * fed);
    S.vigour += v; S.earned += v; S.rate = v * TPS / 2;
  }

  function mood() { // every 10 s: name what the drop is going through
    const M = metrics();
    const L = S.last;
    const flip = (k, on, offAt, v) => { if (!L[k] && v > on) { L[k] = 1; return 1; } if (L[k] && v < offAt) { L[k] = 0; return -1; } return 0; };
    let f = flip('storm', .34, .2, M.alarm);
    if (f) say(f > 0 ? 'storm' : 'quiet');
    f = flip('siege', 130, 60, S.awake ?? 0);
    if (f) say(f > 0 ? 'outbreak' : 'cleared');
    const s = [0, 0, 0];
    for (const i of lcells) { s[0] += f0[i]; s[1] += f1[i]; s[2] += f2[i]; }
    const top = s.indexOf(Math.max(...s));
    if (s[top] > 1.25 * s[(top + 1) % 3] && s[top] > 1.25 * s[(top + 2) % 3] && L.top !== top) { L.top = top; say('bloom', { friend: top }); }
  }

  function tick() {
    const t = ++S.t;
    if (t & 1) fieldsA(); else fieldsB();
    invaders();
    whites();
    if (t % 4 === 0) learnShapes();
    if (t % 4 === 1) tissue();
    if (t % 4 === 3) lumps();
    if (t % 2 === 0) { recruit(); income(); }
    if (t % 20 === 10) census();
    if (t % 20 === 0) { planted(); mood(); for (const k in S.tire) if ((S.tire[k] *= .93) < .01) delete S.tire[k]; }
    S.blood += (1 - S.blood) * .0003;
    // Something always finds a way in: a cough, a scratch, a meal.
    if ((S.due -= DT * (1 + .12 * S.caps.length)) <= 0) { S.due = rng.range(400, 800); arrive(5 + rng.int(6), turn(S.kinds, 3), rng.chance(.55)); }
  }

  function metrics() {
    let ts = 0, ox = 0, al = 0, no = 0, fr = 0, a = 0, b = 0, d = 0, cov = 0, held = 0;
    for (let i = 0; i < nc; i++) if (inside[i]) { ts += c.hp[i] * c.size[i]; ox += o2[cg[i]]; }
    for (let i = 0; i < N; i++) if (own[i] >= 0) { al += alarm[i]; no++; }
    for (const i of lcells) { a += f0[i]; b += f1[i]; d += f2[i]; }
    fr = (a + b + d) / lcells.length;
    let hsum = 0;
    for (const v of [a, b, d]) { const q = v / (a + b + d + 1e-9); if (q > 1e-6) hsum -= q * Math.log(q); }
    for (let i = 0; i < mem.length; i++) { if (mem[i] > .12) cov++; if (ab[i] > .333) held++; }
    let inv = S.pn, seen = 0;
    for (let i = 0; i < nc; i++) if (c.vst[i] >= 0) inv++;
    for (const g of S.lumps) inv += g.held;
    for (const s of S.strains) if (s && s.n + s.z) seen++;
    return { tissue: ts / nIn, oxygen: ox / nIn, invaders: inv, strains: seen, friends: fr, mix: Math.exp(hsum), alarm: al / no, cover: held / ab.length, memory: cov / mem.length };
  }

  // ---- hands ----
  const price = (id) => TOOLS[id].cost * (1 + (S.tire[id] ?? 0)) ** 2;
  const blot = (f, x, y, r, amt, top) => {
    const x0 = Math.max(0, x - r | 0), x1 = Math.min(W - 1, x + r | 0), y0 = Math.max(0, y - r | 0), y1 = Math.min(H - 1, y + r | 0);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const w = 1 - ((i + .5 - x) ** 2 + (j + .5 - y) ** 2) / (r * r); if (w > 0) f[j * W + i] += amt * w * Math.max(0, 1 - f[j * W + i] / top); }
  };
  const hands = {
    call(x, y) { blot(alarm, x, y, 3.2, off.alarm ? 0 : .3, .9); blot(scent, x, y, 3.2, .5, 1.5); return true; },
    feed(x, y) { blot(fibre, x, y, 4.2, .9, 1.6); blot(food, x, y, 3, .12, 1.5); return true; },
    soothe(x, y) { blot(calm, x, y, 4, .6, 1.4); return true; },
    warm(x, y) { blot(heat, x, y, 4.2, .6, 1.2); return true; },
    show(x, y, u, v) {
      present(u, v, 5);
      if (S.clones.length < BM) S.clones.push({ x: clamp(u + rng.gauss() * .02, 0, 1), y: clamp(v + rng.gauss() * .02, 0, 1), n: .22, m: .1, t: S.t });
      for (const s of S.strains) if (s && (s.cx - u) ** 2 + (s.cy - v) ** 2 < .012) s.show = 1;
      return true;
    },
    sprout(x, y, u, v) {
      if (S.caps.length >= 8) return false;
      const x2 = u * W, y2 = v * H, L = Math.hypot(x2 - x, y2 - y);
      if (L < 2) return false;
      // It must grow out of something that already carries blood.
      const from = (q, z) => { let b = null, bd = 9; for (const i of vcells) { const d = (i % W + .5 - q) ** 2 + ((i / W | 0) + .5 - z) ** 2; if (d < bd) { bd = d; b = [i % W + .5, (i / W | 0) + .5]; } } for (const k of S.caps) for (const [a, e] of [[k.x, k.y], [k.x2, k.y2]]) { const d = (a - q) ** 2 + (e - z) ** 2; if (d < bd) { bd = d; b = [a, e]; } } return b; };
      let a = from(x, y), ex = x2, ey = y2;
      if (!a) { a = from(x2, y2); ex = x; ey = y; }
      if (!a) return false;
      const len = Math.hypot(ex - a[0], ey - a[1]);
      if (len < 1.5) return false;
      const k = Math.min(1, 13 / len);
      S.caps.push({ x: a[0], y: a[1], x2: a[0] + (ex - a[0]) * k, y2: a[1] + (ey - a[1]) * k, flow: .25, bend: r3(rng.range(-1, 1)), t: S.t });
      plumb();
      return true;
    },
    phage(x, y) { for (let i = 0; i < 8; i++) addM(PHAGE, x + rng.gauss(), y + rng.gauss(), rng.range(150, 420)); return true; },
    follicle(x, y) {
      const g = at(x, y);
      if (S.nodes.length >= 5 || own[g] < 0 || S.nodes.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 16)) return false;
      S.nodes.push({ x, y, grow: .15, t: S.t });
      return true;
    },
  };
  function actions() {
    const out = [];
    for (const id in TOOLS) if (id === 'call' || has(id)) out.push({ id, label: id, cost: price(id), ready: S.vigour >= price(id) });
    for (const q of LEARN.filter((q) => !has(q.id)).slice(0, 2)) out.push({ id: 'learn-' + q.id, label: q.id, cost: q.cost, ready: S.vigour >= q.cost });
    return out;
  }
  function act(id, args) {
    id = String(id);
    args = args && typeof args === 'object' ? args : {};
    if (id.startsWith('learn-')) {
      const q = LEARN.filter((z) => !has(z.id)).slice(0, 2).find((z) => 'learn-' + z.id === id);
      if (!q || S.vigour < q.cost) return false;
      S.vigour -= q.cost;
      S.known.push(q.id);
      if (q.id === 'sentry') for (let i = 0; i < 3; i++) { const [x, y] = door(0); addM(SENTRY, x, y, rng.range(1500, 3000)); }
      if (q.id === 'killer') for (let i = 0; i < 3; i++) { const [x, y] = door(1); addM(KILLER, x, y, rng.range(500, 1100)); }
      if (q.id === 'weaver') for (let k = 0; k < 6; k++) weave[rng.pick(lcells)] = .6;
      say('learned', { what: q.id });
      return true;
    }
    if (!Object.hasOwn(TOOLS, id) || (id !== 'call' && !has(id))) return false;
    const cost = price(id);
    if (S.vigour < cost) return false;
    if (!hands[id](frac(args.x) * W, frac(args.y) * H, id === 'show' ? frac(args.x) : frac(args.x2), id === 'show' ? frac(args.y) : frac(args.y2))) return false;
    S.vigour -= cost;
    S.tire[id] = (S.tire[id] ?? 0) + TOOLS[id].tire;
    return true;
  }

  function shock(name) {
    if (name === 'wound') {
      const a = rng.range(0, Math.PI), cx = rng.range(.35, .65) * W, cy = rng.range(.35, .65) * H;
      const far = (i) => Math.abs((slots[i][0] - cx) * Math.sin(a) - (slots[i][1] - cy) * Math.cos(a)), edge = slots.map((_, i) => far(i)).sort((q, w) => q - w)[nc * .58 | 0];
      for (let i = 0; i < nc; i++) if (far(i) < edge) { c.hp[i] = 0; c.size[i] = 0; c.rot[i] = 1; c.vst[i] = -1; c.lat[i] = 0; food[cg[i]] += .4; if (!off.alarm) alarm[cg[i]] += .5; }
      S.blood = Math.max(.35, S.blood - .4); S.flow = .12; // vessels clamp down to stop the bleeding
    }
    if (name === 'flood') for (let k = 0; k < 8; k++) arrive(34);
    if (name === 'purge') {
      for (let i = 0; i < N; i++) { f0[i] *= .06; f1[i] *= .06; f2[i] *= .06; }
      for (let i = S.pn - 1; i >= 0; i--) if (p.kind[i] < 2 && !p.st[i] && rng.chance(.85)) { blame(p.strain[i], 8); delP(i); }
    }
    if (name === 'amnesia') { S.clones.length = 0; ab.fill(0); remember(); }
  }

  // What is under the finger? Pure.
  function look(fx, fy, id) { // with an id: that agent or nothing
    const x = frac(fx) * W, y = frac(fy) * H, g = at(x, y);
    let best = null, bd = 1e9;
    const offer = (d, r, o) => { if (id ? o.id === id : d < r * r && d / (r * r) < bd) { bd = d / (r * r); best = o; } };
    for (let i = 0; i < S.pn; i++) offer((p.x[i] - x) ** 2 + (p.y[i] - y) ** 2, .75, { what: 'invader', i, id: p.id[i], kind: p.kind[i], asleep: !!p.st[i], coat: p.coat[i], hunger: 1 - p.e[i], strain: S.strains[p.strain[i]]?.id, sx: p.sx[i], sy: p.sy[i], x: p.x[i] / W, y: p.y[i] / H });
    for (let i = 0; i < S.mn; i++) offer((m.x[i] - x) ** 2 + (m.y[i] - y) ** 2, m.type[i] === MACRO ? 1.5 : 1.1, { what: 'white', i, id: m.id[i], type: m.type[i], life: m.life[i], fed: m.fed[i], busy: m.busy[i] > 0, sx: m.sx[i], sy: m.sy[i], x: m.x[i] / W, y: m.y[i] / H });
    for (const q of S.lumps) offer((q.x - x) ** 2 + (q.y - y) ** 2, 1.8, { what: 'granuloma', held: q.held, wall: q.wall, strain: S.strains[q.strain]?.id, x: q.x / W, y: q.y / H });
    for (const q of S.nodes) offer((q.x - x) ** 2 + (q.y - y) ** 2, 2, { what: 'follicle', grow: q.grow, x: q.x / W, y: q.y / H });
    if (best || id) return best;
    const env = { alarm: alarm[g], calm: calm[g], o2: o2[g], heat: heat[g], food: food[g], x: x / W, y: y / H };
    if (ves[g] > .5) return { what: 'blood', blood: S.blood, ...env };
    if (lum[g] > .5) { const f = [f0[g], f1[g], f2[g]], t = f.indexOf(Math.max(...f)); return { what: 'friends', friend: t, cover: f[0] + f[1] + f[2], share: f, weave: weave[g], ...env }; }
    const s = own[g];
    if (s < 0) return { what: 'matrix', ...env };
    if (c.size[s] <= 0) return { what: 'gap', slot: s, rot: c.rot[s], ...env, x: slots[s][0] / W, y: slots[s][1] / H };
    return { what: 'tissue', slot: s, hp: c.hp[s], size: c.size[s], vir: c.vir[s], lat: c.lat[s], strain: c.vst[s] >= 0 ? S.strains[c.vst[s]]?.id : 0, age: S.t / TPS - c.born[s], ...env, x: slots[s][0] / W, y: slots[s][1] / H };
  }

  return {
    state: S, world, mem, per, // read-only, for the view
    cover, look, strain: byId2,
    tick, metrics, actions, act, shock,
    drainEvents() { const e = events; events = []; return e; },
    progress: () => ({ score: S.earned, unlocks: S.known.slice(), collection: S.plates }),
    save() {
      const o = { ...S, rng: rng.state(), p: {}, m: {}, c: {} };
      for (const f of FIELDS) o[f] = b64(S[f]);
      for (const k in p) o.p[k] = b64(p[k].subarray(0, S.pn));
      for (const k in m) o.m[k] = b64(m[k].subarray(0, S.mn));
      for (const k in c) o.c[k] = b64(c[k]);
      o.ab = b64(ab); o.ag = b64(ag);
      return JSON.stringify(o);
    },
    _start() { for (let k = 0; k < 9; k++) { const s = rng.pick(slots); addM(MACRO, s[0], s[1], rng.range(1200, 4200)); } for (let k = 0; k < 4; k++) { const s = rng.pick(slots); addM(BCELL, s[0], s[1], 400); }; for (let k = 0; k < 14; k++) S.clones.push({ x: rng.next(), y: rng.next(), n: .035, m: 0, t: 0 }); arrive(5, 0, true); arrive(4, 2, true); },
  };
  function byId2(id) { return S.strains.find((s) => s && s.id === id) ?? S.guide.find((g) => g.id === id) ?? null; }
}

// ---- bots ----
function hottest(sim) {
  const { p, pn } = sim.state, n = new Map();
  let best = 0, bx = .5, by = .5;
  for (let i = 0; i < pn; i++) if (!p.st[i]) { const k = (p.y[i] / 3 | 0) * 16 + (p.x[i] / 3 | 0), v = (n.get(k) ?? 0) + 1; n.set(k, v); if (v > best) { best = v; bx = p.x[i] / W; by = p.y[i] / H; } }
  return { n: best, x: bx, y: by };
}
export const bots = {
  greedy(sim, rng) {
    const S = sim.state, M = sim.metrics(), acts = sim.actions(), can = (id) => acts.find((a) => a.id === id && a.ready);
    const next = acts.find((a) => a.id.startsWith('learn-'));
    if (next?.ready) return sim.act(next.id);
    const purse = .05 * (next?.cost ?? 9000), ok = (id) => { const a = can(id); return a && a.cost < purse && rng.chance(.12); };
    const h = hottest(sim);
    let top = null;
    for (const s of S.strains) if (s && s.n > 6 && (!top || s.n > top.n)) top = s;
    if (top && ok('show') && sim.cover(top.cx, top.cy) < .4) return sim.act('show', { x: top.cx, y: top.cy });
    if (h.n > 6 && ok('call')) sim.act('call', h);
    if (h.n > 9 && ok('warm')) sim.act('warm', h);
    if (h.n > 9 && ok('phage')) sim.act('phage', h);
    if (M.alarm > .16 && h.n < 6 && ok('soothe')) sim.act('soothe', { x: rng.next(), y: rng.next() });
    if (M.friends < .95 && ok('feed')) { let i = rng.pick(sim.world.lcells); for (let k = 0; k < 5; k++) { const j = rng.pick(sim.world.lcells), c = (q) => S.f0[q] + S.f1[q] + S.f2[q]; if (c(j) > .06 && c(j) < c(i)) i = j; } sim.act('feed', { x: (i % W + .5) / W, y: ((i / W | 0) + .5) / H }); }
    if (S.caps.length < 4 && ok('sprout')) {
      let low = 0;
      const { cg, slots, nc, inside } = sim.world;
      for (let i = 0; i < nc; i++) if (inside[i] && S.o2[cg[i]] < S.o2[cg[low]]) low = i;
      const v = rng.pick(sim.world.vcells);
      sim.act('sprout', { x: (v % W + .5) / W, y: ((v / W | 0) + .5) / H, x2: slots[low][0] / W, y2: slots[low][1] / H });
    }
    if (S.nodes.length < 2 && ok('follicle')) sim.act('follicle', { x: rng.next(), y: rng.next() });
  },
  griefer(sim, rng) {
    const h = hottest(sim), at = { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next() };
    for (const a of sim.actions()) if (a.ready && a.id.startsWith('learn-')) sim.act(a.id);
    sim.act('soothe', h); sim.act('feed', h); sim.act('warm', at); sim.act('call', at); sim.act('show', { x: .02, y: .02 });
    sim.act('sprout', at); sim.act('phage', at); sim.act('follicle', at);
  },
};
