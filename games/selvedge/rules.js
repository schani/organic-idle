// The laws of each loom: what makes a house strong, and how a border between two houses moves.
import { EYE, gene } from './motif.js';
import { floats } from './abroad.js';

export const eye = (world) => EYE[world].contrast;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** On bound silk the last bath wins: each dye runs over the three before it on this wheel, and the white, bound tight, holds against the darkest. */
const RANK = [0, 2, 5, 1, 4, 6, 3, 7];
export const runs = (a, b) => { const d = (RANK[a] - RANK[b] + 8) % 8; return d === 0 || d === 4 ? 0 : d < 4 ? 1 : -1; };

/** How far the yarn that is not in use has to stretch behind a motif, on average. */
export const reach = (m) => (m.floats ??= floats(m.tile));

/** Why a house is strong or weak, term by term. k: { s, off, motif, ink, standout, pact } */
export const why = {
  home(h, k) {
    const m = k.motif(h);
    return {
      charm: 0.06 * (gene(m.g, 'hard') - 4.5) + (k.silk(h) ? 0.12 : 0),
      dye: k.off.has('scarcity') ? 0 : 1.4 * (k.ink(h) - 0.6),
      weaver: k.off.has('boredom') ? 0 : -h.b - 0.9 * (k.s.tired[gene(m.g, 'kind')] - 0.45),
      ground: k.off.has('contrast') ? 0 : 0.5 * (k.standout(h) - 0.25),
      pull: k.off.has('tension') ? 0 : -0.8 * k.s.tension * h.w,
      moths: -0.7 * h.wear,
      allies: k.pact(h) ? 0.32 : 0,
    };
  },
  ikat(h, k) {
    const m = k.motif(h);
    return { charm: 0.03 * (gene(m.g, 'hard') - 4.5) + (k.silk(h) ? 0.12 : 0), dye: 1.1 * (k.ink(h) - 0.6), weaver: -0.45 * h.b - 0.4 * (k.s.tired[gene(m.g, 'kind')] - 0.45), pull: -0.5 * k.s.tension * h.w, allies: k.pact(h) ? 0.2 : 0 };
  },
  round(h, k) {
    const m = k.motif(h);
    return { charm: 0.05 * (gene(m.g, 'hard') - 4.5) + (k.silk(h) ? 0.12 : 0), weaver: -0.9 * h.b - 0.7 * (k.s.tired[gene(m.g, 'kind')] - 0.45), floats: -0.22 * (reach(m) - 2.4) * (0.4 + k.s.tension), pull: -0.5 * k.s.tension * h.w, moths: -0.7 * h.wear, allies: k.pact(h) ? 0.25 : 0 };
  },
};
export const strength = (world, h, k) => { let v = 0; for (const x of Object.values(why[world](h, k))) v += x; return v; };

/** Knots a row that a border runs, on the looms where it slides and does not step. */
export const lean = {
  ikat: (d, a, b) => clamp(0.55 * runs(a, b) + 0.9 * d, -1.3, 1.3),
  round: (d, a, b, s) => clamp(s.twist + 0.8 * d, -1.7, 1.7),
};
