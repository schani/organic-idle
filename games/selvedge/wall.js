// The wall: finished carpets, hung large, with their tickets and family trees.
import { Cloth, W } from './cloth.js';
import { DYESETS, nameOf, blazon, gene } from './motif.js';
import { swatch } from './labels.js';
import { dyeColour } from './wool.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const TONE = { home: ['Pale', 'Red', 'Blue', 'Golden', 'Dark', 'Green', 'Crimson', 'Black'], ikat: ['White', 'Crimson', 'Blue', 'Yellow', 'Plum', 'Emerald', 'Rose', 'Ink'], round: ['Pale', 'Rust', 'Sea', 'Gorse', 'Brown', 'Moss', 'Heather', 'Black'] };
const KIND = { ikat: 'Silk', round: 'Ring' };

const FIELD_OF = ['Lattice', 'Guls', 'Stars', 'Leaves', 'Horns', 'Botehs', 'Garden', 'Rosettes', 'Dazzle', 'Stripes'];

export function titleOf(p, cloth) {
  const g = cloth.motifs[Math.min(p.lead, cloth.motifs.length - 1)].g;
  const what = p.rows < 170 ? 'Fragment' : p.crowns > 1 ? 'Double Crown' : p.crowns ? 'Crown' : p.whole < 0.6 ? 'Moth Feast' : p.medallions >= 3 ? 'Islands' : p.snaps >= 4 ? 'Broken Warp' : p.houses >= 16 ? 'Quarrel' : p.longest > 300 ? 'Old Border' : p.medallions === 2 ? 'Twins' : p.houses <= 5 ? 'Quiet Field' : KIND[p.world] ?? FIELD_OF[gene(g, 'kind')];
  return `The ${TONE[p.world][p.hue]} ${what} of ${nameOf(g)}`;
}

