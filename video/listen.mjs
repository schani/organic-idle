// Records a chapter's own sound, in step with the film: node video/listen.mjs <chapter> [--shot n,n] [--jobs 3]
// Writes out/sound/<chapter>-<n>.wav for each shot.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serve, ROOT } from '../tools/static.mjs';

const argv = process.argv.slice(2), id = argv[0], opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const out = path.join(ROOT, 'video/out/sound');
await mkdir(out, { recursive: true });
const { server, port } = await serve();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(n) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log(`[shot ${n}]`, e.stack ?? e.message));
  for (const f of ['clock', 'ear']) await page.addInitScript({ path: path.join(ROOT, `video/${f}.js`) });
  await page.goto(`http://localhost:${port}/video/stage.html`);
  await page.waitForFunction(() => window.stage);
  return { page, times: await page.evaluate(([id, n]) => window.stage.load(id, n), [id, n]) };
}

async function record(n) {
  const { page, times } = await open(n), [from, until] = times[n], rate = 48000;
  const b64 = await page.evaluate(async ([from, until, rate]) => {
    const { stage } = window, frames = Math.round((until - from) * 30), n = Math.round((frames / 30) * rate), mix = new Float32Array(n * 2);
    for (let i = 0; i < frames; i++) { stage.frame(from + i / 30); await stage.hear(); }
    for (const g of stage.games) for (const sides of await g.win.__ear.heard(frames / 30)) sides.forEach((a, c) => { for (let i = 0; i < a.length; i++) mix[i * 2 + c] += a[i]; });
    const u = new Uint8Array(mix.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  }, [from, until, rate]);
  await page.close();
  const pcm = Buffer.from(b64, 'base64'), head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 8, 28); head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  await writeFile(path.join(out, `${id}-${n}.wav`), Buffer.concat([head, pcm]));
  const f = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4), rms = Math.sqrt(f.reduce((a, x) => a + x * x, 0) / f.length), peak = f.reduce((a, x) => Math.max(a, Math.abs(x)), 0), db = (x) => (x ? (20 * Math.log10(x)).toFixed(1) : '-inf');
  console.log(`${id}-${n}.wav  ${(until - from).toFixed(1)}s  rms ${db(rms)} dB  peak ${db(peak)} dB`);
}

const first = await open(undefined); await first.page.close();
const list = opt('shot')?.split(',').map(Number) ?? first.times.map((_, i) => i);
await Promise.all(Array.from({ length: Number(opt('jobs', 3)) }, async () => { while (list.length) await record(list.shift()); }));
await browser.close(); server.close();
