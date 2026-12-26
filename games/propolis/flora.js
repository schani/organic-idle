// Flowers of each land, and the honeys they make. Season runs 0..1 from the first of March; a flower may bloom over the turn of the year.
// col: honey as a transmission colour, petal/pol: what the view paints, note: what it tastes of.
export const FLORA = [
  { id: 'willow', name: 'Willow', land: 'home', from: 0.02, to: 0.14, nectar: 0.7, pollen: 2.0, col: [0.93, 0.80, 0.36], petal: [0.86, 0.85, 0.42], pol: [0.95, 0.82, 0.25], note: 'green bark and cut hay', tree: 1 },
  { id: 'dandelion', name: 'Dandelion', land: 'home', from: 0.09, to: 0.21, nectar: 1.0, pollen: 1.5, col: [0.98, 0.68, 0.10], petal: [0.98, 0.78, 0.10], pol: [0.98, 0.58, 0.08], note: 'warm hay, a little fierce' },
  { id: 'cherry', name: 'Cherry blossom', land: 'home', from: 0.12, to: 0.21, nectar: 1.3, pollen: 1.0, col: [0.97, 0.86, 0.55], petal: [0.98, 0.86, 0.89], pol: [0.80, 0.66, 0.36], note: 'almond and rain', tree: 1 },
  { id: 'acacia', name: 'Black locust', land: 'home', from: 0.21, to: 0.30, nectar: 1.9, pollen: 0.3, col: [0.97, 0.95, 0.76], petal: [0.97, 0.97, 0.92], pol: [0.90, 0.86, 0.64], note: 'vanilla, clear as glass', tree: 1 },
  { id: 'clover', name: 'Clover', land: 'home', from: 0.24, to: 0.46, nectar: 1.2, pollen: 1.0, col: [0.97, 0.78, 0.36], petal: [0.90, 0.60, 0.74], pol: [0.74, 0.46, 0.16], note: 'cut grass and butter' },
  { id: 'borage', name: 'Borage', land: 'home', from: 0.27, to: 0.48, nectar: 1.3, pollen: 0.7, col: [0.95, 0.92, 0.72], petal: [0.36, 0.48, 0.88], pol: [0.74, 0.76, 0.82], note: 'cucumber, cool water' },
  { id: 'lime', name: 'Lime', land: 'home', from: 0.31, to: 0.39, nectar: 2.4, pollen: 0.4, col: [0.86, 0.86, 0.42], petal: [0.90, 0.92, 0.62], pol: [0.80, 0.84, 0.42], note: 'mint, menthol, green wood', tree: 1 },
  { id: 'lavender', name: 'Lavender', land: 'home', from: 0.33, to: 0.47, nectar: 1.4, pollen: 0.4, col: [0.96, 0.84, 0.52], petal: [0.58, 0.46, 0.82], pol: [0.86, 0.66, 0.36], note: 'linen cupboards' },
  { id: 'buckwheat', name: 'Buckwheat', land: 'home', from: 0.40, to: 0.54, nectar: 1.6, pollen: 0.8, col: [0.60, 0.35, 0.16], petal: [0.96, 0.88, 0.86], pol: [0.84, 0.76, 0.24], note: 'malt, treacle, stable door' },
  { id: 'sunflower', name: 'Sunflower', land: 'home', from: 0.43, to: 0.56, nectar: 1.3, pollen: 1.5, col: [0.99, 0.72, 0.06], petal: [0.99, 0.74, 0.08], pol: [0.98, 0.62, 0.06], note: 'beeswax and apricot' },
  { id: 'heather', name: 'Heather', land: 'home', from: 0.48, to: 0.61, nectar: 1.7, pollen: 0.8, col: [0.82, 0.47, 0.17], petal: [0.72, 0.40, 0.66], pol: [0.78, 0.70, 0.50], note: 'smoke, toffee, set like jelly' },
  { id: 'ivy', name: 'Ivy', land: 'home', from: 0.57, to: 0.69, nectar: 1.1, pollen: 1.5, col: [0.90, 0.80, 0.52], petal: [0.72, 0.78, 0.40], pol: [0.94, 0.74, 0.16], note: 'bitter leaf, quick to set' },
  { id: 'honeydew', name: 'Honeydew', land: 'home', from: 0.36, to: 0.60, nectar: 0.0, pollen: 0.0, col: [0.50, 0.28, 0.16], petal: [0.20, 0.32, 0.24], pol: [0.4, 0.4, 0.3], note: 'pine resin, figs, no flower at all', tree: 1 },
  { id: 'rhododendron', name: 'Rhododendron', land: 'cliff', from: 0.00, to: 0.17, nectar: 1.9, pollen: 0.6, col: [0.90, 0.34, 0.14], petal: [0.86, 0.12, 0.24], pol: [0.94, 0.88, 0.62], note: 'red, bitter, and it makes the head swim', tree: 1 },
  { id: 'sal', name: 'Sal', land: 'cliff', from: 0.10, to: 0.21, nectar: 1.5, pollen: 1.6, col: [0.94, 0.70, 0.30], petal: [0.94, 0.90, 0.66], pol: [0.90, 0.74, 0.30], note: 'warm timber and tea', tree: 1 },
  { id: 'chilaune', name: 'Chilaune', land: 'cliff', from: 0.19, to: 0.30, nectar: 1.3, pollen: 1.8, col: [0.88, 0.62, 0.30], petal: [0.98, 0.96, 0.90], pol: [0.98, 0.72, 0.12], note: 'camellia, a clean bitterness', tree: 1 },
  { id: 'balsam', name: 'Balsam', land: 'cliff', from: 0.36, to: 0.52, nectar: 0.9, pollen: 1.1, col: [0.96, 0.86, 0.62], petal: [0.86, 0.44, 0.66], pol: [0.96, 0.94, 0.86], note: 'rain on hot stone' },
  { id: 'pinkbuckwheat', name: 'Hill buckwheat', land: 'cliff', from: 0.54, to: 0.68, nectar: 1.8, pollen: 1.0, col: [0.70, 0.40, 0.16], petal: [0.92, 0.42, 0.52], pol: [0.86, 0.78, 0.30], note: 'malt and iron' },
  { id: 'wildcherry', name: 'Autumn cherry', land: 'cliff', from: 0.64, to: 0.76, nectar: 1.7, pollen: 1.3, col: [0.97, 0.80, 0.46], petal: [0.96, 0.66, 0.76], pol: [0.88, 0.70, 0.34], note: 'almond in cold air', tree: 1 },
  { id: 'mustard', name: 'Mustard', land: 'cliff', from: 0.78, to: 0.96, nectar: 1.5, pollen: 1.8, col: [0.98, 0.86, 0.44], petal: [0.99, 0.84, 0.10], pol: [0.99, 0.80, 0.10], note: 'pepper under cream' },
  { id: 'macadamia', name: 'Macadamia', land: 'hollow', from: 0.46, to: 0.58, nectar: 1.7, pollen: 0.8, col: [0.86, 0.56, 0.22], petal: [0.94, 0.88, 0.82], pol: [0.92, 0.86, 0.60], note: 'butter and toasted nut', tree: 1 },
  { id: 'grevillea', name: 'Silky oak', land: 'hollow', from: 0.60, to: 0.74, nectar: 2.2, pollen: 0.6, col: [0.92, 0.60, 0.18], petal: [0.98, 0.62, 0.08], pol: [0.98, 0.80, 0.30], note: 'burnt orange, resin', tree: 1 },
  { id: 'bottlebrush', name: 'Bottlebrush', land: 'hollow', from: 0.52, to: 0.70, nectar: 1.4, pollen: 1.2, col: [0.93, 0.66, 0.28], petal: [0.88, 0.12, 0.14], pol: [0.94, 0.86, 0.44], note: 'salt caramel' },
  { id: 'umbrellatree', name: 'Umbrella tree', land: 'hollow', from: 0.84, to: 1.02, nectar: 1.6, pollen: 0.8, col: [0.80, 0.44, 0.18], petal: [0.74, 0.10, 0.20], pol: [0.86, 0.66, 0.34], note: 'plum skin and pepper', tree: 1 },
  { id: 'paperbark', name: 'Paperbark', land: 'hollow', from: 0.98, to: 1.16, nectar: 1.7, pollen: 1.1, col: [0.76, 0.46, 0.20], petal: [0.97, 0.95, 0.82], pol: [0.94, 0.90, 0.70], note: 'boiled sweets, swamp water', tree: 1 },
  { id: 'spottedgum', name: 'Spotted gum', land: 'hollow', from: 0.18, to: 0.38, nectar: 1.5, pollen: 1.7, col: [0.92, 0.66, 0.34], petal: [0.98, 0.97, 0.88], pol: [0.96, 0.90, 0.60], note: 'eucalypt, clean smoke', tree: 1 },
  { id: 'wattle', name: 'Wattle', land: 'hollow', from: 0.36, to: 0.50, nectar: 0.3, pollen: 2.4, col: [0.97, 0.88, 0.52], petal: [0.99, 0.84, 0.16], pol: [0.99, 0.80, 0.12], note: 'dust and sun' },
  { id: 'cadaghi', name: 'Cadaghi', land: 'hollow', from: 0.62, to: 0.78, nectar: 0.8, pollen: 0.9, resin: 0.16, col: [0.84, 0.52, 0.20], petal: [0.94, 0.95, 0.84], pol: [0.90, 0.84, 0.52], note: 'lemon rind and varnish', tree: 1 },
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
