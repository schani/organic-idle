// Frogs, heron, owl and lily, ray-marched once into an atlas of normals and masks, then lit live as sprites.
import { program, FULL, target } from './gl.js';

export const ATLAS = { w: 4096, h: 2560, cell: 256, big: 768, top: 1792, yaws: 5, throats: 4, bodies: 5 };
export const BIG = { heron: 0, stalk: 1, strike: 2, owl: 3, lily: 4 };

const FS = `
in vec2 vUv;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform int uKind, uPose; uniform float uYaw, uThroat, uBody, uPitch, uScale, uLift;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float ell(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float bez(vec3 p, vec3 a, vec3 b, vec3 c, float ra, float rb) {
  float d = 1e9; vec3 q = a;
  for (int i = 1; i <= 7; i++) { float t = float(i) / 7.0; vec3 n = mix(mix(a, b, t), mix(b, c, t), t); d = min(d, cap(p, q, n, mix(ra, rb, t - 0.14), mix(ra, rb, t))); q = n; }
  return d;
}
vec3 gThroat; float gEye, gMask, gMark, gPale;
float line(float d, float w) { return smoothstep(w, w * 0.45, abs(d)); }
float spots(vec3 p, float k) { vec3 q = p * k; return sin(q.x + 1.3 * sin(q.z * 0.7)) * sin(q.y * 1.1 + 0.9 * sin(q.x * 0.6)) * sin(q.z + 1.7); }
// Five builds, one to each voice: tree frog, reed frog, cricket frog, bullfrog, horned toad.
const float WIDE[5] = float[5](0.84, 0.86, 0.80, 1.30, 1.16), TILT[5] = float[5](0.66, 0.16, 0.50, 0.24, 0.44), LONG[5] = float[5](0.34, 0.47, 0.37, 0.44, 0.35), DEEP[5] = float[5](0.185, 0.150, 0.175, 0.250, 0.275);
const float EYE[5] = float[5](0.082, 0.058, 0.060, 0.060, 0.056), LEG[5] = float[5](0.72, 0.78, 0.95, 1.25, 0.95), TOE[5] = float[5](0.024, 0.014, 0.004, 0.008, 0.002), KNEE[5] = float[5](0.02, 0.0, 0.11, 0.03, -0.02);
float frog(vec3 p) {
  int B = int(uBody + 0.5); float w = WIDE[B], T = uThroat;
  p.y -= 0.02;
  vec3 s = vec3(p.xy, abs(p.z));
  float up = TILT[B];
  vec3 b = p - vec3(-0.12, 0.17 + 0.30 * up, 0.0); b.xy = rot(-up) * b.xy;
  float d = ell(b, vec3(LONG[B], DEEP[B], 0.255 * w));
  d = smin(d, ell(p - vec3(-0.27, 0.17, 0.0), vec3(0.20, 0.155, 0.215 * w)), 0.12);
  // head: the snout says as much as the size
  vec2 hc = vec2(-0.12, 0.17 + 0.30 * up) + vec2(cos(up), sin(up)) * (LONG[B] * 0.80) + vec2(0.06, 0.02);
  vec3 h = p - vec3(hc, 0.0);
  vec3 hr = B == 0 ? vec3(0.19, 0.115, 0.185) : B == 1 ? vec3(0.27, 0.095, 0.165) : B == 2 ? vec3(0.27, 0.105, 0.155) : B == 3 ? vec3(0.27, 0.135, 0.315) : vec3(0.19, 0.150, 0.245);
  d = smin(d, ell(h, hr), 0.10);
  float nose = B == 2 ? 0.30 : B == 1 ? 0.25 : B == 4 ? 0.13 : 0.16;
  d = smin(d, ell(h - vec3(nose, -0.015, 0.0), vec3(0.10, B == 2 ? 0.045 : 0.065, hr.z * 0.55)), 0.09);
  float ex = hc.x + 0.02, ey = hc.y + hr.y * 0.72 + 0.012, ez = hr.z * 0.70, er = EYE[B];
  d = smin(d, length(s - vec3(ex - 0.03, ey - 0.022, ez)) - er * 1.18, 0.055);
  if (B == 4) d = smin(d, cap(s, vec3(ex - 0.01, ey + 0.03, ez), vec3(ex - 0.06, ey + 0.17, ez + 0.055), 0.052, 0.006), 0.045);
  float eye = length(s - vec3(ex, ey, ez)) - er;
  // folded hind leg; the cricket frog's knees stand above its back
  float L = LEG[B], kn = KNEE[B];
  float leg = cap(s, vec3(-0.30, 0.17, 0.17 * w), vec3(0.05 - kn, 0.245 + kn * 1.7, 0.315 * w), 0.105 * L, 0.070 * L);
  leg = smin(leg, cap(s, vec3(0.05 - kn, 0.235 + kn * 1.7, 0.32 * w), vec3(-0.30, 0.055, 0.335 * w), 0.062 * L, 0.036 * L), 0.03);
  leg = smin(leg, cap(s, vec3(-0.30, 0.045, 0.335 * w), vec3(0.03, 0.022, 0.41 * w), 0.032 * L, 0.024), 0.03);
  for (int i = 0; i < 3; i++) { float a = float(i) * 0.36 - 0.12; vec3 e = vec3(0.03 + 0.15 * cos(a), 0.014, 0.41 * w + 0.15 * sin(a)); leg = smin(leg, cap(s, vec3(0.03, 0.020, 0.41 * w), e, 0.016, 0.010), 0.02); leg = min(leg, length((s - e) * vec3(1.0, 1.6, 1.0)) - 0.010 - TOE[B]); }
  d = smin(d, leg, 0.045);
  // foreleg, elbows out, toes spread
  float sh = 0.16 + 0.24 * up;
  float arm = cap(s, vec3(0.13, sh + 0.03, 0.15 * w), vec3(0.10, sh * 0.55, 0.245 * w), 0.062 * L, 0.043 * L);
  arm = smin(arm, cap(s, vec3(0.10, sh * 0.55, 0.245 * w), vec3(0.235, 0.035, 0.20 * w), 0.040 * L, 0.026), 0.025);
  for (int i = 0; i < 3; i++) { float a = float(i) * 0.6 - 0.6; vec3 e = vec3(0.235 + 0.095 * cos(a), 0.012, 0.20 * w + 0.095 * sin(a)); arm = smin(arm, cap(s, vec3(0.235, 0.025, 0.20 * w), e, 0.014, 0.010), 0.015); arm = min(arm, length((s - e) * vec3(1.0, 1.6, 1.0)) - 0.010 - TOE[B]); }
  d = smin(d, arm, 0.04);
  // the voice: a balloon, a pair, a bead, a pouch, an apron
  vec3 g = vec3(hc.x + nose * 0.45, hc.y - hr.y * 0.95, 0.0); float th;
  if (B == 0) { float r = 0.070 + 0.185 * T; gThroat = g + vec3(0.05 * T, -0.05 * T, 0.0); th = length(p - gThroat) - r; }
  else if (B == 1) { float r = 0.035 + 0.150 * T; gThroat = vec3(hc.x + 0.02, hc.y - 0.04, hr.z * 0.75 + 0.09 * T); th = length(s - gThroat) - r; gThroat.z *= sign(p.z + 1e-4); }
  else if (B == 2) { float r = 0.060 + 0.115 * T; gThroat = g + vec3(0.04 * T, -0.03 * T, 0.0); th = ell(p - gThroat, r * vec3(1.05, 0.95, 1.05)); }
  else if (B == 3) { float r = 0.105 + 0.115 * T; gThroat = g + vec3(-0.01, -0.03 * T, 0.0); th = ell(p - gThroat, r * vec3(1.05, 0.80, 1.65)); }
  else { float r = 0.085 + 0.165 * T; gThroat = g + vec3(0.03 * T, -0.045 * T, 0.0); th = ell(p - gThroat, r * vec3(0.95, 1.05, 1.20)); }
  gMask = smoothstep(0.035, -0.02, th - d);
  d = smin(d, th, 0.035);
  gEye = smoothstep(0.012, -0.004, eye - d);
  d = min(d, eye);
  // markings: above one half pale, below dark
  float back_ = smoothstep(-0.02, 0.10, b.y), m = 0.0;
  if (B == 0) { m -= back_ * max(line(b.x + 0.02 - abs(b.z) * 1.5, 0.045), line(b.x - 0.10 + abs(b.z) * 1.5, 0.045)) * step(abs(b.z), 0.17); m -= line(p.y - ey + 0.05 + (ex - p.x) * 0.25, 0.030) * step(p.x, ex + 0.16) * step(ex - 0.26, p.x) * step(0.09, s.z); }
  if (B == 1) { m += line(b.y - 0.055 - 0.10 * b.x, 0.030) * step(0.07, s.z); m -= line(b.y + 0.012 - 0.10 * b.x, 0.034) * step(0.09, s.z); }
  if (B == 2) { m -= smoothstep(0.02, -0.02, leg - 0.004) * smoothstep(0.1, 0.6, sin((p.x + p.y * 0.6) * 46.0)); m -= back_ * smoothstep(0.02, -0.02, abs(h.z) - 0.13 * smoothstep(-0.22, 0.06, h.x)) * step(h.x, 0.05) * step(-0.24, h.x); m += back_ * line(p.z, 0.022) * step(p.x, hc.x - 0.1); }
  if (B == 3) { m -= smoothstep(0.22, 0.45, spots(p + 0.3, 15.0)) * smoothstep(0.10, 0.20, p.y); m += line(h.y + 0.035 + 0.12 * h.x * h.x, 0.016) * step(-0.02, h.x); m -= smoothstep(0.012, -0.006, abs(length(s.xy - vec2(hc.x - 0.14, hc.y - 0.01)) - 0.052) - 0.006) * step(0.2, s.z); }
  if (B == 4) { m += back_ * line(p.z, 0.026) ; m -= smoothstep(0.18, 0.40, spots(p, 21.0)) * back_; }
  gMark = 0.5 + 0.5 * clamp(m, -1.0, 1.0) * (1.0 - gMask) * (1.0 - gEye);
  float rough = B == 4 ? 0.010 : B == 2 ? 0.005 : B == 3 ? 0.003 : 0.0;
  d -= rough * smoothstep(0.1, 0.7, sin(p.x * 58.0) * sin(p.y * 55.0 + 1.0) * sin(p.z * 57.0)) * step(gEye, 0.5) * (1.0 - gMask);
  return d;
}
// Rows of feathers: bright at the edge, dark at the root.
float shingle(vec2 q) { q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - vec2(0.5, 0.0); float r = length(f * vec2(1.1, 1.0)); return smoothstep(0.98, 0.62, r) * (0.35 + 0.65 * smoothstep(0.30, 0.66, r)); }
float heron(vec3 p) {
  gThroat = vec3(9.0); gMask = 0.0; gPale = 0.0; gMark = 0.5; gEye = 0.0;
  float bow = uPose == 2 ? 0.06 : uPose == 1 ? -0.20 : -0.42;
  vec3 b = p - vec3(-0.12, 1.08, 0.0); b.xy = rot(bow) * b.xy; vec3 sb = vec3(b.xy, abs(b.z));
  float trunk = ell(b, vec3(0.38, 0.150, 0.125));
  trunk = smin(trunk, ell(b - vec3(0.24, 0.02, 0.0), vec3(0.15, 0.120, 0.095)), 0.08);
  float tail = ell(b - vec3(-0.44, -0.045, 0.0), vec3(0.17, 0.030, 0.050));
  // the folded wing ends in a point below the tail
  vec3 q = sb - vec3(-0.12, 0.028, 0.095); q.y += 0.38 * q.x * q.x;
  float wing = ell(q, vec3(0.43, 0.128 * (1.0 - 0.45 * smoothstep(0.0, -0.40, q.x)), 0.060));
  float d = min(smin(trunk, tail, 0.06), wing);
  float isWing = smoothstep(0.012, -0.004, wing - min(trunk, tail));
  vec3 n0, n1, n2, n3, n4, hd, bk;
  if (uPose == 0) { n0 = vec3(0.17, 1.22, 0.0); n1 = vec3(0.52, 1.30, 0.0); n2 = vec3(0.29, 1.56, 0.0); n3 = vec3(0.17, 1.80, 0.0); n4 = vec3(0.32, 1.945, 0.0); hd = vec3(0.385, 1.965, 0.0); bk = vec3(0.86, 1.915, 0.0); }
  else if (uPose == 1) { n0 = vec3(0.20, 1.16, 0.0); n1 = vec3(0.62, 1.06, 0.0); n2 = vec3(0.64, 1.34, 0.0); n3 = vec3(0.64, 1.58, 0.0); n4 = vec3(0.86, 1.545, 0.0); hd = vec3(0.925, 1.52, 0.0); bk = vec3(1.36, 1.30, 0.0); }
  else { n0 = vec3(0.24, 1.08, 0.0); n1 = vec3(0.56, 1.10, 0.0); n2 = vec3(0.72, 0.90, 0.0); n3 = vec3(0.84, 0.76, 0.0); n4 = vec3(0.86, 0.62, 0.0); hd = vec3(0.89, 0.55, 0.0); bk = vec3(1.08, 0.12, 0.0); }
  float neck = min(bez(p, n0, n1, n2, 0.080, 0.036), bez(p, n2, n3, n4, 0.036, 0.034));
  gPale = smoothstep(0.02, -0.02, neck - min(d, 0.5));
  d = smin(d, neck, 0.05);
  // plumes hang from the breast
  for (int i = 0; i < 5; i++) { float k = float(i); vec3 a = n0 + vec3(0.10 - 0.035 * k, 0.03 - 0.035 * k, 0.03 * sin(k * 2.4)); float pl = cap(p, a, a + vec3(-0.05 + 0.035 * k * 0.4, -0.25 + 0.02 * k, 0.0), 0.014, 0.002); gPale = max(gPale, step(pl, d)); d = min(d, pl); }
  // front of the neck: two broken dark lines
  vec2 along = p.xy * 34.0; float streak = smoothstep(0.012, 0.004, abs(abs(p.z) - 0.014)) * smoothstep(-0.2, 0.5, sin(along.y + along.x * 0.7)) * step(0.0, dot(p.xy - (n0.xy + n2.xy) * 0.5, vec2(0.8, 0.1)) + 0.20);
  vec3 dir = normalize(bk - hd), hp = p - hd; float al = dot(hp, dir); vec3 side = hp - dir * al;
  float head = cap(p, hd - dir * 0.055, hd + dir * 0.075, 0.050, 0.032);
  gPale = max(gPale, step(head, d)); d = smin(d, head, 0.025);
  float bill = cap(vec3(p.xy, p.z * 1.25), hd + dir * 0.07, bk, 0.026, 0.003);
  float isBill = smoothstep(0.004, -0.004, bill - d) * step(0.085, al); d = min(d, bill);
  float crest = 9.0; if (uPose < 2) for (int i = 0; i < 2; i++) crest = min(crest, bez(p, hd + vec3(-0.01, 0.030, 0.0), hd - dir * 0.20 + vec3(0.0, 0.035 - 0.02 * float(i), 0.0), hd - dir * (0.36 - 0.07 * float(i)) + vec3(0.0, -0.075 - 0.035 * float(i), 0.0), 0.013, 0.002));
  float isCrest = step(crest, d); d = min(d, crest);
  float brow = smoothstep(0.012, 0.022, side.y) * smoothstep(0.036, 0.026, side.y) * smoothstep(0.045, 0.0, al) * step(-0.11, al) * step(head, d + 0.004);
  // markings
  float flight = smoothstep(0.02, -0.05, q.y + 0.03 + 0.10 * q.x);
  float feathers = mix(shingle(vec2(q.x * 15.0 + 20.0, q.y * 20.0 + 20.0)), 0.55 + 0.45 * sin((q.y + 0.22 * q.x) * 150.0), flight);
  gMark = mix(0.62, feathers, isWing);
  gMark = mix(gMark, 0.62 + 0.25 * sin((p.x * 0.5 + p.y) * 90.0 + sin(p.y * 40.0)), gPale);
  gMask = max(isWing * flight * smoothstep(0.05, -0.25, q.x) * 0.85, smoothstep(0.055, 0.03, length((q.xy - vec2(0.34, 0.02)) * vec2(0.55, 1.0))) * isWing);
  gMask = max(gMask, max(max(brow, isCrest), streak * gPale));
  gPale = max(gPale, isWing * line(q.y - 0.045 - 0.15 * q.x, 0.012) * step(q.x, 0.2) * 0.6);
  gEye = max(isBill * 0.5, smoothstep(0.013, 0.007, length(vec2(al - 0.030, side.y - 0.010))) * step(length(hp), 0.12));
  float fwd = uPose == 1 ? 0.17 : 0.04, K = 1e9;
  vec3 knee1 = vec3(-0.13 + fwd, 0.52, 0.055), foot1 = vec3(-0.03 + fwd, -0.06, 0.055), knee2 = vec3(-0.19 - fwd, 0.54, -0.055), foot2 = vec3(-0.11 - fwd, -0.06, -0.055);
  float thigh = smin(cap(p, vec3(-0.07, 0.99, 0.05), mix(vec3(-0.07, 0.99, 0.05), knee1, 0.45), 0.055, 0.016), cap(p, vec3(-0.10, 0.99, -0.05), mix(vec3(-0.10, 0.99, -0.05), knee2, 0.45), 0.055, 0.016), 0.02);
  gPale = max(gPale, 0.45 * step(thigh, d)); d = smin(d, thigh, 0.04);
  K = min(cap(p, vec3(-0.07, 0.95, 0.05), knee1, 0.017, 0.010), cap(p, knee1, foot1, 0.013, 0.010));
  K = min(K, min(cap(p, vec3(-0.10, 0.95, -0.05), knee2, 0.017, 0.010), cap(p, knee2, foot2, 0.013, 0.010)));
  K = min(K, min(length(p - knee1), length(p - knee2)) - 0.018);
  if (K < d) { gMask = 0.55; gPale = 0.0; gMark = 0.5; }
  return min(d, K);
}
float owl(vec3 p) {
  gThroat = vec3(9.0); gMask = 0.0; gMark = 0.35 + 0.65 * shingle(vec2(atan(p.z, p.x) * 7.0 + 30.0, 30.0 - p.y * 17.0));
  vec3 s = vec3(p.xy, abs(p.z));
  float d = ell(p - vec3(0.0, 0.42, 0.0), vec3(0.22, 0.36, 0.25));
  d = smin(d, ell(p - vec3(0.02, 0.82, 0.0), vec3(0.20, 0.185, 0.235)), 0.08);
  d = smin(d, cap(s, vec3(0.05, 0.93, 0.13), vec3(0.02, 1.08, 0.19), 0.045, 0.008), 0.05);
  d = smin(d, ell(p - vec3(-0.12, 0.12, 0.0), vec3(0.08, 0.26, 0.10)), 0.05);
  float eye = length(s - vec3(0.185, 0.835, 0.088)) - 0.052;
  gEye = smoothstep(0.01, -0.004, eye - d);
  d = min(d, eye);
  d = min(d, cap(p, vec3(0.19, 0.78, 0.0), vec3(0.24, 0.72, 0.0), 0.022, 0.006));
  return min(d, cap(p, vec3(0.0, 0.06, -0.5), vec3(0.0, 0.05, 0.5), 0.035, 0.035));
}
float lily(vec3 p) {
  gThroat = vec3(0.0, 0.12, 0.0); gEye = 0.0; gMark = 0.5;
  float d = 1e9, a = atan(p.z, p.x), r = length(p.xz);
  for (int k = 0; k < 3; k++) {
    float n = 9.0 - float(k), off = float(k) * 0.35, sec = 6.28318 / n;
    float an = mod(a + off, sec) - sec * 0.5;
    vec3 q = vec3(cos(an) * r, p.y, sin(an) * r);
    float open = mix(0.52, 1.15, float(k) / 2.0);
    q.xy = rot(-open) * q.xy;
    float len = 0.44 - 0.06 * float(k);
    q.x -= len * 0.5;
    q.y += 0.35 * (q.x * q.x) - 0.045;
    float pet = ell(q, vec3(len * 0.54, 0.020, 0.105 * (1.0 - 0.10 * float(k))));
    d = smin(d, pet, 0.012);
  }
  float core = length(p - vec3(0.0, 0.10, 0.0)) - 0.085;
  gMask = smoothstep(0.02, -0.01, core - d);
  return min(d, core);
}
float map(vec3 p) { return uKind == 0 ? frog(p) : uKind == 1 ? heron(p) : uKind == 2 ? owl(p) : lily(p); }
void main() {
  vec4 a0 = vec4(0.0), a1 = vec4(0.0);
  float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
  vec3 right = vec3(-sy, 0.0, cy), fwd = -vec3(cp * cy, sp, cp * sy), up = cross(fwd, right) * -1.0;
  up = normalize(cross(right, fwd)); if (up.y < 0.0) up = -up;
  const int N = 3;
  for (int j = 0; j < N * N; j++) {
    vec2 off = (vec2(float(j % N), float(j / N)) + 0.5) / float(N) - 0.5;
    vec2 uv = vUv + off * fwidth(vUv);
    vec3 o = right * (uv.x - 0.5) * uScale + up * (uv.y * uScale - uLift) - fwd * 3.0;
    float t = 1.0; bool hit = false;
    for (int i = 0; i < 70; i++) { float d = map(o + fwd * t); if (d < 0.0015) { hit = true; break; } t += d * 0.85; if (t > 5.5) break; }
    if (!hit) continue;
    vec3 p = o + fwd * t; vec2 e = vec2(0.0025, -0.0025);
    map(p); float mask = gMask, eye = gEye, mark = gMark, pale = gPale; vec3 gt = gThroat;
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    float ao = clamp(0.35 + map(p + n * 0.10) * 4.5 + map(p + n * 0.22) * 1.3, 0.0, 1.0);
    vec3 nv = vec3(dot(n, right), dot(n, up), -dot(n, fwd));
    a0 += vec4(nv.xy * 0.5 + 0.5, mask, 1.0);
    a1 += vec4(ao, eye, mark, uKind == 1 ? pale : exp(-3.2 * max(0.0, length(p - gt) - 0.06)) * smoothstep(-0.3, 0.5, dot(n, normalize(gt - p))));
  }
  o0 = a0 / float(N * N); o1 = a1 / float(N * N);
}`;

