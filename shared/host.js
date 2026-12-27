// Runs a sim in the browser: fixed-step loop, speed, autosave, offline catch-up.
// Views read `h.sim`; the only way to change it is `h.act`.
import { makeRng } from './rng.js';
import { load, store } from './store.js';

const params = new URLSearchParams(location.search);
const debug = ['warp', 'seed', 'fresh', 'nosave'].some((k) => params.has(k));
const stored = debug ? null : await load(location.pathname.split('/').filter((p) => p && p !== 'index.html').at(-1));
const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);

/**
 * @param module  the game's sim.js namespace
 * @param frame   (h, { dt, alpha, now }) => void, once per animation frame
 * @param onEvents (events, h) => void, for sim events (not called during catch-up)
 *
 * URL: ?seed=7 &warp=3600 (sim seconds to run first) &bot=greedy &speed=4 &world=id &fresh &nosave
 */
export function startHost({ module, frame, onEvents = () => {} }) {
  const { meta, createSim, loadSim, bots = {} } = module;
  const tps = meta.ticksPerSecond;
  const bot = bots[params.get('bot')];
  const botRng = makeRng(99);
  const botTicks = Math.max(1, Math.round((meta.botEvery ?? 5) * tps));

  let sim, ticks = 0, owed = 0, last = performance.now(), due = 0, hiddenAt = 0, lastSave = last;

  const boot = () => {
    if (stored) {
      try {
        sim = loadSim(stored.sim);
        startCatchup((Date.now() - stored.at) / 1000);
        return;
      } catch (e) { console.warn('save discarded', e); }
    }
    sim = createSim({ seed: num('seed', debug ? 1 : (Math.random() * 2 ** 31) | 0), world: params.get('world') ?? undefined });
  };

  const h = {
    get sim() { return sim; },
    speed: num('speed', 1),
    quality: 1, // share of the full resolution to draw at, each way; falls on a machine that cannot keep up
    catchup: null, // { done, total } in sim seconds while fast-forwarding
    stats: { fps: 60, tickMs: 0, frameMs: 0 },
    ready: false,
    setSpeed(s) { h.speed = s; },
    act(id, args = {}) { return sim.act(id, args); },
    save: () => (debug ? null : store(meta.id, { at: Date.now(), sim: sim.save() })),
    reset(seed = (Math.random() * 2 ** 31) | 0) {
      sim = createSim({ seed });
      h.catchup = null;
      h.save();
    },
  };

  function startCatchup(seconds) {
    const total = Math.min(seconds, meta.offlineCap ?? 8 * 3600);
    if (total > 5) h.catchup = { done: 0, total, wall: performance.now(), limit: 30000 };
  }

  function step() {
    sim.tick();
    if (bot && ++ticks % botTicks === 0) bot(sim, botRng);
  }

  // Fewer pixels rather than fewer frames, unless frames come no faster for it (a capped browser, a busy processor).
  // Tries more again now and then, each time it fails a longer while later.
  let seen = 0, late = 0, spent = 0, full = 0, wait = 60000, triedAt = last, useless = 0;
  function pace(gap, wanted, now) {
    if (debug || h.catchup || gap > 1000) return;
    seen++; spent += gap; if (gap > wanted * 1.4) late++;
    if (seen < 120) return;
    const mean = spent / seen, slow = late > 30, fine = late < 4, set = (q) => { h.quality = q; triedAt = now; };
    seen = late = spent = 0;
    if (h.quality === 1) full = mean;
    if (slow && h.quality === 0.5) { if (mean > full * 0.85) { useless = now + 3600000; set(1); } }
    else if (slow && now > useless) { if (now - triedAt < 20000) wait = Math.min(wait * 2, 3600000); set(Math.max(0.5, h.quality * 0.85)); }
    else if (fine && h.quality < 1 && now - triedAt > wait) set(Math.min(1, h.quality / 0.85));
  }

  let frames = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    // 60 frames a second on faster screens too, 30 beside a window that is being worked in
    const wanted = debug || document.hasFocus() ? 1000 / 60 : 1000 / 30;
    if (now < due - 3) return;
    due = due + wanted < now ? now + wanted : due + wanted;
    pace(now - last, wanted, now);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    h.stats.fps += ((1 / Math.max(dt, 1e-3)) - h.stats.fps) * 0.05;
    let alpha = 1;
    const t0 = performance.now();
    if (h.catchup) {
      const c = h.catchup;
      const budget = c.limit === Infinity ? 200 : 40;
      while (c.done < c.total && performance.now() - t0 < budget) { step(); c.done += 1 / tps; }
      sim.drainEvents();
      if (c.done >= c.total || now - c.wall > c.limit) h.catchup = null;
      else if (++frames > 20 && frames % 4) return; // time flies faster when little of it is drawn
    } else {
      h.ready = true;
      owed += dt * h.speed * tps;
      let n = 0;
      while (owed >= 1 && performance.now() - t0 < 10) { step(); owed -= 1; n++; }
      if (owed > Math.max(2, tps * h.speed)) owed = 0; // overloaded: drop the backlog
      alpha = Math.min(1, owed);
      if (n) h.stats.tickMs += ((performance.now() - t0) / n - h.stats.tickMs) * 0.05;
      const ev = sim.drainEvents();
      if (ev.length) onEvents(ev, h);
      if (now - lastSave > 60000) { lastSave = now; (window.requestIdleCallback ?? setTimeout)(() => h.save()); }
    }
    const t1 = performance.now();
    frame(h, { dt, alpha, now: now / 1000 });
    h.stats.frameMs += (performance.now() - t1 - h.stats.frameMs) * 0.05;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); h.save(); }
    else if (hiddenAt) { startCatchup((Date.now() - hiddenAt) / 1000); hiddenAt = 0; last = performance.now(); }
  });
  addEventListener('pagehide', () => h.save());

  boot();
  const warp = num('warp', 0);
  if (warp) h.catchup = { done: 0, total: warp, wall: 0, limit: Infinity };
  window.__game = h;
  requestAnimationFrame(loop);
  return h;
}
