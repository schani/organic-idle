const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), K = 0.01, FPS = 30;

/** A smooth curve through [t, number or numbers], at rest at both ends, that never overshoots. */
function curve(keys) {
  const T = keys.map((k) => k[0]), n = T.length, dims = [].concat(keys[0][1]).length;
  const parts = Array.from({ length: dims }, (_, d) => {
    const y = keys.map((k) => [].concat(k[1])[d]), m = T.map((t, i) => {
      if (!i || i === n - 1) return 0;
      const a = (y[i] - y[i - 1]) / (t - T[i - 1]), b = (y[i + 1] - y[i]) / (T[i + 1] - t);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return (t) => {
      if (t <= T[0]) return y[0];
      if (t >= T[n - 1]) return y[n - 1];
      let i = 0; while (t > T[i + 1]) i++;
      const h = T[i + 1] - T[i], u = (t - T[i]) / h, v = 1 - u;
      return y[i] * (1 + 2 * u) * v * v + m[i] * h * u * v * v + y[i + 1] * u * u * (3 - 2 * u) - m[i + 1] * h * u * u * v;
    };
  });
  return dims > 1 || Array.isArray(keys[0][1]) ? (t) => parts.map((f) => f(t)) : parts[0];
}

/** A camera that goes anywhere: [x, y, z of the eye, x, y, z it looks at, field of view, pixels to the right]. */
async function crew(g) {
  const T = await g.win.eval("import('three')"), eye = g.eye = [0, 0.95, 4.5, 0, 0.95, 0, 30, 0];
  T.PerspectiveCamera.prototype.updateMatrixWorld = function (force) {
    if (this.fov === 30) { // the game's own
      this.position.set(eye[0], eye[1], eye[2]); this.lookAt(eye[3], eye[4], eye[5]);
      const n = 0.05, h = n * Math.tan((eye[6] * Math.PI) / 360), w = (h * g.win.innerWidth) / g.win.innerHeight, x = (2 * w * eye[7]) / g.win.innerWidth;
      this.projectionMatrix.makePerspective(-w - x, w - x, h, -h, n, 30); this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    }
    T.Camera.prototype.updateMatrixWorld.call(this, force); if (this.fov === 30) g.cam = this;
  };
  g.part = 0; // of the next row: lets the cloth move evenly when it is sped up
  T.Scene.prototype.updateMatrixWorld = function (force) {
    for (const o of this.children) if (o.geometry?.attributes.aK) { g.scene = this; o.position.y = -g.part * K; }
    g.late?.();
    T.Object3D.prototype.updateMatrixWorld.call(this, force);
  };
  g.spot = (x, y, z = 0) => { const v = new T.Vector3(x, y, z).project(g.cam); return [(v.x + 1) / 2 * g.win.innerWidth, (1 - v.y) / 2 * g.win.innerHeight]; };
  g.T = T; g.sound = (await g.load('sound.js')).createSound(); g.key('h'); g.row0 = g.sim.state.row; g.h.speed = 0;
}
/** Weaves up to rows(t), whole rows a frame, with the beater held up, and beats now and then. */
function weave(g, rows, t, s) {
  if (g.sim.state.row - (g.beat ?? 0) > 4) { g.beat = g.sim.state.row; if (s) g.sound.beat('home'); }
  if (s === 0) { g.h.speed = g.raised ? 0 : 5.25; g.raised = true; return; }
  const want = rows(t + 1 / FPS), whole = Math.floor(want);
  g.h.speed = Math.max(0, whole - (g.sim.state.row - g.row0)) * FPS; g.part = want - whole;
}
/** Middle of what a pattern holds, `s` rows below the working edge. */
function held(g, m, s = 16) {
  const { cloth } = g.sim, o = (cloth.rows - 1 - s) * 256; let best = 0, mid = 0;
  for (let x = 0, a = 0; x <= 256; x++) if (x === 256 || cloth.owner[o + x] !== m) { if (x - a > best) { best = x - a; mid = (x + a) / 2; } a = x + 1; }
  if (best < 9) return null;
  const mids = g.mids ??= {}; mids[m] = mids[m] === undefined ? mid : mids[m] + (mid - mids[m]) * 0.12;
  return g.view.place(mids[m], s);
}
/** Where blue ends in a row of its carpet. */
const border = (g, row) => { const { cloth } = g.sim; let k = 255; while (k > 0 && cloth.owner[row * 256 + k] !== 3) k--; return k ? g.view.place(k + 5, cloth.rows - 1 - row) : null; };
const width = (g) => g.sim.state.houses.map((h) => h.w).sort((a, b) => b - a), first = (g) => g.sim.state.houses.reduce((a, h) => (h.w > a.w ? h : a));

/** The two loose ends of a thread, where and when the loom says it snapped. */
function breaks(g, t, s) {
  const { T } = g, { tension, row } = g.sim.state;
  if (s > 0 && g.tense - tension > 0.2) {
    g.torn = { t, row, ends: [0, 1].map(() => new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: '#eadcbc', roughness: 0.9 }))) };
    for (const o of g.torn.ends) { o.castShadow = true; g.scene.add(o); }
  }
  g.tense = tension;
  if (!g.torn) return;
  const a = t - g.torn.t, q = 1 - Math.exp(-a * 9), w = 0.012 * Math.exp(-a * 3) * Math.sin(a * 30), x = -0.01, low = 1.675 - (row - g.torn.row + g.part) * K, high = 1.815;
  const lay = (o, from, straight, loose) => {
    const at = loose.map((p, i) => new T.Vector3(...p.map((v, j) => from[j] + straight[i][j] + (v - straight[i][j]) * q + (j ? 0 : w * i / 4))));
    o.geometry.dispose(); o.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(at), 48, 0.0032, 8);
  };
  const up = [0, 1, 2, 3, 4, 5].map((i) => [0, i * 0.014, 0]), down = up.map(([, y]) => [0, -y, 0]);
  lay(g.torn.ends[0], [x, low, 0.03], up, [[0, 0, 0], [0.004, 0.022, 0.015], [0.022, 0.03, 0.03], [0.04, 0.012, 0.034], [0.042, -0.016, 0.026], [0.06, -0.034, 0.02]]);
  lay(g.torn.ends[1], [x, high, 0.03], down, [[0, 0, 0], [-0.002, -0.03, 0.006], [-0.012, -0.056, 0.02], [-0.034, -0.056, 0.026], [-0.036, -0.034, 0.02], [-0.022, -0.028, 0.014]]);
}

