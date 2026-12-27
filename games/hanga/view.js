// Composes the picture from the back to the front, keeps the camera, and answers what is under a finger. Reads the sim, never writes to it.
import { WORLD, YEAR, DAY, CELLS, LEAFY, G, leafing, leafFall, inBloom, formOf, unsketch, toward } from './sim.js';
import { createPress, rgba, raw } from './press.js';
import { STAMPS } from './blocks.js';
import { skyInks, leafInks, mix, smooth, clamp01 } from './inks.js';
import { createBrush } from './brush.js';
import { createTrees, hash } from './trees.js';
import { createGround, groundY, across, beach, dry, footOf } from './ground.js';
import { createScenery, viewAt } from './scenery.js';

export { hash };
// Four banks: across the water, then three near ones. depth is the share of the way from horizon to foot.
const ROWS = [{ s: 0.36, depth: 0.17, haze: 0.6, line: 0.18 }, { s: 0.6, depth: 0.367, haze: 0.42, line: 0.5 }, { s: 0.82, depth: 0.623, haze: 0.16, line: 0.85 }, { s: 1.2, depth: 1, haze: 0, line: 1 }];
const FOOT = 0.905;
const NEAR = 3;
// How far off a tree stands. Where the bay cuts in, it moves up to the nearest dry bank.
export const rowOf = (id, world, x) => { const h = hash(id * 7 + 3); let r = h < 0.36 ? 1 : h < 0.68 ? 2 : NEAR; while (r < NEAR && beach(world, x, r) > 0.12) r++; return r; };
const FACING = { home: 120, iso: 18, kazan: 62, take: 118 };
const MOORED = { home: 126, iso: 40, kazan: 184, take: 116 };
const near = (n) => { let id = 0; for (let k = 0; k <= n; id++) if (beastRow(id) === 3) k++; return id - 1; };
const beastRow = (id) => 2 + (hash(id) > 0.5 ? 1 : 0);
// How much of a beast of the middle bank still shows there: round the bay it crosses the beach.
const inland = (world, x) => 1 - smooth(0.05, 0.18, beach(world, x, 2));
const WHITE = [250, 248, 242];
const PAPER = [0.953, 0.922, 0.856];
// How dark each bank goes at night, back to front.
const NIGHT = [[64, 100, 138], [40, 72, 112], [19, 38, 70], [9, 19, 42], [5, 11, 28]];
// While nobody drags the picture, it is printed STILL seconds apart, its backdrop BACK apart, and each GROUP of
// things (the far side; the ground, then the trees, of three banks; the foreground) is laid out anew every AHEAD:
// as it is and as it will be by then.
const STILL = 1 / 30, BACK = 0.1, AHEAD = 0.27, GROUPS = 8;
const phase = (t, n) => ((t % n) + n) % n / n;

