// Queens: their names, their reigns, and what a daughter gets from whom.
import { clamp } from './state.js';

const QN = 'Alder Bryony Calluna Damson Elder Fennel Gentian Hazel Iris Juniper Kestrel Linnet Mallow Nettle Orris Peony Quince Rowan Sorrel Tansy Umber Vetch Wren Yarrow Zinnia Amber Bracken Clary Dulcie Eider Flax Gorse Honesty Ivory Jessamy Larch Myrtle Nigella Olive Pippin Rue Sable Teasel Verity Woad'.split(' ');

export function makeKin({ s, rng }) {
  const reign = () => s.queens.find((q) => q.n === s.rn) ?? s.queens[s.queens.length - 1];
  function crown(genes, mother, from) {
    s.genes = genes; s.vigor = 1; s.qegg = 0; s.qfood = 0.5; s.qcount++; s.rn = s.qcount;
    const name = QN[(s.qcount * 7 + s.seed) % QN.length] + (s.qcount > QN.length ? ' ' + 'I'.repeat(1 + ((s.qcount / QN.length) | 0) % 3) : '');
    s.queens.push({ n: s.qcount, name, mother, from, born: s.t, end: 0, fate: '', hue: Math.round(genes.hue), hyg: +genes.hyg.toFixed(2), swarm: +genes.swarm.toFixed(2), bold: +genes.bold.toFixed(2), swarms: 0, land: s.world });
    if (s.queens.length > 40) s.queens.splice(s.queens.findIndex((q) => q.end), 1);
  }
  function daughter(g) {
    // half from the mother, half from drones of the neighbourhood
    const kin = s.wild.filter((q) => (q.land ?? 'home') === s.world), w = kin.length ? rng.pick(kin).g : { fec: 1, swarm: 1, hyg: 1, thrift: 1, bold: 1, hue: rng.range(40, 215) };
    const o = {};
    for (const k of Object.keys(g)) {
      if (k === 'hue') o.hue = clamp(0.6 * g.hue + 0.4 * w.hue + 22 * rng.gauss(), 0, 255);
      else o[k] = 1 + 0.5 * (g[k] - 1) + 0.2 * (w[k] - 1) + 0.11 * rng.gauss();
    }
    return o;
  }
  return { reign, crown, daughter };
}
