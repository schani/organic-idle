import { wall, balances, names, theme } from './wall.js';

const mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hand = '<svg width="44" height="44" viewBox="0 0 22 22"><path d="M4 2l13 10-6 .8L14.5 20l-3 1.3L8.2 14 4 18z" fill="#fff" stroke="#222" stroke-width="1.3" stroke-linejoin="round"/></svg>';

export default ({ at, end, beats }) => {
  const look = at('you look after one'), leave = at('you leave'), without = at('it carries on');
  let cursor, dab = 0;
  return {
    theme, title: false,
    found: [],
    shots: [
      {
        t: 0, ...wall({
          more(top, t) {
            if (!top.name) { top.name = document.createElement('div'); top.name.textContent = 'Vivarium'; top.name.style.cssText = 'position: absolute; left: 0; right: 0; bottom: 0; padding: 200px 0 34px 48px; font-weight: 600; font-size: 132px; line-height: 1; letter-spacing: -.035em; color: #f8f3e7; background: linear-gradient(0deg, rgb(14 13 10 / .9) 30%, transparent)'; top.append(top.name); }
            top.name.style.opacity = ease((t - 0.4) / 0.6);
          },
        }),
      },
      {
        t: at('They are idle games', -0.3), game: 'albedo', query: 'seed=3&warp=10400', settle: 2,
        setup(g) { const { cam } = g.view; g.key('h'); cam.lon = 2.1; cam.lat = 0.2; g.sim.state.pollen = 1e4; },
        frame(g, t, s) {
          const { cam } = g.view; cam.zoom = cam.zoomTo = mix(0.2, 0, ease((t - leave) / 3)); cam.idle = 0;
          g.h.speed = t < without ? 1 : mix(1, 120, ease((t - without) / 1.5));
          g.x = 640 + 330 * Math.sin((t - look) * 1.5); g.y = 380 + 90 * Math.sin((t - look) * 2.3);
          if (t > look && t < leave && t - dab > 0.12) {
            dab = t; const p = g.view.pick(g.x, g.y);
            if (p && g.h.act('sow', { x: p.x, y: p.y })) g.view.touched('sow', p.cell, g.sim.state.packet ?? g.sim.state.L.find(Boolean));
          }
        },
        over(el, t, g) {
          el.style.opacity = 1;
          if (!cursor) { cursor = document.createElement('div'); cursor.style.cssText = 'position: absolute; filter: drop-shadow(0 2px 4px rgb(0 0 0 / .4))'; cursor.innerHTML = hand; el.append(cursor); }
          const away = ease((t - leave) / 1), near = ease((t - look + 0.8) / 0.8);
          cursor.style.transform = `translate(${mix(mix(1330, g.x, near), 1340, away)}px, ${mix(mix(500, g.y, near), 620, away)}px)`;
        },
      },
      { t: beats.systems - 0.3, ...wall({ speed: 10, more: balances(at('push against'), beats.emerges + 1) }) },
      {
        t: beats.emerges - 0.2, game: 'pinwheel', query: 'seed=1&warp=9000', settle: 2,
        setup(g) { g.key('h'); g.view.zoom(24, 760, 300); },
        frame(g, t, s) { if (s > 0.8 && g.view.stats().zoom > 1.05) g.view.zoom(0.9875); },
      },
      { t: at('Here are all ten', -0.3), ...wall({ more: names(at('Here are all ten')) }) },
    ],
  };
};
