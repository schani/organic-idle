// What the atlas asks for. A subject names a state of the valley; the player bends the river towards it and picks the moment.
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const word = (n) => WORDS[n] ?? String(n);
const ratio = (a, b) => Math.max(0, Math.min(1, a / b));
const biggest = (s) => s.towns.reduce((b, t) => (!b || t.pop > b.pop ? t : b), null);
const oldest = (s, api) => s.towns.reduce((b, t) => (!api.valley.upland[api.cellAt(t.x, t.y)] && (!b || t.born < b.born) ? t : b), null);

function longestLoop(api) {
  const { river } = api;
  let best = null;
  for (let i = 20; i < river.n - 20; i += 9) {
    if (river.x[i] < 60 || river.x[i] > 1540) continue;
    const b = api.bend(i, 120);
    if (b && b.q > 3 && b.d < 130 && (!best || b.arc > best.arc)) best = { ...b, i };
  }
  return best;
}
function islanded(s, api) { // a town with river on nearly every side
  const { river } = api;
  let top = 0, who = null;
  for (const t of s.towns) {
    const seen = new Uint8Array(12);
    for (let i = 0; i < river.n; i += 2) {
      const dx = river.x[i] - t.x, dy = river.y[i] - t.y;
      if (dx * dx + dy * dy < 170 * 170) seen[Math.floor(((Math.atan2(dy, dx) / Math.PI + 1) * 6) % 12)] = 1;
    }
    const n = seen.reduce((a, b) => a + b, 0);
    if (n > top) { top = n; who = t; }
  }
  return { top, who };
}

// make(level, rng) → number asked for; ask, title and at describe it. level climbs slowly with plates delivered.
const KINDS = {
  letters: { need: '-', make: () => 5, ask: (n) => `${word(n).toLowerCase()} features lettered. Tap what has a flag`, at: (n, s) => ratio(s.count.named, n), title: (n, s) => `First Survey of the ${s.name}` },
  lakes: { make: (l, r) => 12 + Math.min(6, (l / 4) | 0) + r.int(3), ask: (n) => `${word(n).toLowerCase()} lakes open at once`, at: (n, s, api) => ratio(api.live.lakes(), n), title: (n, s) => `The ${word(n)} Lakes of the ${s.name}` },
  loop: { make: (l, r) => 640 + 20 * Math.min(12, l) + 30 * r.int(4), ask: (n) => `a single loop ${Math.round(n / 30)} miles round`, at: (n, s, api) => ratio(longestLoop(api)?.arc ?? 0, n), title: (n, s, api) => { const b = longestLoop(api), t = b && near(s, api.river.x[b.i], api.river.y[b.i]); return t ? `The Great Loop at ${t.name}` : 'The Great Loop'; } },
  straight: { make: (l, r) => 2.45 - 0.03 * Math.min(12, l) - 0.05 * r.int(3), ask: (n) => `the river no more than ${n.toFixed(2)} times its valley`, at: (n, s, api) => { const v = api.live.sinuosity(); return v <= n ? 1 : ratio(n - 1, v - 1); }, title: (n, s) => `The ${s.name} Made Straight` },
  winding: { make: (l, r) => 2.95 + 0.03 * Math.min(14, l) + 0.05 * r.int(4), ask: (n) => `the river ${n.toFixed(2)} times as long as its valley`, at: (n, s, api) => ratio(api.live.sinuosity(), n), title: (n, s) => `The ${s.name} at Its Full Length` },
  town: { make: (l, r) => 700 + 40 * Math.min(14, l) + 50 * r.int(4), ask: (n) => `a town of ${n} souls`, at: (n, s) => ratio(biggest(s)?.pop ?? 0, n), title: (n, s) => `${biggest(s)?.name ?? 'A Town'} and Its Fields` },
  towns: { make: (l, r) => 11 + Math.min(2, l >> 3) + r.int(2), ask: (n) => `${word(n).toLowerCase()} towns standing together`, at: (n, s) => ratio(s.towns.length, n), title: (n) => `The ${word(n)} Towns` },
  wood: { make: (l, r) => 73 + Math.min(6, l >> 2) + r.int(3), ask: (n) => `${n} parts in a hundred under trees`, at: (n, s, api) => ratio(api.live.mean(api.f.veg) * 100, n), title: (n, s) => `The Woods of the ${s.name}` },
  old: { make: (l, r) => 900 + 100 * Math.min(12, l) + 100 * r.int(4), ask: (n) => `a town on low ground that has stood ${n} years`, at: (n, s, api) => ratio(s.t - (oldest(s, api)?.born ?? s.t), n), title: (n, s, api) => `${oldest(s, api)?.name ?? 'Old Town'} in Its Age` },
  quiet: { make: (l, r) => 80 + 10 * Math.min(12, l) + 10 * r.int(4), ask: (n) => `${n} years without a cutoff`, at: (n, s) => ratio(s.t - s.lastCut, n), title: (n, s) => `${n} Quiet Years on the ${s.name}` },
  water: { make: (l, r) => 10 + Math.min(9, l >> 1) + r.int(4), ask: (n) => `${n} parts in a hundred under flood`, at: (n, s) => (s.t - s.flood.t < 14 ? ratio(s.flood.cover * 100, n) : 0), title: (n, s) => `High Water, ${s.flood.t.toLocaleString('en-US')}` },
  island: { make: (l, r) => 11 + r.int(2), ask: (n) => `a town held in the arm of the river, water on ${word(n).toLowerCase()} points in twelve`, at: (n, s, api) => ratio(islanded(s, api).top, n), title: (n, s, api) => `${islanded(s, api).who?.name ?? 'A Town'} in the River’s Arm` },
  drowned: { make: (l, r) => 7 + r.int(2), ask: (n) => `${word(n).toLowerCase()} lost towns still remembered`, at: (n, s) => ratio(s.sites.filter((q) => s.t - q.t < 1200).length, n), title: () => 'Towns the River Took' },
  wreck: { need: 'packets', make: () => 1, ask: () => 'a packet boat stranded in a lake', at: (n, s) => (s.wrecks.some((w) => s.lakes.some((l) => l.fill < 0.45 && Math.hypot(l.x - w.x, l.y - w.y) < 60)) ? 1 : 0), title: (n, s) => `The Wreck of the ${s.wrecks.at(-1)?.name}` },
  bridge: { need: 'bridge', make: () => 1, ask: () => 'a bridge the river has walked away from', at: (n, s) => (s.bridges.some((b) => b.dry) ? 1 : s.bridges.length ? 0.4 : 0), title: () => 'The Bridge over Nothing' },
  dams: { need: 'beaver', make: (l, r) => 3 + r.int(2), ask: (n) => `beavers on ${word(n).toLowerCase()} lakes`, at: (n, s) => ratio(s.lakes.filter((l) => l.beaver).length, n), title: () => 'The Beaver Waters' },
};
export const survey = { longestLoop, islanded, biggest, oldest };
const near = (s, x, y) => { let b = null, bd = 260; for (const t of s.towns) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t; } } return b; };

