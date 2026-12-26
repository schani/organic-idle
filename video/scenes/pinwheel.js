const mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const TAU = 2 * Math.PI, GREEN = '#b7e6a4';

let geo; // the rings of the disc, from the game
const ready = async (g) => { geo ??= await g.load('sim.js'); g.key('h'); };
const ringOf = (c) => { let k = 0; while (k < geo.NR - 1 && geo.OFF[k + 1] <= c) k++; return k; };
const place = (g, c) => { const k = ringOf(c), a = TAU * ((c - geo.OFF[k] + 0.5) / geo.NCELL[k] + g.sim.s.phase[k]); return [geo.RAD[k] * Math.cos(a), geo.RAD[k] * Math.sin(a)]; };
const spot = (g, c) => { const p = g.view.cell(c); return p && [p[0], p[1]]; };
// New clusters within reach of cell c, whose stars are now exploding, against room for more.
const blasts = (g, c) => { const [x, y] = place(g, c), n = g.sim.s.burn.filter((b) => { const [u, v] = place(g, b); return Math.hypot(u - x, v - y) < 12; }).length; return n / (n + 9); };
const svg = (el, tag, set = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(set)) e.setAttribute(k, v); el.append(e); return e; };
const sheet = (el) => { el.innerHTML = ''; return svg(el, 'svg', { width: 1280, height: 720 }); };
const lines = () => document.querySelectorAll('#lines line').forEach((l) => { l.style.stroke = 'var(--ink)'; l.style.strokeWidth = 1.5; }); // the stage draws them in the paper's colour
// Thin rings: the blasts of new clusters near cell c, five seconds after their birth.
const rings = (box, g, t, c, reach) => {
  const s = g.sim.s, me = place(g, c), unit = g.view.scale() / 60; box.innerHTML = '';
  if (s.t !== box.tick) { box.tick = s.t; box.since = t; }
  for (const b of s.burn) {
    const u = (s.t + Math.min(1, (t - box.since) * g.h.speed) - s.born[b] - 5) / 4, p = place(g, b); if (u < 0 || u > 1 || Math.hypot(p[0] - me[0], p[1] - me[1]) > reach) continue;
    const [x, y] = spot(g, b); svg(box, 'circle', { cx: x, cy: y, r: 6 + 3 * unit * u ** 0.6, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-opacity': 0.8 * (1 - u) });
  }
};
// A cloud on its way down to cell c. The game lets it fall from above or below: side 1 or -1.
const falling = (g, c, side) => {
  const [x, y] = place(g, c), now = g.sim.s.t, q = g.sim.s.clouds.map((q) => ({ q, d: Math.hypot(q.r * Math.cos(TAU * q.a) - x, q.r * Math.sin(TAU * q.a) - y) })).sort((a, b) => a.d - b.d)[0]; if (!q || q.d > 20) return spot(g, c);
  const e = (q.q.at - now) / 24, a = TAU * q.q.a - 0.35 * e, r = (q.q.r / geo.ROUT) * (1 + 0.12 * e), p = g.view.at(r * Math.cos(a), r * Math.sin(a), side * 0.42 * e * e); return p && [p[0], p[1]];
};

export default ({ at, end, beats, duration }) => {
  let focus = null, ink, marks, row;
  const FIRE = 2765, NEXT = 2923, PATCH = 5959, WORLD = 4894;
  // The age at which a shot must start for the galaxy to be `age` seconds old at chapter time `t`.
  const warp = (age, t, from, speed) => Math.round(age - speed * (t - from + 1));
  const fire = at('Where gas piles', -0.3), hole = at('But explosions', -0.3), core = at('In the centre', -0.3), shape = at('Now look', -0.3), quiet = at('And in the quiet', -0.3);
  const lit = at('lights up as'), dies = at('explodes nearby', 0.3);
  const visit = (g, c, zoom) => { g.view.set({ zoom, tilt: 0.5 }); g.view.visit(c, zoom); g.view.settle(); };
  return {
    theme: { paper: '#06080d', ink: '#e6ebf0', accent: '#ff7d98' },
    sound: (g) => g.key('m'),
    tugs: [
      { t: at('Where gas piles'), left: 'Gravity', right: 'Explosions', value: (g) => (focus !== null ? blasts(g, focus) : g.sim.s.avg.births / g.sim.s.avg.slow - 0.5) },
      { t: at('But explosions'), left: 'Gas rains in', right: 'Gas blown out', value: (g) => { const a = g.sim.s.avg; return (a.wind / (a.rain + a.wind) - 0.3) / 0.45; } },
      { t: at('In the centre'), left: 'Hole starved', right: 'Hole feeding', value: (g) => g.sim.s.core.power / 3 },
    ],
    found: [{ t: at('Nothing in the code'), until: end('form again', 0.1), text: 'spiral arms' }],
    shots: [
      {
        t: 0, query: 'seed=2&warp=15876', shift: 110,
        async setup(g) { await ready(g); g.h.speed = 1.6; },
        frame(g, t, s) { const k = ease(s / 8.5); g.view.set({ tilt: mix(0.98, 0.8, k), roll: mix(0.42, 0.56, k), zoom: mix(1.62, 1.3, k), x: mix(0.02, -0.03, k), y: mix(-0.1, -0.07, k) }); },
      },
      {
        t: fire, query: `seed=1&warp=${warp(869, lit, fire, 1.5)}`, shift: 170,
        async setup(g) { await ready(g); visit(g, FIRE, 6.5); },
        frame(g, t, s) {
          focus = FIRE; const k = ease((t - at('The blast squeezes', 1.5)) / 5);
          g.h.speed = mix(1.5, 4, k); g.view.cam.zoom = mix(6.5 + 0.2 * Math.min(s, 6), 3.6, k);
        },
        pins: [
          { t: at('gas piles'), until: at('lights up as', -0.1), text: 'A cloud of cold gas', to: (g) => spot(g, FIRE), off: [170, -130] },
          { t: at('as new stars', 0.2), until: at('and explode', -0.3), text: 'New stars', to: (g) => spot(g, FIRE), off: [170, -130] },
          { t: at('explode. The'), until: at('squeezes', 0.2), text: 'An explosion', to: (g) => spot(g, FIRE), off: [170, -130] },
          { t: at('which lights up'), until: at('so star birth', 0.6), text: 'Next door lights up', to: (g) => spot(g, NEXT), off: [170, -130] },
        ],
        over(el, t, g) {
          lines(); ink ??= sheet(el); el.style.opacity = 1; rings(ink, g, t, FIRE, t < at('so star birth', 0.4) ? 9 : 0);
        },
      },
      {
        t: hole, query: `seed=4&warp=${warp(3001, end('back down', -0.6), hole, 4)}`, shift: 170, rate: 'One second is 4 million years',
        async setup(g) { await ready(g); g.h.speed = 4; visit(g, PATCH, 4); },
        frame(g, t, s) { focus = null; g.view.cam.zoom = mix(3.6, 4.4, ease(s / 7)); g.view.band(t > at('until fresh', -0.3) ? 2 : 0); },
        pins: [
          { t: at('and a burnt-out'), until: at('until fresh', -0.3), text: 'Burnt out', to: (g) => spot(g, PATCH), off: [170, -130] },
          { t: at('until fresh', 0.1), until: core + 0.5, text: 'Fresh gas falling in', to: (g) => falling(g, PATCH, 1), off: [170, -130] },
          { t: at('until fresh', 0.1), until: core + 0.5, text: 'Radio view: only the gas', to: () => [810, 60], bare: true },
        ],
        over(el, t, g) { lines(); ink ??= sheet(el); el.style.opacity = 1; rings(ink, g, t, PATCH, t < at('and a burnt-out') ? 26 : 0); },
      },
      {
        t: core, query: `seed=8&warp=${warp(3778, at('flares up'), core, 3)}`, shift: 170,
        async setup(g) { await ready(g); g.h.speed = 3; },
        frame(g, t, s) { focus = null; g.h.speed = mix(3, 8, ease((t - at('flares up')) / 2)); g.view.set({ zoom: mix(3.2, 2.1, ease((t - at('When enough')) / 3)), tilt: mix(1.05, 1.2, ease(s / 6)), roll: 0.25 }); },
        pins: [
          { t: at('sits a black'), until: at('gas falls in'), text: 'Black hole', to: (g) => { const p = g.view.at(0, 0, 0); return p && [p[0], p[1]]; }, off: [170, -130] },
          { t: at('its own wind'), until: core + 9, text: 'Its wind', to: (g) => { const p = g.view.at(0.1, 0, 0.26); return p && [p[0], p[1]]; }, off: [170, -40] },
        ],
        over: lines,
      },
      {
        t: shape, query: 'seed=4&warp=3696', rate: 'One second is 4 million years',
        async setup(g) { await ready(g); g.h.speed = 4; },
        frame(g, t, s) { g.view.set({ tilt: 0.38, roll: 0.42, zoom: 1.02, x: 0, y: 0 }); },
        over(el, t, g) {
          if (!ink) { ink = sheet(el); row = svg(ink, 'polyline', { fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-opacity': 0.55 }); }
          if (!marks && t >= at('The inside')) { // one cell in every third ring, along one straight line out from the centre
            marks = []; for (let k = 6; k < 54; k += 3) { const a = (((0.62 - g.sim.s.phase[k]) % 1) + 1) % 1; marks.push({ c: geo.OFF[k] + Math.min(geo.NCELL[k] - 1, Math.floor(a * geo.NCELL[k])), e: svg(ink, 'circle', { r: 5, fill: '#fff' }) }); }
          }
          if (!marks) return;
          const a = ease((t - at('The inside')) / 0.5) * ease((end('stretched into a curve', 0.9) - t) / 0.5), P = marks.map((q) => spot(g, q.c));
          marks.forEach((q, i) => { q.e.setAttribute('cx', P[i][0]); q.e.setAttribute('cy', P[i][1]); }); row.setAttribute('points', P.map((p) => p.join()).join(' ')); ink.style.opacity = a; el.style.opacity = 1;
        },
      },
      {
        t: at('Nothing in the code', -0.6), games: ['seed=4', 'seed=4&warp=3560'], rate: 'One second is 40 million years',
        async setup(a, b) {
          await ready(a); await ready(b);
          (await a.load('worlds.js')).GROUNDS.home.spin.splice(0, 2, 480, 1e4); // turns like a plate
          a.h.reset(4); a.h.catchup = { done: 0, total: 3560, wall: 0, limit: Infinity };
          while (a.h.catchup) { a.win.__clock.step(33); await a.win.__clock.sleep(4); }
          a.h.speed = b.h.speed = 40;
        },
        frame(a, b) { for (const g of [a, b]) g.view.set({ tilt: 0.4, roll: 0.42, zoom: 0.86, x: 0, y: 0 }); },
        pins: [
          { t: at('Nothing in the code', -0.2), until: end('form again', 0.1), text: 'If it turned all in one piece', to: () => [320, 124], bare: true },
          { t: at('Nothing in the code', -0.2), until: end('form again', 0.1), text: 'The inside gets ahead', to: () => [960, 124], bare: true },
        ],
      },
      {
        t: quiet, query: `seed=10&warp=${warp(1788, dies, quiet, 3)}`, rate: 'One second is 3 million years',
        async setup(g) { await ready(g); g.h.speed = 3; visit(g, WORLD, 5); },
        frame(g, t, s) { g.view.cam.zoom = 4.6 + s * 0.22; },
        pins: [
          { t: at('worlds come'), until: dies, text: 'A living world', to: (g) => spot(g, WORLD), off: [170, 130] },
          { t: dies + 0.3, until: duration + 1, text: 'Gone', to: (g) => spot(g, WORLD), off: [170, 130] },
        ],
        over(el, t, g) {
          lines(); if (!ink) { ink = sheet(el); row = svg(ink, 'circle', { r: 13, fill: 'none', stroke: GREEN, 'stroke-width': 2.5 }); marks = svg(ink, 'g'); } rings(marks, g, t, WORLD, t > dies - 1.6 ? 5 : 0);
          const [x, y] = spot(g, WORLD), alive = g.sim.s.worlds.some((w) => w.c === WORLD); row.setAttribute('cx', x); row.setAttribute('cy', y); row.style.opacity = alive ? 1 : 0; el.style.opacity = 1;
        },
      },
    ],
  };
};
