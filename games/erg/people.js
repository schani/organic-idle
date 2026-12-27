// Towns, caravans, ruins and what is left in them.
import { N, M } from './sand.js';
import { G, GM, K, F, FM } from './land.js';
import { placeName, thing, keepsake, GOODS } from './names.js';
import { WORLDS, CUSTOMS } from './worlds.js';

export const YEAR = 60;            // ticks
export const NEED = [0.17, 0.35, 0.12, 0.08];     // per hundred people and year: salt, dates, cloth, copper
export const MAKE = [0.8, 1.5, 0.6, 0.45];
export const WORTH = [1.1, 0.8, 2.6, 3.6];
const STEP = 8;                    // ticks between visits to a town
const DT = STEP / YEAR;
export const C = {
  draw: 0.0042,       // water one person lifts in a year
  spades: 0.004,     // sand each head can carry off, on top of the crew that always digs (worlds.js)
  door: 0.25,         // sand over the floor that shuts a house
  bury: 0.5,          // share of the houses shut that ends a town
  birth: 0.11,
};

export const near = (a, b) => { let d = Math.abs(a - b) % N; return d > N / 2 ? N - d : d; };
export const toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
export const dist = (p, x, y) => Math.hypot(near(p.x, x), near(p.y, y));
export const wrap = (v) => ((v % N) + N) % N;
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const nameHash = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; };
const count = (t) => Math.min(30, 4 + Math.floor(t.peak / 17));
export const radius = (t) => 1.02 * Math.sqrt(count(t) + 0.6) + 0.8;
export function layout(t) { // where the houses of a town stand; the same for the living town and its ruin. The first is the well
  const h0 = nameHash(t.name) + t.x * 3 + t.y * 7, n = count(t), turn = hash(h0) * 1.57, out = [];
  for (let i = 0; i < n; i++) {
    const r = 1.02 * Math.sqrt(i + 1.6) * (0.92 + 0.2 * hash(h0 + i)), a = i * 2.39996 + hash(h0 + i * 3) * 0.5; const k = i === 3 ? 4 : i === 5 ? 3 : [0, 1, 2, 0, 1][(hash(h0 + i * 7) * 5) | 0];
    out.push({ x: t.x + 0.5 + Math.cos(a) * r, z: t.y + 0.5 + Math.sin(a) * r, k, yaw: turn + Math.round(hash(h0 + i * 5) * 4) * 1.5708 + (hash(h0 + i * 11) - 0.5) * 0.24, s: 0.92 + 0.22 * hash(h0 + i * 13), seed: hash(h0 + i * 17), ruin: i % 3 });
  }
  return out;
}
const square = (x, y) => ((y / K) & GM) * G + ((x / K) & GM);
const cell = (x, y) => (y & M) * N + (x & M);

export function price(t, g) {
  const target = NEED[g] * (t.pop / 100) * 12 + 0.15;
  return WORTH[g] * Math.pow(target / (t.stock[g] + 0.15 * target), 0.8);
}

