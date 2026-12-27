import * as THREE from 'three';
import { COMMON, LIGHT, NOISE } from './glsl.js';
import { DEPTH_FS } from './flora.js';

const HEAD = `precision highp float; precision highp int; uniform mat4 projectionMatrix, viewMatrix;\n`;
const FIELDS = /* glsl */ `
in vec3 position, normal, aCell, aWt; in vec2 aInfo;
// Beside the picture, or behind the globe: such corners need a place but no looks.
bool hidden(vec3 p, vec4 at){ float c = dot(p, normalize(uEye - p)); return abs(at.x) > at.w + .45 || abs(at.y) > at.w + .45 || (c < 0. && dot(p, p) - c * c < .94); }
vec4 mixA(){ vec4 a = cellA(aCell.x), b = cellA(aCell.y), c = cellA(aCell.z); return a * aWt.x + b * aWt.y + c * aWt.z; }
vec4 mixB(){ return cellB(aCell.x) * aWt.x + cellB(aCell.y) * aWt.y + cellB(aCell.z) * aWt.z; }
vec4 mixC(){ return cellC(aCell.x) * aWt.x + cellC(aCell.y) * aWt.y + cellC(aCell.z) * aWt.z; }
vec3 bloomTint(){ vec3 s = vec3(0.); float t = .001; for (int i = 0; i < 3; i++) { float c = i == 0 ? aCell.x : i == 1 ? aCell.y : aCell.z, w = i == 0 ? aWt.x : i == 1 ? aWt.y : aWt.z; vec4 a = cellA(c); w *= a.x * (1. - clamp(cellB(c).w, 0., 1.)); s += linTex(a.y, 0).rgb * w; t += w; } return s / t; }
`;

const LAND_VS = HEAD + COMMON + FIELDS + /* glsl */ `
out vec3 vPos, vN, vTint; out vec4 vA, vB; out vec2 vI; flat out vec4 vSite; flat out float vAmp; // the nearest mountain: no two are near the same ground
uniform vec4 uSites[9]; uniform float uAmp[9];
void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); if (hidden(position, gl_Position)) return;
  vA = mixA(); vB = mixB(); vTint = bloomTint(); vI = aInfo; vPos = position; vN = normal;
  float near = 9.; for (int i = 0; i < 9; i++) { float d = distance(normalize(position), uSites[i].xyz); if (d < near) { near = d; vSite = uSites[i]; vAmp = uAmp[i]; } } }`;

