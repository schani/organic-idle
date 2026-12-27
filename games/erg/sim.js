// Erg: a sand sea on a torus, the water under it, and the towns that live between the two.
import { makeRng } from '../../shared/rng.js';
import { N, M, makeSand } from './sand.js';
import { G, GM, K, F, FM, makeLand, makeRouter } from './land.js';
import { makePeople, price, dist, wrap, toward, YEAR, WORTH } from './people.js';
import { makeAsks } from './asks.js';
import { WORLDS, CUSTOMS, ground } from './worlds.js';
import { windName } from './names.js';

export { N, G, F, YEAR, WORLDS, CUSTOMS };
export const START = 400;          // the year the ledger opens
const HISTORY = [700, 2400];       // sweeps of bare wind, then ticks with people, before anyone is watching
export const FARE = 5000;          // what it costs to send the long caravan

export const meta = {
  id: 'erg', title: 'Erg', tagline: 'Dunes bury the towns, and give them back.',
  ticksPerSecond: 2, warmup: 600, botEvery: 10, offlineCap: 8 * 3600,
  vitals: {
    relief: { lo: 10.5, hi: 15, desc: 'spread of dune height, metres' },
    bare: { lo: 0.25, hi: 0.62, desc: 'share of the ground swept to rock' },
    green: { lo: 0.2, hi: 5, desc: 'share of the ground under leaf, percent' },
    wells: { lo: 5, hi: 24, desc: 'how far the towns have drawn their water down, metres' },
    people: { lo: 700, hi: 6500, desc: 'people living in towns' },
    prices: { lo: 1.5, hi: 3.7, desc: 'what goods cost against their worth, where they are not made' },
    roads: { lo: 5, hi: 60, desc: 'caravans on the road' },
    standing: { lo: 10, hi: 400, desc: 'how many years a town lasts, judged by the ages of those standing, the young counting most' },
  },
  forces: {
    wander: 'the wind changes quarter, so dunes break and re-form instead of lining up',
    smoke: 'tall crests lose sand to the air, so no dune can swallow the rest',
    roots: 'plants grip the sand',
    recharge: 'water nobody drinks comes back',
    thirst: 'towns draw their wells down',
    burial: 'sand kills towns and palms',
    trade: 'caravans carry goods from where they are cheap to where they are dear',
  },
  shocks: { storm: 'a wind that hides the sun for years', drought: 'the water sinks and no rain comes', plague: 'three in four die' },
  worlds: Object.fromEntries(['reg', 'seif', 'stars'].map((k) => [k, { title: WORLDS[k].title, desc: WORLDS[k].desc, vitals: BANDS()[k] }])),
};
function BANDS() {
  const all = { people: 'people living in towns', green: 'share of the ground under leaf, percent', relief: 'spread of dune height, metres', bare: 'share of the ground swept to rock', roads: 'caravans on the road', prices: 'what goods cost against their worth, where they are not made', standing: 'how many years a town has stood, on average, counting no further back than three hundred' };
  const of = (o) => Object.fromEntries(Object.entries(o).map(([k, [lo, hi]]) => [k, { lo, hi, desc: all[k] }]));
  return {
    reg: of({ relief: [6, 9.5], bare: [0.68, 0.88], green: [0.1, 3], people: [500, 4500], roads: [3, 55], prices: [1.3, 3.8] }),
    seif: of({ relief: [9.5, 14.5], bare: [0.3, 0.66], green: [0.1, 3.5], people: [700, 7500], roads: [5, 70], prices: [1.1, 3.7], standing: [15, 500] }),
    stars: of({ relief: [18, 25], bare: [0.6, 0.87], green: [0.7, 24], people: [150, 6000], roads: [1.5, 60], prices: [0.9, 3.5], standing: [8, 450] }),
  };
}

