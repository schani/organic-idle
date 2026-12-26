// Real saves in one browser profile: play each game, close it, pretend hours passed, reopen, check it caught up.
//   node tools/offline.mjs [hours=8] [game ...]
import { chromium } from 'playwright-core';
import { serve } from './static.mjs';
import { GAMES } from '../hub/games.js';

const hours = Number(process.argv[2] ?? 8);
const ids = process.argv.slice(3).length ? process.argv.slice(3) : GAMES.map((g) => g.id);
const { server, port } = await serve();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let bad = 0;
await Promise.all([0, 1].map(async (lane) => {
  for (let i = lane; i < ids.length; i += 2) {
    const id = ids[i], errors = [];
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' || /save discarded/.test(m.text())) errors.push(m.text()); });
    const url = `http://localhost:${port}/games/${id}/`;
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.ready, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const before = await page.evaluate(async () => { const h = window.__game; await h.save(); return h.sim.progress(); });
    await page.goto(`http://localhost:${port}/`);
    const size = await page.evaluate(async ([id, hours]) => {
      const { load, store } = await import('/shared/store.js');
      const s = await load(id);
      await store(id, { ...s, at: s.at - hours * 3600e3 });
      return s.sim.length;
    }, [id, hours]);
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.catchup, null, { timeout: 20000 }).catch(() => errors.push('no catch-up'));
    const t0 = Date.now();
    let last = null;
    for (;;) {
      const c = await page.evaluate(() => window.__game.catchup && { ...window.__game.catchup });
      if (!c) break;
      last = c;
      await page.waitForTimeout(100);
    }
    const wall = (Date.now() - t0) / 1000;
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({ ...window.__game.sim.progress(), size: window.__game.sim.save().length }));
    if (wall > 29) errors.push(`gave up at ${((last.done / last.total) * 100).toFixed(0)}%`);
    if (errors.length || !(after.score > before.score)) bad++;
    console.log(`${id.padEnd(10)} score ${before.score.toPrecision(3)} → ${after.score.toPrecision(3)}  caught up in ${wall.toFixed(1)} s  save ${(size / 1000).toFixed(0)}k → ${(after.size / 1000).toFixed(0)}k  ${errors.join(' | ') || 'ok'}`);
    await page.close();
  }
}));
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
