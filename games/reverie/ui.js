// Input and lettering. Everything is drawn into small masks that the view inlays in gold: red = leaf, green = cut, blue = veil.
import { GIFTS, BORN, W, FULL, CROSS, PYRAMID, STELLATE, BASKET, FAN, NUCLEI, meta, pointAt, gildCost } from './sim.js';
import { createSound } from './sound.js';

const TAU = Math.PI * 2;
const gold = (a = 1) => `rgb(${Math.round(255 * a)},0,0)`;
const HINT = {
  draw: 'Draw on it. Repeat a stroke and it will remember.', gild: 'Touch a line it knows well, to lay solid leaf along it.', soothe: 'Lay a palm somewhere and it quiets.', hum: 'Touch where the tone should sit.',
  lull: 'Sleep', blood: 'Touch where blood should go.', graft: 'Touch where the fan cell should grow.', whisper: 'Touch the start of a memory.', tract: 'Drag from one place to another.',
};
const NTH = ['no', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const nth = (n) => NTH[n] ?? `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const LABEL = { draw: 'Draw', journal: 'Dreams', balance: 'Balance', sound: 'Sound', minds: 'Minds', ...Object.fromEntries(GIFTS.map((g) => [g.id, g.label])) };
const WORLDS = { home: { title: 'The first mind', desc: 'Where the hand began.', name: 'Reverie' }, octopus: { ...meta.worlds.octopus, name: 'The Octopus' }, bird: { ...meta.worlds.bird, name: 'The Songbird' } };
const ARM = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'], CALLS = ['tee', 'zu', 'ri', 'kiu', 'wit', 'cho', 'la'];
const LESSON = [0.60, 0.40, 0.68, 0.33, 0.77, 0.33, 0.85, 0.42, 0.93, 0.51, 1.03, 0.55, 1.13, 0.50, 1.20, 0.41];   // the line it is first asked to follow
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
  gild(c) { c.beginPath(); c.moveTo(-10, 6); c.bezierCurveTo(-4, -9, 3, 10, 10, -5); c.stroke(); c.lineWidth *= 2.6; c.beginPath(); c.moveTo(-10, 6); c.bezierCurveTo(-7, -1.5, -3.8, -0.6, -0.2, 0.8); c.stroke(); for (const [x, y] of [[6, 6], [9, 3], [3, 9]]) dot(c, x, y, 0.9); },
  minds(c) { MARK.home(c, 0.42, -7, 5); MARK.octopus(c, 0.42, 7, 5); MARK.bird(c, 0.42, 0, -6); },
  home(c, k = 1, x = 0, y = 0) { c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth /= Math.sqrt(k); c.beginPath(); c.moveTo(0, 13); c.quadraticCurveTo(-1.5, 4, 0, -2); for (const [a, b, q, r] of [[-3, -6, -11, -8], [-2, -9, -5, -13], [3, -7, 10, -10], [1, -9, 3, -14], [-6, -2, -12, 0], [6, -3, 12, -2]]) { c.moveTo(0, -1); c.quadraticCurveTo(a, b, q, r); } c.stroke(); dot(c, 0, 0, 2.2); c.restore(); },
  octopus(c, k = 1, x = 0, y = 0) { c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth /= Math.sqrt(k); c.beginPath(); for (let q = 0; q < 8; q++) { const a = q / 8 * TAU + 0.3, u = Math.cos(a), v = Math.sin(a), d = 1; c.moveTo(u * 4, v * 4); c.bezierCurveTo(u * 9 - v * 3 * d, v * 9 + u * 3 * d, u * 12 + v * 3 * d, v * 12 - u * 3 * d, u * 13 - v * 4 * d, v * 13 + u * 4 * d); } c.stroke(); dot(c, 0, 0, 3.4); c.restore(); },
  bird(c, k = 1, x = 0, y = 0) { c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth /= Math.sqrt(k); c.beginPath(); c.moveTo(-14, 4); c.quadraticCurveTo(-5, 3, -1, -4); c.quadraticCurveTo(2, -10, 7, -8); c.lineTo(13, -6); c.lineTo(8, -4); c.quadraticCurveTo(8, 5, -1, 7); c.quadraticCurveTo(-6, 7, -14, 4); c.moveTo(-2, 1); c.quadraticCurveTo(-7, 0, -10, -5); c.moveTo(1, 7); c.lineTo(0, 13); c.moveTo(4, 6); c.lineTo(4, 13); c.stroke(); dot(c, 6, -5.6, 1); c.restore(); },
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
  let h = null, page = null, cargo = null, leaving = null, avoid = null, sings = '', singsT = 0, nightly = new Map(), tool = 'draw', plate = null, scroll = 0, spots = [], hidden = false, paused = false, speed = 1, over = null, last = '', wave = [], acc = 0, tickAcc = 0, look = null, press = null, queue = [], shown = null, mem0 = 0, known = {};
  const panel = document.getElementById('panel');

  function size(m, w, hh) { const d = view.dpr; m.canvas.width = Math.max(1, Math.round(w * d)); m.canvas.height = Math.max(1, Math.round(hh * d)); m.c.setTransform(d, 0, 0, d, 0, 0); m.c.lineCap = m.c.lineJoin = 'round'; m.c.globalCompositeOperation = 'lighter'; }
  // the lettering keeps to the foot until a plate opens
  let whole = false;
  function sheet() { const [w, hh] = view.css, d = view.dpr, H = Math.round(hh * d), n = whole ? H : Math.min(H, Math.ceil(view.mount.b * d)), y = (H - n) / d; size(hud, w, n / d); hud.c.translate(0, -y); hud.rect = [0, y, hud.canvas.width / d, n / d]; }
  view.onLayout = () => { sheet(); wave.length = 0; last = ''; place(); };
  const slim = () => view.mount.b > 90, tight = () => view.css[0] < 1000;
  const owned = () => ['draw', ...['soothe', 'hum', 'lull', 'blood', 'graft', 'whisper', 'tract', 'gild'].filter((g) => h.sim.mind.s.owned.includes(g))];
  const free = () => h.sim.mind.s.owned.includes('drift');
  let toolX = 310, laid = 0;
  function place() {
    const [w, hh] = view.css, from = Math.max(662, toolX + (h ? owned().length : 1) * 46 + 6), to = w - 388 - (h && free() ? 46 : 0);
    trace.rect = slim() ? [14, hh - 25, w - 28, 21] : [Math.max(from, to - 400), hh - 53, Math.min(400, to - from), 40];
    if (trace.rect[2] < 60) trace.rect = [-9, -9, 1, 1];
    size(trace, trace.rect[2], trace.rect[3]);
  }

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
    if (s.world === 'bird' && sings) return `sings ${sings}`;
    if (s.phase === 'deep') return 'deep asleep';
    if (s.phase === 'dream') return 'dreaming';
    const out = s.arms.filter((a) => a.phase !== 'wake').length;
    if (out) return `awake, ${out === 1 ? 'one arm' : `${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'all'][out]} arms`} asleep`;
    if (s.deaf) return 'awake, mind elsewhere';
    if (s.bored > 0.3) return 'awake, used to this';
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
    if (whole !== (!!plate && !hidden)) { whole = !whole; sheet(); }
    c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, hh); c.restore();
    spots = [];
    hud.dirty = true; view.veil = !!plate;
    if (hidden) { view.veil = false; return; }
    const tools = owned(), sl = slim(), base = hh - (sl ? 96 : 40), n = tools.length, gap = sl ? Math.min(44, (w - 20) / n) : 46, ly = base + (sl ? 21 : 26);
    const tag = (str, x, on) => text(c, str, x, ly, sl ? 10.5 : 11.5, { a: on ? 1 : 0.62, align: 'center' });
    const own = WORLDS[s.world].name;
    if (!sl) {
      const tw = Math.ceil(text(c, own, 24, hh - 26, 29, { it: true, a: 0.95 })), mx = 24 + tw + 20;
      moon(c, mx, hh - 33, 7.5, s.phase === 'wake' ? s.tired / s.bed : s.tired);
      if (!tight()) text(c, mood(s), mx + 15, hh - 36, 13.5, { it: true, a: 0.85 });
      if (!tight()) text(c, s.nights ? `after the ${nth(s.nights)} night` : 'its first day', mx + 15, hh - 20, 12, { a: 0.6 });
      spot(mx - 16, base - 14, tight() ? 32 : 170, 44, () => say(`${cap1(mood(s))}. | ${s.phase === 'wake' ? 'The moon fills as it tires.' : 'The moon wanes as it rests.'}`, { for: 4 }), 'moon');
      const to = mx + (tight() ? 46 : 196); if (to !== toolX || n !== laid) { toolX = to; laid = n; place(); }
    }
    const tx = sl ? (n > 7 ? 10 + gap / 2 : 30) : toolX;
    tools.forEach((t, q) => {
      const x = tx + q * gap, sel = t === tool && t !== 'lull', rest = t !== 'draw' && !ready(t);
      mark(c, t, x, base, rest ? 0.28 : sel ? 1 : 0.62, sl ? 0.82 : 0.86);
      if (!sl || gap > 40 || sel) tag(t === 'lull' && s.phase !== 'wake' ? 'Rouse' : t === 'lamp' ? 'Lamp' : LABEL[t], Math.max(x, sl ? 24 : 0), sel);
      if (sel) { c.lineWidth = 1; c.strokeStyle = gold(0.9); c.beginPath(); c.moveTo(x - 9, base - 17); c.lineTo(x + 9, base - 17); c.stroke(); }
      spot(x - gap / 2, base - 20, gap, 46, () => choose(t), t);
    });
    const t = trace.rect; spot(t[0], t[1], t[2], t[3], () => say('Every spark, summed to one line. | Hatched beneath is night.', { for: 5 }), 'trace');
    const r = w - (sl ? 24 : 34), step = sl ? 40 : 46, by = sl ? hh - 47 : base;
    // what may be won next
    const offer = h.sim.actions().filter((a) => a.id.startsWith('win:'));
    if (offer.length) {
      const o = offer[0], f = Math.min(1, s.leaf / o.cost), can = s.leaf >= o.cost, price = can ? 'take it' : `${Math.floor(s.leaf)} of ${o.cost}${o.label.length > 11 ? '' : ' leaf'}`;
      const ow = sl ? w - 24 - 14 - step * (free() ? 4 : 3) : 170, ox = sl ? 22 : w - 338 - (free() ? 46 : 0), oy = sl ? hh - 48 : hh - 36;
      text(c, o.label, ox, oy, sl ? 14 : 16, { it: true, a: can ? 1 : 0.8 }); text(c, price, ox + ow, oy, 12, { a: can ? 1 : 0.65, align: 'right' }); bar(c, ox, oy + 10, ow, f, can);
      spot(ox - 8, oy - 20, ow + 16, 40, () => take(o), 'offer');
    } else text(c, `${Math.floor(s.leaf)} leaf`, sl ? 22 : w - 168 - (free() ? 46 : 0), sl ? hh - 42 : hh - 30, 14, { it: true, a: 0.8, align: sl ? 'left' : 'right' });
    if (sl) { const x = r - step * (free() ? 3 : 2); moon(c, x, by, 7, s.phase === 'wake' ? s.tired / s.bed : s.tired); spot(x - step / 2, by - 20, step, 40, () => say(`${cap1(mood(s))}. | ${s.phase === 'wake' ? 'The moon fills as it tires.' : 'The moon wanes as it rests.'}`, { for: 4 }), 'moon'); }
    const side = [['journal', () => open('journal')], ['balance', () => open('balance')], ...(free() ? [['minds', () => { cargo = null; open('minds'); }]] : []), ...(sl ? [] : [['sound', hush]])];
    side.forEach(([m, go], q) => { const x = r - q * step - (sl ? 0 : 4); mark(c, m, x, by, plate === m ? 1 : 0.62, sl ? 0.76 : 0.8, sound.on); if (!sl) tag(LABEL[m], x, plate === m); spot(x - step / 2, by - 20, step, sl ? 40 : 46, go, m); });
    if (s.dreams && !sl) text(c, String(s.dreams), r + 9, base - 9, 11, { a: 0.8 });
    if (plate) {
      veil(c, w, hh);
      ({ journal, balance: scales, page: leaflet, minds })[plate](c, w, hh, s);
      if (sl) { const x = w - view.mount.r - 26, y = view.mount.t + 32; mark(c, 'sound', x, y, 0.7, 0.8, sound.on); spot(x - 20, y - 22, 44, 44, hush, 'sound'); text(c, paused ? 'held' : `${speed}×`, x - 38, y + 5, 15, { a: 0.75, align: 'center' }); spot(x - 60, y - 22, 40, 44, () => { if (paused) pace(1); else if (speed === 10) hold(); else pace(speed === 1 ? 3 : 10); last = ''; }, 'pace'); }
    }
  }
  function bar(c, x, y, w, f, on) { if (w < 10) return; c.lineWidth = 1; c.strokeStyle = gold(0.3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); c.lineWidth = on ? 2.4 : 1.8; c.strokeStyle = gold(1); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * f, y); c.stroke(); }
  function veil(c, w, hh) { const m = view.mount; c.fillStyle = 'rgb(0,0,255)'; c.fillRect(m.l, m.t, w - m.l - m.r, hh - m.t - m.b); spot(m.l, m.t, w - m.l - m.r, hh - m.t - m.b, () => open(null), 'plate'); }

  // ---- the dream journal ----
  const along = (p, f) => { const n = p.length / 2, u = f * (n - 1), i = Math.min(n - 2, u | 0), t = u - i, g = (j, a) => p[Math.max(0, Math.min(n - 1, j)) * 2 + a]; return [0, 1].map((a) => { const w = g(i - 1, a), b = g(i, a), d = g(i + 1, a), e = g(i + 2, a); return 0.5 * (2 * b + (d - w) * t + (2 * w - 5 * b + 4 * d - e) * t * t + (3 * b - w - 3 * d + e) * t * t * t); }); };
  function figure(c, path, x, y, w, hh, a = 1, was = null) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    if (was) for (let q = 0; q < was.length; q += 2) { x0 = Math.min(x0, was[q]); x1 = Math.max(x1, was[q]); y0 = Math.min(y0, was[q + 1]); y1 = Math.max(y1, was[q + 1]); }
    for (let q = 0; q < path.length; q += 2) { x0 = Math.min(x0, path[q]); x1 = Math.max(x1, path[q]); y0 = Math.min(y0, path[q + 1]); y1 = Math.max(y1, path[q + 1]); }
    const k0 = Math.min(w / Math.max(0.12, x1 - x0), hh / Math.max(0.12, y1 - y0)), ox = x + (w - (x1 - x0) * k0) / 2, oy = y + (hh - (y1 - y0) * k0) / 2;
    if (was) { c.lineWidth = 1; c.strokeStyle = gold(a * 0.5); c.setLineDash([1, 4]); c.beginPath(); for (let k = 0; k <= 50; k++) { const [u, v] = along(was, k / 50); c.lineTo(ox + (u - x0) * k0, oy + (v - y0) * k0); } c.stroke(); c.setLineDash([]); dot(c, ox + (was[0] - x0) * k0, oy + (was[1] - y0) * k0, 1.8); }
    // a stroke that swells and thins like an axon, with small branches
    const p = (f) => { const [u, v] = along(path, f); return [ox + (u - x0) * k0, oy + (v - y0) * k0]; };
    for (let s = 0; s < 60; s++) {
      const [ax, ay] = p(s / 60), [bx, by] = p((s + 1) / 60), an = Math.atan2(by - ay, bx - ax);
      c.strokeStyle = gold(a); c.lineWidth = 2.6 * (1 - s / 75); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      if (s % 7 === 3) { const sd = (s % 2 ? 1 : -1), l = 7 + (s * 37 % 9); c.lineWidth = 0.8; c.strokeStyle = gold(a * 0.7); c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax + Math.cos(an + sd * 0.5) * l * 0.6, ay + Math.sin(an + sd * 0.5) * l * 0.6, ax + Math.cos(an + sd * 0.95) * l, ay + Math.sin(an + sd * 0.95) * l); c.stroke(); }
    }
    c.fillStyle = gold(a); dot(c, ...p(0), 4);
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
      figure(c, e.path, x + 26, y + 18, cw - 52, ch - 96, 0.95, e.was);
      text(c, String(e.no), x + 9, y + 18, 11.5, { a: 0.6 });
      const long = e.title.length > (sl ? 24 : 27);
      wrap(c, e.title, x + 10, y + ch - (long ? 56 : 46), cw - 18, 14, 16, { it: true, a: 1 });
      text(c, `${e.own ? 'yours, ' : ''}night ${e.night}, ${times(e.n)}`, x + 10, y + ch - 22, 11.5, { a: 0.6 });
      if (e.world && e.world !== 'home') mark(c, e.world, x + cw - 18, y + 16, 0.6, 0.5);
      spot(x, y, cw, ch - 12, () => { page = e; open('page'); }, 'entry');
    });
    if (pages > 1) { const y = hh - m.b - 22, x = sl ? w / 2 : gx + cols * (cw + 9) - 40; text(c, `${scroll + 1} / ${pages}`, x, y + 14, 12, { a: 0.6, align: 'center' }); spot(x - 60, y - 8, 60, 34, () => { scroll--; last = ''; }, 'up'); spot(x, y - 8, 60, 34, () => { scroll++; last = ''; }, 'down'); }
    if (sl) return;
    const lx = w - m.r - 208; let y = top + 4;
    text(c, 'It holds', lx, y, 18, { it: true, a: 0.9 }); y += 28;
    if (!held.length) text(c, 'nothing yet', lx, y, 14, { a: 0.5 });
    for (const i of held.slice(0, Math.floor((bottom - y) / 27))) { text(c, i.name, lx, y, 14, { a: i.own ? 1 : 0.7 }); bar(c, lx, y + 7, 160, Math.min(1, i.hold / FULL), false); if (i.gilt) dot(c, lx - 9, y - 4, 2); y += 27; }
  }
  // how far a dream strayed from what was shown
  function strayed(e) {
    if (!e.was) return '';
    let d = 0; const n = e.path.length / 2;
    for (let q = 0; q < n; q++) { let b = 9; for (let k = 0; k <= 40; k++) { const [x, y] = pointAt(e.was, k / 40); b = Math.min(b, Math.hypot(x - e.path[q * 2], y - e.path[q * 2 + 1])); } d += b / n; }
    return d < 0.022 ? 'nearly as it was shown' : d < 0.045 ? 'a little bent' : 'much changed';
  }
  const alive = (e) => { const id = Number(e.key.match(/\d+/)?.[0]); return e.world === h.sim.mind.s.world && e.kind !== 'song' ? h.sim.mind.s.imps.find((m) => m && m.id === id) : null; };
  function button(c, str, x, y, go, name, on = true) { const w = text(c, str, x + 14, y, 16, { it: true, a: on ? 1 : 0.5 }); c.lineWidth = 0.9; c.strokeStyle = gold(on ? 0.75 : 0.3); c.strokeRect(x + 0.5, y - 20.5, w + 28, 31); spot(x - 4, y - 28, w + 36, 46, go, name); return x + w + 44; }
  // one dream, large, over the line it came from
  function leaflet(c, w, hh, s) {
    const e = page, m = view.mount, sl = slim(), px = m.l + (sl ? 18 : 54), top = m.t + (sl ? 44 : 62), fw = Math.min(w - px * 2, 640), fh = Math.min(hh - m.b - top - (sl ? 190 : 170), 380);
    text(c, e.title, px, top, sl ? 22 : 32, { it: true });
    text(c, `${e.kind === 'song' ? 'a song' : e.own ? 'yours' : 'from outside'}, dreamt ${times(e.n)} since night ${e.night}`, px, top + 24, 14, { a: 0.7 });
    if (e.kind === 'song') for (const [x, y, r] of NUCLEI) { c.lineWidth = 0.7; c.strokeStyle = gold(0.25); const k = Math.min(fw / 1.4, fh / 0.6); c.beginPath(); c.arc(px + x / W * fw, top + 60 + y * fh * 0.9, r * k * 0.5, 0, TAU); c.stroke(); }
    if (e.kind === 'song') { c.lineWidth = 2; c.strokeStyle = gold(0.95); c.beginPath(); for (let q = 0; q < e.path.length; q += 2) { const x = px + e.path[q] / W * fw, y = top + 60 + e.path[q + 1] * fh * 0.9; c.lineTo(x, y); } c.stroke(); for (let q = 0; q < e.path.length; q += 2) dot(c, px + e.path[q] / W * fw, top + 60 + e.path[q + 1] * fh * 0.9, 5 - q * 0.25); } else figure(c, e.path, px + 30, top + 60, fw - 60, fh - 40, 1, e.was);
    let y = top + 60 + fh + 16, x = px;
    if (e.was) { wrap(c, `Dotted, what ${e.own ? 'you drew' : 'it was shown'}. In gold, what it dreamt: ${strayed(e)}.`, px, y, fw, 15, 21, { it: true, a: 0.85 }); }
    y += sl ? 62 : 46;
    const live = alive(e);
    if (live && s.owned.includes('whisper')) x = button(c, 'Whisper it', x, y, () => { open(null); view.shine(live.id); say(h.act('whisper', { id: live.id }) ? `You whisper: ${live.name}` : 'Not again so soon.'); }, 'whisperit');
    else if (live) x = button(c, 'Show me where', x, y, () => { open(null); view.shine(live.id); say(`${cap1(live.name)}: held ${Math.round(Math.min(1, live.hold / FULL) * 100)} parts in a hundred.`); }, 'where');
    if (free()) x = button(c, 'Carry it out', x, y, () => { cargo = e; open('minds'); }, 'carry');
    if (!live && !free()) x += text(c, 'It has since forgotten this.', px, y, 15, { it: true, a: 0.6 }) + 20;
    button(c, 'Back', x, y, () => open('journal'), 'back');
  }

  // ---- three minds, and one dream to carry between them ----
  function minds(c, w, hh, s) {
    const m = view.mount, sl = slim(), px = m.l + (sl ? 18 : 54), top = m.t + (sl ? 44 : 62), e = cargo ?? s.journal.at(-1) ?? null, list = ['home', 'octopus', 'bird'].filter((k) => k !== s.world);
    text(c, 'Other minds', px, top, sl ? 24 : 32, { it: true });
    const bx = sl ? 104 : 190, cx = px, cy = top + 24;
    if (e) {
      figure(c, e.path, cx + 8, cy + 12, bx - 16, bx * 0.72 - 16, 1, e.was);
      wrap(c, `You carry ${e.title[0].toLowerCase() + e.title.slice(1)}. It will be known there before it is ever shown.`, cx + bx + 16, cy + 30, sl ? w - px * 2 - bx - 16 : 360, 15, 21, { it: true, a: 0.9 });
      button(c, 'Choose another', cx + bx + 16, cy + (sl ? 116 : 100), () => open('journal'), 'other');
    } else wrap(c, 'It has dreamt nothing yet. You would go with empty hands.', cx, cy + 30, sl ? w - 60 : 420, 16, 22, { it: true, a: 0.85 });
    const y0 = cy + (sl ? 156 : bx * 0.72 + 34), cw = sl ? w - px * 2 : Math.min(380, (w - px * 2 - 30) / 2), ch = sl ? Math.min(150, (hh - m.b - y0 - 20) / 2) : Math.min(170, hh - m.b - y0 - 24);
    list.forEach((k, q) => {
      const x = sl ? px : px + q * (cw + 30), y = sl ? y0 + q * (ch + 8) : y0, toll = k === 'home' ? 0 : CROSS, can = s.leaf >= toll;
      c.lineWidth = 0.9; c.strokeStyle = gold(can ? 0.6 : 0.25); c.strokeRect(x + 0.5, y + 0.5, cw, ch);
      mark(c, k, x + (sl ? 40 : 58), y + (sl ? ch / 2 : 66), can ? 0.95 : 0.4, sl ? 1.7 : 2.6);
      const ix = x + (sl ? 84 : 116);
      text(c, WORLDS[k].title, ix, y + 34, sl ? 18 : 21, { it: true, a: can ? 1 : 0.6 });
      wrap(c, WORLDS[k].desc, ix, y + 56, cw - (ix - x) - 12, 13.5, 18, { a: 0.72 });
      text(c, toll ? (can ? `${toll} leaf to cross` : `${toll} leaf to cross, you have ${Math.floor(s.leaf)}`) : 'the way back is free', ix, y + ch - 14, 13, { a: 0.8 });
      spot(x, y, cw, ch, () => leave(k, e), 'go-' + k);
    });
  }
  function leave(k, e) {
    if (k !== 'home' && h.sim.mind.s.leaf < CROSS) { say('Not enough leaf to cross.'); return; }
    open(null); queue = []; shown = null; look = null;
    leaving = { to: k, key: e && e.key, path: e && e.path, t: 0, gone: 0 };
    if (e) say(`You carry out ${e.title[0].toLowerCase() + e.title.slice(1)}.`, { for: 2.4 });
  }
  function cross(dt) {
    const l = leaving;
    if (!l) return;
    l.t += dt;
    view.guide = l.path ? { pts: l.path, k: Math.min(1, l.t / 1.2) * Math.max(0, Math.min(1, 7 - l.t)), whole: 1 } : null;
    view.dim = l.gone ? Math.max(0, 1 - (l.t - 2) / 3.5) : Math.min(1, l.t / 1.4);
    if (!l.gone && l.t > 1.7) { l.gone = 1; tool = 'draw'; view.starts = false; if (!h.act('travel', { world: l.to, key: l.key })) { leaving = null; view.dim = 0; view.guide = null; } l.t = 2; last = ''; place(); }
    if (l.t > 7) { leaving = null; view.guide = null; view.dim = 0; }
  }

  // ---- what pushes against what ----
  function scales(c, w, hh, s) {
    const m = h.sim.metrics(), sl = slim(), mt = view.mount, top = mt.t + (sl ? 40 : 62), px = mt.l + (sl ? 16 : 54);
    text(c, 'What pushes against what', px, top, sl ? 24 : 32, { it: true });
    const { A } = h.sim.mind; let e = 0, i = 0, tiredB = 0;
    for (let q = 0; q < BORN; q++) { const r = A.rate[q] * 100; if (A.kind[q] < 2) e += r; else i += r; if (A.res[q] < 0.5) tiredB++; }
    const k = (x) => Math.max(-1, Math.min(1, x));
    const rows = [
      ['spark', 'hush', k((e / i - 2.1) * 0.9), `Each firing lights ${m.chain.toFixed(2)} more. ${Math.round(m.unison * 100)} in a hundred fired at once lately; all at once is a seizure.`],
      ['use', 'blood', k((0.68 - m.energy) * 6), `${Math.round(m.energy * 100)} parts of sugar and air left in a hundred.`],
      ['waking', 'sleep', k((s.phase === 'wake' ? 1 : -1) * (0.55 - m.tired) * 1.8), s.phase === 'wake' ? `Pressure to sleep: ${Math.round(m.tired * 100)}.` : `Sleep has ${Math.round(m.tired * 100)} left to drain.`],
      ['learning', 'forgetting', k((m.memory - mem0) * 0.6), `${s.imps.filter((q) => q && q.hold > 0.4).length} impressions held. New ones wear away old.`],
      ['sprouting', 'withering', k((((s.grown ?? 0) - (known.grown ?? 0)) - ((s.lost ?? 0) - (known.lost ?? 0))) / 12), `${m.branches.toFixed(1)} branches to a cell. Idle ones die back.`],
      ['the many', 'the one', k((m.shared - 0.78) * 5), `Work is shared ${Math.round(m.shared * 100)} parts in a hundred. Each cell steers for its own pace.`],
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
  function open(p) { plate = plate === p ? null : p; if (plate !== 'page') scroll = 0; last = ''; }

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
  // a small lacquer plaque at the foot of the panel, or at the head when the line runs there
  function letter(l) {
    const px = slim() ? 15 : 18, [w, hh] = view.css, m = view.mount, c = cap.c;
    c.font = `italic ${px}px Fell, Georgia, serif`;
    const lines = [], max = Math.min(w - 60, 560); let line = '';
    for (const word of l.str.split(' ')) { if (word === '|' || (line && c.measureText(line + word).width > max)) { lines.push(line.trim()); line = ''; } if (word !== '|') line += word + ' '; }
    lines.push(line.trim());
    const tw = Math.max(...lines.map((q) => c.measureText(q).width)), W2 = Math.ceil(tw + 52), H2 = lines.length * (px + 7) + 25;
    size(cap, W2, H2);
    const cx = l.x ?? w / 2; let cy = l.y ?? hh - m.b - H2 / 2 + 9;
    if (l.y == null && avoid) for (let k = 0; k <= 12; k++) { const [x, y] = pointAt(avoid, k / 12), [u, v] = view.fromSim(x, y); if (Math.abs(u - cx) < W2 / 2 + 20 && v > cy - H2 / 2 - 24) { cy = m.t + H2 / 2 - 5; break; } }
    cap.rect = [Math.max(m.l + 2, Math.min(w - m.r - W2 - 2, cx - W2 / 2)), Math.max(m.t - 7, Math.min(hh - m.b - H2 + 9, cy - H2 / 2)), W2, H2];
    cap.c.fillStyle = 'rgb(0,0,255)'; cap.c.fillRect(0, 0, W2, H2);
    cap.c.lineWidth = 0.8; cap.c.strokeStyle = gold(0.6); const n = 5, r = 5; cap.c.beginPath();
    for (const [x, y, u, v] of [[n, n, 1, 1], [W2 - n, n, -1, 1], [W2 - n, H2 - n, -1, -1], [n, H2 - n, 1, -1]]) { if (u * v > 0) { cap.c.lineTo(x, y + r * v); cap.c.lineTo(x + r * u, y + r * v); cap.c.lineTo(x + r * u, y); } else { cap.c.lineTo(x + r * u, y); cap.c.lineTo(x + r * u, y + r * v); cap.c.lineTo(x, y + r * v); } }
    cap.c.closePath(); cap.c.stroke();
    lines.forEach((q, i) => text(cap.c, q, W2 / 2, 12 + px * 0.86 + i * (px + 7), px, { it: true, align: 'center' }));
    cap.dirty = true;
  }

  // ---- the first lesson, taught by doing ----
  // a line is traced for the hand to follow; then again; then only its beginning, and it finishes the line itself
  const lesson = { step: 'show', t: 0, cue: 0, seen: 0 };
  const WORDS = { show: 'Draw along this line.', again: ['Again, over the same line.', 'Again. It is beginning to hold.', 'Once more.', 'Again.'], begin: 'Now draw only its beginning, and wait.', miss: 'Not yet. All of it, once more.' };
  function learnt() { lesson.step = 'done'; view.guide = null; if (shown && shown.lesson) { shown.keep = null; shown.t = shown.secs; } }
  function teach(dt) {
    if (lesson.step === 'done' || leaving) return;
    const s = h.sim.mind.s, mine = s.imps.filter((m) => m && m.own).sort((a, b) => b.t - a.t)[0], busy = s.strokes.some((st) => st.own);
    if (s.nights > 1 || s.owned.includes('hum') || s.world !== 'home') { learnt(); return; }
    lesson.t += dt; if (press && !press.plate) lesson.t = 0;
    if (mine && mine.shown !== lesson.seen) { lesson.seen = mine.shown; lesson.t = 0; lesson.cue = 0; lesson.step = mine.hold > 0.75 && mine.shown > 3 ? 'begin' : 'again'; }
    if (lesson.step === 'begin' && lesson.cue && !busy && s.t - lesson.cue > 70) { lesson.step = 'miss'; lesson.cue = 0; }
    const quiet = s.phase !== 'wake' || busy || press || plate || hidden || lesson.t > 75, pts = mine ? mine.pts : LESSON;
    avoid = pts;
    view.guide = quiet ? null : { pts, k: Math.min(1, lesson.t), part: lesson.step === 'begin' ? 0.36 : 1 };
    if (!shown && !queue.length && !quiet && lesson.t > 0.6) say(line(), { for: 3, keep: line }), (queue[0] ?? shown ?? {}).lesson = 1;
  }
  const line = () => { const s = h.sim.mind.s; if (lesson.step === 'done' || s.phase !== 'wake' || plate || lesson.t > 75) return null; const w = WORDS[lesson.step]; return Array.isArray(w) ? w[Math.min(w.length - 1, Math.max(0, lesson.seen - 1))] : w; };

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
    if (h.act(o.id)) { sound.gift(); say(`${g.label}. | ${g.text}`, { for: 7 }); if (['soothe', 'hum', 'blood', 'graft', 'whisper', 'tract', 'gild'].includes(g.id)) { tool = g.id; view.starts = g.id === 'whisper'; } last = ''; } else say(`${g.label}. | ${g.text} | It costs ${g.cost} leaf. Every wave sheds a little, every dream more.`, { for: 7 });
  }
  const KIND = { [PYRAMID]: 'A pyramidal cell', [STELLATE]: 'A stellate cell', [BASKET]: 'A basket cell', [FAN]: 'A fan cell' };
  function describe(i) {
    const { s, A, mem } = h.sim.mind, age = s.t - A.last[i], c = h.sim.mind.pat[i];
    const doing = age < 6 ? 'firing now' : A.calm[c] > 0.15 ? 'soothed' : A.en[c] < 0.4 ? 'short of blood' : A.v[i] < -0.25 ? 'hushed by a neighbour' : age < 40 ? 'spent, recovering' : s.phase === 'deep' ? 'asleep' : 'waiting';
    const of = [];
    for (let q = i * 8; q < i * 8 + 8; q++) { const code = mem[q]; if (code < 0) break; if (code < 192) { const m = s.imps[(code / 8) | 0]; if (m && !of.includes(m.name)) of.push(m.name); } }
    const r = A.rate[i] * 100, z = h.sim.mind.of[i], arm = s.world === 'octopus' ? (z ? `, in the ${ARM[z - 1]} arm${s.arms[z - 1].phase === 'wake' ? '' : ', which is asleep'}` : ', in the centre') : s.world === 'bird' ? `, of the nucleus that sings “${CALLS[z]}”` : A.bulk[i] > 0.42 ? ', grown great' : '';
    return `${i >= BORN ? 'A fan cell you grafted' : KIND[A.kind[i]]}${arm}: ${doing}. | ${A.kind[i] < 2 ? 'It rouses' : 'It hushes'} ${A.nOut[i]} others, ${r < 0.15 ? 'and rarely fires' : `${r.toFixed(1)} times a second`}.${of.length ? ` | Part of ${of.slice(0, 2).join(' and ')}.` : ''}`;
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
  function gildSay() { const s = h.sim.mind.s, n = s.imps.filter((m) => m && m.gilt).length; say(s.leaf < gildCost(n) ? `Solid leaf for ${n ? 'another' : 'one'} line costs ${gildCost(n)}. You have ${Math.floor(s.leaf)}.` : 'No line here that it knows well.'); }
  function up(e) {
    if (!press) return;
    const p = press, at = view.toWorld(e.clientX, e.clientY); press = null; view.thread = null;
    if (p.plate) { if (p.moved < 8) p.plate.go(); last = ''; return; }
    if (p.live) { h.act('stroke', { end: 1 }); if (lesson.step === 'begin' && p.moved > 24) lesson.cue = h.sim.mind.s.t; }
    if (tool === 'draw') { if (p.moved < 8) { inspect(p.x, p.y); sound.touch(at.x, at.y); } return; }
    if (tool === 'soothe') return;
    if (tool === 'tract') { if (p.moved < 12) inspect(p.x, p.y); else if (!h.act('tract', { ...p.at, x2: at.x, y2: at.y })) say(ready('tract') ? 'Too short, or there is no room there.' : 'The last nerve is still growing.'); last = ''; return; }
    if (!apply(at)) { if (tool === 'graft' && ready(tool)) say('There is room for no more.'); else if (ready(tool) && !['whisper', 'gild'].includes(tool)) say('Not there.'); else if (tool === 'whisper') say('No memory begins here. The rings mark where they do.'); else if (tool === 'gild') gildSay(at); else say('Not again so soon.'); }
  }
  function key(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); hold(); } else if ('123'.includes(k)) { pace([1, 3, 10][k - 1]); say(['Its own pace.', 'Three times as fast.', 'Ten times as fast.'][k - 1], { for: 1.8 }); } else if (k === 'h') hidden = !hidden; else if (k === 'm') { sound.toggle(); say(sound.on ? 'Sound on.' : 'Sound off.', { for: 1.5 }); } else if (k === 'j') open('journal'); else if (k === 'b') open('balance'); else if (k === 'escape') { plate = plate === 'page' ? 'journal' : null; look = null; } else return;
    last = '';
  }

  // ---- events worth a word ----
  const told = {};
  const once = (k, str, o) => { if (told[k] || (o?.soft && (shown || queue.length))) return false; told[k] = 1; say(str, o); return true; };
  const cap1 = (x) => x[0].toUpperCase() + x.slice(1);
  function events(ev) {
    for (const e of ev) {
      sound.event(e);
      if (e.path || e.pts) avoid = e.path ?? e.pts;
      const s = h.sim.mind.s, m = e.id ? s.imps.find((q) => q && q.id === e.id) : null, low = (x) => x[0].toLowerCase() + x.slice(1);
      if (e.type === 'dream' && e.kind === 'song') { say(`A song it keeps: ${low(e.title)}.`, { for: 4, soft: true }); last = ''; }
      else if (e.type === 'dream') { const j = s.journal.find((q) => q.key === e.key), how = j && strayed(j); say(e.own ? `It dreams of ${low(e.title)}. | Yours, ${how}.` : `It dreams: ${low(e.title)}.`, { for: 7 }); last = ''; }
      else if (e.type === 'blend') { say(`A dream: | ${low(e.title)}.`, { for: 7 }); last = ''; }
      else if (e.type === 'recall') { if (!e.own) continue; avoid = m?.pts; if (lesson.step !== 'done') { if (!lesson.cue) continue; learnt(); shown = null; queue = []; say('It remembers. | You gave the beginning. It drew the rest.', { for: 6 }); say('Draw what you like. When it tires it sleeps, and dreams of what it was shown.', { for: 7 }); } else say(`It remembers ${e.name}.`, { for: 4, soft: true }); }
      else if (e.type === 'learned') { if (lesson.step === 'done') say(e.own ? `It will remember ${e.name}.` : `It has come to know ${e.name}.`, { for: 4, soft: !e.own }); }
      else if (e.type === 'joined') say(`${cap1(e.gone)} and ${e.name} have become one.`, { for: 5, soft: true });
      else if (e.type === 'forgotten') say(`${cap1(e.name)} is gone.`, { for: 4, soft: true });
      else if (e.type === 'visitor') { if (lesson.step === 'done') once('v' + e.name, `Something from outside: ${e.name}.`, { for: 4, soft: true }); }
      else if (e.type === 'sleep') { nightly = new Map(s.imps.filter((q) => q && q.own).map((q) => [q.id, q.pts.join()])); say(s.world === 'octopus' ? 'The centre falls asleep. The arms go on.' : e.night === 1 ? 'It falls asleep. Watch for what you showed it.' : 'It falls asleep.', { for: e.night === 1 ? 6 : 3 }); last = ''; }
      else if (e.type === 'wake') { const moved = s.imps.find((q) => q && nightly.has(q.id) && nightly.get(q.id) !== q.pts.join()); say(moved ? `It wakes. | ${cap1(moved.name)} now lies as it was dreamt.` : 'It wakes.', { for: moved ? 5 : 2.5, soft: true }); last = ''; }
      else if (e.type === 'roused') say('It wakes too soon, still tired.', { for: 5 });
      else if (e.type === 'nod') once('nod', `The ${ARM[e.arm - 1]} arm falls asleep by itself.`, { for: 5, soft: true });
      else if (e.type === 'song') { sings = e.song.map((q) => CALLS[q]).join('-'); singsT = 6; last = ''; }
      else if (e.type === 'fell') once('fell' + (s.nights >> 2), 'An old cell dies. Light falls on the small ones under it.', { for: 5, soft: true });
      else if (e.type === 'storm' && s.world !== 'bird') once('storm' + s.nights, 'A storm: everything firing at once.', { for: 3, soft: true });
      else if (e.type === 'round') { if (lesson.step === 'done') once('round', 'A thought going round and round.', { for: 3.5, soft: true }); }
      else if (e.type === 'lamp') once('lamp', 'The Lamplighter fires.', { for: 3, soft: true });
      else if (e.type === 'gild') { say(`${cap1(e.name)} is laid in solid leaf. | It will not fade, and no new cell settles there. Touch again to lift it.`, { for: 7 }); last = ''; }
      else if (e.type === 'ungild') { say(`The leaf is lifted from ${e.name}.`, { for: 4 }); last = ''; }
      else if (e.type === 'arrive') { say(`${WORLDS[s.world].title}. | ${WORLDS[s.world].desc}`, { for: 8 }); if (e.id) say(`${cap1(e.name)} came with you.${e.song ? ` | Here it is a song: ${e.song.map((q) => CALLS[q]).join('-')}. | Draw from nucleus to nucleus to teach it another.` : ''}`, { for: e.song ? 9 : 6 }); last = ''; }
    }
  }

  function bind(host) {
    h = host;
    panel.addEventListener('pointerdown', down); panel.addEventListener('pointermove', move); panel.addEventListener('pointerup', up); panel.addEventListener('pointercancel', up);
    panel.addEventListener('wheel', (e) => { if (plate === 'journal') { scroll += Math.sign(e.deltaY); last = ''; } }, { passive: true });
    panel.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', key);
    if (h.sim.mind.s.owned.length || h.sim.mind.s.nights || h.sim.mind.s.world !== 'home') lesson.step = 'done';
    place();
    speed = h.speed;
  }
  let slow = 0;
  const offerless = (s) => (s.owned.length > 9 ? Math.floor(s.leaf / 10) : 0);
  function frame(host, { dt }) {
    h ??= host;
    const s = h.sim.mind.s;
    if (h.catchup && h.catchup.total > 60) { if (!shown) say('It went on without you.', { for: 4 }); }
    if (look && performance.now() > look.until) look = null;
    view.sel = look ? look.i : -1; sound.breathe(h.sim.mind);
    teach(dt); cross(dt); speak(dt);
    if (singsT > 0 && (singsT -= dt) <= 0) { sings = ''; last = ''; }
    acc += dt; tickAcc += dt; slow += dt;
    if (tickAcc > 0.12 && !paused) { tickAcc = 0; pulse(); }
    if (slow > 40) { slow = 0; mem0 = h.sim.metrics().memory; known = { grown: s.grown, lost: s.lost }; }
    if (tool === 'soothe' && press && !press.plate) apply(press.w ?? press.at);
    if (acc < 0.25 && last) return;
    acc = 0;
    // redraw the lettering only when what it says has changed
    const o = h.sim.actions().find((a) => a.id.startsWith('win:'));
    const now = [mood(s), s.nights, tool, plate, scroll, hidden, s.owned.length, s.dreams, sound.on, page?.key, cargo?.key, offerless(s), o && Math.round(Math.min(1, s.leaf / o.cost) * 60), Math.round(s.tired * 24), owned().map((t) => +ready(t)).join(''), plate === 'balance' ? performance.now() / 1000 | 0 : 0].join();
    if (o && s.leaf >= o.cost && lesson.step === 'done') once(o.id, `Its waves have shed leaf enough for ${o.label}.`, { for: 4, soft: true });
    if (now !== last) { last = now; draw(); }
  }
  view.onLayout();
  return { frame, events, bind };
}
