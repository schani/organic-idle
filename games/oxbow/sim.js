import { makeRng } from '../../shared/rng.js';
import { makeRiver, W, DS, X0, X1, bytes, unbytes } from './river.js';
import { makeValley, MX, MY, CELL, NX, NY, NC } from './valley.js';
import { riverName, lakeName, townName, boatName } from './names.js';
import { SUBJECTS, plateTitle } from './subjects.js';
import { inspect } from './inspect.js';
import * as bot from './bots.js';

export const meta = {
  id: 'oxbow', title: 'Oxbow', tagline: 'A river redraws its valley. Keep the map.',
  ticksPerSecond: 1, warmup: 3600, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    sinuosity: { lo: 1.1, hi: 4.9, desc: 'length of river per length of valley' },
    wander: { lo: 0.07, hi: 0.46, desc: 'how fast the banks move' },
    lakes: { lo: 0, hi: 36, desc: 'open oxbow lakes' },
    wood: { lo: 0.18, hi: 0.92, desc: 'share of the valley floor under trees' },
    silt: { lo: 0.23, hi: 0.64, desc: 'fertility of the valley floor' },
    souls: { lo: 30, hi: 9000, desc: 'people in the valley' },
    ridge: { lo: -0.26, hi: 0.5, desc: 'height of the river bed above its plain' },
  },
  forces: {
    curvature: 'the outer bank of a bend wears away',
    cutoffs: 'a loop whose neck closes is abandoned',
    roots: 'trees hold the bank',
    clay: 'silted lakes leave plugs the river cannot cut',
    floods: 'floods lay silt, drown lakes and raise the bed',
    avulsion: 'a river perched above its valley leaves for lower ground',
    axe: 'villages fell the wood around them',
    wear: 'harvests exhaust the soil',
  },
  shocks: {
    deluge: 'one enormous flood',
    fire: 'the woods burn',
    fever: 'the villages empty',
    straight: 'every loop is cut at once',
  },
};

export const M = 4095;                       // fields are 12-bit integers, two characters each in the save
const FIELDS = ['veg', 'fert', 'clay', 'rise', 'farm', 'willow', 'levee', 'dist'];
const PRE = 4200;                            // years the river ran before the survey
export const STAGE = 80, RIBBONS = 74, RUN = 6;
const STRIPS = 16, STRIP = NC / STRIPS;
const TOWNS = 16, LAKES = 40;
const OPEN = 0.45;                           // a lake this full of silt is a marsh

export const UNLOCKS = [
  { id: 'willow', cost: 22, label: 'Willows', what: 'Drag along a bank. Roots hold it for a century or two.' },
  { id: 'cut', cost: 90, label: 'The spade', what: 'Drag across a neck to cut a loop off.' },
  { id: 'ferry', cost: 220, label: 'Ferry towns', what: 'Tap a bank to found a town.' },
  { id: 'party', cost: 450, label: 'Field party', what: 'A tent that walks the valley and letters what it finds.' },
  { id: 'levee', cost: 850, label: 'Levees', what: 'Drag beside the river. Dry here, deeper downstream.' },
  { id: 'packets', cost: 1500, label: 'Packet boats', what: 'They run between landings and make towns rich.' },
  { id: 'grove', cost: 2600, label: 'Parish woods', what: 'Tap a wood that no axe may enter.' },
  { id: 'beaver', cost: 4200, label: 'Beavers', what: 'Tap a lake. They keep water in it, and spread.' },
  { id: 'bridge', cost: 6500, label: 'Bridges', what: 'Tap the river. Stone pins it, until it goes round.' },
  { id: 'sluice', cost: 8500, label: 'Sluices', what: 'Tap a silted lake to let the river back in.' },
  { id: 'divert', cost: 11000, label: 'The long line', what: 'Draw a new course. The river will take it.' },
];

export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed), valley = makeValley(seed);
  const s = {
    seed, ablate, t: -PRE, name: riverName(rng), yc: valley.axis(0), ph: 0, out: valley.axis(MX), climate: 0,
    lakes: [], towns: [], sites: [], boats: [], wrecks: [], bridges: [], groves: [], dykes: [], ribbons: [], party: null,
    stage: 0, id: 1, adrift: 200, ink: 0, earned: 0, fulfilled: 0, owned: [], plates: [], plateNo: 0, want: null, notes: [],
    toil: 0, planted: 0, wander: 0.2, lastCut: -PRE, flood: { t: -PRE, mag: 0, cover: 0 },
    count: { cutoffs: 0, named: 0, drowned: 0, floods: 0, silted: 0, avulsions: 0, wrecks: 0 },
    flow: { bend: 0, cut: 0, root: 0, axe: 0, silt: 0, worn: 0, born: 0, lost: 0 },
  };
  const f = Object.fromEntries(FIELDS.map((k) => [k, new Uint16Array(NC)]));
  for (let c = 0; c < NC; c++) { f.veg[c] = 2600; f.fert[c] = valley.upland[c] ? 1000 : 1500; }
  const river = makeRiver(), xs = [], ys = [];
  for (let x = X0; x <= X1; x += DS) { xs.push(x); ys.push(valley.axis(Math.max(0, Math.min(MX, x))) + 22 * Math.sin(x / 41 + seed) + 15 * Math.sin(x / 23.3)); }
  river.set(xs, ys);
  const sim = build(s, f, river, rng, valley);
  for (let i = 0; i < PRE; i++) sim.tick();
  sim.drainEvents();
  s.notes = []; s.want = null;
  Object.assign(s.count, { cutoffs: 0, named: 0, drowned: 0, floods: 0, silted: 0, avulsions: 0, wrecks: 0 });
  sim.begin();
  return sim;
}

export function loadSim(str) {
  const { s, f, river } = JSON.parse(str);
  const fields = Object.fromEntries(FIELDS.map((k) => { const u = unbytes(f[k]); return [k, unpack(u)]; }));
  for (const r of s.ribbons) r.p = new Uint16Array(unbytes(r.p).buffer);
  const rv = makeRiver();
  rv.load(river);
  return build(s, fields, rv, makeRng(s.rng), makeValley(s.seed));
}

// 12-bit packing: three bytes, that is four base64 characters, per two cells.
function pack(a) {
  const u = new Uint8Array((a.length * 3) / 2);
  for (let i = 0, j = 0; i < a.length; i += 2, j += 3) { u[j] = a[i] >> 4; u[j + 1] = ((a[i] & 15) << 4) | (a[i + 1] >> 8); u[j + 2] = a[i + 1] & 255; }
  return u;
}
function unpack(u) {
  const a = new Uint16Array((u.length * 2) / 3);
  for (let i = 0, j = 0; j < u.length; i += 2, j += 3) { a[i] = (u[j] << 4) | (u[j + 1] >> 4); a[i + 1] = ((u[j + 1] & 15) << 8) | u[j + 2]; }
  return a;
}
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const cellAt = (x, y) => (x < 0 || y < 0 || x >= MX || y >= MY ? -1 : ((y / CELL) | 0) * NX + ((x / CELL) | 0));
const ribX = (x) => clamp(Math.round((x + 60) * 32), 0, 65535), ribY = (y) => clamp(Math.round((y + 60) * 32), 0, 65535);
export const RIB = (v) => v / 32 - 60;
export const artPoints = (str) => Array.from(unpack(unbytes(str)), (v) => v / 2 - 60);

