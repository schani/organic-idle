// Films chapters: node video/film.mjs <chapter> [--shot n,n] [--stills t,t | --sheet n] [--dpr 1] [--jobs 3] [--out dir]
// Without --stills or --sheet, writes out/shots/<chapter>-<n>.mp4 for each shot.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serve, ROOT } from '../tools/static.mjs';

const argv = process.argv.slice(2), id = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
if (!id || id.startsWith('--')) { console.error('usage: node video/film.mjs <chapter> [options]'); process.exit(2); }
const FPS = 30, dpr = Number(opt('dpr', 2)), out = path.resolve(opt('out', path.join(ROOT, 'video/out/shots')));
const stills = opt('stills')?.split(',').map(Number), sheet = opt('sheet') && Number(opt('sheet'));
await mkdir(out, { recursive: true });

const { server, port } = await serve();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', `--force-device-scale-factor=${dpr}`] });
let errors = 0;

async function open(n) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log(`[shot ${n}] ${m.text()}`); } });
  page.on('pageerror', (e) => { errors++; console.log(`[shot ${n}]`, e.stack ?? e.message); });
  await page.addInitScript({ path: path.join(ROOT, 'video/clock.js') });
  await page.goto(`http://localhost:${port}/video/stage.html`);
  await page.waitForFunction(() => window.stage);
  const times = await page.evaluate(([id, n]) => window.stage.load(id, n), [id, n]);
  const cdp = await page.context().newCDPSession(page);
  const snap = async (format) => Buffer.from((await cdp.send('Page.captureScreenshot', format === 'png' ? { format, optimizeForSpeed: true } : { format, quality: 97 })).data, 'base64');
  return { page, times, snap };
}

async function film(n, times) {
  const [from, until] = times[n], frames = Math.round((until - from) * FPS), t0 = Date.now();
  const wanted = stills ? stills.filter((t) => t >= from && (t < until - 0.5 || n === times.length - 1)) : sheet ? Array.from({ length: sheet }, (_, i) => from + ((until - from - 0.5) * (i + 0.5)) / sheet) : null;
  if (wanted && !wanted.length) return;
  const { page, snap } = await open(n);
  if (wanted) {
    for (let i = 0; wanted.length && i < frames; i++) {
      const t = from + i / FPS;
      await page.evaluate((t) => window.stage.frame(t), t);
      if (t + 0.5 / FPS >= wanted[0]) { wanted.shift(); const f = path.join(out, `${id}-${t.toFixed(1).padStart(4, '0')}.png`); await writeFile(f, await snap('png')); console.log(f); }
    }
  } else {
    const file = path.join(out, `${id}-${n}.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'h264_videotoolbox', '-q:v', '80', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => window.stage.frame(t), from + i / FPS);
      if (!ff.stdin.write(await snap('jpeg'))) await once(ff.stdin, 'drain');
    }
    ff.stdin.end(); await once(ff, 'close');
    console.log(`${file}  ${frames} frames, ${(frames / ((Date.now() - t0) / 1000)).toFixed(1)} a second`);
  }
  await page.close();
}

const first = await open(undefined), times = first.times;
await first.page.close();
const only = opt('shot')?.split(',').map(Number) ?? times.map((_, i) => i);
if (!stills && !sheet) { await writeFile(path.join(out, `${id}.json`), JSON.stringify(times)); console.log(`${id}: shots at ${times.map((t) => t[0].toFixed(1)).join(', ')}`); }
await Promise.all(Array.from({ length: Number(opt('jobs', 3)) }, async () => { while (only.length) await film(only.shift(), times); }));
await browser.close(); server.close();
if (errors) { console.log(`${errors} error(s)`); process.exit(1); }
