// Place names, goods and the things people leave behind.
const TONGUES = {
  home: {
    head: ['Tam', 'Zer', 'Gou', 'Adra', 'Ifer', 'Oual', 'Tiz', 'Nefa', 'Dje', 'Sil', 'Kerz', 'Ima', 'Tou', 'Aza', 'Ghed', 'Merz', 'Oun', 'Reg', 'Sefa', 'Tin', 'Aba', 'Issa', 'Beni', 'Tafi', 'Hamra', 'Oudja', 'Taghi', 'Ksou', 'Zagh', 'Arou'],
    tail: ['rit', 'zouar', 'ma', 'lalt', 'net', 'ssa', 'fru', 'ghit', 'ouan', 'del', 'rar', 'mes', 'kout', 'lil', 'dan', 'guez', 'mert', 'nou', 'ris', 'saf', 'tene', 'zit', 'bes', 'rhir', 'lan', 'mane'],
    fore: ['', '', '', '', 'Ain ', 'Hassi ', 'Bir ', 'Ksar ', 'In '],
  },
  reg: {
    head: ['Khor', 'Mird', 'Zab', 'Sarn', 'Belt', 'Rud', 'Ghor', 'Nim', 'Tesk', 'Var', 'Hirm', 'Jand', 'Zar', 'Farn', 'Khash', 'Laz', 'Pur', 'Shad'],
    tail: ['zan', 'ak', 'uk', 'and', 'ruz', 'esh', 'abad', 'ek', 'an', 'ist', 'ar', 'gan', 'um', 'ir'],
    fore: ['', '', '', 'Dar ', 'Kal ', 'Robat '],
  },
  seif: {
    head: ['Sha', 'Rima', 'Qar', 'Wab', 'Yab', 'Hawa', 'Thum', 'Nij', 'Sul', 'Dhu', 'Mah', 'Laya', 'Zuf', 'Har', 'Ubay', 'Jib', 'Rum'],
    tail: ['ra', 'oun', 'iyah', 'ayl', 'at', 'lan', 'ud', 'mah', 'rin', 'sha', 'af', 'it', 'wan'],
    fore: ['', '', '', 'Umm ', 'Beit ', 'Qasr ', 'Wadi '],
  },
  stars: {
    head: ['Nara', 'Khal', 'Oro', 'Saik', 'Alta', 'Buu', 'Tem', 'Dul', 'Erde', 'Mon', 'Uke', 'Sho', 'Bada', 'Ong', 'Tsa', 'Ulan'],
    tail: ['nuur', 'khan', 'gol', 'tai', 'ral', 'dun', 'gai', 'sum', 'jin', 'tal', 'ne', 'bur', 'lok'],
    fore: ['', '', '', '', 'Kum ', 'Old ', 'Upper '],
  },
};

export function placeName(rng, taken, world = 'home') {
  const w = TONGUES[world];
  for (let k = 0; ; k++) {
    const n = rng.pick(w.fore) + rng.pick(w.head) + rng.pick(w.tail);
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
const QUARTERS = {
  home: ['Gharbi', 'Shamal', 'Etesian', 'Harmattan', 'Sharqi', 'Sirocco', 'Khamsin', 'Simoom'],
  reg: ['Levar', 'Nashi', 'Tufan', 'Kaus', 'Belat', 'Suhaili', 'Barih', 'Garmbil'],
  seif: ['Saba', 'Dabur', 'Janub', 'Haffar', 'Nakba', 'Azyab', 'Haboob', 'Samum'],
  stars: ['Buran', 'Karaburan', 'Purga', 'Ibe', 'Sukhovey', 'Afghanets', 'Kosava', 'Shurgan'],
};
export const windName = (angle, world = 'home') => QUARTERS[world][((Math.round((angle / (2 * Math.PI)) * 8) % 8) + 8) % 8];
