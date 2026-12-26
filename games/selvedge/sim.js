import { makeRng } from '../../shared/rng.js';
import { Cloth, W, LONGEST, FORMS } from './cloth.js';
import { DYESETS, EYE, gene, set, palette, encode, decode, found, breed, mend, BAND } from './motif.js';
import { why, strength as weigh, lean, runs, reach } from './rules.js';

export const ROW_TICKS = 2;
/** Rows between the colour going onto the warp and the shuttle reaching it, on bound silk. */
export const BOUND = 56;
export const meta = {
  id: 'selvedge', title: 'Selvedge', tagline: 'A loom that never stops. The cloth is the history of a war between patterns.',
  ticksPerSecond: 2, warmup: 1800, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    houses: { lo: 2, hi: 24, desc: 'houses that held ground in the last 120 rows' },
    reign: { lo: 0.09, hi: 0.93, desc: 'share of the widest of them' },
    kinds: { lo: 1.1, hi: 10, desc: 'different shapes in the last 360 rows' },
    contrast: { lo: 0.06, hi: 1, desc: 'how sharply neighbours differ' },
    seams: { lo: 0.012, hi: 0.3, desc: 'share of the cloth that is border' },
    dye: { lo: 0.48, hi: 0.9, desc: 'mean strength of the vats' },
    moths: { lo: 0.03, hi: 0.95, desc: 'moths in the wool' },
    tension: { lo: 0.08, hi: 0.97, desc: 'pull on the warp' },
  },
  forces: {
    boredom: 'long rule, and too much of one shape, tires the weaver',
    scarcity: 'vats drain with use and refill as slowly as the plants grow',
    mutation: 'a tired weaver tries something new inside old cloth',
    tension: 'wide territories pull the warp until a thread snaps',
    contrast: 'grounds that are too alike do not hold a border',
    moths: 'moths eat pale wool and weaken what they hole',
    mordant: 'alum in the bath keeps moths off, and dyeing uses it up',
    guards: 'old borders grow guard stripes and harden',
  },
  shocks: { swarm: 'moths pour in through the window', drought: 'the dye garden withers', slash: 'someone cuts half the warp' },
  worlds: {
    ikat: {
      title: 'The bound warp', desc: 'Silk, dyed before it is woven. Each colour runs over the last, and what you do shows up a minute later.',
      vitals: { houses: { lo: 2, hi: 28, desc: 'houses that held ground in the last 120 rows' } },
    },
    round: {
      title: 'In the round', desc: 'A tube on a ring of needles. No edges, two yarns to a row, and everything leans.',
      vitals: { houses: { lo: 2, hi: 28, desc: 'houses that held ground in the last 120 rows' } },
    },
  },
};

export const UNLOCKS = [
  ['shears', 'Shears', 8], ['book', 'Sample book', 60], ['lavender', 'Lavender', 160], ['green', 'Green vat', 420], ['mirror', 'Second weaver', 1000],
  ['caravan', 'Caravan', 2200], ['comb', 'Beating comb', 4200], ['iron', 'Iron black', 7500], ['silk', 'Silk', 12000], ['great', 'Great knot', 20000],
];
export const HOOKS = 15, NAILS = 6, BOOK = 6, FARE = 3000, PACK = 3;
const SHORTEST = 60; // rows of field before a piece may be cut
const VIEW = 12, BIN = 30, NEAR = 4; // the last VIEW * BIN rows are remembered for the vitals, NEAR of them closely
const clampIndex = (v, n) => Math.min(n - 1, Math.max(0, Math.floor((Number(v) || 0) * n)));
const mod = (a, n) => ((a % n) + n) % n;

/** What belongs to one loom and stays there when the player moves on. */
const LOOM = ['world', 'row0', 'dyes', 'plants', 'moths', 'alum', 'tension', 'twist', 'houses', 'swarming', 'story', 'caravan', 'nextCaravan', 'herbs', 'plucked', 'combed', 'byHand', 'shed', 'due', 'tired', 'itch', 'limit', 'pact', 'past', 'view', 'yarn', 'stock'];
const bareLoom = (world) => ({
  world, dyes: [1, 0.8, 0.75, 0.7, 0.8, 0.8, 0.8, 0.8], plants: [1, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7], moths: 0.12, alum: 0.6, tension: 0.2, twist: 0,
  houses: [], swarming: false, story: null, caravan: null, nextCaravan: 0, herbs: [], plucked: -99, combed: -99, byHand: false, shed: [], due: [], tired: new Array(10).fill(0.3), itch: 0, limit: 1, pact: null, past: [], view: [], yarn: [0, 0], stock: [],
});
const story = () => ({ births: 0, heals: 0, crowns: 0, snaps: 0, longest: 0, reigns: [] });

export function createSim({ seed = 1, ablate = [], world = 'home' } = {}) {
  const at = FORMS[world] ? world : 'home', rng = makeRng(seed);
  const s = {
    v: 2, t: 0, row: 0, ablate, open: [0, 1, 2, 3, 4], nextId: 1, silver: 0, worth: 0, owned: [], nails: 0, wall: [], book: [], cuts: 0, notable: 0,
    road: [], sold: [], looms: {}, been: [at], ...bareLoom(at),
  };
  const sim = wrap(s, null, rng);
  sim.setUp(at, []);
  sim.drainEvents();
  s.t = 0;
  return sim;
}

/** The wall is saved as a table, its keys written once. */
const table = (l) => { const keys = [...new Set(l.flatMap(Object.keys))]; return { keys, rows: l.map((o) => keys.map((k) => o[k])) }; };
const listed = ({ keys, rows }) => rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]]).filter(([, v]) => v !== null)));

export function loadSim(str) {
  const { cloth: c, fronts, rng, ...s } = JSON.parse(str);
  if (s.wall?.rows) s.wall = listed(s.wall);
  if (s.v !== 2) {
    const sim = createSim({ seed: s.t | 0 }), keep = sim.state;
    for (const k of ['worth', 'owned', 'nails', 'book', 'cuts', 'open']) if (s[k]) keep[k] = s[k];
    keep.silver = (s.silver ?? 0) + (s.wall ?? []).reduce((a, p) => a + p.value, 0);
    return sim;
  }
  return wrap(s, revive(c, fronts), makeRng(rng));
}
function revive(c, fronts) {
  const cloth = Cloth.load(c);
  cloth.fronts.forEach((q, i) => Object.assign(q, fronts[i]));
  return cloth;
}

