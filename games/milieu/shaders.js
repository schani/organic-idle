import { NF } from './palette.js';

const COMMON = `
uniform vec2 uC; uniform float uS; uniform vec2 uR; uniform float uT;
uniform vec3 uPal[${NF * 4}];
uniform sampler2D uFa, uFb; // alarm heat o2 calm | food serum weave scent
const vec2 WORLD = vec2(48., 30.);
const float FAR = .9999; // the depth of the tissue; what floats in it lies a little nearer, white cells above that, each at its own depth
vec4 clip(vec2 w){ vec2 p = (w - uC) * uS / (uR * .5); return vec4(p.x, -p.y, FAR, 1.); }
uniform float uBodies; float depthOf(float row){ return uBodies > .5 ? 1. - (row + 1.) / 500. * 2. : FAR; }
vec3 pal(float f, int t){ return uPal[int(f + .5) * 4 + t]; }
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec2 h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.xx + p.yx) * p.xy * vec2(17.13, 31.7)); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
uniform vec4 uHot; uniform vec3 uShade, uDim;
vec2 mood(vec4 fa, float k){ return k * vec2(smoothstep(.12, .9, fa.x * uHot.a) * .34 + clamp(fa.y, 0., 1.) * .3, smoothstep(uDim.x, uDim.y, fa.z) * uDim.z); }
vec3 stain(vec3 c, vec2 m){ // inflamed and fevered paint runs hot; paint short of breath or light goes dusky
  c = mix(c, c * uHot.rgb + vec3(.06, .0, .0), m.x);
  return mix(c, mix(c, uShade, .5) * .94, m.y);
}
vec3 flush(vec3 c, vec4 fa, float k){ return stain(c, mood(fa, k)); }
// Up close, still smaller molecules fill what the painted ones leave bare.
vec3 crowd(vec2 p, float s, vec3 c, vec3 lo, vec3 hi, vec3 ink){
  float lod = smoothstep(26., 40., s * uS); if (lod <= 0.) return c;
  vec2 g = p / s, f = floor(g); float best = 9., seam = 9.; vec2 id = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 k = f + vec2(i, j), h = h2(k + 7.), q = g - k - .5 - (h - .5) * .55; float w = .1 + .16 * h.y, r = .27 + .11 * h.x;
    if (length(q) > w + r + .12) continue; // out of reach
    q = rot(h.x * 6.283) * q;
    float a = length(q - vec2(w, 0.)) - r, b = length(q + vec2(w, 0.)) - r * .88, d = min(a, b);
    if (d < best) { best = d; id = h; seam = abs(a - b); }
  }
  float w = 1. / (s * uS); vec3 q = mix(mix(c, lo, .5), mix(c, hi, .75), id.y);
  q = mix(mix(c, ink, .12), q, smoothstep(w, -w, best)); q = mix(q, mix(c, ink, .6), max(smoothstep(.07 + w, .02, abs(best)), smoothstep(.07 + w, .01, seam) * step(best, 0.) * .5));
  return mix(c, q, lod);
}
`;

export const groundVS = `out vec2 vW; ${COMMON}
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; gl_Position = vec4(q, FAR, 1.); vW = uC + vec2(q.x, -q.y) * uR * .5 / uS; }`;
export const groundFS = `in vec2 vW; out vec4 o; ${COMMON}
uniform sampler2D uWalls, uNoise; uniform vec4 uBox;
void main(){
  vec4 d = texture(uWalls, (vW - uBox.xy) / uBox.zw);
  vec4 n = texture(uNoise, vW * .055), n2 = texture(uNoise, vW * .31);
  float px = 1. / uS, j = (n2.g - .5) * .1;
  vec3 c = mix(pal(0., 0), pal(0., 1), smoothstep(.3, .7, n.b * .6 + n2.b * .4));
  vec3 m = mix(pal(18., 0), pal(18., 1), smoothstep(.3, .7, n.b));
  m = mix(m * .93, m, smoothstep(0., -1.1, d.g + j));
  vec3 p = mix(pal(6., 0), pal(6., 1), smoothstep(.3, .7, n2.b));
  p = mix(p * .92, p, smoothstep(0., -.9, d.r + j));
  float inM = smoothstep(px, -px, d.g), inP = smoothstep(px, -px, d.r);
  if (max(inM, inP) < 1.) c = crowd(vW, .105, c, pal(0., 0), pal(0., 2), pal(0., 3));
  if (inM > 0. && inP < 1.) m = crowd(vW, .12, m, pal(18., 0), pal(18., 2), pal(18., 3));
  if (inP > 0.) p = crowd(vW, .105, p, pal(6., 0), pal(6., 2), pal(6., 3));
  c = mix(mix(c, m, inM), p, inP);
  c = flush(c, texture(uFa, vW / WORLD), d.r < 0. ? .5 : 1.);
  o = vec4(c, 1.);
}`;

