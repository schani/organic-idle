import * as THREE from 'three';
import { COMMON, LIGHT, NOISE } from './glsl.js';
import { grid, noise3 } from '../globe.js';

const PETALS = 9;

// Petals are strips that the vertex shader bends to each lineage's genes.
function flowerGeometry(rows) {
  const v = [], idx = []; // petal, across, along, kind
  const push = (...a) => { v.push(...a); return v.length / 4 - 1; };
  for (let p = 0; p < PETALS; p++) {
    let prev = [push(p, 0, 0, 0)];
    for (const [r, cols] of rows) {
      const cur = cols === 1 ? [push(p, 0, r, 0)] : Array.from({ length: cols }, (_, i) => push(p, (i / (cols - 1)) * 2 - 1, r, 0));
      if (prev.length === 1) for (let i = 0; i + 1 < cur.length; i++) idx.push(prev[0], cur[i], cur[i + 1]);
      else if (cur.length === 1) for (let i = 0; i + 1 < prev.length; i++) idx.push(prev[i], cur[0], prev[i + 1]);
      else for (let i = 0; i + 1 < cur.length; i++) idx.push(prev[i], cur[i], cur[i + 1], prev[i], cur[i + 1], prev[i + 1]);
      prev = cur;
    }
  }
  const H = rows.length > 3 ? 7 : 5, top = push(0, 0, 0, 1), ring = [];
  for (let i = 0; i < H; i++) ring.push(push((i / H) * PETALS, 1, 1, 1));
  for (let i = 0; i < H; i++) idx.push(top, ring[i], ring[(i + 1) % H]);
  const a = push(0, -1, 0, 2), b = push(0, 1, 0, 2), c = push(0, -1, 1, 2), d = push(0, 1, 1, 2);
  idx.push(a, b, c, b, d, c);
  if (rows.length > 3) { const e = push(1, -1, 0, 2), f = push(1, 1, 0, 2), g = push(1, -1, 1, 2), h = push(1, 1, 1, 2); idx.push(e, f, g, f, h, g); }
  return { v: new Float32Array(v), idx };
}
function tuftGeometry() {
  const v = [], idx = [], push = (...a) => { v.push(...a); return v.length / 4 - 1; };
  for (let b = 0; b < 7; b++) { const p = push(b, 0, 0, 0), l = push(b, -1, 0.45, 0), r = push(b, 1, 0.45, 0), t = push(b, 0, 1, 0); idx.push(p, l, r, l, t, r); }
  return { v: new Float32Array(v), idx };
}

const PLACE = /* glsl */ `
#ifdef DEPTH
uniform mat4 uShadowM;
vec4 place(vec3 p){ return uShadowM * vec4(p, 1.); }
#define SPAN vec2(2.)
#else
vec4 place(vec3 p){ return projectionMatrix * viewMatrix * vec4(p, 1.); }
#define SPAN vec2(projectionMatrix[0][0], projectionMatrix[1][1])
#endif
// Rooted so far beside the picture that not even a tree leans into it.
bool beside(vec3 root){ vec4 q = place(root); return any(greaterThan(abs(q.xy), q.w + .13 * SPAN)); }`;

