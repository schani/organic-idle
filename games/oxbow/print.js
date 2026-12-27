// The press. Every plate is ink coverage: tints (coral, ochre, teal) and lines (black, blue, sanguine).
// The last pass lays them on paper, each slightly out of register.
import { program, mesh, texture, plates } from './gl.js';
import { atlas, COLS, ROWS } from './glyphs.js';
import { COURSE, CHANNEL, STROKE } from './geometry.js';
import { MX, MY, NX, NY } from './valley.js';
import { PALETTES } from './palettes.js';

const VIEW = `
uniform mat2 u_mat; uniform vec2 u_off, u_res; uniform float u_px;
vec4 place(vec2 px) { return vec4(px.x / u_res.x * 2.0 - 1.0, 1.0 - px.y / u_res.y * 2.0, 0.0, 1.0); }
vec2 onSheet(vec2 w) { return u_mat * w + u_off; }
`;
const OUT = `layout(location=0) out vec4 o_tint; layout(location=1) out vec4 o_line;`;
const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
`;
// a course may bring where it lies at the end of the year too; u_part is how much of the year has gone. u_grow widens it.
const COURSE_VS = `
layout(location=0) in vec4 a0; layout(location=1) in vec4 b0; layout(location=2) in vec4 a1; layout(location=3) in vec4 b1;
${VIEW}
uniform float u_slim, u_part, u_grow;
out float v_n, v_s, v_c, v_hw; out vec2 v_w;
void main() {
  vec4 a = mix(a0, a1, u_part), b = mix(b0, b1, u_part);
  v_n = b0.x; v_s = b.y; v_c = b.z; v_hw = b.w * u_slim;
  v_w = a.xy + a.zw * (v_n * v_hw + sign(v_n) * u_grow);
  gl_Position = place(onSheet(v_w));
}`;

const RIBBON_FS = `
in float v_n, v_s, v_c, v_hw; in vec2 v_w;
uniform vec3 u_ink; uniform float u_px, u_fade, u_glow, u_alpha; uniform int u_pat; uniform float u_seed;
${OUT}${NOISE}
float rule(float x, float pitch, float w) { float d = abs(fract(x / pitch) - 0.5) * pitch * u_px; return 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, d); }
void main() {
  float off = (1.0 - abs(v_n)) * v_hw * u_px;          // device pixels inside the edge
  float cov = smoothstep(-0.5, 0.5, off);
  if (cov <= 0.0) discard;
  cov *= 0.95 * u_alpha;
  float lw = max(1.0, 0.62 * u_px);
  float inner = v_n * sign(v_c), bend = smoothstep(0.12, 0.45, abs(v_c));
  float wob = noise(vec2(v_s * 0.05, u_seed));
  float edge = 1.0 - smoothstep(lw * (0.35 + 0.5 * wob), lw * (0.35 + 0.5 * wob) + 1.0, off);
  edge *= 0.55 + 0.45 * smoothstep(0.25, 0.5, noise(vec2(v_s * 0.031, u_seed + 9.0)));
  // scroll lines hug the point bar
  float scroll = 0.0;
  for (int i = 0; i < 3; i++) {
    float at = 0.12 + 0.27 * float(i), d = abs(inner - at - 0.05 * (wob - 0.5)) * v_hw * u_px;
    scroll = max(scroll, (1.0 - smoothstep(lw * 0.18, lw * 0.18 + 1.0, d)) * smoothstep(0.42, 0.6, noise(vec2(v_s * 0.022, u_seed + float(i) * 7.0))));
  }
  scroll *= bend;
  float tone = 1.0;
  vec2 d1 = vec2(v_w.x + v_w.y, v_w.x - v_w.y) * 0.7071;
  if (u_pat == 1) tone = 0.74 + 0.5 * rule(d1.x, 3.6, 0.55 * u_px);
  else if (u_pat == 2) { vec2 g = fract(d1 / 3.7) - 0.5; tone = 0.72 + 0.62 * (1.0 - smoothstep(0.18, 0.30, length(g))); }
  else if (u_pat == 3) tone = 0.76 + 0.5 * rule(v_w.y, 3.2, 0.5 * u_px);
  else if (u_pat == 4) tone = 0.76 + 0.5 * rule(d1.y, 4.4, 0.6 * u_px);
  tone *= 0.93 + 0.14 * noise(v_w * 0.021 + u_seed);
  o_tint = vec4(min(vec3(1), u_ink * tone * u_fade * (1.0 + 0.35 * edge) + u_glow * vec3(0.5, 0.25, 0.0)), cov);
  o_line = vec4(edge * (0.42 + 0.2 * u_fade) + scroll * 0.26 * u_fade + u_glow * edge * 0.5, 0.0, 0.0, cov);
}`;

const WATER_FS = `
in float v_n, v_s, v_c, v_hw; in vec2 v_w;
uniform float u_px, u_time, u_fill, u_live, u_alpha, u_core;
${OUT}${NOISE}
void main() {
  float off = (1.0 - abs(v_n)) * v_hw * u_px, lw = max(1.0, (u_live > 0.5 ? 0.92 : 0.5) * u_px);
  float inner = v_n * sign(v_c), bend = smoothstep(0.08, 0.5, abs(v_c)) * sign(inner);
  float inside = smoothstep(-0.5, 0.5, off);
  if (u_core > 0.5) { inside = smoothstep(lw * 1.5, lw * 1.5 + 1.0, off); if (inside <= 0.0) discard; }
  if (off < -0.5 && u_core < 0.5) { // sand on the point bar
    if (u_live < 0.5) discard;
    float out_ = (abs(v_n) - 1.0) * v_hw / 9.0, reach = 0.95 * bend;
    if (reach <= 0.0 || out_ > reach) discard;
    vec2 g = floor(v_w / 1.9), f = fract(v_w / 1.9) - 0.5 - 0.5 * (vec2(hash(g), hash(g + 7.0)) - 0.5);
    float dens = (1.0 - out_ / reach) * 0.85, dot_ = step(hash(g + 3.0), dens) * (1.0 - smoothstep(0.16, 0.34, length(f)));
    float body = (1.0 - smoothstep(0.55, 1.0, out_ / reach));
    o_tint = vec4(0.03, 0.17, 0.0, 0.85 * body);
    o_line = vec4(dot_ * 0.62, 0.0, 0.0, max(0.55 * body, dot_));
    return;
  }
  float deep = smoothstep(0.4, -1.0, inner * abs(bend));
  float bank = 1.0 - smoothstep(lw * (0.75 + 0.75 * deep), lw * (0.75 + 0.75 * deep) + 1.0, off);
  if (u_live < 0.5) bank *= mix(0.35, 1.0, smoothstep(1.6, 4.6, v_hw * u_px));
  // water lining: fine lines that follow the bank and thin towards midstream
  float lines = 0.0;
  float du = v_hw * u_px, at = 0.0;
  for (int i = 0; i < 4; i++) {
    if (u_live < 0.5 && i > 1) break;
    at += (u_live > 0.5 ? 1.05 : 1.25) + 0.32 * float(i);
    float d = abs((1.0 - abs(v_n)) * v_hw - at) * u_px;
    float run = noise(vec2(v_s * (0.055 - 0.008 * float(i)) - u_time * u_live * (0.55 + 0.12 * float(i)), float(i) * 11.0 + step(0.0, v_n) * 31.0));
    float gap = u_live > 0.5 ? smoothstep(0.24 + 0.07 * float(i), 0.40 + 0.07 * float(i), run) : 1.0;
    lines = max(lines, (1.0 - smoothstep(0.28 * u_px * 0.5, 0.28 * u_px * 0.5 + 0.9, d)) * (0.80 - 0.17 * float(i)) * gap * (u_live > 0.5 ? 1.0 : 0.7));
  }
  lines *= 0.42 + 0.58 * smoothstep(0.7, 1.7, u_px); // small sheets carry fewer lines
  float marsh = smoothstep(0.3, 0.75, u_fill);
  vec3 tint = mix(vec3(0.0, 0.0, u_live > 0.5 ? 0.02 + 0.09 * deep : 0.25), vec3(0.0, 0.20, 0.24), marsh);
  o_tint = vec4(tint, inside * u_alpha);
  o_line = vec4(bank * mix(0.98, 0.25, marsh) * mix(0.12, 1.0, u_live) * (1.0 - u_core), max(lines * (1.0 - 0.75 * marsh), bank * (1.0 - u_live)) * mix(0.72, 0.95, u_live), 0.0, inside * u_alpha);
}`;

const STROKE_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
${VIEW}
out float v_d, v_h; flat out vec4 v_k;
void main() {
  float hw = max(b.y * u_px, 0.42), e = hw + 0.75;
  v_d = b.x * e; v_h = hw; v_k = b;
  gl_Position = place(onSheet(a.xy) + normalize(u_mat * a.zw) * b.x * e);
}`;
const STROKE_FS = `
in float v_d, v_h; flat in vec4 v_k; uniform float u_alpha; ${OUT}
void main() {
  float c = clamp(v_h + 0.5 - abs(v_d), 0.0, 1.0) * v_k.w * u_alpha * min(1.0, v_k.y * 9.0 + 0.35);
  o_tint = vec4(0); o_line = vec4(v_k.z < 0.5 ? c : 0.0, v_k.z > 0.5 && v_k.z < 1.5 ? c : 0.0, v_k.z > 1.5 ? c : 0.0, 0);
}`;

