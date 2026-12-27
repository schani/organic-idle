// Shared shader code: one sun, one shadow map, one sky for everything in the world. WORLD is 0 home, 1 Everdawn, 2 Driftmead.
export const CELL_W = 64, CELL_H = 41, SLOTS = 160, PULSES = 3;

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
uniform highp sampler3D uNoise; // a block of dice, 64 to a side
float vnoise(vec3 p){ vec3 f = fract(p); return texture(uNoise, (p - f + f * f * (3. - 2. * f) + .5) / 64.).r; }
float fbm3(vec3 p){ return vnoise(p) * .55 + vnoise(p * 2.03 + 7.) * .28 + vnoise(p * 4.1 + 3.) * .17; }
`;

export const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform vec3 uEye; uniform float uTime; uniform float uNear;
uniform highp sampler2D uCellA, uCellB, uCellC, uLin;
vec4 cellA(float c){ int i = int(c + .5); return texelFetch(uCellA, ivec2(i % ${CELL_W}, i / ${CELL_W}), 0); }
vec4 cellB(float c){ int i = int(c + .5); return texelFetch(uCellB, ivec2(i % ${CELL_W}, i / ${CELL_W}), 0); }
vec4 cellC(float c){ int i = int(c + .5); return texelFetch(uCellC, ivec2(i % ${CELL_W}, i / ${CELL_W}), 0); }
vec4 linTex(float s, int row){ return texelFetch(uLin, ivec2(int(s + .5), row), 0); }
float height(vec3 up){
#if WORLD == 1
  return dot(up, uSun) + .16; // a red star low in thick air: its light bends well past the edge
#else
  return dot(up, uSun);
#endif
}
// From afar plants lie low toward the edge of the globe, so its outline is a fine fringe.
float rimAt(vec3 up){ return mix(smoothstep(-.03, .40, dot(up, normalize(uEye - up))), 1., smoothstep(.0, .3, uNear)); }
float dayAt(vec3 up){ return smoothstep(-.2, .3, height(up)); }
float low(vec3 up, float rim){ return mix(mix(.14, .5, dayAt(up)), 1., rim); }
vec3 windAt(vec3 up){
  float g = sin(dot(up, vec3(9., 4., 7.)) * 1.7 - uTime * 1.1) * .6 + sin(dot(up, vec3(-5., 11., 6.)) * 2.3 - uTime * 1.7) * .4;
  float gust = .35 + .65 * smoothstep(-.3, .9, sin(dot(up, vec3(3., -2., 4.)) * 1.6 - uTime * .45));
  vec3 e = normalize(cross(vec3(0., 1., 0.), up) + 1e-4);
  return e * g * gust;
}
`;

