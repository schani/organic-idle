// A sheet of spiking cells near criticality. One tick stands for ~10 ms of the mind's own time.
import { makeRng } from '../../shared/rng.js';

export const N = 1200, SPARE = 10, BORN = N - SPARE;   // the last SPARE cells are grafts waiting to be planted
export const K = 32, KIN = 72, D = 8, NONE = 65535;    // out-branches, in-branches, longest delay
export const W = 1.6, GX = 16, GY = 10, G = GX * GY;   // the sheet is W × 1; blood is counted per patch
export const SEGS = 8, IMPS = 24, TPS = 10;
export const PYRAMID = 0, STELLATE = 1, BASKET = 2, FAN = 3;
const TRACTS = 4, AVN = 2048, MEM = 8, STDP = 24, CLEAR = 2.2, NIBS = 0.055;

export const P = {
  speed: 0.045, lam: 0.075, long: 0.0004, k0: 22, ki: 31, pi: 0.8, jit: 0.2, low: 0.4, worn: 0.08,
  we: 0.25, wei: 0.15, wi: 0.2, wmax: 0.9,
  leak: 0.72, noise: 0.35, i0: 0.05, adDec: 0.97, tr: 40, u: 0.35,
  ap: 0.0014, am: 0.0042, tp: 5, tm: 7, ai: 0.002, aiBias: 0.15,
  seed: 0.0004, r0: 0.01, hom: 0.03, hand: 0.03, heed: 215, sharp: 2.5,
  sup: 0.01, cost: 0.004, wtop: 1.4, wither: 0.055, reach: 0.6, pw: 0.03, ps: 0.6, rs: 0.8,
};

export const meta = {
  id: 'reverie', title: 'Reverie', tagline: 'A small mind in gold. Touch it and it remembers.',
  ticksPerSecond: TPS, warmup: 5400, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    rate: { lo: 0.1, hi: 4, desc: 'how often a cell fires, per second of its own time' },
    chain: { lo: 0.8, hi: 1, desc: 'sparks lit by each spark: below one it dies out, at one it never ends' },
    swell: { lo: 1.8, hi: 4.3, desc: 'magnitude of the largest recent wave, as for earthquakes' },
    energy: { lo: 0.2, hi: 0.98, desc: 'sugar and air left in the tissue' },
    tired: { lo: 0, hi: 1.1, desc: 'pressure to sleep' },
    branches: { lo: 14, hi: 29, desc: 'living branches per cell' },
    memory: { lo: 0, hi: 32, desc: 'impressions held, summed by strength' },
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
];

