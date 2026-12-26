// Stingless bees in a hollow gum log. Brood cells are sealed over their food once and never opened: a cell is built only
// beside cells sealed a little while ago, stays taken until its bee emerges, then falls empty. That is an excitable sheet,
// and the comb grows as turning spirals. Around it stand pots of honey, pollen and resin.
import { makeRng } from '../../shared/rng.js';
import { FLORA, F, describe } from './flora.js';
import { LANDS, W, R, N, COLS, EV, OD, PX, PY, SPAN_X, SPAN_Y } from './lands.js';
import { MAXB, YEAR, TPS, DT, EMPTY, BROOD, HONEY, POLLEN, RESIN, WALL, WORKER, QUEEN, NOBEE, IDLE, PATROL, FEED, CLEAN, BUILD, STORE, EXIT, OUT, UNLOAD, POLLENIN, GUARD, EAT, RETINUE, SWARM, FIGHT, LAY, RESININ, CELLF, BEEF, pack, unpack, blank, enc, dec, clamp } from './state.js';
import { makeCountry, makeAlmanac, newPatch } from './country.js';
import { makeKin } from './kin.js';
import { makeCellar, TOOLS } from './cellar.js';

export const LIFE = 420, FRESH0 = 34, FRESH1 = 235; // age at emergence; between which ages a sealed cell invites a neighbour
export const POT = 7; // units in a full pot
const K = { nectar: 0.38, pollen: 0.27, load: 0.5, search: 5, burn: 0.005, base: 0.001, up: 190, down: 500, lay: 3.4, trail: 0.03 };
const land = LANDS.hollow, { OPEN, NB, DOORD, DOORC } = land.geo;
// the warm middle of the log, where brood is built
export const ZONE = new Uint8Array(N);
for (let c = 0; c < N; c++) { const u = (PX[c] - 31.2) / 16.4, v = (PY[c] - 15.0) / 12.4, a = Math.atan2(v, u); ZONE[c] = OPEN[c] && u * u + v * v < 1 + 0.07 * Math.sin(3 * a) + 0.05 * Math.sin(7 * a + 2) ? 1 : 0; }
// a pot covers a cell and its six neighbours; these tile the rest
export const HUB = new Int16Array(N).fill(-1), HUBS = [];
for (let c = 0; c < N; c++) {
  const r = (c / W) | 0, q = c % W; if (r < 2 || r > R - 3 || q < 2 || q > W - 3 || ((((q - ((r - (r & 1)) >> 1)) + 3 * r) % 7) + 7) % 7) continue;
  const o = r & 1 ? OD : EV; let ok = OPEN[c] && !ZONE[c] && DOORD[c] > 2.4;
  for (const d of o) { const n = c + d; if (!OPEN[n] || ZONE[n]) ok = false; }
  if (ok) { HUBS.push(c); HUB[c] = c; for (const d of o) HUB[c + d] = c; }
}

const CANDO = ['paint', 'sheet', 'queen'], TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

export function settleHollow({ seed = 1, ablate = [], at: when = 0.14, prior = 160, genes = null, line = 0, ledger = {} } = {}) {
  const cells = { ...blank(CELLF, N), wt: new Float32Array(N) }, bees = blank(BEEF, MAXB);
  const s = {
    t: 0, k: 0, seed, ablate, world: 'hollow', sun: 0.2, air: 24, cloud: 0.3, rain: 0, warmYear: 0, serial: 1, hi: 0, alarm: 0, store: 1, lift: 0, smoke: 0, wrap: 0, block: 0, cross: 0,
    patches: [], luck: FLORA.map(() => 1), income: 0, late: 0, queen: -1, qegg: 0, vigor: 1, mated: 1, lone: 0, genes: { fec: 1, swarm: 1, hyg: 1, thrift: 1, bold: 1, hue: 110 },
    queens: [], qcount: 0, wild: [], purse: 0, pot: FLORA.map(() => 0), jars: [], jarCount: 0, labels: [], owned: [], raised: 0, lost: 0, stored: 0, cut: 0, flags: {},
    beetles: [], pool: { honey: 0, pollen: 0, resin: 0 }, stuck: 0, budAt: 0, ...ledger,
  };
  const g = wrap(s, cells, bees, makeRng(seed));
  g.found(genes, line, (1 + when) * YEAR - prior);
  for (let i = 0; i < prior * TPS; i++) g.sim.tick();
  g.open();
  return g.sim;
}
export function reviveHollow(o) { return wrap(o.s, { ...unpack(CELLF, o.cells, N), wt: dec(o.cells.wt, Float32Array, N) }, unpack(BEEF, o.bees, MAXB), makeRng(o.rng)).sim; }

