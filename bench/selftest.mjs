// The harness must pass a healthy sim and catch each kind of broken one.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bench } from './bench.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const expect = {
  good: [],
  blowup: ['in band'],
  frozen: ['never flat'],
  clock: ['not a loop'],
  clamped: ['balance is real'],
  slowing: ['steady cost'],
  ageing: ['no shared drift'],
  creeping: ['no creep (afk)'],
  hoarding: ['bounded state'],
};
const modes = { good: ['quick', 'full', 'soak'], ageing: ['full'], creeping: ['soak'] }; // a trend takes time to tell from weather
let ok = true;
for (const [name, mustFail] of Object.entries(expect)) for (const mode of modes[name] ?? ['quick']) {
  const lines = [];
  const r = await bench(path.join(dir, `${name}.js`), mode, { log: (l) => lines.push(l) });
  const failed = r.checks.filter((c) => !c.pass).map((c) => c.name);
  const pass = mustFail.length ? mustFail.every((f) => failed.includes(f)) : !failed.length;
  ok &&= pass;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name} ${mode}: failed [${failed.join(', ')}]`);
  if (!pass || process.argv.includes('-v')) console.log(lines.join('\n'));
}
process.exit(ok ? 0 : 1);