const MARK_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
${VIEW}
uniform sampler2D u_ground; uniform float u_dense;
out vec2 v_uv; flat out float v_a; flat out int v_ink;
const vec2 C[4] = vec2[4](vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1));
void main() {
  vec2 c = C[gl_VertexID];
  float al = b.z, size = a.z;
  if (b.w >= 0.0) { // woodland: stands where the wood does; b.w packs threshold and rank
    float rank = floor(b.w) / 1000.0, thr = fract(b.w);
    vec4 g = texture(u_ground, a.xy / vec2(${MX}.0, ${MY}.0));
    float v = smoothstep(thr, thr + 0.09, g.r) * (1.0 - smoothstep(0.12, 0.3, g.b)) * smoothstep(0.03, 0.05, g.a);
    al *= v * step(rank, u_dense); size *= 0.72 + 0.28 * v;
  }
  v_a = al; v_ink = int(b.y);
  float cell = b.x, s = sin(a.w), k = cos(a.w);
  vec2 q = vec2(c.x * k - c.y * s, c.x * s + c.y * k) * size * u_px;
  gl_Position = al < 0.01 ? vec4(2, 2, 2, 1) : place(onSheet(a.xy) + q);
  v_uv = (vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0)) + c * 0.5 + 0.5) / vec2(${COLS}.0, ${ROWS}.0);
}`;
const MARK_FS = `
in vec2 v_uv; flat in float v_a; flat in int v_ink; uniform sampler2D u_atlas; ${OUT}
void main() {
  float c = smoothstep(0.08, 0.62, texture(u_atlas, v_uv).a) * v_a;
  if (c < 0.01) discard;
  o_tint = vec4(0); o_line = vec4(0);
  if (v_ink == 0) o_line.r = c; else if (v_ink == 1) o_line.g = c; else if (v_ink == 2) o_line.b = c;
  else if (v_ink == 3) { o_tint = vec4(0, 0.55 * c, 0.62 * c, 0); o_line.r = c * 0.3; }
  else if (v_ink == 4) o_tint = vec4(0.42 * c, 0.1 * c, 0, 0);
  else if (v_ink == 5) { o_tint = vec4(0, 0.2 * c, 0.8 * c, 0); o_line.r = c * 0.72; }
}`;

const PLOT_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
${VIEW}
out vec2 v_p; flat out vec4 v_b; flat out vec2 v_h;
const vec2 C[4] = vec2[4](vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1));
void main() {
  vec2 c = C[gl_VertexID] * a.zw; float s = sin(b.x), k = cos(b.x);
  v_p = c; v_b = b; v_h = a.zw;
  gl_Position = place(onSheet(a.xy + vec2(c.x * k - c.y * s, c.x * s + c.y * k)));
}`;
const PLOT_FS = `
in vec2 v_p; flat in vec4 v_b; flat in vec2 v_h; uniform float u_px; ${OUT}
void main() {
  vec2 d = (v_h - abs(v_p)) * u_px;
  float edge = 1.0 - smoothstep(0.35 * u_px * 0.5, 0.35 * u_px * 0.5 + 0.9, min(d.x, d.y));
  float kind = mod(v_b.w, 10.0), along = v_b.w > 9.0 ? v_p.x : v_p.y, pitch = kind < 0.5 ? 2.2 : 1.7;
  float f = abs(fract((along + v_b.y) / pitch) - 0.5) * pitch * u_px;
  float furrow = (1.0 - smoothstep(0.1 * u_px, 0.1 * u_px + 0.9, f)) * (kind > 1.5 ? 0.0 : 1.0);
  vec3 t = kind < 0.5 ? vec3(0.0, 0.40, 0.0) : kind < 1.5 ? vec3(0.0, 0.20, 0.20) : kind < 2.5 ? vec3(0.10, 0.24, 0.0) : vec3(0.0, 0.08, 0.02);
  o_tint = vec4(t, v_b.z * 0.92);
  o_line = vec4(edge * 0.40 + furrow * 0.20, 0.0, 0.0, v_b.z * 0.92);
}`;

