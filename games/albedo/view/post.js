import * as THREE from 'three';
import { NOISE } from './glsl.js';

const VS = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const BLUR = /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uMap; uniform vec2 uStep;
void main(){ vec4 s = texture(uMap, vUv) * .2; float w = .2; for (int i = 1; i < 6; i++) { float g = exp(-float(i * i) * .12) * .2; vec2 d = uStep * (float(i) * 1.5 - .25); s += (texture(uMap, vUv + d) + texture(uMap, vUv - d)) * g; w += 2. * g; } o = s / w; }`;
const FINAL = /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uMap, uSoft, uWide; uniform vec2 uAspect, uPx; uniform float uNear, uTime, uFocus; ${NOISE}
vec3 film(vec3 x){ float m = max(x.r, max(x.g, x.b)); vec3 y = x * .86; vec3 a = y * (y * 1.75 + .10), b = y * (y * 1.62 + .62) + .15; vec3 c = clamp(a / b, 0., 1.); return mix(c, vec3(dot(c, vec3(.3, .6, .1))), smoothstep(1.2, 5., m) * .7); }
void main(){
  vec2 p = (vUv - .5) * uAspect; vec3 sharp = texture(uMap, vUv).rgb, soft = texture(uSoft, vUv).rgb, wide = texture(uWide, vUv).rgb;
  // tilt-shift: only a band is in focus, as when you look at something small up close
  float off = mix(max(length(p * vec2(.92, 1.)) - (uAspect.y > 1. ? .53 : .40), 0.) * 1.1, abs(p.y - uFocus) * 1.7 - .34, smoothstep(.3, .9, uNear));
  float b = clamp(off * 2.2, 0., 1.);
  vec3 c = mix(sharp, soft, smoothstep(0., .55, b)); c = mix(c, wide, smoothstep(.45, 1., b) * .8);
  c += max(wide - .9, 0.) * .22 + max(soft - 1.1, 0.) * .14;
  c = film(c);
  float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.10); c = mix(c, c * vec3(1.03, 1., .95), smoothstep(.3, .9, l));
  c = pow(c, vec3(1. / 2.2));
  c *= 1. - .16 * smoothstep(.45, 1.15, length(p * vec2(.75, 1.)));
  c += (h13(vec3(gl_FragCoord.xy, fract(uTime) * 60.)) - .5) * .016;
  o = vec4(c, 1.);
}`;

export function makePost(renderer) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const cam = new THREE.Camera(), mesh = new THREE.Mesh(tri), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh);
  const mat = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false }), a = new THREE.WebGLRenderTarget(4, 4, opt), b = new THREE.WebGLRenderTarget(4, 4, opt), c = new THREE.WebGLRenderTarget(4, 4, opt), d = new THREE.WebGLRenderTarget(4, 4, opt);
  const blur = mat(BLUR, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
  const fin = mat(FINAL, { uMap: { value: main.texture }, uSoft: { value: a.texture }, uWide: { value: c.texture }, uAspect: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0 }, uTime: { value: 0 }, uFocus: { value: 0 } });
  const pass = (src, dst, x, y) => { blur.uniforms.uMap.value = src.texture; blur.uniforms.uStep.value.set(x, y); mesh.material = blur; renderer.setRenderTarget(dst); renderer.render(scene, cam); };
  return {
    main, u: fin.uniforms,
    size(w, h, dense) { if (main.samples !== (dense ? 2 : 4)) { main.dispose(); main.samples = dense ? 2 : 4; } main.setSize(w, h); a.setSize(w >> 2, h >> 2); b.setSize(w >> 2, h >> 1); c.setSize(w >> 3, h >> 3); d.setSize(w >> 3, h >> 3); fin.uniforms.uAspect.value.set(w / Math.min(w, h), h / Math.min(w, h)); fin.uniforms.uPx.value.set(1 / w, 1 / h); },
    run() {
      const w = main.width >> 1, h = main.height >> 1, k = h / 450;
      pass(main, b, (k * 0.9) / w, 0); pass(b, a, 0, (k * 0.9) / h);
      pass(a, d, 0.75 / c.width, 0); pass(d, c, 0, 0.75 / c.height);
      mesh.material = fin; renderer.setRenderTarget(null); renderer.render(scene, cam);
    },
  };
}
