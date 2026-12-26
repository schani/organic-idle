const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (t, a, b, s = 0.35) => ease((t - a) / s) * ease((b - t) / s), TAU = 2 * Math.PI, W = 1280, H = 720;
const PRE = 2; // seconds each shot runs before it is seen

// Puts another run of the pond behind the picture. The game's own clock and sound go on driving it.
function lend(g, sim, each) {
  let cur = sim; const to = g.sim;
  for (const k of Object.keys(sim)) Object.defineProperty(to, k, { configurable: true, get: () => cur[k] });
  Object.defineProperty(to, 'tick', { configurable: true, get: () => () => { cur.tick(); cur = each?.(cur) ?? cur; } });
}
const until = (sim, tick) => { for (let i = 0; sim.s.tick < tick; i++) { sim.tick(); if (i % 999 === 0) sim.drainEvents(); } sim.drainEvents(); return sim; };
// Shows seed `seed` so that the shot starts at second `from` of its life.
async function open(g, seed, from, each) {
  const { createSim } = await g.load('sim.js');
  lend(g, until(createSim({ seed }), Math.round((from - PRE) * 4)), each); g.h.speed = 1; g.late = true;
  const { frame } = g.view; g.part = 0; g.view.frame = (h, t) => { g.part = t.alpha; return frame(h, t); };
  g.css('.ui > * { display: none } .ui .sky { opacity: 0 }');
}
// Picture and sound are made in separate runs: both must be at the same moment of the game's own clock.
function keep(g, s, from) {
  if (!s) return;
  const due = (from + s) * 4 - 0.5, off = () => due - (g.sim.s.tick - 1 + g.part);
  if (g.late) { g.late = false; while (off() > 0.5) g.sim.tick(); }
  g.h.speed = 1 + clamp(off() * 2, -0.25, 0.25);
}
// Points the camera: world point `p` stands at `x, y` of the picture.
function aim(g, p, zoom, x = 760, y = 400) {
  const { cam } = g.view; cam.zoom = cam.zoomTo = 1; cam.cx = cam.cy = cam.cxTo = cam.cyTo = 0;
  const [px, py] = g.view.toScreen(...p); cam.zoom = cam.zoomTo = zoom;
  cam.cx = cam.cxTo = (px / W) * 2 - 1 - ((x / W) * 2 - 1) / zoom; cam.cy = cam.cyTo = 1 - (py / H) * 2 - (1 - (y / H) * 2) / zoom;
}
const frog = (g, i, up = 0.2) => { const q = g.view.frogs.get(i); return q && !q.gone ? g.view.toScreen(q.x, q.y + up, q.z) : null; };
const callers = (g) => { const { f } = g.sim, v = []; for (let i = 0; i < 256; i++) if (f.uid[i] && f.on[i]) v.push(i); return v; };
const mean = (g, k) => { const v = callers(g); return v.length ? v.reduce((a, i) => a + g.sim.f[k][i], 0) / v.length : 0; };
// A bat needs a second to come down, so it sets off early. It passes two metres up: aimed at the point where, seen from here, it covers the frog.
const LEAD = 0.97;
function bat(g, x, z, prey) {
  const { strike } = g.view, { events } = g.win.__audio, k = 3 / 4.8; let gone = false;
  g.view.strike = () => {}; g.win.__audio.events = (ev, ...a) => events(ev.filter((e) => e.type !== 'bat'), ...a);
  return (s, hit) => {
    const q = g.view.frogs.get(prey); if (q?.gone && !q.left) { q.left = s > hit; q.gone = g.win.performance.now() / 1000 - (q.left ? 0.4 : 0); } // he leaves with the bat
    if (!gone && s >= hit - LEAD) { gone = true; strike(9 + (x - 9) * k, -5.5 + (z + 5.5) * k - 1.9, true); events([{ type: 'bat', x: x / 18, y: z / 13, hit: true }], g.h, 18, 13); }
  };
}
const PAPER = '#0b1f29', INK = '#ece3c8', WARM = '#ffb45e', RED = '#ff7a5c', GREEN = '#a9d66b';
// A drawing over the picture: `text` of an SVG, new in every frame.
const draw = (el, a, text) => { el.innerHTML = a > 0.01 ? `<svg width="${W}" height="${H}" opacity="${a.toFixed(3)}" style="position:absolute;left:0;top:0;opacity:${a.toFixed(3)};font:600 18px Schibsted">${text}</svg>` : ''; };
const box = (x, y, w, h, o = 0.86) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${PAPER}" fill-opacity="${o}"/>`;
const word = (x, y, text, fill = INK, more = '') => `<text x="${x}" y="${y}" fill="${fill}" ${more}>${text}</text>`;

