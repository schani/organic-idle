import { makeRng } from '../../shared/rng.js';
import { W, H, N, SG, CM, HOSTS, makeWorld, genusIndex } from './hosts.js';
export { W, H, N, SG, HOSTS };

const REACH = .068; // how far from its own shape an antibody still binds
const TPS = 3, DT = .5; // a tick is half a second of the drop's own time, which runs faster than ours
export const PACE = TPS * DT;
const PM = 640, IM = 300, BM = 56, GM = 14;

export const KINDS = ['swarmer', 'waxcoat', 'hijacker'];
export const MACRO = 0, NEUTRO = 1, BCELL = 2, TREG = 3, SENTRY = 4, KILLER = 5, PHAGE = 6;
export const MASK = 1, STOW = 2; // tricks a strain can inherit
export const CAUSES = ['antibody', 'engulfed', 'swarmed', 'starved', 'crowded', 'heat', 'phage', 'killer', 'spent', 'sacrifice', 'swept'];
const NCAUSE = CAUSES.length;

//             eats   upkeep  speed  harm   sleeps  resists  mutates
const K = [
  { eat: .030, up: .0062, v: .42, harm: .0052, sleep: .021, wax: .5, mu: .48 },
  { eat: .028, up: .0032, v: .07, harm: .0045, sleep: .023, wax: .85, mu: .42 },
  { eat: 0, up: .013, v: .34, harm: 0, sleep: 0, wax: .55, mu: .54 },
];

