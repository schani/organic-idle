// Everything airborne: sand off the crests, smoke, rain, locusts.
import * as THREE from 'three';
import { HEAD, NOISE, AIR, LIGHT } from './glsl.js';

const N = 256, CREST = 1100, SMOKE = 160, RAIN = 900, CLOUD = 46, AIRS = CREST + SMOKE + RAIN + CLOUD, HAZE = 90, ALL = AIRS + HAZE + 9000;
const toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };

const VERT = HEAD + NOISE + AIR + /* glsl */ `
in vec2 position; in vec4 eA; in vec4 eB; in vec4 eC; uniform mat4 uVP; uniform float uTime; uniform vec3 uFocus; uniform sampler2D uFine; uniform vec4 uSwarm;
out vec2 vQ; out vec3 vP; out float vA; flat out float vK; flat out float vS; out vec4 vAir;
void main() {
  float kind = eA.w, seed = eB.x, life = eB.w, ph = fract(uTime / life + seed), age = ph * life; vec3 p = eA.xyz, w = vec3(eC.x, 0., eC.y); vec2 q = position; vec3 v, right, up; float len, wid; vA = eB.z;
  if (kind < .5) { float r = fract(seed * 77.); p.y = textureLod(uFine, p.xz / 256., 0.).r; p += w * age * (2.2 + 2.6 * r) * eC.z; p.y += .10 + .55 * r * sin(min(1., ph * 1.5) * 1.57) * eC.z - 1.5 * ph * ph * (1. - r); len = eB.y * (1.4 + 5.2 * ph); wid = eB.y * (.2 + .95 * ph); vA *= smoothstep(0., .1, ph) * pow(1. - ph, 1.4); right = normalize(w + vec3(0., .1 * (r - .5), 0.)); }
  else if (kind < 1.5) { p += w * ph * ph * 3.2 * eC.z; p.x += .12 * sin(age * 1.3 + seed * 40.); p.y += 2.6 * ph; len = wid = eB.y * (.35 + 2.2 * ph); vA *= smoothstep(0., .08, ph) * pow(1. - ph, 1.5); right = vec3(0.); }
  else if (kind < 2.5) { p.y += mix(26., 0., ph); p += w * (1. - ph) * -3.; right = normalize(vec3(w.x * 3., -26., w.z * 3.)); len = 1.5; wid = .0009 * length(p - uCam); vA *= .55; }
  else if (kind > 3.5) { // the swarm: a rolling cloud, thickest low down
    float t = uTime, r = length(p.xz), a = t * (.12 + .2 * eC.x) * (eC.y > .5 ? 1. : -1.); vec2 h = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz * (.45 + .55 * r) * (8.5 + 2.5 * sin(t * .23 + eC.x * 6.)); float up1 = p.y * p.y * 5.5 * (1. - .55 * r * r) * (.7 + .3 * sin(t * (.6 + eC.y) + eC.x * 40.));
    p = uSwarm.xyz + vec3(h.x, 0., h.y); p.xz += .5 * sin(t * vec2(2.1, 1.7) * (.6 + eC.y) + eC.xy * 50.); p.y = textureLod(uFine, p.xz / 256., 0.).r + .12 + up1 + .12 * sin(t * 5. + eC.x * 90.); float far = length(p - uCam); vA *= uSwarm.w;
    if (kind > 4.5) { len = wid = eB.y; right = vec3(0.); } else { len = max(.07, .0016 * far); wid = max(.024, .0008 * far); vec2 d = eC.xy * 2. - 1.; right = normalize(vec3(eC.z * 1.2 + d.x, .5 * d.y * sin(t * 2. + seed * 60.), eC.w * 1.2 + d.y)); vA *= .7 + .3 * sin(t * 38. + seed * 400.); } }
  else { p += vec3(sin(uTime * .05 + seed * 30.), .4 * sin(uTime * .1 + seed * 50.), cos(uTime * .04 + seed * 20.)) * 1.2; len = wid = eB.y; right = vec3(0.); }
  v = normalize(uCam - p); if (kind > .5 && (kind < 1.5 || kind > 2.5) && abs(kind - 4.) > .4) right = normalize(cross(vec3(0., 1., 0.), v)); up = normalize(cross(v, right)); right = normalize(cross(up, v)) * max(.25, length(right - v * dot(v, right)));
  p += right * q.x * len + up * q.y * wid; vP = p; vQ = q; vK = kind; vS = seed; vA *= smoothstep(.6, 2.5, length(p - uCam)); gl_Position = uVP * vec4(p, 1.); if (vA < .003) gl_Position = vec4(2., 2., 2., 1.); else vAir = air(p);
}`;
const FRAG = HEAD + NOISE + AIR + LIGHT + /* glsl */ `
in vec2 vQ; in vec3 vP; in float vA; flat in float vK; flat in float vS; in vec4 vAir; out vec4 o; uniform sampler2D uFine; uniform vec3 uSandB;
void main() {
  float r = dot(vQ, vQ); if (r > 1.) discard; float a = vA * (exp(-r * 3.2) - .04), g = textureLod(uFine, vP.xz / 256., 0.).r; vec3 d = normalize(vP - uCam); float f = max(0., dot(d, uKeyDir)), sh = sunAt(vP); vec3 c;
  vec3 up = skyLight(vec3(0., 1., 0.), vec4(0., 0., 0., 1.));
  if (vK < .5) { a *= .1 + 1.5 * vnoise(vQ * vec2(1.7, 3.) + vS * 90.) * vnoise(vQ * vec2(3., 8.) + vS * 50.) * 1.6; a *= smoothstep(-.03, .10, vP.y - g); c = uSandB * (uKey * sh * (.34 + 1.5 * pow(f, 6.)) + up * .9); }
  else if (vK < 1.5) { a *= .4 + .9 * vnoise(vQ * 1.9 + vS * 60.); c = vec3(.42, .38, .35) * (uKey * sh * (.35 + .8 * pow(f, 5.)) + up); }
  else if (vK < 2.5) { a *= smoothstep(-.1, .2, vP.y - g); c = vec3(.75, .8, .85) * (up * 1.3 + uKey * .12 + uKey * pow(f, 8.)); }
  else if (vK > 4.5) { a *= .4 + .9 * vnoise(vQ * 2.2 + vS * 40. + .1 * vP.xz); c = vec3(.13, .085, .045) * (uKey * sh * (.3 + .9 * pow(f, 5.)) + up); }
  else if (vK > 3.5) { a = vA * smoothstep(1., .55, r); c = mix(vec3(.13, .08, .045), vec3(.5, .38, .2), step(.88, fract(vS * 91.))) * (uKey * sh * (.35 + 1.1 * pow(f, 4.)) + up * .8); }
  else { float n = vnoise(vQ * 1.6 + vS * 50.) * .6 + vnoise(vQ * 4. + vS * 20.) * .4; a *= smoothstep(.1, .7, n + .5 - r * .6); c = vec3(.55, .55, .6) * (up * 1.1 + uKey * (.14 + .6 * pow(f, 6.))) * (.7 + .3 * vQ.y); }
  a = clamp(a, 0., 1.); o = vec4(mix(c, vAir.rgb, vAir.a) * a, a);
}`;

