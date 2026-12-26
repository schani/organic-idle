const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const TPS = 3, BACK = 150 * 180, PAPER = '#f1e7d3', INK = '#3b2f28', PLUM = '#87467a', TEAL = [52, 128, 133];

// Puts the world point (x, y) at the pixel (px, py), without leaving the sheet of 48 × 30.
function look(g, x, y, s, px = 640, py = 360) {
  const { cam } = g.view, mx = 640 / s, my = 360 / s;
  cam.s = s; cam.x = clamp(x - (px - 640) / s, mx, 48 - mx); cam.y = clamp(y - (py - 360) / s, my, 30 - my);
}
const spot = (g, x, y) => { const { cam } = g.view; return [(x - cam.x) * cam.s + 640, (y - cam.y) * cam.s + 360]; };
const at0 = (tick) => `warp=${tick / TPS}&speed=0`; // a shot starts on this very tick
const run = (g, s, speed) => { g.h.speed = s > 0 ? speed : 0; };

// A pin that holds on to one germ or white cell, picked once, not before `from`.
function hold(pick, from = 0) {
  let id;
  return (g, t) => { if (t < from) return null; id ??= pick(g); const p = id === undefined ? null : g.view.pos(id); return p && spot(g, ...p); };
}
const closest = (list, x, y) => list.sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - (b.x - x) ** 2 - (b.y - y) ** 2)[0]?.id;
const germs = (g, test = () => true) => { const { p, pn, strains } = g.sim.state, l = []; for (let i = 0; i < pn; i++) if (!p.st[i] && test(p, i, strains[p.strain[i]])) l.push({ id: p.id[i], x: p.x[i], y: p.y[i] }); return l; };
const whites = (g, test) => { const { m, mn } = g.sim.state, l = []; for (let i = 0; i < mn; i++) if (test(m, i)) l.push({ id: m.id[i], x: m.x[i], y: m.y[i] }); return l; };

// The antibody on the right-hand side of a cell that makes them.
function arm(pick) {
  let id;
  return (g) => { const b = g.view.bodies().get(id ??= pick(g)); if (!b?.px) return null; const a = b.ph - Math.round(b.ph / 0.698) * 0.698; return spot(g, b.px + Math.cos(a) * 0.9, b.py + Math.sin(a) * 0.9); };
}

