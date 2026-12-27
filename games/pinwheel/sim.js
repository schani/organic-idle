// A disc of gas cells in differential rotation. Star formation spreads from cell to cell
// (Gerola & Seiden 1978); shear winds the chain reaction into arms.
import { makeRng } from '../../shared/rng.js';
import { ELEMENTS } from './elements.js';
import { GROUNDS, HOME, bands } from './worlds.js';
import { SJ, SI, SF, NS, sheet, lay, swing } from './bodies.js';

export const NR = 56;
const R0 = 3.5;
export const ROUT = R0 + NR;
export const DISC = 0.4; // disc radius in world units; the centre is (0.5, 0.5)
export const RAD = Array.from({ length: NR }, (_, k) => R0 + k);
export const NCELL = RAD.map((r) => Math.round(2 * Math.PI * r));
export const OFF = []; let nc = 0;
for (const n of NCELL) { OFF.push(nc); nc += n; }
export const NC = nc;
const RING = new Uint8Array(NC);
for (let k = 0; k < NR; k++) RING.fill(k, OFF[k], OFF[k] + NCELL[k]);

const BASE = {
  cool: 0.0058, zCool: 1.8,             // warm gas settling into cold clouds; metals speed it
  clump: 0.05, spread: 0.006,          // self-gravity against plain diffusion
  spont: 0.02, gSpont: 1.35,          // clouds that collapse unprompted
  stim: 2.2, gStim: 1.05,              // clouds set off by a neighbour
  from: 3, to: 11, blow: 5,            // seconds after birth: propagation window, supernova
  along: 1 / 3,                        // share of pushes that go along the ring
  eps: 0.08, hot: 0.2, warm: 0.46, sweep: 0.21,
  infall: 6, press: 3900, web: 5.5, rain: 0.008, dew: 0.0007, wet: 1500, heat: 9, radiate: 1 / 500, escape: 0.0016,
  lump: 0.35,                          // share of the rain that falls as whole clouds
  agb: 1 / 1500, back: 0.5, metal: 1.7, vent: 570, shed: 0, lifeZ: 0.3, settle: 0.045,
  tide: 0.02, crest: 0.6, torque: 0,
  core: [32, 130], off: 5, burn: 1, quasar: 60, // fuel at which the core lights: least, spread
  dwarfs: 1900, graze: 0, aim: 0, mate: 0, red: 11,     // births a second below which a galaxy counts as dead
};
export const OLDEN = 110; // seconds for a cluster's blue light to fade
export const FADE = 14; // seconds a loose ring takes to fade before it is laid afresh
const WEB_MAX = 420, CUP = 12, TIDE = 5200, HEAVY = 28; // HEAVY: pull of a dwarf of mass 1, where the disc's own is 240

export const UNLOCKS = [
  { id: 'ignite', el: 'O' }, { id: 'infrared', el: 'C' }, { id: 'radio', el: 'Ar' }, { id: 'dwarf', el: 'Al' },
  { id: 'core', el: 'Fe' }, { id: 'globular', el: 'Ba' }, { id: 'worlds', el: 'P' }, { id: 'xray', el: 'Cr' },
  { id: 'bar', el: 'K' }, { id: 'collide', el: 'Os' }, { id: 'ark', el: 'Mo' }, { id: 'companion', el: 'Ti' },
  { id: 'voyage', el: 'F' },
];

// Shapes a galaxy can take, and how to bring one about.
export const FORMS = {
  floc: { name: 'Many short arms', how: 'What a spiral does when it is left alone.' },
  grand: { name: 'Two great arms', how: 'Keep a companion, or send a dwarf past the edge.' },
  splash: { name: 'Ring galaxy', how: 'Send a dwarf straight through the core.' },
  ring: { name: 'A ring of new stars', how: 'Comes after a strong quasar has swept the inner disc.' },
  barred: { name: 'Barred spiral', how: 'Stir up a bar at the core.' },
  tails: { name: 'Tidal tails', how: 'Let something heavy pass close, turning the same way.' },
  burst: { name: 'Starburst', how: 'Pour gas after a quiet spell.' },
  quiet: { name: 'A quiet spell', how: 'Comes after a burst.' },
  red: { name: 'Red and dead', how: 'When the thread runs thin and the halo is hot.' },
  quasar: { name: 'Great quasar', how: 'Starve the core of light and let it hoard its fuel.' },
  fires: { name: 'Rings of fire', how: 'The Ragged One, most days.' },
  blown: { name: 'Blown out', how: 'The Ragged One, after a burst.' },
  jelly: { name: 'Jellyfish', how: 'Windward, deep in the cluster.' },
  bow: { name: 'Bow of new stars', how: 'Windward, as the wind picks up.' },
  calm: { name: 'Out of the wind', how: 'Windward, far from the middle.' },
  bridge: { name: 'Bridge', how: 'The Pair, at closest approach.' },
};

export const meta = {
  id: 'pinwheel', title: 'Pinwheel', tagline: 'Tend a galaxy. Too quiet and it fades, too bright and it blows itself apart.',
  ticksPerSecond: 1, warmup: 3600, botEvery: 5, offlineCap: 8 * 3600,
  vitals: bands({ gas: [0.35, 0.8], births: [0.8, 150], halo: [0.75, 6], arms: [0.07, 0.95], core: [3.5, 200], metals: [0.25, 1.3], worlds: [1, 120] }),
  worlds: Object.fromEntries(Object.entries(GROUNDS).filter(([id]) => id !== HOME).map(([id, { title, desc, vitals }]) => [id, { title, desc, vitals }])),
  forces: {
    gravity: 'holds the halo and gathers gas into clouds that collapse',
    propagation: 'young clusters set off their neighbours',
    feedback: 'supernovae blow gas out of the disc and heat the halo',
    cooling: 'halo gas cools and rains back',
    quasar: 'the core lights when fed and blows its food away',
    metals: 'metals speed cooling and make ground that can live',
    infall: 'fresh gas arrives from between the galaxies',
    sterilising: 'supernovae put out living worlds',
  },
  shocks: {
    blowout: 'most of the cold gas is thrown into the halo',
    collision: 'a large dwarf galaxy falls straight into the disc',
    drought: 'half of the gas is stripped away',
  },
};

// Turns per second at radius r (cells).
export const spinAt = ([V, T], r) => V / Math.sqrt(r * r + T * T) / (2 * Math.PI);
// Where a shapeless galaxy holds its gas: a few overlapping patches, off centre.
function patches(seed) {
  const q = makeRng(seed ^ 0x51ed27), out = new Float32Array(NC), list = [];
  for (let i = 0; i < 9; i++) { const r = 6 + 34 * Math.sqrt(q.next()), a = 2 * Math.PI * q.next(); list.push([r * Math.cos(a) + 5, r * Math.sin(a) - 4, q.range(8, 17), q.range(0.6, 1.2)]); }
  for (let c = 0; c < NC; c++) {
    const k = RING[c], a = (2 * Math.PI * (c - OFF[k] + 0.5)) / NCELL[k], x = RAD[k] * Math.cos(a), y = RAD[k] * Math.sin(a);
    let v = 0; for (const [px, py, w, h] of list) v += h * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * w * w));
    out[c] = v * v / (0.35 + v) * 1.25;
  }
  return out;
}
const wrapN = (i, n) => (i < 0 ? i + n : i >= n ? i - n : i);
const fract = (x) => x - Math.floor(x);
const poisson = (rng, m) => { let n = 0, l = Math.exp(-m), p = rng.next(); while (p > l && n < 50) { n++; p *= rng.next(); } return n; };

