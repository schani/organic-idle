// A disc of gas cells in differential rotation. Star formation spreads from cell to cell
// (Gerola & Seiden 1978); shear winds the chain reaction into arms.
import { makeRng } from '../../shared/rng.js';
import { ELEMENTS } from './elements.js';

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

const V = 2, TURN = 5;
// Turns per second at radius r (cells): rising in the core, flat outside.
export const omega = (r) => V / Math.sqrt(r * r + TURN * TURN) / (2 * Math.PI);
const OM = RAD.map(omega);
const PROFILE = RAD.map((r) => Math.exp(-r / 34) + 0.35 * Math.exp(-(((r - 38) / 14) ** 2)));


export const K = {
  cool: 0.0058, zCool: 1.8,             // warm gas settling into cold clouds; metals speed it
  clump: 0.05, spread: 0.006,          // self-gravity against plain diffusion
  spont: 0.02, gSpont: 1.35,          // clouds that collapse unprompted
  stim: 2.2, gStim: 1.05,              // clouds set off by a neighbour
  from: 3, to: 11, blow: 5,            // seconds after birth: propagation window, supernova
  eps: 0.08, hot: 0.2, warm: 0.46, sweep: 0.21,
  infall: 6, press: 3900, web: 4, rain: 0.008, dew: 0.0007, wet: 1500, heat: 9, radiate: 1 / 500, escape: 0.0016,
  agb: 1 / 1500, back: 0.5, metal: 1.7, vent: 570,
  tide: 0.02, crest: 0.6,
  on: 60, off: 5, burn: 1, quasar: 60,
};
export const OLDEN = 110; // seconds for a cluster's blue light to fade
const DWARF_EVERY = 1900, WEB_MAX = 420, CUP = 60;

export const UNLOCKS = [
  { id: 'ignite', el: 'O' }, { id: 'infrared', el: 'C' }, { id: 'radio', el: 'Ar' }, { id: 'dwarf', el: 'Al' },
  { id: 'core', el: 'Fe' }, { id: 'globular', el: 'Ba' }, { id: 'worlds', el: 'P' }, { id: 'xray', el: 'Cr' },
  { id: 'bar', el: 'K' }, { id: 'collide', el: 'Os' }, { id: 'ark', el: 'Mo' }, { id: 'companion', el: 'F' },
];

export const meta = {
  id: 'pinwheel', title: 'Pinwheel', tagline: 'Tend a galaxy. Too quiet and it fades, too bright and it blows itself apart.',
  ticksPerSecond: 1, warmup: 3600, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    gas: { lo: 0.25, hi: 1.1, desc: 'cold gas per cell' },
    births: { lo: 0.5, hi: 130, desc: 'clusters born per second' },
    halo: { lo: 0.9, hi: 4.5, desc: 'temperature of the halo' },
    arms: { lo: 0.08, hi: 0.95, desc: 'how much of the young light lies along spiral arms' },
    core: { lo: 0.5, hi: 130, desc: 'fuel around the black hole' },
    metals: { lo: 0.35, hi: 1.6, desc: 'metals in newborn clusters, sun = 1' },
    worlds: { lo: 0, hi: 90, desc: 'living worlds' },
  },
  forces: {
    gravity: 'holds the halo and gathers gas into clouds that collapse',
    propagation: 'young clusters set off their neighbours',
    feedback: 'supernovae blow gas out of the disc and heat the halo',
    cooling: 'halo gas cools and rains back',
    quasar: 'the core lights when fed and blows its food away',
    metals: 'metals speed cooling',
    infall: 'fresh gas arrives from between the galaxies',
    sterilising: 'supernovae put out living worlds',
  },
  shocks: {
    blowout: 'most of the cold gas is thrown into the halo',
    collision: 'a large dwarf galaxy falls straight into the disc',
    drought: 'half of the gas is stripped away',
  },
};

const wrapN = (i, n) => (i < 0 ? i + n : i >= n ? i - n : i);
const fract = (x) => x - Math.floor(x);
const poisson = (rng, m) => { let n = 0, l = Math.exp(-m), p = rng.next(); while (p > l && n < 50) { n++; p *= rng.next(); } return n; };

