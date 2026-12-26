// One ground: its fields, woods, towns, weather and office. What the water itself does is in bends, forks or mouths.
import { makeRng } from '../../shared/rng.js';
import { W, bytes } from './river.js';
import { makeValley, MX, MY, CELL, NX, NY, NC } from './valley.js';
import { riverName, lakeName, townName } from './names.js';
import { SUBJECTS, plateTitle } from './subjects.js';
import { inspect } from './inspect.js';
import { route, round, coarse, CX, CY } from './route.js';
import { M, FIELDS, clamp, cellAt, pack, squeeze } from './field.js';
import { GROUNDS } from './grounds.js';
import { UNLOCKS } from './unlocks.js';
import { makeBends } from './bends.js';
import { makeForks } from './forks.js';
import { makeMouths, SEA } from './mouths.js';

const STRIPS = 16, STRIP = NC / STRIPS;
const TOWNS = 16, LAKES = 40;
const STALE = 172800;                      // years for a plate to go out of date: the river has moved on, and it sells less
const OPEN = 0.45;                           // a lake this full of silt is a marsh
const WATERS = { valley: makeBends, forks: makeForks, mouths: makeMouths };
// carried from sheet to sheet by the surveyor
export const PURSE = ['ink', 'earned', 'owned', 'plates', 'plateNo', 'fulfilled', 'sales', 'named', 'trips', 'news'];

