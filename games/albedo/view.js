import * as THREE from 'three';
import { grid } from './globe.js';
import { makeGround } from './view/ground.js';
import { makeFlora } from './view/flora.js';
import { makePlanet } from './view/planet.js';
import { makeClouds } from './view/clouds.js';
import { makeBeasts } from './view/beasts.js';
import { makeSky } from './view/sky.js';
import { makePost } from './view/post.js';
import { petalColours } from './view/palette.js';
import { CELL_W, CELL_H, SLOTS } from './view/glsl.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export function createView(canvas, h) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
  const g = grid(), N = g.n;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 30);
  const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6);
  const SH = 2048;
  const shadow = new THREE.WebGLRenderTarget(SH, SH, { depthTexture: new THREE.DepthTexture(SH, SH, THREE.UnsignedIntType) });
  shadow.depthTexture.compareFunction = THREE.LessEqualCompare; shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = THREE.LinearFilter;

  const data = (w, hgt) => { const t = new THREE.DataTexture(new Float32Array(w * hgt * 4), w, hgt, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
  const cellA = data(CELL_W, CELL_H), cellB = data(CELL_W, CELL_H), linT = data(SLOTS, 6);
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 0, 1) }, uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uNear: { value: 0 }, uFar: { value: 1 }, uHaze: { value: 0 },
    uCellA: { value: cellA }, uCellB: { value: cellB }, uLin: { value: linT }, uSea: { value: 1 },
    uShadow: { value: shadow.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uTexel: { value: 1 / SH },
  };
  const post = makePost(renderer);

  let world = null; // everything built from one sim
  function build(sim) {
    if (world) for (const s of [world.scene, world.shadowScene]) s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    const scene = new THREE.Scene(), shadowScene = new THREE.Scene(), sky = makeSky(uniforms); scene.add(sky.mesh);
    const ground = makeGround(sim), ctx = { ground, scene, shadowScene, uniforms, sim: () => h.sim };
    world = { sim, scene, shadowScene, sky, ground, planet: makePlanet(ctx), flora: makeFlora(ctx), clouds: makeClouds(ctx), beasts: makeBeasts(ctx), heat: new Float32Array(9), uid: new Int32Array(SLOTS).fill(-1), shown: new Int16Array(N).fill(-2) };
    sync(10);
    let best = -1;
    for (let i = 0; i < 36; i++) {
      const lon = (i / 36) * 2 * Math.PI, x = Math.sin(lon), z = Math.cos(lon), y = 0.25; let v = 0;
      for (let c = 0; c < N; c++) if (sim.world.elev[c] > 0) { const d = g.pos[c * 3] * x + g.pos[c * 3 + 1] * y + g.pos[c * 3 + 2] * z; if (d > 0.3) v += d * (1 + 2 * sim.world.B[c]) * (1 - sim.world.ice[c]); }
      if (v > best) { best = v; cam.lon = lon - 0.15; }
    }
  }

  // What is shown trails what is: blossoms fade before another kind takes the ground.
  function sync(dt) {
    const w = world, W = h.sim.world, a = cellA.image.data, b = cellB.image.data, k = 1 - Math.exp(-dt * 1.6), slow = 1 - Math.exp(-dt * 0.8), shown = w.shown, sea = W.seaLevel();
    for (let i = 0; i < SLOTS; i++) {
      const l = W.lineages[i];
      if (!l || w.uid[i] === l.uid) continue;
      w.uid[i] = l.uid; paint(linT.image.data, i, l); linT.needsUpdate = true;
    }
    for (let c = 0, o = 0; c < N; c++, o += 4) {
      const dry = W.elev[c] + W.cone[c] > sea, L = dry ? W.lin[c] : -1;
      if (shown[c] === -2) { shown[c] = L; a[o] = W.B[c]; a[o + 1] = Math.max(0, L); a[o + 2] = W.ice[c]; b[o] = W.T[c]; b[o + 1] = W.W[c]; }
      if (dry && L !== shown[c] && L >= 0) { a[o] -= dt * 1.4; if (a[o] <= 0.02) { a[o] = 0; shown[c] = L; a[o + 1] = L; } }
      else a[o] += (W.B[c] - a[o]) * k;
      a[o + 2] += (W.ice[c] - a[o + 2]) * slow; a[o + 3] += (W.wood[c] - a[o + 3]) * slow;
      b[o] += (W.T[c] - b[o]) * slow; b[o + 1] += (W.W[c] - b[o + 1]) * slow;
      b[o + 2] += ((W.fire[c] ? 1 : 0) - b[o + 2]) * k; b[o + 3] += (Math.max(0, W.rot[c]) - b[o + 3]) * k;
    }
    cellA.needsUpdate = cellB.needsUpdate = true;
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
    const dpr = Math.min(2, devicePixelRatio) * scale;
    renderer.setPixelRatio(1); renderer.setSize(Math.round(width * dpr), Math.round(height * dpr), false);
    post.size(Math.round(width * dpr), Math.round(height * dpr));
    camera.aspect = width / height; camera.updateProjectionMatrix(); 
  }
  let scale = 1;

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
    const far = portrait ? (4.95 * height) / width / 1.18 : 6.15, dist = Math.exp(mix(Math.log(far), Math.log(0.62), c.zoom)), pitch = 1.02 * ease(clamp((c.zoom - 0.25) / 0.75, 0, 1));
    target.copy(F).multiplyScalar(1.015 * ease(clamp(c.zoom * 1.6, 0, 1)));
    camera.position.copy(target).addScaledVector(F, Math.cos(pitch) * dist).addScaledVector(U, -Math.sin(pitch) * dist);
    camera.up.copy(U).multiplyScalar(Math.cos(pitch)).addScaledVector(F, Math.sin(pitch));
    camera.lookAt(target);
    camera.near = Math.max(0.02, dist * 0.08); camera.far = dist + 8;
    camera.setViewOffset(width, height, 0, (portrait ? 0.02 : 0.042) * height * (1 - z), width, height); camera.updateMatrixWorld();
    // The lamp hangs over your left shoulder; the season moves it north and south.
    const sun = uniforms.uSun.value; sun.copy(F).multiplyScalar(0.56).addScaledVector(R, -0.62).addScaledVector(U, 0.46).normalize();
    sun.y = mix(sun.y, Math.sin((s.decl ?? 0) * 1.3), 0.35); sun.normalize();
    uniforms.uFar.value = dist + 0.15; uniforms.uEye.value.copy(camera.position); uniforms.uNear.value = z;
    post.u.uNear.value = z;
  }

  function castShadows() {
    const sun = uniforms.uSun.value, z = uniforms.uNear.value, half = mix(1.24, 0.5, z);
    tmp.copy(F).multiplyScalar(z * 0.95);
    sunCam.left = sunCam.bottom = -half; sunCam.right = sunCam.top = half; sunCam.updateProjectionMatrix();
    sunCam.position.copy(tmp).addScaledVector(sun, 3); sunCam.up.set(0, 1, 0); if (Math.abs(sun.y) > 0.95) sunCam.up.set(1, 0, 0); sunCam.lookAt(tmp); sunCam.updateMatrixWorld();
    uniforms.uShadowM.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
    renderer.setRenderTarget(shadow); renderer.clear(); renderer.render(world.shadowScene, sunCam);
  }

  // A slower machine gets fewer pixels rather than fewer frames.
  let late = 0;
  function pace(dt) {
    if (!h.ready || h.catchup || document.hidden) return;
    late = clamp(late + (h.stats.fps < 46 ? dt : -dt * 0.5), 0, 5);
    if (late >= 5 && scale > 0.6) { late = 0; scale = Math.max(0.6, scale - 0.15); resize(); }
  }

  let time = 0;
  function frame(dt, alpha = 1) {
    if (!world || world.sim !== h.sim) { build(h.sim); resize(); }
    time += dt * (h.speed > 0 ? 1 : 0); pace(dt);
    const w = world, s = h.sim.state;
    uniforms.uTime.value = time; post.u.uTime.value = time;
    uniforms.uSea.value += (w.ground.seaRadius() - uniforms.uSea.value) * Math.min(1, dt * 2);
    uniforms.uHaze.value += (s.haze * 2 - uniforms.uHaze.value) * Math.min(1, dt);
    sync(dt);
    moveCamera(dt);
    s.sites.forEach((v, i) => { w.heat[i] += ((v.on > 0 ? 1 : 0) - w.heat[i]) * Math.min(1, dt * 1.2); const d = w.ground.siteDir[i]; w.planet.sites[i].set(d[0], d[1], d[2], w.heat[i]); });
    const rose = w.ground.updateCones(dt); if (rose.length) { w.planet.refresh(); for (const i of rose) w.flora.lift(w.ground.siteDir[i]); }
    w.clouds.update(dt, uniforms.uNear.value, w.heat);
    w.beasts.update(dt * (h.speed > 0 ? 1 : 0), time, alpha, w.heat);
    w.flora.update(camera, uniforms.uSun.value, uniforms.uNear.value);
    w.sky.u.uAspect.value.copy(post.u.uAspect.value); w.sky.u.uTurn.value = cam.lon; w.sky.u.uPitch.value = cam.lat * (1 - uniforms.uNear.value);
    w.sky.u.uWarm.value += (clamp((s.stat.temperature ?? 14) / 24, 0, 1) - w.sky.u.uWarm.value) * dt * 0.2;
    w.sky.paint(renderer, width / height);
    castShadows();
    renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(w.scene, camera);
    post.run();
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(px, py) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, r = 1.02, b = o.dot(d), q = b * b - o.lengthSq() + r * r;
    if (q < 0) return null;
    const p = o.clone().addScaledVector(d, -b - Math.sqrt(q)).normalize();
    return { x: ((Math.atan2(p.x, p.z) / (2 * Math.PI)) % 1 + 1) % 1, y: Math.acos(clamp(p.y, -1, 1)) / Math.PI, cell: world.ground.nearest(p.x, p.y, p.z, 0) };
  }
  function project(c, lift = 1.03) {
    tmp.set(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2]); const front = tmp.dot(uniforms.uEye.value) > 1;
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
    frame, pick, project, resize, cam, camera, circle,
    axis(by = 0) {
      const q = [1.42, 1.06, -1.06, -1.42].map((y) => dot2(0, y, 0)), x = (q[0].x + q[3].x) / 2, y = (q[0].y + q[3].y) / 2, c = Math.cos(by), s = Math.sin(by);
      return q.map((p) => ({ ...p, x: x + (p.x - x) * c - (p.y - y) * s, y: y + (p.x - x) * s + (p.y - y) * c }));
    },
    touched(id, cell, l) { if (id === 'comet') world.beasts.fall(cell); else world.beasts.scatterMotes(cell, id, l); },
    moment(e) { if (e.type === 'eruption') world.beasts.scatterMotes(e.c, 'wake'); },
    turn(dx, dy, dt) { const k = (mix(1, 0.16, cam.zoom) * 2.6) / Math.min(width, height); cam.lon -= dx * k; cam.lat += dy * k; if (dt > 0) { cam.vLon = mix(cam.vLon, (-dx * k) / dt, 0.4); cam.vLat = mix(cam.vLat, (dy * k) / dt, 0.4); } cam.idle = 0; },
    zoom(d) { cam.zoomTo = clamp(cam.zoomTo + d, 0, 1); cam.idle = 0; },
    face(c) { const lon = Math.atan2(g.pos[c * 3], g.pos[c * 3 + 2]); let d = lon - cam.lon; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; cam.vLon = d * 1.9; cam.vLat = (g.lat[c] * 0.8 - cam.lat) * 1.9; cam.idle = 0; },
    goto(c) { cam.lon = Math.atan2(g.pos[c * 3], g.pos[c * 3 + 2]); cam.lat = clamp(g.lat[c], -1.2, 1.2); cam.vLon = cam.vLat = 0; },
    parts: () => ({ world, renderer, post }),
    setScale(s) { scale = s; resize(); },
  };
}