const FLOATS = ['g', 'w', 'y', 'm'];
const enc = (a) => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const dec = (str, T) => { const s = atob(str), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return new T(b.buffer); };

export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed);
  const s = {
    t: 0, ablate, phase: RAD.map(() => rng.next()), Z: RAD.map((r) => 0.5 * Math.exp(-r / 60)), old: RAD.map((r) => 1.6 * Math.exp(-r / 13)),
    halo: { m: 3000, T: 1.2, Z: 0.3, wet: 0.3, cloud: 0, next: 40 },
    core: { fuel: 12, lit: false, mass: 4, power: 0, since: 0, stirred: -99 },
    ringMass: new Array(NR).fill(100), waveX: new Array(NR).fill(0), waveY: new Array(NR).fill(0), burn: [], clouds: [], dwarfs: [], globs: [], worlds: [], bar: { a: 0, ph: 0, calm: 0 }, stock: { dwarf: 0, glob: 0, web: 200 },
    made: { cc: 0, agb: 0, ia: 0, ns: 0, cr: 0 }, stars: 0, nstars: 0, found: ['H', 'He', 'Li'], unlocks: [],
    atlas: [], named: 0, uid: 1, score: 0,
    mood: '', moodAt: 0, avg: { births: 60, slow: 60, order: 0.2, m: 2, ring: 0.3, worlds: 0, rain: 9, wind: 9, seeded: 0, lost: 0, enriched: 4, thinned: 4, metals: 0.5 },
  };
  for (const f of FLOATS) s[f] = new Float32Array(NC);
  s.born = new Int32Array(NC).fill(-9999);
  for (let c = 0; c < NC; c++) { s.g[c] = (0.5 + rng.next() * 0.9) * (0.4 + PROFILE[RING[c]]); s.w[c] = 0.35; }
  s.rng = rng.state();
  const sim = wrap(s);
  for (let i = 0; i < 500; i++) sim.tick();
  sim.begin();
  return sim;
}

export function loadSim(str) {
  const s = JSON.parse(str);
  for (const f of FLOATS) s[f] = dec(s[f], Float32Array);
  s.born = dec(s.born, Int32Array);
  return wrap(s);
}

