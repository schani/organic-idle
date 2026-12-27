// The far side of the water: sky, moon, stars or roof, mist and four painted layers, on one plane.
import { makeRng } from '../../shared/rng.js';
import { program, FULL, target } from './gl.js';
import { PAINT, BACK } from './paint.js';

export { BACK };

// Tileable value noise: r fbm, g finer fbm, b a second fbm, a white.
export function noiseTexture(gl, n = 512) {
  const rng = makeRng(77), data = new Uint8Array(n * n * 4);
  const field = (oct, base) => {
    const out = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const c = base << o, g = new Float32Array(c * c).map(() => rng.next());
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const fx = x / n * c, fy = y / n * c, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), jx = (ix + 1) % c, jy = (iy + 1) % c;
        out[y * n + x] += amp * ((g[iy * c + ix] * (1 - a) + g[iy * c + jx] * a) * (1 - b) + (g[jy * c + ix] * (1 - a) + g[jy * c + jx] * a) * b);
      }
      tot += amp; amp *= 0.55;
    }
    return out.map((v) => v / tot);
  };
  const a = field(6, 4), b = field(5, 16), c = field(6, 4);
  for (let i = 0; i < n * n; i++) { data[i * 4] = a[i] * 255; data[i * 4 + 1] = b[i] * 255; data[i * 4 + 2] = c[i] * 255; data[i * 4 + 3] = rng.next() * 255; }
  const t = target(gl, n, n, { format: gl.RGBA8, mips: true, wrap: gl.REPEAT, data, fbo: false });
  t.mip();
  return t;
}

