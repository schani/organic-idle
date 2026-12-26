// Steeples: flowers as tall as hills, drawn from the same genes as the small ones.
import * as THREE from 'three';
import { COMMON, LIGHT, NOISE } from './glsl.js';
import { DEPTH_FS } from './flora.js';
import { grid } from '../globe.js';
import { petalColours } from './palette.js';

const MANY = 16, HIGH = 0.29, HEAD_R = 0.118, PETALS = 9;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function form() {
  const v = [], idx = []; // which, across, along, kind
  const sheet = (which, kind, cols, rows, closed) => {
    const b = v.length / 4;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) v.push(which, closed ? i / cols : (i / cols) * 2 - 1, j / rows, kind);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, c = a + cols + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  };
  for (let p = 0; p < PETALS; p++) sheet(p, 0, 8, 14);
  sheet(0, 1, 28, 7, true);
  sheet(0, 2, 9, 18, true);
  for (let l = 0; l < 9; l++) sheet(l, 3, 4, 9);
  return { v: new Float32Array(v), idx };
}

const VS = /* glsl */ `precision highp float; precision highp int; uniform mat4 projectionMatrix, viewMatrix;
in vec4 aPart, iRoot, iGrow, iFall, iA, iB, iBody, iThroat, iTip, iHeart;
out vec3 vPos, vN, vUp, vCol; out vec4 vMix; out vec2 vKind; // along, open, thin, across; kind, height
${COMMON}
#ifdef DEPTH
uniform mat4 uShadowM;
#endif
const float TAU = 6.2831853;
vec3 up, ax, t1, t2, wind; float tall;
vec3 spine(float v){ return up * (iRoot.w - .004) + ax * (tall * v) + (t1 * sin(v * 3.1) * .075 + t2 * sin(v * 5.2 + iGrow.w) * .022 + wind * v * v * .05) * tall; }
void main(){
  float grown = iGrow.x, wither = iGrow.y, open = smoothstep(.28, .72, grown) * (1. - .55 * wither);
  if (grown < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  up = iRoot.xyz; ax = normalize(up * cos(iGrow.z) + iFall.xyz * sin(iGrow.z)); wind = windAt(up);
  vec3 e = normalize(cross(abs(up.y) > .97 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), up)), n = cross(up, e);
  t1 = normalize(e * cos(iGrow.w) + n * sin(iGrow.w)); t1 = normalize(t1 - ax * dot(t1, ax)); t2 = cross(ax, t1);
  tall = ${HIGH} * mix(.12, 1., grown) * (.86 + .28 * iA.w); float R = ${HEAD_R} * mix(.30, 1., grown) * (.86 + .3 * iB.y);
  float nod = .42 + wither * 1.5 + .05 * sin(uTime * .7 + iGrow.w * 9.);
  vec3 top = spine(1.), face = normalize(ax * cos(nod) + t1 * sin(nod) + wind * .10);
  vec3 p, N, body = iBody.rgb; float thin = 0., lit0 = 1., along = aPart.z;
  if (aPart.w < .5) {
    float k = aPart.x, count = iA.x; if (k >= count) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 a1 = normalize(cross(face, t2)), a2 = cross(face, a1);
    float inner = iB.x > .5 ? step(count * .55, k) : 0., nOut = iB.x > .5 ? ceil(count * .55) : count, ringN = mix(nOut, count - nOut, inner);
    float a = TAU * (inner > .5 ? (k - nOut + .5) : k) / ringN + iGrow.w * 3. + .06 * sin(k * 4.7), day = dayAt(up);
    float cup = mix(1.30, mix(iA.z, 1., .35 * (1. - day)), open) + inner * .38;
    float th = mix(.10, 1.42, min(cup, 1.25)) - mix(.95, .12, min(cup, 1.)) * along * along - wither * 1.1 * along + .07 * sin(k * 2.9), len = R * mix(1., .70, inner) * (1. + .07 * sin(k * 5.3 + iGrow.w));
    float w = iA.y * len * pow(max(sin(3.14159 * pow(along, mix(.62, 1.25, iB.z))), 0.), mix(.62, 1., iB.w)) * mix(.45, 1., open) + .03 * len * (1. - along);
    vec3 rad = a1 * cos(a) + a2 * sin(a), side = cross(face, rad), dir = rad * cos(th) + face * sin(th), out1 = cross(side, dir);
    float ruf = sin(along * 15. + aPart.y * 3. + k * 2.) * aPart.y * aPart.y * along * .035 * len;
    p = top + rad * R * .13 * open + face * R * .02 + dir * (len * along) + side * (aPart.y * w) - out1 * (.30 * w * (1. - aPart.y * aPart.y) - ruf) + side * wind.x * .02 * R * along;
    N = normalize(out1 - side * aPart.y * .55); N *= sign(dot(N, face) + .001);
    vCol = mix(mix(iThroat.rgb, body, smoothstep(.10, .46, along)), iTip.rgb * 1.12, smoothstep(.55, 1., along) * .9) * (.93 + .12 * fract(k * .618));
    vCol = mix(vCol, vec3(.13, .24, .06), (1. - open) * (1. - inner) * smoothstep(1., .3, along) * .75); // a bud is green outside
    thin = .75; lit0 = mix(.55, 1., along);
  } else if (aPart.w < 1.5) {
    vec3 a1 = normalize(cross(face, t2)), a2 = cross(face, a1); float a = TAU * aPart.y, r = R * mix(.21, .30, iB.y) * mix(.6, 1., open), f = aPart.z * 1.9;
    vec3 rad = a1 * cos(a) + a2 * sin(a); p = top + face * R * .13 + rad * r * sin(f) + face * r * .60 * cos(f);
    N = normalize(rad * sin(f) + face * cos(f)); vCol = iHeart.rgb * mix(1.12, .62, aPart.z); lit0 = .95; thin = .2;
  } else if (aPart.w < 2.5) {
    float a = TAU * aPart.y, v = aPart.z, r = tall * mix(.044, .020, pow(v, .55)) * (1. + .55 * smoothstep(.10, 0., v)); vec3 rad = t1 * cos(a) + t2 * sin(a);
    p = spine(v) + rad * r * (1. + .13 * sin(a * 4.)); N = rad; vCol = mix(vec3(.10, .15, .05), vec3(.27, .40, .10), v) * (.88 + .16 * sin(a * 4.)); lit0 = mix(.45, 1., v); along = v;
  } else {
    float k = aPart.x, rung = k < 5. ? .015 + .012 * k : .22 + (k - 5.) * .15, a = k * 2.399 + iGrow.w, big = (k < 5. ? .52 : .36 - .05 * (k - 5.)) * mix(.5, 1., grown), L = tall * big;
    vec3 rad = t1 * cos(a) + t2 * sin(a), side = cross(ax, rad); float rise = .95 - wither * .5, v = aPart.z, w = L * .20 * pow(sin(3.14159 * pow(v, .75)), .8) + .01 * L;
    vec3 c = spine(rung) + rad * (L * (v * .80 + .06 * v * v)) + ax * L * (rise * v - (.95 + .5 * wither) * v * v) + wind * L * .10 * v * v;
    p = c + side * aPart.y * w + ax * abs(aPart.y) * w * .42; N = normalize(ax * .8 - rad * (.35 - v) + side * aPart.y * -.5);
    vCol = mix(vec3(.10, .19, .05), vec3(.23, .36, .09), v) * (1. - .28 * smoothstep(.14, .0, abs(aPart.y))); thin = .5; lit0 = mix(.5, 1., v);
  }
  vCol = mix(vCol, vec3(.30, .23, .14) * (.7 + .5 * vCol.g), wither * .82);
  vPos = p; vN = N; vUp = up; vMix = vec4(along, lit0, thin, aPart.y); vKind = vec2(aPart.w, (length(p) - iRoot.w) / ${HIGH});
#ifdef DEPTH
  gl_Position = uShadowM * vec4(p, 1.);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
#endif
}`;

