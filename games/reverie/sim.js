// A sheet of spiking cells near criticality. One tick stands for ~10 ms of the mind's own time.
import { makeRng } from '../../shared/rng.js';
import { WORLD, W, PYRAMID, STELLATE, BASKET, FAN, SPREAD, NUCLEI } from './worlds.js';

export const N = 1200, SPARE = 10, BORN = N - SPARE;   // the last SPARE cells are grafts waiting to be planted
export const K = 32, KIN = 72, D = 8, NONE = 65535;    // out-branches, in-branches, longest delay
export const GX = 16, GY = 10, G = GX * GY;   // the sheet is W × 1; blood is counted per patch
export const SEGS = 8, IMPS = 24, TPS = 10;
const SYLLABLE = ['tee', 'zu', 'ri', 'kiu', 'wit', 'cho', 'la'];
export { W, WORLD, NUCLEI, PYRAMID, STELLATE, BASKET, FAN };
const TRACTS = 4, AVN = 2048, MEM = 8, STDP = 24, CLEAR = 2, NIBS = 0.055, REGIONS = 9;
export const FULL = 2, LARGE = 0.42;   // hold of a memory known by heart; bulk of a great cell

export const P = {
  speed: 0.045, lam: 0.075, long: 0.0004, k0: 17, ki: 31, pi: 0.8, jit: 0.2, low: 0.4, worn: 0.08,
  we: 0.25, wei: 0.15, wi: 0.2, wmax: 0.9,
  leak: 0.72, noise: 0.35, i0: 0.05, adDec: 0.97, tr: 40, u: 0.35,
  ap: 0.0014, am: 0.0042, tp: 5, tm: 7, ai: 0.002, aiBias: 0.15,
  seed: 0.0004, r0: 0.01, hom: 0.05, hand: 0.03, heed: 215, fill: 3, brim: 3, room: 4, stale: 0.08, youth: 0.5, lit: 0.3, slack: 2, sharp: 2.5,
  sup: 0.01, cost: 0.004, wtop: 1.4, wither: 0.055, reach: 0.6, pw: 0.03, ps: 0.6, rs: 0.8,
  gi: 2, salt: 1.6, brink: 1, pump: 0.3, renew: 30, grow: 0.013, span: 600000, wear: 0.4, cued: 1.3, bind: 0.15, breath: 0, tire: 0.12, wean: 0, keep: 5, hops: 4, grip: 0.85, clasp: 0, pass: 0.4, lucid: 0.08,
};

const HOME = P;

export const meta = {
  id: 'reverie', title: 'Reverie', tagline: 'A small mind in gold. Touch it and it remembers.',
  ticksPerSecond: TPS, warmup: 5400, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    rate: { lo: 0.25, hi: 3, desc: 'how often a cell fires, per second of its own time' },
    chain: { lo: 0.82, hi: 0.99, desc: 'sparks lit by each spark: below one it dies out, at one it never ends' },
    unison: { lo: 0.012, hi: 0.27, desc: 'largest share of cells to fire at one moment lately: too much is a seizure' },
    shared: { lo: 0.42, hi: 0.92, desc: 'how evenly the cells share the work: low when some fall silent and others run wild' },
    energy: { lo: 0.45, hi: 0.92, desc: 'sugar and air left in the tissue' },
    tired: { lo: 0.05, hi: 1, desc: 'pressure to sleep' },
    branches: { lo: 14.5, hi: 22.5, desc: 'living branches per cell' },
    memory: { lo: 1, hi: 23, desc: 'impressions held, counted by how well' },
  },
  forces: {
    inhibition: 'basket and fan cells hush their neighbours',
    fatigue: 'branches tire with use and need a moment',
    homeostasis: 'each cell turns itself up or down toward its own pace',
    learning: 'cells that fire in order bind in order',
    blood: 'firing spends local energy; blood follows use, and there is only so much',
    sleep: 'waking builds pressure, sleep drains it',
    pruning: 'idle branches die back',
    sprouting: 'busy cells reach for busy neighbours',
  },
  shocks: {
    blow: 'a knock: everything stops, and half the branches go slack',
    fever: 'heat: cells fire at a touch and inhibition fails',
    faint: 'the blood runs out',
  },
  worlds: {
    octopus: { title: 'The Octopus', desc: 'Eight arms that tire, sleep and dream by themselves, and a small centre that hears them all.', vitals: { rate: { lo: 0.18, hi: 5 }, chain: { lo: 0.75, hi: 0.985 }, unison: { lo: 0.01, hi: 0.25 }, shared: { lo: 0.15, hi: 0.9 }, energy: { lo: 0.5, hi: 0.93 }, tired: { lo: 0.1, hi: 0.85 }, branches: { lo: 15, hi: 22 }, memory: { lo: 0.3, hi: 23.5 } } },
    bird: { title: 'The Songbird', desc: 'Seven nuclei, seven syllables. What it dreams, it sings.', vitals: { rate: { lo: 0.6, hi: 6 }, chain: { lo: 0.77, hi: 0.996 }, unison: { lo: 0.03, hi: 0.35 }, shared: { lo: 0.42, hi: 0.9 }, energy: { lo: 0.65, hi: 0.95 }, branches: { lo: 21.5, hi: 31 }, memory: { lo: 0, hi: 18 } } },
  },
};

// What can be won, in order. The first two not yet owned are on offer.
export const GIFTS = [
  { id: 'soothe', cost: 8, label: 'Soothe', text: 'Rest a palm on the lacquer and that place goes quiet.' },
  { id: 'hum', cost: 45, label: 'Hum', text: 'A steady tone at one place. Rings of firing leave it.' },
  { id: 'lull', cost: 130, label: 'Lull', text: 'Send it to sleep early, or wake it.' },
  { id: 'blood', cost: 300, label: 'Blood', text: 'Call blood to a place. Everywhere else has less.' },
  { id: 'lamp', cost: 600, label: 'The Lamplighter', text: 'A cell that startles at anything new and wakes the whole sheet.' },
  { id: 'graft', cost: 1100, label: 'Graft', text: 'Plant a great fan cell. Storms break on it.' },
  { id: 'whisper', cost: 1800, label: 'Whisper', text: 'Touch where a memory begins and it runs on by itself.' },
  { id: 'pendulum', cost: 2800, label: 'The Pendulum', text: 'Cells that keep time and send a wave at every beat.' },
  { id: 'tract', cost: 4200, label: 'Tract', text: 'Lay a long nerve from one place to another. A fifth takes the oldest one’s place.' },
  { id: 'gild', cost: 5000, label: 'Gild', text: 'Lay solid leaf along one memory. It will never fade, and no new cell settles there.' },
  { id: 'drift', cost: 5600, label: 'Drift', text: 'A dream can be carried out of this mind, into another.' },
];

const HANDS = ['soothe', 'hum', 'lull', 'blood', 'graft', 'whisper', 'tract', 'gild'];
export const CROSS = 600;
export const gildCost = (n) => Math.round(90 * 1.6 ** n) * 10;
const REST = { soothe: 40, hum: 350, lull: 300, blood: 300, graft: 6000, whisper: 60, tract: 9000, gild: 20 };
const VISITORS = ['a stair', 'rain on a sill', 'a kettle', 'a door', 'someone humming', 'a train', 'the clock', 'a curtain', 'steps above', 'a bird', 'a lamp', 'a coat', 'the sea', 'a bicycle', 'a letter', 'the cat', 'a well', 'wet leaves', 'a match', 'an orange', 'the radio', 'a tunnel', 'a ladder', 'snow', 'a spoon', 'the orchard', 'a bell', 'moth wings', 'a corridor', 'a key'];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const patchOf = (x, y) => clamp((x / W * GX) | 0, 0, GX - 1) + GX * clamp((y * GY) | 0, 0, GY - 1);
const milli = (x) => Math.round(x * 1000) / 1000;

// ---- paths are flat lists x0,y0,x1,y1… ----
const lenOf = (p) => { let l = 0; for (let q = 2; q < p.length; q += 2) l += Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1]); return l; };
// a point on an evenly spaced path
export function pointAt(p, f) {
  const n = p.length / 2 - 1, u = clamp(f, 0, 1) * n, k = Math.min(n - 1, u | 0), r = u - k;
  return [p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * r, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * r];
}
// the line as the firing drew it: pushed aside where the cells that fired lay to one side
export function bent(pts, at) {
  let o = at.map((q, g) => { if (!q) return null; const [x, y] = pointAt(pts, (g + 0.5) / SEGS); return [q[0] - x, q[1] - y]; });
  if (!o.some(Boolean)) return pts;
  o = o.map((q, g) => { for (let k = 0; k < SEGS; k++) { const r = o[g - k] ?? o[g + k]; if (r) return r; } });
  for (let n = 0; n < 2; n++) o = o.map((q, g) => [0, 1].map((a) => (q[a] * 2 + o[Math.max(0, g - 1)][a] + o[Math.min(SEGS - 1, g + 1)][a]) / 4));
  return pts.map((x, q) => x + clamp(1.7 * o[q >> 1][q % 2], -0.08, 0.08));
}
function even(p, n) {
  const L = lenOf(p), out = [p[0], p[1]];
  let q = 2, done = 0;
  for (let i = 1; i < n; i++) {
    const want = (L * i) / (n - 1);
    let d = Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1]);
    while (q < p.length - 2 && done + d < want) { done += d; q += 2; d = Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1]); }
    const r = d ? clamp((want - done) / d, 0, 1) : 0;
    out.push(milli(p[q - 2] + (p[q] - p[q - 2]) * r), milli(p[q - 1] + (p[q + 1] - p[q - 1]) * r));
  }
  return out;
}
const apart = (a, b) => { let d = 0; for (let q = 0; q < a.length; q += 2) d += Math.hypot(a[q] - b[q], a[q + 1] - b[q + 1]); return d / (a.length / 2); };