export const CHARTERS = [
  { id: 'tamarisk', cost: 30, title: 'Tamarisk', note: 'Drag a line. Roots hold sand, and drink.' },
  { id: 'well', cost: 90, title: 'Well', note: 'Tap low ground. People come to water.' },
  { id: 'dig', cost: 220, title: 'Expedition', note: 'Tap a ruin. Diggers clear it by the basket.' },
  { id: 'wall', cost: 480, title: 'Wall', note: 'Drag a line. Sand piles against it, for a while.' },
  { id: 'nomads', cost: 950, title: 'Guest-right', note: 'Tap green ground. Herders camp, carry news, and graze it bare.' },
  { id: 'inn', cost: 1800, title: 'Caravanserai', note: 'Tap a road. Caravans rest there and trade what they know.' },
  { id: 'qanat', cost: 3400, title: 'Qanat', note: 'Drag from wet ground to dry. Water walks there underground.' },
  { id: 'fair', cost: 5600, title: 'Fair', note: 'Tap a town. Every caravan hears of it.' },
  { id: 'rain', cost: 8200, title: 'Rain prayer', note: 'Tap anywhere. The rain is taken from somewhere else.' },
  { id: 'wind', cost: 10500, title: 'Knot of winds', note: 'Drag. The wind blows that way for some years.' },
  { id: 'road', cost: 13000, title: 'Long Road', note: 'Send a caravan out of this desert into another. It can carry one thing.' },
];
const TOOLS = {
  clear: { label: 'Call the baskets', cost: 6, each: 0.7, count: (s) => s.crews.length, max: 4 },
  cairn: { label: 'Raise a cairn', cost: 8, each: 0.25, count: (s) => s.cairns.length, max: 24 },
  tamarisk: { label: 'Plant tamarisk', cost: 14, each: 0.02, count: (s) => s.leaf, max: 1e9 },
  well: { label: 'Dig a well', cost: 45, each: 0.6, count: (s) => s.wells.length + Math.max(0, s.towns.length - 5) / 2, max: 1e9 },
  dig: { label: 'Send an expedition', cost: 40, each: 0.8, count: (s) => s.caravans.filter((c) => c.kind === 'dig').length, max: 1e9 },
  wall: { label: 'Raise a wall', cost: 60, each: 0.35, count: (s) => s.walls.length, max: 1e9 },
  nomads: { label: 'Invite a band', cost: 120, each: 1.2, count: (s) => s.bands.length, max: 5 },
  inn: { label: 'Build a caravanserai', cost: 220, each: 0.8, count: (s) => s.inns.length, max: 8 },
  qanat: { label: 'Cut a qanat', cost: 380, each: 0.9, count: (s) => s.qanats.length, max: 8 },
  fair: { label: 'Call a fair', cost: 350, each: 1, count: (s) => s.towns.filter((t) => t.fair > s.t).length, max: 3 },
  rain: { label: 'Pray for rain', cost: 700, each: 1, count: (s) => (s.rain < 0.8 ? 2 : 0), max: 1e9 },
  wind: { label: 'Turn the wind', cost: 900, each: 0, count: () => 0, max: 1e9 },
};
const FREE = {
  clear: 'Drag along the sand that is in the way. Men with baskets carry it off, a man’s height or so.',
  cairn: 'Tap beside a road. Caravans steer by it until the sand has it.',
};
const SAVED = {
  H: [Float32Array, N * N], T: [Float64Array, G * G], wet: [Float32Array, G * G], tam: [Float32Array, F * F], palm: [Float32Array, F * F], seen: [Float32Array, F * F],
  pin: [Float32Array, F * F], wear: [Float32Array, G * G], cost: [Float32Array, G * G], air: [Float64Array, N * 4],
};
const PURSE = ['silver', 'score', 'tolls', 'found', 'charters', 'gifts', 'relics', 'parked', 'gain', 'saved'];   // what goes with the player from desert to desert

export function createSim({ seed = 1, ablate = [], world } = {}) {
  return play(begin(Object.hasOwn(WORLDS, world ?? '') ? world : 'home', seed, ablate));
}

function begin(world, seed, ablate, t = 0) {
  const rng = makeRng((seed + 77 * Object.keys(WORLDS).indexOf(world)) >>> 0), s = {
    world, seed, t, ablate, rng: null, front: 0, axis: -1, cos: 1, sin: 0, power: 1, row: 0, lean: 0, set: false,
    wind: { base: rng.range(0, 6.283), split: 1, want: 1, spell: 0, side: 0, era: 0, turn: 0 }, push: { x: 0, y: 0 }, storm: 0, gale: 2.1, slant: 0, turned: null, rain: 1,
    nextId: 1, towns: [], ruins: [], caravans: [], roads: {}, cairns: [], walls: [], wells: [], inns: [], qanats: [], bands: [], crews: [], swarm: null, ask: null, askNext: 0, log: [],
    silver: 24, score: 0, tolls: 0, found: 0, saved: 0, gain: 0, charters: [], gifts: [], relics: [], parked: {},
    leaf: 0, tide: 0, moon: rng.next() * 6.28, saidRoad: -9999, saidRain: 0, lastToll: null,
    leaves: [0, 0], scan: { n: 0, sum: 0, sq: 0, bare: 0 }, vitals: null, fresh: true,
  };
  for (const k in SAVED) s[k] = new SAVED[k][0](SAVED[k][1]);
  s.rng = rng.state();
  return s;
}

const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p = []; for (let i = 0; i < u.length; i += 32768) p.push(String.fromCharCode.apply(null, u.subarray(i, i + 32768))); return btoa(p.join('')); };
const unb64 = (t, C) => { const q = atob(t), u = new Uint8Array(q.length); for (let i = 0; i < u.length; i++) u[i] = q.charCodeAt(i); return new C(u.buffer); };

export function loadSim(str) {
  const s = JSON.parse(str);
  for (const k in SAVED) s[k] = unb64(s[k], SAVED[k][0]);
  return play(s);
}

