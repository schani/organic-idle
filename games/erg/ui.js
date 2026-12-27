// Hands and paper. Reads h.sim to write its documents; changes it only through h.act().
import { TOOL, RELIC, KINDS, mark } from './marks.js';
import { makeSound } from './sound.js';
import { describe, locate, makePast, num, yr, toward } from './describe.js';
import { makeLetter, makeRoad } from './papers.js';
import { WORLDS, FARE } from './sim.js';

const N = 256, YEAR = 60, PACE = [1, 5, 20], clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k in e ? (e[k] = props[k]) : e.setAttribute(k, props[k]); e.append(...kids); return e; };
const put = (e, html) => { if (e.last !== html) { e.innerHTML = html; e.last = html; } }, write = (e, text) => { if (e.last !== text) { e.textContent = text; e.last = text; } };
const NO = {
  dig: 'No ruin within reach, or nobody to send.', inn: 'Too near a town or another inn.', qanat: 'Too short. Drag from wet ground to dry.', fair: 'No town within reach.', any: 'It cannot be done here.',
};
const BEAMS = [
  { k: 'relief', a: 'Wind heaps the sand', b: 'Its weight, and other winds, pull it down', now: (v) => `Dunes spread over ${v.toFixed(0)} m, hollow to crest` },
  { k: 'bare', a: 'Sweeps the rock bare', b: 'Covers it over', now: (v) => `${(v * 100).toFixed(0)} parts in a hundred lie bare` },
  { k: 'green', a: 'Rain and roots', b: 'Thirst, goats and burial', now: (v) => `${v.toFixed(1)} parts in a hundred under leaf` },
  { k: 'wells', a: 'Towns drink', b: 'Water seeps back', now: (v) => `Wells stand ${Math.max(0, v).toFixed(0)} m below their rest` },
  { k: 'people', a: 'Water, dates and shovels', b: 'Sand at the door', now: (v, s) => `${num(v)} people in ${s.towns.length} towns` },
  { k: 'prices', a: 'Want makes things dear', b: 'Caravans make them cheap', now: (v, s) => `Goods from away cost ${v.toFixed(1)} times their worth. ${s.caravans.length} caravans out` },
  { k: 'standing', a: 'Water and baskets keep a town', b: 'Sand and thirst take it', now: (v) => `A town here lasts about ${v.toFixed(0)} years` },
];

function torn(w, h, seed) { // an uneven paper edge
  let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), p = [], step = 13;
  for (let x = 0; x < w; x += step) p.push([x, rnd() * 2.2]); for (let y = 0; y < h; y += step) p.push([w - rnd() * 2.2, y]); for (let x = w; x > 0; x -= step) p.push([x, h - rnd() * 3]); for (let y = h; y > 0; y -= step) p.push([rnd() * 2.2, y]);
  return `polygon(${p.map((q) => `${q[0].toFixed(1)}px ${q[1].toFixed(1)}px`).join(',')})`;
}