export const meta = {
  id: 'milieu', title: 'Milieu', tagline: 'A crowded drop of living tissue, defending itself.',
  ticksPerSecond: TPS, warmup: 3600, botEvery: 10, offlineCap: 8 * 3600,
  vitals: {
    tissue: { lo: 0.12, hi: .95, desc: 'living, healthy tissue' },
    oxygen: { lo: 0.27, hi: 0.62, desc: 'oxygen reaching the cells' },
    invaders: { lo: 5, hi: 480, desc: 'invaders, awake and asleep' },
    strains: { lo: 3, hi: 62, desc: 'strains alive, awake or asleep' },
    friends: { lo: 0.07, hi: .72, desc: 'friendly cover in the crypts' },
    mix: { lo: 1.5, hi: 3, desc: 'how evenly the friendly kinds share' },
    alarm: { lo: 0.0004, hi: .85, desc: 'inflammation' },
    cover: { lo: 0.015, hi: 0.63, desc: 'share of all shapes that antibody holds' },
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
  worlds: {
    leaf: { title: 'Leaf', desc: 'No wandering cells. Each cell guards itself, dies to stop a blight, and passes its shape to the neighbours.', vitals: {
      tissue: { lo: .1, hi: .93, desc: 'living green tissue' }, oxygen: { lo: .22, hi: .9, desc: 'light reaching the cells' }, invaders: { lo: 20, hi: 550, desc: 'invaders, awake and asleep' }, strains: { lo: 8, hi: 80, desc: 'strains alive, awake or asleep' },
      friends: { lo: .12, hi: .68, desc: 'friendly cover in the air spaces' }, mix: { lo: 1.4, hi: 3, desc: 'how evenly the friendly kinds share' }, alarm: { lo: .006, hi: .45, desc: 'warning in the sap' }, cover: { lo: .01, hi: .46, desc: 'share of all shapes some cells watch for' },
    } },
    gill: { title: 'Gill', desc: 'Sea water runs past thin plates. It brings breath and strangers, and carries off whatever does not hold on.', vitals: {
      tissue: { lo: .36, hi: 1, desc: 'living, healthy plates' }, oxygen: { lo: .2, hi: .9, desc: 'oxygen reaching the cells' }, invaders: { lo: 5, hi: 620, desc: 'invaders, awake and asleep' }, strains: { lo: 2, hi: 72, desc: 'strains alive, awake or asleep' }, cover: { lo: .05, hi: .72, desc: 'share of all shapes that antibody holds' },
      friends: { lo: .03, hi: .3, desc: 'friendly slime on the plates' }, mix: { lo: 1.8, hi: 3, desc: 'how evenly the friendly kinds share' },
    } },
  },
};

export const LEARN = [
  { id: 'feed', cost: 100 },
  { id: 'show', cost: 200 },
  { id: 'sentry', cost: 400 },
  { id: 'soothe', cost: 650 },
  { id: 'weaver', cost: 900 },
  { id: 'warm', cost: 1150 },
  { id: 'killer', cost: 1400 },
  { id: 'sprout', cost: 1600 },
  { id: 'phage', cost: 1800 },
  { id: 'follicle', cost: 2000 },
  { id: 'vial', cost: 2200 },
];
export const VIALS = 3;
const TOOLS = {
  call: { cost: 3, tire: .5 }, feed: { cost: 8, tire: .7 }, show: { cost: 30, tire: 1.4 },
  soothe: { cost: 8, tire: .6 }, warm: { cost: 10, tire: .9 }, sprout: { cost: 90, tire: 1.4 },
  phage: { cost: 40, tire: 1.6 }, follicle: { cost: 220, tire: 1.6 }, prune: { cost: 14, tire: .5 }, shed: { cost: 14, tire: .6 },
  vial: { cost: 500, tire: 1 },
};
// What earns a plate: [least worth telling, how it is counted]. The bar rises with each plate and sinks again over a day.
export const DEEDS = {
  siege: 70, ruin: 16, sleeper: 1500, runner: 4, stowaway: 2, masked: 16, hybrid: 12, returner: 14, prisoner: 2400, foretold: 6, elder: 3600, heir: 34, first: 1,
};
const CARRY = ['vigour', 'earned', 'known', 'guide', 'plates', 'ends', 'bars', 'vials', 'sid', 'ids', 'trips', 'gone'];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (v, d) => (typeof v !== 'symbol' && v !== null && v !== '' && Number.isFinite(+v) ? +v : d);
const frac = (v) => { try { return clamp(num(v, .5), 0, 1); } catch { return .5; } };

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
const F32 = Float32Array;
const AGENT = {
  p: [PM, { x: F32, y: F32, vx: F32, vy: F32, e: F32, sx: F32, sy: F32, coat: F32, kind: Int8Array, st: Int8Array, strain: Int16Array, age: F32, id: Int32Array }],
  m: [IM, { x: F32, y: F32, vx: F32, vy: F32, type: Int8Array, life: F32, busy: F32, fed: F32, sx: F32, sy: F32, id: Int32Array, load: F32, ls: Int16Array }],
};
const CELL = { hp: F32, size: F32, vir: F32, vsx: F32, vsy: F32, hurt: F32, vst: Int16Array, lat: Int8Array, born: F32, old: F32, rot: F32, rx: F32, ry: F32, sus: F32 };

function fresh(seed, host, ablate = []) {
  const S = {
    v: 2, seed, host, t: 0, ablate, blood: 1, marrow: 1, drive: 0, vigour: 0, earned: 0, ids: 1, sid: 1, flow: 1, gut: 1, diet: 0, pn: 0, mn: 0,
    known: [], tire: {}, strains: [], guide: [], plates: 0, gone: 0, ends: Array(3 * NCAUSE).fill(0), bars: {}, clones: [], lumps: [], caps: [], nodes: [], calls: [], heirs: [],
    last: {}, due: 500, kinds: [], doors: [], asleep: 0, vac: 0, cross: 0, sap: 0, spent: 0, fever: 0, shade: [W * .3, 0], tide: .7, turn: 0, vials: [], seeds: [], shelf: {}, trips: 0,
  };
  for (const f of FIELDS) S[f] = new F32(N);
  for (const g of ['p', 'm']) { S[g] = {}; for (const [k, T] of Object.entries(AGENT[g][1])) S[g][k] = new T(AGENT[g][0]); }
  S.c = {};
  for (const [k, T] of Object.entries(CELL)) S.c[k] = new T(CM);
  S.ab = new F32(SG * SG); S.ag = new F32(SG * SG);
  const world = makeWorld(seed, host), rng = makeRng(world.seed);
  for (let i = 0; i < N; i++) {
    S.o2[i] = .5; S.food[i] = .25; S.calm[i] = .1;
    if (world.lum[i] > .3 && (!world.flow || world.hold[i] > .4)) {
      const y = (i / W | 0), x = i % W, a = Math.floor((x * 1.3 + y * .7) / 5 + rng.next()) % 3;
      for (let k = 0; k < 3; k++) S['f' + k][i] = world.lum[i] * (k === a ? .55 : .08);
    }
  }
  for (let i = 0; i < world.nc; i++) { S.c.hp[i] = rng.range(.75, 1); S.c.size[i] = 1; S.c.vst[i] = -1; S.c.born[i] = -rng.range(0, 4000); S.c.old[i] = rng.range(300, 9000); S.c.rx[i] = rng.next(); S.c.ry[i] = rng.next(); }
  if (host !== 'home') { S.known = LEARN.map((q) => q.id); S.vigour = 400; }
  const drop = wrap(S, rng, world);
  drop.start();
  return drop;
}
function thaw(str) {
  const S = JSON.parse(str);
  if (S.v !== 2) throw new Error('an older drop');
  for (const f of FIELDS) S[f] = unb64(S[f], F32, N);
  for (const g of ['p', 'm']) for (const [k, T] of Object.entries(AGENT[g][1])) S[g][k] = unb64(S[g][k], T, AGENT[g][0]);
  for (const [k, T] of Object.entries(CELL)) S.c[k] = unb64(S.c[k], T, CM);
  S.ab = unb64(S.ab, F32, SG * SG); S.ag = unb64(S.ag, F32, SG * SG);
  const rng = makeRng(S.rng);
  delete S.rng;
  return wrap(S, rng, makeWorld(S.seed, S.host));
}

export const createSim = ({ seed = 1, ablate = [], world } = {}) => journey(fresh(seed, Object.hasOwn(HOSTS, world ?? '') ? world : 'home', ablate));
export const loadSim = (str) => journey(thaw(str));

// Holds the drop in view and the others on the shelf; moving swaps them.
function journey(cur) {
  function travel(args) {
    let to = args && typeof args === 'object' ? args.world : undefined;
    if (typeof to !== 'string' || !Object.hasOwn(HOSTS, to)) return false;
    const S = cur.state;
    if (to === S.host || !S.known.includes('vial')) return false;
    const shelf = S.shelf, bag = Object.fromEntries(CARRY.map((k) => [k, S[k]])), from = S.host;
    S.shelf = {}; for (const k of ['guide', 'known', 'vials']) S[k] = [];
    shelf[from] = cur.save();
    const next = shelf[to] ? thaw(shelf[to]) : fresh(S.seed, to);
    delete shelf[to];
    const T = next.state, floor = [T.sid, T.ids];
    Object.assign(T, bag, { shelf, trips: bag.trips + 1 });
    T.sid = Math.max(T.sid, floor[0]); T.ids = Math.max(T.ids, floor[1]);
    cur = next;
    cur.pour(from);
    return true;
  }
  const pass = (k) => (...a) => cur[k](...a);
  return {
    get state() { return cur.state; }, get world() { return cur.world; }, get mem() { return cur.mem; },
    act: (id, args) => { try { return String(id) === 'travel' ? travel(args) : cur.act(id, args); } catch (e) { if (e instanceof TypeError && (typeof id === 'symbol' || typeof id === 'object')) return false; throw e; } },
    ...Object.fromEntries(['tick', 'metrics', 'actions', 'shock', 'drainEvents', 'progress', 'save', 'cover', 'look', 'strain'].map((k) => [k, pass(k)])),
  };
}

function wrap(S, rng, world) {
  const { ves, lum, own, vcells, lcells, near, slots, cg, inside, nc, fit, hills, hold, flow, P } = world;
  const { o2, alarm, calm, food, fibre, scent, heat, serum, f0, f1, f2, weave, p, m, c, ab, ag } = S;
  const hurt = c.hurt;                      // damage taken since the last tissue step
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, S.ablate.includes(f)]));
  const tmp = new F32(N), row = new F32(SG);
  const per = new F32(N);                   // blood supply per field cell
  const headP = new Int16Array(N), nextP = new Int16Array(PM);
  const headM = new Int16Array(N), nextM = new Int16Array(IM);
  const dread = new Int16Array(N);          // the nearest hungry white cell, by index + 1
  const mem = new F32(SG * SG);             // memory cover, for the chart and the vital
  let events = [];
  const nIn = inside.filter(Boolean).length;
  const secs = () => S.t / TPS;
  const say = (type, d = {}) => { if (events.length < 400) events.push({ type, t: secs(), ...d }); };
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
  // Running water drags what is dissolved in it.
  const wetI = flow ? Int32Array.from(lcells.filter((i) => flow.u[i] || flow.v[i])) : [], nw = wetI.length, wetA = new Int32Array(nw), wetB = new Int32Array(nw), wetU = new F32(nw), wetV = new F32(nw);
  for (let k = 0; k < nw; k++) {
    const i = wetI[k], x = i % W, y = i / W | 0, a = flow.u[i] > 0 ? (x ? i - 1 : -1) : (x < W - 1 ? i + 1 : -1), b = flow.v[i] > 0 ? (y ? i - W : -1) : (y < H - 1 ? i + W : -1);
    wetA[k] = a < 0 || lum[a] > .5 ? a : i; wetB[k] = b < 0 || lum[b] > .5 ? b : i; wetU[k] = Math.abs(flow.u[i]); wetV[k] = Math.abs(flow.v[i]); // -1: open sea
  }
  function wash(f, inflow) {
    const c = .48 * S.tide;
    for (let k = 0; k < nw; k++) { const q = f[wetI[k]], a = wetA[k], b = wetB[k]; tmp[k] = q + c * (wetU[k] * ((a < 0 ? inflow : f[a]) - q) + wetV[k] * ((b < 0 ? inflow : f[b]) - q)); }
    for (let k = 0; k < nw; k++) f[wetI[k]] = tmp[k];
  }

  function fieldsA() {
    spread(o2, .2, 1);
    spread(alarm, P.cells ? .17 : .13, P.cells ? .988 : .982);
    spread(scent, .2, .95);
    spread(heat, .16, .9945);
    if (S.fever > .01) for (let i = 0; i < N; i++) heat[i] += .0026 * S.fever; // a body in trouble burns all over
    spread(serum, .16, .994);
    if (flow) { wash(o2, .9); wash(scent, 0); wash(serum, 0); }
    S.flow += (1 - S.flow) * .006 + (rng.next() - .5) * .05; // small vessels open and close as they please
    const sup = .1 * S.blood * S.flow * (flow ? .12 : 1);
    if (P.cells) return lightA();
    for (let i = 0; i < N; i++) {
      const s = own[i], live = s >= 0 ? c.hp[s] * c.size[s] : 0, h = heat[i], a = alarm[i], o = o2[i];
      o2[i] = o + per[i] * sup * (1.05 - o) - o / (o + .12) * (.0011 + .0036 * live) * (1 + .8 * h + .5 * a);
      if (flow && lum[i] > .3) o2[i] += .05 * S.tide * lum[i] * (.95 - o) / (1 + 5 * (f0[i] + f1[i] + f2[i]));
      if (o2[i] < 0) o2[i] = 0;
      // The alarm feeds itself through living cells; only the calm signal keeps that loop below its threshold.
      const q = calm[i], fuel = s >= 0 ? .25 + .8 * live : .8;
      if (!off.alarm) alarm[i] = a + .034 * fuel * a * a / (.16 + a * a) / (1 + 5 * q) - .02 * a * q;
      else alarm[i] = 0;
      if (flow && a > .5) alarm[i] -= .06 * a * (a - .5); // cold water takes the edge off
      serum[i] += per[i] * (.006 + .05 * a) * (1 - serum[i]);
      if (serum[i] > 1) serum[i] = 1;
    }
  }
  // A leaf breathes light: bright on top, thinner below each living row, with shade drifting over it.
  const depthOf = Array.from({ length: N }, (_, i) => .2 + .75 * Math.exp(-(i / W | 0) / 15));
  function lightA() {
    const [sx] = S.shade;
    // The warning in the sap feeds itself once enough of the leaf is hurt, runs through every vein, and tires.
    let hurtful = 0;
    for (let i = 0; i < nc; i++) hurtful += c.rot[i];
    S.sap += .012 * (1.2 * (1 - S.spent) * S.sap * S.sap / (S.sap * S.sap + .25) + .5 * hurtful / nc - S.sap);
    S.spent += .0006 * (S.sap - S.spent);
    for (let i = 0; i < N; i++) {
      const s = own[i], d = (i % W - sx) / 9, sun = S.flow * depthOf[i] * (1 - .55 * Math.exp(-d * d)), a = alarm[i];
      o2[i] += .03 * (sun - o2[i]) + .02 * per[i] * (1 - o2[i]);
      alarm[i] = off.alarm ? 0 : Math.min(1.2, a + per[i] * .07 * S.sap - .01 * a * calm[i] + (s >= 0 ? .00006 : 0));
    }
  }

  // Mats live in the lumen and its rim; nothing leaves that bed.
  const bed = [], beside = [];
  for (let i = 0; i < N; i++) { const x = i % W; if ((lum[i] || (x && lum[i - 1]) || (x < W - 1 && lum[i + 1]) || lum[i - W] || lum[i + W]) && (!flow || hold[i] > .05)) bed.push(i); }
  { const isBed = new Set(bed); for (const i of bed) for (const [j, ok] of [[i - 1, i % W > 0], [i + 1, i % W < W - 1], [i - W, 1], [i + W, 1]]) beside.push(ok && isBed.has(j) ? j : i); }
  function creep(f, D, keep) {
    for (let k = 0, q = 0; k < bed.length; k++, q += 4) { const v = f[bed[k]]; tmp[k] = v * keep + D * (f[beside[q]] + f[beside[q + 1]] + f[beside[q + 2]] + f[beside[q + 3]] - 4 * v); }
    for (let k = 0; k < bed.length; k++) f[bed[k]] = tmp[k];
  }
  // Left alone, the quickest eater would win; the feud keeps all three.
  const PACES = [1.16, 1, .86];

  function fieldsB() {
    spread(calm, .14, .994);
    spread(food, .06, .9985); spread(fibre, .02, .9995);
    if (flow) { wash(food, .3 * S.gut); wash(fibre, 0); S.turn = (S.turn + .004 * rng.next()) % 6.2832; S.tide = clamp(S.tide + (.66 + .52 * Math.sin(S.turn) - S.tide) * .01 + (rng.next() - .5) * .05, .06, 1.3); }
    creep(f0, .006, 1); creep(f1, .006, 1); creep(f2, .006, 1);
    const weaver = has('weaver'), war = off.feuds ? 0 : .12, rich = .007 * Math.max(0, S.gut - .72), sour = [0, 1, 2].map((k) => (k === S.diet ? 0 : rich)); // each meal suits one kind
    if (weaver) creep(weave, .006, .9992);
    for (let i = 0; i < N; i++) { const s = own[i]; food[i] += lum[i] * (P.cells ? .0115 : .0068) * S.gut + (s >= 0 ? c.hp[s] * c.size[s] * .0006 : 0); }
    if (S.cross > 0) S.cross = S.cross < .01 ? 0 : S.cross * .996;
    for (const i of bed) {
      const L = lum[i];
      let g = food[i];
      const a = f0[i], b = f1[i], d = f2[i], all = a + b + d;
      if (all > 1e-5) {
        const fb = fibre[i], room = .015 + .985 * L + .5 * L * Math.min(1, fb), eat = (g + 2 * fb) / (g + 2 * fb + .18);
        let kill = .0016 + (.010 * alarm[i] * (P.cells ? .4 : 1) + .004 * heat[i] + .006 * S.cross) * all / (all + .11); // the last few hide in the slime
        if (flow) kill += .02 * S.tide * (1 - hold[i]);
        const full = all * all / (all * all + .1); // only a thick mat can afford to lose the kinds a meal does not suit
        const r = .018 * eat * (1 + .8 * Math.min(1, fb)) * (1 - all / room);
        // Each kind poisons the next: 0 beats 1 beats 2 beats 0.
        f0[i] = Math.max(0, a + a * (r * (r > 0 ? PACES[0] : 1) - kill - sour[0] * full + war * (.68 * b - d * a / (a + .003))));
        f1[i] = Math.max(0, b + b * (r - kill - sour[1] * full + war * (.68 * d - a * b / (b + .003))));
        f2[i] = Math.max(0, d + d * (r * (r > 0 ? PACES[2] : 1) - kill - sour[2] * full + war * (.68 * a - b * d / (d + .003))));
        g -= Math.min(g, .0075 * all * eat * g / (g + 2 * fb + 1e-6)); fibre[i] = fb * (1 - .0022 * all);
        if (!off.alarm) alarm[i] += .0004 * all + .004 * Math.max(0, all - .95); // the body never quite stops listening to them, and hears an overgrown mat
        if (weaver && L > .1) {
          const w = weave[i];
          weave[i] = clamp(w + .0012 * all * (1 - w) + .004 * w * (1 - w) * all - w * (.02 * alarm[i] + .008 * heat[i]), 0, 1);
        }
      }
      food[i] = g;
    }
    S.gut += (.72 - S.gut) * .002;
    if (rng.chance(1 / 800)) { S.gut += rng.range(.3, .75); S.diet = rng.int(3); say('meal', { friend: S.diet }); }
    // A few spores of every friendly kind drift in with each meal.
    if (rng.chance(.2)) { const i = rng.pick(lcells); if (hold[i] > .3) [f0, f1, f2][rng.int(3)][i] += .03; }
    if (P.cells) { S.shade[1] = S.shade[1] * .995 + (rng.next() - .5) * .012; S.shade[0] = (S.shade[0] + S.shade[1] + W * 1.6) % (W * 1.6); }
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
    if (P.cells) { // a leaf's antibody is only the sum of what its cells watch for
      for (let i = 0; i < ab.length; i++) ab[i] *= .94;
      if (!off.antibody) for (let i = 0; i < nc; i++) if (c.size[i] > .3) stamp(ab, c.rx[i], c.ry[i], .0042, REACH);
      if (S.t % 40 === 0) remember();
      return;
    }
    const dt = 4 * DT, B = S.clones;
    let sumN = 0, sumM = 0;
    for (const b of B) { sumN += b.n; if (!b.kept) sumM += b.m; }
    const nest = S.nodes.reduce((s, q) => s + q.grow, 0);
    const roomN = 5 + 1.5 * nest, roomM = 9 + nest;
    for (let i = 0; i < ab.length; i++) { ab[i] *= .9945; ag[i] *= .982; }
    for (const b of B) {
      const s = sample(ag, b.x, b.y), go = s / (s + .08);
      b.n += dt * (b.n * (.0165 * go / (1 + .5 * sumN / roomN + .3 * b.n) - .0042 * (1 + (1 - go) * Math.min(3, (sumN / roomN) ** 2))) + b.m * go * .012);
      if (b.n > .15) b.m += dt * .0022 * b.n * (1 - b.m / 1.2);
      if (!off.fading) b.m -= dt * b.m * (1 / 1700) * (b.kept ? .1 : 1 + (sumM / roomM) ** 2 + (sumM / roomM) ** 4);
      if (!off.antibody) stamp(ab, b.x, b.y, dt * (.007 * b.n + .0036 * b.m), REACH);
      if (!b.up && b.n > .9) {
        b.up = 1;
        const s = S.strains.filter((q) => q && q.n > 2 && (q.cx - b.x) ** 2 + (q.cy - b.y) ** 2 < .008)[0];
        if (s) { say('recognised', { strain: s.id, kind: s.kind }); tell(s, 'known'); }
      } else if (b.up && b.n < .2) b.up = 0;
      if (go > .3 && b.n > .1 && B.length < BM && rng.chance(dt * (.006 + .006 * nest) * Math.min(1, b.n)) && B.reduce((z, q) => z + ((q.x - b.x) ** 2 + (q.y - b.y) ** 2 < .004), 0) < 6) { // one shape cannot fill the whole nest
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
    if (P.cells) { for (let i = 0; i < mem.length; i++) mem[i] = ab[i] * .36; return; }
    mem.fill(0);
    for (const b of S.clones) stamp(mem, b.x, b.y, b.m + .3 * b.n, REACH);
  }
  const recognise = (s, x, y, a) => { if (off.antibody) return 0; const R = REACH * (1 + .5 * Math.min(1, a)); return Math.exp(-((c.rx[s] - x) ** 2 + (c.ry[s] - y) ** 2) / (2 * R * R)); };

  // ---- strains ----
  const byId = (id) => S.strains.find((s) => s && s.id === id) ?? S.guide.find((g) => g.id === id) ?? null;
  const tag = (s) => (s ? [s.id, s.kind, s.ge] : 0); // enough to name it after it is gone
  function tell(s, what, a = 0) { // a strain's own story, kept short
    const q = s.log.find((l) => l[1] === what && (what !== 'you' || l[2] === a));
    if (q) { q[3]++; if (what !== 'you') q[2] = a; } else if (s.log.length < 9) s.log.push([Math.round(secs()), what, a, 1]);
  }
  function newStrain(kind, x, y, from, wx, wy, tr = from?.tr ?? 0) {
    const slip = from && !P.cells && cover(from.cx, from.cy) > .35 && cover(x, y) < .25 ? 1 : 0;
    const s = { id: S.sid++, kind, tr, bare: from && from.tr === tr ? from.bare : 0, ge: genusIndex(hills, x, y), x, y, cx: x, cy: y, parent: from?.id ?? 0, pa: tag(from), gen: (from?.gen ?? 0) + slip, slip, t0: secs(), wx, wy, n: 0, z: 0, peak: 0, cells: 0, burst: 0, slept: 0, jail: 0, big: 0, wary: from?.wary ?? 0, by: CAUSES.map(() => 0), show: 0, mate: 0, heir: 0, old: 0, log: [] };
    if (from) tell(s, slip ? 'slip' : 'split', s.pa);
    if (from && tr !== from.tr) tell(s, tr & ~from.tr & MASK ? 'mask' : tr & ~from.tr & STOW ? 'stow' : 'plain');
    let k = S.strains.findIndex((q) => !q);
    if (k < 0) k = S.strains.push(null) - 1;
    S.strains[k] = s;
    return k;
  }
  function kinOf(k, x, y) {
    const s = S.strains[k];
    if (!s || (x - s.x) ** 2 + (y - s.y) ** 2 < .0121) return k;
    for (let j = 0; j < S.strains.length; j++) { const q = S.strains[j]; if (q && q.kind === s.kind && q.tr === s.tr && (x - q.x) ** 2 + (y - q.y) ** 2 < .0064) return j; }
    return -1;
  }
  function blame(k, cause, w = 1) { const s = S.strains[k]; if (s) s.by[cause] += w; }

  function census() {
    const st = S.strains;
    for (const s of st) if (s) { s.n = 0; s.z = 0; s.ax = 0; s.ay = 0; for (let i = 0; i < s.by.length; i++) s.by[i] *= .985; }
    const add = (k, w, x, y, z, wx, wy) => { const s = st[k]; if (!s) return; if (z) s.z += w; else s.n += w; s.ax += w * x; s.ay += w * y; s.wx = wx / W; s.wy = wy / H; };
    for (let i = 0; i < S.pn; i++) add(p.strain[i], 1, p.sx[i], p.sy[i], p.st[i], p.x[i], p.y[i]);
    for (let i = 0; i < nc; i++) if (c.vst[i] >= 0) add(c.vst[i], c.lat[i] ? 1 : 3, c.vsx[i], c.vsy[i], c.lat[i], slots[i][0], slots[i][1]);
    for (const g of S.lumps) { add(g.strain, g.held, g.sx, g.sy, 1, g.x, g.y); const s = st[g.strain]; if (s) s.jail = Math.max(s.jail, (S.t - g.t) / TPS); }
    for (let i = 0; i < S.mn; i++) if (m.load[i] > 0) add(m.ls[i], Math.ceil(m.load[i]), m.sx[i], m.sy[i], 1, m.x[i], m.y[i]);
    let awake = 0, kinds = 0; S.asleep = 0;
    for (let k = 0; k < st.length; k++) {
      const s = st[k];
      if (!s) continue;
      const all = s.n + s.z;
      awake += s.n; S.asleep += s.z; if (all) kinds++;
      if (all) { s.cx = s.ax / all; s.cy = s.ay / all; }
      delete s.ax; delete s.ay;
      s.peak = Math.max(s.peak, s.n);
      if (!s.big && s.n >= 10) {
        s.big = 1;
        const old = S.guide.find((g) => g.w === S.host && g.kind === s.kind && (g.x - s.x) ** 2 + (g.y - s.y) ** 2 < .0049);
        if (old && secs() - old.t1 > 1800) { old.back = (old.back ?? 0) + 1; s.old = tag(old); tell(s, 'back', s.old); say('return', { strain: s.id, kind: s.kind, x: s.wx, y: s.wy }); }
        else say(s.slip ? 'escape' : 'foothold', { strain: s.id, kind: s.kind, x: s.wx, y: s.wy });
      }
      if (!all) {
        archive(s);
        st[k] = null;
      }
    }
    while (st.length && !st[st.length - 1]) st.pop();
    S.awake = awake;
    S.vac = 1 - kinds / 18; // below 0: more lines than there is room for
  }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const place = (x, y) => { const i = at(x * W, y * H); return ves[i] > .5 ? 'blood' : lum[i] > .4 ? 'lumen' : 'tissue'; };
  function archive(s) {
    let top = 0;
    for (let i = 1; i < s.by.length; i++) if (s.by[i] > s.by[top]) top = i;
    if (s.big) { S.gone++; S.ends[s.kind * NCAUSE + top]++; const h = s.ge; if (s.peak >= 25) S.heirs[h] = { a: tag(s), t: secs() }; }
    const feats = {
      siege: s.peak, ruin: s.cells, sleeper: s.peak >= 8 ? s.slept : 0, runner: s.peak >= 8 ? s.gen : 0, stowaway: s.burst, masked: s.tr & MASK ? s.peak : 0,
      hybrid: s.mate ? s.peak : 0, returner: s.old ? s.peak : 0, prisoner: s.jail, foretold: s.show === 2 && s.peak >= 3 && s.peak < 10 ? 60 / s.peak : 0,
      elder: s.peak >= 6 ? secs() - s.t0 : 0, heir: s.heir ? s.peak : 0, first: s.peak >= 14 && S.ends[s.kind * NCAUSE + top] === 1 ? 1.01 : 0,
    };
    let deed = null, best = 1;
    for (const k in DEEDS) { const r = feats[k] / (S.bars[k] ?? DEEDS[k]); if (r > best) { best = r; deed = k; } }
    if (!deed) return;
    if (deed !== 'first') S.bars[deed] = Math.max(DEEDS[deed], feats[deed] * 1.2);
    S.plates++;
    const g = { id: s.id, no: S.plates, w: S.host, deed, val: Math.round(feats[deed]), kind: s.kind, tr: s.tr, ge: s.ge, x: r3(s.x), y: r3(s.y), pa: s.pa, mate: s.mate, heir: s.heir, t0: Math.round(s.t0), t1: Math.round(secs()), peak: Math.round(s.peak), cells: s.cells, burst: s.burst, by: top, show: s.show ? 1 : 0, at: place(s.wx, s.wy), log: s.log };
    S.guide.push(g);
    if (S.guide.length > 160) { let k = 0; for (let i = 1; i < 110; i++) { const f = (q) => q.val / DEEDS[q.deed]; if (f(S.guide[i]) < f(S.guide[k])) k = i; } S.guide.splice(k, 1); } // let the least of the old ones go
    const prize = 120 + 40 * Math.min(4, best);
    S.vigour += prize; S.earned += prize;
    say('plate', { strain: s.id, kind: s.kind, deed, no: S.plates, prize: Math.round(prize) });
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
    if (!off.escape && S.strains[strain] && rng.chance(K[kind].mu)) {
      sx = fold(sx + rng.gauss() * .058); sy = fold(sy + rng.gauss() * .058);
      const from = S.strains[strain], turnTo = kind < 2 && rng.chance(.006) ? from.tr ^ (rng.chance(.5) ? MASK : STOW) : from.tr; // now and then a trick is gained or lost
      const k = turnTo === from.tr ? kinOf(strain, sx, sy) : -1;
      strain = k >= 0 ? k : newStrain(kind, sx, sy, from, x / W, y / H, turnTo);
    }
    return addP(kind, x, y, sx, sy, strain, e);
  }
  // Every kind and every hill gets its turn, in shuffled order.
  function turn(bag, n) { if (!bag.length) for (let i = 0; i < n; i++) bag.splice(rng.int(bag.length + 1), 0, i); return bag.pop(); }
  function arrive(n, kind = rng.int(3), viaBlood = true, plain = false) {
    let hill, sx, sy, tr;
    const strong = hills.reduce((z, h) => z + cover(h[0], h[1]), 0) / hills.length; // a body that knows much is left to those with tricks
    for (let t = 0; t < 7; t++) { // Many try. What the blood already knows is stopped at the door, unless it wears a mask.
      hill = turn(S.doors, hills.length);
      const h = hills[hill], far = rng.chance(.08);
      sx = far ? rng.range(.05, .95) : fold(h[0] + rng.gauss() * .045); sy = far ? rng.range(.05, .95) : fold(h[1] + rng.gauss() * .045);
      tr = kind < 2 && !plain ? (rng.chance(.05 + .45 * strong * strong) ? MASK : 0) | (!P.cells && rng.chance(.04 + .4 * strong * strong) ? STOW : 0) : 0;
      if (!rng.chance(.9 * cover(sx, sy) * (tr & MASK ? .2 : 1))) break;
    }
    const i = rng.pick(viaBlood ? vcells : world.ways), x = i % W + .5, y = (i / W | 0) + .5;
    const k = newStrain(kind, sx, sy, null, x / W, y / H, tr), s = S.strains[k], was = S.heirs[s.ge];
    tell(s, 'in', viaBlood ? 0 : 1);
    if (tr & MASK) tell(s, 'mask'); if (tr & STOW) tell(s, 'stow');
    let news = 'arrival';
    if (was && secs() - was.t < 5400 && !S.strains.some((q) => q && q !== s && q.ge === s.ge && q.n > 5)) { s.heir = was.a; tell(s, 'heir', was.a); S.heirs[s.ge] = null; n += 6; news = 'heir'; } // nobody left to hold the ground
    for (let a = 0; a < n; a++) addP(kind, x + rng.gauss() * .8, y + rng.gauss() * .8, sx, sy, k, .7);
    s.n = n;
    say(news, { strain: s.id, kind, x: x / W, y: y / H });
  }

  const depth = () => { const a = S.asleep * S.asleep; return a / (a + 90); }; // sleepers wake to company; the last few sleep deepest
  function wake(strain, slept, kind, x, y) { const s = S.strains[strain]; if (!s) return; s.slept = Math.max(s.slept, slept); if (slept > 600) tell(s, 'slept', Math.round(slept)); say('relapse', { strain: s.id, kind, slept, x: x / W, y: y / H }); }
  function invaders() {
    const deep = depth();
    headP.fill(-1);
    for (let i = 0; i < S.pn; i++) { const g = at(p.x[i], p.y[i]); nextP[i] = headP[g]; headP[g] = i; }
    if (P.wander) {
      dread.fill(0);
      for (let i = 0; i < S.mn; i++) if (m.type[i] === NEUTRO && m.busy[i] <= 0) { const gx = m.x[i] | 0, gy = m.y[i] | 0; for (let b = Math.max(0, gy - 1); b <= Math.min(H - 1, gy + 1); b++) for (let a = Math.max(0, gx - 1); a <= Math.min(W - 1, gx + 1); a++) dread[b * W + a] = i + 1; }
    }
    for (let i = S.pn - 1; i >= 0; i--) {
      const kind = p.kind[i], q = K[kind], x = p.x[i], y = p.y[i], g = at(x, y), s = own[g];
      p.age[i] += DT;
      if (p.st[i]) { // asleep inside a cell
        const waking = (s < 0 || c.hp[s] < .25) ? .02 : .0026 * (1.3 - p.coat[i]) * deep;
        p.coat[i] += (cover(p.sx[i], p.sy[i]) - p.coat[i]) * .002;
        if (rng.chance(waking * DT)) { p.st[i] = 0; p.e[i] = .8; if (rng.chance(.3) || p.age[i] > 900 * PACE) wake(p.strain[i], p.age[i] / PACE, kind, x, y); p.age[i] = 0; }
        else if (rng.chance(.0008 * deep * (1 + 4 * Math.max(0, -S.vac)) * DT)) { blame(p.strain[i], 8); delP(i); }
        continue;
      }
      const st = S.strains[p.strain[i]], mask = st && st.tr & MASK && !st.bare;
      const ser = serum[g], c0 = P.cells ? 0 : cover(p.sx[i], p.sy[i]) * (mask ? .2 : 1), tgt = c0 * ser / (ser + .05);
      let coat = p.coat[i] += (tgt - p.coat[i]) * .05 * DT * 2;
      const hot = heat[g], grip = fit[shapeAt(p.sx[i], p.sy[i])];
      if (coat > .02) ab[shapeAt(p.sx[i], p.sy[i])] *= 1 - .0009 * coat;
      let e = p.e[i] - q.up * DT * (mask ? 1.5 : 1) * (st && st.tr & STOW ? 1.2 : 1), dead = -1;
      const mat = f0[g] + f1[g] + f2[g], friends = off.crowding ? 0 : mask ? mat * .4 : mat; // a mask fools friends too
      if (kind < 2) {
        const fd = food[g], take = q.eat * DT * grip * (P.cells && lum[g] > .5 ? (kind ? .42 : .72) : 1) * fd / (fd + .22) * (1 - .55 * Math.min(1, hot)) * (1 - .45 * coat) / (1 + 2.2 * friends) / (1 + ((P.cells || flow) && lum[g] > .5 ? 1.2 : .4) * scent[g]); // scent is also waste: a crowd fouls its own nest
        e += take; food[g] = Math.max(0, fd - take * 1.6);
        if (s >= 0 && c.size[s] > .2) {
          const ward = P.cells ? 1 / (1 + 5 * alarm[g]) : 1; // a warned leaf cell thickens its wall
          hurt[s] += q.harm * DT * grip * (1 - .5 * coat) * ward;
          e += .009 * DT * grip * c.hp[s] * (1 - .55 * Math.min(1, hot)) * ward;
          if (P.cells) { const k = recognise(s, p.sx[i], p.sy[i], alarm[g]) * (mask ? .15 : 1); if (k > .02) { c.sus[s] += .03 * k * DT; c.vsx[s] = p.sx[i]; c.vsy[s] = p.sy[i]; } }
        }
        scent[g] += (kind ? .016 : .03);
        if (friends > .05 && rng.chance(.009 * friends * DT)) dead = 4;
        if (lum[g] > .1) { const w = 1 - .014 * DT * mat / (mat + (P.cells ? .2 : .06)) * (mask ? .4 : 1); f0[g] *= w; f1[g] *= w; f2[g] *= w; } // and they poison the mats back
      } else {
        scent[g] += .012;
        // A hijacker must get inside a cell before it falls apart; alarmed cells bar the door.
        if (s >= 0 && c.size[s] > .6 && rng.chance((P.cells ? .16 : .062) * grip * (1 - coat) ** 2 * (1 - .6 * weave[g]) / (1 + 2.6 * alarm[g]) / (1 + friends) * DT)) {
          if (c.vst[s] < 0) {
            c.vst[s] = p.strain[i]; c.vsx[s] = p.sx[i]; c.vsy[s] = p.sy[i]; c.vir[s] = .02;
            c.lat[s] = !off.hiding && rng.chance(.18) ? 1 : 0; if (c.lat[s]) c.sus[s] = 0;
            delP(i); continue;
          }
          const a = S.strains[c.vst[s]];
          if (a && st && a !== st && !off.escape && (a.x - st.x) ** 2 + (a.y - st.y) ** 2 > .02 && c.vir[s] < .6 && rng.chance(.2)) { // two in one cell trade parts
            c.vst[s] = cross(a, st, 2, c.vsx[s], p.sy[i], x, y); c.vsy[s] = p.sy[i];
            delP(i); continue;
          }
        }
      }
      if (dead < 0) {
        const a = P.cells ? (s >= 0 ? 3.5 * alarm[g] : 0) : alarm[g];
        if (e <= 0) dead = kind === 2 ? 8 : friends > .35 ? 4 : hot > .4 ? 5 : 3;
        else if (coat > .3 && rng.chance((coat - .3) * .02 * DT)) dead = 0;
        else if (rng.chance((.0022 * a + .004 * hot * hot) * DT)) dead = hot > a ? 5 : 2;
        else if (P.cells && s >= 0 && c.size[s] <= 0 && rng.chance((.004 + .03 * alarm[g]) * DT)) dead = 9; // the scar left by a leaf cell dries and seals
      }
      if (dead >= 0) { blame(p.strain[i], dead); if (dead === 0) present(p.sx[i], p.sy[i], .25); food[g] += .05; delP(i); continue; }
      const thread = kind === 1 && P.cells; // in a leaf the waxcoats grow as threads
      if (e > 1 && kind < 2) {
        let strain = p.strain[i], sy = p.sy[i];
        if (!off.escape && !thread) for (let j = headP[g], n = 0; j >= 0 && n < 4; j = nextP[j], n++) if (j < S.pn && p.strain[j] !== strain && p.kind[j] === kind && !p.st[j] && rng.chance(.012)) { // neighbours of two lines sometimes swap parts
          const b = S.strains[p.strain[j]];
          if (b && st && (b.x - st.x) ** 2 + (b.y - st.y) ** 2 > .02) { sy = p.sy[j]; strain = cross(st, b, kind, p.sx[i], sy, x, y); }
          break;
        }
        if (thread) {
          const dir = Math.atan2(p.vy[i], p.vx[i]) + rng.gauss() * .3 + (rng.chance(.22) ? (rng.chance(.5) ? 1 : -1) * rng.range(.6, 1.1) : 0), nx = x + Math.cos(dir) * .62, ny = y + Math.sin(dir) * .62;
          let free = nx > .2 && nx < W - .2 && ny > .2 && ny < H - .2;
          for (let j = headP[at(nx, ny)]; free && j >= 0; j = nextP[j]) if (j !== i && j < S.pn && p.kind[j] === 1 && (p.x[j] - nx) ** 2 + (p.y[j] - ny) ** 2 < .16) free = false;
          if (free) { e = .48; const j = bud(kind, nx, ny, p.sx[i], sy, strain, .48); if (j >= 0) { p.vx[j] = Math.cos(dir) * 1e-3; p.vy[j] = Math.sin(dir) * 1e-3; } } else e = 1;
        } else { e = .48; bud(kind, x + rng.gauss() * .3, y + rng.gauss() * .3, p.sx[i], sy, strain, .48); }
      }
      p.e[i] = e;
      if (!off.hiding && kind < 2 && s >= 0 && c.hp[s] > .5 && rng.chance(q.sleep * (coat + .15 + (e < .25 ? .6 : 0)) * DT * (P.cells ? .2 : 1))) { p.st[i] = 1; p.vx[i] = p.vy[i] = 0; p.age[i] = 0; continue; }
      if (thread) { if (!p.vx[i] && !p.vy[i]) { const a = rng.range(0, 6.283); p.vx[i] = Math.cos(a) * 1e-3; p.vy[i] = Math.sin(a) * 1e-3; } continue; }

      // Drift up the food gradient, away from thick coats of friends; jostle neighbours apart.
      let ax = wob(), ay = wob(), hurry = 1;
      const gx = g % W, gy = g / W | 0;
      const l = gx ? g - 1 : g, r = gx < W - 1 ? g + 1 : g, u = gy ? g - W : g, d = gy < H - 1 ? g + W : g;
      const shy = off.crowding || mask ? 0 : 5, fl = f0[l] + f1[l] + f2[l] + weave[l], fr = f0[r] + f1[r] + f2[r] + weave[r], fu = f0[u] + f1[u] + f2[u] + weave[u], fd = f0[d] + f1[d] + f2[d] + weave[d];
      if (kind === 0) {
        ax += 6 * (food[r] - food[l]) + 1.6 * (scent[r] - scent[l]) - shy * (fr - fl); ay += 6 * (food[d] - food[u]) + 1.6 * (scent[d] - scent[u]) - shy * (fd - fu);
        const w = dread[g] - 1;
        if (P.wander && w >= 0 && w < S.mn && !mask && coat < .5) { const dx = x - m.x[w], dy = y - m.y[w], D = Math.hypot(dx, dy) || 1; if (D < 1.8) { ax += dx / D * 4; ay += dy / D * 4; hurry = 1.45; p.e[i] -= .005; } } // it feels the hunter and bolts
      } else if (kind === 1) { ax += 3 * (scent[r] - scent[l]); ay += 3 * (scent[d] - scent[u]); }
      for (let j = headP[g], n = 0; j >= 0 && n < 5; j = nextP[j], n++) if (j !== i && j < S.pn) {
        const dx = x - p.x[j], dy = y - p.y[j], dd = dx * dx + dy * dy;
        if (dd < .3 && dd > 1e-6) { const w = .9 / (dd + .08) * .3; ax += dx * w; ay += dy * w; }
      }
      const v = q.v * hurry * (1 - .7 * coat) * (1 - .5 * weave[g]) * (P.cells && lum[g] < .2 ? .3 : 1);
      p.vx[i] = p.vx[i] * .82 + ax * v * .16; p.vy[i] = p.vy[i] * .82 + ay * v * .16;
      const sp = Math.hypot(p.vx[i], p.vy[i]);
      if (sp > v * 1.6) { p.vx[i] *= v * 1.6 / sp; p.vy[i] *= v * 1.6 / sp; }
      let nx = x + p.vx[i] * DT, ny = y + p.vy[i] * DT;
      if (flow && lum[g] > .3) {
        const slip = S.tide * (1 - hold[g] * .97) * 1.5 * DT;
        nx += flow.u[g] * slip; ny += flow.v[g] * slip;
        if (world.flip ? nx < .1 : nx > W - .1) { blame(p.strain[i], 10); delP(i); continue; }
      }
      p.x[i] = clamp(nx, .1, W - .1); p.y[i] = clamp(ny, .1, H - .1);
    }
  }
  // A child of two lines: one keeps its left half, the other gives the right.
  function cross(a, b, kind, sx, sy, x, y) {
    const k = newStrain(kind, sx, sy, a, x / W, y / H, a.tr | b.tr), s = S.strains[k];
    s.mate = tag(b); s.log = []; tell(s, 'swap', [tag(a), tag(b)]);
    say('swap', { strain: s.id, kind, x: x / W, y: y / H });
    return k;
  }

  // ---- white cells ----
  function addM(type, x, y, life) {
    if (S.mn >= IM) return -1;
    const i = S.mn++;
    m.x[i] = clamp(x, .1, W - .1); m.y[i] = clamp(y, .1, H - .1); m.vx[i] = 0; m.vy[i] = 0; m.type[i] = type; m.life[i] = life; m.busy[i] = 0; m.fed[i] = 0; m.sx[i] = -1; m.sy[i] = -1; m.id[i] = S.ids++; m.load[i] = 0; m.ls[i] = -1;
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
    if (rng.chance(clamp(9 * (a - .01) * q, 0, .9))) { const [x, y] = door(4); addM(NEUTRO, x, y, rng.range(130, 260)); S.marrow -= .011; }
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
  function release(i) { // stowaways break out of the cell that swallowed them
    const k = m.ls[i], s = S.strains[k], n = Math.min(5, Math.floor(m.load[i]));
    if (!s) return;
    s.burst++; tell(s, 'burst', s.burst);
    for (let a = 0; a < n; a++) bud(s.kind, m.x[i] + rng.gauss() * .5, m.y[i] + rng.gauss() * .5, m.sx[i], m.sy[i], k, .7);
    if (!off.alarm) alarm[at(m.x[i], m.y[i])] += .3;
    say('burst', { strain: s.id, kind: s.kind, x: m.x[i] / W, y: m.y[i] / H });
  }
  function whites() {
    headM.fill(-1);
    for (let i = 0; i < S.mn; i++) { const g = at(m.x[i], m.y[i]); nextM[i] = headM[g]; headM[g] = i; }
    while (S.calls.length && S.t - S.calls[0].t > 75) S.calls.shift();
    for (let i = S.mn - 1; i >= 0; i--) {
      const type = m.type[i], x = m.x[i], y = m.y[i], g = at(x, y), hot = heat[g];
      m.life[i] -= DT * (type === PHAGE ? 1 : 1 + .4 * hot);
      if (m.busy[i] > 0) m.busy[i] = Math.max(0, m.busy[i] - DT * (1 + .6 * hot)); else if (type <= NEUTRO) m.busy[i] = Math.max(-60, m.busy[i] - DT); // below zero it counts boredom
      if (m.load[i] > 0) {
        m.load[i] += m.load[i] * .0036 * DT * (1 + .5 * calm[g]);
        if (rng.chance(DT * (.0013 + .05 * Math.max(0, hot - .2)))) { blame(m.ls[i], hot > .3 ? 5 : 1, m.load[i]); present(m.sx[i], m.sy[i], 1); m.load[i] = 0; m.busy[i] = 6; } // fever lets it digest them after all
        else if (m.load[i] >= 5) { release(i); delM(i); continue; }
      }
      if (m.life[i] <= 0) {
        if (m.load[i] >= 2) release(i);
        if (type === NEUTRO && !off.alarm) { alarm[g] += .05; if (own[g] >= 0) hurt[own[g]] += .008; }
        delM(i); continue;
      }
      const gx = g % W, gy = g / W | 0;
      const l = gx ? g - 1 : g, r = gx < W - 1 ? g + 1 : g, u = gy ? g - W : g, d = gy < H - 1 ? g + W : g;
      let ax = wob() * .6, ay = wob() * .6, v = SPEED[type] * (1 + .5 * hot);
      const pull = (f, w) => { const a = f[r] - f[l], b = f[d] - f[u], n = Math.sqrt(a * a + b * b); if (n > 1e-5) { const k = w * n / (n + .02) / n; ax += a * k; ay += b * k; } };
      if (type <= NEUTRO || type === KILLER) for (const q of S.calls) { const dx = q.x - x, dy = q.y - y, D = Math.hypot(dx, dy) || 1; if (D < 15 && D > 1.2) { ax += dx / D * 1.8; ay += dy / D * 1.8; v *= 1.25; break; } }

      if (type === NEUTRO || type === MACRO) {
        const big = type === MACRO, awake = 1 / (1 + 1.3 * calm[g]), keen = 1 / (1 + Math.max(0, -m.busy[i] - 25) / 25); // a scent with nothing in it grows dull
        pull(scent, 1.7 * keen); pull(alarm, (big ? .5 : .9) * keen);
        if (m.busy[i] <= 0 && m.load[i] <= 0) {
          const reach = big ? 1.5 : .95, sight = big ? 1 : 2;
          let best = -1, bd = big ? reach * reach : 5.3;
          for (let b = Math.max(0, gy - sight); b <= Math.min(H - 1, gy + sight); b++) for (let a = Math.max(0, gx - sight); a <= Math.min(W - 1, gx + sight); a++) {
            for (let j = headP[b * W + a]; j >= 0; j = nextP[j]) {
              if (j >= S.pn || p.st[j]) continue;
              const dd = (p.x[j] - x) ** 2 + (p.y[j] - y) ** 2;
              if (dd < bd) { bd = dd; best = j; }
            }
          }
          if (best >= 0) {
            const st = S.strains[p.strain[best]], mask = st && st.tr & MASK && !st.bare, q = K[p.kind[best]], coat = p.coat[best], D = Math.sqrt(bd) || 1;
            if (!mask || coat > .3) {
              m.busy[i] = Math.max(m.busy[i], -6);
              ax += (p.x[best] - x) / D * 2.4; ay += (p.y[best] - y) / D * 2.4; if (!big) v *= 1.3;
            }
            if (bd < reach * reach) {
              if (rng.chance(DT * awake * ((big ? .02 : .06) + .9 * coat) * (1 - q.wax * (1 - .9 * coat)) * (mask ? .4 : 1))) eatP(i, best, big, g);
              else if (big && rng.chance(DT * (mask ? .008 : .06))) present(p.sx[best], p.sy[best], .4); // a taste is enough to learn from
              else if (big && p.kind[best] === 1 && !off.hiding && !mask && rng.chance(DT * .008)) wall(best, x, y);
            }
          }
        }
        if (big) { calm[g] += .0008; if (!off.alarm) alarm[g] += .24 * DT * scent[g] / (scent[g] + .5) / (1 + 2 * calm[g]); if (own[g] >= 0 && c.rot[own[g]] > 0) c.rot[own[g]] = Math.max(0, c.rot[own[g]] - .012); }
        else if (own[g] >= 0) hurt[own[g]] += .00055 * DT * (1 + alarm[g]);
      } else if (type === TREG) { pull(alarm, 1.5); if (!off.calm) calm[g] += .13 * DT * alarm[g] / (alarm[g] + .15); }
      else if (type === BCELL) { pull(scent, 1); serum[g] += .02 * DT * (1 - serum[g]); }
      else if (type === SENTRY) {
        if (m.busy[i] > 0) { // carrying a shape home to the vessel
          pull(per, 1.4); v *= 1.6;
          if (ves[g] > .4) { present(m.sx[i], m.sy[i], 2.2); const st = S.strains[m.ls[i]]; if (st && st.tr & MASK && !st.bare && (st.cx - m.sx[i]) ** 2 + (st.cy - m.sy[i]) ** 2 < .02) unmask(st); m.busy[i] = 0; m.fed[i]++; m.sx[i] = -1; }
        } else {
          pull(scent, 1.1);
          const j = headP[g];
          if (j >= 0 && j < S.pn && !p.st[j]) { m.sx[i] = p.sx[j]; m.sy[i] = p.sy[j]; m.ls[i] = p.strain[j]; m.busy[i] = 90; }
        }
      } else if (type === KILLER) {
        const s = own[g];
        pull(alarm, .5);
        let prey = -1;
        for (let j = headM[g]; j >= 0; j = nextM[j]) if (j < S.mn && m.load[j] > .8) prey = j;
        if (m.busy[i] > 0) v *= .15;
        else if (prey >= 0 && rng.chance(.12)) { blame(m.ls[prey], 7, m.load[prey]); present(m.sx[prey], m.sy[prey], 1); m.load[prey] = 0; m.life[prey] = Math.min(m.life[prey], 2); m.busy[i] = 9; m.fed[i]++; }
        else if (s >= 0 && c.vst[s] >= 0 && (!c.lat[s] || rng.chance(.02)) && c.vir[s] > .18 && rng.chance(.09)) {
          blame(c.vst[s], 7, 3); present(c.vsx[s], c.vsy[s], .5);
          c.vst[s] = -1; c.vir[s] = 0; c.lat[s] = 0; c.hp[s] = Math.min(c.hp[s], .02); hurt[s] += .1; m.busy[i] = 9; m.fed[i]++;
        } else if (s >= 0 && alarm[g] > .5 && rng.chance(.004)) { hurt[s] += .35; m.busy[i] = 6; } // mistakes happen in a panic
      } else if (type === PHAGE) {
        v = .5;
        const j = headP[g];
        const st = j >= 0 && j < S.pn && !p.st[j] && p.kind[j] < 2 ? S.strains[p.strain[j]] : null;
        if (st && rng.chance(.1 * st.n ** 2 / (st.n ** 2 + 180) / (1 + st.wary / 5))) { // it finds the common ones, and those it spares learn to shut it out
          st.wary++;
          blame(p.strain[j], 6); present(p.sx[j], p.sy[j], .2); earn(.4);
          food[g] += .08; delP(j); m.life[i] = rng.range(150, 420);
          const n = 1 + rng.int(3);
          for (let k = 0; k < n; k++) addM(PHAGE, x + rng.gauss() * .4, y + rng.gauss() * .4, rng.range(150, 420));
          continue;
        }
        pull(scent, .8);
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
      // White cells do not cross the lining into the lumen; phages do.
      if (type !== PHAGE && lum[at(nx, ny)] > .5 && lum[g] <= .5) { m.vx[i] *= -.5; m.vy[i] *= -.5; continue; }
      m.x[i] = nx; m.y[i] = ny;
    }
  }
  const earn = (v) => { S.vigour += v; S.earned += v; };
  function eatP(i, j, big, g) {
    const coat = p.coat[j], st = S.strains[p.strain[j]];
    m.sx[i] = p.sx[j]; m.sy[i] = p.sy[j]; m.fed[i]++;
    if (big && st && st.tr & STOW && rng.chance(.85)) { // swallowed, not digested
      m.load[i] = 1; m.ls[i] = p.strain[j]; m.busy[i] = 3; tell(st, 'ride', st.burst); delP(j); return;
    }
    blame(p.strain[j], coat > .35 ? 0 : big ? 1 : 2);
    present(p.sx[j], p.sy[j], big ? 1 : .35);
    if (big && st && st.tr & MASK && !st.bare && rng.chance(.07)) unmask(st);
    earn(.2 + .3 * coat); // what is eaten is used again
    m.busy[i] = big ? 6 : 3.5;
    if (!big) { m.life[i] -= 22; if (!off.alarm) alarm[g] += .02; if (own[g] >= 0) hurt[own[g]] += .003; }
    delP(j);
  }

  function unmask(s) { s.bare = 1; tell(s, 'bare'); say('bare', { strain: s.id, kind: s.kind, x: s.wx, y: s.wy }); }

  // Granulomas: macrophages wall in a waxcoat they cannot digest.
  function wall(j, x, y) {
    for (const g of S.lumps) if ((g.x - x) ** 2 + (g.y - y) ** 2 < 9) { if (g.held < 14) { g.held++; g.wall = Math.min(1, g.wall + .04); delP(j); } return; }
    if (S.lumps.length >= GM) return;
    S.lumps.push({ x: p.x[j], y: p.y[j], strain: p.strain[j], sx: p.sx[j], sy: p.sy[j], held: 1, wall: .5, t: S.t });
    const s = S.strains[p.strain[j]]; if (s) tell(s, 'jail');
    say('granuloma', { strain: s?.id, kind: 1, x: p.x[j] / W, y: p.y[j] / H });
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
        const s = S.strains[g.strain], held = (S.t - g.t) / TPS;
        if (s) { s.jail = Math.max(s.jail, held); tell(s, 'freed', Math.round(held)); }
        for (let a = 0; a < g.held; a++) bud(1, g.x + rng.gauss() * .6, g.y + rng.gauss() * .6, g.sx, g.sy, g.strain, .8);
        say('relapse', { strain: s?.id, kind: 1, slept: held, x: g.x / W, y: g.y / H });
      }
    }
  }

  // ---- tissue ----
  function infect(i, strain, x, y) { c.vst[i] = strain; c.vsx[i] = x; c.vsy[i] = y; c.vir[i] = .02; c.lat[i] = 0; }
  function die(i, rot) { c.hp[i] = 0; c.size[i] = 0; c.rot[i] = rot; c.vst[i] = -1; c.vir[i] = 0; c.lat[i] = 0; c.sus[i] = 0; hurt[i] = 0; }
  // A leaf cell that knows what is on it dies on purpose, and hands the shape to its neighbours.
  function sacrifice(i) {
    const g = cg[i], x = c.vsx[i], y = c.vsy[i], taken = c.vst[i];
    if (taken >= 0) { blame(taken, 9, 4); const s = S.strains[taken]; if (s) tell(s, 'known'); }
    for (let j = S.pn - 1; j >= 0; j--) if (own[at(p.x[j], p.y[j])] === i && rng.chance(.92)) { blame(p.strain[j], 9); earn(.3); delP(j); }
    die(i, .55);
    if (!off.alarm) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) alarm[at(slots[i][0] + a, slots[i][1] + b)] += .22;
    for (const k of near[i]) if (c.size[k] > .3 && rng.chance(.7)) { c.rx[k] = clamp(x + rng.gauss() * .02, 0, 1); c.ry[k] = clamp(y + rng.gauss() * .02, 0, 1); }
    if (rng.chance(.5)) { const k = rng.int(nc); if (c.size[k] > .3) { c.rx[k] = x; c.ry[k] = y; } } // the vein carries word further
    S.given = (S.given ?? 0) + 1;
    if (rng.chance(.25)) say('sacrifice', { x: slots[i][0] / W, y: slots[i][1] / H });
  }
  function tissue() { // every 4 ticks, dt = 2 s
    const dt = 4 * DT;
    for (let i = 0; i < nc; i++) {
      const g = cg[i], o = o2[g], a = alarm[g], hot = heat[g], q = calm[g], burnt = P.cells ? 0 : a;
      if (c.size[i] <= 0) { // a gap: rot first, then a neighbour divides into it
        c.rot[i] = Math.max(0, c.rot[i] - .0035 * dt);
        let live = 0, mum = -1;
        for (const k of near[i]) if (c.size[k] > .8 && c.hp[k] > .45) { live++; if (mum < 0 || rng.chance(1 / live)) mum = k; }
        if (!live) live = .12; // an island cut off is reseeded from below, slowly
        if (c.rot[i] < .35 && rng.chance(dt * (P.cells ? .013 : .0075) * live * o * (1 + 1.5 * Math.min(1, q)) / (1 + 1.2 * a))) {
          c.size[i] = .12; c.hp[i] = .55; c.born[i] = secs(); c.vst[i] = -1; c.vir[i] = 0; c.lat[i] = 0; c.sus[i] = 0;
          if (P.cells && mum >= 0) { c.rx[i] = clamp(c.rx[mum] + rng.gauss() * .03, 0, 1); c.ry[i] = clamp(c.ry[mum] + rng.gauss() * .03, 0, 1); }
        }
        hurt[i] = 0;
        continue;
      }
      if (c.old[i] <= 0) c.old[i] = rng.range(3000, 9000);
      if ((c.old[i] -= dt * (1 + (1 - c.hp[i]))) <= 0 && c.size[i] >= 1 && c.vst[i] < 0) { die(i, .4); continue; } // a worn-out cell bows out quietly
      const sup = o / (o + .16);
      c.size[i] = Math.min(1, c.size[i] + dt * .006 * sup / (P.cells ? 1 + a : 1));
      const burn = Math.max(0, burnt - .22);
      c.hp[i] += dt * (.0068 * sup * (1 - c.hp[i]) * (1 + 1.2 * Math.min(1, q)) - .0022 * burn - .0022 * Math.max(0, hot - .6) - (o < .09 ? .004 * (1 - o / .09) : 0)) - hurt[i];
      if (!off.alarm && hurt[i] > .002) alarm[g] += Math.min(.05, 3 * hurt[i]) * (P.cells ? .5 : 1);
      hurt[i] = 0;
      if (P.cells) {
        if (!off.fading && rng.chance(dt / 5200)) { const v = S.seeds.length && rng.chance(.65) ? rng.pick(S.seeds) : null, q = v || rng.chance(.65) ? null : rng.pick(hills); c.rx[i] = v ? v.x : q ? clamp(q[0] + rng.gauss() * .03, 0, 1) : rng.next(); c.ry[i] = v ? v.y : q ? clamp(q[1] + rng.gauss() * .03, 0, 1) : rng.next(); } // what the seed carried, and the worst shapes of the line, are never quite forgotten
        c.sus[i] *= .985;
        if (c.vst[i] >= 0 && !c.lat[i]) c.sus[i] += dt * .02 * recognise(i, c.vsx[i], c.vsy[i], a);
        if (c.sus[i] > 1) { sacrifice(i); continue; }
      }
      if (c.vst[i] >= 0) {
        if (c.lat[i]) { c.sus[i] += P.cells ? 0 : dt; if (rng.chance(dt * .0012 * depth() * (1.25 - cover(c.vsx[i], c.vsy[i])))) { c.lat[i] = 0; wake(c.vst[i], c.sus[i] / PACE, 2, slots[i][0], slots[i][1]); c.sus[i] = 0; } }
        else {
          c.vir[i] += dt * .0125 * (1 - .45 * Math.min(1, hot)) / (1 + 1.2 * a);
          if (c.vir[i] > .5 && !off.alarm) alarm[g] += .0035 * dt * (P.cells ? .3 : 1);
          if (P.cells && c.vir[i] > .2 && near[i].length && rng.chance(dt * .045 / (1 + 2 * a))) { // through the pores between cells
            const k = rng.pick(near[i]);
            if (c.vst[k] < 0 && c.size[k] > .5) { let s = c.vst[i], x = c.vsx[i], y = c.vsy[i]; if (!off.escape && rng.chance(.3)) { x = fold(x + rng.gauss() * .058); y = fold(y + rng.gauss() * .058); const j = kinOf(s, x, y); s = j >= 0 ? j : newStrain(2, x, y, S.strains[s], slots[k][0] / W, slots[k][1] / H); } infect(k, s, x, y); }
          }
          if (c.vir[i] >= 1) {
            const k = c.vst[i], st = S.strains[k], n = P.cells ? 3 : 7;
            c.vst[i] = -1; c.vir[i] = 0; c.hp[i] = -1;
            if (st) { st.cells++; for (let a2 = 0; a2 < n; a2++) bud(2, slots[i][0] + rng.gauss() * 1.1, slots[i][1] + rng.gauss() * 1.1, c.vsx[i], c.vsy[i], k, 1); }
          }
        }
      }
      if (c.hp[i] <= 0) {
        die(i, 1);
        food[g] += .3; if (!off.alarm) alarm[g] += P.cells ? .1 : .22;
        if (world.bleeds[i] && !P.cells) S.blood = Math.max(.35, S.blood - .012);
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
    const v = 3.4 * Math.max(0, q - .3) * (.4 + fr + 3.6 * fed);
    earn(v); S.rate = v * TPS / 2;
  }

  function mood() { // every 10 s: name what the drop is going through
    const M = metrics();
    const L = S.last;
    const flip = (k, on, offAt, v) => { if (!L[k] && v > on) { L[k] = 1; return 1; } if (L[k] && v < offAt) { L[k] = 0; return -1; } return 0; };
    let f = P.cells ? flip('storm', .2, .1, M.alarm) : flip('storm', .34, .2, M.alarm);
    if (f) say(f > 0 ? (P.cells ? 'warned' : 'storm') : 'quiet');
    if (P.wander) { S.fever += (clamp(((S.awake ?? 0) - 170) / 130, 0, 1) - S.fever) * .12; if (flip('fever', .5, .15, S.fever) > 0) say('fever'); }
    f = flip('siege', 130, 60, S.awake ?? 0);
    if (f) say(f > 0 ? 'outbreak' : 'cleared');
    if (flow && (f = flip('run', 1, .3, S.tide))) say(f > 0 ? 'run' : 'slack');
    const s = [0, 0, 0];
    for (const i of lcells) { s[0] += f0[i]; s[1] += f1[i]; s[2] += f2[i]; }
    const top = s.indexOf(Math.max(...s));
    if (s[top] > 1.25 * s[(top + 1) % 3] && s[top] > 1.25 * s[(top + 2) % 3] && L.top !== top) { L.top = top; say('bloom', { friend: top }); }
    for (const k in S.bars) if ((S.bars[k] += (DEEDS[k] - S.bars[k]) * .00018) <= DEEDS[k] * 1.02) delete S.bars[k];
  }

  function tick() {
    const t = ++S.t;
    if (t & 1) fieldsA(); else fieldsB();
    invaders();
    whites();
    if (t % 4 === 0) learnShapes();
    if (t % 4 === 1) tissue();
    if (t % 4 === 3) lumps();
    if (t % 2 === 0) { if (P.wander) recruit(); income(); }
    if (t % 20 === 10) census();
    if (t % 20 === 0) { planted(); mood(); for (const k in S.tire) if ((S.tire[k] *= .93) < .01) delete S.tire[k]; }
    S.blood += (1 - S.blood) * .0003;
    // Something always finds a way in: a cough, a scratch, a meal. The emptier the drop, the easier.
    if ((S.due -= DT * (1 + .12 * S.caps.length) * (1 + (P.cells ? 4 : 1.6) * Math.max(0, S.vac)) * (S.pn < 30 ? 2 : 1)) <= 0) {
      S.due = flow ? rng.range(90, 230) : P.cells ? rng.range(250, 600) : rng.range(400, 800);
      arrive(flow ? 3 + rng.int(4) : 5 + rng.int(6), turn(S.kinds, 3), rng.chance(flow ? .08 : .55));
    }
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
    for (let i = 0; i < S.mn; i++) if (m.load[i] > 0) inv += Math.ceil(m.load[i]);
    for (const s of S.strains) if (s && s.n + s.z) seen++;
    return { tissue: ts / nIn, oxygen: ox / nIn, invaders: inv, strains: seen, friends: fr, mix: Math.exp(hsum), alarm: al / no, cover: held / ab.length, memory: cov / mem.length };
  }

  // ---- hands ----
  const price = (id) => TOOLS[id].cost * (1 + (S.tire[id] ?? 0)) ** 2;
  const blot = (f, x, y, r, amt, top) => {
    const x0 = Math.max(0, x - r | 0), x1 = Math.min(W - 1, x + r | 0), y0 = Math.max(0, y - r | 0), y1 = Math.min(H - 1, y + r | 0);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const w = 1 - ((i + .5 - x) ** 2 + (j + .5 - y) ** 2) / (r * r); if (w > 0) f[j * W + i] += amt * w * Math.max(0, 1 - f[j * W + i] / top); }
  };
  const touch = (id, x, y, r) => { const seen = new Set(); for (let i = 0; i < S.pn; i++) if (!p.st[i] && !seen.has(p.strain[i]) && (p.x[i] - x) ** 2 + (p.y[i] - y) ** 2 < r * r) { seen.add(p.strain[i]); const s = S.strains[p.strain[i]]; if (s) tell(s, 'you', id); } };
  const hands = {
    call(x, y) {
      blot(alarm, x, y, 3.2, off.alarm ? 0 : P.cells ? .45 : .14, .9); touch('call', x, y, 3.2);
      if (P.wander) { blot(scent, x, y, 3.2, .5, 1.5); if (S.calls.length > 4) S.calls.shift(); S.calls.push({ x, y, t: S.t }); if (S.marrow > .3) for (let k = 0; k < 2; k++) { const [a, b] = door(5); addM(NEUTRO, a, b, rng.range(130, 260)); S.marrow -= .011; } }
      return true;
    },
    feed(x, y) { blot(fibre, x, y, 4.2, .8, 1.5); blot(food, x, y, 3, .12, 1.5); return true; },
    soothe(x, y) { blot(calm, x, y, 4.4, .7, 1.4); return true; },
    warm(x, y) { blot(heat, x, y, 4.2, .7, 1.2); touch('warm', x, y, 4); return true; },
    show(x, y, u, v) {
      if (cover(u, v) > .8 && !S.strains.some((s) => s && s.tr & MASK && !s.bare && (s.cx - u) ** 2 + (s.cy - v) ** 2 < .012)) return false; // it knows this one
      if (P.cells) { const k = [...Array(12)].map(() => rng.int(nc)); for (const i of k) if (c.size[i] > .3) { c.rx[i] = clamp(u + rng.gauss() * .02, 0, 1); c.ry[i] = clamp(v + rng.gauss() * .02, 0, 1); } }
      else { present(u, v, 5); if (S.clones.length < BM && !S.clones.some((b) => (b.x - u) ** 2 + (b.y - v) ** 2 < .002)) S.clones.push({ x: clamp(u + rng.gauss() * .02, 0, 1), y: clamp(v + rng.gauss() * .02, 0, 1), n: .22, m: .1, t: S.t }); }
      let bare = 0;
      for (const s of S.strains) if (s && (s.cx - u) ** 2 + (s.cy - v) ** 2 < .012) { s.show = s.big ? 1 : 2; tell(s, 'you', 'show'); if (s.tr & MASK && !s.bare) { unmask(s); bare = 1; } }
      if (bare) S.cross = Math.min(2, S.cross + 1); // now the blood knows the mask, and the friends who wear the same face pay for it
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
      let k = Math.min(1, 13 / len);
      for (let q = 0; q < k; q += .3 / len) if (lum[at(a[0] + (ex - a[0]) * q, a[1] + (ey - a[1]) * q)] > .4) k = q; // it cannot cross an open space
      if (k * len < 1.5) return false;
      S.caps.push({ x: a[0], y: a[1], x2: a[0] + (ex - a[0]) * k, y2: a[1] + (ey - a[1]) * k, flow: .25, bend: r3(rng.range(-1, 1)), t: S.t });
      plumb();
      return true;
    },
    phage(x, y) { for (let i = 0; i < 7; i++) addM(PHAGE, x + rng.gauss(), y + rng.gauss(), rng.range(150, 420)); touch('phage', x, y, 3); return true; },
    follicle(x, y) {
      const g = at(x, y);
      if (S.nodes.length >= 5 || own[g] < 0 || S.nodes.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 16)) return false;
      S.nodes.push({ x, y, grow: .15, t: S.t });
      return true;
    },
    prune(x, y) { // cut the cells away before the blight can cross them
      let n = 0;
      for (let i = 0; i < nc; i++) if (c.size[i] > 0 && (slots[i][0] - x) ** 2 + (slots[i][1] - y) ** 2 < 4) { if (c.vst[i] >= 0) blame(c.vst[i], 9, 3); die(i, .3); n++; }
      if (!n) return false;
      touch('prune', x, y, 2.2);
      for (let i = S.pn - 1; i >= 0; i--) if ((p.x[i] - x) ** 2 + (p.y[i] - y) ** 2 < 4.8) { blame(p.strain[i], 9); delP(i); }
      return true;
    },
    shed(x, y) { // the plate throws off its slime, and everything stuck in it
      if (!lcells.some((i) => (i % W + .5 - x) ** 2 + ((i / W | 0) + .5 - y) ** 2 < 6)) return false;
      touch('shed', x, y, 3.6);
      for (const i of bed) { const w = 1 - ((i % W + .5 - x) ** 2 + ((i / W | 0) + .5 - y) ** 2) / 14; if (w > 0) for (const f of [f0, f1, f2, weave, fibre]) f[i] *= 1 - .85 * Math.min(1, 2 * w); }
      for (let i = S.pn - 1; i >= 0; i--) if (!p.st[i] && (p.x[i] - x) ** 2 + (p.y[i] - y) ** 2 < 14 && lum[at(p.x[i], p.y[i])] > .15) { blame(p.strain[i], 10); delP(i); }
      return true;
    },
    vial(x, y, u, v) { // drawn from what this body remembers, and lost to it
      if (S.vials.length >= VIALS) return false;
      let got = 0, bx = 0, by = 0;
      if (P.cells) { for (let i = 0; i < nc; i++) if (c.size[i] > .3 && (c.rx[i] - u) ** 2 + (c.ry[i] - v) ** 2 < .008) { got += .3; bx += .3 * c.rx[i]; by += .3 * c.ry[i]; } }
      else for (const b of S.clones) if ((b.x - u) ** 2 + (b.y - v) ** 2 < .008) { const w = b.m + .2 * b.n; got += w; bx += w * b.x; by += w * b.y; }
      if (got < .35) return false;
      if (P.cells) { for (let i = 0; i < nc; i++) if ((c.rx[i] - u) ** 2 + (c.ry[i] - v) ** 2 < .008 && rng.chance(.7)) { c.rx[i] = rng.next(); c.ry[i] = rng.next(); } S.seeds = S.seeds.filter((q) => (q.x - u) ** 2 + (q.y - v) ** 2 > .008); }
      else for (const b of S.clones) if ((b.x - u) ** 2 + (b.y - v) ** 2 < .008) { b.m *= .25; b.n *= .4; b.kept = 0; }
      const X = bx / got, Y = by / got, s = S.strains.filter((q) => q && (q.cx - X) ** 2 + (q.cy - Y) ** 2 < .006)[0] ?? S.guide.filter((q) => q.w === S.host && (q.x - X) ** 2 + (q.y - Y) ** 2 < .006).pop();
      S.vials.push({ x: r3(X), y: r3(Y), from: S.host, a: tag(s) });
      remember();
      return true;
    },
  };
  const usable = (id) => (id === 'call' || (id === 'prune' || id === 'shed' || id === 'follicle' ? P.own === id && has('follicle') : has(id)));
  function actions() {
    const out = [];
    for (const id in TOOLS) if (usable(id)) out.push({ id, label: id, cost: price(id), ready: S.vigour >= price(id) && !(id === 'vial' && S.vials.length >= VIALS) });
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
    if (!Object.hasOwn(TOOLS, id) || !usable(id)) return false;
    const cost = price(id), chart = id === 'show' || id === 'vial';
    if (S.vigour < cost) return false;
    if (!hands[id](frac(args.x) * W, frac(args.y) * H, chart ? frac(args.x) : frac(args.x2), chart ? frac(args.y) : frac(args.y2))) return false;
    S.vigour -= cost;
    S.tire[id] = (S.tire[id] ?? 0) + TOOLS[id].tire;
    return true;
  }
  // Vials are emptied into the body they arrive in.
  function pour(from) {
    for (const v of S.vials) {
      if (P.cells) { S.seeds.push({ x: v.x, y: v.y }); while (S.seeds.length > 4) S.seeds.shift(); for (let k = 0; k < 20; k++) { const i = rng.int(nc); c.rx[i] = clamp(v.x + rng.gauss() * .02, 0, 1); c.ry[i] = clamp(v.y + rng.gauss() * .02, 0, 1); } }
      else { for (const b of S.clones.filter((b) => b.kept).slice(0, -5)) b.kept = 0; if (S.clones.length >= BM) S.clones.splice(S.clones.findIndex((b) => !b.kept), 1); S.clones.push({ x: v.x, y: v.y, n: .5, m: 1.3, t: S.t, kept: 1 }); stamp(ab, v.x, v.y, .9, REACH); }
    }
    say('travelled', { from, vials: S.vials.length });
    S.vials = [];
    remember();
  }

  function shock(name) {
    if (name === 'wound') {
      const a = rng.range(0, Math.PI), cx = rng.range(.35, .65) * W, cy = rng.range(.35, .65) * H;
      const far = (i) => Math.abs((slots[i][0] - cx) * Math.sin(a) - (slots[i][1] - cy) * Math.cos(a)), edge = slots.map((_, i) => far(i)).sort((q, w) => q - w)[nc * .8 | 0];
      for (let i = 0; i < nc; i++) if (far(i) < edge) { die(i, 1); food[cg[i]] += .4; if (!off.alarm) alarm[cg[i]] += .5; }
      S.blood = Math.max(.35, S.blood - .4); S.flow = .12; // vessels clamp down to stop the bleeding
    }
    if (name === 'flood') for (let k = 0; k < 8; k++) arrive(34);
    if (name === 'purge') {
      for (let i = 0; i < N; i++) { f0[i] *= .06; f1[i] *= .06; f2[i] *= .06; }
      for (let i = S.pn - 1; i >= 0; i--) if (p.kind[i] < 2 && !p.st[i] && rng.chance(.85)) { blame(p.strain[i], 8); delP(i); }
    }
    if (name === 'amnesia') { S.clones.length = 0; ab.fill(0); for (let i = 0; i < nc; i++) { c.rx[i] = rng.next(); c.ry[i] = rng.next(); } remember(); }
  }

  // What is under the finger? Pure.
  function look(fx, fy, id) { // with an id: that agent or nothing
    const x = frac(fx) * W, y = frac(fy) * H, g = at(x, y);
    let best = null, bd = 1e9;
    const offer = (d, r, o) => { if (id ? o.id === id : d < r * r && d / (r * r) < bd) { bd = d / (r * r); best = o; } };
    for (let i = 0; i < S.pn; i++) { const s = S.strains[p.strain[i]]; offer((p.x[i] - x) ** 2 + (p.y[i] - y) ** 2, .75, { what: 'invader', i, id: p.id[i], kind: p.kind[i], asleep: !!p.st[i], coat: p.coat[i], hunger: 1 - p.e[i], strain: s?.id, tr: s?.tr ?? 0, bare: s?.bare, sx: p.sx[i], sy: p.sy[i], x: p.x[i] / W, y: p.y[i] / H }); }
    for (let i = 0; i < S.mn; i++) offer((m.x[i] - x) ** 2 + (m.y[i] - y) ** 2, m.type[i] === MACRO ? 1.5 : 1.1, { what: 'white', i, id: m.id[i], type: m.type[i], life: m.life[i], fed: m.fed[i], busy: m.busy[i] > 0, load: m.load[i], strain: m.load[i] > 0 ? S.strains[m.ls[i]]?.id : 0, sx: m.sx[i], sy: m.sy[i], x: m.x[i] / W, y: m.y[i] / H });
    for (const q of S.lumps) offer((q.x - x) ** 2 + (q.y - y) ** 2, 1.8, { what: 'granuloma', held: q.held, wall: q.wall, strain: S.strains[q.strain]?.id, since: (S.t - q.t) / TPS, x: q.x / W, y: q.y / H });
    for (const q of S.nodes) offer((q.x - x) ** 2 + (q.y - y) ** 2, 2, { what: 'follicle', grow: q.grow, x: q.x / W, y: q.y / H });
    if (best || id) return best;
    const env = { alarm: alarm[g], calm: calm[g], o2: o2[g], heat: heat[g], food: food[g], x: x / W, y: y / H };
    if (ves[g] > .5) return { what: 'blood', blood: S.blood, ...env };
    if (lum[g] > .5) { const f = [f0[g], f1[g], f2[g]], t = f.indexOf(Math.max(...f)); return { what: 'friends', friend: t, cover: f[0] + f[1] + f[2], share: f, weave: weave[g], tide: S.tide, hold: hold[g], ...env }; }
    const s = own[g];
    if (s < 0) return { what: 'matrix', ...env };
    if (c.size[s] <= 0) return { what: 'gap', slot: s, rot: c.rot[s], ...env, x: slots[s][0] / W, y: slots[s][1] / H };
    return { what: 'tissue', slot: s, hp: c.hp[s], size: c.size[s], vir: c.vir[s], lat: c.lat[s], sus: c.sus[s], rx: c.rx[s], ry: c.ry[s], strain: c.vst[s] >= 0 ? S.strains[c.vst[s]]?.id : 0, age: secs() - c.born[s], ...env, x: slots[s][0] / W, y: slots[s][1] / H };
  }

  return {
    state: S, world, mem, // read-only, for the view
    cover, look, strain: byId, tick, metrics, actions, act, shock, pour,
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
    start() {
      if (P.wander) {
        for (let k = 0; k < 9; k++) { const s = rng.pick(slots); addM(MACRO, s[0], s[1], rng.range(1200, 4200)); }
        for (let k = 0; k < 4; k++) { const s = rng.pick(slots); addM(BCELL, s[0], s[1], 400); }
        for (let k = 0; k < 14; k++) S.clones.push({ x: rng.next(), y: rng.next(), n: .035, m: 0, t: 0 });
      }
      arrive(5, 0, !P.cells && !flow, true); arrive(4, 2, true, true);
      if (P.cells) arrive(4, 1, false, true);
    },
  };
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
    const purse = .05 * (next?.cost ?? 9000), thrift = next && S.earned - S.vigour - LEARN.reduce((z, l) => z + (S.known.includes(l.id) ? l.cost : 0), 0) > .45 * S.earned;
    const ok = (id) => { const a = can(id); return a && !thrift && a.cost < purse && rng.chance(.12); };
    const h = hottest(sim), P = sim.world.P;
    let top = null, masked = null;
    for (const s of S.strains) if (s && s.n > 6) { if (!top || s.n > top.n) top = s; if (s.tr & MASK && !s.bare) masked = s; }
    if (masked && ok('show')) return sim.act('show', { x: masked.cx, y: masked.cy });
    if (top && ok('show') && sim.cover(top.cx, top.cy) < .4) return sim.act('show', { x: top.cx, y: top.cy });
    for (let i = 0; i < S.mn; i++) if (S.m.load[i] > 1.5 && ok('warm')) { sim.act('warm', { x: S.m.x[i] / W, y: S.m.y[i] / H }); break; }
    if (h.n > 6 && ok('call')) sim.act('call', h);
    if (h.n > 9 && ok('phage')) sim.act('phage', h);
    if (h.n > 5 && ok(P.own) && P.own !== 'follicle') sim.act(P.own, h);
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
    sim.act('sprout', at); sim.act('phage', at); sim.act('follicle', at); sim.act('prune', at); sim.act('shed', at); sim.act('vial', at);
  },
};
