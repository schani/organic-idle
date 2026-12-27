// What a game costs in the browser, and whether that grows while its page stays open.
//   node tools/perf.mjs <game> [--quick] [--warp 0] [--bot greedy] [--hours 1] [--size 1440x900] [--dpr 2] [--profile file.cpuprofile] [--query "a=b"] [--json]
// The clock is ours: frames follow each other without waiting, so an open page ages faster than the day.
// --quick   only what a frame costs now. --root <dir>: another copy of the site. --shot <file.png>: the picture then, the same every time
// --hours   how long the page stays open, in 60 frames a second of its own time, sampled (default 0.15)
import { chromium } from 'playwright-core';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serve, ROOT } from './static.mjs';

const argv = process.argv.slice(2), game = argv[0], opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
if (!game || game.startsWith('--')) { console.error('usage: node tools/perf.mjs <game> [options]'); process.exit(2); }
const [width, height] = opt('size', '1440x900').split('x').map(Number), hours = Number(opt('hours', 0.15)), ROUNDS = argv.includes('--quick') ? 0 : 3;

// Counts what the page makes and never gives back, and keeps the real clock at hand.
const COUNT = `(() => {
  let dice = 1; Math.random = () => { dice = (dice * 48271) % 2147483647; return dice / 2147483647; };
  const real = performance.now.bind(performance), live = {}, gls = new Set();
  const get = HTMLCanvasElement.prototype.getContext;
  const off = window.OffscreenCanvas?.prototype.getContext;
  const watch = (get) => function (type, ...a) {
    const c = get.call(this, type, ...a);
    if (c && /webgl/.test(type) && !gls.has(c)) {
      gls.add(c);
      for (const k of ['Texture', 'Buffer', 'Framebuffer', 'Program', 'VertexArray', 'Renderbuffer']) {
        const make = c['create' + k].bind(c), drop = c['delete' + k].bind(c); live[k] = live[k] ?? 0;
        c['create' + k] = () => (live[k]++, make()); c['delete' + k] = (o) => { if (o) live[k]--; drop(o); };
      }
      const count = (o, k) => { const f = o[k].bind(o); o[k] = (...a) => (window.__perf.draws++, f(...a)); };
      for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) count(c, k);
      const ext = c.getExtension.bind(c); c.getExtension = (name) => { const e = ext(name); if (e?.multiDrawArraysWEBGL && !Object.hasOwn(e, 'multiDrawArraysWEBGL')) count(e, 'multiDrawArraysWEBGL'); return e; };
      // a part of an array: bufferData(_, data, _, from, length), bufferSubData(_, _, data, from, length); a length of 0 is all the rest
      for (const [k, at] of [['bufferData', 1], ['bufferSubData', 2]]) { const f = c[k].bind(c); c[k] = (...a) => { const x = a[at], one = x?.BYTES_PER_ELEMENT ?? 1; window.__perf.bytes += a[4] ? a[4] * one : Math.max(0, (x?.byteLength ?? 0) - (a[3] ?? 0) * one); return f(...a); }; }
      for (const k of ['texImage2D', 'texSubImage2D']) { const f = c[k].bind(c); c[k] = (...a) => { const x = a.at(-1); window.__perf.bytes += x?.byteLength ?? (x?.width * x?.height * 4 || 0); return f(...a); }; }
    }
    return c;
  };
  HTMLCanvasElement.prototype.getContext = watch(get); if (off) OffscreenCanvas.prototype.getContext = watch(off);
  const pixel = new Uint8Array(4);
  window.__perf = { real, live, draws: 0, bytes: 0,
    finish() { for (const c of gls) { const b = c.getParameter(c.READ_FRAMEBUFFER_BINDING ?? c.FRAMEBUFFER_BINDING); c.bindFramebuffer(c.FRAMEBUFFER, null); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, pixel); c.bindFramebuffer(c.FRAMEBUFFER, b); } },
    run(n, ms) { // n frames of ms; script time of each
      const t = new Float64Array(n); this.draws = this.bytes = 0;
      for (let i = 0; i < n; i++) { const a = real(); window.__clock.step(ms); t[i] = real() - a; if (i % 8 === 7) this.finish(); }
      const s = [...t].sort((a, b) => a - b), q = (p) => s[Math.min(n - 1, Math.floor(p * n))];
      return { mean: s.reduce((a, b) => a + b) / n, p50: q(0.5), p99: q(0.99), max: q(1), draws: this.draws / n, kb: this.bytes / n / 1024 };
    },
    // The GPU's own clock, frame by frame; empty where the browser does not offer it.
    async gpu(n, ms) {
      const on = [...gls].map((c) => [c, c.getExtension('EXT_disjoint_timer_query_webgl2')]).filter(([, e]) => e), all = [];
      for (let i = 0; i < n; i++) {
        const qs = on.map(([c, e]) => { const q = c.createQuery(); c.beginQuery(e.TIME_ELAPSED_EXT, q); return [c, e, q]; });
        window.__clock.step(ms);
        for (const [c, e] of qs) c.endQuery(e.TIME_ELAPSED_EXT);
        let sum = 0;
        for (const [c, , q] of qs) { c.flush(); while (!c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE)) await window.__clock.sleep(1); sum += c.getQueryParameter(q, c.QUERY_RESULT) / 1e6; c.deleteQuery(q); }
        all.push(sum);
      }
      return all.reduce((a, b) => a + b) / n; // the mean: many games spread their work over frames
    },
    whole(n, ms) { this.finish(); const a = real(); for (let i = 0; i < n; i++) { window.__clock.step(ms); this.finish(); } return (real() - a) / n; },
  };
})();`;