export const SKY = `
uniform sampler2D uTrees, uNoise;
uniform vec3 uTop, uLow, uMist, uWarm, uAmb_;
#ifndef LIT
uniform vec3 uTree, uMoonCol, uFogCol;
#endif
uniform vec4 uMoon;      // x, y on the plane, radius, phase
uniform vec4 uAir;       // stars, cloud, mist, time
uniform float uGlow, uSun;     // moonlight, daylight
uniform vec4 uSky;       // land, aurora, glow-worms, guano
const vec4 BOX = vec4(${BACK.x0.toFixed(1)}, 0.0, ${(BACK.x1 - BACK.x0).toFixed(1)}, ${BACK.trees.toFixed(1)});
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 moonDisc(vec2 d, float px) {
  float r = length(d) / uMoon.z;
  float edge = 1.0 - smoothstep(1.0 - px / uMoon.z, 1.0 + px / uMoon.z, r);
  if (edge <= 0.0) return vec3(0.0);
  vec2 q = d / uMoon.z;
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
  float a = (uMoon.w - 0.5) * 6.2832;                           // 0 at full
  float lit = smoothstep(-0.06, 0.20, dot(n, vec3(sin(a), 0.08, cos(a))));
  vec4 m = texture(uNoise, q * 0.16 + 0.31);
  float maria = smoothstep(0.46, 0.62, m.r * 0.75 + m.g * 0.28);
  float shade = 0.48 + 0.52 * maria + 0.12 * (m.g - 0.5);
  return uMoonCol * edge * (lit * pow(shade, 1.5) * 1.12 * mix(0.75, 1.0, n.z) + 0.02);
}
vec3 veil(float x) { return uFogCol * (0.62 + 0.62 * texture(uNoise, vec2(x * 0.02 - uAir.w * 0.0021, 0.3)).r) + uMoonCol * uGlow * 0.030 * exp(-abs(x - uMoon.x) * 0.22); }
// Curtains of light: rays that stand on a wandering hem, green below, violet above.
vec3 aurora(vec2 p, float t) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float k = float(i), w = texture(uNoise, vec2(p.x * 0.013 + k * 0.31 + t * 0.0011, k * 0.23 + t * 0.0007)).r, w2 = texture(uNoise, vec2(p.x * 0.05 - t * 0.003, k * 0.4)).b;
    float hem = 2.2 + 1.9 * k + 6.5 * (w - 0.42) + 1.2 * (w2 - 0.5), y = p.y - hem;
    float rays = texture(uNoise, vec2(p.x * 0.11 + y * 0.012 + w * 2.0 + t * 0.006 * (1.0 + k), 0.17 * k + t * 0.004)).g; rays = 0.25 + 1.5 * smoothstep(0.32, 0.72, rays);
    float gap = smoothstep(0.36, 0.56, texture(uNoise, vec2(p.x * 0.021 - t * 0.0035 + k * 0.5, 0.6)).r);
    float lum = smoothstep(-0.18, 0.12, y) * exp(-max(0.0, y) * (0.42 - 0.06 * k)) * rays * gap;
    c += lum * mix(vec3(0.10, 0.95, 0.42), vec3(0.62, 0.16, 0.85), smoothstep(0.6, 4.6, y)) * (1.0 - 0.18 * k);
  }
  return c;
}
// Larvae on the roof, each with its hanging threads.
vec3 worms(vec2 p, float px, float t) {
  vec3 c = vec3(0.0); float many = uSky.z;
  float zone = smoothstep(3.0, 7.0, p.y + 5.0 * (texture(uNoise, p * 0.021 + 0.7).r - 0.5)) * smoothstep(0.42, 0.60, texture(uNoise, p * vec2(0.034, 0.05) + 0.2).r + 0.06 * many);
  if (zone <= 0.0) return c;
  for (int i = 0; i < 2; i++) {
    float g = i == 0 ? 3.1 : 5.3; vec2 q = p * g + float(i) * 17.3, id = floor(q), f = fract(q) - 0.5; float k = hash(id), k2 = hash(id + 5.1);
    if (k > zone * (0.30 + 0.65 * many)) continue; float mag = 0.25 + 2.2 * k2 * k2 * k2;
    vec2 o = (vec2(k2, hash(id + 2.7)) - 0.5) * 0.6; float s = max(px * g * 0.8, 0.045), tw = 0.8 + 0.2 * sin(t * (0.4 + k2) + k * 60.0);
    c += vec3(0.16, 0.95, 0.78) * tw * mag * (i == 0 ? 1.25 : 0.7) * (exp(-dot(f - o, f - o) / (s * s)) * min(1.0, 0.0030 / (s * s) + 0.25) + 0.030 * exp(-dot(f - o, f - o) * 14.0));
    float thread = smoothstep(max(px * g, 0.012) * 1.4, 0.0, abs(f.x - o.x)) * smoothstep(0.0, -0.05, f.y - o.y) * smoothstep(-0.5, -0.1, f.y - o.y); c += vec3(0.10, 0.42, 0.40) * thread * 0.22 * min(1.0, 0.02 / px);
  }
  return c;
}
vec3 cavern(vec2 p, float px, float sharp) {
  float t = uAir.w; vec2 uv = (p - BOX.xy) / BOX.zw;
  uv.y = 1.0 - abs(uv.y - 1.0); vec4 tr = textureLod(uTrees, uv, sharp), n = texture(uNoise, p * vec2(0.11, 0.05)), m = texture(uNoise, p * vec2(0.45, 0.12));
  vec3 lum = uAmb_ * (0.6 + 0.8 * uSky.z) , stone = vec3(0.95, 0.88, 0.74);
  // daylight comes in by one hole, high on the left
  float cx = p.x - (3.6 + (9.0 - p.y) * 0.42), wd = 0.75 + (9.0 - p.y) * 0.12, beam = exp(-cx * cx / (wd * wd)) * uSun * smoothstep(12.5, 8.0, p.y);
  float spill = uSun * exp(-pow((p.x - 6.0) * 0.17, 2.0)) * exp(-p.y * 0.12);
  vec3 col = mix(uLow, uTop, clamp(p.y / 7.0, 0.0, 1.0)) * (0.6 + 0.8 * n.r);
  float a = tr.r; col = mix(col, stone * lum * (0.030 + 0.62 * pow(smoothstep(0.3, 1.0, a), 1.6) * (0.4 + m.g)) + stone * spill * 0.10 * a + uMist * 0.35, smoothstep(0.05, 0.28, a) * 0.92);
  float haze = 0.5 + 0.7 * texture(uNoise, vec2(p.x * 0.02 - t * 0.0016, 0.3 + p.y * 0.03)).r;
  col = mix(col, uMist * haze, 0.35 * exp(-p.y * 0.35));
  a = tr.g; col = mix(col, stone * lum * (0.020 + 0.60 * smoothstep(0.3, 1.0, a) * (0.35 + m.g)) + stone * spill * 0.16 * a, smoothstep(0.05, 0.28, a) * 0.97);
  col += vec3(0.86, 0.98, 0.72) * beam * (0.16 + 0.16 * texture(uNoise, vec2(p.x * 0.10 + t * 0.002, p.y * 0.03 - t * 0.004)).g);
  col += worms(p, px, t) * (1.0 - 0.75 * smoothstep(0.05, 0.3, tr.b));
  a = tr.b; col = mix(col, stone * lum * (0.010 + 0.22 * smoothstep(0.3, 1.0, a) * (0.3 + m.g)), smoothstep(0.05, 0.28, a) * 0.985);
  if (tr.b > 0.05) col += worms(p + 31.7, px, t) * smoothstep(0.05, 0.3, tr.b) * 0.8;
  a = tr.a; col = mix(col, stone * lum * (0.02 + 0.22 * smoothstep(0.3, 1.0, a)) + stone * spill * 0.12, smoothstep(0.05, 0.28, a) * 0.95);
  return col + uFogCol * 0.35 * exp(-p.y / 0.35);
}
vec3 backdrop(vec2 p, float px, float sharp) {
  if (uSky.x > 1.5) return cavern(p, px, sharp);
  float h = clamp(p.y / 9.5, 0.0, 1.4);
  vec3 col = mix(uLow, uTop, 1.0 - exp(-2.6 * h * h - 0.55 * h));
  float t = uAir.w;
  // washes: slow broad unevenness of a brushed ground
  vec4 n1 = texture(uNoise, p * vec2(0.021, 0.05) + vec2(t * 0.0006, 0.0));
  vec4 n2 = texture(uNoise, p * vec2(0.05, 0.19) + vec2(t * 0.0011, 0.13) + n1.rb * 0.12);
  col *= 0.86 + 0.28 * n1.r + 0.10 * (n2.g - 0.5);
  vec2 d = p - uMoon.xy;
  float r2 = dot(d, d);
  float cloud = smoothstep(0.62 - 0.3 * uAir.y, 0.9 - 0.2 * uAir.y, n2.r * 0.72 + n1.b * 0.45) * smoothstep(1.6, 4.5, p.y);
  float near = exp(-r2 * 0.09), close = exp(-r2 * 0.9);
  // stars fade near the moon and low down
  if (uAir.x > 0.01) {
    vec2 g = p * 2.7, id = floor(g), f = fract(g) - 0.5;
    float k = hash(id), k2 = hash(id + 7.7);
    vec2 o = (vec2(k2, hash(id + 3.1)) - 0.5) * 0.7;
    float s = max(px * 2.7 * 0.9, 0.014) , mag = pow(k, 14.0) * 0.55 + pow(k2, 70.0) * 4.0;
    float tw = 0.75 + 0.25 * sin(t * (1.0 + 3.0 * k2) + k * 40.0);
    float star = exp(-dot(f - o, f - o) / (s * s)) * mag * tw * min(1.0, 0.0006 / (s * s) + 0.35);
    float band = smoothstep(0.5, 0.0, abs((p.y - 7.6) - (p.x - 9.0) * 0.34) / 3.2);
    float dust = band * (0.30 + 1.3 * smoothstep(0.40, 0.72, n1.b) - 0.5 * smoothstep(0.55, 0.75, n2.g)) * 0.085;
    col += (star * mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.66), hash(id + 1.9)) + dust * vec3(0.6, 0.8, 0.9)) * uAir.x * smoothstep(1.5, 5.0, p.y) * (1.0 - near) * (1.0 - cloud);
  }
  vec3 silver = uMoonCol * vec3(0.72, 0.95, 1.0);
  col += silver * uGlow * (0.030 * near * (0.6 + 0.8 * n1.r) + 0.075 * close + 0.16 * exp(-r2 * 5.0));
  if (uSky.y > 0.01) col += aurora(p, t) * uSky.y * 0.62 * (1.0 - 0.5 * cloud);
  col += moonDisc(d, px) * (1.0 - 0.82 * cloud) * smoothstep(0.0, 0.05, uGlow + 0.02);
  // clouds: dark bodies, lit rims towards the moon
  col = mix(col, mix(uLow * 0.62, uTop * 0.9 + uLow * 0.12, 0.45) + silver * uGlow * (0.05 * near + 0.16 * close), cloud * 0.72);
  // trees, far to near, each standing in the mist of the one behind
  vec2 uv = (p - BOX.xy) / BOX.zw;
  if (uv.y < 1.0 && uSky.x > 0.5) {
    // snow peaks, a moraine, wind-bent pines: each layer carries its own light and shade
    vec4 tr = textureLod(uTrees, uv, sharp); float lit = uGlow * (0.45 + 0.55 * exp(-abs(d.x) * 0.12)), roll = texture(uNoise, vec2(p.x * 0.018 - t * 0.0021, 0.3 + p.y * 0.02)).r;
    vec3 sky_ = uAmb_ * 0.62, mist = uMist * (0.72 + 0.6 * roll), au = vec3(0.08, 0.55, 0.32) * uSky.y; float s1 = smoothstep(0.32, 1.0, tr.r), s2 = smoothstep(0.32, 1.0, tr.g), s4 = smoothstep(0.32, 1.0, tr.a);
    vec3 c = mix(uTree * 0.8, sky_ + silver * lit * 0.42 + au * 0.30, s1); col = mix(col, mix(c, mist, 0.16 + 0.5 * uAir.z), smoothstep(0.05, 0.25, tr.r));
    col = mix(col, mist, (0.35 + 0.8 * uAir.z) * exp(-max(0.0, p.y - 0.8) * 1.3) * (0.3 + roll));
    c = mix(uTree * 0.42, sky_ * 0.85 + silver * lit * 0.24 + au * 0.22, s2 * 0.85); col = mix(col, mix(c, mist, 0.06 + 0.25 * uAir.z), smoothstep(0.05, 0.25, tr.g));
    col = mix(col, uTree * 0.22 + au * 0.02, tr.b * 0.98);
    c = mix(uTree * 0.30, sky_ * 0.95 + silver * lit * 0.22, s4); col = mix(col, c, smoothstep(0.05, 0.25, tr.a));
    col = mix(col, veil(p.x), 0.8 * exp(-p.y / (0.06 + 0.9 * roll * roll)));
  } else if (uv.y < 1.0) {
    float lod = sharp;
    vec4 tr = textureLod(uTrees, uv, lod);
    tr.b = textureLod(uTrees, uv + vec2(0.0004 * sin(t * 0.5 + p.x * 0.8 + p.y) * uv.y, 0.0), lod).b;
    float lit = uGlow * exp(-abs(d.x) * 0.22);
    float roll = texture(uNoise, vec2(p.x * 0.018 - t * 0.0021, 0.3 + p.y * 0.02)).r;
    float roll2 = texture(uNoise, vec2(p.x * 0.03 + t * 0.0032, 0.7 + p.y * 0.03)).b;
    vec3 mist = uMist * (0.72 + 0.6 * roll) + silver * lit * 0.05;
    float m0 = uAir.z;
    col = mix(col, mix(uTree * 0.8, mist, clamp(0.66 + 0.25 * m0, 0.0, 0.94)), tr.r * 0.94);
    col = mix(col, mist, (0.55 + 0.4 * m0) * exp(-max(0.0, p.y - 0.6) * (1.5 - 0.6 * m0)) * (0.35 + 1.1 * roll));
    vec3 c1 = mix(uTree, mist, clamp(0.30 + 0.35 * m0, 0.0, 0.9) + 0.25 * exp(-p.y * 1.1));
    c1 += silver * lit * 0.018 * smoothstep(1.4, 3.6, p.y);
    col = mix(col, c1, tr.g * 0.97);
    col = mix(col, mist, clamp((0.62 + 0.5 * m0) * exp(-max(0.0, p.y - 0.25) * (2.6 - 1.2 * m0)) * (0.15 + 1.35 * roll2), 0.0, 0.92));
    vec3 c2 = mix(uTree * 0.55, mist, clamp(0.02 + 0.13 * m0 * m0 * 2.0, 0.0, 0.85) + 0.12 * exp(-p.y * 1.7));
    col = mix(col, c2, tr.b * 0.985);
    col = mix(col, mist, clamp((0.30 + 0.5 * m0) * exp(-max(0.0, p.y - 0.12) * 4.5) * (0.1 + 1.3 * roll), 0.0, 0.85));
    col = mix(col, mix(uTree * 0.55, mist, 0.10 + 0.35 * m0), tr.a * 0.96);
    // the feet of everything stand in the mist that lies on the water
    col = mix(col, veil(p.x), exp(-p.y / (0.10 + 1.7 * roll2 * roll2)));
  }
  return col;
}`;

export function makeBackdrop(gl) {
  const w = 4096, h = 800, painted = {};
  const noise = noiseTexture(gl), rt = target(gl, 1536, 512, { mips: 5 });
  const prog = program(gl, FULL, SKY + `
in vec2 vUv; out vec4 o;
void main() { vec2 p = vec2(mix(${BACK.x0.toFixed(1)}, ${BACK.x1.toFixed(1)}, vUv.x), vUv.y * ${BACK.y1.toFixed(1)}); o = vec4(backdrop(p, 0.03, 1.6), 1.0); }`);
  const api = {
    trees: null, noise, rt,
    set(world) { api.trees = painted[world] ??= target(gl, w, h, { format: gl.RGBA8, mips: true, data: PAINT[world](w, h), fbo: false }); api.trees.mip(); },
    render(u) { gl.disable(gl.BLEND); rt.bind(); prog.use({ ...u, uTrees: api.trees, uNoise: noise }); gl.drawArrays(gl.TRIANGLES, 0, 3); rt.mip(); },
  };
  return api;
}
