// Names grown from an id, so the sim only has to remember a number.
const A = 'Broken Hollow Ninth Drowned Gilded Quiet Second Sleeping Torn Salted Patient Lost Crooked Winter Copper Paper Blind Burning Northern Borrowed Silver Widowed Wandering Unlit Folded Amber Scattered Distant Humming Last'.split(' ');
const B = 'Lantern Sail Lace Orchard Bell Comb Anchor Thistle Moth Ladder Harp Oar Spindle Crown Kite Loom Gate Heron Mirror Rose Wreath Candle Fern Hourglass Shell Plough Feather Compass Tide Veil'.split(' ');
const S = ['o', 'ta', 'ri', 'es', 'lu', 'men', 'ka', 'ith', 'or', 'na', 've', 'sul', 'ei', 'mar', 'du', 'ash', 'un', 'pel', 'ia', 'ro'];
const mix = (n, k) => { let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
export const ruin = (id) => `the ${A[mix(id, 1) % A.length]} ${B[mix(id, 2) % B.length]}`;
export const place = (id) => { let w = ''; for (let k = 0; k < 2 + (mix(id, 5) % 2); k++) w += S[mix(id, 10 + k) % S.length]; return w[0].toUpperCase() + w.slice(1); };