const SHEET_VS = `
${VIEW}
out vec2 v_w;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  v_w = c * vec2(${MX}.0, ${MY}.0);
  gl_Position = place(onSheet(v_w));
}`;
const GROUND_FS = `
in vec2 v_w; uniform sampler2D u_ground, u_mask; uniform float u_px; uniform int u_kind; ${OUT}${NOISE}
void main() {
  vec2 uv = v_w / vec2(${MX}.0, ${MY}.0);
  vec4 g = texture(u_ground, uv);
  float up = smoothstep(0.45, 0.55, texture(u_mask, uv).r), n = noise(v_w * 0.03) * 0.6 + noise(v_w * 0.09) * 0.4;
  float veg = g.r;
  vec3 low = vec3(0.0, 0.03, 0.0) + vec3(0.0, 0.055, 0.075) * smoothstep(0.35, 0.95, veg + (n - 0.5) * 0.2);
  o_tint = vec4(mix(low, vec3(0.03, 0.15, 0.05), up), 1.0);
  float dots = 0.0;
  if (u_kind == 1) { // gravel, sorted into bars by old water
    float bars = smoothstep(0.34, 0.72, noise(vec2(v_w.x * 0.013, v_w.y * 0.045)) * 0.65 + noise(v_w * 0.08) * 0.35) * (1.0 - up) * (1.0 - smoothstep(0.2, 0.6, veg));
    vec2 c = mat2(0.829, 0.559, -0.559, 0.829) * v_w / 3.3, g = floor(c), f = fract(c) - 0.5 - 0.72 * (vec2(hash(g), hash(g + 7.0)) - 0.5);
    dots = step(hash(g + 3.0), 0.08 + 0.7 * bars) * (1.0 - smoothstep(0.12, 0.12 + 1.2 / (3.3 * u_px), length(f))) * (1.0 - up) * 0.55;
    o_tint.xyz += vec3(0.02, 0.09, 0.05) * bars;
  }
  o_line = vec4(dots, 0, 0, 1);
}`;
// What lies over the ground: the sea on one sheet, the ice on another. u_edge is the distance to its shore, positive on land.
const COVER_FS = `
in vec2 v_w; uniform sampler2D u_edge; uniform float u_px, u_time; uniform int u_kind; ${OUT}${NOISE}
float edge(vec2 w) { // B-spline, so that coarse cells still make a drawn line
  vec2 n = vec2(${NX}.0, ${NY}.0), p = w / vec2(${MX}.0, ${MY}.0) * n - 0.5, i = floor(p), f = p - i;
  vec2 a = f * f * f / 6.0, b = (1.0 + 3.0 * f * (1.0 + f * (1.0 - f))) / 6.0, g1 = a + b, g0 = 1.0 - g1;
  vec2 b0 = (4.0 + f * f * (3.0 * f - 6.0)) / 6.0, h0 = (i - 0.5 + b0 / g0) / n, h1 = (i + 1.5 + a / g1) / n;
  return g0.y * (g0.x * texture(u_edge, vec2(h0.x, h0.y)).r + g1.x * texture(u_edge, vec2(h1.x, h0.y)).r) + g1.y * (g0.x * texture(u_edge, vec2(h0.x, h1.y)).r + g1.x * texture(u_edge, vec2(h1.x, h1.y)).r);
}
void main() {
  float d = -edge(v_w) + (noise(v_w * 0.07) - 0.5) * 7.0 + (noise(v_w * 0.23) - 0.5) * 2.4, lw = max(0.35, 0.3 * u_px); // units into the water
  float off = abs(d) * max(u_px, 1.0 / max(length(vec2(dFdx(d), dFdy(d))), 0.02)); // pixels to the shore, even where it shelves
  if (d < -1.5) {
    if (u_kind != 2 || d < -46.0) discard;
    // salt marsh behind the shore: broken level strokes
    float wet = smoothstep(-46.0, -8.0, d), row = v_w.y / 4.2, f = abs(fract(row) - 0.5) * 4.2 * u_px;
    float dash = smoothstep(0.56, 0.62, noise(vec2(v_w.x * 0.11 + floor(row) * 7.7, floor(row) * 3.1)) + 0.16 * wet);
    float c = (1.0 - smoothstep(0.16 * u_px, 0.16 * u_px + 0.9, f)) * dash * wet;
    o_tint = vec4(0.0, 0.07, 0.16, 0.8 * wet); o_line = vec4(0.0, 0.55 * c, 0.0, max(c, 0.0));
    return;
  }
  float in_ = smoothstep(-0.5, 0.5, d * u_px), shore = 1.0 - smoothstep(lw, lw + 1.0, off);
  if (u_kind == 2) {
    float at = 0.0, lines = 0.0;
    for (int i = 0; i < 11; i++) {
      at += 2.6 + 0.85 * float(i);
      float w = d - at + (noise(vec2(v_w.x + v_w.y, v_w.x - v_w.y) * 0.02 + float(i) * 5.0) - 0.5) * 0.22 * at, fade = 1.0 - float(i) / 11.0;
      float gap = smoothstep(0.16 + 0.035 * float(i), 0.26 + 0.035 * float(i), noise(v_w * 0.045 + float(i) * 13.0));
      lines = max(lines, (1.0 - smoothstep(0.17 * u_px, 0.17 * u_px + 0.9, abs(w) * u_px)) * fade * gap);
    }
    float deep = smoothstep(0.0, 90.0, d);
    o_tint = vec4(vec3(0.0, 0.02, 0.0) + vec3(0.0, 0.0, 0.46) * (1.0 - 0.72 * deep), (0.80 + 0.2 * deep) * in_);
    o_line = vec4(shore * 0.9, lines * 0.72, 0.0, max(in_, shore));
  } else {
    // ice: crevasses bow with the front, moraine is carried down in long bands
    float bow = d + 0.00035 * (v_w.y - 560.0) * (v_w.y - 560.0), pitch = 13.0, q = bow / pitch + 0.5 * noise(v_w * 0.03);
    float f = abs(fract(q) - 0.5) * pitch * u_px, run = smoothstep(0.42, 0.58, noise(vec2(v_w.y * 0.045, floor(q) * 3.7)));
    float crack = (1.0 - smoothstep(0.24 * u_px, 0.24 * u_px + 0.9, f)) * run;
    float band = smoothstep(0.62, 0.8, noise(vec2(v_w.x * 0.006 + 3.0, v_w.y * 0.05)));
    vec2 c = mat2(0.829, 0.559, -0.559, 0.829) * v_w / 3.1, g = floor(c), f2 = fract(c) - 0.5 - 0.7 * (vec2(hash(g), hash(g + 7.0)) - 0.5);
    float stone = step(hash(g + 3.0), 0.3 * band + 0.6 * smoothstep(16.0, 0.0, d)) * (1.0 - smoothstep(0.12, 0.12 + 0.4 / u_px, length(f2)));
    o_tint = vec4(0.0, 0.0, 0.10 + 0.24 * smoothstep(34.0, 0.0, d) + 0.05 * band, in_);
    o_line = vec4(max(shore, stone * 0.5), crack * 0.62, 0.0, max(in_, shore));
  }
}`;
const FLOOD_FS = `
in vec2 v_w; uniform sampler2D u_flood; uniform float u_px; ${OUT}${NOISE}
void main() {
  float d = texture(u_flood, v_w / vec2(${MX}.0, ${MY}.0)).r;
  d += (noise(v_w * 0.06) - 0.5) * 0.22 * step(0.004, d);
  if (d < 0.06) discard;
  float row = v_w.y / 3.4, f = abs(fract(row) - 0.5) * 3.4 * u_px;
  float dash = smoothstep(0.30, 0.42, noise(vec2(v_w.x * 0.035 + floor(row) * 5.3, floor(row))) + d * 0.5);
  float w = (0.10 + 0.34 * min(1.0, d)) * u_px;
  o_tint = vec4(0.0, 0.0, 0.42 * smoothstep(0.06, 0.4, d), 0.0);
  o_line = vec4(0.0, (1.0 - smoothstep(w * 0.5, w * 0.5 + 0.9, f)) * dash * smoothstep(0.06, 0.2, d) * 0.6, 0.0, 0.0);
}`;