// Two frogs' calls on two lines; where they overlap neither is heard.
function lanes(el, t, g, a, i, j, warn) {
  const now = g.win.performance.now() / 1000, X = 876, Y = 584, w = 360, sec = 3.4, px = w / sec, log = (g.calls ??= [[], []]);
  [i, j].forEach((k, n) => { const q = g.view.frogs.get(k); if (q && q.call > 0 && log[n].at(-1)?.[0] !== q.call) log[n].push([q.call, q.dur]); });
  const at = (u) => X + w - (now - u) * px, bars = (n) => log[n].filter(([u, d]) => u < now && now - u < sec + d).map(([u, d]) => [Math.max(X, at(u)), at(Math.min(now, u + d))]);
  const A = bars(0), B = bars(1), both = A.flatMap(([p, q]) => B.map(([r, s]) => [Math.max(p, r), Math.min(q, s)])).filter(([p, q]) => q > p + 1);
  const row = (v, y) => v.map(([p, q]) => `<rect x="${p}" y="${y}" width="${Math.max(2, q - p)}" height="18" rx="3" fill="${WARM}"/>`).join('');
  const link = (k, y) => { const p = frog(g, k, 0.1); return p ? `<path d="M${X - 14} ${y}L${p[0]} ${p[1]}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/><circle cx="${p[0]}" cy="${p[1]}" r="6" fill="${WARM}" stroke="${INK}" stroke-width="2.5"/>` : ''; };
  draw(el, a, link(i, Y + 19) + link(j, Y + 51) + box(X - 14, Y - 6, w + 28, 112) + `<path d="M${X} ${Y + 19}h${w}M${X} ${Y + 51}h${w}" stroke="${INK}" stroke-opacity=".25" stroke-width="2"/>` + row(A, Y + 10) + row(B, Y + 42)
    + both.map(([p, q]) => `<rect x="${p}" y="${Y + 6}" width="${q - p}" height="58" rx="3" fill="${RED}"/>`).join('') + word(X, Y + 92, 'Overlap: neither is heard', RED, `opacity="${warn}"`));
}

// Each call as a line of light over its frog: a beat makes them stand up together, a wave runs through them.
function beams(g, up, kind) {
  const now = g.win.performance.now() / 1000, { f, s } = g.sim; let d = '';
  for (const [i, q] of g.view.frogs) {
    const c = now - q.call, k = s.kinds[f.sp[i]]; if (c < 0 || c > 1.6 || !k || q.gone || (kind !== undefined && f.sp[i] !== kind)) continue;
    const [x, y, m] = g.view.toScreen(q.x, 0.25, q.z), e = Math.min(1, c / 0.08) * Math.exp(-c * 2.6), h = up * m * e, ink = g.view.ink(k.hue, 1);
    d += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}V${(y - h).toFixed(1)}" stroke="${ink}" stroke-width="${(0.055 * m).toFixed(1)}" stroke-opacity="${(0.95 * Math.min(1, e * 1.6)).toFixed(2)}" stroke-linecap="round"/>`;
  }
  return d;
}

