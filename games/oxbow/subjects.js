// What the atlas asks for. Every subject is a state the player can bring about; `by` names the tools that do it.
import { M } from './field.js';
import { SEA } from './mouths.js';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const word = (n) => WORDS[n] ?? String(n), low = (n) => word(n).toLowerCase();
const ratio = (a, b) => Math.max(0, Math.min(1, a / b));
const MILE = 30;
const biggest = (s) => s.towns.reduce((b, t) => (!b || t.pop > b.pop ? t : b), null);
const open = (l) => l.fill < 0.45;
const near = (s, x, y) => { let b = null, bd = 260; for (const t of s.towns) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t; } } return b; };
const standing = (field, least) => { let n = 0; for (let c = 0; c < field.length; c++) n += field[c] > least; return (n * 12.5) / MILE; };
const ashore = (s) => s.towns.filter((t) => s.lakes.some((l) => open(l) && touches(l, t, 75)));
function touches(l, q, r) { for (let k = 0; k < l.p.length; k += 2) if ((l.p[k] - q.x) ** 2 + (l.p[k + 1] - q.y) ** 2 < r * r) return true; return false; }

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
function islanded(s, api) { // the town with water on most sides
  let top = 0, who = null;
  const seen = s.towns.map(() => new Uint8Array(12));
  api.water.each((x, y) => { s.towns.forEach((t, k) => { const dx = x - t.x, dy = y - t.y; if (dx * dx + dy * dy < 170 * 170) seen[k][Math.floor(((Math.atan2(dy, dx) / Math.PI + 1) * 6) % 12)] = 1; }); });
  seen.forEach((a, k) => { const n = a.reduce((p, q) => p + q, 0); if (n > top) { top = n; who = s.towns[k]; } });
  return { top, who };
}
const furthest = (api) => Math.max(0, ...api.net.list.map((t) => { const [x, y] = api.water.tip(t); return x - api.valley.coast(y); })) / MILE;
const made = (s, api) => s.towns.filter((t) => t.x > api.valley.coast(t.y) + 20);
const longest = (api) => api.net.list.reduce((b, t) => (t.name && (!b || t.len > b.len) ? t : b), null);

