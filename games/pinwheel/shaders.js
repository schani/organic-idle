import { NR, ROUT } from './sim.js';
import { SJ, SI } from './bodies.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float TAU = 6.28318530718, ROUT = ${ROUT.toFixed(2)}, R0 = 3.5, PR = ${(ROUT * 1.08).toFixed(3)};
const int NR = ${NR};
uniform vec2 uSpin;
float om(float c) { return uSpin.x / sqrt(c * c + uSpin.y * uSpin.y); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const QUAD = `${HEAD}
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// Tileable noise: smooth, ridged, cellular, and a second smooth field for warping.
const NOISE = `${HEAD}
in vec2 vUv; out vec4 o;
vec2 g2(vec2 i, float per, float s) { i = mod(i, per); float a = TAU * hash(i + s * 17.31 + 3.1); return vec2(cos(a), sin(a)); }
float perlin(vec2 p, float per, float s) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(dot(g2(i, per, s), f), dot(g2(i + vec2(1, 0), per, s), f - vec2(1, 0)), u.x),
             mix(dot(g2(i + vec2(0, 1), per, s), f - vec2(0, 1)), dot(g2(i + vec2(1, 1), per, s), f - vec2(1, 1)), u.x), u.y);
}
float cells(vec2 p, float per, float s) {
  vec2 i = floor(p), f = p - i; float d = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(x, y), q = mod(i + c, per); vec2 h = vec2(hash(q + s * 7.7), hash(q + s * 3.3 + 51.7));
    d = min(d, length(c + h - f)); }
  return d;
}
float fbm(vec2 p, float s) { float a = .5, v = 0., per = 4.; for (int k = 0; k < 7; k++) { v += a * perlin(p * per, per, s + float(k)); a *= .54; per *= 2.; } return v; }
float ridge(vec2 p, float s) {
  float a = .5, v = 0., per = 4., w = 1.;
  for (int k = 0; k < 7; k++) { float n = 1. - abs(perlin(p * per, per, s + float(k)) * 1.9); n *= n; v += a * n * w; w = clamp(n * 1.6, 0., 1.); a *= .55; per *= 2.; }
  return v;
}
void main() {
  vec2 w = vec2(fbm(vUv, 31.), fbm(vUv, 47.)) * .06;
  float c = 0., a = .6, per = 6.; for (int k = 0; k < 4; k++) { c += a * cells((vUv + w) * per, per, float(k)); a *= .45; per *= 2.; }
  o = vec4(fbm(vUv + w, 1.) * 1.1 + .5, clamp(ridge(vUv + w, 11.) * .86, 0., 1.), c * .8, fbm(vUv, 23.) * 1.1 + .5);
}`;

// Cells in their own rotating rings -> a smooth map in fixed angle and radius.
const UNWRAP = `${HEAD}
in vec2 vUv; out vec4 o;
uniform sampler2D uA, uB, uRing; uniform float uMix;
vec4 ringAt(int k, float a) {
  float rim = k < NR ? 1. : 0.; k = clamp(k, 0, NR - 1);
  vec4 g = texelFetch(uRing, ivec2(k, 0), 0);
  float n = g.y, u = fract(a - g.x) * n, i = floor(u), f = u - i - .5;
  vec3 w = vec3(.5 * (.5 - f) * (.5 - f), .75 - f * f, .5 * (.5 + f) * (.5 + f));
  vec4 s = vec4(0.);
  for (int q = 0; q < 3; q++) { ivec2 c = ivec2(int(mod(i + float(q - 1), n)), k); s += w[q] * mix(texelFetch(uA, c, 0), texelFetch(uB, c, 0), uMix); }
  return vec4(s.x, s.yzw * rim);
}
void main() {
  float q = vUv.y * PR - R0, k = floor(q + .5), f = q - k;
  vec3 w = vec3(.5 * (.5 - f) * (.5 - f), .75 - f * f, .5 * (.5 + f) * (.5 + f));
  o = ringAt(int(k) - 1, vUv.x) * w.x + ringAt(int(k), vUv.x) * w.y + ringAt(int(k) + 1, vUv.x) * w.z;
}`;

// Face-on plate of the thin disc: light (rgb) and dust column (a) over the visible window.
const FLOW = `
uniform sampler2D uNoise; uniform float uNow; uniform float uTexel;
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec4 tap(vec2 q, float f, vec2 off) { return textureLod(uNoise, q * f + off, max(0., log2(uTexel * f * 1024.) + .35)); }
`;
const MAP = `${HEAD}${FLOW}
const vec3 RED_ = vec3(.55, .95, 1.5);
in vec2 vUv; out vec4 o;
uniform sampler2D uPolar; uniform vec4 uWin; uniform vec4 uBand, uLook; uniform float uDust, uFine;
vec4 polar(vec2 p, float lod) { return textureLod(uPolar, vec2(atan(p.y, p.x) / TAU, length(p) * ROUT / PR), lod); }
// Noise carried round by the galaxy. Two copies fade in and out so shear never winds them up;
// small eddies are renewed sooner than large ones.
vec4 carried(vec2 p, float f, float T, float salt) {
  float ph = uNow / T, x = fract(ph), y = fract(ph + .5), w = 1. - abs(2. * x - 1.), v = 1. - w, W = om(length(p) * ROUT);
  float i = floor(ph) + salt, j = floor(ph + .5) + salt + .37;
  vec4 n = w * tap(rot(p, -W * x * T), f, fract(i * vec2(.7548, .5698))) + v * tap(rot(p, -W * y * T), f, fract(j * vec2(.5698, .7548)));
  return (n - .5) / sqrt(w * w + v * v) + .5;
}
void main() {
  vec2 p = mix(uWin.xy, uWin.zw, vUv);
  float r = length(p);
  if (r > 1.13) { o = vec4(0.); return; }
  vec4 n1 = carried(p, 1.1, 50., 0.);
  vec2 w1 = vec2(n1.x, n1.w) - .5;
  vec4 n2 = carried(p + w1 * .055, 4.3, 32., 3.1);
  vec2 w2 = vec2(n2.x, n2.w) - .5;
  vec4 n3 = carried(p + w1 * .055 + w2 * .022, 17., 20., 5.7);
  vec2 w3 = vec2(n3.x, n3.w) - .5;
  vec4 n4 = uTexel < 9e-4 ? carried(p + w1 * .055 + w2 * .022 + w3 * .006, 71., 14., 8.3) : vec4(.5, .30, .5, .5);
  vec4 n5 = uTexel < 2.4e-4 ? carried(p + w1 * .055 + w2 * .022 + w3 * .006 + (vec2(n4.x, n4.w) - .5) * .0016, 290., 11., 2.7) : vec4(.5, .30, .5, .5);
  vec2 wob = w1 * .05 + w2 * .028 + w3 * .010;
  vec4 s = polar(p + wob, 0.), wide = polar(p + wob * .6, 2.);
  vec2 dir = p / max(r, 1e-3);
  float lane = polar(p + wob * 1.3 + dir * .028, 0.).g + .6 * polar(p + wob + dir * .055, 0.).b;
  float edge = smoothstep(1.06, .72, r), hole = smoothstep(.035, .14, r);

  float ridge = clamp(n2.y * 1.25 - .12, 0., 1.4), fine = clamp(n3.y * 1.25 - .1, 0., 1.4), big = clamp(n1.y * 1.3 - .1, 0., 1.4);
  // Dust: shocked gas just inside the young arms, combed into filaments, with feathers across the arms.
  float fil = .10 + 2.3 * pow(ridge, 2.6) * (.3 + big) + 1.1 * pow(fine, 2.4) * (.2 + ridge);
  fil *= (.55 + 1.5 * n4.y) * (.55 + 1.5 * n5.y);
  float shock = lane * lane / (.12 + lane * lane);
  float dust = s.r * (.10 + 2.2 * shock) * fil * mix(.45, 1., hole);
  dust += (.9 * min(s.b, 1.5) + .35 * s.r) * pow(ridge * (.45 + big), 3.) * (.3 + fine);
  float cloud = smoothstep(.8, 2.4, s.r + (n2.x - .5) * 1.6 + (n3.x - .5) * 1.1) * smoothstep(1.6, .2, s.g + s.b); // gas that has not caught yet is a dark cloud
  dust += cloud * (.35 + 2.6 * ridge * ridge + 1.6 * fine * fine) * (.6 + 1.2 * n4.y);
  dust *= edge * uLook.y;

  // Unresolved starlight: smooth and wide, with associations of young stars standing out of it.
  float star = .30 + 1.1 * n2.x * n2.x + .9 * n3.x * n3.x * (.4 + 1.3 * n4.x);
  float clump = pow(clamp(1.18 - n2.z, 0., 1.3), 2.6) * (.25 + 1.5 * n3.x) * (.5 + n4.x);
  float fresh = clamp(s.g / (s.b + .05), 0., 1.), haze = .62 * wide.b + .38 * s.b;
  vec3 blue = mix(vec3(1., .86, .72), vec3(.42, .65, 1.), smoothstep(-.25, .75, fresh)) * haze * star * .40 * (1. - .62 * uFine) * mix(1., .35 + 1.3 * n4.x * (.6 + .8 * n5.x), uFine);
  vec3 ob = vec3(.60, .80, 1.) * (s.g * 1.35 + s.b * .40) * clump;
  vec3 gas = vec3(1., .12, .22) * s.a * (.10 + 1.3 * ridge * ridge * fine) * .30;
  float skin = smoothstep(.15, .75, dust) * smoothstep(2.6, .9, dust) * clamp(wide.a * 2.2, 0., 1.6) * (.25 + 1.5 * n4.y) * (.4 + 1.4 * n5.y); // young stars light the skin of the dust
  gas += vec3(1., .16, .24) * skin * (.10 + .55 * uFine);
  vec3 light = (blue + ob * (1. - .3 * uFine) + gas) * edge * exp(-RED_ * dust * uDust * .55);

  if (uBand.y + uBand.z + uBand.w > .001) {
    vec3 warm = vec3(1., .42, .13) * dust * (1.1 + 2.4 * shock) * .55 + vec3(1., .75, .5) * s.a * clump * .6 + vec3(.25, .4, .6) * s.b * .12;
    float col = s.r * (.65 + .5 * n2.x) * edge, iso = col * 3.2, l = abs(fract(iso) - .5) / max(fwidth(iso), 1e-4);
    vec3 cold = mix(vec3(.03, .10, .22), vec3(.45, .9, 1.), clamp(col * .55, 0., 1.)) * col * .55 + vec3(.5, .8, .9) * .22 * smoothstep(1.3, .3, l) * step(.35, col);
    vec3 hot = vec3(.55, .35, 1.) * s.a * (.4 + ridge) * .7 * edge;
    light = light * uBand.x + warm * uBand.y + cold * uBand.z + hot * uBand.w;
    dust *= uBand.x + .12 * uBand.y;
  }
  o = vec4(max(light, 0.), max(dust, 0.) * uDust);
}`;

const DISCPOS = `
uniform sampler2D uRing; uniform float uNow;
float since(float birth) { return mod(uNow - birth + 65520., 65520.); }
vec2 onDisc(float k, float a0, vec2 off, float age) {
  vec4 g = texelFetch(uRing, ivec2(int(k), 0), 0);
  float rc = R0 + k, r = max(.4, rc + off.x), a = TAU * (a0 + g.x) + off.y / rc + (om(r) - om(rc)) * age;
  return vec2(cos(a), sin(a)) * r / ROUT;
}`;

// Ionised gas around a newborn cluster, painted into the plate.
const HII_V = `${HEAD}${DISCPOS}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform vec4 uWin; out vec2 vQ; out vec4 vS;
void main() {
  float age = since(aB.x), life = aB.w, x = age / life;
  if (age > 60000. || x > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 c = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1);
  vec2 p = onDisc(aA.x, aA.y, aA.zw, age);
  float rad = aB.y * (.35 + 1.1 * sqrt(x)) / ROUT;
  vQ = c * 1.5; vS = vec4(x, aB.z, aB.y, smoothstep(0., .1, x) * pow(1. - x, 1.3));
  p += c * 1.5 * rad;
  gl_Position = vec4((p - uWin.xy) / (uWin.zw - uWin.xy) * 2. - 1., 0., 1.);
}`;
const HII_F = `${HEAD}
in vec2 vQ; in vec4 vS; out vec4 o; uniform sampler2D uNoise; uniform vec4 uBand;
void main() {
  float s = vS.y, x = vS.x; vec2 h = fract(vec2(s * 13.7, s * 71.3));
  vec4 a = texture(uNoise, vQ * .13 + h), b = texture(uNoise, vQ * .42 + h.yx), f = texture(uNoise, vQ * 1.3 + h);
  float d = length(vQ + (vec2(a.x, a.w) - .5) * 1.7 + (vec2(b.x, b.w) - .5) * .8 + (vec2(f.x, f.w) - .5) * .25);
  float R = .18 + .55 * x, shell = exp(-pow((d - R) / (.10 + .12 * a.x), 2.)), core = exp(-d * d * 16.), body = exp(-d * d * 3.2);
  float fil = .04 + 2.4 * pow(b.y, 2.6) + 1.2 * pow(f.y, 2.4) * (.3 + b.y);
  float cut = smoothstep(1.5, .95, length(vQ));
  float e = (body * .55 * fil + shell * fil * (.35 + x) + core * (1. - x) * 1.6) * vS.w * cut;
  vec3 col = mix(vec3(1., .07, .16), vec3(1., .27, .40), clamp(core * 2. + shell * .35, 0., 1.));
  col = mix(col, vec3(.75, .96, 1.), clamp(core * 1.8 - .4, 0., .7) * (1. - x));
  e *= 2.1;
  vec3 vis = col * e;
  o = vec4(vis * uBand.x + vec3(1., .7, .45) * e * .5 * uBand.y + vec3(.6, .5, 1.) * e * .8 * uBand.w, 0.);
}`;

const CAM = `
uniform vec3 uEye, uRight, uUp, uFwd; uniform vec2 uTan;
vec3 rayDir(vec2 ndc) { return normalize(uFwd + uRight * ndc.x * uTan.x + uUp * ndc.y * uTan.y); }
vec4 toClip(vec3 p) { vec3 d = p - uEye; float z = dot(d, uFwd); return vec4(dot(d, uRight) / uTan.x, dot(d, uUp) / uTan.y, 0., z); }
`;
const PLATE = `
uniform sampler2D uMap; uniform vec4 uWin; uniform float uMapPx;
uniform float uThin; // layers flatten when seen from above, so their detail is not smeared along the line of sight
uniform float uLag; // seconds since the plate was drawn
#define HD (.010 * uThin)
#define HY (.0085 * uThin)
const vec3 RED = vec3(.55, .95, 1.5);
vec4 plate(vec2 p, float lod) { vec2 u = (p - uWin.xy) / (uWin.zw - uWin.xy); vec2 i = step(vec2(0.), u) * step(u, vec2(1.)); return textureLod(uMap, u, lod) * i.x * i.y; }
vec2 drift(vec2 p) { float a = om(length(p) * ROUT) * uLag; return a * vec2(p.y, -p.x) - .5 * a * a * p; } // from a place to where it was then
`;

// March through old stars, bulge, thin disc and dust, front to back.
const VOLUME = `${HEAD}${CAM}${PLATE}
in vec2 vUv; out vec4 o;
uniform sampler2D uNoise, uRing; uniform vec4 uBar, uBand, uLook; uniform float uFrame, uSteps, uFine;
vec2 box(float o_, float d, float h) { float a = (-h - o_) / d, b = (h - o_) / d; return vec2(min(a, b), max(a, b)); }
void main() {
  vec3 d = rayDir(vUv * 2. - 1.), e = uEye;
  if (abs(d.z) < 1e-4) d.z = 1e-4;
  vec3 col = vec3(0.), T = vec3(1.);
  const float ZM = .3, RM = 1.16;
  float dither = hash(gl_FragCoord.xy + vec2(uFrame * 7.13, uFrame * 3.71));

  float A = dot(d.xy, d.xy), B = dot(e.xy, d.xy), C = dot(e.xy, e.xy) - RM * RM, disc = B * B - A * C;
  vec2 sl = box(e.z, d.z, ZM);
  float ta = max(sl.x, 0.), tb = sl.y;
  if (A > 1e-7) { if (disc < 0.) tb = -1.; else { float q = sqrt(disc); ta = max(ta, (-B - q) / A); tb = min(tb, (-B + q) / A); } }
  if (tb > ta) {
    float t0 = -e.z / d.z, s = .55 * HD / abs(d.z);
    s = min(s, 40.);
    float va = asinh((ta - t0) / s), vb = asinh((tb - t0) / s);
    float cz = abs(d.z), N = mix(uSteps * 2.6, uSteps, smoothstep(.03, .35, cz)), dv = (vb - va) / N;
    float k2 = smoothstep(.3, .05, cz), deep = 8. * HD * (1. + 1.2 * k2); // no dust or young stars above this
    vec3 barX = vec3(cos(uBar.y), sin(uBar.y), 0.);
    for (float k = 0.; k < N; k++) {
      float v = va + dv * (k + dither), t = t0 + s * sinh(v), dt = s * cosh(v) * dv;
      vec3 p = e + d * t; float R = length(p.xy), az = abs(p.z);
      float span = dt * sqrt(A);
      vec4 m = vec4(0.); float jy = 0., jd = 0., dust = 0.;
      if (az < deep) {
        m = plate(p.xy, clamp(log2(span * .5 * uMapPx), 0., 5.)); jy = exp(-az / HY) / (2. * HY); dust = m.a;
        if (cz < .3) { // seen from the side the dust layer is ragged, and reaches past the last stars
          float side = dot(p.xy, uRight.xy);
          vec4 n = textureLod(uNoise, p.xy * .9 + .3, 2.), n2 = textureLod(uNoise, vec2(side * 1.7 + R * .15, p.z * 3.2 + R * .4), 0.), n3 = textureLod(uNoise, vec2(side * 6. + R * .5, p.z * 5.), 0.);
          float zd = abs(p.z + (n.x - .5) * .012 * k2), h = HD * mix(1., .35 + 1.7 * n2.y + 1.5 * n3.y * n3.y, k2);
          dust = mix(dust, dust * 2.2 + .22 * smoothstep(1.13, .98, R), k2) * mix(1., .25 + 1.5 * n3.x, k2);
          jd = exp(-zd / h) / (2. * HD); jy *= mix(1., .45, k2);
        } else jd = exp(-az / HD) / (2. * HD);
      }
      float oldR = texelFetch(uRing, ivec2(int(clamp(R * ROUT - R0, 0., float(NR - 1))), 0), 0).z;
      float fade = smoothstep(1.12, .8, R) * smoothstep(ZM, ZM * .5, az);
      float hz = .034 + .02 * R;
      float od = oldR * mix(uLook.x, 1., .5) * fade * (.15 * exp(-R * .9) + .70 * exp(-R * 4.)), h2 = .0095 * uThin; vec3 tone = mix(vec3(1., .80, .56), vec3(.80, .86, 1.), smoothstep(.12, .75, R) * .8);
      vec3 old = od * (1. - .55 * uFine) * (tone * .68 * exp(-az / h2) / (2. * h2) + tone * vec3(1., .93, .84) * .32 * exp(-az / hz) / (2. * hz));
      float q2 = R * R + p.z * p.z * 1.9 + .00012;
      vec3 bulge = mix(vec3(1., .90, .74), vec3(1., .78, .52), smoothstep(.0, .012, q2)) * .0060 * uLook.x / (pow(q2, 1.33)) * smoothstep(.55, .03, sqrt(q2)) * smoothstep(ZM, ZM * .5, az);
      float lane = 0.;
      if (uBar.x > .01) {
        float bx = dot(p, barX), by = dot(p, vec3(-barX.y, barX.x, 0.));
        float bq = bx * bx / .085 + by * by / .0052 + p.z * p.z / .0030;
        bulge += vec3(1., .77, .5) * 15. * uBar.x * exp(-pow(bq, .9) * 1.5);
        float ax = abs(bx), ln = (by * sign(bx) - .012 - .05 * smoothstep(.0, .34, ax) * smoothstep(.40, .12, ax)) / .010; // shocked dust on the leading edges
        lane = uBar.x * uBar.x * (uBand.x + .15 * uBand.y) * exp(-ln * ln) * smoothstep(.02, .07, ax) * smoothstep(.36, .24, ax) * (.2 + 1.8 * textureLod(uNoise, vec2(bx, by) * 2.6, 1.).y);
      }
      vec3 k3 = mix(RED, vec3(.95, 1.15, 1.4), smoothstep(.3, .05, cz)) * (dust + lane) * jd * 1.45;
      vec3 j = m.rgb * jy + (old + bulge) * (uBand.x + .22 * uBand.y + .03 * uBand.z);
      vec3 dT = exp(-k3 * dt);
      col += T * j * dt * (1. + dT) * .5;
      T *= dT;
    }
  }

  col *= 1. + .9 * smoothstep(.3, .05, abs(d.z)); // edge-on plates are exposed for longer
  o = vec4(min(col, vec3(400.)), dot(T, vec3(.333)));
}`;

// Quasar wind: a hot bicone lined with torn filaments. X-ray band also sees the halo itself.
const WIND = `${HEAD}${CAM}
in vec2 vUv; out vec4 o; uniform sampler2D uNoise; uniform vec4 uBand, uCore; uniform float uFrame; uniform vec3 uHalo;
void main() {
  vec3 d = rayDir(vUv * 2. - 1.), e = uEye; o = vec4(0.);
  float dither = fract(52.9829 * fract(dot(gl_FragCoord.xy + 5.588 * mod(uFrame, 64.), vec2(.0671106, .0058372)))); // evens out over 3 x 3 pixels
  vec3 oc = e; float b = dot(oc, d), c = dot(oc, oc) - 1.2, q = b * b - c;
  if (q > 0.) {
    float t0 = -b - sqrt(q), t1 = -b + sqrt(q), n = 44., dt = (t1 - t0) / n; vec3 acc = vec3(0.);
    for (float k = 0.; k < n; k++) {
      vec3 p = e + d * (t0 + dt * (k + dither)); float az = abs(p.z), R = length(p.xy), len = length(p);
      float half_ = .05 + az * .55, wall = exp(-pow((R - half_) / (.045 + az * .17), 2.)), fill = exp(-pow(R / half_, 2.) * 1.5);
      float a = atan(p.y, p.x), reach = smoothstep(uCore.y, uCore.y * .55, len) * smoothstep(.0, .05, az);
      vec4 nz = textureLod(uNoise, vec2(a * .47746 + sign(p.z) * .3, len * 1.1 - uCore.z * .02), 1.5);
      float f = pow(nz.y, 3.2) * 5. * (.4 + textureLod(uNoise, vec2(a * 1.43239, len * 3.1 - uCore.z * .03), 1.).y);
      acc += uCore.x * reach * (vec3(1., .30, .30) * wall * f * .42 + vec3(.30, .55, 1.) * fill * .45 * (.25 + .5 * mix(.6, f, smoothstep(.1, .7, R / half_)))) * exp(-len * 3.4) * dt * 9.;
      float edge_ = max(0., 1. - len * len / 1.2);
      acc += uBand.w * mix(uHalo, vec3(1., .82, .95), exp(-len * 9.) * .7) * (.35 + 2.2 * nz.y * nz.y + .5 * f) * edge_ * edge_ / pow(1. + 60. * len * len, 1.25) * dt * 2.4;
    }
    o = vec4(acc, 0.);
  }
}`;

// Sky, disc and wind together. The disc was drawn a moment ago (uLag) by a camera that may have moved since (those with a 0):
// each point of its plane is looked up where it was then. o.a is what the dust lets through.
const DISC = `${HEAD}${CAM}
in vec2 vUv; out vec4 o; uniform sampler2D uTex, uWind, uGlow, uSky; uniform vec3 uEye0, uRight0, uUp0, uFwd0; uniform vec2 uTan0; uniform float uLag, uBlow;
vec2 seen(vec3 p) { vec3 d = p - uEye0; return vec2(dot(d, uRight0) / uTan0.x, dot(d, uUp0) / uTan0.y) / dot(d, uFwd0) * .5 + .5; }
void main() {
  vec3 d = rayDir(vUv * 2. - 1.); if (abs(d.z) < 1e-4) d.z = 1e-4;
  float mid = -dot(uEye, d), face = smoothstep(.05, .3, abs(d.z)), t = mix(mid, clamp(-uEye.z / d.z, mid - 1.3, mid + 1.3), face);
  vec3 p = uEye + d * max(t, .02); float R = length(p.xy);
  float a = om(R * ROUT) * uLag * face * smoothstep(1.3, 1.1, R);
  vec4 m = texture(uTex, seen(vec3(p.xy + a * vec2(p.y, -p.x) - .5 * a * a * p.xy, p.z)));
  vec3 col = m.rgb + texture(uGlow, vUv).rgb + texture(uSky, vUv).rgb * m.a;
  if (uBlow > 0.) {
    vec2 w = seen(p), s = .6 / vec2(textureSize(uWind, 0)); vec3 blow = vec3(0.);
    for (int k = 0; k < 4; k++) blow += texture(uWind, w + s * vec2((k & 1) * 2 - 1, (k & 2) - 1)).rgb * .25;
    col += blow * mix(pow(vec3(m.a), vec3(.55, .95, 1.5)), vec3(1.), .5);
  }
  o = vec4(col, m.a);
}`;

const EXTINCT = `
vec3 seenThrough(vec3 p) {
  vec3 d = normalize(uEye - p); float cz = max(abs(d.z), .02), side = smoothstep(.3, .05, cz), L = min(.55, 5. * HD / cz + abs(p.z) / cz), tau = 0.; vec2 was = p.xy + drift(p.xy);
  for (int k = 0; k < 6; k++) { float u = (float(k) + .5) / 6., t = L * u * u, dt = L * 2. * u / 6.; vec3 q = p + d * t; tau += (plate(was + d.xy * t, 1.).a * (1. + 1.6 * side) + .2 * side) * exp(-abs(q.z) / HD) / (2. * HD) * dt; }
  return exp(-RED * tau * 1.45);
}
vec3 blackbody(float T) {
  float x = T / 100.;
  vec3 c = x < 66. ? vec3(1., .390 * log(x) - .632, .543 * log(max(x - 10., .1)) - 1.196) : vec3(1.293 * pow(x - 60., -.1332), 1.130 * pow(x - 60., -.0755), 1.);
  c = clamp(c, 0., 1.); return c * c;
}`;

const STAR_F = `${HEAD}
in vec3 vC; in vec2 vP; out vec4 o;
void main() {
  vec2 q = (gl_PointCoord - .5) * vP.x; float r2 = dot(q, q);
  float core = exp(-r2 / (2. * vP.y * vP.y)) * smoothstep(vP.x * .5, vP.x * .36, sqrt(r2));
  float wing = .02 / (1. + r2 * r2 * .02) * smoothstep(vP.x * .5, vP.x * .2, sqrt(r2));
  o = vec4(vC * (core + wing), 0.);
}`;
// Cluster stars: born blue where the cell ignited, massive ones die first, all redden and fade.
const CLUSTER_V = `${HEAD}${DISCPOS}${CAM}${PLATE}${EXTINCT}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform float uPx, uGain; uniform vec4 uBand; out vec3 vC; out vec2 vP;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vP = vec2(1.);
  float age = since(aB.x), lum = aB.y, life = aB.z;
  if (age > 60000. || age > life) return;
  float x = age / life, spread = .3 + .011 * age;
  vec2 p = onDisc(aA.x, aA.y, aA.zw * spread, age);
  vec3 w = vec3(p, aB.w * (1. + age * .01) / ROUT);
  vec4 c = toClip(w); if (c.w < .02) return;
  if (abs(c.x) > c.w * 1.05 || abs(c.y) > c.w * 1.05) return;
  float hot = mix(7200., 26000., smoothstep(.02, .5, lum)), T = mix(hot, 4300., smoothstep(.74, .90, x));
  float glow = smoothstep(0., .05, x) * smoothstep(1., .80, x);
  vec3 col = blackbody(T) * lum * glow * uGain * seenThrough(w);
  col *= uBand.x + .35 * uBand.y + .15 * uBand.w;
  float f = max(col.r, max(col.g, col.b)); if (f < .002) return;
  float sig = .62 * uPx * (1. + .38 * smoothstep(.4, 6., f)), size = clamp(sig * (4.5 + 3. * log2(1. + f)), 3., 40.);
  vP = vec2(size, sig); vC = col; gl_PointSize = size; gl_Position = c;
}`;
// Old field, bulge and dwarf stars.
const FIELD_V = `${HEAD}${DISCPOS}${CAM}${PLATE}${EXTINCT}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform float uPx, uGain; uniform vec4 uBand, uLook; out vec3 vC; out vec2 vP;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vP = vec2(1.);
  vec3 w; float lum = aB.y;
  if (aB.w < .5) { w = vec3(onDisc(aA.x, aA.y, aA.zw, 0.), aB.x); lum *= .35 + texelFetch(uRing, ivec2(int(aA.x), 0), 0).z * .5; }
  else { w = aA.xyz; if (aB.w < 1.5) lum *= uLook.x; }
  vec4 c = toClip(w); if (c.w < .02 || abs(c.x) > c.w * 1.05 || abs(c.y) > c.w * 1.05) return;
  vec3 col = blackbody(aB.z) * lum * uGain * seenThrough(w) * (uBand.x + .4 * uBand.y);
  float f = max(col.r, max(col.g, col.b)); if (f < .002) return;
  float sig = .6 * uPx, size = clamp(sig * (4.5 + 2. * log2(1. + f)), 3., 24.);
  vP = vec2(size, sig); vC = col; gl_PointSize = size; gl_Position = c;
}`;
// Visiting galaxies: a clump of stars, the loosest trailing back along the path already travelled.
const DWARF_V = `${HEAD}${CAM}${PLATE}${EXTINCT}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform vec4 uTrail[24]; uniform float uSize, uPx, uGain, uTurn; uniform vec4 uBand; out vec3 vC; out vec2 vP;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vP = vec2(1.);
  float u = aB.w * uTrail[0].w; int i = int(u); vec3 base = mix(uTrail[min(i, 23)].xyz, uTrail[min(i + 1, 23)].xyz, fract(u));
  float cs = cos(uTurn), sn = sin(uTurn); vec3 l = vec3(cs * aA.x - sn * aA.y, sn * aA.x + cs * aA.y, aA.z);
  vec3 w = base + l * uSize * (1. + .35 * aB.w);
  vec4 c = toClip(w); if (c.w < .02 || abs(c.x) > c.w * 1.05 || abs(c.y) > c.w * 1.05) return;
  vec3 col = blackbody(aB.z) * aB.y * uGain * seenThrough(w) * (uBand.x + .4 * uBand.y);
  float f = max(col.r, max(col.g, col.b)); if (f < .002) return;
  float sig = .6 * uPx, size = clamp(sig * (4.5 + 2. * log2(1. + f)), 3., 24.);
  vP = vec2(size, sig); vC = col; gl_PointSize = size; gl_Position = c;
}`;

// Soft sprites in space: flashes, shells, dwarf haze, falling clouds, the core.
const SPRITE_V = `${HEAD}${CAM}${PLATE}${EXTINCT}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC;
uniform vec2 uView; out vec2 vQ; out vec4 vB; out vec4 vC;
void main() {
  vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1);
  vec4 c = toClip(aA.xyz); vQ = q; vB = aB; vC = aC;
  if (c.w < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (aB.w < 1.5) vB.rgb *= seenThrough(aA.xyz);
  vec2 s = aA.w > 0. ? aA.w / uTan : -aA.w * 2. / uView * c.w;
  if (aB.w > 3.5) { // drawn out from aA towards aC
    vec4 e = toClip(aC.xyz); if (e.w < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec2 asp = vec2(uTan.x / uTan.y, 1.), a = c.xy / c.w * asp, b = e.xy / e.w * asp, d = b - a, t = d / max(length(d), 1e-4), n = vec2(-t.y, t.x); float w = aA.w / uTan.y / c.w;
    vec2 p = mix(a - t * w * .5, b + t * w * .5, q.x * .5 + .5) + n * q.y * w; gl_Position = vec4(p / asp * c.w, 0., c.w); return;
  }
  gl_Position = c + vec4(q * s, 0., 0.);
}`;
const SPRITE_F = `${HEAD}
in vec2 vQ; in vec4 vB; in vec4 vC; out vec4 o; uniform sampler2D uNoise;
void main() {
  float r = length(vQ), kind = vB.w; vec3 c = vB.rgb;
  if (kind > 3.5) { // a thread of gas, thinning towards its tail
    float x = vQ.x * .5 + .5; vec2 h = vec2(vC.w, vC.w * 7.3); vec4 a = texture(uNoise, vec2(x * .35, vQ.y * .10) + h), b = texture(uNoise, vec2(x * 1.3, vQ.y * .3) + h.yx);
    float y = vQ.y + (a.x - .5) * 1.5 + (b.x - .5) * .5, w = .22 + .6 * x;
    float f = exp(-y * y / (w * w * .5)) * (.12 + 2. * pow(b.y, 2.2)) * smoothstep(0., .12, x) * pow(1. - x, .8) * smoothstep(1., .75, abs(vQ.y));
    o = vec4(c * f, 0.); return;
  }
  if (r > 1. && kind != 1.) discard;
  if (kind < .5) { o = vec4(c * exp(-r * r * 5.) * smoothstep(1., .6, r), 0.); return; } // glow
  if (kind < 1.5) { // flash with diffraction spikes
    vec2 q = abs(mat2(.9848, .1736, -.1736, .9848) * vQ); float g = .5 / (1. + r * r * 900.) + exp(-r * r * 60.) * .25;
    float sp = exp(-q.y * 95.) * exp(-q.x * 4.5) + exp(-q.x * 95.) * exp(-q.y * 4.5);
    o = vec4(c * (g + sp * .35) * smoothstep(1., .35, r), 0.); return;
  }
  vec2 h = vC.xy;
  vec4 a = texture(uNoise, vQ * .16 + h), b = texture(uNoise, vQ * .5 + h.yx);
  if (kind < 2.5) { // remnant shell: oxygen inside, hydrogen outside
    float worn = vC.z, an = vC.w * 6.283, tone = fract(vC.w * 5.3); // old ones are torn and lopsided, each in its own way
    vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * vQ; q.y *= 1. + .7 * worn * fract(vC.w * 7.1);
    float d = length(q) + (a.x - .5) * (.42 + 1.0 * worn) + (b.x - .5) * (.16 + .5 * worn), f = (pow(b.y, 2.2) * 2.6 + pow(a.y, 2.) * .8) * mix(1., .25 + 2.2 * smoothstep(.4, .7, a.y), worn);
    float outer = exp(-pow((d - .72) / .05, 2.)) * (1. - .6 * worn * tone), inner = exp(-pow((d - .58) / (.11 + .1 * worn), 2.)) * (1. - .7 * worn * (1. - tone)), fill = smoothstep(.75, .2, d) * (.10 + .25 * worn * tone);
    o = vec4((vec3(1., .25, .22) * outer * 1.2 + vec3(.22, .85, .80) * inner + vec3(.3, .5, .9) * fill) * f * c * smoothstep(1., .85, r), 0.); return;
  }
  float d = r + (a.x - .5) * .8 + (b.x - .5) * .3; // cloud
  o = vec4(c * smoothstep(.85, .05, d) * (.15 + 1.6 * b.y * b.y) * (.4 + a.y) * smoothstep(1., .6, r), 0.);
}`;

// Loose outer stars: each ring of the sheet is a closed ribbon, however far the tide has pulled it.
const SHEET_V = `${HEAD}${CAM}${PLATE}${EXTINCT}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform sampler2D uSheetA, uSheetB; uniform float uMix, uPx, uGain, uSoft, uFall; uniform vec4 uBand, uSheet, uWave; uniform vec3 uHub; out vec3 vC; out vec2 vP;
float lit(int j) { return texelFetch(uSheetB, ivec2(0, int(uSheet.x) + j), 0).w; }
vec3 at(int j, int i) { ivec2 c = ivec2((i + ${SI}) % ${SI}, int(uSheet.x) + j); return mix(texelFetch(uSheetA, c, 0).xyz, texelFetch(uSheetB, c, 0).xyz, uMix); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vP = vec2(1.);
  int j = int(aA.x), i = int(aA.y); float u = fract(aA.y);
  vec3 a = at(j, i - 1), b = at(j, i), c = at(j, i + 1), d = at(j, i + 2);
  float seg = length(c - b); if (seg > .75) return;
  vec3 p = .5 * (2. * b + (c - a) * u + (2. * a - 5. * b + 4. * c - d) * u * u + (3. * b - a - 3. * c + d) * u * u * u);
  vec3 t = normalize(c - a + 1e-5), rad = p - uHub, n = normalize(rad - t * dot(rad, t) + 1e-5), m = cross(t, n);
  vec3 w = p + n * aA.z * uSheet.w + m * aA.w * uSheet.w * .35 + t * aB.w * .01;
  vec4 q = toClip(w); if (q.w < .02 || abs(q.x) > q.w * 1.1 || abs(q.y) > q.w * 1.1) return;
  float pull = clamp(seg / (TAU * length(rad) / ${SI}.) - 1., 0., 2.);
  vec3 tone = blackbody(mix(aB.z, 11000., clamp(uSheet.z + pull * .35, 0., 1.) * step(.55, fract(aB.z * .137))));
  float arm = 1.;
  if (uWave.w != 0.) { // the neighbour's own two arms
    float l = length(rad) + 1e-4, cn = cos(uWave.x), sn = sin(uWave.x), ci = cos(uWave.y), a = atan(-sn * ci * rad.x + cn * ci * rad.y + sin(uWave.y) * rad.z, cn * rad.x + sn * rad.y);
    arm = mix(.22 + 2.6 * pow(.5 + .5 * cos(2. * a - uWave.w * 5. * log(l * 12.) - uWave.z), 2.5), 1., max(clamp(pull, 0., 1.), smoothstep(.2, .06, l))); tone = mix(tone, vec3(.62, .80, 1.15), clamp(arm - 1., 0., .8) * .8);
  }
  vec3 col = arm * tone * (uSoft > .01 ? .05 : aB.y * .5) * lit(j) * uSheet.y * exp(-uFall * aA.x * max(0., 1. - pull * .7)) * (1. + pull * .9) * smoothstep(.75, .3, seg) * (uBand.x + .4 * uBand.y);
  if (uBand.z > .01) col += vec3(.25, .7, .9) * .04 * uSheet.y * uBand.z * .9;
  if (uSoft > .01) { float wide = 1.4 + 1.3 * pull; col /= wide * wide; float s = min(190., uPx * 36. * uSoft * wide); vP = vec2(s, s * .21); vC = col * .060 * uGain * seenThrough(w); gl_PointSize = s * .25; gl_Position = q; return; }
  col *= uGain * seenThrough(w); float f = max(col.r, max(col.g, col.b)); if (f < .002) return;
  float sig = .6 * uPx, size = clamp(sig * (4.5 + 2. * log2(1. + f)), 3., 24.);
  vP = vec2(size, sig); vC = col; gl_PointSize = size; gl_Position = q;
}`;
// Close up, starlight comes apart into stars. They are drawn from a hash of their own orbit, so they
// keep their places as they turn; three sizes of grid and two overlapping generations trade places unseen.
const MICRO_V = `${HEAD}${CAM}${PLATE}${EXTINCT}
uniform sampler2D uPolar, uRing; uniform vec4 uGrid, uGen; uniform float uPx, uGain, uFine, uLevel; uniform vec2 uMN; uniform vec4 uBand, uLook; out vec3 vC; out vec2 vP;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vP = vec2(1.);
  int M = int(uMN.x), N = int(uMN.y), id = gl_VertexID, pop = id / (M * N); id -= pop * M * N;
  int oct = pop % 3, gen = pop / 3; float h = uGrid.z * exp2(float(oct)), age = gen == 0 ? uGen.x : uGen.y;
  float amount = (oct == 0 ? uGrid.w : oct == 2 ? 1. - uGrid.w : 1.) * (gen == 0 ? uGen.z : uGen.w); if (amount < .01) return;
  float ir = floor(uGrid.x / h) + float(id % M - M / 2), r0 = (ir + .5) * h; if (r0 < h || r0 > ROUT * 1.05) return;
  float n = floor(TAU * r0 / h), ia = mod(floor((uGrid.y - om(r0) * age) / TAU * n) + float(id / M - N / 2), n);
  vec2 s = vec2(ir, ia) + float(gen) * 17.3 + (uLevel - float(oct)) * 5.71;
  float a1 = hash(s), a2 = hash(s + 31.7), a3 = hash(s + 57.1), a4 = hash(s * 1.37 + 9.1);
  float r = r0 + (a1 - .5) * h * 1.3, a = TAU * (ia + a2) / n + om(r) * age;
  vec2 xy = vec2(cos(a), sin(a)) * r / ROUT; vec3 w = vec3(xy, (a4 - .5) * .010);
  vec4 c = toClip(w); if (c.w < .02 || abs(c.x) > c.w * 1.03 || abs(c.y) > c.w * 1.03) return;
  vec4 m = textureLod(uPolar, vec2(a / TAU, r / ROUT * ROUT / PR), 0.);
  float old = texelFetch(uRing, ivec2(int(clamp(r - R0, 0., float(NR - 1))), 0), 0).z, young = m.g * 1.4 + m.b * .9;
  float dens = .16 + .5 * old + young, blue = step(a3, .8 * young / dens);
  if (hash(s + 77.7) > dens * 1.5) return;
  float L = pow(max(hash(s + 5.5), .004), -.85) * .05 * (.45 + .5 * blue);
  vec3 tone = blackbody(blue > .5 ? 8000. + 14000. * a4 * a4 : 3500. + 2600. * a3);
  vec3 col = tone * L * amount * uFine * uGain * seenThrough(w) * (uBand.x + .5 * uBand.y);
  float f = max(col.r, max(col.g, col.b)); if (f < .004) return;
  float sig = .56 * uPx * (1. + .3 * smoothstep(.4, 6., f)), size = clamp(sig * (4.5 + 2.6 * log2(1. + f)), 3., 30.);
  vP = vec2(size, sig); vC = col; gl_PointSize = size; gl_Position = c;
}`;
// The core's jets: two thin beams, knotted, billowing where they run into the halo.
const BEAM_V = `${HEAD}${CAM}
uniform vec4 uBeam; out vec2 vQ;
void main() {
  vec2 q = vec2((gl_VertexID & 1), (gl_VertexID >> 1) * 2 - 1); vec4 a = toClip(vec3(0., 0., 0.)), b = toClip(vec3(0., 0., uBeam.x));
  vec2 asp = vec2(uTan.x / uTan.y, 1.), A = a.xy / a.w * asp, B = b.xy / b.w * asp, d = B - A, t = d / max(length(d), 1e-4), n = vec2(-t.y, t.x); float w = .16 / uTan.y / a.w;
  vQ = vec2(q.x * 1.12, q.y); gl_Position = vec4((mix(A, B, q.x * 1.12) + n * q.y * w) / asp, 0., 1.);
}`;
const BEAM_F = `${HEAD}
in vec2 vQ; out vec4 o; uniform sampler2D uNoise; uniform vec4 uBeam, uBand;
void main() {
  float x = vQ.x, y = vQ.y, T = uBeam.z * .05, side = sign(uBeam.x);
  vec4 n = texture(uNoise, vec2(x * .55 - T, y * .16 + side * .2)), k = texture(uNoise, vec2(x * 1.6 - T * 1.7, .3 + side * .1));
  float w = .025 + .05 * x, c = y + (n.x - .5) * .10 * x, core = exp(-c * c / (w * w)), sheath = exp(-c * c / (w * w * 14.));
  float knots = .35 + 2.6 * pow(k.y, 3.), fade = smoothstep(.0, .04, x) * (1.15 - x) * smoothstep(1.05, .55, x);
  float l = length(vec2((x - .93) * 2.6, y * 1.25 + (n.w - .5) * .7)), lobe = smoothstep(.62, .1, l) * (.15 + 1.7 * pow(n.y, 2.4));
  vec3 vis = (vec3(.80, .90, 1.15) * core * knots * 1.3 + vec3(.26, .40, .85) * sheath * (.10 + n.y * .30)) * fade + vec3(.40, .36, .80) * lobe * .20;
  o = vec4(vis * uBeam.y * (uBand.x + uBand.w + .5 * uBand.y + 1.5 * uBand.z), 0.);
}`;

const SKYCAM = `${CAM}
bool sky(vec3 dir, out vec2 ndc) { float z = dot(dir, uFwd); ndc = vec2(dot(dir, uRight) / uTan.x, dot(dir, uUp) / uTan.y) / max(z, 1e-4); return z > .1 && abs(ndc.x) < 1.2 && abs(ndc.y) < 1.2; }`;
const SKY = `${HEAD}${CAM}
in vec2 vUv; out vec4 o; uniform sampler2D uNoise; uniform vec3 uSkyA, uSkyB;
void main() {
  vec3 d = rayDir(vUv * 2. - 1.); vec2 u = vec2(atan(d.y, d.x) / TAU * 2., d.z);
  float n = texture(uNoise, u * .8).x * .6 + texture(uNoise, u * 2.7).x * .4;
  o = vec4(mix(uSkyA, uSkyB, smoothstep(.3, .75, n)), 1.);
}`;
// Tiny far galaxies.
const FAR_V = `${HEAD}${SKYCAM}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC;
uniform vec2 uView; out vec2 vQ; flat out vec4 vB, vC;
void main() {
  vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1), n; vB = aB; vC = aC; vQ = q * 1.;
  if (!sky(aA.xyz, n)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(n + q * aA.w * 2. / uView, 0., 1.);
}`;
const FAR_F = `${HEAD}
in vec2 vQ; flat in vec4 vB, vC; out vec4 o; uniform sampler2D uNoise;
void main() {
  float c = cos(vC.x), s = sin(vC.x); vec2 q = vec2(c * vQ.x - s * vQ.y, (s * vQ.x + c * vQ.y) / vC.y); float r = length(q) ;
  if (r > 1.) discard;
  float core = exp(-r * 11.) * 1.4, disc = exp(-r * 4.2) * .5, k = vB.w;
  if (k > .5) { float a = atan(q.y, q.x); disc *= .55 + .9 * pow(.5 + .5 * cos(2. * a + vC.z * log(r + .04) * 5. + vC.w * 6.), 2.); }
  vec3 col = mix(vB.rgb, vec3(1., .72, .45), exp(-r * 6.) * .7);
  o = vec4(col * (core + disc) * smoothstep(1., .55, r), 1.);
}`;
// The other galaxies of this story, far off: a spiral, a ragged patch, an old lens with a torn hem, a pair.
const SMUDGE_V = `${HEAD}${SKYCAM}
uniform vec4 uDir; uniform vec2 uView; out vec2 vQ;
void main() {
  vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1), n; vQ = q;
  if (!sky(uDir.xyz, n)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(n + q * uDir.w * 2. / uView, 0., 1.);
}`;
const SMUDGE_F = `${HEAD}
in vec2 vQ; out vec4 o; uniform sampler2D uNoise; uniform vec4 uKind, uTone;
float el(vec2 p, float a, float q) { float c = cos(a), s = sin(a); p = vec2(c * p.x - s * p.y, (s * p.x + c * p.y) / q); return length(p); }
void main() {
  vec2 q = vQ * 1.15; float k = uKind.x, cut = smoothstep(1., .5, length(vQ)); vec4 n = texture(uNoise, q * .16 + uKind.y), m = texture(uNoise, q * .45 + uKind.y);
  vec3 c = vec3(0.), blue = vec3(.50, .70, 1.), gold = vec3(1., .74, .46);
  if (k < .5) { float r = el(q, .7, .62), a = atan(q.y * .85 + q.x * .5, q.x * .85 - q.y * .5); c = gold * exp(-r * 13.) * 1.5 + mix(gold, blue, uTone.x) * exp(-r * 4.) * (.35 + 1.3 * pow(.5 + .5 * cos(2. * a + 4.5 * log(r + .05)), 2.)) * (.4 + m.y); }
  else if (k < 1.5) c = blue * smoothstep(.75, .0, length(q * vec2(1., 1.35)) + (n.x - .5) * 1.5) * (.25 + 1.3 * m.y * m.y) + vec3(1., .3, .4) * pow(m.z, 6.) * .3 * smoothstep(.5, .1, length(q));
  else if (k < 2.5) { float r = el(q - vec2(-.22, .2), -.5, .42); c = gold * (exp(-r * 9.) * 1.6 + exp(-r * 4.) * .4) + blue * exp(-pow((q.x * .7 + q.y * .7 + (n.x - .5) * .5) / .16, 2.)) * smoothstep(-.1, .2, q.x * .7 - q.y * .7) * m.y * m.y * .7; }
  else { float r = el(q - vec2(-.28, .12), .4, .6), s = el(q - vec2(.34, -.16), -.8, .5), arc = length(q - vec2(.05, .28)); c = gold * (exp(-r * 12.) + exp(-s * 13.)) * 1.5 + blue * (exp(-r * 5.) + exp(-s * 5.)) * (.3 + m.y) * .8 + blue * .30 * exp(-pow((arc - .46 + (n.x - .5) * .1) / .05, 2.)) * smoothstep(-.35, .3, -q.y + .05); }
  o = vec4(c * uTone.y * cut, 0.);
}`;
// Foreground stars of our own galaxy, with the telescope's spikes on the brightest.
const NEAR_V = `${HEAD}${SKYCAM}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform vec2 uView; uniform float uPx; out vec2 vQ; flat out vec4 vB; flat out float vS;
void main() {
  vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1), n;
  if (!sky(aA.xyz, n)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float s = aA.w * uPx; vQ = q * s / uPx; vB = aB; vS = aA.w;
  gl_Position = vec4(n + q * s * 2. / uView, 0., 1.);
}`;
const NEAR_F = `${HEAD}
in vec2 vQ; flat in vec4 vB; flat in float vS; out vec4 o;
void main() {
  float r = length(vQ), f = vB.w; vec3 c = vB.rgb;
  float core = exp(-r * r / 1.1) * 1.6, halo = .10 / (1. + pow(r / 2.4, 2.6)), ring = .004 * exp(-pow((r - 11.) / 3., 2.));
  vec2 q = mat2(.9848, .1736, -.1736, .9848) * vQ; q = abs(q);
  float L = vS * .16, sp = 0.;
  if (f > 3.) sp = exp(-q.y * q.y * 1.7) * exp(-q.x / L) + exp(-q.x * q.x * 1.7) * exp(-q.y / L);
  float cut = smoothstep(vS, vS * .6, r);
  o = vec4((c * (halo + ring + sp * .10) + mix(c, vec3(1.), .5) * core) * f * cut, 0.);
}`;

const DOWN = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPix; uniform float uFirst;
vec3 s(vec2 d) { return min(texture(uTex, vUv + d * uPix).rgb, vec3(60.)); }
void main() {
  vec3 a = s(vec2(-1, -1)), b = s(vec2(1, -1)), c = s(vec2(-1, 1)), d = s(vec2(1, 1)), e = s(vec2(0)), f = s(vec2(-2, 0)), g = s(vec2(2, 0)), h = s(vec2(0, -2)), i = s(vec2(0, 2));
  vec3 q = (a + b + c + d) * .16 + e * .16 + (f + g + h + i) * .05;
  if (uFirst > .5) { float l = dot(q, vec3(.3, .5, .2)); q *= smoothstep(.25, 2.2, l); }
  o = vec4(q, 1.);
}`;
const UP = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPix; uniform float uGain;
void main() {
  vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(uTex, vUv + vec2(x, y) * uPix).rgb * float((2 - abs(x)) * (2 - abs(y)));
  o = vec4(c / 16. * uGain, 1.);
}`;

// Develop: asinh stretch as used for survey images, gentle shoulder, grain.
const DEVELOP = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBloom; uniform vec2 uView; uniform float uFrame, uExp, uPx, uVeil; uniform vec4 uBand;
void main() {
  vec3 c = texture(uTex, vUv).rgb + texture(uBloom, vUv).rgb * .11;
  c *= uExp;
  float l = dot(c, vec3(.30, .55, .15)) + 1e-5, k = asinh(l * 7.) / (l * 7.) * 2.45;
  c *= k;
  float m = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(dot(c, vec3(.33))), smoothstep(1.3, 4.5, m) * .7);
  l = dot(c, vec3(.3, .55, .15)); c = max(vec3(0.), mix(vec3(l), c, 1.24));
  c = 1. - exp(-c * 1.15);
  c = pow(c, vec3(1.12, 1.12, 1.1));
  c = mix(c, c * c * (3. - 2. * c), .55);
  c = pow(c, vec3(1. / 1.25));
  vec2 v = vUv - .5; c *= 1. - dot(v, v) * .42;
  c = c * .975 + vec3(.012, .013, .019);
  vec2 g = floor(gl_FragCoord.xy / max(1., uPx * .75)); float f = floor(uFrame);
  float n = hash(g + f * 17.17) + hash(g * 1.31 + f * 5.3 + 91.) - 1.;
  float lum = dot(c, vec3(.33)); c += n * mix(vec3(1.), vec3(.9, .75, 1.2), .5) * (.018 + .030 * sqrt(max(lum, 0.)) * (1. - lum));
  c = mix(c, vec3(.012, .013, .019), uVeil);
  o = vec4(c, 1.);
}`;

export const PROGRAMS = {
  noise: [QUAD, NOISE], unwrap: [QUAD, UNWRAP], map: [QUAD, MAP], hii: [HII_V, HII_F], volume: [QUAD, VOLUME], wind: [QUAD, WIND], disc: [QUAD, DISC],
  cluster: [CLUSTER_V, STAR_F], field: [FIELD_V, STAR_F], dwarf: [DWARF_V, STAR_F], sprite: [SPRITE_V, SPRITE_F],
  sky: [QUAD, SKY], far: [FAR_V, FAR_F], near: [NEAR_V, NEAR_F],
  sheet: [SHEET_V, STAR_F], micro: [MICRO_V, STAR_F], beam: [BEAM_V, BEAM_F], smudge: [SMUDGE_V, SMUDGE_F],
  down: [QUAD, DOWN], up: [QUAD, UP], develop: [QUAD, DEVELOP],
};
