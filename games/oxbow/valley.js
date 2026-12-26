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

export function makeValley(seed, kind = 'valley') {
  const s = seed & 0xffff, rough = (x, u, v, a) => 120 * (fbm(x / 210, u, s + a) - 0.42) + 26 * (noise(x / 47, v, s + a) - 0.5), ramp = (x) => 1 / (1 + Math.exp(x));
  // High ground top left and bottom right; the valley crosses the sheet between them.
  const [topAt, bottomAt] = {
    valley: [(x) => 52 + 215 * ramp((x - 500) / 60) + 88 * ramp((1225 - x) / 26) + rough(x, 1.5, 9, 0), (x) => 952 - 262 * ramp((1085 - x) / 46) - 120 * (fbm(x / 230, 5.5, s + 40) - 0.42) - 26 * (noise(x / 51, 3, s + 9) - 0.5)],
    // walls of a glacier's trough, opening downstream
    forks: [(x) => 70 + 210 * ramp((x - 560) / 90) + 70 * ramp((1225 - x) / 26) + 0.8 * rough(x, 3.5, 6, 11), (x) => 900 - 90 * ramp((x - 330) / 90) - 215 * ramp((1080 - x) / 60) - 0.7 * rough(x, 7.5, 2, 23)],
    // an old shore on the left, then nothing but what the river brings
    mouths: [(x) => -120 + 385 * ramp((x - 455) / 26) + 0.5 * rough(x, 2.5, 4, 31), (x) => 1130 - 190 * ramp((x - 250) / 40) - 0.6 * rough(x, 4.5, 8, 37)],
  }[kind];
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
  const snout = (y) => 70 * (noise(y / 190, 2, s + 5) - 0.5) + 26 * (noise(y / 48, 6, s + 5) - 0.5) - 0.00022 * (y - axis(0)) ** 2;
  const coast = (y) => 330 + 90 * (noise(y / 170, 3, s) - 0.5) + 40 * (noise(y / 60, 5, s) - 0.5);
  return { kind, top, bottom, rock, give, axis, upland, soil, floor, snout, coast };
}