// make → the number asked for; at → how near it is, 0 to 1; both see the valley as it is.
const KINDS = {
  letters: { on: 'vfm', by: [], make: (l) => (l ? 6 : 5), ask: (n, w, s) => `${low(n)} ${s.fulfilled ? 'more ' : ''}features lettered${s.fulfilled ? '' : '. Tap what has a flag'}`, at: (n, s, api, w) => ratio(s.count.named - (w?.from ?? s.count.named), n), title: (n, s) => (s.plateNo ? `Names on the ${s.name}` : `First Survey of the ${s.name}`) },
  planted: { on: 'vf', by: ['willow'], make: (l, r, s, api) => Math.round(Math.min(60, standing(api.f.willow, 900) + 9 + l + r.int(4))), ask: (n) => `${n} miles of bank held by willows`, at: (n, s, api) => ratio(standing(api.f.willow, 900), n), title: (n, s) => `The Willow Banks of the ${s.name}` },
  mats: { on: 'm', by: ['willow'], make: (l, r, s, api) => Math.round(Math.min(60, standing(api.f.willow, 900) + 14 + l + r.int(6))), ask: (n) => `${n} miles of brush mat laid against the sea`, at: (n, s, api) => ratio(standing(api.f.willow, 900), n), title: () => 'The Brush Mats' },
  dyked: { on: 'vfm', by: ['levee'], make: (l, r, s, api) => Math.round(Math.min(70, standing(api.f.levee, 900) + 14 + l + r.int(8))), ask: (n) => `${n} miles of levee standing`, at: (n, s, api) => ratio(standing(api.f.levee, 900), n), title: (n, s) => `The ${s.name} between Levees` },
  lakes: { on: 'v', by: ['cut', 'beaver', 'sluice'], make: (l, r, s, api) => Math.min(24, api.live.lakes() + 3 + r.int(3)), ask: (n) => `${low(n)} lakes open at once`, at: (n, s, api) => ratio(api.live.lakes(), n), title: (n, s) => `The ${word(n)} Lakes of the ${s.name}` },
  shore: { on: 'v', by: ['cut', 'ferry'], make: (l, r, s) => Math.min(6, ashore(s).length + 1), ask: (n) => (n === 1 ? 'a town on the shore of a lake' : `${low(n)} towns on the shores of lakes`), at: (n, s) => ratio(ashore(s).length, n), title: (n, s) => `${ashore(s)[0]?.name ?? 'A Town'} and Its Lake` },
  loop: { on: 'v', by: ['willow', 'levee'], make: (l, r) => 640 + 20 * Math.min(12, l) + 30 * r.int(4), ask: (n) => `a single loop ${Math.round(n / MILE)} miles round. Hold its neck`, at: (n, s, api) => ratio(longestLoop(api)?.arc ?? 0, n), title: (n, s, api) => { const b = longestLoop(api), t = b && near(s, api.river.x[b.i], api.river.y[b.i]); return t ? `The Great Loop at ${t.name}` : 'The Great Loop'; } },
  straight: { on: 'v', by: ['cut', 'divert'], make: (l, r, s, api) => Math.round(100 * Math.max(1.6, api.live.sinuosity() - 0.5 - 0.1 * r.int(4))) / 100, ask: (n) => `the river no more than ${n.toFixed(2)} times its valley`, at: (n, s, api) => { const v = api.live.sinuosity(); return v <= n ? 1 : ratio(n - 1, v - 1); }, title: (n, s) => `The ${s.name} Made Straight` },
  winding: { on: 'v', by: ['willow'], need: 'levee', make: (l, r, s, api) => Math.round(100 * Math.min(3.9, api.live.sinuosity() + 0.3 + 0.1 * r.int(4))) / 100, ask: (n) => `the river ${n.toFixed(2)} times as long as its valley. Let no loop close`, at: (n, s, api) => ratio(api.live.sinuosity(), n), title: (n, s) => `The ${s.name} at Its Full Length` },
  town: { on: 'v', by: ['levee', 'packets', 'willow'], need: 'packets', make: (l, r) => 700 + 40 * Math.min(12, l) + 50 * r.int(4), ask: (n) => `a town of ${n} souls`, at: (n, s) => ratio(biggest(s)?.pop ?? 0, n), title: (n, s) => `${biggest(s)?.name ?? 'A Town'} and Its Fields` },
  towns: { on: 'vfm', by: ['ferry'], make: (l, r, s) => Math.min(13, s.towns.length + 3 + r.int(2)), ask: (n) => `${low(n)} towns standing together`, at: (n, s) => ratio(s.towns.length, n), title: (n) => `The ${word(n)} Towns` },
  parish: { on: 'v', by: ['grove'], make: (l, r, s) => Math.min(5, s.groves.length + 2), ask: (n) => `${low(n)} parish woods standing`, at: (n, s) => ratio(s.groves.length, n), title: () => 'The Parish Woods' },
  island: { on: 'vf', by: ['ferry', 'cut', 'willow'], need: 'ferry', make: (l, r) => 10 + r.int(2), ask: (n) => `a town in the river’s arm, water on ${low(n)} points in twelve`, at: (n, s, api) => ratio(islanded(s, api).top, n), title: (n, s, api) => `${islanded(s, api).who?.name ?? 'A Town'} in the River’s Arm` },
  wreck: { on: 'v', by: ['packets', 'cut'], need: 'packets', make: () => 1, ask: () => 'a packet boat stranded in a lake. Cut a loop with one inside', at: (n, s) => (s.wrecks.some((w) => s.lakes.some((l) => open(l) && touches(l, w, 60))) ? 1 : s.boats.length ? 0.4 : 0), title: (n, s) => `The Wreck of the ${s.wrecks.at(-1)?.name}` },
  bridge: { on: 'vf', by: ['bridge', 'cut', 'divert'], need: 'bridge', make: () => 1, ask: () => 'a bridge with no water under it', at: (n, s) => (s.bridges.some((b) => b.dry) ? 1 : s.bridges.length ? 0.4 : 0), title: () => 'The Bridge over Nothing' },
  dams: { on: 'v', by: ['beaver'], make: (l, r, s) => Math.min(8, s.lakes.filter((q) => q.beaver).length + 2 + r.int(2)), ask: (n) => `beavers on ${low(n)} lakes`, at: (n, s) => ratio(s.lakes.filter((l) => l.beaver).length, n), title: () => 'The Beaver Waters' },
  sluiced: { on: 'vm', by: ['sluice'], make: (l, r) => 2 + r.int(2), ask: (n) => `${low(n)} old lakes let back in`, at: (n, s) => ratio(s.lakes.filter((l) => l.sluiced && open(l)).length, n), title: () => 'Waters Let Back In' },
  again: { on: 'v', by: ['divert', 'cut'], need: 'divert', make: (l, r, s) => { const q = s.sites.filter((q) => q.x > 100 && q.x < 1500); return q.length ? r.pick(q).t : -1; }, ask: (n, w, s) => `the river back over ${s.sites.find((q) => q.t === n)?.name}`, at: (n, s, api) => { const q = s.sites.find((q) => q.t === n); return q ? ratio(24, api.water.near(q.x, q.y).d) : -1; }, title: (n, s) => `${s.sites.find((q) => q.t === n)?.name}, Drowned Again` },

  braid: { on: 'f', by: ['cut', 'divert'], make: (l, r, s, api) => Math.min(13, api.net.list.length + 2 + r.int(2)), ask: (n) => `${low(n)} threads running at once`, at: (n, s, api) => ratio(api.net.list.length, n), title: (n, s) => `The ${s.name} in ${word(n)} Threads` },
  gathered: { on: 'f', by: ['levee', 'willow'], make: (l, r, s, api) => Math.max(3, api.net.list.length - 3 - r.int(2)), ask: (n) => `the water gathered into ${low(n)} threads`, at: (n, s, api) => ratio(n, api.net.list.length), title: (n, s) => `The ${s.name} Gathered` },
  lone: { on: 'f', by: ['divert', 'cut', 'levee'], make: (l, r) => 18 + r.int(8), ask: (n) => `one thread ${n} miles long with its bed to itself`, at: (n, s, api) => ratio((longest(api)?.len ?? 0) / MILE, n), title: (n, s, api) => `${longest(api)?.name ?? 'The Long Thread'} from End to End` },

  reach: { on: 'm', by: ['levee', 'divert'], make: (l, r, s, api) => Math.min(38, Math.round(furthest(api)) + 2 + r.int(2)), ask: (n) => `a pass that reaches ${n} miles past the old shore`, at: (n, s, api) => ratio(furthest(api), n), title: (n) => `${n} Miles to Sea` },
  mouths: { on: 'm', by: ['cut', 'divert'], make: (l, r, s, api) => Math.min(12, api.net.list.length + 2 + r.int(2)), ask: (n) => `${low(n)} mouths open at once`, at: (n, s, api) => ratio(api.net.list.length, n), title: (n) => `The ${word(n)} Mouths` },
  made: { on: 'm', by: ['ferry', 'willow'], make: (l, r, s, api) => Math.min(8, made(s, api).length + 2), ask: (n) => `${low(n)} towns on ground that was sea`, at: (n, s, api) => ratio(made(s, api).length, n), title: () => 'Towns on Made Ground' },
};

