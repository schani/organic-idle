// The air: colour of sun, sky and stars at any hour.
import * as THREE from 'three';
import { pass, draw, target } from './passes.js';
import { NOISE } from './glsl.js';

const R = 6360, TOP = 6440;
const RAY = [0.0058, 0.0135, 0.0331], MIE = [0.0105, 0.0098, 0.0088], SOOT = [0.0004, 0.0024, 0.0050], OZ = [0.00065, 0.00188, 0.00009];

function depth(x, y, z, dx, dy, dz, n = 14) { // optical depth from a point to the top of the air; null if the ground is in the way
  const b = x * dx + y * dy + z * dz, r2 = x * x + y * y + z * z, g = b * b - r2 + R * R;
  if (g > 0 && b < 0 && r2 > R * R * 1.0000001) { const near = -b - Math.sqrt(g); if (near > 0) return null; }
  const far = -b + Math.sqrt(b * b - r2 + TOP * TOP), s = far / n; let a = 0, m = 0, o = 0;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) * s, h = Math.hypot(x + dx * t, y + dy * t, z + dz * t) - R; a += Math.exp(-h / 8) * s; m += Math.exp(-h / 1.6) * s; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * s; }
  return [a, m, o];
}
const trans = (d, dust) => [0, 1, 2].map((i) => Math.exp(-(RAY[i] * d[0] + (MIE[i] + SOOT[i]) * dust * d[1] + OZ[i] * d[2])));

export function sunColour(e, dust) { const d = depth(0, R + 0.4, 0, Math.cos(e), Math.sin(e), 0, 40); return d ? trans(d, dust) : [0, 0, 0]; }

// sky radiance along one direction, sun at unit strength
export function skyColour(dir, sun, dust, n = 14) {
  const y0 = R + 0.4, b = y0 * dir[1], far = -b + Math.sqrt(Math.max(0, b * b - y0 * y0 + TOP * TOP)), out = [0, 0, 0];
  const mu = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2], pr = 0.0597 * (1 + mu * mu), g = 0.74, pm = 0.0796 * (1 - g * g) / Math.pow(1 + g * g - 2 * g * mu, 1.5);
  let a = 0, m = 0, o = 0, t0 = 0;
  for (let i = 0; i < n; i++) {
    const t1 = far * Math.pow((i + 1) / n, 2), s = t1 - t0, t = (t0 + t1) / 2; t0 = t1;
    const x = dir[0] * t, y = y0 + dir[1] * t, z = dir[2] * t, h = Math.hypot(x, y, z) - R, da = Math.exp(-h / 8) * s, dm = Math.exp(-h / 1.6) * s;
    a += da; m += dm; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * s;
    const l = depth(x, y, z, ...sun, 6), T = trans([a, m, o], dust), L = l ? trans(l, dust) : [0, 0, 0];
    for (let c = 0; c < 3; c++) out[c] += T[c] * ((L[c] * pr + 0.045 * (l ? L[c] + 0.12 * Math.max(0, sun[1] + 0.12) : 0)) * RAY[c] * da + (L[c] * pm + 0.055 * L[c]) * MIE[c] * dust * dm);
  }
  return out;
}

const SKY = /* glsl */ `
out vec4 o; uniform vec3 uDir; uniform float uDust; uniform vec3 uNight; uniform float uVeil; uniform vec3 uVeilCol;
const float R = 6360., TOP = 6440.;
const vec3 RAY = vec3(.0058, .0135, .0331), MIE = vec3(.0105, .0098, .0088), SOOT = vec3(.0004, .0024, .0050), OZ = vec3(.00065, .00188, .00009);
vec3 trans(vec3 d) { return exp(-(RAY * d.x + (MIE + SOOT) * uDust * d.y + OZ * d.z)); }
bool depth(vec3 p, vec3 d, out vec3 q) { float b = dot(p, d), r2 = dot(p, p), g = b * b - r2 + R * R; q = vec3(0.);
  if (g > 0. && b < 0. && -b - sqrt(g) > 0.) return false;
  float far = -b + sqrt(b * b - r2 + TOP * TOP), s = far / 7.;
  for (int i = 0; i < 7; i++) { float h = length(p + d * (float(i) + .5) * s) - R; q += vec3(exp(-h / 8.), exp(-h / 1.6), max(0., 1. - abs(h - 25.) / 15.)) * s; } return true; }
void main() {
  float a = (uv.x - .5) * 6.2831853, e = uv.y * 2. - 1.; e = sign(e) * e * e * 1.5707963;
  vec3 d = vec3(cos(e) * cos(a), sin(max(e, -.0)), cos(e) * sin(a)); if (e < 0.) d = normalize(vec3(cos(a), .0, sin(a)));
  float y0 = R + .4, b = y0 * d.y, far = -b + sqrt(max(0., b * b - y0 * y0 + TOP * TOP)), mu = dot(d, uDir), pr = .0597 * (1. + mu * mu);
  float g = .74, pm = .0796 * (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5), t0 = 0.; vec3 m = vec3(0.), c = vec3(0.);
  for (int i = 0; i < 26; i++) { float t1 = far * pow(float(i + 1) / 26., 2.), s = t1 - t0, t = (t0 + t1) * .5; t0 = t1; vec3 p = vec3(0., y0, 0.) + d * t; float h = length(p) - R;
    vec3 k = vec3(exp(-h / 8.), exp(-h / 1.6), max(0., 1. - abs(h - 25.) / 15.)) * s, q; m += k; vec3 T = trans(m); bool lit = depth(p, uDir, q); vec3 L = lit ? trans(q) : vec3(0.);
    c += T * ((L * pr + .045 * (L + .12 * max(0., uDir.y + .12))) * RAY * k.x + (L * pm + .055 * L) * MIE * uDust * k.y); }
  c = c * 52. + uNight * (.55 + .9 * exp(-max(e, 0.) * 4.));
  c = mix(vec3(dot(c, vec3(.25, .6, .15))), c, 1.28); c = max(c, 0.);
  c = mix(c, uVeilCol * (.7 + .6 * pow(max(mu, 0.), 3.)), uVeil * exp(-max(0., e) * 1.5));
  o = vec4(c, 1.);
}`;