// ---- the chart of shapes: across and down are the two ways a germ's shape can differ ----
const X0 = 634, Y0 = 78, N = 612, HAZE = [], dots = new Map();
const cx = (u) => X0 + u * N, cy = (v) => Y0 + v * N;
function sheet(el, a) {
  let c = el.querySelector('canvas');
  if (!c) { c = document.createElement('canvas'); c.width = 2560; c.height = 1440; c.style.cssText = 'width: 1280px; height: 720px'; el.append(c); }
  const x = c.getContext('2d'); x.restore(); x.save(); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 1280, 720);
  x.globalAlpha = a; x.fillStyle = '#fbf4e4'; x.beginPath(); x.roundRect(X0, Y0, N, N, 4); x.fill(); x.clip();
  return x;
}
function cloud(x, sim) { // how much antibody waits for each shape
  const n = 72, c = HAZE[0] ??= Object.assign(document.createElement('canvas'), { width: n, height: n }), y = c.getContext('2d'), d = y.createImageData(n, n);
  for (let i = 0; i < n * n; i++) d.data.set([...TEAL, 225 * ease(sim.cover((i % n + 0.5) / n, ((i / n | 0) + 0.5) / n) * 1.15)], i * 4);
  y.putImageData(d, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(c, X0, Y0, N, N);
}
function swarm(x, sim, a) { // one dot for each germ awake; those of one shape lie side by side
  const { p, pn } = sim.state, seen = new Set();
  for (let i = 0; i < pn; i++) if (!p.st[i]) { const id = p.id[i]; seen.add(id); const q = dots.get(id) ?? dots.set(id, { a: 0 }).get(id); q.x = p.sx[i]; q.y = p.sy[i]; q.a = Math.min(1, q.a + 0.2); }
  for (const [id, q] of dots) {
    if (!seen.has(id) && (q.a -= 0.12) <= 0) { dots.delete(id); continue; }
    const r = 17 * Math.sqrt((id * 7.77) % 1), w = id * 2.4;
    x.globalAlpha = a * q.a; x.fillStyle = PLUM; x.strokeStyle = '#fbf4e4'; x.lineWidth = 1; x.beginPath(); x.arc(cx(q.x) + Math.cos(w) * r, cy(q.y) + Math.sin(w) * r, 5.4, 0, 7); x.fill(); x.stroke();
  }
  x.globalAlpha = a;
}
function tag(x, a, text, u, v, dx, dy) { // a pin, on the chart
  if (a <= 0) return;
  x.globalAlpha = a; x.font = '600 19px Schibsted';
  const X = cx(u), Y = cy(v), w = x.measureText(text).width / 2 + 11;
  x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X + dx, Y + dy); x.lineTo(X, Y); x.stroke();
  x.fillStyle = PAPER; x.beginPath(); x.roundRect(X + dx - w, Y + dy - 18, 2 * w, 36, 4); x.fill(); x.stroke();
  x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, X + dx, Y + dy + 1);
}
function germ(x, form, u, v, a) { // the same surface keys the game draws
  if (a <= 0) return;
  const F = form(u, v), k = 62, L = F.len * k + 2, R = F.r * k, fork = F.fork * k, h = 19, r = 15, round = Math.PI * r, all = 4 * h + 2 * round, n = Math.round(all / (F.gap * k * 1.25));
  x.save(); x.globalAlpha = a; x.translate(cx(u), cy(v)); x.rotate(-0.35); x.scale(0.75 + 0.45 * a, 0.75 + 0.45 * a); x.strokeStyle = x.fillStyle = '#6d3160'; x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let d = ((i + 0.5) / n) * all, px, py, w;
    if (d < 2 * h) [px, py, w] = [d - h, -r, 0]; else if ((d -= 2 * h) < round) { w = d / r; px = h + Math.sin(w) * r; py = -Math.cos(w) * r; } else if ((d -= round) < 2 * h) [px, py, w] = [h - d, r, Math.PI]; else { w = Math.PI + (d - 2 * h) / r; px = -h + Math.sin(w) * r; py = -Math.cos(w) * r; }
    x.save(); x.translate(px, py); x.rotate(w); x.lineWidth = 2; x.beginPath();
    if (fork > 0.8) { x.moveTo(0, 0); x.lineTo(0, -L * 0.5); for (const s of [-1, 1]) { x.moveTo(0, -L * 0.5); x.lineTo(s * fork, -L); } } else { x.moveTo(0, 0); x.lineTo(0, -L); }
    x.stroke(); x.beginPath();
    if (F.flat) x.rect(-R * 1.4, -L - 1.6, R * 2.8, 3.2); else for (const s of fork > 0.8 ? [-1, 1] : [0]) { x.moveTo(s * fork + R, -L); x.arc(s * fork, -L, R * 0.85, 0, 7); }
    x.fill(); x.restore();
  }
  x.fillStyle = PLUM; x.strokeStyle = '#3c1735'; x.lineWidth = 2; x.beginPath(); x.roundRect(-h - r, -r, 2 * (h + r), 2 * r, r); x.fill(); x.stroke();
  x.fillStyle = '#ac719c'; x.beginPath(); x.roundRect(-h, -4, 2 * h, 8, 4); x.fill(); x.restore();
}