function wrap(s, cloth, rng) {
  const off = new Set(s.ablate);
  let events = [], quiet = false;
  const say = (type, more) => { if (events.length < 400 && !quiet) events.push({ type, row: s.row, ...more }); };
  const house = (m) => s.houses.find((h) => h.m === m);
  const has = (u) => s.owned.includes(u);
  const home = () => s.world === 'home', slides = () => s.world !== 'home';
  const eye = () => EYE[s.world].contrast;
  const N = () => cloth.field;

  // ----- the row as it stands -----
  const edges = (i) => {
    const f = cloth.fronts, n = f.length;
    if (cloth.ring) return n ? [i ? f[i - 1].x : f[n - 1].x - N(), f[i].x] : [0, N()];
    return [i ? f[i - 1].x : 0, i < n ? f[i].x : N()];
  };
  const sides = (i) => [i, cloth.ring ? (i + 1) % cloth.seats.length : i + 1]; // the seats left and right of border i
  const widths = () => {
    for (const h of s.houses) h.w = 0;
    cloth.seats.forEach((q, i) => { const [a, b] = edges(i), h = house(q.m); if (h) h.w += Math.max(0, b - a); });
    for (const h of s.houses) h.w /= N();
  };
  const widest = () => s.houses.reduce((m, h) => ((h.w ?? 0) > (m.w ?? 0) ? h : m), s.houses[0]);
  const ground = (h) => cloth.motifs[h.m].pal[0], kindOf = (h) => gene(cloth.motifs[h.m].g, 'kind');
  const ink = (h) => {
    const p = cloth.motifs[h.m].pal, w = [0.4, 0.15, 0.2, 0.15, 0.1];
    let v = 0;
    for (let i = 0; i < 5; i++) v += w[i] * Math.min(1, s.dyes[p[i]]);
    return v;
  };
  const standout = (h) => { const f = ground(h), c = eye(); let v = 0; for (const o of s.houses) v += o.w * c[f][ground(o)]; return v; };
  const allied = (h) => !!s.pact && s.pact.of.includes(h.m);
  const know = { get s() { return s; }, off, motif: (h) => cloth.motifs[h.m], ink, standout, pact: allied, silk: (h) => (cloth.silk >> h.m) & 1 };
  const strength = (h) => weigh(s.world, h, know);

  const guardColours = (a, b) => {
    const fa = cloth.motifs[a].pal[0], fb = cloth.motifs[b].pal[0], c = eye(), { lum } = EYE[s.world];
    const pick = (f) => s.open.reduce((m, d) => (f(d) > f(m) ? d : m), s.open[0]);
    const o = pick((d) => Math.min(c[d][fa], c[d][fb]) + (lum[d] < 0.3 ? 0.15 : 0));
    const p = pick((d) => (d === o ? -1 : c[d][o] + (lum[d] > 0.6 ? 0.15 : 0) - 0.6 * (d === fa || d === fb)));
    const q = pick((d) => (d === o || d === p ? -1 : Math.min(c[d][p], c[d][o]) - 0.6 * (d === fa || d === fb)));
    return o | (p << 3) | (q << 6);
  };
  /** A motif with no room to repeat loses its shape. */
  const cramped = (i) => { const [a, b] = edges(i), m = cloth.motifs[cloth.seats[i].m]; return 0.35 * Math.max(0, 1 - (b - a) / Math.min(home() ? 60 : 36, m.tile.w)); };

  // ----- borders -----
  const seated = (q) => s.row - q.born;
  const budding = (i) => { const f = cloth.fronts, q = f[i] ?? f[i - 1], p = f[i ? i - 1 : f.length - 1] ?? q; return Math.min(q.xs.length, p.xs.length) < 8; };
  function steer(i) {
    const q = cloth.fronts[i], [l, r] = sides(i), L = house(cloth.seats[l].m), R = house(cloth.seats[r].m);
    if (q.law.T && cloth.clock + 6 < q.law.at + q.law.T) { q.until = cloth.clock + 6; return; } // a medallion keeps its outline
    const d = strength(L) - strength(R) - cramped(l) + cramped(r), age = seated(q);
    if (slides()) {
      const code = Math.round(32 + 12 * lean[s.world](d, ground(L), ground(R), s));
      if (!(Math.abs(code - q.code) < 4)) { cloth.do(15, i, code); q.code = code; }
      q.until = cloth.clock + 6;
    } else {
      const hold = 0.05 + (off.has('guards') ? 0 : 0.11 * (q.gw - 1));
      const like = eye()[ground(L)][ground(R)], truce = allied(L) && allied(R);
      const m = truce ? -1 : Math.abs(d) - hold + (off.has('contrast') ? 0 : 2.4 * Math.max(0, 0.36 - like)); // like grounds blur, and the stronger runs over the weaker
      const speed = m < 0 ? 0 : m < 0.1 ? 4 : m < 0.24 ? 3 : m < 0.45 ? 2 : 1, dir = speed ? (d > 0 ? 1 : -1) : 0, habit = Math.max(1, gene(cloth.motifs[(d > 0 ? L : R).m].g, 'habit') - 1);
      if (dir !== q.law.dir || (speed && speed !== q.law.every) || q.law.T) cloth.do(1, i, dir + 1, speed, habit);
      q.until = cloth.clock + (speed ? 24 : 16);
    }
    if (!off.has('guards')) {
      const slim = Math.min(...[l, r].map((k) => { const [a, b] = edges(k); return b - a; })), moving = slides() ? 2 : [4, 1, 2, 2, 3][q.law.every] ?? 4;
      const gw = Math.min(4, Math.max(1, Math.floor(slim / 8)), moving, 1 + Math.floor(age / 26));
      if (gw !== q.gw) { cloth.do(4, i, q.gw + Math.sign(gw - q.gw), q.style); if (q.gw === 4) say('border', { x: q.x, age }); }
    }
    s.story.longest = Math.max(s.story.longest, age);
  }
  const greet = (q, run) => { q.born = s.row; q.until = cloth.clock + run; };

  function settle(m, fields) {
    const h = { m, b: off.has('boredom') ? 0 : -0.45, fad: rng.range(0.008, 0.017), wear: 0, born: s.row, peak: 0, w: 0, ...fields };
    s.houses.push(h); s.story.births++;
    return h;
  }
  function open(i, x, g, par, gen, big = 0) {
    const host = cloth.seats[i].m, m = cloth.addMotif(g, par, gen, s.nextId++, big), t = cloth.motifs[m].tile, old = house(host);
    if (old.b > 0) old.b *= 0.2; // variety refreshes the weaver, so the host may close over it again
    cloth.do(2, i, x, m, Math.round(t.h / 2), guardColours(host, m), gene(cloth.motifs[m].g, 'guard'));
    const run = slides() ? 8 : 12 + gene(cloth.motifs[m].g, 'hard');
    greet(cloth.fronts[i], run); greet(cloth.fronts[i + 1], run);
    settle(m); say('birth', { m, x });
    return m;
  }
  /** The house that holds the field sets a medallion in the middle of it. */
  function crown(i) {
    const [a, b] = edges(i), host = cloth.seats[i].m, p = cloth.motifs[host], A = Math.min(Math.floor((b - a) / 2) - 14, 34 + rng.int(34)), T = Math.min(LONGEST - cloth.rows - 20, Math.round(A * rng.range(1.7, 2.3)));
    if (A < 24 || T < 44) return false;
    const m = cloth.addMotif(child(p.g, p.g, 1, p.pal[0]), host, Math.min(999, p.gen + 1), s.nextId++, 1), x = (a + b) >> 1;
    cloth.do(12, i, m, 0, guardColours(host, m), x, (T << 2) | rng.int(4), A);
    greet(cloth.fronts[i], T); greet(cloth.fronts[i + 1], T);
    house(host).b *= 0.4;
    settle(m, { b: -0.3, fad: 0.005, crown: true }); say('crown', { m, x, by: host });
    return true;
  }
  function marry(i, g, par, gen) {
    const m = cloth.addMotif(g, par, gen, s.nextId++), [l, r] = sides(i);
    cloth.do(11, i, m, Math.round(cloth.motifs[m].tile.h / 2), guardColours(cloth.seats[l].m, m), guardColours(m, cloth.seats[r].m), gene(cloth.motifs[m].g, 'guard'));
    greet(cloth.fronts[i], slides() ? 8 : 18); greet(cloth.fronts[i + 1], slides() ? 8 : 18);
    settle(m); say('marriage', { m, x: cloth.fronts[i].x });
  }
  /** A house comes in from the selvedge and drives for the middle. */
  function invade(g, par, gen, side) {
    const at = side ? cloth.seats.length - 1 : 0, foe = cloth.seats[at].m, m = cloth.addMotif(g, par, gen, s.nextId++), t = cloth.motifs[m].tile;
    cloth.do(13, side, m, Math.round(t.h / 2), Math.round(t.w / 2), guardColours(foe, m));
    greet(side ? cloth.fronts.at(-1) : cloth.fronts[0], 34);
    settle(m, { b: off.has('boredom') ? 0 : -0.8, fad: 0.007 });
    return m;
  }
  function close(i) {
    const m = cloth.seats[i].m, n = cloth.seats.length, inner = cloth.ring ? n > 2 : i > 0 && i < n - 1;
    const L = cloth.seats[mod(i - 1, n)].m, R = cloth.seats[(i + 1) % n].m, heal = cloth.ring ? L === R : inner && L === R;
    cloth.do(3, i, heal ? 1 : 0, inner && !heal ? guardColours(L, R) : 0, inner ? gene(cloth.motifs[L].g, 'guard') : 0);
    for (const q of cloth.fronts) if (q.born === undefined) greet(q, slides() ? 6 : 12);
    if (cloth.seats.some((q) => q.m === m)) return;
    const h = house(m);
    s.houses = s.houses.filter((o) => o !== h);
    if (heal) { s.story.heals++; if (h.crown) s.story.crowns++; }
    if (h.peak > 0.4 && !h.crown) { s.past.push({ g: encode(cloth.motifs[m].g), gen: cloth.motifs[m].gen, id: cloth.motifs[m].id, at: s.row }); if (s.past.length > 8) s.past.shift(); }
    if (s.pact?.of.includes(m) || s.pact?.foe === m) part();
    say(heal ? 'medallion' : 'death', { m, age: s.row - h.born, by: L, crown: !!h.crown });
  }
  /** Knot nearest x that lies on a motif column of the seat, with room on both sides. */
  const column = (i, x, room = 14) => {
    const [a, b] = edges(i), q = cloth.seats[i], half = cloth.motifs[q.m].tile.w / 2;
    let c = Math.round(q.ax + Math.round((x - q.ax) / half) * half);
    if (c < a + room || c > b - room) c = Math.round(x);
    return Math.min(b - room, Math.max(a + room, c));
  };

  // ----- where new motifs come from -----
  const fresh = () => { const l = s.open.filter((d) => s.dyes[d] > 0.35); return l.length > 3 ? l : s.open; };
  /** A child of two motifs. The weaver goes for shapes that have not been seen for a while. */
  function child(a, b, boldness, under) {
    let g = null;
    const c = eye(), dyes = fresh();
    for (let k = 0; k < 8; k++) {
      g = breed(a, b, rng, dyes, boldness);
      const kind = gene(g, 'kind');
      if (!off.has('boredom') && rng.chance(0.2 + 1.1 * s.tired[kind])) {
        const w = s.tired.map((v) => Math.max(0.03, 1.05 - v) ** 4); let r = rng.next() * w.reduce((p, v) => p + v, 0), i = 0;
        while (i < 9 && (r -= w[i]) > 0) i++;
        set(g, 'kind', i); mend(g, dyes, rng);
      }
      if (under === undefined) break;
      if (s.world === 'ikat') {
        const over = dyes.filter((d) => runs(d, under) > 0);
        if (over.length) { set(g, 'f', over.reduce((m, d) => (s.dyes[d] * rng.range(0.6, 1.4) > s.dyes[m] ? d : m), over[0])); mend(g, dyes, rng); }
        break;
      }
      if (off.has('contrast') || c[gene(g, 'f')][under] > 0.36) break;
    }
    return g;
  }
  const narrow = () => (home() ? 34 : 26);
  function mutate(i, x, boldness = 1, cap = 40) {
    const [a, b] = edges(i);
    if (b - a < narrow() || cloth.motifs.length > cap) return false;
    const q = cloth.seats[i], p = cloth.motifs[q.m], other = cloth.motifs[rng.pick(cloth.seats).m];
    open(i, column(i, x, narrow() / 2 - 3), child(p.g, other.g, boldness, p.pal[0]), q.m, Math.min(999, p.gen + 1));
    return true;
  }
  /** How much the grounds on the loom differ from their neighbours, now. */
  const sharpness = () => { const c = eye(), f = cloth.fronts; return f.length ? f.reduce((a, _, i) => { const [l, r] = sides(i); return a + c[cloth.motifs[cloth.seats[l].m].pal[0]][cloth.motifs[cloth.seats[r].m].pal[0]]; }, 0) / f.length : 0; };
  const PLENTY = 56;
  /** The itch for something new builds with every row, faster under one wide house. */
  function sow() {
    if (off.has('mutation') || cloth.motifs.length > PLENTY || cloth.endAt) return;
    let i = 0, best = 0;
    cloth.seats.forEach((_, k) => { const [a, b] = edges(k); if (b - a > best) { i = k; best = b - a; } });
    const w = best / N(), h = house(cloth.seats[i].m);
    s.itch += (s.world === 'ikat' ? 0.012 : 0.003) + 0.004 * w + (off.has('boredom') ? 0 : 0.03 * Math.max(0, Math.min(1.2, h.b)) * w) + (off.has('contrast') ? 0 : 0.08 * Math.max(0, 0.45 - sharpness()));
    if (s.itch < s.limit || best < narrow() + 8) return;
    s.itch = 0; s.limit = rng.range(0.6, 1.4);
    const [a, b] = edges(i), mid = (a + b) / 2, roll = rng.next();
    if (home() && w > 0.48 && !h.crown && roll < 0.42 && crown(i)) return;
    if (roll < 0.62 && revive_(i, mid)) return;
    if (roll > 0.8) {
      const j = cloth.fronts.findIndex((q, k) => { const [l, r] = sides(k), [c] = edges(l), [, e] = edges(r); return q.gw >= 3 && !q.law.T && q.x - c > 24 && e - q.x > 24; });
      if (j >= 0) { const [l, r] = sides(j).map((k) => cloth.motifs[cloth.seats[k].m]); marry(j, child(l.g, r.g, 0), cloth.seats[sides(j)[0]].m, Math.max(l.gen, r.gen) + 1); return; }
    }
    mutate(i, mid + (rng.chance(0.7) ? 0 : rng.range(-0.28, 0.28) * (b - a)), 1, PLENTY);
  }
  /** Someone at the loom remembers a house that once ruled. */
  function revive_(i, x) {
    const k = s.past.findIndex((p) => s.row - p.at > 240 && s.tired[gene(decode(p.g), 'kind')] < 0.55 && (slides() || eye()[gene(decode(p.g), 'f')][cloth.motifs[cloth.seats[i].m].pal[0]] > 0.36));
    if (k < 0) return false;
    const [p] = s.past.splice(k, 1), m = open(i, column(i, x), mend(decode(p.g), s.open, rng), -1, p.gen);
    cloth.motifs[m].id = p.id; house(m).fad = 0.006;
    say('revival', { m });
    return true;
  }
  /** Patterns that were sold are copied elsewhere, and come back changed. Now and then a stranger comes too. */
  function road() {
    if (cloth.endAt || cloth.motifs.length > PLENTY) return;
    const i = s.road.findIndex((p) => s.row >= p.at), from = i >= 0 ? s.road[i] : null;
    if (!from && !rng.chance(1 / 1400)) return;
    if (from) s.road.splice(i, 1);
    const kin = s.stock.length && rng.chance(0.5) ? decode(rng.pick(s.stock)) : null;
    const was = from ? decode(from.g) : kin, g = was ? child(was, was, 2) : found(rng, fresh());
    if (from) { set(g, 'hard', Math.min(9, gene(g, 'hard') + 2)); if (gene(g, 'kind') !== gene(was, 'kind')) set(g, 'centre', gene(was, 'centre')); mend(g, s.open, rng); }
    let m;
    if (!cloth.ring && cloth.clock > 12) m = invade(g, -1, from ? from.gen + 2 : 0, rng.int(2));
    else { const k = widestSeat(), [a, b] = edges(k); if (b - a < 50) return; m = open(k, column(k, (a + b) / 2), g, -1, from ? from.gen + 2 : 0); house(m).b = -0.8; }
    say(from ? 'return' : 'traveller', { m, was: from?.g });
  }
  const widestSeat = () => { let i = 0, best = -1; cloth.seats.forEach((_, k) => { const [a, b] = edges(k); if (b - a > best) { i = k; best = b - a; } }); return i; };

  /** Against a house that holds half the loom, the next two stand together. */
  function parley() {
    const list = s.houses.filter((h) => h.w > 0.03 && !h.crown).sort((a, b) => b.w - a.w), top = list[0];
    if (s.pact) { const foe = house(s.pact.foe); if (!foe || foe.w < 0.34) part(); return; }
    if (list.length >= 3 && top.w > 0.53) { s.pact = { of: [list[1].m, list[2].m], foe: top.m, since: s.row }; say('pact', { a: list[1].m, b: list[2].m, m: top.m }); }
  }
  function part() { const p = s.pact; s.pact = null; if (s.row - p.since > 20) say('parting', { a: p.of[0], b: p.of[1] }); }

  // ----- the workshop -----
  /** Shares of each colour in the newest row. */
  function used() {
    const use = new Array(8).fill(0), o = (cloth.rows - 1) * W, n = cloth.ring ? cloth.field : W, HALF = { 8: [1, 3], 9: [1, 2], 10: [2, 3], 11: [0, 1], 12: [0, 2], 13: [0, 3], 14: [1, 2], 15: [0, 5] };
    for (let x = 0; x < n; x += 2) {
      const c = cloth.cells[o + x] & 127, v = c & 15;
      if (c >= 32 && c < 64) continue;
      if (v < 8) use[v] += 2 / n; else for (const d of HALF[v]) use[d] += 1 / n;
    }
    return use;
  }
  function dyeing() {
    const use = used();
    if (has('green')) { use[2] += use[5] * 0.5; use[3] += use[5] * 0.5; }
    let pale = 0, dyed = 0;
    for (const d of s.open) {
      if (d) {
        const D = s.dyes[d], P = s.plants[d];
        if (off.has('scarcity')) s.dyes[d] += (1 - D) * 0.02;
        else {
          const pick = d === 6 ? 0 : 0.012 * P * Math.max(0, 1 - D);
          s.dyes[d] = D + pick - 0.026 * use[d] * D - 0.03 * Math.max(0, D - 0.8); // a brimming bath goes off
          s.plants[d] = P + 0.012 * P * (1 - P) - 0.6 * pick + 0.00002;
        }
        const lv = s.dyes[d] * 12;
        if (Math.abs(lv - cloth.tone[d]) > 1.2) cloth.do(5, d, Math.min(15, Math.round(lv)));
        if (D >= 0.2 && s.dyes[d] < 0.2) say('dry', { d });
        if (D <= 0.9 && s.dyes[d] > 0.9) say('ripe', { d });
      }
      pale += use[d] * (d ? Math.max(0, 0.6 - s.dyes[d]) : 1);
      if (d) dyed += use[d];
    }
    return [pale, dyed];
  }
  /** Two yarns are carried in a round. Each is swapped when its ball runs low, or when there has been enough of it. */
  function yarns() {
    const p = cloth.pair, c = eye();
    for (const k of [0, 1]) {
      s.yarn[k]++;
      const have = s.dyes[p[k]] * (p[k] ? 1 : 0.8), long = k ? 8 : 12;
      if (s.yarn[k] < 4 || s.yarn[1 - k] < 2 || !(have < 0.3 || rng.chance(Math.max(0, s.yarn[k] - 5) / (long * long)))) continue;
      const other = p[1 - k], best = s.open.filter((d) => d !== other && d !== p[k] && c[d][other] > 0.4).map((d) => [d, s.dyes[d] * rng.range(0.5, 1.5) * (0.4 + c[d][other])]).sort((x, y) => y[1] - x[1])[0];
      if (!best) continue;
      const next = p.slice(); next[k] = best[0]; s.yarn[k] = 0;
      cloth.do(14, ...next);
      return;
    }
  }
  function moths(pale, dyed) {
    const M = s.moths, K = s.alum;
    if (s.world === 'ikat') { // here the moths are the ones that make the thread, and K is the mulberry they feed on
      s.moths = Math.max(0.001, M + M * (0.05 * K - 0.017 - 0.012 * M) + 0.0002 + 0.012 * M * rng.gauss());
      s.alum = Math.max(0.01, K + (0.022 * K + 0.003 * s.herbs.length) * (1 - K) - 0.028 * M * K); // what hangs on this loom is mulberry, picked for them
      return;
    }
    if (off.has('moths')) { s.moths *= 0.99; return; }
    s.moths = Math.max(0.0005, M + M * (0.08 * pale * (1 - (off.has('mordant') ? 0 : K)) + 0.008 - 0.056 * M) + 0.00004 + 0.02 * M * rng.gauss()); // the raw fleece in the corner always feeds a few
    s.alum = K + 0.009 * (1 - K) - 0.0022 * dyed * K - 0.03 * K * M; // dyeing takes alum too
    for (const h of s.houses) { h.wear *= 0.997; if (home() && cloth.motifs[h.m].pal.includes(7)) h.wear += 0.0012 * h.w; }
    if (cloth.rows > 90 && rng.chance(0.05 * M)) {
      for (let k = 0; k < 6; k++) {
        const r = cloth.rows - 12 - rng.int(Math.min(170, cloth.rows - 60)), x = cloth.side + rng.int(N()), v = cloth.cells[r * W + x];
        const near = s.herbs.some((q) => Math.abs(q.x * W - x) < 45);
        if (v >= 8 || (v && s.dyes[v] > 0.4) || near) continue;
        const size = 1 + rng.int(2), h = house(cloth.owner[r * W + x]);
        cloth.do(6, r, x, size);
        if (h) h.wear += 0.12 * size;
        say('hole', { r, x });
        break;
      }
    }
    if (s.moths > 0.5 && !s.swarming) { s.swarming = true; say('swarm', {}); }
    if (s.moths < 0.2) s.swarming = false;
  }
  function pull() {
    if (off.has('tension')) { s.tension *= 0.99; return; }
    let sq = 0;
    for (const h of s.houses) sq += h.w * h.w;
    const T = s.tension;
    if (s.world === 'ikat') s.tension += (0.004 * sq + 0.009 * Math.max(0, 0.75 - s.moths)) * (1 - T) - 0.0045 * T; // too few moths, too little thread
    else if (s.world === 'round') { const f = s.houses.reduce((a, h) => a + h.w * reach(cloth.motifs[h.m]), 0); s.tension += (0.004 * sq + 0.0035 * Math.max(0, f - 1.6)) * (1 - T) - 0.004 * T; }
    else s.tension += 0.010 * sq * (1 - T) - 0.002 * T;
    if (s.tension > 0.45 && rng.chance(0.03 * (s.tension - 0.45))) snap(-1);
    if (s.world === 'round') { // the tube turns the way most of its houses lean, until enough of them lean the other way
      const hand = s.houses.reduce((a, h) => a + h.w * (gene(cloth.motifs[h.m].g, 'habit') - 2.5), 0);
      s.twist += 0.012 * (0.95 * Math.tanh(1.3 * hand + 1.6 * s.twist) - s.twist) + 0.004 * rng.gauss();
    }
  }
  function snap(x) {
    let i = widestSeat();
    if (x >= 0) cloth.seats.forEach((_, k) => { const [a, b] = edges(k); if (x >= a && x < b) i = k; });
    const [a, b] = edges(i), at = x >= 0 ? x : rng.range(a + 0.25 * (b - a), b - 0.25 * (b - a));
    s.tension *= 0.45; s.story.snaps++;
    say('snap', { x: mod(at, N()) });
    if (!off.has('mutation')) mutate(i, at, 2, PLENTY);
  }

  // ----- what the eye takes in: shares over the last few hundred rows -----
  function remember() {
    let v = s.view.at(-1);
    if (!v || v.n >= BIN) { s.view.push(v = { n: 0, h: {}, k: new Array(10).fill(0), c: 0, f: 0, g: 0 }); if (s.view.length > VIEW) s.view.shift(); }
    v.n++;
    const c = eye(), mil = (x) => Math.round(1000 * x);
    for (const h of s.houses) { const id = cloth.motifs[h.m].id, w = mil(h.w); v.h[id] = (v.h[id] ?? 0) + w; v.k[kindOf(h)] += w; }
    if (s.world === 'round') { v.c += mil(c[cloth.pair[0]][cloth.pair[1]]); v.f++; } else cloth.fronts.forEach((q, i) => { const [l, r] = sides(i); v.c += mil(c[cloth.motifs[cloth.seats[l].m].pal[0]][cloth.motifs[cloth.seats[r].m].pal[0]]); v.f++; });
    v.g += mil(cloth.fronts.reduce((a, q) => a + 2 * q.gw + 1, 0) / N());
  }
  function recall() {
    const near = s.view.slice(-NEAR), sum = (l, f) => l.reduce((a, v) => a + f(v), 0), rows = 1000 * (sum(near, (v) => v.n) || 1), share = {}, kinds = new Array(10).fill(0);
    for (const v of near) for (const id in v.h) share[id] = (share[id] ?? 0) + v.h[id] / rows;
    for (const v of s.view) v.k.forEach((x, k) => { kinds[k] += x; });
    const all = kinds.reduce((a, x) => a + x, 0) || 1, list = Object.values(share);
    return { houses: list.filter((x) => x > 0.01).length, reign: Math.max(0, ...list), kinds: 1 / kinds.reduce((a, x) => a + (x / all) ** 2, 1e-9), contrast: sum(near, (v) => v.c) / (1000 * sum(near, (v) => v.f) || 1), seams: sum(near, (v) => v.g) / rows };
  }

  function weaveRow() {
    s.row++;
    if (s.world === 'round' && cloth.clock) yarns();
    const field = cloth.weave();
    if (field) {
      widths();
      for (let i = 0; i < cloth.seats.length && cloth.seats.length > 1; i++) { const [a, b] = edges(i); if (b - a < 4 && !budding(i)) { close(i); widths(); i = -1; } }
      const wide = {};
      for (const h of s.houses) {
        const age = s.row - h.born;
        if (off.has('boredom')) h.b = 0.02; else if (age < 75) h.b += h.fad; // a craze, then a surfeit
        else h.b += (0.0006 + 0.0052 * h.w ** 1.5) * (0.5 + 0.11 * gene(cloth.motifs[h.m].g, 'hard')) - 0.0016 * (1 - h.w) * h.b;
        if (h.w > h.peak) { if (h.peak < 0.5 && h.w >= 0.5) { say('reign', { m: h.m }); s.notable++; if (s.story.reigns.length < 6) s.story.reigns.push(h.m); } h.peak = h.w; }
        wide[kindOf(h)] = (wide[kindOf(h)] ?? 0) + h.w;
      }
      for (let k = 0; k < 10; k++) s.tired[k] += 0.006 * (wide[k] ?? 0) * (1.2 - s.tired[k]) - 0.0014 * s.tired[k];
      parley();
      for (let i = 0; i < cloth.fronts.length; i++) if (cloth.clock >= cloth.fronts[i].until) steer(i);
      sow();
      road();
      pull();
      remember();
    }
    moths(...dyeing());
    s.herbs = s.herbs.filter((q) => q.until > s.row);
    if (!cloth.endAt && cloth.rows >= LONGEST) { cloth.do(7); say('bind', {}); }
    if (cloth.rows >= cloth.total) takeDown();
    while (s.due.length && s.row >= s.due[0].at) deliver(s.due.shift().piece);
  }

  // ----- what a piece is worth -----
  const hooks = () => HOOKS + s.nails, nail = () => 4000 * 2 ** s.nails;
  /** Value, factor by factor, so the price can be read off the ticket. */
  function appraise() {
    const n = Math.max(1, Math.min(cloth.rows, cloth.endAt || 1e9) - cloth.margin), st = s.story ?? story(), hue = new Array(8).fill(0);
    for (let i = cloth.margin * W; i < (cloth.margin + n) * W; i += 7) { const v = cloth.cells[i] & 15; if (v < 8 && cloth.owner[i] < 255) hue[v]++; }
    const tot = hue.reduce((a, b) => a + b, 0) || 1;
    let mix = 0;
    for (const v of hue) if (v) mix -= (v / tot) * Math.log(v / tot);
    const holes = cloth.holes.reduce((a, q) => a + q[2], 0), houses = cloth.motifs.length, lead = cloth.motifs[widest().m];
    const parts = {
      length: 14 * (n / 200) ** 1.15,
      medallions: 1 + 0.22 * Math.min(6, st.heals) + 0.35 * Math.min(3, st.crowns),
      border: 1 + Math.min(1, st.longest / 220),
      company: Math.max(0.35, 1 - 0.32 * Math.abs(Math.log2((houses + 1) / 8))), // two or three houses are dull, a crowd is a muddle
      colour: 0.7 + 0.5 * mix,
      whole: 1 / (1 + holes * 0.05),
      news: s.sold.includes(lead.id) ? 0.8 : 1.25,
      silk: cloth.silk ? 1.5 : 1,
    };
    return { value: Math.round(Object.values(parts).reduce((a, b) => a * b, 3)), parts, whole: Math.round(100 * parts.whole) / 100, rows: n, houses, medallions: st.heals, crowns: st.crowns, longest: st.longest, hue: hue.indexOf(Math.max(...hue)), snaps: st.snaps, holes: cloth.holes.length, kind: gene(lead.g, 'kind'), world: s.world };
  }
  /** Which of the caravan's wishes a piece meets. */
  const WISH = { rows: (a, v) => a.rows >= v, hue: (a, v) => a.hue === v, medallions: (a, v) => a.medallions >= v, whole: (a) => !a.holes, few: (a, v) => a.houses <= v, kind: (a, v) => a.kind === v, border: (a, v) => a.longest >= v };
  const meets = (a, c) => c.wants.map(([k, v]) => WISH[k](a, v));

  function takeDown() {
    const a = appraise(), c = s.caravan, byHand = !!s.byHand, lead = cloth.motifs[widest().m];
    if (byHand && c && !c.met && meets(a, c).every(Boolean)) { a.value = Math.round(a.value * c.pays); a.ordered = true; c.met = true; c.until = s.row; say('commission', { pays: c.pays }); }
    const { parts, ...facts } = a;
    const piece = { id: ++s.cuts, ...facts, lead: widest().m, cloth: cloth.save(), pin: false, byHand, of: [encode(lead.g), lead.id, lead.gen] };
    if (s.world === 'ikat') s.due.push({ piece, at: s.row + BOUND }); else deliver(piece);
    restart();
  }
  function deliver(piece) {
    const { byHand } = piece, paid = byHand ? 0 : Math.round(piece.value * 0.5);
    delete piece.byHand;
    s.worth += byHand ? piece.value : paid;
    if (byHand) {
      s.wall.push(piece);
      if (s.wall.length > hooks()) { // the cheapest makes room, or the new one if everything else is kept
        const i = s.wall.reduce((m, c, k) => (!c.pin && c.id !== piece.id && (m < 0 || c.value < s.wall[m].value) ? k : m), -1);
        sell(i < 0 ? s.wall.length - 1 : i);
      }
    } else { s.silver += paid; depart(piece); }
    say('cut', { piece, byHand, paid });
  }
  /** The pattern leaves with the caravan. */
  function depart(c) {
    const [g, id, gen] = c.of;
    s.sold.push(id); if (s.sold.length > 10) s.sold.shift();
    if (s.road.length < 5) s.road.push({ g, gen, at: s.row + 260 + rng.int(900) });
  }
  function sell(i) {
    const c = s.wall[i < 0 ? 0 : i];
    if (!c) return false;
    s.wall.splice(i < 0 ? 0 : i, 1);
    s.silver += c.value;
    depart(c);
    say('sold', { id: c.id, value: c.value });
    return true;
  }
  /** Colours for the ends and edges, taken from the ruling house, with one or two habits from the last piece. */
  function trim(old, lead) {
    const b = old ? old.border.slice() : [rng.int(5), rng.int(4), rng.int(4), 2, 0, 1, 3, 0], p = lead.pal, c = eye();
    if (rng.chance(0.7)) b[0] = rng.int(10);
    if (rng.chance(0.5)) b[1] = rng.int(4);
    if (rng.chance(0.5)) b[2] = rng.int(4);
    const far = s.open.slice().sort((x, y) => c[y][p[0]] * s.dyes[y] - c[x][p[0]] * s.dyes[x]);
    b[3] = far[rng.int(2)]; b[4] = p[0];
    const g = lead.g.slice(); // reuse the motif rules to keep the border legible
    g.splice(15, 5, b[3], c[b[3]][p[1]] > 0.42 ? p[1] : b[4], ...p.slice(2));
    [b[3], b[4], b[5], b[6], b[7]] = palette(mend(g, s.open, rng));
    return b;
  }
  function restart() {
    s.shed = [cloth.save(), ...s.shed].slice(0, 2); // still on the beam below the new piece
    const old = cloth, next = new Cloth(trim(old, old.motifs[widest().m]), s.world), map = new Map(), n = next.field;
    const live = new Set(old.seats.map((q) => q.m));
    s.houses = s.houses.filter((h) => live.has(h.m));
    for (const h of s.houses) { const m = old.motifs[h.m]; map.set(h.m, next.addMotif(m.g, -1, m.gen, m.id, m.big)); }
    const base = old.ring && old.fronts.length ? Math.floor(old.fronts[0].x / n) * n : 0, pal = (f) => f.pal[0] | (f.pal[1] << 3) | (f.pal[2] << 6);
    old.seats.forEach((q, i) => {
      const t = old.motifs[q.m].tile, ay = mod(q.ay - old.clock, t.h), ax = old.ring ? mod(q.ax, t.w) : q.ax, f = old.fronts[i - 1];
      if (!i) next.do(0, map.get(q.m), ax, ay); else next.do(9, map.get(q.m), ax, ay, f.x - base, pal(f), f.gw, f.style);
    });
    if (old.ring && old.fronts.length) { const f = old.fronts.at(-1); next.do(17, f.x - base, pal(f), f.gw, f.style); }
    next.fronts.forEach((q, i) => { q.born = old.fronts[i].born; q.until = 0; });
    if (s.pact) s.pact = map.has(s.pact.foe) && s.pact.of.every((m) => map.has(m)) ? { ...s.pact, of: s.pact.of.map((m) => map.get(m)), foe: map.get(s.pact.foe) } : null;
    for (const h of s.houses) { if ((old.silk >> h.m) & 1 && map.get(h.m) < 30) next.do(8, map.get(h.m)); h.m = map.get(h.m); }
    for (let d = 1; d < 8; d++) if (old.tone[d] !== next.tone[d]) next.do(5, d, old.tone[d]);
    if (old.ring) next.do(14, ...old.pair);
    cloth = next;
    s.byHand = false;
    s.story = story();
  }

  // ----- moving between looms -----
  const shop = () => ({ silver: s.silver, worth: s.worth, cuts: s.cuts, notable: s.notable, wall: s.wall, sold: s.sold, road: s.road });
  /** A loom that has been going for a while when you first see it. */
  function setUp(world, stock) {
    const kept = shop();
    Object.assign(s, bareLoom(world), { story: story(), nextCaravan: s.row + 300, stock, wall: [], road: [] });
    const first = stock.length ? stock.map(decode) : [0, 1, 2].map(() => found(rng, s.open));
    for (const g of first) mend(g, s.open, rng);
    while (first.length < 3) first.push(child(first[0], first.at(-1), 1, gene(first[0], 'f')));
    cloth = new Cloth([rng.int(5), rng.int(4), rng.int(4), 2, 0, 1, 3, 0], world);
    const n = cloth.field;
    first.slice(0, 3).forEach((g, i) => {
      const m = cloth.addMotif(g, -1, 0, s.nextId++);
      if (!i) cloth.do(0, m, Math.round(n / 6), 0); else cloth.do(9, m, Math.round((n * (2 * i + 1)) / 6), 0, Math.round((n * i) / 3), guardColours(cloth.seats.at(-1).m, m), 1, 0);
      s.houses.push({ m, b: 0, fad: 0.01, wear: 0, born: s.row - 60, peak: 0, w: 0 });
    });
    if (cloth.ring) cloth.do(17, n, guardColours(2, 0), 1, 0);
    for (const q of cloth.fronts) { q.born = s.row; q.until = 0; }
    quiet = true;
    const cuts = s.cuts;
    while (s.cuts === cuts) weaveRow();
    for (let i = 0; i < cloth.margin + 200; i++) weaveRow();
    quiet = false;
    s.due = [];
    Object.assign(s, kept);
  }
  function stash() {
    const o = Object.fromEntries(LOOM.map((k) => [k, s[k]]));
    s.looms[s.world] = JSON.stringify({ ...o, row0: s.row, fronts: marks(), cloth: cloth.save() });
  }
  function resume(world) {
    const { fronts, cloth: c, row0, ...o } = JSON.parse(s.looms[world]), gap = s.row - row0; // the loom stood covered: nothing on it has aged
    delete s.looms[world];
    for (const h of o.houses) h.born += gap;
    for (const f of fronts) f.born += gap;
    for (const l of [o.herbs, o.due]) for (const q of l) { if (q.until) q.until += gap; if (q.at) q.at += gap; }
    for (const p of o.past) p.at += gap;
    if (o.pact) o.pact.since += gap;
    if (o.caravan) o.caravan.until += gap;
    o.nextCaravan += gap; o.plucked += gap; o.combed += gap;
    Object.assign(s, o);
    cloth = revive(c, fronts);
  }
  const marks = () => cloth.fronts.map(({ born, until, code }) => ({ born, until, code }));
  const fare = (n) => FARE * Math.max(0, n);
  function travel({ world, pack }) {
    if (typeof world !== 'string' || !FORMS[world] || world === s.world) return false;
    if (!s.been.includes(world) && s.owned.length < UNLOCKS.length) return false;
    const slots = [...new Set(Array.isArray(pack) ? pack : [])].filter((i) => Number.isInteger(i) && s.book[i]).slice(0, PACK), cost = fare(slots.length);
    if (s.silver < cost) return false;
    s.silver -= cost;
    const stock = slots.map((i) => s.book[i].g);
    stash();
    if (s.looms[world]) {
      resume(world);
      if (stock.length) s.stock = stock;
      for (const g of stock) { widths(); const i = widestSeat(), [a, b] = edges(i); if (!cloth.endAt && b - a >= narrow() + 6) { const m = open(i, column(i, (a + b) / 2), mend(decode(g), s.open, rng), -1, 0); house(m).b = -0.7; } }
    } else setUp(world, stock);
    if (!s.been.includes(world)) { s.been.push(world); s.notable += 5; }
    say('travel', { world });
    return true;
  }

  // ----- hands -----
  const open_ = () => !cloth.endAt && cloth.rows > cloth.margin + 2;
  const spot = (v) => { const k = Math.round((Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5) * (W - 1)) - cloth.side; return Math.min(N() - 1, Math.max(0, k)); };
  /** The same knot, counted the way the seat counts it. */
  const lift = (i, k) => { const [a] = edges(i); return cloth.ring ? a + mod(k - a, N()) : k; };
  const seatAt = (k) => { for (let i = 0; i < cloth.seats.length; i++) { const [a, b] = edges(i), x = cloth.ring ? a + mod(k - a, N()) : k; if (x >= a && x < b) return i; } return 0; };
  const gap = (x, k) => { const d = Math.abs(x - k); return cloth.ring ? Math.min(mod(d, N()), N() - mod(d, N())) : d; };
  const frontNear = (k, d) => { let j = -1; cloth.fronts.forEach((q, i) => { if (gap(q.x, k) <= d && (j < 0 || gap(q.x, k) < gap(cloth.fronts[j].x, k))) j = i; }); return j; };
  const price = {
    pour: (d) => Math.round(5 + 14 * s.dyes[d]), tie: () => 14, great: () => 60, lavender: () => 12, silk: () => 50, nail, fare,
  };
  const calm = () => s.row - s.plucked >= 6 && open_() && cloth.motifs.length <= 40;

  function pluckAt(k) {
    const j = frontNear(k, 5);
    if (j >= 0 && !cloth.fronts[j].law.T) {
      const [l, r] = sides(j), [a] = edges(l), [, b] = edges(r), [c, e] = [edges(l)[1], edges(r)[0]];
      if (c - a > 14 && b - e > 14) {
        const L = cloth.motifs[cloth.seats[l].m], R = cloth.motifs[cloth.seats[r].m];
        marry(j, child(L.g, R.g, 1), cloth.seats[l].m, Math.max(L.gen, R.gen) + 1);
        return true;
      }
    }
    const i = seatAt(k), n = cloth.seats.length;
    if (mutate(i, lift(i, k), 1)) return true;
    for (const j of [i - 1, i + 1]) { // too narrow there: the house next to it opens instead
      const q = cloth.ring ? mod(j, n) : j;
      if (q >= 0 && q < n && q !== i && edges(q).some((x) => gap(x, k) < 24) && mutate(q, lift(q, k), 1)) return true;
    }
    return false;
  }
  function plantAt(k, slot, big) {
    const i = seatAt(k), [a, b] = edges(i), from = s.book[slot];
    if (b - a < narrow() || !from) return false;
    open(i, column(i, lift(i, k), narrow() / 2 - 3), mend(decode(from.g), s.open, rng), -1, from.gen, big);
    return true;
  }
  /** The hand's work, repeated by the second weaver on the far side. */
  const both = (k, f) => { const ok = f(k); if (has('mirror') && Math.abs(N() - 1 - 2 * k) > 40 && cloth.motifs.length <= 40) { widths(); f(N() - 1 - k); } return ok; };
  const strain = (v) => {
    s.tension += v;
    if (s.tension > 0.95) {
      const k = rng.int(N());
      cloth.do(6, cloth.rows - 3, k + cloth.side, 3);
      snap(k);
    }
  };
  const rowAt = (y) => cloth.rows - 1 - Math.round((Number.isFinite(+y) ? Math.min(2, Math.max(0, +y)) : 0) * 255);
  const longEnough = () => cloth.rows >= 2 * cloth.margin + SHORTEST;

  const hands = {
    pluck(q) { if (!calm() || !both(spot(q.x), pluckAt)) return false; s.plucked = s.row; strain(0.07); return true; },
    cut() { if (has('shears') && cloth.endAt && !s.byHand) return (s.byHand = true); if (!has('shears') || !open_() || !longEnough()) return false; cloth.do(7); s.byHand = true; say('bind', { byHand: true }); return true; },
    pour(q) {
      const vats = s.open.slice(1), d = vats.includes(q.d) ? q.d : vats[clampIndex(q.x, vats.length)], c = price.pour(d);
      if (s.silver < c || s.dyes[d] >= 0.95) return false;
      s.silver -= c; s.dyes[d] += 0.5 * (1 - s.dyes[d]); say('pour', { d }); // a strong bath takes up little more
      return true;
    },
    keep(q) {
      if (!has('book')) return false;
      const m = motifAt(q.x, q.y);
      if (!m) return false;
      const g = encode(m.g);
      if (s.book.some((b) => b.g === g)) return false;
      s.book.push({ g, gen: m.gen });
      if (s.book.length > BOOK) s.book.shift();
      return true;
    },
    tie(q) {
      if (!has('book') || !calm() || s.silver < price.tie()) return false;
      const slot = Number.isInteger(q.slot) ? q.slot : clampIndex(q.y, s.book.length);
      if (!both(spot(q.x), (k) => plantAt(k, slot, 0))) return false;
      s.silver -= price.tie(); s.plucked = s.row;
      return true;
    },
    great(q) {
      if (!has('great') || !calm() || s.silver < price.great()) return false;
      const slot = Number.isInteger(q.slot) ? q.slot : clampIndex(q.y, s.book.length);
      if (!plantAt(spot(q.x), slot, 1)) return false;
      s.silver -= price.great(); s.plucked = s.row; strain(0.12);
      return true;
    },
    lavender(q) {
      if (!has('lavender') || s.silver < price.lavender() || s.herbs.length >= 3) return false;
      s.silver -= price.lavender(); s.herbs.push({ x: (spot(q.x) + cloth.side) / W, until: s.row + 900 });
      return true;
    },
    comb(q) {
      if (!has('comb') || !open_() || s.row - s.combed < 12) return false;
      const k = spot(q.x), j = frontNear(k, 12), dir = Math.sign(spot(q.x2) - k);
      if (j < 0 || !dir || cloth.fronts[j].law.T) return false;
      cloth.do(16, j, dir + 1, 1, 1); cloth.fronts[j].until = cloth.clock + 24; cloth.fronts[j].code = -1;
      s.combed = s.row; strain(0.05);
      return true;
    },
    silk(q) {
      if (!has('silk') || !open_() || s.silver < price.silk()) return false;
      const m = cloth.seats[seatAt(spot(q.x))].m;
      if (m > 29 || (cloth.silk >> m) & 1) return false;
      s.silver -= price.silk(); cloth.do(8, m);
      return true;
    },
    darn(q) {
      const r = rowAt(q.y), x = Math.round((+q.x || 0) * (W - 1));
      const h = cloth.holes.find((a) => Math.abs(a[0] - r) <= 7 && Math.abs(a[1] - x) <= 7);
      if (!h) return false;
      cloth.do(10, h[0], h[1]);
      const o = house(cloth.owner[h[0] * W + h[1]]);
      if (o) o.wear *= 0.6;
      return true;
    },
    sell(q) { return s.wall.length > 0 && sell(Number.isInteger(q.i) ? Math.min(s.wall.length - 1, Math.max(0, q.i)) : clampIndex(q.x, s.wall.length)); },
    pin(q) { const c = s.wall[Number.isInteger(q.i) ? q.i : -1]; if (!c) return false; c.pin = !c.pin; return true; },
    travel,
  };
  function motifAt(x, y) {
    const m = cloth.owner[Math.max(0, rowAt(y)) * W + cloth.side + spot(x)];
    return m === 255 ? null : cloth.motifs[m];
  }
  function buy(id) {
    if (id === 'nail') {
      if (s.owned.length < UNLOCKS.length || s.nails >= NAILS || s.silver < nail()) return false;
      s.silver -= nail(); s.nails++;
      say('unlock', { id });
      return true;
    }
    const i = UNLOCKS.findIndex((u) => u[0] === id);
    if (i < 0 || i > s.owned.length + 1 || has(id) || s.silver < UNLOCKS[i][2]) return false;
    s.silver -= UNLOCKS[i][2]; s.owned.push(id);
    if (id === 'green') s.open.push(5);
    if (id === 'caravan') { s.open.push(6); s.nextCaravan = s.row + 60; }
    if (id === 'iron') s.open.push(7);
    say('unlock', { id });
    return true;
  }

  // ----- caravans, wages -----
  /** What the caravan can sell on its way: a length, a colour or shape, and something about how the piece turned out. */
  function order() {
    const w = [['rows', 140 + 40 * rng.int(6)]], more = [
      () => ['hue', rng.pick([1, 1, 2, 2, 0, 3, 4])], () => ['medallions', 1 + rng.int(3)], () => ['whole', 1], () => ['few', 5 + rng.int(4)], () => ['kind', rng.int(10)], () => ['border', 60 + 30 * rng.int(4)],
    ], a = rng.int(more.length), b = rng.int(more.length);
    w.push(more[a]()); if (b !== a) w.push(more[b]());
    return w;
  }
  function caravans() {
    if (!has('caravan')) return;
    if (s.caravan) { if (s.row > s.caravan.until) { s.caravan = null; s.nextCaravan = s.row + 900 + rng.int(1200); say('leaves', {}); } return; }
    if (s.row < s.nextCaravan) return;
    const wants = order();
    s.caravan = { until: s.row + 1200, wants, pays: wants.length > 2 ? 3 : 2 };
    s.dyes[6] = Math.min(1.2, s.dyes[6] + 0.7);
    say('caravan', {});
  }
  function wages() {
    let v = 0;
    for (const c of s.wall) v += c.value;
    const w = 0.1 + 0.0004 * v;
    s.silver += w; s.worth += w;
  }

  const sim = {
    meta, state: s, setUp,
    get cloth() { return cloth; },
    get open() { return open_(); },
    get hooks() { return hooks(); },
    get world() { return s.world; },
    get dyes() { return DYESETS[s.world]; },
    get cuttable() { return open_() && longEnough(); },
    price: (id, d) => price[id]?.(d) ?? 0,
    appraise, meets,
    /** What is under a point of the cloth, and what pushes it. */
    look(x, y) {
      const r = rowAt(y), k = Math.round(x * (W - 1));
      if (r < 0) return null;
      const m = cloth.owner[r * W + k];
      widths();
      return { row: r, m, motif: cloth.motifs[m] ?? null, border: k < cloth.side || k >= W - cloth.side, hole: cloth.holes.find((a) => Math.abs(a[0] - r) <= 7 && Math.abs(a[1] - k) <= 7) ?? null };
    },
    /** Why a house on the loom is strong or weak, term by term. */
    why(m) { widths(); const h = house(m); return h ? why[s.world](h, know) : null; },
    /** Middle of the first territory a house holds, 0..1 across the loom. */
    seatOf(m) { const i = cloth.seats.findIndex((q) => q.m === m); if (i < 0) return null; const [a, b] = edges(i); return (cloth.side + mod((a + b) / 2, N() + (cloth.ring ? 0 : 1))) / (W - 1); },
    /** Every territory with where it begins and ends, in knots of the field. */
    seats: () => cloth.seats.map((q, i) => ({ m: q.m, from: edges(i)[0], to: edges(i)[1] })),
    /** Every border and which way it is being pushed. */
    pushes() {
      widths();
      return cloth.fronts.map((q, i) => {
        const [l, r] = sides(i), a = q.xs.at(-1) - q.xs[Math.max(0, q.xs.length - 13)], n = Math.min(12, q.xs.length - 1) || 1, v = a / n - (cloth.ring ? s.twist : 0);
        return { x: (cloth.side + (cloth.ring ? mod(q.x, N()) : q.x)) / W, dir: Math.abs(v) < 0.12 ? 0 : Math.sign(v), force: Math.min(3, Math.ceil(Math.abs(v) * 3)), age: seated(q), l: cloth.seats[l].m, r: cloth.seats[r].m };
      });
    },
    tick() {
      s.t++;
      if (s.t % ROW_TICKS === 1) { weaveRow(); caravans(); wages(); }
    },
    metrics() {
      return { ...recall(), dye: s.open.reduce((a, d) => a + (d ? Math.min(1, s.dyes[d]) : 0), 0) / (s.open.length - 1), moths: s.moths, tension: s.tension };
    },
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const next = UNLOCKS.filter((u) => !has(u[0])).slice(0, 2).map(([id, label, cost]) => ({ id: `buy:${id}`, label, cost, ready: s.silver >= cost }));
      const list = [
        { id: 'pluck', label: 'Pluck a warp thread', cost: 0, ready: calm() },
        { id: 'pour', label: 'Pour dye', cost: 5, ready: s.silver >= 19 },
        { id: 'darn', label: 'Darn a hole', cost: 0, ready: cloth.holes.length > 0 },
      ];
      if (has('shears')) list.push({ id: 'cut', label: 'Cut the carpet', cost: 0, ready: open_() && longEnough() }, { id: 'sell', label: 'Sell from the wall', cost: 0, ready: s.wall.length > 0 });
      if (has('book')) list.push({ id: 'keep', label: 'Keep a motif', cost: 0, ready: true }, { id: 'tie', label: 'Tie in a motif', cost: 14, ready: calm() && s.book.length > 0 && s.silver >= 14 });
      if (has('lavender')) list.push({ id: 'lavender', label: 'Hang lavender', cost: 12, ready: s.silver >= 12 && s.herbs.length < 3 });
      if (has('comb')) list.push({ id: 'comb', label: 'Push a border', cost: 0, ready: open_() && cloth.fronts.length > 0 });
      if (has('silk')) list.push({ id: 'silk', label: 'Work in silk', cost: 50, ready: open_() && s.silver >= 50 });
      if (has('great')) list.push({ id: 'great', label: 'Tie the great knot', cost: 60, ready: calm() && s.book.length > 0 && s.silver >= 60 });
      if (!next.length && s.nails < NAILS) next.push({ id: 'buy:nail', label: 'A nail', cost: nail(), ready: s.silver >= nail() });
      return list.concat(next);
    },
    act(id, args) {
      const q = args && typeof args === 'object' ? args : {};
      if (typeof id !== 'string') return false;
      if (id.startsWith('buy:')) return buy(id.slice(4));
      return Object.hasOwn(hands, id) ? !!hands[id](q) : false;
    },
    shock(k) {
      if (k === 'swarm') { s.moths = 0.9; s.alum = 0.05; }
      if (k === 'drought') for (let d = 1; d < 8; d++) { s.plants[d] *= 0.05; s.dyes[d] *= 0.3; }
      if (k === 'slash') { for (const f of [0.08, 0.22, 0.36]) snap(f * N()); s.tension = 0.95; } // each cut thread lets something new in
    },
    progress: () => ({ score: s.worth, unlocks: s.owned.slice(), collection: s.cuts + s.notable }),
    save() {
      return JSON.stringify({ ...s, wall: table(s.wall), rng: rng.state(), fronts: marks(), cloth: cloth.save() });
    },
  };
  return sim;
}