export const LIGHT = /* glsl */ `
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uTexel; uniform float uHaze, uFar;
uniform sampler2D uBack; uniform vec2 uPixel; uniform vec4 uPulse[${PULSES}], uPulseTint[${PULSES}]; uniform float uPulsing;
float sunShadow(vec3 p, vec3 n){
  vec4 s = uShadowM * vec4(p + n * .006, 1.); vec3 c = s.xyz * .5 + .5;
  if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. || c.z > 1.) return 1.;
  float a = h13(floor(vec3(gl_FragCoord.xy, 1.))) * 6.283; vec2 d = vec2(cos(a), sin(a)) * uTexel * 1.1;
  return .5 * (texture(uShadow, vec3(c.xy + d, c.z)) + texture(uShadow, vec3(c.xy - d, c.z)));
}
#if WORLD == 1
const vec3 NIGHT = vec3(.10, .13, .33), NOONSKY = vec3(.40, .33, .47), BOUNCE = vec3(.20, .09, .05), DUSK = vec3(.36, .10, .16);
vec3 sunTint(float d){ return mix(vec3(1.40, .46, .22), vec3(1.42, .98, .66), smoothstep(.0, .75, d)); }
vec3 skyTint(vec3 up){ float e = height(up); return mix(mix(vec3(.20, .19, .42), vec3(.86, .40, .40), smoothstep(-.4, .12, e)), vec3(1.05, .72, .52), smoothstep(.1, .8, e)); }
#elif WORLD == 2
const vec3 NIGHT = vec3(.11, .20, .27), NOONSKY = vec3(.42, .54, .55), BOUNCE = vec3(.12, .17, .10), DUSK = vec3(.26, .18, .12);
vec3 sunTint(float d){ return mix(vec3(1.20, .72, .40), vec3(1.26, 1.17, .96), smoothstep(.0, .5, d)); }
vec3 skyTint(vec3 up){ float e = height(up); return mix(mix(vec3(.26, .40, .48), vec3(.98, .82, .60), smoothstep(-.45, .05, e)), vec3(.88, .98, .92), smoothstep(.0, .5, e)); }
#else
const vec3 NIGHT = vec3(.150, .165, .31), NOONSKY = vec3(.36, .45, .60), BOUNCE = vec3(.19, .13, .07), DUSK = vec3(.34, .13, .16);
vec3 sunTint(float d){ return mix(vec3(1.25, .56, .30), vec3(1.28, 1.13, .92), smoothstep(.0, .55, d)); }
vec3 skyTint(vec3 up){ float e = height(up); return mix(mix(vec3(.34, .37, .60), vec3(1.0, .68, .56), smoothstep(-.45, .05, e)), vec3(.80, .90, 1.0), smoothstep(.0, .5, e)); }
#endif
// alb: colour, n: surface normal, up: away from the planet, open: how much sky it sees, thin: how much light passes through
vec3 lit(vec3 alb, vec3 n, vec3 up, vec3 p, float open, float thin){
  float e = height(up), day = smoothstep(-.12, .22, e);
  float nl = dot(n, uSun), wrap = mix(max(nl, 0.), max((nl + .5) / 1.5, 0.), .45);
  float sun = smoothstep(-.06, .12, e), sh = sun > 0. ? sunShadow(p, n) : 0.;
  float back = thin * max(-nl, 0.) * .8;
  vec3 direct = sunTint(e) * 2.05 * sun * (wrap + back) * sh;
  float sky = .5 + .5 * dot(n, up);
  vec3 amb = mix(NIGHT, NOONSKY, day) * mix(.42, 1., sky) + mix(vec3(.02), BOUNCE, day) * (1. - sky);
  amb *= 1. + thin * 1.3 * (1. - day); // petals and leaves still show by night
  vec3 dusk = DUSK * smoothstep(-.32, -.02, e) * smoothstep(.3, .0, e);
  return alb * (direct + (amb + dusk) * open * .92);
}
// Distance dissolves into the sky behind, most of all where the eye skims the edge of the globe.
vec3 air(vec3 col, vec3 p){
  vec3 v = normalize(uEye - p), up = normalize(p);
  if (uPulsing > 0.) for (int i = 0; i < ${PULSES}; i++) if (uPulseTint[i].a > 0.) { float d = (distance(up, uPulse[i].xyz) - uPulse[i].w) / .035; col += uPulseTint[i].rgb * uPulseTint[i].a * exp(-d * d); }
  float d = length(uEye - p), c = clamp(dot(v, up), 0., 1.), far = 1. - uNear;
  float edge = far * (.36 * pow(1. - c, 3.) + .20 * smoothstep(.3, .0, c));
  float thick = clamp(edge + uNear * (1. - exp(-max(d - uFar, 0.) * .5)) + uHaze * .35, 0., .92); if (thick <= 0.) return col;
  float e = height(up); vec3 back = texture(uBack, gl_FragCoord.xy * uPixel).rgb, haze = mix(skyTint(up), back, mix(.62, .3, smoothstep(-.2, .4, e)));
  return mix(col, haze, thick);
}
`;