// Every small molecule. a1.w chooses what it hangs from: a cell row, the open world, a field that gates it, or from -600 down a white cell,
// where a0.xy is its place along the outline and between middle and outline.
export const molVS = `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1;
uniform highp sampler2D uRad; uniform sampler2D uState; uniform float uJig, uRot, uFlush; uniform int uBase;
out vec2 vP; flat out float vL, vR, vSz, vDead; flat out vec3 vA, vC, vI; flat out vec2 vMood; ${COMMON}
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float row = a1.w, size = a0.z; vec2 w = a0.xy; vDead = 0.;
  if (row < -599.) {
    row += 500.; int r = uBase - int(row) - 100, k = int(a0.x) & 63; float t = a0.x / 64. * 6.2831853;
    vec4 s0 = texelFetch(uState, ivec2(0, r), 0), hold = texelFetch(uState, ivec2(3, r), 0); // hold: size, nucleus x y r
    w = vec2(cos(t), sin(t)) * mix(texelFetch(uRad, ivec2(k, r), 0).r, texelFetch(uRad, ivec2((k + 1) & 63, r), 0).r, fract(a0.x)) * a0.y * s0.z;
    size *= s0.z * hold.x * step(hold.w, length(w - hold.yz)); w += s0.xy;
  }
  if (row >= 0.) {
    vec4 s0 = texelFetch(uState, ivec2(0, int(row)), 0), s1 = texelFetch(uState, ivec2(1, int(row)), 0);
    w = s0.xy + a0.xy * s0.z; float up = min(1., s0.z * 1.3) * step(.05, s0.z); if (uRot > .5) { w = s0.xy + a0.xy; up = smoothstep(a1.z * .8, a1.z * .8 + .2, texelFetch(uState, ivec2(3, int(row)), 0).x); } size *= up; vDead = 1. - s1.z;
  }
  vec4 fa = texture(uFa, w / WORLD), fb = texture(uFb, w / WORLD);
  float gate = 1., r = a1.z;
  if (row < -1.5 && uBodies < .5) {
    float v = row > -2.5 ? fa.x * 1.5 : row > -3.5 ? fa.w * 1.1 : row > -4.5 ? fb.x * .62 : row > -5.5 ? fb.y * .9 : row > -6.5 ? fb.z : 0.;
    gate = smoothstep(r, r + .12, v);
  }
  size *= gate;
  float ph = r * 628.3;
  vec2 jig = vec2(sin(uT * (.9 + r) + ph), cos(uT * (1.1 + h1(r) * .8) + ph * 1.7)) * .028 * uJig;
  jig += vec2(sin(uT * 2.7 + ph * 3.1), cos(uT * 3.1 + ph * 2.3)) * .009 * uJig;
  float a = a0.w + sin(uT * (.5 + r * .6) + ph) * .22 * uJig;
  vP = q * 1.12; vL = a1.x; vR = r; vSz = size; vMood = mood(fa, uFlush);
  vA = mix(pal(a1.y, 0), pal(a1.y, 1), .35 + r * .9); vC = pal(a1.y, 2); vI = pal(a1.y, 3);
  gl_Position = clip(w + jig + rot(a) * (q * 1.12 * size));
  if (uBodies > .5) gl_Position.z = depthOf(-row - 100.);
  if (size * uS < .35) gl_Position = vec4(2., 2., 2., 1.);
}`;
const molFragment = (below) => `in vec2 vP; flat in float vL, vR, vSz, vDead; flat in vec3 vA, vC, vI; flat in vec2 vMood; out vec4 o; ${COMMON}
uniform sampler2DArray uAtlas; uniform sampler2D uTissue;
void main(){
  vec4 t = texture(uAtlas, vec3(vP / 2.24 + .5, vL));
  float px = 1. / (uS * vSz), d = (t.r - .502) * 2. * .28;
  float a = smoothstep(px * .7, -px * .7, d)${below ? ' * texelFetch(uTissue, ivec2(gl_FragCoord.xy), 0).a' : ''};
  if (a < .01) discard;
  float big = vSz * uS;
  vec3 c = mix(vA, vC, clamp((t.b - .45) * .9 + (vR - .5) * .3, 0., .75));
  float w = max(.055, px * 1.05);
  float ink = smoothstep(-w - px * .6, -w + px * .6, d);
  float seam = (1. - smoothstep(0., max(.05, px * .9) / .3, t.g)) * smoothstep(5., 16., big) * .75;
  c = mix(c, c * .93, smoothstep(-.22, -.05, d)); // pigment pools at the rim
  c = mix(c, vI, max(ink * mix(.42, .92, smoothstep(3., 12., big)), seam));
  c = mix(c, mix(vec3(.62, .55, .47), c, .35), vDead * .75);
  c = stain(c, vMood);
  o = vec4(c * a, a);
}`;
export const molFS = molFragment(false), sapFS = molFragment(true); // sap and sea run beneath the linings: the alpha of the tissue says how much shows