const SHAPES = {
  coil: ['the coil', 'the shell', 'the spring', 'the drain'], ring: ['the ring', 'the lake', 'the coin', 'the well', 'the wreath', 'the moon', 'the bowl', 'the eye'],
  fold: ['the fold', 'the leaf', 'the fish', 'the hairpin', 'the purse'], scribble: ['the scribble', 'the bramble', 'the knot', 'the hair'],
  wave: ['the wave', 'the river', 'the eel', 'the ribbon', 'the swan'], hook: ['the hook', 'the ear', 'the handle', 'the claw', 'the anchor', 'the sickle'],
  bow: ['the bow', 'the bridge', 'the hill', 'the boat', 'the brow', 'the hammock'], fall: ['the fall', 'the rain', 'the root', 'the stem', 'the thread'],
  rise: ['the rise', 'the smoke', 'the mast', 'the reed', 'the chimney'], slope: ['the slope', 'the roof', 'the stair', 'the wing', 'the kite string'],
  horizon: ['the horizon', 'the shore', 'the road', 'the table', 'the long wall'],
};
function shapeName(p, taken) {
  const L = lenOf(p), dx = p[p.length - 2] - p[0], dy = p[p.length - 1] - p[1], chord = Math.hypot(dx, dy);
  let turn = 0, abs = 0, pa = null;
  for (let q = 2; q < p.length; q += 2) {
    const a = Math.atan2(p[q + 1] - p[q - 1], p[q] - p[q - 2]);
    if (pa !== null) { let d = a - pa; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn += d; abs += Math.abs(d); }
    pa = a;
  }
  const t = Math.abs(turn), u = Math.abs(dx), v = Math.abs(dy);
  const list = SHAPES[t > 7.5 ? 'coil' : chord < 0.3 * L ? (t > 4 ? 'ring' : 'fold') : abs > 3 && t < 0.45 * abs ? (abs > 6 ? 'scribble' : 'wave') : t > 2.6 ? 'hook' : t > 1.1 ? 'bow' : v > 1.8 * u ? (dy > 0 ? 'fall' : 'rise') : v > 0.5 * u ? 'slope' : 'horizon'];
  return list.find((n) => !taken.includes(n)) ?? list[0].replace('the ', 'another ');
}

// ---- typed arrays in the save ----
const LAYOUT = {
  px: [Float32Array, N], py: [Float32Array, N], kind: [Uint8Array, N],
  tgt: [Uint16Array, N * K], w: [Float32Array, N * K], nOut: [Uint8Array, N],
  v: [Float32Array, N], ad: [Float32Array, N], res: [Float32Array, N], last: [Int32Array, N],
  cnt: [Uint16Array, N], rate: [Float32Array, N], load: [Float32Array, N], tag: [Float32Array, N], stim: [Int32Array, N],
  buf: [Float32Array, D * N], avb: [Uint16Array, D * N],
  en: [Float32Array, G], flow: [Float32Array, G], use: [Float32Array, G], calm: [Float32Array, G], hab: [Float32Array, G], feed: [Float32Array, G],
  acc: [Float32Array, IMPS * SEGS], accT: [Int32Array, IMPS * SEGS], fired: [Int32Array, IMPS * SEGS], driven: [Int32Array, IMPS * SEGS],
  side: [Float32Array, IMPS * 2], sideT: [Int32Array, IMPS],
  thr: [Float32Array, N], power: [Float32Array, G], salt: [Float32Array, G], bulk: [Float32Array, N], since: [Int32Array, N], cen: [Float32Array, IMPS * 3],
  avS: [Uint16Array, AVN], avL: [Int32Array, AVN], avT: [Int32Array, AVN], avBox: [Uint8Array, AVN * 4],
};
function pack(a) {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let out = '';
  for (let i = 0; i < b.length; i += 8190) out += btoa(String.fromCharCode.apply(null, b.subarray(i, i + 8190)));
  return out;
}
function unpack(str, [T, n]) {
  const a = new T(n), b = new Uint8Array(a.buffer), bin = atob(str);
  for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
  return a;
}

// ---- birth ----
export function createSim({ seed = 1, ablate = [], world = 'home' } = {}) { return host(born(seed, ablate, Object.hasOwn(WORLD, world) ? world : 'home', 21000), {}); }

function born(seed, ablate, world, age) {
  const rng = makeRng(seed), land = WORLD[world], Q = { ...P, ...land.P };
  const A = {};
  for (const k in LAYOUT) A[k] = new LAYOUT[k][0](LAYOUT[k][1]);
  const { px, py, kind, tgt, w, nOut } = A;
  tgt.fill(NONE); A.res.fill(1); A.rate.fill(P.r0); A.thr.fill(1); A.power.fill(1); A.en.fill(0.7); A.flow.fill(1);
  for (const k of ['last', 'stim', 'fired', 'driven']) A[k].fill(-1000);
  for (let i = 0; i < BORN; i++) {
    let bd = -1, bx = 0, by = 0;
    for (let c = 0; c < 6; c++) {
      const [x, y] = land.spot(rng, land.region(i));
      let d = 9;
      for (let j = 0; j < i; j++) { const q = (px[j] - x) ** 2 + (py[j] - y) ** 2; if (q < d) d = q; }
      if (d > bd) { bd = d; bx = x; by = y; }
    }
    px[i] = bx; py[i] = by;
    const r = rng.next();
    kind[i] = r < land.mix[0] ? PYRAMID : r < land.mix[1] ? STELLATE : r < land.mix[2] ? BASKET : FAN;
    A.bulk[i] = 0.012 + 0.05 * rng.next() ** 3; A.since[i] = -rng.int(Q.span * 0.4);
  }
  // a few have been growing for a long time
  for (const [x, y, k, reach] of land.great) {
    let best = -1, bd = 9;
    for (let i = 0; i < BORN; i++) { const d = Math.hypot(px[i] - x * W, py[i] - y); if (kind[i] === k && A.bulk[i] < LARGE && d < bd) { bd = d; best = i; } }
    A.bulk[best] = Math.max(LARGE + 0.03, reach / SPREAD[k]); A.since[best] = -rng.int(Q.span);
  }
  for (let i = BORN; i < N; i++) { px[i] = -9; kind[i] = FAN; }
  const nIn = new Uint8Array(N);
  for (let i = 0; i < BORN; i++) {
    const inh = kind[i] >= BASKET, lam = kind[i] === FAN ? 0.14 : inh ? 0.06 : Q.lam, seen = new Set([i]), r = land.region(i);
    for (let go = 0; go < 60000 && nOut[i] < (inh ? Q.ki : Q.k0); go++) {
      const j = rng.int(BORN);
      if (seen.has(j) || rng.next() > land.tie(r, land.region(j), Math.hypot(px[i] - px[j], py[i] - py[j]), lam) + (inh ? 0 : Q.long)) continue;
      seen.add(j);
      if (nIn[j] >= KIN) continue;
      nIn[j]++;
      const q = i * K + nOut[i]++;
      tgt[q] = j;
      w[q] = (inh ? Q.wi : kind[j] >= BASKET ? Q.wei : Q.we) * Math.exp(0.5 * rng.gauss() - 0.125);
    }
  }
  const sleeper = () => ({ phase: 'wake', left: 0, tired: 0.3, bed: 0.72, deep: 0, dream: 0, arousal: 0, cueAt: 0, hops: 0, at: 0, lead: 0 });
  const s = {
    world, t: 0, z: rng.int(1e9), ablate, ...sleeper(), attend: 0, bored: 0, deaf: 0, nights: 0,
    arms: Array.from({ length: land.zones - 1 }, () => ({ ...sleeper(), tired: rng.range(0.1, 0.6), bed: rng.range(0.6, 0.9) })), zs: new Array(REGIONS).fill(0),
    sweep: 0, look: 0, av: 0, live: [], ext: 0, spikes: 0, ext0: 0, spikes0: 0,
    rate: P.r0, chain: 0.95, unison: 0.05, shared: 0.8, act: 1, limbs: P.k0, hist: new Array(12).fill(0),
    strokes: [], imps: new Array(IMPS).fill(null), frags: [], motifs: [], nextId: 1, quiet: 0,
    leaf: 0, life: 0, owned: [], rest: {}, journal: [], dreams: 0, nextKind: 0,
    hum: null, lamp: null, pendulum: null, tracts: [], grafts: 0, fever: 0, lullT: 0,
    great: [], ra: new Array(REGIONS).fill(0), voice: -1, song: [], sungAt: 0, sung: new Array(REGIONS).fill(0), heard: [],
  };
  for (let q = 0; q < 3; q++) s.motifs.push(visitor(rng, q ? 60 + q * 50 : 12, s.motifs.map((g) => g.name), land));
  s.rng = rng.state();
  // it has lived a little before anyone looks
  const sim = wrap(s, A);
  for (let q = 0; q < age; q++) sim.tick();
  while (!ablate.length && (s.phase !== 'wake' || s.tired > 0.45 || s.deep + s.dream > 0)) sim.tick();
  Object.assign(s, { young: 1, leaf: 0, life: 0, journal: [], dreams: 0, nights: 0, heard: [], motifs: s.motifs.map((g, q) => ({ ...g, life: Math.round(g.life * (q + 1) / 3), wait: 100 + q * 45 })) });
  sim.drainEvents();
  return sim;
}

function visitor(rng, wait, taken = [], land = WORLD.home) {
  let x = rng.range(0.25, W - 0.25), y = rng.range(0.2, 0.8), a = rng.next() * 6.283, k = rng.range(-0.5, 0.5);
  const p = land.tour ? land.tour(rng).map(milli) : [milli(x), milli(y)], n = land.tour ? 0 : 5 + rng.int(6);
  for (let i = 0; i < n; i++) {
    k = clamp(k + rng.range(-0.35, 0.35), -0.8, 0.8); a += k;
    // turn back from the frame
    for (let q = 0; q < 12; q++) { const u = x + Math.cos(a) * 0.12, v = y + Math.sin(a) * 0.12; if (u > 0.08 && u < W - 0.08 && v > 0.08 && v < 0.92) break; a += k < 0 ? -0.35 : 0.35; }
    x += Math.cos(a) * 0.12; y += Math.sin(a) * 0.12;
    p.push(milli(x), milli(y));
  }
  return { pts: p, name: rng.pick(VISITORS.filter((n) => !taken.includes(n))), life: Math.round(rng.range(2400, 9000)), wait, again: 0 };
}

function wake(str) {
  const { arrays, ...s } = JSON.parse(str);
  const A = {};
  for (const k in LAYOUT) A[k] = arrays[k] ? unpack(arrays[k], LAYOUT[k]) : new LAYOUT[k][0](LAYOUT[k][1]);
  return wrap(s, A);
}
export function loadSim(str) { const { away, ...rest } = JSON.parse(str); return host(wake(JSON.stringify(rest)), away); }

