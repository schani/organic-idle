// Erg: a sand sea on a torus, the water under it, and the towns that live between the two.
import { makeRng } from '../../shared/rng.js';
import { N, M, makeSand } from './sand.js';
import { G, GM, K, F, FM, makeLand, makeRouter } from './land.js';
import { makePeople, price, dist, wrap, toward, YEAR, WORTH } from './people.js';
import { windName } from './names.js';

export { N, G, F, YEAR };
export const START = 400;          // the year the ledger opens
const LINES = 22;                  // of 256 swept each tick: the wind crosses the world in about six seconds
const HISTORY = [900, 2400];       // sweeps of bare wind, then ticks with people, before anyone is watching

export const meta = {
  id: 'erg', title: 'Erg', tagline: 'Dunes bury the towns, and give them back.',
  ticksPerSecond: 2, warmup: 3600, botEvery: 10, offlineCap: 8 * 3600,
  vitals: {
    relief: { lo: 9, hi: 17, desc: 'spread of dune height, metres' },
    march: { lo: 25, hi: 125, desc: 'sand on the move, cubic metres per metre per year' },
    bare: { lo: 0.1, hi: 0.6, desc: 'share of the ground swept to rock' },
    green: { lo: 0.8, hi: 10, desc: 'share of the ground under leaf, percent' },
    wells: { lo: -4, hi: 30, desc: 'how far the towns have drawn their water down, metres' },
    people: { lo: 300, hi: 8000, desc: 'people living in towns' },
    prices: { lo: 1, hi: 4, desc: 'what goods cost against their worth, where they are not made' },
    roads: { lo: 1, hi: 80, desc: 'caravans on the road' },
  },
  forces: {
    wander: 'the wind changes quarter, so dunes break and re-form instead of lining up',
    smoke: 'tall crests lose sand to the air, so no dune can swallow the rest',
    roots: 'plants grip the sand',
    recharge: 'water nobody drinks comes back',
    thirst: 'towns draw their wells down',
    burial: 'sand kills towns and palms',
    trade: 'caravans carry goods from where they are cheap to where they are dear',
  },
  shocks: { storm: 'a wind that hides the sun for years', drought: 'the water sinks and no rain comes', plague: 'three in four die' },
};