// A desert left behind is kept coarsely: a few hundred kilobytes, fine enough that nobody will notice.
function park(s) {
  const o = { ...s, caravans: [], crews: [], swarm: null, ask: null }; for (const k of [...PURSE, ...Object.keys(SAVED)]) delete o[k];
  o.towns = s.towns.map((t) => ({ ...t, out: 0 }));
  o.pack = {
    d: b64(Uint16Array.from(s.H, (h, i) => Math.max(0, Math.min(65535, Math.round((h - s.B[i]) * 1024))))),
    w: b64(Int16Array.from(s.T, (v, i) => Math.max(-32000, Math.min(32000, Math.round((v - s.Z[i]) * 1024))))),
    ...Object.fromEntries(['tam', 'palm'].map((k) => [k, b64(Uint8Array.from(s[k], (v) => Math.min(255, Math.round(v * 200))))])),
  };
  return JSON.stringify(o);
}
function unpark(str, now) {
  const { pack, ...s } = JSON.parse(str), g = ground(s.world, s.seed); for (const k in SAVED) s[k] = new SAVED[k][0](SAVED[k][1]);
  unb64(pack.d, Uint16Array).forEach((v, i) => { s.H[i] = g.rock[i] + v / 1024; }); unb64(pack.w, Int16Array).forEach((v, i) => { s.T[i] = g.rest[i] + s.tide + v / 1024; });
  for (const w of s.walls) for (const i of w.cells) s.H[i] += w.h;
  for (const k of ['tam', 'palm']) unb64(pack[k], Uint8Array).forEach((v, i) => { s[k][i] = v / 200; });
  for (let i = 0; i < F * F; i++) s.seen[i] = s.H[((i / F | 0) * 2) * N + (i % F) * 2];
  Object.assign(s, { axis: -1, front: 0, set: false, row: 0, roads: {} });
  s.t += Math.max(0, Math.floor((now - s.t - AGE) / 1920)) * 1920; // 1920 ticks bring every rota round to the same place
  return s;
}
const AGE = 1800; // ticks a desert is played forward when you come back to it

function play(first) {
  let core = run(first);
  const go = (s, from, purse) => { for (const k of PURSE) s[k] = purse[k]; core = run(s, from); return core; };
  function travel(a) {
    const s = core.state, to = a.world; if (typeof to !== 'string' || !Object.hasOwn(WORLDS, to) || to === s.world || !s.charters.includes('road') || s.silver < FARE) return false;
    const gift = s.relics.find((r) => r.n === a.relic), cargo = gift ? { relic: gift } : Object.hasOwn(CUSTOMS, a.custom ?? '') && s.towns.some((t) => t.customs.includes(a.custom)) ? { custom: a.custom } : {};
    const from = s.world, old = s.parked[to], purse = Object.fromEntries(PURSE.map((k) => [k, s[k]])); purse.silver -= FARE;
    purse.parked = { ...s.parked, [from]: park(s) }; delete purse.parked[to];
    if (gift) purse.relics = s.relics.filter((r) => r !== gift);
    const now = s.t, next = old ? unpark(old, now) : begin(to, s.seed, s.ablate, Math.max(0, now - HISTORY[1]));
    go(next, from, purse); if (old) while (core.state.t < now) core.tick();
    core.arrive(from, cargo, !old); return true;
  }
  return {
    get state() { return core.state; }, tick: () => core.tick(), price, priceOf: (id) => core.priceOf(id), year: () => core.year(), metrics: () => core.metrics(), drainEvents: () => core.drainEvents(),
    actions: () => core.actions(), act: (id, a) => (id === 'travel' ? travel(a ?? {}) : core.act(id, a)), shock: (k) => core.shock(k), progress: () => core.progress(), save: () => core.save(),
  };
}

