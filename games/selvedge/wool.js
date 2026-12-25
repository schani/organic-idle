// The cloth and its warp: knots read from a data texture, shaded as wool in the fragment shader.
import * as THREE from 'three';
import { DYES } from './motif.js';
import { W } from './cloth.js';
import { patch, light, NOISE } from './light.js';

export const K = 0.01; // one knot, in room units

// Dyes thin out toward these washed tones, keeping their hue, as weak baths do on wool.
const WASHED = [[230, 216, 186], [208, 144, 116], [134, 152, 160], [222, 198, 144], [152, 124, 98], [154, 160, 120], [198, 126, 130], [116, 108, 102]];
const RICH = [[232, 219, 190], [140, 40, 30], [30, 42, 68], [194, 146, 62], [60, 38, 27], [72, 86, 54], [112, 24, 48], [26, 23, 25]];
export function dyeColour(d, level) { // level 0..1
  const t = Math.min(1, Math.max(0, level)) ** 0.75, m = DYES[d].rgb;
  const mix = (a, b, k) => a.map((v, i) => Math.round(Math.sqrt(v * v + (b[i] * b[i] - v * v) * k)));
  return t < 0.6 ? mix(WASHED[d], m, t / 0.6) : mix(m, RICH[d], (t - 0.6) / 0.4);
}
let palTex;
export function paletteTexture() {
  if (palTex) return palTex;
  const px = new Uint8Array(8 * 16 * 4);
  for (let d = 0; d < 8; d++) for (let l = 0; l < 16; l++) px.set([...dyeColour(d, l / 12.5), 255], (l * 8 + d) * 4);
  palTex = new THREE.DataTexture(px, 8, 16, THREE.RGBAFormat);
  palTex.colorSpace = THREE.SRGBColorSpace;
  palTex.needsUpdate = true;
  return palTex;
}

