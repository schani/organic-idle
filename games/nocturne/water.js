// The pond surface: a damped wave equation on the GPU. Banks reflect, reeds soak up.
import { program, FULL, target, mesh } from './gl.js';

export const POOL = { x: -1, z: -1.2, w: 20, d: 15 };
const NX = 640, NZ = 480, STEP = 1 / 120, SPEED = 2.1, DROPS = 512;

export function makeWater(gl) {
  const sim = () => target(gl, NX, NZ, { format: gl.RG32F, linear: false });
  let a = sim(), b = sim();
  const push = target(gl, NX, NZ);                 // forces added this step
  const grad = target(gl, NX, NZ, { mips: 5 }); // slope x, slope z, height, curvature
  const bedData = new Uint8Array(NX * NZ * 4);
  const bed = target(gl, NX, NZ, { format: gl.RGBA8, data: bedData, fbo: false });

  const dx = POOL.w / NX, k = (SPEED * STEP / dx) ** 2;
  const step = program(gl, FULL, `
uniform sampler2D uH, uBed, uPush; uniform float uK; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(${NX - 1}, ${NZ - 1});
  vec4 bed = texelFetch(uBed, p, 0);
  if (bed.r < 0.5) { o = vec4(0.0); return; }
  vec2 c = texelFetch(uH, p, 0).rg;
  float s = 0.0;
  const ivec2 E[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  const ivec2 G[4] = ivec2[4](ivec2(1, 1), ivec2(-1, 1), ivec2(1, -1), ivec2(-1, -1));
  for (int i = 0; i < 4; i++) { ivec2 q = clamp(p + E[i], ivec2(0), m); s += (texelFetch(uBed, q, 0).r < 0.5 ? c.r : texelFetch(uH, q, 0).r) * 0.6667; }
  for (int i = 0; i < 4; i++) { ivec2 q = clamp(p + G[i], ivec2(0), m); s += (texelFetch(uBed, q, 0).r < 0.5 ? c.r : texelFetch(uH, q, 0).r) * 0.16667; }
  float next = 2.0 * c.r - c.g + uK * (s - 3.3333 * c.r) + texelFetch(uPush, p, 0).r;
  float damp = 1.0 - 0.0105 - 0.05 * bed.g;
  next = (next - c.r) * damp + c.r * (1.0 - 0.0010);
  o = vec4(next, c.r, 0.0, 0.0);
}`);
  const slope = program(gl, FULL, `
uniform sampler2D uH, uBed; out vec4 o;
float h(ivec2 p, float c) { p = clamp(p, ivec2(0), ivec2(${NX - 1}, ${NZ - 1})); return texelFetch(uBed, p, 0).r < 0.5 ? c : texelFetch(uH, p, 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); float c = texelFetch(uH, p, 0).r;
  float l = h(p - ivec2(1, 0), c), r = h(p + ivec2(1, 0), c), d = h(p - ivec2(0, 1), c), u = h(p + ivec2(0, 1), c);
  o = vec4((r - l) / ${(2 * dx).toFixed(5)}, (u - d) / ${(2 * dx).toFixed(5)}, c, (l + r + u + d - 4.0 * c));
}`);
  const drop = program(gl, `
layout(location=0) in vec2 q; layout(location=1) in vec4 i;  // x, z, radius, push
out vec2 v; out float a;
void main() { v = q; a = i.w; vec2 p = (i.xy + q * i.z * 2.5 - vec2(${POOL.x.toFixed(2)}, ${POOL.z.toFixed(2)})) / vec2(${POOL.w.toFixed(1)}, ${POOL.d.toFixed(1)}); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`, `
in vec2 v; in float a; out vec4 o;
void main() { float r = dot(v, v) * 6.25; o = vec4(a * (1.0 - r * 0.5) * exp(-r * 0.5), 0.0, 0.0, 0.0); }`);
  const drops = mesh(gl, [[0, 2, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])]], [[1, 4]], DROPS);
  let owed = 0, banks = null;

  return {
    grad, bed, spec: { NX, NZ },
    // reeds: [{x, y, r, g}]; shore(x, z): metres from the bank
    setBed(reeds, shore) {
      if (shore !== banks) {
        banks = shore;
        for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
          const d = shore(POOL.x + (i + 0.5) * dx, POOL.z + (j + 0.5) * dx), o = (j * NX + i) * 4;
          bedData[o] = d > 0 ? 255 : 0; bedData[o + 2] = Math.max(0, Math.min(255, 128 + d * 60)); bedData[o + 3] = 255;
        }
      }
      for (let j = 0; j < NZ; j++) {
        const z = POOL.z + (j + 0.5) * dx, near = reeds.filter((r) => Math.abs(z - r.y) < r.r);
        for (let i = 0; i < NX; i++) {
          const x = POOL.x + (i + 0.5) * dx, o = (j * NX + i) * 4;
          let g = bedData[o + 2] < 149 ? 0.1 : 0;                  // nearer the bank than 0.35 m
          for (const r of near) { const q = ((x - r.x) ** 2 + (z - r.y) ** 2) / (r.r * r.r); if (q < 1) g += 0.22 * r.g * (1 - q); }
          bedData[o + 1] = Math.min(255, g * 255);
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, bed.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NZ, gl.RGBA, gl.UNSIGNED_BYTE, bedData);
    },
    // sources: callback fills [x, z, radius, push] rows for a step at time t, returns the count
    run(dt, sources) {
      owed = Math.min(owed + dt, STEP * 5);
      gl.disable(gl.BLEND);
      while (owed >= STEP) {
        owed -= STEP;
        push.bind(); gl.clear(gl.COLOR_BUFFER_BIT);
        drops.count = Math.min(DROPS, sources(drops.data, DROPS));
        if (drops.count) { drops.upload(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); drop.use(); drops.draw(gl.TRIANGLE_STRIP); gl.disable(gl.BLEND); }
        b.bind(); step.use({ uH: a, uBed: bed, uPush: push, uK: k }); gl.drawArrays(gl.TRIANGLES, 0, 3);
        [a, b] = [b, a];
      }
      grad.bind(); slope.use({ uH: a, uBed: bed }); gl.drawArrays(gl.TRIANGLES, 0, 3); grad.mip();
    },
  };
}
