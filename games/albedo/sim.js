import { makeRng } from '../../shared/rng.js';
import { grid, terrain, seabed } from './globe.js';
import { GENERA, latin, placeName } from './names.js';

export const YEAR = 180;
const TPS = 4, SLICES = 4, SLOTS = 160, BINS = 48, SHEETS = 300;
export const REC = { cols: 240, bands: 20, every: 60 };

export const meta = {
  id: 'albedo', title: 'Albedo', tagline: 'A small world that keeps itself warm with flowers.',
  ticksPerSecond: TPS, warmup: 1800, botEvery: 5, offlineCap: 8 * 3600, cycle: YEAR,
  vitals: {
    temperature: { lo: -6.5, hi: 28.5, desc: 'mean warmth of the air, °C' },
    ice: { lo: 0.018, hi: 0.56, desc: 'share of the globe under ice' },
    carbon: { lo: 0.15, hi: 4, desc: 'carbon in the air, 1 = the first day' },
    bloom: { lo: 0.2, hi: 0.68, desc: 'flower cover on open land' },
    colours: { lo: 1.5, hi: 12, desc: 'flower colours sharing the ground, counted evenly' },
    herds: { lo: 0.012, hi: 0.125, desc: 'grazers per meadow' },
    plankton: { lo: 0.018, hi: 0.3, desc: 'plankton in open water' },
    paleness: { lo: 0.09, hi: 0.62, desc: 'mean reflectance of the flowers' },
  },
  forces: {
    weathering: 'warm rain on bare rock takes carbon out of the air',
    glare: 'ice throws sunlight back',
    colour: 'dark flowers soak up sun, pale ones refuse it',
    blight: 'a common flower breeds its own blight',
    grazing: 'herds and krill eat what blooms',
    seeding: 'plankton and forests make cloud',
    volcanism: 'the deep breathes carbon out',
  },
  worlds: {
    everdawn: { title: 'Everdawn', desc: 'The star never moves. Life keeps to a ring between the scorched side and the frozen one.', vitals: { temperature: { lo: -8, hi: 24 }, ice: { lo: 0.3, hi: 0.78 }, carbon: { lo: 0.1, hi: 4 }, bloom: { lo: 0.1, hi: 0.68 }, herds: { lo: 0.008, hi: 0.13 }, paleness: { lo: 0.15, hi: 0.7 } } },
    driftmead: { title: 'Driftmead', desc: 'All sea. Meadows float on it, drift, meet and tear.', vitals: { temperature: { lo: -2, hi: 30 }, ice: { lo: 0, hi: 0.4 }, carbon: { lo: 0.08, hi: 4 }, bloom: { lo: 0.16, hi: 0.8 }, colours: { lo: 1.2, hi: 12 }, herds: { lo: 0.012, hi: 0.14 } } },
  },
  shocks: {
    impact: 'a rock from the sky: fire, then a dust winter',
    blightfall: 'a blight that spares almost nothing',
    outpouring: 'every volcano at once',
  },
};

// What differs from ground to ground. Everything else is the same physics.
export const WORLDS = {
  home: { sea: 0.48, sun: 340, air: 0, thirst: 25, sway: [0.12, 0.06, 0.014], weather: 0.0048, vent: 0.00115, erupt: 0.38 },
  everdawn: { locked: true, sea: 0.42, pull: 0.3, sun: 560, air: 112, thirst: 420, sway: [0.03, 0.02, 0.01], weather: 0.0048, vent: 0.0012, erupt: 0.38 },
  driftmead: { raft: true, sun: 335, air: 0, wind: 2.5, thirst: 25, sway: [0.085, 0.045, 0.014], weather: 0.0048, vent: 0.0012, erupt: 0.38 },
};
const POD = 300, CROSS = 120;

export const UNLOCKS = [
  { id: 'herd', label: 'Woolly herd', cost: 45 },
  { id: 'acorn', label: 'Acorns', cost: 200 },
  { id: 'wake', label: 'Wake a volcano', cost: 500 },
  { id: 'whale', label: 'Whales', cost: 1100 },
  { id: 'comet', label: 'Ice comet', cost: 1800 },
  { id: 'moth', label: 'Lantern moths', cost: 2600 },
  { id: 'tilt', label: 'Lean the axis', cost: 3400 },
  { id: 'glass', label: 'Burning glass', cost: 4200 },
  { id: 'moon', label: 'A moon', cost: 4800 },
  { id: 'ring', label: 'A ring', cost: 5300 },
  { id: 'pod', label: 'A seed pod', cost: 5800 },
  { id: 'steeple', label: 'Steeple flower', cost: 6300 },
];
const COST = { sow: 6, herd: 25, acorn: 30, wake: 60, whale: 90, comet: 120, moth: 80, tilt: 100, glass: 15, steeple: 240 };

const F32 = ['T', 'W', 'K', 'ice', 'F', 'B', 'G', 'wood', 'rot', 'cone'];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (x, d) => (Number.isFinite(+x) ? +x : d);
const wrap1 = (x) => x - Math.floor(x);

const b64 = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let o = ''; for (let i = 0; i < u.length; i += 8190) o += btoa(String.fromCharCode(...u.subarray(i, i + 8190))); return o; };
const unb64 = (str, Type) => { const b = atob(str), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Type(u.buffer); };

// What a traveller takes along; the rest stays on the ground.
const KIT = ['owned', 'sheets', 'pressed', 'uid', 'packet', 'pollen', 'life', 'use', 'trips'];

export const createSim = ({ seed = 1, ablate = [], world } = {}) => traveller(fresh(seed, ablate, Object.hasOwn(WORLDS, world ?? '') ? world : 'home'));
export const loadSim = (str) => traveller(thaw(JSON.parse(str)));

const relief = (id, seed) => (WORLDS[id].raft ? seabed(seed) : terrain(seed, WORLDS[id].sea, WORLDS[id].pull));

function fresh(seed, ablate, world, kit = {}) {
  const { n: N, pos, lat, nb } = grid(), rng = makeRng(seed), raft = WORLDS[world].raft;
  const A = {};
  for (const f of F32) A[f] = new Float32Array(N);
  A.lin = new Int16Array(N).fill(-1); A.fire = new Uint8Array(N); A.raft = new Int16Array(raft ? N : 0);
  const elev = relief(world, seed);
  const s = {
    seed, ablate, world, t: 0, C: 1, S: 1, tilt: 0.38, lean: 0, noise: 0, haze: 0, litter: 0, sea: 0, broth: 1, pollen: 0, life: 0, uid: 0, pressed: 0, trips: 0,
    owned: [], use: {}, L: new Array(SLOTS).fill(null), sheets: [], sites: [], whales: [], moths: [], steeples: [], moon: 0,
    phase: [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()], flags: {}, places: [], packet: null, rec: 0, last: {}, budget: {}, stat: {}, founders: [], other: {}, sparks: 0, sparkAt: 0, ...kit,
  };
  // Volcano sites: spread out, about half of them under shallow water.
  for (let tries = 0; s.sites.length < 9 && tries < 4000; tries++) {
    const c = rng.int(N), e = elev[c];
    if (!raft && !(e > 0.12 || (e < -0.06 && e > -0.3))) continue;
    if (s.sites.every((v) => dot(pos, v.c, c) < Math.cos(0.7))) s.sites.push({ c, p: rng.next(), on: 0 });
  }
  for (let i = 0; i < 26; i++) s.places.push({ c: rng.int(N), h: rng.int(1 << 20) });
  for (let c = 0; c < N; c++) {
    const l = WORLDS[world].locked ? 1.15 - pos[c * 3 + 2] : Math.abs(lat[c]);
    A.T[c] = 27 - 42 * Math.sin(Math.min(l, 1.57)) ** 2; A.K[c] = 0.4; A.F[c] = 0.6; A.W[c] = 0.4;
    if (elev[c] <= 0) { A.B[c] = 0.03; A.G[c] = 0.036; }
    A.ice[c] = A.T[c] < -4 ? 0.4 : 0;
  }
  s.rng = rng.state();
  const sim = build(s, A, elev);
  sim.found();
  return sim;
}

function thaw({ fields, ...s }) {
  const A = {};
  for (const f of F32) A[f] = unb64(fields[f], Float32Array);
  A.lin = unb64(fields.lin, Int16Array); A.fire = unb64(fields.fire, Uint8Array); A.raft = unb64(fields.raft, Int16Array);
  const sim = build(s, A, relief(s.world, s.seed));
  sim.world.record.set(unb64(fields.record, Uint8Array));
  return sim;
}

// One planet at a time is awake. The others keep in the state as they were left.
function traveller(at) {
  const travel = ({ world, seeds } = {}) => {
    const s = at.state;
    if (typeof world !== 'string' || !Object.hasOwn(WORLDS, world) || world === s.world || !s.owned.includes('pod') || s.pollen < POD) return false;
    const load = at.load(seeds);
    s.pollen -= POD; s.trips++;
    const kit = Object.fromEntries(KIT.map((k) => [k, s[k]])), { [world]: there, ...other } = s.other, left = at.freeze();
    for (const k of [...KIT, 'other']) delete left[k];
    other[s.world] = left;
    at = there ? thaw({ ...there, ...kit, other }) : fresh((s.seed * 31 + world.length * 7919) >>> 0, s.ablate, world, { ...kit, other });
    at.land(load);
    return true;
  };
  const sim = { act: (id, a) => (id === 'travel' ? travel(a && typeof a === 'object' ? a : {}) : at.act(id, a)), save: () => JSON.stringify(at.freeze()) };
  for (const k of ['world', 'state']) Object.defineProperty(sim, k, { get: () => at[k], enumerable: true });
  for (const k of ['tick', 'metrics', 'drainEvents', 'actions', 'look', 'shock', 'progress', 'cellAt', 'place', 'latin', 'crossing', 'fare']) sim[k] = (...a) => at[k](...a);
  return sim;
}

