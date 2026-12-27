import { W, H, CAUSES, LEARN, VIALS, HOSTS, meta } from './sim.js';
import { css, setHost, PAPER, INK } from './palette.js';
import { makeRng } from '../../shared/rng.js';
import { deckle, paintScene, paintKey, paperGrain, mix } from './plates.js';
import { drawChart, vial } from './chart.js';
import { paintBody, paintLand } from './bodies.js';
import { createSound } from './sound.js';
import { TOOL, RESIDENT, TRIP, sides, HELP, STAMP, COMMON, describe, note, nameOf, shortOf, titleOf, placeOf, story, roman, clock, span } from './words.js';

const TPS = meta.ticksPerSecond, TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const PAINT = { call: 'alarm', feed: 'honey', show: 'teal', soothe: 'treg', warm: 'salmon', sprout: 'brick', phage: 'killer', follicle: 'bcell', prune: 'umber', shed: 'mucus', vial: 'teal', sentry: 'macro', weaver: 'sage', killer: 'core' };
const REACH = { call: 3.2, feed: 4.2, soothe: 4, warm: 4.2, phage: 1.4, follicle: 2, show: .8, sprout: .7, prune: 2.2, shed: 3.6, vial: .8 };
const ONCHART = { show: 1, vial: 1 }, ONCE = { sprout: 1, follicle: 1, prune: 1, ...ONCHART };
const SPEEDS = [1, 5, 20];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const sheetOf = (cv, w, h, dpr) => { const W2 = Math.round(w * dpr), H2 = Math.round(h * dpr); if (cv.width !== W2 || cv.height !== H2) { cv.width = W2; cv.height = H2; } const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c; };

function paperSlip() { // torn paper, stretched by CSS as a nine-slice
  const c = document.createElement('canvas'); c.width = c.height = 240; const x = c.getContext('2d');
  x.translate(2.5, 4); x.fillStyle = 'rgba(70,50,35,.34)'; deckle(x, 8, 8, 222, 222, 3, 1.8); x.fill(); x.translate(-2.5, -4);
  x.fillStyle = PAPER; deckle(x, 8, 8, 222, 222, 3, 1.8); x.fill(); x.strokeStyle = 'rgba(90,66,44,.5)'; x.lineWidth = 1; x.stroke();
  return c.toDataURL();
}

