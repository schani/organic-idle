const mix = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const YEAR = 180, WORLD = 240, gap = (a, b) => { const d = Math.abs(a - b) % WORLD; return Math.min(d, WORLD - d); };

// The game's interface away, and the picture filling the frame.
const open = (g, m = -14) => { g.key('h'); g.view.margins = [m, m, m, m]; };

// Film time to game time, from [second, tick] pairs. The game runs as fast as it must to be there.
const along = (keys, t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, x] = keys[i], [b, y] = keys[i + 1]; return x + (y - x) * (t - a) / (b - a); };
const follow = (g, keys, t) => { g.h.speed = Math.max(0, (along(keys, t + 1 / 30) - g.sim.state.t) * 30); };

// Holds the light (`ph` the season, `hour` the time of day) and the weather still while years go by.
// Trees that fall do so at the pace of the film. `only` puts other trees in the picture.
async function steady(g, light) {
  const { skyInks } = await g.load('inks.js'), { leafing } = await g.load('sim.js'), { view } = g, { draw } = view, down = new Map();
  let scene, now = 0, stand = {};
  Object.defineProperty(view, 'scene', {
    get: () => scene,
    set(sc) {
      const { hour, mist = 0.3, only } = light, ph = light.ph ?? sc.ph;
      scene = Object.assign(sc, { ph, hour, mist, flash: 0, wonder: {}, wet: 0, snow: 0, wind: 0.25 * Math.sin(now * 0.8), deer: [], wolves: [], inks: skyInks(hour, ph, 0, false, 0, g.sim.state.world) });
      if (only) { sc.trees.push(...only(sc, view.L)); sc.trees.push = sc.far.push = () => {}; return; }
      sc.trees.push = (T) => {
        const { p } = T, own = light.ph === undefined ? {} : { leaf: { value: leafing(p.g, ph) } };
        if (p.fall) { if (!down.has(p.id)) down.set(p.id, now); own.fellAt = { value: sc.t - (now - down.get(p.id)) * (light.fall ?? 5) }; }
        T.p = Object.create(p, own); return Array.prototype.push.call(sc.trees, T);
      };
    },
  });
  view.notice = () => {}; // no lightning
  view.draw = (sim, f) => { now += f.dt; if (Object.getPrototypeOf(stand) !== sim.state) stand = Object.create(sim.state, { falling: { value: 0 } }); draw(new Proxy(sim, { get: (o, k) => (k === 'state' ? stand : o[k]) }), { ...f, speed: Math.min(f.speed, 9) }); };
}

// A closer look: the picture is drawn `max` times larger than the frame, and aim() puts its point (x, y), both 0 to 1, in the middle.
function lens(g, max) {
  for (const k of ['innerWidth', 'innerHeight']) { const v = g.win[k]; Object.defineProperty(g.win, k, { get: () => v * max }); }
  g.lens = { max }; aim(g, max, 0.5, 0.5);
}
function aim(g, z, x, y) {
  const c = g.win.document.querySelector('#sheet'), W = c.clientWidth, H = c.clientHeight, l = Object.assign(g.lens, { z, dx: Math.min(0, Math.max(W - W * z, W / 2 - x * W * z)), dy: Math.min(0, Math.max(H - H * z, H / 2 - y * H * z)) });
  c.style.transformOrigin = '0 0'; c.style.transform = `translate(${l.dx}px, ${l.dy}px) scale(${z})`;
}
const seen = (g, x, y) => (g.lens ? [x / g.lens.max * g.lens.z + g.lens.dx, y / g.lens.max * g.lens.z + g.lens.dy] : [x, y]);

// Trees as they stood in another run of the simulation: [tick, id] of each.
async function collect(g, seed, picks) {
  const { createSim } = await g.load('sim.js'), sim = createSim({ seed }), out = [];
  for (const [t, id] of picks) {
    while (sim.state.t < t) { sim.tick(); if (sim.state.t % 1000 === 0) sim.drainEvents(); }
    out.push(Object.assign(structuredClone(sim.state.plants.find((p) => p.id === id)), { seen: t }));
  }
  return out;
}
// Stands them in a row, `space` paces apart. grown(i) says how much of the i-th has grown, 0 to 1.
async function row(g, trees, space, grown) {
  const { formOf, leafing } = await g.load('sim.js'), { across, groundY } = await g.load('ground.js');
  return (sc, L) => trees.flatMap((q, i) => {
    const u = grown(i), wx = g.view.cam + (i - (trees.length - 1) / 2) * space; if (u <= 0) return [];
    const keep = q.len.map((l, k) => l * clamp((u * (q.n + 12) - k) / 12));
    const p = Object.create(q, Object.fromEntries(Object.entries({ n: Math.max(1, Math.ceil(q.n * u)), x: wx, sick: 0, char: 0, born: sc.t - q.seen + q.born, leaf: leafing(q.g, sc.ph) }).map(([k, value]) => [k, { value }])));
    return [{ p, x: across(L, sc.cam, 2, wx), y: groundY(L, sc.land, 2, wx) + L.H * 0.012, row: 2, form: formOf(q.g), keep, groundAt: () => 0 }];
  });
}

