// All ten games side by side, running: the picture that opens and closes the film.
import { GAMES } from '../../hub/games.js';

const START = {
  oxbow: 'seed=3&warp=5000', hanga: 'seed=9&warp=6045', albedo: 'seed=1&warp=9500', pinwheel: 'seed=1&warp=9000', reverie: 'seed=1&warp=9000',
  nocturne: 'seed=1&warp=4000', propolis: 'seed=1&warp=9000', selvedge: 'seed=1&warp=9000', milieu: 'seed=1&warp=9000', erg: 'seed=12&warp=39720&world=home&x=65.6&z=223.2&yaw=2.21&tilt=0.24&dist=16&hour=16.5',
};
const W = 1280, H = 720, COL = W / GAMES.length;

export const theme = { paper: '#14130f', ink: '#f3eee2', accent: '#e8a33d' };

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const add = (el, css, text = '') => { const e = document.createElement('div'); e.style.cssText = `position: absolute; ${css}`; e.textContent = text; el.append(e); return e; };

/** Each game's first balance, upright on its column, moved by its own simulation. */
export function balances(from, until) {
  let rows, live = [];
  const load = async () => {
    const { cues } = await import('../stage.js');
    rows = await Promise.all(GAMES.map(async ({ id }) => {
      const scene = (await import(`./${id}.js`)).default(cues(await (await fetch(`out/voice/${id}.json`)).json()));
      return scene.tugs[{ selvedge: 3, nocturne: 1 }[id] ?? 0]; // the plainest one
    }));
  };
  const draw = (top, t, wins) => {
    top.bars ??= rows.map((r, i) => {
      const x = i * COL, bar = add(top, `left: ${x}px; top: 0; width: ${COL - 2}px; height: ${H}px; background: rgb(14 13 10 / .62); color: #f8f3e7; font-weight: 600; font-size: 17px; line-height: 1.1; text-align: center`);
      add(bar, 'left: 4px; right: 4px; bottom: 588px', r.right); add(bar, 'left: 4px; right: 4px; top: 588px', r.left);
      add(bar, `left: ${COL / 2 - 2}px; top: 150px; width: 2px; height: 420px; background: rgb(248 243 231 / .5)`);
      bar.bead = add(bar, `left: ${COL / 2 - 12}px; width: 22px; height: 22px; border-radius: 50%; background: ${theme.accent}`);
      return bar;
    });
    rows.forEach((r, i) => {
      const win = wins[i]; let v = 0.5;
      try { v = Math.min(1, Math.max(0, r.value({ win, h: win.__game, sim: win.__game.sim, view: win.__view }))); } catch { /* needs its own scene */ }
      live[i] = live[i] === undefined ? v : live[i] + (v - live[i]) * 0.1;
      const a = ease((t - from - i * 0.09) / 0.5) * ease((until - t) / 0.4);
      top.bars[i].style.opacity = a; top.bars[i].bead.style.top = `${559 - 396 * live[i] * ease((t - from) / 1.2) - 198 * (1 - ease((t - from) / 1.2))}px`;
    });
  };
  return Object.assign(draw, { load });
}

/** The games' names, one after another. */
export const names = (from) => (top, t) => {
  top.names ??= GAMES.map((g, i) => add(top, `left: ${i * COL}px; bottom: 0; width: ${COL - 2}px; padding: 90px 0 26px 12px; background: linear-gradient(0deg, rgb(14 13 10 / .85), transparent); color: #f8f3e7; font-weight: 600; font-size: 21px`, g.title));
  top.names.forEach((e, i) => { e.style.opacity = ease((t - from - i * 0.13) / 0.35); });
};

/** Shot parts for the wall. `more(el, t, wins)` draws on top. */
export function wall({ speed = 1, more } = {}) {
  const wins = [];
  let top;
  return {
    async build(el) {
      await more?.load?.();
      await Promise.all(GAMES.map(async (game, i) => {
        const x = parseFloat(game.focus) / 100, box = document.createElement('div'), f = document.createElement('iframe');
        box.style.cssText = `position: absolute; left: ${i * COL}px; top: 0; width: ${COL - 2}px; height: ${H}px; overflow: hidden`;
        f.style.cssText = `position: absolute; left: ${-Math.min(W - COL, Math.max(0, x * W - COL / 2))}px; width: ${W}px; height: ${H}px`;
        f.src = `../games/${game.id}/?nosave&${START[game.id]}`;
        box.append(f); el.append(box);
        await new Promise((ok) => { f.onload = ok; });
        const win = f.contentWindow;
        while (!win.__game) { win.__clock?.step(33); await new Promise((r) => (window.__clock ? window.__clock.sleep(5).then(r) : setTimeout(r, 5))); }
        Object.defineProperty(win.__game.stats, 'fps', { get: () => 60, set() {} });
        while (!win.__game.ready || win.__game.catchup) { win.__clock?.step(33); await new Promise((r) => (window.__clock ? window.__clock.sleep(5).then(r) : setTimeout(r, 5))); }
        win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'h', code: 'KeyH', bubbles: true }));
        win.__game.speed = speed;
        wins[i] = win;
      }));
      for (let k = 0; k < 90; k++) { wins[1].__view.cam = 60.5; for (const win of wins) win.__clock.step(1000 / 30); } // past the games' own curtains
    },
    over(el, t) {
      wins[1].__view.cam = 60.5; // Hanga would walk on
      for (const w of wins) w.__clock?.step(1000 / 30);
      if (!top) { top = document.createElement('div'); top.style.cssText = `position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px`; el.style.opacity = 1; el.append(top); }
      more?.(top, t, wins);
    },
  };
}