// The mind being watched, and the others asleep as they were left. What the hand has won goes along.
function host(now, away) {
  function travel(a) {
    const { s } = now.mind, to = a && a.world;
    if (typeof to !== 'string' || !Object.hasOwn(WORLD, to) || to === s.world || !s.owned.includes('drift')) return false;
    const toll = to === 'home' ? 0 : CROSS;
    if (s.leaf < toll) return false;
    const e = s.journal.find((e) => e.key === a.key) ?? s.journal.at(-1), from = s.world;
    away[from] = now.save();
    const { leaf, life, owned, journal, dreams, nextId } = s, seed = (s.z ^ s.t) >>> 0;
    now = away[to] ? wake(away[to]) : born(seed, s.ablate, to, 9000);
    delete away[to];
    Object.assign(now.mind.s, { leaf: leaf - toll, life, owned, journal, dreams, nextId });
    now.arrive(from, e);
    return true;
  }
  return {
    get mind() { return now.mind; },
    tick() { now.tick(); },
    act: (id, args) => (id === 'travel' ? travel(args) : now.act(id, args)),
    metrics: () => now.metrics(), drainEvents: () => now.drainEvents(), actions: () => now.actions(), shock: (name) => now.shock(name), progress: () => now.progress(),
    save: () => { const own = now.save(); return `${own.slice(0, -1)},"away":${JSON.stringify(away)}}`; },
  };
}