const dot = (p, a, b) => p[a * 3] * p[b * 3] + p[a * 3 + 1] * p[b * 3 + 1] + p[a * 3 + 2] * p[b * 3 + 2];

function build(s, A, elev) {
  const { n: N, pos, lat, nb, up: tradeUp, up2: tradeUp2 } = grid(), P = WORLDS[s.world], { locked, raft } = P;
  const rng = makeRng(s.rng), off = (f) => s.ablate.includes(f);
  const { T, W, K, ice, F, B, G, wood, rot, cone, lin, fire, raft: label } = A;
  const noWeather = off('weathering'), noGlare = off('glare'), noColour = off('colour'), noBlight = off('blight'), noGraze = off('grazing'), noSeed = off('seeding'), noVolcano = off('volcanism');
  const record = new Uint8Array(REC.cols * REC.bands * 3);
  const sinBin = new Uint8Array(N), q = new Float32Array(BINS), sun = new Float32Array(N), up = Int32Array.from(tradeUp), up2 = Int32Array.from(tradeUp2), upwell = new Float32Array(N), belt = new Float32Array(N), snowy = new Float32Array(N);
  for (let c = 0; c < N; c++) {
    sinBin[c] = Math.min(BINS - 1, Math.floor((pos[c * 3 + 1] * 0.5 + 0.5) * BINS));
    let coast = 0;
    belt[c] = 0.012 + 0.07 * Math.cos(3 * lat[c]) ** 2; // dry where the air sinks
    snowy[c] = 0.2 * Math.sin(3 * lat[c]) ** 2 * (Math.abs(lat[c]) < 0.95 ? 1 : 0); // and ice there stays bare, blue and darker
    for (let k = 0; k < 6; k++) if (elev[nb[c * 6 + k]] > 0) coast++;
    upwell[c] = 0.25 + 0.5 * Math.exp(-((lat[c] / 0.12) ** 2)) + 0.6 * Math.abs(Math.sin(lat[c])) ** 2 + (coast ? 0.55 : 0);
    if (locked) { // air rises under the star, flows to the night and drops its rain on the way
      const z = pos[c * 3 + 2], rank = [0, 1, 2, 3, 4, 5].map((k) => nb[c * 6 + k]).sort((a, b) => pos[b * 3 + 2] - pos[a * 3 + 2]);
      up[c] = rank[0]; up2[c] = rank[1]; snowy[c] = 0; belt[c] = 0.018 + 0.085 * Math.exp(-(((z - 0.18) / 0.40) ** 2));
      upwell[c] = 0.25 + 0.8 * Math.exp(-(((z - 0.25) / 0.3) ** 2)) + (coast ? 0.45 : 0);
    }
  }
  const fam = new Float32Array(SLOTS), rare = new Float32Array(SLOTS).fill(1), la = new Float32Array(SLOTS), ld = new Float32Array(SLOTS), lw = new Float32Array(SLOTS), leff = new Float32Array(SLOTS), count = new Int32Array(SLOTS);
  const cache = (i) => { const l = s.L[i]; if (l) { la[i] = l.a; lw[i] = l.w; ld[i] = l.d; leff[i] = Math.max(0.05, 1 - 1.1 * ((l.w - 16) / 11) ** 2); } };
  for (let i = 0; i < SLOTS; i++) { cache(i); count[i] = s.L[i]?.n ?? 0; }
  let events = [];
  const seconds = () => s.t / TPS;
  const say = (type, c, extra) => events.push({ type, t: seconds(), c, ...extra });

  const nearest = (x, y, z) => { let b = 0, bd = -2; for (let c = 0; c < N; c++) { const d = pos[c * 3] * x + pos[c * 3 + 1] * y + pos[c * 3 + 2] * z; if (d > bd) { bd = d; b = c; } } return b; };
  const cellAt = (x, y) => {
    const lon = wrap1(num(x, 0.5)) * 2 * Math.PI, col = clamp(num(y, 0.5), 0, 1) * Math.PI;
    return nearest(Math.sin(col) * Math.sin(lon), Math.cos(col), Math.sin(col) * Math.cos(lon));
  };
  const disc = (c, r) => { const out = [], k = Math.cos(r); for (let i = 0; i < N; i++) if (dot(pos, c, i) > k) out.push(i); return out; };
  const place = (c) => {
    let b = 0, bd = -2;
    for (let i = 0; i < s.places.length; i++) { const d = dot(pos, c, s.places[i].c); if (d > bd) { bd = d; b = i; } }
    return placeName(s.places[b].h);
  };

  const setLin = (c, i) => { const o = lin[c]; if (o === i) return; if (o >= 0) count[o]--; lin[c] = i; if (i >= 0) count[i]++; };

  function newLineage(p, p2, genome) {
    let i = 0;
    while (i < SLOTS && s.L[i]) i++;
    if (i === SLOTS) return -1;
    const l = { uid: ++s.uid, born: Math.round(seconds()), n: 0, peak: 0, no: 0, x: p2 ? 1 : 0, p: p?.uid ?? 0, pn: p ? latin(p) : '', q: p2?.uid ?? 0 };
    if (genome) Object.assign(l, genome);
    else {
      const mix = (k) => (p2 && rng.chance(0.5) ? p2[k] : p[k]);
      l.a = mirror(mix('a') + rng.gauss() * 0.18, 0.1, 0.82);
      l.w = mirror(mix('w') + rng.gauss() * 2.2, 6, 27);
      l.d = mirror(mix('d') + rng.gauss() * 0.1, 0.05, 0.95);
      const dh = p2 ? wrap1(p2.hue - p.hue + 0.5) - 0.5 : 0;
      l.hue = wrap1(p.hue + dh * rng.next() + rng.gauss() * (rng.chance(0.12) ? 0.22 : 0.045));
      l.f = p.f.map((v, k) => +mirror((p2 && rng.chance(0.5) ? p2.f[k] : v) + rng.gauss() * 0.13, 0, 1).toFixed(3));
      l.g = rng.chance(0.14) ? rng.int(GENERA) : p.g;
    }
    l.a = +l.a.toFixed(4); l.w = +l.w.toFixed(3); l.d = +l.d.toFixed(3); l.hue = +l.hue.toFixed(4);
    s.L[i] = l; count[i] = 0; fam[i] = 0; rare[i] = 1; cache(i);
    return i;
  }
  const mirror = (x, a, b) => { if (x < a) x = 2 * a - x; if (x > b) x = 2 * b - x; return clamp(x, a, b); };
  const wild = () => ({ a: rng.range(0.15, 0.75), w: rng.range(9, 27), d: rng.range(0.15, 0.85), hue: rng.next(), f: Array.from({ length: 7 }, () => +rng.next().toFixed(3)), g: rng.int(GENERA) });

  // What the sky was at the last full second, so that a loaded world sees the same sun.
  const lookUp = () => { s.sky = { at: seconds(), S: s.S, haze: s.haze, tilt: s.tilt, lean: s.lean, ring: s.owned.includes('ring') }; };
  function insolation() {
    const { at, S, haze, tilt, lean, ring } = s.sky, d = Math.asin(Math.sin(tilt + lean) * Math.sin((2 * Math.PI * at) / YEAR)), dim = S * (1 - haze);
    s.decl = d;
    for (let b = 0; b < BINS; b++) {
      const sp = ((b + 0.5) / BINS) * 2 - 1, cp = Math.sqrt(1 - sp * sp), x = -(sp / cp) * Math.tan(d);
      const H = x >= 1 ? 0 : x <= -1 ? Math.PI : Math.acos(x);
      let v = (4 / Math.PI) * (H * sp * Math.sin(d) + cp * Math.cos(d) * Math.sin(H));
      if (ring && sp * d < 0 && Math.abs(sp) < 0.6) v *= 1 - 0.1 * Math.min(1, Math.abs(d) * 3) * Math.sin((Math.abs(sp) / 0.6) * Math.PI);
      q[b] = P.sun * dim * v;
    }
    if (locked) { // the star hangs in one place, and rocks
      const w = (T, k) => Math.sin(2 * Math.PI * (at / T + s.phase[k]));
      const lon = 0.40 * w(2190, 0) + 0.15 * w(787, 1), la = 0.24 * w(3110, 2) + lean, x = Math.sin(lon) * Math.cos(la), y = Math.sin(la), z = Math.cos(lon) * Math.cos(la);
      s.star = [x, y, z];
      for (let c = 0; c < N; c++) { const d = clamp((pos[c * 3] * x + pos[c * 3 + 1] * y + pos[c * 3 + 2] * z + 0.3) / 1.15, 0, 1); sun[c] = P.sun * dim * d * d * (3 - 2 * d) * (ring ? 0.96 : 1); }
    } else for (let c = 0; c < N; c++) sun[c] = q[sinBin[c]];
  }

  // Suitability of ground c for lineage i; own colour warms or cools the leaf, and decides how much light it drinks.
  const WARM = new Float64Array(1401), ROCK = new Float64Array(1401), BELL = new Float64Array(1025); // what warmth does to water and to rock, by tenths of a degree from -70; a bell, by its square
  for (let i = 0; i < 1025; i++) BELL[i] = i < 1024 ? Math.exp(-i / 128) : 0;
  const bell = (u) => { if (u >= 8) return 0; const a = u * 128, i = a | 0; return BELL[i] + (BELL[i + 1] - BELL[i]) * (a - i); };
  for (let i = 0; i < 1401; i++) { WARM[i] = Math.exp(0.062 * (i / 10 - 85)); ROCK[i] = Math.exp((i / 10 - 84) / 11); }
  const RARE = 0.6;
  const KW = 38, WID = 11, thirst = P.thirst;
  let green = 0, Tm = 14;
  const fit = (i, damp, Ts, alb, light) => {
    const y = (damp - ld[i]) / 0.45, a = noColour ? 0.3 : la[i], drunk = light * (1 - a);
    const Tf = Ts + KW * (alb - a), x = (Tf - lw[i]) / WID;
    return x > 2 || x < -2 ? 0 : bell(x * x + y * y) * leff[i] * (drunk * (1 + thirst / 250)) / (drunk + thirst);
  };

  // Tallies gathered while sweeping, published once a second.
  let sum = null;
  const fresh = () => ({ T: 0, ice: 0, bloomN: 0, bloom: 0, land: 0, herd: 0, seaN: 0, plank: 0, pale: 0, paleN: 0, weather: 0, landIce: 0, bury: 0, wGlare: 0, wPale: 0, wDark: 0, wCloud: 0, cloud: 0, rotN: 0, fireN: 0, wood: 0, rain: 0, turf: 0 });
  sum = s.sum ?? fresh();

  // One slice of the globe. Its dice are thrown from a local seed: this loop is where the time goes.
  function sweep(off) {
    const sea = s.sea, runoff = s.runoff, warmth = green + P.air + 3.8 * Tm - 188, grime = 0.32 * s.litter;
    let dice = (rng.next() * 4294967296) | 0;
    const roll = () => { dice = (dice + 0x6d2b79f5) | 0; let z = Math.imul(dice ^ (dice >>> 15), 1 | dice); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
    let sT = 0, sIce = 0, sBloomN = 0, sBloom = 0, sLand = 0, sHerd = 0, sSeaN = 0, sPlank = 0, sPale = 0, sPaleN = 0, sWeather = 0, sLandIce = 0, sBury = 0, sGlare = 0, sPaleW = 0, sDark = 0, sCloudW = 0, sCloud = 0, sRot = 0, sFire = 0, sWood = 0, sRain = 0, sTurf = 0;
    for (let c = off; c < N; c += SLICES) {
      const e = elev[c] + cone[c], land = e > sea, i6 = c * 6, Q = sun[c], L = lin[c], b = B[c], icy = ice[c] > 0 ? Math.min(1, ice[c] * 5) : 0;
      let as, bare;
      if (land) {
        bare = 0.2 + 0.16 * (1 - W[c]);
        as = L >= 0 ? bare + ((noColour ? bare : la[L]) - bare) * Math.min(1, 1.5 * b) : bare; // petals spread wider than they root
        if (!noColour) as += (0.12 - as) * wood[c] * 0.45;
      } else as = bare = 0.075 + 0.04 * b;
      const as0 = as;
      if (icy && !noGlare) as += ((land ? 0.69 : 0.56) - snowy[c] - grime - as) * icy;
      const cc = (0.72 * K[c]) / (K[c] + 1), al = as + (0.55 - as) * cc, open = 1 - cc;
      sCloudW -= Q * (al - as); sGlare -= Q * (as - as0) * open;
      if (land && L >= 0) { const w = Q * (bare - as0) * open * (1 - icy); if (w > 0) sDark += w; else sPaleW += w; }

      const two = roll() * 36, j = nb[i6 + ((two / 6) | 0)], j2 = nb[i6 + ((two | 0) % 6)];
      let t = T[c];
      t += (Q * (1 - al) + warmth - 5.95 * t) / (land ? 130 : 420) + 0.22 * ((T[j] + T[j2]) * 0.5 - t);
      const Ts = t - (e > 0.15 && !raft ? 20 * (e - 0.15) : 0), light = Q * open * (1 - icy);
      const at = Math.min(1398, Math.max(0, (t + 70) * 10)), ai = at | 0, warm = WARM[ai] + (WARM[ai + 1] - WARM[ai]) * (at - ai);

      // Water: drink from upwind, rain it out, more over high ground.
      let k = K[c];
      k += 0.42 * (0.6 * K[up[c]] + 0.4 * K[up2[c]] - k);
      if (land) k += 0.05 * W[c] * warm * (0.25 + 0.4 * b + (noSeed ? 0 : 2.4 * wood[c]));
      else k += 0.055 * warm * (1 - icy) * (0.15 + (noSeed ? 0 : 6 * b));
      const rain = k * Math.min(0.3, Math.max(0.012, belt[c] + (raft ? 0 : 0.25 * (e - Math.max(0, elev[up[c]]))) + (t < 0 ? 0.03 : 0)));
      k -= rain; K[c] = k; sRain += rain;

      // Ice: snow where it is cold, creep downhill to neighbours, melt where it is warm.
      let I = ice[c];
      if (land && !raft) {
        if (Ts < 0) I += Math.min(0.006, 0.0006 * -Ts) * Math.min(1.5, 0.25 + rain * 14) / (1 + I * I * 0.35); // a thick sheet starves itself of snow
        else if (I > 0) { const m = Math.min(I, 0.0021 * Ts); I -= m; W[c] = Math.min(1, W[c] + m * 2); t -= m * 60; }
        const dI = I - ice[j];
        if (dI > 0.25 && elev[j] > sea) { const fl = 0.05 * (dI - 0.25); I -= fl; ice[j] += fl; }
      } else {
        if (t < -1.8) I += 0.0016 * (-1.8 - t) * (0.55 - Math.min(0.55, I));
        else I = Math.max(0, I - 0.004 * (t + 1.8));
      }
      ice[c] = I; T[c] = t;
      sT += t; sIce += icy; sCloud += cc;

      if (raft && cone[c] > 0.01) sTurf += drift(c, land, I);
      if (!land) { // ---- sea: plankton B, krill G, nutrient F
        if (L >= 0) { setLin(c, -1); B[c] = 0.05; G[c] = 0.02; wood[c] = 0; rot[c] = 0; fire[c] = 0; }
        const x = (t - 17) / 15, f = F[c], gr = icy >= 1 ? 0 : 0.7 * b * (1 - b) * (f / (f + 1)) * bell(x * x) * Math.min(1, Q / 240) * open * (1 - icy);
        // Krill ignore thin water and breed slowly, so a quickened sea can outrun them: that is a bloom.
        const g = G[c], e2 = noGraze ? 0 : (0.35 * g * b * b) / (b * b + 0.0036);
        let b1 = Math.min(1, Math.max(0, b + gr - 0.006 * b - e2 + 0.0003)), g1 = g + 0.08 * e2 - 0.0085 * g - 0.01 * g * g + 0.00002;
        let f1 = Math.max(0, f + 0.0045 * upwell[c] * (1.15 - 0.02 * Math.min(40, Math.max(0, t))) + runoff * upwell[c] - gr * 0.55 - 0.004 * f);
        if (elev[j] + cone[j] <= sea) { // drift
          const db = 0.17 * (B[j] - b1), dg = 0.05 * (G[j] - g1), df = 0.08 * (F[j] - f1);
          b1 += db; B[j] -= db; g1 += dg; G[j] -= dg; f1 += df; F[j] -= df;
        }
        B[c] = b1; G[c] = g1; F[c] = f1;
        sSeaN += 1 - icy; sPlank += b * (1 - icy); sBury += gr;
        continue;
      }

      // ---- land
      const damp = W[c] = Math.min(1, Math.max(raft ? 0.38 : 0, W[c] + rain * 0.42 - 0.03 * warm * W[c] * (0.8 + 0.5 * b + 1.1 * wood[c])));
      const wet = damp / (damp + 0.12);
      sLand++; sLandIce += I; sWood += wood[c];
      if (!noWeather) sWeather += (1 - icy) * (ROCK[ai] + (ROCK[ai + 1] - ROCK[ai]) * (at - ai)) * (0.15 + damp) * (0.45 + 0.55 * b + 0.5 * wood[c] + 4 * Math.max(0, F[c] - 0.62));
      else sWeather += 0.55;
      if (I > 0.12) F[c] = Math.min(1.2, F[c] + 0.0009); // ground rock under a glacier
      else if (!raft) F[c] += 0.0014 * (0.6 - F[c]);

      let bb = b, li = L, fx = 0;
      if (li >= 0) {
        fx = fit(li, damp, Ts, as, light); const nut = F[c] / (F[c] + 0.15);
        const gr = 0.4 * fx * wet * nut * (1 - 0.45 * wood[c]) * bb * (1 - bb);
        const die = (0.006 + (icy > 0.6 ? 0.03 : 0) + (wet < 0.4 ? 0.01 : 0)) * bb;
        bb += gr - die;
        F[c] += (die * 0.9 - gr) * 0.12;
        // Blight: common kinds catch it, neighbours of the same kind pass it on, survivors stay immune a while.
        let r = rot[c];
        if (r > 0) {
          bb -= 0.09 * r * bb; r = bb > 0.12 ? Math.min(1, r + 0.12) : -1;
        } else if (r < 0) r = Math.min(0, r + 0.006);
        else if (!noBlight && bb > 0.3) {
          if (rot[j] > 0.3 && lin[j] >= 0) { if (roll() < (lin[j] === li ? 0.55 : 0.035 + 0.4 * kin(li, lin[j]))) r = 0.05; }
          else if (roll() < 0.0009 * bb * fam[li] * (0.3 + 3.4 * fam[li])) { r = 0.05; if (count[li] > 60 && roll() < 0.4) say('blight', c, { uid: s.L[li].uid, name: latin(s.L[li]), place: place(c) }); }
        }
        rot[c] = r;
        if (r > 0) sRot++;
      } else if (rot[c] < 0) rot[c] = Math.min(0, rot[c] + 0.006);

      // Grazers: eat, breed, starve, and drift toward the better meadow.
      let g = G[c];
      if (g > 0 && !noGraze) {
        const eat = (0.5 * g * Math.max(0, bb - 0.12)) / (bb + 0.35);
        bb -= eat * 0.55; wood[c] -= wood[c] < 0.3 ? 0.02 * g * wood[c] : 0;
        g += 0.2 * eat - (0.039 + (icy > 0.5 ? 0.02 : 0)) * g - 0.06 * g * g;
        F[c] += eat * 0.08;
      }
      if (elev[j] + cone[j] > sea) {
        const here = 0.05 + Math.max(0, bb - 0.12), there = 0.05 + Math.max(0, B[j] - 0.12) * (ice[j] > 0.15 ? 0.1 : 1);
        const fl = 0.22 * (g * there - G[j] * here) / (here + there);
        g -= fl; G[j] += fl;
      }
      G[c] = g > 0 ? g : 0;

      // Seeds from a neighbour: settle bare ground, or push out a weaker holder.
      const lj = lin[j];
      if (lj >= 0 && B[j] > 0.15 && icy < 0.4 && rot[j] <= 0) {
        if (li < 0 || bb < 0.06) {
          const fj = fit(lj, damp, Ts, as, light) * wet;
          if (roll() < 1.2 * fj * B[j]) { li = settle(c, lj); bb = Math.max(bb, 0.1); }
        } else if (lj !== li && roll() < 0.16) {
          const fj = fit(lj, damp, Ts, as, light) * rare[lj], fi = fx * rare[li] * (0.55 + 0.45 * bb);
          if (fj > fi * (1.02 + 0.25 * roll())) { li = settle(c, lj); bb = Math.max(0.12, bb * 0.5); }
        }
      }
      if (li >= 0 && bb < 0.012) { setLin(c, -1); li = -1; bb = 0; }
      B[c] = bb < 0 ? 0 : bb;

      // Forest: slow, thirsty, rainmaking, and it burns.
      let w = wood[c];
      const fT = Math.max(0, 1 - ((Ts - 17) / 15) ** 2);
      if (w > 0) w += 0.0035 * w * (1 - w) * fT * (wet - 0.35) * 1.8 - (0.0004 + (icy > 0.5 ? 0.006 : 0) + (damp < 0.1 ? 0.004 : 0)) * w;
      if (w < 0.03 && fT > 0.2 && damp > 0.3 && wood[j] > 0.35 && roll() < 0.03) w = 0.05;
      if (fire[c]) {
        fire[c]--; w *= 0.72; B[c] *= 0.75; F[c] = Math.min(1.2, F[c] + 0.03); s.C += 0.00004; sFire++;
      } else if (w > 0.25 && damp < 0.34) {
        const dry = (0.34 - damp) * 3;
        if (fire[j] ? roll() < 0.6 * dry : roll() < 0.00006 * dry * w) { fire[c] = 7; if (!fire[j]) s.sparks = (s.sparks ?? 0) + 1, s.sparkAt = c; }
      }
      wood[c] = w > 0.004 ? w : 0;

      if (li >= 0) { sPale += la[li] * bb; sPaleN += bb; }
      if (icy < 0.5) { sBloomN++; sBloom += bb; sHerd += g; }
    }
    sum.T += sT; sum.ice += sIce; sum.bloomN += sBloomN; sum.bloom += sBloom; sum.land += sLand; sum.herd += sHerd; sum.seaN += sSeaN; sum.plank += sPlank; sum.pale += sPale; sum.paleN += sPaleN; sum.weather += sWeather; sum.landIce += sLandIce;
    sum.bury += sBury; sum.wGlare += sGlare; sum.wPale += sPaleW; sum.wDark += sDark; sum.wCloud += sCloudW; sum.cloud += sCloud; sum.rotN += sRot; sum.fireN += sFire; sum.wood += sWood; sum.rain += sRain; sum.turf += sTurf;
  }

  function settle(c, from) {
    let i = from;
    if (rng.next() < 0.02 * Math.min(8, (24 / Math.max(1, s.stat.lineages ?? 24)) ** 4)) { const m = newLineage(s.L[from]); if (m >= 0) i = m; }
    setLin(c, i);
    return i;
  }
  // How alike two lineages are in hue: a blight that knows one knows its cousins.
  const kin = (i, j) => { const a = s.L[i], b = s.L[j]; if (!a || !b) return 0; const d = Math.abs(wrap1(a.hue - b.hue + 0.5) - 0.5); return d < 0.1 ? 1 - d / 0.1 : 0; };

  // Rafts: turf that floats. It thickens where it is alive, rots where it is not, and goes where the current goes.
  const stream = new Int32Array(raft ? N : 0), pace = new Float32Array(raft ? N : 0);
  function currents() {
    const t = Math.floor(seconds() / 40) * 40, k = (T, i) => 2 * Math.PI * (t / T + s.phase[i]);
    const psi = (x, y, z) => 0.55 * Math.sin(2.6 * x + k(5200, 0)) * Math.cos(2.2 * y + k(7300, 1)) + 0.5 * Math.sin(3.1 * z - 1.7 * x + k(6100, 2)) + 0.4 * Math.cos(3.7 * y + 2.1 * z - k(4300, 3)) + 0.8 * y * y * y;
    for (let c = 0; c < N; c++) {
      const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2], h = 0.02, o = psi(x, y, z);
      const gx = (psi(x + h, y, z) - o) / h, gy = (psi(x, y + h, z) - o) / h, gz = (psi(x, y, z + h) - o) / h;
      const ux = y * gz - z * gy, uy = z * gx - x * gz, uz = x * gy - y * gx, sp = Math.hypot(ux, uy, uz) || 1;
      let b = c, bd = -9; for (let n = 0; n < 6; n++) { const j = nb[c * 6 + n], d = ux * (pos[j * 3] - x) + uy * (pos[j * 3 + 1] - y) + uz * (pos[j * 3 + 2] - z); if (d > bd) { bd = d; b = j; } }
      stream[c] = b; pace[c] = 0.014 * Math.min(1.8, sp);
    }
  }
  function carry(c, j, M) { // M of c's turf moves on to j, with what lives there
    const had = cone[j], was = elev[j] + had > s.sea, share = M / (had + M);
    cone[c] -= M; cone[j] += M;
    if (elev[j] + cone[j] <= s.sea) return;
    if (!was) { B[j] = B[c]; G[j] = G[c]; F[j] = F[c]; wood[j] = wood[c] * 0.7; rot[j] = rot[c]; W[j] = W[c]; setLin(j, lin[c]); return; }
    if (lin[c] >= 0 && lin[c] !== lin[j] && rng.next() < share) { setLin(j, lin[c]); B[j] = B[c]; }
    B[j] += (B[c] - B[j]) * share; F[j] += (F[c] - F[j]) * share; wood[j] += (wood[c] - wood[j]) * share; G[j] += (G[c] - G[j]) * share;
  }
  function drift(c, land, I) {
    const j = stream[c], k = nb[c * 6 + ((rng.next() * 6) | 0)]; let M = cone[c];
    if (cone[j] < 1.15) carry(c, j, M * pace[c]);
    if (cone[k] < M - 0.2) carry(c, k, 0.02 * (M - cone[k]));
    M = cone[c];
    const alive = land && lin[c] >= 0 ? B[c] : 0;
    // All turf feeds from one sea: the more of it there is, the thinner the broth, and rims stop advancing.
    const grow = 0.08 * M * (M - 0.3) * (1.08 - M) * Math.min(1, 0.3 + 1.6 * alive) * s.broth * (0.7 + 0.5 * upwell[c]);
    M += grow - M * (0.0042 + 0.003 * wood[c] + 0.006 * Math.max(0, I - 0.3)); // what does not grow waterlogs and sinks
    if (land) F[c] += 0.003 * ((0.2 + 0.55 * s.broth) * (0.6 + 0.6 * upwell[c]) - F[c]);
    cone[c] = M > 0 ? M : 0;
    return Math.max(0, grow);
  }

  const plant = (c, i, b) => { if (elev[c] + cone[c] <= s.sea || ice[c] > 0.15) return false; setLin(c, i); B[c] = Math.max(B[c], b); return true; };

  function erupt(v, size, woken) {
    v.on = 24; v.p = 0;
    s.C += P.erupt * size; s.haze = Math.min(0.3, s.haze + 0.05 * size);
    if (raft) return pumice(v, size, woken);
    const was = elev[v.c] + cone[v.c];
    for (const c of disc(v.c, 0.17)) {
      const d = Math.acos(Math.min(1, dot(pos, c, v.c))) / 0.17;
      cone[c] += 0.2 * size * Math.max(0, 1 - d) ** 1.3 / (1 + 3 * cone[c]);
      if (d < 0.75) { B[c] *= 0.1; ice[c] *= 0.2; wood[c] *= 0.1; T[c] += 8 * (1 - d); }
      F[c] = Math.min(1.3, F[c] + 0.5);
    }
    say('eruption', v.c, { size, place: place(v.c), woken });
    if (was <= s.sea && elev[v.c] + cone[v.c] > s.sea) say('island', v.c, { place: place(v.c) });
  }

  // A vent on the sea floor throws up froth that floats: bare new ground, rich and unclaimed.
  function pumice(v, size, woken) {
    for (const c of disc(v.c, 0.13 + 0.05 * size)) {
      if (cone[c] + elev[c] <= s.sea) { G[c] = 0; B[c] = 0; setLin(c, -1); wood[c] = 0; rot[c] = 0; W[c] = 0.5; }
      cone[c] = Math.max(cone[c], 0.95); F[c] = 1; T[c] += 3;
    }
    say('pumice', v.c, { size, place: place(v.c), woken });
  }
  // A gale cuts a line through whatever floats in its way.
  function gale() {
    const c = rng.int(N), j = rng.int(N), ax = [0, 1, 2].map((k) => pos[c * 3 + k]), bx = [0, 1, 2].map((k) => pos[j * 3 + k]);
    let nx = ax[1] * bx[2] - ax[2] * bx[1], ny = ax[2] * bx[0] - ax[0] * bx[2], nz = ax[0] * bx[1] - ax[1] * bx[0]; const l = Math.hypot(nx, ny, nz); if (l < 0.2) return;
    nx /= l; ny /= l; nz /= l; let cut = 0;
    for (let i = 0; i < N; i++) {
      const away = Math.abs(pos[i * 3] * nx + pos[i * 3 + 1] * ny + pos[i * 3 + 2] * nz); if (away > 0.05 || dot(pos, c, i) < 0.35) continue;
      if (elev[i] + cone[i] > s.sea) cut++; cone[i] *= 0.45; F[i] = Math.min(2.5, F[i] + 0.4);
    }
    if (cut > 5) say('gale', c, { place: place(c) });
  }
  // Which cells hang together as one raft; tells when two meet or one parts.
  const isDry = (c) => elev[c] + cone[c] > s.sea;
  function rafts() {
    const was = Int16Array.from(label), size = [0], stack = [], BIG = 24; label.fill(0); let n = 0;
    for (let c = 0; c < N; c++) {
      if (label[c] || !isDry(c)) continue;
      size[++n] = 0; label[c] = n; stack.push(c);
      while (stack.length) { const i = stack.pop(); size[n]++; for (let k = 0; k < 6; k++) { const j = nb[i * 6 + k]; if (!label[j] && isDry(j)) { label[j] = n; stack.push(j); } } }
    }
    const old = [0], seen = new Map(); for (let c = 0; c < N; c++) { old[was[c]] = (old[was[c]] ?? 0) + 1; if (was[c] && label[c]) { const k = was[c] * 4096 + label[c]; seen.set(k, (seen.get(k) ?? 0) + 1); } }
    const from = {}, into = {}; for (const [k, v] of seen) if (v >= 12) { const a = k >> 12, b = k & 4095; if (old[a] >= BIG && size[b] >= BIG) { (from[b] ??= []).push(a); (into[a] ??= []).push(b); } }
    const at = (b) => { let c = 0; while (label[c] !== b) c++; return c; };
    for (const b in from) if (from[b].length > 1) say('meet', at(+b), { place: place(at(+b)) });
    for (const a in into) if (into[a].length > 1) say('part', at(into[a][0]), { place: place(at(into[a][0])) });
    s.rafts = size.filter((x, i) => i && x >= 8).length;
  }

  function flag(name, on, offAt, value, c, extra) {
    if (!s.flags[name] && value > on) { s.flags[name] = 1; say(name, c, extra?.()); return true; }
    if (s.flags[name] && value < offAt) s.flags[name] = 0;
    return false;
  }
  const pickCell = (test) => { for (let k = 0; k < 60; k++) { const c = rng.int(N); if (test(c)) return c; } return -1; };

  let sum0 = s.sum0 ?? { ...fresh(), land: 1000 };

  function second() {
    const t = seconds(), S = sum;
    // --- star and axis wander; three incommensurate beats plus weather in the star
    s.noise = clamp(s.noise * (1 - 1 / 700) + rng.gauss() * 0.0008, -0.028, 0.028);
    const w = (P, k) => Math.sin(2 * Math.PI * (t / P + s.phase[k]));
    s.S = 1 + P.sway[0] * w(2273, 0) + P.sway[1] * w(5519, 1) + P.sway[2] * w(907, 4) + s.noise;
    s.tilt = 0.38 + 0.1 * w(3391, 2) + 0.05 * w(1213, 3);
    s.lean *= 0.9985; s.haze *= 0.985;
    Tm = S.T / N;
    // In a long cold the dark kinds win, and their petals blow over the ice and stain it: this is what stops a frost short of the equator.
    const petals = noColour || locked || !S.paleN ? 0 : clamp((0.46 - S.pale / S.paleN) / 0.2, 0, 1);
    s.litter += (petals * clamp((S.ice / N - 0.33) / 0.2, 0, 1) - s.litter) / 60;
    // --- carbon
    const bare = S.weather / Math.max(1, S.land), take = noWeather ? 0 : P.weather * bare * s.C ** 0.85, bury = 0.0042 * (S.bury / N);
    s.runoff = noWeather ? 0.0012 : 0.0022 * Math.min(3, bare);
    const give = noVolcano ? 0 : P.vent;
    s.C = Math.max(0.02, s.C + give - take - bury * s.C);
    s.air = s.C; green = 17 * Math.log(s.air);
    // --- volcanoes: pressure builds, faster when ice has just lifted off
    const lift = Math.max(0, (s.last.landIce ?? S.landIce) - S.landIce); s.last.landIce = S.landIce;
    if (!noVolcano) for (const v of s.sites) {
      if (v.on) { v.on--; }
      v.p = Math.min(1.6, v.p + (1 / 4500) * (1 + 1.2 * lift) * rng.range(0.4, 1.6));
      if (v.p > 1 && rng.next() < 0.006 * v.p) erupt(v, 0.75 * v.p * rng.range(0.5, 1.4));
    }
    if (!raft) for (const v of s.sites) for (let k = 0; k < 7; k++) { const c = k < 6 ? nb[v.c * 6 + k] : v.c; cone[c] -= 0.00016 * cone[c] * (0.4 + 1.6 * cone[c]); }
    const e = (t | 0) % N;
    if (raft) { s.broth += 0.0021 * (1.6 - s.broth) - S.turf / N; if ((t | 0) % 40 === 0) currents(); if ((t | 0) % 5 === 0) rafts(); if (rng.next() < 0.007) gale(); }
    else for (let k = 0; k < 12; k++) { const c = (e * 12 + k) % N; if (cone[c] > 0) cone[c] *= 0.985; }
    if (!raft) s.sea += (-0.2 * (S.landIce / (S.landIce + 0.7 * S.land)) - s.sea) * 0.01;

    lookUp(); insolation();

    // --- lineages
    let alive = 0;
    for (let i = 0; i < SLOTS; i++) {
      const l = s.L[i];
      if (!l) continue;
      l.n = count[i];
      if (l.n > l.peak) l.peak = l.n;
      if (l.n >= 4) alive++;
      if (!l.no && l.n >= 24 && t - l.born > 90) press(l, i);
      if (l.n === 0) {
        if (l.no) { const sh = s.sheets.find((x) => x.uid === l.uid); if (sh) { sh.died = Math.round(t); sh.peak = l.peak; } if (l.peak > 40) say('extinct', -1, { uid: l.uid, name: latin(l), hue: l.hue, a: l.a, lived: t - l.born }); }
        s.L[i] = null;
      }
    }
    kinship();
    // A seed on the wind now and then; a ground settled by pod keeps finding the seed that came in it.
    if (rng.next() < 0.012 * (P.wind ?? 1)) { const c = pickCell((c) => elev[c] + cone[c] > s.sea && ice[c] < 0.05 && B[c] < 0.25); if (c >= 0) { const far = rng.chance(0.6) ? s.L.filter((l) => l && l.no) : []; const i = s.founders.length && rng.chance(0.5) ? kindOf(rng.pick(s.founders)) : far.length ? s.L.indexOf(rng.pick(far)) : newLineage(null, null, wild()); if (i >= 0) plant(c, i, 0.16); } }
    if (rng.next() < 0.004) { const c = pickCell((c) => elev[c] + cone[c] > s.sea && W[c] > 0.35 && T[c] > 6 && ice[c] < 0.05); if (c >= 0) wood[c] = Math.max(wood[c], 0.12); }
    if (!noGraze && rng.next() < 0.01) { const c = pickCell((c) => lin[c] >= 0 && B[c] > 0.4); if (c >= 0) G[c] += 0.05; }

    // A gale stirs the deep: cold water rises with what plankton need.
    if (rng.next() < 0.03) { const c = pickCell((c) => elev[c] <= s.sea && ice[c] < 0.05); if (c >= 0) for (const k of disc(c, rng.range(0.14, 0.4))) if (elev[k] <= s.sea) F[k] = Math.min(2.5, F[k] + rng.range(0.4, 1.1)); }

    whales(); moths(t);
    if (s.owned.includes('moon')) {
      s.moon = wrap1(s.moon + 1 / 420);
      const lon = s.moon * 2 * Math.PI, spring = 0.6 + 0.4 * Math.sin((2 * Math.PI * t) / 1370);
      const mx = Math.sin(lon), mz = Math.cos(lon);
      for (let k = 0; k < 40; k++) { const c = rng.int(N); if (elev[c] <= s.sea) { const d = pos[c * 3] * mx + pos[c * 3 + 2] * mz; if (d > 0.7) F[c] = Math.min(2, F[c] + 0.35 * spring * upwell[c]); } }
    }

    // --- publish
    const stat = (s.stat = {
      temperature: Tm, ice: S.ice / N, carbon: s.C, bloom: S.bloomN ? S.bloom / S.bloomN : 0, lineages: alive,
      colours: variety(), herds: S.bloomN ? S.herd / S.bloomN : 0, plankton: S.seaN ? S.plank / S.seaN : 0, paleness: S.paleN ? S.pale / S.paleN : 0.4,
      cloud: S.cloud / N, forest: S.wood / Math.max(1, S.land), land: S.land / N, rot: S.rotN, fire: S.fireN,
    });
    const g = (x) => +(x / N).toFixed(3);
    s.budget = { star: +(340 * (s.S - 1) * 0.7).toFixed(3), haze: +(-340 * s.haze * 0.7).toFixed(3), carbon: +green.toFixed(3), glare: g(S.wGlare), dark: g(S.wDark), pale: g(S.wPale), cloud: g(S.wCloud), out: give, take: take + bury * s.C };

    // --- moments
    flag('glacial', 0.27, 0.17, stat.ice, -1);
    if (s.flags.glacial) s.last.ice = 1;
    if (s.last.ice && stat.ice < 0.12) { s.last.ice = 0; say('thaw', -1); }
    flag('litter', 0.2, 0.05, s.litter, -1);
    flag('hothouse', 20.5, 18, Tm, -1);
    flag('landbridge', 0.055, 0.03, -s.sea, -1);
    if (locked) { const x = s.star[0], side = s.flags.side ?? 0, to = x > 0.24 ? 1 : x < -0.24 ? -1 : side; if (to !== side) { s.flags.side = to; say('lean', -1, { side: to > 0 ? 'east' : 'west' }); } }
    flag('seabloom', 0.3, 0.2, stat.plankton, -1);
    flag('highbloom', 0.62, 0.52, stat.bloom, -1);
    flag('famine', 0.62, 0.5, 1 - stat.bloom, -1);
    if (s.sparks) { s.fireSum = 0; s.sparks = 0; }
    s.fireSum = (s.fireSum ?? 0) + S.fireN;
    if (!S.fireN) { if (s.fireSum > 70) say('wildfire', s.sparkAt, { cells: Math.round(s.fireSum / 7), place: place(s.sparkAt) }); s.fireSum = 0; }

    // --- pollen
    const income = 1.6 * stat.bloom * Math.sqrt(alive / 12) * (S.bloomN / 900) + steeples();
    s.pollen += income; s.life += income; s.income = income;
    for (const k in s.use) { s.use[k] *= 0.9965; if (s.use[k] < 0.01) delete s.use[k]; }
    if ((t | 0) % REC.every === 0) engrave();
    sum0 = S; sum = fresh();
  }

  // Share of the flowers that are some shade of the same hue, for each lineage; and how many hues there are, counted evenly.
  function kinship() {
    const live = []; let all = 1e-6;
    for (let i = 0; i < SLOTS; i++) { fam[i] = count[i]; if (count[i]) { live.push(i); all += count[i]; } }
    for (let a = 0; a < live.length; a++) for (let b = 0; b < a; b++) { const i = live[a], j = live[b], k = kin(i, j); if (k) { fam[i] += k * count[j]; fam[j] += k * count[i]; } }
    for (const i of live) { fam[i] /= all; rare[i] = 1 - RARE * fam[i]; } // bees pass over what they see everywhere, so an odd colour sets more seed
  }
  function variety() {
    const bin = new Float64Array(12); let all = 0, h = 0;
    for (let i = 0; i < SLOTS; i++) if (count[i] && s.L[i]) { bin[Math.floor(s.L[i].hue * 11.999)] += count[i]; all += count[i]; }
    for (const v of bin) if (v) h -= (v / all) * Math.log(v / all);
    return Math.exp(h);
  }

  function press(l, i) {
    let at = 0;
    for (let k = 0; k < N; k++) if (lin[k] === i) { at = k; if (rng.chance(0.2)) break; }
    l.no = ++s.pressed;
    s.sheets.push({ no: l.no, uid: l.uid, g: l.g, x: l.x, a: l.a, w: l.w, d: l.d, hue: l.hue, f: l.f, p: l.p, pn: l.pn, world: s.world, at: Math.round(seconds()), place: place(at), lat: Math.round((lat[at] * 180) / Math.PI), peak: l.n, died: 0 });
    s.life += 12;
    if (s.sheets.length > SHEETS) { let worst = 0; for (let k = 0; k < SHEETS - 40; k++) if (s.sheets[k].peak < s.sheets[worst].peak) worst = k; s.sheets.splice(worst, 1); }
    say('pressed', at, { no: l.no, uid: l.uid, name: latin(l), place: place(at) });
  }

  function engrave() {
    const o = (s.rec % REC.cols) * REC.bands * 3;
    const acc = Array.from({ length: REC.bands }, () => ({ n: 0, ice: 0, best: -1, bb: 0, m: new Map(), sea: 0 }));
    for (let c = 0; c < N; c++) {
      const a = acc[Math.min(REC.bands - 1, Math.floor((0.5 - lat[c] / Math.PI) * REC.bands))];
      a.n++; if (ice[c] > 0.12) a.ice++;
      if (elev[c] + cone[c] <= s.sea) a.sea++;
      else if (lin[c] >= 0) { const v = (a.m.get(lin[c]) ?? 0) + B[c]; a.m.set(lin[c], v); if (v > a.bb) { a.bb = v; a.best = lin[c]; } }
    }
    acc.forEach((a, k) => {
      const l = a.best >= 0 ? s.L[a.best] : null, tot = [...a.m.values()].reduce((x, y) => x + y, 0);
      record[o + k * 3] = l ? Math.floor(l.hue * 255) : 0; record[o + k * 3 + 1] = l ? Math.floor(l.a * 255) : 0;
      record[o + k * 3 + 2] = Math.floor((a.ice / a.n) * 15) * 16 + Math.floor(Math.min(1, tot / Math.max(1, a.n - a.sea)) * 15);
    });
    s.rec++;
  }

  function whales() {
    for (const w of s.whales) {
      let best = -1, bv = -1;
      for (let k = 0; k < 6; k++) { const c = nb[w.c * 6 + k]; if (elev[c] + cone[c] > s.sea || ice[c] > 0.2) continue; const v = G[c] * 3 + B[c] + rng.next() * 0.5 + (c === w.was ? -0.6 : 0); if (v > bv) { bv = v; best = c; } }
      if (best >= 0) { w.was = w.c; w.c = best; }
      const share = 3 / (2 + s.whales.length), eat = Math.min(G[w.c] * 0.25, 0.04) * share; G[w.c] -= eat; w.fat = clamp(w.fat + eat * 1.2 - 0.0035, 0, 1);
      F[w.c] = Math.min(2, F[w.c] + 0.05 * share + eat);
    }
    for (let i = s.whales.length - 1; i >= 0; i--) if (s.whales[i].fat <= 0) { s.whales.splice(i, 1); }
    if (s.whales.length && s.whales.length < 9) { const w = rng.pick(s.whales); if (w.fat > 0.9 && rng.chance(0.02)) { w.fat -= 0.4; s.whales.push({ c: w.c, was: w.c, fat: 0.35 }); } }
    if (s.owned.includes('whale') && !s.whales.length && rng.chance(0.004)) addWhale();
  }
  function addWhale(c = pickCell((c) => elev[c] < s.sea - 0.05 && ice[c] < 0.05)) { if (c < 0 || s.whales.length > 11) return false; s.whales.push({ c, was: c, fat: 0.6 }); return true; }

  function moths(t) {
    for (const m of s.moths) {
      if (--m.left > 0) continue;
      const at = m.to; m.from = at;
      if (elev[at] + cone[at] > s.sea) {
        const here = lin[at];
        if (m.load && here >= 0 && s.L[here].uid !== m.load.uid && B[at] > 0.2 && rng.chance(0.07)) {
          const i = newLineage(s.L[here], m.load);
          if (i >= 0) { plant(at, i, 0.3); say('hybrid', at, { name: latin(s.L[i]), uid: s.L[i].uid }); }
        } else if (m.load && here < 0) { const i = s.L.findIndex((l) => l?.uid === m.load.uid); if (i >= 0) plant(at, i, 0.2); }
        if (lin[at] >= 0) { const l = s.L[lin[at]]; m.load = { uid: l.uid, a: l.a, w: l.w, d: l.d, hue: l.hue, f: l.f, g: l.g }; }
      }
      const c = pickCell((c) => lin[c] >= 0 && B[c] > 0.3 && dot(pos, c, at) > 0.55);
      m.to = c >= 0 ? c : pickCell(() => true); m.left = m.span = Math.max(4, Math.round(Math.acos(clamp(dot(pos, at, m.to), -1, 1)) * 22));
    }
    while (s.owned.includes('moth') && s.moths.length < 5) addMoth(pickCell(() => true));
    if (s.moths.length > 5 && rng.chance(0.004)) s.moths.pop();
  }
  const addMoth = (c) => { s.moths.push({ from: c, to: c, left: 1, span: 1, load: null }); };

  const has = (id) => id === 'sow' || s.owned.includes(id);
  const next = () => UNLOCKS[s.owned.length], crossing = () => Math.round(CROSS * (1 + (s.use.cross ?? 0)) ** 2);
  const price = (id) => Math.round(COST[id] * (1 + (s.use[id] ?? 0)) ** 2);

  const does = {
    sow(c, a) {
      const p = a.genome ? cleanGenome(a.genome) : s.packet ?? richest();
      if (!p) return false;
      const i = kindOf(p);
      if (i < 0) return false;
      let any = false; // seed comes balled in good damp earth, so it stands a minute or two wherever it falls
      for (const k of disc(c, 0.15)) if (plant(k, i, 0.55)) { any = true; F[k] = Math.max(F[k], 0.7); W[k] = Math.max(W[k], 0.3); if (rot[k] > 0) rot[k] = 0; }
      return any;
    },
    herd(c) { if (elev[c] + cone[c] <= s.sea) return false; for (const k of disc(c, 0.15)) if (isDry(k)) G[k] += 0.45; return true; },
    acorn(c) { let any = false; for (const k of disc(c, 0.14)) if (isDry(k) && ice[k] < 0.1) { wood[k] = Math.max(wood[k], 0.55); W[k] = Math.max(W[k], 0.45); any = true; } return any; },
    wake(c) {
      const v = s.sites.slice().sort((a, b) => dot(pos, b.c, c) - dot(pos, a.c, c))[0];
      if (!v || dot(pos, v.c, c) < Math.cos(0.45) || v.p < 0.35 || v.on) return false;
      erupt(v, 0.8 * v.p, true); return true;
    },
    whale: (c) => addWhale(elev[c] < s.sea ? c : undefined),
    comet(c) {
      s.haze = Math.min(0.3, s.haze + 0.04);
      for (const k of disc(c, 0.27)) { const d = Math.acos(Math.min(1, dot(pos, c, k))) / 0.27; T[k] -= 14 * (1 - d); W[k] = Math.min(1, W[k] + 0.8 * (1 - d)); if (d < 0.85) ice[k] = Math.max(ice[k], 0.5 * (1 - d) ** 0.7); if (d < 0.35) B[k] *= 0.2; K[k] += 1.2 * (1 - d); F[k] = Math.min(isDry(k) ? 1.2 : 2.5, F[k] + 0.4 * (1 - d)); }
      say('comet', c, { place: place(c) }); return true;
    },
    moth(c) { if (s.moths.length > 14) return false; for (let k = 0; k < 3; k++) addMoth(c); return true; },
    pod: () => false, // sent by travelling, not by pointing at the ground
    tilt(c, a) { s.lean = clamp(s.lean + clamp(num(a.by, num(a.x, 0.5) * 0.4 - 0.2), -0.2, 0.2), -0.33, 0.33); return true; },
    steeple(c, a) { // from the packet in hand, or else from what grows there
      const p = a.genome ?? s.packet ?? s.L[lin[c]] ?? richest();
      if (!p || !isDry(c) || ice[c] > 0.12 || s.steeples.length >= CROWD || s.steeples.some((g) => dot(pos, g.c, c) > ROOM)) return false;
      s.steeples.push({ c, l: { ...cleanGenome(p), x: p.x ? 1 : 0 }, born: Math.round(seconds()), size: 0.06, sap: 0.5, ease: 0, tall: 0 }); return true;
    },
    glass(c) { for (const k of disc(c, 0.09)) { T[k] += 9; ice[k] = Math.max(0, ice[k] - 0.12); W[k] *= 0.8; if (wood[k] > 0.2 && W[k] < 0.3) fire[k] = 7; } return true; },
  };
  // The living lineage a packet belongs to, or a new one from its seed.
  const kindOf = (p) => {
    const i = s.L.findIndex((l) => l && (l.uid === p.uid || (Math.abs(l.a - p.a) < 1e-3 && Math.abs(l.hue - p.hue) < 1e-3 && Math.abs(l.w - p.w) < 0.1)));
    return i >= 0 ? i : newLineage(null, null, { a: p.a, w: p.w, d: p.d, hue: p.hue, f: p.f, g: p.g, x: p.x ?? 0, p: p.p ?? 0, pn: p.pn ?? '' });
  };
  const richest = () => { let b = null; for (const l of s.L) if (l && (!b || l.n > b.n)) b = l; return b; };
  const cleanGenome = (p) => ({ uid: num(p.uid, -1), a: clamp(num(p.a, 0.4), 0.1, 0.82), w: clamp(num(p.w, 18), 7, 29), d: clamp(num(p.d, 0.5), 0.05, 0.95), hue: wrap1(num(p.hue, 0.1)), f: Array.from({ length: 7 }, (_, i) => clamp(num(p.f?.[i], 0.5), 0, 1)), g: Math.abs(num(p.g, 0) | 0) % GENERA });

  const warmthAt = (c) => { const e = elev[c] + cone[c]; return T[c] - (e > 0.15 && !raft ? 20 * (e - 0.15) : 0); };
  // A steeple is one flower grown as tall as a hill. The ground never raises one by itself. It wants the weather its kind wants, the more so with age.
  const CROWD = 12, ROOM = Math.cos(0.42), SORE = raft ? 0.5 : 2; // the sea washes blight off the roots
  const suits = (l, c) => { const a = noColour ? 0.3 : l.a, x = (warmthAt(c) + KW * (0.25 - a) - l.w) / WID, y = (W[c] - l.d) / 0.45, drunk = sun[c] * (1 - a); return ice[c] > 0.12 || !isDry(c) ? 0 : (bell(x * x + y * y) * drunk * (1 + thirst / 250)) / (drunk + thirst); };
  const sick = (l, c) => rot[c] > 0 && lin[c] >= 0 && Math.abs(wrap1(l.hue - s.L[lin[c]].hue + 0.5) - 0.5) < 0.1;
  function steeples() {
    let rich = 0;
    for (const g of s.steeples) {
      if (raft && rng.next() < pace[g.c] && isDry(stream[g.c])) g.c = stream[g.c];
      const { c, l } = g, age = (seconds() - g.born) / 14400;
      g.ease = suits(l, c);
      g.size += 0.002 * g.ease * (1 - g.size);
      g.sap = Math.min(1, g.sap + 0.0025 * (g.ease - 0.25 - 0.3 * age - G[c] - (sick(l, c) ? SORE : 0) - (fire[c] ? 6 : 0) - (isDry(c) ? 0 : 12)));
      if (!g.tall && g.size > 0.8) { g.tall = 1; say('steeple', c, { place: place(c), name: latin(l) }); }
      if (g.sap > 0) rich += g.size * g.ease;
      else say('toppled', c, { place: place(c), name: latin(l) });
      if (g.sap <= 0 || rng.next() < 0.12 * g.size) for (const k of g.sap <= 0 ? disc(c, 0.12) : [nb[c * 6 + rng.int(6)]]) if (lin[k] < 0 || B[k] < 0.2) { const i = kindOf(l); if (i >= 0) plant(k, i, 0.3); }
    }
    s.steeples = s.steeples.filter((g) => g.sap > 0);
    s.bees = 0.35 / (1 + rich / 6); // the same bees serve them all
    return s.bees * rich;
  }
  const steepleAt = (c) => s.steeples.find((g) => dot(pos, g.c, c) > Math.cos(0.08));

  const sim = {
    world: { ...A, elev, record, lineages: s.L, seaLevel: () => s.sea, dry: isDry, raft: !!raft, locked: !!locked },
    state: s,
    cellAt, place, latin,
    found() {
      if (raft) {
        for (let k = 0; k < 17; k++) { const c = rng.int(N); for (const i of disc(c, rng.range(0.12, 0.34))) { cone[i] = 1; F[i] = 0.8; B[i] = 0; G[i] = 0.02; W[i] = 0.5; } }
        currents(); rafts(); events = [];
      }
      insolation(); s.runoff = 0.001;
      for (let k = 0; k < 34; k++) {
        const g = wild(), c = pickCell((c) => isDry(c) && T[c] > 3 && B[c] < 0.1);
        if (c < 0) continue;
        g.w = clamp(18 + (T[c] - 18) * 0.5 + rng.gauss() * 2, 8, 28); g.a = clamp(0.35 + (T[c] - 16) * 0.02 + rng.gauss() * 0.1, 0.12, 0.8);
        const i = newLineage(null, null, g);
        for (const j of disc(c, rng.range(0.1, 0.2))) if (isDry(j) && lin[j] < 0) plant(j, i, 0.4);
      }
      for (let k = 0; k < 40; k++) { const c = pickCell((c) => isDry(c) && T[c] > 6); if (c >= 0) wood[c] = 0.4; }
      engrave();
    },
    tick() {
      const off0 = s.t % SLICES;
      s.t++;
      sweep(off0);
      if (off0 === SLICES - 1) second();
    },
    metrics() { const m = s.stat, o = {}; for (const v in meta.vitals) o[v] = m[v] ?? 0; return o; },
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const u = next(), list = [{ id: 'sow', label: 'Sow seed', cost: price('sow'), ready: s.pollen >= price('sow') }];
      for (const x of UNLOCKS) if (COST[x.id] && has(x.id)) list.push({ id: x.id, label: x.label, cost: price(x.id), ready: s.pollen >= price(x.id) });
      if (u) list.push({ id: 'unlock', label: u.label, cost: u.cost, ready: s.pollen >= u.cost, unlock: u.id });
      return list;
    },
    act(id, args) {
      const a = args && typeof args === 'object' ? args : {};
      if (id === 'gather') { // free: take seed from what grows there, or from a pressed sheet
        if (a.sheet !== undefined) { const h = s.sheets.find((x) => x.no === a.sheet); if (!h) return false; s.packet = { ...h, f: h.f }; return true; }
        const c = cellAt(a.x, a.y), l = steepleAt(c)?.l ?? (lin[c] >= 0 ? s.L[lin[c]] : null);
        if (!l) return false;
        s.packet = { uid: l.uid, a: l.a, w: l.w, d: l.d, hue: l.hue, f: l.f, g: l.g, x: l.x }; return true;
      }
      if (id === 'cross') { // breed the packet in hand with a pressed sheet
        const h = s.sheets.find((x) => x.no === a.sheet), p = s.packet, cost = crossing();
        if (!h || !p || s.pollen < cost || (h.uid === p.uid && h.hue === p.hue)) return false;
        const i = newLineage(p, h); if (i < 0) return false;
        const l = s.L[i]; s.L[i] = null; l.pn = `${latin(p)} and ${latin(h)}`;
        s.packet = { ...l }; s.pollen -= cost; s.use.cross = (s.use.cross ?? 0) + 0.35; return true;
      }
      if (id === 'unlock') {
        const u = next();
        if (!u || s.pollen < u.cost) return false;
        s.pollen -= u.cost; s.life += u.cost * 1.5; s.owned.push(u.id);
        if (u.id === 'whale') { addWhale(); addWhale(); }
        if (u.id === 'herd') { const c = pickCell((c) => lin[c] >= 0 && B[c] > 0.4); if (c >= 0) does.herd(c); }
        say('unlock', -1, { id: u.id, label: u.label });
        return true;
      }
      if (!Object.hasOwn(COST, id) || !has(id) || !does[id]) return false;
      const p = price(id);
      if (s.pollen < p || !does[id](cellAt(a.x, a.y), a)) return false;
      s.pollen -= p; s.use[id] = (s.use[id] ?? 0) + (id === 'sow' || id === 'glass' ? 0.08 : 0.8);
      return true;
    },
    crossing, fare: () => POD,
    // Up to three kinds go in a pod: the ones named, then the packet in hand, then whatever is commonest.
    load(want) {
      const out = [], add = (p) => { if (p && out.length < 3 && !out.some((x) => x.uid === p.uid)) out.push(cleanGenome(p)); };
      if (Array.isArray(want)) for (const w of want.slice(0, 3)) add(typeof w === 'number' ? s.sheets.find((x) => x.no === w) : w && typeof w === 'object' ? w : null);
      if (!out.length) add(s.packet);
      if (!out.length) add(richest());
      return out;
    },
    land(seeds) {
      const good = (c) => isDry(c) && ice[c] < 0.05 && T[c] > 8 && T[c] < 24 && W[c] > 0.15;
      let at = pickCell(good); if (at < 0) at = pickCell(isDry);
      if (at < 0) at = 0;
      seeds.forEach((g, n) => {
        const i = kindOf(g); if (i < 0) return;
        const mid = n ? pickCell((c) => isDry(c) && dot(pos, c, at) > 0.93) : at;
        for (const k of disc(mid < 0 ? at : mid, 0.17)) if (plant(k, i, 0.6)) { F[k] = Math.max(F[k], 0.8); W[k] = Math.max(W[k], 0.35); }
        s.founders = [...s.founders.filter((x) => x.uid !== g.uid), g].slice(-6);
      });
      say('landfall', at, { place: place(at), kinds: seeds.map((g) => latin(g)) });
    },
    // What is here, and what is happening to it.
    look(x, y) {
      const c = cellAt(x, y), e = elev[c] + cone[c], land = e > s.sea, Ts = warmthAt(c), l = lin[c] >= 0 ? s.L[lin[c]] : null;
      const st = steepleAt(c), site = raft ? -1 : s.sites.findIndex((v) => cone[v.c] > 0.05 && dot(pos, v.c, c) > Math.cos(0.09));
      return {
        c, land, raft: raft && land ? cone[c] : 0, sun: Math.max(0, sun[c]) / P.sun, place: place(c), lat: Math.round((lat[c] * 180) / Math.PI), temp: Ts, wet: W[c], soil: F[c], ice: ice[c], cover: B[c], herd: G[c], wood: wood[c], fire: fire[c] > 0, rot: rot[c], cloud: (0.72 * K[c]) / (K[c] + 1),
        steeple: st && { ...st, name: latin(st.l), leaf: warmthAt(st.c) + KW * (0.25 - st.l.a), sick: sick(st.l, st.c), give: 60 * st.size * st.ease * s.bees },
        volcano: site >= 0 ? { ...s.sites[site], height: cone[s.sites[site].c] } : null,
        lineage: l && { ...l, name: latin(l), leaf: Ts + KW * (0.25 - l.a), drunk: (sun[c] * (1 - l.a)) / (sun[c] * (1 - l.a) + thirst), share: count[lin[c]] / Math.max(1, sum0.land) },
      };
    },
    shock(name) {
      if (name === 'impact') {
        const c = rng.int(N); s.haze = 0.5; s.C += 0.5;
        for (const k of disc(c, 1.5)) { B[k] *= 0.05; wood[k] *= 0.1; G[k] *= 0.05; }
        say('impact', c, { place: place(c) });
      } else if (name === 'blightfall') { for (let c = 0; c < N; c++) if (lin[c] >= 0 && rng.chance(0.93)) { B[c] *= 0.05; } say('blightfall', -1); }
      else if (name === 'outpouring') { for (const v of s.sites) erupt(v, 1.3); }
    },
    progress: () => ({ score: s.life, unlocks: s.owned.slice(), collection: s.pressed }),
    freeze() {
      const fields = {};
      for (const k in A) fields[k] = b64(A[k]);
      fields.record = b64(record);
      return JSON.parse(JSON.stringify({ ...s, sum, sum0, rng: rng.state(), fields }));
    },
  };
  s.litter ??= 0; s.steeples ??= []; if (!s.sky) lookUp();
  insolation();
  Tm = s.stat.temperature ?? 14; green = 17 * Math.log(s.air ?? s.C);
  if (raft) currents();
  kinship(); // by the last full second's count; then count anew
  count.fill(0); for (let c = 0; c < N; c++) if (lin[c] >= 0) count[lin[c]]++;
  return sim;
}