export function makeUI(h, view) {
  const root = document.getElementById('ui'), canvas = document.getElementById('view'), fade = document.getElementById('fade'), rig = view.rig, past = makePast(() => h.sim), phone = () => innerWidth <= 700 || innerHeight <= 520;
  const S = () => h.sim.state, edges = new ResizeObserver((l) => { for (const e of l) { const b = e.target; b.style.setProperty('--torn', torn(b.offsetWidth, b.offsetHeight, 11 + b.id.length * 997 + b.className.length)); } });
  const paper = (id, ...kids) => { const e = el('div', { id, className: 'paper' }, ...kids); edges.observe(e); return e; };
  let still = 0, armed = null, sel = null, book = null, say = 0, seenTools = new Set(['cairn', 'clear']), lastPace = 1, waterOn = false, drag = null, coinT = 0;

  // ——— purse and charter
  const sum = el('b'), rate = el('div', { className: 'rate' }), deed = el('button', { id: 'deed' }), purse = paper('purse', el('div', { className: 'sum' }, sum, el('span', { textContent: 'silver' })), rate, el('hr'), deed);
  deed.onclick = () => { if (S().charters.includes('road')) return open('road'); if (h.act('charter')) { const id = S().charters.at(-1); if (id === 'road') open('road'); else arm(id); pulse(); } };
  // ——— wind, year, pace, books
  const rose = el('div'), year = el('div', { className: 'y' }), wind = el('div', { className: 'w' }), pace = el('div', { className: 'pace' }), books = el('div', { className: 'books' });
  const speeds = [0, 1, 2, 3].map((i) => { const b = el('button', { textContent: ['॥', 'I', 'II', 'III'][i], title: i ? `Pace ${i} (${i})` : 'Pause (Space)' }); b.setAttribute('aria-label', b.title); b.onclick = () => setPace(i); pace.append(b); return b; });
  const bookBtn = Object.fromEntries([['annals', 'Annals'], ['cabinet', 'Cabinet'], ['reckoning', 'Reckoning'], ['water', 'Water'], ['sound', 'Sound']].map(([k, t]) => { const b = el('button', { textContent: t }); b.onclick = () => (k === 'water' ? water(!waterOn) : k === 'sound' ? hush() : open(book === k ? null : k)); books.append(b); return [k, b]; }));
  const corner = el('div', { className: 'rose' }, rose, year, wind, pace, books);
  // ——— tools
  const row = el('div', { className: 'row' }), tools = paper('tools', row), hint = el('div', { id: 'hint' }), log = el('div', { className: 'log' }), labels = el('div'), string = el('div'), caption = el('div', { id: 'caption' });
  string.innerHTML = '<svg id="string"><path/></svg>'; const thread = string.querySelector('path');
  // ——— tag, sheet, title
  const tag = paper('tag'), sheet = el('div', { className: 'paper sheet off' }), title = el('div', { id: 'title' }), wait = document.getElementById('wait'); edges.observe(sheet); tag.style.opacity = 0; tag.style.pointerEvents = 'none';
  title.innerHTML = '<div><h1>Erg</h1><p>The sand is always on its way somewhere.<br>The towns pay you a toll on what gets through.</p></div>'; title.style.opacity = 0;
  root.append(labels, string, purse, corner, log, tools, hint, sheet, tag, caption, title, wait);

  function setPace(i) { if (i) { lastPace = i; h.setSpeed(PACE[i - 1]); } else h.setSpeed(h.speed ? 0 : PACE[lastPace - 1]); drawPace(); }
  function drawPace() { const k = h.speed === 0 ? 0 : h.speed < 3 ? 1 : h.speed < 12 ? 2 : 3; speeds.forEach((b, i) => b.classList.toggle('on', i === k)); }
  function tell(text, secs = 5) { hint.textContent = text; hint.classList.add('on'); say = secs; }
  const sound = makeSound(h, view); function hush() { sound.toggle(); bookBtn.sound.classList.toggle('on', sound.on); } bookBtn.sound.classList.add('on');
  function water(on) { waterOn = on; bookBtn.water.classList.toggle('on', on); }
  function arm(id) {
    armed = armed === id ? null : id; root.classList.toggle('armed', !!armed); canvas.style.cursor = armed ? 'crosshair' : '';
    if (armed) { select(null); if (phone()) open(null); seenTools.add(id); const a = h.sim.actions().find((q) => q.id === id); tell(a.note + (a.cost ? '' : ' The first is a gift.'), 1e9); } else { hint.classList.remove('on'); say = 0; }
    drawTools();
  }
  function pulse() { view.mark.t = 0; }

  function drawPurse() {
    const s = S(), next = h.sim.actions().find((a) => a.id === 'charter'); write(sum, num(Math.floor(s.silver))); put(rate, income.length > 1 ? `about ${num(gain())} a year` : h.sim.state.score < 30 ? 'the ledger opens' : 'counting');
    if (!next) { const on = s.silver >= FARE; put(deed, `<span class="t">The Long Road</span><span class="n">A caravan to another desert. It can carry one thing.</span><span class="bar"><span style="width:${(clamp(s.silver / FARE, 0, 1) * 100).toFixed(0)}%"></span></span><span class="cost"><span>${on ? 'Camels are waiting' : 'Leaves for'}</span><span>${on ? '' : num(FARE)}</span></span><span class="wax">Send</span>`); deed.disabled = false; deed.classList.toggle('ready', on); return; }
    put(deed, `<span class="t">${next.label.replace('Charter: ', '')}</span><span class="n">${next.note}</span><span class="bar"><span style="width:${(clamp(s.silver / next.cost, 0, 1) * 100).toFixed(0)}%"></span></span><span class="cost"><span>${next.ready ? 'Ready for the seal' : 'Sealed for'}</span><span>${next.ready ? '' : num(next.cost)}</span></span><span class="wax">Seal</span>`);
    deed.disabled = !next.ready; deed.classList.toggle('ready', next.ready);
  }
  const income = []; const gain = () => { const a = income[0], b = income.at(-1); return b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * YEAR : 0; };

  const buttons = new Map();
  function drawTools() {
    for (const a of h.sim.actions()) {
      if (a.id === 'charter') continue; let b = buttons.get(a.id);
      if (!b) { b = el('button', { className: 'tool', title: a.label }); b.innerHTML = mark(TOOL[a.id], 1.45) + '<span class="c"></span>'; b.setAttribute('aria-label', a.label); b.onclick = () => arm(a.id); buttons.set(a.id, b); row.append(b); requestAnimationFrame(() => { row.scrollLeft = 1e4; fitLog(); }); }
      put(b.lastChild, a.cost ? num(a.cost) : '<i>gift</i>'); b.classList.toggle('poor', !a.ready); b.classList.toggle('on', armed === a.id); if (a.cost && a.id !== 'cairn' && a.id !== 'clear') seenTools.add(a.id); b.classList.toggle('new', !seenTools.has(a.id));
    }
    for (const [id, b] of buttons) if (id !== 'cairn' && id !== 'clear' && !S().charters.includes(id)) { b.remove(); buttons.delete(id); }
  }

  function fitLog() { if (phone()) { log.style.width = log.style.marginBottom = ''; return; } const room = tools.offsetLeft - tools.offsetWidth / 2 - 44; log.style.width = `${clamp(room, 260, 330)}px`; log.style.marginBottom = room < 260 ? '94px' : ''; }
  addEventListener('resize', fitLog);

  function drawRose() {
    const s = S(), a = Math.atan2(view.U.uWind.value.y, view.U.uWind.value.x), cam = view.eye.yaw, deg = (r) => ((r - cam - Math.PI / 2) * 180) / Math.PI, ghosts = trail.map((q, i) => `<path d="M0 -22L0 -30" transform="rotate(${(deg(q) + 90 + 90).toFixed(0)})" opacity="${(0.15 + (0.5 * i) / trail.length).toFixed(2)}"/>`).join('');
    put(rose, `<svg viewBox="-34 -34 68 68" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><circle r="20"/>${ghosts}<g transform="rotate(${(deg(a) + 180).toFixed(0)})"><path d="M0 16L0 -15M-5 -8L0 -16L5 -8M-4 16L0 11L4 16M-4 12L0 7L4 12" stroke-width="1.5"/></g><g transform="rotate(${(deg(-Math.PI / 2) + 180).toFixed(0)})"><path d="M-2 -31L0 -34L2 -31" fill="currentColor"/></g></svg>`);
    write(year, String(yr(s.t))); put(wind, s.storm > 0 ? 'Storm' : `${s.windNow ?? 'Calm'}${s.turned ? ', by your leave' : ''}`);
  }
  const trail = [];

  // ——— the chronicle
  const lines = [];
  function chronicle(ev) {
    for (const e of ev) { if (e.type === 'calm' || e.type === 'charter') continue; const b = el('button'); const got = e.type === 'relic' && KINDS.find((k) => e.text.includes(k)); b.innerHTML = (got ? mark(RELIC[got], 1.4) : '') + `<b>${yr(e.t)}</b>${e.text}`; b.onclick = () => visit(e); b.at = performance.now(); log.append(b); lines.push(b); while (lines.length > 3) lines.shift().remove(); }
    if (ev.length && book === 'annals') drawBook();
    if (ev.some((e) => e.type === 'relic') && book === 'cabinet') drawBook();
  }
  function visit(e) { if (e.x === 0.5 && e.y === 0.5) return; if (phone()) open(null); view.visit(e.x * N, e.y * N, 22); view.mark.set(e.x * N, e.y * N, 3); }

  // ——— books
  let shown = null;
  function open(k) { book = k; sheet.classList.toggle('off', !k); root.classList.toggle('reading', !!k); corner.style.opacity = k && !phone() ? 0 : ''; corner.style.pointerEvents = k && !phone() ? 'none' : ''; for (const q in bookBtn) if (q !== 'water' && q !== 'sound') bookBtn[q].classList.toggle('on', q === k); if (k) { if (armed) arm(armed); sheet.replaceChildren(); drawBook(); if (phone()) select(null); } }
  function head(t, lead) { const x = el('button', { className: 'x', textContent: '×' }); x.setAttribute('aria-label', 'Close'); x.onclick = () => open(null); return [x, el('h2', { textContent: t }), el('p', { className: 'lead', textContent: lead }), el('hr')]; }
  function drawBook() {
    const s = S(), old = sheet.querySelector('.body')?.scrollTop ?? 0, body = el('div', { className: 'body' });
    if (book === 'annals') {
      let y = 0; for (const e of s.log.slice().reverse().slice(0, 120)) { const b = el('button', { className: 'entry ' + e.type }); b.innerHTML = `<b class="${e.year === y ? 'same' : ''}">${e.year}</b><span>${e.text}</span>`; y = e.year; b.onclick = () => visit(e); body.append(b); }
      sheet.replaceChildren(...head('Annals', 'Tap a line to go there.'), body);
    } else if (book === 'cabinet') {
      const by = {}; for (const r of s.relics) (by[r.what] ??= []).push(r); const kinds = KINDS.filter((k) => by[k]).length;
      shown = by[shown] ? shown : s.relics.at(-1)?.what ?? null; const note = el('div', { className: 'note' });
      if (shown) { const all = by[shown], r = all.reduce((a, b) => (b.years > a.years ? b : a)); note.innerHTML = `<h3>${shown[0].toUpperCase() + shown.slice(1)}</h3><p>Made at ${r.maker}. Lost at ${r.at} in ${yr(r.lost)}, found ${r.years} years later by ${r.by}.</p>${all.length > 1 ? `<p><i>${all.length} of these so far. This one waited longest.</i></p>` : ''}`; } else note.innerHTML = '<p><i>Empty. Things lost with a town stay in the sand until a dune moves off them, or someone digs.</i></p>';
      const shelf = el('div', { className: 'shelf' }); for (const k of KINDS) { const b = el('button', { className: by[k] ? (k === shown ? 'on' : '') : 'none', title: by[k] ? k : 'Not yet found' }); b.innerHTML = mark(RELIC[k], 1.25) + (by[k]?.length > 1 ? `<sup>${by[k].length}</sup>` : ''); if (by[k]) b.onclick = () => { shown = k; drawBook(); }; shelf.append(b); }
      body.append(shelf); sheet.replaceChildren(...head('Cabinet', `${s.found} things given back, of ${kinds} kinds in ${KINDS.length}.`), note, body);
    } else if (book === 'reckoning') {
      for (const b of BEAMS) {
        const v = s.vitals[b.k], hist = memory.map((q) => q[b.k]), n = hist.length, before = hist[Math.max(0, n - 26)] ?? v, sd = Math.max(1e-6, Math.sqrt(hist.reduce((a, q) => a + (q - v) ** 2, 0) / Math.max(1, n))), lean = clamp((v - before) / (sd * 2.2 + Math.abs(v) * 0.02), -1, 1), t = -lean * 7;
        const min = Math.min(...hist), max = Math.max(...hist), path = hist.map((q, i) => `${i ? 'L' : 'M'}${(60 + (240 * i) / Math.max(1, n - 1)).toFixed(1)} ${(52 - 22 * ((q - min) / (max - min || 1))).toFixed(1)}`).join('');
        const pan = (x) => `<path d="M${x} 0l-13 17h26zM${x - 15} 17c3 7 27 7 30 0z"/>`; const e = el('div', { className: 'beam' });
        e.innerHTML = `<svg viewBox="0 0 360 62" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M180 12v44M168 58h24M180 12l-4-6h8z"/><path d="${path}" opacity=".32"/><g transform="translate(180 12)"><g transform="rotate(${t.toFixed(1)})"><path d="M-128 0H128" stroke-width="2"/></g><g transform="translate(0 ${(-Math.sin((t * Math.PI) / 180) * 128).toFixed(1)})">${pan(-128)}</g><g transform="translate(0 ${(Math.sin((t * Math.PI) / 180) * 128).toFixed(1)})">${pan(128)}</g></g></svg><div class="ends"><span>${b.a}</span><span>${b.b}</span></div><div class="now">${b.now(v, s)}</div>`; body.append(e);
      }
      body.append(el('div', { className: 'foot', innerHTML: 'The heavier pan is winning just now; the faint line is how it has gone. <span class="keys">Drag to turn, scroll to come near, double-click to go there, right-drag or arrows to travel. Space, 1, 2, 3 keep time. H hides the papers, W shows the water, M mutes, V lets the eye wander.</span>' }));
      sheet.replaceChildren(...head('Reckoning', 'What leans on what.'), body);
    } else if (book === 'road') { road.draw(); return sheet.replaceChildren(...head('The Long Road', `${WORLDS[s.world].title}, ${yr(s.t)}`), road.body); }
    body.scrollTop = old;
  }
  const memory = []; let mem = -1e9;

  const road = makeRoad(h, leave), letter = makeLetter(h, view, paper, { arm, armed: () => armed, tell, select: (q) => select(q) }); root.insertBefore(letter.box, sheet);
  const pale = () => { fade.width = 1; fade.style.background = '#d6b286'; fade.style.opacity = 1; };
  function leave(go) { open(null); fade.style.transition = 'opacity .7s ease-in'; pale(); setTimeout(() => { if (!go()) fade.style.opacity = 0; }, 800); } // the new desert's history is played under the pale
  function arrived() { // another desert
    const s = S(); world = s.world; first = false; select(null); past.clear(); income.length = memory.length = trail.length = 0; mem = -1e9; for (const e of names.values()) e.remove(); names.clear(); while (lines.length) lines.shift().remove();
    const w = WORLDS[world], e = el('div', { id: 'arrival' }); e.innerHTML = `<div><h1>${w.title}</h1><p>${w.desc}</p></div>`; root.append(e); fade.style.transition = 'none'; pale(); requestAnimationFrame(() => requestAnimationFrame(() => { fade.style.transition = 'opacity 3.5s ease-in-out'; fade.style.opacity = 0; e.classList.add('on'); })); setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 1600); }, 7000);
  }
  let world = null, first = true;

  // ——— tapping things
  const where = (kind, o) => {
    if (kind === 'caravan') { const q = view.things.strings.get(o.id); return q ? { x: q.x, z: q.z } : { x: o.x, z: o.y }; }
    if (kind === 'band') { const q = view.things.bandsAt.get(o.id); return q ? { x: q.x, z: q.z } : { x: o.x, z: o.y }; }
    if (kind === 'wall') { const c = o.cells[o.cells.length >> 1]; return { x: c % N, z: (c / N) | 0 }; }
    return { x: o.x + (kind === 'town' || kind === 'ruin' ? 0.5 : 0), z: o.y + (kind === 'town' || kind === 'ruin' ? 0.5 : 0) };
  };
  function under(sx, sy, touch) {
    const s = S(), best = { v: 1 }, W = innerWidth, H = innerHeight, f = H / (2 * Math.tan((view.cam.fov * Math.PI) / 360)), add = (kind, o, r, bias) => {
      const p = where(kind, o), y = view.land.height(p.x, p.z) + 0.4, q = rig.project(p.x, y, p.z); if (!q.seen) return; const px = Math.max(touch ? 26 : 15, (r / q.d) * f), d = Math.hypot(q.x * W - sx, q.y * H - sy) / px, v = d * 0.7 + bias; if (d < 1 && v < best.v && !rig.hidden(p.x, y + 0.6, p.z)) Object.assign(best, { v, kind, id: o.id });
    };
    for (const c of s.caravans) add('caravan', c, 1.5, 0); for (const b of s.bands) add('band', b, 3, 0.1); for (const c of s.cairns) add('cairn', c, 0.7, 0); for (const c of s.inns) add('inn', c, 1.6, 0.1); for (const c of s.wells) add('well', c, 1.2, 0.05); for (const c of s.walls) add('wall', c, 2, 0.2);
    for (const q of s.qanats) { add('qanat', q, 1.4, 0.1); add('qanat', { ...q, x: q.x2, y: q.y2 }, 1.4, 0.1); } for (const t of s.towns) add('town', t, 3.6, 0.28); for (const r of s.ruins) if (!r.hidden) add('ruin', r, r.kind === 'camp' ? 1 : 3.2, 0.25);
    if (best.kind) return { kind: best.kind, id: best.id };
    const g = rig.pick(sx / W, sy / H); if (!g) return null; const r = s.ruins.find((q) => q.hidden && Math.hypot(toward(q.x, g.x), toward(q.y, g.z)) < 3.5); return r ? { kind: 'ruin', id: r.id } : { kind: 'sand', x: ((g.x % N) + N) % N, y: ((g.z % N) + N) % N };
  }
  function select(q) { sel = q; root.classList.toggle('tagged', !!q); if (!q) { tag.style.opacity = 0; tag.style.pointerEvents = 'none'; thread.setAttribute('d', ''); view.mark.off(); } else { writeTag(); tag.fresh = true; tag.style.opacity = 1; tag.style.pointerEvents = ''; } }
  function writeTag() {
    const d = describe(h.sim, sel, past.moved); if (!d) return select(null); sel.r = d.r;
    let t = `<h2>${d.title}</h2><div class="s">${d.sub}</div><dl>${d.lines.map((l) => `<dt>${l[0]}</dt><dd>${l[1]}</dd>`).join('')}</dl>`;
    if (d.prices) t += `<div class="p">${d.prices.map((p) => `<span class="${p.own ? 'own' : ''}"><i style="--v:${clamp(p.v * 30, 6, 100).toFixed(0)}%"></i>${p.n} ${p.v < 0.75 ? 'cheap' : p.v > 1.7 ? 'dear' : 'fair'}</span>`).join('')}</div>`;
    const dig = d.dig && h.sim.actions().find((a) => a.id === 'dig'); if (d.follow || dig) t += `<div class="do">${d.follow ? `<button class="link" data-do="follow">${rig.follow ? 'Let them go' : 'Walk with them'}</button>` : ''}${dig ? `<button class="link" data-do="dig" ${dig.ready ? '' : 'disabled'}>Send diggers${dig.cost ? `, ${num(dig.cost)} silver` : ''}</button>` : ''}</div>`;
    put(tag, t + '<button class="x" data-do="close" aria-label="Close">×</button>');
  }
  tag.addEventListener('click', (e) => {
    const k = e.target.dataset?.do; if (!k) return; if (k === 'close') return select(null); const o = locate(S(), sel);
    if (k === 'dig' && o) tell(h.act('dig', { x: o.x / N, y: o.y / N }) ? 'They set out in the morning.' : NO.dig);
    if (k === 'follow' && o) { if (rig.follow) rig.follow = null; else { const q = { ...sel }; rig.fly({ dist: Math.min(view.eye.dist, 11), tilt: Math.min(view.eye.tilt, 0.3), follow: () => { const o2 = locate(S(), q); return o2 && where(q.kind, o2); } }, 2.4); } } writeTag();
  });
  function placeTag(dt) {
    const o = locate(S(), sel); if (!o) return select(null); const p = sel.kind === 'sand' ? { x: sel.x, z: sel.y } : where(sel.kind, o), y = view.land.height(p.x, p.z); view.mark.set(p.x, p.z, sel.r ?? 1, true); if (phone()) return;
    const q = rig.project(p.x, y + 0.3, p.z); sel.lost = q.seen ? 0 : (sel.lost ?? 0) + dt; if (sel.lost > 4 || still > 60) return select(null); const W = innerWidth, H = innerHeight, w = tag.offsetWidth, hh = tag.offsetHeight, X = q.x * W, Y = q.y * H, off = q.seen || q.d < 3; if (tag.fresh) { tag.side = X < (book ? sheet.offsetLeft : W) * 0.55; } const gap = 70 + Math.min(90, ((sel.r ?? 1) / q.d) * H * 0.9);
    const room = book ? sheet.offsetLeft : W, tx = clamp(tag.side ? X + gap : X - gap - w, 14, room - w - 14), top = !book && tx + w > W - corner.offsetWidth - 24 ? corner.offsetHeight + 30 : tx < purse.offsetWidth + 24 ? purse.offsetHeight + 34 : 14, ty = clamp(Y - hh * 0.62, top, Math.max(top, H - hh - 118)), near = Math.hypot(tx - (tag.x ?? 1e4), ty - (tag.y ?? 1e4)), k = tag.fresh ? 1 : tag.matches(':hover') || (near < 46 && !tag.moving) ? 0 : 1 - Math.exp(-dt * 5); tag.moving = k > 0 && near > 3; tag.fresh = false; tag.x = (tag.x ?? tx) + (tx - (tag.x ?? tx)) * k; tag.y = (tag.y ?? ty) + (ty - (tag.y ?? ty)) * k; if (k === 1) { tag.x = tx; tag.y = ty; } tag.style.transform = `translate(${tag.x.toFixed(1)}px,${tag.y.toFixed(1)}px)`;
    if (!off) return thread.setAttribute('d', ''); const ax = tag.side ? tag.x + 3 : tag.x + w - 3, ay = tag.y + 26, sag = Math.min(40, Math.abs(ax - X) * 0.18); thread.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax + X) / 2).toFixed(1)} ${(Math.max(ay, Y) * 0.5 + (ay + Y) * 0.25 + sag).toFixed(1)} ${X.toFixed(1)} ${Y.toFixed(1)}`);
  }

  // ——— hands
  const fingers = new Map(); let moved = 0, downAt = 0, pinch = 0, mid = null;
  const at = (e) => rig.pick(e.clientX / innerWidth, e.clientY / innerHeight), LINE = { clear: 14, tamarisk: 26, wall: 18, qanat: 60, wind: 40 };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); rig.held = true; wake(); if (fingers.size === 1) { moved = 0; downAt = performance.now(); drag = null; if (armed && LINE[armed] && e.button === 0) { const g = at(e); if (g) drag = { a: g, b: g }; } } else { drag = null; view.line.off(); moved = 99; pinch = 0; } });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) { if (armed && e.pointerType === 'mouse') { const g = at(e); if (g) view.mark.set(g.x, g.z, REACH[armed] ?? 1); } return; } const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); const k = 1 / innerHeight; wake();
    if (fingers.size >= 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (pinch) { rig.zoom(clamp(pinch / d, 0.8, 1.25), m.x / innerWidth, m.y / innerHeight); rig.pan((m.x - mid.x) * k, (m.y - mid.y) * k); } pinch = d; mid = m; return; }
    if (drag) { const g = at(e); if (g) { drag.b = g; const d = Math.hypot(toward(drag.a.x, g.x), toward(drag.a.z, g.z)), q = Math.min(1, LINE[armed] / Math.max(d, 1e-6)); view.line.set(drag.a.x, drag.a.z, drag.a.x + toward(drag.a.x, g.x) * q, drag.a.z + toward(drag.a.z, g.z) * q); } return; }
    if (moved < 5) return; if (e.buttons & 2 || e.shiftKey) rig.pan(dx * k, dy * k); else rig.orbit(dx * k * 2.4, dy * k * 1.9);
  });
  const end = (e) => {
    const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (fingers.size) { pinch = 0; return; } rig.release(); if (!f || e.type === 'pointercancel') { drag = null; view.line.off(); return; }
    if (drag) { const a = drag.a, g = at(e) ?? drag.b, s = S(); let b = g; view.line.off(); drag = null; if (Math.hypot(toward(a.x, b.x), toward(a.z, b.z)) < 1.5 && armed !== 'qanat') { const w = armed === 'wind' ? [s.cos, s.sin] : [-s.sin, s.cos]; const l = armed === 'wall' || armed === 'clear' ? 5 : 7; if (armed !== 'wind') return use({ x: a.x - w[0] * l, z: a.z - w[1] * l }, { x: a.x + w[0] * l, z: a.z + w[1] * l }); b = { x: a.x + w[0] * 9, z: a.z + w[1] * 9 }; } return use(a, b); }
    if (moved > 7 || performance.now() - downAt > 600 || e.button) return;
    if (!title.gone) return dismiss();
    if (armed) { const g = at(e); if (g) use(g, g); return; }
    const q = under(e.clientX, e.clientY, e.pointerType !== 'mouse'); if (q && sel && q.kind === 'sand' && sel.kind !== 'sand') return select(null); select(q);
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('dblclick', (e) => { if (armed) return; const g = at(e); if (g) { select(null); rig.fly({ x: g.x, z: g.z, dist: Math.max(5, view.eye.dist * 0.45), tilt: Math.min(view.eye.tilt, 0.5) }, 1.8); } });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); wake(); if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX) * 0.6) rig.zoom(Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX / innerWidth, e.clientY / innerHeight); else rig.orbit(e.deltaX * -0.0012, 0); }, { passive: false });
  const REACH = { dig: 16, fair: 20, rain: 14, nomads: 4, inn: 2, well: 3, cairn: 1.2 };
  function use(a, b) {
    const id = armed, ok = h.act(id, { x: a.x / N, y: a.z / N, x2: b.x / N, y2: b.z / N }), now = h.sim.actions().find((q) => q.id === id);
    if (!ok) return tell(!now.ready ? (S().silver < now.cost ? `That costs ${num(now.cost)} silver.` : 'Enough of those for now.') : NO[id] ?? NO.any, 1e9);
    view.mark.ping((a.x + a.x + toward(a.x, b.x)) / 2, (a.z + a.z + toward(a.z, b.z)) / 2, LINE[id] ? 4 : REACH[id] ?? 2); drawPurse();
    if (!h.sim.actions().find((q) => q.id === id)?.ready || !['tamarisk', 'cairn', 'wall', 'clear'].includes(id)) { arm(id); tell(DONE[id], 5); } else { drawTools(); tell(DONE[id], 1e9); }
  }
  const DONE = { clear: 'They will carry it a hundred paces off.', cairn: 'Caravans will bend towards it.', tamarisk: 'It will take a few years to root.', well: 'Four years of digging. Then someone will come.', dig: 'They set out in the morning.', wall: 'The next dune will meet it.', nomads: 'Smoke, and goats.', inn: 'The gate is open.', qanat: 'The water starts walking.', fair: 'Word goes out along the roads.', rain: 'Somewhere else goes without.', wind: 'The wind turns its head.' };

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), step = 0.045; wake();
    if (k === ' ') { e.preventDefault(); setPace(0); } else if ('123'.includes(k) && k) setPace(+k); else if (k === 'h') root.classList.toggle('gone'); else if (k === 'w') water(!waterOn); else if (k === 'm') hush(); else if (k === 'a') open(book === 'annals' ? null : 'annals'); else if (k === 'c') open(book === 'cabinet' ? null : 'cabinet'); else if (k === 'r') open(book === 'reckoning' ? null : 'reckoning');
    else if (k === 'v') { rig.wandering = !rig.wandering; tell(rig.wandering ? 'Left alone, the eye wanders.' : 'The eye stays where you put it.'); if (rig.wandering) rig.leave(); } else if (k === 'escape') { if (armed) arm(armed); else if (sel) select(null); else open(null); }
    else if (k.startsWith('arrow')) { e.preventDefault(); rig.pan(k === 'arrowleft' ? step : k === 'arrowright' ? -step : 0, k === 'arrowup' ? step : k === 'arrowdown' ? -step : 0); } else if (k === '+' || k === '=') rig.zoom(0.8); else if (k === '-') rig.zoom(1.25);
  });
  root.addEventListener('pointermove', () => wake()); canvas.addEventListener('pointermove', () => { still = 0; });
  function wake() { still = 0; if (rig.quiet > 0.2 && !rig.showing) rig.stir(); }
      function dismiss() { if (title.gone) return; title.gone = true; title.style.opacity = 0; root.classList.remove('titled'); setTimeout(() => title.remove(), 1700); }

  // ——— names over the towns
  const names = new Map(); let papers = []; // where the papers lie: no names there
  const measure = () => { papers = [[0, 0, purse.offsetWidth + 24, purse.offsetHeight + 24], [innerWidth - corner.offsetWidth - 30, 0, innerWidth, corner.offsetHeight + 24]]; };
  function drawLabels() {
    const s = S(), far = view.eye.dist, want = new Set(), W = innerWidth, H = innerHeight, show = far > 15 || armed, taken = [...papers];
    const one = (key, x, y, z, text, lost, kind, id) => { const p = rig.project(x, y, z); if (!p.seen || !show) return; let e = names.get(key); const X = p.x * W, Y = p.y * H - 14, hw = (e?.w ?? 110) / 2 - 4; if (taken.some((q) => X + hw > q[0] && X - hw < q[2] && Y + 9 > q[1] && Y - 9 < q[3])) return; taken.push([X - hw, Y - 9, X + hw, Y + 9]); want.add(key); if (!e) { e = el('button', { className: 'label' + (lost ? ' lost' : '') }); e.onclick = () => { if (armed) { const o = locate(S(), { kind, id }); if (o) use({ x: o.x, z: o.y }, { x: o.x, z: o.y }); } else select({ kind, id }); }; labels.append(e); names.set(key, e); e.style.opacity = 0; } put(e, text); e.w ??= e.offsetWidth; e.style.transform = `translate(${(p.x * W - e.w / 2).toFixed(1)}px,${(p.y * H - 30).toFixed(1)}px)`; e.style.opacity = Math.round(clamp(1.25 - p.d / Math.max(150, far * 1.7), 0, 1) * (lost ? 15 : 20)) / 20; };
    const c = view.cam.position, dist = (t) => Math.hypot(toward(c.x, t.x), toward(c.z, t.y)); for (const t of s.towns.slice().sort((a, b) => dist(a) - dist(b))) one('t' + t.id, t.x + 0.5, t.floor + 2.4, t.y + 0.5, t.name + (s.ask?.town === t.id ? '<small class="asks">asks for help</small>' : t.ill > 0 ? '<small>fever</small>' : t.fair > s.t ? '<small>fair</small>' : ''), false, 'town', t.id);
    if (far > 45 || armed === 'dig') for (const r of s.ruins) if (r.kind === 'town' && r.relics.length) one('r' + r.id, r.x + 0.5, view.land.height(r.x, r.y) + 0.6, r.y + 0.5, `${r.name} †`, true, 'ruin', r.id);
    for (const [k, e] of names) if (!want.has(k)) { e.style.opacity = 0; e.idle = (e.idle ?? 0) + 1; if (e.idle > 40) { e.remove(); names.delete(k); } } else e.idle = 0;
  }
  function coins() { const c = S().lastToll; if (!c || c.t === coinT) return; coinT = c.t; const p = rig.project(c.x + 0.5, view.land.height(c.x, c.y) + 1.6, c.y + 0.5); if (!p.seen || view.eye.dist > 170 || h.speed > 6 || c.v < 0.5) return; const e = el('div', { className: 'coin', textContent: `+${c.v < 10 ? c.v.toFixed(1) : Math.round(c.v)}` }); e.style.transform = `translate(${(p.x * innerWidth - 10).toFixed(0)}px,${(p.y * innerHeight).toFixed(0)}px)`; labels.append(e); setTimeout(() => e.remove(), 2400); }

  // ——— coming back
  let before = null, was = false;
  function away() {
    const s = S(), y0 = before.year, y1 = yr(s.t), names0 = new Set(before.towns), names1 = new Set(s.towns.map((t) => t.name)), lost = before.towns.filter((n) => !names1.has(n)), born = [...names1].filter((n) => !names0.has(n)), got = s.found - before.found, list = (a) => (a.length > 4 ? `${a.slice(0, 4).join(', ')} and ${a.length - 4} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
    if (y1 - y0 < 12) return; const e = paper('away'); e.innerHTML = `<h2>${num(y1 - y0)} years</h2><p>${lost.length ? `${list(lost)} ${lost.length > 1 ? 'are' : 'is'} gone.` : 'No town was lost.'} ${born.length ? `${list(born)} ${born.length > 1 ? 'stand' : 'stands'} where there was sand.` : ''}</p><p>The caravans have left ${num(s.silver - before.silver)} silver.${got ? ` The wind gave back ${got === 1 ? 'one thing' : `${num(got)} things`}.` : ''}</p><button class="link">Go on</button>`; e.querySelector('button').onclick = () => { e.style.opacity = 0; setTimeout(() => e.remove(), 700); }; root.append(e); dismiss();
  }

  rig.onCut(() => { const w = canvas.width >> 1, q = canvas.height >> 1; fade.width = w; fade.height = q; fade.getContext('2d').drawImage(canvas, 0, 0, w, q); fade.style.transition = 'none'; fade.style.opacity = 1; requestAnimationFrame(() => { fade.style.transition = 'opacity 2.6s ease-in-out'; fade.style.opacity = 0; }); });
  drawPace(); let slow = 0, begun = false, tips = 0, age = 0;

  return {
    events(ev) { chronicle(ev); view.heard(ev); if (ev.some((e) => e.type === 'charter')) { drawTools(); drawPurse(); } },
    frame(dt) {
      if (h.catchup) { const c = h.catchup, s = S(); before ??= { year: yr(s.t), towns: s.towns.map((t) => t.name), silver: s.silver, found: s.found, real: c.limit !== Infinity }; was = true; wait.style.opacity = 1; wait.textContent = `The sand moves on. ${yr(s.t)}`; return false; }
      if (was) { was = false; if (before.real) away(); before = null; }
      if (!begun) { begun = true; measure(); wait.style.opacity = 0; setTimeout(() => wait.remove(), 900); if (S().charters.length === 0 && S().score < 30 && !new URLSearchParams(location.search).has('x')) { title.style.opacity = 1; root.classList.add('titled'); } else dismiss(); }
      if (S().world !== world) { if (first && S().world === 'home') { world = 'home'; first = false; } else arrived(); }
      age += dt; still += dt; if (age > 9) dismiss();
      const s = S(), idle = still > 24 && !armed && !sel && !book; view.busy = !!(armed || sel || book); root.classList.toggle('rest', idle); if (idle && caption.last !== (rig.showing?.say ?? '')) put(caption, rig.showing?.say ?? '');
      view.water = waterOn || armed === 'well' || armed === 'qanat' ? 1 : 0;
      if (say > 0 && (say -= dt) <= 0) hint.classList.remove('on');
      if (say <= 0 && s.charters.length === 0 && !armed) { if (tips === 0 && age > 11) { tips = 1; tell(`Drag to look round, ${phone() ? 'pinch' : 'scroll'} to travel. Tap anything to ask about it.`, 8); } else if (tips === 1 && deed.classList.contains('ready')) { tips = 2; tell('Enough silver for the first charter. Press the seal.', 14); } }
      slow += dt; if (slow > 0.25) {
        slow = 0; past.note(); if (!income.length || s.t - income.at(-1).t >= YEAR || s.t < income.at(-1).t) { if (income.length && s.t < income.at(-1).t) income.length = 0; income.push({ t: s.t, v: s.score }); if (income.length > 14) income.shift(); trail.push(Math.atan2(s.sin, s.cos)); if (trail.length > 16) trail.shift(); }
        if (s.t - mem > 90) { mem = s.t; memory.push({ ...s.vitals }); if (memory.length > 160) memory.shift(); if (book === 'reckoning') drawBook(); }
        measure(); drawPurse(); letter.draw(); drawTools(); drawRose(); drawPace(); if (sel) writeTag(); const now = performance.now(); for (const b of lines) b.style.opacity = now - b.at > 26000 ? 0 : 1;
      }
      sound.frame(dt); if (sel) placeTag(dt); if (!idle) drawLabels(); coins(); return true;
    },
  };
}