const HANDS = ['soothe', 'hum', 'lull', 'blood', 'graft', 'whisper', 'tract'];
const REST = { soothe: 40, hum: 350, lull: 300, blood: 300, graft: 6000, whisper: 60, tract: 9000 };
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
  cnt: [Uint16Array, N], rate: [Float32Array, N], tag: [Float32Array, N], stim: [Int32Array, N],
  buf: [Float32Array, D * N], avb: [Uint16Array, D * N],
  en: [Float32Array, G], flow: [Float32Array, G], use: [Float32Array, G], calm: [Float32Array, G], hab: [Float32Array, G], feed: [Float32Array, G],
  acc: [Float32Array, IMPS * SEGS], accT: [Int32Array, IMPS * SEGS], fired: [Int32Array, IMPS * SEGS], driven: [Int32Array, IMPS * SEGS],
  side: [Float32Array, IMPS * 2], sideT: [Int32Array, IMPS],
  thr: [Float32Array, N], power: [Float32Array, G],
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
export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed);
  const A = {};
  for (const k in LAYOUT) A[k] = new LAYOUT[k][0](LAYOUT[k][1]);
  const { px, py, kind, tgt, w, nOut } = A;
  tgt.fill(NONE); A.res.fill(1); A.rate.fill(P.r0); A.thr.fill(1); A.power.fill(1); A.en.fill(0.7); A.flow.fill(1);
  for (const k of ['last', 'stim', 'fired', 'driven']) A[k].fill(-1000);
  for (let i = 0; i < BORN; i++) {
    let bd = -1, bx = 0, by = 0;
    for (let c = 0; c < 6; c++) {
      const x = 0.015 + rng.next() * (W - 0.03), y = 0.015 + rng.next() * 0.97;
      let d = 9;
      for (let j = 0; j < i; j++) { const q = (px[j] - x) ** 2 + (py[j] - y) ** 2; if (q < d) d = q; }
      if (d > bd) { bd = d; bx = x; by = y; }
    }
    px[i] = bx; py[i] = by;
    const r = rng.next();
    kind[i] = r < 0.6 ? PYRAMID : r < 0.8 ? STELLATE : r < 0.96 ? BASKET : FAN;
  }
  for (let i = BORN; i < N; i++) { px[i] = -9; kind[i] = FAN; }
  const nIn = new Uint8Array(N);
  for (let i = 0; i < BORN; i++) {
    const inh = kind[i] >= BASKET, lam = kind[i] === FAN ? 0.14 : inh ? 0.06 : P.lam, seen = new Set([i]);
    while (nOut[i] < (inh ? P.ki : P.k0)) {
      const j = rng.int(BORN);
      if (seen.has(j) || rng.next() > Math.exp(-Math.hypot(px[i] - px[j], py[i] - py[j]) / lam) + (inh ? 0 : P.long)) continue;
      seen.add(j);
      if (nIn[j] >= KIN) continue;
      nIn[j]++;
      const q = i * K + nOut[i]++;
      tgt[q] = j;
      w[q] = (inh ? P.wi : kind[j] >= BASKET ? P.wei : P.we) * Math.exp(0.5 * rng.gauss() - 0.125);
    }
  }
  const s = {
    t: 0, z: rng.int(1e9), ablate,
    phase: 'wake', left: 0, tired: 0.3, bed: 0.72, deep: 0, dream: 0, arousal: 0, attend: 0, nights: 0,
    sweep: 0, look: 0, av: 0, live: [], ext: 0, spikes: 0, ext0: 0, spikes0: 0,
    rate: P.r0, chain: 0.95, swell: 2.5, act: 1, limbs: P.k0, hist: new Array(12).fill(0),
    strokes: [], imps: new Array(IMPS).fill(null), frags: [], motifs: [], nextId: 1, cueAt: 0, quiet: 0,
    leaf: 0, life: 0, owned: [], rest: {}, journal: [], dreams: 0, nextKind: 0,
    hum: null, lamp: null, pendulum: null, tracts: [], grafts: 0, fever: 0, lullT: 0,
  };
  for (let q = 0; q < 3; q++) s.motifs.push(visitor(rng, q ? 60 + q * 50 : 12, s.motifs.map((g) => g.name)));
  s.rng = rng.state();
  // it has lived a little before anyone looks
  const sim = wrap(s, A);
  for (let q = 0; q < 21000; q++) sim.tick();
  while (!ablate.length && (s.phase !== 'wake' || s.tired > 0.45)) sim.tick();
  Object.assign(s, { leaf: 0, life: 0, journal: [], dreams: 0, nights: 0, motifs: s.motifs.map((g, q) => ({ ...g, wait: 8 + q * 45 })) });
  sim.drainEvents();
  return sim;
}

function visitor(rng, wait, taken = []) {
  let x = rng.range(0.25, W - 0.25), y = rng.range(0.2, 0.8), a = rng.next() * 6.283, k = rng.range(-0.5, 0.5);
  const p = [milli(x), milli(y)], n = 5 + rng.int(6);
  for (let i = 0; i < n; i++) {
    k = clamp(k + rng.range(-0.35, 0.35), -0.8, 0.8); a += k;
    // turn back from the frame
    for (let q = 0; q < 12; q++) { const u = x + Math.cos(a) * 0.12, v = y + Math.sin(a) * 0.12; if (u > 0.08 && u < W - 0.08 && v > 0.08 && v < 0.92) break; a += k < 0 ? -0.35 : 0.35; }
    x += Math.cos(a) * 0.12; y += Math.sin(a) * 0.12;
    p.push(milli(x), milli(y));
  }
  return { pts: p, name: rng.pick(VISITORS.filter((n) => !taken.includes(n))), life: Math.round(rng.range(2400, 9000)), wait, again: 0 };
}

export function loadSim(str) {
  const { arrays, ...s } = JSON.parse(str);
  const A = {};
  for (const k in LAYOUT) A[k] = unpack(arrays[k], LAYOUT[k]);
  return wrap(s, A);
}