const DOME = NOISE + /* glsl */ `
out vec4 o; uniform sampler2D uSkyMap; uniform mat4 uInv; uniform vec3 uSun; uniform vec3 uDisc; uniform vec3 uMoonDir; uniform float uStars; uniform float uTurn; uniform float uMoonLit; uniform float uCloud;
vec2 skyUV(vec3 d) { float e = asin(clamp(d.y, -1., 1.)) / 1.5707963; return vec2(atan(d.z, d.x) / 6.2831853 + .5, .5 + .5 * sign(e) * sqrt(abs(e))); }
float stars(vec3 d, float n, float thr, out float tint) { vec3 a = abs(d); vec2 p; float f; if (a.x > a.y && a.x > a.z) { p = d.yz / a.x; f = sign(d.x); } else if (a.y > a.z) { p = d.xz / a.y; f = 2. + sign(d.y); } else { p = d.xy / a.z; f = 5. + sign(d.z); }
  p = p * n; vec2 c = floor(p); vec2 h = hash22(c + f * 71.3); float m = hash12(c * 1.7 + f * 13.1); tint = hash12(c + 9.1); vec2 q = p - c - .15 - .7 * h; float w = fwidth(p.x) * .62;
  return m > thr ? pow((m - thr) / (1. - thr), 3.) * exp(-dot(q, q) / (w * w + 1e-7)) : 0.; }
void main() {
  vec4 v = uInv * vec4(uv * 2. - 1., 1., 1.); vec3 d = normalize(v.xyz / v.w);
  vec3 c = texture(uSkyMap, skyUV(d)).rgb;
  float s = dot(d, uSun), up = smoothstep(-.01, .02, d.y);
  c += uDisc * smoothstep(.99990, .99996, s) * up;
  float ct = cos(uTurn), st = sin(uTurn); vec3 q = d; q.xy = mat2(ct, st, -st, ct) * q.xy; q.yz = mat2(.82, .57, -.57, .82) * q.yz;
  if (uStars > .01) {
    float t1, t2, t3, thin = smoothstep(0., .35, d.y);
    float a = stars(q, 30., .955, t1) * 2.6 + stars(q, 80., .90, t2) * .9 + stars(q, 190., .80, t3) * .3;
    float band = exp(-pow(dot(q, normalize(vec3(.35, .42, -.83))) * 4.2, 2.)); vec3 gp = q * 5.; float cl = vnoise(gp.xy * 1.3 + gp.z) * .6 + vnoise(gp.yz * 3.1 - gp.x) * .4, rift = smoothstep(.42, .72, vnoise(gp.zx * 1.7 + 4.) * .6 + vnoise(gp.xy * 5.) * .4);
    vec3 way = mix(vec3(.35, .42, .6), vec3(.75, .6, .48), cl) * band * (.25 + cl * .9) * (1. - .75 * rift * band) * .05;
    c += uStars * thin * (a * mix(vec3(.75, .85, 1.15), vec3(1.15, .92, .72), step(.7, t1)) * .5 + way);
  }
  float m = dot(d, uMoonDir); if (m > .9996) { vec3 r = normalize(cross(uMoonDir, vec3(0, 1, 0))), u = cross(r, uMoonDir); vec2 k = vec2(dot(d, r), dot(d, u)) / .0205; float l = length(k); float disc = smoothstep(1., .94, l); c += disc * uMoonLit * vec3(1., .96, .88) * (.62 + .38 * smoothstep(.3, .62, vnoise(k * 2.2 + 3.) * .7 + vnoise(k * 5.) * .3)); }
  c += uMoonLit * .05 * pow(max(m, 0.), 400.) * vec3(.7, .8, 1.);
  o = vec4(c, 1.);
}`;

export function makeSky(U) {
  const map = target(256, 160, { wrapT: THREE.ClampToEdgeWrapping });
  const mat = pass(SKY, { uDir: { value: new THREE.Vector3() }, uDust: { value: 1 }, uNight: { value: new THREE.Vector3() }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Vector3() } });
  U.uSkyMap = { value: map.texture };
  const dome = pass(DOME, { uSkyMap: U.uSkyMap, uInv: { value: new THREE.Matrix4() }, uSun: U.uSun, uDisc: { value: new THREE.Vector3() }, uMoonDir: U.uMoonDir, uStars: { value: 0 }, uTurn: { value: 0 }, uMoonLit: { value: 0 }, uCloud: { value: 0 } });
  dome.vertexShader = 'precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }'; dome.depthTest = true; dome.depthFunc = THREE.LessEqualDepth;
  return { map, mat, dome, update(gl) { draw(gl, mat, map); } };
}
