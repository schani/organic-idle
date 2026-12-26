// Wind, rain, surf, the mountain, wooden clappers and a far bell, all synthesised.
const KEY = 'vivarium:hanga:quiet';
export function createSound() {
  let ctx = null, out, wind, windTone, rain, deep, quiet = false;
  try { quiet = localStorage.getItem(KEY) === '1'; } catch { /* blocked */ }

  function start() {
    if (ctx || quiet) return;
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bed = (type, f, q) => {
      const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = buf; n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; n.connect(b).connect(g).connect(out); n.start(0, Math.random() * 3); return [g, b];
    };
    [wind, windTone] = bed('bandpass', 320, 0.9); [rain] = bed('highpass', 2600, 0.3); [deep] = bed('lowpass', 70, 0.7);
  }
  function hit(f, at, v, long, type = 'triangle') {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(1e-4, t + long);
    o.connect(g).connect(out); o.start(t); o.stop(t + long);
  }
  return {
    get quiet() { return quiet; },
    start,
    clack(n = 1) { if (ctx) for (let i = 0; i < n; i++) { hit(1180, i * 0.17, 0.16, 0.09); hit(2370, i * 0.17, 0.06, 0.05); } },
    bell() { if (ctx) [[98, 0.1, 9], [196.8, 0.06, 7], [271, 0.035, 5], [402, 0.02, 3]].forEach(([f, v, l]) => hit(f, 0, v, l, 'sine')); },
    mute() { quiet = !quiet; try { localStorage.setItem(KEY, quiet ? '1' : '0'); } catch { /* blocked */ } if (quiet) ctx?.suspend(); else { start(); ctx.resume(); } },
    frame(s, still) {
      if (!ctx || quiet) return;
      const t = ctx.currentTime, w = Math.min(1.4, Math.abs(s.wind) * 0.5 + s.gale), on = still ? 0 : 1;
      wind.gain.setTargetAtTime(on * (0.012 + 0.11 * w * w), t, 0.6); windTone.frequency.setTargetAtTime(260 + 420 * w, t, 0.8);
      const surf = s.world === 'iso' ? 0.012 + 0.009 * Math.sin(t * 0.55) : 0;
      rain.gain.setTargetAtTime(on * ((s.falling === 1 ? 0.035 : 0) + surf), t, 0.9); deep.gain.setTargetAtTime(on * (s.erupt > 0 ? 0.5 : 0), t, 1.5);
    },
    rest(hidden) { if (ctx && !quiet) hidden ? ctx.suspend() : ctx.resume(); },
  };
}