export const bots = {
  greedy(sim, rng) {
    const list = sim.actions(), ready = (id) => list.find((a) => a.id === id)?.ready, s = sim.state;
    const up = list.find((a) => a.id.startsWith('buy:') && a.ready);
    if (up) return sim.act(up.id);
    if (ready('cut') && sim.cloth.rows > 330) return sim.act('cut');
    if (s.wall.length >= sim.hooks - 1 && ready('sell')) return sim.act('sell', { i: s.wall.reduce((m, c, i) => (c.value < s.wall[m].value ? i : m), 0) });
    if (ready('keep') && rng.chance(0.02)) sim.act('keep', { x: rng.next(), y: rng.next() * 0.3 });
    const m = sim.metrics(), seats = sim.cloth.seats.length;
    if (seats < 4 && m.tension < 0.6 && ready('pluck') && rng.chance(0.2)) return sim.act('pluck', { x: rng.range(0.2, 0.8) });
    if (ready('tie') && s.silver > 200 && seats < 5 && rng.chance(0.05)) return sim.act('tie', { x: rng.range(0.2, 0.8), slot: rng.int(s.book.length) });
    if (ready('great') && s.silver > 400 && m.reign > 0.5 && rng.chance(0.03)) return sim.act('great', { x: 0.5, slot: rng.int(s.book.length) });
    if (ready('lavender') && m.moths > 0.25) return sim.act('lavender', { x: rng.next() });
    if (ready('silk') && s.silver > 500 && rng.chance(0.01)) return sim.act('silk', { x: rng.next() });
    if (ready('pour') && s.silver > 60) { const d = s.open.slice(1).find((k) => s.dyes[k] < 0.35); if (d) return sim.act('pour', { d }); }
    if (ready('darn')) { const h = sim.cloth.holes.at(-1); return sim.act('darn', { x: h[1] / (W - 1), y: (sim.cloth.rows - 1 - h[0]) / 255 }); }
    return false;
  },
  griefer(sim, rng) {
    const s = sim.state;
    for (const a of sim.actions()) if (a.id.startsWith('buy:') && a.ready) sim.act(a.id);
    sim.act('cut');
    sim.act('pluck', { x: 0.5 });
    sim.act('comb', { x: rng.next(), x2: 1 });
    sim.act('pour', { d: 1 });
    while (s.wall.length) if (!sim.act('sell', { i: 0 })) break;
  },
};