function run(s, from) {
  const W = WORLDS[s.world], G0 = ground(s.world, s.seed), LINES = W.lines;
  const { H, T } = s, rest = G0.rest, Z = rest.slice(), B = G0.rock.slice(), hold = new Float32Array(N * N), route = makeRouter(s.cost), ease = new Float32Array(G * G);
  for (const [k, v] of Object.entries({ B, Z, hold, ease, route })) Object.defineProperty(s, k, { value: v, enumerable: false, configurable: true }); // follow from the rest, so saves leave them out
  if (s.fresh) { for (let i = 0; i < N * N; i++) H[i] = B[i] + G0.sand[i]; T.set(Z); }
  for (let i = 0; i < G * G; i++) Z[i] = rest[i] + s.tide;
  const rng = makeRng(s.rng), off = Object.fromEntries(s.ablate.map((k) => [k, true]));
  let events = [];
  const year = () => START + Math.floor(s.t / YEAR);
  const say = (type, text, x, y, more) => {
    events.push({ type, text, x: x / N, y: y / N, t: s.t, ...more });
    s.log.push({ year: year(), type, text, x: x / N, y: y / N }); if (s.log.length > 160) s.log.splice(0, 40);
  };
  const sand = makeSand(s, off, W.sand), land = makeLand(s, rng, off, W.lakes, W.leaf), folk = makePeople(s, rng, off, land, say), asks = makeAsks(s, rng, folk, say); folk.asks = asks;
  masonry(); ways();
  for (let i = 0; i < F * F; i++) land.pinDown(i);

  function masonry() { B.set(G0.rock); for (const w of s.walls) for (const i of w.cells) B[i] += w.h; }
  function ways() { // cairns and inns draw the caravans
    ease.fill(1);
    const pull = (p, r, k) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const i = (((p.y / K | 0) + y) & GM) * G + (((p.x / K | 0) + x) & GM); ease[i] = Math.min(ease[i], x || y ? (k + 1) / 2 : k); } };
    for (const c of s.cairns) if (c.up) pull(c, 2, 0.35);
    for (const c of s.inns) pull(c, 2, 0.45);
  }

  const SEASON = {
    steady: (a) => `One wind now, the ${a}. The sand lines up in waves before it.`,
    double: () => 'Two winds take turns. The waves are being combed into long ridges.',
    triple: () => 'Three winds, and none of them wins. The sand is climbing into stars.',
  };
  function blow() { // once per sweep: which way, how hard
    const w = s.wind;
    if (--w.era <= 0) {
      const first = !w.kind; if (!w.moods?.length) w.moods = W.winds.slice();
      if (first) for (let k = rng.int(w.moods.length); k > 0; k--) w.moods.splice(rng.int(w.moods.length), 1); // every desert begins at its own point of the round
      const fit = w.moods.filter((k) => k !== w.kind), next = rng.pick(fit.length ? fit : w.moods); w.moods.splice(w.moods.indexOf(next), 1);
      const fresh = next !== w.kind; w.kind = next; w.era = Math.ceil((W.era[0] + rng.int(W.era[1])) * (first ? rng.range(0.15, 1) : 1));
      w.want = next === 'steady' ? rng.range(0.35, 0.75) : rng.range(1.7, 2.25); w.turn = rng.gauss() * W.turn; w.side = 0;
      if (fresh && W.winds.length > 1) say('season', SEASON[next](windName(w.base, s.world)), N / 2, N / 2);
    }
    w.split += (w.want - w.split) * 0.03;
    w.base += w.turn + rng.gauss() * 0.008;
    if (--w.spell <= 0) {
      w.spell = w.kind === 'steady' ? 6 + rng.int(20) : w.kind === 'double' ? 8 + rng.int(10) : 10 + rng.int(14);
      w.side = w.kind === 'triple' ? (w.side + 1 + rng.int(2)) % 3 : w.kind === 'double' ? 1 - w.side : rng.int(2);
    }
    let a = w.base + (w.kind === 'triple' ? (w.side * 2 * Math.PI) / 3 : (w.side - 0.5) * w.split) + rng.gauss() * 0.05, p = 0.75 + 0.5 * rng.next();
    if (off.wander) a = 0.7;
    if (s.turned) { a = s.turned.a; p = 1.25; if (--s.turned.left <= 0) s.turned = null; }
    if (s.storm > 0) { p *= s.gale; if (!off.wander) a += s.slant; if (--s.storm === 0) say('calm', 'The dust comes down. Everything has moved a little.', N / 2, N / 2); }
    else if (rng.chance(W.gale[0])) { s.storm = 9 + rng.int(12); s.gale = 2.1; s.slant = (rng.chance(0.5) ? 1 : -1) * W.gale[1] * rng.range(0.6, 1.1); const n = windName(a + s.slant, s.world); say('storm', `${/^[AEIOU]/.test(n) ? 'An' : 'A'} ${n} storm. The sun goes out.`, N / 2, N / 2); }
    s.blows = a; s.push.x += (Math.cos(a) * p - s.push.x) * 0.025; s.push.y += (Math.sin(a) * p - s.push.y) * 0.025;
    s.windNow = windName(a, s.world);
    sand.turn(Math.cos(a), Math.sin(a), p, hold);
  }

  function climate() { // once a year
    s.rain += (1 - s.rain) * 0.08 + rng.gauss() * 0.1;
    if (s.rain < 0.05) s.rain = 0.05;
    if (W.tide && !off.recharge) { s.moon += 0.085 + 0.05 * rng.gauss(); const d = (Math.sin(s.moon) * W.tide - s.tide) * 0.3; s.tide += d; for (let i = 0; i < G * G; i++) { Z[i] = rest[i] + s.tide; T[i] += d; } }
    if (!off.recharge && rng.chance(0.05 * s.rain)) shower(rng.next() * N, rng.next() * N, rng.range(4, 9), 0.6);
    for (let i = 0; i < G * G; i++) if (s.wet[i] > 0.01) s.wet[i] *= 0.8; else s.wet[i] = 0;
    for (const c of s.cairns) { const u = folk.sandAt(c.x, c.y, 1) < c.sand + 1.2; if (u !== c.up) c.up = u; c.age++; }
    s.cairns = s.cairns.filter((c) => c.age < 260);
    if (s.walls.length) { for (const w of s.walls) { w.h -= 0.016; for (const i of w.cells) H[i] -= 0.016; } s.walls = s.walls.filter((w) => w.h > 0.02); masonry(); }
    for (const w of s.wells) { w.age++; if (w.age === 4 || (w.age > 4 && w.age % 25 === 0)) settle(w); }
    s.wells = s.wells.filter((w) => !w.done && w.age < 120);
    for (const q of s.qanats) {
      q.age++; const a = folk.square(q.x, q.y), b = folk.square(q.x2, q.y2);
      q.clear = folk.sandAt(wrap(q.x + toward(q.x, q.x2) / 2), wrap(q.y + toward(q.y, q.y2) / 2), 2) < 7;
      if (q.clear) { const v = Math.max(0, Math.min(1.1, (T[a] - Z[a] + 3.2) * 0.4)); T[a] -= v; T[b] += v * 0.92; q.flow = v; } else q.flow = 0;
    }
    s.qanats = s.qanats.filter((q) => q.age < 300);
    for (const i of s.inns) { i.age++; i.traffic *= 0.985; i.sand = folk.sandAt(i.x, i.y, 2) - i.base; }
    s.inns = s.inns.filter((i) => { if (i.sand > 1.6) { say('buried', 'A caravanserai goes under the sand.', i.x, i.y); return false; } if (i.age > 80 && i.traffic > 5 && folk.site(i.x, i.y) > 0) { folk.found(i.x, i.y, 50, 'the road'); return false; } return i.age < 400; });
    s.leaf *= 0.97;
    s.gain += (s.score - (s.lastScore ?? s.score) - s.gain) * 0.12; s.lastScore = s.score;
    if (!s.swarm && rng.chance(Math.min(0.025, 0.02 * Math.pow((s.vitals?.green ?? 0) / 4, 4)))) hatch();
    ways(); asks.yearly();
  }

  // ——— locusts come when there is most to eat, and go from thicket to thicket
  function crop(X, Y, step, keep) { let a = 0; for (let j = -8; j <= 8; j += step) for (let i = -8; i <= 8; i += step) if (i * i + j * j <= 64) { const q = (((Y >> 1) + j) & FM) * F + (((X >> 1) + i) & FM); a += s.tam[q]; s.tam[q] *= keep; } return a; }
  function thicket(x, y, far) { let top = -1, X = x, Y = y; for (let k = 0; k < 24; k++) { const u = wrap(x + rng.gauss() * far), v = wrap(y + rng.gauss() * far), a = crop(u, v, 2, 1); if (a > top) { top = a; X = u; Y = v; } } return { x: X, y: Y }; }
  function hatch() {
    const to = thicket(rng.next() * N, rng.next() * N, 90), t = s.towns.slice().sort((a, b) => dist(a, to.x, to.y) - dist(b, to.x, to.y))[0];
    s.swarm = { x: wrap(to.x - s.cos * 40), y: wrap(to.y - s.sin * 40), to, stops: 7, sat: 0 };
    say('locusts', `Locusts${t ? ` over ${t.name}` : ''}. They leave the wood and the stones.`, to.x, to.y);
  }
  function swarm(w) {
    const dx = toward(w.x, w.to.x), dy = toward(w.y, w.to.y), d = Math.hypot(dx, dy);
    if (d > 1.5) { const v = Math.min(d, 1.3); w.x = wrap(w.x + (dx / d) * v); w.y = wrap(w.y + (dy / d) * v); return; }
    crop(w.x, w.y, 1, 0.925); w.sat++;
    if (w.sat === 4) for (const t of s.towns) if (dist(t, w.x, w.y) < 18) t.stock[1] *= 0.4;
    if (w.sat >= 24) { w.sat = 0; if (--w.stops <= 0) s.swarm = null; else w.to = thicket(w.x, w.y, 30); }
  }

  function settle(w) {
    const deep = folk.rockAt(w.x, w.y, 1) - T[folk.square(w.x, w.y)];
    if (deep > 4.2) { w.done = true; say('dry', 'The diggers strike dry rock.', w.x, w.y); return; }
    if (deep < 0.1 || folk.sandAt(w.x, w.y, 3) > 1.5) return;
    if (s.towns.some((t) => dist(t, w.x, w.y) < 16)) { w.done = true; return; }
    w.done = true; const t = folk.found(w.x, w.y, 70, ''); t.well = deep + 1.4;
  }
  function shower(x, y, r, k) {
    for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) {
      const f = Math.exp(-2 * (i * i + j * j) / (r * r)), g = (((y / K | 0) + j) & GM) * G + (((x / K | 0) + i) & GM);
      T[g] += k * f; s.wet[g] = Math.min(1, s.wet[g] + f);
    }
    s.shower = { x: x / N, y: y / N, r: r / G, t: s.t };
    if (s.t - s.saidRain > 6 * YEAR) { s.saidRain = s.t; say('rain', 'Rain. The hollows will be green for a while.', x, y); }
  }

  // ——— crews with baskets, working their way along a line
  function haul(c) {
    c.left--; if (c.left % 4) return c.left > 0;
    const k = (Math.sin(c.left * 0.21) + 1) / 2, x = Math.round(c.x + c.dx * k), y = Math.round(c.y + c.dy * k); let m = 0;
    folk.disc(x, y, 2.3, (i) => { const o = H[i] - B[i] - 0.04; if (o > 0) { const q = Math.min(o, 0.05 + 0.05 * Math.min(4, o)); H[i] -= q; m += q; } });
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) H[folk.cell(x + c.ox + u, y + c.oy + v)] += m / 25;
    c.moved += m; return c.left > 0;
  }
  function tip(x, y) { // where a crew empties its baskets: low, near, and away from people
    let best = null, top = 1e9;
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, u = Math.round(Math.cos(a) * 9), v = Math.round(Math.sin(a) * 9), q = folk.sandAt(x + u, y + v, 2) - 0.8 * Math.min(22, ...s.towns.map((t) => dist(t, wrap(x + u), wrap(y + v)))) - 1.5 * (Math.cos(a) * s.push.x + Math.sin(a) * s.push.y); if (q < top) { top = q; best = { ox: u, oy: v }; } }
    return best;
  }

  function survey(y0, y1) {
    const c = s.scan; let sum = 0, sq = 0, bare = 0;
    for (let y = y0; y < y1; y++) for (let x = y & 1, r = y * N; x < N; x += 2) { const d = H[r + x] - B[r + x]; sum += d; sq += d * d; if (d < 0.06) bare++; }
    c.sum += sum; c.sq += sq; c.bare += bare; c.n += (y1 - y0) * N / 2;
  }
  function reckon() {
    const c = s.scan, m = c.sum / c.n, u = s.vitals;
    let wells = 0, dear = 0; const n = s.towns.length || 1;
    for (const t of s.towns) { const i = folk.square(t.x, t.y); wells += Z[i] - T[i]; for (let g = 0; g < 4; g++) if (g !== t.make) dear += price(t, g) / WORTH[g] / 3; }
    const now = {
      relief: Math.sqrt(Math.max(0, c.sq / c.n - m * m)) * 8, bare: c.bare / c.n, green: (100 * s.leaves[1]) / (F * F),
      wells: (wells / n) * 8, people: s.towns.reduce((a, t) => a + t.pop, 0), prices: s.towns.length ? dear / n : 1, roads: s.caravans.length, standing: s.towns.length ? n / s.towns.reduce((a, t) => a + 1 / ((s.t - t.born) / YEAR + 20), 0) - 20 : 0,
    };
    if (u) { for (const k of ['relief', 'bare', 'green', 'people', 'standing']) u[k] = now[k]; for (const k of ['prices', 'roads', 'wells']) u[k] += (now[k] - u[k]) * 0.09; }
    else s.vitals = now;
    s.scan = { n: 0, sum: 0, sq: 0, bare: 0 };
  }

  function windsweep(lines) {
    while (lines > 0) {
      if (s.front === 0 && !s.set) { blow(); s.set = true; }
      const n = Math.min(lines, N - s.front);
      sand.blow(n, hold); lines -= n; if (s.front === 0) s.set = false;
    }
  }
  function tick() {
    s.t++;
    windsweep(LINES);
    const y1 = Math.min(N, s.row + LINES);
    sand.slide(s.row, y1); survey(s.row, y1);
    s.row = y1 & M; if (s.row === 0) reckon();
    land.water(s.t & GM); land.footing(s.t & GM); land.plants(s.t & FM);
    if (s.swarm) swarm(s.swarm);
    if (s.crews.length) s.crews = s.crews.filter(haul);
    if (s.t % YEAR === 0) climate();
    folk.tick();
  }

  if (s.fresh) {
    delete s.fresh;
    const keep = Object.fromEntries(PURSE.map((k) => [k, s[k]]));
    for (let k = 0; k < HISTORY[0]; k++) { windsweep(N); sand.slide(0, N); }
    s.storm = 0;
    for (let i = 0; i < F * F; i++) s.seen[i] = H[((i / F | 0) * 2) * N + (i % F) * 2];
    for (let r = 0; r < G; r++) land.footing(r);
    for (let k = 0; k < 7; k++) { const p = folk.seek(rng.next() * N, rng.next() * N, 70); if (p) folk.found(p.x, p.y, 90 + rng.int(160), '').born -= Math.round(Math.min(360, -160 * Math.log(1 - rng.next()))) * YEAR; }
    for (let k = 0; k < HISTORY[1]; k++) tick();
    Object.assign(s, keep, { storm: 0, ask: null, askNext: s.t, lastScore: keep.score, gain: from ? keep.gain : 6 }); events = []; asks.yearly();
  }

  // ——— the player
  const unit = (v) => { v = +v; return Number.isFinite(v) ? (((v % 1) + 1) % 1) * N : N / 2; };
  const priceOf = (id) => { const T = TOOLS[id]; return s.gifts.includes(id) ? 0 : Math.round(T.cost * (1 + T.each * T.count(s))); };
  const line = (x, y, x2, y2, max, f) => {
    let dx = toward(x, x2), dy = toward(y, y2); const d = Math.hypot(dx, dy) || 1, k = Math.min(1, max / d); dx *= k; dy *= k;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5)); for (let i = 0; i <= n; i++) f(wrap(x + (dx * i) / n), wrap(y + (dy * i) / n));
    return { x: wrap(x + dx), y: wrap(y + dy), dx, dy };
  };
  const DO = {
    clear(x, y, x2, y2) { const e = line(x, y, x2, y2, 14, () => {}); s.crews.push({ id: s.nextId++, x, y, dx: e.dx, dy: e.dy, ...tip(wrap(x + e.dx / 2), wrap(y + e.dy / 2)), left: 150, moved: 0 }); return true; },
    cairn(x, y) { s.cairns.push({ id: s.nextId++, x, y, sand: folk.sandAt(x, y, 1), up: true, age: 0 }); ways(); return true; },
    tamarisk(x, y, x2, y2) { line(x, y, x2, y2, 26, (a, b) => { const i = ((b >> 1) & FM) * F + ((a >> 1) & FM); if (s.tam[i] < 0.4) { s.tam[i] = 0.4; s.leaf++; } }); return true; },
    well(x, y) { s.wells.push({ id: s.nextId++, x, y, age: 0 }); return true; },
    dig(x, y) {
      const r = s.ruins.filter((q) => q.relics.length && dist(q, x, y) < 16).sort((a, b) => dist(a, x, y) - dist(b, x, y))[0], h = s.towns.filter((t) => t.pop > 40).sort((a, b) => dist(a, r?.x, r?.y) - dist(b, r?.x, r?.y))[0];
      if (!r || !h || s.caravans.some((c) => c.ruin === r.id)) return false;
      h.pop -= 12; return folk.depart({ kind: 'dig', from: h, x: h.x, y: h.y, to: r, toId: r.id, ruin: r.id, n: 6, pop: 12, home: h.id, homeName: h.name });
    },
    wall(x, y, x2, y2) {
      const cells = new Set(); line(x, y, x2, y2, 18, (a, b) => { cells.add((b & M) * N + (a & M)); cells.add((b & M) * N + ((a + 1) & M)); });
      const w = { id: s.nextId++, h: 1.6, cells: [...cells] }; for (const i of w.cells) H[i] += 1.6; s.walls.push(w); masonry(); return true;
    },
    nomads(x, y) { s.bands.push({ id: s.nextId++, x, y, tx: x, ty: y, herd: 40, stay: 60, age: 0 }); return true; },
    inn(x, y) { if (s.towns.some((t) => dist(t, x, y) < 9) || s.inns.some((t) => dist(t, x, y) < 9)) return false; s.inns.push({ id: s.nextId++, x, y, base: folk.sandAt(x, y, 2), sand: 0, traffic: 0, age: 0 }); ways(); return true; },
    qanat(x, y, x2, y2) { const e = line(x, y, x2, y2, 60, () => {}); if (dist({ x, y }, e.x, e.y) < 8) return false; s.qanats.push({ id: s.nextId++, x, y, x2: e.x, y2: e.y, age: 0, flow: 0, clear: true }); return true; },
    fair(x, y) { const t = s.towns.slice().sort((a, b) => dist(a, x, y) - dist(b, x, y))[0]; if (!t || dist(t, x, y) > 20 || t.fair > s.t) return false; t.fair = s.t + 8 * YEAR; for (const o of s.towns) if (o !== t) o.know[t.id] = [0, 1, 2, 3].map((g) => price(t, g) * 1.3); say('fair', `A fair is called at ${t.name}.`, t.x, t.y); return true; },
    rain(x, y) { shower(x, y, 8, 1.3); s.rain = Math.max(0.05, s.rain - 0.45); return true; },
    wind(x, y, x2, y2) { const dx = toward(x, x2), dy = toward(y, y2); s.turned = { a: dx || dy ? Math.atan2(dy, dx) : 0, left: 34 }; return true; },
  };
  const has = (id) => Object.hasOwn(FREE, id) || s.charters.includes(id);

  return {
    state: s, tick, priceOf, year,
    metrics: () => ({ ...s.vitals }),
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const next = CHARTERS[s.charters.length], out = [];
      if (next) out.push({ id: 'charter', label: `Charter: ${next.title}`, cost: next.cost, ready: s.silver >= next.cost, note: next.note, grants: next.id });
      for (const id in TOOLS) if (has(id)) { const cost = priceOf(id); out.push({ id, label: TOOLS[id].label, note: FREE[id] ?? CHARTERS.find((c) => c.id === id).note, cost, ready: s.silver >= cost && TOOLS[id].count(s) < TOOLS[id].max }); }
      return out;
    },
    act(id, a) {
      a = a ?? {};
      if (id === 'charter') { const c = CHARTERS[s.charters.length]; if (!c || s.silver < c.cost) return false; s.silver -= c.cost; s.charters.push(c.id); if (TOOLS[c.id]) s.gifts.push(c.id); say('charter', `Granted: ${c.title}.`, N / 2, N / 2); return true; }
      if (id === 'refuse') return asks.refuse();
      if (!Object.hasOwn(TOOLS, id) || !has(id)) return false;
      const cost = priceOf(id); if (s.silver < cost || TOOLS[id].count(s) >= TOOLS[id].max) return false;
      const x = unit(a.x), y = unit(a.y); if (!DO[id](x, y, unit(a.x2 ?? a.x), unit(a.y2 ?? a.y))) return false;
      s.silver -= cost; if (!cost) s.gifts = s.gifts.filter((g) => g !== id); asks.helped(id, id === 'qanat' ? unit(a.x2) : x, id === 'qanat' ? unit(a.y2) : y); return true;
    },
    arrive(from, cargo, first) { // the long caravan comes in, with the one thing it carries
      const p = folk.seek(rng.next() * N, rng.next() * N, 90) ?? { x: rng.next() * N, y: rng.next() * N }, r = cargo.relic, t = folk.found(p.x, p.y, 160, WORLDS[from].title.replace('The', 'the'), { name: r && !/^the /.test(r.at) ? r.at : undefined, make: r?.good >= 0 ? r.good : undefined });
      t.kin = { from, what: r?.what ?? null, custom: cargo.custom ?? null }; if (cargo.custom && !t.customs.includes(cargo.custom)) t.customs.push(cargo.custom); if (r) { if (r.good >= 0) t.art = 1.6; else t.vow = true; }
      say(first ? 'arrival' : 'homecoming', `The long caravan from ${WORLDS[from].title.replace('The', 'the')} comes in and builds ${t.name}${r ? ` around a ${r.what}` : cargo.custom ? `. Its people know how ${CUSTOMS[cargo.custom].how}` : ''}.`, t.x, t.y);
    },
    shock(k) {
      if (k === 'storm') { s.storm = 50; s.gale = 2.8; s.slant = 0; folk.lose(0.95, true); s.vitals.roads = s.caravans.length; for (const t of s.towns) t.pop *= 0.7; for (let i = 0; i < F * F; i++) s.palm[i] *= 0.4; say('storm', 'A storm like none in the ledger.', N / 2, N / 2); }
      if (k === 'drought') { s.rain = 0.05; for (let i = 0; i < G * G; i++) T[i] -= 1.8; s.vitals.wells += 14.4; say('drought', 'The wells sink. No rain is written this year.', N / 2, N / 2); }
      if (k === 'plague') { for (const t of s.towns) t.pop *= 0.22; folk.lose(0.5); say('plague', 'Three in four are dead. The caravans stand in the road.', N / 2, N / 2); }
    },
    progress: () => ({ score: s.score, unlocks: s.charters.slice(), collection: s.found }),
    save() { const o = { ...s, rng: rng.state() }; for (const k in SAVED) o[k] = b64(s[k]); return JSON.stringify(o); },
  };
}

