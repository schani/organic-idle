const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const PAPER = '#fdf0cf', DARK = '#321804', [EMPTY, BROOD, HONEY, POLLEN] = [0, 1, 2, 3], TINT = { [BROOD]: '#c8321f', [HONEY]: '#f39a10', [POLLEN]: '#fff06a' };

// ───────── finding things
const start = async (g) => { g.key('h'); g.S = await g.load('sim.js'); g.h.speed = 0; };
const at = (g, i) => g.view.toScreen(...g.view.beePos(i)), spot = (g, c) => g.view.toScreen(g.S.PX[c], g.S.PY[c]);
const far = (g, c, x, y) => Math.hypot(g.S.PX[c] - x, g.S.PY[c] - y);
const best = (list, f) => { let b = -1, bs = -Infinity; for (const i of list) { const s = f(i); if (s > bs) { bs = s; b = i; } } return b; };
const cells = (g, f) => { const a = []; for (let c = 0; c < g.S.N; c++) if (g.sim.cells.wax[c] > 0.5 && f(c, g.sim.cells)) a.push(c); return a; };
const workers = (g, f = () => true, b = g.sim.bees, hi = g.sim.s.hi) => { const a = []; for (let i = 0; i < hi; i++) if (b.kind[i] === g.S.WORKER && f(i, b)) a.push(i); return a; };
const larva = (c, k) => k.kind[c] === BROOD && k.age[c] > 45 && k.age[c] < 72;
/** The cell of `list` nearest to x, y that bees leave free from second `a` to `b`. */
function bare(g, list, x, y, a, b) {
  const next = g.S.loadSim(g.sim.save()), hid = new Map(list.map((c) => [c, 0]));
  for (let t = 0; t < b * 2; t++) { next.tick(); if (t >= a * 2) for (const i of workers(g, () => true, next.bees, next.s.hi)) for (const c of list) if (far(g, c, g.S.PX[next.bees.c[i]], g.S.PY[next.bees.c[i]]) < 1.6) hid.set(c, hid.get(c) + 1); }
  return best(list, (c) => -far(g, c, x, y) - 5 * hid.get(c) / ((b - a) * 2));
}

