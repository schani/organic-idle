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

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrapX = (x) => ((x % WORLD) + WORLD) % WORLD;
export const gap = (a, b) => { const d = Math.abs(a - b) % WORLD; return d > WORLD / 2 ? WORLD - d : d; };
export const toward = (a, b) => { let d = (b - a) % WORLD; if (d > WORLD / 2) d -= WORLD; if (d < -WORLD / 2) d += WORLD; return d; };
const cellOf = (x) => Math.floor(wrapX(x) / CW) % CELLS;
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
export const wantsLight = (g) => 0.05 + 0.15 * (1 - g[SHADE]);

export const meta = {
  id: 'hanga', title: 'Hanga', tagline: 'A forest that evolves, printed fresh each moment.',
  ticksPerSecond: 1, warmup: 5400, botEvery: 5, offlineCap: 8 * 3600, cycle: YEAR,
  vitals: {
    cover: { lo: 0.02, hi: 1, desc: 'share of the ground under a crown' },
    canopy: { lo: 0, hi: 80, desc: 'trees taller than twelve shaku' },
    kinds: { lo: 1, hi: 30, desc: 'effective number of kinds' },
    litter: { lo: 0.05, hi: 1.2, desc: 'fallen leaves and wood per pace' },
    soil: { lo: 0.3, hi: 2, desc: 'richness of the soil' },
    deer: { lo: 0, hi: 60, desc: 'deer' },
    blight: { lo: 0, hi: 0.8, desc: 'mean sickness of the trees' },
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
];
const USE = { sow: 3, rope: 8, print: 12, lantern: 14, axe: 6, graft: 16, burn: 12, shrine: 30, crane: 40, wolf: 45, rain: 40 };

// The lie of the land, -1 (hollow: damp and rich) to 1 (knoll: dry and thin).
export function rise(land, x) {
  const a = (x / WORLD) * Math.PI * 2;
  return 0.5 * Math.sin(a * 2 + land[0]) + 0.33 * Math.sin(a * 3 + land[1]) + 0.25 * Math.sin(a * 5 + land[2]) + 0.08 * Math.sin(a * 11 + land[3]);
}

/* ---------- packing ---------- */

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64 = new Uint8Array(128);
for (let i = 0; i < 64; i++) B64[A64.charCodeAt(i)] = i;
function pack(arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const v = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += A64[v >> 18] + A64[(v >> 12) & 63] + A64[(v >> 6) & 63] + A64[v & 63];
  }
  return s;
}
function unpack(str, arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  for (let i = 0, j = 0; i < str.length; i += 4) {
    const v = (B64[str.charCodeAt(i)] << 18) | (B64[str.charCodeAt(i + 1)] << 12) | (B64[str.charCodeAt(i + 2)] << 6) | B64[str.charCodeAt(i + 3)];
    if (j < b.length) b[j++] = v >> 16;
    if (j < b.length) b[j++] = v >> 8;
    if (j < b.length) b[j++] = v;
  }
  return arr;
}

