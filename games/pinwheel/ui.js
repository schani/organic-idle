// Notes on the plate: input, callouts, the balance scales, the table of elements and the atlas.
import { UNLOCKS, FORMS } from './sim.js';
import { GROUNDS, HOME } from './worlds.js';
import { ELEMENTS, PROCESS } from './elements.js';
import { ruin, place } from './names.js';
import { album } from './album.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
// Replacing a button between press and release would swallow the click.
let pressed = null;
addEventListener('pointerdown', (e) => { pressed = e.target; }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => setTimeout(() => { pressed = null; }), true);
const html = (el, s) => { if (el._s !== s && !(pressed && el.contains(pressed))) { el._s = s; el.innerHTML = s; } };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const myr = (s) => (s < 1000 ? `${Math.max(1, Math.round(s))} million years` : `${(s / 1000).toFixed(1)} billion years`);
const YEAR = 130; // seconds for one turn at two thirds of the radius
const BY = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e]));
const TINT = { bb: '#c8d2da', cr: '#a7a3d8', cc: '#8fc3ea', agb: '#efc987', ia: '#e9ece4', ns: '#e79a8a' };
const BANDS = [['visible', 'Visible'], ['infrared', 'Infrared'], ['radio', '21 cm'], ['xray', 'X-ray']];

const TOLD = {
  ignite: 'Oxygen. You can light a dark cloud now: double-tap it. The fire runs as far as the gas lies dense.',
  infrared: 'Carbon. The dust itself can be photographed now: try the infrared.',
  radio: 'Argon. At 21 cm you see cold gas, and where the next stars can form.',
  dwarf: 'Aluminium. Press in the empty sky, draw a line, and let go to send a dwarf galaxy along it.',
  core: 'Iron. Press and hold on the core to feed it. Tap it to starve it.',
  globular: 'Barium. Tap the sky beside the disc to set a globular cluster in orbit. It lights gas where it crosses.',
  worlds: 'Phosphorus. You can see now which quiet places are alive.',
  xray: 'Chromium. X-rays show the hot halo that holds back the rain.',
  bar: 'Potassium. Tap the core to stir up a bar. It drags gas inward.',
  collide: 'Osmium. Tap old quiet disc to bring two neutron stars together.',
  ark: 'Molybdenum. A world that lives a billion years now builds an ark.',
  companion: 'Titanium. Tap the sky to invite a companion. While it stays, it raises two great arms.',
  voyage: 'Fluorine. An ark can cross to another galaxy, and one stands ready. Tap a faint galaxy in the sky.',
};
const HOW = {
  gas: (s) => `Press and draw on the disc. Gas falls where you point and lies there, dark, until a star beside it explodes.${s.web.f < 0.6 ? ' The thread it comes from is thin just now.' : s.web.f > 1.6 ? ' The thread it comes from runs thick just now.' : ''}`,
  dwarf: () => 'Press in the empty sky, draw to where it should go, let go. Past the edge it pulls out tails. Through the core it rings the whole disc.',
  glob: () => 'Tap the sky beside the disc to set a globular cluster in orbit.',
  ark: (s) => `Every world that lives a billion years builds one. Tap a living world to settle another${s.unlocks.includes('voyage') ? ', or a faint galaxy in the sky to leave for it' : ''}.`,
};
const MOOD = { ...Object.fromEntries(Object.entries(FORMS).map(([k, f]) => [k, f.name])), grand: (m) => `${{ 3: 'Three', 4: 'Four' }[m] ?? 'Two'} great arms`, splash: 'A ring runs outward' };
const CARGO = {
  life: ['a living world', 'Its descendants settle poor ground and outlast nearby blasts.'],
  glob: ['a globular cluster', 'It keeps its stars, and lights gas wherever it crosses.'],
  metals: ['a thread of our own gas', 'All the gas you pour there will be rich, and cool fast.'],
};
const FAR = {
  home: 'A spiral in a quiet field.', ragged: 'A small one, all gas and no shape.',
  windward: 'An old smooth one, falling through a crowd of galaxies.', pair: 'Two, too close to tell apart from here.',
};