export const bots = {
  greedy(sim, rng) {
    const s = sim.state, go = Object.fromEntries(sim.actions().filter((a) => a.ready).map((a) => [a.id, a]));
    if (go.charter) return sim.act('charter');
    const held = CHARTERS.slice(0, s.charters.length).reduce((a, c) => a + c.cost, 0), next = s.charters.length < CHARTERS.length;
    const spare = (id) => go[id] && (!next || s.score * 0.8 - held - s.silver + go[id].cost < 0.35 * s.score); // two thirds is saved for the next charter
    const T = s.towns.length ? rng.pick(s.towns) : null, u = (v) => v / N, q = s.ask;
    if (q && !q.help) {
      if (q.kind === 'road' && go.cairn) return sim.act('cairn', { x: u(q.x), y: u(q.y) });
      if (q.kind === 'well' && go.rain) return sim.act('rain', { x: u(q.x), y: u(q.y) });
      if (q.kind === 'town' && go.clear) { const l = Math.hypot(q.wind.x, q.wind.y), a = q.wind.x / l, b = q.wind.y / l, d = Math.min(18, q.far + 6), x = q.x - a * d, y = q.y - b * d; return sim.act('clear', { x: u(x + b * 7), y: u(y - a * 7), x2: u(x - b * 7), y2: u(y + a * 7) }); }
    }
    if (spare('dig')) { const r = s.ruins.filter((q) => q.relics.length > 1).sort((a, b) => a.lost - b.lost)[0]; if (r && s.t - r.lost > 40 * YEAR && sim.act('dig', { x: u(r.x), y: u(r.y) })) return; }
    if (!T) { if (go.well) sim.act('well', { x: rng.next(), y: rng.next() }); return; }
    const c = Math.cos(s.blows), n = Math.sin(s.blows), X = T.x - c * 9, Y = T.y - n * 9;
    if (spare('tamarisk') && rng.chance(0.25)) return sim.act('tamarisk', { x: u(X - n * 8), y: u(Y + c * 8), x2: u(X + n * 8), y2: u(Y - c * 8) });
    if (spare('well') && s.towns.length < 9 && rng.chance(0.2)) { let b = null, top = -9; for (let k = 0; k < 40; k++) { const x = rng.int(N), y = rng.int(N), i = (y >> 2) * G + (x >> 2), v = s.T[i] - s.H[y * N + x] - 0.6 * (s.H[y * N + x] - s.B[y * N + x]); if (v > top && s.towns.every((t) => dist(t, x, y) > 24)) { top = v; b = { x: u(x), y: u(y) }; } } if (b) return sim.act('well', b); }
    if (spare('fair') && rng.chance(0.05)) return sim.act('fair', { x: u(T.x), y: u(T.y) });
    if (spare('inn') && rng.chance(0.1)) { const o = rng.pick(s.towns); return sim.act('inn', { x: u(wrap(T.x + toward(T.x, o.x) / 2)), y: u(wrap(T.y + toward(T.y, o.y) / 2)) }); }
    if (spare('nomads') && rng.chance(0.05)) return sim.act('nomads', { x: rng.next(), y: rng.next() });
    if (spare('rain') && T.water < 0.7) return sim.act('rain', { x: u(T.x), y: u(T.y) });
  },
  griefer(sim, rng) {
    const s = sim.state, ready = sim.actions().filter((a) => a.ready); if (!ready.length) return;
    const T = s.towns.length ? rng.pick(s.towns) : { x: 9, y: 9 }, a = rng.pick(ready), u = (v) => v / N;
    sim.act(a.id, { x: u(T.x + rng.range(-6, 6)), y: u(T.y + rng.range(-6, 6)), x2: u(T.x + rng.range(-20, 20)), y2: u(T.y + rng.range(-20, 20)) }); // drain, wall in and bury every town
  },
};