function build(s, f, river, rng, valley) {
  const { veg, fert, clay, rise, farm, willow, levee, dist } = f;
  const { upland, soil } = valley;
  const off = Object.fromEntries(Object.keys(meta.forces).map((k) => [k, s.ablate.includes(k)]));
  const wet = new Uint16Array(NC);           // open water of lakes, derived
  const depth = new Float32Array(NC);        // last flood, for the view and notes only
  const scorch = new Float32Array(NC).fill(-1e6); // last fire, for the view
  const head = new Float32Array(NC);
  const buckets = Array.from({ length: 160 }, () => []);
  let events = [];

  const emit = (type, e = {}) => { if (s.t > 0) events.push({ type, t: s.t, ...e }); };
  const note = (text) => { if (s.t > 0) { s.notes.push({ t: s.t, text }); if (s.notes.length > 9) s.notes.shift(); } };
  const earn = (v) => { s.ink += v; s.earned += v; };
  const has = (u) => s.owned.includes(u);
  const flowIn = (k, v) => { s.flow[k] += v; };

  // ---- ground ----
  function give(x, y) {
    const c = cellAt(x, y);
    if (c < 0) return 0.55 * (1 - 0.95 * valley.rock(clamp(x, 0, MX), y));
    let g = soil[c];
    if (!off.roots) g *= 1 - (0.62 / M) * veg[c];
    if (!off.clay) g *= 1 - (0.92 / M) * clay[c];
    if (willow[c]) g *= 1 - (0.9 / M) * willow[c];
    if (levee[c]) g *= 1 - (0.45 / M) * levee[c];
    for (const b of s.bridges) if ((x - b.x) ** 2 + (y - b.y) ** 2 < 900) g *= 0.04;
    return g;
  }

  function ground() {
    const k = s.t & (STRIPS - 1), from = k * STRIP, to = from + STRIP, dt = STRIPS;
    let root = 0, axe = 0, worn = 0;
    for (let c = from; c < to; c++) {
      if (upland[c]) { if (willow[c]) willow[c] = 0; continue; }
      if (dist[c] < 7) {
        veg[c] = 0; farm[c] = 0; willow[c] = 0; levee[c] = 0; clay[c] >>= 1; fert[c] = Math.max(fert[c], 2300);
        continue;
      }
      const v = veg[c] / M, fr = farm[c] / M, ft = fert[c] / M;
      const x = c % NX, near = ((x ? veg[c - 1] : 0) + (x < NX - 1 ? veg[c + 1] : 0) + (c >= NX ? veg[c - NX] : 0) + (c < NC - NX ? veg[c + NX] : 0)) / (4 * M);
      const up = (dt / 170) * (0.25 + ft) * (v + 0.22 * near + 0.015) * (1 - v) * (1 - fr) * (1 - wet[c] / M);
      const down = off.axe ? 0 : (dt / 45) * fr * v;
      veg[c] = clamp(Math.round((v + up - down) * M), 0, M);
      root += up; axe += down;
      if (fr) {
        const w = off.wear ? 0 : (dt / 700) * fr * ft;
        worn += w;
        fert[c] = clamp(Math.round((ft - w) * M), 0, M);
        farm[c] = Math.max(0, farm[c] - Math.ceil((dt / 500) * M * (0.15 + 0.85 * fr) * 0.5));
      } else if (ft > 0.18) { const w = Math.ceil((dt / 1300) * (ft - 0.14) * M); worn += w / M; fert[c] -= w; }
      if (clay[c]) clay[c] -= Math.min(clay[c], 1 + ((clay[c] * dt) / 8000 | 0));
      if (rise[c]) rise[c] -= Math.min(rise[c], 1 + ((rise[c] * dt) / 9000 | 0));
      if (willow[c]) willow[c] -= Math.min(willow[c], ((M * dt) / 420) | 0);
      if (levee[c]) levee[c] -= Math.min(levee[c], ((M * dt) / 480) | 0);
    }
    flowIn('root', root); flowIn('axe', axe); flowIn('worn', worn);
  }

  function survey() { // distance from the channel, by two chamfer passes
    dist.fill(M);
    for (let i = 0; i < river.n; i++) { const c = cellAt(river.x[i], river.y[i]); if (c >= 0) dist[c] = 0; }
    const A = 12.5, B = 17.5;
    for (let c = 1; c < NC; c++) {
      let d = dist[c];
      if (!d) continue;
      const x = c % NX;
      if (x && dist[c - 1] + A < d) d = dist[c - 1] + A;
      if (c >= NX) { if (dist[c - NX] + A < d) d = dist[c - NX] + A; if (x && dist[c - NX - 1] + B < d) d = dist[c - NX - 1] + B; if (x < NX - 1 && dist[c - NX + 1] + B < d) d = dist[c - NX + 1] + B; }
      dist[c] = d;
    }
    for (let c = NC - 2; c >= 0; c--) {
      let d = dist[c];
      if (!d) continue;
      const x = c % NX;
      if (x < NX - 1 && dist[c + 1] + A < d) d = dist[c + 1] + A;
      if (c < NC - NX) { if (dist[c + NX] + A < d) d = dist[c + NX] + A; if (x < NX - 1 && dist[c + NX + 1] + B < d) d = dist[c + NX + 1] + B; if (x && dist[c + NX - 1] + B < d) d = dist[c + NX - 1] + B; }
      dist[c] = d;
    }
  }

  // ---- water ----
  function weather() {
    s.climate += -s.climate / 900 + 0.02 * rng.gauss();
    const crest = 0.62 - 0.36 * Math.log(-Math.log(1 - 0.999 * rng.next())) + 0.3 * s.climate;
    if (crest > 1.5) flood(Math.min(6, crest));
  }

  function flood(mag) {
    s.flood = { t: s.t, mag, cover: 0 };
    s.count.floods++;
    if (off.floods) return;
    head.fill(0); depth.fill(0);
    for (const b of buckets) b.length = 0;
    let surge = 0, top = 0;
    const base = 2.2 + 3.4 * (mag - 1.45);
    for (let i = 0; i < river.n; i++) {
      const c = cellAt(river.x[i], river.y[i]);
      if (c < 0) continue;
      const x = c % NX, held = Math.max(levee[c], x ? levee[c - 1] : 0, x < NX - 1 ? levee[c + 1] : 0, c >= NX ? levee[c - NX] : 0, c < NC - NX ? levee[c + NX] : 0) / M;
      surge = Math.min(9, surge * 0.985 + 0.22 * held * mag);
      const h = Math.min(38, base + surge * (1 - held));
      if (h > head[c]) { head[c] = h; const q = (h * 4) | 0; buckets[q].push(c); top = Math.max(top, q); }
    }
    let cover = 0, laid = 0;
    for (let q = top; q > 0; q--) {
      const b = buckets[q];
      for (let n = 0; n < b.length; n++) {
        const c = b[n], h = head[c];
        if (((h * 4) | 0) !== q || depth[c]) continue;
        depth[c] = h;
        const x = c % NX;
        for (let d = 0; d < 4; d++) {
          if ((d === 0 && !x) || (d === 1 && x === NX - 1) || (d === 2 && c < NX) || (d === 3 && c >= NC - NX)) continue;
          const e = c + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -NX : NX);
          if (upland[e] || depth[e]) continue;
          let cost = 0.8 + (2.4 / M) * rise[e] + (0.35 / M) * veg[e];
          if (levee[e]) { // a dyke holds until the water stands well above it
            if (h > 5 + (13 * levee[e]) / M) { levee[e] = 0; fert[e] = M; rise[e] = Math.min(M, rise[e] + 600); emit('breach', { x: (x + 0.5) * CELL, y: (((c / NX) | 0) + 0.5) * CELL }); } else cost += 60;
          }
          const left = h - cost;
          if (left > head[e]) { head[e] = left; if (left >= 0.25) buckets[(left * 4) | 0].push(e); }
        }
        if (dist[c] < 7) continue;
        cover++;
        const k = Math.min(1, h / 7), silt = 0.055 * mag ** 1.6 * k * (1 - fert[c] / M);
        laid += silt;
        fert[c] += (silt * M) | 0;
        rise[c] = Math.min(M, rise[c] + ((70 * k * (1 - rise[c] / M)) | 0));
        if (h > 9) veg[c] -= (veg[c] * 0.015 * mag) | 0;
      }
    }
    // Bare ground washes into the river: the less wood, the faster the bed and its banks climb.
    const wash = 340 * (1 - live.mean(veg)) ** 2, lift = (c, k) => { if (c >= 0 && c < NC) rise[c] += (k * wash * (1 - rise[c] / M)) | 0; };
    for (let i = 0; i < river.n; i += 2) { const c = cellAt(river.x[i], river.y[i]); if (c >= 0) { lift(c, 1); lift(c - 1, 0.5); lift(c + 1, 0.5); lift(c - NX, 0.5); lift(c + NX, 0.5); } }
    s.flood.cover = cover / valley.floor;
    flowIn('silt', laid);
    for (const l of s.lakes) { const c = cellAt(l.x, l.y); if (c >= 0 && depth[c] && l.fill < 1) l.fill = Math.min(1, l.fill + 0.003 * Math.min(8, depth[c]) * (l.beaver ? 0.4 : 1)); }
    for (const t of s.towns) { const c = cellAt(t.x, t.y), h = depth[c]; if (h) { const lose = t.pop * Math.min(0.5, 0.035 * h); t.pop -= lose; s.adrift += lose * 0.6; flowIn('lost', lose); t.soaked = s.t; } }
    if (mag > 2.6) { emit('flood', { mag, cover: s.flood.cover }); note(`Great flood. ${Math.round(100 * s.flood.cover)} parts in a hundred of the bottoms under water.`); }
    else emit('freshet', { mag, cover: s.flood.cover });
    chute(mag);
    if (!off.avulsion && mag > 1.8) avulse();
  }

  // Floodwater takes a short way across a point bar if nothing holds it.
  function chute(mag) {
    if (off.cutoffs) return;
    for (let tries = 0; tries < 9; tries++) {
      const i = 6 + rng.int(river.n - 40);
      let best = null;
      for (let j = i + 14; j < Math.min(river.n - 6, i + 64); j++) {
        const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]), q = ((j - i) * DS) / d;
        if (d < 5.5 * W && q > 3.1 && (!best || q > best.q)) best = { j, d, q };
      }
      if (!best) continue;
      let hold = 0, n = 0;
      for (let q = 0.15; q < 0.9; q += 0.15) { hold += 1 - Math.min(1, give(river.x[i] + (river.x[best.j] - river.x[i]) * q, river.y[i] + (river.y[best.j] - river.y[i]) * q)); n++; }
      if (rng.next() < 0.5 * (mag - 1) * (1 - hold / n)) { cutoff(i, best.j, 'chute'); return; }
    }
  }

  function lineBetween(i, j) {
    const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]), m = Math.max(1, Math.round(d / DS)), pts = [];
    for (let q = 1; q < m; q++) pts.push([river.x[i] + ((river.x[j] - river.x[i]) * q) / m, river.y[i] + ((river.y[j] - river.y[i]) * q) / m]);
    return pts;
  }

  function cutoff(i, j, cause, pts = lineBetween(i, j)) {
    const before = river.length, arc0 = i * DS;
    if (j - i > 26 && s.t - (s.ribbons.at(-1)?.t ?? -1e9) > 14) stageOf();
    const lost = river.splice(i, j, pts);
    const gone = before - river.length;
    flowIn('cut', Math.max(0, gone));
    for (const b of s.boats) {
      if (b.u > arc0 && b.u < arc0 + gone && gone > 200 && rng.chance(0.4)) {
        const q = clamp(Math.round((b.u / before) * (lost.x.length)), 1, lost.x.length - 2), m = lost.x.length >> 1;
        s.wrecks.push({ name: b.name, x: lost.x[m] ?? lost.x[q], y: lost.y[m] ?? lost.y[q], t: s.t });
        if (s.wrecks.length > 4) s.wrecks.shift();
        b.dead = true; s.count.wrecks++;
        emit('wreck', { x: lost.x[m], y: lost.y[m], name: b.name });
        note(`The ${b.name} was above the cut, and is there still.`);
      } else if (b.u > arc0) b.u = b.pu = Math.max(0, b.u - gone);
    }
    s.boats = s.boats.filter((b) => !b.dead);
    if (gone > 11 * W) {
      const l = addLake(lost, cause);
      if (l) {
        s.count.cutoffs++; s.lastCut = s.t;
        emit(cause === 'chute' ? 'chute' : cause === 'spade' ? 'spade' : 'cutoff', { x: (lost.x[0] + lost.x.at(-1)) / 2, y: (lost.y[0] + lost.y.at(-1)) / 2, lake: l.id });
        note(cause === 'chute' ? `High water broke across a point. ${l.name} is left behind.` : cause === 'spade' ? `Your cut ran by nightfall. ${l.name} is left behind.` : `A neck gave way. ${l.name} is left behind.`);
      }
    }
    return true;
  }

  function addLake(lost, cause) {
    const p = [];
    const n = lost.x.length, on = [];
    for (let i = 1; i < n - 1; i++) if (lost.x[i] > -20 && lost.x[i] < MX + 20 && lost.y[i] > 0 && lost.y[i] < MY) on.push(i);
    if (on.length < 10) return null;
    const step = Math.max(1, Math.round(on.length / clamp(Math.round(on.length * 0.62), 10, 60)));
    let len = 0;
    for (let k = 0; k < on.length; k += step) {
      const x = Math.round(lost.x[on[k]] * 10) / 10, y = Math.round(lost.y[on[k]] * 10) / 10;
      if (p.length) len += Math.hypot(x - p.at(-2), y - p.at(-1));
      p.push(x, y);
    }
    const m = (p.length >> 2) << 1;
    let cx = 0, cy = 0;
    for (let k = 0; k < p.length; k += 2) { cx += p[k]; cy += p[k + 1]; }
    const l = { id: s.id++, name: fresh(lakeName, s.lakes), known: s.t <= 0, born: s.t, p, len, fill: 0, x: p[m], y: p[m + 1], cx: (cx * 2) / p.length, cy: (cy * 2) / p.length, cause, beaver: 0 };
    s.lakes.push(l);
    if (s.lakes.length > LAKES) s.lakes.splice(s.lakes.reduce((b, q, i, a) => (q.fill > a[b].fill ? i : b), 0), 1);
    soak();
    return l;
  }

  const fresh = (make, used) => { let n; for (let k = 0; k < 9; k++) { n = make(rng); if (!used.some((q) => q.name === n)) break; } return n; };

  function soak() {
    wet.fill(0);
    for (const l of s.lakes) {
      const w = (1 - Math.min(1, l.fill)) * M;
      for (let k = 0; k < l.p.length; k += 2) { const c = cellAt(l.p[k], l.p[k + 1]); if (c >= 0 && wet[c] < w) wet[c] = w; }
    }
  }

  function tarn() { // one lake a year
    const i = ((s.t % LAKES) + LAKES) % LAKES, l = s.lakes[i];
    if (!l) return;
    if (l.beaver) {
      l.fill += (LAKES / 6000);
      if (rng.chance(0.02) && s.lakes.filter((q) => q.beaver).length < 7) {
        const q = s.lakes.find((q) => !q.beaver && q.fill < OPEN && Math.hypot(q.cx - l.cx, q.cy - l.cy) < 330);
        if (q) { q.beaver = s.t; emit('beavers', { x: q.x, y: q.y }); note(`Beavers have reached ${q.name}.`); }
      }
      for (let n = 0; n < 6; n++) { const c = cellAt(l.x + rng.range(-60, 60), l.y + rng.range(-60, 60)); if (c >= 0) { willow[c] >>= 1; veg[c] -= veg[c] >> 5; } }
    } else l.fill += (LAKES / 4400) * Math.pow(420 / Math.max(150, l.len), 0.45) * (1 + 0.4 * (l.sluiced ?? 0));
    // the river may take a lake back
    let near = 0;
    for (let k = 0; k < l.p.length; k += 2) {
      const c = cellAt(l.p[k], l.p[k + 1]);
      if (c < 0) continue;
      if (dist[c] < 8) near++;
      else if (!off.clay) { const v = Math.min(M, l.fill * M); if (clay[c] < v) clay[c] = v; for (const e of [c - 1, c + 1, c - NX, c + NX]) if (e >= 0 && e < NC && clay[e] < v / 2 && dist[e] >= 8) clay[e] = v / 2; }
    }
    const eaten = near / (l.p.length / 2);
    if (l.fill >= 1 || (eaten > 0.34 && s.t - l.born > 60)) {
      s.lakes.splice(i, 1);
      if (l.known || l.fill < 1) {
        if (l.fill >= 1) { s.count.silted++; emit('silted', { x: l.x, y: l.y }); note(`${l.name} has silted up. Cattle graze it.`); }
        else { emit('retaken', { x: l.x, y: l.y }); note(`The river has taken ${l.name} back.`); }
      }
    }
    soak();
  }

  function bedHeight() {
    let a = 0, n = 0;
    for (let i = 0; i < river.n; i += 3) { const c = cellAt(river.x[i], river.y[i]); if (c >= 0) { a += rise[c]; n++; } }
    return a / Math.max(1, n) / M;
  }
  // The bed stands above the plain: in a flood the river may leave for lower ground.
  function perch() {
    let b = 0;
    for (let c = 5; c < NC; c += 37) if (!upland[c]) b += rise[c];
    return bedHeight() - (b * 37) / valley.floor / M;
  }

  const CX = NX / 2, CY = NY / 2;
  const cost = new Float32Array(CX * CY), from = new Int32Array(CX * CY);
  function avulse() {
    const p = perch();
    if (!rng.chance(clamp((p - 0.2) * 0.7, 0, 0.3))) return;
    let i = -1;
    for (let n = 0; n < 12; n++) { const j = 5 + rng.int(river.n - 60); if (river.x[j] > 60 && river.x[j] < 950 && (i < 0 || river.x[j] < river.x[i])) i = j; }
    if (i < 0) return;
    // cheapest way downhill on a half-resolution grid
    const step = new Float32Array(CX * CY);
    for (let c = 0; c < CX * CY; c++) {
      const g = ((c / CX) | 0) * 2 * NX + (c % CX) * 2, at = Math.max(rise[g], rise[g + 1], rise[g + NX], rise[g + NX + 1]) / M;
      step[c] = (upland[g] || upland[g + NX + 1]) ? 60 : 1 + 7 * at + 1.5 * clay[g] / M + 2.2 * rng.next() * rng.next() + 0.5 * veg[g] / M;
    }
    cost.fill(1e9); from.fill(-1);
    const at = (x, y) => clamp((y / (2 * CELL)) | 0, 0, CY - 1) * CX + clamp((x / (2 * CELL)) | 0, 0, CX - 1);
    const src = at(river.x[i], river.y[i]);
    cost[src] = 0;
    const goal = new Int32Array(CX * CY).fill(-1);
    for (let j = i + 90; j < river.n - 4; j++) if (river.x[j] > river.x[i] + 420 && river.x[j] < MX - 10) goal[at(river.x[j], river.y[j])] = j;
    let open = [src], end = -1;
    const heap = heapOf(cost);
    heap.push(src);
    while (heap.size()) {
      const c = heap.pop(), cx = c % CX, cy = (c / CX) | 0;
      if ((goal[c] >= 0 && rng.chance(0.45)) || cx === CX - 1) { end = c; break; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= CX || ny >= CY) continue;
        const e = ny * CX + nx, v = cost[c] + step[e] * (dx && dy ? 1.414 : 1);
        if (v < cost[e]) { cost[e] = v; from[e] = c; heap.push(e); }
      }
    }
    if (end < 0) return;
    let pts = [];
    for (let c = end; c >= 0 && c !== src; c = from[c]) pts.push([((c % CX) + 0.5) * 2 * CELL, (((c / CX) | 0) + 0.5) * 2 * CELL]);
    pts.reverse();
    pts = pts.filter((p, k) => k > 1 && k % 3 === 2);
    let j = goal[end];
    if (j < 0) { // leaves by the edge of the sheet
      j = river.n - 2;
      s.out = pts.at(-1)[1];
      pts.push([(MX + X1) / 2, s.out]);
      river.y[river.n - 1] = river.y[river.n - 2] = s.out; river.x[river.n - 2] = X1 - DS;
    }
    newCourse(i, j, pts, 'avulsion');
  }

  function newCourse(i, j, pts, cause) {
    stageOf();
    const old = { x: Array.from(river.x.subarray(i, j)), y: Array.from(river.y.subarray(i, j)) };
    let line = [[river.x[i], river.y[i]], ...pts, [river.x[j], river.y[j]]];
    for (let k = 0; k < 3; k++) { // Chaikin
      const o = [line[0]];
      for (let q = 0; q < line.length - 1; q++) { const [a, b] = line[q], [c, d] = line[q + 1]; o.push([a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]); }
      o.push(line.at(-1)); line = o;
    }
    const even = [];
    let carry = 0;
    for (let q = 1; q < line.length; q++) {
      const [a, b] = line[q - 1], [c, d] = line[q], l = Math.hypot(c - a, d - b);
      while (carry + DS <= l) { carry += DS; even.push([a + ((c - a) * carry) / l, b + ((d - b) * carry) / l]); }
      carry -= l;
    }
    const before = river.length;
    river.splice(i, j, even.slice(0, -1), 0.8);
    flowIn('cut', Math.max(0, before - river.length));
    s.boats = [];
    // what is left of the old course: a few long lakes
    const span = 75, parts = clamp(Math.round(old.x.length / 110), 1, 4);
    for (let q = 0; q < parts; q++) { const a = Math.round((old.x.length * (q + 0.5)) / parts) - (span >> 1); if (a >= 0 && a + span < old.x.length) addLake({ x: old.x.slice(a, a + span), y: old.y.slice(a, a + span) }, cause); }
    s.count.avulsions++; s.lastCut = s.t;
    survey();
    emit(cause, { x: river.x[i], y: river.y[i] });
    note(cause === 'avulsion' ? 'The river left its bed for lower ground. The old course is a string of lakes.' : 'The river has taken the line you drew.');
  }

  function stageOf() { // record the present course as a ribbon
    const p = [];
    let lx = -1e9, ly = 0;
    for (let i = 0; i < river.n; i++) {
      const x = river.x[i], y = river.y[i];
      if (x < -45 || x > MX + 45) { if (p.length && x > MX) break; continue; }
      if ((x - lx) ** 2 + (y - ly) ** 2 < 150 && i < river.n - 1) continue;
      p.push(ribX(x), ribY(y)); lx = x; ly = y;
    }
    s.ribbons.push({ t: s.t, k: s.stage++, p: Uint16Array.from(p) });
    if (s.ribbons.length > RIBBONS) s.ribbons.splice(spare(), 1);
  }
  // Old courses are kept in runs of six, so they still nest as scroll bars; the gaps between runs grow with age.
  function spare() {
    const runs = [], old = s.ribbons.length - 18;
    for (let i = 0; i < old; i++) { const g = (s.ribbons[i].k / RUN) | 0, r = runs.at(-1); if (r?.g === g) r.n++; else runs.push({ g, i, n: 1, t: s.ribbons[i].t }); }
    if (((s.ribbons[old].k / RUN) | 0) === runs.at(-1).g) runs.pop();
    let best = runs[0], low = Infinity;
    for (let q = 0; q < runs.length; q++) {
      const to = runs[q + 1]?.t ?? s.ribbons[old].t, from = runs[q - 1]?.t ?? 2 * runs[q].t - to;
      const v = runs[q].n < RUN ? runs[q].n / 1e6 : (to - from) / (s.t - runs[q].t + 90);
      if (v < low) { low = v; best = runs[q]; }
    }
    return best.i;
  }

  function flow() {
    s.ph += 0.021 + 0.012 * rng.gauss();
    s.yc += 0.45 * rng.gauss() + (valley.axis(0) - s.yc) * 0.0006;
    const n = river.n;
    river.y[0] = s.yc + 46 * Math.sin(s.ph);
    river.y[1] += (river.y[0] - river.y[1]) * 0.12; river.y[2] += (river.y[1] - river.y[2]) * 0.12;
    s.out += clamp(river.y[n - 14] - s.out, -0.4, 0.4);
    s.out = clamp(s.out, valley.top(MX) + 40, valley.bottom(MX) - 40);
    river.y[n - 1] += (s.out - river.y[n - 1]) * 0.05; river.y[n - 2] += (river.y[n - 1] - river.y[n - 2]) * 0.12;
    river.step(give, !off.curvature);
    flowIn('bend', Math.max(0, river.grew));
    s.wander += (river.moved - s.wander) / 40;
    if (!off.cutoffs && !(s.t & 3)) {
      let nk;
      for (let g = 0; g < 6 && (nk = river.neck(1.12 * W, 8)); g++) cutoff(nk[0], nk[1], 'neck');
    }
    if (!(s.t % 12)) survey();
  }

  // Old timber burns; in dry centuries more often, and further.
  function blaze() {
    if (!rng.chance(0.0016 * Math.exp(-0.8 * s.climate))) return;
    const c0 = rng.int(NC);
    if (upland[c0] || veg[c0] < 0.7 * M) return;
    const heat = 0.62 - 0.05 * clamp(s.climate, -1.5, 1.5), open = [c0];
    veg[c0] = 200;
    let n = 0;
    while (open.length && n < 1500) {
      const at = rng.int(open.length), c = open[at], x = c % NX;
      open[at] = open.at(-1); open.pop();
      n++; scorch[c] = s.t;
      for (let d = 0; d < 4; d++) {
        if ((d === 0 && !x) || (d === 1 && x === NX - 1) || (d === 2 && c < NX) || (d === 3 && c >= NC - NX)) continue;
        const e = c + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -NX : NX), v = veg[e] / M;
        if (upland[e] || v < 0.35 || wet[e] > 1000 || !rng.chance(heat * v)) continue;
        veg[e] = (veg[e] * 0.08) | 0; willow[e] >>= 2; open.push(e);
      }
    }
    flowIn('axe', n * 0.8);
    if (n > 30) { emit('fire', { x: ((c0 % NX) + 0.5) * CELL, y: (((c0 / NX) | 0) + 0.5) * CELL, n }); note(`Fire in the old timber: ${Math.round(n / 6)} square miles.`); }
  }

  // ---- people ----
  const R = 6;
  function village() {
    const t = s.towns[((s.t % TOWNS) + TOWNS) % TOWNS];
    if (!t) return;
    const dt = TOWNS, c0 = cellAt(t.x, t.y), cx = c0 % NX, cy = (c0 / NX) | 0, d = dist[c0];
    if (d < 10 && !(upland[c0] && valley.rock(t.x, t.y) > 0.95)) {
      s.adrift += t.pop * 0.6; flowIn('lost', t.pop);
      s.towns.splice(s.towns.indexOf(t), 1);
      s.sites.push({ name: t.name, x: t.x, y: t.y, t: s.t, pop: Math.round(t.pop), born: t.born });
      if (s.sites.length > 9) s.sites.shift();
      s.count.drowned++;
      emit('drowned', { x: t.x, y: t.y, name: t.name });
      note(`${t.name} went into the river, all ${s.t - t.born} years of it.`);
      return;
    }
    let food = 0, area = 0;
    const y0 = Math.max(0, cy - R), y1 = Math.min(NY - 1, cy + R), x0 = Math.max(0, cx - R), x1 = Math.min(NX - 1, cx + R);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = y * NX + x;
      if (farm[c] && (x - cx) ** 2 + (y - cy) ** 2 <= R * R) { const a = farm[c] / M; area += a; food += a * (fert[c] / M) * (1 - wet[c] / M); }
    }
    if (!off.axe) flowIn('axe', fell(cx, cy, t.pop));
    t.near = d;
    t.trade = Math.max(0, (t.trade ?? 0) * (1 - dt / 300));
    const access = d < 4 * W ? 1 : Math.exp(-(d - 4 * W) / (7 * W));
    const cap = (12 + 46 * food) * (0.05 + 0.95 * access) * (1 + Math.min(0.7, t.trade * 0.6));
    const g = t.pop < cap ? 0.011 * (1 - t.pop / cap) : -0.006 * Math.min(2, t.pop / cap - 1);
    const dp = dt * g * t.pop;
    t.pop += dp; t.cap = cap; t.area = area; t.peak = Math.max(t.peak, t.pop);
    flowIn(dp > 0 ? 'born' : 'lost', Math.abs(dp));
    // break new ground when hungry, best soil first
    const want = 3 + t.pop / 13;
    for (let n = 0; n < 4 && area < want; n++) {
      let best = -1, bv = 0.12;
      for (let k = 0; k < 7; k++) {
        const x = cx + Math.round(rng.range(-R, R)), y = cy + Math.round(rng.range(-R, R));
        if (x < 0 || y < 0 || x >= NX || y >= NY) continue;
        const r = Math.hypot(x - cx, y - cy), c = y * NX + x;
        if (r > R || upland[c] || dist[c] < 14 || wet[c] > 400 || farm[c] > 3000 || guarded(x, y)) continue;
        const v = fert[c] / M - 0.045 * r + 0.2 * (farm[c] ? 1 : 0);
        if (v > bv) { bv = v; best = c; }
      }
      if (best < 0) break;
      area += 1 - farm[best] / M; farm[best] = M;
    }
    if (t.pop > 300 && rng.chance((t.pop / 3000) ** 2)) { // crowding breeds fever, and boats carry it
      const lose = t.pop * rng.range(0.2, 0.5);
      t.pop -= lose; flowIn('lost', lose);
      emit('fever', { x: t.x, y: t.y, name: t.name });
      if (lose > 250) note(`Fever at ${t.name}. ${Math.round(lose)} dead or gone.`);
      for (const q of s.towns) if (q !== t && q.trade > 0.3 && t.trade > 0.3 && rng.chance(0.4)) { flowIn('lost', q.pop * 0.2); q.pop *= 0.8; }
    }
    if (t.pop < 11) {
      s.towns.splice(s.towns.indexOf(t), 1);
      s.adrift += t.pop;
      emit('deserted', { x: t.x, y: t.y, name: t.name });
      note(access < 0.5 ? `The river left ${t.name}, and then so did everyone.` : `${t.name} is empty. The soil gave out.`);
    }
  }
  // Houses, fences, fuel: a town strips the timber for miles, half the cells each visit.
  function fell(cx, cy, pop) {
    const r = 12, bite = Math.min(0.5, pop / 800);
    let sum = 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(NY - 1, cy + r); y++) for (let x = Math.max(0, cx - r) + rng.int(2); x <= Math.min(NX - 1, cx + r); x += 2) {
      const c = y * NX + x, d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r * r || upland[c] || guarded(x, y)) continue;
      const cut = (veg[c] * bite * Math.min(1, (3 * veg[c]) / M) * (1 - d2 / (r * r + 20))) | 0; // nobody fells scrub
      veg[c] -= cut; sum += cut;
    }
    return sum / M;
  }
  const guarded = (cx, cy) => s.groves.some((g) => (g.x / CELL - cx) ** 2 + (g.y / CELL - cy) ** 2 < g.r * g.r);

  function siteScore(x, y) {
    const c = cellAt(x, y);
    if (c < 0 || x < 30 || y < 30 || x > MX - 30 || y > MY - 30 || wet[c] > 200) return -1;
    if (upland[c] && valley.rock(x, y) > 0.97) return -1;
    const d = dist[c];
    if (d < 24 || d > 9 * W) return -1;
    for (const t of s.towns) if ((t.x - x) ** 2 + (t.y - y) ** 2 < 150 * 150) return -1;
    return (upland[c] ? 0.62 : fert[c] / M) - Math.abs(d - 4.2 * W) / (22 * W);
  }
  function settle() {
    s.adrift *= 0.9975;
    if (s.towns.length >= TOWNS || !rng.chance(0.0026 + 0.03 * Math.exp(-live.souls() / 160) + s.adrift / 52000)) return;
    let best = null, bv = 0.33;
    for (let k = 0; k < 9; k++) { const x = rng.next() * MX, y = rng.next() * MY, v = siteScore(x, y); if (v > bv) { bv = v; best = [x, y]; } }
    if (best) foundTown(best[0], best[1], 18 + Math.min(40, s.adrift * 0.15), false);
  }
  function foundTown(x, y, pop, byHand) {
    const t = { id: s.id++, name: fresh(townName, s.towns.concat(s.sites)), known: byHand || s.t <= 0, born: s.t, x: Math.round(x), y: Math.round(y), pop, peak: pop, trade: 0, cap: 0, area: 0, near: 0 };
    s.adrift = Math.max(0, s.adrift - pop);
    s.towns.push(t);
    emit('founded', { x: t.x, y: t.y, id: t.id });
    if (byHand) note(`${t.name}, founded.`);
    return t;
  }

  // ---- things unlocked ----
  function packets() {
    if (!has('packets')) return;
    const ports = s.towns.filter((t) => t.near < 5 * W && t.pop > 40);
    if (s.boats.length < Math.min(5, ports.length >> 1) && rng.chance(0.02)) {
      const p = rng.pick(ports), u = river.nearest(p.x, p.y).i * (river.length / river.n);
      s.boats.push({ id: s.id++, name: fresh(boatName, s.boats.concat(s.wrecks)), u, pu: u, to: 0, born: s.t, trips: 0 });
    }
    for (const b of s.boats) {
      b.pu = b.u;
      let to = s.towns.find((t) => t.id === b.to);
      if (!to || to.near > 5 * W) { if (!ports.length) continue; to = rng.pick(ports); b.to = to.id; }
      if (b.wait > 0) { b.wait--; continue; }
      const goal = river.nearest(to.x, to.y).i * (river.length / river.n), d = goal - b.u;
      b.u += clamp(d, -15, 22);
      if (Math.abs(d) < 22) { to.trade += 0.42; to.pop += 0.4; b.trips++; b.wait = 3; b.to = 0; }
    }
  }
  function works() {
    if (s.wrecks.length && s.t - s.wrecks[0].t > 900) s.wrecks.shift();
    for (const b of s.bridges) {
      const c = cellAt(b.x, b.y);
      b.dry = dist[c] > 2.4 * W;
      if (!(s.t % 16)) for (const t of s.towns) if (Math.hypot(t.x - b.x, t.y - b.y) < 260) t.trade += b.dry ? 0 : 0.035;
    }
    if (!(s.t & 15)) {
      const old = s.bridges.find((b) => s.t - b.t > 600);
      if (old) { s.bridges.splice(s.bridges.indexOf(old), 1); emit('bridgefall', { x: old.x, y: old.y }); note(old.dry ? 'A dry bridge fell in a field.' : 'A bridge has fallen.'); }
      s.groves = s.groves.filter((g) => s.t - g.t < 1600);
      s.dykes = s.dykes.filter((d) => { for (let k = 0; k < d.p.length; k += 2) if (levee[cellAt(d.p[k], d.p[k + 1])] > 200) return true; return false; });
      let n = 0;
      for (let c = 0; c < NC; c++) n += willow[c];
      s.planted = n / M;
    }
  }
  function walk() { // the field party heads for the nearest unlettered thing
    if (!has('party')) return;
    const p = (s.party ??= { x: MX / 2, y: valley.axis(MX / 2), px: MX / 2, py: 0 });
    p.px = p.x; p.py = p.y;
    let best = null, bd = Infinity;
    for (const q of unknown()) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
    if (!best) return;
    if (bd < 12) return enter(best, 0.6);
    const v = Math.min(bd, 9);
    p.x += ((best.x - p.x) / bd) * v; p.y += ((best.y - p.y) / bd) * v;
  }
  const unknown = () => [...s.lakes, ...s.towns].filter((q) => !q.known);
  function enter(q, share) {
    q.known = true; s.count.named++;
    const v = Math.round((q.len ? 2 + q.len / 160 : 3) * (1 + 0.15 * s.owned.length) * share);
    earn(v);
    emit('lettered', { x: q.x, y: q.y, name: q.name, ink: v });
    return v;
  }

  // ---- the office ----
  const live = {
    sinuosity: () => river.length / (X1 - X0),
    souls: () => s.towns.reduce((a, t) => a + t.pop, 0),
    lakes: () => s.lakes.reduce((n, l) => n + (l.fill < OPEN), 0),
    mean: (a) => { let n = 0; for (let c = 0; c < NC; c++) if (!upland[c]) n += a[c]; return n / valley.floor / M; },
  };
  function yields() {
    const souls = live.souls(), open = live.lakes();
    return { lakes: 0.009 * open, towns: 0.006 * s.towns.length + 0.00005 * souls, course: 0.025 * river.length / (X1 - X0), plates: 0.035 * s.fulfilled + 0.01 * (s.plateNo - s.fulfilled) };
  }
  let rate = yields();
  function office() {
    if (!(s.t & 7)) { s.rate = yields(); }
    rate = s.rate ?? rate;
    earn(rate.lakes + rate.towns + rate.course + rate.plates);
    s.toil *= 0.9965;
    if (!s.want && s.t >= (s.nextWant ?? 2)) s.want = SUBJECTS.draw(s, rng, api);
    if (s.want && !(s.t & 3)) s.want.done = SUBJECTS.measure(s.want, s, api);
    if (!(s.t & 15)) for (const q of unknown().sort((a, b) => b.born - a.born).slice(6)) if (s.t - q.born > 420) q.known = true; // six flags always wait
    if (s.t % 1000 === 0) engrave(null);
  }
  function engrave(want) {
    const last = s.ribbons.slice(-9);
    const thin = (p) => { const o = [], st = Math.max(1, Math.ceil(p.length / 2 / 110)); for (let k = 0; k < p.length; k += 2 * st) o.push(p[k] >> 4, p[k + 1] >> 4); return bytes(pack(o)); };
    stageOf();
    const plate = {
      no: ++s.plateNo, t: s.t, title: plateTitle(want, s, rng, api), kind: want?.kind ?? 'edition',
      lakes: live.lakes(), souls: Math.round(live.souls()), sin: Math.round(river.length / (X1 - X0) * 100) / 100, reward: want ? want.reward : 0,
      art: [...[1, 4, 7].map((k) => last.at(-k)).filter(Boolean).reverse().map((r) => ({ k: r.k, p: thin(r.p) })), { k: -1, p: thin(s.ribbons.at(-1).p) }],
    };
    s.plates.push(plate);
    if (s.plates.length > 24) s.plates.shift();
    if (want) { earn(want.reward); s.fulfilled++; }
    emit(want ? 'plate' : 'edition', { no: plate.no, title: plate.title, ink: plate.reward });
    note(want ? `Plate ${plate.no} engraved: ${plate.title}.` : `The thousand-year sheet is struck. Plate ${plate.no}.`);
    return plate;
  }

  // ---- hands ----
  const price = {
    willow: () => 2.5 * (1 + s.planted / 70) ** 2 * (1 + 0.12 * s.owned.length),
    cut: () => 14 * (1 + s.toil) * (1 + 0.35 * s.owned.length),
    ferry: () => 40 * (1 + s.towns.length / 6) * (1 + 0.35 * s.owned.length),
    levee: () => 6 * (1 + s.dykes.length / 6) * (1 + 0.25 * s.owned.length),
    grove: () => 240 * (1 + s.groves.length) * (1 + 0.2 * s.owned.length),
    beaver: () => 300 * (1 + s.lakes.filter((l) => l.beaver).length) * (1 + 0.2 * s.owned.length),
    bridge: () => 700 * (1 + s.bridges.length) * (1 + 0.2 * s.owned.length),
    sluice: () => 500 * (1 + 1.5 * s.toil) * (1 + 0.2 * s.owned.length),
    divert: () => 6000 * (1 + 2 * s.toil),
  };
  const pay = (v) => { if (s.ink < v) return false; s.ink -= v; return true; };
  const line = (a) => { // points every 7 units along the stroke
    const x = a.x * MX, y = a.y * MY, x2 = Number.isFinite(a.x2) ? a.x2 * MX : x, y2 = Number.isFinite(a.y2) ? a.y2 * MY : y;
    const l = Math.hypot(x2 - x, y2 - y), n = Math.max(1, Math.min(22, Math.ceil(l / 7))), g = Math.min(1, 154 / (l || 1));
    return Array.from({ length: n + 1 }, (_, i) => [x + ((x2 - x) * g * i) / n, y + ((y2 - y) * g * i) / n]);
  };
  const nearLake = (x, y, r) => { let b = null, bd = r * r; for (const l of s.lakes) for (let k = 0; k < l.p.length; k += 2) { const d = (l.p[k] - x) ** 2 + (l.p[k + 1] - y) ** 2; if (d < bd) { bd = d; b = l; } } return b; };

  // What a cut from here to there would do; the same answer serves the preview and the deed.
  function planCut(x, y, x2, y2) {
    const a = river.nearest(x, y), b = river.nearest(x2, y2);
    if (a.d > 34 || b.d > 34) return { ok: false, why: 'Begin and end on the river.' };
    const i = Math.min(a.i, b.i), j = Math.max(a.i, b.i), d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]);
    const plan = { i, j, d, ax: river.x[i], ay: river.y[i], bx: river.x[j], by: river.y[j], saved: (j - i) * DS - d, ok: true };
    if (j - i < 14 || (j - i) * DS < 2.2 * d) return { ...plan, ok: false, why: 'Too little loop to cut.' };
    if (d > 11 * W) return { ...plan, ok: false, why: 'Too far to dig.' };
    if (i < 5 || j > river.n - 6) return { ...plan, ok: false, why: 'Off the sheet.' };
    for (const [px, py] of lineBetween(i, j)) if (valley.rock(px, py) > 0.6) return { ...plan, ok: false, why: 'Rock.' };
    plan.cost = price.cut() * (0.5 + d / 60);
    return plan;
  }

  function unloop() {
    for (let i = 6; i < river.n - 30; i++) for (let j = Math.min(river.n - 6, i + 220); j > i + 16; j--) {
      const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]);
      if ((j - i) * DS < 1.3 * d || lineBetween(i, j).some(([x, y]) => valley.rock(x, y) > 0.6)) continue;
      cutoff(i, j, 'shock');
      return true;
    }
    return false;
  }

  const hands = {
    name(a) {
      const x = a.x * MX, y = a.y * MY;
      let best = null, bd = 60 * 60;
      for (const q of unknown()) {
        const pts = q.p ?? [q.x, q.y];
        for (let k = 0; k < pts.length; k += 2) { const d = (pts[k] - x) ** 2 + (pts[k + 1] - y) ** 2; if (d < bd) { bd = d; best = q; } }
      }
      if (!best) return false;
      enter(best, 1);
      return true;
    },
    willow(a) {
      const cells = new Set();
      for (const [x, y] of line(a)) { const c = cellAt(x, y); if (c >= 0 && !upland[c] && dist[c] >= 7 && willow[c] < 3000 && wet[c] < 1500) cells.add(c); }
      if (!cells.size || !pay((price.willow() * cells.size) / 4)) return false;
      for (const c of cells) { willow[c] = M; farm[c] = 0; levee[c] >>= 1; }
      s.planted += cells.size;
      emit('willow', { x: a.x * MX, y: a.y * MY });
      return true;
    },
    cut(a) {
      const p = planCut(a.x * MX, a.y * MY, (a.x2 ?? a.x) * MX, (a.y2 ?? a.y) * MY);
      if (!p.ok || !pay(p.cost)) return false;
      s.toil += 1;
      return cutoff(p.i, p.j, 'spade');
    },
    ferry(a) {
      const x = a.x * MX, y = a.y * MY;
      s.adrift *= 0.9975;
    if (s.towns.length >= TOWNS || siteScore(x, y) === -1 || !pay(price.ferry())) return false;
      foundTown(x, y, 60, true);
      return true;
    },
    levee(a) {
      const pts = line(a).filter(([x, y]) => { const c = cellAt(x, y); return c >= 0 && !upland[c] && dist[c] >= 7 && levee[c] < 3000; });
      if (pts.length < 2 || !pay((price.levee() * pts.length) / 5)) return false;
      const last = s.dykes.at(-1), join = last && s.t - last.t < 20 && last.p.length < 200 && Math.hypot(last.p.at(-2) - pts[0][0], last.p.at(-1) - pts[0][1]) < 16;
      const d = join ? last : { t: s.t, p: [] };
      if (!join) { s.dykes.push(d); if (s.dykes.length > 40) s.dykes.shift(); }
      for (const [x, y] of pts) { const c = cellAt(x, y); levee[c] = M; farm[c] = 0; veg[c] >>= 2; d.p.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10); }
      emit('levee', { x: pts[0][0], y: pts[0][1] });
      return true;
    },
    grove(a) {
      const x = a.x * MX, y = a.y * MY, c = cellAt(x, y);
      if (c < 0 || upland[c] || veg[c] < 0.45 * M || s.groves.length >= 6 || s.groves.some((g) => Math.hypot(g.x - x, g.y - y) < 110) || !pay(price.grove())) return false;
      s.groves.push({ x: Math.round(x), y: Math.round(y), r: 6, t: s.t, name: `${townName(rng).replace(/ .*/, '')} Wood` });
      for (let q = 0; q < NC; q++) if (farm[q] && guarded(q % NX, (q / NX) | 0)) farm[q] = 0;
      emit('grove', { x, y });
      return true;
    },
    beaver(a) {
      const l = nearLake(a.x * MX, a.y * MY, 45);
      if (!l || l.beaver || l.fill > 0.75 || !pay(price.beaver())) return false;
      l.beaver = s.t; l.fill = Math.max(0, l.fill - 0.12); soak();
      emit('beavers', { x: l.x, y: l.y }); note(`A pair of beavers let go at ${l.name}.`);
      return true;
    },
    bridge(a) {
      const n = river.nearest(a.x * MX, a.y * MY);
      if (n.d > 34 || s.bridges.length >= 5) return false;
      const x = river.x[n.i], y = river.y[n.i];
      if (cellAt(x, y) < 0 || s.bridges.some((b) => Math.hypot(b.x - x, b.y - y) < 110) || !pay(price.bridge())) return false;
      const i = clamp(n.i, 1, river.n - 2);
      s.bridges.push({ x: Math.round(x), y: Math.round(y), a: Math.atan2(river.y[i + 1] - river.y[i - 1], river.x[i + 1] - river.x[i - 1]), t: s.t, dry: false });
      emit('bridge', { x, y }); note('A stone bridge. The river will have to go round.');
      return true;
    },
    sluice(a) {
      const l = nearLake(a.x * MX, a.y * MY, 45);
      if (!l || l.fill < 0.2 || !pay(price.sluice())) return false;
      l.fill = Math.max(0, l.fill - 0.6); l.sluiced = (l.sluiced ?? 0) + 1; s.toil += 0.5; soak();
      emit('sluice', { x: l.x, y: l.y }); note(`${l.name} is water again.`);
      return true;
    },
    divert(a) {
      const p = planLine(a.pts ?? [[a.x, a.y], [a.x2, a.y2]]);
      if (!p.ok || !pay(p.cost)) return false;
      s.toil += 1.5;
      newCourse(p.i, p.j, p.pts, 'diversion');
      return true;
    },
    engrave() {
      if (!s.want || !(s.want.done >= 1)) return false;
      const w = s.want;
      s.want = null; s.nextWant = s.t + 30;
      engrave(w);
      return true;
    },
    decline() {
      if (!s.want || s.t - s.want.t < 60) return false;
      s.want = null; s.nextWant = s.t + 45;
      return true;
    },
  };
  function planLine(raw) {
    if (!Array.isArray(raw) || raw.length < 2 || !raw.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return { ok: false, why: '' };
    let pts = raw.slice(0, 200).map(([x, y]) => [x * MX, y * MY]);
    const a = river.nearest(...pts[0]), b = river.nearest(...pts.at(-1));
    if (a.d > 40 || b.d > 40) return { ok: false, why: 'Begin and end on the river.' };
    if (a.i > b.i) pts = pts.reverse();
    const i = Math.min(a.i, b.i), j = Math.max(a.i, b.i);
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (i < 5 || j > river.n - 6 || j - i < 12) return { ok: false, why: 'The line must rejoin the river lower down.' };
    if (len < 60) return { ok: false, why: 'Longer.' };
    for (const [x, y] of pts) if (valley.rock(x, y) > 0.6 || x < 5 || x > MX - 5) return { ok: false, why: 'Rock.' };
    return { ok: true, i, j, pts: pts.slice(1, -1), len, cost: price.divert() * (0.4 + len / 700) };
  }

  const nextUnlock = () => UNLOCKS.find((u) => !has(u.id));
  const readied = { name: () => unknown().length > 0, engrave: () => !!s.want && s.want.done >= 1, decline: () => !!s.want && s.t - s.want.t >= 60 };
  const LABEL = { name: 'Letter a new feature', engrave: 'Engrave the plate', decline: 'Ask for another subject' };

  const api = {
    s, f, river, valley, wet, depth, scorch, W, price, planCut, planLine, yields: () => s.rate ?? rate, live, perch, bend, unknown, cellAt, siteScore,
    begin() { s.t = 0; survey(); stageOf(); s.rate = yields(); s.lakes.slice(-4).forEach((l) => { l.known = false; l.born = 0; }); s.towns.slice(-2).forEach((t) => { t.known = false; }); s.ink = s.earned = 0; for (const r of s.ribbons) r.t = Math.min(0, r.t); },
    tick() {
      s.t++;
      flow(); weather(); ground(); blaze(); tarn(); village(); settle();
      if (s.t > 0) { packets(); works(); walk(); office(); }
      if (s.t % STAGE === 0 && s.t - (s.ribbons.at(-1)?.t ?? -1e9) > 14) stageOf();
      for (const k in s.flow) s.flow[k] *= 1 - 1 / 300;
    },
    metrics: () => ({ sinuosity: live.sinuosity(), wander: s.wander, lakes: live.lakes(), wood: live.mean(veg), silt: live.mean(fert), souls: live.souls() + s.adrift, ridge: perch() }),
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const out = ['name', 'engrave', 'decline'].map((id) => ({ id, label: LABEL[id], cost: 0, ready: readied[id]() }));
      for (const u of UNLOCKS) if (price[u.id] && has(u.id)) { const c = price[u.id](); out.push({ id: u.id, label: u.label, cost: Math.round(c), ready: s.ink >= c }); }
      const n = nextUnlock();
      if (n) out.push({ id: `unlock:${n.id}`, label: n.label, cost: n.cost, ready: s.ink >= n.cost });
      return out;
    },
    act(id, a = {}) {
      a ??= {};
      if (typeof id === 'string' && id.startsWith('unlock:')) {
        const n = nextUnlock();
        if (!n || n.id !== id.slice(7) || !pay(n.cost)) return false;
        s.owned.push(n.id);
        emit('unlock', { id: n.id }); note(`Added to the legend: ${n.label.toLowerCase()}.`);
        return true;
      }
      if (!Object.hasOwn(hands, id) || (UNLOCKS.some((u) => u.id === id) && !has(id))) return false;
      if (!['engrave', 'decline'].includes(id) && !a.pts && !(Number.isFinite(a.x) && Number.isFinite(a.y))) return false;
      return !!hands[id](a);
    },
    shock(name) {
      if (name === 'deluge') { flood(10); flood(10); }
      if (name === 'fire') for (let c = 0; c < NC; c++) { if (!upland[c] && rng.chance(0.93)) veg[c] = (veg[c] * 0.08) | 0; willow[c] = 0; }
      if (name === 'fever') { for (const t of s.towns) t.pop *= 0.004; s.adrift *= 0.02; }
      if (name === 'straight') for (let g = 0; g < 40 && unloop(); g++);
    },
    progress: () => ({ score: s.earned, unlocks: s.owned.slice(), collection: s.plateNo + s.count.named }),
    inspect: (x, y, id) => inspect(api, x * MX, y * MY, id),
    save() {
      s.rng = rng.state();
      return JSON.stringify({ s: { ...s, ribbons: s.ribbons.map((r) => ({ ...r, p: bytes(new Uint8Array(r.p.buffer)) })) }, f: Object.fromEntries(FIELDS.map((k) => [k, bytes(pack(f[k]))])), river: river.dump() });
    },
  };

  // The loop a node belongs to: the pair of points round it with the most river for the least ground.
  function bend(i, reach = 100) {
    let best = null;
    for (let a = Math.max(1, i - reach); a < i - 4; a += 2) for (let b = i + 5; b < Math.min(river.n - 1, i + reach); b += 2) {
      if (b - a > reach) break;
      const d = Math.hypot(river.x[b] - river.x[a], river.y[b] - river.y[a]), q = ((b - a) * DS) / (d + W);
      if (!best || q > best.q) best = { a, b, d, q };
    }
    if (best) {
      const { a, b, d } = best;
      best.arc = (b - a) * DS;
      best.closing = Math.hypot(river.ox[b] - river.ox[a], river.oy[b] - river.oy[a]) - d;
    }
    return best;
  }

  soak();
  return api;
}

function heapOf(key) { // small binary heap of cell indices with stale entries allowed
  const h = [], k = [];
  return {
    size: () => h.length,
    push(c) { let i = h.length; const v = key[c]; h.push(c); k.push(v); while (i) { const p = (i - 1) >> 1; if (k[p] <= v) break; h[i] = h[p]; k[i] = k[p]; i = p; } h[i] = c; k[i] = v; },
    pop() {
      const top = h[0], c = h.pop(), v = k.pop(), n = h.length;
      if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && k[q + 1] < k[q]) q++; if (k[q] >= v) break; h[i] = h[q]; k[i] = k[q]; i = q; } h[i] = c; k[i] = v; }
      return top;
    },
  };
}

export const bots = { greedy: bot.greedy, griefer: bot.griefer };
