// Quiet, generated, and silent until asked for.
const SCALE = { home: [110, 130.8, 146.8, 164.8, 196, 220, 261.6], leaf: [196, 220, 246.9, 293.7, 329.6, 392, 440], gill: [87.3, 98, 130.8, 146.8, 174.6, 196, 261.6] };

export function createSound() {
  let ac = null, on = false, out, hush, body, tone, bass, beatAt = 0, clickAt = 0, last = {};
  function begin() {
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .985 + (Math.random() * 2 - 1) * .13; d[i] = b; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; hush = ac.createGain(); hush.gain.value = 0; body = ac.createBiquadFilter(); body.type = 'bandpass'; body.frequency.value = 300; body.Q.value = .5; src.connect(body).connect(hush).connect(out); src.start();
    tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 240; bass = ac.createGain(); bass.gain.value = .05; tone.connect(bass).connect(out);
    bass.voices = [1, 1.498, 2.004].map((k, i) => { const o = ac.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.k = k; o.frequency.value = 55 * k; o.connect(tone); o.start(); return o; });
  }
  function pluck(f, v = .05, long = 1.4, type = 'sine') {
    const t = ac.currentTime + .02, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f * 1.01, t); o.frequency.exponentialRampToValueAtTime(f, t + .08);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(1e-4, t + long); o.connect(g).connect(out); o.start(t); o.stop(t + long + .05);
  }
  const ease = (p, v, s = 1.5) => p.setTargetAtTime(v, ac.currentTime, s);
  // Asleep while muted, once the sound has died away, and while nobody is there.
  let fading = 0;
  function rest() { if (!ac) return; clearTimeout(fading); if (document.hidden) ac.suspend(); else if (on) ac.resume(); else fading = setTimeout(() => ac.suspend(), 2500); }
  document.addEventListener('visibilitychange', rest);
  return {
    get on() { return on; },
    toggle() { if (!ac) begin(); on = !on; ease(out.gain, on ? .8 : 0, .4); rest(); return on; },
    frame(sim, now, speed) {
      if (!on) return; const S = sim.state, host = sim.world.host;
      if (last.host !== host) { last.host = host; for (const o of bass.voices) o.frequency.setTargetAtTime(SCALE[host][0] / 2 * o.k, ac.currentTime, 2); }
      if (now - (last.at ?? 0) > .5) {
        last.at = now; let a = 0; for (let i = 0; i < S.alarm.length; i += 7) a += S.alarm[i]; last.alarm = a / (S.alarm.length / 7);
        const water = host === 'gill'; ease(hush.gain, speed ? (water ? .05 + .22 * S.tide : host === 'leaf' ? .05 : .035) : .01); ease(body.frequency, water ? 260 + 420 * S.tide : host === 'leaf' ? 900 : 210); ease(tone.frequency, 200 + 900 * Math.min(1, last.alarm * 1.6)); ease(bass.gain, speed ? .045 + .05 * Math.min(1, last.alarm) : .02);
      }
      if (host !== 'leaf' && now * 4.1 % 6.283 > 1.2 && now * 4.1 % 6.283 < 1.7 && now - beatAt > .6 && speed) { beatAt = now; pluck(host === 'gill' ? 58 : 48, .09, .34); } // with the pulse you see
      if (host === 'leaf' && now > clickAt) { clickAt = now + 2 + Math.random() * 9; pluck(1500 + Math.random() * 900, .012, .05, 'square'); } // water columns snapping
    },
    events(list, sim) {
      if (!on) return; const K = SCALE[sim.world.host]; let n = 0;
      for (const e of list) {
        if (n > 2) return;
        if (e.type === 'plate') { [0, 2, 4, 6].forEach((k, i) => setTimeout(() => pluck(K[k] * 2, .04, 2.4), i * 190)); n++; }
        else if (e.type === 'arrival' || e.type === 'swap') { pluck(K[e.kind * 2] * 1.5, .022, 1.1, 'triangle'); n++; }
        else if (e.type === 'burst') { pluck(70, .12, .5); pluck(K[1] * 1.06, .03, 1.6, 'triangle'); n++; }
        else if (e.type === 'recognised' || e.type === 'bare') { pluck(K[4] * 2, .025, 1.6); n++; }
        else if (e.type === 'sacrifice') { pluck(K[0] * .75, .05, .7); n++; }
        else if (e.type === 'storm' || e.type === 'warned' || e.type === 'fever') { pluck(K[0], .05, 3, 'triangle'); pluck(K[0] * 1.06, .035, 3, 'triangle'); n++; }
      }
    },
  };
}
