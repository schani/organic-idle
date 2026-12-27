// Everything that moves by itself: herds, whales, moths, butterflies, fireflies, the moon, the ring and falling ice.
import * as THREE from 'three';
import { COMMON, LIGHT, NOISE, PULSES } from './glsl.js';
import { DEPTH_FS } from './flora.js';
import { send } from './send.js';
import { grid, icosphere } from '../globe.js';
import { petalColours } from './palette.js';

const LAVA = [[1.15, 0.24, 0.02], [1.3, 0.55, 0.08], [0.8, 0.1, 0.01], [0.1, 0.07, 0.07]], FLAME = [[1.2, 0.30, 0.02], [1.25, 0.46, 0.05], [1.0, 0.13, 0.01]];
const HEAD = `precision highp float; precision highp int;\n`, CAM = `uniform mat4 projectionMatrix, viewMatrix;\n`;
const FS = HEAD + /* glsl */ `in vec3 vPos, vN, vUp, vCol; in vec2 vMix; out vec4 o; ${COMMON}${NOISE}${LIGHT}
void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; o = vec4(air(lit(vCol, n, vUp, vPos + uSun * .006, vMix.x, .3) + vCol * vMix.y, vPos), 1.); }`;

// Parts are ellipsoids and slabs merged into one mesh: position, normal, colour, and a joint for the shader to swing.
function builder() {
  const p = [], n = [], c = [], j = [], idx = [], ball = icosphere(2);
  return {
    ball(at, r, col, joint = 0, rough = 0) {
      const b = p.length / 3;
      for (let i = 0; i < ball.n; i++) {
        const x = ball.pos[i * 3], y = ball.pos[i * 3 + 1], z = ball.pos[i * 3 + 2], w = 1 + rough * (Math.sin(x * 9 + y * 7) * Math.sin(y * 11 + z * 8) + Math.sin(z * 13 + x * 5) * 0.5);
        p.push(at[0] + x * r[0] * w, at[1] + y * r[1] * w, at[2] + z * r[2] * w); n.push(x / r[0], y / r[1], z / r[2]);
        const s = 0.8 + 0.25 * y + (w - 1) * 1.6; c.push(col[0] * s, col[1] * s, col[2] * s); j.push(joint);
      }
      for (const f of ball.faces) idx.push(b + f);
    },
    fin(pts, col, joint, tip = col) { // a triangle fan strip: pairs of points
      const b = p.length / 3;
      pts.forEach((q, i) => { p.push(...q); n.push(0, 1, 0); const t = i / (pts.length - 1); c.push(...col.map((v, k) => v + (tip[k] - v) * t)); j.push(joint); });
      for (let i = 0; i + 2 < pts.length; i++) idx.push(b + i, b + i + 1, b + i + 2);
    },
    done(count) {
      const g = new THREE.InstancedBufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
      g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('aCol', f(c, 3)); g.setAttribute('aJoint', f(j, 1)); g.setIndex(idx);
      for (const k of ['iPos', 'iFwd', 'iTint']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
      g.instanceCount = count; return g;
    },
  };
}
const BODY_VS = /* glsl */ `
in vec3 position, normal, aCol; in float aJoint; in vec4 iPos, iFwd, iTint; out vec3 vPos, vN, vUp, vCol; out vec2 vMix;
${COMMON}
#ifdef DEPTH
uniform mat4 uShadowM;
#endif
void main(){
  if (iPos.w < 1e-4) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 up = normalize(iPos.xyz), f = normalize(iFwd.xyz - up * dot(iFwd.xyz, up) * KEEP), s = cross(up, f), u2 = cross(f, s), q = position, m = normal; float ph = iFwd.w;
  JOINTS
  vPos = iPos.xyz + (s * q.x + u2 * q.y + f * q.z) * iPos.w; vN = normalize(s * m.x + u2 * m.y + f * m.z); vUp = up;
  vCol = aCol; TINT vMix = vec2(mix(.45, 1., clamp(q.y * .8 + .3, 0., 1.)), GLOW);
#ifdef DEPTH
  gl_Position = uShadowM * vec4(vPos, 1.);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
#endif
}`;

const FLIT_VS = HEAD + CAM + /* glsl */ `
in vec2 aWing; in vec4 iAt, iRand; out vec3 vPos, vN, vUp, vCol; out vec2 vMix;
${COMMON}
void main(){
  vec4 A = cellA(iAt.w), B = cellB(iAt.w); vec3 up = normalize(iAt.xyz); float day = dayAt(up);
  float on = step(iRand.x, (A.x - .25) * 1.3) * step(.6, day) * step(6., B.x); if (on < .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 e = normalize(cross(vec3(0., 1., 0.), up)), n = cross(up, e); float t = uTime * (.35 + .3 * iRand.y) + iRand.z * 60.;
  vec2 a = vec2(sin(t) + .6 * sin(t * 2.3 + 1.), cos(t * .8) + .6 * sin(t * 1.9)) , v = vec2(cos(t) + 1.38 * cos(t * 2.3 + 1.), -.8 * sin(t * .8) + 1.14 * cos(t * 1.9));
  vec3 p = iAt.xyz  + (e * a.x + n * a.y) * .035 + up * (.045 + .012 * sin(t * 3.1)), f = normalize(e * v.x + n * v.y), s = cross(up, f);
  float flap = sin(uTime * (13. + 5. * iRand.w) + iRand.z * 40.) * .9 + .35, sg = sign(aWing.x), w = abs(aWing.x);
  vec3 wing = normalize(s * sg * cos(flap) + up * sin(flap)); float z = .0125 * (.8 + .5 * iRand.w);
  vPos = p + wing * w * z + f * aWing.y * z; vN = normalize(cross(wing, f)); vN *= sign(dot(vN, up)); vUp = up;
  vCol = mix(linTex(A.y, 2).rgb, vec3(.95, .9, .75), step(.7, iRand.y)) * mix(.35, 1.1, w); vMix = vec2(1., .1);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`;
const FLY_VS = HEAD + CAM + /* glsl */ `
in vec2 aWing; in vec4 iAt, iRand; out vec2 vQ; out vec4 vGlow; ${COMMON}
void main(){
  vec4 A = cellA(iAt.w); vec3 up = normalize(iAt.xyz); float e = height(up), night = smoothstep(.02, -.18, e);
  float t = uTime * (.25 + .2 * iRand.y) + iRand.z * 50., blink = pow(max(sin(uTime * (.9 + .5 * iRand.w) + iRand.z * 90. + dot(up, vec3(7.)) ), 0.), 3.);
  float on = night * step(iRand.x, A.x * 1.2) * (1. - smoothstep(.05, .2, A.z)) * blink; if (on < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 x = normalize(cross(vec3(0., 1., 0.), up)), y = cross(up, x);
  vec3 p = iAt.xyz + (x * sin(t * 1.3) + y * cos(t)) * .02 + up * (.03 + .02 * sin(t * 2.1));
  vec4 c = viewMatrix * vec4(p, 1.); float s = .0105 * (.6 + .7 * iRand.w); c.xy += aWing * s; vQ = aWing; vGlow = vec4(mix(vec3(1., .86, .36), vec3(.62, 1., .45), iRand.y), on);
  gl_Position = projectionMatrix * c;
}`;
const FLY_FS = `precision highp float; in vec2 vQ; in vec4 vGlow; out vec4 o; void main(){ float d = length(vQ); float g = exp(-d * d * 22.) * 5. + exp(-d * 4.5) * .55 * (1. - smoothstep(.7, 1., d)); o = vec4(vGlow.rgb * g * vGlow.a, 0.); }`;

const MOON_VS = HEAD + CAM + /* glsl */ `in vec3 position; uniform vec4 uAt; out vec3 vPos, vL; ${NOISE}
#ifdef DEPTH
uniform mat4 uShadowM;
#endif
void main(){ vec3 n = normalize(position); float d = 0.; for (int i = 0; i < 7; i++) { vec3 c = normalize(h33(vec3(float(i), 4., 7.)) - .5); float r = .28 + .34 * h13(vec3(float(i), 9., 2.)), x = distance(n, c) / r; d += x < 1. ? -.09 * r * (1. - x * x) : .05 * r * exp(-(x - 1.) * 7.); }
  d += (fbm3(n * 2.3) - .5) * .16; vL = n; vPos = uAt.xyz + n * uAt.w * (1. + d);
#ifdef DEPTH
  gl_Position = uShadowM * vec4(vPos, 1.);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
#endif
}`;
const MOON_FS = HEAD + /* glsl */ `in vec3 vPos, vL; out vec4 o; ${COMMON}${NOISE}${LIGHT}
void main(){ vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos))), v = normalize(uEye - vPos); if (dot(n, v) < 0.) n = -n; n = normalize(mix(n, vL, .35));
  vec3 c = mix(vec3(.40, .40, .44), vec3(.74, .70, .66), smoothstep(.3, .65, fbm3(vL * 3.))) * (.86 + .2 * vnoise(vL * 40.));
  vec3 col = c * (vec3(1.28, 1.13, .92) * 1.5 * max(dot(n, uSun) * .8 + .2, 0.) + vec3(.30, .36, .48)); o = vec4(mix(col, vec3(.62, .76, .86), .16 + .3 * pow(1. - max(dot(n, v), 0.), 3.)), 1.); }`;

const RING_VS = HEAD + CAM + /* glsl */ `in vec3 position, normal; in vec4 iRand; out vec3 vPos, vN; out float vT; uniform float uTime, uNear;
void main(){ float r = mix(1.42, 1.78, iRand.x) - .05 * step(.55, iRand.x) + .05 * step(.55, iRand.x) * 1.6, a = iRand.y * 6.2832 + uTime * .06 / pow(r, 1.5), s = (.0032 + .0085 * pow(iRand.w, 5.)) * (1. - smoothstep(.12, .4, uNear));
  vec3 c = vec3(cos(a) * r, (iRand.z - .5) * .018, sin(a) * r); float t = uTime * (iRand.w - .5) + iRand.z * 9.; mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); vec3 q = position, n = normal; q.xz = m * q.xz; n.xz = m * n.xz; q.xy = m * q.xy; n.xy = m * n.xy;
  vPos = c + q * s; vN = n; vT = iRand.w; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }`;
const RING_FS = HEAD + /* glsl */ `in vec3 vPos, vN; in float vT; out vec4 o; ${COMMON}${NOISE}${LIGHT}
void main(){ vec3 n = normalize(vN); float b = dot(vPos, uSun), m = length(vPos - uSun * b); float sh = b < 0. ? smoothstep(.96, 1.05, m) : 1.;
  vec3 c = mix(vec3(.80, .86, .92), vec3(.95, .88, .80), vT); vec3 col = c * (vec3(1.28, 1.13, .92) * 1.6 * max(dot(n, uSun), 0.) * sh + vec3(.34, .42, .55)); vec3 h = normalize(normalize(uEye - vPos) + uSun); col += pow(max(dot(n, h), 0.), 40.) * 1.5 * sh; o = vec4(col, 1.); }`;

export function makeBeasts({ ground, scene, shadowScene, uniforms, defines, sim }) {
  const g = grid(), P = g.pos, at = (c) => new THREE.Vector3(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]);
  const mesh = (geo, vs, fs, o = {}, s = scene) => { const { u, defines: more, ...rest } = o; const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines: { ...defines, ...more }, vertexShader: vs, fragmentShader: fs, uniforms: { ...uniforms, ...u }, side: THREE.DoubleSide, ...rest })); m.frustumCulled = false; m.renderOrder = 2; s.add(m); return m; };
  const body = (geo, keep, joints, tint, glow) => {
    const vs = BODY_VS.replace('KEEP', keep).replace('JOINTS', joints).replace('TINT', tint).replace('GLOW', glow);
    return [mesh(geo, HEAD + CAM + vs, FS), mesh(geo, HEAD + vs, DEPTH_FS, { defines: { DEPTH: 1 } }, shadowScene)];
  };
  const four = (attr, i, x, y, z, w) => { const a = attr.array, o = i * 4; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = w; };
  const put = (geo, i, pos, size, fwd, phase, tint) => { four(geo.attributes.iPos, i, pos.x, pos.y, pos.z, size); four(geo.attributes.iFwd, i, fwd.x, fwd.y, fwd.z, phase); if (tint) geo.attributes.iTint.array.set(tint, i * 4); };
  const flush = (geo, n) => send(geo, ['iPos', 'iFwd', 'iTint'], n);

  // --- woolly grazers
  const HERD = 150, wool = builder(); 
  wool.ball([0, 0.62, -0.05], [0.40, 0.36, 0.56], [0.78, 0.68, 0.54], 0, 0.07); wool.ball([0, 0.86, 0.20], [0.27, 0.24, 0.30], [0.86, 0.76, 0.62], 0, 0.09);
  wool.ball([0, 0.66, 0.60], [0.15, 0.17, 0.22], [0.16, 0.12, 0.11], 5); wool.ball([0.2, 0.80, 0.52], [0.09, 0.04, 0.06], [0.62, 0.52, 0.40], 5); wool.ball([-0.2, 0.80, 0.52], [0.09, 0.04, 0.06], [0.62, 0.52, 0.40], 5);
  [[0.2, 0.3], [-0.2, 0.3], [0.2, -0.36], [-0.2, -0.36]].forEach(([x, z], i) => wool.ball([x, 0.2, z], [0.075, 0.22, 0.075], [0.15, 0.11, 0.10], i % 3 === 0 ? 1 : 2));
  const herdGeo = wool.done(HERD);
  body(herdGeo, '1.', `if (aJoint > .5 && aJoint < 2.5) q.z += sin(ph + (aJoint > 1.5 ? 3.14 : 0.)) * .14 * (.42 - q.y); if (aJoint > 4.) { q.y -= iTint.w * .34; } q.y += abs(sin(ph)) * .03;`, 'vCol *= iTint.rgb;', '0.');
  const herd = Array.from({ length: HERD }, () => ({ c: -1, size: 0, phase: Math.random() * 6, graze: 0, wait: 0, tint: [0.75 + 0.4 * Math.random(), 0.72 + 0.35 * Math.random(), 0.7 + 0.3 * Math.random(), 0] }));
  const T1 = new THREE.Vector3(), T2 = new THREE.Vector3();
  const isLand = (c) => sim().world.dry(c);
  const jitter = (v, k) => v.set(v.x + (Math.random() - 0.5) * k, v.y + (Math.random() - 0.5) * k, v.z + (Math.random() - 0.5) * k).normalize();
  let heads = 0, tally = 0, step = 0;
  function herds(dt) {
    const w = sim().world; let n = 0; step++;
    if ((tally -= dt) < 0) { tally = 1; let s = 0; for (let c = 0; c < g.n; c++) if (isLand(c)) s += w.G[c]; heads = Math.min(HERD, Math.round(s * 1.7)); }
    herd.forEach((a, i) => {
      const alive = i < heads;
      if (a.c < 0) {
        if (!alive) return;
        for (let k = 0; k < 30 && a.c < 0; k++) { const c = Math.floor(Math.random() * g.n); if (isLand(c) && Math.random() * 0.25 < w.G[c]) a.c = c; }
        if (a.c < 0) return;
        a.p = jitter(at(a.c), 0.05); a.to = a.p.clone(); a.f = new THREE.Vector3(0, 0, 1).cross(a.p).normalize(); a.size = 0; a.r = a.h = 1;
      }
      const stays = alive && isLand(a.c) && w.G[a.c] > 0.012; if (!isLand(a.c)) a.size = Math.min(a.size, 0.6) - dt; // a raft can leave from under them
      a.size += ((stays ? 1 : 0) - a.size) * Math.min(1, dt * 0.9);
      if (a.size < 0.02 && !stays) { a.c = -1; return; }
      T1.copy(a.to).sub(a.p); const d = T1.length();
      a.graze += ((d < 0.004 ? 1 : 0) - a.graze) * Math.min(1, dt * 3);
      if (d < 0.004) {
        if ((a.wait -= dt) < 0) {
          let best = a.c, bv = -1; for (let k = 0; k < 6; k++) { const j = g.nb[a.c * 6 + k]; if (!isLand(j) || w.ice[j] > 0.2) continue; const v = w.G[j] * 1.5 + w.B[j] * 0.35 + Math.random() * 0.4; if (v > bv) { bv = v; best = j; } }
          a.c = best; a.to.copy(jitter(at(best), 0.055)); const r = ground.heightAt(a.to.x, a.to.y, a.to.z, ground.nearest(a.to.x, a.to.y, a.to.z, best)); a.wait = 1 + Math.random() * 6; if (r < uniforms.uSea.value + 0.003) a.to.copy(a.p);
        }
      } else {
        T1.multiplyScalar(1 / d); a.f.lerp(T1, Math.min(1, dt * 4)); a.p.addScaledVector(T1, Math.min(d, dt * 0.011)).normalize(); a.phase += dt * 9;
        if (a.size < 0.1 || (step + i) % 6 === 0) a.h = ground.heightAt(a.p.x, a.p.y, a.p.z, ground.nearest(a.p.x, a.p.y, a.p.z, a.c)); // a few steps ahead is much the same
        a.r += (a.h - a.r) * (a.size < 0.1 ? 1 : Math.min(1, dt * 8));
      }
      a.tint[3] = a.graze; put(herdGeo, n++, T2.copy(a.p).multiplyScalar(a.r - 0.001), (0.054 - 0.016 * uniforms.uNear.value) * a.size, a.f, a.phase, a.tint);
    });
    flush(herdGeo, n);
  }

  function letDown(c) { // the flock lands where you pointed: the ones farthest from it come
    const o = at(c); heads = Math.min(HERD, Math.max(heads + 14, 26)); tally = 3;
    herd.slice(0, heads).sort((a, b) => (a.c < 0 ? -2 : a.p.dot(o)) - (b.c < 0 ? -2 : b.p.dot(o))).slice(0, 24).forEach((a) => {
      a.p = jitter(o.clone(), 0.17); a.c = ground.nearest(a.p.x, a.p.y, a.p.z, c); if (!isLand(a.c)) { a.c = -1; return; }
      a.to = a.p.clone(); a.f = new THREE.Vector3().crossVectors(o, a.p).normalize(); if (a.f.lengthSq() < 0.5) a.f.set(0, 0, 1); a.size = 0.02; a.r = a.h = ground.heightAt(a.p.x, a.p.y, a.p.z, a.c); a.wait = 2 + Math.random() * 5;
    });
  }

  // --- whales
  const POD = 12, wh = builder(), slate = [0.10, 0.19, 0.27], belly = [0.62, 0.66, 0.66];
  wh.ball([0, 0, 0.15], [0.30, 0.28, 0.72], slate, 0); wh.ball([0, -0.09, 0.22], [0.255, 0.22, 0.60], belly, 0); wh.ball([0, 0, -0.62], [0.13, 0.12, 0.42], slate, 3);
  wh.fin([[0, 0.02, -0.92], [0.05, 0.02, -1.0], [0.24, 0.03, -1.12], [0.42, 0.03, -1.30]], slate, 4); wh.fin([[0, 0.02, -0.92], [-0.05, 0.02, -1.0], [-0.24, 0.03, -1.12], [-0.42, 0.03, -1.30]], slate, 4);
  wh.fin([[0.24, -0.1, 0.34], [0.26, -0.12, 0.12], [0.62, -0.2, 0.06], [0.66, -0.22, -0.12]], slate, 0); wh.fin([[-0.24, -0.1, 0.34], [-0.26, -0.12, 0.12], [-0.62, -0.2, 0.06], [-0.66, -0.22, -0.12]], slate, 0);
  const whaleGeo = wh.done(POD);
  body(whaleGeo, '0.', `if (aJoint > 2.) { float k = clamp((-q.z - .3) * 1.3, 0., 1.5); q.y += sin(ph) * .22 * k * k; }`, '', '0.');
  const pod = new Map(); let newborn = -1;
  function splash(p, n) { for (let i = 0; i < n; i++) throwUp(p, uniforms.uSea.value, 0.06 + 0.12 * Math.random(), { life: 0.6 + 0.6 * Math.random(), wide: 0.03, fan: 0.7, g: 0.24, s: 0.004 + 0.007 * Math.random(), c: one(DYE.whale), glow: 0.2, floor: uniforms.uSea.value }); }
  function whales(dt, time) {
    const list = sim().state.whales; let i = 0;
    for (const w of list) {
      let a = pod.get(w); if (!a) { const mine = newborn === w.c; if (mine) newborn = -1; a = { p: at(w.c), f: new THREE.Vector3().crossVectors(at(w.c), T2.set(0, 1, 0.1)).normalize(), t: mine ? 10.5 : Math.random() * 9, size: 0 }; pod.set(w, a); }
      a.seen = time; a.size += (1 - a.size) * dt * 2.5; T1.copy(at(w.c)).sub(a.p); const d = T1.length();
      if (d > 0.4) a.p.copy(at(w.c)); else if (d > 1e-3) { T1.multiplyScalar(1 / d); a.f.lerp(T1, Math.min(1, dt * 0.9)); a.p.addScaledVector(a.f, Math.min(0.045, d * 0.6) * dt).normalize(); }
      a.t += dt; const cyc = (a.t % 13) / 13, up = Math.sin(cyc * 2 * Math.PI * 3) * 0.5 - 0.35, leap = cyc > 0.82 ? Math.sin(((cyc - 0.82) / 0.18) * Math.PI) : 0;
      const h = uniforms.uSea.value - 0.016 + up * 0.012 + leap * 0.085, v = leap ? Math.cos(((cyc - 0.82) / 0.18) * Math.PI) * 1.5 : Math.cos(cyc * 2 * Math.PI * 3) * 0.22;
      if (leap > 0 !== a.air) { a.air = leap > 0; splash(a.p, a.air ? 18 : 40); }
      if (i < POD) put(whaleGeo, i++, T2.copy(a.p).multiplyScalar(h), 0.074 * a.size * (0.7 + 0.5 * w.fat), T1.copy(a.f).normalize().addScaledVector(a.p, v), a.t * 2.4);
    }
    for (const [k, a] of pod) if (a.seen !== time) pod.delete(k);
    flush(whaleGeo, i);
  }

  // --- lantern moths carry a lineage's colours from field to field
  const NM = 16, mo = builder(); mo.ball([0, 0, 0], [0.09, 0.09, 0.30], [0.9, 0.8, 0.62], 0, 0.05);
  for (const s of [1, -1]) { mo.fin([[0, 0, 0.18], [0, 0, -0.05], [s * 0.42, 0, 0.42], [s * 0.45, 0, -0.10], [s * 0.86, 0, 0.44], [s * 0.72, 0, 0.0], [s * 0.98, 0, 0.26]], [0.55, 0.55, 0.55], s, [1.1, 1.1, 1.1]); mo.fin([[0, 0, 0.02], [0, 0, -0.18], [s * 0.36, 0, -0.06], [s * 0.26, 0, -0.42], [s * 0.60, 0, -0.18], [s * 0.42, 0, -0.62], [s * 0.60, 0, -0.44]], [0.45, 0.45, 0.45], s, [1, 1, 1]); }
  const mothGeo = mo.done(NM);
  body(mothGeo, '1.', `if (abs(aJoint) > .5) { float a = sin(ph) * .85 + .25, r = abs(q.x); q.x = sign(q.x) * r * cos(a); q.y += r * sin(a); m = normalize(vec3(-sign(aJoint) * sin(a), cos(a), 0.)); }`, 'if (abs(aJoint) > .5) vCol *= iTint.rgb;', '(.12 + 1.6 * (1. - dayAt(up)))');
  function moths(dt, time, alpha) {
    const s = sim().state; let i = 0;
    for (const m of s.moths) {
      if (i >= NM) break;
      const a = at(m.from), b = at(m.to), k = Math.min(1, Math.max(0, (m.span - m.left + alpha) / m.span)), e = k * k * (3 - 2 * k), ang = a.angleTo(b), q = Math.sin(ang) || 1;
      const p = ang < 0.01 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - e) * ang) / q).addScaledVector(b, Math.sin(e * ang) / q), f = T1.copy(b).sub(p); if (f.lengthSq() < 1e-5) f.set(0, 1, 0);
      const c = m.load ? petalColours(m.load) : { body: [0.9, 0.82, 0.6] }, h = 1.07 + 0.12 * Math.sin(k * Math.PI) * Math.min(1, ang) + 0.006 * Math.sin(time * 5 + i);
      put(mothGeo, i, p.normalize().multiplyScalar(h), 0.062, f, time * 11 + i * 2, [...c.body.map((v) => v * 1.25), 1]); i++;
      if (m.load && Math.random() < dt * 5) throwUp(p.normalize(), h, 0.01, { life: 2.6, wide: 0.015, fan: 1, g: 0.02, s: 0.005, c: c.body, glow: 0.4 });
    }
    flush(mothGeo, i);
  }

  // --- butterflies by day, fireflies by night
  const scatter = (n, base) => {
    const a = new Float32Array(n * 4), r = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { let c, x; for (let k = 0; k < 200; k++) { c = Math.floor(Math.random() * g.n); if (ground.raft || sim().world.elev[c] > 0) break; } x = jitter(at(c), 0.06); const h = ground.raft ? 1.02 : ground.heightAt(x.x, x.y, x.z, ground.nearest(x.x, x.y, x.z, c)); a.set([x.x * h, x.y * h, x.z * h, c], i * 4); r.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); }
    base.setAttribute('iAt', new THREE.InstancedBufferAttribute(a, 4)); base.setAttribute('iRand', new THREE.InstancedBufferAttribute(r, 4)); base.instanceCount = n; return base;
  };
  const flit = new THREE.InstancedBufferGeometry(); flit.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array([0.001, 0.45, 0.001, -0.5, 1, 0.8, 0.95, -0.05, 0.6, -0.7, -0.001, 0.45, -0.001, -0.5, -1, 0.8, -0.95, -0.05, -0.6, -0.7]), 2)); flit.setIndex([0, 3, 2, 0, 1, 3, 1, 4, 3, 5, 7, 8, 5, 8, 6, 6, 8, 9]);
  mesh(scatter(420, flit), FLIT_VS, FS);
  const fly = new THREE.InstancedBufferGeometry(); fly.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); fly.setIndex([0, 1, 2, 0, 2, 3]);
  mesh(scatter(1700, fly), FLY_VS, FLY_FS, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }).renderOrder = 8;

  // --- moon, ring, comet
  const moonU = { value: new THREE.Vector4(0, 0, 0, 0) }, rock = icosphere(5), moonGeo = new THREE.BufferGeometry(); moonGeo.setAttribute('position', new THREE.BufferAttribute(rock.pos, 3)); moonGeo.setIndex(new THREE.BufferAttribute(rock.faces, 1));
  const moon = mesh(moonGeo, MOON_VS, MOON_FS, { u: { uAt: moonU } });
  const cometU = { value: new THREE.Vector4(0, 0, 0, 0) }, comet = mesh(moonGeo, MOON_VS, MOON_FS, { u: { uAt: cometU } }); comet.visible = false;
  const shard = new THREE.InstancedBufferGeometry(), oct = new THREE.IcosahedronGeometry(1, 0); shard.setAttribute('position', oct.attributes.position); shard.setAttribute('normal', oct.attributes.normal);
  { const n = 9000, r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); shard.setAttribute('iRand', new THREE.InstancedBufferAttribute(r, 4)); shard.instanceCount = n; }
  const ring = mesh(shard, RING_VS, RING_FS); let ringGrow = 0;
  const falls = [];
  // --- rings of light that run over the ground from wherever something was done
  const waves = Array.from({ length: PULSES }, () => ({ t: 1, span: 1, reach: 0, dir: new THREE.Vector3(0, 1, 0), dye: [0, 0, 0] })); let nextWave = 0;
  function pulse(c, dye, reach = 0.3, span = 1.4) { Object.assign(waves[nextWave++ % PULSES], { t: 0, span, reach, dir: at(c), dye }); }
  function rings(dt) { uniforms.uPulsing.value = waves.some((w) => w.t < 1) ? 1 : 0; waves.forEach((w, i) => { w.t = Math.min(1, w.t + dt / w.span); uniforms.uPulse.value[i].set(w.dir.x, w.dir.y, w.dir.z, w.reach * (1 - (1 - w.t) ** 2)); uniforms.uPulseTint.value[i].set(...w.dye, (1 - w.t) ** 1.5); }); }

  // --- motes: seed from the hand, sparks from a mountain, splinters of ice
  const NMOTE = 2600, moteGeo = new THREE.InstancedBufferGeometry(), motes = Array.from({ length: NMOTE }, () => ({ t: 1 })); let nextMote = 0;
  moteGeo.setAttribute('aWing', fly.attributes.aWing); moteGeo.setIndex(fly.index);
  for (const k of ['iAt', 'iCol']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(NMOTE * 4), 4); a.setUsage(THREE.DynamicDrawUsage); moteGeo.setAttribute(k, a); }
  mesh(moteGeo, HEAD + CAM + `in vec2 aWing; in vec4 iAt, iCol; out vec2 vQ; out vec4 vC; void main(){ vec4 c = viewMatrix * vec4(iAt.xyz, 1.); float a = iAt.w * 700. + iAt.x * 40.; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); if (iCol.a > 1.5) { vec2 u = (viewMatrix * vec4(normalize(iAt.xyz), 0.)).xy + vec2(0., .25); u /= length(u); m = mat2(u.y, -u.x, u.x, u.y); } c.xy += m * (aWing * vec2(.6, 1.)) * iAt.w; vQ = aWing; vC = iCol; gl_Position = projectionMatrix * c; }`,
    `precision highp float; in vec2 vQ; in vec4 vC; out vec4 o; void main(){ float d = length(vQ); if (vC.a > 1.5) { float h = vQ.y * .5 + .5; if (abs(vQ.x) > 1.9 * sqrt(h) * (1. - h) * (1. - .3 * h)) discard; o = vec4(mix(vec3(2.1, .95, .16), vC.rgb * 1.7, smoothstep(.1, .7, h + abs(vQ.x) * .5)), 1.); return; } if (d > 1.) discard; o = vec4(vC.rgb * (1.25 - .5 * d) * (1. + vC.a), 1.); }`).renderOrder = 4;
  // What each touch throws into the air. n: how many, wide: how far apart, up: from the ground or falling onto it.
  const SCATTER = {
    steeple: { n: 70, wide: 0.10, size: 0.011, up: 0.13, life: 1.6 },
    sow: { n: 90, wide: 0.24, size: 0.0105, fall: 0.26, life: 1.5 }, acorn: { n: 60, wide: 0.24, size: 0.010, fall: 0.22, life: 1.3 }, herd: { n: 70, wide: 0.26, size: 0.010, up: 0.09, life: 1.3 }, moth: { n: 60, wide: 0.12, size: 0.009, up: 0.14, life: 2.2 },
    whale: { n: 110, wide: 0.05, size: 0.009, up: 0.24, life: 1.3 }, glass: { n: 6, wide: 0.09, size: 0.007, up: 0.10, life: 0.8 }, wake: { n: 260, wide: 0.04, size: 0.013, up: 0.46, life: 1.9, glow: 1 }, ice: { n: 320, wide: 0.05, size: 0.012, up: 0.42, life: 1.8 }, pod: { n: 140, wide: 0.30, size: 0.012, fall: 0.40, life: 2.4 },
  };
  const DYE = { wake: LAVA, glass: [[1.6, 1.3, 0.6]], acorn: [[0.35, 0.2, 0.08], [0.2, 0.28, 0.08]], ice: [[0.9, 0.96, 1.05], [0.6, 0.8, 0.9], [1.2, 1.25, 1.3]], herd: [[0.86, 0.78, 0.6], [0.6, 0.66, 0.3]], whale: [[0.8, 0.92, 0.95], [1, 1.05, 1.05]], moth: [[1, 0.85, 0.5]], pod: [[1.1, 1.08, 1.0], [0.95, 0.9, 0.75]] };
  function scatterMotes(c, kind, l) {
    const k = SCATTER[kind]; if (!k) return; if (kind === 'whale') newborn = c;
    const d = at(c), cols = (kind === 'sow' || kind === 'steeple') && l ? (({ body, tip, heart }) => [body, body, tip, tip, heart])(petalColours(l)) : DYE[kind], r0 = Math.max(ground.heightAt(d.x, d.y, d.z, c), uniforms.uSea.value);
    for (let i = 0; i < k.n; i++) {
      const dir = jitter(d.clone(), k.wide), q = Math.random(), late = k.fall ? 0.6 * Math.random() : 0;
      const v = k.fall ? jitter(dir.clone(), 0.5).multiplyScalar(-0.10) : jitter(dir.clone(), 1.0).multiplyScalar(k.up * (0.35 + 0.65 * q));
      Object.assign(motes[nextMote++ % NMOTE], { t: -late, life: k.life * (0.7 + 0.5 * Math.random()), p: dir.multiplyScalar(k.fall ? r0 + k.fall * (0.5 + 0.7 * q) : r0 + 0.004), v, g: k.fall ? 0.12 : k.up * 0.85, s: k.size * (0.6 + 0.8 * Math.random()), c: one(cols), glow: k.glow ?? 0, floor: r0 });
    }
  }
  const throwUp = (d, r, v, o) => Object.assign(motes[nextMote++ % NMOTE], { t: 0, glow: 1, floor: 0, p: jitter(d.clone(), o.wide).multiplyScalar(r), v: jitter(d.clone(), o.fan).multiplyScalar(v), ...o });
  let alight = [], look = 0;
  const some = (x) => Math.floor(x) + (Math.random() < x % 1 ? 1 : 0), one = (a) => a[Math.floor(Math.random() * a.length)];
  function burn(dt, heat) {
    const w = sim().world;
    if ((look -= dt) < 0) { look = 0.5; alight = []; for (let c = 0; c < g.n; c++) if (w.fire[c] > 0) alight.push(c); }
    for (let k = some(Math.min(alight.length, 45) * dt * 28); k > 0 && alight.length; k--) {
      const c = one(alight), d = jitter(at(c), 0.045), r = ground.heightAt(d.x, d.y, d.z, c), sooty = Math.random() < 0.35;
      throwUp(d, r + (sooty ? 0.035 : 0.004), 0.05 + 0.03 * Math.random(), sooty ? { life: 2.4, wide: 0, fan: 0.4, g: -0.01, s: 0.0024, c: [0.10, 0.08, 0.08], glow: 0 } : { life: 0.4 + 0.5 * Math.random(), wide: 0, fan: 0.15, g: -0.04, s: 0.009 + 0.012 * Math.random(), c: one(FLAME), glow: 2 });
    }
    heat.forEach((h, i) => {
      if (h < 0.3 || ground.amp[i] < 0.01) return;
      const [x, y, z] = ground.siteDir[i], d = T2.set(x, y, z).clone(), r = ground.heightAt(x, y, z, ground.nearest(x, y, z, 0));
      for (let k = some(dt * 110 * h); k > 0; k--) throwUp(d, r, 0.20 + 0.26 * Math.random(), { life: 1.1 + 0.8 * Math.random(), wide: 0.01, fan: 0.6, g: 0.30, s: 0.005 + 0.008 * Math.random(), c: one(LAVA), floor: r - 0.03 });
    });
  }
  function trail(p, u) {
    for (let i = 0; i < 12; i++) { const m = motes[nextMote++ % NMOTE], v = new THREE.Vector3().randomDirection().multiplyScalar(0.045); Object.assign(m, { t: 0, life: 0.7 + Math.random() * 1.5, p: new THREE.Vector3(p.x, p.y, p.z).addScaledVector(v, 1), v, g: 0, s: 0.012 + 0.026 * Math.random() * u, c: [0.95, 1.05, 1.15], glow: 0.5, floor: 0 }); }
  }
  function flyMotes(dt) {
    const { iAt, iCol } = moteGeo.attributes; let n = 0;
    for (const m of motes) {
      if (m.t >= 1 || !m.p) continue;
      m.t += dt / m.life; if (m.t < 0) continue; const l = m.p.length(); T1.copy(m.p).multiplyScalar(-m.g / l); m.v.addScaledVector(T1, dt); m.p.addScaledVector(m.v, dt); if (m.p.length() < m.floor) { m.p.setLength(m.floor); m.v.multiplyScalar(0.2); }
      four(iAt, n, m.p.x, m.p.y, m.p.z, m.s * Math.min(1, (1 - m.t) * 3)); four(iCol, n++, m.c[0], m.c[1], m.c[2], m.glow);
    }
    send(moteGeo, ['iAt', 'iCol'], n);
  }

  return {
    moonAt: moonU.value,
    fall(c) { falls.push({ c, t: 0 }); }, scatterMotes, pulse, letDown, throwUp,
    update(dt, time, alpha, heat) {
      const s = sim().state; rings(dt || 0.016); herds(dt); if (dt > 0) burn(dt, heat); flyMotes(dt); whales(dt, time); moths(dt, time, alpha);
      moon.visible = s.owned.includes('moon'); const a = s.moon * 2 * Math.PI; moonU.value.set(Math.sin(a) * 1.62, 0.42 * Math.sin(a + 0.7), Math.cos(a) * 1.62, 0.115);
      const ringed = s.owned.includes('ring'); ring.visible = ringed && uniforms.uNear.value < 0.4; if (ringed && ringGrow < 1) { ringGrow = Math.min(1, ringGrow + dt * 0.2); shard.instanceCount = Math.floor(9000 * ringGrow); }
      const f = falls[0]; comet.visible = !!f;
      if (f) { f.t += dt / 1.8; const p = at(f.c), k = (1 - f.t) ** 1.3 || 0; T1.copy(uniforms.uEye.value).normalize(); cometU.value.set(p.x * (1 + 2.0 * k) + T1.z * k * 1.1, p.y * (1 + 2.0 * k) + 0.9 * k, p.z * (1 + 2.0 * k) - T1.x * k * 1.1, 0.075); trail(cometU.value, 1 - f.t * 0.4); if (f.t >= 1) { scatterMotes(f.c, 'ice'); pulse(f.c, [0.9, 1.1, 1.3], 0.42, 1.8); falls.shift(); } }
    },
  };
}
