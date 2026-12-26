// Runs before any page script, in every frame: time stands still until `__clock.step(ms)`.
(() => {
  const start = Date.UTC(2026, 5, 1, 9), RealDate = Date, raf = new Map(), timers = new Map(), anims = new WeakMap();
  let now = 0, id = 0;
  const wait = window.setTimeout.bind(window);
  Performance.prototype.now = () => now;
  window.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(start + now); } static now() { return start + now; } };
  window.requestAnimationFrame = (f) => (raf.set(++id, f), id);
  window.cancelAnimationFrame = (i) => raf.delete(i);
  window.setTimeout = (f, ms = 0, ...a) => (timers.set(++id, { at: now + (+ms || 0), f, a }), id);
  window.setInterval = (f, ms = 0, ...a) => (timers.set(++id, { at: now + Math.max(4, ms), every: Math.max(4, ms), f, a }), id);
  window.clearTimeout = window.clearInterval = (i) => timers.delete(i);
  window.__clock = {
    sleep: (ms) => new Promise((ok) => wait(ok, ms)),
    step(ms) {
      now += ms;
      for (const [i, t] of [...timers]) if (timers.has(i) && t.at <= now) { t.every ? (t.at += t.every) : timers.delete(i); typeof t.f === 'function' && t.f(...t.a); }
      const due = [...raf]; raf.clear();
      for (const [, f] of due) f(now);
      for (const a of document.getAnimations()) { // CSS transitions and animations keep the same time
        const t = (anims.get(a) ?? 0) + ms, end = a.effect?.getComputedTiming().endTime ?? 0;
        anims.set(a, t);
        if (t >= end) a.finish(); else { a.pause(); a.currentTime = t; }
      }
    },
  };
})();
