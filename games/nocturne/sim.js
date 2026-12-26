// Nocturne: a pond of evolving coupled oscillators. Lengths in metres, time in seconds, energy as a share of full fat.
import { makeRng } from '../../shared/rng.js';

export const W = 18, D = 13;          // pond box; act() takes 0..1 of it
export const NIGHT = 360;             // one dusk-to-dusk
export const MOON = 29;               // nights per moon
export const YEAR = 12;               // nights per year: each is a month
const TPS = 4, DT = 1 / TPS;
const MAX = 256, SP = 14, PADS = 44;
const GX = 6, GY = 4, CELLS = GX * GY;
const LEAVES = 21;                    // pages in the songbook
const RING = 2.1;                     // m/s, speed of a pebble's ring
const ALARM = 7;                      // m/s, speed of a fright
const CLOSE = 3.6;                    // m, nearer than this even those who answer sing along
const STONE = 11;                     // m, how far it carries

export const TOOLS = [
  { id: 'pebble', label: 'Pebble', use: 0 },
  { id: 'pad', label: 'Lily pad', learn: 60, use: 8 },
  { id: 'whistle', label: 'Whistle', learn: 170, use: 6 },
  { id: 'reed', label: 'Reeds', learn: 420, use: 24 },
  { id: 'lantern', label: 'Lantern', learn: 900, use: 40 },
  { id: 'bamboo', label: 'Bamboo knocker', learn: 1700, use: 60 },
  { id: 'cricket', label: 'Crickets', learn: 2800, use: 60 },
  { id: 'koi', label: 'Koi', learn: 4200, use: 90 },
  { id: 'owl', label: 'Owl post', learn: 6000, use: 120 },
  { id: 'rain', label: 'Rain charm', learn: 8200, use: 150 },
  { id: 'spawn', label: 'Far spawn', learn: 10500, use: 260 },
  { id: 'boat', label: 'Paper boat', learn: 14000 },
];
export const RECALL = 900, VOYAGE = 4000;   // dew: singing a leaf back; founding a new water
const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

export const meta = {
  id: 'nocturne', title: 'Nocturne', tagline: 'A pond at night that writes its own music.',
  ticksPerSecond: TPS, warmup: 1800, botEvery: 5, offlineCap: 12 * 3600, cycle: NIGHT,
  vitals: {
    frogs: { lo: 18, hi: 195, desc: 'frogs in the water' },
    kinds: { lo: 1.6, hi: 13.8, desc: 'effective number of kinds living here' },
    rests: { lo: 0.025, hi: 0.95, desc: 'share of the dark with five voices or fewer, over the last nights' },
    insects: { lo: 0.1, hi: 1.7, desc: 'food in the air' },
    bats: { lo: 0.17, hi: 9, desc: 'hunters' },
    accord: { lo: 0.12, hi: 0.8, desc: 'how far the leading choir is from chance: in step, in turns or in waves' },
    clarity: { lo: 0.36, hi: 0.975, desc: 'how much of a call is not masked' },
    tadpoles: { lo: 35, hi: 480, desc: 'tadpoles in the water, over the last night' },
  },
  worlds: {
    tarn: {
      title: 'The tarn', desc: 'A lake under a glacier. Ice comes and goes with the seasons, floes carry the singers about, few sing at once, the northern lights silence them all.',
      vitals: { frogs: { lo: 10, hi: 90 }, kinds: { lo: 1.4, hi: 8 }, rests: { lo: 0.08, hi: 0.94, desc: 'share of the dark with two voices or fewer, over the last nights' }, bats: { lo: 0.2, hi: 5.5, desc: 'hunters: one white owl' }, accord: { lo: 0.18, hi: 0.93 }, clarity: { lo: 0.26, hi: 0.985 }, tadpoles: { lo: 15, hi: 330 } },
    },
    cave: {
      title: 'The cave', desc: 'No moon and no weather. The far wall repeats everything after two seconds, bats feed the pool once a day, blind hunters listen.',
      vitals: { frogs: { lo: 28, hi: 200 }, rests: { lo: 0.015, hi: 0.75 }, insects: { lo: 0.15, hi: 1.4 }, bats: { lo: 0.6, hi: 8, desc: 'hunters: olms under the water' }, accord: { lo: 0.05, hi: 0.75 }, clarity: { lo: 0.26, hi: 0.93 }, tadpoles: { lo: 60, hi: 620 } },
    },
  },
  forces: {
    listening: 'frogs shift their beat to the voices they hear',
    masking: 'calls on the same pitch at the same time hide each other',
    bats: 'bats take whoever calls alone',
    hunger: 'calling burns fat that only insects restore',
    choice: 'females pick the loud, clear and distinct',
    crowding: 'tadpoles starve each other',
    mould: 'a common kind sickens',
    weather: 'warmth sets the pace and who sings, rain brings the females to the water',
  },
  shocks: {
    frost: 'a hard frost kills half the frogs and nearly all insects',
    herons: 'a flock of herons empties the shallows',
    blight: 'the commonest kind nearly dies out',
  },
};

const fr = Math.fround;
// Angles here are in turns.
const SINE = Float64Array.from({ length: 4096 }, (_, i) => Math.sin((i + 0.5) / 4096 * 2 * Math.PI));
const sin1 = (u) => SINE[Math.floor(u * 4096) & 4095], cos1 = (u) => SINE[Math.floor(u * 4096 + 1024) & 4095];
const PAD = ['id', 'x', 'y', 'full', 'r', 'age', 'life', 'turn', 'bud'];
const froze = (o) => { for (const k in o) o[k] = fr(o[k]); return o; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Signed distance to the bank, roughly in metres; positive over water. Wider at the far side, like the view.
const oval = (u, v, p) => Math.pow(Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p), 1 / p);
function pondShore(x, y) {
  const v = (y - 6.3) / 6.1;
  const half = 7.1 + 1.55 * v + 0.55 * Math.sin(y * 0.9 + 1) ;
  const u = (x - 9 - 0.5 * Math.sin(y * 0.55)) / half;
  return (1 - oval(u, v, 2.6)) * Math.min(half, 6.1) + 0.22 * Math.sin(x * 1.7 + y * 0.6) + 0.12 * Math.sin(x * 3.1 - y * 2.3);
}
function tarnShore(x, y) {
  const v = (y - 6.4) / 6.3, half = 7.6 + 1.2 * v + 0.3 * Math.sin(y * 1.3 + 2), u = (x - 9.2 + 0.4 * Math.sin(y * 0.7)) / half;
  return (1 - oval(u, v, 2.1)) * 6.2 + 0.24 * Math.sin(x * 1.1 - y * 0.9) + 0.15 * Math.sin(x * 2.7 + y * 1.9);
}
export const PILLARS = [[4.6, 8.7, 0.62], [13.4, 7.3, 0.72], [8.3, 11.3, 0.5]];
function caveShore(x, y) {
  const v = (y - 6.4) / 6.4, half = 6.9 + 1.3 * v + 0.7 * Math.sin(y * 0.8 + 0.4), u = (x - 9 + 0.7 * Math.sin(y * 0.6 + 1)) / half;
  let d = (1 - oval(u, v, 2.3)) * 6.2 + 0.3 * Math.sin(x * 0.9 + y * 1.1) + 0.14 * Math.sin(x * 2.9 - y * 1.7);
  for (const [cx, cy, r] of PILLARS) d = Math.min(d, Math.hypot(x - cx, y - cy) - r);
  return d;
}

// The same law under other conditions.
// temp: mean, weather, year and night swing; like: the warmth a kind may prefer; bug: where insects thrive
const LANDS = {
  home: {
    shore: pondShore, temp: 17.5, warm: 2.6, year: 3, swing: 5, like: [10.5, 13], bug: [7, 23], carry: 1, life: 1, algae: 1.15,
    pitch: [0.15, 2.85], troop: [11, 6], come: 0.05, sick: 34, seed: [[36, 0.55], [30, 1.45], [24, 2.35]], root: 3.3, pads: 26, heron: 1, prey: 0.0041,
  },
  tarn: {
    shore: tarnShore, temp: 5, warm: 1.8, year: 2.2, swing: 6.5, like: [-1, 10], bug: [-6, 14], carry: 1.9, life: 1.9, algae: 0.72, few: 1,
    pitch: [0.02, 1.35], troop: [8, 4], come: 0.036, sick: 38, seed: [[16, 0.2], [13, 0.7], [11, 1.2]], root: 9, pads: 13, floes: 1, ice: 3.0, prey: 0.0036,
  },
  cave: {
    shore: caveShore, temp: 12, warm: 0.7, year: 0, swing: 1, like: [9.5, 5], bug: [0, 13], carry: 1.25, life: 1.3, algae: 0.95,
    pitch: [0.5, 2.85], troop: [9, 5], come: 0.025, sick: 56, seed: [[22, 0.8], [18, 1.6], [16, 2.4]], root: 9, pads: 0, stones: 13, echo: 1.9, prey: 0.0036,
  },
};
export const shoreOf = (world) => (LANDS[world] ?? LANDS.home).shore;

// Hour of the cycle, 0..1: dusk, night, blue dawn, morning.
export const DUSK = 0.1, DAWN = 0.76, DAY = 0.88;
export function darkness(tau) {
  return smooth(0.02, DUSK, tau) * (1 - smooth(DAWN + 0.02, DAY, tau));
}

const FIELDS = ['x', 'y', 'sex', 'sp', 'pad', 'phase', 'fat', 'tire', 'age', 'life', 'hush', 'on', 'pitch', 'rate', 'listen', 'loud', 'notes', 'timb', 'pref', 'warm',
  'clar', 'cover', 'mask', 'cov', 'near', 'usual', 'kin', 'last', 'busy', 'goal', 'hab', 'uid', 'over'];
const GENES = ['pitch', 'rate', 'listen', 'loud', 'notes', 'timb', 'pref', 'warm'];
const MUT = { pitch: 0.05, rate: 0.03, listen: 0.07, loud: 0.05, notes: 0.28, timb: 0.05, pref: 0.05, warm: 0.05 };
const LIM = { pitch: [0, 3], rate: [0.35, 1.15], listen: [-1, 1], loud: [0.1, 1], notes: [1, 6], timb: [0, 1], pref: [0, 3], warm: [0, 1] };
const NF = FIELDS.length;
const MALE = FIELDS.filter((k) => !['sex', 'busy', 'goal'].includes(k));
const FEMALE = FIELDS.filter((k) => !['sex', 'phase', 'tire', 'on', 'clar', 'cover', 'mask', 'cov', 'near', 'usual', 'kin', 'last', 'over'].includes(k));

