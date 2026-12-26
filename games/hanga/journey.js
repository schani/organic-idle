// Two sheets that open from their seals: naming an era, and taking the boat.
import { ERAS, FARE, YEAR } from './sim.js';
import { LANDS, WEATHERS, nameOf } from './names.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

export function createJourney(h, view, sound, tell) {
  const box = document.getElementById('sheets'), pictures = new Map(); let chosen = null;
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  function open(cls, ...kids) { const s = el('div', cls); const x = el('button', 'close', '×'); x.setAttribute('aria-label', 'Close'); x.onclick = close; s.append(...kids, x); box.replaceChildren(s); box.classList.add('open'); }
  function close() { const was = box.classList.contains('open'); box.classList.remove('open'); chosen = null; return was; }

  function era() {
    const s = h.sim.state, a = h.sim.actions().find((q) => q.id === 'era'), row = el('div', 'slips');
    for (const [k, e] of Object.entries(ERAS)) {
      const now = k === s.era, b = el('button', `tanzaku ${k}${now ? ' now' : ''}`, `<b>${e.ji}</b><span><strong>${e.en}</strong><i>${e.reading}</i>${WEATHERS[k]}${now ? `<em>Year ${Math.floor((s.t - s.eraFrom) / YEAR) + 1}</em>` : ''}</span>`);
      b.disabled = now; b.onclick = () => { if (h.act('era', { era: k })) { sound.clack(3); close(); } else tell(`A new era takes ${a?.cost ?? '?'} ink.`, 4); }; row.append(b);
    }
    open('eras', el('h2', '', `<span>改元</span>Name the era`), row, el('p', 'note', `${a?.cost ?? 0} ink. It holds for fifteen years.`));
  }

  // The ground over there, with the traveller's own tree standing in it.
  function picture(w) {
    if (pictures.has(w)) return pictures.get(w);
    const s = h.sim.state, own = s.album.filter((r) => (r.w ?? 'home') === w).at(-1), base = own ?? s.album.at(-1); if (!base) return el('div', 'blank');
    const n = { home: 7, iso: 12, kazan: 27, take: 5 }[w], c = view.print({ ...base, w, n, k: 'yours', snow: 0, sky: 0, cam: { home: 120, iso: 20, kazan: 62, take: 118 }[w], t: Math.floor(base.t / 23400) * 23400 + { home: 4720, iso: 5240, kazan: 8000, take: 4710 }[w] }, 300, 426);
    pictures.set(w, c); return c;
  }
  function boat() {
    pictures.clear(); const s = h.sim.state, row = el('div', 'lands'), pouch = h.sim.pouch();
    for (const [w, d] of Object.entries(LANDS)) {
      const here = w === s.world, fare = w === 'home' ? 0 : FARE, left = s.away[w], b = el('button', `land${here ? ' now' : ''}`); b.disabled = here;
      b.append(picture(w), el('span', '', `<b>${d.ji}</b><strong>${d.name}</strong>${d.says}<em>${here ? 'You are here.' : left ? `Left ${Math.max(1, Math.round((s.clock - left.left) / YEAR))} years ago. ` : w === 'home' ? '' : 'Never seen. '}${here ? '' : fare ? `${fare} ink.` : 'No fare.'}</em>`));
      b.onclick = () => { if (chosen === w) return sail(w); chosen = w; for (const q of row.children) q.classList.toggle('on', q === b); foot.textContent = s.ink < fare ? `The fare is ${fare} ink.` : `Tap again to cast off for ${d.name}.`; };
      row.append(b);
    }
    const names = pouch.map((q) => nameOf(q.form, q.mod)), foot = el('p', 'note', names.length ? `In the pouch: seed of the ${names.map((q) => `${q.en} <span>${q.kanji}</span>`).join(', the ')}. Roped trees fill it, three at most.` : 'The pouch is empty. Rope a tree to fill it.');
    open('voyage', el('h2', '', '<span>旅</span>Journey'), row, foot);
  }
  function sail(w) {
    if (h.sim.state.ink < (w === 'home' ? 0 : FARE)) return;
    const veil = el('div', 'veil', `<b>${LANDS[w].strip}</b><span>${LANDS[w].name}</span>`); veil.id = 'passage'; document.body.append(veil); close(); sound.clack(2);
    requestAnimationFrame(() => veil.classList.add('open'));
    setTimeout(() => { const known = !!h.sim.state.away[w], ok = h.act('travel', { world: w }); setTimeout(() => { veil.classList.remove('open'); setTimeout(() => veil.remove(), 900); if (ok) tell(known ? `${LANDS[w].name} again.` : LANDS[w].first, 4, 14); }, 900); }, 700);
  }
  return { era, boat, close, isOpen: () => box.classList.contains('open') };
}