const LAND_FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos, vN, vTint; in vec4 vA, vB; in vec2 vI; out vec4 o;
${COMMON}${NOISE}${LIGHT}
flat in vec4 vSite; flat in float vAmp; uniform float uSea;
void main(){
  vec3 up = normalize(vPos), n = normalize(vN); float r = length(vPos), alt = r - uSea;
  if (alt < -.034) { o = vec4(.03, .06, .09, 1.); return; } // too deep to be seen
  float g1 = .5, g2 = .5;
  if (alt > -.024) { // the grain of anything deeper is lost in the water
    g1 = fbm3(up * 34.); g2 = vnoise(up * 190.);
    // bumps, so the ground has a grain like fired clay
    vec3 q = up * 95.; float b0 = vnoise(q), k = .45; vec3 grad = vec3(vnoise(q + vec3(k,0,0)), vnoise(q + vec3(0,k,0)), vnoise(q + vec3(0,0,k))) - b0;
    n = normalize(n - (grad - up * dot(grad, up)) * .42);
  }
  float slope = 1. - clamp(dot(normalize(vN), up), 0., 1.);
  float T = vB.x, W = vB.y, cover = vA.x;
#if WORLD == 1
  vec3 lush = mix(vec3(.10, .17, .10), vec3(.18, .24, .13), g1), dry = mix(vec3(.60, .30, .17), vec3(.74, .45, .27), g1), tundra = mix(vec3(.24, .24, .24), vec3(.22, .29, .27), g1);
#else
  vec3 lush = mix(vec3(.115, .23, .045), vec3(.22, .33, .07), g1), dry = mix(vec3(.60, .44, .20), vec3(.70, .56, .31), g1), tundra = mix(vec3(.28, .29, .17), vec3(.25, .33, .21), g1);
#endif
  vec3 soil = mix(dry, lush, smoothstep(.03, .20, W + (g1 - .5) * .14));
  soil = mix(tundra, soil, smoothstep(-8., 7., T + (g1 - .5) * 6.));
  soil = mix(soil, lush * mix(.85, .55, uNear), cover * .55);
  soil = mix(soil, vTint * .5, cover * .28);
  float rk = smoothstep(.13, .30, slope + (g1 - .5) * .12); rk = max(rk, smoothstep(.095, .125, alt + (g1 - .5) * .03));
  vec3 c = soil * (.8 + .4 * g2);
  // rock: warm strata in cream, terracotta and rose
  if (rk > 0.) {
    float band = r * 230. + g1 * 2.2 + vnoise(up * 9.) * 3.; float bi = floor(band), bf = fract(band);
    vec3 r1 = mix(vec3(.66, .43, .29), vec3(.80, .66, .48), h13(vec3(bi, 3., 1.))), r2 = mix(vec3(.66, .43, .29), vec3(.80, .66, .48), h13(vec3(bi + 1., 3., 1.)));
    vec3 rock = mix(r1, r2, smoothstep(.75, 1., bf)) * (.8 + .35 * g2); rock *= mix(.72, 1., smoothstep(0., .18, bf) * smoothstep(1., .9, bf) + .3);
    vec3 high = mix(vec3(.38, .33, .37), vec3(.58, .51, .50), g1 * .6 + g2 * .4);
    c = mix(c, mix(rock, high, smoothstep(.055, .11, alt)), rk);
  }
  if (alt < .013) {
    vec3 sand = mix(vec3(.66, .50, .30), vec3(.78, .65, .44), g2) * (.93 + .12 * vnoise(up * 520.));
    c = mix(sand, c, smoothstep(.0045, .0095, alt + (g1 - .5) * .006));
    float wetSand = smoothstep(.0035, .0, alt); c *= mix(1., .62, wetSand * step(0., alt));
    if (alt < 0.) c = mix(sand * .85, vec3(.30, .42, .36), smoothstep(0., .03, -alt)) * (.8 + .3 * g1);
  }
  // ash and embers on the cones
  float hot = 0.;
  { float d = distance(up, vSite.xyz);
    c = mix(c, mix(vec3(.13, .10, .11), vec3(.30, .20, .17), g2), smoothstep(.13, .05, d + g1 * .04) * smoothstep(.01, .05, vAmp) * .85);
    if (vSite.w > 0. && d < .16) hot = vSite.w * (smoothstep(.026, .012, d) + smoothstep(.62, .7, vnoise(up * 60. + vec3(0., 0., uTime * .02))) * smoothstep(.16, .05, d)); }
  // snow lies on the flats first
  float snow = smoothstep(.015, .10, vA.z + (g2 - .5) * .03) * smoothstep(.55, .25, slope); snow = max(snow, smoothstep(.115, .14, alt + g1 * .02) * smoothstep(.5, .2, slope) * smoothstep(16., 6., T));
  c = mix(c, vec3(.78, .82, .89), snow * step(-.002, alt));
  float cav = clamp(1. + vI.y * .55, .48, 1.12);
  float open = cav * mix(1., mix(.82, .58, uNear), cover * smoothstep(.0, .5, 1. - snow));
  vec3 col = lit(c * (.75 + .25 * cav), n, up, vPos, open, 0.);
  hot = min(hot, 1.); col = mix(col, mix(vec3(1.5, .20, .02), vec3(2.3, .95, .16), g2 * (.7 + .3 * sin(uTime * 3. + g1 * 20.))), hot);
  // wildfire
  float f = clamp(vB.z, 0., 1.); if (f > 0.) col = mix(col * (1. - .55 * f), vec3(1.9, .42, .04), f * smoothstep(.42, .75, vnoise(up * 110. + vec3(0., uTime * 1.6, 0.))));
  o = vec4(air(col, vPos), 1.);
}`;

const SEA_VS = HEAD + COMMON + FIELDS + /* glsl */ `
uniform float uSea; out vec3 vPos; out vec4 vA, vB, vC; out float vDepth;
void main(){ vec3 up = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(up * uSea, 1.); if (hidden(up * uSea, gl_Position)) return;
  vA = mixA(); vB = mixB(); vC = mixC(); vDepth = uSea - aInfo.x;
  float sw = sin(dot(up, vec3(31., 17., 23.)) + uTime * .9) * .0009 + sin(dot(up, vec3(-19., 41., 13.)) - uTime * .7) * .0007;
  vPos = up * (uSea + sw * smoothstep(0., .02, vDepth)); gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }`;
const SEA_FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos; in vec4 vA, vB, vC; in float vDepth; out vec4 o;
${COMMON}${NOISE}${LIGHT}
void main(){
  vec3 up = normalize(vPos), v = normalize(uEye - vPos); float d = max(vDepth, 0.);
#if WORLD == 2
  float rim = smoothstep(.02, .46, vC.x); d = mix(d, .0004, rim * rim * rim); // water lies pale under and around the turf
#endif
  float t = uTime;
  vec3 q = up * 46. + vec3(t * .22, t * .13, -t * .17), q2 = up * 120. - vec3(t * .3, -t * .24, t * .2);
  float k = .3, a0 = vnoise(q), b0 = vnoise(q2);
  vec3 g = (vec3(vnoise(q + vec3(k,0,0)), vnoise(q + vec3(0,k,0)), vnoise(q + vec3(0,0,k))) - a0) * .34 + (vec3(vnoise(q2 + vec3(k,0,0)), vnoise(q2 + vec3(0,k,0)), vnoise(q2 + vec3(0,0,k))) - b0) * .22;
  vec3 n = normalize(up - (g - up * dot(g, up)) * .55);
  float e = height(up), day = smoothstep(-.12, .22, e);
#if WORLD == 1
  vec3 shallow = vec3(.42, .40, .38), mid = vec3(.13, .20, .28), deep = vec3(.045, .070, .15);
#elif WORLD == 2
  vec3 shallow = vec3(.30, .66, .44), mid = vec3(.035, .33, .27), deep = vec3(.012, .150, .150);
#else
  vec3 shallow = vec3(.19, .55, .50), mid = vec3(.030, .245, .32), deep = vec3(.010, .088, .165);
#endif
  vec3 c = mix(shallow, mid, smoothstep(.0015, .012, d)); c = mix(c, deep, smoothstep(.010, .036, d));
  c *= .9 + .2 * fbm3(up * 7. + a0 * .3);
#if WORLD == 2
  { float s = fbm3(up * 3.2 + vec3(vnoise(up * 6. + t * .006)) * 1.6); c = mix(c * .72, c * 1.35 + vec3(.0, .02, .015), smoothstep(.30, .68, s)); } // slow currents, light over dark
#endif
  // plankton: milky, combed into swirls by the current
  float pk = smoothstep(.06, .55, vA.x);
  float swirl = 0.;
  if (pk > 0.) {
    vec3 w = up * 11. + vec3(vnoise(up * 7. + t * .01), vnoise(up * 7. + 9.), vnoise(up * 7. + 17.)) * 5.;
    swirl = smoothstep(.25, .8, fbm3(w * vec3(1., 2.2, 1.)));
    c = mix(c, mix(vec3(.16, .60, .47), vec3(.62, .86, .66), swirl), pk * (.28 + .62 * swirl));
  }
  float sh = sunShadow(vPos, up);
  vec3 col = c * (sunTint(e) * 1.6 * smoothstep(-.08, .25, e) * (.35 + .65 * max(dot(n, uSun), 0.)) * mix(.3, 1., sh) + mix(NIGHT * .9, NOONSKY * 1.1, day));
  float fr = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
  col = mix(col, skyTint(up) * mix(.35, 1., day), fr * .62);
  vec3 h = normalize(v + uSun); float nh = max(dot(n, h), 0.);
  float glint = pow(nh, 700.) * 5. * smoothstep(.3, .7, b0) + pow(nh, 90.) * .3 * smoothstep(.25, .75, a0);
  col += sunTint(e) * glint * sh * smoothstep(-.02, .2, e);
  // foam: a lace edge and two swells coming in
  float foam = 0.;
  if (d < .018) {
    float fn = vnoise(up * 210. + t * .12), wave = d * 560. + t * .55 + vnoise(up * 30.) * 5.;
    float lace = smoothstep(.0052, .0006, d + (fn - .5) * .0042);
    float roll = smoothstep(.86, .98, sin(wave)) * smoothstep(.018, .002, d) * smoothstep(.3, .62, fn);
    foam = clamp(lace + roll * .85, 0., 1.);
    col = mix(col, vec3(.88, .87, .83) * (sunTint(e) * .95 * smoothstep(-.06, .2, e) * mix(.4, 1., sh) + mix(NIGHT, NOONSKY * 1.1, day)), foam * .9);
  }
  // the bloom glows where the night sea is stirred
  float night = 1. - smoothstep(-.25, .02, e);
  col += night * pk * vec3(.06, .75, .85) * (.25 + 1.5 * smoothstep(.55, .85, b0) * swirl + 1.6 * foam);
  col += night * foam * vec3(.03, .18, .24);
  float alpha = mix(1. - exp(-d * 170.), 1., max(foam, fr)); alpha = max(alpha, .22);
  o = vec4(air(col, vPos), clamp(max(alpha, pk * .7), 0., 1.));
}`;

