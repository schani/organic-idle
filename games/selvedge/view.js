// Draws the workshop. Reads the sim, never writes to it.
import * as THREE from 'three';
import { makeRng } from '../../shared/rng.js';
import { Cloth, W } from './cloth.js';
import { nameOf } from './motif.js';
import { ROW_TICKS, BOUND, meta } from './sim.js';
import { ClothMesh, dyeColour, portrait, extent, K, TUBE } from './wool.js';
import { light, daylight, patch, CLIMATE, NOON } from './light.js';
import { createStill } from './still.js';
import { lavenderGeometry, mulberryGeometry } from './room.js';
import { homeRoom } from './room-home.js';
import { ikatRoom } from './room-ikat.js';
import { roundRoom } from './room-round.js';

const ROOMS = { home: homeRoom, ikat: ikatRoom, round: roundRoom };
const HALF = (W * K) / 2, D = 5.4;
const HEAD = { home: [-3, 3.5], ikat: [-9, 3.5] }; // rows about the working edge that change all the time
const ease = (t) => t * t * (3 - 2 * t);
const sat = (t) => Math.min(1, Math.max(0, t));

export function createView(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 30), rng = makeRng(12);

  const sunLight = new THREE.DirectionalLight(0xffffff, 4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const sky = new THREE.HemisphereLight(0xffffff, 0xb08d66, 1.55), lamp = new THREE.PointLight(0xffa552, 0, 9, 1.4);
  scene.add(sunLight, sunLight.target, sky, lamp);
  const mirrors = {}, still = createStill(gl, scene, cam, sunLight, lamp);

  // ----- chalk: who holds what, and which way each border leans -----
  const LONG = 2560, slate = document.createElement('canvas'), chalk = { row: -1 };
  slate.width = LONG; slate.height = 128;
  chalk.tex = new THREE.CanvasTexture(slate); chalk.tex.colorSpace = THREE.SRGBColorSpace; chalk.tex.anisotropy = 8; chalk.tex.wrapS = THREE.RepeatWrapping;
  chalk.mat = patch(new THREE.MeshStandardMaterial({ map: chalk.tex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), {
    key: 'chalk', colour: 'diffuseColor.a *= mix(.55, 1., smoothstep(.15, .5, vn(vWP.xy * vec2(190., 240.)) * .7 + vn(vWP.xy * vec2(60., 300.)) * .5));',
  });
  document.fonts?.load('90px "Reenie Beanie"').then(() => { chalk.row = -1; }, () => {});
  function write(sim) {
    const c = sim.cloth, n = c.ring ? c.field : W, k = LONG / n, g = slate.getContext('2d'), size = L.tall ? 116 : 96, turns = c.ring ? [-LONG, 0, LONG] : [0], thin = c.ring ? (L.beamR * 1.84 * LONG) / (128 * 2 * Math.PI * TUBE.r) : 1; // the band is longer than the slate
    g.clearRect(0, 0, LONG, 128); g.fillStyle = g.strokeStyle = '#fff6e4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
    const pushes = sim.pushes();
    for (const o of turns) {
      for (const q of sim.seats()) {
        const h = sim.state.houses.find((z) => z.m === q.m), name = nameOf(c.motifs[q.m].g), a = (c.side + q.from) * k + 54 * thin, b = (c.side + q.to) * k - 54 * thin;
        g.font = `${size}px "Reenie Beanie", cursive`;
        const w = g.measureText(name).width * thin, f = Math.min(1, (b - a) / w);
        if (f < 0.62) continue;
        g.globalAlpha = h ? 1 - 0.5 * sat(h.b / 1.1) : 1; g.lineWidth = 3.5;
        g.save(); g.translate((a + b) / 2 + o, 66); g.scale(f * thin, 0.6 + 0.4 * f); g.fillText(name, 0, 0); g.strokeText(name, 0, 0); g.restore();
      }
      g.globalAlpha = 0.9;
      for (const p of pushes) {
        const m = p.dir ? p.force : 0;
        g.save(); g.translate(p.x * W * k + o, 0); g.scale(thin, 1); g.lineWidth = 6; g.beginPath();
        if (!m) { g.moveTo(-5, 42); g.lineTo(-4, 90); g.moveTo(6, 40); g.lineTo(5, 88); }
        for (let i = 0; i < m; i++) { const x = p.dir * (i - (m - 1) / 2) * 15; g.moveTo(x - p.dir * 8, 47); g.lineTo(x + p.dir * 7, 66); g.lineTo(x - p.dir * 7, 86); }
        g.stroke(); g.restore();
      }
    }
    g.globalAlpha = 1;
    chalk.tex.needsUpdate = true;
  }

  // ----- what hangs above the work: lavender, or mulberry for the silkworms -----
  const herb = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { key: 'plain' }), hung = {};
  const bunches = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(undefined, herb.clone()); patch(m.material, { key: 'plain' }); m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m; });

  // ----- moths -----
  const { moths, flutter, fly } = mothSwarm(rng, () => ({ edge, L }));
  scene.add(moths);

  // ----- layout: the window onto the cloth plane is in room units, so picking is linear -----
  const size = { w: 1, h: 1 }, L = {}, rooms = {};
  const frame = { x: 0, y: 1, h: 2.4 }, want = { zoom: 1, x: 0, y: 0 }, at = { zoom: 1, x: 0, y: 0 };
  let world = '', room = null, cloth = null, below = [], edge = 0, top = 0, unit = K;
  const eye = () => frame.y + 0.75;
  const kit = {
    L, size, chalk, rng, HALF, K, wake: still.wake, touch: still.touch,
    /** Puts o where it shows at (x, y) of the picture when standing z in front of the cloth. */
    stand: (o, x, y, z) => o.position.set((x * (D - z)) / D, eye() - ((eye() - y) * (D - z)) / D, z),
  };
  function enter(w) {
    world = w;
    if (room) scene.remove(room.group);
    room = rooms[w] ??= ROOMS[w](kit);
    scene.add(room.group);
    scene.background.set(CLIMATE[w].wall); sky.groundColor.set(CLIMATE[w].bounce);
    scene.environment = mirrors[w] ??= reflections(gl, w); scene.environmentIntensity = w === 'round' ? 0.3 : 0.42;
    moths.material.color.setRGB(...(w === 'ikat' ? [2.1, 2.5, 3.2] : [1, 1, 1]));
    for (const m of bunches) m.geometry = hung[w === 'ikat'] ??= w === 'ikat' ? mulberryGeometry(rng) : lavenderGeometry(rng);
    unit = w === 'round' ? TUBE.row : K;
    Object.assign(want, { zoom: 1, x: 0, y: 0 }); Object.assign(at, want);
    layout();
  }
  function layout() {
    const a = size.w / size.h;
    L.tall = a < 1.15;
    room.layout(a);
    L.topEdge = L.bottom + L.h; L.rows = Math.floor(L.rest / unit);
    chalk.row = -1;
    frame.h = L.h; frame.y = L.bottom + L.h / 2;
    sunLight.target.position.set(0, L.h / 2 - 0.2, 0);
    const c = sunLight.shadow.camera;
    c.left = -2.4; c.right = 2.4; c.top = L.h / 2 + 0.7; c.bottom = -L.h / 2 - 0.7; c.near = 0.1; c.far = 14;
    c.updateProjectionMatrix();
    room.build();
    still.wake(room.group, false); for (const o of room.alive) still.wake(o, true);
    still.clear();
  }
  let share = 1; // of the full resolution
  function resize() {
    size.w = innerWidth; size.h = innerHeight;
    gl.setPixelRatio(Math.min(devicePixelRatio, 2) * share);
    gl.setSize(size.w, size.h, false);
    still.resize(canvas.width, canvas.height);
    if (room) layout();
  }
  addEventListener('resize', resize);

  function aim() {
    const h = frame.h / at.zoom, w = (h * size.w) / size.h, cx = frame.x + at.x, cy = frame.y + at.y, n = 0.5;
    cam.position.set(cx * 0.25, eye(), D);
    cam.rotation.set(0, 0, 0);
    cam.updateMatrixWorld();
    const k = n / D, l = cx - w / 2 - cam.position.x, t = cy + h / 2 - eye();
    cam.projectionMatrix.makePerspective(l * k, (l + w) * k, t * k, (t - h) * k, n, 30);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    view.window = { x0: cx - w / 2, y1: cy + h / 2, w, h };
  }
  const onScreen = (v) => { v.project(cam); return [((v.x + 1) / 2) * size.w, ((1 - v.y) / 2) * size.h]; };
  const spots = new THREE.Vector3(), own = new THREE.Matrix4();

  function hangCloth(s, c) {
    const shed = s.shed ?? [];
    if (cloth && shed[0] === cloth.cloth.save()) { cloth.touch(); below.unshift(cloth); }
    else { for (const o of [cloth, ...below]) o?.dispose(); below = shed.map((t) => new ClothMesh(Cloth.load(t))); }
    while (below.length > 2) below.pop().dispose();
    for (const o of below) { o.u.uOld.value = 1; o.u.uRows.value = o.cloth.rows; scene.add(...o.all); }
    cloth = new ClothMesh(c); cloth.rows = -1; scene.add(...cloth.all);
    still.bolt.spoil();
  }

  const view = {
    beat: 0, shown: 0, moths: 0, layout: L, window: null, size, want, extent,
    /** Rows of dyed warp above the shuttle. */
    get ahead() { return world === 'ikat' ? BOUND : 0; },
    /** The row at the working edge. */
    get top() { return top; },
    portrait: (c, scale) => portrait(gl, typeof c === 'string' ? Cloth.load(c) : c, scale),
    /** Screen point → place on the cloth. s is rows below the working edge. */
    pick(px, py) {
      const q = view.window, x = q.x0 + (px / size.w) * q.w, y = q.y1 - (py / size.h) * q.h;
      const p = room.hit ? room.hit(x, y, cam.position, edge) : { k: x / K + W / 2, s: (edge - y) / K, y };
      return { x, py: y, ...p, u: Math.floor(p.k) / (W - 1) };
    },
    /** Knot and rows below the edge → screen point. */
    place(k, s = 0) { return onScreen(room.point ? room.point(k, s, edge, spots) : spots.set((k - W / 2) * K, edge - s * K, 0)); },
    zone(p) {
      if (p.u < 0 || p.u > 1) return 'room';
      if (room.zone) return room.zone(p, view);
      return p.y > L.beam - L.beamR ? 'beam' : p.y > L.beam - L.beamR - 0.125 ? 'rod' : p.s < -0.5 - view.ahead ? 'warp' : p.s < view.shown ? 'cloth' : 'room';
    },
    zoomTo(z, px, py) {
      const nz = Math.min(7, Math.max(1, z)), q = view.window;
      const wx = q.x0 + (px / size.w) * q.w, wy = q.y1 - (py / size.h) * q.h, h = frame.h / nz, w = (h * size.w) / size.h;
      want.zoom = nz;
      want.x = wx - (px / size.w - 0.5) * w - frame.x; want.y = wy + (py / size.h - 0.5) * h - frame.y;
      view.clampPan();
    },
    pan(dx, dy) {
      if (room.spin) room.spin(dx * view.window.w / size.w); else want.x -= dx * view.window.w / size.w;
      want.y += dy * view.window.h / size.h; view.clampPan();
    },
    clampPan() {
      const h = frame.h / want.zoom, w = (h * size.w) / size.h, W0 = (frame.h * size.w) / size.h;
      const mx = (W0 - w) / 2, my = (frame.h - h) / 2;
      want.x = Math.min(mx, Math.max(-mx, want.x)); want.y = Math.min(my, Math.max(-my, want.y));
    },
    stir(d) { room.stir(d); },
    /** The dye whose store is under the pointer; 8 for the undyed one. */
    dyeAt(px, py) {
      let best = -1, near = 1e9;
      for (const [d, x, y, r] of room.stores(onScreen)) { const q = Math.hypot(px - x, (py - y) * 1.1) / r; if (q < 1.05 && q < near) { near = q; best = d; } }
      if (best < 0) { const p = view.pick(px, py); best = room.hankAt?.(p.x, p.py) ?? -1; }
      return best < 0 ? 0 : best || 8;
    },
    dyeSpot(d) { const q = room.stores(onScreen).find((o) => o[0] === d) ?? [d, 80, 200, 20]; return [q[1], q[2], q[3]]; },
    mothAt(px, py) {
      return fly.some((m, i) => { if (i >= view.moths) return false; const [x, y] = onScreen(spots.set(m.x, m.y, m.z)); return Math.hypot(x - px, y - py) < 16 * at.zoom ** 0.5; });
    },
    /** Left and right edge of the work on the screen. */
    edges: () => (world === 'round' ? [-1, 1].map((x) => onScreen(spots.set(x * TUBE.r, edge, -TUBE.r))[0]) : [0, W].map((k) => view.place(k)[0])),
    get front() { return room.front; },
    away: (k) => (room.away ? room.away(k) : 0),
    pluck(k, both = false) { room.pluck(k, both ? (cloth.cloth.ring ? cloth.cloth.field : W) - 1 - k : -99); },
    hover(k) { room.hover(k); },
    /** Holds a turning tube still while someone is reading a ticket. */
    still: false,
    /** Nothing of the room shows. */
    covered: false,

    draw(sim, { dt, alpha, now }, { quality = 1, speed = 1 } = {}) {
      if (quality !== share) { share = quality; resize(); }
      const s = sim.state, c = sim.cloth;
      if (sim.world !== world) enter(sim.world);
      if (!cloth || cloth.cloth !== c) hangCloth(s, c);
      if (cloth.rows !== c.rows || cloth.holes !== c.holes.length) {
        still.bolt.spoil(cloth.holes === c.holes.length ? c.rows - 27 : -Infinity); // the last rows still settle
        cloth.rows = c.rows; cloth.holes = c.holes.length; cloth.touch();
      }

      // one row a second
      const phase = sat((((s.t - 1) % ROW_TICKS) + alpha) / ROW_TICKS), ring = c.ring;
      view.moths = Math.round(s.moths * 18);
      const tie = ring ? phase : sat(phase / 0.66), beat = ring ? phase : phase < 0.86 ? 0 : ease(sat((phase - 0.86) / 0.05));
      top = c.rows - 1 + beat - view.ahead;
      const total = top + below.reduce((n, o) => n + o.cloth.rows, 0);
      edge = ring ? L.rest : Math.min(L.rest, L.tan + 0.02 + total * K);
      view.beat = beat; view.shown = (edge - (ring ? L.bottom - 0.1 : L.tan)) / unit;
      const span = view.shown + 45, wound = Math.max(0, total - (edge - L.tan) / unit), R = Math.sqrt(0.1 ** 2 + (Math.min(1500, wound) * K * 0.012) / Math.PI);
      let over = top;
      for (const o of [cloth, ...below]) {
        const u = o.u, from = o === cloth ? -3 - view.ahead : over - 0.5;
        if (o !== cloth) over += o.cloth.rows;
        u.uEdge.value = edge; u.uTan.value = L.tan; u.uRoll.value = R; u.uTense.value = s.tension; u.uFront.value = room.front ?? 0;
        u.uSweep.value = ring ? tie : tie * 1.02; u.uDir.value = c.rows % 2 ? 1 : -1; u.uLoose.value = 1 - beat;
        u.uFrom.value = from; u.uTop.value = over; u.uSpan.value = Math.min(over, span) - from;
      }
      cloth.u.uRows.value = c.rows;

      const e = 1 - Math.exp(-dt * 9);
      for (const k of ['zoom', 'x', 'y']) at[k] = Math.abs(want[k] - at[k]) < 3e-4 ? want[k] : at[k] + (want[k] - at[k]) * e;
      aim();

      const day = daylight(s.t / meta.ticksPerSecond + 200, world);
      light.uNow.value = now;
      sky.color.setRGB(...day.sky);
      lamp.color.set(world === 'round' ? 0xffc88c : 0xffa552); lamp.position.set(...(room.lamp ?? [1.9, L.rest * 0.9, 1.6]));

      for (const o of room.dyes) {
        const D = o.d ? Math.min(1.2, s.dyes[o.d]) : 1;
        const open = s.open.includes(o.d); o.turned = open !== o.open; o.open = open; o.pouring = Math.abs(D - o.level) > 0.02; o.stir.value *= Math.exp(-dt * 0.9);
        o.level += (D - o.level) * (1 - Math.exp(-dt * 2));
        const [r, g, b] = dyeColour(o.d, o.d ? o.level * 1.1 + 0.05 : 1, world);
        o.wool.value.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); o.bath.value.setRGB((r / 255) * 0.8, (g / 255) * 0.8, (b / 255) * 0.8, THREE.SRGBColorSpace);
      }
      room.draw({ s, c, dt, now, phase, tie, beat, edge, R, dir: c.rows % 2 ? 1 : -1, still: view.still, painted: Math.min(L.beam - 0.2, edge + (view.ahead + 1 - beat) * K) });
      for (const o of room.dyes) if (o.turned) for (const q of [o.vat, o.hank, o.set]) if (q) still.touch(q);
      flutter(view.moths, dt, now, s.herbs);

      bunches.forEach((m, i) => {
        const h = s.herbs[i]; m.visible = !!h;
        if (!h) return;
        const dry = 1 - sat((h.until - s.row) / 900);
        room.hook(h.x, m.position); m.visible = m.position.z > -0.6; m.rotation.set(0.05, i * 2, 0.05 * Math.sin(now * 0.8 + i));
        m.material.color.setRGB(1 + dry * 0.5, 1 + dry * 0.35, 1 - dry * 0.45);
      });
      if (view.covered) return;
      if (chalk.row !== s.row) { chalk.row = s.row; write(sim); }

      const mine = own.copy(cam.projectionMatrix);
      scene.updateMatrixWorld(); cam.updateMatrixWorld();
      const theirs = !cam.projectionMatrix.equals(mine), rest = !ring && !theirs && !still.moved(); // theirs: someone else holds the camera
      const [up, down] = HEAD[world] ?? [], bend = Math.max(down, (edge - L.tan) / K - 3);
      for (const o of [cloth, ...below]) if (rest) { o.cut(o.mesh, up, down); o.cut(o.tail, bend); } else { o.cut(o.mesh); if (o.tail) o.tail.visible = false; }
      const pace = Math.max(1, speed), q = view.window, above = (edge - q.y1) / K, low = Math.min(bend, above + q.h / K);
      still.draw({
        pace, sharp: theirs, day: day.sun, best: NOON.map((v, i) => v * CLIMATE[world].sun[i]), glow: day.lamp * (world === 'round' ? 5 : 9), flicker: 1 + 0.03 * Math.sin(now * 11) + 0.02 * Math.sin(now * 17.3),
        cloth: rest && [[[Math.max(down, above), low], [Math.max(-view.ahead - 3, above), Math.min(up, low)]].filter(([a, b]) => b > a), { top, edge, unit, half: HALF, pace, rows: Math.min(q.h, L.beam - L.tan) / K }],
      });
    },
  };
  resize();
  return view;
}

