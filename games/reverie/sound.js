// Off until asked for. The firing plays it: a wave is an arpeggio, a memory is a tune, heard as drawn and again when it returns.
import { SEGS, N, pointAt } from './sim.js';

const LAND = {
  home: { root: 220, scale: [0, 2, 3, 7, 9, 12, 14, 15, 19, 21], pad: [110, 164.8, 220.5], ring: 1.5, bend: 1 },
  octopus: { root: 146.8, scale: [0, 2, 4, 6, 9, 12, 14, 16, 18, 21], pad: [73.4, 110, 164.8], ring: 2.4, bend: 0.94 },
  bird: { root: 293.7, scale: [0, 2, 5, 7, 9, 12, 14, 17, 19, 21], pad: [146.8, 220, 293.7], ring: 0.9, bend: 1.06 },
};
const CALL = [[0, 1.5, 0.07], [5, 0.75, 0.11], [9, 1.3, 0.06], [12, 1.7, 0.05], [7, 0.8, 0.09], [2, 0.6, 0.13], [4, 1.05, 0.12]];   // step, glide, length of each syllable

export function instrument(ctx, out) {
  const room = ctx.createConvolver(), wet = ctx.createGain(), n = ctx.sampleRate * 3 | 0, ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += 0.25 * ((Math.random() * 2 - 1) * (1 - i / n) ** 3.2 - l); d[i] = l; } }
  room.buffer = ir; wet.gain.value = 0.8; room.connect(wet).connect(out);
  const pad = [0, 1, 2].map(() => { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = 'triangle'; l.frequency.value = 420; a.gain.value = 0; o.connect(l).connect(a).connect(room); o.start(); return { o, a }; });
  let land = LAND.home, mind = null, level = 0, lit = 0, voice = -1;
  const heads = new Map(), told = new Map();

  function note(t, f, vol, len, pan, { type = 'sine', bend = 1, over = 0 } = {}) {
    const o = ctx.createOscillator(), a = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f * bend, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + 0.009); a.gain.exponentialRampToValueAtTime(1e-4, t + len);
    o.connect(a).connect(p); p.connect(room); p.connect(out); o.start(t); o.stop(t + len + 0.05);
    if (over) note(t, f * 2.76, vol * over, len * 0.35, pan);
  }
  const tone = (y, up = 1) => land.root * up * 2 ** (land.scale[Math.max(0, Math.min(9, Math.floor((1 - y) * 9.99)))] / 12);
  const pan = (x) => x / 1.6 * 1.5 - 0.75;
  const api = {
    touch: (t, x, y) => note(t, tone(y, 2), 0.09, 1.6, x * 1.5 - 0.75, { over: 0.25 }),
    chord: (t, steps, vol, gap, len) => steps.forEach((s, q) => note(t + q * gap, land.root * 2 ** (s / 12), vol, len, q * 0.4 - 0.5)),
    // one tick of the mind
    hear(m, t) {
      const { s, A } = m;
      if (m !== mind) { mind = m; land = LAND[s.world]; level = lit = 0; voice = s.voice; heads.clear(); told.clear(); pad.forEach((p, q) => p.o.frequency.setTargetAtTime(land.pad[q], t, 0.5)); }
      pad.forEach((p, q) => p.a.gain.setTargetAtTime((0.018 + 0.045 * s.deep + 0.035 * s.dream) * (q === 2 ? s.dream + 0.25 : 1), t, 2));
      // the hand, and what it remembers of it
      for (const st of s.strokes) {
        const was = heads.get(st.av) ?? -1, now = st.k;
        if (now !== was) { heads.set(st.av, now); if (was < 0 || now % 4 === 0 || st.pts.length < 40) note(t, tone(st.y, st.own ? 2 : 1), st.own ? 0.11 : 0.025, 1.1, pan(st.x), { over: st.own ? 0.3 : 0 }); }
      }
      if (heads.size > 30) heads.clear();
      if (told.size > 30) told.clear();
      let tune = 0;
      for (const i of s.imps) {
        const p = i && i.play;
        if (!p || p.n < 2) { if (i) told.delete(i.id); continue; }
        if (told.get(i.id) === p.b) continue;
        told.set(i.id, p.b);
        const at = p.at[p.b] || pointAt(i.pts, (p.b + 0.5) / SEGS), asleep = s.dream > 0.4;
        note(t, tone(at[1], asleep ? 4 : 2), (i.own ? 0.12 : 0.035) * (asleep ? 0.7 : 1), asleep ? 2.6 : 1.5, pan(at[0]), { over: asleep ? 0 : 0.35 }); if (i.own) tune = 1;
      }
      if (s.world === 'bird' && s.voice !== voice) { voice = s.voice; if (voice >= 0) { const [step, glide, len] = CALL[voice], f = land.root * 4 * 2 ** (step / 12); note(t, f, 0.05, len * 2.2, voice / 4 - 0.75, { bend: glide }); note(t + len, f * 1.12, 0.03, len * 2, voice / 4 - 0.75, { bend: 1 / glide }); } }
      // a front: one note where it is, when it swells
      const rise = m.n - level; level += (m.n - level) * 0.3;
      if (m.n < 8 || rise < 4 || t - lit < 0.14 || tune) return;
      lit = t; let x = 0, y = 0;
      for (let q = 0; q < m.n; q++) { x += A.px[m.sp[q]]; y += A.py[m.sp[q]]; }
      note(t, tone(y / m.n, m.n > 60 ? 0.5 : 1), Math.min(0.07, 0.008 * Math.sqrt(m.n)), land.ring * (1 + s.deep), pan(x / m.n), { type: m.n > 60 ? 'triangle' : 'sine', bend: land.bend });
    },
    event(t, e) {
      if (e.type === 'recall' && e.own) api.chord(t + 0.35, [12, 19, 24], 0.04, 0.07, 2.6);
      else if (e.type === 'storm') note(t, land.root / 4, 0.12, 4.5, 0, { type: 'triangle' });
      else if (e.type === 'lamp') note(t, land.root * 3, 0.03, 2.4, 0.4);
      else if (e.type === 'sleep') note(t, land.root / 2, 0.08, 5, 0);
      else if (e.type === 'fell') note(t, land.root / 2, 0.07, 3, e.x - 0.5, { bend: 1.5, type: 'triangle' });
      else if (e.type === 'arrive') api.chord(t, [0, 7, 14, 21], 0.05, 0.22, 4);
    },
  };
  return api;
}

