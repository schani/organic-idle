// What the tickets say: the piece on the loom, the caravan's order, and why a house wins or loses.
import { KIND_NAMES } from './motif.js';
import { LONGEST } from './cloth.js';

export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const fmt = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 1e5 ? 0 : 1)}k` : String(Math.floor(n)));
const some = (n, one, many = `${one}s`) => `${['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? n} ${n === 1 ? one : many}`;

/** A strip of knots, filled up to v. */
export const tally = (label, v, text, bad) => `<div class="tally${bad ? ' bad' : ''}"><span>${label}</span><q>${Array.from({ length: 12 }, (_, i) => `<i class="${i < Math.round(v * 12) ? 'f' : ''}"></i>`).join('')}</q><em>${text}</em></div>`;
/** Knots either side of a middle thread: right for, left against. */
function balance(v, text) {
  const n = Math.min(7, Math.max(1, Math.round(Math.abs(v) * 14)));
  return `<div class="balance"><q>${Array.from({ length: 14 }, (_, i) => `<i class="${v < 0 ? (i < 7 && i >= 7 - n ? 'a' : '') : i >= 7 && i < 7 + n ? 'f' : ''}"></i>`).join('')}</q><em>${text}</em></div>`;
}

const WHY = {
  charm: ['a bold figure', 'a timid figure'], dye: ['its vats are deep', 'its vats run pale'], weaver: ['the weaver loves it', 'the weaver is tired of it'], ground: ['unlike its neighbours', 'lost among its like'],
  pull: ['', 'spread wide, it strains the warp'], moths: ['', 'moth-eaten'], allies: ['an ally stands by it', ''], floats: ['easy to knit', 'long floats pinch it'],
};
export function reasons(terms) {
  const list = Object.entries(terms).filter(([, v]) => Math.abs(v) > 0.035).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5), sum = Object.values(terms).reduce((a, b) => a + b, 0);
  return `<div class="scales"><small>against</small><small>for</small></div>${list.map(([k, v]) => balance(v, WHY[k][v < 0 ? 1 : 0])).join('')}<p class="fine">${sum > 0.15 ? 'It is gaining ground.' : sum > -0.15 ? 'It is holding.' : 'It is losing ground.'}</p>`;
}

/** What makes the piece on the loom worth more or less, strongest first. */
export function factors(a) {
  const p = a.parts, list = [
    [p.medallions, [a.medallions && some(a.medallions, 'medallion'), a.crowns && (a.crowns > 1 ? 'crowned twice' : 'one of them crowned')].filter(Boolean).join(', ')],
    [p.border, `border ${a.longest} rows old`], [p.company, a.houses > 8 ? `${a.houses} houses, a muddle` : p.company < 0.9 ? `only ${some(a.houses, 'house')}` : `${some(a.houses, 'house')}, a good fit`],
    [p.colour, p.colour > 1.25 ? 'many colours' : p.colour < 1.05 ? 'few colours' : ''], [p.whole, some(a.holes, 'moth hole')], [p.news, p.news > 1 ? 'new to the bazaar' : 'seen before'], [p.silk, 'worked in silk'],
  ];
  return list.filter(([v, t]) => t && Math.abs(Math.log(v)) > 0.08).map(([v, t]) => ({ v: Math.log2(v), t })).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
}
export const marks = (f) => `<li class="${f.v < 0 ? 'less' : 'more'}"><q>${'<i></i>'.repeat(Math.min(4, Math.max(1, Math.round(Math.abs(f.v) * 3))))}</q>${f.t}</li>`;

/** Follows the worth of the piece on the loom, and says when to cut. */
export function adviser() {
  let cloth = null, log = [];
  return (sim, a) => {
    if (sim.cloth !== cloth) { cloth = sim.cloth; log = []; }
    if (!log.length || cloth.rows - log.at(-1)[0] >= 10) log.push([cloth.rows, a.value]);
    const s = sim.state, best = Math.max(...log.map((x) => x[1])), was = log.find((x) => cloth.rows - x[0] <= 60) ?? log[0], pace = Math.round(((a.value - was[1]) * 60) / Math.max(20, cloth.rows - was[0])), left = LONGEST - cloth.rows;
    if (cloth.endAt) { const n = Math.max(0, cloth.endAt + 10 - cloth.rows); return s.byHand ? [`binding off, ${n}`, ''] : [`Cut now, or it is sold on at half price. ${n}`, 'now']; }
    if (!sim.cuttable) return ['Too short to cut yet.', ''];
    if (s.caravan && !s.caravan.met && sim.meets(a, s.caravan).every(Boolean)) return [`Just what the caravan wants. Cut it: ${s.caravan.pays} times the price.`, 'now'];
    if (a.value < best * 0.96) return ['Past its best. Cut it.', 'now'];
    if (left < 70) return [`The beam is full in ${left} rows. Cut it.`, 'now'];
    return [pace > 0 ? `Gains ${pace} a minute.` : 'Stands still.', ''];
  };
}

const WISH = {
  rows: (v) => `${v} rows or longer`, hue: (v, dyes) => `mostly ${dyes[v].name.toLowerCase()}`, medallions: (v) => `${some(v, 'closed medallion')}${v > 1 ? '' : ' at least'}`, whole: () => 'not one moth hole',
  few: (v) => `${some(v, 'house')} at most`, kind: (v) => `ruled by ${KIND_NAMES[v].toLowerCase()}s`.replace(/ss$/, 's').replace('leafs', 'leaves'), border: (v) => `a border ${v} rows old`,
};
export function orderCard(sim, a, short) {
  const c = sim.state.caravan, ok = sim.meets(a, c), left = Math.max(0, c.until - sim.state.row);
  if (short) return `<b>Wanted</b><em>${c.met ? 'delivered' : `${ok.filter(Boolean).length} of ${ok.length} met`}</em>`;
  return `<i class="eye"></i><b>Wanted</b><ul>${c.wants.map(([k, v], i) => `<li class="${ok[i] ? 'met' : ''}"><q></q>${WISH[k](v, sim.dyes)}</li>`).join('')}</ul><em>${c.met ? 'delivered' : `pays ${c.pays} times over, leaves in ${left} rows`}</em>`;
}
