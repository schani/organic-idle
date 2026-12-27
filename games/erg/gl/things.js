// Puts plants, towns, caravans and camps on the sand.
import * as THREE from 'three';
import { HEAD, NOISE, AIR, LIGHT } from './glsl.js';
import { pass, draw, target } from './passes.js';
import * as S from './shapes.js';
import { HOUSE } from './houses.js';
import { layout, nameHash as strHash, C } from '../people.js';

const N = 256, F = 128, WALK = 1, LEAF = 2, SOLID = 0;
export const toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

const VERT = HEAD + NOISE + AIR + /* glsl */ `
in vec3 position; in vec3 normal; in vec4 tint; in vec2 tag; in vec4 iA; in vec4 iB; in vec4 iC;
uniform mat4 uVP; uniform mat4 uCastM; uniform sampler2D uFine; uniform float uTime; uniform vec4 uWind; uniform float uNightness; uniform vec3 uDress[3];
out vec3 vP; out vec3 vN; out vec4 vC; out float vH; out float vLeaf; out vec4 vAir;
void main() {
  vec3 p = position, n = normal; vC = tint; vLeaf = 0.;
#if KIND == 1
  if (tag.x > .5 && tag.x < 4.5) { float leg = tag.x < 1.5 ? 0. : tag.x < 2.5 ? 3.14 : tag.x < 3.5 ? 1.2 : 4.34; float a = .45 * sin(iB.y + leg) * iB.z; float up = tag.y * .18; p.x += a * max(0., up - p.y); p.y += max(0., cos(iB.y + leg)) * .035 * iB.z * step(p.y, up * .5); }
  else p.y += .012 * sin(iB.y * 2.) * iB.z;
  if (tag.x > 4.5 && tag.x < 5.5) { vC.rgb *= iC.rgb; if (iC.a < .5) p *= 0.; }
  else if (tag.x > 5.5) { vC.rgb *= uDress[int(fract(iB.w * 7.) * 3.)]; if (iC.a < 1.5) p *= 0.; }
  else vC.rgb *= .8 + .45 * fract(iB.w * 13.);
#else
  vC.rgb *= iC.rgb; p.y *= iB.z;
#endif
  p *= iA.w; float c = cos(iB.x), s = sin(iB.x); p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
  vH = p.y;
#if KIND == 2
  float g = .35 + uWind.z; float w = tag.y * iA.w * g * (.16 + .10 * sin(uTime * 2.1 + iB.y * 40. + p.x * 3.) + FLUTTER * sin(uTime * 5.3 + iB.y * 90. + p.y * 9.)); p.xz += uWind.xy * w; p.y -= w * .35; vLeaf = tag.x;
#else
  if (tag.x > 6.5 && tag.x < 7.5) { float w = tag.y * (.02 + .05 * uWind.z) * sin(uTime * 4. + position.x * 14. + iB.y * 30.); p.xz += uWind.xy * w; vLeaf = .6; }
  if (tag.x > 7.5) { p.xz *= .8 + .2 * sin(uTime * 11. + iB.y * 9.); p.y *= .8 + .35 * sin(uTime * 13. + position.x * 90. + iB.y * 40.); }
#endif
  p += iA.xyz;
#if GROUNDED == 1
  p.y += textureLod(uFine, iA.xz / 256., 0.).r;
#endif
  if (tint.a > .1 && tint.a < 1.9) vC.a = fract(tint.a * 7.31 + iB.y) < iB.w ? tint.a : .001;
  vP = p; vN = n;
#ifdef CAST
  gl_Position = uCastM * vec4(p, 1.);
#else
  gl_Position = uVP * vec4(p, 1.); vAir = air(p);
#endif
}`;
const FRAG = HEAD + NOISE + AIR + LIGHT + /* glsl */ `
in vec3 vP; in vec3 vN; in vec4 vC; in float vH; in float vLeaf; in vec4 vAir; out vec4 o; uniform float uNightness; uniform vec3 uSandB;
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN); if (dot(n, v) < 0. && vLeaf > .1) n = -n;
  vec3 alb = vC.rgb;
#if KIND == 0
  float r = vnoise(vP.xz * 9. + vP.y * 7.) * .6 + vnoise(vP.xz * 31. + vP.y * 37.) * .4; alb *= .86 + .28 * r; alb = mix(alb, uSandB, smoothstep(.28, .0, vH) * .35); // sand blown against the foot of the wall
#endif
  float sh = sandShadow(vP) * castShadow(vP + n * .02); float d = dot(n, uKeyDir), l = max(0., d);
  if (vLeaf > .1) l = l * .7 + .08 + .42 * max(0., -d) * vLeaf;
  vec4 glow = textureLod(uGlow, vP.xz / 256., 0.); glow.a = mix(glow.a, 1., clamp(vH * .8, 0., .7)); 
  vec3 low = skyLight(vec3(n.x, abs(n.y) * .5 + n.y * .5, n.z), glow) * mix(.55, 1., clamp(vH * 3. + .2, 0., 1.)); vec3 bounce = uKey * uSandB * .8 * max(0., uKeyDir.y) * (.5 - .5 * n.y) * .45 * sh;
  vec3 c = alb * (uKey * l * sh + low + bounce + fireLight(vP, n));
  if (vC.a > 1.9) c = vec3(5., 1.9, .35) * 1.6; else if (vC.a > .1) c += vec3(1., .50, .16) * uNightness * 1.5 * vC.a;
  o = vec4(mix(c, vAir.rgb, vAir.a), 1.);
}`;
const FCAST = HEAD + `in vec3 vP; in vec3 vN; in vec4 vC; in float vH; in float vLeaf; out vec4 o; void main() { o = vec4(1., gl_FragCoord.z - .5, 0., 1.); }`;

