// Flowers of the meadow, and the honeys they make. Season runs 0..1 from the first of March.
// col: honey as a transmission colour, petal/pol: what the view paints, note: what it tastes of.
export const FLORA = [
  { id: 'willow', name: 'Willow', from: 0.02, to: 0.14, nectar: 0.7, pollen: 2.0, col: [0.93, 0.80, 0.36], petal: [0.86, 0.85, 0.42], pol: [0.95, 0.82, 0.25], note: 'green bark and cut hay', tree: 1 },
  { id: 'dandelion', name: 'Dandelion', from: 0.09, to: 0.21, nectar: 1.0, pollen: 1.5, col: [0.98, 0.68, 0.10], petal: [0.98, 0.78, 0.10], pol: [0.98, 0.58, 0.08], note: 'warm hay, a little fierce' },
  { id: 'cherry', name: 'Cherry blossom', from: 0.12, to: 0.21, nectar: 1.3, pollen: 1.0, col: [0.97, 0.86, 0.55], petal: [0.98, 0.86, 0.89], pol: [0.80, 0.66, 0.36], note: 'almond and rain', tree: 1 },
  { id: 'acacia', name: 'Black locust', from: 0.21, to: 0.30, nectar: 1.9, pollen: 0.3, col: [0.97, 0.95, 0.76], petal: [0.97, 0.97, 0.92], pol: [0.90, 0.86, 0.64], note: 'vanilla, clear as glass', tree: 1 },
  { id: 'clover', name: 'Clover', from: 0.24, to: 0.46, nectar: 1.2, pollen: 1.0, col: [0.97, 0.78, 0.36], petal: [0.90, 0.60, 0.74], pol: [0.55, 0.40, 0.22], note: 'cut grass and butter' },
  { id: 'borage', name: 'Borage', from: 0.27, to: 0.48, nectar: 1.3, pollen: 0.7, col: [0.95, 0.92, 0.72], petal: [0.36, 0.48, 0.88], pol: [0.74, 0.76, 0.82], note: 'cucumber, cool water' },
  { id: 'lime', name: 'Lime', from: 0.31, to: 0.39, nectar: 2.4, pollen: 0.4, col: [0.86, 0.86, 0.42], petal: [0.90, 0.92, 0.62], pol: [0.80, 0.84, 0.42], note: 'mint, menthol, green wood', tree: 1 },
  { id: 'lavender', name: 'Lavender', from: 0.33, to: 0.47, nectar: 1.4, pollen: 0.4, col: [0.96, 0.84, 0.52], petal: [0.58, 0.46, 0.82], pol: [0.86, 0.66, 0.36], note: 'linen cupboards' },
  { id: 'buckwheat', name: 'Buckwheat', from: 0.40, to: 0.54, nectar: 1.6, pollen: 0.8, col: [0.60, 0.35, 0.16], petal: [0.96, 0.88, 0.86], pol: [0.76, 0.70, 0.34], note: 'malt, treacle, stable door' },
  { id: 'sunflower', name: 'Sunflower', from: 0.43, to: 0.56, nectar: 1.3, pollen: 1.5, col: [0.99, 0.72, 0.06], petal: [0.99, 0.74, 0.08], pol: [0.98, 0.62, 0.06], note: 'beeswax and apricot' },
  { id: 'heather', name: 'Heather', from: 0.48, to: 0.61, nectar: 1.7, pollen: 0.8, col: [0.82, 0.47, 0.17], petal: [0.72, 0.40, 0.66], pol: [0.66, 0.62, 0.56], note: 'smoke, toffee, set like jelly' },
  { id: 'ivy', name: 'Ivy', from: 0.57, to: 0.69, nectar: 1.1, pollen: 1.5, col: [0.90, 0.80, 0.52], petal: [0.72, 0.78, 0.40], pol: [0.94, 0.74, 0.16], note: 'bitter leaf, quick to set' },
  { id: 'honeydew', name: 'Honeydew', from: 0.36, to: 0.60, nectar: 0.0, pollen: 0.0, col: [0.50, 0.28, 0.16], petal: [0.20, 0.32, 0.24], pol: [0.4, 0.4, 0.3], note: 'pine resin, figs, no flower at all', tree: 1 },
];
export const F = Object.fromEntries(FLORA.map((f, i) => [f.id, i]));

/** counts per flower → name, note, key, colour */
export function describe(mix) {
  const total = mix.reduce((a, b) => a + b, 0) || 1;
  const rank = mix.map((v, i) => [v / total, i]).filter(([v]) => v > 0.07).sort((a, b) => b[0] - a[0]);
  const [a, b, c] = rank.map(([, i]) => i);
  const [pa, pb = 0, pc = 0] = rank.map(([v]) => v);
  const col = [0, 1, 2].map((k) => mix.reduce((s, v, i) => s + (v / total) * FLORA[i].col[k], 0));
  const n = (i) => FLORA[i].name;
  const first = (i) => FLORA[i].note.split(',')[0];
  let key, name, note;
  if (pa > 0.8) { key = `${a}`; name = `Pure ${n(a).toLowerCase()}`; note = FLORA[a].note; }
  else if (b === undefined) { key = `${a}.w`; name = `${n(a)} wildflower`; note = `${first(a)}, and the whole hedge`; }
  else if (pa + pb > 0.72 || c === undefined) { key = `${a}.${b}`; name = `${n(a)} & ${n(b).toLowerCase()}`; note = `${first(a)}, then ${first(b)}`; }
  else { key = `${a}.${[b, c].sort((x, y) => x - y).join('.')}`; name = `${n(a)}, ${n(b).toLowerCase()}, ${n(c).toLowerCase()}`; note = `${first(a)} over ${first(b)} and ${first(c)}`; }
  return { key, name, note, col, parts: rank.slice(0, 4).map(([v, i]) => [i, Math.round(v * 100)]) };
}
