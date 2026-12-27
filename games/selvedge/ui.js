// Hands and labels. Changes the loom only through h.act().
import { UNLOCKS, NAILS } from './sim.js';
import { nameOf, blazon, decode } from './motif.js';
import { W, LONGEST, AHEAD } from './cloth.js';
import { woven, card, swatch } from './labels.js';
import { dyeColour } from './wool.js';
import { createWall } from './wall.js';
import { createTravel, canTravel, sample, PLACES } from './travel.js';
import { el, fmt, tally, reasons, factors, marks, adviser, orderCard } from './tickets.js';
import { createSound } from './sound.js';

const ABOUT = {
  shears: 'Cut a piece yourself and it fetches its full price.', book: 'Keep a motif you like, and tie it in again.', lavender: 'Hang it on the loom. Moths go round.',
  green: 'Weld first, then indigo. One more ground.', mirror: 'Each thread you pluck is plucked across the loom too.', caravan: 'Brings cochineal, and orders that pay double.',
  comb: 'Push a border where you want it.', iron: 'The blackest black. It eats the wool that wears it.', silk: 'Have a motif worked in silk.', great: 'Tie a motif at twice its size.', nail: 'Room for one more carpet, and it earns its keep.',
};
const BLADE = '<path d="M33.5 50 L25 5 C23.5 1 20 3 20.4 8 L27 54 Z" fill="url(#fe)"/><path d="M32.4 47 L24.4 6" stroke="#d6d1c7" stroke-width=".8"/><path d="M29 52 C36 60 52 60 54 74 C55 88 41 94 37 83 C34 74 36 64 31 55" fill="none" stroke="url(#fe)" stroke-width="4.6" stroke-linecap="round"/>';
const SHEARS = `<svg viewBox="0 0 64 96"><defs><linearGradient id="fe" x1="0" x2="1"><stop offset="0" stop-color="#8f8b84"/><stop offset=".5" stop-color="#524d48"/><stop offset="1" stop-color="#2b2724"/></linearGradient></defs><g class="a">${BLADE}</g><g class="b"><g transform="translate(63 0) scale(-1 1)">${BLADE}</g></g><circle cx="31.5" cy="51" r="3.2" fill="#2b2825"/><circle cx="30.6" cy="50" r="1.1" fill="#b7b1a6"/></svg>`;
const LAVENDER = `<svg viewBox="0 0 64 96"><g fill="none" stroke="#7d8a5e" stroke-width="1.5">${Array.from({ length: 13 }, (_, i) => `<path d="M32 4 C${32 + (i - 6) * 0.6} 30 ${32 + (i - 6) * 2.4} 50 ${32 + (i - 6) * 3.7} ${76 - Math.abs(i - 6) * 1.6}"/>`).join('')}</g><g>${Array.from({ length: 13 }, (_, i) => Array.from({ length: 6 }, (_, j) => `<ellipse cx="${32 + (i - 6) * (2.5 + j * 0.24)}" cy="${54 + j * 5.2 - Math.abs(i - 6) * 1.5}" rx="2.6" ry="3.2" fill="${['#7a649c', '#8f7ab0', '#65528a', '#a08fc0'][(i * 3 + j) % 4]}"/>`).join('')).join('')}</g><path d="M26 26 h12 M26 29 h12" stroke="#b08a52" stroke-width="2.4"/></svg>`;

const MULBERRY = `<svg viewBox="0 0 64 96"><path d="M32 4 C31 30 34 60 32 88" fill="none" stroke="#5a4630" stroke-width="2.4"/>${Array.from({ length: 9 }, (_, i) => `<path transform="translate(32 ${12 + i * 8.4}) rotate(${(i % 2 ? 1 : -1) * (48 + (i * 7) % 15)}) scale(${1.05 - i * 0.02})" d="M0 0 C11 1 11 17 0 25 C-11 17 -11 1 0 0 Z M0 0 L0 23" fill="${['#5f7f35', '#6f8f3c', '#4f6f2f'][i % 3]}" stroke="#3f5a26" stroke-width=".9"/>`).join('')}</svg>`;

