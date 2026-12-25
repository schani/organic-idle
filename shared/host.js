// Runs a sim in the browser: fixed-step loop, speed, autosave, offline catch-up.
// Views read `h.sim`; the only way to change it is `h.act`.
import { makeRng } from './rng.js';

const params = new URLSearchParams(location.search);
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
  const key = `vivarium:${meta.id}`;
  const tps = meta.ticksPerSecond;
  const debug = params.has('warp') || params.has('seed') || params.has('fresh') || params.has('nosave');
  const bot = bots[params.get('bot')];
  const botRng = makeRng(99);
  const botTicks = Math.max(1, Math.round((meta.botEvery ?? 5) * tps));

  let sim, ticks = 0, owed = 0, last = performance.now(), hiddenAt = 0, lastSave = 0;

  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const boot = () => {
    const saved = debug ? null : read();
    if (saved) {
      try {
        sim = loadSim(saved.sim);
        startCatchup((Date.now() - saved.at) / 1000);
        return;
      } catch (e) { console.warn('save discarded', e); }
    }
    sim = createSim({ seed: num('seed', debug ? 1 : (Math.random() * 2 ** 31) | 0), world: params.get('world') ?? undefined });
  };

  const h = {
    get sim() { return sim; },
    speed: num('speed', 1),
    catchup: null, // { done, total } in sim seconds while fast-forwarding
    stats: { fps: 60, tickMs: 0, frameMs: 0 },
    ready: false,
    setSpeed(s) { h.speed = s; },
    act(id, args = {}) { return sim.act(id, args); },
    save() {
      if (debug) return;
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), sim: sim.save() })); } catch { /* storage full or blocked */ }
    },
    reset(seed = (Math.random() * 2 ** 31) | 0) {
      sim = createSim({ seed });
      h.catchup = null;
      h.save();
    },
  };

  function startCatchup(seconds) {
    const total = Math.min(seconds, meta.offlineCap ?? 8 * 3600);
    if (total > 5) h.catchup = { done: 0, total, wall: performance.now(), limit: 12000 };
  }

  function step() {
    sim.tick();
    if (bot && ++ticks % botTicks === 0) bot(sim, botRng);
  }

  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    h.stats.fps += ((1 / Math.max(dt, 1e-3)) - h.stats.fps) * 0.05;
    let alpha = 1;
    const t0 = performance.now();
    if (h.catchup) {
      const c = h.catchup;
      const budget = c.limit === Infinity ? 200 : 14;
      while (c.done < c.total && performance.now() - t0 < budget) { step(); c.done += 1 / tps; }
      sim.drainEvents();
      if (c.done >= c.total || now - c.wall > c.limit) h.catchup = null;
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
      if (now - lastSave > 15000) { lastSave = now; h.save(); }
    }
    const t1 = performance.now();
    frame(h, { dt, alpha, now: now / 1000 });
    h.stats.frameMs += (performance.now() - t1 - h.stats.frameMs) * 0.05;
    requestAnimationFrame(loop);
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