/** Lays the last finished carpet out on a floor of its own, far from the loom. `turn` 0 is as woven, 1 has its old end on the left. */
const AWAY = 100, ROWS = 510, along = (row) => AWAY + (row + 7 - ROWS / 2 - 7) * K, across = (x) => (108 - x) * K;
async function layOut(g) {
  const { T } = g, { Cloth } = await g.load('cloth.js'), piece = g.piece = Cloth.load(g.sim.state.shed[0]), c = g.view.portrait(piece, 6);
  const plain = (o) => new T.MeshBasicMaterial({ toneMapped: false, ...o }), sheet = (w, h, m, z) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.position.z = z; return o; };
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 16;
  const w = (c.width / 6) * K, h = (c.height / 6) * K, dim = g.win.document.createElement('canvas'), d = dim.getContext('2d');
  dim.width = 256; dim.height = 512; d.filter = 'blur(9px)'; d.fillStyle = '#2b1a10'; d.fillRect(24, 24, 208, 464);
  const floor = g.win.document.createElement('canvas'), f = floor.getContext('2d'); floor.width = floor.height = 512;
  const light = f.createRadialGradient(220, 200, 30, 256, 256, 300); light.addColorStop(0, '#dccbab'); light.addColorStop(1, '#a98e68'); f.fillStyle = light; f.fillRect(0, 0, 512, 512);
  const tex = (el) => { const t = new T.CanvasTexture(el); t.colorSpace = T.SRGBColorSpace; return t; };
  g.carpet = new T.Group(); g.carpet.position.x = AWAY;
  g.carpet.add(sheet(w, h, plain({ map, transparent: true }), 0.01), sheet((w * 256) / 208, (h * 512) / 464, plain({ map: tex(dim), transparent: true, opacity: 0.55 }), 0.004));
  g.stand = new T.Group(); g.stand.add(g.carpet); const ground = sheet(16, 10, plain({ map: tex(floor) }), 0); ground.position.x = AWAY; g.stand.add(ground);
}