const { server, port } = await serve(0, opt('root') && path.resolve(opt('root')));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(opt('dpr', 2)) });
let errors = 0;
page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.stack ?? e.message); });
await page.addInitScript(COUNT + await readFile(path.join(ROOT, 'video/clock.js'), 'utf8'));
const q = new URLSearchParams(opt('query', '')); q.set('seed', opt('seed', '1')); if (opt('warp')) q.set('warp', opt('warp')); if (opt('bot')) q.set('bot', opt('bot'));
await page.goto(`http://localhost:${port}/games/${game}/?${q}`);
await page.evaluate(async () => { while (!window.__game) { window.__clock.step(33); await window.__clock.sleep(5); } while (!window.__game.ready || window.__game.catchup) { window.__clock.step(33); await window.__clock.sleep(1); } });
await page.evaluate(async () => { for (let i = 0; i < 240; i++) { window.__clock.step(1000 / 60); if (i % 20 === 0) await window.__clock.sleep(10); } });
if (opt('shot')) { await page.screenshot({ path: opt('shot') }); console.log(opt('shot')); await browser.close(); server.close(); process.exit(errors ? 1 : 0); }
const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');

const state = async () => {
  await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  return { heap: m.JSHeapUsedSize / 1e6, nodes: m.Nodes, listeners: m.JSEventListeners, ...await page.evaluate(() => {
    const t = window.__perf.real(), s = window.__game.sim.save(); return { saveMs: window.__perf.real() - t, saveKb: s.length / 1024, ...window.__perf.live }; }) };
};
if (opt('profile')) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); await page.evaluate(() => window.__perf.run(900, 1000 / 60)); await writeFile(opt('profile'), JSON.stringify((await cdp.send('Profiler.stop')).profile)); }
const rows = [];
const f = (x, d = 2) => (x === undefined ? '-' : x.toFixed(d));
for (let r = 0; r <= ROUNDS; r++) {
  const run = await page.evaluate(() => window.__perf.run(300, 1000 / 60)), whole = await page.evaluate(() => window.__perf.whole(60, 1000 / 60)), gpu = await page.evaluate(() => window.__perf.gpu(120, 1000 / 60)), s = await state();
  rows.push({ hour: hours * r / (ROUNDS || 1), ...run, gpu, whole, ...s });
  const x = rows.at(-1); if (!argv.includes('--json')) console.log(`${game} ${f(x.hour, 1)}h  script ${f(x.mean)} ms (p50 ${f(x.p50)} p99 ${f(x.p99)} max ${f(x.max, 0)})  gpu ${f(x.gpu)} ms  together ${f(whole)} ms  draws ${f(x.draws, 0)}  upload ${f(x.kb, 0)} kB  heap ${f(x.heap, 1)} MB  nodes ${x.nodes}  listeners ${x.listeners}  textures ${x.Texture ?? '-'}  buffers ${x.Buffer ?? '-'}  save ${f(x.saveKb, 0)} kB ${f(x.saveMs, 1)} ms`);
  if (r < ROUNDS) await page.evaluate(async ([n]) => { for (let i = 0; i < n; i++) { window.__clock.step(100); if (i % 50 === 0) { window.__perf.finish(); await window.__clock.sleep(0); } } }, [Math.round(hours * 36000 / ROUNDS)]);
}
if (argv.includes('--json')) console.log(JSON.stringify({ game, rows }));
await browser.close(); server.close(); process.exit(errors ? 1 : 0);
