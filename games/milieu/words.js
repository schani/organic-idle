// Everything the game says. Strain names come from a strain's id and shape, so they never need saving.
import { CAUSES, PACE } from './sim.js';

const GENUS = [
  ['Vexillina', 'Turmella', 'Cursoria', 'Agminella', 'Flagrosa', 'Natatrix'],
  ['Loricula', 'Cerinthella', 'Tegminia', 'Pallidina', 'Arcanthe', 'Cuticella'],
  ['Latronia', 'Subdolina', 'Insidiella', 'Raptina', 'Furtiva', 'Clavigera'],
];
const EPITHET = 'errans tacita rubra pertinax vaga densa umbrosa ferox lenta maculata obliqua serena crispa gracilis hiemalis austera minuta velox tenax pallens fusca sinuosa nocturna acuta levis turbida callida profuga hirta plicata sordida discors mitis perfida rara socialis tortuosa vespera inermis dentata gregaria bifida modesta latens spinosa placida mutabilis avara fallax lunata prisca subtilis varia zonata clandestina exigua flexilis gemina hamata incerta lacera mordax nitida opaca parca querula rigida scabra tarda undosa vafra solitaria torva peregrina ambigua brevis cauta dubia'.split(' ');

export const COMMON = ['swarmer', 'waxcoat', 'hijacker'];
export const HABIT = [
  'Swims in packs toward food and other swarmers.',
  'Thick wax hides it. Slow, patient, hard to digest.',
  'Must break into a cell, and leaves by bursting it.',
];

export function genusIndex(world, x, y) { // relatives climb the same hill
  let b = 0, bd = 9;
  world.hills.forEach((h, i) => { const d = (h[0] - x) ** 2 + (h[1] - y) ** 2; if (d < bd) { bd = d; b = i; } });
  return b % 6;
}
export const genusOf = (world, kind, x, y) => GENUS[kind][genusIndex(world, x, y)];
export const nameOf = (world, s) => (s ? `${genusOf(world, s.kind, s.x, s.y)} ${EPITHET[(s.id * 37 + 11) % EPITHET.length]}` : 'unknown');
export const shortOf = (world, s) => (s ? `${genusOf(world, s.kind, s.x, s.y)[0]}. ${EPITHET[(s.id * 37 + 11) % EPITHET.length]}` : '?');

export const span = (s) => (s < 90 ? `${Math.round(s)}\u00a0s` : s < 5400 ? `${Math.round(s / 60)}\u00a0min` : s < 129600 ? `${(s / 3600).toFixed(s < 36000 ? 1 : 0)}\u00a0h` : `${(s / 86400).toFixed(1)}\u00a0days`);
export const clock = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return `${d ? `day ${d + 1}, ` : ''}${h}:${String(m).padStart(2, '0')}`; };
export const roman = (n) => { let o = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { o += r; n -= v; } return o; };

export const ENDING = {
  antibody: 'Antibodies found its shape and marked it for eating.',
  engulfed: 'Macrophages ate the last of it.',
  swarmed: 'Neutrophils overran it.',
  starved: 'It ran out of food.',
  crowded: 'Friendly microbes left it no room.',
  heat: 'Fever finished it.',
  phage: 'Phages burst it from within.',
  killer: 'Killer cells shut down every cell it had taken.',
  spent: 'The last of it found no way in, and fell apart.',
};
export const STAMP = { antibody: 'antibody', engulfed: 'engulfed', swarmed: 'overrun', starved: 'starved', crowded: 'crowded out', heat: 'fever', phage: 'phage', killer: 'killer cells', spent: 'spent' };

export function story(world, g, find) {
  const from = g.parent ? find(g.parent) : null, out = [];
  out.push(g.parent ? `Split from ${from ? nameOf(world, from) : 'a strain no one drew'} at ${clock(g.t0)}.` : `Came in from outside at ${clock(g.t0)}.`);
  out.push(`At its height ${g.peak} were awake${g.cells ? `, and it killed ${g.cells} cell${g.cells > 1 ? 's' : ''}` : ''}.`);
  out.push(`${ENDING[CAUSES[g.by]]} It lasted ${span(g.t1 - g.t0)}.`);
  if (g.show) out.push('You had shown its shape beforehand.');
  if (g.back) out.push(`Its shape has come back ${g.back === 1 ? 'once' : `${g.back} times`} since.`);
  return out;
}