// Bodies: a radius per ray, looked up by row.
const BLOB = `uniform highp sampler2D uRad, uState;
float ray(int row, int k){ k &= 63; float r = texelFetch(uRad, ivec2(k, row), 0).r; return r * (1. + .011 * sin(uT * .7 + float(k) * .39 + float(row) * 1.7) + .008 * sin(uT * 1.1 - float(k) * .69 + float(row))); }
vec2 rim(int row, int k, vec4 s0){ float a = float(k & 63) / 64. * 6.2831853; return s0.xy + rot(s0.w) * vec2(cos(a), sin(a)) * ray(row, k) * s0.z; }
`;
const fillVertex = (solid) => `uniform int uBase; out float vRho; out vec2 vW; flat out vec2 vO; flat out vec4 vS1; flat out vec4 vS2; flat out float vZ; ${COMMON} ${BLOB}
void main(){
  int row = uBase + gl_InstanceID, tri = gl_VertexID / 3, c = gl_VertexID % 3;
  vec4 s0 = texelFetch(uState, ivec2(0, row), 0); vS1 = texelFetch(uState, ivec2(1, row), 0); vS2 = texelFetch(uState, ivec2(2, row), 0);
  vW = c == 0 ? s0.xy : rim(row, tri + (c == 2 ? 1 : 0), s0); vRho = c == 0 ? 0. : 1.; vZ = s0.z; vO = s0.xy;
  gl_Position = s0.z < .03${solid ? ' || vS1.w < 1.' : ''} ? vec4(2., 2., 2., 1.) : clip(vW); if (s0.z >= .03) gl_Position.z = depthOf(float(gl_InstanceID));
}`;
export const fillVS = fillVertex(false), maskVS = fillVertex(true), maskFS = 'out vec4 o; void main(){ o = vec4(0.); }'; // the mask: only bodies that hide what is behind them
export const fillFS = `in float vRho; in vec2 vW; flat in vec2 vO; flat in vec4 vS1; flat in vec4 vS2; flat in float vZ; out vec4 o; ${COMMON}
uniform sampler2D uNoise; uniform float uFlush;
void main(){
  vec4 n = texture(uNoise, vW * .21 + vS2.z);
  vec3 c = mix(pal(vS1.x, 0), pal(vS1.x, 1), clamp(vS1.y * .6 + (n.b - .4) * .9, 0., 1.));
  c = mix(c, mix(pal(vS1.x, 0), pal(vS1.x, 3), .25), smoothstep(.66, 1., vRho + (n.g - .5) * .2) * .6);
  c = crowd(vW - vO, .1, c, pal(vS1.x, 0), pal(vS1.x, 2), pal(vS1.x, 3));
  c = mix(c, vec3(.6, .53, .45), (1. - vS1.z) * .55);
  c = mix(c, pal(15., 2), vS2.x * .28);
  c = flush(c, texture(uFa, vW / WORLD), uFlush);
  o = vec4(c, 1.) * vS1.w;
}`;
export const ribbonVS = `uniform int uBase; uniform float uHw; out vec2 vUV; flat out vec4 vS1; flat out float vHw; out vec2 vW; ${COMMON} ${BLOB}
void main(){
  int row = uBase + gl_InstanceID, k = gl_VertexID >> 1; float side = float(gl_VertexID & 1) * 2. - 1.;
  vec4 s0 = texelFetch(uState, ivec2(0, row), 0); vS1 = texelFetch(uState, ivec2(1, row), 0); vec4 s2 = texelFetch(uState, ivec2(2, row), 0);
  vec2 a = rim(row, k + 63, s0), b = rim(row, k, s0), c = rim(row, k + 1, s0), t = normalize(c - a);
  float hw = uHw * s2.w * mix(.55, 1., smoothstep(0., .6, s0.z)); hw = max(hw, 1.1 / uS);
  vec2 n = vec2(t.y, -t.x), p = b + n * side * (hw + 1. / uS);
  float beads = max(8., floor(s2.y * s0.z / (hw * .95)));
  vUV = vec2(texelFetch(uRad, ivec2(k & 63, row), 0).g, side * (1. + 1. / (uS * hw))); if (k == 64) vUV.x = 1.; vUV.x *= beads; vHw = hw; vW = p;
  gl_Position = s0.z < .03 ? vec4(2., 2., 2., 1.) : clip(p); if (s0.z >= .03) gl_Position.z = depthOf(float(gl_InstanceID));
}`;
export const lineVS = `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; uniform float uHw; out vec2 vUV; flat out vec4 vS1; flat out float vHw; out vec2 vW; ${COMMON}
void main(){ // a strip: point, normal, arc length, side, half width, family
  float hw = max(a1.z * uHw, 1.1 / uS), e = 1. + 1. / (uS * hw);
  vec2 p = a0.xy + a0.zw * a1.y * hw * e; vUV = vec2(a1.x / hw / .95, a1.y * e); vS1 = vec4(a1.w, .5, 1., 1.); vHw = hw; vW = p; gl_Position = clip(p);
}`;
// Membrane: two rows of lipid heads with pale tails between.
export const beadFS = `in vec2 vUV; flat in vec4 vS1; flat in float vHw; in vec2 vW; out vec4 o; ${COMMON}
uniform float uFlush;
void main(){
  float px = 1. / (uS * vHw), v = vUV.y, edge = smoothstep(1. + px * .5, 1. - px * .5, abs(v));
  float lod = smoothstep(2.6, 6.5, vHw * .95 * uS);
  vec3 A = pal(vS1.x, 0), C = pal(vS1.x, 2), I = pal(vS1.x, 3);
  vec3 c = mix(A, C, .55);
  float tails = smoothstep(.35, .5, abs(fract(vUV.x * 2.) - .5)) * step(abs(v), .5) * lod;
  c = mix(c, I, tails * .3);
  float s = sign(v); vec2 q = vec2((fract(vUV.x + (s > 0. ? .5 : 0.)) - .5) * .95, abs(v) - .56);
  float d = length(q) - .4;
  vec3 head = mix(c, mix(C, mix(A, C, .4), h1(floor(vUV.x + (s > 0. ? .5 : 0.)) + s)), smoothstep(px, -px, d));
  head = mix(head, I, smoothstep(px * .8 + .07, .0, abs(d)) * .85);
  float lines = smoothstep(.62 - px, .62 + px, abs(v));
  vec3 flatc = mix(c, I, lines * .72);
  c = mix(flatc, head, lod);
  float a = mix(edge, edge * max(smoothstep(px, -px, d - .07), step(abs(v), .56)), lod);
  c = mix(c, vec3(.55, .48, .41), (1. - vS1.z) * .5);
  c = flush(c, texture(uFa, vW / WORLD), uFlush);
  o = vec4(c, 1.) * a * vS1.w;
}`;
// Crypt lining: a cell-thick band wearing a brush border on the wet side. Vessel lining: flat cells with long nuclei.
export const liningFS = `in vec2 vUV; flat in vec4 vS1; flat in float vHw; in vec2 vW; out vec4 o; ${COMMON}
uniform sampler2D uNoise; uniform float uFlush;
void main(){
  float px = 1. / (uS * vHw), v = vUV.y, u = vUV.x * .95 * vHw; // u in world units; v > 0 faces the lumen
  vec4 n = texture(uNoise, vW * .6);
  bool crypt = abs(vS1.x - 8.) > .5;
  float f = vS1.x;
  vec3 A = pal(f, 0), B = pal(f, 1), C = pal(f, 2), I = pal(f, 3), c; float a = 1.;
  if (crypt) {
    float wob = (n.g - .5) * .05;
    float cell = u / .62 + wob, id = floor(cell), x = fract(cell) - .5;
    c = mix(A, B, .3 + .6 * h1(id)); c = mix(c, C, .5 * step(.72, h1(id + 9.)));
    float body = .34;
    // nuclei sit low in each cell
    vec2 q = vec2(x * .62 / vHw, v + .42 + .1 * (h1(id + 3.) - .5));
    float nu = length(q / vec2(.26, .30)) - 1.;
    c = mix(c, mix(pal(3., 0), pal(3., 1), h1(id + 5.)), smoothstep(px * 4., -px * 4., nu));
    c = mix(c, pal(3., 3), smoothstep(.1 + px * 5., .0, abs(nu)) * .7);
    c = mix(c, I, smoothstep(.03 + px * vHw * 1.6, 0., (.5 - abs(x)) * .62) * .75 * step(v, body));
    c = mix(c, I, smoothstep(.045 + px, 0., abs(v - body)) * .8);
    if (v > body) { // microvilli
      float m = u / .075 + n.g * .6, y = (v - body) / (1. - body), mx = abs(fract(m) - .5) * .075 / vHw, L = .72 + .28 * h1(floor(m));
      float w2 = .085 * .5 / vHw * .62, lod = smoothstep(1.6, 4., .075 * uS);
      float dd = max(mx - w2, (y - L) * (1. - body));
      float av = smoothstep(px * .6, -px * .6, dd);
      vec3 cv = mix(C, I, smoothstep(-px * 1.6, 0., dd) * .8);
      vec3 cf = mix(mix(B, C, .4), I, .22 * smoothstep(.5, .9, y));
      c = mix(cf, cv, lod); a = mix(smoothstep(1., .8, y) * .92, av, lod);
    }
    a *= smoothstep(-1. - px * .5, -1. + px * .5, v);
    c = mix(c, I, smoothstep(.05 + px, 0., abs(v + 1.) - .03) * .8);
  } else {
    float cell = u / 2.6 + v * .12, id = floor(cell), x = fract(cell) - .5;
    c = mix(A, B, h1(id) * .8 + n.b * .4);
    vec2 q = vec2(x * 2.6 / vHw, v + .05); float nu = length(q / vec2(1.55, .5)) - 1.;
    c = mix(c, mix(pal(3., 0), pal(3., 1), h1(id + 5.)), smoothstep(px * 3., -px * 3., nu));
    c = mix(c, pal(3., 3), smoothstep(.12 + px * 3., .0, abs(nu)) * .7);
    c = mix(c, I, smoothstep(.02 + px * vHw * 1.5, 0., (.5 - abs(x)) * 2.6) * .8);
    c = mix(c, I, smoothstep(.12 + px, .02, 1. - abs(v)) * .85);
    a = smoothstep(1. + px * .5, 1. - px * .5, abs(v));
  }
  c = flush(c, texture(uFa, vW / WORLD), uFlush);
  o = vec4(c, 1.) * a;
}`;

