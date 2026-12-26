// Invented place names.
const WHO = ['Widow', 'Marrow', 'Pell', 'Tansy', 'Orrin', 'Harrow', 'Quill', 'Dunmore', 'Abel', 'Sorrel', 'Hobb', 'Lark', 'Ransom', 'Clement', 'Tamsin', 'Fenn', 'Judith', 'Barrow', 'Merrit', 'Osk', 'Cobb', 'Lettie', 'Thorne', 'Ambrose', 'Wick', 'Ezra', 'Nell', 'Garland', 'Pruett', 'Sable', 'Maddox', 'Ivy', 'Calloway', 'Bram', 'Hester', 'Loomis', 'Verity', 'Pike', 'Dorcas', 'Yarrow'];
const WHAT = ['Hen', 'Lantern', 'Mule', 'Kettle', 'Sabbath', 'Candle', 'Thunder', 'Button', 'Fiddle', 'Bell', 'Pepper', 'Needle', 'Cradle', 'Whistle', 'Copper', 'Ladder', 'Teacup', 'Anvil', 'Feather', 'Saddle', 'Molasses', 'Ribbon', 'Almanac', 'Lamp', 'Hatchet', 'Spoon', 'Drum', 'Mitten', 'Plum', 'Raven', 'Otter', 'Heron', 'Pigeon', 'Turtle', 'Catfish', 'Fox', 'Cricket', 'Goose'];
const HOW = ['Lost', 'Old', 'Little', 'Long', 'Blind', 'Crooked', 'Sunken', 'Quiet', 'Hungry', 'Seven', 'Broken', 'Silver', 'Half', 'Sweet', 'Black', 'Drowsy', 'Hollow', 'Lame', 'Second', 'Idle'];
const TOWN = ['Landing', 'Point', 'Ferry', 'Bluff', 'Mills', 'Cross', 'Green', 'Rest', 'Wharf', 'Hope', 'Store', 'Chapel'];
const LAKE = ['Lake', 'Lake', 'Lake', 'Slough', 'Bayou', 'Water', 'Mere', 'Old River'];
const RIVER = ['Tansy', 'Marrow', 'Ambrose', 'Sorrel', 'Yarrow', 'Verity', 'Loomis', 'Harrow', 'Osk', 'Candlewater', 'Merrit', 'Dorcas', 'Wick', 'Lantern', 'Pell', 'Sabbath'];
const BOAT = ['Prudence', 'Belle Tansy', 'Early Riser', 'Second Thought', 'Lady Verity', 'Plain Dealing', 'Slow Molasses', 'Morning Star', 'Sweet Patience', 'Corn Moon', 'Good Intent', 'Ezra Pike', 'Hester Fenn', 'Blue Heron', 'Glad Return', 'Tall Order'];
const s = (n) => (/s$/.test(n) ? `${n}’` : `${n}’s`);

export const riverName = (r) => r.pick(RIVER);
export const boatName = (r) => r.pick(BOAT);
const STILL = { forks: ['Pool', 'Pool', 'Tarn', 'Water', 'Kettle', 'Mere'], mouths: ['Bayou', 'Lagoon', 'Lake', 'Slough', 'Water', 'Sink'] };
export const branchName = (r) => { const k = r.next(), end = r.pick(['Branch', 'Fork', 'Run', 'Beck', 'Thread', 'Burn']); return k < 0.4 ? `${s(r.pick(WHO))} ${end}` : k < 0.75 ? `${r.pick(HOW)} ${end}` : `${r.pick(WHAT)} ${end}`; };
export const passName = (r) => { const k = r.next(); return k < 0.35 ? `Pass ${r.pick(WHO)}` : k < 0.65 ? `${r.pick(WHAT)} Pass` : k < 0.85 ? `${r.pick(HOW)} Pass` : `${r.pick(['South', 'North', 'East', 'Southeast', 'Northeast'])} Pass`; };
export const lakeName = (r, kind) => {
  const k = r.next(), end = r.pick(STILL[kind] ?? LAKE);
  if (k < 0.3) return `${r.pick(HOW)} ${r.pick(WHAT)} ${end}`;
  if (k < 0.55) return `${s(r.pick(WHO))} ${end}`;
  if (k < 0.75) return `${r.pick(WHAT)} ${end}`;
  if (k < 0.88) return `Lake ${r.pick(WHO)}`;
  return `Old ${r.pick(WHO)} ${end === 'Old River' ? 'River' : end}`;
};
export const townName = (r) => {
  const k = r.next();
  if (k < 0.34) return `${s(r.pick(WHO))} ${r.pick(TOWN)}`;
  if (k < 0.58) return `${r.pick(WHAT)} ${r.pick(TOWN)}`;
  if (k < 0.74) return `${r.pick(WHO)}${r.pick(['ton', 'ville', 'burg', 'field', 'ford', 'by'])}`;
  if (k < 0.86) return `St. ${r.pick(WHO)}`;
  return `${r.pick(HOW)} ${r.pick(WHAT)}`;
};