export const CHARTERS = [
  { id: 'tamarisk', cost: 30, title: 'Tamarisk', note: 'Drag a line. Roots hold sand, and drink.' },
  { id: 'well', cost: 90, title: 'Well', note: 'Tap low ground. People come to water.' },
  { id: 'dig', cost: 220, title: 'Expedition', note: 'Tap a ruin. Diggers clear it by the basket.' },
  { id: 'wall', cost: 480, title: 'Wall', note: 'Drag a line. Sand piles against it, for a while.' },
  { id: 'nomads', cost: 1000, title: 'Guest-right', note: 'Tap green ground. Herders camp, carry news, and graze it bare.' },
  { id: 'inn', cost: 2000, title: 'Caravanserai', note: 'Tap a road. Caravans rest there and trade what they know.' },
  { id: 'qanat', cost: 3800, title: 'Qanat', note: 'Drag from wet ground to dry. Water walks there underground.' },
  { id: 'fair', cost: 6500, title: 'Fair', note: 'Tap a town. Every caravan hears of it.' },
  { id: 'rain', cost: 10000, title: 'Rain prayer', note: 'Tap anywhere. The rain is taken from somewhere else.' },
  { id: 'wind', cost: 15000, title: 'Knot of winds', note: 'Drag. The wind blows that way for some years.' },
];
const TOOLS = {
  cairn: { label: 'Raise a cairn', cost: 8, each: 0.25, count: (s) => s.cairns.length, max: 24 },
  tamarisk: { label: 'Plant tamarisk', cost: 14, each: 0.02, count: (s) => s.leaf, max: 1e9 },
  well: { label: 'Dig a well', cost: 45, each: 0.6, count: (s) => s.wells.length + Math.max(0, s.towns.length - 5) / 2, max: 1e9 },
  dig: { label: 'Send an expedition', cost: 40, each: 0.8, count: (s) => s.caravans.filter((c) => c.kind === 'dig').length, max: 1e9 },
  wall: { label: 'Raise a wall', cost: 60, each: 0.35, count: (s) => s.walls.length, max: 1e9 },
  nomads: { label: 'Invite a band', cost: 120, each: 1.2, count: (s) => s.bands.length, max: 5 },
  inn: { label: 'Build a caravanserai', cost: 220, each: 0.8, count: (s) => s.inns.length, max: 8 },
  qanat: { label: 'Cut a qanat', cost: 380, each: 0.9, count: (s) => s.qanats.length, max: 8 },
  fair: { label: 'Call a fair', cost: 350, each: 1, count: (s) => s.towns.filter((t) => t.fair > s.t).length, max: 3 },
  rain: { label: 'Pray for rain', cost: 700, each: 1, count: (s) => (s.rain < 0.8 ? 2 : 0), max: 1e9 },
  wind: { label: 'Turn the wind', cost: 900, each: 0, count: () => 0, max: 1e9 },
};
const ARRAYS = {
  H: [Float32Array, N * N], B: [Float32Array, N * N], T: [Float64Array, G * G], Z: [Float32Array, G * G], wet: [Float32Array, G * G],
  tam: [Float32Array, F * F], palm: [Float32Array, F * F], seen: [Float32Array, F * F], hold: [Float32Array, N * N],
  wear: [Float32Array, G * G], cost: [Float32Array, G * G], air: [Float64Array, N * 4],
};

function noise(rng, k, out, amp) {
  const g = Float32Array.from({ length: k * k }, rng.next);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x / N) * k, Y = (y / N) * k, a = X | 0, b = Y | 0; let u = X - a, v = Y - b; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const c = (a + 1) % k, d = (b + 1) % k;
    out[y * N + x] += amp * ((g[b * k + a] * (1 - u) + g[b * k + c] * u) * (1 - v) + (g[d * k + a] * (1 - u) + g[d * k + c] * u) * v);
  }
}