const FLOATS = ['g', 'w', 'y', 'm'];
const enc = (a) => { const b = new Uint8Array(a.buffer); if (b.toBase64) return b.toBase64(); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const dec = (str, T) => { const s = atob(str), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return new T(b.buffer); };

const PACKED = [...FLOATS, 'fringe'];

export function createSim({ seed = 1, ablate = [], world } = {}) {
  const rng = makeRng(seed);
  const s = {
    seed, ablate, world: GROUNDS[world] ? world : HOME, uid: 1,
    made: { cc: 0, agb: 0, ia: 0, ns: 0, cr: 0 }, stars: 0, found: ['H', 'He', 'Li'], unlocks: [], forms: [],
    atlas: [], named: 0, best: 0, start: 0, left: {}, cargo: null,
    ...fresh(rng, GROUNDS[GROUNDS[world] ? world : HOME]),
  };
  for (const f of FLOATS) s[f] = new Float32Array(NC);
  s.born = new Int32Array(NC); s.fringe = new Float32Array(NS * SF);
  s.rng = rng.state();
  const sim = wrap(s);
  sim.begin();
  return sim;
}

// Everything that belongs to one galaxy and stays behind when you leave it.
function fresh(rng, W) {
  return {
    t: 0, phase: RAD.map(() => (W.lumpy ? 0 : rng.next())), Z: RAD.map((r) => W.Z * Math.exp(-r / 60)), old: RAD.map(W.old),
    halo: { m: 3000, T: 1.2, Z: W.Z * 0.6, wet: 0.3, cloud: 0, next: 40 }, web: { x: 0, v: 0, f: 1 },
    core: { fuel: 8, need: 45, lit: false, mass: 4, power: 0, since: 0, stirred: -99 },
    ringMass: new Array(NR).fill(100), waveX: new Array(NR).fill(0), waveY: new Array(NR).fill(0), burn: [], clouds: [], dwarfs: [], globs: [], worlds: [], rings: [], knots: [], torn: {}, due: null, mateDue: null, laid: new Array(SJ * 2).fill(-99), fuse: null, calm: 0, strain: 0,
    bar: { a: 0, ph: 0, calm: 0 }, stock: { dwarf: 0, glob: 0, web: 200, ark: 0 }, fall: { x: 210, y: 0, vx: 0, vy: 0.13 }, wind: { f: 0, a: 0 }, mateAt: 390, mateSheet: null,
    nstars: 0, mood: '', moodAt: 0, lastArk: -1e6, lastCollide: -1e6,
    avg: { births: 60, slow: 60, order: 0.2, m: 2, ring: 0.3, worlds: 0, rain: 9, wind: 9, seeded: 0, lost: 0, metals: W.Z * 0.9, torn: 0 },
  };
}

// Saves from before there were other galaxies.
function mend(o) {
  const base = { ...fresh(makeRng(o.seed), GROUNDS[HOME]), world: HOME, forms: [], best: 0, start: 0, left: {}, cargo: null, fringe: enc(sheet(GROUNDS[HOME].fringe, GROUNDS[HOME].spin, null)) }, s = { ...base, ...o };
  for (const k of ['halo', 'web', 'core', 'bar', 'stock', 'avg']) s[k] = { ...base[k], ...o[k] };
  s.atlas = o.atlas.map((q) => ({ ...q, t: q.t - s.start, w: HOME }));
  for (const u of UNLOCKS) if (s.found.includes(u.el) && !s.unlocks.includes(u.id)) s.unlocks.push(u.id);
  return s;
}

export function loadSim(str) {
  let s = JSON.parse(str); if (!s.world) s = mend(s);
  for (const f of PACKED) s[f] = dec(s[f], Float32Array);
  if (s.mateSheet) s.mateSheet = dec(s.mateSheet, Float32Array);
  s.born = dec(s.born, Int32Array);
  return wrap(s);
}

function wrap(s) {
  const rng = makeRng(s.rng);
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, s.ablate.includes(f)]));
  const { g, w, y, m, born, fringe } = s;
  let ringMass, W, K, OM, PROFILE, elder, shape = null, rainNorm = 0;
  const claimed = new Uint8Array(NC); // living worlds within five cells along the ring
  const claim = (c, d) => { const o = OFF[RING[c]], n = NCELL[RING[c]]; for (let q = -5; q <= 5; q++) claimed[o + (c - o + q + n) % n] += d; };
  const smooth = new Float32Array(NC);
  const tideC = new Float64Array(NR), tideS = new Float64Array(NR);
  const waveK = new Float64Array(NR).fill(1);
  // Reads the ground in: its rotation, supply and shape.
  function ground() {
    W = GROUNDS[s.world]; K = { ...BASE, ...W.K }; ringMass = s.ringMass;
    OM = RAD.map((r) => spinAt(W.spin, r)); PROFILE = RAD.map(W.profile); elder = RAD.map(W.elder);
    shape = W.lumpy ? patches(s.seed) : null;
    rainNorm = 0; for (let c = 0; c < NC; c++) rainNorm += PROFILE[RING[c]] * (shape ? shape[c] : 1);
    claimed.fill(0); for (const v of s.worlds) claim(v.c, 1);
  }
  let events = [];
  const emit = (type, d = {}) => events.push({ type, t: s.t, ...d });
  const has = (id) => s.unlocks.includes(id);

  const flow = { rain: 0, wind: 0, seeded: 0, lost: 0, torn: 0 }; // this second only

  // Cell of ring k lying at angle a (turns).
  const cellAt = (k, a) => OFF[k] + Math.min(NCELL[k] - 1, (fract(a - s.phase[k]) * NCELL[k]) | 0);
  const angleOf = (c) => { const k = RING[c]; return fract((c - OFF[k] + 0.5) / NCELL[k] + s.phase[k]); };
  function neighbour(c, dir, side) {
    const k = RING[c], n = NCELL[k];
    if (dir === 0) return OFF[k] + wrapN(c - OFF[k] + (side ? 1 : -1), n);
    const k2 = k + dir;
    if (k2 < 0 || k2 >= NR) return -1;
    const n2 = NCELL[k2], u = fract((c - OFF[k] + 0.5) / n + s.phase[k] - s.phase[k2]) * n2, j = u | 0;
    return OFF[k2] + wrapN(side ? (u - j < 0.5 ? j - 1 : j + 1) : j, n2);
  }
  const addMetals = (k, mass, z) => { const M = ringMass[k] + mass; if (M > 0) s.Z[k] += ((z - s.Z[k]) * mass) / M; };
  // Every cell whose centre lies within rad cells of polar point (r, a).
  function disc(r, a, rad, fn) {
    for (let k = Math.max(0, Math.ceil(r - rad - R0)); k <= Math.min(NR - 1, Math.floor(r + rad - R0)); k++) {
      const dr = RAD[k] - r, half = Math.sqrt(Math.max(0, rad * rad - dr * dr)), n = NCELL[k];
      const h = Math.min(n / 2 - 1, half), i0 = Math.round(fract(a - s.phase[k]) * n - 0.5 - h);
      for (let q = 0; q <= 2 * h; q++) fn(OFF[k] + (((i0 + q) % n) + n) % n, k, 1 - Math.hypot(dr, q - h) / (rad + 1));
    }
  }

  function ignite(c, squeeze = 1) {
    const k = RING[c], mass = Math.min(0.8, K.eps * squeeze) * g[c];
    m[c] = m[c] * Math.exp((born[c] - s.t) / OLDEN) + y[c]; y[c] = mass; born[c] = s.t;
    g[c] -= mass; s.burn.push(c);
    s.old[k] += mass / NCELL[k]; s.stars += mass; s.nstars++;
    s.avg.metals += (s.Z[k] - s.avg.metals) / 1300;
  }

  function explode(c) {
    const k = RING[c], G = g[c], young = y[c];
    s.made.cc++; s.made.cr += G;
    const Z0 = s.Z[k];
    const crowd = (s.burn.length / K.vent) ** 2, vent = crowd / (1 + crowd); // blasts that overlap break out of the disc and take their metals along
    s.Z[k] += ((1 - vent) * K.metal * young) / Math.max(4, ringMass[k]);
    if (off.feedback) return;
    const out = G * K.hot, warm = G * K.warm, push = G * K.sweep;
    g[c] = G - out - warm - push; w[c] += warm;
    flow.wind += out;
    const H = s.halo, M = H.m + out;
    H.T = (H.T * H.m + (H.T * 0.4 + 1.2) * out + K.heat * young) / M;
    H.Z += ((Z0 - H.Z) * out + 0.5 * vent * K.metal * young) / M;
    H.m = M;
    // Shocked gas loses spin, so most of the shell drifts inward.
    for (let q = 0; q < 3; q++) {
      const n = neighbour(c, q === 0 ? 0 : q === 1 ? -1 : rng.chance(0.55) ? -1 : 1, rng.chance(0.5));
      if (n >= 0) g[n] += push / 3; else if (k < 2) s.core.fuel += push / 3; else H.m += push / 3;
    }
  }

  function kilonova(c) {
    s.made.ns++;
    const k = RING[c], name = remember('kilonova', c);
    emit('kilonova', { c, k, a: angleOf(c), name });
  }
  function remember(kind, c, extra = {}) {
    const id = s.uid++;
    s.named++;
    s.atlas.push({ id, kind, t: s.t - s.start, c, w: s.world, ...extra });
    if (s.atlas.length > 160) s.atlas.splice(s.atlas.findIndex((q) => q.kind !== 'form'), 1);
    return id;
  }

  function blur(k) {
    const n = NCELL[k], o = OFF[k];
    let sum = 0;
    for (let q = -2; q <= 2; q++) sum += g[o + ((q + n) % n)];
    for (let i = 0; i < n; i++) {
      smooth[o + i] = sum * 0.2;
      sum += g[o + (i + 3 < n ? i + 3 : i + 3 - n)] - g[o + (i >= 2 ? i - 2 : i - 2 + n)];
    }
  }
  // Gas moves towards denser ground, down plain gradients, and along any two-sided pull.
  function flows(k) {
    const n = NCELL[k], o = OFF[k], clump = off.gravity ? 0 : K.clump * 4, spread = K.spread * 4;
    const step = (4 * Math.PI) / n, cs = Math.cos(step), sn = Math.sin(step);
    const C = tideC[k], S = tideS[k], pull = C !== 0 || S !== 0;
    let c2 = Math.cos(step + 4 * Math.PI * s.phase[k]), s2 = Math.sin(step + 4 * Math.PI * s.phase[k]);
    const kin = k > 0 ? k - 1 : k, kout = k < NR - 1 ? k + 1 : k, ni = NCELL[kin], no = NCELL[kout], oi = OFF[kin], oo = OFF[kout];
    const ri = ni / n, ro = no / n;
    let ui = fract(0.5 / n + s.phase[k] - s.phase[kin]) * ni, uo = fract(0.5 / n + s.phase[k] - s.phase[kout]) * no;
    let prev = 0, prevG = 0, first = 0;
    for (let i = 0; i <= n; i++) {
      const last = i === n, c = last ? o : o + i, d = oo + (uo | 0), e = oi + (ui | 0);
      const G = last ? first : 2 * smooth[c] + smooth[d] + smooth[e];
      if (i === 0) first = G;
      else {
        const p = c === o ? o + n - 1 : c - 1, a = prev, b = g[c];
        let f = clump * Math.min(a, b) * (G - prevG) * 0.25 - spread * (b - a);
        if (pull) { f += 4 * (f > 0 ? a : b) * (S * c2 - C * s2); const t = c2 * cs - s2 * sn; s2 = s2 * cs + c2 * sn; c2 = t; }
        f = f > 0 ? Math.min(f, a * 0.3) : Math.max(f, -b * 0.3);
        g[p] -= f; g[c] += f;
      }
      if (!last && kout !== k) {
        const a = g[c], b = g[d];
        const f = spread * (a - b);
        g[c] -= f; g[d] += f;
      }
      prev = g[c]; prevG = G;
      ui += ri; if (ui >= ni) ui -= ni; uo += ro; if (uo >= no) uo -= no;
    }
  }

  // The thread of gas between the galaxies swells and thins over an hour or two, never twice alike.
  function thread() {
    const q = s.web, om = (2 * Math.PI) / TIDE;
    q.v += 10 * (-om * om * q.x - 0.7 * om * q.v) + 0.0058 * om * 10 * rng.gauss(); q.x += 10 * q.v;
    q.f = Math.exp(Math.max(-2, Math.min(1.2, q.x))) ;
  }

  function tick() {
    s.t++;
    const t = s.t, H = s.halo, core = s.core;
    for (let k = 0; k < NR; k++) { s.phase[k] += OM[k]; if (s.phase[k] >= 1) s.phase[k] -= 1; }

    // Halo: takes in fresh gas, radiates, rains.
    if (!off.infall) {
      if (t % 10 === 0) thread();
      const inflow = (K.infall * s.web.f * 1.6) / (0.2 + (H.m * H.T) / K.press); // a thin or cold halo lets more in
      H.Z *= H.m / (H.m + inflow); H.T = (H.T * H.m + 0.6 * inflow) / (H.m + inflow); H.m += inflow;
      s.stock.web = Math.min(WEB_MAX, s.stock.web + K.web * (0.4 + 0.6 * Math.min(1.6, s.web.f)));
    }
    const lam = 0.5 + (off.metals ? 0 : (1.25 * H.Z) / (1 + 0.5 * H.Z));
    H.T -= H.T * K.radiate * lam * (H.m / 4000);
    // Rain feeds itself: once drops form they cool the gas around them, so it comes in spells.
    const damp = (H.m * lam) / (K.wet * (0.2 + H.T ** 1.5)) * (0.7 + 0.6 * H.wet), d4 = damp ** 4;
    H.wet += (d4 / (1 + d4) - H.wet) * 0.02;
    const rain = off.cooling ? 0 : H.m * (K.dew + K.rain * H.wet);
    H.m -= rain; flow.rain += rain;
    const esc = (K.escape * H.T * H.T / (1 + H.T)) * (off.gravity ? 6 : 1);
    H.m -= H.m * esc; H.T -= H.T * esc * 0.7;
    H.cloud += rain * K.lump;
    const mist = (rain * (1 - K.lump)) / rainNorm;
    if (H.cloud > H.next) {
      let r, a, q = 0;
      do { r = Math.min(ROUT - 3, 6 + 26 * Math.sqrt(-2 * Math.log(1 - rng.next() * 0.9)) * 0.7); a = rng.next(); } while (shape && ++q < 12 && shape[cellAt(Math.round(r - R0), a)] < 0.5);
      s.clouds.push({ id: s.uid++, r, a, m: H.next, z: H.Z, at: t + 24 });
      H.cloud -= H.next; H.next = 25 + 110 * rng.next() ** 2;
    }
    while (s.clouds.length && s.clouds[0].at <= t) land(s.clouds.shift());

    pulls();
    let gasSum = 0;
    for (let k = 0; k < NR; k++) {
      const o = OFF[k], e = o + NCELL[k], mk = mist * PROFILE[k], drop = (shape ? 0 : mk) + s.old[k] * K.agb * K.back + elder[k] * K.shed;
      const cool = K.cool * (off.metals ? 1 : 1 + (K.zCool * s.Z[k]) / (1 + 0.5 * s.Z[k]));
      let M = 0, sum = 0;
      for (let c = o; c < e; c++) {
        const d = w[c] * cool;
        g[c] += d; w[c] += drop - d; if (shape) w[c] += mk * shape[c];
        sum += g[c]; M += w[c];
      }
      gasSum += sum; M += sum; ringMass[k] = M;
      const fed = mk * NCELL[k];
      s.Z[k] += ((H.Z - s.Z[k]) * fed) / Math.max(1, M);
      s.made.agb += s.old[k] * NCELL[k] * 1.6e-5;
      s.old[k] *= 1 - K.agb;
    }
    for (let k = t & 1; k < NR - 1; k += 2) { const d = (s.Z[k + 1] - s.Z[k]) * 0.02; s.Z[k] += d; s.Z[k + 1] -= d; } // neighbouring rings stir
    for (let k = 0; k < NR; k++) if (((k + 1 - t) & 3) !== 3) blur(k);
    for (let k = t & 3; k < NR; k += 4) flows(k);
    if (W.wind) { fallThrough(); strip(); knots(); }
    if (s.fuse) runFuse();

    // Clouds dense enough collapse by themselves, sooner in a disc that no explosion stirs.
    const still = 1 / (1 + s.avg.births ** 2 / 6), least = 0.55 - 0.15 * still, often = K.spont * (1 + 12 * still);
    for (let q = off.gravity ? 60 : 0; q < 60; q++) {
      const c = (rng.next() * NC) | 0, x = (g[c] / K.gSpont) * squeeze(c);
      if (x > least && t - born[c] > K.to && rng.next() < often * x * x * x) ignite(c);
    }

    // Burning cells: supernova, then a push at one neighbour each second.
    const burn = s.burn;
    let done = 0;
    for (let q = 0, n = burn.length; q < n; q++) {
      const c = burn[q], age = t - born[c];
      if (age >= K.to) { done++; continue; }
      if (age === K.blow) explode(c);
      if (age < K.from || off.propagation) continue;
      const u = rng.next(), dir = u < K.along ? 0 : u < (1 + K.along) / 2 ? -1 : 1, d = neighbour(c, dir, (u * 4096) & 1);
      if (d < 0 || t - born[d] <= K.to) continue;
      const x = ((g[d] * squeeze(d)) / K.gStim) ** 2;
      if (rng.next() < (K.stim * x * x) / (1 + x * x)) ignite(d);
    }
    if (done) burn.splice(0, done);

    feedCore();
    travellers();
    loose();
    life();
    remnants();
    const a = s.avg, births = s.nstars - (s.lastN ?? s.nstars); s.lastN = s.nstars;
    a.births += (births - a.births) / 40; a.slow += (births - a.slow) / 600;
    a.gas = gasSum / NC;
    for (const q in flow) { a[q] += (flow[q] - a[q]) / (q === 'seeded' || q === 'lost' ? 300 : 60); flow[q] = 0; }
    a.worlds += (s.worlds.length - a.worlds) / 60;
    if (t % 12 === 0) { order(); judge(); discover(); }
  }

  function land(cl, rad = 1.5 + Math.sqrt(cl.m) * 0.32) {
    const k = Math.max(0, Math.min(NR - 1, Math.round(cl.r - R0)));
    let sum = 0; const list = [];
    disc(cl.r, cl.a, rad, (c, kk, f) => { list.push(c, f); sum += f; });
    for (let q = 0; q < list.length; q += 2) g[list[q]] += (cl.m * list[q + 1]) / sum;
    addMetals(k, cl.m, cl.z);
  }

  // Each ring carries a two-sided density wave that precesses at omega - kappa/2. A passing mass sets the
  // rings swinging together; because inner rings precess faster, the wave winds into two arms and dies away.
  function pulls() {
    const X = s.waveX, Y = s.waveY;
    for (let k = 0; k < NR; k++) {
      const turn = 4 * Math.PI * 0.293 * OM[k], x = X[k], y2 = Y[k], keep = 1 - 0.0022 - 0.012 * (x * x + y2 * y2);
      const c = Math.cos(turn) * keep, q = Math.sin(turn) * keep;
      X[k] = x * c - y2 * q; Y[k] = x * q + y2 * c;
    }
    for (const d of s.dwarfs) {
      const R = Math.hypot(d.x, d.y), th = 2 * Math.atan2(d.y, d.x), D = Math.hypot(R, d.z) + 6;
      if (D > 130) continue;
      const cx = Math.cos(th), cy = Math.sin(th);
      for (let k = 0; k < NR; k++) {
        const A = K.tide * d.m * (RAD[k] / D) ** 2 * (40 / D) * Math.exp(-Math.max(0, RAD[k] - D) / 10);
        X[k] += A * cx; Y[k] += A * cy;
      }
    }
    if (s.bar.a > 0.01) for (let k = 0; k < 46; k++) {
      const A = 0.05 * s.bar.a * Math.min(1, (46 - k) / 26), th = 4 * Math.PI * s.bar.ph;
      X[k] += A * Math.cos(th); Y[k] += A * Math.sin(th);
    }
    let tq = 0;
    for (let k = 0; k < NR; k++) { tideC[k] = 0.07 * X[k]; tideS[k] = 0.07 * Y[k]; waveK[k] = 1; if (k < 40) tq += X[k] * X[k] + Y[k] * Y[k]; }
    if (K.torque) sink(30, Math.min(0.03, (K.torque * tq) / 40)); // gas on a crest is pulled back by the stars and loses its spin
    for (const q of s.rings) {
      q.r += q.v; q.a *= 0.9925;
      for (let k = Math.max(0, Math.floor(q.r - 10 - R0)); k < Math.min(NR - 1, q.r + 8 - R0); k++) {
        const u = (RAD[k] - q.r) / 3.2, e = Math.exp(-u * u); waveK[k] += 1.5 * q.a * e;
        const f = Math.min(0.2, 0.09 * q.a * Math.exp(-((u + 0.8) ** 2))); // the wave carries gas out with it
        if (f > 0.004) for (let c = OFF[k], z = c + NCELL[k]; c < z; c++) { const a = g[c] * f; g[c] -= a; g[neighbour(c, 1, 0)] += a; }
      }
    }
    if (s.rings.length && s.rings[0].r > ROUT + 4) s.rings.shift();
  }
  // How strongly the wave squeezes gas in cell c: over 1 on a crest, under 1 between crests.
  function squeeze(c) {
    const k = RING[c], x = s.waveX[k], y2 = s.waveY[k];
    let q = waveK[k];
    if (W.wind) { const f = -Math.cos(2 * Math.PI * angleOf(c) - s.wind.a); if (f > 0) q += Math.min(0.9, s.wind.f) * f * f * Math.min(1, RAD[k] / 30); } // the windward edge is packed together
    if (x * x + y2 * y2 < 4e-4) return q;
    const th = 4 * Math.PI * angleOf(c);
    return Math.max(0.3, q + K.crest * (x * Math.cos(th) + y2 * Math.sin(th)));
  }

  // A cluster lit by hand sends its blast along the densest gas it touches, three cells a second, until the gas gives out.
  function runFuse() {
    const f = s.fuse;
    for (let q = 0; q < 3 && f.front.length; q++) {
      const next = [];
      for (const c of f.front) for (let u = 0; u < 6 && next.length < 14; u++) {
        const n = neighbour(c, u < 2 ? 0 : u < 4 ? -1 : 1, u & 1);
        if (n < 0 || s.t - born[n] <= K.to || g[n] * squeeze(n) < K.gStim * (1.25 - 0.62 * f.e)) continue;
        ignite(n, 1.25); next.push(n);
      }
      f.n += next.length; f.e *= 0.985; f.front = next;
    }
    if (f.front.length) return;
    if (f.n > 24) { emit('chain', { n: f.n, c: f.c, best: f.n > s.best }); s.best = Math.max(s.best, f.n); }
    s.fuse = null;
  }

  function sink(kMax, rate) {
    for (let k = 0; k < kMax; k++) for (let c = OFF[k], e = c + NCELL[k]; c < e; c++) {
      const f = g[c] * rate; g[c] -= f;
      const n = neighbour(c, -1, 0);
      if (n >= 0) g[n] += f; else s.core.fuel += f;
    }
  }

  function feedCore() {
    const core = s.core, H = s.halo, t = s.t;
    sink(3, 0.012);
    if (s.bar.a > 0.01) sink(22, 0.012 * s.bar.a);
    if (off.quasar) { core.power = 0; return; }
    if (!core.lit && core.fuel > core.need) { core.lit = true; core.since = t; core.big = core.need; emit('quasar', { n: remember('quasar', 0, { m: core.need }), m: core.need }); }
    if (core.lit) {
      const ate = Math.min(core.fuel, K.burn * (0.4 + core.fuel / 60));
      core.fuel -= ate; core.mass += ate * 0.01; core.power = ate;
      H.T += (ate * K.quasar) / H.m;
      // Wind: lifts gas off the inner rings and piles the rest into a ring.
      const reach = Math.min(NR - 2, 6 + (t - core.since) * 0.5);
      for (let k = Math.min(NR - 2, reach | 0); k >= 0; k--) {
        const f = Math.min(0.2, 0.05 * ate * Math.exp(-k / 11));
        if (f < 0.002) continue;
        for (let c = OFF[k], e = c + NCELL[k]; c < e; c++) {
          const a = g[c] * f, b = w[c] * f; g[c] -= a; w[c] -= b;
          const n = neighbour(c, 1, 0); g[n] += a * 0.75; H.m += a * 0.25 + b; flow.wind += a * 0.25 + b;
        }
      }
      if (core.fuel < K.off) { core.lit = false; core.power = 0; core.need = K.core[0] + K.core[1] * rng.next() ** 2.2; emit('dark', { lasted: t - core.since }); } // how much the next one can hoard
    }
  }

  function travellers() {
    const t = s.t;
    if (rng.chance(1 / K.dwarfs) && s.dwarfs.length < 2) {
      const a = rng.next() * 2 * Math.PI, u = rng.next();
      if (u < K.graze && !s.dwarfs.length) join(a, rng.range(1.3, 2)); // some swing round the disc and stay a while, some fall straight at the core
      else if (u > 1 - K.aim) { launch(98 * Math.cos(a), 98 * Math.sin(a), a + Math.PI + rng.range(-0.05, 0.05), 1.5, rng.range(0.9, 1.4)); Object.assign(s.dwarfs.at(-1), { z: 17, vz: 0 }); }
      else launch(98 * Math.cos(a), 98 * Math.sin(a), a + Math.PI + rng.range(-0.75, 0.75), 1.5, rng.range(0.4, 1.3));
    }
    s.stock.dwarf = Math.min(2, s.stock.dwarf + 1 / 700);
    s.stock.glob = Math.min(2, s.stock.glob + 1 / 900);
    if (W.mates && !s.mateSheet && t >= s.mateAt) arrive();
    for (const d of s.dwarfs) {
      const R = Math.hypot(d.x, d.y, d.z), acc = W.spin[0] ** 2 / (R * R + W.spin[1] ** 2 + 5);
      const drag = d.mate ? (R < 80 ? 0.0011 : 0.0001) : d.kin ? 0.00025 + 0.004 * Math.max(0, 1 - R / 48) : R < 75 ? 0.0035 * d.m : 0; // deep among the stars a companion soon sinks
      d.vx -= d.x * acc + d.vx * drag; d.vy -= d.y * acc + d.vy * drag; d.vz -= d.z * acc + d.vz * drag;
      const z0 = d.z;
      d.x += d.vx; d.y += d.vy; d.z += d.vz;
      const r = Math.hypot(d.x, d.y);
      if (r < ROUT - 2 && r > R0 && d.gas > 1 && Math.abs(d.z) < 14) {
        const f = Math.min(d.gas, d.gas * 0.02 + 0.3); d.gas -= f;
        land({ r, a: Math.atan2(d.y, d.x) / (2 * Math.PI), m: f, z: 0.1 });
      }
      if (z0 * d.z < 0 && r < ROUT) {
        if (r > R0) strike(r, Math.atan2(d.y, d.x) / (2 * Math.PI), 3.2 * Math.sqrt(d.m));
        if (r < 12 && !d.rung && d.m > 0.6) { // only the first plunge is clean enough to ring the whole disc
          d.rung = true; s.rings.push({ r: 5, v: 0.42, a: Math.min(1.1, 0.75 * Math.sqrt(d.m)) }); emit('splash', { d: d.id }); }
      }
      if (R < (d.mate ? 14 : 9) && Math.hypot(d.vx, d.vy, d.vz) < (d.mate ? 5 : 3.2)) d.done = true;
      if (R > (d.mate ? 900 : 190)) d.gone = true;
    }
    for (const d of s.dwarfs) if (d.done) {
      s.halo.m += d.gas * 0.5; s.core.fuel += d.gas * 0.12;
      for (let k = 0; k < 16; k++) s.old[k] += (d.m * 0.35) * Math.exp(-k / 6);
      emit('merger', { n: remember('merger', 0, { m: d.m, name: d.id }), d: d.id, big: !!d.mate });
      if (d.mate) { s.mateSheet = null; s.mateAt = t + K.mate * (0.7 + 1.2 * rng.next()); }
    }
    if (s.dwarfs.some((d) => d.done || d.gone)) s.dwarfs = s.dwarfs.filter((d) => !d.done && !d.gone);
    if (s.bar.a > 0) {
      s.bar.ph = fract(s.bar.ph + 0.0075);
      if (s.bar.grow > 0) { s.bar.grow--; s.bar.a = Math.min(1, s.bar.a + 0.014); }
      s.bar.a -= s.bar.a * 0.0011 + (s.core.lit ? 0.0009 : 0);
      if (s.bar.a < 0.03) { s.bar.a = 0; s.bar.calm = s.t + 1500; emit('barends'); } // the disc it stirred must cool before another can form
    }
    for (const b of s.globs) {
      b.ph += b.om; const z = Math.sin(b.ph);
      if (z * b.z < 0) {
        const p = globAt(b), r = Math.hypot(p.x, p.y);
        if (r < ROUT && r > R0) { strike(r, Math.atan2(p.y, p.x) / (2 * Math.PI), 2); b.m *= b.far ? 0.998 : 0.985; b.hits++; }
      }
      b.z = z || 1e-6; b.node += b.prec;
    }
    if (s.globs.some((b) => b.m < 0.3)) { s.globs = s.globs.filter((b) => b.m >= 0.3); emit('scattered'); }
  }

  // The loose outer stars, and a neighbour's, swing freely under every mass nearby. What falls deep into the disc leaves its gas there.
  function loose() {
    const t = s.t, near = s.dwarfs.some((d) => Math.hypot(d.x, d.y, d.z) < (d.mate ? 110 : 78)), masses = s.dwarfs.map((d) => ({ x: d.x, y: d.y, z: d.z, M: HEAVY * d.m * (W.pull ?? 1), s2: 30 + 12 * d.m }));
    s.calm = near ? 0 : s.calm + 1;
    const gas = W.mates ? 3 : 1.4;
    swing(fringe, W.spin, masses, null, (o, x, yy) => {
      if (fringe[o + 6] < 1) { fringe[o + 6] = Math.min(1, fringe[o + 6] + 1 / 2500); s.halo.m -= gas / 2500; return; }
      const r = Math.hypot(x, yy), rest = W.fringe[0];
      if (r < rest * 0.8 && r > R0) { fringe[o + 6] = 0; land({ r, a: Math.atan2(yy, x) / (2 * Math.PI), m: gas, z: s.halo.Z }); }
    });
    s.due = tidy(fringe, s.due, 0, s.calm > (W.mates ? 130 : 420), 1.25, (j) => lay(fringe, j, W.fringe, W.spin, null));
    if (!s.mateSheet) return;
    const d = s.dwarfs.find((q) => q.mate);
    swing(s.mateSheet, W.spin, masses, d ? about(d) : undefined);
    s.mateDue = d ? tidy(s.mateSheet, s.mateDue, SJ, Math.hypot(d.x, d.y, d.z) > 105, 1.6, (j) => lay(s.mateSheet, j, MATE, W.spin, about(d))) : null;
  }
  // Puts one torn ring at a time back on its circle, once it has faded from sight.
  function tidy(f, due, row, quiet, limit, put) {
    if (due) { if (s.t < due.at) return due; put(due.j); s.laid[row + due.j] = s.t; }
    if (quiet) for (let q = 0; q < SJ; q++) if (stretch(f, q) > limit) return { j: q, at: s.t + FADE };
    return null;
  }
  const about = (d) => ({ x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, vz: d.vz, M: HEAVY * d.m, s2: 30 + 12 * d.m, inc: d.inc, node: d.node, turn: d.turn });
  // Length of a ring of the sheet against the circle it should be.
  function stretch(f, j) {
    let L = 0, R = 0, o = j * SI * SF, p = o + (SI - 1) * SF;
    for (let i = 0; i < SI; i++, p = o, o += SF) { L += Math.hypot(f[o] - f[p], f[o + 1] - f[p + 1], f[o + 2] - f[p + 2]); R += Math.hypot(f[o], f[o + 1]); }
    return L / ((2 * Math.PI * R) / SI + 1);
  }
  function arrive() {
    const a = rng.next() * 2 * Math.PI, way = rng.chance(0.7) ? 1 : -1, m = rng.range(3.2, 5.2), v = rng.range(0.22, 0.38);
    const d = { id: s.uid++, x: 380 * Math.cos(a), y: 380 * Math.sin(a), z: rng.range(-70, 70), vx: -v * way * Math.sin(a), vy: v * way * Math.cos(a), vz: rng.range(-0.06, 0.06), m, gas: 110 * m, mate: true, inc: rng.range(-1.1, 1.1), node: rng.next() * 2 * Math.PI, turn: rng.chance(0.6) ? 1 : -1, close: 0, far: 0 };
    s.dwarfs.push(d); s.mateSheet = sheet(MATE, W.spin, about(d)); emit('neighbour', { d: d.id });
  }
  const MATE = [2, 27];

  // The galaxy's own orbit through its cluster. Deep in, the hot gas is dense and it falls fast.
  function fallThrough() {
    const q = s.fall, r2 = q.x * q.x + q.y * q.y, a = 0.05 / (r2 + 3600);
    if (s.t % 60 === 0) { q.vx += rng.gauss() * 0.004; q.vy += rng.gauss() * 0.004; }
    const v2 = q.vx * q.vx + q.vy * q.vy, E = 0.5 * v2 + 0.025 * Math.log(r2 + 3600), pull = (0.279 - E) * 0.004;
    q.vx += -q.x * a + q.vx * pull; q.vy += -q.y * a + q.vy * pull; q.x += q.vx; q.y += q.vy;
    const f = Math.min(2.2, (27 * v2) / (1 + r2 / 12100) ** 1.2), was = s.wind.f;
    s.wind.f += (f - s.wind.f) * 0.02; s.wind.a = Math.atan2(-q.vy, -q.vx);
    if (was < 0.6 && s.wind.f >= 0.6) emit('gale'); if (was > 0.12 && s.wind.f <= 0.12) emit('lull');
  }
  // Ram pressure against the pull of the old stars (Gunn & Gott 1972): the rim goes first, and the windward side.
  function strip() {
    const f = s.wind.f; if (f < 0.05) return;
    const wc = Math.cos(s.wind.a), ws = Math.sin(s.wind.a);
    for (let k = s.t & 3; k < NR; k += 4) {
      const hold = 0.10 + 1.5 * Math.exp(-RAD[k] / 15); if (f * 1.3 < hold * 0.5) continue;
      const o = OFF[k], n = NCELL[k], ph = s.phase[k], ring = 14 * ((k / 14) | 0);
      const step = (2 * Math.PI) / n, cs = Math.cos(step), sn = Math.sin(step), a0 = 2 * Math.PI * (ph - 0.5 / n);
      let u = null, held = -1, X = Math.cos(a0), Y = Math.sin(a0); // cells side by side mostly tear into the same clump
      for (let i = 0; i < n; i++) {
        const X0 = X; X = X * cs - Y * sn; Y = Y * cs + X0 * sn;
        const c = o + i, x = (f * (0.45 + 0.75 * Math.max(0, -(X * wc + Y * ws)))) / (hold * (0.5 + 0.6 * g[c])) - 1;
        if (x <= 0) continue;
        const q = Math.min(0.14, 0.022 * x), a = g[c] * q, b = w[c] * q;
        g[c] -= a; w[c] -= b; flow.wind += a + b; flow.torn += a;
        const key = ((fract((i + 0.5) / n + ph) * 14) | 0) + ring; if (key !== held) { held = key; u = s.torn[key] ??= [0, 0, 0, 0]; }
        const r = a * RAD[k];
        u[0] += a; u[1] += r * X; u[2] += r * Y; u[3] += a * s.Z[k];
        if (u[0] > 6 + s.knots.length * 0.06) { tear(u); delete s.torn[key]; held = -1; }
      }
    }
  }
  function tear([M, X, Y, Z]) {
    const x = X / M, yy = Y / M, r = Math.hypot(x, yy) + 1e-6, v = r * 2 * Math.PI * spinAt(W.spin, r);
    s.knots.push({ id: s.uid++, x, y: yy, z: rng.range(-1, 1), vx: (-v * yy) / r + rng.gauss() * 0.12, vy: (v * x) / r + rng.gauss() * 0.12, vz: 0.1 + rng.gauss() * 0.06, m: M, Z: Z / M, at: s.t, lit: -1e6 });
  }
  // Torn gas rides the wind, cools, and lights up on its own. When the wind drops, some of it falls home.
  function knots() {
    const f = s.wind.f, t = s.t, wx = 5 * Math.cos(s.wind.a), wy = 5 * Math.sin(s.wind.a), V2 = W.spin[0] ** 2, T2 = W.spin[1] ** 2;
    for (const q of s.knots) {
      const R2 = q.x * q.x + q.y * q.y + q.z * q.z, a = V2 / (R2 + T2 + 60), d = 0.0055 * f * Math.cbrt(6 / q.m);
      q.vx += -q.x * a + (wx - q.vx) * d; q.vy += -q.y * a + (wy - q.vy) * d; q.vz += -q.z * a + (1.6 - q.vz) * d;
      const z0 = q.z; q.x += q.vx; q.y += q.vy; q.z += q.vz; q.m *= 1 - 0.0011;
      if (t - q.at > 12 && t - q.lit > 38 && q.m > 1.6 && rng.chance(0.02 + 0.004 * q.m)) {
        const burnt = q.m * 0.13; q.m -= burnt * 1.7; q.lit = t; q.y0 = burnt; s.stars += burnt; s.nstars++; s.made.cc++; s.made.cr += 0.3; emit('kindle', { d: q.id });
      }
      const r = Math.hypot(q.x, q.y);
      if (t - q.at > 30 && z0 * q.z <= 0 && r < ROUT - 4 && r > R0) { land({ r, a: Math.atan2(q.y, q.x) / (2 * Math.PI), m: q.m, z: q.Z }); q.m = 0; }
      if (R2 > 52000) q.m = 0;
    }
    if (t % 5 === 0) s.knots = s.knots.filter((q) => q.m > 0.7);
  }

  const globAt = (b) => {
    const r = b.r * (1 + b.e * Math.cos(b.ph * 0.73 + b.node * 3)), c = Math.cos(b.ph), q = Math.sin(b.ph);
    return { x: r * (Math.cos(b.node) * c - Math.sin(b.node) * q * Math.cos(b.inc)), y: r * (Math.sin(b.node) * c + Math.cos(b.node) * q * Math.cos(b.inc)), z: r * q * Math.sin(b.inc) };
  };
  const launch = (x, yy, dir, speed, mass, mine = false) => {
    const d = { id: s.uid++, x, y: yy, z: rng.range(-28, 28), vx: speed * Math.cos(dir), vy: speed * Math.sin(dir), vz: rng.range(-0.25, 0.25), m: mass, gas: 260 * mass, mine };
    s.dwarfs.push(d); emit('dwarf', { d: d.id, m: mass });
  };
  // A companion on an orbit of its own, along with the turn of the disc.
  const join = (a, mass, mine) => { launch(92 * Math.cos(a), 92 * Math.sin(a), a + Math.PI / 2 + 0.1, 1.95, mass, mine); Object.assign(s.dwarfs.at(-1), { kin: true, gas: 0, z: 18, vz: 0 }); };
  // Something heavy drops through the disc: gas is squeezed and what is ripe ignites.
  const strike = (r, a, rad) => { let n = 0; disc(r, a, rad, (c) => { if (g[c] > 0.45 && s.t - born[c] > K.to) { ignite(c, 1.3); n++; } }); return n; };

  // A line of life brought from another galaxy sheds the rays better and settles poorer ground.
  function life() {
    const t = s.t, seedling = s.cargo?.kind === 'life' ? s.cargo.id : 0, n = s.worlds.length, open = Math.max(0, 1 + 8 / (1 + n / 2.5) - n / 200); // empty ground is settled soonest, crowded ground hardly at all
    for (let q = s.worlds.length < 8 ? 12 : 4; q > 0; q--) {
      const c = (rng.next() * NC) | 0, z = off.metals ? 0 : s.Z[RING[c]];
      if (t - born[c] > 240 && z > K.lifeZ && rng.chance(K.settle * open * Math.min(1.5, z + (seedling ? 0.35 : 0))) && !claimed[c]) settle(c, seedling);
    }
    let lost = false;
    for (const v of s.worlds) {
      if (rng.chance(1 / 1800)) v.dead = 'age';
      else if (off.sterilising) continue;
      else if (t - born[v.c] === K.blow) v.dead = 'own';
      else for (let q = 0; q < 6 && !v.dead; q++) {
        const n = neighbour(v.c, q < 2 ? 0 : q < 4 ? -1 : 1, q & 1);
        if (n >= 0 && t - born[n] === K.blow && rng.chance(seedling ? 0.13 : 0.3)) v.dead = 'near';
      }
      if (v.dead) { lost = true; flow.lost++; if (t - v.t > 1500 && has('worlds')) emit('silence', { id: v.id, lived: t - v.t, c: v.c, why: v.dead }); }
      else if (has('ark') && t - v.t > 500 && rng.chance(1 / (900 + 20 * s.worlds.length))) {
        const n = neighbour(v.c, rng.int(3) - 1, rng.int(2));
        if (n >= 0 && t - born[n] > 60 && !claimed[n]) settle(n, v.id);
      }
      if (t - v.t === 1500) { if (has('ark')) s.stock.ark = Math.min(3, s.stock.ark + 1); if (has('worlds')) emit('elder', { id: v.id, c: v.c, n: remember('world', v.c, { id: v.id }) }); }
    }
    if (lost) s.worlds = s.worlds.filter((v) => { if (v.dead) claim(v.c, -1); return !v.dead; });
  }
  const settle = (c, from) => { const v = { id: s.uid++, c, t: s.t, from }; flow.seeded++; s.worlds.push(v); claim(c, 1); if (s.worlds.length === 1 && has('worlds')) emit('life', { id: v.id, c }); };

  const oldCell = () => { for (let q = 0; q < 40; q++) { const c = (rng.next() * NC) | 0; if (rng.next() * 1.2 < s.old[RING[c]]) return c; } return 0; };
  function remnants() {
    let oldMass = 0;
    for (let k = 0; k < NR; k++) oldMass += s.old[k] * NCELL[k];
    if (rng.chance(oldMass * 1.0e-6)) { // white dwarf passes its limit
      const c = oldCell(), k = RING[c];
      s.made.ia++; s.Z[k] += 0.4 / Math.max(4, ringMass[k]);
      emit('whitedwarf', { c });
    }
    if (rng.chance(oldMass * 5e-7)) kilonova(oldCell());
    if (s.burn.length && rng.chance(s.burn.length * 4e-6)) {
      const c = s.burn[rng.int(s.burn.length)];
      emit('hypernova', { c, n: remember('remnant', c) });
    }
  }

  const B = 14, A = 48, bins = new Float64Array(B * A), radial = new Float64Array(NR);
  // Share of young light that lies on a trailing m-armed logarithmic spiral, best m.
  function order() {
    bins.fill(0); radial.fill(0);
    let tot = 0;
    for (const c of s.burn) {
      const k = RING[c]; if (k < 4) continue;
      const b = Math.min(B - 1, (Math.log(RAD[k] / 7.5) / Math.log(ROUT / 7.5) * B) | 0);
      bins[b * A + ((angleOf(c) * A) | 0)]++; tot++; radial[k]++;
    }
    let best = 0, bm = 0;
    if (tot < 30) return; // too few to have a shape
    for (let mm = 2; mm <= 4; mm++) for (let p = 1; p <= 5; p++) {
      let re = 0, im = 0;
      for (let b = 0; b < B; b++) for (let i = 0; i < A; i++) {
        const v = bins[b * A + i]; if (!v) continue;
        const f = mm * ((2 * Math.PI * (i + 0.5)) / A) + p * mm * 0.8 * (b / B) * Math.log(ROUT / 7.5);
        re += v * Math.cos(f); im += v * Math.sin(f);
      }
      const q = Math.hypot(re, im) / tot;
      if (q > best) { best = q; bm = mm; }
    }
    const a = s.avg;
    a.order += (best - a.order) * 0.25; a.m = bm;
    let band = 0;
    for (let k = 0; k < NR - 9; k++) { let q = 0; for (let j = 0; j < 9; j++) q += radial[k + j]; band = Math.max(band, q); }
    a.ring += (band / tot - a.ring) * 0.25;
  }

  // Names for what the galaxy is doing, with enough hysteresis not to chatter.
  function judge() {
    const a = s.avg, r = a.births / Math.max(8, a.slow);
    let far = 0; const edge = W.fringe[1] * 1.22; for (let o = 0; o < fringe.length; o += SF * 5) if (Math.hypot(fringe[o], fringe[o + 1], fringe[o + 2]) > edge) far++;
    s.strain = (far * 5) / NS;
    const mate = s.dwarfs.find((d) => d.mate), D = mate ? Math.hypot(mate.x, mate.y, mate.z) : 1e9, was = s.mood;
    let now = 'floc';
    if (s.core.lit && s.core.big > 90) now = 'quasar';
    else if (D < 75) now = 'bridge';
    else if (s.rings.some((q) => q.r > 16 && q.a > 0.2)) now = 'splash';
    else if (W.wind && s.wind.f > 0.55 && s.knots.length > 12) now = 'jelly';
    else if (a.m === 2 && a.order > 0.5 && !W.lumpy && !W.mates) now = 'grand';
    else if (s.strain > (W.lumpy ? 0.5 : 0.11) && s.calm < (W.mates ? 420 : 240)) now = 'tails';
    else if (r > 1.45) now = 'burst';
    else if (a.births < K.red && a.slow < K.red * 2.4) now = 'red';
    else if (r < 0.6) now = W.lumpy ? 'blown' : 'quiet';
    else if (a.ring > 0.52 && !W.lumpy) now = 'ring';
    else if (s.bar.a > 0.45) now = 'barred';
    else if (W.lumpy) now = 'fires';
    else if (a.order > 0.42 && a.m === 2) now = 'grand';
    else if (W.wind) now = s.wind.f > 0.2 ? 'bow' : 'calm';
    if (now !== was && s.t - s.moodAt > (now === 'quasar' || now === 'bridge' ? 10 : 90)) {
      s.mood = now; s.moodAt = s.t; s.moodOld = false; if (now !== 'floc') emit(now, { m: a.m });
    }
    // Held long enough, a new form goes into the atlas.
    if (!s.moodOld && s.t > s.start && s.t - s.moodAt > (now === 'quasar' ? 24 : 60)) { s.moodOld = true; const id = s.mood; if (!s.forms.includes(id)) { s.forms.push(id); emit('form', { form: id, n: remember('form', 0, { form: id }) }); } }
  }

  function discover() {
    for (const e of ELEMENTS) {
      if (s.found.includes(e.sym) || s.made[e.process] < e.need) continue;
      s.found.push(e.sym); emit('element', { sym: e.sym });
      for (const u of UNLOCKS) if (u.el === e.sym) { s.unlocks.push(u.id); if (u.id === 'voyage') s.stock.ark = Math.max(1, s.stock.ark); emit('unlock', { id: u.id }); }
    }
  }

  const polar = (x, yy) => { const px = ((x - 0.5) / DISC) * ROUT, py = ((yy - 0.5) / DISC) * ROUT; return { px, py, r: Math.hypot(px, py), a: Math.atan2(py, px) / (2 * Math.PI) }; };
  const actions = () => {
    const calm = s.t - s.core.stirred > 40; // the inner disc needs time to settle after being swept
    const list = [{ id: 'pour', label: 'Pour gas', cost: CUP, ready: s.stock.web >= CUP }];
    if (has('ignite')) list.push({ id: 'ignite', label: 'Ignite', cost: 0, ready: !s.fuse });
    if (has('dwarf')) list.push({ id: 'dwarf', label: 'Send a dwarf galaxy', cost: 1, ready: s.stock.dwarf >= 1 && s.dwarfs.filter((d) => !d.mate).length < 3 });
    if (has('companion')) list.push({ id: 'companion', label: 'Invite a companion', cost: 2, ready: s.stock.dwarf >= 2 && !s.dwarfs.some((d) => d.kin) });
    if (has('core')) list.push({ id: 'feed', label: 'Feed the core', cost: 0, ready: !s.core.lit && s.t - (s.core.fed ?? -9) >= 3 }, { id: 'starve', label: 'Starve the core', cost: 0, ready: calm });
    if (has('globular')) list.push({ id: 'globular', label: 'Set a globular cluster', cost: 1, ready: s.stock.glob >= 1 && s.globs.length < 7 });
    if (has('bar')) list.push({ id: 'bar', label: 'Stir up a bar', cost: 0, ready: !s.bar.a && s.t > s.bar.calm });
    if (has('ark')) list.push({ id: 'ark', label: 'Send an ark', cost: 1, ready: s.stock.ark >= 1 && s.worlds.length > 0 });
    if (has('collide')) list.push({ id: 'collide', label: 'Collide neutron stars', cost: 0, ready: s.t - s.lastCollide > 1800 });
    return list;
  };
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(2, Math.max(-1, v)) : d);

  function act(id, o = {}) {
    if (id === 'travel') return travel(o ?? {});
    const a = actions().find((q) => q.id === id);
    if (!a || !a.ready) return false;
    const x = num(o?.x, 0.5), yy = num(o?.y, 0.5), p = polar(x, yy);
    const r = Math.min(ROUT - 2, Math.max(R0 + 1, p.r));
    switch (id) {
      case 'pour':
        if (p.r > ROUT + 4) return false;
        s.stock.web -= CUP; land({ r, a: p.a, m: CUP, z: s.cargo?.kind === 'metals' ? 1.1 : 0 }, 2.1); return true;
      case 'ignite': {
        if (p.r > ROUT + 2) return false;
        const from = s.burn.length, n = strike(r, p.a, 2.6);
        if (n) s.fuse = { front: s.burn.slice(from), e: 1, n, c: s.burn[from] };
        return n > 0;
      }
      case 'dwarf': {
        const q = polar(num(o.x2, 0.5), num(o.y2, 0.5)), l = Math.max(40, p.r) / (p.r || 1);
        s.stock.dwarf -= 1;
        const px = p.r ? p.px * l : 98, py = p.r ? p.py * l : 0;
        launch(px, py, Math.atan2(q.py - py, q.px - px || 1e-9), 1.6, 0.9, true); Object.assign(s.dwarfs.at(-1), { z: 17, vz: 0 }); return true;
      }
      case 'companion': {
        s.stock.dwarf -= 2; join(p.a * 2 * Math.PI, 1.9, true); return true;
      }
      case 'feed': s.core.fed = s.t; sink(13, 0.05); return true;
      case 'starve': s.core.stirred = s.t; for (let k = 0; k < 8; k++) for (let c = OFF[k], e = c + NCELL[k]; c < e; c++) { const f = g[c] * 0.6; g[c] -= f; w[c] += f * 0.5; s.halo.m += f * 0.5; } return true;
      case 'globular': {
        s.stock.glob -= 1;
        const b = { id: s.uid++, r: Math.max(12, r), e: 0.15, inc: rng.range(0.7, 1.4), node: p.a * 2 * Math.PI, ph: 0.25, om: 2 * Math.PI * spinAt(W.spin, Math.max(12, r)) * 0.9, prec: rng.range(-0.0015, 0.0015), m: 1, z: 0.2, hits: 0 };
        s.globs.push(b); return true;
      }
      case 'bar': s.bar.a = Math.max(0.05, s.bar.a); s.bar.grow = 80; s.bar.ph = p.a; emit('bar'); return true;
      case 'ark': {
        const c = cellAt(Math.round(r - R0) >= NR ? NR - 1 : Math.max(0, Math.round(r - R0)), p.a);
        if (claimed[c] || s.t - born[c] < 20) return false;
        s.stock.ark -= 1; s.lastArk = s.t; settle(c, s.worlds[0].id); return true;
      }
      case 'collide': s.lastCollide = s.t; kilonova(cellAt(Math.max(0, Math.min(NR - 1, Math.round(r - R0))), p.a)); return true;
    }
    return false;
  }

  // The path a dwarf would take if sent from here to there: points in disc radii, and where it crosses the disc.
  function trace(o) {
    const p = polar(num(o.x, 0.5), num(o.y, 0.5)), q = polar(num(o.x2, 0.5), num(o.y2, 0.5)), l = Math.max(40, p.r) / (p.r || 1), dir = Math.atan2(q.py - p.py * l, q.px - p.px * l || 1e-9), out = [], hits = [];
    let x = p.px * l, yy = p.py * l, z = 17, vx = 1.6 * Math.cos(dir), vy = 1.6 * Math.sin(dir), vz = 0;
    for (let i = 0; i < 230; i++) {
      const R = Math.hypot(x, yy, z), acc = W.spin[0] ** 2 / (R * R + W.spin[1] ** 2 + 5), drag = R < 75 ? 0.0035 * 0.9 : 0, z0 = z;
      vx -= x * acc + vx * drag; vy -= yy * acc + vy * drag; vz -= z * acc + vz * drag; x += vx; yy += vy; z += vz;
      if (i % 3 === 0) out.push([x / ROUT, yy / ROUT, z / ROUT]);
      if (z0 * z < 0 && Math.hypot(x, yy) < ROUT) hits.push([x / ROUT, yy / ROUT, 0]);
      if (hits.length > 1) break;
    }
    return { out, hits };
  }

  // Leaves for another galaxy with one thing aboard. The one left behind is kept as its rings, halo and age, and grows new arms by the time you return.
  function travel(o) {
    const to = o.world === HOME || GROUNDS[o.world] ? String(o.world) : null;
    if (!to || to === s.world || !Object.hasOwn(GROUNDS, to) || !has('voyage')) return false;
    const back = !!s.left[to], arks = s.stock.ark - (back ? 0 : 1);
    if (arks < 0) return false;
    const kind = ['life', 'glob', 'metals'].includes(o.cargo) ? o.cargo : 'metals', from = s.world, elder = s.worlds.reduce((a, v) => (!a || v.t < a.t ? v : a), null);
    if (kind === 'life' && !elder && !s.cargo) return false;
    s.left[from] = { t: s.t - s.start, mood: s.mood, Z: s.Z.slice(), old: s.old.slice(), halo: { ...s.halo }, mass: s.core.mass, n: s.named };
    const id = kind === 'life' ? elder?.id ?? s.cargo?.id ?? 1 : s.uid++;
    Object.assign(s, fresh(rng, GROUNDS[to]), { world: to, cargo: { kind, from, id } }); s.stock.ark = arks;
    const L = s.left[to];
    if (L) { s.Z = L.Z.slice(); s.old = L.old.slice(); Object.assign(s.halo, L.halo); s.core.mass = L.mass; }
    sim.begin(L ? L.t + 500 : 0);
    if (kind === 'life') for (let q = 0, n = 0; q < 60 && n < 5; q++) { const c = (rng.next() * NC) | 0; if (!claimed[c] && s.t - born[c] > 30) { settle(c, id); n++; } }
    if (kind === 'glob') { s.globs.push({ id, r: 30, e: 0.3, inc: 1.0, node: rng.next() * 6.28, ph: 0.25, om: 2 * Math.PI * spinAt(W.spin, 30) * 0.9, prec: 0.0012, m: 2.2, z: 0.2, hits: 0, far: true }); }
    if (kind === 'metals') { s.halo.Z += 0.5; }
    events = []; emit('arrived', { world: to, from, cargo: kind, back });
    return true;
  }

  // Plain facts about a place, for the interface.
  function look(x, yy) {
    const p = polar(num(x, 0.5), num(yy, 0.5));
    if (p.r < R0 + 1.5) return { kind: 'core', fuel: s.core.fuel, need: s.core.need, lit: s.core.lit, bar: s.bar.a, stirred: !s.bar.a && s.t <= s.bar.calm };
    if (p.r > ROUT + 1.5) return { kind: 'sky' };
    const c = cellAt(Math.max(0, Math.min(NR - 1, Math.round(p.r - R0))), p.a);
    let world = null, best = 2.6;
    for (const v of s.worlds) { const dr = v.c === c ? 0 : RAD[RING[v.c]] - p.r, d = Math.hypot(dr, (fract(angleOf(v.c) - p.a + 0.5) - 0.5) * 2 * Math.PI * p.r); if (d < best) { best = d; world = v; } }
    const at = world ? world.c : c, k = RING[at];
    let burning = 0, ripe = 0;
    for (const dir of [0, -1, 1]) for (const side of [0, 1]) { const n = neighbour(at, dir, side); if (n < 0) continue; if (s.t - born[n] < K.to) burning++; else if (g[n] > K.gStim * 0.75) ripe++; }
    return { kind: world ? 'world' : 'cell', c: at, k, age: s.t - born[at], gas: g[at], warm: w[at], metals: s.Z[k], ripeness: (g[at] / K.gStim) ** 2, burning, ripe, world };
  }

  const sim = {
    s, look, trace, tick, act, actions, angleOf, neighbour, globAt, ringOf: (c) => RING[c],
    // Fills the ground with gas and lets it run until it has a shape. `age` is how long it had lived when last seen.
    begin(age = 0) {
      ground();
      for (let c = 0; c < NC; c++) { const k = RING[c]; g[c] = (0.5 + rng.next() * 0.9) * (0.4 + PROFILE[k]) * (shape ? 0.3 + shape[c] : 1); w[c] = 0.35; y[c] = m[c] = 0; born[c] = -9999; }
      for (let j = 0; j < SJ; j++) lay(fringe, j, W.fringe, W.spin, null);
      const keep = { made: { ...s.made }, stars: s.stars, found: s.found.slice(), unlocks: s.unlocks.slice(), forms: s.forms.slice(), atlas: s.atlas.slice(), named: s.named, stock: { ...s.stock } };
      for (let i = 0; i < 500; i++) tick();
      Object.assign(s, keep); s.start = s.t - age; events = [];
      s.avg.slow = s.avg.births; s.mood = W.lumpy ? 'fires' : W.wind ? 'calm' : 'floc'; s.moodAt = s.t; s.moodOld = false;
    },
    metrics: () => ({ gas: s.avg.gas, births: s.avg.births, halo: s.halo.T, arms: s.avg.order, core: s.core.fuel, metals: s.avg.metals, worlds: s.avg.worlds }),
    drainEvents() { const e = events; events = []; return e; },
    shock(name) {
      if (name === 'blowout') { let q = 0; for (let c = 0; c < NC; c++) { q += g[c] * 0.8; g[c] *= 0.2; } s.halo.T = (s.halo.T * s.halo.m + 6 * q) / (s.halo.m + q); s.halo.m += q; }
      if (name === 'drought') { for (let c = 0; c < NC; c++) { g[c] *= 0.5; w[c] *= 0.5; } s.halo.m *= 0.6; }
      if (name === 'collision') { launch(48, 12, Math.PI, 1.2, 6); s.dwarfs.at(-1).z = 5; }
    },
    progress: () => ({ score: s.stars, unlocks: s.unlocks.slice(), collection: s.found.length + s.named }),
    save() { const o = { ...s, rng: rng.state() }; for (const f of [...PACKED, 'born']) o[f] = enc(s[f]); if (s.mateSheet) o.mateSheet = enc(s.mateSheet); return JSON.stringify(o); },
  };
  ground();
  return sim;
}

