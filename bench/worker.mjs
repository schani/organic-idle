// Runs one job (one seed × policy × ablation/shock) and posts back a compact record.
import { parentPort } from 'node:worker_threads';
import { makeRng } from '../shared/rng.js';
import { analyse, thin } from './checks.mjs';

const policies = {
  afk: () => {},
  random(sim, rng) {
    const ready = sim.actions().filter((a) => a.ready);
    if (ready.length) sim.act(rng.pick(ready).id, spot(rng));
  },
  // Hammers one action in one place as fast as allowed; changes target every two hours.
  spam(sim, rng, now) {
    const all = sim.actions();
    if (!all.length) return;
    const n = Math.floor(now / 7200);
    const a = all[(n * 7) % all.length];
    const p = { x: 0.2 + 0.15 * (n % 5), y: 0.2 + 0.15 * ((n * 3) % 5), x2: 0.8, y2: 0.5 };
    for (let i = 0; i < 20 && sim.act(a.id, p); i++);
  },
};
const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };
const spot = (rng) => ({ x: rng.next(), y: rng.next(), x2: rng.next(), y2: rng.next() });

parentPort.on('message', async (job) => {
  try { parentPort.postMessage({ ok: true, ...(await run(job)) }); }
  catch (e) { parentPort.postMessage({ ok: false, job, error: e.stack }); }
});

async function run(job) {
  const mod = await import(job.sim);
  return job.kind === 'reload' ? reload(mod, job) : simulate(mod, job);
}

function simulate({ meta: home, createSim, loadSim, bots = {} }, job) {
  const meta = { ...home, vitals: { ...home.vitals, ...home.worlds?.[job.world]?.vitals } };
  const tps = meta.ticksPerSecond;
  const vitals = Object.keys(meta.vitals);
  const ticks = Math.round(job.seconds * tps);
  const warm = Math.round((meta.warmup ?? 600) * tps);
  const every = Math.max(1, Math.round(tps * Math.min(job.seconds / 2000, meta.cycle ? meta.cycle / 8 : Infinity)));
  const botEvery = Math.max(1, Math.round((meta.botEvery ?? 5) * tps));
  const look = Math.max(1, Math.round(20 * tps));
  const policy = policies[job.policy] ?? bots[job.policy];
  if (!policy) throw new Error(`no such policy: ${job.policy}`);
  const rng = makeRng(job.seed * 7919 + 13);
  const sim = createSim({ seed: job.seed, ablate: job.ablate ? [job.ablate] : [], world: job.world });
  const shockAt = job.shock ? Math.floor(ticks / 2) : -1;

  const series = Object.fromEntries(vitals.map((v) => [v, []]));
  const events = [];
  const unlockAt = {};
  const collection = [];
  let size0 = 0, t0 = cpu();
  const snaps = { early: [], late: [] };
  const snapAt = new Map([5, 6, 7, 8, 9, 10, 15, 16, 17, 18, 19, 20].map((q) => [Math.round((ticks * q) / 20), q <= 10 ? 'early' : 'late']));

  const marks = new Map([1, 2, 3, 4].map((q) => [Math.round((ticks * q) / 4), 0]));

  for (let t = 1; t <= ticks; t++) {
    sim.tick();
    if (t % botEvery === 0) policy(sim, rng, t / tps);
    if (t % look === 0) for (const u of sim.progress().unlocks) unlockAt[u] ??= t / tps;
    if (t === shockAt) sim.shock(job.shock);
    if (t % every === 0) {
      const m = sim.metrics();
      const ev = sim.drainEvents();
      if (t > warm) {
        for (const v of vitals) series[v].push(m[v]);
        for (const e of ev) events.push([t, e.type]);
      }
      collection.push(sim.progress().collection);
    }
    if (marks.has(t)) marks.set(t, cpu());
    if (t === ticks >> 1) size0 = sim.save().length;
    if (job.kind === 'run' && snapAt.has(t)) snaps[snapAt.get(t)].push(sim.save());
  }
  const tickMs = (cpu() - t0) / ticks, [q1, q2, q3, q4] = marks.values();
  const p = sim.progress();
  const record = analyse({ meta, series, events, every, warm, ticks, shockAt });
  return {
    job, ...record,
    // Real growth shows both in the live world and in reloaded ones.
    tickMs, slowdown: job.kind === 'run' ? Math.min((q4 - q3) / (q2 - q1), slowdown(loadSim, snaps, tickMs)) : 1, size: [size0, sim.save().length],
    progress: { score: p.score, unlocks: unlockAt, collection: thin(collection, 60) },
    charts: Object.fromEntries(vitals.map((v) => [v, thin(series[v], 240)])),
  };
}

// Late worlds against early ones, timed in turns so that core switches hit both alike.
function slowdown(loadSim, { early, late }, tickMs) {
  const n = Math.max(20, Math.ceil(3 / tickMs));
  const a = early.map(loadSim), b = late.map(loadSim);
  const time = (sims) => { const t = cpu(); for (const s of sims) { for (let i = 0; i < n; i++) s.tick(); s.drainEvents(); } return cpu() - t; };
  time(a); time(b);
  const r = Array.from({ length: 15 }, (_, i) => (i % 2 ? 1 / (time(a) / time(b)) : time(b) / time(a))).sort((x, y) => x - y);
  return r[7];
}

function reload({ meta, createSim, loadSim, bots = {} }, job) {
  const tps = meta.ticksPerSecond;
  const play = (sim, rng, n) => {
    for (let t = 1; t <= n; t++) {
      sim.tick();
      if (t % (5 * tps | 0 || 1) === 0) policies.random(sim, rng);
    }
  };
  const a = createSim({ seed: job.seed });
  play(a, makeRng(1), Math.round(1800 * tps));
  const saved = a.save();
  const b = loadSim(saved);
  const same0 = b.save() === saved;
  play(a, makeRng(2), Math.round(900 * tps));
  play(b, makeRng(2), Math.round(900 * tps));
  const c = createSim({ seed: job.seed });
  play(c, makeRng(1), Math.round(1800 * tps));
  return { job, reload: { roundTrip: same0, continues: a.save() === b.save(), deterministic: c.save() === saved } };
}