const FLOWER_VS = /* glsl */ `
in vec4 aPart; in vec3 iDir; in vec2 iPlace; in vec4 iRand; in float aRank;
out vec3 vPos, vN, vUp, vCol; out vec4 vMix; // along, open, thin, across
${COMMON}${PLACE}
uniform float uSea, uScale, uDense;
const float TAU = 6.2831853;
void main(){
  vec3 up = iDir; float rim = rimAt(up); if (rim < .01 || beside(up * iPlace.y)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 A = cellA(iPlace.x), B = cellB(iPlace.x);
  float cover = A.x, slot = A.y;
  vec4 f1 = linTex(slot, 4), f2 = linTex(slot, 5);
  float on = smoothstep(iRand.x, iRand.x + .12, cover) * step(uSea + .0012, iPlace.y) * (1. - smoothstep(.08, .22, A.z)) * (1. - smoothstep(uDense - .05, uDense, aRank));
  if (on < .02 || (aPart.w < .5 && aPart.x >= f1.x)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 e = normalize(cross(abs(up.y) > .97 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), up)), n = cross(up, e);
  float ph = iRand.y * TAU;
  vec3 t1 = e * cos(ph) + n * sin(ph), t2 = cross(up, t1);
  float day = dayAt(up);
  float size = uScale * low(up, rim) * mix(1.22, 1., uNear) * (.66 + .7 * f1.w) * (.72 + .55 * iRand.z) * (.35 + .65 * on);
  float wither = clamp(B.w, 0., 1.);
  float tall = mix(.72, 1., uNear) * size * (.75 + 1.15 * f2.y + .55 * iRand.w) * (1. - .45 * wither);
  vec3 wind = windAt(up) * .34;
  vec3 lean = wind + t1 * .28 * (iRand.w - .5) + (uSun - up * dot(uSun, up)) * .22 * day;
  vec3 root = up * (iPlace.y - .001), top = root + (up + lean * .7) * tall;
  vec3 face = normalize(up + lean * 1.25 + t1 * (iRand.z - .5) * .7 - t2 * wither * .9);
  vec3 a1 = normalize(cross(face, t2)), a2 = cross(face, a1);
  vec3 p, N; float thin = .0, along = aPart.z, open = 1.;
  vec3 body = linTex(slot, 0).rgb, throat = linTex(slot, 1).rgb, tip = linTex(slot, 2).rgb, heart = linTex(slot, 3).rgb;
  float count = f1.x;
  if (aPart.w < .5) {
    float k = aPart.x;
    float inner = f2.x > .5 ? step(count * .55, k) : 0., nOut = f2.x > .5 ? ceil(count * .55) : count;
    float ringN = mix(nOut, count - nOut, inner), a = TAU * (inner > .5 ? (k - nOut + .5) : k) / ringN + iRand.w * 1.2;
    float cup = mix(f1.z, 1.25, .75 * (1. - day)) + inner * .42 + (1. - on) * .8;
    float th = mix(.18, 1.32, cup) - mix(.62, .1, cup) * along - wither * .9;
    float len = size * mix(1., .72, inner), v = along;
    float w = f1.y * len * pow(max(sin(3.14159 * pow(v, mix(.62, 1.25, f2.z))), 0.), mix(.62, 1., f2.w)) * 1.02 + .02 * len * (1. - v);
    vec3 rad = a1 * cos(a) + a2 * sin(a), side = cross(face, rad);
    vec3 dirv = rad * cos(th) + face * sin(th);
    p = top + dirv * (len * v) + side * (aPart.y * w) + cross(side, dirv) * (abs(aPart.y) * -.28 * w);
    N = normalize(cross(side, dirv) + side * aPart.y * -.42);
    N *= sign(dot(N, face) + .001);
    N = normalize(mix(N, up, .28));
    vCol = mix(mix(throat, body, smoothstep(.12, .5, v)), tip, smoothstep(.62, 1., v) * .8);
    vCol *= .84 + .3 * iRand.z + .08 * aPart.y * sin(a);
    vCol = mix(vCol, vCol.gbr, .10 * sin(dot(up, vec3(23., 17., -19.)) + slot)) + .03 * (iRand.w - .5);
    thin = .8; open = mix(.62, 1., v) * mix(1., .8, cup);
  } else if (aPart.w < 1.5) {
    float a = TAU * aPart.x / ${PETALS}.;
    float r = size * mix(.17, .27, f1.w) * (f2.w > .6 ? 1.35 : 1.);
    p = top + (a1 * cos(a) + a2 * sin(a)) * r * aPart.z + face * size * (.13 - .07 * aPart.z);
    N = normalize(face + (a1 * cos(a) + a2 * sin(a)) * .8 * aPart.z);
    vCol = heart * mix(1.08, .72, aPart.z); along = .5; open = .85;
  } else {
    vec3 sd = normalize(aPart.x < .5 ? cross(uEye - root, up) : t1);
    p = mix(root, top, aPart.z) + sd * aPart.y * size * .036;
    N = normalize(up + uSun * .3); vCol = mix(vec3(.03, .07, .02), vec3(.12, .22, .05), aPart.z);
    open = mix(.25, .8, aPart.z);
  }
  vCol = mix(vCol, vec3(.40, .33, .22) * (.7 + .6 * iRand.z), wither * .8);
  vCol = mix(vCol, vec3(.9, .94, 1.), smoothstep(.02, .09, A.z) * .6 * step(aPart.w, 1.5));
  vPos = p; vN = N; vUp = up; vMix = vec4(aPart.w < .5 ? along : -1., open, thin, aPart.y);
  gl_Position = place(p);
}`;