export default ({ at, end }) => {
  let form, past; const between = (t, a, b, s = 0.35) => ease((t - a) / s) * ease((b - t) / s);
  const share = (g, f) => { const { p, pn } = g.sim.state; let n = 0, k = 0; for (let i = 0; i < pn; i++) if (!p.st[i]) { n++; if (f(p, i)) k++; } return n ? k / n : 0; };
  const dot = (x, t) => tag(x, between(t, at('germ can have', 0.2), at('learns one')), 'Each dot is a germ', 0.62, 0.42, -200, 115);
  return {
    theme: { paper: PAPER, ink: INK, accent: PLUM },
    tugs: [
      { t: at('Germs drift'), left: 'Germs', right: 'White cells', value: (g) => { const n = germs(g).length, w = whites(g, (m, i) => m.type[i] < 2).length; return (w / (n + w + 1) - 0.1) / 0.6; } },
      { t: at('The body also'), left: 'Untagged germs', right: 'Tagged', value: (g) => share(g, (p, i) => p.coat[i] > 0.25) / 0.7 },
      { t: at('The alarm that'), left: 'Alarm', right: 'Calm', value: (g) => 1 - g.sim.metrics().alarm / 0.45 },
      { t: at('And friendly'), left: 'Germs', right: 'Friendly bacteria', value: (g) => { const f = g.sim.metrics().friends * 200; return f / (f + germs(g).length + 1); } },
    ],
    found: [{ t: at('So the germs move'), until: end('again and again', 0.5), text: 'a chase without an end' }],
    sound(g) { g.key('m'); },
    shots: [
      { // close on the busiest corner, then the whole sheet
        t: 0, query: `seed=3&${at0(10800)}`, setup(g) { g.key('h'); },
        frame(g, t, s) { run(g, s, 1); const k = ease((s - 0.5) / 9); look(g, mix(25, 24, k), mix(7, 15, k), 84 * (27.2 / 84) ** k, mix(700, 640, k)); },
        pins: [
          { t: at('see the cells', -0.1), until: at('it\'s under'), text: 'White cell', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 0), 25.8, 12.9)), off: [-120, 90] },
          { t: at('the cells', 0.2), until: at('under attack'), text: 'Blood', to: (g) => spot(g, 34.5, 11.3), off: [40, 110] },
          { t: at('of a gut'), until: at('Germs drift'), text: 'Inside of the gut', to: (g) => spot(g, 17.1, 9.4), off: [-120, 90] },
          { t: at('under attack'), until: at('Germs drift'), text: 'Germs', to: hold((g) => closest(germs(g), 20, 9.7)), off: [60, -100] },
        ],
      },
      {
        t: at('Germs drift', -0.3), query: `seed=17&${at0(380)}`, rate: 'One second is about two minutes',
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 110); look(g, 13, 7, 58 + s * 1.5, 860); },
        pins: [{ t: at('in, and'), until: at('White cells hunt', -0.2), text: 'Germs', to: (g) => spot(g, 10.6, 7.9), off: [170, -120] }],
      },
      {
        t: at('White cells hunt', -0.15), query: `seed=6&${at0(6773)}`, rate: 'Six times faster',
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 6); look(g, 16.5, 5.6, 96, 860); },
        pins: [{ t: at('White cells hunt'), until: end('swallow them', 0.2), text: 'White cell', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 0), 18.3, 5.7)), off: [110, 110] }],
      },
      {
        t: at('The body also', -0.3), query: `seed=22&${at0(3180)}`,
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 1); look(g, 40.5, 20.7, 126 + s * 2.5, 860); },
        pins: [
          { t: at('The body also', 0.2), until: at('each made'), text: 'Makes antibodies', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 2), 39.6, 19)), off: [170, -60] },
          { t: at('antibodies: tiny', 0.2), until: at('each made', 0.2), text: 'Antibody', to: arm((g) => closest(whites(g, (m, i) => m.type[i] === 2), 38, 20)), off: [190, 150] },
          { t: at('each made', 0.4), until: at('The alarm', 0.1), text: 'It fits: tagged', to: hold((g) => closest(germs(g, (p, i) => p.coat[i] > 0.4), 40.5, 20.7)), off: [150, -90] },
          { t: at('one shape of', -0.1), until: at('The alarm', 0.1), text: 'Another shape: no tag', to: hold((g) => closest(germs(g, (p, i) => p.coat[i] < 0.05), 40.9, 21.8)), off: [140, 110] },
        ],
      },
      {
        t: at('The alarm that', -0.3), query: `seed=3&${at0(19050)}`, rate: 'One second is about a minute',
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 60); look(g, 38, 8, 44, 860); },
        pins: [
          { t: at('The alarm that', 0.1), until: at('burns healthy'), text: 'Alarm', to: (g) => spot(g, 42.6, 11.6), off: [90, 80] },
          { t: at('calls the'), until: at('healthy'), text: 'Blood', to: (g) => spot(g, 36.4, 8.8), off: [-110, -70] },
          { t: at('burns healthy', 0.1), until: at('so other', 0.1), text: 'Burnt tissue', to: (g) => spot(g, 41.4, 9.6), off: [130, 110] },
          { t: at('have to', 0.1), until: at('And friendly', -0.1), text: 'Calms the alarm', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 3), 46, 6), at('have to', 0.1)), off: [-110, 120] },
        ],
      },
      {
        t: at('And friendly', -0.3), query: `seed=27&${at0(6640)}`, rate: 'One second is about three minutes',
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 158); look(g, 32, 7, 56, 860); },
        pins: [{ t: at('And friendly'), until: at('and help'), text: 'Friendly bacteria', to: (g) => spot(g, 35.95, 8.95), off: [-60, -130] }],
      },
      { // the same germs, once in the tissue and once on the chart
        t: at('What follows', -0.3), query: `seed=17&${at0(2160 - 17)}`,
        async setup(g) { g.key('h'); form = (await g.load('plates.js')).keyForm; dots.clear(); },
        frame(g, t, s) { run(g, s, 1); const k = ease((t - at('chase', 0.2)) / 1.6); look(g, mix(16, 15, k), mix(8, 9, k), mix(66, 46, k), mix(640, 330, k)); },
        over(el, t, g) {
          const a = ease((t - at('On this chart', -0.1)) / 0.5), x = sheet(el, a), live = ease((t - at('shape a germ')) / 0.5);
          x.save(); x.globalAlpha = live; cloud(x, g.sim); x.restore(); swarm(x, g.sim, live);
          for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) germ(x, form, 0.1 + i * 0.2, 0.1 + j * 0.2, between(t, at('this chart') + (i + j) * 0.12, at('shape a germ', 0.3)));
          dot(x, t);
        },
      },
      {
        t: at('The body learns one', -0.3), query: `seed=17&${at0(2160)}`, rate: 'One second is about four minutes',
        async setup(g) { g.key('h'); dots.clear(); },
        frame(g, t, s) { run(g, s, 219); look(g, 15, 9, 46, 330); },
        over(el, t, g) {
          const x = sheet(el, 1); cloud(x, g.sim); swarm(x, g.sim, 1);
          const late = ease((t - at('changed')) / 1.8);
          dot(x, t); tag(x, between(t, at('learns one', 0.2), at('changed', -0.2)), 'Antibodies', 0.6, 0.36, -190, 150);
          tag(x, between(t, at('changed'), at('germs move')), 'Germs that changed', mix(0.64, 0.78, late), mix(0.65, 0.84, late), mix(-200, -280, late), mix(85, -10, late));
        },
      },
      {
        t: at('The more the body', -0.3), query: `seed=5&${at0(8100)}`,
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 1); const k = ease(s / 3.2); look(g, 33.2, mix(11.5, 10.2, k), 52 * (135 / 52) ** k); },
        pins: [
          { t: at('The more the body', 0.2), until: at('trickier'), text: 'They make antibodies', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 2), 30.6, 12)), off: [-120, 110] },
          { t: at('Some of them', 0.3), until: at('Some let'), text: 'Germ in a friend’s coat', to: hold((g) => closest(germs(g, (p, i) => p.strain[i] === 9), 34.4, 9.1)), off: [220, -50] },
          { t: at('as a friend', -0.2), until: at('Some let'), text: 'A real friend', to: (g) => spot(g, 36, 10.05), off: [100, 100] },
        ],
      },
      {
        t: at('Some let', -0.3), query: `seed=8&${at0(8410)}`, rate: 'One second is about a minute',
        setup(g) { g.key('h'); }, frame(g, t, s) { run(g, s, 55); look(g, 15.2, 25.6, 118, 700); },
        pins: [
          { t: at('Some let', 0.1), until: at('live on'), text: 'White cell', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 0), 15.2, 26)), off: [-190, 120] },
          { t: at('live on', 0.1), until: at('And the body slowly', 0.1), text: 'Alive inside', to: hold((g) => closest(whites(g, (m, i) => m.type[i] === 0), 15.2, 26)), off: [-190, 120] },
        ],
      },
      { // the chart runs through eighty minutes, up to the moment the tissue is at
        t: at('And the body slowly', -0.3), query: `seed=17&${at0(BACK)}`, rate: 'One second is about half an hour',
        async setup(g) { g.key('h'); dots.clear(); past = (await g.load('sim.js')).createSim({ seed: 17 }); while (past.state.t < BACK - 80 * 180) { past.tick(); past.drainEvents(); } },
        frame(g, t, s) {
          const k = clamp((t - at('And the body slowly')) / 2.8);
          run(g, k < 1 ? 0 : 1, 1); look(g, 18, 9, 46, 330); g.$('canvas').style.opacity = mix(0.22, 1, ease((t - at('And the body slowly', 2.7)) / 0.6)); if (k === 1) this.rate = '';
          while (past.state.t < BACK - 80 * 180 * (1 - k)) { past.tick(); past.drainEvents(); }
        },
        over(el, t, g) {
          const now = past.state.t < BACK ? past : g.sim, x = sheet(el, 1); cloud(x, now); swarm(x, now, 1);
          tag(x, between(t, at('slowly forgets'), at('an old enemy')), 'Antibodies fade', 0.8, 0.84, -230, -60);
          tag(x, between(t, at('can come', 0.1), 99), 'An old shape, back again', 0.75, 0.86, -200, -90);
        },
      },
    ],
  };
};