export const WOOL = /* glsl */`
uniform sampler2D tCells, tTones, tPal;
uniform float uRows, uTense, uSeed;
varying vec2 vK;
const float NW = 256.;
float gRows;
float cellAt(ivec2 c) { return floor(texelFetch(tCells, c, 0).r * 255. + .5); }
// rgb of one knot, a = kind: 1 pile, 2 flat weave, 3 silk, 4 moth hole, 0 bare warp
vec4 knot(vec2 k) {
  ivec2 c = ivec2(clamp(floor(k.x), 0., NW - 1.), int(floor(k.y)));
  if (c.y < 0 || float(c.y) >= gRows) return vec4(0.);
  float v = cellAt(c), kind = 1.;
  if (v >= 128.) { v -= 128.; kind = 4.; }
  if (v >= 64.) { v -= 64.; if (kind < 2.) kind = 3.; }
  if (v >= 32.) return vec4(0.);
  if (v >= 16.) { v -= 16.; kind = 2.; }
  float tone = floor(texelFetch(tTones, ivec2(int(v), c.y), 0).r * 255. + .5);
  vec3 col = texelFetch(tPal, ivec2(int(v), int(min(tone, 15.))), 0).rgb;
  vec2 r = h22(vec2(c) + uSeed);
  float batch = vn(vec2(v * 7.3, float(c.y) * .11 + uSeed)) - .5;
  col *= 1. + batch * .34 + (r.x - .5) * .17;
  col = mix(col, col * col * 1.5 + .02, (r.y - .5) * .24);
  col = mix(vec3(dot(col, vec3(.3, .55, .15))), col, .90);
  return vec4(col, kind);
}
struct Wool { vec3 col; float kind; float cover; vec3 n; float ao; float lean; float h; };
Wool wool(vec2 p, vec2 px) {
  Wool o;
  float d = max(px.x, px.y);              // knots per pixel
  float near = 1. - smoothstep(.13, .30, d), mid = 1. - smoothstep(.3, .8, d);
  // rows bow with tension, columns wander: nobody weaves on graph paper
  vec2 g = p;
  g.x += (vn(vec2(p.x * .03, p.y * .045) + uSeed) - .5) * 1.5 + (vn(p * vec2(.3, .5)) - .5) * .34 * mid;
  g.y += (vn(vec2(p.x * .018, p.y * .02) + 40. + uSeed) - .5) * (2. + 5. * uTense) * smoothstep(0., 24., uRows - p.y) + (vn(p * vec2(.45, .3) + 9.) - .5) * .36 * mid;
  // hand-brushed pile: broad patches lie differently and catch the window
  o.lean = (fbm(p * vec2(.018, .024) + uSeed) - .47) * 1.5 + (vn(p * vec2(.09, .13) + 5.) - .5) * .42;

  // far: four samples of soft-edged knots
  vec4 sum = vec4(0.); float kind = 0., cover = 0.;
  int taps = near > .98 ? 1 : 4;
  for (int i = 0; i < taps; i++) {
    vec2 o2 = vec2(i == 0 ? .125 : i == 1 ? -.375 : i == 2 ? .375 : -.125, i == 0 ? .375 : i == 1 ? .125 : i == 2 ? -.125 : -.375);
    vec2 q = g + o2 * px;
    q += vec2((vn(q * vec2(6.5, 1.8)) - .5) * .7, .16 + (vn(q * vec2(5.2, 2.4) + 31.) - .5) * .9) * .8;
    vec4 k = knot(q);
    if (k.a > .5) { sum += vec4(k.rgb, 1.); kind = max(kind, k.a); cover += 1. / float(taps); }
  }
  o.cover = cover; o.kind = kind;
  o.col = cover > 0. ? sum.rgb / sum.a : vec3(0.);
  vec2 f = fract(g) - .5, c = floor(g);
  vec2 e = abs(f) * 2.;
  float dome = (1. - .8 * pow(min(e.x, 1.), 3.)) * (1. - pow(min(e.y, 1.), 2.6));
  o.h = mix(.75, dome, mid);
  o.ao = mix(1.08, mix(.82, 1.20, dome), mid) * (.90 + .20 * vn(g * vec2(3.1, 2.3)));
  o.n = vec3(f.x * .5, f.y * .7 - .25, 1.);
  o.n.xy *= mix(.3, 1., mid);

  // near: walk down through leaning strands of pile until one is hit
  if (near > .01 && kind > .5 && (kind < 1.5 || kind > 2.5)) {
    vec2 lean = vec2(.20 * o.lean + (vn(g * .7) - .5) * .5, .95 + .3 * (vn(g * .55 + 20.) - .5));
    vec3 col = vec3(0.); float hit = 0., hh = 0.; vec2 side = vec2(0.);
    const float DENS = 4.6;
    float dith = h21(gl_FragCoord.xy) / 13.;
    for (int i = 0; i < 13; i++) {
      float h = 1. - float(i) / 13. - dith;
      vec2 q = g + lean * h * h * .95 - vec2(0., .30);
      vec2 sc = q * DENS + vec2(0., h * .2), id = floor(sc), l = fract(sc) - .5;
      vec2 r = h22(id + uSeed);
      l -= (r - .5) * .55;
      vec2 kf = abs(fract((id + .5) / DENS) - .5) * 2.;             // where in its knot the strand is rooted
      float tall = (.50 + .50 * r.x) * (1. - .42 * pow(kf.x, 3.)) * (1. - .55 * pow(kf.y, 3.));
      float rad = mix(.62, .30, h / max(tall, .01));
      float dist = length(l * vec2(1., .55));
      if (h <= tall && dist < rad) {
        vec4 k = knot((id + .5) / DENS);
        if (k.a > .5) { col = k.rgb * (.80 + .42 * r.y); hh = h; side = l / rad; hit = 1.; if (k.a > 3.5) kind = 4.; break; }
      }
    }
    if (hit < .5) { vec4 k = knot(g); col = k.a > .5 ? k.rgb * .34 : vec3(.22, .17, .11); hh = 0.; }
    float ply = .9 + .2 * vn(g * vec2(26., 5.));
    float ao = mix(.34, 1.45, smoothstep(0., .85, hh)) * ply * (1. - .22 * dot(side, side) * hit);
    o.col = mix(o.col * o.ao, col * ao, near); o.ao = 1.;
    o.h = mix(o.h, hh, near);
    o.n = mix(o.n, vec3(side.x * .75, side.y * .35 - .35, 1.), near);
  }
  o.n.xy += vec2(o.lean * .55, (vn(p * .02 + 70.) - .5) * .5);
  if (kind > 1.5 && kind < 2.5) { // flat-woven end
    float rib = abs(fract(g.x * .5 + .25 * mod(c.y, 2.)) - .5) * 2.;
    o.ao = .62 + .5 * rib; o.n = vec3((rib - .5) * .8, -(f.y) * .9, 1.); o.lean = 0.;
  }
  if (kind > 3.5) { // moths have been here: warp and weft show through
    float wp = smoothstep(.5, .1, abs(f.x)), wf = smoothstep(.55, .2, abs(f.y));
    vec3 base = vec3(.60, .49, .34) * (.35 + .75 * max(wp, wf * .8));
    o.col = mix(o.col, base, .86); o.ao = 1.; o.n = vec3(f.x, f.y, 1.); o.lean = 0.;
  }
  return o;
}
`;

