// Wind, and the bells of whatever caravan is near. Starts with the first touch.
export function makeSound(h, view) {
  let ctx, out, low, high, lowG, highG, on = true, next = 3, set = 0, idle = 0;
  function start() {
    if (ctx) return void ctx.resume(); ctx = new (window.AudioContext ?? window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const n = ctx.sampleRate * 7, buf = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let b = 0; for (let i = 0; i < n; i++) { b = 0.985 * b + 0.17 * (Math.random() * 2 - 1); d[i] = b * 0.5; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopEnd = (n - 4000) / ctx.sampleRate; src.start();
    const band = (f, q) => { const a = ctx.createBiquadFilter(), g = ctx.createGain(); a.type = 'bandpass'; a.frequency.value = f; a.Q.value = q; g.gain.value = 0; src.connect(a).connect(g).connect(out); return [a, g]; };
    [low, lowG] = band(170, 0.6); [high, highG] = band(640, 2.4);
  }
  function bell(pan, vol) { // a small cast bell, never quite in tune
    const t = ctx.currentTime, f = 620 * Math.pow(2, Math.floor(Math.random() * 5) / 7) * (0.985 + 0.03 * Math.random()), p = ctx.createStereoPanner(), g = ctx.createGain(); p.pan.value = pan; g.gain.value = vol; g.connect(p).connect(out);
    for (const [k, a, d] of [[1, 0.5, 0.9], [2.41, 0.3, 0.5], [3.9, 0.16, 0.25], [0.51, 0.25, 0.7]]) { const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f * k; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(e).connect(g); o.start(t); o.stop(t + d); } setTimeout(() => { g.disconnect(); p.disconnect(); }, 1500);
  }
  addEventListener('pointerdown', start, { once: true }); addEventListener('keydown', start, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); });
  return {
    get on() { return on; }, toggle() { on = !on; },
    frame(dt) {
      if (!ctx) return; const t = ctx.currentTime, w = view.U.uWind.value.w, now = performance.now() / 1000, gust = 0.6 + 0.25 * Math.sin(now * 0.31) + 0.15 * Math.sin(now * 0.83 + 1), up = Math.min(1, view.eye.dist / 160), storm = view.light.storm ?? 0, live = on && h.speed > 0 && !document.hidden;
      idle = live ? 0 : idle + dt; if (idle > 3) { if (ctx.state === 'running') ctx.suspend(); return; } if (live && ctx.state === 'suspended') ctx.resume();
      if ((next -= dt, set -= dt) > 0 && next > 0) return; set = 0.1;
      out.gain.setTargetAtTime(live ? 0.5 : 0, t, 0.5); lowG.gain.setTargetAtTime(0.35 + 0.35 * w * gust + 0.9 * storm, t, 0.6); highG.gain.setTargetAtTime((0.05 + 0.16 * gust * w) * (1 - 0.5 * up) + 0.4 * storm, t, 0.6); high.frequency.setTargetAtTime(420 + 420 * gust * w, t, 0.8); low.frequency.setTargetAtTime(130 + 70 * w, t, 1);
      if (next < 0) { next = 0.35 + 0.5 * Math.random(); if (!live || view.eye.dist > 60) return; let best = 1e9, x = 0; for (const c of h.sim.state.caravans) { if (c.rest || c.digging) continue; const q = view.things.strings.get(c.id); if (!q) continue; const p = view.rig.project(q.x, view.land.height(q.x, q.z), q.z); if (p.d < best) { best = p.d; x = p.x * 2 - 1; } } if (best < 40) bell(Math.max(-0.9, Math.min(0.9, x)), 0.05 / (1 + best * 0.14)); }
    },
  };
}