// The same forest, but one kind of weather for all the years between tick 2000 and tick t.
async function era(g, seed, k, t) {
  await g.swap({ seed }, 0);
  const s = g.own.state, run = (to) => { while (s.t < to) { g.own.tick(); if (s.t % 1000 === 0) g.own.drainEvents(); } };
  run(2000); s.era = k; s.eraTill = 1e9; run(t); g.own = null; // from here on the game runs it
}

// The light that reaches the ground, painted where it falls.
function sunlight(el, g, a) {
  const c = el.firstChild ?? el.appendChild(Object.assign(document.createElement('canvas'), { width: 1280, height: 720, style: 'position: absolute; inset: 0; mix-blend-mode: soft-light' })), q = c.getContext('2d'), { floor } = g.sim.state, n = floor.length, w = WORLD / n, S = g.view.U / g.view.dpr / g.lens.max * 1.2;
  q.clearRect(0, 0, 1280, 720); if (a <= 0) return;
  const lit = (x) => { const u = (((x / w - 0.5) % n) + n) % n, i = Math.floor(u); return mix(floor[i], floor[(i + 1) % n], u - i); };
  for (let x = 0; x < 1280; x += 4) { const v = a * ease((lit(g.view.cam + (x - 640) / S) - 0.2) / 0.5), f = q.createLinearGradient(0, 200, 0, 700); f.addColorStop(0, 'rgba(255, 236, 150, 0)'); f.addColorStop(0.75, `rgba(255, 236, 150, ${0.8 * v})`); f.addColorStop(1, `rgba(255, 240, 170, ${v})`); q.fillStyle = f; q.fillRect(x, 200, 4, 520); }
}

const near = (g, list) => list.filter((q) => gap(q.x, g.view.cam) < 32);
const crowns = (g) => near(g, g.sim.state.plants).filter((p) => !p.dead && p.top > 8);
const tree = (g, id, up, dx = 0) => { const q = g.view.project({ id }); return q && seen(g, q.x + dx, mix(q.y, q.top, up)); };
const beast = (g, type, list, k = 0) => { const it = list[k]; if (!it) return null; const q = g.view.spot({ type, it }); return seen(g, q.x, q.y - 13 * (g.lens?.max ?? 1)); };