// Ice is its own body, lying on land and sea with a face at its edge.
const ICE_VS = HEAD + COMMON + FIELDS + NOISE + /* glsl */ `
uniform float uSea; out vec3 vPos, vN; out float vI, vH, vLand; out vec4 vB;
void main(){ vec3 up = normalize(position), top = up * max(aInfo.x, uSea); gl_Position = projectionMatrix * viewMatrix * vec4(top, 1.); vH = 0.; if (hidden(top, gl_Position)) return;
  vec4 A = mixA(); vB = mixB(); float land = step(uSea, aInfo.x);
  float j = A.z + (vnoise(up * 30.) - .5) * .12 * smoothstep(.02, .3, A.z) + (vnoise(up * 90.) - .5) * .05;
  float edge = smoothstep(.13, .22, j), th = edge * (mix(.0085, .013, land) + .011 * sqrt(max(A.z, 0.)));
  th *= 1. + .18 * (vnoise(up * 55.) - .5);
  float base = max(aInfo.x, uSea); vH = th; vLand = land; vI = j;
  float r = edge > .001 ? mix(aInfo.x, base, land > .5 ? 1. : edge) + th : min(aInfo.x, uSea) - .02;
  vPos = up * r; vN = normalize(mix(normal, up, .55));
  if (edge <= .0) vPos = up * .9;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`;
