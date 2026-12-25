import { makeRng } from '../../shared/rng.js';
import { Cloth, W, FIELD, LONGEST, END } from './cloth.js';
import { CONTRAST, lum, gene, palette, encode, decode, found, breed, mend, BAND } from './motif.js';

export const ROW_TICKS = 2;
export const meta = {
  id: 'selvedge', title: 'Selvedge', tagline: 'A loom that never stops. The cloth is the history of a war between patterns.',
  ticksPerSecond: 2, warmup: 1800, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    houses: { lo: 1, hi: 16, desc: 'territories across the cloth' },
    reign: { lo: 0.1, hi: 1, desc: 'share of the widest house' },
    dye: { lo: 0.4, hi: 0.95, desc: 'mean strength of the vats' },
    tension: { lo: 0.1, hi: 1, desc: 'pull on the warp' },
    moths: { lo: 0.005, hi: 1, desc: 'moths in the wool' },
    contrast: { lo: 0, hi: 0.65, desc: 'how sharply the grounds differ' },
    guards: { lo: 0, hi: 0.4, desc: 'share of the cloth held by guard stripes' },
    boredom: { lo: 0, hi: 1.5, desc: 'how tired the weaver is of what is on the loom' },
  },
  forces: {
    boredom: 'long rule tires the weaver and weakens a motif',
    scarcity: 'vats drain with use and refill as slowly as the plants grow',
    mutation: 'copying slips, and variants open inside tired cloth',
    tension: 'wide territories pull the warp until a thread snaps',
    contrast: 'a colour that is everywhere stops standing out',
    moths: 'moths eat pale wool and weaken what they hole',
    mordant: 'alum fixes the wool against moths, and runs short',
    guards: 'old borders grow guard stripes and harden',
  },
  shocks: { swarm: 'moths pour in through the window', drought: 'the dye garden withers', slash: 'someone cuts half the warp' },
};

export const UNLOCKS = [
  ['shears', 'Shears', 8], ['book', 'Sample book', 60], ['lavender', 'Lavender', 160], ['green', 'Green vat', 420], ['mirror', 'Second weaver', 1000],
  ['caravan', 'Caravan', 2200], ['comb', 'Beating comb', 4200], ['iron', 'Iron black', 7500], ['silk', 'Silk', 12000], ['great', 'Great knot', 20000],
];
export const HOOKS = 15, NAILS = 6, BOOK = 6;
const clampIndex = (v, n) => Math.min(n - 1, Math.max(0, Math.floor((Number(v) || 0) * n)));
const mod = (a, n) => ((a % n) + n) % n;

export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed);
  const s = {
    t: 0, row: 0, ablate, dyes: [1, 0.8, 0.75, 0.7, 0.8, 0.8, 0.8, 0.8], plants: [1, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7], open: [0, 1, 2, 3, 4],
    moths: 0.12, alum: 0.6, tension: 0.2, houses: [], nextId: 1, swarming: false, silver: 0, worth: 0, owned: [], nails: 0, wall: [], book: [], herbs: [], cuts: 0, notable: 0,
    plucked: -99, story: { births: 0, heals: 0, snaps: 0, longest: 0, reigns: [] }, caravan: 0, hole: 0,
  };
  const cloth = new Cloth([rng.int(5), rng.int(4), rng.int(4), 2, 0, 1, 3, 0]);
  const g = found(rng, s.open);
  s.houses.push({ m: cloth.addMotif(g, -1, 0, s.nextId++), b: 0.3, wear: 0, born: 0, peak: 0 });
  cloth.do(0, 0, Math.round(FIELD / 2), 0);
  const sim = wrap(s, cloth, rng);
  while (s.cuts < 1 || cloth.rows < 0) { sim.tick(); if (s.row > 2000) break; }
  for (let i = 0; i < 2 * (END + 190); i++) sim.tick();
  sim.drainEvents();
  Object.assign(s, { t: 0, silver: 0, worth: 0, cuts: 0, notable: 0, wall: [] });
  return sim;
}

export function loadSim(str) {
  const { cloth: c, fronts, rng, ...s } = JSON.parse(str);
  const cloth = Cloth.load(c);
  cloth.fronts.forEach((q, i) => Object.assign(q, fronts[i]));
  return wrap(s, cloth, makeRng(rng));
}

