// One window lights everything: a chunk of GLSL patched into every material in the room.
import * as THREE from 'three';

const N = 256, half = new Uint16Array(N * N * 4);
{ let h = 1234567; for (let i = 0; i < half.length; i++) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = (h + 0x9e3779b9) | 0; half[i] = THREE.DataUtils.toHalfFloat(((h ^ (h >>> 13)) >>> 0) / 4294967296); } }
const noise = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.needsUpdate = true;

export const light = {
  uSun: { value: new THREE.Vector3(-0.7, 0.5, 0.5) },
  uNow: { value: 0 },
  uLeaf: { value: 1 },
  uOpen: { value: 0 }, // 0 a window, 1 a courtyard under vines
  uNoise: { value: noise },
  tShade: { value: null },
};

export const SHADE = { bias: -0.0006, normalBias: 0.012 };
export const BRIGHT = '#define BRIGHT 3.'; // the brightest that can be written down

export const NOISE = /* glsl */`
uniform sampler2D uNoise;
vec2 h22(vec2 p) { return texelFetch(uNoise, ivec2(floor(p)) & 255, 0).rg; }
float h21(vec2 p) { return texelFetch(uNoise, ivec2(floor(p)) & 255, 0).b; }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(uNoise, (i + .5 + f * f * (3. - 2. * f)) / 256., 0.).r; }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.; a *= .5; } return s; }
`;

export const SUN = /* glsl */`
uniform vec3 uSun; uniform float uNow, uLeaf, uOpen;
varying vec3 vWP;
float slot(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
float sunMask(vec3 p) {
  if (uOpen > .5) {
    vec2 l = (p.xy + uSun.xy * (3. - p.z) / max(uSun.z, .2)) * 2.1 + vec2(sin(uNow * .37), cos(uNow * .29)) * .07;
    float v = fbm(l) + .22 * vn(l * 4.3 + uNow * .1) + .10 * vn(l * 11.);
    return mix(.16, 1., smoothstep(.50, .66, v + .10 * smoothstep(1.6, .2, abs(p.x + .2))));
  }
  float t = (-3.3 - p.x) / uSun.x;
  if (t < 0.) return 0.;
  vec3 q = p + uSun * t;
  float s = .006 + .012 * t;
  float a = q.z, b = q.y;
  float m = slot(b, .55, 4.75, s) * slot(a, .30, 3.42, s);
  float bx = abs(fract((a - .30) / 1.04 + .5) - .5) * 1.04, by = abs(fract((b - .55) / 1.05 + .5) - .5) * 1.05;
  m *= smoothstep(.034 - s, .034 + s, bx) * smoothstep(.030 - s, .030 + s, by);
  vec2 l = vec2(a, b) * 2.2 + vec2(sin(uNow * .31) * .08 + uNow * .004, cos(uNow * .23) * .06);
  float leaf = smoothstep(.36, .62, fbm(l) + .16 * vn(l * 5. + uNow * .12));
  return m * mix(1., mix(.52, 1., leaf), uLeaf);
}
`;

// The nine soft samples of PCFSoftShadowMap, in four reads of the depth itself.
const SOFT = /* glsl */`
uniform sampler2DShadow tShade;
float softShadow(vec4 c) {
  vec3 p = c.xyz / c.w; p.z += ${SHADE.bias};
  if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.;
  vec2 n = vec2(textureSize(tShade, 0)), q = p.xy * n + .5, f = fract(q), k = q - f, u = 2. - f, v = 1. + f, a = (k - 1.5 + 1. / u) / n, b = (k + .5 + f / v) / n;
  return (u.x * u.y * texture(tShade, vec3(a, p.z)) + v.x * u.y * texture(tShade, vec3(b.x, a.y, p.z)) + u.x * v.y * texture(tShade, vec3(a.x, b.y, p.z)) + v.x * v.y * texture(tShade, vec3(b, p.z))) / 9.;
}
`;

// A STILL material is not lit but written down for relight(): its colour in full sun and without any, the lamp's share of that, and which way it faces.
const LIT = THREE.ShaderChunk.lights_fragment_begin
  .replace('#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )', '#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS ) && ! defined( STILL )')
  .replace(/getShadow\( directionalShadowMap.*\)(?= : 1\.0)/, 'softShadow( vDirectionalShadowCoord[ i ] )')
  .replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #ifdef STILL
    lampD = reflectedLight.directDiffuse; lampS = reflectedLight.directSpecular;
    #else
    directLight.color *= sunMask(vWP);
    #endif`);