function wrap(s) {
  const rng = makeRng(s.rng);
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, s.ablate.includes(f)]));
  const { g, w, y, m, born, ringMass } = s;
  const claimed = new Uint8Array(NC); // living worlds within five cells along the ring
  const claim = (c, d) => { const o = OFF[RING[c]], n = NCELL[RING[c]]; for (let q = -5; q <= 5; q++) claimed[o + (c - o + q + n) % n] += d; };
  for (const v of s.worlds) claim(v.c, 1);
  const smooth = new Float32Array(NC);
  const tideC = new Float64Array(NR), tideS = new Float64Array(NR);
  let rainNorm = 0;
  for (let k = 0; k < NR; k++) rainNorm += NCELL[k] * PROFILE[k];
  let events = [];
  const emit = (type, d = {}) => events.push({ type, t: s.t, ...d });
  const has = (id) => s.unlocks.includes(id);

  const flow = { rain: 0, wind: 0, seeded: 0, lost: 0, enriched: 0, thinned: 0 }; // this second only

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
    flow.wind += out; flow.enriched += K.metal * young;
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
    s.atlas.push({ id, kind, t: s.t, c, ...extra });
    if (s.atlas.length > 160) s.atlas.shift();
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

  function tick() {
    s.t++;
    const t = s.t, H = s.halo, core = s.core;
    for (let k = 0; k < NR; k++) { s.phase[k] += OM[k]; if (s.phase[k] >= 1) s.phase[k] -= 1; }

    // Halo: takes in fresh gas, radiates, rains.
    if (!off.infall) {
      const inflow = (K.infall * 1.6) / (0.2 + (H.m * H.T) / K.press); // a thin or cold halo lets more in
      H.Z *= H.m / (H.m + inflow); H.T = (H.T * H.m + 0.6 * inflow) / (H.m + inflow); H.m += inflow;
      s.stock.web = Math.min(WEB_MAX, s.stock.web + K.web);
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
    H.cloud += rain * 0.35;
    const mist = (rain * 0.65) / rainNorm;
    if (H.cloud > H.next) {
      const r = Math.min(ROUT - 3, 6 + 26 * Math.sqrt(-2 * Math.log(1 - rng.next() * 0.9)) * 0.7);
      s.clouds.push({ id: s.uid++, r, a: rng.next(), m: H.next, z: H.Z, at: t + 24 });
      H.cloud -= H.next; H.next = 25 + 110 * rng.next() ** 2;
    }
    while (s.clouds.length && s.clouds[0].at <= t) land(s.clouds.shift());

    pulls();
    let gasSum = 0;
    for (let k = 0; k < NR; k++) {
      const o = OFF[k], e = o + NCELL[k], drop = mist * PROFILE[k] + s.old[k] * K.agb * K.back;
      const cool = K.cool * (off.metals ? 1 : 1 + (K.zCool * s.Z[k]) / (1 + 0.5 * s.Z[k]));
      let M = 0, sum = 0;
      for (let c = o; c < e; c++) {
        const d = w[c] * cool;
        g[c] += d; w[c] += drop - d;
        sum += g[c]; M += w[c];
      }
      gasSum += sum; M += sum; ringMass[k] = M;
      const fed = mist * PROFILE[k] * NCELL[k];
      s.Z[k] += ((H.Z - s.Z[k]) * fed) / Math.max(1, M); flow.thinned += Math.max(0, s.Z[k] - H.Z) * fed;
      s.made.agb += s.old[k] * NCELL[k] * 1.6e-5;
      s.old[k] *= 1 - K.agb;
    }
    for (let k = t & 1; k < NR - 1; k += 2) { const d = (s.Z[k + 1] - s.Z[k]) * 0.02; s.Z[k] += d; s.Z[k + 1] -= d; } // neighbouring rings stir
    for (let k = 0; k < NR; k++) if (((k + 1 - t) & 3) !== 3) blur(k);
    for (let k = t & 3; k < NR; k += 4) flows(k);

    // Clouds dense enough collapse by themselves.
    for (let q = off.gravity ? 60 : 0; q < 60; q++) {
      const c = (rng.next() * NC) | 0, x = (g[c] / K.gSpont) * squeeze(c);
      if (x > 0.55 && t - born[c] > K.to && rng.next() < K.spont * x * x * x) ignite(c);
    }

    // Burning cells: supernova, then a push at one neighbour each second.
    const burn = s.burn;
    let done = 0;
    for (let q = 0, n = burn.length; q < n; q++) {
      const c = burn[q], age = t - born[c];
      if (age >= K.to) { done++; continue; }
      if (age === K.blow) explode(c);
      if (age < K.from || off.propagation) continue;
      const u = rng.next() * 6, dir = u < 2 ? 0 : u < 4 ? -1 : 1, d = neighbour(c, dir, (u | 0) & 1);
      if (d < 0 || t - born[d] <= K.to) continue;
      const x = ((g[d] * squeeze(d)) / K.gStim) ** 2;
      if (rng.next() < (K.stim * x * x) / (1 + x * x)) ignite(d);
    }
    if (done) burn.splice(0, done);

    feedCore();
    travellers();
    life();
    remnants();
    const a = s.avg, births = s.nstars - (s.lastN ?? s.nstars); s.lastN = s.nstars;
    a.births += (births - a.births) / 40; a.slow += (births - a.slow) / 600;
    a.gas = gasSum / NC;
    for (const q in flow) { a[q] += (flow[q] - a[q]) / (q === 'seeded' || q === 'lost' ? 300 : 60); flow[q] = 0; }
    a.worlds += (s.worlds.length - a.worlds) / 60;
    if (t % 12 === 0) { order(); judge(); discover(); }
  }

  function land(cl) {
    const k = Math.max(0, Math.min(NR - 1, Math.round(cl.r - R0))), rad = 1.5 + Math.sqrt(cl.m) * 0.32;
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
    for (let k = 0; k < NR; k++) { tideC[k] = 0.07 * X[k]; tideS[k] = 0.07 * Y[k]; }
  }
  // How strongly the wave squeezes gas in cell c: over 1 on a crest, under 1 between crests.
  function squeeze(c) {
    const k = RING[c], x = s.waveX[k], y2 = s.waveY[k];
    if (x * x + y2 * y2 < 4e-4) return 1;
    const th = 4 * Math.PI * angleOf(c);
    return Math.max(0.3, 1 + K.crest * (x * Math.cos(th) + y2 * Math.sin(th)));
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
    if (!core.lit && core.fuel > K.on) { core.lit = true; core.since = t; emit('quasar', { n: remember('quasar', 0) }); }
    if (core.lit) {
      const ate = Math.min(core.fuel, K.burn * (0.4 + core.fuel / K.on));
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
      if (core.fuel < K.off) { core.lit = false; core.power = 0; emit('dark', { lasted: t - core.since }); }
    }
  }

  function travellers() {
    const t = s.t;
    if (rng.chance(1 / DWARF_EVERY) && s.dwarfs.length < 2) {
      const a = rng.next() * 2 * Math.PI, b = rng.range(-0.75, 0.75);
      launch(98 * Math.cos(a), 98 * Math.sin(a), a + Math.PI + b, 1.5, rng.range(0.4, 1.3));
    }
    s.stock.dwarf = Math.min(2, s.stock.dwarf + 1 / 700);
    s.stock.glob = Math.min(2, s.stock.glob + 1 / 900);
    for (const d of s.dwarfs) {
      const R = Math.hypot(d.x, d.y, d.z), acc = (V * V) / (R * R + 30);
      const drag = d.kin ? 0.00025 : R < 75 ? 0.0035 * d.m : 0;
      d.vx -= d.x * acc + d.vx * drag; d.vy -= d.y * acc + d.vy * drag; d.vz -= d.z * acc + d.vz * drag;
      const z0 = d.z;
      d.x += d.vx; d.y += d.vy; d.z += d.vz;
      const r = Math.hypot(d.x, d.y);
      if (r < ROUT - 2 && r > R0 && d.gas > 1 && Math.abs(d.z) < 14) {
        const f = Math.min(d.gas, d.gas * 0.02 + 0.3); d.gas -= f;
        land({ r, a: Math.atan2(d.y, d.x) / (2 * Math.PI), m: f, z: 0.1 });
      }
      if (z0 * d.z < 0 && r < ROUT && r > R0) strike(r, Math.atan2(d.y, d.x) / (2 * Math.PI), 3.2 * Math.sqrt(d.m));
      if (R < 9 && Math.hypot(d.vx, d.vy, d.vz) < 3.2) d.done = true;
      if (R > 190) d.gone = true;
    }
    for (const d of s.dwarfs) if (d.done) {
      s.halo.m += d.gas * 0.5; s.core.fuel += d.gas * 0.12;
      for (let k = 0; k < 16; k++) s.old[k] += (d.m * 0.35) * Math.exp(-k / 6);
      emit('merger', { n: remember('merger', 0, { m: d.m }), d: d.id });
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
        if (r < ROUT && r > R0) { strike(r, Math.atan2(p.y, p.x) / (2 * Math.PI), 2); b.m *= 0.985; b.hits++; }
      }
      b.z = z || 1e-6; b.node += b.prec;
    }
    if (s.globs.some((b) => b.m < 0.3)) { s.globs = s.globs.filter((b) => b.m >= 0.3); emit('scattered'); }
  }
  const globAt = (b) => {
    const r = b.r * (1 + b.e * Math.cos(b.ph * 0.73 + b.node * 3)), c = Math.cos(b.ph), q = Math.sin(b.ph);
    return { x: r * (Math.cos(b.node) * c - Math.sin(b.node) * q * Math.cos(b.inc)), y: r * (Math.sin(b.node) * c + Math.cos(b.node) * q * Math.cos(b.inc)), z: r * q * Math.sin(b.inc) };
  };
  const launch = (x, yy, dir, speed, mass, mine = false) => {
    const d = { id: s.uid++, x, y: yy, z: rng.range(-28, 28), vx: speed * Math.cos(dir), vy: speed * Math.sin(dir), vz: rng.range(-0.25, 0.25), m: mass, gas: 260 * mass, mine };
    s.dwarfs.push(d); emit('dwarf', { d: d.id, m: mass });
  };
  // Something heavy drops through the disc: gas is squeezed and what is ripe ignites.
  const strike = (r, a, rad) => { let n = 0; disc(r, a, rad, (c) => { if (g[c] > 0.45 && s.t - born[c] > K.to) { ignite(c, 1.3); n++; } }); return n; };

  function life() {
    const t = s.t;
    if (has('worlds')) for (let q = 0; q < 4; q++) {
      const c = (rng.next() * NC) | 0, k = RING[c];
      if (t - born[c] > 240 && s.Z[k] > 0.3 && rng.chance(0.045 * Math.min(1.5, s.Z[k])) && !claimed[c]) settle(c, 0);
    }
    let lost = false;
    for (const v of s.worlds) {
      if (rng.chance(1 / 1800)) v.dead = 'age';
      else if (off.sterilising) continue;
      else if (t - born[v.c] === K.blow) v.dead = 'own';
      else for (let q = 0; q < 6 && !v.dead; q++) {
        const n = neighbour(v.c, q < 2 ? 0 : q < 4 ? -1 : 1, q & 1);
        if (n >= 0 && t - born[n] === K.blow && rng.chance(0.3)) v.dead = 'near';
      }
      if (v.dead) { lost = true; flow.lost++; if (t - v.t > 1500) emit('silence', { id: v.id, lived: t - v.t, c: v.c, why: v.dead }); }
      else if (has('ark') && t - v.t > 500 && rng.chance(1 / 900)) {
        const n = neighbour(v.c, rng.int(3) - 1, rng.int(2));
        if (n >= 0 && t - born[n] > 60 && !claimed[n]) settle(n, v.id);
      }
      if (t - v.t === 1500) emit('elder', { id: v.id, c: v.c, n: remember('world', v.c, { id: v.id }) });
    }
    if (lost) s.worlds = s.worlds.filter((v) => { if (v.dead) claim(v.c, -1); return !v.dead; });
  }
  const settle = (c, from) => { const v = { id: s.uid++, c, t: s.t, from }; flow.seeded++; s.worlds.push(v); claim(c, 1); if (s.worlds.length === 1) emit('life', { id: v.id, c }); };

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
    if (tot < 20) return; // too few to have a shape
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

  // Names for what the disc is doing, with enough hysteresis not to chatter.
  function judge() {
    const a = s.avg, r = a.births / Math.max(8, a.slow);
    let now = 'floc';
    if (r > 1.45) now = 'burst'; else if (r < 0.6) now = 'quiet'; else if (a.ring > 0.52) now = 'ring'; else if (a.order > 0.42) now = 'grand';
    if (now !== s.mood && s.t - s.moodAt > 90) { s.mood = now; s.moodAt = s.t; if (now !== 'floc') emit(now, { m: a.m }); }
  }

  function discover() {
    for (const e of ELEMENTS) {
      if (s.found.includes(e.sym) || s.made[e.process] < e.need) continue;
      s.found.push(e.sym); emit('element', { sym: e.sym });
      for (const u of UNLOCKS) if (u.el === e.sym) { s.unlocks.push(u.id); emit('unlock', { id: u.id }); }
    }
  }

  const polar = (x, yy) => { const px = ((x - 0.5) / DISC) * ROUT, py = ((yy - 0.5) / DISC) * ROUT; return { px, py, r: Math.hypot(px, py), a: Math.atan2(py, px) / (2 * Math.PI) }; };
  const actions = () => {
    const calm = s.t - s.core.stirred > 40; // the inner disc needs time to settle
    const list = [{ id: 'pour', label: 'Pour gas', cost: CUP, ready: s.stock.web >= CUP }];
    if (has('ignite')) list.push({ id: 'ignite', label: 'Ignite', cost: 0, ready: true });
    if (has('dwarf')) list.push({ id: 'dwarf', label: 'Send a dwarf galaxy', cost: 1, ready: s.stock.dwarf >= 1 && s.dwarfs.length < 3 });
    if (has('companion')) list.push({ id: 'companion', label: 'Invite a companion', cost: 2, ready: s.stock.dwarf >= 2 && !s.dwarfs.some((d) => d.kin) });
    if (has('core')) list.push({ id: 'feed', label: 'Feed the core', cost: 0, ready: !s.core.lit && calm }, { id: 'starve', label: 'Starve the core', cost: 0, ready: calm });
    if (has('globular')) list.push({ id: 'globular', label: 'Set a globular cluster', cost: 1, ready: s.stock.glob >= 1 && s.globs.length < 7 });
    if (has('bar')) list.push({ id: 'bar', label: 'Stir up a bar', cost: 0, ready: !s.bar.a && s.t > s.bar.calm });
    if (has('ark')) list.push({ id: 'ark', label: 'Send an ark', cost: 0, ready: s.worlds.length > 0 });
    if (has('collide')) list.push({ id: 'collide', label: 'Collide neutron stars', cost: 0, ready: s.t - (s.lastCollide ?? -9e9) > 1800 });
    return list;
  };
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(2, Math.max(-1, v)) : d);

  function act(id, o = {}) {
    const a = actions().find((q) => q.id === id);
    if (!a || !a.ready) return false;
    const x = num(o?.x, 0.5), yy = num(o?.y, 0.5), p = polar(x, yy);
    const r = Math.min(ROUT - 2, Math.max(R0 + 1, p.r));
    switch (id) {
      case 'pour':
        if (p.r > ROUT + 4) return false;
        s.stock.web -= CUP; land({ r, a: p.a, m: CUP, z: 0 }); return true;
      case 'ignite': return p.r <= ROUT + 2 && strike(r, p.a, 3.5) > 0;
      case 'dwarf': {
        const q = polar(num(o.x2, 0.5), num(o.y2, 0.5)), l = Math.max(40, p.r) / (p.r || 1);
        s.stock.dwarf -= 1;
        const px = p.r ? p.px * l : 98, py = p.r ? p.py * l : 0;
        launch(px, py, Math.atan2(q.py - py, q.px - px || 1e-9), 1.6, 0.9, true); return true;
      }
      case 'companion': {
        s.stock.dwarf -= 2;
        const a = p.a * 2 * Math.PI;
        launch(92 * Math.cos(a), 92 * Math.sin(a), a + Math.PI / 2 + 0.1, 1.95, 1.9, true);
        Object.assign(s.dwarfs.at(-1), { kin: true, gas: 0, z: 18, vz: 0 }); return true;
      }
      case 'feed': s.core.stirred = s.t; sink(12, 0.18); return true;
      case 'starve': s.core.stirred = s.t; for (let k = 0; k < 8; k++) for (let c = OFF[k], e = c + NCELL[k]; c < e; c++) { const f = g[c] * 0.6; g[c] -= f; w[c] += f * 0.5; s.halo.m += f * 0.5; } return true;
      case 'globular': {
        s.stock.glob -= 1;
        const b = { id: s.uid++, r: Math.max(12, r), e: 0.15, inc: rng.range(0.7, 1.4), node: p.a * 2 * Math.PI, ph: 0.25, om: V / Math.max(12, r) * 0.9, prec: rng.range(-0.0015, 0.0015), m: 1, z: 0.2, hits: 0 };
        s.globs.push(b); return true;
      }
      case 'bar': s.bar.a = Math.max(0.05, s.bar.a); s.bar.grow = 80; s.bar.ph = p.a; emit('bar'); return true;
      case 'ark': {
        const c = cellAt(Math.round(r - R0) >= NR ? NR - 1 : Math.max(0, Math.round(r - R0)), p.a);
        if (claimed[c] || s.t - born[c] < 20 || s.t - (s.lastArk ?? -1e9) < 60) return false;
        s.lastArk = s.t; settle(c, s.worlds[0].id); return true;
      }
      case 'collide': s.lastCollide = s.t; kilonova(cellAt(Math.max(0, Math.min(NR - 1, Math.round(r - R0))), p.a)); return true;
    }
    return false;
  }

  // Plain facts about a place, for the interface.
  function look(x, yy) {
    const p = polar(num(x, 0.5), num(yy, 0.5));
    if (p.r < R0 + 1.5) return { kind: 'core', fuel: s.core.fuel, need: K.on, lit: s.core.lit, bar: s.bar.a, stirred: !s.bar.a && s.t <= s.bar.calm };
    if (p.r > ROUT + 1.5) return { kind: 'sky' };
    const c = cellAt(Math.max(0, Math.min(NR - 1, Math.round(p.r - R0))), p.a);
    let world = null, best = 2.6;
    for (const v of s.worlds) { const dr = v.c === c ? 0 : RAD[RING[v.c]] - p.r, d = Math.hypot(dr, (fract(angleOf(v.c) - p.a + 0.5) - 0.5) * 2 * Math.PI * p.r); if (d < best) { best = d; world = v; } }
    const at = world ? world.c : c, k = RING[at];
    let burning = 0, ripe = 0;
    for (const dir of [0, -1, 1]) for (const side of [0, 1]) { const n = neighbour(at, dir, side); if (n < 0) continue; if (s.t - born[n] < K.to) burning++; else if (g[n] > K.gStim * 0.75) ripe++; }
    return { kind: world ? 'world' : 'cell', c: at, k, age: s.t - born[at], gas: g[at], warm: w[at], metals: s.Z[k], ripeness: (g[at] / K.gStim) ** 2, burning, ripe, world };
  }

  return {
    s, look, tick, act, actions, angleOf, neighbour, globAt, ringOf: (c) => RING[c],
    begin() { s.made = { cc: 0, agb: 0, ia: 0, ns: 0, cr: 0 }; s.found = ['H', 'He', 'Li']; s.unlocks = []; s.atlas = []; s.named = 0; s.stars = 0; s.worlds = []; claimed.fill(0); s.start = s.t; events = []; },
    metrics: () => ({ gas: s.avg.gas, births: s.avg.births, halo: s.halo.T, arms: s.avg.order, core: s.core.fuel, metals: s.avg.metals, worlds: s.avg.worlds }),
    drainEvents() { const e = events; events = []; return e; },
    shock(name) {
      if (name === 'blowout') { let q = 0; for (let c = 0; c < NC; c++) { q += g[c] * 0.8; g[c] *= 0.2; } s.halo.T = (s.halo.T * s.halo.m + 6 * q) / (s.halo.m + q); s.halo.m += q; }
      if (name === 'drought') { for (let c = 0; c < NC; c++) { g[c] *= 0.5; w[c] *= 0.5; } s.halo.m *= 0.6; }
      if (name === 'collision') { launch(48, 12, Math.PI, 1.2, 6); s.dwarfs.at(-1).z = 5; }
    },
    progress: () => ({ score: s.stars, unlocks: s.unlocks.slice(), collection: s.found.length + s.named }),
    save() { const o = { ...s, rng: rng.state() }; for (const f of [...FLOATS, 'born']) o[f] = enc(s[f]); return JSON.stringify(o); },
  };
}

const near = (rng, r) => { const a = rng.next() * 2 * Math.PI; return { x: 0.5 + DISC * r * Math.cos(a), y: 0.5 + DISC * r * Math.sin(a) }; };
export const bots = {
  // Pours into quiet ground, keeps dwarfs and clusters coming, and lets the core starve.
  greedy(sim, rng) {
    const s = sim.s, ready = new Set(sim.actions().filter((a) => a.ready).map((a) => a.id));
    if (ready.has('pour')) sim.act('pour', near(rng, 0.35 + 0.5 * rng.next()));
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