const CLOTH_VERT = /* glsl */`
attribute vec2 aK; varying vec2 vK;
uniform float uTop, uEdge, uTan, uRoll, uFrom, uSpan;
vec3 along(float s, out vec3 nn) {
  float y = uEdge - s * ${K};
  if (y >= uTan) { nn = vec3(0., 0., 1.); return vec3(0., y, 0.); }
  float a = min((uTan - y) / uRoll, 3.6);
  nn = vec3(0., -sin(a), cos(a));
  return vec3(0., uTan - uRoll * sin(a), uRoll * (cos(a) - 1.));
}
`;

export class ClothMesh {
  constructor(cloth, segments = 260) {
    const cap = cloth.cells.length / W;
    this.cloth = cloth;
    this.tCells = new THREE.DataTexture(cloth.cells, W, cap, THREE.RedFormat);
    this.tTones = new THREE.DataTexture(cloth.tones, 8, cap, THREE.RedFormat);
    for (const t of [this.tCells, this.tTones]) { t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; }
    const u = this.u = {
      tCells: { value: this.tCells }, tTones: { value: this.tTones }, tPal: { value: paletteTexture() },
      uRows: { value: 0 }, uTop: { value: 0 }, uEdge: { value: 1 }, uTan: { value: 0 }, uRoll: { value: 0.12 }, uFrom: { value: -3 }, uSpan: { value: 220 }, uOld: { value: 0 },
      uTense: { value: 0.3 }, uSeed: { value: (cloth.border.reduce((a, b) => a * 7 + b, 1) % 97) + 0.5 }, uSweep: { value: 1 }, uDir: { value: 1 }, uLoose: { value: 0 },
    };
    const g = new THREE.BufferGeometry(), pos = [], idx = [];
    for (let j = 0; j <= segments; j++) for (let i = 0; i <= 1; i++) pos.push(i, j / segments);
    for (let j = 0; j < segments; j++) idx.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3);
    g.setAttribute('aK', new THREE.Float32BufferAttribute(pos, 2));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 2) * 3), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 2) * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    g.setIndex(idx);
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.FrontSide, transparent: true }), {
      key: 'wool', uniforms: u, vertHead: CLOTH_VERT,
      vertNormal: 'vec3 nn; vec3 pp = along(uFrom + aK.y * uSpan, nn); objectNormal = nn;',
      vert: `float s = uFrom + aK.y * uSpan; vK = vec2(aK.x * ${W}., uTop - s); transformed = pp + vec3((aK.x - .5) * ${W * K}, 0., 0.) + objectNormal * .012;`,
      fragHead: `uniform float uSweep, uDir, uLoose, uTop, uOld; ${WOOL}\nWool wl; vec3 threadN;`,
      colour: /* glsl */`
        vec2 kp = vK, kpx = fwidth(vK);
        if (kp.y < 0. || (uOld > .5 && kp.y >= uRows)) discard;
        float newest = uOld > .5 ? 1e6 : uRows - 1.;
        // the row being tied sits loose above the edge until the beater lands
        float gone = 1.;
        gRows = uRows;
        if (uOld < .5) {
          if (kp.y < newest) gRows = newest + step(.999, 1. - uLoose);
          else {
            float x = uDir > 0. ? kp.x : ${W}. - kp.x, done = uSweep * ${W}. - x;
            float lift = uLoose * (.55 + .5 * vn(vec2(kp.x * .8, newest)) + 1.4 * exp(-max(done, 0.) * .35));
            kp.y -= lift;
            gone = step(0., done) * step(newest - (.75 * vn(vec2(kp.x * 5.5, newest + 3.))) * uLoose, kp.y);
            kp.y = max(kp.y, newest + .01);
          }
        }
        // selvedge: the edge cord wavers
        float ex = min(kp.x, ${W}. - kp.x) + (vn(vec2(kp.y * .35, step(128., kp.x) * 50.)) - .5) * 1.1;
        wl = wool(kp, kpx);
        float cover = wl.cover * gone * smoothstep(-.15, .45, ex);
        // bare warp between carpets, seen as separate threads
        float tx = fract(kp.x) - .5, tw = fwidth(kp.x);
        float th = (1. - smoothstep(.20 - tw * .5, .20 + tw * .5 + .001, abs(tx))) * step(0., ex);
        float bare = kp.y >= newest - 1. ? 0. : (1. - wl.cover);
        float alpha = max(cover, bare * th);
        if (alpha < .02) discard;
        diffuseColor.rgb = mix(vec3(.80, .73, .60) * (.8 + .3 * vn(vec2(kp.x * 3., kp.y * 4. + kp.x))), wl.col * wl.ao, clamp(cover / max(alpha, .001), 0., 1.));
        diffuseColor.a = alpha;`,
      normal: 'normal = normalize(mix(normal, normalize(normal * wl.n.z + vec3(1., 0., 0.) * wl.n.x + normalize(cross(normal, vec3(1., 0., 0.))) * wl.n.y), wl.cover));',
      after: /* glsl */`
        float up = dot(normal, normalize(vec3(-.4, .5, .6)));
        outgoingLight = outgoingLight * (.98 + wl.lean * .16) + vec3(.020, .017, .013); // loose fibre scatters a little light
        vec3 sheen = (outgoingLight * .5 + dot(outgoingLight, vec3(.33)) * .5) * vec3(1.03, 1., .95);
        outgoingLight += sheen * smoothstep(.62, 1.05, up + wl.lean * .35) * .22 * wl.h;
        if (wl.kind > 2.5 && wl.kind < 3.5) {
          float g = pow(clamp(up + .12 * sin(vK.x * .05 + vK.y * .03 + vWP.y * 2.), 0., 1.), 6.);
          outgoingLight = outgoingLight * 1.08 + (sheen + .05) * g * 1.1;
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }
  touch() { this.tCells.needsUpdate = true; this.tTones.needsUpdate = true; }
  dispose() { this.tCells.dispose(); this.tTones.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export function warpMesh() {
  const u = { uPluck: { value: new THREE.Vector4(-99, 0, 0, -99) }, uShed: { value: 0 }, uTense: { value: 0.3 }, uHover: { value: -9 }, uBuzz: { value: 0 } };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.85, transparent: true, depthWrite: false }), {
    key: 'warp', uniforms: u,
    vertHead: 'varying vec2 vU;', vert: 'vU = uv;',
    fragHead: 'varying vec2 vU; uniform vec4 uPluck; uniform float uShed, uHover, uBuzz; float tN;',
    colour: /* glsl */`
      float y = vU.y, bow = sin(y * 3.14159);
      float x = vU.x * ${W}.;
      float amp = uPluck.y * bow * (exp(-abs(x - uPluck.x) * .55) + exp(-abs(x - uPluck.w) * .55));
      x += amp * sin(uPluck.z * 46. + y * 5.);
      x += uBuzz * bow * .22 * sin(x * 2.4 + uNow * 90.);
      float id = floor(x), f = fract(x) - .5 + (h21(vec2(id, 3.)) - .5) * .22;
      float w = fwidth(vU.x) * ${W}., r = .17 + .05 * h21(vec2(id, 9.));
      float a = 1. - smoothstep(r - w * .5, r + w * .5, abs(f));
      a *= min(1., r * 2.6 / w + .35);
      float back = mod(id, 2.);
      tN = f / r;
      float ply = .82 + .3 * vn(vec2(id * 7., y * 160. + f * 3.));
      diffuseColor.rgb = vec3(.86, .80, .68) * ply * mix(1., .68, back * uShed) * (1. - .22 * tN * tN);
      float hot = exp(-pow((id - floor(uHover)) * 1.4, 2.)) * step(0., uHover);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .93, .74), hot * .8);
      diffuseColor.a = a * .96;
      if (a < .02) discard;`,
    normal: 'normal = normalize(normal + vec3(clamp(tN, -1., 1.) * .9, 0., 0.));',
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W * K, 1), mat);
  m.receiveShadow = true;
  return { mesh: m, u };
}

/** A finished carpet laid out flat, both fringes loose, for the wall and the cutting. */
export const FRINGE = 13;
let flat = null;
export function portrait(gl, cloth, scale) {
  const w = W + 8, h = cloth.rows + 2 * FRINGE - 12, cap = cloth.cells.length / W;
  const px = Math.floor(w * scale), py = Math.floor(h * scale);
  const tex = (d, n) => { const t = new THREE.DataTexture(d, n, cap, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  if (!flat) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false,
      uniforms: { ...light, tCells: {}, tTones: {}, tPal: { value: paletteTexture() }, uRows: {}, uTense: { value: 0.35 }, uSeed: {}, uSize: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vK; uniform vec2 uSize; void main() { vK = uv * uSize; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`${NOISE}\n${WOOL}
        void main() {
          vec2 p = vK - vec2(4., ${FRINGE - 6}.), px = fwidth(vK); gRows = uRows;
          float ex = min(p.x, ${W}. - p.x) + (vn(vec2(p.y * .3, step(128., p.x) * 50.)) - .5) * 1.2;
          float low = p.y - 6., high = uRows - 6. - p.y, f = -min(low, high);
          vec4 o = vec4(0.);
          if (f < 0.) {
            Wool w = wool(p, px);
            vec3 n = normalize(w.n);
            float d = max(dot(n, normalize(vec3(-.55, .5, .72))), 0.);
            float fold = sin(p.x * .035 + sin(p.y * .012) * 1.3) * .035 + (vn(p * vec2(.02, .008)) - .5) * .10;
            vec3 c = w.col * w.ao * (.30 + .98 * d) * (1. + w.lean * .15 + fold);
            c += c * smoothstep(.72, 1., d + w.lean * .3) * .22 * w.h;
            if (w.kind > 2.5 && w.kind < 3.5) c = c * 1.1 + (c + .04) * pow(d, 7.) * .9;
            o = vec4(c, w.cover * smoothstep(-.2, .4, ex));
          } else if (ex > -.5) {
            // warp ends, knotted in bunches and let hang
            float side = step(high, low), b = floor(p.x / 4.), len = 5.2 + 2.6 * vn(vec2(b * .9, side * 9. + 3.));
            float x = fract(p.x / 4.) - .5, sway = (vn(vec2(b * 1.7 + side * 31., f * .22)) - .5) * .7 * smoothstep(0., 5., f);
            x -= sway;
            float wide = f < 1.8 ? mix(.5, .13, smoothstep(0., 1.6, f)) : mix(.16, .34, smoothstep(1.8, len, f));
            float strand = abs(fract(x * 9. / max(wide * 2., .2) + vn(vec2(b, f * .3)) * .6) - .5) * 2.;
            float knotted = 1. - smoothstep(.5, .75, length(vec2(x * 4.4, f - 1.9)));
            float a = max((1. - smoothstep(wide - .05, wide + .02, abs(x))) * step(f, len + 1.2 * vn(vec2(x * 30., b))), knotted);
            vec3 c = vec3(.80, .72, .57) * (.62 + .45 * strand) * mix(1., 1.08 - .6 * x, knotted) * (.86 + .2 * vn(vec2(b * 3., side)));
            o = vec4(c, a);
          }
          vec3 t = pow(max(o.rgb, 0.), vec3(1.12)) * vec3(1.30, 1.16, 1.);
          t = max(mix(vec3(dot(t, vec3(.3, .55, .15))), t, 1.08) - .006, 0.);
          t = mix(t, 1. - .55 * exp(-(t - .45) / .55), step(.45, t)); // shoulder
          gl_FragColor = vec4(pow(clamp(t, 0., 1.), vec3(1. / 2.2)), o.a);
        }`,
    });
    flat = { scene: new THREE.Scene(), cam: new THREE.Camera(), mat };
    flat.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  }
  const u = flat.mat.uniforms;
  u.tCells.value = tex(cloth.cells, W); u.tTones.value = tex(cloth.tones, 8); u.uRows.value = cloth.rows; u.uSize.value.set(w, h);
  u.uSeed.value = (cloth.border.reduce((a, b) => a * 7 + b, 1) % 97) + 0.5;
  const rt = new THREE.WebGLRenderTarget(px, py, { depthBuffer: false });
  const was = gl.getClearColor(new THREE.Color()), wasA = gl.getClearAlpha();
  gl.setClearColor(0, 0); gl.setRenderTarget(rt); gl.clear(); gl.render(flat.scene, flat.cam);
  const buf = new Uint8Array(px * py * 4);
  gl.readRenderTargetPixels(rt, 0, 0, px, py, buf);
  gl.setRenderTarget(null); gl.setClearColor(was, wasA);
  rt.dispose(); u.tCells.value.dispose(); u.tTones.value.dispose();
  const c = document.createElement('canvas'); c.width = px; c.height = py;
  const x = c.getContext('2d'), img = x.createImageData(px, py);
  for (let y = 0; y < py; y++) img.data.set(buf.subarray((py - 1 - y) * px * 4, (py - y) * px * 4), y * px * 4);
  x.putImageData(img, 0, 0);
  return c;
}