export function makeFigures(gl) {
  const n0 = target(gl, ATLAS.w, ATLAS.h, { format: gl.RGBA8, mips: true, fbo: false });
  const n1 = target(gl, ATLAS.w, ATLAS.h, { format: gl.RGBA8, mips: true, fbo: false });
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, n0.tex, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, n1.tex, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  const prog = program(gl, FULL, FS), jobs = [];
  const { cell, big, yaws, throats, bodies } = ATLAS;
  for (let b = 0; b < bodies; b++) for (let t = 0; t < throats; t++) for (let y = 0; y < yaws; y++) {
    const k = b * throats * yaws + t * yaws + y;
    jobs.push([(k % 16) * cell, Math.floor(k / 16) * cell, cell, { uKind: 0, uPose: 0, uYaw: (y / (yaws - 1)) * Math.PI, uThroat: t / (throats - 1), uBody: b, uPitch: 0.34, uScale: 1.24, uLift: 0.18 }]);
  }
  [[1, 0], [1, 1], [1, 2], [2, 0], [3, 0]].forEach(([kind, pose], i) => jobs.push([i * big, ATLAS.top, big, { uKind: kind, uPose: pose, uYaw: kind === 1 ? 1.35 : kind === 2 ? 0.5 : 0.4, uThroat: 0, uBody: 0, uPitch: kind === 3 ? 0.42 : 0.16, uScale: [2.5, 1.3, 1.15][kind - 1], uLift: [0.16, 0.12, 0.28][kind - 1] }]));
  let done = false;
  return {
    n0, n1,
    get ready() { return done; },
    // A few cells per frame, so loading never stalls the page.
    bake(count) {
      if (done) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.disable(gl.BLEND);
      while (count-- > 0 && jobs.length) { const [x, y, s, u] = jobs.pop(); gl.viewport(x, y, s, s); prog.use(u); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (!jobs.length) { done = true; n0.mip(); n1.mip(); }
    },
    frog(body, throat, yaw) { const k = body * throats * yaws + throat * yaws + yaw; return [(k % 16) * cell / ATLAS.w, Math.floor(k / 16) * cell / ATLAS.h, cell / ATLAS.w, cell / ATLAS.h]; },
    big(i) { return [i * big / ATLAS.w, ATLAS.top / ATLAS.h, big / ATLAS.w, big / ATLAS.h]; },
  };
}