export default ({ at, end, beats, duration }) => {
  const falls = at('A giant falls', 0.2);
  const years = [[beats.emerges - 0.6, 207 - (falls - beats.emerges + 0.6)], [falls, 207], [falls + 1.7, 211.6], [at('A pine', -1), 214], [at('A pine', -0.5), 440], [at('A pine', 0.8), 453], [end('up into the gap'), 960], [end('an oak waits', -0.4), 1470], [at('And in the end', -0.1), 1640], [at('it takes over'), 2255], [end('takes over', 0.5), 2400], [at('Meanwhile', 0.4), 2600]];
  const line = [[60, 21], [15810, 3537], [32310, 6716], [48690, 9665], [64530, 11892], [79860, 14104]], lineAt = at('Small changes', -0.2), step = (end('evolves') - lineAt - 1.2) / 5;
  const day = { ph: 0.2, hour: 0.05, mist: 0.25 }, last = { ph: 0.3, hour: 0.2, mist: 0.12 };
  let now = 0;
  return {
    titleUntil: at('Every tree', -0.2),
    theme: { paper: '#f3ead6', ink: '#26242e', accent: '#b5382a' },
    tugs: [
      { t: at('Trees race'), left: 'Wind', right: 'Light', value: (g) => (Math.max(0, ...near(g, g.sim.state.plants).filter((p) => !p.dead).map((p) => p.top)) - 24) / 30 },
      { t: at('When one kind'), left: 'A common kind', right: 'Its disease', value: (g) => { const l = crowns(g), w = l.reduce((a, p) => a + p.all, 0); return l.reduce((a, p) => a + p.all * Math.min(1, p.sick), 0) / (w || 1) * 2.4; } },
      { t: at('Dead leaves'), left: 'Soil', right: 'Fire', value: (g) => g.sim.state.burn.reduce((a, v) => a + (v > 0), 0) / 16 },
      { t: at('Deer eat'), left: 'Deer', right: 'Wolves', value: (g) => { const d = near(g, g.sim.state.deer); return 1.8 * d.filter((q) => g.sim.state.wolves.some((w) => gap(q.x, w.x) < 8)).length / (d.length || 1); } },
    ],
    found: [
      { t: at('Ecologists call'), until: end('spells it out', 0.5), text: 'the order in which trees take over' },
      { t: at('the forest evolves', -0.6), until: duration + 1, text: 'one kind of tree turning into another' },
    ],
    async sound(g) { g.key('m'); g.key('m'); },
    shots: [
      {
        t: 0, query: 'seed=9&warp=6045', setup(g) { open(g); },
        frame(g, t) { const m = mix(-14, 34, ease((t - at('woodblock')) / 1.4)); g.view.margins = [m, m, m, m]; g.view.cam = 60.4 + t * 0.32; g.h.speed = 1; },
      },
      {
        t: at('Every tree', -0.3), query: 'seed=11&warp=630', rate: 'One second is about half a year',
        async setup(g) { open(g); lens(g, 1.7); await steady(g, { hour: 0.2 }); },
        frame(g, t, s) { g.view.cam = 56; const k = ease((s - 0.8) / 2.6); aim(g, mix(1.7, 1, k), mix(0.66, 0.5, k), 0.72); follow(g, [[at('Every tree', -0.3), 652], [beats.systems, 1140]], t); },
        pins: [
          { t: at('inherited', -0.7), until: end('parents', 0.6), text: 'Parent', to: (g) => tree(g, 456, 0.6), off: [-120, -30] },
          { t: at('inherited', -0.1), until: end('parents', 0.6), text: 'Child', to: (g) => tree(g, 583, 0.6), off: [130, -60] },
        ],
      },
      {
        t: at('Trees race', -0.3), query: 'seed=10&warp=440', setup(g) { open(g); },
        frame(g, t, s) { g.view.cam = 158 + s * 0.2; const hit = at('catches the wind', -0.1); follow(g, [[hit - 5, 454], [hit, 459], [hit + 1.6, 464]], t); },
        pins: [
          { t: at('The tallest', 0.2), until: at('catches', 0.1), text: 'Tall: in the light', to: (g) => tree(g, 135, 0.8), off: [210, -20] },
          { t: at('The tallest', 0.7), until: at('catches', 0.1), text: 'Short: in the shade', to: (g) => tree(g, 420, 0.38), off: [-60, 100] },
        ],
      },
      {
        t: at('When one kind', -0.3), query: 'seed=14&warp=100', rate: 'One second is about four months',
        async setup(g) { open(g); await steady(g, { ph: 0.38, hour: 0.2 }); },
        frame(g, t, s) { g.view.cam = 160 + s * 0.3; follow(g, [[at('When one kind', -0.3), 116], [at('spreads', 0.4), 322], [at('Dead leaves'), 345]], t); },
        pins: [
          { t: at('gets common', -0.3), until: at('disease', 0.2), text: 'Oak: a common kind', to: (g) => tree(g, 20, 0.6, 45), off: [-240, -40] },
          { t: at('disease', 0.1), until: at('spreads', 0.4), text: 'Sick', to: (g) => tree(g, 20, 0.6, 45), off: [120, -110] },
          { t: at('spreads', 0.1), until: at('Dead leaves', 0.2), text: 'Another kind: spared', to: (g) => tree(g, 263, 0.72, 50), off: [40, 230] },
        ],
      },
      {
        t: at('Dead leaves', -0.3), query: 'seed=24&warp=2240',
        setup(g) { open(g); lens(g, 1.7); }, frame(g, t, s) { g.view.cam = 184 + s * 0.4; aim(g, 1.35 + s * 0.05, 0.5, 0.75); follow(g, [[at('Dead leaves', -0.3), 2256], [at('feed fire'), 2264], [at('Deer eat'), 2269]], t); },
        pins: [{ t: at('Dead leaves'), until: at('feed fire', -0.2), text: 'Dead leaves and wood', to: (g) => { const q = g.view.spot({ type: 'ground', it: { x: 176 } }); return seen(g, q.x, q.y); }, off: [70, 52] }],
      },
      {
        t: at('Deer eat', -0.3), query: 'seed=2&warp=7050',
        setup(g) { open(g); lens(g, 2.3); }, frame(g, t, s) { g.view.cam = 100; aim(g, 2 + s * 0.05, 0.5, 0.78); follow(g, [[at('Deer eat', -0.3), 7069], [beats.emerges, 7073.5]], t); },
        pins: [
          { t: at('wolves follow', -0.1), until: beats.emerges + 0.1, text: 'Wolves', to: (g) => beast(g, 'wolf', [...g.sim.state.wolves].sort((a, b) => gap(a.x, 97) - gap(b.x, 97))), off: [-40, -90] },
        ],
      },
      {
        t: at('So nobody', -0.3), query: 'seed=110&warp=190',
        get rate() { const k = along(years, now), y = (k - 208) / YEAR; return now < at('A pine', -1) ? '' : `Year ${1 + Math.floor(Math.max(0, y))} after the fall${k > 439 && k < 600 ? ': another storm' : ''}`; },
        async setup(g) { open(g); lens(g, 1.2); await steady(g, day); },
        frame(g, t) { now = t; aim(g, mix(1, 1.2, ease((t - at('it takes over')) / 6)), 0.55, 0.3); const k = ease((t - falls - 0.6) / 1.8); day.hour = mix(0.05, 0.2, k); day.ph = mix(0.2, 0.35, k); day.fall = t < falls + 3 ? 2 : 5; g.view.cam = 144 + 0.12 * (t - beats.emerges); follow(g, years, t); },
        over: (el, t, g) => sunlight(el, g, ease((t - falls - 0.9) / 0.8) * ease((end('up into the gap') - t) / 1.2)),
        pins: [
          { t: at('light reaches'), until: at('A pine', 0.1), text: 'Light on the ground: 5 times more', to: () => [610, 610], off: [-210, 46] },
          { t: at('races up'), until: end('the gap', 0.3), text: 'Pine: needs full sun', to: (g) => tree(g, 501, 0.8), off: [190, -40] },
          { t: at('an oak', -0.2), until: at('And in the end', 0.2), text: 'Oak: can live in shade', to: (g) => tree(g, 642, 0.7), off: [-190, 30] },
          { t: at('it takes over'), until: at('call that'), text: 'The same oak', to: (g) => tree(g, 642, 0.75), off: [-190, -40] },
        ],
      },
      {
        t: at('Meanwhile', -0.3), games: ['seed=2&warp=20', 'seed=2&warp=20', 'seed=2&warp=20'], rate: 'One forest, about 60 years later',
        async setup(...gs) { for (const [i, k] of ['wind', 'rain', 'sun'].entries()) { const g = gs[i]; open(g); await era(g, 2, k, [11800, 11800, 12460][i]); await steady(g, { ph: 0.3, hour: 0.2, mist: 0.2 }); g.view.cam = 80; } },
        frame(a, b, c, t) { // each picture comes up with its word
          for (const [g, w] of [[a, 'stormy'], [b, 'wet'], [c, 'dry']]) { g.view.cam = 80; g.h.speed = 25; g.$('#sheet').style.opacity = mix(0.4, 1, ease((t - at(w, -0.15)) / 0.4)); }
        },
        pins: ['stormy', 'wet', 'dry'].map((w, i) => ({ t: at(w, -0.1), until: lineAt + 0.2, text: ['60 stormy years: low trees, many stems', '60 wet years: tall, broad leaves', '60 dry years: pines, small leaves'][i], to: () => [213 + 427 * i, 676], bare: true })),
      },
      {
        t: lineAt, query: 'seed=9&warp=40', settle: 0.2, rate: 'One line of descent: 87 generations',
        async setup(g) { open(g); last.only = await row(g, await collect(g, 5, line), 17, (i) => ease((now - lineAt - 0.1 - i * step) / 1.3)); await steady(g, last); },
        frame(g, t) { now = t; g.view.cam = 118 + 0.1 * (t - lineAt); g.h.speed = 1; last.hour = mix(0.2, 0.52, ease((t - lineAt) / (duration - lineAt))); },
        pins: line.map(([t, id], i) => ({ t: lineAt + 0.3 + i * step, until: duration + 1, text: `Year ${1 + Math.floor(t / YEAR)}`, to: (g) => { const T = g.view.scene?.trees.find((T) => T.p.id === id); return T && [T.x / g.view.dpr - 14, T.topY / g.view.dpr - 40]; }, bare: true })),
      },
    ],
  };
};