export function createView(canvas) {
  const press = createPress(canvas), brush = createBrush(press), { stamp, beast, mist, glow, quadXY } = brush;
  const trees = createTrees(brush), ground = createGround(brush), scenery = createScenery(press, brush);
  const view = { cam: WORLD * 0.5, dpr: 1, pic: [0, 0, 1, 1], pick, region, project, spot, worldX, resize, draw, print, notice, U: 10, margins: [26, 26, 42, 26] };
  let plate = null, back = null, sized = '';
  const kept = new Map();       // eased limb lengths per living tree
  const drift = [];             // petals, leaves, embers, smoke

  function resize(quality = 1) {
    const dpr = Math.min(2, window.devicePixelRatio || 1) * quality, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    const key = `${W} ${H} ${view.margins}`; if (key === sized) return false;
    sized = key; if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H; view.dpr = dpr;
    const [mt, mr, mb, ml] = view.margins.map((v) => Math.round(v * dpr));
    view.pic = [ml, mt, W - ml - mr, H - mt - mb];
    plate?.free(); back?.free(); plate = press.target(view.pic[2], view.pic[3]); back = press.target(view.pic[2], view.pic[3]);
    return true;
  }
  function layout(W, H, dpr, world, cam) {
    const D = viewAt(world, cam);
    return { W, H, dpr, world, D, hz: H * D.hz, U: Math.max(H * 0.0178, W * 0.009) * D.zoom, rows: ROWS.map((r) => ({ ...r, y: D.hz + (FOOT - D.hz) * r.depth })) };
  }

  /* ---------- light ---------- */

  // With no moon up the low sky keeps a paleness of its own, and the wood stands dark against it.
  function starlight(sc) {
    const I = sc.inks, k = I.night * (1 - sc.sun.moon * sc.sun.show) * (1 - 0.6 * sc.wet);
    if (k < 0.02) return;
    for (const [n, c, t] of [['low', [132, 170, 188], 0.5], ['glow', [168, 196, 200], 0.5], ['mid', [44, 84, 132], 0.5], ['far', [140, 176, 194], 0.4]]) I[n] = mix(I[n], c, t * k);
  }
  const light = (sc, L) => { sc.sun = scenery.lamp(sc, L); starlight(sc); lighting(sc, L); };
  // Turns a colour as it is on the shelf into what it prints as: this hour, this far back, this near a lamp.
  function lighting(sc, L) {
    const I = sc.inks, n = I.night, li = I.light, haze = mix(I.low, I.mid, 0.5), amt = 1 + 0.4 * sc.mist, moonlit = n * (0.45 + 0.55 * sc.sun.moon * sc.sun.show);
    sc.hazeCol = haze;
    sc.dye = (c, r, lamp = 0, keep = 0) => {
      const night = NIGHT[r], k = 0.78 * n * (1 - keep) * (1 - Math.min(1, lamp)), h = r > 3 ? 0 : Math.min(0.92, ROWS[r].haze * amt), w = Math.min(1, lamp) * 0.85;
      let a = c[0] * (li[0] + (1.02 - li[0]) * w), b = c[1] * (li[1] + (0.8 - li[1]) * w), d = c[2] * (li[2] + (0.5 - li[2]) * w);
      a += (night[0] - a) * k; b += (night[1] - b) * k; d += (night[2] - d) * k;
      return [a + (haze[0] - a) * h, b + (haze[1] - b) * h, d + (haze[2] - d) * h];
    };
    const snowy = smooth(0.05, 0.55, sc.snow), gold = Math.max(0, 1 - Math.abs(sc.hour - 0.5) / 0.09, 1 - Math.abs(sc.hour - 0.05) / 0.07) * (1 - sc.wet), caps = [];
    for (let r = 0; r < 5; r++) {
      const near = [0.35, 0.5, 0.75, 0.9, 0.7][r];
      caps.push(snowy > 0.02 ? rgba(sc.dye(WHITE, r, 0, 0.62), snowy * 0.96) : n > 0.05 ? rgba([108, 142, 188], 0.44 * moonlit * near) : gold > 0.02 ? rgba([250, 204, 140], 0.3 * gold * near) : 0);
    }
    sc.cap = (r) => caps[r];
    sc.side = sc.sun.x < 0.5 ? 1 : -1;
    // fires and lamps throw a little warmth on whatever stands close
    const lamps = []; const lit = n > 0.12;
    const add = (r, wx, up, reach, k) => { const x = across(L, sc.cam, r, wx); if (x > -300 * L.dpr && x < L.W + 300 * L.dpr) lamps.push([x, groundY(L, sc.land, r, wx) - up * L.U * L.rows[r].s, (reach * L.U * L.rows[r].s) ** 2, k * n, r]); };
    if (lit) {
      for (const o of sc.props) add(NEAR, o.x, o.k === 'lantern' ? 3 : 2, o.k === 'lantern' ? 7 : 5, o.k === 'lantern' ? 1 : 0.6);
      if (sc.burn) for (let c = 0; c < CELLS; c += 2) if (sc.burn[c] > 0) for (let r = 1; r <= NEAR; r++) add(r, (c + 0.5) * WORLD / CELLS, 2, 7, 0.7);
      if (sc.lava) for (let c = 0; c < CELLS; c += 3) if (sc.lava[c] > 0.5) for (let r = 1; r <= NEAR; r++) add(r, (c + 0.5) * WORLD / CELLS, 0, 6, sc.lava[c] - 0.3);
      for (const f of sc.foxes ?? []) add(NEAR, f, 2, 4, 0.5);
    }
    sc.lamps = lamps;
    sc.lampAt = lamps.length ? (x, y, r) => { let v = 0; for (const q of lamps) if (Math.abs(q[4] - r) < 2) { const dx = x - q[0], dy = y - q[1], d = (dx * dx + dy * dy) / q[2]; if (d < 4) v += q[3] * Math.exp(-d) * (q[4] === r ? 1 : 0.6); } return v > 0.02 ? Math.min(1, v) : 0; } : () => 0;
  }

  /* ---------- the picture ---------- */

  function backdrop(sc, L) { scenery.sky(sc, L); scenery.land(sc, L); }
  const falling = (sc, p) => p.fall && sc.t - p.fellAt < 3.5;
  // What stands before the backdrop, group by group from the back to the front, as [draw, live]. What moves by leaps,
  // or comes and goes, is live; the rest moves gently enough to be laid out ahead of time.
  function things(sc, L, group) {
    const r = (group + 1) >> 1, list = [], calm = (f) => list.push([f, false]), live = (f) => list.push([f, true]), { D } = L, at = (T, q, M) => (q.ahead ? (T.next ??= later(T, q, M)) : T);
    if (r === 0) {
      live(scenery.afloat); calm(ground.far);
      if (D.land > 0.04) for (const T of sc.far ?? []) calm((q, M) => trees.tree(q, at(T, q, M), M));
      if (D.wood > 0.4) calm((q, { W, H, D, rows }) => mist(W * 0.5, H * rows[0].y, W * 0.95, H * 0.05, q.hazeCol, 0.6 * D.wood, 0));
      live(scenery.birds); if (sc.boat) live((q, M) => ferry(q, M, sc.boat.x));
      return list;
    }
    if (r > NEAR) { calm(ground.foreground); if (sc.live) live(particles); return list; }
    const on = (f) => (q, M) => f(q, M, r), here = sc.trees.filter((T) => T.row === r);
    if (group % 2) {
      if (r === NEAR) live((q, M) => ground.surf(q, M, 2));
      if (r === NEAR && sc.crest) live((q, { H }) => beast('wave', 0, q.crest.x, H * 0.93, H * 0.36, q.crest.flip, rgba(q.dye([26, 74, 112], 3, 0, 0.45), 1), rgba(q.dye([104, 168, 186], 3, 0, 0.45)), rgba(q.dye(WHITE, 3, 0, 0.8), 1), 1));
      calm(on(ground.bank)); calm(on(ground.rocks)); live(on(ground.wash)); calm(on(ground.cover)); calm(on(ground.bamboo));
      if (r === NEAR) live(on(ground.surf));
      for (const T of here) if (!T.p.dead) calm((q, M) => ground.carpet(q, at(T, q, M), M));
      return list;
    }
    const stand = [], foot = (o, y) => groundY(L, sc.land, r, o.view?.x ?? o.x) + L.H * y;
    for (const T of here) {
      if (falling(sc, T.p)) stand.push([T.y - L.H * 0.01, (q, M) => { const N = q.trees.find((N) => N.p === T.p); if (N) trees.tree(q, N, M); }, true]);
      else stand.push([T.p.fall ? T.y - L.H * 0.01 : T.y, (q, M) => trees.tree(q, at(T, q, M), M), false]);
    }
    if (r === NEAR) for (const o of sc.props) stand.push([foot(o, 0.012), (q, M) => prop(q, M, o), true]);
    for (const d of sc.deer) stand.push([foot(d, 0.004 + 0.018 * hash(d.id * 3)), (q, M) => deer(q, M, d, r), true]);
    for (const w of sc.wolves) stand.push([foot(w, 0.012), (q, M) => wolf(q, M, w, r), true]);
    for (const [, f, live] of stand.sort((a, b) => a[0] - b[0])) list.push([f, live]);
    if (r === NEAR) live(nests);
    live(on(flames)); live(on(lights));
    if (r < NEAR && sc.mist > 0.02) calm((q, { W, H, D, rows }) => mist(W * 0.5, H * (rows[r].y + 0.014), W * 0.95, H * (0.045 + 0.035 * q.mist), mix(q.hazeCol, WHITE, 0.2 * (1 - q.inks.night)), Math.min(0.95, q.mist * (r === 2 ? 0.55 : 0.85) * (0.7 + 0.5 * D.veil)), 0));
    return list;
  }
  function compose(sc, L) {
    light(sc, L); backdrop(sc, L);
    for (let r = 0; r < GROUPS; r++) for (const [f] of things(sc, L, r)) f(sc, L);
    scenery.flush(sc, L);
  }

  // The same, put together from what has been laid out ahead.
  const groups = Array.from({ length: GROUPS }, () => ({ block: press.block(), runs: null, from: 0, down: 0, wind: [0, 0] }));
  function layOut(g, sc, L, q, M) {
    // the wind may have turned since: it goes on from what shows now to what is true by then
    const [a, b] = g.wind, now = g.from < 0 ? sc : { ...sc, wind: a + (b - a) * (sc.time - g.from) / AHEAD };
    g.runs = []; g.from = sc.time; g.wind = [now.wind, q.wind];
    for (const [f, live] of things(sc, L, groups.indexOf(g))) {
      if (live) { g.runs.push(f); continue; }
      const a = press.count, last = g.runs.at(-1); press.twice(() => f(now, L), () => f(q, M));
      if (Array.isArray(last)) last[1] = press.count - last[0]; else g.runs.push([a, press.count - a]);
    }
    press.keep(g.block);
  }
  function assemble(sc, L) {
    const runs = []; let from = 0;
    groups.forEach((g, r) => {
      if (!g.runs) for (const [f] of things(sc, L, r)) f(sc, L);
      else for (const run of g.runs) if (typeof run === 'function') run(sc, L); else { runs.push([null, from, press.count - from, 0], [g.block, ...run, (sc.time - g.from) / AHEAD]); from = press.count; }
    });
    runs.push([null, from, press.count - from, 0]); scenery.flush(sc, L, runs);
  }

  // Moored where the bank meets the water.
  const berth = (sc, L, wx) => [across(L, sc.cam, 1, wx), groundY(L, sc.land, 1, wx) + L.H * 0.004, L.U * 5.4];
  function ferry(sc, L, wx) {
    const [x, y, S] = berth(sc, L, wx), n = sc.inks.night, dye = (c) => rgba(sc.dye(c, 1, 0.45, 0.35)); if (x < -S || x > L.W + S) return;
    if (n > 0.1) glow(x + S * 0.5, y - S * 0.55, S * 1.3, S, [255, 176, 84], 0.5 * n);
    beast('ferry', 0, x, y, S, 0, dye([112, 78, 54]), dye([214, 178, 120]), rgba(n > 0.2 || sc.hour > 0.5 ? [255, 226, 150] : [236, 226, 200], 1), 1, 1);
  }
  function prop(sc, L, o) {
    const x = across(L, sc.cam, NEAR, o.x), S = L.U; if (x < -90 * L.dpr || x > L.W + 90 * L.dpr) return;
    const y = groundY(L, sc.land, NEAR, o.x) + L.H * 0.012, dye = (c, k = 0.35) => rgba(sc.dye(c, NEAR, 0.45, k)), lit = sc.inks.night > 0.2 || sc.hour > 0.5;
    if (o.k === 'lantern') {
      if (lit) { const f = 0.93 + 0.07 * Math.sin(sc.time * 7 + o.x), n = 0.3 + 0.7 * sc.inks.night; glow(x, y - S * 2.75, S * 10 * f, S * 7.5 * f, [255, 176, 84], 0.55 * n); glow(x, y - S * 2.75, S * 3 * f, S * 3 * f, [255, 214, 130], 0.7 * n); }
      beast('lantern', 0, x, y, S * 4.7, 0, dye([112, 116, 112]), dye([188, 190, 178]), rgba(lit ? [255, 232, 160] : [84, 84, 86], 1), 1, 1, 0);
    } else {
      if (sc.inks.night > 0.2) glow(x + S * 1.4, y - S * 1.4, S * 5, S * 3.6, [255, 170, 84], 0.5 * sc.inks.night);
      beast('torii', 0, x - S * 3.4, y + L.H * 0.008, S * 5.6, 0, dye([194, 62, 40]), dye([232, 116, 78]), 0);
      beast('shrine', 0, x + S * 1.4, y - L.H * 0.002, S * 4.6, 0, dye([116, 84, 60]), dye([206, 176, 128]), rgba([250, 248, 240], 1));
    }
  }

  const shown = (L, r, row, wx) => (row === 3 ? +(r === 3) : r === 2 ? inland(L.world, wx) : r === 3 ? 1 - inland(L.world, wx) : 0);
  function deer(sc, L, d, r) {
    const e = d.view, S = L.U * L.rows[r].s, off = 60 * L.dpr, x = across(L, sc.cam, r, e.x), k = shown(L, r, beastRow(d.id), e.x); if (!k || x < -off || x > L.W + off) return;
    const y = groundY(L, sc.land, r, e.x) + L.H * (0.004 + 0.018 * hash(d.id * 3)), moving = Math.abs(e.v) > 0.12, fawn = d.age < YEAR * 0.6, winter = sc.ph > 0.7 || sc.ph < 0.1, lamp = sc.lampAt(x, y, r) * 0.8;
    const name = moving ? 'deerWalk' : (d.white || (Math.floor(sc.time * 0.23 + hash(d.id) * 9) % 3 === 0 && d.id % 3 === 0 && !fawn && sc.ph > 0.3)) ? 'stag' : Math.floor(sc.time * 0.23 + hash(d.id) * 9) % 3 ? 'deerGraze' : 'deer';
    if (d.white && sc.inks.night > 0.1) glow(x, y - S * 1.6, S * 6, S * 5, [214, 226, 240], 0.4 * k * sc.inks.night);
    beast(name, moving ? Math.floor(e.step * 1.1) : 0, x, y, S * (fawn ? 1.9 : d.white ? 3.4 : 2.9), e.dir < 0, rgba(d.white ? sc.dye([236, 234, 224], r, lamp, 0.85) : sc.dye(winter ? [112, 90, 74] : [162, 96, 54], r, lamp, 0.25), k), rgba(sc.dye([246, 236, 214], r, lamp, d.white ? 0.85 : 0.35)), 0, L.rows[r].line);
  }
  function wolf(sc, L, { view: e }, r) {
    const off = 60 * L.dpr, x = across(L, sc.cam, r, e.x), k = shown(L, r, 2, e.x); if (!k || x < -off || x > L.W + off) return;
    beast('wolf', Math.floor(e.step * 0.8), x, groundY(L, sc.land, r, e.x) + L.H * 0.012, L.U * L.rows[r].s * 2.4, e.dir < 0, rgba(sc.dye([92, 92, 98], r, 0, 0.2), k), rgba(sc.dye([206, 200, 188], r, 0, 0.4)), 0);
  }
  function nests(sc, L) {
    for (const c of sc.cranes) if (c.home) {
      const T = sc.trees.find((q) => q.p.id === c.home); if (!T?.topY) continue; const S = L.U * L.rows[T.row].s, a = rgba(sc.dye([238, 236, 228], T.row, 0, 0.7)), b = rgba(sc.dye([253, 251, 245], T.row, 0, 0.7));
      beast('craneStand', 0, T.x + (T.p.px?.[0] ?? 0) * S, T.topY + S * 0.4, S * 3.1, c.id & 1, a, b, rgba([206, 44, 36], 1));
      const f = (sc.time * 0.02 + hash(c.id)) % 1; if (f < 0.5) scenery.crane(sc, T.x + (f - 0.25) * L.W * 2.4, T.topY - L.H * (0.06 + 0.05 * Math.sin(f * 9)), S * 4.2, 1);
    }
  }
  // Fireflies in early summer, fox lamps on the shortest nights.
  function lights(sc, L, r) {
    const n = sc.inks.night * (1 - sc.wet), S = L.U * L.rows[r].s; if (n < 0.1) return;
    const flies = smooth(0.27, 0.32, sc.ph) * (1 - smooth(0.44, 0.5, sc.ph)) * n; if (flies > 0.05 && L.world !== 'kazan') for (let i = 0; i < (sc.swarm ?? 34); i++) {
      const h = hash(i * 17 + r * 400), wx = h * WORLD + 3 * Math.sin(sc.time * 0.11 + i), x = across(L, sc.cam, r, wx); if (x < 0 || x > L.W || (r < NEAR && beach(L.world, wx, r) > 0.18)) continue; const pulse = Math.max(0, Math.sin(sc.time * 1.1 + i * 2.4 + h * 9)) ** 1.6; if (pulse < 0.05) continue;
      const y = groundY(L, sc.land, r, wx) + L.H * 0.02 - S * (1 + 6 * hash(i * 5 + r)) + S * Math.sin(sc.time * 0.6 + i); glow(x, y, S * 1.5, S * 1.5, [196, 232, 96], 0.8 * pulse * flies); quadXY(x - S * 0.1, y - S * 0.1, x + S * 0.1, y + S * 0.1, 5, rgba([240, 252, 176], pulse * flies), 0, 0, raw(5, 0, 1, 0));
    }
    if (r === NEAR) for (const fx of sc.foxes ?? []) for (let i = 0; i < 5; i++) { const wx = fx + (i - 2) * 3.1 + Math.sin(sc.time * 0.3 + i), x = across(L, sc.cam, r, wx), y = groundY(L, sc.land, r, wx) - S * (0.6 + 0.8 * hash(i)); glow(x, y - S, S * 3, S * 2.6, [120, 190, 255], 0.55); beast('flame', 0, x, y, S * (1.7 + 0.3 * Math.sin(sc.time * 6 + i)), i & 1, rgba([58, 110, 196], 0.9), rgba([140, 196, 236]), rgba([240, 250, 255], 1), 0, 1, 1); }
  }

  /* ---------- things that move on the air ---------- */

  function flames(sc, L, r) {
    if (!sc.burn) return; const S = L.U * L.rows[r].s;
    for (let c = 0; c < CELLS; c++) if (sc.burn[c] > 0 && hash(c * 7 + r * 311) < 0.62 && beach(L.world, c * 2 + 1, r) < 0.12) for (let k = 0; k < 3; k++) {
      const wx = (c + 0.2 + k * 0.3) * (WORLD / CELLS), x = across(L, sc.cam, r, wx); if (x < -40 || x > L.W + 40) continue;
      const f = Math.sin(sc.time * (7 + k) + c * 3 + k) * 0.5 + 0.5, y = groundY(L, sc.land, r, wx) + 4 * L.dpr, s = S * (2 + 2.4 * f) * Math.min(1, sc.burn[c] / 3);
      if (!k) glow(x, y - s * 0.4, S * 5, S * 4, [255, 110, 40], 0.16 + 0.3 * sc.inks.night);
      beast('flame', 0, x, y, s, f > 0.5, rgba([214, 66, 34]), rgba([246, 160, 62]), rgba([255, 234, 160], 1), 0, 1, 1, sc.wind * 0.35);
      if (sc.live && Math.random() < 3 * sc.dt && drift.length < 260) drift.push({ k: Math.random() < 0.55 ? 'puff' : 'ember', x: wx, r, y: y - s, vx: sc.wind * 30, vy: -26, a: 0, life: 4 + Math.random() * 3, s: S * (0.7 + Math.random()), rot: Math.random() * 6, col: 0 });
    }
  }
  function shedLeaves(sc, L) {
    if (drift.length > 240) return;
    for (const T of sc.trees) {
      const p = T.p; if (p.dead || p.top < 5 || T.x < -80 || T.x > L.W + 80) continue;
      const g = p.g, bloom = inBloom(g, sc.ph), off = leafFall(g), falling = g[G.hold] <= 0.5 && sc.ph > off - 0.015 && sc.ph < off + 0.085;
      const rate = (bloom > 0.3 ? 0.045 : falling ? 0.06 : sc.wind * sc.wind > 0.3 ? 0.02 : 0.0012) * Math.min(3, p.all / 8) * sc.dt * 60;
      if (Math.random() > rate) continue;
      const [a, b] = leafInks(T.form, g[G.hue], sc.ph, falling ? 1 : 0, bloom > 0.3 ? 1 : 0, 0, g[G.hold] > 0.5), S = L.U * L.rows[T.row].s;
      drift.push({ k: bloom > 0.3 ? 'petal' : T.form === 'kaede' ? 'star' : 'leaf', x: p.x + p.lo + Math.random() * (p.hi - p.lo), r: T.row, y: T.topY + Math.random() * (T.y - T.topY) * 0.45, vx: 0, vy: 18, a: 0, life: 16, s: S * (0.2 + 0.16 * Math.random()) * (T.form === 'kaede' ? 1.5 : 1.15), rot: Math.random() * 6, col: Math.random() < 0.5 ? a : b, col2: b });
    }
  }
  function particles(sc, L) {
    shedLeaves(sc, L);
    const dt = sc.dt, d = L.dpr;
    for (let i = drift.length - 1; i >= 0; i--) {
      const q = drift[i]; q.a += dt; const S = L.U * L.rows[q.r].s, x = across(L, sc.cam, q.r, q.x);
      if (q.a > q.life || x < -60 || x > L.W + 60) { drift[i] = drift[drift.length - 1]; drift.pop(); continue; }
      const floor = (q.r < NEAR && beach(L.world, q.x, q.r) > 0.18 ? footOf(L, q.r) : groundY(L, sc.land, q.r, q.x)) + 6 * d;
      if (q.k === 'puff') { q.y += q.vy * d * dt; q.x += (sc.wind * 5 + 0.4) * dt; q.s += dt * S * 0.5; beast('puff', q.life * 10 | 0, x, q.y, q.s, 0, rgba([96, 92, 96], 0.42 * (1 - q.a / q.life)), rgba([150, 146, 146], 0.5), 0, 0); continue; }
      if (q.k === 'ember') { q.y += q.vy * 1.6 * d * dt; q.x += (sc.wind * 6 + Math.sin(q.a * 4 + q.rot)) * dt; beast('ember', 0, x, q.y, S * 0.24, 0, rgba([250, 150, 60], 1 - q.a / q.life), 0, rgba([255, 226, 140], 1), 0, 1, 1); continue; }
      if (q.y < floor) { q.y += (q.vy + 9 * Math.sin(q.a * 2.6 + q.rot)) * d * dt; q.x += (sc.wind * 7 + 1.1 * Math.sin(q.a * 1.9 + q.rot)) * dt; q.rot += dt * (1.4 + sc.wind * 2); }
      const al = clamp01((q.life - q.a) / 3), c0 = rgba(sc.dye(q.col, q.r, 0, 0.3), al), c1 = rgba(sc.dye(q.col2, q.r, 0, 0.3), 0.4);
      if (q.k === 'leaf') stamp(0, STAMPS.fan[0], x, q.y, q.s, q.s * (0.5 + 0.5 * Math.abs(Math.sin(q.rot * 1.3))), q.rot, c0, c1, 0, raw(0, 0.6, 0, 0));
      else beast(q.k, 0, x, q.y + q.s, q.s * 2, 0, c0, c1, 0, 0.5, 0, 0, q.rot);
    }
  }

  /* ---------- from the sim to a scene ---------- */

  let lastState = null, air = { wet: 0, mist: 0.4, wind: 0, hat: 0, bow: 0, surge: 0, flash: 0 }, bolt = null, tick = 0;
  let owed = 0, calm = false, hold = 0, pace = 0, seenCam = 0, backAt = 0, pulled = null;
  const seen = new Map();
  function ease(list, dt) {
    for (const d of list) {
      const e = (d.view = seen.get(d.id) ?? { x: d.x, v: 0, dir: 1, step: hash(d.id) * 4 }); seen.set(d.id, e);
      const to = toward(e.x, d.x); if (Math.abs(to) > 12) e.x = d.x; const v = to * Math.min(1, dt * 2.2); e.x += v; const sp = dt > 0 ? v / dt : 0; e.v += (sp - e.v) * (1 - Math.exp(-dt * 7.7)); if (Math.abs(e.v) > 0.15) e.dir = Math.sign(e.v); e.step += Math.abs(v) * 1.5; e.mark = tick;
    }
  }
  // Things over in a moment, told by the sim's events.
  function notice(e) {
    if (e.type === 'surge') air.surge = 1.6;
    if (e.type === 'bolt') { air.flash = 1; bolt = { x: e.x, seed: e.t }; }
  }

  // Where to stand first: a great tree near at one side, the mountain clear.
  function stand(s) {
    const seat = FACING[s.world], reach = s.world === 'iso' ? 6 : 15; let best = seat, most = -1e9;
    for (let cam = seat - reach; cam <= seat + reach; cam += 3) {
      const L = layout(view.pic[2], view.pic[3], view.dpr, s.world, cam); let v = 0;
      for (const p of s.plants) {
        if (p.dead || p.top < 6) continue; const row = rowOf(p.id, s.world, p.x), x = across(L, cam, row, p.x) / L.W; if (x < 0 || x > 1) continue;
        const side = Math.max(0, 1 - Math.abs(x - 0.2) / 0.16), over = x > 0.5 && x < 0.86;
        v += (p.top / 20) ** 2 * (row === NEAR ? 3 * side - (over ? 2 : 0) : row === 2 ? 0.6 - (over ? 0.5 : 0) : 0.4);
      }
      if (v > most) { most = v; best = cam; }
    }
    return best;
  }

  function limbs(p, grow) {
    let q = kept.get(p.id); if (!q || q.length < p.n) { const z = new Float32Array(Math.max(16, p.par.length)); if (q) { z.set(q); for (let i = q.n; i < p.n; i++) z[i] = 0; } else z.set(p.len.subarray(0, p.n)); z.n = p.n; kept.set(p.id, z); q = z; }
    if (p.n < q.n) q.set(p.len.subarray(0, p.n)); else if (p.n > q.n) for (let i = q.n; i < p.n; i++) q[i] = 0;
    q.n = p.n; for (let i = 0; i < p.n; i++) q[i] += (p.len[i] - q[i]) * grow; return q;
  }

  // The limbs of a tree a moment on.
  function ripen(z, p, grow) { const q = (z.next ??= new Float32Array(z.length)); for (let i = 0; i < p.n; i++) q[i] = z[i] + (p.len[i] - z[i]) * grow; return q; }
  const growing = (dt, speed) => 1 - Math.exp(-dt * 0.55 * Math.max(1, speed));

  // How the weather moves towards what the sim says it is.
  function breathe(a, s, t, dt, speed) {
    const hour = phase(t, DAY), ph = phase(t, YEAR), k = 1 - Math.exp(-dt * 0.9 * Math.max(1, speed)), to = (v, w, k) => v + (w - v) * k;
    const mist = Math.max(hour < 0.12 || hour > 0.93 ? 0.85 : hour > 0.6 ? 0.5 : 0.16, s.falling === 1 ? 0.65 : 0, ph > 0.5 && ph < 0.72 && hour < 0.2 ? 1 : 0, s.dryness < -0.35 ? 0.5 : 0);
    return { wet: to(a.wet, s.falling ? 1 : 0, k), wind: to(a.wind, s.wind, k), mist: to(a.mist, mist, k * 0.5), hat: to(a.hat, s.dryness < -0.12 && !s.falling ? 1 : 0, k * 0.3), bow: to(a.bow, s.sky.bow ? 1 : 0, k * 0.5), surge: Math.max(0, a.surge - dt * 0.12), flash: Math.max(0, a.flash - dt * 1.8) };
  }
  // Where a tree stands in the picture, near or on the far side.
  function place(T, sc, L) {
    const { p, row } = T;
    if (T.far) { const wx = p.x + WORLD / 2; T.x = across(L, sc.cam, 0, wx); T.y = ground.farY(L, sc.land, wx); return T; }
    const S = L.U * L.rows[row].s; T.x = across(L, sc.cam, row, p.x); T.y = groundY(L, sc.land, row, p.x) + L.H * (0.002 + 0.02 * hash(p.id * 5) * (row === NEAR ? 1.6 : 0.7));
    T.topY = T.keep.rise === undefined ? undefined : T.y - T.keep.rise; T.groundAt = (px) => groundY(L, sc.land, row, sc.cam + (px - L.W * 0.5) / S); return T;
  }
  function later(T, q, M) { const N = place({ ...T, keep: ripen(T.keep, T.p, q.grow) }, q, M); N.y ??= T.y; if (Math.abs(N.x - T.x) > M.W / 2) N.x = T.x; return N; }
  // The scene a moment on, if all goes on as it does. The season stands still for it, so that no leaf opens in between.
  function ahead(sc, s, speed) {
    const t = sc.t + AHEAD * speed, cam = sc.cam + pace * AHEAD, a = breathe(air, s, sc.t, AHEAD, speed), hour = phase(t, DAY), M = layout(view.pic[2], view.pic[3], view.dpr, s.world, cam);
    const q = { ...sc, ahead: true, t, time: sc.time + AHEAD, hour, cam, wind: a.wind, wet: a.wet, mist: a.mist, inks: skyInks(hour, sc.ph, a.wet, s.falling === 2, s.snow, s.world), grow: growing(AHEAD, speed) };
    light(q, M); return [q, M];
  }

  function draw(sim, { dt, now, alpha, speed, quality }) {
    const s = sim.state, anew = resize(quality) || lastState !== s; owed += dt;
    // between two prints of a picture left alone only the backdrop is renewed, and rain falls
    if (calm && !anew && owed < STILL - 0.002 && Math.abs(toward(seenCam + pace * owed, view.cam)) * view.U < 0.4) {
      if (now - backAt > BACK * 0.8) { press.begin(back); backdrop(view.scene, view.L); backAt = now; }
      if (pulled.rain > 0.01 || pulled.snowing > 0.01) pull(now);
      return;
    }
    dt = owed; owed = 0; tick++;
    if (lastState !== s) { lastState = s; view.cam = seenCam = stand(s); kept.clear(); seen.clear(); drift.length = 0; air.wet = s.falling ? 1 : 0; }
    const t = s.t + alpha, ph = phase(t, YEAR), hour = phase(t, DAY); air = breathe(air, s, t, dt, speed);
    const L = layout(view.pic[2], view.pic[3], view.dpr, s.world, view.cam); view.U = L.U; view.L = L; const cold = ph > 0.75 || ph < 0.015, inks = skyInks(hour, ph, air.wet, s.falling === 2, s.snow, s.world);
    const sc = (view.scene = { live: true, birds: true, t, time: now, dt, ph, hour, cam: view.cam, from: { cam: view.cam, U: L.U }, seed: Math.floor(s.land[0] * 100) % 17, land: s.land, wind: air.wind, wet: air.wet, snow: s.snow, mist: air.mist, cloud: clamp01(0.5 - s.dryness), hat: air.hat, surge: air.surge, erupt: s.erupt, flash: air.flash, boltAt: bolt ? across(L, view.cam, 2, bolt.x) : undefined, boltSeed: bolt?.seed, wonder: { comet: s.sky.comet, bow: air.bow }, foxes: s.sky.fox ? [s.sky.fox[0]] : [], inks, floor: s.floor, soil: s.soil, grass: s.grass, litter: s.litter, scorch: s.scorch, burn: s.burn, lava: s.world === 'kazan' ? s.lava : null, bam: s.world === 'take' ? s.bam : null, clan: s.clan, clans: s.clans, props: s.props, boat: s.owned.includes('boat') ? { k: 'boat', x: MOORED[s.world] } : null, deer: s.deer, wolves: s.wolves, cranes: s.cranes, trees: [], far: [] });
    ease(s.deer, dt); ease(s.wolves, dt);
    if (tick % 300 === 0) { for (const [id, e] of seen) if (e.mark < tick - 5) seen.delete(id); const live = new Set(s.plants.map((p) => p.id)); for (const id of kept.keys()) if (!live.has(id)) kept.delete(id); }
    const grow = growing(dt, speed), down = new Array(GROUPS).fill(0);
    for (const p of s.plants) {
      const row = rowOf(p.id, s.world, p.x), x = across(L, sc.cam, row, p.x), S = L.U * L.rows[row].s, form = formOf(p.g), keep = limbs(p, grow);
      if (L.D.land > 0.04 && !p.dead && p.top > 7) { const T = place({ p, row: 0, far: true, form, keep }, sc, L); if (T.y !== null && T.x > -90 * L.dpr && T.x < L.W + 90 * L.dpr) sc.far.push(T); }
      if (x + (p.hi + p.top) * S < -60 || x + (p.lo - p.top) * S > L.W + 60) continue;
      sc.trees.push(place({ p, row, form, keep }, sc, L)); if (falling(sc, p)) down[row * 2]++;
    }
    sc.trees.sort((a, b) => a.y - b.y); sc.far.sort((a, b) => a.y - b.y);
    light(sc, L);

    // Calm is when the picture stands or walks evenly, and nobody lights the scene but us.
    const went = toward(seenCam, view.cam) / Math.max(dt, 1e-3); if (anew || Math.abs(went) > 1 || Math.abs(went - pace) * AHEAD * L.U > 0.4) hold = now + 0.3;
    pace = went; seenCam = view.cam; calm = now >= hold && !air.flash && sc.inks === inks;
    let next = null; groups.forEach((g, r) => { if (!calm || g.down !== down[r]) g.runs = null; g.down = down[r]; if (!g.runs) g.from = -1; if (now - g.from >= AHEAD - 0.01 && !(next?.from <= g.from)) next = g; });
    if (calm && next) layOut(next, sc, L, ...ahead(sc, s, speed));
    if (calm && now - backAt > (s.erupt > 0 ? 0 : BACK * 1.2)) { press.begin(back); backdrop(sc, L); backAt = now; }
    press.begin(plate); if (calm) press.copy(back); else { backdrop(sc, L); backAt = 0; }
    assemble(sc, L);
    pulled = { off: [0.9, -0.7], pic: view.pic, ink: sc.inks.ink.map((v) => v / 255), paper: PAPER, dpr: view.dpr, rain: cold ? 0 : air.wet, snowing: cold ? air.wet : 0, slant: air.wind, flash: air.flash > 0.6 ? 0.25 * air.flash : 0, night: sc.inks.night, seed: 0, edge: 1 };
    pull(now);
  }
  const pull = (time) => press.pull(plate, null, { ...pulled, time });

  /* ---------- a pulled print, from the album ---------- */

  // `soon`, if given, is called with the sheet once it is on it; without it the sheet is ready at once.
  function print(rec, W, H, soon) {
    const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', plain = (s) => [...s].map((c) => A64.indexOf(c) / 63);
    const dpr = W / 420, m = Math.round(W * 0.045), pic = [m, m, W - 2 * m, H - 2 * m - Math.round(W * 0.05)], R = (k) => hash(rec.n * 97 + k), world = rec.w ?? 'home', k = rec.k;
    const ph = phase(rec.t, YEAR), hour = phase(rec.t, DAY), lead = unsketch(rec.sk), lean = lead.lo + lead.hi, side = Math.abs(lean) > 3 ? -Math.sign(lean) : rec.nb ? -Math.sign(rec.nb[0]) || 1 : R(1) > 0.5 ? 1 : -1;
    const cam = rec.cam ?? (k === 'breakers' || k === 'greatwave' ? 14 : R(6) * WORLD), L = layout(pic[2], pic[3], dpr, world, cam), S3 = L.rows[NEAR].s;
    const close = rec.top > 15 && R(12) < 0.24, fit = 0.62 / (rec.top * 0.0182 * S3); L.U = L.H * 0.0182 * (close ? 1.25 + 0.4 * R(14) : Math.max(0.72, Math.min(1.7, fit)));
    L.D.peaks = L.D.peaks.sort((p, q) => q.a - p.a).slice(0, 1); for (const q of L.D.peaks) { q.x = 0.5 - side * (0.04 + 0.28 * R(15)); q.off = 0; q.a = 1; }
    const list = [], add = (sk, gene, x, row, dy) => { const p = unsketch(sk, x); p.g = plain(gene); p.id = rec.n * 31 + list.length; p.sick = list.length ? 0 : rec.sick; p.char = list.length ? 0 : rec.char; p.dead = 0; p.rope = list.length ? 0 : rec.rope; p.age.fill(60); p.leaf = leafing(p.g, ph); list.push({ p, x, row, form: formOf(p.g), dy }); return p; };
    const land = [R(2) * 6, R(3) * 6, R(4) * 6, R(5) * 6], wet = rec.sky ? 1 : 0;
    if (rec.nb) add(rec.nb[2], rec.nb[1], cam - side * (5 + 4 * R(7)), R(8) > 0.5 ? 2 : 1, 0.004);
    add(rec.sk, rec.g, cam + side * (close ? L.W * 0.4 / (L.U * S3) : 1.5 + 3 * R(9)), NEAR, close ? 0.09 : 0.012);
    const all = (v) => new Float32Array(CELLS).fill(v), at = (dx) => cam - side * dx, bamboo = k === 'bambooflower' || k === 'overbamboo' || k === 'moonbamboo' || (world === 'take' && R(17) > 0.4);
    const sc = {
      live: false, birds: rec.sky !== 1, t: rec.t, time: rec.n * 13.7, dt: 0, ph, hour, cam, from: { cam, U: L.U }, seed: rec.n % 23, land, wind: rec.wind * 0.8, wet, snow: rec.snow, mist: hour < 0.12 || rec.sky ? 0.8 : 0.35, cloud: R(18), hat: R(19) > 0.8 ? 1 : 0, surge: k === 'greatwave' ? 1.6 : k === 'breakers' ? 0.6 : 0, erupt: k === 'firemountain' ? 60 : 0, flash: k === 'bolt' ? 1 : 0, boltAt: L.W * (0.5 - side * 0.22), boltSeed: rec.n,
      wonder: { comet: k === 'comet', bow: k === 'rainbow' ? 1 : 0 }, foxes: k === 'foxfire' ? [at(8)] : [], inks: skyInks(hour, ph, wet, rec.sky === 2, rec.snow, world),
      props: k === 'lantern' ? [{ k: 'lantern', x: at(7) }] : k === 'sacred' || k === 'wedded' ? [{ k: 'shrine', x: at(9) }] : [], deer: [], wolves: [], cranes: k === 'crane' || k === 'cranesnow' ? [{ id: 2, home: list.at(-1).p.id, x: cam }] : [], trees: list,
      far: list.length > 1 ? Array.from({ length: 13 }, (_, i) => ({ p: { ...list[i % 2].p, id: rec.n * 31 + 40 + i }, wx: cam + (i - 6) * 17 + 9 * R(20 + i), row: 0, far: true, form: list[i % 2].form })) : [],
      bam: bamboo ? Float32Array.from({ length: CELLS }, (_, c) => (hash(c * 3 + rec.n) > 0.3 ? 0.6 + 0.4 * hash(c + rec.n) : 0)) : null, clan: all(R(21) * 3 | 0), clans: k === 'bambooflower' ? { 0: { ends: rec.t - 90 }, 1: { ends: rec.t - 90 }, 2: { ends: rec.t - 90 } } : {},
      lava: k === 'firemountain' ? Float32Array.from({ length: CELLS }, (_, c) => (Math.abs(toward(at(16), c * 2)) < 9 ? 0.95 : 0)) : world === 'kazan' ? all(0) : null, soil: k === 'firstgreen' ? all(0.1) : all(world === 'kazan' ? 0.5 : 1),
    };
    if (k === 'survivor' || k === 'resprout' || k === 'firenight') sc.scorch = all(0.85);
    if (k === 'firenight') sc.burn = Float32Array.from({ length: CELLS }, (_, c) => (Math.abs(toward(at(13), c * 2)) < 8 ? 5 : 0));
    const animal = (id, x, dir, o) => ({ id, age: 400, view: { x, v: 0, dir, step: 0 }, ...o });
    if (k === 'deer') for (let i = 0; i < 3; i++) sc.deer.push(animal(near(i), at(2 + i * 4.5), i % 2 ? 1 : -1, i === 2 ? { age: 20 } : {}));
    if (k === 'fireflies') sc.swarm = 210;
    if (k === 'greatwave') sc.crest = { x: L.W * (0.5 - side * 0.2), flip: side < 0 };
    if (k === 'whitestag') sc.deer.push(animal(near(0), at(7), side, { white: 1 }));
    if (k === 'wolves' || k === 'wolfmoon') for (let i = 0; i < 2; i++) sc.wolves.push({ id: i, view: { x: at(4 + i * 6), v: 1, dir: side, step: i * 1.4 } });
    for (const T of list) { T.x = across(L, cam, T.row, T.p.x); T.y = groundY(L, land, T.row, T.p.x) + L.H * T.dy; T.groundAt = () => T.y; }
    sc.far = sc.far.filter((T) => { T.x = across(L, cam, 0, T.wx); T.y = ground.farY(L, land, T.wx); return T.y !== null; });
    const tg = press.target(pic[2], pic[3]), out = press.target(W, H, 1);
    press.begin(tg); compose(sc, L);
    press.pull(tg, out, { off: [0.9, -0.7], pic, ink: sc.inks.ink.map((v) => v / 255), paper: PAPER, dpr, time: rec.n * 3.1, rain: rec.sky === 1 ? 1 : 0, snowing: rec.sky === 2 ? 1 : 0, slant: rec.wind * 0.8, flash: 0, night: sc.inks.night, seed: R(11), edge: 1 });
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.side = side;
    const lay = (data) => { const g = c.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(data.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); };
    tg.free(); if (soon) press.readSoon(out, (data) => { lay(data); soon(c); }); else lay(press.read(out)); out.free();
    return c;
  }

  /* ---------- pointing ---------- */

  function worldX(px, row = NEAR) { const x = px * view.dpr - view.pic[0]; return (((view.cam + (x - view.pic[2] * 0.5) / (view.U * ROWS[row].s)) % WORLD) + WORLD) % WORLD; }
  function project(p) { const T = view.scene?.trees.find((q) => q.p === p || q.p.id === p.id); if (!T) return null; const top = T.topY ?? T.y - 40 * view.dpr; return { x: (T.x + view.pic[0]) / view.dpr, y: (T.y + view.pic[1]) / view.dpr, top: (top + view.pic[1]) / view.dpr }; }
  const rowFor = (type, it) => ((type === 'deer' && beastRow(it.id) === 2) || type === 'wolf' ? (inland(view.L.world, it.view?.x ?? it.x) > 0.5 ? 2 : NEAR) : NEAR);
  function spot({ type, it }) {
    const sc = view.scene, L = view.L, r = rowFor(type, it), x = it.view?.x ?? it.x, px = (across(L, sc.cam, r, x) + view.pic[0]) / view.dpr, y = (groundY(L, sc.land, r, x) + view.pic[1]) / view.dpr;
    return { x: px, y, top: y - 70 };
  }
  function region(cx, cy) {
    const L = view.L, y = cy * view.dpr - view.pic[1];
    return y < L.hz ? 'sky' : L.D.land < 0.9 && !dry(L, view.scene.land, view.cam, cx * view.dpr - view.pic[0], y) ? 'water' : 'ground';
  }
  function pick(cx, cy) {
    const sc = view.scene, L = view.L; if (!sc) return null;
    const x = cx * view.dpr - view.pic[0], y = cy * view.dpr - view.pic[1], d = view.dpr;
    if (x < 0 || y < 0 || x > L.W || y > L.H) return null;
    for (const o of sc.props) { const ox = across(L, sc.cam, NEAR, o.x), oy = groundY(L, sc.land, NEAR, o.x); if (Math.abs(x - ox) < L.U * (o.k === 'lantern' ? 1.4 : 2) && y > oy - L.U * 5 && y < oy + 14 * d) return { type: 'prop', it: o, x: ox / d + view.pic[0] / d, y: (oy + view.pic[1]) / d }; }
    for (const [type, list] of [['deer', sc.deer], ['wolf', sc.wolves]]) for (const q of list) { const r = rowFor(type, q), ox = across(L, sc.cam, r, q.view.x), oy = groundY(L, sc.land, r, q.view.x); if (Math.abs(x - ox) < L.U * 1.5 && y > oy - L.U * 3 && y < oy + 22 * d) return { type, it: q, x: (ox + view.pic[0]) / d, y: (oy + view.pic[1]) / d }; }
    let best = null, bd = 26 * d;
    for (let i = sc.trees.length - 1; i >= 0; i--) {
      const T = sc.trees[i], p = T.p, S = L.U * L.rows[T.row].s; let q = Math.abs(x - T.x) < Math.max(9 * d, p.rad[0] * S * 1.6) && y < T.y + 6 * d && y > T.topY ? 3 * d : 1e9;
      if (!p.fall) for (let k = 0; k < p.n; k++) { const dx = T.x + p.px[k] * S - x, dy = T.y - p.py[k] * S - y, e = Math.hypot(dx * 0.7, dy) - (LEAFY[p.up[k]] ? S * 1.3 : 0); if (e < q) q = e; }
      else q = Math.abs(y - T.y) < 14 * d && (x - T.x) * p.fall > 0 && (x - T.x) * p.fall < p.top * S ? 2 * d : 1e9;
      q += (NEAR - T.row) * 4 * d; if (q < bd) { bd = q; best = T; }
    }
    if (best) return { type: 'tree', it: best.p, form: best.form, ...project(best.p) };
    if (sc.boat) { const [bx, by, S] = berth(sc, L, sc.boat.x); if (Math.abs(x - bx) < S * 1.1 && y > by - S * 1.1 && y < by + 10 * d) return { type: 'boat', it: sc.boat, x: cx, y: cy }; }
    // a bamboo stem, if one stands there
    if (sc.bam && y > L.hz - L.H * 0.3) { const wx = worldX(cx), c = Math.floor(wx / (WORLD / CELLS)) % CELLS; if (sc.bam[c] > 0.15 && sc.clans[sc.clan[c]]) return { type: 'bamboo', it: { ...sc.clans[sc.clan[c]], x: wx }, x: cx, y: cy }; }
    return null;
  }
  view.press = press;
  return view;
}