const near = (rng, r) => { const a = rng.next() * 2 * Math.PI; return { x: 0.5 + DISC * r * Math.cos(a), y: 0.5 + DISC * r * Math.sin(a) }; };
export const bots = {
  // Pours into quiet ground, keeps dwarfs and clusters coming, and lets the core starve.
  greedy(sim, rng) {
    const s = sim.s, ready = new Set(sim.actions().filter((a) => a.ready).map((a) => a.id));
    if (ready.has('pour')) { const p = near(rng, 0.35 + 0.5 * rng.next()); for (let q = 0; q < 4; q++) sim.act('pour', p); }
    if (ready.has('dwarf') && s.avg.births < s.avg.slow) { const p = near(rng, 1.7), q = near(rng, 0.4); sim.act('dwarf', { ...p, x2: q.x, y2: q.y }); }
    for (const id of ['globular', 'bar', 'companion']) if (ready.has(id)) sim.act(id, near(rng, 0.3 + 0.6 * rng.next()));
    if (ready.has('ark')) sim.act('ark', near(rng, 0.8 + 0.15 * rng.next()));
    if (ready.has('collide')) sim.act('collide', near(rng, rng.next()));
    if (ready.has('ignite') && s.halo.T < 1.8) sim.act('ignite', near(rng, 0.3 + 0.6 * rng.next()));
  },
  // Burns everything as soon as it can and keeps the core awake.
  griefer(sim, rng) {
    for (let q = 0; q < 12; q++) sim.act('ignite', near(rng, rng.next()));
    sim.act('feed'); sim.act('pour', near(rng, 0.1)); sim.act('collide', near(rng, 0.5));
    const p = near(rng, 1.7); sim.act('dwarf', { ...p, x2: 0.5, y2: 0.5 });
    if (rng.chance(0.2)) sim.act('starve');
  },
};