const sayAge = (n) => (n < 60 ? `${n} rows` : `${Math.round(n / 10) * 10} rows`);
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export function createUI(view) {
  const root = document.getElementById('ui'), sound = createSound();
  let h = null, sim = null, paused = 1, hinted = {};
  document.documentElement.style.setProperty('--card', `url(${card()})`);
  document.documentElement.style.setProperty('--card2', `url(${card([222, 190, 160])})`);
  try { hinted = JSON.parse(localStorage.getItem('selvedge:hints')) ?? {}; } catch { /* storage blocked */ }
  const learned = (k) => { if (!hinted[k]) { hinted[k] = 1; try { localStorage.setItem('selvedge:hints', JSON.stringify(hinted)); } catch { /* storage blocked */ } } };
  const colour = (d) => dyeColour(d, 0.9, sim.world), owns = (id) => sim.state.owned.includes(id);

  // ----- fixed pieces -----
  const purse = el('div', 'sewn purse'), wallTag = el('button', 'sewn walltag'), pace = el('div', 'pace'), notes = el('div', 'notes'), marksOnCloth = el('div', 'captions'), next = el('div', 'next'), piece = el('div', 'piece'), tools = el('div', 'tools'), order = el('button', 'ticket order'), pop = el('div', 'pop'), string = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), ghost = el('div', 'ghost'), hint = el('div', 'hint'), away = el('div', 'away'), loomTicket = el('button', 'ticket loom');
  string.setAttribute('class', 'string');
  piece.append(loomTicket, tools);
  root.append(marksOnCloth, purse, wallTag, pace, notes, next, piece, string, pop, hint, ghost, away);
  wallTag.title = 'The wall of carpets';
  wallTag.onclick = () => { sound.paper(); wall.open(); };
  const mark = (d) => `<svg viewBox="0 0 34 26"><path d="${d}"/></svg>`;
  const speeds = [[0, mark('M13 5 L12.4 21 M21.6 5.4 L21 20.6')], [1, mark('M13 5 L21 13 L12.6 21')], [3, mark('M8.6 5 L16 13 L8 21 M18 5.4 L25.6 13 L17.6 20.8')], [12, mark('M4 5 L11.4 13 L4 21 M13 5.4 L20.4 13 L12.6 21 M22 5 L29.6 13 L21.8 20.8')]];
  const paceButtons = speeds.map(([v, t]) => { const b = el('button', '', t); b.title = v ? `Speed ${v}×` : 'Pause'; b.onclick = () => setPace(v); pace.append(b); return b; });
  const ear = el('button', 'ear', mark('M6 10 L11 10 L17 5 L17 21 L11 16 L6 16 Z M21 9 Q24.5 13 21 17')); ear.title = 'Sound'; ear.onclick = () => { sound.toggle(); drawPace(); }; pace.append(ear);
  function setPace(v) { if (v) paused = v; h.setSpeed(v); drawPace(); }
  function drawPace() { speeds.forEach(([v], i) => paceButtons[i].classList.toggle('on', h?.speed === v)); ear.classList.toggle('on', !sound.muted); }

  const act = (id, a) => h.act(id, a), wall = createWall(root, { view, act, sound, sim: () => sim }), travel = createTravel(root, { act, sound, sim: () => sim });

  // ----- chalk: on the floor for the shop, on the cloth for what happens there -----
  function note(text) {
    if (!text) return;
    const same = [...notes.children].find((n) => n.textContent === text);
    if (same) { same.classList.remove('old', 'again'); void same.offsetWidth; same.classList.add('again'); clearTimeout(same.fade); clearTimeout(same.end); linger(same); return; }
    const n = el('p', '', text);
    notes.append(n); linger(n);
    while (notes.children.length > 2) notes.firstChild.remove();
  }
  function linger(n) { n.fade = setTimeout(() => n.classList.add('old'), 6500); n.end = setTimeout(() => n.remove(), 9000); }
  const who = (m) => { const q = sim.cloth.motifs[m]; return q ? nameOf(q.g) : 'an old house'; };
  let captions = [];
  /** Chalk beside the spot on the cloth where something happened; it goes down with the row. */
  function caption(text, x, mine) {
    const k = sim.cloth.side + (sim.cloth.ring ? ((x % sim.cloth.field) + sim.cloth.field) % sim.cloth.field : x), [px] = view.place(k, 0);
    if (view.away && Math.abs(view.away(k)) > 48) return note(text);
    const n = el('p', mine ? 'mine' : '', `<i></i><span>${text}</span>`); marksOnCloth.append(n);
    captions.push({ n, k, row: sim.cloth.rows - 1 + AHEAD, cloth: sim.cloth, t: 0, long: mine ? 7 : 8 });
    n.classList.toggle('left', px > view.size.w * 0.55);
    while (captions.length > 3) captions.shift().n.remove();
  }
  function drawCaptions(dt) {
    captions = captions.filter((c) => {
      c.t += dt;
      if (c.t > c.long || c.cloth !== sim.cloth) { c.n.remove(); return false; }
      const [x, y] = view.place(c.k, view.top - c.row - 0.5);
      c.n.style.transform = `translate(${x}px,${y}px)`; c.n.classList.toggle('old', c.t > c.long - 1.5);
      return true;
    });
  }
  const seat = (m) => { const u = sim.seatOf(m); return u === null ? null : u * (W - 1) - sim.cloth.side; };
  const at = (e, m = e.m) => (e.x !== undefined ? e.x : seat(m));
  const big = {
    crown: (e) => `${who(e.by)} sets a medallion`, marriage: () => 'two rivals wed', snap: () => 'a thread snaps', traveller: () => 'a stranger’s pattern comes in', revival: (e) => `${who(e.m)} is remembered`,
    return: (e) => (e.was ? `${nameOf(decode(e.was))} comes back from the road, changed` : 'a pattern comes back changed'), reign: (e) => `${who(e.m)} holds half the loom`, pact: (e) => `${who(e.a)} and ${who(e.b)} stand together against this one`,
    medallion: (e) => (e.crown ? 'the medallion closes' : ''),
  };
  const tell = {
    swarm: () => (sim.world === 'ikat' ? 'more silkworms than leaves' : 'moths in the wool'), dry: (e) => `${sim.dyes[e.d].name.toLowerCase()} is running out`, parting: (e) => `${who(e.a)} and ${who(e.b)} part ways`,
    caravan: () => 'a caravan is in the yard', leaves: () => 'the caravan moves on', commission: (e) => `the order is met: ${e.pays} times the price`,
  };

  // ----- tickets on the left: the order, and what silver can do next -----
  let shown = '';
  function drawNext() {
    const s = sim.state, u = UNLOCKS.find((q) => !s.owned.includes(q[0])), list = u ? [u] : [];
    if (!u && s.nails < NAILS) list.push(['nail', 'A nail', sim.price('nail')]);
    if (canTravel(s)) list.push(['road', s.been.length > 1 ? 'The road' : 'Go along', 0]);
    if (owns('caravan') && s.caravan) { const html = orderCard(sim, sim.appraise(), view.layout.tall); order.hidden = false; if (order.innerHTML !== html) order.innerHTML = html; } else order.hidden = true;
    if (view.layout.tall && list.length > 1 && !order.hidden) list.shift();
    const key = list.map((q) => q[0] + q[2]).join();
    if (key !== shown) {
      shown = key; next.replaceChildren(order);
      for (const [id, name, cost] of list) {
        const t = el('button', 'ticket', `<i class="eye"></i><b>${name}</b><span>${id === 'road' ? 'Other looms stand along the caravan’s road.' : ABOUT[id]}</span>${id === 'road' ? '<em>choose a loom</em>' : `<u><s></s></u><em>${fmt(cost)} silver</em>`}`);
        t.dataset.cost = cost; t.dataset.id = id;
        t.onclick = () => {
          closePop();
          if (id === 'road') { sound.paper(); travel.open(); return; }
          if (!h.act(`buy:${id}`)) { t.classList.remove('no'); void t.offsetWidth; t.classList.add('no'); note(`${fmt(cost - sim.state.silver + 1)} silver short`); return; }
          sound.coin(); sound.paper(); t.classList.add('torn'); setTimeout(() => { shown = ''; drawNext(); drawTools(true); }, 520);
        };
        next.append(t);
      }
    }
    for (const t of next.children) { if (t === order) continue; const f = t.dataset.id === 'road' ? 0 : Math.min(1, s.silver / t.dataset.cost), bar = t.querySelector('s'); if (bar) bar.style.width = `${f * 100}%`; t.classList.toggle('ready', f >= 1); }
  }

  order.onclick = () => {
    const r = order.getBoundingClientRect(), body = el('div', 'ticket order'), fill = () => { body.innerHTML = orderCard(sim, sim.appraise()); };
    if (!view.layout.tall || !sim.state.caravan) return;
    fill(); openPop(r.left + r.width / 2, r.top, [body], () => { const q = order.getBoundingClientRect(); return [q.left + q.width / 2, q.top + 8]; }, () => (sim.state.caravan ? fill() : closePop()));
  };

  // ----- tickets on the right: the piece on the loom, and the tools -----
  const advise = adviser();
  function drawPiece() {
    loomTicket.hidden = !owns('shears');
    if (loomTicket.hidden) return;
    const a = sim.appraise(), [text, tone] = advise(sim, a), f = factors(a), f2 = f.slice(0, view.layout.tall ? 0 : 3);
    const html = `<i class="eye"></i><b>On the loom</b><strong>${fmt(a.value)} silver</strong><u><s style="width:${Math.min(100, (100 * sim.cloth.rows) / LONGEST).toFixed(0)}%"></s></u>${f2.length ? `<ul>${f2.map(marks).join('')}</ul>` : ''}<em>${text}</em>`;
    if (loomTicket.innerHTML !== html) loomTicket.innerHTML = html;
    loomTicket.classList.toggle('now', tone === 'now');
  }
  loomTicket.onclick = () => {
    const r = loomTicket.getBoundingClientRect(), body = el('div'), stub = el('button', 'stub main', 'Cut it now'), fill = () => {
      const a = sim.appraise(), f = factors(a);
      body.innerHTML = `<p>${a.rows} rows long: ${Math.round(a.parts.length)} silver for the length alone. Then:</p><ul class="marks">${f.map(marks).join('') || '<li>nothing to speak of yet</li>'}</ul><p class="fine">${owns('caravan') ? 'What you sell is copied elsewhere, and comes back.' : 'On the wall it earns a wage. Sold, it pays at once.'}</p>`;
      stub.disabled = !sim.cuttable && !sim.cloth.endAt;
    };
    fill(); stub.onclick = () => { closePop(); cut(); };
    openPop(r.left - 8, r.top + 60, [el('b', '', 'What it would fetch'), body, stub], () => { const q = loomTicket.getBoundingClientRect(); return [q.left + 8, q.top + 14]; }, fill);
  };
  let toolKey = '';
  function drawTools(force) {
    const s = sim.state, key = [s.owned.join(), s.book.map((b) => b.g).join(), view.layout.tall, sim.world].join('|');
    const sh = tools.querySelector('.shears');
    if (key === toolKey && !force) { if (sh) { sh.classList.toggle('busy', !sim.cuttable && !sim.cloth.endAt); sh.classList.toggle('now', loomTicket.classList.contains('now')); } return; }
    toolKey = key; tools.replaceChildren();
    if (owns('shears')) { const b = el('button', 'tool shears', `${SHEARS}<span>cut</span>`); b.title = 'Bind off and cut'; b.onclick = cut; tools.append(b); }
    if (owns('lavender')) {
      const silk = sim.world === 'ikat', b = el('div', 'tool lavender', `${silk ? MULBERRY : LAVENDER}<span>${sim.price('lavender')}</span>`); b.title = silk ? 'Leaves for the silkworms: drag onto the loom' : 'Drag onto the loom: moths go round';
      dragFrom(b, () => el('div', 'tool', silk ? MULBERRY : LAVENDER), (p) => { if (h.act('lavender', { x: p.u })) { sound.paper(); learned('lavender'); } else note(sim.state.herbs.length > 2 ? 'three bunches are enough' : 'not enough silver'); });
      tools.append(b);
    }
    if (owns('book')) {
      const pins = el('div', 'pins');
      s.book.forEach((b, i) => {
        const name = nameOf(decode(b.g)), p = el('div', 'pin'); p.title = `${name}: drag onto the warp to tie it in, ${sim.price('tie')} silver`;
        p.append(sample(b.g, sim.world, view.layout.tall ? 38 : 40, 40));
        dragFrom(p, () => { const g = el('div', 'pin'); g.append(sample(b.g, sim.world, 72, 56)); return g; }, (q, great) => tie(q, i, great));
        pins.append(p);
      });
      if (!s.book.length) pins.append(el('div', 'pin empty', 'tap a motif to keep it'));
      tools.append(pins);
    }
  }
  function cut() {
    if (sim.state.byHand) return;
    if (h.act('cut')) { sound.snip(); learned('cut'); note('binding off'); } else note(`${Math.max(1, 2 * sim.cloth.margin + 60 - sim.cloth.rows)} rows more before it can be cut`);
  }
  function tie(p, slot, great) {
    const id = great && owns('great') ? 'great' : 'tie';
    if (h.act(id, { x: p.u, slot })) { sound.pluck(p.u); view.pluck(p.k, owns('mirror')); learned('tie'); }
    else note(sim.state.silver < sim.price(id) ? `that takes ${sim.price(id)} silver` : sim.open ? 'no room to tie it there' : 'the end border is being tied');
  }
  function dragFrom(node, make, drop) {
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); closePop();
      const g = make(), great = owns('great') && node.classList.contains('pin'); let moved = false;
      ghost.replaceChildren(g);
      const move = (q) => { moved = true; ghost.style.transform = `translate(${q.clientX}px,${q.clientY}px)`; ghost.classList.add('on'); const p = view.pick(q.clientX, q.clientY); ghost.classList.toggle('great', great && q.shiftKey); view.hover(p.u >= 0 && p.u <= 1 ? p.k : -9); };
      const up = (q) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        ghost.classList.remove('on'); view.hover(-9);
        const p = view.pick(q.clientX, q.clientY);
        if (!moved) { note(great ? 'drag it onto the warp; drop it low for the great knot' : 'drag it onto the loom'); return; }
        if (p.u > 0 && p.u < 1) drop(p, great && (q.shiftKey || p.s > 40));
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }

  // ----- a swing ticket tied to the thing you touched -----
  let tied = null;
  function closePop() { pop.classList.remove('on'); string.replaceChildren(); tied = null; view.still = false; }
  pop.addEventListener('pointerdown', () => { if (tied) tied.age = -8; });
  function openPop(x, y, body, anchor, refresh) {
    pop.replaceChildren(el('i', 'eye'), ...body); pop.classList.add('on'); view.still = true;
    const r = pop.getBoundingClientRect(), { w, h: H } = view.size, tall = view.layout.tall, right = x < w / 2, tilt = right ? -1 : 1;
    let px = right ? x + 78 : x - r.width - 78, py = y - r.height * 0.42;
    if (tall) { px = Math.min(w - r.width - 10, Math.max(10, x - r.width / 2)); py = y > H * 0.45 ? y - r.height - 46 : y + 46; }
    px = Math.min(w - r.width - 10, Math.max(10, px)); py = Math.min(H - r.height - 12, Math.max(tall ? 62 : 12, py));
    pop.style.transform = `translate(${px}px,${py}px) rotate(${tilt}deg)`;
    tied = { px, py, w: r.width, anchor, refresh, age: 0 };
  }
  function drawString(dt) {
    if (!tied) return;
    if ((tied.age += dt) > 14) return closePop();
    const [ax, ay] = tied.anchor(), ex = tied.px + tied.w / 2, ey = tied.py + 13;
    if (ay > view.size.h + 20) return closePop();
    string.innerHTML = `<path d="M${ax} ${ay} Q${(ax + ex) / 2} ${Math.max(ay, ey) + 26} ${ex} ${ey}" /><circle cx="${ax}" cy="${ay}" r="5"/>`;
  }

  /** Who the house is gaining on and who is gaining on it. */
  function war(m) {
    const win = new Set(), lose = new Set(), hold = new Set();
    for (const f of sim.pushes()) { if (f.l !== m && f.r !== m) continue; const other = who(f.l === m ? f.r : f.l); (f.dir ? ((f.dir > 0) === (f.l === m) ? win : lose) : hold).add(other); }
    const say = (set, t) => (set.size ? ` ${t} ${[...set].slice(0, 2).join(' and ')}.` : '');
    return say(win, 'Runs over') + say(lose, 'Gives way to') + (win.size + lose.size < 2 ? say(hold, 'At a standstill with') : '');
  }
  const rowUnder = (p) => Math.floor(view.top - p.s - (sim.cloth.ring ? p.k / sim.cloth.field : 0));
  function aboutMotif(x, y, p, row = rowUnder(p)) {
    const down = (sim.cloth.rows - 1 - row) / 255, q = sim.look(p.u, down);
    if (row < 0 || !q) { // an earlier piece, still on the beam
      const old = row < 0 && sim.state.wall.find((c) => c.cloth === sim.state.shed[0]);
      if (old) { sound.paper(); wall.present(old, true); } else note('that piece is sold already');
      return;
    }
    const k = p.k, anchor = () => view.place(k, view.top - row - 0.5);
    if (q.hole) {
      if (h.act('darn', { x: q.hole[1] / (W - 1), y: (sim.cloth.rows - 1 - q.hole[0]) / 255 })) { note('darned'); sound.paper(); }
      return;
    }
    if (q.border || q.m === 255 || !q.motif) {
      const f = sim.pushes().sort((a, b) => Math.abs(a.x * W - p.k) - Math.abs(b.x * W - p.k))[0];
      const t = q.border || !f ? ['The edge', 'New for each piece. It takes its colours from the house that held the loom.'] : ['A border', `${who(f.l)} and ${who(f.r)} have met here for ${sayAge(f.age)}. ${f.dir ? `${who(f.dir > 0 ? f.l : f.r)} is pushing.` : 'Neither moves.'} ${sim.world === 'home' ? 'The longer it stands, the wider and harder it grows.' : ''}${owns('comb') ? ' Drag it near the working edge to move it.' : ''}`];
      return openPop(x, y, [el('b', '', t[0]), el('p', '', t[1])], anchor);
    }
    const m = q.motif, head = el('div', 'head'), body = el('div'), row1 = el('div', 'stubs');
    head.append(swatch(m.tile, m.pal, 92, colour, 64, sim.world === 'ikat' ? 1.6 : 0), el('div', '', `<b>${nameOf(m.g)}</b><p>${blazon(m.g, sim.world)}<br>${m.gen ? `${nth(m.gen)} generation` : 'a founder'}${m.par >= 0 && sim.cloth.motifs[m.par] ? `<br>child of ${nameOf(sim.cloth.motifs[m.par].g)}` : ''}</p>`));
    const fill = () => {
      const o = sim.state.houses.find((z) => z.m === q.m), why = sim.why(q.m);
      body.innerHTML = o && why ? `${reasons(why)}<p class="fine">Holds ${Math.round((o.w ?? 0) * 100)}% of the loom.${war(q.m)}</p>` : '<p>Gone from the loom.</p>';
    };
    fill();
    if (owns('book')) { const b = el('button', 'stub main', 'Keep the motif'); b.onclick = () => { note(h.act('keep', { x: p.u, y: down }) ? 'pinned beside the loom' : 'already pinned'); learned('keep'); closePop(); sound.paper(); }; row1.append(b); }
    if (owns('silk')) { const b = el('button', 'stub', `Work in silk, ${sim.price('silk')}`); b.onclick = () => { const u = sim.seatOf(q.m); note(u !== null && h.act('silk', { x: u }) ? 'silk from here on' : 'not now'); closePop(); }; row1.append(b); }
    openPop(x, y, [head, body, row1], anchor, fill);
  }
  const STORE = { home: 'Vat', ikat: 'Bowl', round: 'Ball' };
  function aboutDye(d, x, y) {
    if (d === 8) return openPop(x, y, [el('b', '', sim.dyes[0].name), el('p', '', sim.world === 'ikat' ? 'Silk bound so tight that no bath gets in. It never runs out, and it holds against ink.' : `${sim.world === 'home' ? 'Undyed wool' : 'As it comes off the sheep'}. There is always more, and the moths like it best.`)], () => [x, y]);
    if (tied?.dye === d) { pour(d); return; }
    const s = sim.state, spot = () => view.dyeSpot(d), [vx, vy] = spot(), body = el('div'), stub = el('button', 'stub main', '');
    stub.onclick = () => pour(d);
    const less = { home: 'Every knot drinks from it, and a pale house loses ground.', ikat: 'What the last bath covers, it keeps. A thin bath covers little.', round: 'Two yarns are carried each round. When one runs low it is changed for another.' }[sim.world];
    const fill = () => {
      const D = Math.min(1, s.dyes[d]), P = s.plants[d];
      body.innerHTML = tally(STORE[sim.world], D, D > 0.85 ? 'brimming, and going off' : D > 0.7 ? 'strong' : D > 0.4 ? 'thinning' : 'nearly spent', D < 0.3) + (d === 6 ? '<p class="fine">Only the caravan brings more.</p>' : d === 5 && sim.world === 'home' ? '<p class="fine">Draws on weld and indigo as well.</p>' : tally('Growing', P, P > 0.7 ? 'thick' : P > 0.35 ? 'cut back' : 'bare', P < 0.35)) + (sim.world === 'ikat' ? '' : tally('Alum', s.alum, s.alum > 0.45 ? 'enough' : 'short: moths thrive', s.alum < 0.25));
      stub.textContent = s.dyes[d] >= 0.95 ? 'Full' : `Pour in more, ${sim.price('pour', d)} silver`;
    };
    fill();
    openPop(vx, vy - 60, [el('b', '', sim.dyes[d].name), el('p', '', `From ${sim.dyes[d].from}. ${less}`), body, stub], () => { const [a, b] = spot(); return [a, b]; }, fill);
    tied.dye = d;
  }
  function pour(d) { if (h.act('pour', { d })) { view.stir(d); sound.pour(); learned('pour'); if (tied) tied.age = 0; tied?.refresh?.(); } else note(sim.state.dyes[d] >= 0.95 ? 'it is full' : 'not enough silver'); }
  function aboutTension(x, y) {
    const body = el('div'), fill = () => { const T = sim.state.tension; body.innerHTML = tally('Pull', T, T > 0.6 ? 'about to snap' : T > 0.4 ? 'taut' : 'easy', T > 0.6); };
    fill();
    openPop(x, y + 20, [el('b', '', 'The warp'), el('p', '', `A house that spreads too wide drags the threads together. ${sim.world === 'ikat' ? 'Too few silkworms, and the thread is thin. ' : ''}When one snaps, something new opens in the gap. Plucking pulls too.`), body], () => [x, y], fill);
  }
  function aboutMoth(x, y) {
    const M = sim.state.moths, silk = sim.world === 'ikat';
    openPop(x, y, [el('b', '', silk ? 'Silk moth' : 'Clothes moth'), el('p', '', silk ? 'Its worms spin the thread and strip the mulberry. Too few, and the warp is weak. Hang leaves for them.' : 'Lays in pale and poorly dyed wool. Alum in the dye bath keeps it off. Tap a hole to darn it.'), el('div', '', silk ? tally('Worms', M, M < 0.35 ? 'too few' : 'plenty', M < 0.35) + tally('Leaves', sim.state.alum, sim.state.alum < 0.3 ? 'stripped' : 'green', sim.state.alum < 0.3) : tally('Moths', M, M > 0.4 ? 'a plague' : 'a few', M > 0.4))], () => [x, y]);
  }

  // ----- touching the loom -----
  const canvas = document.getElementById('scene'), fingers = new Map();
  let press = null, pinch = null;
  const nearEdge = (p) => p.s + view.ahead > -8 && p.s + view.ahead < 45;
  const borderAt = (p, reach) => (owns('comb') && nearEdge(p) ? sim.pushes().filter((q) => Math.abs(q.x * W - p.k) < reach).sort((a, b) => Math.abs(a.x * W - p.k) - Math.abs(b.x * W - p.k))[0] : null);
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.want.zoom, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; press = null; return; }
    const p = view.pick(e.clientX, e.clientY), zone = view.zone(p);
    press = { x: e.clientX, y: e.clientY, p, zone, mode: '', path: 0 };
    const f = zone === 'cloth' && borderAt(p, 11);
    if (f) { press.mode = 'comb'; press.from = f.x * W; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) {
      const was = fingers.get(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; view.zoomTo((pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d, x, y); view.pan(x - pinch.x, y - pinch.y); pinch.x = x; pinch.y = y; return; }
      if (press) {
        press.path += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
        if (press.mode !== 'comb' && press.path > 7) press.mode = press.zone === 'warp' && owns('shears') && !sim.cloth.ring ? 'slash' : 'pan';
        if (press.mode === 'pan') { view.pan(e.clientX - was[0], e.clientY - was[1]); canvas.style.cursor = 'grabbing'; }
      }
    }
    if (!sim) return;
    const p = view.pick(e.clientX, e.clientY), zone = view.zone(p);
    view.hover(zone === 'warp' && e.pointerType === 'mouse' ? p.k : -9);
    if (!press && e.pointerType === 'mouse') canvas.style.cursor = zone === 'cloth' && borderAt(p, 9) ? 'ew-resize' : zone !== 'room' || view.dyeAt(e.clientX, e.clientY) ? 'pointer' : 'default';
  });
  const lift = (e) => {
    fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) pinch = null; return; }
    const q = press; press = null; canvas.style.cursor = '';
    if (!q || e.type === 'pointercancel') return;
    const p = view.pick(e.clientX, e.clientY), x = e.clientX, y = e.clientY;
    if (q.mode === 'comb' && Math.abs(p.k - q.from) > 4) { if (h.act('comb', { x: q.from / (W - 1), x2: p.u })) { sound.beat(sim.world); learned('comb'); caption(`pushed ${p.k > q.from ? 'right' : 'left'}`, q.from - sim.cloth.side, true); } else note('let it settle first'); return; }
    if (q.mode === 'slash') { if (Math.abs(p.u - q.p.u) > 0.35) cut(); return; }
    if (q.mode === 'pan') return;
    const open = tied; if (open && !open.dye) { closePop(); if (q.zone !== 'warp') return; }
    const dye = view.dyeAt(x, y);
    if (dye) return aboutDye(dye, x, y);
    closePop();
    if (view.mothAt(x, y)) return aboutMoth(x, y);
    if (q.zone === 'warp') {
      if (h.act('pluck', { x: p.u })) { mine = 2; sound.pluck(p.u); view.pluck(p.k, owns('mirror')); learned('pluck'); }
      else note(!sim.open ? 'the end border is being tied' : sim.state.row - sim.state.plucked < 6 ? 'let it settle' : 'no room for anything new there');
    } else if (q.zone === 'cloth') aboutMotif(x, y, p);
    else if (q.zone === 'beam') aboutMotif(x, y, p, sim.cloth.rows - 1);
    else if (q.zone === 'rod') aboutTension(x, y);
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomTo(view.want.zoom * Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { if (view.zone(view.pick(e.clientX, e.clientY)) !== 'warp') { closePop(); view.zoomTo(view.want.zoom > 1.3 ? 1 : 3.4, e.clientX, e.clientY); } });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPace(h.speed ? 0 : paused); }
    if ('123'.includes(e.key)) setPace([1, 3, 12][e.key - 1]);
    if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('bare');
    if (e.key === 'm' || e.key === 'M') { sound.toggle(); drawPace(); }
    if (e.key === 'Escape') { closePop(); travel.close(); wall.close(); }
  });

  // ----- the shears cross the warp, then the piece comes down -----
  const blades = el('div', 'blades', SHEARS); root.append(blades);
  let shearing = null, snips = 0, mine = 0;
  function shear(p) { if (wall.busy) return note(`No. ${p.id} is on the wall`); shearing = { piece: p, t: 0 }; snips = 0; blades.classList.add('on'); closePop(); }
  function crossing(dt) {
    if (!shearing) return;
    shearing.t += dt / 1.7;
    const f = Math.min(1, shearing.t), [x0] = view.edges(), [, x1] = view.edges(), [, y] = view.place(sim.cloth.ring ? view.front : W / 2, 2);
    blades.style.transform = `translate(${x0 + f * (x1 - x0 + 90) - 20}px,${y}px) rotate(90deg)`; blades.style.setProperty('--gape', `${7 + 7 * Math.cos(f * 44)}deg`);
    if (f * 7 > snips) { snips++; if (snips % 2) sound.snip(); }
    if (f >= 1) { const p = shearing.piece; shearing = null; blades.classList.remove('on'); wall.present(p); }
  }

  // ----- hints, one at a time, only while they are needed -----
  const seen = {};
  function guide(dt) {
    const s = sim.state, mid = view.size.w / 2, y = view.place(sim.cloth.ring ? view.front : W / 2, -view.ahead)[1];
    const say = !hinted.pluck && s.cuts < 1 && !canTravel(s) ? ['pluck', sim.cloth.ring ? 'tap a needle and see what opens' : 'pluck a warp thread and see what opens', mid, y - (view.layout.tall ? 34 : 26)]
      : owns('shears') && !hinted.cut && sim.cuttable && s.cuts < 3 ? ['cut', 'cut it now, or let it gain', mid, view.size.h * (view.layout.tall ? 0.52 : 0.82)]
        : owns('book') && !hinted.keep && !s.book.length && s.cuts < 8 ? ['keep', 'tap a motif you like, and keep it', mid, view.size.h * 0.5] : null;
    if (!say || (seen[say[0]] ??= 0) > 30 || wall.busy || travel.isOpen || shearing || h.catchup || view.want.zoom > 1.2 || tied) { hint.classList.remove('on'); return; }
    seen[say[0]] += dt;
    if (hint.textContent !== say[1]) hint.textContent = say[1];
    hint.style.transform = `translate(${say[2]}px,${say[3]}px) translate(-50%,-50%)`; hint.classList.add('on');
  }

  let covered = 0, beatDue = false, purseText = '', wallText = '', lastRow = -1, before = null, tickAt = 0, place = '';
  return {
    before(host) { h = host; sim = host.sim; },
    after(host, { now, dt }) {
      const s = sim.state;
      root.classList.toggle('tall', !!view.layout.tall);
      if (place !== sim.world) { if (place) note(PLACES[sim.world].title); place = document.body.dataset.world = sim.world; shown = toolKey = ''; closePop(); }
      if (host.catchup) {
        before ??= { cuts: s.cuts, silver: s.silver, row: s.row };
        away.classList.add('on');
        away.innerHTML = `<b>The loom kept on</b><u><s style="width:${(100 * host.catchup.done) / host.catchup.total}%"></s></u>`;
        return;
      }
      if (before) {
        away.classList.remove('on');
        const c = s.cuts - before.cuts, v = Math.floor(s.silver - before.silver);
        if (c > 0 && !new URLSearchParams(location.search).has('warp')) note(`while you were away: ${c} piece${c > 1 ? 's' : ''} off the loom, ${fmt(v)} silver`);
        before = null; drawPace();
      }
      if (lastRow < 0) drawPace();
      if (s.row !== lastRow && host.speed) { if (lastRow >= 0) beatDue = true; lastRow = s.row; }
      if (beatDue && view.beat > 0.5) { beatDue = false; if (host.speed < 6 || s.row % 3 === 0) sound.beat(sim.world); }
      const silver = fmt(s.silver), pt = silver + view.layout.tall, label = { ground: 1, thread: 0, trim: 3, scale: view.layout.tall ? 1.6 : 2.1, width: 46 };
      if (pt !== purseText) { purseText = pt; purse.replaceChildren(woven(['SILVER', silver], label)); }
      const wt = `${s.wall.length}/${sim.hooks}/${view.layout.tall}/${owns('shears')}`;
      if (wt !== wallText) { wallText = wt; wallTag.replaceChildren(woven(['THE WALL', `${s.wall.length} OF ${sim.hooks}`], { ...label, ground: 2 })); wallTag.classList.toggle('empty', !owns('shears')); }
      if (now - tickAt > 0.25) { drawNext(); drawPiece(); drawTools(); guide(now - tickAt); tied?.refresh?.(); tickAt = now; }
      covered = wall.busy ? covered + dt : 0; view.covered = covered > 0.6;
      crossing(dt); drawString(dt); drawCaptions(dt); mine -= dt;
      root.classList.toggle('close', view.want.zoom > 1.35);
    },
    events(list) {
      const quick = h.speed > 3;
      for (const e of list) {
        if (tell[e.type]) note(tell[e.type](e));
        if (e.type === 'birth' && mine > 0) { const par = sim.cloth.motifs[e.m]?.par; caption(par >= 0 ? `a child of ${who(par)}` : `${who(e.m)} is tied in`, e.x, true); }
        if (e.type === 'marriage' && mine > 0) { caption(`${who(e.m)}, child of both`, e.x, true); continue; }
        if (big[e.type] && (!quick || ['reign', 'return', 'pact'].includes(e.type))) { const t = big[e.type](e), x = e.type === 'medallion' ? null : at(e); if (t) (x === null ? note(t) : caption(t, x)); }
        if (e.type === 'snap') { sound.snip(); view.pluck(e.x + sim.cloth.side); }
        if (e.type === 'cut') { if (e.byHand) shear(e.piece); else note(`the beam was full: sold on for ${e.paid} silver`); }
        if (e.type === 'sold') sound.coin();
      }
    },
  };
}
