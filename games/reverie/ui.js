// Input and lettering. Everything is drawn into small masks that the view inlays in gold: red = leaf, green = cut, blue = veil.
import { GIFTS, N, BORN, K, W, PYRAMID, STELLATE, BASKET, FAN, pointAt } from './sim.js';
import { createSound } from './sound.js';

const TAU = Math.PI * 2;
const gold = (a = 1) => `rgb(${Math.round(255 * a)},0,0)`;
const HINT = {
  draw: 'Draw on it. Repeat a stroke and it will remember.', soothe: 'Lay a palm somewhere and it quiets.', hum: 'Touch where the tone should sit.',
  lull: 'Sleep', blood: 'Touch where blood should go.', graft: 'Touch where the fan cell should grow.', whisper: 'Touch the start of a memory.', tract: 'Drag from one place to another.',
};
const NTH = ['no', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const nth = (n) => NTH[n] ?? `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

// ---- marks, in a 24 × 24 box centred on 0,0 ----
const MARK = {
  draw(c) { c.beginPath(); c.moveTo(-9, 6); c.bezierCurveTo(-5, -9, 1, -7, 0, 0); c.bezierCurveTo(-1, 7, 5, 8, 9, -6); c.stroke(); dot(c, 9, -7, 1.6); },
  soothe(c) { for (const [r, a] of [[4, 0.5], [7.5, 0.62], [11, 0.7]]) { c.beginPath(); c.arc(0, 6, r, -Math.PI * a - (Math.PI / 2 - Math.PI * a) / 1 - Math.PI * 0.18, -Math.PI * 0.18); c.stroke(); } c.beginPath(); c.moveTo(-9, 9); c.quadraticCurveTo(0, 6, 9, 9); c.stroke(); },
  hum(c) { dot(c, 0, 0, 1.7); for (const r of [4.6, 7.8, 11]) { c.beginPath(); c.arc(0, 0, r, 0.35, Math.PI - 0.35); c.stroke(); c.beginPath(); c.arc(0, 0, r, Math.PI + 0.35, TAU - 0.35); c.stroke(); } },
  lull(c) { c.beginPath(); c.arc(0, 0, 9, 0.9, TAU - 0.9); c.quadraticCurveTo(-4, 0, 9 * Math.cos(0.9), 9 * Math.sin(0.9)); c.stroke(); },
  blood(c) { c.beginPath(); c.moveTo(0, -10); c.bezierCurveTo(2, -4, 7, 0, 7, 4); c.arc(0, 4, 7, 0, Math.PI); c.bezierCurveTo(-7, 0, -2, -4, 0, -10); c.stroke(); c.beginPath(); c.arc(0, 4, 3.6, 0.3, 1.5); c.stroke(); },
  graft(c) { c.beginPath(); c.moveTo(0, 11); c.lineTo(0, 3); for (const a of [-1, -0.5, 0, 0.5, 1]) { c.moveTo(0, 3); c.quadraticCurveTo(Math.sin(a) * 5, 0, Math.sin(a * 1.15) * 11, -Math.cos(a) * 10); } c.stroke(); dot(c, 0, 10, 2); },
  whisper(c) { c.beginPath(); for (let q = 0; q <= 50; q++) { const a = q / 50 * 13, r = 0.8 + q * 0.2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); },
  tract(c) { dot(c, -9, 6, 2); dot(c, 9, -6, 2); for (const d of [-2, 0, 2]) { c.beginPath(); c.moveTo(-9, 6); c.bezierCurveTo(0, 6 + d * 2, 0, -6 + d * 2, 9, -6); c.stroke(); } },
  journal(c) { c.beginPath(); c.moveTo(0, -5); c.quadraticCurveTo(-5, -9, -11, -7); c.lineTo(-11, 7); c.quadraticCurveTo(-5, 5, 0, 9); c.quadraticCurveTo(5, 5, 11, 7); c.lineTo(11, -7); c.quadraticCurveTo(5, -9, 0, -5); c.lineTo(0, 9); c.stroke(); },
  balance(c) { c.beginPath(); c.moveTo(0, -10); c.lineTo(0, 9); c.moveTo(-5, 9); c.lineTo(5, 9); c.moveTo(-10, -5); c.lineTo(10, -8); c.moveTo(-10, -5); c.lineTo(-13, 3); c.moveTo(-10, -5); c.lineTo(-7, 3); c.moveTo(10, -8); c.lineTo(7, 0); c.moveTo(10, -8); c.lineTo(13, 0); c.stroke(); c.beginPath(); c.arc(-10, 3, 3.2, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(10, 0, 3.2, 0, Math.PI); c.stroke(); },
  sound(c, on) { c.beginPath(); c.moveTo(-9, 3); c.lineTo(-9, -3); c.lineTo(-5, -3); c.lineTo(0, -8); c.lineTo(0, 8); c.lineTo(-5, 3); c.closePath(); c.stroke(); if (on) for (const r of [5, 9]) { c.beginPath(); c.arc(1, 0, r, -0.8, 0.8); c.stroke(); } else { c.beginPath(); c.moveTo(4, -4); c.lineTo(11, 4); c.moveTo(11, -4); c.lineTo(4, 4); c.stroke(); } },
};
function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

export function createUI(view) {
  const mask = () => { const canvas = document.createElement('canvas'); return { canvas, c: canvas.getContext('2d', { alpha: false }), dirty: true, rect: [-9, -9, 1, 1], alpha: 0 }; };
  const hud = mask(), trace = mask(), cap = mask();
  view.hud = hud; view.trace = trace; view.caption = cap;
  const sound = createSound();
  let h = null, tool = 'draw', plate = null, scroll = 0, spots = [], hidden = false, paused = false, speed = 1, over = null, last = '', wave = [], acc = 0, tickAcc = 0, look = null, press = null, queue = [], shown = null, mem0 = 0, known = {};
  const panel = document.getElementById('panel');

  function size(m, w, hh) { const d = view.dpr; m.canvas.width = Math.max(1, Math.round(w * d)); m.canvas.height = Math.max(1, Math.round(hh * d)); m.c.setTransform(d, 0, 0, d, 0, 0); m.c.lineCap = m.c.lineJoin = 'round'; m.c.globalCompositeOperation = 'lighter'; }
  view.onLayout = () => { size(hud, ...view.css); wave.length = 0; last = ''; place(); };
  const slim = () => view.mount.b > 90, tight = () => view.css[0] < 1000;
  function place() {
    const [w, hh] = view.css;
    trace.rect = slim() ? [14, hh - 34, w - 28, 28] : [Math.max(662, w - 368 - 420), hh - 53, Math.min(420, w - 368 - 662), 40];
    if (trace.rect[2] < 60) trace.rect = [-9, -9, 1, 1];
    size(trace, trace.rect[2], trace.rect[3]);
  }

  const owned = () => ['draw', ...['soothe', 'hum', 'lull', 'blood', 'graft', 'whisper', 'tract'].filter((g) => h.sim.mind.s.owned.includes(g))];

  // ---- lettering ----
  function text(c, str, x, y, px, { face = 'Fell', it = false, a = 1, align = 'left', track = 0 } = {}) {
    c.font = `${it ? 'italic ' : ''}${px}px ${face}, Georgia, serif`; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = gold(a); c.letterSpacing = `${track}px`;
    c.fillText(str, x, y);
    return c.measureText(str).width;
  }
  function wrap(c, str, x, y, w, px, lead, o) { c.font = `${o.it ? 'italic ' : ''}${px}px Fell, Georgia, serif`; let line = ''; for (const word of str.split(' ')) { if (c.measureText(line + word).width > w && line) { text(c, line.trim(), x, y, px, o); y += lead; line = ''; } line += word + ' '; } text(c, line.trim(), x, y, px, o); return y + lead; }
  function mark(c, name, x, y, a, k = 1, on) { c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth = 1.25; c.strokeStyle = c.fillStyle = gold(a); MARK[name](c, on); c.restore(); }
  const spot = (x, y, w, hh, go, name) => spots.push({ x, y, w, h: hh, go, name });

  function mood(s) {
    if (paused) return 'held still';
    if (s.fever > 0) return 'feverish';
    if (s.phase === 'deep') return 'deep asleep';
    if (s.phase === 'dream') return 'dreaming';
    return s.tired > 0.68 ? 'awake, heavy-eyed' : s.tired > 0.45 ? 'awake, tiring' : s.arousal > 0.6 ? 'awake, stirred' : 'awake';
  }
  function moon(c, x, y, r, f) {   // fills as it tires, wanes as it sleeps
    f = Math.max(0, Math.min(1, f));
    c.lineWidth = 1; c.strokeStyle = gold(0.75); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.fillStyle = gold(0.95); c.beginPath(); c.arc(x, y, r - 2, -Math.PI / 2, Math.PI / 2);
    c.ellipse(x, y, Math.abs(1 - 2 * f) * (r - 2), r - 2, 0, Math.PI / 2, -Math.PI / 2, f < 0.5); c.fill();
  }

  function draw() {
    const c = hud.c, [w, hh] = view.css, s = h.sim.mind.s;
    c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, hh); c.restore();
    spots = [];
    hud.dirty = true; view.veil = !!plate;
    if (hidden) { view.veil = false; return; }
    const tools = owned(), sl = slim(), base = hh - (sl ? 74 : 32), gap = sl ? Math.min(38, (w - 146) / 7) : 42;
    if (!sl) {
      text(c, 'Reverie', 24, hh - 26, 29, { it: true, a: 0.95 });
      moon(c, 135, hh - 33, 7.5, s.phase === 'wake' ? s.tired / s.bed : s.tired);
      if (!tight()) text(c, mood(s), 150, hh - 36, 13.5, { it: true, a: 0.85 });
      if (!tight()) text(c, s.nights ? `after the ${nth(s.nights)} night` : 'its first day', 150, hh - 20, 12, { a: 0.55 });
    }
    const tx = sl ? 24 : tight() ? 182 : 310;
    tools.forEach((t, q) => {
      const x = tx + q * gap, sel = t === tool && t !== 'lull', rest = t !== 'draw' && !ready(t);
      mark(c, t, x, base, rest ? 0.28 : sel ? 1 : 0.62, sl ? 0.82 : 0.86);
      if (sel) { c.fillStyle = gold(1); c.beginPath(); c.moveTo(x, base + 16); c.lineTo(x + 3, base + 19); c.lineTo(x, base + 22); c.lineTo(x - 3, base + 19); c.fill(); }
      spot(x - gap / 2, base - 20, gap, 42, () => choose(t), t);
    });
    const t = trace.rect; spot(t[0], t[1] + (sl ? 6 : 0), t[2], t[3], () => say('Every spark, summed to one line. | Hatched beneath is night.', { for: 5 }), 'trace');
    // what may be won next
    const offer = h.sim.actions().filter((a) => a.id.startsWith('win:'));
    if (offer.length) {
      const o = offer[0], f = Math.min(1, s.leaf / o.cost), can = s.leaf >= o.cost;
      const ow = sl ? w - 48 - 6 : 178, ox = sl ? 24 : w - 338, oy = sl ? 0 : hh - 34;
      if (sl) { const y = hh - 40; const tw = text(c, o.label, ox, y, 14, { it: true, a: can ? 1 : 0.75 }); text(c, can ? 'take it' : `${Math.floor(s.leaf)} of ${o.cost} leaf`, w - 24, y, 12, { a: can ? 1 : 0.6, align: 'right' }); bar(c, ox + tw + 10, y - 4, w - 24 - 96 - (ox + tw + 10), f, can); spot(12, y - 14, w - 24, 36, () => take(o), 'offer'); }
      else { text(c, o.label, ox, oy, 16, { it: true, a: can ? 1 : 0.8 }); text(c, can ? 'take it' : `${Math.floor(s.leaf)} of ${o.cost} leaf`, ox + ow, oy, 12, { a: can ? 1 : 0.6, align: 'right' }); bar(c, ox, oy + 10, ow, f, can); spot(ox - 8, oy - 20, ow + 16, 44, () => take(o), 'offer'); }
    }
    const r = w - (sl ? 24 : 34), step = sl ? 34 : 38;
    if (sl) moon(c, r - step * 2 + 2, base, 7, s.phase === 'wake' ? s.tired / s.bed : s.tired);
    spot(...(sl ? [r - step * 2 - step / 2, base - 20, step, 42] : [118, base - 20, tight() ? 36 : 130, 40]), () => say(s.phase === 'wake' ? `${cap1(mood(s))}. | The moon fills as it tires.` : `${cap1(mood(s))}. | The moon wanes as it rests.`, { for: 4 }), 'moon');
    [['journal', () => open('journal')], ['balance', () => open('balance')], ...(sl ? [] : [['sound', hush]])].forEach(([m, go], q) => { const x = r - q * step; mark(c, m, x, base, plate === m ? 1 : 0.62, sl ? 0.76 : 0.8, sound.on); spot(x - step / 2, base - 20, step, 42, go, m); });
    if (s.dreams && !sl) text(c, String(s.dreams), r + 11, base - 9, 11, { a: 0.8 });
    if (plate) { veil(c, w, hh); (plate === 'journal' ? journal : scales)(c, w, hh, s); if (sl) { const x = w - view.mount.r - 26, y = view.mount.t + 32; mark(c, 'sound', x, y, 0.7, 0.8, sound.on); spot(x - 20, y - 22, 44, 44, hush, 'sound'); text(c, paused ? 'held' : `${speed}×`, x - 38, y + 5, 15, { a: 0.75, align: 'center' }); spot(x - 60, y - 22, 40, 44, () => { if (paused) pace(1); else if (speed === 10) hold(); else pace(speed === 1 ? 3 : 10); last = ''; }, 'pace'); } }
  }
  function bar(c, x, y, w, f, on) { if (w < 10) return; c.lineWidth = 1; c.strokeStyle = gold(0.3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); c.lineWidth = on ? 2.4 : 1.8; c.strokeStyle = gold(1); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * f, y); c.stroke(); }
  function veil(c, w, hh) { const m = view.mount; c.fillStyle = 'rgb(0,0,255)'; c.fillRect(m.l, m.t, w - m.l - m.r, hh - m.t - m.b); spot(m.l, m.t, w - m.l - m.r, hh - m.t - m.b, () => open(null), 'plate'); }

  // ---- the dream journal ----
  function figure(c, path, x, y, w, hh, a = 1) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let q = 0; q < path.length; q += 2) { x0 = Math.min(x0, path[q]); x1 = Math.max(x1, path[q]); y0 = Math.min(y0, path[q + 1]); y1 = Math.max(y1, path[q + 1]); }
    const k = Math.min(w / Math.max(0.12, x1 - x0), hh / Math.max(0.12, y1 - y0)), ox = x + (w - (x1 - x0) * k) / 2, oy = y + (hh - (y1 - y0) * k) / 2, X = (q) => ox + (path[q] - x0) * k, Y = (q) => oy + (path[q + 1] - y0) * k;
    // a stroke that swells and thins like an axon, with small branches
    const n = path.length / 2;
    for (let s = 0; s < 60; s++) {
      const p = (f) => { const u = f * (n - 1), i = Math.min(n - 2, u | 0), t = u - i, g = (j) => Math.max(0, Math.min(n - 1, j)) * 2, cr = (F) => { const a0 = F(g(i - 1)), b = F(g(i)), d = F(g(i + 1)), e = F(g(i + 2)); return 0.5 * (2 * b + (d - a0) * t + (2 * a0 - 5 * b + 4 * d - e) * t * t + (3 * b - a0 - 3 * d + e) * t * t * t); }; return [cr(X), cr(Y)]; };
      const [ax, ay] = p(s / 60), [bx, by] = p((s + 1) / 60), an = Math.atan2(by - ay, bx - ax);
      c.strokeStyle = gold(a); c.lineWidth = 2.6 * (1 - s / 75); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      if (s % 7 === 3) { const sd = (s % 2 ? 1 : -1), l = 7 + (s * 37 % 9); c.lineWidth = 0.8; c.strokeStyle = gold(a * 0.7); c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax + Math.cos(an + sd * 0.5) * l * 0.6, ay + Math.sin(an + sd * 0.5) * l * 0.6, ax + Math.cos(an + sd * 0.95) * l, ay + Math.sin(an + sd * 0.95) * l); c.stroke(); }
    }
    c.fillStyle = gold(a); dot(c, X(0), Y(0), 4);
  }
  function journal(c, w, hh, s) {
    const m = view.mount, sl = slim(), px = m.l + (sl ? 16 : 54), top = m.t + (sl ? 40 : 62), list = s.journal.slice().sort((a, b) => b.no - a.no);
    text(c, 'What it dreamt', px, top, sl ? 24 : 32, { it: true });
    const held = s.imps.filter(Boolean).filter((i) => i.hold > 0.3).sort((a, b) => b.hold - a.hold);
    const cols = sl ? 2 : Math.max(2, Math.floor((w - 320) / 205)), cw = sl ? (w - m.l - m.r - 40) / 2 : 196, ch = sl ? 168 : 186, gx = px, gy = top + (sl ? 22 : 34), bottom = hh - m.b - 16;
    const rows = Math.max(1, Math.floor((bottom - gy) / ch)), pages = Math.max(1, Math.ceil(list.length / cols) - rows + 1);
    scroll = Math.max(0, Math.min(pages - 1, scroll));
    if (!list.length) wrap(c, s.nights ? 'It has slept, but nothing came back yet. Draw one stroke several times, then let it sleep.' : 'Nothing yet. Draw one stroke several times while it is awake. When it sleeps, watch for it.', px, gy + 30, sl ? w - 60 : 420, 17, 25, { it: true, a: 0.8 });
    list.slice(scroll * cols, (scroll + rows) * cols).forEach((e, q) => {
      const x = gx + (q % cols) * (cw + 9), y = gy + Math.floor(q / cols) * ch;
      c.lineWidth = 0.8; c.strokeStyle = gold(0.35); c.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 12);
      figure(c, e.path, x + 26, y + 18, cw - 52, ch - 96, 0.95);
      text(c, String(e.no), x + 9, y + 18, 11.5, { a: 0.6 });
      const long = e.title.length > (sl ? 24 : 27);
      wrap(c, e.title, x + 10, y + ch - (long ? 56 : 46), cw - 18, 14, 16, { it: true, a: 1 });
      text(c, `night ${e.night}, ${times(e.n)}`, x + 10, y + ch - 22, 11.5, { a: 0.55 });
      spot(x, y, cw, ch - 12, () => recall(e), 'entry');
    });
    if (pages > 1) { const y = hh - m.b - 22, x = sl ? w / 2 : gx + cols * (cw + 9) - 40; text(c, `${scroll + 1} / ${pages}`, x, y + 14, 12, { a: 0.6, align: 'center' }); spot(x - 60, y - 8, 60, 34, () => { scroll--; last = ''; }, 'up'); spot(x, y - 8, 60, 34, () => { scroll++; last = ''; }, 'down'); }
    if (sl) return;
    const lx = w - m.r - 208; let y = top + 4;
    text(c, 'It holds', lx, y, 18, { it: true, a: 0.9 }); y += 28;
    if (!held.length) text(c, 'nothing yet', lx, y, 14, { a: 0.5 });
    for (const i of held.slice(0, Math.floor((bottom - y) / 27))) { text(c, i.name, lx, y, 14, { a: i.own ? 1 : 0.7 }); bar(c, lx, y + 7, 160, Math.min(1, i.hold / 1.6), false); y += 27; }
  }
  function recall(e) {
    const s = h.sim.mind.s, id = Number(e.key.match(/\d+/)?.[0]), alive = s.imps.find((m) => m && m.id === id);
    open(null);
    if (!alive) { say(`${e.title}. It has since forgotten this.`); return; }
    view.shine(id);
    if (h.act('whisper', { id })) say(`You whisper: ${alive.name}`); else say(`${alive.name}: held ${Math.round(Math.min(1, alive.hold / 1.6) * 100)} parts in a hundred`);
  }

  // ---- what pushes against what ----
  function scales(c, w, hh, s) {
    const m = h.sim.metrics(), sl = slim(), mt = view.mount, top = mt.t + (sl ? 40 : 62), px = mt.l + (sl ? 16 : 54);
    text(c, 'What pushes against what', px, top, sl ? 24 : 32, { it: true });
    const { A } = h.sim.mind; let e = 0, i = 0, tiredB = 0;
    for (let q = 0; q < BORN; q++) { const r = A.rate[q] * 100; if (A.kind[q] < 2) e += r; else i += r; if (A.res[q] < 0.5) tiredB++; }
    const k = (x) => Math.max(-1, Math.min(1, x));
    const rows = [
      ['spark', 'hush', k((e / i - 2.1) * 0.9), `Each firing lights ${m.chain.toFixed(2)} more. At one it would never stop.`],
      ['use', 'blood', k((0.68 - m.energy) * 6), `${Math.round(m.energy * 100)} parts of sugar and air left in a hundred.`],
      ['waking', 'sleep', k((s.phase === 'wake' ? 1 : -1) * (0.55 - m.tired) * 1.8), s.phase === 'wake' ? `Pressure to sleep: ${Math.round(m.tired * 100)}.` : `Sleep has ${Math.round(m.tired * 100)} left to drain.`],
      ['learning', 'forgetting', k((m.memory - mem0) * 0.6), `${s.imps.filter((q) => q && q.hold > 0.4).length} impressions held. New ones wear away old.`],
      ['sprouting', 'withering', k((((s.grown ?? 0) - (known.grown ?? 0)) - ((s.lost ?? 0) - (known.lost ?? 0))) / 12), `${m.branches.toFixed(1)} branches to a cell. Idle ones die back.`],
      ['the one', 'its own pace', k((m.rate - 1.2) * 0.9), `A cell fires ${m.rate.toFixed(1)} times a second and steers for about one.`],
    ];
    const lo = sl || hh < 600, cols = sl ? 1 : lo ? 2 : 3, cw = (w - px * 2 + (sl ? 0 : 10)) / cols, avail = hh - mt.b - top - (sl ? 30 : 20), ch = lo ? Math.min(130, avail * cols / 6) : Math.min(250, avail / 2);
    rows.forEach(([a, b, t, note], q) => {
      const x = px + (q % cols) * cw, y = top + 26 + Math.floor(q / cols) * ch, cx = x + (lo ? 96 : cw / 2 - 12), cy = y + (lo ? 26 : 56), L = lo ? 58 : 92, an = -t * 0.24, dx = Math.cos(an) * L, dy = Math.sin(an) * L;
      c.strokeStyle = c.fillStyle = gold(0.95); c.lineWidth = lo ? 1.6 : 2.2; c.beginPath(); c.moveTo(cx - dx, cy - dy); c.quadraticCurveTo(cx, cy - 6, cx + dx, cy + dy); c.stroke();
      c.lineWidth = 1.2; c.beginPath(); c.moveTo(cx, cy - 8); c.lineTo(cx, cy + (lo ? 32 : 62)); c.moveTo(cx - 14, cy + (lo ? 32 : 62)); c.lineTo(cx + 14, cy + (lo ? 32 : 62)); c.stroke(); dot(c, cx, cy - 8, 2.6);
      for (const [sx, sy, on] of [[cx - dx, cy - dy, t > 0], [cx + dx, cy + dy, t < 0]]) { const d = lo ? 16 : 30, r = lo ? 11 : 18; c.lineWidth = 0.8; c.strokeStyle = gold(0.7); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - r, sy + d); c.moveTo(sx, sy); c.lineTo(sx + r, sy + d); c.stroke(); c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx - r - 2, sy + d); c.quadraticCurveTo(sx, sy + d + r * 0.75, sx + r + 2, sy + d); c.stroke(); if (on) { const z = (lo ? 3 : 5) * (0.5 + Math.abs(t)); dot(c, sx, sy + d - z + 3, z); } }
      if (lo) { text(c, `${a}, ${b}`, x + 196, y + 26, 15, { it: true }); wrap(c, note, x + 196, y + 45, cw - 200, 12, 15, { a: 0.65 }); } else { text(c, a, cx - L, y + 158 - 14, 17, { it: true, align: 'center' }); text(c, b, cx + L, y + 158 - 14, 17, { it: true, align: 'center' }); wrap(c, note, x + 16, y + 176, cw - 50, 13.5, 18, { a: 0.65 }); }
    });
  }
  function hold() { paused = !paused; h.setSpeed(paused ? 0 : speed); }
  function pace(k) { speed = k; paused = false; h.setSpeed(k); }
  function hush() { sound.toggle(); last = ''; }
  function open(p) { plate = plate === p ? null : p; scroll = 0; last = ''; }

  // ---- one line of speech at a time ----
  function say(str, { x = null, y = null, for: secs = 5, keep = null, soft = false } = {}) {
    if (soft && (shown || queue.length)) return;
    const it = { str, x, y, secs, keep };
    if (keep) { shown = null; queue = []; }
    if (queue.length < 3) queue.push(it);
  }
  function speak(dt) {
    if (!shown && queue.length) { shown = queue.shift(); shown.t = 0; letter(shown); }
    if (!shown) { cap.alpha = 0; return; }
    shown.t += dt * (queue.length ? 1.8 : 1);
    if (shown.keep) { const s = shown.keep(); if (s === null) { shown.t = Math.max(shown.t, shown.secs - 0.6); shown.keep = null; } else { if (s !== shown.str) { shown.str = s; letter(shown); } shown.t = Math.min(shown.t, 1); } }
    cap.alpha = Math.min(1, shown.t / 0.5, (shown.secs - shown.t) / 0.6);
    if (shown.t >= shown.secs) { shown = null; cap.alpha = 0; }
    if (hidden || plate) cap.alpha = 0;
  }
  function letter(l) {
    const px = slim() ? 15 : 18, [w] = view.css, m = view.mount, c = cap.c;
    c.font = `italic ${px}px Fell, Georgia, serif`;
    const lines = [], max = Math.min(w - 60, 560); let line = '';
    for (const word of l.str.split(' ')) { if (word === '|' || (line && c.measureText(line + word).width > max)) { lines.push(line.trim()); line = ''; } if (word !== '|') line += word + ' '; }
    lines.push(line.trim());
    const tw = Math.max(...lines.map((q) => c.measureText(q).width)), W2 = Math.ceil(tw + 70), H2 = lines.length * (px + 7) + 34;
    size(cap, W2, H2);
    const cx = l.x ?? w / 2, cy = l.y ?? view.css[1] - m.b - H2 / 2 - 6;
    cap.rect = [Math.max(m.l + 2, Math.min(w - m.r - W2 - 2, cx - W2 / 2)), Math.max(m.t + 2, Math.min(view.css[1] - m.b - H2 - 2, cy - H2 / 2)), W2, H2];
    cap.c.filter = `blur(${8 * view.dpr}px)`; cap.c.fillStyle = 'rgb(0,0,245)'; cap.c.fillRect(14, 11, W2 - 28, H2 - 22); cap.c.filter = 'none';
    lines.forEach((q, i) => text(cap.c, q, W2 / 2, 17 + px * 0.8 + i * (px + 7), px, { it: true, align: 'center' }));
    cap.dirty = true;
  }

  // ---- the line it draws of itself ----
  let spikes0 = -1;
  function pulse() {
    const s = h.sim.mind.s, w = trace.rect[2], hh = trace.rect[3], n = Math.floor(w / 1.5);
    if (h.catchup || spikes0 < 0) { spikes0 = h.catchup ? -1 : s.spikes; return; }
    wave.push([Math.max(0, s.spikes - spikes0) / Math.max(1, speed), s.deep, s.dream]); spikes0 = s.spikes;
    while (wave.length > n) wave.shift();
    const c = trace.c; c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, hh); c.restore();
    if (hidden) { trace.dirty = true; return; }
    const y = (v) => hh - 5 - Math.min(1, Math.sqrt(v / 190)) * (hh - 9), x = (q) => w - (wave.length - q) * 1.5;
    c.lineWidth = 0.7; c.strokeStyle = gold(0.28); c.beginPath(); c.moveTo(0, hh - 3); c.lineTo(w, hh - 3); c.stroke();
    // night is ruled below the line
    for (let q = 0; q < wave.length; q += 3) { const d = wave[q][1] + wave[q][2]; if (d > 0.4) { c.strokeStyle = gold(wave[q][2] > 0.5 ? 0.75 : 0.4); c.beginPath(); c.moveTo(x(q), hh - 3); c.lineTo(x(q) + 2.5, hh); c.stroke(); } }
    c.lineWidth = 1.15; c.strokeStyle = gold(0.92); c.beginPath(); wave.forEach((v, q) => c.lineTo(x(q), y((v[0] + (wave[q - 1]?.[0] ?? v[0]) + (wave[q + 1]?.[0] ?? v[0])) / 3))); c.stroke();
    trace.dirty = true;
  }

  // ---- the hand ----
  const ready = (id) => (h.sim.mind.s.rest[id] ?? 0) <= h.sim.mind.s.t;
  function choose(t) {
    if (t === 'lull') { const was = h.sim.mind.s.phase; if (h.act('lull')) say(was === 'wake' ? 'You lay it down to sleep.' : 'You call it back.'); else say(was === 'wake' ? 'It is not tired enough yet.' : 'It has only just turned over.'); last = ''; return; }
    tool = t; view.starts = t === 'whisper'; say(HINT[t], { for: 3.5 }); last = '';
  }
  function take(o) {
    const g = GIFTS.find((q) => 'win:' + q.id === o.id);
    if (h.act(o.id)) { sound.gift(); say(`${g.label}. | ${g.text}`, { for: 7 }); if (['soothe', 'hum', 'blood', 'graft', 'whisper', 'tract'].includes(g.id)) { tool = g.id; view.starts = g.id === 'whisper'; } last = ''; } else say(`${g.label}. | ${g.text} | It costs ${g.cost} leaf, shed by every wave and dream.`, { for: 7 });
  }
  const KIND = { [PYRAMID]: 'A pyramidal cell', [STELLATE]: 'A stellate cell', [BASKET]: 'A basket cell', [FAN]: 'A fan cell' };
  function describe(i) {
    const { s, A, mem } = h.sim.mind, age = s.t - A.last[i], c = h.sim.mind.pat[i];
    const doing = age < 6 ? 'firing now' : A.calm[c] > 0.15 ? 'soothed' : A.en[c] < 0.4 ? 'short of blood' : A.v[i] < -0.25 ? 'hushed by a neighbour' : age < 40 ? 'spent, recovering' : s.phase === 'deep' ? 'asleep' : 'waiting';
    const of = [];
    for (let q = i * 8; q < i * 8 + 8; q++) { const code = mem[q]; if (code < 0) break; if (code < 192) { const m = s.imps[(code / 8) | 0]; if (m && !of.includes(m.name)) of.push(m.name); } }
    const r = A.rate[i] * 100;
    return `${i >= BORN ? 'A fan cell you grafted' : KIND[A.kind[i]]}, ${doing}. | ${A.kind[i] < 2 ? 'It rouses' : 'It hushes'} ${A.nOut[i]} others, ${r < 0.15 ? 'and rarely fires' : `${r.toFixed(1)} times a second`}.${of.length ? ` | Part of ${of.slice(0, 2).join(' and ')}.` : ''}`;
  }
  function inspect(x, y) {
    const { s } = h.sim.mind;
    for (const id of ['lamp', 'pendulum']) {
      if (!s[id]) continue;
      const [gx, gy] = view.fromSim(s[id].x, s[id].y), g = GIFTS.find((q) => q.id === id);
      if (Math.hypot(gx - x, gy - y) < (id === 'lamp' ? 0.02 : 0.065) * view.map.s) { look = null; say(`${g.label}. | ${g.text}`, { x: gx, y: gy + (gy > view.css[1] * 0.62 ? -84 : 84), for: 7 }); return; }
    }
    const c = view.pick(x, y);
    if (!c) { look = null; return; }
    look = { i: c.i, until: performance.now() + 9000 };
    const [cx, cy] = [c.x * view.map.s + view.map.ox, c.y * view.map.s + view.map.oy];
    say(describe(c.i), { x: cx, y: cy + (cy > view.css[1] * 0.62 ? -74 : 74), for: 9, keep: () => (look && look.i === c.i && performance.now() < look.until ? describe(c.i) : null) });
  }

  const hit = (x, y) => { for (let q = spots.length - 1; q >= 0; q--) { const p = spots[q]; if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p; } return null; };
  function down(e) {
    sound.wake();
    const x = e.clientX, y = e.clientY;
    if (hidden) { hidden = false; last = ''; return; }
    const p = hit(x, y);
    if (p) { if (p.name === 'plate' || p.name === 'entry') { press = { x, y, plate: p, moved: 0, s0: scroll }; panel.setPointerCapture(e.pointerId); } else { look = null; p.go(); } last = ''; return; }
    const m = view.mount;
    if (plate || x < m.l || x > view.css[0] - m.r || y < m.t || y > view.css[1] - m.b) return;
    panel.setPointerCapture(e.pointerId);
    view.point(x, y);
    const at = view.toWorld(x, y);
    press = { x, y, at, t: performance.now(), moved: 0, id: e.pointerId };
    if (tool === 'draw') press.live = h.act('stroke', { ...at, open: 1 });
    else if (tool === 'soothe') apply(at);
  }
  function move(e) {
    const x = e.clientX, y = e.clientY;
    view.point(x, y);
    const p = hit(x, y), name = p && !['plate', 'entry'].includes(p.name) ? p.name : null;
    panel.style.cursor = p && p.name !== 'plate' ? 'pointer' : 'default';
    if (name !== over) { over = name; if (name && HINT[name] && e.pointerType === 'mouse' && !press) say(name === 'lull' ? (h.sim.mind.s.phase === 'wake' ? 'Let it sleep' : 'Wake it') : GIFTS.find((g) => g.id === name)?.label ?? 'Draw', { for: 1.6, soft: true }); }
    if (!press) return;
    press.moved = Math.max(press.moved, Math.hypot(x - press.x, y - press.y));
    if (press.plate) { const s1 = Math.round(press.s0 - (y - press.y) / 120); if (s1 !== scroll) { scroll = s1; last = ''; } return; }
    const at = view.toWorld(x, y);
    if (tool === 'draw') { if (press.live) for (const q of e.getCoalescedEvents?.() ?? [e]) h.act('stroke', { ...view.toWorld(q.clientX, q.clientY), more: 1 }); }
    else if (tool === 'soothe') apply(at);
    else if (tool === 'tract' && press.moved > 8) view.thread = [...view.toPanel(press.x, press.y), ...view.toPanel(x, y)];
  }
  function apply(at) { if (h.act(tool, at)) { sound.touch(at.x, at.y); last = ''; return true; } return false; }
  function up(e) {
    if (!press) return;
    const p = press, at = view.toWorld(e.clientX, e.clientY); press = null; view.thread = null;
    if (p.plate) { if (p.moved < 8) p.plate.go(); last = ''; return; }
    if (p.live) h.act('stroke', { end: 1 });
    if (tool === 'draw') { if (p.moved < 8) { inspect(p.x, p.y); sound.touch(at.x, at.y); } return; }
    if (tool === 'soothe') return;
    if (tool === 'tract') { if (p.moved < 12) inspect(p.x, p.y); else if (!h.act('tract', { ...p.at, x2: at.x, y2: at.y })) say(ready('tract') ? 'Too short, or there is no room there.' : 'The last nerve is still growing.'); last = ''; return; }
    if (!apply(at)) { if (tool === 'graft' && ready(tool)) say('There is room for no more.'); else if (ready(tool) && tool !== 'whisper') say('Not there.'); else if (tool === 'whisper') say('No memory begins here. The rings mark where they do.'); else say('Not again so soon.'); }
  }
  function key(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); hold(); } else if ('123'.includes(k)) { pace([1, 3, 10][k - 1]); say(['Its own pace.', 'Three times as fast.', 'Ten times as fast.'][k - 1], { for: 1.8 }); } else if (k === 'h') hidden = !hidden; else if (k === 'm') { sound.toggle(); say(sound.on ? 'Sound on.' : 'Sound off.', { for: 1.5 }); } else if (k === 'j') open('journal'); else if (k === 'b') open('balance'); else if (k === 'escape') { plate = null; look = null; } else return;
    last = '';
  }

  // ---- events worth a word ----
  const told = {};
  const once = (k, str, o) => { if (told[k]) return false; told[k] = 1; say(str, o); return true; };
  const cap1 = (x) => x[0].toUpperCase() + x.slice(1);
  const where = (path) => { const q = Math.floor(path.length / 4) * 2, [x, y] = view.fromSim(path[q], path[q + 1]); return { x, y: Math.min(view.css[1] - view.mount.b - 50, y + 44) }; };
  function events(ev) {
    for (const e of ev) {
      sound.event(e);
      if (e.id && ['dream', 'blend', 'replay', 'recall'].includes(e.type)) view.shine(e.id);
      if (e.type === 'dream' || e.type === 'blend') { say(e.type === 'blend' ? `A dream: | ${e.title}` : `It dreams: ${e.title}`, { ...where(e.path), for: 6 }); last = ''; } else if (e.type === 'replay') say(e.title, { ...where(e.path), for: 2.6, soft: true });
      else if (e.type === 'recall') { const m = h.sim.mind.s.imps.find((q) => q && q.id === e.id); if (m) say(`It finishes the thought: ${e.name}`, { ...where(m.pts), for: 3.5, soft: true }); } else if (e.type === 'learned') say(e.own ? `It will remember ${e.name}.` : `It has come to know ${e.name}.`, { for: 5 });
      else if (e.type === 'forgotten') say(`${cap1(e.name)} is gone.`, { for: 4, soft: true });
      else if (e.type === 'visitor') once('v' + e.name, `Something from outside: ${e.name}.`, { ...where(e.pts), for: 4, soft: true });
      else if (e.type === 'sleep') { say(e.night === 1 ? 'It falls asleep. Watch for what you showed it.' : 'It falls asleep.', { for: e.night === 1 ? 6 : 3 }); last = ''; } else if (e.type === 'wake') { say('It wakes.', { for: 2.5, soft: true }); last = ''; } else if (e.type === 'roused') say('It wakes too soon, still tired.', { for: 5 });
      else if (e.type === 'storm') say('A storm: everything firing at once.', { for: 3, soft: true });
      else if (e.type === 'round') once('round', 'A thought going round and round.', { for: 3.5, soft: true });
      else if (e.type === 'lamp') once('lamp', 'The Lamplighter fires.', { for: 3, soft: true });
    }
  }

  function bind(host) {
    h = host;
    panel.addEventListener('pointerdown', down); panel.addEventListener('pointermove', move); panel.addEventListener('pointerup', up); panel.addEventListener('pointercancel', up);
    panel.addEventListener('wheel', (e) => { if (plate === 'journal') { scroll += Math.sign(e.deltaY); last = ''; } }, { passive: true });
    panel.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', key);
    if (!h.sim.mind.s.owned.length && !h.sim.mind.s.nights) say(HINT.draw, { for: 8 });
    speed = h.speed;
  }
  let slow = 0;
  function frame(host, { dt }) {
    h ??= host;
    const s = h.sim.mind.s;
    if (h.catchup && h.catchup.total > 60) { if (!shown) say('It went on without you.', { for: 4 }); }
    if (look && performance.now() > look.until) look = null;
    view.sel = look ? look.i : -1;
    speak(dt);
    acc += dt; tickAcc += dt; slow += dt;
    if (tickAcc > 0.12 && !paused) { tickAcc = 0; pulse(); }
    if (slow > 40) { slow = 0; mem0 = h.sim.metrics().memory; known = { grown: s.grown, lost: s.lost }; }
    if (tool === 'soothe' && press && !press.plate) apply(press.w ?? press.at);
    if (acc < 0.25 && last) return;
    acc = 0;
    // redraw the lettering only when what it says has changed
    const o = h.sim.actions().find((a) => a.id.startsWith('win:'));
    const now = [mood(s), s.nights, tool, plate, scroll, hidden, s.owned.length, s.dreams, sound.on, o && Math.round(Math.min(1, s.leaf / o.cost) * 60), Math.round(s.tired * 24), owned().map((t) => +ready(t)).join(''), plate === 'balance' ? performance.now() / 1000 | 0 : 0].join();
    if (now !== last) { last = now; draw(); }
    sound.breathe(s, h.sim.mind);
  }
  view.onLayout();
  return { frame, events, bind };
}
