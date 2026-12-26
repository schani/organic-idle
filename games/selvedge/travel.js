// Going along with the caravan: which loom next, and which motifs are worth the fare.
import { meta, UNLOCKS, PACK } from './sim.js';
import { nameOf, decode, tile, palette } from './motif.js';
import { silkTile, knitTile } from './abroad.js';
import { swatch } from './labels.js';
import { dyeColour } from './wool.js';
import { el, fmt } from './tickets.js';

export const PLACES = { home: { title: 'The carpet loom', desc: 'Wool, tied knot by knot. Borders step, stand and harden.' }, ...meta.worlds };
const TILES = { home: tile, ikat: silkTile, round: knitTile };
/** A kept motif as it would come out on a given loom. */
export function sample(code, world, size, knots = 56) {
  const g = decode(code);
  return swatch(TILES[world](g), palette(g), size, (d) => dyeColour(d, 0.9, world), knots, world === 'ikat' ? 1.6 : 0);
}
export const canTravel = (s) => s.owned.length >= UNLOCKS.length || s.been.length > 1;

export function createTravel(root, { act, sound, sim }) {
  const page = el('div', 'travel'), card = el('div', 'road'); page.append(card); root.append(page);
  let pack = [];
  const api = {
    isOpen: false,
    open() { pack = []; draw(); page.classList.add('on'); api.isOpen = true; },
    close() { page.classList.remove('on'); api.isOpen = false; },
  };
  page.onclick = (e) => { if (e.target === page) api.close(); };
  function draw() {
    const s = sim().state, fare = sim().price('fare', pack.length), rest = el('div', 'bag'), places = el('div', 'places');
    s.book.forEach((b, i) => {
      const p = el('button', `pin${pack.includes(i) ? ' in' : ''}`); p.append(sample(b.g, sim().world, innerWidth < 500 ? 44 : 58, 40)); p.title = nameOf(decode(b.g));
      p.onclick = () => { sound.paper(); if (pack.includes(i)) pack = pack.filter((k) => k !== i); else if (pack.length < PACK) pack.push(i); draw(); };
      rest.append(p);
    });
    if (!s.book.length) rest.append(el('p', '', 'No motifs are pinned beside the loom.'));
    for (const [id, w] of Object.entries(PLACES)) {
      if (id === sim().world || (!s.been.includes(id) && s.owned.length < UNLOCKS.length)) continue;
      const show = (pack.length ? pack : s.book.length ? [s.book.length - 1] : []).slice(0, 3), p = el('div', `place${pack.length ? '' : ' faint'}`), pics = el('div', 'pics');
      for (const i of show) pics.append(sample(s.book[i].g, id, show.length > 1 ? 92 : 132, show.length > 1 ? 40 : 56));
      const go = el('button', 'stub main', fare ? `Go, ${fmt(fare)} silver` : 'Go with empty hands'); go.disabled = s.silver < fare;
      go.onclick = () => { if (s.silver < fare) return; api.close(); leave(id, pack); };
      p.append(pics, el('b', '', w.title), el('p', '', `${w.desc}${s.looms[id] ? ' It stands as you left it.' : ''}`), go); places.append(p);
    }
    card.replaceChildren(el('i', 'eye'), el('h2', '', 'Go along with the caravan'), el('p', '', `This loom is covered and waits for you. Pack up to three motifs: they found the houses there, in the colours of the place. ${fmt(sim().price('fare', 1))} silver each.`), rest, places);
    const back = el('button', 'stub', 'Stay'); back.onclick = api.close; card.append(back);
  }
  function leave(world, slots) {
    document.body.classList.add('leaving'); sound.paper();
    setTimeout(() => { act('travel', { world, pack: slots }); setTimeout(() => document.body.classList.remove('leaving'), 350); }, 650);
  }
  return api;
}
