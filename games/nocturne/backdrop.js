// The far side of the pond: sky, moon, stars, mist and four painted layers of trees, on one plane.
import { makeRng } from '../../shared/rng.js';
import { program, FULL, target, canvasTexture } from './gl.js';

export const BACK = { x0: -14, x1: 32, y1: 13, z: 16.4, trees: 9 };

// Each layer is dabbed with a leaf-shaped brush, so edges look painted rather than computed.
function paintTrees(w, h) {
  const rng = makeRng(4242), sx = w / (BACK.x1 - BACK.x0), sy = h / BACK.trees;
  const X = (x) => (x - BACK.x0) * sx, Y = (y) => h - y * sy;
  const layer = () => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; return g; };
  const dab = (g, x, y, r, a, flat = 0.6) => { g.globalAlpha = a; g.beginPath(); g.ellipse(X(x), Y(y), r * sx, r * flat * sy, rng.gauss() * 0.5, 0, 7); g.fill(); };
  const limb = (g, x, y, ang, len, wd, n) => {
    if (n < 0 || len < 0.04) return;
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    g.globalAlpha = 0.95; g.lineWidth = Math.max(0.7, wd * sx);
    g.beginPath(); g.moveTo(X(x), Y(y)); g.quadraticCurveTo(X((x + x2) / 2 + rng.gauss() * len * 0.08), Y((y + y2) / 2 + rng.gauss() * len * 0.05), X(x2), Y(y2)); g.stroke();
    const k = 2 + (rng.next() < 0.4);
    for (let i = 0; i < k; i++) limb(g, x2, y2, ang + rng.gauss() * 0.42, len * rng.range(0.62, 0.84), wd * 0.66, n - 1);
  };
  const crown = (g, x, y, rx, ry, n, r, a = 0.8) => {
    // clumps of clumps: a crown with holes in it
    const k = Math.max(4, (rx * 7) | 0);
    for (let c = 0; c < k; c++) {
      const an = rng.next() * 6.283, d = Math.sqrt(rng.next());
      const cx = x + Math.cos(an) * d * rx * 0.8, cy = y + Math.sin(an) * d * ry * 0.8, cr = rng.range(0.22, 0.45) * Math.min(rx, ry);
      for (let i = 0; i < n / k; i++) { const b = rng.next() * 6.283, e = Math.pow(rng.next(), 0.6) * 1.15; dab(g, cx + Math.cos(b) * e * cr * 1.25, cy + Math.sin(b) * e * cr, r * rng.range(0.5, 1.3), a); }
    }
  };
  const broad = (g, x, tall, r, n) => {
    const w = tall * rng.range(0.22, 0.34);
    limb(g, x, 0, 1.571 + rng.gauss() * 0.05, tall * 0.34, 0.032 * tall, 3);
    crown(g, x, tall * 0.62, w, tall * 0.30, n * 0.6, r, 0.9);
    crown(g, x + rng.gauss() * w * 0.4, tall * 0.78, w * 0.62, tall * 0.19, n * 0.4, r * 0.8, 0.85);
  };
  const pine = (g, x, tall, n, r) => {
    const lean = rng.gauss() * 0.05 * tall;
    g.globalAlpha = 1; g.lineWidth = Math.max(1, 0.03 * tall * sx);
    g.beginPath(); g.moveTo(X(x), Y(0)); g.quadraticCurveTo(X(x + lean * 0.2), Y(tall * 0.5), X(x + lean), Y(tall * 0.98)); g.stroke();
    const tiers = 6 + rng.int(4);
    for (let t = 0; t < tiers; t++) {
      const f = 0.34 + 0.64 * (t / (tiers - 1)), side = t % 2 ? 1 : -1, wd = (1.12 - f) * tall * rng.range(0.3, 0.52);
      const bx = x + lean * f * f, by = tall * f;
      g.lineWidth = Math.max(0.8, 0.012 * tall * sx); g.globalAlpha = 1;
      g.beginPath(); g.moveTo(X(bx), Y(by - 0.04 * tall)); g.quadraticCurveTo(X(bx + side * wd * 0.5), Y(by - 0.01), X(bx + side * wd), Y(by + 0.02 * tall)); g.stroke();
      for (let i = 0; i < n / tiers; i++) { const u = rng.next() * 1.25 - 0.2; dab(g, bx + side * wd * u + rng.gauss() * 0.05, by + 0.03 * tall * (1 - Math.abs(u - 0.5)) + rng.gauss() * 0.028 * tall, r * rng.range(0.6, 1.4), 0.75, 0.34); }
    }
  };
  const willow = (g, x, tall, spread, n) => {
    limb(g, x, 0, 1.571 + (rng.next() - 0.5) * 0.3, tall * 0.4, 0.05 * tall, 4);
    crown(g, x, tall * 0.78, spread * 0.8, tall * 0.18, n * 0.7, 0.07);
    for (let i = 0; i < n * 0.22; i++) {
      const u = rng.next() * 2 - 1, bx = x + u * spread, top = tall * (0.95 - 0.3 * u * u) - rng.next() * tall * 0.16, len = tall * rng.range(0.22, 0.62) * (0.5 + 0.6 * Math.abs(u));
      g.globalAlpha = rng.range(0.35, 0.8); g.lineWidth = rng.range(0.6, 1.5) * sx / 60;
      g.beginPath(); g.moveTo(X(bx), Y(top)); g.quadraticCurveTo(X(bx + u * 0.25), Y(top - len * 0.4), X(bx + u * 0.2 + rng.gauss() * 0.05), Y(top - len)); g.stroke();
      for (let k = 0; k < 5; k++) dab(g, bx + u * 0.2 + rng.gauss() * 0.04, top - len * rng.next(), 0.028, 0.6, 1.6);
    }
  };

  const far = layer(), mid = layer(), near = layer(), bank = layer();
  // far hills and a soft wood along them
  far.globalAlpha = 1; far.beginPath(); far.moveTo(0, h);
  const ridge = (x) => 1.9 + 0.75 * Math.sin(x * 0.17 + 1.2) + 0.35 * Math.sin(x * 0.41) + 0.12 * Math.sin(x * 1.3 + 2);
  for (let x = BACK.x0; x <= BACK.x1; x += 0.1) far.lineTo(X(x), Y(ridge(x)));
  far.lineTo(w, h); far.fill();
  for (let i = 0; i < 9000; i++) { const x = rng.range(BACK.x0, BACK.x1); dab(far, x, ridge(x) + rng.gauss() * 0.1 + 0.05, rng.range(0.03, 0.11), 0.4, 0.8); }
  for (let x = BACK.x0; x < BACK.x1; x += rng.range(0.25, 0.8)) crown(far, x, ridge(x) + 0.05, rng.range(0.25, 0.55), rng.range(0.2, 0.42), 90, 0.08, 0.6);
  // middle wood: heights leave a valley for the moon to cross
  const tallAt = (x) => 2.0 + 1.7 * Math.pow(Math.abs((x - 8.4) / 11), 1.35) + 0.35 * Math.sin(x * 0.9);
  for (let x = BACK.x0; x < BACK.x1; x += rng.range(0.34, 0.85)) {
    const t = tallAt(x) * rng.range(0.72, 1.22);
    if (rng.next() < 0.3) pine(mid, x, t * 1.15, 420, 0.07); else broad(mid, x, t, 0.085, 1100);
  }
  for (let i = 0; i < 9000; i++) dab(mid, rng.range(BACK.x0, BACK.x1), Math.min(1, Math.abs(rng.gauss()) * 0.42), rng.range(0.04, 0.12), 0.8);
  // near trees frame the picture on both sides
  willow(near, -5.4, 7.2, 3.6, 4600); willow(near, -8.8, 6, 2.6, 3000); pine(near, -1.7, 4.6, 620, 0.075); pine(near, 0.1, 3.3, 420, 0.06);
  pine(near, 19.6, 6.3, 900, 0.085); pine(near, 21.3, 7.7, 1100, 0.09); pine(near, 17.9, 4.4, 560, 0.07); broad(near, 24.6, 6.6, 0.075, 2600); willow(near, 28.5, 7.4, 3, 3600); pine(near, 16.7, 3.0, 360, 0.055);
  broad(near, -12, 6.5, 0.08, 2400);
  // reeds, sedge and brush along the far water
  for (let x = BACK.x0; x < BACK.x1; x += 0.012) {
    const k = 0.35 + 0.35 * Math.sin(x * 0.7 + 1) * Math.sin(x * 0.23) + 0.18 * Math.sin(x * 2.1), t = Math.max(0.12, k) * rng.range(0.5, 1.5), lean = rng.gauss() * 0.16;
    bank.globalAlpha = rng.range(0.5, 1); bank.lineWidth = rng.range(0.7, 1.9) * sx / 60;
    bank.beginPath(); bank.moveTo(X(x), Y(0)); bank.quadraticCurveTo(X(x + lean * 0.2), Y(t * 0.7), X(x + lean), Y(t)); bank.stroke();
  }
  for (let i = 0; i < 5200; i++) { const x = rng.range(BACK.x0, BACK.x1); dab(bank, x, Math.min(0.3, Math.abs(rng.gauss()) * (0.13 + 0.08 * Math.sin(x * 1.1))), rng.range(0.025, 0.07), 0.85); }

  const px = [far, mid, near, bank].map((g) => g.getImageData(0, 0, w, h).data);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; for (let k = 0; k < 4; k++) data[o + k] = px[k][i + 3]; }
  return data;
}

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
uniform vec3 uTop, uLow, uMist, uWarm;
#ifndef LIT
uniform vec3 uTree, uMoonCol, uFogCol;
#endif
uniform vec4 uMoon;      // x, y on the plane, radius, phase
uniform vec4 uAir;       // stars, cloud, mist, time
uniform float uGlow;     // moonlight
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
vec3 backdrop(vec2 p, float px, float sharp) {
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
    float dust = band * (0.35 + 0.9 * smoothstep(0.4, 0.75, n1.b)) * 0.05;
    col += (star * mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.66), hash(id + 1.9)) + dust * vec3(0.6, 0.8, 0.9)) * uAir.x * smoothstep(1.5, 5.0, p.y) * (1.0 - near) * (1.0 - cloud);
  }
  vec3 silver = uMoonCol * vec3(0.72, 0.95, 1.0);
  col += silver * uGlow * (0.030 * near * (0.6 + 0.8 * n1.r) + 0.075 * close + 0.16 * exp(-r2 * 5.0));
  col += moonDisc(d, px) * (1.0 - 0.82 * cloud) * smoothstep(0.0, 0.05, uGlow + 0.02);
  // clouds: dark bodies, lit rims towards the moon
  col = mix(col, mix(uLow * 0.62, uTop * 0.9 + uLow * 0.12, 0.45) + silver * uGlow * (0.05 * near + 0.16 * close), cloud * 0.72);
  // trees, far to near, each standing in the mist of the one behind
  vec2 uv = (p - BOX.xy) / BOX.zw;
  if (uv.y < 1.0) {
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
  const w = 4096, h = 800;
  const trees = target(gl, w, h, { format: gl.RGBA8, mips: true, data: paintTrees(w, h), fbo: false });
  trees.mip();
  const noise = noiseTexture(gl);
  const rt = target(gl, 1536, 512, { mips: true });
  const prog = program(gl, FULL, SKY + `
in vec2 vUv; out vec4 o;
void main() { vec2 p = vec2(mix(${BACK.x0.toFixed(1)}, ${BACK.x1.toFixed(1)}, vUv.x), vUv.y * ${BACK.y1.toFixed(1)}); o = vec4(backdrop(p, 0.03, 1.6), 1.0); }`);
  return {
    trees, noise, rt,
    render(u) { gl.disable(gl.BLEND); rt.bind(); prog.use({ ...u, uTrees: trees, uNoise: noise }); gl.drawArrays(gl.TRIANGLES, 0, 3); rt.mip(); },
  };
}
