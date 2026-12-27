// The sand: a fine map rebuilt from the coarse one with its crests kept sharp, its shadows, its reflected light, and the ground you see.
import * as THREE from 'three';
import { pass, draw, target, strip } from './passes.js';
import { HEAD, NOISE, AIR, LIGHT } from './glsl.js';

const N = 256, FINE = 2048, SHADE = 1024, GLOW = 512, STEPS = 10;

const SOFT = /* glsl */ `out vec4 o; uniform sampler2D uGround; float h(ivec2 p) { return texelFetch(uGround, p & 255, 0).r; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float s = 0.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) s += h(p + ivec2(i, j)) * exp(-float(i * i + j * j) * .35); o = vec4(s / 8.8, 0., 0., 1.); }`;
// combs the height along the run of each crest, so ridges read as one line and stay sharp across
const COMB = /* glsl */ `out vec4 o; uniform sampler2D uGround; uniform sampler2D uSoftMap;
float s(ivec2 p) { return texelFetch(uSoftMap, p & 255, 0).r; }
float h(vec2 p) { vec2 i = floor(p), f = p - i; ivec2 a = ivec2(i); return mix(mix(texelFetch(uGround, a & 255, 0).r, texelFetch(uGround, (a + ivec2(1, 0)) & 255, 0).r, f.x), mix(texelFetch(uGround, (a + ivec2(0, 1)) & 255, 0).r, texelFetch(uGround, (a + 1) & 255, 0).r, f.x), f.y); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec2 P = vec2(p); vec4 g = texelFetch(uGround, p, 0); float c = s(p);
  float xx = s(p + ivec2(1, 0)) + s(p - ivec2(1, 0)) - 2. * c, yy = s(p + ivec2(0, 1)) + s(p - ivec2(0, 1)) - 2. * c, xy = .25 * (s(p + 1) + s(p - 1) - s(p + ivec2(1, -1)) - s(p + ivec2(-1, 1)));
  float t = .5 * atan(2. * xy, xx - yy), m = .5 * (xx + yy), r = length(vec2(.5 * (xx - yy), xy)); float l1 = m + r, l2 = m - r; vec2 d = vec2(cos(t), sin(t)); if (abs(l1) > abs(l2)) d = vec2(-d.y, d.x);
  float k = smoothstep(.015, .09, abs(abs(l1) - abs(l2))); float e = (h(P + d) + h(P - d)) * .22 + (h(P + 2. * d) + h(P - 2. * d)) * .13 + (h(P + 3. * d) + h(P - 3. * d)) * .05 + g.r * .2; o = vec4(mix(g.r, e, k), g.g, 0., 1.); }`;

// how sharply, and which way, the ground folds: double angle so it can be blended
const FOLD = /* glsl */ `out vec4 o; uniform sampler2D uSoftMap; float s(ivec2 p) { return texelFetch(uSoftMap, p & 255, 0).r; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float c = s(p); float xx = s(p + ivec2(1, 0)) + s(p - ivec2(1, 0)) - 2. * c, yy = s(p + ivec2(0, 1)) + s(p - ivec2(0, 1)) - 2. * c, xy = .25 * (s(p + 1) + s(p - 1) - s(p + ivec2(1, -1)) - s(p + ivec2(-1, 1)));
  float m = .5 * (xx + yy); vec2 q = vec2(.5 * (xx - yy), xy); float r = length(q) + 1e-6; o = vec4((m > 0. ? q : -q), m - r, 1.); }`;

// Fine height. The sim rounds its crests over a cell or two; here each flank is continued until the two meet.
const FINER = NOISE + /* glsl */ `
out vec4 o; uniform sampler2D uFold; uniform sampler2D uGround; uniform vec2 uGap;
vec2 spline(vec2 p) { vec2 i = floor(p), f = p - i, f2 = f * f, f3 = f2 * f; vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., b = (4. - 6. * f2 + 3. * f3) / 6., d = f3 / 6., c = 1. - a - b - d; vec2 g0 = a + b, g1 = c + d, h0 = (i - .5 + b / g0) / 256., h1 = (i + 1.5 + d / g1) / 256.;
  return g0.y * (g0.x * textureLod(uGround, h0, 0.).rg + g1.x * textureLod(uGround, vec2(h1.x, h0.y), 0.).rg) + g1.y * (g0.x * textureLod(uGround, vec2(h0.x, h1.y), 0.).rg + g1.x * textureLod(uGround, h1, 0.).rg); }
float along(vec2 p, vec2 c) { return .3 * (spline(p - c).x + spline(p + c).x) + .4 * spline(p).x; }
float stone(vec2 p) { return pfbm(p / 256. * 64., 64.) + .5 * pnoise(p / 256. * 512., 512.); }
void main() {
  vec2 P = uv * 256., p = P - .5; vec2 base = spline(p); float h = base.x, rock = base.y;
  vec4 f = textureLod(uFold, uv, 0.); float ridge = smoothstep(-.035, -.14, f.z) * smoothstep(.02, .07, length(f.xy));
  if (ridge > 0.) { float t = .5 * atan(f.y, f.x); vec2 e = vec2(cos(t), sin(t)), c = vec2(-e.y, e.x) * 2.3; float a = uGap.x, b = uGap.y, k = a / (b - a);
    float l1 = along(p - e * a, c), l = l1 + (l1 - along(p - e * b, c)) * k, r1 = along(p + e * a, c), r = r1 + (r1 - along(p + e * b, c)) * k;
    float d = l - r, w = .035, m = min(l, r) - max(0., w - abs(d)) * max(0., w - abs(d)) / (4. * w); h = mix(h, clamp(m, h - .02, h + .7), ridge); }
  float high = smoothstep(2.6, 4., rock), R = rock + (stone(P) - .72) * mix(.05, .5, high);
  float bed = R / .75 + pfbm(uv * 9., 9.) * .8, st = fract(bed); R += (smoothstep(.12, .62, st) - st) * .75 * high; // beds weather into ledges
  float cover = smoothstep(-.03, .035, h - R - .015);
  o = vec4(mix(R, max(h, R), cover), cover, 0., 1.);
}`;
const TILT = /* glsl */ `out vec4 o; uniform sampler2D uHigh; float h(ivec2 p) { return texelFetch(uHigh, p & 2047, 0).r; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec2 c = texelFetch(uHigh, p, 0).rg; float n[9]; for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) n[j * 3 + i] = h(p + ivec2(i - 1, j - 1));
  float s = n[4] * .25 + (n[1] + n[3] + n[5] + n[7]) * .125 + (n[0] + n[2] + n[6] + n[8]) * .0625; // or crests that run aslant come out as stairs
  o = vec4(s, (n[2] + 2. * n[5] + n[8] - n[0] - 2. * n[3] - n[6]), (n[6] + 2. * n[7] + n[8] - n[0] - 2. * n[1] - n[2]), c.y); }`;

