// A strip of ground, wrapped end to end, on which trees grow, shade each other, burn, rot and evolve.
import { makeRng } from '../../shared/rng.js';

export const WORLD = 240;        // units around the strip; a tall tree is about 30
export const YEAR = 180;
export const CELLS = 120;
export const REACH = 3.6;         // how high a deer can eat
const CW = WORLD / CELLS;
const ROWS = 20;
const STAGGER = 5;               // each plant grows once every this many ticks
const STEPS = YEAR / STAGGER;
const BINS = 24;                 // blight strains, one per leaf chemistry
const CULM = 24;                 // how high bamboo stands
const SHORE = [7, 4];             // cells of beach at either end of a coast
const CAP = 160;                 // array space per plant; upkeep keeps real trees far below it

export const GENES = ['angle', 'apical', 'trop', 'inter', 'leaf', 'shade', 'hold', 'flush', 'dens', 'root', 'bark', 'seed', 'sprout', 'tannin', 'chem', 'bloom', 'hue'];
export const G = Object.fromEntries(GENES.map((k, i) => [k, i]));
const NG = GENES.length;
const { angle: ANGLE, apical: APICAL, trop: TROP, inter: INTER, leaf: LEAF, shade: SHADE, hold: HOLD, flush: FLUSH, dens: DENS, root: ROOT, bark: BARK, seed: SEED, sprout: SPROUT, tannin: TANNIN, chem: CHEM, bloom: BLOOM, hue: HUE } = G;

const FOUNDERS = [
  //ang  api  trop int  leaf shad hold flus dens root bark seed spro tann chem bloo hue
  [.82, .55, .55, .55, .08, .10, .85, .50, .50, .70, .85, .30, .05, .50, .05, .05, .30], // umbrella pine
  [.72, .95, .40, .35, .15, .75, .90, .50, .35, .40, .40, .35, .10, .45, .20, .05, .45], // cedar
  [.60, .35, .06, .60, .40, .35, .20, .10, .20, .35, .20, .10, .60, .20, .36, .10, .35], // willow
  [.68, .35, .50, .45, .75, .65, .15, .40, .60, .50, .25, .50, .40, .30, .52, .10, .08], // maple
  [.62, .30, .56, .50, .70, .30, .10, .15, .50, .45, .30, .40, .35, .30, .68, .95, .85], // cherry
  [.52, .40, .60, .40, .72, .80, .80, .50, .80, .60, .50, .85, .30, .60, .82, .10, .50], // evergreen oak
  [.35, .08, .62, .30, .45, .20, .20, .20, .40, .50, .20, .20, .95, .20, .95, .75, .70], // plum scrub
];

// What differs from one ground to another. Everything else is the same wood.
const PLAIN = {
  dim: 0.15, cast: 0.26,        // light a crown takes for itself, and from what is under it
  upkeep: 0.0055, push: 0.28,   // cost of standing wood; how fast stores turn into shoots
  gales: 1, gust: 0.57, rains: 1, snows: 1, sparks: 0.8, blow: 0,
  lean: 0.00042,                // richness that weathers out of the rock
  reach: 24, sail: 2, nip: 1.4, rot: 0.0036, fawns: 0.06, hunger: 0.0105,
  girth: 0.9,                   // how far a thick trunk alone stands fire
  ill: 0.13, spread: 0.7, prime: 9,
  seeds: [0, 1, 2, 3, 4, 5, 6],
  need: 0.31, crowd: 1.15, drift: 0.009,   // light and elbow room for a seedling; seeds from elsewhere
  sear: 0.8, mice: 0.5,         // how full sun withers shade-bred seedlings; how hard mice press the commonest shape
};
// The weather keeps a temper for a decade or two, and the wood is shaped by it.
export const ERAS = {
  calm: { ji: '長閑', reading: 'Nodoka', en: 'Quiet Years', gales: 0.6, rains: 1, snows: 0.8, sparks: 0.8 },
  wind: { ji: '大風', reading: 'Ōkaze', en: 'Great Winds', gales: 2, rains: 1, snows: 0.9, sparks: 1 },
  snow: { ji: '深雪', reading: 'Miyuki', en: 'Deep Snows', gales: 0.8, rains: 1.2, snows: 2.2, sparks: 0.6 },
  sun: { ji: '日照', reading: 'Hideri', en: 'Long Drought', gales: 0.9, rains: 0.5, snows: 0.6, sparks: 1.5 },
  rain: { ji: '長雨', reading: 'Nagaame', en: 'Long Rains', gales: 0.9, rains: 1.8, snows: 1, sparks: 0.5 },
};
const AIRS = ['gales', 'rains', 'snows', 'sparks'];
export const GROUNDS = {
  home: PLAIN,
  // Sea at one end, and wind from it all year. Hard-leaved trees at the front keep the salt off whatever stands behind.
  iso: { ...PLAIN, blow: 0.5, salt: 0.1, gales: 1, gust: 0.7, snows: 0.4, sparks: 0.5, lean: 0.0003, seeds: [0, 0, 1, 5, 6, 3] },
  // Pressure builds under the mountain and comes out as rock. Every flow starts the ground again from nothing.
  kazan: { ...PLAIN, vent: 1 / (YEAR * 4.5), sparks: 0.7, rains: 0.9, lean: 0.001, drift: 0.013, seeds: [0, 0, 2, 3, 4, 6, 1] },
  // Bamboo closes over everything, until a whole clone flowers and dies in one year.
  take: { ...PLAIN, bamboo: 1, drift: 0.011, gales: 0.6, rains: 1.4, snows: 0.6, sparks: 0.6, seeds: [1, 2, 3, 4, 5, 6] },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrapX = (x) => (x >= 0 && x < WORLD ? x : ((x % WORLD) + WORLD) % WORLD);
export const gap = (a, b) => { let d = Math.abs(a - b); if (d >= WORLD) d %= WORLD; return d > WORLD / 2 ? WORLD - d : d; };
export const toward = (a, b) => { let d = (b - a) % WORLD; if (d > WORLD / 2) d -= WORLD; if (d < -WORLD / 2) d += WORLD; return d; };
const cellOf = (x) => (wrapX(x) / CW | 0) % CELLS;
const bump = (p, a, b, soft) => clamp((p - a) / soft, 0, 1) * clamp((b - p) / soft, 0, 1);

/* ---------- form: how a genome reads to an eye ---------- */

export const FORMS = {
  matsu: { kanji: '松', kana: 'matsu', en: 'pine' },
  sugi: { kanji: '杉', kana: 'sugi', en: 'cedar' },
  hinoki: { kanji: '檜', kana: 'hinoki', en: 'cypress' },
  yanagi: { kanji: '柳', kana: 'yanagi', en: 'willow' },
  kaede: { kanji: '楓', kana: 'kaede', en: 'maple' },
  sakura: { kanji: '桜', kana: 'zakura', en: 'cherry' },
  ume: { kanji: '梅', kana: 'ume', en: 'plum' },
  kashi: { kanji: '樫', kana: 'gashi', en: 'oak' },
  tsubaki: { kanji: '椿', kana: 'tsubaki', en: 'camellia' },
};
export function formOf(g) {
  if (g[TROP] < 0.27) return 'yanagi';
  const scrub = g[SPROUT] > 0.6 && g[APICAL] < 0.4;
  if (g[HOLD] > 0.5) {
    if (scrub) return 'tsubaki';
    if (g[LEAF] > 0.45) return 'kashi';
    if (g[ANGLE] < 0.45) return 'hinoki';
    return g[SHADE] > 0.42 || g[APICAL] > 0.62 ? 'sugi' : 'matsu';
  }
  if (scrub) return 'ume';
  return g[BLOOM] > 0.5 ? 'sakura' : 'kaede';
}
export const shapeOf = (g) => g[TROP] < 0.27 ? 'weeping'
  : g[SPROUT] > 0.6 && g[APICAL] < 0.4 ? 'many-stemmed'
  : g[ANGLE] < 0.42 ? 'columnar'
  : g[APICAL] > 0.75 ? 'spire'
  : g[SHADE] < 0.35 ? 'umbrella' : 'round-crowned';

// Share of leaves out, at a point in the year (0 = first day of spring).
export function leafing(g, ph) {
  if (g[HOLD] > 0.5) return 1;
  const on = 0.02 + 0.13 * g[FLUSH], off = leafFall(g);
  return bump(ph, on, off + 0.07, 0.07);
}
export const leafFall = (g) => 0.54 + 0.36 * g[HOLD];
export const inBloom = (g, ph) => g[BLOOM] > 0.5 && g[HOLD] <= 0.5 ? bump(ph, 0.0 + 0.1 * g[FLUSH], 0.13 + 0.1 * g[FLUSH], 0.03) : 0;
// 0 new, 1 full; eight nights from one new moon to the next.
export const moonOf = (t) => 0.5 - 0.5 * Math.cos((Math.floor(t / DAY) % 8 + 8) % 8 / 8 * Math.PI * 2);
export const wantsLight = (g) => 0.05 + 0.15 * (1 - g[SHADE]);

export const meta = {
  id: 'hanga', title: 'Hanga', tagline: 'A forest that evolves, printed fresh each moment.',
  ticksPerSecond: 1, warmup: 5400, botEvery: 5, offlineCap: 8 * 3600, cycle: YEAR,
  // each is what a year has averaged
  vitals: {
    canopy: { lo: 7, hi: 96, desc: 'trees taller than twelve shaku' },
    height: { lo: 15, hi: 50, desc: 'mean height of the ten tallest' },
    kinds: { lo: 6.5, hi: 48, desc: 'kinds of tree alive' },
    forms: { lo: 1, hi: 9.8, desc: 'different silhouettes among grown trees' },
    nursery: { lo: 5, hi: 66, desc: 'saplings' },
    deer: { lo: 0.1, hi: 38, desc: 'deer' },
    litter: { lo: 0.16, hi: 1.22, desc: 'fallen leaves and wood per pace' },
    soil: { lo: 0.17, hi: 1.95, desc: 'richness of the soil' },
  },
  forces: {
    shade: 'leaves darken what is below them',
    wind: 'storms throw the tall and slender',
    blight: 'disease grows on whatever leaf chemistry is common',
    fire: 'lightning lights dry litter',
    browsing: 'deer eat what they can reach',
    wolves: 'wolves thin and move the deer',
    decay: 'fallen leaves and wood turn back into soil',
    heredity: 'seedlings differ a little from their parents',
  },
  shocks: {
    typhoon: 'a great storm throws most tall trees',
    greatfire: 'the whole strip burns',
    pestilence: 'every strain of blight breaks out at once',
  },
  worlds: {
    iso: { title: 'Salt Shore', desc: 'Sea at one end, and wind from it. The front trees keep the salt off the rest.', vitals: { canopy: { lo: 6, hi: 90 }, soil: { lo: 0.15, hi: 1.3 } } },
    kazan: { title: 'Fire Mountain', desc: 'The ground is remade by lava, patch by patch, and each patch is as old as its last flow.', vitals: { canopy: { lo: 2.5, hi: 85 }, height: { lo: 10, hi: 53 }, kinds: { lo: 3.5, hi: 40 }, forms: { lo: 0.9, hi: 9.8 }, nursery: { lo: 2.5, hi: 56 }, litter: { lo: 0.06, hi: 1.4 }, soil: { lo: 0.24, hi: 2 } } },
    take: { title: 'Bamboo Valley', desc: 'Bamboo shuts out the light, until a whole grove flowers and dies in one year.', vitals: { canopy: { lo: 3, hi: 90 }, height: { lo: 11, hi: 55 }, kinds: { lo: 4, hi: 40 }, forms: { lo: 0.9, hi: 9.8 }, nursery: { lo: 3, hi: 54 }, soil: { lo: 0.32, hi: 2.2 } } },
  },
};

export const SEALS = [
  { id: 'rope', cost: 10 },
  { id: 'print', cost: 30 },
  { id: 'lantern', cost: 70 },
  { id: 'axe', cost: 130 },
  { id: 'graft', cost: 220 },
  { id: 'burn', cost: 340 },
  { id: 'shrine', cost: 500 },
  { id: 'crane', cost: 700 },
  { id: 'wolf', cost: 950 },
  { id: 'rain', cost: 1300 },
  { id: 'era', cost: 1700 },
  { id: 'boat', cost: 2400 },
];
export const FARE = 150;
const USE = { sow: 3, rope: 8, print: 12, lantern: 14, axe: 6, graft: 16, burn: 12, shrine: 30, crane: 40, wolf: 45, rain: 40, era: 120 };

// The lie of the land, -1 (hollow: damp and rich) to 1 (knoll: dry and thin).
export function rise(land, x) {
  const a = (x / WORLD) * Math.PI * 2;
  return 0.5 * Math.sin(a * 2 + land[0]) + 0.33 * Math.sin(a * 3 + land[1]) + 0.25 * Math.sin(a * 5 + land[2]) + 0.08 * Math.sin(a * 11 + land[3]);
}

/* ---------- packing ---------- */

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
// Fifteen bits a character: storage counts characters, and four grounds have to fit.
const BASE = 0x3400, CUT = 2;
function pack(arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '', v = 0, k = 0;
  for (let i = 0; i < b.length; i++) { v |= b[i] << k; k += 8; if (k >= 15) { s += String.fromCharCode(BASE + (v & 32767)); v >>= 15; k -= 15; } }
  return k ? s + String.fromCharCode(BASE + v) : s;
}
function unpack(str, arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let v = 0, k = 0, j = 0;
  for (let i = 0; i < str.length; i++) { v |= (str.charCodeAt(i) - BASE) << k; k += 15; while (k >= 8 && j < b.length) { b[j++] = v; v >>= 8; k -= 8; } }
  return arr;
}

// A tree small enough to keep in an album, two characters a joint: parent, angle, length, girth.
export function sketch(p, most = 44) {
  const at = [], pick = Array.from({ length: p.n }, (_, i) => i);
  // the thinnest twigs are left out; a joint is never kept without what carries it
  if (p.n > most) { pick.sort((a, b) => p.tips[b] - p.tips[a] || a - b).splice(most); pick.sort((a, b) => a - b); }
  pick.forEach((i, k) => (at[i] = k));
  let s = '';
  for (const i of pick) {
    const a = Math.round((clamp(p.ang[i], -4, 4) + 4) * 500);
    const v = ((p.par[i] < 0 ? 0 : at[p.par[i]] + 1) << 24) | (a << 12) | (clamp(Math.round(p.len[i] * 16), 0, 63) << 6) | clamp(Math.round(p.rad[i] * 40), 0, 63);
    s += String.fromCharCode(BASE + (v >> 15), BASE + (v & 32767));
  }
  return s;
}
export function unsketch(str, x = 0) {
  const n = str.length / 2, p = blank(Math.max(1, n));
  p.n = n; p.x = x;
  for (let i = 0; i < n; i++) {
    const v = ((str.charCodeAt(i * 2) - BASE) << 15) | (str.charCodeAt(i * 2 + 1) - BASE), q = (v >> 24) - 1;
    p.par[i] = q; p.ord[i] = q < 0 ? 0 : 1;
    p.ang[i] = ((v >> 12) & 4095) / 500 - 4;
    p.len[i] = ((v >> 6) & 63) / 16; p.rad[i] = (v & 63) / 40;
  }
  pose(p);
  return p;
}

/* ---------- one tree ---------- */

function blank(cap) {
  return {
    n: 0, par: new Int16Array(cap), ord: new Uint8Array(cap), age: new Uint16Array(cap),
    ang: new Float32Array(cap), len: new Float32Array(cap), rad: new Float32Array(cap), vig: new Float32Array(cap),
    px: new Float32Array(cap), py: new Float32Array(cap), tips: new Float32Array(cap), up: new Uint8Array(cap), kids: new Uint8Array(cap),
  };
}
const KEEP = ['par', 'ord', 'age', 'ang', 'len', 'rad', 'vig'];
// Joints are measured in 1/2048ths, so that a save holds them exactly in two bytes.
const FINE = 2048, fine = (v) => Math.round(v * FINE) / FINE;
const SMALL = { par: Uint8Array, ord: Uint8Array, age: Uint16Array };
const stow = (k, a, n) => { const o = new (SMALL[k] ?? Int16Array)(n); for (let i = 0; i < n; i++) o[i] = k in SMALL ? a[i] + (k === 'par') : a[i] * FINE; return pack(o); };
const unstow = (k, str, a, n) => { const o = unpack(str, new (SMALL[k] ?? Int16Array)(n)); for (let i = 0; i < n; i++) a[i] = k in SMALL ? o[i] - (k === 'par') : o[i] / FINE; };

function room(p) {
  if (p.n < p.par.length) return true;
  if (p.par.length >= CAP) return false;
  const q = blank(Math.min(CAP, p.par.length * 2));
  for (const k in q) if (k !== 'n') { q[k].set(p[k]); p[k] = q[k]; }
  return true;
}

// Positions, tip counts, and distance to the nearest tip, from the topology.
function pose(p) {
  const { n, par, ang, len, px, py, tips, up, kids } = p;
  let top = 0, lo = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    const q = par[i];
    px[i] = (q < 0 ? 0 : px[q]) + Math.sin(ang[i]) * len[i];
    py[i] = (q < 0 ? 0 : py[q]) + Math.cos(ang[i]) * len[i];
    if (py[i] > top) top = py[i];
    if (px[i] < lo) lo = px[i]; if (px[i] > hi) hi = px[i];
    tips[i] = 0; up[i] = 9; kids[i] = 0;
  }
  let all = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (kids[i] === 0) { tips[i] = 1; up[i] = 0; }
    const q = par[i];
    if (q < 0) all += tips[i];
    else { tips[q] += tips[i]; kids[q]++; if (up[i] + 1 < up[q]) up[q] = up[i] + 1; }
  }
  p.top = top; p.lo = lo; p.hi = hi; p.all = all;
}
export const LEAFY = [1, 0.55, 0.2, 0, 0, 0, 0, 0, 0, 0, 0];