const TUFT_VS = /* glsl */ `
in vec4 aPart; in vec3 iDir; in vec2 iPlace; in vec4 iRand; in float aRank;
out vec3 vPos, vN, vUp, vCol; out vec4 vMix;
${COMMON}${PLACE}
uniform float uSea, uScale, uDense;
void main(){
  vec3 up = iDir; float rim = rimAt(up); if (rim < .01 || beside(up * iPlace.y)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 A = cellA(iPlace.x), B = cellB(iPlace.x);
  float wet = B.y, live = clamp(.25 + A.x * .6 + wet * .7, 0., 1.) * smoothstep(-16., 2., B.x);
  float on = step(iRand.x, live) * step(aRank, uDense) * step(uSea + .003, iPlace.y) * (1. - smoothstep(.1, .3, A.z)) * (1. - .8 * clamp(B.z, 0., 1.));
  if (on < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 e = normalize(cross(abs(up.y) > .97 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), up)), n = cross(up, e);
  float a = (aPart.x + iRand.y * 7.) * 2.399, h = uScale * low(up, rim) * (.7 + 1.1 * iRand.z) * mix(.7, 1.15, wet);
  vec3 r = e * cos(a) + n * sin(a), s = cross(up, r);
  float splay = .35 + .5 * fract(aPart.x * .618 + iRand.w);
  vec3 p = up * (iPlace.y - .001) + r * splay * h * (aPart.z * .55 + aPart.z * aPart.z * .5) + up * h * aPart.z * (1.05 - .5 * splay * aPart.z) + windAt(up) * .35 * h * aPart.z * aPart.z;
  p += s * aPart.y * h * .13;
  vec3 lush = mix(vec3(.15, .27, .045), vec3(.07, .21, .06), iRand.w), dry = mix(vec3(.42, .33, .11), vec3(.31, .30, .10), iRand.w), cold = vec3(.17, .23, .14);
  vec3 c = mix(dry, lush, smoothstep(.04, .20, wet)); c = mix(cold, c, smoothstep(-6., 8., B.x));
  vCol = c * mix(mix(.95, .55, uNear), 1.45, aPart.z); vCol = mix(vCol, vec3(.85, .9, .97), smoothstep(.02, .1, A.z) * aPart.z * .8);
  vPos = p; vN = normalize(up + r * .35 + s * aPart.y * .3); vUp = up; vMix = vec4(-1., mix(mix(.75, .3, uNear), 1., aPart.z), .5, 0.);
  gl_Position = place(p);
}`;

