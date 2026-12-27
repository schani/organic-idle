// The pond's voices, all generated. The engine only needs a BaseAudioContext, so the same code runs offline in tests.
import { makeRng } from '../../shared/rng.js';

const TAU = 6.2831853;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const PULSE = 0.105;                 // seconds between the notes of one call; the throats beat to the same clock
const VOICES = 26;

// Evolved pitch is continuous; what sounds is the nearest step of tonight's scale, so any crowd is in tune.
const SCALES = [
  [1, 7 / 6, 4 / 3, 3 / 2, 7 / 4],   // new moon
  [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3],   // waxing
  [1, 9 / 8, 4 / 3, 3 / 2, 16 / 9],  // full
  [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5],   // waning
];
const ROOT = 73.4;                   // D2
// Harmony moves under the frogs: [bass degree, degrees that belong]. Voices lean to the nearest of these.
const CHORDS = [
  [[0, [0, 1, 3]], [4, [4, 1, 2]], [2, [2, 0, 4]], [3, [3, 0, 1]]],
  [[0, [0, 2, 3]], [4, [4, 0, 2]], [1, [1, 3, 4]], [3, [3, 1, 0]]],
  [[0, [0, 2, 3]], [4, [4, 1, 2]], [2, [2, 0, 4]], [3, [3, 1, 0]]],
  [[0, [0, 1, 3]], [1, [1, 3, 4]], [4, [4, 1, 2]], [2, [2, 0, 1]]],
];
const ORDER = [0, 1, 2, 0, 3, 1, 2, 3], BAR = 21;   // seconds to a chord
// slow: tape speed of the voices (pitch kept); echo: [seconds, level, cut-off] of the far wall
const ROOMS = {
  home: { secs: 3.4, damp: 3.2, open: 0.05, fall: 2.3, wet: 0.36, slow: 1, slaps: [0.018, 0.16], echo: null },
  tarn: { secs: 6.5, damp: 1.6, open: 0.045, fall: 0.95, wet: 0.46, slow: 0.62, slaps: [0.30, 0.95], echo: [1.15, 0.13, 1300] },
  cave: { secs: 6.0, damp: 1.1, open: 0.10, fall: 1.05, wet: 0.62, slow: 0.86, slaps: [0.012, 0.09], echo: [1.9, 0.34, 1700] },
};
const MOTIFS = [[0, 0, 0, 0, 0, 0], [0, 1, 0, 1, 0, 1], [0, 0, 2, 0, 0, 2], [1, 0, 1, 0, 1, 0], [0, 1, 2, 1, 0, 0], [0, 0, 0, 0, 0, 1], [0, 2, 1, 0, 2, 1]];

export const FAMILIES = ['peep', 'hum', 'knock', 'croak', 'pipe'];
export const familyOf = (timb) => Math.min(4, Math.floor(timb * 5));