export function createUI(view, getHost) {
  const sky = $('sky'), ink = $('ink'), g = ink.getContext('2d'), note = $('note'), sheet = $('sheet'), hint = $('hint');
  const h = () => getHost(), act = (id, p) => h().act(id, p);
  const has = (id) => h().sim.s.unlocks.includes(id);
  let sel = null, marks = [], hintUntil = 0, queue = [], poured = 0, tab = 'table', picked = 'O', latest = null, last = 0, inkW = 0, inkAt = 0, inkSize = 0, wait = null, seen = new Map(), wanted = [], shotFor = '', nextShot = 0, hover = null, trace = null, traceAt = 0;
  const ear = createSound(), key = (id) => `${h().sim.s.seed}:${id}`, keep = !/[?&](seed|warp|fresh|nosave|world)\b/.test(location.search);

  const say = (text, secs = 7) => { queue.push([text, secs]); };
  function speakNext(now) {
    if (now < hintUntil) return;
    if (!queue.length) { hint.classList.remove('on'); return; }
    const [t, s] = queue.shift(); hint.textContent = t; hint.classList.add('on'); hintUntil = now + s;
  }

  // --- pointer ----------------------------------------------------------------
  const pts = new Map(); let mode = null, hold = 0, start = null, pinch = 0, twist = 0, lastTap = 0, aim = null, streamAt = 0;
  const onDisc = (p) => p && p.r < 0.98, onCore = (p) => p && p.r < 0.085;
  sky.addEventListener('pointerdown', (e) => {
    try { sky.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { start = { x: e.clientX, y: e.clientY, t: performance.now() }; mode = 'press'; hold = setTimeout(held, 330); }
    else { clearTimeout(hold); mode = 'pinch'; aim = null; [pinch, twist] = span(); }
  });
  const span = () => { const [a, b] = [...pts.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  function held() {
    const p = view.pick(start.x, start.y);
    if (onCore(p) && has('core')) { mode = 'feed'; streamAt = 0; close(); }
    else if (onDisc(p)) { mode = 'pour'; streamAt = 0; close(); }
    else if (has('dwarf')) {
      if (h().sim.s.stock.dwarf >= 1) { mode = 'aim'; aim = { x: start.x, y: start.y, to: null }; close(); } else say('No dwarf galaxy is near enough yet.', 4);
    }
  }
  sky.addEventListener('pointermove', (e) => {
    hover = [e.clientX, e.clientY];
    const q = pts.get(e.pointerId); if (!q) return;
    const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY;
    if (mode === 'press' && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) { clearTimeout(hold); mode = 'orbit'; sky.style.cursor = 'grabbing'; }
    if (mode === 'orbit') { if (e.shiftKey) view.spin(dx * 0.005); else view.orbit(dx, dy); }
    if (mode === 'pour') start.x = e.clientX, start.y = e.clientY;
    if (mode === 'aim') aim.to = [e.clientX, e.clientY];
    if (mode === 'pinch' && pts.size === 2) { const [d, a] = span(), m = [...pts.values()]; view.zoom(d / (pinch || d), (m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2); let t = a - twist; if (Math.abs(t) < 1) view.spin(-t); pinch = d; twist = a; }
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(hold); sky.style.cursor = '';
    if (mode === 'press' && e.type === 'pointerup') tap(start.x, start.y);
    if (mode === 'aim') {
      const a = view.pick(aim.x, aim.y), b = aim.to ? view.pick(...aim.to) : { x: 0.62, y: 0.5 };
      if (a && b && act('dwarf', { x: a.x, y: a.y, x2: b.x, y2: b.y })) say('A dwarf galaxy falls towards the disc.', 4);
      aim = trace = null;
    }
    mode = pts.size ? 'orbit' : null;
  };
  sky.addEventListener('pointerup', up); sky.addEventListener('pointercancel', up);
  sky.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
  sky.addEventListener('contextmenu', (e) => e.preventDefault());

  function tap(x, y) {
    const p = view.pick(x, y), now = performance.now(), twice = now - lastTap < 320; lastTap = now;
    if (!p) return close();
    if (wait) { const w = wait; wait = null; if (act(w.id, { x: p.x, y: p.y })) say(w.done, 6); else say(w.fail, 5); return close(); }
    if (twice && has('ignite') && onDisc(p)) { if (light(p)) return close(); }
    $('ui').classList.remove('weighing');
    const o = view.other(x, y); if (o) { sel = { kind: 'other', id: o }; return; }
    for (const m of marks) if (m.screen && Math.hypot(m.screen[0] - x, m.screen[1] - y) < 26) { sel = { kind: 'mark', m }; return; }
    const v = visitorAt(x, y); if (v) { sel = v; return; }
    const f = h().sim.look(p.x, p.y);
    sel = { ...f, x: p.x, y: p.y, sx: x, sy: y, opened: now };
  }
  function visitorAt(x, y) {
    const s = h().sim.s, near = (q, id) => { const a = view.at(...q); return a && Math.hypot(a[0] - x, a[1] - y) < 34 ? id : null; }, R = 59.5;
    for (const d of s.dwarfs) if (near([d.x / R, d.y / R, d.z / R], 1)) return { kind: 'dwarf', id: d.id };
    for (const b of s.globs) { const q = h().sim.globAt(b); if (near([q.x / R, q.y / R, q.z / R], 1)) return { kind: 'glob', id: b.id }; }
    return null;
  }
  const close = () => { sel = null; };
  const light = (p) => { const ok = act('ignite', { x: p.x, y: p.y }); if (!ok) say('Nothing here is dense enough to light.', 4); return ok; };

  function pourStream(now) {
    if (now < streamAt) return;
    if (mode === 'feed') { streamAt = now + 0.4; if (act('feed')) view.feed(); return; }
    if (mode !== 'pour') return;
    streamAt = now + 0.085;
    const p = view.pick(start.x, start.y); if (!onDisc(p)) return;
    if (act('pour', { x: p.x, y: p.y })) { view.pour(p.x, p.y); ear.pour(); if (++poured === 8) say('It lies there dark. When a star beside it explodes, it will catch.', 7); }
    else { mode = null; say('That was all the thread between the galaxies held. It refills by itself.', 6); }
  }

  // --- callout ------------------------------------------------------------------
  const VERBS = {
    ignite: { label: 'light it', run: (o) => light(o) },
    pour: { label: 'pour gas', run: (o) => { for (let i = 0; i < 4; i++) if (act('pour', o)) view.pour(o.x, o.y); } },
    collide: { label: 'collide two neutron stars', run: (o) => act('collide', o) },
    feed: { label: 'feed', run: () => { if (act('feed')) { view.feed(); say('Gas spirals in. Hold on the core to keep it coming.', 5); } } },
    starve: { label: 'starve', run: () => act('starve') && say('The inner disc is lifted off the core. Few stars will form there for a while.', 6) },
    bar: { label: 'stir up a bar', run: (o) => act('bar', { x: 0.5 + (o.x - 0.5) * 9 || 0.6, y: 0.5 + (o.y - 0.5) * 9 }) },
    globular: { label: 'set a globular cluster', run: (o) => act('globular', o) && say('A million old stars on one orbit. Watch where it crosses the disc.', 6) },
    companion: { label: 'invite a companion', run: (o) => act('companion', o) && say('A companion settles into orbit.', 5) },
    ark: { label: 'send an ark', run: () => { wait = { id: 'ark', done: 'The ark has landed.', fail: 'The ark cannot live there.' }; say('Now tap where it should go.', 5); } },
  };
  const verb = (id) => { const a = h().sim.actions().find((q) => q.id === id); return a ? `<button data-verb="${id}" ${a.ready ? '' : 'disabled'}>${VERBS[id].label}</button>` : ''; };

  function describe(o) {
    const s = h().sim.s, sim = h().sim;
    if (o.kind === 'mark') return [o.m.title, o.m.text, ''];
    if (o.kind === 'other') {
      const W = GROUNDS[o.id], L = s.left[o.id], open = has('voyage'), can = L || s.stock.ark >= 1, last = L ? `As you left it: ${(typeof MOOD[L.mood] === 'function' ? MOOD[L.mood](2) : MOOD[L.mood] ?? 'young').toLowerCase()}, year ${(L.t / YEAR).toFixed(0)}. ` : '';
      const text = open ? `${L ? last : W.desc} ${can ? `What will the ark carry${L ? ' back' : ''}?` : 'You need an ark. A world that lives a billion years will build one.'}` : `${FAR[o.id]} Too far, until the living worlds here learn to travel.`;
      return [W.title, text, open && can ? `<div class="way">${Object.entries(CARGO).map(([c, [name, why]]) => `<button data-go="${c}" ${c === 'life' && !s.worlds.length ? 'disabled' : ''}>${name}<small>${why}</small></button>`).join('')}</div>` : ''];
    }
    if (o.kind === 'dwarf') { const d = s.dwarfs.find((q) => q.id === o.id); if (!d) return null; if (d.mate) return [`${place(d.id)}, the other one`, `${Math.hypot(d.x, d.y, d.z) < 90 ? 'At its closest. Each tears at the other\u2019s edge.' : 'On its way round. It comes back a little closer each time, until they are one.'}`, '']; return [`Dwarf ${place(d.id)}`, d.kin ? 'A companion on a long orbit. Its pull keeps raising two arms.' : `Falling through the halo with ${Math.round(d.gas)} parts of fresh gas. The disc drags on it, and in the end will swallow it.`, '']; }
    if (o.kind === 'glob') { const b = s.globs.find((q) => q.id === o.id); if (!b) return null; return [`Globular ${place(b.id)}`, `Crossed the disc ${b.hits} times. Each crossing lights the gas it hits and strips a few stars; ${Math.round(b.m * 100)}% remain.`, '']; }
    if (o.kind === 'sky') return ['Deep sky', s.dwarfs.length ? 'Something is on its way in.' : 'Thin gas drifts here, on its way to the halo.', verb('globular') + verb('companion')];
    if (o.kind === 'core') {
      const f = sim.look(0.5, 0.5);
      return [f.lit ? 'Quasar' : 'The core', f.lit ? 'The black hole is feeding. Its jets reach into the halo, and its wind blows its own food away.' : `A sleeping black hole. Gas gathers around it: ${Math.round((f.fuel / f.need) * 100)}% of what it takes to light.${f.bar > 0.1 ? ' The bar is carrying more in.' : f.stirred ? ' The disc is still hot from the last bar.' : ''}`, verb('feed') + verb('starve') + verb('bar')];
    }
    const p = sim.look(o.x, o.y), age = p.age;
    if (p.kind === 'world' || o.world) {
      const w = s.worlds.find((v) => v.id === (o.world?.id ?? p.world.id));
      if (!w) return [`${place(o.world.id)} is silent`, 'A star died too close.', ''];
      const q = sim.look(...Object.values(worldXY(w.c)));
      return [place(w.id), `A living world, ${myr(s.t - w.t)} old${w.from ? `, settled from ${place(w.from)}` : ''}. ${q.burning ? 'A star next door is about to explode.' : q.ripe > 1 ? 'The clouds around it are getting dense.' : 'The sky around it is quiet.'}`, verb('ark')];
    }
    const nearby = p.burning ? `${p.burning === 1 ? 'A cluster' : 'Clusters'} next door will push on it soon.` : 'Nothing near it is burning.';
    if (age < 5) return ['Newborn cluster', 'Blue giants light the gas around them pink. They will explode in a moment.', ''];
    if (age < 13) return ['Exploding giants', `The blast sweeps gas into its neighbours. ${p.ripe ? `${cap(['none', 'one', 'two', 'three', 'four', 'five', 'six'][p.ripe])} of them ${p.ripe === 1 ? 'is' : 'are'} dense enough to catch.` : 'None of them is dense enough to catch.'}`, ''];
    if (age < 90) return [`Star cluster, ${myr(age)}`, 'Its brightest stars are gone and so is its gas. It reddens, spreads out, and waits for rain.', verb('pour')];
    if (p.ripeness > 0.62) return ['Dark cloud', `Cold, dusty, and dense enough to catch. ${nearby}`, verb('ignite') + verb('pour')];
    if (p.ripeness > 0.25) return ['Thin gas', `Cooling and gathering, not yet dense enough. ${nearby}`, verb('pour') + verb('ignite') + verb('collide')];
    return ['Empty disc', `Old stars and very little gas. ${p.warm > p.gas ? 'What there is is still too warm to form stars.' : 'It waits for rain from the halo.'}`, verb('pour') + verb('collide')];
  }
  const worldXY = (c) => { const p = view.cellPlace(c); return { x: 0.5 + p[0] * 0.4, y: 0.5 + p[1] * 0.4 }; };
  note.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]'); if (go && sel?.kind === 'other') { leave(sel.id, go.dataset.go); return; }
    const b = e.target.closest('[data-verb]'); if (!b || !sel) return; const o = here(sel); VERBS[b.dataset.verb].run(o); if (b.dataset.verb !== 'pour') close(); });
  function leave(id, cargo) {
    if (sky.classList.contains('crossing')) return;
    const from = GROUNDS[h().sim.s.world].title; close(); sky.classList.add('crossing');
    setTimeout(() => { sky.classList.remove('crossing'); land(id, cargo, from); }, 1100);
  }
  function land(id, cargo, from) {
    if (!act('travel', { world: id, cargo })) return say('No ark is ready.', 4);
    marks = []; queue = []; past = {}; hintUntil = 0; h().save();
    say(`${GROUNDS[id].title}. ${GROUNDS[id].desc}`, 12); say(`You brought ${CARGO[cargo][0]} from ${from}. It hangs in this sky now, a faint smudge.`, 9);
  }
  // The point a callout refers to, carried round with its cell.
  const here = (o) => (o.c !== undefined ? { ...worldXY(o.world ? o.world.c : o.c) } : { x: o.x ?? 0.5, y: o.y ?? 0.5 });

  function drawNote() {
    $('ui').classList.toggle('noted', !!sel);
    if (!sel) { note.hidden = true; return; }
    if (sel.c !== undefined) Object.assign(sel, here(sel));
    const d = describe(sel); if (!d) { sel = null; return; }
    let at;
    if (sel.kind === 'mark') at = sel.m.screen; else if (sel.kind === 'other') at = view.otherAt(sel.id); else if (sel.kind === 'dwarf' || sel.kind === 'glob') { const s = h().sim.s, q = sel.kind === 'dwarf' ? s.dwarfs.find((v) => v.id === sel.id) : h().sim.globAt(s.globs.find((v) => v.id === sel.id)); at = view.at(q.x / 59.5, q.y / 59.5, q.z / 59.5); }
    else if (sel.kind === 'core') at = view.at(0, 0, 0); else at = view.where(sel.x, sel.y);
    if (!at || at[0] < 0 || at[1] < 0 || at[0] > innerWidth || at[1] > innerHeight) { sel = null; return; }
    note.hidden = false;
    html(note, `<h2>${d[0]}</h2><p>${d[1]}</p>${d[2]}`);
    const W = innerWidth, H = innerHeight, w = note.offsetWidth, nh = note.offsetHeight, small = W < 760, right = small || (at[0] > W / 2 ? at[0] + w + 76 < W : at[0] - w - 76 < 0);
    // The text stays put to be read and clicked; only its leader follows the cell.
    if (!sel.box || Math.hypot(at[0] - sel.from[0], at[1] - sel.from[1]) > 150) { sel.box = small ? [Math.min(W - w - 14, Math.max(14, at[0] - w / 2)), at[1] > H * 0.47 ? at[1] - nh - 40 : at[1] + 40] : [Math.min(W - w - 14, Math.max(14, right ? at[0] + 62 : at[0] - 62 - w)), Math.min(H - nh - 170, Math.max(at[0] < W * 0.4 || at[0] > W * 0.68 ? 176 : 96, at[1] - 74))]; sel.from = at; note.style.textAlign = right ? 'left' : 'right'; }
    const [x, y] = sel.box;
    note.style.transform = `translate(${x}px,${y}px)`;
    const below = y > at[1], ex = small ? Math.min(x + w - 20, Math.max(x + 20, at[0])) : x > at[0] ? x - 9 : x + w + 9, ey = small ? (below ? y - 6 : y + nh + 6) : y + 11, a = Math.atan2(ey - at[1], ex - at[0]);
    g.beginPath(); g.arc(at[0], at[1], 9, 0, 7); g.moveTo(at[0] + 9 * Math.cos(a), at[1] + 9 * Math.sin(a)); g.lineTo(ex, ey); g.stroke();
  }

  // --- ink: circles, leaders, scale bar -----------------------------------------
  function drawInk(now) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    const size = view.scale(), calm = !sel && !marks.length && !aim && !mode && Math.abs(size / inkSize - 1) < 0.002 && inkW === W * dpr + H, dots = view.bandAt === 0 && h().sim.s.worlds.length > 0;
    if (calm && now < inkAt) return; // at rest only the dots of living worlds move, slowly
    inkAt = !calm ? 0 : now + (!dots ? 0.2 : view.cam.zoom < 1.8 ? 0.03 : 0); inkSize = size;
    if (inkW !== W * dpr + H) { inkW = W * dpr + H; ink.width = W * dpr; ink.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = '#e2e8ecb0'; g.fillStyle = '#e2e8ec'; g.lineWidth = 1; g.font = '14px "Jost Plate"'; g.shadowColor = '#000'; g.shadowBlur = 4;
    const s = h().sim.s, small = W < 760, zoom = view.cam.zoom;
    if (sheet.hidden) for (const id of Object.keys(GROUNDS)) { // names of the other galaxies, near the pointer or once they can be reached
      const p = id !== s.world && view.otherAt(id); if (!p || sel?.kind === 'other') continue;
      const d = hover && !small ? Math.hypot(hover[0] - p[0], hover[1] - p[1]) : 99, a = Math.max(d < 70 ? 0.9 : 0, has('voyage') && zoom < 1.6 ? 0.45 : 0); if (!a) continue;
      g.globalAlpha = a; g.textAlign = p[0] > W * 0.6 ? 'right' : 'left'; g.fillText(GROUNDS[id].title, p[0] + (p[0] > W * 0.6 ? -26 : 26), p[1] + 4); g.textAlign = 'left'; g.globalAlpha = 1;
    }
    if (view.bandAt === 0 && has('worlds')) {
      g.save();
      for (const v of s.worlds) {
        const p = view.cell(v.c); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue;
        const old = Math.min(1, (s.t - v.t) / 900); g.globalAlpha = Math.min(1, (s.t - v.t) / 6) * (0.35 + 0.5 * old);
        g.fillStyle = g.strokeStyle = '#b7e6a4'; g.beginPath();
        if (zoom > 1.8) { // a small orbit, with something on it
          const R = Math.min(15, 4 + zoom), a = now * 0.35 + v.id, tl = v.id * 2.4, cx = Math.cos(tl), sx = Math.sin(tl), u = R * Math.cos(a), w = R * 0.38 * Math.sin(a);
          g.lineWidth = 0.8; g.ellipse(p[0], p[1], R, R * 0.38, tl, 0, 7); g.stroke(); g.beginPath(); g.arc(p[0] + cx * u - sx * w, p[1] + sx * u + cx * w, 1.7, 0, 7); g.fill();
        } else { g.arc(p[0], p[1], 1.3, 0, 7); g.fill(); }
        if (zoom > 3.5 && old > 0.3) g.fillText(place(v.id), p[0] + 20, p[1] + 4);
      }
      g.restore();
    }
    marks = marks.filter((m) => now < m.until || sel?.m === m);
    for (const m of marks) {
      m.screen = m.c !== undefined ? view.cell(m.c) : view.at(...m.p); if (!m.screen) continue;
      const q = m.screen, a = Math.min(1, (now - m.at) * 2, (m.until - now) * 0.7); if (a <= 0) continue;
      const tw = Math.max(g.measureText(m.title).width, small ? 0 : g.measureText(m.sub ?? '').width), need = tw + (m.r ?? 13) + 60, out = q[0] < W / 2 ? -1 : 1, dir = m.dir ??= (out < 0 ? q[0] : W - q[0]) > need ? out : -out; // outward if the words fit
      g.globalAlpha = a; g.beginPath(); g.arc(q[0], q[1], m.r ?? 13, 0, 7);
      const r = (m.r ?? 13) * 0.71, tx = q[0] + dir * (r + 34), ty = q[1] - r - 26; g.moveTo(q[0] + dir * r, q[1] - r); g.lineTo(tx, ty); g.lineTo(tx + dir * 14, ty); g.stroke();
      if (sel?.m !== m) { g.textAlign = dir > 0 ? 'left' : 'right'; const e = dir > 0 ? Math.min(W - 10 - tw, tx + 20) : Math.max(10 + tw, tx - 20); g.fillText(m.title, e, ty + 4); g.globalAlpha = a * 0.7; if (!small) g.fillText(m.sub ?? '', e, ty + 20); }
      g.textAlign = 'left'; g.globalAlpha = 1;
    }
    if (aim) {
      const to = aim.to ?? [W / 2, H / 2], a = view.pick(aim.x, aim.y), b = view.pick(...to);
      if (a && b && now > traceAt) { traceAt = now + 0.05; trace = h().sim.trace({ x: a.x, y: a.y, x2: b.x, y2: b.y }); }
      g.beginPath(); g.arc(aim.x, aim.y, 12, 0, 7); g.stroke();
      if (trace) {
        const way = trace.out.map((q) => view.at(...q)).filter(Boolean); // the path, brightest where it starts
        g.setLineDash([2, 7]); g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = '#fff';
        for (let i = 1; i < way.length; i++) { g.globalAlpha = 1 - 0.85 * (i / way.length); g.lineDashOffset = -i * 3 - now * 14; g.beginPath(); g.moveTo(...way[i - 1]); g.lineTo(...way[i]); g.stroke(); }
        g.setLineDash([]); g.lineCap = 'butt'; g.lineWidth = 1.4; g.globalAlpha = 1;
        const hit = trace.hits[0], p = hit && view.at(...hit), deep = hit && Math.hypot(...hit) < 12 / 59.5;
        if (p) { g.beginPath(); g.arc(p[0], p[1], deep ? 16 : 7, 0, 7); g.stroke(); g.fillText(deep ? 'through the core: it will ring' : 'crosses here', p[0] + 24, p[1] - 10); }
        else g.fillText('passes the edge: tails', aim.x + 20, aim.y + 22);
      }
      g.fillText('let go to send a dwarf', aim.x + 20, aim.y - 14);
    }
    if (mode === 'pour' || mode === 'feed') { g.globalAlpha = 0.6; g.beginPath(); g.arc(start.x, start.y, 17, 0, 7); g.stroke(); g.globalAlpha = 1; }
    // the disc is 100,000 light years across
    const ly = size / 50000, len = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((v) => v * ly < (small ? 90 : 170)).pop() ?? 100, x = 28, y = H - 34;
    if (!small) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + len * ly, y); g.lineTo(x + len * ly, y - 4); g.stroke(); g.fillText(`${len.toLocaleString('en')} light years`, x + len * ly + 10, y + 3); }
  }

  // --- standing text --------------------------------------------------------------
  const pips = (n, max, c) => `<span style="--c:${c}">${Array.from({ length: max }, (_, i) => `<em class="${i < n ? 'on' : ''}"></em>`).join('')}</span>`;
  let past = {}, pastAt = 0;
  // Two forces on one line, each in its own colour. The knot is where they meet; the smear is where it has been.
  const tug = (id, a, b, v, ca, cb, goal) => {
    const q = (past[id] ??= []); if (!q.length || h().sim.s.t > pastAt) { q.push(v); if (q.length > 40) q.shift(); }
    const x = 4 + v * 124, lo = 4 + Math.min(...q) * 124, hi = 4 + Math.max(...q) * 124;
    return `<button data-scale="${id}"><span>${a}</span><svg viewBox="0 0 132 12" fill="none"><path stroke="#e2e8ec" stroke-opacity=".16" stroke-width="9" d="M${lo.toFixed(1)} 6H${hi.toFixed(1)}"/><path stroke="${ca}" stroke-width="1.5" d="M0 6H${Math.max(0, x - 4).toFixed(1)}"/><path stroke="${cb}" stroke-width="1.5" d="M${Math.min(132, x + 4).toFixed(1)} 6H132"/>${goal !== undefined ? `<path stroke="${cb}" d="M${4 + goal * 124} 1V11"/>` : ''}<circle cx="${x.toFixed(1)}" cy="6" r="2.4" fill="#fff"/></svg><span>${b}</span></button>`;
  };
  const ratio = (a, b) => b / (a + b + 1e-9);
  function drawText(s) {
    const a = s.avg, m = MOOD[s.mood] ?? MOOD.floc;
    html($('where'), GROUNDS[s.world].title);
    html($('mood'), s.core.lit && s.mood !== 'quasar' ? 'The core is lit' : typeof m === 'function' ? m(a.m) : m);
    html($('year'), `<span>Galactic year ${Math.max(0, (s.t - s.start) / YEAR).toFixed(1)}</span><span><br>${Math.round(a.births)} new cluster${Math.round(a.births) === 1 ? '' : 's'} a million years</span>`);
    const e = latest && BY[latest];
    html($('made'), `${e ? `<b>${e.sym}</b><span>${e.name}</span>` : ''}<i>${s.found.length} of ${ELEMENTS.length} elements</i><i>${s.forms.length} of ${Object.keys(FORMS).length} forms</i>`);
    const row = (id, name, body, fresh) => `<button data-how="${id}" class="${fresh ? 'new' : ''}"><b>${name}</b>${body}</button>`;
    let L = row('gas', 'gas', `<u><s style="width:${((s.stock.web / 420) * 100).toFixed(0)}%"></s></u>`);
    if (has('dwarf')) L += row('dwarf', 'dwarfs', pips(Math.floor(s.stock.dwarf), 2, '#e9cfae'));
    if (has('globular')) L += row('glob', 'globulars', pips(Math.floor(s.stock.glob), 2, '#f2cf92'));
    if (has('ark')) L += row('ark', 'arks', pips(s.stock.ark, 3, '#b7e6a4'));
    html($('stock'), L);
    const mate = s.dwarfs.find((d) => d.mate), rows = [
      tug('halo', 'rain', 'wind', ratio(a.rain, a.wind), '#8fd0f0', '#f3ab8c'),
      tug('gas', 'gravity', 'explosions', Math.min(1, 0.5 * (a.births / Math.max(8, a.slow))), '#bdb6ee', '#ff9db0'),
      tug('core', 'starved', 'quasar', s.core.lit ? 1 : Math.min(0.92, (0.85 * s.core.fuel) / s.core.need), '#8c96a6', '#dbe6ff', 0.85),
      tug('metals', 'fresh gas', 'metals', ratio(0.5, a.metals), '#8fd0f0', '#f2cf92'),
    ];
    if (s.world === 'windward') rows.unshift(tug('gale', 'old stars', 'the gale', Math.min(1, s.wind.f / 1.2), '#f2cf92', '#9fc4d8'));
    if (s.world === 'pair') rows.unshift(tug('mate', 'apart', 'together', mate ? Math.max(0, 1 - Math.hypot(mate.x, mate.y, mate.z) / 320) : 0, '#8c96a6', '#e6b8d8'));
    if (has('worlds')) rows.push(tug('life', 'life', 'supernovae', ratio(a.seeded, a.lost), '#b7e6a4', '#ff9db0'));
    if (s.t > pastAt) pastAt = s.t + 6; if (s.t < pastAt - 60) pastAt = s.t;
    html($('balance'), rows.join(''));
    const own = BANDS.filter(([id], i) => !i || has(id));
    html($('bands'), own.length < 2 ? '' : own.map(([id, name]) => { const i = BANDS.findIndex((b) => b[0] === id); return `<button data-band="${i}" aria-pressed="${view.bandAt === i}">${name}</button>`; }).join(''));
  }
  const WHY = {
    halo: 'Rain from the halo makes stars. Exploding stars throw gas back up and keep it too hot to rain.',
    gas: 'Gravity packs gas into clouds. Exploding stars tear them apart again.',
    core: 'Gas that reaches the core feeds the black hole. Past the mark it lights, and its wind drives the gas away.',
    metals: 'Every generation of stars leaves metals, which make gas cool faster. Fresh gas thins them out.',
    life: 'Life starts where it has been quiet for long. A supernova next door ends it.',
    gale: 'The old stars hold the gas down. The faster this galaxy falls through the cluster, the more the wind tears off, rim first.',
    mate: 'Each pass takes a little speed out of the orbit. In the end they are one.',
  };
  $('balance').addEventListener('click', (e) => { const b = e.target.closest('[data-scale]'); if (b) { queue = []; hintUntil = 0; say(WHY[b.dataset.scale], 9); } });
  $('bands').addEventListener('click', (e) => { const b = e.target.closest('[data-band]'); if (b) view.band(+b.dataset.band); });
  $('made').addEventListener('click', () => open('forms'));
  $('stock').addEventListener('click', (e) => { const b = e.target.closest('[data-how]'); if (b) { queue = []; hintUntil = 0; say(HOW[b.dataset.how](h().sim.s), 8); } });
  $('weigh').addEventListener('click', () => $('ui').classList.add('weighing'));
  const listen = () => { const on = ear.toggle(); $('ear').textContent = on ? 'sound on' : 'sound off'; $('ear').setAttribute('aria-pressed', on); };
  $('ear').addEventListener('click', listen);

  // --- table of elements and atlas ---------------------------------------------------
  const spot = (z) => {
    if (z === 1) return [1, 1]; if (z === 2) return [18, 1];
    if (z <= 10) return [z <= 4 ? z - 2 : z + 8, 2]; if (z <= 18) return [z <= 12 ? z - 10 : z, 3];
    if (z <= 36) return [z - 18, 4]; if (z <= 54) return [z - 36, 5];
    if (z >= 57 && z <= 71) return [z - 54, 8]; if (z >= 89 && z <= 98) return [z - 86, 9];
    if (z <= 86) return [z <= 56 ? z - 54 : z - 68, 6]; return [z - 86, 7];
  };
  const open = (t) => { tab = t; sheet.hidden = false; $('ui').classList.add('reading'); sheet._s = null; drawSheet(); close(); };
  const shut = () => { sheet.hidden = true; $('ui').classList.remove('reading'); };
  function drawSheet() {
    const s = h().sim.s, on = new Set(s.found);
    const small = innerWidth < 760, tabs = `<div class="tabs">${[['forms', 'Forms', ` ${s.forms.length} of ${Object.keys(FORMS).length}`], ['atlas', 'Places', ` ${s.named - s.forms.length}`], ['table', 'Elements', ` ${s.found.length} of ${ELEMENTS.length}`]].map(([id, name, n]) => `<button data-tab="${id}" aria-pressed="${tab === id}">${name}${small ? '' : n}</button>`).join('')}<button class="close" data-tab="">Close</button></div>`;
    let body;
    if (tab === 'table') {
      const e = BY[picked], u = UNLOCKS.find((q) => q.el === picked), done = s.made[e.process] ?? 0, n = Math.round(e.need);
      const say_ = on.has(picked) ? `Made by ${PROCESS[e.process].name}.${u ? ` ${TOLD[u.id].slice(TOLD[u.id].indexOf('. ') + 2)}` : ''}` : `Will come from ${PROCESS[e.process].name}: ${Math.floor(done).toLocaleString('en')} of ${n.toLocaleString('en')} ${PROCESS[e.process].unit} so far.`;
      body = `<div class="card"><h2>${e.z} ${e.name}</h2><p>${say_}</p></div><div class="table">${ELEMENTS.map((q) => {
        const [c, r] = spot(q.z), p = on.has(q.sym) ? 1 : Math.min(1, (s.made[q.process] ?? 0) / q.need);
        return `<button class="el ${on.has(q.sym) ? 'on' : ''} ${q.sym === picked ? 'sel' : ''}" data-el="${q.sym}" style="grid-area:${r}/${c};--c:${TINT[q.process]}">${q.z}<b>${q.sym}</b>${on.has(q.sym) ? '' : `<span class="bar" style="width:${(p * 100).toFixed(0)}%"></span>`}</button>`;
      }).join('')}</div><div class="key">${Object.entries(PROCESS).map(([k, v]) => `<span><i style="--c:${TINT[k]}"></i>${v.name}</span>`).join('')}</div>`;
    } else if (tab === 'forms') {
      const plate = ([id, f]) => {
        const got = s.forms.includes(id), u = album.url(key(`f:${id}`)), q = s.atlas.find((v) => v.form === id);
        return `<figure><button ${got ? `data-form="${id}"` : 'class="none" tabindex="-1"'} ${u ? `style="background-image:url(${u})"` : ''} aria-label="${f.name}"></button><figcaption>${f.name}<small>${got ? (u && q ? `${GROUNDS[q.w].title}, year ${(q.t / YEAR).toFixed(1)}` : 'Seen, not photographed yet.') : f.how}</small></figcaption></figure>`;
      }, all = Object.entries(FORMS);
      body = `<div class="plates five">${all.slice(0, 10).map(plate).join('')}</div><h3>Only elsewhere</h3><div class="plates six">${all.slice(10).map(plate).join('')}</div>`;
    } else {
      const list = s.atlas.filter((q) => q.kind !== 'form').reverse().slice(0, 80), pic = (q) => album.url(key(q.id)), cap = (q) => { const [n, x] = entry(q); return `${n}<small>${x}, ${q.w === s.world ? '' : `${GROUNDS[q.w].title}, `}year ${(q.t / YEAR).toFixed(1)}</small>`; };
      const seen = list.filter((q) => pic(q) || (q.w === s.world && PLACED.has(q.kind))), told = list.filter((q) => !seen.includes(q));
      body = list.length ? `<div class="plates five">${seen.map((q) => `<figure><button data-go="${q.id}" ${pic(q) ? `style="background-image:url(${pic(q)})"` : ''} aria-label="${entry(q)[0]}"></button><figcaption>${cap(q)}</figcaption></figure>`).join('')}</div>${told.length ? `<h3>Not photographed</h3><ul>${told.map((q) => `<li>${cap(q)}</li>`).join('')}</ul>` : ''}` : '<p>Nothing named yet. Remnants, mergers and old living worlds will be photographed here.</p>';
      for (const q of seen) if (!pic(q) && !wanted.some((v) => v.id === q.id)) wanted.push({ id: q.id, c: q.c, at: 0, kind: q.kind });
    }
    html(sheet, `<div>${tabs}${body}</div>`);
  }
  const PLACED = new Set(['remnant', 'kilonova', 'world']);
  const entry = (q) => ({
    remnant: [cap(ruin(q.id)), 'remnant of a giant star'], kilonova: [cap(ruin(q.id)), 'two neutron stars merged'],
    merger: [`${q.m > 3 ? '' : 'Dwarf '}${place(q.name ?? q.id)}`, q.m > 3 ? 'became one with this galaxy' : 'swallowed'], quasar: [`${(q.m ?? 0) > 90 ? 'Great quasar' : 'Quasar'} ${q.id}`, 'the core lit'], world: [place(q.id), 'a world alive for more than a billion years'],
  }[q.kind] ?? [cap(ruin(q.id)), q.kind]);
  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'), el = e.target.closest('[data-el]'), go = e.target.closest('[data-go]'), form = e.target.closest('[data-form]');
    if (form) { shut(); view.home(); return; }
    if (t) { if (t.dataset.tab) { tab = t.dataset.tab; drawSheet(); } else shut(); }
    else if (el) { picked = el.dataset.el; drawSheet(); }
    else if (go) { const q = h().sim.s.atlas.find((v) => v.id === +go.dataset.go); shut(); visit(q); }
    else if (e.target === sheet) shut();
  });
  function visit(q) {
    if (!q || !PLACED.has(q.kind)) { view.home(); return; }
    if (q.w !== h().sim.s.world) return say(`That is in ${GROUNDS[q.w].title}.`, 4);
    view.visit(q.c, 8);
    const [t, x] = entry(q); mark({ c: q.c, title: t, sub: x, secs: 14 });
  }
  // Cuts plates from the galaxy, one a frame: small windows on places, the whole disc for forms.
  function photograph(now) {
    const s = h().sim.s, tag = key('');
    if (shotFor !== tag) { shotFor = tag; if (keep) album.load(tag, () => { sheet._s = null; }); }
    if (now < nextShot || h().catchup || document.hidden) return; nextShot = now + 0.2;
    const f = `f:${s.mood}`; if (s.forms.includes(s.mood) && s.t - s.moodAt > 60 && !album.url(key(f)) && !wanted.some((q) => q.id === f)) wanted.push({ id: f, at: now, w: s.world });
    const i = wanted.findIndex((q) => now >= q.at); if (i < 0) return;
    const q = wanted.splice(i, 1)[0]; if (q.w && q.w !== s.world) return;
    let at = null; if (q.c !== undefined) { const p = view.cellPlace(q.c); at = { x: p[0], y: p[1], zoom: q.kind === 'world' ? 9 : 7 + 5 * ((q.id * 0.713) % 1) }; }
    const c = view.snap(h(), at, 480, 300); if (!c) return wanted.push(q);
    if (q.kind === 'world') { const k = c.getContext('2d'); k.strokeStyle = k.fillStyle = '#b7e6a4'; k.lineWidth = 1.5; k.beginPath(); k.ellipse(240, 150, 34, 12, -0.4, 0, 7); k.stroke(); k.beginPath(); k.arc(268, 147, 3.5, 0, 7); k.fill(); }
    album.put(key(q.id), c, keep);
  }
  const mark = ({ secs = 8, ...m }) => { const now = performance.now() / 1000; marks.push({ at: now, until: now + secs, text: m.sub ?? '', ...m }); if (marks.length > 4) marks.shift(); };

  // --- keys -----------------------------------------------------------------------------
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), host = h();
    if (k === ' ') { e.preventDefault(); host.setSpeed(host.speed ? 0 : 1); say(host.speed ? 'Running.' : 'Paused.', 2); }
    else if ('123'.includes(k)) { host.setSpeed([1, 3, 8][k - 1]); say(['Normal speed.', 'Three times faster.', 'Eight times faster.'][k - 1], 2); }
    else if (k === 'h') { $('ui').classList.toggle('off'); ink.classList.toggle('off'); }
    else if (k === 'm') listen();
    else if ('eaf'.includes(k)) { const t = { e: 'table', a: 'atlas', f: 'forms' }[k]; if (!sheet.hidden && tab === t) shut(); else open(t); }
    else if (k === 'v') { const own = BANDS.map((b, i) => i).filter((i) => !i || has(BANDS[i][0])); view.band(own[(own.indexOf(view.bandAt) + 1) % own.length]); }
    else if (k === '0') view.home();
    else if (k === 'escape') { shut(); wait = null; aim = null; $('ui').classList.remove('weighing'); close(); }
  });

  // --- events ------------------------------------------------------------------------------
  function events(list) {
    const s = h().sim.s;
    for (const e of list) {
      ear.event(e, s); const now = performance.now() / 1000;
      if (e.type === 'form') { wanted.push({ id: `f:${e.form}`, at: now + 0.2, w: s.world }); say(`A new form for the atlas: ${FORMS[e.form].name.toLowerCase()}.`, 5); }
      if (e.type === 'hypernova') wanted.push({ id: e.n, c: e.c, at: now + 14, w: s.world });
      if (e.type === 'kilonova') wanted.push({ id: e.name, c: e.c, at: now + 1.5, w: s.world });
      if (e.type === 'elder') wanted.push({ id: e.n, c: e.c, at: now + 1, w: s.world, kind: 'world' });
      if (e.type === 'quasar' || e.type === 'merger') wanted.push({ id: e.n, at: now + (e.type === 'quasar' ? 22 : 2), w: s.world });
      if (e.type === 'chain' && (e.best || e.n > 60)) mark({ c: e.c, title: `${e.n} clusters in one chain`, sub: e.best ? 'your longest yet' : '', text: 'Lit by hand. The fire stopped where the gas ran thin.', secs: 9 });
      if (e.type === 'splash') say('It fell straight through the core. A ring runs outward, lighting gas as it goes.', 7);
      if (e.type === 'neighbour') say(`${place(e.d)} is coming in. It is nearly as large as this one.`, 7);
      if (e.type === 'gale') say('The fall steepens. The wind begins to tear gas off the rim.', 6);
      if (e.type === 'lull') say('Out of the thick of it. What was not blown away falls home.', 6);
      if (e.type === 'element') { latest = e.sym; if (!sheet.hidden) drawSheet(); }
      if (e.type === 'unlock') say(TOLD[e.id], 10);
      if (e.type === 'hypernova') mark({ c: e.c, title: cap(ruin(e.n)), sub: 'a giant star, gone', text: 'The shell of a very massive star. It will fade into the gas around it.' });
      if (e.type === 'kilonova') mark({ c: e.c, title: cap(ruin(e.name)), sub: 'two neutron stars merged', text: 'A splash of gold, platinum and heavier things.' });
      if (e.type === 'whitedwarf' && !seen.has('wd')) { seen.set('wd', 1); mark({ c: e.c, title: 'White dwarf, exploded', sub: 'iron for the disc', text: 'It stole too much from its companion star.' }); }
      if (e.type === 'elder') mark({ c: e.c, title: place(e.id), sub: 'alive for a billion years', text: 'An old living world.' });
      if (e.type === 'silence') mark({ c: e.c, title: `${place(e.id)} is silent`, sub: `lived ${myr(e.lived)}`, text: e.why === 'age' ? 'It simply grew old.' : 'A star died too close.' });
      if (e.type === 'quasar') { mark({ p: [0, 0, 0], r: 26, title: 'The core lights', sub: e.m > 90 ? 'long hoarded: its jets will reach the halo' : 'its wind will clear the inner disc', text: 'The black hole is feeding.' }); }
      if (e.type === 'dwarf') { const d = s.dwarfs.find((q) => q.id === e.d); if (d && !d.mine) say(d.kin ? `Dwarf ${place(d.id)} swings round the disc. Its pull draws the arms into two.` : `Dwarf ${place(d.id)} is falling in.`, d.kin ? 7 : 5); }
      if (e.type === 'merger') mark({ p: [0, 0, 0], r: 20, title: `${e.big ? '' : 'Dwarf '}${place(e.d)}`, sub: e.big ? 'and this galaxy are one' : 'swallowed' });
      if (e.type === 'life') mark({ c: e.c, title: `${place(e.id)} is alive`, sub: 'the first living world' });
      if (e.type === 'barends') say('The bar has dissolved.', 4);
      if (e.type === 'scattered') say('A globular cluster has lost its last stars to the disc.', 5);
    }
  }

  // --- time away ------------------------------------------------------------------------------
  let away = null;
  function catchUp(c, s) {
    if (c && !away && c.limit !== Infinity) away = { t: s.t, found: s.found.length, named: s.named, total: c.total };
    if (c) { queue.length = 0; hint.textContent = `Developing the plates from while you were away: ${Math.round((c.done / c.total) * 100)}%`; hint.classList.add('on'); hintUntil = 0; return true; }
    if (away) {
      const n = s.found.length - away.found, m = s.named - away.named; latest = s.found.at(-1);
      say(`${((s.t - away.t) / YEAR).toFixed(0)} galactic years went by. ${n ? `${n} new element${n > 1 ? 's' : ''}` : 'No new elements'}, ${m} new entr${m === 1 ? 'y' : 'ies'} in the atlas.`, 10); away = null;
    }
    return false;
  }

  let first = true;
  function frame() {
    const now = performance.now() / 1000, s = h().sim.s;
    if (first) { first = false; latest = s.found.at(-1); if (s.found.length < 5 && s.world === HOME) { say('A young galaxy. It will live without you.', 5); say('Press and draw on the disc to pour gas from between the galaxies.', 9); } }
    pourStream(now); drawInk(now); drawNote(); photograph(now); ear.frame(s, h().sim, view);
    if (!catchUp(h().catchup, s)) speakNext(now);
    if (now - last > 0.2) { last = now; drawText(s); if (!sheet.hidden && Math.floor(now) !== Math.floor(now - 0.2)) drawSheet(); }
  }
  return { frame, events, open, tap, leave };
}
