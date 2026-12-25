// The sheet, its grid, and the fixed ground: bluffs and soils. Depends only on the seed.
export const MX = 1600, MY = 1000, CELL = 12.5, NX = 128, NY = 80, NC = NX * NY;

const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export const fbm = (x, y, s) => 0.55 * noise(x, y, s) + 0.29 * noise(x * 2.03 + 7, y * 2.03, s + 1) + 0.16 * noise(x * 4.1, y * 4.1 + 3, s + 2);

export function makeValley(seed) {
  const s = seed & 0xffff;
  // High ground top left and bottom right; the valley crosses the sheet between them.
  const topAt = (x) => 52 + 215 / (1 + Math.exp((x - 500) / 60)) + 120 * (fbm(x / 210, 1.5, s) - 0.42) + 26 * (noise(x / 47, 9, s) - 0.5);
  const bottomAt = (x) => 952 - 275 / (1 + Math.exp((1050 - x) / 70)) - 120 * (fbm(x / 230, 5.5, s + 40) - 0.42) - 26 * (noise(x / 51, 3, s + 9) - 0.5);
  const table = (fn) => { const a = Float64Array.from({ length: 1201 }, (_, i) => fn(i * 2 - 400)); return (x) => { const u = Math.max(0, Math.min(1199.99, (x + 400) / 2)), i = u | 0; return a[i] + (a[i + 1] - a[i]) * (u - i); }; };
  const top = table(topAt), bottom = table(bottomAt);
  // 0 in the valley, 1 well inside the bluffs
  const rock = (x, y) => Math.min(1, Math.max(0, 0.5 + Math.max(top(x) - y, y - bottom(x)) / 16));
  const give = (x, y) => (0.3 + 1.05 * fbm(x / 46, y / 46, s + 77)) * (1 - 0.95 * rock(x, y));
  const upland = new Uint8Array(NC), soil = new Float32Array(NC);
  let floor = 0;
  for (let c = 0; c < NC; c++) {
    const x = ((c % NX) + 0.5) * CELL, y = (((c / NX) | 0) + 0.5) * CELL;
    upland[c] = rock(x, y) > 0.5 ? 1 : 0;
    soil[c] = give(x, y);
    floor += 1 - upland[c];
  }
  const axis = (x) => (top(x) + bottom(x)) / 2;
  return { top, bottom, rock, give, axis, upland, soil, floor };
}
