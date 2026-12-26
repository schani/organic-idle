// A honeybee colony on one comb. Every bee reacts to its own cell and the six around it.
import { makeRng } from '../../shared/rng.js';
import { FLORA, F, describe } from './flora.js';
import { LANDS, COLS, ROWS, W, R, N, EV, OD, PX, PY, SPAN_X, SPAN_Y } from './lands.js';
import { makeCurtain } from './curtain.js';
import { MAXB, YEAR, TPS, DT, EMPTY, BROOD, HONEY, POLLEN, WALL, WORKER, DRONE, QUEEN, ROBBER, NOBEE, IDLE, PATROL, FEED, CLEAN, BUILD, CAP, HEAT, FAN, STORE, EXIT, OUT, UNLOAD, POLLENIN, DANCE, FOLLOW, GUARD, EAT, RETINUE, SWARM, SHARE, FIGHT, GORGE, LAY, HANG, STAGE, CELLF, BEEF, enc, dec, pack, unpack, blank, clamp } from './state.js';
import { makeCountry, makeAlmanac, newPatch, meadow, fullness } from './country.js';
import { makeKin } from './kin.js';
import { makeCellar, JAR, TOOLS } from './cellar.js';
import { settleHollow, reviveHollow } from './hollow.js';

export * from './state.js';
export { JAR, TOOLS };
export { COLS, ROWS, W, R, N, PX, PY, SPAN_X, SPAN_Y };
export const { OPEN, NB, DOORC } = LANDS.home.geo;
// tuned with a random search over whole colony-years, then by hand
const TUNE = {
  load: 2.2, search: 7, nectar: 2, pollen: 1.8, polLoad: 1.8, burn: 0.5, wear: 0.0026, age: 0.0074, base: 0.00031, eo: 1.8, up: 130,
  down: 534, hungry: 21.1, feed: 0.202, digest: 0.00485, heat: 0.861, loss: 0.0076, egg: 3.6, lean: 0.26, cruel: 0.02, crowd: 0.035, apart: 1.4, roam: 15, belt: 0.06, keen: 0.2, beat: 60, snug: 0.45, shun: 1.6, hearth: 0.12, trip: 0.05, press: 0.0003, groom: 1.5, stray: 1.2, fert: 2.5, wary: 1,
};

const [RAND, WARM, TOBROOD, UP, DOOR, COOL, TOHONEY, TOPOLLEN, FROMBROOD] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const HY = Math.sqrt(3) / 2;
export function cellAt(x, y) {
  const px = x * SPAN_X, py = y * SPAN_Y;
  const r0 = Math.round((py - 0.577) / HY);
  let best = -1, bd = 1e9;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const q0 = Math.round(px - 0.5 - 0.5 * ((r + 1) & 1));
    for (let q = q0 - 1; q <= q0 + 1; q++) {
      const c = (r + 1) * W + q + 1;
      if (r < 0 || r >= ROWS || q < 0 || q >= COLS) continue;
      const d = (PX[c] - px) ** 2 + (PY[c] - py) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
  }
  return bd < 1 ? best : -1;
}

export const meta = {
  id: 'propolis', title: 'Propolis', tagline: 'Behind the glass of an observation hive',
  ticksPerSecond: TPS, warmup: 1440, botEvery: 5, offlineCap: 8 * 3600,
  // brood, pollen, nectar and mites are nothing for months each winter, and a queen is replaced: what counts is the mean of the last twelve
  vitals: {
    bees: { lo: 40, hi: 1150, desc: 'grown bees' },
    brood: { lo: 20, hi: 230, desc: 'cells of brood, mean of the last year' },
    honey: { lo: 60, hi: 1300, desc: 'cells of honey' },
    pollen: { lo: 2, hi: 250, desc: 'cells of pollen, mean of the last year' },
    warmth: { lo: 11, hi: 40, desc: '°C at the heart of the hive' },
    mites: { lo: 0.005, hi: 60, desc: 'mites per hundred bees, mean of the last year' },
    comb: { lo: 900, hi: 2356, desc: 'cells of comb' },
    nectar: { lo: 15, hi: 91, desc: 'how full the flowers stand, % over the last year; full means nobody comes' },
    temper: { lo: 0, hi: 100, desc: 'how roused the bees are; none is calm' },
    queen: { lo: 25, hi: 100, desc: 'vigour of the queen, mean of the last year; none counts as nothing' },
  },
  forces: {
    warmth: 'bees shiver when cold and fan when hot',
    dancing: 'returning foragers recruit others by dancing',
    exhaustion: 'flowers run dry when visited',
    mites: 'varroa breeds in capped brood',
    hygiene: 'workers pull infested brood; bees groom',
    swarming: 'a crowded hive divides',
    succession: 'workers raise a new queen when her scent fades',
    plasticity: 'bees change trade when too many already do it',
  },
  shocks: {
    bear: 'a third of the comb is torn out',
    spray: 'most foragers do not come home',
    frost: 'a hard frost in the wrong month: blossom dies, brood chills',
    regicide: 'the queen is killed',
  },
  worlds: {
    cliff: {
      title: 'Honey cliff', desc: 'Giant bees on one open comb under an overhang. No walls, so they are the wall: hornets come, and waves run over the bees to scare them.',
      vitals: {
        bees: { lo: 80, hi: 1200 }, brood: { lo: 20, hi: 330 }, honey: { lo: 60, hi: 1250 }, pollen: { lo: 15, hi: 240 }, warmth: { lo: 18, hi: 40 }, mites: { lo: 0.05, hi: 30 }, comb: { lo: 900, hi: 1840 }, nectar: { lo: 25, hi: 92 },
        shimmer: { lo: 150, hi: 14000, desc: 'bees flipping over in a minute' },
      },
    },
    hollow: {
      title: 'Hollow gum', desc: 'Stingless bees in a log. Brood is walled up over its food, beside cells just closed, so the comb turns as a spiral. Resin keeps the beetles out.',
      vitals: {
        bees: { lo: 120, hi: 900 }, brood: { lo: 15, hi: 620, desc: 'cells of brood' }, honey: { lo: 15, hi: 560 }, pollen: { lo: 25, hi: 500, desc: 'pollen in the pots, mean of the last year' }, warmth: { lo: 18, hi: 39 }, mites: { lo: 0.02, hi: 8, desc: 'beetles and fouled cells per hundred bees, mean of the last year' }, comb: { lo: 450, hi: 1650, desc: 'cells of brood and pots' }, nectar: { lo: 5, hi: 65 }, queen: { lo: 8, hi: 100 },
        resin: { lo: 30, hi: 270, desc: 'resin in the pots' },
      },
    },
  },
};

export const FIELD = 8;
const AFAR = ['smoke', 'paint', 'sheet', 'lift', 'trap', 'queen']; // tools that make sense without a door or a meadow of one's own
const PRICE = { smoke: 0, paint: 0, sheet: 1, lift: 0, block: 0, trap: 1, wrap: 2, queen: 4 };



// what the keeper carries from one ground to another
const LEDGER = ['purse', 'jars', 'jarCount', 'labels', 'owned', 'pot', 'queens', 'qcount', 'wild', 'paints', 'fields'];
export const ROAD = 20, ROAD_AT = 14;
export const GROUNDS = ['home', 'cliff', 'hollow'];

export function createSim(o = {}) { return shell(plant(o)); }
export function loadSim(str) { const o = JSON.parse(str); return o.now ? shell(revive(o.now), o.away) : shell(revive(o)); }
const plant = (o) => (o.world === 'hollow' ? settleHollow(o) : settle({ ...o, world: LANDS[o.world] ? o.world : 'home' }));

// One ground at a time is alive; the others wait as they were left.
function shell(now, away = {}) {
  let passed = [];
  function travel(o) {
    const to = o?.world, s = now.s;
    if (!GROUNDS.includes(to) || to === now.land) return false;
    if (!away[to]) { if (s.owned.length < ROAD_AT || s.purse < ROAD) return false; s.purse -= ROAD; }
    const w = Number.isInteger(o.line) && o.line >= 0 ? s.wild[o.line] : null, q = s.queens.find((e) => e.n === s.rn), from = now.land;
    const genes = { ...(w ? w.g : s.genes) }, line = w ? w.n : q?.n ?? 0, ledger = {};
    const left = now.pack();
    for (const k of LEDGER) { if (s[k] !== undefined) ledger[k] = structuredClone(s[k]); }
    left.s = { ...left.s }; for (const k of LEDGER) delete left.s[k];
    passed = passed.concat(now.drainEvents());
    if (away[to]) { now = revive({ ...away[to], s: { ...away[to].s, ...ledger } }); delete away[to]; }
    else { const at = now.season(), p = (at - 0.1 + 1) % 1; now = plant({ seed: s.seed + 101 * GROUNDS.indexOf(to), world: to, genes, line, ledger, ...(to === 'hollow' ? { at } : { prior: Math.round((p < 0.25 ? p + 1 : p) * YEAR) }) }); }
    away[from] = left; passed.push({ type: 'arrived', world: to, t: now.s.t, name: w?.name ?? q?.name });
    return true;
  }
  return {
    get s() { return now.s; }, get cells() { return now.cells; }, get bees() { return now.bees; }, get geo() { return now.geo; }, get land() { return now.land; },
    tick() { now.tick(); }, metrics: () => now.metrics(), census: () => now.census(), actions: () => now.actions(), progress: () => now.progress(), shock: (n) => now.shock(n),
    season: () => now.season(), year: () => now.year(), describePot: () => now.describePot(), visited: (w) => w === now.land || !!away[w],
    act: (id, o) => (id === 'travel' ? travel(o) : now.act(id, o)),
    drainEvents() { const e = passed.concat(now.drainEvents()); passed = []; return e; },
    save: () => JSON.stringify({ v: 2, now: now.pack(), away }),
  };
}

function settle({ seed = 1, ablate = [], prior = YEAR + 40, world = 'home', genes = null, line = 0, ledger = {} } = {}) {
  const cells = blank(CELLF, N), bees = blank(BEEF, MAXB);
  const s = {
    t: 0, k: 0, seed, ablate, world, sun: 0.2, air: 12, cloud: 0.3, rain: 0, warmYear: 0, serial: 1, hi: 0, alarm: 0, cross: 0, store: 1, rob: 0, lift: 0,
    patches: [], luck: FLORA.map(() => 1), income: 0, unplaced: 0,
    queen: -1, qegg: 0, qfood: 0.5, vigor: 1, mated: 1, qtimer: 0, genes: { fec: 1, swarm: 1, hyg: 1, thrift: 1, bold: 1, hue: 110 }, drones: 0,
    queens: [], qcount: 0, wild: [], purse: 0, pot: FLORA.map(() => 0), jars: [], jarCount: 0, labels: [], owned: [], raised: 0, lost: 0, stored: 0, cut: 0,
    wrap: 0, snap: 0, uproar: 0, weld: 0, block: 0, smoke: 0, flags: {}, lone: 0, ...ledger,
  };
  const g = wrap(s, cells, bees, makeRng(seed));
  g.found(genes, line);
  // The hive was stocked last spring; play starts when the willows open.
  for (let i = 0; i < prior * TPS; i++) g.sim.tick();
  g.open();
  return g.sim;
}
function revive(o) {
  for (const k of ['pot', 'luck']) if (o.s[k]) while (o.s[k].length < FLORA.length) o.s[k].push(k === 'luck' ? 1 : 0);
  if (o.s.world === 'hollow') return reviveHollow(o);
  const cells = unpack(CELLF, o.cells, N), bees = unpack(BEEF, o.bees, MAXB);
  if (o.cells.wt) cells.wt = dec(o.cells.wt, Float32Array, N);
  return wrap(o.s, cells, bees, makeRng(o.rng)).sim;
}