const COPY_FS = `
uniform sampler2D u_tint, u_line; ${OUT}
void main() { ivec2 p = ivec2(gl_FragCoord.xy); o_tint = texelFetch(u_tint, p, 0); o_line = texelFetch(u_line, p, 0); }`;

const FULL_VS = `void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const PRESS_FS = `
uniform sampler2D u_tint, u_line, u_paper; uniform vec2 u_res; uniform float u_dpr; uniform vec3 u_sheet, u_ta, u_tb, u_tc, u_la, u_lb, u_lc;
out vec4 o;
vec3 lay(vec3 under, vec3 ink, float c) { return under * mix(vec3(1), ink, clamp(c, 0.0, 1.0)); }
void main() {
  vec2 px = gl_FragCoord.xy, uv = px / u_res;
  vec4 a = texture(u_paper, px / (420.0 * u_dpr)), b = texture(u_paper, px / (1500.0 * u_dpr) + 0.37), c0 = texture(u_paper, px / (173.0 * u_dpr) + 0.11);
  float tooth = 0.6 * a.r + 0.4 * c0.r;
  vec2 wob = (vec2(b.g, b.b) - 0.5) * 1.1 * u_dpr + (vec2(a.g, c0.g) - 0.5) * 0.7 * u_dpr;
  vec2 k = u_dpr / u_res;
  float coral = texture(u_tint, uv + wob / u_res + vec2(0.95, 0.45) * k).r;
  float ochre = texture(u_tint, uv + wob / u_res + vec2(-0.55, 0.85) * k).g;
  float teal = texture(u_tint, uv + wob / u_res + vec2(-0.35, -0.95) * k).b;
  vec4 ln = texture(u_line, uv + (vec2(a.g, c0.b) - 0.5) * 0.35 * k);
  float blue = texture(u_line, uv + wob * 0.6 / u_res + vec2(0.35, -0.3) * k).g;
  float red = texture(u_line, uv + vec2(-0.4, 0.2) * k).b;
  float chalk = 0.80 + 0.30 * tooth + 0.16 * (b.r - 0.5);
  vec3 paper = u_sheet;
  paper *= 0.965 + 0.055 * a.r + 0.03 * (b.g - 0.5);
  paper = mix(paper, paper * vec3(0.95, 0.89, 0.78), smoothstep(0.62, 0.92, b.b) * 0.5);
  paper *= 1.0 - 0.05 * a.a;
  vec3 col = paper;
  col = lay(col, u_tb, ochre * chalk);
  col = lay(col, u_ta, coral * chalk);
  col = lay(col, u_tc, teal * chalk);
  float bite = 0.86 + 0.22 * tooth;
  col = lay(col, u_lc, red * bite);
  col = lay(col, u_lb, blue * bite);
  col = lay(col, u_la, ln.r * bite);
  vec2 q = uv - 0.5;
  col *= 1.0 - 0.13 * smoothstep(0.32, 0.78, length(q * vec2(1.0, 0.94)));
  o = vec4(col, 1.0);
}`;

function paperTile() { // r: tooth, g and b: slow drifts, a: fibres
  const N = 512, d = new Uint8Array(N * N * 4);
  let s = 1234567;
  const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const octave = (n) => { const g = Float32Array.from({ length: n * n }, r); return (x, y) => { const u = (x / N) * n, v = (y / N) * n, i = u | 0, j = v | 0; let fx = u - i, fy = v - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const at = (a, b) => g[(b % n) * n + (a % n)]; return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy; }; };
  const f = [octave(256), octave(128), octave(64)], g = [octave(8), octave(16), octave(32)], b = [octave(6), octave(13), octave(40)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = 255 * Math.min(1, Math.max(0, 0.5 + 1.25 * (0.3 * r() + 0.3 * f[0](x, y) + 0.25 * f[1](x, y) + 0.15 * f[2](x, y) - 0.5)));
    d[i + 1] = 255 * (0.5 * g[0](x, y) + 0.3 * g[1](x, y) + 0.2 * g[2](x, y));
    d[i + 2] = 255 * (0.5 * b[0](x, y) + 0.3 * b[1](x, y) + 0.2 * b[2](x, y));
  }
  for (let k = 0; k < 420; k++) { // fibres
    let x = r() * N, y = r() * N, t = r() * 7, len = 8 + r() * 34, w = 60 + r() * 120;
    for (let q = 0; q < len; q++) { t += (r() - 0.5) * 0.35; x += Math.cos(t); y += Math.sin(t); const i = (((y | 0) & 511) * N + ((x | 0) & 511)) * 4 + 3; d[i] = Math.max(d[i], w); }
  }
  return { N, d };
}

export function makePress(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // kept, because most frames print only the water again
  if (!gl) throw new Error('WebGL2 is needed to print the map');
  const P = {
    ribbon: program(gl, COURSE_VS, RIBBON_FS, ['a0', 'b0', 'a1', 'b1']), water: program(gl, COURSE_VS, WATER_FS, ['a0', 'b0', 'a1', 'b1']),
    stroke: program(gl, STROKE_VS, STROKE_FS, ['a', 'b']), mark: program(gl, MARK_VS, MARK_FS, ['a', 'b']), plot: program(gl, PLOT_VS, PLOT_FS, ['a', 'b']),
    ground: program(gl, SHEET_VS, GROUND_FS, []), flood: program(gl, SHEET_VS, FLOOD_FS, []), cover: program(gl, SHEET_VS, COVER_FS, []), press: program(gl, FULL_VS, PRESS_FS, []),
    copy: program(gl, COURSE_VS, COPY_FS, ['a0', 'b0', 'a1', 'b1']), patch: program(gl, COURSE_VS, PRESS_FS, ['a0', 'b0', 'a1', 'b1']),
  };
  const still = plates(gl), wetp = plates(gl, true), blank = gl.createVertexArray();
  const paper = texture(gl, { wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR });
  { const { N, d } = paperTile(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); }
  const symbols = texture(gl, { min: gl.LINEAR_MIPMAP_LINEAR });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas()); gl.generateMipmap(gl.TEXTURE_2D);
  const ground = texture(gl), flood = texture(gl), mask = texture(gl), edge = texture(gl);
  let kind = 0;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  let cam, prog;
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
  const use = (name) => {
    prog = P[name]; gl.useProgram(prog.p);
    const { u } = prog;
    if (u.u_mat) { gl.uniformMatrix2fv(u.u_mat, false, cam.mat); gl.uniform2f(u.u_off, cam.ox, cam.oy); gl.uniform2f(u.u_res, cam.w, cam.h); }
    if (u.u_px) gl.uniform1f(u.u_px, cam.px);
    if (u.u_ground) bind(0, ground, u.u_ground);
    if (u.u_mask) bind(1, mask, u.u_mask);
    if (u.u_atlas) bind(2, symbols, u.u_atlas);
    if (u.u_flood) bind(3, flood, u.u_flood);
    if (u.u_edge) bind(4, edge, u.u_edge);
    if (u.u_kind) gl.uniform1i(u.u_kind, kind);
    return u;
  };
  const over = () => { gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); };
  const print = () => { gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); }; // overprint: inks add, never erase

  return {
    gl, use, over, print,
    course: () => mesh(gl, COURSE, { usage: gl.DYNAMIC_DRAW }), channel: () => mesh(gl, CHANNEL, { usage: gl.DYNAMIC_DRAW }), stroke: (watch) => mesh(gl, STROKE, { usage: gl.DYNAMIC_DRAW, watch }), marks: () => mesh(gl, [4, 4], { divisor: 1, usage: gl.DYNAMIC_DRAW, watch: true }),
    ground(bytes) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ground); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NX, NY, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes); },
    flood(bytes) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flood); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NX, NY, 0, gl.RED, gl.UNSIGNED_BYTE, bytes); },
    edge(floats) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, edge); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NX, NY, 0, gl.RED, gl.FLOAT, floats); },
    inks(pal, k) {
      kind = k;
      for (const { p, u } of [P.press, P.patch]) { gl.useProgram(p); gl.uniform3f(u.u_sheet, ...pal.paper); 'abc'.split('').forEach((q, i) => { gl.uniform3f(u[`u_t${q}`], ...pal.tints[i]); gl.uniform3f(u[`u_l${q}`], ...pal.lines[i]); }); }
    },
    mask(w, h, bytes) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, bytes); },
    sheet() { gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    // cam: { mat, ox, oy, px, w, h, frame: [x, y, w, h] } in device pixels, y down
    // region(uniforms) draws the shapes to be done again; all else stays as it is on the plate. Without it the whole sheet is done.
    begin(which, c, fresh, region) {
      cam = c;
      still.size(c.w, c.h); wetp.size(c.w, c.h);
      const t = which === 'still' ? still : wetp;
      if (!fresh && !region) {
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, still.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, wetp.fb);
        for (const i of [0, 1]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0, gl.NONE]); gl.blitFramebuffer(0, 0, c.w, c.h, 0, 0, c.w, c.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.viewport(0, 0, c.w, c.h);
      if (fresh) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      gl.enable(gl.SCISSOR_TEST); gl.scissor(c.frame[0], c.h - c.frame[1] - c.frame[3], c.frame[2], c.frame[3]);
      if (region) {
        gl.clear(gl.STENCIL_BUFFER_BIT); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.disable(gl.BLEND);
        const u = use('copy'); bind(5, still.tex[0], u.u_tint); bind(6, still.tex[1], u.u_line);
        region(u);
        gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      }
      gl.enable(gl.BLEND);
    },
    blank([x, y, w, h]) { gl.scissor(x, cam.h - y - h, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.scissor(cam.frame[0], cam.h - cam.frame[1] - cam.frame[3], cam.frame[2], cam.frame[3]); },
    lay(dpr, region) {
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.STENCIL_ATTACHMENT]);
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cam.w, cam.h);
      const u = use(region ? 'patch' : 'press');
      bind(0, wetp.tex[0], u.u_tint); bind(1, wetp.tex[1], u.u_line); bind(2, paper, u.u_paper);
      gl.uniform2f(u.u_res, cam.w, cam.h); gl.uniform1f(u.u_dpr, dpr);
      if (region) region(u); else { gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    },
  };
}