// Each frog's place in its own beat, as a hand on a clock.
function dial(el, g, a, X, Y, due, under) {
  const { f, env } = g.sim, R = 96, dt = clamp((due - g.sim.s.tick) / 4, 0, 0.25), was = (g.dots ??= new Map()), now = new Map(); let c = 0, z = 0;
  for (const i of callers(g)) {
    const to = f.phase[i] + f.rate[i] * env.tempo * dt; let p = was.get(i) ?? to; p += f.rate[i] * env.tempo / 30; let e = to - p; e -= Math.round(e); p += e * 0.25; now.set(i, p); c += Math.cos(TAU * p); z += Math.sin(TAU * p);
  }
  g.dots = now;
  const dots = [...now.values()].map((p) => { const u = p - Math.floor(p), hot = Math.exp(-u * 9); return `<circle cx="${X + R * Math.sin(TAU * u)}" cy="${Y - R * Math.cos(TAU * u)}" r="${(6.5 + 5 * hot).toFixed(1)}" fill="${hot > 0.12 ? WARM : '#8fb7ad'}" fill-opacity=".9" stroke="${PAPER}" stroke-width="1.5"/>`; }).join('');
  draw(el, a, under + `<circle cx="${X}" cy="${Y}" r="${R + 24}" fill="${PAPER}" fill-opacity=".8"/><circle cx="${X}" cy="${Y}" r="${R}" fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="2"/><path d="M${X} ${Y - R - 13}V${Y - R + 13}" stroke="${INK}" stroke-width="2.5"/>${dots}`
    + word(X, Y - 4, 'Each dot is a frog.', INK, 'text-anchor="middle" font-size="16"') + word(X, Y + 18, 'At the top, it sings.', INK, 'text-anchor="middle" font-size="16"'));
}

// The fright, as it runs over the water, and how many still sing.
function fright(el, g, s, hit, x, z, a) {
  const r = (s - hit) * 7, n = g.sim.s.callers, k = 0.9 * clamp((s - hit) * 5) * clamp((16 - r) / 7); let d = '';
  if (k > 0) for (let i = 0; i <= 90; i++) { const px = x + r * Math.cos(i / 90 * TAU), pz = z + r * Math.sin(i / 90 * TAU), out = pz < -1.5 || g.sim.shore(px, pz) < -0.4; const p = out ? null : g.view.toScreen(px, 0, pz); d += p ? `${d === '' || d.endsWith(' ') ? 'M' : 'L'}${p[0].toFixed(0)} ${p[1].toFixed(0)}` : ' '; }
  draw(el, a, `<path d="${d}" fill="none" stroke="${RED}" stroke-width="5" stroke-opacity="${k}" stroke-linecap="round"/>` + box(1108, 26, 144, 92) + word(1180, 78, n, INK, 'text-anchor="middle" font-size="50"') + word(1180, 104, 'singing', INK, 'text-anchor="middle"'));
}

// One frog's fat from dusk to dawn: warm while he sings.
async function nightOf(g, seed, night, i) {
  const { createSim } = await g.load('sim.js'), s = until(createSim({ seed }), (night * 360 + 40) * 4), v = [], id = s.f.uid[i];
  while (s.s.tick < (night * 360 + 300) * 4 && s.f.uid[i] === id) { s.tick(); if (s.s.tick % 8 === 0) v.push([s.f.fat[i], s.f.on[i]]); } return v;
}
function fat(el, v, u, a) {
  const X = 868, Y = 520, w = 356, h = 116, n = Math.max(1, u * (v.length - 1)), x = (k) => X + 6 + k / (v.length - 1) * w, y = (q) => Y + 38 + h - clamp((q - 0.25) / 0.42) * h; let d = '';
  for (let k = 1; k <= n; k++) d += `<path d="M${x(k - 1).toFixed(1)} ${y(v[k - 1][0]).toFixed(1)}L${x(k).toFixed(1)} ${y(v[k][0]).toFixed(1)}" stroke="${v[k][1] ? WARM : GREEN}"/>`;
  const e = v[Math.floor(n)], low = v.reduce((b, q, k) => (q[0] < v[b][0] ? k : b), 0);
  draw(el, a, box(X - 10, Y - 6, w + 32, h + 66) + word(X + 6, Y + 18, 'His fat, from dusk to dawn') + `<g fill="none" stroke-width="4" stroke-linecap="round">${d}</g><circle cx="${x(n)}" cy="${y(e[0])}" r="7" fill="${e[1] ? WARM : GREEN}"/>`
    + word(x(low * 0.62) + 8, y(v[Math.floor(low * 0.62)][0]) - 14, 'singing', WARM, `opacity="${clamp((n - low * 0.62) / 8)}"`) + word(x(low + 26), y(v[low][0]) + 2, 'eating insects', GREEN, `opacity="${clamp((n - low - 14) / 8)}"`));
  return e[0];
}