// Capillary: straw plasma between two thin walls.
export const tubeFS = `in vec2 vUV; flat in vec4 vS1; flat in float vHw; in vec2 vW; out vec4 o; ${COMMON}
uniform sampler2D uNoise; uniform float uFlush;
void main(){
  float px = 1. / (uS * vHw), v = abs(vUV.y), u = vUV.x * .95 * vHw;
  vec3 c = mix(pal(6., 0), pal(6., 1), texture(uNoise, vW * .5).b);
  float lod = smoothstep(3., 7., .15 * uS); // plasma: a jittered packing
  if (lod > 0.) { vec2 g = vW / .15, f = floor(g); float best = 9.; vec2 id = vec2(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = f + vec2(i, j), h = h2(k); vec2 q = g - k - .5 - (h - .5) * .5; float ca = cos(h.x * 6.28), sa = sin(h.x * 6.28); q = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca); float d = length(vec2(max(abs(q.x) - .16 * h.y, 0.), q.y)) - (.30 + .16 * h.x); if (d < best) { best = d; id = h; } } float w = 1. / (.15 * uS); vec3 q = mix(c, mix(pal(6., 1), pal(id.y > .9 ? 26. : 6., 2), id.x), smoothstep(w, -w, best)); q = mix(q, pal(6., 3), smoothstep(.09 + w, 0., abs(best)) * .75); c = mix(c, q, lod); }
  float wallv = smoothstep(.72 - px, .72 + px, v); c = mix(c, mix(pal(vS1.x, 0), pal(vS1.x, 1), h1(floor(u / 1.4) + sign(vUV.y))), wallv);
  c = mix(c, pal(vS1.x, 3), max(smoothstep(.05 + px, 0., abs(v - .72)), smoothstep(.07 + px, 0., 1. - v)) * .85);
  c = mix(c, pal(vS1.x, 3), wallv * smoothstep(.03 + px, 0., abs(fract(u / 1.4) - .5) * 1.4) * .7);
  o = vec4(flush(c, texture(uFa, vW / WORLD), uFlush), 1.) * smoothstep(1. + px * .5, 1. - px * .5, v);
}`;

