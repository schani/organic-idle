// Stencilled marks on the frame, paper tags, and the player's hands.
import * as S from './sim.js';
import { FLORA, describe } from './flora.js';
import { svg } from './icons.js';
import { drawJar } from './jar.js';

const { SPAN_X, SPAN_Y, TOOLS, YEAR, JAR, STAGE } = S;
const $ = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const MONTH = ['March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February'];
const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const nth = (n) => ORD[n - 1] ?? `${n}th`;
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;
const PAINTS = ['', 'white', 'yellow', 'red', 'green', 'blue'];

const HELP = {
  harvest: ['Knife', 'Draw it through pale capped honey. Twelve cells fill a jar.'],
  smoke: ['Smoker', 'Puff it at roused bees. They gorge on honey and forget you; a poor hive will not.'],
  paint: ['Marking paint', 'Touch a bee to mark her, then follow her life.'],
  sheet: ['Foundation', 'Press a sheet of wax against the edge of the comb, or over a hole. 1 jar.'],
  lift: ['Comb fork', 'Drag a piece of comb somewhere else. The two places swap.'],
  block: ['Entrance block', 'Narrows the door: robbers find it harder, so do foragers.'],
  trap: ['Drone foundation', 'Wide cells. Mites love drone brood: cut it out once capped. 1 jar.'],
  wrap: ['Straw wrap', 'Keeps the hive warm for five months. 2 jars.'],
  queen: ['Queen cage', 'Bring back a daughter of a line that swarmed. 4 jars.'],
};
for (const f of FLORA) HELP['sow:' + f.id] = [f.name, `Sow it in the meadow below. In flower ${MONTH[Math.floor(f.from * 12)]} to ${MONTH[Math.floor(f.to * 12)]}.`];
const LAYOUT = ['harvest', 'smoke', 'paint', 'sheet', 'lift', 'block', 'trap', 'wrap', 'queen', 'sow:clover', 'sow:borage', 'sow:buckwheat', 'sow:lime', 'sow:heather', 'sow:lavender', 'sow:willow', 'sow:sunflower', 'sow:ivy'];
const NOW = new Set(['block', 'wrap']); // done at once, nothing to aim

const GAUGES = [
  { lens: 'stores', a: 'Brood', b: 'Stores', v: (m) => m.honey / (m.honey + 2.6 * m.brood + 40), help: ['Brood and stores', 'Both want the same warm cells. Too much brood starves in winter; too much honey leaves the queen nowhere to lay.'] },
  { lens: 'heat', a: 'Cold', b: 'Warm', v: (m) => (m.warmth - 12) / 26, help: ['Warmth', 'Bees shiver to heat the nest and fan to cool it. Brood needs 34°. Each degree is paid for in honey.'] },
  { lens: 'mites', a: 'Clean', b: 'Mites', v: (m) => m.mites / 45, help: ['Mites', 'Varroa breeds under brood cappings. Bees groom, and pull sick brood; some lines do it better.'] },
  { lens: 'scent', a: 'Room', b: 'Swarm', v: (m) => m.itch, help: ['Queen’s scent', 'It passes from bee to bee. In a crowd it runs thin, and the hive raises a new queen and splits.'] },
  { lens: null, a: 'Calm', b: 'Roused', v: (m, s) => s.alarm, help: ['Temper', 'Cutting comb rouses the bees. Above the mark the knife stays out. It wears off; smoke is quicker.'] },
];

const DOES = { [S.IDLE]: 'Resting', [S.PATROL]: 'Looking for work', [S.FEED]: 'Feeding a larva', [S.CLEAN]: 'Cleaning a cell', [S.BUILD]: 'Drawing out wax', [S.CAP]: 'Capping honey', [S.HEAT]: 'Shivering to keep warm', [S.FAN]: 'Fanning the hive cool', [S.STORE]: 'Looking for a cell for her nectar', [S.EXIT]: 'On her way out', [S.UNLOAD]: 'Home with nectar, looking for a taker', [S.POLLENIN]: 'Bringing pollen to the nest', [S.DANCE]: 'Dancing', [S.FOLLOW]: 'Reading a dance', [S.GUARD]: 'Guarding the door', [S.EAT]: 'Eating', [S.RETINUE]: 'Attending the queen', [S.SWARM]: 'Leaving with the swarm', [S.SHARE]: 'Sharing food', [S.FIGHT]: 'Fighting a robber', [S.GORGE]: 'Gorging on honey', [S.LAY]: 'Laying' };

const flower = (e) => FLORA[e.sp]?.name ?? '';
const SAYS = {
  bloom: (e) => (FLORA[e.sp].id === 'honeydew' ? 'Aphids on the firs: honeydew is dripping.' : `${flower(e)} is in flower.`),
  seedling: (e) => `${flower(e)} has seeded itself in the meadow.`, faded: (e) => `The last of the ${flower(e).toLowerCase()} is gone.`,
  'queen-cells': (e) => ({ crowded: 'The hive is crowded. Queen cells hang on the comb.', failing: 'The queen’s scent is failing. Her daughters are being raised.', queenless: 'No queen. The nurses are making one from a worker’s egg.' })[e.why],
  swarm: (e) => `${e.name} leaves with ${e.bees} bees. The swarm is in the air.`, 'queen-born': (e) => `A new queen, ${e.name}. Listen: she is piping.`, duel: (e) => `${e.name} finds a rival, and stings first.`, mated: (e) => `${e.name} is back from her mating flight.`,
  'queen-gone': (e) => `${e.name ?? 'The queen'} is gone: ${e.how}.`, 'queen-caged': (e) => `${e.name} walks out of her cage.`, newcomers: (e) => `A passing swarm finds the empty comb. Its queen is ${e.name}.`,
  jar: (e) => (e.jar.fresh ? `A honey never bottled here before: ${e.jar.name.toLowerCase()}.` : null), cluster: () => 'The bees draw together for winter.', 'first-frost': () => 'First frost.', 'drones-out': () => 'The drones are being turned out.',
  flow: () => 'Nectar is pouring in.', dearth: () => 'The meadow has run dry.', robbers: () => 'Strange bees at the door. Robbers.', 'robbers-gone': () => 'The robbers have given up.', moth: () => 'Wax moth in the comb nobody walks on.', cannibal: () => 'No pollen: the nurses are eating brood.',
  mites: (e) => `${e.per} mites to every hundred bees.`, 'mites-down': () => 'The mites are beaten back.', record: (e) => `${e.bees} bees, the most yet.`, 'marked-end': (e) => `The bee marked ${PAINTS[e.paint]} died ${e.how}, ${e.days} days old.`,
  year: () => 'March again.', bear: () => 'A bear!', spray: () => 'Something was sprayed. The foragers are not coming home.', frost: () => 'A hard frost in the wrong month.',
};