function wrap(s, cells, bees, rng) {
  const { wax, amt, age, food, T, sc, hs, ps, kind, flora, cap, dirty, cmite: slime, wt: ready } = cells;
  const { crop, load, prot, fat, dev, eo, v, q, born, serial, c: at, pc: was, tm, wait, dir, st, kind: bk, lk, hue, paint, patch, mite: errand } = bees;
  const rnd = rng.next, off = (f) => s.ablate.includes(f);
  let events = [], free = s.free ?? 0;
  const say = (type, o = {}) => { events.push({ type, t: s.t, ...o }); if (events.length > 400) events.shift(); };
  const { reign, crown, daughter } = makeKin({ s, rng }), { bottle, jarOf } = makeCellar({ s, say, reign });
  const country = makeCountry({ s, land, rng, say, bees, rich: K, sprayed() {} }), almanac = makeAlmanac(s, ['mites', 'nectar', 'pollen', 'queen']);
  const occ = new Uint8Array(N), who = new Int16Array(N), next = new Float32Array(N);
  const season = () => (s.t / YEAR) % 1, year = () => Math.floor(s.t / YEAR);

  function spawn(k, c) {
    for (let n = 0; n < MAXB; n++) {
      const i = free; free = (free + 1) % MAXB; if (bk[i] !== NOBEE) continue;
      bk[i] = k; at[i] = was[i] = c; st[i] = IDLE; tm[i] = 3 + rng.int(6); wait[i] = 0; dir[i] = rng.int(6); crop[i] = 0.6; load[i] = 0; fat[i] = 0.7; prot[i] = 0.2; dev[i] = 0; eo[i] = 0.1; q[i] = 0; v[i] = rnd();
      born[i] = s.t; serial[i] = s.serial++; lk[i] = 0; errand[i] = 0; paint[i] = 0; patch[i] = -1; hue[i] = clamp(Math.round(s.genes.hue + 20 * rng.gauss()), 0, 255); if (i >= s.hi) s.hi = i + 1; return i;
    }
    return -1;
  }
  function die(i, how) {
    if (bk[i] === QUEEN) return queenGone(how);
    if (paint[i]) say('marked-end', { serial: serial[i], paint: paint[i], how, days: Math.round((s.t - born[i]) / 8), x: PX[at[i]] / SPAN_X, y: PY[at[i]] / SPAN_Y });
    bk[i] = NOBEE; s.lost++;
  }
  function queenGone(how) { if (s.queen < 0) return; const o = reign(); if (o && !o.end) { o.end = s.t; o.fate = how; } bk[s.queen] = NOBEE; s.queen = -1; s.lone = 0; say('queen-gone', { how, name: o?.name }); }

  // ───────── pots
  const each = (h, fn) => { fn(h); for (let k = 0; k < 6; k++) fn(NB[h * 6 + k]); };
  const set = (h, kd, fl, a, cp, wx, ag) => each(h, (c) => { kind[c] = kd; flora[c] = fl; amt[c] = a; cap[c] = cp; wax[c] = wx; age[c] = ag; if (kd === EMPTY) slime[c] = 0; });
  const level = (h, a) => { if (a < 0.004) set(h, EMPTY, 0, 0, 0, 1, 0); else each(h, (c) => { amt[c] = a; }); };
  function draw(kd, want) { // cerumen and glue are fetched from whatever pot of it stands fullest
    if (s.pool[kd === RESIN ? 'resin' : 'honey'] < want) return false;
    for (let n = 0, h = rng.int(HUBS.length); n < HUBS.length; n++, h = (h + 1) % HUBS.length) { const c = HUBS[h]; if (kind[c] === kd && amt[c] * POT >= want) { level(c, amt[c] - want / POT); s.pool.resin -= want; return true; } }
    return false;
  }
  const kin = (h, kd) => { const r = (h / W) | 0, o = r & 1 ? OD : EV; let n = 0; for (let k = 0; k < 6; k++) { const a = h + o[k], b = a + (((a / W) | 0) & 1 ? OD : EV)[(k + 1) % 6], g = b > 0 && b < N ? HUB[b] : -1; if (g >= 0 && g !== h && kind[g] === kd) n++; } return n; };
  function shelve(i, c, kd) {
    const h = HUB[c]; if (h < 0) return false;
    if (kind[h] === kd && amt[h] < 0.97 && !cap[h]) { const m = Math.min(load[i], (1 - amt[h]) * POT); if (rnd() < m / (amt[h] * POT + m)) each(h, (n) => { flora[n] = lk[i]; }); level(h, amt[h] + m / POT); each(h, (n) => { age[n] *= 0.9; }); load[i] -= m; if (kd === HONEY) s.stored += m; if (load[i] < 0.01) load[i] = 0; return true; }
    if (kind[h] !== EMPTY) return false;
    // like goes beside like; pollen close to the brood, resin close to the door
    const near = kd === POLLEN ? (sc[c] > 1e-4 ? 1 : 0.2) : kd === RESIN ? (DOORD[c] < 15 ? 1 : 0.1) : 0.6, p = (0.02 + 0.10 * kin(h, kd)) * near + 0.0004 * wait[i];
    if (wax[h] >= 1 ? rnd() < 0.3 + p : rnd() < p) { if (wax[h] < 1 && kd !== RESIN) draw(RESIN, 0.12); set(h, kd, lk[i], 0.005, 0, 1, 0); return shelve(i, c, kd); }
    return false;
  }

  // ───────── movement
  function step(i, f, k, noise) {
    const c = at[i], d = dir[i], turn = rnd() < 0.14 ? rng.int(6) : -1; let best = -1e9, bd = d, bc = c;
    for (let j = -1; j < 3; j++) {
      let e; if (j === 2) { if (turn < 0) break; e = turn; } else e = (d + j + 6) % 6;
      const n = NB[c * 6 + e]; if (!OPEN[n] || n === c) continue;
      let p = rnd() * noise + (j === 0 ? 0.25 : 0); const o = occ[n]; if (o) p -= o > 1 ? 1.8 * (o - 1) : 0.5;
      if (f) p += k * (f[n] - f[c]) / (f[c] + 1e-30);
      if (p > best) { best = p; bd = e; bc = n; }
    }
    if (best === -1e9 || best < -2.5) { dir[i] = (d + 1 + rng.int(5)) % 6; return; }
    dir[i] = bd; at[i] = bc; occ[bc]++; who[bc] = i; if (occ[c]) occ[c]--;
  }
  // the hungry hurry up the scent. An emptied pot goes on smelling: a bee at the top of the scent with nothing there walks straight on for a while
  const run = (i, f) => { const c = at[i]; let top = f[c] > 0; for (let k = 0; k < 6; k++) if (f[NB[c * 6 + k]] > f[c]) top = false; if (top) return void (wait[i] = 40); step(i, f, 14, 1); step(i, f, 14, 1); };
  function toDoor(i) { const c = at[i]; let bd = 1e9, e = dir[i]; for (let k = 0; k < 6; k++) { const n = NB[c * 6 + k]; if (!OPEN[n] || n === c) continue; const x = DOORD[n] + rnd() * 1.2 + 0.7 * occ[n]; if (x < bd) { bd = x; e = k; } } const n = NB[c * 6 + e]; dir[i] = e; at[i] = n; occ[n]++; if (occ[c]) occ[c]--; }
  const flyable = () => s.air > 15.5 && s.rain < 0.4;
  const busy = (i, state, n) => { st[i] = state; tm[i] = n; };

  // how many neighbours were sealed lately enough to build against
  function fresh(c) { let n = 0; for (let k = 0; k < 6; k++) { const o = NB[c * 6 + k]; if (kind[o] === BROOD && cap[o] && age[o] > FRESH0 && age[o] < FRESH1) n++; } return n; }
  const bare = (c) => ZONE[c] && kind[c] === EMPTY && !dirty[c];
  function site(c) {
    if (!bare(c) || T[c] < 19 || rnd() > Math.max(0.02, (s.store - 0.09) / 0.2)) return false; const n = fresh(c); if (n > 1) return true; if (n) return rnd() < 0.4;
    if (s.queen < 0 || T[c] < s.core - 0.5 || rnd() > 0.025) return false; // a new comb is begun where it is warmest, with room all round
    for (let k = 0; k < 6; k++) { const e = NB[c * 6 + k]; if (kind[e] === BROOD || kind[NB[e * 6 + k]] === BROOD) return false; } return true;
  }

  function worker(i) {
    const c = at[i];
    switch (st[i]) {
      case IDLE: if (--tm[i] <= 0) busy(i, PATROL, 8 + rng.int(18)); return;
      case PATROL: {
        const d = dev[i], h = HUB[c];
        if (wait[i] > 0 && kind[c] !== (crop[i] < 0.55 ? HONEY : POLLEN)) { wait[i]--; step(i, null, 0, 0.15); return step(i, null, 0, 0.15); }
        if (slime[c] && rnd() < 0.10 * s.genes.hyg) return busy(i, CLEAN, 5);
        if (--tm[i] <= 0) return busy(i, IDLE, 2 + rng.int(6));
        if (crop[i] < 0.35) { if (kind[c] === HONEY && h >= 0) return busy(i, EAT, 3); return run(i, hs); }
        if (d >= 1) {
          if (!flyable()) return step(i, null, 0, 1);
          if (DOORD[c] < 14 || rnd() < 0.5) { errand[i] = choose(); st[i] = EXIT; tm[i] = 120; return; }
          return toDoor(i);
        }
        if (dirty[c] && rnd() < 0.3) return busy(i, CLEAN, 4);
        if (d < 0.62 + s.lift) {
          if (prot[i] < 0.28) { if (kind[c] === POLLEN && !slime[c]) return busy(i, EAT, 3); return run(i, ps); }
          if (crop[i] < 0.55) { if (kind[c] === HONEY) return busy(i, EAT, 3); return run(i, hs); }
          if (kind[c] === BROOD && !cap[c] && food[c] < 1 && !slime[c]) return busy(i, FEED, 3);
          if (site(c)) return busy(i, BUILD, 4);
          return step(i, sc, 3, 1);
        }
        return step(i, null, 0, 1);
      }
      case FEED: if (--tm[i] > 0) return; if (kind[c] === BROOD && !cap[c] && food[c] < 1) { const m = Math.min(0.34, 1 - food[c]); food[c] += m; prot[i] = Math.max(0, prot[i] - m * 0.75); crop[i] -= m * 0.45; } return busy(i, PATROL, 14);
      case BUILD: if (--tm[i] > 0) return; if (bare(c)) { draw(RESIN, 0.014); kind[c] = BROOD; cap[c] = 0; age[c] = 0; food[c] = 0; amt[c] = 1; crop[i] -= 0.05; } return busy(i, PATROL, 14);
      case CLEAN: if (--tm[i] > 0) return; if (slime[c]) { slime[c] = 0; if (HUB[c] >= 0 && kind[c] !== EMPTY) level(HUB[c], amt[c] - 0.12); else if (kind[c] === BROOD) spoil(c); } else dirty[c] = 0; return busy(i, PATROL, 12);
      case EAT: {
        if (--tm[i] > 0) return; const h = HUB[c]; if (h < 0) return busy(i, PATROL, 8);
        if (kind[c] === HONEY) { const m = Math.min(amt[h] * POT, 0.1 * (1 - crop[i])); crop[i] += m * 10; if (cap[h]) each(h, (n) => { cap[n] = 0; }); level(h, amt[h] - m / POT); } else if (kind[c] === POLLEN) { const m = Math.min(amt[h] * POT, 0.1 * (1 - prot[i])); prot[i] += m * 10; level(h, amt[h] - m / POT); }
        return busy(i, PATROL, 16);
      }
      case EXIT: if (!flyable() || crop[i] < 0.25 || --tm[i] <= 0) return busy(i, PATROL, 10); if (DOORD[c] < 1.4) return leave(i); return toDoor(i);
      case UNLOAD: case STORE: case POLLENIN: case RESININ: {
        const kd = st[i] === POLLENIN ? POLLEN : st[i] === RESININ ? RESIN : HONEY; wait[i]++;
        shelve(i, c, kd); if (load[i] <= 0 || tm[i] <= 1) wait[i] = 0; if (load[i] <= 0) return dev[i] >= 1 && patch[i] >= 0 && crop[i] > 0.4 ? busy(i, EXIT, 120) : busy(i, PATROL, 10);
        if (--tm[i] <= 0) { load[i] = 0; return busy(i, PATROL, 10); }
        return kd === RESIN ? step(i, null, 0, 1.5) : step(i, kd === HONEY ? hs : ps, rnd() < 0.5 ? 1.5 : 0, 1.4);
      }
      case RETINUE: case GUARD: case FIGHT: if (--tm[i] <= 0) busy(i, PATROL, 12); return;
      case SWARM: if (DOORD[c] < 1.6) { bk[i] = NOBEE; s.gone = (s.gone ?? 0) + 1; return; } if (--tm[i] < 0) return busy(i, PATROL, 10); return toDoor(i);
    }
  }
  const choose = () => { const p = s.pool, a = 1 / (0.12 + p.honey / 260), b = 1 / (0.12 + p.pollen / 90), c = 0.35 / (0.12 + p.resin / 20), r = rnd() * (a + b + c); return r < a ? 0 : r < a + b ? 1 : 2; };
  const stock = (o, g) => (g === 0 ? o.s : g === 1 ? o.p : o.g ?? 0);
  // Scent marks lead to a patch; the stronger trail draws more than its share, until the flowers are dry
  function leave(i) {
    const g = errand[i]; let sum = 0; st[i] = OUT; wait[i] = 0; patch[i] = -1;
    const w = s.patches.map((o) => { const x = stock(o, g) < 0.25 ? 0 : (0.25 * o.size * (1.2 - o.d) + (off('dancing') ? 0 : o.tr?.[g] ?? 0)) ** 2; sum += x; return x; });
    if (sum > 0) { let r = rnd() * sum, k = 0; for (; k < w.length - 1; k++) { r -= w[k]; if (r <= 0) break; } patch[i] = k; }
    tm[i] = q[i] = Math.round((patch[i] >= 0 ? 6 + 12 * s.patches[patch[i]].d + 2 * rnd() : 12 + 14 * rnd()) * TPS);
  }
  function comeHome(i) {
    at[i] = was[i] = DOORC; dir[i] = 1 + rng.int(2); crop[i] = Math.max(0.05, crop[i] - 0.02);
    if (rnd() < 0.006 + (flyable() ? 0 : 0.03)) return die(i, 'did not come home');
    const o = s.patches[patch[i]], g = errand[i]; if (!o) return busy(i, PATROL, 20);
    const a = stock(o, g), got = K.load * (g === 2 ? 0.8 : 1) * a / (a + K.search);
    if (got < 0.03) { patch[i] = -1; return busy(i, PATROL, 20); }
    if (!off('exhaustion')) { if (g === 0) o.s -= got; else if (g === 1) o.p -= got; else o.g -= got; } o.v += got; s.income += got;
    (o.tr ??= [0, 0, 0])[g] += got / K.load * s.genes.bold ** 2;
    load[i] = got; lk[i] = o.sp; wait[i] = 0; busy(i, [STORE, POLLENIN, RESININ][g], 160);
  }

  function body(i) {
    const c = at[i], dt = 4 * DT; crop[i] -= K.burn * dt * (0.75 + 0.25 * s.genes.thrift) * (st[i] === IDLE ? 0.7 : 1) * (0.55 + 0.45 * Math.min(1, s.store / 0.25)); // lean times are sat out
    if (crop[i] <= 0) { crop[i] = 0; fat[i] -= 0.006 * dt; if (fat[i] <= 0) return die(i, 'starved'); } else if (fat[i] < 0.7) fat[i] += 0.003 * dt;
    if (st[i] === OUT || bk[i] === QUEEN) return;
    if (rnd() < (K.base * (T[c] < 20 ? 0.6 : 1) + 0.000004 * Math.max(0, s.pool.bees - 650)) * dt) return die(i, 'of old age');
    const j = who[NB[c * 6 + rng.int(6)]]; if (j >= 0 && j !== i && bk[j] === WORKER) { const m = (eo[i] + eo[j]) / 2; eo[i] = eo[j] = m; if (Math.abs(crop[i] - crop[j]) > 0.3) { const e = (crop[i] + crop[j]) / 2; crop[i] = crop[j] = e; } }
    if (dev[i] >= 1) eo[i] = 1; else eo[i] *= 0.95;
    dev[i] = clamp(dev[i] + (dev[i] >= 1 ? -dt / K.down : dt / K.up * (1 - eo[i] / 0.62)) * (0.7 + 0.6 * v[i]), 0, 1.3);
  }

  // the workers part for her: she goes straight to where cells stand full and open
  function stalk(i) { const c = at[i]; let bd = dir[i], best = -1; for (let k = 0; k < 6; k++) { const n = NB[c * 6 + k], x = OPEN[n] && n !== c ? ready[n] * (1 + 0.1 * rnd()) + 1e-30 * rnd() : -1; if (x > best) { best = x; bd = k; } } dir[i] = bd; at[i] = NB[c * 6 + bd]; }
  function queen(i) {
    const c = at[i];
    if (st[i] === OUT) { if (--tm[i] > 0) return; at[i] = was[i] = DOORC; s.mated = 1; st[i] = PATROL; say('mated', { name: reign().name }); return; }
    if (!s.mated) { s.qtimer = (s.qtimer ?? 0) + DT; if (s.qtimer > 20 && flyable()) { st[i] = EXIT; if (DOORD[c] < 1.4) { st[i] = OUT; tm[i] = (14 + rng.int(10)) * TPS; } else toDoor(i); return; } return step(i, null, 0, 1.5); }
    const a = (s.t - reign().born) / YEAR; s.vigor = clamp(1.12 - 0.12 * Math.exp(a * 0.62), 0, 1);
    if (!off('succession') && (s.vigor < 0.12 || rnd() < 0.012 * (0.45 - s.vigor))) return queenGone('set aside by the workers');
    if (crop[i] < 0.6) crop[i] += 0.05;
    s.qegg = Math.min(5, s.qegg + DT * K.lay * s.genes.fec * (0.3 + 0.7 * s.vigor));
    let laid = 0;
    for (let k = -1; k < 6 && s.qegg >= 1; k++) { const n = k < 0 ? c : NB[c * 6 + k]; if (kind[n] === BROOD && !cap[n] && food[n] >= 0.99) { cap[n] = 1; age[n] = 0; s.qegg--; laid++; } }
    for (let k = 0; k < 6; k++) { const j = who[NB[c * 6 + k]]; if (j >= 0 && bk[j] === WORKER && (st[j] === IDLE || st[j] === PATROL) && rnd() < 0.2) { st[j] = RETINUE; tm[j] = 4 + rng.int(5); dir[j] = (k + 3) % 6; } }
    st[i] = laid ? LAY : PATROL; for (let n = laid ? 1 : 3; n; n--) stalk(i);
  }

  // ───────── cells
  function spoil(c) { kind[c] = EMPTY; cap[c] = 0; food[c] = age[c] = amt[c] = 0; slime[c] = 0; dirty[c] = 1; }
  function scan() {
    const dt = 4 * DT;
    for (let c = W + 1 + (s.k & 3); c < N - W; c += 4) {
      if (!OPEN[c]) continue;
      if (kind[c] === BROOD) {
        if (cap[c]) { age[c] += dt * clamp((T[c] - 13) / 15, 0.1, 1.15); if (T[c] > 40) amt[c] -= 0.02 * dt; if (amt[c] <= 0) { spoil(c); continue; } if (age[c] >= LIFE) { spoil(c); s.raised++; spawn(WORKER, c); } }
        else if ((amt[c] -= dt / 110) <= 0) spoil(c);
      } else if (HUB[c] === c) {
        age[c] += dt; const a = age[c]; each(c, (n) => { age[n] = a; });
        if (kind[c] === HONEY && !cap[c] && amt[c] > 0.9 && a > 40) each(c, (n) => { cap[n] = 1; });
        if (kind[c] === EMPTY && wax[c] >= 1 && a > 260) set(c, EMPTY, 0, 0, 0, 0, 0);
      }
      if (slime[c]) {
        if (HUB[c] >= 0) level(HUB[c], amt[c] - 0.004 * dt); else if (kind[c] === BROOD) { amt[c] -= 0.03 * dt; if (amt[c] <= 0) spoil(c); }
        if (kind[c] === EMPTY) { slime[c] = 0; if (rnd() < 0.05) beetle(c); } else if (rnd() < 0.022 * dt * (0.5 + s.cloud)) { const n = NB[c * 6 + rng.int(6)]; if (kind[n] === BROOD || kind[n] === POLLEN) slime[n] = 1; }
      }
    }
  }
  function smell(f, src, k) {
    for (let r = 1; r < R - 1; r++) { const o = r & 1 ? OD : EV, a = o[1], b = o[2], d = o[4], e = o[5]; for (let c = r * W + 1, end = c + COLS; c < end; c++) if (OPEN[c]) { const x = src(c); next[c] = x || k * (f[c - 1] + f[c + 1] + f[c + a] + f[c + b] + f[c + d] + f[c + e]); } }
    for (let c = W; c < N - W; c++) if (OPEN[c]) f[c] = next[c];
  }
  function fields() {
    const k = s.k & 3;
    if (k === 0) smell(sc, (c) => (kind[c] === BROOD ? (!cap[c] && food[c] < 1 ? 1 : 0) : ZONE[c] && !dirty[c] && fresh(c) > 1 ? 0.7 : 0), 0.147);
    else if (k === 1) smell(ready, (c) => (kind[c] === BROOD && !cap[c] ? (food[c] >= 0.99 ? 1 : 1e-6) : 0), 0.125);
    else if (k === 2) smell(hs, (c) => (kind[c] === HONEY ? 1 : 0), 0.158); else smell(ps, (c) => (kind[c] === POLLEN ? 1 : 0), 0.158);
    if ((s.k & 15) === 0) { s.core += (s.air + 3 + 6 * Math.min(1, s.pool.bees / 700) - s.core) * 0.03; for (let c = W; c < N - W; c++) if (OPEN[c]) T[c] = s.air + 1 + (s.core - s.air - 1) * Math.exp(-(((PX[c] - 31.2) / 20) ** 2 + ((PY[c] - 15) / 14) ** 2)); }
  }

  // ───────── small hive beetles: they come for the pollen, and are buried alive in resin
  function beetle(c) { if (s.beetles.length < 16) s.beetles.push({ id: s.serial++, x: PX[c], y: PY[c], a: rnd() * 6.28, stuck: 0, t: 0 }); }
  const under = (x, y) => { const r = Math.round((y - 0.577) / 0.8660254) + 1, c = r * W + 1 + Math.round(x - 0.5 - 0.5 * (r & 1)); return c > 0 && c < N && OPEN[c] ? c : -1; };
  function hunt() {
    if (flyable() && rnd() < 0.03 * clamp((s.air - 14) / 10, 0, 1.3) * (0.5 + s.cloud)) { beetle(DOORC); if (!s.flags.ybeetle) { s.flags.ybeetle = 1; say('beetle', {}); } }
    for (let k = s.beetles.length - 1; k >= 0; k--) {
      const b = s.beetles[k];
      if (b.stuck >= 1) { if ((b.t += DT) > 420) s.beetles.splice(k, 1); continue; }
      const c = under(b.x, b.y); if (c < 0) { s.beetles.splice(k, 1); continue; }
      b.a += 0.5 * rng.gauss(); if (rnd() < 0.3) { let e = -1, bs = 0; for (let j = 0; j < 6; j++) { const n = NB[c * 6 + j]; if (ps[n] > bs) { bs = ps[n]; e = j; } } if (e >= 0) b.a += 0.5 * Math.sin(-e * Math.PI / 3 - b.a); }
      const nx = b.x + Math.cos(b.a) * 0.42, ny = b.y + Math.sin(b.a) * 0.42, on = under(nx, ny), sits = kind[c] === POLLEN || kind[c] === BROOD;
      if (on < 0) b.a += 2.4; else if (!sits || rnd() < 0.35) { b.x = nx; b.y = ny; }
      for (let j = -1; j < 6; j++) { const w = who[j < 0 ? c : NB[c * 6 + j]]; if (w < 0 || bk[w] !== WORKER || st[w] === OUT || st[w] === FIGHT || rnd() > 0.018 * s.genes.hyg) continue; st[w] = FIGHT; tm[w] = 5; s.alarm = Math.min(1, s.alarm + 0.012); if (j >= 0) dir[w] = (j + 3) % 6; if (draw(RESIN, 0.10)) { b.stuck += 0.14; if (b.stuck >= 1) { s.stuck++; b.t = 0; if (!s.flags.ystuck) { s.flags.ystuck = 1; say('stuck', { x: b.x / SPAN_X, y: b.y / SPAN_Y }); } } } else b.a += 1; }
      if (b.stuck < 1 && sits && (b.t += DT) > 22) { b.t = 0; slime[c] = 1; if (!s.flags.yslime) { s.flags.yslime = 1; say('slime', { x: b.x / SPAN_X, y: b.y / SPAN_Y }); } if (rnd() < 0.4) s.beetles.splice(k, 1); }
    }
  }

  function census() {
    let b = 0, br = 0, h = 0, po = 0, re = 0, w = 0, sl = 0, edge = 0, capped = 0, nectar = 0, young = 0;
    for (let i = 0; i < s.hi; i++) if (bk[i] !== NOBEE) { b++; if (dev[i] < 0.62) young++; }
    for (let c = W; c < N - W; c++) { if (!OPEN[c]) continue; const k = kind[c]; if (slime[c]) sl++; if (k === BROOD) { br++; w++; if (!cap[c]) edge++; } else { if (wax[c] > 0.5) w++; if (k === HONEY) { h += amt[c]; if (cap[c]) capped++; } else if (k === POLLEN) po += amt[c]; else if (k === RESIN) re += amt[c]; } }
    for (const o of s.patches) nectar += o.s; let live = 0; for (const o of s.beetles) if (o.stuck < 1) live++;
    return { bees: b, brood: br, honey: h, pollen: po, resin: re, warmth: s.core, mites: b ? 100 * (sl + live) / b : 0, comb: w, nectar, larvae: br, capped, edge, slime: sl, young };
  }
  function notices() {
    const p = season(), m = census(); almanac.note({ ...m, queen: s.queen >= 0 && s.mated ? 100 * s.vigor : 0 }); const once = (k, cond, o = {}) => { if (cond && !s.flags[k]) { s.flags[k] = 1; say(k.slice(1), o); } };
    s.pool = { honey: m.honey, pollen: m.pollen, resin: m.resin, bees: m.bees }; s.store = m.honey / (m.bees + 100);
    s.lift = 0.38 * clamp(1 - m.young / (0.08 * m.bees + 1), 0, 1); // with hardly any young bees left, older ones turn nurse again
    for (const o of s.patches) if (o.tr) for (let g = 0; g < 3; g++) o.tr[g] *= Math.exp(-K.trail * 8);
    once('yflow', s.income > 26); once('ydearth', p > 0.1 && s.income < 1); s.income *= 0.9;
    once('ygum', m.resin < 1.5, {}); once('ycold', s.core < 21, {}); if (m.slime > 30) once('yrot', true, { n: m.slime });
    if (m.bees > (s.record ?? 420) * 1.04) { s.record = m.bees; say('record', { bees: m.bees }); }
    s.cross = Math.min(1, (s.queen < 0 ? 0.4 : 0) + Math.min(0.5, 0.01 * m.slime) + 0.95 * clamp((0.36 - s.store) / 0.12, 0, 1));
    if (s.queen < 0) { s.lone += 8; if (s.lone > 48 && !off('succession')) { const o = reign(); crown(daughter(s.genes), o?.n ?? 0, 'raised here'); s.mated = 0; s.qtimer = 0; let c = under(31, 15); s.queen = spawn(QUEEN, c); if (s.queen >= 0) { st[s.queen] = PATROL; say('queen-born', { name: reign().name, x: 0.5, y: 0.45 }); } } }
    // a strong nest stocks a second hollow, then sends a daughter there with part of the bees
    else if (m.bees > 560 && m.honey > 170 && p > 0.48 && p < 0.98 && s.t - s.budAt > 0.8 * YEAR && !off('swarming') && rnd() < 0.015 * s.genes.swarm ** 2) {
      s.budAt = s.t; let n = 0; for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && st[i] !== OUT && rnd() < 0.34) { st[i] = SWARM; tm[i] = 200; load[i] = 0; n++; }
      const o = reign(); o.swarms++; s.wild.push({ name: o.name, n: o.n, g: daughter(s.genes), t: s.t, land: 'hollow' }); if (s.wild.length > 6) s.wild.shift(); say('bud', { bees: n, name: o.name });
    }
    if (m.bees < 130 && flyable() && rnd() < 0.2) { for (let i = 0; i < 160; i++) { const j = spawn(WORKER, DOORC); if (j >= 0) { dev[j] = 1.2 * rnd(); prot[j] = 0.8; crop[j] = 1; } } say('help', {}); }
  }

  function tick() {
    s.t += DT; s.k++;
    if ((s.k & 3) === 0) { country.sky(); s.alarm += (s.cross - s.alarm) * 0.02; }
    if (s.k % (YEAR * TPS) === 0) country.newYear();
    occ.fill(0); who.fill(-1); while (s.hi > 0 && bk[s.hi - 1] === NOBEE) s.hi--;
    for (let i = 0; i < s.hi; i++) { if (bk[i] === NOBEE || st[i] === OUT) continue; const c = at[i]; was[i] = c; if (occ[c] < 9) occ[c]++; who[c] = i; }
    fields(); scan();
    for (let i = 0; i < s.hi; i++) {
      if (bk[i] === NOBEE) continue;
      if (((i + s.k) & 3) === 0) { body(i); if (bk[i] === NOBEE) continue; }
      if (bk[i] === QUEEN) queen(i); else if (st[i] === OUT) { if (--tm[i] <= 0) comeHome(i); } else worker(i);
    }
    hunt(); if ((s.k & 15) === 0) notices();
  }

  function found(genes, line, t) {
    bk.fill(NOBEE); T.fill(26); s.core = 27; for (let c = 0; c < N; c++) if (!OPEN[c]) kind[c] = WALL;
    land.flora.forEach((sp, k, a) => s.patches.push(newPatch(sp, clamp(((k + 0.5) / a.length * 3.7) % 0.92 + 0.04 + 0.04 * rng.gauss(), 0.04, 0.96), 0.2 + 0.7 * ((k * 0.618) % 1), rng.range(0.95, 1.35), 1, rng.int(1e6))));
    s.patches.push(newPatch(F.cadaghi, 0.3, 0.3, 1.1, 1, 7));
    s.t = t; s.k = Math.round(s.t * TPS); s.pool.bees = 360;
    // one to three arms, wound by whoever lived here before
    const arms = 1 + rng.int(3), sgn = rnd() < 0.5 ? -1 : 1;
    for (let c = 0; c < N; c++) if (ZONE[c]) { const x = PX[c] - 31.2, y = (PY[c] - 15) * 1.25, r = Math.hypot(x, y), u = ((r / 8.5 + sgn * arms * Math.atan2(y, x) / 6.2832) % 1 + 1) % 1; if (u < 0.84 && r > 1.2) { kind[c] = BROOD; cap[c] = 1; amt[c] = 1; food[c] = 1; age[c] = u / 0.84 * LIFE; } }
    HUBS.forEach((h) => { const r = rnd(), e = Math.hypot(PX[h] - 31.2, PY[h] - 15), kd = DOORD[h] < 11 ? RESIN : e < 21 + 3 * Math.sin(PY[h] * 0.3) ? (r < 0.75 ? POLLEN : -1) : r < 0.7 ? HONEY : -1; if (kd >= 0) set(h, kd, kd === RESIN ? F.cadaghi : kd === POLLEN ? F.wattle : F.macadamia, 0.4 + 0.6 * r, 0, 1, 0); });
    crown(genes ?? { fec: 1, swarm: 1, hyg: 1, thrift: 1, bold: 1, hue: rng.range(70, 170) }, line, 'found in the log');
    s.queen = spawn(QUEEN, under(31, 15));
    for (let i = 0; i < 380; i++) { const c = under(31.2 + 9 * rng.gauss(), 15 + 7 * rng.gauss()); const j = spawn(WORKER, c < 0 ? under(31, 15) : c); dev[j] = 1.2 * rnd(); prot[j] = 0.6; }
  }

  // ───────── hands
  const free_ = (id) => s.owned.includes(id), N01 = (a) => (Number.isFinite(a) ? clamp(a, 0, 1) : NaN), PRICE = { paint: 0, sheet: 1, queen: 4 };
  function actions() {
    const a = [{ id: 'harvest', label: 'Open pots', cost: 0, ready: s.alarm < 0.8 }, { id: 'shoo', label: 'Pick a beetle off', cost: 0, ready: s.beetles.some((b) => b.stuck < 1) }, { id: 'feed', label: 'Pour a jar back', cost: 1, ready: s.purse >= 1 }];
    for (const id of CANDO) if (!free_(id)) a.push({ id: 'get:' + id, label: 'Trade for ' + TOOL[id].label.toLowerCase(), cost: TOOL[id].cost, ready: s.purse >= TOOL[id].cost });
    else a.push({ id, label: { paint: 'Marking paint', sheet: 'Start a comb', queen: 'Queen cage' }[id], cost: PRICE[id], ready: s.purse >= PRICE[id] && (id !== 'queen' || s.wild.length > 0) });
    return a;
  }
  function act(id, o = {}) {
    if (typeof id !== 'string') return false; o = o && typeof o === 'object' ? o : {};
    const x = N01(o.x) * SPAN_X, y = N01(o.y) * SPAN_Y; let x2 = N01(o.x2 ?? o.x) * SPAN_X, y2 = N01(o.y2 ?? o.y) * SPAN_Y;
    if (id.startsWith('get:')) { const t = TOOL[id.slice(4)]; if (!t || !CANDO.includes(t.id) || free_(t.id) || s.purse < t.cost) return false; s.purse -= t.cost; s.owned.push(t.id); say('unlock', { id: t.id, label: t.label }); return true; }
    if (CANDO.includes(id) && !(free_(id) && s.purse >= PRICE[id])) return false;
    if (id === 'queen') { const w = s.wild[Number.isInteger(o.line) && o.line >= 0 && o.line < s.wild.length ? o.line : s.wild.length - 1]; if (!w) return false; s.purse -= PRICE.queen; const c = s.queen >= 0 ? at[s.queen] : under(31, 15); queenGone('taken away'); crown(daughter(w.g), w.n, 'brought in a cage'); s.mated = 1; s.queen = spawn(QUEEN, c); if (s.queen >= 0) st[s.queen] = PATROL; say('queen-caged', { name: reign().name }); return s.queen >= 0; }
    if (Number.isNaN(x + y)) return false; if (Number.isNaN(x2 + y2)) { x2 = x; y2 = y; }
    if (id === 'shoo') { let k = -1, bd = 9; s.beetles.forEach((b, j) => { const d = (b.x - x) ** 2 + (b.y - y) ** 2; if (b.stuck < 1 && d < bd) { bd = d; k = j; } }); if (k < 0) return false; s.beetles.splice(k, 1); return true; }
    if (id === 'harvest') return cut(x, y, x2, y2);
    if (id === 'paint') { let best = -1, bd = 5, n = 0; for (let i = 0; i < s.hi; i++) { if (bk[i] === NOBEE) continue; if (paint[i]) { n++; continue; } if (st[i] === OUT) continue; const d = (PX[at[i]] - x) ** 2 + (PY[at[i]] - y) ** 2; if (d < bd) { bd = d; best = i; } } if (best < 0 || n >= 8) return false; s.paints = ((s.paints ?? 0) % 5) + 1; paint[best] = s.paints; say('marked', { serial: serial[best], paint: s.paints }); return true; }
    const c = under(x, y); if (c < 0) return false;
    // a few sealed cells pressed in place: a second centre for the comb to turn about
    if (id === 'sheet') { let room = 0; for (let n = 0; n < N; n++) if (ZONE[n] && (PX[n] - PX[c]) ** 2 + (PY[n] - PY[c]) ** 2 < 2.4) { if (kind[n] !== EMPTY) return false; room++; } if (room < 5) return false; s.purse--; for (let k = -1; k < 6; k++) { const n = k < 0 ? c : NB[c * 6 + k]; if (ZONE[n]) { kind[n] = BROOD; cap[n] = 1; amt[n] = food[n] = 1; age[n] = FRESH0; dirty[n] = 0; } } return true; }
    if (id === 'feed') { if (s.purse < 1) return false; let h = -1, bd = 40; for (const e of HUBS) if (kind[e] === EMPTY) { const d = (PX[e] - x) ** 2 + (PY[e] - y) ** 2; if (d < bd) { bd = d; h = e; } } if (h < 0) return false; s.purse--; const j = jarOf(o.jar); set(h, HONEY, j?.parts[0][0] ?? F.macadamia, 1, 0, 1, 0); s.fed = (s.fed ?? 0) + 1; say('fed', { x: x / SPAN_X, y: y / SPAN_Y }); return true; }
    return false;
  }
  // the knife opens sealed pots; drawn through brood it breaks the growing edge, and a broken edge curls up at both ends
  function cut(x, y, x2, y2) {
    if (s.alarm >= 0.8) return false; const L = Math.hypot(x2 - x, y2 - y), mx = 9; if (L > mx) { x2 = x + (x2 - x) * mx / L; y2 = y + (y2 - y) * mx / L; }
    const dx = x2 - x, dy = y2 - y, LL = dx * dx + dy * dy || 1e-9; let got = 0, n = 0;
    for (let c = W; c < N - W; c++) {
      if (!OPEN[c] || (kind[c] !== BROOD && !cap[c])) continue; const u = clamp(((PX[c] - x) * dx + (PY[c] - y) * dy) / LL, 0, 1); if ((PX[c] - x - u * dx) ** 2 + (PY[c] - y - u * dy) ** 2 > 1.1) continue;
      if (kind[c] === BROOD) { spoil(c); n += 4; } else { const h = HUB[c], m = amt[h] * POT; s.pot[flora[h]] += m; got += m; n += 2; set(h, EMPTY, 0, 0, 0, 0, 0); }
    }
    if (!n) return false; s.cut += got; s.alarm = Math.min(1, s.alarm + 0.03 + 0.012 * n); bottle(); return true;
  }

  function shock(name) {
    if (name === 'bear') { const px = rng.range(0.2, 0.8) * SPAN_X; for (let c = W; c < N - W; c++) if (OPEN[c] && Math.abs(PX[c] - px) < 8) { if (HUB[c] >= 0) set(HUB[c], EMPTY, 0, 0, 0, 0, 0); else if (kind[c] === BROOD) spoil(c); } for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && Math.abs(PX[at[i]] - px) < 8 && rnd() < 0.5) bk[i] = NOBEE; say('bear', { x: px / SPAN_X }); } else if (name === 'spray') { for (let i = 0; i < s.hi; i++) if (bk[i] === WORKER && dev[i] > 0.9 && rnd() < 0.85) bk[i] = NOBEE; say('spray', {}); } else if (name === 'frost') { s.air = 2; s.snap = 50; for (const o of s.patches) { o.frost = 0.9; o.s *= 0.1; o.p *= 0.1; } say('frost', {}); } else if (name === 'regicide') queenGone('killed');
    s.alarm = 1;
  }

  const sim = {
    geo: land.geo, land: 'hollow', s, cells, bees, tick, census, shock, actions, act, season, year, describePot: () => describe(s.pot.map((e) => e + 1e-9)),
    metrics() { const m = census(); return { bees: m.bees, brood: m.brood, honey: m.honey, pollen: almanac.mean('pollen'), warmth: m.warmth, mites: almanac.mean('mites'), comb: m.comb, nectar: almanac.mean('nectar'), temper: 100 * s.alarm, queen: almanac.mean('queen'), resin: m.resin }; },
    drainEvents() { const e = events; events = []; return e; },
    progress: () => ({ score: (s.raised - (s.raised0 ?? 0)) / 20 + (s.stored - (s.stored0 ?? 0)) / 10 + s.jarCount * 6, unlocks: s.owned.slice(), collection: s.labels.length + s.qcount }),
    pack() { s.free = free; return { s, rng: rng.state(), cells: { ...pack(CELLF, cells), wt: enc(ready) }, bees: pack(BEEF, bees) }; },
  };
  return { sim, found, open() { events = []; s.raised0 = s.raised; s.stored0 = s.stored; } };
}