function mothSwarm(rng, where) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 0, -0.5, 0, -1, 0.5, 0, -1, -0.5, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0], 2));
  geo.setIndex([0, 1, 2, 2, 1, 3, 4, 6, 5, 5, 6, 7]); geo.computeVertexNormals();
  const wing = document.createElement('canvas'); wing.width = wing.height = 128;
  {
    const c = wing.getContext('2d'), g = c.createLinearGradient(0, 0, 128, 40);
    const shape = (pts, fill) => { c.fillStyle = fill; c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) c.quadraticCurveTo(...pts[i], ...pts[i + 1]); c.fill(); };
    shape([[2, 58], [70, 50], [86, 92], [70, 126], [30, 112], [10, 100], [2, 74]], '#a98a5e');
    g.addColorStop(0, '#8a6a42'); g.addColorStop(0.55, '#c2a271'); g.addColorStop(1, '#7d5c37');
    shape([[2, 30], [58, 4], [122, 22], [118, 60], [72, 80], [30, 82], [2, 62]], g);
    c.strokeStyle = 'rgba(70,46,24,.45)'; c.lineWidth = 2.2;
    for (const k of [0.45, 0.68, 0.86]) { c.beginPath(); c.moveTo(8 + 112 * k, 14 + 6 * k); c.quadraticCurveTo(96 * k, 44, 78 * k, 76); c.stroke(); }
    c.fillStyle = '#4b321c'; c.beginPath(); c.ellipse(90, 38, 4.5, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#6d4e2c'; c.beginPath(); c.ellipse(0, 54, 9, 30, 0, 0, 7); c.fill();
    c.fillStyle = '#523619'; c.beginPath(); c.ellipse(0, 26, 7, 8, 0, 0, 7); c.fill();
    c.strokeStyle = '#523619'; c.lineWidth = 2; c.beginPath(); c.moveTo(2, 22); c.quadraticCurveTo(12, 6, 24, 2); c.stroke();
  }
  const tex = new THREE.CanvasTexture(wing); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: tex, alphaTest: 0.4 }), {
    key: 'moth', vertHead: 'attribute float aFlap;',
    vert: 'float fl = aFlap; transformed.z += abs(position.x) * fl; transformed.x *= sqrt(max(.05, 1. - fl * fl * .8));',
  });
  const N = 14, flap = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aFlap', flap);
  const moths = new THREE.InstancedMesh(geo, mat, N); moths.castShadow = true; moths.frustumCulled = false;
  const fly = Array.from({ length: N }, () => ({ a: rng.next() * 9, b: rng.next() * 9, r: rng.range(0.6, 1.4), rest: 0, x: 0, y: 1, z: 0.3, tx: 0, ty: 1, size: rng.range(0.042, 0.058) }));
  const dummy = new THREE.Object3D();
  function flutter(n, dt, now, herbs) {
    const { edge, L } = where();
    fly.forEach((m, i) => {
      m.rest -= dt;
      if (m.rest < -m.r * 5) { m.rest = rng.range(1.5, 6); m.tx = rng.range(-1, 1) * (L.reach ?? HALF * 0.95); m.ty = rng.range(0.1, Math.max(0.2, edge)); }
      const landed = m.rest > 0 && Math.hypot(m.x - m.tx, m.y - m.ty) < 0.04;
      const gx = m.rest > 0 ? m.tx : Math.sin(now * 0.31 * m.r + m.a) * 1.7, gy = m.rest > 0 ? m.ty : L.rest * 0.55 + Math.sin(now * 0.43 * m.r + m.b) * L.rest * 0.55;
      if (!landed) {
        const k = 1 - Math.exp(-dt * 1.3);
        m.x += (gx - m.x) * k + Math.sin(now * 9 + m.a * 5) * 0.004; m.y += (gy - m.y) * k + Math.sin(now * 11 + m.b * 5) * 0.005;
        for (const h of herbs) { const dx = m.x - (h.x - 0.5) * 2 * HALF; if (Math.abs(dx) < 0.4) m.x += Math.sign(dx || 1) * dt * 0.7; }
      }
      m.z += ((landed ? 0.03 : 0.16 + 0.1 * Math.sin(now * m.r + m.a)) - m.z) * (1 - Math.exp(-dt * 4));
      flap.array[i] = landed ? 0.12 : 0.55 + 0.42 * Math.sin(now * 38 + m.a * 7);
      dummy.position.set(m.x, m.y, m.z); dummy.rotation.set(landed ? 0 : -0.5, 0, landed ? m.a : Math.sin(now * 2.1 + m.a) * 0.9); dummy.scale.setScalar(i < n ? m.size : 0.0001); dummy.updateMatrix();
      moths.setMatrixAt(i, dummy.matrix);
    });
    moths.instanceMatrix.needsUpdate = true; flap.needsUpdate = true;
  }
  return { moths, flutter, fly };
}

/** What metal, glaze and dye water reflect. */
function reflections(gl, world) {
  const [walls, glass, power, far, ceiling] = { home: [0xb59b7c, 0xeaf2ff, 14, 0xd9b98c, 0xe2d3b8], ikat: [0xd8d2c4, 0xf4f8ff, 18, 0xe9dcc0, 0x86a05e], round: [0x2b3a40, 0xb9cde4, 9, 0xe08a3c, 0x20282c] }[world];
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), new THREE.MeshBasicMaterial({ color: walls, side: THREE.BackSide }));
  s.add(box);
  const pane = (x, y, z, w, h, ry, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; s.add(m); };
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) pane(-4.8, 0.2 + j * 1.15, 0.6 + i * 1.35, 1.2, 1.0, Math.PI / 2, glass, power);
  if (world === 'round') pane(3.6, 1.2, 1.5, 0.8, 1.2, -Math.PI / 2, 0xffb060, 22);
  pane(4.8, 0.5, 0, 6, 5, -Math.PI / 2, far, 0.9);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: ceiling })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.9; s.add(ceil);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
}