export function createUI(h, view, canvas) {
  const root = document.getElementById('ui'), ink = document.getElementById('ink'), cam = view.cam;
  document.documentElement.style.setProperty('--slip', `url(${paperSlip()})`);
  document.documentElement.style.setProperty('--grain', `url(${(() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.globalAlpha = .28; x.drawImage(paperGrain(), 0, 0); const d = x.getImageData(0, 0, 256, 256), e = paperGrain().getContext('2d').getImageData(0, 0, 256, 256); for (let i = 0; i < 262144; i += 4) { d.data[i] = 90; d.data[i + 1] = 62; d.data[i + 2] = 36; d.data[i + 3] = Math.max(0, 243 - e.data[i]) * 1.6; } x.putImageData(d, 0, 0); return c.toDataURL(); })()})`);
  let vw = 1, vh = 1, dpr = 1, fit = 1, small = false, now = performance.now() / 1000;
  let prefs = {}; try { prefs = JSON.parse(localStorage.getItem('vivarium:milieu:ui')) ?? {}; } catch { /* blocked */ }
  const keep = (k) => { prefs[k] = 1; try { localStorage.setItem('vivarium:milieu:ui', JSON.stringify(prefs)); } catch { /* blocked */ } };

  // ---- pieces ----
  const tBtn = [['pause', '‖'], ...SPEEDS.map((_, i) => [String(i + 1), String(i + 1)])].map(([k, t]) => el('button', { textContent: t, title: k === 'pause' ? 'Pause (space)' : `Speed ×${SPEEDS[k - 1]} (${k})`, onclick: () => (k === 'pause' ? pause() : speed(SPEEDS[k - 1])) }));
  const age = el('div', { className: 't' }), hideB = el('button', { textContent: 'hide', title: 'Hide the interface (H)', onclick: () => bare(true) });
  const sound = createSound(), soundB = el('button', { textContent: '♪', title: 'Sound (M)', onclick: () => ring() }); function ring() { soundB.classList.toggle('on', sound.toggle()); }
  const head = el('div', { id: 'head', className: 'slip' }, el('div', {}, el('h1', { textContent: 'Milieu' }), age), Object.assign(el('div', { id: 'time' }, ...tBtn, soundB, hideB)));
  const bookC = el('canvas'), bookN = el('span'), book = el('button', { id: 'book', className: 'slip', title: 'Field guide (G)', onclick: () => openGuide() }, bookC, bookN);
  const tripC = el('canvas'), tripB = el('button', { id: 'trip', className: 'slip', title: 'Carry a drop elsewhere (T)', onclick: () => openTrip() }, tripC, el('span', { textContent: 'Elsewhere' }));
  const tripIn = el('div', { className: 'in' }), trip = el('div', { id: 'far', className: 'sheet' }, el('button', { className: 'x', textContent: '×', ariaLabel: 'Close', onclick: () => closeAll() }), tripIn), veil = el('div', { id: 'veil' });
  const chartC = el('canvas'), sidesC = el('canvas', { id: 'sides' });
  const chart = el('div', { id: 'chart', className: 'slip' }, el('button', { title: 'Chart of shapes (C)', onclick: () => openMap() }, chartC), el('p', { className: 'cap', textContent: 'Chart of shapes' }), sidesC);
  const purseN = el('b'), purseR = el('i'), pans = el('div', { id: 'pans' }), box = el('div', { id: 'box', className: 'slip' }, el('div', { id: 'purse', title: 'Healthy tissue and full mats make vigour' }, purseN, purseR), pans);
  const tip = el('div', { id: 'tip', className: 'slip' });
  const card = el('div', { id: 'card', className: 'slip' });
  const mapC = el('canvas'), mapP = el('p'), sides2 = el('canvas', { id: 'sides2' }), map = el('div', { id: 'map', className: 'sheet' }, el('div', { className: 'slip' }, el('button', { className: 'x', textContent: '×', ariaLabel: 'Close', onclick: () => closeAll() }), el('h2', { textContent: 'Chart of shapes' }), mapC, mapP, sides2));
  const plateC = el('canvas'), shelf = el('div', { id: 'shelf' }), guide = el('div', { id: 'guide', className: 'sheet' }, el('button', { className: 'x', textContent: '×', ariaLabel: 'Close', onclick: () => closeAll() }), el('div', { className: 'in' }, el('div', { id: 'plate' }, plateC), shelf));
  const awayC = el('canvas'), awayP = el('p'), away = el('div', { id: 'away', className: 'sheet' }, el('div', {}, el('h2', { textContent: 'While you were away' }), awayC, awayP));
  root.append(head, book, tripB, chart, box, tip, card, map, guide, trip, veil, away);

  // ---- camera ----
  const toWorld = (x, y) => [cam.x + (x - vw / 2) / cam.s, cam.y + (y - vh / 2) / cam.s];
  const toScreen = (x, y) => [(x - cam.x) * cam.s + vw / 2, (y - cam.y) * cam.s + vh / 2];
  let vx = 0, vy = 0, aim = null, lastTouch = now;
  function hold() {
    cam.s = clamp(cam.s, fit, fit * 15);
    const mx = vw / 2 / cam.s, my = vh / 2 / cam.s;
    cam.x = clamp(cam.x, mx, W - mx); cam.y = clamp(cam.y, my, H - my);
  }
  const zoomAt = (x, y, k) => { const [a, b] = toWorld(x, y); cam.s = clamp(cam.s * k, fit, fit * 15); const [c, d] = toWorld(x, y); cam.x += a - c; cam.y += b - d; hold(); };
  function drift(dt) { // left alone, the eye wanders
    if (aim) {
      const k = 1 - Math.exp(-dt * .55), { x, y, s } = cam; cam.x += (aim.x - x) * k; cam.y += (aim.y - y) * k; cam.s *= (aim.s / s) ** k; hold();
      if (Math.hypot(cam.x - x, cam.y - y) * s + Math.abs(cam.s / s - 1) * vw / 2 < .36 * dt) Object.assign(cam, { x, y, s }); // as good as there: rest, and spare the brush
    } else if (vx || vy) { cam.x -= vx * dt; cam.y -= vy * dt; const f = Math.exp(-dt * 4.5); vx *= f; vy *= f; if (Math.hypot(vx, vy) < .05) vx = vy = 0; hold(); }
    if (now - lastTouch > 75 && !open && !tool && !picked && (!aim || now > aim.until)) {
      document.body.classList.add('rest');
      const S = h.sim.state, r = Math.random, wide = !aim || aim.s > fit * 1.3;
      if (wide && aim) aim = { x: W * (.3 + .4 * r()), y: H / 2, s: fit, until: now + 26 };
      else { const i = S.pn ? r() * S.pn | 0 : -1, k = r() * S.mn | 0, [x, y] = i >= 0 && r() < .6 ? [S.p.x[i], S.p.y[i]] : [S.m.x[k] ?? W / 2, S.m.y[k] ?? H / 2]; aim = { x, y, s: fit * (2.2 + 2.6 * r()), until: now + 34 }; }
    }
  }
  const touched = () => { lastTouch = now; aim = null; document.body.classList.remove('rest'); };
  addEventListener('pointermove', () => { document.body.classList.remove('rest'); if (aim) lastTouch = now - 60; else lastTouch = Math.max(lastTouch, now - 60); });

  // ---- time ----
  let before = 1;
  function speed(s) { h.setSpeed(s); before = s; marks(); }
  function pause() { if (h.speed) { before = h.speed; h.setSpeed(0); } else h.setSpeed(before || 1); marks(); }
  function marks() { tBtn.forEach((b, i) => b.classList.toggle('on', i ? h.speed === SPEEDS[i - 1] : h.speed === 0)); }
  function bare(on) { document.body.classList.toggle('bare', on); }

  // ---- pans of paint ----
  let tool = null, panEls = new Map();
  function paintPan(c, fam, level, state, seed) { // level: paint left, 0..1
    const r = makeRng(seed), w = 58, hh = 46;
    c.clearRect(0, 0, w, hh); c.lineJoin = 'round';
    const well = (x, y, a, b, e) => { deckle(c, x, y, a, b, seed + e, .9); };
    if (state !== 'shut') { c.fillStyle = 'rgba(70,50,35,.3)'; well(6, 8, 48, 34, 0); c.fill(); }
    c.fillStyle = '#fbf4e4'; well(4, 5, 48, 34, 0); c.fill(); c.strokeStyle = state === 'shut' ? 'rgba(90,66,44,.55)' : '#5a4634'; c.lineWidth = 1.1; if (state === 'shut') c.setLineDash([3, 3]); c.stroke(); c.setLineDash([]);
    c.save(); well(7, 8, 42, 28, 1); c.clip();
    if (state === 'shut') { c.fillStyle = mix(css(fam, 1), PAPER, .35); c.beginPath(); c.moveTo(0, 46); for (let x = 0; x <= 58; x += 3) c.lineTo(x, 36 - 28 * level + 1.1 * Math.sin(x * .5 + seed)); c.lineTo(58, 46); c.fill(); }
    else {
      c.fillStyle = mix(css(fam, 1), PAPER, .55); c.fillRect(0, 0, 58, 46);
      c.fillStyle = css(fam, 1); c.beginPath(); for (let a = 0; a < TAU; a += .25) { const z = (.34 + .82 * level) * (1 + .1 * Math.sin(a * 3 + seed) + .05 * Math.sin(a * 7)); c.lineTo(28 + Math.cos(a) * 23 * z, 22 + Math.sin(a) * 15 * z); } c.fill();
      for (let k = 0; k < 7; k++) { c.strokeStyle = css(fam, r.chance(.5) ? 0 : 2); c.globalAlpha = .5; c.lineWidth = r.range(.8, 2.4); const y = 22 + r.range(-12, 12) * level, x = 28 + r.range(-8, 4), l = r.range(8, 19) * (.4 + .6 * level); c.beginPath(); c.moveTo(x - l, y); c.quadraticCurveTo(x, y + r.range(-4, 4), x + l, y + r.range(-2, 2)); c.stroke(); }
      c.globalAlpha = 1;
    }
    c.restore();
    if (state === 'dry') { c.fillStyle = 'rgba(241,231,211,.62)'; well(4, 5, 48, 34, 0); c.fill(); }
  }
  const labelOf = (id) => (TOOL[id] ?? RESIDENT[id]).name;
  function restock() {
    const acts = h.sim.actions(), S = h.sim.state, seen = new Set();
    acts.forEach((a) => {
      const learn = a.id.startsWith('learn-'), id = learn ? a.id.slice(6) : a.id, key = a.id; seen.add(key);
      let q = panEls.get(key);
      if (!q) {
        const cv = el('canvas'), lab = el('span', { textContent: labelOf(id) }), cost = el('small');
        const b = el('button', { className: 'pan' + (learn ? ' shut' : '') }, cv, lab, cost);
        b.onpointerenter = (e) => { if (e.pointerType === 'mouse' && !tool) say((TOOL[id] ?? RESIDENT[id]).does, 6, 1); };
        b.onclick = () => (learn ? unlock(key, id) : dip(tool === id ? null : id));
        panEls.set(key, q = { b, cv, cost, learn, id }); pans.append(b);
      }
      const level = learn ? clamp(S.vigour / a.cost, 0, 1) : 1 / (1 + (S.tire[id] ?? 0)), st = learn ? 'shut' : a.ready ? 'wet' : 'dry', sig = `${Math.round(level * 24)}${st}`;
      if (q.sig !== sig) { q.sig = sig; paintPan(sheetOf(q.cv, 58, 46, dpr), PAINT[id], level, st, LEARN.findIndex((l) => l.id === id) * 7 + 9); }
      const t = Math.ceil(a.cost); if (q.t !== t) q.cost.textContent = q.t = t;
      q.b.classList.toggle('on', tool === id); q.b.classList.toggle('ripe', learn && a.ready);
    });
    for (const [k, q] of panEls) if (!seen.has(k)) { q.b.remove(); panEls.delete(k); }
    // shut pans stay last
    let past = false; for (const e of pans.children) { const l = e.classList.contains('shut'); if (past && !l) { pans.insertBefore(e, [...pans.children].find((x) => x.classList.contains('shut'))); break; } past ||= l; }
  }
  function unlock(key, id) {
    if (h.act(key)) { restock(); if (TOOL[id]) { say(`${TOOL[id].name}. ${TOOL[id].does}`, 9, 2); if (!ONCHART[id]) dip(id, true); } else { say(`${RESIDENT[id].name}. ${RESIDENT[id].does}`, 9, 2); } }
    else { const a = h.sim.actions().find((q) => q.id === key); say(`${RESIDENT[id]?.does ?? TOOL[id].does} Needs ${Math.ceil(a?.cost ?? 0)} vigour.`, 6, 2); refuse(key); }
  }
  const refuse = (key) => { const b = panEls.get(key)?.b; if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } };
  function dip(id, quiet) {
    tool = id; canvas.style.cursor = id ? 'none' : ''; unpick(); restock();
    if (!id) { hush(); if (open === 'map') mapWords(); return; }
    if (!quiet) say(TOOL[id].does, 7, 2);
    if (ONCHART[id]) { openMap(); keep(id); }
  }
  function use(id, x, y, x2, y2) {
    const args = ONCHART[id] ? { x, y } : { x: x / W, y: y / H, x2: x2 / W, y2: y2 / H };
    const a = h.sim.actions().find((q) => q.id === id);
    if (h.act(id, args)) { keep('used'); keep(id); if (ONCHART[id]) mapBlots.push({ x, y, at: now }); else blots.push({ x, y, x2, y2, id, at: now, seed: Math.random() * 99 }); restock(); return true; }
    refuse(id);
    say(a && !a.ready ? `Needs ${Math.ceil(a.cost)} vigour. ${h.sim.state.tire[id] > .4 ? 'The pan refills if you wait.' : ''}` : id === 'sprout' ? `Start on the ${hostOf() === 'leaf' ? 'vein' : 'vessel'} and draw into the tissue. It cannot cross an open space. Eight at most.` : id === 'follicle' ? 'It needs tissue, and distance from other follicles. Five at most.' : id === 'show' ? 'The body knows this shape already.' : id === 'shed' ? 'Paint along a plate.' : id === 'prune' ? 'No living cell here.' : 'Not here.', 4, 3);
    return false;
  }

  // ---- captions ----
  let tipEnd = 0, tipRank = 0;
  function say(t, s = 5, rank = 0) { if (now < tipEnd && rank < tipRank) return; tip.textContent = t; tip.classList.add('on'); tipEnd = now + s; tipRank = rank; }
  function hush() { tip.classList.remove('on'); tipEnd = 0; }

  const notes = []; let lastNote = -99;
  function jot(e) {
    if (open || document.body.classList.contains('bare') || (small && picked)) return;
    const g = e.type === 'plate' ? h.sim.state.guide.find((z) => z.id === e.strain) : null, q = g ? { t: `Plate ${roman(g.no)}. ${titleOf(g)}`, w: 4 } : note(h.sim, e); if (!q) return;
    const max = small ? 1 : 3, quiet = now - lastNote > (q.w === 1 ? 14 : 5);
    if (notes.length >= max || (!quiet && q.w < 3) || h.speed > 6 && q.w < 3) return;
    let anchor = null;
    if (e.x !== undefined) { const [x, y] = toScreen(e.x * W, e.y * H); if (x < 30 || y < 30 || x > vw - 30 || y > vh - 30) { if (q.w < 3) return; } else anchor = [e.x * W, e.y * H]; }
    lastNote = now; pin(q.t, anchor, 7, !!g);
  }
  function pin(t, anchor, s, booked) {
    const d = el('div', { className: 'slip note', textContent: t }); root.insertBefore(d, map); const n = { d, anchor, booked, until: now + s, w: d.offsetWidth, h: d.offsetHeight, side: Math.random() < .5 ? -1 : 1 };
    notes.push(n); setNote(n); requestAnimationFrame(() => d.classList.add('on'));
  }
  const rightEdge = () => (small ? vw - 8 : vw - 262);
  function setNote(n) {
    if (n.booked && !small) { n.x = 136; n.y = 96; }
    else if (!n.anchor) { n.x = small ? vw / 2 - n.w / 2 : (vw - n.w) / 2; n.y = small ? 176 : 22; }
    else {
      const [x, y] = toScreen(...n.anchor), up = y > vh * .45;
      n.tx = x; n.ty = y;
      if (n.x === undefined || !n.fixed) { n.x = clamp(x + n.side * 70 - n.w / 2, 130, rightEdge() - n.w); if (small) n.x = clamp(x - n.w / 2, 8, vw - n.w - 8); n.y = clamp(up ? y - 96 - n.h : y + 80, small ? 170 : 90, vh - 200); }
      for (const o of notes) if (o !== n && o.x !== undefined && Math.abs(o.x - n.x) < 220 && Math.abs(o.y - n.y) < 60) n.y = clamp(o.y + (n.y >= o.y ? 66 : -66), 90, vh - 200);
      for (const o of notes) if (o !== n && o.anchor && o.tx > n.x - 40 && o.tx < n.x + n.w + 40 && o.ty > n.y - 40 && o.ty < n.y + n.h + 40) n.y = clamp(y > o.ty ? o.ty + 48 : o.ty - 48 - n.h, 90, vh - 200);
    }
    const at = `translate(${n.x}px,${n.y}px)`; if (n.at !== at) n.d.style.transform = n.at = at;
  }

  // ---- asking ----
  let picked = null, cardAt = 0;
  function pick(x, y) {
    const l = h.sim.look(x / W, y / H);
    picked = { id: l.id, slot: l.slot, x: l.x * W, y: l.y * H, r: l.what === 'tissue' || l.what === 'gap' ? 1.7 : l.what === 'white' ? (l.type === 0 ? 1.5 : 1) : l.what === 'granuloma' ? 1.7 : l.what === 'follicle' ? 2.4 : l.what === 'invader' ? .8 : .7, seed: Math.random() * 9, at: now };
    keep('asked'); hush(); if (small) for (const n of notes) n.until = Math.min(n.until, now); fill(l); card.classList.add('on'); cardAt = now;
    const [sx, sy] = toScreen(picked.x, picked.y), cw = card.offsetWidth, ch = card.offsetHeight, R = picked.r * cam.s;
    let cx = sx + R + 46, cy = sy - ch * .5; if (cx + cw > rightEdge()) cx = sx - R - 46 - cw; if (cx < 8) { cx = clamp(sx - cw / 2, 8, vw - cw - 8); cy = sy > vh * .5 ? sy - R - 40 - ch : sy + R + 40; }
    picked.cx = cx; picked.cy = clamp(cy, small ? 160 : 12, vh - ch - 118); card.style.transform = `translate(${picked.cx}px,${picked.cy}px)`;
  }
  function fill(l) {
    const d = describe(h.sim, l); picked.strain = d.strain?.id ?? 0;
    const kids = [];
    if (d.strain || d.shape) { const cv = el('canvas'), s = d.strain ?? { kind: 0, x: d.sx, y: d.sy }; paintKey(sheetOf(cv, 54, 62, dpr), 27, 9, 34, d.strain ? { kind: s.kind, x: d.sx ?? s.cx ?? s.x, y: d.sy ?? s.cy ?? s.y } : s, d.strain ? undefined : 'matrix'); kids.push(cv); }
    kids.push(el('h2', { textContent: d.title }), el('div', { className: 'sub', textContent: d.sub }), el('p', { textContent: d.what }), el('p', { className: 'now', textContent: d.now }));
    card.replaceChildren(...kids);
  }
  function unpick() { if (picked) { picked = null; card.classList.remove('on'); } }
  function askAgain() {
    if (!picked) return;
    if (picked.id) { const l = h.sim.look(0, 0, picked.id); if (l) { picked.x = l.x * W; picked.y = l.y * H; fill(l); } else { card.querySelector('.now').textContent = 'Gone.'; picked.gone ??= now; if (now - picked.gone > 4) unpick(); } }
    else fill(h.sim.look(picked.x / W, picked.y / H));
  }

  // ---- hands on the picture ----
  const ptr = new Map(); let pinch = 0, hover = null, stroke = null, moved = 0, press = null;
  canvas.addEventListener('pointerdown', (e) => {
    touched(); if (document.body.classList.contains('bare')) { bare(false); return; }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    ptr.set(e.pointerId, [e.clientX, e.clientY]); hover = [e.clientX, e.clientY]; vx = vy = 0; moved = 0;
    press = { x: e.clientX, y: e.clientY, at: now, pan: !tool || e.button === 1 || e.button === 2 };
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); stroke = null; press.pan = true; return; }
    if (tool && !press.pan) { const [x, y] = toWorld(e.clientX, e.clientY); stroke = { x, y, x2: x, y2: y, at: now, touch: e.pointerType === 'touch' }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); hover = e.pointerType === 'touch' && !p ? null : [e.clientX, e.clientY];
    if (!p) return; lastTouch = now;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); cam.x -= dx / 2 / cam.s; cam.y -= dy / 2 / cam.s; if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch); pinch = d; return; }
    if (stroke) { [stroke.x2, stroke.y2] = toWorld(e.clientX, e.clientY); if (!ONCE[tool] && stroke.last && Math.hypot(stroke.x2 - stroke.last[0], stroke.y2 - stroke.last[1]) > REACH[tool] * .8 && now - stroke.at > .15) dab(stroke.x2, stroke.y2); return; }
    if (press?.pan) { cam.x -= dx / cam.s; cam.y -= dy / cam.s; const k = .35; vx = vx * (1 - k) + dx / cam.s * 60 * k; vy = vy * (1 - k) + dy / cam.s * 60 * k; hold(); if (moved > 60) keep('panned'); }
  });
  function dab(x, y) { stroke.last = [x, y]; stroke.at = now; if (!use(tool, x, y, x, y)) stroke = null; }
  function up(e) {
    const was = ptr.delete(e.pointerId); if (!was) return;
    if (ptr.size) { press = null; return; }
    if (e.pointerType === 'touch') hover = null;
    const s = stroke; stroke = null;
    if (e.type === 'pointercancel') return;
    if (s && tool === 'sprout') { use('sprout', s.x, s.y, s.x2, s.y2); return; }
    if (s && ONCHART[tool]) { if (tool === 'vial') { openMap(); return; } const l = h.sim.look(s.x / W, s.y / H); if (l.what === 'invader') use('show', l.sx, l.sy); else { say('Touch an invader to copy its shape, or pick one on the chart.', 5, 3); openMap(); } return; }
    if (s && !s.last) { use(tool, s.x2, s.y2, s.x2, s.y2); return; }
    if (press?.pan && moved < 7 && e.button !== 2) { vx = vy = 0; if (tool) return; const [x, y] = toWorld(e.clientX, e.clientY); if (picked && Math.hypot(picked.x - x, picked.y - y) < picked.r * .6 && now - cardAt > .4) unpick(); else pick(x, y); }
    if (moved >= 7 && picked && moved > 90) unpick();
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (!ptr.size) hover = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); touched(); vx = vy = 0; const d = e.deltaMode ? e.deltaY * 16 : e.deltaY; zoomAt(e.clientX, e.clientY, Math.exp(-clamp(d, -120, 120) * (e.ctrlKey ? .01 : .0022))); keep('zoomed'); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); touched();
    if (k === ' ') { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); pause(); }
    else if (k >= '1' && k <= '3') speed(SPEEDS[k - 1]);
    else if (k === 'h') bare(!document.body.classList.contains('bare'));
    else if (k === 'm') ring(); else if (k === 't') (open === 'trip' ? closeAll : openTrip)();
    else if (k === 'g') (open === 'guide' ? closeAll : openGuide)(); else if (k === 'c') (open === 'map' ? closeAll : openMap)();
    else if (k === 'escape') { if (open) closeAll(); else if (tool) dip(null); else unpick(); }
    else if (open === 'guide' && (k === 'arrowright' || k === 'arrowleft')) turn(k === 'arrowright' ? 1 : -1);
  });

  // ---- ink over the picture ----
  const blots = [], mapBlots = []; let inked = false;
  function drawInk() {
    const busy = blots.length || notes.length || picked || (tool && hover);
    if (!busy && !inked) return;
    if (picked) { const p = picked.id && !picked.gone ? view.pos(picked.id) : null; if (p) { picked.x = p[0]; picked.y = p[1]; } }
    const moving = blots.length || (tool && hover), key = moving ? '' : [cam.x, cam.y, cam.s, ...notes.flatMap((n) => [n.x, n.y, clamp((n.until - now) * 2, 0, 1)]), ...(picked ? [picked.x, picked.y, picked.cx, picked.cy, picked.seed, card.offsetWidth, card.offsetHeight, Math.min(1.08, (now - picked.at) * 4)] : [])].join();
    if (busy && !moving && key === inked) return;
    const c = sheetOf(ink, vw, vh, dpr); c.clearRect(0, 0, vw, vh); inked = busy && (key || true); ink.style.visibility = busy ? '' : 'hidden'; if (!busy) return;
    c.lineCap = c.lineJoin = 'round';
    const ring = (x, y, r, seed, a = 1, turns = 1.08) => { for (const [w, col] of [[4.2, 'rgba(241,231,211,.75)'], [1.7, INK]]) { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = a; c.beginPath(); for (let t = 0; t <= turns; t += .02) { const q = t * TAU - 1.2 + seed, z = r * (1 + .018 * Math.sin(q * 3 + seed) + .03 * (t - .5)); c[t ? 'lineTo' : 'moveTo'](x + Math.cos(q) * z, y + Math.sin(q) * z); } c.stroke(); } c.globalAlpha = 1; };
    const lead = (x0, y0, x1, y1) => { for (const [w, col] of [[3.8, 'rgba(241,231,211,.75)'], [1.3, INK]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * .08, (y0 + y1) / 2 - (x1 - x0) * .08, x1, y1); c.stroke(); } };
    for (let i = blots.length - 1; i >= 0; i--) {
      const b = blots[i], t = (now - b.at) / 2.6; if (t > 1) { blots.splice(i, 1); continue; }
      const [x, y] = toScreen(b.x, b.y), fam = PAINT[b.id];
      c.fillStyle = css(fam, 1); c.strokeStyle = css(fam, 0); c.globalAlpha = .6 * (1 - t) ** 1.3;
      if (b.id === 'sprout') { const [u, v] = toScreen(b.x2, b.y2); c.lineWidth = .9 * cam.s; c.strokeStyle = css(fam, 1); c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke(); c.globalAlpha = 1; continue; }
      const R = REACH[b.id] * .8 * cam.s * Math.min(1, .25 + t * 7);
      c.beginPath(); for (let a = 0; a < TAU; a += .09) { const z = R * (1 + .1 * Math.sin(a * 3 + b.seed) + .07 * Math.sin(a * 7 + b.seed * 3) + .035 * Math.sin(a * 17 + b.seed)); c.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); } c.closePath(); c.fill(); c.lineWidth = 2; c.stroke();
      for (let k = 0; k < 9; k++) { const a = k * 2.4 + b.seed, z = R * (1.12 + .3 * ((k * .618) % 1)); c.beginPath(); c.arc(x + Math.cos(a) * z, y + Math.sin(a) * z, 1.5 + ((k * .37) % 1) * 4, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
    for (const n of notes) if (n.anchor) { const [x, y] = toScreen(...n.anchor), a = clamp((n.until - now) * 2, 0, 1); c.globalAlpha = a; const bx = clamp(x, n.x + 20, n.x + n.w - 20), by = n.y + n.h / 2 < y ? n.y + n.h - 4 : n.y + 4, R = clamp(cam.s * 1.1, 16, 60), l = Math.hypot(bx - x, by - y) || 1; lead(x + (bx - x) / l * R, y + (by - y) / l * R, bx, by); ring(x, y, R, 1, a); }
    if (picked) {
      const [x, y] = toScreen(picked.x, picked.y), R = picked.r * cam.s, cw = card.offsetWidth, ch = card.offsetHeight, bx = clamp(x, picked.cx + 6, picked.cx + cw - 6), by = clamp(y, picked.cy + 20, picked.cy + ch - 20), l = Math.hypot(bx - x, by - y) || 1;
      if (l > R) lead(x + (bx - x) / l * R, y + (by - y) / l * R, bx, by); ring(x, y, R, picked.seed, 1, Math.min(1.08, (now - picked.at) * 4));
    }
    if (tool && (hover || stroke) && !open) {
      if (tool === 'sprout') {
        const S = h.sim.world, s = stroke, start = s ? [s.x, s.y] : toWorld(...hover), ok = S.vd(...start) < 1.2 || h.sim.state.caps.some((q) => Math.min(Math.hypot(q.x - start[0], q.y - start[1]), Math.hypot(q.x2 - start[0], q.y2 - start[1])) < 3);
        const [x, y] = toScreen(...start);
        ring(x, y, 10, 0, ok ? 1 : .4);
        if (s) { let dx = s.x2 - s.x, dy = s.y2 - s.y; const l = Math.hypot(dx, dy) || 1, k = Math.min(1, 13 / l); dx *= k; dy *= k; const [u, v] = toScreen(s.x + dx, s.y + dy), nx = -dy / l / k * 7, ny = dx / l / k * 7; c.setLineDash([7, 6]); lead(x + nx, y + ny, u + nx, v + ny); lead(x - nx, y - ny, u - nx, v - ny); c.setLineDash([]); }
      } else if (hover) {
        const R = REACH[tool] * cam.s * (ONCHART[tool] ? 1 : .8), [x, y] = hover;
        c.setLineDash([9, 7]); ring(x, y, R, now * .15, .85, 1); c.setLineDash([]);
        c.fillStyle = css(PAINT[tool], 1); c.strokeStyle = css(PAINT[tool], 3); c.lineWidth = 1; c.beginPath(); for (let a = 0; a < TAU; a += .5) c.lineTo(x + Math.cos(a) * 7 * (1 + .12 * Math.sin(a * 3)), y + Math.sin(a) * 7); c.closePath(); c.fill(); c.stroke();
      }
    }
  }

  // ---- what pushes against what ----
  const TONES = { home: [['plum', 'teal'], ['alarm', 'treg'], ['aubergine', 'sage'], ['umber', 'rose'], ['matrix', 'bcell']], leaf: [['plum', 'teal'], ['alarm', 'ochre'], ['aubergine', 'sage'], ['umber', 'rose'], ['core', 'plasma']], gill: [['plum', 'teal'], ['alarm', 'treg'], ['sage', 'mucus'], ['umber', 'rose'], ['matrix', 'teal']] };
  let past = []; const shownSides = [.5, .5, .5, .5, .5], hostOf = () => h.sim.world.host;
  const gridAt = (x, y) => clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);
  function weigh() { // share held by the right-hand side
    const S = h.sim.state, M = h.sim.metrics(), where = hostOf(); let n = 0, cov = 0, calm = 0, inv = 0;
    for (const s of S.strains) if (s && s.n) { n += s.n; cov += s.n * h.sim.cover(s.cx, s.cy); }
    for (let i = 0; i < W * H; i += 3) calm += S.calm[i]; calm /= W * H / 3;
    const { lum } = h.sim.world; for (let i = 0; i < S.pn; i++) if (!S.p.st[i] && lum[gridAt(S.p.x[i], S.p.y[i])] > .3) inv++;
    return [(cov + 5) / (n + 10), where === 'leaf' ? 1 - clamp(M.alarm / .32, 0, 1) : clamp((calm + .06) / (calm + .06 + M.alarm * 1.4), 0, 1), where === 'gill' ? clamp((M.oxygen - .15) / .75, 0, 1) : M.friends / (M.friends + inv / 160 + .02), M.tissue, where === 'leaf' ? clamp((M.oxygen - .15) / .7, 0, 1) : where === 'gill' ? clamp(S.tide / 1.25, 0, 1) : Math.min(.97, M.memory / .7)];
  }
  function clear(x, y) { // not under a slip of paper; anywhere counts when the view is close
    if (cam.s > fit * 1.05) return true; const [u, v] = toScreen(x, y);
    return small ? v > 190 && v < vh - 220 : v < vh - 200 && (u < vw - 290 || v > 450) && (u > 320 || v > 220);
  }
  // Where is each side winning? World points, or places on the chart.
  function spots(i) {
    const S = h.sim.state, w = h.sim.world, where = hostOf(), best = (list, f) => { let b = null, v = -1e9; for (const q of list) { const z = f(q); if (z > v) { v = z; b = q; } } return b; }, field = [...Array(W * H).keys()].filter((k) => k % W > 1 && k % W < W - 2 && k > W * 2 && k < W * (H - 2) && clear(k % W + .5, (k / W | 0) + .5)), cells = [...Array(w.nc).keys()].filter((k) => w.inside[k] && clear(...w.slots[k]));
    const spot = (g) => (g === null ? null : [g % W + .5, (g / W | 0) + .5]), slot = (k) => (k === null ? null : w.slots[k]), awake = [...Array(S.pn).keys()].filter((k) => !S.p.st[k] && field.includes(gridAt(S.p.x[k], S.p.y[k]))), mats = (g) => S.f0[g] + S.f1[g] + S.f2[g];
    if (i === 0) { const at = (k) => (k === null ? null : [S.p.x[k], S.p.y[k]]); return [at(best(awake.filter((k) => h.sim.cover(S.p.sx[k], S.p.sy[k]) < .3), (k) => S.strains[S.p.strain[k]]?.n ?? 0)), at(best(awake.filter((k) => h.sim.cover(S.p.sx[k], S.p.sy[k]) >= .3), (k) => S.p.coat[k] + h.sim.cover(S.p.sx[k], S.p.sy[k])))]; }
    if (i === 1) { const loud = best(field, (g) => S.alarm[g]); return [S.alarm[loud] > .05 ? spot(loud) : null, where === 'leaf' ? slot(best(cells.filter((k) => S.c.size[k] > 0 && S.c.size[k] < 1), (k) => -S.c.size[k])) : spot(best(field, (g) => S.calm[g] - S.alarm[g]))]; }
    if (i === 2 && where === 'gill') return [spot(best(w.lcells.filter((g) => field.includes(g)), mats)), spot(best(cells.map((k) => w.cg[k]), (g) => S.o2[g]))];
    if (i === 2) { const crowd = new Map(); for (const k of awake) { const g = gridAt(S.p.x[k], S.p.y[k]); if (w.lum[g] > .3) crowd.set(g, (crowd.get(g) ?? 0) + 1); } return [spot(best([...crowd.keys()], (g) => crowd.get(g) + .5 * (crowd.get(g + 1) ?? 0) + .5 * (crowd.get(g - 1) ?? 0))), spot(best(w.lcells.filter((g) => field.includes(g)), mats))]; }
    if (i === 3) return [slot(best(cells.filter((k) => S.c.size[k] <= 0), (k) => S.c.rot[k])), slot(best(cells.filter((k) => S.c.size[k] > 0 && S.c.size[k] < 1), (k) => -S.c.size[k]))];
    if (where === 'leaf') return [slot(best(cells, (k) => -S.o2[w.cg[k]])), slot(best(cells, (k) => S.o2[w.cg[k]]))];
    if (where === 'gill') return [spot(best(w.lcells.filter((g) => field.includes(g) && w.lum[g] > .9), (g) => -Math.hypot(w.flow.u[g], w.flow.v[g]))), spot(best(w.lcells.filter((g) => field.includes(g)), (g) => Math.hypot(w.flow.u[g], w.flow.v[g])))];
    return null;
  }
  let chartMarks = [], marksUntil = 0;
  function pointAt(i) { // answer a tap on a bar by showing it in the picture
    const [, , what, lost, held] = sides()[i], at = spots(i); if (open) closeAll(); unpick(); say(what, 8, 3);
    for (const n of notes) n.until = Math.min(n.until, now);
    if (!at) { // forgetting and memory live on the chart
      const S = h.sim.state, old = S.guide.filter((g) => g.w === hostOf()).map((g) => ({ x: g.x, y: g.y, v: h.sim.cover(g.x, g.y) })), weak = old.sort((a, b) => a.v - b.v)[0], strong = S.clones.slice().sort((a, b) => b.m - a.m)[0];
      chartMarks = [weak && weak.v < .4 && { ...weak, t: lost }, strong && strong.m > .2 && { x: strong.x, y: strong.y, t: held }].filter(Boolean); marksUntil = now + 9; if (small) { openMap(); mapP.textContent = what; } return;
    }
    at.forEach((q, k) => { if (q) pin(k ? held : lost, q, 9); });
    if (at.some((q) => { if (!q) return false; const [x, y] = toScreen(...q); return x < 20 || y < 20 || x > vw - 20 || y > vh - 120; })) { const seen = at.filter(Boolean), X = seen.reduce((z, q) => z + q[0], 0) / seen.length; aim = { x: small ? seen[0][0] : X, y: H / 2, s: fit, until: now + 9 }; }
  }
  function drawSides(cv, w, hh) {
    const c = sheetOf(cv, w, hh, dpr), rh = hh / 5, bare2 = w < 150, back = past[0]?.v ?? shownSides, TONE = TONES[hostOf()];
    c.clearRect(0, 0, w, hh); c.textBaseline = 'middle';
    sides().forEach(([a, b], i) => {
      const y = i * rh + 1, bh = rh - (bare2 ? 2.5 : 5), x = w * clamp(1 - shownSides[i], .04, .96), [L, R] = TONE[i];
      c.save(); deckle(c, 2, y, w - 4, bh, i * 5 + 2, bare2 ? .6 : 1); c.clip();
      const edge = (o) => { c.lineTo(x + o + 3 * Math.sin(y + now * .11 * (i % 2 ? 1 : -1)), y - 2); for (let k = 0; k <= bh + 4; k += 2) c.lineTo(x + o + 2.6 * Math.sin(k * .5 + i * 2 + now * .5) + 1.5 * Math.sin(k * 1.3 + i - now * .4), y - 2 + k); };
      c.fillStyle = css(R, 1); c.fillRect(0, y - 2, w, bh + 4); c.fillStyle = css(L, 1); c.beginPath(); c.moveTo(0, y - 2); edge(0); c.lineTo(0, y + bh + 2); c.fill();
      c.strokeStyle = mix(css(L, 0), css(R, 0), .5); c.lineWidth = 2.4; c.beginPath(); edge(0); c.stroke(); // where two wet paints meet
      c.globalCompositeOperation = 'multiply'; c.globalAlpha = .8; c.fillStyle = c.createPattern(paperGrain(), 'repeat'); c.fillRect(0, y - 2, w, bh + 4); c.restore();
      if (bare2) return;
      c.font = "15px 'Alegreya SC'"; const dark = (f) => { const q = css(f, 1); return [1, 3, 5].reduce((z, k, j) => z + parseInt(q.slice(k, k + 2), 16) * [.3, .55, .15][j], 0) > 140 ? '#33261d' : '#fbf1dc'; };
      c.save(); c.beginPath(); c.rect(0, y, x, bh); c.clip(); c.fillStyle = dark(L); c.textAlign = 'left'; c.fillText(a, 8, y + bh / 2 + .5); c.textAlign = 'right'; c.fillText(b, w - 8, y + bh / 2 + .5); c.restore();
      c.save(); c.beginPath(); c.rect(x, y, w, bh); c.clip(); c.fillStyle = dark(R); c.textAlign = 'left'; c.fillText(a, 8, y + bh / 2 + .5); c.textAlign = 'right'; c.fillText(b, w - 8, y + bh / 2 + .5); c.restore();
      const px = w * clamp(1 - back[i], .04, .96); c.strokeStyle = INK; c.lineWidth = 1.3; c.beginPath(); c.moveTo(px, y + bh + 3.5); c.lineTo(px, y + bh - 3); c.stroke();
    });
  }
  for (const cv of [sidesC, sides2]) cv.addEventListener('pointerdown', (e) => { const q = cv.getBoundingClientRect(), i = clamp((e.clientY - q.top) / q.height * 5 | 0, 0, 4); if (small && cv === sidesC) openMap(); else pointAt(i); });

  // ---- sheets ----
  let open = null;
  function closeAll() { open = null; chart.style.visibility = ''; map.classList.remove('on'); guide.classList.remove('on'); trip.classList.remove('on'); if (ONCHART[tool]) { tool = null; canvas.style.cursor = ''; restock(); } touched(); }
  function openMap() { unpick(); hush(); open = 'map'; trip.classList.remove('on'); chart.style.visibility = 'hidden'; guide.classList.remove('on'); map.classList.add('on'); mapWords(); drawMap(); }
  function mapWords() { mapP.textContent = tool === 'vial' ? `Press a shape this body remembers (hatching). It goes into glass, and this body forgets it. ${h.sim.state.vials.length} of ${VIALS} vials full.` : tool === 'show' ? 'Press where you expect the next shape. B cells will learn it before it comes. Neighbours of a live strain are good guesses.' : `Each mark is a strain, placed by the shape of its surface. Hills are shapes that grip the host. Invaders drift by mutation; ${hostOf() === 'leaf' ? 'dots are shapes some cells watch for.' : 'antibody (dots) follows;'}${hostOf() === 'leaf' ? '' : ' memory (hatching) fades.'}`; }
  let mapBox = null, mapSel = 0;
  function drawMap() { const w = mapC.clientWidth; if (!w) return; const hh = Math.min(w, vh - (small ? 390 : 260)); mapC.style.height = hh + 'px'; mapBox = drawChart(sheetOf(mapC, w, hh, dpr), w, hh, h.sim, { big: true, sel: mapSel || picked?.strain, blots: mapBlots, marks: now < marksUntil ? chartMarks : [], bottles: h.sim.state.vials.filter((v) => v.from === hostOf()), now }); mapBox.w = w; }
  mapC.addEventListener('pointerdown', (e) => {
    const r = mapC.getBoundingClientRect(), x = (e.clientX - r.left - mapBox.ox) / mapBox.n, y = (e.clientY - r.top - mapBox.oy) / mapBox.n;
    if (x < -.02 || y < -.02 || x > 1.02 || y > 1.02) return;
    if (tool === 'vial') { const full = h.sim.state.vials.length >= VIALS; mapP.textContent = use('vial', clamp(x, 0, 1), clamp(y, 0, 1)) ? `Bottled. ${h.sim.state.vials.length} of ${VIALS}. ${h.sim.state.trips ? '' : 'Elsewhere, under the guide, is where it can go.'}` : full ? 'Every vial is full. Carry them somewhere.' : h.sim.actions().find((q) => q.id === 'vial')?.ready ? 'This body does not remember that shape. Press where the hatching is.' : `Needs ${Math.ceil(h.sim.actions().find((q) => q.id === 'vial')?.cost ?? 0)} vigour.`; drawMap(); return; }
    if (tool === 'show') { if (use('show', clamp(x, 0, 1), clamp(y, 0, 1))) mapP.textContent = 'Shown. The clone will grow if the shape turns up, and fade if it never does.'; else { const a = h.sim.actions().find((q) => q.id === 'show'); mapP.textContent = a?.ready ? 'The body knows this shape already.' : `Needs ${Math.ceil(a?.cost ?? 0)} vigour. You have ${Math.floor(h.sim.state.vigour)}.`; } drawMap(); return; }
    let b = null, bd = .0036; for (const s of h.sim.state.strains) if (s && s.n + s.z) { const d = (s.cx - x) ** 2 + (s.cy - y) ** 2; if (d < bd) { bd = d; b = s; } }
    mapSel = b?.id ?? 0;
    if (b) { const cov = h.sim.cover(b.cx, b.cy); mapP.textContent = `${nameOf(b)}, a ${COMMON[b.kind]}. ${b.n} awake, ${b.z} asleep. ${cov > .5 ? 'Well covered by antibody.' : cov > .15 ? 'Antibody half fits it.' : 'No antibody fits it.'}${b.parent && h.sim.strain(b.parent) ? ` Split from ${shortOf(h.sim.strain(b.parent))}.` : ''}`; } else mapWords();
    drawMap();
  });

  // ---- field guide ----
  const thumbs = new Map(), queue = []; let current = null, plateSig = '';
  function thumb(g, cv) { // one a frame
    const paint = () => { const c = cv.getContext('2d'); cv.width = 236; cv.height = 256; c.save(); deckle(c, 5, 5, 226, 246, g.id, 2.4); c.clip(); paintScene(c, 236, 256, g, .42); c.restore(); };
    queue.push(paint);
  }
  function wrapText(c, t, x, y, w, lh, draw = true) { let line = ''; for (const word of t.split(' ')) { const u = line ? line + ' ' + word : word; if (c.measureText(u).width > w && line) { if (draw) c.fillText(line, x, y); y += lh; line = word; } else line = u; } if (line) { if (draw) c.fillText(line, x, y); y += lh; } return y; }
  function paintPlate(cv, g, w, hh, d) {
    const c = sheetOf(cv, w, hh, d), sim = h.sim, k = clamp(w / 560, .72, 1.25), m = 30 * k, narrow = w < 430;
    c.fillStyle = '#f5edda'; c.fillRect(0, 0, w, hh); c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = .55; c.fillStyle = c.createPattern(paperGrain(), 'repeat'); c.fillRect(0, 0, w, hh); c.restore();
    const f = (s) => `${Math.round(s * k * (narrow ? 1.28 : 1))}px`, ph = hh * (narrow ? .53 : .672), top = m * 1.25, pw = w - m * 2;
    const cv2 = document.createElement('canvas'); cv2.width = pw * d; cv2.height = (ph - top) * d; paintScene(cv2.getContext('2d'), cv2.width, cv2.height, g, 1);
    c.save(); deckle(c, m, top, pw, ph - top, g.id, 2.6 * k); c.clip(); c.drawImage(cv2, m, top, pw, ph - top); c.restore();
    c.fillStyle = INK; c.textBaseline = 'alphabetic'; c.font = `${f(15)} 'Alegreya SC'`; c.textAlign = 'right'; c.fillText(`Plate ${roman(g.no)}`, w - m, top - 7 * k); c.textAlign = 'left'; c.fillText(placeOf(g), m, top - 7 * k);
    let y = ph + 38 * k * (narrow ? 1.12 : 1); c.textAlign = 'center'; c.font = `italic 500 ${f(33)} Alegreya`; c.fillText(titleOf(g), w / 2, y); y += 21 * k * (narrow ? 1.2 : 1);
    c.font = `${f(16)} 'Alegreya SC'`; c.fillStyle = '#6f5b4b'; c.fillText(`${nameOf(g)} · ${STAMP[CAUSES[g.by]]}`, w / 2, y); y += 12 * k;
    c.fillStyle = INK; c.textAlign = 'left'; const side = narrow ? 74 : 122 * k, tx = m + side + 20 * k, tw = w - 2 * (m + side + 16 * k); let lh = 20 * k * (narrow ? 1.22 : 1);
    c.font = `${f(17)} Alegreya`;
    const lines = [story(g).join(' ')];
    if (narrow) { let q = y + 14; for (const t of lines) q = wrapText(c, t, m, q, w - 2 * m, lh) + 3; y = Math.max(q - 4, hh - side - 34); } else { const tall = () => lines.reduce((q, t) => wrapText(c, t, 0, q, tw, lh, false) + 3 * k, y + 16 * k); for (let z = 16.5; z > 12.5 && tall() > hh - 4 * k; z -= .5) { c.font = `${z * k}px Alegreya`; lh = z * 1.18 * k; } let q = y + 16 * k; for (const t of lines) q = wrapText(c, t, tx, q, tw, lh) + 3 * k; }
    // fig. 1: where it sat among shapes; fig. 2: its key and the antibody that fits
    const bx = narrow ? m + 30 : m, by = y + (narrow ? 6 : 4 * k); c.save(); c.translate(bx, by); insetMap(c, side, g); c.restore();
    paintKey(c, narrow ? w - m - side / 2 - 30 : w - m - side / 2, by + side * .13, side * .58, g);
    c.font = `italic ${f(14)} Alegreya`; c.textAlign = 'center'; c.fillStyle = '#6f5b4b'; c.fillText('place among shapes', bx + side / 2, by + side + 15 * k); c.fillText('its key, and the lock', narrow ? w - m - side / 2 - 30 : w - m - side / 2, by + side + 15 * k);
  }
  const lands = new Map();
  function insetMap(c, n, g) {
    let cv = lands.get(g.w);
    if (!cv) { cv = document.createElement('canvas'); paintLand(sheetOf(cv, 240, 240, 2), 240, h.sim.state.seed, g.w); lands.set(g.w, cv); }
    c.drawImage(cv, 0, 0, n, n); const X = (v) => n * (8 + 224 * v) / 240; c.strokeStyle = INK; c.lineWidth = 1.2;
    c.fillStyle = css(['plum', 'aubergine', 'vermilion'][g.kind], 1); c.beginPath(); c.arc(X(g.x), X(g.y), n * .045, 0, TAU); c.fill(); c.stroke();
  }
  const CAN = [[0, 1, 2, 3, 4, 5, 6, 8, 9, 10], [0, 1, 2, 3, 4, 5, 6, 8, 9, 10], [0, 1, 2, 5, 7, 8, 9, 10]];
  function openGuide(id) {
    const G = h.sim.state.guide; if (!G.length) return; unpick(); hush(); open = 'guide'; chart.style.visibility = ''; map.classList.remove('on'); guide.classList.add('on'); book.classList.remove('fresh');
    current = G.find((g) => g.id === id) ?? G[G.length - 1]; stockShelf(); showPlate();
  }
  function stockShelf() {
    const S = h.sim.state, total = CAN.flat().length, got = CAN.reduce((s, l, k) => s + l.filter((q) => S.ends[k * CAUSES.length + q]).length, 0);
    const table = el('table', { id: 'ends' }); table.append(el('tr', {}, el('th'), ...COMMON.map((n) => el('th', { className: 'v', textContent: n }))));
    CAUSES.forEach((q, i) => table.append(el('tr', {}, el('th', { textContent: STAMP[q] }), ...COMMON.map((_, k) => { const n = S.ends[k * CAUSES.length + i]; return el('td', {}, el('i', { className: n ? `got k${k}` : CAN[k].includes(i) ? 'not' : '', textContent: n || '' })); }))));
    const grid = el('div', { id: 'thumbs' });
    for (const g of S.guide.slice().reverse()) {
      let q = thumbs.get(g.id);
      if (!q) { const cv = el('canvas'); thumbs.set(g.id, q = { cv, done: false }); }
      const b = el('button', { className: 'th', onclick: () => { current = g; showPlate(); if (small) guide.scrollTo({ top: 0, behavior: 'smooth' }); } }, q.cv, el('span', { textContent: titleOf(g) }), el('small', { textContent: `${roman(g.no)}  ${shortOf(g)}` }));
      b.dataset.id = g.id; if (!q.done) seer.observe(q.cv); q.g = g; q.cv.plate = q; grid.append(b);
    }
    for (const id of thumbs.keys()) if (!S.guide.some((g) => g.id === id)) thumbs.delete(id);
    const sure = el('button', { textContent: 'Start a new drop', onclick: () => { if (sure.armed) { h.reset(); thumbs.clear(); lands.clear(); plateSig = ''; book.classList.remove('on'); closeAll(); return; } sure.armed = 1; sure.textContent = 'This drop and its plates will be lost. Press again.'; } });
    shelf.replaceChildren(el('div', {}, el('h2', { textContent: 'Field guide' }), el('p', { className: 'lead', textContent: `Strains worth remembering, and what stopped them. ${S.plates} plate${S.plates === 1 ? '' : 's'}, from ${S.gone} strains that made a mark.` })), el('div', { className: 'foot' }, el('button', { textContent: 'Keep a print', onclick: print }), sure), grid, el('p', { className: 'lead', textContent: `How they ended: ${got} of ${total} ways seen.` }), table);
  }
  const seer = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seer.unobserve(e.target); const q = e.target.plate; if (q && !q.done) { q.done = true; thumb(q.g, q.cv); } } }, { rootMargin: '200px' });
  function showPlate() {
    for (const b of shelf.querySelectorAll('.th')) b.classList.toggle('on', +b.dataset.id === current.id);
    const box2 = plateC.parentElement, w = box2.clientWidth, hh = box2.clientHeight, sig = `${current.id} ${current.back ?? 0} ${w} ${hh}`;
    if (sig !== plateSig && w) { plateSig = sig; paintPlate(plateC, current, w, hh, Math.max(1.5, dpr)); }
  }
  function turn(d) { const G = h.sim.state.guide, i = clamp(G.indexOf(current) - d, 0, G.length - 1); current = G[i]; showPlate(); }
  function print() { const cv = document.createElement('canvas'); paintPlate(cv, current, 1000, 1120, 2); cv.toBlob((b) => { const a = el('a', { href: URL.createObjectURL(b), download: `${titleOf(current)}, ${nameOf(current)}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); }
  let bookId = 0;
  function dressBook() {
    const S = h.sim.state, g = S.guide[S.guide.length - 1]; book.classList.toggle('on', !!g); if (!g) return;
    bookN.textContent = `${S.plates} plate${S.plates === 1 ? '' : 's'}`;
    if (bookId !== g.id) { bookId = g.id; queue.push(() => { bookC.width = 160; bookC.height = 176; const c = bookC.getContext('2d'); c.save(); deckle(c, 4, 4, 152, 168, g.id, 2); c.clip(); paintScene(c, 160, 176, g, .35); c.restore(); }); }
  }

  // ---- elsewhere ----
  const bodyArt = new Map(), art = (host) => { let cv = bodyArt.get(host); if (!cv || cv.seed !== h.sim.state.seed) { bodyArt.set(host, cv = el('canvas')); cv.seed = h.sim.state.seed; queue.push(() => { paintBody(cv, cv.seed, host); if (host === (hostOf() === 'leaf' ? 'gill' : 'leaf')) dressTrip(true); }); } return cv; };
  function dressTrip(fresh) {
    const on = h.sim.state.known.includes('vial'); if (tripB.classList.contains('on') === on && !fresh) return;
    tripB.classList.toggle('on', on); if (!on) return; const cv = art(hostOf() === 'leaf' ? 'gill' : 'leaf'); if (cv.width > 400) { const c = sheetOf(tripC, 80, 50, dpr); c.drawImage(cv, 0, 0, 80, 50); }
  }
  function openTrip() {
    const S = h.sim.state; if (!S.known.includes('vial')) return; unpick(); hush(); open = 'trip'; chart.style.visibility = 'hidden'; map.classList.remove('on'); guide.classList.remove('on'); trip.classList.add('on');
    const rack = el('div', { id: 'rack' });
    for (let k = 0; k < VIALS; k++) { const v = S.vials[k], cv = el('canvas'), c = sheetOf(cv, 64, 84, dpr); vial(c, 32, 46, 30, v ? .8 : 0); if (v) paintKey(c, 32, 44, 19, { kind: v.a ? v.a[1] : 0, x: v.x, y: v.y }, v.a ? undefined : 'matrix'); rack.append(el('div', {}, cv, el('span', { textContent: v ? (v.a ? nameOf({ id: v.a[0], kind: v.a[1], ge: v.a[2] }, v.from) : 'a shape of your own') : 'empty' }))); }
    const cards = Object.keys(HOSTS).map((host) => {
      const here = host === hostOf(), land = el('canvas'), pic = art(host), go = el('button', { className: 'go', textContent: here ? 'You are here' : S.shelf[host] ? 'Go back' : S.vials.length ? `Carry ${S.vials.length} vial${S.vials.length > 1 ? 's' : ''} there` : 'Go with nothing', disabled: here, onclick: () => leave(host) });
      paintLand(sheetOf(land, 132, 132, dpr), 132, S.seed, host, here ? [] : S.vials);
      return el('div', { className: 'body' + (here ? ' here' : '') }, pic, el('h3', { textContent: HOSTS[host].title }), el('div', { className: 'two' }, land, el('p', { textContent: `${TRIP[host]}${S.shelf[host] ? ' It waits as you left it.' : ''}` })), go);
    });
    tripIn.replaceChildren(el('h2', { textContent: 'Elsewhere' }), el('p', { className: 'lead', textContent: TRIP.lead }), rack, el('div', { id: 'bodies' }, ...cards), el('p', { className: 'lead', textContent: 'The charts show which shapes grip each body. Three hills are the same everywhere. A vial set on a hill guards it.' }));
  }
  function leave(host) {
    closeAll(); veil.classList.add('on');
    setTimeout(() => { const n = h.sim.state.vials.length; if (h.act('travel', { world: host })) { arrive2(); say(`${HOSTS[host].title}. ${TRIP[host]}${n ? ' The vials are poured.' : ''}`, 11, 3); } setTimeout(() => veil.classList.remove('on'), 350); }, 620);
  }
  let shownHost = '';
  function arrive2() { shownHost = hostOf(); setHost(shownHost); for (const n of notes) n.d.remove(); notes.length = blots.length = mapBlots.length = 0; past = []; weigh.v = null; panEls.forEach((q) => q.b.remove()); panEls.clear(); tool = null; canvas.style.cursor = ''; restock(); dressTrip(true); aim = null; }

  // ---- time away ----
  let gone = null;
  function catchup() {
    const c = h.catchup;
    if (c && !gone) { gone = { plates: h.sim.state.plates, t: h.sim.state.t - c.done * TPS }; away.classList.add('on'); }
    if (c) { const x = sheetOf(awayC, awayC.clientWidth || 400, 44, dpr), w = awayC.clientWidth || 400, p = c.done / c.total; x.clearRect(0, 0, w, 44); x.save(); deckle(x, 4, 12, Math.max(6, (w - 8) * p), 18, 4, 3); x.fillStyle = css('teal', 1); x.fill(); x.clip(); x.strokeStyle = css('teal', 0); x.lineWidth = 2; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(0, 14 + k * 4); for (let q = 0; q < w; q += 20) x.lineTo(q, 14 + k * 4 + Math.sin(q * .05 + k) * 1.2); x.stroke(); } x.restore(); awayP.textContent = `${span(c.done)} of ${span(c.total)}`; return true; }
    if (gone) { const n = h.sim.state.plates - gone.plates, t = (h.sim.state.t - gone.t) / TPS; away.classList.remove('on'); if (gone.t) say(`${span(t)} went by. ${n ? `${n} new plate${n > 1 ? 's' : ''} in the guide.` : 'Nothing worth a plate.'}`, 9, 2); gone = null; }
    return false;
  }

  // ---- first steps ----
  const start = now; let taught = 0;
  function teach() {
    if (tipEnd > now || open || tool || picked) return; const S = h.sim.state, acts = h.sim.actions(), next = acts.find((a) => a.id.startsWith('learn-') && a.ready);
    const been = now - start;
    if (!prefs.asked && !prefs.used && been > 5 && taught < 2) { taught++; return say(HELP.look, 8); }
    if (!prefs.call && been > 14 && acts[0].ready && (S.awake ?? S.pn) > 3 && hostOf() !== 'leaf') return say('Dip into Call, then paint over the invaders. White cells will come.', 8);
    if (prefs.call && !prefs.bars && been > 60) { keep('bars'); return say(small ? 'The five bars weigh what pushes against what. Tap them.' : 'The five bars weigh what pushes against what. Tap one to see where.', 8); }
    if (next && !S.known.length) return say(`There is vigour enough for a new pan: ${labelOf(next.id.slice(6))}.`, 6);
    if (S.known.includes('vial') && !S.trips && !prefs.trip) { keep('trip'); return say('Vials can be carried. See Elsewhere, under the field guide.', 9); }
    if (S.guide.length && !prefs.guide) { keep('guide'); return say('A strain worth remembering has died out. Its plate is in the field guide.', 8); }
  }

  // ---- frame ----
  let slow = 0, quick = 0, sideAt = 0, seenAt = 0;
  const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function frame({ dt, now: t }) {
    now = t; if (hostOf() !== shownHost) arrive2(); if (catchup()) return;
    sound.frame(h.sim, now, h.speed);
    drift(dt);
    if (stroke && stroke.last === undefined && tool && !ONCE[tool] && now - stroke.at > .12 && moved < 6 && !stroke.touch) dab(stroke.x, stroke.y);
    if (queue.length) queue.shift()();
    if (tipEnd && now > tipEnd) hush();
    for (let i = notes.length - 1; i >= 0; i--) { const n = notes[i]; if (now > n.until || open) { n.d.classList.remove('on'); if (now > n.until + .6 || open) { n.d.remove(); notes.splice(i, 1); } } else { setNote(n); if (now > n.until - .5) n.d.classList.remove('on'); } }
    drawInk();
    if (!document.body.matches('.rest, .bare')) seenAt = now;
    const shown = now - seenAt < 1.5; // the slips have not faded out
    if (now - quick > .22) {
      quick = now; const S = h.sim.state;
      write(purseN, Math.floor(S.vigour).toLocaleString('en')); write(purseR, `vigour +${(S.rate ?? 0).toFixed(1)}`); write(age, clock(S.t / TPS));
      restock(); askAgain();
      if (open === 'map') drawMap(); else if (open !== 'guide' && shown) { const w = chartC.clientWidth; if (w) { chartC.style.height = w + 'px'; drawChart(sheetOf(chartC, w, w, dpr), w, w, h.sim, { sel: picked?.strain, marks: now < marksUntil ? chartMarks : [], bottles: h.sim.state.vials.filter((v) => v.from === hostOf()) }); } }
    }
    if (now - slow > 1) { slow = now; const v = weigh(); if (now - sideAt > 20 || !past.length) { sideAt = now; past.push({ v: v.slice() }); if (past.length > 12) past.shift(); } weigh.v = v; dressBook(); dressTrip(); teach(); }
    if (weigh.v) { const k = 1 - Math.exp(-dt * 1.5); for (let i = 0; i < 5; i++) shownSides[i] += (weigh.v[i] - shownSides[i]) * k; }
    if (frame.n = (frame.n ?? 0) + 1, frame.n % 6 === 0) { if (!open && shown) drawSides(sidesC, sidesC.clientWidth, sidesC.clientHeight); else if (small && open === 'map') drawSides(sides2, sides2.clientWidth, 170); }
  }
  function events(list) { sound.events(list, h.sim); for (const e of list) { if (e.type === 'plate') { book.classList.remove('fresh'); void book.offsetWidth; book.classList.add('fresh'); } jot(e); } }
  function resize(w, hh, d) { const first = vw === 1, k = cam.s / fit; vw = w; vh = hh; dpr = d; small = w <= 760; fit = Math.max(vw / W, vh / H); cam.s = first ? fit : fit * k; hold(); for (const q of panEls.values()) q.sig = ''; inked = true; if (open === 'guide') showPlate(); if (open === 'map') drawMap(); }

  marks();
  return { frame, events, resize, openGuide, openMap, openTrip, leave, pointAt, dip, bare, pick };
}
