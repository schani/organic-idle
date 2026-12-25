// Screenshot / playtest a game in headless Chrome with a real GPU.
//   node tools/shot.mjs <game> [--at 0,600,7200] [--bot greedy] [--seed 1] [--speed 1]
//        [--size 1440x900] [--dpr 1] [--wait 2] [--out dir] [--script file.mjs] [--query "a=b"]
// --at      sim seconds to warp before each shot (one fresh page per value)
// --timeout seconds to allow for the warp (default 120)
// --script  default-exports async ({ page, shot, sleep }) => {} ; shot(name) saves a PNG
import { chromium } from 'playwright-core';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { serve, ROOT } from './static.mjs';

const argv = process.argv.slice(2);
const game = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
if (!game || game.startsWith('--')) { console.error('usage: node tools/shot.mjs <game> [options]'); process.exit(2); }

const [width, height] = opt('size', '1440x900').split('x').map(Number);
const out = path.resolve(opt('out', path.join(ROOT, 'shots', game)));
await mkdir(out, { recursive: true });
const { server, port } = await serve();
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let errors = 0;

for (const at of opt('at', '0').split(',').map(Number)) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(opt('dpr', 1)) });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { if (m.type() === 'error') errors++; console.log(`[${m.type()}] ${m.text()}`); } });
  page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.stack ?? e.message); });
  page.on('requestfailed', (r) => { errors++; console.log('[requestfailed]', r.url()); });
  const q = new URLSearchParams(opt('query', ''));
  q.set('seed', opt('seed', '1'));
  if (at) q.set('warp', at);
  if (opt('bot')) q.set('bot', opt('bot'));
  if (opt('speed')) q.set('speed', opt('speed'));
  const url = game === 'hub' ? `http://localhost:${port}/` : `http://localhost:${port}/games/${game}/?${q}`;
  if (!(await page.goto(url)).ok()) { console.error(`no page at ${url}`); process.exit(2); }
  if (game !== 'hub') await page.waitForFunction(() => window.__game?.ready, null, { timeout: Number(opt('timeout', 120)) * 1000 });
  await sleep(Number(opt('wait', 2)) * 1000);
  const shot = async (name) => { const p = path.join(out, `${name}.png`); await page.screenshot({ path: p }); console.log(p); return p; };
  if (opt('script')) await (await import(pathToFileURL(path.resolve(opt('script'))).href)).default({ page, shot, sleep });
  else await shot(`t${at}${opt('bot') ? '-' + opt('bot') : ''}${opt('seed') ? '-s' + opt('seed') : ''}`);
  if (game !== 'hub') console.log(await page.evaluate(() => {
    const { fps, tickMs, frameMs } = window.__game.stats;
    return `fps ${fps.toFixed(0)}  tick ${tickMs.toFixed(3)}ms  frame(cpu) ${frameMs.toFixed(2)}ms`;
  }));
  await ctx.close();
}
await browser.close();
server.close();
console.log(errors ? `${errors} error(s)` : 'no errors');
process.exit(errors ? 1 : 0);
