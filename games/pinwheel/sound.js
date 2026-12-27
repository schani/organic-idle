// A very quiet instrument, silent until asked for. Each new cluster is a soft bell: the faster its ring
// turns, the higher it rings. Under it a drone follows the halo and the core.
const STEPS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const ROOT = { home: 98, ragged: 130.8, windward: 73.4, pair: 87.3 };

export function createSound() {
  let ctx = null, out, wet, on = false, drone, air, last = -1, next = 0, warm = 0;
  function build() {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -20; out.connect(lim).connect(ctx.destination);
    const n = ctx.sampleRate * 5, ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const u = i / n; y += ((Math.random() * 2 - 1) - y) * (0.6 - 0.5 * u); d[i] = y * (1 - u) ** 2.6; } }
    const room = ctx.createConvolver(); room.buffer = ir; wet = ctx.createGain(); wet.gain.value = 1; wet.connect(room).connect(out);
    drone = [1, 1.5, 2.005, 3.01].map((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i ? 'sine' : 'triangle'; g.gain.value = 0; o.connect(g).connect(wet); o.start(); return { o, g, m }; });
    const nb = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; air = { f: ctx.createBiquadFilter(), g: ctx.createGain() }; air.f.type = 'bandpass'; air.f.Q.value = 0.8; air.g.gain.value = 0; ns.connect(air.f).connect(air.g).connect(wet); ns.start();
  }
  function bell(f, gain, pan = 0, long = 3, at = 0) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.frequency.value = f; m.frequency.value = f * 2.76; mg.gain.setValueAtTime(f * 0.5, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.3); m.connect(mg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(1e-5, t + long); p.pan.value = Math.max(-1, Math.min(1, pan));
    o.connect(g).connect(p).connect(wet); o.start(t); m.start(t); o.stop(t + long); m.stop(t + long);
  }
  const pitch = (root, k) => { const n = Math.round((1 - k / 56) * 14); return root * 2 * 2 ** Math.floor(n / 5) * STEPS[n % 5]; };
  const near = (v, param, tau = 1.5) => param.setTargetAtTime(v, ctx.currentTime, tau);
  let rest = 0; // the instrument stops altogether while nobody listens
  const wake = () => { clearTimeout(rest); if (on && !document.hidden) ctx.resume(); else rest = setTimeout(() => ctx.suspend(), document.hidden ? 0 : 2000); };
  document.addEventListener('visibilitychange', () => { if (ctx) wake(); });
  return {
    get on() { return on; },
    toggle() { if (!ctx) build(); on = !on; wake(); near(on ? 0.5 : 0, out.gain, on ? 1.2 : 0.25); return on; },
    // The clusters born since the last call, thinned to a handful a second.
    frame(s, sim, view) {
      if (!on || s.t === last) return;
      const fused = !!s.fuse; last = s.t; const root = ROOT[s.world];
      warm += ((s.halo.T - 1) / 2 - warm) * 0.05;
      drone.forEach((d, i) => { near(root * d.m * (i === 1 && s.core.lit ? 1.335 : 1), d.o.frequency, 3); near([0.05, 0.022, 0.012, 0.004][i] * (0.6 + 0.8 * Math.max(0, warm)) * (s.core.lit ? 1.7 : 1), d.g.gain, 2.5); });
      near(240 + 500 * Math.max(0, warm) + 900 * s.wind.f, air.f.frequency, 2); near(0.004 + 0.012 * Math.max(0, warm) + 0.05 * Math.min(1, s.wind.f), air.g.gain, 2);
      const fresh = []; for (let q = s.burn.length - 1; q >= 0 && s.born[s.burn[q]] === s.t; q--) fresh.push(s.burn[q]);
      const n = Math.min(fresh.length, fused ? 5 : 3);
      for (let i = 0; i < n; i++) {
        if (!fused && ctx.currentTime < next) break;
        const c = fresh[Math.floor((i * fresh.length) / n)], at = view.cell(c); if (!at) continue;
        bell(pitch(root, sim.ringOf(c)), fused ? 0.05 : 0.018 + 0.03 * Math.min(1, s.y[c] * 4), (at[0] / innerWidth) * 1.6 - 0.8, fused ? 2.2 : 3.6, i / n); next = ctx.currentTime + 0.35;
      }
    },
    event(e, s) {
      if (!on) return; const r = ROOT[s.world];
      if (e.type === 'quasar') [1, 1.5, 2, 3].forEach((m, i) => bell(r * m, 0.09, 0, 9, i * 0.25));
      if (e.type === 'hypernova' || e.type === 'merger' || e.type === 'splash') bell(r / 2, 0.16, 0, 6);
      if (e.type === 'kilonova') { bell(r * 8, 0.03, 0.4, 5); bell(r * 12, 0.02, -0.4, 6, 0.15); }
      if (e.type === 'elder') bell(r * 5, 0.03, -0.2, 6);
    },
    pour() { if (on) bell(ROOT.home * (1 + Math.random() * 0.02) * 1.5, 0.012, 0, 1.4); },
  };
}
