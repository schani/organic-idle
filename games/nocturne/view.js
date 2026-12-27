// Draws the pond. Reads the sim, never writes to it. World: x right, y up, z away from us (the sim's y), metres.
import { W, D, shoreOf, PILLARS, NIGHT } from './sim.js';
import { makeRng } from '../../shared/rng.js';
import { program, FULL, target, mesh, mat } from './gl.js';
import { makeBackdrop, SKY, BACK } from './backdrop.js';
import { makeWater, POOL } from './water.js';
import { makeFigures, BIG } from './figures.js';
import { mix, clamp, smooth, glowOf, skinOf, inkOf, hourOf, AMBER } from './look.js';

const COMMON = `
uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime;
uniform vec3 uFogCol; uniform vec2 uFog;    // density, moonlight
uniform vec4 uLook;                         // land (0 pond, 1 tarn, 2 cave), fallen leaves, frost, metres of ice
float fogAt(float z) { return clamp(uFog.x * (0.05 + 0.62 * smoothstep(4.0, 16.0, z)), 0.0, 0.9); }
`;
const OBJ = `
#define LIT
uniform vec3 uAmb, uMoonCol, uMoonDir, uTree, uAmber;
uniform vec4 uLamps[3];                     // x, y, z, strength
vec3 lamps(vec3 p, vec3 n, float wrap) { vec3 c = vec3(0.0); for (int i = 0; i < 3; i++) { if (uLamps[i].w <= 0.0) continue; vec3 d = uLamps[i].xyz - p; float r2 = dot(d, d); c += uAmber * uLamps[i].w * clamp((dot(n, d) / sqrt(r2) + wrap) / (1.0 + wrap), 0.0, 1.0) / (0.35 + r2); } return c; }
`;

const sixOf = (of) => [0, 1, 2, 3, 4, 5].map((i) => `vec3(${of(i / 6).map((v) => v.toFixed(4)).join()})`).join();

