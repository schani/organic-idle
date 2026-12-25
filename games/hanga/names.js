// Words: what the printmaker calls things. Forms are named for the real tree each one recalls.
import { FORMS, formOf } from './sim.js';

const FIRST = [['赤', 'aka', 'red'], ['黒', 'kuro', 'black'], ['白', 'shira', 'white'], ['青', 'ao', 'green'], ['雪', 'yuki', 'snow'], ['霧', 'kiri', 'mist'], ['夕', 'yū', 'evening'], ['朝', 'asa', 'morning'], ['月', 'tsuki', 'moon'], ['星', 'hoshi', 'star'], ['風', 'kaze', 'wind'], ['雨', 'ame', 'rain'], ['霜', 'shimo', 'frost'], ['山', 'yama', 'mountain'], ['沢', 'sawa', 'marsh'], ['浜', 'hama', 'shore'], ['谷', 'tani', 'valley'], ['岩', 'iwa', 'rock'], ['姫', 'hime', 'little'], ['鬼', 'oni', 'ogre'], ['深山', 'miyama', 'deep-mountain'], ['大', 'ō', 'great'], ['糸', 'ito', 'thread'], ['八重', 'yae', 'eightfold']];
export function nameOf(form, mod) {
  const [k, r, e] = FIRST[mod % FIRST.length], f = FORMS[form], s = r + f.kana;
  return { kanji: k + f.kanji, reading: s[0].toUpperCase() + s.slice(1), en: `${e} ${f.en}` };
}
export const kindName = (kind, g) => (kind ? nameOf(kind.form, kind.mod) : nameOf(formOf(g), 0));

export const TOOLS = {
  look: { ji: '見', name: 'Look', does: 'Tap anything to ask about it. Drag to walk along the shore.' },
  sow: { ji: '種', name: 'Sow', does: 'Drag from a tree to bare, bright ground. Its seed falls there.' },
  rope: { ji: '縄', name: 'Rope', does: 'Tie a sacred rope. The tree is tended, spared the axe, and heals faster. Three at most.' },
  print: { ji: '摺', name: 'Print', does: 'Pull a print of any tree, whenever you like the look of it.' },
  lantern: { ji: '灯', name: 'Lantern', does: 'Set a stone lantern. Deer keep away from the light.' },
  axe: { ji: '斧', name: 'Axe', does: 'Fell a tree. Its soot makes ink, its place lets in light, its richness leaves the soil.' },
  graft: { ji: '接', name: 'Graft', does: 'Drag from one tree to another. A cross of the two is planted between them.' },
  burn: { ji: '焼', name: 'Burn', does: 'Light the litter. Low fire feeds the soil; thick bark survives it.' },
  shrine: { ji: '祠', name: 'Shrine', does: 'Raise a small shrine. Deer gather, graze it bare, and leave the ground rich.' },
  crane: { ji: '鶴', name: 'Cranes', does: 'Call cranes. They nest in the flattest high crown and pick blight off the trees around it.' },
  wolf: { ji: '狼', name: 'Wolves', does: 'Call a pair of wolves down from the hills.' },
  rain: { ji: '雨', name: 'Rain', does: 'Pray for rain. It ends drought and fire, and blight likes it.' },
};

const M = {
  snow: ['初雪', 'Hatsuyuki', 'First snow'], survivor: ['生き残り', 'Ikinokori', 'The survivor'], newform: ['新種', 'Shinshu', 'A new kind prevails'], giant: ['大木', 'Taiboku', 'The tallest yet'],
  elder: ['古木', 'Koboku', 'The oldest yet'], blossom: ['満開', 'Mankai', 'Full bloom'], redleaf: ['紅葉', 'Kōyō', 'Autumn leaves'], fallen: ['倒木', 'Tōboku', 'Before the fall'], resprout: ['ひこばえ', 'Hikobae', 'Shoots from a burnt stump'],
  wolves: ['狼', 'Ōkami', 'Wolves pass'], last: ['最後の一本', 'Saigo no ippon', 'The last of its kind'], rain: ['雨', 'Ame', 'Rain'], gale: ['嵐', 'Arashi', 'Storm'], deer: ['鹿', 'Shika', 'Deer in the shade'],
  moon: ['月夜', 'Tsukiyo', 'Moonlit night'], sacred: ['御神木', 'Goshinboku', 'The sacred tree'], graft: ['接木', 'Tsugiki', 'The grafted tree'], crane: ['鶴の巣', 'Tsuru no su', 'The crane’s nest'], lantern: ['灯籠', 'Tōrō', 'By lantern light'], yours: ['写生', 'Shasei', 'Drawn from life'],
};
export function caption(rec, hourIsDusk) {
  if (rec.k === 'rain' && hourIsDusk) return { ji: '夕立', reading: 'Yūdachi', en: 'Evening shower' };
  if (rec.k === 'crane' && rec.form === 'matsu') return { ji: '松に鶴', reading: 'Matsu ni tsuru', en: 'Crane and pine' };
  const [ji, reading, en] = M[rec.k] ?? M.yours; return { ji, reading, en };
}
export const MOMENTS = M;

const D = '〇一二三四五六七八九';
export function kanjiNumber(n) {
  if (n < 10) return D[n]; if (n >= 1000) return [...String(n)].map((c) => D[+c]).join('');
  const h = Math.floor(n / 100), t = Math.floor(n / 10) % 10, u = n % 10;
  return (h ? (h > 1 ? D[h] : '') + '百' : '') + (t ? (t > 1 ? D[t] : '') + '十' : '') + (u ? D[u] : '');
}