export default ({ at, end, beats, duration }) => {
  const shot = (o) => {
    const eye = curve(o.eye), rows = o.rows && curve(o.rows);
    return { steps: 2, ...o, setup: async (g) => { await crew(g); await o.setup?.(g); }, frame: (g, t, s) => { g.eye.splice(0, 8, ...eye(t)); if (rows) weave(g, rows, t, s); else g.h.speed = 1; o.each?.(g, t, s); } };
  };
  const t1 = beats.systems - 0.3, t2 = at('The weaver gets', -0.3), t3 = at('Moths eat', -0.3), t4 = at('And if one', -0.3), t5 = at('When a field', -0.3), t6 = at('Where two', -0.3), t7 = at('And a border', -0.3), t8 = at('The finished', -0.3);
  const read = curve([[at('from the old', -0.1), 30], [end('lost it'), ROWS - 34]]), turn = curve([[at('is a history', 0.1), 0], [at('Read it', -0.1), 1]]);
  const names = { Gold: ['#a3700c', [2], 68, -17], Blue: ['#2c3f7a', [0, 3, 6], 170, -9], Red: ['#a8301d', [4], 330, -9], Striped: ['#7d5a45', [1], 190, 21] };
  return {
    theme: { paper: '#f3e9d4', ink: '#33231a', accent: '#9a2f1e' },
    tugs: [
      { t: at('uses up'), left: 'Spreading', right: 'Dye', value: (g) => (g.sim.state.dyes[1] - 0.42) / 0.28 },
      { t: at('The weaver gets'), left: 'New', right: 'Boring', value: (g) => (first(g).b + 0.35) / 0.8 },
      { t: at('The wide stretch'), left: 'Slack', right: 'Tight', value: (g) => (g.sim.state.tension - 0.25) / 0.5 },
      { t: at('And if one'), left: 'The biggest', right: 'The next two', value: (g) => { const [a, b = 0, c = 0] = width(g); return ((b + c) / (a + b + c) - 0.25) / 0.45; } },
    ],
    found: [
      { t: at('So every empire'), until: at('When a field', 0.9), text: 'empires that rise and fall' },
      { t: at('The finished', 0.2), until: at('Read it', -0.1), text: 'the design of this carpet' },
    ],
    sound: (g) => g.point('pointerdown', 0, 0, { on: g.win.document.body }),
    shots: [
      shot({
        t: 0, query: 'seed=8&warp=11809',
        eye: [[-1, [-0.1, 0.5, 0.56, 0, 1.1, 0, 45, 0]], [at('one row'), [0.14, 1.3, 0.42, 0.25, 1.57, 0, 40, 0]], [at('time', 0.1), [0.15, 1.36, 0.42, 0.24, 1.58, 0, 40, 0]],
          [at('time', 0.9), [0.12, 1.33, 0.78, 0.2, 1.5, 0, 38, 20]], [at('are at war', 0.1), [0.06, 1.2, 1.8, 0.09, 1.28, 0, 34, 80]], [end('at war', 0.3), [0.02, 1.02, 3.5, 0.02, 1.04, 0, 30, 150]], [t1 + 0.5, [0, 0.98, 4.2, 0, 0.98, 0, 30, 170]]],
      }),
      shot({
        t: t1, query: 'seed=20&warp=498', rate: 'Sped up 20 times',
        setup: async (g) => { g.red = (await g.load('wool.js')).dyeColour; g.fresh = g.sim.state.dyes[1]; },
        over(el, t, g) { // the field's own colour, side by side
          if (!el.firstChild) el.innerHTML = ['When it began', 'Now'].map((name) => `<div style="position:absolute;top:232px;width:165px;height:96px;font-weight:600;padding-top:102px">${name}</div>`).join('');
          const a = clamp((t - at('uses up', 0.4)) / 0.4);
          [...el.children].forEach((c, i) => Object.assign(c.style, { opacity: a, left: `${44 + 165 * i}px`, boxShadow: `inset 0 96px rgb(${g.red(1, i ? g.sim.state.dyes[1] : g.fresh)})` }));
        },
        rows: [[t1, 0], [at('and tries'), 14], [at('But a pattern'), 62], [t2 + 0.5, 150]],
        eye: [[t1, [-0.15, 1.2, 2.7, -0.15, 1.2, 0, 30, 170]], [end('widen it'), [-0.3, 1.2, 2.5, -0.3, 1.2, 0, 30, 170]], [at('uses up', 0.6), [-0.95, 1.25, 2.6, -0.95, 1.25, 0, 30, 170]], [t2 + 0.5, [-0.95, 1.28, 2.45, -0.95, 1.28, 0, 30, 170]]],
        pins: [
          { t: at('Each pattern', 0.2), until: at('and tries'), text: 'Blue', to: (g) => held(g, 3, 20), bare: true },
          { t: at('holds a stretch'), until: at('and tries'), text: 'Gold', to: (g) => held(g, 2, 20), bare: true },
          { t: at('and tries', 0.1), until: at('But a pattern', 0.4), text: 'Red spreads', to: (g) => held(g, 4, 8), off: [0, 130] },
          { t: at('uses up', 0.3), until: t2, text: 'Red dye', to: (g) => g.view.place(-27, 24), off: [-10, 130] },
        ],
      }),
      shot({
        t: t2, query: 'seed=6&warp=6073', rate: 'Sped up 15 times',
        rows: [[t2, 0], [at('until one', 0.65), 67], [t3 + 0.5, 86]],
        eye: [[t2, [0, 1.25, 2.6, 0, 1.25, 0, 30, 170]], [at('until one'), [0, 1.52, 1.5, 0, 1.58, 0, 30, 170]], [t3 + 0.5, [0.05, 1.52, 1.3, 0.05, 1.58, 0, 30, 170]]],
        each: breaks,
        pins: [{ t: at('until one', 0.7), until: t3 + 0.3, text: 'Snapped', to: (g) => g.view.place(127, -4), off: [130, -50] }],
      }),
      shot({
        t: t3, query: 'seed=14&warp=5096',
        eye: [[t3 - 1, [-0.82, 0.5, 0.8, -0.82, 0.5, 0, 30, 170]], [t4 + 1, [-0.84, 0.47, 0.56, -0.84, 0.47, 0, 30, 170]]],
        each(g, t) { // one of the loom's moths walks to a hole
          const swarm = g.scene?.children.find((o) => o.geometry?.attributes.aFlap), below = g.sim.cloth.rows - 1, a = (t - t3) / (t4 - t3), k = 57 - 7 * a, r = 96 + 8 * a; if (!swarm) return;
          g.sunk ??= below; g.sunk += (below - g.sunk) * 0.12;
          const m = new g.T.Matrix4().makeRotationZ(0.62 + 0.12 * Math.sin(t * 9)).scale(new g.T.Vector3(0.052, 0.052, 0.052)).setPosition((k - 128) * K, 1.675 - (g.sunk - r) * K, 0.03);
          g.late = () => { swarm.setMatrixAt(0, m); swarm.geometry.attributes.aFlap.array[0] = 0.12 + 0.3 * Math.max(0, Math.sin(t * 5)) ** 6; };
        },
        pins: [{ t: at('Moths eat', 0.4), until: t4 + 0.2, text: 'Moth hole', to: (g) => g.view.place(36, g.sim.cloth.rows - 120), off: [100, -80] }],
      }),
      shot({
        t: t4, query: 'seed=16&warp=6172', rate: 'Sped up 15 times',
        rows: [[t4, 0], [at('the next two'), 30], [end('against it'), 62], [t5 + 0.5, 116]],
        eye: [[t4, [0, 1.0, 4.25, 0, 1.0, 0, 30, 220]], [beats.emerges - 0.3, [0.06, 1.04, 3.95, 0.06, 1.04, 0, 30, 205]], [t5 + 0.5, [0, 1.1, 3.4, 0, 1.1, 0, 30, 0]]],
        pins: [
          { t: at('takes half', -0.2), until: at('the next two'), text: 'Over half', to: (g) => held(g, 2, 24), bare: true },
          { t: at('the next two'), until: at('So every empire', 0.1), text: 'Ally', to: (g) => held(g, 1, 12), bare: true },
          { t: at('the next two', 0.2), until: at('So every empire', 0.1), text: 'Ally', to: (g) => held(g, 4, 8), bare: true },
        ],
      }),
      shot({
        t: t5, query: 'seed=11&warp=342', rate: 'Sped up about 20 times',
        rows: [[t5, 0], [at('something new', -0.5), 13], [t6 + 0.5, 112]],
        eye: [[t5, [-0.2, 1.05, 3.3, -0.2, 1.05, 0, 30, 0]], [t6 + 0.5, [-0.35, 1.15, 2.75, -0.35, 1.15, 0, 30, 0]]],
      }),
      shot({
        t: t6, query: 'seed=1&warp=4430', rate: 'Sped up 20 times',
        rows: [[t6, 0], [at('rivals meet'), 7], [at('a new pattern'), 52], [t7 + 0.5, 86]],
        eye: [[t6, [0, 1.2, 2.7, 0, 1.2, 0, 30, 0]], [t7 + 0.5, [0.05, 1.25, 2.2, 0.05, 1.25, 0, 30, 0]]],
        pins: [
          { t: at('two old rivals'), until: at('made from both', -0.1), text: 'Parent', to: (g) => held(g, 2, 26), bare: true },
          { t: at('rivals meet'), until: at('made from both', -0.1), text: 'Parent', to: (g) => held(g, 1, 26) ?? held(g, 1, 60), bare: true },
          { t: at('a child'), until: t7 + 0.2, text: 'Child', to: (g) => held(g, 3, 8), bare: true },
        ],
      }),
      shot({
        t: t7, query: 'seed=20&warp=354', rate: 'Sped up 20 times',
        rows: [[t7, 0], [t8 + 0.5, 96]],
        eye: [[t7, [-0.1, 1.2, 2.2, -0.1, 1.2, 0, 30, 0]], [t8 + 0.5, [-0.08, 1.24, 1.7, -0.08, 1.24, 0, 30, 0]]],
        pins: [
          { t: at('that stands'), until: at('decorated', 0.4), text: 'Thin at first', to: (g) => border(g, 74), off: [-170, 0] },
          { t: at('a wide'), until: t8 + 0.3, text: 'Wide now', to: (g) => border(g, g.sim.cloth.rows - 12), off: [-170, 30] },
        ],
      }),
      shot({
        t: t8, query: 'seed=20&warp=792', setup: layOut,
        eye: [[t8, [AWAY, 0, 10.6, AWAY, 0, 0, 30, 120]], [at('is a history', 0.1), [AWAY, 0, 10.8, AWAY, 0, 0, 30, 120]], [at('history', 0.1), [AWAY, -0.02, 10.2, AWAY, -0.02, 0, 30, 70]], [at('Read it', 0.1), [AWAY, -0.17, 7.05, AWAY, -0.17, 0, 30, 0]], [at('Here', -0.2), [AWAY, -0.17, 7.05, AWAY, -0.17, 0, 30, 0]],
          [at('opens inside'), [along(150), -0.9, 3.1, along(150), 0.12, 0, 30, 0]], [at('then red'), [along(200), -0.9, 3.0, along(200), 0.12, 0, 30, 0]], [at('until the weaver'), [along(330), -0.9, 3.1, along(330), 0.12, 0, 30, 0]], [at('tires of it'), [along(385), -0.9, 3.3, along(385), 0.08, 0, 30, 0]], [duration + 0.6, [AWAY, -0.4, 6.9, AWAY, 0, 0, 30, 0]]],
        each: (g, t) => { if (g.scene && !g.stand.parent) g.scene.add(g.stand); g.carpet.rotation.z = (-Math.PI / 2) * turn(t); },
        pins: [
          { t: at('Read it', 0.1), until: at('Here', -0.2), text: 'Old end', to: (g) => g.spot(along(-9), 0), off: [-62, 0], bare: true },
          { t: at('Read it', 0.1), until: at('Here', -0.2), text: 'New end', to: (g) => g.spot(along(519), 0), off: [62, 0], bare: true },
          { t: at('blue opens'), until: at('then red', 0.2), text: 'Blue opens', to: (g) => g.spot(along(51), across(59)), off: [-20, 110] },
          { t: at('then red', 0.1), until: at('until the weaver', 0.2), text: 'Red opens', to: (g) => g.spot(along(223), across(59)), off: [-60, 120] },
          { t: at('until the weaver', 0.2), until: duration, text: 'Red gives way', to: (g) => g.spot(along(398), across(58)), off: [-60, 130] },
        ],
        over(el, t, g) {
          if (!el.firstChild) el.innerHTML = '<svg width="1280" height="720" style="position:absolute;font:600 18px Schibsted" fill="#33231a"></svg>';
          const svg = el.firstChild, a = clamp((t - at('Read it', 0.1)) / 0.4) * clamp((at('Here', 0.1) - t) / 0.4); svg.style.opacity = a; if (!a) return;
          const x = (r) => g.spot(along(r), 0)[0], y0 = 704, y = (v) => y0 - v * 160, now = read(t);
          g.shares ??= Object.entries(names).map(([name, [color, ids, tag, dy]]) => {
            const row = Array.from({ length: ROWS }, (_, r) => { let n = 0; for (let k = 0; k < 256; k++) if (ids.includes(g.piece.owner[r * 256 + k])) n++; return n / 216; });
            const soft = row.map((_, r) => { let sum = 0, n = 0; for (let i = Math.max(0, r - 5); i <= Math.min(ROWS - 1, r + 5); i++) { sum += row[i]; n++; } return sum / n; });
            return { name, color, tag, dy, soft };
          });
          const line = x(now).toFixed(1), top = g.spot(0, 1.36)[1], [left, mid] = g.spot(along(-9), -1.6);
          svg.innerHTML = `<text x="${left - 8}" y="${mid + 28}" text-anchor="end">Share of</text><text x="${left - 8}" y="${mid + 50}" text-anchor="end">the loom</text>${g.shares.map(({ name, color, tag, dy, soft }) => `<path fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" d="M${soft.map((v, r) => [x(r).toFixed(1), y(v).toFixed(1)].join()).filter((_, r) => r >= 30 && r <= now && r % 3 === 0).join('L')}"/><text x="${x(tag)}" y="${y(soft[tag]) + dy}" text-anchor="middle" fill="${color}" opacity="${clamp((now - tag) / 12)}">${name}</text>`).join('')}<path stroke="#33231a" stroke-width="2.5" d="M${line},${top}V${y0}"/>`;
        },
      }),
    ],
  };
};
