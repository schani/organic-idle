// Map furniture and the pen. Reads h.sim; changes it only through h.act.
import { UNLOCKS, artPoints } from './sim.js';
import { cssInk } from './view.js';
import { atlas as glyphs, G, CELL as GC, COLS } from './glyphs.js';
import { MX, MY, makeValley } from './valley.js';
import { GROUNDS, PLACES, TRUNKS } from './grounds.js';
import { PALETTES } from './palettes.js';
import { W } from './river.js';

const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const put = (e, text) => { if (e.textContent !== text) e.textContent = text; };
const part = (x) => `${Math.round(x * 250) / 2.5}%`; // a third of a pixel is as fine as a gauge can show
const num = (n) => Math.floor(n).toLocaleString('en-US');
const roman = (n) => { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const SPEEDS = [0, 1, 4, 16];
// what a sheet's river leaves behind, counted
const tally = (s) => (s.kind === 'valley' ? [s.count.cutoffs, ['loop cut off', 'loops cut off']] : [s.count.dried, s.kind === 'forks' ? ['thread choked', 'threads choked'] : ['pass silted', 'passes silted']]);
const DRAG = ['willow', 'levee', 'cut', 'divert'];

let { ink: INK, blue: BLUE, red: RED } = PALETTES.valley;

export function makeUI(root, canvas, view, h, sound) {
  let edition = 0, tool = null, shown = true, last = 1, legendKey = '', noteAt = null, noteDue = 0, hint = '', hintUntil = 0, remark = 0, floats = [], necks = [], neckDue = 0, wantKey = '', plateCount = -1;
  const act = (id, a) => h.act(id, a);

  // ---- furniture ----
  const cart = el('section', 'box cartouche', `
    <div class="over"></div><h1></h1><div class="sub"></div>
    <div class="year"></div>
    <div class="scale" role="group" aria-label="Speed"><span class="cap">Scale of years</span><div class="bar"></div><span class="unit">years to the second</span></div>`);
  const bar = cart.querySelector('.bar');
  SPEEDS.forEach((s, i) => { const b = el('button', 'seg', `<i></i><b>${s}</b>`); b.title = i ? `${s} years a second (${i})` : 'Pause (Space)'; b.onclick = () => speed(s); bar.append(b); });
  const slip = el('section', 'box slip', `<div class="over">Wanted for the atlas</div><p></p><div class="meter"><i></i></div><div class="pay"><span></span><b></b></div><button class="decline">another subject</button>`);
  const stamp = el('button', 'stamp', `<svg viewBox="-50 -50 100 100"><defs><path id="oxarc" d="M-34,0 A34,34 0 1 1 34,0"/><path id="oxarc2" d="M-39.5,0 A39.5,39.5 0 0 0 39.5,0"/></defs>
    <circle r="47" /><circle r="44" class="thin"/><circle r="27" class="thin"/><text class="ring"><textPath href="#oxarc" startOffset="50%">ENGRAVE THE</textPath></text><text class="ring"><textPath href="#oxarc2" startOffset="50%">PLATE</textPath></text><text class="no" y="7"></text></svg>`);
  stamp.setAttribute('aria-label', 'Engrave the plate');
  const legend = el('section', 'box legend', `<header><h2>Legend</h2><div class="ink"><b></b><span></span></div></header><div class="tools"></div><div class="balance"></div>`);
  const foot = el('footer', 'foot', `<div class="remark" aria-live="polite"></div><nav><button data-a="atlas">Atlas</button><button data-a="print">Pull a proof</button><button data-a="hide">Hide (H)</button></nav>`);
  const note = el('aside', 'note'); note.hidden = true;
  const sheet = el('section', 'atlas'); sheet.hidden = true;
  const trunk = el('section', 'box trunk'); trunk.hidden = true;
  const margins = [-1, 1].map((d) => { const b = el('button', `adjoin ${d < 0 ? 'up' : 'down'}`); b.hidden = true; b.onclick = () => pack(PLACES[PLACES.indexOf(h.sim.here) + d]); return b; });
  root.append(cart, slip, stamp, legend, foot, ...margins, note, trunk, sheet);

  // Each pointer lies between two forces: [name, one side, the other, weights]
  const flow = (p, q) => (s) => [s.flow[p], s.flow[q]];
  const BEAMS = {
    valley: [['bends', 'Bends grow', 'bends are cut', flow('bend', 'cut')], ['bed', 'The river keeps its bed', 'it may leave it', (s, sim) => { const p = clamp(sim.perch() / 0.42, 0, 1); return [1 - p, p]; }]],
    forks: [['threads', 'Threads split', 'threads choke', flow('built', 'sunk')], ['ice', 'The ice comes down', 'it draws back', (s) => { const p = clamp(0.5 + 0.4 * s.climate, 0, 1); return [1 - p, p]; }]],
    mouths: [['land', 'Land is built', 'the sea takes it', flow('built', 'sunk')]],
    all: [['wood', 'Wood grows', 'axe and fire take it', flow('root', 'axe')], ['silt', 'Floods lay silt', 'harvests wear it out', flow('silt', 'worn')], ['souls', 'Souls are gained', 'souls are lost', flow('born', 'lost')]],
  };
  let beams = [];
  function hang(place) {
    const box = legend.querySelector('.balance'); box.innerHTML = '';
    beams = [...BEAMS[place], ...BEAMS.all].map(([name, a, b, f]) => {
      const e = el('button', 'beam', `<i><u></u></i><span>${name}</span>`), beam = { u: e.querySelector('u'), f, x: 0.5 };
      e.onclick = () => { const k = beam.x; say(`${a}; ${b}. ${k < 0.42 ? 'The first is ahead' : k > 0.58 ? 'The second is ahead' : 'They are even'}, over three centuries.`, 7); };
      e.title = `${a}; ${b}`; box.append(e); return beam;
    });
  }

  const symbols = glyphs();
  function icon(id) {
    const c = el('canvas'), d = 2, w = 34, hh = 20; c.width = w * d; c.height = hh * d;
    const g = c.getContext('2d'); g.scale(d, d); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = INK;
    const sym = (i, x, y, s, ink = INK) => { const t = document.createElement('canvas'); t.width = t.height = GC; const q = t.getContext('2d'); q.drawImage(symbols, (i % COLS) * GC, Math.floor(i / COLS) * GC, GC, GC, 0, 0, GC, GC); q.globalCompositeOperation = 'source-in'; q.fillStyle = ink; q.fillRect(0, 0, GC, GC); g.drawImage(t, x - s / 2, y - s / 2, s, s); };
    const curve = (w_, col, ...p) => { g.lineWidth = w_; g.strokeStyle = col; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(...p.slice(2)); g.stroke(); };
    ({
      willow: () => { sym(G.willow, 8, 9, 17); sym(G.willow + 1, 18, 10, 17); sym(G.willow, 27, 9, 17); },
      cut: () => { const p = () => { g.beginPath(); g.moveTo(2, 17.5); g.quadraticCurveTo(12.5, 18, 12.2, 12.5); g.arc(17, 7, 6, 2.2, 0.94); g.quadraticCurveTo(21.5, 18, 32, 17.5); }; p(); g.lineWidth = 4.2; g.stroke(); p(); g.lineWidth = 2.6; g.strokeStyle = '#f3ead4'; g.stroke(); g.setLineDash([2.2, 1.6]); g.strokeStyle = RED; g.lineWidth = 1.7; g.beginPath(); g.moveTo(9, 15.4); g.lineTo(25.5, 15.4); g.stroke(); },
      ferry: () => { for (const [x, y] of [[8, 6], [13, 5], [18, 7], [9, 12], [15, 13], [21, 12], [25, 6]]) g.fillRect(x, y, 3.4, 3.4); },
      party: () => sym(G.tent, 17, 10, 21, RED),
      levee: () => { g.lineWidth = 1.7; g.beginPath(); g.moveTo(2, 10); g.quadraticCurveTo(17, 6, 32, 10); g.stroke(); g.lineWidth = 0.8; for (let i = 0; i < 9; i++) { const x = 3 + i * 3.5, y = 10 - 2 * Math.sin((x / 34) * Math.PI); g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y + 5); g.stroke(); } },
      packets: () => sym(G.boat, 17, 11, 26),
      grove: () => { sym(G.tree, 17, 9, 15); g.fillStyle = RED; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.beginPath(); g.arc(17 + Math.cos(a) * 14, 10 + Math.sin(a) * 8.6, 0.8, 0, 7); g.fill(); } },
      beaver: () => sym(G.lodge, 17, 9, 24),
      bridge: () => { g.fillStyle = '#c9dcd9'; g.fillRect(12, 0, 10, 20); sym(G.bridge, 17, 10, 24); },
      sluice: () => { g.strokeStyle = BLUE; g.lineWidth = 1; for (const y of [5, 10, 15]) { g.beginPath(); g.moveTo(2, y); g.lineTo(13, y); g.moveTo(21, y); g.lineTo(32, y); g.stroke(); } g.fillRect(14, 2, 1.8, 16); g.fillRect(18.4, 2, 1.8, 16); },
      sheets: () => { for (const [i, x] of [2, 12.5, 23].entries()) { g.lineWidth = 1; g.strokeRect(x, 4, 9, 12); g.strokeStyle = i === 1 ? INK : BLUE; g.beginPath(); g.moveTo(x, 10); g.bezierCurveTo(x + 3, 5, x + 6, 15, x + 9, 10); g.stroke(); g.strokeStyle = INK; } },
      divert: () => { const p = [2, 15, 12, -8, 20, 30, 32, 4]; curve(6, INK, ...p); curve(4.2, '#f8f3e4', ...p); },
    })[id]?.();
    return c;
  }

  // ---- layout ----
  const phone = () => innerWidth < 720 && innerHeight > innerWidth;
  legend.querySelector('header').onclick = () => { legend.classList.toggle('folded'); setTimeout(clear, 0); };
  function place() {
    const w = innerWidth, hh = innerHeight, p = phone(), d = Math.min(2, devicePixelRatio || 1);
    document.body.classList.toggle('phone', p);
    document.body.classList.toggle('small', !p && (w < 1100 || hh < 700));
    if (p) {
      const top = shown ? 52 : 12, room = shown ? 208 : 12, fw = w - 20, fh = Math.min(fw * 1.62, hh - top - room);
      view.layout(w, hh, d, [10, top, fw, fh], true);
      root.style.setProperty('--below', `${top + fh + 8}px`);
      view.labels.compass = null;
    } else {
      view.layout(w, hh, d, [24, 24, w - 48, hh - 60], false);
      view.labels.compass = !shown ? null : [24 + 14 + cart.offsetWidth + 58, 24 + 62, 36];
    }
    clear();
  }
  // The press leaves bare paper under the boxes.
  function clear() {
    const boxes = shown && !phone() ? [cart, slip, legend, trunk].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return [r.left - 3, r.top - 3, r.width + 6, r.height + 6]; }) : [];
    view.blanks = boxes;
    const c = view.labels.compass;
    view.labels.busy(c ? [...boxes, [c[0] - c[2], c[1] - c[2] * 1.5, c[2] * 2, c[2] * 2.5]] : boxes);
  }

  const speed = (s) => { if (s) last = s; h.setSpeed(s); sound.tick(); };
  function toggleUI() { shown = !shown; document.body.classList.toggle('bare', !shown); pick(null); note.hidden = true; place(); }
  function pick(id) {
    tool = tool === id ? null : id; if (tool) trunk.hidden = true;
    if (tool) { note.hidden = true; noteAt = null; view.glow = -1; view.touch(); }
    legend.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.id === tool));
    canvas.style.cursor = tool ? 'crosshair' : 'default';
    view.labels.ghost = tool ? ghost : null; view.labels.wake();
    trail = null; hover = null;
  }

  const what = (u) => h.sim.ground.what[u.id] ?? u.what;
  function redrawLegend(sim) {
    const s = sim.s, acts = Object.fromEntries(sim.actions().map((a) => [a.id, a]));
    const next = UNLOCKS.find((u) => !s.owned.includes(u.id));
    const key = sim.edition + s.owned.join();
    const box = legend.querySelector('.tools');
    if (key !== legendKey) {
      legendKey = key; box.innerHTML = '';
      for (const u of UNLOCKS) {
        const own = s.owned.includes(u.id);
        if (own ? !acts[u.id] : u !== next) continue;
        const b = el('button', `tool ${own ? '' : 'next'}`, `<span class="sym"></span><span class="lab">${u.label}</span><span class="cost"></span>${own ? '' : '<i class="fill"></i>'}`);
        b.dataset.id = u.id; b.title = what(u);
        b.querySelector('.sym').append(icon(u.id));
        if (own) b.onclick = () => { sound.tick(); pick(u.id); };
        else b.onclick = () => { if (act(`unlock:${u.id}`)) { sound.stamp(0.5); say(`${u.label}. ${what(u)}`, 9); if (sim.price[u.id]) setTimeout(() => tool !== u.id && pick(u.id), 30); } else say(`${u.label}: ${what(u)} ${num(u.cost - s.ink)} more ink.`, 5); };
        box.append(b);
      }
      legend.querySelector('.balance').hidden = !s.plateNo;
      setTimeout(clear, 0);
    }
    for (const b of box.children) {
      const id = b.dataset.id, a = acts[id];
      if (b.classList.contains('next')) { const u = next; put(b.querySelector('.cost'), num(u.cost)); b.querySelector('.fill').style.transform = `scaleX(${part(clamp(s.ink / u.cost, 0, 1))})`; b.classList.toggle('ready', s.ink >= u.cost); } else if (a) { put(b.querySelector('.cost'), num(a.cost)); b.classList.toggle('dear', !a.ready); }
    }
  }

  const say = (text, secs = 6) => { hint = text; hintUntil = performance.now() + secs * 1000; };

  // ---- the pen ----
  let trail = null, hover = null, stroke = null, side = 0;
  const pointers = new Map();
  const world = (e) => view.toWorld(e.clientX, e.clientY);
  const unit = ([x, y], [x2, y2] = []) => (x2 === undefined ? { x: x / MX, y: y / MY } : { x: x / MX, y: y / MY, x2: x2 / MX, y2: y2 / MY });

  // Willows and levees keep to the bank nearest the pen.
  function toBank(p) {
    const n = h.sim.near(...p), off = (tool === 'willow' ? 10.5 : 14.5) + n.w / 2;
    if (n.d > (h.sim.river ? 52 : 26)) return p;
    const cross = -n.ty * (p[0] - n.x) + n.tx * (p[1] - n.y);
    if (Math.abs(cross) > 5 || !side) side = cross >= 0 ? 1 : -1;
    return [n.x - n.ty * side * off, n.y + n.tx * side * off];
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    sound.wake();
    if (pointers.size > 1) { trail = null; stroke = { pinch: true }; return; }
    const p = world(e);
    stroke = { x: e.clientX, y: e.clientY, moved: false, p, spent: h.sim.s.ink };
    side = 0;
    if (DRAG.includes(tool)) trail = tool === 'willow' || tool === 'levee' ? [toBank(p)] : [p];
    hover = p;
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId);
    hover = world(e);
    if (!was) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], o = [...pointers.entries()].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(was[0] - o[0], was[1] - o[1]), d1 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      view.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d1 / Math.max(20, d0)); view.pan((e.clientX - was[0]) / 2, (e.clientY - was[1]) / 2);
      return;
    }
    if (!stroke || stroke.pinch) return;
    if (Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) > 6) stroke.moved = true;
    if (!stroke.moved) return;
    if (tool === 'willow' || tool === 'levee') {
      const p = toBank(hover), q = trail.at(-1), d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d > 90) trail = [p];
      else if (d > 11) { if (act(tool, unit(q, p))) sound.scratch(); else if (h.sim.s.ink < h.sim.price[tool]()) say('Out of ink.', 3); trail.push(p); }
    } else if (tool === 'divert') { const q = trail.at(-1); if (Math.hypot(hover[0] - q[0], hover[1] - q[1]) > 12) { trail.push(hover); sound.scratch(); } } else if (tool === 'cut') { if (trail.length < 2) trail.push(hover); trail[1] = hover; } else if (view.zoom > 1.01) { view.pan(e.clientX - was[0], e.clientY - was[1]); note.hidden = true; }
  });
  const up = (e) => {
    const had = pointers.delete(e.pointerId);
    if (!had || !stroke) return;
    if (stroke.pinch) { if (!pointers.size) stroke = null; return; }
    const st = stroke; stroke = null;
    if (e.type === 'pointercancel') { trail = null; return; }
    const p = world(e), t = trail; trail = null;
    if (st.moved && (tool === 'willow' || tool === 'levee')) { const c = st.spent - h.sim.s.ink; if (c > 0) float(p, `−${num(Math.max(1, c))}`, RED); return; }
    if (st.moved && tool === 'cut') return dig(t[0], t[1] ?? p);
    if (st.moved && tool === 'divert') {
      const pts = thin(t), plan = h.sim.planLine(pts.map(([x, y]) => [x / MX, y / MY]));
      if (!plan.ok) return say(plan.why || (h.sim.river ? 'Draw from the river to the river.' : 'Begin on the water.'));
      if (act('divert', { pts: pts.map(([x, y]) => [x / MX, y / MY]) })) { sound.splash(1); float(p, `−${num(plan.cost)}`, RED); pick(null); } else say(`That line wants ${num(plan.cost)} ink.`);
      return;
    }
    if (st.moved) return;
    tap(p, e);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (!stroke) hover = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); note.hidden = true; }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { if (!tool) view.zoom > 1.2 ? view.home() : view.zoomAt(e.clientX, e.clientY, 2.4); });
  const thin = (t) => { const s = Math.max(1, Math.ceil(t.length / 60)), o = t.filter((_, i) => i % s === 0); if (o.at(-1) !== t.at(-1)) o.push(t.at(-1)); return o; };

  function dig(a, b) {
    const plan = h.sim.planCut(...a, ...b);
    if (!plan.ok) return say(plan.why);
    if (act('cut', unit(a, b))) { sound.splash(0.7); float([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], `−${num(plan.cost)}`, RED); neckDue = 0; } else say(`That cut wants ${num(plan.cost)} ink.`);
  }

  const REFUSE = { ferry: 'Not here: too near the water, too near another town, or too far from the river.', grove: 'It wants standing timber, clear of other parish woods.', beaver: 'Tap a lake that still holds water.', bridge: 'Tap the river, away from other bridges.', sluice: 'Tap a lake that is silting up.' };
  function tap(p, e) {
    const sim = h.sim, near = sim.unknown().some((q) => { const pts = q.p ?? [q.x, q.y]; for (let k = 0; k < pts.length; k += 2) if (Math.hypot(pts[k] - p[0], pts[k + 1] - p[1]) < 18 / view.k + 8) return true; return false; });
    if (tool === 'cut') { const n = necks.find((q) => { const [x, y] = view.toScreen(q.x, q.y); return Math.hypot(x - e.clientX, y - e.clientY) < 24; }); return n ? dig(n.a, n.b) : say(sim.river ? 'Drag across a neck, from river to river, or tap a red mark.' : what(UNLOCKS.find((u) => u.id === 'cut'))); }
    if (tool && !DRAG.includes(tool)) {
      const ink = sim.s.ink;
      if (act(tool, unit(p))) { sound.stamp(0.4); float(p, `−${num(Math.max(1, ink - h.sim.s.ink))}`, RED); if (tool !== 'ferry') pick(null); } else say(ink < sim.price[tool]() ? `That wants ${num(sim.price[tool]())} ink.` : REFUSE[tool]);
      return;
    }
    if (tool) return say('Drag.');
    const blank = new Set(sim.unknown());
    if (near) { const ink = sim.s.ink; if (act('name', unit(p))) { sound.scratch(1); float(p, `+${num(Math.max(1, sim.s.ink - ink))}`, BLUE); } }
    show(sim.inspect(p[0] / MX, p[1] / MY, [...blank].find((q) => q.known)?.id));
  }

  function show(i) {
    view.glow = i?.k ?? -1; view.touch();
    if (!i) { note.hidden = true; return; }
    noteAt = i; view.labels.wake();
    note.innerHTML = `<h4>${i.name}</h4>${i.lines.map((l) => `<p>${l}</p>`).join('')}`;
    note.hidden = false; noteDue = performance.now() + 9000;
    pin();
  }
  function pin() {
    const [x, y] = view.toScreen(noteAt.x, noteAt.y), w = note.offsetWidth, hh = note.offsetHeight, [fx, fy, fw, fh] = view.frame;
    if (phone()) { note.style.transform = `translate(${clamp(x - w / 2, fx + 8, fx + fw - w - 8)}px,${y + 20 + hh < fy + fh ? y + 20 : y - 20 - hh}px)`; return; }
    const left = x + 26 + w < fx + fw ? x + 26 : x - 26 - w, top = clamp(y - hh / 2, fy + 8, fy + fh - hh - 8);
    note.style.transform = `translate(${clamp(left, 8, innerWidth - w - 8)}px,${top}px)`;
  }
  function float(p, text, ink) { floats.push({ x: p[0], y: p[1], text, ink, t: performance.now() }); view.labels.wake(); }

  // ---- what the pen would do ----
  const findNecks = (sim) => { const out = []; for (const n of seekNecks(sim)) if (n) out.push(n); return out; };
  function* seekNecks(sim) { // a few nodes of the river at a time
    const { river } = sim, out = [];
    if (!river) return;
    for (let i = 12; i < river.n - 12; i += 9) {
      yield;
      const b = sim.bend(i, 110);
      if (!b || b.q < 3 || b.d > 11 * W) continue;
      const x = (river.x[b.a] + river.x[b.b]) / 2, y = (river.y[b.a] + river.y[b.b]) / 2;
      if (x < 20 || x > MX - 20 || out.some((o) => Math.hypot(o.x - x, o.y - y) < 42)) continue;
      const pl = sim.planCut(river.x[b.a], river.y[b.a], river.x[b.b], river.y[b.b]);
      if (!pl.ok) continue;
      out.push({ x, y, a: [river.x[b.a], river.y[b.a]], b: [river.x[b.b], river.y[b.b]], cost: pl.cost, years: b.closing > 0.02 ? (b.d - W) / b.closing : Infinity });
      yield out.at(-1);
    }
  }
  function course(g, a, b, w, ink) {
    const { river } = h.sim;
    g.beginPath();
    for (let i = a; i <= b; i++) { const [x, y] = view.toScreen(river.x[i], river.y[i]); i === a ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.lineWidth = w; g.strokeStyle = ink; g.lineJoin = 'round'; g.stroke();
  }
  function tag(g, x, y, lines, ink = INK) {
    g.font = '11px "Ox Gothic"'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 12, hh = lines.length * 14 + 6, [fx, fy, fw] = view.frame;
    x = Math.min(x, fx + fw - w - 6); y = Math.max(y, fy + 6);
    g.fillStyle = '#f5eedbee'; g.fillRect(x, y, w, hh); g.strokeStyle = ink; g.lineWidth = 0.7; g.strokeRect(x, y, w, hh);
    g.fillStyle = ink; lines.forEach((l, i) => g.fillText(l, x + 6, y + 10 + i * 14));
  }
  function ghost(g, now) {
    const sim = h.sim, s = sim.s, k = view.k, at = hover && view.toScreen(...hover);
    if (tool === 'cut') {
      if (now > neckDue) { neckDue = now + 0.5; necks = findNecks(sim); }
      for (const n of necks) {
        const a = view.toScreen(...n.a), b = view.toScreen(...n.b), [x, y] = view.toScreen(n.x, n.y), soon = n.years < 200;
        g.strokeStyle = RED; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.lineDashOffset = -now * 6; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#f5eedb'; g.beginPath(); g.arc(x, y, 8.5 + (soon ? Math.sin(now * 4) : 0), 0, 7); g.fill(); g.stroke();
        g.fillStyle = RED; g.font = '10px "Ox Gothic"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num(n.cost), x, y + 0.5);
      }
      if (trail?.length > 1) {
        const p = sim.planCut(...trail[0], ...trail[1]), a = view.toScreen(...trail[0]), b = view.toScreen(...trail[1]);
        if (p.i !== undefined) course(g, p.i, p.j, W * k * 0.7, p.ok ? 'rgba(138,74,48,.42)' : 'rgba(60,50,45,.2)');
        g.strokeStyle = p.ok ? RED : INK; g.lineWidth = 2.4; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(...(p.ok ? view.toScreen(p.ax, p.ay) : a)); g.lineTo(...(p.ok ? view.toScreen(p.bx, p.by) : b)); g.stroke(); g.setLineDash([]);
        tag(g, b[0] + 16, b[1] - 30, p.ok ? [`${num(p.cost)} ink`, p.saved ? `${(p.saved / 30).toFixed(0)} miles of river left behind` : 'the water finds its own way from here'] : [p.why], p.ok ? RED : INK);
      }
    } else if (tool === 'willow' || tool === 'levee') {
      if (hover) {
        const q = view.toScreen(...toBank(hover)); g.strokeStyle = RED; g.lineWidth = 1.2; g.beginPath(); g.arc(...q, 7, 0, 7); g.stroke(); g.beginPath(); g.moveTo(q[0] - 11, q[1]); g.lineTo(q[0] + 11, q[1]); g.moveTo(q[0], q[1] - 11); g.lineTo(q[0], q[1] + 11); g.stroke();
      }
    } else if (tool === 'divert') {
      if (trail?.length > 1) {
        const path = () => { g.beginPath(); trail.forEach((p, i) => { const q = view.toScreen(...p); i ? g.lineTo(...q) : g.moveTo(...q); }); };
        g.lineJoin = g.lineCap = 'round'; path(); g.strokeStyle = INK; g.lineWidth = W * k + 2; g.stroke(); path(); g.strokeStyle = '#f5f1e4'; g.lineWidth = W * k - 1; g.stroke();
        const p = sim.planLine(thin(trail).map(([x, y]) => [x / MX, y / MY]));
        tag(g, at[0] + 18, at[1] - 24, p.ok ? [`${num(p.cost)} ink`, 'let go, and it is so'] : [p.why || '…'], p.ok ? RED : INK);
      }
    } else if (at) {
      g.strokeStyle = RED; g.lineWidth = 1.3;
      if (tool === 'ferry') { const v = sim.siteScore(...hover); g.beginPath(); g.arc(...at, 11, 0, 7); g.stroke(); tag(g, at[0] + 18, at[1] - 12, [v === -1 ? 'no ground for a town' : v > 0.38 ? 'black soil, good landing' : v > 0.2 ? 'fair ground' : 'thin ground'], v === -1 ? INK : RED); }
      if (tool === 'grove') { g.setLineDash([1, 5]); g.lineCap = 'round'; g.lineWidth = 2.5; g.beginPath(); g.arc(...at, 75 * k, 0, 7); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
      if (tool === 'bridge') { const n = sim.near(...hover); if (n.d < 34) { g.beginPath(); g.arc(...view.toScreen(n.x, n.y), 14, 0, 7); g.stroke(); } }
    }
    if (tool === 'beaver' || tool === 'sluice') for (const l of s.lakes) if (tool === 'beaver' ? !l.beaver && l.fill < 0.75 : l.fill >= 0.2) { const [x, y] = view.toScreen(l.x, l.y); g.strokeStyle = RED; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 9 + 1.5 * Math.sin(now * 4 + l.id), 0, 7); g.stroke(); }
  }

  // ---- the next sheet ----
  const grounds = {}, PLATE = { valley: ['#f1e8d1', '#e3d2ab', 'rgba(138,74,48,.55)'], forks: ['#e9e9e0', '#d2d0cb', 'rgba(96,88,106,.6)'], mouths: ['#f4efdd', '#e0d6b2', 'rgba(122,99,56,.6)'] };
  function pack(world) {
    const sim = h.sim, g = GROUNDS[world], s = sim.s;
    if (!trunk.hidden && trunk.dataset.to === world) { trunk.hidden = true; return clear(); }
    pick(null); note.hidden = true;
    let held = null;
    const been = sim.opened().includes(world), boxes = sim.trunks(), was = sim.trunkOf(world);
    trunk.dataset.to = world;
    trunk.innerHTML = `<div class="over">Sheet ${g.no}</div><h2>${g.name}</h2><p>${g.about}</p>${was ? `<p class="was">${TRUNKS[was.kind].label} went there with you.</p>` : ''}<div class="over">One thing fits in the trunk</div><div class="boxes"></div><footer><button class="stay">stay</button><button class="go"></button></footer>`;
    const go = trunk.querySelector('.go'), list = trunk.querySelector('.boxes');
    const price = () => { const f = sim.fare(world, held); go.textContent = f ? `Go there, ${num(f)} ink` : 'Go there'; go.classList.toggle('dear', s.ink < f); };
    for (const t of boxes) {
      const b = el('button', 'boxed', `<b>${t.kind === 'families' ? `Twelve families of ${t.of}` : t.label}</b><i>${t.what}</i>`);
      b.onclick = () => { held = held === t.kind ? null : t.kind; sound.tick(); [...list.children].forEach((q) => q.classList.toggle('on', q === b && !!held)); price(); };
      list.append(b);
    }
    go.onclick = () => {
      if (s.ink < sim.fare(world, held)) return say(`That wants ${num(sim.fare(world, held) - s.ink)} more ink.`, 4);
      trunk.hidden = true; clear(); say(been ? `Unrolling sheet ${g.no}…` : `Surveying sheet ${g.no}…`, 4);
      const d = PLACES.indexOf(world) - PLACES.indexOf(sim.here), turn = (k) => { document.body.classList.remove('leave-up', 'leave-down', 'come-up', 'come-down'); if (k) document.body.classList.add(`${k}-${d < 0 ? 'up' : 'down'}`); };
      turn('leave'); sound.scratch(1);
      setTimeout(() => { const ok = act('travel', { world, trunk: held }); view.home(); turn(ok ? 'come' : ''); if (ok) say(`${g.name}. ${g.first}`, 12); }, 420);
    };
    trunk.querySelector('.stay').onclick = () => { trunk.hidden = true; clear(); };
    trunk.hidden = false; price(); setTimeout(clear, 0);
  }
  // A new sheet on the table: its inks, its lettering, its neighbours.
  function lay(sim) {
    edition = sim.edition; legendKey = ''; wantKey = ' '; necks = []; closing = seeking = null; floats = [];
    const pal = PALETTES[sim.here], { ground } = sim;
    ({ ink: INK, blue: BLUE, red: RED } = pal);
    for (const [k, v] of Object.entries({ ink: INK, blue: BLUE, red: RED, paper: pal.card })) document.documentElement.style.setProperty(`--${k}`, v);
    document.body.style.background = pal.card;
    cart.querySelector('.over').textContent = ground.survey; cart.querySelector('.sub').textContent = ground.sub;
    hang(sim.here); pick(null); note.hidden = true; trunk.hidden = true;
    setTimeout(place, 0);
  }
  function neighbours(sim) {
    margins.forEach((b, i) => {
      const to = PLACES[PLACES.indexOf(sim.here) + (i ? 1 : -1)];
      b.hidden = !shown || !to || !sim.s.owned.includes('sheets');
      const text = to && `${i ? '' : phone() ? '▴ ' : '◂ '}Adjoins sheet ${GROUNDS[to].no}, ${GROUNDS[to].name}${i ? (phone() ? ' ▾' : ' ▸') : ''}`;
      if (to && b.textContent !== text) b.textContent = text;
    });
  }

  // ---- atlas ----
  function drawPlate(c, plate, w, hh) {
    const d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = hh * d; c.style.width = `${w}px`; c.style.height = `${hh}px`;
    const g = c.getContext('2d'); g.scale(d, d); const place = plate.place ?? 'valley', [ground, hill, hatch] = PLATE[place]; g.fillStyle = ground; g.fillRect(0, 0, w, hh);
    const k = w / MX, valley = grounds[place] ??= makeValley(h.sim.s.seed, place); g.lineJoin = 'round';
    const beyond = () => { // the ice, or the shore as it was before the river built on it
      const side = place === 'forks' ? (y) => 150 + valley.snout(y) : valley.coast;
      g.beginPath(); g.moveTo(place === 'forks' ? 0 : w, 0); for (let y = 0; y <= MY; y += 20) g.lineTo(side(y) * k, y * k); g.lineTo(place === 'forks' ? 0 : w, hh); g.fillStyle = place === 'forks' ? '#cfdde2' : '#dbe5da'; g.fill(); g.strokeStyle = BLUE; g.lineWidth = 0.7; g.stroke();
    };
    if (place === 'mouths') beyond();
    for (const [edge, out] of [[valley.top, -1], [valley.bottom, 1]]) {
      g.beginPath(); g.moveTo(0, out < 0 ? 0 : hh); for (let x = 0; x <= MX; x += 16) g.lineTo(x * k, edge(x) * k); g.lineTo(w, out < 0 ? 0 : hh); g.fillStyle = hill; g.fill();
      g.beginPath(); for (let x = 0; x < MX; x += 13) { const y = edge(x) + out * 6; g.moveTo(x * k, y * k); g.lineTo((x + 3) * k, (y + out * (20 + 12 * Math.sin(x))) * k); } g.strokeStyle = hatch; g.lineWidth = 0.7; g.stroke();
    }
    for (const a of plate.art) {
      const p = artPoints(a.p), n = p.length, path = () => { g.beginPath(); g.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < n - 2; i += 2) g.quadraticCurveTo(p[i] * k, p[i + 1] * k, ((p[i] + p[i + 2]) / 2) * k, ((p[i + 1] + p[i + 3]) / 2) * k); g.lineTo(p[n - 2] * k, p[n - 1] * k); };
      const lw = Math.max(a.k < 0 && a.w ? 0.7 : 2.6, (a.w ?? W) * k);
      path(); g.lineWidth = lw + 1.1; g.strokeStyle = a.k < 0 ? INK : 'rgba(42,35,33,.55)'; g.stroke(); path(); g.lineWidth = lw; g.strokeStyle = a.k < 0 ? '#fbf7ea' : cssInk(place, a.k); g.stroke();
    }
    if (place === 'forks') beyond();
    g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, hh - 1);
  }
  function openAtlas() {
    const s = h.sim.s; sheet.hidden = false; note.hidden = true; pick(null);
    sheet.innerHTML = `<header><h2>Atlas of the ${s.name} River</h2><button class="close">close</button></header><p class="sum">${s.plateNo ? `${s.plateNo} plates, ${s.fulfilled} of them to order. Each plate ordered sells until the river has moved on.` : 'No plates yet. The first is struck when a subject is met, or at the thousandth year.'}</p><div class="plates"></div>
      <h3>Gazetteer</h3><p class="sum">${num(s.count.named)} features lettered. ${num(tally(s)[0])} ${tally(s)[1][1]}. The river has taken ${num(s.count.drowned)} towns${s.count.avulsions ? `, and ${{ valley: 'changed its whole bed', forks: 'opened new threads', mouths: 'broken through to the sea' }[s.kind]} ${s.count.avulsions === 1 ? 'once' : `${num(s.count.avulsions)} times`}` : ''}.</p>
      <div class="gaz">${s.sites.slice().reverse().map((q) => `<p><b>${q.name}</b> ${num(q.pop)} souls. Years ${num(Math.max(1, q.born))} to ${num(q.t)}.</p>`).join('')}</div><footer><button class="again">Survey another river</button></footer>`;
    const grid = sheet.querySelector('.plates');
    for (const p of s.plates.slice().reverse()) {
      const f = el('figure', '', `<canvas></canvas><figcaption><span>Plate ${roman(p.no)}</span><b>${p.title}</b><i>Year ${num(p.t)}. ${num(p.souls)} souls, ${p.lakes} lakes, ${p.sin.toFixed(2)} times its valley.</i></figcaption>`);
      grid.append(f); drawPlate(f.firstChild, p, phone() ? innerWidth - 56 : 236, phone() ? (innerWidth - 56) * 0.62 : 147);
    }
    sheet.querySelector('.close').onclick = () => { sheet.hidden = true; };
    const again = sheet.querySelector('.again');
    again.onclick = () => { if (again.dataset.sure) { h.reset(); sheet.hidden = true; legendKey = ''; view.home(); } else { again.dataset.sure = 1; again.textContent = 'This river and its atlas will be gone. Survey another?'; } };
    sheet.scrollTop = 0;
  }
  async function proof() {
    say('Pulling a proof…', 2);
    const c = await view.print(), a = el('a'), s = h.sim.s;
    a.download = `${s.name.toLowerCase()}-river-${s.t}.png`; a.href = c.toDataURL('image/png'); a.click();
    say('A proof of this sheet is in your downloads.');
  }
  foot.querySelector('nav').onclick = (e) => { const a = e.target.dataset.a; if (a === 'atlas') openAtlas(); if (a === 'print') proof(); if (a === 'hide') toggleUI(); };
  slip.querySelector('.decline').onclick = () => { if (!act('decline')) say('The society will hear of another subject in a while.', 4); else sound.tick(); };
  stamp.onclick = () => {
    if (act('engrave')) { sound.stamp(1); stamp.classList.remove('hit'); void stamp.offsetWidth; stamp.classList.add('hit'); } else if (h.sim.s.want) say(`The atlas wants ${h.sim.s.want.ask}.`);
  };

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); speed(h.speed ? 0 : last); } else if (k === '1' || k === '2' || k === '3') speed(SPEEDS[+k]);
    else if (k === 'h') toggleUI(); else if (k === 'm') say(sound.mute() ? 'Muted.' : 'Sound on.', 2);
    else if (k === 'escape') { if (!sheet.hidden) sheet.hidden = true; else if (!trunk.hidden) { trunk.hidden = true; clear(); } else if (tool) pick(null); else { note.hidden = true; view.glow = -1; view.touch(); if (view.zoom > 1) view.home(); } }
  });
  addEventListener('resize', place);

  // ---- every frame, cheaply ----
  let due = 0, neckAt = 0, closing = null, seeking = null, nearest = null, waved = 0, ink = 0, flown = '', away = null;
  function frame(dt, now) {
    const sim = h.sim, s = sim.s;
    if (sim.edition !== edition) lay(sim);
    due -= dt;
    ink += (s.ink - ink) * Math.min(1, dt * 7); if (Math.abs(s.ink - ink) > 400 || Math.abs(s.ink - ink) < 0.5) ink = s.ink;
    if (h.catchup) away ??= { t: s.t, cut: tally(s)[0], lost: s.count.drowned, plates: s.plateNo };
    else if (away) {
      const n = (k, one, many) => `${k ? num(k) : 'no'} ${k === 1 ? one : many}`;
      if (s.t - away.t > 200) say(`In ${num(s.t - away.t)} years: ${n(tally(s)[0] - away.cut, ...tally(s)[1])}, ${n(s.count.drowned - away.lost, 'town', 'towns')} lost, ${n(s.plateNo - away.plates, 'plate', 'plates')}.`, 14);
      away = null;
    }
    if (flown && !s.plateNo && now - waved > 0.05) { waved = now; view.labels.wake(); } // the first flags wave, slowly
    if (floats.length) {
      floats = floats.filter((f) => performance.now() - f.t < 1500);
      if (!view.labels.ghost) view.labels.wake();
    }
    if (now > neckAt) { neckAt = now + 1; nearest = null; seeking = tool || h.catchup ? [].values() : seekNecks(sim); }
    for (let i = 0; seeking && i < 3; i++) {
      const { done, value: n } = seeking.next();
      if (done) { seeking = null; closing = nearest; view.labels.wake(); } else if (n && n.years < (nearest?.years ?? 130) && post(n)) nearest = n;
    }
    if (due > 0) return;
    due = 0.12;
    const flags = sim.unknown().map((q) => q.id).join();
    if (flags !== flown) { flown = flags; view.labels.wake(); }
    if (cart.querySelector('h1').textContent !== `The ${s.name} River`) { cart.querySelector('h1').textContent = `The ${s.name} River`; setTimeout(place, 0); }
    put(cart.querySelector('.year'), h.catchup ? `Surveying… ${Math.round((100 * h.catchup.done) / h.catchup.total)}%` : `Surveyed to the year ${num(Math.max(1, s.t))}`);
    [...bar.children].forEach((b, i) => b.classList.toggle('on', h.speed === SPEEDS[i]));
    neighbours(sim);
    if (!note.hidden && performance.now() > noteDue) { note.hidden = true; view.glow = -1; view.touch(); view.labels.wake(); }
    const y = sim.yields();
    put(legend.querySelector('.ink b'), num(ink)); put(legend.querySelector('.ink span'), `ink, ${(y.lakes + y.towns + y.course + y.plates).toFixed(1)} a year`);
    redrawLegend(sim);
    for (const b of beams) { const [p, q] = b.f(s, sim); b.x += ((p + q > 1e-6 ? q / (p + q) : 0.5) - b.x) * 0.25; b.u.style.transform = `translateX(${part(clamp(b.x, 0.02, 0.98))})`; }
    const w = s.want, key = w ? w.kind + w.t : '';
    if (key !== wantKey) { wantKey = key; slip.classList.toggle('none', !w); slip.querySelector('p').textContent = w ? w.ask[0].toUpperCase() + w.ask.slice(1) + '.' : 'The society is deciding.'; slip.querySelector('.pay b').textContent = w ? `${num(w.reward)} ink` : ''; const by = slip.querySelector('.pay span'); by.innerHTML = ''; for (const id of w?.by ?? []) { const c = icon(id); c.title = UNLOCKS.find((u) => u.id === id).label; by.append(c); } setTimeout(clear, 0); }
    slip.querySelector('.meter i').style.width = part(w?.done ?? 0);
    slip.querySelector('.decline').hidden = !w || s.t - w.t < 60 || w.done >= 1;
    stamp.classList.toggle('ready', !!w && w.done >= 1);
    if (plateCount !== s.plateNo) { plateCount = s.plateNo; stamp.querySelector('.no').textContent = roman(s.plateNo + 1); foot.querySelector('[data-a=atlas]').textContent = `Atlas (${s.plateNo})`; }
    const r = foot.querySelector('.remark'), n = s.notes.at(-1), hinting = performance.now() < hintUntil || tool;
    const text = performance.now() < hintUntil ? hint : tool ? `${what(UNLOCKS.find((u) => u.id === tool))} ${num(sim.price[tool]())} ink. ${phone() ? 'Tap the symbol again to stop.' : 'Esc puts it down.'}` : n ? `${num(n.t)}. ${n.text}` : sim.unknown().length ? 'Red flags mark what has no name. Tap one to letter it.' : 'Tap anything to ask what it is.';
    if (r.textContent !== text) { r.textContent = text; r.classList.toggle('hint', !!hinting); r.classList.remove('new'); void r.offsetWidth; r.classList.add('new'); }
    if (noteAt && !note.hidden) pin();
  }

  function flag(g, x, y, sway) {
    const path = () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 21); g.quadraticCurveTo(x + 7, y - 21 + sway, x + 15, y - 15.5 + sway); g.quadraticCurveTo(x + 7, y - 12 + sway, x, y - 10); };
    g.lineJoin = g.lineCap = 'round'; path(); g.strokeStyle = '#f7f0de'; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fillStyle = '#f7f0de'; g.fill();
    path(); g.fillStyle = '#b8402a'; g.fill(); g.strokeStyle = '#7c2416'; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fillStyle = '#7c2416'; g.fill();
  }
  // A flag stands where it can be seen and tapped: in the frame, clear of the boxes.
  function post(q, stood = []) {
    const n = q.p ? q.p.length / 2 : 1, [fx, fy, fw, fh] = view.frame;
    for (const f of [-1, 0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) {
      const i = Math.floor(f * n), [x, y] = f < 0 ? view.toScreen(q.x, q.y) : q.p ? view.toScreen(q.p[i * 2], q.p[i * 2 + 1]) : [-1, -1];
      if (x > fx + 8 && x < fx + fw - 18 && y > fy + 24 && y < fy + fh - 6 && !view.blanks.some(([l, t, w, hh]) => x > l - 16 && x < l + w + 4 && y > t - 4 && y < t + hh + 24) && !stood.some(([a, b]) => Math.hypot(a - x, b - y) < 28)) return [x, y];
    }
  }
  // The surveyor's pencil: the next loop to go.
  function pencil(g, n, keep) {
    const [x, y] = view.toScreen(n.x, n.y), [fx, fy, fw] = view.frame, text = n.years < 8 ? 'going now' : `goes in about ${n.years < 25 ? Math.round(n.years / 5) * 5 : Math.round(n.years / 10) * 10} years`;
    g.font = 'italic 13px "Ox Roman"'; g.textBaseline = 'middle'; g.lineCap = 'round';
    const w = g.measureText(text).width, right = x + 48 + w < fx + fw - 6, d = right ? 1 : -1, ty = y - 34 > fy + 12 ? y - 34 : y + 34;
    g.textAlign = right ? 'left' : 'right';
    g.strokeStyle = RED; g.lineWidth = 1.1; g.beginPath(); g.ellipse(x, y, 15, 12, 0.3, 0.2, 6.6); g.stroke();
    g.beginPath(); g.moveTo(x + d * 13, y + (ty - y) * 0.25); g.quadraticCurveTo(x + d * 22, ty, x + d * 32, ty); g.stroke();
    g.lineJoin = 'round'; g.lineWidth = 3.6; g.strokeStyle = view.pal.card; g.strokeText(text, x + d * 37, ty); g.fillStyle = RED; g.fillText(text, x + d * 37, ty);
    for (let q = 0; q <= w; q += 14) keep.push([x + d * (37 + q), ty, 9]);
  }
  // flags and ink floats lie over the lettering
  view.labels.extra = (g) => {
    const stood = [], keep = [];
    if (closing && shown) pencil(g, closing, keep);
    if (shown) for (const q of h.sim.unknown()) { const at = post(q, stood); if (at) stood.push(at) && flag(g, ...at, h.sim.s.plateNo ? 0 : 1.6 * Math.sin(performance.now() / 300 + q.id)); }
    for (const [x, y] of stood) keep.push([x + 4, y - 10, 12]);
    view.labels.keep = keep;
    if (noteAt && !note.hidden) { const [x, y] = view.toScreen(noteAt.x, noteAt.y); g.strokeStyle = RED; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }
    for (const f of floats) { const a = (performance.now() - f.t) / 1500, [x, y] = view.toScreen(f.x, f.y); g.globalAlpha = 1 - a * a; g.font = '700 15px "Ox Roman"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = '#f5eedb'; g.strokeText(f.text, x, y - 16 - a * 22); g.fillStyle = f.ink; g.fillText(f.text, x, y - 16 - a * 22); g.globalAlpha = 1; }
  };
  place();
  return { frame, place, say, show, get tool() { return tool; } };
}