export const TOOL = {
  call: { name: 'Call', does: 'White cells come to where you paint. They also hurt the tissue.', where: 'world' },
  feed: { name: 'Feed', does: 'Fibre only the friendly microbes can eat. Paint inside a crypt.', where: 'world' },
  show: { name: 'Show', does: 'Show B cells a harmless copy of a shape, before the real one comes.', where: 'chart' },
  soothe: { name: 'Soothe', does: 'Quiets the alarm. Healing speeds up; so do invaders.', where: 'world' },
  warm: { name: 'Warm', does: 'Local fever. Invaders feed badly; cells burn oxygen.', where: 'world' },
  sprout: { name: 'Sprout', does: 'Drag from the vessel to where oxygen is short. Unused vessels wither.', where: 'drag' },
  phage: { name: 'Phage', does: 'Viruses that burst swarmers and waxcoats, then die out with them.', where: 'world' },
  follicle: { name: 'Follicle', does: 'A nest where B cells learn faster and remember more. Hungry for oxygen.', where: 'world' },
};
export const RESIDENT = {
  sentry: { name: 'Sentries', does: 'Star-armed cells that carry a taste of each invader home, so learning starts early.' },
  weaver: { name: 'Weave', does: 'Friendly mats learn to spin a film that slows invaders.' },
  killer: { name: 'Killers', does: 'Cells that find a hijacked cell and shut it down before it bursts.' },
};

const WHITE = [
  ['Macrophage', 'Eats invaders and rot, slowly and for hours. Shows what it ate to the B cells.'],
  ['Neutrophil', 'Fast, short-lived, careless. Harms the tissue it defends.'],
  ['B cell', 'Wears one shape. Multiplies when that shape turns up, and pours out antibody.'],
  ['Regulatory cell', 'Quiets the alarm so tissue can heal.'],
  ['Sentry', 'Tastes an invader, then carries its shape back to the blood.'],
  ['Killer cell', 'Looks for hijacked cells and shuts them down.'],
  ['Phage', 'A virus of microbes. Harmless to cells.'],
];
const FRIEND = [
  ['Sage rods', 'Poison the mustard cocci; poisoned by the celery threads.'],
  ['Mustard cocci', 'Poison the celery threads; poisoned by the sage rods.'],
  ['Celery threads', 'Poison the sage rods; poisoned by the mustard cocci.'],
];
const pc = (x) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
const air = (o) => (o < .12 ? 'It is suffocating.' : o < .25 ? 'Oxygen is short here.' : 'Oxygen is good here.');