function wrap(s, A) {
  const rng = makeRng(s.rng), land = WORLD[s.world], P = { ...HOME, ...land.P }, sings = s.world === 'bird';
  const zones = [s, ...s.arms], zoneOf = new Uint8Array(N), folk = new Array(REGIONS).fill(0), of = new Uint8Array(N);
  const { salt, bulk, since, cen,  px, py, kind, tgt, w, nOut, v, ad, res, last, cnt, rate, load, tag, stim, buf, avb, en, flow, use, calm, hab, feed, acc, accT, fired, driven, side, sideT, thr, power, avS, avL, avT, avBox } = A;
  for (let i = 0; i < N; i++) of[i] = i < BORN ? land.region(i) : 0;
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, s.ablate.includes(f)]));
  let events = [];
  const emit = (type, more) => { if (events.length < 400) events.push({ type, t: s.t, ...more }); };
  const owns = (id) => s.owned.includes(id);

  // ---- derived, rebuilt on load ----
  const del = new Uint8Array(N * K), pat = new Uint8Array(N), inn = new Uint16Array(N * KIN), nIn = new Uint8Array(N);
  const near = Array.from({ length: G }, () => []);   // cells of a patch and of the ring around it
  const mem = new Int16Array(N * MEM).fill(-1);        // impression·segment codes a cell belongs to
  const size = new Uint8Array(IMPS * SEGS), sideN = new Uint8Array(IMPS), pathN = new Uint8Array(IMPS);
  const sp = new Uint16Array(N), pop = new Uint8Array(G), gilt = new Int32Array(N);   // gilt: a bit for each gilded memory a cell lies on
  const tabP = new Float32Array(STDP), tabM = new Float32Array(STDP), rec = new Float32Array(512);
  for (let q = 0; q < STDP; q++) { tabP[q] = Math.exp(-q / P.tp); tabM[q] = Math.exp(-q / P.tm); }
  for (let q = 0; q < 512; q++) rec[q] = off.fatigue ? 0 : Math.exp(-q / P.tr);
  const dist = (i, j) => Math.hypot(px[i] - px[j], py[i] - py[j]);
  const delay = (i, j) => Math.min(D - 1, 1 + ((dist(i, j) / (kind[i] >= BASKET ? P.speed * 2 : P.speed)) | 0));
  // in-lists stay sorted so that a loaded mind sums in the same order as a running one
  function link(q, j) {
    const o = j * KIN;
    let r = o + nIn[j]++;
    while (r > o && inn[r - 1] > q) { inn[r] = inn[r - 1]; r--; }
    inn[r] = q;
  }
  function unlink(q, j) {
    const e = j * KIN + --nIn[j];
    let r = j * KIN;
    while (inn[r] !== q) r++;
    for (; r < e; r++) inn[r] = inn[r + 1];
  }
  function settle(i) {
    pat[i] = patchOf(px[i], py[i]); pop[pat[i]]++;
    if (i >= BORN) of[i] = of[nearest(px[i], py[i])];
    zoneOf[i] = s.arms.length ? of[i] : 0; folk[zoneOf[i]]++;
    const gx = pat[i] % GX, gy = (pat[i] / GX) | 0;
    for (let y = Math.max(0, gy - 1); y <= Math.min(GY - 1, gy + 1); y++) for (let x = Math.max(0, gx - 1); x <= Math.min(GX - 1, gx + 1); x++) near[y * GX + x].push(i);
  }
  function nearest(x, y) { let b = 0, bd = 99; for (let i = 0; i < BORN; i++) { const d = (px[i] - x) ** 2 + (py[i] - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
  function survey() { near.forEach((l) => { l.length = 0; }); pop.fill(0); folk.fill(0); for (let i = 0; i < N; i++) if (px[i] >= 0) settle(i); }
  survey();
  for (let i = 0; i < N; i++) {
    if (px[i] < 0) continue;
    for (let q = i * K; q < i * K + nOut[i]; q++) { del[q] = delay(i, tgt[q]); inn[tgt[q] * KIN + nIn[tgt[q]]++] = q; }
  }
  function grow(i, j, weight) {
    if (nOut[i] >= K || nIn[j] >= KIN || i === j) return false;
    for (let q = i * K; q < i * K + nOut[i]; q++) if (tgt[q] === j) return false;
    const q = i * K + nOut[i]++;
    tgt[q] = j; w[q] = weight; del[q] = delay(i, j);
    link(q, j);
    return true;
  }
  function prune(i, q) {
    const e = i * K + --nOut[i];
    unlink(q, tgt[q]);
    if (q !== e) { unlink(e, tgt[e]); tgt[q] = tgt[e]; w[q] = w[e]; del[q] = del[e]; link(q, tgt[q]); }
    tgt[e] = NONE; w[e] = 0;
  }

  function avalanche(i) {
    const id = s.av = (s.av + 1) % AVN;
    avS[id] = 0; avT[id] = avL[id] = s.t;
    avBox[id * 4] = avBox[id * 4 + 1] = pat[i] % GX; avBox[id * 4 + 2] = avBox[id * 4 + 3] = (pat[i] / GX) | 0;
    s.live.push(id);
    return id;
  }

  // ======== the cells ========
  function tick() {
    const t = ++s.t, base = (t % D) * N;
    // stray sparks
    const k = P.seed * BORN;
    let n = (k | 0) + (rng.next() < k - (k | 0) ? 1 : 0);
    while (n--) { const i = rng.int(BORN), o = zones[zoneOf[i]]; if (rng.next() < 0.6 * o.deep + 0.7 * o.dream) continue; buf[base + i] += 2.5; avb[base + i] = avalanche(i); s.ext++; }
    for (const st of s.strokes) drive(st, t, base);
    if (s.hum) humming(t, base);
    if (s.pendulum) swing(t, base);
    for (let z = 0; z < zones.length; z++) if (zones[z].dream > 0.5 && t >= zones[z].cueAt) spark(z, t, base);

    let m = 0, z = s.z;
    const ns = P.noise / 2147483648;
    for (let i = 0; i < N; i++) {
      z = (Math.imul(z, 1664525) + 1013904223) | 0;
      const a = (ad[i] *= P.adDec), y = v[i] * P.leak + buf[base + i] + z * ns + P.i0;
      buf[base + i] = 0;
      if (y > thr[i] + a && t - last[i] > 2) { sp[m++] = i; v[i] = 0; } else v[i] = y < -1 ? -1 : y;
    }
    s.z = z; mind.n = m; s.spikes += m;
    s.unison = Math.max(s.unison * 0.9996, m / BORN);

    // only what is attended to is learned fast; what merely passes leaves less, and a whisper teaches nothing
    const taught = s.strokes.some((st) => st.cue) ? 1 : 1 + P.heed * (1 + P.youth * (s.young || 0)) * s.attend * s.attend;
    const ap = off.learning ? 0 : P.ap, am = off.learning ? 0 : P.am;
    const hush = tone();
    for (let q = 0; q < m; q++) {
      const i = sp[q], dt = Math.min(511, t - last[i]), inh = kind[i] >= BASKET, c = pat[i], o = zones[zoneOf[i]];
      // attention and dreaming mute faint branches, so only worn paths carry
      const sharp = Math.max(o.dream, 0.8 * s.attend);
      const r = 1 - (1 - res[i]) * rec[dt];
      res[i] = r * (1 - P.u);
      const amp = inh ? -r * hush * P.gi : r * power[c];
      use[c]++; cnt[i]++; s.zs[zoneOf[i]]++;
      ad[i] += inh ? 0.05 : P.tire + 0.28 * o.deep;
      const heed = o.dream > 0.5 ? 1 : taught;   // a dreaming part does not heed the hand
      const led = t - stim[i] < 2;   // fired by the hand: such order is learned far faster
      const av = avb[base + i], b = av * 4, gx = c % GX, gy = (c / GX) | 0;
      if (avS[av] < 65535) avS[av]++;
      avL[av] = t;
      if (gx < avBox[b]) avBox[b] = gx; else if (gx > avBox[b + 1]) avBox[b + 1] = gx;
      if (gy < avBox[b + 2]) avBox[b + 2] = gy; else if (gy > avBox[b + 3]) avBox[b + 3] = gy;

      const e = i * K + nOut[i], firm = gilt[i];
      for (let y = i * K; y < e; y++) {
        const j = tgt[y], x = ((t + del[y]) % D) * N + j;
        buf[x] += inh || !sharp ? w[y] * amp : w[y] * amp * (1 - sharp + sharp * w[y] * P.sharp);
        if (inh) { if (kind[j] < BASKET) w[y] -= P.ai * P.aiBias * 4 * w[y]; } else {
          avb[x] = av;
          const g = t + del[y] - last[j];
          if (g < STDP && kind[j] < BASKET && !(firm & gilt[j])) w[y] -= am * (led && t - stim[j] < STDP ? heed * 0.5 : 1 - P.clasp * Math.min(1, tag[j]) * (1 - o.dream)) * tabM[g] * w[y] * 1.5 / (1 + 2 * w[y]);   // strong branches are stiff
          if (led && P.wean && of[j] !== of[i] && !firm) w[y] -= P.wean * s.attend * s.attend * w[y];   // to learn one road is to unlearn the others
        }
      }
      if (inh) continue;
      if (mem[i * MEM] >= 0) witness(i, t);
      // a cell that runs too fast, or hears enough already, learns less
      const over = rate[i] > P.brim * P.r0 ? (P.brim * P.r0 / rate[i]) ** 2 : 1, room = over * (load[i] > P.room ? Math.max(0, 2 - load[i] / P.room) : 1);
      const sated = tag[i] > P.fill ? (P.fill / tag[i]) ** 2 : 1, ie = i * KIN + nIn[i], held = Math.min(1, tag[i]), fresh = 1 - P.grip * held * (1 - o.dream) + P.keep * held * o.dream;   // what was just learned holds until night, and dreams settle it
      for (let y = i * KIN; y < ie; y++) {
        const x = inn[y], pre = (x / K) | 0, g = t - last[pre] - del[x];
        if (g < 0 || g >= STDP) continue;
        if (kind[pre] < BASKET) { if (firm & gilt[pre]) continue; const dw = ap * (led && t - stim[pre] < STDP ? heed * sated : fresh) * room * tabP[g] * (P.wmax - w[x]); w[x] += dw; tag[i] += dw * (led && heed > 1 ? s.attend : 0.1 * (1 - o.dream)); } else w[x] += P.ai * tabP[g] * (1 - w[x]);
      }
      // under the hand, a cell reaches for the one that fires next; a whisper only asks
      if (led && heed > 1 && !off.learning && !off.sprouting && s.attend > 0.3) for (let y = 0; y < 5; y++) {
        const j = near[c][rng.int(near[c].length)], g = t - last[j];
        if (g > 1 && g < 8 && kind[j] < BASKET && !(gilt[i] & gilt[j]) && t - stim[j] < 12 && rng.chance(P.bind) && grow(j, i, 0.3)) break;
      }
    }
    for (let q = 0; q < m; q++) last[sp[q]] = t;
    if (sings) hark(m, t);
    if (s.strokes.some((st) => st.done)) { const d = s.strokes.filter((st) => st.done); s.strokes = s.strokes.filter((st) => !st.done); for (const st of d) impress(st); }
    tend(m); tend(m);
    if (t % TPS === 0) second();
  }

  // one cell's slow housekeeping; each cell is visited once a minute
  function tend(m) {
    const i = s.sweep = (s.sweep + 1) % N;
    if (px[i] < 0) return;
    const inh = kind[i] >= BASKET, r0 = inh ? P.r0 * 2 : P.r0, c = pat[i], { deep, dream } = zones[zoneOf[i]];
    rate[i] += (cnt[i] / (N / 2) - rate[i]) * 0.2; cnt[i] = 0;
    tag[i] *= 0.985;
    // crowns grow where there is sugar and no greater crown over them
    let shade = 0;
    for (const j of s.great) if (j !== i) shade += bulk[j] * Math.max(0, 1 - dist(i, j) / (0.22 + 0.25 * SPREAD[kind[j]]));
    bulk[i] = Math.max(0.004, bulk[i] + P.grow * bulk[i] * (1 - bulk[i] - 3 * shade) * Math.min(1, 1.3 * en[c]));
    const f = off.homeostasis ? 0 : P.hom * Math.tanh(1 - rate[i] / r0), e = i * KIN + nIn[i];
    if (!inh) { let sum = 0; for (let q = i * KIN; q < e; q++) if (kind[(inn[q] / K) | 0] < BASKET) sum += w[inn[q]]; load[i] = sum; }
    // sleep pares the weak and spares the strong
    const pare = 0.02 * deep;
    for (let q = i * KIN; q < e; q++) { const x = inn[q], pre = (x / K) | 0; if (kind[pre] < BASKET && !(gilt[i] & gilt[pre])) w[x] *= 1 + f * (f > 0 ? 1 - w[x] / P.wtop : 1 / (1 + 2 * w[x])) - (inh ? pare * P.pi + P.jit * (rng.next() - 0.5) : pare * Math.max(0, 1 - w[x])); }
    if (!off.pruning) {
      for (let q = i * K; q < i * K + nOut[i]; q++) if (w[q] < P.wither * (inh ? 0.3 : 1 + 3 * dist(i, tgt[q])) && rng.chance(P.pw + (P.ps - P.pw) * deep)) { prune(i, q); s.lost = (s.lost || 0) + 1; break; }
    }
    if (!off.sprouting && m && nOut[i] < K && rng.chance(P.reach * (1 - P.rs * Math.max(deep, dream)) * Math.min(2, rate[i] / r0) * Math.min(1, en[c]))) {
      for (let q = 0; q < 6; q++) {
        const j = sp[rng.int(m)];
        if (gilt[i] & gilt[j]) continue;   // between them nothing changes, so nothing would ever wither
        if (rng.next() > land.tie(of[i], of[j], dist(i, j), inh ? 0.06 : 0.1 * (0.9 + 0.6 * bulk[i]))) continue;
        if (grow(i, j, inh ? 0.15 : 0.09)) s.grown = (s.grown || 0) + 1;
        break;
      }
    }
  }

  // ======== the old make room ========
  const sealed = (x, y) => s.imps.some((m) => m && m.gilt && onto(trace(m.pts), x, y)[0] < NIBS);
  // Of a handful, the least used cell goes, or a great one past its time; a young one of its kind settles where there is blood to spare, but not on solid leaf.
  function renew() {
    let i = -1, low = 1e9;
    for (const j of s.great) if (j < BORN && rng.chance(2 * P.renew * TPS * Math.max(0, (s.t - since[j]) / P.span - 0.5) / P.span)) { i = j; emit('fell', { i, x: px[i] / W, y: py[i] }); break; }
    if (i < 0) for (let q = 0; q < 10; q++) { const j = rng.int(BORN), v = rate[j] / P.r0 + 3 * bulk[j] + 2 * (gilt[j] > 0) + (mem[j * MEM] >= 0 && mem[j * MEM] < IMPS * SEGS ? 0.4 : 0); if (v < low) { low = v; i = j; } }
    while (nOut[i]) prune(i, i * K + nOut[i] - 1);
    while (nIn[i]) { const x = inn[i * KIN + nIn[i] - 1]; prune((x / K) | 0, x); }
    let best = -1, bx = 0, by = 0;
    for (let q = 0; q < 6; q++) { const [x, y] = land.spot(rng, of[i]), c = patchOf(x, y), v = flow[c] / (0.5 + pop[c]) * (sealed(x, y) ? 0.01 : 1); if (v > best) { best = v; bx = x; by = y; } }
    px[i] = bx; py[i] = by; survey();
    for (let d = 0; d < D; d++) buf[d * N + i] = 0;
    v[i] = ad[i] = tag[i] = cnt[i] = 0; res[i] = 1; rate[i] = P.r0; last[i] = stim[i] = -1000; since[i] = s.t; bulk[i] = 0.012 + 0.05 * rng.next() ** 3; thr[i] = 1;
    const inh = kind[i] >= BASKET, lam = kind[i] === FAN ? 0.14 : inh ? 0.06 : P.lam;
    for (let q = 0; q < 6000 && nOut[i] < (inh ? P.ki * 0.6 : 12); q++) { const j = rng.int(BORN); if (j !== i && rng.next() < land.tie(of[i], of[j], dist(i, j), lam)) grow(i, j, inh ? P.wi : 0.2); }
    for (let q = 0; q < 6000 && nIn[i] < 12; q++) { const j = rng.int(BORN), inj = kind[j] >= BASKET; if (j !== i && rng.next() < land.tie(of[j], of[i], dist(i, j), inj ? 0.06 : P.lam)) grow(j, i, inj ? P.wi : 0.2); }
    enrolAll();
  }

  // ======== touch ========
  function stroke(pts, more) {
    const st = { pts: pts.slice(), k: 2, off: 0, x: pts[0], y: pts[1], run: 0, v: P.hand, amp: 1.5, av: avalanche(near[patchOf(pts[0], pts[1])][0]), ...more };
    s.strokes.push(st);
    return st;
  }
  // a head runs along the path and rouses the cells under it
  function drive(st, t, base) {
    let go = st.v;
    const p = st.pts;
    while (st.k < p.length) {
      const ax = p[st.k - 2], ay = p[st.k - 1], d = Math.hypot(p[st.k] - ax, p[st.k + 1] - ay);
      if (st.off + go < d) { st.off += go; st.x = ax + (p[st.k] - ax) * st.off / d; st.y = ay + (p[st.k + 1] - ay) * st.off / d; go = 0; break; }
      go -= d - st.off; st.off = 0; st.k += 2; st.x = p[st.k - 2]; st.y = p[st.k - 1];
    }
    if (st.k >= p.length) {
      if (!st.open) st.done = 1; else if (++st.idle > 50) st.done = 1;
      if (st.idle > 3) return;
    } else if (st.open) st.idle = 0;
    if (st.stop && (st.run += st.v) > st.stop) st.done = 1;
    const c = patchOf(st.x, st.y), amp = st.amp * (1 - hab[c]) * (st.own ? (s.deaf ? 0.15 : 1 - 0.9 * Math.max(0, s.bored - 0.3)) : 1);
    s.attend = Math.max(s.attend, (st.own ? (1 - s.deaf) * clamp(2 - 3 * hab[c], 0, 1) : P.pass) * (1 - s.bored));   // what is no longer new is no longer learned
    hab[c] += (st.own ? 0.01 + 0.04 * hab[c] : 0.03) * (1 - hab[c]);
    for (const i of near[c]) {
      const d = Math.hypot(px[i] - st.x, py[i] - st.y);
      if (d > NIBS || kind[i] >= BASKET) continue;
      const kick = amp * (1 - 0.5 * d / NIBS);
      if (t - stim[i] > 3) s.ext += Math.min(1, kick);
      buf[base + i] += kick; avb[base + i] = st.av; stim[i] = t;
    }
  }
  function rouse(x, y, r, amp, base, av) {
    const c = patchOf(x, y);
    for (const i of near[c]) {
      const d = Math.hypot(px[i] - x, py[i] - y);
      if (d < r && kind[i] < BASKET) { buf[base + i] += amp * (1 - 0.5 * d / r); avb[base + i] = av; }
    }
  }
  function humming(t, base) {
    const h = s.hum;
    if (t > h.until) { s.hum = null; return; }
    const beat = (t - h.t0) % 14;
    if (beat === 0) { h.av = avalanche(near[patchOf(h.x, h.y)][0]); s.ext += 4; const c = patchOf(h.x, h.y); hab[c] += 0.03 * (1 - hab[c]); }
    if (beat < 2) rouse(h.x, h.y, 0.08, 1.1 * (1 - hab[patchOf(h.x, h.y)]), base, h.av);
  }
  function swing(t, base) {
    const p = s.pendulum;
    if (t < p.next) return;
    const c = patchOf(p.x, p.y), e = en[c];
    p.last = t;
    // slower when short of blood, slower still asleep
    p.next = t + Math.round((60 + 90 * (1 - e)) * (1 + 1.5 * s.deep + s.dream) * rng.range(0.92, 1.08));
    s.ext += 6;
    rouse(p.x, p.y, 0.09, 1.5 - s.deep, base, avalanche(near[c][0]));
  }
  // A dreaming spark picks a cell that learned lately, goes back to where that began, and gives the first few steps again.
  function spark(z, t, base) {
    const o = zones[z];
    if (o.hops > 0) { o.hops--; o.cueAt = o.hops ? t + 2 : t + 30 + rng.int(35); step(o, t, base); return; }
    let best = -1;
    for (let q = 0; q < 16 * zones.length; q++) { const i = rng.int(BORN); if (zoneOf[i] === z && kind[i] < BASKET && (best < 0 || tag[i] > tag[best])) best = i; }
    if (best < 0) return;
    for (let q = 0; q < 14; q++) { let b = -1, top = 0.2; for (let r = best * KIN; r < best * KIN + nIn[best]; r++) { const j = (inn[r] / K) | 0, v = kind[j] < BASKET ? w[inn[r]] * Math.min(1, tag[j]) : 0; if (v > top) { top = v; b = j; } } if (b < 0) break; best = b; }
    o.at = best; o.lead = avalanche(best); o.hops = P.hops; o.cueAt = t + 2; s.ext += 3;
    step(o, t, base);
  }
  function step(o, t, base) {
    for (const i of near[pat[o.at]]) if (kind[i] < BASKET && dist(i, o.at) < 0.05) { buf[base + i] += 1.5; avb[base + i] = o.lead; stim[i] = t; tag[i] *= 0.94; }
    let b = -1, top = 0.2;
    for (let r = o.at * K; r < o.at * K + nOut[o.at]; r++) { const j = tgt[r], v = kind[j] < BASKET ? w[r] * Math.min(1, tag[j]) : 0; if (v > top) { top = v; b = j; } }
    if (b < 0) o.hops = 0; else o.at = b;
  }

  // ======== impressions: bookkeeping, nothing below acts on the cells ========
  const trace = (pts) => { const o = new Float64Array(82); for (let u = 0; u <= 40; u++) o.set(pointAt(pts, u / 40), u * 2); return o; };
  const onto = (p, x, y) => { let bd = 9, bu = 0; for (let u = 0; u <= 40; u++) { const a = x - p[u * 2], b = y - p[u * 2 + 1], d = a * a + b * b; if (d < bd) { bd = d; bu = u / 40; } } return [Math.sqrt(bd), bu]; };
  const traced = new Map();
  function enrol(slot) {
    const m = s.imps[slot], key = m.pts.join();
    let p = traced.get(key);
    if (!p) traced.set(key, p = trace(m.pts));
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let u = 0; u < 82; u += 2) { x0 = Math.min(x0, p[u]); x1 = Math.max(x1, p[u]); y0 = Math.min(y0, p[u + 1]); y1 = Math.max(y1, p[u + 1]); }
    for (let i = 0; i < BORN; i++) {
      if (kind[i] >= BASKET || px[i] < x0 - 0.15 || px[i] > x1 + 0.15 || py[i] < y0 - 0.15 || py[i] > y1 + 0.15) continue;
      const [bd, bu] = onto(p, px[i], py[i]);
      const code = bd < NIBS ? slot * SEGS + Math.min(SEGS - 1, (bu * SEGS) | 0) : bd > 0.08 && bd < 0.15 ? IMPS * SEGS + slot : -1;
      if (code < 0) continue;
      if (m.gilt && since[i] <= m.gilt && code < IMPS * SEGS) gilt[i] |= 1 << slot;   // one born there later stays free
      for (let q = i * MEM; q < i * MEM + MEM; q++) if (mem[q] < 0) { mem[q] = code; if (code < IMPS * SEGS) { size[code]++; pathN[slot]++; } else sideN[slot]++; break; }
    }
  }
  function enrolAll() {
    if (traced.size > 60) traced.clear();
    mem.fill(-1); size.fill(0); sideN.fill(0); pathN.fill(0); gilt.fill(0);
    for (let q = 0; q < IMPS; q++) if (s.imps[q]) enrol(q);
  }
  enrolAll();

  function witness(i, t) {
    for (let q = i * MEM; q < i * MEM + MEM; q++) {
      const code = mem[q];
      if (code < 0) return;
      const wide = code >= IMPS * SEGS, slot = wide ? code - IMPS * SEGS : (code / SEGS) | 0, o = slot * 3;
      const f = Math.exp((sideT[slot] - t) / 15), g = Math.exp((sideT[slot] - t) / 3);
      side[slot * 2] *= f; side[slot * 2 + 1] *= f; sideT[slot] = t;
      // where the firing is, by its own centre
      cen[o] = cen[o] * g + px[i]; cen[o + 1] = cen[o + 1] * g + py[i]; cen[o + 2] = cen[o + 2] * g + 1;
      if (wide) { side[slot * 2 + 1]++; continue; }
      side[slot * 2]++;
      acc[code] = acc[code] * Math.exp((accT[code] - t) / 4) + 1; accT[code] = t;
      if (t - stim[i] < 3) driven[code] = t;
      if (!sings && acc[code] >= Math.max(2, (cue(slot * SEGS, t) ? P.lit : 0.4) * size[code]) && t - fired[code] > 14) { fired[code] = t; passed(slot, code - slot * SEGS, t); }
    }
  }
  // the hand has just given the beginning of it
  const cue = (o, t) => t - Math.max(driven[o], driven[o + 1]) < 60;
  // Segments lighting in order, on the path but not beside it, with no hand on it: that is a replay.
  function passed(slot, g, t) {
    const o = slot * SEGS, m = s.imps[slot];
    const clear = (side[slot * 2] / Math.max(12, pathN[slot])) / ((side[slot * 2 + 1] + 1) / Math.max(20, sideN[slot]));
    const slack = cue(o, t) ? P.slack : 0;
    for (const dir of [1, -1]) {
      let run = 1, own = t - driven[o + g] < 40 ? 0 : 1, tm = t, first = g;
      for (let j = g - dir, miss = 0; j >= 0 && j < SEGS; j -= dir) {
        const f = fired[o + j];
        if (f <= tm + slack && tm - f < 16 && t - f < 100) { run++; tm = Math.min(tm, f); first = j; if (f - driven[o + j] > 40) own++; miss = 0; } else if (++miss > (slack ? 2 : 1)) break;
      }
      if (own < 2 || t <= tm || (slack && t - tm < run) || clear < (run > own ? P.cued : CLEAR)) continue;
      if (m.play && m.play.dir !== dir && m.play.n >= own && m.play.t1 > t - 12) continue;   // an echo coming back does not undo the telling
      const c = m.play && m.play.dir === dir && m.play.t1 > t - 20 ? m.play : (m.play = { dir, a: first, t0: tm, n: 0, cued: 0, at: new Array(SEGS).fill(0) });
      c.b = g; c.t1 = t; c.n = Math.max(c.n, own); c.cued = Math.max(c.cued, run - own);
      const e = slot * 3; c.at[g] = [milli(cen[e] / cen[e + 2]), milli(cen[e + 1] / cen[e + 2])];
    }
  }
  // how much more the path pushes forward than back
  function drift(pts) {
    if (sings) { const r = way(pts); let f = 0; for (let q = 1; q < r.length; q++) f += bias(r[q - 1], r[q]); return r.length > 1 ? 3 * f / (r.length - 1) : 0; }
    const p = trace(pts), seg = new Int8Array(BORN).fill(-1);
    let f = 0, n = 0;
    for (let i = 0; i < BORN; i++) if (kind[i] < BASKET) { const [d, u] = onto(p, px[i], py[i]); if (d < NIBS) { seg[i] = Math.min(SEGS - 1, (u * SEGS) | 0); n++; } }
    for (let i = 0; i < BORN; i++) {
      const g = seg[i];
      if (g < 0) continue;
      for (let q = i * K; q < i * K + nOut[i]; q++) { const h = tgt[q] < BORN ? seg[tgt[q]] : -1; if (h >= 0) { if (h - g === 1 || h - g === 2) f += w[q]; else if (g - h === 1 || g - h === 2) f -= w[q]; } }
    }
    return n ? f / n : 0;
  }
  const weigh = (m) => { m.hold = Math.max(0, drift(m.pts) / 0.5 - 0.1); };
  function know(m) {
    weigh(m);
    if (!m.known && m.hold > 0.45 && (!m.own || m.shown > 2)) { m.known = 1; earn(6); emit('learned', { id: m.id, name: m.name, own: m.own }); }
  }

  function impress(st) {
    if (st.cue) return;
    const L = lenOf(st.pts);
    if (L < 0.2) return;
    const pts = even(st.pts, 8);
    let like = null, bd = 0.085;
    for (const m of s.imps) { if (!m) continue; const d = Math.min(apart(m.pts, pts), apart(m.was, pts)); if (d < bd) { bd = d; like = m; } }
    if (like) {
      like.shown++; like.t = s.t;
      if (st.own) { like.own = 1; if (!s.deaf) s.bored += P.stale * Math.min(1, Math.max(like.hold / FULL, like.shown / 60)) * (1 - s.bored); }   // what is known by heart soon bores it
      // seen again, it is put right
      if (!like.gilt && like.pts.some((x, q) => x !== pts[q])) { like.pts = like.pts.map((x, q) => milli(x + (pts[q] - x) * 0.5)); enrolAll(); }
      know(like);
      return;
    }
    // the opening of something known is a cue, not a new thing
    for (const m of s.imps) if (m && L < 0.7 * m.len) { let far = 0; for (let k = 0; k < 8; k++) { const [x, y] = pointAt(m.pts, (k / 7) * L / m.len); far = Math.max(far, Math.hypot(x - pts[k * 2], y - pts[k * 2 + 1])); } if (far < 0.1) return; }
    const m = place(pts, st.name ?? shapeName(pts, s.imps.map((m) => m?.name)), st.own ? 1 : 0);
    if (m) emit('impression', { id: m.id, name: m.name, own: m.own });
  }
  function place(pts, name, own) {
    let slot = s.imps.indexOf(null);
    const worth = (m) => (m.gilt ? 1e9 : m.hold + (m.own ? 0.1 : 0));
    if (slot < 0) {
      slot = 0;
      for (let q = 1; q < IMPS; q++) if (worth(s.imps[q]) < worth(s.imps[slot])) slot = q;
      if (s.imps[slot].gilt) return null;
      lose(slot);
    }
    for (let q = slot * SEGS; q < slot * SEGS + SEGS; q++) { fired[q] = -1000; acc[q] = 0; }
    const m = s.imps[slot] = { id: s.nextId++, pts, was: pts.slice(), len: milli(lenOf(pts)), name, own, shown: 1, born: s.t, t: s.t, hold: 0, plays: 0, known: 0, play: null, pull: null, gilt: 0 };
    enrolAll(); weigh(m);
    return m;
  }
  // two that have come to lie on one line are one from then on
  function join(m) {
    const o = s.imps.find((o) => o && o !== m && !(o.gilt && m.gilt) && apart(o.pts, m.pts) < 0.05);
    if (!o) return;
    const [a, b] = o.gilt || (!m.gilt && o.hold > m.hold) ? [o, m] : [m, o];
    a.own = a.own || b.own; a.shown = Math.max(a.shown, b.shown); a.known = a.known || b.known; b.known = 0;
    lose(s.imps.indexOf(b));
    emit('joined', { id: a.id, name: a.name, gone: b.name });
  }
  function lose(slot) {
    const m = s.imps[slot];
    if (m.known) emit('forgotten', { id: m.id, name: m.name });
    s.imps[slot] = null;
    enrolAll();
  }
  const earn = (x) => { s.leaf += x; s.life += x; };

  function review() {
    const q = s.look = (s.look + 1) % IMPS, m = s.imps[q];
    if (m) { know(m); if (!m.gilt && m.hold < 0.2 && s.t - Math.max(m.t, m.born) > 9000) lose(q); }
    if (m) join(m);
    for (const m of s.imps) if (m && m.play && s.t - m.play.t1 > 12) { const p = m.play; m.play = null; told(m, p); }
    s.frags = s.frags.filter((f) => s.t - f.t1 < 120);
  }
  const asleepAt = (x, y) => { const z = zones[zoneOf[near[patchOf(x, y)][0] ?? 0]]; return z.dream > 0.5 || z.deep > 0.5; };
  function told(m, p) {
    const from = (p.a + 0.5) / SEGS, to = (p.b + 0.5) / SEGS, [x, y] = pointAt(m.pts, from), [u, z] = pointAt(m.pts, to), asleep = asleepAt(x, y);
    const f = { id: m.id, name: m.name, from, to, x, y, u, z, t0: p.t0, t1: p.t1, pts: bent(m.pts, p.at), own: m.own };
    if (asleep) for (const e of s.frags) {
      if (e.id === f.id || f.t0 < e.t1 - 4 || f.t0 > e.t1 + 20 || Math.hypot(e.u - x, e.z - y) > 0.18 || apart(cut(e), cut(f)) < 0.2) continue;
      record('blend', `b${e.id}.${f.id}`, `${cap(e.name)} that became ${f.name}`, [...cut(e), ...cut(f)], 24, 1, f.id);
      break;
    }
    s.frags.push(f);
    const whole = asleep ? p.n > 1 && p.n + p.cued > 4 : p.cued ? p.n > 2 && (p.dir > 0 ? p.b >= SEGS - 3 : p.b < 3) : p.n > 4;
    if (!whole) return;
    m.plays++; m.last = s.t;
    if (!asleep) { if (p.cued && p.dir > 0) { earn(2); emit('recall', { id: m.id, name: m.name, own: m.own, from, to }); } else emit('stray', { id: m.id, name: m.name, from, to }); return; }
    const path = cut(f);
    if (p.dir < 0) { record('back', `r${m.id}`, `${cap(m.name)}, backwards`, path, 18, 1, m.id); return; }
    record('dream', `d${m.id}`, cap(m.name), path, 14, 1, m.id);
    // each telling pulls the memory a little toward how it was told
    m.pull ??= new Array(17).fill(0); m.pull[16]++;
    for (let k = 0; k < 8; k++) {
      const g = k / 7 * SEGS - 0.5, a = p.at[clamp(Math.round(g), 0, SEGS - 1)];
      if (!a) continue;
      const [cx, cy] = pointAt(m.pts, (clamp(Math.round(g), 0, SEGS - 1) + 0.5) / SEGS);
      m.pull[k * 2] += a[0] - cx; m.pull[k * 2 + 1] += a[1] - cy;
    }
  }
  // on waking, a memory lies where its branches now are
  function settleNight() {
    let moved = 0;
    for (const m of s.imps) {
      if (!m || !m.pull) continue;
      if (!m.gilt) {
        const pts = even(m.pts.map((x, q) => milli(clamp(x + P.wear * m.pull[q] / m.pull[16], 0.03, q % 2 ? 0.97 : W - 0.03))), 8);
        if (drift(pts) > 0.92 * drift(m.pts)) { m.pts = pts; m.len = milli(lenOf(pts)); moved = 1; }
      }
      m.pull = null;
    }
    if (moved) enrolAll();
  }
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  const cut = (f) => { const o = []; for (let k = 0; k < 6; k++) { const [x, y] = pointAt(f.pts, f.from + (f.to - f.from) * k / 5); o.push(milli(x), milli(y)); } return o; };
  function record(kind, key, title, path, first, again, id) {
    const old = s.journal.find((e) => e.key === key), m = s.imps.find((q) => q && q.id === id);
    if (old) { old.n++; old.t = s.t; old.path = path; earn(again); emit('replay', { kind, title, key, path, id }); return; }
    s.dreams++;
    s.journal.push({ key, kind, title, path, was: m ? m.was : null, own: m ? m.own : 0, n: 1, t: s.t, night: s.nights, no: s.dreams, world: s.world });
    if (s.journal.length > 60) s.journal.shift();
    earn(first);
    emit(kind === 'blend' ? 'blend' : 'dream', { kind, title, key, path, id, own: m ? m.own : 0, no: s.dreams });
  }

  // ======== something carried in from another mind ========
  // Its cells are given branches that run along it, so it is known before it was ever shown.
  function arrive(from, e) {
    for (const [id, x] of [['lamp', { t: -1000 }], ['pendulum', { last: -1000 }]]) if (owns(id) && !s[id]) s[id] = { x: land[id][0], y: land[id][1], ...x, next: s.t + 30 };
    if (!e) return;
    const pts = even(sings ? asSong(e.path) : e.path, 8), name = e.title[0].toLowerCase() + e.title.slice(1), m = s.imps.find((m) => m && m.name === name) ?? place(pts, name, 1);
    if (m) {
      const p = trace(m.pts), on = [];
      for (let i = 0; i < BORN; i++) { const [d, u] = onto(p, px[i], py[i]); if (kind[i] < BASKET && d < (sings ? 0.09 : NIBS)) on.push([u * m.len, i]); }
      for (const [u, i] of on) {
        const next = on.filter(([v, j]) => v > u + 0.03 && v < u + (s.world === 'home' ? 0.16 : 0.45) && j !== i);
        for (let q = 0, got = 0; q < 24 && got < 7 && next.length; q++) {
          const j = rng.pick(next)[1], x = tgt.subarray(i * K, i * K + nOut[i]).indexOf(j);
          if (x >= 0) { w[i * K + x] = Math.max(w[i * K + x], 0.6); got++; continue; }
          if (nOut[i] >= K) { let low = i * K; for (let r = low; r < i * K + nOut[i]; r++) if (w[r] < w[low]) low = r; prune(i, low); }
          if (grow(i, j, 0.6)) got++;
        }
        tag[i] = 1;
      }
      m.from = from; m.known = 1; weigh(m);
    }
    emit('arrive', { from, id: m ? m.id : 0, name, song: m && sings ? way(m.pts) : null });
  }

  // ======== the bird: which nucleus is sounding, and in what order ========
  const part = new Array(REGIONS).fill(0); for (let i = 0; i < BORN; i++) part[of[i]]++;
  function way(pts) {
    const o = [];
    for (let u = 0; u <= 60; u++) { const [x, y] = pointAt(pts, u / 60), r = NUCLEI.findIndex((c) => Math.hypot(c[0] - x, c[1] - y) < c[2] + 0.03); if (r >= 0 && o.at(-1) !== r) o.push(r); }
    return o;
  }
  // a line from elsewhere, as the nuclei it runs nearest to
  function asSong(path) {
    const by = (x, y, not = []) => { let b = 0, bd = 9; NUCLEI.forEach((c, r) => { const d = Math.hypot(c[0] - x, c[1] - y); if (d < bd && !not.includes(r)) { bd = d; b = r; } }); return b; }, o = [];
    for (let u = 0; u <= 20; u++) { const r = by(...pointAt(path, u / 20)); if (!o.includes(r)) o.push(r); }
    while (o.length < 3) o.push(by(NUCLEI[o.at(-1)][0], NUCLEI[o.at(-1)][1], o));
    return o.slice(0, 5).flatMap((r) => NUCLEI[r].slice(0, 2));
  }
  function bias(a, b) {
    let f = 0;
    for (let i = a; i < BORN; i += land.regions) if (kind[i] < BASKET) for (let q = i * K; q < i * K + nOut[i]; q++) if (of[tgt[q]] === b && kind[tgt[q]] < BASKET) f += w[q];
    for (let i = b; i < BORN; i += land.regions) if (kind[i] < BASKET) for (let q = i * K; q < i * K + nOut[i]; q++) if (of[tgt[q]] === a && kind[tgt[q]] < BASKET) f -= w[q];
    return f / part[b];
  }
  function hark(m, t) {
    const { ra } = s;
    for (let r = 0; r < land.regions; r++) ra[r] *= 0.55;
    for (let q = 0; q < m; q++) ra[of[sp[q]]]++;
    let top = 0;
    for (let r = 1; r < land.regions; r++) if (ra[r] / part[r] > ra[top] / part[top]) top = r;
    if (s.voice >= 0 && ra[s.voice] < 0.12 * part[s.voice]) s.voice = -1;
    if (ra[top] > 0.3 * part[top] && s.voice !== top) { s.voice = top; s.sungAt = s.sung[top] = t; if (s.song.length < 40) s.song.push(top); follow(t); }
    if (s.song.length && s.voice < 0 && t - s.sungAt > 16) { if (s.song.length > 2) sung(s.song); s.song = []; }
  }
  // is the song now running along something it was shown?
  function follow(t) {
    for (const m of s.imps) {
      if (!m) continue;
      const r = way(m.pts);
      let n = 0;
      for (let k = Math.min(r.length, s.song.length); k > 1; k--) if (r.slice(0, k).every((x, q) => x === s.song[s.song.length - k + q])) { n = k; break; }
      if (!n) continue;
      const led = s.strokes.some((st) => st.own), at = (k) => clamp(Math.round((k + 0.5) / r.length * SEGS - 0.5), 0, SEGS - 1);
      m.play ??= { dir: 1, a: 0, t0: t, n: 0, cued: led ? 1 : 0, at: new Array(SEGS).fill(0) };
      m.play.b = at(n - 1); m.play.t1 = t; m.play.n = led ? 0 : n >= Math.min(3, r.length) ? 5 : 1;
    }
  }
  function sung(song) {
    const line = song.slice(0, 7), key = 's' + line.join('');
    earn(0.05 * song.length);
    const h = s.heard.find((e) => e.key === key);
    if (h) h.n++; else { s.heard.push({ key, n: 1 }); if (s.heard.length > 240) s.heard.shift(); }
    emit('song', { song: line, asleep: s.phase !== 'wake' });
    if (h && h.n > 1 && line.length > 3) record('song', key, cap(line.map((r) => SYLLABLE[r]).join('-')), line.flatMap((r) => NUCLEI[r].slice(0, 2)), 10, 0.3, 0);
  }

  // ======== once a second ========
  const slide = (x, to, by) => (Math.abs(to - x) <= by ? to : x + Math.sign(to - x) * by);
  function second() {
    const n = s.spikes - s.spikes0, x = s.ext - s.ext0;
    s.spikes0 = s.spikes; s.ext0 = s.ext;
    s.rate += (n / TPS / BORN - s.rate) / 120;
    s.sumN = (s.sumN ?? 100) * (1 - 1 / 300) + n; s.sumX = (s.sumX ?? 4) * (1 - 1 / 300) + x;
    s.chain = 1 - s.sumX / Math.max(1, s.sumN);
    s.act += (n / TPS / BORN / P.r0 - s.act) / 20;
    s.attend = Math.max(0, s.attend - 0.12); s.bored *= 0.998; s.young = (s.young || 0) * 0.9997;
    if (s.bored > 0.7) s.deaf = 1; else if (s.bored < 0.3) s.deaf = 0;
    if (s.fever > 0) s.fever--;
    zones.forEach((o, z) => rest(o, s.zs[z] / TPS / folk[z] / P.r0, z));
    s.zs.fill(0);
    circulate();
    if (s.t % (P.renew * TPS) === 0) renew();
    s.great.length = 0; for (let i = 0; i < N; i++) if (bulk[i] > LARGE && px[i] >= 0) s.great.push(i);
    const keep = [];
    for (const a of s.live) if (s.t - avL[a] > D) ended(a); else keep.push(a);
    s.live = keep;
    review();
    if (s.t % 100 === 0) {
      let a = 0, d = 0, n = 0;
      for (let i = 0; i < BORN; i++) if (kind[i] < BASKET) { a += rate[i]; n++; }
      for (let i = 0; i < BORN; i++) if (kind[i] < BASKET) d += Math.abs(rate[i] - a / n);
      s.shared += (1 - d / Math.max(1e-6, a) - s.shared) * 0.05;
    }
    if (s.t % 600 === 0) { let b = 0; for (let i = 0; i < N; i++) b += nOut[i]; s.limbs = b / (BORN + s.grafts); }
    if (s.phase === 'wake') guests();
    if (s.lamp) lampOf();
  }

  function rest(o, act, z) {
    const awake = o.phase === 'wake', say = (type) => { if (!z) emit(type, { night: s.nights }); else if (type !== 'dreaming') emit(type === 'sleep' ? 'nod' : 'stir', { arm: z }); };
    o.arousal *= 0.985;
    if (awake) o.tired += (0.0004 + 0.0003 * act + 0.0006 * s.attend) * (1.4 - o.tired);
    else o.tired -= o.tired * (0.0062 * o.deep + 0.0016 * o.dream);
    // the more tired it is, the harder it is to wake
    const roused = o.arousal > 0.9 + 3 * Math.max(0, o.tired - 0.6);
    o.left--;
    if (awake) {
      if (!off.sleep && o.left <= 0 && o.tired > o.bed + 0.25 * o.arousal * Math.max(0, 1.1 - o.tired)) { if (!z) s.nights++; o.phase = 'deep'; o.left = Math.round(20 + 25 * o.tired + rng.range(0, 20)); say('sleep'); }
    } else if (roused || (o.phase === 'dream' && o.left <= 0 && o.tired < 0.2)) {
      const broken = roused && o.tired > 0.3;
      o.phase = 'wake'; o.left = 120; o.bed = rng.range(0.66, 0.86); if (!z) settleNight(); say(broken ? 'roused' : 'wake');
    } else if (o.left <= 0) {
      if (o.phase === 'deep') { o.phase = 'dream'; o.left = 55 + rng.int(50); say('dreaming'); } else { o.phase = 'deep'; o.left = Math.round(35 + 60 * o.tired + rng.range(0, 30)); }
    }
    o.deep = slide(o.deep, o.phase === 'deep' ? 1 : 0, 0.12); o.dream = slide(o.dream, o.phase === 'dream' ? 1 : 0, 0.12);
  }

  const tone = () => (off.inhibition ? 0 : s.fever > 0 ? 0.1 : 1);
  function circulate() {
    let sum = 0;
    for (let c = 0; c < G; c++) { flow[c] += (0.3 + use[c] * 0.5 + feed[c] - flow[c]) * 0.02; sum += flow[c]; feed[c] *= 0.99; }
    const share = Math.min(1, 1.2 * G / sum);
    for (let c = 0; c < G; c++) {
      en[c] += P.sup * flow[c] * share * (1 - en[c]) - (off.blood ? 0 : P.cost * use[c] * en[c]);
      // Firing leaves salt outside the cells; past a brink it makes them fire more. Pumping it back takes sugar.
      salt[c] += use[c] / (4 + pop[c]) - salt[c] * P.pump * (0.35 + en[c]);
      use[c] = 0; power[c] = off.blood ? 1 : Math.min(1, en[c] / P.low);
      calm[c] *= 0.88; hab[c] *= 0.988;
    }
    const heat = s.fever > 0 ? 0.8 : 1, salty = P.salt * (1 - 0.5 * tone());   // hushing also shunts the pull of the salt
    const lit = s.lamp && s.t - s.lamp.t < 120 ? s.t - s.lamp.t : -1;
    for (let i = 0; i < N; i++) {
      if (px[i] < 0) continue;
      const c = pat[i];
      let h = heat + calm[c] + 0.06 * Math.max(0, zones[zoneOf[i]].tired - 0.6) - P.lucid * zones[zoneOf[i]].dream - salty * Math.min(1, Math.max(0, salt[c] - P.brink)) + 1.5 * Math.max(0, 0.3 - en[c]) * (off.blood ? 0 : 1);
      if (sings) h -= P.breath * Math.min(1, (s.t - s.sung[of[i]]) / 250) * (1 - 0.7 * s.deep);   // the longer it is silent, the readier
      if (lit >= 0) { const d = Math.hypot(px[i] - s.lamp.x, py[i] - s.lamp.y) / 0.03; if (lit > d && lit < d + 20) h -= 0.05; }
      if (kind[i] < BASKET && cnt[i] > 10 && !off.fatigue) h += P.worn * (cnt[i] - 10);
      thr[i] = h;
    }
  }

  function ended(a) {
    const n = avS[a];
    if (!n) return;
    s.hist[Math.min(11, Math.log2(n) | 0)]++;
    if (n >= 8) earn(0.01 * Math.sqrt(n));
    if (n < 250) return;
    const b = a * 4, wide = (avBox[b + 1] - avBox[b] + 1) * (avBox[b + 3] - avBox[b + 2] + 1) / G, long = avL[a] - avT[a];
    const more = { size: n, x: (avBox[b] + avBox[b + 1] + 1) / 2 / GX, y: (avBox[b + 2] + avBox[b + 3] + 1) / 2 / GY, long };
    if (n > BORN * 2) emit('storm', more); else if (long > 200) emit('round', more); else if (wide > 0.7) emit('wave', more);
  }

  // things outside the panel that keep coming back
  function guests() {
    for (let q = 0; q < s.motifs.length; q++) {
      const g = s.motifs[q];
      g.life--;
      if (--g.wait > 0 || s.strokes.length > 2) continue;
      if (g.life < 0) { s.motifs[q] = visitor(rng, 60 + rng.int(200), [...s.motifs, ...s.imps].map((m) => m && m.name), land); continue; }
      stroke(g.pts, { name: g.name, amp: 1.35 });
      emit('visitor', { name: g.name, pts: g.pts });
      if (g.again > 0) { g.again--; g.wait = 14 + rng.int(12); } else { g.again = rng.int(3); g.wait = 110 + rng.int(200); }
    }
  }
  function lampOf() {
    const l = s.lamp;
    if (s.phase !== 'wake' || s.t < l.next) return;
    l.t = s.t; l.next = s.t + 400 + rng.int(500);
    emit('lamp', {});
  }

  // ======== the hand ========
  function reachable(slot, x, y) { const m = s.imps[slot]; return m ? Math.hypot(m.pts[0] - x, m.pts[1] - y) : 9; }
  const ready = (id) => (s.rest[id] ?? 0) <= s.t;
  const offers = () => GIFTS.filter((g) => !owns(g.id)).slice(0, 2);
  const hands = {
    gild(a, x, y) {
      let best = -1, bd = 0.08;
      for (let q = 0; q < IMPS; q++) if (s.imps[q]) { const [d] = onto(trace(s.imps[q].pts), x, y); if (d < bd) { bd = d; best = q; } }
      if (num(a.id, null) !== null) best = s.imps.findIndex((m) => m && m.id === a.id);
      const m = s.imps[best], n = s.imps.filter((m) => m && m.gilt).length;
      if (!m) return false;
      if (m.gilt) { m.gilt = 0; s.leaf += gildCost(n - 1) / 2; enrolAll(); emit('ungild', { id: m.id, name: m.name }); return true; }
      if (m.hold < 0.45 || s.leaf < gildCost(n)) return false;
      s.leaf -= gildCost(n); m.gilt = s.t; m.known = 1; enrolAll();
      emit('gild', { id: m.id, name: m.name });
      return true;
    },
    stroke(a, x, y) {
      const open = s.strokes.find((st) => st.own && st.open);
      if (a.more || a.end) {
        if (!open) return false;
        if (a.end) { open.open = 0; return true; }
        const p = open.pts, d = Math.hypot(x - p[p.length - 2], y - p[p.length - 1]);
        if (d < 0.012 || p.length > 400 || lenOf(p) > 4) return false;
        p.push(milli(x), milli(y)); open.idle = 0;
        return true;
      }
      if (s.strokes.filter((st) => st.own).length > 1 || (open && !a.open)) return false;
      if (open) open.open = 0;
      let pts = [x, y];
      if (Array.isArray(a.pts)) { pts = []; for (let q = 0; q + 1 < Math.min(120, a.pts.length); q += 2) pts.push(milli(clamp(num(a.pts[q], 0.5), 0, 1) * W), milli(clamp(num(a.pts[q + 1], 0.5), 0, 1))); if (pts.length < 2) return false; } else if (!a.open && num(a.x2, null) !== null) {
        const u = clamp(a.x2, 0, 1) * W, z = clamp(num(a.y2, y), 0, 1), L = Math.hypot(u - x, z - y) || 1, f = Math.min(1, 1.2 / L);
        pts.push(milli(x + (u - x) * f), milli(y + (z - y) * f));
      }
      if (pts.length === 2 && !a.open) pts.push(pts[0] + 0.001, pts[1]);
      stroke(pts, { own: 1, open: a.open ? 1 : 0, idle: 0 });
      const o = zones[zoneOf[nearest(x, y)]]; o.arousal = Math.min(1.5, o.arousal + (o.phase === 'wake' ? 0.08 : 0.35) * (1 - s.bored));
      if (!s.deaf) s.bored += 0.04 * (1 - s.bored);   // too much of it and the mind turns away for a while
      s.rest.stroke = s.t + 10;
      if (s.lamp && s.phase === 'wake' && hab[patchOf(x, y)] < 0.15 && s.t - s.lamp.t > 150) s.lamp.next = s.t + 5;
      return true;
    },
    soothe(a, x, y) {
      for (let c = 0; c < G; c++) { const d = Math.hypot(((c % GX) + 0.5) / GX * W - x, (((c / GX) | 0) + 0.5) / GY - y); if (d < 0.26) calm[c] = Math.min(0.9, calm[c] + 0.6 * (1 - d / 0.3)); }
      zones[zoneOf[nearest(x, y)]].arousal *= 0.8;
      return true;
    },
    hum(a, x, y) { if (s.hum) return false; s.hum = { x, y, t0: s.t + 1, until: s.t + 320, av: 0 }; return true; },
    lull() {
      if (s.phase === 'wake' && (s.tired < 0.3 || s.left > 0)) return false;
      const down = s.phase === 'wake';
      for (const o of zones) if (down) { o.bed = Math.min(o.bed, o.tired - 0.01); o.arousal = 0; } else o.arousal = 1.2;
      return true;
    },
    blood(a, x, y) {
      for (let c = 0; c < G; c++) { const d = Math.hypot(((c % GX) + 0.5) / GX * W - x, (((c / GX) | 0) + 0.5) / GY - y); if (d < 0.2) feed[c] = Math.min(6, feed[c] + 4 * (1 - d / 0.25)); }
      return true;
    },
    graft(a, x, y) {
      if (s.grafts >= SPARE) return false;
      const i = BORN + s.grafts++;
      px[i] = clamp(x, 0.03, W - 0.03); py[i] = clamp(y, 0.03, 0.97); last[i] = stim[i] = -1000; bulk[i] = 0.5; since[i] = s.t;
      settle(i);
      const by = []; for (let j = 0; j < BORN; j++) by.push([dist(i, j), j]);
      by.sort((p, q) => p[0] - q[0]);
      for (let q = 0, got = 0; q < 220 && got < 40; q++) if (kind[by[q][1]] < BASKET && grow(by[q][1], i, 0.12)) got++;
      for (let q = 0; q < K * 4; q += 4) grow(i, by[q + rng.int(4)][1], 0.2);
      emit('graft', { i });
      return true;
    },
    whisper(a, x, y) {
      let best = -1, bd = 0.35;
      for (let q = 0; q < IMPS; q++) { const d = reachable(q, x, y); if (d < bd) { bd = d; best = q; } }
      if (num(a.id, null) !== null) best = s.imps.findIndex((m) => m && m.id === a.id);
      if (best < 0) return false;
      const m = s.imps[best];
      stroke(m.pts, { cue: 1, own: 1, stop: 0.28 * m.len, amp: 1.4 });
      return true;
    },
    tract(a, x, y) {
      const u = clamp(num(a.x2, 0.5), 0, 1) * W, z = clamp(num(a.y2, 0.5), 0, 1);
      if (Math.hypot(u - x, z - y) < 0.25) return false;
      const by = (x, y) => near[patchOf(x, y)].filter((i) => i < BORN && kind[i] < BASKET && Math.hypot(px[i] - x, py[i] - y) < 0.07), from = by(x, y), to = by(u, z);
      let laid = 0;
      for (const i of from) for (let q = 0; q < 4 && to.length; q++) {
        if (nOut[i] >= K) { let low = i * K; for (let r = low; r < i * K + nOut[i]; r++) if (w[r] < w[low]) low = r; prune(i, low); }
        if (grow(i, rng.pick(to), 0.45)) laid++;
      }
      if (!laid) return false;
      s.tracts.push({ x, y, u, z, t: s.t });
      if (s.tracts.length > TRACTS) { const o = s.tracts.shift(), end = new Set(by(o.u, o.z)); for (const i of by(o.x, o.y)) for (let q = i * K + nOut[i] - 1; q >= i * K; q--) if (end.has(tgt[q])) prune(i, q); }
      emit('tract', {});
      return true;
    },
  };

  function act(id, args) {
    const a = args && typeof args === 'object' ? args : {};
    const x = clamp(num(a.x, 0.5), 0, 1) * W, y = clamp(num(a.y, 0.5), 0, 1);
    if (typeof id === 'string' && id.startsWith('win:')) {
      const g = offers().find((o) => o.id === id.slice(4));
      if (!g || s.leaf < g.cost) return false;
      s.leaf -= g.cost; s.owned.push(g.id);
      if (g.id === 'lamp') s.lamp = { x: land.lamp[0], y: land.lamp[1], t: -1000, next: s.t + 30 };
      if (g.id === 'pendulum') s.pendulum = { x: land.pendulum[0], y: land.pendulum[1], last: -1000, next: s.t + 30 };
      emit('gift', { id: g.id, label: g.label });
      return true;
    }
    if (!Object.hasOwn(hands, id) || (id !== 'stroke' && !owns(id))) return false;
    if (!(id === 'stroke' && (a.more || a.end || a.open)) && !ready(id)) return false;
    if (!hands[id](a, x, y)) return false;
    if (id !== 'stroke') s.rest[id] = s.t + REST[id];
    return true;
  }

  const mind = { s, A, nIn, inn, thr, power, sp, n: 0, del, pat, mem, gilt, of, zoneOf, land, way, stroke, drift };
  return {
    mind, tick, act, arrive,
    metrics: () => {
      let e = 0, m = 0, z = 0;
      for (const o of zones) z += o.tired;
      for (let c = 0; c < G; c++) e += en[c];
      for (const i of s.imps) if (i) m += Math.min(1, i.hold / FULL);
      return { rate: s.rate * 100, chain: s.chain, unison: s.unison, shared: s.shared, energy: e / G, tired: z / zones.length, branches: s.limbs, memory: m };
    },
    drainEvents() { const e = events; events = []; return e; },
    actions: () => [
      { id: 'stroke', label: 'Draw', cost: 0, ready: ready('stroke') && s.strokes.filter((st) => st.own).length < 2 },
      ...HANDS.filter(owns).map((id) => ({ id, label: GIFTS.find((g) => g.id === id).label, cost: 0, ready: ready(id) && !(id === 'graft' && s.grafts >= SPARE) && !(id === 'gild' && s.leaf < gildCost(s.imps.filter((m) => m && m.gilt).length)) && !(id === 'lull' && s.phase === 'wake' && (s.tired < 0.3 || s.left > 0)) })),
      ...offers().map((g) => ({ id: 'win:' + g.id, label: g.label, cost: g.cost, ready: s.leaf >= g.cost })),
    ],
    shock(name) {
      if (name === 'blow') { for (let q = 0; q < w.length; q++) if (w[q] && rng.chance(0.5)) w[q] *= 0.75; calm.fill(3); for (let c = 0; c < G; c++) en[c] *= 0.5; }
      if (name === 'fever') s.fever = 200;
      if (name === 'faint') { en.fill(0.03); flow.fill(0.05); }
      emit('shock', { name });
    },
    progress: () => ({ score: s.life, unlocks: s.owned, collection: s.dreams }),
    save: () => JSON.stringify({ ...s, rng: rng.state(), arrays: Object.fromEntries(Object.keys(LAYOUT).map((k) => [k, pack(A[k])])) }),
  };
}

export const bots = {
  greedy(sim, rng) {
    const { s } = sim.mind, can = new Set(sim.actions().filter((a) => a.ready).map((a) => a.id));
    for (const id of can) if (id.startsWith('win:')) { sim.act(id); return; }
    if (s.phase !== 'wake') { if (can.has('whisper') && s.dream > 0.5 && rng.chance(0.2)) { const m = rng.pick(s.imps.filter(Boolean)); if (m) sim.act('whisper', { x: m.pts[0] / W, y: m.pts[1] }); } return; }
    if (can.has('lull') && s.tired > 0.6 && rng.chance(0.2)) { sim.act('lull'); return; }
    if (can.has('graft') && rng.chance(0.02)) { sim.act('graft', { x: rng.next(), y: rng.next() }); return; }
    if (can.has('tract') && rng.chance(0.02)) { const a = rng.pick(s.imps.filter(Boolean)), b = rng.pick(s.imps.filter(Boolean)); if (a && b) sim.act('tract', { x: a.pts[14] / W, y: a.pts[15], x2: b.pts[0] / W, y2: b.pts[1] }); return; }
    if (!can.has('stroke') || !rng.chance(0.3)) return;
    const mine = s.imps.filter((m) => m && m.own && (m.shown < 16 || (s.t - m.t > 12000 && m.hold < 0.6)));
    if (mine.length > 2 || (mine.length && rng.chance(0.98))) { const m = rng.pick(mine); sim.act('stroke', { pts: m.pts.map((q, k) => (k % 2 ? q : q / W)) }); return; }
    const g = visitor(rng, 0, [], sim.mind.land);
    sim.act('stroke', { pts: g.pts.map((q, k) => (k % 2 ? q : q / W)) });
  },
  griefer(sim, rng) {
    const { s } = sim.mind, x = 0.5 + 0.1 * rng.gauss(), y = 0.5 + 0.1 * rng.gauss();
    for (const a of sim.actions()) if (a.ready && a.id.startsWith('win:')) sim.act(a.id);
    if (s.phase !== 'wake') sim.act('lull');
    sim.act('hum', { x, y });
    for (let q = 0; q < 6; q++) sim.act('stroke', { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next() });
    sim.act('blood', { x: rng.chance(0.5) ? 0 : 1, y: 0 });
    if (rng.chance(0.3)) sim.act('soothe', { x: rng.next(), y: rng.next() });
    sim.act('tract', { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next() });
    sim.act('graft', { x: 0.5, y: 0.5 });
  },
};