const FIRST = /* glsl */ `out vec4 o; uniform sampler2D uFine; uniform vec2 uStep; uniform float uFall; uniform float uFar; void main() { o = vec4(textureLod(uFine, uv + uStep, 0.).r - uFall, uFar, 0., 1.); }`;
const DOUBLE = /* glsl */ `out vec4 o; uniform sampler2D uPrev; uniform vec2 uStep; uniform float uFall; uniform float uFar; void main() { vec2 a = textureLod(uPrev, uv, 0.).rg, b = textureLod(uPrev, uv + uStep, 0.).rg + vec2(-uFall, uFar); o = vec4(b.x > a.x ? b : a, 0., 1.); }`;

const BLEND = /* glsl */ `out vec4 o; uniform sampler2D uOld; uniform sampler2D uNew; uniform float uK; void main() { ivec2 p = ivec2(gl_FragCoord.xy); o = mix(texelFetch(uOld, p, 0), texelFetch(uNew, p, 0), uK); }`;

// open sky (a) and the warm light that sunlit slopes throw at each other (rgb)
const BOUNCE = NOISE + /* glsl */ `
out vec4 o; uniform sampler2D uFine; uniform sampler2D uShade; uniform vec3 uKeyDir; uniform vec3 uKey; uniform float uSoft; uniform vec3 uSandB;
void main() { vec3 a = textureLod(uFine, uv, 0.).rgb; float sky = 0.; vec3 got = vec3(0.); float turn = hash12(gl_FragCoord.xy) * .5236;
  for (int i = 0; i < 12; i++) { float t = float(i) * .5236 + turn; vec2 d = vec2(cos(t), sin(t)); float top = 0.;
    for (int j = 0; j < 7; j++) { float r = .55 * pow(1.95, float(j)) * (.8 + .4 * hash12(gl_FragCoord.xy + float(j * 7 + i))); vec4 q = textureLod(uFine, uv + d * r / 256., max(0., float(j) - 1.)); float e = (q.r - a.r) / r;
      if (e > top) { vec3 n = normalize(vec3(-q.g, 1., -q.b)); vec2 s = textureLod(uShade, uv + d * r / 256., 0.).rg; float lit = max(0., dot(n, uKeyDir)) * smoothstep(-1., 1., (q.r - s.x) / (s.y * uSoft + .1)); float w = e / sqrt(1. + e * e) - top / sqrt(1. + top * top); got += lit * w; top = e; } }
    sky += 1. - top / sqrt(1. + top * top); }
  o = vec4(got / 12. * uKey * uSandB * 1.0, sky / 12.); }`;

const VERT = HEAD + /* glsl */ `
in vec2 position; uniform mat4 uVP; uniform vec3 uCam; uniform vec4 uFan; uniform sampler2D uFine; uniform float uGrid;
uniform sampler2D uWater; out vec3 vP; float tall(vec2 e, float lod) { return textureLod(uFine, (uCam.xz + e) / 256., lod).r; }
void main() {
  float a = uFan.x + position.x * uFan.y, r = uFan.z * exp(position.y * uFan.w), step = uFan.w / 460.; vec2 d = vec2(cos(a), sin(a));
  float lod = max(0., log2(max(r * uFan.y / uGrid, r * step * .2) * 8.)); // slide vertices onto the crest nearest them, or skylines come out sawn
  float first = tall(d * r * exp(-.8 * step), lod), last = tall(d * r * exp(.8 * step), lod), lean = (last - first) / 8., top = 0., best = 0., was = first, now = tall(d * r * exp(-.6 * step), lod); // not an array of nine heights: that takes half as many registers again, and Mesa on Apple GPUs can then lose quads at random, blocks that flash up
  for (int i = 1; i < 8; i++) { float next = i == 7 ? last : tall(d * r * exp((float(i) - 3.) * .2 * step), lod), dev = now - first - lean * float(i); if (dev > top) { top = dev; float l = now - was - lean, u = now - next + lean; best = float(i) - 4. + clamp((l - u) / (2. * max(l, u) + 1e-6), -.5, .5); } was = now; now = next; }
  r *= exp(best * .2 * step * smoothstep(.01, .03, top / (r * step))) * float(position.y > 0.); vec2 p = uCam.xz + d * r; float h = max(textureLod(uFine, p / 256., lod).r, textureLod(uWater, p / 256., 0.).r);
  vP = vec3(p.x, h - r * r * 4e-6, p.y); gl_Position = uVP * vec4(vP, 1.); }`;