const FS = /* glsl */ `precision highp float; precision highp int;
in vec3 vPos, vN, vUp, vCol; in vec4 vMix; in vec2 vKind; out vec4 o;
${COMMON}${NOISE}${LIGHT}
void main(){
  vec3 n = normalize(vN), c = vCol; float night = 1. - dayAt(vUp), glow = 0.;
  if (vKind.x < .5) {
    float a = vMix.w, v = vMix.x, w = fwidth(a) * 4., vein = smoothstep(.5, .36 - min(w, .3), abs(fract(a * (3.2 + 1.2 * v) + .5) - .5) + .18);
    c *= 1. - .16 * (1. - vein) * smoothstep(1., .5, v) * smoothstep(1.2, .3, w); c *= 1. + .14 * smoothstep(.8, 1., abs(a)); glow = .16 * (1. - v);
  } else if (vKind.x < 1.5) { // florets, in two sets of spirals
    float a = vMix.w * 6.2832, r = log(.06 + vMix.x) * 5.; float s = sin(a * 13. + r * 3.1) * sin(a * 8. - r * 4.7), k = smoothstep(.9, .2, fwidth(a * 13.));
    c *= mix(.9, .62 + .62 * smoothstep(-.35, .55, s), k); glow = .85;
  }
  vec3 L = lit(c, n, vUp, vPos + uSun * .010, vMix.y, vMix.z) + c * glow * night;
  o = vec4(mix(air(L, vPos), L, .45 * clamp(vKind.y, 0., 1.)), 1.); // the tall part stands out of the thick of the air
}`;

