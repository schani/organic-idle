// Hands and labels. Changes the loom only through h.act().
import { UNLOCKS, NAILS } from './sim.js';
import { DYES, nameOf, blazon, decode, tile, palette } from './motif.js';
import { W } from './cloth.js';
import { woven, card, swatch } from './labels.js';
import { dyeColour } from './wool.js';
import { createWall } from './wall.js';
import { createSound } from './sound.js';

const ABOUT = {
  shears: 'Cut the carpet when you like it. Yours go on the wall.', book: 'Keep a motif, and tie it in again.', lavender: 'Hang it on the loom. Moths go round.',
  green: 'Weld first, then indigo. Drinks from both vats.', mirror: 'Each thread you pluck is plucked across the loom too.', caravan: 'Comes and goes. Brings cochineal, and orders.',
  comb: 'Drag a border where you want it.', iron: 'The blackest black. It eats the wool that wears it.', silk: 'Have a motif worked in silk.', great: 'Tie a motif at twice its size.', nail: 'Room for one more carpet on the wall.',
};
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const HUES = ['ivory', 'red', 'blue', 'gold', 'brown', 'green', 'crimson', 'black'];
const BLADE = '<path d="M33.5 50 L25 5 C23.5 1 20 3 20.4 8 L27 54 Z" fill="url(#fe)"/><path d="M32.4 47 L24.4 6" stroke="#d6d1c7" stroke-width=".8"/><path d="M29 52 C36 60 52 60 54 74 C55 88 41 94 37 83 C34 74 36 64 31 55" fill="none" stroke="url(#fe)" stroke-width="4.6" stroke-linecap="round"/>';
const SHEARS = `<svg viewBox="0 0 64 96"><defs><linearGradient id="fe" x1="0" x2="1"><stop offset="0" stop-color="#8f8b84"/><stop offset=".5" stop-color="#524d48"/><stop offset="1" stop-color="#2b2724"/></linearGradient></defs><g class="a">${BLADE}</g><g class="b"><g transform="translate(63 0) scale(-1 1)">${BLADE}</g></g><circle cx="31.5" cy="51" r="3.2" fill="#2b2825"/><circle cx="30.6" cy="50" r="1.1" fill="#b7b1a6"/></svg>`;
const LAVENDER = `<svg viewBox="0 0 64 96"><g fill="none" stroke="#7d8a5e" stroke-width="1.5">${Array.from({ length: 13 }, (_, i) => `<path d="M32 4 C${32 + (i - 6) * 0.6} 30 ${32 + (i - 6) * 2.4} 50 ${32 + (i - 6) * 3.7} ${76 - Math.abs(i - 6) * 1.6}"/>`).join('')}</g><g>${Array.from({ length: 13 }, (_, i) => Array.from({ length: 6 }, (_, j) => `<ellipse cx="${32 + (i - 6) * (2.5 + j * 0.24)}" cy="${54 + j * 5.2 - Math.abs(i - 6) * 1.5}" rx="2.6" ry="3.2" fill="${['#7a649c', '#8f7ab0', '#65528a', '#a08fc0'][(i * 3 + j) % 4]}"/>`).join('')).join('')}</g><path d="M26 26 h12 M26 29 h12" stroke="#b08a52" stroke-width="2.4"/></svg>`;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const kept = (b) => { const g = decode(b); return { g, tile: tile(g), pal: palette(g) }; };
const colour = (d) => dyeColour(d, 0.9);
const fmt = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 1e5 ? 0 : 1)}k` : String(Math.floor(n)));

export function createUI(view) {
  const root = document.getElementById('ui'), sound = createSound();
  let h = null, sim = null, paused = 1, hinted = {};
  document.documentElement.style.setProperty('--card', `url(${card()})`);
  document.documentElement.style.setProperty('--card2', `url(${card([222, 190, 160])})`);
  try { hinted = JSON.parse(localStorage.getItem('selvedge:hints')) ?? {}; } catch { /* storage blocked */ }
  const learned = (k) => { if (!hinted[k]) { hinted[k] = 1; try { localStorage.setItem('selvedge:hints', JSON.stringify(hinted)); } catch { /* storage blocked */ } } };

  // ----- fixed pieces -----
  const purse = el('div', 'sewn purse'), wallTag = el('button', 'sewn walltag'), pace = el('div', 'pace'), notes = el('div', 'notes'), tickets = el('div', 'tickets'), tools = el('div', 'tools'), order = el('button', 'ticket order'), pop = el('div', 'pop'), string = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), ghost = el('div', 'ghost'), hint = el('div', 'hint'), away = el('div', 'away');
  string.setAttribute('class', 'string');
  tickets.append(order);
  root.append(purse, wallTag, pace, notes, tickets, tools, string, pop, hint, ghost, away);
  wallTag.title = 'The wall of carpets';
  wallTag.onclick = () => { sound.paper(); wall.open(); };
  const mark = (d) => `<svg viewBox="0 0 34 26"><path d="${d}"/></svg>`;
  const speeds = [[0, mark('M13 5 L12.4 21 M21.6 5.4 L21 20.6')], [1, mark('M13 5 L21 13 L12.6 21')], [3, mark('M8.6 5 L16 13 L8 21 M18 5.4 L25.6 13 L17.6 20.8')], [12, mark('M4 5 L11.4 13 L4 21 M13 5.4 L20.4 13 L12.6 21 M22 5 L29.6 13 L21.8 20.8')]];
  const paceButtons = speeds.map(([v, t]) => { const b = el('button', '', t); b.title = v ? `Speed ${v}×` : 'Pause'; b.onclick = () => setPace(v); pace.append(b); return b; });
  const ear = el('button', 'ear', mark('M6 10 L11 10 L17 5 L17 21 L11 16 L6 16 Z M21 9 Q24.5 13 21 17')); ear.title = 'Sound'; ear.onclick = () => { sound.toggle(); drawPace(); }; pace.append(ear);
  function setPace(v) { if (v) paused = v; h.setSpeed(v); drawPace(); }
  function drawPace() { speeds.forEach(([v], i) => paceButtons[i].classList.toggle('on', h?.speed === v)); ear.classList.toggle('on', !sound.muted); }

  const wall = createWall(root, { view, act: (id, a) => h.act(id, a), sound, sim: () => sim });

  // ----- notes in charcoal -----
  function note(text) {
    const n = el('p', '', text);
    notes.append(n);
    while (notes.children.length > (view.layout.tall ? 2 : 3)) notes.firstChild.remove();
    setTimeout(() => n.classList.add('old'), 9000); setTimeout(() => n.remove(), 12000);
  }
  const who = (m) => { const q = sim.cloth.motifs[m]; return q ? nameOf(q.g) : 'an old house'; };
  const tell = {
    reign: (e) => `${who(e.m)} holds half the loom`, medallion: (e) => `${who(e.m)} closes: a medallion`, marriage: (e) => `two rivals wed: ${who(e.m)}`,
    snap: () => 'a warp thread snaps', traveller: () => 'a traveller’s motif sits down', swarm: () => 'moths in the wool', dry: (e) => `the ${DYES[e.d].name.toLowerCase()} vat runs pale`,
    bind: (e) => (e.byHand || !sim.state.owned.includes('shears') ? '' : 'the beam is full: cut now, or it is sold'),
    caravan: () => 'a caravan is in the yard', leaves: () => 'the caravan moves on', commission: () => 'the order is met, paid double',
  };

  // ----- tickets for what can be had next -----
  let shown = '';
  function drawTickets() {
    const s = sim.state, next = UNLOCKS.filter((u) => !s.owned.includes(u[0])).slice(0, view.layout.tall || s.caravan ? 1 : 2);
    if (!next.length && s.nails < NAILS) next.push(['nail', 'A nail', sim.price('nail')]);
    const key = next.map((u) => u[0] + u[2]).join();
    if (key !== shown) {
      shown = key; tickets.replaceChildren(order);
      for (const [id, name, cost] of next) {
        const t = el('button', 'ticket', `<i class="eye"></i><b>${name}</b><span>${ABOUT[id]}</span><u><s></s></u><em>${fmt(cost)} silver</em>`);
        t.dataset.cost = cost;
        t.onclick = () => {
          if (!h.act(`buy:${id}`)) { t.classList.remove('no'); void t.offsetWidth; t.classList.add('no'); return; }
          sound.coin(); sound.paper(); t.classList.add('torn'); setTimeout(() => { shown = ''; drawTickets(); drawTools(true); }, 520);
        };
        tickets.append(t);
      }
    }
    for (const t of tickets.children) { if (t === order) continue; const f = Math.min(1, s.silver / t.dataset.cost); t.querySelector('s').style.width = `${f * 100}%`; t.classList.toggle('ready', f >= 1); }
  }

  // ----- tools hang on nails, samples are pinned beside them -----
  let toolKey = '';
  function drawTools(force) {
    const s = sim.state, key = [s.owned.join(), s.book.map((b) => b.g).join(), view.layout.tall].join('|');
    if (key === toolKey && !force) { const sh = tools.querySelector('.shears'); if (sh) { sh.classList.toggle('busy', !!sim.state.byHand); const left = sim.cloth.endAt ? sim.cloth.endAt + 10 - sim.cloth.rows : 0; sh.querySelector('span').textContent = left ? `${sim.state.byHand ? 'binding' : 'cut now'} ${left}` : canCut() ? 'cut' : 'not yet'; } return; }
    toolKey = key; tools.replaceChildren();
    if (s.owned.includes('shears')) {
      const b = el('button', 'tool shears', `${SHEARS}<span>cut</span>`); b.title = 'Bind off and cut the carpet';
      b.onclick = cut; tools.append(b);
    }
    if (s.owned.includes('lavender')) {
      const b = el('div', 'tool lavender', `${LAVENDER}<span>12</span>`); b.title = 'Drag onto the loom';
      dragFrom(b, () => el('div', 'tool', LAVENDER), (p) => { if (h.act('lavender', { x: p.u })) { sound.paper(); learned('lavender'); } else note(sim.state.herbs.length > 2 ? 'three bunches are enough' : 'not enough silver'); });
      tools.append(b);
    }
    if (s.owned.includes('book')) {
      const pins = el('div', 'pins');
      s.book.forEach((b, i) => {
        const m = kept(b.g), p = el('div', 'pin'); p.title = `${nameOf(m.g)}: drag onto the warp to tie it in`;
        p.append(swatch(m.tile, m.pal, view.layout.tall ? 36 : 40, colour, 40));
        dragFrom(p, () => { const g = el('div', 'pin'); g.append(swatch(m.tile, m.pal, 72, colour, 56)); return g; }, (q, big) => tie(q, i, big));
        pins.append(p);
      });
      if (!s.book.length) pins.append(el('div', 'pin empty', 'tap a motif to keep it'));
      tools.append(pins);
    }
  }
  const canCut = () => sim.open && sim.cloth.rows >= 120;
  function cut() {
    if (sim.state.byHand) return;
    if (h.act('cut')) { sound.snip(); learned('cut'); note('binding off…'); } else note('too short to cut yet');
  }
  function tie(p, slot, big) {
    const id = big && sim.state.owned.includes('great') ? 'great' : 'tie';
    if (h.act(id, { x: p.u, slot })) { sound.pluck(p.u); view.pluck(p.k, sim.state.owned.includes('mirror')); learned('tie'); note(`${nameOf(decode(sim.state.book[slot].g))} is tied in`); }
    else note(sim.state.silver < sim.price(id) ? `that takes ${sim.price(id)} silver` : 'no room to tie it here');
  }
  function dragFrom(node, make, drop) {
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); closePop();
      const g = make(), great = sim.state.owned.includes('great') && node.classList.contains('pin'); let moved = false;
      ghost.replaceChildren(g);
      const move = (q) => { moved = true; ghost.style.transform = `translate(${q.clientX}px,${q.clientY}px)`; ghost.classList.add('on'); const p = view.pick(q.clientX, q.clientY); ghost.classList.toggle('great', great && q.shiftKey); view.hover(p.u >= 0 && p.u <= 1 ? p.k : -9); };
      const up = (q) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        ghost.classList.remove('on'); view.hover(-9);
        const p = view.pick(q.clientX, q.clientY);
        if (!moved) { note(great ? 'drag it onto the warp; hold shift, or drop it low, for the great knot' : 'drag it onto the loom'); return; }
        if (p.u > 0.02 && p.u < 0.98) drop(p, great && (q.shiftKey || p.s > 40));
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }

  // ----- a swing ticket tied to the thing you touched -----
  let tied = null;
  function closePop() { pop.classList.remove('on'); string.replaceChildren(); tied = null; }
  function openPop(x, y, body, anchor, refresh) {
    pop.replaceChildren(el('i', 'eye'), ...body); pop.classList.add('on');
    const r = pop.getBoundingClientRect(), left = x > view.size.w / 2 ? x - r.width - 46 : x + 46;
    const px = Math.min(view.size.w - r.width - 8, Math.max(8, left)), py = Math.min(view.size.h - r.height - 10, Math.max(8, y - 30));
    pop.style.transform = `translate(${px}px,${py}px) rotate(${x > view.size.w / 2 ? 1.2 : -1.2}deg)`;
    tied = { px, py, w: r.width, anchor, refresh, at: 0, x, y };
  }
  function drawString() {
    if (!tied) return;
    const [ax, ay] = tied.anchor(), ex = tied.px + tied.w / 2, ey = tied.py + 13;
    string.innerHTML = `<path d="M${ax} ${ay} Q${(ax + ex) / 2} ${Math.max(ay, ey) + 26} ${ex} ${ey}" /><circle cx="${ax}" cy="${ay}" r="3.5"/>`;
  }
  const tally = (label, v, text, bad) => `<div class="tally${bad ? ' bad' : ''}"><span>${label}</span><q>${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(v * 10) ? 'f' : ''}"></i>`).join('')}</q><em>${text}</em></div>`;

  /** Who the house is gaining on and who is gaining on it. */
  function war(m) {
    const seats = sim.cloth.seats, win = new Set(), lose = new Set(), hold = new Set();
    sim.pushes().forEach((f, i) => { const l = seats[i].m, r = seats[i + 1].m; if (l !== m && r !== m) return; const other = who(l === m ? r : l); (f.dir ? ((f.dir > 0) === (l === m) ? win : lose) : hold).add(other); });
    const say = (set, t) => (set.size ? ` ${t} ${[...set].slice(0, 2).join(' and ')}.` : '');
    return say(win, 'Gaining on') + say(lose, 'Giving way to') + (win.size + lose.size < 2 ? say(hold, 'At peace with') : '');
  }
  function aboutMotif(x, y, p) {
    const sy = (sim.cloth.rows - 1 - Math.floor(sim.cloth.rows - 1 + view.beat - p.s)) / 255, q = sim.look(p.u, sy);
    if (!q) return note('that piece is cut already');
    const row = q.row, k = p.k, anchor = () => view.place(k, sim.cloth.rows - 1 + view.beat - row - 0.5);
    if (q.hole && Math.hypot(q.hole[0] - row, q.hole[1] - k) < 6) {
      if (h.act('darn', { x: q.hole[1] / (W - 1), y: (sim.cloth.rows - 1 - q.hole[0]) / 255 })) { note('darned'); sound.paper(); }
      return;
    }
    if (q.border || q.m === 255) {
      const f = sim.pushes().sort((a, b) => Math.abs(a.x - p.u) - Math.abs(b.x - p.u))[0];
      const t = q.border ? ['The border', 'New for each carpet. It takes its colours from the house that held the loom.'] : ['A guard stripe', `Where two houses meet. It has stood ${f ? f.age : 0} rows; the longer it stands the wider and harder it grows.${sim.state.owned.includes('comb') ? ' Drag it near the working edge to move it.' : ''}`];
      return openPop(x, y, [el('b', '', t[0]), el('p', '', t[1])], anchor);
    }
    const m = q.motif, pic = swatch(m.tile, m.pal, 92, colour, 64), head = el('div', 'head'), body = el('div'), row1 = el('div', 'stubs');
    head.append(pic, el('div', '', `<b>${nameOf(m.g)}</b><p>${blazon(m.g)}<br>${m.gen ? `${m.gen}${m.gen === 1 ? 'st' : m.gen === 2 ? 'nd' : m.gen === 3 ? 'rd' : 'th'} generation` : 'founder'}${m.par >= 0 && sim.cloth.motifs[m.par] ? `<br>child of ${nameOf(sim.cloth.motifs[m.par].g)}` : ''}</p>`));
    const fill = () => {
      const o = sim.state.houses.find((z) => z.m === q.m);
      if (!o) { body.innerHTML = '<p>Gone from the loom.</p>'; return; }
      const big = o.w ?? 0, mood = Math.max(0, 1 - Math.max(0, o.b) / 1.1), live = sim.weigh(q.m);
      body.innerHTML = tally('Weaver', mood, o.b < 0 ? 'delighted' : mood > 0.65 ? 'content' : mood > 0.35 ? 'tiring' : 'sick of it', mood < 0.35) + tally('Dye', live.ink, live.ink > 0.75 ? 'deep' : live.ink > 0.5 ? 'thinning' : 'pale', live.ink < 0.5)
        + tally('Stands out', live.standout, live.standout > 0.45 ? 'yes' : 'lost among its like', live.standout < 0.25) + tally('Whole', 1 - Math.min(1, o.wear), o.wear > 0.3 ? 'moth-eaten' : 'sound', o.wear > 0.3)
        + `<p class="fine">Holds ${Math.round(big * 100)}% of the loom.${war(q.m)}</p>`;
    };
    fill();
    if (sim.state.owned.includes('book')) { const b = el('button', 'stub', 'Keep the motif'); b.onclick = () => { note(h.act('keep', { x: p.u, y: (sim.cloth.rows - 1 - row) / 255 }) ? 'pinned beside the loom' : 'already pinned'); learned('keep'); closePop(); sound.paper(); }; row1.append(b); }
    if (sim.state.owned.includes('silk')) { const b = el('button', 'stub', `Work in silk, ${sim.price('silk')}`); b.onclick = () => { const seat = sim.seatOf(q.m); note(seat !== null && h.act('silk', { x: seat }) ? 'silk from here on' : 'not now'); closePop(); }; row1.append(b); }
    openPop(x, y, [head, body, row1], anchor, fill);
  }
  function aboutDye(d) {
    const s = sim.state, [vx, vy] = d ? view.vatSpot(d) : [80, 200];
    if (tied?.dye === d) { pour(d); return; }
    const body = el('div'), stub = el('button', 'stub', '');
    stub.onclick = () => pour(d);
    const fill = () => {
      const D = Math.min(1, s.dyes[d]), P = s.plants[d];
      body.innerHTML = tally('Vat', D, D > 0.85 ? 'brimming, and going off' : D > 0.7 ? 'strong' : D > 0.4 ? 'thinning' : 'nearly spent', D < 0.3) + (d === 6 ? '<p class="fine">Only the caravan brings more.</p>' : d === 5 ? '<p class="fine">Draws on weld and indigo as well.</p>' : tally('Plants', P, P > 0.7 ? 'thick' : P > 0.35 ? 'cut back' : 'bare', P < 0.35)) + tally('Alum', s.alum, s.alum > 0.45 ? 'enough' : 'short: moths thrive', s.alum < 0.25);
      stub.textContent = s.dyes[d] >= 1 ? 'The vat is full' : `Pour in more, ${sim.price('pour', d)} silver`;
    };
    fill();
    openPop(vx, vy - 90, [el('b', '', DYES[d].name), el('p', '', `From ${DYES[d].from}. The more it is worn, the weaker the bath, and pale houses lose ground.`), body, stub], () => { const [x, y] = view.vatSpot(d); return [x, y]; }, fill);
    tied.dye = d;
  }
  function pour(d) { if (h.act('pour', { d })) { view.stir(d); sound.pour(); learned('pour'); tied?.refresh?.(); } else note(sim.state.dyes[d] >= 1 ? 'the vat is full' : 'not enough silver'); }
  function aboutTension(x, y) {
    const body = el('div'), fill = () => { const T = sim.state.tension; body.innerHTML = tally('Pull', T, T > 0.6 ? 'about to snap' : T > 0.4 ? 'taut' : 'easy', T > 0.6); };
    fill();
    openPop(x, y + 20, [el('b', '', 'The warp'), el('p', '', 'A house that spreads too wide drags the threads together. When one snaps, something new opens in the gap. Plucking pulls too.'), body], () => [x, y], fill);
  }
  function aboutMoth(x, y) { openPop(x, y, [el('b', '', 'Clothes moth'), el('p', '', 'Lays in pale and poorly dyed wool. Alum in the dye bath keeps it off. Tap a hole to darn it.'), el('div', '', tally('Moths', sim.state.moths, sim.state.moths > 0.4 ? 'a plague' : 'a few', sim.state.moths > 0.4))], () => [x, y]); }

  // ----- touching the loom -----
  const canvas = document.getElementById('scene'), fingers = new Map();
  let press = null, pinch = null;
  const zoneOf = (p) => (p.u < 0 || p.u > 1 ? 'room' : p.y > view.layout.beam - view.layout.beamR ? 'beam' : p.y > view.layout.beam - view.layout.beamR - 0.125 ? 'rod' : p.s < -0.5 ? 'warp' : p.s < view.shown ? 'cloth' : 'room');
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.want.zoom, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; press = null; return; }
    const p = view.pick(e.clientX, e.clientY), zone = zoneOf(p);
    press = { x: e.clientX, y: e.clientY, p, zone, mode: '', path: 0 };
    if (sim.state.owned.includes('comb') && zone === 'cloth' && p.s < 45) { const f = sim.pushes().filter((q) => Math.abs(q.x - p.u) * W < 11).sort((a, b) => Math.abs(a.x - p.u) - Math.abs(b.x - p.u))[0]; if (f) { press.mode = 'comb'; press.from = f.x; } }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) {
      const was = fingers.get(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; view.zoomTo((pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d, x, y); view.pan(x - pinch.x, y - pinch.y); pinch.x = x; pinch.y = y; return; }
      if (press) {
        press.path += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
        if (press.mode !== 'comb' && press.path > 7) { press.mode = press.zone === 'warp' && sim.state.owned.includes('shears') ? 'slash' : 'pan'; }
        if (press.mode === 'pan') { view.pan(e.clientX - was[0], e.clientY - was[1]); canvas.style.cursor = 'grabbing'; }
      }
    }
    const p = view.pick(e.clientX, e.clientY), zone = zoneOf(p);
    view.hover(zone === 'warp' && e.pointerType === 'mouse' ? p.k : -9);
    if (!press && e.pointerType === 'mouse') canvas.style.cursor = zone === 'warp' || zone === 'cloth' || zone === 'beam' || view.vatAt(e.clientX, e.clientY) ? 'pointer' : 'default';
    if (!press && sim?.state.owned.includes('comb') && zone === 'cloth' && p.s < 45 && sim.pushes().some((q) => Math.abs(q.x - p.u) * W < 9)) canvas.style.cursor = 'ew-resize';
  });
  const lift = (e) => {
    fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) pinch = null; return; }
    const q = press; press = null; canvas.style.cursor = '';
    if (!q || e.type === 'pointercancel') return;
    const p = view.pick(e.clientX, e.clientY);
    if (q.mode === 'comb' && Math.abs(p.u - q.from) * W > 4) { if (h.act('comb', { x: q.from, x2: p.u })) { sound.beat(); learned('comb'); note(`the border leans ${p.u > q.from ? 'right' : 'left'}`); } else note('let it settle first'); return; }
    if (q.mode === 'slash') { if (Math.abs(p.u - q.p.u) > 0.35) cut(); return; }
    if (q.mode === 'pan') return;
    if (tied && !tied.dye) { closePop(); if (q.zone !== 'warp') return; }
    const vat = view.vatAt(e.clientX, e.clientY);
    if (vat) return aboutDye(vat);
    closePop();
    const hank = view.hankAt(e.clientX, e.clientY);
    if (hank) return hank === 8 ? openPop(e.clientX, e.clientY, [el('b', '', 'Ivory'), el('p', '', 'Undyed wool. There is always more, and the moths like it best.')], () => [e.clientX, e.clientY]) : aboutDye(hank);
    if (view.mothAt(e.clientX, e.clientY)) return aboutMoth(e.clientX, e.clientY);
    if (q.zone === 'warp') {
      if (h.act('pluck', { x: p.u })) { sound.pluck(p.u); view.pluck(p.k, sim.state.owned.includes('mirror')); learned('pluck'); }
      else note(!sim.open ? 'the end border is being tied' : sim.state.row - sim.state.plucked < 6 ? 'let the warp settle' : 'no room for anything new here');
    } else if (q.zone === 'cloth') aboutMotif(e.clientX, e.clientY, p);
    else if (q.zone === 'beam') aboutMotif(e.clientX, e.clientY, { ...p, s: view.beat + 0.5 });
    else if (q.zone === 'rod') aboutTension(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomTo(view.want.zoom * Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { if (zoneOf(view.pick(e.clientX, e.clientY)) !== 'warp') { closePop(); view.zoomTo(view.want.zoom > 1.3 ? 1 : 3.4, e.clientX, e.clientY); } });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPace(h.speed ? 0 : paused); }
    if ('123'.includes(e.key)) setPace([1, 3, 12][e.key - 1]);
    if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('bare');
    if (e.key === 'm' || e.key === 'M') { sound.toggle(); drawPace(); }
    if (e.key === 'Escape') { closePop(); wall.close(); }
  });

  // ----- the shears cross the warp, then the carpet comes down -----
  const blades = el('div', 'blades', SHEARS); root.append(blades);
  let shearing = null, snips = 0;
  function shear(piece) { if (wall.busy) return note(`No. ${piece.id} is on the wall`); shearing = { piece, t: 0 }; snips = 0; blades.classList.add('on'); closePop(); }
  function crossing(dt) {
    if (!shearing) return;
    shearing.t += dt / 1.7;
    const f = Math.min(1, shearing.t), [x, y] = view.place(-6 + f * (W + 26), 2);
    blades.style.transform = `translate(${x}px,${y}px) rotate(90deg)`; blades.style.setProperty('--gape', `${7 + 7 * Math.cos(f * 44)}deg`);
    if (f * 7 > snips) { snips++; if (snips % 2) sound.snip(); view.pluck(f * W); }
    if (f >= 1) { const p = shearing.piece; shearing = null; blades.classList.remove('on'); wall.present(p); }
  }

  // ----- hints, one at a time, only until learned -----
  function guide() {
    const s = sim.state, [wx, wy] = view.place(W * 0.5, -8);
    const say = !hinted.pluck ? ['pluck a warp thread and see what opens', wx, wy, 'warp'] : s.owned.includes('book') && !hinted.keep ? ['tap a motif you like, and keep it', ...view.place(W * 0.5, 60), 'cloth'] : null;
    if (!say || wall.busy || shearing || h.catchup || view.want.zoom > 1.2 || tied) { hint.classList.remove('on'); return; }
    hint.textContent = say[0]; hint.style.transform = `translate(${say[1]}px,${say[2]}px) translate(-50%,-50%)`; hint.classList.add('on');
  }

  let beatDue = false, purseText = '', wallText = '', lastRow = -1, before = null, tickAt = 0;
  return {
    before(host) { h = host; sim = host.sim; },
    after(host, { now, dt }) {
      const s = sim.state;
      root.classList.toggle('tall', !!view.layout.tall);
      if (host.catchup) {
        before ??= { cuts: s.cuts, silver: s.silver, row: s.row };
        away.classList.add('on');
        away.innerHTML = `<b>The loom kept on</b><u><s style="width:${(100 * host.catchup.done) / host.catchup.total}%"></s></u>`;
        return;
      }
      if (before) {
        away.classList.remove('on');
        const c = s.cuts - before.cuts, v = Math.floor(s.silver - before.silver);
        if (c > 0 && !new URLSearchParams(location.search).has('warp')) note(`while you were away: ${NUM[c] ?? c} carpet${c > 1 ? 's' : ''} off the loom, ${fmt(v)} silver`);
        before = null; drawPace();
      }
      if (lastRow < 0) drawPace();
      if (s.row !== lastRow && host.speed) { if (lastRow >= 0) beatDue = true; lastRow = s.row; }
      if (beatDue && view.beat > 0.5) { beatDue = false; if (host.speed < 6 || s.row % 3 === 0) sound.beat(); }
      const silver = fmt(s.silver), pt = silver + view.layout.tall;
      if (pt !== purseText) { purseText = pt; purse.replaceChildren(woven(['SILVER', silver], { ground: 1, thread: 0, trim: 3, scale: view.layout.tall ? 1.6 : 2.1, width: 46 })); }
      const wt = `${s.wall.length}/${sim.hooks}/${view.layout.tall}/${s.owned.includes('shears')}`;
      if (wt !== wallText) { wallText = wt; wallTag.replaceChildren(woven(['THE WALL', `${s.wall.length} OF ${sim.hooks}`], { ground: 2, thread: 0, trim: 3, scale: view.layout.tall ? 1.6 : 2.1, width: 46 })); wallTag.classList.toggle('empty', !s.owned.includes('shears')); }
      if (now - tickAt > 0.25) {
        tickAt = now; drawTickets(); drawTools(); guide(); tied?.refresh?.();
        const c = s.caravan;
        order.hidden = !c;
        if (c) { const t = `<i class="eye"></i><b>Wanted</b><span>${c.hue ? 'A' : 'An'} ${HUES[c.hue]} carpet of ${c.rows} rows or more. The caravan pays double.</span><em>leaves in ${Math.max(0, c.until - s.row)} rows</em>`; if (order.innerHTML !== t) order.innerHTML = t; }
      }
      crossing(dt); drawString();
      root.classList.toggle('close', view.want.zoom > 1.35);
    },
    events(list) {
      for (const e of list) {
        const t = tell[e.type]?.(e); if (t) note(t);
        if (e.type === 'snap') { sound.snip(); view.pluck(e.x + 20); }
        if (e.type === 'cut') { if (e.byHand) shear(e.piece); else note(`the beam was full: sold on for ${e.paid} silver`); }
        if (e.type === 'sold') sound.coin();
      }
    },
  };
}
