// Pen, stamp and water, all made of filtered noise. Silent until the first touch, and the audio device rests between sounds.
export function makeSound() {
  let ctx = null, out = null, noise = null, muted = false, lastScratch = 0, rest = 0;
  const sleep = () => { if (ctx?.state === 'running') ctx.suspend(); };
  const ready = (secs) => {
    if (!ctx || muted || document.hidden) return false;
    if (ctx.state === 'suspended') ctx.resume();
    clearTimeout(rest); rest = setTimeout(sleep, secs * 1000 + 1500);
    return true;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); });
  const wake = () => {
    if (ctx) return void ready(0);
    try { ctx = new AudioContext(); } catch { return; }
    out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = 0.55 * w + 4 * b; }
    ready(0);
  };
  const hiss = (type, freq, q, vol, attack, decay, sweep = freq) => {
    if (!ready(attack + decay)) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + attack + decay);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + attack + decay + 0.05);
  };
  const thump = (vol) => {
    if (!ready(0.3)) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
  };
  return {
    wake,
    tick: () => { wake(); hiss('highpass', 3500, 0.5, 0.05, 0.002, 0.03); },
    scratch(long = 0) { const now = performance.now(); if (now - lastScratch < 70) return; lastScratch = now; hiss('bandpass', 2600 + Math.random() * 1500, 1.6, 0.07, 0.015, long ? 0.4 : 0.09); if (long) setTimeout(() => hiss('bandpass', 3100, 1.6, 0.06, 0.02, 0.3), 300); },
    stamp(v = 1) { wake(); thump(0.9 * v); hiss('lowpass', 900, 0.7, 0.5 * v, 0.003, 0.09); },
    splash(v = 1) { hiss('bandpass', 420, 0.6, 0.35 * v, 0.12, 1.3, 1400); hiss('lowpass', 240, 0.6, 0.5 * v, 0.05, 0.9); },
    mute() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.5; if (muted) sleep(); return muted; },
  };
}