// → { title, sub, what, now, strain }
export function describe(sim, l) {
  const w = sim.world, st = l.strain ? sim.strain(l.strain) : null;
  switch (l.what) {
    case 'invader': {
      const c = sim.cover(l.sx, l.sy), now = l.asleep ? 'Asleep inside a cell, out of reach. It will wake.' : l.coat > .35 ? `Coated in antibody (${pc(l.coat)}). Easy to eat.` : c > .4 ? 'Antibody for its shape exists. It will be marked soon.' : c > .12 ? 'A few antibodies half fit it.' : 'No antibody fits it.';
      return { title: nameOf(w, st), sub: COMMON[l.kind], what: HABIT[l.kind], now: now + (!l.asleep && l.hunger > .7 ? ' It is starving.' : ''), strain: st, sx: l.sx, sy: l.sy };
    }
    case 'white': {
      const [title, what] = WHITE[l.type], left = `${span(Math.max(0, l.life / PACE))} to live.`;
      const doing = l.type === 2 ? '' : l.type === 4 ? (l.busy ? 'Carrying a shape home. ' : 'Searching. ') : l.busy ? (l.type === 5 ? 'Shutting a cell down. ' : 'Digesting. ') : 'Hunting. ';
      return { title, sub: 'white cell', what, now: `${doing}${l.fed && l.type !== 4 && l.type !== 6 ? `Took ${l.fed} so far. ` : ''}${left}`, sx: l.type === 2 ? l.sx : -1, sy: l.sy, shape: l.type === 2 };
    }
    case 'granuloma': return { title: 'Granuloma', sub: 'walled in', what: 'Macrophages packed around waxcoats they cannot digest.', now: `${l.held} held. Wall ${l.wall > .6 ? 'sound' : l.wall > .3 ? 'thinning' : 'about to give'}.`, strain: st };
    case 'follicle': return { title: 'Follicle', sub: 'B cell nest', what: 'B cells trade shapes here, and learn and remember faster.', now: `${pc(l.grow)} grown. It uses oxygen; alarm shrinks it.` };
    case 'blood': return { title: 'Vessel', sub: 'blood', what: 'Red cells bring oxygen. White cells leave through its wall when the alarm sounds.', now: `Blood ${pc(l.blood)} full. ${l.alarm > .3 ? 'The wall is letting white cells out.' : 'The wall is quiet.'}` };
    case 'friends': {
      if (l.cover < .06) return { title: 'Bare lining', sub: 'crypt', what: 'Open to the outside. Friendly microbes would keep invaders off it.', now: l.food > .25 ? 'There is food here for whoever comes first.' : 'Little food left.' };
      const [title, what] = FRIEND[l.friend];
      return { title, sub: 'friendly microbe', what: `Holds the crypt so invaders cannot. ${what}`, now: `Mat ${pc(l.cover)} thick${l.weave > .2 ? ', under a woven film' : ''}. ${l.alarm > .3 ? 'The alarm is killing it.' : l.food < .08 ? 'Hungry.' : 'Fed.'}` };
    }
    case 'gap': return { title: 'Gap', sub: 'a cell died here', what: 'Neighbours divide to fill it once the rot is cleared.', now: l.rot > .35 ? 'Rot still in the way. Macrophages clear it.' : l.alarm > .4 ? 'Too inflamed to heal.' : l.o2 < .15 ? 'Too little oxygen to divide.' : 'Ready to be filled.' };
    case 'tissue': {
      const taken = l.vir > 0, now = taken && !l.lat ? `Hijacked by ${st ? nameOf(w, st) : 'something'}. Bursts in about ${span((1 - l.vir) / .0125 / PACE * (1 + 1.2 * l.alarm))}.` : l.size < 1 ? 'Newly divided, still growing.' : l.hp < .35 ? `Dying. ${l.alarm > .3 ? 'The alarm is burning it.' : air(l.o2)}` : l.hp < .7 ? `Hurt. ${l.alarm > .3 ? 'The alarm is burning it.' : air(l.o2)}` : `Healthy. ${air(l.o2)}`;
      return { title: 'Tissue cell', sub: `${span(Math.max(0, l.age))} old`, what: 'Lives on oxygen, seals the drop, and calls for help when hurt.', now, strain: taken && !l.lat ? st : null };
    }
    default: return { title: 'Matrix', sub: 'between cells', what: 'Collagen and sugar. Everything crawls through it.', now: l.alarm > .3 ? 'Inflamed: loud with signals.' : air(l.o2) };
  }
}

// Notes pinned to the picture. null = not worth saying.
export function note(sim, e) {
  const st = e.strain ? sim.strain(e.strain) : null, n = st && nameOf(sim.world, st);
  switch (e.type) {
    case 'arrival': return st && { t: `${n}, a ${COMMON[e.kind]}, has come in`, w: 1 };
    case 'foothold': return st && { t: `${n} has a foothold`, w: 2 };
    case 'escape': return st && { t: `${n} changed shape and slipped the antibodies`, w: 3 };
    case 'return': return st && { t: `An old shape is back: ${n}`, w: 3 };
    case 'relapse': return st && { t: `${n} wakes`, w: 1 };
    case 'granuloma': return { t: 'Macrophages wall in a waxcoat', w: 2 };
    case 'recognised': return st && { t: `B cells have the shape of ${n}`, w: 2 };
    case 'storm': return { t: 'The alarm is feeding itself. Tissue burns.', w: 3 };
    case 'quiet': return { t: 'The alarm dies down', w: 2 };
    case 'outbreak': return { t: 'Invaders are everywhere', w: 3 };
    case 'cleared': return { t: 'The worst is over', w: 2 };
    case 'bloom': return { t: `${FRIEND[e.friend][0]} take the crypts`, w: 1 };
    case 'meal': return { t: 'A meal reaches the crypts', w: 1 };
    default: return null;
  }
}

export const SIDES = [
  ['escape', 'antibody', 'Invaders change shape when they divide. Antibody covers only shapes already met.'],
  ['alarm', 'calm', 'Alarm calls white cells and burns tissue. Regulatory cells quiet it.'],
  ['invaders', 'friends', 'Both want the crypts. Each poisons the other.'],
  ['loss', 'healing', 'Cells die of harm, alarm and age. Neighbours divide into the gaps.'],
  ['forgetting', 'memory', 'Memory cells die slowly. An old shape can come back unknown.'],
];
export const HELP = {
  look: 'Drag to move. Scroll or pinch to look closer. Tap anything to ask what it is.',
};