const ROOTS = Array.from({ length: CAP + 1 }, (_, i) => Math.sqrt(i));

function addNode(p, parent, ang, len, ord, vig) {
  if (!room(p)) return -1;
  const i = p.n++;
  p.par[i] = parent; p.ang[i] = fine(ang); p.len[i] = fine(len); p.ord[i] = ord; p.age[i] = 0; p.vig[i] = fine(vig); p.rad[i] = fine(0.06);
  return i;
}

const TRAITS = ['id', 'x', 'kind', 'e', 'nut', 'born', 'leaf', 'sick', 'dead', 'died', 'fall', 'fellAt', 'char', 'rope', 'graft', 'afar', 'rot', 'hurt', 'stump', 'tested', 'told', 'gone'];   // whatever is zero is left out of a save
const short = (v) => Math.round(v * 1e4) / 1e4;
const NONE = Object.fromEntries(TRAITS.map((k) => [k, 0]));
const gone = new Uint8Array(CAP), slot = new Int16Array(CAP);
// Drops every flagged node with all it carries; returns the share lost.
function shed(p) {
  const n0 = p.n, { par, ord, age, ang, len, rad, vig } = p;
  let m = 0;
  for (let i = 0; i < n0; i++) {
    const q = par[i];
    if (q >= 0 && gone[q]) gone[i] = 1;
    if (gone[i]) continue;
    slot[i] = m;
    if (m !== i) { ord[m] = ord[i]; age[m] = age[i]; ang[m] = ang[i]; len[m] = len[i]; rad[m] = rad[i]; vig[m] = vig[i]; }
    par[m] = q < 0 ? -1 : slot[q];
    m++;
  }
  p.n = m;
  gone.fill(0, 0, n0);
  pose(p);
  return n0 ? 1 - m / n0 : 0;
}

/* ---------- the world ---------- */

const F32 = (n, v = 0) => new Float32Array(n).fill(v);
const FIELDS = { lava: CELLS, bam: CELLS, clan: CELLS, brine: CELLS, soil: CELLS, litter: CELLS, wet: CELLS, grass: CELLS, burn: CELLS, scorch: CELLS, trod: CELLS, low: CELLS, nurse: CELLS, floor: CELLS, blight: BINS, lit: ROWS * CELLS };
// Sheets that are pulled once, when the thing itself happens, and what each earns.
export const RARE = {
  rainbow: 20, fireflies: 25, firenight: 25, moonpine: 30, willowsnow: 30, bolt: 40, snowbloom: 40, wolfmoon: 50, cranesnow: 50, foxfire: 60, alone: 50, comet: 80, ancient: 80, wedded: 60, whitestag: 120, allforms: 100, skyscraper: 50,
  breakers: 60, greatwave: 80, firemountain: 60, firstgreen: 60, bambooflower: 60, overbamboo: 60, moonbamboo: 60,
};
const PRINTS = 53;               // sheets in the album, as on the Tōkaidō; beyond this the commonest is given away

// What the traveller keeps, whatever ground they stand on.
const LEDGER = ['clock', 'ink', 'renown', 'owned', 'album', 'series', 'pulled', 'tally', 'at', 'seenKeys', 'lastPull', 'away', 'wear'];

export function createSim({ seed = 1, ablate = [], world } = {}) { return roam(plant(seed, ablate, world)); }
export function loadSim(str) { return roam(wake(JSON.parse(str))); }

// One sim that can stand on different grounds; the others sleep in `away`.
function roam(first) {
  let cur = first;
  function travel(o) {
    const to = o && typeof o === 'object' ? o.world : null, s = cur.state;
    if (typeof to !== 'string' || !Object.hasOwn(GROUNDS, to) || to === s.world || !s.owned.includes('boat')) return false;
    const fare = to === 'home' ? 0 : FARE; if (s.ink < fare) return false;
    const pouch = cur.pouch(), seed = cur.rng.int(2 ** 31), held = { ...s.away, [s.world]: cur.pack() }, asleep = held[to];
    delete held[to];
    const next = asleep ? wake(asleep) : plant(seed, s.ablate, to);
    for (const k of LEDGER) next.state[k] = s[k];
    next.state.away = held; next.state.ink -= fare;
    if (asleep) next.doze(Math.min(YEAR * 10, s.clock - (asleep.left ?? s.clock)));
    next.arrive(pouch, !asleep); cur = next;
    return true;
  }
  return {
    get state() { return cur.state; },
    tick() { cur.tick(); }, metrics: () => cur.metrics(), drainEvents: () => cur.drainEvents(), actions: () => cur.actions(),
    act: (id, o) => (id === 'travel' ? travel(o) : cur.act(id, o)), shock: (k) => cur.shock(k), ask: (id) => cur.ask(id), pouch: () => cur.pouch(),
    progress: () => cur.progress(), save: () => JSON.stringify(cur.pack(true)),
  };
}

function plant(seed, ablate, ground) {
  const rng = makeRng(seed);
  const s = {
    cut: CUT, t: 0, world: Object.hasOwn(GROUNDS, ground) ? ground : 'home', ablate, nextId: 1, nextKind: 1,
    dryness: 0, deep: 0.6, wind: 0, gale: 0, galeFor: 0, galePeak: 0, wetFor: 0, snow: 0, falling: 0, showy: 0.3, fire: 0,
    herd: 6, nursery: 10, year: { canopy: 25, height: 25, kinds: 12, forms: 6, litter: 0.6 }, fury: 0.3, erupt: 0, clans: {}, nextClan: 1, mast: [], era: 'calm', eraFrom: 0, eraTill: 0, air: [1, 1, 1, 1],
    plants: [], deer: [], wolves: [], props: [], cranes: [], kinds: {},
    clock: 0, ink: 0, renown: 0, owned: [], album: [], series: {}, pulled: 0, tally: {}, at: {}, seenKeys: {}, lastPull: -999, away: {}, sky: {}, best: { top: 16, age: 9 }, topKind: 0, marks: {}, wear: {}, toll: {}, log: [],
  };
  for (const [k, n] of Object.entries(FIELDS)) s[k] = F32(n, { soil: 1.4, litter: 0.5, wet: 0.5, grass: 0.4, lit: 1, blight: 0.02, floor: 1 }[k] ?? 0);
  s.land = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  s.rng = rng.state();
  const w = world(s);
  w.populate();
  return w.sim;
}

function wake(saved) {
  if (saved.cut !== CUT) throw new Error('unknown save');
  const s = { ...saved }; delete s.left;
  for (const [k, n] of Object.entries(FIELDS)) s[k] = unpack(s[k], F32(n));
  s.plants = s.plants.map(({ nodes, n, ...p }) => {
    const q = Object.assign(blank(Math.max(16, n > 80 ? CAP : n * 2)), NONE, p, { n, g: Array.from(unpack(p.g, new Uint16Array(NG)), (v) => v / 1e3) });
    nodes.split(',').forEach((str, i) => unstow(KEEP[i], str, q[KEEP[i]], n));
    pose(q);
    return q;
  });
  return world(s).sim;
}