export function makeEngine(ctx, { seed = 5 } = {}) {
  const sr = ctx.sampleRate, rng = makeRng(seed);
  let scale = SCALES[1], root = ROOT, mode = 1, chord = CHORDS[1][0], place_ = ROOMS.home;

  // ---- the room
  const out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), limit = ctx.createWaveShaper(), master = ctx.createGain();
  comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.25; comp.knee.value = 14;
  const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(x * 1.25) / 1.25; }
  limit.curve = curve; limit.oversample = '2x';
  out.connect(comp).connect(limit).connect(master).connect(ctx.destination);
  const room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain(), send = ctx.createGain();
  out.gain.value = 1; room.buffer = impulse(place_); wet.gain.value = place_.wet;
  dry.connect(out); send.connect(room).connect(wet).connect(out);

  function impulse({ secs, damp, open, fall, slaps }) {
    // A few slaps from the banks, then a long dark tail.
    const n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0, hp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, k = 0.55 * Math.exp(-t * damp) + open; lp += ((rng.next() * 2 - 1) - lp) * k; hp += (lp - hp) * 0.02;
        d[i] = (lp - hp) * (1 - Math.exp(-t * 60)) * Math.exp(-t * fall) * 0.5;
      }
      for (let e = 0; e < 9; e++) { const at = Math.floor(sr * (slaps[0] + (slaps[1] - slaps[0]) * rng.next())); d[at] += (rng.next() < 0.5 ? -1 : 1) * 0.35 * Math.exp(-at / sr * 1.4 / slaps[1]); }
    }
    let e = 0; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) e += v * v;
    const g = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; }
    return b;
  }
  function buffer(seconds, fill, channels = 1) {
    const n = Math.max(1, Math.floor(seconds * sr)), b = ctx.createBuffer(channels, n, sr);
    for (let c = 0; c < channels; c++) fill(b.getChannelData(c), n, c);
    return b;
  }

  // ---- tuning
  const steps = 5 * 5;
  const freqOf = (step) => root * 2 ** Math.floor(step / 5) * scale[((step % 5) + 5) % 5];
  function stepOf(pitch) {
    const f = Math.log2(2.0 * 2 ** (pitch * 1.28)); let best = 0, d = 9;       // 0..3 spans D3 to about 2.1 kHz
    for (let s = 0; s < steps; s++) { const e = Math.abs(Math.floor(s / 5) + Math.log2(scale[s % 5]) - f) + (chord[1].includes(s % 5) ? 0 : 0.17); if (e < d) { d = e; best = s; } }
    return best;
  }

  // ---- one note of each family, added into d from sample `at`
  const NOTE = {
    peep(d, at, f, b, a) {                                  // spring peeper: glass, a small rise
      const n = Math.min(d.length - at, sr * 0.34 | 0); let p = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * f * (1 + 0.035 * Math.min(1, t / 0.06)) / sr; const e = Math.min(1, t / 0.007) * Math.exp(-t * (13 - 4 * b)); d[at + i] += a * e * (Math.sin(p) + (0.10 + 0.12 * b) * Math.sin(p * 2) + 0.10 * Math.exp(-t * 40) * Math.sin(p * 2.76)); }
    },
    hum(d, at, f, b, a) {                                   // reed frog: a soft nasal ring
      const n = Math.min(d.length - at, sr * 0.26 | 0), part = []; let p = 0;
      for (let h = 1; h <= 7 && h * f < 6500; h++) part.push(Math.exp(-(((h * f - (700 + 700 * b)) / 900) ** 2)) * (h === 1 ? 1 : 0.8 / Math.sqrt(h)));
      for (let i = 0; i < n; i++) {
        const t = i / sr; p += TAU * f * (1 + 0.004 * Math.sin(t * 38)) / sr;
        const e = Math.min(1, t / 0.022) * Math.exp(-Math.max(0, t - 0.05) * 15); let v = 0;
        for (let h = 1; h <= part.length; h++) v += Math.sin(p * h) * part[h - 1];
        d[at + i] += a * 0.75 * e * (v + 0.5 * Math.sin(p));
      }
    },
    knock(d, at, f, b, a) {                                 // cricket frog: a marimba bar, a pebble on a pebble
      const n = Math.min(d.length - at, sr * 0.4 | 0), k = TAU * f / sr;
      for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / 0.002); d[at + i] += a * 1.05 * e * (Math.sin(k * i) * Math.exp(-t * (14 - 4 * b)) + 0.32 * Math.sin(k * i * 3.93) * Math.exp(-t * 38) + 0.14 * Math.sin(k * i * 9.2) * Math.exp(-t * 90)); }
    },
    croak(d, at, f, b, a) {                                 // bronk: pulses through a throat
      const n = Math.min(d.length - at, sr * 0.30 | 0); let p = 0, y1 = 0, y2 = 0; const fc = clamp(f * (2.6 + b), 260, 2600), w = TAU * fc / sr, r = 0.985, a1 = 2 * r * Math.cos(w), a2 = -r * r;
      for (let i = 0; i < n; i++) {
        const t = i / sr; p += TAU * f * (1 - 0.05 * t / 0.3) / sr;
        const e = Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.09) * 17), rasp = 0.62 + 0.38 * Math.cos(TAU * 31 * t) ** 2;
        const x = Math.sin(p + 1.5 * Math.exp(-t * 7) * Math.sin(p)) + 0.35 * Math.sin(p * 2 + 0.4);
        const y = x * 0.035 + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
        d[at + i] += a * e * rasp * (x * 0.62 + y * 0.42);
      }
    },
    pipe(d, at, f, b, a) {                                  // toad on a flute: breath, slow onset
      const n = Math.min(d.length - at, sr * 0.36 | 0); let p = 0, br = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * f * (1 - 0.018 * Math.exp(-t * 30) + 0.003 * Math.sin(t * 31)) / sr; br += ((rng.next() * 2 - 1) - br) * 0.35; const e = Math.sin(Math.min(1, t / 0.045) * 1.57) * Math.exp(-Math.max(0, t - 0.07) * 11); d[at + i] += a * 0.9 * e * (Math.sin(p) + 0.07 * Math.sin(p * 2) + (0.10 + 0.10 * b) * Math.sin(p * 3) + 0.05 * br); }
    },
  };
  // Rendered sounds and the single notes they are made of; what was not used for longest goes first.
  const cache = new Map(), single = new Map();
  function kept(map, most, key, render) {
    const b = map.get(key) ?? render(); map.delete(key); map.set(key, b);
    if (map.size > most) map.delete(map.keys().next().value);
    return b;
  }
  const noteOf = (fam, f, b) => kept(single, 80, `${fam}|${f}|${b}`, () => { const d = new Float32Array(sr * 0.4 | 0); NOTE[FAMILIES[fam]](d, 0, f, b, 1); return d; });
  // `turn` is where he is in his phrase: he repeats himself, then lifts the last note, then lets it fall.
  function callBuffer(step, fam, bright, notes, motif, turn) {
    const slow = place_.slow, key = `${mode}|${step}|${fam}|${bright}|${notes}|${motif}|${turn}`;
    const pulse = PULSE * slow;
    return kept(cache, 160, key, () => buffer(notes * pulse * 1.05 + 0.38, (d) => {
      for (let k = 0; k < notes; k++) {
        const last = k === notes - 1, bend = turn === 1 && last ? 1 : turn === 2 && k >= notes - 2 ? -1 : 0;
        const f = freqOf(step + (notes > 1 ? MOTIFS[motif][k % 6] : 0) + bend) / slow;
        // Equal loudness, roughly: the low ones need more, the piercing ones less.
        const even = 0.5 * Math.pow(500 / (f * slow), f * slow > 500 ? 0.46 : 0.24);
        const v = noteOf(fam, f, bright / 2), at = Math.floor(k * pulse * (turn === 2 && last ? 1.05 : 1) * sr), a = even * (k === 0 ? 0.85 : 1 - 0.06 * k);
        for (let i = 0, n = Math.min(v.length, d.length - at); i < n; i++) d[at + i] += a * v[i];
      }
    }));
  }

  // ---- playing
  let live = [];                                             // { end, level, node }
  function play(buf, when, { gain = 1, pan = 0, cut = 12000, space = 0.4, rate = 1, capped = true } = {}) {
    if (capped) {
      live = live.filter((v) => v.end > when);
      if (live.length >= VOICES) { let q = 0; live.forEach((v, i) => { if (v.level < live[q].level) q = i; }); if (live[q].level >= gain) return false; const v = live[q]; v.g.gain.setTargetAtTime(0, when, 0.015); v.node.stop(when + 0.08); live.splice(q, 1); }
    }
    const node = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), s = ctx.createGain();
    node.buffer = buf; node.playbackRate.value = rate; g.gain.value = gain; lp.type = 'lowpass'; lp.frequency.value = Math.min(cut, sr * 0.45); lp.Q.value = 0.3; p.pan.value = clamp(pan, -1, 1); s.gain.value = space;
    node.connect(lp).connect(g).connect(p); p.connect(dry); p.connect(s).connect(send);
    node.start(when);
    if (capped) live.push({ end: when + buf.duration / rate, level: gain, node, g });
    return true;
  }
  const place = (x, z, ear) => { const dx = x - ear.x, dz = z + 1.5, d = Math.hypot(dx, dz); return { d, pan: 0.95 * dx / (2 + Math.abs(dx) + 0.2 * dz), near: 1 / (1 + (d / 5.2) ** 2) }; };

  // c: { pitch, notes, shape, timb, loud, x, z, clar, hue, uid, turn }, ear: { x } in metres, crowd: how many sing
  function call(c, when, ear, crowd = 10, boost = 1) {
    const { d, pan, near } = place(c.x, c.z, ear), blur = clamp((0.75 - c.clar) * 1.6), slow = place_.slow;
    const g = 1.0 * (0.25 + 0.75 * c.loud) * (0.05 + near) * (1 - 0.45 * blur) * boost / Math.sqrt(1 + crowd / 7);
    // A choir spreads over the chord; in a crowd everyone says less.
    const part = c.uid === undefined ? 0 : (c.uid % 3 - 1) * 0.17, most = crowd < 9 ? 6 : crowd < 16 ? 4 : 3;
    const buf = callBuffer(stepOf(clamp(c.pitch + part, 0, 3)), familyOf(c.shape ?? c.timb), Math.floor((c.timb * 5 % 1) * 3), clamp(Math.round(c.notes), 1, most), Math.floor(c.hue * 6.99), c.turn ?? 0);
    const cut = 8200 / (1 + d * 0.16) * (1 - 0.65 * blur) + 500, space = 0.22 + 0.055 * d, e = place_.echo;
    if (e && g > 0.05) play(buf, when + e[0], { gain: g * e[1], pan: -0.4 * pan, cut: e[2], space: 1.6, rate: slow, capped: false });
    return play(buf, when, { gain: g, pan, cut, space, rate: slow });
  }

  // ---- beds: air, crickets, rain
  const noise = buffer(5.3, (d, n) => { for (let i = 0; i < n; i++) d[i] = rng.next() * 2 - 1; for (let i = 0; i < 2000; i++) d[i] = d[i] * i / 2000 + d[n - 2000 + i] * (1 - i / 2000); }, 2);
  const chirps = buffer(6, (d, n, c) => {
    for (let v = 0; v < 4; v++) {
      const f = [4180, 4420, 3960, 4650][v] * (c ? 1.003 : 1), every = 6 / [9, 7, 11, 8][v], a = [0.5, 0.35, 0.3, 0.22][v] * (c === v % 2 ? 1 : 0.35);
      for (let k = 0; k * every < 5.7; k++) for (let j = 0; j < 3; j++) { const at = Math.floor((k * every + v * 0.13 + j * 0.034) * sr), m = Math.floor(0.024 * sr); for (let i = 0; i < m && at + i < n; i++) d[at + i] += a * Math.sin(Math.PI * i / m) ** 2 * Math.sin(TAU * f * i / sr); }
    }
  }, 2);
  function bed(buf, filters, to = out) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; let n = s; const fs = filters.map(([type, f, q]) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n = n.connect(b); return b; }); n.connect(g).connect(to); s.start(); return { s, g: g.gain, fs }; }
  const air = bed(noise, [['lowpass', 420, 0.2], ['highpass', 90, 0.2]]), leaves = bed(noise, [['bandpass', 2300, 0.4]]), rain = bed(noise, [['highpass', 480, 0.2], ['lowpass', 2900, 0.1]]), bugs = bed(chirps, [['bandpass', 4300, 0.6]]);

  // ---- the ground under the chorus: three soft tones on the chord, and a shimmer for the northern lights
  const pad = [0, 1, 2].map((i) => { const g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 420; p.pan.value = [0, -0.45, 0.45][i]; const o = [-1, 1].map((k) => { const q = ctx.createOscillator(), a = ctx.createGain(); q.type = k < 0 ? 'sine' : 'triangle'; q.detune.value = k * 2.2; a.gain.value = k < 0 ? 0.62 : 0.38; q.connect(a).connect(lp); q.start(); return q; }); lp.connect(g).connect(p); p.connect(dry); p.connect(send); return { g: g.gain, o }; });
  const glass = [0, 1, 2, 3].map((i) => { const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = 0; p.pan.value = -0.75 + 0.5 * i; o.connect(g).connect(p).connect(send); o.start(); return { o, g: g.gain }; });
  let still = -9;
  function voicePad(when, ease = 0.9) {
    const [bass, set] = chord, b = freqOf(bass), low = b > 98 ? b / 2 : b, near = (deg, lo) => { let f = root * scale[deg]; while (f < lo) f *= 2; return f; };
    [low, near(set[1], 128), near(set[2], 176)].forEach((f, i) => pad[i].o.forEach((o) => o.frequency.setTargetAtTime(f, when, ease)));
    glass.forEach((v, i) => v.o.frequency.setTargetAtTime(near(set[i % 3], 1250 + 420 * i), when, ease));
  }
  voicePad(0, 0.01);

  // ---- small sounds
  const plop = buffer(0.5, (d, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 260 + 520 * Math.exp(-(((t - 0.10) / 0.05) ** 2)) + 300 * t; p += TAU * f / sr; d[i] = Math.sin(p) * Math.min(1, t / 0.004) * Math.exp(-t * 14) * 0.7 + (rng.next() * 2 - 1) * Math.exp(-t * 260) * 0.35; } });
  const splash = buffer(0.9, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l += ((rng.next() * 2 - 1) - l) * (0.12 + 0.5 * Math.exp(-t * 9)); d[i] = l * Math.min(1, t / 0.006) * Math.exp(-t * 7); } });
  const flutter = buffer(0.8, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l += ((rng.next() * 2 - 1) - l) * 0.22; d[i] = l * Math.sin(Math.PI * t / 0.8) ** 2 * Math.max(0, Math.sin(TAU * 13 * t)) ** 3 + 0.10 * Math.sin(TAU * (5200 - 2600 * ((t * 9) % 1)) * t) * Math.max(0, 1 - ((t * 9) % 1) * 7) * Math.sin(Math.PI * t / 0.8) ** 2; } });
  const squawk = buffer(0.55, (d, n) => { let p = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * (190 - 70 * t) * (1 + 0.05 * (rng.next() - 0.5)) / sr; const x = ((p / TAU) % 1) * 2 - 1, y = x * 0.05 + 1.93 * y1 - 0.952 * y2; y2 = y1; y1 = y; d[i] = Math.tanh(y * 0.6) * Math.min(1, t / 0.02) * Math.exp(-Math.max(0, t - 0.16) * 9) * (0.7 + 0.3 * Math.sin(TAU * 44 * t)); } });
  const tone = (step, secs, fam, a = 0.4) => kept(cache, 160, `t|${mode}|${step}|${secs}|${fam}`, () => buffer(secs, (d) => NOTE[fam](d, 0, freqOf(step), 0.5, a)));
  const hoot = () => { const f = freqOf(stepOf(1.0)); return buffer(2.1, (d, n) => { for (const [at, len] of [[0, 0.22], [0.42, 0.16], [0.66, 0.16], [0.98, 0.7]]) { let p = 0; const m = len * sr * 1.5 | 0; for (let i = 0; i < m && (at * sr | 0) + i < n; i++) { const t = i / sr, u = t / (len * 1.5); p += TAU * f * (0.985 + 0.02 * Math.sin(Math.PI * u)) / sr; d[(at * sr | 0) + i] += 0.5 * Math.sin(Math.PI * Math.pow(u, 0.6)) ** 2 * (Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.05 * (rng.next() - 0.5)); } } }); };

  const api = {
    out, master, get voices() { return live.length; }, stepOf, freqOf, call, play,
    // The scale turns with the moon's quarter, the key with the season.
    tune(quarter, year = 0, when = ctx.currentTime) {
      const m = ((quarter % 4) + 4) % 4, r = ROOT * [1, 9 / 8, 8 / 9, 3 / 4][Math.floor(year * 4) % 4];
      if (m === mode && r === root) return; mode = m; scale = SCALES[m]; root = r; chord = CHORDS[m][0]; cache.clear(); single.clear(); voicePad(when);
    },
    harmony(bar, when) { const c = CHORDS[mode][ORDER[bar % ORDER.length]]; if (c === chord) return; chord = c; voicePad(when); },
    room(world, when = ctx.currentTime) { const q = ROOMS[world] ?? ROOMS.home; if (q === place_) return; place_ = q; cache.clear(); single.clear(); room.buffer = impulse(q); wet.gain.setTargetAtTime(q.wet, when, 0.2); },
    // Everything holds its breath.
    hush(when) { still = when + 4.5; for (const v of pad) v.g.setTargetAtTime(0.0004, when, 0.10); bugs.g.setTargetAtTime(0.002, when, 0.12); },
    // bloom: how well the chorus holds together; glow: northern lights
    ambience({ dark, wind, raining, tempo, bloom = 0, glow = 0, inside = false, crickets = 1 }, when = ctx.currentTime, ease = 1.5) {
      if (when > still) pad.forEach((v, i) => v.g.setTargetAtTime((0.0045 + 0.024 * bloom) * [1.15, 0.7, 0.55][i] * (0.75 + 0.5 * rng.next()), when, 2.6));
      glass.forEach((v) => v.g.setTargetAtTime(0.011 * glow * rng.next() ** 1.5, when, 0.9));
      air.g.setTargetAtTime((0.034 + 0.05 * wind) * (inside ? 0.7 : 1), when, ease); air.fs[0].frequency.setTargetAtTime(260 + 500 * wind, when, ease);
      leaves.g.setTargetAtTime((0.0015 + 0.013 * wind * wind) * (inside ? 0 : 1), when, ease); rain.g.setTargetAtTime(0.055 * raining * (inside ? 0.12 : 1), when, ease);
      if (when > still) bugs.g.setTargetAtTime(0.020 * crickets * dark * (1 - 0.8 * raining), when, ease); bugs.s.playbackRate.setTargetAtTime(clamp(0.94 + (tempo - 1) * 0.5, 0.8, 1.15), when, ease);
    },
    drip(when) { const s = 15 + rng.int(9); play(tone(s, 0.4, 'knock', 0.28), when, { gain: 0.05 + 0.07 * rng.next(), pan: rng.next() * 1.6 - 0.8, cut: 5000, space: 0.9, capped: false }); },
    bird(when) { const s = 19 + rng.int(4), k = 2 + rng.int(3), pan = rng.next() * 1.6 - 0.8; for (let i = 0; i < k; i++) play(tone(s + [0, 1, -1, 2][rng.int(4)], 0.36, 'pipe', 0.3), when + i * 0.13, { gain: 0.05, pan, cut: 4200, space: 1.3, capped: false }); },
    pebble(x, z, when, ear, k = 1) { const p = place(x, z, ear); play(plop, when, { gain: 0.42 * k * (0.35 + p.near), pan: p.pan, space: 0.5, rate: 0.9 + 0.25 * rng.next(), capped: false }); },
    splash(x, z, when, ear, k = 1) { const p = place(x, z, ear); play(splash, when, { gain: 0.5 * k * (0.3 + p.near), pan: p.pan, cut: 5000, space: 0.5, rate: 0.9 + 0.3 * rng.next(), capped: false }); },
    knock(x, z, when, ear) { const p = place(x, z, ear), s = 10 + rng.int(2) * 3; for (const [dt, g] of [[0, 1], [0.16, 0.38]]) play(tone(s, 0.42, 'knock', 0.5), when + dt, { gain: 0.6 * g * (0.4 + p.near), pan: p.pan, cut: 3200, space: 0.8, capped: false }); },
    cricket(x, z, when, ear, tempo = 1) { const p = place(x, z, ear); for (let i = 0; i < 3; i++) play(tone(24, 0.3, 'peep', 0.4), when + i * 0.045 / tempo, { gain: 0.055 * (0.5 + p.near), pan: p.pan, cut: 9000, space: 0.3, rate: 1.5, capped: false }); },
    bat(x, z, when, ear, hit) { const p = place(x, z, ear); play(flutter, when, { gain: 0.15, pan: p.pan, cut: 7000, space: 0.3, capped: false }); if (hit) api.splash(x, z, when + 0.62, ear, 0.7); },
    owl(x, when, ear) { play(hoot(), when, { gain: 0.32, pan: clamp((x - ear.x) / 11, -0.8, 0.8), cut: 1800, space: 1.2, capped: false }); },
    heron(x, when, ear) { play(squawk, when, { gain: 0.16, pan: clamp((x - ear.x) / 11, -0.8, 0.8), cut: 1900, space: 1.1, capped: false }); },
    // A whistled phrase: where it was heard, how high, how fast.
    whistle(pitch, tempo, when) {
      const s = stepOf(pitch), beat = 0.30 / tempo;
      [0, 2, 1].forEach((o, i) => { const f0 = freqOf(s + o + (s > 18 ? -2 : 0)); let p = 0; play(buffer(beat * 1.25, (d, n) => { for (let j = 0; j < n; j++) { const t = j / sr, u = j / n; p += TAU * f0 * (1 + 0.006 * Math.sin(t * 34) - 0.05 * Math.exp(-t * 28)) / sr; d[j] = 0.45 * Math.sin(Math.PI * Math.pow(u, 0.55)) * (Math.sin(p) + 0.04 * Math.sin(p * 2) + 0.05 * (rng.next() - 0.5)); } }), when + i * beat, { gain: 0.30, cut: 5200, space: 0.6, capped: false }); });
    },
    chime(when, up = 4, gain = 0.13) { for (let i = 0; i < up; i++) play(tone(stepOf(1.1 + i * 0.42), 0.4, 'peep', 0.4), when + i * 0.11, { gain, pan: (i - 1.5) * 0.25, space: 1.1, capped: false }); },
    // Wings by the hundred, coming home.
    wings(when) { for (let i = 0; i < 26; i++) play(flutter, when + 5 * rng.next(), { gain: 0.03 + 0.05 * rng.next(), pan: rng.next() * 1.6 - 0.8, cut: 3000 + 2500 * rng.next(), space: 0.9, rate: 0.8 + 0.6 * rng.next(), capped: false }); },
    // A leaf of the songbook. notes: [{ t, pitch, who, x }], timbres by who, in the scale of its own quarter.
    leaf(notes, timbs, hues, when, quarter) { const was = [mode, scale, root, chord]; mode = quarter; scale = SCALES[quarter]; for (const n of notes) { chord = CHORDS[mode][ORDER[Math.floor(n.t / 5) % 4]]; call({ pitch: n.pitch, notes: 1, shape: timbs[n.who] ?? 0.1, timb: 0.1, loud: 0.8, x: 3 + 12 * n.x, z: 3, clar: 1, hue: hues[n.who] ?? 0 }, when + n.t, { x: 9 }, 2, n.who > 2 ? 0.5 : 1); } [mode, scale, root, chord] = was; },
  };
  return api;
}

