// Draws the desert. Reads the sim, never writes to it.
import * as THREE from 'three';
import { makeTerrain } from './gl/terrain.js';
import { makeSky, skyColour, sunColour } from './gl/sky.js';
import { makePost } from './gl/post.js';
import { makeThings } from './gl/things.js';
import { makeDust } from './gl/dust.js';
import { makeRig } from './camera.js';
import { makeScenes } from './scenes.js';
import { LOOKS } from './look.js';

const N = 256, DAY = 460, params = new URLSearchParams(location.search);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeView(canvas, h) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance', alpha: false });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.toneMapping = THREE.NoToneMapping; gl.autoClear = false; gl.debug.checkShaderErrors = params.has('check');
  const U = {
    uCam: { value: V() }, uVP: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uSun: { value: V(0, 1, 0) }, uSunCol: { value: V() }, uSkyUp: { value: V() }, uMoonDir: { value: V(0, -1, 0) },
    uKey: { value: V() }, uKeyDir: { value: V(0, 1, 0) }, uHaze: { value: 0.0032 }, uHazeCol: { value: V(1, 0.8, 0.6) }, uWind: { value: new THREE.Vector4(1, 0, 0.5, 0) }, uRip: { value: new THREE.Vector4() }, uBlow: { value: 0 },
    uFocus: { value: V() }, uMark: { value: new THREE.Vector4() }, uWaterView: { value: 0 }, uGale: { value: new THREE.Vector4(1, 0, 0, 0) }, uLine: { value: new THREE.Vector4() }, uLineOn: { value: 0 }, uTrack: { value: null }, uCast: { value: null }, uCastM: { value: new THREE.Matrix4() }, uCastOn: { value: 0 },
    uSand: { value: [V(), V(), V()] }, uSandB: { value: V() }, uStone: { value: [V(), V()] }, uCrag: { value: [V(), V()] }, uPebble: { value: V() }, uVeiled: { value: 0.8 }, uHeat: { value: 0 },
  };
  let look = LOOKS.home, here = null;
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; U.uTrack.value = blank; U.uCast.value = blank;
  const sky = makeSky(U), post = makePost(gl), land = makeTerrain(gl, U, () => h.sim.state);
  const things = makeThings(gl, U, () => h.sim.state, land), scene = things.scene; scene.add(land.mesh, sky.mesh);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.05, 4000);

  const eye = { x: 128, z: 128, yaw: 0.6, tilt: 0.32, dist: 46, y: 4, hour: params.has('hour') ? Number(params.get('hour')) : null };
  const posed = params.has('x'); for (const k of ['x', 'z', 'yaw', 'tilt', 'dist']) if (params.has(k)) eye[k] = Number(params.get(k));
  const dust = makeDust(U, () => h.sim.state, land); scene.add(dust.mesh); for (const s of [scene, ...things.castScenes]) gl.compile(s, cam); // all of it now, not when the first tent is pitched
  const self = { eye, U, land, things }, scenes = makeScenes(h, self), rig = makeRig(eye, cam, land, scenes);

  function placeCamera(dt, busy) {
    rig.update(dt, busy); U.uCam.value.copy(cam.position); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uFocus.value.set(eye.x, eye.y, eye.z); fan();
  }
  const ray = V();
  function fan() { // aim the ground mesh at what the camera can see
    const alt = Math.max(0.15, cam.position.y - land.height(cam.position.x, cam.position.z)); let lo = 0, hi = 0, near = 1e9, down = false;
    const yaw = Math.atan2(eye.z - cam.position.z, eye.x - cam.position.x);
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
      ray.set(i / 4 - 1, j / 2 - 1, 0.5).unproject(cam).sub(cam.position).normalize(); const f = Math.hypot(ray.x, ray.z);
      if (ray.y < -0.93) down = true;
      let a = Math.atan2(ray.z, ray.x) - yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; lo = Math.min(lo, a); hi = Math.max(hi, a);
      if (ray.y < 0) near = Math.min(near, (alt * f) / -ray.y);
    }
    if (down || hi - lo > 5) { lo = -Math.PI; hi = Math.PI; near = 0.05; }
    const r0 = Math.max(0.04, Math.min(near * 0.35, 30)); U.uFan.value.set(yaw + lo - 0.02, hi - lo + 0.04, r0, Math.log(1500 / r0));
  }

  // ——— light
  let painted = -1; const wind = { x: 1, z: 0, p: 0.8, rip: 0, bin: 0 }, light = { hour: -1, elev: 0, night: 0, noon: 0, storm: 0, exposure: 1 };
  let part = 1; // how far the clock has gone from the last tick but one to the last: the sun must not move by ticks
  function hour() { return eye.hour != null ? eye.hour / 24 : ((((h.sim.state.t - 1 + part) / 2 - 1200) / DAY + 0.285) % 1 + 1) % 1; }
  function daylight(dt) {
    const d = hour(), blow = h.sim.state.storm > 0 ? 1 : 0; let storm = mix(light.storm, blow, 1 - Math.exp(-dt * 0.4)); if (Math.abs(storm - blow) < 0.001) storm = blow;
    if (light.jump || d !== light.hour || storm !== light.storm) { if (light.jump || storm !== light.storm || Math.abs(d - painted) > 0.0004) { painted = d; relight(d, storm); sky.update(gl); } else relight(d, storm); } // the sky itself changes slowly
    // exposure follows the light, as an eye would, but not all the way
    const lum = 0.3 * U.uKey.value.x * Math.max(0.15, U.uKeyDir.value.y) + 0.55 * U.uKey.value.y * Math.max(0.15, U.uKeyDir.value.y) + U.uSkyUp.value.y * 0.9;
    light.exposure = mix(light.exposure, clamp(0.60 / Math.pow(lum + 0.004, 0.74), 0.08, 4) * (1 - 0.42 * light.night) * (1 + 0.14 * light.noon), dt > 0 && !light.jump ? 1 - Math.exp(-dt * 1.5) : 1); light.jump = false;
  }
  function relight(d, storm) {
    const p = (d + 0.75) % 1, a = p * 2 * Math.PI; // counted from sunrise, so that nothing jumps at midnight
    // the sun lingers near the horizon and never climbs overhead
    const e = Math.sin(a) > 0 ? Math.asin(Math.sin(a) * 0.57) : Math.asin(Math.sin(a) * 0.86) * 0.8, az = 0.5 + 2 * Math.PI * (p < 0.5 ? 0.86 * p : 1.14 * p - 0.14), s = V(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az));
    light.hour = d; light.elev = e; light.storm = storm; U.uSun.value.copy(s);
    const dust = look.dust + 2.2 * storm, noon = light.noon = smooth(0.2, 0.55, e), sc = sunColour(Math.max(e, -0.03), dust), white = (sc[0] + sc[1] + sc[2]) / 3; sc.forEach((v, i) => { sc[i] = mix(v, white, 0.5 * noon); }); const dim = smooth(-0.04, 0.03, e) * (1 - 0.72 * storm);
    U.uSunCol.value.set(sc[0], sc[1], sc[2]).multiplyScalar(20 * dim);
    const me = 0.62 + 0.25 * Math.sin(a * 0.5), ma = az + Math.PI * 0.8; U.uMoonDir.value.set(Math.cos(me) * Math.cos(ma), Math.sin(me) * smooth(0.12, -0.2, e) - 0.3 * smooth(-0.1, 0.2, e), Math.cos(me) * Math.sin(ma)).normalize();
    const night = light.night = smooth(-0.06, -0.26, e), moon = night * (1 - 0.6 * storm) * 0.62;
    const byMoon = moon * 0.95 > (U.uSunCol.value.x + U.uSunCol.value.y) * 0.5;
    if (byMoon) { U.uKey.value.set(0.24, 0.36, 0.60).multiplyScalar(moon * 0.95); U.uKeyDir.value.copy(U.uMoonDir.value); } else { U.uKey.value.copy(U.uSunCol.value); U.uKeyDir.value.copy(s); if (s.y < 0.004) U.uKeyDir.value.y = 0.004; }
    U.uSoft.value = 0.02 + 0.03 * storm; U.uHaze.value = mix(0.0032 - 0.0013 * smooth(0.3, 0.8, e), 0.0095, storm);
    const m = sky.mat.uniforms, ns = [0.0026, 0.0046, 0.0100].map((q, i) => (q * (0.35 + night) * 2.2 + [0.011, 0.012, 0.022][i] * (1 - night)) * smooth(0.05, -0.09, e));
    m.uDir.value.copy(s); m.uDust.value = dust; m.uNight.value.set(...ns); m.uVeil.value = storm * 0.75;
    const sun = [s.x, s.y, s.z]; let up = [0, 0, 0], ring = [0, 0, 0];
    const dirs = [[0, 1, 0], [0.7, 0.71, 0], [-0.7, 0.71, 0], [0, 0.71, 0.7], [0, 0.71, -0.7]];
    for (const q of dirs) { const c = skyColour(q, sun, dust); for (let i = 0; i < 3; i++) up[i] += (c[i] * 52) / dirs.length + ns[i] / dirs.length; }
    for (let i = 0; i < 3; i++) ring[i] = up[i];
    U.uSkyUp.value.set(...up).multiplyScalar(1.9 - 0.75 * smooth(0.25, 0.8, e));
    const day = Math.max(0, Math.sin(Math.max(e, 0))); m.uVeilCol.value.set(0.9, 0.5, 0.22).multiplyScalar(0.05 + 2.2 * day);
    const u = sky.dome.uniforms; u.uDisc.value.set(sc[0], sc[1], sc[2]).multiplyScalar(900 * (1 - 0.985 * storm)); u.uStars.value = 2.4 * smooth(-0.05, -0.2, e) * (1 - storm); u.uTurn.value = d * 6.283; u.uMoonLit.value = smooth(-0.02, -0.15, e) * (1 - storm) * 1.5;
  }
  function weather(dt, now) {
    const s = h.sim.state, k = 1 - Math.exp(-dt / 5); wind.x = mix(wind.x, s.cos, k); wind.z = mix(wind.z, s.sin, k); wind.p = mix(wind.p, s.power, k);
    const l = Math.hypot(wind.x, wind.z) || 1; U.uWind.value.set(wind.x / l, wind.z / l, clamp((wind.p - 0.55) * 0.9, 0, 1.4) * Math.min(1, l), wind.p);
    const slow = 1 - Math.exp(-dt / 45); wind.rx = mix(wind.rx ?? s.cos, s.cos, slow); wind.rz = mix(wind.rz ?? s.sin, s.sin, slow);
    const q = (Math.atan2(wind.rz, wind.rx) / (2 * Math.PI)) * 16, b = Math.floor(q); U.uRip.value.set((b / 16) * 2 * Math.PI, ((b + 1) / 16) * 2 * Math.PI, smooth(0, 1, q - b), 0);
    U.uTime.value = now % 4096; U.uGale.value.set(wind.x / l, wind.z / l, now % 4096, light.storm ?? 0);
  }

  function arrive(s) { // a desert comes into view
    here = s; look = LOOKS[s.world]; const c = (u, v) => u.set(...v);
    look.sand.forEach((v, i) => c(U.uSand.value[i], v)); look.stone.forEach((v, i) => c(U.uStone.value[i], v)); look.crag.forEach((v, i) => c(U.uCrag.value[i], v)); c(U.uPebble.value, look.pebble); U.uVeiled.value = look.veil; U.uSandB.value.set(...look.sand[1]).multiplyScalar(0.92);
    land.restart(); things.restart(look, s.world); light.jump = true;
  }
  const fixed = Number(params.get('res') ?? 0), most = Math.min(devicePixelRatio || 1, 2); let scale = fixed || most, W = 0, H = 0, drawn = 0, first = true;
  function size() {
    const w = innerWidth, q = innerHeight; scale = (fixed || most) * h.quality; if (w === W && q === H && drawn === scale) return; W = w; H = q; drawn = scale; canvas.style.width = w + 'px'; canvas.style.height = q + 'px';
    gl.setPixelRatio(1); const a = Math.round(w * scale), b = Math.round(q * scale); gl.setSize(a, b, false); post.resize(a, b); land.resize(a, b); cam.aspect = w / q; cam.fov = w < q ? 56 : 42; cam.updateProjectionMatrix();
  }

  const mark = { // a ring on the sand
    t: 9, held: false, r: 1, set(x, z, r, held = false) { const m = U.uMark.value; m.x = x; m.y = z; mark.r += (r - mark.r) * (mark.held === held ? 0.2 : 1); m.z = mark.r; m.w = held ? 0.55 : 0.8; mark.held = held; mark.t = 0; }, off() { mark.held = false; U.uMark.value.w = 0; }, ping(x, z, r) { mark.set(x, z, r); mark.r = r; mark.t = 0; mark.grow = r; },
    step(dt) { const m = U.uMark.value; mark.t += dt; if (mark.grow) { m.z = mark.grow * (0.3 + 1.2 * Math.min(1, mark.t)); m.w = Math.max(0, 0.9 - mark.t); if (mark.t > 1) mark.grow = 0; } else if (!mark.held && mark.t > 0.25) m.w = Math.max(0, m.w - dt * 2); },
  };
  const line = { set(a, b, c, d) { U.uLine.value.set(a, b, c, d); U.uLineOn.value = 1; }, off() { U.uLineOn.value = 0; } };

  return {
    mark, line, water: 0, get scale() { return scale; }, eye, light, U, land, cam, gl, scene, things, rig, posed, busy: false,
    visit(x, z, dist, high) { rig.fly({ x, z, ...scenes.view(x, z, dist, high) }, 3); }, heard(ev) { if (scenes.heard(ev)) rig.hurry(); },
    frame({ dt, now, alpha }) {
      const s = h.sim.state, fresh = s !== here; if (fresh) arrive(s); size(); if (fresh) land.update(0); mark.step(dt); U.uWaterView.value += (this.water - U.uWaterView.value) * (1 - Math.exp(-dt * 3));
      weather(fresh ? 1e9 : dt, now); part = alpha; daylight(first ? 0 : dt);
      if (fresh && !(first && posed)) rig.begin(scenes.opening());
      placeCamera(fresh ? 0 : dt, this.busy);
      land.update(dt * Math.max(1, h.speed));
      things.update({ dt, speed: h.speed, alpha, now, cam, dist: eye.dist, night: light.night, first: fresh });
      dust.update(dt, things.smokes, eye.dist);
      land.light(cam); sky.dome.uniforms.uInv.value.copy(U.uVP.value).invert();
      gl.setRenderTarget(post.target); gl.clear(true, true, false);
      gl.render(scene, cam);
      const p = post.last.uniforms; p.uExposure.value = light.exposure; p.uTime.value = now % 61; p.uNightly.value = light.night; p.uHeat.value = U.uHeat.value = smooth(0.3, 0.55, light.elev) * (1 - light.storm);
      const hz = V(cam.position.x + Math.cos(eye.yaw) * 900, cam.position.y, cam.position.z + Math.sin(eye.yaw) * 900).project(cam); p.uHorizon.value = hz.y * 0.5 + 0.5;
      post.finish(6 / light.exposure * 0.3);
      first = false; rig.turnPage();
    },
  };
}