export function createView(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This pond needs WebGL 2 with float targets.');
  gl.getExtension('OES_texture_float_linear');
  gl.disable(gl.DEPTH_TEST);

  const back = makeBackdrop(gl), water = makeWater(gl), fig = makeFigures(gl);
  const emptyVao = gl.createVertexArray();
  const cam = { pan: 0, panTo: 0, zoom: 1, zoomTo: 1, cx: 0, cy: 0, cxTo: 0, cyTo: 0 };
  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  let hdr, mir, bloom, soft, W2 = 0, H2 = 0;
  let world = '', shore = shoreOf('home');

  // ---- the scene in one full-screen pass: far plane, ground, water
  const ground = program(gl, FULL, COMMON + OBJ + SKY + `
in vec2 vUv; out vec4 o;
uniform mat4 uInv; uniform vec3 uRight, uUp, uFwd; uniform vec4 uLens;
uniform sampler2D uGrad, uBed, uMir, uBack; uniform vec3 uDeep, uLeaf; uniform vec4 uKoi[3], uHush; uniform float uWind, uRain, uDay;
const vec4 POOLBOX = vec4(${POOL.x.toFixed(1)}, ${POOL.z.toFixed(1)}, ${POOL.w.toFixed(1)}, ${POOL.d.toFixed(1)});
const float ZB = ${BACK.z.toFixed(1)};
vec2 backUV(vec2 p) { return vec2((p.x - (${BACK.x0.toFixed(1)})) / ${(BACK.x1 - BACK.x0).toFixed(1)}, p.y / ${BACK.y1.toFixed(1)}); }
float gaus(vec2 s, float v) { return exp(-dot(s, s) / (2.0 * v)); }
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec2 q = (ndc / uLens.z + uLens.xy);
  vec3 dir = normalize(uFwd + uRight * q.x * uLens.w * uRes.x / uRes.y + uUp * q.y * uLens.w);
  float footprint = 2.0 * uLens.w / (uRes.y * uLens.z);
  float tb = (ZB - uCam.z) / dir.z, yb = uCam.y + dir.y * tb;
  if (yb > 0.0) {
    vec2 p = vec2(uCam.x + dir.x * tb, yb);
    float px = footprint * tb;
    o = vec4(backdrop(p, px, 0.0), 1.0);
    return;
  }
  float t = -uCam.y / dir.y;
  vec3 P = uCam + dir * t; vec2 uv = (P.xz - POOLBOX.xy) / POOLBOX.zw;
  float px = footprint * t / max(0.12, -dir.y);
  bool inside = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
  float sd = inside ? (texture(uBed, uv).b * 255.0 - 128.0) / 60.0 : -1.5;
  vec4 n0 = texture(uNoise, P.xz * 0.21), n1 = texture(uNoise, P.xz * 0.9 + 0.4), nb = texture(uNoise, P.xz * 0.055 + 0.2);
  sd += (n1.r - 0.5) * 0.22;
  vec3 V = -dir;
  float lit = uFog.y;
  // ---- bank: moss and wet stones, only just lighter than the water's edge
  vec3 bank = vec3(0.0), col = vec3(0.0);
  if (sd < 0.10) {                        // under water it is not seen
  bank = mix(uTree * 0.55, uAmb * 0.17, smoothstep(0.35, 0.75, n0.r * 0.6 + n1.g * 0.45)) ;
  bank *= 0.55 + 0.75 * smoothstep(0.3, 0.8, n1.r);
  bank += uAmb * vec3(0.7, 1.0, 0.8) * mix(vec3(1.0), uLeaf, 0.5) * 0.05 * smoothstep(0.55, 0.8, n1.b);
  float snow = uLook.z * smoothstep(0.62 - 0.45 * uLook.z, 0.72, n0.b * 0.6 + n1.r * 0.5 + 0.20 * uLook.x);
  vec3 white = uAmb * vec3(0.92, 1.0, 1.06) * (0.80 + 0.30 * n1.g) + uMoonCol * lit * 0.24;
  bank = mix(bank, white, snow * step(uLook.x, 1.5));
  if (uLook.x > 1.5) bank = uAmb * vec3(0.95, 0.90, 0.78) * (0.10 + 1.1 * n0.r * n1.r * smoothstep(0.35, 0.7, n1.g)) + lamps(P, vec3(0.0, 1.0, 0.0), 0.3) * 0.2;
  bank += lamps(P, vec3(0.0, 1.0, 0.0), 0.3) * 0.10 * (0.4 + n1.r);
  }
  // ---- water
  if (sd > -0.05) {                       // nor water under the bank
  vec4 g = texture(uGrad, uv);
  float far = smoothstep(2.0, 14.0, P.z);
  vec2 w1 = (texture(uNoise, P.xz * vec2(0.10, 0.26) + vec2(uTime * 0.012, uTime * 0.017)).rb - 0.5);
  vec2 w2 = (texture(uNoise, P.zx * vec2(0.42, 0.20) - vec2(uTime * 0.021, uTime * 0.012)).gr - 0.5);
  float gust = smoothstep(0.35, 0.8, texture(uNoise, P.xz * 0.028 + vec2(uTime * 0.014, 0.0)).r) * uWind;
  vec2 s = g.xy * 1.0 + (w1 * 0.05 + w2 * 0.03) * (0.35 + 1.6 * gust);
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  vec3 R = reflect(-V, N); R.y = max(R.y, 0.02);
  float tr = (ZB - P.z) / max(0.05, R.z);
  vec2 hit = vec2(P.x + R.x * tr, R.y * tr);
  float smear = 0.35 + 1.2 * uWind + 1.4 * gust;
  vec3 refl = vec3(0.0); float ws = 0.0;
  for (int i = -2; i <= 2; i++) { float k = 1.0 - abs(float(i)) * 0.3; vec2 h2 = hit + vec2(0.0, float(i) * 0.34 * smear); h2.y = abs(h2.y); refl += k * min(textureLod(uBack, backUV(h2), 1.0 + smear * 0.8).rgb, vec3(1.6)); ws += k; }
  refl /= ws; if (uLook.x > 1.5) refl *= 1.8;
  // things standing by the water, from the mirrored view
  vec2 suv = gl_FragCoord.xy / uRes, bend = vec2(s.x, -s.y) * uLens.z * vec2(uRes.y / uRes.x, 1.0) * 0.55 / (0.35 + 0.06 * t);
  vec4 m = textureLod(uMir, suv + bend, 0.4 + 2.2 * uWind) * 0.5 + textureLod(uMir, suv + bend * 1.7, 1.5 + 2.0 * uWind) * 0.5;
  refl = refl * (1.0 - clamp(m.a, 0.0, 1.0)) + m.rgb;
  float cosv = max(0.0, dot(V, N));
  float F = 0.10 + 0.90 * pow(1.0 - cosv, 3.2);
  vec3 body = uDeep * (0.75 + 0.6 * nb.r) + uAmb * 0.030 * smoothstep(1.4, 0.0, sd) ;
  body += silverless(lit) * 0.0;
  vec4 fish = vec4(0.0);
  for (int i = 0; i < 3; i++) {             // koi: a warm shape a hand below the surface
    vec4 k = uKoi[i]; if (k.w < -90.0) continue; bool olm = k.w < -40.0;
    vec2 d = P.xz + s * 0.35 - k.xy; float c = cos(k.z), sn = sin(k.z); d = vec2(d.x * c + d.y * sn, -d.x * sn + d.y * c);
    if (olm) d *= vec2(0.55, 1.25);
    if (dot(d, d) > 1.0) continue;
    d.y += (olm ? 0.10 : 0.05) * sin(d.x * 7.0 - uTime * 4.0 + k.w) * smoothstep(0.3, -0.5, d.x);
    float wd = 0.125 * sqrt(max(0.0, 1.0 - (d.x + 0.02) * (d.x + 0.02) * 4.0)) * (0.7 + 0.5 * smoothstep(-0.5, 0.2, d.x));
    float fsh = smoothstep(0.03, -0.03, abs(d.y) - wd) * smoothstep(0.52, 0.47, abs(d.x + 0.02));
    fsh = max(fsh, 0.6 * smoothstep(0.06, 0.0, abs(d.y) - 0.11 * smoothstep(-0.42, -0.68, d.x)) * step(-0.70, d.x) * step(d.x, -0.4));
    float blot = smoothstep(0.49, 0.55, texture(uNoise, d * 0.6 + k.w * 0.1).r);
    fish = mix(fish, vec4(mix(vec3(0.72, 0.68, 0.56), vec3(0.95, 0.20, 0.03), olm ? 0.12 : blot) * (uAmb * 0.95 + uMoonCol * lit * 0.05 + 0.012) * (0.65 + 0.5 * smoothstep(0.09, 0.0, abs(d.y))), 1.0), fsh);
  }
  col = mix(mix(body, refl, clamp(F * 1.12, 0.0, 1.0)), fish.rgb, fish.a * 0.78 * (1.0 - 0.7 * F));
  // the crests take a little of the sky, the troughs lose it
  col *= 1.0 + clamp(g.w * 26.0, -0.35, 0.6);
  // moon path: probability that a wavelet here faces the moon
  vec3 L = normalize(vec3(uMoon.xy, ZB) - P), Hh = normalize(V + L);
  vec2 need = vec2(-Hh.x / Hh.y, -Hh.z / Hh.y) - s;
  float rough = 0.0011 + 0.0016 * uWind + 0.004 * gust + px * 0.004;
  vec2 gp = P.xz + 0.9 * w1.yx + 0.5 * w2;
  float grain = texture(uNoise, vec2(gp.x * 0.83 + gp.y * 0.41, gp.y * 2.30 - gp.x * 0.37) + vec2(uTime * 0.05, -uTime * 0.031)).g * texture(uNoise, vec2(gp.x * 1.27 - gp.y * 0.71, gp.y * 3.70 + gp.x * 0.83) - uTime * 0.043).r * (0.72 + 0.56 * texture(uNoise, P.xz * vec2(0.17, 0.31) + uTime * 0.011).b);
  float sparkle = smoothstep(0.17, 0.42, grain);
  float path = gaus(need * vec2(1.35, 0.55), rough) * 1.0 + gaus(need * vec2(0.9, 0.34), rough * 7.0) * 0.16;
  col += uMoonCol * lit * path * (0.10 + 1.75 * sparkle) * 1.10 * (0.45 + 0.55 * F * 4.0);
  vec2 toMoon = normalize(uMoon.xy * vec2(1.0, 0.0) + vec2(-P.x, ZB - P.z));
  float face = dot(s, -toMoon);
  col += (uMoonCol * lit * 0.10 + uAmb * 0.10) * clamp(face * 3.0, -0.25, 1.0) * (0.35 + F);
  // lanterns laid down the water
  for (int i = 0; i < 3; i++) if (uLamps[i].w > 0.0) {
    vec3 dl = uLamps[i].xyz - P; vec3 l = normalize(dl), h = normalize(V + l); vec2 nd = vec2(-h.x / h.y, -h.z / h.y) - s;
    col += uAmber * uLamps[i].w * (gaus(nd * vec2(1.3, 0.5), rough * 2.2) * (0.5 + 1.7 * sparkle) * 0.7 + 0.028 / (0.5 + dot(dl, dl)));
  }
  col = max(col, vec3(0.0));
  // leaves come down in autumn and lie where the wind left them
  if (uLook.y > 0.01) {
    vec2 lp = P.xz * 1.7 + s * 0.6 + vec2(uTime * 0.006, 0.0), id = floor(lp), h1 = fract(sin(vec2(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1)))) * 43758.5), h2 = fract(h1.yx * 91.7 + h1);
    vec2 q2 = fract(lp) - 0.5 - (h1 - 0.5) * 0.6; float an = h2.x * 6.28, c = cos(an), sn = sin(an); q2 = vec2(q2.x * c + q2.y * sn, -q2.x * sn + q2.y * c);
    float lf = smoothstep(1.0, 0.7, length(q2 / vec2(0.115, 0.055 * (1.0 - 1.5 * q2.x)))) * step(h2.y, uLook.y * (0.18 + 0.55 * smoothstep(1.6, 0.2, sd)));
    col = mix(col, mix(vec3(0.42, 0.10, 0.025), vec3(0.50, 0.30, 0.05), h1.x) * (uAmb * 1.1 + uMoonCol * lit * 0.22), lf * 0.9);
  }
  // ice grows out from the bank: snow on it, water showing through where it is thin
  float edge = uLook.w + ((n0.r - 0.5) * 1.5 + (n1.r - 0.5) * 0.35) * min(1.0, uLook.w), ice = uLook.w > 0.01 ? smoothstep(0.03, -0.03, sd - edge) : 0.0;
  if (ice > 0.0) {
    float thin = smoothstep(-0.9, 0.0, sd - edge), crack = smoothstep(0.035, 0.0, abs(nb.g + 0.35 * n0.g - 0.70)) + 0.6 * smoothstep(0.025, 0.0, abs(n0.b - 0.52));
    vec3 sheet = mix(uAmb * vec3(0.40, 0.56, 0.68), uAmb * vec3(0.80, 0.88, 0.95), smoothstep(0.40, 0.62, n0.r * 0.6 + n1.b * 0.45)) * 0.72;
    sheet += refl * 0.16 + uMoonCol * lit * (0.12 + 0.5 * path) + lamps(P, vec3(0.0, 1.0, 0.0), 0.3) * 0.5;
    sheet = mix(sheet, uDeep + refl * 0.30 + uAmb * 0.06, 0.55 * thin); sheet *= 1.0 - 0.35 * crack * (1.0 - 0.5 * thin);
    sheet += uAmb * 0.35 * smoothstep(0.10, 0.0, abs(sd - edge + 0.03));
    col = mix(col, sheet, ice);
  }
  // fright runs outward from a strike: a dark ring, and stillness behind it
  if (uHush.w > 0.0) { float hr = length(P.xz - uHush.xy) - uHush.z; col *= 1.0 - uHush.w * (0.62 * exp(-hr * hr * 0.9) + 0.22 * smoothstep(0.0, -1.5, hr)); }
  }
  col = mix(bank * 0.6, col, smoothstep(-0.05, 0.10, sd));
  col *= mix(0.30, 1.0, smoothstep(-0.25, 0.75, sd + (n0.r - 0.5) * 0.5)) + 0.45 * smoothstep(-0.2, -1.2, sd);
  // mist lies on the far water
  float roll = texture(uNoise, vec2(P.x * 0.035 - uTime * 0.0032, P.z * 0.10 + uTime * 0.001)).r;
  float f = fogAt(P.z) * (0.45 + 1.1 * roll) + smoothstep(11.5, 16.2, P.z) * (0.25 + 0.6 * uFog.x) * (0.4 + roll);
  col = mix(col, uFogCol * (0.75 + 0.5 * roll) + uMoonCol * lit * 0.035 * exp(-pow((P.x - uMoon.x) * 0.22, 2.0)), clamp(f, 0.0, 0.93));
  col = mix(col, veil(P.x), smoothstep(12.8, 16.3, P.z));
  o = vec4(col, 1.0);
}`.replace('  body += silverless(lit) * 0.0;\n', ''));

  // ---- lily pads, riding the height-field
  const PADSEG = 44, RINGS = [0.0, 0.35, 0.7, 0.92, 1.0];
  const pv = [], pi = [];
  for (const r of RINGS) for (let i = 0; i <= PADSEG; i++) pv.push(i / PADSEG, r);
  for (let r = 0; r < RINGS.length - 1; r++) for (let i = 0; i < PADSEG; i++) { const a = r * (PADSEG + 1) + i, b = a + PADSEG + 1; pi.push(a, b, a + 1, a + 1, b, b + 1); }
  const pads = mesh(gl, [[0, 2, new Float32Array(pv)]], [[1, 4], [2, 4]], 64, new Uint16Array(pi));
  const padProg = program(gl, COMMON + `
layout(location=0) in vec2 a; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1;  // x z r turn | seed age glow alpha
uniform sampler2D uGrad; uniform float uMirror; out vec3 vP; out vec3 vQ; flat out vec4 vI; out vec2 vS;
void main() {
  bool pad = uLook.x < 0.5;
  float notch = pad ? 0.17 + 0.08 * sin(i1.x * 9.0) : 0.0, an = i0.w + notch + a.x * (6.2832 - 2.0 * notch);
  float ang = an + (pad ? 0.0 : uLook.x > 1.5 ? 0.0 : 0.34 * sin(an * 5.0 + i1.x * 30.0));                 // floes have corners
  float r = a.y * i0.z * (1.0 + (pad ? 0.035 : 0.10) * sin(an * (pad ? 5.0 : 3.0) + i1.x * 20.0) + 0.02 * sin(an * 11.0)); an = ang;
  float lip = smoothstep(0.86, 1.0, a.y);
  vec2 p = i0.xy + vec2(cos(an), sin(an)) * r;
  vec2 guv = (mix(p, i0.xy, 0.35) - vec2(${POOL.x.toFixed(1)}, ${POOL.z.toFixed(1)})) / vec2(${POOL.w.toFixed(1)}, ${POOL.d.toFixed(1)});
  vec4 g = textureLod(uGrad, guv, 2.0);
  vec3 P = vec3(p.x, pad ? 0.012 + g.z * 1.4 + lip * 0.028 * (0.6 + 0.6 * sin(an * 3.0 + i1.x * 6.0)) : (uLook.x > 1.5 ? 0.10 * (1.0 - a.y * a.y) : 0.05 + g.z) * (1.0 - step(0.99, a.y)), p.y);
  vP = P; vQ = vec3(an - i0.w, a.y, a.x); vI = i1; vS = g.xy;
  gl_Position = uVP * vec4(P, 1.0);
}`, COMMON + OBJ + `
in vec3 vP; in vec3 vQ; flat in vec4 vI; in vec2 vS; out vec4 o; uniform sampler2D uNoise; uniform vec3 uLeaf;
const vec3 GLOWS[6] = vec3[6](${sixOf(glowOf)});
void main() {
  float r = vQ.y, a = vQ.x;
  vec4 n = texture(uNoise, vP.xz * 0.8 + vI.x);
  float fw = fwidth(a * 9.0 / 6.2832 * 2.0);
  bool pad = uLook.x < 0.5;
  float vein = !pad ? 0.0 : abs(fract(a * 17.0 / 6.2832) - 0.5) * 2.0; vein = smoothstep(0.86, 1.0, vein) * smoothstep(0.0, 0.35, r) * (1.0 - smoothstep(0.7, 1.0, r)) ;
  vec3 leaf = mix(vec3(0.030, 0.115, 0.070), vec3(0.085, 0.175, 0.060), n.r * 1.1) * mix(1.0, 0.72, vI.y) * mix(vec3(1.0), uLeaf, 0.8 * smoothstep(0.25, 0.75, n.b + 0.35 * vI.x));
  leaf = mix(leaf, vec3(0.19, 0.085, 0.040), smoothstep(0.55, 0.75, n.b + 0.25 * vI.y) * 0.55);
  leaf *= 1.0 + 0.55 * vein; leaf *= 0.72 + 0.4 * smoothstep(0.0, 0.8, r);
  leaf = mix(leaf, vec3(0.42, 0.50, 0.55), uLook.z * step(uLook.x, 0.5) * (0.30 * smoothstep(0.55, 1.0, r) + 0.35 * vein) * (0.5 + n.g));
  if (uLook.x > 1.5) leaf = mix(vec3(0.10, 0.105, 0.10), vec3(0.22, 0.20, 0.17), n.r * n.g * 2.2) * (0.85 + 0.35 * vI.x);
  else if (uLook.x > 0.5) leaf = mix(vec3(0.42, 0.55, 0.64), vec3(0.86, 0.90, 0.93), smoothstep(0.42, 0.60, n.b * 0.6 + n.g * 0.45)) * mix(0.62, 1.0, smoothstep(0.98, 0.80, r));
  vec3 N = normalize(vec3(-vS.x * 1.2 + (n.g - 0.5) * 0.35, 1.0, -vS.y * 1.2 + (n.r - 0.5) * 0.35));
  vec3 V = normalize(uCam - vP);
  float lip = smoothstep(0.93, 0.995, r);
  vec3 col = leaf * (uAmb * (0.95 + 0.35 * N.z) + uMoonCol * uFog.y * 0.16 * clamp(dot(N, uMoonDir) + 0.25, 0.0, 1.0) + lamps(vP, N, 0.25) * 2.4);
  vec3 H = normalize(V + uMoonDir);
  col += uMoonCol * uFog.y * (pow(max(0.0, dot(N, H)), 30.0) * (0.02 + leaf * 0.75) * (0.4 + 1.2 * n.g));
  col += uAmb * 0.055 * pow(1.0 - max(0.0, dot(N, V)), 2.5);
  // the lip catches light from behind; near side falls into shade
  col += (uAmb * 0.16 + uMoonCol * uFog.y * 0.09) * lip * (0.35 + 0.65 * smoothstep(-0.4, 0.9, sin(a + vI.w * 0.0)));
  float gh = fract(vI.z) * 6.0; int gk = int(gh); col += mix(GLOWS[gk], GLOWS[(gk + 1) % 6], fract(gh)) * floor(vI.z) / 63.0 * (0.34 * exp(-r * 2.6)) * (0.3 + leaf * 9.0);
  // dew
  vec2 dp = vP.xz * 9.0; vec2 id = floor(dp), f = fract(dp) - 0.5; float hh = fract(sin(dot(id, vec2(12.9, 78.2)) + vI.x) * 43758.5);
  float dew = smoothstep(0.985, 1.0, hh) * smoothstep(0.12, 0.02, length(f)); col += (uMoonCol * uFog.y * 0.9 + uAmb * 0.25) * dew;
  if (!pad) col = mix(col, (uAmb * 0.10 + leaf * uAmb * 0.35), smoothstep(0.90, 0.97, r)) ;
  col = mix(col, uFogCol, fogAt(vP.z) * 0.72);
  float al = smoothstep(1.0, 0.985, r) * vI.w;
  o = vec4(col, 1.0) * al;
}`);

  // ---- soft light laid on water and leaves by a glowing throat, a lamp, a tap
  const pools = mesh(gl, [[0, 2, quad]], [[1, 4], [2, 4]], 400);
  const poolProg = program(gl, COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; out vec2 v; out vec4 c; out vec3 vP; flat out float vS;
void main() { v = q; c = i1; vS = i0.z; vP = vec3(i0.x + q.x * i0.z, 0.0, i0.y + q.y * i0.z * i0.w); gl_Position = uVP * vec4(vP, 1.0); }`, COMMON + `
in vec2 v; in vec4 c; in vec3 vP; flat in float vS; out vec4 o; uniform sampler2D uGrad, uBed; uniform vec3 uAmb;
void main() {
  float r2 = dot(v, v); if (r2 > 1.0) discard;
  vec2 uv = (vP.xz - vec2(${POOL.x.toFixed(1)}, ${POOL.z.toFixed(1)})) / vec2(${POOL.w.toFixed(1)}, ${POOL.d.toFixed(1)});
  vec4 g = texture(uGrad, uv);
  if (c.a < 0.0) {                             // tadpoles: eggs first, then commas that turn together
    float grown = c.r, many = c.g, n = 5.0; vec2 g2 = (v + 0.02 * vec2(sin(uTime * 0.7 + c.b * 9.0), cos(uTime * 0.6))) * n, id = floor(g2), f = fract(g2) - 0.5;
    vec2 h = fract(sin(vec2(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1))) + c.b * 40.0) * 43758.5);
    if (h.x > many * 1.5 || length(id + 0.5) > n * 0.86) discard;
    float an = c.b * 20.0 + 1.6 * sin(uTime * 0.23 + c.b * 30.0) + (h.y - 0.5) * 1.6; vec2 q = f - (h - 0.5) * 0.45; q = vec2(q.x * cos(an) + q.y * sin(an), -q.x * sin(an) + q.y * cos(an));
    float w = 0.05 * sin(q.x * 13.0 + uTime * 11.0 + h.x * 40.0) * smoothstep(0.0, -0.3, q.x), sz = 0.6 + 0.6 * grown;
    float body = smoothstep(1.25, 0.75, length(q / vec2(0.15, 0.10) / sz)), tail = smoothstep(0.045, 0.0, abs(q.y - w) - 0.012) * smoothstep(-0.42 * sz, -0.30 * sz, q.x) * step(q.x, 0.0) * smoothstep(0.08, 0.2, grown);
    float egg = smoothstep(0.42, 0.36, length(q)) * smoothstep(0.16, 0.06, grown);
    o = vec4(uAmb * 0.10 * egg, max(max(body, tail) * 0.82, egg * 0.18)) * (1.0 - fogAt(vP.z)); return;
  }
  float k = c.a > 1.25
    ? step(0.0, uv.y) * step(uv.y, 1.0) * smoothstep(0.44, 0.52, texture(uBed, uv).b) * (vS > 6.0 ? smoothstep(5.0, 0.0, abs(sqrt(r2) - 0.9) / fwidth(sqrt(r2))) : 0.35 * smoothstep(2.6, 0.5, abs(sqrt(r2) - 0.9) / fwidth(sqrt(r2))) + 0.65 * exp(-pow((sqrt(r2) - 0.88) * 11.0, 2.0)) * (0.55 + clamp(g.w * 60.0, -0.4, 1.2))) * (c.a - 1.5)      // a drawn ring
    : (1.0 - r2) * (1.0 - r2) * exp(-r2 * 3.4) * c.a * (0.8 + clamp(dot(g.xy, v) * 5.0, -0.7, 1.6));
  if (c.a < 1.25) k *= mix(0.22, 1.0, smoothstep(0.42, 0.56, texture(uBed, uv).b));
  o = vec4(c.rgb * k * (1.0 - fogAt(vP.z) * 0.6), 0.0);
}`);

  // ---- reeds and grass: one blade, thousands of times
  const SEG = 7, bv = [];
  for (let i = 0; i <= SEG; i++) bv.push(-1, i / SEG, 1, i / SEG);
  const MAXB = 9000;
  const blades = mesh(gl, [[0, 2, new Float32Array(bv)]], [[1, 4], [2, 4]], MAXB);
  const bladeProg = program(gl, COMMON + `
