// Frogs, heron, owl and lily, ray-marched once into an atlas of normals and masks, then lit live as sprites.
import { program, FULL, target } from './gl.js';

export const ATLAS = { w: 4096, h: 2048, cell: 256, big: 768, yaws: 5, throats: 5, bodies: 3 };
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
vec3 gThroat; float gEye, gMask, gBill;
float frog(vec3 p) {
  float stout = uBody < 0.5 ? 1.0 : 0.0, slim = uBody > 1.5 ? 1.0 : 0.0;
  p.y -= 0.02;
  vec3 s = vec3(p.xy, abs(p.z));
  float w = 1.0 + 0.16 * stout - 0.17 * slim;
  vec3 b = p - vec3(-0.12, 0.285, 0.0); b.xy = rot(-0.42 - 0.10 * slim + 0.10 * stout) * b.xy;
  float d = ell(b, vec3(0.40, 0.215 + 0.025 * stout, 0.255 * w));
  d = smin(d, ell(p - vec3(-0.27, 0.19, 0.0), vec3(0.20, 0.17, 0.225 * w)), 0.12);
  vec3 h = p - vec3(0.235, 0.455, 0.0); h.xy = rot(0.10) * h.xy;
  d = smin(d, ell(h, vec3(0.255, 0.118, 0.225 * w)), 0.10);
  d = smin(d, ell(p - vec3(0.40, 0.43, 0.0), vec3(0.115, 0.075, 0.13 * w)), 0.08);
  // brow and eyes stand proud of the head
  float ex = 0.235, ey = 0.545 + 0.010 * slim, ez = 0.140 * w;
  d = smin(d, length(s - vec3(ex - 0.03, ey - 0.022, ez)) - 0.070, 0.055);
  float eye = length(s - vec3(ex, ey, ez)) - (0.057 + 0.010 * slim);
  // folded hind leg
  float leg = cap(s, vec3(-0.30, 0.17, 0.17 * w), vec3(0.05, 0.245, 0.315 * w), 0.105, 0.072);
  leg = smin(leg, cap(s, vec3(0.05, 0.235, 0.32 * w), vec3(-0.30, 0.055, 0.335 * w), 0.062, 0.036), 0.03);
  leg = smin(leg, cap(s, vec3(-0.30, 0.045, 0.335 * w), vec3(0.03, 0.022, 0.41 * w), 0.032, 0.024), 0.03);
  for (int i = 0; i < 3; i++) { float a = float(i) * 0.36 - 0.12; leg = smin(leg, cap(s, vec3(0.03, 0.020, 0.41 * w), vec3(0.03 + 0.15 * cos(a), 0.014, 0.41 * w + 0.15 * sin(a)), 0.017, 0.011 + 0.010 * slim), 0.02); }
  d = smin(d, leg, 0.045);
  // foreleg, elbows out, toes spread
  float arm = cap(s, vec3(0.13, 0.30, 0.15 * w), vec3(0.10, 0.15, 0.245 * w), 0.062, 0.043);
  arm = smin(arm, cap(s, vec3(0.10, 0.15, 0.245 * w), vec3(0.235, 0.035, 0.20 * w), 0.040, 0.026), 0.025);
  for (int i = 0; i < 3; i++) { float a = float(i) * 0.6 - 0.6; arm = smin(arm, cap(s, vec3(0.235, 0.025, 0.20 * w), vec3(0.235 + 0.095 * cos(a), 0.012, 0.20 * w + 0.095 * sin(a)), 0.014, 0.010 + 0.012 * slim), 0.015); }
  d = smin(d, arm, 0.04);
  float tr = 0.085 + 0.155 * uThroat;
  gThroat = vec3(0.335 + 0.055 * uThroat, 0.355 - 0.045 * uThroat, 0.0);
  float th = ell(p - gThroat, tr * vec3(1.0, 0.86, 1.12));
  gMask = smoothstep(0.035, -0.02, th - d);
  d = smin(d, th, 0.035);
  gEye = smoothstep(0.012, -0.004, eye - d);
  d = min(d, eye);
  d += stout * 0.006 * sin(p.x * 62.0) * sin(p.y * 58.0 + 1.0) * sin(p.z * 60.0) * step(gEye, 0.5) * (1.0 - gMask);
  return d;
}
float heron(vec3 p) {
  float zz = abs(p.z);
  gThroat = vec3(9.0); gMask = 0.0;
  vec3 b = p - vec3(-0.12, 1.10, 0.0); b.xy = rot(uPose == 2 ? 0.10 : -0.28) * b.xy;
  float d = ell(b, vec3(0.43, 0.165, 0.155));
  d = smin(d, ell(b - vec3(-0.40, -0.02, 0.0), vec3(0.28, 0.058, 0.07)), 0.12);
  d = smin(d, ell(b - vec3(-0.10, 0.045, 0.0), vec3(0.40, 0.12, 0.175)), 0.04);
  vec3 hd, bk;
  if (uPose == 0) {          // tall and still
    d = smin(d, bez(p, vec3(0.20, 1.18, 0.0), vec3(0.62, 1.36, 0.0), vec3(0.30, 1.62, 0.0), 0.085, 0.040), 0.08);
    d = smin(d, bez(p, vec3(0.30, 1.62, 0.0), vec3(0.18, 1.78, 0.0), vec3(0.34, 1.94, 0.0), 0.040, 0.036), 0.03);
    hd = vec3(0.41, 1.965, 0.0); bk = vec3(0.86, 1.90, 0.0);
  } else if (uPose == 1) {   // leaning out over the water
    d = smin(d, bez(p, vec3(0.22, 1.14, 0.0), vec3(0.66, 1.10, 0.0), vec3(0.66, 1.36, 0.0), 0.085, 0.042), 0.08);
    d = smin(d, bez(p, vec3(0.66, 1.36, 0.0), vec3(0.66, 1.56, 0.0), vec3(0.88, 1.52, 0.0), 0.042, 0.036), 0.03);
    hd = vec3(0.95, 1.50, 0.0); bk = vec3(1.36, 1.27, 0.0);
  } else {                   // the strike
    d = smin(d, bez(p, vec3(0.22, 1.10, 0.0), vec3(0.62, 1.10, 0.0), vec3(0.84, 0.66, 0.0), 0.085, 0.038), 0.08);
    hd = vec3(0.89, 0.57, 0.0); bk = vec3(1.08, 0.16, 0.0);
  }
  gMask = smoothstep(0.05, -0.22, b.x) * smoothstep(0.075, -0.03, b.y) * 0.9;
  vec3 dir = normalize(bk - hd);
  d = smin(d, cap(p, hd - dir * 0.05, hd + dir * 0.09, 0.056, 0.038), 0.03);
  d = min(d, cap(p, hd + dir * 0.09, bk, 0.027, 0.004));
  if (uPose < 2) d = min(d, cap(p, hd - dir * 0.02 + vec3(0.0, 0.035, 0.0), hd - dir * 0.36 + vec3(0.0, -0.02, 0.0), 0.014, 0.003));
  vec3 hp = p - hd; float al = dot(hp, dir); vec3 side = hp - dir * al;
  gMask = max(gMask, smoothstep(0.012, 0.028, side.y) * smoothstep(0.02, -0.03, al) * step(length(hp), 0.5));
  gBill = smoothstep(0.085, 0.11, al) * step(length(side), 0.05);
  gEye = smoothstep(0.016, 0.008, length(vec3(al - 0.035, side.y - 0.012, 0.0))) * step(length(hp), 0.12);
  float fwd = uPose == 1 ? 0.16 : 0.04;
  float leg = cap(p, vec3(-0.06, 1.0, 0.06), vec3(-0.10 + fwd, 0.55, 0.07), 0.036, 0.018);
  leg = min(leg, cap(p, vec3(-0.10 + fwd, 0.55, 0.07), vec3(-0.02 + fwd, -0.05, 0.07), 0.018, 0.015));
  leg = min(leg, cap(p, vec3(-0.10, 1.0, -0.06), vec3(-0.17 - fwd, 0.55, -0.07), 0.036, 0.018));
  leg = min(leg, cap(p, vec3(-0.17 - fwd, 0.55, -0.07), vec3(-0.12 - fwd, -0.05, -0.07), 0.018, 0.015));
  return min(d, leg);
}
float owl(vec3 p) {
  gThroat = vec3(9.0); gMask = 0.0;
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
  gThroat = vec3(0.0, 0.12, 0.0); gEye = 0.0;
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
    gBill = 0.0; float d0 = map(p); float mask = gMask, eye = gEye, high = uKind == 1 ? gBill : clamp(p.y, 0.0, 1.0); vec3 gt = gThroat;
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    float ao = clamp(0.35 + map(p + n * 0.10) * 4.5 + map(p + n * 0.22) * 1.3, 0.0, 1.0);
    vec3 nv = vec3(dot(n, right), dot(n, up), -dot(n, fwd));
    a0 += vec4(nv.xy * 0.5 + 0.5, mask, 1.0);
    a1 += vec4(ao, eye, high, exp(-3.2 * max(0.0, length(p - gt) - 0.06)) * smoothstep(-0.3, 0.5, dot(n, normalize(gt - p))));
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
    jobs.push([(k % 16) * cell, Math.floor(k / 16) * cell, cell, { uKind: 0, uPose: 0, uYaw: (y / (yaws - 1)) * Math.PI, uThroat: t / (throats - 1), uBody: b, uPitch: 0.34, uScale: 1.12, uLift: 0.20 }]);
  }
  [[1, 0], [1, 1], [1, 2], [2, 0], [3, 0]].forEach(([kind, pose], i) => jobs.push([i * big, 1280, big, { uKind: kind, uPose: pose, uYaw: kind === 1 ? 1.5708 : kind === 2 ? 0.5 : 0.4, uThroat: 0, uBody: 0, uPitch: kind === 3 ? 0.42 : 0.16, uScale: [2.5, 1.3, 1.15][kind - 1], uLift: [0.16, 0.12, 0.28][kind - 1] }]));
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
    big(i) { return [i * big / ATLAS.w, 1280 / ATLAS.h, big / ATLAS.w, big / ATLAS.h]; },
  };
}
