// Draws the workshop. Reads the sim, never writes to it.
import * as THREE from 'three';
import { makeRng } from '../../shared/rng.js';
import { Cloth, W, FIELD } from './cloth.js';
import { BAND, nameOf } from './motif.js';
import { ROW_TICKS, meta } from './sim.js';
import { ClothMesh, warpMesh, dyeColour, portrait, K } from './wool.js';
import { light, daylight, patch } from './light.js';
import { plaster, wood, copper, yarn, liquid, skeinGeometry, potGeometry, lavenderGeometry, timber } from './room.js';

const ROW_SECONDS = ROW_TICKS / meta.ticksPerSecond;
const HALF = (W * K) / 2;
const ease = (t) => t * t * (3 - 2 * t);
const sat = (t) => Math.min(1, Math.max(0, t));

export function createView(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = 1;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcdbfa6);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 30);
  const rng = makeRng(12);

  // ----- light -----
  const sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.radius = 5; sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.012;
  const sky = new THREE.HemisphereLight(0xffffff, 0xb08d66, 1);
  const lamp = new THREE.PointLight(0xffa552, 0, 9, 1.4);
  scene.add(sunLight, sunLight.target, sky, lamp);
  scene.environment = roomEnvironment(gl);
  scene.environmentIntensity = 0.42;

  // ----- room -----
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), plaster());
  wall.position.z = -0.62; wall.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), wood('x', [0.33, 0.235, 0.155], 4));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(wall, floor);

  const loom = new THREE.Group();
  scene.add(loom);
  const warp = warpMesh();
  let cloth = null, below = [];
  const parts = {};
  const L = {}; // current layout

  // ----- chalk on the beam: who holds what, and which way each border leans -----
  const slate = document.createElement('canvas'), chalk = { mesh: null, row: -1, key: '' };
  slate.width = 2560; slate.height = 128;
  const chalkTex = new THREE.CanvasTexture(slate); chalkTex.colorSpace = THREE.SRGBColorSpace; chalkTex.anisotropy = 8;
  chalk.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), patch(new THREE.MeshStandardMaterial({ map: chalkTex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), {
    key: 'chalk', colour: 'diffuseColor.a *= mix(.55, 1., smoothstep(.15, .5, vn(vWP.xy * vec2(190., 240.)) * .7 + vn(vWP.xy * vec2(60., 300.)) * .5));',
  }));
  chalk.mesh.receiveShadow = true;
  document.fonts?.load('90px "Reenie Beanie"').then(() => { chalk.row = -1; }, () => {});
  function write(sim) {
    const c = sim.cloth, k = 2560 / W, g = slate.getContext('2d'), size = L.tall ? 112 : 100;
    g.clearRect(0, 0, 2560, 128); g.fillStyle = g.strokeStyle = '#fff6e4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
    const x = (i) => BAND + (i < 0 ? 0 : i < c.fronts.length ? c.fronts[i].x : FIELD);
    c.seats.forEach((q, i) => {
      const a = x(i - 1) * k + 34, b = x(i) * k - 34, h = sim.state.houses.find((o) => o.m === q.m), name = nameOf(c.motifs[q.m].g);
      g.font = `${size}px "Reenie Beanie", cursive`;
      const w = g.measureText(name).width, f = Math.min(1, (b - a) / w);
      if (f < 0.55) return;
      g.globalAlpha = h ? 1 - 0.5 * sat(h.b / 1.1) : 1; g.lineWidth = 3.5;
      g.save(); g.translate((a + b) / 2, 66); g.scale(f, 0.55 + 0.45 * f); g.fillText(name, 0, 0); g.strokeText(name, 0, 0); g.restore();
    });
    g.globalAlpha = 1;
    for (const p of sim.pushes()) {
      const cx = p.x * 2560, n = p.dir ? 4 - Math.min(3, p.every) : 0;
      g.lineWidth = 7; g.beginPath();
      if (!p.dir) { g.moveTo(cx - 6, 40); g.lineTo(cx - 5, 92); g.moveTo(cx + 7, 38); g.lineTo(cx + 6, 90); }
      for (let i = 0; i < n; i++) { const o = cx + p.dir * ((i - (n - 1) / 2) * 17); g.moveTo(o - p.dir * 9, 44); g.lineTo(o + p.dir * 9, 66); g.lineTo(o - p.dir * 8, 89); }
      g.stroke();
    }
    chalkTex.needsUpdate = true;
  }

  // ----- lavender -----
  const bunchGeo = lavenderGeometry(rng), bunches = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(bunchGeo, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { key: 'plain' }));
    m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m;
  });

  function build(tall) {
    loom.clear();
    const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; loom.add(o); return o; };
    const w1 = wood('y', [0.255, 0.165, 0.10], 1), w2 = wood('x', [0.285, 0.185, 0.115], 2), w3 = wood('x', [0.42, 0.30, 0.19], 3);
    const H = L.top - L.floor + 0.1;
    for (const s of [-1, 1]) {
      const post = add(timber(0.13, H, 0.16, 0.02, s + 2), w1, s * (HALF + 0.12), L.floor, -0.09);
      post.castShadow = true;
      for (const y of [L.tan + 0.02, L.beam]) add(new THREE.CylinderGeometry(0.036, 0.04, 0.13, 14).rotateX(Math.PI / 2), w3, s * (HALF + 0.12), y, 0.03);
    }
    const R = L.beamR;
    add(new THREE.CylinderGeometry(R, R, 2 * HALF + 0.5, 36).rotateZ(Math.PI / 2), w2, 0, L.beam, -R + 0.016);
    chalk.mesh.geometry.dispose(); chalk.mesh.geometry = new THREE.PlaneGeometry(2 * HALF, 1.9 * R, 1, 16);
    { const a = chalk.mesh.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sqrt(R * R - a.getY(i) ** 2) + 0.0012); chalk.mesh.geometry.computeVertexNormals(); }
    chalk.mesh.position.set(0, L.beam, -R + 0.016); loom.add(chalk.mesh);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(R + 0.013, R + 0.013, 0.07, 28).rotateZ(Math.PI / 2), w2, s * (HALF + 0.22), L.beam, -R + 0.016);
    parts.roll = add(new THREE.CylinderGeometry(1, 1, 2 * HALF + 0.03, 40, 1).rotateZ(Math.PI / 2), w2, 0, L.tan, -0.12);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 24).rotateZ(Math.PI / 2), w3, s * (HALF + 0.07), L.tan, -0.12);
    // lease rods through the warp
    parts.rod = add(new THREE.CylinderGeometry(0.014, 0.014, 2 * HALF + 0.16, 12).rotateZ(Math.PI / 2), w3, 0, L.beam - R - 0.068, 0.0);
    parts.rod2 = add(new THREE.CylinderGeometry(0.011, 0.011, 2 * HALF + 0.12, 12).rotateZ(Math.PI / 2), w3, 0, L.beam - R - 0.108, -0.02);
    // the beater
    const batten = parts.batten = new THREE.Group();
    const bar = new THREE.Mesh(timber(0.052, 2 * HALF + 0.14, 0.04, 0.012, 5).rotateZ(Math.PI / 2), wood('x', [0.34, 0.205, 0.115], 6));
    bar.position.set(HALF + 0.07, 0.085, 0.045);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 2 * HALF + 0.05, 8).rotateZ(Math.PI / 2), w3);
    lip.position.set(0, 0.004, 0.03);
    const reed = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0032, 0.07, 0.012), new THREE.MeshStandardMaterial({ color: 0x8a6a3c, roughness: 0.5 }), 128);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 128; i++) reed.setMatrixAt(i, m4.makeTranslation(-HALF + (i + 0.5) * 2 * K, 0.035, 0.035));
    batten.add(bar, lip, reed);
    batten.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    loom.add(batten, warp.mesh);
  }

  // ----- dyes: a vat and a hank for each -----
  const dyeStand = new THREE.Group(), hankGeo = [skeinGeometry(rng), skeinGeometry(rng)], potGeo = potGeometry(), discGeo = new THREE.CircleGeometry(0.153, 48).rotateX(-Math.PI / 2);
  scene.add(dyeStand);
  const pots = [copper(0), copper(0.18)], dyes = [];
  const pole = new THREE.Group();
  scene.add(pole);
  for (let d = 0; d < 8; d++) {
    const o = { d, colour: { value: new THREE.Color() }, stir: { value: 0 }, glow: 0 };
    if (d) {
      o.vat = new THREE.Group();
      const pot = new THREE.Mesh(potGeo, pots[d % 2]);
      pot.rotation.y = d * 1.7; pot.castShadow = pot.receiveShadow = true;
      o.pool = new THREE.Mesh(discGeo, liquid({ uDye: o.colour, uStir: o.stir })); o.pool.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 24), pots[1]);
      ring.position.set(0, 0.125, 0.168); ring.rotation.x = 0.25;
      const lug = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), pots[1]); lug.position.set(0, 0.168, 0.164);
      o.vat.add(pot, o.pool, ring, lug);
      o.stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.011, 0.42, 9), wood('y', [0.40, 0.29, 0.19], 7)); o.stick.castShadow = true;
      o.vat.add(o.stick);
      dyeStand.add(o.vat);
    }
    o.wool = { value: new THREE.Color() };
    o.hank = new THREE.Mesh(hankGeo[d % 2], yarn({ uDye: o.wool })); o.hank.castShadow = o.hank.receiveShadow = true; o.hank.rotation.y = d * 2.1;
    dyeStand.add(o.hank);
    dyes.push(o);
  }
  const bench = new THREE.Group();
  scene.add(bench);
  /** Room position that shows at (x, y) of the picture when standing z in front of the cloth. */
  const D = 5.4, eye = () => frame.y + 0.75;
  const stand = (o, x, y, z) => o.position.set((x * (D - z)) / D, eye() - ((eye() - y) * (D - z)) / D, z);
  function furnish() {
    bench.clear(); pole.clear();
    const put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
    const m = wood('x', [0.33, 0.235, 0.15], 9);
    const plank = (x, y, z, w, d, seed) => { const o = put(timber(0.045, w, d, 0.01, seed).rotateZ(Math.PI / 2).translate(w / 2, 0, 0), m, 0, 0, 0); stand(o, x, y, z); o.position.y -= 0.024; bench.add(o); return o; };
    if (L.tall) {
      const y = L.bottom + L.h * 0.024, up = L.bottom + L.h * 0.076;
      dyes.forEach((o) => {
        if (o.vat) { const back = o.d % 2 === 0; stand(o.vat, -1.14 + (o.d - 1) * 0.38, back ? up : y, back ? 0.35 : 0.62); o.vat.scale.setScalar(1.16); }
      });
      plank(0, y, 0.62, 3.4, 0.36, 3); plank(0, up, 0.35, 3.4, 0.3, 5);
      return;
    }
    // vats stepped up on planks at either side, hanks on a pole above
    const spots = [null, [-1.70, 0], [1.70, 0], [-1.55, 1], [1.55, 1], [-1.86, 1], [1.86, 1], [1.72, 2]];
    const rows = [[L.bottom + 0.10, 0.62], [L.bottom + 0.36, 0.32], [L.bottom + 0.62, 0.06]];
    dyes.forEach((o) => {
      if (o.vat) { const [x, r] = spots[o.d]; stand(o.vat, x, ...rows[r]); o.vat.scale.setScalar([1.12, 0.92, 0.86][r]); }
      const side = [1, 2, 1, 2, 1, 2, 2, 1][o.d] === 1 ? -1 : 1, n = [0, 0, 1, 1, 2, 2, 3, 3][o.d];
      o.hank.position.set(side * (1.555 + n * 0.115), L.beam - 0.22, 0.0 + (n % 2) * 0.03);
    });
    for (const s of [-1, 1]) {
      pole.add(put(new THREE.CylinderGeometry(0.016, 0.016, 1.2, 14).rotateZ(Math.PI / 2), wood('x', [0.40, 0.29, 0.19], 8), s * 2.02, L.beam - 0.228, 0.0));
      plank(s * 1.90, ...rows[0], 0.95, 0.40, 3 + s); plank(s * 1.90, ...rows[1], 0.92, 0.30, 6 + s); plank(s * 1.98, ...rows[2], 0.80, 0.26, 9 + s);
    }
  }

  // ----- moths -----
  const mothGeo = new THREE.BufferGeometry();
  mothGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 0, -0.5, 0, -1, 0.5, 0, -1, -0.5, 0], 3));
  mothGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0], 2));
  mothGeo.setIndex([0, 1, 2, 2, 1, 3, 4, 6, 5, 5, 6, 7]); mothGeo.computeVertexNormals();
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
  const wingTex = new THREE.CanvasTexture(wing); wingTex.colorSpace = THREE.SRGBColorSpace;
  const mothMat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: wingTex, alphaTest: 0.4 }), {
    key: 'moth', vertHead: 'attribute float aFlap;',
    vert: 'float fl = aFlap; transformed.z += abs(position.x) * fl; transformed.x *= sqrt(max(.05, 1. - fl * fl * .8));',
  });
  const MOTHS = 14, flap = new THREE.InstancedBufferAttribute(new Float32Array(MOTHS), 1);
  mothGeo.setAttribute('aFlap', flap);
  const moths = new THREE.InstancedMesh(mothGeo, mothMat, MOTHS); moths.castShadow = true; moths.frustumCulled = false;
  scene.add(moths);
  const fly = Array.from({ length: MOTHS }, () => ({ a: rng.next() * 9, b: rng.next() * 9, r: rng.range(0.6, 1.4), rest: 0, x: 0, y: 1, z: 0.3, tx: 0, ty: 1, size: rng.range(0.042, 0.058) }));
  const dummy = new THREE.Object3D();
  function flutter(n, dt, now, herbs) {
    fly.forEach((m, i) => {
      const on = i < n;
      m.rest -= dt;
      if (m.rest < -m.r * 5) { m.rest = rng.range(1.5, 6); m.tx = rng.range(-HALF, HALF) * 0.95; m.ty = rng.range(0.1, Math.max(0.2, edge)); }
      const landed = m.rest > 0 && Math.hypot(m.x - m.tx, m.y - m.ty) < 0.04;
      const gx = m.rest > 0 ? m.tx : Math.sin(now * 0.31 * m.r + m.a) * 1.7, gy = m.rest > 0 ? m.ty : L.rest * 0.55 + Math.sin(now * 0.43 * m.r + m.b) * L.rest * 0.55;
      if (!landed) {
        const k = 1 - Math.exp(-dt * 1.3);
        m.x += (gx - m.x) * k + Math.sin(now * 9 + m.a * 5) * 0.004; m.y += (gy - m.y) * k + Math.sin(now * 11 + m.b * 5) * 0.005;
        for (const h of herbs) { const dx = m.x - (h.x - 0.5) * 2 * HALF; if (Math.abs(dx) < 0.4) m.x += Math.sign(dx || 1) * dt * 0.7; }
      }
      m.z += ((landed ? 0.03 : 0.16 + 0.1 * Math.sin(now * m.r + m.a)) - m.z) * (1 - Math.exp(-dt * 4));
      flap.array[i] = landed ? 0.12 : 0.55 + 0.42 * Math.sin(now * 38 + m.a * 7);
      dummy.position.set(m.x, m.y, m.z); dummy.rotation.set(landed ? 0 : -0.5, 0, landed ? m.a : Math.sin(now * 2.1 + m.a) * 0.9); dummy.scale.setScalar(on ? m.size : 0.0001); dummy.updateMatrix();
      moths.setMatrixAt(i, dummy.matrix);
    });
    moths.instanceMatrix.needsUpdate = true; flap.needsUpdate = true;
  }

  // ----- layout: the window onto the cloth plane is in room units, so picking is linear -----
  const size = { w: 1, h: 1 };
  const frame = { x: 0, y: 1, h: 2.4 }, want = { zoom: 1, x: 0, y: 0 }, at = { zoom: 1, x: 0, y: 0 };
  function layout() {
    const a = size.w / size.h, tall = a < 1.15;
    const h = tall ? Math.max(2.74 / a, 2.4) : Math.max(2.40, 3.55 / a);
    L.tall = tall; L.h = h; L.beamR = tall ? 0.115 : 0.066; chalk.row = -1; L.tan = 0; L.floor = tall ? -0.96 : -0.36;
    L.bottom = tall ? -h * 0.22 : -0.2;
    L.topEdge = L.bottom + h;
    L.beam = L.topEdge - (tall ? h * 0.078 : 0.10);
    L.top = L.topEdge + 0.3;
    L.rest = L.beam - (tall ? 0.62 : 0.36);
    L.rows = Math.floor(L.rest / K);
    frame.h = h; frame.y = L.bottom + h / 2; frame.x = 0;
    floor.position.set(0, L.floor, 2);
    plaster.loom.value.set(-HALF - 0.15, HALF + 0.15, L.floor, L.top);
    sunLight.target.position.set(0, h / 2 - 0.2, 0);
    const c = sunLight.shadow.camera;
    c.left = -2.4; c.right = 2.4; c.top = h / 2 + 0.7; c.bottom = -h / 2 - 0.7; c.near = 0.1; c.far = 14;
    c.updateProjectionMatrix();
    build(tall);
    furnish();
    for (const c of [cloth, ...below]) if (c) loom.add(c.mesh);
  }
  let sharp = 2, pace = 1 / 60, since = 0;
  /** Gives up a little sharpness when the frames run late for a few seconds. */
  function keepUp(dt) {
    pace += (dt - pace) * 0.02; since += dt;
    if (since < 4 || pace < 1 / 48 || Math.min(devicePixelRatio, sharp) <= 1.25) return;
    sharp = Math.min(devicePixelRatio, sharp) - 0.25; since = 0; pace = 1 / 60;
    gl.setPixelRatio(sharp); gl.setSize(size.w, size.h, false);
  }
  function resize() {
    size.w = innerWidth; size.h = innerHeight;
    gl.setPixelRatio(Math.min(devicePixelRatio, sharp));
    gl.setSize(size.w, size.h, false);
    layout();
  }
  addEventListener('resize', resize);

  function aim() {
    const h = frame.h / at.zoom, w = (h * size.w) / size.h;
    const cx = frame.x + at.x, cy = frame.y + at.y;
    const n = 0.5;
    cam.position.set(cx * 0.25, eye(), D);
    cam.rotation.set(0, 0, 0);
    cam.updateMatrixWorld();
    const k = n / D, l = cx - w / 2 - cam.position.x, t = cy + h / 2 - eye();
    cam.projectionMatrix.makePerspective(l * k, (l + w) * k, t * k, (t - h) * k, n, 30);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    view.window = { x0: cx - w / 2, y1: cy + h / 2, w, h };
  }

  let edge = 0, top = 0;
  const view = {
    beat: 0, shown: 0, moths: 0, layout: L, window: null, size,
    want,
    portrait: (cloth, scale) => portrait(gl, typeof cloth === 'string' ? Cloth.load(cloth) : cloth, scale),
    /** Screen point → place on the cloth plane. s is rows below the working edge. */
    pick(px, py) {
      const q = view.window, x = q.x0 + (px / size.w) * q.w, y = q.y1 - (py / size.h) * q.h;
      return { x, y, k: (x / K) + W / 2, u: x / (2 * HALF) + 0.5, s: (edge - y) / K };
    },
    /** Knot and height above the edge → screen point. */
    place(k, s = 0) { const q = view.window; return [(((k - W / 2) * K - q.x0) / q.w) * size.w, ((q.y1 - (edge - s * K)) / q.h) * size.h]; },
    zoomTo(z, px, py) {
      const nz = Math.min(7, Math.max(1, z)), q = view.window;
      const wx = q.x0 + (px / size.w) * q.w, wy = q.y1 - (py / size.h) * q.h, h = frame.h / nz, w = (h * size.w) / size.h;
      want.zoom = nz;
      want.x = wx - (px / size.w - 0.5) * w - frame.x; want.y = wy + (py / size.h - 0.5) * h - frame.y;
      view.clampPan();
    },
    pan(dx, dy) { want.x -= dx * view.window.w / size.w; want.y += dy * view.window.h / size.h; view.clampPan(); },
    clampPan() {
      const h = frame.h / want.zoom, w = (h * size.w) / size.h, W0 = (frame.h * size.w) / size.h;
      const mx = (W0 - w) / 2, my = (frame.h - h) / 2;
      want.x = Math.min(mx, Math.max(-mx, want.x)); want.y = Math.min(my, Math.max(-my, want.y));
    },
    stir(d) { dyes[d].stir.value = 1; },
    vatAt(px, py) {
      let best = 0, near = 1e9;
      for (const o of dyes) if (o.vat?.visible) { const [x, y, r] = view.vatSpot(o.d), q = Math.hypot(px - x, (py - y) * 1.1) / r; if (q < 1.05 && q < near) { near = q; best = o.d; } }
      return best;
    },
    vatSpot(d) { const v = new THREE.Vector3(0, 0.12, 0); dyes[d].vat.localToWorld(v); const e = v.clone(); e.x += 0.18; v.project(cam); e.project(cam); return [(v.x + 1) / 2 * size.w, (1 - v.y) / 2 * size.h, ((e.x - v.x) / 2) * size.w]; },
    hankAt(px, py) {
      const p = view.pick(px, py), o = dyes.find((q) => q.hank.visible && Math.abs(p.x - q.hank.position.x) < 0.075 * q.hank.scale.x && p.y < q.hank.position.y + 0.03 && p.y > q.hank.position.y - 0.64 * q.hank.scale.y);
      return o ? o.d || 8 : 0;
    },
    mothAt(px, py) {
      const v = new THREE.Vector3();
      return fly.some((m, i) => { if (i >= view.moths) return false; v.set(m.x, m.y, m.z).project(cam); return Math.hypot((v.x + 1) / 2 * size.w - px, (1 - v.y) / 2 * size.h - py) < 16 * at.zoom ** 0.5; });
    },
    pluck(k, both = false) { warp.u.uPluck.value.set(k, 2.4, 0, both ? W - 1 - k : -99); },
    hover(k) { warp.u.uHover.value = k; },

    draw(sim, { dt, alpha, now }) {
      keepUp(dt);
      const s = sim.state, c = sim.cloth;
      if (!cloth || cloth.cloth !== c) {
        const shed = s.shed ?? [];
        if (cloth && shed[0] === cloth.cloth.save()) below.unshift(cloth);
        else { for (const o of [cloth, ...below]) if (o) { loom.remove(o.mesh); o.dispose(); } below = shed.map((t) => new ClothMesh(Cloth.load(t))); }
        while (below.length > 2) { const o = below.pop(); loom.remove(o.mesh); o.dispose(); }
        for (const o of below) { o.u.uOld.value = 1; o.u.uRows.value = o.cloth.rows; loom.add(o.mesh); }
        cloth = new ClothMesh(c); cloth.rows = -1; loom.add(cloth.mesh);
      }
      if (cloth.rows !== c.rows || cloth.holes !== c.holes.length) { cloth.rows = c.rows; cloth.holes = c.holes.length; cloth.touch(); }

      // one row a second: tie, pass the weft, beat
      const phase = sat((((s.t - 1) % ROW_TICKS) + alpha) / ROW_TICKS);
      view.phase = phase; view.moths = Math.round(s.moths * 18);
      const tie = sat(phase / 0.66), beat = phase < 0.86 ? 0 : ease(sat((phase - 0.86) / 0.05));
      top = c.rows - 1 + beat;
      const total = top + below.reduce((n, o) => n + o.cloth.rows, 0);
      edge = Math.min(L.rest, L.tan + 0.02 + total * K);
      view.beat = beat; view.shown = (edge - L.tan) / K;
      const u = cloth.u, span = L.rows + 45, wound = Math.max(0, total - (edge - L.tan) / K);
      const R = Math.sqrt(0.1 ** 2 + (Math.min(1500, wound) * K * 0.012) / Math.PI);
      u.uRows.value = c.rows; u.uFrom.value = -3; u.uSpan.value = Math.min(span, top + 3.5);
      let over = top;
      for (const o of [cloth, ...below]) {
        o.u.uEdge.value = edge; o.u.uTan.value = L.tan; o.u.uRoll.value = R; o.u.uTense.value = s.tension;
        if (o !== cloth) { o.u.uFrom.value = over - 0.5; over += o.cloth.rows; o.u.uSpan.value = Math.min(o.cloth.rows + 1, span - o.u.uFrom.value); o.mesh.visible = o.u.uSpan.value > 1; }
        o.u.uTop.value = over;
      }
      parts.roll.scale.set(1, R - 0.006, R - 0.006); parts.roll.position.z = -R;
      u.uSweep.value = tie * 1.02; u.uDir.value = c.rows % 2 ? 1 : -1; u.uLoose.value = 1 - beat;

      const wy = edge, wt = L.beam - L.beamR * 0.8;
      warp.mesh.position.set(0, (wy + wt) / 2, -0.004); warp.mesh.scale.set(1, wt - wy, 1);
      const pl = warp.u.uPluck.value; pl.z += dt; pl.y *= Math.exp(-dt * 2.6);
      warp.u.uBuzz.value = phase > 0.88 ? Math.exp(-(phase - 0.88) * 40) : 0;
      warp.u.uShed.value = 0.8;

      // the beater lifts away, then lands
      const lift = phase < 0.08 ? ease(phase / 0.08) : phase < 0.8 ? 1 + 0.12 * Math.sin(phase * 3) : phase < 0.86 ? 1.2 * (1 - sat((phase - 0.8) / 0.06) ** 2) : 0;
      parts.batten.position.set(0, edge + 0.012 + lift * 0.105, 0.012 + lift * 0.02);
      parts.batten.rotation.x = -0.10 * lift;

      const day = daylight(s.t / meta.ticksPerSecond + 200);
      light.uNow.value = now;
      sunLight.color.setRGB(...day.sun.map((v) => v / 4)); sunLight.intensity = 4;
      sunLight.position.copy(light.uSun.value).multiplyScalar(6).add(sunLight.target.position);
      sky.color.setRGB(...day.sky); sky.intensity = 1.55;
      lamp.intensity = day.lamp * 9 * (1 + 0.03 * Math.sin(now * 11) + 0.02 * Math.sin(now * 17.3)); lamp.position.set(1.9, L.rest * 0.9, 1.6);

      for (const o of dyes) {
        const open = s.open.includes(o.d), D = o.d ? Math.min(1.2, s.dyes[o.d]) : 1;
        if (o.vat) {
          o.vat.visible = open;
          o.level = (o.level ?? D) + (D - (o.level ?? D)) * (1 - Math.exp(-dt * 2));
          const [r, g, b] = dyeColour(o.d, o.level * 1.1 + 0.1);
          o.colour.value.setRGB((r / 255) * 0.8, (g / 255) * 0.8, (b / 255) * 0.8, THREE.SRGBColorSpace);
          o.pool.position.y = 0.105 + 0.08 * Math.min(1.1, o.level); o.pool.scale.setScalar(0.94 + 0.1 * Math.min(1, o.level));
          o.stir.value *= Math.exp(-dt * 0.9);
          const a = now * 0.25 + o.d * 2 + o.stir.value * Math.sin(now * 5) * 0.8;
          o.stick.position.set(Math.cos(a) * 0.075, 0.2, Math.sin(a) * 0.05); o.stick.rotation.set(0.42 * Math.sin(a), 0, -0.55 * Math.cos(a));
        }
        const [r, g, b] = dyeColour(o.d, o.d ? D * 1.05 : 1);
        o.wool.value.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
        o.hank.visible = open && !L.tall;
        const w = 0.45 + 0.55 * Math.min(1, D); o.hank.scale.set(w, 0.86 + 0.14 * Math.min(1, D), w);
      }
      flutter(view.moths, dt, now, s.herbs);

      bunches.forEach((m, i) => {
        const h = s.herbs[i]; m.visible = !!h;
        if (!h) return;
        const dry = 1 - sat((h.until - s.row) / 900);
        m.position.set((h.x - 0.5) * 2 * HALF, L.beam - L.beamR - 0.05, 0.05); m.rotation.set(0.05, i * 2, 0.05 * Math.sin(now * 0.8 + i));
        m.material.color.setRGB(1 + dry * 0.5, 1 + dry * 0.35, 1 - dry * 0.45);
      });
      if (chalk.row !== s.row) { chalk.row = s.row; write(sim); }

      const e = 1 - Math.exp(-dt * 9);
      for (const k of ['zoom', 'x', 'y']) at[k] += (want[k] - at[k]) * e;
      aim();
      gl.render(scene, cam);
    },
  };
  resize();
  return view;
}

/** What metal and dye water reflect: a bright window on the left of a warm room. */
function roomEnvironment(gl) {
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), new THREE.MeshBasicMaterial({ color: 0xb59b7c, side: THREE.BackSide }));
  s.add(box);
  const pane = (x, y, z, w, h, ry, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; s.add(m); };
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) pane(-4.8, 0.2 + j * 1.15, 0.6 + i * 1.35, 1.2, 1.0, Math.PI / 2, 0xeaf2ff, 14);
  pane(4.8, 0.5, 0, 6, 5, -Math.PI / 2, 0xd9b98c, 0.9);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: 0xe2d3b8 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.9; s.add(ceil);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
}