// Microbes, red cells, phages: drawn from distance formulas so they stay sharp at any zoom.
export const critVS = `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2;
out vec2 vP; flat out float vK, vF, vR, vSz, vSp; flat out vec4 vA; flat out vec4 vFa; ${COMMON}
void main(){ // x y size angle | kind family seed fade | coat asleep sx sy
  const vec3 EXT[12] = vec3[12](vec3(1.06, 1.06, 1.06), vec3(1.13, 1.13, .52), vec3(.95, .95, .53), vec3(.95, .95, .55), vec3(2.45, 1.37, .76), vec3(1.29, 1.29, .99), // back, front, side
    vec3(1.2, 1.2, 1.2), vec3(.95, .95, .95), vec3(1.25, 1.2, 1.03), vec3(.95, .95, .95), vec3(.98, .98, .98), vec3(1.5, 1.5, .8));
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; int k = int(a1.x + .5); vec3 ext = EXT[k]; if (k == 0) ext.z *= mix(1., .42, a2.x);
  vP = q * (vec2(q.x < 0. ? ext.x : ext.y, ext.z) + 2. / max(uS * a0.z * a1.w, 4.)); vK = a1.x; vF = a1.y; vR = a1.z; vSz = a0.z * a1.w; vA = a2; vFa = texture(uFa, a0.xy / WORLD); vSp = 0.;
  gl_Position = vSz * uS < .5 ? vec4(2., 2., 2., 1.) : clip(a0.xy + rot(a0.w) * vP * vSz); gl_Position.z = .999;
}`;
export const critFS = `in vec2 vP; flat in float vK, vF, vR, vSz, vSp; flat in vec4 vA; flat in vec4 vFa; out vec4 o; ${COMMON}
float px;
vec3 A, B, C, I;
// jittered packing of round molecules: returns colour over base
vec3 packed(vec2 p, float s, vec3 base, vec3 a, vec3 b, vec3 ink){
  float lod = smoothstep(3., 7., s * vSz * uS); if (lod <= 0.) return base;
  vec2 g = p / s, f = floor(g); float best = 9.; vec2 id = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = f + vec2(i, j), h = h2(c + vR * 91.); vec2 q = c + .5 + (h - .5) * .5; if (length(g - q) > .69 + px / s) continue; q += vec2(sin(uT * 1.3 + h.x * 40.), cos(uT * 1.1 + h.y * 40.)) * .05; float d = length(g - q) - (.40 + .14 * h.x); if (d < best) { best = d; id = h; } }
  float w = px / s;
  vec3 c = mix(base, mix(a, b, id.y), smoothstep(w, -w, best));
  c = mix(c, ink, smoothstep(.07 + w, 0., abs(best)) * .75);
  return mix(base, c, lod);
}
float capsule(vec2 p, float h, float r){ p.x -= clamp(p.x, -h, h); return length(p) - r; }
float bent(vec2 p, float h, float r, float k){ p.y += k * (p.x * p.x - h * h * .5); return capsule(p, h, r) * .92; }
float around(vec2 p, float h, float r){ // position along a capsule's outline
  if (abs(p.x) <= h) return p.y > 0. ? p.x : 3.14159 * r + 2. * h - p.x;
  float a = p.x > 0. ? atan(p.y, p.x - h) : atan(p.y, -p.x - h);
  return p.x > 0. ? h + (1.5708 - a) * r : -h - (1.5708 - a) * r;
}
void over(inout vec4 o, vec3 c, float a){ o = vec4(mix(o.rgb, c, a), a + o.a * (1. - a)); }
// surface keys: the shape antibodies must fit. sx sets spacing and spread, sy sets length and fork.
void keys(inout vec4 o, float t, float d, vec2 s, vec3 c, vec3 ink, float per){
  float n = max(4., floor(per / mix(.17, .32, s.x))), sp = per / n, L = mix(.07, .24, s.y), R = mix(.035, .075, s.x);
  float q = (fract(t / sp) - .5) * sp, fork = smoothstep(.35, .75, fract(s.x * 3.7 + s.y * 2.3)) * .07;
  float stem = max(abs(q) - .016, max(-d - .03, d - L));
  float head = min(length(vec2(abs(q) - fork, d - L)) - R, stem);
  if (fract(s.x * 5.3 + s.y * 1.9) > .62) head = min(max(abs(q) - R * 1.5, abs(d - L) - .025), stem);
  float w = max(.016, px);
  over(o, ink, smoothstep(w + px, w - px, head)); over(o, c, smoothstep(px, -px, head));
}
void main(){
  px = 1. / (uS * vSz); A = pal(vF, 0); B = pal(vF, 1); C = pal(vF, 2); I = pal(vF, 3);
  vec2 p = vP; o = vec4(I, 0.); float w = max(.035, px * 1.1);
  int k = int(vK + .5);
  if (k == 0) { // red cell: a dished disc, sometimes edge-on
    float tilt = vA.x; vec2 q = vec2(p.x, p.y / mix(1., .42, tilt)); float r = length(q);
    float d = (r - 1. + .025 * sin(atan(q.y, q.x) * 5. + vR * 30.)) * mix(1., .5, tilt);
    if (d > px) { o = vec4(0.); return; }
    vec3 c = mix(A, B, .35 + .5 * vR); c = packed(p, .115, c, A, mix(B, C, .35), mix(A, I, .7));
    float dish = smoothstep(.62 + .06, .62 - .06, r);
    c = mix(c, c * .84, dish * (1. - tilt * .5)); c = mix(c, C, smoothstep(.06 + px, 0., abs(r - .80)) * .35);
    c = mix(c, I, smoothstep(.028 + px, 0., abs(r - .62)) * .45);
    c = mix(c, I, smoothstep(-w - px, -w + px, d));
    over(o, c, smoothstep(px, -px, d));
  } else if (k <= 3) { // friends
    float h, r, d;
    if (k == 1) { h = .62; r = .36; d = capsule(p, h, r); }
    else if (k == 2) { h = 0.; r = .5; d = min(length(p - vec2(-.42, 0.)) - .5, length(p - vec2(.42, 0.)) - .5); }
    else { h = .66; r = .24; d = bent(p, h, r, .34); }
    float fringe = (fract(around(p, h, r) / .13) - .5) * .13;
    if (k == 1) over(o, mix(I, A, .3), smoothstep(px, -px, max(abs(fringe) - .012, d - .13)) * .8);
    float rim = smoothstep(px, -px, d);
    vec3 c = mix(A, B, .4 + .5 * vR); over(o, I, rim); over(o, C, smoothstep(px, -px, d + w));
    over(o, mix(I, A, .3), smoothstep(px, -px, d + w + .06)); 
    if (d + w + .085 < px) {
    vec3 in1 = packed(p, .135, c, A, mix(B, C, .5), mix(A, I, .65));
    float nuc = k == 2 ? min(length(p - vec2(-.42, 0.)) - .2, length(p - vec2(.42, 0.)) - .2) : k == 1 ? capsule(p, h * .6, .12) : bent(p, h * .6, .07, .34);
    in1 = mix(in1, mix(C, vec3(.96, .9, .72), .35), smoothstep(.04, -.04, nuc + .05 * sin(p.x * 14. + vR * 9.)) * .8);
    over(o, in1, smoothstep(px, -px, d + w + .085)); }
    if (k == 2) over(o, I, smoothstep(w + px, w - px, abs(p.x)) * rim * step(abs(p.y), .28));
  } else if (k == 4) { // swarmer: a plum rod, flagella streaming behind
    float h = .62, r = .34, d = capsule(p, h, r), live = vA.y > .5 ? 0. : 1.; bool mask = vA.y > 1.5; if (mask) I = pal(19., 3); // a borrowed coat; only the keys are its own
    for (int i = 0; i < 3; i++) { float x = -p.x - h * .9, fi = float(i), am = .16 * smoothstep(0., .5, x), ph = x * (7. + fi) - uT * (7. + fi * 1.3) + fi * 2.1 + vR * 6., y = (fi - 1.) * .13 * (1. + x * .5) + am * sin(ph), dy = am * (7. + fi) * cos(ph);
      float dd = abs(p.y - y) / sqrt(1. + dy * dy); over(o, I, smoothstep(max(.028, px) + px * .5, max(.028, px) - px * .5, dd) * step(0., x) * step(x, 1.45 + .2 * fi) * live); }
    float per = 6.2832 * r + 4. * h;
    keys(o, around(p, h, r), d, vA.zw, mask ? pal(19., 1) : C, I, per);
    over(o, I, smoothstep(px, -px, d)); over(o, C, smoothstep(px, -px, d + w)); over(o, I, smoothstep(px, -px, d + w + .05));
    if (d + w + .08 < px) {
    vec3 c = mix(A, B, .4 + .4 * vR); c = packed(p, .13, c, A, mix(B, C, .4), mix(A, I, .7));
    float nuc = capsule(p + vec2(0., .05 * sin(p.x * 9. + vR * 9.)), h * .6, .09); c = mix(c, mask ? pal(19., 1) : mix(C, vec3(.95, .82, .7), .35), smoothstep(.04, -.03, nuc) * .75);
    over(o, c, smoothstep(px, -px, d + w + .08)); }
  } else if (k == 5) { // waxcoat: small dense body in a thick pale coat
    float h = .3, r = .56, d = capsule(p, h, r) + .02 * sin(atan(p.y, p.x) * 7. + vR * 20.), per = 6.2832 * r + 4. * h; vec3 wa = pal(22., 1), wc = pal(22., 2), wi = pal(22., 3), kc = B; if (vA.y > 1.5) { wa = A; wc = C; wi = I = pal(20., 3); kc = pal(20., 1); }
    keys(o, around(p, h, r), d, vA.zw, kc, I, per);
    over(o, wi, smoothstep(px, -px, d)); vec3 cw = mix(wa, wc, .5 + .5 * sin(d * 60.)); cw = mix(wa, cw, smoothstep(2., 6., .1 / px));
    over(o, cw, smoothstep(px, -px, d + w)); float e = d + .21; over(o, I, smoothstep(px, -px, e));
    over(o, C, smoothstep(px, -px, e + w * .8)); vec3 c = packed(p, .125, mix(A, B, .4), A, B, I); over(o, c, smoothstep(px, -px, e + w * .8 + .05));
  } else if (k == 6) { // hijacker: a faceted shell with a prong on every corner
    float a = atan(p.y, p.x) + vR * 6.; vec2 q = length(p) * vec2(cos(a), sin(a)); vec2 z = abs(q); float d = max(z.x * .866 + z.y * .5, z.y) - .74;
    float per = 6.2832 * .74; keys(o, a * .74, length(q) - .78, vA.zw, C, I, per);
    over(o, I, smoothstep(px, -px, d)); vec3 c = mix(A, B, .5);
    float s = mod(a + .5236, 1.0472) - .5236, sec = floor((a + .5236) / 1.0472); float rr = length(p);
    c = mix(B, A, .75 * h1(sec + 2.)); float tri = max(rr * cos(s) - .44, 0.); if (rr * cos(mod(a, 1.0472) - .5236) < .36) c = mix(B, C, .55);
    float l1 = abs(rr * sin(s)), l2 = abs(rr * cos(mod(a, 1.0472) - .5236) - .36);
    c = mix(c, I, max(smoothstep(.02 + px, 0., l1) * step(.36, rr), smoothstep(.02 + px, 0., l2)) * .75);
    over(o, c, smoothstep(px, -px, d + w));
  } else if (k == 7) { // sleeper: curled in a pale vacuole
    float r = length(p), d = r - .9; over(o, I, smoothstep(px, -px, d) * .8); over(o, mix(C, vec3(.95, .9, .82), .6), smoothstep(px, -px, d + w * .8));
    float an = atan(p.y, p.x) + vR * 6., cur = abs(r - .45) - .17; cur = max(cur, abs(mod(an + 3.14, 6.2832) - 3.14) - 2.3 + 0.); over(o, I, smoothstep(px, -px, cur - .03)); over(o, mix(A, B, .5 + .3 * sin(an * 9.)), smoothstep(px, -px, cur + .03));
  } else if (k == 8) { // phage
    vec2 q = p - vec2(.55, 0.), z = abs(q.yx); float d = max(z.x * .866 + z.y * .5, z.y) - .5; float tail = max(abs(p.y) - .1, max(-p.x - .75, p.x - .15));
    float leg = 9.; for (int i = -1; i <= 1; i += 2) for (int j = 0; j < 2; j++) { float s2 = float(i), jj = float(j); vec2 a1 = vec2(-.7, 0.), b1 = vec2(-.35 - .2 * jj, s2 * (.55 + .2 * jj)), c1 = vec2(-1.15, s2 * (.5 + .45 * jj)); vec2 pa = p - a1, ba = b1 - a1; leg = min(leg, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); pa = p - b1; ba = c1 - b1; leg = min(leg, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); }
    over(o, I, smoothstep(w + px, w - px, leg)); over(o, I, smoothstep(px, -px, tail)); over(o, mix(B, C, step(.5, fract(p.x * 7.))), smoothstep(px, -px, tail + w));
    over(o, I, smoothstep(px, -px, d)); over(o, mix(B, C, step(0., q.y) * .6), smoothstep(px, -px, d + w));
  } else if (k == 10) { // the bubble a meal is digested in
    float r = length(p), d = r - .92 + .03 * sin(atan(p.y, p.x) * 3. + uT + vR * 9.); over(o, I, smoothstep(px, -px, d) * .85); over(o, mix(C, vec3(.96, .92, .84), .55), smoothstep(px, -px, d + w * .8));
    over(o, vec3(.98, .96, .9), smoothstep(px, -px, abs(r - .68) - .03) * step(.3, sin(atan(p.y, p.x) - 1.8)) * .8);
  } else if (k == 11) { // one length of a thread, walled off from the next
    float h = .8, r = .36, d = capsule(p, h, r) + .02 * sin(p.x * 6. + vR * 20.); vec3 wa = pal(22., 1), wi = pal(22., 3);
    keys(o, around(p, h, r), d, vA.zw, B, I, 6.2832 * r + 4. * h);
    over(o, wi, smoothstep(px, -px, d)); over(o, wa, smoothstep(px, -px, d + w)); over(o, I, smoothstep(px, -px, d + .1));
    over(o, packed(p, .13, mix(A, B, .5), A, mix(B, C, .4), I), smoothstep(px, -px, d + .13)); over(o, wi, smoothstep(px, -px, abs(p.x - .72) - .02) * smoothstep(px, -px, d + .1));
  } else { // platelet
    float an = atan(p.y, p.x), d = length(p) - .72 - .12 * sin(an * 3. + vR * 9.) - .07 * sin(an * 5. + vR * 20.); over(o, I, smoothstep(px, -px, d)); over(o, packed(p, .3, B, A, C, I), smoothstep(px, -px, d + w * 1.3));
  }
  if (k >= 4 && k <= 6) o.rgb = mix(o.rgb, o.rgb * .75 + pal(23., 2) * .32, vA.x * .5); // coated ones pale toward teal
  o.rgb = flush(o.rgb, vFa, k == 0 ? .3 : .6);
  o.rgb *= o.a;
}`;