export const SUBJECTS = {
  draw(s, rng, api) {
    const level = s.fulfilled, y = api.yields();
    const recent = s.recent ??= [];
    const open = Object.keys(KINDS).filter((k) => !recent.includes(k) && (!KINDS[k].need || s.owned.includes(KINDS[k].need)));
    for (let tries = 0; tries < 12; tries++) {
      const kind = level === 0 ? 'letters' : rng.pick(open);
      const n = KINDS[kind].make(level, rng);
      if (tries < 11 && level && KINDS[kind].at(n, s, api) >= 1) continue; // already true: no work in it
      recent.push(kind);
      if (recent.length > 6) recent.shift();
      const income = y.lakes + y.towns + y.course + y.plates;
      return { kind, n, t: s.t, done: 0, ask: KINDS[kind].ask(n), reward: Math.round(25 + income * (90 + 10 * Math.min(12, level))) };
    }
  },
  measure: (w, s, api) => KINDS[w.kind].at(w.n, s, api),
};

export function plateTitle(want, s, rng, api) {
  if (want) return KINDS[want.kind].title(want.n, s, api);
  const big = biggest(s), sin = api.live.sinuosity(), lakes = api.live.lakes();
  return rng.pick([
    `General Sheet of the ${s.name}`,
    `The ${s.name} and Its Ancient Courses`,
    big ? `The ${s.name} from ${big.name}` : `The Empty Valley`,
    sin > 3 ? `The Long Meanders` : `The ${s.name}, Shortened`,
    lakes > 9 ? `The Lake Country` : `The Lower Bottoms`,
  ]);
}
