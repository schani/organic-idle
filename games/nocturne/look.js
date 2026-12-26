// Colours: of kinds, of hours, of seasons, of each water.
import { DUSK, DAWN, DAY } from './sim.js';

export const lin = (hex) => [16, 8, 0].map((s) => ((parseInt(hex.slice(1), 16) >> s) & 255) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// A kind's hue runs round these six. The throat, the ring on the water and the note in the score share it.
const GLOWS = ['#ffd68a', '#ffa63e', '#ff6a36', '#ff9a7e', '#b9dc5c', '#74d8bc'].map(lin);
const SKINS = [[0.30, 0.235, 0.115], [0.30, 0.150, 0.030], [0.25, 0.055, 0.022], [0.175, 0.070, 0.085], [0.070, 0.200, 0.030], [0.030, 0.140, 0.150]];
const INKS = [[255, 230, 176], [255, 192, 108], [255, 142, 100], [250, 170, 166], [198, 224, 128], [140, 222, 208]];
const round = (set, hue) => { const p = hue * set.length, i = Math.floor(p) % set.length; return mix(set[i], set[(i + 1) % set.length], p % 1); };
export const glowOf = (hue) => round(GLOWS, hue);
export const skinOf = (hue) => round(SKINS, hue);
export const inkOf = (hue, a = 1) => `rgba(${round(INKS, hue).map(Math.round).join()},${a})`;
export const AMBER = lin('#ffae52');

const P = (top, low, mist, tree, deep, amb, stars, fog) => ({ top: lin(top), low: lin(low), mist: lin(mist), tree: lin(tree), deep: lin(deep), amb: lin(amb), stars, fog });
const LANDS = {
  home: {
    full: P('#0f2a45', '#37615f', '#4a6f69', '#081d1d', '#05211f', '#4a6f74', 0.5, 0.36),
    dark: P('#0c1540', '#2a4668', '#2f4a63', '#060f1c', '#04121f', '#34507a', 1, 0.24),
    dawn: P('#2a5a92', '#b3c3cd', '#8fb3c8', '#1a3f55', '#0b3146', '#86a9c0', 0.08, 0.85),
    day: P('#6fa0b4', '#e2dfc8', '#b4c9c2', '#35604f', '#18463f', '#b4c6ba', 0, 0.55),
    dusk: P('#24396a', '#b08a80', '#74808f', '#182f3c', '#09262e', '#6f7f90', 0.15, 0.42),
  },
  tarn: {
    full: P('#10214a', '#4d7396', '#7f9fb8', '#22344e', '#061a2c', '#6d8cb0', 0.7, 0.10),
    dark: P('#070d2c', '#1c3a5e', '#35557a', '#101d36', '#030e1e', '#3c5a86', 1.3, 0.06),
    dawn: P('#3f6fae', '#f0b9a4', '#c9b6c4', '#5a6f96', '#123a58', '#a9b4d0', 0.1, 0.28),
    day: P('#4f8fc4', '#d8e6ea', '#cfdfe6', '#8aa0b4', '#0e4a62', '#cfdce4', 0, 0.18),
    dusk: P('#2c3478', '#e08a72', '#a88aa2', '#3a3f66', '#0c2440', '#8a86ac', 0.2, 0.16),
  },
  cave: {
    full: P('#04080c', '#0a1a22', '#12303a', '#05090c', '#010a0c', '#3c7682', 0.9, 0.10),
    dark: P('#030609', '#08151c', '#102a34', '#040709', '#01080a', '#366c7a', 1, 0.08),
    dawn: P('#0a1216', '#24343a', '#3c5054', '#0b1214', '#03100f', '#5a7274', 0.7, 0.20),
    day: P('#141a18', '#4a5548', '#6a7260', '#161c18', '#061a16', '#8a927c', 0.45, 0.30),
    dusk: P('#0a0e12', '#2a2a2c', '#3f3a38', '#0b0c0e', '#030c0e', '#5a5e60', 0.7, 0.18),
  },
};
// What a season does to sky, horizon and mist, foliage, light. The year turns from early summer.
const YEAR = [
  { at: 0.00, sky: [1, 1, 1], low: [1, 1, 1], leaf: [1, 1.05, 0.95], amb: [1, 1, 1], leaves: 0, frost: 0 },
  { at: 0.20, sky: [1.05, 0.97, 1.12], low: [1.20, 1.0, 0.88], leaf: [1, 1.1, 0.7], amb: [1.05, 1, 0.95], leaves: 0, frost: 0 },
  { at: 0.42, sky: [1.12, 0.90, 1.05], low: [1.42, 0.95, 0.80], leaf: [2.9, 1.05, 0.45], amb: [1.12, 0.97, 0.92], leaves: 1, frost: 0 },
  { at: 0.58, sky: [0.95, 0.92, 1.15], low: [1.15, 0.98, 1.05], leaf: [1.8, 1.05, 0.95], amb: [0.98, 1.0, 1.08], leaves: 0.6, frost: 0.6 },
  { at: 0.72, sky: [0.90, 1.02, 1.30], low: [0.95, 1.08, 1.32], leaf: [1.25, 1.35, 1.6], amb: [0.98, 1.08, 1.20], leaves: 0.1, frost: 1 },
  { at: 0.88, sky: [1.02, 1.02, 1.05], low: [1.12, 1.05, 0.98], leaf: [0.95, 1.35, 0.85], amb: [1, 1.03, 1], leaves: 0, frost: 0.1 },
];
export function season(year) {
  let i = YEAR.length - 1; while (i > 0 && year < YEAR[i].at) i--;
  const a = YEAR[i], b = YEAR[(i + 1) % YEAR.length], span = (b.at - a.at + 1) % 1, t = smooth(0, 1, ((year - a.at + 1) % 1) / span), out = {};
  for (const k in a) out[k] = mix(a[k], b[k], t);
  return out;
}
const times = (c, m) => c.map((v, i) => v * m[i]);

export function hourOf(sim) {
  const { env, s } = sim, tau = env.tau, set = LANDS[s.world], phase = 0.5 - 0.5 * Math.cos(env.moon * 6.2831853), full = Math.sqrt(phase), night = mix2(set.dark, set.full, full);
  const stops = [[0, set.day], [0.045, set.dusk], [DUSK + 0.03, night], [DAWN, night], [DAWN + 0.065, set.dawn], [DAY + 0.035, set.day], [1, set.day]];
  let i = 0; while (i < stops.length - 2 && tau > stops[i + 1][0]) i++;
  const pal = mix2(stops[i][1], stops[i + 1][1], smooth(stops[i][0], stops[i + 1][0], tau)), y = season(env.year), k = s.world === 'home' ? 1 : s.world === 'tarn' ? 0.35 : 0;
  const lean = (m) => mix([1, 1, 1], m, k);
  Object.assign(pal, { top: times(pal.top, lean(y.sky)), low: times(pal.low, lean(y.low)), mist: times(pal.mist, lean(mix(y.low, [1, 1, 1], 0.35))), tree: times(pal.tree, lean(y.leaf)), deep: times(pal.deep, lean(y.sky)), amb: times(pal.amb, lean(y.amb)), leaf: y.leaf, leaves: s.world === 'home' ? y.leaves : 0, frost: s.world === 'tarn' ? 1 : y.frost * k });
  const arc = clamp((tau - 0.02) / (DAY - 0.02)), up = Math.sin(Math.PI * arc);
  pal.moon = [mix(2.2, 15.4, arc), 3.4 + 3.5 * up, 0.44, env.moon];
  // A thin moon still lays its path.
  pal.moonlight = s.world === 'cave' ? 0 : (0.34 + 0.66 * phase) * smooth(0.02, 0.12, phase) * smooth(0.02, 0.1, tau) * (1 - smooth(DAWN + 0.03, DAY, tau)) * mix(0.55, 1, up);
  pal.dayness = s.world === 'cave' ? 0 : 1 - env.dark; pal.sun = 1 - env.dark;
  return pal;
}
function mix2(a, b, t) { const o = {}; for (const k in a) o[k] = mix(a[k], b[k], t); return o; }
