// Cuts the film together: node video/build.mjs [chapter…] [--draft] [--parts: only the chapters]
// Needs out/voice, out/shots and, where a game has sound, out/sound. Writes out/vivarium.mp4 and .srt.
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, access, stat, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../hub/games.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out'), FPS = 30, FADE = 0.5;
const args = process.argv.slice(2), draft = args.includes('--draft'), names = args.filter((a) => !a.startsWith('--'));
const order = ['intro', ...GAMES.map((g) => g.id), 'outro'].filter((id) => !names.length || names.includes(id));
const has = (f) => access(f).then(() => true, () => false);
const run = (cmd, a) => new Promise((ok, no) => { const p = spawn(cmd, a, { stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (c) => (c ? no(Error(`${cmd} ${a.join(' ')}\n${s.slice(-3000)}`)) : ok(s))); });
const ffmpeg = (...a) => run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a]);
const COLOR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-pix_fmt', 'yuv420p'];
await mkdir(path.join(OUT, 'cut'), { recursive: true });

const loudness = async (f) => Number(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/.exec(await run('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-']))?.[1] ?? -70);

async function chapter(id) {
  const voice = JSON.parse(await readFile(path.join(OUT, 'voice', `${id}.json`))), times = JSON.parse(await readFile(path.join(OUT, 'shots', `${id}.json`)));
  const at = (i) => Math.round(times[i][0] * FPS) / FPS, file = path.join(OUT, 'cut', draft ? `${id}-draft` : id), shots = times.map((_, i) => path.join(OUT, 'shots', `${id}-${i}.mp4`));
  // Picture: every shot dissolves into the next.
  let graph = times.map((_, i) => `[${i}]tpad=stop=${i < times.length - 1 ? 2 : 0}:stop_mode=clone,settb=1/${FPS},setpts=PTS-STARTPTS[p${i}]`).join(';'), last = 'p0';
  for (let i = 1; i < times.length; i++) { graph += `;[${last}][p${i}]xfade=duration=${FADE}:offset=${at(i).toFixed(4)}[x${i}]`; last = `x${i}`; }
  const age = (f) => stat(f).then((s) => s.mtimeMs, () => 0), old = Math.max(...await Promise.all([...shots, path.join(OUT, 'shots', `${id}.json`)].map(age)));
  const picture = await age(`${file}.mp4`) > old ? null : ffmpeg(...shots.flatMap((f) => ['-i', f]), '-filter_complex', graph, '-map', `[${last}]`, '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'fast', '-crf', draft ? '23' : '13', ...COLOR, `${file}.part.mp4`).then(() => rename(`${file}.part.mp4`, `${file}.mp4`));

  // Sound: the game's own, bowing to the voice; still air where a game is silent.
  const length = voice.duration + FADE, own = [];
  for (let i = 0; i < times.length; i++) if (await has(path.join(OUT, 'sound', `${id}-${i}.wav`))) own.push(i);
  const bed = `${file}-bed.wav`, lent = LENT[id] && path.join(OUT, 'cut', `${LENT[id]}${draft ? '-draft' : ''}-bed.wav`), sounds = own.length || (lent && await has(lent));
  if (lent && sounds) await ffmpeg('-i', lent, '-af', `apad=whole_dur=${length}`, '-t', String(length), '-c:a', 'pcm_f32le', bed);
  else if (own.length) {
    const parts = own.map((i, k) => `[${k}]afade=t=in:d=${FADE},afade=t=out:st=${(times[i][1] - times[i][0] - FADE).toFixed(3)}:d=${FADE},adelay=${Math.round(at(i) * 1000)}:all=1[s${k}]`).join(';');
    await ffmpeg(...own.flatMap((i) => ['-i', path.join(OUT, 'sound', `${id}-${i}.wav`)]), '-filter_complex', `${parts};${own.map((_, k) => `[s${k}]`).join('')}amix=inputs=${own.length}:normalize=0:duration=longest,apad=whole_dur=${length}`, '-t', String(length), '-ar', '48000', '-ac', '2', '-c:a', 'pcm_f32le', bed);
  } else await ffmpeg('-f', 'lavfi', '-i', `anoisesrc=color=pink:seed=3:r=48000:d=${length}`, '-f', 'lavfi', '-i', `anoisesrc=color=pink:seed=8:r=48000:d=${length}`, '-filter_complex', '[0][1]join=inputs=2:channel_layout=stereo,lowpass=f=420,lowpass=f=700,highpass=f=70,tremolo=f=0.13:d=0.55', '-c:a', 'pcm_f32le', bed);
  const [bl, vl] = await Promise.all([loudness(bed), loudness(path.join(OUT, 'voice', `${id}.wav`))]), level = sounds ? (id === 'nocturne' ? -21 : -25) : -33;
  await ffmpeg('-i', path.join(OUT, 'voice', `${id}.wav`), '-i', bed, '-filter_complex',
    `[0]aresample=48000,volume=${(-19 - vl).toFixed(2)}dB,highpass=f=70,apad=whole_dur=${length},asplit[v][key];[1]volume=${(level - bl).toFixed(2)}dB,afade=t=in:d=0.5,afade=t=out:st=${(length - FADE).toFixed(3)}:d=${FADE}[b];`
    + `[b][key]sidechaincompress=threshold=0.02:ratio=4:attack=60:release=700[d];[v]pan=stereo|c0=c0|c1=c0[vv];[vv][d]amix=inputs=2:normalize=0:duration=first`, '-t', String(length), '-c:a', 'pcm_f32le', `${file}.wav`);
  await picture;
  console.log(`${id}  ${voice.duration.toFixed(1)}s  voice ${vl} LUFS, own sound ${own.length ? `${own.length}/${times.length} shots, ${bl} LUFS` : 'none'}`);
  return { id, file, voice };
}

const LENT = { intro: 'pinwheel', outro: 'pinwheel' }; // chapters with no game of their own borrow its sound
const work = [...order].sort((a, b) => (a in LENT) - (b in LENT)), done = {};
for (let i = 0; i < work.length; i += 3) for (const c of await Promise.all(work.slice(i, i + 3).map(chapter))) done[c.id] = c;
if (args.includes('--parts')) process.exit();
const cut = order.map((id) => done[id]);

// Titles for the ear-less: at most two lines of 42 letters, split where the voice pauses.
const stamp = (t) => { const ms = Math.round(t * 1000), p = (x, n = 2) => String(x).padStart(n, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
let t0 = 0, n = 0, srt = '', meta = ';FFMETADATA1\ntitle=Vivarium\n';
for (const { id, voice } of cut) {
  const words = [...voice.words], cues = [], size = (l) => l.map((w) => w.w).join(' ').length;
  for (const { text } of voice.sentences) { // long ones in even parts, at a comma if one is near
    let rest = words.splice(0, text.split(/\s+/).length);
    for (let parts = Math.ceil(text.length / 78); parts > 1; parts--) {
      const goal = size(rest) / parts, cost = (i) => Math.abs(size(rest.slice(0, i)) - goal) - (/[,:]$/.test(rest[i - 1].w) ? 16 : 0);
      const i = rest.map((_, i) => i).slice(1).reduce((p, q) => (cost(q) < cost(p) ? q : p));
      cues.push(rest.slice(0, i)); rest = rest.slice(i);
    }
    cues.push(rest);
  }
  cues.forEach((c, k) => {
    const text = c.map((w) => w.w), cut = size(c) > 42 ? text.map((_, i) => i).slice(1).reduce((p, q) => (Math.abs(size(c.slice(0, q)) - size(c) / 2) < Math.abs(size(c.slice(0, p)) - size(c) / 2) ? q : p)) : 0;
    const until = Math.min(c.at(-1).end + 0.4, cues[k + 1]?.[0].start ?? Infinity);
    srt += `${++n}\n${stamp(t0 + c[0].start)} --> ${stamp(t0 + until)}\n${cut ? `${text.slice(0, cut).join(' ')}\n${text.slice(cut).join(' ')}` : text.join(' ')}\n\n`;
  });
  const from = Math.round(t0 * 1000); t0 += voice.duration;
  meta += `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${from}\nEND=${Math.round(t0 * 1000)}\ntitle=${GAMES.find((g) => g.id === id)?.title ?? (id === 'intro' ? 'Ten small worlds' : 'One recipe')}\n`;
}
const name = path.join(OUT, names.length ? `cut/${names.join('-')}-film` : 'vivarium');
await writeFile(`${name}.srt`, srt); await writeFile(path.join(OUT, 'cut', 'chapters.txt'), meta);

let graph = cut.map((_, i) => `[${i * 2}]tpad=stop=${i < cut.length - 1 ? 2 : 0}:stop_mode=clone,settb=1/${FPS},setpts=PTS-STARTPTS[p${i}]`).join(';'), last = 'p0', at = 0;
for (let i = 1; i < cut.length; i++) { at += cut[i - 1].voice.duration; graph += `;[${last}][p${i}]xfade=duration=${FADE}:offset=${(Math.round(at * FPS) / FPS).toFixed(4)}[x${i}]`; last = `x${i}`; }
at = 0;
graph += ';' + cut.map((c, i) => { const s = `[${i * 2 + 1}]adelay=${Math.round(at * 1000)}:all=1[a${i}]`; at += c.voice.duration; return s; }).join(';') + `;${cut.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cut.length}:normalize=0,alimiter=limit=0.84:level=false,atrim=0:${at + FADE}[sound]`;
await ffmpeg(...cut.flatMap(({ file }) => ['-i', `${file}.mp4`, '-i', `${file}.wav`]), '-i', `${name}.srt`, '-i', path.join(OUT, 'cut', 'chapters.txt'),
  '-filter_complex', graph, '-map', `[${last}]`, '-map', '[sound]', '-map', `${cut.length * 2}:s`, '-map_metadata', String(cut.length * 2 + 1), '-map_chapters', String(cut.length * 2 + 1),
  '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '24' : '19', '-tune', 'film', ...COLOR, '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', `${name}.mp4`);
console.log(`${name}.mp4  ${stamp(at)}  ${await loudness(`${name}.mp4`)} LUFS`);
