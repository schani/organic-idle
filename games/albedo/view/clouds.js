import * as THREE from 'three';
import { COMMON, LIGHT, NOISE } from './glsl.js';
import { DEPTH_FS } from './flora.js';
import { grid, icosphere } from '../globe.js';

const MAX = 120, PUFFS = 13, SMOKE = 90;
const VS = /* glsl */ `precision highp float; precision highp int; uniform mat4 projectionMatrix, viewMatrix;
in vec3 position; in vec4 iPos; in vec4 iMid; in vec4 iTone;
out vec3 vPos, vN, vUp; out vec4 vTone; out float vEdge;
${COMMON}${NOISE}
#ifdef DEPTH
uniform mat4 uShadowM;
#endif
void main(){
  if (iPos.w < .0005) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 up = normalize(iPos.xyz), n = normalize(position);
  float lump = vnoise(n * 2.1 + iTone.x * 40. + vec3(0., uTime * .05, 0.)) - .5, fine = vnoise(n * 5.3 + iTone.x * 90.) - .5;
  vec3 p = n * iPos.w * (1. + .42 * lump + .16 * fine);
  p -= up * dot(p, up) * (dot(p, up) < 0. ? .55 : .12); // flat bases, heaped tops
  vPos = iPos.xyz + p; vUp = up; vTone = iTone;
  vN = normalize(mix(normalize(n + (vec3(lump) * .5)), normalize(vPos - iMid.xyz + up * iMid.w * .35), .45));
  vEdge = dot(p, up) / iPos.w;
#ifdef DEPTH
  gl_Position = uShadowM * vec4(vPos, 1.);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
#endif
}`;
const FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos, vN, vUp; in vec4 vTone; in float vEdge; out vec4 o;
${COMMON}${NOISE}${LIGHT}
void main(){
  vec3 v = normalize(uEye - vPos), n = normalize(vN);
  float f = fbm3(vPos * 62.) - .5; n = normalize(n + (f * .5) * (v * .6 + vUp * .4));
  vec3 gn = normalize(cross(dFdx(vPos), dFdy(vPos))); float face = abs(dot(gn, v)), rim = dot(normalize(vN), v);
  float soft = smoothstep(.02, .30, face + f * .35) * vTone.w * 1.12 + (h13(vec3(gl_FragCoord.xy, 3.)) - .5) * .2 * (1. - smoothstep(.1, .34, face));
  if (soft < .04) discard;
  float e = dot(vUp, uSun), nl = dot(n, uSun), day = smoothstep(-.16, .2, e);
  float sh = mix(.55, 1., sunShadow(vPos + n * .012, n));
  vec3 sunny = sunTint(e) * smoothstep(-.12, .12, e) * smoothstep(-.55, .9, nl) * .98 * sh;
  vec3 shade = mix(mix(vec3(.24, .25, .46), vec3(.40, .40, .62), .5 + .5 * dot(n, vUp)), mix(vec3(.42, .47, .64), vec3(.66, .71, .82), .5 + .5 * dot(n, vUp)), day);
  vec3 dusk = vec3(.42, .16, .16) * smoothstep(-.3, -.02, e) * smoothstep(.3, .0, e);
  vec3 c = vTone.yyy * (sunny + shade * .62 + dusk) + sunTint(e) * pow(1. - max(rim, 0.), 2.) * max(dot(-v, uSun), 0.) * .5 * day;
  c = mix(c, c * vec3(.42, .36, .36), vTone.z);
  o = vec4(air(c, vPos), clamp(soft, 0., 1.));
}`;

export function makeClouds({ ground, scene, shadowScene, uniforms, sim }) {
  const g = grid(), total = MAX * PUFFS + SMOKE;
  const pos = new Float32Array(total * 4), mid = new Float32Array(total * 4), tone = new Float32Array(total * 4);
  const build = (detail) => {
    const base = icosphere(detail), b = new THREE.InstancedBufferGeometry();
    b.setAttribute('position', new THREE.BufferAttribute(base.pos, 3)); b.setIndex(new THREE.BufferAttribute(base.faces, 1)); return b;
  };
  const hi = build(2), lo = build(1);
  const attr = { iPos: new THREE.InstancedBufferAttribute(pos, 4), iMid: new THREE.InstancedBufferAttribute(mid, 4), iTone: new THREE.InstancedBufferAttribute(tone, 4) };
  for (const k in attr) { attr[k].setUsage(THREE.DynamicDrawUsage); hi.setAttribute(k, attr[k]); lo.setAttribute(k, attr[k]); }
  hi.instanceCount = lo.instanceCount = total;
  const mk = (geo, fs, extra, s) => { const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, ...extra })); m.frustumCulled = false; m.renderOrder = 1; s.add(m); return m; };
  mk(hi, FS, { alphaToCoverage: true }, scene); mk(lo, DEPTH_FS, { defines: { DEPTH: 1 } }, shadowScene);

  const clouds = [];
  const cover = (c) => { const k = sim().world.K[c]; return (0.72 * k) / (k + 1); };
  const place = (c) => {
    const i = Math.floor(Math.random() * g.n);
    c.x = g.pos[i * 3]; c.y = g.pos[i * 3 + 1]; c.z = g.pos[i * 3 + 2]; c.cell = i; c.size = 0; c.need = 0.16 + 0.42 * Math.random(); c.alt = 1.105 + 0.03 * Math.random(); c.age = 0; c.dark = 0;
    c.big = 0.032 + 0.05 * Math.random() ** 1.8; const n = 6 + Math.floor(Math.random() * (PUFFS - 5)); c.stretch = 1.0 + Math.random() * 0.8; c.turn = Math.random() * 6.28;
    c.puffs = Array.from({ length: PUFFS }, (_, k) => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()); return k === 0 ? { u: 0, v: 0, w: 0.12, s: 1, t: Math.random() } : k < n ? { u: Math.cos(a) * r * 1.45, v: Math.sin(a) * r * 0.8, w: (1 - r) * 0.5 * Math.random(), s: (0.95 - 0.5 * r) * (0.72 + 0.4 * Math.random()), t: Math.random() } : null; });
  };
  for (let i = 0; i < MAX; i++) { const c = {}; place(c); clouds.push(c); }
  const smoke = Array.from({ length: SMOKE }, () => ({ life: 0 }));
  let turn = 0;

  return {
    update(dt, near, siteHeat) {
      dt = Math.min(dt, 0.1);
      clouds.forEach((c, i) => {
        c.age += dt;
        const lat = Math.asin(c.y), lon = Math.atan2(c.x, c.z);
        const e = -Math.cos(3 * lat) * 1.2, m = 0.5 * Math.sin(6 * lat) + 0.35 * Math.sin(3 * lon + 4 * lat);
        const l = Math.hypot(c.x, c.z) || 1, ex = c.z / l, ez = -c.x / l, nx = (-c.y * c.x) / l, ny = l, nz = (-c.y * c.z) / l, sp = 0.011 * dt;
        c.x += (ex * e + nx * m) * sp; c.y += ny * m * sp; c.z += (ez * e + nz * m) * sp;
        const q = Math.hypot(c.x, c.y, c.z); c.x /= q; c.y /= q; c.z /= q;
        c.cell = ground.nearest(c.x, c.y, c.z, c.cell);
        const cov = cover(c.cell), want = Math.max(0, Math.min(1, (cov - c.need) * 5 + 0.25));
        c.size += (want - c.size) * Math.min(1, dt * (c.age < 3 ? 1.4 : 0.25)); c.dark += (Math.max(0, cov - 0.42) * 2 - c.dark) * dt * 0.3;
        if (c.size < 0.02 && c.age > 4) place(c);
        const s = c.size < 0.05 ? 0 : c.big * Math.min(1, c.size * 1.15) * (1 - Math.min(1, near * 1.6) * 0.8), ca = Math.cos(c.turn), sa = Math.sin(c.turn);
        // tangent frame
        const tx = ex * ca + nx * sa, ty = ny * sa, tz = ez * ca + nz * sa, bx = -ex * sa + nx * ca, by = ny * ca, bz = -ez * sa + nz * ca;
        for (let k = 0; k < PUFFS; k++) {
          const p = c.puffs[k], o = (i * PUFFS + k) * 4;
          if (!p || !s) { pos[o + 3] = 0; continue; }
          const u = p.u * s * c.stretch, v = p.v * s, h = c.alt + p.w * s;
          pos[o] = c.x * h + tx * u + bx * v; pos[o + 1] = c.y * h + ty * u + by * v; pos[o + 2] = c.z * h + tz * u + bz * v; pos[o + 3] = s * p.s;
          mid[o] = c.x * c.alt; mid[o + 1] = c.y * c.alt; mid[o + 2] = c.z * c.alt; mid[o + 3] = s;
          tone[o] = p.t; tone[o + 1] = 1 - 0.22 * c.dark; tone[o + 2] = 0; tone[o + 3] = 1;
        }
      });
      // breath of the volcanoes
      turn += dt;
      smoke.forEach((p, i) => {
        const o = (MAX * PUFFS + i) * 4;
        if (p.life <= 0) {
          const s = Math.floor(Math.random() * siteHeat.length), hot = siteHeat[s];
          if (ground.amp[s] < 0.02 || Math.random() > dt * (0.05 + hot * 2.2)) { pos[o + 3] = 0; return; }
          const d = ground.siteDir[s], r = 1.03 + ground.amp[s];
          Object.assign(p, { life: 1, span: 5 + 4 * Math.random(), hot, d, r, j: [(Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02], t: Math.random() });
        }
        p.life -= dt / p.span;
        const a = 1 - p.life, h = p.r + a * (0.05 + 0.13 * p.hot), dr = a * a * 0.12, lat = p.d;
        const l = Math.hypot(lat[0], lat[2]) || 1, e = -Math.cos(3 * Math.asin(lat[1]));
        pos[o] = lat[0] * h + p.j[0] * (1 + a * 3) + (lat[2] / l) * e * dr; pos[o + 1] = lat[1] * h + p.j[1] * (1 + a * 3); pos[o + 2] = lat[2] * h + p.j[2] * (1 + a * 3) - (lat[0] / l) * e * dr;
        pos[o + 3] = (0.006 + a * (0.02 + 0.03 * p.hot)) * Math.min(1, p.life * 3);
        mid[o] = pos[o]; mid[o + 1] = pos[o + 1]; mid[o + 2] = pos[o + 2]; mid[o + 3] = 0.01; tone[o] = p.t; tone[o + 1] = 0.9; tone[o + 2] = p.hot * (1 - a * 0.7); tone[o + 3] = 1;
      });
      for (const k in attr) attr[k].needsUpdate = true;
    },
  };
}