export const bots = {
  greedy(sim, rng) {
    const list = sim.actions(), u = list.find((a) => a.id === 'unlock');
    if (u?.ready) return sim.act('unlock');
    if (u && u.cost < 500 && rng.next() < 0.9) return false;
    if (rng.next() > 0.035) return false;
    const m = sim.metrics(), ok = list.filter((a) => a.ready && a.id !== 'unlock' && a.cost < (u ? 60 + u.cost * 0.03 : 1000));
    const want = m.temperature < 10 ? 'wake' : m.temperature > 19 ? 'comet' : m.plankton < 0.045 ? 'whale' : m.colours < 5 ? 'moth' : ok.some((a) => a.id === 'steeple') && sim.state.steeples.length < 8 ? 'steeple' : rng.pick(['sow', 'acorn', 'herd', 'moth', 'whale']);
    const a = ok.find((x) => x.id === want) ?? ok[0];
    return a ? sim.act(a.id, { x: rng.next(), y: 0.2 + 0.6 * rng.next() }) : false;
  },
  griefer(sim, rng) {
    const ok = sim.actions().filter((a) => a.ready), m = sim.metrics();
    const bad = m.temperature > 14 ? ['wake', 'glass', 'herd'] : ['comet', 'tilt', 'herd'];
    const a = ok.find((x) => x.id === 'unlock') ?? ok.find((x) => bad.includes(x.id)) ?? ok[0];
    if (!a) return false;
    return sim.act(a.id, { x: rng.next(), y: rng.next(), by: 0.2, genome: { a: m.temperature > 14 ? 0.1 : 0.82, hue: 0.5, w: m.temperature } });
  },
};
