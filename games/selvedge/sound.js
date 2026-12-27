// Beater, plucked warp, shears, poured dye. Starts on the first touch.
export function createSound() {
  let ctx = null, out = null, noise = null, muted = false;
  try { muted = localStorage.getItem('selvedge:muted') === '1'; } catch { /* storage blocked */ }
  const rest = () => { if (ctx) (muted || document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); };
  const start = () => {
    if (ctx) return rest();
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5;
    const room = ctx.createConvolver(), n = ctx.sampleRate * 0.9, ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.4; }
    room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.16;
    out.connect(ctx.destination); out.connect(room).connect(wet).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    rest();
  };
  const hiss = (t, dur, f, q, g, type = 'bandpass') => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(1e-4, t + dur); s.connect(b).connect(a).connect(out); s.start(t, Math.random() * 0.5, dur); };
  const tone = (t, f0, f1, dur, g, type = 'sine') => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.004); a.gain.exponentialRampToValueAtTime(1e-4, t + dur); o.connect(a).connect(out); o.start(t); o.stop(t + dur + 0.02); };
  const play = (f) => (...a) => { if (ctx && !muted && ctx.state === 'running') f(ctx.currentTime, ...a); };
  addEventListener('pointerdown', start, { once: false, passive: true });
  document.addEventListener('visibilitychange', rest);
  return {
    beat: play((t, world) => {
      if (world === 'round') { for (let i = 0; i < 6; i++) hiss(t + i * 0.055, 0.012, 3400 + i * 130, 6, 0.05); tone(t, 210, 190, 0.05, 0.025); return; }
      if (world === 'ikat') { hiss(t, 0.10, 1500, 0.7, 0.05); tone(t + 0.02, 330, 210, 0.06, 0.09, 'triangle'); hiss(t + 0.02, 0.04, 1900, 1.4, 0.10); return; }
      tone(t, 118, 62, 0.13, 0.20); hiss(t, 0.05, 900, 0.8, 0.10); hiss(t + 0.012, 0.09, 260, 1, 0.12); }),
    pluck: play((t, x = 0.5) => { const f = 150 * 2 ** (Math.round(x * 14) / 7); tone(t, f, f * 0.995, 0.9, 0.13, 'triangle'); tone(t, f * 2.01, f * 2, 0.4, 0.04); hiss(t, 0.03, 3000, 1, 0.05); }),
    snip: play((t) => { for (const d of [0, 0.16, 0.34]) { hiss(t + d, 0.07, 5200, 2.5, 0.14); hiss(t + d + 0.06, 0.025, 2600, 5, 0.22); } }),
    pour: play((t) => { for (let i = 0; i < 9; i++) tone(t + i * 0.055 + Math.random() * 0.03, 260 + Math.random() * 240, 620 + Math.random() * 300, 0.07, 0.05); hiss(t, 0.5, 700, 0.7, 0.05); }),
    paper: play((t) => { hiss(t, 0.10, 2400, 0.6, 0.06); }),
    coin: play((t) => { tone(t, 2100, 2080, 0.35, 0.05); tone(t + 0.07, 2790, 2770, 0.45, 0.04); }),
    toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.5; try { localStorage.setItem('selvedge:muted', muted ? '1' : '0'); } catch { /* storage blocked */ } rest(); return muted; },
    get muted() { return muted; },
  };
}