// Every family of a pond, night by night: height is its note, width its number.
async function months(g, seed, nights) {
  const { createSim } = await g.load('sim.js'), s = createSim({ seed }), H = [];
  for (let n = 0; n < nights; n++) {
    until(s, (n * 360 + 180) * 4); const m = new Map();
    for (let i = 0; i < 256; i++) if (s.f.uid[i]) { const k = s.s.kinds[s.f.sp[i]]; if (!k) continue; const o = m.get(k.id) ?? { name: k.name, hue: k.hue, n: 0, p: 0 }; o.n++; o.p += s.f.pitch[i]; m.set(k.id, o); }
    for (const o of m.values()) o.p /= o.n; H.push(m);
  }
  return H;
}
const SKY = 74; // the score starts this far down, twice its usual size
function ribbons(el, g, H, u, a) {
  const X = 100, w = 890, last = u * (H.length - 1), x = (n) => X + n / (H.length - 1) * w, y = (p) => SKY + 300 * (0.9 - 0.8 * p / 3), wide = (n) => 2 + n * 0.62; let d = '';
  for (const id of new Set(H.flatMap((m) => [...m.keys()]))) {
    const v = H.flatMap((m, n) => (m.has(id) && n <= last ? [[n, m.get(id)]] : [])); if (!v.length) continue;
    const [n1, e] = v.at(-1), nx = H[n1 + 1]?.get(id), f = nx ? clamp(last - n1) : 0; if (f) v.push([n1 + f, { p: mix(e.p, nx.p, f), n: mix(e.n, nx.n, f) }]);
    const up = v.map(([n, o]) => `${x(n).toFixed(1)} ${(y(o.p) - wide(o.n) / 2).toFixed(1)}`), down = v.map(([n, o]) => `${x(n).toFixed(1)} ${(y(o.p) + wide(o.n) / 2).toFixed(1)}`).reverse(), ink = g.view.ink(e.hue, 0.82), end = !nx && H[n1 + 1] && last > n1 + 0.2;
    if (v.length > 1) d += `<path d="M${up.join('L')}L${down.join('L')}Z" fill="${ink}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`;
    if (v[0][0] > 0) d += `<circle cx="${x(v[0][0])}" cy="${y(v[0][1].p)}" r="6" fill="${ink}" stroke="${PAPER}" stroke-width="1.5"/>`;
    if (end) { const px = x(n1), py = y(e.p); d += `<path d="M${px - 6} ${py - 6}L${px + 6} ${py + 6}M${px - 6} ${py + 6}L${px + 6} ${py - 6}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`; }
  }
  let low = 1e9; const names = [...H.at(-1).values()].sort((a, b) => a.p - b.p).map((o) => { low = Math.min(y(o.p), low - 26); return word(X + w + 30, low + 6, o.name, g.view.ink(o.hue, 1)); }).join('');
  draw(el, a, box(28, 84, 1224, 316, 0.86) + d + `<g opacity="${clamp((last - H.length + 3) / 2)}">${names}</g>` + word(44, y(3) + 6, 'High') + word(44, y(0) + 6, 'Low') + word(X, 386, 'Night 1') + word(X + w, 386, `Night ${H.length}`, INK, 'text-anchor="end"')
    + `<g transform="translate(${X + w / 2 - 170} 380)"><circle r="6" cx="6" cy="0" fill="${WARM}"/>${word(20, 6, 'strangers arrive')}<path d="M196 -6L208 6M196 6L208 -6" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>${word(220, 6, 'a family dies out')}</g>`);
}

// The game's own score, enlarged and sharp.
function sky(g, k) {
  const el = g.$('.ui .sky'), c = el.getContext('2d'), set = c.setTransform.bind(c);
  for (const side of ['width', 'height']) { const p = Object.getOwnPropertyDescriptor(g.win.HTMLCanvasElement.prototype, side); Object.defineProperty(el, side, { get: () => p.get.call(el), set: (v) => p.set.call(el, v * k) }); }
  c.setTransform = (a, b, d, e, x, y) => set(a * k, b, d, e * k, x, y);
  g.css(`.ui .sky { display: block; width: ${W / k}px; height: ${300 / k}px; transform: scale(${k}); transform-origin: 0 0; top: ${SKY}px; opacity: var(--sky, 0); filter: brightness(1.3); background: linear-gradient(rgba(11, 31, 41, .0), rgba(11, 31, 41, .66) 18%, rgba(11, 31, 41, .66) 80%, transparent) }`);
}