function wrap(s, cells, bees, rng) {
  const land = LANDS[s.world ?? 'home'], { OPEN, NB, DOORD, DOORC } = land.geo, K = { ...TUNE, ...land.k }, home = land === LANDS.home;
  const { wax, amt, age, food, T, sc, hs, ps, kind, flora, cap, caste, cmite, old, dirty, big } = cells, wt = cells.wt ??= new Float32Array(N).fill(-99);
  const { crop, load, fat, prot, dev, qmp, eo, wx, q, v, born, serial, c: at, pc: was, tm, wait, dir, st, kind: bk, lk, mite, hue, paint, patch } = bees;
  const off = (f) => s.ablate.includes(f);
  const noWarm = off('warmth'), noDance = off('dancing'), noDry = off('exhaustion'), noMites = off('mites'), noHyg = off('hygiene'), noSwarm = off('swarming'), noSucc = off('succession'), noPlast = off('plasticity');
  const rnd = rng.next;
  let events = [];
  const say = (type, o = {}) => { events.push({ type, t: s.t, ...o }); if (events.length > 400) events.shift(); };

  const { reign, crown, daughter } = makeKin({ s, rng }), { bottle, jarOf } = makeCellar({ s, say, reign }), country = makeCountry({ s, land, rng, say, bees, rich: K, sprayed });
  const almanac = makeAlmanac(s, ['brood', 'pollen', 'nectar', 'brim', 'mites', 'queen']);

  // scratch, rebuilt each tick
  const occ = new Uint8Array(N), who = new Int16Array(N), heat = new Float32Array(N), T2 = new Float32Array(N), sc2 = new Float32Array(N), smell = new Float32Array(N), room = new Float32Array(N), crowd = new Float32Array(N), leak = new Float64Array(20);
  const dancers = new Int16Array(64);
  let nDance = 0, free = 0;

  const season = () => (s.t / YEAR) % 1;
  const year = () => Math.floor(s.t / YEAR);

  // ───────── bees come and go
  function spawn(k, c) {
    for (let n = 0; n < MAXB; n++) {
      const i = free; free = (free + 1) % MAXB;
      if (bk[i] !== NOBEE) continue;
      bk[i] = k; at[i] = was[i] = c; st[i] = IDLE; tm[i] = 3 + rng.int(6); wait[i] = 0; dir[i] = rng.int(6);
      crop[i] = 0.5; load[i] = 0; fat[i] = 0.7; prot[i] = 0.2; dev[i] = 0; qmp[i] = 0.3; eo[i] = 0.1; wx[i] = 0; q[i] = 0; v[i] = rnd(); born[i] = s.t;
      serial[i] = s.serial++; lk[i] = 0; mite[i] = 0; paint[i] = 0; patch[i] = -1;
      hue[i] = clamp(Math.round(s.genes.hue + 26 * rng.gauss()), 0, 255);
      if (i >= s.hi) s.hi = i + 1;
      return i;
    }
    if (k === QUEEN) { bk[MAXB - 1] = NOBEE; free = MAXB - 1; return spawn(k, c); }
    return -1;
  }
  function die(i, how) {
    if (bk[i] === QUEEN) return queenGone(how);
    if (paint[i]) say('marked-end', { serial: serial[i], paint: paint[i], how, days: Math.round((s.t - born[i]) / 8), x: PX[at[i]] / SPAN_X, y: PY[at[i]] / SPAN_Y });
    if (mite[i] && st[i] !== OUT) {
      const j = who[NB[at[i] * 6 + rng.int(6)]];
      if (j >= 0 && j !== i && bk[j] < QUEEN && mite[j] < 3 && rnd() < 0.5) mite[j]++;
    }
    bk[i] = NOBEE; s.lost++;
  }
  // honey per bee below which they will not be robbed quietly; more as winter nears
  const guarded = () => 0.3 + land.guard(season());
  function queenGone(how) {
    if (s.queen < 0) return;
    const o = reign(); if (o && !o.end) { o.end = s.t; o.fate = how; }
    bk[s.queen] = NOBEE; s.queen = -1; s.lone = 0;
    say('queen-gone', { how, name: o?.name });
  }
  // ───────── movement
  function step(i, mode, noise) {
    const c = at[i], d = dir[i], r6 = c * 6, onComb = wax[c] > 0.3, ease = K.apart * clamp((T[c] - 14) / 8, 0, 1); // warm bees keep their distance, cold ones do not
    let best = -1e9, bd = d, bc = c;
    const turn = rnd() < 0.12 ? rng.int(6) : -1;
    for (let k = -1; k < 3; k++) {
      let e;
      if (k === 2) { if (turn < 0) break; e = turn; } else { e = d + k; if (e < 0) e += 6; else if (e > 5) e -= 6; }
      const n = NB[r6 + e];
      if (!OPEN[n]) continue;
      let p = rnd() * noise + (k === 0 ? 0.25 : 0);
      const o = occ[n];
      if (o > 0) p -= o > 1 ? 2.2 * (o - 1) : 0.35;
      p -= ease * (crowd[n] - crowd[c]);
      if (wax[n] <= 0.3) { if (onComb && mode !== DOOR && mode !== COOL) p -= 0.9; } else if (!onComb) p += 0.7;
      if (mode === WARM) { if (T[c] < 15) p += 0.7 * (crowd[n] - crowd[c]); p += 0.8 * (sc[n] - sc[c]) / (sc[c] + 0.004); p += (Math.min(T[n], 33) - Math.min(T[c], 33)) * 1.2; if (crop[i] < 0.6) p += (hs[n] - hs[c]) / (hs[c] + 0.00001); } // the cluster creeps onto its stores
      else if (mode === TOBROOD) p += 2.5 * (sc[n] - sc[c]) / (sc[c] + 0.004);
      else if (mode === UP) p += e === 1 || e === 2 ? 0.8 : e > 3 ? -0.8 : 0;
      else if (mode === DOOR) p += (DOORD[c] - DOORD[n]) * 1.1;
      else if (mode === TOHONEY) p += 3 * (hs[n] - hs[c]) / (hs[c] + 0.00001);
      else if (mode === TOPOLLEN) p += 3 * (ps[n] - ps[c]) / (ps[c] + 0.00001);
      else if (mode === FROMBROOD) p += 2 * (sc[c] - sc[n]) / (sc[c] + 0.004);
      else if (mode === COOL) p += (T[c] - T[n]) * 0.5;
      if (p > best) { best = p; bd = e; bc = n; }
    }
    if (best === -1e9) { dir[i] = rng.int(6); return; }
    // hemmed in, unless the crush behind is worse
    if (best < -1.2 - 2.2 * Math.max(0, occ[c] - 3)) { dir[i] = (d + 1 + rng.int(5)) % 6; return; }
    dir[i] = bd; at[i] = bc; occ[bc]++; who[bc] = i;
    if (occ[c]) occ[c]--;
  }

  // workers make way for a queen who is leaving
  function stride(i) {
    const c = at[i]; let to = dir[i], bd = 1e9;
    for (let k = 0; k < 6; k++) { const n = NB[c * 6 + k], d = OPEN[n] ? DOORD[n] + 0.4 * rnd() : 1e9; if (d < bd) { bd = d; to = k; } }
    dir[i] = to; at[i] = NB[c * 6 + to];
  }

  const has = (i) => bk[i] !== NOBEE;
  const flyable = () => s.air > 9.5 && s.rain < 0.35;
  const busy = (i, state, ticks) => { st[i] = state; tm[i] = ticks; return true; };

  // ───────── what a worker does about the cell under it
  function look(i, c) {
    const k = kind[c], t = T[c], young = dev[i] < 0.6;
    if (k === BROOD && food[c] < 0.75 && prot[i] > 0.08 && dev[i] < 1.1 && age[c] >= STAGE[caste[c]][0] && age[c] < STAGE[caste[c]][1]) {
      const need = 1 - food[c], th = caste[c] === 2 ? 0.05 : young ? 0.25 : 0.6;
      if (rnd() < (need * need) / (need * need + th * th)) return busy(i, FEED, 3);
    }
    if (!noWarm) {
      if (t > 36.2 && rnd() < 0.35) return busy(i, FAN, 8 + rng.int(10));
      const near = sc[c] > 0.12 || (qmp[i] > (s.full ? 0.2 * s.vigor ** 2 : 0.45) && crop[i] > 0.35 && s.air > 7); // a queen who cannot lay for cold is warmed by all who smell her
      const want = near ? 34.2 : 13;
      if (t < want && crop[i] > 0.12) {
        const u = (want - t) / 5;
        if (rnd() < u * u / (u * u + 0.12 + 0.3 * v[i] + (dev[i] >= 1 && flyable() ? (near ? 0.8 : 3) : 0))) return busy(i, HEAT, 6 + rng.int(10));
      }
    }
    if (k === BROOD) {
      const ca = caste[c], S = STAGE[ca], a = age[c];
      if (a >= S[0] && a < S[1]) {
        if (ca < 2 && fat[i] < 0.28 && prot[i] < 0.08 && a < S[0] + 18 && rnd() < 0.12) { eatBrood(i, c); return true; }
      } else if (a < S[0]) {
        if (ca < 2 && fat[i] < 0.24 && prot[i] < 0.06 && rnd() < 0.05) { eatBrood(i, c); return true; }
      } else if (cmite[c] && !noHyg && rnd() < 0.0016 * K.groom * s.genes.hyg * cmite[c]) {
        clear(c, 1); if (rnd() < 0.5 && mite[i] < 3) mite[i]++;
        s.pulled = (s.pulled ?? 0) + 1;
        return busy(i, CLEAN, 5);
      }
    } else if (k === HONEY) {
      // a queen with eggs and nowhere to put them has honey carried off, closed or not
      if (s.full && s.queen >= 0 && qmp[i] > 0.4 && t > 31 && load[i] === 0 && rnd() < 0.15) {
        const m = Math.min(K.load, amt[c]); amt[c] -= m; cap[c] = 0; load[i] = m; lk[i] = flora[c]; wait[i] = 0; if (amt[c] < 0.01) clear(c, 0);
        return busy(i, STORE, 60);
      }
      if (crop[i] < 0.6 && (!cap[c] || crop[i] < 0.3)) return busy(i, EAT, 3);
      if (!cap[c]) {
        if (amt[c] > 0.9 && age[c] > 1 && wx[i] > 0.05) return busy(i, CAP, 4);
        // honey in the way of the nest is carried out of it
        if (sc[c] > 0.1 && t > 26 && load[i] === 0 && dev[i] < 1 && rnd() < 0.12) {
          const m = Math.min(K.load, amt[c]); amt[c] -= m; load[i] = m; lk[i] = flora[c]; wait[i] = 0;
          if (amt[c] < 0.01) clear(c, 0);
          return busy(i, STORE, 60);
        }
      }
    } else if (k === POLLEN) {
      if (prot[i] < 0.5 && t > 23 && dev[i] < 1) return busy(i, EAT, 4);
    } else {
      if (wax[c] >= 1) { if (dirty[c] && dev[i] < 0.8 && rnd() < 0.5) return busy(i, CLEAN, 3); }
      else if (wx[i] > 0.05 && t > 17 && rnd() < 0.7 && front(c)) return busy(i, BUILD, 4);
    }
    return false;
  }
  // a bee with wax to sweat hangs from the edge of the comb, or from a bee who hangs there
  function hang(i, c) {
    const gap = (n) => OPEN[n] && wax[n] < 0.3 && !occ[n];
    let to = -1;
    if (wax[c] < 0.3) { for (let k = 1; k < 3; k++) { const n = NB[c * 6 + k], j = who[n]; if (wax[n] > 0.5 || (j >= 0 && st[j] === HANG)) to = c; } }
    if (to < 0) for (let k = 4; k < 6; k++) { const n = NB[c * 6 + k]; if (gap(n)) { to = n; dir[i] = k; break; } }
    if (to < 0) return false;
    if (to !== c) { if (occ[c]) occ[c]--; at[i] = to; occ[to]++; who[to] = i; }
    st[i] = HANG; tm[i] = 50 + rng.int(90); return true;
  }
  function front(c) {
    if (wax[c] > 0.02) return true;
    let n = 0;
    for (let k = 0; k < 6; k++) if (wax[NB[c * 6 + k]] > 0.75) n++;
    return n > 1 || (n > 0 && rnd() < 0.08);
  }
  function clear(c, isDirty) { kind[c] = EMPTY; amt[c] = age[c] = food[c] = 0; cap[c] = caste[c] = cmite[c] = 0; dirty[c] = isDirty; }
  function eatBrood(i, c) {
    prot[i] = Math.min(1, prot[i] + 0.35); fat[i] += 0.05; crop[i] = Math.min(1, crop[i] + 0.1);
    clear(c, 1); s.eaten = (s.eaten ?? 0) + 1; busy(i, EAT, 3);
  }

  function put(i, c, isPollen) {
    const m = Math.min(load[i], 1 - amt[c]);
    if (kind[c] === EMPTY) { kind[c] = isPollen ? POLLEN : HONEY; flora[c] = lk[i]; amt[c] = 0; age[c] = 0; cap[c] = 0; }
    else if (rnd() < m / (amt[c] + m)) flora[c] = lk[i];
    amt[c] += m; load[i] -= m; age[c] *= 1 - m;
    if (!isPollen) { s.stored += m; s.unplaced *= 0.97; }
    if (load[i] < 0.005) load[i] = 0;
  }

  function goOut(i, c) { wx[i] = wantsPollen(i, c) ? -1 : 0; st[i] = EXIT; tm[i] = 60; }
  function tripTicks(p) { return Math.round((5 + 11 * p.d + 2 * rnd()) * TPS); }

  const MARCH = -2; // in place of a patch: walking in with a new swarm
  function leaveHive(i) {
    st[i] = OUT; crop[i] -= 0.05; wait[i] = 0;
    if (bk[i] === DRONE) { tm[i] = (15 + rng.int(25)) * TPS; patch[i] = -1; return; }
    const p = patch[i] >= 0 ? s.patches[patch[i]] : null;
    tm[i] = p ? tripTicks(p) : (12 + rng.int(16)) * TPS;
    q[i] = tm[i];
  }
  function comeHome(i) {
    at[i] = was[i] = DOORC; dir[i] = 1 + rng.int(2);
    if (patch[i] === MARCH) { patch[i] = -1; st[i] = PATROL; tm[i] = 40; return; }
    crop[i] -= 0.02 * q[i] * DT * 0.9;
    const wet = flyable() ? 0 : 0.03;
    if (bk[i] === DRONE) { if (rnd() < 0.12) { bk[i] = NOBEE; s.lost++; return; } st[i] = PATROL; tm[i] = 30; crop[i] = Math.max(0.05, crop[i]); return; }
    if (rnd() < K.cruel + wet + 0.05 * (1 - fat[i]) + 0.05 * mite[i]) return die(i, 'did not come home');
    fat[i] = Math.max(0, fat[i] - K.trip); crop[i] = Math.max(0.05, crop[i]);
    st[i] = PATROL; tm[i] = 20;
    let k = patch[i];
    if (k < 0) {
      // a scout finds what is large, near and open
      let sum = 0; const P = s.patches;
      for (const p of P) sum += p.open * p.size * (1.2 - p.d);
      if (sum > 0 && rnd() < sum / (sum + 4)) { let r = rnd() * sum; for (k = 0; k < P.length - 1; k++) { r -= P[k].open * P[k].size * (1.2 - P[k].d); if (r <= 0) break; } }
      if (k < 0) return;
      patch[i] = k;
    }
    const p = s.patches[k];
    if (!p) { patch[i] = -1; return; }
    const pollen = wx[i] < 0; // the trip's errand is kept in the sign of an unused wax gland
    const stock = pollen ? p.p : p.s, got = (pollen ? K.polLoad : K.load) * stock / (stock + K.search);
    if (got < 0.02) { patch[i] = -1; q[i] = 0; return; }
    if (!noDry) { if (pollen) p.p -= got; else p.s -= got; }
    p.v += got;
    load[i] = got; lk[i] = p.sp; if (!pollen) { const m = Math.min(0.06, 0.1 * Math.max(0, 0.7 - crop[i])); load[i] -= m; crop[i] += m * 10; }
    if (pollen && !noDry) p.p = Math.max(0, p.p);
    q[i] = got / (pollen ? K.polLoad : K.load) - 0.012 * q[i] * DT;
    s.income += got;
    st[i] = pollen ? POLLENIN : UNLOAD; tm[i] = pollen ? 90 : 34; wait[i] = 0;
  }

  // after the load is off: dance, go again, or give the patch up
  function decide(i) {
    const eager = q[i] - 0.012 * wait[i];
    if (eager > 0.14 && rnd() >= 2 * s.lift) dev[i] = Math.max(dev[i], 1.12);
    if (eager < 0.14 && rnd() < 0.4) { patch[i] = -1; st[i] = PATROL; tm[i] = 14; return; }
    if (eager > K.keen && rnd() < 0.3 + eager) { st[i] = DANCE; tm[i] = 14 + Math.round(K.beat * (eager - K.keen)); } else goOut(i, at[i]);
  }

  function worker(i) {
    const c = at[i];
    switch (st[i]) {
      case IDLE: if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 6 + rng.int(16); } return;
      case PATROL: {
        if (look(i, c)) return;
        if (--tm[i] <= 0) { st[i] = IDLE; tm[i] = 2 + rng.int(T[c] < 24 ? 14 : 7); return; }
        const t = T[c], d = dev[i];
        if (crop[i] < 0.3) return step(i, t < 9 ? WARM : TOHONEY, 1.1);
        if (t < K.roam && !(d > 1 && flyable())) return step(i, WARM, 0.8);
        if (d >= 1) {
          if (DOORD[c] > 15) return step(i, DOOR, 1);
          if (flyable() && crop[i] > 0.3 && fat[i] > 0.02) {
            if (patch[i] >= 0) return goOut(i, c);
            else if (nDance && rnd() < 0.4 && !noDance) {
              const j = dancers[rng.int(nDance)], e = Math.hypot(PX[at[j]] - PX[c], PY[at[j]] - PY[c]);
              if (e < 9) { q[i] = j; st[i] = FOLLOW; tm[i] = 5 + rng.int(5); return; }
            } else if (rnd() < (v[i] > 0.75 ? 0.05 : 0.004)) { wx[i] = 0; st[i] = EXIT; tm[i] = 60; } // one in four is a scout; the rest wait to be told
          }
          return step(i, RAND, 1);
        }
        if (d < 0.8 + s.lift / 2 && prot[i] < 0.15 && rnd() < 0.7) return step(i, TOPOLLEN, 1);
        if (d < 0.6 + s.lift || qmp[i] < 0.12) return step(i, sc[c] < 0.01 ? WARM : sc[c] > 0.25 || crowd[c] > 2.2 ? RAND : TOBROOD, 1);
        if (wx[i] > 0.03 && t > 15 && hang(i, c)) return;
        if (wx[i] > 0.15) return step(i, COOL, 1.2);
        if (t < K.roam + 4 && rnd() < 0.5) return step(i, WARM, 1);
        if (d > 0.8 && DOORD[c] < 6 && st[i] === PATROL && rnd() < 0.02 + 0.3 * s.alarm) { st[i] = GUARD; tm[i] = 50 + rng.int(60); return; }
        return step(i, DOORD[c] > 12 ? DOOR : RAND, 1);
      }
      case FEED:
        if (--tm[i] > 0) return;
        st[i] = PATROL; tm[i] = 8 + rng.int(10);
        if (kind[c] === BROOD && food[c] < 1) {
          const g = Math.min(1 - food[c], 0.6); food[c] += g;
          prot[i] = Math.max(0, prot[i] - g * K.feed * (caste[c] === 1 ? 1.4 : 1)); crop[i] = Math.max(0, crop[i] - g * 0.18); fat[i] = Math.max(0, fat[i] - g * 0.02);
        }
        return;
      case CLEAN: if (--tm[i] > 0) return; if (kind[c] === EMPTY) dirty[c] = 0; st[i] = PATROL; tm[i] = 8 + rng.int(10); return;
      case BUILD:
        if (--tm[i] > 0) return;
        if (wax[c] < 1 && kind[c] === EMPTY) { const m = Math.min(wx[i], 0.3, 1 - wax[c]); wax[c] += m; wx[i] -= m; if (wax[c] > 0.97) { wax[c] = 1; old[c] = 0; dirty[c] = 0; } }
        st[i] = PATROL; tm[i] = 6 + rng.int(8); return;
      case CAP: if (--tm[i] > 0) return; if (kind[c] === HONEY && amt[c] > 0.85) { cap[c] = 1; wx[i] -= 0.05; } st[i] = PATROL; tm[i] = 8 + rng.int(10); return;
      case HEAT: if (--tm[i] <= 0 || (crop[i] < 0.05 && fat[i] < 0.3) || T[c] > 35) { st[i] = PATROL; tm[i] = 1 + rng.int(3); } return;
      case FAN: if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 6; } return;
      case EAT: {
        if (--tm[i] > 0) return;
        if (kind[c] === HONEY) { const m = Math.min(amt[c], 0.1 * (1 - crop[i])); crop[i] += m * 10; amt[c] -= m; cap[c] = 0; if (amt[c] < 0.01) clear(c, 0); }
        else if (kind[c] === POLLEN) { const m = Math.min(amt[c], 0.09 * (1 - prot[i])); prot[i] += m * 11; amt[c] -= m; if (amt[c] < 0.01) clear(c, 0); }
        st[i] = PATROL; tm[i] = 8 + rng.int(12); return;
      }
      case STORE: {
        if (s.full && s.queen >= 0 && T[c] > 28 && wait[i] < 40) ; // not here
        else if (kind[c] === EMPTY) { if (wax[c] > 0.55 && !dirty[c] && (!big[c] || wait[i] > 14) && rnd() < Math.min(0.4, 0.0006 * wait[i] * wait[i]) * (sc[c] < 0.02 ? 1 : 0.06) * (hs[c] > 0.25 ? 1 : 0.12)) put(i, c, false); }
        else if (kind[c] === HONEY && !cap[c] && amt[c] < 0.97 && rnd() < 0.7) put(i, c, false);
        if (load[i] === 0) { st[i] = IDLE; tm[i] = 2 + rng.int(4); return; }
        wait[i]++;
        if (wait[i] > 30 && wx[i] >= 0 && wx[i] < 1) wx[i] += 0.03, load[i] = Math.max(0, load[i] - 0.009);
        if (--tm[i] <= 0) { crop[i] = 1; load[i] = 0; s.unplaced += 0.02; st[i] = PATROL; tm[i] = 12; return; }
        if (wait[i] === 40) dir[i] = rng.int(6);
        return step(i, wait[i] > 45 && wait[i] < 70 ? COOL : UP, 1.5);
      }
      case EXIT:
        if (!flyable() || crop[i] < 0.2 || --tm[i] <= 0) { st[i] = PATROL; tm[i] = 10; return; }
        if (DOORD[c] < 1.3) { if (s.block && rnd() < 0.55) return; return leaveHive(i); }
        return step(i, DOOR, 0.7);
      case UNLOAD: {
        wait[i]++;
        for (let k = 0, o = rng.int(6); k < 6; k++) {
          const j = who[NB[c * 6 + (k + o) % 6]];
          if (j < 0 || j === i || bk[j] !== WORKER || load[j] > 0 || dev[j] >= 1 || wx[j] < 0) continue;
          if (st[j] !== IDLE && st[j] !== PATROL) continue;
          load[j] = load[i]; lk[j] = lk[i]; load[i] = 0; st[j] = STORE; tm[j] = 90; wait[j] = 0; dir[j] = 1 + rng.int(2);
          return decide(i);
        }
        if (--tm[i] <= 0) { st[i] = STORE; tm[i] = 80; wait[i] = 0; return; }
        return step(i, wait[i] < 14 ? UP : RAND, 1);
      }
      case POLLENIN: {
        wait[i]++;
        // she empties her baskets where she smells brood but stands on none
        const near = wait[i] > 3 + 24 * v[i] ? sc[c] : 0; // some stop at the near side of the nest, some walk right over it
        if (kind[c] === POLLEN && amt[c] < 0.9 && rnd() < (near > 0.06 ? 0.25 : 0.01)) put(i, c, true);
        else if (kind[c] === EMPTY && wax[c] >= 1 && !dirty[c] && rnd() < (near > 0.35 ? 0.01 : near > 0.07 ? K.belt : 0.001)) put(i, c, true);
        if (load[i] === 0) return decide(i);
        if (--tm[i] <= 0) { load[i] = 0; q[i] = 0; patch[i] = -1; st[i] = PATROL; tm[i] = 10; return; }
        return step(i, near < 0.002 ? (sc[c] > 0.01 || DOORD[c] < 16 ? UP : TOBROOD) : near < 0.08 ? TOBROOD : near > 0.35 ? FROMBROOD : RAND, 1);
      }
      case DANCE: if (--tm[i] <= 0) goOut(i, c); return;
      case FOLLOW: {
        const j = q[i];
        if (st[j] !== DANCE || !has(j)) { st[i] = PATROL; tm[i] = 10; return; }
        const e = Math.hypot(PX[at[j]] - PX[c], PY[at[j]] - PY[c]);
        if (e > 1.8) {
          let bd = 0, be = 1e9;
          for (let k = 0; k < 6; k++) { const n = NB[c * 6 + k]; if (!OPEN[n]) continue; const f = Math.hypot(PX[at[j]] - PX[n], PY[at[j]] - PY[n]) + occ[n] * 0.8; if (f < be) { be = f; bd = k; } }
          dir[i] = bd; at[i] = NB[c * 6 + bd];
        }
        if (--tm[i] <= 0) { patch[i] = patch[j]; goOut(i, c); }
        return;
      }
      case GUARD:
        if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 12; return; }
        if (DOORD[c] > 4) step(i, DOOR, 0.6); else if (rnd() < 0.25) step(i, RAND, 1);
        return;
      case RETINUE: if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 14; dir[i] = rng.int(6); step(i, RAND, 3); } return;
      case HANG: if (--tm[i] <= 0 || T[c] < 12) { st[i] = PATROL; tm[i] = 20; dir[i] = 1 + rng.int(2); } return;
      case SHARE: if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 8; } return;
      case FIGHT: if (--tm[i] <= 0) { st[i] = GUARD; tm[i] = 40; } return;
      case GORGE: if (--tm[i] <= 0) { st[i] = PATROL; tm[i] = 20; } return;
      case SWARM:
        if (DOORD[c] < 1.6) { bk[i] = NOBEE; s.swarmGone = (s.swarmGone ?? 0) + 1; s.swarmMites = (s.swarmMites ?? 0) + mite[i]; return; }
        if (tm[i]-- > 0 && tm[i] > 200) return step(i, RAND, 2);
        if (tm[i] < 0) { st[i] = PATROL; tm[i] = 10; return; }
        step(i, DOOR, 0.8); if (occ[at[i]] > 0 && rnd() < 0.5) step(i, DOOR, 0.8);
        return;
    }
  }

  const wantsPollen = (i, c) => {
    // hungry brood nearby and thin nurses send her for pollen
    const j = who[NB[c * 6 + rng.int(6)]];
    const lean = j >= 0 && bk[j] === WORKER ? 1 - prot[j] : 0.6;
    const p = s.patches[patch[i]];
    if (!p || p.p < 0.4) return false;
    if (p.s < 0.4) return true;
    return rnd() < clamp(0.06 + 1.1 * (lean - K.lean) + 0.5 * sc[c], 0.03, 0.85);
  };

  // every fourth tick: body, contact, ageing
  function body(i) {
    const c = at[i], dt = 4 * DT, S = st[i], k = bk[i], out = S === OUT;
    const burn = S === HEAT ? 0.017 : S === FAN ? 0.013 : S === IDLE ? 0.0028 : 0.004;
    const used = burn * dt * (k === DRONE ? 1.7 : 1) * K.burn * (0.75 + 0.25 * s.genes.thrift);
    crop[i] -= used;
    if (crop[i] <= 0) { crop[i] = 0; fat[i] -= 2.2 * used; if (fat[i] <= 0) return die(i, 'starved'); } // an empty bee lives off her own fat
    if (out) return;
    if (T[c] < 6.5 && rnd() < (k === QUEEN ? 0.004 : 0.02) * dt) return die(i, 'chilled');
    if (k === QUEEN) return;
    if (k === WORKER) {
      const d = dt * K.digest;
      if (prot[i] > d) { prot[i] -= d; if (fat[i] < 1) fat[i] += d * 0.55; }
      // no pollen: the first brood of spring is fed from the nurses' own bodies
      if (prot[i] < 0.15 && fat[i] > 0.4 && sc[c] > 0.1 && dev[i] < 1) { fat[i] -= 0.02; prot[i] += 0.05; }
      const w = 1 - fat[i];
      if (sc[c] > 0.1) fat[i] = Math.max(0, fat[i] - K.wear * dt); // rearing brood is what ages a bee
      const h = K.base + K.age * w * w + 0.0012 * mite[i] + (s.air > 11 ? K.press * Math.max(0, crowd[c] - 0.8) : 0); // sickness runs through a packed hive
      if (rnd() < h * dt) return die(i, 'of old age');
      const gap = wax[c] < 0.3; // bees hanging in a gap sweat wax
      if (crop[i] > (gap ? 0.5 : 0.65) && wx[i] >= 0 && wx[i] < (gap ? 0.5 : 0.12) && dev[i] > 0.3 && dev[i] < 1 && T[c] > (gap ? 18 : 25)) { wx[i] += gap ? 0.1 : 0.035; crop[i] -= 0.05; }
    } else if (k === DRONE && rnd() < 0.0016 * dt) return die(i, 'of old age');
    qmp[i] *= 0.92;
    // contact with one neighbour: food, queen scent, and the company she keeps
    const n = NB[c * 6 + rng.int(6)], j = who[n];
    if (j >= 0 && j !== i && has(j) && st[j] !== OUT && bk[j] !== ROBBER) {
      if (bk[j] !== QUEEN) {
        const m = (qmp[i] + qmp[j]) / 2; qmp[i] = qmp[j] = m; const o = (eo[i] + eo[j]) / 2; eo[i] = eo[j] = o;
        if (Math.abs(crop[i] - crop[j]) > 0.25) {
          const e = (crop[i] + crop[j]) / 2; crop[i] = crop[j] = e;
          if (S === IDLE && st[j] === IDLE) { st[i] = st[j] = SHARE; tm[i] = tm[j] = 5; for (let e2 = 0; e2 < 6; e2++) if (NB[c * 6 + e2] === n) { dir[i] = e2; dir[j] = (e2 + 3) % 6; } }
        }
        if (k === WORKER && st[j] === DANCE && dev[i] > 0.4) dev[i] += 0.06;
        if (k === WORKER && bk[j] === DRONE && crop[i] < 0.5 && home && season() > 0.42 && rnd() < 0.05) { st[j] = EXIT; tm[j] = -1; s.evict = (s.evict ?? 0) + 1; }
        if (mite[i] && mite[j] === 0 && rnd() < 0.08) { mite[i]--; mite[j]++; }
      }
    }
    if (k === WORKER) {
      // foragers carry a scent that keeps the young at home; an idle forager loses her edge and turns nurse again
      if (dev[i] >= 1) eo[i] = 1; else eo[i] *= 0.95;
      const grow = noPlast ? dt / 400 : s.air < 7 ? (dev[i] > 0.85 ? -0.0025 * dt : 0) : dev[i] >= 1 ? -dt / K.down * (1 + 6 * s.lift) : (dt / K.up) * (1 - eo[i] / K.eo) * (1 - 0.5 * Math.min(1, 3 * sc[c])) + (crop[i] < 0.35 ? 0.01 : prot[i] < 0.08 ? 0.003 : 0); // hunger sends bees out young
      dev[i] = clamp(dev[i] + grow * (0.7 + 0.6 * v[i]), 0, 1.3);
      // a mite smells a larva about to be capped, and likes drones best
      if (mite[i] && !noMites) {
        const e = rng.int(7), n = e < 6 ? NB[c * 6 + e] : c;
        if (kind[n] === BROOD && caste[n] < 2 && cmite[n] < 5 && age[n] < STAGE[caste[n]][1] && age[n] > STAGE[caste[n]][1] - 26 && rnd() < (caste[n] === 1 ? 1 : 0.6)) { mite[i]--; cmite[n]++; }
      }
      if (mite[i] && sc[c] < 0.02 && rnd() < 0.0007 * dt) mite[i]--; // no brood to breed in: she drops off
      if (mite[i] && !noHyg && rnd() < 0.0013 * K.groom * dt * s.genes.hyg * mite[i] * mite[i]) mite[i]--;
      if (!noSucc && qmp[i] < K.crowd * (0.5 + 0.5 * s.genes.swarm) && kind[c] === BROOD && caste[c] === 0 && age[c] < 46 && T[c] > 30 && rnd() < 0.02) queenCell(c, i);
    }
  }

  // a queen good enough to keep; late in summer they ask whether she will last the winter
  const sound = () => s.vigor > (season() > 0.3 && season() < 0.6 ? 0.66 : 0.4);
  function royals() { let n = 0; for (let c = 0; c < N; c++) if (kind[c] === BROOD && caste[c] === 2) n++; return n; }
  function queenCell(c, i) {
    if (royals() >= 5) return;
    const strong = s.queen >= 0 && sound();
    if (strong && (noSwarm || s.t - reign().born < 0.3 * YEAR || !land.swarms(season()) || prot[i] < 0.2)) return; // nobody swarms on an empty stomach
    if (!strong && s.queen >= 0 && (s.air < 9 || !land.mates(season()))) return; // too cold for a young queen to mate
    caste[c] = 2; food[c] = 1; age[c] = Math.min(age[c], 30);
    s.royal = (s.royal ?? 0) + 1;
    if (!s.flags.cells) { s.flags.cells = 1; say('queen-cells', { why: strong ? 'crowded' : s.queen >= 0 ? 'failing' : 'queenless', x: PX[c] / SPAN_X, y: PY[c] / SPAN_Y }); }
  }

  function swarmOff() {
    let n = 0, go = 0;
    for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && st[i] !== OUT) n++;
    for (let i = 0; i < s.hi; i++) {
      if (bk[i] !== WORKER || st[i] === OUT || rnd() > 0.56) continue;
      st[i] = SWARM; tm[i] = 200 + rng.int(24); load[i] = 0; crop[i] = 1; wx[i] = 0; go++;
    }
    const o = reign(); o.swarms++;
    s.wild.push({ name: o.name, n: o.n, g: { ...s.genes }, t: s.t, land: s.world }); if (s.wild.length > 6) s.wild.shift();
    st[s.queen] = SWARM; tm[s.queen] = 200 + 16; s.swarmGone = 0;
    say('swarm', { bees: go, name: o.name });
  }

  function queen(i) {
    const c = at[i];
    if (st[i] === OUT) {
      if (--tm[i] > 0) return;
      at[i] = was[i] = DOORC;
      if (rnd() < 0.02) return queenGone('lost on her mating flight');
      s.mated = 1; st[i] = PATROL; say('mated', { name: reign().name });
      for (let k = 0; k < N; k++) if (kind[k] === BROOD && caste[k] === 2) clear(k, 1);
      return;
    }
    if (st[i] === SWARM) {
      if (--tm[i] > 200) return;
      if (DOORD[c] < 1.6 || tm[i] < 100) { const o = reign(); o.end = s.t; o.fate = 'left with a swarm'; bk[i] = NOBEE; s.queen = -1; s.lone = 0; return; }
      return stride(i);
    }
    // whoever she passes turns to her, licks up her scent and feeds her
    const p0 = season(), daylight = land.light(p0); // nurses stop feeding her as the nights draw in
    const fed = daylight * clamp((s.store - 0.05 - land.keep(p0)) / 0.2, 0, 1) ** 2; // empty cells, fewer eggs, above all toward winter
    for (let k = 0; k < 6; k++) {
      const j = who[NB[c * 6 + k]];
      if (j < 0 || bk[j] !== WORKER || !has(j)) continue;
      qmp[j] = s.vigor * Math.min(1, s.vigor / 0.6) * (s.mated ? 1 : 0.55); // a failing queen smells of it
      if (dev[j] < 1 && s.qfood < 1 && crop[j] > 0.3 && rnd() < fed) {
        if (prot[j] > 0.2) { prot[j] -= 0.05; s.qfood += 0.075; }
        else if (fat[j] > 0.45 && (p0 < 0.2 || p0 > 0.94)) { fat[j] -= 0.03; s.qfood += 0.05; } // the first eggs of spring come out of the winter bees' own fat
      }
      if (dev[j] >= 1) continue;
      if (crop[i] < 0.8 && crop[j] > 0.2) { crop[i] += 0.03; crop[j] -= 0.03; }
      if ((st[j] === IDLE || st[j] === PATROL) && rnd() < 0.35) { st[j] = RETINUE; tm[j] = 5 + rng.int(8); dir[j] = (k + 3) % 6; }
    }
    if (!s.mated) {
      s.qtimer += DT;
      if (s.qtimer > 24 && flyable()) { if (st[i] !== EXIT) s.cradle = c; st[i] = EXIT; if (DOORD[c] < 1.3) { st[i] = OUT; tm[i] = (14 + rng.int(10)) * TPS; } else stride(i); return; }
      return step(i, T[c] < 25 ? WARM : RAND, 1.5);
    }
    const age_ = (s.t - reign().born) / YEAR;
    s.vigor = clamp(1.15 - 0.16 * Math.exp(age_ * 0.75) * (2 - clamp(s.genes.fec, 0.6, 1.4)), 0, 1);
    if (s.vigor < 0.07 || (age_ > 2.2 && rnd() < 0.00003 * (age_ - 2))) return queenGone('died of age');
    s.qegg = Math.min(2, s.qegg + DT * K.egg * s.genes.fec * (0.1 + 0.9 * s.vigor) * s.qfood);
    s.qfood = Math.max(0, s.qfood - 0.006 * DT);
    if (T[c] < 24 && s.qfood < 0.05) return step(i, WARM, 0.5); // she keeps to the middle of the winter cluster
    if (!lay(i, c)) lay(i, wander(i, c));
    if (s.qegg > 1) lay(i, wander(i, at[i]));
    s.full = s.qegg > 1.8 && daylight > 0.3 ? 1 : 0; // eggs and nowhere to put them
  }
  function lay(i, c) {
    const t = T[c];
    if (kind[c] === EMPTY && wax[c] >= 1 && !dirty[c] && t > 31 && t < 36.8 && s.qegg >= 1) {
      const drone = big[c] ? season() < 0.5 && s.air > 9 : t < 33.2 && land.drones(season()) && s.air > 10 && prot[i] >= 0 && rnd() < 0.22;
      kind[c] = BROOD; caste[c] = drone ? 1 : 0; age[c] = 0; food[c] = 0.7; amt[c] = 1; cmite[c] = 0; cap[c] = 0;
      s.qegg -= 1; s.qfood -= 0.011; st[i] = LAY;
      return true;
    }
    st[i] = PATROL;
    return false;
  }
  function roomy(c) { let n = 0; for (let e = 0; e < 6; e++) { const k = NB[c * 6 + e]; if (kind[k] === EMPTY && wax[k] >= 1) n++; } return n > 1; }
  function wander(i, c) {
    if (s.cradle > 0) { // home from her flight, she walks back into the nest she left
      let bd = 1e9, h = s.cradle;
      for (let k = 0; k < 6; k++) { const n = NB[c * 6 + k], d = OPEN[n] ? Math.hypot(PX[n] - PX[h], PY[n] - PY[h]) + 0.4 * rnd() : 1e9; if (d < bd) { bd = d; dir[i] = k; } }
      if (bd < 2 || bd === 1e9) s.cradle = 0;
      return bd === 1e9 ? c : at[i] = NB[c * 6 + dir[i]];
    }
    const t = T[c], astray = s.full && !roomy(c); // among full cells she neither waits for warmth nor follows it, but walks on
    if (t < 31 && !astray) { const u = rnd(); if (u < 0.55) step(i, WARM, 0.5); if (u < 0.9) return at[i]; } // toward what warmth is left, or she waits for the crowd to make some
    // she walks toward warm empty cells
    const d = dir[i]; let best = -1e9, bd = d;
    for (let k = 0; k < 6; k++) {
      const n = NB[c * 6 + k]; if (!OPEN[n]) continue;
      const turn = Math.min((k - d + 6) % 6, (d - k + 6) % 6);
      let p = rnd() * 1.2 - 0.6 * turn - Math.abs(clamp(T[n], 20, 40) - 34.3) * (astray ? 0.03 : t < 31 ? 3 : 0.35);
      if (kind[n] === EMPTY && wax[n] >= 1 && !dirty[n]) { p += 1.4; for (let e = 0; e < 6; e++) if (kind[NB[n * 6 + e]] === BROOD) p += K.snug; }
      if (wax[n] < 0.5) p -= 2;
      p += 0.25 * Math.min(2, occ[n]) - K.shun * Math.min(1, hs[n] * 3) - K.hearth * Math.abs(DOORD[n] - 13); // away from the smell of honey, near the door but out of its draught
      if (p > best) { best = p; bd = k; }
    }
    dir[i] = bd; return at[i] = NB[c * 6 + bd];
  }

  function drone(i) {
    const c = at[i];
    if (st[i] === OUT) { if (--tm[i] <= 0) comeHome(i); return; }
    if (st[i] === EXIT) {
      if (DOORD[c] < 1.3) { if (tm[i] < 0) { bk[i] = NOBEE; s.lost++; } else leaveHive(i); return; }
      return step(i, DOOR, 0.6);
    }
    if (crop[i] < 0.5 && kind[c] === HONEY && !cap[c]) { const m = Math.min(amt[c], 0.1 * (1 - crop[i])); crop[i] += m * 10; amt[c] -= m; if (amt[c] < 0.01) clear(c, 0); }
    if (--tm[i] <= 0) {
      if (st[i] === IDLE) { st[i] = PATROL; tm[i] = 4 + rng.int(8); if (flyable() && s.air > 14 && rnd() < 0.12) { st[i] = EXIT; tm[i] = 60; } }
      else { st[i] = IDLE; tm[i] = 8 + rng.int(20); }
      return;
    }
    if (st[i] === PATROL) step(i, T[c] < 24 ? WARM : crop[i] < 0.4 ? UP : RAND, 1.2);
  }

  function robber(i) {
    const c = at[i];
    for (let k = 0; k < 6; k++) {
      const j = who[NB[c * 6 + k]];
      if (j >= 0 && has(j) && bk[j] === WORKER && (st[j] === GUARD || (s.alarm > 0.3 && st[j] === PATROL && rnd() < 0.1)) && rnd() < 0.3 * (0.6 + 0.4 * s.genes.bold)) {
        st[j] = FIGHT; tm[j] = 6; s.alarm = Math.min(1, s.alarm + 0.04);
        if (rnd() < 0.15) die(j, 'at the gate');
        if (rnd() < 0.75) { bk[i] = NOBEE; s.rob = Math.max(0, s.rob - 1.2); s.beaten = (s.beaten ?? 0) + 1; return; }
      }
    }
    if (load[i] === 0) {
      if (kind[c] === HONEY) { const m = Math.min(0.2, amt[c]); amt[c] -= m; cap[c] = 0; load[i] = m; if (amt[c] < 0.01) clear(c, 0); if (load[i] < 0.05) load[i] = 0; else { s.robbed = (s.robbed ?? 0) + m; } }
      if (--tm[i] <= 0) load[i] = 0.001;
      return step(i, TOHONEY, 1);
    }
    if (DOORD[c] < 1.3 || --tm[i] < -200) { bk[i] = NOBEE; if (load[i] > 0.05) s.rob += 1.35; return; }
    step(i, DOOR, 0.6);
  }

  // ───────── cells
  function scanCells() {
    const q4 = s.k & 3, dt = 4 * DT, warmS = s.air > 13;
    for (let c = W + 1 + q4; c < N - W; c += 4) {
      if (!OPEN[c]) continue;
      const k = kind[c];
      if (k === BROOD) {
        const S = STAGE[caste[c]], t = T[c], a0 = age[c];
        const f = t < 30 ? Math.max(0, (t - 20) / 10) : 1;
        age[c] = a0 + dt * f;
        if (a0 >= S[0] && a0 < S[1]) {
          food[c] -= dt / K.hungry;
          if (food[c] < 0) { food[c] = 0; amt[c] -= dt / 9; } else if (amt[c] < 1 && food[c] > 0.3) amt[c] = Math.min(1, amt[c] + dt / 40);
        }
        if (t < 27) amt[c] -= dt * (27 - t) / 260; else if (t > 38) amt[c] -= dt * (t - 38) / 30;
        if (amt[c] <= 0) { s.chilled = (s.chilled ?? 0) + (t < 27 ? 1 : 0); clear(c, 1); continue; }
        if (caste[c] === 2 && a0 < S[1] && age[c] >= S[1]) royalCapped(c);
        if (kind[c] === BROOD && age[c] >= S[2]) {
          // the workers keep royal daughters sealed in while the old queen is packing, or an elder sister is still unmated
          if (caste[c] === 2 && s.queen >= 0 && (st[s.queen] === SWARM || (!s.mated && rnd() > 0.006))) age[c] = S[2]; else emerge(c);
        }
      } else if (k === HONEY) {
        if (!cap[c]) { age[c] += dt / 40 * (T[c] > 24 ? 1 : 0.4); if (amt[c] < 0.02) clear(c, 0); }
      } else if (k === POLLEN) {
        amt[c] -= dt / 1500; if (amt[c] < 0.01) clear(c, 0);
      } else if (wax[c] > 0 && warmS && occ[c] === 0 && old[c] > 1) {
        // wax moth: old comb nobody walks on, spreading from its own galleries
        let near = 0; for (let e = 0; e < 6; e++) { const n = NB[c * 6 + e]; if (occ[n]) near -= 2; else if (wax[n] < 0.9 && wax[n] > 0) near++; }
        if (rnd() < 0.00025 + (near > 0 ? 0.012 * near : 0)) { wax[c] -= 0.35; if (wax[c] < FIRM) s.loose = 1; if (wax[c] <= 0.05) { wax[c] = 0; old[c] = 0; dirty[c] = 0; s.moth = (s.moth ?? 0) + 1; } }
      }
    }
  }
  // comb that no longer reaches the frame through sound cells falls
  const FIRM = 0.34;
  function fall() {
    s.loose = 0;
    const held = new Uint8Array(N), todo = [];
    for (let c = W; c < N - W; c++) if (OPEN[c] && wax[c] > 0) for (let e = 0; e < 6; e++) if (!OPEN[NB[c * 6 + e]] && (land.edge || c < 2 * W)) { held[c] = 1; todo.push(c); break; }
    while (todo.length) { const c = todo.pop(); if (wax[c] >= FIRM) for (let e = 0; e < 6; e++) { const n = NB[c * 6 + e]; if (OPEN[n] && wax[n] > 0 && !held[n]) { held[n] = 1; todo.push(n); } } }
    for (let c = W; c < N - W; c++) if (OPEN[c] && wax[c] > 0 && !held[c]) { clear(c, 0); wax[c] = 0; old[c] = 0; big[c] = 0; }
  }
  function royalCapped(c) {
    if (s.queen < 0 || !s.mated) return;
    let n = 0; for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER) n++;
    if (sound()) {
      if (n > 430 && !noSwarm && s.air > 12) { if (st[s.queen] !== SWARM) swarmOff(); }
      else { clear(c, 1); if (!royals()) s.flags.cells = 0; }
    }
  }
  function emerge(c) {
    const k = caste[c], w = amt[c], m = cmite[c], x = PX[c] / SPAN_X, y = PY[c] / SPAN_Y;
    clear(c, 1); if (old[c] < 40) old[c]++;
    if (k === 2) {
      const mother = reign();
      if (s.queen >= 0) {
        if (!s.mated) { say('duel', { name: mother.name, x, y }); return; } // the elder virgin stings her rivals
        if (sound()) return;
        queenGone('replaced by her daughter');
      }
      crown(daughter(s.genes), mother?.n ?? 0, 'raised here');
      s.mated = 0; s.qtimer = 0; s.queen = spawn(QUEEN, c); st[s.queen] = PATROL; s.flags.cells = 0;
      say('queen-born', { name: reign().name, x, y });
      return;
    }
    const i = spawn(k === 1 ? DRONE : WORKER, c);
    if (i < 0) return;
    s.raised++;
    fat[i] = 0.35 + 0.5 * w - 0.12 * m; crop[i] = 0.3;
    if (m && !noMites) {
      // founders share one cell: the more there are, the fewer young each
      let out = m + m * K.fert * (k === 1 ? 1.5 : 1) / (0.6 + 0.4 * m);
      out = Math.floor(out) + (rnd() < out % 1 ? 1 : 0);
      mite[i] = Math.min(3, out); out -= mite[i];
      for (let e = 0; e < 6 && out > 0; e++) { const j = who[NB[c * 6 + e]]; if (j >= 0 && has(j) && bk[j] < QUEEN && mite[j] < 3) { mite[j]++; out--; } }
    }
  }

  // how packed it is around a cell; a dancer clears a floor for herself
  function press() {
    for (let k = 0; k < nDance; k++) occ[at[dancers[k]]] += 3;
    for (let r = 1; r < R - 1; r++) {
      const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5];
      for (let c = r * W + 1, end = c + COLS; c < end; c++) room[c] = occ[c] + 0.6 * (occ[c - 1] + occ[c + 1] + occ[c + a] + occ[c + b] + occ[c + d] + occ[c + e]);
    }
    for (let r = 1; r < R - 1; r++) {
      const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5];
      for (let c = r * W + 1, end = c + COLS; c < end; c++) crowd[c] = 0.4 * room[c] + 0.1 * (room[c - 1] + room[c + 1] + room[c + a] + room[c + b] + room[c + d] + room[c + e]);
    }
    for (let k = 0; k < nDance; k++) occ[at[dancers[k]]] -= 3;
  }

  // ───────── heat and brood scent
  function fields() {
    const inside = s.air + land.shelter + (s.wrap > 0 ? 2.5 : 0), kd = 0.55, kl = K.loss * (s.wrap > 0 ? 0.7 : 1);
    for (let n = 0; n < 10; n++) { leak[n] = kl / (1 + 0.55 * n); leak[n + 10] = kl * 1.7 / (1 + 0.55 * n); }
    for (let r = 1; r < R - 1; r++) {
      const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5];
      let c = r * W + 1;
      for (const end = c + COLS; c < end; c++) {
        const t = T[c], m = (T[c - 1] + T[c + 1] + T[c + a] + T[c + b] + T[c + d] + T[c + e]) / 6;
        T2[c] = t + kd * (m - t) - leak[wax[c] > 0.3 ? occ[c] : occ[c] + 10] * (t - inside) + heat[c] + (kind[c] === BROOD ? 0.03 : 0);
      }
    }
    T.set(T2);
    for (let c = 0; c < W; c++) { T[c] = T[c + W]; T[N - 1 - c] = T[N - 1 - c - W]; }
    for (let r = 0; r < R; r++) { T[r * W] = T[r * W + 1]; T[r * W + W - 1] = T[r * W + W - 2]; }
    if (s.k & 1) {
      const which = s.k & 2 ? HONEY : POLLEN, f = s.k & 2 ? hs : ps;
      for (let r = 1; r < R - 1; r++) {
        const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5];
        for (let c = r * W + 1, end = c + COLS; c < end; c++) smell[c] = kind[c] === which ? 1 : 0.155 * (f[c - 1] + f[c + 1] + f[c + a] + f[c + b] + f[c + d] + f[c + e]);
      }
      for (let c = W; c < N - W; c++) if (OPEN[c]) f[c] = smell[c];
    }
    else {
      for (let r = 1; r < R - 1; r++) {
        const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5];
        for (let c = r * W + 1, end = c + COLS; c < end; c++) {
          const m = (sc[c - 1] + sc[c + 1] + sc[c + a] + sc[c + b] + sc[c + d] + sc[c + e]) / 6;
          let x = 0.95 * (sc[c] + 0.75 * (m - sc[c]));
          if (kind[c] === BROOD) { const S = STAGE[caste[c]], g = age[c]; x += g >= S[0] && g < S[1] ? 0.09 + 0.12 * (1 - food[c]) : 0.05; }
          sc2[c] = x;
        }
      }
      if (s.queen >= 0 && st[s.queen] !== OUT) sc2[at[s.queen]] += s.qfood > 0.05 ? 0.25 + 0.25 * s.vigor : 0.15; // a queen who is not laying is kept, not brooded
      for (let c = W; c < N - W; c++) if (OPEN[c]) sc[c] = sc2[c];
    }
  }

  // ───────── weather and meadow
  function moods() {
    const dt = 4 * DT;
    s.alarm += (s.cross - s.alarm) * (1 - 0.97 ** dt);
    if (s.weld > 0) s.weld -= dt; if (s.uproar > 0) { s.uproar -= dt; s.alarm = 2; } s.smoke *= 0.93 ** dt;
    if (s.wrap > 0) s.wrap -= dt;
  }
  function sprayed(o) {
    const k = s.patches.indexOf(o); let n = 0;
    for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && st[i] === OUT && patch[i] === k && rnd() < 0.8) { bk[i] = NOBEE; n++; }
    say('farmer-sprayed', { sp: o.sp, n });
  }
  // ───────── notices: threshold crossings worth telling
  function notices() {
    const p = season(), m = census(); almanac.note({ ...m, queen: s.queen >= 0 && s.mated ? 100 * s.vigor : 0 });
    const once = (k, cond, o) => { if (cond && !s.flags[k]) { s.flags[k] = 1; say(k.slice(1), o); } };
    once('ycluster', home && p > 0.62 && T[at[Math.max(0, s.queen)]] < 28 && m.bees > 0 && m.brood < 4, {});
    once('yfirst-frost', p > 0.55 && s.air < 0, {});
    if ((s.evict ?? 0) > 6) { once('ydrones-out', true, {}); }
    if (p < 0.02) s.evict = 0;
    once('yflow', s.income > 14 && p > 0.1, {});
    once('ydearth', p > 0.15 && p < (home ? 0.55 : 0.5) && s.income < 1.2, {});
    s.income *= 0.9;
    if (s.rob > 6 && !s.flags.robbers) { s.flags.robbers = 1; say('robbers', {}); }
    if (s.rob < 1.5 && s.flags.robbers) { s.flags.robbers = 0; say('robbers-gone', { took: Math.round(s.robbed ?? 0) }); s.robbed = 0; }
    if ((s.moth ?? 0) > 25) { s.moth = 0; say('moth', {}); }
    if ((s.eaten ?? 0) > 12) { s.eaten = 0; once('ycannibal', true, {}); }
    if (m.mites > 32 && !s.flags.mitey) { s.flags.mitey = 1; say('mites', { per: Math.round(m.mites) }); }
    if (m.mites < 14 && s.flags.mitey) { s.flags.mitey = 0; say('mites-down', {}); }
    if (m.bees > (s.record ?? 420) * 1.04) { s.record = m.bees; say('record', { bees: m.bees }); }
    if (royals() === 0) { s.flags.cells = 0; if (s.queen < 0) s.lone += 8; else s.lone = 0; } else s.lone = 0;
    // a hive with no queen and no hope of one, or one too weak to hold its door (or to see out the winter), is taken over by a passing swarm
    if (flyable()) {
      const open = !home || (p > 0.05 && p < (s.queen < 0 ? 0.68 : 0.62)), chance = !open ? 0 : s.queen < 0 ? (s.lone > 80 && m.larvae === 0 ? 0.3 : 0) : m.bees < (!home ? 120 : p > 0.48 ? 180 : 140) ? 0.35 : 0;
      if (rnd() < chance) moveIn();
    }
    // no queen, nothing in the flowers or little in the comb makes for short tempers
    s.store = m.honey / (m.bees + 100);
    s.lift = noPlast ? 0 : 0.4 * clamp(1 - m.young / (0.2 * m.bees + 1), 0, 1); // with few young bees left, older ones turn nurse again
    s.cross = Math.min(1, (s.queen < 0 ? 0.5 : 0) + ((!home || (p > 0.2 && p < 0.6)) && s.income < 2 ? 0.2 : 0) + Math.min(0.4, 0.03 * s.rob) + 0.95 * clamp((guarded() - s.store) / 0.14, 0, 1));
    // foreign bees nose round when flowers fail
    let standing = 0; for (const o of s.patches) standing += o.s;
    if (home && flyable() && p > 0.2 && m.honey > 40) s.rob += clamp(1.2 - standing / 12, 0, 1.2) * 0.35 * rnd() * (s.block ? 0.5 : 1);
    s.rob *= 0.93; if (!flyable()) s.rob *= 0.7;
    if (!noMites && flyable()) for (let n = K.stray; n > 0 && rnd() < n; n--) { const i = rng.int(Math.max(1, s.hi)); if (bk[i] === WORKER && mite[i] < 3) mite[i]++; }
  }
  function moveIn() {
    if (s.queen >= 0) queenGone('driven out by strangers');
    const kin = s.wild.filter((q) => (q.land ?? 'home') === s.world), w = kin.length && rnd() < 0.6 ? rng.pick(kin) : { n: 0, g: { fec: 1 + 0.1 * rng.gauss(), swarm: 1, hyg: 1 + 0.2 * rng.gauss(), thrift: 1, bold: 1, hue: rng.range(40, 215) } };
    crown({ ...w.g }, w.n, 'came with a passing swarm'); s.mated = 1;
    s.queen = spawn(QUEEN, DOORC); st[s.queen] = PATROL; dir[s.queen] = 1;
    for (let i = 0; i < 190; i++) { const j = spawn(WORKER, DOORC); if (j >= 0) { crop[j] = 1; dev[j] = 1.2 * rnd(); wx[j] = 0.8 * rnd(); st[j] = OUT; tm[j] = 1 + rng.int(45 * TPS); patch[j] = MARCH; prot[j] = 0.5; } }
    s.flags.cells = 0; s.lone = 0;
    say('newcomers', { name: reign().name });
  }

  function census() {
    let b = 0, br = 0, h = 0, po = 0, w = 0, mi = 0, hot = -9, larvae = 0, capped = 0, young = 0;
    for (let i = 0; i < s.hi; i++) if (bk[i] < ROBBER) { b++; mi += mite[i]; if (dev[i] < 0.6 && bk[i] === WORKER) young++; }
    for (let c = W; c < N - W; c++) {
      if (!OPEN[c]) continue;
      if (wax[c] >= 0.5) w++;
      const k = kind[c];
      if (k === BROOD) { br++; mi += cmite[c]; if (age[c] < 66) larvae++; } else if (k === HONEY) { h += amt[c]; if (cap[c]) capped++; } else if (k === POLLEN) po += amt[c];
      if (T[c] > hot) hot = T[c];
    }
    return { bees: b, brood: br, honey: h, pollen: po, warmth: hot, mites: b ? (100 * mi) / b : 0, comb: w, ...meadow(s), larvae, capped, young };
  }

  const curtain = s.world === 'cliff' ? makeCurtain({ s, wt, bees, who, crowd, geo: land.geo, rng, die, say, DT }) : null;
  const HEATOF = new Float32Array(32).fill(0.05); HEATOF[HEAT] = K.heat; HEATOF[IDLE] = 0.035; HEATOF[GORGE] = 0.03; HEATOF[RETINUE] = 0.05; HEATOF[SWARM] = 0.05;

  function tick() {
    s.t += DT; s.k++;
    const k4 = s.k & 3;
    if (k4 === 0) { country.sky(); moods(); }
    if (s.k % (YEAR * TPS) === 0) country.newYear();
    // who is where
    occ.fill(0); who.fill(-1); heat.fill(0); nDance = 0;
    const fanT = 0.016;
    while (s.hi > 0 && bk[s.hi - 1] === NOBEE) s.hi--;
    for (let i = 0; i < s.hi; i++) {
      if (bk[i] === NOBEE) continue;
      const S = st[i]; if (S === OUT) continue;
      const c = at[i]; was[i] = c; if (occ[c] < 9) occ[c]++; who[c] = i;
      if (S === FAN) { heat[c] -= fanT * (T[c] - s.air); for (let k = 0; k < 6; k++) heat[NB[c * 6 + k]] -= fanT * 0.5 * (T[c] - s.air); }
      else heat[c] += HEATOF[S] * (T[c] > 36 ? Math.max(0.05, 1 - (T[c] - 36) / 5) : 1); // an overheated bee goes slack
      if (S === DANCE && nDance < 64) dancers[nDance++] = i;
    }
    press();
    fields();
    scanCells();
    for (let i = 0; i < s.hi; i++) {
      const k = bk[i];
      if (k === NOBEE) continue;
      if (((i + s.k) & 3) === 0) { body(i); if (bk[i] === NOBEE) continue; }
      if (k === WORKER) { if (st[i] === OUT) { if (--tm[i] <= 0) comeHome(i); } else worker(i); }
      else if (k === QUEEN) queen(i);
      else if (k === DRONE) drone(i);
      else robber(i);
    }
    if (s.rob > 1 && flyable() && rnd() < 0.05 * Math.min(12, s.rob) * (s.block ? 0.5 : 1)) { const i = spawn(ROBBER, DOORC); if (i >= 0) { st[i] = PATROL; tm[i] = 70; crop[i] = 1; hue[i] = 20; } }
    if (curtain) curtain.tick(season(), cells, clear);
    if ((s.k & 15) === 0) notices();
    if (s.loose && (s.k & 63) === 0) fall();
  }

  function found(genes, line) {
    s.late = 0;
    bk.fill(NOBEE); T.fill(20);
    for (let c = 0; c < N; c++) if (!OPEN[c]) kind[c] = WALL;
    const start = !home ? land.flora.map((i, k) => [FLORA[i].id, ((k + 0.5) / land.flora.length * 3.7) % 0.92 + 0.04, 0.2 + 0.7 * ((k * 0.618) % 1), 1.15]) : [['willow', 0.18, 0.35, 1.1], ['dandelion', 0.4, 0.22, 1], ['cherry', 0.72, 0.4, 0.9], ['acacia', 0.88, 0.75, 0.8], ['clover', 0.55, 0.3, 1.1], ['lime', 0.3, 0.7, 0.8], ['sunflower', 0.8, 0.55, 0.7], ['ivy', 0.08, 0.2, 1.1], ['honeydew', 0.62, 0.85, 1], ['heather', 0.46, 0.95, 0.7]];
    for (const [id, x, d, z] of start) s.patches.push(newPatch(F[id], clamp(x + 0.05 * rng.gauss(), 0.04, 0.96), d, z * rng.range(0.8, 1.2), 1, rng.int(1e6)));
    s.t = 0.1 * YEAR; s.k = Math.round(s.t * TPS);
    // bare starter comb hung from the top bar, a caged queen and a box of bees
    for (let c = 0; c < N; c++) if (OPEN[c]) {
      const x = (PX[c] / SPAN_X - 0.5) * 2, y = PY[c] / SPAN_Y;
      if (y < 0.74 * (1 - 0.75 * x * x) + 0.05 * Math.sin(x * 9 + s.seed)) { wax[c] = 1; if (home ? y < 0.24 && Math.abs(x) < 0.85 : x + 1.4 * y < -0.25) { kind[c] = HONEY; amt[c] = 1; cap[c] = 1; flora[c] = home ? F.clover : F.mustard; } }
    }
    crown(genes ?? { fec: 1, swarm: 1, hyg: 1, thrift: 1, bold: 1, hue: rng.range(70, 170) }, line, home ? 'came in the box' : 'found on the cliff');
    const mid = cellAt(0.5, 0.5);
    s.queen = spawn(QUEEN, mid);
    for (let i = 0; i < (home ? 320 : 460); i++) { const j = spawn(WORKER, cellAt(0.5 + 0.13 * rng.gauss(), clamp(0.45 + 0.12 * rng.gauss(), 0.02, 0.9)) ); if (j < 0) continue; if (at[j] < 0) at[j] = was[j] = mid; dev[j] = 1.3 * rnd(); crop[j] = 0.9; prot[j] = 0.6; if (rnd() < 0.05) mite[j] = 1; }
  }
  function open() { events = []; s.t0 = s.t; s.raised0 = s.raised; s.stored0 = s.stored; }

  // ───────── hands
  const free_ = (id) => s.owned.includes(id);
  function actions() {
    const a = [{ id: 'harvest', label: 'Cut honey', cost: 0, ready: s.alarm < 0.8 }];
    if (curtain) a.push({ id: 'shoo', label: 'Wave a hornet off', cost: 0, ready: s.hornets.length > 0 });
    a.push({ id: 'feed', label: 'Pour a jar back', cost: 1, ready: s.purse >= 1 });
    if (home) a.push({ id: 'field', label: 'Have a field sown', cost: FIELD, ready: canField() });
    for (const o of TOOLS) {
      if (!home && !AFAR.includes(o.id)) continue;
      if (!free_(o.id)) a.push({ id: 'get:' + o.id, label: 'Trade for ' + o.label.toLowerCase(), cost: o.cost, ready: s.purse >= o.cost });
      else {
        const cost = o.id.startsWith('sow:') ? sowCost(o.id) : PRICE[o.id];
        a.push({ id: o.id, label: o.label, cost, ready: s.purse >= cost && usable(o.id) });
      }
    }
    return a;
  }
  const canField = () => s.purse >= FIELD && s.patches.length < 16 && !s.patches.some((o) => o.field);
  const sowCost = () => 1 + Math.floor(0.5 * Math.max(0, s.patches.length - 9));
  function usable(id) {
    if (id === 'smoke') return s.smoke < 0.35;
    if (id === 'wrap') return s.wrap <= 0;
    if (id === 'lift' && s.weld > 0) return false;
    if (id === 'lift' || id === 'trap' || id === 'sheet') return s.alarm < 0.6;
    if (id.startsWith('sow:')) return s.patches.length < 16;
    if (id === 'queen') return s.wild.length > 0 && s.alarm < 0.5;
    return true;
  }
  const disc = (x, y, r, fn) => {
    const px = x * SPAN_X, py = y * SPAN_Y;
    for (let c = W; c < N - W; c++) if (OPEN[c] && (PX[c] - px) ** 2 + (PY[c] - py) ** 2 <= r * r) fn(c);
  };
  const scatter = (x, y, r, fn) => { const px = x * SPAN_X, py = y * SPAN_Y; for (let i = 0; i < s.hi; i++) if (has(i) && st[i] !== OUT && (PX[at[i]] - px) ** 2 + (PY[at[i]] - py) ** 2 < r * r) fn(i); };
  const N01 = (a) => (Number.isFinite(a) ? clamp(a, 0, 1) : NaN);

  function act(id, o = {}) {
    if (typeof id !== 'string') return false;
    o = o && typeof o === 'object' ? o : {};
    const x = N01(o.x), y = N01(o.y); let x2 = N01(o.x2 ?? o.x), y2 = N01(o.y2 ?? o.y);
    if (id === 'shoo') return curtain && !Number.isNaN(x + y) ? curtain.shoo(x * SPAN_X, y * SPAN_Y) : false;
    if (id === 'feed') return Number.isNaN(x + y) ? false : feed(x, y, o.jar);
    if (id === 'field') return home && canField() && !Number.isNaN(x) ? field(x, o.jar) : false;
    if (!home && !id.startsWith('get:') && id !== 'harvest' && !AFAR.includes(id)) return false;
    if (id.startsWith('get:')) {
      const t = TOOLS.find((e) => 'get:' + e.id === id);
      if (!t || free_(t.id) || s.purse < t.cost) return false;
      s.purse -= t.cost; s.owned.push(t.id); say('unlock', { id: t.id, label: t.label }); return true;
    }
    if (id !== 'harvest' && !free_(id)) return false;
    if (id !== 'harvest' && !(s.purse >= (id.startsWith('sow:') ? sowCost() : PRICE[id]) && usable(id))) return false;
    if (id === 'block') { s.block = s.block ? 0 : 1; say('block', { on: s.block }); return true; }
    if (id === 'wrap') { s.purse -= PRICE.wrap; s.wrap = 0.4 * YEAR; say('wrap', {}); return true; }
    if (id === 'queen') return requeen(o.line);
    if (Number.isNaN(x) || Number.isNaN(y)) return false;
    if (Number.isNaN(x2)) x2 = x; if (Number.isNaN(y2)) y2 = y;
    if (id === 'harvest') return harvest(x, y, x2, y2);
    if (id.startsWith('sow:')) {
      const sp = F[id.slice(4)];
      s.purse -= sowCost();
      s.patches.push(newPatch(sp, clamp(x, 0.03, 0.97), clamp(y, 0.1, 1), 0.8, FLORA[sp].tree ? 0.3 : 1, rng.int(1e6), 1)); say('sown', { sp, x }); return true;
    }
    if (id === 'smoke') {
      s.smoke = 1; s.alarm *= 1 - 0.75 * Math.min(1, (s.store / guarded()) ** 3); // smoke calms by making them fill up; with little to fill up on it does not
      scatter(x, y, 9, (i) => { if (bk[i] === WORKER && st[i] !== SWARM && load[i] === 0) { const c = at[i]; if (kind[c] === HONEY) { const m = Math.min(amt[c], 0.03); amt[c] -= m; cap[c] = 0; } dir[i] = rng.int(6); st[i] = GORGE; tm[i] = 14 + rng.int(20); crop[i] = Math.min(1, crop[i] + 0.3); } });
      return true;
    }
    if (id === 'paint') {
      let best = -1, bd = 9;
      scatter(x, y, 2.2, (i) => { if (bk[i] === ROBBER || paint[i]) return; const d = (PX[at[i]] - x * SPAN_X) ** 2 + (PY[at[i]] - y * SPAN_Y) ** 2; if (d < bd) { bd = d; best = i; } });
      let n = 0; for (let i = 0; i < s.hi; i++) if (has(i) && paint[i]) n++;
      if (best < 0 || n >= 8) return false;
      s.paints = ((s.paints ?? 0) % 5) + 1; paint[best] = s.paints; say('marked', { serial: serial[best], paint: s.paints }); return true;
    }
    if (id === 'sheet' || id === 'trap') {
      let n = 0, join = 0;
      disc(x, y, 4.5, (c) => { if (wax[c] > 0) join = 1; });
      if (!join) return false;
      disc(x, y, 3.6, (c) => { if (kind[c] === EMPTY && wax[c] < (id === 'trap' ? 2 : 0.5)) { wax[c] = Math.max(wax[c], 0.5); big[c] = id === 'trap' ? 1 : 0; n++; } });
      if (n < 4) return false;
      s.purse -= PRICE[id]; s.alarm = Math.min(1, s.alarm + 0.12); return true;
    }
    if (id === 'lift') return lift(x, y, x2, y2);
    return false;
  }

  // a jar poured back: its honey, in open cells, to be capped again or eaten
  function feed(x, y, n) {
    if (s.purse < 1) return false;
    const spot = []; disc(x, y, 4.2, (c) => { if (kind[c] === EMPTY && wax[c] >= 1 && !dirty[c]) spot.push(c); });
    if (spot.length < 4) return false;
    s.purse--; const parts = jarOf(n)?.parts ?? [[land.flora[0], 100]];
    spot.sort((a, b) => (PX[a] - x * SPAN_X) ** 2 + (PY[a] - y * SPAN_Y) ** 2 - (PX[b] - x * SPAN_X) ** 2 - (PY[b] - y * SPAN_Y) ** 2);
    for (const c of spot.slice(0, JAR - 1)) { kind[c] = HONEY; amt[c] = 1; age[c] = cap[c] = 0; let r = rnd() * 100, f = parts[0][0]; for (const [i, w] of parts) { r -= w; if (r <= 0) { f = i; break; } } flora[c] = f; }
    s.alarm *= 0.8; s.fed = (s.fed ?? 0) + 1; say('fed', { x, y }); return true;
  }
  // a farmer sows a whole field: a flood of one nectar for one season, and he may spray it
  function field(x, n) {
    const j = jarOf(n), herbs = (j?.parts ?? []).map(([i]) => i).filter((i) => land.flora.includes(i) && !FLORA[i].tree), sp = herbs[0];
    if (sp === undefined) return false;
    s.purse -= FIELD; s.fields = (s.fields ?? 0) + 1; s.patches.push({ ...newPatch(sp, clamp(x, 0.12, 0.88), 0.45, 2.2, 1, rng.int(1e6), 1), field: 1 }); say('field', { sp, x }); return true;
  }

  function harvest(x, y, x2, y2) {
    if (s.alarm >= 0.8) return false;
    const ax = x * SPAN_X, ay = y * SPAN_Y; let bx = x2 * SPAN_X, by = y2 * SPAN_Y;
    const L = Math.hypot(bx - ax, by - ay), mx = 9;
    if (L > mx) { bx = ax + (bx - ax) * mx / L; by = ay + (by - ay) * mx / L; }
    const dx = bx - ax, dy = by - ay, LL = dx * dx + dy * dy || 1e-9;
    let n = 0, got = 0;
    for (let c = W; c < N - W; c++) {
      if (!OPEN[c] || !cap[c]) continue;
      const u = clamp(((PX[c] - ax) * dx + (PY[c] - ay) * dy) / LL, 0, 1), e = (PX[c] - ax - u * dx) ** 2 + (PY[c] - ay - u * dy) ** 2;
      if (e > 1.35 * 1.35) continue;
      s.pot[flora[c]] += amt[c]; got += amt[c]; n++;
      clear(c, 0); wax[c] = 0.36; old[c] = 0; big[c] = 0; // the knife leaves a stub to build on
    }
    // capped drone comb comes out with the same knife, mites and all
    for (let c = W; c < N - W; c++) if (big[c] && kind[c] === BROOD && caste[c] === 1 && age[c] > STAGE[1][1]) {
      const u = clamp(((PX[c] - ax) * dx + (PY[c] - ay) * dy) / LL, 0, 1), e = (PX[c] - ax - u * dx) ** 2 + (PY[c] - ay - u * dy) ** 2;
      if (e <= 1.35 * 1.35) { s.trapped = (s.trapped ?? 0) + cmite[c]; clear(c, 1); n++; }
    }
    if (!n) return false;
    // a roused bee stings the glove, and dies of it
    if (s.alarm > 0.35) scatter((ax + bx) / 2 / SPAN_X, (ay + by) / 2 / SPAN_Y, L / 2 + 3, (i) => { if (bk[i] === WORKER && rnd() < 0.06 * (s.alarm - 0.35)) die(i, 'stinging the glove'); });
    s.cut += got; s.alarm = Math.min(1, s.alarm + (0.035 + 0.012 * n * (1 - 0.7 * s.smoke)) * K.wary);
    bottle();
    return true;
  }
  const WEEK = 56; // it takes them a week to fix a moved piece in place
  function lift(x, y, x2, y2) {
    const a = cellAt(x, y), b = cellAt(x2, y2);
    if (a < 0 || b < 0) return false;
    const A = [], B = []; let join = 0;
    // same row parity keeps the two pieces the same shape
    const rb = ((b / W) | 0), ra = ((a / W) | 0), b1 = (ra ^ rb) & 1 ? b + (rb > 2 ? -W : W) : b;
    for (let r = -3; r <= 3; r++) for (let q0 = -3; q0 <= 3; q0++) {
      const ca = a + r * W + q0, cb = b1 + r * W + q0;
      if (ca < 0 || cb < 0 || ca >= N || cb >= N || !OPEN[ca] || !OPEN[cb]) continue;
      if ((PX[ca] - PX[a]) ** 2 + (PY[ca] - PY[a]) ** 2 > 10 || Math.abs(PX[ca] - PX[a]) > 5) continue;
      A.push(ca); B.push(cb); for (let e = 0; e < 6; e++) if (wax[NB[cb * 6 + e]] > 0) join = 1;
    }
    const set = new Set(A); if (!A.length || !join || B.some((c) => set.has(c))) return false;
    for (const f of [wax, amt, age, food, kind, flora, cap, caste, cmite, old, dirty, big]) for (let k = 0; k < A.length; k++) { const z = f[A[k]]; f[A[k]] = f[B[k]]; f[B[k]] = z; }
    s.loose = 1; s.weld = WEEK; s.alarm = Math.min(1, s.alarm + 0.25); say('lifted', {}); return true;
  }
  function requeen(line) {
    const w = s.wild[Number.isInteger(line) && line >= 0 && line < s.wild.length ? line : s.wild.length - 1];
    if (!w || season() > 0.6) return false;
    s.purse -= PRICE.queen; const c = s.queen >= 0 ? at[s.queen] : cellAt(0.5, 0.5);
    if (s.queen >= 0) queenGone('taken away');
    crown(daughter(w.g), w.n, 'brought in a cage'); s.mated = 1; s.queen = spawn(QUEEN, c);
    if (s.queen < 0) return false;
    st[s.queen] = PATROL; for (let k = 0; k < N; k++) if (kind[k] === BROOD && caste[k] === 2) clear(k, 1);
    s.flags.cells = 0; s.alarm = Math.min(1, s.alarm + 0.3); say('queen-caged', { name: reign().name }); return true;
  }

  function shock(name) {
    if (name === 'bear') {
      const px = rng.range(0.15, 0.85) * SPAN_X;
      for (let c = W; c < N - W; c++) if (OPEN[c] && Math.abs(PX[c] - px) < SPAN_X * 0.17 + 2 * Math.sin(PY[c] * 1.3)) { clear(c, 0); wax[c] = 0; old[c] = 0; big[c] = 0; }
      s.loose = 1;
      for (let i = 0; i < s.hi; i++) if (bk[i] < QUEEN && Math.abs(PX[at[i]] - px) < SPAN_X * 0.17 && rnd() < 0.5) bk[i] = NOBEE;
      s.uproar = 60; say('bear', { x: px / SPAN_X });
    } else if (name === 'spray') {
      for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && (st[i] === OUT || dev[i] > 0.9) && rnd() < 0.85) bk[i] = NOBEE;
      s.uproar = 60; say('spray', {});
    } else if (name === 'frost') {
      s.air = -9; s.snap = 50; for (const o of s.patches) { o.frost = 0.9; o.s *= 0.1; o.p *= 0.1; }
      for (let c = 0; c < N; c++) { T[c] = Math.max(s.air, T[c] - 32); if (kind[c] === BROOD) amt[c] -= 0.75 * rnd(); }
      say('frost', {});
    } else if (name === 'regicide') { queenGone('killed'); s.uproar = 60; }
  }

  const sim = {
    geo: land.geo, land: s.world ?? 'home', s, cells, bees, tick, census, shock, actions, act, season, year,
    describePot: () => describe(s.pot.map((v) => v + 1e-9)),
    metrics() { const m = census(); return { bees: m.bees, brood: almanac.mean('brood'), honey: m.honey, pollen: almanac.mean('pollen'), warmth: m.warmth, mites: almanac.mean('mites'), comb: m.comb, nectar: fullness(almanac), temper: 100 * s.alarm, queen: almanac.mean('queen'), ...(curtain ? { shimmer: s.shim ?? 0 } : {}) }; },
    drainEvents() { const e = events; events = []; return e; },
    progress: () => ({ score: (s.raised - (s.raised0 ?? 0)) / 20 + (s.stored - (s.stored0 ?? 0)) / 10 + s.jarCount * 6, unlocks: s.owned.slice(), collection: s.labels.length + s.qcount }),
    pack() {
      s.free = free;
      const o = { s, rng: rng.state(), cells: pack(CELLF, cells), bees: pack(BEEF, bees) };
      if (curtain) o.cells.wt = enc(wt);
      return o;
    },
  };
  free = s.free ?? 0;
  return { sim, found, open };
}