// Floats as 15 bits per character: local storage counts characters, and none of these need escaping.
function pack(arr) {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let out = '', acc = 0, bits = 0;
  for (let i = 0; i < u.length; i++) {
    acc = (acc << 8) | u[i]; bits += 8;
    if (bits >= 15) { bits -= 15; out += String.fromCharCode(0x800 + ((acc >>> bits) & 0x7fff)); acc &= (1 << bits) - 1; }
  }
  if (bits) out += String.fromCharCode(0x800 + ((acc << (15 - bits)) & 0x7fff));
  return out;
}
function unpack(str) {
  const u = new Uint8Array(((str.length * 15) >> 5) * 4);
  let acc = 0, bits = 0, n = 0;
  for (let i = 0; i < str.length && n < u.length; i++) {
    acc = (acc << 15) | (str.charCodeAt(i) - 0x800); bits += 15;
    while (bits >= 8 && n < u.length) { bits -= 8; u[n++] = (acc >>> bits) & 255; }
    acc &= (1 << bits) - 1;
  }
  return new Float32Array(u.buffer);
}

const slotsOut = (a) => String.fromCharCode(...a.map((i) => 0x800 + i));
const slotsIn = (str) => Array.from(str, (c) => c.charCodeAt(0) - 0x800);

// Lists of like objects, without repeating their keys.
const ROWS = {
  kinds: ['id', 'name', 'hue', 'shape', 'born', 'from', 'mould', 'peak', 'pitch'],
  reeds: ['x', 'y', 'r', 'g', 'age', 'life'],
  book: ['n', 'f', 't', 'q', 'x', 'by', 's', 'w', 'kept'],
};
const rowsOut = (s) => Object.fromEntries(Object.entries(ROWS).map(([k, keys]) => [k, s[k].map((q) => q && keys.map((c) => q[c]))]));
const rowsIn = (s) => Object.fromEntries(Object.entries(ROWS).map(([k, keys]) => [k, s[k].map((q) => q && Object.fromEntries(q.map((v, j) => [keys[j], v])))]));

const ONSET = ['b', 'br', 'd', 'dr', 'f', 'g', 'gr', 'h', 'k', 'l', 'm', 'n', 'p', 'qu', 'r', 's', 't', 'tr', 'v', 'w', 'z', ''];
const VOWEL = ['a', 'e', 'i', 'o', 'u', 'oo', 'ee', 'ou'];
const CODA = ['l', 'm', 'n', 'r', 'rr', 'mb', 'k', 'p', 't', 'll', 'nk', 'sk', 'v'];
const TAIL = ['er', 'el', 'y', 'ow', 'in', 'a', 'o', 'et', 'um'];
function nameKind(rng) {
  const s = rng.pick(ONSET) + rng.pick(VOWEL) + rng.pick(CODA) + rng.pick(TAIL);
  return s[0].toUpperCase() + s.slice(1);
}

// One character per note: gap, pitch, who, where.
export const readScore = (str) => {
  let t = 0;
  return [...str].map((ch) => { const v = ch.charCodeAt(0) - 0x800; t += (v >> 10) / 20; return { t, pitch: ((v >> 5) & 31) / 10.33, who: (v >> 3) & 3, x: (v & 7) / 7 }; });
};

export const FORMS = ['unison', 'antiphon', 'wave', 'chimera', 'duet', 'thicket'];

const fresh = (seed, ablate, world, rng) => ({
  v: 2, seed, ablate, world, tick: Math.round(0.115 * NIGHT * TPS), uid: 1, past: 0, year0: 0.6,
  warm: 0.3, wet: -0.2, wind: -0.6, blow: rng.next() * 6.283, raining: 0, moon0: 12, ice: 0.25, charge: 0.6, storm: 0, glow: 0, guano: 0.6, worms: 0.5, echo: [],
  food: Array.from({ length: CELLS }, () => 0.7), algae: 0.42, bats: 1.6, heronMem: 0.4, heron: null,
  kinds: Array(SP).fill(null), clutches: [], pads: [], reeds: [], lanterns: [], bamboo: null, crickets: null, koi: [], owl: null, rings: [],
  dew: 0, score: 0, owned: [], learned: {}, book: [], found: 0, seen: '', notes: [], form: '', formT: 0, formDone: 0,
  uni: 0.2, acc: 0.4, rest: 0.35, sung: 2.5, clr: 0.75, busyEma: 0, rnow: 0, callers: 0, lastSplit: 0, young: 220,
});
const POSSESSIONS = ['dew', 'score', 'owned', 'learned', 'book', 'found', 'seen'];

function found(seed, ablate, world, leaf) {
  const rng = makeRng(seed), s = fresh(seed, ablate, world, rng), api = build(s, new Float32Array(MAX * NF), rng);
  api._seedPond(leaf);
  return api;
}
function wake(str) {
  const o = JSON.parse(str), f = new Float32Array(MAX * NF);
  // Later columns are appended, so an older, shorter row still fits.
  [[slotsIn(o.m), MALE, o.mf], [slotsIn(o.w), FEMALE, o.wf]].forEach(([slots, keys, str]) => {
    const q = unpack(str), cols = slots.length ? Math.min(keys.length, Math.round(q.length / slots.length)) : 0;
    slots.forEach((slot, k) => { for (let j = 0; j < cols; j++) f[slot * NF + FIELDS.indexOf(keys[j])] = q[k * cols + j]; });
    slots.forEach((slot) => { if (keys === MALE) f[slot * NF + FIELDS.indexOf('goal')] = -1; else f[slot * NF + FIELDS.indexOf('sex')] = 1; });
  });
  const food = Array.from(unpack(o.s.food));
  const clutches = [];
  const c = unpack(o.c), n = 5 + GENES.length;
  for (let i = 0; i < c.length; i += n) clutches.push(c.slice(i, i + n));
  const pads = [], q = unpack(o.s.pads);
  for (let i = 0; i < q.length; i += PAD.length) pads.push(Object.fromEntries(PAD.map((k, j) => [k, q[i + j]])));
  const base = o.s.v === 2 ? {} : fresh(o.s.seed, o.s.ablate, 'home', makeRng(1));
  return build({ ...base, ...o.s, ...rowsIn(o.s), v: 2, food, clutches, pads, notes: Array.from(unpack(o.s.notes)) }, f, makeRng(o.rng));
}

// One water is awake at a time; the others wait as they were left.
export function createSim({ seed = 1, ablate = [], world = 'home' } = {}) {
  return shell(found(seed, ablate, LANDS[world] ? world : 'home'), {});
}
export function loadSim(str) {
  const o = JSON.parse(str);
  return o.here ? shell(wake(o.here), o.rest) : shell(wake(str), {});
}
function shell(first, rest) {
  let cur = first;
  function travel(to, n, anew) {
    const was = cur.s, leaf = was.book.find((b) => b.n === n), known = rest[to] && !anew;
    if (!LANDS[to] || (to === was.world && !anew) || !was.owned.includes('boat') || (!known && was.dew < VOYAGE)) return false;
    if (!known) was.dew -= VOYAGE;
    const night = cur.env.night + 1, voyage = (was.voyage ?? 0) + 1;
    if (to !== was.world) rest[was.world] = cur.save();
    cur = known ? wake(rest[to]) : found((was.seed * 31 + voyage * 7919) % 2147483647, was.ablate, to, leaf);
    delete rest[to];
    for (const k of POSSESSIONS) cur.s[k] = was[k];
    cur.s.voyage = voyage;
    cur._arrive(night);
    return true;
  }
  const api = {
    W, D,
    get f() { return cur.f; }, get env() { return cur.env; }, get s() { return cur.s; }, get food() { return cur.food; }, get land() { return cur.land; },
    shore: (x, y) => cur.shore(x, y), get waters() { return [cur.s.world, ...Object.keys(rest)]; },
    act(id, args) { return id === 'travel' ? travel(args?.world, args?.leaf, args?.anew) : cur.act(id, args); },
    save: () => JSON.stringify({ here: cur.save(), rest }),
  };
  for (const k of ['tick', 'metrics', 'drainEvents', 'actions', 'shock', 'room', 'hears', 'progress', 'hold']) api[k] = (...a) => cur[k](...a);
  return api;
}

