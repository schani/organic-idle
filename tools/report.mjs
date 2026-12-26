// Condenses bench/results/*.json into bench/results/summary.json for stability.html.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './static.mjs';
import { GAMES } from '../hub/games.js';

const load = async (id, mode) => JSON.parse(await readFile(path.join(ROOT, 'bench/results', `${id}.${mode}.json`), 'utf8').catch(() => 'null'));
const r3 = (x) => Number(Number(x).toPrecision(3));
const games = [];
for (const { id, title } of GAMES) {
  const full = await load(id, 'full'), soak = await load(id, 'soak');
  if (!full && !soak) continue;
  const line = (r) => r && { pass: r.pass, hours: Math.round(r.simHours), tickMs: r.tickMs, speed: Math.round(1000 / r.tickMs / r.ticksPerSecond), failed: r.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`), checks: r.checks.length };
  games.push({
    id, title, full: line(full), soak: line(soak),
    forces: full?.forces ?? {}, shocks: full?.shocks ?? {}, bands: (soak ?? full).bands,
    runs: (soak ?? full).runs.filter((r) => !r.world && ['afk', 'greedy'].includes(r.policy)).map((r) => ({
      policy: r.policy, seed: r.seed,
      vitals: Object.fromEntries(Object.entries(r.charts).map(([k, a]) => [k, { a: a.map(r3), min: r3(r.vitals[k].min), max: r3(r.vitals[k].max) }])),
    })),
  });
}
await writeFile(path.join(ROOT, 'bench/results/summary.json'), JSON.stringify({ days: 14, games }));
console.log(games.map((g) => `${g.id} full:${g.full?.pass ?? '-'} soak:${g.soak?.pass ?? '-'}`).join('\n'));
