// Genes to paint. Lightness is the albedo gene; hue avoids leaf green so blossoms always stand off the ground.
const lin = (x) => x;
export function oklch(L, C, h) {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => lin(Math.min(1, Math.max(0, v))));
}
const D = Math.PI / 180;
// gene 0..1 to degrees: blue, violet, magenta, rose, vermilion, apricot, straw, then over the greens to teal
const STOPS = [235, 272, 300, 330, 358, 18, 34, 52, 72, 92];
export function hueAngle(h) {
  const x = (((h % 1) + 1) % 1) * STOPS.length, i = Math.floor(x), f = x - i;
  if (i === STOPS.length - 1) return f < 0.4 ? 92 + 8 * f : 180 + 55 * ((f - 0.4) / 0.6);
  const a = STOPS[i % STOPS.length]; let b = STOPS[(i + 1) % STOPS.length];
  if (b - a > 180) b -= 360; if (a - b > 180) b += 360;
  return a + (b - a) * f;
}
export function petal(l) {
  const t = Math.min(1, Math.max(0, (l.a - 0.1) / 0.72)), h = hueAngle(l.hue), warm = Math.cos((h - 60) * D);
  const L = 0.33 + 0.6 * t ** 0.85, C = (0.075 + 0.55 * t * (1 - t) ** 0.9) * (0.62 + 0.12 * warm);
  const cool = Math.cos((h - 235) * D), lemon = Math.max(0, Math.cos((h - 98) * D)) ** 8; // paint has no electric blue
  return { L: L - 0.05 * Math.max(0, cool) * t, C: Math.min(0.19, C) * (1 - 0.34 * Math.max(0, cool)) * (1 - 0.3 * lemon), h };
}
export function petalColours(l) {
  const { L, C, h } = petal(l), f = l.f;
  const body = oklch(L, C, h * D);
  const throat = oklch(Math.max(0.24, L - 0.16), Math.min(0.22, C + 0.05), (h + (f[6] - 0.5) * 70) * D);
  const tip = oklch(Math.min(0.97, L + 0.07), C * 0.72, (h + (f[5] - 0.5) * 40) * D);
  const heart = f[6] < 0.55 ? oklch(0.82, 0.16, (78 + f[4] * 18) * D) : f[6] < 0.8 ? oklch(0.36, 0.09, (10 + f[4] * 40) * D) : oklch(0.93, 0.06, 105 * D);
  return { body, throat, tip, heart };
}
const s = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
export const css = (c, a = 1) => `rgba(${s(c[0])},${s(c[1])},${s(c[2])},${a})`;
