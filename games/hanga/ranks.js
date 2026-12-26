import { ERAS } from './sim.js';

// The balance, set out as a sumo ranking sheet: each pair of forces is a bout, one star a year.
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const c1 = (x) => Math.max(0, Math.min(1, x));
const sum = (t, ks) => ks.reduce((a, k) => a + (t?.[k] ?? 0), 0);
const trees = (n) => (n ? `${n} tree${n === 1 ? '' : 's'}` : 'none');

// On other grounds the ground itself is a wrestler.
const GROUND = {
  iso: { k: 'held', a: ['潮', 'Salt', (v) => `reaches ${Math.round(v.held * 100)}% of the strip`, (v) => v.held * 1.6], b: ['蔭', 'Shelter', () => 'behind the front trees', (v) => 1.1 - v.held * 1.4] },
  kazan: { k: 'held', a: ['熔岩', 'Lava', (v) => `${Math.round(v.held * 100)}% of the ground is raw`, (v) => v.held * 1.8], b: ['緑', 'Green', (v) => `crowns over ${Math.round(v.cover * 100)}%`, (v) => v.cover] },
  take: { k: 'held', a: ['竹', 'Bamboo', (v) => `holds ${Math.round(v.held * 100)}% of the valley`, (v) => v.held * 1.4], b: ['木', 'Trees', (v) => `${trees(Math.round(v.canopy))} above twelve shaku`, (v) => v.canopy / 34] },
};
const BOUTS = [
  { k: 'height', a: ['高', 'Height', (v) => `canopy at ${Math.round(v.height)} shaku`, (v) => (v.height - 14) / 26], b: ['風', 'Wind', (v, t) => `threw ${trees(sum(t, ['storm', 'snow']))}`, (v, t) => sum(t, ['storm', 'snow']) / 9] },
  { k: 'cover', a: ['影', 'Shade', (v) => `${Math.round(v.cover * 100)}% under crowns`, (v) => v.cover], b: ['隙', 'Gaps', (v, t) => `${trees(sum(t, ['storm', 'age', 'hunger', 'blight', 'fire', 'axe', 'snow']))} fell`, (v) => 1.1 - v.cover] },
  { k: 'share', a: ['多', 'Numbers', (v) => `commonest kind ${Math.round(v.share * 100)}%`, (v) => v.share * 1.7], b: ['病', 'Blight', (v, t) => `took ${trees(sum(t, ['blight']))}`, (v, t) => v.blight * 3 + sum(t, ['blight']) / 14] },
  { k: 'litter', a: ['落葉', 'Litter', (v) => (v.litter > 0.7 ? 'lies deep' : v.litter > 0.4 ? 'gathering' : 'thin'), (v) => v.litter / 0.9], b: ['火', 'Fire', (v, t) => (t?.burnt ? `burnt ${Math.round(t.burnt / 1.2)}% of the strip` : 'quiet'), (v, t) => (t?.burnt ?? 0) / 40] },
  { k: 'deer', a: ['鹿', 'Deer', (v) => `${Math.round(v.deer)} on the strip`, (v) => v.deer / 20], b: ['狼', 'Wolves', (v, t, s) => `${s.wolves.length}, took ${t?.hunted ?? 0}`, (v, t, s) => s.wolves.length / 6 + (t?.hunted ?? 0) / 12] },
  { k: 'soil', a: ['土', 'Soil', (v) => (v.soil > 1 ? 'rich' : v.soil > 0.75 ? 'fair' : 'thin'), (v) => v.soil / 1.4], b: ['根', 'Roots', () => 'take what rot gives', (v) => v.cover * (1.6 - v.soil)] },
];

export function createRanks(h) {
  const box = document.getElementById('ranks'), sheet = el('div', 'sheet'); let timer = 0, sure = 0;
  box.append(sheet); box.addEventListener('click', (e) => { if (e.target === box) close(); });
  function fill() {
    const s = h.sim.state, log = s.log, last = log.at(-1), v = { ...h.sim.metrics(), share: last?.share ?? 0.3 };
    const toll = { ...(last?.toll ?? {}) }; for (const k in s.toll) toll[k] = Math.max(toll[k] ?? 0, s.toll[k]);
    const rows = [...(GROUND[s.world] ? [GROUND[s.world]] : []), ...BOUTS].map(({ k, a, b }) => {
      const pts = [...log.map((r) => r[k] ?? v[k]), v[k]], lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
      const xy = pts.map((p, i) => [pts.length > 1 ? (i / (pts.length - 1)) * 176 : 88, 29 - ((p - lo) / span) * 26]);
      const stars = pts.slice(1).map((p, i) => (p >= pts[i] ? '○' : '●')).join('');
      const size = (x) => 22 + 26 * c1(x);
      const side = ([ji, en, say, str]) => `<div class="side"><b style="font-size:${size(str(v, toll, s)) / Math.max(1, ji.length * 0.78)}px">${ji}</b><span>${en}<i>${say(v, toll, s)}</i></span></div>`;
      return `<div class="bout">${side(a)}<div class="mid"><svg viewBox="0 0 176 32" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="M${xy.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L')}"/></svg><div class="stars">${stars}</div></div>${side(b)}</div>`;
    }).join('');
    sheet.innerHTML = `<div class="head"><div><b>東</b><small>East</small></div><strong>番付<small>${ERAS[s.era].en}</small></strong><div><b>西</b><small>West</small></div></div>${rows}<p class="note">Larger characters are winning. One star a year: ○ east gained, ● west gained.</p>`;
    const x = el('button', 'close', '×'); x.setAttribute('aria-label', 'Close'); x.onclick = close;
    const again = el('button', 'note', sure ? 'Tap again to lose every wood and sheet, and start anew.' : 'Begin again'); again.style.cssText = 'display:block;margin:6px auto 0'; again.onclick = () => { if (!sure) { sure = 1; fill(); } else { sure = 0; h.reset(); close(); } };
    sheet.append(x, again);
  }
  function close() { const was = box.classList.contains('open'); box.classList.remove('open'); clearInterval(timer); sure = 0; return was; }
  return { open() { fill(); box.classList.add('open'); clearInterval(timer); timer = setInterval(() => { if (!sure) fill(); }, 1500); }, close, isOpen: () => box.classList.contains('open') };
}
