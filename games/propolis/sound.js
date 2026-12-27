// The hum follows the colony: numbers, work, alarm, and whether there is a queen.
export function createSound() {
  let ac = null, master, hum, humF, roar, roarG, noiseG, oscs = [], muted = false;
  // no sound is worked out that nobody hears: muted, or in a hidden tab
  let rest = 0;
  const listen = () => { if (!ac) return; clearTimeout(rest); if (document.hidden || muted) rest = setTimeout(() => ac.suspend(), document.hidden ? 0 : 300); else ac.resume(); };
  document.addEventListener('visibilitychange', listen);
  function start() {
    if (ac) { if (ac.state !== 'running' && !muted) ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    humF = ac.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 520; humF.Q.value = 0.7; hum = ac.createGain(); hum.gain.value = 0; humF.connect(hum); hum.connect(master);
    for (let k = 0; k < 7; k++) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.detune.value = (k - 3) * 23 + 7 * Math.sin(k * 5); g.gain.value = 0.11; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.07 + 0.06 * k; lg.gain.value = 14; l.connect(lg); lg.connect(o.detune); l.start(); o.connect(g); g.connect(humF); o.start(); oscs.push(o); }
    const len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }
    const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300; f.Q.value = 0.6; noiseG = ac.createGain(); noiseG.gain.value = 0; n.connect(f); f.connect(noiseG); noiseG.connect(master); n.start(); listen();
  }
  function update(sim, m) {
    if (!ac || ac.state !== 'running') return; const t = ac.currentTime, s = sim.s, [pitch, loud] = { home: [1, 1], cliff: [0.78, 1.1], hollow: [1.5, 0.5] }[sim.land], crowd = Math.min(1, m.bees / 600) * loud, f = 172 + 40 * Math.min(1, m.warmth / 36) + 55 * s.alarm + (s.queen < 0 ? 34 : 0);
    oscs.forEach((o, k) => o.frequency.setTargetAtTime(pitch * f * (k % 3 === 2 ? 0.5 : 1), t, 0.8));
    hum.gain.setTargetAtTime(0.03 + 0.11 * crowd + 0.10 * s.alarm + (s.queen < 0 ? 0.03 : 0), t, 0.7); humF.frequency.setTargetAtTime(330 + 260 * crowd + 900 * s.alarm, t, 0.6); noiseG.gain.setTargetAtTime(0.02 + 0.05 * crowd + 0.12 * Math.min(1, s.rain), t, 1);
    if (s.wave > 40 && !muted) hiss(t, 0.7, 0.07 * Math.min(1, s.wave / 400), 2600, 0.5, 1100); // a thousand wings at once
  }
  const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  function tone(f, t, a, d, v, type = 'sine', to = f) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + a + d); env(g, t, a, d, v); o.connect(g); g.connect(master); o.start(t); o.stop(t + a + d + 0.05); }
  let white = null;
  function hiss(t, d, v, f, q = 1, to = f) { if (!white) { white = ac.createBuffer(1, 2 * ac.sampleRate, ac.sampleRate); const x = white.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } const n = ac.createBufferSource(); n.buffer = white; const F = ac.createBiquadFilter(), g = ac.createGain(); F.type = 'bandpass'; F.Q.value = q; F.frequency.setValueAtTime(f, t); F.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, d * 0.15, d * 0.8, v); n.connect(F); F.connect(g); g.connect(master); n.start(t, Math.random() * (2 - d), d); }
  function play(id) {
    if (!ac || muted) return; const t = ac.currentTime;
    if (id === 'cut') { hiss(t, 0.22, 0.16, 900, 1.2, 380); tone(150, t, 0.01, 0.12, 0.06, 'triangle', 90); }
    else if (id === 'jar') { tone(1870, t, 0.003, 0.5, 0.10); tone(2790, t, 0.003, 0.35, 0.05); tone(210, t, 0.003, 0.08, 0.16, 'triangle', 120); }
    else if (id === 'smoke') hiss(t, 0.8, 0.14, 700, 0.6, 300);
    else if (id === 'wood') { tone(190, t, 0.002, 0.09, 0.22, 'triangle', 110); hiss(t, 0.05, 0.08, 1400); }
    else if (id === 'buy') { tone(520, t, 0.004, 0.25, 0.08, 'triangle'); tone(780, t + 0.09, 0.004, 0.4, 0.08, 'triangle'); }
    else if (id === 'no') tone(130, t, 0.005, 0.12, 0.10, 'triangle', 95);
    // a new queen toots; the ones still in their cells answer lower
    else if (id === 'pipe') { tone(400, t, 0.05, 1.0, 0.05, 'sawtooth', 415); for (let k = 0; k < 5; k++) tone(405, t + 1.2 + k * 0.32, 0.03, 0.2, 0.045, 'sawtooth'); for (let k = 0; k < 7; k++) tone(330, t + 3.2 + k * 0.2, 0.02, 0.1, 0.02, 'sawtooth'); }
  }
  return { start, update, play, get muted() { return muted; }, mute(v) { muted = v; if (ac) master.gain.setTargetAtTime(v ? 0 : 0.5, ac.currentTime, 0.05); listen(); } };
}