export function createSound() {
  let ctx = null, out, play = null, seen = -1;
  const api = { on: false };
  function build() {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0;
    const soft = ctx.createDynamicsCompressor(); out.connect(soft).connect(ctx.destination);
    play = instrument(ctx, out);
    document.addEventListener('visibilitychange', rest);
  }
  // it costs nothing while nobody can hear it
  function rest() { if (api.on && !document.hidden) ctx.resume(); else ctx.suspend(); }
  const now = () => ctx.currentTime + 0.02, live = () => api.on && ctx;
  api.toggle = () => { api.on = !api.on; if (api.on && !ctx) build(); if (!ctx) return; if (api.on) ctx.resume(); out.gain.setTargetAtTime(api.on ? 0.8 : 0, ctx.currentTime, 0.2); setTimeout(rest, 1200); };
  api.wake = () => { if (live()) ctx.resume(); };
  api.touch = (x, y) => { if (live()) play.touch(now(), x, y); };
  api.gift = () => { if (live()) play.chord(now(), [0, 7, 12, 19], 0.07, 0.13, 3); };
  api.event = (e) => { if (live()) play.event(now(), e); };
  api.breathe = (mind) => { if (live() && mind.s.t !== seen) { seen = mind.s.t; play.hear(mind, now()); } };
  return api;
}