function world(s) {
  const rng = makeRng(s.rng);
  const K = GROUNDS[s.world];
  const off = Object.fromEntries(s.ablate.map((k) => [k, true]));
  const den = F32(ROWS * CELLS);
  const sea = (c) => !!K.salt && (c < SHORE[0] || c >= CELLS - SHORE[1]);
  const site = F32(CELLS).map((_, c) => rise(s.land, (c + 0.5) * CW));
  let events = [];
  const say = (type, d = {}) => { if (events.length < 400) events.push({ type, t: s.t, ...d }); };
  const phase = () => ((s.t % YEAR + YEAR) % YEAR) / YEAR;
  const owns = (id) => s.owned.includes(id);

  /* light: falls from above, spreading sideways one part in two per row */
  function light() {
    den.fill(0); s.low.fill(0); s.nurse.fill(0);
    const ph = phase();
    for (const p of s.plants) {
      if (p.dead) { if (p.fall) for (let y = 0; y < p.top; y += CW) s.nurse[cellOf(p.x + p.fall * y)] = 1; continue; }
      const on = leafing(p.g, ph) * 0.92 + 0.08, size = (0.42 + 0.3 * p.g[LEAF] + 0.25 * p.g[SHADE]) * on * (1 - 0.5 * p.sick);
      const taste = 1 - 0.85 * p.g[TANNIN];
      const { px, py, up, n } = p;
      for (let i = 0; i < n; i++) {
        const a = LEAFY[up[i]];
        if (!a) continue;
        const y = py[i], r = Math.min(ROWS - 1, y / 2 | 0); let c = (p.x + px[i]) / CW | 0; if (p.x + px[i] < 0 || c >= CELLS) c = cellOf(p.x + px[i]);
        den[r * CELLS + c] += a * size;
        if (y < REACH) s.low[c] += a * on * taste;
      }
    }
    for (let c = 0; c < CELLS; c++) s.low[c] *= 1 - 0.8 * s.nurse[c];
    if (K.bamboo) for (let c = 0; c < CELLS; c++) if (s.bam[c]) { const b = s.bam[c], r = Math.round(CULM * Math.sqrt(b) / 2); for (let k = 0; k <= r; k++) den[k * CELLS + c] += b * (k > r - 5 ? 1.5 : 0.15); s.low[c] += 0.4 * b * (1 - b); }
    if (K.salt) salting();
    if (off.shade) { s.lit.fill(1); s.floor.fill(1); return; }
    const T = tmp; T.fill(1);
    for (let r = ROWS - 1; r >= 0; r--) {
      let left = T[CELLS - 1]; const first = T[0];
      for (let c = 0; c < CELLS; c++) {
        const here = T[c], right = c === CELLS - 1 ? first : T[c + 1];
        const into = 0.5 * here + 0.25 * (left + right);
        left = here;
        const d = den[r * CELLS + c];
        s.lit[r * CELLS + c] = d ? into * Math.exp(-K.dim * d) : into;
        T[c] = d ? into * Math.exp(-K.cast * d) : into;
      }
    }
    s.floor.set(T);
  }
  const tmp = F32(CELLS);
  let bare = 0.5;                // share of the sky that reaches the ground
  // Salt comes in over the beach and is combed out by every crown it passes; open ground lets it in again.
  function salting() {
    let q = 1;
    for (let c = 0; c < CELLS; c++) {
      if (sea(c)) { s.brine[c] = 1; q = 1; continue; }
      s.brine[c] = q; let d = 0; for (let r = 1; r < ROWS; r++) d += den[r * CELLS + c];
      q += 0.02 * (1 - q) - q * 0.35 * (1 - Math.exp(-0.3 * d));
    }
  }
  const litAt = (x, y) => s.lit[Math.min(ROWS - 1, Math.max(0, y / 2 | 0)) * CELLS + cellOf(x)];

  const spill = (x, amount) => { if (amount > 0) s.litter[cellOf(x)] += amount; };

  /* kinds */
  const milli = (v) => Math.round(v * 1e3) / 1e3;
  const apart = (a, b) => { let d = 0; for (let i = 0; i < NG; i++) if (i !== CHEM) d += (a[i] - b[i]) ** 2 * (i === HUE ? 0.5 : 1); return Math.sqrt(d / NG); };
  function kindFor(g, parent) {
    if (s.kinds[parent] && apart(g, s.kinds[parent].g) < 0.135) return parent;
    for (const id in s.kinds) if (apart(g, s.kinds[id].g) < 0.1) return +id;
    const id = s.nextKind++;
    s.kinds[id] = { id, g: g.map(milli), from: parent ?? 0, born: s.t, n: 0, mass: 0, peak: 0, form: formOf(g), mod: rng.int(1000) };
    if (parent) say('newkind', { kind: id });
    return id;
  }

  function sprout(g, x, kind, e, stems = 1) {
    const p = Object.assign(blank(16), NONE, { id: s.nextId++, x: milli(wrapX(x)), g, kind: kindFor(g, kind), e, nut: 0.05, born: s.t, leaf: 1 });
    shoots(p, stems);
    s.plants.push(p);
    return p;
  }
  function shoots(p, stems) {
    for (let k = 0; k < stems; k++) addNode(p, -1, stems > 1 ? (k - (stems - 1) / 2) * (0.25 + 0.25 * p.g[ANGLE]) + rng.range(-0.1, 0.1) : rng.range(-0.12, 0.12), 0.8, 0, 0.6);
    pose(p);
  }
  const crowd = (x, r) => { for (const p of s.plants) if (!p.dead && gap(p.x, x) < r) return true; return false; };

  function child(p, mate) {
    const g = p.g.slice();
    if (mate) for (let i = 0; i < NG; i++) if (rng.next() < 0.5) g[i] = mate.g[i];
    if (off.heredity) return FOUNDERS[(p.kind - 1) % FOUNDERS.length].slice();
    for (let i = 0; i < NG; i++) {
      if (rng.next() < 0.5) g[i] += rng.gauss() * 0.09;
      if (i === CHEM) g[i] -= Math.floor(g[i]); else g[i] = clamp(g[i], 0, 1);
    }
    if (rng.chance(0.08)) { const i = rng.int(NG); g[i] = i === CHEM ? rng.next() : clamp(g[i] + rng.gauss() * 0.3, 0, 1); }
    return g.map(milli);
  }

  // share of grown trees with this shape; in a thin wood no shape counts as common
  const like = (f) => { let n = 0, all = 12; for (const p of s.plants) if (!p.dead && p.top > 5) { all++; if (formOf(p.g) === f) n++; } return n / all; };
  function seedFrom(p, x, tries = 1) {
    const c = cellOf(x), g = p.g, big = g[SEED];
    const need = K.need - 0.22 * big - 0.14 * g[SHADE];
    if (!off.blight) for (const q of s.plants) if (q.kind === p.kind && !q.dead && q.top > 5 && gap(q.x, x) < 11 && rng.chance(0.55)) return null;
    // full sun withers seedlings made for shade, so gaps and burns go to pines and other pioneers first
    if (rng.chance(K.sear * g[SHADE] * s.floor[c] ** 2)) return null;
    // mice learn the look of the commonest seed
    if (rng.chance(K.mice * like(formOf(g)))) return null;
    const ok = s.floor[c] * (1 - 0.35 * s.grass[c] * (1 - big) * (1 - s.nurse[c])) > need * rng.range(0.7, 1.3) && s.litter[c] < 1 + 1.2 * big + rng.next() && !s.burn[c] && s.lava[c] < 0.1 && !sea(c) && !crowd(x, K.crowd);
    if (!ok || rng.next() > 0.18 + 0.82 * big) return null;
    let mate = null;
    if (rng.chance(0.5)) { const o = s.plants[rng.int(s.plants.length)]; if (!o.dead && o.kind === p.kind) mate = o; }
    return sprout(child(p, mate), x, p.kind, 0.6 + 2.2 * big);
  }

  /* one growing step for one tree */
  function grow(p, ph, sun) {
    const g = p.g, { par, ord, age, ang, len, rad, vig, px, py, tips, up, kids } = p;
    const tol = g[SHADE], amax = 2.2 - 1.5 * tol, ks = 0.8 - 0.68 * tol, resp = 0.15 - 0.11 * tol;
    const c = cellOf(p.x), was = p.leaf, on = leafing(g, ph) * (1 - p.hurt);
    p.leaf = short(on); p.hurt = Math.max(0, p.hurt - 0.04);
    const water = Math.min(1, 0.25 + s.wet[c] + 0.7 * g[ROOT] * s.deep);
    const size = 0.8 + 0.35 * g[LEAF];
    const L = CELLS - 1, thick = 1.15 - 0.3 * g[DENS], { lit } = s;
    let inc = 0, wood = 0, bent = false;
    const n = p.n;
    for (let i = 0; i < n; i++) {
      let cx = ((p.x + px[i]) / CW) | 0;
      if (cx < 0) cx += CELLS; else if (cx > L) cx -= CELLS;
      if (cx < 0 || cx > L) cx = cellOf(p.x + px[i]);
      const y = py[i], row = y > 38 ? ROWS - 1 : y < 0 ? 0 : (y / 2) | 0;
      const q = lit[row * CELLS + cx];
      vig[i] = fine(vig[i] + 0.2 * (q - vig[i]));
      if (age[i] < 60000) age[i]++;
      // leaders bend back towards upright while the wood is young
      if (ord[i] === 0 && age[i] < 160 && Math.abs(ang[i]) > 0.34) { ang[i] = fine(ang[i] * 0.988); bent = true; }
      const a = LEAFY[up[i]];
      // hanging leaves turn away from the light
      if (a) inc += (par[i] >= 0 && py[i] < py[par[i]] ? 0.7 * a : a) * (amax * q / (q + ks) * sun - resp);
      wood += tips[i] * len[i];
      const r = 0.075 * ROOTS[tips[i]] * thick;
      if (r > rad[i]) rad[i] = fine(Math.min(rad[i] + 0.03, r));
    }
    if (bent) pose(p);
    const tax = 1 - 0.1 * g[ROOT] - 0.06 * g[BARK] - 0.14 * g[TANNIN] - 0.2 * g[SPROUT] - (g[HOLD] > 0.5 ? 0.1 + 0.2 * (g[HOLD] - 0.5) : 0);
    p.e += inc * on * size * tax * Math.pow(water, 0.6 + 0.8 * g[LEAF]) * (1 - 0.8 * p.sick) - K.upkeep * wood;

    // leaves out, leaves down
    const d = on - was;
    if (d > 0) { const got = Math.min(s.soil[c] * 0.5, 0.03 * p.all * d); s.soil[c] -= got; p.nut += got; p.e -= 0.55 * p.all * d; }
    if (g[HOLD] > 0.5) { const got = Math.min(s.soil[c] * 0.1, 0.0009 * p.all); s.soil[c] -= got; p.nut += got; }
    const lost = d < 0 ? 0.03 * p.all * -d : g[HOLD] > 0.5 ? 0.0009 * p.all : 0;
    if (lost > 0) { const k = Math.min(lost, p.nut * 0.4); p.nut -= k; spill(p.x + rng.range(p.lo, p.hi), k); }

    const store = p.all * (2.7 + 0.7 * g[SPROUT]) + 2;
    if (p.e > store) p.e = store;

    // sickness
    if (!off.blight) {
      const b = s.blight[Math.min(BINS - 1, g[CHEM] * BINS | 0)];
      p.sick += K.ill * b * (0.4 + 0.9 * rng.next()) * (0.6 + 0.6 * s.wet[c]) * (1.1 - 0.3 * g[TANNIN]) - 0.016 * (p.rope ? 2 : 1) - (nested(p.x) ? 0.02 : 0);
      if (p.sick < 0) p.sick = 0;
      if (p.sick >= 1) return kill(p, 'blight');
    }

    // small hard leaves bear salt best
    const bare = K.salt && !off.wind ? s.brine[c] * clamp((p.top - 3) / 7, 0, 1) * Math.max(0, s.wind) * (0.25 + 1.1 * g[LEAF]) * (1.25 - 0.6 * g[DENS]) * on : 0;
    if (bare) { p.sick += K.salt * bare; p.e -= 0.06 * bare * p.all; if (p.sick >= 1) return kill(p, 'salt'); }

    // browsing, and shaded tips dying back
    let cut = 0;
    const floor = wantsLight(g), bite = off.browsing ? 0 : 1 - Math.exp(-K.nip * s.trod[c] * (1 - 0.8 * s.nurse[c]) * (1 - 0.85 * g[TANNIN]));
    // when snow hides the grass, deer strip bark
    if (bite && s.snow > 0.3 && p.top > REACH && p.top < 15 && rng.chance(0.08 * bite * (1 - g[BARK]))) return kill(p, 'eaten');
    let worst = -1, low = 9;
    for (let i = 0; i < n; i++) {
      if (kids[i]) continue;
      if (py[i] < REACH && bite && rng.next() < bite) { gone[i] = 1; cut++; continue; }
      if (vig[i] < floor && age[i] > 9 && on > 0.5) { gone[i] = 1; cut++; continue; }
      if (bare && px[i] < -0.5 && rng.next() < 0.06 * bare) { gone[i] = 1; cut++; continue; }
      if (vig[i] < low && age[i] > 4) { low = vig[i]; worst = i; }
    }
    if (p.e < 0) {
      if (worst >= 0 && n > 1) { gone[worst] = 1; cut++; p.e += 0.5; }
      p.rot += p.e < -1 ? 0.06 : 0.02;
      if (p.e < -2) p.e = -2;
    } else if (p.rot > 0) p.rot -= 0.01;
    if (cut) {
      const k = shed(p) * p.nut * 0.7;
      p.nut -= k; spill(p.x, k);
      if (!p.n) { if (p.e > 0.6 && rng.chance(0.3 + 0.65 * g[SPROUT])) { p.e -= 0.5; shoots(p, 1 + rng.int(1 + 3 * g[SPROUT])); } else return kill(p, 'eaten'); return; }
    }
    if (p.rot >= 1) return kill(p, p.top < 4 ? 'shade' : 'hunger');
    const years = (s.t - p.born) / YEAR;
    if (years > K.prime && rng.chance(0.00012 * (years - K.prime) ** 1.6 * (2 - 1.8 * g[DENS]) * (p.rope ? 0.35 : 1))) return kill(p, 'age');

    if (ph > 0.03 && ph < 0.48 && on > 0.3) extend(p, c);
    else if (ph > 0.4 && ph < 0.62 && p.all > 5 && p.e > p.all * 0.35) fruit(p);
  }

  function extend(p, c) {
    const g = p.g, cost = (0.9 + 0.5 * g[DENS] + 0.2 * g[BARK]) * (0.7 + 0.6 * g[INTER]);
    const feed = s.soil[c] / (s.soil[c] + 0.15 + 0.5 * g[LEAF] + (g[HOLD] > 0.5 ? 0 : 0.15));
    let tries = Math.min(3, p.e * K.push * feed / cost);
    tries = (tries | 0) + (rng.next() < tries % 1 ? 1 : 0);
    while (tries-- > 0) {
      const { n, par, ord, age, ang, vig, py, px, kids, up } = p;
      let best = -1, all = 0, side = 0;
      const api = g[APICAL], tall = p.top / (K.reach + 26 * api);
      for (let i = 0; i < n; i++) {
        const o = ord[i], k = kids[i], v = vig[i];
        let w;
        if (k === 0) w = o === 0 ? v * (0.7 + 2.2 * api) * Math.max(0, 1 - tall * tall) : v * v * (1.15 - 0.55 * api) / (1 + 0.12 * o);
        else {
          if (k > (o === 0 ? 2 : 1) || age[i] > 45 || o > 3) continue;
          w = v * v * (o === 0 ? 1.3 - 0.3 * api : 0.7 - 0.35 * api) * (up[i] > 1 + 2 * api && up[i] < 7 ? 1 : 0.25);
          if (o === 0 && py[i] < 2 && g[SPROUT] < 0.55) w *= 0.15;
        }
        if (w < 0.02) continue;
        all += w;
        if (rng.next() * all < w) { best = i; side = k; }
      }
      if (best < 0) break;
      const i = best, o = ord[i], v = vig[i];
      let a = ang[i], no = o;
      const wob = 0.07 + 0.3 * (1 - api);
      const lean = litAt(p.x + px[i] + 3, py[i] + 1) - litAt(p.x + px[i] - 3, py[i] + 1);
      if (side === 0) {
        if (o === 0) a += -a * (0.25 + 0.3 * api);
        else if (g[TROP] >= 0.5) a += -a * (g[TROP] - 0.5) * 0.9;
        else { const down = (a >= 0 ? 1 : -1) * 3.0; a += (down - a) * (0.5 - g[TROP]) * 0.75; }
        a += rng.range(-wob, wob) + 0.35 * lean;
      } else {
        const s1 = (i + (side - 1) & 1) ? 1 : -1;
        a += s1 * (0.22 + 1.2 * g[ANGLE]) * (o ? 0.75 : 1) + rng.range(-0.12, 0.12) + 0.2 * lean;
        no = o === 0 && api < 0.35 && side === 1 && rng.next() < 0.45 - api ? 0 : o + 1;
      }
      const l = (1 + 1.5 * g[INTER]) * (no ? 0.82 : side ? 1 : 1 + 1.1 * api) * (0.6 + 0.45 * v);
      if (py[i] + Math.cos(a) * l < 0.7) { vig[i] = fine(vig[i] * 0.7); continue; }
      if (addNode(p, i, a, l, no, v) < 0) break;
      const nu = Math.min(0.045, s.soil[c] * 0.3);
      s.soil[c] -= nu; p.nut += nu; p.e -= side || o ? cost : cost * (1 - 0.5 * api);
      pose(p);
    }
  }

  function fruit(p) {
    const g = p.g, each = 0.5 + 2.2 * g[SEED];
    // bees come to the showy, but there are only so many bees
    const show = 1 + 1.3 * g[BLOOM] / (1 + 5 * s.showy);
    let n = p.e * 0.24 * (1 - 0.3 * g[BLOOM]) * show / each;
    n = Math.min(4, (n | 0) + (rng.next() < n % 1 ? 1 : 0));
    for (let k = 0; k < n; k++) {
      p.e -= each;
      const far = (4 + 26 * (1 - g[SEED]) ** 1.5) * (0.5 + p.top / 25);
      const x = p.x + rng.gauss() * far + s.wind * 8 * (1 - g[SEED]);
      seedFrom(p, x);
    }
  }

  const DEATHS = { blight: 1, eaten: 2, shade: 3, hunger: 4, age: 5, fire: 6, storm: 7, axe: 8, snow: 9, salt: 10, lava: 11 };
  function kill(p, how, dir = 0) {
    if (p.dead) return;
    if (p.top > 4) s.toll[how] = (s.toll[how] ?? 0) + 1;
    p.dead = DEATHS[how]; p.died = s.t; p.leaf = 0;
    if (p.top < 3 || !p.n) { spill(p.x, p.nut); p.nut = 0; p.gone = 1; return; }
    if (dir) {
      p.fall = dir; p.fellAt = s.t; crush(p);
      if (how === 'storm') for (let k = 0; k < 6; k++) { const q = p.nut * 0.11; p.nut -= q; spill(p.x + dir * rng.next() * p.top, q); }
    }
    if (p.top > 14 || p.rope) say('death', { how, id: p.id, kind: p.kind, top: p.top, x: p.x });
  }
  function crush(p) {
    for (const q of s.plants) {
      if (q === p || q.dead || q.top > 6) continue;
      const d = toward(p.x, q.x) * p.fall;
      if (d > 0 && d < p.top && rng.chance(0.6)) kill(q, 'storm');
    }
  }
  function lose(p, test) {
    let any = 0;
    for (let i = 0; i < p.n; i++) if (test(i)) { gone[i] = 1; any = 1; }
    if (!any) return 0;
    const part = shed(p), k = part * p.nut * 0.7;
    p.nut -= k; spill(p.x, k);
    return part;
  }

  /* weather */
  const EMPTY = F32(CELLS);
  const AIR = [0, 0, 0, 0];
  function age() {
    if (s.t >= s.eraTill) {
      const all = Object.keys(ERAS).filter((k) => k !== s.era);
      if (s.t > 0) s.era = rng.pick(all);
      s.eraFrom = s.t; s.eraTill = s.t + Math.round(YEAR * (8 + 9 * rng.next()));
      if (s.t > 0) say('era', { k: s.era });
    }
    AIRS.forEach((k, i) => { s.air[i] += (ERAS[s.era][k] - s.air[i]) * 0.01; AIR[i] = s.air[i] * K[k]; });
  }
  function weather(ph) {
    age();
    const [gales, rains, snows] = AIR;
    s.dryness += -s.dryness * 0.0035 + rng.gauss() * 0.035;
    s.wind += (K.blow + 0.12 * Math.sin(s.t / 47) - s.wind) * 0.05 + rng.gauss() * 0.08;
    const wetSeason = 1 + 1.1 * bump(ph, 0.24, 0.34, 0.03) + 0.5 * bump(ph, 0.46, 0.6, 0.04) + 0.5 * bump(ph, 0.76, 1, 0.03) - 0.4 * bump(ph, 0.34, 0.46, 0.03);
    if (s.wetFor > 0) s.wetFor--;
    else if (rng.chance(0.013 * rains * wetSeason * Math.exp(-1.1 * s.dryness))) s.wetFor = 8 + rng.int(22);
    const cold = ph > 0.75 || ph < 0.015;
    s.falling = s.wetFor > 0 ? (cold ? 2 : 1) : 0;
    if (s.falling === 2) { if (s.snow < 0.05) say('firstsnow'); s.snow = Math.min(1.5, s.snow + 0.045 * snows); }
    else if (s.snow > 0) s.snow = Math.max(0, s.snow - (cold ? 0.002 : 0.05));
    s.deep += ((s.falling === 1 ? 1.6 : s.falling === 2 ? 0.8 : 0) - s.deep) * 0.004;
    if (s.galeFor > 0) {
      s.galeFor--;
      s.gale = s.galePeak * Math.sin(Math.PI * (1 - s.galeFor / 26));
      s.wind += (Math.sign(s.wind || 1) * s.gale - s.wind) * 0.2;
    } else {
      s.gale = 0;
      if (rng.chance(gales * (0.009 + 0.03 * bump(ph, 0.42, 0.62, 0.05)))) gale(0.6 + 0.72 * rng.next() ** 2.4);
    }
    // a cold snap after the early leaves are out
    if (ph > 0.05 && ph < 0.14 && s.falling === 0 && rng.chance(0.012)) {
      say('frost');
      for (const p of s.plants) if (!p.dead && p.leaf > 0.3 && p.g[HOLD] <= 0.5) { p.hurt = 0.7 * p.leaf; p.e *= 0.7; }
    }
  }
  function gale(peak) {
    s.galePeak = Math.min(1.7, peak); s.galeFor = 26; s.galeAt = rng.range(0, WORLD); s.galeWide = 14 + 24 * rng.next();
    if (!K.blow && rng.chance(0.3)) s.wind = -s.wind;
    if (K.salt && s.galePeak > 1) surge();
    if (s.galePeak > 0.8 && !off.fire && rng.chance(0.12)) { const p = living((q) => q.top > 24)[0]; if (p && !p.rope) { say('bolt', { x: p.x, top: p.top }); tell('bolt', p); p.char = 1; kill(p, 'fire'); ignite(cellOf(p.x)); } }
    if (s.galePeak > 0.8) { say('storm', { force: s.galePeak }); s.wetFor = Math.max(s.wetFor, 22); }
  }

  // The sea comes over the beach and takes what is young or loosely rooted.
  function surge() {
    const far = SHORE[0] + Math.round(3 + 26 * (s.galePeak - 1));
    for (const p of s.plants) if (!p.dead && cellOf(p.x) < far) { if (p.top < 6) kill(p, 'salt'); else p.sick += 0.5 * rng.next() * (1.2 - p.g[ROOT]); }
    for (let c = 0; c < far; c++) { s.soil[c] *= 0.7; s.grass[c] *= 0.3; s.litter[c] *= 0.4; }
    say('surge', { x: far * CW });
    if (s.galePeak > 1.2) tell('greatwave', living((p) => p.top > 10 && cellOf(p.x) < 30)[0]);
  }

  function blow(p) {
    const g = p.g, dir = s.wind >= 0 ? 1 : -1;
    const up = litAt(p.x, p.top), open = 0.45 + 0.55 * up;
    const sway = g[TROP] < 0.35 ? 0.75 : 1;
    const path = Math.exp(-((gap(p.x, s.galeAt) / s.galeWide) ** 2));
    const drag = K.gust * s.gale * s.gale * (0.2 + 0.8 * path) * open * sway * p.top * Math.pow(p.top / 20, K.sail) * (0.35 + 0.65 * p.leaf) * (0.8 + 0.4 * g[LEAF]) * (1.1 - 0.5 * g[APICAL]);
    const hold = (3 + 9 * g[ROOT] + 11 * g[DENS]) * (0.8 + 0.12 * Math.sqrt(p.all)) * (1 - 0.6 * p.sick) * (p.top < 7 ? 5 : 1);
    if (drag * rng.range(0.6, 1.3) > hold) { say('fall', { id: p.id, x: p.x, top: p.top }); if (p.top > 18) tell('fallen', p); kill(p, 'storm', dir); }
    else if (drag > hold * 0.45) lose(p, (i) => !p.kids[i] && p.ord[i] > 0 && rng.chance(0.12 * drag / hold));
  }

  function snowload(p) {
    const g = p.g, bare = p.leaf < 0.3 ? 0.25 : 1;
    const strong = 0.55 + 1.1 * g[DENS];
    const part = lose(p, (i) => {
      if (p.ord[i] === 0 || p.up[i] > 3) return false;
      const flat = Math.abs(Math.sin(p.ang[i])) * (g[TROP] < 0.35 ? 0.35 : 1) * (1 - 0.6 * g[APICAL]);
      return s.snow * bare * flat * rng.next() > strong;
    });
    if (part > 0.25 && p.top > 8) say('snowbreak', { id: p.id, x: p.x });
  }

  /* ground */
  function ground(ph, sun) {
    const evap = 0.006 + 0.022 * sun, rain = s.falling === 1 ? 0.07 : s.snow > 0 && ph < 0.15 ? 0.04 : 0;
    const warm = 0.3 + 0.7 * sun, rot = off.decay ? 0 : K.rot;
    for (let c = 0; c < CELLS; c++) {
      let w = s.wet[c];
      const k = site[c];
      w += rain * (1 - 0.45 * k) * (1 - w) - evap * (1 + 0.8 * k) * (0.35 + 0.65 * s.floor[c]) * w;
      s.wet[c] = w;
      // the deeper the leaves lie, the faster the fungi work
      const d = s.litter[c] * rot * (0.35 + 0.9 * w) * warm * Math.min(2.5, 0.4 + 0.7 * s.litter[c]);
      s.litter[c] -= d; s.soil[c] += d;
      const out = 0.0006 * s.soil[c] * s.soil[c] * (0.3 + w) * (1 + 0.7 * k);
      s.soil[c] += K.lean * (1 - 0.6 * k) - out;
      if (s.lava[c] > 0) { s.lava[c] = Math.max(0, s.lava[c] - 0.004); s.grass[c] = 0; continue; }
      if (sea(c)) { s.grass[c] = s.litter[c] = 0; continue; }
      const green = s.floor[c] * s.soil[c] / (s.soil[c] + 0.4) * (0.4 + 0.6 * w);
      s.grass[c] += 0.07 * sun * (s.grass[c] + 0.03) * (green - s.grass[c]) - 0.0012 * s.grass[c];
      if (s.scorch[c] > 0) s.scorch[c] = Math.max(0, s.scorch[c] - 0.0017);
    }
    // soil creeps between neighbours
    if (s.t % 7 === 0) for (let c = 0; c < CELLS; c++) { const n = (c + 1) % CELLS, m = 0.03 * (s.soil[c] - s.soil[n]); s.soil[c] -= m; s.soil[n] += m; }
  }

  /* fire */
  // what grows on a burn stays green and thin for two or three years
  const fuel = (c) => (0.75 * s.litter[c] + 0.55 * s.grass[c]) * (1 - 0.9 * s.scorch[c]);
  // hollows hold their damp, and so does the still air under crowns
  const dry = (c) => clamp(1.15 - 1.35 * s.wet[c] + 0.5 * Math.min(0, site[c] + 0.25), 0, 1) * (s.snow > 0.05 || s.falling ? 0 : 1);
  function ignite(c, force = false) {
    if (s.burn[c] > 0 || (!force && fuel(c) * dry(c) < 0.16)) return false;
    const heat = fuel(c) * (force ? Math.max(0.6, dry(c)) : dry(c));
    s.burn[c] = 6 + Math.min(8, heat * 6 | 0); s.toll.burnt = (s.toll.burnt ?? 0) + 1;
    const ash = s.litter[c] * 0.85;
    s.litter[c] -= ash; s.soil[c] += ash * 0.7; s.grass[c] *= 0.15; s.scorch[c] = 1;
    for (const p of s.plants) {
      if (cellOf(p.x) !== c) continue;
      if (p.dead) { p.char = 1; continue; }
      scald(p, heat, c);
    }
    return true;
  }
  function scald(p, heat, c) {
    const g = p.g, r = p.n ? p.rad[0] : 0;
    const flame = heat * (5 + 4 * (1 - g[LEAF]));
    p.char = Math.min(1, p.char + 0.6);
    const part = lose(p, (i) => !p.kids[i] && p.py[i] < flame);
    const guard = 0.08 + (K.girth + 2.3 * g[BARK]) * r;
    if (part > 0.75) s.litter[c] += 0.1;
    if (heat * rng.range(0.6, 1.2) > guard || part > 0.75 || !p.n) {
      if (rng.chance(0.95 * g[SPROUT])) {
        const k = p.nut * 0.7; p.nut -= k; spill(p.x, k);
        p.n = 0; p.e = 2 + 0.25 * Math.max(0, p.e); p.rot = 0; p.char = 1;
        shoots(p, 2 + rng.int(1 + 3 * g[SPROUT]));
        p.stump = s.t;
      } else { kill(p, 'fire'); p.char = 1; }
    } else if (heat > 0.35 && p.top > 14) p.tested = s.t;
  }
  function fires(ph) {
    let lit = 0;
    for (let c = 0; c < CELLS; c++) if (s.burn[c] > 0) {
      lit++;
      s.burn[c]--;
      for (const d of [-1, 1]) {
        const n = (c + d + CELLS) % CELLS;
        if (s.burn[n] <= 0 && rng.chance(0.5 * clamp(fuel(n) * dry(n) * 2.2, 0, 1) * (0.55 + 0.45 * s.floor[n]) * (1 + 0.7 * d * clamp(s.wind, -1, 1)))) ignite(n);
      }
    }
    if (s.fire && !lit) {
      const spread = s.fire; s.fire = 0;
      if (spread > 8) {
        const left = s.plants.filter((p) => !p.dead && p.tested && p.tested > s.t - 160 && p.top > 14).sort((a, b) => b.top - a.top);
        if (left.length) tell('survivor', left[0]);
      }
    }
    if (lit) s.fire = Math.max(s.fire, lit);
    if (!off.fire && rng.chance(0.045 * AIR[3] * (0.15 + bump(ph, 0.2, 0.75, 0.08)))) {
      // it takes hold where leaves lie deepest
      let c = rng.int(CELLS); for (let k = 0; k < 2; k++) { const o = rng.int(CELLS); if (s.litter[o] > s.litter[c]) c = o; }
      if (ignite(c)) say('fire', { x: (c + 0.5) * CW });
    }
  }

  /* the mountain */
  function vent() {
    if (s.erupt > 0) s.erupt--;
    s.fury += K.vent * (0.4 + 1.2 * rng.next());
    if (s.fury < 0.35 || !rng.chance(0.006 * s.fury ** 3)) return;
    const f = Math.min(1.6, s.fury), flows = 1 + rng.int(1 + 1.7 * f); let widest = 0, at = 0;
    s.erupt = Math.round(30 + 50 * f); s.fury *= 0.15 + 0.4 * rng.next();
    for (let k = 0; k < flows; k++) {
      const mid = rng.int(CELLS), half = Math.round((2 + 11 * rng.next() ** 1.6) * (0.4 + 0.6 * f));
      if (half > widest) { widest = half; at = mid; }
      for (let d = -half; d <= half; d++) {
        const c = (mid + d + CELLS) % CELLS;
        s.lava[c] = 1; s.soil[c] = 0.05 + 0.1 * s.soil[c]; s.litter[c] = 0; s.grass[c] = 0; s.wet[c] *= 0.3; s.burn[c] = 0;
        for (const p of s.plants) if (cellOf(p.x) === c && !p.gone) { if (!p.dead) { if (p.top > 4) s.toll.lava = (s.toll.lava ?? 0) + 1; p.dead = DEATHS.lava; p.died = s.t; p.leaf = 0; } p.gone = 1; }
      }
      for (const d of [-half - 1, half + 1]) ignite((mid + d + 2 * CELLS) % CELLS, s.falling === 0);
    }
    // ash settles on everything: leaves suffer now, the soil is glad of it later
    for (let c = 0; c < CELLS; c++) if (!s.lava[c]) s.soil[c] += 0.1 * f;
    for (const p of s.plants) if (!p.dead) p.hurt = Math.max(p.hurt, 0.5 * f * p.leaf);
    s.plants = s.plants.filter((p) => !p.gone);
    say('erupt', { force: f, x: (at + 0.5) * CW });
  }

  /* bamboo: one plant may be a whole hillside, and it dies as one */
  function clone(x, span) {
    const c = cellOf(x); if (s.bam[c] > 0) return 0;
    const id = s.nextClan++; s.clans[id] = { id, born: s.t, span: Math.round(YEAR * (span ?? 13 + 14 * rng.next())), x, n: 1 };
    s.bam[c] = 0.12; s.clan[c] = id; return id;
  }
  function bamboo(ph) {
    const spring = bump(ph, 0.02, 0.42, 0.06), row = CULM / 2 - 2, n = {};
    for (let c = 0; c < CELLS; c++) {
      const b = s.bam[c]; if (!b) continue;
      const k = s.clans[s.clan[c]]; if (!k) { s.bam[c] = 0; continue; }
      n[k.id] = (n[k.id] ?? 0) + 1;
      if (k.ends) { const d = Math.min(b, 0.012 + 0.05 * b); s.bam[c] = b - d < 0.02 ? 0 : b - d; s.litter[c] += 0.28 * d; continue; }
      const up = s.lit[row * CELLS + c], feed = s.soil[c] / (s.soil[c] + 0.3), young = b < 0.4 && !off.browsing ? 0.02 * s.trod[c] : 0;
      const got = 0.16 * spring * b * (1 - b) * Math.min(1, 0.3 + up) * feed;
      s.bam[c] = Math.min(1, b + got - b * (0.0016 + 0.01 * Math.max(0, 0.3 - up)) - young * b);
      const take = Math.min(s.soil[c] * 0.2, 0.05 * got); s.soil[c] -= take; s.litter[c] += 0.0004 * b;
      if (s.bam[c] < 0.03) { s.bam[c] = 0; continue; }
      if (b > 0.4 && spring > 0.3) for (const d of [1, CELLS - 1]) { const m = (c + d) % CELLS; if (!s.bam[m] && s.lava[m] < 0.1 && rng.chance(0.06 * feed * (0.4 + s.floor[m]))) { s.bam[m] = 0.08; s.clan[m] = k.id; } }
    }
    for (const id in s.clans) {
      const k = s.clans[id]; k.n = n[id] ?? 0;
      if (!k.n) { delete s.clans[id]; continue; }
      if (!k.ends && s.t - k.born > k.span) {
        k.ends = s.t; say('bambooflower', { x: k.x, n: k.n });
        for (let i = 0; i < 1 + k.n / 14; i++) s.mast.push([Math.round(wrapX(k.x + rng.gauss() * (8 + k.n)) * 10) / 10, s.t + Math.round(YEAR * (1.2 + 2.5 * rng.next()))]);
      }
    }
    s.mast = s.mast.filter(([x, t]) => { if (t > s.t) return true; clone(x); return false; });
    if (rng.chance(0.004) && Object.keys(s.clans).length < 3) clone(rng.range(0, WORLD));
  }

  /* blight: each strain eats one leaf chemistry and drifts into the next */
  const host = F32(BINS);
  function blights() {
    if (off.blight) return;
    host.fill(0);
    let all = 70;            // a thin stand passes little on
    for (const p of s.plants) if (!p.dead) {
      const m = Math.sqrt(p.all) * p.leaf, b = Math.min(BINS - 1, p.g[CHEM] * BINS | 0);
      host[b] += m; host[(b + 1) % BINS] += 0.6 * m; host[(b + BINS - 1) % BINS] += 0.6 * m; host[(b + 2) % BINS] += 0.25 * m; host[(b + BINS - 2) % BINS] += 0.25 * m; all += Math.sqrt(p.all);
    }
    const damp = 0.75 + 0.5 * (s.falling === 1) + 0.3 * s.deep;
    let last = s.blight[BINS - 1]; const first = s.blight[0];
    for (let b = 0; b < BINS; b++) {
      const v = s.blight[b], nx = b === BINS - 1 ? first : s.blight[b + 1];
      let d = v * (K.spread * damp * host[b] / all * (1 - v) - 0.055) + 0.03 * (last + nx - 2 * v) + 0.0006;
      last = v;
      s.blight[b] = v + d;
      if (v < 0.35 && v + d >= 0.35) { say('blight', { strain: b }); }
    }
  }

  /* animals */
  function animals(ph, sun) {
    const day = 0.5 + 0.5 * sun;
    for (let c = 0; c < CELLS; c++) s.trod[c] *= 0.86;
    for (const d of s.deer) {
      const c = cellOf(d.x);
      const calm = !d.flee;
      if (calm) {
        const bite = Math.min(0.05, 0.13 * s.grass[c] * Math.min(1, 0.3 + 4 * s.grass[c]) + (off.browsing ? 0 : 0.11 * Math.min(1.5, s.low[c])));
        s.grass[c] = Math.max(0.02, s.grass[c] - 0.045 * s.grass[c]);
        d.e += bite * (s.snow > 0.3 ? 0.6 : 1); s.trod[c] += 1;
      } else d.flee--;
      d.e -= K.hunger + 0.005 * (1 - sun) + (calm ? 0 : 0.015);
      if (rng.chance(0.1) || gap(d.x, d.go) < 1) {
        let best = -1;
        for (let k = 0; k < 5; k++) {
          const x = wrapX(d.x + rng.gauss() * (calm ? 14 : 30)), q = cellOf(x);
          let v = s.grass[q] + 0.4 * Math.min(1.5, s.low[q]) * (off.browsing ? 0 : 1) - 0.25 * s.trod[q] + rng.next() * 0.3;
          for (const o of s.props) {
            const near = gap(o.x, x);
            if (o.k === 'lantern' && near < 13) v -= 3;
            if (o.k === 'shrine' && near < 14) v += 0.7;
          }
          for (const w of s.wolves) if (gap(w.x, x) < 18) v -= 1;
          if (s.burn[q] || s.lava[q] > 0.1 || sea(q)) v -= 2;
          if (v > best) { best = v; d.go = x; }
        }
      }
      const to = toward(d.x, d.go);
      const v = clamp(to * 0.3, -1, 1) * (calm ? 0.9 : 3.4) * (0.4 + day * 0.6);
      d.x = wrapX(d.x + v); d.v = v; d.age++; if (d.e > 3.4) d.e = 3.4;
      if (s.snow > 0.2 || rng.chance(0.02)) for (const o of s.props) if (o.k === 'shrine' && gap(o.x, d.x) < 10) s.soil[c] += 0.002;
    }
    for (let i = s.deer.length - 1; i >= 0; i--) {
      const d = s.deer[i];
      if (d.e < 0 || d.age > YEAR * 9 || d.gone) { spill(d.x, 0.06); s.deer.splice(i, 1); }
      else if (d.e > 2.6 && d.age > YEAR * 0.7 && ph > 0.05 && ph < 0.3 && rng.chance(K.fawns)) { d.e -= 1.3; s.deer.push(beast(d.x, 1.2)); if (rng.chance(0.0012)) { s.deer.at(-1).white = 1; say('whitestag', { x: d.x }); } }
    }
    const herd = s.deer.length / (s.deer.length + 5); // the last few are hard to find
    for (const w of s.wolves) {
      let prey = null, far = 40;
      for (const d of s.deer) { const q = gap(w.x, d.x); if (q < far) { far = q; prey = d; } }
      w.e -= 0.015;
      let v = 0;
      if (prey && w.e < 1.6) {
        v = Math.sign(toward(w.x, prey.x)) * Math.min(3, far) * (far < 14 ? 1 : 0.45);
        if (far < 12) prey.flee = Math.max(prey.flee, 5);
        if (far < 2.5 && rng.chance(0.24 * herd * (1 - 0.7 * s.nurse[cellOf(prey.x)]))) { prey.gone = 1; w.e += 0.55; s.toll.hunted = (s.toll.hunted ?? 0) + 1; say('hunt', { x: w.x }); }
      } else v = clamp(toward(w.x, w.go) * 0.2, -0.8, 0.8);
      if (rng.chance(0.03)) w.go = wrapX(w.x + rng.gauss() * 50);
      w.x = wrapX(w.x + v); w.v = v; w.age++;
    }
    for (let i = s.wolves.length - 1; i >= 0; i--) {
      const w = s.wolves[i];
      if (w.e < 0 || w.age > YEAR * 8 || (s.deer.length < 4 && rng.chance(0.05))) s.wolves.splice(i, 1);
      else if (w.e > 1.2 && w.age > YEAR * 0.7 && ph > 0.05 && ph < 0.2 && rng.chance(0.03 * Math.min(1, s.deer.length / 12))) { w.e -= 0.5; s.wolves.push(beast(w.x, 0.9)); }
    }
    // travellers from the next valley, sooner where grass stands uneaten
    let green = 0; for (let c = 0; c < CELLS; c++) green += s.grass[c];
    if (rng.chance(0.002 + (0.018 + 0.05 * green / CELLS) / (1 + s.deer.length ** 2))) s.deer.push(beast(rng.range(0, WORLD), 1.6));
    if (!off.wolves && rng.chance(0.00002 * s.deer.length ** 2)) {
      const x = rng.range(0, WORLD); s.wolves.push(beast(x, 1), beast(x + 3, 1));
      say('wolf'); tell('wolves', nearest(x));
    }
    if (off.wolves) s.wolves.length = 0;
  }
  const beast = (x, e) => ({ id: s.nextId++, x: wrapX(x), v: 0, e, age: 0, go: wrapX(x), flee: 0 });

  /* cranes choose the flattest high crown, and pick beetles off everything near it */
  const nested = (x) => { for (const c of s.cranes) if (c.home && gap(c.x, x) < 16) return true; return false; };
  function cranes() {
    for (let i = s.cranes.length - 1; i >= 0; i--) {
      const c = s.cranes[i];
      if (c.home) {
        const p = s.plants.find((q) => q.id === c.home);
        if (!p || p.dead || p.top < 9) { c.home = 0; say('nestlost', { x: c.x }); }
        else { c.x = p.x; s.soil[cellOf(p.x)] += 0.0004; }
      }
      if (!c.home && s.t % 20 === 0) {
        let best = null, bv = 9;
        for (const p of s.plants) {
          if (p.dead || p.top < 11) continue;
          const v = p.top + 6 * (1 - p.g[SHADE]) + 4 * p.g[ANGLE] - 8 * (p.g[TROP] < 0.3) - 0.1 * gap(p.x, c.x) - 8 * s.cranes.some((o) => o.home === p.id);
          if (v > bv) { bv = v; best = p; }
        }
        if (best) { c.home = best.id; c.x = best.x; say('nest', { x: c.x }); tell('crane', best); }
      }
      if (s.t - c.t > YEAR * 7) { s.cranes.splice(i, 1); say('cranesgone'); }
    }
  }

  /* the printmaker: notices a moment, and pulls a sheet if it is a new one and there is fresh paper */
  const WORTH = { giant: 14, newform: 16, survivor: 16, elder: 12, last: 14, graft: 18, sacred: 14, crane: 14, afar: 30 };
  const gapFor = (n) => Math.min(5400, 150 + 14 * n ** 1.35);
  // the lesser wonders wait their turn; the great ones are pulled whenever they come
  const waits = (k) => RARE[k] < 60 && s.clock - (s.at.rare ?? 0) < Math.min(DAY * 700, 1000 * 1.3 ** Object.keys(s.series).length);
  function tell(k, p, by = 0) {
    if (!p || !p.n || s.t < 0 || dozing) return false;
    const rare = Object.hasOwn(RARE, k), count = s.tally[k] ?? 0, key = `${k} ${formOf(p.g)} ${light4()}`;
    if (rare ? s.series[k] || waits(k) : !by && (s.seenKeys[key] || s.clock - s.lastPull < gapFor(Object.keys(s.seenKeys).length) || s.clock - (s.at[k] ?? -1e9) < Math.min(9000, 420 * 1.35 ** count))) return false;
    if (!rare) { s.at[k] = s.lastPull = s.clock; if (!by) s.seenKeys[key] = 1; }
    s.tally[k] = count + 1;
    const kind = s.kinds[p.kind];
    let near = null, nv = 0;
    for (const q of s.plants) if (q !== p && !q.dead && q.top > 7) { const d = gap(q.x, p.x), v = q.top / (d + 6) * (q.kind === p.kind ? 0.6 : 1); if (d > 4 && d < 34 && v > nv) { nv = v; near = q; } }
    const leaf = (q) => q.g.map((v) => A64[Math.round(v * 63)]).join('');
    const rec = {
      n: ++s.pulled, k, t: s.t, w: s.world, era: s.era, no: count + 1, form: kind?.form ?? formOf(p.g), mod: kind?.mod ?? 0, g: leaf(p), sk: sketch(p), top: Math.round(p.top), age: Math.round((s.t - p.born) / YEAR),
      sick: Math.round(p.sick * 9) / 10, ...(p.char ? { char: 1 } : {}), ...(p.rope ? { rope: 1 } : {}), snow: Math.round(s.snow * 10) / 10, sky: s.falling, wind: Math.round(s.wind * 100) / 100,
      ...(near ? { nb: [Math.round(toward(p.x, near.x)), leaf(near), sketch(near, 24)] } : {}),
    };
    if (rare) { s.series[k] = rec; s.at.rare = s.clock; } else { s.album.push(rec); if (s.album.length > PRINTS) giveAway(); }
    earn(rare ? RARE[k] : (WORTH[k] ?? 9) / (1 + 0.12 * count));
    say('print', { k, n: s.pulled, id: p.id, rare });
    return true;
  }
  const light4 = () => { const h = (s.t % DAY) / DAY; return s.falling ? (s.falling === 2 ? 'snow' : 'rain') : h < 0.12 || h > 0.95 ? 'dawn' : h < 0.5 ? 'day' : h < 0.66 ? 'dusk' : 'night'; };
  function giveAway() {
    const c = {};
    for (const a of s.album) c[a.k] = (c[a.k] ?? 0) + 1;
    const most = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    s.album.splice(s.album.findIndex((a) => a.k === most), 1);
  }

  /* things seldom seen, and the sheets that wait for them */
  function wonders(ph) {
    const hour = (s.t % DAY) / DAY, night = hour > 0.68 && hour < 0.93, clear = !s.falling, moon = moonOf(s.t), { sky } = s;
    if (sky.comet && s.t > sky.comet) delete sky.comet;
    if (!sky.comet && rng.chance(20 / (YEAR * 360))) { sky.comet = s.t + DAY * 2; say('comet'); }
    if (sky.bow && s.t > sky.bow) delete sky.bow;
    if (s.falling === 1 && s.wetFor <= 20 && s.wetFor > 0 && hour > 0.1 && hour < 0.56 && !sky.bow && rng.chance(0.25)) { sky.bow = s.t + Math.min(45, (0.6 - hour) * DAY); say('rainbow'); }
    if (sky.fox && s.t > sky.fox[1]) delete sky.fox;
    if (!sky.fox && ph > 0.76 && night && clear && moon < 0.3 && rng.chance(0.03)) { const p = living((q) => q.top > 15 && q.g[HOLD] <= 0.5)[0]; if (p) { sky.fox = [p.x, s.t + 24]; say('foxfire', { x: p.x }); tell('foxfire', p); } }
    const tall = living((p) => p.top > 14); if (!tall.length) return;
    const any = (f) => tall.find(f), by = (x, d) => tall.filter((p) => gap(p.x, x) < d)[0];
    if (sky.comet && night && clear) tell('comet', tall[0]);
    if (sky.bow && clear) tell('rainbow', tall[rng.int(Math.min(3, tall.length))]);
    if (s.snow > 0.25) { tell('snowbloom', any((p) => inBloom(p.g, ph) > 0.7)); if (s.falling === 2) { tell('willowsnow', any((p) => formOf(p.g) === 'yanagi' && p.top > 20)); const c = s.cranes.find((q) => q.home); if (c) tell('cranesnow', s.plants.find((p) => p.id === c.home)); } }
    if (night && clear && moon > 0.85) { tell('moonpine', any((p) => formOf(p.g) === 'matsu' && p.top > 24)); if (s.wolves.length && s.snow > 0.1) tell('wolfmoon', by(s.wolves[0].x, 14)); if (K.bamboo) tell('moonbamboo', any((p) => s.bam[cellOf(p.x)] > 0.5)); }
    if (night && clear && ph > 0.3 && ph < 0.46 && s.deep > 0.7) tell('fireflies', tall[rng.int(tall.length)]);
    if (night && s.fire > 6) { const c = s.burn.findIndex((b) => b > 0); if (c >= 0) tell('firenight', by(c * CW, 20)); }
    const stag = s.deer.find((d) => d.white); if (stag) tell('whitestag', by(stag.x, 9));
    if (s.t - tall.reduce((a, p) => Math.min(a, p.born), s.t) > YEAR * 26) tell('ancient', tall.reduce((a, b) => (b.born < a.born ? b : a)));
    if (tall[0].top > 47) tell('skyscraper', tall[0]);
    const roped = tall.filter((p) => p.rope); if (roped.length > 1 && roped.some((a) => roped.some((b) => a !== b && gap(a.x, b.x) < 9))) tell('wedded', roped[0]);
    if (new Set(tall.map((p) => formOf(p.g))).size >= 8) tell('allforms', tall[0]);
    if (s.galePeak > 1.1 && s.galeFor > 0) { const one = any((p) => gap(p.x, s.galeAt) < 12 && !tall.some((q) => q !== p && gap(q.x, p.x) < 14)); if (one) tell('alone', one); }
    if (K.salt) { tell('breakers', any((p) => cellOf(p.x) < SHORE[0] + 5 && p.top > 22)); }
    if (K.vent) { if (s.erupt && night) tell('firemountain', tall[0]); const c = s.plants.find((p) => !p.dead && p.top > 8 && s.soil[cellOf(p.x)] < 0.16); if (c) tell('firstgreen', c); }
    if (K.bamboo) { if (Object.values(s.clans).some((k) => k.ends && k.n > 6)) tell('bambooflower', tall[0]); tell('overbamboo', any((p) => p.top > 34 && s.bam[cellOf(p.x)] > 0.6)); }
  }
  const earn = (v) => { s.ink += v; s.renown += v; };
  const nearest = (x, min = 8) => { let b = null, d = 1e9; for (const p of s.plants) if (!p.dead && p.top >= min) { const q = gap(p.x, x); if (q < d) { d = q; b = p; } } return b; };
  const living = (test) => s.plants.filter((p) => !p.dead && test(p)).sort((a, b) => b.top - a.top);

  function census(ph) {
    for (const id in s.kinds) { s.kinds[id].n = 0; s.kinds[id].mass = 0; }
    for (const p of s.plants) if (!p.dead) { const k = s.kinds[p.kind]; k.n++; k.mass += p.all; }
    let showy = 0, all = 1, young = 0;
    for (const p of s.plants) if (!p.dead) { if (p.top < 7) young++; showy += p.all * p.g[BLOOM] ** 2; all += p.all; }
    s.showy = showy / all; s.nursery += (young - s.nursery) * 20 / YEAR;
    let top = 0;
    for (const id in s.kinds) {
      const k = s.kinds[id];
      k.peak = Math.max(k.peak, k.n);
      if (!k.n) { if (k.peak >= 5) say('extinct', { form: k.form, mod: k.mod }); delete s.kinds[id]; continue; }
      if (k.n === 1 && k.peak >= 6 && !k.last) { k.last = 1; const p = s.plants.find((q) => !q.dead && q.kind === +id); if (p.top > 5) tell('last', p); }
      if (k.n > 3) k.last = 0;
      if (!top || k.mass > s.kinds[top].mass) top = +id;
    }
    if (top && top !== s.topKind && (!s.kinds[s.topKind] || s.kinds[top].mass > 1.15 * s.kinds[s.topKind].mass)) {
      s.topKind = top;
      if (!s.kinds[top].crowned) { s.kinds[top].crowned = 1; say('newform', { kind: top }); tell('newform', living((p) => p.kind === top)[0]); }
    }
    const tall = living((p) => p.top > 10);
    if (!tall.length) return;
    if (tall[0].top > s.best.top + 1) { s.best.top = tall[0].top; say('giant', { top: tall[0].top }); tell('giant', tall[0]); }
    const old = tall.reduce((a, b) => (b.born < a.born ? b : a)), years = (s.t - old.born) / YEAR;
    if (years > s.best.age + 1.5) { s.best.age = years; say('elder', { years }); tell('elder', old); }
    if (s.snow > 0.35 && ph > 0.7) tell('snow', tall[rng.int(Math.min(4, tall.length))]);
    const bloom = tall.filter((p) => inBloom(p.g, ph) > 0.8);
    if (bloom.length) { if (!s.marks.bloomY || s.t - s.marks.bloomY > 100) { s.marks.bloomY = s.t; say('blossom', { n: bloom.length }); } tell('blossom', bloom[0]); }
    const red = tall.filter((p) => p.g[HOLD] <= 0.5 && ph > leafFall(p.g) - 0.03 && ph < leafFall(p.g) + 0.03);
    if (red.length) tell('redleaf', red[rng.int(red.length)]);
    if (s.falling === 1 && s.wetFor > 6) tell('rain', tall[rng.int(Math.min(6, tall.length))]);
    if (s.gale > 0.6) tell('gale', tall[rng.int(Math.min(6, tall.length))]);
    for (const p of s.plants) {
      if (p.dead) continue;
      if (p.stump && s.t - p.stump > 50 && p.all >= 7) { p.stump = 0; tell('resprout', p); }
      if (p.rope && s.t - p.born > YEAR * 10 && !p.told) { p.told = 1; tell('sacred', p); }
      if (p.graft && p.top > 11) { p.graft = 0; tell('graft', p); }
      if (p.afar && p.top > 13) { p.afar = 0; tell('afar', p); }
    }
    for (const p of tall.slice(0, 12)) { let k = 0; for (const d of s.deer) if (gap(d.x, p.x) < 9) k++; if (k >= 3) { tell('deer', p); break; } }
    const hour = (s.t % DAY) / DAY;
    if (hour > 0.8 && hour < 0.93 && !s.falling) {
      const o = s.props.find((q) => q.k === 'lantern');
      if (!o || !tell('lantern', nearest(o.x))) tell('moon', tall[rng.int(Math.min(5, tall.length))]);
    }
  }

  function tick() {
    s.t++; s.clock++;
    const ph = phase(), sun = 0.22 + 0.78 * Math.max(0, Math.sin(Math.PI * clamp((ph + 0.09) / 0.84, 0, 1)));
    weather(ph);
    ground(ph, sun);
    fires(ph);
    if (K.vent) vent();
    if (s.t % STAGGER === 0) { light(); blights(); if (K.bamboo) bamboo(ph); }
    const { plants } = s, turn = (s.t % STAGGER + STAGGER) % STAGGER;
    const n0 = plants.length;
    let lost = false;
    for (let i = 0; i < n0; i++) {
      const p = plants[i];
      if (p.id % STAGGER !== turn) continue;
      p.e = short(p.e); p.nut = short(p.nut); p.sick = short(p.sick); p.char = short(p.char); p.hurt = short(p.hurt); p.rot = short(p.rot);
      if (p.dead) {
        const age = s.t - p.died;
        if (!p.gone && !p.fall && age > 70 + (p.id % 50) + 60 * p.g[DENS]) { p.fall = p.id & 1 ? 1 : -1; p.fellAt = s.t; }
        if (p.fall && !off.decay) { const k = p.nut * 0.035; p.nut -= k; spill(p.x + p.fall * rng.next() * p.top * 0.8, k); }
        if (p.gone || (p.fall && s.t - p.fellAt > (p.top > 9 ? 240 : 90))) { spill(p.x, off.decay ? 0 : p.nut); p.gone = 1; lost = true; }
        continue;
      }
      grow(p, ph, sun);
      if (!p.dead && !off.wind && s.gale > 0.45) blow(p);
      if (!p.dead && s.falling === 2 && s.snow > 0.2 && p.top > 4) snowload(p);
      if (p.char > 0) p.char = Math.max(0, p.char - 0.006);
      if (p.dead) lost = true;
    }
    if (lost) s.plants = plants.filter((p) => !p.gone);
    animals(ph, sun);
    if (s.cranes.length) cranes();
    // a seed on the wind, from somewhere else
    if (s.t % STAGGER === 0) { bare = 0; for (let c = 0; c < CELLS; c++) bare += s.floor[c] / CELLS; }
    if (rng.chance(K.drift * (0.5 + 4 * bare * bare))) {
      const f = FOUNDERS[stranger()], x = rng.range(0, WORLD);
      if (s.floor[cellOf(x)] > 0.3 && s.lava[cellOf(x)] < 0.1 && !sea(cellOf(x)) && !crowd(x, 1.3)) sprout(f.map((v, i) => (i === CHEM ? milli(rng.next()) : milli(clamp(v + rng.gauss() * 0.08, 0, 1)))), x, 0, 1.5);
    }
    s.herd += (s.deer.length - s.herd) / YEAR;
    if (s.t % 20 === 0) { census(ph); if (s.t > 0) wonders(ph); }
    if (s.t % YEAR === 0) {
      let most = 0, all = 0; for (const id in s.kinds) { const m = s.kinds[id].mass; all += m; if (m > most) most = m; }
      const m = vitals(); for (const k in m) m[k] = Math.round(m[k] * 100) / 100;
      s.log.push({ ...m, share: Math.round(100 * most / (all || 1)) / 100, toll: s.toll }); if (s.log.length > 13) s.log.shift();
      s.toll = {};
    }
    if (s.t % 10 === 0) {
      for (const o of s.props) if (s.t - o.t > YEAR * 12) o.gone = 1;
      s.props = s.props.filter((o) => !o.gone);
      for (const k in s.wear) if ((s.wear[k] *= 0.989) < 0.02) delete s.wear[k];
      const m = vitals(); for (const k in s.year) s.year[k] += (m[k] - s.year[k]) * 10 / YEAR;
      if (s.t >= 0) { earn(10 * (0.02 + 0.011 * Math.min(9, m.even) * Math.min(1.5, m.height / 22))); }
    }
  }

  // birds carry in what the wood has least of
  function stranger() {
    const here = (i) => like(formOf(FOUNDERS[i]));
    let best = rng.pick(K.seeds), n = here(best);
    for (let k = 1; k < 3; k++) { const i = rng.pick(K.seeds), m = here(i); if (m < n) { best = i; n = m; } }
    return best;
  }

  function vitals() {
    let cover = 0, kinds = 0, mass = 0, soil = 0, litter = 0, sick = 0, n = 0, big = 0;
    for (let c = 0; c < CELLS; c++) { soil += s.soil[c]; litter += s.litter[c]; }
    const tops = [], m = {}, under = new Uint8Array(CELLS), shapes = new Set();
    for (const p of s.plants) if (!p.dead) { n++; sick += Math.min(1, p.sick); if (p.top > 12) big++; if (p.top >= 7) shapes.add(formOf(p.g)); if (p.top > 3) { tops.push(p.top); for (let x = p.lo - 1; x <= p.hi + 1; x += CW) under[cellOf(p.x + x)] = 1; } const w = Math.sqrt(p.all); m[p.kind] = (m[p.kind] ?? 0) + w; mass += w; }
    for (const k in m) { const q = m[k] / mass; kinds -= q * Math.log(q); }
    tops.sort((a, b) => b - a);
    for (let c = 0; c < CELLS; c++) cover += under[c] || s.bam[c] > 0.3;
    const h = Math.max(1, Math.min(10, tops.length));
    let height = 0;
    for (let i = 0; i < Math.min(10, tops.length); i++) height += tops[i];
    let held = 0; for (let c = 0; c < CELLS; c++) held += K.salt ? (sea(c) ? 0 : s.brine[c]) : K.vent ? s.soil[c] < 0.3 : s.bam[c] > 0.3;
    return { held: held / CELLS, kinds: Object.keys(m).length, even: mass ? Math.exp(kinds) : 0, deer: s.herd, nursery: s.nursery, forms: shapes.size, cover: cover / CELLS, canopy: big, height: height / h, litter: litter / CELLS, soil: soil / CELLS, blight: n ? sick / n : 0 };
  }

  /* hands */
  const price = (id) => Math.round(USE[id] * (1 + 0.5 * (s.wear[id] ?? 0)));
  const spot = (v, d = 0.5) => { const x = Number(v); return Number.isFinite(x) ? wrapX(clamp(x, -1e6, 1e6) * WORLD) : d * WORLD; };
  const find = (o, min) => (o.id !== undefined && s.plants.find((p) => p.id === o.id && !p.dead && p.top >= min)) || nearest(spot(o.x), min);
  const put = (k, x, most) => { const same = s.props.filter((o) => o.k === k); if (same.length >= most) same[0].gone = 1; s.props = s.props.filter((o) => !o.gone); s.props.push({ k, x, t: s.t }); say('placed', { k, x }); return true; };
  const HANDS = {
    sow(o) {
      const p = find(o, 2); if (!p) return false;
      const x = o.x2 === undefined ? p.x : spot(o.x2);
      for (let k = 0; k < 7; k++) seedFrom(p, x + rng.gauss() * 5);
      say('sown', { x }); return true;
    },
    rope(o) { const p = find(o, 6); if (!p || p.rope) return false; const r = s.plants.filter((q) => q.rope && !q.dead); if (r.length >= 3) r.sort((a, b) => a.rope - b.rope)[0].rope = 0; p.rope = s.t; say('roped', { id: p.id }); return true; },
    print(o) { const p = find(o, 3); return !!p && tell('yours', p, 1); },
    lantern: (o) => put('lantern', spot(o.x), 4),
    axe(o) {
      const p = find(o, 3); if (!p || p.rope) return false;
      const k = p.nut * 0.5; p.nut -= k;
      earn(Math.min(6, p.top * 0.18));
      kill(p, 'axe', (Number(o.x2) ? Math.sign(toward(p.x, spot(o.x2))) : 0) || (p.id & 1 ? 1 : -1));
      return true;
    },
    graft(o) {
      const a = find(o, 5), b = nearest(spot(o.x2, 0.1), 5); if (!a || !b || a === b) return false;
      let q = null;
      for (let k = 0; k < 14 && !q; k++) {
        const x = a.x + toward(a.x, b.x) * rng.next() + rng.gauss() * 6;
        if (s.floor[cellOf(x)] < 0.12 || crowd(x, 1.2)) continue;
        const g = a.g.map((v, i) => (rng.next() < 0.5 ? v : b.g[i]));
        q = sprout(g, x, a.kind, 4); q.graft = 1;
      }
      if (q) say('grafted', { id: q.id });
      return !!q;
    },
    burn(o) { const x = spot(o.x), ok = ignite(cellOf(x), s.falling === 0 && s.snow < 0.1 && s.wet[cellOf(x)] < 0.75); if (ok) say('fire', { x }); return ok; },
    shrine: (o) => put('shrine', spot(o.x), 2),
    crane(o) { if (s.cranes.length >= 3) return false; s.cranes.push({ id: s.nextId++, x: spot(o.x), home: 0, t: s.t }); say('cranes'); return true; },
    wolf(o) { if (s.wolves.length >= 6) return false; for (let k = 0; k < 2; k++) s.wolves.push(beast(spot(o.x), 1)); say('wolf'); return true; },
    era(o) {
      const all = Object.keys(ERAS), k = Object.hasOwn(ERAS, String(o.era)) ? String(o.era) : all[Math.floor((spot(o.x) / WORLD) * all.length) % all.length];
      if (k === s.era) return false;
      s.era = k; s.eraFrom = s.t; s.eraTill = s.t + YEAR * 15; say('era', { k, by: 1 }); return true;
    },
    rain() { if (s.wetFor > 5) return false; s.wetFor = 30; s.dryness -= 0.25; say('rainfall'); return true; },
  };

  function actions() {
    const out = ['sow', ...s.owned.filter((id) => id !== 'boat')].map((id) => ({ id, label: id, cost: price(id), ready: s.ink >= price(id) }));
    SEALS.filter((q) => !owns(q.id)).slice(0, 3).forEach((q) => out.push({ id: `carve:${q.id}`, label: `carve ${q.id}`, cost: q.cost, ready: s.ink >= q.cost }));
    return out;
  }
  function act(id, o) {
    const a = actions().find((q) => q.id === id);
    if (!a || !a.ready) return false;
    o = o && typeof o === 'object' ? o : {};
    if (id.startsWith('carve:')) { s.owned.push(id.slice(6)); say('carved', { id: id.slice(6) }); }
    else { if (!HANDS[id](o)) return false; s.wear[id] = (s.wear[id] ?? 0) + 1; }
    s.ink -= a.cost; s.renown += a.cost * 0.8;
    return true;
  }

  function shock(k) {
    if (k === 'typhoon') { s.galePeak = 1.7; s.galeFor = 26; s.wetFor = 26; for (const p of s.plants) if (!p.dead && p.top > 4 && rng.chance(0.97)) kill(p, 'storm', s.wind >= 0 ? 1 : -1); say('storm', { force: 2 }); }
    if (k === 'greatfire') { s.wet.fill(0.05); s.wetFor = 0; s.snow = 0; s.falling = 0; for (let c = 0; c < CELLS; c++) { s.litter[c] += 0.5; ignite(c, true); } say('fire', { x: 0 }); }
    if (k === 'pestilence') { s.blight.fill(0.9); for (const p of s.plants) if (!p.dead) { p.sick += 0.72 + 0.5 * rng.next(); if (p.sick >= 1) kill(p, 'blight'); } say('blight', { strain: 0 }); }
    const m = vitals(); for (const q in s.year) s.year[q] = m[q]; // the averages start again
  }

  // The wood is planted in five waves, so that it opens with old, middling and young trees.
  function populate() {
    const N = 90, order = Array.from({ length: N }, (_, i) => i).sort((a, b) => (a * 37) % N - (b * 37) % N);
    FOUNDERS.forEach((g, i) => { s.kinds[s.nextKind] = { id: s.nextKind++, g, from: 0, born: 0, n: 1, mass: 0, peak: 0, form: formOf(g), mod: rng.int(1000), crowned: 1 }; });
    for (let i = 0; i < 6; i++) s.deer.push(beast(rng.range(0, WORLD), 1.8));
    s.wolves.push(beast(40, 1.2));
    const start = s.t = -YEAR * 9;
    for (let k = 0; s.t < 6; ) {
      while (k < N && s.t >= start + Math.floor(k / 18) * YEAR * 1.8) {
        const j = K.seeds[k % K.seeds.length], x = ((order[k] + rng.range(0.1, 0.9)) / N) * WORLD;
        const f = FOUNDERS[j].map((v, q) => (q === CHEM ? v : milli(clamp(v + rng.gauss() * 0.04, 0, 1))));
        if (!crowd(x, 1) && !sea(cellOf(x))) sprout(f, x, j + 1, 5);
        k++;
      }
      if (s.t === start) { light(); if (K.bamboo) for (let i = 0; i < 5; i++) clone(rng.range(0, WORLD), 9 + 5 * i); }
      tick();
    }
    events = []; s.clock = 0; s.lastPull = -999; s.at = {};
  }

  /* leaving and arriving */
  // The seed that travels: from the roped trees, or from the tallest if none is roped.
  function pouch() {
    const roped = s.plants.filter((p) => p.rope && !p.dead).sort((a, b) => a.rope - b.rope).slice(0, 3);
    return (roped.length ? roped : living((p) => p.top > 6).slice(0, 1)).map((p) => ({ g: p.g.slice(), form: formOf(p.g), mod: s.kinds[p.kind]?.mod ?? 0 }));
  }
  function arrive(seeds, first) {
    for (const q of seeds) {
      const spots = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !sea(c) && s.lava[c] < 0.1 && !s.bam[c]).sort((a, b) => s.floor[b] - s.floor[a]).slice(0, 40);
      let kind = 0;
      for (let k = 0; k < 6 && spots.length; k++) {
        const x = (spots.splice(rng.int(spots.length), 1)[0] + rng.next()) * CW; if (crowd(x, 1)) continue;
        const p = sprout(q.g.slice(), x, kind, 5); p.afar = 1;
        if (!kind) { kind = p.kind; Object.assign(s.kinds[kind], { mod: q.mod, afar: 1, crowned: 0 }); }
      }
    }
    say('arrive', { world: s.world, first, seeds: seeds.length });
  }
  let dozing = false;
  function doze(n) { dozing = true; for (let i = 0; i < n; i++) tick(); dozing = false; events = []; }

  // What is happening to one tree, for whoever asks.
  function ask(id) {
    const p = s.plants.find((q) => q.id === id); if (!p) return null;
    let light = 0, n = 0; for (let i = 0; i < p.n; i++) if (!p.kids[i]) { light += p.vig[i]; n++; }
    const c = cellOf(p.x), g = p.g, k = s.kinds[p.kind], kin = s.plants.filter((q) => q !== p && !q.dead && q.kind === p.kind && gap(q.x, p.x) < 11).length;
    return {
      dead: p.dead, how: Object.keys(DEATHS).find((h) => DEATHS[h] === p.dead), fallen: !!p.fall, years: ((p.dead ? p.died : s.t) - p.born) / YEAR, top: p.top, shape: shapeOf(g), kind: k ?? null, kin,
      light: n ? light / n : 0, need: wantsLight(g) * 2, store: clamp(p.e / (p.all * (2 + 2 * g[SPROUT]) + 2), 0, 1), sick: p.sick, blight: s.blight[Math.min(BINS - 1, g[CHEM] * BINS | 0)], soil: s.soil[c], wet: s.wet[c],
      footing: clamp((3 + 9 * g[ROOT] + 11 * g[DENS]) * (0.8 + 0.12 * Math.sqrt(p.all)) / (0.9 * Math.max(6, p.top)), 0, 1.5) / 1.5, bark: clamp((0.08 + (0.2 + 2.3 * g[BARK]) * (p.n ? p.rad[0] : 0)) / 0.8, 0, 1), fuel: clamp(fuel(c), 0, 1),
      rope: p.rope, char: p.char > 0.1, hurt: p.hurt > 0.1, low: p.top < REACH + 1, hungry: p.e < 0, evergreen: g[HOLD] > 0.5, from: k?.from && s.kinds[k.from] ? s.kinds[k.from] : null,
    };
  }

  const sim = {
    state: s,                    // for the view, which only reads
    rng, pouch, arrive, doze, tick,
    metrics: () => ({ ...vitals(), ...s.year }),
    drainEvents() { const e = events; events = []; return e; },
    actions, act, shock, ask,
    progress: () => ({ score: s.renown, unlocks: s.owned.slice(), collection: s.pulled }),
    pack(whole = false) {
      const o = { ...s, rng: rng.state() };
      if (!whole) { for (const k of LEDGER) delete o[k]; o.left = s.clock; }
      for (const k of Object.keys(FIELDS)) o[k] = pack(s[k]);
      o.plants = s.plants.map((p) => {
        const rest = { n: p.n, g: pack(Uint16Array.from(p.g, (v) => Math.round(v * 1e3))) };
        for (const k of TRAITS) if (p[k]) rest[k] = p[k];
        rest.nodes = KEEP.map((k) => stow(k, p[k], p.n)).join();
        return rest;
      });
      return o;
    },
  };
  return { sim, populate };
}

export const DAY = 130;

export const bots = {
  // Carves whatever it can, then tends: sows the rare into gaps, ropes the tall, crosses the unlike.
  greedy(sim, rng) {
    const all = sim.actions(), next = all.find((a) => a.id.startsWith('carve:'));
    if (next) { if (next.ready) return sim.act(next.id); if (next.cost > 60 && rng.next() > 0.02) return; }
    const use = all.filter((a) => a.ready && !a.id.startsWith('carve:') && a.id !== 'axe');
    if (!use.length || rng.next() > 0.12) return;
    sim.act(rng.pick(use).id, { x: rng.next(), y: 0.5, x2: rng.next(), y2: 0 });
  },
  griefer(sim, rng) {
    const all = sim.actions();
    const next = all.find((a) => a.id.startsWith('carve:'));
    if (next?.ready) sim.act(next.id);
    for (const id of ['axe', 'burn', 'wolf', 'shrine', 'sow', 'rain']) if (all.some((a) => a.id === id && a.ready)) sim.act(id, { x: id === 'sow' ? 0.3 : rng.next(), y: 0.5, x2: rng.next(), y2: 0 });
  },
};
