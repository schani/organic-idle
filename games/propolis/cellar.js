// Honey into jars, jars onto the shelf, and what they trade for.
import { describe } from './flora.js';
import { YEAR } from './state.js';

export const JAR = 12; // cells of honey

export const TOOLS = [
  { id: 'smoke', label: 'Smoker', cost: 2 },
  { id: 'sow:clover', label: 'Clover seed', cost: 3 },
  { id: 'paint', label: 'Marking paint', cost: 5 },
  { id: 'sow:borage', label: 'Borage seed', cost: 8 },
  { id: 'sheet', label: 'Wax foundation', cost: 11 },
  { id: 'sow:buckwheat', label: 'Buckwheat seed', cost: 14 },
  { id: 'lift', label: 'Comb fork', cost: 19 },
  { id: 'block', label: 'Entrance block', cost: 24 },
  { id: 'sow:lime', label: 'Lime sapling', cost: 30 },
  { id: 'trap', label: 'Drone foundation', cost: 38 },
  { id: 'wrap', label: 'Straw wrap', cost: 46 },
  { id: 'sow:heather', label: 'Heather plugs', cost: 56 },
  { id: 'queen', label: 'Queen cage', cost: 70 },
  { id: 'sow:lavender', label: 'Lavender slips', cost: 90 },
  { id: 'sow:willow', label: 'Willow cutting', cost: 120 },
  { id: 'sow:sunflower', label: 'Sunflower seed', cost: 160 },
  { id: 'sow:ivy', label: 'Ivy slip', cost: 210 },
];

export function makeCellar({ s, say, reign }) {
  function seal(mix) {
    const d = describe(mix), fresh = !s.labels.includes(d.key), p = s.t / YEAR;
    if (fresh) s.labels.push(d.key);
    s.jarCount++; s.purse += fresh ? 2 : 1;
    const j = { n: s.jarCount, name: d.name, note: d.note, col: d.col.map((e) => +e.toFixed(3)), parts: d.parts, year: Math.floor(p), season: +(p % 1).toFixed(3), queen: reign()?.name ?? '', fresh };
    s.jars.push(j); if (s.jars.length > 60) s.jars.splice(s.jars.findIndex((e) => !e.fresh) >= 0 ? s.jars.findIndex((e) => !e.fresh) : 0, 1);
    say('jar', { jar: j });
  }
  return {
    /** whole jars out of what the knife has gathered */
    bottle() {
      let total = s.pot.reduce((a, b) => a + b, 0);
      while (total >= JAR) { const k = JAR / total, mix = s.pot.map((e) => e * k); s.pot = s.pot.map((e) => e * (1 - k)); total -= JAR; seal(mix); }
    },
    jarOf: (n) => (Number.isInteger(n) && n >= 0 && n < s.jars.length ? s.jars[n] : s.jars[s.jars.length - 1]),
  };
}