function wrap(s, cloth, rng) {
  const off = new Set(s.ablate);
  let events = [];
  const say = (type, more) => { if (events.length < 400) events.push({ type, row: s.row, ...more }); };
  const house = (m) => s.houses.find((h) => h.m === m);
  const has = (u) => s.owned.includes(u);

  const edges = (i) => [i ? cloth.fronts[i - 1].x : 0, i < cloth.fronts.length ? cloth.fronts[i].x : FIELD];
  const widths = () => {
    for (const h of s.houses) h.w = 0;
    cloth.seats.forEach((q, i) => { const [a, b] = edges(i); const h = house(q.m); if (h) h.w += Math.max(0, b - a); });
    for (const h of s.houses) h.w /= FIELD;
  };
  const ink = (h) => {
    const p = cloth.motifs[h.m].pal, w = [0.4, 0.15, 0.2, 0.15, 0.1];
    let v = 0;
    for (let i = 0; i < 5; i++) v += w[i] * Math.min(1, s.dyes[p[i]]);
    return v;
  };
  const standout = (h) => {
    const f = cloth.motifs[h.m].pal[0];
    let v = 0;
    for (const o of s.houses) v += o.w * CONTRAST[f][cloth.motifs[o.m].pal[0]];
    return v;
  };
  const contrast = () => s.houses.reduce((a, h) => a + h.w * standout(h), 0);
  const strength = (h) => 0.06 * (gene(cloth.motifs[h.m].g, 'hard') - 4.5)
    + (off.has('scarcity') ? 0 : 1.4 * (ink(h) - 0.5))
    - (off.has('boredom') ? 0 : h.b)
    + (off.has('contrast') ? 0 : 0.4 * standout(h))
    - (off.has('tension') ? 0 : 0.8 * s.tension * h.w)
    - 0.7 * h.wear + ((cloth.silk >> h.m) & 1 ? 0.12 : 0);

  const guardColours = (a, b) => {
    const fa = cloth.motifs[a].pal[0], fb = cloth.motifs[b].pal[0];
    const pick = (f) => s.open.reduce((m, d) => (f(d) > f(m) ? d : m), s.open[0]);
    const o = pick((d) => Math.min(CONTRAST[d][fa], CONTRAST[d][fb]) + (lum[d] < 0.3 ? 0.15 : 0));
    const p = pick((d) => (d === o ? -1 : CONTRAST[d][o] + (lum[d] > 0.6 ? 0.15 : 0) - 0.4 * (d === fa || d === fb)));
    const q = pick((d) => (d === o || d === p ? -1 : Math.min(CONTRAST[d][p], CONTRAST[d][o]) - 0.5 * (d === fa || d === fb)));
    return o | (p << 3) | (q << 6);
  };

  /** A motif with no room to repeat loses its shape. */
  const cramped = (i) => { const [a, b] = edges(i), m = cloth.motifs[cloth.seats[i].m]; return 0.35 * Math.max(0, 1 - (b - a) / Math.min(60, m.tile.w)); };

  // ----- fronts -----
  function steer(i) {
    const q = cloth.fronts[i], L = house(cloth.seats[i].m), R = house(cloth.seats[i + 1].m);
    const d = strength(L) - strength(R) - cramped(i) + cramped(i + 1), age = s.row - q.born;
    const hold = 0.05 + (off.has('guards') ? 0 : 0.095 * (q.gw - 1));
    const like = CONTRAST[cloth.motifs[L.m].pal[0]][cloth.motifs[R.m].pal[0]];
    const m = Math.abs(d) - hold + (off.has('contrast') ? 0 : 0.8 * Math.max(0, 0.4 - like)); // like grounds blur, and the stronger runs over the weaker
    const speed = m < 0 ? 0 : m < 0.1 ? 4 : m < 0.24 ? 3 : m < 0.45 ? 2 : 1;
    const habit = gene(cloth.motifs[(d > 0 ? L : R).m].g, 'habit');
    const dir = speed ? (d > 0 ? 1 : -1) : 0;
    if (dir !== q.dir || (speed && speed !== q.every)) cloth.do(1, i, dir + 1, speed, habit);
    q.until = cloth.clock + (speed ? 24 : 16);
    if (!off.has('guards')) {
      const slim = Math.min(...[i, i + 1].map((k) => { const [a, b] = edges(k); return b - a; })); // no room for a broad stripe beside a narrow house
      const gw = Math.min(5, Math.max(1, Math.floor(slim / 6)), speed === 1 ? 1 : speed === 2 ? Math.min(q.gw, 2) : 1 + Math.floor(age / 26));
      if (gw !== q.gw && Math.abs(gw - q.gw) >= 1) { cloth.do(4, i, q.gw + Math.sign(gw - q.gw), q.style); if (q.gw === 5) say('border', { x: q.x, age }); }
    }
    s.story.longest = Math.max(s.story.longest, age);
  }
  const opening = (i) => [cloth.fronts[i - 1], cloth.fronts[i]].some((q) => q && s.row - q.born < 6 && q.gw === 1);
  const greet = (q, run) => { q.born = s.row; q.until = cloth.clock + run; };

  function open(i, x, g, par, gen, big = 0) {
    const host = cloth.seats[i].m, m = cloth.addMotif(g, par, gen, s.nextId++, big), t = cloth.motifs[m].tile, old = house(host);
    if (old.b > 0) old.b *= 0.2; // variety refreshes the weaver, so the host may close over it again
    cloth.do(2, i, x, m, Math.round(t.h / 2), guardColours(host, m), gene(cloth.motifs[m].g, 'guard'));
    const run = 14 + gene(cloth.motifs[m].g, 'hard');
    greet(cloth.fronts[i], run); greet(cloth.fronts[i + 1], run);
    s.houses.push({ m, b: off.has('boredom') ? 0 : -0.45, wear: 0, born: s.row, peak: 0, w: 0 });
    s.story.births++;
    say('birth', { m, x });
    return m;
  }
  function marry(i, g, par, gen) {
    const m = cloth.addMotif(g, par, gen, s.nextId++);
    cloth.do(11, i, m, Math.round(cloth.motifs[m].tile.h / 2), guardColours(cloth.seats[i].m, m), guardColours(m, cloth.seats[i + 1].m), gene(cloth.motifs[m].g, 'guard'));
    greet(cloth.fronts[i], 18); greet(cloth.fronts[i + 1], 18);
    s.houses.push({ m, b: off.has('boredom') ? 0 : -0.45, wear: 0, born: s.row, peak: 0, w: 0 });
    s.story.births++;
    say('marriage', { m, x: cloth.fronts[i].x });
  }
  function close(i) {
    const m = cloth.seats[i].m, inner = i > 0 && i < cloth.seats.length - 1;
    const L = inner && cloth.seats[i - 1].m, R = inner && cloth.seats[i + 1].m, heal = inner && L === R;
    cloth.do(3, i, heal ? 1 : 0, inner && !heal ? guardColours(L, R) : 0, inner ? gene(cloth.motifs[L].g, 'guard') : 0);
    if (inner && !heal) greet(cloth.fronts[i - 1], 12);
    if (!cloth.seats.some((q) => q.m === m)) {
      const h = house(m);
      s.houses = s.houses.filter((o) => o !== h);
      if (heal) s.story.heals++;
      say(heal ? 'medallion' : 'death', { m, age: s.row - h.born });
    }
  }
  /** Knot nearest x that lies on a motif column of the seat, with room on both sides. */
  const column = (i, x, room = 14) => {
    const [a, b] = edges(i), q = cloth.seats[i], half = cloth.motifs[q.m].tile.w / 2;
    let c = Math.round(q.ax + Math.round((x - q.ax) / half) * half);
    if (c < a + room || c > b - room) c = Math.round(x);
    return Math.min(b - room, Math.max(a + room, c));
  };
  const fresh = () => { const l = s.open.filter((d) => s.dyes[d] > 0.35); return l.length > 3 ? l : s.open; };
  function mutate(i, x, boldness = 1) {
    const [a, b] = edges(i);
    if (b - a < 34 || cloth.motifs.length > 40) return false;
    const q = cloth.seats[i], p = cloth.motifs[q.m], other = rng.pick(cloth.seats).m;
    let g = null;
    for (let k = 0; k < 6; k++) { g = breed(p.g, cloth.motifs[other].g, rng, fresh(), boldness); if (off.has('contrast') || CONTRAST[gene(g, 'f')][p.pal[0]] > 0.3) break; }
    open(i, column(i, x), g, q.m, Math.min(999, p.gen + 1));
    return true;
  }

  function sow() {
    if (off.has('mutation') || cloth.motifs.length > 40) return;
    const dull = off.has('contrast') ? 1 : 1 + 12 * Math.max(0, 0.25 - contrast()); // cloth of one ground invites another
    for (let i = 0; i < cloth.seats.length; i++) {
      const [a, b] = edges(i), w = (b - a) / FIELD, h = house(cloth.seats[i].m);
      if (b - a < 56) continue;
      if (rng.chance((0.0006 + 0.011 * w * Math.min(1, Math.max(0, h.b))) * dull)) { mutate(i, (a + b) / 2 + (rng.chance(0.7) ? 0 : rng.range(-0.3, 0.3) * (b - a)), 1); return; }
    }
    for (let i = 0; i < cloth.fronts.length; i++) {
      const q = cloth.fronts[i], [a] = edges(i), [, b] = edges(i + 1);
      if (q.gw >= 4 && q.x - a > 24 && b - q.x > 24 && rng.chance(0.002)) {
        const l = cloth.motifs[cloth.seats[i].m], r = cloth.motifs[cloth.seats[i + 1].m];
        marry(i, breed(l.g, r.g, rng, fresh(), 0), cloth.seats[i].m, Math.max(l.gen, r.gen) + 1);
        return;
      }
    }
    if (rng.chance(1 / 2500)) { // a traveller sits down at the loom
      const i = rng.int(cloth.seats.length), [a, b] = edges(i);
      if (b - a > 50) { open(i, column(i, (a + b) / 2), found(rng, fresh()), -1, 0); say('traveller', {}); }
    }
  }

  // ----- the workshop -----
  function dyeing() {
    const use = new Array(8).fill(0), o = (cloth.rows - 1) * W;
    for (let x = 0; x < W; x += 2) { const v = cloth.cells[o + x] & 63; if (v < 8) use[v] += 2 / W; }
    if (has('green')) { use[2] += use[5] * 0.5; use[3] += use[5] * 0.5; }
    let pale = 0, dyed = 0;
    for (const d of s.open) {
      if (d) {
        const D = s.dyes[d], P = s.plants[d];
        if (off.has('scarcity')) s.dyes[d] += (1 - D) * 0.02;
        else {
          const pick = d === 6 ? 0 : 0.012 * P * Math.max(0, 1 - D);
          s.dyes[d] = D + pick - 0.026 * use[d] * D - 0.03 * Math.max(0, D - 0.8); // a brimming bath goes off
          s.plants[d] = P + 0.012 * P * (1 - P) - 0.6 * pick + 0.00002;
        }
        const lv = s.dyes[d] * 12;
        if (Math.abs(lv - cloth.tone[d]) > 0.8) cloth.do(5, d, Math.min(15, Math.round(lv)));
        if (D >= 0.2 && s.dyes[d] < 0.2) say('dry', { d });
        if (D <= 0.9 && s.dyes[d] > 0.9) say('ripe', { d });
      }
      pale += use[d] * (d ? Math.max(0, 0.6 - s.dyes[d]) : 1);
      if (d) dyed += use[d];
    }
    return [pale, dyed];
  }
  function moths(pale, dyed) {
    if (off.has('moths')) { s.moths *= 0.99; return; }
    const M = s.moths, K = s.alum;
    const fix = off.has('mordant') ? 0 : K;
    s.moths = M + M * (0.068 * pale * (1 - fix) - 0.005 - 0.045 * M) + 0.00004 + 0.02 * M * rng.gauss();
    s.alum = K + 0.0048 * (1 - K) - 0.0022 * dyed * K - 0.03 * K * M; // dyeing takes alum too
    s.moths = Math.max(0.0005, s.moths);
    for (const h of s.houses) { h.wear *= 0.997; if (cloth.motifs[h.m].pal.includes(7)) h.wear += 0.0012 * h.w; }
    if (cloth.rows > 90 && rng.chance(0.05 * M)) {
      for (let k = 0; k < 6; k++) {
        const r = cloth.rows - 12 - rng.int(Math.min(170, cloth.rows - 60)), x = BAND + rng.int(FIELD), v = cloth.cells[r * W + x];
        const near = s.herbs.some((q) => Math.abs(q.x * W - x) < 45);
        if (v >= 8 || (v && s.dyes[v] > 0.4) || near) continue;
        const size = 1 + rng.int(2), m = cloth.owner[r * W + x];
        cloth.do(6, r, x, size);
        const h = house(m);
        if (h) h.wear = h.wear + 0.12 * size;
        s.hole++;
        say('hole', { r, x });
        break;
      }
    }
    if (s.moths > 0.5 && !s.swarming) { s.swarming = true; say('swarm', {}); }
    if (s.moths < 0.2) s.swarming = false;
  }
  function pull() {
    if (off.has('tension')) { s.tension *= 0.99; return; }
    let sq = 0;
    for (const h of s.houses) sq += h.w * h.w;
    s.tension += 0.010 * sq * (1 - s.tension) - 0.002 * s.tension;
    if (s.tension > 0.45 && rng.chance(0.03 * (s.tension - 0.45))) snap(-1);
  }
  function snap(x) {
    let i = 0, best = 0;
    cloth.seats.forEach((_, k) => { const [a, b] = edges(k); if (x >= 0 ? x >= a && x < b : b - a > best) { i = k; best = b - a; } });
    const [a, b] = edges(i), at = x >= 0 ? x : rng.range(a + 0.25 * (b - a), b - 0.25 * (b - a));
    s.tension *= 0.45; s.story.snaps++;
    say('snap', { x: at });
    if (off.has('mutation') || !mutate(i, at, 2)) return;
  }

  function weaveRow() {
    s.row++;
    const field = cloth.weave();
    if (field) {
      widths();
      for (let i = 0; i < cloth.seats.length && cloth.seats.length > 1; i++) { const [a, b] = edges(i); if (b - a < 4 && !opening(i)) { close(i--); widths(); } }
      for (const h of s.houses) {
        if (off.has('boredom')) h.b = 0.02; else if (s.row - h.born < 75) h.b += 0.0135; // a craze, then a surfeit
        else h.b += (0.0006 + 0.0052 * h.w ** 1.5) * (0.5 + 0.11 * gene(cloth.motifs[h.m].g, 'hard')) - 0.0016 * (1 - h.w) * h.b;
        if (h.w > h.peak) { if (h.peak < 0.5 && h.w >= 0.5) { say('reign', { m: h.m }); s.notable++; if (s.story.reigns.length < 6) s.story.reigns.push(h.m); } h.peak = h.w; }
      }
      for (let i = 0; i < cloth.fronts.length; i++) if (cloth.clock >= cloth.fronts[i].until) steer(i);
      sow();
      pull();
    }
    moths(...dyeing());
    s.herbs = s.herbs.filter((q) => q.until > s.row);
    if (!cloth.endAt && cloth.rows >= LONGEST) { cloth.do(7); say('bind', {}); }
    if (cloth.endAt && cloth.rows >= cloth.endAt + END - BAND) takeDown();
  }

  // ----- cutting down a finished carpet -----
  const hooks = () => HOOKS + s.nails, nail = () => 4000 * 2 ** s.nails;
  function appraise() {
    const n = Math.max(1, cloth.rows - 2 * END), st = s.story, hue = new Array(8).fill(0);
    for (let i = END * W; i < (cloth.rows - END) * W; i += 7) { const v = cloth.cells[i] & 63; if (v < 8) hue[v]++; }
    const tot = hue.reduce((a, b) => a + b, 0) || 1;
    let mix = 0;
    for (const v of hue) if (v) mix -= (v / tot) * Math.log(v / tot);
    const holes = cloth.holes.reduce((a, q) => a + q[2], 0), whole = 1 / (1 + holes * 0.05);
    const value = Math.round(12 * (n / 200) ** 1.4 * (1 + 0.12 * cloth.motifs.length) * (1 + 0.3 * st.heals + Math.min(2, st.longest / 250)) * mix * whole * (cloth.silk ? 1.5 : 1));
    return { value, whole, mix, rows: n, houses: cloth.motifs.length, medallions: st.heals, longest: st.longest, hue: hue.indexOf(Math.max(...hue)), snaps: st.snaps };
  }
  function takeDown() {
    const a = appraise(), byHand = !!s.byHand, c = s.caravan;
    if (byHand && c && a.hue === c.hue && a.rows >= c.rows) { a.value *= 2; a.ordered = true; s.caravan.until = s.row; say('commission', { hue: c.hue }); }
    const piece = { id: ++s.cuts, at: s.row, ...a, lead: s.houses.reduce((m, h) => ((h.w ?? 0) > (m.w ?? 0) ? h : m), s.houses[0]).m, cloth: cloth.save(), pin: false };
    const paid = byHand ? 0 : Math.round(a.value * 0.5);
    s.worth += byHand ? a.value : paid;
    if (byHand) {
      s.wall.push(piece);
      if (s.wall.length > hooks()) { // the cheapest makes room, or the new one if everything else is kept
        const i = s.wall.reduce((m, c, k) => (!c.pin && c.id !== piece.id && (m < 0 || c.value < s.wall[m].value) ? k : m), -1);
        sell(i < 0 ? s.wall.length - 1 : i);
      }
    } else s.silver += paid;
    say('cut', { piece: byHand ? piece : { ...piece }, byHand, paid });
    restart();
  }
  function sell(i) {
    const c = s.wall[i < 0 ? 0 : i];
    if (!c) return false;
    s.wall.splice(i < 0 ? 0 : i, 1);
    s.silver += c.value;
    say('sold', { id: c.id, value: c.value });
    return true;
  }
  function restart() {
    s.shed = [cloth.save(), ...(s.shed ?? [])].slice(0, 2); // still on the beam below the new piece
    const old = cloth, lead = s.houses.reduce((m, h) => ((h.w ?? 0) > (m.w ?? 0) ? h : m), s.houses[0]);
    const b = old.border.slice(), p = old.motifs[lead.m].pal;
    // the new border takes its colours from the ruling house and one or two habits from the last border
    if (rng.chance(0.7)) b[0] = rng.int(10);
    if (rng.chance(0.5)) b[1] = rng.int(4);
    if (rng.chance(0.5)) b[2] = rng.int(4);
    const far = s.open.slice().sort((x, y) => CONTRAST[y][p[0]] * s.dyes[y] - CONTRAST[x][p[0]] * s.dyes[x]);
    b[3] = far[rng.int(2)]; b[4] = p[0];
    const probe = p.slice(); // reuse the motif rules to keep the border legible
    const g = old.motifs[lead.m].g.slice();
    g.splice(15, 5, b[3], CONTRAST[b[3]][p[1]] > 0.42 ? p[1] : b[4], ...probe.slice(2));
    [b[3], b[4], b[5], b[6], b[7]] = palette(mend(g, s.open, rng));
    const next = new Cloth(b), map = new Map();
    for (const h of s.houses) { const m = old.motifs[h.m]; map.set(h.m, next.addMotif(m.g, -1, m.gen, m.id, m.big)); }
    old.seats.forEach((q, i) => {
      const t = old.motifs[q.m], ay = mod(q.ay - old.clock, t.tile.h), f = old.fronts[i - 1];
      if (!i) next.do(0, map.get(q.m), q.ax, ay);
      else next.do(9, map.get(q.m), q.ax, ay, f.x, f.pal[0] | (f.pal[1] << 3) | (f.pal[2] << 6), f.gw, f.style);
    });
    next.fronts.forEach((q, i) => { q.born = old.fronts[i].born; q.until = 0; });
    for (const h of s.houses) { if ((old.silk >> h.m) & 1) next.do(8, map.get(h.m)); h.m = map.get(h.m); }
    for (let d = 0; d < 8; d++) if (d && old.tone[d] !== next.tone[d]) next.do(5, d, old.tone[d]);
    cloth = next;
    s.byHand = false;
    s.story = { births: 0, heals: 0, snaps: 0, longest: 0, reigns: [] };
  }

  // ----- hands -----
  const open_ = () => !cloth.endAt && cloth.rows > END + 2;
  const spot = (v) => { const k = Math.round((Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5) * (W - 1)) - BAND; return Math.min(FIELD - 1, Math.max(0, k)); };
  const seatAt = (k) => { let i = 0; while (i < cloth.fronts.length && cloth.fronts[i].x <= k) i++; return i; };
  const frontNear = (k, d) => { let j = -1; cloth.fronts.forEach((q, i) => { if (Math.abs(q.x - k) <= d && (j < 0 || Math.abs(q.x - k) < Math.abs(cloth.fronts[j].x - k))) j = i; }); return j; };
  const price = {
    pour: (d) => Math.round(5 + 14 * s.dyes[d]), tie: () => 14, great: () => 60, lavender: () => 12, silk: () => 50, nail,
  };
  const room = (k) => { const [a, b] = edges(seatAt(k)); return b - a >= 34; };
  const calm = () => s.row - s.plucked >= 6 && open_() && cloth.motifs.length <= 40;

  function pluckAt(k) {
    const j = frontNear(k, 5);
    if (j >= 0) {
      const [a] = edges(j), [, b] = edges(j + 1), x = cloth.fronts[j].x;
      if (x - a > 14 && b - x > 14) {
        const l = cloth.motifs[cloth.seats[j].m], r = cloth.motifs[cloth.seats[j + 1].m];
        marry(j, breed(l.g, r.g, rng, fresh(), 1), cloth.seats[j].m, Math.max(l.gen, r.gen) + 1);
        return true;
      }
    }
    return mutate(seatAt(k), k, 1);
  }
  function plantAt(k, slot, big) {
    const i = seatAt(k), [a, b] = edges(i), from = s.book[slot];
    if (b - a < 34 || !from) return false;
    open(i, column(i, k), mend(decode(from.g), s.open, rng), -1, from.gen, big);
    return true;
  }
  /** The hand's work, repeated by the second weaver on the far side. */
  const both = (k, f) => { const ok = f(k); if (has('mirror') && Math.abs(FIELD - 1 - 2 * k) > 40 && cloth.motifs.length <= 40) { widths(); f(FIELD - 1 - k); } return ok; };
  const strain = (v) => {
    s.tension += v;
    if (s.tension > 0.95) {
      const k = BAND + rng.int(FIELD), r = cloth.rows - 3;
      cloth.do(6, r, k, 3); s.hole++;
      snap(k - BAND);
    }
  };
  const rowAt = (y) => cloth.rows - 1 - Math.round((Number.isFinite(+y) ? Math.min(2, Math.max(0, +y)) : 0) * 255);

  const hands = {
    pluck(q) { if (!calm() || !both(spot(q.x), pluckAt)) return false; s.plucked = s.row; strain(0.07); return true; },
    cut() { if (has('shears') && cloth.endAt && !s.byHand) return (s.byHand = true); if (!has('shears') || !open_() || cloth.rows < 2 * END + 60) return false; cloth.do(7); s.byHand = true; say('bind', { byHand: true }); return true; },
    pour(q) {
      const vats = s.open.slice(1), d = vats.includes(q.d) ? q.d : vats[clampIndex(q.x, vats.length)], c = price.pour(d);
      if (s.silver < c || s.dyes[d] >= 1) return false;
      s.silver -= c; s.dyes[d] += 0.35; say('pour', { d });
      return true;
    },
    keep(q) {
      if (!has('book')) return false;
      const m = motifAt(q.x, q.y);
      if (!m) return false;
      const g = encode(m.g);
      if (s.book.some((b) => b.g === g)) return false;
      s.book.push({ g, gen: m.gen });
      if (s.book.length > BOOK) s.book.shift();
      return true;
    },
    tie(q) {
      if (!has('book') || !calm() || s.silver < price.tie()) return false;
      const slot = Number.isInteger(q.slot) ? q.slot : clampIndex(q.y, s.book.length);
      if (!both(spot(q.x), (k) => plantAt(k, slot, 0))) return false;
      s.silver -= price.tie(); s.plucked = s.row;
      return true;
    },
    great(q) {
      if (!has('great') || !calm() || s.silver < price.great()) return false;
      const slot = Number.isInteger(q.slot) ? q.slot : clampIndex(q.y, s.book.length);
      if (!plantAt(spot(q.x), slot, 1)) return false;
      s.silver -= price.great(); s.plucked = s.row; strain(0.12);
      return true;
    },
    lavender(q) {
      if (!has('lavender') || s.silver < price.lavender() || s.herbs.length >= 3) return false;
      s.silver -= price.lavender(); s.herbs.push({ x: (spot(q.x) + BAND) / W, until: s.row + 900 });
      return true;
    },
    comb(q) {
      if (!has('comb') || !open_() || s.row - (s.combed ?? -99) < 12) return false;
      const k = spot(q.x), j = frontNear(k, 12), dir = Math.sign(spot(q.x2) - k);
      if (j < 0 || !dir) return false;
      cloth.do(1, j, dir + 1, 1, 1); cloth.fronts[j].until = cloth.clock + 24;
      s.combed = s.row; strain(0.05);
      return true;
    },
    silk(q) {
      if (!has('silk') || !open_() || s.silver < price.silk()) return false;
      const m = cloth.seats[seatAt(spot(q.x))].m;
      if (m > 29 || (cloth.silk >> m) & 1) return false;
      s.silver -= price.silk(); cloth.do(8, m);
      return true;
    },
    darn(q) {
      const r = rowAt(q.y), x = Math.round((+q.x || 0) * (W - 1));
      const h = cloth.holes.find((a) => Math.abs(a[0] - r) <= 7 && Math.abs(a[1] - x) <= 7);
      if (!h) return false;
      cloth.do(10, h[0], h[1]);
      const o = house(cloth.owner[h[0] * W + h[1]]);
      if (o) o.wear *= 0.6;
      return true;
    },
    sell(q) { return s.wall.length > 0 && sell(Number.isInteger(q.i) ? Math.min(s.wall.length - 1, Math.max(0, q.i)) : clampIndex(q.x, s.wall.length)); },
    pin(q) { const c = s.wall[Number.isInteger(q.i) ? q.i : -1]; if (!c) return false; c.pin = !c.pin; return true; },
  };
  function motifAt(x, y) {
    const m = cloth.owner[Math.max(0, rowAt(y)) * W + BAND + spot(x)];
    return m === 255 ? null : cloth.motifs[m];
  }
  function buy(id) {
    if (id === 'nail') {
      if (s.owned.length < UNLOCKS.length || s.nails >= NAILS || s.silver < nail()) return false;
      s.silver -= nail(); s.nails++;
      say('unlock', { id });
      return true;
    }
    const i = UNLOCKS.findIndex((u) => u[0] === id);
    if (i < 0 || i > s.owned.length + 1 || has(id) || s.silver < UNLOCKS[i][2]) return false;
    s.silver -= UNLOCKS[i][2]; s.owned.push(id);
    if (id === 'green') s.open.push(5);
    if (id === 'caravan') { s.open.push(6); s.nextCaravan = s.row + 60; }
    if (id === 'iron') s.open.push(7);
    say('unlock', { id });
    return true;
  }

  // ----- caravans, wages -----
  function road() {
    if (!has('caravan')) return;
    if (s.caravan) { if (s.row > s.caravan.until) { s.caravan = null; s.nextCaravan = s.row + 900 + rng.int(1200); say('leaves', {}); } return; }
    if (s.row < s.nextCaravan) return;
    s.caravan = { until: s.row + 1200, hue: rng.pick([1, 1, 2, 2, 0, 3, 4]), rows: 160 + 40 * rng.int(5) };
    s.dyes[6] = Math.min(1.2, s.dyes[6] + 0.7);
    say('caravan', { ...s.caravan });
  }
  function wages() {
    let v = 0;
    for (const c of s.wall) v += c.value;
    const w = 0.1 + 0.0004 * v;
    s.silver += w; s.worth += w;
  }

  const sim = {
    meta, state: s,
    get cloth() { return cloth; },
    get open() { return open_(); },
    get hooks() { return hooks(); },
    price: (id, d) => price[id]?.(d) ?? 0,
    /** What is under a point of the cloth, and what pushes it. */
    look(x, y) {
      const r = rowAt(y), k = Math.round(x * (W - 1));
      if (r < 0) return null;
      const m = cloth.owner[r * W + k], live = m !== 255 && house(m);
      widths();
      return {
        row: r, m, motif: cloth.motifs[m] ?? null, border: k < BAND || k >= W - BAND, hole: cloth.holes.find((a) => Math.abs(a[0] - r) <= 7 && Math.abs(a[1] - k) <= 7) ?? null,
        house: live ? { ...live, ink: ink(live), standout: standout(live), strength: strength(live) } : null,
      };
    },
    /** What a house on the loom has going for it. */
    weigh(m) { widths(); const h = house(m); return h ? { ink: ink(h), standout: standout(h), strength: strength(h) } : null; },
    /** Middle of the first territory a house holds, 0..1 across the loom. */
    seatOf(m) { const i = cloth.seats.findIndex((q) => q.m === m); if (i < 0) return null; const [a, b] = edges(i); return (BAND + (a + b) / 2) / (W - 1); },
    /** Every front and which way it is being pushed. */
    pushes() {
      widths();
      return cloth.fronts.map((q, i) => {
        const l = house(cloth.seats[i].m), r = house(cloth.seats[i + 1].m);
        return { x: (BAND + q.x) / W, dir: q.every ? q.dir : 0, every: q.every, age: s.row - q.born, d: l && r ? strength(l) - strength(r) : 0 };
      });
    },
    tick() {
      s.t++;
      if (s.t % ROW_TICKS === 1) { weaveRow(); road(); wages(); }
    },
    metrics() {
      widths();
      const lead = s.houses.reduce((m, h) => (h.w > m.w ? h : m), s.houses[0]);
      return {
        houses: cloth.seats.length, reign: lead.w, dye: s.open.reduce((a, d) => a + (d ? Math.min(1, s.dyes[d]) : 0), 0) / (s.open.length - 1),
        tension: s.tension, moths: s.moths, contrast: contrast(),
        guards: cloth.fronts.reduce((a, q) => a + 2 * q.gw + 1, 0) / FIELD, boredom: s.houses.reduce((a, h) => a + h.w * Math.max(0, h.b), 0),
      };
    },
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const next = UNLOCKS.filter((u) => !has(u[0])).slice(0, 2).map(([id, label, cost]) => ({ id: `buy:${id}`, label, cost, ready: s.silver >= cost }));
      const list = [
        { id: 'pluck', label: 'Pluck a warp thread', cost: 0, ready: calm() },
        { id: 'pour', label: 'Pour dye', cost: 5, ready: s.silver >= 19 },
        { id: 'darn', label: 'Darn a hole', cost: 0, ready: cloth.holes.length > 0 },
      ];
      if (has('shears')) list.push({ id: 'cut', label: 'Cut the carpet', cost: 0, ready: open_() && cloth.rows >= 2 * END + 60 }, { id: 'sell', label: 'Sell from the wall', cost: 0, ready: s.wall.length > 0 });
      if (has('book')) list.push({ id: 'keep', label: 'Keep a motif', cost: 0, ready: true }, { id: 'tie', label: 'Tie in a motif', cost: 14, ready: calm() && s.book.length > 0 && s.silver >= 14 });
      if (has('lavender')) list.push({ id: 'lavender', label: 'Hang lavender', cost: 12, ready: s.silver >= 12 && s.herbs.length < 3 });
      if (has('comb')) list.push({ id: 'comb', label: 'Push a border', cost: 0, ready: open_() && cloth.fronts.length > 0 });
      if (has('silk')) list.push({ id: 'silk', label: 'Work in silk', cost: 50, ready: open_() && s.silver >= 50 });
      if (has('great')) list.push({ id: 'great', label: 'Tie the great knot', cost: 60, ready: calm() && s.book.length > 0 && s.silver >= 60 });
      if (!next.length && s.nails < NAILS) next.push({ id: 'buy:nail', label: 'A nail', cost: nail(), ready: s.silver >= nail() });
      return list.concat(next);
    },
    act(id, args) {
      const q = args && typeof args === 'object' ? args : {};
      if (typeof id !== 'string') return false;
      if (id.startsWith('buy:')) return buy(id.slice(4));
      return Object.hasOwn(hands, id) ? !!hands[id](q) : false;
    },
    shock(k) {
      if (k === 'swarm') { s.moths = 0.9; s.alum = 0.05; }
      if (k === 'drought') for (let d = 1; d < 8; d++) { s.plants[d] *= 0.05; s.dyes[d] *= 0.3; }
      if (k === 'slash') { for (const f of [0.08, 0.22, 0.36]) snap(f * FIELD); s.tension = 0.95; } // each cut thread lets something new in
    },
    progress: () => ({ score: s.worth, unlocks: s.owned.slice(), collection: s.cuts + s.notable }),
    save() {
      return JSON.stringify({ ...s, rng: rng.state(), fronts: cloth.fronts.map(({ born, until }) => ({ born, until })), cloth: cloth.save() });
    },
  };
  return sim;
}

