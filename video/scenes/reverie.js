const mix = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (t, a, b, s = 0.35) => ease((t - a) / s) * ease((b - t) / s);
const INK = '#f3d9a0', HOT = '#e8a33c', RED = '#ef6a4c', DARK = '#140807';

// What the hand does in the last shots, by tick: one line four times, then only its beginning.
const LINE = [.45, .62, .50, .42, .64, .28, .82, .26, .98, .36, 1.04, .54, .96, .70, .80, .74];
const along = (u) => { const q = clamp(u) * 7, i = Math.min(6, q | 0), f = q - i; return [mix(LINE[i * 2], LINE[i * 2 + 2], f), mix(LINE[i * 2 + 1], LINE[i * 2 + 3], f)]; };
// The same line as the game draws it, rounded.
const SEAM = [.45, .62, .495, .439, .618, .302, .795, .263, .957, .346, 1.031, .512, .97, .68, .8, .74];
const curve = (u) => { const q = clamp(u) * 7, i = Math.min(6, q | 0), f = q - i; return [0, 1].map((a) => { const [p, b, c, d] = [-1, 0, 1, 2].map((k) => SEAM[Math.min(7, Math.max(0, i + k)) * 2 + a]); return b + (c - p) * f / 2 + (p - 2.5 * b + 2 * c - d / 2) * f * f + (3 * b - p - 3 * c + d) * f * f * f / 2; }); };
const piece = (a, b) => Array.from({ length: 61 }, (_, i) => curve(mix(a, b, i / 60))).flat();
const draw = (pts) => (sim) => sim.act('stroke', { pts: pts.map((x, i) => (i % 2 ? x : x / 1.6)) }), whole = draw(LINE);
const HAND = { 1200: whole, 1314: whole, 1428: whole, 1542: whole, 1668: draw(Array.from({ length: 41 }, (_, i) => along(.27 * i / 40)).flat()) };

/**
 * Gives the game a brain of our own, whose ticks we count, and a second view with a camera.
 * `keys`: which tick shows at which chapter time. `hand`: what is done to the brain, by tick. `without`: the forces that stop at the first key.
 */