export function createWall(root, { view, act, sound, sim }) {
  const wall = el('div', 'wall'), rail = el('div', 'rail'), close = el('button', 'back', 'back to the loom'), show = el('div', 'show');
  wall.append(rail, close); root.append(wall, show);
  const cache = new Map();
  const loaded = (p) => { let c = cache.get(p.id); if (!c) { const cloth = Cloth.load(p.cloth); c = { cloth, title: titleOf(p, cloth) }; cache.set(p.id, c); } return c; };
  /** Portrait at the size it will hang, so every knot lands on its own pixels. */
  const image = (p, height) => {
    const c = loaded(p), scale = Math.min(6, (height * Math.min(2, devicePixelRatio || 1)) / view.extent(c.cloth).h);
    if (c.scale !== scale) { c.scale = scale; c.image = view.portrait(c.cloth, scale); }
    return c.image;
  };
  /** Portraits are large: once nobody looks at them any more, they go. */
  let gone = 0;
  function leave() {
    clearTimeout(gone);
    gone = setTimeout(() => {
      if (api.busy) return;
      const kept = new Set(sim().state.wall.map((p) => p.id));
      rail.replaceChildren(); show.replaceChildren();
      for (const [id, c] of cache) if (kept.has(id)) c.image = c.scale = null; else cache.delete(id);
    }, 20000);
  }
  close.onclick = () => { sound.paper(); api.close(); };
  rail.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { rail.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  const ratio = (p) => { const { w, h } = view.extent(loaded(p).cloth); return w / h; };
  function hang(p) {
    const f = el('button', 'hung');
    f.append(el('i', 'rod'), el('div', 'label', `<i class="eye"></i><b>${loaded(p).title}</b><span>${p.rows} rows, ${p.value} silver${p.pin ? ', never for sale' : ''}</span>`));
    f.style.setProperty('--r', ratio(p));
    f.onclick = () => { sound.paper(); api.present(p, true); };
    return f;
  }
  let hanging = 0;
  /** One portrait a frame, nearest first. */
  function fill(jobs) {
    const id = ++hanging, next = () => { const j = id === hanging && jobs.shift(); if (!j) return; j[1].firstChild.after(image(j[0], j[1].clientHeight)); requestAnimationFrame(next); };
    requestAnimationFrame(next);
  }
  /** Other carpets on the wall that the same house was woven into. */
  const elsewhere = (p, id) => sim().state.wall.filter((q) => q.id !== p.id && loaded(q).cloth.motifs.some((m) => m.id === id)).slice(0, 4);
  function family(p) {
    const { cloth } = loaded(p), area = new Array(cloth.motifs.length).fill(0), first = new Array(cloth.motifs.length).fill(1e9);
    for (let i = 0; i < cloth.rows * W; i += 3) { const m = cloth.owner[i]; if (m < 255) { area[m]++; first[m] = Math.min(first[m], (i / W) | 0); } }
    const pick = area.map((a, m) => [a, m]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 12).map((x) => x[1]).sort((a, b) => first[a] - first[b]);
    const total = area.reduce((a, b) => a + b, 0), up = (m) => { let q = cloth.motifs[m].par; while (q >= 0 && !pick.includes(q)) q = cloth.motifs[q].par; return q; };
    const order = [], walk = (m, d) => { order.push([m, Math.min(4, d)]); for (const c of pick) if (up(c) === m) walk(c, d + 1); };
    for (const m of pick) if (up(m) < 0) walk(m, 0);
    const box = el('div', 'family'), H = 76, X = 26, at = new Map(order.map(([m, d], i) => [m, [d * X, i * H]]));
    const lines = order.map(([m]) => { const a = at.get(up(m)), [x, y] = at.get(m); return a ? `<path d="M${a[0] + 11} ${a[1] + 60} V${y + 22} Q${a[0] + 11} ${y + 34} ${x + 4} ${y + 34}"/>` : ''; }).join('');
    box.innerHTML = `<svg width="190" height="${order.length * H}">${lines}</svg>`; box.style.height = `${order.length * H}px`;
    for (const [m] of order) {
      const q = cloth.motifs[m], n = el('div', 'kin'), [x, y] = at.get(m), born = Math.max(0, first[m] - 30), also = elsewhere(p, q.id);
      n.style.top = `${y + 4}px`; n.style.left = `${x}px`; n.style.maxWidth = `${300 - x}px`;
      n.append(swatch(q.tile, q.pal, 60, (d) => dyeColour(d, 0.9, p.world), 56, p.world === 'ikat' ? 1.6 : 0), el('div', '', `<b>${nameOf(q.g)}</b><span>${blazon(q.g, p.world)}, ${Math.round((100 * area[m]) / total)}%<br>${born > 4 ? `born at row ${born}` : 'came with the warp'}${also.length ? '<br>also in ' : ''}</span>`));
      also.forEach((o, i) => { const a = el('a', '', `No. ${o.id}`); a.onclick = () => { sound.paper(); api.present(o, true); }; n.querySelector('span').append(i ? ', ' : '', a); });
      box.append(n);
    }
    return box;
  }

  const api = {
    isOpen: false,
    get busy() { return api.isOpen || show.classList.contains('on'); },
    open() {
      const list = sim().state.wall;
      for (const id of cache.keys()) if (!list.some((p) => p.id === id)) cache.delete(id);
      const jobs = list.slice().reverse().map((p) => [p, hang(p)]);
      rail.replaceChildren(...jobs.map((j) => j[1]));
      if (!list.length) rail.append(el('p', 'bare-wall', sim().state.owned.includes('shears') ? 'Nothing hangs here yet. Cut a piece from the loom.' : 'Nothing hangs here yet. First, shears.'));
      wall.classList.add('on'); api.isOpen = true; rail.scrollLeft = 0; fill(jobs);
    },
    close() { if (show.classList.contains('on')) { api.lower(); return; } wall.classList.remove('on'); api.isOpen = false; leave(); },
    lower() { show.classList.remove('on'); setTimeout(() => { if (!show.classList.contains('on')) show.replaceChildren(); }, 500); if (wall.classList.contains('on')) api.open(); else leave(); },
    /** One carpet, as large as the room allows. Fresh from the loom it unrolls. */
    present(p, calm) {
      const c = loaded(p), stage = el('div', 'stage'), cloth = el('div', 'cloth'), side = el('div', 'side'), tall = view.layout.tall;
      const size = () => (tall ? (innerWidth * (stage.classList.contains('near') ? 2.1 : 0.8)) / ratio(p) : innerHeight * (stage.classList.contains('near') ? 2.6 : 0.91));
      cloth.append(el('i', 'rod'), image(p, size())); stage.append(cloth);
      const at = () => sim().state.wall.findIndex((q) => q.id === p.id);
      const holes = c.cloth.holes.length;
      const t = el('div', 'tag', `<i class="eye"></i><small>No. ${p.id}${p.ordered ? ', made to order' : ''}</small><h2>${c.title}</h2>
        <dl><dt>Length</dt><dd>${p.rows} rows</dd><dt>Houses</dt><dd>${p.houses}</dd><dt>Medallions</dt><dd>${p.medallions || 'none'}${p.crowns ? `, ${p.crowns === p.medallions ? '' : `${p.crowns} `}crowned` : ''}</dd><dt>Oldest border</dt><dd>${p.longest} rows</dd><dt>Ground</dt><dd>mostly ${DYESETS[p.world][p.hue].name.toLowerCase()}</dd><dt>Condition</dt><dd>${holes ? `${holes} moth hole${holes > 1 ? 's' : ''}` : 'whole'}</dd></dl>
        <strong>${p.value} silver</strong>`);
      const stubs = el('div', 'stubs'), sell = el('button', 'stub', `Sell for ${p.value}`), keep = el('button', 'stub', p.pin ? 'Let it go again' : 'Never sell'), hangIt = el('button', 'stub main', calm ? 'Back to the wall' : 'Hang it');
      sell.onclick = () => { act('sell', { i: at() }); api.lower(); };
      keep.onclick = () => { act('pin', { i: at() }); keep.textContent = p.pin ? 'Let it go again' : 'Never sell'; };
      hangIt.onclick = () => { sound.paper(); api.lower(); };
      stubs.append(hangIt, ...(at() >= 0 ? [sell, keep] : [])); t.append(stubs);
      side.append(t, el('h3', '', 'Family'), family(p));
      show.replaceChildren(stage, side); show.classList.toggle('fresh', !calm); void show.offsetWidth; show.classList.add('on');
      stage.onclick = (e) => {
        const r = cloth.getBoundingClientRect(), z = stage.classList.toggle('near');
        requestAnimationFrame(() => cloth.lastChild.replaceWith(image(p, size())));
        if (z) { stage.scrollTop = ((e.clientY - r.top) / r.height) * stage.scrollHeight - stage.clientHeight / 2; stage.scrollLeft = ((e.clientX - r.left) / r.width) * stage.scrollWidth - stage.clientWidth / 2; }
      };
    },
  };
  return api;
}