// Turns what the pond does into what is played. Knows nothing of the browser, so tests can drive it.
export function makeFollower(eng, ear) {
  let next = 0, dripAt = 0, birdAt = 0, knocks = 0, chirp = 0, duck = 0, bar = 0, barAt = 0, front = -1; const turns = new Map(), heard = [0, 0, 0, 0, 0], level = [1, 1, 1, 1, 1];
  // Orchestration: every chord another family steps forward and the rest draw back; every fourth is for all.
  const lead = () => { const all = [0, 1, 2, 3, 4].filter((i) => heard[i] > 2); for (let i = 0; i < 5; i++) heard[i] *= 0.3; front = bar % 4 === 3 || all.length < 2 ? -1 : all[bar % all.length]; };
  const seat = (uid, t) => { const v = Math.sin(uid * 91.7 + Math.floor(t / 24) * 13.1) * 43758.5; return v - Math.floor(v); };
  return {
    // calls: what sang since the last step, `wait` seconds from now; focus: { i, links } of a tapped frog
    step(sim, calls, focus, t, speed = 1) {
      const { s, env, f } = sim, cave = s.world === 'cave';
      if (t > next) {
        next = t + 0.5; eng.room(s.world, t); eng.tune((env.moon * 4 + 0.5 | 0) % 4, env.year, t);
        if (t > barAt) { barAt = t + BAR; eng.harmony(bar, t); lead(); bar++; }
        for (let i = 0; i < 5; i++) level[i] += ((front < 0 ? 1 : front === i ? 1.45 : 0.34) - level[i]) * 0.16;
        eng.ambience({ dark: env.dark, wind: env.wind, raining: s.raining, tempo: env.tempo, glow: s.glow, inside: cave, crickets: s.world === 'home' ? clamp((env.temp - 9) / 7) : 0, bloom: clamp((s.acc - 0.2) * 1.8) * clamp(s.callers / 9) }, t);
        if (turns.size > 400) turns.clear();
      }
      if (!speed) return;
      duck += ((focus ? 1 : 0) - duck) * 0.05;
      const near = focus && new Set([focus.i, ...(focus.links ?? []).map((l) => l.i)]);
      for (const c of calls) {
        // Sped up, fewer frogs are heard, each keeping its own beat.
        if (speed > 1 && c.i !== focus?.i && seat(f.uid[c.i], s.tick / 4) > 1.25 / speed) continue;
        const k = s.kinds[c.sp], uid = f.uid[c.i], n = (turns.get(uid) ?? 0) + 1; turns.set(uid, n);
        const fam = familyOf(k?.shape ?? 0); heard[fam]++;
        eng.call({ ...c, uid, notes: front < 0 || front === fam ? c.notes : Math.min(c.notes, 2), turn: [0, 0, 1, 0, 0, 2][n % 6], shape: k?.shape ?? 0, hue: k?.hue ?? 0 }, t + c.wait + 0.012, ear, s.callers, near ? (near.has(c.i) ? 1 + 0.8 * duck : 1 - 0.7 * duck) : level[fam]);
      }
      if ((s.raining || cave) && t > dripAt) { dripAt = t + (cave ? 0.8 + 3.5 * Math.random() : 0.12 + 0.4 * Math.random()); if (s.world !== 'tarn') eng.drip(t); }
      if (env.dark < 0.35 && !s.raining && !cave && t > birdAt) { birdAt = t + 1.5 + 5 * Math.random(); eng.bird(t); }
      if (s.bamboo && s.bamboo.knock > knocks) eng.knock(s.bamboo.x, s.bamboo.y, t, ear);
      knocks = s.bamboo?.knock ?? 0;
      if (s.crickets && s.crickets.last > chirp && speed < 4) eng.cricket(s.crickets.x, s.crickets.y, t, ear, env.tempo);
      chirp = s.crickets?.last ?? 0;
    },
    events(ev, t, W, D) {
      for (const e of ev) {
        const x = e.x * W, z = e.y * D;
        if (e.type === 'bat') { eng.bat(x, z, t + 0.35, ear, e.hit); eng.hush(t + 0.1); }
        if (e.type === 'hush') eng.hush(t);
        if (e.type === 'owl') eng.owl(x, t, ear);
        if (e.type === 'heron') eng.heron(x, t + 0.4, ear);
        if (e.type === 'taken') eng.splash(x, z, t, ear);
        if (e.type === 'song') eng.chime(t, 3, 0.05);
        if (e.type === 'roost') eng.wings(t);
      }
    },
  };
}

