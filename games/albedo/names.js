// Latin for things nobody has seen before.
const G1 = ['Vesper', 'Lumin', 'Caeli', 'Auror', 'Solan', 'Noct', 'Halcy', 'Mirab', 'Isid', 'Oren', 'Thal', 'Eryth', 'Melan', 'Callis', 'Amar', 'Zephyr', 'Ombr', 'Peris', 'Selen', 'Hesper', 'Cyan', 'Rhod', 'Aethr', 'Philo', 'Myrr', 'Ner', 'Lyr', 'Tith', 'Asph', 'Corym', 'Dian', 'Eupho', 'Galan', 'Ianth', 'Leuc', 'Ophel', 'Pavon', 'Sarcan', 'Undul', 'Xanth'];
const G2 = ['ia', 'aria', 'ella', 'antha', 'ops', 'anthus', 'odes', 'issa', 'ine', 'ium', 'ula', 'aea', 'othe', 'eris'];
const E = {
  pale: ['pallida', 'nivalis', 'candida', 'lactea', 'cerussata', 'margaritae', 'eburnea', 'alba', 'exalbida', 'virginea'],
  dark: ['atra', 'nocturna', 'fuliginosa', 'tenebrosa', 'carbonaria', 'obscura', 'morio', 'umbrosa', 'funebris', 'pulla'],
  cold: ['borealis', 'glacialis', 'algida', 'brumalis', 'hiemalis', 'frigida', 'gelida', 'polaris'],
  warm: ['aestiva', 'torrida', 'solaris', 'ardens', 'meridiana', 'tropica', 'fervida', 'calida'],
  form: ['gracilis', 'patens', 'cristata', 'plena', 'radiata', 'crispa', 'ornata', 'nutans', 'tremula', 'elegans', 'stellata', 'mutabilis', 'errans', 'peregrina', 'mirabilis', 'insularis', 'riparia', 'saxatilis', 'dubia', 'fallax', 'vagans', 'solitaria', 'tarda', 'praecox'],
};
// one for each step of the hue gene
const HUE = ['caerul', 'violac', 'purpur', 'amaranth', 'ros', 'corall', 'mini', 'auranti', 'ochr', 'citr'], ENDS = ['ea', 'ea', 'ea', 'ina', 'ea', 'ina', 'ata', 'aca', 'acea', 'ina'];
export const GENERA = G1.length * G2.length;
export const genusName = (g) => { const a = G1[g % G1.length], b = G2[Math.floor(g / G1.length) % G2.length]; return a.replace(/[aeiou]+$/, '') + b; };
export function epithet(l) {
  const u = l.uid * 2654435761 >>> 0, k = (u >>> 3) % 10, i = u >>> 8;
  if (k > 6) { const h = Math.floor(((l.hue % 1) + 1) % 1 * 10), v = i % 3; return v === 1 ? `${HUE[h]}iflora` : (v ? (l.a < 0.32 ? 'atro' : l.a > 0.6 ? 'albo' : 'sub') : '') + HUE[h] + ENDS[h]; }
  const set = k < 4 ? (l.a > 0.55 ? E.pale : l.a < 0.32 ? E.dark : E.form) : k < 6 ? (l.w < 13 ? E.cold : l.w > 23 ? E.warm : E.form) : E.form;
  return set[i % set.length];
}
export const latin = (l) => `${genusName(l.g)} ${l.x ? '× ' : ''}${epithet(l)}`;

const P1 = ['Orr', 'Tam', 'Vell', 'Isk', 'Mar', 'Oss', 'Lun', 'Bral', 'Fen', 'Cael', 'Hest', 'Yll', 'Sorr', 'Dun', 'Eider', 'Nim', 'Quill', 'Rav', 'Thess', 'Wen'];
const P2 = ['ey', 'ow', 'ane', 'ira', 'oth', 'mere', 'en', 'ova', 'una', 'is', 'ael', 'or'];
export const placeName = (h) => P1[h % P1.length] + P2[Math.floor(h / P1.length) % P2.length];