export function createSim({ seed = 1, ablate = [] } = {}) {
  const rng = makeRng(seed);
  const s = {
    t: 0, ablate, rng: null, front: 0, axis: -1, cos: 1, sin: 0, power: 1, row: 0,
    wind: { base: rng.range(0, 6.283), split: 1, want: 1, third: 0.1, spell: 0, side: 1, era: 0, turn: 0.01 }, storm: 0, gale: 2.1, turned: null, rain: 1,
    nextId: 1, towns: [], ruins: [], caravans: [], roads: {}, cairns: [], walls: [], wells: [], inns: [], qanats: [], bands: [], relics: [], log: [],
    silver: 20, score: 0, tolls: 0, found: 0, leaf: 0, charters: [], gifts: [], saidRoad: -9999, saidWind: 0, saidRain: 0, lastToll: null,
    leaves: [0, 0], scan: { n: 0, sum: 0, sq: 0, bare: 0, green: 0, moved: 0 }, vitals: null,
  };
  for (const k in ARRAYS) s[k] = new ARRAYS[k][0](ARRAYS[k][1]);
  const { H, B, T, Z } = s, d = new Float32Array(N * N), e = new Float32Array(N * N);
  noise(rng, 4, B, 2.1); noise(rng, 9, B, 0.9); noise(rng, 23, B, 0.25);
  for (let k = 0; k < 6; k++) { // outcrops
    const x = rng.next() * N, y = rng.next() * N, r = rng.range(3.5, 8), h = rng.range(2.5, 6), q = rng.range(0, 6.28), long = rng.range(1, 2.2);
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) {
      const u = (i * Math.cos(q) + j * Math.sin(q)) / long, v = -i * Math.sin(q) + j * Math.cos(q), D = Math.hypot(u, v) / r + 0.22 * Math.sin(i * 0.9 + k) * Math.cos(j * 0.8);
      B[((y + j) & M) * N + ((x + i) & M)] += h * Math.max(0, Math.min(1, (1.15 - D) * 2.4));
    }
  }
  noise(rng, 5, d, 1.2); noise(rng, 16, d, 0.8); noise(rng, 40, d, 0.4);
  let m = 0; for (const v of d) m += Math.max(0, v - 0.6); m /= N * N;
  for (let i = 0; i < N * N; i++) H[i] = B[i] + (Math.max(0, d[i] - 0.6) * 1.5) / m;
  noise(rng, 6, e, 1); noise(rng, 13, e, 0.5);
  const b = Float32Array.from({ length: G * G }, (_, i) => { let a = 0; for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) a += B[((i / G | 0) * K + y) * N + (i % G) * K + x]; return a / 16; });
  const rank = Float32Array.from({ length: G * G }, (_, i) => b[i] * 0.45 + e[((i / G | 0) * K + 2) * N + (i % G) * K + 2]), sorted = rank.slice().sort();
  for (let i = 0; i < G * G; i++) {
    let lo = 0, hi = G * G; while (lo < hi) { const q = (lo + hi) >> 1; if (sorted[q] < rank[i]) lo = q + 1; else hi = q; }
    const p = lo / (G * G); T[i] = Z[i] = Math.min(b[i], 3.4) - 0.4 - 5 * Math.pow(p, 1.3);
  }
  s.rng = rng.state();
  s.fresh = true;
  return wrapSim(s);
}

const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p = []; for (let i = 0; i < u.length; i += 32768) p.push(String.fromCharCode.apply(null, u.subarray(i, i + 32768))); return btoa(p.join('')); };
const unb64 = (t, C) => { const q = atob(t), u = new Uint8Array(q.length); for (let i = 0; i < u.length; i++) u[i] = q.charCodeAt(i); return new C(u.buffer); };

export function loadSim(str) {
  const s = JSON.parse(str);
  for (const k in ARRAYS) s[k] = unb64(s[k], ARRAYS[k][0]);
  return wrapSim(s);
}