// The ground is shaded once a pixel, however small its quads: first how far off it is, then its light, then the quads again to lay that on.
const WHERE = HEAD + 'in vec3 vP; out vec4 o; uniform vec3 uCam; void main() { o = vec4(distance(vP, uCam), 0., 0., 1.); }';
const LAY = HEAD + /* glsl */ `in vec3 vP; out vec4 o; uniform vec3 uCam; uniform sampler2D uLit;
void main() { ivec2 at = ivec2(gl_FragCoord.xy); float d = distance(vP, uCam); vec4 c = texelFetch(uLit, at, 0); float e = abs(c.a - d); // a: how far off. On a skyline the pixel may belong to what lies behind; ask the next one
  if (e > .01 * d + .01) for (int i = 0; i < 9; i++) { vec4 q = texelFetch(uLit, at + ivec2(i % 3, i / 3) - 1, 0); if (abs(q.a - d) < e) { c = q; e = abs(q.a - d); } }
  o = vec4(c.rgb, 1.); }`;

const FRAG = NOISE + AIR + LIGHT + /* glsl */ `
vec3 vP; out vec4 o; uniform sampler2D uWhere; uniform vec3 uRay[3]; uniform vec2 uPx;
vec3 ray(vec2 e) { vec2 q = (gl_FragCoord.xy + e) * uPx * 2. - 1.; return normalize(uRay[0] + q.x * uRay[1] + q.y * uRay[2]); }
vec2 stride(vec2 p, ivec2 e) { // from this pixel to the next along the ground, on the side that stays on the same slope
  ivec2 at = ivec2(gl_FragCoord.xy); float a = texelFetch(uWhere, at + e, 0).r, b = texelFetch(uWhere, at - e, 0).r; vec2 A = ray(vec2(e)).xz * a - p, B = p - ray(-vec2(e)).xz * b; if (a + b == 0.) return vec2(e) * uPx * length(p);
  return b == 0. || (a > 0. && dot(A, A) < dot(B, B)) ? A : B; }
uniform sampler2D uFine; uniform sampler2D uLand; uniform sampler2D uTrack; uniform sampler2D uTone; uniform float uTime; uniform vec4 uWind; uniform vec4 uRip; uniform float uBlow; uniform vec3 uFocus; uniform vec4 uMark; uniform float uWaterView; uniform vec4 uLine; uniform float uLineOn; uniform vec3 uSand[3]; uniform vec3 uStone[2]; uniform vec3 uCrag[2]; uniform vec3 uPebble; uniform float uVeiled; uniform float uHeat;
// ripples of one bearing: slope along d
vec4 pebbles(vec2 p) { vec2 c = floor(p); vec4 r = vec4(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = c + vec2(i, j), h = hash22(k), q = p - k - h; float a = hash12(k + 5.) * 3.14, sz = .16 + .34 * pow(hash12(k + 11.), 3.); mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); q = R * q; q.y *= 1.5; float l = length(q) / sz; if (l < 1.) { float z = sqrt(1. - l * l); if (z * sz > r.z) r = vec4((q * R) / sz, z * sz, .45 + .9 * hash12(k + 2.)); } } return r; }
uniform sampler2D uWater; uniform vec4 uFan;
// The mesh spreads from under the eye and slides over the rock as that moves; a cliff is only a few of its rows deep. So the ground is looked for again along the ray, near where the mesh has it
float above(vec3 v, float d, float lod) { vec3 q = uCam - v * d; vec2 r = q.xz - uCam.xz; return q.y + dot(r, r) * 4e-6 - max(textureLod(uFine, q.xz / 256., lod).r, textureLod(uWater, q.xz / 256., 0.).r); }
float exact(vec3 v, float d, float foot) {
  float lod = max(0., log2(foot * 8.)), g = above(v, d, lod); if (foot > .4 || abs(g) < .003 + foot * .1) return d;
  float w = d * uFan.w / 460. * 1.5, a = d - w, ga = above(v, a, lod); if (ga <= 0.) return d;
  for (int i = 0; i < 6; i++) { float b = a + w / 3., gb = above(v, b, lod); if (gb <= 0.) { for (int j = 0; j < 3; j++) { float m = mix(a, b, clamp(ga / (ga - gb), .1, .9)), gm = above(v, m, lod); if (gm > 0.) { a = m; ga = gm; } else { b = m; gb = gm; } } return mix(a, b, ga / (ga - gb)); } a = b; ga = gb; }
  return d; }
const mat2 ASKEW = mat2(.82, .57, -.57, .82); // no lattice may line up with the beds of the rock, or a cliff looks built of blocks
vec2 dent(vec2 q) { q = ASKEW * q; return vec2(vnoise(q + vec2(.4, 0.)) - vnoise(q - vec2(.4, 0.)), vnoise(q + vec2(0., .4)) - vnoise(q - vec2(0., .4))) * ASKEW; }
// open water: what lies under it near the edge, the sky and the dunes in it further out
vec3 shore(vec3 bed, vec3 alb, vec2 p, vec3 v, float d, float dist, float sh, vec4 glow) {
  float w = smoothstep(0., .02, d); if (w < .001) return bed * mix(1., .55, smoothstep(-.05, 0., d));
  float k = smoothstep(90., 6., dist), t = uTime * .6; vec2 e = vec2(.02, 0.);
  vec2 q = p * 1.7; float a = vnoise(q + t) + .5 * vnoise(q * 2.7 - t * 1.4); vec2 r = vec2(vnoise(q + e.xy + t) + .5 * vnoise((q + e.xy) * 2.7 - t * 1.4) - a, vnoise(q + e.yx + t) + .5 * vnoise((q + e.yx) * 2.7 - t * 1.4) - a) * (.35 + uWind.z) * k * smoothstep(0., .2, d);
  vec3 n = normalize(vec3(-r.x, 1., -r.y)); float f = .02 + .98 * pow(1. - max(0., dot(n, v)), 5.);
  vec3 R = reflect(-v, n); R.y = max(R.y, .015); R = normalize(R); vec3 mir = skyAt(R); float s = .25, y0 = vP.y;
  for (int i = 0; i < 26; i++) { vec3 h = vec3(p.x, y0, p.y) + R * s; vec4 g = textureLod(uFine, h.xz / 256., 1.); if (g.r > h.y) { vec3 m = normalize(vec3(-g.g, 1., -g.b)); vec4 gl = textureLod(uGlow, h.xz / 256., 0.); mir = uSand[0] * mix(vec3(1.), uSand[1] / uSand[0], .5) * (uKey * max(0., dot(m, uKeyDir)) * sandShadow(h) + skyLight(m, gl)); break; } s *= 1.24; if (h.y > 34.) break; }
  vec3 deep = mix(vec3(.10, .40, .40), vec3(.010, .085, .14), smoothstep(.0, 1., d)); vec3 body = deep * (uKey * max(0., uKeyDir.y) * .55 * sh + uSkyUp * .55);
  vec3 under = mix(bed * exp(-d * vec3(5., 1.8, 1.4)), body, 1. - exp(-d * 3.2)); vec3 c = mix(under, mir, f);
  c += uKey * sh * pow(max(0., dot(R, uKeyDir)), 420.) * 6. * f * 4.; c += vec3(.8) * (uKey * .25 * sh + uSkyUp * .3) * smoothstep(.035, .0, abs(d - .03 - .015 * sin(uTime * .8 + vnoise(p * 2.) * 9.))) * .35;
  return mix(bed, c, w);
}
float comb(vec2 p, vec2 d, float l, float seed) { vec2 e = vec2(-d.y, d.x); vec2 q = vec2(dot(p, d), dot(p, e)) / l; float w = vnoise(q * vec2(.23, .09) + seed) * 3.2 + vnoise(q * vec2(.6, .22) + seed * 1.7) * 1.1; float f = q.x + w; f -= floor(f); return f < .68 ? mix(-.55, .5, f / .68) * 1. : mix(1., -1.1, (f - .68) / .32); }
void main() {
  float dist = texelFetch(uWhere, ivec2(gl_FragCoord.xy), 0).r; if (dist == 0.) { o = vec4(0.); return; }
  vec3 v = -ray(vec2(0.)); vP = uCam - v * dist; vec2 px = stride(-v.xz * dist, ivec2(1, 0)), py = stride(-v.xz * dist, ivec2(0, 1)), gx = px / 256., gy = py / 256.; // gx, gy: one pixel on the maps
  float foot = max(length(px), length(py)); vP = uCam - v * exact(v, dist, foot); vec2 p = vP.xz; vec2 u = p / 256.; vec4 f = textureGrad(uFine, u + normalize(v.xz + 1e-5) * min(foot * .8, .3) / 256., gx, gy); // a hair towards the eye: a skyline shows its near side
  vec2 g = f.gb; float cover = f.a; vec4 land = textureLod(uLand, u, 0.); // land: tamarisk+palm, wet, wear, water depth
  vec3 n0 = normalize(vec3(-g.x, 1., -g.y)); float slope = length(g);
  vec2 wd = uWind.xy; float across = dot(n0.xz, vec2(-wd.y, wd.x)), along = dot(g, wd);
  float slip = smoothstep(.46, .6, slope) * cover;
  vec2 bump = vec2(0.);
  // wind ripples: two bearings printed over each other while the wind turns
  float dress = cover * (1. - slip) * smoothstep(.9, .3, slope);
  float turn = (uRip.x + across * -.9) / .3926991, bin = floor(turn), blend = smoothstep(.3, .7, turn - bin);
  if (dress > 0.) for (int i = 0; i < 2; i++) {
    float w = i == 0 ? 1. - blend : blend; if (w < .02) continue; float a = (bin + float(i)) * .3926991; vec2 d = vec2(cos(a), sin(a));
    float l1 = .062, l2 = .42, k1 = smoothstep(.5, .12, foot / l1), k2 = smoothstep(.6, .15, foot / l2);
    vec2 pp = p - floor(uFocus.xz / 16.) * 16.;
    if (k1 > .0) bump += d * comb(pp, d, l1, 3.1) * .27 * k1 * w * (.55 + .6 * vnoise(p * .7));
    if (k2 > .0) bump += d * comb(pp + 7.3, d, l2, 11.7) * .135 * k2 * w * smoothstep(.25, .7, vnoise(p * .13 + 4.));
  }
  bump *= dress;
  // slipfaces: tongues of sand that have run
  float fs = smoothstep(.5, .1, foot / .22); if (slip > .01 && fs > 0.) { float t = atan(g.y, g.x) / .3926991 + 8., b0 = floor(t), k = smoothstep(.35, .65, t - b0);
    for (int i = 0; i < 2; i++) { float w = i == 0 ? 1. - k : k; if (w < .02) continue; float a = (b0 + float(i) - 8.) * .3926991; vec2 dn = vec2(cos(a), sin(a)), si = vec2(-dn.y, dn.x), q = vec2(dot(p, si) * 4.5, dot(p, dn) * .55); float n1 = vnoise(q + 3.), n2 = vnoise(q + vec2(.3, 0.) + 3.); bump += si * (n2 - n1) * .3 * smoothstep(.35, .7, vnoise(p * .35 + 20.)) * w * slip * fs; } }
  float fine = smoothstep(.5, .05, foot / .035); if (fine > 0.) { vec2 q = p * 34.; bump += (vec2(vnoise(q + vec2(.5, 0)) - vnoise(q - vec2(.5, 0)), vnoise(q + vec2(0, .5)) - vnoise(q - vec2(0, .5)))) * .12 * fine; }
  float track = textureLod(uTrack, u, 0.).r; if (track > 0.) track *= (.35 + .85 * vnoise(p * 2.1) + .5 * vnoise(p * 7.3)); float trod = smoothstep(.02, .5, track) * (1. - .6 * slip); bump *= 1. - .7 * trod;
  float ft = smoothstep(.5, .1, foot / .1); if (trod > .01 && ft > 0.) { vec2 c = p * 9., i = floor(c), j = hash22(i); vec2 o = c - i - .15 - .7 * j; bump += o * smoothstep(.3, .12, length(o)) * step(hash12(i + 9.), trod * 1.2 - .06) * 1.1 * ft; }
  vec3 n = normalize(vec3(-g.x - bump.x, 1., -g.y - bump.y));
  // colour of the ground
  vec2 tone = textureGrad(uTone, u, gx, gy).rg; float broad = tone.x, mid = tone.y;
  vec3 sand = mix(uSand[0], uSand[1], smoothstep(.28, .66, broad)); sand = mix(sand, uSand[2], smoothstep(.50, .75, mid) * .45);
  sand *= mix(.94, 1.06, smoothstep(-.4, .5, along)); // coarse grains stay to windward
  vec3 rock = sand; if (cover < 1.) {
  float grit = vnoise(p * 1.9) * .45 + vnoise(p * 5.3) * .3 + vnoise(p * 13.) * .25, veil = smoothstep(.36, .66, mid * .55 + grit * .45 + .06);
  vec3 rockA = mix(mix(uStone[0], uStone[1], grit), sand * .92, veil * uVeiled), rockB = uCrag[1];
  float cliff = smoothstep(2.9, 4.2, vP.y) * (1. - cover) * smoothstep(.35, .9, slope), side = smoothstep(.3, .7, n0.x * n0.x / (n0.x * n0.x + n0.z * n0.z + 1e-5)); vec2 wx = vec2(p.x, vP.y), wz = vec2(p.y + 31., vP.y); // the face of a cliff seen along one axis and along the other
  float joint = .5, warp = 0.; if (cliff > .01) { vec2 k = vec2(1.9, 1.1); joint = mix(vnoise(ASKEW * wx * k) * .6 + vnoise(ASKEW * wx * k * 2.7) * .4, vnoise(ASKEW * wz * k) * .6 + vnoise(ASKEW * wz * k * 2.7) * .4, side); warp = (joint - .5) * .16; }
  float beds = vP.y + mid * .5 + warp, fineBed = smoothstep(.5, .08, foot / .06); float strata = vnoise(vec2(beds * 5., 1.)) * .6 + mix(.5, vnoise(vec2(beds * 21., 7.)), fineBed) * .4; float high = smoothstep(2.9, 4.2, vP.y) * (1. - cover);
  rock = mix(rockA, mix(uCrag[0], rockB, strata), high);
  if (high > .01) { rock *= mix(1., mix(.62, 1.14, smoothstep(.25, .6, joint)), cliff); rock = mix(rock, sand * .95, high * smoothstep(.5, .2, slope) * smoothstep(.35, .6, grit) * .7);
    float e = .012, up = (vnoise(vec2((beds + e) * 21., 7.)) - vnoise(vec2((beds - e) * 21., 7.))) * fineBed; float near = smoothstep(.5, .1, foot / .15); if (cliff > .01) { vec2 a = dent(wx * 4.) + .6 * dent(wx * 10.), b = dent(wz * 4.) + .6 * dent(wz * 10.); n = normalize(n + (vec3(0., up * 1.5 * smoothstep(.25, .6, joint), 0.) + mix(vec3(a, 0.), vec3(0., b.y, b.x), side) * .6 * near) * cliff); } }
  if (cover < .98) for (int i = 0; i < 2; i++) { float z = i == 0 ? 6.5 : 19.; float kf = smoothstep(.45, .1, foot * z) * (1. - cover) * (1. - veil * .75) * (1. - .9 * cliff); if (kf < .01) continue; vec4 b = pebbles(p * z + float(i) * 31.); if (b.z > 0.) { rock = mix(rock, uPebble * b.w, kf * .85); n = normalize(n + vec3(b.x, .0, b.y) * 1.1 * kf); } }
  float pan = smoothstep(.72, 1., land.a) * (1. - cover); float crackle = abs(vnoise(p * 2.3) - .5) + abs(vnoise(p * 5.1 + 9.) - .5) * .5; rock = mix(rock, mix(vec3(.80, .74, .66), vec3(.60, .50, .41), smoothstep(.10, .03, crackle)), pan * smoothstep(.3, .6, mid + .12) * .8); }
  vec3 alb = mix(rock, sand, cover);
  float wet = land.g; alb *= 1. - .42 * wet * (1. - .6 * cover);
  float sward = wet <= .25 ? 0. : smoothstep(.25, .8, wet) * (.45 + .55 * vnoise(p * 1.7)) * (1. - slip) * smoothstep(.75, .2, slope) * (1. - .65 * cover); alb = mix(alb, mix(vec3(.17, .22, .075), vec3(.36, .37, .13), vnoise(p * .6)), sward * .75);
  if (sward > .05) { vec2 c = p * 5., i = floor(c); float fl = smoothstep(.16, .08, length(c - i - .2 - .6 * hash22(i))) * step(.72, hash12(i + 2.)) * smoothstep(.5, .1, foot / .15); alb = mix(alb, mix(vec3(.85, .62, .12), vec3(.62, .25, .5), step(.6, hash12(floor(p * .4)))), fl * sward); }
  alb = mix(alb, mix(sand * .86, sand * vec3(.70, .64, .60), cover), trod * mix(.6, .85, cover) * mix(.38, .9, smoothstep(.012, .09, foot))); alb = mix(alb, alb * vec3(.6, .66, .5), min(1., land.r * 1.3) * .5);
  // light
  gSoft = .34 + min(1.2, foot * 3.);
  float ndl = dot(n, uKeyDir), sh = sandShadow(vP + vec3(0., .02, 0.)) * castShadow(vP + n0 * .03);
  float ndv = max(dot(n, v), .02), back = max(0., dot(-v, uKeyDir));
  float lam = max(ndl, 0.); float rough = lam * (1. + .32 * cover * (1. - lam) * (1. - ndv)) ; // sand is brighter seen edge-on
  vec3 G = vec3(1.); vec4 glow = textureLod(uGlow, u, 0.); glow.a = mix(glow.a, 1., .06);
  vec3 lit = alb * (uKey * rough * sh + skyLight(n, glow));
  lit += alb * alb * uKey * sh * cover * .22 * pow(back, 3.) * smoothstep(-.25, .15, ndl) * (1. - lam); // light leaking through the lip of a crest
  lit += alb * fireLight(vP + vec3(0., .05, 0.), n);
  // grains that catch the sun
  float gk = smoothstep(.03, .008, foot) * cover * (1. - .8 * uFireOn); mat2 J = mat2(px, py); float det = determinant(J);
  if (gk > 0. && abs(det) > 1e-12) { float cell = exp2(ceil(log2(max(foot, .0006) * 2.6))); vec2 i = floor(p / cell); vec3 m = normalize(vec3(hash22(i + cell * 99.) - .5, .55).xzy); float s = pow(max(0., dot(reflect(-v, normalize(n + m * .9)), uKeyDir)), 160.); vec2 at = (i + .2 + .6 * hash22(i + 3.)) * cell - p, sp = mat2(J[1].y, -J[0].y, -J[1].x, J[0].x) * at / det; lit += uKey * sh * s * .9 * gk * step(.6, hash12(i + 5.)) * (.2 + .8 * hash12(i + 8.)) * smoothstep(1.15, .35, length(sp)); }
  // sand on the move: thin streaks running down the wind
  float gust = uWind.z; if (gust > .02 && foot < .12) { vec2 q = p - floor(uFocus.xz / 64.) * 64.; float a = dot(q, wd), b = dot(q, vec2(-wd.y, wd.x)); b += .5 * vnoise(vec2(a * .21 - uTime * .9, b * .4)) + .16 * vnoise(vec2(a * 1.1 - uTime * 3.4, b * 1.7));
    float s = smoothstep(.42, .85, vnoise(vec2(a * .22 - uTime * 2.1, b * 1.1))) * smoothstep(.35, .8, vnoise(vec2(a * .8 - uTime * 5.2, b * 9.))); s *= smoothstep(.12, .03, foot) * (1. - slip) * (.35 + .65 * smoothstep(-.1, .3, along)) * gust;
    lit = mix(lit, sand * (uKey * (.42 + .8 * pow(back, 4.)) * sh + skyLight(vec3(0, 1, 0), glow)) * 1.1, clamp(s * .42, 0., .5)); }
  if (uMark.w > 0.) { vec2 m = abs(fract((p - uMark.xy) / 256. + .5) - .5) * 256.; float r = length(m), w = foot * 1.6; float ring = smoothstep(w, 0., abs(r - uMark.z)) * uMark.w; lit = mix(lit, uKey * .2 + vec3(1.6, 1.35, .95) * (.25 + length(uSkyUp)), ring * .8); }
  if (uLineOn > 0.) { vec2 ld = uLine.zw - uLine.xy; vec2 m = fract((p - uLine.xy) / 256. + .5) * 256. - 128.; float L = length(ld) + 1e-4, k = clamp(dot(m, ld) / (L * L), 0., 1.), r = length(m - ld * k), w = max(foot * 1.4, .05); float dash = smoothstep(.0, .1, abs(fract(k * L * .8) - .5) - .12); lit = mix(lit, uKey * .2 + vec3(1.6, 1.35, .95) * (.25 + length(uSkyUp)), smoothstep(w * 1.7, w * .6, r) * dash * uLineOn); }
  if (uWaterView > 0.) { float d = land.a; lit = mix(lit, lit * .35 + mix(vec3(.05, .04, .035), vec3(.03, .50, .66), smoothstep(.30, .92, d)) * (.35 + .65 * smoothstep(.02, .0, abs(fract(d * 6.) - .5) / 6. / max(fwidth(d), .001) * .01)) * (.3 + length(uKey)*.3), uWaterView * .7); }
  float lake = textureLod(uWater, u, 0.).r, deepw = lake - f.r;
  if (deepw > -.05) lit = shore(lit, alb, p, v, deepw, dist, sh, glow);
  float mir = uHeat == 0. || cover == 1. || dist < 25. ? 0. : uHeat * (1. - cover) * smoothstep(.034, .012, v.y + .006 * (vnoise(vec2(p.x + p.y, uTime * 2.) * .7) - .5)) * smoothstep(25., 60., dist) * smoothstep(.12, .04, slope);
  if (mir > .01) lit = mix(lit, skyAt(normalize(vec3(-v.x, .10, -v.z))), mir * .85);
  o = vec4(through(lit, vP), dist);
}`;