export const bots = {
  greedy(sim, rng) {
    const s = sim.s, a = sim.actions(), p = sim.season(), m = sim.census();
    const get = a.filter((e) => e.id.startsWith('get:'))[0];
    if (get?.ready) sim.act(get.id);
    const can = (id) => a.find((e) => e.id === id)?.ready;
    const spare = m.honey - (p < 0.15 ? 130 : p < 0.45 ? 210 : 400);
    if (spare > 15 && s.alarm < 0.5) {
      const { cap, kind } = sim.cells; let best = -1, bs = 0;
      for (let k = 0; k < 14; k++) {
        const c = W + rng.int(N - 2 * W); if (!cap[c]) continue;
        let n = 0; for (let e = 0; e < 6; e++) if (cap[NB[c * 6 + e]]) n++;
        if (n > bs && kind[c] === HONEY) { bs = n; best = c; }
      }
      if (best >= 0) sim.act('harvest', { x: PX[best] / SPAN_X, y: PY[best] / SPAN_Y, x2: (PX[best] + 5) / SPAN_X, y2: PY[best] / SPAN_Y });
    } else if (s.alarm > 0.5 && can('smoke')) sim.act('smoke', { x: 0.5, y: 0.3 });
    if (s.patches.length < 11 && s.purse > 3 && rng.chance(0.02)) { const k = a.filter((e) => e.id.startsWith('sow:') && e.ready); if (k.length) sim.act(rng.pick(k).id, { x: rng.range(0.05, 0.95), y: rng.range(0.15, 0.6) }); }
    if (p > 0.62 && p < 0.7 && can('wrap')) sim.act('wrap');
    if (can('block') && (s.rob > 5) !== !!s.block) sim.act('block');
    if (can('paint') && rng.chance(0.02)) sim.act('paint', { x: rng.next(), y: rng.next() });
  },
  griefer(sim, rng) {
    const a = sim.actions();
    for (let k = 0; k < 6; k++) sim.act('harvest', { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next() });
    for (const e of a) if (e.ready && e.id !== 'harvest' && rng.chance(0.4)) sim.act(e.id, { x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next(), line: 0 });
  },
};
