// Small helpers for full-screen passes.
import * as THREE from 'three';
import { FULL, HEAD } from './glsl.js';

const cam = new THREE.Camera(), scene = new THREE.Scene();
export const FILL = new THREE.BufferGeometry(); // one triangle that covers the screen
const quad = new THREE.Mesh(FILL);
FILL.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
quad.frustumCulled = false; scene.add(quad);

export const pass = (fragmentShader, uniforms, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: HEAD + 'in vec2 uv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });

export function draw(gl, material, target) {
  quad.material = material;
  gl.setRenderTarget(target);
  gl.render(scene, cam);
}
export function target(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false, ...opts });
}
// only rows [a, b) of the target; lets a big map be refreshed over several frames
export function strip(t, a, b) { t.scissorTest = true; t.scissor.set(0, a, t.width, b - a); }