export function makeTerrain(gl, U, sim) {
  const f32 = (w, data, ch) => { const t = new THREE.DataTexture(data, w, w, ch === 2 ? THREE.RGFormat : THREE.RGBAFormat, THREE.FloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
  const ground = new Float32Array(N * N * 2), groundTex = f32(N, ground, 2);
  const lakeTex = new THREE.DataTexture(new Uint16Array(64 * 64), 64, 64, THREE.RedFormat, THREE.HalfFloatType); lakeTex.wrapS = lakeTex.wrapT = THREE.RepeatWrapping; lakeTex.minFilter = lakeTex.magFilter = THREE.LinearFilter;
  const land = new Uint8Array(128 * 128 * 4), landTex = new THREE.DataTexture(land, 128, 128); landTex.wrapS = landTex.wrapT = THREE.RepeatWrapping; landTex.minFilter = landTex.magFilter = THREE.LinearFilter;
  const foldRT = target(N, N), smooth32 = gl.extensions.has('OES_texture_float_linear') ? {} : { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const highRT = target(FINE, FINE, { type: THREE.FloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const fineRT = target(FINE, FINE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 8 });
  const shade = [0, 1, 2, 3, 4, 5].map(() => target(SHADE, SHADE, { format: THREE.RGFormat }));
  const glowRT = target(GLOW, GLOW);
  Object.assign(U, { uFine: { value: fineRT.texture }, uShade: { value: null }, uGlow: { value: glowRT.texture }, uLand: { value: landTex }, uSoft: { value: 0.02 }, uWater: { value: lakeTex } });
  const toneRT = target(1024, 1024, { format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 }); draw(gl, pass(NOISE + 'out vec4 o; void main() { o = vec4(pfbm(uv * 5., 5.), pfbm(uv * 23. + .3, 23.), 0., 1.); }', {}), toneRT); U.uTone = { value: toneRT.texture };
  const mFold = pass(FOLD, { uSoftMap: { value: null } }), mHigh = pass(FINER, { uFold: { value: foldRT.texture }, uGround: { value: null }, uGap: { value: new THREE.Vector2(1.8, 3.0) } }), mTilt = pass(TILT, { uHigh: { value: highRT.texture } });
  const softRT = target(N, N, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), combRT = [0, 1].map(() => target(N, N, { type: THREE.FloatType, format: THREE.RGFormat, ...smooth32 }));
  const mSoft = pass(SOFT, { uGround: { value: groundTex } }), mComb = pass(COMB, { uGround: { value: null }, uSoftMap: { value: softRT.texture } });
  mHigh.uniforms.uGround.value = combRT[1].texture; mFold.uniforms.uSoftMap.value = softRT.texture;
  function slopes() { draw(gl, mSoft, softRT); mComb.uniforms.uGround.value = groundTex; draw(gl, mComb, combRT[0]); mComb.uniforms.uGround.value = combRT[0].texture; draw(gl, mComb, combRT[1]); draw(gl, mFold, foldRT); }
  const mFirst = pass(FIRST, { uFine: U.uFine, uStep: { value: new THREE.Vector2() }, uFall: { value: 0 }, uFar: { value: 0 } });
  const mDouble = pass(DOUBLE, { uPrev: { value: null }, uStep: { value: new THREE.Vector2() }, uFall: { value: 0 }, uFar: { value: 0 } });
  const mBlend = pass(BLEND, { uOld: { value: null }, uNew: { value: null }, uK: { value: 1 } });
  const mBounce = pass(BOUNCE, { uFine: U.uFine, uShade: U.uShade, uKeyDir: U.uKeyDir, uKey: U.uKey, uSoft: U.uSoft, uSandB: U.uSandB });

  // the ground you see: a fan of quads spreading from under the camera, evenly fine on screen
  const A = 640, B = 460, pos = new Float32Array((A + 1) * (B + 1) * 2), idx = new Uint32Array(A * B * 6);
  for (let j = 0, k = 0; j <= B; j++) for (let i = 0; i <= A; i++) { pos[k++] = i / A; pos[k++] = j / B; }
  for (let j = 0, k = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.set([a, a + 1, b, a + 1, b + 1, b], k); k += 6; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  Object.assign(U, { uFan: { value: new THREE.Vector4() }, uGrid: { value: A } });
  const [mat, mWhere] = [LAY, WHERE].map((fragmentShader) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms: U, side: THREE.DoubleSide }));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const far = new THREE.Mesh(geo, mWhere), farScene = new THREE.Scene(), mLight = pass(FRAG, U), black = new THREE.Color(0); far.frustumCulled = false; farScene.add(far); let whereRT, litRT;
  Object.assign(U, { uWhere: { value: null }, uLit: { value: null }, uPx: { value: new THREE.Vector2() }, uRay: { value: [0, 1, 2].map(() => new THREE.Vector3()) } });

  const shown = new Float32Array(N * N); // sand surface as displayed: eases toward the sim, wall masonry taken out
  let started = false, row = 0, owed = 0;

  function takeGround(dt) {
    const s = sim(), H = s.H, B2 = s.B, k = started ? 1 - Math.exp(-dt / 2.5) : 1, wall = walls(s);
    for (let i = 0; i < N * N; i++) { const w = wall ? wall[i] : 0, h = H[i] - w; shown[i] += (h - shown[i]) * k; ground[i * 2] = shown[i]; ground[i * 2 + 1] = B2[i] - w; }
    groundTex.needsUpdate = true;
  }
  let masonry = null;
  function walls(s) { if (!s.walls.length) return null; masonry ??= new Float32Array(N * N); masonry.fill(0); for (const w of s.walls) for (const c of w.cells) masonry[c] += w.h; return masonry; }
  function takeLand() {
    const { tam, palm, wet, T, wear, H, B: rock } = sim();
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const i = y * 128 + x, g = (y >> 1) * 64 + (x >> 1), h = rock[y * 2 * 256 + x * 2], gx = x & 1 ? 1 : 63, gy = y & 1 ? 1 : 63, a = (y >> 1) * 64, b = (((y >> 1) + gy) & 63) * 64, c = x >> 1, d = (c + gx) & 63, water = 0.5625 * T[a + c] + 0.1875 * (T[a + d] + T[b + c]) + 0.0625 * T[b + d];
      land[i * 4] = Math.min(255, (tam[i] + palm[i]) * 255); land[i * 4 + 1] = wet[g] * 255; land[i * 4 + 2] = Math.min(255, wear[g] * 40); land[i * 4 + 3] = Math.max(0, Math.min(255, 255 * (1 - (h - water) / 4)));
    }
    for (let i = 0; i < 4096; i++) lakeTex.image.data[i] = THREE.DataUtils.toHalfFloat(T[i]);
    landTex.needsUpdate = lakeTex.needsUpdate = true;
  }
  // ten doublings: a and b take turns, the last goes to one of c, d and e. A finished map is eased in over eight frames, from the one before it, or shadows would move in steps
  const cast = { k: 0, old: 2, now: 3, to: 4, in: 1, dir: new THREE.Vector3(), last: new THREE.Vector3() };
  function shadows(n) { // n more of the eleven passes
    for (; n > 0; n--) shadow();
  }
  function shadow() {
    if (cast.k === 0) cast.dir.copy(U.uKeyDir.value);
    const d = cast.dir, flat = Math.hypot(d.x, d.z) || 1, tan = Math.max(0.012, d.y / flat), ux = d.x / flat, uz = d.z / flat, k = cast.k, s = (N / SHADE) * 2 ** Math.max(0, k - 1), m = k ? mDouble : mFirst, u = m.uniforms, to = k === STEPS ? cast.to : k & 1;
    if (k) u.uPrev.value = shade[1 - (k & 1)].texture; u.uStep.value.set((ux * s) / N, (uz * s) / N); u.uFall.value = s * tan; u.uFar.value = s; draw(gl, m, shade[to]); cast.k++;
    if (k === STEPS) { cast.to = cast.old; cast.old = cast.now; cast.now = to; cast.in = cast.k = 0; }
  }
  function whole() { cast.k = 0; shadows(STEPS + 1); cast.in = 1; U.uShade.value = shade[cast.now].texture; }
  function ease() { if (cast.in >= 1) return; cast.in = Math.min(1, cast.in + 0.125); const u = mBlend.uniforms; u.uOld.value = shade[cast.old].texture; u.uNew.value = shade[cast.now].texture; u.uK.value = cast.in; draw(gl, mBlend, shade[5]); U.uShade.value = shade[5].texture; }
  const finer = (mips) => { fineRT.texture.generateMipmaps = mips; draw(gl, mHigh, highRT); draw(gl, mTilt, fineRT); };

  return {
    mesh, shown, restart() { started = false; },
    resize(w, h) {
      whereRT?.dispose(); litRT?.dispose(); const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; U.uPx.value.set(1 / w, 1 / h);
      whereRT = target(w, h, { ...o, type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: true }); litRT = target(w, h, o); U.uWhere.value = whereRT.texture; U.uLit.value = litRT.texture;
    },
    light(cam) { // shade what this camera sees of the ground
      const e = cam.matrixWorld.elements, t = Math.tan((cam.fov * Math.PI) / 360), r = U.uRay.value; r[0].set(-e[8], -e[9], -e[10]); r[1].set(e[0], e[1], e[2]).multiplyScalar(t * cam.aspect); r[2].set(e[4], e[5], e[6]).multiplyScalar(t);
      gl.setRenderTarget(whereRT); gl.setClearColor(black, 0); gl.clear(true, true, false); gl.render(farScene, cam); draw(gl, mLight, litRT);
    },
    update(dt) {
      owed += dt; if (row === 0 || !started) { takeGround(owed); owed = 0; }
      if (!started) {
        takeLand(); slopes(); highRT.scissorTest = fineRT.scissorTest = false; finer(true); whole(); cast.last.copy(U.uKeyDir.value); glowRT.scissorTest = false; draw(gl, mBounce, glowRT); started = true; return;
      }
      // everything else is spread over eight frames
      if (row === 0) slopes(); else if (row === 4) takeLand();
      strip(highRT, (row * FINE) / 8, ((row + 1) * FINE) / 8); strip(fineRT, (row * FINE) / 8, ((row + 1) * FINE) / 8); finer(row === 7);
      if (cast.last.distanceTo(U.uKeyDir.value) > 0.003) whole(); else { shadows(row < 3 ? 2 : 1); ease(); } cast.last.copy(U.uKeyDir.value); // a quick sun, or the moon taking over, will not wait
      strip(glowRT, (row * GLOW) / 8, ((row + 1) * GLOW) / 8); draw(gl, mBounce, glowRT);
      row = (row + 1) & 7;
    },
    height(x, z) { // bilinear, for placing things and the camera
      const X = ((x - 0.5) % N + N) % N, Y = ((z - 0.5) % N + N) % N, a = X | 0, b = Y | 0, u = X - a, v = Y - b, c = (a + 1) & 255, d = (b + 1) & 255;
      return (shown[b * N + a] * (1 - u) + shown[b * N + c] * u) * (1 - v) + (shown[d * N + a] * (1 - u) + shown[d * N + c] * u) * v;
    },
  };
}