function wrap(s, A) {
  const rng = makeRng(s.rng);
  const { px, py, kind, tgt, w, nOut, v, ad, res, last, cnt, rate, tag, stim, buf, avb, en, flow, use, calm, hab, feed, acc, accT, fired, driven, side, sideT, thr, power, avS, avL, avT, avBox } = A;
  const off = Object.fromEntries(Object.keys(meta.forces).map((f) => [f, s.ablate.includes(f)]));
  let events = [];
  const emit = (type, more) => { if (events.length < 400) events.push({ type, t: s.t, ...more }); };
  const owns = (id) => s.owned.includes(id);

  // ---- derived, rebuilt on load ----
  const del = new Uint8Array(N * K), pat = new Uint8Array(N), inn = new Uint16Array(N * KIN), nIn = new Uint8Array(N);
  const near = Array.from({ length: G }, () => []);   // cells of a patch and of the ring around it
  const mem = new Int16Array(N * MEM).fill(-1);        // impression·segment codes a cell belongs to
  const size = new Uint8Array(IMPS * SEGS), sideN = new Uint8Array(IMPS), pathN = new Uint8Array(IMPS);
  const sp = new Uint16Array(N);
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
    pat[i] = patchOf(px[i], py[i]);
    const gx = pat[i] % GX, gy = (pat[i] / GX) | 0;
    for (let y = Math.max(0, gy - 1); y <= Math.min(GY - 1, gy + 1); y++) for (let x = Math.max(0, gx - 1); x <= Math.min(GX - 1, gx + 1); x++) near[y * GX + x].push(i);
  }
  for (let i = 0; i < N; i++) {
    if (px[i] < 0) continue;
    settle(i);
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
    const { deep, dream } = s;
    // stray sparks
    const k = P.seed * BORN * (1 - 0.6 * deep - 0.7 * dream);
    let n = (k | 0) + (rng.next() < k - (k | 0) ? 1 : 0);
    while (n--) { const i = rng.int(BORN); buf[base + i] += 2.5; avb[base + i] = avalanche(i); s.ext++; }
    for (const st of s.strokes) drive(st, t, base);
    if (s.hum) humming(t, base);
    if (s.pendulum) swing(t, base);
    if (dream > 0.5 && t >= s.cueAt) spark(t, base);

    let m = 0, z = s.z;
    const ns = P.noise / 2147483648;
    for (let i = 0; i < N; i++) {
      z = (Math.imul(z, 1664525) + 1013904223) | 0;
      const a = (ad[i] *= P.adDec), y = v[i] * P.leak + buf[base + i] + z * ns + P.i0;
      buf[base + i] = 0;
      if (y > thr[i] + a && t - last[i] > 2) { sp[m++] = i; v[i] = 0; } else v[i] = y < -1 ? -1 : y;
    }
    s.z = z; mind.n = m; s.spikes += m;

    // only what is attended to is learned fast; what merely passes leaves less, and a whisper teaches nothing
    const heed = s.strokes.some((st) => st.cue) ? 1 : 1 + P.heed * s.attend * s.attend;
    const ap = off.learning ? 0 : P.ap, am = off.learning ? 0 : P.am;
    // attention and dreaming mute faint branches, so only worn paths carry
    const sharp = Math.max(dream, 0.8 * s.attend), jump = 0.12 + 0.28 * deep;
    const hush = off.inhibition ? 0 : s.fever > 0 ? 0.1 : 1;
    for (let q = 0; q < m; q++) {
      const i = sp[q], dt = Math.min(511, t - last[i]), inh = kind[i] >= BASKET, c = pat[i];
      const r = 1 - (1 - res[i]) * rec[dt];
      res[i] = r * (1 - P.u);
      const amp = inh ? -r * hush : r * power[c];
      use[c]++; cnt[i]++;
      ad[i] += inh ? 0.05 : jump;
      const led = t - stim[i] < 2;   // fired by the hand: such order is learned far faster
      const av = avb[base + i], b = av * 4, gx = c % GX, gy = (c / GX) | 0;
      if (avS[av] < 65535) avS[av]++;
      avL[av] = t;
      if (gx < avBox[b]) avBox[b] = gx; else if (gx > avBox[b + 1]) avBox[b + 1] = gx;
      if (gy < avBox[b + 2]) avBox[b + 2] = gy; else if (gy > avBox[b + 3]) avBox[b + 3] = gy;

      const e = i * K + nOut[i];
      for (let y = i * K; y < e; y++) {
        const j = tgt[y], x = ((t + del[y]) % D) * N + j;
        buf[x] += inh || !sharp ? w[y] * amp : w[y] * amp * (1 - sharp + sharp * w[y] * P.sharp);
        if (inh) { if (kind[j] < BASKET) w[y] -= P.ai * P.aiBias * 4 * w[y]; } else {
          avb[x] = av;
          const g = t + del[y] - last[j];
          if (g < STDP && kind[j] < BASKET) w[y] -= am * (led && t - stim[j] < STDP ? heed * 0.5 : 1) * tabM[g] * w[y] * 1.5 / (1 + 2 * w[y]);   // strong branches are stiff
        }
      }
      if (inh) continue;
      if (mem[i * MEM] >= 0) witness(i, t);
      const ie = i * KIN + nIn[i];
      for (let y = i * KIN; y < ie; y++) {
        const x = inn[y], pre = (x / K) | 0, g = t - last[pre] - del[x];
        if (g < 0 || g >= STDP) continue;
        if (kind[pre] < BASKET) { const dw = ap * (led && t - stim[pre] < STDP ? heed : 1) * tabP[g] * (P.wmax - w[x]); w[x] += dw; tag[i] += dw; } else w[x] += P.ai * tabP[g] * (1 - w[x]);
      }
    }
    for (let q = 0; q < m; q++) last[sp[q]] = t;
    if (s.strokes.some((st) => st.done)) { const d = s.strokes.filter((st) => st.done); s.strokes = s.strokes.filter((st) => !st.done); for (const st of d) impress(st); }
    tend(m); tend(m);
    if (t % TPS === 0) second();
  }

  // one cell's slow housekeeping; each cell is visited once a minute
  function tend(m) {
    const i = s.sweep = (s.sweep + 1) % N;
    if (px[i] < 0) return;
    const inh = kind[i] >= BASKET, r0 = inh ? P.r0 * 2 : P.r0, c = pat[i];
    rate[i] += (cnt[i] / (N / 2) - rate[i]) * 0.2; cnt[i] = 0;
    tag[i] *= 0.97;
    const f = off.homeostasis ? 0 : P.hom * Math.tanh(1 - rate[i] / r0), e = i * KIN + nIn[i];
    // sleep pares the weak and spares the strong
    const pare = 0.02 * s.deep;
    for (let q = i * KIN; q < e; q++) { const x = inn[q]; if (kind[(x / K) | 0] < BASKET) w[x] *= 1 + f * (f > 0 ? 1 - w[x] / P.wtop : 1 / (1 + 2 * w[x])) - (inh ? pare * P.pi + P.jit * (rng.next() - 0.5) : pare * Math.max(0, 1 - w[x])); }
    if (!off.pruning) {
      for (let q = i * K; q < i * K + nOut[i]; q++) if (w[q] < P.wither * (inh ? 0.3 : 1 + 3 * dist(i, tgt[q])) && rng.chance(P.pw + (P.ps - P.pw) * s.deep)) { prune(i, q); s.lost = (s.lost || 0) + 1; break; }
    }
    if (!off.sprouting && m && nOut[i] < K && rng.chance(P.reach * (1 - P.rs * Math.max(s.deep, s.dream)) * Math.min(2, rate[i] / r0) * Math.min(1, en[c]))) {
      for (let q = 0; q < 6; q++) {
        const j = sp[rng.int(m)];
        if (rng.next() > Math.exp(-dist(i, j) / (inh ? 0.06 : 0.1))) continue;
        if (grow(i, j, inh ? 0.15 : 0.09)) s.grown = (s.grown || 0) + 1;
        break;
      }
    }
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
    s.attend = Math.max(s.attend, st.own ? 1 : 0.5);
    const c = patchOf(st.x, st.y), amp = st.amp * (1 - hab[c]);
    hab[c] += 0.03 * (1 - hab[c]);
    for (const i of near[c]) {
      const d = Math.hypot(px[i] - st.x, py[i] - st.y);
      if (d > NIBS || kind[i] >= BASKET) continue;
      if (t - stim[i] > 3) s.ext++;
      buf[base + i] += amp * (1 - 0.5 * d / NIBS); avb[base + i] = st.av; stim[i] = t;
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
  // dreaming sparks favour cells that learned lately
  function spark(t, base) {
    s.cueAt = t + 25 + rng.int(30);
    let best = -1;
    for (let q = 0; q < 10; q++) { const i = rng.int(BORN); if (kind[i] < BASKET && (best < 0 || tag[i] > tag[best])) best = i; }
    if (best < 0) return;
    const av = avalanche(best);
    s.ext += 3;
    for (const i of near[pat[best]]) if (kind[i] < BASKET && dist(i, best) < 0.05) { buf[base + i] += 1.5; avb[base + i] = av; tag[i] *= 0.7; }
  }

  // ======== impressions: bookkeeping, nothing below acts on the cells ========
  const traced = new Map();
  function trace(m) {
    let o = traced.get(m.id);
    if (!o) { traced.set(m.id, o = new Float64Array(82)); for (let u = 0; u <= 40; u++) o.set(pointAt(m.pts, u / 40), u * 2); }
    return o;
  }
  function enrol(slot) {
    const p = trace(s.imps[slot]);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let u = 0; u < 82; u += 2) { x0 = Math.min(x0, p[u]); x1 = Math.max(x1, p[u]); y0 = Math.min(y0, p[u + 1]); y1 = Math.max(y1, p[u + 1]); }
    for (let i = 0; i < BORN; i++) {
      if (kind[i] >= BASKET || px[i] < x0 - 0.15 || px[i] > x1 + 0.15 || py[i] < y0 - 0.15 || py[i] > y1 + 0.15) continue;
      let bd = 9, bu = 0;
      for (let u = 0; u <= 40; u++) { const x = px[i] - p[u * 2], y = py[i] - p[u * 2 + 1], d = x * x + y * y; if (d < bd) { bd = d; bu = u / 40; } }
      bd = Math.sqrt(bd);
      const code = bd < NIBS ? slot * SEGS + Math.min(SEGS - 1, (bu * SEGS) | 0) : bd > 0.08 && bd < 0.15 ? IMPS * SEGS + slot : -1;
      if (code < 0) continue;
      for (let q = i * MEM; q < i * MEM + MEM; q++) if (mem[q] < 0) { mem[q] = code; if (code < IMPS * SEGS) { size[code]++; pathN[slot]++; } else sideN[slot]++; break; }
    }
  }
  function enrolAll() {
    for (const id of traced.keys()) if (!s.imps.some((m) => m && m.id === id)) traced.delete(id);
    mem.fill(-1); size.fill(0); sideN.fill(0); pathN.fill(0);
    for (let q = 0; q < IMPS; q++) if (s.imps[q]) enrol(q);
  }
  enrolAll();

  function witness(i, t) {
    for (let q = i * MEM; q < i * MEM + MEM; q++) {
      const code = mem[q];
      if (code < 0) return;
      const wide = code >= IMPS * SEGS, slot = wide ? code - IMPS * SEGS : (code / SEGS) | 0;
      const f = Math.exp((sideT[slot] - t) / 15);
      side[slot * 2] *= f; side[slot * 2 + 1] *= f; sideT[slot] = t;
      if (wide) { side[slot * 2 + 1]++; continue; }
      side[slot * 2]++;
      acc[code] = acc[code] * Math.exp((accT[code] - t) / 4) + 1; accT[code] = t;
      if (t - stim[i] < 3) driven[code] = t;
      if (acc[code] >= Math.max(2, 0.4 * size[code]) && t - fired[code] > 30) { fired[code] = t; passed(slot, code - slot * SEGS, t); }
    }
  }
  // Segments lighting in order, on the path but not beside it, with no hand on it: that is a replay.
  function passed(slot, g, t) {
    const o = slot * SEGS, m = s.imps[slot];
    const clear = (side[slot * 2] / Math.max(12, pathN[slot])) / ((side[slot * 2 + 1] + 1) / Math.max(20, sideN[slot]));
    if (clear < CLEAR) return;
    for (const dir of [1, -1]) {
      let run = 1, own = t - driven[o + g] < 40 ? 0 : 1, tm = t, first = g;
      for (let j = g - dir, miss = 0; j >= 0 && j < SEGS; j -= dir) {
        const f = fired[o + j];
        if (f <= tm && tm - f < 16 && t - f < 100) { run++; tm = f; first = j; if (f - driven[o + j] > 40) own++; miss = 0; } else if (++miss > 1) break;
      }
      if (own < 3 || t <= tm) continue;
      const c = m.play && m.play.dir === dir && m.play.t1 > t - 20 ? m.play : (m.play = { dir, a: first, t0: tm, n: 0, cued: 0 });
      c.b = g; c.t1 = t; c.n = Math.max(c.n, own); c.cued = Math.max(c.cued, run - own);
    }
  }
  // how much more the path pushes forward than back, against the day it was first seen
  function drift(slot) {
    const o = slot * SEGS;
    let f = 0, n = 0;
    for (let i = 0; i < BORN; i++) {
      const g = segOf(i, o);
      if (g < 0) continue;
      n++;
      for (let q = i * K; q < i * K + nOut[i]; q++) { const h = segOf(tgt[q], o); if (h >= 0) { if (h - g === 1 || h - g === 2) f += w[q]; else if (g - h === 1 || g - h === 2) f -= w[q]; } }
    }
    return n ? f / n : 0;
  }
  function segOf(i, o) {
    for (let r = i * MEM; r < i * MEM + MEM && mem[r] >= 0; r++) if (mem[r] >= o && mem[r] < o + SEGS) return mem[r] - o;
    return -1;
  }

  function impress(st) {
    if (st.cue) return;
    const L = lenOf(st.pts);
    if (L < 0.2) return;
    const pts = even(st.pts, 8);
    for (let q = 0; q < IMPS; q++) {
      const m = s.imps[q];
      if (!m) continue;
      if (apart(m.pts, pts) < 0.085) { m.shown++; m.t = s.t; return; }
      // the opening of something known is a cue, not a new thing
      if (L < 0.7 * m.len) { let far = 0; for (let k = 0; k < 8; k++) { const [x, y] = pointAt(m.pts, (k / 7) * L / m.len); far = Math.max(far, Math.hypot(x - pts[k * 2], y - pts[k * 2 + 1])); } if (far < 0.09) return; }
    }
    let slot = s.imps.indexOf(null);
    if (slot < 0) {
      slot = 0;
      for (let q = 1; q < IMPS; q++) if (s.imps[q].hold + (s.imps[q].own ? 0.1 : 0) < s.imps[slot].hold + (s.imps[slot].own ? 0.1 : 0)) slot = q;
      lose(slot);
    }
    for (let q = slot * SEGS; q < slot * SEGS + SEGS; q++) { fired[q] = -1000; acc[q] = 0; }
    s.imps[slot] = { id: s.nextId++, pts, len: milli(L), name: st.name ?? shapeName(pts, s.imps.map((m) => m?.name)), own: st.own ? 1 : 0, shown: 1, born: s.t, t: s.t, hold: 0, base: 0, plays: 0, known: 0, play: null };
    enrolAll();
    s.imps[slot].base = drift(slot);
    emit('impression', { id: s.imps[slot].id, name: s.imps[slot].name, own: s.imps[slot].own });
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
    if (m) {
      m.hold = Math.max(0, (drift(q) - m.base) / 0.5);
      if (!m.known && m.hold > 0.45) { m.known = 1; earn(6); emit('learned', { id: m.id, name: m.name, own: m.own }); }
      if (m.hold < 0.25 && s.t - Math.max(m.t, m.born) > 9000) lose(q);
    }
    for (const m of s.imps) if (m && m.play && s.t - m.play.t1 > 20) { const p = m.play; m.play = null; told(m, p); }
    s.frags = s.frags.filter((f) => s.t - f.t1 < 120);
  }
  function told(m, p) {
    const asleep = s.dream > 0.5 || s.deep > 0.5, from = (p.a + 0.5) / SEGS, to = (p.b + 0.5) / SEGS;
    const [x, y] = pointAt(m.pts, from), [u, z] = pointAt(m.pts, to);
    const f = { id: m.id, name: m.name, from, to, x, y, u, z, t0: p.t0, t1: p.t1, pts: m.pts };
    if (asleep) for (const e of s.frags) {
      if (e.id === f.id || f.t0 < e.t1 - 4 || f.t0 > e.t1 + 20 || Math.hypot(e.u - x, e.z - y) > 0.18 || apart(cut(e), cut(f)) < 0.2) continue;
      record('blend', `b${e.id}.${f.id}`, `${cap(e.name)} that became ${f.name}`, [...cut(e), ...cut(f)], 24, 1, f.id);
      break;
    }
    s.frags.push(f);
    if (p.n < 5) return;
    m.plays++; m.last = s.t;
    if (!asleep) { if (p.cued) { earn(2); emit('recall', { id: m.id, name: m.name, from, to }); } else emit('stray', { id: m.id, name: m.name, from, to }); return; }
    if (p.dir < 0) record('back', `r${m.id}`, `${cap(m.name)}, backwards`, cut(f), 18, 1, m.id);
    else record('dream', `d${m.id}`, cap(m.name), cut(f), 14, 1, m.id);
  }
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  const cut = (f) => { const o = []; for (let k = 0; k < 6; k++) { const [x, y] = pointAt(f.pts, f.from + (f.to - f.from) * k / 5); o.push(milli(x), milli(y)); } return o; };
  function record(kind, key, title, path, first, again, id) {
    const old = s.journal.find((e) => e.key === key);
    if (old) { old.n++; old.t = s.t; earn(again); emit('replay', { kind, title, key, path, id }); return; }
    s.dreams++;
    s.journal.push({ key, kind, title, path, n: 1, t: s.t, born: s.t, night: s.nights, no: s.dreams });
    if (s.journal.length > 60) s.journal.shift();
    earn(first);
    emit(kind === 'blend' ? 'blend' : 'dream', { kind, title, key, path, id, no: s.dreams });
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
    s.swell -= 0.0015;
    s.attend = Math.max(0, s.attend - 0.12); s.arousal *= 0.985;
    if (s.fever > 0) s.fever--;
    rest(n / TPS / BORN / P.r0);
    circulate();
    const keep = [];
    for (const a of s.live) if (s.t - avL[a] > D) ended(a); else keep.push(a);
    s.live = keep;
    review();
    if (s.t % 600 === 0) { let b = 0; for (let i = 0; i < N; i++) b += nOut[i]; s.limbs = b / (BORN + s.grafts); }
    if (s.phase === 'wake') guests();
    if (s.lamp) lampOf();
  }

  function rest(act) {
    const awake = s.phase === 'wake';
    if (awake) s.tired += (0.0004 + 0.0003 * act + 0.0006 * s.attend) * (1.4 - s.tired);
    else s.tired -= s.tired * (0.0062 * s.deep + 0.0016 * s.dream);
    // the more tired it is, the harder it is to wake
    const roused = s.arousal > 0.9 + 3 * Math.max(0, s.tired - 0.6);
    s.left--;
    if (awake) {
      if (!off.sleep && s.left <= 0 && s.tired > s.bed + 0.25 * s.arousal * Math.max(0, 1.1 - s.tired)) { s.nights++; s.phase = 'deep'; s.left = Math.round(40 + 60 * s.tired + rng.range(0, 40)); emit('sleep', { night: s.nights }); }
    } else if (roused || (s.phase === 'dream' && s.left <= 0 && s.tired < 0.2)) {
      const broken = roused && s.tired > 0.3;
      s.phase = 'wake'; s.left = 120; s.bed = rng.range(0.66, 0.86); emit(broken ? 'roused' : 'wake', { night: s.nights });
    } else if (s.left <= 0) {
      if (s.phase === 'deep') { s.phase = 'dream'; s.left = 55 + rng.int(50); emit('dreaming', { night: s.nights }); } else { s.phase = 'deep'; s.left = Math.round(35 + 60 * s.tired + rng.range(0, 30)); }
    }
    s.deep = slide(s.deep, s.phase === 'deep' ? 1 : 0, 0.12); s.dream = slide(s.dream, s.phase === 'dream' ? 1 : 0, 0.12);
  }

  function circulate() {
    let sum = 0;
    for (let c = 0; c < G; c++) { flow[c] += (0.3 + use[c] * 0.5 + feed[c] - flow[c]) * 0.02; sum += flow[c]; feed[c] *= 0.99; }
    const share = Math.min(1, 1.2 * G / sum), drowse = 0.06 * Math.max(0, s.tired - 0.6);
    for (let c = 0; c < G; c++) {
      en[c] += P.sup * flow[c] * share * (1 - en[c]) - (off.blood ? 0 : P.cost * use[c] * en[c]);
      use[c] = 0; power[c] = off.blood ? 1 : Math.min(1, en[c] / P.low);
      calm[c] *= 0.88; hab[c] *= 0.988;
    }
    const heat = s.fever > 0 ? 0.8 : 1;
    const lit = s.lamp && s.t - s.lamp.t < 120 ? s.t - s.lamp.t : -1;
    for (let i = 0; i < N; i++) {
      if (px[i] < 0) continue;
      let h = heat + calm[pat[i]] + drowse;
      if (lit >= 0) { const d = Math.hypot(px[i] - s.lamp.x, py[i] - s.lamp.y) / 0.06; if (lit > d && lit < d + 40) h -= 0.07; }
      if (kind[i] < BASKET && cnt[i] > 10 && !off.fatigue) h += P.worn * (cnt[i] - 10);
      thr[i] = h;
    }
  }

  function ended(a) {
    const n = avS[a];
    if (!n) return;
    s.hist[Math.min(11, Math.log2(n) | 0)]++;
    if (n >= 8) earn(0.01 * Math.sqrt(n));
    s.swell = Math.max(s.swell, Math.log10(n));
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
      if (g.life < 0) { s.motifs[q] = visitor(rng, 60 + rng.int(200), [...s.motifs, ...s.imps].map((m) => m && m.name)); continue; }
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
      s.arousal = Math.min(1.5, s.arousal + (s.phase === 'wake' ? 0.08 : 0.35));
      s.rest.stroke = s.t + 10;
      if (s.lamp && s.phase === 'wake' && hab[patchOf(x, y)] < 0.15 && s.t - s.lamp.t > 150) s.lamp.next = s.t + 5;
      return true;
    },
    soothe(a, x, y) {
      for (let c = 0; c < G; c++) { const d = Math.hypot(((c % GX) + 0.5) / GX * W - x, (((c / GX) | 0) + 0.5) / GY - y); if (d < 0.26) calm[c] = Math.min(0.9, calm[c] + 0.6 * (1 - d / 0.3)); }
      s.arousal *= 0.8;
      return true;
    },
    hum(a, x, y) { if (s.hum) return false; s.hum = { x, y, t0: s.t + 1, until: s.t + 320, av: 0 }; return true; },
    lull() {
      if (s.phase === 'wake') { if (s.tired < 0.3 || s.left > 0) return false; s.bed = s.tired - 0.01; s.arousal = 0; } else s.arousal = 1.2;
      return true;
    },
    blood(a, x, y) {
      for (let c = 0; c < G; c++) { const d = Math.hypot(((c % GX) + 0.5) / GX * W - x, (((c / GX) | 0) + 0.5) / GY - y); if (d < 0.2) feed[c] = Math.min(6, feed[c] + 4 * (1 - d / 0.25)); }
      return true;
    },
    graft(a, x, y) {
      if (s.grafts >= SPARE) return false;
      const i = BORN + s.grafts++;
      px[i] = clamp(x, 0.03, W - 0.03); py[i] = clamp(y, 0.03, 0.97); last[i] = stim[i] = -1000;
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
      if (g.id === 'lamp') s.lamp = { x: 0.17, y: 0.84, t: -1000, next: s.t + 30 };
      if (g.id === 'pendulum') s.pendulum = { x: 1.42, y: 0.2, last: -1000, next: s.t + 30 };
      emit('gift', { id: g.id, label: g.label });
      return true;
    }
    if (!Object.hasOwn(hands, id) || (id !== 'stroke' && !owns(id))) return false;
    if (!(id === 'stroke' && (a.more || a.end || a.open)) && !ready(id)) return false;
    if (!hands[id](a, x, y)) return false;
    if (id !== 'stroke') s.rest[id] = s.t + REST[id];
    return true;
  }

  const mind = { s, A, nIn, inn, thr, power, sp, n: 0, del, pat, mem, stroke, drift };
  return {
    mind, tick, act,
    metrics: () => {
      let e = 0, m = 0;
      for (let c = 0; c < G; c++) e += en[c];
      for (const i of s.imps) if (i) m += i.hold;
      return { rate: s.rate * 100, chain: s.chain, swell: s.swell, energy: e / G, tired: s.tired, branches: s.limbs, memory: m };
    },
    drainEvents() { const e = events; events = []; return e; },
    actions: () => [
      { id: 'stroke', label: 'Draw', cost: 0, ready: ready('stroke') && s.strokes.filter((st) => st.own).length < 2 },
      ...HANDS.filter(owns).map((id) => ({ id, label: GIFTS.find((g) => g.id === id).label, cost: 0, ready: ready(id) && !(id === 'graft' && s.grafts >= SPARE) && !(id === 'lull' && s.phase === 'wake' && (s.tired < 0.3 || s.left > 0)) })),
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
    const g = visitor(rng, 0);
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
