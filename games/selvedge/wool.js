// The cloth and its warp: knots read from a data texture, shaded as wool, silk or knitting in the fragment shader.
import * as THREE from 'three';
import { DYESETS } from './motif.js';
import { W, FORMS } from './cloth.js';
import { patch, stillOf, light, NOISE } from './light.js';

export const K = 0.01; // one knot, in room units
export const TUBE = { n: FORMS.round.field, r: 1.06, k: (1.06 * 2 * Math.PI) / FORMS.round.field, row: 0.0222 };

// Dyes thin out toward these washed tones, keeping their hue, as weak baths do on wool.
const WASHED = [[230, 216, 186], [208, 144, 116], [134, 152, 160], [222, 198, 144], [152, 124, 98], [154, 160, 120], [198, 126, 130], [116, 108, 102]];
const RICH = [[232, 219, 190], [140, 40, 30], [30, 42, 68], [194, 146, 62], [60, 38, 27], [72, 86, 54], [112, 24, 48], [26, 23, 25]];
const lerp = (a, b, k) => a.map((v, i) => Math.round(Math.sqrt(v * v + (b[i] * b[i] - v * v) * k)));
const BATHS = Object.fromEntries(Object.entries(DYESETS).map(([w, set]) => [w, set.map(({ rgb }, d) => (w === 'home' ? [WASHED[d], rgb, RICH[d]] : [lerp(rgb, set[0].rgb, 0.5), rgb, rgb.map((v) => Math.round(v * 0.93))]))]));
export function dyeColour(d, level, world = 'home') { // level 0..1
  const t = Math.min(1, Math.max(0, level)) ** 0.75, [weak, m, rich] = BATHS[world][d];
  return t < 0.6 ? lerp(weak, m, t / 0.6) : lerp(m, rich, (t - 0.6) / 0.4);
}
const palettes = {};
export function paletteTexture(world) {
  if (palettes[world]) return palettes[world];
  const px = new Uint8Array(16 * 16 * 4);
  for (let d = 0; d < DYESETS[world].length; d++) for (let l = 0; l < 16; l++) px.set([...dyeColour(d, l / 12.5, world), 255], (l * 16 + d) * 4);
  const t = palettes[world] = new THREE.DataTexture(px, 16, 16, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

const YARN = /* glsl */`
uniform sampler2D tCells, tTones, tPal;
uniform float uRows, uTense, uSeed;
varying vec2 vK;
const float NW = 256.;
struct Wool { vec3 col; float kind; float cover; vec3 n; float ao; float lean; float h; };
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
  float tone = v < 8. ? floor(texelFetch(tTones, ivec2(int(v), c.y), 0).r * 255. + .5) : 12.;
  vec3 col = texelFetch(tPal, ivec2(int(v), int(min(tone, 15.))), 0).rgb;
  vec2 r = h22(vec2(c) + uSeed);
  float batch = vn(vec2(v * 7.3, float(c.y) * .11 + uSeed)) - .5;
  col *= 1. + batch * .34 + (r.x - .5) * .17;
  col = mix(col, col * col * 1.5 + .02, (r.y - .5) * .24);
  col = mix(vec3(dot(col, vec3(.3, .55, .15))), col, .90);
  return vec4(col, kind);
}
`;
const PILE = /* glsl */`
Wool pile(vec2 p, vec2 px) {
  Wool o;
  float d = max(px.x, px.y);              // knots per pixel
  float near = max(0., 1.09 - 1.09 * smoothstep(.13, .30, d) - .09), mid = 1. - smoothstep(.3, .8, d);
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
  if (near > 0. && kind > .5 && (kind < 1.5 || kind > 2.5)) {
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

/** Bound silk: warp threads side by side, each slipped a hair, glazed until it shimmers. */
const SILKEN = /* glsl */`
Wool silk(vec2 p, vec2 px) {
  Wool o;
  float d = max(px.x, px.y), near = 1. - smoothstep(.05, .13, d), mid = 1. - smoothstep(.22, .42, d);
  vec4 sum = vec4(0.); float kind = 0., cover = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 q = p + vec2(i == 0 ? .125 : i == 1 ? -.375 : i == 2 ? .375 : -.125, i == 0 ? .375 : i == 1 ? .125 : i == 2 ? -.125 : -.375) * px;
    float id = floor(q.x * 3.);
    q.y += (vn(vec2(id * .37, q.y * .22)) - .5) * 2.6 + (h21(vec2(id, 7.)) - .5) * 1.3;
    vec4 k = knot(q);
    if (k.a > .5) { sum += vec4(k.rgb, 1.); kind = max(kind, k.a); cover += .25; }
  }
  o.cover = cover; o.kind = kind; o.col = cover > 0. ? sum.rgb / sum.a : vec3(0.);
  float t = p.x * 3., id = floor(t), f = fract(t) - .5, across = 1. - 4. * f * f;
  float rib = abs(fract(p.y * .8 + .5 * mod(id, 2.)) - .5) * 2.;
  o.col *= .93 + .15 * h21(vec2(id, 5.)) + .10 * (vn(vec2(id * .7, p.y * .06)) - .5);
  o.ao = mix(1. + (.10 * abs(fract(p.x) - .5) * 4. - .10) * mid, (.74 + .34 * across) * (.86 + .18 * rib), near);
  // watered silk: the weft ribs lie over each other in long wandering bands
  float wave = p.y * .11 + vn(vec2(p.x * .013, p.y * .022) + uSeed) * 3.4 + vn(vec2(p.x * .045, p.y * .06)) * .7;
  o.lean = (vn(vec2(p.x * .035 + 9., wave * 2.4)) - .5) * .62 + (fbm(p * vec2(.012, .02) + uSeed) - .47) * 1.5;
  o.n = vec3(f * 1.1 * near + sin(p.x * .05 + vn(p * .012) * 5.) * .16, (rib - .5) * .30 * near + o.lean * .22, 1.);
  o.h = 1.;
  if (kind > 3.5) { o.col = mix(o.col, vec3(.86, .82, .74) * (.45 + .5 * across), .8); o.lean = 0.; }
  return o;
}
`;
/** Knitting: every stitch is a V whose legs are sheared halves of its cell, so each nests in the one below. */
const KNIT = /* glsl */`
Wool knit(vec2 p, vec2 px) {
  Wool o;
  float d = max(px.x, px.y), near = 1. - smoothstep(.22, .55, d);
  vec2 g = p + vec2((vn(p * vec2(.05, .09) + uSeed) - .5) * .5, (vn(p * vec2(.08, .05) + 31.) - .5) * .7);
  float i = floor(g.x), x = fract(g.x) - .5, u = abs(x), y2 = g.y - 1.25 * u + .42, j = floor(y2), v = fract(y2);
  vec4 k = knot(vec2(i + .5, j + .5));
  bool rib = k.a > 1.5 && k.a < 2.5;
  o.kind = k.a; o.cover = step(.5, k.a); o.col = k.rgb;
  float round_ = 1. - pow(abs(2. * v - 1.), 2.4), ends = smoothstep(.0, .13, u) * smoothstep(.5, .36, u);
  float ply = abs(fract((u * 2.1 + v * .9) * 2.4 + h21(vec2(i, j)) * .4) - .5) * 2.;
  float fuzz = vn(g * vec2(19., 13.)) * .5 + vn(g * vec2(47., 31.)) * .5;
  float body = round_ * (.42 + .58 * ends);
  o.h = mix(.7, body, near);
  o.ao = mix(1., (.30 + .92 * smoothstep(.02, .75, body)) * (.80 + .26 * ply) * (.86 + .28 * fuzz), near);
  o.n = mix(vec3(0., 0., 1.), vec3(sign(x) * ((u - .25) * 1.7 + (v - .5) * .5), (v - .5) * 1.5, 1.), near);
  o.n.xy += (fuzz - .5) * .35 * near;
  o.lean = (fbm(p * vec2(.03, .04) + uSeed) - .47) * 1.2;
  if (rib) { // knit two, purl two
    float c = mod(i, 4.), w = abs(fract((g.x) / 4.) - .25);
    if (c > 1.5) { float b = abs(fract(g.y + .5 * mod(i, 2.)) - .5) * 2.; o.ao = .34 + .30 * b; o.n = vec3(0., (b - .5) * .8, 1.); }
    o.n.x += (fract(g.x / 4.) < .5 ? (fract(g.x / 4.) - .25) * 2.6 : 0.); o.ao *= 1. - .35 * smoothstep(.12, .27, w) * step(w, .3);
  }
  if (k.a > 3.5) { float bar = smoothstep(.34, .12, abs(fract(g.y * 1.0) - .5)); o.col = mix(vec3(.05, .045, .05), o.col * .8, bar * .7); o.ao = 1.; o.lean = 0.; }
  return o;
}
`;
const FABRIC = { home: [PILE, 'pile'], ikat: [SILKEN, 'silk'], round: [KNIT, 'knit'] };

const CLOTH_VERT = /* glsl */`
attribute vec2 aK; varying vec2 vK; varying float vS;
uniform float uTop, uEdge, uTan, uRoll, uFrom, uSpan, uFront, uRows;
vec3 along(float s, out vec3 nn) {
  float y = uEdge - s * ${K};
  if (y >= uTan) { nn = vec3(0., 0., 1.); return vec3(0., y, 0.); }
  float a = min((uTan - y) / uRoll, 3.6);
  nn = vec3(0., -sin(a), cos(a));
  return vec3(0., uTan - uRoll * sin(a), uRoll * (cos(a) - 1.));
}
/** Ribbing draws the tube in; tight rows do too. */
float girth(float row, float s) { float r = min(row, uRows - row); return 1. - smoothstep(0., 12., s) * .085 * (1. - smoothstep(6., 26., r)) + .012 * sin(row * .11) + .008 * sin(row * .37); }
`;
const FLAT_POS = `float s = uFrom + aK.y * uSpan; vS = s; vK = vec2(aK.x * ${W}., uTop - s); transformed = pp + vec3((aK.x - .5) * ${W * K}, 0., 0.) + objectNormal * .012;`;
const TUBE_POS = `float s = uFrom + aK.y * uSpan; vS = s; vK = vec2(uFront + (aK.x - .5) * ${TUBE.n}., uTop - s); transformed = pp;`;

export class ClothMesh {
  constructor(cloth, segments = 260) {
    const cap = cloth.cells.length / W, tube = cloth.world === 'round', [glsl, fab] = FABRIC[cloth.world];
    this.cloth = cloth; this.segments = segments;
    this.tCells = new THREE.DataTexture(cloth.cells, W, cap, THREE.RedFormat);
    this.tTones = new THREE.DataTexture(cloth.tones, 8, cap, THREE.RedFormat);
    for (const t of [this.tCells, this.tTones]) { t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; }
    const u = this.u = {
      tCells: { value: this.tCells }, tTones: { value: this.tTones }, tPal: { value: paletteTexture(cloth.world) },
      uRows: { value: 0 }, uTop: { value: 0 }, uEdge: { value: 1 }, uTan: { value: 0 }, uRoll: { value: 0.12 }, uFrom: { value: -3 }, uSpan: { value: 220 }, uOld: { value: 0 }, uFront: { value: 0 },
      uTense: { value: 0.3 }, uSeed: { value: (cloth.border.reduce((a, b) => a * 7 + b, 1) % 97) + 0.5 }, uSweep: { value: 1 }, uDir: { value: 1 }, uLoose: { value: 0 },
    };
    const g = new THREE.BufferGeometry(), pos = [], idx = [], over = tube ? 96 : 1;
    for (let j = 0; j <= segments; j++) for (let i = 0; i <= over; i++) pos.push(i / over, j / segments);
    for (let j = 0; j < segments; j++) for (let i = 0; i < over; i++) { const a = j * (over + 1) + i, b = a + over + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('aK', new THREE.Float32BufferAttribute(pos, 2));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 2) * 3), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 2) * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    g.setIndex(idx);
    const part = (own) => {
      const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.FrontSide, transparent: !tube }), {
      key: `cloth-${cloth.world}`, uniforms: { ...u, ...own }, vertHead: CLOTH_VERT,
      vertNormal: tube
        ? `float ph = (aK.x - .5) * 6.28318, rr = ${TUBE.r} * girth(uTop - uFrom - aK.y * uSpan, uFrom + aK.y * uSpan); vec3 pp = vec3(sin(ph) * rr, uEdge - (uFrom + aK.y * uSpan) * ${TUBE.row}, cos(ph) * rr - ${TUBE.r}); objectNormal = vec3(sin(ph), 0., cos(ph));`
        : 'vec3 nn; vec3 pp = along(uFrom + aK.y * uSpan, nn); objectNormal = nn;',
      vert: tube ? TUBE_POS : FLAT_POS,
      fragHead: `uniform float uSweep, uDir, uLoose, uTop, uOld; varying float vS; ${YARN}${glsl}\nWool wl; vec3 threadN;`,
      colour: cloth.world === 'home' ? PILE_ROW : cloth.world === 'ikat' ? SILK_ROW : KNIT_ROW,
      normal: tube
        ? 'normal = normalize(normal * wl.n.z + normalize(cross(vec3(0., 1., 0.), normal)) * wl.n.x + vec3(0., 1., 0.) * wl.n.y);'
        : 'normal = normalize(mix(normal, normalize(normal * wl.n.z + vec3(1., 0., 0.) * wl.n.x + normalize(cross(normal, vec3(1., 0., 0.))) * wl.n.y), wl.cover));',
      after: cloth.world === 'home' ? PILE_GLOW : cloth.world === 'ikat' ? SILK_GLOW : KNIT_GLOW,
    });
      const o = new THREE.Mesh(Object.assign(new THREE.BufferGeometry(), { attributes: g.attributes, index: g.index }), mat); o.frustumCulled = false; o.receiveShadow = true; o.cut = own;
      return o;
    };
    // mesh and tail are drawn as they are, near the working edge and round the beam; flat is all of it, for the bolt in still.js
    this.mesh = part({ uFrom: { value: 0 }, uSpan: { value: 0 } });
    if (!tube) { this.tail = part({ uFrom: { value: 0 }, uSpan: { value: 0 } }); this.flat = part({}); this.flat.material = stillOf(this.flat.material); this.flat.layers.set(2); }
    this.all = tube ? [this.mesh] : [this.mesh, this.tail, this.flat];
    this.fab = fab;
  }
  /** Cuts a part to the rows from a to b below the working edge. */
  cut(o, a = -Infinity, b = Infinity) {
    const { uFrom, uSpan } = this.u, from = Math.max(a, uFrom.value), rows = Math.min(b, uFrom.value + uSpan.value) - from, n = Math.min(this.segments, Math.ceil(rows)); // no thinner than a row, or each pixel is shaded many times
    o.visible = uSpan.value > 1 && rows > 0; if (!o.visible) return;
    o.cut.uFrom.value = from; o.cut.uSpan.value = (rows * this.segments) / n; o.geometry.setDrawRange(0, (o.geometry.index.count / this.segments) * n);
  }
  touch() { this.tCells.needsUpdate = true; this.tTones.needsUpdate = true; }
  dispose() { this.tCells.dispose(); this.tTones.dispose(); for (const o of this.all) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } }
}

const BARE = /* glsl */`
        // bare warp, seen as separate threads
        float tx = fract(kp.x) - .5, tw = fwidth(kp.x);
        float th = (1. - smoothstep(.20 - tw * .5, .20 + tw * .5 + .001, abs(tx))) * step(0., ex);`;
const PILE_ROW = /* glsl */`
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
        wl = pile(kp, kpx);
        float cover = wl.cover * gone * smoothstep(-.15, .45, ex);${BARE}
        float bare = kp.y >= newest - 1. ? 0. : (1. - wl.cover);
        float alpha = max(cover, bare * th);
        if (alpha < .02) discard;
        diffuseColor.rgb = mix(vec3(.80, .73, .60) * (.8 + .3 * vn(vec2(kp.x * 3., kp.y * 4. + kp.x))), wl.col * wl.ao, clamp(cover / max(alpha, .001), 0., 1.));
        diffuseColor.a = alpha;`;
const PILE_GLOW = /* glsl */`
        float up = dot(normal, normalize(vec3(-.4, .5, .6)));
        outgoingLight = outgoingLight * (.98 + wl.lean * .16) + vec3(.020, .017, .013); // loose fibre scatters a little light
        vec3 sheen = (outgoingLight * .5 + dot(outgoingLight, vec3(.33)) * .5) * vec3(1.03, 1., .95);
        outgoingLight += sheen * smoothstep(.62, 1.05, up + wl.lean * .35) * .22 * wl.h;
        if (wl.kind > 2.5 && wl.kind < 3.5) {
          float g = pow(clamp(up + .12 * sin(vK.x * .05 + vK.y * .03 + vWP.y * 2.), 0., 1.), 6.);
          outgoingLight = outgoingLight * 1.08 + (sheen + .05) * g * 1.1;
        }`;
// above the shuttle the colour is already on the warp, thread by thread
const SILK_ROW = /* glsl */`
        vec2 kp = vK, kpx = fwidth(vK);
        if (kp.y < 0. || kp.y >= uRows) discard;
        gRows = uRows;
        float ex = min(kp.x, ${W}. - kp.x) + (vn(vec2(kp.y * .2, step(128., kp.x) * 50.)) - .5) * .5;
        float x = uDir > 0. ? kp.x : ${W}. - kp.x, open = smoothstep(-.4, .1, -(vS + step(uSweep * ${W}., x)));
        wl = silk(kp, kpx);
        float cover = wl.cover * smoothstep(-.15, .3, ex);${BARE}
        float strand = 1. - smoothstep(.36 - tw * .5, .40 + tw * .5, abs(tx));
        float alpha = mix(max(cover, (1. - wl.cover) * th), cover * mix(strand, .86, smoothstep(.3, .8, tw)), open);
        if (alpha < .02) discard;
        vec3 c = wl.col * wl.ao;
        c = mix(c, wl.col * (1.02 - 1.5 * tx * tx) * (.92 + .1 * vn(vec2(floor(kp.x) * 3., kp.y * .4))), open);
        c *= 1. - .34 * open * smoothstep(-7., 0., vS); // the open shed throws a shadow
        diffuseColor.rgb = mix(vec3(.88, .85, .78), c, clamp(cover / max(alpha, .001), 0., 1.));
        diffuseColor.a = alpha;`;
const SILK_GLOW = /* glsl */`
        float up = dot(normal, normalize(vec3(-.42, .34, .82)));
        vec3 own = outgoingLight;
        float g = pow(clamp(up + wl.lean * .13, 0., 1.), 9.);
        outgoingLight = own * (.86 + .30 * wl.lean) + (own * .75 + .055) * g * .95 * wl.cover;`;
const KNIT_ROW = /* glsl */`
        vec2 kpx = fwidth(vK);
        float around = mod(vK.x, ${TUBE.n}.);
        vec2 kp = vec2(around, vK.y - around / ${TUBE.n}.);
        gRows = uRows;
        if (kp.y < -.4 || kp.y > uRows + .4) discard;
        if (uOld < .5 && kp.y > uRows - 1. + .42 && around > uSweep * ${TUBE.n}.) discard;
        wl = knit(kp, kpx);
        if (wl.cover < .5) { // waste yarn between two pieces
          float v = fract(kp.y - 1.25 * abs(fract(kp.x) - .5)); if (kp.y > uRows - .2 && uOld < .5) discard;
          wl.col = vec3(.78, .76, .70); wl.ao = .35 + .65 * (1. - pow(abs(2. * v - 1.), 2.)); wl.n = vec3(0., (v - .5), 1.); wl.h = .3; wl.lean = 0.;
        }
        diffuseColor.rgb = wl.col * wl.ao;`;
const KNIT_GLOW = /* glsl */`
        float rim = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.);
        outgoingLight = outgoingLight * (1. + wl.lean * .14) + diffuseColor.rgb * rim * .35 + vec3(.010, .011, .013);`;

export function warpMesh(tone = [0.86, 0.80, 0.68]) {
  const u = { uPluck: { value: new THREE.Vector4(-99, 0, 0, -99) }, uShed: { value: 0 }, uTense: { value: 0.3 }, uHover: { value: -9 }, uBuzz: { value: 0 } };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.85, transparent: true, depthWrite: false }), {
    key: `warp${tone}`, uniforms: u,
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
      diffuseColor.rgb = vec3(${tone.map((v) => v.toFixed(2))}) * ply * mix(1., .68, back * uShed) * (1. - .22 * tN * tN);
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

/** A finished piece laid out flat: fringed at both ends, cut from the bolt, or a tube pressed double. */
export const FRINGE = 13;
export const extent = (cloth) => (cloth.world === 'round' ? { w: TUBE.n / 2 + 8, h: cloth.rows * 0.82 + 6 } : { w: W + 8, h: cloth.rows + 2 * FRINGE - 12 });
const flats = {};
export function portrait(gl, cloth, scale) {
  const { w, h } = extent(cloth), tube = cloth.world === 'round', cap = cloth.cells.length / W, [glsl, fab] = FABRIC[cloth.world];
  const px = Math.floor(w * scale), py = Math.floor(h * scale);
  const tex = (d, n) => { const t = new THREE.DataTexture(d, n, cap, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const flat = flats[cloth.world] ??= (() => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false,
      uniforms: { ...light, tCells: {}, tTones: {}, tPal: { value: paletteTexture(cloth.world) }, uRows: {}, uTense: { value: 0.35 }, uSeed: {}, uSize: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vK; uniform vec2 uSize; void main() { vK = uv * uSize; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`${NOISE}\n${YARN}${glsl}
        vec3 lit(Wool w, vec2 p, vec3 bend) {
          vec3 n = normalize(w.n + bend);
          float d = max(dot(n, normalize(vec3(-.55, .5, .72))), 0.);
          float fold = sin(p.x * .035 + sin(p.y * .012) * 1.3) * .035 + (vn(p * vec2(.02, .008)) - .5) * .10;
          vec3 c = w.col * w.ao * (.30 + .98 * d) * (1. + w.lean * .15 + fold);
          c += c * smoothstep(.72, 1., d + w.lean * .3) * .22 * w.h;
          if (${cloth.world === 'ikat' ? 'true' : 'w.kind > 2.5 && w.kind < 3.5'}) c = c * 1.05 + (c + .04) * pow(d, 7.) * ${cloth.world === 'ikat' ? '.55' : '.9'};
          return c;
        }
        void main() {
          vec4 o = vec4(0.); gRows = uRows;
          vec2 px = fwidth(vK);
          ${tube ? `
          vec2 p = vec2(vK.x - 4., (vK.y - 3.) / .82), pp = vec2(px.x, px.y / .82);
          float r = min(p.y, uRows - p.y), in_ = 4.5 * (1. - smoothstep(6., 26., r)), half_ = ${TUBE.n / 4}. - in_, u = (p.x - ${TUBE.n / 4}.) / half_;
          if (abs(u) < 1. && r > 3.) {
            float a = u * ${TUBE.n / 4}. + ${TUBE.n / 2}.;
            Wool w = knit(vec2(a, p.y), pp);
            o = vec4(lit(w, p, vec3(sign(u) * pow(abs(u), 7.) * 1.4, 0., 0.)), w.cover * smoothstep(1., .985, abs(u)));
          }` : `
          vec2 p = vK - vec2(4., ${FRINGE - 6}.);
          float ex = min(p.x, ${W}. - p.x) + (vn(vec2(p.y * .3, step(128., p.x) * 50.)) - .5) * 1.2;
          float low = p.y - 6., high = uRows - 6. - p.y, f = -min(low, high);
          if (f < 0.) {
            Wool w = ${fab}(p, px);
            o = vec4(lit(w, p, vec3(0.)), w.cover * smoothstep(-.2, .4, ex));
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
          }`}
          vec3 t = pow(max(o.rgb, 0.), vec3(1.12)) * ${cloth.world === 'home' ? 'vec3(1.30, 1.16, 1.)' : 'vec3(1.16, 1.12, 1.08)'};
          t = max(mix(vec3(dot(t, vec3(.3, .55, .15))), t, 1.08) - .006, 0.);
          t = mix(t, 1. - .55 * exp(-(t - .45) / .55), step(.45, t)); // shoulder
          gl_FragColor = vec4(pow(clamp(t, 0., 1.), vec3(1. / 2.2)), o.a);
        }`,
    });
    const o = { scene: new THREE.Scene(), cam: new THREE.Camera(), mat };
    o.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    return o;
  })();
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
