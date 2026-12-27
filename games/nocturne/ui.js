// Hands and words. Reads the sim through the host, changes it only with h.act().
const $ = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const short = (n) => (n < 1000 ? `${Math.floor(n)}` : n < 1e5 ? `${(Math.floor(n / 100) / 10).toFixed(1)}k` : `${Math.floor(n / 1000)}k`);
const nth = (n) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][n] ?? `${n + 1}th`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

const ICONS = {
  drop: 'M12 3.5c3.2 4.6 5.4 7.6 5.4 10.7a5.4 5.4 0 0 1-10.8 0C6.600 11.100 8.800 8.100 12 3.500zM9.300 14.600c.1 1.500 1 2.500 2.300 2.800',
  pad: 'M12.300 12.600 21 9.200c1.800 3.900-2.800 8.300-9.300 8.300S2.400 14.900 2.700 11.900C3 8.800 7.200 6.700 12 6.700c2.200 0 4.200.4 5.800 1.100zM12.300 12.600 6 15.100M12.300 12.600 4.700 10.200M12.300 12.600 12.500 17.200M12.300 12.600 18 15.100',
  whistle: 'M2.800 16.400c2.400 1 4.100-.6 5.300-3.900 1.300-3.500 2.900-5.900 5-4.900 2 .9 1.300 4.300 3.100 5.300 1.700.9 3.400-1.500 5-5.600M8 18.600h.01M12.500 13.400h.01M17.400 17h.01',
  reed: 'M8.500 21C8.300 15 8.700 10 9.600 5.200M14.700 21c.3-4.700.1-8.700-.8-12M11.600 21c-.3-3-1.900-6.200-5.600-8.500M12.400 21c.6-3.300 2.700-6 6.200-7.600M9.300 9.200c-1.300-.3-1.200-5.700.6-6.300 1.500.4.900 6-.6 6.300zM13.900 11.700c-1.400 0-1.800-4.400-.5-4.900 1.400.1 2 4.700.5 4.900z',
  lantern: 'M9.300 5.700h5.400M9.300 18h5.400M9.500 5.700C5.200 8.300 5.200 15.400 9.500 18M14.500 5.700c4.300 2.600 4.300 9.700 0 12.300M12 2.300v3.400M12 18v4M7.200 9.200c3 .8 6.600.8 9.600 0M6.300 12.200c3.600.9 7.800.9 11.400 0M7.200 15.100c3 .8 6.600.8 9.600 0',
  bamboo: 'M3.200 12.800 15.800 8.600l1 2.900L4.200 15.700zM8.700 11l1 2.900M10.800 13.600V21M13.600 12.700V21M18.500 3.700v3.200M18.500 9.500v.01M20.300 5.300l-6.300-1.700',
  cricket: 'M4 15.500c2.500-3 8.500-4 12-1.700 1.700 1.100 1 3-1.200 3.200-4 .4-8 .2-10.800-1.500zM9 13.300 6 7.200 2.800 17.600M16.300 14c1.200-3.700 2.800-6 5-7.500M15.700 13.600c.3-3.700 1-6.300 2.500-8.600M11 17l1.300 2.800M14 17l1.900 2.500',
  koi: 'M3 8.200c3.200.2 4.600 2 5.500 3.500 2.600-3.600 8.200-4.600 12.500-.4-3.800 5-10 4.800-12.600 1.500C7.600 14.700 6 16.700 3 17.300c1.300-3.300 1.300-6 0-9.100zM17.300 10.700h.01M13.500 8.700c.6-1.700 2-2.500 3.800-2.600M12.400 15c.3 1.600 1.300 2.700 3 3.100',
  owl: 'M7 4.200c-.6 1.700-.9 3.300-1 4.800-.8 5.600.7 11 6 11s6.800-5.400 6-11c-.1-1.500-.4-3.100-1-4.800-.8 1.300-2.400 1.900-5 1.900S7.800 5.500 7 4.200zM9.500 8.500a1.700 1.700 0 1 0 .01 0zM14.500 8.500a1.700 1.700 0 1 0 .01 0zM12 11.600l-.6 1.400h1.200zM9 16c.7.7 1.300.7 2 0M13 16c.7.7 1.300.7 2 0M11 18c.7.7 1.300.7 2 0M4 20h16',
  rain: 'M8 3 6.500 8M13.500 3.500 12 8.500M18.700 4l-1.500 5M10.200 9.500l-1 3.200M15.500 10.500l-.8 2.700M3.500 18.200c0-1.700 3.800-2.900 8.500-2.900s8.500 1.200 8.500 2.900-3.800 2.900-8.500 2.900-8.500-1.200-8.500-2.900zM8.500 18.200c0-.7 1.600-1.200 3.500-1.200s3.500.5 3.500 1.200-1.600 1.200-3.500 1.200-3.500-.5-3.500-1.200z',
  spawn: 'M8.500 10.500a3 3 0 1 0 .01 0zM15 8.800a3 3 0 1 0 .01 0zM13.600 14.700a3 3 0 1 0 .01 0zM7.300 16.700a2.300 2.300 0 1 0 .01 0zM8.500 13.500h.01M15 11.800h.01M13.600 17.700h.01M7.300 19h.01M10.300 5.300a2 2 0 1 0 .01 0z',
  book: 'M4.500 4.200c5-.8 10 .6 15-.2v15.800c-5 .8-10-.6-15 .2zM7.500 8.700h9M7.500 12h9M7.500 15.300h9M9.300 8.700h.01M12.200 12h.01M14.900 8.700h.01M10.600 15.300h.01',
  boat: 'M2.500 13.500h19l-3.800 5.500H6.300zM12 4.500 6.800 13.500M12 4.500l5.200 9M12 4.500v9',
  sound: 'M4 14.500v-5h3.500L12 5.700v12.600l-4.500-3.800zM15 9.300c1.300 1.500 1.300 3.900 0 5.400M17.600 7c2.500 2.900 2.500 7.100 0 10',
  mute: 'M4 14.500v-5h3.500L12 5.700v12.600l-4.500-3.800zM15.500 9.700l4.600 4.600M20.100 9.700l-4.600 4.600',
  pin: 'M12 3.500c2.500 3 4.500 5.500 4.500 8a4.500 4.500 0 0 1-9 0c0-2.500 2-5 4.500-8zM12 16v5',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

const HINT = {
  pad: 'A stage: from a pad a voice carries. Too many shade the algae that tadpoles eat.',
  whistle: 'Press and drag. Height is pitch, width is pace. They drift toward what they hear.',
  reed: 'Shelter from bats and heron. Ripples die in them.',
  lantern: 'Insects come to it, and bats after them.',
  bamboo: 'Each knock restarts the beat of everyone in reach.',
  cricket: 'A steady pulse for those who follow.',
  koi: 'They eat tadpoles in open water, and leave when hungry.',
  owl: 'Keeps bats away. Takes a loud frog now and then.',
  rain: 'Insects rise, bats stay home, nobody hears well.',
  spawn: 'Strangers from another pond, and their mould. Old leaves can be sung back.',
  boat: 'A leaf of the songbook, folded, can cross to other waters. Its voices will be the first to sing there.',
};
// What is different elsewhere: names of the hunter, the stage, the way in.
const PLACES = {
  home: { name: 'The pond', arrive: 'The pond, as you left it.', pad: 'Lily pad', foe: 'bats', one: 'A bat', from: 'from another pond' },
  tarn: { name: 'The tarn', about: 'Ice, northern lights, few slow voices.', arrive: 'The tarn. Voices carry far in this cold.', pad: 'Floe', foe: 'owl', one: 'The white owl', from: 'over the pass', hint: { pad: 'A floe is a stage that drifts, and melts when it warms.', owl: 'Another owl keeps the white one off.' } },
  cave: { name: 'The cave', about: 'No moon. The far wall repeats everything.', arrive: 'The cave. What is sung comes back two seconds later.', pad: 'Stone', foe: 'olms', one: 'An olm', from: 'up from below', hint: { pad: 'A stage the olms cannot reach. It stays where you put it.', rain: 'The flood washes food in and drowns every voice.', lantern: 'Glow-worms dim near it, insects come to it.' } },
};
const FORM = {
  unison: ['Unison', 'all at once'], antiphon: ['Antiphon', 'half wait for the other half'], wave: ['Wave', 'the call runs across the pond'],
  chimera: ['Chimera', 'some lock, the rest will not'], duet: ['Duet', 'only a few left singing'], thicket: ['Thicket', 'everyone for themselves'],
};
const TOLD = {
  hush: () => 'Hush.', rain: (e, w) => (w === 'tarn' ? 'Snow.' : w === 'cave' ? 'The stream rises.' : 'Rain.'), heron: () => 'A heron. The thin and the slow should hide.',
  unison: (e) => `${e.kind} fall into step.`, antiphon: (e) => `${e.kind} split in two and answer themselves.`, wave: (e) => `A wave of ${e.kind} runs down the pond.`,
  chimera: (e) => `${e.kind} lock together. The rest will not.`, duet: () => 'Only a few are left singing.',
  stranger: (e, w) => `${e.kind} have come ${PLACES[w].from}.`, recall: (e) => `${e.kind} sing here again.`, aurora: () => 'Northern lights.', roost: () => 'The bats come home, and the pool is fed.', dried: (e) => (e.n > 60 ? `The sun took ${short(e.n)} dew the leaves could not hold.` : ''), split: (e) => `${e.kind} no longer answer to ${e.from}.`, lost: (e) => `The last ${e.kind} is gone, after ${plural(e.nights, 'night')}.`,
};
const WEIGHT = { recall: 3, aurora: 3, dried: 2, lost: 3, stranger: 3, split: 3, heron: 3, rain: 2, hush: 2 };
const MOONS = ['New moon', 'Waxing moon', 'Full moon', 'Waning moon'];
const quarterOf = (moon) => (moon * 4 + 0.5 | 0) % 4;

export function createUI({ view, audio, game }) {
  const ink = view.ink;
  const { W, D, TOOLS, FORMS, RECALL, VOYAGE, readScore } = game, shore = (x, z) => h.sim.shore(x, z);
  const root = $('div', 'ui'), canvas = document.getElementById('pond');
  document.body.append(root);
  const title = $('div', 'title off', '<h1>Nocturne</h1><p>Touch the pond to hear it.</p>');
  const sky = $('canvas', 'sky'), hour = $('button', 'hour'), knobs = $('div', 'knobs'), told = $('p', 'told'), shelf = $('div', 'shelf'), card = $('div', 'card'), book = $('div', 'book'), veil = $('p', 'veil');
  const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trail.setAttribute('class', 'trail'); trail.innerHTML = '<path/><g></g>';
  told.setAttribute('aria-live', 'polite'); card.hidden = book.hidden = true;
  root.append(sky, trail, hour, knobs, told, card, shelf, book, title, veil);
  const place_ = () => PLACES[h.sim.s.world] ?? PLACES.home, labelOf = (q) => (q.id === 'pad' ? place_().pad : q.label), hintOf = (id) => place_().hint?.[id] ?? HINT[id];
  let h = null, tool = null, pick = null, marks = [], clock = 0, lastText = 0, seenHour = '', away = null;

  // ---------------- small words
  const queue = []; let sayUntil = 0;
  function say(text, w = 1, hold = 4.2) { if (!text || queue.some((q) => q.text === text) || (w < 2 && queue.length)) return; queue.push({ text, w, hold }); if (queue.length > 3) queue.splice(queue.reduce((a, q, i) => (q.w < queue[a].w ? i : a), 0), 1); }
  function refuse(text) { queue.length = 0; say(text, 2, 2.5); if (told.classList.contains('on')) { told.classList.remove('on'); sayUntil = clock + 0.25; } else sayUntil = 0; }
  function sayStep() {
    if (clock < sayUntil) return;
    if (told.classList.contains('on')) { told.classList.remove('on'); sayUntil = clock + 0.7; return; }
    const q = queue.shift(); if (!q) return;
    told.textContent = q.text; told.classList.add('on'); sayUntil = clock + q.hold;
  }

  // ---------------- the score, written on the sky
  const g2 = sky.getContext('2d'); let sw = 0, sh = 0, sd = 1, SPAN = 15;
  const staff = (pitch) => sh * (0.90 - 0.80 * pitch / 3);
  function fitSky() { const w = sky.clientWidth, hh = sky.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (w === sw && hh === sh && d === sd) return; sw = w; sh = hh; sd = d; SPAN = w < 600 ? 8 : 15; sky.width = w * d; sky.height = hh * d; }
  let scroll = 0;
  function note(c, x, y, hue, r, hollow, a, dark) {
    c.beginPath(); c.arc(x, y, r, 0, 6.283);
    if (hollow > 0.45) { c.strokeStyle = ink(hue, a * 0.8); c.lineWidth = 0.9; c.stroke(); } else { c.fillStyle = dark ? ink(hue, a) : `rgba(24,66,72,${a})`; c.fill(); }
  }
  function drawSky(dt) {
    fitSky(); const { s } = h.sim, dark = !day;
    if (h.speed) scroll += dt;
    g2.setTransform(sd, 0, 0, sd, 0, 0); g2.clearRect(0, 0, sw, sh);
    const right = sw - Math.min(130, sw * 0.24), px = right / SPAN;
    marks = marks.filter((m) => scroll - m.t < SPAN);
    for (const m of marks) {
      const x = right - (scroll - m.t) * px; if (x > right + 2) continue;
      const a = clamp((scroll - m.t) * 5) * clamp((x - 10) / (right * 0.45)) * (dark ? 0.75 : 0.6);
      if (m.bat) { g2.strokeStyle = dark ? `rgba(240,120,80,${a})` : `rgba(140,50,30,${a})`; g2.lineWidth = 1.2; g2.beginPath(); g2.moveTo(x - 5, staff(m.p) - 6); g2.lineTo(x, staff(m.p) + 1); g2.lineTo(x + 5, staff(m.p) - 6); g2.stroke(); continue; }
      // Within a kind, height is where in the pond he sits: a wave slants, a unison stands upright.
      const y = staff(m.p) + (m.x - 0.5) * 30, r = (1.3 + 1.7 * m.loud) * (sw < 600 ? 0.75 : 1);
      note(g2, x, y, m.hue, r, m.hide, a, dark);
      if (m.n > 1) { g2.fillStyle = dark ? ink(m.hue, a * 0.55) : `rgba(24,66,72,${a * 0.5})`; for (let k = 1; k < m.n; k++) g2.fillRect(x + k * 0.105 * px, y - 0.55, Math.min(1.5, (m.n - 0.9 - k) * 0.105 * px), 1.1); }
    }
    // who they are, each at its own height
    if (clock - nameAt > 1) { nameAt = clock; names = census().sort((a, b) => b.count + 2 * b.on - a.count - 2 * a.on).slice(0, sw < 600 ? 5 : 8).sort((a, b) => a.pitch - b.pitch); }
    if (!sw || !sh) return;
    const k = sky.width / sw, x0 = Math.floor((right - 14) * k), lift = lum > 0.09, sig = [nameAt, dark, lift, pick?.kind, x0, sky.width, sky.height].join();
    if (sig !== plateSig) { plateSig = sig; drawNames(right, k, x0, dark, lift); }
    g2.drawImage(plate, x0 / k, 0, plate.width / k, sh);
  }
  // The names stand on a sheet of their own, as they seldom change; within the sky, to share its style of type.
  const plate = $('canvas'), g3 = plate.getContext('2d'); let plateSig = ''; sky.append(plate);
  function drawNames(right, k, x0, dark, lift) {
    plate.width = sky.width - x0; plate.height = sky.height; g3.setTransform(k, 0, 0, k, -x0, 0);
    g3.shadowColor = dark ? 'rgba(3,18,22,.9)' : 'rgba(236,240,232,.95)'; g3.shadowBlur = 7 * sd; g3.textBaseline = 'middle'; g3.font = `italic ${sw < 600 ? 12 : 14}px Goudy`;
    let last = 1e9;
    for (const n of names) last = n.y = Math.min(staff(n.pitch), last - 15);
    last = -7; for (const n of names.slice().reverse()) last = n.y = Math.max(n.y, last + 15);
    for (const n of names) { const y = n.y, on = pick?.kind === n.k; const words = n.name + (sw < 600 ? '' : `  ${n.count}`); g3.globalAlpha = n.on || lift ? 1 : 0.65; g3.fillStyle = !dark ? '#12383f' : lift ? '#f6ecd2' : ink(n.hue); g3.fillText(words, right + 12, y); if (lift) g3.fillText(words, right + 12, y); if (on) g3.fillRect(right + 12, y + 9, g3.measureText(n.name).width, 1); if (n.mould > 0.45) { g3.globalAlpha *= 0.8; for (let i = 0; i < 3; i++) { g3.beginPath(); g3.arc(right + 4 - i * 1.5, y - 4 + i * 4, 1, 0, 7); g3.fill(); } } }
  }
  let names = [], nameAt = -9, day = false, lum = 0;
  function census() {
    const { f, s } = h.sim, out = s.kinds.map((q, k) => q && { k, name: q.name, hue: q.hue, mould: q.mould, count: 0, on: 0, pitch: 0, listen: 0, warm: 0, fat: 0, males: 0, notes: 0, rate: 0 });
    for (let i = 0; i < f.uid.length; i++) if (f.uid[i]) { const o = out[f.sp[i]]; if (!o) continue; o.count++; o.pitch += f.pitch[i]; o.listen += f.listen[i]; o.warm += f.warm[i]; o.fat += f.fat[i]; o.notes += f.notes[i]; o.rate += f.rate[i]; if (!f.sex[i]) o.males++; if (f.on[i]) o.on++; }
    return out.filter((o) => o?.count).map((o) => { for (const k of ['pitch', 'listen', 'warm', 'fat', 'notes', 'rate']) o[k] /= o.count; return o; }).sort((a, b) => a.pitch - b.pitch);
  }

  // ---------------- the shelf
  const slots = new Map(); let shelfSig = '';
  function slot(id, label, name = id) { const b = $('button', 'slot', `${icon(name)}<svg class="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" pathLength="100"/></svg><span></span>`); b.setAttribute('aria-label', label); b.title = label; slots.set(id, b); return b; }
  function buildShelf() {
    const { s } = h.sim, next = TOOLS.find((q) => q.learn && !s.owned.includes(q.id)), sig = s.world + s.owned.join() + next?.id;
    if (sig === shelfSig) return; shelfSig = sig; shelf.replaceChildren(); slots.clear();
    const dew = slot('dew', 'Dew', 'drop'); dew.classList.add('dew'); dew.onclick = () => choose({ what: 'dew' }); shelf.append(dew);
    for (const q of TOOLS) if (q.learn && s.owned.includes(q.id)) { const b = slot(q.id, labelOf(q)); b.onclick = () => (q.id === 'boat' ? choose(pick?.what === 'boat' ? null : { what: 'boat' }) : take(q.id)); shelf.append(b); }
    if (next) { const b = slot('next', `Next: ${next.label}`, next.id); b.classList.add('next'); b.onclick = () => learn(next); shelf.append(b); }
    const bk = slot('book', 'Songbook'); bk.classList.add('bk'); bk.onclick = () => openBook(book.hidden); shelf.append(bk);
  }
  function dressShelf() {
    const { s } = h.sim, acts = h.sim.actions(), set = (el, t) => { const e = el?.lastElementChild; if (e && e.textContent !== t) e.textContent = t; };
    set(slots.get('dew'), short(s.dew)); slots.get('dew').classList.toggle('over', s.dew > h.sim.hold()); set(slots.get('book'), `${s.found}`);
    for (const a of acts) {
      if (a.id.startsWith('learn:')) { const b = slots.get('next'); if (!b) continue; const p = clamp(s.dew / a.cost); b.querySelector('circle').style.strokeDasharray = `${p * 100} 100`; if (a.ready && !b.classList.contains('ripe')) say(`Enough dew for ${a.label.toLowerCase()}.`, 2); b.classList.toggle('ripe', a.ready); set(b, short(a.cost)); continue; }
      const b = slots.get(a.id); if (!b) continue;
      b.classList.toggle('dear', !a.ready); b.classList.toggle('held', tool === a.id); b.setAttribute('aria-pressed', tool === a.id); set(b, short(a.cost));
    }
  }
  function learn(next) {
    if (h.act('learn:' + next.id)) { audio.engine?.chime(audio.at(), 5); queue.length = 0; sayUntil = 0; told.classList.remove('on'); say(`${labelOf(next)}. ${hintOf(next.id)}`, 4, 8); buildShelf(); if (next.id === 'boat') choose({ what: 'boat' }); else take(next.id); } else say(`${labelOf(next)}, for ${short(next.learn)} dew. ${hintOf(next.id)}`, 4, 6);
  }
  function take(id) { tool = tool === id ? null : id; document.body.classList.toggle('holding', !!tool); view.marker = null; if (tool) { choose(null); if (id !== lastTold) say(hintOf(id), 4, 5); lastTold = id; } dressShelf(); }
  let lastTold = '';

  // ---------------- what is under a finger
  const kindOf = (k) => h.sim.s.kinds[k];
  function what(px, py) {
    const { s, f } = h.sim, at = (x, y, z, r) => { const p = view.toScreen(x, y, z); return Math.hypot(p[0] - px, p[1] - py) < Math.max(20, r * p[2]); };
    if (s.owl && at(s.owl.x, 2.4, s.owl.y, 0.5)) return { what: 'owl' };
    for (const l of s.lanterns) if (at(l.x, 1.35, l.y, 0.35)) return { what: 'lantern', id: l.id };
    if (s.heron && [0.6, 1.2, 1.8].some((y) => at(s.heron.x, y, s.heron.y, 0.5))) return { what: 'heron' };
    if (s.bamboo && at(s.bamboo.x, 0.6, s.bamboo.y, 0.6)) return { what: 'bamboo' };
    if (s.crickets && at(s.crickets.x, 0.7, s.crickets.y, 0.2)) return { what: 'cricket' };
    let best = 1e9, hit = null;
    for (const [i, q] of view.frogs) { if (q.gone || f.uid[i] !== q.uid) continue; const p = view.toScreen(q.x, q.y + 0.14, q.z), d = Math.hypot(p[0] - px, p[1] - py); if (d < Math.max(15, 0.27 * p[2]) && d < best) { best = d; hit = { what: 'frog', i, uid: q.uid }; } }
    if (hit) return hit;
    const m = view.palette?.moon; if (m) { const p = view.toScreen(m[0], m[1], 16.4); if (Math.hypot(p[0] - px, p[1] - py) < 34) return { what: 'moon' }; }
    const w = view.toWorld(px, py); if (!w || w[1] > D + 2) return { what: 'sky' };
    const [x, z] = w, pad = s.pads.find((q) => (q.x - x) ** 2 + (q.y - z) ** 2 < q.r * q.r);
    if (pad) return { what: 'pad', id: pad.id, x, z };
    if (s.koi.some((k) => (k.x - x) ** 2 + (k.y - z) ** 2 < 0.2)) return { what: 'koi', x, z };
    const cl = s.clutches.find((c) => c[2] > 0 && (c[3] - x) ** 2 + (c[4] - z) ** 2 < 0.09); if (cl) return { what: 'tadpoles', x: cl[3], z: cl[4], c: cl };
    if (shore(x, z) < 0) return s.reeds.some((r) => (r.x - x) ** 2 + (r.y - z) ** 2 < r.r * r.r) ? { what: 'reeds', x, z } : { what: 'bank', x, z };
    return { what: 'water', x, z };
  }

  // ---------------- what it says
  const bar = (label, v, note = '') => `<div class="bar"><span>${label}</span><i><b style="width:${Math.round(clamp(v) * 100)}%"></b></i><em>${note}</em></div>`;
  const pull = (a, b, v) => `<div class="pull"><span>${a}</span><i><b style="left:${Math.round(clamp(v) * 100)}%"></b></i><span>${b}</span></div>`;
  function describe(p) {
    const { s, f, env } = h.sim;
    if (p.what === 'frog') {
      const i = p.i; if (f.uid[i] !== p.uid) return null;
      const k = kindOf(f.sp[i]), nights = Math.floor(f.age[i]), left = f.life[i] - f.age[i], high = ['low', 'middling', 'high'][clamp(Math.floor(f.pitch[i]), 0, 2)];
      const head = `<h2>${k.name}</h2><p class="sub">${nights < 1 ? 'born today' : `${nth(nights)} night`}${left < 0.8 ? ', the last or nearly' : ''}</p>`;
      if (f.sex[i]) {
        const j = f.goal[i];
        return `${head}<p>${j >= 0 ? `She has chosen a ${kindOf(f.sp[j])?.name ?? 'voice'} and is swimming to him.` : env.dark < 0.4 ? 'She sleeps by day.' : f.fat[i] < 0.55 ? 'She is feeding. She will choose when she is fat enough.' : `She listens for a ${['low', 'middling', 'high'][clamp(Math.floor(f.pref[i]), 0, 2)]} voice: loud, clear, unlike the rest.`}</p>${bar('fat', f.fat[i])}`;
      }
      const hears = h.sim.hears(i), with_ = hears.filter((q) => q.k > 0.06 && !q.mask), hide = hears.filter((q) => q.mask); view.focus = { i, uid: p.uid, links: hears };
      const l = f.listen[i], habit = Math.abs(l) < 0.12 ? 'keeps his own time' : l > 0 ? 'falls in with those he hears' : 'sings with those near him and answers those far off';
      const state = env.dark < 0.4 ? 'Silent by day.' : f.hush[i] > s.tick / 4 ? 'Startled into silence.' : f.on[i] ? (f.cover[i] < 0.35 ? `Calling almost alone. ${place_().one} would find him first.` : with_.length > 1 ? `Calling, safer among ${with_.length} others.` : 'Calling, with a neighbour close by.') : f.tire[i] > 0.34 ? 'Out of breath.' : f.fat[i] < 0.42 ? 'Too thin to sing. Feeding.' : 'Waiting for company.';
      return `${head}<p>A ${high} voice of ${plural(Math.max(1, Math.round(f.notes[i])), 'note')}; ${habit}.</p><p>${state}${hide.length && f.on[i] ? ` ${plural(hide.length, 'neighbour')} on his pitch ${hide.length > 1 ? 'blur' : 'blurs'} him.` : ''}</p>${bar('fat', f.fat[i])}${bar('breath', 1 - f.tire[i])}${bar('clear', f.clar[i])}${bar('cover', f.cover[i])}`;
    }
    if (p.what === 'kind') {
      const n = census().find((q) => q.k === p.kind), q = kindOf(p.kind); if (!n || !q || q.id !== p.id) return null;
      const L = h.sim.land, like = L.like[0] + L.like[1] * n.warm;
      return `<h2>${q.name}</h2><p class="sub">${plural(n.count, 'frog')}, ${n.on} singing${q.from ? `; came of ${q.from}` : ''}</p><p>${env.night > q.born ? `Here ${plural(env.night - q.born, 'night')}` : 'New tonight'}. ${n.listen > 0.12 ? 'They follow each other.' : n.listen < -0.12 ? 'They answer each other.' : 'They hardly listen.'} They like ${like < L.temp - 2 ? 'cold' : like < L.temp + 2 ? 'mild' : 'warm'} nights${Math.abs(like - env.temp) < 3 ? ', such as this' : ''}.</p>${bar('fat', n.fat)}${bar('mould', q.mould, q.mould > 0.45 ? 'too many of them' : '')}`;
    }
    if (p.what === 'pad') { const q = s.pads.find((a) => a.id === p.id); if (!q) return null; const n = [...f.pad].filter((v, i) => f.uid[i] && v === q.id).length; const w = s.world; return `<h2>${place_().pad}</h2><p class="sub">${w === 'cave' ? 'here for good' : w === 'tarn' ? 'melts from the edge when it warms' : q.age < 1.2 ? 'still opening' : `${plural(Math.floor(q.age), 'night')} old, of ${Math.round(q.life)}`}</p><p>${n ? `${plural(n, 'frog')} on it. ` : ''}A voice carries further from here. Drag it where you want a stage.</p>${w === 'home' ? pull('stage', 'shade', s.pads.length / 44) : ''}`; }
    if (p.what === 'tadpoles') return s.clutches.includes(p.c) ? `<h2>Tadpoles</h2><p class="sub">${kindOf(p.c[0])?.name ?? ''}, ${Math.round(p.c[2] * 100)}% grown</p><p>${plural(Math.max(1, Math.round(p.c[1])), 'mouth')} on the algae.</p>${pull('algae', 'mouths', 1 - s.algae)}` : null;
    if (p.what === 'koi') return s.koi.length ? `<h2>Koi</h2><p>Follows the thickest tadpoles in open water. ${s.koi[0].fed < 3 ? 'Hungry; it will leave soon.' : 'Well fed.'}</p>` : null;
    if (p.what === 'reeds') return `<h2>Reeds</h2><p>${place_().foe === 'bats' ? 'Bats cannot' : `${place_().one} cannot`} reach in${s.world === 'home' ? ', the heron seldom looks, koi do not come' : ''}. Ripples die here.</p>`;
    if (p.what === 'lantern') { const l = s.lanterns.find((q) => q.id === p.id); return l ? `<h2>Lantern</h2><p class="sub">${l.left > 360 ? `${plural(Math.ceil(l.left / 360), 'night')} of oil` : 'burning low'}</p><p>Insects gather, frogs come to eat, and are found there.</p>${pull('food', place_().foe, clamp(s.bats / 6))}` : null; }
    if (p.what === 'owl') return s.owl ? `<h2>Owl</h2><p>${s.bats < 0.8 ? 'Few bats left to frighten.' : `About ${plural(Math.round(s.bats), 'bat')} about; it scares some off.`} A loud chorus tempts it.</p>` : null;
    if (p.what === 'bamboo') return s.bamboo ? `<h2>Bamboo</h2><p>It fills, tips and knocks${env.humid > 0.7 ? ', faster in this wet' : ''}. Whoever the ring reaches starts over.</p>${bar('water', 1 - (s.bamboo.next - s.tick / 4) / 14)}` : null;
    if (p.what === 'cricket') return s.crickets ? '<h2>Cricket</h2><p>A pulse that quickens with warmth. Followers lean on it.</p>' : null;
    if (p.what === 'heron') return s.heron ? `<h2>Heron</h2><p class="sub">${s.heron.got ? `${s.heron.got} taken` : 'nothing yet'}</p><p>Looks for the thin and the exposed. A good morning brings it back.</p>` : null;
    if (p.what === 'moon') { const q = quarterOf(env.moon), toFull = Math.round(((0.5 - env.moon + 1) % 1) * 29); return `<h2>${MOONS[q]}</h2><p class="sub">night ${env.night + 1}${q !== 2 ? `, full in ${toFull}` : ''}</p><p>${s.raining ? 'Behind the rain.' : env.moonlight > 0.5 ? 'Bright: bats keep to the trees.' : 'Dark: bats hunt.'} The pond's scale turns with each quarter.</p>`; }
    if (p.what === 'dew') { const m = h.sim.metrics(), most = h.sim.hold(); return `<h2>Dew</h2><p>Settles while the water sings: more for many voices, for different kinds, for clear calls, for a form.</p><p class="sub">${s.callers} singing, ${m.kinds.toFixed(1)} kinds, ${Math.round(m.clarity * 100)}% clear, ${s.form || 'no form'}</p><p>The leaves hold ${short(most)}. Of anything above it, the sun takes half each morning.</p>`; }
    if (p.what === 'boat') {
      const known = h.sim.waters;
      return `<h2>Paper boat</h2><p>${known.length > 1 ? 'Row to any water you have sung in.' : 'Fold a leaf of the songbook and send it to another water. Its voices will be the first to sing there.'}</p>${Object.entries(PLACES).map(([k, q]) => { const here = k === s.world, been = known.includes(k); return `<div class="water${here ? ' here' : ''}"><b>${q.name}</b><span>${here ? 'you are here' : been ? 'as you left it' : q.about}</span>${here ? '' : `<button data-go="${k}">${been ? 'Row there' : `Fold a leaf <em>${short(VOYAGE)}</em>`}</button>${been && k !== 'home' ? `<button data-anew="${k}">Begin again <em>${short(VOYAGE)}</em></button>` : ''}`}</div>`; }).join('')}`;
    }
    const m = h.sim.metrics(), w = s.world, foe = place_().foe;
    const head = w === 'cave' ? (env.dark < 0.4 ? 'Light in the shaft' : 'Dark') : ['Dusk', 'Night', 'Blue hour', 'Morning'][env.tau < 0.1 ? 0 : env.tau < 0.76 ? 1 : env.tau < 0.88 ? 2 : 3];
    const air = w === 'cave' ? (s.raining ? 'the stream is loud' : 'the far wall answers') : env.wind > 0.6 ? 'windy, they hear badly' : env.wind > 0.3 ? 'a light wind' : 'still, they hear well';
    return `<h2>${head}</h2><p class="sub">${air}; ${env.temp.toFixed(0)}\u00b0, ${env.tempo > 1.06 ? 'quick' : env.tempo < 0.94 ? 'slow' : 'even'}</p>${pull('insects', 'hunger', 1 - m.insects / 1.5)}${pull('chorus', foe, s.bats * 14 / (s.bats * 14 + s.callers + 4))}${pull('clear', 'masked', 1 - m.clarity)}${pull('algae', 'tadpoles', 1 - s.algae)}${pull('many kinds', 'mould', Math.max(0, ...s.kinds.map((q) => q?.mould ?? 0)) / 1.2)}${pull('together', 'in turns', 0.5 - 0.5 * s.uni)}${w === 'tarn' ? pull('water', 'ice', s.ice) : ''}`;
  }
  function choose(p) {
    pick = p; view.focus = null; if (!p) { card.hidden = true; return; }
    lastText = -9; card.hidden = false; card.classList.remove('in'); void card.offsetWidth; card.classList.add('in'); cardStep();
  }
  function anchor(p) {
    const { s } = h.sim, w = innerWidth, hh = innerHeight;
    if (p.what === 'frog') { const q = view.frogs.get(p.i); return q ? view.toScreen(q.x, q.y + 0.15, q.z) : [w / 2, hh / 2]; }
    if (p.what === 'pad') { const q = s.pads.find((a) => a.id === p.id); return q ? view.toScreen(q.x + q.r * 0.6, 0, q.y) : [w / 2, hh / 2]; }
    if (p.what === 'kind') return [w - 40, 30 + (names.find((n) => n.k === p.kind)?.y ?? 60)];
    if (p.what === 'dew' || p.what === 'boat') { const b = slots.get(p.what).getBoundingClientRect(); return [b.left, b.top - 40]; }
    if (p.what === 'moon') { const m = view.palette.moon; return view.toScreen(m[0], m[1], 16.4); }
    if (p.what === 'owl' && s.owl) return view.toScreen(s.owl.x, 2.4, s.owl.y);
    if (p.what === 'heron' && s.heron) return view.toScreen(s.heron.x, 1.3, s.heron.y);
    if (p.what === 'bamboo' && s.bamboo) return view.toScreen(s.bamboo.x, 0.7, s.bamboo.y);
    if (p.what === 'cricket' && s.crickets) return view.toScreen(s.crickets.x, 0.7, s.crickets.y);
    if (p.what === 'lantern') { const l = s.lanterns.find((q) => q.id === p.id); if (l) return view.toScreen(l.x, 1.35, l.y); }
    if (p.x !== undefined) return view.toScreen(p.x, 0.1, p.z);
    return p.px ? [p.px, p.py] : [30, 60];
  }
  function cardStep() {
    if (!pick) return;
    if (clock - lastText > 0.5) { lastText = clock; const t = describe(pick); if (!t) { if (pick.what === 'frog') say('Gone.', 2, 2); choose(null); return; } if (card.dataset.t !== t) { card.dataset.t = t; card.innerHTML = t; } }
    const [ax, ay] = anchor(pick), w = card.offsetWidth, hh = card.offsetHeight, small = innerWidth <= 760;
    let x = ax + 44, y = ay - hh * 0.5; if (x + w > innerWidth - 22) x = ax - w - 44; if (x < 22) { x = clamp(ax - w / 2, 22, innerWidth - w - 22); y = ay - hh - 56; if (y < 20) y = ay + 50; }
    // On a phone it lies across, on the half that was not touched.
    if (small) { x = 0; const top = 116, low = innerHeight - hh - 172; y = pick.what === 'dew' || pick.what === 'boat' || ay < innerHeight * 0.42 ? low : top; }
    y = clamp(y, small ? 20 : 26, innerHeight - hh - (small ? 104 : 96)); card.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  card.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.anew || !h.sim.waters.includes(b.dataset.go)) { if (!h.sim.s.book.length) return refuse('The songbook is empty.'); if (h.sim.s.dew < VOYAGE) return refuse(`Another water needs ${short(VOYAGE)} dew.`); openBook(true, b.dataset.go ?? b.dataset.anew, !!b.dataset.anew); } else cross(b.dataset.go); });
  function cross(world, leaf, anew) {
    if (!h.act('travel', { world, leaf, anew })) return refuse('The boat will not go.');
    choose(null); if (tool) take(tool); if (!book.hidden) openBook(false); marks.length = 0; names = []; nameAt = -9; queue.length = 0; sayUntil = 0; told.classList.remove('on');
    say(PLACES[world].arrive, 5, 6); h.save();
  }

  // ---------------- songbook
  let bookSig = '', bound = null;   // bound: the water a leaf is being chosen for
  function openBook(open, to = null, anew = false) { bound = to && { to, anew }; book.hidden = !open; if (open) { choose(null); if (tool) take(tool); bookSig = ''; drawBook(); book.scrollTop = 0; } }
  const leafName = (b) => { const [n] = FORM[FORMS[b.f]], who = b.by.map((q) => q[0]); return who.length ? `${n} of ${list(who)}` : n; };
  const leafSub = (b) => [`night ${b.t + 1}`, MOONS[b.q].toLowerCase(), b.x.includes('r') && 'rain', b.x.includes('b') && 'bamboo', b.x.includes('c') && 'crickets', b.x.includes('l') && 'lantern light'].filter(Boolean).join(', ');
  function drawBook() {
    const { s } = h.sim, sig = (bound?.to ?? '') + s.book.map((b) => b.n + (b.kept ? 'k' : '')).join(); if (sig === bookSig) return; bookSig = sig;
    const seen = new Set(s.book.map((b) => FORMS[b.f]));
    const head = $('header', '', bound ? `<h2>${PLACES[bound.to].name}</h2><p>${PLACES[bound.to].about} Choose the leaf to fold: up to three voices in it will be the first to sing there.${bound.anew ? ' What lives there now will be gone.' : ''}</p>` : `<h2>Songbook</h2><p>${s.found ? `${plural(s.found, 'leaf', 'leaves')} written${s.found > s.book.length ? `, ${s.book.length} kept here. Pin the ones you want to stay.` : '. Touch one to hear it.'}` : 'Empty. When the pond holds a form for a while, it is written down here.'}</p><p class="forms">${Object.entries(FORM).map(([k, [n, d]]) => `<span class="${seen.has(k) ? 'on' : ''}"><b>${n}</b> ${d}</span>`).join('')}</p>`);
    const shut = $('button', 'shut', 'Close'); shut.onclick = () => openBook(false); head.append(shut); const answer = $('p', 'answer'); head.append(answer);
    const grid = $('div', 'leaves');
    for (const b of s.book.slice().reverse()) {
      const el = $('div', 'leaf'), c = $('canvas'), play = $('button', 'play'), pin = $('button', b.kept ? 'pin on' : 'pin', icon('pin'));
      play.setAttribute('aria-label', `Play ${leafName(b)}`); play.append(c, $('h3', '', leafName(b)), $('p', '', leafSub(b))); pin.setAttribute('aria-label', b.kept ? 'Unpin' : 'Pin'); pin.setAttribute('aria-pressed', !!b.kept);
      play.onclick = () => { audio.start(); const notes = readScore(b.s); audio.engine?.leaf(notes, b.by.map((q) => q[2] / 35.01), b.by.map((q) => q[1] / 99), audio.at() + 0.1, b.q); sweep(el, c, b, notes); };
      pin.onclick = () => { h.act('keep', { n: b.n }); bookSig = ''; drawBook(); };
      el.append(play, pin);
      if (bound) { const go = $('button', 'do', `Fold this one <em>${short(VOYAGE)}</em>`), { to, anew } = bound; go.onclick = () => cross(to, b.n, anew); el.append(go); } else if (s.owned.includes('spawn')) {
        const gone = b.by.map((q) => q[0]).filter((n) => !s.kinds.some((k) => k?.name === n));
        if (gone.length) { const back = $('button', 'do', `Sing ${gone[0]} back <em>${short(RECALL)}</em>`); back.onclick = () => { if (h.act('recall', { n: b.n })) { openBook(false); audio.engine?.chime(audio.at(), 4); } else { answer.textContent = h.sim.s.dew < RECALL ? `Singing back needs ${RECALL} dew.` : 'No room for another kind now.'; book.scrollTop = 0; } }; el.append(back); }
      }
      grid.append(el); paintLeaf(c, b, -1);
    }
    book.replaceChildren(head, grid);
  }
  // Same notation as the sky: height is pitch, colour is kind.
  function paintLeaf(c, b, at) {
    const w = 300, hh = 104, d = 2; if (c.width !== w * d) { c.width = w * d; c.height = hh * d; } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, hh);
    const n = readScore(b.s), T = Math.max(1, n[n.length - 1]?.t ?? 1), X = (t) => 16 + t / T * (w - 32), Y = (p) => hh - 14 - p / 3 * (hh - 28);
    g.strokeStyle = 'rgba(190,214,200,.10)'; g.lineWidth = 0.8; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(8, 18 + k * 17); g.quadraticCurveTo(w / 2, 18 + k * 17 + Math.sin(b.n + k) * 2.5, w - 8, 18 + k * 17); g.stroke(); }
    // a thread through each voice shows how they take turns
    b.by.forEach((q, who) => { const v = n.filter((m) => m.who === who); g.strokeStyle = ink(q[1] / 99, 0.22); g.lineWidth = 0.9; g.beginPath(); v.forEach((m, i) => (i ? g.lineTo(X(m.t), Y(m.pitch)) : g.moveTo(X(m.t), Y(m.pitch)))); g.stroke(); });
    for (const m of n) { const hue = (b.by[m.who]?.[1] ?? 0) / 99, hot = at >= 0 && at > m.t && at - m.t < 0.5, r = m.who > 2 ? 1.6 : 3.0 - 0.45 * m.pitch; g.fillStyle = m.who > 2 ? 'rgba(170,196,186,.5)' : ink(hue, hot || at < 0 ? 0.95 : 0.5); g.beginPath(); g.ellipse(X(m.t), Y(m.pitch), (hot ? 1.7 : 1.15) * r, (hot ? 1.7 : 0.9) * r, -0.35, 0, 7); g.fill(); }
  }
  function sweep(el, c, b, notes) { const t0 = performance.now(), T = (notes[notes.length - 1]?.t ?? 0) + 0.8; el.classList.add('on'); const go = () => { const t = (performance.now() - t0) / 1000; if (t > T || !c.isConnected) { el.classList.remove('on'); paintLeaf(c, b, -1); return; } paintLeaf(c, b, t); requestAnimationFrame(go); }; go(); }

  // ---------------- hands
  const fingers = new Map(); let drag = null, pinch = 0, touched = false, looked = 0;
  function wake() { audio.start(); if (!touched) { touched = true; title.classList.add('off'); } }
  const world01 = (x, z) => ({ x: clamp(x / W), y: clamp(z / D) });
  function zoomAt(px, py, k) { const c = view.cam, b = canvas.getBoundingClientRect(), nx = (px - b.left) / b.width * 2 - 1, ny = 1 - (py - b.top) / b.height * 2, qx = nx / c.zoomTo + c.cxTo, qy = ny / c.zoomTo + c.cyTo; c.zoomTo = clamp(c.zoomTo * k, 1, 3.6); const m = 1 - 1 / c.zoomTo; c.cxTo = clamp(qx - nx / c.zoomTo, -m, m); c.cyTo = clamp(qy - ny / c.zoomTo, -m, m); }
  function slide(dx, dy) { const c = view.cam, m = 1 - 1 / c.zoomTo, want = c.cxTo - dx / innerWidth * 2 / c.zoomTo; c.cxTo = clamp(want, -m, m); const over = want - c.cxTo, lim = innerWidth < innerHeight ? 5.5 : 2.4; c.panTo = clamp(c.panTo + over * (innerWidth < innerHeight ? 3.2 : 7), -lim, lim); c.cyTo = clamp(c.cyTo + dy / innerHeight * 2 / c.zoomTo, -m, m); }

  canvas.addEventListener('pointerdown', (e) => {
    wake(); canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { drag = null; const [a, b] = [...fingers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; }
    const at = what(e.clientX, e.clientY), { s, f } = h.sim, under = at.what === 'frog' && s.pads.find((q) => q.id === f.pad[at.i]);
    const from = at.what === 'pad' ? at : under && { x: under.x, z: under.y };
    drag = { from, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, at, moved: false, mode: tool === 'whistle' ? 'whistle' : tool && !(from && tool === 'pad') ? 'place' : from ? 'pad' : 'slide', path: [[e.clientX, e.clientY]] };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch); pinch = d; return; }
    if (!drag) { hover(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 7) drag.moved = true;
    if (!drag.moved) return;
    if (drag.mode === 'slide') slide(e.clientX - drag.x, e.clientY - drag.y);
    if (drag.mode === 'pad') { const w = view.toWorld(e.clientX, e.clientY); if (w) view.marker = { x: w[0], z: w[1], r: 0.75, ok: shore(w[0], w[1]) > 0.4 }; }
    if (drag.mode === 'place') hover(e.clientX, e.clientY);
    if (drag.mode === 'whistle') { drag.path.push([e.clientX, e.clientY]); trace(drag.path); }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const lift = (e) => {
    fingers.delete(e.pointerId); if (fingers.size < 2) pinch = 0; const d = drag; drag = null; trace([]);
    if (!d || e.type === 'pointercancel') { view.marker = null; return; }
    if (d.mode === 'whistle') return whistle(d);
    if (d.mode === 'place') { place(e.clientX, e.clientY, d); if (e.pointerType === 'touch') view.marker = null; return; }
    view.marker = null;
    if (d.mode === 'pad' && d.moved) { const w = view.toWorld(e.clientX, e.clientY); if (w && h.act('drag', { ...world01(d.from.x, d.from.z), x2: clamp(w[0] / W), y2: clamp(w[1] / D) })) { view.splash(w[0], w[1], 0.5); } else refuse('It will not go there.'); return; }
    if (d.moved) return;
    tap(d.at, e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { if (!drag) view.marker = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) slide(-e.deltaX, 0); else zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });

  function tap(at, px, py) {
    if (at.what === 'water') { if (pick) choose(null); if (h.act('pebble', world01(at.x, at.z))) audio.engine?.pebble(at.x, at.z, audio.at(), audio.ear); return; }
    if (at.what === 'sky' || at.what === 'bank') { if (pick) { choose(null); return; } at.px = px; at.py = py; delete at.x; }
    if (pick && pick.what === at.what && pick.id === at.id && pick.i === at.i) { choose(null); return; }
    choose(at);
  }
  const FLOATS = new Set(['pad', 'koi']);
  const fits = (x, z) => { const d = shore(x, z); return tool === 'pad' ? h.sim.room(x, z) > 0 : FLOATS.has(tool) ? d > 0.45 : tool === 'reed' ? d > -0.6 : z > -0.6 && z < D + 1.5 && x > -0.5 && x < W + 0.5; };
  function hover(px, py) {
    if (!tool) { if (clock - looked > 0.08) { looked = clock; const w = what(px, py).what; canvas.style.cursor = w === 'pad' ? 'grab' : w === 'water' || w === 'sky' || w === 'bank' ? '' : 'pointer'; } return; }
    canvas.style.cursor = 'crosshair';
    const w = view.toWorld(px, py); view.marker = w && { x: w[0], z: w[1], r: { pad: h.sim.room(w[0], w[1]) || 0.5, reed: 1.15, whistle: 2.6, lantern: 1.6 }[tool] ?? 0.6, ok: fits(w[0], w[1]) };
  }
  function place(px, py, d) {
    const w = view.toWorld(px, py), q = TOOLS.find((a) => a.id === tool); if (!w || !q) return;
    if (h.sim.s.dew < q.use) { refuse(`${labelOf(q)} needs ${q.use} dew.`); return; }
    if (!h.act(tool, world01(w[0], w[1]))) { if (!d.moved && !['water', 'bank', 'sky', 'reeds'].includes(d.at.what)) { take(tool); choose(d.at); return; } refuse(FLOATS.has(tool) && shore(w[0], w[1]) < 0.45 ? 'It needs open water.' : tool === 'rain' ? 'It is raining.' : 'No room there.'); return; }
    view.splash(w[0], w[1], 0.9); audio.engine?.pebble(w[0], w[1], audio.at(), audio.ear, 0.5);
    if (tool !== 'pad' && tool !== 'reed') take(tool); dressShelf();
  }
  // The phrase you draw is the phrase they hear.
  function whistle(d) {
    const w = view.toWorld(d.x0, d.y0), q = TOOLS.find((a) => a.id === 'whistle'); if (!w) return;
    let pitch, tempo;
    if (d.moved) { const ys = d.path.map((p) => p[1]), xs = d.path.map((p) => p[0]); const end = ys.slice(Math.floor(ys.length / 2)).reduce((a, b) => a + b, 0) / Math.ceil(ys.length / 2); pitch = clamp(0.5 + (d.y0 - end) / 220); tempo = clamp(1 - (Math.max(...xs) - Math.min(...xs)) / 320); } else {
      const { f } = h.sim; let best = 1e9, j = -1; for (let i = 0; i < f.uid.length; i++) if (f.uid[i] && !f.sex[i]) { const r = (f.x[i] - w[0]) ** 2 + (f.y[i] - w[1]) ** 2; if (r < best) { best = r; j = i; } }
      if (j < 0) return; pitch = f.pitch[j] / 3; tempo = clamp((f.rate[j] - 0.4) / 0.7);
    }
    if (!h.act('whistle', { ...world01(w[0], w[1]), y2: pitch, x2: tempo })) { say(h.sim.s.dew < q.use ? `Whistling needs ${q.use} dew.` : 'Not there.', 2, 2.5); return; }
    audio.engine?.whistle(pitch * 3, 0.4 + 0.7 * tempo, audio.at() + 0.02); dressShelf();
  }
  function trace(p) {
    const el = trail.firstChild; if (p.length < 2) { el.setAttribute('d', ''); trail.lastChild.innerHTML = ''; return; }
    el.setAttribute('d', 'M' + p.map((q) => q.map((v) => v.toFixed(1)).join()).join('L'));
    const [x, y] = p[0]; trail.lastChild.innerHTML = [-110, -55, 0, 55, 110].map((o) => `<line x1="${x - 20}" x2="${x + 340}" y1="${y + o}" y2="${y + o}"/>`).join('');
  }
  sky.addEventListener('pointerdown', (e) => { wake(); const b = sky.getBoundingClientRect(), n = names.reduce((a, q) => (Math.abs(q.y - (e.clientY - b.top)) < Math.abs((a?.y ?? 1e9) - (e.clientY - b.top)) ? q : a), null); if (n && e.clientX - b.left > sw - Math.min(130, sw * 0.24)) choose(pick?.kind === n.k ? null : { what: 'kind', kind: n.k, id: kindOf(n.k)?.id }); else { const m = what(e.clientX, e.clientY); tap(m.what === 'moon' ? m : { what: 'sky' }, e.clientX, e.clientY); } });

  // ---------------- knobs and keys
  const speeds = [1, 2, 3].map((n) => { const b = $('button', '', `${n}`); b.setAttribute('aria-label', `Speed ${n}`); b.onclick = () => pace(n); return b; });
  const loud = $('button', 'loud', icon('sound')); loud.setAttribute('aria-label', 'Sound'); loud.onclick = () => { audio.start(); audio.mute(); dressKnobs(); };
  knobs.append(...speeds, loud); let kept = 1, hushed = false; const RATE = { 1: 1, 2: 3, 3: 10 };
  function pace(n) { const v = RATE[n]; if (h.speed === v) { kept = v; h.setSpeed(0); } else h.setSpeed(v); dressKnobs(); }
  function dressKnobs() { speeds.forEach((b, i) => b.classList.toggle('on', h.speed === RATE[i + 1])); if (hushed !== audio.muted) { hushed = audio.muted; loud.innerHTML = icon(hushed ? 'mute' : 'sound'); } document.body.classList.toggle('still', !h.speed); }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (h.speed) { kept = h.speed; h.setSpeed(0); } else h.setSpeed(kept || 1); dressKnobs(); } else if ('123'.includes(k)) { h.setSpeed(RATE[k]); dressKnobs(); } else if (k === 'h') document.body.classList.toggle('bare'); else if (k === 'm') { audio.start(); audio.mute(); dressKnobs(); } else if (k === 'b') openBook(book.hidden); else if (k === 'escape') { if (!book.hidden) openBook(false); else if (tool) take(tool); else choose(null); } else return;
    wake();
  });
  addEventListener('pointerdown', () => audio.start(), { capture: true });

  hour.onclick = () => choose(pick?.what === 'pond' ? null : { what: 'pond', px: 1, py: innerHeight - 120 });

  // ---------------- each frame
  let dressed = -9, shown = 0, returned = false;
  return {
    events(ev) {
      for (const e of ev) {
        if (e.type === 'bat') { const { f } = h.sim; marks.push({ t: scroll, bat: 1, p: f.pitch[e.slot] ?? 1.5 }); if (pick?.what === 'frog' && pick.i === e.slot && e.hit) { choose(null); say(`${place_().one} took him.`, 3, 3); } }
        if (e.type === 'song') { const b = slots.get('book'); b?.classList.remove('new'); void b?.offsetWidth; b?.classList.add('new'); if (!book.hidden) drawBook(); }
        const t = TOLD[e.type]?.(e, h.sim.s.world); if (t && h.speed < 4) say(t, WEIGHT[e.type] ?? 1);
      }
    },
    frame(host, calls, { dt, now }) {
      h = host; clock = now; const { env, s } = h.sim;
      if (h.catchup) { returned = true; away ??= { night: env.night, found: s.found, kinds: new Map(s.kinds.filter(Boolean).map((k) => [k.id, k.name])) }; veil.textContent = h.catchup.total > 1000 ? `${plural(Math.floor(h.catchup.done / 360), 'night')} pass` : ''; veil.classList.add('on'); return; }
      if (away) { veil.classList.remove('on'); const n = env.night - away.night, now_ = new Map(s.kinds.filter(Boolean).map((k) => [k.id, k.name])), came = [...now_].filter(([k]) => !away.kinds.has(k)).map((q) => q[1]), left = [...away.kinds].filter(([k]) => !now_.has(k)).map((q) => q[1]), songs = s.found - away.found; if (n > 1) say([`${plural(n, 'night')} went by.`, came.length && `${list(came.slice(0, 3))} came.`, left.length && `${list(left.slice(0, 3))} ${left.length > 1 ? 'are' : 'is'} gone.`, songs && `${plural(songs, 'new leaf', 'new leaves')}.`].filter(Boolean).join(' '), 5, 9); away = null; }
      buildShelf(); if (now - dressed > 0.25) { dressed = now; dressShelf(); const t = `Night ${env.night + 1}<i>${s.world === 'home' ? MOONS[quarterOf(env.moon)].toLowerCase() : PLACES[s.world].name.toLowerCase()}</i>`; if (t !== seenHour) { seenHour = t; hour.innerHTML = t; } dressKnobs(); }
      const a = view.palette?.top, b = view.palette?.low; lum = !a ? 0 : 0.2 * s.glow + (s.world === 'cave' ? 0.1 : 0) + [0.3, 0.6, 0.1].reduce((v, k, i) => v + k * (0.6 * a[i] + 0.4 * b[i]), 0); day = lum > (day ? 0.24 : 0.30);
      for (const c of calls) { const k = s.kinds[c.sp]; if (k) marks.push({ t: scroll + c.wait, p: names.find((q) => q.k === c.sp)?.pitch ?? c.pitch, x: c.x / W, hue: k.hue, loud: c.loud, n: Math.min(6, c.notes), hide: 1 - c.clar }); }
      if (marks.length > 900) marks.splice(0, marks.length - 900);
      drawSky(dt); cardStep(); sayStep();
      // The name is for a first visit. After that the pond comes straight up.
      if (!shown) { if (s.score < 2 && !touched && !returned) title.classList.remove('off'); else if (!audio.on) say('Touch the water to hear it.', 1, 3); }
      if ((shown += dt) > 12) title.classList.add('off');
    },
  };
}
