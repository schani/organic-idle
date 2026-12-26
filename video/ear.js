// Runs before any page script when recording sound: a game's audio is rendered in step with its clock, however slow the machine.
(() => {
  const RATE = 48000, { suspend, resume, startRendering } = OfflineAudioContext.prototype, all = [];
  window.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, RATE * window.__ear.seconds, RATE); all.push({ ctx: this, now: 0 }); }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  };
  window.__ear = {
    seconds: 60,
    listen: (s) => Promise.all(all.map((c) => {
      const there = suspend.call(c.ctx, c.now += s);
      if (c.sound) resume.call(c.ctx); else c.sound = startRendering.call(c.ctx);
      return there;
    })),
    /** All that was heard in the last `s` seconds: left and right of each context. */
    heard: (s) => Promise.all(all.map(async (c) => {
      const from = Math.round((c.now - s) * RATE), n = Math.round(s * RATE); resume.call(c.ctx);
      const b = await c.sound; return [0, 1].map((k) => b.getChannelData(k).subarray(from, from + n));
    })),
  };
})();
