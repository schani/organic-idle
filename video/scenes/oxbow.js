const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const RED = '#b3391f', W = 13; // W: the river's width in map units

export default ({ at, end, beats, duration }) => {
  let pace = 1, pen, twin, floats, since, plug, focus = null, bank, loadSim, other;
  const rate = () => `One second is ${pace < 1.5 ? 'one year' : `${[2, 5, 10, 20, 50, 100, 150, 200].reduce((a, b) => (Math.abs(Math.log(b / pace)) < Math.abs(Math.log(a / pace)) ? b : a))} years`}`;

  // keys: [chapter time, year] …; the river's age glides through them.
  const play = (g, t, keys) => {
    const m = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0])), i = Math.max(0, keys.findLastIndex((k, i) => t >= k[0] && i < keys.length - 1));
    const [t0, y0] = keys[i], [t1, y1] = keys[i + 1], w = t1 - t0, u = clamp((t - t0) / w), at = (j) => (j < 1 || j >= m.length ? m[clamp(j, 0, m.length - 1)] : (2 * m[j - 1] * m[j]) / (m[j - 1] + m[j]));
    const want = y0 * (1 + 2 * u) * (1 - u) ** 2 + y1 * (3 - 2 * u) * u * u + w * at(i) * u * (1 - u) ** 2 - w * at(i + 1) * (1 - u) * u * u;
    g.year ??= g.sim.s.t; g.h.speed = Math.max(0, (want - g.year) * 30); g.year += g.h.speed / 30; pace = g.h.speed || pace;
  };
  const start = (g, full) => {
    g.key('h'); const { view } = g, draw = view.draw;
    view.draw = (h, f) => draw(Object.create(h, { speed: { value: 1 } }), f); // the water glitters at one pace, however fast the years go
    if (!full) { view.chrome = false; view.layout(g.win.innerWidth, 720, g.win.devicePixelRatio, [0, 0, g.win.innerWidth, 720], false); }
  };
  const look = (g, x, y, zoom) => { Object.assign(g.view, { cx: x, cy: y, zoom }); g.view.aim(); };
  const part = (g) => clamp(g.year - g.sim.s.t);

  const canvas = (el) => {
    const d = window.devicePixelRatio;
    if (!pen) { const c = document.createElement('canvas'); c.width = 1280 * d; c.height = 720 * d; c.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px'; el.append(c); pen = c.getContext('2d'); }
    el.style.opacity = 1; pen.setTransform(d, 0, 0, d, 0, 0); pen.clearRect(0, 0, 1280, 720); pen.lineCap = pen.lineJoin = 'round';
    document.querySelectorAll('#lines line').forEach((l) => { l.style.stroke = 'var(--ink)'; l.style.strokeWidth = 1.5; });
    return pen;
  };
  // Arrows that float along the outer bank and are as long as it is fast there.
  const nearest = (r, x, y) => { let b = 0, d = 1e9; for (let i = 1; i < r.n - 1; i++) { const e = (r.x[i] - x) ** 2 + (r.y[i] - y) ** 2; if (e < d) { d = e; b = i; } } return b; };
  const arrows = (g, [X, Y, count, step], a = 1) => {
    const r = g.sim.river, k = g.view.k; floats ??= Array.from({ length: count }, (_, n) => { const i = nearest(r, X, Y) + n * step; return { x: r.x[i], y: r.y[i], u: 0, v: 0, a: 1 - n / 100, fresh: true }; });
    for (const f of floats) {
      const i = nearest(r, f.x, f.y), j = Math.hypot(r.x[i + 1] - f.x, r.y[i + 1] - f.y) < Math.hypot(r.x[i - 1] - f.x, r.y[i - 1] - f.y) ? i + 1 : i - 1, dx = r.x[j] - r.x[i], dy = r.y[j] - r.y[i], q = clamp(((f.x - r.x[i]) * dx + (f.y - r.y[i]) * dy) / (dx * dx + dy * dy));
      const on = (p, o) => mix(o[i], o[j], q) + (mix(p[i], p[j], q) - mix(o[i], o[j], q)) * part(g), x = on(r.x, r.ox), y = on(r.y, r.oy);
      if (!f.fresh && Math.hypot(x - f.x, y - f.y) > 14) f.gone = true; if (f.gone) continue;
      f.x = x; f.y = y; const s = f.fresh ? 1 : 0.08; f.fresh = false; f.u += (mix(r.x[i] - r.ox[i], r.x[j] - r.ox[j], q) - f.u) * s; f.v += (mix(r.y[i] - r.oy[i], r.y[j] - r.oy[j], q) - f.v) * s;
      const c = 4, bx = 2 * r.x[i] - (r.x[i - c] ?? r.x[i]) - (r.x[i + c] ?? r.x[i]), by = 2 * r.y[i] - (r.y[i - c] ?? r.y[i]) - (r.y[i + c] ?? r.y[i]);
      const v = Math.hypot(f.u, f.v) || 1, nx = f.u / v, ny = f.v / v, show = nx * bx + ny * by > -4 && !floats.some((o) => o !== f && !o.gone && o.a > f.a && Math.hypot(o.x - x, o.y - y) < 26), L = Math.min(48, 150 * v) * Math.min(k, 3), [sx, sy] = g.view.toScreen(x + nx * (W / 2 + 4), y + ny * (W / 2 + 4)), ex = sx + nx * L, ey = sy + ny * L, h = Math.min(11, 4 + L * 0.3);
      f.a += ((show ? 1 : 0) - f.a) * 0.12;
      for (const [c, w] of [['#f4ecd8', 7], [RED, 3]]) { pen.globalAlpha = a * f.a * clamp(L / 8); pen.strokeStyle = c; pen.lineWidth = w; pen.beginPath(); pen.moveTo(sx, sy); pen.lineTo(ex, ey); pen.moveTo(ex - h * (nx + ny * 0.7), ey - h * (ny - nx * 0.7)); pen.lineTo(ex, ey); pen.lineTo(ex - h * (nx - ny * 0.7), ey - h * (ny + nx * 0.7)); pen.stroke(); }
    }
    pen.globalAlpha = 1;
  };
  // The same river from the same year on, with one force missing.
  const without = async (g, force) => { const o = JSON.parse(g.sim.save()); o.sheet.s.ablate = [force]; twin = (await g.load('sim.js')).loadSim(JSON.stringify(o)); };
  const ghost = (g, a, clear) => {
    while (twin.s.t < g.sim.s.t) { twin.tick(); twin.drainEvents(); }
    const r = twin.river, f = part(g); pen.beginPath();
    for (let i = 0; i < r.n; i++) pen.lineTo(...g.view.toScreen(r.ox[i] + (r.x[i] - r.ox[i]) * f, r.oy[i] + (r.y[i] - r.oy[i]) * f));
    pen.strokeStyle = RED; pen.globalAlpha = 0.28 * a; pen.lineWidth = W * g.view.k; pen.stroke(); pen.globalAlpha = a; pen.lineWidth = 2.5; pen.setLineDash([3, 8]); pen.stroke(); pen.setLineDash([]); pen.globalAlpha = 1;
    for (const id of ['head', 'rate']) { const b = document.getElementById(id).getBoundingClientRect(); pen.clearRect(b.x, b.y, b.width, b.height); }
    if (clear) { const q = pen.createLinearGradient(300, 0, 440, 0); q.addColorStop(0, '#000'); q.addColorStop(1, '#0000'); pen.globalCompositeOperation = 'destination-out'; pen.fillStyle = q; pen.fillRect(0, 0, 440, 720); pen.globalCompositeOperation = 'source-over'; } // room for the balances
  };
  const spot = (g, x, y) => g.view.toScreen(x, y), below = (g, x, y) => { const p = spot(g, x, y); return [p[0], p[1] + 20]; };
  // How it is within reach of a place: the share of ground under trees, and how far the bank moves in a year.
  const near = (g, [X, Y], R = 140) => {
    const { river: r, f, valley } = g.sim; let v = 0, n = 0, w = 0, m = 0;
    for (let i = 0; i < r.n; i++) if (Math.hypot(r.x[i] - X, r.y[i] - Y) < R) { v += Math.hypot(r.x[i] - r.ox[i], r.y[i] - r.oy[i]); n++; }
    for (let c = 0; c < f.veg.length; c++) if (!valley.upland[c] && Math.hypot(((c % 128) + 0.5) * 12.5 - X, (((c / 128) | 0) + 0.5) * 12.5 - Y) < R) { w += f.veg[c] / 4095; m++; }
    return { trees: w / m, speed: v / n };
  };
  const smooth = (was, year, sim) => { const q = near({ sim }, focus); if (!was) return { year, ...q }; const k = 1 - Math.exp((was.year - year) / 40); was.year = year; for (const p of ['trees', 'speed']) was[p] += (q[p] - was[p]) * k; return was; };
  const gauge = (g) => (bank = smooth(bank, g.year, g.sim));
  // The same years, but the trees near by are never felled (sign 1) or never grow back (-1).
  const otherwise = (g, sign) => { const sim = loadSim(g.sim.save()), was = sim.f.veg.slice(), cells = [...was.keys()].filter((c) => Math.hypot(((c % 128) + 0.5) * 12.5 - focus[0], (((c / 128) | 0) + 0.5) * 12.5 - focus[1]) < 260); other = { sign, sim, was, cells, bank: bank && { ...bank } }; };
  const gaugeOther = (g) => { const { sign, sim, was, cells } = other; while (sim.s.t < g.sim.s.t) { sim.tick(); sim.drainEvents(); for (const c of cells) if ((was[c] - sim.f.veg[c]) * sign > 0) sim.f.veg[c] = was[c]; } return (other.bank = smooth(other.bank, g.year, sim)); };
  const line = (g, p, color, a) => { const P = []; for (let i = 0; i < p.length; i += 2) P.push(spot(g, p[i], p[i + 1])); pen.beginPath(); pen.moveTo(...P[0]); for (let i = 1; i < P.length - 1; i++) pen.quadraticCurveTo(...P[i], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); pen.strokeStyle = color; pen.globalAlpha = a; pen.lineWidth = W * g.view.k; pen.stroke(); pen.globalAlpha = 1; };

  // Dots strewn over the ground's cells, each as strong as `how(cell, chance)` says.
  const strew = (g, color, size, many, how) => {
    pen.fillStyle = color; const frac = (x) => x - Math.floor(x);
    for (let c = 0; c < g.sim.f.veg.length; c++) for (let i = 0; i < many; i++) {
      const a = how(c, frac(Math.sin(c * 7.7 + i * 31.7) * 9871.3)); if (!a) continue;
      const [x, y] = spot(g, ((c % 128) + frac(Math.sin(c * 12.9 + i * 78.2) * 43758.5)) * 12.5, (((c / 128) | 0) + frac(Math.sin(c * 39.3 + i * 11.1) * 24634.6)) * 12.5);
      pen.globalAlpha = a; pen.beginPath(); pen.arc(x, y, size * g.view.k, 0, 7); pen.fill();
    }
    pen.globalAlpha = 1;
  };

  const loop = at('Water pushes', -0.3), roots = at('Tree roots', -0.3), flood = at('Floods leave', -0.3), town = beats.emerges - 0.3, clay = at('The old loops', -0.3), last = at('So the river', -0.3);
  const HOPE = [734, 302], cut = at('short cut'), lost = at('cleared it', 0.2), lake = (g) => g.sim.s.lakes.find((l) => l.born >= 3056);
  const OLD = [[125, 1328, 676, 0, 80], [156, 362, 575, -70, 110], [170, 520, 405, 60, -120], [189, 1216, 240, 60, 90], [206, 1044, 432, 20, 150]]; // old courses: number, a clear spot, where the name goes
  return {
    theme: { paper: '#f4ecd8', ink: '#2a2321', accent: RED },
    sound(g) { const { speed } = g.h; g.key('1'); g.h.speed = speed; }, // the game is silent until touched
    tugs: [
      { t: at('Water pushes'), left: 'Bends grow', right: 'Loops cut off', value: (g) => { const { bend, cut } = g.sim.s.flow; return 0.5 + 3 * (cut / (bend + cut) - 0.5); } },
      { t: at('Tree roots'), left: 'Roots hold', right: 'Water bites', value: (g) => (focus ? gauge(g).speed / 0.2 : 0.5) },
      { t: at('and clear the trees'), left: 'Woods grow', right: 'Axes clear', value: (g) => (focus ? 1.25 - 1.25 * gauge(g).trees : 0.5) },
    ],
    found: [{ t: at('it comes for'), until: end('holds again', 0.3), text: 'a river that comes for its towns' }],
    shots: [
      {
        t: 0, query: 'seed=16&warp=4510', shift: 60,
        setup: (g) => start(g),
        frame(g, t, s) { const k = ease(s / 9); look(g, mix(1010, 960, k), mix(410, 440, k), mix(1.95, 1.65, k)); },
      },
      {
        t: loop, query: 'seed=1&warp=2420&speed=0', shift: 170, get rate() { return rate(); },
        setup: (g) => start(g),
        frame(g, t, s) {
          const k = ease((t - loop) / 8), q = ease((t - cut - 1) / 4); look(g, mix(520, 505, k), mix(570, 600, k), mix(2.2, 2.5, k) + 0.25 * q);
          play(g, t, [[loop, 2420], [at('When a loop'), 2850], [at('meets itself', 0.5), 3035], [cut + 0.2, 3057], [at('curved lake'), 3074], [roots + 0.5, 3086]]);
        },
        pins: [
          { t: at('outside of a bend'), until: at('When a loop', 0.4), text: 'The outside of a bend', to: (g) => floats && spot(g, floats[3].x, floats[3].y), off: [-60, -130] },
          { t: at('swings round'), until: cut, text: 'Almost touching', to: (g) => spot(g, 579, 668), off: [200, -50] },
          { t: at('the old loop'), until: roots + 0.5, text: 'An oxbow', to: (g) => { const l = lake(g); return l && spot(g, l.p[l.p.length >> 2 << 1], l.p[(l.p.length >> 2 << 1) + 1]); }, off: [-60, -110] },
        ],
        over(el, t, g) { focus = [495, 597]; canvas(el); arrows(g, [430, 680, 7, 4], ease((t - at('hardest')) / 0.5) * ease((cut - t) / 0.4)); },
      },
      {
        t: roots, query: 'seed=5&warp=3312&speed=0', shift: 170, get rate() { return rate(); },
        async setup(g) { start(g); await without(g, 'roots'); },
        frame(g, t, s) { look(g, 577, 417, 2.4 + 0.03 * s); play(g, t, [[roots, 3312], [flood + 0.5, 3512]]); },
        pins: [
          { t: at('Tree roots'), until: flood + 0.5, text: 'Held by roots', to: (g) => { const r = g.sim.river, i = nearest(r, 600, 440); return spot(g, r.x[i], r.y[i]); }, off: [-90, 120] },
          { t: at('hold the banks'), until: flood + 0.5, text: 'The same river without roots', to: (g) => { const r = twin.river, i = nearest(r, 597, 350); return spot(g, r.x[i], r.y[i]); }, off: [60, -110] },
        ],
        over(el, t, g) { focus = [600, 430]; canvas(el); ghost(g, 1, true); },
      },
      {
        t: flood, query: 'seed=3&warp=738&speed=0', shift: 170, get rate() { return rate(); },
        setup(g) { start(g); since = g.sim.f.fert.slice(); },
        frame(g, t, s) {
          look(g, mix(590, 600, ease(s / 7)), 365, mix(3, 2.6, ease(s / 7)));
          play(g, t, [[flood, 738.9], [at('leave rich'), 740.2], [at('people settle'), 742.2], [at('by the water', 0.3), 753], [at('and clear the trees'), 790], [town + 0.5, 1120]]);
        },
        pins: [
          { t: at('Floods leave', 0.3), until: at('so people'), text: 'Rich mud', to: (g) => spot(g, 625, 415), off: [90, 110] },
          { t: at('people settle', 0.2), until: town + 0.5, text: 'A new town', to: (g) => below(g, 590, 355), off: [-90, 130] },
        ],
        over(el, t, g) {
          focus = [590, 355]; canvas(el); const { fert } = g.sim.f, a = ease((t - at('leave rich')) / 0.6) * ease((at('trees for fields') - t) / 1.2);
          if (a) strew(g, '#6b3d20', 0.75, 7, (c) => (fert[c] - since[c] > 60 ? a * clamp((fert[c] - since[c]) / 900, 0.2, 0.75) : 0));
        },
      },
      {
        t: town, query: 'seed=8&warp=9690&speed=0', get rate() { return rate(); },
        async setup(g) { start(g); focus = HOPE; ({ loadSim } = await g.load('sim.js')); otherwise(g, 1); },
        frame(g, t, s) {
          look(g, 734, mix(345, 330, ease(s / 12)), mix(2.9, 2.5, ease(s / 12)));
          play(g, t, [[town, 9690], [at('With the trees', 0.4), 9960], [at('starts to move'), 10030], [lost, 10101], [at('people leave', 0.3), 10125], [at('the bank holds'), 10560], [clay + 0.2, 10850]]);
          const { svg, data } = this.chart; if (other.sign > 0 && g.sim.s.t >= 10101) { otherwise(g, -1); data[0].length = 0; svg.children[1].textContent = 'Speed, no woods'; }
          if (svg) for (const i of [0, 1]) { svg.children[i].style.opacity = other.sign > 0 ? clamp((lost - 0.1 - t) / 0.3) : ease((t - at('woods return')) / 0.5); svg.children[i].style.strokeDasharray = i ? '' : '2 7'; }
        },
        pins: [
          { t: town + 0.3, until: lost, text: 'The town', to: (g) => below(g, ...HOPE), off: [40, 110] },
          { t: lost + 0.15, until: at('the woods return', 0.2), text: 'Lost to the river', to: (g) => spot(g, ...HOPE), off: [40, 110] },
          { t: at('the woods return', 0.3), until: clay + 0.5, text: 'Young woods', to: (g) => spot(g, 748, 352), off: [40, 110] },
        ],
        chart: { t: town + 0.3, w: 280, h: 140, room: 180, style: { right: '28px', bottom: '28px', padding: '14px 4px 14px 16px', background: '#f4ecd8ee', borderRadius: '4px' }, lines: [{ name: 'Speed, trees never felled', color: RED, lo: 0, hi: 0.2, value: (g) => gaugeOther(g).speed }, { name: 'Trees near the town', color: '#6f8f5e', lo: 0, hi: 0.8, value: (g) => gauge(g).trees }, { name: 'Speed of the bank', color: RED, lo: 0, hi: 0.2, value: (g) => gauge(g).speed }] },
        over(el, t, g) {
          canvas(el);
          if (g.sim.s.t >= 10110) { const { veg, dist } = g.sim.f; since ??= veg.slice(); strew(g, '#5f8a4c', 1.5, 3, (c, chance) => (dist[c] > 14 ? 0.85 * clamp(((veg[c] - since[c]) / 4095 - 0.08 - 0.5 * chance) * 12) : 0)); }
          arrows(g, [610, 395, 8, 5], ease((t - town) / 0.5));
        },
      },
      {
        t: clay, query: 'seed=18&warp=10700&speed=0', get rate() { return rate(); },
        async setup(g) { start(g); plug = g.sim.s.lakes.find((l) => l.id === 185); while (g.sim.s.t < 10760) g.sim.tick(); g.sim.drainEvents(); await without(g, 'clay'); },
        frame(g, t, s) { look(g, 430, 610, 3 - 0.04 * s); play(g, t, [[clay, 10760], [at('the river has'), 10880], [last + 0.5, 11180]]); },
        pins: [
          { t: at('old loops fill'), until: last + 0.5, text: 'Old river bed, now clay', to: (g) => { let b = 0, d = 1e9; for (let i = 0; i < plug.p.length; i += 2) { const e = Math.hypot(plug.p[i] - 521, plug.p[i + 1] - 712); if (e < d) { d = e; b = i; } } return spot(g, plug.p[b], plug.p[b + 1]); }, off: [-150, 72] },
          { t: at('the river has'), until: last + 0.5, text: 'Without the clay', to: (g) => { const r = twin.river, i = nearest(r, 350, 760); return spot(g, r.x[i], r.y[i]); }, off: [-170, 40] },
        ],
        over(el, t, g) { canvas(el); line(g, plug.p, '#7a4a2b', 0.75 * ease((t - at('loops fill')) / 1) * plug.fill); ghost(g, ease((t - at('the river has')) / 0.6)); },
      },
      {
        t: last, query: 'seed=16&warp=4540',
        setup: (g) => start(g, true),
        frame(g, t, s) { const k = ease(s / 4.5); look(g, mix(960, 800, k), mix(440, 500, k), mix(1.5, 1, k)); g.view.glow = OLD[Math.floor((t - at('Every coloured')) / 0.8)]?.[0] ?? -1; g.view.touch(); },
        pins: OLD.map(([k, x, y, dx, dy], i) => ({ t: at('Every coloured', i * 0.8), until: duration + 1, text: '', to(g) { this.el.textContent ||= `Year ${g.sim.s.ribbons.find((r) => r.k === k).t.toLocaleString('en')}`; return spot(g, x, y); }, off: [dx, dy] })),
        over: canvas,
      },
    ],
  };
};
