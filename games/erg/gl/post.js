// Film: glow, tone, heat shimmer, grain.
import * as THREE from 'three';
import { pass, draw, target } from './passes.js';
import { NOISE } from './glsl.js';

const DOWN = /* glsl */ `out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uCut; void main() { vec3 c = vec3(0.); float w = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 a = min(textureLod(uSrc, uv + vec2(i, j) * uPx, 0.).rgb, vec3(60.)); float k = (2. - abs(float(i))) * (2. - abs(float(j))); if (uCut > 0.) { float l = max(a.r, max(a.g, a.b)); a *= smoothstep(uCut, uCut * 3., l); k /= 1. + l * .3; } c += a * k; w += k; } o = vec4(c / w, 1.); }`;
const UP = /* glsl */ `out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; void main() { vec3 c = vec3(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c += textureLod(uSrc, uv + vec2(i, j) * uPx, 0.).rgb * (2. - abs(float(i))) * (2. - abs(float(j))); o = vec4(c / 16., 1.); }`;
const LAST = NOISE + /* glsl */ `out vec4 o; uniform sampler2D uSrc; uniform sampler2D uBloom; uniform float uExposure; uniform float uTime; uniform float uHeat; uniform float uHorizon; uniform vec2 uRes; uniform vec3 uTint; uniform float uNightly;
vec3 tone(vec3 x) { // filmic, keeps hue in the highlights better than per-channel clipping
  const mat3 A = mat3(.842479, .0423282, .0423756, .0784336, .878469, .0784336, .0792237, .0791661, .879142), B = mat3(1.196879, -.0528968, -.0529716, -.0980208, 1.151903, -.0980434, -.0990297, -.0989611, 1.151074);
  x = A * max(x, vec3(1e-6)); x = clamp((log2(x) + 12.47393) / 16.5, 0., 1.); vec3 y = x * x, z = y * y;
  x = 15.5 * z * y - 40.14 * z * x + 31.96 * z - 6.868 * y * x + .4298 * y + .1191 * x - .00232;
  float l = dot(x, vec3(.2126, .7152, .0722)); x = pow(max(x, 0.), vec3(1.22)); x = l * 0. + mix(vec3(dot(x, vec3(.2126, .7152, .0722))), x, 1.24); x = B * x; return pow(max(x, 0.), vec3(1.)); }
void main() { vec2 q = uv; float band = exp(-pow((uv.y - uHorizon) * 9., 2.)) * uHeat; if (band > .002) { float t = uTime * 1.4; q.x += (vnoise(vec2(uv.x * 90., uv.y * 240. - t * 6.)) - .5) * .0022 * band; q.y += (vnoise(vec2(uv.x * 60. + 7., uv.y * 180. - t * 5.)) - .5) * .0030 * band; }
  vec3 c = texture(uSrc, q).rgb + texture(uBloom, uv).rgb * .55; vec2 e = uv - .5; c *= uExposure * uTint * (1. - .55 * dot(e, e));
  float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, l * vec3(.46, .80, 1.52), uNightly * smoothstep(.75, .0, l) * .74);
  c = tone(c); float m = dot(c, vec3(.3, .6, .1)); c *= mix(vec3(1.), mix(vec3(1.02, .955, 1.06), vec3(1.035, .985, .955), smoothstep(.15, .7, m)), 1. - uNightly); float g = hash12(gl_FragCoord.xy + fract(uTime) * 317.) + hash12(gl_FragCoord.yx + fract(uTime * 1.3) * 211.) - 1.; c += g * .018 * (1. - .5 * c); o = vec4(c, 1.); }`;

export function makePost(gl) {
  let scene, chain = [], w = 0, h = 0;
  const down = pass(DOWN, { uSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const up = pass(UP, { uSrc: { value: null }, uPx: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  const last = pass(LAST, { uSrc: { value: null }, uBloom: { value: null }, uExposure: { value: 1 }, uTime: { value: 0 }, uHeat: { value: 0 }, uHorizon: { value: 0.5 }, uRes: { value: new THREE.Vector2() }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uNightly: { value: 0 } });
  return {
    last, get target() { return scene; },
    resize(W, H) {
      if (W === w && H === h) return; w = W; h = H;
      scene?.dispose(); chain.forEach((c) => c.dispose()); chain = [];
      const clamp = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
      scene = target(w, h, { ...clamp, samples: 4, depthBuffer: true, resolveDepthBuffer: false });
      for (let k = 0, a = w >> 1, b = h >> 1; k < 6 && b > 4; k++, a >>= 1, b >>= 1) chain.push(target(Math.max(1, a), Math.max(1, b), clamp));
      last.uniforms.uRes.value.set(w, h);
    },
    finish(cut) {
      let src = scene.texture, sw = w, sh = h;
      chain.forEach((c, k) => { down.uniforms.uSrc.value = src; down.uniforms.uPx.value.set(1 / sw, 1 / sh); down.uniforms.uCut.value = k ? 0 : cut; draw(gl, down, c); src = c.texture; sw = c.width; sh = c.height; });
      const auto = gl.autoClear; gl.autoClear = false;
      for (let k = chain.length - 1; k > 0; k--) { up.uniforms.uSrc.value = chain[k].texture; up.uniforms.uPx.value.set(1 / chain[k].width, 1 / chain[k].height); draw(gl, up, chain[k - 1]); }
      last.uniforms.uSrc.value = scene.texture; last.uniforms.uBloom.value = chain[0].texture; draw(gl, last, null);
      gl.autoClear = auto;
    },
  };
}