export const copyFS = `out vec4 o; uniform sampler2D uTissue; void main(){ o = texelFetch(uTissue, ivec2(gl_FragCoord.xy), 0); }`;
export const postVS = `out vec2 vU; void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vU = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
export const postFS = `in vec2 vU; out vec4 o; uniform sampler2D uScene, uNoise; uniform vec2 uR, uC; uniform float uS, uD, uEdge, uRest;
void main(){
  vec2 w = uC + vec2(vU.x - .5, .5 - vU.y) * uR / uS;
  float z = log2(uS / 36.), f = fract(z), k = exp2(floor(z)); // paper texture keeps its scale while zooming
  vec2 a = w * .11 * k, b = a * 2.;
  vec4 n = mix(texture(uNoise, a), texture(uNoise, b), f), m = mix(texture(uNoise, a * 3.1), texture(uNoise, b * 3.1), f);
  vec2 d = (vec2(m.r, m.g) - .5) * 2.1 * uD / uR; // a hand never draws a perfect line
  vec3 c = texture(uScene, vU + d).rgb;
  vec3 s = textureLod(uScene, vU + d, 3.2).rgb;
  float edge = clamp(dot(s - c, vec3(.33)), -.2, .2);
  c -= edge * .30; // pigment gathers where one colour meets another
  float lum = dot(c, vec3(.3, .55, .15));
  c *= 1. + (n.a - .5) * mix(.20, .07, lum) + (n.b - .5) * .09; // granulation and uneven wash
  vec3 paper = vec3(.953, .918, .848) * (1. + (m.a - .5) * .05);
  c = mix(c, paper, smoothstep(.66, .95, m.a * .6 + n.a * .4) * .16);
  c = mix(c, c * vec3(.80, .84, .95), uRest * .5);
  vec2 e = min(vU, 1. - vU) * uR / uD; float ed = min(e.x, e.y);
  if (ed > uEdge + 16.) { o = vec4(c, 1.); return; } // the torn edge is far
  ed += (textureLod(uNoise, vU * uR / uD * .0021, 0.).b - .5) * 11. + (textureLod(uNoise, vU * uR / uD * vec2(.0019, .0023), 0.).r - .5) * 6. + (n.a - .5) * 1.6;
  float inked = smoothstep(uEdge - 1.2, uEdge + 1.2, ed);
  c = mix(c, c * .86, smoothstep(6., 0., ed - uEdge)); 
  o = vec4(mix(paper, c, inked), 1.);
}`;
