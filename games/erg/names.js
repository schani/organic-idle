// Place names, goods and the things people leave behind.
const HEAD = ['Tam', 'Zer', 'Gou', 'Adra', 'Ifer', 'Oual', 'Tiz', 'Nefa', 'Dje', 'Sil', 'Kerz', 'Ima', 'Tou', 'Aza', 'Ghed', 'Merz', 'Oun', 'Reg', 'Sefa', 'Tin', 'Aba', 'Issa', 'Beni', 'Tafi', 'Hamra', 'Oudja', 'Taghi', 'Ksou', 'Zagh', 'Arou'];
const TAIL = ['rit', 'zouar', 'ma', 'lalt', 'net', 'ssa', 'fru', 'ghit', 'ouan', 'del', 'rar', 'mes', 'kout', 'lil', 'dan', 'guez', 'mert', 'nou', 'ris', 'saf', 'tene', 'zit', 'bes', 'rhir', 'lan', 'mane'];
const FORE = ['', '', '', '', 'Ain ', 'Hassi ', 'Bir ', 'Ksar ', 'In '];

export function placeName(rng, taken) {
  for (let k = 0; ; k++) {
    const n = rng.pick(FORE) + rng.pick(HEAD) + rng.pick(TAIL);
    if (k > 20 || !taken.has(n)) return n;
  }
}

export const GOODS = ['salt', 'dates', 'cloth', 'copper'];
export const CRAFT = ['salt pans', 'palm gardens', 'indigo dyers', 'coppersmiths'];

const THINGS = [
  ['slab of salt', 'salt seal', 'salt-cutter’s adze', 'tally of salt loads', 'salt lamp'],
  ['jar of date stones', 'basket of dates, turned to sugar', 'press for date syrup', 'climbing rope', 'child’s palm-leaf camel'],
  ['bale of indigo', 'wedding veil', 'loom comb', 'saddle blanket', 'prayer rug, worn at the knees'],
  ['copper lamp', 'cooking pot', 'camel bell', 'coin die', 'water jug', 'small mirror'],
];
const KEEPSAKES = ['house key', 'well rope, grooved by hands', 'letter never sent', 'merchant’s ledger', 'gaming board scratched on a tile', 'door with a painted star', 'astrolabe', 'string of glass beads', 'clay flute'];

export const thing = (rng, good) => rng.pick(THINGS[good]);
export const keepsake = (rng) => rng.pick(KEEPSAKES);

// by the way they blow: east, south-east, south …
const QUARTERS = ['Gharbi', 'Shamal', 'Etesian', 'Harmattan', 'Sharqi', 'Sirocco', 'Khamsin', 'Simoom'];
export const windName = (angle) => QUARTERS[((Math.round((angle / (2 * Math.PI)) * 8) % 8) + 8) % 8];
