// Genes to paint. Lightness is the albedo gene; hue avoids leaf green so blossoms always stand off the ground.
const lin = (x) => x;
export function oklch(L, C, h) {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => lin(Math.min(1, Math.max(0, v))));
}
const D = Math.PI / 180;
// gene 0..1 to degrees: blue, violet, magenta, rose, coral, apricot, straw, then over the greens to turquoise
const STOPS = [252, 284, 310, 334, 356, 16, 36, 62, 92, 205];
export function hueAngle(h) {
  const x = (((h % 1) + 1) % 1) * STOPS.length, i = Math.floor(x), f = x - i;
  if (i === 8) return f < 0.5 ? 92 + 10 * f : 190 + 30 * (f - 0.5);
  const a = STOPS[i]; let b = STOPS[(i + 1) % STOPS.length];
  if (b - a > 180) b -= 360; if (a - b > 180) b += 360;
  return a + (b - a) * f;
}
export function petal(l) {
  const t = Math.min(1, Math.max(0, (l.a - 0.1) / 0.72));
  let h = ((hueAngle(l.hue) % 360) + 360) % 360;
  // Dark orange and dark yellow are mud. Flowers that dark are oxblood and plum.
  const mud = Math.max(0, 1 - Math.abs(h - 68) / 62), deep = 1 - Math.min(1, Math.max(0, (t - 0.16) / 0.42));
  if (mud > 0) h -= (h - 6) * Math.min(1, mud * 1.7) * deep * deep * (3 - 2 * deep);
  const warm = Math.cos((h - 60) * D), sun = Math.max(0, Math.cos((h - 78) * D)) ** 3;
  const L = 0.31 + 0.6 * t ** 0.8 + 0.05 * sun * Math.sin(Math.PI * t), C = (0.085 + 0.58 * t * (1 - t) ** 0.95) * (0.66 + 0.12 * warm);
  const cool = Math.cos((h - 235) * D), lemon = Math.max(0, Math.cos((h - 98) * D)) ** 8; // paint has no electric blue
  return { L: L - 0.04 * Math.max(0, cool) * t, C: Math.min(0.2, C) * (1 - 0.26 * Math.max(0, cool)) * (1 - 0.22 * lemon), h };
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