export function makeSteeples({ ground, scene, shadowScene, uniforms, defines, sim }, { throwUp, scatterMotes, pulse }) {
  const g = grid(), P = g.pos, { v, idx } = form(), geo = new THREE.InstancedBufferGeometry(), A = {};
  geo.setAttribute('aPart', new THREE.BufferAttribute(v, 4)); geo.setIndex(idx); geo.instanceCount = 0;
  for (const k of ['iRoot', 'iGrow', 'iFall', 'iA', 'iB', 'iBody', 'iThroat', 'iTip', 'iHeart']) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4); A[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, A[k]); }
  const mesh = (fs, s, more) => { const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines: { ...defines, ...more }, vertexShader: VS, fragmentShader: fs, uniforms, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 2; s.add(m); };
  mesh(FS, scene); mesh(DEPTH_FS, shadowScene, { DEPTH: 1 });

  const seen = new Map(), T = new THREE.Vector3(), at = (c) => new THREE.Vector3(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]);
  const floor = (a) => Math.max(ground.heightAt(a.p.x, a.p.y, a.p.z, ground.nearest(a.p.x, a.p.y, a.p.z, a.c)), uniforms.uSea.value);
  const genes = (a, l) => { const c = petalColours(l), f = l.f, twice = f[5] > 0.62, n = twice ? 9 : 4 + Math.floor(f[0] * 5.99); a.look = { iA: [n, Math.tan(Math.PI / (twice ? 5 : n)) * (0.55 + 0.75 * f[1]), f[3] ** 1.4, f[4]], iB: [twice ? 1 : 0, f[6], f[2], f[2] > 0.5 ? 0.35 : 0.9], iBody: [...c.body, 1], iThroat: [...c.throat, 1], iTip: [...c.tip, 1], iHeart: [...c.heart, 1] }; a.body = c.body; a.heart = c.heart; };
  return {
    update(dt, time, hurried) { // hurried: years are being caught up on, and nobody sees them fall
      let i = 0;
      for (const s of sim().state.steeples) {
        let a = seen.get(s);
        if (!a) { a = { s, c: s.c, p: at(s.c), size: 0, wither: 0, fall: 0, gone: 0, next: 0, turn: (s.c * 2.399) % 6.283 }; genes(a, s.l); a.r = floor(a); a.to = new THREE.Vector3(0, 1, 0.1).cross(a.p).normalize(); seen.set(s, a); }
        a.live = time; a.c = s.c; T.copy(at(s.c)).sub(a.p); if (T.lengthSq() > 1e-6) a.p.addScaledVector(T, Math.min(1, dt * 0.05)).normalize();
        a.size += (0.16 + 0.84 * s.size - a.size) * Math.min(1, dt * 1.1); a.wither += (clamp(1 - s.sap / 0.35, 0, 1) - a.wither) * Math.min(1, dt * 0.8);
      }
      for (const [s, a] of seen) {
        if (a.live !== time && hurried) { seen.delete(s); continue; }
        if (a.live !== time) { // it goes over, seeds the ground it hits, and rots
          const was = a.gone; a.gone += dt; a.fall = a.gone < 1.7 ? 1.42 * (a.gone / 1.7) ** 2.4 : 1.42 - 0.10 * Math.exp(-(a.gone - 1.7) * 3) * Math.abs(Math.sin((a.gone - 1.7) * 7));
          if (was < 1.7 && a.gone >= 1.7) { const c = ground.nearest(a.p.x + a.to.x * 0.2, a.p.y + a.to.y * 0.2, a.p.z + a.to.z * 0.2, a.c); scatterMotes(c, 'sow', s.l); pulse(c, a.body.map((v) => v * 0.6), 0.2, 1.6); }
          a.wither = Math.min(1, a.wither + dt * 0.12); if (a.gone > 9) a.size -= dt * 0.22; if (a.size < 0.02) { seen.delete(s); continue; }
        }
        if (i >= MANY) continue;
        if ((a.next -= dt) < 0) { a.next = 0.3; a.want = floor(a); } a.r += ((a.want ?? a.r) - a.r) * Math.min(1, dt * 4);
        A.iRoot.array.set([a.p.x, a.p.y, a.p.z, a.r], i * 4); A.iGrow.array.set([a.size, a.wither, a.fall, a.turn], i * 4); A.iFall.array.set([a.to.x, a.to.y, a.to.z, 0], i * 4);
        for (const k in a.look) A[k].array.set(a.look[k], i * 4); i++;
        if (!a.gone && a.size > 0.75 && Math.random() < dt * 7 * a.size * (s.ease ?? 0)) throwUp(a.p, this.top(a), 0.028, { life: 3.4, wide: 0.05, fan: 1.6, g: 0.004, s: 0.0042, c: Math.random() < 0.7 ? [1.0, 0.82, 0.34] : a.body, glow: 0.5 });
      }
      geo.instanceCount = i; for (const k in A) A[k].needsUpdate = true;
    },
    top: (a) => a.r + HIGH * (0.12 + 0.88 * a.size) * (0.86 + 0.28 * a.look.iA[3]),
    heads() { return [...seen.values()].filter((a) => !a.gone).map((a) => ({ c: a.c, lift: this.top(a), at: a.p.clone().multiplyScalar(this.top(a)), r: HEAD_R * (0.3 + 0.7 * a.size) })); },
  };
}
