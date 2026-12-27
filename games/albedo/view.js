import * as THREE from 'three';
import { grid } from './globe.js';
import { makeGround } from './view/ground.js';
import { makeFlora } from './view/flora.js';
import { makePlanet } from './view/planet.js';
import { makeClouds } from './view/clouds.js';
import { makeBeasts } from './view/beasts.js';
import { makeSteeples } from './view/steeples.js';
import { makeSky } from './view/sky.js';
import { makePost } from './view/post.js';
import { petalColours } from './view/palette.js';
import { CELL_W, CELL_H, SLOTS, PULSES } from './view/glsl.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export function createView(canvas, h) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
  const g = grid(), N = g.n;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 30);
  const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6);
  const SH = 2048, KIND = { home: 0, everdawn: 1, driftmead: 2 };
  const shadow = new THREE.WebGLRenderTarget(SH, SH, { depthTexture: new THREE.DepthTexture(SH, SH, THREE.UnsignedIntType) });
  shadow.depthTexture.compareFunction = THREE.LessEqualCompare; shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = THREE.LinearFilter;

  const data = (w, hgt) => { const t = new THREE.DataTexture(new Float32Array(w * hgt * 4), w, hgt, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
  const cellA = data(CELL_W, CELL_H), cellB = data(CELL_W, CELL_H), cellC = data(CELL_W, CELL_H), linT = data(SLOTS, 6);
  const dice = new THREE.Data3DTexture(Uint16Array.from({ length: 64 ** 3 }, () => THREE.DataUtils.toHalfFloat(Math.random())), 64, 64, 64);
  Object.assign(dice, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, needsUpdate: true });
  const uniforms = {
    uNoise: { value: dice },
    uSun: { value: new THREE.Vector3(0, 0, 1) }, uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uNear: { value: 0 }, uFar: { value: 1 }, uHaze: { value: 0 }, uLitter: { value: new THREE.Vector4() },
    uCellA: { value: cellA }, uCellB: { value: cellB }, uCellC: { value: cellC }, uLin: { value: linT }, uSea: { value: 1 }, uBack: { value: null }, uPixel: { value: new THREE.Vector2(1, 1) },
    uPulsing: { value: 0 }, uPulse: { value: Array.from({ length: PULSES }, () => new THREE.Vector4()) }, uPulseTint: { value: Array.from({ length: PULSES }, () => new THREE.Vector4()) },
    uShadow: { value: shadow.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uTexel: { value: 1 / SH },
  };
  const post = makePost(renderer);

  let world = null; // everything built from one sim
  function build(sim) {
    if (world) { for (const s of [world.scene, world.shadowScene]) s.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) m.dispose(); }); world.sky.dispose(); }
    const defines = { WORLD: KIND[sim.state.world] ?? 0 }, scene = new THREE.Scene(), shadowScene = new THREE.Scene(); scene.matrixWorldAutoUpdate = shadowScene.matrixWorldAutoUpdate = false; // the shaders place everything
    const sky = makeSky(uniforms, defines); scene.add(sky.mesh);
    const ground = makeGround(sim), ctx = { ground, scene, shadowScene, uniforms, defines, sim: () => h.sim }, beasts = makeBeasts(ctx);
    world = { of: sim.world, scene, shadowScene, sky, ground, planet: makePlanet(ctx), flora: makeFlora(ctx), clouds: makeClouds(ctx), beasts, steeples: makeSteeples(ctx, beasts), heat: new Float32Array(9), uid: new Int32Array(SLOTS).fill(-1), shown: new Int16Array(N).fill(-2), turf: ground.turf };
    sync(10); cellC.needsUpdate = true;
    let best = -1;
    for (let i = 0; i < 36; i++) {
      const lon = (i / 36) * 2 * Math.PI, x = Math.sin(lon), z = Math.cos(lon), y = 0.25; let v = 0;
      for (let c = 0; c < N; c++) if (sim.world.dry(c)) { const d = g.pos[c * 3] * x + g.pos[c * 3 + 1] * y + g.pos[c * 3 + 2] * z; if (d > 0.3) v += d * (1 + 2 * sim.world.B[c]) * (1 - sim.world.ice[c]); }
      if (v > best) { best = v; cam.lon = lon - 0.15; }
    }
    if (sim.world.locked) { // stand where light meets ice, over the greener shore of the two
      const green = [1.2, -1.2].map((lon) => { let v = 0; for (let c = 0; c < N; c++) v += sim.world.dry(c) ? sim.world.B[c] * Math.max(0, g.pos[c * 3] * Math.sin(lon) + g.pos[c * 3 + 2] * Math.cos(lon)) : 0; return v; });
      cam.lon = green[0] >= green[1] ? 1.2 : -1.2;
    }
  }

  // What is shown trails what is: blossoms fade before another kind takes the ground.
  function sync(dt) {
    const w = world, W = h.sim.world, a = cellA.image.data, b = cellB.image.data, m = cellC.image.data, k = 1 - Math.exp(-dt * 1.6), slow = 1 - Math.exp(-dt * 0.8), shown = w.shown;
    for (let i = 0; i < SLOTS; i++) {
      const l = W.lineages[i];
      if (!l || w.uid[i] === l.uid) continue;
      w.uid[i] = l.uid; paint(linT.image.data, i, l); linT.needsUpdate = true;
    }
    for (let c = 0, o = 0; c < N; c++, o += 4) {
      const dry = W.dry(c), L = dry ? W.lin[c] : -1;
      if (shown[c] === -2) { shown[c] = L; a[o] = W.B[c]; a[o + 1] = Math.max(0, L); a[o + 2] = W.ice[c]; b[o] = W.T[c]; b[o + 1] = W.W[c]; m[o] = W.cone[c]; }
      if (h.catchup && L >= 0) { shown[c] = L; a[o + 1] = L; a[o] += (W.B[c] - a[o]) * 0.6; }
      else if (dry && L !== shown[c] && L >= 0) { a[o] -= dt * 1.4; if (a[o] <= 0.02) { a[o] = 0; shown[c] = L; a[o + 1] = L; } }
      else a[o] += (W.B[c] - a[o]) * k;
      if (W.raft) { m[o] += (W.cone[c] - m[o]) * slow; w.turf[o] = m[o]; }
      a[o + 2] += (W.ice[c] - a[o + 2]) * slow; a[o + 3] += (W.wood[c] - a[o + 3]) * slow;
      b[o] += (W.T[c] - b[o]) * slow; b[o + 1] += (W.W[c] - b[o + 1]) * slow;
      b[o + 2] += ((W.fire[c] ? 1 : 0) - b[o + 2]) * k; b[o + 3] += (Math.max(0, W.rot[c]) - b[o + 3]) * k;
    }
    cellA.needsUpdate = cellB.needsUpdate = true; if (W.raft) cellC.needsUpdate = true;
  }
  function stain(s, v, k) { // the colour of the commonest dark flower, on the ice
    v.w += (s.litter - v.w) * k; if (s.litter < 0.01) return;
    let d = null; for (const l of s.L) if (l && l.n * (0.55 - l.a) > (d ? d.n * (0.55 - d.a) : 0)) d = l;
    if (d) { const [x, y, z] = petalColours(d).body, q = v.x + v.y + v.z ? k * 0.3 : 1; v.set(v.x + (x - v.x) * q, v.y + (y - v.y) * q, v.z + (z - v.z) * q, v.w); }
  }
  function paint(d, i, l) {
    const c = petalColours(l), f = l.f, put = (row, v) => d.set(v, (row * SLOTS + i) * 4);
    put(0, [...c.body, 1]); put(1, [...c.throat, 1]); put(2, [...c.tip, 1]); put(3, [...c.heart, 1]);
    const twice = f[5] > 0.62, n = twice ? 9 : 4 + Math.floor(f[0] * 5.99), ring = twice ? 5 : n;
    put(4, [n, Math.tan(Math.PI / ring) * mix(0.55, 1.3, f[1]), f[3] ** 1.4, f[4]]);
    put(5, [twice ? 1 : 0, f[6], f[2], f[2] > 0.5 ? 0.35 : 0.9]);
  }

  const cam = { lon: 0.6, lat: 0.25, zoom: 0, zoomTo: 0, vLon: 0, vLat: 0, held: false, idle: 10, roll: 0.3 };
  const F = new THREE.Vector3(), E = new THREE.Vector3(), Nn = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), tmp = new THREE.Vector3(), target = new THREE.Vector3();
  let width = 1, height = 1, portrait = false;
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight; portrait = height > width;
    scale = h.quality; const dpr = Math.min(2, devicePixelRatio) * scale;
    renderer.setPixelRatio(1); renderer.setSize(Math.round(width * dpr), Math.round(height * dpr), false);
    post.size(Math.round(width * dpr), Math.round(height * dpr), dpr > 1.6); uniforms.uPixel.value.set(1 / Math.round(width * dpr), 1 / Math.round(height * dpr));
    camera.aspect = width / height; camera.updateProjectionMatrix();
  }
  let scale = 1, lamp = null;

  function moveCamera(dt) {
    const c = cam;
    if (!c.held) {
      c.idle += dt;
      const drift = 0.018 * (1 - c.zoom) ** 2 * clamp((c.idle - 1.5) / 3, 0, 1) * (h.speed > 0 ? 1 : 0);
      c.lon += c.vLon * dt - drift * dt; c.lat += c.vLat * dt;
      const f = Math.exp(-dt * 1.9); c.vLon *= f; c.vLat *= f;
    }
    c.lat = clamp(c.lat, -1.35, 1.35);
    c.zoom += (c.zoomTo - c.zoom) * (1 - Math.exp(-dt * 5));
    const s = h.sim.state, z = ease(c.zoom), lean = (s.tilt + s.lean) * 0.8 * (1 - z);
    c.roll += (lean - c.roll) * (1 - Math.exp(-dt * 1.2));
    F.set(Math.cos(c.lat) * Math.sin(c.lon), Math.sin(c.lat), Math.cos(c.lat) * Math.cos(c.lon));
    E.set(Math.cos(c.lon), 0, -Math.sin(c.lon)); Nn.crossVectors(F, E);
    R.copy(E).multiplyScalar(Math.cos(c.roll)).addScaledVector(Nn, Math.sin(c.roll)); U.copy(Nn).multiplyScalar(Math.cos(c.roll)).addScaledVector(E, -Math.sin(c.roll));
    const far = portrait ? (4.95 * height) / width / 1.04 : 6.5, dist = Math.exp(mix(Math.log(far), Math.log(0.62), c.zoom)), pitch = 1.02 * ease(clamp((c.zoom - 0.25) / 0.75, 0, 1));
    target.copy(F).multiplyScalar(1.015 * ease(clamp(c.zoom * 1.6, 0, 1)));
    camera.position.copy(target).addScaledVector(F, Math.cos(pitch) * dist).addScaledVector(U, -Math.sin(pitch) * dist);
    camera.up.copy(U).multiplyScalar(Math.cos(pitch)).addScaledVector(F, Math.sin(pitch));
    camera.lookAt(target);
    camera.near = Math.max(0.02, dist * 0.08); camera.far = dist + 8;
    camera.setViewOffset(width, height, 0, (portrait ? 0.03 : 0.052) * height * (1 - z), width, height); camera.updateMatrixWorld();
    // The lamp hangs over your left shoulder; the season moves it north and south. On Everdawn it hangs where it hangs.
    const sun = uniforms.uSun.value;
    if (s.star) sun.lerp(tmp.set(...s.star), Math.min(1, dt * 2 + (sun.lengthSq() < 0.9 || !lamp ? 1 : 0))).normalize(); else sun.copy(F).multiplyScalar(0.56).addScaledVector(R, -0.62).addScaledVector(U, 0.46).normalize();
    if (!s.star) { sun.y = mix(sun.y, Math.sin((s.decl ?? 0) * 1.3), 0.35); sun.normalize(); }
    lamp = s.star;
    uniforms.uFar.value = dist + 0.15; uniforms.uEye.value.copy(camera.position); uniforms.uNear.value = z;
    post.u.uNear.value = z;
  }

  function castShadows() {
    const sun = uniforms.uSun.value, z = uniforms.uNear.value, half = mix(1.24, 0.5, z);
    tmp.copy(F).multiplyScalar(z * 0.95);
    sunCam.left = sunCam.bottom = -half; sunCam.right = sunCam.top = half; sunCam.updateProjectionMatrix();
    sunCam.position.copy(tmp).addScaledVector(sun, 3); sunCam.up.set(0, 1, 0); if (Math.abs(sun.y) > 0.95) sunCam.up.set(1, 0, 0); sunCam.lookAt(tmp); sunCam.updateMatrixWorld();
    uniforms.uShadowM.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
    world.planet.shade(sunCam, sun);
    renderer.setRenderTarget(shadow); renderer.clear(); renderer.render(world.shadowScene, sunCam);
  }

  let time = 0, sinceCells = 0, sinceShadow = 1;
  const vents = [];
  function frame(dt, alpha = 1) {
    if (!world || world.of !== h.sim.world) { build(h.sim); resize(); } else if (h.quality !== scale) resize();
    time += dt * (h.speed > 0 ? 1 : 0);
    const w = world, s = h.sim.state;
    uniforms.uTime.value = time; post.u.uTime.value = time;
    uniforms.uSea.value += (w.ground.seaRadius() - uniforms.uSea.value) * Math.min(1, dt * 2);
    uniforms.uHaze.value += (s.haze * 2 - uniforms.uHaze.value) * Math.min(1, dt);
    stain(s, uniforms.uLitter.value, Math.min(1, dt));
    if ((sinceCells += dt) > 0.03) { sync(sinceCells); sinceCells = 0; }
    moveCamera(dt); w.planet.see(camera, cellA.image.data);
    w.ground.seaR.value = uniforms.uSea.value;
    s.sites.forEach((v, i) => { // a vent under Driftmead only smokes while it speaks
      w.heat[i] += ((v.on > 0 ? 1 : 0) - w.heat[i]) * Math.min(1, dt * 1.2); const d = (w.dirs ??= s.sites.map(({ c }) => [g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2]]))[i];
      if (!w.ground.raft) w.planet.sites[i].set(d[0], d[1], d[2], w.heat[i]);
      vents[i] = { dir: d, hot: w.heat[i] < 0.03 ? 0 : w.heat[i], r: w.ground.raft ? 1.02 : 1.03 + w.ground.amp[i], idle: !w.ground.raft && w.ground.amp[i] > 0.02 };
    });
    const rose = w.ground.updateCones(dt); if (rose.length) { w.planet.refresh(rose); for (const i of rose) w.flora.lift(i); }
    w.clouds.update(dt, uniforms.uNear.value, vents);
    w.beasts.update(dt * (h.speed > 0 ? 1 : 0), time, alpha, w.heat);
    w.steeples.update(dt * (h.speed > 0 ? 1 : 0), time, !!h.catchup);
    w.flora.update(dt, camera, uniforms.uSun.value, uniforms.uNear.value, cellA.image.data, w.turf, uniforms.uSea.value);
    tmp.copy(uniforms.uSun.value).transformDirection(camera.matrixWorldInverse); w.sky.u.uStar.value.copy(tmp);
    w.sky.u.uAspect.value.copy(post.u.uAspect.value); w.sky.u.uTurn.value = cam.lon; w.sky.u.uPitch.value = cam.lat * (1 - uniforms.uNear.value);
    w.sky.u.uWarm.value += (clamp((s.stat.temperature ?? 14) / 24, 0, 1) - w.sky.u.uWarm.value) * dt * 0.2;
    const cast = (sinceShadow += dt) > 0.03; if (cast) { sinceShadow = 0; castShadows(); } // the lamp hardly moves in one frame
    w.sky.paint(renderer, width / height, cast);
    renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(w.scene, camera);
    post.run();
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // A steeple's head hides the ground behind it: whoever points at it means the steeple.
  function steepleAt(px, py) {
    const eye = camera.position; let best = null, bd = 1;
    for (const { c, at, r, lift } of world.steeples.heads()) {
      const d = tmp.copy(at).sub(eye), k = clamp(-eye.dot(d) / d.lengthSq(), 0, 1); if (k < 1 && d.multiplyScalar(k).add(eye).length() < 1) continue;
      const q = dot2(at.x, at.y, at.z), far = Math.hypot(q.x - px, q.y - py) / ((r * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * at.distanceTo(eye))); if (far < bd) { bd = far; best = { c, lift }; }
    }
    if (!best) return null;
    const [x, y, z] = [0, 1, 2].map((k) => g.pos[best.c * 3 + k]); return { x: (Math.atan2(x, z) / (2 * Math.PI) + 1) % 1, y: Math.acos(clamp(y, -1, 1)) / Math.PI, cell: best.c, lift: best.lift };
  }
  function pick(px, py) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, r = 1.02, b = o.dot(d), q = b * b - o.lengthSq() + r * r;
    if (q < 0) return null;
    const p = o.clone().addScaledVector(d, -b - Math.sqrt(q)).normalize();
    return { x: ((Math.atan2(p.x, p.z) / (2 * Math.PI)) % 1 + 1) % 1, y: Math.acos(clamp(p.y, -1, 1)) / Math.PI, cell: world.ground.nearest(p.x, p.y, p.z, 0) };
  }
  function project(c, lift = 1.03) {
    tmp.set(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2]); const D = uniforms.uEye.value.length(), front = Math.acos(clamp(tmp.dot(uniforms.uEye.value) / D, -1, 1)) < Math.acos(1 / D) + (lift > 1.1 ? Math.acos(1 / lift) : 0);
    tmp.multiplyScalar(lift).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * width, y: (0.5 - tmp.y * 0.5) * height, front };
  }

  const dot2 = (x, y, z) => { tmp.set(x, y, z).project(camera); return { x: (tmp.x * 0.5 + 0.5) * width, y: (0.5 - tmp.y * 0.5) * height }; };
  // The rim of a brush, lying on the globe.
  function circle(p, r) {
    const lon = p.x * 2 * Math.PI, col = p.y * Math.PI, d = new THREE.Vector3(Math.sin(col) * Math.sin(lon), Math.cos(col), Math.sin(col) * Math.cos(lon)), a = new THREE.Vector3(0, 1, 0.01).cross(d).normalize(), b = d.clone().cross(a), out = [];
    for (let i = 0; i < 40; i++) { const t = (i / 40) * 2 * Math.PI, c = Math.cos(r) * 1.035, s = Math.sin(r) * 1.035; out.push(dot2(d.x * c + (a.x * Math.cos(t) + b.x * Math.sin(t)) * s, d.y * c + (a.y * Math.cos(t) + b.y * Math.sin(t)) * s, d.z * c + (a.z * Math.cos(t) + b.z * Math.sin(t)) * s)); }
    return out;
  }

  addEventListener('resize', resize);
  return {
    frame, pick, steepleAt, project, resize, cam, camera, circle,
    axis(by = 0) {
      const q = [1.42, 1.06, -1.06, -1.42].map((y) => dot2(0, y, 0)), x = (q[0].x + q[3].x) / 2, y = (q[0].y + q[3].y) / 2, c = Math.cos(by), s = Math.sin(by);
      return q.map((p) => ({ ...p, x: x + (p.x - x) * c - (p.y - y) * s, y: y + (p.x - x) * s + (p.y - y) * c }));
    },
    touched(id, cell, l) {
      const b = world.beasts; if (id === 'comet') return b.fall(cell);
      b.scatterMotes(cell, id, l); if (id === 'herd') b.letDown(cell);
      const wave = { sow: [[0.5, 0.45, 0.3], 0.19, 1.6], acorn: [[0.25, 0.4, 0.12], 0.18, 1.6], herd: [[0.4, 0.36, 0.2], 0.2, 1.4], whale: [[0.4, 0.6, 0.65], 0.2, 1.8], moth: [[0.7, 0.55, 0.25], 0.16, 1.6], steeple: [[0.6, 0.5, 0.25], 0.16, 1.8] }[id]; if (wave) b.pulse(cell, ...wave);
    },
    moment(e) {
      const b = world.beasts;
      if (e.type === 'eruption' || e.type === 'pumice') { b.scatterMotes(e.c, 'wake'); b.pulse(e.c, [1.3, 0.5, 0.15], 0.5, 2.2); }
      if (e.type === 'landfall') { b.scatterMotes(e.c, 'pod'); b.pulse(e.c, [0.7, 0.7, 0.5], 0.4, 2.4); }
    },
    turn(dx, dy, dt) { const k = (mix(1, 0.16, cam.zoom) * 2.6) / Math.min(width, height); cam.lon -= dx * k; cam.lat += dy * k; if (dt > 0) { cam.vLon = mix(cam.vLon, (-dx * k) / dt, 0.4); cam.vLat = mix(cam.vLat, (dy * k) / dt, 0.4); } cam.idle = 0; },
    zoom(d) { cam.zoomTo = clamp(cam.zoomTo + d, 0, 1); cam.idle = 0; },
    face(c) { const lon = Math.atan2(g.pos[c * 3], g.pos[c * 3 + 2]); let d = lon - cam.lon; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; cam.vLon = d * 1.9; cam.vLat = (g.lat[c] * 0.8 - cam.lat) * 1.9; cam.idle = 0; },
    goto(c) { cam.lon = Math.atan2(g.pos[c * 3], g.pos[c * 3 + 2]); cam.lat = clamp(g.lat[c], -1.2, 1.2); cam.vLon = cam.vLat = 0; },
    // How light the sky is toward one side, on a world where that differs.
    skyLight(side) { const u = world?.sky.u.uStar.value; return h.sim.state.star && u ? 0.42 + (side * 0.7 * u.x + 0.35 * u.y) * 0.85 + u.z * 0.25 : 1; },
    parts: () => ({ world, renderer, post }),
  };
}