// A trunk and a crown of leaves laid on puffs (warm lands) or on a cone (cold ones).
function treeGeometry(leaves) {
  const v = [], w = [], idx = []; // v: corner xy, kind, shade   w: round place xyz, cone height
  const push = (a, b) => { v.push(...a); w.push(...b); return v.length / 4 - 1; };
  for (let i = 0; i < 5; i++) { push([Math.cos((i / 5) * 6.283), Math.sin((i / 5) * 6.283), 0, 0], [0, 0, 0, 0]); push([Math.cos((i / 5) * 6.283), Math.sin((i / 5) * 6.283), 0, 1], [0, 0, 0, 0]); }
  for (let i = 0; i < 5; i++) { const a = i * 2, b = ((i + 1) % 5) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const puffs = [[0, 0.98, 0, 0.42], [0.34, 0.76, 0.05, 0.31], [-0.2, 0.74, 0.3, 0.31], [-0.17, 0.72, -0.31, 0.32], [0.1, 1.22, -0.05, 0.27]], ga = 2.39996;
  let n = 0; const total = puffs.length * leaves, big = Math.sqrt(50 / leaves) * 0.95;
  for (const [px, py, pz, r] of puffs) for (let i = 0; i < leaves; i++, n++) {
    const y = 1 - (2 * (i + 0.5)) / leaves, q = Math.sqrt(1 - y * y), a = i * ga + px * 7, dx = Math.cos(a) * q, dz = Math.sin(a) * q;
    const at = [px + dx * r, py + y * r, pz + dz * r, n / total], base = v.length / 4;
    push([-big, -0.1 * big, 1, 0], at); push([0, -big, 1, 0], at); push([big, -0.1 * big, 1, 1], at); push([0, 1.3 * big, 1, 1], at); idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { v: new Float32Array(v), w: new Float32Array(w), idx };
}

const TREE_VS = /* glsl */ `
in vec4 aPart, aLeaf; in vec3 iDir; in vec2 iPlace; in vec4 iRand;
out vec3 vPos, vN, vUp, vCol; out vec4 vMix;
${COMMON}${PLACE}
uniform float uSea, uScale;
void main(){
  vec3 up = iDir; float rim = rimAt(up); if (rim < .01 || beside(up * iPlace.y)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 A = cellA(iPlace.x), B = cellB(iPlace.x);
  float on = smoothstep(iRand.x * .62 + .06, iRand.x * .62 + .26, A.w) * step(uSea + .004, iPlace.y);
  if (on < .03) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 e = normalize(cross(abs(up.y) > .97 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), up)), n = cross(up, e);
  float ph = iRand.y * 6.283, H = uScale * low(up, rim) * mix(.86, 1., uNear) * (.62 + .75 * iRand.z) * (.25 + .75 * on); vec3 t1 = e * cos(ph) + n * sin(ph), t2 = cross(up, t1);
  float lat = abs(up.y), cone = step(.62, lat + (iRand.w - .5) * .25);
  vec3 sway = windAt(up) * .10, root = up * (iPlace.y - .002), p, N; float open = 1., thin = 0.;
  if (aPart.z < .5) {
    float r = H * mix(.085, .05, aPart.w); p = root + (t1 * aPart.x + t2 * aPart.y) * r + (up + sway * aPart.w) * H * mix(.8, .55, cone) * aPart.w;
    N = normalize(t1 * aPart.x + t2 * aPart.y); vCol = vec3(.20, .12, .075) * (.7 + .5 * iRand.w); open = .6;
  } else {
    vec3 c = aLeaf.xyz; vec3 q; vec3 nr;
    if (cone > .5) { float k = aLeaf.w, a = k * 250. * 2.39996, lv = fract(k * 5.) , y = .22 + 1.35 * sqrt(k) , r = .42 * (1.62 - y) * (.75 + .35 * lv); q = vec3(cos(a) * r, y - .12 * r, sin(a) * r); nr = normalize(vec3(cos(a), .55, sin(a))); }
    else { q = c; nr = normalize(c - vec3(0., .72, 0.)); vec3 nb = normalize(c - vec3(c.x * .55, .85, c.z * .55)); nr = normalize(nr + nb * .4); }
    vec3 at = root + (t1 * q.x + t2 * q.z + (up + sway * q.y) * q.y) * H; N = normalize(t1 * nr.x + t2 * nr.z + up * nr.y);
    float fl = fract(aLeaf.w * 91.7 + iRand.w); vec3 s1 = normalize(cross(N, up + t1 * (fl - .5) * 1.4 + vec3(.01))), s2 = normalize(cross(s1, N) + N * (fl * .9 - .25));
    float sz = H * mix(.125, .115, cone) * (.7 + .65 * fl); p = at + (s1 * aPart.x * .6 + s2 * aPart.y) * sz;
    vec3 g1 = mix(vec3(.045, .125, .040), vec3(.115, .185, .045), iRand.w), warm = mix(vec3(.07, .17, .09), vec3(.20, .24, .05), iRand.z), fir = mix(vec3(.035, .105, .075), vec3(.07, .15, .10), iRand.z);
    vec3 g = mix(mix(g1, warm, smoothstep(17., 25., B.x)), fir, cone);
    float fall = (1. - cone) * smoothstep(11., 6., B.x) * smoothstep(-6., 2., B.x); g = mix(g, mix(vec3(.52, .24, .04), vec3(.55, .11, .05), iRand.w), fall * .8);
    float spring = step(.66, iRand.y) * (1. - cone) * smoothstep(9., 13., B.x) * smoothstep(21., 16., B.x); vec4 L0 = linTex(A.y, 2); g = mix(g, mix(vec3(.75, .42, .45), L0.rgb, .5), spring * step(.42, fl) * step(.05, A.x));
    vCol = g * (.72 + .62 * fl) * mix(.42, 1.16, smoothstep(.45, 1.35, q.y));
    vCol = mix(vCol, vec3(.78, .83, .9), smoothstep(.02, .12, A.z) * smoothstep(-.1, .5, dot(N, up)) * .9);
    vCol = mix(vCol, mix(vec3(.09, .05, .04), vec3(2.2, .55, .06), smoothstep(.45, .95, sin(uTime * (2. + fl * 3.) + fl * 40.) * .5 + .5) * smoothstep(1.5, .4, q.y)), clamp(B.z, 0., 1.) * .9);
    open = mix(.45, 1.05, smoothstep(.4, 1.3, q.y)); thin = .45;
  }
  vPos = p; vN = N; vUp = up; vMix = vec4(-1., open, thin, 0.);
  gl_Position = place(p);
}`;

const FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos, vN, vUp, vCol; in vec4 vMix; out vec4 o;
${COMMON}${NOISE}${LIGHT}
void main(){
  vec3 n = normalize(vN), c = vCol;
  if (uNear > .3 && vMix.x >= 0.) {
    float a = vMix.w, v = vMix.x, close = smoothstep(.3, .75, uNear), w = fwidth(a) * 3.;
    float vein = smoothstep(.5 + min(w, .5), .5, abs(fract(a * (2.6 + 1.2 * v) + .5) - .5) * 3.4) * smoothstep(1., .55, v) * smoothstep(.9, .2, w);
    c *= 1. - close * vein * .16; c *= 1. + close * (.16 * smoothstep(.72, 1., abs(a)) + .10 * smoothstep(.75, 1., v));
  }
  o = vec4(air(lit(c, n, vUp, vPos + uSun * .009, vMix.y, vMix.z), vPos), 1.);
}`;
export const DEPTH_FS = `precision highp float; out vec4 o; void main(){ o = vec4(1.); }`;

const FAR = 0.17; // share of the flowers drawn from afar; the rest come in as you approach
const STRIDE = 10; // floats per plant: direction, cell, radius, four dice, rank

export function makeFlora({ ground, scene, shadowScene, uniforms, defines, count = 124000 }) {
  // Regions are the unit of culling, and of the list of plants that are up.
  const regions = ground.pieces.map(({ dir }) => ({ dir: new THREE.Vector3(...dir), flower: [], tuft: [], tree: [] }));
  const regionOf = (x, y, z) => { let b = 0, bd = -2; for (let i = 0; i < regions.length; i++) { const d = regions[i].dir, e = d.x * x + d.y * y + d.z * z; if (e > bd) { bd = e; b = i; } } return regions[b]; };

  const g = grid(), raft = ground.raft, thin = noise3(41);
  let hint = 0;
  const GA = Math.PI * (3 - Math.sqrt(5)), jit = 1.1 * Math.sqrt((4 * Math.PI) / count);
  for (let i = 0; i < count; i++) {
    const y0 = 1 - (2 * (i + 0.5)) / count, r0 = Math.sqrt(1 - y0 * y0);
    let x = Math.cos(GA * i) * r0 + (Math.random() - 0.5) * jit, y = y0 + (Math.random() - 0.5) * jit, z = Math.sin(GA * i) * r0 + (Math.random() - 0.5) * jit;
    const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
    hint = ground.nearest(x, y, z, hint);
    const r = raft ? 1.02 : ground.heightAt(x, y, z, hint);
    if (r < 0.985) continue;
    // Steep faces stay bare, so cliffs read as cliffs.
    let steep = 0;
    if (!raft) { const s = 0.006, r2 = ground.heightAt(x + s, y, z + s, hint), r3 = ground.heightAt(x - s, y + s, z, hint); steep = Math.max(Math.abs(r2 - r), Math.abs(r3 - r)) / s; }
    ground.weigh(x, y, z, hint);
    const u = Math.random() * (ground.bary[3] + ground.bary[4] + ground.bary[5]), own = u < ground.bary[3] ? ground.bary[0] : u < ground.bary[3] + ground.bary[4] ? ground.bary[1] : ground.bary[2];
    // One in ten strays in from a few fields away, so no meadow is of one kind.
    let cell = own;
    if (!raft && Math.random() < 0.1) for (let k = 0; k < 3; k++) cell = g.nb[cell * 6 + Math.floor(Math.random() * 6)];
    // Glades: places where the grass wins until the meadow is at its fullest.
    const glade = Math.min(1, Math.max(0, 0.5 + 1.1 * thin(x * 8, y * 8, z * 8) + 0.5 * thin(x * 19, y * 19, z * 19)));
    const item = { p: [x, y, z, cell, r, 0.62 * Math.random() ** 0.9 + 0.3 * glade, Math.random(), Math.random(), Math.random(), Math.random()], at: raft ? [...ground.bary] : null }, reg = regionOf(x, y, z);
    if (steep < 0.75 && r > 0.9965) reg.flower.push(item);
    if (steep < 1.0 && r > 1.001 && Math.random() < 0.5) reg.tuft.push({ at: item.at, p: [x, y, z, cell, r, Math.random(), ...item.p.slice(6, 9), Math.random()] });
    if (steep < 0.6 && r > 1.009 && Math.random() < 0.11) reg.tree.push({ at: item.at, p: [x, y, z, own, r, Math.random(), ...item.p.slice(6, 9), Math.random()] });
  }

  const dense = { value: FAR };
  const material = (vs, scale) => { const u = { ...uniforms, uScale: { value: scale }, uDense: dense }, head = 'precision highp float; precision highp int;\n'; return [
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines, vertexShader: `${head}uniform mat4 projectionMatrix, viewMatrix;\n${vs}`, fragmentShader: FS, uniforms: u, side: THREE.DoubleSide }),
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines: { ...defines, DEPTH: 1 }, vertexShader: head + vs, fragmentShader: DEPTH_FS, uniforms: u, side: THREE.DoubleSide })]; };
  const mats = { flower: material(FLOWER_VS, 0.0165), tuft: material(TUFT_VS, 0.017), tree: material(TREE_VS, 0.052) };
  const geo = {
    flower: [flowerGeometry([[0.4, 2], [0.74, 2], [0.94, 2], [1, 1]]), flowerGeometry([[0.16, 3], [0.36, 5], [0.56, 5], [0.75, 5], [0.88, 5], [0.955, 5], [0.99, 3], [1, 1]])],
    tuft: [tuftGeometry(), tuftGeometry()], tree: [treeGeometry(11), treeGeometry(50)],
  };
  for (const kind in geo) geo[kind] = geo[kind].map(({ v, w, idx }) => ({ aPart: new THREE.BufferAttribute(v, 4), aLeaf: w && new THREE.BufferAttribute(w, 4), index: new THREE.BufferAttribute(Uint16Array.from(idx), 1) }));
  for (const r of regions) {
    r.sets = [];
    for (const kind of ['flower', 'tuft', 'tree']) {
      const items = r[kind]; if (!items.length) continue;
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(items.length * STRIDE), STRIDE); buf.setUsage(THREE.DynamicDrawUsage);
      const meshes = geo[kind].map((form) => {
        const b = new THREE.InstancedBufferGeometry(); b.setAttribute('aPart', form.aPart); b.setIndex(form.index); if (form.aLeaf) b.setAttribute('aLeaf', form.aLeaf);
        [['iDir', 3, 0], ['iPlace', 2, 3], ['iRand', 4, 5], ['aRank', 1, 9]].forEach(([k, n, o]) => b.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, n, o))); b.instanceCount = 0; return b;
      });
      const mesh = (geom, m, s) => { const o = new THREE.Mesh(geom, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; s.add(o); return o; };
      const p = new Float32Array(items.length * STRIDE), at = raft && new Float32Array(items.length * 6); items.forEach((item, i) => { p.set(item.p, i * STRIDE); if (at) at.set(item.at, i * 6); });
      r.sets.push({ kind, p, at, buf, up: new Int32Array(items.length).fill(-1), far: mesh(meshes[0], mats[kind][0], scene), near: mesh(meshes[1], mats[kind][0], scene), shade: mesh(meshes[0], mats[kind][1], shadowScene) });
      r[kind] = null;
    }
  }

  // Only plants that stand, or are about to, reach the graphics card.
  let A = null, C = null, sea = 1;
  function muster(r) {
    for (const s of r.sets) {
      const { kind, p, at, up } = s, out = s.buf.array, far = dense.value; let n = 0, from = -1, to = 0;
      for (let i = 0, o = 0; o < p.length; i++, o += STRIDE) {
        const c = p[o + 3] * 4;
        if (kind === 'flower' ? A[c] + 0.12 < p[o + 5] || p[o + 9] > far : kind === 'tree' ? A[c + 3] < 0.05 + 0.6 * p[o + 5] - 0.03 : p[o + 9] > far || A[c + 2] > 0.32) continue;
        let h = p[o + 4];
        if (at) { const q = i * 6, m = C[at[q] * 4] * at[q + 3] + C[at[q + 1] * 4] * at[q + 4] + C[at[q + 2] * 4] * at[q + 5]; if (m < 0.57) continue; h = ground.turfAt(m); }
        if (h < sea + 0.001) continue;
        const k = n * STRIDE; // only what differs from last time is sent
        if (up[n] !== i || Math.abs(out[k + 4] - h) > 1e-4) { up[n] = i; for (let q = 0; q < STRIDE; q++) out[k + q] = p[o + q]; out[k + 4] = h; if (from < 0) from = n; to = n + 1; }
        n++;
      }
      if (to) { s.buf.addUpdateRange(from * STRIDE, (to - from) * STRIDE); s.buf.needsUpdate = true; }
      s.n = s.far.geometry.instanceCount = s.near.geometry.instanceCount = n;
    }
  }

  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 0.42); let turn = 0, due = 0, first = true;
  const slopes = [], amp0 = Float32Array.from(ground.amp);
  return {
    update(dt, camera, sun, near, cells, turf, seaR) {
      A = cells; C = turf; sea = seaR;
      const want = FAR + (1 - FAR) * Math.min(1, Math.max(0, (near - 0.12) / 0.5)); const coming = Math.abs(want - dense.value) > 1e-4; dense.value = want;
      frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const dist = camera.position.length(), cd = camera.position.clone().normalize(), horizon = Math.acos(Math.min(1, 1 / dist)) + 0.42 + 0.3;
      const live = [];
      for (const r of regions) {
        ball.center.copy(r.dir);
        const was = r.seen; r.seen = r.dir.dot(cd) > Math.cos(Math.min(Math.PI, horizon)) && frustum.intersectsSphere(ball); if (r.seen) live.push(r);
        if (first || (r.seen && !was)) muster(r);
        const d = r.dir.distanceTo(camera.position);
        for (const s of r.sets) { const up = r.seen && s.n > 0, close = s.kind === 'tree' ? near > 0.2 && d < 2.4 : near > 0.4 && d < 1.5; s.near.visible = up && close; s.far.visible = up && !close; s.shade.visible = up && r.dir.dot(sun) > -0.45; }
      }
      first = false;
      due = coming ? 4 : Math.min(4, due + live.length * dt * 5); // each five times a second, or as fast as may be while plants come in
      for (; due >= 1 && live.length; due--) muster(live[turn++ % live.length]);
    },
    // A cone rose or wore down: lift what grows on it.
    lift(site) {
      const [x, y, z] = ground.siteDir[site];
      slopes[site] ??= regions.filter((r) => r.dir.x * x + r.dir.y * y + r.dir.z * z > 0.75).map((r) => ({ r, stands: r.sets.flatMap(({ p }) => {
        const out = [];
        for (let o = 0; o < p.length; o += STRIDE) if (p[o] * x + p[o + 1] * y + p[o + 2] * z > 0.97) { const shape = ground.coneShape(site, p[o], p[o + 1], p[o + 2]); if (shape > 0) out.push({ p, o, shape, foot: p[o + 4] - amp0[site] * shape }); }
        return out;
      }) })).filter((q) => q.stands.length);
      for (const { r, stands } of slopes[site]) { for (const s of stands) s.p[s.o + 4] = s.foot + ground.amp[site] * s.shape; if (r.seen) muster(r); }
    },
  };
}