// A tree small enough to keep in an album, five characters a joint: parent, angle, length, girth.
export function sketch(p, most = 44) {
  const at = [], pick = Array.from({ length: p.n }, (_, i) => i);
  // the thinnest twigs are left out; a joint is never kept without what carries it
  if (p.n > most) { pick.sort((a, b) => p.tips[b] - p.tips[a] || a - b).splice(most); pick.sort((a, b) => a - b); }
  pick.forEach((i, k) => (at[i] = k));
  let s = '';
  for (const i of pick) {
    const a = Math.round((clamp(p.ang[i], -4, 4) + 4) * 500);
    s += A64[p.par[i] < 0 ? 0 : at[p.par[i]] + 1] + A64[a >> 6] + A64[a & 63] + A64[clamp(Math.round(p.len[i] * 16), 0, 63)] + A64[clamp(Math.round(p.rad[i] * 40), 0, 63)];
  }
  return s;
}
export function unsketch(str, x = 0) {
  const n = str.length / 5, p = blank(Math.max(1, n));
  p.n = n; p.x = x;
  const at = (i) => B64[str.charCodeAt(i)];
  for (let i = 0; i < n; i++) {
    const o = i * 5, q = at(o) - 1;
    p.par[i] = q; p.ord[i] = q < 0 ? 0 : 1;
    p.ang[i] = ((at(o + 1) << 6) | at(o + 2)) / 500 - 4;
    p.len[i] = at(o + 3) / 16; p.rad[i] = at(o + 4) / 40;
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

function addNode(p, parent, ang, len, ord, vig) {
  if (!room(p)) return -1;
  const i = p.n++;
  p.par[i] = parent; p.ang[i] = fine(ang); p.len[i] = fine(len); p.ord[i] = ord; p.age[i] = 0; p.vig[i] = fine(vig); p.rad[i] = fine(0.06);
  return i;
}

const TRAITS = ['id', 'x', 'kind', 'e', 'nut', 'born', 'leaf', 'sick', 'dead', 'died', 'fall', 'fellAt', 'char', 'rope', 'graft', 'rot', 'hurt', 'stump', 'tested', 'told', 'gone'];   // whatever is zero is left out of a save
const NONE = Object.fromEntries(TRAITS.map((k) => [k, 0]));
const gone = new Uint8Array(CAP), slot = new Int16Array(CAP);
// Drops every flagged node with all it carries; returns the share lost.
function shed(p) {
  const n0 = p.n;
  let m = 0;
  for (let i = 0; i < n0; i++) {
    const q = p.par[i];
    if (q >= 0 && gone[q]) gone[i] = 1;
    if (gone[i]) continue;
    slot[i] = m;
    if (m !== i) for (const k of KEEP) p[k][m] = p[k][i];
    p.par[m] = q < 0 ? -1 : slot[q];
    m++;
  }
  p.n = m;
  gone.fill(0, 0, n0);
  pose(p);
  return n0 ? 1 - m / n0 : 0;
}

/* ---------- the world ---------- */

const F32 = (n, v = 0) => new Float32Array(n).fill(v);
const FIELDS = { soil: CELLS, litter: CELLS, wet: CELLS, grass: CELLS, burn: CELLS, scorch: CELLS, trod: CELLS, low: CELLS, nurse: CELLS, floor: CELLS, blight: BINS, lit: ROWS * CELLS };
const PRINTS = 53;               // sheets in the album, as on the Tōkaidō; beyond this the commonest is given away

export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed);
  const s = {
    t: 0, ablate, nextId: 1, nextKind: 1,
    dryness: 0, deep: 0.6, wind: 0, gale: 0, galeFor: 0, galePeak: 0, wetFor: 0, snow: 0, falling: 0, showy: 0.3, fire: 0,
    plants: [], deer: [], wolves: [], props: [], cranes: [], kinds: {},
    ink: 0, renown: 0, owned: [], album: [], pulled: 0, tally: {}, lastPull: -999, best: { top: 16, age: 9 }, topKind: 0, marks: {}, wear: {}, toll: {}, log: [],
  };
  for (const [k, n] of Object.entries(FIELDS)) s[k] = F32(n, { soil: 1.4, litter: 0.5, wet: 0.5, grass: 0.4, lit: 1, blight: 0.02, floor: 1 }[k] ?? 0);
  s.land = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  s.rng = rng.state();
  const w = world(s);
  w.populate();
  return w.sim;
}

export function loadSim(str) {
  const s = JSON.parse(str);
  for (const [k, n] of Object.entries(FIELDS)) s[k] = unpack(s[k], F32(n));
  s.plants = s.plants.map(({ nodes, n, ...p }) => {
    const q = Object.assign(blank(Math.max(16, n > 80 ? CAP : n * 2)), NONE, p, { n, g: Array.from(unpack(p.g, new Uint16Array(NG)), (v) => v / 1e3) });
    for (const k of KEEP) unstow(k, nodes[k], q[k], n);
    pose(q);
    return q;
  });
  return world(s).sim;
}