export const SUBJECTS = {
  draw(s, rng, api) {
    const level = s.fulfilled, y = api.yields(), sheet = s.kind[0], recent = s.recent ??= [];
    const has = (id) => s.owned.includes(id) && api.ground.tools.includes(id);
    const can = Object.keys(KINDS).filter((k) => KINDS[k].on.includes(sheet) && (k === 'letters' ? api.unknown().length > 3 : KINDS[k].by.some(has) && (!KINDS[k].need || has(KINDS[k].need))));
    for (let tries = 0; tries < 16; tries++) {
      const kind = level === 0 ? 'letters' : level === 1 && has('willow') && sheet === 'v' && !tries ? 'planted' : rng.pick(can.filter((k) => tries > 9 || !recent.includes(k)));
      if (!kind) continue;
      const n = KINDS[kind].make(level, rng, s, api), w = { kind, n, t: s.t, done: 0, from: s.count.named, by: KINDS[kind].by.filter(has) };
      if (n < 0 || KINDS[kind].at(n, s, api, w) > 0.94) continue; // already true: no work in it
      recent.push(kind);
      if (recent.length > 6) recent.shift();
      return { ...w, ask: KINDS[kind].ask(n, w, s), reward: Math.round(25 + (y.lakes + y.towns + y.course + y.plates) * (90 + 10 * Math.min(12, level))) };
    }
    return null;
  },
  measure: (w, s, api) => KINDS[w.kind].at(w.n, s, api, w),
};

const SHEETS = {
  valley: (s, api, big) => [`The ${s.name} and Its Ancient Courses`, big ? `The ${s.name} from ${big.name}` : 'The Empty Valley', api.live.sinuosity() > 3 ? 'The Long Meanders' : `The ${s.name}, Shortened`, api.live.lakes() > 9 ? 'The Lake Country' : 'The Lower Bottoms'],
  forks: (s, api, big) => [`The Forks of the ${s.name}`, 'The Gravels below the Ice', big ? `${big.name} and the Threads` : 'The Empty Gravels'],
  mouths: (s, api, big) => [`The Mouths of the ${s.name}`, 'Soundings off the New Shore', big ? `${big.name} and the Passes` : 'The Drowned Lands'],
};
export function plateTitle(want, s, rng, api) {
  return want ? KINDS[want.kind].title(want.n, s, api) : rng.pick([`General Sheet of the ${s.name}`, ...SHEETS[s.kind](s, api, biggest(s))]);
}