function wrapSim(s) {
  const rng = makeRng(s.rng), off = Object.fromEntries(s.ablate.map((k) => [k, true]));
  let events = [];
  s.ease = new Float32Array(G * G);
  Object.defineProperty(s, 'route', { value: makeRouter(s.cost), enumerable: false });
  const say = (type, text, x, y) => {
    events.push({ type, text, x: x / N, y: y / N, t: s.t });
    s.log.push({ year: year(), type, text, x: x / N, y: y / N }); if (s.log.length > 160) s.log.splice(0, 40);
  };
  const year = () => START + Math.floor(s.t / YEAR);
  const sand = makeSand(s, off), land = makeLand(s, rng, off), folk = makePeople(s, rng, off, land, say);
  ways();

  function ways() { // cairns and inns draw the caravans
    s.ease.fill(1);
    const pull = (p, r, k) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const i = (((p.y / K | 0) + y) & GM) * G + (((p.x / K | 0) + x) & GM); s.ease[i] = Math.min(s.ease[i], x || y ? (k + 1) / 2 : k); } };
    for (const c of s.cairns) if (c.up) pull(c, 2, 0.35);
    for (const c of s.inns) pull(c, 2, 0.45);
  }

  function blow() { // once per sweep: which way, how hard
    const w = s.wind;
    if (--w.era <= 0) {
      if (!w.moods?.length) w.moods = ['steady', 'double', 'confused'];
      w.kind = w.moods.splice(rng.int(w.moods.length), 1)[0]; w.era = 150 + rng.int(250);
      if (w.kind === 'steady') { w.want = rng.range(0.2, 0.7); w.third = 0.03; }        // barchans
      else if (w.kind === 'double') { w.want = rng.range(1.7, 2.3); w.third = 0.05; }  // long ridges
      else { w.want = rng.range(1.5, 2.1); w.third = 0.35; }              // stars
      w.turn = rng.gauss() * 0.005;
    }
    w.split += (w.want - w.split) * 0.02;
    w.base += w.turn + rng.gauss() * 0.012;
    if (--w.spell <= 0) { w.spell = 12 + rng.int(40); w.side = rng.chance(0.5) ? 1 : -1; w.back = rng.chance(w.third); }
    let a = w.base + (w.back ? Math.PI : (w.side * w.split) / 2) + rng.gauss() * 0.05, p = 0.75 + 0.5 * rng.next();
    if (off.wander) a = 0.7;
    if (s.turned) { a = s.turned.a; p = 1.25; if (--s.turned.left <= 0) s.turned = null; }
    if (s.storm > 0) { p *= s.gale; if (--s.storm === 0) say('calm', 'The dust comes down. Everything has moved a little.', N / 2, N / 2); }
    else if (rng.chance(0.002)) { s.storm = 12 + rng.int(16); s.gale = 2.1; say('storm', `${windName(a)[0] === 'E' ? 'An' : 'A'} ${windName(a)} storm. The sun goes out.`, N / 2, N / 2); }
    s.blows = a;
    const q = windName(a); if (q !== s.windNow) { s.windNow = q; }
    sand.turn(Math.cos(a), Math.sin(a), p);
  }

  function climate() { // once a year
    s.rain += (1 - s.rain) * 0.08 + rng.gauss() * 0.1;
    if (s.rain < 0.05) s.rain = 0.05;
    if (!off.recharge && rng.chance(0.05 * s.rain)) shower(rng.next() * N, rng.next() * N, rng.range(4, 9), 0.6);
    for (let i = 0; i < G * G; i++) if (s.wet[i] > 0.01) s.wet[i] *= 0.8; else s.wet[i] = 0;
    for (const c of s.cairns) { const u = folk.sandAt(c.x, c.y, 1) < c.sand + 1.2; if (u !== c.up) c.up = u; c.age++; }
    s.cairns = s.cairns.filter((c) => c.age < 260);
    for (const w of s.walls) { w.h -= 0.016; for (const i of w.cells) { H[i] -= 0.016; B[i] -= 0.016; } }
    s.walls = s.walls.filter((w) => w.h > 0.02);
    for (const w of s.wells) { w.age++; if (w.age === 4 || (w.age > 4 && w.age % 25 === 0)) settle(w); }
    s.wells = s.wells.filter((w) => !w.done && w.age < 120);
    for (const q of s.qanats) {
      q.age++; const a = folk.square(q.x, q.y), b = folk.square(q.x2, q.y2);
      q.clear = folk.sandAt(wrap(q.x + toward(q.x, q.x2) / 2), wrap(q.y + toward(q.y, q.y2) / 2), 2) < 7;
      if (q.clear) { const v = Math.max(0, Math.min(1.1, (T[a] - Z[a] + 3.2) * 0.4)); T[a] -= v; T[b] += v * 0.92; q.flow = v; } else q.flow = 0;
    }
    s.qanats = s.qanats.filter((q) => q.age < 300);
    for (const i of s.inns) { i.age++; i.traffic *= 0.985; i.sand = folk.sandAt(i.x, i.y, 2) - i.base; }
    s.inns = s.inns.filter((i) => { if (i.sand > 1.6) { say('buried', 'A caravanserai goes under the sand.', i.x, i.y); return false; } if (i.age > 80 && i.traffic > 5 && folk.site(i.x, i.y) > 0) { folk.found(i.x, i.y, 50, 'the road'); return false; } return i.age < 400; });
    s.leaf *= 0.97;
    if (rng.chance(0.02 * Math.pow((s.vitals?.green ?? 0) / 4, 4))) locusts();
    ways();
  }
  function locusts() { // they come when there is most to eat, and go from thicket to thicket
    let x = rng.next() * N, y = rng.next() * N, far = 90, first = null;
    const crop = (X, Y, step, keep) => { let a = 0; for (let j = -8; j <= 8; j += step) for (let i = -8; i <= 8; i += step) if (i * i + j * j <= 64) { const q = (((Y >> 1) + j) & FM) * F + (((X >> 1) + i) & FM); a += s.tam[q]; s.tam[q] *= keep; } return a; };
    for (let n = 0; n < 7; n++) {
      let top = -1, X = x, Y = y; for (let k = 0; k < 24; k++) { const u = wrap(x + rng.gauss() * far), v = wrap(y + rng.gauss() * far), a = crop(u, v, 2, 1); if (a > top) { top = a; X = u; Y = v; } }
      x = X; y = Y; far = 30; first ??= { x, y }; crop(x, y, 1, 0.15);
      for (const t of s.towns) if (dist(t, x, y) < 18) t.stock[1] *= 0.4;
    }
    const t = s.towns.slice().sort((a, b) => dist(a, first.x, first.y) - dist(b, first.x, first.y))[0];
    say('locusts', `Locusts${t ? ` over ${t.name}` : ''}. They leave the wood and the stones.`, first.x, first.y);
  }
  function settle(w) {
    const deep = folk.rockAt(w.x, w.y, 1) - T[folk.square(w.x, w.y)];
    if (deep > 4.2) { w.done = true; say('dry', 'The diggers strike dry rock.', w.x, w.y); return; }
    if (folk.sandAt(w.x, w.y, 3) > 1.5) return;
    if (s.towns.some((t) => dist(t, w.x, w.y) < 16)) { w.done = true; return; }
    w.done = true; const t = folk.found(w.x, w.y, 70, ''); t.well = deep + 1.4;
  }
  function shower(x, y, r, k) {
    for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) {
      const f = Math.exp(-2 * (i * i + j * j) / (r * r)), g = (((y / K | 0) + j) & GM) * G + (((x / K | 0) + i) & GM);
      T[g] += k * f; s.wet[g] = Math.min(1, s.wet[g] + f);
    }
    s.shower = { x: x / N, y: y / N, r: r / G, t: s.t };
    if (s.t - s.saidRain > 6 * YEAR) { s.saidRain = s.t; say('rain', 'Rain. The hollows will be green for a while.', x, y); }
  }

  const { H, B, T, Z } = s;
  function survey(y0, y1) {
    const c = s.scan;
    for (let y = y0; y < y1; y++) for (let x = y & 1, r = y * N; x < N; x += 2) { const d = H[r + x] - B[r + x]; c.sum += d; c.sq += d * d; if (d < 0.06) c.bare++; c.n++; }
  }
  function reckon() {
    const c = s.scan, m = c.sum / c.n, u = s.vitals;
    let wells = 0, dear = 0; const n = s.towns.length || 1;
    for (const t of s.towns) { const i = folk.square(t.x, t.y); wells += Z[i] - T[i]; for (let g = 0; g < 4; g++) if (g !== t.make) dear += price(t, g) / WORTH[g] / 3; }
    const now = {
      relief: Math.sqrt(Math.max(0, c.sq / c.n - m * m)) * 8, march: (sand.takeMoved() / (N * N)) * 64 * 5.2, bare: c.bare / c.n, green: (100 * s.leaves[1]) / (F * F),
      wells: (wells / n) * 8, people: s.towns.reduce((a, t) => a + t.pop, 0), prices: s.towns.length ? dear / n : 1, roads: s.caravans.length,
    };
    if (u) { u.relief = now.relief; u.bare = now.bare; u.green = now.green; u.people = now.people; for (const k of ['march', 'prices', 'roads', 'wells']) u[k] += (now[k] - u[k]) * 0.07; }
    else s.vitals = now;
    s.scan = { n: 0, sum: 0, sq: 0, bare: 0 };
  }

  function windsweep(lines) {
    while (lines > 0) {
      if (s.front === 0 && !s.set) { blow(); s.set = true; }
      const n = Math.min(lines, N - s.front);
      sand.blow(n, s.hold); lines -= n; if (s.front === 0) s.set = false;
    }
  }
  function tick() {
    s.t++;
    windsweep(LINES);
    const y1 = Math.min(N, s.row + LINES);
    sand.slide(s.row, y1); survey(s.row, y1);
    s.row = y1 & M; if (s.row === 0) reckon();
    land.water(s.t & GM); land.footing(s.t & GM); land.plants(s.t & FM);
    if (s.t % YEAR === 0) climate();
    folk.tick();
  }

  if (s.fresh) {
    delete s.fresh;
    for (let k = 0; k < HISTORY[0]; k++) { windsweep(N); sand.slide(0, N); }
    sand.takeMoved(); s.storm = 0;
    for (let i = 0; i < F * F; i++) { const x = (i % F) * 2, y = (i / F | 0) * 2; s.seen[i] = H[y * N + x]; }
    for (let r = 0; r < G; r++) land.footing(r);
    for (let k = 0; k < 7; k++) { const p = folk.seek(rng.next() * N, rng.next() * N, 70); if (p) folk.found(p.x, p.y, 90 + rng.int(160), ''); }
    for (let k = 0; k < HISTORY[1]; k++) tick();
    s.silver = 24; s.score = 0; s.tolls = 0; s.storm = 0; events = [];
  }

  // ——— the player
  const unit = (v) => { v = +v; return Number.isFinite(v) ? (((v % 1) + 1) % 1) * N : N / 2; };
  const priceOf = (id) => { const T = TOOLS[id]; return s.gifts.includes(id) ? 0 : Math.round(T.cost * (1 + T.each * T.count(s))); };
  const line = (x, y, x2, y2, max, f) => {
    let dx = toward(x, x2), dy = toward(y, y2); const d = Math.hypot(dx, dy) || 1, k = Math.min(1, max / d); dx *= k; dy *= k;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5)); for (let i = 0; i <= n; i++) f(wrap(x + (dx * i) / n), wrap(y + (dy * i) / n));
    return { x: wrap(x + dx), y: wrap(y + dy) };
  };
  const DO = {
    cairn(x, y) { s.cairns.push({ id: s.nextId++, x, y, sand: folk.sandAt(x, y, 1), up: true, age: 0 }); ways(); return true; },
    tamarisk(x, y, x2, y2) { line(x, y, x2, y2, 26, (a, b) => { const i = ((b >> 1) & FM) * F + ((a >> 1) & FM); if (s.tam[i] < 0.4) { s.tam[i] = 0.4; s.leaf++; } }); return true; },
    well(x, y) { s.wells.push({ id: s.nextId++, x, y, age: 0 }); return true; },
    dig(x, y) {
      const r = s.ruins.filter((q) => q.relics.length && dist(q, x, y) < 16).sort((a, b) => dist(a, x, y) - dist(b, x, y))[0], h = s.towns.filter((t) => t.pop > 40).sort((a, b) => dist(a, r?.x, r?.y) - dist(b, r?.x, r?.y))[0];
      if (!r || !h || s.caravans.some((c) => c.ruin === r.id)) return false;
      h.pop -= 12; return folk.depart({ kind: 'dig', from: h, x: h.x, y: h.y, to: r, toId: r.id, ruin: r.id, n: 6, pop: 12, home: h.id, homeName: h.name });
    },
    wall(x, y, x2, y2) {
      const cells = new Set(); line(x, y, x2, y2, 18, (a, b) => { cells.add((b & M) * N + (a & M)); cells.add((b & M) * N + ((a + 1) & M)); });
      const w = { id: s.nextId++, h: 1.6, cells: [...cells] }; for (const i of w.cells) { H[i] += 1.6; B[i] += 1.6; } s.walls.push(w); return true;
    },
    nomads(x, y) { s.bands.push({ id: s.nextId++, x, y, tx: x, ty: y, herd: 40, stay: 60, age: 0 }); return true; },
    inn(x, y) { if (s.towns.some((t) => dist(t, x, y) < 9) || s.inns.some((t) => dist(t, x, y) < 9)) return false; s.inns.push({ id: s.nextId++, x, y, base: folk.sandAt(x, y, 2), sand: 0, traffic: 0, age: 0 }); ways(); return true; },
    qanat(x, y, x2, y2) { const e = line(x, y, x2, y2, 60, () => {}); if (dist({ x, y }, e.x, e.y) < 8) return false; s.qanats.push({ id: s.nextId++, x, y, x2: e.x, y2: e.y, age: 0, flow: 0, clear: true }); return true; },
    fair(x, y) { const t = s.towns.slice().sort((a, b) => dist(a, x, y) - dist(b, x, y))[0]; if (!t || dist(t, x, y) > 20 || t.fair > s.t) return false; t.fair = s.t + 8 * YEAR; for (const o of s.towns) if (o !== t) o.know[t.id] = [0, 1, 2, 3].map((g) => price(t, g) * 1.3); say('fair', `A fair is called at ${t.name}.`, t.x, t.y); return true; },
    rain(x, y) { shower(x, y, 8, 1.3); s.rain = Math.max(0.05, s.rain - 0.45); return true; },
    wind(x, y, x2, y2) { const dx = toward(x, x2), dy = toward(y, y2); s.turned = { a: dx || dy ? Math.atan2(dy, dx) : 0, left: 45 }; return true; },
  };
  const has = (id) => id === 'cairn' || s.charters.includes(id);

  return {
    state: s, tick, price, priceOf, year,
    metrics: () => ({ ...s.vitals }),
    drainEvents() { const e = events; events = []; return e; },
    actions() {
      const next = CHARTERS[s.charters.length], out = [];
      if (next) out.push({ id: 'charter', label: `Charter: ${next.title}`, cost: next.cost, ready: s.silver >= next.cost, note: next.note, grants: next.id });
      for (const id in TOOLS) if (has(id)) { const cost = priceOf(id); out.push({ id, label: TOOLS[id].label, note: CHARTERS.find((c) => c.id === id)?.note ?? 'Tap beside a road. Caravans steer by it until the sand has it.', cost, ready: s.silver >= cost && TOOLS[id].count(s) < TOOLS[id].max }); }
      return out;
    },
    act(id, a) {
      a = a ?? {};
      if (id === 'charter') { const c = CHARTERS[s.charters.length]; if (!c || s.silver < c.cost) return false; s.silver -= c.cost; s.charters.push(c.id); s.gifts.push(c.id); say('charter', `Granted: ${c.title}.`, N / 2, N / 2); return true; }
      if (!Object.hasOwn(TOOLS, id) || !has(id)) return false;
      const cost = priceOf(id); if (s.silver < cost || TOOLS[id].count(s) >= TOOLS[id].max) return false;
      if (!DO[id](unit(a.x), unit(a.y), unit(a.x2 ?? a.x), unit(a.y2 ?? a.y))) return false;
      s.silver -= cost; if (!cost) s.gifts = s.gifts.filter((g) => g !== id); return true;
    },
    shock(k) {
      if (k === 'storm') { s.storm = 90; s.gale = 3; folk.lose(0.8); for (const t of s.towns) t.pop *= 0.7; for (let i = 0; i < F * F; i++) s.palm[i] *= 0.3; say('storm', 'A storm like none in the ledger.', N / 2, N / 2); }
      if (k === 'drought') { s.rain = 0.05; for (let i = 0; i < G * G; i++) T[i] -= 1.8; say('drought', 'The wells sink. No rain is written this year.', N / 2, N / 2); }
      if (k === 'plague') { for (const t of s.towns) t.pop *= 0.22; folk.lose(0.5); say('plague', 'Three in four are dead. The caravans stand in the road.', N / 2, N / 2); }
    },
    progress: () => ({ score: s.score, unlocks: s.charters.slice(), collection: s.found }),
    save() { const o = { ...s, rng: rng.state() }; delete o.ease; for (const k in ARRAYS) o[k] = b64(s[k]); return JSON.stringify(o); },
  };
}