const ICE_FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos, vN; in float vI, vH, vLand; in vec4 vB; out vec4 o; uniform vec4 uLitter;
${COMMON}${NOISE}${LIGHT}
vec2 crack(vec3 x){ vec3 p = floor(x - .5), f = x - p; float a = 9., b = 9.;
  for (int k = 0; k < 2; k++) for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec3 g = vec3(i, j, k); vec3 r = g + h33(p + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return vec2(sqrt(a), sqrt(b)); }
void main(){
  if (vH < .0004) discard;
  vec3 up = normalize(vPos), fn = normalize(cross(dFdx(vPos), dFdy(vPos))); if (dot(fn, uEye - vPos) < 0.) fn = -fn;
  float wall = smoothstep(.93, .6, dot(fn, up));
  float g1 = fbm3(up * 26.), g2 = vnoise(up * 160.);
  vec3 n = normalize(mix(vN, fn, .55 + .3 * wall) + (h33(floor(up * 700.)) - .5) * .05);
  vec3 snow = mix(vec3(.66, .74, .86), vec3(.82, .85, .90), g1), blue = mix(vec3(.24, .60, .76), vec3(.52, .82, .90), g2);
  vec2 c = crack(up * mix(24., 15., vLand) + g1 * 1.2); float seam = smoothstep(.10, .02, c.y - c.x);
  vec3 col = mix(snow, blue, wall * .85); col = mix(col, blue * .8, seam * mix(.75, .28, vLand) * (1. - wall));
  col = mix(col, vec3(.70, .86, .92), smoothstep(.34, .16, vI) * .5);
  if (uLitter.a > .02) col = mix(col, uLitter.rgb * 1.1, min(1., uLitter.a * 1.8) * (.14 + .60 * smoothstep(.40, .66, fbm3(up * vec3(5., 19., 5.) + g1 * 1.5))) * (1. - wall)); // petals blown onto it in lanes
  vec3 L = lit(col, n, up, vPos, 1., .7);
  L += blue * wall * .22 * dayAt(up);
#if WORLD == 1
  { float a = height(up); L += vec3(.10, .55, .42) * smoothstep(-.25, -.6, a) * smoothstep(.45, .8, fbm3(up * vec3(5., 2., 5.) + vec3(uTime * .03, 0., uTime * .02))) * .28; } // aurora on the ice
#endif
  vec3 h = normalize(normalize(uEye - vPos) + uSun); vec3 sp = normalize(up + (h33(floor(up * 900.)) - .5) * .9);
  L += vec3(1., .97, .9) * pow(max(dot(sp, h), 0.), 260.) * 5. * sunShadow(vPos, n) * dayAt(up);
  o = vec4(air(L, vPos), 1.);
}`;

const AIR_VS = HEAD + /* glsl */ `in vec3 position; out vec3 vPos; void main(){ vPos = position * 1.2; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }`;
const AIR_FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos; out vec4 o; ${COMMON}${NOISE}${LIGHT}
void main(){ // light gathered along the ray through a thin shell
  vec3 d = normalize(vPos - uEye); float b = dot(uEye, d), m = sqrt(max(dot(uEye, uEye) - b * b, 0.));
  vec3 up = normalize(uEye - b * d); float h = m - 1.;
  float a = exp(-max(h, 0.) * 19.) * smoothstep(.2, .04, h), e = height(up);
  vec3 c = mix(skyTint(normalize(up + uSun * .1)), texture(uBack, gl_FragCoord.xy * uPixel).rgb, .25);
  c = mix(c, sunTint(1.) * .86, smoothstep(.1, .9, e) * .5);
  o = vec4(c, a * mix(.62, .80, smoothstep(-.3, .4, e)) * (1. - uNear));
}`;

// Turf afloat: a mat with a crumbling edge and roots hanging in the water.
const TURF_VS = HEAD + COMMON + FIELDS + NOISE + /* glsl */ `
uniform float uSea; out vec3 vPos, vN, vTint; out vec4 vA, vB; out float vM;
#ifdef DEPTH
uniform mat4 uShadowM;
#endif
float turf(float m){ return uSea - .004 + .021 * smoothstep(.4, .62, m) + .006 * smoothstep(.6, 1.05, m); }
void main(){ vA = mixA(); vB = mixB(); vTint = bloomTint(); vec3 up = normalize(position);
  float m = mixC().x + (vnoise(up * 24.) - .5) * .30 + (vnoise(up * 62.) - .5) * .20; vM = m;
  float r = m > .3 ? turf(m) + (vnoise(up * 70.) - .5) * .003 * smoothstep(.55, .8, m) : .93;
  vPos = up * r; vN = up;
#ifdef DEPTH
  gl_Position = uShadowM * vec4(vPos, 1.);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
#endif
}`;
const TURF_FS = /* glsl */ ` precision highp float; precision highp int;
in vec3 vPos, vN, vTint; in vec4 vA, vB; in float vM; out vec4 o; uniform float uSea;
${COMMON}${NOISE}${LIGHT}
void main(){
  if (vM < .36) discard;
  vec3 up = normalize(vPos), fn = normalize(cross(dFdx(vPos), dFdy(vPos))); if (dot(fn, uEye - vPos) < 0.) fn = -fn;
  float side = smoothstep(.86, .5, dot(fn, up)), alt = length(vPos) - uSea, g1 = fbm3(up * 34.), g2 = vnoise(up * 190.);
  vec3 q = up * 95.; float b0 = vnoise(q), k = .45; vec3 grad = vec3(vnoise(q + vec3(k,0,0)), vnoise(q + vec3(0,k,0)), vnoise(q + vec3(0,0,k))) - b0;
  vec3 n = normalize(mix(up, fn, .35 + .5 * side) - (grad - up * dot(grad, up)) * .4);
  vec3 moss = mix(vec3(.14, .30, .07), vec3(.33, .43, .11), g1), wet = mix(vec3(.20, .22, .09), vec3(.30, .30, .13), g2), peat = mix(vec3(.13, .085, .05), vec3(.26, .17, .09), vnoise(vec3(up * 90.) + alt * 300.));
  vec3 c = mix(wet, moss, smoothstep(.50, .66, vM + (g1 - .5) * .1)); c = mix(c, vTint * .5, vA.x * .25); c = mix(c, vec3(.30, .30, .20), smoothstep(6., -6., vB.x) * .7);
  c = mix(c * (.8 + .4 * g2), peat, side); c = mix(c, vec3(.80, .85, .90), smoothstep(.03, .16, vA.z) * (1. - side));
  vec3 col = lit(c, n, up, vPos, mix(1., .8, vA.x), 0.);
  float f = clamp(vB.z, 0., 1.); col = mix(col * (1. - .55 * f), vec3(1.9, .42, .04), f * smoothstep(.42, .75, vnoise(up * 110. + vec3(0., uTime * 1.6, 0.))));
  o = vec4(air(col, vPos), 1.);
}`;

export function makePlanet({ ground, scene, shadowScene, uniforms, defines }) {
  const geo = new THREE.BufferGeometry();
  const attr = (a, n, dyn) => { const b = new THREE.BufferAttribute(a, n); if (dyn) b.setUsage(THREE.DynamicDrawUsage); return b; };
  geo.setAttribute('position', attr(ground.position, 3, true)); geo.setAttribute('normal', attr(ground.normal, 3, true));
  geo.setAttribute('aCell', attr(ground.cells, 3)); geo.setAttribute('aWt', attr(ground.weights, 3)); geo.setAttribute('aInfo', attr(ground.info, 2, true));
  geo.setIndex(new THREE.BufferAttribute(ground.faces, 1));
  const { pieces } = ground, SPAN = ground.faces.length / pieces.length, begins = Uint32Array.from({ length: pieces.length + 1 }, (_, k) => k * SPAN), seaBegins = new Uint32Array(pieces.length + 1);
  const wet = [], dirs = ground.radius;
  for (let f = 0; f < ground.faces.length; f += 3) { if (Math.min(dirs[ground.faces[f]], dirs[ground.faces[f + 1]], dirs[ground.faces[f + 2]]) < 1.004) wet.push(ground.faces[f], ground.faces[f + 1], ground.faces[f + 2]); seaBegins[Math.floor(f / SPAN) + 1] = wet.length; }
  const sharing = (index) => { const o = new THREE.BufferGeometry(); for (const k in geo.attributes) o.setAttribute(k, geo.attributes[k]); o.setIndex(index); return o; };
  const seaGeo = sharing(new THREE.BufferAttribute(Uint32Array.from(wet), 1)), iceGeo = sharing(geo.index), shadeGeo = sharing(geo.index);

  const sites = Array.from({ length: 9 }, () => new THREE.Vector4());
  const mat = (vs, fs, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines, vertexShader: vs, fragmentShader: fs, uniforms, ...extra });
  const add = (g, m, order, s = scene) => { const o = new THREE.Mesh(g, [m]); o.frustumCulled = false; o.renderOrder = order; s.add(o); return o; };
  const landMat = mat(LAND_VS, LAND_FS, { uniforms: { ...uniforms, uSites: { value: sites }, uAmp: { value: ground.raft ? new Float32Array(9) : ground.amp } } });
  add(geo, landMat, 4);
  add(iceGeo, mat(ICE_VS, ICE_FS), 3); // before the land it hides
  if (ground.raft) { add(geo, mat(TURF_VS, TURF_FS), 2); add(shadeGeo, mat(TURF_VS, DEPTH_FS, { defines: { ...defines, DEPTH: 1 } }), 0, shadowScene); }
  add(seaGeo, mat(SEA_VS, SEA_FS, { transparent: true, depthWrite: true }), 5);
  const shell = new THREE.IcosahedronGeometry(1, 5); shell.addGroup(0, Infinity, 0);
  const haze = add(shell, mat(AIR_VS, AIR_FS, { transparent: true, side: THREE.BackSide, depthWrite: false }), 6);
  const landD = mat(`precision highp float; in vec3 position; uniform mat4 uShadowM; void main(){ gl_Position = uShadowM * vec4(position, 1.); }`, DEPTH_FS, { side: THREE.DoubleSide });
  add(shadeGeo, landD, 0, shadowScene);

  // Only pieces that can be seen are drawn, and only those under ice as ice.
  const show = (g, begins, on) => {
    const was = (g.userData.on ??= new Int8Array(pieces.length).fill(-1)); let same = true;
    for (let k = 0; k < pieces.length; k++) { const v = on(pieces[k]) ? 1 : 0; if (was[k] !== v) { was[k] = v; same = false; } }
    if (same) return;
    g.clearGroups();
    for (let k = 0, from = 0; k <= pieces.length; k++) if (k === pieces.length || !was[k]) { if (begins[k] > begins[from]) g.addGroup(begins[from], begins[k] - begins[from], 0); from = k + 1; }
  };
  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 0.42), eye = new THREE.Vector3();
  const aim = (cam) => frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const within = (p) => { ball.center.set(...p.dir); return frustum.intersectsSphere(ball); };

  return {
    sites,
    // cells: what is shown, four numbers a cell; the third is ice
    see(camera, cells) {
      aim(camera); eye.copy(camera.position); const D = eye.length(), low = uniforms.uSea.value - 0.015, rim = Math.acos(Math.min(1, low / D)); eye.divideScalar(D);
      for (const p of pieces) { p.seen = p.dir[0] * eye.x + p.dir[1] * eye.y + p.dir[2] * eye.z > Math.cos(Math.min(Math.PI, rim + Math.acos(low / p.high) + p.reach)) && within(p); p.icy = p.seen && p.cells.some((c) => cells[c * 4 + 2] > 0.08); }
      show(geo, begins, (p) => p.seen); show(seaGeo, seaBegins, (p) => p.seen); show(iceGeo, begins, (p) => p.icy);
      haze.visible = uniforms.uNear.value < 0.999;
    },
    shade(sunCam, sun) { aim(sunCam); show(shadeGeo, begins, (p) => p.dir[0] * sun.x + p.dir[1] * sun.y + p.dir[2] * sun.z > -0.6 && within(p)); },
    refresh(sites) {
      for (const k of ['position', 'normal', 'aInfo']) { const a = geo.attributes[k]; for (const s of sites) for (const [from, to] of ground.runs[s]) a.addUpdateRange(from * a.itemSize, (to - from) * a.itemSize); a.needsUpdate = true; }
    },
  };
}
