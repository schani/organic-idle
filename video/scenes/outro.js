import { GAMES } from '../../hub/games.js';
import { wall, balances, theme } from './wall.js';

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// One measure per game, from the saved two-week runs in bench/results.
const SHOWN = { oxbow: ['wood', 'Oxbow: woodland'], hanga: ['canopy', 'Hanga: treetops'], albedo: ['temperature', 'Albedo: warmth'], pinwheel: ['births', 'Pinwheel: new stars'], reverie: ['rate', 'Reverie: sparks'], nocturne: ['frogs', 'Nocturne: frogs'], propolis: ['bees', 'Propolis: bees'], selvedge: ['houses', 'Selvedge: patterns'], milieu: ['tissue', 'Milieu: healthy tissue'], erg: ['people', 'Erg: people'] };

function charts(from, until) {
  let rows;
  return {
    async build(el) {
      const box = document.createElement('div');
      box.style.cssText = 'position: absolute; inset: 0; background: #14130f; color: #f3eee2; font-weight: 600; font-size: 20px';
      box.innerHTML = '<p style="position: absolute; left: 56px; top: 44px; font-size: 34px; letter-spacing: -.015em">Two weeks of game time, played without a break</p>';
      el.append(box);
      rows = await Promise.all(GAMES.map(async ({ id }, i) => {
        const [key, label] = SHOWN[id], r = await (await fetch(`../bench/results/${id}.soak.json`)).json(), run = r.runs.find((x) => x.policy === 'greedy' && !x.world), { lo, hi } = r.bands[key];
        const x = 60 + (i % 2) * 604, y = 112 + Math.floor(i / 2) * 114, w = 560, h = 64, v = run.charts[key], top = Math.max(...v) * 1.12, low = Math.min(0, ...v);
        const e = document.createElement('div'); e.style.cssText = `position: absolute; left: ${x}px; top: ${y}px`;
        const pts = v.map((q, k) => `${((k / (v.length - 1)) * w).toFixed(1)},${(h - ((q - low) / (top - low)) * h).toFixed(1)}`).join('L');
        e.innerHTML = `<div style="height: 27px">${label}</div><svg width="${w}" height="${h}" style="display: block; overflow: visible"><line x1="0" x2="${w}" y1="${h}" y2="${h}" stroke="#f3eee2" stroke-opacity=".28"/><path d="M${pts}" pathLength="1" fill="none" stroke="${theme.accent}" stroke-width="2.2" stroke-linejoin="round" stroke-dasharray="1 1"/><text x="-9" y="${h + 5}" text-anchor="end" font-size="14" font-weight="400" fill="#f3eee2">0</text></svg>${i > 7 ? '<div style="display: flex; justify-content: space-between; margin-top: 5px; font-weight: 400; font-size: 15px"><span>first day</span><span>fourteenth day</span></div>' : ''}`;
        box.append(e);
        return e;
      }));
    },
    over(el, t) { rows.forEach((e, i) => { e.style.opacity = ease((t - from - i * 0.06) / 0.4); e.querySelector('path').style.strokeDashoffset = 1 - ease((t - from - 0.3) / (until - from - 0.3)); }); },
  };
}

function hub(open) {
  let f, last = -1;
  return {
    async build(el) {
      f = document.createElement('iframe'); f.src = '../index.html'; f.style.cssText = 'width: 1280px; height: 720px; flex: none'; el.append(f);
      await new Promise((ok) => { f.onload = ok; });
      await Promise.all([...f.contentDocument.images].map((i) => i.decode().catch(() => {})));
    },
    over(el, t) {
      f.contentWindow.__clock?.step(1000 / 30);
      const links = f.contentDocument.querySelectorAll('nav a'), i = t < open ? -1 : Math.min(9, Math.floor((t - open) / 0.75));
      if (i !== last && i >= 0) links[[3, 5, 6, 9, 9, 9, 9, 9, 9, 9][i]].dispatchEvent(new f.contentWindow.PointerEvent('pointerenter'));
      last = i;
    },
  };
}

export default ({ at, end, beats, duration }) => ({
  theme, title: false,
  shots: [
    { t: 0, ...wall({ speed: 10, more: balances(0.6, beats.systems + 1) }) },
    { t: beats.systems - 0.3, ...charts(beats.systems, at('None of them died')) },
    { t: beats.emerges - 0.3, ...hub(at('Open one')) },
  ],
});