// ───────── showing them
// The camera answers at once instead of gliding, and may go closer than the game allows.
const look = (g, x, y, z) => { const c = g.view.cam, k = 1 - Math.exp(-7 / 30); c.x = c.tx = x; c.y = c.ty = y; c.tz = z; c.z = z > 7 ? (z - 7 * k) / (1 - k) : z; };
// A clear sheet between the game and the film's own signs.
function sheet(g) {
  const w = g.win.innerWidth, r = devicePixelRatio;
  if (!g.sheet) { g.sheet = g.win.document.createElement('canvas'); g.sheet.width = w * r; g.sheet.height = 720 * r; g.sheet.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:720px;z-index:99;pointer-events:none`; g.win.document.body.append(g.sheet); }
  const x = g.sheet.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, w, 720); x.lineCap = x.lineJoin = 'round';
  return x;
}
function hexes(x, g, list, k = 1) {
  const r = 0.577 * g.view.scale() * k; x.beginPath();
  for (const c of list) { const [a, b] = spot(g, c); for (let e = 0; e < 6; e++) x[e ? 'lineTo' : 'moveTo'](a + r * Math.sin(e * Math.PI / 3), b - r * Math.cos(e * Math.PI / 3)); x.closePath(); }
}
const outline = (x, color, w) => { x.lineWidth = w + 4; x.strokeStyle = 'rgba(50,24,4,.5)'; x.stroke(); x.lineWidth = w; x.strokeStyle = color; x.stroke(); };
// The game paints its meadow for a narrow window; here it is painted large.
async function meadow(g) {
  const { makeMeadow } = await g.load('meadow.js'), doc = g.win.document, make = doc.createElement, made = [], w = g.win.innerWidth, r = devicePixelRatio;
  doc.createElement = function (t) { const e = make.call(this, t); if (t === 'canvas') made.push(e); return e; };
  const m = makeMeadow({ gl: new Proxy({}, { get: () => () => 0 }), texture: () => ({}) });
  doc.createElement = make;
  return (x, t) => { m.render(g.sim, w * r, 720 * r, { now: t, dt: 1 / 30 }); x.drawImage(made[0], 0, 0, w, 720); };
}

export default ({ at: say, end }) => {
  let now = 0, who = -1, other = -1, eye, one, two, three, paint, field, trails, middle;
  const during = (a, b, text) => (now > a && now < b ? text : ''), shut = { background: 'rgba(253,240,207,.9)', borderRadius: '4px', padding: '14px 16px 12px' };
  const follow = (p, k) => { eye ??= [...p]; for (const i of [0, 1]) eye[i] += (p[i] - eye[i]) * k; return eye; };
  return {
    theme: { paper: PAPER, ink: '#3b210b', accent: '#c2620c' },
    tugs: [
      { t: say('The young'), left: 'Young', right: 'Honey', value: (g) => { const m = g.sim.census(); return m.honey / (m.honey + 2.6 * m.brood + 40); } },
      { t: say('Honey comes'), left: 'At home', right: 'Out flying', value: (g) => workers(g, (i, b) => b.st[i] === g.S.OUT).length / workers(g).length / 0.25 },
      { t: say('A crowded'), left: 'Room', right: 'Crowded', value: (g) => (g.sim.census().bees - 150) / 700 },
      { t: say('mites breed'), left: 'Clean', right: 'Mites', value: (g) => g.sim.census().mites / 40 },
    ],
    found: [
      { t: say("there's no plan"), until: end('of it in the code', 0.5), text: 'the pattern of the comb' },
      { t: say('they press'), until: end('to keep warm', 1.2), text: 'the winter ball' },
    ],
    sound: (g) => { for (const type of ['pointerdown', 'pointercancel']) g.point(type, 0, 0, { on: g.$('.shelf') }); },
    shots: [
      { // the whole hive
        t: 0, query: 'seed=1&warp=5840', setup: start,
        frame(g, t, s) { g.h.speed = 1; const k = ease(s / 6.6); look(g, mix(38, 31.2, k), mix(8, 17.6, k), 1 / mix(1 / 5, 1, k)); },
      },
      { // one bee and her seven cells
        t: say('Each bee', -0.3), query: 'seed=1&warp=4866',
        async setup(g) { // someone who walks through the open
          await start(g);
          const next = g.S.loadSim(g.sim.save()), way = new Map(workers(g, (i, b) => far(g, b.c[i], 31, 14) < 13).map((i) => [i, []])), jam = new Map();
          for (let t = 0; t < 10; t++) { next.tick(); for (const [i, l] of way) { const c = next.bees.c[i]; l.push(c); jam.set(i, (jam.get(i) ?? 0) + workers(g, (j, b) => far(g, b.c[j], g.S.PX[c], g.S.PY[c]) < 1.5, next.bees).length); } }
          who = best(way.keys(), (i) => -Math.abs(new Set(way.get(i)).size - 5) - jam.get(i) / 10 - 9 * way.get(i).some((c) => far(g, c, 31, 14) > 14));
        },
        frame(g, t, s) { g.h.speed = s > 0 ? 1 : 0; const e = follow(g.view.beePos(who), 0.09); look(g, e[0], e[1] + 0.8, mix(5.2, 6.4, ease(s / 5))); },
        over(el, t, g) {
          const x = sheet(g), p = g.view.beePos(who), c = best(cells(g, () => true), (c) => -far(g, c, ...p)), ring = [...g.sim.geo.NB.slice(c * 6, c * 6 + 6)], a = ease((t - say('cell')) / 0.3), b = ease((t - say('the six')) / 0.4);
          x.globalAlpha = 0.3 * a; x.fillStyle = DARK; hexes(x, g, b > 0 ? [c, ...ring] : [c]); x.rect(0, 0, 1280, 720); x.fill('evenodd');
          x.globalAlpha = b; hexes(x, g, ring, 0.97); outline(x, PAPER, 3.5); x.globalAlpha = a; hexes(x, g, [c], 0.97); outline(x, '#ff8a1f', 6);
        },
      },
      { // warmth
        t: say('The young', -0.3), query: 'seed=1&warp=5649', shift: 170,
        async setup(g) { await start(g); one = bare(g, cells(g, larva), 20, 15, 0, 2); },
        frame(g, t, s) {
          g.h.speed = s > 0 ? 1 : 0; const k = ease((t - say('kept warm')) / 2.2), p = [g.S.PX[one], g.S.PY[one]]; look(g, mix(p[0], 24, k), mix(p[1], 14, k), 1 / mix(1 / 6.5, 1 / 2.2, k));
          if (!g.lens && t > say('kept warm')) { g.lens = 1; g.win.document.querySelectorAll('.g')[1].click(); }
          if (t > say('warmth costs', -0.1) && g.sim.bees.st[who] !== g.S.HEAT) who = best(workers(g, (i, b) => b.st[i] === g.S.HEAT), (i) => -far(g, g.sim.bees.c[i], 27, 12));
        },
        over(el, t, g) { // those who heat
          const x = sheet(g), a = ease((t - say('and warmth')) / 0.6), r = 0.65 * g.view.scale(); if (a <= 0) return;
          for (const i of workers(g, (i, b) => b.st[i] === g.S.HEAT)) { const [u, v] = at(g, i), f = x.createRadialGradient(u, v, 0, u, v, r); f.addColorStop(0, '#ff7a10'); f.addColorStop(1, 'rgba(255,122,16,0)'); x.globalAlpha = a * (0.55 + 0.2 * Math.sin(t * 9 + i)); x.fillStyle = f; x.fillRect(u - r, v - r, 2 * r, 2 * r); }
        },
        pins: [
          { t: say('young'), until: say('and warmth', -0.2), text: 'Young', to: (g) => spot(g, one), off: [-30, 120] },
          { t: say('warmth costs'), until: end('costs honey', 0.4), text: 'Shivering burns honey', to: (g) => who < 0 ? null : at(g, who), off: [190, 60] },
        ],
      },
      { // out for honey, and where those bees come from
        t: say('Honey comes', -0.3), query: 'seed=2&warp=6104', shift: 170,
        async setup(g) { // a cell that opens in time
          await start(g); paint = await meadow(g); const next = g.S.loadSim(g.sim.save()), t0 = say('those bees') - say('Honey comes') + 0.3, born = [];
          for (let t = 0; t < 2 * t0 + 2; t++) { const was = next.s.t; next.tick(); if (t > 2 * t0 - 2) for (const i of workers(g, (i, b) => b.born[i] >= was, next.bees, next.s.hi)) born.push(next.bees.c[i]); }
          one = best(born, (c) => -workers(g, (i, b) => far(g, b.c[i], g.S.PX[c], g.S.PY[c]) < 2.2, next.bees, next.s.hi).length - 0.1 * far(g, c, 31, 14));
        },
        frame(g, t, s) { g.h.speed = s > 0 ? 1 : 0; look(g, g.S.PX[one], g.S.PY[one], 5.4 + 0.2 * s); who = best(workers(g, (i, b) => far(g, b.c[i], g.S.PX[one], g.S.PY[one]) < 2.5), (i) => g.sim.bees.born[i]); },
        over(el, t, g) { const x = sheet(g), a = 1 - ease((t - say('and those') + 0.1) / 0.5); if (a > 0) { x.globalAlpha = a; paint(x, t); } },
        pins: [{ t: say('those bees', 0.4), until: say('Young, pollen'), text: 'Just out of her cell', to: (g) => at(g, who), off: [120, -100] }],
      },
      { // the same cells, too many bees, and a mite
        t: say('Young, pollen', -0.3), query: 'seed=1&warp=10470', shift: 170, get rate() { return during(say('all want'), say('A crowded'), 'Forty times faster'); },
        async setup(g) { await start(g); one = bare(g, cells(g, larva), 23, 8, 0.2, 2); two = bare(g, cells(g, (c, k) => k.kind[c] === POLLEN && k.amt[c] > 0.5), 23, 10, 0.6, 2); three = bare(g, cells(g, (c, k) => k.kind[c] === HONEY && !k.cap[c] && k.amt[c] > 0.5), 20, 7, 1, 2.4); g.was = [...g.sim.cells.kind]; g.when = g.was.map(() => -9); },
        frame(g, t, s) {
          now = t; g.h.speed = s <= 0 ? 0 : t > say('all want') && t < say('A crowded') ? 40 : 1;
          if (t > say('A crowded') && who < 0) who = best(workers(g, (i, b) => b.mite[i] > 0 && g.sim.cells.kind[b.c[i]] === BROOD), (i) => -far(g, g.sim.bees.c[i], 24, 9) - 1.5 * workers(g, (j, b) => far(g, b.c[j], g.S.PX[b.c[i]], g.S.PY[b.c[i]]) < 1.2).length);
          const p = who < 0 ? [20.5, 8] : follow([...g.view.beePos(who)], 0.12), out = ease((t - say('all want')) / 2.4), k = ease((t - say('falls sick', -0.1)) / 2.4); look(g, mix(mix(20.5, 26, out), p[0], k), mix(mix(8, 9.5, out), p[1], k), 1 / mix(mix(1 / 5, 1 / 3, out), 1 / 10, k));
        },
        over(el, t, g) {
          const x = sheet(g), a = ease((t - say('all want') + 0.2) / 0.3) * (1 - ease((t - say('A crowded')) / 0.4)), k = g.sim.cells.kind; if (a <= 0) return;
          const near = cells(g, (c) => far(g, c, 23, 9) < 9); for (const c of near) if (k[c] !== g.was[c]) { g.was[c] = k[c]; g.when[c] = t; }
          x.globalAlpha = 0.62 * a; x.fillStyle = DARK; x.fillRect(0, 0, 1280, 720); // or the hurrying bees flicker
          for (const q of [BROOD, HONEY, POLLEN]) { hexes(x, g, near.filter((c) => k[c] === q), 0.88); x.globalAlpha = 0.45 * a; x.fillStyle = TINT[q]; x.fill(); x.globalAlpha = a; x.lineWidth = 4; x.strokeStyle = TINT[q]; x.stroke(); for (const c of near) if (k[c] === q && t - g.when[c] < 0.7) { x.globalAlpha = a * (1 - (t - g.when[c]) / 0.7); x.fillStyle = TINT[q]; hexes(x, g, [c], 0.96); x.fill(); } }
        },
        pins: [
          { t: say('Young, pollen'), until: say('A crowded', -0.3), text: 'Young', to: (g) => spot(g, one), off: [-70, -90] },
          { t: say('pollen and honey all'), until: say('A crowded', -0.3), text: 'Pollen', to: (g) => spot(g, two), off: [-60, 100] },
          { t: say('honey all'), until: say('A crowded', -0.3), text: 'Honey', to: (g) => spot(g, three), off: [30, -100] },
          { t: say('mites breed'), until: end('among the young'), text: 'A mite', off: [110, -100], to(g) { if (who < 0) return null; const [x, y] = g.view.beePos(who), a = g.view.beeAngle(who), c = Math.cos(a), s = Math.sin(a); const m = g.view.toScreen(x + 2.2 * (0.026 * c - 0.036 * s), y + 2.2 * (0.026 * s + 0.036 * c)); return [m[0] + 13, m[1] - 13]; } },
        ],
      },
      { // autumn and winter
        t: say('and the summer', -0.2), query: 'seed=1&warp=10720', shift: 170, rate: 'One second is two months', setup: start,
        frame(g, t, s) { g.h.speed = s > 0 ? 240 : 0; look(g, 31, 17.2, 1 + 0.02 * s); },
        chart: { until: say('And still'), w: 230, h: 100, room: 64, style: shut, lines: [{ name: 'Honey', color: '#c2620c', lo: 0, hi: 600, value: (g) => g.sim.census().honey }] },
      },
      { // dealt out at random, the comb puts itself in order
        t: say('And still', -0.35), query: 'seed=1&warp=2900', get rate() { return during(say('the comb'), say('Real', -0.3), 'One second is two weeks'); },
        async setup(g) {
          await start(g); const { makeRng } = await g.load('../../shared/rng.js'), dice = makeRng(1), k = g.sim.cells, all = cells(g, (c) => k.wax[c] >= 1 && k.kind[c] <= 3);
          for (let n = all.length - 1; n > 0; n--) { const a = all[n], b = all[dice.int(n + 1)]; for (const f of ['amt', 'age', 'food', 'kind', 'flora', 'cap', 'caste', 'cmite', 'old', 'dirty', 'big']) [k[f][a], k[f][b]] = [k[f][b], k[f][a]]; }
          middle = {};
        },
        frame(g, t, s) {
          now = t; g.h.speed = s <= 0 || t < say('the comb') ? 0 : t < say('Real', -0.3) ? 60 : 1; look(g, 31.2, 17.6, mix(0.98, 1.08, ease(s / 11)));
          for (const [q, x, y] of [[BROOD, 0, 0], [POLLEN, 9, 5], [HONEY, 14, 0]]) { // the thick of each kind; of the honey, along the top
            const all = cells(g, (c, k) => k.kind[c] === q && (q !== HONEY || g.S.PY[c] < 6)); if (!all.length) continue;
            const m = [g.S.PX, g.S.PY].map((p) => all.reduce((n, c) => n + p[c], 0) / all.length), c = best(all, (c) => [...g.sim.geo.NB.slice(c * 6, c * 6 + 6)].filter((n) => g.sim.cells.kind[n] === q).length - 0.3 * far(g, c, m[0] + x, m[1] + y)), p = [g.S.PX[c], g.S.PY[c]];
            middle[q] = middle[q] ? middle[q].map((e, i) => e + (p[i] - e) * 0.08) : p;
          }
        },
        over(el, t, g) {
          const x = sheet(g), a = ease((t - say('And still') + 0.1) / 0.5) * mix(1, 0.25, ease((t - say('Real', -0.2)) / 1.4)); if (a <= 0) return;
          x.globalAlpha = 0.4 * a; x.fillStyle = DARK; hexes(x, g, cells(g, (c, k) => k.kind[c] === EMPTY), 1.02); x.fill();
          for (const q of [BROOD, HONEY, POLLEN]) { x.globalAlpha = 0.86 * a; x.fillStyle = TINT[q]; hexes(x, g, cells(g, (c, k) => k.kind[c] === q), 0.94); x.fill(); }
        },
        pins: [
          { t: say('And still'), until: say('young in', -0.2), text: 'Every cell, shuffled', to: () => [640, 640], bare: true },
          { t: say('young in'), until: say("there's no plan"), text: 'Young', to: (g) => g.view.toScreen(...middle[BROOD]), off: [-150, 60] },
          { t: say('ring of'), until: say("there's no plan"), text: 'Pollen', to: (g) => g.view.toScreen(...middle[POLLEN]), off: [150, 60] },
          { t: say('arch of'), until: say("there's no plan"), text: 'Honey', to: (g) => g.view.toScreen(...middle[HONEY]), off: [130, 70] },
        ],
      },
      { // who carries what where
        t: say('Bees with', -0.3), query: 'seed=1&warp=470', rate: 'Four times faster',
        async setup(g) { await start(g); trails = new Map(); },
        frame(g, t, s) {
          now = t; g.h.speed = 4; look(g, 31, mix(16.5, 15.5, ease(s / 4)), mix(1.3, 1.45, ease(s / 4)));
          for (const i of workers(g)) { const b = g.sim.bees, q = b.st[i] === g.S.STORE ? HONEY : b.st[i] === g.S.POLLENIN ? POLLEN : 0, id = b.serial[i] * 4 + q; if (!q) continue; if (!trails.has(id)) trails.set(id, { q, p: [] }); const l = trails.get(id); l.p.push([...g.view.beePos(i)]); l.end = t; }
          for (const q of [HONEY, POLLEN]) { const l = g[q]; if (!l || (t - l.end > 1.2 && t < say(q === HONEY ? 'climb' : 'stop beside'))) g[q] = best([...trails.values()].filter((l) => l.q === q && t - l.end < 0.2 && Math.abs(l.p.at(-1)[0] - 31) < 14 && l.p.at(-1)[1] > 7), (l) => l.p.length); }
        },
        over(el, t, g) {
          const x = sheet(g), turn = ease((t - say('and bees with')) / 0.4); x.fillStyle = 'rgba(40,18,4,.42)'; x.fillRect(0, 0, 1280, 720); x.globalAlpha = 0.6 * turn; x.fillStyle = TINT[BROOD]; hexes(x, g, cells(g, (c, k) => k.kind[c] === BROOD), 0.94); x.fill();
          for (const l of trails.values()) {
            const a = (l.q === HONEY ? mix(1, 0.3, turn) : turn) * (1 - ease((t - l.end - 1.2) / 0.6)); if (a <= 0 || l.p.length < 2) continue;
            const p = l.p.slice(-70).map((e) => g.view.toScreen(...e)); x.globalAlpha = a; x.strokeStyle = x.fillStyle = TINT[l.q]; x.lineWidth = 3; x.beginPath(); p.forEach((e, k) => (k ? x.lineTo(...e) : x.moveTo(...e))); x.stroke(); x.beginPath(); x.arc(...p.at(-1), 6, 0, 7); x.fill();
          }
        },
        pins: [
          { t: say('Bees with', 0.2), until: say('and bees with'), text: 'Honey', to: (g) => g[HONEY]?.p ? g.view.toScreen(...g[HONEY].p.at(-1)) : null, off: [120, -40] },
          { t: say('bees with pollen'), until: end('beside the young', 0.2), text: 'Pollen', to: (g) => g[POLLEN]?.p ? g.view.toScreen(...g[POLLEN].p.at(-1)) : null, off: [130, -40] },
        ],
      },
      { // a dance, and what comes of it
        t: say('A bee who', -0.3), query: 'seed=4&warp=4310', get rate() { return during(say('until the', -0.2), 99, 'One second is three days'); },
        async setup(g) { await start(g); paint = await meadow(g); },
        frame(g, t, s) {
          now = t; const go = t > say('until the', -0.2), b = g.sim.bees, fans = (i) => workers(g, (j) => b.st[j] === g.S.FOLLOW && b.q[j] === i); g.h.speed = s <= 0 ? 0 : go ? 12 : 1;
          if (who < 0) { who = workers(g, (i) => b.st[i] === g.S.DANCE)[0] ?? -1; field = b.patch[who]; }
          if (go) return look(g, ...eye, 5.4);
          if (b.st[other] !== g.S.FOLLOW || b.q[other] !== who) other = best(fans(who), (j) => (g.S.PX[b.c[j]] > g.S.PX[b.c[who]] ? 9 : 0) - Math.abs(far(g, b.c[j], g.S.PX[b.c[who]], g.S.PY[b.c[who]]) - 2));
          look(g, ...follow([32, 25.6], 0.06), mix(4.4, 5.4, ease(s / 4)));
        },
        over(el, t, g) {
          const x = sheet(g), a = ease((t - say('until the') + 0.3) / 0.5), b = g.sim.bees; x.globalAlpha = 0.75 * ease((t - say('others')) / 0.4);
          if (who >= 0) { x.beginPath(); for (const i of workers(g, (i) => b.st[i] === g.S.FOLLOW && b.q[i] === who && far(g, b.c[i], g.S.PX[b.c[who]], g.S.PY[b.c[who]]) < 6)) { x.moveTo(...at(g, i)); x.lineTo(...at(g, who)); } outline(x, PAPER, 2); }
          if (a > 0) { x.globalAlpha = a; paint(x, 100 + t); }
        },
        pins: [
          { t: say('dances', -0.4), until: say('until the', -0.2), text: 'She dances', to: (g) => who < 0 ? null : at(g, who), off: [-140, -110] },
          { t: say('others'), until: say('until the', -0.2), text: 'They follow', to: (g) => other < 0 ? null : at(g, other), off: [130, -90] },
          { t: say('until the', 0.2), until: end('run dry', 0.2), text: 'A willow in flower', to: () => [235, 250], off: [230, -70] },
        ],
        chart: { t: say('until the'), w: 220, h: 120, room: 190, style: shut, lines: [
          { name: 'Nectar in the willow', color: '#c2620c', lo: 0, hi: 15, value: (g) => g.sim.s.patches[field].s },
          { name: 'Bees on their way', color: '#3b210b', lo: 0, hi: 45, value: (g) => workers(g, (i, b) => b.st[i] === g.S.OUT && b.patch[i] === field).length },
        ] },
      },
      { // the swarm
        t: say('When the hive', -0.3), query: 'seed=4&warp=2960', rate: 'Ten times faster', setup: start,
        frame(g, t, s) { g.h.speed = s > 0 ? 10 : 0; look(g, 31.5, mix(17.4, 21, ease(s / 4)), mix(1, 1.3, ease(s / 4.2))); },
        over(el, t, g) { el.innerHTML = `<b style="position:absolute;right:auto;left:1040px;top:640px;white-space:nowrap;font-size:40px;font-weight:600;color:${PAPER};text-shadow:0 1px 14px ${DARK}">${g.sim.census().bees} bees</b>`; },
      },
      { // the ball
        t: say('And in winter', -0.3), query: 'seed=1&warp=9600', setup: start,
        frame(g, t, s) { g.h.speed = 1; const k = ease(s / 5); look(g, mix(33, 31.2, k), mix(13, 17.4, k), 1 / mix(1 / 3.6, 1 / 1.05, k)); },
      },
    ],
  };
};