export default ({ at, end, beats }) => {
  document.querySelector('#lines').style.setProperty('--paper', INK);
  const OPEN = 962, MATE = 1951, TAKEN = 9845, PAIR = 604, EAT = 4 * 360 + 104, HEAR = 2268 / 4, WAVE = 2705.5, STRIKE = 9094, SCORE = 11282;
  const t1 = at('Each singer', -0.3), t2 = at('But bats', -0.3), t3 = at("so it's safer", -0.2), t4 = at('And singing', -0.3), t5 = at("There's no conductor", -0.3), t6 = at('or into waves', -0.2), t7 = at('When a bat', -0.7), t8 = at('Over many', -0.3), t9 = at('The notes in', -0.2);
  const mate = MATE - (end('find a mate') - t1), found = at('easy to find,', 0.2) - t2, taken = TAKEN - found, pair = PAIR - (at('two frogs') - t3), hear = HEAR - (at('Each frog') - t5), hit = at('strikes,', 0.25) - t7, strike = STRIKE - hit, score = SCORE - (t9 - t8);
  let act, curve, fatNow = 0.6, H;
  return {
    theme: { paper: PAPER, ink: INK, accent: WARM },
    tugs: [
      { t: at('The males'), left: 'Silence', right: 'Song', value: (g) => g.sim.s.callers / 36 },
      { t: at('But bats'), left: 'Alone', right: 'Together', value: (g) => mean(g, 'cover') / 0.8 },
      { t: at('But two frogs'), left: 'Drowned out', right: 'Heard', value: (g) => mean(g, 'clar') },
      { t: at('And singing'), left: 'Hungry', right: 'Fed', value: () => (fatNow - 0.27) / 0.38 },
    ],
    found: [
      { t: at('a whole pond'), until: t6, text: 'one beat for all' },
      { t: at('waves that'), until: t7, text: 'a wave across the water' },
    ],
    sound: (g) => g.win.__audio.start(),
    shots: [
      {
        t: 0, query: 'seed=15', steps: 2, settle: PRE, setup: (g) => open(g, 15, OPEN),
        frame(g, t, s) { keep(g, s, OPEN); aim(g, [9, 0, 6], mix(1, 1.06, ease(s / 7)), 640, mix(476, 462, ease(s / 7))); },
      },
      {
        t: t1, query: 'seed=50', steps: 2, settle: PRE, setup: (g) => open(g, 50, mate),
        frame(g, t, s) { keep(g, s, mate); aim(g, [10.4, 0.1, 3.7], mix(2.1, 2.4, ease(s / 7)), 700, 320); },
        pins: [
          { t: at('has its own'), until: at('The males', -0.2), text: 'A high note, slow', to: (g) => frog(g, 96), off: [150, 70] }, { t: at('note and'), until: at('The males', -0.2), text: 'A lower one, quicker', to: (g) => frog(g, 95), off: [-130, -90] },
          { t: at('The males', 0.3), until: t2 + 0.2, text: 'A female, coming to his voice', to: (g) => frog(g, 33), off: [170, -80] },
        ],
      },
      {
        t: t2, query: 'seed=4', steps: 2, settle: PRE, async setup(g) { await open(g, 4, taken); act = bat(g, 10.5, 3.1, 68); },
        frame(g, t, s) { keep(g, s, taken); act(s, found); aim(g, [10.5, 0.2, 3.1], mix(2.2, 1.9, ease(s / 5)), 820, 430); },
        pins: [
          { t: at('a frog that'), until: at('easy to find,', -0.1), text: 'The only one singing here', to: (g) => frog(g, 68), off: [150, 110] },
          { t: at('easy to find,', 0.35), until: t3 + 0.25, text: 'Taken by a bat', to: (g) => g.view.toScreen(10.5, 0.2, 3.1), off: [-150, 90] },
        ],
      },
      {
        t: t3, query: 'seed=75', steps: 2, settle: PRE, setup: (g) => open(g, 75, pair),
        frame(g, t, s) { keep(g, s, pair); aim(g, [10.45, 0.1, 2.6], mix(1.3, 2.7, ease((s - 1.3) / 2.2)), 800, mix(480, 330, ease((s - 1.3) / 2.2))); },
        over(el, t, g) { lanes(el, t, g, span(t, at('the same note'), t4 + 0.2), 119, 65, span(t, at('almost at'), 99)); },
      },
      {
        t: t4, query: 'seed=59', steps: 2, settle: PRE, async setup(g) { await open(g, 59, EAT); curve = await nightOf(g, 59, 4, 55); },
        frame(g, t, s) { keep(g, s, EAT); aim(g, [8.9, 0.1, 2.7], mix(2.1, 2.3, ease(s / 4)), 740, 330); },
        over(el, t) { fatNow = fat(el, curve, clamp((t - at('burns fat,', -0.3)) / 2.7), span(t, t4 + 0.2, t5 + 0.3)); },
      },
      {
        t: t5, query: 'seed=118', steps: 2, settle: PRE,
        async setup(g) {
          const { createSim, loadSim } = await g.load('sim.js');
          const deaf = (sim, off) => { const o = JSON.parse(sim.save()), here = JSON.parse(o.here); here.s.ablate = off ? ['listening'] : []; o.here = JSON.stringify(here); return loadSim(JSON.stringify(o)); };
          await open(g, 118, 50); lend(g, until(deaf(until(createSim({ seed: 118 }), 1600), true), Math.round((hear - PRE) * 4)), (sim) => (sim.s.tick === HEAR * 4 ? deaf(sim, false) : null));
        },
        frame(g, t, s) { keep(g, s, hear); aim(g, [9, 0, 6], mix(1.0, 1.06, ease(s / 9)), 640, 470); },
        over(el, t, g) { dial(el, g, span(t, t5 + 0.2, t6 + 0.2), 1116, 168, (hear + t - t5) * 4, beams(g, 1.7)); },
        pins: [
          { t: t5 + 0.2, until: at('Each frog', -0.05), text: 'Hearing switched off', to: () => [1116, 318], bare: true },
          { t: at('Each frog'), until: t6, text: 'Hearing switched on', to: () => [1116, 318], bare: true },
        ],
      },
      {
        t: t6, query: 'seed=23', steps: 2, settle: PRE, setup: (g) => open(g, 23, WAVE),
        frame(g, t, s) { keep(g, s, WAVE); aim(g, [9, 0, 6], mix(1.05, 1.1, ease(s / 5)), 640, 430); },
        over(el, t, g) { draw(el, 1, beams(g, 1.7, 2)); },
      },
      {
        t: t7, query: 'seed=42', steps: 2, settle: PRE, async setup(g) { await open(g, 42, strike); act = bat(g, 11.6, 9.3); },
        frame(g, t, s) { keep(g, s, strike); act(s, hit); const k = ease((s - hit - 3) / 4); aim(g, [mix(9, 8.9, k), 0, mix(6, 4.2, k)], mix(1.05, 1.9, k), 640, mix(470, 400, k)); },
        over(el, t, g) { fright(el, g, t - t7, hit, 11.6, 9.3, span(t, t7 + 0.2, t8 + 0.3)); },
      },
      {
        t: t8, query: 'seed=2', steps: 2, settle: 14, async setup(g) { await open(g, 2, score - 12); H = await months(g, 2, 32); sky(g, 2.2); },
        frame(g, t, s) { keep(g, s, score); aim(g, [9, 0, 6], mix(1, 1.05, ease(s / 10)), 640, 470); g.win.document.documentElement.style.setProperty('--sky', ease((t - t9 + 0.3) / 0.6)); },
        over(el, t, g) { ribbons(el, g, H, clamp((t - t8 - 0.3) / (t9 - t8 - 1.2)), span(t, t8, t9 + 0.1, 0.5)); },
      },
    ],
  };
};
