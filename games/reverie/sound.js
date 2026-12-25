// Soft and optional: starts silent, M or the horn turns it on.
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
export function createSound() {
  let ctx = null, out, room, pad, last = 0, tick0 = 0;
  const api = { on: false };
  function build() {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0;
    const soft = ctx.createDynamicsCompressor(); out.connect(soft).connect(ctx.destination);
    const n = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += 0.25 * ((Math.random() * 2 - 1) * (1 - i / n) ** 3.2 - l); d[i] = l; } }
    room = ctx.createConvolver(); room.buffer = ir; const g = ctx.createGain(); g.gain.value = 0.9; room.connect(g).connect(out);
    pad = [110, 164.8, 220.5].map((f) => { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; l.frequency.value = 380; a.gain.value = 0; o.connect(l).connect(a).connect(room); o.start(); return a; });
  }
  function note(semi, vol, len, pan = 0, type = 'sine') {
    if (!api.on || !ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), a = ctx.createGain(), p = ctx.createStereoPanner(), f = 220 * 2 ** (semi / 12);
    o.type = type; o.frequency.value = f; p.pan.value = pan;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + 0.012); a.gain.exponentialRampToValueAtTime(1e-4, t + len);
    o.connect(a).connect(p); p.connect(room); p.connect(out); o.start(t); o.stop(t + len + 0.05);
  }
  api.toggle = () => { api.on = !api.on; if (api.on && !ctx) build(); if (ctx) { ctx.resume(); out.gain.setTargetAtTime(api.on ? 0.5 : 0, ctx.currentTime, 0.2); } };
  api.wake = () => { if (api.on && ctx) ctx.resume(); };
  api.touch = (x, y) => note(SCALE[Math.floor((1 - y) * 9)] + 12, 0.10, 1.6, x * 1.4 - 0.7);
  api.gift = () => [0, 7, 12, 19].forEach((n, i) => setTimeout(() => note(n, 0.09, 3, 0), i * 130));
  api.event = (e) => {
    if (e.type === 'dream' || e.type === 'blend') [12, 15, 22].forEach((n, i) => setTimeout(() => note(n, 0.06, 4, i * 0.4 - 0.4), i * 240));
    else if (e.type === 'wave' || e.type === 'storm') note(e.type === 'storm' ? -24 : -12, 0.14, 4.5, (e.x ?? 0.5) - 0.5);
    else if (e.type === 'lamp') note(7, 0.05, 3);
    else if (e.type === 'sleep') note(-17, 0.12, 6);
  };
  // now and then one of the cells firing is heard
  api.breathe = (s, mind) => {
    if (!api.on || !ctx) return;
    const t = performance.now();
    pad.forEach((a, i) => a.gain.setTargetAtTime((0.025 + 0.05 * s.deep + 0.03 * s.dream) * (i === 2 ? s.dream + 0.3 : 1), ctx.currentTime, 2));
    if (t - last < 170 || s.t === tick0 || !mind.n) return;
    last = t; tick0 = s.t;
    const i = mind.sp[Math.floor(Math.random() * mind.n)], y = mind.A.py[i], x = mind.A.px[i] / 1.6, low = mind.A.kind[i] > 1 ? -12 : 0;
    note(SCALE[Math.floor((1 - y) * 9.99)] + low + (s.dream > 0.5 ? 12 : 0), Math.min(0.05, 0.012 + mind.n * 0.0006), 1.4 + s.deep * 2, x * 1.6 - 0.8, low ? 'triangle' : 'sine');
  };
  return api;
}