// The live side: starts on the first touch, follows the pond.
export function createAudio() {
  let ctx = null, eng = null, follow = null, muted = false;
  try { muted = localStorage.getItem('nocturne:mute') === '1'; } catch { /* private window */ }
  // Unheard, it fades and then stops.
  const quiet = () => muted || document.hidden;
  const level = () => {
    if (!eng) return;
    eng.master.gain.setTargetAtTime(quiet() ? 0 : 1, ctx.currentTime, 0.08);
    if (quiet()) setTimeout(() => quiet() && ctx.suspend(), 600); else ctx.resume();
  };
  addEventListener('visibilitychange', level);
  const ear = { x: 9 };
  return {
    get muted() { return muted; }, get on() { return !!eng; }, get engine() { return muted ? null : eng; }, get context() { return ctx; }, ear,
    start() {
      if (ctx) { if (ctx.state === 'suspended' && !quiet()) ctx.resume(); return; }
      try { ctx = new AudioContext({ latencyHint: 'interactive' }); eng = makeEngine(ctx); follow = makeFollower(eng, ear); eng.master.gain.value = 0; level(); } catch (e) { console.warn('no sound', e); ctx = null; }
    },
    mute(v = !muted) { muted = v; level(); try { localStorage.setItem('nocturne:mute', v ? '1' : '0'); } catch { /* private window */ } },
    // calls: what view.frame() returned
    frame(h, calls, focus, camX) { if (!eng || muted || ctx.state !== 'running') return; ear.x = camX; follow.step(h.sim, calls, focus, ctx.currentTime, h.speed && Math.max(1, h.speed)); },
    events(ev, h, W, D) { if (eng && !muted && h.speed < 5) follow.events(ev, ctx.currentTime, W, D); },
    at: () => (ctx ? ctx.currentTime : 0),
  };
}