export function makeDust(U, sim, land) {
  U.uSwarm = { value: new THREE.Vector4() };
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const [A, B, C] = ['eA', 'eB', 'eC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ALL * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; }); geo.instanceCount = ALL; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mesh = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); mesh.frustumCulled = false; mesh.renderOrder = 10;
  const turn = new Int32Array(ALL).fill(-1), seeds = Float32Array.from({ length: ALL }, Math.random), R = Math.random; let edges = [], since = 9, late = 9;
  function put(i, x, y, z, kind, size, alpha, life, wx, wz, p) { A.array.set([x, y, z, kind], i * 4); B.array.set([seeds[i], size, alpha, life], i * 4); C.array.set([wx, wz, p, 0], i * 4); }
  for (let i = AIRS; i < ALL; i++) { const r = Math.sqrt(R()), a = R() * 6.283, haze = i < AIRS + HAZE; A.array.set([Math.cos(a) * r, R(), Math.sin(a) * r, haze ? 5 : 4], i * 4); B.array.set([seeds[i], haze ? 2.4 + 2.6 * R() : 1, haze ? 0.6 : 0.95, 1], i * 4); C.array.set([R(), R(), 0, 0], i * 4); }
  const swarm = { x: 0, z: 0, on: 0 };
  function locusts(q, e, dt) {
    const g = 1 - Math.exp(-dt * 1.6), u = U.uSwarm.value; if (q) { if (swarm.on < 0.01) { swarm.x = q.x; swarm.z = q.y; } swarm.x += toward(swarm.x, q.x) * g; swarm.z += toward(swarm.z, q.y) * g; }
    swarm.on += ((q ? 1 : 0) - swarm.on) * g * 0.6; u.set(e.x + toward(e.x, swarm.x), 0, e.z + toward(e.z, swarm.z), swarm.on);
  }
  function lips(s, w) { // crests near the eye with a drop behind them
    const H = land.shown, e = U.uFocus.value, reach = Math.min(90, 12 + e.w0 * 1.6); edges = []; const ax = Math.round(w.x * 2), az = Math.round(w.y * 2);
    for (let k = 0; k < 2600; k++) { const r = reach * Math.sqrt(R()), a = R() * 6.283, X = e.x + Math.cos(a) * r, Z = e.z + Math.sin(a) * r, x = Math.floor(X) & 255, z = Math.floor(Z) & 255, h = H[z * N + x], fall = h - H[((z + az) & 255) * N + ((x + ax) & 255)], rise = h - H[((z - az) & 255) * N + ((x - ax) & 255)]; if (fall > 0.75 && rise > -0.25 && h - s.B[z * N + x] > 1.4) edges.push(X, Z, Math.min(1, fall / 2)); }
  }
  return {
    mesh,
    update(dt, smokes, dist) {
      const s = sim(), w = U.uWind.value, t = U.uTime.value, e = U.uFocus.value; e.w0 = dist * 0.8; since += dt; if (since > 0.7) { since = 0; lips(s, w); }
      locusts(s.swarm, e, dt); geo.instanceCount = swarm.on > 0.01 ? ALL : AIRS;
      const sh = s.shower, wet = sh && s.t - sh.t < 50; late += dt; if (late < 0.1 && !wet) return; late = 0; // the rest is done ten times a second, a little ahead: a grain is moved when it has all but faded
      let lo = AIRS, hi = 0; const n = edges.length / 3, gust = Math.max(0, w.z), near = Math.min(1, 14 / dist + 0.25);
      for (let i = 0; i < AIRS; i++) {
        const life = B.array[i * 4 + 3] || 1, rain = i >= CREST + SMOKE && i < CREST + SMOKE + RAIN, at = rain ? t : t + 0.1; if (Math.floor(at / life + seeds[i]) === turn[i]) continue; let l = life; const seen = B.array[i * 4 + 2] > 0;
        if (i < CREST) { l = 1.6 + seeds[i] * 2.2; if (n && gust > 0.05) { const q = ((R() * n) | 0) * 3; put(i, edges[q] + (R() - 0.5), land.height(edges[q], edges[q + 1]), edges[q + 1] + (R() - 0.5), 0, 0.3 + 0.7 * R(), 0.42 * Math.min(1, gust * 1.6) * edges[q + 2] * (0.35 + 0.65 * near), l, w.x, w.y, 0.35 + 0.6 * w.w); } else put(i, 0, -99, 0, 0, 0, 0, l, 1, 0, 0); }
        else if (i < CREST + SMOKE) { l = 5 + seeds[i] * 4; const q = smokes.length ? smokes[i % smokes.length] : null; if (q) put(i, q[0], q[1], q[2], 1, 0.4, Math.min(0.5, (q[3] ?? 0.5) * Math.min(1, 6 / (SMOKE / smokes.length) + 0.25)), l, w.x, w.y, 0.4 + 0.6 * w.z); else put(i, 0, -99, 0, 1, 0, 0, l, 1, 0, 0); }
        else { l = rain ? 0.7 + seeds[i] * 0.4 : 3 + seeds[i] * 2;
          if (!wet) put(i, 0, -99, 0, rain ? 2 : 3, 0, 0, l, 1, 0, 0);
          else { const X = e.x + toward(e.x, sh.x * N), Z = e.z + toward(e.z, sh.y * N), k = rain, r = sh.r * N * 0.62 * Math.sqrt(R()), a = k ? R() * 6.283 : seeds[i] * 6283, q = k ? r : sh.r * N * 0.8 * Math.sqrt((seeds[i] * 97) % 1), x = X + Math.cos(a) * q, z = Z + Math.sin(a) * q; put(i, x, k ? land.height(x, z) : 27 + ((seeds[i] * 31) % 1) * 4, z, k ? 2 : 3, 7 + ((seeds[i] * 53) % 1) * 8, k ? 0.34 : 0.55 * Math.min(1, (50 - (s.t - sh.t)) / 12), l, w.x, w.y, 1); } }
        turn[i] = Math.floor(at / l + seeds[i]); if (seen || B.array[i * 4 + 2] > 0) { lo = Math.min(lo, i); hi = i + 1; }
      }
      if (hi) for (const a of [A, B, C]) { a.addUpdateRange(lo * 4, (hi - lo) * 4); a.needsUpdate = true; }
    },
  };
}
