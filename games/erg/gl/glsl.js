// Shared shader text. World units are cells of the sim grid (about 8 m); the world repeats every 256.
export const HEAD = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
`;

export const NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
// repeats every per lattice steps, so it closes over the torus
float pnoise(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(hash12(a), hash12(vec2(b.x, a.y)), f.x), mix(hash12(vec2(a.x, b.y)), hash12(b), f.x), f.y); }
float pfbm(vec2 p, float per) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * pnoise(p, per); p *= 2.; per *= 2.; a *= .5; } return s; }
`;

// Single-scattering air with a dust layer. Kept identical to air() in sky.js.
export const AIR = /* glsl */ `
uniform sampler2D uSkyMap; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSkyUp; uniform vec3 uMoonDir;
vec2 skyUV(vec3 d) { float e = asin(clamp(d.y, -1., 1.)) / 1.5707963; return vec2(atan(d.z, d.x) / 6.2831853 + .5, .5 + .5 * sign(e) * sqrt(abs(e))); }
vec3 skyAt(vec3 d) { return textureLod(uSkyMap, skyUV(d), 0.).rgb; }
uniform float uHaze; uniform vec3 uHazeCol; uniform vec3 uCam; uniform vec4 uGale;
// the air between the eye and a point: its colour, and how much of the view it takes
vec4 air(vec3 pos) {
  vec3 v = pos - uCam; float l = length(v); vec3 d = v / l;
  float low = exp(-max(0., min(pos.y, uCam.y)) * .035), t = 1. - exp(-pow(l * uHaze, 1.25) * mix(.55, 1., low));
  if (uGale.w > .01) { vec2 q = mix(uCam.xz, pos.xz, .55), w = uGale.xy; q = vec2(dot(q, w) * .045 - uGale.z * .5, dot(q, vec2(-w.y, w.x)) * .13 + pos.y * .12); t = 1. - pow(1. - t, max(.25, 1. + uGale.w * 3.4 * (vnoise(q) * .65 + vnoise(q * 2.7 + 5.) * .35 - .40))); }
  vec3 e = vec3(d.x, max(.012, abs(d.y) * .35), d.z); vec3 a = skyAt(normalize(e));
  float s = max(0., dot(d, uSun)); a += uSunCol * (.05 * pow(s, 6.) + .10 * pow(s, 60.)) * uHazeCol;
  a = mix(a, vec3(1., .60, .30) * dot(a, vec3(.3, .5, .2)), uGale.w * .8);
  return vec4(a, t);
}
vec3 through(vec3 col, vec3 pos) { vec4 a = air(pos); return mix(col, a.rgb, a.a); }
`;

// Terrain light: cast shadow, sky seen, light thrown back by lit sand.
export const LIGHT = /* glsl */ `
uniform sampler2D uShade; uniform sampler2D uGlow; uniform sampler2DShadow uCast; uniform sampler2D uLeaves; uniform float uCastDeep; uniform mat4 uCastM; uniform float uCastOn; uniform vec3 uKey; uniform vec3 uKeyDir; uniform float uSoft; uniform float uCastBias; uniform vec4 uFires[12]; uniform float uFireOn;
vec3 fireLight(vec3 p, vec3 n) { vec3 c = vec3(0.); if (uFireOn < .01) return c; for (int i = 0; i < 12; i++) { if (uFires[i].w <= 0.) break; vec3 d = uFires[i].xyz - p; float r = dot(d, d); c += vec3(1., .43, .12) * uFires[i].w * (.35 + .65 * max(0., dot(n, d) / sqrt(r + .01))) / (1. + r * 1.6) * smoothstep(400., 60., r); } return c * uFireOn; }
float gSoft = .34;
float sunAt(vec3 p) { vec2 s = textureLod(uShade, p.xz / 256., 0.).rg; return smoothstep(-1., 1., (p.y - s.x) / (s.y * uSoft + .2)); } // for what is itself soft
float sandShadow(vec3 p) { float a = 0.; for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0.) : gSoft * vec2(cos(float(i) * 1.571 + .5), sin(float(i) * 1.571 + .5)); vec2 s = textureLod(uShade, (p.xz + o) / 256., 0.).rg; a += smoothstep(-1., 1., (p.y - s.x) / (s.y * uSoft + .11 + (gSoft - .34) * .5)); } return a * .2; }
float castShadow(vec3 p) {
  if (uCastOn < .5) return 1.;
  vec4 q = uCastM * vec4(p, 1.); vec3 c = q.xyz * .5 + .5; if (any(lessThan(c, vec3(.002))) || any(greaterThan(c, vec3(.998)))) return 1.;
  // a tent over 7 by 7 texels in 16 reads. It has to be smooth, not dithered: dots stand still on the screen while the camera drifts, and leaves seem to boil
  vec2 n = vec2(textureSize(uCast, 0)), q2 = c.xy * n, b = floor(q2 + .5), f = q2 + .5 - b; b = (b - .5) / n; float s = 0.;
  vec4 wx = vec4(5. * f.x - 6., 11. * f.x - 28., -11. * f.x - 17., -5. * f.x - 1.), wy = vec4(5. * f.y - 6., 11. * f.y - 28., -11. * f.y - 17., -5. * f.y - 1.);
  vec4 ox = (vec4(4. * f.x - 5., 4. * f.x - 16., -7. * f.x - 5., -f.x) / wx + vec4(-3., -1., 1., 3.)) / n.x, oy = (vec4(4. * f.y - 5., 4. * f.y - 16., -7. * f.y - 5., -f.y) / wy + vec4(-3., -1., 1., 3.)) / n.y;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += wx[i] * wy[j] * textureLod(uCast, vec3(b + vec2(ox[i], oy[j]), c.z - uCastBias), 0.);
  vec2 e = smoothstep(vec2(.5), vec2(.44), abs(c.xy - .5)); s /= 2704.;
  // leaves are finer than a texel, so for them the map holds how much they cover (r) and how far off they are (g), smoothed by a cubic in four reads
  n *= .5; q2 = c.xy * n - .5; b = floor(q2); f = q2 - b; vec2 f2 = f * f, f3 = f2 * f, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., g1 = 1. - w0 - w1, g0 = w0 + w1, h0 = (b - .5 + w1 / g0) / n, h1 = (b + 1.5 + w3 / g1) / n;
  vec2 m = g0.y * (g0.x * textureLod(uLeaves, h0, 0.).rg + g1.x * textureLod(uLeaves, vec2(h1.x, h0.y), 0.).rg) + g1.y * (g0.x * textureLod(uLeaves, vec2(h0.x, h1.y), 0.).rg + g1.x * textureLod(uLeaves, h1, 0.).rg);
  if (m.r > .002) s *= 1. - m.r * smoothstep(.02, .3, (c.z - .5 - m.g / m.r) * uCastDeep);
  return mix(1., s, e.x * e.y);
}
vec3 skyLight(vec3 n, vec4 g) { // g: bounce rgb, open sky a
  vec3 up = uSkyUp, side = skyAt(normalize(vec3(n.x, .25, n.z) + vec3(0, .02, 0)));
  vec3 c = mix(side, up, clamp(n.y * n.y * .75, 0., 1.)); c = mix(c, dot(c, vec3(.25, .55, .2)) * vec3(1.02, .99, .95), .34); // shade as the eye corrects it, not as film would have it
  return c * g.a * (.5 + .5 * n.y) + g.rgb;
}
`;

export const FULL = /* glsl */ `precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
