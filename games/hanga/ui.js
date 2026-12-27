// Seals, cartouches, the album and the ranking sheet. Changes the forest only through h.act.
import { WORLD, YEAR, DAY, ERAS, inBloom, leafFall } from './sim.js';
import { hourName, seasonOf } from './inks.js';
import { TOOLS, LANDS, nameOf, kindName } from './names.js';
import { createBook } from './book.js';
import { createRanks } from './ranks.js';
import { createJourney } from './journey.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const HUES = { spring: '#e9b9b4', summer: '#a9c4b0', autumn: '#e0a878', winter: '#b9c6cf' };
const PACE = [1, 4, 16];
const DRAGS = { sow: 1, graft: 1 }, TREES = { sow: 1, graft: 1, rope: 1, print: 1, axe: 1 };
const HINT = { sow: 'Drag from a tree to bare, bright ground.', graft: 'Drag from one tree to another.', rope: 'Tap a tree to rope it.', print: 'Tap a tree to draw it.', axe: 'Tap a tree to fell it.', lantern: 'Tap the ground to set a lantern.', burn: 'Tap dry ground to light it.', shrine: 'Tap the ground to raise a shrine.', crane: 'Tap to call a crane there.', wolf: 'Tap where the wolves should come down.', rain: 'Tap the sky.' };
const FAIL = { sow: 'No seed took. It wants light, and distance from its own kind.', rope: 'That tree is roped, or too young.', print: 'Nothing to draw there.', axe: 'The rope spares it.', graft: 'No room between them, or no light.', burn: 'Too damp to burn.', crane: 'Three cranes already live here.', wolf: 'The hills have no more wolves to send.', rain: 'It is raining already.' };
const n1 = (v) => (v < 10 ? v.toFixed(1) : Math.round(v));
const put = (e, text) => { if (e.textContent !== `${text}`) e.textContent = text; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const shape = { weeping: 'Weeping', 'many-stemmed': 'Many stems from one root', columnar: 'Columnar', spire: 'A spire', umbrella: 'Umbrella crown', 'round-crowned': 'Round crown' };

export function createUi(h, view, sound) {
  const sheet = $('sheet'), card = $('card'), say = $('say'), over = $('over'), fresh = $('fresh');
  let tool = null, press = null, vel = 0, asked = null, bare = false, wake = performance.now(), pace = 1, lastCard = 0, lastHud = 0, bellFor = -1, wasAway = null;

  /* margins */
  const phone = matchMedia('(max-width: 640px)');
  function margins() { view.margins = phone.matches ? (bare ? [16, 13, 16, 13] : [14, 13, 138, 13]) : bare ? [26, 26, 30, 26] : [26, 26, 46, 96]; }
  phone.addEventListener('change', margins); margins();
  const hide = (v) => { bare = v; document.body.classList.toggle('bare', bare); margins(); ask(null); arm(null); };

  /* what is said at the foot */
  let line = '', rank = 0, until = 0;
  function tell(text, r = 1, secs = 7) {
    const now = performance.now(); if (r < rank && now < until) return; if (text === line) { until = now + secs * 1000; return; }
    line = text; rank = r; until = now + secs * 1000; say.style.opacity = 0; setTimeout(() => { say.textContent = line; say.style.opacity = 1; }, 220);
  }

  /* seals */
  const tools = $('tools'), stone = el('div', 'stone', '<div class="well"></div><b>0</b><i>ink</i>'), seals = new Map(); tools.append(stone);
  function buildSeals() {
    const boat = h.sim.state.owned.includes('boat'); trip.hidden = !boat;
    const want = h.sim.actions().map((a) => a.id).join(); if (tools.dataset.is === want) return; tools.dataset.is = want;
    for (const s of seals.values()) s.remove(); seals.clear();
    for (const a of h.sim.actions()) {
      const blank = a.id.startsWith('carve:'), id = blank ? a.id.slice(6) : a.id, T = TOOLS[id];
      const b = el('button', `seal${blank ? ' blank' : ''}`, `<span class="cut">${T.ji}</span><span class="wet"></span><span class="cost"></span><span class="tip"><b>${blank ? `Carve: ${T.name}` : T.name}</b>${T.does}</span>`);
      b.setAttribute('aria-label', blank ? `Carve the ${T.name} seal` : T.name);
      b.onclick = () => (blank ? carve(a.id, T) : arm(tool === id ? null : id));
      seals.set(a.id, b); tools.append(b);
    }
  }
  function carve(id, T) {
    const a = h.sim.actions().find((q) => q.id === id);
    if (h.act(id)) { sound.clack(3); buildSeals(); if (id === 'carve:boat') journey.boat(); else arm(id.slice(6)); }
    else tell(`${T.name}: ${T.does} ${a.cost} ink to carve.`, 3);
  }
  function arm(id) {
    if (id === 'era') { arm(null); ask(null); return journey.era(); }
    tool = id; for (const [k, b] of seals) b.classList.toggle('on', k === id); sheet.classList.toggle('armed', !!id);
    if (id) { ask(null); tell(HINT[id], 4, 12); }
  }

  /* hands on the picture */
  const at = (e) => ({ x: e.clientX, y: e.clientY });
  const near = (x) => { const o = view.pick(x.x, x.y); return o?.type === 'tree' && !o.it.dead ? o : null; };
  function use(id, args) {
    const a = h.sim.actions().find((q) => q.id === id);
    if (!a?.ready) { tell(`${TOOLS[id].name} takes ${a?.cost ?? '?'} ink.`, 4); return; }
    rank = 0;
    if (h.act(id, args)) { sound.clack(1); if (id === 'rain' || !h.sim.actions().find((q) => q.id === id)?.ready) arm(null); } else tell(FAIL[id] ?? 'Not there.', 4);
  }
  function mark(from, to, good) {
    if (!from) { over.innerHTML = ''; return; }
    const lift = Math.min(150, 30 + Math.abs(to.x - from.x) * 0.3);
    over.innerHTML = `<path d="M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - lift} ${to.x} ${to.y}"/><circle cx="${from.x}" cy="${from.y}" r="5"/><circle cx="${to.x}" cy="${to.y}" r="${good ? 13 : 7}"/>`;
  }
  sheet.addEventListener('pointerdown', (e) => {
    sound.start(); wake = performance.now(); vel = 0; const p = at(e); sheet.setPointerCapture(e.pointerId);
    const o = tool && DRAGS[tool] ? near(p) : null;
    press = { p, last: p, moved: 0, from: o, t: performance.now() };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!press) { if (tool && TREES[tool] && e.pointerType === 'mouse') { const o = near(at(e)); if (o) mark(o, o, true); else mark(null); } return; }
    const p = at(e), dx = p.x - press.last.x; press.moved = Math.max(press.moved, Math.hypot(p.x - press.p.x, p.y - press.p.y)); press.last = p; wake = performance.now();
    if (press.from) { const o = tool === 'graft' ? near(p) : null; mark(press.from, o && o.it !== press.from.it ? o : p, tool === 'sow' || (o && o.it !== press.from.it)); if (tool === 'sow') tell(ground(view.worldX(p.x)), 4, 2); return; }
    if (press.moved > 6) { sheet.classList.add('walking'); const w = dx * view.dpr / (view.U * 0.95); view.cam = wrap(view.cam - w); vel = vel * 0.6 - w * 0.4 * 60; if (asked) ask(null); }
  });
  const lift = (e) => {
    const q = press; press = null; sheet.classList.remove('walking'); mark(null); if (!q || e.type === 'pointercancel') return;
    const p = at(e);
    if (q.from) {
      if (q.moved < 12) { tell(HINT[tool], 4); return; }
      const from = q.from.it, o = tool === 'graft' ? near(p) : null;
      if (tool === 'graft' && (!o || o.it === from)) { tell(HINT.graft, 4); return; }
      use(tool, { id: from.id, x: from.x / WORLD, x2: (o ? o.it.x : view.worldX(p.x)) / WORLD, y: 0, y2: 0 }); return;
    }
    if (q.moved > 6) { if (performance.now() - q.t > 900) vel *= 0.5; return; }
    vel = 0;
    if (!tool) { const o = view.pick(p.x, p.y); if (o?.type === 'boat') { ask(null); return journey.boat(); } ask(o); if (!o) { rank = 0; tell(places[view.region(p.x, p.y)](p), 3); } return; }
    if (DRAGS[tool]) { tell(HINT[tool], 4); return; }
    if (TREES[tool]) { const o = near(p); if (!o) { tell(HINT[tool], 4); return; } use(tool, { id: o.it.id, x: o.it.x / WORLD, y: 0 }); }
    else use(tool, { x: view.worldX(p.x) / WORLD, y: 0 });
  };
  sheet.addEventListener('pointerup', lift); sheet.addEventListener('pointercancel', lift);
  sheet.addEventListener('wheel', (e) => { e.preventDefault(); wake = performance.now(); view.cam = wrap(view.cam + (e.deltaX + e.deltaY) * view.dpr / view.U * 0.8); ask(null); }, { passive: false });
  const wrap = (x) => ((x % WORLD) + WORLD) % WORLD;
  const places = {
    ground: (p) => ground(view.worldX(p.x)),
    water: () => (h.sim.state.world === 'iso' ? 'The sea. It salts the wind, and in a typhoon it comes ashore.' : h.sim.state.world === 'take' ? 'The river. Its mist keeps the bamboo wet.' : ['The lake. Boats cross it, and fish by firelight.', 'The far shore keeps its own pines.'][Math.floor(h.sim.state.t / 40) % 2]),
    sky() {
      const s = h.sim.state, wet = s.wet.reduce((a, b) => a + b, 0) / s.wet.length, w = Math.max(Math.abs(s.wind), s.gale);
      const wind = w > 0.9 ? 'A gale' : w > 0.45 ? 'A stiff wind' : w > 0.15 ? 'A light wind' : 'Still air';
      const hill = s.world !== 'kazan' ? '' : s.erupt > 0 ? 'The mountain is burning. ' : s.fury > 0.8 ? 'The mountain is overdue. ' : s.fury > 0.45 ? 'The mountain mutters. ' : 'The mountain sleeps. ';
      return `${hill}${wind}${w > 0.15 ? ` from the ${s.wind > 0 ? 'west' : 'east'}` : ''}. ${s.falling === 1 ? 'Rain: the litter is soaking, and blight spreads.' : s.falling === 2 ? 'Snow is loading the flat branches.' : s.snow > 0.05 ? 'Snow lies. Nothing burns.' : wet < 0.25 ? 'The ground is parched. Any spark will run.' : wet < 0.45 ? 'The ground is drying out.' : 'The ground is damp. Fire would not go far.'}`;
    },
  };
  function ground(x) {
    const s = h.sim.state, c = Math.floor(x / 2) % s.soil.length, w = s.wet[c], r = s.soil[c];
    if (s.lava[c] > 0.03) return s.lava[c] > 0.4 ? 'Lava, still running under its crust.' : 'New rock, too hot for seed.';
    const salt = s.world === 'iso' && s.brine[c] > 0.45 ? ' Salt blows in here.' : '';
    return `${w > 0.6 ? 'Wet' : w > 0.35 ? 'Damp' : 'Dry'} ground, ${r > 1.1 ? 'rich' : r > 0.6 ? 'fair' : 'thin'} soil${s.scorch[c] > 0.2 ? ', lately burnt' : s.litter[c] > 0.7 ? ', deep in litter' : ''}. ${s.floor[c] > 0.55 ? 'Bright enough for any seed.' : s.floor[c] > 0.3 ? 'Only shade-bearing seed will take.' : 'Too dark for seed.'}${salt}`;
  }

  /* what is this? */
  const brush = (a, b, v) => `<span>${a}</span><span class="brush" style="--v:${Math.max(0.03, Math.min(0.97, v)).toFixed(2)}"><i></i><u></u></span><span>${b}</span>`;
  function ask(o) { asked = o; lastCard = 0; if (!o) card.classList.remove('open'); else { fill(); card.classList.add('open'); place(); } }
  const ENDS = { blight: 'Killed by blight', eaten: 'Eaten to the ground', shade: 'Starved in the shade', hunger: 'Starved', age: 'Died of age', fire: 'Killed by fire', storm: 'Thrown by the wind', axe: 'Felled', snow: 'Broken by snow', salt: 'Killed by salt', lava: 'Buried by lava' };
  function fill() {
    const s = h.sim.state;
    if (asked.type === 'tree') {
      const q = h.sim.ask(asked.it.id); if (!q) return ask(null);
      const g = asked.it.g, name = kindName(q.kind, g), yrs = Math.max(0, Math.floor(q.years)), ph = (s.t % YEAR) / YEAR;
      let now;
      if (q.dead) now = `${ENDS[q.how]} after ${plural(yrs, 'year')}. ${q.fallen ? 'It feeds the soil, and keeps deer off the seedlings beside it.' : 'It will stand until its roots give.'}`;
      else if (q.sick > 0.55) now = 'Blight has most of its leaves.';
      else if (q.hungry) now = 'Spending more than it earns. Shaded branches are dying back.';
      else if (q.light < q.need) now = 'In deep shade, waiting for a gap.';
      else if (q.low && s.deer.length > 9) now = 'Still within reach of the deer.';
      else if (q.hurt) now = 'A late frost caught its new leaves.';
      else if (q.blight > 0.3) now = 'The blight that likes its leaves is spreading.';
      else if (q.kin > 2) now = `${plural(q.kin, 'close relative')} nearby. Its own seed will not take here.`;
      else if (inBloom(g, ph) > 0.4) now = 'In flower.';
      else if (!q.evergreen && ph > leafFall(g) + 0.07) now = 'Bare until spring, living on its store.';
      else if (ph < 0.48) now = q.store > 0.5 ? 'Putting on wood.' : 'Growing as fast as the light allows.';
      else now = 'Laying down a store, and seed.';
      card.innerHTML = `<div class="ji">${name.kanji}</div><h2>${name.en[0].toUpperCase() + name.en.slice(1)}</h2><h3>${name.reading}</h3><p>${shape[q.shape]}, ${Math.round(q.top)} shaku. ${yrs < 1 ? 'First year.' : `${plural(yrs, 'year')} old.`}${q.rope ? ' Sacred.' : ''}${q.char ? ' Scorched.' : ''}</p>`
        + (q.dead ? '' : `<div class="duel">${brush('light', 'shade', q.light / (q.light + q.need))}${brush('footing', 'wind', q.footing)}${brush('sap', 'blight', 1 - Math.max(q.sick, q.blight * 0.6))}${brush('bark', 'fire', q.bark / (q.bark + q.fuel * 0.7 + 0.05))}</div>`)
        + `<p>${now}</p>${q.kind && !q.dead ? `<p>${q.kind.n > 1 ? `One of ${q.kind.n} of its kind` : 'The only one of its kind'}${q.from ? `, sprung from the ${kindName(q.from).en}` : ''}.</p>` : ''}`;
      return;
    }
    if (asked.type === 'deer') {
      const d = asked.it; if (!s.deer.includes(d)) return ask(null);
      card.innerHTML = `<div class="ji">鹿</div><h2>Deer</h2><h3>Shika</h3><p>${d.age < YEAR * 0.6 ? 'A fawn.' : `${plural(Math.floor(d.age / YEAR), 'year')} old.`} One of ${s.deer.length}.</p><div class="duel">${brush('fed', 'hunger', d.e / 3.4)}${brush('calm', 'wolves', d.flee ? 0.1 : s.wolves.length ? 0.65 : 0.95)}</div><p>${d.flee ? 'Running from wolves.' : d.e < 0.8 ? 'Starving. The grass is gone.' : s.snow > 0.3 ? 'Snow hides the grass, so it strips bark.' : 'Eats grass, and any shoot below its chin.'}</p>`; return;
    }
    if (asked.type === 'wolf') {
      const w = asked.it; if (!s.wolves.includes(w)) return ask(null);
      card.innerHTML = `<div class="ji">狼</div><h2>Wolf</h2><h3>Ōkami</h3><p>One of ${s.wolves.length}, with ${plural(s.deer.length, 'deer').replace('deers', 'deer')} to follow.</p><div class="duel">${brush('fed', 'hunger', w.e / 2)}</div><p>${w.e > 1.2 ? 'Fed, and resting.' : 'Hunting. Where it goes the deer do not stand and graze.'}</p>`; return;
    }
    if (asked.type === 'bamboo') {
      const b = s.clans[asked.it.id]; if (!b) return ask(null); const yrs = Math.floor((s.t - b.born) / YEAR), left = Math.round((b.span - (s.t - b.born)) / YEAR);
      card.innerHTML = `<div class="ji">竹</div><h2>Bamboo</h2><h3>Take</h3><p>One plant, ${b.n * 2} paces of it, ${plural(yrs, 'year')} old.</p><p>${b.ends ? 'It has flowered. Every cane is dying, and light is coming back.' : left < 3 ? 'Close to its one flowering, and its death.' : 'Few seedlings live under it. It will flower once, then die all together.'}</p>`; return;
    }
    const o = asked.it, left = Math.max(1, Math.ceil(12 - (s.t - o.t) / YEAR)), lamp = o.k === 'lantern', count = s.deer.filter((d) => Math.abs(((d.x - o.x + 360) % 240) - 120) < 13).length;
    card.innerHTML = `<div class="ji">${lamp ? '灯籠' : '祠'}</div><h2>${lamp ? 'Stone lantern' : 'Shrine'}</h2><h3>${lamp ? 'Tōrō' : 'Hokora'}</h3><p>${lamp ? 'Deer keep out of its light, so seedlings near it live.' : 'Deer gather here. Shoots are eaten, and the soil grows rich.'}</p><p>${count ? `${count} deer near it now.` : 'No deer near it now.'} Stands ${plural(left, 'more year').replace('years', 'years')}.</p>`;
  }
  function place() {
    if (!asked || phone.matches) return;
    const p = asked.type === 'tree' ? view.project(asked.it) : view.spot(asked); if (!p) return ask(null);
    const w = 266, right = p.x + 52 + w < innerWidth - 40, x = right ? p.x + 52 : p.x - 52 - w, hgt = card.offsetHeight;
    card.style.left = `${Math.max(104, x)}px`; card.style.top = `${Math.max(40, Math.min(innerHeight - hgt - 62, (p.top + p.y) / 2 - hgt / 2))}px`;
  }

  /* foot links */
  const links = $('links'), paces = el('span'); paces.id = 'pace';
  const pb = [['‖', 0], ['1', 1], ['2', 4], ['3', 16]].map(([t, v]) => { const b = el('button', '', t); b.setAttribute('aria-label', v ? `Speed ${v}` : 'Pause'); b.onclick = () => go(v || (h.speed ? 0 : pace)); paces.append(b); return [b, v]; });
  function go(v) { if (v) pace = v; h.setSpeed(v); for (const [b, k] of pb) b.classList.toggle('on', k === h.speed); }
  const book = createBook(h, view, sound), ranks = createRanks(h);
  const link = (ji, en, f) => { const b = el('button', '', `<span>${ji}</span>${en}`); b.onclick = () => { sound.start(); f(); }; links.append(b); return b; };
  links.append(paces); const bookLink = link('画帖', 'Album', () => { ask(null); book.open(); }); link('番付', 'Balance', () => { ask(null); ranks.open(); });
  const news = el('sup', 'new'); bookLink.append(news);
  const journey = createJourney(h, view, sound, tell), trip = link('旅', 'Journey', () => { ask(null); arm(null); journey.boat(); }); trip.hidden = true; links.insertBefore(trip, bookLink);
  go(h.speed);

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); wake = performance.now();
    if (k === ' ') { e.preventDefault(); go(h.speed ? 0 : pace); } else if (PACE[+k - 1] && k !== '0') go(PACE[+k - 1]);
    else if (k === 'h') hide(!bare); else if (k === 'm') { sound.mute(); tell(sound.quiet ? 'Sound off.' : 'Sound on.', 3); }
    else if (k === 'escape') { if (!book.close() && !ranks.close() && !journey.close()) { ask(null); arm(null); if (bare) hide(false); } }
    else if (k === 'arrowleft' || k === 'arrowright') { if (!book.isOpen()) vel = (k === 'arrowleft' ? -1 : 1) * 26; else book.step(k === 'arrowleft' ? -1 : 1); }
    else if (k === 'a') book.isOpen() ? book.close() : book.open(); else if (k === 'b') ranks.isOpen() ? ranks.close() : ranks.open(); else if (k === 'j' && !trip.hidden) journey.isOpen() ? journey.close() : journey.boat();
  });
  document.addEventListener('visibilitychange', () => sound.rest(document.hidden));
  // with the interface hidden there is no button to bring it back, so a second finger or double tap does
  sheet.addEventListener('dblclick', () => { if (bare) hide(false); });

  /* news */
  const kn = (id) => { const k = h.sim.state.kinds[id]; return k ? nameOf(k.form, k.mod).en : 'new kind'; };
  const cap1 = (t) => t[0].toUpperCase() + t.slice(1);
  let shownAt = -1e9, unseen = 0;
  function showFresh(n, rare) {
    const s = h.sim.state, rec = rare ? Object.values(s.series).find((a) => a.n === n) : s.album.find((a) => a.n === n); if (!rec) return; const now = performance.now();
    const c = book.titled(rec); tell(rare ? `A sheet for the Series: ${c.en}.` : `A print is pulled: ${c.en}, ${nameOf(rec.form, rec.mod).en}.`, rare ? 5 : 3, rare ? 14 : 8);
    if ((!rare && now - shownAt < 9000) || book.isOpen() || bare) return; shownAt = now;
    fresh.classList.remove('up'); fresh.replaceChildren(book.mount(rec, 336, true)); sound.clack(2);
    requestAnimationFrame(() => fresh.classList.add('up')); clearTimeout(showFresh.t); showFresh.t = setTimeout(() => fresh.classList.remove('up'), rare ? 14000 : 7500); fresh.onclick = () => { fresh.classList.remove('up'); book.enlarge(rec); };
  }
  const SAYS = {
    storm: (e) => [e.force > 1.1 ? 'A great storm.' : 'A storm crosses the wood.', 2], fire: () => ['Fire in the litter.', 2], bolt: (e) => [`Lightning takes the tallest tree, ${Math.round(e.top)} shaku.`, 4],
    era: (e) => [e.by ? `You proclaim ${ERAS[e.k].reading}: ${ERAS[e.k].en}.` : `A new era begins: ${ERAS[e.k].reading}, ${ERAS[e.k].en}.`, 4], surge: () => ['The sea comes over the beach.', 4], erupt: (e) => [e.force > 1 ? 'The mountain splits. Lava runs through the wood.' : 'The mountain spills over.', 4], bambooflower: (e) => [e.n > 8 ? 'A whole grove of bamboo is in flower. It will be dead by next year.' : 'Bamboo flowers, and will die.', 3],
    comet: () => ['A broom star stands in the night sky.', 4], rainbow: () => ['A rainbow, while the rain leaves.', 3], foxfire: () => ['Foxfire, under a bare tree.', 4], whitestag: () => ['A white fawn is born.', 4], blight: () => ['A blight breaks out among one kind of leaf.', 2],
    newkind: (e) => [`A new kind: the ${kn(e.kind)}.`, 1], newform: (e) => [`The ${kn(e.kind)} now stands above the rest.`, 3], extinct: (e) => [`The ${nameOf(e.form, e.mod).en} is gone.`, 2],
    firstsnow: () => ['First snow.', 2], frost: () => ['A late frost burns the new leaves.', 2], wolf: () => ['Wolves come down from the hills.', 2], hunt: () => ['The wolves take a deer.', 1], blossom: (e) => [e.n > 1 ? `${e.n} trees in flower.` : 'A tree in flower.', 1],
    nest: () => ['The crane has chosen a crown.', 2], nestlost: () => ['The nest is lost with its tree.', 2], cranesgone: () => ['A crane leaves for the marshes.', 1], snowbreak: () => ['A branch breaks under snow.', 1],
    giant: (e) => [`Tallest yet: ${Math.round(e.top)} shaku.`, 2], elder: (e) => [`Oldest yet: ${Math.floor(e.years)} years.`, 2], sown: () => ['Seed scattered.', 3], roped: () => ['A sacred rope is tied.', 3], grafted: () => ['The graft takes.', 3], rainfall: () => ['Rain comes.', 3], cranes: () => ['A crane answers.', 3], placed: (e) => [e.k === 'lantern' ? 'The lantern is lit.' : 'The shrine is raised.', 3],
    carved: (e) => [`${TOOLS[e.id].name} seal carved.`, 3], death: (e) => [`${{ blight: 'Blight kills', fire: 'Fire kills', storm: 'The storm throws', axe: 'Down comes', age: 'Age takes', hunger: 'Hunger takes', shade: 'Shade takes', salt: 'Salt kills', lava: 'Lava takes', snow: 'Snow breaks' }[e.how] ?? 'Gone:'} a ${Math.round(e.top)}-shaku ${kn(e.kind)}.`, e.top > 22 ? 2 : 1],
  };
  function events(list) {
    for (const e of list) { view.notice(e); if (e.type === 'print') { unseen++; showFresh(e.n, e.rare); } else if (SAYS[e.type]) { const [t, r] = SAYS[e.type](e); tell(t, r); } }
  }

  /* each frame */
  const scene = document.querySelector('#title .scene'), strip = document.querySelector('#title .strip'), en = document.querySelector('#title .en');
  let away = null;
  function frame(h, { dt }) {
    const s = h.sim.state, now = performance.now();
    if (h.catchup) {
      if (!away && h.catchup.total > 60) { away = el('div', 'veil open', '<b>留守</b><span></span><div><i></i></div>'); away.id = 'away'; document.body.append(away); wasAway = { pulled: s.pulled, t: s.t }; }
      if (away) { away.children[1].textContent = `${n1(h.catchup.total / 3600)} hours of growth`; away.lastChild.style.setProperty('--v', h.catchup.done / h.catchup.total); }
    } else if (away) {
      const n = s.pulled - wasAway.pulled; away.classList.remove('open'); const a = away; away = null; setTimeout(() => a.remove(), 500);
      unseen += n; tell(`${Math.round((s.t - wasAway.t) / YEAR)} years passed. ${n ? `${plural(n, 'print')} pulled while you were out.` : ''}`, 4, 12);
    }
    if (Math.abs(vel) > 0.02) { if (!press) view.cam = wrap(view.cam + vel * dt); vel *= Math.exp(-dt * 3.2); }
    // left alone, the picture walks
    else if (now - wake > 25000 && !asked && !tool && !book.isOpen() && !ranks.isOpen() && !journey.isOpen() && h.speed) view.cam = wrap(view.cam + 0.32 * dt * Math.min(1, (now - wake - 25000) / 6000));
    if (asked) { if (now - lastCard > 500) { lastCard = now; fill(); } place(); }
    if (now - lastHud < 160) return; lastHud = now;
    sound.frame(s, !h.speed);
    const ph = (s.t % YEAR) / YEAR, hr = (s.t % DAY) / DAY, se = seasonOf(ph), ho = hourName(hr), key = se.ji + ho.ji, yr = Math.floor(s.t / YEAR) + 1;
    if (scene.textContent !== key) { scene.textContent = key; scene.style.setProperty('--hue', HUES[se.name]); }
    const t = `${cap1(se.name)}, ${ho.name}${s.falling === 1 ? ', rain' : s.falling === 2 ? ', snow' : ''}. Year ${yr}, ${ERAS[s.era].en}`; if (en.textContent !== t) { en.textContent = t; strip.textContent = LANDS[s.world].strip; }
    if (ho.name === 'dusk' && bellFor !== Math.floor(s.t / DAY)) { bellFor = Math.floor(s.t / DAY); if (h.speed === 1) sound.bell(); }
    buildSeals(); const acts = h.sim.actions(), next = acts.find((a) => a.id.startsWith('carve:'));
    put(stone.children[1], Math.floor(s.ink)); stone.firstChild.style.setProperty('--full', Math.min(1, s.ink / (next?.cost ?? 100)));
    for (const a of acts) {
      const b = seals.get(a.id), blank = a.id.startsWith('carve:'); if (!b) continue;
      b.classList.toggle('ready', blank && a.ready); b.classList.toggle('poor', !blank && !a.ready); put(b.children[2], a.cost);
      if (!blank) b.children[1].style.setProperty('--wet', Math.min(1, (s.wear[a.id] ?? 0) / 6));
    }
    if (book.isOpen()) unseen = 0; put(news, unseen || '');
    if (now > until) { rank = 0; idle(s, acts, next); }
  }
  let tips = 0;
  function idle(s, acts, next) {
    if (next?.ready) return tell(`Enough ink to carve ${TOOLS[next.id.slice(6)].name}: tap the outlined seal.`, 0, 9);
    if (s.owned.length < 2) { const T = ['Drag to walk. Tap a tree to ask about it.', 'Prints earn ink. So does a tall and varied wood.', 'Tap the seed seal, then drag from a tree to bare ground.']; return tell(T[tips++ % T.length], 0, 11); }
    const m = h.sim.metrics(); tell(m.kinds < 9 ? 'Few kinds left. Blight likes that.' : s.world === 'iso' && m.held > 0.45 ? 'Salt reaches far inland. The front row is thin.' : s.world === 'kazan' && s.fury > 0.8 ? 'Smoke thickens over the mountain.' : s.world === 'take' && m.held > 0.62 ? 'Bamboo has most of the valley.' : m.deer > 18 ? 'Too many deer. Nothing young survives.' : m.litter > 0.8 ? 'Litter lies deep. It wants a spark.' : m.cover < 0.55 ? 'Open ground, and seed on its way.' : `${plural(Math.round(m.kinds), 'kind')} of tree share the ground.`, 0, 14);
  }
  return { frame, events, ask, arm };
}