function world(s) {
  const rng = makeRng(s.rng);
  const off = Object.fromEntries(s.ablate.map((k) => [k, true]));
  const den = F32(ROWS * CELLS);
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
      for (let i = 0; i < p.n; i++) {
        const a = LEAFY[p.up[i]];
        if (!a) continue;
        const c = cellOf(p.x + p.px[i]), y = p.py[i], r = Math.min(ROWS - 1, y / 2 | 0);
        den[r * CELLS + c] += a * size;
        if (y < REACH) s.low[c] += a * on * taste;
      }
    }
    for (let c = 0; c < CELLS; c++) s.low[c] *= 1 - 0.8 * s.nurse[c];
    if (off.shade) { s.lit.fill(1); s.floor.fill(1); return; }
    const T = tmp; T.fill(1);
    for (let r = ROWS - 1; r >= 0; r--) {
      let left = T[CELLS - 1]; const first = T[0];
      for (let c = 0; c < CELLS; c++) {
        const here = T[c], right = c === CELLS - 1 ? first : T[c + 1];
        const into = 0.5 * here + 0.25 * (left + right);
        left = here;
        const d = den[r * CELLS + c];
        s.lit[r * CELLS + c] = d ? into * Math.exp(-0.3 * d) : into;
        T[c] = d ? into * Math.exp(-0.6 * d) : into;
      }
    }
    s.floor.set(T);
  }
  const tmp = F32(CELLS);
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

  function seedFrom(p, x, tries = 1) {
    const c = cellOf(x), g = p.g, big = g[SEED];
    const need = 0.46 - 0.22 * big - 0.14 * g[SHADE];
    if (!off.blight) for (const q of s.plants) if (q.kind === p.kind && !q.dead && q.top > 5 && gap(q.x, x) < 11 && rng.chance(0.55)) return null;
    const ok = s.floor[c] * (1 - 0.35 * s.grass[c] * (1 - big) * (1 - s.nurse[c])) > need * rng.range(0.7, 1.3) && s.litter[c] < 1 + 1.2 * big + rng.next() && !s.burn[c] && !crowd(x, 1.3);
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
    p.leaf = on; p.hurt = Math.max(0, p.hurt - 0.04);
    const water = Math.min(1, 0.25 + s.wet[c] + 0.7 * g[ROOT] * s.deep);
    const size = 0.8 + 0.35 * g[LEAF];
    const L = CELLS - 1;
    let inc = 0, wood = 0;
    const n = p.n;
    for (let i = 0; i < n; i++) {
      let cx = ((p.x + px[i]) / CW) | 0;
      if (cx < 0) cx += CELLS; else if (cx > L) cx -= CELLS;
      if (cx < 0 || cx > L) cx = cellOf(p.x + px[i]);
      const y = py[i], row = y > 38 ? ROWS - 1 : y < 0 ? 0 : (y / 2) | 0;
      const q = s.lit[row * CELLS + cx];
      vig[i] = fine(vig[i] + 0.2 * (q - vig[i]));
      if (age[i] < 60000) age[i]++;
      const a = LEAFY[up[i]];
      // hanging leaves turn away from the light
      if (a) inc += (par[i] >= 0 && py[i] < py[par[i]] ? 0.7 * a : a) * (amax * q / (q + ks) * sun - resp);
      wood += tips[i] * len[i];
      const r = 0.075 * Math.sqrt(tips[i]) * (1.15 - 0.3 * g[DENS]);
      if (r > rad[i]) rad[i] = fine(Math.min(rad[i] + 0.03, r));
    }
    const tax = 1 - 0.1 * g[ROOT] - 0.06 * g[BARK] - 0.14 * g[TANNIN] - 0.28 * g[SPROUT] - (g[HOLD] > 0.5 ? 0.1 + 0.2 * (g[HOLD] - 0.5) : 0);
    p.e += inc * on * size * tax * Math.pow(water, 0.6 + 0.8 * g[LEAF]) * (1 - 0.8 * p.sick) - 0.0072 * wood;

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
      p.sick += 0.21 * b * (0.4 + 0.9 * rng.next()) * (0.6 + 0.6 * s.wet[c]) * (1.1 - 0.3 * g[TANNIN]) - 0.016 * (p.rope ? 2 : 1) - (nested(p.x) ? 0.02 : 0);
      if (p.sick < 0) p.sick = 0;
      if (p.sick >= 1) return kill(p, 'blight');
    }

    // browsing, and shaded tips dying back
    let cut = 0;
    const floor = wantsLight(g), bite = off.browsing ? 0 : 1 - Math.exp(-1.2 * s.trod[c] * (1 - 0.8 * s.nurse[c]) * (1 - 0.85 * g[TANNIN]));
    // when snow hides the grass, deer strip bark
    if (bite && s.snow > 0.3 && p.top > REACH && p.top < 15 && rng.chance(0.08 * bite * (1 - g[BARK]))) return kill(p, 'eaten');
    let worst = -1, low = 9;
    for (let i = 0; i < n; i++) {
      if (kids[i]) continue;
      if (py[i] < REACH && bite && rng.next() < bite) { gone[i] = 1; cut++; continue; }
      if (vig[i] < floor && age[i] > 9 && on > 0.5) { gone[i] = 1; cut++; continue; }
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
    if (years > 6 && rng.chance(0.00012 * (years - 6) ** 1.6 * (2 - 1.8 * g[DENS]) * (p.rope ? 0.35 : 1))) return kill(p, 'age');

    if (ph > 0.03 && ph < 0.48 && on > 0.3) extend(p, c);
    else if (ph > 0.4 && ph < 0.62 && p.all > 5 && p.e > p.all * 0.35) fruit(p);
  }

  function extend(p, c) {
    const g = p.g, cost = (0.9 + 0.5 * g[DENS] + 0.2 * g[BARK]) * (0.7 + 0.6 * g[INTER]);
    const feed = s.soil[c] / (s.soil[c] + 0.15 + 0.5 * g[LEAF] + (g[HOLD] > 0.5 ? 0 : 0.15));
    let tries = Math.min(3, p.e * 0.4 * feed / cost);
    tries = (tries | 0) + (rng.next() < tries % 1 ? 1 : 0);
    while (tries-- > 0) {
      const { n, par, ord, age, ang, vig, py, px, kids, up } = p;
      let best = -1, all = 0, side = 0;
      const api = g[APICAL], tall = p.top / (19 + 22 * api);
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

  const DEATHS = { blight: 1, eaten: 2, shade: 3, hunger: 4, age: 5, fire: 6, storm: 7, axe: 8, snow: 9 };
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
  function weather(ph) {
    s.dryness += -s.dryness * 0.0035 + rng.gauss() * 0.035;
    s.wind += (0.12 * Math.sin(s.t / 47) - s.wind) * 0.05 + rng.gauss() * 0.08;
    const wetSeason = 1 + 1.1 * bump(ph, 0.24, 0.34, 0.03) + 0.5 * bump(ph, 0.46, 0.6, 0.04) + 0.5 * bump(ph, 0.76, 1, 0.03) - 0.4 * bump(ph, 0.34, 0.46, 0.03);
    if (s.wetFor > 0) s.wetFor--;
    else if (rng.chance(0.013 * wetSeason * Math.exp(-1.1 * s.dryness))) s.wetFor = 8 + rng.int(22);
    const cold = ph > 0.75 || ph < 0.015;
    s.falling = s.wetFor > 0 ? (cold ? 2 : 1) : 0;
    if (s.falling === 2) { if (s.snow < 0.05) say('firstsnow'); s.snow = Math.min(1.5, s.snow + 0.045); }
    else if (s.snow > 0) s.snow = Math.max(0, s.snow - (cold ? 0.002 : 0.05));
    s.deep += ((s.falling === 1 ? 1.6 : s.falling === 2 ? 0.8 : 0) - s.deep) * 0.004;
    if (s.galeFor > 0) {
      s.galeFor--;
      s.gale = s.galePeak * Math.sin(Math.PI * (1 - s.galeFor / 26));
      s.wind += (Math.sign(s.wind || 1) * s.gale - s.wind) * 0.2;
    } else {
      s.gale = 0;
      if (rng.chance(0.009 + 0.03 * bump(ph, 0.42, 0.62, 0.05))) gale(0.6 + 0.72 * rng.next() ** 2.4);
    }
    // a cold snap after the early leaves are out
    if (ph > 0.05 && ph < 0.14 && s.falling === 0 && rng.chance(0.012)) {
      say('frost');
      for (const p of s.plants) if (!p.dead && p.leaf > 0.3 && p.g[HOLD] <= 0.5) { p.hurt = 0.7 * p.leaf; p.e *= 0.7; }
    }
  }
  function gale(peak) {
    s.galePeak = Math.min(1.7, peak); s.galeFor = 26; s.galeAt = rng.range(0, WORLD); s.galeWide = 20 + 30 * rng.next();
    if (rng.chance(0.3)) s.wind = -s.wind;
    if (s.galePeak > 0.8) { say('storm', { force: s.galePeak }); s.wetFor = Math.max(s.wetFor, 22); }
  }

  function blow(p) {
    const g = p.g, dir = s.wind >= 0 ? 1 : -1;
    const up = litAt(p.x, p.top), open = 0.45 + 0.55 * up;
    const sway = g[TROP] < 0.35 ? 0.75 : 1;
    const path = Math.exp(-((gap(p.x, s.galeAt) / s.galeWide) ** 2));
    const drag = 1.4 * s.gale * s.gale * (0.2 + 0.8 * path) * open * sway * p.top * (0.35 + 0.65 * p.leaf) * (0.8 + 0.4 * g[LEAF]) * (1.1 - 0.5 * g[APICAL]);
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
    const warm = 0.3 + 0.7 * sun, rot = off.decay ? 0 : 0.0042;
    for (let c = 0; c < CELLS; c++) {
      let w = s.wet[c];
      const k = site[c];
      w += rain * (1 - 0.45 * k) * (1 - w) - evap * (1 + 0.8 * k) * (0.35 + 0.65 * s.floor[c]) * w;
      s.wet[c] = w;
      const d = s.litter[c] * rot * (0.35 + 0.9 * w) * warm;
      s.litter[c] -= d; s.soil[c] += d;
      const out = 0.0006 * s.soil[c] * s.soil[c] * (0.3 + w) * (1 + 0.7 * k);
      s.soil[c] += 0.00042 * (1 - 0.6 * k) - out;
      const green = s.floor[c] * s.soil[c] / (s.soil[c] + 0.4) * (0.4 + 0.6 * w);
      s.grass[c] += 0.07 * sun * (s.grass[c] + 0.03) * (green - s.grass[c]) - 0.0012 * s.grass[c];
      if (s.scorch[c] > 0) s.scorch[c] = Math.max(0, s.scorch[c] - 0.006);
    }
    // soil creeps between neighbours
    if (s.t % 7 === 0) for (let c = 0; c < CELLS; c++) { const n = (c + 1) % CELLS, m = 0.03 * (s.soil[c] - s.soil[n]); s.soil[c] -= m; s.soil[n] += m; }
  }

  /* fire */
  const fuel = (c) => 0.75 * s.litter[c] + 0.55 * s.grass[c];
  const dry = (c) => clamp(1.15 - 1.35 * s.wet[c], 0, 1) * (s.snow > 0.05 || s.falling ? 0 : 1);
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
    const guard = 0.08 + (0.2 + 2.3 * g[BARK]) * r;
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
        if (s.burn[n] <= 0 && rng.chance(0.5 * clamp(fuel(n) * dry(n) * 2.2, 0, 1) * (1 + 0.7 * d * clamp(s.wind, -1, 1)))) ignite(n);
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
    if (!off.fire && rng.chance(0.045 * (0.15 + bump(ph, 0.2, 0.75, 0.08)))) {
      const c = rng.int(CELLS);
      if (ignite(c)) say('fire', { x: (c + 0.5) * CW });
    }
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
      let d = v * (0.84 * damp * host[b] / all * (1 - v) - 0.055) + 0.03 * (last + nx - 2 * v) + 0.0006;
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
        const bite = Math.min(0.05, 0.12 * s.grass[c] + (off.browsing ? 0 : 0.07 * Math.min(1.5, s.low[c])));
        s.grass[c] = Math.max(0.02, s.grass[c] - 0.045 * s.grass[c]);
        d.e += bite * (s.snow > 0.3 ? 0.6 : 1); s.trod[c] += 1;
      } else d.flee--;
      d.e -= 0.0125 + 0.005 * (1 - sun) + (calm ? 0 : 0.015);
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
          if (s.burn[q]) v -= 2;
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
      else if (d.e > 2.6 && d.age > YEAR * 0.7 && ph > 0.05 && ph < 0.3 && rng.chance(0.035)) { d.e -= 1.3; s.deer.push(beast(d.x, 1.2)); }
    }
    for (const w of s.wolves) {
      let prey = null, far = 40;
      for (const d of s.deer) { const q = gap(w.x, d.x); if (q < far) { far = q; prey = d; } }
      w.e -= 0.015;
      let v = 0;
      if (prey && w.e < 1.6) {
        v = Math.sign(toward(w.x, prey.x)) * Math.min(3, far) * (far < 14 ? 1 : 0.45);
        if (far < 12) prey.flee = Math.max(prey.flee, 5);
        if (far < 2.5 && rng.chance(0.2)) { prey.gone = 1; w.e += 0.55; s.toll.hunted = (s.toll.hunted ?? 0) + 1; say('hunt', { x: w.x }); }
      } else v = clamp(toward(w.x, w.go) * 0.2, -0.8, 0.8);
      if (rng.chance(0.03)) w.go = wrapX(w.x + rng.gauss() * 50);
      w.x = wrapX(w.x + v); w.v = v; w.age++;
    }
    for (let i = s.wolves.length - 1; i >= 0; i--) {
      const w = s.wolves[i];
      if (w.e < 0 || w.age > YEAR * 8) s.wolves.splice(i, 1);
      else if (w.e > 1.2 && w.age > YEAR * 0.7 && ph > 0.05 && ph < 0.2 && rng.chance(0.03 * Math.min(1, s.deer.length / 12))) { w.e -= 0.5; s.wolves.push(beast(w.x, 0.9)); }
    }
    // travellers from the next valley
    if (rng.chance(0.003)) s.deer.push(beast(rng.range(0, WORLD), 1.6));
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

  /* the printmaker: notices a moment, and pulls a sheet if there is fresh paper */
  const WORTH = { giant: 14, newform: 16, survivor: 16, elder: 12, last: 14, graft: 18, sacred: 14, crane: 14 };
  function tell(k, p, by = 0) {
    if (!p || !p.n || s.t < 0) return false;
    const count = s.tally[k] ?? 0;
    if (!by) {
      const rest = Math.min(9000, 420 * 1.35 ** count);
      if (s.t - s.lastPull < 60 || s.t - (s.marks['at-' + k] ?? -1e9) < rest) return false;
    }
    s.marks['at-' + k] = s.t; s.lastPull = s.t; s.tally[k] = count + 1;
    const kind = s.kinds[p.kind];
    let near = null, nv = 0;
    for (const q of s.plants) if (q !== p && !q.dead && q.top > 7) { const d = gap(q.x, p.x), v = q.top / (d + 6) * (q.kind === p.kind ? 0.6 : 1); if (d > 4 && d < 34 && v > nv) { nv = v; near = q; } }
    const leaf = (q) => q.g.map((v) => A64[Math.round(v * 63)]).join('');
    s.album.push({
      n: ++s.pulled, k, t: s.t, no: count + 1, form: kind?.form ?? formOf(p.g), mod: kind?.mod ?? 0, g: leaf(p), sk: sketch(p), top: Math.round(p.top), age: Math.round((s.t - p.born) / YEAR),
      sick: Math.round(p.sick * 9) / 10, ...(p.char ? { char: 1 } : {}), ...(p.rope ? { rope: 1 } : {}), snow: Math.round(s.snow * 10) / 10, sky: s.falling, wind: Math.round(s.wind * 100) / 100,
      ...(near ? { nb: [Math.round(toward(p.x, near.x)), leaf(near), sketch(near, 24)] } : {}),
    });
    if (s.album.length > PRINTS) giveAway();
    earn((WORTH[k] ?? 9) / (1 + 0.12 * count));
    say('print', { k, n: s.pulled, id: p.id });
    return true;
  }
  function giveAway() {
    const c = {};
    for (const a of s.album) c[a.k] = (c[a.k] ?? 0) + 1;
    const most = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    s.album.splice(s.album.findIndex((a) => a.k === most), 1);
  }
  const earn = (v) => { s.ink += v; s.renown += v; };
  const nearest = (x, min = 8) => { let b = null, d = 1e9; for (const p of s.plants) if (!p.dead && p.top >= min) { const q = gap(p.x, x); if (q < d) { d = q; b = p; } } return b; };
  const living = (test) => s.plants.filter((p) => !p.dead && test(p)).sort((a, b) => b.top - a.top);

  function census(ph) {
    for (const id in s.kinds) { s.kinds[id].n = 0; s.kinds[id].mass = 0; }
    for (const p of s.plants) if (!p.dead) { const k = s.kinds[p.kind]; k.n++; k.mass += p.all; }
    let showy = 0, all = 1;
    for (const p of s.plants) if (!p.dead) { showy += p.all * p.g[BLOOM] ** 2; all += p.all; }
    s.showy = showy / all;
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
    }
    for (const p of tall.slice(0, 12)) { let k = 0; for (const d of s.deer) if (gap(d.x, p.x) < 9) k++; if (k >= 3) { tell('deer', p); break; } }
    const hour = (s.t % DAY) / DAY;
    if (hour > 0.8 && hour < 0.93 && !s.falling) {
      const o = s.props.find((q) => q.k === 'lantern');
      if (!o || !tell('lantern', nearest(o.x))) tell('moon', tall[rng.int(Math.min(5, tall.length))]);
    }
  }

  function tick() {
    s.t++;
    const ph = phase(), sun = 0.22 + 0.78 * Math.max(0, Math.sin(Math.PI * clamp((ph + 0.09) / 0.84, 0, 1)));
    weather(ph);
    ground(ph, sun);
    fires(ph);
    if (s.t % STAGGER === 0) { light(); blights(); }
    const { plants } = s, turn = (s.t % STAGGER + STAGGER) % STAGGER;
    const n0 = plants.length;
    let lost = false;
    for (let i = 0; i < n0; i++) {
      const p = plants[i];
      if (p.id % STAGGER !== turn) continue;
      if (p.dead) {
        const age = s.t - p.died;
        if (!p.gone && !p.fall && age > 70 + (p.id % 50) + 60 * p.g[DENS]) { p.fall = p.id & 1 ? 1 : -1; p.fellAt = s.t; }
        if (p.fall && !off.decay) { const k = p.nut * 0.035; p.nut -= k; spill(p.x + p.fall * rng.next() * p.top * 0.8, k); }
        if (p.gone || (p.fall && s.t - p.fellAt > 260)) { spill(p.x, off.decay ? 0 : p.nut); p.gone = 1; lost = true; }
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
    if (rng.chance(0.015)) {
      const f = FOUNDERS[rng.int(FOUNDERS.length)], x = rng.range(0, WORLD);
      if (s.floor[cellOf(x)] > 0.3 && !crowd(x, 1.3)) sprout(f.map((v, i) => (i === CHEM ? milli(rng.next()) : milli(clamp(v + rng.gauss() * 0.08, 0, 1)))), x, 0, 1.5);
    }
    if (s.t % 20 === 0) census(ph);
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
      if (s.t >= 0) { const m = vitals(); earn(10 * (0.02 + 0.011 * Math.min(8, m.kinds) * Math.min(1.5, m.height / 20))); }
    }
  }

  function vitals() {
    let cover = 0, kinds = 0, mass = 0, soil = 0, litter = 0, sick = 0, n = 0, big = 0;
    for (let c = 0; c < CELLS; c++) { soil += s.soil[c]; litter += s.litter[c]; }
    const tops = [], m = {}, under = new Uint8Array(CELLS);
    for (const p of s.plants) if (!p.dead) { n++; sick += Math.min(1, p.sick); if (p.top > 12) big++; if (p.top > 3) { tops.push(p.top); for (let x = p.lo - 1; x <= p.hi + 1; x += CW) under[cellOf(p.x + x)] = 1; } const w = Math.sqrt(p.all); m[p.kind] = (m[p.kind] ?? 0) + w; mass += w; }
    for (const k in m) { const q = m[k] / mass; kinds -= q * Math.log(q); }
    tops.sort((a, b) => b - a);
    for (const u of under) cover += u;
    const h = Math.max(1, Math.min(10, tops.length));
    let height = 0;
    for (let i = 0; i < Math.min(10, tops.length); i++) height += tops[i];
    return { cover: cover / CELLS, canopy: big, height: height / h, kinds: mass ? Math.exp(kinds) : 0, litter: litter / CELLS, soil: soil / CELLS, deer: s.deer.length, blight: n ? sick / n : 0 };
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
    rain() { if (s.wetFor > 5) return false; s.wetFor = 30; s.dryness -= 0.25; say('rainfall'); return true; },
  };

  function actions() {
    const out = ['sow', ...s.owned].map((id) => ({ id, label: id, cost: price(id), ready: s.ink >= price(id) }));
    SEALS.filter((q) => !owns(q.id)).slice(0, 3).forEach((q) => out.push({ id: `carve:${q.id}`, label: `carve ${q.id}`, cost: q.cost, ready: s.ink >= q.cost }));
    return out;
  }
  function act(id, o) {
    const a = actions().find((q) => q.id === id);
    if (!a || !a.ready) return false;
    o = o && typeof o === 'object' ? o : {};
    if (id.startsWith('carve:')) { s.owned.push(id.slice(6)); say('carved', { id: id.slice(6) }); }
    else { if (!HANDS[id](o)) return false; s.wear[id] = (s.wear[id] ?? 0) + 1; }
    s.ink -= a.cost; s.renown += a.cost * 0.5;
    return true;
  }

  function shock(k) {
    if (k === 'typhoon') { s.galePeak = 1.7; s.galeFor = 26; s.wetFor = 26; for (const p of s.plants) if (!p.dead && p.top > 5 && rng.chance(0.88)) kill(p, 'storm', s.wind >= 0 ? 1 : -1); say('storm', { force: 2 }); }
    if (k === 'greatfire') { s.wet.fill(0.05); s.wetFor = 0; s.snow = 0; s.falling = 0; for (let c = 0; c < CELLS; c++) { s.litter[c] += 0.5; ignite(c, true); } say('fire', { x: 0 }); }
    if (k === 'pestilence') { s.blight.fill(0.9); for (const p of s.plants) if (!p.dead) p.sick = Math.min(0.95, p.sick + 0.6 * rng.next()); say('blight', { strain: 0 }); }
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
        const j = k % FOUNDERS.length, x = ((order[k] + rng.range(0.1, 0.9)) / N) * WORLD;
        const f = FOUNDERS[j].map((v, q) => (q === CHEM ? v : milli(clamp(v + rng.gauss() * 0.04, 0, 1))));
        if (!crowd(x, 1)) sprout(f, x, j + 1, 5);
        k++;
      }
      if (s.t === start) light();
      tick();
    }
    events = [];
  }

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
    tick,
    metrics: vitals,
    drainEvents() { const e = events; events = []; return e; },
    actions, act, shock, ask,
    progress: () => ({ score: s.renown, unlocks: s.owned.slice(), collection: s.pulled }),
    save() {
      const o = { ...s, rng: rng.state() };
      for (const k of Object.keys(FIELDS)) o[k] = pack(s[k]);
      o.plants = s.plants.map((p) => {
        const rest = { n: p.n, g: pack(Uint16Array.from(p.g, (v) => Math.round(v * 1e3))) };
        for (const k of TRAITS) if (p[k]) rest[k] = p[k];
        rest.nodes = Object.fromEntries(KEEP.map((k) => [k, stow(k, p[k], p.n)]));
        return rest;
      });
      return JSON.stringify(o);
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
