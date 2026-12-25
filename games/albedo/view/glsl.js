// Shared shader code: one sun, one shadow map, one sky for everything in the world.
export const CELL_W = 64, CELL_H = 41, SLOTS = 160;

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ return vnoise(p) * .55 + vnoise(p * 2.03 + 7.) * .28 + vnoise(p * 4.1 + 3.) * .17; }
`;

export const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform vec3 uEye; uniform float uTime; uniform float uNear;
uniform highp sampler2D uCellA, uCellB, uLin;
vec4 cellA(float c){ int i = int(c + .5); return texelFetch(uCellA, ivec2(i % ${CELL_W}, i / ${CELL_W}), 0); }
vec4 cellB(float c){ int i = int(c + .5); return texelFetch(uCellB, ivec2(i % ${CELL_W}, i / ${CELL_W}), 0); }
vec4 linTex(float s, int row){ return texelFetch(uLin, ivec2(int(s + .5), row), 0); }
float dayAt(vec3 up){ return smoothstep(-.2, .3, dot(up, uSun)); }
vec3 windAt(vec3 up){
  float g = sin(dot(up, vec3(9., 4., 7.)) * 1.7 - uTime * 1.1) * .6 + sin(dot(up, vec3(-5., 11., 6.)) * 2.3 - uTime * 1.7) * .4;
  float gust = .35 + .65 * smoothstep(-.3, .9, sin(dot(up, vec3(3., -2., 4.)) * 1.6 - uTime * .45));
  vec3 e = normalize(cross(vec3(0., 1., 0.), up) + 1e-4);
  return e * g * gust;
}
`;

export const LIGHT = /* glsl */ `
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uTexel; uniform float uHaze, uFar;
float sunShadow(vec3 p, vec3 n){
  vec4 s = uShadowM * vec4(p + n * .006, 1.); vec3 c = s.xyz * .5 + .5;
  if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. || c.z > 1.) return 1.;
  float a = h13(floor(vec3(gl_FragCoord.xy, 1.))) * 6.283, ca = cos(a), sa = sin(a), r = uTexel * 1.7, v = 0.;
  mat2 m = mat2(ca, sa, -sa, ca);
  v += texture(uShadow, vec3(c.xy + m * vec2(.2, .5) * r, c.z)); v += texture(uShadow, vec3(c.xy + m * vec2(-.7, .3) * r, c.z));
  v += texture(uShadow, vec3(c.xy + m * vec2(.6, -.6) * r, c.z)); v += texture(uShadow, vec3(c.xy + m * vec2(-.3, -.9) * r, c.z));
  return v * .25;
}
const vec3 NIGHT = vec3(.105, .125, .27);
vec3 sunTint(float d){ return mix(vec3(1.25, .56, .30), vec3(1.28, 1.13, .92), smoothstep(.0, .55, d)); }
// alb: colour, n: surface normal, up: away from the planet, open: how much sky it sees, thin: how much light passes through
vec3 lit(vec3 alb, vec3 n, vec3 up, vec3 p, float open, float thin){
  float e = dot(up, uSun), day = smoothstep(-.12, .22, e);
  float nl = dot(n, uSun), wrap = mix(max(nl, 0.), max((nl + .5) / 1.5, 0.), .45);
  float sh = sunShadow(p, n);
  float back = thin * max(-nl, 0.) * .8;
  vec3 sun = sunTint(e) * 2.05 * smoothstep(-.06, .12, e) * (wrap + back) * sh;
  float sky = .5 + .5 * dot(n, up);
  vec3 amb = mix(NIGHT, vec3(.36, .45, .60), day) * mix(.42, 1., sky) + mix(vec3(.02), vec3(.19, .13, .07), day) * (1. - sky);
  vec3 dusk = vec3(.34, .13, .16) * smoothstep(-.32, -.02, e) * smoothstep(.3, .0, e);
  return alb * (sun + (amb + dusk) * open * .92);
}
vec3 skyTint(vec3 up){ float e = dot(up, uSun); return mix(mix(vec3(.19, .22, .42), vec3(1.0, .66, .52), smoothstep(-.45, .05, e)), vec3(.80, .90, 1.0), smoothstep(.0, .5, e)); }
vec3 air(vec3 col, vec3 p){
  vec3 v = normalize(uEye - p), up = normalize(p);
  float d = length(uEye - p), rim = pow(1. - clamp(dot(v, up), 0., 1.), 3.2);
  return mix(col, skyTint(up), clamp(rim * .42 * (1. - uNear) + uNear * (1. - exp(-max(d - uFar, 0.) * .5)) + uHaze * .35, 0., .8));
}
`;
