// The atlas: which sheet is on the table, which lie in the drawer, and what the surveyor carries between them.
import { makeRng } from '../../shared/rng.js';
import { unbytes } from './river.js';
import { NC } from './valley.js';
import { riverName } from './names.js';
import { FIELDS, makeFields, unpack, unsqueeze, clamp } from './field.js';
import { GROUNDS, PLACES, TRUNKS } from './grounds.js';
import { UNLOCKS } from './unlocks.js';
import { makeSheet, newState } from './sheet.js';
import * as bot from './bots.js';

export const meta = {
  id: 'oxbow', title: 'Oxbow', tagline: 'A river redraws its valley. Keep the map.',
  ticksPerSecond: 1, warmup: 3600, botEvery: 5, offlineCap: 8 * 3600,
  vitals: {
    sinuosity: { lo: 1.1, hi: 4.2, desc: 'length of river per length of valley' },
    wander: { lo: 0.09, hi: 0.44, desc: 'how fast the banks move' },
    lakes: { lo: 1, hi: 30, desc: 'open oxbow lakes' },
    wood: { lo: 0.2, hi: 0.83, desc: 'share of the valley floor under trees' },
    silt: { lo: 0.16, hi: 0.56, desc: 'fertility of the valley floor' },
    souls: { lo: 100, hi: 6400, desc: 'people in the valley' },
    ridge: { lo: -0.3, hi: 0.46, desc: 'height of the river bed above its plain' },
  },
  worlds: {
    forks: {
      title: 'The Forks', desc: 'Upstream, below the ice: many threads over gravel, each burying its own bed',
      vitals: {
        threads: { lo: 3, hi: 14, desc: 'threads running at once' },
        sinuosity: { lo: 1, hi: 8.4, desc: 'length of all threads per length of valley' },
        wander: { lo: 0.05, hi: 0.26 }, lakes: { lo: 1, hi: 38, desc: 'pools the threads left' }, wood: { lo: 0.12, hi: 0.68 }, silt: { lo: 0.4, hi: 0.92 },
        souls: { lo: 200, hi: 7400 }, ridge: { lo: -0.04, hi: 0.33, desc: 'how far the threads have raised their beds' },
      },
    },
    mouths: {
      title: 'The Mouths', desc: 'Downstream, at the sea: passes build land outward, and what they stop feeding sinks',
      vitals: {
        land: { lo: 0.38, hi: 0.74, desc: 'share of the sheet above the tide' },
        sinuosity: { lo: 0.7, hi: 8.2, desc: 'length of all passes per length of sheet' },
        wander: { lo: 0.03, hi: 0.18 }, lakes: { lo: 1, hi: 38, desc: 'bayous the passes left' }, wood: { lo: 0.18, hi: 0.7 }, silt: { lo: 0.38, hi: 0.8 },
        souls: { lo: 200, hi: 7800 }, ridge: { lo: 0.046, hi: 0.08, desc: 'height of the land above the tide' },
      },
    },
  },
  forces: {
    curvature: 'the outer bank of a bend wears away',
    cutoffs: 'a loop whose neck closes is abandoned',
    roots: 'trees hold the bank, and reeds close the lakes',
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

const FORCES = Object.keys(meta.forces);
const FARE = [2000, 4000];                   // the first survey of a new sheet

export function createSim({ seed = 1, ablate = [], world } = {}) {
  const here = PLACES.includes(world) ? world : 'valley';
  const purse = { ink: 0, earned: 0, owned: [], plates: [], plateNo: 0, fulfilled: 0, sales: 0, named: 0, trips: 0, news: {} };
  if (here !== 'valley') Object.assign(purse, { owned: UNLOCKS.map((u) => u.id), ink: 900 });
  return atlas({ here, seed, ablate, purse, drawer: {}, sheet: survey(here, seed, ablate, purse) });
}
export function loadSim(str) {
  const o = JSON.parse(str), { purse } = o;
  purse.sales ??= Math.min(9, 0.05 * purse.fulfilled + 0.01 * (purse.plateNo - purse.fulfilled)); // an older save has none
  return atlas({ ...o, sheet: reopen(o.sheet, o.purse) });
}

function survey(kind, seed, ablate, purse) {
  const rng = makeRng(kind === 'valley' ? seed : seed * 31 + kind.length), f = makeFields();
  const sheet = makeSheet(newState(kind, seed, ablate, rng), f, rng, purse, FORCES), { s, valley } = sheet;
  if (kind !== 'valley') s.name = riverName(makeRng(seed));
  for (let c = 0; c < NC; c++) { f.veg[c] = kind === 'valley' ? 2600 : 1400; f.fert[c] = valley.upland[c] ? 1000 : 1500; }
  sheet.water.begin();
  for (let i = 0; i < GROUNDS[kind].pre; i++) sheet.tick();
  if (kind === 'valley' && !ablate.length) for (let k = 0; k < 300 && !promising(sheet, k > 60 && k % 3 === 0); k++) for (let i = 0; i < 12; i++) sheet.tick();
  s.notes = []; s.want = null;
  for (const k in s.count) s.count[k] = 0;
  sheet.begin();
  return sheet;
}
// A good day to open the survey: a loop in plain view that will cut itself off within a minute or two.
function promising(sheet, late) {
  const { river } = sheet, side = late ? 300 : 0, seen = (x, y) => x > 420 - side && x < 1120 + side && y > 150 && y < 740;
  let soon = late;
  for (let i = 40; i < river.n - 40 && !soon; i += 12) {
    if (!seen(river.x[i], river.y[i])) continue;
    const b = sheet.bend(i);
    if (b && b.q > 3 && b.d < 120 && b.closing > 0.03) { const years = (b.d - 14.5) / b.closing; soon = years > 15 && years < 240 && seen((river.x[b.a] + river.x[b.b]) / 2, (river.y[b.a] + river.y[b.b]) / 2); }
  }
  if (!soon) return false;
  const trial = reopen(JSON.parse(JSON.stringify(sheet.save())), { ink: 0, earned: 0, owned: [], plates: [], plateNo: 0, fulfilled: 0, sales: 0, named: 0, trips: 0, news: {} });
  trial.begin();
  for (let i = 0; i < 105; i++) trial.tick();
  const cuts = trial.drainEvents().filter((e) => ['cutoff', 'chute', 'avulsion'].includes(e.type));
  return cuts.length && !cuts.some((e) => e.type === 'avulsion') && cuts[0].t > (late ? 20 : 35) && seen(cuts[0].x, cuts[0].y);
}
function reopen({ s, f, river }, purse) {
  const fields = Object.fromEntries(FIELDS.map((k) => [k, unpack(unsqueeze(unbytes(f[k])))]));
  const sheet = makeSheet({ ...s, ribbons: s.ribbons.map((r) => ({ ...r, p: new Uint16Array(unbytes(r.p).buffer) })) }, fields, makeRng(s.rng), purse, FORCES);
  sheet.load(river);
  return sheet;
}

function atlas(o) {
  const sim = { edition: 0 }, { purse, seed, ablate, drawer } = o;
  let { here, sheet } = o;

  const opened = () => PLACES.filter((p) => p === here || drawer[p]);
  const fare = (world, trunk) => (drawer[world] ? 0 : FARE[Math.min(1, opened().length - 1)]) + (trunk && drawer[world] ? Math.round(1500 * (1 + 0.2 * purse.trips)) : 0);
  // what could go in the trunk today
  function trunks() {
    const { s } = sheet, big = s.towns.reduce((b, t) => (!b || t.pop > b.pop ? t : b), null);
    return Object.entries(TRUNKS).filter(([k, t]) => (!t.from || t.from === here) && (!t.need || purse.owned.includes(t.need)) && (k !== 'families' || big)).map(([kind, t]) => ({ kind, of: kind === 'families' ? big.name : s.name, ...t }));
  }
  function travel({ world, trunk } = {}) {
    if (world === 'home') world = 'valley';
    if (!PLACES.includes(world) || world === here || !purse.owned.includes('sheets')) return false;
    const box = trunks().find((t) => t.kind === trunk), cost = fare(world, box);
    if (purse.ink < cost) return false;
    purse.ink -= cost; purse.trips++;
    purse.news[here] = Math.round(1000 * sheet.metrics().wood) / 1000;
    drawer[here] = sheet.save(true);
    sheet = drawer[world] ? reopen(drawer[world], purse) : survey(world, seed, ablate, purse);
    delete drawer[world];
    const from = here;
    here = world;
    if (world === 'mouths' && purse.news.valley) sheet.s.load = clamp(1.36 - 0.6 * purse.news.valley, 0.85, 1.25); // bare country upstream sends more silt down
    if (box) sheet.unpack({ kind: box.kind, of: box.of, from, t: sheet.s.t });
    mount();
    return true;
  }

  function mount() {
    for (const k of Object.keys(sim)) if (k !== 'edition') delete sim[k];
    Object.defineProperties(sim, Object.getOwnPropertyDescriptors(sheet));
    sim.edition++;
    Object.assign(sim, {
      here, trunks, fare, opened,
      act: (id, a) => (id === 'travel' ? travel(a ?? {}) : sheet.act(id, a)),
      trunkOf: (p) => (p === here ? sheet.s : drawer[p]?.s)?.trunk ?? null,
      save: () => JSON.stringify({ here, seed, ablate, purse, drawer, sheet: sheet.save() }),
    });
  }
  mount();
  return sim;
}

export { UNLOCKS } from './unlocks.js';
export { M, RIB, artPoints } from './field.js';
export const bots = { greedy: bot.greedy, griefer: bot.griefer };