class Flock {
  constructor(world, geometry, cap, kind, grounded, cast = true) {
    this.g = geometry; this.cap = cap; this.n = 0; this.world = world;
    this.a = ['iA', 'iB', 'iC'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(k, b); return b; });
    const mk = (cs) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: cs ? FCAST : FRAG, uniforms: world.U, defines: { KIND: kind, GROUNDED: grounded ? 1 : 0, FLUTTER: cs ? '0.' : '.05', ...(cs ? { CAST: 1 } : {}) }, side: kind === LEAF || cs ? THREE.DoubleSide : THREE.DoubleSide });
    const key = `${kind}${grounded}`; world.mats[key] ??= mk(false); world.casts[key] ??= mk(true);
    this.mesh = new THREE.Mesh(geometry, world.mats[key]); this.mesh.frustumCulled = false; world.scene.add(this.mesh);
    if (cast) { this.shadow = new THREE.Mesh(geometry, world.casts[key]); this.shadow.frustumCulled = false; (kind === LEAF ? world.leafScene : world.castScene).add(this.shadow); }
    world.flocks.push(this);
  }
  clear() { this.n = 0; }
  add(x, y, z, s, yaw = 0, seed = 0, amt = 1, lit = 0, r = 1, g = 1, b = 1, a = 1) {
    if (this.n >= this.cap || !this.world.near(x, z)) return; const i = this.n++ * 4, [A, B, C] = this.a.map((q) => q.array);
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = s; B[i] = yaw; B[i + 1] = seed; B[i + 2] = amt; B[i + 3] = lit; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a;
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.shadow) this.shadow.visible = this.n > 0; if (this.n) for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 4); b.needsUpdate = true; } }
}

const GOOD = [[0.80, 0.76, 0.70], [0.42, 0.20, 0.09], [0.075, 0.10, 0.26], [0.50, 0.21, 0.09]];