function build(s, f, rng) {
  const A = {};                       // column views, one per field
  const LAND = LANDS[s.world], shore = LAND.shore;
  FIELDS.forEach((k) => { A[k] = new Float32Array(MAX); });
  for (let i = 0; i < MAX; i++) FIELDS.forEach((k, j) => { A[k][i] = f[i * NF + j]; });
  const { x, y, sex, sp, pad, phase, fat, tire, age, life, hush, on, pitch, rate, listen, loud, notes, timb, pref, warm, clar, cover, mask, cov, near, usual, kin, last, busy, goal, hab, uid, over } = A;
  const off = (k) => s.ablate.includes(k);
  const noListen = off('listening'), noMask = off('masking'), noBats = off('bats'), noHunger = off('hunger'), noChoice = off('choice'), noCrowd = off('crowding'), noMould = off('mould'), noWeather = off('weather');
  let events = [];
  const emit = (type, o = {}) => { events.push({ type, ...o }); if (events.length > 400) events.splice(0, 200); };
  const callers = new Int16Array(MAX), males = new Int16Array(MAX);
  let nc = 0, nm = 0;
  const count = new Int32Array(SP), slow = new Float32Array(SP);
  const paces = () => s.kinds.forEach((q, k) => { slow[k] = q ? 0.02 + 0.055 * ((q.shape * 7.3) % 1) : 0; });      // some kinds answer at once, some a breath late
  const now = () => s.tick * DT;
  const food = Float32Array.from(s.food);
  const kernel = (dp) => { const q = dp * 2.9; return 1 / (1 + q * q * q * q); };
  const reach = (p) => LAND.carry * (4.4 - 0.65 * p);
  const voice = (i) => loud[i] * (pad[i] >= 0 ? 1.1 : 0.68);        // a pad is a stage

  const env = { tau: 0, dark: 0, temp: 17, tempo: 1, night: 0, year: 0, moon: 0, moonlight: 0, humid: 0, wind: 0, hear: 1 };
  function readEnv() {
    const t = Math.floor(now());
    env.tau = (t % NIGHT) / NIGHT;
    env.night = Math.floor(t / NIGHT) + s.past;
    env.dark = LAND.echo ? 1 - 0.35 * (1 - darkness(env.tau)) : darkness(env.tau);
    env.year = ((env.night + env.tau + s.year0) % YEAR) / YEAR;               // 0 early summer, 0.5 late autumn
    env.moon = ((env.night + s.moon0) % MOON) / MOON;           // 0 new, 0.5 full
    env.moonlight = (0.5 - 0.5 * Math.cos(env.moon * 2 * Math.PI)) * env.dark * (s.raining ? 0.25 : 1);
    env.temp = LAND.temp + (noWeather ? 0 : LAND.warm * s.warm) + LAND.year * Math.cos(6.2831853 * (env.year - 0.08)) + LAND.swing * (0.5 - smooth(DUSK, DAWN, env.tau));
    env.tempo = Math.exp(0.045 * (env.temp - 17));
    env.wind = noWeather ? 0.35 : smooth(-0.3, 1.6, s.wind) * (LAND.echo ? 0.15 : 1);
    // Wind and rain drown the beat, and a chorus long in step grows deaf to itself.
    env.hear = (1.35 - 1.1 * env.wind - (s.raining && !LAND.echo ? 0.35 : 0)) * (1.65 - 1.6 * s.acc);
    env.humid = noWeather ? 0 : Math.min(1.3, 0.5 * Math.exp(0.55 * s.wet));
  }

  const cellOf = (px, py) => clamp((px / W * GX) | 0, 0, GX - 1) + GX * clamp((py / D * GY) | 0, 0, GY - 1);
  const shelterAt = (px, py) => {
    let k = 0;
    for (const r of s.reeds) { const d = ((px - r.x) ** 2 + (py - r.y) ** 2) / (r.r * r.r); if (d < 1.4) k = Math.max(k, r.g * (1 - d * 0.5)); }
    return k;
  };
  const lampAt = (px, py) => {
    let k = 0;
    for (const l of s.lanterns) { const d = ((px - l.x) ** 2 + (py - l.y) ** 2) / 9; if (d < 4) k += Math.exp(-d) * Math.min(1, l.left / 60); }
    return Math.min(1, k);
  };

  const rim = () => (LAND.ice ? LAND.ice * s.ice : 0);                        // ice grows out from the bank

  // ---- frogs
  function freeSlot() { for (let i = 0; i < MAX; i++) if (!uid[i]) return i; return -1; }
  const about = new Int16Array(MAX);
  function perch(i, tx, ty, spread) {
    // Look at a few places to sit: company is good, a crowd is not, reeds are safe.
    let best = -1e9, bx = x[i], by = y[i], bp = -1;
    const night = env.dark > 0.3, far = (spread * 2.2 + 3.5) ** 2;
    let m = 0;
    for (let j = 0; j < MAX; j++) if (uid[j] && j !== i && (x[j] - tx) ** 2 + (y[j] - ty) ** 2 < far) about[m++] = j;
    for (let k = 0; k < 8; k++) {
      let px, py, p = -1;
      if (s.pads.length && rng.chance(sex[i] ? 0.06 : night ? 0.72 : 0.15)) {
        p = rng.int(s.pads.length);
        const q = s.pads[p], a = rng.next() * 6.283, r = q.r * 0.75 * Math.sqrt(rng.next());
        px = q.x + Math.cos(a) * r; py = q.y + Math.sin(a) * r;
        if (Math.hypot(px - tx, py - ty) > spread * 2.2) continue;
      } else {
        px = tx + rng.gauss() * spread; py = ty + rng.gauss() * spread;
        const d = shore(px, py) - rim();
        if (d < 0.1 || (d > (sex[i] ? 1.1 : 1.7) && rng.chance(sex[i] ? 0.97 : 0.8))) continue;
      }
      let u = -0.08 * Math.hypot(px - x[i], py - y[i]) + 0.5 * rng.next() + (night ? 0.35 : 1.6) * shelterAt(px, py) + (fat[i] < 0.5 ? 0.8 : 0.2) * food[cellOf(px, py)];
      for (let q = 0; q < m; q++) {
        const j = about[q], d2 = (x[j] - px) ** 2 + (y[j] - py) ** 2;
        if (d2 < 0.5) u -= 3;
        else if (d2 < 1.6) u -= 0.5;
        else if (d2 < 12 && sp[j] === sp[i]) u += 0.07;
      }
      if (u > best) { best = u; bx = px; by = py; bp = p; }
    }
    if (best > -1e8) { x[i] = bx; y[i] = by; pad[i] = bp < 0 ? -1 : s.pads[bp].id; }
  }
  function spawn(kind, genes, px, py, opts = {}) {
    const i = freeSlot();
    if (i < 0) return -1;
    for (const k of FIELDS) A[k][i] = 0;
    uid[i] = s.uid++;
    sp[i] = kind; sex[i] = opts.sex ?? (rng.chance(0.42) ? 1 : 0);
    x[i] = px; y[i] = py; pad[i] = -1; goal[i] = -1;
    GENES.forEach((g, k) => { A[g][i] = genes[k]; });
    phase[i] = rng.next(); fat[i] = opts.fat ?? 0.6; age[i] = opts.age ?? 0;
    life[i] = LAND.life * (2.4 + 2.6 * rng.next());
    if (sex[i]) phase[i] = 0; else { clar[i] = 0.75; cover[i] = 0.3; last[i] = -99; }
    perch(i, px, py, opts.spread ?? 2);
    return i;
  }
  function kill(i) { uid[i] = 0; on[i] = 0; }
  function newKind(rngv, parent, name, look) {
    const k = s.kinds.findIndex((q) => !q);
    if (k < 0) return -1;
    let hue = 0, far = -1;                                      // a colour unlike the neighbours'
    for (let i = 0; i < 5; i++) { const h = Math.round(rngv.next() * 100) / 100, d = Math.min(1, ...s.kinds.map((q) => (q ? Math.min(Math.abs(q.hue - h), 1 - Math.abs(q.hue - h)) : 1))); if (d > far) { far = d; hue = h; } }
    s.kinds[k] = { id: s.uid++, name: name ?? nameKind(rngv), hue: look?.hue ?? hue, shape: Math.round((look?.shape ?? rngv.next()) * 100) / 100, born: env.night, from: parent, mould: 0, peak: 0, pitch: look?.pitch ?? 1.5 };
    return k;
  }
  // Of a few throws, the one least like the kinds already here.
  function unlike(of) {
    let best = 0, far = -1;
    for (let i = 0; i < 4; i++) { const v = rng.next(), d = Math.min(1, ...s.kinds.map((q) => (q ? Math.abs(of(q) - v) : 1))); if (d > far) { far = d; best = v; } }
    return best;
  }
  const child = (g, h) => GENES.map((k, j) => clamp((rng.chance(0.5) ? g[j] : h[j]) * 0.7 + (g[j] + h[j]) * 0.15 + rng.gauss() * MUT[k], LIM[k][0], LIM[k][1]));
  const genesOf = (i) => GENES.map((g) => A[g][i]);
  // A kind arrives; `song` is what a leaf remembers of it.
  function troop(n, p, edge, song) {
    const family = song?.shape ?? unlike((q) => q.shape);
    const k = newKind(rng, null, song?.name, { shape: family, hue: song?.hue, pitch: Math.round(p * 100) / 100 });
    if (k < 0) return -1;
    const g = [p, 0.5 + 0.4 * rng.next(), rng.chance(0.62) ? 0.45 + 0.5 * rng.next() : -0.9 + 0.7 * rng.next(), 0.65 + 0.25 * rng.next(), 1.6 + 3.8 * rng.next(), family, p, 0.15 + 0.7 * rng.next()];
    if (song) { g[1] = song.rate; g[2] = song.listen; }
    const a = rng.next() * 6.283;
    for (let i = 0; i < n; i++) {
      const px = edge ? 9 + 7 * Math.cos(a) + rng.gauss() : rng.range(2, W - 2), py = edge ? 6.3 + 5 * Math.sin(a) + rng.gauss() : rng.range(1, D - 1);
      spawn(k, child(g, g), clamp(px, 1, W - 1), clamp(py, 0.6, D - 0.6), { age: rng.next() * 2, fat: 0.5 + 0.4 * rng.next(), sex: i % 5 < 2 ? 1 : 0, spread: 1.6 });
    }
    return k;
  }

  // ---- calling
  function call(i, tc, dur) {
    const xi = x[i], yi = y[i], pi = pitch[i], R = reach(pi), ri2 = 1 / (R * R), li = voice(i), push = loud[i];
    clar[i] += (li / (li + mask[i]) - clar[i]) * 0.14;          // settle the previous call
    cover[i] += (1 - Math.exp(-0.55 * cov[i]) - cover[i]) * 0.14;
    mask[i] = 0; cov[i] = 0;
    for (let k = 0; k < nm; k++) {
      const j = males[k];
      if (j === i) continue;
      const dx = x[j] - xi, dy = y[j] - yi, d2 = dx * dx + dy * dy;
      if (d2 > 90) continue;
      const L = li / (1 + d2 * ri2);
      const dp = pitch[j] - pi, same = kernel(dp);
      if (sp[j] === sp[i]) near[j] += L; else { near[j] += 0.2 * L * same; if (!noMask) over[j] += L / (1 + 1.6 * dp * dp); }
      if (!on[j]) continue;
      const gap = tc - last[j];
      if (gap < 0.45) {
        if (gap < 0.24) { const c = 1 / (1 + d2 * 0.06); cov[i] += c; cov[j] += c; }
        if (!noMask) {
          const Rj = reach(pitch[j]), Lj = voice(j) / (1 + d2 / (Rj * Rj));
          const rough = gap < 0.07 ? 0.1 : gap < 0.17 ? (gap - 0.06) * 9 : 1;      // exact unison fuses, near misses blur
          mask[i] += Lj * same * rough; mask[j] += L * same * 0.45 * rough;        // the leader is heard better
        }
      }
      if (!noListen) {
        const lead = voice(i) / (0.3 + voice(j)), hear = L * (0.08 + 0.92 * same) * Math.min(2, lead * lead);       // the loud are followed more than they follow
        kin[j] += 0.24 * hear;
        const th = phase[j] + rate[j] * env.tempo * Math.sqrt(d2) * (listen[j] < 0 ? 0.01 : slow[sp[j]]);
        const k = listen[j] * 2.2 * Math.max(0.05, env.hear) * hear / (0.6 + kin[j]);
        phase[j] -= (k < 0 && d2 < CLOSE * CLOSE ? -k : k) * sin1(th);   // follow; or sing with those close by and answer the far ones
      }
    }
    last[i] = tc;
    if (LAND.echo) { const slot = s.tick % 16, e = s.echo; e.push(slot, sp[i], li, Math.round((tc - Math.floor(tc)) * 1000) / 1000, pi); }
    if (!noHunger) fat[i] -= 0.0026 * (0.3 + 2.4 * push * push * push) * (0.7 + 0.12 * notes[i]);
    tire[i] += 0.024 * (0.5 + push) * (0.75 + 0.08 * notes[i]) * (1 + 10 * Math.max(0, 0.16 - s.rest));      // after loud nights they are hoarse
    if (nc < 9 || uid[i] % (nc < 20 ? 2 : 4) === 0) {            // the scribe follows a few voices, not all
      s.notes.push(fr(tc), pi, fr(xi / W), sp[i]);
      if (s.notes.length > 224) s.notes.splice(0, 72);
    }
    calls++;
  }
  let calls = 0;

  function startle(i, secs, used = 0.22, bold = 1) {
    if (rng.next() < hab[i] * bold) return false;
    hab[i] = Math.min(0.95, hab[i] + used);
    hush[i] = Math.max(hush[i], now() + secs); on[i] = 0;
    return true;
  }

  function frogSecond(i) {
    const t = now(), dark = env.dark;
    const size = 1.3 - 0.2 * pitch[i];
    age[i] += (1 + 0.35 * s.kinds[sp[i]].mould) / NIGHT;
    hab[i] *= 0.9965;
    if (!sex[i]) tire[i] *= 0.97;
    const c = cellOf(x[i], y[i]);
    if (!noHunger) {                                              // the strong hold the good spots
      const eat = 0.0042 * (on[i] ? 0.25 : dark > 0.3 ? 1 : 0.45) * (1 - fat[i]) * (0.5 + fat[i]) * food[c] / (food[c] + 0.45) * 1.6;
      fat[i] += eat - 0.00115 * size * env.tempo;
      food[c] -= eat * 0.65 * size;
    } else fat[i] += 0.0042 * (1 - fat[i]) * food[c];
    if (fat[i] <= 0 || age[i] > life[i]) { kill(i); return; }
    if (!sex[i]) { usual[i] += (near[i] - usual[i]) * 0.06; near[i] *= 0.75; over[i] *= 0.75; kin[i] *= 0.94; }
    const quiet = t < hush[i];

    if (!sex[i]) {
      if (on[i]) {
        const lost = usual[i] > 0.8 && near[i] < 0.35 * usual[i];
        const drown = over[i] > 1.5 * near[i] + 2 ? 0.06 : LAND.few ? 0.06 * near[i] / (near[i] + 3) : 0;       // outnumbered in his own register, he gives way
        const stop = (dark < 0.35 ? 0.3 : 0) + (tire[i] > 0.6 ? (tire[i] - 0.6) * 0.9 : 0) + (fat[i] < 0.26 ? 0.4 : 0) + (lost ? 0.22 : 0) + drown + 0.3 * smooth(0.45, 0.9, s.glow);
        if (quiet || rng.next() < stop) on[i] = 0;
      } else if (!quiet && dark > 0.4 && age[i] > 0.25 && fat[i] > 0.42 && tire[i] < 0.4) {
        const n2 = near[i] * near[i] * (LAND.few ? 0.05 : 1);
        const go = (0.013 + 0.25 * n2 / (4 + n2)) * (1.2 - tire[i] * 2.5) * (0.7 + 0.5 * env.humid) * (0.10 + 1.22 * Math.exp(-(((env.temp - LAND.like[0] - LAND.like[1] * warm[i]) / 2.7) ** 2)))      // each kind has its weather
          / (1 + ((over[i] + (LAND.few ? 2.4 * near[i] : 0)) / 4) ** 2) * (1 - 0.97 * smooth(0.25, 0.7, s.glow));                                                  // and waits for a gap in his register
        if (rng.next() < go) { on[i] = 1; phase[i] = rng.next(); }
      }
      const roam = on[i] ? 0.0015 : dark > 0.3 ? 0.012 : 0.02;
      if (rng.next() < roam) perch(i, x[i], y[i], 1.6);
      return;
    }
    // Females listen, choose by ear alone, then swim to the voice.
    if (goal[i] >= 0) {
      const j = goal[i];
      if (!uid[j] || quiet) { goal[i] = -1; return; }
      const dx = x[j] - x[i], dy = y[j] - y[i], d = Math.hypot(dx, dy);
      if (d > 0.5) { const step = Math.min(d, 0.55); x[i] += dx / d * step; y[i] += dy / d * step; pad[i] = -1; return; }
      goal[i] = -1; busy[i] = t + NIGHT * 0.7;
      fat[i] -= noHunger ? 0 : 0.24;
      const wrong = sp[i] !== sp[j];
      const g = child(genesOf(i), genesOf(j));
      if (!wrong || rng.chance(0.06)) s.clutches.push(Float32Array.of(sp[i], 26 * (0.6 + 0.6 * fat[i]), 0, x[i], y[i], ...g));
      return;
    }
    if (dark > 0.6 && fat[i] > 0.55 && age[i] > 0.4 && t > busy[i] && !quiet && rng.next() < 0.002 + 0.066 * env.humid) choose(i);      // rain brings them down to the water
    else if (rng.next() < (dark > 0.3 ? 0.012 : 0.02)) perch(i, x[i], y[i], 2);
  }

  function choose(i) {
    let best = 0.035, pick = -1, mt = 0, suitors = 0;
    for (let k = 0; k < nc; k++) mt += timb[callers[k]];
    mt /= nc || 1;
    if (noChoice) { if (nc) goal[i] = callers[rng.int(nc)]; return; }
    for (let k = 0; k < nc; k++) {
      const j = callers[k], R = reach(pitch[j]);
      const d2 = (x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2;
      const dp = (pitch[j] - pref[i]) / 0.3;
      const v = voice(j) / (1 + d2 / (R * R)) * Math.exp(-0.5 * dp * dp) * clar[j] * clar[j] * (1 + 1.3 * cover[j]) * (0.7 + 0.1 * notes[j]) * (1 + Math.abs(timb[j] - mt)) * Math.exp(0.45 * rng.gauss());
      if (dp * dp < 2.5) suitors++;
      if (v > best) { best = v; pick = j; }
    }
    if (rng.next() * (suitors + (LAND.few ? 0.3 : 1.5)) > suitors) { pick = -1; busy[i] = now() + 70; }      // with few to compare she waits
    goal[i] = pick;
  }

  // ---- the pond, once a second
  function slowStep() {
    const t = now(), { dark, temp, moonlight, humid, tau } = env;
    if (!noWeather) {
      s.warm += -s.warm / 380 + rng.gauss() * Math.sqrt(2 / 380);
      s.wet += -s.wet / 700 + rng.gauss() * Math.sqrt(2 / 700);
      s.wind += -s.wind / 600 + rng.gauss() * Math.sqrt(2 / 600);
      const was = s.raining;
      s.raining = s.raining ? +(s.wet > 0.55) : +(s.wet > 1.25);
      if (s.raining && !was) emit('rain');
      s.blow += rng.gauss() * 0.03;
    }

    if (LAND.ice) iceAndSky();
    if (LAND.echo) caveStep();

    // insects
    const K = Math.max(0.12, 0.2 + 0.95 * smooth(LAND.bug[0], LAND.bug[1], temp) + 0.5 * humid) * (LAND.echo ? 0.3 + 0.8 * s.guano : LAND.ice ? 1 - 0.5 * s.ice : 1);
    let mean = 0, lamp = 0;
    for (const l of s.lanterns) { l.left--; lamp += Math.min(1, l.left / 60); }
    if (s.lanterns.some((l) => l.left <= 0)) s.lanterns = s.lanterns.filter((l) => l.left > 0);
    for (let c = 0; c < CELLS; c++) mean += food[c];
    mean /= CELLS;
    let share = 1;
    if (lamp) { share = 0; for (let c = 0; c < CELLS; c++) share += (1 + 2.5 * lampAt(((c % GX) + 0.5) * W / GX, (((c / GX) | 0) + 0.5) * D / GY)) / CELLS; }
    for (let c = 0; c < CELLS; c++) {
      const pull = lamp ? lampAt(((c % GX) + 0.5) * W / GX, (((c / GX) | 0) + 0.5) * D / GY) : 0;
      food[c] += food[c] * 0.021 * (1 - food[c] / K) - (0.0011 * s.bats * dark + (LAND.echo ? 0.004 * s.worms : 0)) * food[c] + (mean * (1 + 2.5 * pull) / share - food[c]) * (lamp ? 0.03 : 0.012) + (LAND.echo ? 0.001 : 0.0002);
      if (food[c] < 0.001) food[c] = 0.001;
    }

    // tadpoles
    let tad = 0;
    for (const c of s.clutches) { tad += c[1] * (0.3 + c[2]); s.young += c[1] / NIGHT; }
    s.young -= s.young / NIGHT;
    const shade = s.pads.length * 0.005;
    s.algae += s.algae * 0.012 * (LAND.algae - (LAND === LANDS.home ? shade : 0) + (LAND.echo && s.raining ? 0.3 : 0) - s.algae) - (noCrowd ? 0 : 0.000034 * tad * s.algae) + 0.00005;
    let total = 0;
    count.fill(0);
    for (let i = 0; i < MAX; i++) if (uid[i]) { count[sp[i]]++; total++; }
    if (!noMould) for (let k = 0; k < SP; k++) {
      const q = s.kinds[k];
      if (q) q.mould = Math.round(1e5 * (q.mould + ((count[k] / LAND.sick) ** 2 - q.mould) / 1700)) / 1e5;
    }
    const born = [];
    for (let k = s.clutches.length - 1; k >= 0; k--) {
      const c = s.clutches[k], q = s.kinds[c[0]];
      if (!q) { s.clutches.splice(k, 1); continue; }
      const hungry = noCrowd ? 0 : (1 - s.algae) ** 2 * 0.013 * (1.15 - c[2]) ** 2;   // the big ones eat first
      let die = 0.0012 + hungry + 0.0028 * q.mould;
      // Koi cannot reach the shallows or the reeds, and leave when there is little to eat.
      for (const o of s.koi) if ((o.x - c[3]) ** 2 + (o.y - c[4]) ** 2 < 2.5 && shore(c[3], c[4]) > 1.1 && shelterAt(c[3], c[4]) < 0.3) { const bite = 0.012 * c[1] * c[1] / (c[1] * c[1] + 120); die += bite; o.fed += bite * c[1]; }
      c[1] -= c[1] * die;
      c[2] += 0.0028 * (0.5 + 0.5 * (noCrowd ? 1 : s.algae)) * Math.exp(0.05 * (temp - 17));
      if (c[1] < 0.5) s.clutches.splice(k, 1);
      else if (c[2] >= 1 && (tau > 0.93 || tau < 0.3)) { s.clutches.splice(k, 1); born.push(c); }
    }
    for (const c of born) {
      const n = Math.floor(c[1] * 0.34 + rng.next());
      const g = Array.from(c.subarray(5));
      for (let j = 0; j < n; j++) spawn(c[0], child(g, g), c[3], c[4], { spread: 2.4 });
    }

    hunt();
    if (LAND.heron) dawnHeron(total);
    drySun();
    if (s.owl) owlStep();
    if (s.koi.length) koiStep();
    padStep();
    if ((s.tick / TPS) % 30 === 0) census();
    listenIn();
    compact();
  }

  // Bats at home, an owl that hunts by the northern lights, blind salamanders in the cave.
  function hunt() {
    const { dark, moonlight } = env;
    let mean = 0, tad = 0;
    for (let c = 0; c < CELLS; c++) mean += food[c];
    mean /= CELLS;
    if (LAND.echo) for (const c of s.clutches) tad += c[1];
    const prey = LAND.echo ? Math.min(1.2, tad / 220) : LAND.ice ? 0.75 : mean;
    s.bats += s.bats * (LAND.prey * prey - 0.0049 - 0.00035 * s.bats) + (LAND.echo ? 0.0026 : 0.0008);
    if (noBats) return;
    const light = LAND.ice ? 0.3 + 1.5 * s.glow : LAND.echo ? 0.24 : 1 - 0.55 * moonlight;
    const rateB = s.bats * 0.016 * dark * light * (s.raining ? 0.4 : 1) * Math.min(2.5, nc / 7);
    if (rng.next() >= rateB) return;
    let sum = 0;
    const w = (i) => voice(i) * (1.03 - cover[i]) ** 3 * (1 - 0.75 * shelterAt(x[i], y[i])) * (1 + 1.5 * lampAt(x[i], y[i])) * (LAND.echo && pad[i] >= 0 ? 0.12 : 1);
    for (let k = 0; k < nc; k++) sum += w(callers[k]);
    let r = rng.next() * sum, i = -1;
    for (let k = 0; k < nc && r > 0; k++) { i = callers[k]; r -= w(i); }
    if (i < 0) return;
    const hit = rng.next() < 1.5 * (1.04 - cover[i]) * (1 - 0.6 * shelterAt(x[i], y[i]));
    s.rings.push({ x: x[i], y: y[i], t: now(), far: LAND.echo ? 40 : 15, k: hit ? 1 : 0.8, v: ALARM, alarm: 1 });      // fright runs outward from the strike
    if (s.rings.length > 6) s.rings.shift();
    emit('bat', { x: x[i] / W, y: y[i] / D, hit, kind: s.kinds[sp[i]].name, slot: i });
    if (hit) { s.bats += 0.4; kill(i); }
  }

  function iceAndSky() {
    const cold = 3.4 - env.temp;
    // Thick ice keeps its own water warm: growth slows as it spreads.
    s.ice = clamp(s.ice + 0.0004 * clamp(cold, -6, 6) * (cold > 0 ? 0.16 / (0.12 + s.ice * s.ice * 2) : 1), 0, 1);
    if (cold < 0 && s.ice > 0.06 && s.pads.length < LAND.pads && rng.chance(0.03)) {          // the edge breaks up into floes
      const a = rng.next() * 6.283, c = Math.cos(a), q = Math.sin(a);
      for (let d = 7.5; d > 1; d -= 0.4) { const px = 9 + c * d * 1.2, py = 6.3 + q * d; if (shore(px, py) > rim() + 0.5) { addPad(px, py, 1.2); break; } }
    }
    // The sky loads slowly and lets go at once.
    if (env.dark > 0.5) s.charge += (0.4 + 1.2 * rng.next()) / 150;
    if (!s.storm && s.charge > 1 && env.dark > 0.8 && rng.chance(0.05)) { s.storm = 1; emit('aurora'); }
    if (s.storm) { s.charge -= 1 / 38; if (s.charge <= 0 || env.dark < 0.4) { s.storm = 0; s.charge = Math.max(0, s.charge); } }
    s.glow += ((s.storm ? 1 : 0.12 * Math.min(1, s.charge)) * env.dark - s.glow) * (s.storm ? 0.14 : 0.07);
  }
  function caveStep() {
    // Bats sleep here. What falls from them at dawn feeds everyone until the next.
    s.guano += -s.guano / 620;
    if (env.tau >= DAWN && env.tau < DAWN + 1.5 / NIGHT) { const n = 0.32 + 0.3 * rng.next(); s.guano = Math.min(1.5, s.guano + n * smooth(-2.4, 0.6, s.warm)); emit('roost', { n }); }
    let mean = 0;
    for (let c = 0; c < CELLS; c++) mean += food[c] / CELLS;
    s.worms += s.worms * (0.0034 * mean - 0.0009 - 0.0009 * s.worms) + 0.00005;
  }
  // By morning the sun takes back part of what the leaves cannot hold.
  function drySun() {
    if (env.tau < 0.92 || env.tau >= 0.92 + 1.5 / NIGHT) return;
    const most = hold(), lost = (s.dew - most) * 0.5;
    if (lost > 1) { s.dew -= lost; emit('dried', { n: Math.round(lost) }); }
  }
  const hold = () => { const next = TOOLS.find((q) => q.learn && !s.owned.includes(q.id)); return Math.max(150, 1.6 * (next?.learn ?? 12500)); };

  function dawnHeron(total) {
    const { tau } = env, h = s.heron;
    if (!h) {
      if (tau >= DAWN && tau < DAWN + 1.5 / NIGHT) {
        const wary = s.bamboo ? 0.45 : 1;
        if (rng.next() < (0.12 + 0.75 * s.heronMem) * wary) {
          const side = rng.chance(0.5) ? 1 : -1;
          s.heron = { x: 9 + side * 6, y: rng.range(3, 9), got: 0, wait: 6, face: -side };
          emit('heron', { x: s.heron.x / W, y: s.heron.y / D });
        } else s.heronMem *= 0.9;
      }
      return;
    }
    if (tau > DAY + 0.03 || tau < DAWN) { s.heronMem += (Math.min(1, h.got / 7) - s.heronMem) * 0.35; s.heron = null; return; }
    if (--h.wait > 0) return;
    let best = 0, pick = -1;
    for (let i = 0; i < MAX; i++) if (uid[i]) {
      const d2 = (x[i] - h.x) ** 2 + (y[i] - h.y) ** 2;
      const v = (1.25 - fat[i]) * (1 - 0.85 * shelterAt(x[i], y[i])) * (1.3 - 0.2 * pitch[i]) / (1 + d2 * 0.12) * (0.5 + rng.next());
      if (v > best) { best = v; pick = i; }
    }
    if (pick < 0) return;
    const d = Math.hypot(x[pick] - h.x, y[pick] - h.y);
    h.face = x[pick] > h.x ? 1 : -1;
    if (d > 0.9) { const st = Math.min(d - 0.5, 1.3); h.x += (x[pick] - h.x) / d * st; h.y += (y[pick] - h.y) / d * st; h.wait = 2; return; }
    h.wait = 4; h.struck = now();
    if (rng.next() < 0.06 + 0.66 * Math.min(1, total / 150)) { h.got++; kill(pick); emit('taken', { x: h.x / W, y: h.y / D }); }
    for (let j = 0; j < MAX; j++) if (uid[j] && (x[j] - h.x) ** 2 + (y[j] - h.y) ** 2 < 5 && rng.chance(0.6)) perch(j, x[j], y[j], 2.5);
  }

  function owlStep() {
    const o = s.owl;
    if (--o.left <= 0) { s.owl = null; return; }
    if (env.dark > 0.5 && rng.chance(0.004 * s.bats)) { s.bats *= 0.9; o.flew = now(); emit('owl', { x: o.x / W, y: o.y / D }); }
    if (env.dark > 0.5 && nc && rng.chance(0.0001 * nc)) {
      const i = callers[rng.int(nc)];
      if (shelterAt(x[i], y[i]) < 0.3) { o.flew = now(); emit('owl', { x: x[i] / W, y: y[i] / D, hit: true }); kill(i); }
    }
  }
  function koiStep() {
    for (const o of s.koi) {
      o.fed = Math.min(12, o.fed - 0.02);
      if (--o.left <= 0 || o.fed < 0) { s.koi = s.koi.filter((q) => q.left > 0 && q.fed >= 0); return; }
      // Koi follow the thickest cloud of tadpoles nearby.
      let best = 0.5, tx = 9 + 5 * Math.sin(now() * 0.02 + o.k), ty = 6.3 + 3.4 * Math.cos(now() * 0.027 + o.k * 2);
      for (const c of s.clutches) { const v = c[1] / (4 + (c[3] - o.x) ** 2 + (c[4] - o.y) ** 2); if (v > best) { best = v; tx = c[3]; ty = c[4]; } }
      const d = Math.hypot(tx - o.x, ty - o.y) || 1, st = Math.min(d, 0.28);
      o.a = Math.atan2(ty - o.y, tx - o.x);
      o.x += (tx - o.x) / d * st; o.y += (ty - o.y) / d * st;
    }
  }

  function padStep() {
    for (let k = s.pads.length - 1; k >= 0; k--) {
      const p = s.pads[k];
      p.age = fr(p.age + 1 / NIGHT);
      if (p.age > p.life || (LAND.ice && p.full < 0.42)) { s.pads.splice(k, 1); continue; }
      if (LAND.stones) continue;
      if (LAND.ice) drift(p);
      p.r = fr(p.full * smooth(-0.1, 1.2, p.age) * (1 - 0.6 * smooth(p.life - 2, p.life, p.age)));
    }
    for (const r of s.reeds) if (r.life) { r.age += 1 / NIGHT; r.g = smooth(0, 1.5, r.age) * (1 - smooth(r.life - 3, r.life, r.age)); }
    if (s.reeds.some((r) => r.life && r.age > r.life)) s.reeds = s.reeds.filter((r) => !r.life || r.age <= r.life);
    if (LAND.heron && rng.next() < 0.007 * Math.max(0, 1 - s.pads.length / LAND.pads)) {
      const from = s.pads.length ? rng.pick(s.pads) : { x: 9, y: 6 };
      addPad(from.x + rng.gauss() * 2.2, from.y + rng.gauss() * 2);
    }
  }
  // A floe goes where the wind and the slow turn of the water take it, with whoever sits on it.
  function drift(p) {
    p.full = fr(clamp(p.full + 0.0012 * (3.4 - env.temp) * (env.temp > 3.4 ? 0.6 : 0.25), 0, 0.95));
    const k = 0.012 + 0.05 * env.wind;
    let dx = Math.cos(s.blow) * k - (p.y - 6.4) * 0.004, dy = Math.sin(s.blow) * k * 0.7 + (p.x - 9) * 0.003;
    for (const o of s.pads) if (o !== p) { const ex = p.x - o.x, ey = p.y - o.y, d = Math.hypot(ex, ey) || 1, over = o.r + p.r + 0.06 - d; if (over > 0) { dx += ex / d * Math.min(0.06, over * 0.3); dy += ey / d * Math.min(0.06, over * 0.3); } }
    const nx = p.x + dx, ny = p.y + dy, at = shore(nx, ny) - rim() - 0.8 * p.r;
    if (at < 0) { dx = (9 - p.x) * 0.012; dy = (6.4 - p.y) * 0.012; }
    p.x = fr(p.x + dx); p.y = fr(p.y + dy);
    for (let i = 0; i < MAX; i++) if (uid[i] && pad[i] === p.id) { x[i] += dx; y[i] += dy; }
  }
  // How wide a pad could grow here; 0 if none can.
  function room(px, py) {
    const deep = shore(px, py) - rim();
    if (s.pads.length >= (LAND.stones ? LAND.stones + 6 : PADS) || deep < 0.45 || deep > LAND.root) return 0;
    let r = 0.92;
    for (const p of s.pads) r = Math.min(r, Math.hypot(p.x - px, p.y - py) / 0.92 - p.full);
    return r < 0.5 ? 0 : r;
  }
  function addPad(px, py, grown = 0, trim = false) {
    const most = room(px, py);
    let full = 0.5 + 0.42 * rng.next();
    if (trim) full = Math.min(full, most);
    if (!most || full > most) return false;
    s.pads.push(froze({ id: s.uid++, x: px, y: py, full, r: full * smooth(-0.1, 1.2, grown), age: grown, life: LAND.stones ? 1e7 : LAND.ice ? 60 : 18 + 22 * rng.next(), turn: rng.next() * 6.283, bud: LAND.heron && rng.chance(0.22) ? 1 : 0 }));
    return true;
  }

  // A narrow register has room for few kinds.
  const full = () => LAND.few && s.kinds.filter(Boolean).length > 4 && count.reduce((a, b) => a + b, 0) > 18;
  // Strangers, splits and extinctions.
  function census() {
    count.fill(0);
    for (let i = 0; i < MAX; i++) if (uid[i]) count[sp[i]]++;
    for (let k = 0; k < SP; k++) {
      const q = s.kinds[k];
      if (!q) continue;
      q.peak = Math.max(q.peak, count[k]);
      if (!count[k] && !s.clutches.some((c) => c[0] === k)) {
        emit('lost', { kind: q.name, nights: env.night - q.born });
        s.kinds[k] = null;
        continue;
      }
      if (count[k] < 16 || full()) continue;
      const v = [];
      for (let i = 0; i < MAX; i++) if (uid[i] && sp[i] === k) v.push([(pitch[i] + pref[i]) / 2, i]);
      v.sort((a, b) => a[0] - b[0]);
      let gap = 0, at = 0;
      for (let j = Math.ceil(v.length * 0.25); j <= v.length * 0.75; j++) { const g = v[j][0] - v[j - 1][0]; if (g > gap) { gap = g; at = j; } }
      if (gap > 0.11) {
        const n = newKind(rng, q.name);
        if (n < 0) continue;
        count[n] = v.length;
        const cut = v[at][0], upper = at * 2 > v.length;
        for (let j = 0; j < v.length; j++) if ((v[j][0] >= cut) === upper) sp[v[j][1]] = n;
        for (const c of s.clutches) if (c[0] === k && ((c[5] + c[11]) / 2 >= cut) === upper) c[0] = n;
        Object.assign(s.kinds[n], { pitch: Math.round(100 * cut) / 100, hue: Math.round(100 * (q.hue + 0.12 + 0.2 * rng.next())) % 100 / 100, shape: Math.round(100 * clamp(q.shape + rng.gauss() * 0.25, 0, 1)) / 100, mould: q.mould * 0.5 });
        emit('split', { kind: s.kinds[n].name, from: q.name });
      }
    }
    const all = count.reduce((a, b) => a + b, 0);
    if (env.dark > 0.5 && rng.chance(LAND.come * (0.6 + (55 / (10 + all)) ** 1.5) * (1 + 4 * (Math.max(...count) / (all + 1)) ** 4)) && !full()) stranger();      // room draws them, and sameness
  }
  function stranger() {
    const k = troop(LAND.troop[0] + rng.int(LAND.troop[1]), mix(LAND.pitch[0], LAND.pitch[1], unlike((q) => (q.pitch - LAND.pitch[0]) / (LAND.pitch[1] - LAND.pitch[0]))), true);
    if (k >= 0) emit('stranger', { kind: s.kinds[k].name });
    return k >= 0;
  }

  // ---- hearing the whole: form, songs, dew
  const KX = [], KY = [];             // waves he might be part of: two lengths, eight ways
  for (const k of [0.38, 0.7]) for (let a = 0; a < 8; a++) { KX.push(k / 6.2831853 * Math.cos(a * 0.7854)); KY.push(k / 6.2831853 * Math.sin(a * 0.7854)); }
  const R = new Float32Array(SP);
  function listenIn() {
    const n = new Int32Array(SP);
    for (let k = 0; k < nc; k++) n[sp[callers[k]]]++;
    let top = 0, wsum = 0, rsum = 0, loudest = 0, locked = 0, loose = 0, clr = 0;
    let r1 = 0, r2 = 0, wave = 0;
    for (let k = 0; k < SP; k++) {
      if (n[k] < 4) { R[k] = 0; continue; }
      let a = 0, b = 0;
      for (let q = 0; q < nc; q++) { const i = callers[q]; if (sp[i] === k) { a += cos1(phase[i]); b += sin1(phase[i]); } }
      R[k] = Math.hypot(a, b) / n[k];
      rsum += R[k] * n[k]; wsum += n[k];
      if (n[k] >= 5) { if (R[k] > 0.72) locked++; else if (R[k] < 0.42) loose++; }
      if (n[k] > loudest) { loudest = n[k]; top = k; }
    }
    for (let k = 0; k < nc; k++) clr += clar[callers[k]];
    // Unison: is each frog in step with the neighbours of its kind? 1 together, 0 by chance, below 0 in turns.
    let co = 0, cn = 0;
    for (let p = 0; p < nc; p++) {
      const i = callers[p]; let c = 0, m = 0;
      for (let q = 0; q < nc; q++) {
        const j = callers[q];
        if (i === j || sp[i] !== sp[j] || (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2 > 20) continue;
        c += cos1(phase[i] - phase[j]); m++;
      }
      if (m) { co += c / m; cn++; }
    }
    if (cn > 3) s.uni += (co / cn - s.uni) * 0.04;
    if (nc >= 4) s.clr += (clr / nc - s.clr) * 0.03;
    if (env.dark > 0.8) s.rest += ((nc <= (LAND.few ? 2 : 5) ? 1 : 0) - s.rest) * 0.0014;
    s.rnow = wsum ? rsum / wsum : 0;
    const least = LAND.few ? 3 : 5;
    if (loudest >= least) {
      let a = 0, b = 0;
      r1 = R[top];
      const wa = new Float32Array(16), wb = new Float32Array(16);
      for (let q = 0; q < nc; q++) {
        const i = callers[q];
        if (sp[i] !== top) continue;
        const th = phase[i];
        a += cos1(2 * th); b += sin1(2 * th);
        for (let m = 0; m < 16; m++) { const e = th - KX[m] * x[i] - KY[m] * y[i]; wa[m] += cos1(e); wb[m] += sin1(e); }
      }
      r2 = Math.hypot(a, b) / loudest;
      for (let m = 0; m < 16; m++) wave = Math.max(wave, Math.hypot(wa[m], wb[m]) / loudest);
    }
    const lone = 0.5 + 0.55 / Math.sqrt(loudest || 1);      // chance alignment shrinks with numbers
    if (loudest >= least) s.acc += (clamp((Math.max(r1, r2, wave) - lone + 0.06) / (1.06 - lone), 0, 1) - s.acc) * 0.003;
    const form = nc >= 2 && nc <= 4 ? 'duet' : nc < 6 ? '' : r1 > 0.72 ? (locked && loose ? 'chimera' : 'unison') : r2 > lone && r1 < 0.45 ? 'antiphon' : wave > lone && r1 < 0.62 ? 'wave' : 'thicket';
    if (form === s.form) s.formT++; else { s.formT = Math.max(0, s.formT - 3); if (!s.formT) { s.form = form; s.formDone = 0; } }

    // sudden silence
    s.busyEma += (nc - s.busyEma) * 0.05;
    if (s.busyEma > 7 && nc < 0.3 * s.busyEma && env.dark > 0.8) { emit('hush'); s.busyEma = nc; }

    let H = 0;
    for (let k = 0; k < SP; k++) if (n[k]) { const p = n[k] / nc; H -= p * Math.log(p); }
    if (nc >= 3) s.sung += (Math.exp(H) - s.sung) * 0.05;
    let vol = 0;
    for (let k = 0; k < nc; k++) vol += voice(callers[k]);
    const band = 0.8 * ((s.bamboo ? 1 : 0) + (s.crickets ? 1 : 0) + (s.owl ? 1 : 0) + (s.raining ? 1 : 0));
    const music = nc ? Math.sqrt(1.6 * vol) * (Math.exp(H) + band) * s.clr * (1 + (s.form && s.form !== 'thicket' ? 0.8 : 0)) * 0.11 : 0;
    s.dew += music; s.score += music;

    if (s.form && !s.formDone && s.formT > (s.form === 'thicket' ? 25 : 9)) {
      s.formDone = 1;
      if (s.form !== 'thicket') emit(s.form, { kind: s.kinds[top]?.name });
      inscribe(n, top);
    }
  }
  function inscribe(n, top) {
    const parts = [];
    for (let k = 0; k < SP; k++) if (n[k] && n[k] >= 0.12 * nc) parts.push([n[k], k]);
    parts.sort((a, b) => b[0] - a[0]);
    parts.length = Math.min(3, parts.length);
    const extra = (s.bamboo ? 'b' : '') + (s.crickets ? 'c' : '') + (s.raining ? 'r' : '') + (s.lanterns.length ? 'l' : '');
    const quarter = (env.moon * 4 + 0.5 | 0) % 4;
    const sig = `${s.form}|${parts.map((p) => s.kinds[p[1]].id).sort().join(',')}|${extra}|${quarter}`;
    let h = 2166136261;
    for (let i = 0; i < sig.length; i++) h = Math.imul(h ^ sig.charCodeAt(i), 16777619);
    h >>>= 0;
    const key = (h % 1679616).toString(36).padStart(4, '0');
    for (let i = 0; i < s.seen.length; i += 4) if (s.seen.startsWith(key, i)) return;
    s.seen = (s.seen + key).slice(-800);
    const m = s.notes, start = Math.max(0, m.length - 34 * 4);
    let score = '', at = m[start];
    const c = (v, max) => clamp(Math.round(v), 0, max);
    for (let q = start; q < m.length; q += 4) {
      const who = parts.findIndex((p) => p[1] === m[q + 3]), gap = c((m[q] - at) * 20, 31);
      at += gap / 20;
      score += String.fromCharCode(0x800 + (gap << 10) + (c(m[q + 1] * 10.33, 31) << 5) + ((who < 0 ? 3 : who) << 3) + c(m[q + 2] * 7, 7));
    }
    s.found++;
    const worth = parts.length * 1.2 + { unison: 1.5, antiphon: 2.4, wave: 3, chimera: 3, duet: 1.2, thicket: 0 }[s.form] + extra.length * 0.5;
    const leaf = { n: s.found, f: FORMS.indexOf(s.form), t: env.night, q: quarter, x: extra, by: parts.map((p) => [s.kinds[p[1]].name, Math.round(s.kinds[p[1]].hue * 99), Math.round(35 * s.kinds[p[1]].shape)]), s: score, w: Math.round(worth * 10) / 10 };
    s.book.push(leaf);
    if (s.book.length > LEAVES) {
      let low = -1;
      s.book.forEach((b, i) => { if (!b.kept && i < s.book.length - 1 && (low < 0 || b.w < s.book[low].w)) low = i; });
      s.book.splice(low < 0 ? s.book.length - 1 : low, 1);
    }
    s.dew += 6 + 6 * worth; s.score += 6 + 6 * worth;
    emit('song', { n: s.found });
  }
  function compact() {
    paces();
    nc = nm = 0;
    for (let i = 0; i < MAX; i++) if (uid[i] && !sex[i]) { males[nm++] = i; if (on[i]) callers[nc++] = i; }
    s.callers = nc;
  }

  // The far wall answers everyone, a little late.
  const back = new Float32Array(SP * 3);
  function echoStep() {
    const e = s.echo, due = ((s.tick - Math.round(LAND.echo * TPS)) % 16 + 16) % 16;
    if (!e.length || e[0] !== due) return;
    back.fill(0);
    let n = 0;
    while (n < e.length && e[n] === due) { const k = e[n + 1]; back[k * 3] += e[n + 2]; back[k * 3 + 1] += e[n + 2] * e[n + 3]; back[k * 3 + 2] = e[n + 4]; n += 5; }
    e.splice(0, n);
    const t = now();
    for (let k = 0; k < nc; k++) {
      const j = callers[k], b = back[sp[j] * 3];
      if (!b) continue;
      const hear = Math.min(1.4, 0.3 * b), frac = back[sp[j] * 3 + 1] / b, whole = Math.floor(t - LAND.echo + 0.13), late = t - (whole + frac + LAND.echo);
      const th = 6.2831853 * (phase[j] - rate[j] * env.tempo * clamp(late, -0.3, 0.5));
      if (!noListen) {
        kin[j] += 0.24 * hear;
        const q = listen[j] * 4 * env.hear * hear / (0.6 + kin[j]);
        phase[j] -= q * Math.sin(th);
      }
      if (!noMask && t - last[j] < 0.4) mask[j] += 0.35 * hear;
    }
  }

  // Rings on the water that carry a beat outward.
  function ringStep() {
    const t = now();
    for (let q = s.rings.length - 1; q >= 0; q--) {
      const r = s.rings[q], v = r.v ?? RING, a = (t - DT - r.t) * v, b = (t - r.t) * v;
      if (a > r.far) { s.rings.splice(q, 1); continue; }
      for (let i = 0; i < MAX; i++) {
        if (!uid[i] || sex[i]) continue;
        const d = Math.hypot(x[i] - r.x, y[i] - r.y);
        if (d < a || d >= b || t < hush[i]) continue;
        if (r.alarm) { if (rng.next() < r.k * (1 - 0.6 * d / r.far)) startle(i, 5 + 0.5 * d + 6 * rng.next(), 0.05, 0.4); continue; }
        if (rng.next() > r.k * (1 - 0.7 * d / r.far) * (1 - hab[i])) continue;
        hab[i] = Math.min(0.95, hab[i] + (r.far === STONE ? 0.15 : 0.07));      // stone after stone, they stop minding
        if (on[i]) phase[i] = 0.96;
        else if (env.dark > 0.5 && fat[i] > 0.36 && tire[i] < 0.5 && age[i] > 0.25) { on[i] = 1; phase[i] = 0.96; }
      }
    }
  }

  readEnv();
  compact();

  // Shift every stored time now and then, so 32-bit seconds stay exact for months.
  function rebase() {
    const n = 100, by = n * NIGHT;
    s.tick -= by * TPS; s.past += n;
    for (let i = 0; i < MAX; i++) { if (sex[i]) busy[i] -= by; else last[i] -= by; hush[i] -= by; }
    for (const r of s.rings) r.t -= by;
    for (let i = 0; i < s.notes.length; i += 4) s.notes[i] -= by;
    if (s.bamboo) { s.bamboo.next -= by; s.bamboo.knock -= by; }
    if (s.crickets) s.crickets.last -= by;
    if (s.owl) s.owl.flew -= by;
    if (s.heron?.struck) s.heron.struck -= by;
  }

  const sim = {
    f: A, W, D, env, shore, hold, land: LAND, reeds: () => s.reeds,
    get s() { return s; },
    get food() { return food; },
    _seedPond(leaf) {
      const spots = LAND.echo ? [] : LAND.ice ? [[2.6, 9.2, 1], [15.9, 8.6, 1.1], [12.6, 12, 0.9]] : [[2.2, 9.6, 1.5], [15.6, 9.9, 1.6], [12.2, 11.7, 1.2], [5.6, 11.5, 1.3], [3.0, 4.2, 1.3], [14.9, 4.6, 1.3], [9.4, 12.0, 1]];
      s.reeds = spots.map(([px, py, r]) => ({ x: px, y: py, r, g: 1, age: 9, life: 0 }));
      const want = LAND.stones || Math.min(19, LAND.pads);
      for (let k = 0; k < 900 && s.pads.length < want; k++) {
        if (LAND.heron) { const c = [[4.6, 4.2], [13.2, 6.6], [5.2, 9.2], [12.6, 3.2], [9.6, 10.4]][k % 5]; addPad(c[0] + rng.gauss() * 1.7, c[1] + rng.gauss() * 1.3, 2 + rng.next() * 16); } else addPad(rng.range(1.5, W - 1.5), rng.range(1, D - 1), LAND.stones ? 3 : 1 + rng.next() * 4, LAND.stones);
      }
      const songs = leaf ? voicesOf(leaf) : [];
      LAND.seed.forEach(([n, p], q) => { const g = songs[q]; troop(n, g ? clamp(g.pitch, ...LIM.pitch) : p, false, g); });
      const newest = s.uid;
      for (let i = 0; i < MAX; i++) if (uid[i]) {
        age[i] = rng.next() * life[i] * 0.9; tire[i] = rng.next() * 0.4;
        if (!sex[i] && rng.chance(0.35)) on[i] = 1;
      }
      // Eggs already in the water, so the first nights have children.
      for (let k = 0; k < 44; k++) {
        const i = rng.int(100), g = rng.next();
        if (uid[i] && uid[i] < newest) s.clutches.push(Float32Array.of(sp[i], 17 * (1 - 0.7 * g), g, x[i], y[i], ...genesOf(i)));
      }
      compact();
    },
    // Nights are counted by the traveller, not by the water.
    _arrive(night) { const by = night - env.night; s.past += by; for (const q of s.kinds) if (q) q.born += by; readEnv(); },
    tick() {
      s.tick++;
      const t = now(), tempo = env.tempo;
      for (let k = 0; k < nc; k++) {
        const i = callers[k];
        if (!uid[i] || !on[i]) continue;
        const w = rate[i] * tempo, step = w * DT;
        phase[i] += step;
        if (phase[i] >= 1) {
          const late = Math.min(DT, (phase[i] - 1) / w);
          phase[i] -= 1;
          call(i, t - late);
        } else if (phase[i] < 0) phase[i] += 1;
      }
      if (LAND.echo) echoStep();
      if (s.rings.length) { ringStep(); compact(); }
      if (s.bamboo && t >= s.bamboo.next) {
        const b = s.bamboo;
        b.next = t + 19 / (0.6 + 0.8 * env.humid); b.knock = t;
        if (--b.left <= 0) s.bamboo = null;
        s.rings.push({ x: b.x, y: b.y, t, far: 6, k: 0.75 });
      }
      if (s.crickets && env.dark > 0.4) {
        const c = s.crickets;
        c.ph += DT * 0.5 * tempo;
        if (c.ph >= 1) {
          c.ph -= 1; c.last = t;
          for (let k = 0; k < nc; k++) { const i = callers[k]; const d2 = (x[i] - c.x) ** 2 + (y[i] - c.y) ** 2; if (d2 < 50) phase[i] -= 0.1 * Math.max(0, listen[i]) / (1 + d2 / 16) * Math.sin(6.2831853 * phase[i]); }
        }
        if ((c.left -= DT) <= 0) s.crickets = null;
      }
      if (s.tick % TPS === 0) {
        readEnv();
        for (let i = 0; i < MAX; i++) if (uid[i]) frogSecond(i);
        compact();
        slowStep();
        if (s.tick >= 120 * NIGHT * TPS) rebase();
        readEnv();
      }
    },
    metrics() {
      let n = 0, mean = 0;
      for (let i = 0; i < MAX; i++) if (uid[i]) n++;
      for (let c = 0; c < CELLS; c++) mean += food[c] / CELLS;
      count.fill(0);
      for (let i = 0; i < MAX; i++) if (uid[i]) count[sp[i]]++;
      let H = 0;
      for (let k = 0; k < SP; k++) if (count[k]) { const p = count[k] / n; H -= p * Math.log(p); }
      return { frogs: n, kinds: n ? Math.exp(H) : 0, rests: s.rest, insects: mean, bats: s.bats, accord: s.acc, clarity: s.clr, tadpoles: s.young };
    },
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const out = [];
      for (const q of TOOLS) if (use[q.id] && (!q.learn || s.owned.includes(q.id))) out.push({ id: q.id, label: q.label, cost: q.use, ready: s.dew >= q.use && ready(q.id) });
      out.push({ id: 'drag', label: 'Move a pad', cost: 0, ready: s.pads.length > 0 });
      if (s.owned.includes('spawn')) out.push({ id: 'recall', label: 'Sing a leaf back', cost: RECALL, ready: s.dew >= RECALL && s.book.length > 0 && s.kinds.some((k) => !k) });
      const next = TOOLS.find((q) => q.learn && !s.owned.includes(q.id));
      if (next) out.push({ id: 'learn:' + next.id, label: next.label, cost: next.learn, ready: s.dew >= next.learn });
      return out;
    },
    act(id, args = {}) {
      const a = args ?? {};
      const g = (k, d) => (Number.isFinite(+a[k]) && a[k] !== null && a[k] !== '' ? clamp(+a[k], 0, 1) : d);
      const px = g('x', 0.5) * W, py = g('y', 0.5) * D, qx = g('x2', 0.5) * W, qy = g('y2', 0.5) * D;
      if (typeof id !== 'string') return false;
      if (id.startsWith('learn:')) {
        const next = TOOLS.find((q) => q.learn && !s.owned.includes(q.id));
        if (!next || id !== 'learn:' + next.id || s.dew < next.learn) return false;
        s.dew -= next.learn; s.owned.push(next.id); s.learned[next.id] = env.night;
        emit('learned', { tool: next.id });
        return true;
      }
      if (id === 'drag') return drag(px, py, qx, qy);
      if (id === 'keep') { const leaf = s.book.find((b) => b.n === +a.n); if (!leaf) return false; if (leaf.kept) delete leaf.kept; else leaf.kept = 1; return true; }
      if (id === 'recall') {
        const leaf = s.book.find((b) => b.n === +a.n) ?? s.book[Math.floor(g('x', 0.5) * (s.book.length - 1))];
        if (!s.owned.includes('spawn') || s.dew < RECALL || !leaf) return false;
        const back_ = voicesOf(leaf).find((v) => !s.kinds.some((k) => k?.name === v.name));
        if (!back_ || troop(LAND.troop[0] + 4, back_.pitch, true, back_) < 0) return false;
        compact(); s.dew -= RECALL;
        emit('recall', { kind: back_.name });
        return true;
      }
      const q = TOOL[id];
      if (!q || !use[id] || (q.learn && !s.owned.includes(id)) || s.dew < q.use || !ready(id)) return false;
      if (!use[id](px, py, qx, qy, g)) return false;
      compact();
      s.dew -= q.use;
      return true;
    },
    shock(name) {
      if (name === 'frost') { for (let i = 0; i < MAX; i++) if (uid[i] && rng.chance(0.62)) kill(i); for (let c = 0; c < CELLS; c++) food[c] *= 0.05; s.warm = -2.2; }
      if (name === 'herons') for (let i = 0; i < MAX; i++) if (uid[i] && rng.chance(0.985 - 0.3 * shelterAt(x[i], y[i]))) kill(i);
      if (name === 'blight') {
        let top = 0;
        count.fill(0);
        for (let i = 0; i < MAX; i++) if (uid[i]) count[sp[i]]++;
        for (let k = 0; k < SP; k++) if (count[k] > count[top]) top = k;
        for (let i = 0; i < MAX; i++) if (uid[i] && rng.chance(sp[i] === top ? 0.98 : 0.93)) kill(i);
        s.clutches = s.clutches.filter(() => rng.chance(0.15));
      }
      emit('shock', { name });
      compact();
    },
    room,
    // Whom frog i hears, strongest first: k how strongly, pull +1 follows / -1 answers, mask true if that one hides it.
    hears(i) {
      const out = [], Ri = reach(pitch[i]);
      if (!uid[i] || sex[i]) return out;
      for (let k = 0; k < nc; k++) {
        const j = callers[k], d2 = (x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2;
        if (j === i || d2 > 90) continue;
        const Rj = reach(pitch[j]), L = voice(j) / (1 + d2 / (Rj * Rj)), same = kernel(pitch[j] - pitch[i]), gap = Math.abs(last[j] - last[i]);
        const hide = gap > 0.07 && gap < 0.45 ? L * same / (voice(i) / (1 + d2 / (Ri * Ri)) + 0.2) : 0;
        out.push({ i: j, uid: uid[j], k: Math.min(1, 1.6 * L * (0.12 + 0.88 * same)), pull: (listen[i] < 0 && d2 < CLOSE * CLOSE ? -listen[i] : listen[i]) * same, mask: hide > 0.6 });
      }
      return out.sort((a, b) => b.k - a.k).slice(0, 9);
    },
    progress: () => ({ score: s.score, unlocks: s.owned.slice(), collection: s.found }),
    save() {
      const slots = [[], []];
      for (let i = 0; i < MAX; i++) if (uid[i]) slots[sex[i]].push(i);
      const rows = (list, keys) => pack(Float32Array.from(list.flatMap((i) => keys.map((k) => A[k][i]))));
      const { food: _, clutches, pads, notes: m, ...rest } = s;
      return JSON.stringify({ s: { ...rest, ...rowsOut(s), food: pack(food), notes: pack(Float32Array.from(m)), pads: pack(Float32Array.from(pads.flatMap((p) => PAD.map((k) => p[k])))) }, m: slotsOut(slots[0]), mf: rows(slots[0], MALE), w: slotsOut(slots[1]), wf: rows(slots[1], FEMALE), c: pack(Float32Array.from(clutches.flatMap((q) => [...q]))), rng: rng.state() });
    },
  };

  // What a leaf remembers of its singers: name, colour, pitch, pace, and how they listened.
  function voicesOf(leaf) {
    const notes = readScore(leaf.s), form = FORMS[leaf.f];
    return leaf.by.map(([name, hue, shape], who) => {
      const own = notes.filter((m) => m.who === who), mean = own.reduce((a, m) => a + m.pitch, 0) / (own.length || 1);
      const starts = own.map((m) => m.t).filter((t, i, a) => !i || t - a[i - 1] > 0.5), beat = starts.length > 2 ? (starts.at(-1) - starts[0]) / (starts.length - 1) : 1.5;
      return { name, hue: hue / 99, shape: shape / 35.01, pitch: own.length ? mean : 1.5, rate: clamp(1 / beat, 0.45, 0.95), listen: { unison: 0.9, wave: 0.8, antiphon: -0.8, chimera: 0.6, duet: -0.5, thicket: 0.1 }[form] };
    });
  }

  function ready(id) {
    if (id === 'pad') return s.pads.length < PADS;
    if (id === 'lantern') return s.lanterns.length < 3;
    if (id === 'koi') return s.koi.length < 3;
    if (id === 'reed') return s.reeds.length < 16;
    if (id === 'spawn') return s.kinds.some((k) => !k);
    if (id === 'rain') return !s.raining;
    return true;
  }
  function drag(px, py, qx, qy) {
    let best = 1.2, p = null;
    for (const q of s.pads) { const d = Math.hypot(q.x - px, q.y - py) - q.r * 0.5; if (d < best) { best = d; p = q; } }
    if (!p) return false;
    // Pads slide as far as the bank or the next pad lets them.
    const n = 24;
    let ok = false;
    for (let k = 1; k <= n; k++) {
      const nx = p.x + (qx - p.x) / (n - k + 1), ny = p.y + (qy - p.y) / (n - k + 1);
      if (shore(nx, ny) < 0.4 || s.pads.some((o) => o !== p && (o.x - nx) ** 2 + (o.y - ny) ** 2 < ((o.r + p.r) * 0.85) ** 2)) break;
      const dx = nx - p.x, dy = ny - p.y;
      p.x = fr(nx); p.y = fr(ny); ok = true;
      for (let i = 0; i < MAX; i++) if (uid[i] && pad[i] === p.id) { x[i] += dx; y[i] += dy; }
    }
    return ok;
  }
  const use = {
    pebble(px, py) {
      const t = now();
      if (shore(px, py) < 0 || s.rings.some((r) => r.t === t)) return false;
      if (s.rings.length > 5) s.rings.shift();
      s.rings.push({ x: px, y: py, t, far: STONE, k: 0.95 });
      for (let i = 0; i < MAX; i++) if (uid[i]) {
        const d2 = (x[i] - px) ** 2 + (y[i] - py) ** 2;
        if (d2 < 1.1 && startle(i, 5 + 6 * rng.next())) perch(i, x[i], y[i], 1.8);
      }
      return true;
    },
    pad: (px, py) => addPad(px, py, 0.35, true),
    // A phrase near them: singers bend towards it, tadpoles grow up preferring it.
    whistle(px, py, qx, qy, g) {
      const p = 3 * g('y2', 0.5), tempo = 0.4 + 0.7 * g('x2', 0.5), t = now();
      if (s.rings.some((r) => r.t === t)) return false;
      let n = 0;
      for (let i = 0; i < MAX; i++) if (uid[i]) {
        const d2 = (x[i] - px) ** 2 + (y[i] - py) ** 2, own = sex[i] ? pref[i] : pitch[i];
        if (d2 > 20 || Math.abs(own - p) > 1.1) continue;
        const k = 0.2 * Math.exp(-d2 / 9) * (1 - hab[i]);
        pitch[i] += (p - pitch[i]) * k; pref[i] += (p - pref[i]) * k; rate[i] += (tempo - rate[i]) * k;
        hab[i] = Math.min(0.95, hab[i] + 0.2);
        n++;
      }
      for (const c of s.clutches) if ((c[3] - px) ** 2 + (c[4] - py) ** 2 < 16 && Math.abs(c[11] - p) < 1.1) { c[11] += (p - c[11]) * 0.12; c[5] += (p - c[5]) * 0.12; }
      s.rings.push({ x: px, y: py, t, far: 7, k: 0.8 });
      if (s.rings.length > 6) s.rings.shift();
      return true;
    },
    reed(px, py) {
      const d = shore(px, py);
      if (d < -0.6 || d > 1.7 || s.reeds.some((r) => (r.x - px) ** 2 + (r.y - py) ** 2 < 2)) return false;
      s.reeds.push({ x: px, y: py, r: 1.15, g: 0, age: 0, life: 40 + 30 * rng.next() });
      return true;
    },
    lantern(px, py) {
      if (s.lanterns.some((l) => (l.x - px) ** 2 + (l.y - py) ** 2 < 2.2)) return false;
      s.lanterns.push({ id: s.uid++, x: px, y: py, left: NIGHT * 3 });
      return true;
    },
    bamboo(px, py) { s.bamboo = { x: px, y: py, next: now() + 4, knock: -9, left: 500 }; return true; },
    cricket(px, py) { s.crickets = { x: px, y: py, ph: 0, last: -9, left: NIGHT * 14 }; return true; },
    koi(px, py) { if (shore(px, py) < 0.4) return false; s.koi.push({ x: px, y: py, a: 0, k: rng.next() * 6, fed: 8, left: NIGHT * 12 }); return true; },
    owl(px, py) { s.owl = { x: px, y: py, left: NIGHT * 10, flew: -99 }; return true; },
    rain() { s.wet = 2.4; return true; },
    // Strange water carries strange mould.
    spawn() { if (!stranger()) return false; for (const q of s.kinds) if (q) q.mould += 0.25; return true; },
  };
  return sim;
}

export const bots = {
  greedy(sim, rng) {
    const s = sim.s, acts = sim.actions(), can = (id) => acts.find((a) => a.id === id && a.ready);
    const learn = acts.find((a) => a.id.startsWith('learn:'));
    if (learn?.ready) sim.act(learn.id);
    const saving = learn && s.dew > learn.cost * 0.6;
    const at = () => ({ x: rng.range(0.15, 0.85), y: rng.range(0.12, 0.88), x2: rng.next(), y2: rng.next() });
    if (saving) return;
    if (can('pad') && s.pads.length < 30) sim.act('pad', at());
    if (can('lantern') && s.lanterns.length < 1 && sim.env.dark > 0.5) sim.act('lantern', at());
    if (can('reed') && s.reeds.length < 11) sim.act('reed', { x: rng.next(), y: rng.next() });
    if (can('bamboo') && !s.bamboo) sim.act('bamboo', { x: 0.12, y: 0.4 });
    if (can('cricket') && !s.crickets) sim.act('cricket', { x: 0.9, y: 0.6 });
    if (can('koi') && s.koi.length < 1 && sim.metrics().tadpoles > 480) sim.act('koi', at());
    if (can('owl') && !s.owl) sim.act('owl', { x: 0.9, y: 0.9 });
    if (can('rain') && s.wet < -1) sim.act('rain');
    if (can('spawn') && s.kinds.filter(Boolean).length < 5) sim.act('spawn');
    if (can('pebble') && s.callers < 4 && sim.env.dark > 0.7) sim.act('pebble', at());
  },
  griefer(sim, rng) {
    const p = { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.chance(0.5) ? 0 : 1 };
    const id = rng.pick(['pebble', 'pebble', 'drag', 'whistle', 'lantern', 'koi', 'owl', 'rain', 'pad']);
    for (let k = 0; k < 3; k++) sim.act(id, p);
    const learn = sim.actions().find((a) => a.id.startsWith('learn:'));
    if (learn) sim.act(learn.id);
  },
};