layout(location=0) in vec2 a; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1;   // x z height width | lean seed kind soft
uniform vec3 uRight; uniform float uWind, uMirror, uSpread; out vec2 v; out vec3 vP; flat out vec4 vI; out float vW;
void main() {
  float t = a.y, h = i0.z, seed = i1.y;
  float sway = (sin(uTime * (0.7 + 0.5 * seed) + seed * 40.0 + i0.x * 0.7) * 0.5 + sin(uTime * 0.31 + i0.x * 0.35 + i0.y * 0.2)) * (0.025 + 0.10 * uWind) + 0.05 * uWind;
  float lean = i1.x + sway * (i1.w > 0.0 ? 0.5 : 1.0);
  float head = i1.z > 0.5 ? 1.0 : 0.0;
  float w = head > 0.5 ? mix(0.30, 0.22, t) + 1.15 * smoothstep(0.76, 0.785, t) * (1.0 - smoothstep(0.93, 0.95, t)) - 0.12 * step(0.96, t) : pow(1.0 - t, 0.75) * smoothstep(-0.25, 0.25, t);
  float x0 = i1.w > 0.0 ? 9.0 + (i0.x - 9.0) * uSpread : i0.x;
  vec3 P = vec3(x0, 0.0, i0.y) + vec3(lean * h * t * t, h * (t - 0.10 * lean * lean * t * t), 0.05 * h * sin(seed * 50.0) * t * t);
  float dist = length(uCam - P), half_ = i0.w * w, minw = i1.w + dist * 0.00062;
  vW = half_ / max(half_, minw);
  P += uRight * a.x * max(half_, minw) * 1.35;
  v = vec2(a.x * 1.35, t); vP = P; vI = i1;
  gl_Position = uVP * vec4(P, 1.0);
}`, COMMON + OBJ + `
in vec2 v; in vec3 vP; flat in vec4 vI; in float vW; out vec4 o; uniform float uCut; uniform vec3 uLeaf;
void main() {
  if (vP.y < uCut) discard;
  float s = abs(v.x), soft = vI.w > 0.0 ? 0.75 : 0.35;
  float al = smoothstep(1.0 + soft * 0.35, 1.0 - soft, s) * min(1.0, vW * 1.15) * smoothstep(0.0, 0.10, v.y);
  float head = step(0.5, vI.z) * step(0.77, v.y) * step(v.y, 0.945);
  vec3 n = normalize(vec3(v.x * 0.9, 0.25, -0.5));
  vec3 base = mix(vec3(0.045, 0.085, 0.050), vec3(0.10, 0.15, 0.065), fract(vI.y * 7.3) * v.y);
  base *= mix(vec3(1.0), uLeaf, 0.9); base = mix(base, vec3(0.30, 0.36, 0.40), uLook.z * (0.15 + 0.6 * smoothstep(0.35, 1.0, v.y)) * (0.4 + 0.6 * fract(vI.y * 13.1)));
  base = mix(base, vec3(0.085, 0.045, 0.022), head);
  vec3 col = base * (uAmb * (0.25 + 0.65 * v.y) + lamps(vP, n, 0.6) * 2.2);
  col += uMoonCol * uFog.y * 0.075 * pow(clamp(v.x * sign(uMoonDir.x) * 0.5 + 0.5, 0.0, 1.0), 3.0) * (0.25 + v.y) * vec3(0.75, 1.0, 0.85);
  col = mix(col, uTree * 0.30, 0.35 * (1.0 - v.y));
  col = mix(col, uFogCol, fogAt(vP.z) * mix(0.95, 0.65, v.y));
  if (vI.w > 0.0) col *= 0.45;
  o = vec4(col, 1.0) * al;
}`);

  // ---- figures from the atlas
  const sprites = mesh(gl, [[0, 2, quad]], [[1, 4], [2, 4], [3, 4], [4, 4]], 400);
  const spriteProg = program(gl, COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; layout(location=3) in vec4 i2; layout(location=4) in vec4 i3;
// foot x y z, size | uv rect | flip, glow, kind (0 frog, 1 heron, 2 owl, 3 lily), alpha | hue, shade, pallor, waterline
uniform vec3 uRight, uUp; out vec2 vT; flat out vec4 vA; flat out vec4 vB; out vec3 vP; out float vH; flat out float vF; flat out vec3 vSkin; flat out vec3 vGlow;
const vec3 SKINS[6] = vec3[6](${sixOf(skinOf)}), GLOWS[6] = vec3[6](${sixOf(glowOf)});
void main() {
  float lift = i2.z > 2.5 ? 0.243 : i2.z > 1.5 ? 0.092 : i2.z > 0.5 ? 0.064 : 0.145;
  vec2 c = vec2(q.x * 0.5, q.y * 0.5 + 0.5 - lift);
  vP = i0.xyz + uRight * c.x * i0.w + uUp * c.y * i0.w; vH = c.y;
  vec2 t = q * 0.5 + 0.5; if (i2.x < 0.0) t.x = 1.0 - t.x;
  vT = i1.xy + (t * 0.99 + 0.005) * i1.zw; vA = i2; vB = i3; vF = i2.x;
  float h = fract(i3.x) * 6.0; int k = int(h); vSkin = mix(SKINS[k], SKINS[(k + 1) % 6], fract(h)); vGlow = mix(GLOWS[k], GLOWS[(k + 1) % 6], fract(h));
  gl_Position = uVP * vec4(vP, 1.0);
}`, COMMON + OBJ + `
in vec2 vT; flat in vec4 vA; flat in vec4 vB; in vec3 vP; in float vH; flat in float vF; flat in vec3 vSkin; flat in vec3 vGlow; out vec4 o;
uniform sampler2D uN0, uN1, uNoise; uniform vec3 uRight, uUp, uFwd; uniform float uMirror;
void main() {
  vec4 a = texture(uN0, vT, -0.5), b = texture(uN1, vT, -0.5);
  if (a.a < 0.01) discard;
  float al = smoothstep(0.02, 0.9, a.a);
  vec3 g0 = a.rgb / a.a; vec4 g1 = b / a.a;
  vec2 nx = g0.rg * 2.0 - 1.0; nx.x *= vF; float nz = sqrt(max(0.0, 1.0 - dot(nx, nx)));
  vec3 N = normalize(uRight * nx.x + uUp * nx.y - uFwd * nz);
  float mask = g0.b, eye = g1.g, ao = g1.r, mark = g1.b * 2.0 - 1.0, spill = g1.a, kind = vA.z;
  vec4 n = texture(uNoise, vT * 14.0 + vB.y * 3.0);
  vec3 skin, warm = vGlow;
  if (kind < 0.5) {
    float back_ = smoothstep(-0.25, 0.55, N.y);
    vec3 hide = vSkin * (0.80 + 0.45 * vB.y);
    skin = mix(hide * 0.55 + vec3(0.13, 0.12, 0.075), hide, back_) * (0.62 + 0.76 * smoothstep(0.36, 0.64, n.r));
    skin = mix(skin, vec3(0.50, 0.44, 0.26), 0.80 * max(mark, 0.0)); skin = mix(skin, hide * 0.09, 0.88 * max(-mark, 0.0));
    skin = mix(skin, vec3(0.30, 0.27, 0.16) * (0.6 + 0.8 * warm), mask * 0.7);
    skin = mix(skin, vec3(0.50, 0.36, 0.33) * (0.8 + 0.3 * n.r), vB.z * (1.0 - 0.4 * max(-mark, 0.0)));
  } else if (kind < 1.5) {
    skin = mix(vec3(0.085, 0.115, 0.155), vec3(0.36, 0.43, 0.50), smoothstep(0.1, 0.9, g1.b));
    skin = mix(skin, vec3(0.80, 0.79, 0.74) * (0.62 + 0.42 * g1.b), spill);
    skin = mix(skin, vec3(0.020, 0.026, 0.042), mask); skin = mix(skin, vec3(0.70, 0.36, 0.08), smoothstep(0.2, 0.45, eye));
  }
  else if (kind < 2.5) skin = mix(vec3(0.12, 0.085, 0.055), vec3(0.62, 0.66, 0.70), vB.z) * (0.45 + 0.85 * g1.b);
  else skin = mix(vec3(0.72, 0.58, 0.64), vec3(0.95, 0.62, 0.22), mask);
  vec3 V = -uFwd;
  vec3 col = skin * (uAmb * (0.20 + 0.80 * clamp(N.y * 0.75 + 0.25, 0.0, 1.0)) * mix(0.15, 1.0, ao) + lamps(vP, N, 0.15) * 2.6);
  float wrap = clamp(dot(N, uMoonDir), 0.0, 1.0);
  col += skin * uMoonCol * uFog.y * wrap * 0.75 * ao;
  float rim = pow(1.0 - nz, 2.2) * clamp(dot(nx, normalize(vec2(uMoonDir.x, 0.75))) * 0.75 + 0.35, 0.0, 1.0);
  col += (uMoonCol * uFog.y * 0.34 + uAmb * 0.17) * rim * (kind < 0.5 ? skin * 3.2 + 0.14 : vec3(0.80, 0.95, 0.98) * (kind > 2.5 ? 0.5 : 0.8)) * smoothstep(0.1, 0.5, ao);
  float wet = pow(max(0.0, dot(reflect(uFwd, N), uMoonDir)), 34.0) * smoothstep(0.42, 0.62, n.g); col += uMoonCol * uFog.y * wet * 0.30 * step(kind, 0.5);
  if (kind < 0.5) {
    float vein = smoothstep(0.40, 0.60, n.g) * 0.35 + 0.72;
    float lamp = mask * (0.45 + 0.75 * nz) * vein;
    col += warm * vA.y * (lamp * 2.0 + spill * (1.0 - mask) * (0.05 + skin * 4.0));
    eye *= 1.0 - 0.85 * vB.z;
    float slit = smoothstep(0.62, 0.42, length((nx - vec2(0.12 * vF, 0.0)) * vec2(1.0, 1.7)));
    col = mix(col, mix((vSkin + vec3(0.30, 0.20, 0.05)) * (uAmb * 1.1 + uMoonCol * uFog.y * 0.10 + warm * vA.y * 0.2), vec3(0.004), slit) * (0.35 + 0.65 * nz), eye);
    vec2 cl = nx - vec2(0.32 * sign(uMoonDir.x + 0.001), 0.46);
    col += eye * (exp(-dot(cl, cl) * 40.0) * (uMoonCol * 0.6 * uFog.y + uAmb * 0.55) + warm * vA.y * 0.25 * smoothstep(0.2, -0.7, nx.y));
  } else if (kind < 1.5) { float iris = smoothstep(0.8, 0.95, eye); col = mix(col, vec3(0.95, 0.62, 0.08) * (uAmb + 0.03), iris); }
  else if (kind < 2.5) col += eye * uAmber * 0.55 * smoothstep(0.55, 0.9, nz) * (1.0 - smoothstep(0.94, 0.98, nz) * 0.9);
  col = mix(col, uFogCol, fogAt(vP.z) * (kind < 0.5 ? 0.62 : 0.55) * (1.0 - 0.6 * mask * clamp(vA.y, 0.0, 1.0)));
  // the waterline of a floating one
  float line = vB.a + 0.004 * sin(vP.x * 23.0 + uTime * 1.7);
  if (vB.a > -0.5) { al *= smoothstep(line - 0.004, line + 0.02, vH); col += (uAmb * 0.10 + uMoonCol * uFog.y * 0.05) * smoothstep(0.03, 0.0, abs(vH - line)); }
  al *= vA.w;
  o = vec4(col, 1.0) * al;
}`);

  // ---- flat things drawn in the shader: lantern, bamboo, bats, post
  const props = mesh(gl, [[0, 2, quad]], [[1, 4], [2, 4]], 128);
  const propProg = program(gl, COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; uniform vec3 uRight, uUp; out vec2 v; flat out vec4 vI; out vec3 vP; flat out float vS;
void main() { v = q; if (i1.x > 5.5) v.x *= 0.53; vI = i1; vS = i0.w; vP = i0.xyz + uRight * v.x * i0.w + uUp * q.y * i0.w; gl_Position = uVP * vec4(vP, 1.0); }  // dripstone is slimmer than tall`, COMMON + OBJ + `
in vec2 v; flat in vec4 vI; in vec3 vP; flat in float vS; out vec4 o; uniform sampler2D uNoise; uniform float uCut;
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// ---- dripstone: plates of flowstone with fringes hanging over the plate below, and the stalactites that feed them
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 wetStone(vec3 n, vec3 alb, float ao, float th, float h, float seed) {
  float film = texture(uNoise, vec2(th * 0.55 + seed, h * 0.16 + uTime * 0.010)).g, run = texture(uNoise, vec2(th * 1.9 + seed, h * 0.05 + uTime * 0.017)).r;
  vec3 amb = mix(uAmb, vec3(dot(uAmb, vec3(0.3, 0.5, 0.2))), 0.40) * 1.15, c = alb * amb * ao * (0.20 + 0.62 * clamp(0.5 + 0.5 * n.y, 0.0, 1.0) + 0.34 * clamp(-n.x, 0.0, 1.0)) + alb * lamps(vP, n, 0.4) * 2.4 * ao;
  float shine = pow(max(0.0, dot(n, normalize(vec3(-0.42, 0.62, -0.66)))), 26.0), rim = pow(1.0 - abs(n.z), 3.0) * clamp(-n.x, 0.0, 1.0);
  return c + (uAmb * 1.5 + uFogCol * 0.5) * ao * (shine * (0.35 + 1.5 * smoothstep(0.42, 0.66, film)) + 0.45 * rim + 0.30 * smoothstep(0.60, 0.72, run) * max(0.0, -n.z));
}
float fringe(float th, float i, float seed) { float k = 5.0 + 3.0 * h1(i + seed), w = 0.5 + 0.5 * cos(th * k + 6.28 * h1(i * 1.7 + seed)); return 0.06 + 0.24 * w * w * (0.45 + 0.55 * h1(floor(th * k / 6.2832 + h1(i * 1.7 + seed) + 0.5) + i * 3.1)); }
float girth(float y, float R, float H, float neck, float seed) { return R * (neck + 0.74 * exp(-y * 1.25) + 0.26 * exp(-pow((y - H * 0.60) / (H * 0.20), 2.0)) + 0.10 * sin(y * 2.9 + seed)); }
float plate(float i, float seed) { return i * 0.42 + 0.26 * (h1(i * 2.3 + seed) - 0.5); }
float lean(float i, float seed) { return 0.09 * sin(i * 1.3 + seed) + 0.05 * (h1(i * 4.1 + seed) - 0.5); }
vec4 stalactite(vec2 p, float cx, float tip, float w, float seed, float e) {      // colour, cover
  float y = p.y - tip; if (y < 0.0) return vec4(0.0);
  float r = w * (0.10 + 0.52 * pow(y, 0.62) + 0.16 * smoothstep(1.2, 5.0, y) * y) * smoothstep(0.0, 0.05, y) * (1.0 + 0.05 * sin(y * 7.0 + seed)); float q = (p.x - cx - 0.05 * sin(y * 1.3 + seed)) / r;
  float a = smoothstep(1.0, 1.0 - 1.5 * e / r, abs(q)); if (a <= 0.0) return vec4(0.0);
  float th = asin(clamp(q, -1.0, 1.0)), k = 4.0 + 3.0 * smoothstep(0.1, 0.5, r), f = 0.42 * sin(th * k + seed + 0.5 * sin(y * 1.1 + seed)) * smoothstep(0.05, 0.25, r); vec3 n = normalize(vec3(sin(th + f), -0.18, -cos(th + f)));
  float grow = texture(uNoise, vec2(y * 0.33, seed * 0.13)).r; vec3 alb = mix(vec3(0.80, 0.70, 0.54), vec3(0.62, 0.40, 0.22), smoothstep(0.45, 0.70, grow) * 0.55 + 0.25 * smoothstep(0.2, -0.4, f)); alb = mix(alb, vec3(0.86, 0.84, 0.76), smoothstep(0.7, 0.0, y) * 0.7);
  return vec4(wetStone(n, alb, 0.62 + 0.38 * smoothstep(-0.42, 0.2, f), th, p.y, seed) * a, a);
}
vec3 dripstone(float x, float h, int kind, float R, float seed, float e, out float al) {
  vec2 p = vec2(x, h);                    // drawn front to back, so what is hidden costs nothing
  float H = kind == 0 ? 4.15 : kind == 1 ? 2.75 : 1.15, tip = kind == 0 ? 3.75 : kind == 1 ? 4.05 : 4.35, neck = kind == 0 ? 0.40 : kind == 1 ? 0.46 : 0.62;
  vec4 o = stalactite(p, 0.0, tip, kind == 0 ? R * 1.05 : R * 0.80, seed, e); if (kind == 0) o *= smoothstep(tip + 0.10, tip + 0.45 + 0.12 * sin(x * 21.0), h);
  // what grows from the floor
  float low = h - 0.02; if (low < H + 0.35 && abs(x) < 2.5 * R + 0.12) {
    float i0 = floor(low / 0.42); vec4 m = vec4(0.0);
    for (int d = 1; d >= -1; d--) {
      float i = i0 + float(d), y0 = plate(i, seed), y1 = plate(i + 1.0, seed); if (y0 > H - 0.10 || i < 0.0) continue; if (i < 0.5) y0 = 0.0; if (y1 > H - 0.10) y1 = H;
      float r = girth(max(0.0, y0 + 0.2), R, H, neck, seed) * (0.90 + 0.24 * h1(i + seed * 1.3)), t = (low - y0) / (y1 - y0); r *= 1.0 + 0.15 * exp(-pow((t - 0.10) / 0.42, 2.0)) - 0.12 * smoothstep(0.45, 1.15, t); r *= i < 0.5 ? 1.10 : 1.0;
      float q = (x - lean(i, seed)) / r; if (abs(q) >= 1.0) continue; float th = asin(q), f = fringe(th, i, seed); if (low < y0 - f && i > 0.5) continue;
      if (low < -0.24 * r * cos(th) || low > y1 + 0.16 * cos(th)) continue;
      float crown = low - (H - 0.02 + (kind == 2 ? 0.16 * texture(uNoise, vec2(th * 0.21 + seed, 0.4)).r + 0.10 * sin(th * 3.0 + 1.0) : 0.0)); if (crown > 0.0) continue;
      float k = 5.0 + 3.0 * h1(i + seed), bend = 0.40 * sin(th * k + 6.28 * h1(i * 1.7 + seed)) * smoothstep(1.0, 0.1, t); vec3 n = normalize(vec3(sin(th - bend), mix(0.0, 0.95, smoothstep(0.25, 1.0, t)), -cos(th - bend)));
      float above = y1 - fringe(th, i + 1.0, seed) - low, ao = 1.0 - 0.72 * exp(-(above > 0.0 ? above / 0.07 : -above / 0.03)) * step(y1, H - 0.001);
      float grain = texture(uNoise, vec2(th * 0.30 + i * 0.37, low * 0.4 + seed)).g; vec3 alb = mix(vec3(0.84, 0.76, 0.61), vec3(0.62, 0.38, 0.19), clamp(smoothstep(0.42, 0.70, grain) * 0.7 + 0.45 * smoothstep(0.12, -0.45, t), 0.0, 0.85)); alb = mix(alb, vec3(0.30, 0.34, 0.31), 0.6 * smoothstep(0.35, 0.0, low));
      vec3 c = wetStone(n, alb, ao * (0.70 + 0.30 * smoothstep(-0.4, 0.3, cos(th * k))), th, h, seed); float bead = smoothstep(0.035, 0.0, abs(low - (y0 - f + 0.025))) * smoothstep(0.17, 0.24, f); c += (uAmb * 1.6 + uFogCol) * bead * 0.6;
      m = vec4(c, 1.0) * smoothstep(1.0, 1.0 - 1.5 * e / r, abs(q)); break;
    }
    if (kind != 0) {                      // seen a little from above: a cup of water, or a broken face with its rings
      float i = floor(H / 0.42) + 1.0; for (int j = 0; j < 3; j++) if (plate(i, seed) > H - 0.10) i -= 1.0;
      float r = girth(max(0.0, plate(i, seed) + 0.2), R, H, neck, seed) * (0.90 + 0.24 * h1(i + seed * 1.3)) * (kind == 1 ? 0.88 : 0.93); vec2 d = vec2(x - lean(i, seed), (low - H) / 0.27) / r; float l = length(d) + (kind == 2 ? 0.10 * (texture(uNoise, vec2(atan(d.y, d.x) * 0.3, seed)).r - 0.5) : 0.0), a = smoothstep(1.0, 1.0 - 2.5 * e / r, l);
      vec3 c = kind == 1 ? mix(vec3(0.80, 0.72, 0.58) * uAmb * 1.1, uAmb * vec3(0.55, 1.0, 0.95) * (0.35 + 1.3 * smoothstep(0.50, 0.75, texture(uNoise, d * 0.35 + uTime * 0.02).g)), smoothstep(0.86, 0.74, l)) : mix(vec3(0.92, 0.88, 0.78), vec3(0.60, 0.42, 0.26), smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(l * 34.0 + 3.0 * texture(uNoise, d * 0.2).r)) * 0.7) * uAmb * (0.95 + 0.35 * d.x) + lamps(vP, vec3(0.0, 1.0, 0.0), 0.4) * 1.2;
      m = m * (1.0 - a) + vec4(c, 1.0) * a;
    }
    o += (1.0 - o.a) * m;
  }
  if (h > 4.7) for (int i = 4; i >= 0; i--) { if (o.a > 0.999) break; float f = float(i), g = h1(f * 3.7 + seed); o += (1.0 - o.a) * stalactite(p, (f - 2.0) * 0.72 + 0.5 * (g - 0.5), tip + 1.0 + 1.9 * h1(f * 5.3 + seed), 0.20 + 0.26 * g, f * 2.1 + seed, e); }
  // a curtain between the hanging ones, striped along its hem
  float hem = 6.0 + 0.55 * sin(x * 2.3 + seed) + 0.30 * sin(x * 5.1 + seed * 2.0) + 0.55 * abs(x) * 0.5, up = h - hem, ca = smoothstep(0.0, e * 1.5, up) * smoothstep(1.9, 1.7, abs(x + 0.2)) * (1.0 - o.a);
  if (ca > 0.001) {
    float fold = sin(x * 9.0 + 1.6 * sin(up * 1.7 + seed)); vec3 band = mix(vec3(0.74, 0.60, 0.42), vec3(0.50, 0.24, 0.12), smoothstep(0.2, 0.7, sin(up * 13.0 + 1.5 * sin(x * 3.0))) * 0.7);
    o += ca * vec4(wetStone(normalize(vec3(fold * 0.7, -0.2, -0.8)), band, 0.62 + 0.30 * fold, x, h, seed), 1.0);
  }
  if (kind == 1) {                        // the drop that builds it
    float u = fract(uTime / 5.3), fall = max(0.0, u - 0.80) * 5.3, y = tip - 0.03 - 4.9 * fall * fall, a = smoothstep(0.034, 0.012, length(vec2(x, (h - y) / (1.0 + 5.0 * fall)))) * step(H, y) * smoothstep(0.1, 0.7, u); o = mix(o, vec4(uAmb * 5.0, 1.0), a);
  }
  al = o.a; return o.a > 0.0 ? o.rgb / o.a : vec3(0.0);
}
void main() {
  if (vP.y < uCut) discard;
  float px = fwidth(v.y) * 0.9; vec3 col = vec3(0.0); float al = 0.0;
  if (vI.x < 0.5) {                      // paper lantern: quad is 1.25 m to a side
    vec2 p = v; float sw = 0.03 * sin(uTime * 0.9 + vI.y * 9.0); p.x -= sw * (0.9 - p.y);
    vec2 r = vec2(0.36, 0.44); float e = length(p / r);
    float d = (e - 1.0) * 0.36; float body = smoothstep(px, -px, d);
    float rib = 0.80 + 0.20 * smoothstep(0.0, 0.35, abs(sin(p.y * 32.0)));
    float hot = exp(-dot(p - vec2(0.0, -0.10), p - vec2(0.0, -0.10)) * 7.0);
    vec4 n = texture(uNoise, p * 0.4 + vI.y);
    float bulge = sqrt(max(0.0, 1.0 - e * e));
    col = mix(vec3(1.0, 0.30, 0.055), vec3(1.0, 0.68, 0.30), hot) * (0.42 + 2.3 * hot) * rib * (0.75 + 0.5 * n.r) * (0.55 + 0.45 * bulge) * vI.z;
    col += vec3(0.05, 0.02, 0.01);
    al = body;
    float capd = max(abs(p.x) - 0.17, abs(abs(p.y) - 0.43) - 0.035); float c2 = smoothstep(px, -px, capd); col = mix(col, vec3(0.012, 0.010, 0.010) + uAmb * 0.03, c2); al = max(al, c2);
    float str = smoothstep(px * 1.2, 0.0, abs(p.x) - 0.006) * step(0.45, p.y); col = mix(col, uTree * 0.4, str * (1.0 - al)); al = max(al, str * 0.9);
    float tas = smoothstep(px * 1.2, 0.0, abs(p.x) - 0.022) * step(p.y, -0.45) * step(-0.72, p.y); col = mix(col, vec3(0.35, 0.06, 0.02) * (0.3 + uAmb), tas * (1.0 - al)); al = max(al, tas * 0.85);
  } else if (vI.x < 1.5) {               // bat, wings from y = flap
    float f = vI.y; vec2 p = vec2(abs(v.x), v.y);
    float x = p.x; float top = 0.10 + f * 0.62 * smoothstep(0.05, 0.62, x) - 0.75 * f * smoothstep(0.45, 1.0, x) * 0.55 + 0.10 * smoothstep(0.30, 0.42, x) * smoothstep(0.55, 0.42, x);
    float bot = top - (0.34 * (1.0 - x) * (0.55 + 0.45 * abs(sin(x * 9.4 + 0.5))) + 0.015);
    al = smoothstep(px, -px, max(p.y - top, bot - p.y)) * smoothstep(0.98, 0.95, x);
    float bodyd = length((v - vec2(0.0, 0.0)) / vec2(0.085, 0.20)) - 1.0; al = max(al, smoothstep(px * 8.0, 0.0, bodyd));
    float ears = max(abs(p.x - 0.055) - 0.035 * (1.0 - (v.y - 0.16) / 0.14), max(0.12 - v.y, v.y - 0.30)); al = max(al, smoothstep(px, -px, ears));
    col = vI.w > 1.5 ? uAmb * (0.55 + 0.35 * smoothstep(bot, top, p.y)) * (0.8 + 0.2 * step(0.5, fract(x * 7.0))) + uMoonCol * uFog.y * 0.2 : mix(uTree * 0.35, uAmb * 0.08, 0.3); al *= vI.z;
  } else if (vI.x < 2.5) {               // bamboo that fills, tips and knocks
    vec2 p = v; float tilt = vI.y; float c = cos(tilt), s = sin(tilt); vec2 piv = vec2(0.05, -0.15), q = p - piv; q = vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
    vec3 cane = vec3(0.13, 0.15, 0.055);
    float post = min(seg(p, vec2(-0.06, -0.95), vec2(-0.06, 0.02)), seg(p, vec2(0.17, -0.95), vec2(0.17, 0.02))) - 0.035;
    float tube = max(abs(q.y) - 0.075, abs(q.x) - 0.62); float spout = max(abs((p.y - 0.42) - (p.x - 0.7) * 0.25) - 0.05, abs(p.x - 0.62) - 0.42);
    float riser = max(abs(p.x - 0.94) - 0.045, max(-0.95 - p.y, p.y - 0.62));
    float node = smoothstep(0.02, 0.0, abs(abs(q.x) - 0.28)) ;
    float shade = 0.35 + 0.65 * smoothstep(-0.08, 0.06, q.y);
    float w = smoothstep(px, -px, tube); col = cane * shade * (1.0 + node * 0.4); al = w;
    float w2 = smoothstep(px, -px, min(spout, riser)); col = mix(col, cane * 0.7, w2 * (1.0 - al)); al = max(al, w2);
    float w3 = smoothstep(px, -px, post); col = mix(col, cane * 0.4, w3); al = max(al, w3);
    col = col * (uAmb * 1.5 + lamps(vP, -vec3(0.0, 0.0, 1.0), 0.6) * 2.0) + uMoonCol * uFog.y * 0.10 * smoothstep(0.02, 0.07, q.y) * w * (1.0 - w3);
    float wat = smoothstep(px * 1.6, 0.0, abs(p.x - 0.215 - 0.004 * sin(p.y * 30.0 + uTime * 20.0)) - 0.010) * step(p.y, 0.30) * step(piv.y + 0.06 + (p.x - piv.x) * tan(tilt), p.y);
    col = mix(col, uAmb * 0.9 + uMoonCol * uFog.y * 0.25, wat * 0.7); al = max(al, wat * 0.6);
  } else if (vI.x < 3.5) {               // pole that holds a lamp or an owl
    vec2 p = v; float bow = 0.30 * vI.y * smoothstep(0.1, 1.0, p.y) * smoothstep(0.1, 1.0, p.y);
    float d = abs(p.x - bow) - mix(0.017, 0.007, smoothstep(-1.0, 1.0, p.y)) * vI.z; al = smoothstep(px * 1.2, -px * 0.3, d) * step(p.y, 0.985) * smoothstep(-1.0, -0.94, p.y);
    col = vec3(0.10, 0.095, 0.05) * (uAmb * 0.9 + lamps(vP, vec3(0.0, 0.0, -1.0), 0.8) * 2.0) + uMoonCol * uFog.y * 0.03;
  } else if (vI.x > 5.5) {               // dripstone: vI.y says which, vI.z how thick
    col = dripstone(v.x * vS, vP.y, int(vI.y), vI.z * vS, fract(vI.y) * 40.0, px * vS, al);
  } else if (vI.x > 4.5) {               // a heron on the wing: vI.y beats, vI.w is where it heads
    vec2 p = v * vec2(sign(vI.w), 1.0); float f = vI.y; p.y += 0.05 * f;
    vec3 slate = vec3(0.34, 0.40, 0.47), pale = vec3(0.74, 0.74, 0.71), ink = vec3(0.07, 0.085, 0.11); vec3 lit = uAmb * 1.05 + uMoonCol * uFog.y * 0.10;
    for (int k = 0; k < 2; k++) {        // far wing, body, near wing
      float side = k == 0 ? 0.80 : 1.0; vec2 root = vec2(k == 0 ? 0.13 : 0.08, 0.035);
      float rise = (0.60 * f + 0.10) * side; rise = abs(rise) < 0.07 ? (rise < 0.0 ? -0.07 : 0.07) : rise;
      float u = (p.y - root.y) / rise, uc = clamp(u, 0.0, 1.0), lead = root.x + 0.05 + 0.24 * uc - 0.42 * uc * uc;
      float chord = 0.30 * sqrt(max(0.0, 1.0 - uc * uc)) * (1.0 - 0.35 * uc) + 0.012 - 0.022 * smoothstep(0.45, 0.8, uc) * abs(sin(uc * 21.0 + p.x * 26.0));
      float d = max(max(p.x - lead, lead - chord - p.x), max(-u, u - 1.0) * abs(rise)), w = smoothstep(px, -px, d), back = (lead - p.x) / max(chord, 0.02);
      vec3 c = mix(slate, ink, smoothstep(0.42, 0.62, back + 0.5 * smoothstep(0.55, 0.95, uc))) * (k == 0 ? 0.55 : 0.85 + 0.25 * f) * (0.88 + 0.12 * sin(back * 30.0 + uc * 8.0));
      col = mix(col, c * lit, w); al = max(al, w);
      if (k == 0) {
        float bod = (length((p - vec2(0.02, 0.012)) / vec2(0.235, 0.062)) - 1.0) * 0.06, tail = max(abs(p.y - 0.012) - 0.045 - 0.10 * (p.x + 0.30), max(-0.33 - p.x, p.x + 0.12));
        float neck = min(seg(p, vec2(0.17, 0.015), vec2(0.27, -0.028)), min(seg(p, vec2(0.27, -0.028), vec2(0.315, 0.045)), seg(p, vec2(0.315, 0.045), vec2(0.375, 0.052)))) - 0.030;
        float bill = seg(p, vec2(0.38, 0.050), vec2(0.545, 0.036)) - 0.011 + 0.02 * max(0.0, p.x - 0.40), legs = min(seg(p, vec2(-0.18, 0.0), vec2(-0.60, -0.030)), seg(p, vec2(-0.18, -0.01), vec2(-0.585, -0.048))) - 0.0075;
        float wl = smoothstep(px, -px, legs), wb = smoothstep(px, -px, min(bod, tail)), wn = smoothstep(px, -px, neck), wk = smoothstep(px, -px, bill), crown = smoothstep(px, -px, seg(p, vec2(0.30, 0.066), vec2(0.37, 0.068)) - 0.012);
        col = mix(col, ink * 1.4 * lit, wl); col = mix(col, slate * (0.80 + 3.0 * p.y) * lit, wb); col = mix(col, pale * (0.85 + 2.5 * (p.y - 0.01)) * lit, wn); col = mix(col, vec3(0.70, 0.50, 0.20) * lit, wk); col = mix(col, ink * lit, crown);
        al = max(al, max(max(wl, wb), max(wn, max(wk, crown))));
      }
    }
    al *= vI.z;
  } else {                                // cricket on a stem
    vec2 p = v; float d = min(length((p - vec2(0.0, 0.05)) / vec2(0.42, 0.13)) - 1.0, length((p - vec2(0.42, 0.10)) / vec2(0.15, 0.14)) - 1.0) * 0.13;
    d = min(d, min(seg(p, vec2(-0.15, 0.05), vec2(-0.42, 0.52)), seg(p, vec2(-0.42, 0.52), vec2(-0.62, -0.28))) - 0.028);
    d = min(d, min(seg(p, vec2(0.1, 0.0), vec2(0.2, -0.28)), seg(p, vec2(0.3, 0.0), vec2(0.42, -0.26))) - 0.018);
    d = min(d, min(seg(p, vec2(0.5, 0.18), vec2(0.95, 0.62)), seg(p, vec2(0.5, 0.18), vec2(0.78, 0.80))) - 0.009);
    al = smoothstep(px, -px, d); col = vec3(0.05, 0.045, 0.025) * uAmb + uAmber * vI.y * 0.35;
  }
  col = mix(col, uFogCol, fogAt(vP.z) * (vI.x < 1.5 ? 0.25 : vI.x > 5.5 ? 0.3 : 0.7) * min(1.0, abs(vI.w)));
  o = vec4(col, 1.0) * al;
}`);

  // ---- points of light: fireflies, drops, rain
  const motes = mesh(gl, [[0, 2, quad]], [[1, 4], [2, 4]], 900);
  const moteProg = program(gl, COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; uniform vec3 uRight, uUp; out vec2 v; flat out vec4 c;
void main() { v = q; c = i1; vec3 P = i0.xyz; float d = length(uCam - P); vec2 s = vec2(i0.w); if (i1.a < 0.0) s = vec2(0.006 + d * 0.0005, i0.w);
  P += uRight * q.x * s.x + uUp * q.y * s.y; gl_Position = uVP * vec4(P, 1.0); }`, `
in vec2 v; flat in vec4 c; out vec4 o;
void main() { if (c.a < 0.0) { o = vec4(c.rgb * (1.0 - abs(v.x)) * smoothstep(1.0, 0.2, abs(v.y)), 0.0); return; }
  float r = length(v); float core = exp(-r * r * 90.0) * 2.6 + exp(-r * r * 9.0) * 0.16 + 0.05 * pow(max(0.0, 1.0 - r), 3.0); o = vec4(c.rgb * core * c.a, 0.0); }`);

  // ---- ink on the water: who hears whom
  const inks = mesh(gl, [[0, 2, new Float32Array(Array.from({ length: 25 }, (_, i) => [i / 24, -1, i / 24, 1]).flat())]], [[1, 4], [2, 4]], 80);
  const inkProg = program(gl, COMMON + `
layout(location=0) in vec2 a; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; uniform vec3 uRight, uUp; out vec2 v; flat out vec4 c;
void main() { vec2 p = mix(i0.xy, i0.zw, a.x), d = normalize(i0.zw - i0.xy + 1e-4); float len = length(i0.zw - i0.xy); p += vec2(-d.y, d.x) * sin(a.x * 3.1416) * 0.10 * len;
  vec3 P = vec3(p.x, 0.16 + 0.10 * len * sin(a.x * 3.1416), p.y); float w = 0.006 + 0.0013 * length(uCam - P);
  P += uUp * a.y * w; v = a; c = i1; gl_Position = uVP * vec4(P, 1.0); }`, `
in vec2 v; flat in vec4 c; uniform float uTime; out vec4 o;
void main() { float e = 1.0 - v.y * v.y; float ends = smoothstep(0.0, 0.12, v.x) * smoothstep(1.0, 0.88, v.x); float run = 0.35 + 0.65 * smoothstep(0.75, 1.0, fract(v.x * 1.0 - uTime * 0.7)); if (c.a < 0.0) run = step(0.5, fract(v.x * 14.0)) * 0.8; o = vec4(c.rgb * e * ends * run * abs(c.a), 0.0); }`);

  // ---- picture finishing
  const down = program(gl, FULL, `in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
vec3 s(vec2 d) { vec3 c = texture(uT, vUv + d * uPx).rgb; return c * (1.0 / (1.0 + 0.35 * max(c.r, max(c.g, c.b)))); }
void main() { o = vec4(s(vec2(0.0)) * 0.25 + (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125 + (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625, 1.0); }`);
  // all coarser levels of the bloom at once, each smoothed over its own coarse pixels
  const spread = program(gl, FULL, `in vec2 vUv; out vec4 o; uniform sampler2D uT;
vec3 smoothly(vec2 p, vec2 n, float level) {      // cubic B-spline out of four fetches; p in pixels of the level
  vec2 f = fract(p - 0.5), g = 1.0 - f, i = p - f, w0 = g * g * g, w1 = 4.0 - 6.0 * f * f + 3.0 * f * f * f, w3 = f * f * f, s0 = (w0 + w1) / 6.0, s1 = 1.0 - s0;
  vec2 a = (i - 1.0 + w1 / (w0 + w1)) / n, b = (i + 1.0 + w3 / (6.0 * s1)) / n;
  return (textureLod(uT, a, level).rgb * s0.x + textureLod(uT, vec2(b.x, a.y), level).rgb * s1.x) * s0.y + (textureLod(uT, vec2(a.x, b.y), level).rgb * s0.x + textureLod(uT, b, level).rgb * s1.x) * s1.y;
}
void main() {
  vec3 c = vec3(0.0);
  for (int l = 1; l < 5; l++) { vec2 n = vec2(textureSize(uT, l)), p = vUv * n; for (int k = 0; k < 4; k++) c += smoothly(p + 0.9 * vec2(k % 2 * 2 - 1, k / 2 * 2 - 1), n, float(l)) * 0.25; }
  o = vec4(c, 1.0);
}`);
  const finish = program(gl, FULL, `in vec2 vUv; out vec4 o; uniform sampler2D uT, uB, uSoft, uNoise; uniform vec2 uRes; uniform float uTime, uDpr, uVeil, uDay;
vec3 tone(vec3 x) { x *= 1.05; return (x * (2.3 * x + 0.06)) / (x * (2.05 * x + 0.52) + 0.14); }
void main() {
  vec2 px = vUv * uRes / uDpr;
  // a dry brush: the picture is dragged a hair along slow strokes
  vec4 n = texture(uNoise, px * vec2(0.0021, 0.0052)), n2 = texture(uNoise, px * vec2(0.011, 0.034));
  vec2 pull = ((n.rb - 0.5) * 2.2 + (n2.rb - 0.5) * 1.5) * uDpr / uRes;
  vec3 c = texture(uT, vUv + pull).rgb;
  c += textureLod(uB, vUv, 0.0).rgb * 0.17 + texture(uSoft, vUv).rgb * 0.085;
  float vig = smoothstep(1.25, 0.35, length((vUv - vec2(0.5, 0.54)) * vec2(1.05, 1.15)));
  c *= mix(0.52, 1.0, vig);
  c = tone(c);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 0.96);
  c = mix(c, c * vec3(0.92, 1.0, 1.06) + vec3(0.0, 0.006, 0.014), (1.0 - l) * 0.6 * (1.0 - uDay));
  // paper tooth and pigment
  float tooth = texture(uNoise, px * 0.0047 + 0.5).g - 0.5 + 0.8 * (texture(uNoise, px / 512.0).a - 0.5);
  c *= 1.0 + 0.050 * tooth + 0.035 * (n2.g - 0.5);
  c += (texture(uNoise, px / 512.0 + fract(uTime * 7.13)).a - 0.5) / 160.0;
  o = vec4(mix(c, vec3(0.03, 0.09, 0.11), uVeil), 1.0);
}`);

  // ================= state that belongs to the picture only
  const rng = makeRng(31), frogs = new Map(), splashes = [], bats = [], rings = [], flies = [], raindrops = [], WALL = 13.2;
  let hush = null, olm = null;
  let reedSig = '', bladeSlices = [], lastTick = 0, simT = 0, veil = 1, focus = null, marker = null, ringsSeen = 0, echoed = 0;
  const SLICES = 18, Z0 = -5, Z1 = 16;
  const slice = (z) => clamp(Math.floor((z - Z0) / (Z1 - Z0) * SLICES), 0, SLICES - 1);
  for (let i = 0; i < 260; i++) flies.push({ x: rng.range(0, W), y: rng.range(0.25, 1.9), z: rng.range(0, D + 2), vx: 0, vy: 0, vz: 0, ph: rng.next(), w: rng.range(0.42, 0.50), hx: rng.range(0, W), hz: rng.range(0.5, D + 1.5), on: 0, flash: -9, cell: 0 });

  let grass = {};            // the bank of this world, and where the dice stood after it
  function plantBlades(reeds) {
    const old = grass.world === world, r = makeRng(old ? grass.dice : 9), list = old ? grass.list.slice() : [], thick = { home: 1, tarn: 0.32, cave: 0 }[world], low = world === 'tarn' ? 0.6 : 1;
    const put = (x, z, h, w, lean, kind, soft) => list.push([x, z, h, w, lean, r.next(), kind, soft]);
    // grass along the bank
    if (!old) for (let tries = 0; tries < 26000 * thick && list.length < 5200; tries++) {
      const x = r.range(-6, 24), z = r.range(-2.4, 15.6), d = shore(x, z);
      if (d > 0.10 || d < -1.6 || r.next() < -d * 0.35) continue;
      const near = z < 2.4 ? 0.62 : 1;
      put(x, z, low * r.range(0.10, 0.36) * (d > -0.35 ? 1.35 : 1) * near, r.range(0.010, 0.022), r.gauss() * 0.32, 0, 0);
    }
    if (!old) for (let i = 0; i < 90 * thick; i++) {    // tufts in the mist beyond the far bank
      const x = r.range(-5, 23), z = r.range(12.6, 15.9); if (shore(x, z) > -0.4) continue;
      for (let k = 0; k < 14; k++) put(x + r.gauss() * 0.22, z + r.gauss() * 0.08, r.range(0.2, 0.7), 0.018, r.gauss() * 0.3, 0, 0);
    }
    if (!old) grass = { world, list: list.slice(), dice: r.state() };
    for (const q of reeds) {
      const n = Math.round(74 * q.r * (0.15 + 0.85 * q.g));
      for (let i = 0; i < n; i++) {
        const a = r.next() * 6.283, d = Math.sqrt(r.next()) * q.r, x = q.x + Math.cos(a) * d, z = q.y + Math.sin(a) * d, k = (1 - 0.45 * d / q.r) * (0.25 + 0.75 * q.g);
        const tail = r.next() < 0.10;
        put(x, z, (tail ? r.range(1.15, 1.6) : r.range(0.55, 1.5)) * k, tail ? 0.022 : r.range(0.014, 0.027), r.gauss() * (tail ? 0.06 : 0.16), tail ? 1 : 0, 0);
      }
    }
    // the corner we look out from
    const front = (x0, x1, n, h) => { for (let i = 0; i < n; i++) { const u = r.next(); put(mix(x0, x1, u), r.range(-0.2, 0.6), h * r.range(0.5, 1.15) * (0.35 + 0.65 * Math.pow(Math.abs(u * 2 - 1), 0.5)), r.range(0.012, 0.030), r.gauss() * 0.22, r.next() < 0.07 ? 1 : 0, 0.009); } };
    if (world !== 'cave') { front(4.2, 6.3, 70 * thick, 2.5 * low); front(11.9, 14.0, 60 * thick, 2.3 * low); front(6.0, 12.2, 26 * thick, 1.35 * low); }
    list.sort((a, b) => b[1] - a[1]);
    if (list.length > MAXB) list.length = MAXB;
    const o = blades.data;
    bladeSlices = Array.from({ length: SLICES }, () => [0, 0]);
    list.forEach((b, i) => { o.set(b, i * 8); const s = bladeSlices[slice(b[1])]; if (!s[1]) s[0] = i; s[1]++; });
    blades.count = list.length; blades.upload();
  }

  // ================= camera
  function camera() {
    const a = canvas.width / canvas.height, t = clamp((1.55 - a) / 1.05), z = cam.zoom;
    const h = mix(5.0, 7.6, t), half = mix(21.5, 29, t) * Math.PI / 180, pitch = mix(13.6, 20.5, t) * Math.PI / 180, dist = mix(5.5, 6.6, t);
    const C = [9 + cam.pan, h, -dist], f = [0, -Math.sin(pitch), Math.cos(pitch)], u = [0, Math.cos(pitch), Math.sin(pitch)], th = Math.tan(half);
    const fy = z / th, fx = fy / a, ox = cam.cx * z, oy = cam.cy * z;
    const m = new Float32Array(16);
    // clip = (fx·x − ox·w, fy·y − oy·w, 0, w)
    const row = (r, v) => { m[r] = v[0]; m[4 + r] = v[1]; m[8 + r] = v[2]; m[12 + r] = -(v[0] * C[0] + v[1] * C[1] + v[2] * C[2]); };
    row(0, [fx, -ox * f[1], -ox * f[2]]); row(1, [0, fy * u[1] - oy * f[1], fy * u[2] - oy * f[2]]); row(3, [0, f[1], f[2]]);
    return { m, C, f, u, r: [1, 0, 0], th, a, z };
  }
  function toWorld(px, py, height = 0) {       // css pixels to the plane at `height`
    const c = camera(), b = canvas.getBoundingClientRect(), nx = ((px - b.left) / b.width * 2 - 1) / c.z + cam.cx, ny = (1 - (py - b.top) / b.height * 2) / c.z + cam.cy;
    const d = [nx * c.th * c.a, c.f[1] + c.u[1] * ny * c.th, c.f[2] + c.u[2] * ny * c.th];
    const t = (height - c.C[1]) / d[1];
    if (!(t > 0) || t > 60) return null;
    return [c.C[0] + d[0] * t, c.C[2] + d[2] * t];
  }
  function toScreen(x, y, z) { const c = camera(), b = canvas.getBoundingClientRect(), p = mat.apply(c.m, x, y, z); return [b.left + (p[0] * 0.5 + 0.5) * b.width, b.top + (0.5 - p[1] * 0.5) * b.height, b.height / (2 * c.th * p[2]) * c.z]; }

  function resize(quality) {
    const dpr = Math.min(devicePixelRatio || 1, 2) * quality, w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (w === W2 && h === H2) return;
    canvas.width = W2 = w; canvas.height = H2 = h;
    hdr?.drop(); mir?.drop(); bloom?.drop(); soft?.drop();
    hdr = target(gl, w, h, { format: gl.R11F_G11F_B10F }); mir = target(gl, w >> 1, h >> 1, { mips: 5 });
    bloom = target(gl, w >> 2, h >> 2, { format: gl.R11F_G11F_B10F, mips: 5 }); soft = target(gl, w >> 3, h >> 3, { format: gl.R11F_G11F_B10F });
  }

  let rainEase = 0, windEase = 0.3;

  // ================= per-frame bookkeeping of frogs
  function animate(h, dt, alpha, now) {
    const sim = h.sim, { f, s, env } = sim, t = s.tick / 4 - 0.25 * (1 - alpha), speed = h.speed || 1e-3;
    if (Math.abs(t - simT) > 400) { frogs.clear(); lastJump = now; }
    simT = t;
    const calls = [], many = new Map(); let choir = -1, top = 3;
    for (let i = 0; i < 256; i++) if (f.uid[i] && f.on[i]) { const n = (many.get(f.sp[i]) ?? 0) + 1; many.set(f.sp[i], n); if (n > top) { top = n; choir = f.sp[i]; } }
    for (let i = 0; i < 256; i++) {
      let q = frogs.get(i);
      if (!f.uid[i]) { if (q && !q.gone) { q.gone = now; } if (q && now - q.gone > 0.7) frogs.delete(i); continue; }
      if (!q || q.uid !== f.uid[i]) {
        q = { uid: f.uid[i], x: f.x[i], z: f.y[i], tx: f.x[i], tz: f.y[i], hop: -9, seen: f.last[i], call: -9, dur: 0.4, notes: 1, face: (f.uid[i] * 2.399) % 6.283, turn: 0, born: now, gone: 0, throat: 0, glow: 0, kin: 0 };
        frogs.set(i, q);
      }
      // moves
      if (Math.hypot(f.x[i] - q.tx, f.y[i] - q.tz) > 0.02) {
        const far = Math.hypot(f.x[i] - q.x, f.y[i] - q.z);
        if (f.goal[i] >= 0 || far < 0.6) q.swim = now; else { q.hop = now; q.hx = q.x; q.hz = q.z; q.hd = clamp(0.3 + far * 0.11, 0.35, 0.8); }
        q.face = Math.atan2(f.y[i] - q.z, f.x[i] - q.x);
        q.tx = f.x[i]; q.tz = f.y[i];
      }
      if (now - q.hop < (q.hd ?? 0)) { const u = (now - q.hop) / q.hd; q.x = mix(q.hx, q.tx, u); q.z = mix(q.hz, q.tz, u); q.y = Math.sin(u * Math.PI) * (0.35 + 0.5 * q.hd); q.air = true; }
      else {
        if (q.air) { q.air = false; q.x = q.tx; q.z = q.tz; if (shore(q.x, q.z) > 0) splashes.push({ x: q.x, z: q.z, t: 0, k: 0.8, r: 0.12 }); }
        q.y = 0; const k = 1 - Math.exp(-dt * 2.4); q.x += (q.tx - q.x) * k; q.z += (q.tz - q.z) * k;
      }
      // calls: each frog's last call time, shown when the picture's clock gets there
      if (f.last[i] !== q.seen) {
        if (f.last[i] > q.seen) {
          const wait = clamp((f.last[i] - t) / speed, 0, 0.5);
          q.call = now + wait; q.notes = Math.max(1, Math.round(f.notes[i])); q.dur = 0.16 + q.notes * 0.105;
          if (rings.length < 160) { const lead = f.sp[i] === choir; rings.push({ x: f.x[i], z: f.y[i], at: q.call, far: lead ? 2.6 : 1.7, k: (lead ? 0.42 : 0.20) * (0.45 + 0.55 * f.clar[i]), c: glowOf(s.kinds[f.sp[i]]?.hue ?? 0) }); if (s.world === 'cave' && lead && now - echoed > 0.45 / speed) { echoed = now; rings.push({ x: f.x[i], z: 2 * WALL - f.y[i], at: now + wait + 1.4 / speed, from: 2 * (WALL - f.y[i]) - 3, far: 2 * (WALL - f.y[i]) + 2, k: 0.07 * f.loud[i], c: glowOf(s.kinds[f.sp[i]]?.hue ?? 0) }); } }
          calls.push({ i, wait, pitch: f.pitch[i], notes: q.notes, timb: f.timb[i], loud: f.loud[i], x: f.x[i], z: f.y[i], clar: f.clar[i], sp: f.sp[i], cover: f.cover[i], masked: f.mask[i] / (f.mask[i] + f.loud[i]) });
        }
        q.seen = f.last[i];
      }
      const c = now - q.call; let e = 0;
      if (c > 0 && c < q.dur + 0.5) { const env_ = Math.min(1, c / 0.07) * (c < q.dur ? 1 : Math.exp(-(c - q.dur) * 9)); e = env_ * (0.70 + 0.30 * Math.cos((c / 0.105) * 6.283)); q.sing = env_; } else q.sing = 0;
      q.throat += ((f.on[i] ? 0.22 : 0) + e * 0.85 - q.throat) * Math.min(1, dt * 26);
      q.ember = Math.max(e, (q.ember ?? 0) * Math.exp(-dt * 2.6)); q.glow += (Math.max(e, 0.34 * q.ember) - q.glow) * Math.min(1, dt * 24);
      if (f.on[i] && !q.turned) { q.turned = true; if (Math.sin(q.face) > 0.2) q.face = -q.face; }
      if (!f.on[i]) q.turned = false;
    }
    // sim rings (pebbles, knocks, whistles) show up as drops
    for (const r of s.rings) if (r.t > ringsSeen) { ringsSeen = r.t; if (r.alarm) hush = { x: r.x, z: r.y, t: now - (t - r.t) / speed, k: r.k }; else splashes.push({ x: r.x, z: r.y, t: 0, k: 2.6, r: 0.17 }); }
    if (hush) { hush.r = (now - hush.t) * speed * 7; if (hush.r > 40) hush = null; }
    if (ringsSeen > t + 5) ringsSeen = 0;
    return calls;
  }

  function sources(out, max) {
    let n = 0; const st = 1 / 120;
    const put = (x, z, r, k) => { if (n < max) { out[n * 4] = x; out[n * 4 + 1] = z; out[n * 4 + 2] = r; out[n * 4 + 3] = k; n++; } };
    for (let k = splashes.length - 1; k >= 0; k--) { const p = splashes[k]; p.t += st; if (p.t > 0.34) { splashes.splice(k, 1); continue; } put(p.x, p.z, p.r, 0.0065 * p.k * Math.cos(p.t * 21) * Math.exp(-p.t * 5)); }
    for (const [i, q] of frogs) if (q.sing > 0.02) { q.wave = (q.wave ?? 0) + st * (4.4 + 1.3 * (q.pitch ?? 1.5)); put(q.x, q.z, 0.085, 0.0036 * q.sing * (q.loud ?? 0.7) * Math.sin(q.wave * 6.283)); }
      else if (q.swim && clock - q.swim < 0.9) put(q.x, q.z, 0.08, 0.0002 * Math.sin(clock * 22 + i));
    for (const r of raindrops) put(r[0], r[1], 0.045, r[2]);
    raindrops.length = 0;
    return n;
  }
  const LAND_ID = { home: 0, tarn: 1, cave: 2 };
  let clock = 0, pal = null, palOf = {}, lampList = [];

  // ================= draw lists
  const rect = new Float32Array(4);
  function lists(h, now, dt, p) {
    const sim = h.sim, { f, s, env } = sim, t = s.tick / 4;
    // pads
    let n = 0, o = pads.data;
    const glow = new Map();
    for (const [i, q] of frogs) if (f.pad[i] >= 0 && q.glow > 0.01) { const v = Math.floor(clamp(q.glow) * 63) + fract(s.kinds[f.sp[i]]?.hue ?? 0) * 0.99; if (v > (glow.get(f.pad[i]) ?? 0)) glow.set(f.pad[i], v); }
    const ps = s.pads.slice().sort((a, b) => b.y - a.y);
    for (const a of ps) { o.set([a.x, a.y, a.r, a.turn, a.id % 17 / 17, clamp(a.age / a.life), glow.get(a.id) ?? 0, clamp(a.age * 4 + 0.3) * (1 - 0.7 * smooth(a.life - 1, a.life, a.age))], n * 8); n++; }
    pads.count = n; pads.upload();
    // light pools
    n = 0; o = pools.data;
    const pool = (x, z, r, col, k, sq = 0.8) => { if (n < 400) { o.set([x, z, r, sq, col[0], col[1], col[2], k], n * 8); n++; } };
    for (const [i, q] of frogs) if (q.glow > 0.02) pool(q.x, q.z - 0.05, 1.25, glowOf(s.kinds[f.sp[i]]?.hue ?? 0), 0.50 * q.glow);
    for (const c of s.clutches) if (n < 120) pool(c[3], c[4], 0.30 + 0.10 * c[2], [c[2], clamp(c[1] / 26), fract(c[3] * 7.7 + c[8])], -1, 0.9);
    // each call sends a line of light over the water, so a wave of calls is seen to travel
    for (let k = rings.length - 1; k >= 0; k--) { const a = rings[k], u = (now - a.at) / (a.from ? 0.9 : 1.0); if (u > 1) { rings.splice(k, 1); continue; } if (u > 0) pool(a.x, a.z, (mix(a.from ?? 0.25, a.far, a.from ? u : 1 - (1 - u) ** 1.7)) / 0.9, a.c, 1.5 + a.k * (a.from ? Math.sin(u * 3.14) : (1 - u) ** 1.5), 1); }
    if (marker) pool(marker.x, marker.z, marker.r, marker.ok ? [1, 0.62, 0.26] : [0.7, 0.10, 0.05], 2.3, 1);
    for (const l of lampList) pool(l[0], l[2], 3.2, AMBER, 0.17 * l[3]);
    if (focus) { const q = frogs.get(focus.i); if (q && q.uid === focus.uid) pool(q.x, q.z, 0.62, [0.75, 0.95, 0.9], 1.5 + 0.5 * (0.7 + 0.3 * Math.sin(now * 3)), 1); }
    pools.count = n; pools.upload();
    // figures
    const list = [];
    for (const [i, q] of frogs) {
      const k = s.kinds[f.sp[i]]; if (!k || (f.uid[i] !== q.uid && !q.gone)) continue;
      q.pitch = f.pitch[i]; q.loud = f.loud[i];
      const depth = shore(q.x, q.z), onPad = f.pad[i] >= 0 || s.pads.some((a) => (a.x - q.x) ** 2 + (a.y - q.z) ** 2 < (a.r * 0.92) ** 2), wet = !onPad && depth > 0.12 + (s.world === 'tarn' ? 3 * s.ice : 0) && !q.air;
      const build = Math.min(4, Math.floor(k.shape * 5));
      const size = (0.68 - 0.105 * f.pitch[i]) * BUILD[build] * (f.sex[i] ? 1.06 : 1) * smooth(-0.35, 0.9, f.age[i]) * (0.94 + 0.12 * fract(q.uid * 0.37));
      const day = env.dark < 0.4 ? smooth(0.4, 0.05, env.dark) : 0;
      const al = clamp((now - q.born) * 1.4) * (q.gone ? 1 - clamp((now - q.gone) / 0.6) : 1) * (1 - 0.55 * day * (onPad ? 0 : 1));
      let yaw = Math.atan2(-Math.cos(q.face), -Math.sin(q.face));  // 0 faces us
      const flip = yaw < 0 ? -1 : 1; yaw = Math.abs(yaw);
      const yi = clamp(Math.round(yaw / Math.PI * 4), 0, 4), th = clamp(Math.round(q.throat * 3), 0, 3);
      // Singers ride high in the water; the rest show their eyes.
      q.sink = (q.sink ?? 0) + ((wet ? (f.on[i] ? 0.09 : BROW[build]) : 0) - (q.sink ?? 0)) * Math.min(1, dt * 3);
      const quad_ = size * 1.24;
      list.push([q.z, [q.x, q.y + (onPad ? 0.035 : 0) - q.sink * quad_, q.z, quad_, ...fig.frog(build, th, yi), flip, q.glow, 0, al, k.hue, fract(q.uid * 0.618), s.world === 'cave' ? 0.75 : 0, wet ? q.sink : -1]]);
    }
    // The heron flies in, wades, and flies off.
    if (s.heron) {
      const H = s.heron, side = H.x > 9 ? 1 : -1;
      if (!heronPos) { heronPos = { x: H.x, z: H.y, in: 0, side }; if (now - lastJump < 3) heronPos.in = 1; }
      heronPos.in = Math.min(1, heronPos.in + dt / 3.4);
      heronPos.x += (H.x - heronPos.x) * Math.min(1, dt * 0.9); heronPos.z += (H.y - heronPos.z) * Math.min(1, dt * 0.9); heronPos.face = H.face;
      const moving = Math.hypot(H.x - heronPos.x, H.y - heronPos.z) > 0.25, struck = H.struck !== undefined && t - H.struck < 0.8;
      if (heronPos.in >= 1) list.push([heronPos.z, [heronPos.x, -0.05, heronPos.z, 2.8, ...fig.big(struck ? BIG.strike : moving ? BIG.heron : BIG.stalk), H.face > 0 ? -1 : 1, 0, 1, 1, 0, 0, 0, 0.045]]);
    } else if (heronPos) { heronPos.out = (heronPos.out ?? 0) + dt / 4.5; if (heronPos.out > 1) heronPos = null; }
    for (const a of s.pads) if (a.bud && a.age > 2 && a.age < a.life - 2) list.push([a.y + a.r * 0.4, [a.x + Math.cos(a.turn + 2.4) * a.r * 1.05, 0.02, a.y + Math.sin(a.turn + 2.4) * a.r * 1.05, 0.62 * smooth(2, 4, a.age), ...fig.big(BIG.lily), a.id % 2 ? 1 : -1, 0, 3, 1, 0, 0, 0, -1]]);
    if (s.owl) list.push([s.owl.y, [s.owl.x, 2.12, s.owl.y, 0.95, ...fig.big(BIG.owl), s.owl.x > 9 ? 1 : -1, 0, 2, 1, 0, 0, s.world === 'tarn' ? 1 : 0, -1]]);
    list.sort((a, b) => b[0] - a[0]);
    spriteSlices = Array.from({ length: SLICES }, () => [0, 0]);
    list.length = Math.min(list.length, 400);
    list.forEach(([z, d], i) => { sprites.data.set(d, i * 16); const q = spriteSlices[slice(z)]; if (!q[1]) q[0] = i; q[1]++; });
    sprites.count = list.length; sprites.upload();
    // props
    const pl = [];
    s.lanterns.forEach((l, i) => { const side = l.x > 9 ? -1 : 1, H2_ = 1.95; pl.push([l.y + 0.02, [l.x - side * 0.44, H2_ * 0.5, l.y, H2_ * 0.5 * 1.0, 3, side * 1.45, 1.3, 1]]); pl.push([l.y, [l.x, 1.38, l.y, 0.52, 0, l.id % 10 / 10, (0.25 + 0.75 * env.dark) * clamp(l.left / 60) * (0.93 + 0.07 * Math.sin(now * 7 + i) * Math.sin(now * 3.1)), 1]]); });
    if (s.owl) pl.push([s.owl.y + 0.02, [s.owl.x, 1.06, s.owl.y, 1.08, 3, 0, 3.4, 1]]);
    if (s.bamboo) { const b = s.bamboo, a = t - 0.25 + 0.0 - b.knock, fill = clamp(1 - (b.next - simT) / 14); const tip = a < 1.6 ? Math.sin(clamp(a / 0.35) * 1.57) * (a < 0.7 ? 1 : 1 - smooth(0.7, 1.25, a)) : 0; pl.push([b.y, [b.x, 0.62, b.y, 0.72, 2, 0.32 - 0.12 * fill - 0.75 * tip, 0, 1]]); }
    if (s.crickets) pl.push([s.crickets.y + 0.01, [s.crickets.x - 0.01, 0.37, s.crickets.y, 0.34, 3, 0.1, 1.5, 1]]);
    if (s.crickets) pl.push([s.crickets.y, [s.crickets.x, 0.72, s.crickets.y, 0.13, 4, clamp(1 - (t - s.crickets.last) * 2), 0, 1]]);
    if (s.world === 'cave') PILLARS.forEach(([x, z, r], i) => pl.push([z - r - 0.4, [x, 6.1, z, 6.5, 6, i + 0.31 * i + 0.1, r / 6.5, 1]]));
    pl.sort((a, b) => b[0] - a[0]);
    propSlices = Array.from({ length: SLICES }, () => [0, 0]);
    pl.forEach(([z, d], i) => { props.data.set(d, i * 8); const q = propSlices[slice(z)]; if (!q[1]) q[0] = i; q[1]++; });
    n = pl.length;
    // bats over everything
    for (let k = bats.length - 1; k >= 0; k--) {
      const b = bats[k]; b.t += dt / b.dur; if (b.t > 1) { bats.splice(k, 1); continue; } if (b.t < 0) continue;
      const u = b.t, v = 1 - u, x = v * v * v * b.p[0][0] + 3 * v * v * u * b.p[1][0] + 3 * v * u * u * b.p[2][0] + u * u * u * b.p[3][0], y = v * v * v * b.p[0][1] + 3 * v * v * u * b.p[1][1] + 3 * v * u * u * b.p[2][1] + u * u * u * b.p[3][1], z = v * v * v * b.p[0][2] + 3 * v * v * u * b.p[1][2] + 3 * v * u * u * b.p[2][2] + u * u * u * b.p[3][2];
      if (n < 128) props.data.set([x + 0.08 * Math.sin(b.t * 31), y + 0.10 * Math.sin(b.t * 43), z, b.s, 1, b.owl ? Math.sin(now * 9 + b.a) * 0.55 * (Math.abs(b.t - 0.5) > 0.12 ? 1 : 0.2) + 0.25 : Math.sin(now * 34 + b.a) * 0.9 + 0.1, 1, b.owl ? 2 : 1], n++ * 8);
    }
    if (heronPos && (heronPos.in < 1 || heronPos.out)) {
      const u = heronPos.out ? smooth(0, 1, heronPos.out) : 1 - heronPos.in, d = heronPos.out ? heronPos.face : heronPos.side, far = u * u * 13;
      if (n < 128) props.data.set([heronPos.x + d * far, 1.05 + 4.6 * u ** 1.4, heronPos.z + 2.5 * u, 1.5, 5, Math.sin(now * (heronPos.out ? 7.5 : 6)) * (0.55 + 0.45 * u), clamp((1 - u) * 6), heronPos.out ? d : -d], n++ * 8);
    }
    batRange = [pl.length, n - pl.length];
    props.count = n; props.upload();
    fireflies(sim, dt, now);
    listening(sim);
  }
  const BUILD = [0.90, 0.95, 0.82, 1.18, 1.0], BROW = [0.40, 0.22, 0.36, 0.27, 0.33];      // size, and how deep each floats up to its eyes
  let heronPos = null, lastJump = -9, spriteSlices = [], propSlices = [], batRange = [0, 0];
  const fract = (x) => x - Math.floor(x);

  // Fireflies: pulse-coupled to near neighbours, as many as the insects of that patch.
  function fireflies(sim, dt, now) {
    const { env, s, food } = sim, step = Math.min(dt, 0.05); let n = 0; const o = motes.data, lampy = s.lanterns;
    const fired = [];
    for (const a of flies) {
      const gx = clamp(Math.floor(a.x / W * 6), 0, 5), gz = clamp(Math.floor(a.z / D * 4), 0, 3), want = food[gz * 6 + gx] * 0.75;
      const fit = s.world === 'home' && fract(a.w * 977.7) < want && env.dark > 0.5 && !s.raining ? 1 : 0;
      a.on += (fit - a.on) * step * 0.5;
      a.vx += (rng.next() - 0.5) * step * 1.8; a.vz += (rng.next() - 0.5) * step * 1.8; a.vy += (rng.next() - 0.5) * step * 1.1 + (0.75 - a.y) * step * 0.22;
      a.vx += (a.hx - a.x) * step * 0.03; a.vz += (a.hz - a.z) * step * 0.03;
      for (const l of lampy) { const dx = l.x - a.x, dz = l.y - a.z, r2 = dx * dx + dz * dz; if (r2 < 14) { const k = step * 0.5 / (0.6 + r2); a.vx += dx * k + dz * k * 0.8; a.vz += dz * k - dx * k * 0.8; a.vy += (1.2 - a.y) * k; } }
      const dr = Math.exp(-step * 0.9); a.vx *= dr; a.vy *= dr; a.vz *= dr;
      a.x += a.vx * step; a.y = Math.max(0.1, a.y + a.vy * step); a.z += a.vz * step;
      if (a.x < -1) a.vx += step; if (a.x > W + 1) a.vx -= step; if (a.z < 0.2) a.vz += step; if (a.z > D + 2.4) a.vz -= step;
      if (hush && Math.abs(Math.hypot(a.x - hush.x, a.z - hush.z) - hush.r) < 0.8) { a.ph = -1.6 - rng.next(); a.flash = -9; }
      a.ph += a.w * env.tempo * step;
      if (a.ph >= 1) { a.ph -= 1; a.flash = now; if (a.on > 0.2) fired.push(a); }
    }
    for (const a of fired) for (const b of flies) { if (a === b) continue; const r2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2; if (r2 < 9 && b.ph > 0) b.ph = clamp(b.ph + 0.085 * b.ph * (b.ph > 0.45 ? 1 : -0.6) * Math.exp(-r2 / 3), 0, 1.0); }
    for (const a of flies) {
      const u = now - a.flash, e = u < 0.09 ? u / 0.09 : Math.exp(-(u - 0.09) * 3.2);
      const k = a.on * e; if (k > 0.015 && n < 900) { o.set([a.x, a.y, a.z, 0.21, 0.80, 0.82, 0.22, k * 0.9], n * 8); n++; }
    }
    if (s.world === 'tarn' && rainEase > 0.02) {                      // so high up it falls as snow
      for (let i = 0; i < 420 * rainEase && n < 900; i++) { const q = fract(i * 0.618), z = -3 + 17 * fract(i * 0.377), v = 0.35 + 0.3 * q; o.set([9 + (fract(i * 0.733 + now * 0.012 * (1 + env.wind * 4)) - 0.5) * (16 + z * 1.4) + 0.25 * Math.sin(now * 0.7 + i), 5 * (1 - fract(i * 0.291 + now * v * 0.2)), z, 0.10, ...pal.amb.map((c) => c * 1.3), 0.35], n * 8); n++; }
    } else if (s.world !== 'cave' && rainEase > 0.02) for (let i = 0; i < 240 * rainEase && n < 900; i++) { const z = rng.range(-3, 14); o.set([rng.range(9 - 8 - z * 0.35, 9 + 8 + z * 0.35), rng.range(0, 5), z, rng.range(0.16, 0.34), ...pal.amb.map((c) => c * 0.30), -1], n * 8); n++; }
    motes.count = n; motes.upload();
  }

  function listening(sim) {
    const { f, s } = sim; let n = 0; const o = inks.data;
    if (focus) {
      const i = focus.i, q = frogs.get(i);
      if (q && q.uid === focus.uid && !q.gone) for (const j of focus.links ?? []) { const p = frogs.get(j.i); if (p && n < 80) { const c = j.mask ? [0.55, 0.12, 0.05] : j.pull > 0 ? [1.0, 0.60, 0.22] : [0.25, 0.65, 0.85]; o.set([p.x, p.z, q.x, q.z, ...c, (j.mask ? -1 : 1) * (0.35 + 0.9 * j.k)], n * 8); n++; } }
    }
    inks.count = n; inks.upload();
  }

  // ================= frame
  function frame(h, { dt, alpha, now }) {
    resize(h.quality); clock = now;
    cam.pan += (cam.panTo - cam.pan) * Math.min(1, dt * 6); cam.zoom += (cam.zoomTo - cam.zoom) * Math.min(1, dt * 5); cam.cx += (cam.cxTo - cam.cx) * Math.min(1, dt * 5); cam.cy += (cam.cyTo - cam.cy) * Math.min(1, dt * 5);
    fig.bake(4);
    const sim = h.sim, { s, env } = sim, c = camera();
    if (env !== palOf.env || env.tau !== palOf.tau || env.night !== palOf.night) { pal = hourOf(sim); palOf = { env, tau: env.tau, night: env.night }; }
    const p = pal;
    rainEase += ((s.raining ? 1 : 0) - rainEase) * Math.min(1, dt * 0.5); windEase += (env.wind - windEase) * Math.min(1, dt * 0.4);
    const sig = s.reeds.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)},${(r.g * 8) | 0}`).join('|');
    if (s.world !== world) { world = s.world; shore = shoreOf(world); reedSig = null; frogs.clear(); rings.length = splashes.length = bats.length = 0; hush = heronPos = null; lastJump = now; back.set(world); veil = 1; }
    if (sig !== reedSig) { reedSig = sig; water.setBed(s.reeds, shore); plantBlades(s.reeds); }
    const run = h.catchup ? 0 : 1;
    const calls = run ? animate(h, dt, alpha, now) : [];
    lampList = s.lanterns.map((l, i) => [l.x, 1.3, l.y, 1.5 * (0.12 + 0.88 * env.dark) * clamp(l.left / 60) * (0.93 + 0.07 * Math.sin(now * 7 + i) * Math.sin(now * 3.1))]);
    if (world === 'home' && rainEase > 0.05 || world === 'cave' && rng.next() < 0.10 + 0.5 * rainEase) for (let i = 0; i < 5 * Math.max(0.2, rainEase); i++) raindrops.push([rng.range(0, W), rng.range(0, D), 0.0011 * rng.range(0.5, 1.2)]);
    water.run(dt, sources);
    lists(h, now, dt, p);

    const lampsU = new Float32Array(12); lampList.slice(0, 3).forEach((l, i) => lampsU.set(l, i * 4));
    const cx = p.moon[0] - 9 - cam.pan, moonDir = norm([cx, p.moon[1], 14]);
    const fogCol = mix(p.mist, p.amb, 0.15).map((v) => v * 0.92), koi = new Float32Array(12).fill(-99);
    s.koi.slice(0, 3).forEach((k, i) => { const q = koiPos[i] ??= { x: k.x, y: k.y, a: k.a }; q.x += (k.x - q.x) * Math.min(1, dt * 1.2); q.y += (k.y - q.y) * Math.min(1, dt * 1.2); let da = k.a - q.a; da = Math.atan2(Math.sin(da), Math.cos(da)); q.a += da * Math.min(1, dt * 1.5); koi.set([q.x, q.y, q.a, k.k], i * 4); });
    // Damp still air breeds mist; dry or windy nights are clear.
    if (olm) {
      const u = (now - olm.t) / 5; if (u > 1) olm = null; else { const k = u < 0.35 ? 1 - u / 0.35 : -(u - 0.35) / 0.65, px = olm.tx + olm.side * k * 5, pz = olm.tz + Math.abs(k) * 1.6; koi.set([px, pz, Math.atan2(k > 0 ? -0.3 : 0.3, -olm.side), -50], 8); }
    }
    const day = p.dayness, moonCol = [0.98, 0.90, 0.72], damp = smooth(0.45, 0.95, env.humid) * (1 - smooth(0.25, 0.7, windEase)), fog = p.fog * (world === 'cave' ? 1 : 0.55 + 1.1 * damp);
    const U = {
      uVP: c.m, uCam: c.C, uRes: [W2, H2], uTime: now % 3600, uFogCol: fogCol, uFog: [fog + 0.22 * rainEase, p.moonlight * (1 - 0.55 * rainEase)],
      uAmb: p.amb, uMoonCol: moonCol, uMoonDir: moonDir, uTree: p.tree, uAmber: AMBER, uLamps: lampsU, uRight: c.r, uUp: c.u, uFwd: c.f, uWind: windEase, uNoise: back.noise,
      uLook: [LAND_ID[world], p.leaves, p.frost, world === 'tarn' ? 3 * s.ice : 0], uLeaf: p.leaf, uHush: hush ? [hush.x, hush.z, hush.r, hush.k * smooth(26, 8, hush.r)] : [0, 0, 0, 0],
    };
    const sky = {
      ...U, uTop: p.top, uLow: p.low, uMist: p.mist, uWarm: AMBER, uAmb_: p.amb, uMoon: p.moon, uAir: [p.stars * (1 - rainEase) * (1 - 0.6 * damp), clamp(0.10 + 0.22 * Math.max(0, s.wet) + 0.6 * rainEase), clamp(fog + 0.15 * rainEase), now % 3600], uGlow: p.moonlight * (1 - 0.7 * rainEase), uSun: p.sun, uSky: [LAND_ID[world], s.glow * env.dark ** 1.5, clamp(s.worms * 0.6), s.guano],
    };
    // the far shore as the water sees it, blurred: it drifts too slowly to need every frame
    if (!(now - backAt < 0.08) || veil > 0.5) { backAt = now; gl.bindVertexArray(emptyVao); back.render(sky); }

    const objects = (vp, mirror) => {
      const V = { ...U, uVP: vp, uMirror: mirror, uCut: mirror ? 0.0 : -1, uSpread: clamp(c.a / 1.6, 0.36, 1.5) };
      bladeProg.use(V); propProg.use(V); spriteProg.use({ ...V, uN0: fig.n0, uN1: fig.n1 });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (let k = SLICES - 1; k >= 0; k--) {
        const b = bladeSlices[k], q = spriteSlices[k], r = propSlices[k];
        if (b?.[1]) { bladeProg.use(); blades.draw(gl.TRIANGLE_STRIP, b[0], b[1]); }
        if (r?.[1]) { propProg.use(); props.draw(gl.TRIANGLE_STRIP, r[0], r[1]); }
        if (q?.[1] && fig.ready) { spriteProg.use(); sprites.draw(gl.TRIANGLE_STRIP, q[0], q[1]); }
      }
      if (batRange[1]) { propProg.use(); props.draw(gl.TRIANGLE_STRIP, batRange[0], batRange[1]); }
      if (motes.count) { gl.blendFunc(gl.ONE, gl.ONE); moteProg.use(V); motes.draw(gl.TRIANGLE_STRIP); }
    };
    // mirrored world for the reflections
    const mm = new Float32Array(c.m); for (let r = 0; r < 4; r++) mm[4 + r] = -mm[4 + r];
    mir.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); objects(mm, 1); mir.mip();

    hdr.bind(); gl.disable(gl.BLEND); gl.bindVertexArray(emptyVao);
    ground.use({ ...sky, uLens: [cam.cx, cam.cy, c.z, c.th], uGrad: water.grad, uBed: water.bed, uMir: mir, uBack: back.rt, uTrees: back.trees, uDeep: p.deep, uKoi: koi, uRain: rainEase, uDay: day });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (pools.count) { poolProg.use({ ...U, uGrad: water.grad, uBed: water.bed }); pools.draw(gl.TRIANGLE_STRIP); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (pads.count) { padProg.use({ ...U, uGrad: water.grad }); pads.draw(); }
    objects(c.m, 0);
    if (inks.count) { gl.blendFunc(gl.ONE, gl.ONE); inkProg.use(U); inks.draw(gl.TRIANGLE_STRIP); }

    // bloom and finish
    gl.disable(gl.BLEND); gl.bindVertexArray(emptyVao);
    bloom.bind(); down.use({ uT: hdr, uPx: [1 / W2, 1 / H2] }); gl.drawArrays(gl.TRIANGLES, 0, 3); bloom.mip();
    soft.bind(); spread.use({ uT: bloom }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W2, H2);
    if (fig.ready && !h.catchup) veil = Math.max(0, veil - dt * 0.8); else veil = Math.min(1, veil + dt * 2);
    finish.use({ uT: hdr, uB: bloom, uSoft: soft, uNoise: back.noise, uRes: [W2, H2], uTime: now % 60, uDpr: W2 / canvas.clientWidth, uVeil: veil * veil, uDay: day });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return calls;
  }
  const koiPos = []; let backAt = -9;
  const norm = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };

  return {
    frame, toWorld, toScreen, cam, frogs, ink: inkOf,
    get palette() { return pal; },
    splash: (x, z, k = 1) => splashes.push({ x, z, t: 0, k, r: 0.14 }),
    // Something takes, or misses, a caller: a bat, a white owl, or a pale thing under the water.
    strike(x, z, hit) {
      const side = rng.next() < 0.5 ? -1 : 1;
      if (world === 'cave') { olm = { x: x + side * 5, z: z + 1.5, tx: x, tz: z, t: clock, side }; if (hit) splashes.push({ x, z, t: 0, k: 1.8, r: 0.2 }); return; }
      const owl = world === 'tarn';
      bats.push({ t: 0, dur: owl ? 3.4 : 1.9, a: rng.next() * 6, s: owl ? 1.15 : 0.46, owl, p: [[x + side * 9, 6.5, z + 7], [x + side * 2.2, 0.5, z + 0.8], [x - side * 0.6, 0, z], [x - side * 8, 7.5, z + 6]] });
    },
    // The bats of the cave come home at dawn, in at the hole and up to the roof.
    roost() { for (let i = 0; i < 42; i++) bats.push({ t: -0.9 * rng.next(), dur: 3.2 + rng.next(), a: rng.next() * 6, s: 0.15 + 0.12 * rng.next(), p: [[2.5 + rng.gauss(), 12, 15], [6 + 3 * rng.gauss(), 7, 12], [9 + 4 * rng.gauss(), 3.5 + 2 * rng.next(), 9], [rng.range(1, 17), 11.5, rng.range(8, 15)]] }); },
    set focus(v) { focus = v; }, get focus() { return focus; }, set marker(v) { marker = v; },
  };
}
