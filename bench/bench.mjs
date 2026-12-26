// node bench/bench.mjs <game> [quick|full|soak] [--jobs N] [--only runs|worlds|ablate|shock|reload]
// quick ≈ iterate, full = the bar, soak = weeks of simulated play.
import { Worker } from 'node:worker_threads';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { LIMITS, mean } from './checks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = 3600;
const MODES = {
  quick: { hours: 4, seeds: [1, 2], policies: ['afk', 'greedy', 'spam'], ablate: { hours: 3, seeds: [1, 2] }, shock: { hours: 5, seeds: [1] }, worlds: { hours: 4, seeds: [1], policies: ['afk'] } },
  full: { hours: 24, seeds: [1, 2, 3, 4], policies: ['afk', 'greedy', 'griefer', 'random', 'spam'], ablate: { hours: 8, seeds: [1, 2, 3] }, shock: { hours: 8, seeds: [1, 2, 3] }, worlds: { hours: 24, seeds: [1, 2], policies: ['afk', 'greedy', 'spam'] } },
  soak: { hours: 14 * 24, seeds: [11, 12], policies: ['afk', 'greedy'], worlds: { hours: 7 * 24, seeds: [11], policies: ['afk', 'greedy'] } },
};

export async function bench(simPath, modeName = 'quick', { jobs = 4, only, log = console.log } = {}) {
  const url = pathToFileURL(path.resolve(simPath)).href;
  const { meta } = await import(url);
  const mode = MODES[modeName];
  const names = Object.keys(meta.vitals);
  const list = [];
  const want = (k) => !only || only === k;
  if (want('reload')) list.push({ kind: 'reload', seed: 5 });
  if (want('runs')) for (const policy of mode.policies) for (const seed of mode.seeds) list.push({ kind: 'run', policy, seed, seconds: mode.hours * H });
  if (want('worlds')) for (const world of Object.keys(meta.worlds ?? {})) for (const policy of mode.worlds.policies) for (const seed of mode.worlds.seeds) list.push({ kind: 'run', world, policy, seed, seconds: mode.worlds.hours * H });
  const forcePolicy = (f) => meta.forces[f].policy ?? 'afk';
  if (want('ablate') && mode.ablate) {
    const { hours, seeds } = mode.ablate;
    for (const p of new Set(Object.keys(meta.forces).map(forcePolicy))) for (const seed of seeds) list.push({ kind: 'base', policy: p, seed, seconds: hours * H });
    for (const f of Object.keys(meta.forces)) for (const seed of seeds) list.push({ kind: 'ablate', ablate: f, policy: forcePolicy(f), seed, seconds: hours * H });
  }
  if (want('shock') && mode.shock) for (const s of Object.keys(meta.shocks)) for (const seed of mode.shock.seeds) list.push({ kind: 'shock', shock: s, policy: 'afk', seed, seconds: mode.shock.hours * H });

  const started = Date.now();
  const out = await pool(list.map((j) => ({ ...j, sim: url })), jobs, log);
  const checks = [];
  const check = (name, pass, detail) => checks.push({ name, pass: !!pass, detail });
  const f2 = (x) => (Number.isFinite(x) ? Number(x.toPrecision(3)) : String(x));

  for (const r of out.filter((r) => !r.ok)) check('no crash', false, `${tag(r.job)}: ${r.error.split('\n').slice(0, 3).join(' | ')}`);
  const good = out.filter((r) => r.ok);
  const of = (k) => good.filter((r) => r.job.kind === k);
  const runs = of('run');
  const home = runs.filter((r) => !r.job.world);

  for (const r of of('reload')) for (const [k, v] of Object.entries(r.reload)) check(`save: ${k}`, v, '');

  if (runs.length) {
    const each = (name, test, show) => {
      const fails = runs.filter((r) => !test(r));
      const worst = runs.map(show);
      check(name, !fails.length, fails.length ? fails.slice(0, 4).map((r) => `${tag(r.job)} ${show(r)}`).join('; ') : `${runs.length} runs, e.g. ${worst[0]}`);
    };
    each('finite', (r) => r.finite, () => '');
    each('in band', (r) => r.out <= LIMITS.outFrac, (r) => {
      const [v, s] = Object.entries(r.vitals).sort((a, b) => b[1].out - a[1].out)[0];
      return s.out ? `${v} out ${(s.out * 100).toFixed(1)}% (${f2(s.min)}..${f2(s.max)})` : 'never out';
    });
    each('never flat', (r) => r.liveMin >= LIMITS.liveVitals, (r) => `quietest window has ${(r.liveMin * 100).toFixed(0)}% vitals moving`);
    each('always eventful', (r) => r.quietest >= 1, (r) => `min ${r.quietest} events per window`);
    each('event variety', (r) => r.lateKinds.length >= LIMITS.eventTypes, (r) => `${r.lateKinds.length} kinds late`);
    each('many regimes', (r) => r.regimes >= LIMITS.regimes, (r) => `${r.regimes} late regimes`);
    each('not a loop', (r) => r.loop < LIMITS.loop, (r) => `autocorr ${f2(r.loop)}`);
    each('no drift', (r) => (r.job.policy === 'greedy' && modeName !== 'soak') || Object.values(r.drift).every((d) => Math.abs(d) < (modeName === 'soak' ? LIMITS.soakDrift : LIMITS.drift)), (r) => {
      const [v, d] = Object.entries(r.drift).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      return `${v} ${f2(d)} sd`;
    });
    const settled = home.filter((r) => r.job.policy !== 'greedy' || modeName === 'soak'); // in a day it is still unlocking things
    const shared = (name, rs, limit) => {
      const [v, d] = names.map((v) => [v, mean(rs.map((r) => r.drift[v]))]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      check(name, Math.abs(d) < limit, `${v} ${f2(d)} sd`);
    };
    if (settled.length && modeName !== 'quick') shared('no shared drift', settled, LIMITS.sharedDrift / Math.sqrt(settled.length));
    for (const p of new Set(settled.map((r) => r.job.policy))) {
      const rs = settled.filter((r) => r.job.policy === p);
      if (rs.length >= 3) shared(`no shared drift (${p})`, rs, LIMITS.policyDrift);
    }
    if (modeName === 'soak') for (const p of new Set(home.map((r) => r.job.policy))) {
      const rs = home.filter((r) => r.job.policy === p); // chance rarely moves every seed the same way
      const alike = (v) => { const c = rs.map((r) => r.creep[v]); return c.every((x) => x > 0) ? Math.min(...c) : c.every((x) => x < 0) ? Math.max(...c) : 0; };
      const [v, c] = names.map((v) => [v, alike(v)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      check(`no creep (${p})`, Math.abs(c) < LIMITS.creep, `${v} ${(100 * c).toFixed(1)}% of its band`);
    }
    each('steady cost', (r) => r.slowdown < LIMITS.slowdown, (r) => `late/early ${f2(r.slowdown)}`);
    each('bounded state', (r) => r.size[1] / r.size[0] < (modeName === 'soak' ? LIMITS.soakGrowth : LIMITS.growth) || r.size[1] < 20000, (r) => `${r.size[0]} → ${r.size[1]} chars`);
    if (home.length) {
      const use = names.map((v) => {
        const lo = Math.min(...home.map((r) => r.vitals[v].p1)), hi = Math.max(...home.map((r) => r.vitals[v].p99));
        return [v, (hi - lo) / (meta.vitals[v].hi - meta.vitals[v].lo)];
      }).sort((x, y) => x[1] - y[1]);
      check('honest bands', use[0][1] >= LIMITS.bandUse, `${use[0][0]} uses ${(use[0][1] * 100).toFixed(0)}% of its band`);
    }
    const score = (p) => mean(home.filter((r) => r.job.policy === p).map((r) => r.progress.score));
    if (home.length && mode.policies.includes('greedy')) {
      check('player matters', score('greedy') / score('afk') >= LIMITS.agency, `greedy/afk score ×${f2(score('greedy') / score('afk'))}`);
      const u = home.filter((r) => r.job.policy === 'greedy').map((r) => Object.values(r.progress.unlocks).sort((a, b) => a - b));
      check('enough unlocks', Math.min(...u.map((x) => x.length)) >= LIMITS.unlocks || modeName === 'quick', `${u.map((x) => x.length).join('/')}`);
      check('first unlock ≤ 3 min', Math.max(...u.map((x) => x[0] ?? Infinity)) <= 180, u.map((x) => `${f2(x[0])}s`).join(' '));
      if (modeName === 'full') check('unlocks last 2–24 h', u.every((x) => x.at(-1) >= 2 * H), u.map((x) => `${f2(x.at(-1) / H)}h`).join(' '));
      const late = home.filter((r) => r.job.policy === 'greedy').map((r) => { const c = r.progress.collection; return c.at(-1) - c[Math.floor(c.length * 0.75)]; });
      check('collection keeps growing', Math.min(...late) > 0, `+${late.map(f2).join('/+')} in last quarter`);
    }
  }

  const forces = {};
  if (of('ablate').length) {
    for (const f of Object.keys(meta.forces)) {
      const rs = of('ablate').filter((r) => r.job.ablate === f);
      const base = of('base').filter((r) => r.job.policy === forcePolicy(f));
      const z = names.map((v) => {
        const m = mean(base.map((r) => r.vitals[v].mean)), s = mean(base.map((r) => r.vitals[v].sd)) || 1e-9;
        return [v, mean(rs.map((r) => (r.vitals[v].mean - m) / s))];
      }).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      const outs = rs.filter((r) => r.out > 0.02 || !r.finite).length, stale = rs.filter((r) => r.liveMin < LIMITS.liveVitals || r.regimes < LIMITS.regimes).length;
      const verdict = outs > rs.length / 2 ? 'breaks' : stale > rs.length / 2 ? 'goes stale' : Math.abs(z[1]) >= LIMITS.shift ? 'shifts' : 'NO EFFECT';
      const worst = names.map((v) => [v, mean(rs.map((r) => r.vitals[v].out))]).sort((a, b) => b[1] - a[1])[0];
      forces[f] = { verdict, moved: z[0], z: z[1], out: worst[1], outVital: worst[0] };
    }
    const n = Object.values(forces).filter((x) => ['breaks', 'goes stale'].includes(x.verdict)).length;
    check('balance is real', n >= LIMITS.breaks, `${n} of ${Object.keys(forces).length} forces are load-bearing`);
    const dead = Object.entries(forces).filter(([, x]) => x.verdict === 'NO EFFECT').map(([k]) => k);
    check('no decorative forces', !dead.length, dead.join(', '));
  }
  const shocks = {};
  for (const r of of('shock')) (shocks[r.job.shock] ??= []).push({ recovery: r.recovery, felt: r.felt });
  for (const [s, rs] of Object.entries(shocks)) {
    check(`recovers: ${s}`, rs.every((r) => r.recovery <= LIMITS.recovery), rs.map((r) => (r.felt ? `${f2(r.recovery / 60)} min` : 'not felt')).join(', '));
    check(`hurts: ${s}`, rs.some((r) => r.felt), '');
  }

  const tick = mean(runs.map((r) => r.tickMs));
  const report = {
    game: meta.id, title: meta.title, mode: modeName, wallSeconds: (Date.now() - started) / 1000,
    simHours: list.reduce((s, j) => s + (j.seconds ?? 0), 0) / H, tickMs: tick, ticksPerSecond: meta.ticksPerSecond,
    pass: checks.every((c) => c.pass), checks, forces, shocks, bands: meta.vitals,
    worlds: Object.keys(meta.worlds ?? {}),
    runs: runs.map(({ job: { policy, seed, world }, vitals, charts, regimes, loops, kinds, progress }) => ({ policy, seed, world, vitals, charts, regimes, loops, kinds, progress })),
  };
  for (const c of checks) log(`${c.pass ? '  ok ' : 'FAIL '} ${c.name.padEnd(28)} ${c.detail}`);
  for (const [f, x] of Object.entries(forces)) log(`      without ${f.padEnd(20)} ${x.verdict.padEnd(10)} ${x.out > 0.02 ? `${x.outVital} out ${(x.out * 100).toFixed(0)}%` : `${x.moved} ${f2(x.z)} sd`}`);
  log(`${report.pass ? 'PASS' : 'FAIL'} ${meta.id} ${modeName}: ${f2(report.simHours)} sim hours in ${f2(report.wallSeconds)} s, ${f2(tick)} ms/tick (${f2(1000 / tick / meta.ticksPerSecond)}× real time)`);
  return report;
}

const tag = (j) => [j.kind === 'run' ? '' : j.kind, j.world, j.policy, j.ablate ?? j.shock, `s${j.seed}`].filter(Boolean).join('/');

function pool(list, n, log) {
  const out = new Array(list.length);
  let next = 0, done = 0;
  return new Promise((resolve) => {
    if (!list.length) resolve(out);
    for (let k = 0; k < Math.min(n, list.length); k++) {
      const w = new Worker(new URL('./worker.mjs', import.meta.url));
      let mine;
      const feed = () => { if (next < list.length) { mine = next++; w.postMessage(list[mine]); } else w.terminate(); };
      w.on('message', (m) => {
        out[mine] = m;
        if (++done % 10 === 0) log(`      … ${done}/${list.length}`);
        if (done === list.length) resolve(out);
        feed();
      });
      w.on('error', (e) => { out[mine] = { ok: false, job: list[mine], error: String(e) }; if (++done === list.length) resolve(out); });
      feed();
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [game, mode = 'quick'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
  const opt = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? undefined : process.argv[i + 1]; };
  const root = path.join(HERE, '..');
  const only = opt('only');
  const report = await bench(path.join(root, 'games', game, 'sim.js'), mode, { jobs: Number(opt('jobs') ?? Math.max(2, os.cpus().length >> 2)), only });
  if (!only) {
    await mkdir(path.join(HERE, 'results'), { recursive: true });
    await writeFile(path.join(HERE, 'results', `${game}.${mode}.json`), JSON.stringify(report, (k, v) => (typeof v === 'number' ? (Number.isFinite(v) ? Number(v.toPrecision(5)) : String(v)) : v)));
  }
  process.exit(report.pass ? 0 : 1);
}