export function makePeople(s, rng, off, land, say) {
  const { H, B, T, Z, tam, palm, wear, wet } = s, { custom: native, brine, lakes, salt = 0, crew } = WORLDS[s.world], spade = (t) => crew * (0.7 + Math.exp((t.born - s.t) / (100 * YEAR))) + t.pop * C.spades; // the founders all dig; their grandchildren have trades
  const town = (id) => s.towns.find((t) => t.id === id);
  const names = () => new Set([...s.towns, ...s.ruins].map((t) => t.name));
  const ground = (x, y) => H[cell(x, y)];

  function disc(x, y, r, f) {
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= r * r) f(cell(Math.round(x) + i, Math.round(y) + j));
  }
  function mound(x, y, r, f) { // the same with a soft edge and a centre anywhere, so that no cell shows: f(cell, share of the whole)
    const X = Math.floor(x), Y = Math.floor(y), R = Math.ceil(r), at = []; let sum = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = ((X + i + 0.5 - x) ** 2 + (Y + j + 0.5 - y) ** 2) / (r * r); if (d < 1) { const w = (1 - d) ** 2; at.push(cell(X + i, Y + j), w); sum += w; } }
    for (let k = 0; k < at.length; k += 2) f(at[k], at[k + 1] / sum, at[k + 1]);
  }
  function load(p, r) { let a = 0, n = 0; disc(p.x, p.y, r, (i) => { a += H[i]; n++; }); return a / n - p.floor; }
  function sandAt(x, y, r) { let a = 0, n = 0; disc(x, y, r, (i) => { a += H[i] - B[i]; n++; }); return a / n; }
  const plans = new Map(); // the cells the houses stand on, and the ground that is kept clear: how high its banks may stand, how much it matters
  function plan(t) {
    const n = count(t); let p = plans.get(t.id);
    if (p?.n !== n) {
      if (plans.size > 100) plans.clear();
      const homes = layout(t), R = Math.ceil(radius(t)) + 3, yard = [];
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { let d = 9; for (const h of homes) d = Math.min(d, Math.hypot(t.x + i + 0.5 - h.x, t.y + j + 0.5 - h.z)); if (d < 2.9) yard.push({ i: cell(t.x + i, t.y + j), bank: 0.06 + 0.9 * smooth(1.3, 2.9, d), need: 0.3 + 0.7 * smooth(2, 0.8, d) }); }
      p = { n, at: homes.slice(1).map((h) => cell(Math.floor(h.x), Math.floor(h.z))), yard }; plans.set(t.id, p);
    }
    return p;
  }
  function shut(t) { const { at } = plan(t); let n = 0; for (const i of at) if (H[i] - t.floor > C.door) n++; return n / at.length; }
  function rockAt(x, y, r) { let a = 0, n = 0; disc(x, y, r, (i) => { a += B[i]; n++; }); return a / n; }
  function gardens(t) {
    let a = 0; const X = t.x >> 1, Y = t.y >> 1;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) a += palm[((Y + j) & FM) * F + ((X + i) & FM)];
    return a;
  }

  // ——— settling
  function site(x, y) { // how good a place to live, 0 if none
    const water = rockAt(x, y, 2) - T[square(x, y)];
    if (water > 2.4 || water < 0.15) return 0;
    const sand = sandAt(x, y, 4);
    if (sand > 0.7) return 0;
    for (const t of s.towns) if (dist(t, x, y) < 30) return 0;
    let dune = 0; for (let k = 8; k <= 20; k += 4) dune += sandAt(x - s.cos * k, y - s.sin * k, 2); // what is on its way
    let beach = 0; if (lakes) for (let k = 0; k < 8; k++) { const u = wrap(x + Math.cos(k * 0.785) * 14), v = wrap(y + Math.sin(k * 0.785) * 14); if (T[square(u, v)] > H[cell(u, v)]) beach++; }
    return (2.6 - water) * (1 - sand) * (1 + 0.8 * beach) / (1 + dune * 0.25);
  }
  function seek(x, y, far) {
    let best = null, top = 0;
    for (let k = 0; k < 60; k++) {
      const X = wrap(x + rng.gauss() * far), Y = wrap(y + rng.gauss() * far), v = site(X, Y) * (0.7 + 0.6 * rng.next());
      if (v > top) { top = v; best = { x: X, y: Y }; }
    }
    return best;
  }
  function found(x, y, pop, from, own = {}) {
    const old = s.ruins.find((r) => r.kind === 'town' && dist(r, x, y) < 7 && !r.hidden);
    if (old) { x = old.x; y = old.y; }
    x = Math.round(wrap(x)) & M; y = Math.round(wrap(y)) & M;
    const floor = rockAt(x, y, 3) + 0.05, deep = floor - T[square(x, y)], low = B[cell(x, y)];
    const fit = [low < 1.2 ? 1.2 : 0.8, deep < 1.2 ? 1.2 : 0.7, 0.9, low > 1.4 ? 1.3 : 0.8];
    let make = 0, top = -1;
    for (let g = 0; g < 4; g++) {
      const v = fit[g] * MAKE[g] / NEED[g] / (0.6 + 4 * s.towns.filter((t) => t.make === g).length) * (0.8 + 0.4 * rng.next());
      if (v > top) { top = v; make = g; }
    }
    make = own.make ?? make;
    const t = {
      id: s.nextId++, name: own.name ?? (old ? old.name : placeName(rng, names(), s.world)), x, y, floor, make, pop, peak: pop, born: s.t, well: Math.max(1.5, deep + 1),
      stock: NEED.map((n) => n * pop / 100 * 12), from: ['', '', '', ''], sat: [0.7, 0.7, 0.7, 0.7], know: {}, water: 1, load: 0, ease: 0.7, out: 0, fair: 0, news: s.t,
      under: 0, customs: own.customs?.slice() ?? (rng.chance(0.4) ? [native] : []), ill: 0, spared: 0, graves: old?.graves ?? 0, ...(own.kin ? { kin: own.kin, art: own.art, vow: own.vow } : {}),
    };
    if (old) { s.ruins.splice(s.ruins.indexOf(old), 1); t.relics = old.relics; if (old.salt) t.salt = old.salt * Math.exp((old.lost - s.t) / (150 * YEAR)); }
    else if (salt) t.salt = 0.5 * rng.next(); // no two grounds start alike
    s.towns.push(t);
    if (own.moved) say('moved', `${t.name} is standing again, on clear ground upwind of the dune.`, x, y);
    else if (old) say('return', `${t.name} is lived in again, ${Math.max(1, Math.round((s.t - old.lost) / YEAR))} years on.`, x, y);
    else if (!own.quiet) say('founded', `${t.name} is founded${from ? ` by people of ${from}` : ' by strangers'}, on ${GOODS[make]}.`, x, y);
    return t;
  }
  function abandon(t, why) {
    s.towns.splice(s.towns.indexOf(t), 1);
    const relics = t.relics ?? [];
    for (let g = 0; g < 4; g++) if (t.stock[g] > 0.3 && relics.length < 5 && rng.chance(0.7)) relics.push({ what: thing(rng, g), maker: g === t.make ? t.name : t.from[g] || t.name, good: g, lost: s.t });
    relics.push({ what: keepsake(rng), maker: t.name, good: -1, lost: s.t });
    s.ruins.push({ id: s.nextId++, name: t.name, x: t.x, y: t.y, floor: t.floor, make: t.make, peak: t.peak, born: t.born, lost: s.t, kind: 'town', relics: relics.slice(-6), load: t.load, whole: 1, hidden: false, since: s.t, why, graves: t.graves, ...(t.salt ? { salt: t.salt } : {}), ...(t.vow ? { vow: true } : {}), ...(s.ask?.town === t.id ? { asked: s.ask.help } : t.let ? { asked: 0 } : {}) });
    say(why === 'thirst' || why === 'salt' ? 'forsaken' : why === 'sand' ? 'buried' : 'drowned', why === 'sand' ? `${t.name} is lost to the sand.` : why === 'water' ? `The lake has come up over ${t.name}. The last boats go.` : why === 'salt' ? `The gardens of ${t.name} are white with salt. The last families go.` : `The wells of ${t.name} are dry. The last families go.`, t.x, t.y);
    if (t.pop > 8) wander(t, t.pop, rng.chance(s.towns.length / 20)); // the fuller the country, the more of them go to kin: or a bad year would end in a dozen hamlets
    for (const o of s.towns) delete o.know[t.id];
  }
  function flit(t) { // pack the town up and carry it upwind, past the dune
    const i = s.towns.indexOf(t), up = Math.atan2(-s.push.y, -s.push.x); let best = null, top = 0; s.towns.splice(i, 1);
    for (let k = 0; k < 50; k++) { const a = up + rng.gauss() * 0.8, r = rng.range(12, 42), X = wrap(t.x + Math.cos(a) * r), Y = wrap(t.y + Math.sin(a) * r), v = site(X, Y) * (1 - r / 90); if (v > top) { top = v; best = { x: X, y: Y }; } }
    if (!best || !depart({ kind: 'folk', from: t, x: t.x, y: t.y, to: best, toId: 0, n: Math.min(16, 6 + (t.pop / 14 | 0)), pop: t.pop * 0.9, home: t.id, homeName: t.name, keep: { name: t.name, make: t.make, customs: t.customs, kin: t.kin, art: t.art, vow: t.vow, moved: true } })) { s.towns.splice(i, 0, t); return false; }
    for (const o of s.towns) delete o.know[t.id];
    s.ruins.push({ id: s.nextId++, name: `Old ${t.name.replace(/^Old /, '')}`, x: t.x, y: t.y, floor: t.floor, make: t.make, peak: t.peak, born: t.born, lost: s.t, kind: 'town', relics: [...(t.relics ?? []), { what: thing(rng, t.make), maker: t.name, good: t.make, lost: s.t }].slice(-5), load: t.load, whole: 0.8, hidden: false, since: s.t, why: 'moved', graves: t.graves });
    say('moving', `${t.name} takes up its doors and beams, and leaves its walls to the dune.`, t.x, t.y);
    return true;
  }
  function learn(t, from, customs) { // ways of living go along the roads with the goods
    for (const c of customs ?? []) if (!t.customs.includes(c) && rng.chance(0.03)) { t.customs.push(c); say('custom', `${t.name} has learned from ${from} ${CUSTOMS[c].how}.`, t.x, t.y); }
  }
  function sicken(t, from) {
    if (t.ill > 0 || t.spared > s.t) return;
    t.ill = 2.4 + rng.next(); t.shut = rng.chance(0.35);
    say('fever', from === t.name ? `Fever has come home to ${t.name} with its own caravan.` : from ? `Fever has come to ${t.name} with the caravan from ${from}.` : `Fever in ${t.name}. ${t.shut ? 'The gates are shut.' : 'The caravans have already left.'}`, t.x, t.y);
  }
  function wander(t, pop, kin) { // people on the move; those with kin to go to found nothing
    let to = seek(t.x, t.y, 45), join = null;
    if (!to || kin || pop < 30 || rng.chance(0.3)) { join = s.towns.filter((o) => o !== t && o.water > 0.6).sort((a, b) => dist(a, t.x, t.y) - dist(b, t.x, t.y))[0]; to = join ?? (pop < 30 ? null : to); }
    if (!to) return;
    depart({ kind: 'folk', from: t, x: t.x, y: t.y, to, toId: join ? join.id : 0, n: Math.min(16, 4 + (pop / 14 | 0)), pop, home: t.id, homeName: t.name });
  }

  // ——— town life
  function live(t) {
    const g = square(t.x, t.y), p = t.pop / 100, R = radius(t);
    const thrift = t.customs.includes('measure') ? 0.45 + 0.55 * Math.max(0, Math.min(1, 1 - (Z[g] - T[g]) / 1.4)) : 1;
    if (!off.thirst) T[g] -= t.pop * C.draw * thrift * DT;
    const deep = t.floor - T[g];
    t.water = Math.max(0, Math.min(1, (t.well - deep) / 0.8));
    if (t.water < 0.95 && t.well < brine) t.well += 0.05 * DT;
    t.under = shut(t); const open = off.burial ? 1 : 1 - t.under; // nobody lives or works in a house with the door under
    const green = gardens(t);
    t.green = green;
    for (let k = 0; k < 4; k++) {
      let made = k === t.make ? MAKE[k] * p * t.water * open * (t.art ?? 1) : 0;
      if (k === 1) made += Math.min(green * 0.05, 0.5 * p);
      t.stock[k] += made * DT * (1 / (1 + t.stock[k] / (NEED[k] * p * 160 + 3)));
      const want = NEED[k] * p * DT, use = Math.min(want, t.stock[k]);
      t.stock[k] -= use; t.sat[k] += (use / want - t.sat[k]) * 0.03;
    }
    t.stock[1] *= 1 - 0.02 * DT;
    t.ease = t.water * (0.3 + 0.7 * t.sat[1]) * (0.64 + 0.12 * (t.sat[0] + t.sat[2] + t.sat[3]));
    if (salt) { t.salt = Math.max(0, (t.salt ?? 0) + DT * (salt * (0.0006 + t.pop * 5e-6) - 0.05 * wet[g])); t.ease *= 1 - Math.max(0, t.salt - 0.4); } // watered ground turns to salt; rain washes it out
    t.load = load(t, R);
    let grow = C.birth * (t.ease - 0.55);
    grow -= (1 - open) * 0.35;
    if (thrift < 1) grow -= C.birth * 0.12;
    t.pop += t.pop * grow * DT;
    if (t.ill > 0) { const dead = t.pop * 0.21 * DT; t.pop -= dead; t.graves += dead; if ((t.ill -= DT) <= 0) { t.ill = 0; t.spared = s.t + 30 * YEAR; say('well', `The fever has left ${t.name}.`, t.x, t.y); } }
    if (t.pop > t.peak) t.peak = t.pop;
    if (rng.chance(0.4 - 0.4 * Math.min(1, t.salt ?? 0)) && green < 14 && deep < 2.4) { // gardens
      const a = rng.range(0, 6.283), r = R + rng.range(0, 3), i = (((t.y + Math.sin(a) * r) >> 1) & FM) * F + (((t.x + Math.cos(a) * r) >> 1) & FM);
      if (palm[i] < 0.1) palm[i] = 0.12;
    }
    if (t.customs.includes('hedge') && rng.chance(0.1)) { // tamarisk to windward
      const l = Math.hypot(s.push.x, s.push.y) + 1e-6, c = s.push.x / l, n = s.push.y / l, d = R + rng.range(3.5, 6), w = rng.range(-8, 8), i = (((t.y - n * d + c * w) >> 1) & FM) * F + (((t.x - c * d - n * w) >> 1) & FM);
      if (tam[i] < 0.3) tam[i] = 0.3;
    }
    if (t.customs.length && rng.chance(0.0005)) { const c = rng.pick(t.customs); if (s.towns.some((o) => o !== t && o.customs.includes(c))) t.customs = t.customs.filter((q) => q !== c); }
    shovel(t, R);
    if (!off.burial && t.under > 0.4 && t.pop > 40 && t.customs.includes('flit') && flit(t)) return;
    if (lakes && lapped(t) > 2) { if (t.pop > 60) { const go = t.pop * 0.7; t.pop -= go; wander(t, go); } return abandon(t, 'water'); }
    if (t.pop < 14 || (1 - open > C.bury && s.t - t.born > 2 * YEAR)) return abandon(t, t.under > 0.25 ? 'sand' : t.salt > 0.7 ? 'salt' : 'thirst');
    if (1 - open > 0.25 && t.pop > 60 && s.t - (t.fled ?? -9e9) > 12 * YEAR) { t.fled = s.t; const go = t.pop * Math.min(0.6, t.under); t.pop -= go; wander(t, go, true); say('leaving', `Sand is over the doors in ${t.name}. Those whose houses are gone go to their kin.`, t.x, t.y); }
    if (t.ease < 0.35 && t.pop > 90 && rng.chance(0.004)) { const go = t.pop * 0.35; t.pop -= go; wander(t, go); say('leaving', `Families are leaving ${t.name}: ${t.water < 0.5 ? 'the well is low' : t.salt > 0.7 ? 'the gardens have turned to salt' : t.sat[1] < 0.4 ? 'there is nothing to eat' : 'hard years'}.`, t.x, t.y); }
    if (t.pop > 200 && t.ease > 0.66 && rng.chance(0.04 * Math.min(1, (s.t - t.born) / (200 * YEAR)))) { // the long settled send out colonies
      const to = seek(t.x, t.y, 50); if (to) { t.pop -= 60; depart({ kind: 'folk', from: t, x: t.x, y: t.y, to, toId: 0, n: 8, pop: 60, home: t.id, homeName: t.name }); } }
    if (!off.trade && !(t.ill > 0 && t.shut) && t.out < 1 + t.pop / 130 && t.pop > 30 && rng.chance((s.storm > 0 ? 0.03 : 0.14) * open * Math.max(0, 1 - (s.caravans.length / 70) ** 4))) trade(t); // nobody sets out into a storm, and camels run short when many are on the road
  }
  function lapped(t) { let n = 0; for (let k = 0; k < 8; k++) if (T[square(wrap(t.x + Math.cos(k * 0.785) * 9), wrap(t.y + Math.sin(k * 0.785) * 9))] > t.floor + 0.1) n++; return n; } // sides on which the lake is at the walls
  function shovel(t, R) { // everybody digs a little everywhere, and it is strewn in a broad drift down the wind. Whole cells dug or heaped at once would show as tiles
    const { yard } = plan(t), over = ({ i, bank, need }) => Math.min(H[i] - B[i], H[i] - t.floor - bank, 0.12) * need; let want = 0;
    for (const c of yard) want += Math.max(0, over(c));
    if (want < 1e-4) return;
    const k = Math.min(1, spade(t) / want), W = R + 8.5, E = Math.ceil(W); let moved = 0, sum = 0; const to = [];
    for (const c of yard) { const m = k * Math.max(0, over(c)); H[c.i] -= m; moved += m; }
    for (let j = -E; j <= E; j++) for (let i = -E; i <= E; i++) {
      const d = Math.hypot(i, j); if (d >= W || d <= R + 1.5) continue;
      const w = smooth(R + 1.5, R + 4, d) * smooth(W, R + 5, d) * smooth(0, 0.8, (i * s.cos + j * s.sin) / d); if (w > 0) { to.push(cell(t.x + i, t.y + j), w); sum += w; }
    }
    for (let q = 0; q < to.length; q += 2) H[to[q]] += (moved * to[q + 1]) / sum;
  }

  // ——— caravans
  function trade(t) {
    let best = null, top = 0.5;
    for (const o of s.towns) {
      if (o === t) continue;
      const k = t.know[o.id], d = dist(o, t.x, t.y);
      for (let g = 0; g < 4; g++) {
        const spare = t.stock[g] - NEED[g] * t.pop / 100 * 5;
        if (spare < 1.5) continue;
        const there = k ? k[g] : WORTH[g] * 1.6, here = price(t, g);
        const v = (there - here) * Math.min(spare, 12) / (d + 30) * (0.7 + 0.6 * rng.next()) * (o.fair > s.t ? 4 : 1);
        if (v > top * 0.12) { top = v / 0.12; best = { o, g, spare }; }
      }
    }
    if (!best) return;
    const n = Math.min(14, 4 + (t.pop / 60 | 0)), amount = Math.min(best.spare, n * 2);
    t.stock[best.g] -= amount;
    if (!depart({ kind: 'trade', from: t, x: t.x, y: t.y, to: best.o, toId: best.o.id, n, good: best.g, load: amount, maker: best.g === t.make ? t.name : t.from[best.g] || t.name, home: t.id, homeName: t.name, paid: amount * price(t, best.g), news: { [t.id]: GOODS.map((_, g) => price(t, g)) } })) t.stock[best.g] += amount;
    else t.out++;
  }
  function depart(c) {
    const r = s.route(square(c.x, c.y), square(c.to.x, c.to.y), s.ease);
    if (!r || r.path.length < 2) return false;
    const from = c.from; delete c.from; if (from.ill > 0 && rng.chance(0.6)) c.sick = true; if (from.customs?.includes('night')) c.night = true;
    if (c.kind === 'folk') c.customs = from.customs?.slice();
    s.caravans.push({ id: s.nextId++, ...c, to: { x: c.to.x, y: c.to.y, name: c.to.name }, path: r.path, k: 0, f: 0, born: s.t, plan: s.t + 80, rest: 0 });
    if (c.kind === 'trade') road(from, c.to, r.path);
    return true;
  }
  function road(a, b, path) { // remember the way; notice when it has moved
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`, old = s.roads[key];
    if (old && path.length > 9 && s.t - old.at > 10 * YEAR) {
      const near2 = new Set(); for (const i of old.path) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) near2.add((((i / G | 0) + y) & GM) * G + ((i + x) & GM));
      const same = path.filter((i) => near2.has(i)).length / path.length;
      if (same < 0.62) {
        const i = path.find((q) => !near2.has(q)) ?? path[path.length >> 1];
        const m = path[path.indexOf(i) + 2] ?? i;
        if (s.t - s.saidRoad > 4 * YEAR) { s.saidRoad = s.t; say('road', `Sand has closed the road from ${a.name} to ${b.name}. The caravans find a way round.`, (m % G) * K + 2, (m / G | 0) * K + 2); self.asks.closed((m % G) * K + 2, (m / G | 0) * K + 2, a, b); }
        s.roads[key] = { path: path.slice(), at: s.t };
      }
    } else if (!old) s.roads[key] = { path: path.slice(), at: s.t };
  }

  function walk(c) {
    if (c.rest > 0) { c.rest--; return true; }
    const a = c.path[c.k], b = c.path[c.k + 1];
    if (b === undefined) return arrive(c);
    const go = 0.3 / (0.55 + 0.45 * s.cost[b]) / ((a % G) !== (b % G) && (a / G | 0) !== (b / G | 0) ? 1.414 : 1);
    c.f += go * (c.kind === 'folk' ? 0.4 : c.night ? 0.66 : 0.5);
    const ax = (a % G) * K + 2, ay = (a / G | 0) * K + 2;
    const nx = wrap(ax + toward(ax, (b % G) * K + 2) * c.f), ny = wrap(ay + toward(ay, (b / G | 0) * K + 2) * c.f);
    c.x = nx; c.y = ny;
    if (c.f >= 1) {
      c.f = 0; c.k++; wear[b] += 0.05 * c.n;
      if (c.k > 1) look(c);
      if (s.t > c.plan && c.path.length - c.k > 3) {
        c.plan = s.t + 140;
        const r = s.route(b, c.path[c.path.length - 1], s.ease); c.path = r.path; c.k = 0;
      }
    }
    return true;
  }
  function look(c) { // what the passing caravan notices
    self.asks.passed(c);
    for (const r of s.ruins) {
      if (r.hidden || dist(r, c.x, c.y) > 6) continue;
      if (!r.seen) { r.seen = s.t; const y = Math.round((s.t - r.lost) / YEAR); if (y >= 20) say('found', r.why === 'water' ? `The lake has gone down, and there is ${r.name}, ${y} years on.` : `The wind has given back ${r.name}, ${y} years under the sand.`, r.x, r.y); }
      if (r.relics.length && rng.chance(0.02)) unearth(r, `a ${c.homeName} caravan`);
    }
    for (const i of s.inns) if (dist(i, c.x, c.y) < 5 && c.kind === 'trade' && c.inn !== i.id) { c.inn = i.id; c.rest = 24; i.traffic += 1; s.silver += 1.5; s.score += 1.5; i.news ??= {}; Object.assign(i.news, c.news); c.news = { ...i.news, ...c.news }; }
  }
  function unearth(r, by, ours) { // finders keep most of what it is worth
    const x = r.relics.splice(rng.int(r.relics.length), 1)[0];
    s.found++;
    const years = Math.round((s.t - x.lost) / YEAR), gem = { ...x, at: r.name, found: s.t, by, years, n: s.found };
    s.relics.push(gem); if (s.relics.length > 240) s.relics.splice(s.relics.findIndex((q) => q.years < 60) >>> 0 < 240 ? s.relics.findIndex((q) => q.years < 60) : 0, 1);
    const worth = ours ? (25 + Math.min(200, years * 0.6)) * (r.asked != null ? 1.5 : 1) : 6; s.score += worth; s.silver += worth * 0.6;
    say('relic', `${by[0].toUpperCase() + by.slice(1)} ${ours ? 'find' : 'finds'} ${/^[aeiou]/.test(x.what) ? 'an' : 'a'} ${x.what} from ${x.maker}, lost at ${r.name} ${years} years ago.`, r.x, r.y);
  }

  function arrive(c) {
    if (c.kind === 'folk') {
      const t = town(c.toId);
      if (t) t.pop += c.pop;
      else if (site(c.to.x, c.to.y) > 0) found(c.to.x, c.to.y, c.pop, c.homeName, c.keep ?? { customs: c.customs });
      else {
        const n = c.tries > 2 ? null : seek(c.x, c.y, 40);
        const r = n && s.route(square(c.x, c.y), square(n.x, n.y), s.ease);
        if (r && r.path.length > 1) { Object.assign(c, { to: { x: n.x, y: n.y }, path: r.path, k: 0, f: 0, tries: (c.tries ?? 0) + 1, rest: 40 }); return true; }
        const j = s.towns.slice().sort((a, b) => dist(a, c.x, c.y) - dist(b, c.x, c.y))[0]; if (j) j.pop += c.pop * 0.6;
      }
      return false;
    }
    if (c.kind === 'dig') return dig(c);
    const t = town(c.toId), home = town(c.home);
    if (!t) { if (home && home !== t && !c.back) return turnBack(c, home); return false; }
    if (c.sick && rng.chance(0.4)) sicken(t, c.homeName); if (t.ill > 0) c.sick = true;
    learn(t, c.back ? c.host ?? c.homeName : c.homeName, c.back ? c.seen : home?.customs); if (!c.back) { c.seen = t.customs.slice(); c.host = t.name; }
    for (const id in c.news) if (+id !== t.id && town(+id)) t.know[id] = c.news[id];
    t.news = s.t;
    if (c.load > 0) {
      const pay = c.load * price(t, c.good) * 0.8;
      t.stock[c.good] += c.load; if (c.good !== t.make) t.from[c.good] = c.maker;
      const gain = Math.max(0, pay - c.paid), toll = (0.6 + 0.16 * gain) * (t.fair > s.t ? 3 : 1);
      s.silver += toll; s.score += toll; s.tolls++; s.lastToll = { x: t.x, y: t.y, v: toll, t: s.t };
      c.load = 0;
    }
    if (c.back) { t.out = Math.max(0, t.out - 1); return false; }
    if (!home) { t.pop += c.n * 2; return false; }
    // buy something the people at home are short of
    let g = -1, top = 1.05;
    for (let k = 0; k < 4; k++) { const v = price(home, k) / price(t, k); if (t.stock[k] > NEED[k] * t.pop / 100 * 6 + 2 && v > top) { top = v; g = k; } }
    if (g >= 0) { const m = Math.min(c.n * 2, t.stock[g] - NEED[g] * t.pop / 100 * 5); t.stock[g] -= m; c.good = g; c.load = m; c.paid = m * price(t, g); c.maker = g === t.make ? t.name : t.from[g] || t.name; }
    c.news[t.id] = GOODS.map((_, k) => price(t, k));
    return turnBack(c, home);
  }
  function turnBack(c, home) {
    const r = s.route(square(c.x, c.y), square(home.x, home.y), s.ease);
    if (!r || r.path.length < 2) return false;
    Object.assign(c, { back: true, to: { x: home.x, y: home.y, name: home.name }, toId: home.id, path: r.path, k: 0, f: 0, rest: 30, inn: 0, plan: s.t + 90 });
    return true;
  }
  function dig(c) { // an expedition clears a ruin, a basketful at a time
    const r = s.ruins.find((q) => q.id === c.ruin);
    if (!r || c.work > 260) { if (r && !c.got) say('nothing', `The diggers at ${r.name} come home with nothing.`, r.x, r.y); const h = town(c.home); if (h) h.pop += c.pop; return false; }
    c.work = (c.work ?? 0) + 1; c.digging = true;
    if (c.work % 4 === 0) {
      const R = 3.5, a = c.tip ??= Math.atan2(s.push.y, s.push.x), X = r.x + Math.cos(a) * 9, Y = r.y + Math.sin(a) * 9; let m = 0; // one heap, wherever the wind goes
      mound(r.x + 0.5, r.y + 0.5, R + 2, (i, _, w) => { const o = Math.min(H[i] - B[i], H[i] - r.floor); if (o > 0) { const q = Math.min(o, 0.05 + 0.03 * o) * Math.min(1, w * 2); H[i] -= q; m += q; } });
      mound(X, Y, 5, (i, w) => { H[i] += m * w; });
      r.load = load(r, 3); if (r.load < 0.9) { r.hidden = false; r.seen ||= s.t; }
      if (r.load < 1.2 && r.relics.length && c.work > 40 && rng.chance(0.09)) { c.got = (c.got ?? 0) + 1; unearth(r, 'the diggers', true); }
      if (!r.relics.length) c.work = 261;
    }
    return true;
  }

  // ——— ruins, wanderers, inns
  function weather(r) {
    r.load = load(r, 3); r.wade = T[square(r.x, r.y)] - r.floor;
    const was = r.hidden; r.hidden = r.load > 0.95 || r.wade > 0.35 || (was && (r.load > 0.5 || r.wade > 0.1));
    if (r.hidden !== was) { if (!r.hidden) { r.seen = 0; if (r.asked != null) { r.seen = s.t; say('found', `${r.name} is out of the sand again, ${Math.max(1, Math.round((s.t - r.lost) / YEAR))} years on. Send diggers before the open air has it.`, r.x, r.y); } } else r.since = s.t; }
    if (!r.hidden) r.whole -= (r.relics.length ? 1 : 2.5) * 0.25 / 260; // the open air wears it away; sand keeps it
    if (r.vow && !r.hidden && r.load < 0.5 && s.t - r.lost > 4 * YEAR && rng.chance(0.02) && site(r.x, r.y) > 0) { const h = s.towns.filter((t) => t.pop > 120).sort((a, b) => dist(a, r.x, r.y) - dist(b, r.x, r.y))[0]; if (h) { h.pop -= 50; found(r.x, r.y, 50, '').vow = true; return; } }
    if (r.whole <= 0) s.ruins.splice(s.ruins.indexOf(r), 1);
  }
  function roam(b) { // nomads follow the green
    b.age++;
    if (--b.stay <= 0) {
      let top = -1, X = b.x, Y = b.y;
      for (let k = 0; k < 14; k++) {
        const x = wrap(b.x + rng.gauss() * 26), y = wrap(b.y + rng.gauss() * 26);
        const v = tam[((y >> 1) & FM) * F + ((x >> 1) & FM)] + 1.6 * wet[square(x, y)] - 0.3 * Math.max(0, H[cell(x, y)] - B[cell(x, y)]) + 0.2 * rng.next();
        if (v > top) { top = v; X = x; Y = y; }
      }
      b.tx = X; b.ty = Y; b.stay = 80 + rng.int(140);
    }
    const dx = toward(b.x, b.tx), dy = toward(b.y, b.ty), d = Math.hypot(dx, dy);
    b.moving = d > 0.6;
    if (b.moving) { const v = Math.min(d, 0.45); b.x = wrap(b.x + dx / d * v); b.y = wrap(b.y + dy / d * v); }
    else {
      let ate = 0; const X = b.x >> 1, Y = b.y >> 1;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = ((Y + j) & FM) * F + ((X + i) & FM), e = tam[q] * 0.012 * Math.min(2, b.herd / 40); tam[q] -= e; ate += e; const w = square(b.x + i * 2, b.y + j * 2); ate += wet[w] * 0.003; }
      b.herd += Math.min(0.4, ate * 1.6) - 0.0035 * b.herd;
    }
    for (const t of s.towns) if (dist(t, b.x, b.y) < 9 && s.t - (b.sold ?? 0) > 5 * YEAR && b.herd > 30) { b.sold = s.t; b.herd -= 8; t.stock[2] += 1.5; t.stock[1] += 1; s.silver += 2; s.score += 2; if (b.news) for (const id in b.news) if (+id !== t.id && town(+id)) t.know[id] = b.news[id]; b.news = { ...t.know, [t.id]: GOODS.map((_, g) => price(t, g)) }; }
    for (const r of s.ruins) if (!r.hidden && dist(r, b.x, b.y) < 8) { if (!r.seen) { r.seen = s.t; say('found', `Nomads camp among the walls of ${r.name}.`, r.x, r.y); } if (r.relics.length && rng.chance(0.012)) unearth(r, 'a herder’s child'); }
    if (b.herd > 95) { b.herd -= 40; if (s.bands.length < 5) s.bands.push({ ...b, id: s.nextId++, herd: 38, stay: 0, news: null }); }
    if (b.herd < 7) { say('nomads', 'A nomad band folds its tents and goes over the horizon.', b.x, b.y); return false; }
    return true;
  }

  function lose(p, all) { // caravans caught in the open
    let told = 0;
    for (const c of s.caravans) if (c.kind !== 'dig' && rng.chance(p) && (all || (!c.night && !s.towns.some((w) => dist(w, c.x, c.y) < 9) && !s.inns.some((w) => dist(w, c.x, c.y) < 9)))) {
      c.gone = true; const h = town(c.home); if (h) h.out = Math.max(0, h.out - 1);
      const relics = [{ what: 'camel bell', maker: c.homeName, good: 3, lost: s.t }]; if (c.load) relics.push({ what: thing(rng, c.good), maker: c.maker, good: c.good, lost: s.t });
      s.ruins.push({ id: s.nextId++, name: `the ${c.homeName} caravan`, x: Math.round(c.x) & M, y: Math.round(c.y) & M, floor: ground(c.x, c.y), make: 0, peak: 20, born: s.t, lost: s.t, kind: 'camp', relics, load: 0, whole: 1, hidden: false, since: s.t, seen: s.t });
      if (++told < 4) say('lost', `A caravan of ${c.n} camels out of ${c.homeName} does not come home${s.storm > 0 ? ' from the storm' : ''}.`, c.x, c.y);
    }
    s.caravans = s.caravans.filter((c) => !c.gone);
  }

  const self = {
    asks: null, brine, spade, lose, price, town, found, wander, depart, seek, site, unearth, sandAt, rockAt, load, square, cell, ground, disc, mound,
    tick() {
      const t = s.t;
      for (let i = s.towns.length - 1; i >= 0; i--) { const w = s.towns[i]; if (w && (t + w.id) % STEP === 0) live(w); }
      if (t % 15 === 0) for (let i = s.ruins.length - 1; i >= 0; i--) weather(s.ruins[i]);
      let gone = false;
      for (const c of s.caravans) if (!walk(c)) { c.gone = true; gone = true; }
      if (gone) s.caravans = s.caravans.filter((c) => !c.gone);
      if (s.bands.length && t % 4 === 0) s.bands = s.bands.filter(roam);
      if (t % 60 === 7) {
        if (s.storm > 0) lose(0.05);
        if (rng.chance(0.032 * Math.pow(s.towns.reduce((n, w) => n + w.pop, 0) / 3000, 4))) sicken(s.towns.slice().sort((a, b) => b.pop - a.pop).find((w) => w.spared < t) ?? s.towns[0]);
        const folk = s.caravans.filter((c) => c.kind === 'folk').length;
        if (rng.chance(0.8 * Math.exp(-(s.towns.length + folk) / 10))) { const p = seek(rng.range(0, N), rng.range(0, N), 60); if (p) found(p.x, p.y, 70, ''); }
        const ids = new Set(s.towns.map((w) => w.id));
        for (const k in s.roads) { const [a, b] = k.split('-'); if (!ids.has(+a) || !ids.has(+b)) delete s.roads[k]; }
      }
    },
  };
  return self;
}