export function makeThings(gl, U, sim, land) {
  const w = { U, mats: {}, casts: {}, scene: new THREE.Scene(), castScene: new THREE.Scene(), leafScene: new THREE.Scene(), flocks: [], near };
  // What stands well outside the picture is left out; only a shadow thirty cells long could reach in.
  const from = { x: 0, z: 0, yaw: 0, wide: 0 }, turned = (a) => a - Math.round(a / 6.283185) * 6.283185;
  function near(x, z) { const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz); return d < 30 || from.wide > 3 || Math.abs(turned(Math.atan2(dz, dx) - from.yaw)) < from.wide + 0.2 + 30 / d; }
  function looked(cam) { // has the eye moved on since things were last put out?
    const f = U.uFan.value, wide = f.y / 2, yaw = f.x + wide, p = cam.position; if (Math.hypot(p.x - from.x, p.z - from.z) < 8 && Math.abs(turned(yaw - from.yaw)) + Math.abs(wide - from.wide) < 0.1) return false;
    from.x = p.x; from.z = p.z; from.yaw = yaw; from.wide = wide; return true;
  }
  Object.assign(U, { uNightness: { value: 0 }, uCastBias: { value: 0.001 }, uCastDeep: { value: 1 }, uLeaves: { value: null }, uFires: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uFireOn: { value: 0 }, uDress: { value: [0, 1, 2].map(() => new THREE.Vector3()) } });
  const f = (g, cap, kind, ground, cast) => new Flock(w, g, cap, kind, ground, cast);
  const date = [f(S.palm(true), 420, LEAF, true), f(S.palm(false), 5000, LEAF, true)], gold = [f(S.poplar(true), 420, LEAF, true), f(S.poplar(false), 5000, LEAF, true)], bushA = f(S.bush(true), 900, LEAF, true), bushB = f(S.bush(false), 9000, LEAF, true, false);
  const styles = Object.fromEntries(Object.keys(HOUSE).map((w) => [w, [0, 1, 2, 3, 4].map((k) => f(HOUSE[w](k), 600, SOLID, false))])), graves = f(S.grave(), 700, SOLID, true), ruins = [0, 1, 2].map((k) => f(S.ruin(k), 700, SOLID, false));
  const herd = [f(S.camel(false), 1400, WALK, true), f(S.camel(true), 1400, WALK, true)], goats = f(S.goat(), 400, WALK, true), people = [0, 1, 2].map((k) => f(S.figure(k), 500, WALK, true)), tents = f(S.tent(true), 80, SOLID, true), pale = f(S.tent(false), 80, SOLID, true);
  const awnings = f(S.awning(), 200, SOLID, false), lines = f(S.line(), 120, SOLID, false), salts = f(S.salt(), 120, SOLID, false), kilns = f(S.kiln(), 60, SOLID, false), wells = f(S.well(), 120, SOLID, false), cairns = f(S.cairn(), 120, SOLID, true), inns = f(S.inn(), 24, SOLID, false), shafts = f(S.shaft(), 200, SOLID, true), bricks = f(S.brick(), 3000, SOLID, false), fires = f(S.fire(), 80, SOLID, true, false);
  const still = [...Object.values(styles).flat(), graves, ...ruins, awnings, lines, salts, kilns, wells, cairns, inns, shafts, bricks, pale], green = [...date, ...gold, bushA, bushB], lively = [...herd, goats, ...people, tents, fires];
  let look = null, palmA, palmB, houses, camels, since = 9, growing = false, sunned = 9, layouts = new Map(), strings = new Map(), lastT = -1, hearths = [], smokes = [], cookSmoke = [], doors = new Map();
  const shapeOf = (t) => { const k = t.name + t.x + ':' + t.y + ':' + Math.floor(t.peak / 17); let l = layouts.get(k); if (!l) { if (layouts.size > 200) layouts.clear(); l = layout(t); layouts.set(k, l); } return l; };

  const walker = (k, x, z, yaw, seed, pace, now, cloth) => people[k].add(x, 0, z, 0.9 + 0.14 * hash(seed), yaw, now * 6.5 + seed * 1.7, pace, hash(seed + 0.3), ...cloth, 1);

  // every copy of a point of the torus that lies within r of the eye
  function images(x, z, r, fn) { const e = U.uFocus.value, X = e.x + toward(e.x, x), Z = e.z + toward(e.z, z), k = r > 128 ? 1 : 0; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const a = X + i * N, b = Z + j * N; if (Math.abs(a - e.x) < r && Math.abs(b - e.z) < r) fn(a, b, a - x, b - z); } }

  function plant(s, reach, cam) {
    for (const k of green) k.clear();
    const nearP = 46, nearB = 24;
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
      const i = y * F + x, q = s.tam[i], p = s.palm[i]; if (q < 0.05 && p < 0.05) continue;
      images(x * 2 + 1, y * 2 + 1, reach, (X, Z) => {
        const d = Math.hypot(X - cam.x, Z - cam.z);
        for (let k = 0, n = Math.ceil(p * 3.2); k < n; k++) { const h = i * 5 + k * 3.7, a = X - 1 + 2 * hash(h), b = Z - 1 + 2 * hash(h + 1), g = (0.5 + 0.55 * Math.min(1, p * 1.4)) * (0.8 + 0.4 * hash(h + 2)); (d < nearP ? palmA : palmB).add(a, -0.05, b, g, hash(h + 3) * 6.28, hash(h + 4)); }
        for (let k = 0, n = Math.ceil(q * 2.6); k < n; k++) { const h = i * 7 + k * 5.3 + 0.5, a = X - 1 + 2 * hash(h), b = Z - 1 + 2 * hash(h + 1), g = (0.45 + 0.6 * q) * (0.7 + 0.6 * hash(h + 2)); (d < nearB ? bushA : bushB).add(a, -0.04, b, g, hash(h + 3) * 6.28, hash(h + 4)); }
      });
    }
    for (const k of green) k.end();
  }
  function buried(t, n, X, Z) { // a burial ground, a little way out
    const k = Math.min(36, Math.floor((t.graves ?? 0) / 5)); if (!k) return; const a = hash(strHash(t.name)) * 6.28, d = 1.05 * Math.sqrt(n) + 2, c = Math.cos(a), q = Math.sin(a);
    for (let i = 0; i < k; i++) { const u = ((i % 6) - 2.5) * 0.36, v = (i / 6 | 0) * 0.3 + 0.1 * hash(i + a); graves.add(X + c * (d + v) - q * u, 0, Z + q * (d + v) + c * u, 1, a + 0.2 * (hash(i * 3 + a) - 0.5), i, 1, 0, 1, 1, 1, 1); }
  }
  function build(s, reach, night) {
    for (const k of still) k.clear(); hearths = []; smokes = []; doors.clear();
    const lit = night > 0.02 ? 1 : 0;
    for (const t of s.towns) images(t.x, t.y, reach, (X, Z, ox, oz) => {
      const L = shapeOf(t), live = Math.min(1, t.pop / t.peak), y = t.floor, h0 = strHash(t.name);
      const shut = (x, z) => land.height(x, z) - y > C.door, inUse = L.filter((h, i) => i && i / L.length < live + 0.12 && !shut(h.x, h.z)), dry = !shut(t.x + 0.5, t.y + 0.5); doors.set(t.id, inUse); // no lamp, fire or errand where the sand is over the door
      L.forEach((h, i) => { const on = i / L.length < live + 0.12; if (i === 0) return; if (on) houses[h.k].add(h.x + ox, y, h.z + oz, h.s, h.yaw, h.seed, 1, inUse.includes(h) ? lit * (0.25 + 0.45 * live) : 0); else ruins[h.ruin].add(h.x + ox, y, h.z + oz, h.s, h.yaw, h.seed, 0.8, 0, ...look.ruin); });
      buried(t, L.length, X, Z); if (t.ill > 0) for (let i = 0; i < 3; i++) { const a = h0 + i * 2.1, q = 1.1 * Math.sqrt(L.length) + 0.6; smokes.push([X + Math.cos(a) * q, land.height(X + Math.cos(a) * q, Z + Math.sin(a) * q) + 0.1, Z + Math.sin(a) * q, 1.3]); }
      wells.add(X + 0.5, y, Z + 0.5, 1, h0, 0, 1); if (dry) hearths.push([X + 1.2, Z + 0.9, 0.9, t.floor]);
      const n = 2 + (t.pop / 90 | 0), R = 0.8; for (let i = 0; i < n && i < 6; i++) { const a = hash(h0 + i) * 6.28 + i, c = GOOD[(t.make + (i % 3 ? 0 : i)) % 4]; awnings.add(X + 0.5 + Math.cos(a) * (R + 0.35 * (i % 2)), y, Z + 0.5 + Math.sin(a) * (R + 0.35 * (i % 2)), 0.9, a, i, 1, 0, ...(i % 2 ? c : [0.7, 0.62, 0.5]), 1); }
      const out = 1.02 * Math.sqrt(L.length + 1.6) + 0.9; for (let i = 0; i < Math.min(5, 1 + t.pop / 100); i++) { const a = hash(h0 + 40) * 6.28 + i * 0.42, px = X + 0.5 + Math.cos(a) * out, pz = Z + 0.5 + Math.sin(a) * out; if (t.make === 0) salts.add(px, y, pz, 1.1, a, i); if (t.make === 2) lines.add(px, y, pz, 1, a + 1.57, i); if (t.make === 3 && i < 2 && !shut(px, pz)) { kilns.add(px, y, pz, 1, a, i, 1, lit); smokes.push([px, y + 0.35, pz, 0.55]); } }
    });
    for (const r of s.ruins) images(r.x, r.y, reach, (X, Z, ox, oz) => {
      if (r.kind === 'town') { const L = shapeOf(r); buried(r, L.length, X, Z); if (r.load < 2.4) L.forEach((h, i) => { if (!i || hash(h.seed * 99) > 0.35 + r.whole) return; if (hash(h.seed * 41) < (r.whole - 0.8) * 5 && !(r.why === 'moved' && h.k !== 3)) houses[h.k].add(h.x + ox, r.floor, h.z + oz, h.s, h.yaw, h.seed, 1); else ruins[h.ruin].add(h.x + ox, r.floor, h.z + oz, h.s, h.yaw, h.seed, 0.45 + 0.75 * r.whole, 0, ...look.ruin); }); }
      else pale.add(X, -0.15, Z, 0.8, r.id, 0, 0.5);
    });
    for (const c of s.cairns) images(c.x, c.y, reach, (X, Z) => cairns.add(X, 0, Z, c.up ? 1 : 0.8, c.id, 0, 1));
    for (const c of s.inns) images(c.x, c.y, reach, (X, Z) => { const y = land.height(c.x, c.y); inns.add(X, y - Math.max(0, c.sand) - 0.1, Z, 1, c.id, 0.3, 1, lit * 0.7); hearths.push([X, Z, 0.8, y]); });
    for (const c of s.wells) images(c.x, c.y, reach, (X, Z) => { shafts.add(X, 0, Z, 1, 0); pale.add(X + 1.3, 0, Z + 0.6, 0.8, 1); });
    for (const q of s.qanats) { const dx = toward(q.x, q.x2), dz = toward(q.y, q.y2), d = Math.hypot(dx, dz), n = Math.floor(d / 4); for (let i = 0; i <= n; i++) images(q.x + (dx * i) / n, q.y + (dz * i) / n, reach, (X, Z) => shafts.add(X, 0, Z, i === n ? 1.5 : 1, i)); }
    for (const q of s.walls) { const a = q.cells[0], b = q.cells.at(-2) ?? q.cells.at(-1), ax = (a % N) + 1, az = (a / N | 0) + 0.5, dx = toward(ax, (b % N) + 1), dz = toward(az, (b / N | 0) + 0.5), n = Math.max(1, Math.round(Math.hypot(dx, dz))), yaw = Math.atan2(dz, dx); for (let i = 0; i <= n; i++) { const x = ax + (dx * i) / n, z = az + (dz * i) / n, k = (Math.floor(z) & 255) * N + (Math.floor(x) & 255); images(x, z, Math.min(reach, 128), (X, Z) => bricks.add(X, s.B[k] - q.h - 0.25, Z, 1, yaw, 0, Math.max(0.05, q.h * 0.8 + 0.25))); } }
    for (const k of still) k.end();
  }

  function beasts(s, dt, alpha, reach, night, now) {
    for (const k of lively) k.clear();
    const fresh = s.t !== lastT; lastT = s.t; const feet = [], cook = [];
    for (const c of s.caravans) {
      let q = strings.get(c.id);
      if (!q) { q = { x: c.x, z: c.y, ax: c.x, az: c.y, bx: c.x, bz: c.y, trail: [], walked: 0, gone: 0 }; if (c.k > 0) for (let i = Math.max(0, c.k - 4); i <= c.k; i++) { const g = c.path[i], X = (g % 64) * 4 + 2, Z = (g / 64 | 0) * 4 + 2, l = q.trail.at(-1); if (l) for (let e = 1; e <= 12; e++) q.trail.push([l[0] + (toward(l[0], X) * e) / 12, l[1] + (toward(l[1], Z) * e) / 12]); else q.trail.push([X, Z]); } strings.set(c.id, q); }
      if (fresh) { q.ax = q.bx; q.az = q.bz; q.bx = c.x; q.bz = c.y; } q.seen = s.t; q.c = c;
    }
    for (const [id, q] of strings) {
      const c = q.c, here = q.seen === s.t; if (!here) { q.gone += dt * 0.5; if (q.gone > c.n * 0.62 + 1) { strings.delete(id); continue; } }
      if (Math.hypot(toward(q.x, q.bx), toward(q.z, q.bz)) > 14) { q.x = q.bx; q.z = q.bz; q.trail = []; }
      const tx = q.ax + toward(q.ax, q.bx) * alpha, tz = q.az + toward(q.az, q.bz) * alpha, k = 1 - Math.exp(-dt * 0.45), mx = toward(q.x, tx) * k, mz = toward(q.z, tz) * k; q.x += mx; q.z += mz; const step = Math.hypot(mx, mz); q.walked += step; q.pace = (q.pace ?? 1) + ((step > dt * 0.06 ? 1 : 0) - (q.pace ?? 1)) * Math.min(1, dt * 3);
      const l = q.trail.at(-1); if (!l || Math.hypot(toward(l[0], q.x), toward(l[1], q.z)) > 0.2) { q.trail.push([q.x, q.z]); if (q.trail.length > 90) q.trail.shift(); }
      if (c.digging) { q.camp = true; }
      // the string follows in the leader's steps
      let px = q.x, pz = q.z, i = q.trail.length - 1, run = 0; const fol = c.kind === 'folk', good = c.load > 0 ? GOOD[c.good] : fol ? [0.6, 0.45, 0.3] : [0.5, 0.42, 0.34];
      for (let j = 0; j < c.n; j++) {
        const want = j * 0.62 - q.gone; if (want < 0) continue; let ok = j === 0;
        while (i >= 0) { const g = q.trail[i], d = Math.hypot(toward(px, g[0]), toward(pz, g[1])); if (run + d >= want) { const f2 = d > 0 ? (want - run) / d : 0; q.o = [px + toward(px, g[0]) * f2, pz + toward(pz, g[1]) * f2, Math.atan2(-toward(pz, g[1]), -toward(px, g[0]))]; ok = true; break; } run += d; px = g[0]; pz = g[1]; i--; }
        if (!ok) break; const o = q.o ?? [px, pz, 0], yaw = j === 0 && i >= 0 ? Math.atan2(-toward(q.z, q.trail[Math.max(0, q.trail.length - 3)][1]), -toward(q.x, q.trail[Math.max(0, q.trail.length - 3)][0])) : o[2]; const X = j ? o[0] : q.x, Z = j ? o[1] : q.z, off = (hash(id + j) - 0.5) * 0.14;
        const wx = X - Math.sin(yaw) * off, wz = Z + Math.cos(yaw) * off; if (here || want > 0) feet.push(wx, wz);
        images(((wx % N) + N) % N, ((wz % N) + N) % N, reach, (a, b) => { camels.add(a, 0, b, 0.92 + 0.16 * hash(id * 3 + j), yaw, q.walked * 11 + j * 1.9, q.pace, hash(id + j * 7), ...good, j % 4 === 0 ? 2 : 1); if (j % 3 === 1 || (fol && j % 3)) walker(fol && j % 2 ? 1 : 0, a - Math.sin(yaw) * 0.42, b + Math.cos(yaw) * 0.42, yaw, id + j, q.pace, now, look.dress[(hash(id + j) * 3) | 0]); });
      }
      if (night > 0.15 && (c.rest > 4 || c.digging)) cook.push([c.x + 0.9, c.y + 0.4]);
      if (c.digging) for (let j = 0; j < 8; j++) { const a = j * 0.9 + now * 0.05, r = 1 + 2.2 * hash(j + c.id) + Math.sin(now * 0.3 + j) * 0.5; images(c.x, c.y, reach, (X, Z) => walker(2, X + Math.cos(a) * r, Z + Math.sin(a) * r, a + 1.57, j + c.id, 0.6, now, look.dress[j % 3])); }
    }
    if (bandsAt.size > s.bands.length) for (const id of bandsAt.keys()) if (!s.bands.some((b) => b.id === id)) bandsAt.delete(id);
    for (const b of s.bands) {
      let q = bandsAt.get(b.id); if (!q) bandsAt.set(b.id, q = { x: b.x, z: b.y }); q.x += toward(q.x, b.x) * (1 - Math.exp(-dt * 0.8)); q.z += toward(q.z, b.y) * (1 - Math.exp(-dt * 0.8));
      const yaw = Math.atan2(toward(b.y, b.ty), toward(b.x, b.tx)), n = Math.min(26, b.herd / 3 | 0);
      images(((q.x % N) + N) % N, ((q.z % N) + N) % N, reach, (X, Z) => {
        if (!b.moving) for (let i = 0; i < 3 + (b.herd / 25 | 0); i++) tents.add(X + Math.cos(i * 2.2 + b.id) * 1.5, 0, Z + Math.sin(i * 2.2 + b.id) * 1.5, 1, i * 2.2 + b.id + 1.6, i);
        for (let i = 0; i < n; i++) { const r = b.moving ? 1.6 : 3.4, a = hash(i + b.id) * 6.28 + Math.sin(now * 0.05 + i) * 0.7, d = r * (0.35 + hash(i * 3 + b.id)), c = hash(i * 7) < 0.6 ? 0.1 : 0.6; goats.add(X + Math.cos(a) * d, 0, Z + Math.sin(a) * d, 1, b.moving ? yaw : a + i, now * (b.moving ? 7 : 1) + i, b.moving ? 1 : 0.15, hash(i), c, c * 0.8, c * 0.65, 1); }
        for (let i = 0; i < 4; i++) { camels.add(X + Math.cos(i * 1.7) * 2.1, 0, Z + Math.sin(i * 1.7) * 2.1, 1, b.moving ? yaw : i * 2, now * 5 + i, b.moving ? 1 : 0, hash(i + b.id), 0.3, 0.1, 0.08, b.moving ? 1 : 0); walker(i & 1, X + Math.cos(i * 1.4 + now * 0.03) * 1.2, Z + Math.sin(i * 1.4 + now * 0.03) * 1.2, i * 1.4 + now * 0.03 + 1.57, i + b.id, 0.4, now, look.dress[i % 3]); }
      });
      if (night > 0.1 && !b.moving) cook.push([b.x, b.y]);
    }
    for (const c of s.crews) for (let j = 0; j < 12; j++) { // to and fro with baskets
      const k = (j + 0.5) / 12, u = (now * 0.09 + hash(j + c.id)) % 2, v = u < 1 ? u : 2 - u, x = c.x + c.dx * k, z = c.y + c.dy * k, X0 = x + (c.x + c.dx / 2 + c.ox - x) * v * 0.9, Z0 = z + (c.y + c.dy / 2 + c.oy - z) * v * 0.9;
      images(((X0 % N) + N) % N, ((Z0 % N) + N) % N, reach, (X, Z) => walker(u < 1 ? 2 : 0, X, Z, Math.atan2(c.dy / 2 + c.oy - c.dy * k, c.dx / 2 + c.ox - c.dx * k) + (u < 1 ? 0 : 3.14), j + c.id, 1, now, look.dress[j % 3])); }
    // townspeople about their errands
    const e = U.uFocus.value; for (const t of s.towns) { if (Math.hypot(toward(e.x, t.x), toward(e.z, t.y)) > 40) continue; const L = doors.get(t.id); if (!L?.length) continue; const n = Math.min(14, 3 + t.pop / 22 | 0) * (night > 0.6 ? 0.3 : 1) * (t.ill > 0 ? 0.25 : 1); for (let i = 0; i < n; i++) { const A = L[(i * 5) % L.length], sp = 0.045 + 0.02 * hash(i), u = (now * sp + hash(i + t.id)) % 2, v = u < 1 ? u : 2 - u, ax = t.x + 0.5 + Math.cos(i) * 0.7, az = t.y + 0.5 + Math.sin(i) * 0.7, dx = A.x - ax, dz = A.z - az, side = Math.sin(v * 3.14) * 0.4; images(t.x, t.y, 60, (X, Z, ox, oz) => walker(i % 4 === 1 ? 1 : 0, ax + dx * v - dz * side * 0.3 + ox, az + dz * v + dx * side * 0.3 + oz, Math.atan2(dz, dx) + (u < 1 ? 0 : 3.14), i + t.id, 1, now, look.dress[i % 3])); } }
    // fires
    const L = []; if (night > 0.08) { for (const c of cook) images(c[0], c[1], reach, (X, Z) => { fires.add(X, 0, Z, 1, 0, hash(c[0])); L.push([X, land.height(c[0], c[1]) + 0.25, Z, 2.2]); }); for (const h of hearths) { fires.add(h[0], 0, h[1], 0.8, 0, hash(h[0])); L.push([h[0], h[3] + 0.3, h[1], 2.8]); } }
    L.sort((a, b) => Math.hypot(a[0] - e.x, a[2] - e.z) - Math.hypot(b[0] - e.x, b[2] - e.z));
    cookSmoke = L.slice(0, 5).map((q) => [q[0], q[1], q[2], 0.3]);
    U.uFires.value.forEach((v, i) => { const q = L[i]; if (q) v.set(q[0], q[1], q[2], q[3] * (0.85 + 0.15 * Math.sin(now * 9 + i * 3) * Math.sin(now * 5.3 + i))); else v.set(0, 0, 0, 0); });
    for (const k of lively) k.end();
    return feet;
  }
  const bandsAt = new Map();

  // footprints: a map of the whole world that the wind slowly wipes
  const track = target(1024, 1024, { type: THREE.UnsignedByteType, format: THREE.RedFormat }), tg = new THREE.BufferGeometry(), tp = new THREE.BufferAttribute(new Float32Array(4000 * 3), 3); tg.setAttribute('position', tp);
  const dots = new THREE.Points(tg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uAdd: { value: 0.1 }, uSize: { value: 2.4 } }, vertexShader: 'precision highp float; in vec3 position; uniform float uSize; void main() { gl_Position = vec4(fract(position.xy / 256.) * 2. - 1., 0., 1.); gl_PointSize = uSize; }', fragmentShader: 'precision highp float; uniform float uAdd; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(uAdd * smoothstep(1., .2, d)); }', blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true }));
  dots.frustumCulled = false; const dotScene = new THREE.Scene(); dotScene.add(dots); const wipe = pass('uniform float uK; out vec4 o; void main() { o = vec4(uK); }', { uK: { value: 0.99 } }, { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, transparent: true });
  U.uTrack.value = track.texture; let wiped = 9, printed = 0; const flat = new THREE.Camera();
  function print(pts, add, size) { const n = Math.min(4000, pts.length / 2); for (let i = 0; i < n; i++) { tp.array[i * 3] = pts[i * 2]; tp.array[i * 3 + 1] = pts[i * 2 + 1]; } tp.needsUpdate = true; tg.setDrawRange(0, n); dots.material.uniforms.uAdd.value = add; dots.material.uniforms.uSize.value = size; gl.setRenderTarget(track); gl.render(dotScene, flat); }
  function oldRoads(s) { gl.setRenderTarget(track); gl.clear(true, false, false); for (const k in s.roads) { const P = s.roads[k].path.map((g) => [(g % 64) * 4 + 2, (g / 64 | 0) * 4 + 2]); const pts = []; for (let i = 1; i + 2 < P.length; i++) { const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]].map((q) => [P[i][0] + toward(P[i][0], q[0]), P[i][1] + toward(P[i][1], q[1])]); for (let t = 0; t < 1; t += 0.045) { const f1 = (j) => ((1 - t) ** 3 * a[j] + (3 * t ** 3 - 6 * t * t + 4) * b[j] + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c[j] + t ** 3 * d[j]) / 6; pts.push(f1(0) + N, f1(1) + N); } } for (let o = 0; o < pts.length; o += 8000) print(pts.slice(o, o + 8000), 0.17, 3); } }

  // sun's-eye view of whatever stands near the focus
  const depth = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.compareFunction = THREE.LessEqualCompare; const castRT = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: depth, format: THREE.RedFormat, type: THREE.UnsignedByteType });
  const leafRT = new THREE.WebGLRenderTarget(1024, 1024, { samples: 4, format: THREE.RGFormat, type: THREE.HalfFloatType, resolveDepthBuffer: false });
  // a leaflet slips between the samples as it sways, and its shadow would flicker: each picture is laid over the last ones, over a tenth of a second
  const leafy = [0, 1].map(() => target(1024, 1024, { format: THREE.RGFormat, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping })), was = new THREE.Matrix4(), wasSun = new THREE.Vector3(), over = pass('out vec4 o; uniform sampler2D uNew; uniform sampler2D uOld; uniform mat4 uBack; uniform mat4 uForth; uniform float uK; void main() { vec2 a = textureLod(uNew, uv, 0.).rg, q = (uBack * vec4(uv * 2. - 1., 0., 1.)).xy, b = textureLod(uOld, q * .5 + .5, 0.).rg; b.g = b.g * uForth[2][2] + b.r * .5 * (uForth * vec4(q, 0., 1.)).z; o = vec4(mix(b, a, any(greaterThan(abs(q), vec2(1.))) ? 1. : uK), 0., 1.); }', { uNew: { value: leafRT.texture }, uOld: { value: null }, uBack: { value: new THREE.Matrix4() }, uForth: { value: new THREE.Matrix4() }, uK: { value: 1 } });
  function settle(dt) { const u = over.uniforms, d = U.uKeyDir.value, M = U.uCastM.value; u.uBack.value.copy(M).invert().premultiply(was); u.uForth.value.copy(u.uBack.value).invert(); u.uK.value = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 10) + d.distanceTo(wasSun) * 100) : 1; u.uOld.value = leafy[0].texture; draw(gl, over, leafy[1]); leafy.reverse(); U.uLeaves.value = leafy[0].texture; was.copy(M); wasSun.copy(d); }
  U.uCast.value = depth; U.uLeaves.value = leafy[0].texture; const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), eye = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function cast(cam, dist, dt) { // its texels keep still on the ground close by, whatever the sun and the eye do, or the edges of shadows boil
    const c = U.uFocus.value, r = Math.min(150, 9 * 1.25 ** Math.max(0, Math.ceil(Math.log(dist / 9.5) / Math.log(1.25)))), deep = r * 1.5 + 30, d = U.uKeyDir.value; const px = (2 * r) / 1024;
    sunCam.left = sunCam.bottom = -r; sunCam.right = sunCam.top = r; sunCam.near = 0; sunCam.far = deep * 2; sunCam.position.copy(d).multiplyScalar(deep).add(c); sunCam.up = up; sunCam.lookAt(c.x, c.y, c.z); sunCam.updateMatrixWorld();
    eye.set(Math.round(c.x / 4) * 4, Math.round(c.y), Math.round(c.z / 4) * 4).applyMatrix4(sunCam.matrixWorldInverse); sunCam.left -= ((eye.x % px) + px) % px - px; sunCam.right = sunCam.left + 2 * r; sunCam.bottom -= ((eye.y % px) + px) % px - px; sunCam.top = sunCam.bottom + 2 * r; sunCam.updateProjectionMatrix();
    U.uCastM.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse); U.uCastBias.value = (0.012 + px * 1.5) / (deep * 2);
    U.uCastOn.value = d.y > 0.01 ? 1 : 0; U.uCast.value = null; gl.setRenderTarget(castRT); gl.setClearColor(0xffffff, 1); gl.clear(true, true, false); gl.render(w.castScene, cam); U.uCastDeep.value = deep * 2; gl.setRenderTarget(leafRT); gl.setClearColor(0, 0); gl.clear(true, true, false); gl.render(w.leafScene, cam); settle(dt); U.uCast.value = depth;
  }

  return {
    restart(l, world) { look = l; [palmA, palmB] = world === 'stars' ? gold : date; houses = styles[world]; camels = herd[world === 'stars' ? 1 : 0]; l.dress.forEach((c, i) => U.uDress.value[i].set(...c)); strings.clear(); bandsAt.clear(); layouts.clear(); }, scene: w.scene, castScenes: [w.castScene, w.leafScene], track, strings, bandsAt, get smokes() { return [...smokes.slice(0, 8), ...cookSmoke]; },
    update({ dt, speed, alpha, now, cam, dist, night, first }) {
      const s = sim(), reach = Math.min(330, Math.max(110, dist * 3.2)); since += dt;
      U.uNightness.value = night; U.uFireOn.value = Math.min(1, night * 1.4);
      if (first) oldRoads(s);
      const all = looked(cam) || first; if (growing || all) { growing = false; plant(s, reach, cam.position); } if (since > 0.5 || all) { since = 0; growing = !all; build(s, reach, night); } // the plants a frame after the rest
      const feet = beasts(s, dt * Math.max(1, speed), alpha, reach, night, now); printed += dt; wiped += dt;
      if (printed > 0.25 && feet.length) { printed = 0; print(feet, 0.06, 2.4); }
      if (wiped > 1.5) { wiped = 0; wipe.uniforms.uK.value = 1 - 0.006 * (0.4 + U.uWind.value.w); draw(gl, wipe, track); }
      sunned += dt; if (dist < 40 || sunned > 0.025 || first) { cast(cam, dist, first ? 0 : sunned); sunned = 0; }
    },
  };
}