export const bots = {
  greedy(sim, rng) {
    const s = sim.state, go = Object.fromEntries(sim.actions().filter((a) => a.ready).map((a) => [a.id, a]));
    if (go.charter) return sim.act('charter');
    const held = CHARTERS.slice(0, s.charters.length).reduce((a, c) => a + c.cost, 0), next = s.charters.length < CHARTERS.length;
    const spare = (id) => go[id] && (!next || s.score * 0.8 - held - s.silver + go[id].cost < 0.35 * s.score); // two thirds is saved for the next charter
    const T = s.towns.length ? rng.pick(s.towns) : null, u = (v) => v / N;
    if (spare('dig')) { const r = s.ruins.filter((q) => q.relics.length > 1).sort((a, b) => a.lost - b.lost)[0]; if (r && s.t - r.lost > 40 * YEAR && sim.act('dig', { x: u(r.x), y: u(r.y) })) return; }
    if (!T) { if (go.well) sim.act('well', { x: rng.next(), y: rng.next() }); return; }
    const c = Math.cos(s.blows), n = Math.sin(s.blows), X = T.x - c * 9, Y = T.y - n * 9;
    if (spare('tamarisk') && rng.chance(0.25)) return sim.act('tamarisk', { x: u(X - n * 8), y: u(Y + c * 8), x2: u(X + n * 8), y2: u(Y - c * 8) });
    if (spare('well') && s.towns.length < 9 && rng.chance(0.2)) { let b = null, top = -9; for (let k = 0; k < 40; k++) { const x = rng.int(N), y = rng.int(N), i = (y >> 2) * G + (x >> 2), v = s.T[i] - s.H[y * N + x] - 0.6 * (s.H[y * N + x] - s.B[y * N + x]); if (v > top && s.towns.every((t) => dist(t, x, y) > 24)) { top = v; b = { x: u(x), y: u(y) }; } } if (b) return sim.act('well', b); }
    if (spare('fair') && rng.chance(0.05)) return sim.act('fair', { x: u(T.x), y: u(T.y) });
    if (spare('inn') && rng.chance(0.1)) { const o = rng.pick(s.towns); return sim.act('inn', { x: u(wrap(T.x + toward(T.x, o.x) / 2)), y: u(wrap(T.y + toward(T.y, o.y) / 2)) }); }
    if (spare('nomads') && rng.chance(0.05)) return sim.act('nomads', { x: rng.next(), y: rng.next() });
    if (spare('rain') && T.water < 0.7) return sim.act('rain', { x: u(T.x), y: u(T.y) });
  },
  griefer(sim, rng) {
    const s = sim.state, ready = sim.actions().filter((a) => a.ready); if (!ready.length) return;
    const T = s.towns.length ? rng.pick(s.towns) : { x: 9, y: 9 }, a = rng.pick(ready), u = (v) => v / N;
    sim.act(a.id, { x: u(T.x + rng.range(-6, 6)), y: u(T.y + rng.range(-6, 6)), x2: u(T.x + rng.range(-20, 20)), y2: u(T.y + rng.range(-20, 20)) }); // drain, wall in and bury every town
  },
};