export const bots = {
  greedy(sim, rng) {
    const list = sim.actions(), ready = (id) => list.find((a) => a.id === id)?.ready, s = sim.state;
    const up = list.find((a) => a.id.startsWith('buy:') && a.ready);
    if (up) return sim.act(up.id);
    if (ready('cut') && sim.cloth.rows > 400) return sim.act('cut');
    if (s.wall.length >= sim.hooks - 1 && ready('sell')) return sim.act('sell', { i: s.wall.reduce((m, c, i) => (c.value < s.wall[m].value ? i : m), 0) });
    if (ready('keep') && rng.chance(0.02)) sim.act('keep', { x: rng.next(), y: rng.next() * 0.3 });
    const m = sim.metrics();
    if (m.houses < 4 && m.tension < 0.6 && ready('pluck') && rng.chance(0.2)) return sim.act('pluck', { x: rng.range(0.2, 0.8) });
    if (ready('tie') && s.silver > 200 && m.houses < 5 && rng.chance(0.05)) return sim.act('tie', { x: rng.range(0.2, 0.8), slot: rng.int(s.book.length) });
    if (ready('great') && s.silver > 400 && m.reign > 0.5) return sim.act('great', { x: 0.5, slot: rng.int(s.book.length) });
    if (ready('lavender') && m.moths > 0.25) return sim.act('lavender', { x: rng.next() });
    if (ready('silk') && s.silver > 500 && rng.chance(0.01)) return sim.act('silk', { x: rng.next() });
    if (ready('pour') && s.silver > 60) { const d = s.open.slice(1).find((k) => s.dyes[k] < 0.35); if (d) return sim.act('pour', { d }); }
    if (ready('darn')) { const h = sim.cloth.holes.at(-1); return sim.act('darn', { x: h[1] / (W - 1), y: (sim.cloth.rows - 1 - h[0]) / 255 }); }
    return false;
  },
  griefer(sim, rng) {
    const s = sim.state;
    for (const a of sim.actions()) if (a.id.startsWith('buy:') && a.ready) sim.act(a.id);
    sim.act('cut');
    sim.act('pluck', { x: 0.5 });
    sim.act('comb', { x: rng.next(), x2: 1 });
    sim.act('pour', { d: 1 });
    while (s.wall.length) if (!sim.act('sell', { i: 0 })) break;
  },
};