export function createUI(h, view, sound) {
  const ui = document.getElementById('ui'), fx = document.getElementById('fx'), c2 = fx.getContext('2d');
  { // worn stencil paint
    const c = document.createElement('canvas'); c.width = c.height = 220; const g = c.getContext('2d'), d = g.createImageData(220, 220);
    const n = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); }, sm = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) + (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b; };
    for (let y = 0; y < 220; y++) for (let x = 0; x < 220; x++) { const grain = sm(x / 26, y / 1.7) * 0.6 + sm(x / 7, y / 1.1) * 0.4, k = (y * 220 + x) * 4; d.data[k + 3] = 255 * clamp(0.97 - 2.4 * Math.max(0, grain - 0.60) - 0.18 * n(x, y), 0.18, 1); }
    g.putImageData(d, 0, 0); document.documentElement.style.setProperty('--wear', `url(${c.toDataURL()})`);
  }

  // ───────── fixed parts
  const top = ui.appendChild($('div', 'top')), who = top.appendChild($('button', 'who')), scale = top.appendChild($('div', 'scale')), scaleC = scale.appendChild($('canvas'));
  const speeds = top.appendChild($('div', 'speeds'));
  const spd = ['pause', 'p1', 'p2', 'p3', 'help'].map((id, i) => { const b = speeds.appendChild($('button', '', svg(id))); b.title = ['Pause (space)', 'Slow (1)', 'Fast (2)', 'Faster (3)', 'Help (?)'][i]; b.onclick = () => (id === 'help' ? open('help') : setSpeed(i)); return b; });
  const gauges = top.appendChild($('div', 'gauges'));
  const gs = GAUGES.map((d, i) => { const e = gauges.appendChild($('button', 'g', `<span class="st a">${d.a}</span><span class="st b">${d.b}</span><div class="groove"></div><div class="bead"></div>`)); e.setAttribute('aria-label', d.help[0]); e.onclick = () => { lens = lensI === i ? null : d.lens; lensI = lensI === i ? -1 : i; tell(lensI < 0 ? null : d.help); }; return e; });
  const tools = ui.appendChild($('div', 'tools')), tb = {};
  LAYOUT.forEach((id) => { const b = tb[id] = tools.appendChild($('button', 't', svg(id) + '<u></u>')); b.setAttribute('aria-label', HELP[id][0]); b.onclick = () => pick(id); b.onpointerenter = (e) => { if (e.pointerType === 'mouse') hover = id; }; b.onpointerleave = () => { hover = null; }; });
  const what = ui.appendChild($('div', 'what')), shelf = ui.appendChild($('button', 'shelf')), shelfC = shelf.appendChild($('canvas')); shelf.setAttribute('aria-label', 'Cellar'); shelf.onclick = () => open('cellar'); who.onclick = () => open('queens');
  const notes = ui.appendChild($('div', 'notes')), tagw = ui.appendChild($('div', 'tagw')), tag = tagw.appendChild($('div', 'tag')), catchE = ui.appendChild($('div', 'catch', '<span></span><div></div>'));
  const over = ui.appendChild($('div', 'over')), head = over.appendChild($('header')), body = over.appendChild($('section'));

  let tool = null, hover = null, lens = null, lensI = -1, lensAmt = 0, told = null, toldAt = 0, page = null, lastSpeed = 1, tagged = null, hidden = false, metrics = null, slowAt = -9, shelfKey = '', M = [];
  const setSpeed = (i) => { h.setSpeed([0, 1, 4, 16][i]); if (i) lastSpeed = i; };
  const tell = (t) => { told = t; toldAt = performance.now(); };

  // ───────── tools
  function pick(id) {
    sound.start(); const s = h.sim.s;
    if (id !== 'harvest' && !s.owned.includes(id)) {
      const t = TOOLS.find((e) => e.id === id);
      if (h.act('get:' + id)) { sound.play('buy'); if (!NOW.has(id) && id !== 'queen') tool = id; tell(HELP[id]); } else { sound.play('no'); tell([t.label, `${HELP[id][1]} Costs ${plural(t.cost, 'jar')}; ${s.purse} on the shelf.`]); }
      return;
    }
    if (id === 'queen') { sound.play('wood'); return open('queens'); }
    if (NOW.has(id)) { const ok = h.act(id); sound.play(ok ? 'wood' : 'no'); tell(ok ? HELP[id] : [HELP[id][0], id === 'wrap' && s.wrap > 0 ? 'The hive is wrapped already.' : 'Not enough jars.']); return; }
    tool = tool === id ? null : id; sound.play('wood'); tell(tool ? HELP[id] : null); tagged = null;
    if (tool === 'harvest') seekHoney();
  }
  // glide to capped honey if none is in sight
  function seekHoney() {
    const { cap } = h.sim.cells, f = view.frame, on = []; let seen = 0, best = -1, bs = -1e9;
    for (let c = 0; c < cap.length; c++) if (cap[c]) { on.push(c); const [x, y] = view.toScreen(S.PX[c], S.PY[c]); if (x > f.l && x < innerWidth - f.r && y > f.t && y < innerHeight - f.b) seen++; }
    if (seen > 24) return;
    for (const c of on) { let n = 0; for (const d of on) if (Math.abs(S.PX[c] - S.PX[d]) < 5 && Math.abs(S.PY[c] - S.PY[d]) < 5) n++; n -= Math.abs(S.PX[c] - view.cam.tx); if (n > bs) { bs = n; best = c; } }
    if (best >= 0) { view.cam.tx = S.PX[best]; view.cam.ty = S.PY[best]; view.clampCam(); }
  }

  // ───────── pointer
  const el = document.getElementById('gl'), ptr = new Map(); let drag = null, pinch = null, mouse = null, blade = null;
  const cellsOf = (e) => view.toWorld(e.clientX, e.clientY), n01 = ([x, y]) => [x / SPAN_X, y / SPAN_Y];
  const inGlass = (e) => { const f = view.frame; return e.clientX > f.l && e.clientX < innerWidth - f.r && e.clientY > f.t && e.clientY < innerHeight - f.b; };
  const inSlit = (e) => { const [a, b, c, d] = view.frame.slit; return e.clientX > a && e.clientX < c && e.clientY > b && e.clientY < d ? [(e.clientX - a) / (c - a), (e.clientY - b) / (d - b), (c - a) / (d - b)] : null; };
  el.addEventListener('pointerdown', (e) => {
    sound.start(); try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    ptr.set(e.pointerId, e); mouse = [e.clientX, e.clientY];
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: view.cam.tz, w: view.toWorld((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) }; drag = blade = null; return; }
    const u = inSlit(e); if (u) return meadowTap(u, e);
    if (!inGlass(e)) return;
    const w = cellsOf(e); drag = { x: e.clientX, y: e.clientY, cx: view.cam.tx, cy: view.cam.ty, w, moved: 0, last: w };
    if (tool === 'harvest') blade = { pts: [w], n: 0 };
    if (tool === 'lift') drag.lift = w;
  });
  el.addEventListener('pointermove', (e) => {
    mouse = [e.clientX, e.clientY]; if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, e);
    if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()]; zoomAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, pinch.w); return; }
    if (!drag) return;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    const w = cellsOf(e);
    if (blade) { const l = blade.pts[blade.pts.length - 1]; if (Math.hypot(w[0] - l[0], w[1] - l[1]) > 0.3) blade.pts.push(w); if (blade.pts.length > 40) blade.pts.shift(); if (Math.hypot(w[0] - drag.last[0], w[1] - drag.last[1]) > 2.6) { cut(drag.last, w); drag.last = w; } }
    else if (!drag.lift && drag.moved > 5) { const k = view.scale(); view.cam.tx = drag.cx - (e.clientX - drag.x) / k; view.cam.ty = drag.cy - (e.clientY - drag.y) / k; view.clampCam(); view.cam.x = view.cam.tx; view.cam.y = view.cam.ty; }
  });
  const up = (e) => {
    if (!ptr.delete(e.pointerId)) return; if (pinch) { if (!ptr.size) pinch = null; drag = blade = null; return; }
    const d = drag; drag = null; if (!d) { blade = null; return; }
    const w = cellsOf(e), [x, y] = n01(w);
    if (blade) { cut(d.last, w, d.moved < 5); blade = null; return; }
    if (d.lift) { const [x0, y0] = n01(d.lift); if (d.moved > 12) { const ok = h.act('lift', { x: x0, y: y0, x2: x, y2: y }); sound.play(ok ? 'wood' : 'no'); if (!ok) tell(['Comb fork', 'Put it down against comb, clear of where it came from.']); } return; }
    if (d.moved > 5) return;
    if (!tool || tool.startsWith('sow:')) return inspect(w);
    const ok = h.act(tool, { x, y });
    if (tool === 'smoke') { if (ok) { sound.play('smoke'); for (let k = 0; k < 30; k++) { const a = Math.random() * 7, q = 7 * Math.sqrt(Math.random()); puffs.push({ x: w[0] + Math.cos(a) * q * 0.3, y: w[1] + Math.sin(a) * q * 0.3, vx: Math.cos(a) * q * 0.75, vy: Math.sin(a) * q * 0.45 - 1.2, r: 1.2 + Math.random() * 1.6, a: Math.random() * 7, t: -Math.random() * 0.4, life: 2 + Math.random() * 2.2 }); } } else sound.play('no'); return; }
    if (tool === 'paint') { sound.play(ok ? 'buy' : 'no'); if (ok) inspect(w); else tell(['Marking paint', 'No unmarked bee there, or eight are marked already.']); return; }
    sound.play(ok ? 'wood' : 'no'); if (!ok) tell([HELP[tool][0], h.sim.s.purse < 1 ? 'Costs a jar, and the shelf is bare.' : tool === 'trap' ? 'Needs a few empty cells, touching comb.' : 'Needs open space beside comb.']);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', () => { mouse = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); if (inGlass(e)) zoomAt(e.clientX, e.clientY, view.cam.tz * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  function zoomAt(sx, sy, z, w = view.toWorld(sx, sy)) { const c = view.cam, old = view.scale() / c.z; c.tz = z; view.clampCam(); const [mx, my] = view.toScreen(c.x, c.y), k = old * c.tz; c.tx = w[0] - (sx - mx) / k; c.ty = w[1] - (sy - my) / k; view.clampCam(); }

  const calm = (s) => (s.store < 0.45 && s.cross > 0.6 ? 'Stores are low and they guard them. Let them gather.' : s.owned.includes('smoke') ? 'Smoke them, or wait.' : s.purse >= 2 ? 'Trade two jars for the smoker, or wait.' : 'Wait until they settle.');
  const drops = [], puffs = [], trails = new Map();
  function cut(a, b, tap = false) {
    if (tap) b = [a[0] + 0.01, a[1]];
    const s = h.sim.s, before = s.cut, jars = s.jarCount, col = [];
    for (let k = 0; k <= 6; k++) { const c = S.cellAt((a[0] + (b[0] - a[0]) * k / 6) / SPAN_X, (a[1] + (b[1] - a[1]) * k / 6) / SPAN_Y); if (c >= 0 && h.sim.cells.cap[c]) col.push([S.PX[c], S.PY[c], FLORA[h.sim.cells.flora[c]].col]); }
    const [x, y] = n01(a), [x2, y2] = n01(b);
    if (!h.act('harvest', { x, y, x2, y2 })) { if (s.alarm >= 0.8) { tell(['The bees are roused', calm(s)]); sound.play('no'); } else if (tap) { sound.play('no'); tell(['Knife', 'Only capped honey keeps. Cut the pale, closed cells.']); } return; }
    sound.play(s.jarCount > jars ? 'jar' : 'cut');
    if (s.cut > before) for (const [px, py, c] of col) for (let k = 0; k < 5; k++) drops.push({ x: px + (Math.random() - 0.5) * 0.7, y: py + (Math.random() - 0.5) * 0.7, v: 0.3 + Math.random(), r: 0.10 + Math.random() * 0.15, c, t: 0, hang: Math.random() * 0.9 });
  }
  function meadowTap([u, v, asp]) {
    if (tool?.startsWith('sow:')) { const ok = h.act(tool, { x: u, y: view.meadow.depthAt(v) }); sound.play(ok ? 'wood' : 'no'); if (!ok) tell([HELP[tool][0], h.sim.s.patches.length >= 16 ? 'The meadow is full.' : 'Not enough jars for seed.']); return; }
    const i = view.meadow.patchAt(h.sim, u, v, asp); tagged = i >= 0 ? { kind: 'patch', o: h.sim.s.patches[i], u, v } : null;
  }

  // ───────── tags
  function inspect(w) {
    const i = view.beeAt(h.sim, w[0], w[1], 1.15);
    if (i >= 0) { tagged = { kind: 'bee', i, serial: h.sim.bees.serial[i] }; return; }
    const c = S.cellAt(w[0] / SPAN_X, w[1] / SPAN_Y); tagged = c >= 0 ? { kind: 'cell', c } : null;
  }
  const deg = (t) => `${Math.round(t)}°`;
  function tagText() {
    const { s, cells, bees } = h.sim, t = tagged;
    if (t.kind === 'bee') {
      const { i } = t; if (bees.serial[i] !== t.serial || bees.kind[i] === S.NOBEE) return null;
      const k = bees.kind[i], days = Math.round((s.t - bees.born[i]) / 8), st = bees.st[i], p = s.patches[bees.patch[i]], f = p && FLORA[p.sp].name.toLowerCase();
      if (k === S.QUEEN) { const q = s.queens[s.queens.length - 1]; return `<b>Queen ${q.name}</b>${q.from}.<br>${s.mated ? `Scent ${s.vigor > 0.8 ? 'strong' : s.vigor > 0.5 ? 'fading' : 'failing'}.` : 'Not mated yet.'}<br><i>${temper(q)}</i>`; }
      if (k === S.ROBBER) return '<b>Robber</b>From another hive, after honey.';
      if (k === S.DRONE) return `<b>Drone</b>${days} days old. Eats, waits, flies out for queens.`;
      const dv = bees.dev[i], role = dv >= 1 ? 'Forager' : dv > 0.6 ? 'House bee' : 'Nurse';
      const does = st === S.OUT ? (f ? `Out at the ${f}` : 'Out scouting') : st === S.DANCE && f ? `Dancing: ${f}, ${p.d > 0.66 ? 'far off' : p.d > 0.33 ? 'some way off' : 'close by'}` : DOES[st];
      return `<b>${role}${bees.paint[i] ? `, marked ${PAINTS[bees.paint[i]]}` : ''}</b>${plural(days, 'day')} old. ${does}.<br><i>${bees.crop[i] < 0.25 ? 'Hungry' : bees.fat[i] > 0.6 ? 'Well fed' : bees.fat[i] > 0.3 ? 'Lean' : 'Worn out'}${bees.mite[i] ? `, carrying ${plural(bees.mite[i], 'mite')}` : ''}.</i>`;
    }
    if (t.kind === 'cell') {
      const c = t.c, k = cells.kind[c], T = `<i>${deg(cells.T[c])}</i>`;
      if (k === S.HONEY) { const f = FLORA[cells.flora[c]]; return `<b>${f.name} ${cells.cap[c] ? 'honey' : 'nectar'}</b>${cells.cap[c] ? 'Capped. Ready for the knife.' : cells.amt[c] > 0.9 ? 'Full, drying before it is capped.' : 'Still being filled.'} ${T}`; }
      if (k === S.POLLEN) return `<b>${FLORA[cells.flora[c]].name} pollen</b>Bread for the nurses. ${T}`;
      if (k === S.BROOD) { const Z = STAGE[cells.caste[c]], a = cells.age[c], n = ['Worker', 'Drone', 'Queen'][cells.caste[c]]; return `<b>${n} ${a < Z[0] ? 'egg' : a < Z[1] ? 'larva' : 'pupa'}</b>${a < Z[0] ? 'Hatches soon.' : a < Z[1] ? (cells.food[c] > 0.5 ? 'Well fed.' : 'Hungry.') : 'Sealed under wax.'} ${T}${cells.cmite[c] ? `<br><i>${plural(cells.cmite[c], 'mite')} inside.</i>` : ''}`; }
      if (cells.wax[c] > 0.05) return `<b>${cells.wax[c] < 0.97 ? 'New comb' : cells.big[c] ? 'Drone comb' : 'Empty cell'}</b>${cells.wax[c] < 0.97 ? 'Half built.' : cells.dirty[c] ? 'Waiting to be cleaned.' : cells.old[c] > 6 ? 'Dark with old cocoons.' : 'Clean.'} ${T}`;
      return `<b>Open air</b>No comb yet. ${T}`;
    }
    const o = t.o; if (!s.patches.includes(o)) return null; const f = FLORA[o.sp];
    return `<b>${f.name}</b>${o.grown < 1 ? 'Young, not flowering yet.' : o.open > 0.05 ? (o.s < 1.2 ? 'In flower, drunk nearly dry.' : 'In flower, nectar standing.') : `Flowers ${MONTH[Math.floor(f.from * 12)]} to ${MONTH[Math.min(11, Math.floor(f.to * 12))]}.`}<br><i>Honey: ${f.note}.</i>`;
  }
  const word = (v, lo, mid, hi) => (v < 0.88 ? lo : v > 1.12 ? hi : mid);
  const temper = (q) => [word(q.hyg, 'careless of mites', '', 'hates mites'), word(q.swarm, 'slow to swarm', '', 'quick to swarm')].filter(Boolean).join(', ') || 'an even temper';

  // ───────── overlay
  const PAGES = { cellar: 'Cellar', queens: 'Queens', help: 'Help' };
  function open(id) {
    page = id; head.innerHTML = ''; body.innerHTML = ''; over.classList.toggle('on', !!id); if (!id) return; const s = h.sim.s;
    for (const k in PAGES) { const b = head.appendChild($('button', k === id ? 'on' : '', PAGES[k])); b.onclick = () => open(k); }
    const x = head.appendChild($('button', 'x', '×')); x.setAttribute('aria-label', 'Close'); x.onclick = () => open(null);
    if (id === 'cellar') {
      body.appendChild($('p', 'lede', s.jarCount ? `${plural(s.jarCount, 'jar')} filled, ${plural(s.labels.length, 'kind')} of honey, ${s.purse} still to trade. What is in flower when you cut decides what is in the jar.` : 'Nothing here yet. Cut capped honey with the knife; twelve cells fill a jar.'));
      const grid = body.appendChild($('div', 'jars'));
      for (const j of s.jars.slice().reverse()) { const f = grid.appendChild($('figure')), c = f.appendChild($('canvas')), g = c.getContext('2d'); c.width = 224; c.height = 292; g.scale(2, 2); const gl = g.createRadialGradient(56, 78, 8, 56, 78, 74); gl.addColorStop(0, `rgba(${j.col.map((v) => (v * 255) | 0).join(',')},.34)`); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(0, 0, 112, 146); drawJar(g, 12, 12, 88, 130, j.col, 1, { name: j.name, sub: `No. ${j.n}` }); f.appendChild($('figcaption', '', `${j.note}<i>${MONTH[Math.floor(j.season * 12)]}, year ${j.year}${j.fresh ? ', first of its kind' : ''}</i>`)); }
    } else if (id === 'queens') {
      const own = s.owned.includes('queen'), late = h.sim.season() > 0.6;
      body.appendChild($('p', 'lede', `Every queen of this hive. A daughter takes half from her mother and half from the drones she meets.${own ? '' : ' With a queen cage you can bring back a line that swarmed.'}`));
      const names = Object.fromEntries([...s.queens, ...s.wild].map((q) => [q.n, q.name]));
      const row = (q, wild) => { const g = q.g ?? q, r = body.appendChild($('div', 'q')), c = r.appendChild($('canvas', 'dot')); c.width = 72; c.height = 44; const x = c.getContext('2d'), k = (g.hue ?? 110) / 255; x.fillStyle = `rgb(${90 + 125 * k},${38 + 82 * k},${12 + 22 * k})`; x.beginPath(); x.ellipse(28, 22, 27, 12, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(30,14,6,.55)'; for (let b = 0; b < 4; b++) x.fillRect(12 + b * 10, 9, 2.5, 26); x.fillStyle = '#6b4d2a'; x.beginPath(); x.arc(56, 22, 11, 0, 7); x.fill(); x.fillStyle = '#1d100a'; x.beginPath(); x.arc(67, 22, 5, 0, 7); x.fill();
        r.appendChild($('div', '', `<b>${q.name}</b>`)); const z = r.appendChild($('div')); const b = (n, v) => `<span>${n}<s style="--w:${Math.round(clamp((v - 0.5) * 100, 4, 100))}%"></s></span>`;
        z.appendChild($('i', '', wild ? `Left with a swarm in year ${Math.floor(q.t / YEAR)}. Lives in the wood.` : `${q.from[0].toUpperCase() + q.from.slice(1)}, year ${Math.floor(q.born / YEAR)}. ${q.mother && names[q.mother] && !q.from.startsWith('came') ? `Daughter of ${names[q.mother]}. ` : ''}${q.end ? `${q.fate[0].toUpperCase() + q.fate.slice(1)}${q.end - q.born > YEAR * 0.15 ? ` after ${((q.end - q.born) / YEAR).toFixed(1)} years` : ' within weeks'}.` : 'Reigning.'}`));
        z.appendChild($('div', 'bars', b('cleans', g.hyg) + b('swarms', g.swarm))); return z; };
      if (own && s.wild.length) { body.appendChild($('p', 'lede', late ? 'Too late in the year to bring in a queen.' : 'Lines in the wood:')); s.wild.forEach((w, i) => { const z = row(w, true), b = z.appendChild($('button', 'br', 'Bring a daughter home · 4 jars')); b.disabled = late || s.purse < 4; b.onclick = () => { if (h.act('queen', { line: i })) { sound.play('pipe'); open(null); } else sound.play('no'); }; }); body.appendChild($('p', 'lede', 'Queens of the hive:')); }
      for (const q of s.queens.slice().reverse()) row(q);
    } else {
      body.appendChild($('p', 'lede', 'Bees look after themselves. You take what they can spare, and choose what grows, who reigns and where the comb goes. Nobody commands a bee.'));
      const k = body.appendChild($('div', 'keys')); for (const [a, b] of [['Tap', 'Anything: a bee, a cell, a flower, a gauge.'], ['Knife', 'Draw through pale capped honey. Leave enough for winter: roughly 200 cells.'], ['Jars', 'Buy tools and seed. A honey never bottled before counts double.'], ['Beads', 'What pulls against what. Tap one to see it on the comb.'], ['Wheel, pinch', 'Closer. Drag to move.'], ['Space, 1 2 3', 'Pause and speed.'], ['H, M', 'Hide the frame. Mute.'], ['Esc', 'Put the tool down.']]) { k.appendChild($('b', '', a)); k.appendChild($('span', '', b)); }
      const b = body.appendChild($('p', 'lede', '')); b.style.marginTop = '26px'; const r = b.appendChild($('button', '', 'Start a new hive')); r.style.cssText = 'border:1px solid rgba(255,200,97,.5);padding:6px 14px;font-style:italic'; let sure = false; r.onclick = () => { if (!sure) { sure = true; r.textContent = 'This hive is lost for good. Tap again to be sure.'; return; } h.reset(); view.reset(); open(null); };
    }
  }

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (document.activeElement?.blur) document.activeElement.blur(); setSpeed(h.speed ? 0 : lastSpeed); } else if (k === '1' || k === '2' || k === '3') setSpeed(+k); else if (k === 'h') { hidden = !hidden; document.body.classList.toggle('bare', hidden); } else if (k === 'm') { sound.mute(!sound.muted); tell([sound.muted ? 'Muted' : 'Sound on', '']); }
    else if (k === '?' || k === '/') open(page ? null : 'help'); else if (k === 'escape') { if (page) open(null); else { tool = null; tagged = null; lens = null; lensI = -1; tell(null); } }
  });

  // ───────── each frame
  function season(p, m) {
    const w = scale.clientWidth, H = scale.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w) return;
    if (scaleC.width !== Math.round(w * d)) { scaleC.width = Math.round(w * d); scaleC.height = Math.round(H * d); } const g = scaleC.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, H);
    const x0 = 8, x1 = w - 8, X = (u) => x0 + (x1 - x0) * u; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let k = 0; k < 12; k++) { const on = Math.floor(p * 12) === k; g.font = '700 11px Stencil'; g.fillStyle = `rgba(236,217,176,${on ? 1 : 0.5})`; g.fillText(MONTH[k].slice(0, w > 300 ? 3 : 1).toUpperCase(), X((k + 0.5) / 12), 13); }
    g.fillStyle = 'rgba(12,5,2,.75)'; g.beginPath(); g.roundRect(x0, 20, x1 - x0, 12, 3); g.fill(); g.fillStyle = 'rgba(255,214,150,.2)'; g.fillRect(x0, 32, x1 - x0, 1);
    // what flowers when, in the colour of its petals
    const rows = [0, 0, 0]; const seen = new Set();
    for (const o of h.sim.s.patches) { if (seen.has(o.sp) || o.grown < 1) continue; seen.add(o.sp); const f = FLORA[o.sp]; if (f.id === 'honeydew' && !h.sim.s.aphids) continue; let r = rows.findIndex((v) => v <= f.from); if (r < 0) r = rows.indexOf(Math.min(...rows)); rows[r] = f.to; g.fillStyle = `rgba(${f.petal.map((v) => (v * 255) | 0).join(',')},${p > f.to ? 0.35 : 0.9})`; g.beginPath(); g.roundRect(X(f.from), 21.500 + r * 3.200, X(f.to) - X(f.from), 2.500, 1.200); g.fill(); }
    const x = X(p); const b = g.createLinearGradient(x - 2, 0, x + 2, 0); b.addColorStop(0, '#fff0b8'); b.addColorStop(1, '#8a5a1b'); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x - 0.5, 18, 3.5, 19); g.fillStyle = b; g.fillRect(x - 1.500, 16, 3, 20); g.beginPath(); g.arc(x, 38, 3.800, 0, 7); g.fill();
  }
  function shelfDraw() {
    const s = h.sim.s, w = shelf.clientWidth, H = shelf.clientHeight, d = Math.min(2, devicePixelRatio || 1), pot = s.pot.reduce((a, b) => a + b, 0), key = `${w},${H},${s.jarCount},${s.purse},${pot.toFixed(1)}`; if (key === shelfKey || !w) return; shelfKey = key;
    shelfC.width = Math.round(w * d); shelfC.height = Math.round(H * d); const g = shelfC.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, H); const small = H < 60;
    const jh = small ? 34 : 58, jw = jh * 0.72, base = small ? H - 6 : H - 16;
    g.fillStyle = '#24110a'; g.fillRect(0, base + 1, w, 6); g.fillStyle = 'rgba(255,205,130,.35)'; g.fillRect(0, base, w, 1.2);
    const mix = pot > 0.05 ? describe(s.pot).col : [0.9, 0.7, 0.3]; drawJar(g, 6, base - jh, jw, jh, mix, pot / JAR); g.fillStyle = 'rgba(236,217,176,.8)'; g.font = '700 10px Stencil'; g.textAlign = 'center'; if (!small) g.fillText(`${Math.floor(pot)}/${JAR}`, 6 + jw / 2, base - jh - 6);
    const right = small ? 86 : 92, n = Math.max(0, Math.floor((w - right - jw - 18) / (jw + 5)));
    s.jars.slice(-n).reverse().forEach((j, i) => { const x = jw + 20 + i * (jw + 5), gl = g.createRadialGradient(x + jw / 2, base - jh * 0.4, 2, x + jw / 2, base - jh * 0.4, jh * 0.75); gl.addColorStop(0, `rgba(${j.col.map((v) => (v * 255) | 0).join(',')},.42)`); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(x - 20, base - jh - 14, jw + 40, jh + 14); drawJar(g, x, base - jh, jw, jh, j.col, 1, small ? null : ''); });
    g.fillStyle = '#ecd9b0'; g.textAlign = 'right'; g.font = `700 ${small ? 24 : 38}px Stencil`; g.fillText(String(s.purse), w - 4, base - (small ? 14 : 22)); g.font = `700 ${small ? 8.5 : 10.5}px Stencil`; g.fillStyle = 'rgba(236,217,176,.75)'; g.fillText(s.purse === 1 ? 'JAR TO TRADE' : 'JARS TO TRADE', w - 4, base - (small ? 4 : 7));
  }
  const smokeSprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let k = 0; k < 34; k++) { const a = k * 2.4 + Math.sin(k * 7), r = 44 * Math.sqrt((k + 1) / 34), z = 9 + 15 * Math.abs(Math.sin(k * 3.7)), x = 64 + Math.cos(a) * r * 0.9, y = 64 + Math.sin(a) * r * 0.9, q = g.createRadialGradient(x, y, 0, x, y, Math.min(z, 62 - r)); q.addColorStop(0, `rgba(${k % 3 ? '222,218,208' : '196,196,196'},.13)`); q.addColorStop(1, 'rgba(222,218,208,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } return c; })();
  function effects(dt) {
    const d = Math.min(2, devicePixelRatio || 1), w = innerWidth, H = innerHeight; if (fx.width !== Math.round(w * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(w * d); fx.height = Math.round(H * d); } c2.setTransform(d, 0, 0, d, 0, 0); c2.clearRect(0, 0, w, H);
    const k = view.scale(), f = view.frame; if (hidden) return; c2.save(); c2.beginPath(); c2.rect(f.l, f.t, w - f.l - f.r, H - f.t - f.b); c2.clip();
    for (let i = drops.length - 1; i >= 0; i--) { const o = drops[i]; o.t += dt; if (o.t > o.hang) { o.v += 16 * dt; o.y += o.v * dt; } const [x, y] = view.toScreen(o.x, o.y); if (y > H - f.b + 20) { drops.splice(i, 1); continue; } const r = o.r * k, l = r * (1 + Math.min(3, o.v * 0.25)); const c = o.c.map((v) => (v * 235) | 0).join(','); c2.fillStyle = `rgba(${c},.85)`; c2.beginPath(); c2.ellipse(x, y, r * 0.8, l, 0, 0, 7); c2.fill(); c2.fillStyle = 'rgba(255,250,225,.8)'; c2.beginPath(); c2.arc(x - r * 0.25, y - l * 0.3, r * 0.22, 0, 7); c2.fill(); }
    for (let i = puffs.length - 1; i >= 0; i--) { const o = puffs[i]; o.t += dt; if (o.t > o.life) { puffs.splice(i, 1); continue; } if (o.t < 0) continue; o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= 1 - dt * 0.6; const u = o.t / o.life, [x, y] = view.toScreen(o.x, o.y), r = o.r * k * (1.6 + 3 * u); c2.save(); c2.globalAlpha = Math.min(1, u * 9) * (1 - u) * 0.8; c2.translate(x, y); c2.rotate(o.a + u); c2.drawImage(smokeSprite, -r, -r, 2 * r, 2 * r); c2.restore(); c2.globalAlpha = 1; }
    // a dancer leaves a trail of light in the colour of her flower
    const B = h.sim.bees, P = h.sim.s.patches, col = (o) => FLORA[o.sp].petal.map((v) => (v * 255) | 0).join(',');
    for (const [i, t] of trails) if (B.st[i] !== S.DANCE || B.serial[i] !== t.serial) { t.fade -= dt * 1.5; if (t.fade <= 0) trails.delete(i); }
    for (let i = 0; i < h.sim.s.hi; i++) if (B.st[i] === S.DANCE && B.kind[i] === S.WORKER && P[B.patch[i]]) { let t = trails.get(i); if (!t || t.serial !== B.serial[i]) trails.set(i, t = { serial: B.serial[i], c: col(P[B.patch[i]]), p: [], fade: 1, skip: 6 }); const [x, y] = view.beePos(i), a = view.beeAngle(i); if (t.skip-- > 0) continue; t.p.push(x - Math.cos(a) * 0.8, y - Math.sin(a) * 0.8); if (t.p.length > 220) t.p.splice(0, 2); }
    c2.lineCap = c2.lineJoin = 'round';
    for (const [, t] of trails) for (let j = 0, n = t.p.length / 2; j < n - 8; j += 7) { c2.strokeStyle = `rgba(${t.c},${(0.62 * (j / n) * t.fade).toFixed(3)})`; c2.lineWidth = clamp(k * 0.055, 0.9, 2.6); c2.beginPath(); for (let e = j; e <= j + 7 && e < n; e++) { const [x, y] = view.toScreen(t.p[e * 2], t.p[e * 2 + 1]); e === j ? c2.moveTo(x, y) : c2.lineTo(x, y); } c2.stroke(); }
    const d0 = tagged?.kind === 'bee' && B.st[tagged.i] === S.DANCE ? P[B.patch[tagged.i]] : null;
    if (d0) { // the dance, read out loud: up is the sun
      const a = -Math.PI / 2 + (d0.x - h.sim.s.sun) * Math.PI, [x, y] = view.toScreen(S.PX[B.c[tagged.i]], S.PY[B.c[tagged.i]]), L = k * 2.6; c2.lineWidth = 1.6; c2.setLineDash([2, 5]); c2.strokeStyle = '#fff3d0'; c2.beginPath(); c2.moveTo(x, y); c2.lineTo(x, y - L); c2.stroke(); c2.setLineDash([]);
      c2.beginPath(); c2.arc(x, y - L - 6, 4.5, 0, 7); c2.fillStyle = '#ffe9a8'; c2.fill(); c2.strokeStyle = `rgb(${col(d0)})`; c2.lineWidth = 2.2; c2.beginPath(); c2.moveTo(x, y); const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L; c2.lineTo(ex, ey); c2.stroke(); c2.beginPath(); c2.arc(ex, ey, 5, 0, 7); c2.fillStyle = `rgb(${col(d0)})`; c2.fill(); c2.strokeStyle = 'rgba(255,243,208,.6)'; c2.lineWidth = 1; c2.beginPath(); c2.arc(x, y, L * 0.45, Math.min(a, -Math.PI / 2), Math.max(a, -Math.PI / 2)); c2.stroke();
    }
    if (tagged?.kind === 'bee' || tagged?.kind === 'cell') { const [x, y] = tagged.kind === 'bee' ? view.toScreen(...view.beePos(tagged.i)) : view.toScreen(S.PX[tagged.c], S.PY[tagged.c]); c2.strokeStyle = 'rgba(40,16,2,.5)'; c2.lineWidth = 3.5; c2.beginPath(); c2.arc(x, y, k * (tagged.kind === 'bee' ? 1.25 : 0.62), 0, 7); c2.stroke(); c2.strokeStyle = '#fff3d0'; c2.lineWidth = 1.5; c2.stroke(); }
    if (blade && blade.pts.length > 1) { c2.lineCap = c2.lineJoin = 'round'; const path = () => { c2.beginPath(); blade.pts.slice(-16).forEach((p, i) => { const [x, y] = view.toScreen(p[0], p[1]); i ? c2.lineTo(x, y) : c2.moveTo(x, y); }); }; path(); c2.strokeStyle = 'rgba(40,16,2,.35)'; c2.lineWidth = k * 0.5; c2.stroke(); path(); c2.strokeStyle = 'rgba(255,248,225,.95)'; c2.lineWidth = Math.max(1.5, k * 0.09); c2.stroke(); }
    if (drag?.lift && mouse) { const hexes = (cx, cy, a) => { c2.strokeStyle = `rgba(255,214,130,${a})`; c2.lineWidth = 1.5; const [x, y] = view.toScreen(cx, cy); c2.beginPath(); c2.arc(x, y, 3.3 * k, 0, 7); c2.stroke(); }; hexes(...drag.lift, 0.5); hexes(...view.toWorld(...mouse), 1); }
    else if (mouse && tool && ['smoke', 'sheet', 'trap', 'paint', 'harvest', 'lift'].includes(tool) && !blade && mouse[1] > f.t && mouse[1] < H - f.b && matchMedia('(hover:hover)').matches) { const r = { smoke: 9, sheet: 3.6, trap: 3.6, paint: 1, harvest: 1.35, lift: 3.3 }[tool] * k; c2.setLineDash([4, 5]); c2.strokeStyle = 'rgba(40,16,2,.6)'; c2.lineWidth = 3; c2.beginPath(); c2.arc(mouse[0], mouse[1], r, 0, 7); c2.stroke(); c2.strokeStyle = 'rgba(255,240,205,.95)'; c2.lineWidth = 1.3; c2.stroke(); c2.setLineDash([]); }
    // marked bees are ringed when the comb is seen whole
    const b = h.sim.bees; if (view.cam.z < 2) for (let i = 0; i < h.sim.s.hi; i++) if (b.paint[i] && b.kind[i] !== S.NOBEE && b.st[i] !== S.OUT) { const [x, y] = view.toScreen(...view.beePos(i)); c2.strokeStyle = ['', '#fff', '#ffd23a', '#ff5a44', '#59d06f', '#6aa6ff'][b.paint[i]]; c2.lineWidth = 1.6; c2.beginPath(); c2.arc(x, y, k * 1.25, 0, 7); c2.stroke(); }
    c2.restore();
  }

  function guide(s) {
    if (told && performance.now() - toldAt < 7000) return told;
    if (hover) return s.owned.includes(hover) || hover === 'harvest' ? HELP[hover] : [HELP[hover][0], HELP[hover][1]];
    if (lensI >= 0) return GAUGES[lensI].help;
    if (s.alarm >= 0.8 && (tool === 'harvest' || (!tool && !s.jarCount))) return ['The bees are roused', calm(s)];
    if (tool) return HELP[tool];
    if (!s.jarCount) return ['Take the knife', 'Then draw it through the pale capped honey at the top.'];
    const next = TOOLS.find((t) => !s.owned.includes(t.id)); if (next && s.purse >= next.cost && s.owned.length < 3) return [next.label, `You can trade ${plural(next.cost, 'jar')} for it now.`];
    return null;
  }

  function frame(h_, { dt, now }) {
    const sim = h.sim, s = sim.s, p = sim.season();
    if (now - slowAt > 0.45) {
      slowAt = now; const m = metrics = sim.census(); let q = 0, n = 0; const b = sim.bees; for (let i = 0; i < s.hi; i++) if (b.kind[i] === S.WORKER && b.st[i] !== S.OUT) { q += b.qmp[i]; n++; } m.itch = clamp(1.15 - (n ? q / n : 0) * 2.6, 0, 1);
      const o = s.queens[s.queens.length - 1]; who.innerHTML = `<b class="st">${s.queen >= 0 ? 'Queen ' + o.name : 'No queen'}</b><i>${nth(sim.year() || 1)} year · ${MONTH[Math.floor(p * 12)]} · ${plural(m.bees, 'bee')}</i>`;
      const acts = Object.fromEntries(sim.actions().map((a) => [a.id, a])); let shown = 0;
      for (const id of LAYOUT) { const e = tb[id], own = id === 'harvest' || s.owned.includes(id), t = TOOLS.find((x) => x.id === id), can = !own && s.purse >= t.cost; if (!own) shown++; e.className = `t${own ? '' : ' lock'}${!own && shown > 3 && !can ? ' far' : ''}${can ? ' can' : ''}${tool === id || (id === 'block' && s.block) || (id === 'wrap' && s.wrap > 0) ? ' sel' : ''}${own && !acts[id]?.ready && tool !== id ? ' busy' : ''}${id === 'harvest' && s.alarm > 0.15 ? ' wait' : ''}`; e.style.setProperty('--w', `${Math.round(s.alarm * 100)}%`); e.lastChild.textContent = own ? '' : t.cost; }
      spd.forEach((e, i) => e.classList.toggle('on', i < 4 && h.speed === [0, 1, 4, 16][i])); season(p, m); shelfDraw(); sound.update(sim, m); M = GAUGES.map((d) => clamp(d.v(m, s), 0.02, 0.98));
    }
    GAUGES.forEach((d, i) => { const e = gs[i], v = e.v = (e.v ?? M[i]) + ((M[i] ?? 0.5) - (e.v ?? 0.5)) * Math.min(1, dt * 3); e.lastChild.style.left = `${4 + v * 92}%`; e.classList.toggle('on', lensI === i); });
    const g = guide(s), k = g ? g.join('|') : ''; if (k !== what.k) { what.k = k; if (g) what.innerHTML = `<em>${g[0]}</em>${g[1] ? '<br>' + g[1] : ''}`; what.classList.toggle('on', !!g); }
    if (tagged) {
      const t = tagText(); if (t === null) tagged = null; else { if (t !== tag.k) { tag.k = t; tag.innerHTML = t; }
        let x, y; if (tagged.kind === 'bee') [x, y] = view.toScreen(...view.beePos(tagged.i)); else if (tagged.kind === 'cell') [x, y] = view.toScreen(S.PX[tagged.c], S.PY[tagged.c]); else { const [a, b, c, d] = view.frame.slit; x = a + (c - a) * tagged.o.x; y = b + (d - b) * 0.2; }
        const w = tag.offsetWidth, H = tag.offsetHeight, r = tagged.kind === 'patch' ? 8 : view.scale() * (tagged.kind === 'bee' ? 1.2 : 0.6); const left = x + r + w + 14 < innerWidth, tx = left ? x + r : Math.max(6, x - w - r), ty = clamp(tagged.kind === 'patch' ? y - H - 12 : y - H / 2, view.frame.t + 6, innerHeight - H - 8);
        tagw.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`; }
    }
    tag.classList.toggle('on', !!tagged);
    lensAmt += ((lens ? 1 : 0) - lensAmt) * Math.min(1, dt * 4); if (lens) lastLens = lens;
    const c = h.catchup; catchE.classList.toggle('on', !!c); if (c) { catchE.firstChild.textContent = 'The hive went on without you'; catchE.lastChild.style.setProperty('--w', `${Math.round(100 * c.done / c.total)}%`); }
    effects(dt);
    return { lens: lensAmt > 0.01 ? lastLens : null, lensAmount: lensAmt, hidden };
  }
  let lastLens = 'heat';

  let quiet = 0;
  function events(list) {
    for (const e of list) { if (e.type === 'queen-born') sound.play('pipe'); const t = SAYS[e.type]?.(e); if (!t || h.speed > 8 && ['seedling', 'faded', 'dearth', 'flow', 'record', 'year', 'duel'].includes(e.type)) continue; const n = notes.appendChild($('div', '', t)); setTimeout(() => n.remove(), 9000); while (notes.children.length > 4) notes.firstChild.remove(); }
  }
  open(null);
  return { frame, events, get tool() { return tool; } };
}