export function makeSheet(s, f, rng, purse, forces) {
  for (const k of PURSE) Object.defineProperty(s, k, { get: () => purse[k], set: (v) => { purse[k] = v; }, enumerable: false, configurable: true });
  const G = GROUNDS[s.kind], valley = makeValley(s.seed, s.kind), kept = (k) => s.trunk?.kind === k;
  const { veg, fert, clay, rise, farm, willow, levee, dist } = f;
  const { upland, soil } = valley;
  const off = Object.fromEntries(forces.map((k) => [k, s.ablate.includes(k)]));
  const wet = new Uint16Array(NC);           // open water of lakes, derived
  const depth = new Float32Array(NC);        // last flood, for the view and notes only
  const scorch = new Float32Array(NC).fill(-1e6); // last fire, for the view
  const head = new Float32Array(NC);
  const buckets = Array.from({ length: 160 }, () => []);
  let events = [];

  const emit = (type, e = {}) => { if (s.t > 0) events.push({ type, t: s.t, ...e }); };
  const note = (text) => { if (s.t > 0) { s.notes.push({ t: s.t, text }); if (s.notes.length > 9) s.notes.shift(); } };
  const earn = (v) => { s.ink += v; s.earned += v; };
  const has = (u) => s.owned.includes(u) && G.tools.includes(u);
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
    const slow = G.grow / 170 * (kept('cane') ? 2 : 1) * dt, reed = ((M * dt) / 420) | 0, bank = ((M * dt) / (kept('mason') ? 1440 : 480)) | 0, self = kept('slips');
    for (let c = from; c < to; c++) {
      if (upland[c]) { if (willow[c]) willow[c] = 0; continue; }
      if (dist[c] < 7) {
        veg[c] = 0; farm[c] = 0; willow[c] = 0; levee[c] = 0; clay[c] >>= 1; fert[c] = Math.max(fert[c], G.loam);
        continue;
      }
      if (water.covers(c)) {
        veg[c] >>= 1; farm[c] = 0; clay[c] = 0; fert[c] = G.loam;
        if (willow[c]) willow[c] -= Math.min(willow[c], reed);
        if (levee[c]) levee[c] -= Math.min(levee[c], 3 * bank);
        continue;
      }
      const v = veg[c] / M, fr = farm[c] / M, ft = fert[c] / M;
      const x = c % NX, near = ((x ? veg[c - 1] : 0) + (x < NX - 1 ? veg[c + 1] : 0) + (c >= NX ? veg[c - NX] : 0) + (c < NC - NX ? veg[c + NX] : 0)) / (4 * M);
      const up = slow * (0.25 + ft) * (v + 0.22 * near + 0.015) * (1 - v) * (1 - fr) * (1 - wet[c] / M);
      const down = off.axe ? 0 : (dt / 45) * fr * v;
      veg[c] = clamp(Math.round((v + up - down) * M), 0, M);
      root += up; axe += down;
      if (fr) {
        const w = off.wear ? 0 : (dt / 480) * fr * ft;
        worn += w;
        fert[c] = clamp(Math.round((ft - w) * M), 0, M);
        farm[c] = Math.max(0, farm[c] - Math.ceil((dt / 500) * M * (0.15 + 0.85 * fr) * 0.5));
      } else if (ft > G.lean + 0.03) { const w = Math.ceil((dt / 1800) * (ft - G.lean) * M); worn += w / M; fert[c] -= w; }
      if (clay[c]) clay[c] -= Math.min(clay[c], 1 + ((clay[c] * dt) / 8000 | 0));
      if (G.fade && rise[c]) rise[c] -= Math.min(rise[c], 1 + ((rise[c] * dt) / G.fade | 0));
      if (willow[c]) willow[c] -= Math.min(willow[c], reed);
      else if (self && dist[c] < 34 && rng.chance(0.03) && Math.max(x ? willow[c - 1] : 0, x < NX - 1 ? willow[c + 1] : 0, c >= NX ? willow[c - NX] : 0, c < NC - NX ? willow[c + NX] : 0) > 1400) willow[c] = M;
      if (levee[c]) levee[c] -= Math.min(levee[c], bank);
    }
    flowIn('root', root); flowIn('axe', axe); flowIn('worn', worn);
  }

  function survey() { // distance from the channel, by two chamfer passes
    dist.fill(M);
    water.each((x, y) => { const c = cellAt(x, y); if (c >= 0) dist[c] = 0; });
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
    water.each((wx, wy, share) => {
      const c = cellAt(wx, wy);
      if (c < 0) return;
      const x = c % NX, held = Math.max(levee[c], x ? levee[c - 1] : 0, x < NX - 1 ? levee[c + 1] : 0, c >= NX ? levee[c - NX] : 0, c < NC - NX ? levee[c + NX] : 0) / M;
      surge = Math.min(9, surge * 0.985 + 0.22 * held * mag);
      const h = Math.min(38, base * (share < 1 ? 0.5 + Math.sqrt(share) : 1) + surge * (1 - held));
      if (h > head[c]) { head[c] = h; const q = (h * 4) | 0; buckets[q].push(c); top = Math.max(top, q); }
    });
    const load = Math.min(0.9, G.silt * (kept('flour') ? 1.5 : 1) * Math.min(mag, 3.2) ** 1.6); // the hills have only so much to give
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
          if (upland[e] || depth[e] || water.covers(e)) continue;
          let cost = 0.8 + (2.4 / M) * rise[e] + (0.35 / M) * veg[e];
          if (levee[e]) { // a dyke holds until the water stands well above it
            if (h > 5 + (13 * levee[e]) / M) { levee[e] = 0; fert[e] = M; rise[e] = Math.min(M, rise[e] + 600); emit('breach', { x: (x + 0.5) * CELL, y: (((c / NX) | 0) + 0.5) * CELL }); } else cost += 60;
          }
          const left = h - cost;
          if (left > head[e]) { head[e] = left; if (left >= 0.25) buckets[(left * 4) | 0].push(e); }
        }
        if (dist[c] < 7) continue;
        cover++;
        const k = Math.min(1, h / 7), silt = load * k * (1 - fert[c] / M);
        laid += silt;
        fert[c] += (silt * M) | 0;
        if (G.lay) rise[c] = Math.min(M, rise[c] + ((G.lay * k * (1 - rise[c] / M)) | 0));
        if (h > 9) veg[c] -= (veg[c] * G.strip * mag) | 0;
      }
    }
    water.flood(mag);
    s.flood.cover = cover / valley.floor;
    flowIn('silt', laid);
    for (const l of s.lakes) { const c = cellAt(l.x, l.y); if (c >= 0 && depth[c] && l.fill < 1) l.fill = Math.min(1, l.fill + 0.003 * Math.min(8, depth[c]) * (l.beaver ? 0.4 : 1)); }
    soak();
    for (const t of s.towns) { const c = cellAt(t.x, t.y), h = depth[c]; if (h) { const lose = t.pop * Math.min(0.5, 0.035 * h); t.pop -= lose; s.adrift += lose * 0.6; flowIn('lost', lose); t.soaked = s.t; } }
    if (mag > 2.6) { emit('flood', { mag, cover: s.flood.cover }); note(`Great flood. ${Math.round(100 * s.flood.cover)} parts in a hundred of the bottoms under water.`); }
    else emit('freshet', { mag, cover: s.flood.cover });
    water.burst(mag);
  }

  function addLake(lost, cause, w = 0) {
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
    const l = { id: s.id++, name: fresh((g) => lakeName(g, s.kind), s.lakes), known: s.t <= 0, born: s.t, p, len, fill: 0, x: p[m], y: p[m + 1], cx: (cx * 2) / p.length, cy: (cy * 2) / p.length, cause, beaver: 0 };
    if (w) l.w = Math.round(w * 10) / 10;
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
      if (rng.chance(0.02) && s.lakes.filter((q) => q.beaver).length < (kept('beavers') ? 14 : 7)) {
        const q = s.lakes.find((q) => !q.beaver && q.fill < OPEN && Math.hypot(q.cx - l.cx, q.cy - l.cy) < 330);
        if (q) { q.beaver = s.t; emit('beavers', { x: q.x, y: q.y }); note(`Beavers have reached ${q.name}.`); }
      }
      for (let n = 0; n < 6; n++) { const c = cellAt(l.x + rng.range(-60, 60), l.y + rng.range(-60, 60)); if (c >= 0) { willow[c] >>= 1; veg[c] -= veg[c] >> 5; } }
    } else l.fill += (LAKES / G.lakeLife) * Math.pow(420 / Math.max(150, l.len), 0.45) * (1 + 0.4 * (l.sluiced ?? 0)) * (off.roots ? 1 : 1 + (Math.max(0, live.lakes() - 19) / 8) ** 2); // reeds root from lake to lake
    // the river may take a lake back
    let near = 0;
    for (let k = 0; k < l.p.length; k += 2) {
      const c = cellAt(l.p[k], l.p[k + 1]);
      if (c < 0) continue;
      if (dist[c] < 8 || water.covers(c)) near++;
      else if (!off.clay) { const v = Math.min(M, l.fill * M); if (clay[c] < v) clay[c] = v; for (const e of [c - 1, c + 1, c - NX, c + NX]) if (e >= 0 && e < NC && clay[e] < v / 2 && dist[e] >= 8) clay[e] = v / 2; }
    }
    const eaten = near / (l.p.length / 2);
    if (l.fill >= 1 || (eaten > 0.34 && s.t - l.born > 60)) {
      s.lakes.splice(i, 1);
      if (l.known || l.fill < 1) {
        if (l.fill >= 1) { s.count.silted++; emit('silted', { x: l.x, y: l.y }); note(`${l.name} has silted up. Cattle graze it.`); }
        else { const lost = water.covers(cellAt(l.x, l.y)); emit('retaken', { x: l.x, y: l.y }); note(!lost ? `The river has taken ${l.name} back.` : s.kind === 'forks' ? `The ice has gone over ${l.name}.` : `${l.name} is part of the sea.`); }
      }
    }
    soak();
  }


  // What it costs water to cross each coarse cell: height, clay, chance and timber.
  const step = new Float32Array(CX * CY);
  function terrain(high, stiff, luck, wood) {
    for (let c = 0; c < CX * CY; c++) {
      const g = ((c / CX) | 0) * 2 * NX + (c % CX) * 2, at = Math.max(rise[g], rise[g + 1], rise[g + NX], rise[g + NX + 1]) / M;
      step[c] = (upland[g] || upland[g + NX + 1]) ? 60 : 1 + high * at + stiff * clay[g] / M + luck * rng.next() * rng.next() + wood * veg[g] / M;
    }
    return step;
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
    if (water.covers(c0) || (d < 10 && !(upland[c0] && valley.rock(t.x, t.y) > 0.95))) {
      s.adrift += t.pop * 0.6; flowIn('lost', t.pop);
      s.towns.splice(s.towns.indexOf(t), 1);
      s.sites.push({ name: t.name, x: t.x, y: t.y, t: s.t, pop: Math.round(t.pop), born: t.born });
      if (s.sites.length > 9) s.sites.shift();
      s.count.drowned++;
      emit('drowned', { x: t.x, y: t.y, name: t.name });
      note(water.covers(c0) ? (s.kind === 'forks' ? `The ice has gone over ${t.name}.` : `The sea has come in over ${t.name}.`) : `${t.name} went into the river, all ${s.t - t.born} years of it.`);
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
        if (r > R || upland[c] || water.covers(c) || dist[c] < 14 || wet[c] > 400 || farm[c] > 3000 || guarded(x, y)) continue;
        const v = fert[c] / M - 0.045 * r + 0.2 * (farm[c] ? 1 : 0);
        if (v > bv) { bv = v; best = c; }
      }
      if (best < 0) break;
      area += 1 - farm[best] / M; farm[best] = M;
    }
    if (t.pop > 300 && rng.chance((t.pop / 3000) ** 2 * (1 + (live.souls() / 4500) ** 2))) { // crowding breeds fever, and boats carry it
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
    const r = 12, bite = Math.min(0.6, pop / 480);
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
    if ((upland[c] && valley.rock(x, y) > 0.97) || water.covers(c)) return -1;
    const d = dist[c];
    if (d < 24 || d > 9 * W) return -1;
    for (const t of s.towns) if ((t.x - x) ** 2 + (t.y - y) ** 2 < 150 * 150) return -1;
    return (upland[c] ? 0.62 : fert[c] / M) - Math.abs(d - 4.2 * W) / (22 * W);
  }
  function settle() {
    s.adrift *= 0.9975;
    if (s.towns.length >= TOWNS || !rng.chance(((kept('families') ? 2.5 : 1) * 0.0026 + s.adrift / 52000) * Math.exp((6 - s.towns.length) / 3) + 0.05 * Math.exp(-live.souls() / 240))) return;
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
  function works() {
    if (s.wrecks.length && s.t - s.wrecks[0].t > 900) s.wrecks.shift();
    for (const b of s.bridges) {
      const c = cellAt(b.x, b.y);
      b.dry = dist[c] > 2.4 * W;
      if (!(s.t % 16)) for (const t of s.towns) if (Math.hypot(t.x - b.x, t.y - b.y) < 260) t.trade += b.dry ? 0 : 0.035;
    }
    if (!(s.t & 15)) {
      const old = s.bridges.find((b) => s.t - b.t > (kept('mason') ? 1800 : 600));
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
  const unknown = () => [...water.streams(), ...s.lakes, ...s.towns].filter((q) => !q.known && !water.covers(cellAt(q.x, q.y)));
  function enter(q, share) {
    q.known = true; s.count.named++; s.named++;
    const v = Math.round((q.len ? 2 + q.len / 160 : 3) * (1 + 0.15 * s.owned.length) * share);
    earn(v);
    emit('lettered', { x: q.x, y: q.y, name: q.name, ink: v });
    return v;
  }

  // ---- the office ----
  function mean(a) { let n = 0, m = 0; for (let c = 0; c < NC; c++) if (!upland[c] && !water.covers(c)) { n += a[c]; m++; } return n / Math.max(1, m) / M; }
  const live = {
    sinuosity: () => water.length,
    souls: () => s.towns.reduce((a, t) => a + t.pop, 0),
    lakes: () => s.lakes.reduce((n, l) => n + (l.fill < OPEN), 0),
    mean,
  };
  function yields() {
    const souls = live.souls(), open = live.lakes();
    return { lakes: 0.009 * open, towns: 0.006 * s.towns.length + 0.00005 * souls, course: 0.025 * Math.min(4, water.length), plates: s.sales };
  }
  function office() {
    if (!(s.t & 7) || !s.rate) s.rate = yields();
    const { rate } = s;
    earn(rate.lakes + rate.towns + rate.course + rate.plates);
    s.toil *= 0.9965;
    s.sales *= 1 - 1 / STALE;
    if (!s.want && s.t >= (s.nextWant ?? 2)) { s.want = SUBJECTS.draw(s, rng, api); if (!s.want) s.nextWant = s.t + 20; }
    if (s.want && !(s.t & 3) && (s.want.done = SUBJECTS.measure(s.want, s, api)) < 0) { s.want = null; s.nextWant = s.t + 20; note('The society has lost sight of its subject.'); }
    if (!(s.t & 15)) for (const q of unknown().sort((a, b) => b.born - a.born).slice(6)) if (s.t - q.born > 420) q.known = true; // six flags always wait
    if (s.t % 1000 === 0) engrave(null);
  }
  function engrave(want) {
    const last = s.ribbons.slice(-9);
    const thin = (p, most = 110) => { const o = [], st = Math.max(1, Math.ceil(p.length / 2 / most)); for (let k = 0; k < p.length; k += 2 * st) o.push(p[k] >> 4, p[k + 1] >> 4); return bytes(pack(o)); };
    water.stage();
    const plate = {
      no: ++s.plateNo, t: s.t, title: plateTitle(want, s, rng, api), kind: want?.kind ?? 'edition', place: s.kind,
      lakes: live.lakes(), souls: Math.round(live.souls()), sin: Math.round(water.length * 100) / 100, reward: want ? want.reward : 0,
      art: water.portrait ? [...last.slice(-4).map((r) => ({ k: r.k, w: r.w, p: thin(r.p, 28) })), ...water.portrait().map((r) => ({ ...r, p: thin(r.p, 18) }))]
        : [...[1, 4, 7].map((k) => last.at(-k)).filter(Boolean).reverse().map((r) => ({ k: r.k, p: thin(r.p) })), { k: -1, p: thin(s.ribbons.at(-1).p) }],
    };
    s.plates.push(plate);
    if (s.plates.length > 24) s.plates.shift();
    s.sales += want ? 0.05 : 0.01;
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
  const water = WATERS[s.kind]({ s, f, rng, valley, off, give, emit, note, flowIn, addLake, survey, terrain, fresh, has, price, mean });
  const pay = (v) => { if (s.ink < v) return false; s.ink -= v; return true; };
  const line = (a) => { // points every 7 units along the stroke
    const x = a.x * MX, y = a.y * MY, x2 = Number.isFinite(a.x2) ? a.x2 * MX : x, y2 = Number.isFinite(a.y2) ? a.y2 * MY : y;
    const l = Math.hypot(x2 - x, y2 - y), n = Math.max(1, Math.min(22, Math.ceil(l / 7))), g = Math.min(1, 154 / (l || 1));
    return Array.from({ length: n + 1 }, (_, i) => [x + ((x2 - x) * g * i) / n, y + ((y2 - y) * g * i) / n]);
  };
  const nearLake = (x, y, r) => { let b = null, bd = r * r; for (const l of s.lakes) for (let k = 0; k < l.p.length; k += 2) { const d = (l.p[k] - x) ** 2 + (l.p[k + 1] - y) ** 2; if (d < bd) { bd = d; b = l; } } return b; };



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
      const p = water.planCut(a.x * MX, a.y * MY, (a.x2 ?? a.x) * MX, (a.y2 ?? a.y) * MY);
      if (!p.ok || s.ink < p.cost || !water.cut(p)) return false;
      s.toil += 1;
      return pay(p.cost);
    },
    ferry(a) {
      const x = a.x * MX, y = a.y * MY;
      if (s.towns.length >= TOWNS || siteScore(x, y) === -1 || !pay(price.ferry())) return false;
      foundTown(x, y, 60, true);
      return true;
    },
    levee(a) {
      const pts = line(a).filter(([x, y]) => { const c = cellAt(x, y); return c >= 0 && !upland[c] && dist[c] >= 7 && levee[c] < 3000 && !(water.covers(c) && dist[c] > 45); });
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
      const n = water.near(a.x * MX, a.y * MY);
      if (n.d > 34 || s.bridges.length >= 5) return false;
      const { x, y } = n;
      if (cellAt(x, y) < 0 || s.bridges.some((b) => Math.hypot(b.x - x, b.y - y) < 110) || !pay(price.bridge())) return false;
      s.bridges.push({ x: Math.round(x), y: Math.round(y), a: Math.atan2(n.ty, n.tx), t: s.t, dry: false });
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
      const p = water.planLine(a.pts ?? [[a.x, a.y], [a.x2, a.y2]]);
      if (!p.ok || s.ink < p.cost || !water.divert(p)) return false;
      s.toil += 1.5;
      return pay(p.cost);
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

  const nextUnlock = () => UNLOCKS.find((u) => !s.owned.includes(u.id));
  const readied = { name: () => unknown().length > 0, engrave: () => !!s.want && s.want.done >= 1, decline: () => !!s.want && s.t - s.want.t >= 60 };
  const LABEL = { name: 'Letter a new feature', engrave: 'Engrave the plate', decline: 'Ask for another subject' };

  // What a sheet shows on the day the survey opens: few old courses, few names, room to watch.
  function openWith({ ribbons, lakes, towns, unlettered }) {
    s.ribbons = s.ribbons.slice(-ribbons);
    const apart = (list, far, n) => { const out = []; for (const q of list) if (out.length < n && out.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > far)) out.push(q); return out; };
    const seen = (q) => q.x > 60 && q.x < MX - 60 && q.y > 60 && q.y < MY - 60;
    s.lakes = s.lakes.filter((l) => apart(s.lakes.filter((q) => seen(q) && q.fill < 0.7 && q.len > 130).sort((p, q) => p.fill - q.fill), 210, lakes).includes(l));
    s.towns = s.towns.filter((t) => apart(s.towns.filter(seen).sort((p, q) => q.pop - p.pop), 230, towns).includes(t));
    s.sites = []; s.adrift = 120;
    for (let c = 0; c < NC; c++) if (farm[c] && !s.towns.some((t) => Math.hypot(((c % NX) + 0.5) * CELL - t.x, (((c / NX) | 0) + 0.5) * CELL - t.y) < 95)) farm[c] = 0;
    s.lakes.slice(-unlettered[0]).forEach((l) => { l.known = false; l.born = 0; });
    s.towns.slice(-unlettered[1]).forEach((t) => { t.known = false; });
    soak();
  }

  const api = {
    s, f, kind: s.kind, ground: G, water, river: water.river, net: water.net, valley, wet, depth, scorch, W, price, live, unknown, cellAt, siteScore, mean,
    yields: () => s.rate ?? yields(), perch: water.perch, bend: water.bend, planCut: water.planCut, planLine: water.planLine, near: water.near,
    get length() { return water.length; },
    begin() {
      const { t } = s; // years are counted from today
      for (const q of [...s.towns, ...s.lakes, ...s.sites, ...(water.net?.list ?? [])]) q.born -= t;
      for (const q of [...s.ribbons, s.flood]) q.t -= t;
      s.lastCut -= t; s.t = 0; survey();
      if (s.kind === 'valley') openWith({ ribbons: 7, lakes: 5, towns: 4, unlettered: [3, 2] });
      else openWith({ ribbons: 40, lakes: 9, towns: 5, unlettered: [2, 1] });
      water.stage(); s.rate = yields();
      events = [];
    },
    tick() {
      s.t++;
      water.flow();
      flowIn('bend', Math.max(0, water.grew));
      s.wander += (water.moved - s.wander) / 40;
      if (!(s.t % 12)) survey();
      weather(); ground(); blaze(); tarn(); village(); settle();
      if (s.t > 0) { if (has('packets')) water.packets(); works(); walk(); office(); }
      if (s.t % G.stage === 0 && s.t - (s.ribbons.at(-1)?.t ?? -1e9) > 14) water.stage();
      for (const k in s.flow) s.flow[k] *= 1 - 1 / 300;
    },
    metrics: () => ({ sinuosity: live.sinuosity(), wander: s.wander, lakes: live.lakes(), wood: mean(veg), silt: mean(fert), souls: live.souls() + s.adrift, ridge: water.perch(), ...water.vitals?.() }),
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
      if (name === 'straight') for (let g = 0; g < 40 && water.unloop(); g++);
    },
    progress: () => ({ score: s.earned, unlocks: s.owned.slice(), collection: s.plateNo + s.named }),
    inspect: (x, y, id) => inspect(api, x * MX, y * MY, id),
    save(rough) {
      s.rng = rng.state();
      return { s: { ...s, ribbons: s.ribbons.map((r) => ({ ...r, p: bytes(new Uint8Array(r.p.buffer)) })) }, f: Object.fromEntries(FIELDS.map((k) => [k, bytes(squeeze(pack(f[k])))])), river: water.dump(rough) };
    },
    load(o) { water.load(o); soak(); },
    // What came in the trunk goes to work.
    unpack(trunk) {
      s.trunk = trunk;
      const best = () => { let b = null, bv = -1; for (let k = 0; k < 400; k++) { const x = rng.next() * MX, y = rng.next() * MY, v = siteScore(x, y); if (v > bv) { bv = v; b = [x, y]; } } return b; };
      if (trunk.kind === 'families') { const at = best(); if (at) { const t = foundTown(at[0], at[1], 90, true); t.name = `New ${trunk.of.replace(/^New /, '')}`; note(`${t.name}, founded by twelve families.`); } }
      if (trunk.kind === 'beavers') for (const l of s.lakes.filter((q) => q.fill < 0.7).slice(-2)) l.beaver = s.t;
      if (trunk.kind === 'slips') { let n = 0; for (let k = 0; k < 900 && n < 14; k++) { const c = rng.int(NC); if (!upland[c] && !water.covers(c) && dist[c] >= 12 && dist[c] < 34) { willow[c] = M; n++; } } }
    },
  };

  return api;
}


export const SEARCH = 3600;                  // years more to look for a good day to begin
export function newState(kind, seed, ablate, rng) {
  const s = {
    kind, seed, ablate, t: -GROUNDS[kind].pre - SEARCH, name: '', yc: 0, ph: 0, out: 0, climate: 0, trunk: null,
    lakes: [], towns: [], sites: [], boats: [], wrecks: [], bridges: [], groves: [], dykes: [], ribbons: [], party: null,
    stage: 0, id: 1, adrift: 200, want: null, notes: [], recent: [],
    toil: 0, planted: 0, wander: 0.2, lastCut: -9999, flood: { t: -9999, mag: 0, cover: 0 },
    count: { cutoffs: 0, named: 0, drowned: 0, floods: 0, silted: 0, dried: 0, avulsions: 0, wrecks: 0 },
    flow: { bend: 0, cut: 0, root: 0, axe: 0, silt: 0, worn: 0, born: 0, lost: 0, built: 0, sunk: 0 },
  };
  s.name = riverName(rng);
  return s;
}