const NOTES = /* glsl */`
#ifdef STILL
layout(location = 1) out highp vec4 oDark; layout(location = 2) out highp vec4 oForm; vec3 lampD, lampS;
#endif
`;
const NOTE = (after) => /* glsl */`
{
${after}
}
#ifdef STILL
{
  vec3 lit = outgoingLight;
  reflectedLight.directDiffuse = lampD; reflectedLight.directSpecular = lampS;
  outgoingLight = lampD + lampS + reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
  float share = clamp(dot(lampD + lampS, vec3(1.)) / max(dot(outgoingLight, vec3(1.)), 1e-4), 0., 1.), a = 1.;
  {
${after}
  }
  #ifndef OPAQUE
  a = diffuseColor.a;
  #endif
  vec3 n = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix)); n /= abs(n.x) + abs(n.y) + abs(n.z);
  if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
  gl_FragColor = vec4(sqrt(max(lit, 0.) / BRIGHT), 1.) * a; oDark = vec4(sqrt(max(outgoingLight, 0.) / BRIGHT), share) * a; oForm = vec4(n.xy * .5 + .5, share, 1.);
}
#else
#include <opaque_fragment>
#endif`;
export const RELIGHT = /* glsl */`
${SOFT}
uniform mat4 uShade; uniform vec3 uDay; uniform float uLamp;
vec3 relight(vec3 lit, vec3 dark, float share, vec3 p, vec3 n) {
  lit *= lit * BRIGHT; dark *= dark * BRIGHT;
  vec3 sun = max(lit - dark, 0.);
  if (sun.r + sun.g + sun.b > .004) {
    float m = sunMask(p);
    if (m > .004) m *= softShadow(uShade * vec4(p + n * ${SHADE.normalBias}, 1.));
    sun *= uDay * m;
  }
  return dark * (1. - share + share * uLamp) + sun;
}
`;

const patches = new WeakMap(), stills = new WeakMap();
/** The same material, to be written down instead of lit. */
export function stillOf(mat) {
  if (!stills.has(mat)) {
    const m = patch(mat.clone(), patches.get(mat)); m.defines = { ...m.defines, STILL: '' }; m.blending = mat.transparent ? THREE.NoBlending : mat.blending;
    stills.set(mat, m);
  }
  return stills.get(mat);
}

/** patch(material, { uniforms, vertHead, vert, fragHead, colour, normal, after }) */
export function patch(mat, p = {}) {
  patches.set(mat, p);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, light, p.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${p.vertHead ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vertNormal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        w4 = instanceMatrix * w4;
        #endif
        vWP = (modelMatrix * w4).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${BRIGHT}\n${NOTES}\n${NOISE}\n${SUN}\n${SOFT}\n${p.fragHead ?? ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${p.colour ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`)
      .replace('#include <lights_fragment_begin>', LIT)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${p.ao ?? ''}`)
      .replace('#include <opaque_fragment>', NOTE(p.after ?? ''));
  };
  mat.customProgramCacheKey = () => p.key ?? JSON.stringify([p.colour, p.normal, p.after, p.vert, p.ao, p.rough, p.fragHead]);
  return mat;
}

const mix = (a, b, t) => a + (b - a) * t;
const ramp = (stops, t) => {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [a, x] = stops[i], [b, y] = stops[i + 1], k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x.map((v, j) => mix(v, y[j], k * k * (3 - 2 * k)));
};
// phase: [elevation°, azimuth° from the window toward the room, sun rgb·power, sky rgb·power, lamp]
const DAY = [
  [0.00, [20, 26, 2.9, 2.05, 1.3, 0.90, 0.88, 0.92, 0.25]],
  [0.12, [30, 34, 3.5, 2.95, 2.25, 0.98, 0.97, 0.98, 0.0]],
  [0.35, [44, 46, 3.9, 3.65, 3.2, 1.08, 1.08, 1.08, 0.0]],
  [0.58, [36, 58, 3.9, 3.4, 2.65, 1.02, 1.0, 0.98, 0.0]],
  [0.74, [23, 66, 3.6, 2.35, 1.3, 0.96, 0.90, 0.86, 0.3]],
  [0.82, [17, 70, 2.0, 1.05, 0.6, 0.92, 0.87, 0.86, 0.5]],
  [0.93, [19, 24, 1.3, 1.15, 1.1, 0.86, 0.86, 0.92, 0.45]],
  [1.00, [20, 26, 2.9, 2.05, 1.3, 0.90, 0.88, 0.92, 0.25]],
];
/** What each place does to the day: tint of sun and sky, and how much the lamp is needed. */
export const CLIMATE = {
  home: { sun: [1, 1, 1], sky: [1, 1, 1], lamp: 0, open: 0, wall: 0xcdbfa6, bounce: 0xb08d66 },
  ikat: { sun: [1.0, 1.02, 1.0], sky: [0.98, 1.05, 1.12], lamp: 0, open: 1, wall: 0xe6e2d8, bounce: 0xcbb898 },
  round: { sun: [0.42, 0.52, 0.66], sky: [0.44, 0.54, 0.72], lamp: 0.85, open: 0, wall: 0x26343a, bounce: 0x5a4430 },
};
/** The strongest sun of the day, which no moment reaches in every colour. */
export const NOON = [3.9, 3.65, 3.2];
export const DAYLENGTH = 1500; // seconds of loom time from morning to morning
export function daylight(seconds, world = 'home') {
  const c = CLIMATE[world], [el, az, r, g, b, R, G, B, lamp] = ramp(DAY, ((seconds / DAYLENGTH) % 1 + 1) % 1);
  const e = ((c.open ? 30 + el * 0.6 : el) * Math.PI) / 180, a = (az * Math.PI) / 180;
  light.uOpen.value = c.open;
  light.uSun.value.set(-Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).normalize();
  return { sun: [r * c.sun[0], g * c.sun[1], b * c.sun[2]], sky: [R * c.sky[0], G * c.sky[1], B * c.sky[2]], lamp: lamp + c.lamp };
}
