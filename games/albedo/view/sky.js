import * as THREE from 'three';
import { NOISE } from './glsl.js';

const VS = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`;
const FS = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o;
uniform vec2 uAspect; uniform float uTime, uTurn, uPitch, uWarm, uNear; ${NOISE}
// Heaped cumulus from rows of overlapping domes; nearer rows cover farther ones.
vec4 heap(vec2 p, float size, float seed, vec3 light, vec3 shade){
  vec4 r = vec4(mix(shade, light, .45), 0.);
  p += (vec2(vnoise(vec3(p * 9. / size * .12, seed)), vnoise(vec3(p * 9. / size * .12, seed + 5.))) - .5) * size * .5;
  for (int row = 0; row < 4; row++) {
    float f = float(row), s = size * (.62 + .16 * f), x = p.x / s + h13(vec3(seed, f, 1.)) * 9. + uTurn * .22 / s * size;
    float c = floor(x);
    for (int i = -1; i <= 1; i++) {
      vec3 h = h33(vec3(c + float(i), f, seed)); float hill = sin((c + float(i)) * s * 1.9 + seed * 3.) * .5 + .5;
      vec2 o = vec2((c + float(i) + .25 + .5 * h.x) * s, size * (.95 - f * .62 + h.y * .5) * (.35 + 1.1 * hill) - f * size * .22);
      vec2 d = (vec2(x * s, p.y) - o) / (s * (.62 + .45 * h.z)); float l = length(d);
      float n = (vnoise(vec3(p * 5. / size, seed + f)) - .5) * .26 + (vnoise(vec3(p * 13. / size, seed + f)) - .5) * .12;
      float a = smoothstep(1. + n, .82 + n, l); vec3 nn = vec3(d, sqrt(max(0., 1. - min(l * l, 1.))));
      float lit = clamp(dot(nn, normalize(vec3(-.62, .62, .48))) * .75 + .32 + n * .9, 0., 1.);
      vec3 col = mix(shade, light, smoothstep(.05, .95, lit)); r = mix(r, vec4(col, 1.), a);
    }
  }
  r.a = max(r.a, smoothstep(-size * 1.0, -size * 1.5, p.y)); if (p.y < -size) r.rgb = mix(r.rgb, shade, smoothstep(-size, -size * 2.2, p.y));
  return r;
}
void main(){
  vec2 p = (vUv - .5) * uAspect; float y = vUv.y + uPitch * .10, low = p.y / uAspect.y + uPitch * .16;
  vec3 zen = mix(vec3(.17, .39, .60), vec3(.24, .43, .54), uWarm), mid = mix(vec3(.40, .62, .74), vec3(.54, .65, .66), uWarm), hem = mix(vec3(.74, .76, .74), vec3(.90, .70, .52), uWarm);
  vec3 c = mix(mid, zen, smoothstep(.42, 1.1, y)); c = mix(hem, c, smoothstep(-.05, .58, y));
  float sun = exp(-length(p - vec2(-.78, .56)) * 1.9); c += vec3(1., .84, .58) * sun * .45;
  vec3 lt = mix(vec3(1.12, 1.09, 1.03), vec3(1.2, 1.03, .84), uWarm), sh = mix(vec3(.46, .58, .74), vec3(.58, .57, .70), uWarm);
  float wisp = smoothstep(.48, .85, fbm3(vec3(p * vec2(1.1, 4.2) + vec2(uTurn * .1, uTime * .003), 4.)) ) * smoothstep(-.2, .35, p.y); c = mix(c, lt, wisp * .22);
  vec4 a = heap(p - vec2(0., -.17 * uAspect.y - uPitch * .10), .15, 1., mix(lt, hem, .35), mix(sh, hem, .55)); c = mix(c, a.rgb, a.a * .62);
  vec4 b = heap(p - vec2(uTurn * .06, -.29 * uAspect.y - uPitch * .15), .21, 2., mix(lt, hem, .12), mix(sh, hem, .30)); c = mix(c, b.rgb, b.a * .8);
  vec4 d = heap(p - vec2(uTurn * .14, -.44 * uAspect.y - uPitch * .22), .29, 3., lt, mix(sh, hem, .12)); c = mix(c, d.rgb, d.a * .92);
  o = vec4(c, 1.);
}`;

// The sky is soft and slow, so it is painted small and stretched.
const SHOW = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uMap; void main(){ o = vec4(texture(uMap, vUv).rgb, 1.); }`;
export function makeSky(uniforms) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const u = { uAspect: { value: new THREE.Vector2(1, 1) }, uTime: uniforms.uTime, uNear: uniforms.uNear, uTurn: { value: 0 }, uPitch: { value: 0 }, uWarm: { value: 0.4 } };
  const target = new THREE.WebGLRenderTarget(560, 350, { type: THREE.HalfFloatType, depthBuffer: false }), scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = (fs, un) => { const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: un, depthTest: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -10; return m; };
  scene.add(mesh(FS, u));
  let n = 0;
  return {
    mesh: mesh(SHOW, { uMap: { value: target.texture } }), u,
    paint(renderer, aspect) { const w = Math.round(450 * Math.max(1, aspect)), h = Math.round(450 / Math.min(1, aspect)); if (target.width !== w || target.height !== h) { target.setSize(w, h); n = 0; } if (n++ % 2) return; renderer.setRenderTarget(target); renderer.render(scene, cam); },
  };
}
