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
export const lakeName = (r) => {
  const k = r.next(), end = r.pick(LAKE);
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