async function brain(g, seed, keys, { hand = {}, without, left = 0, lines = true } = {}) {
  const { win, h } = g, W = win.innerWidth, H = win.innerHeight, { createSim, loadSim } = await g.load('sim.js');
  const leg = (t) => { let i = 1; while (i < keys.length - 1 && t >= keys[i][0]) i++; return [keys[i - 1], keys[i]]; };
  const slope = (t) => { const [a, b] = leg(t); return (b[1] - a[1]) / (b[0] - a[0]); }, due = (t) => { const [a] = leg(t); return a[1] + (t - a[0]) * slope(t); };
  let sim = createSim({ seed }), n = 0, pace = 1, settled = 0;
  const to = (tick) => { for (tick = Math.floor(tick + 1e-6); n < tick;) { hand[n]?.(sim); sim.tick(); if (++n % 300 === 0) sim.drainEvents(); } };
  to(without ? keys[0][1] : due(keys[0][0] - 1));
  if (without) { const s = JSON.parse(sim.save()); s.ablate = without; sim = loadSim(JSON.stringify(s)); }
  h.speed = 0; Object.defineProperty(h, 'sim', { value: sim, configurable: true });

  // What the view gets to see: when sped up, only the latest sparks (or every cell would flash in every frame); of a stroke, only what the hand has reached.
  const { A, s } = sim.mind, last = A.last.slice(), fast = () => pace > 6;
  const state = Object.create(s, {
    imps: { get: () => s.imps.map((m) => (!lines || !m?.own ? null : fast() && m.play ? Object.create(m, { play: { value: null } }) : m)) },
    strokes: { get: () => (lines ? s.strokes.map((x) => (x.own ? Object.create(x, { pts: { value: x.pts.slice(0, x.k) } }) : x)) : []) },
  });
  const mind = Object.create(sim.mind, { s: { value: state }, A: { value: Object.create(A, { last: { value: last } }) } });
  const seen = { sim: Object.create(sim, { mind: { value: mind } }), get speed() { return pace; } };

  const canvas = win.document.createElement('canvas'); canvas.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px`; g.$('#panel').after(canvas);
  const v = win.__view = (await g.load('view.js')).createView(canvas), cam = { x: 0.98, y: 0.5, z: 1.13 };
  v.layout(); v.frame(seen, { dt: 0, now: 0 });
  const long = v.map.long, wide = long / 1.6, at = () => { const s = cam.z * H; return { s, ox: W / 2 - cam.x * s, oy: H / 2 - cam.y * s }; };
  const set = (k, get) => Object.defineProperty(v, k, { get, set() {}, configurable: true });
  set('map', () => ({ ...at(), long, k: wide }));
  set('xf', () => { const { s, ox, oy } = at(); return [2 * s / W, -2 * s / H, 2 * ox / W - 1, 1 - 2 * oy / H]; });
  set('wo', () => { const { s, ox, oy } = at(); return [W / s, -H / s, -ox / s, (H - oy) / s]; });
  set('px', () => at().s * v.dpr);
  set('mount', () => ({ l: -60, r: -60, t: -60, b: -60 }));
  let was = '', then = win.performance.now(), clock = 0;
  win.requestAnimationFrame(function roll(now) { win.requestAnimationFrame(roll); const dt = Math.min(0.1, (now - then) / 1000); then = now; clock += dt * Math.min(25, Math.max(1, pace)); v.frame(seen, { dt, now: clock }); });

  Object.assign(g, {
    A, s,
    go(t, since) {
      const back = since > 0 ? 0 : Math.max(0, 1 - ++settled / 30);
      pace = slope(t) / 10; to(due(t - back));
      for (let i = 0; i < last.length; i++) if (A.last[i] > s.t - (pace > 30 ? 1 : 2)) last[i] = A.last[i];
    },
    look(x, y, z, lampX, lampY) {
      Object.assign(cam, { x: x * wide, y, z }); const key = [x, y, z].map((q) => q.toFixed(5)).join();
      if (key !== was) { was = key; v.layout(); }
      Object.assign(v.lamp, { x: lampX * wide, y: lampY, tx: lampX * wide, ty: lampY, idle: 0 });
    },
    place(x, y) { const [a, b] = v.fromSim(x, y); return [a + left, b]; },
    cell: (i) => g.place(A.px[i], A.py[i]),
  });
}

// A sheet to draw on, over the game.
function sheet(el) {
  if (!el.pen) { const c = document.createElement('canvas'), d = window.devicePixelRatio; Object.assign(c, { width: 1280 * d, height: 720 * d }); c.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px'; el.append(c); el.pen = c.getContext('2d'); el.pen.scale(d, d); el.pen.lineCap = 'round'; }
  const c = el.pen; c.clearRect(0, 0, 1280, 720);
  return {
    c,
    ring([x, y], r, color, width, alpha = 1, part = 1) { Object.assign(c, { globalAlpha: alpha, strokeStyle: color, lineWidth: width }); c.beginPath(); c.arc(x, y, r, -Math.PI / 2, (2 * part - .5) * Math.PI); c.stroke(); },
    link([x, y], [p, q], color, width, alpha = 1) { const m = [(x + p) / 2 + (q - y) * .12, (y + q) / 2 - (p - x) * .12]; for (const [col, w, a] of [[DARK, width + 4, .55 * alpha], [color, width, alpha]]) { Object.assign(c, { globalAlpha: a, strokeStyle: col, lineWidth: w }); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(...m, p, q); c.stroke(); } },
    line(pts, g, color, width, alpha = 1) { Object.assign(c, { globalAlpha: alpha, strokeStyle: color, lineWidth: width }); c.beginPath(); for (let q = 0; q < pts.length; q += 2) c.lineTo(...g.place(pts[q], pts[q + 1])); c.stroke(); },
    dot([x, y], r, color, alpha = 1) { Object.assign(c, { globalAlpha: alpha, fillStyle: color }); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); },
  };
}

const weight = ({ A }, i, j) => { const K = A.w.length / A.nOut.length; for (let q = i * K; q < i * K + A.nOut[i]; q++) if (A.tgt[q] === j) return A.w[q]; return 0; };
const patch = (g, k) => { let a = 0; for (const y of [6, 7, 8]) for (const x of [7, 8, 9]) a += g.A[k][y * 16 + x] / 9; return a; }; // around the busy place of the fuel shot
const calming = ({ sim: { mind: { A, s } } }) => { let up = 0, down = 0; for (let i = 0; i < 1200; i++) if (s.t - A.last[i] < 20) A.kind[i] < 2 ? up++ : down++; return down / Math.max(1, up + down); };

const CELL = 134, NEXT = [530, 773, 1173, 1183]; // of seed 16: a cell, and cells it is connected to
const LINKS = [[411, 413], [654, 168], [967, 985], [654, 848], [483, 65], [535, 959], [174, 735], [1173, 1086], [465, 848], [282, 55], [769, 184], [959, 99], [239, 986], [967, 1173], [654, 1145], [110, 483], [559, 986], [996, 55], [322, 250]]; // of seed 49

export default ({ at, end }) => ({
  theme: { paper: DARK, ink: INK, accent: HOT },
  titleUntil: 5.8,
  tugs: [
    { t: at('Most cells'), left: 'Excite', right: 'Calm', value: (...g) => (calming(g.at(-1)) - .1) / .35 },
    { t: at('Firing uses'), left: 'Fuel burns', right: 'Blood refuels', value: (g) => (g.food ? (g.food() - .46) / .26 : (g.sim.metrics().energy - .5) / .35) },
    { t: at('Being awake'), left: 'Sleep', right: 'Tiredness', value: (g) => g.sim.mind.s.tired },
    { t: at('And cells'), left: 'Links wither', right: 'Links grow', value: (g) => (g.A ? LINKS.reduce((a, [i, j]) => a + weight(g, i, j), 0) / LINKS.length / .55 : .3) },
  ],
  found: [
    { t: end('back by itself', .2), until: 45, text: 'how to finish the line' },
    { t: at('It dreams'), until: 99, text: 'the line it dreams' },
  ],
  sound: (g) => g.key('m'),
  shots: [
    {
      t: 0, query: '', setup: (g) => brain(g, 3, [[0, 1903], [6.6, 1969]]),
      frame(g, t, s) { g.go(t, s); g.look(mix(.9, .86, s / 6), mix(.52, .55, s / 6), mix(1.75, 1.55, ease(s / 6.5)), mix(.8, 1.3, s / 6), .22); },
    },
    {
      t: 5.9, query: '', setup: (g) => brain(g, 16, [[5.9, 25990], [8, 26001], [12, 26018]]),
      frame(g, t, s) { g.go(t, s); g.look(mix(1.11, 1.13, s / 6), .74, 2.3, 1.2, .5); g.push = mix(g.push ?? 0, t >= 8 ? 1 : clamp(g.A.v[CELL]), .25); },
      pins: [
        { t: 6.5, until: 7.85, text: 'Pushed…', to: (g) => g.cell(CELL), off: [-130, -70] },
        { t: 7.95, until: 9.2, text: 'It fires', to: (g) => g.cell(CELL), off: [-130, -70] },
        { t: 9.3, until: 11.5, text: 'and pushes these', to: (g) => g.cell(1173), off: [-160, -60] },
      ],
      over(el, t, g) {
        const p = sheet(el), on = span(t, 6.3, 9.4);
        p.ring(g.cell(CELL), 38, INK, 2, .4 * on); p.ring(g.cell(CELL), 38, HOT, 6, on, g.push);
        for (const i of NEXT) if (t > 8.2 && g.A.last[i] > g.s.t - 30 && g.A.last[i] >= g.A.last[CELL] - 4) p.ring(g.cell(i), 26, INK, 3, span(t, 9.2, 11.6));
      },
    },
    {
      t: 11.6, query: '', shift: 170, setup: (g) => brain(g, 49, [[11.6, 21225], [14.2, 21239], [16.2, 21262]]),
      frame(g, t, s) { g.go(t, s); g.look(1.05, .33, 1.8, .75, .5); },
      pins: [
        { t: 12.2, until: 13.8, text: 'Gold cells excite', to: (g) => g.cell(675), off: [-190, 130] },
        { t: 14.15, until: 15.7, text: 'Red cells calm', to: (g) => g.cell(706), off: [-150, 50] },
      ],
    },
    {
      t: 15.6, games: ['', ''],
      setup: (...gs) => Promise.all(gs.map((g, i) => { const left = i * 640 - 320; g.win.frameElement.style.cssText = `position:absolute;left:${left}px;width:1280px;flex:none;clip-path:inset(0 321px 0 320px)`; return brain(g, 19, [[15.6, 4336], [17.2, 4347], [18.6, 4375], [20.4, 4420]], { left, without: i ? ['inhibition'] : undefined }); })),
      frame(a, b, t, s) { for (const g of [a, b]) { g.go(t, s); g.look(.8, .5, 1, .9, .2); } },
      pins: [
        { t: 15.9, until: 19.9, bare: true, text: 'With calming cells', to: () => [470, 660] },
        { t: 15.9, until: 19.9, bare: true, text: 'Without them', to: () => [960, 660] },
      ],
    },
    {
      t: 19.85, query: '', shift: 170, rate: 'Thirty times faster',
      async setup(g) { await brain(g, 19, [[19.85, 8700], [24.4, 10065]]); g.food = () => patch(g, 'en'); },
      frame(g, t, s) { g.go(t, s); g.look(.8, .66, 1.6, .87, .4); },
      chart: { t: 20, w: 270, h: 150, room: 74, style: { background: 'rgb(20 8 7 / .88)', padding: '20px 18px 16px', borderRadius: '4px' }, lines: [{ name: 'Fuel', color: INK, lo: .45, hi: .72, value: (g) => patch(g, 'en') }, { name: 'Blood', color: RED, lo: .95, hi: 1.95, value: (g) => patch(g, 'flow') }] },
    },
    {
      t: 24, query: '', shift: 170, rate: 'One second is three minutes', setup: (g) => brain(g, 19, [[24, 6600], [28.4, 14960]], { lines: false }),
      frame(g, t, s) { g.go(t, s); g.look(mix(.86, .82, s / 4), .5, 1.2, mix(.6, 1.1, s / 4), .25); },
      pins: [
        { t: 24.4, until: 25.6, bare: true, text: 'Awake', to: () => [860, 660] },
        { t: 26, until: 27.7, bare: true, text: 'Asleep', to: () => [860, 660] },
      ],
    },
    {
      t: 27.75, query: '', shift: 170, get rate() { return this.now < 31.6 ? 'Five times faster' : 'One second is five minutes'; },
      setup: (g) => brain(g, 49, [[27.75, 1190], [31.6, 1385], [35, 11585]], { hand: HAND, lines: false }),
      frame(g, t, s) { this.now = t; g.win.frameElement.style.filter = 'brightness(.75)'; g.go(t, s); g.look(.93, .43, 2.1, .75, .2); },
      pins: [
        { t: 29.6, until: 31.6, text: 'Used: grows', to: (g) => mid(g, 174, 735), off: [150, -60] },
        { t: 31.9, until: 33.9, text: 'Unused: withers', to: (g) => mid(g, 967, 1173), off: [-140, 130] },
      ],
      over(el, t, g) { const p = sheet(el), peak = g.peak ??= {}, cells = new Set(LINKS.flat()); for (const [i, j] of LINKS) { const w = weight(g, i, j), k = i * 1200 + j; peak[k] = Math.max(peak[k] ?? 0, w); if (w > .03) p.link(g.cell(i), g.cell(j), w < .6 * peak[k] ? '#a08f86' : INK, 3 + 9 * w, clamp(w / .15)); } for (const i of cells) p.dot(g.cell(i), 6, INK); },
    },
    {
      t: 34.4, query: '', get rate() { return this.now > 36 && this.now < 39.1 ? 'Sped up' : undefined; },
      setup: (g) => brain(g, 49, [[34.4, 1184], [36, 1200], [37, 1244], [37.15, 1314], [37.65, 1358], [37.8, 1428], [38.25, 1472], [38.4, 1542], [38.85, 1586], [39.15, 1666], [39.35, 1668], [48, 1754.5]], { hand: HAND }),
      frame(g, t, s) { this.now = t; g.go(t, s); g.look(mix(.8, .78, s / 14), .5, mix(1.1, 1.16, ease(s / 14)), 1.2, .15); g.before ??= Object.assign(g.A.w.slice(), { tgt: g.A.tgt.slice() }); },
      pins: [
        { t: 36.2, until: 38.8, text: 'you draw a line', to: (g) => g.place(...curve(0)), off: [-110, 70] },
        { t: 39.4, until: 44.4, text: 'your touch', to: (g) => g.place(...curve(.13)), off: [-130, -40] },
        { t: 41.3, until: 44.4, text: 'the rest is memory', to: (g) => g.place(...curve(.62)), off: [170, 40] },
        { t: 45.3, until: 48.1, text: 'links that grew', to: (g) => g.place(...curve(.7)), off: [170, 40] },
      ],
      over(el, t, g) {
        const p = sheet(el), own = g.s.strokes.find((x) => x.own);
        if (own) { const q = g.place(own.x, own.y); p.line([...own.pts.slice(0, own.k), own.x, own.y], g, INK, 3, .7); if (t > 39) g.touched = own.k / (own.pts.length - 2) * .27; p.dot(q, 12, INK); p.ring(q, 28, INK, 4); }
        if (g.touched) p.line(piece(0, g.touched), g, '#fff', 8, span(t, 39, 44.6));
        const a = ease((t - 44.7) / .6), { A, before } = g, K = A.w.length / A.nOut.length;
        g.win.frameElement.style.filter = `brightness(${1 - .6 * a})`; if (!a) return;
        p.c.save(); p.c.beginPath(); p.c.rect(0, 0, 1280, 720); p.c.rect(28, 26, 466, 45); p.c.clip('evenodd');
        for (let i = 0; i < 1200; i++) if (A.kind[i] < 2) for (let q = i * K; q < i * K + A.nOut[i]; q++) { const j = A.tgt[q], up = A.w[q] - (before.tgt[q] === j ? before[q] : 0); if (A.kind[j] < 2 && up > .22) p.link(g.cell(i), g.cell(j), INK, 9 * up, a); }
        p.c.restore();
      },
    },
    {
      t: 48.2, query: '', get rate() { return this.now < 49.8 ? 'One second is two minutes' : undefined; },
      setup: (g) => brain(g, 49, [[48.2, 9500], [49.7, 11184], [49.9, 11196], [56.4, 11261]], { hand: HAND }),
      frame(g, t, s) { this.now = t; g.go(t, s); g.look(.78, .5, mix(1.16, 1.22, s / 8), 1.05, .2); },
      pins: [
        { t: 48.6, until: 50.6, text: 'the line you drew', to: (g) => g.place(...curve(.7)), off: [170, 40] },
        { t: 51.7, until: 55.6, text: 'its dream', to: (g) => g.place(.434, .32), off: [-110, -80] },
      ],
      over(el, t, g) { const c = sheet(el); c.line(piece(0, 1), g, INK, 3, .55 * span(t, 48.5, 53)); },
    },
  ],
});
const mid = (g, i, j) => { const [a, b] = g.cell(i), [c, d] = g.cell(j); return [(a + c) / 2 + (d - b) * .06, (b + d) / 2 - (c - a) * .06]; };
