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
  hoarding: ['bounded state'],
};
const day = ['good', 'ageing']; // a trend takes a day to tell from weather
let ok = true;
for (const [name, mustFail] of Object.entries(expect)) {
  const lines = [];
  const r = await bench(path.join(dir, `${name}.js`), day.includes(name) ? 'full' : 'quick', { log: (l) => lines.push(l) });
  const failed = r.checks.filter((c) => !c.pass).map((c) => c.name);
  const pass = mustFail.length ? mustFail.every((f) => failed.includes(f)) : !failed.length;
  ok &&= pass;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}: failed [${failed.join(', ')}]`);
  if (!pass || process.argv.includes('-v')) console.log(lines.join('\n'));
}
process.exit(ok ? 0 : 1);
