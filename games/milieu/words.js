// Everything the game says. Strain names come from a strain's id and hill, so they never need saving.
import { CAUSES, PACE, MASK, STOW, VIALS } from './sim.js';
import { hostNow } from './palette.js';

// Three hills are common to every body, and so are their names; the other three belong to the host.
const GENUS = [
  ['Vexillina', 'Turmella', 'Cursoria', 'Agminella', 'Flagrosa', 'Natatrix'],
  ['Loricula', 'Cerinthella', 'Tegminia', 'Pallidina', 'Arcanthe', 'Cuticella'],
  ['Latronia', 'Subdolina', 'Insidiella', 'Raptina', 'Furtiva', 'Clavigera'],
];
const LOCAL = {
  leaf: [['Rorella', 'Stomatina', 'Pluviana'], ['Filaria', 'Uredella', 'Rubigina'], ['Venulina', 'Mosaica', 'Chlorina']],
  gill: [['Marinella', 'Aestuaria', 'Fluctina'], ['Salsola', 'Conchella', 'Limosina'], ['Branchina', 'Pelagia', 'Thalassa']],
};
const EPITHET = 'errans tacita rubra pertinax vaga densa umbrosa ferox lenta maculata obliqua serena crispa gracilis hiemalis austera minuta velox tenax pallens fusca sinuosa nocturna acuta levis turbida callida profuga hirta plicata sordida discors mitis perfida rara socialis tortuosa vespera inermis dentata gregaria bifida modesta latens spinosa placida mutabilis avara fallax lunata prisca subtilis varia zonata clandestina exigua flexilis gemina hamata incerta lacera mordax nitida opaca parca querula rigida scabra tarda undosa vafra solitaria torva peregrina ambigua brevis cauta dubia'.split(' ');

export const genusOf = (kind, ge, host) => (ge > 2 && LOCAL[host] ? LOCAL[host][kind][ge - 3] : GENUS[kind][ge]);
const last = (id) => EPITHET[(id * 37 + 11) % EPITHET.length];
export const nameOf = (s, host = s?.w ?? hostNow()) => (s ? `${genusOf(s.kind, s.ge, host)} ${last(s.id)}` : 'unknown');
export const shortOf = (s, host = s?.w ?? hostNow()) => (s ? `${genusOf(s.kind, s.ge, host)[0]}. ${last(s.id)}` : '?');
const called = (tag, host) => (tag ? nameOf({ id: tag[0], kind: tag[1], ge: tag[2] }, host) : 'something no one drew');

export const COMMON = ['swarmer', 'waxcoat', 'hijacker'];
const HABIT = [
  'Swims in packs toward food and other swarmers.',
  'Thick wax hides it. Slow, patient, hard to digest.',
  'Must break into a cell, and leaves by bursting it.',
];
const HABIT_LEAF = ['Slips in with the damp and eats cells from between.', 'Grows as a thread, cell by cell, and branches.', 'Passes from cell to cell through the pores that join them.'];

export const span = (s) => (s < 90 ? `${Math.round(s)}\u00a0s` : s < 5400 ? `${Math.round(s / 60)}\u00a0min` : s < 129600 ? `${(s / 3600).toFixed(s < 36000 ? 1 : 0)}\u00a0h` : `${(s / 86400).toFixed(1)}\u00a0days`);
export const clock = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return `${d ? `day ${d + 1}, ` : ''}${h}:${String(m).padStart(2, '0')}`; };
export const roman = (n) => { let o = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { o += r; n -= v; } return o; };


// ---- plates ----
export const STAMP = { antibody: 'antibody', engulfed: 'engulfed', swarmed: 'overrun', starved: 'starved', crowded: 'crowded out', heat: 'fever', phage: 'phage', killer: 'killer cells', spent: 'spent', sacrifice: 'given up', swept: 'swept away' };
const ENDING = {
  antibody: 'Antibodies marked the last of it for eating.', engulfed: 'Macrophages ate the last of it.', swarmed: 'Neutrophils overran it.', starved: 'It ran out of food.', crowded: 'Friendly microbes left it no room.',
  heat: 'Fever finished it.', phage: 'Phages burst it from within.', killer: 'Killer cells shut down every cell it had taken.', spent: 'The last of it found no way in, and fell apart.',
  sacrifice: 'The cells it was eating died on purpose, and took it with them.', swept: 'The tide carried off the last of it.',
};
const TITLE = {
  siege: ['The siege', 'High water', 'The long night'], ruin: ['The breach', 'What it left standing', 'The ruin'], sleeper: ['The sleeper', 'A long sleep'], runner: ['Always one shape ahead', 'The shape-changer'],
  stowaway: ['The stowaway', 'Inside the eater'], masked: ['A borrowed coat', 'Taken for a friend'], hybrid: ['Child of two lines', 'The graft'], returner: ['The return', 'An old enemy'], prisoner: ['The prisoner', 'Behind the wall'],
  foretold: ['Expected', 'The one we knew'], elder: ['The old one', 'It outlived them all'], heir: ['The heir', 'Empty ground'], first: ['First of its kind', 'A new ending'],
};
export const titleOf = (g) => { const t = TITLE[g.deed]; return t[g.id % t.length]; };
const HOST = { home: 'gut', leaf: 'leaf', gill: 'gill' };
const IN = { home: ['It came in with the blood', 'It came in with a meal'], leaf: ['It came up the vein', 'It came in at a pore'], gill: ['It came in with the blood', 'The tide brought it'] };
export function story(g) {
  const L = {}, out = [], from = (t) => called(t, g.w), many = (n) => (n > 1 ? ` ${n} times` : '');
  for (const l of g.log) L[l[1]] = l;
  if (L.swap) out.push(`Born at ${clock(g.t0)} when ${from(L.swap[2][0])} and ${from(L.swap[2][1])} met and traded parts.`);
  else if (L.slip) out.push(`It split from ${from(L.slip[2])} at ${clock(g.t0)}, one step away from the antibodies that were finishing its parent.`);
  else if (L.split) out.push(`It split from ${from(L.split[2])} at ${clock(g.t0)}.`);
  else if (L.heir) out.push(`${from(L.heir[2])} had held this ground and died. ${IN[g.w][L.in?.[2] ?? 1]} at ${clock(g.t0)}, and found it empty.`);
  else out.push(`${IN[g.w][L.in?.[2] ?? 1]} at ${clock(g.t0)}.`);
  if (L.back) out.push(`Its shape was an old one: ${from(L.back[2])} had worn it.`);
  if (L.mask) out.push(`It wore the coat of a friendly ${g.kind ? 'mustard coccus' : 'sage rod'}, and white cells let it pass.${L.bare ? ' Then the coat was seen through.' : ''}`);
  if (L.burst) out.push(`Macrophages swallowed it and could not digest it. It burst ${L.burst[2] > 1 ? `${L.burst[2]} of them` : 'one'} from inside.`);
  else if (L.ride) out.push('Macrophages swallowed it, and it rode about inside them.');
  if (L.freed) out.push(`Walled in for ${span(L.freed[2])}, it outlasted the wall.`); else if (L.jail) out.push('Macrophages walled some of it in.');
  if (L.slept) out.push(`It slept ${span(g.deed === 'sleeper' ? g.val : L.slept[2])} inside living cells${L.slept[3] > 1 ? `, and woke${many(L.slept[3])}` : ', then woke'}.`);
  out.push(`At its height ${g.peak} were awake${g.cells ? `; it killed ${g.cells} cell${g.cells > 1 ? 's' : ''}` : ''}.`);
  const you = g.log.filter((l) => l[1] === 'you' && l[2] !== 'show');
  if (g.show && g.deed === 'foretold') out.push('You had shown its shape before it came. It never got going.'); else if (L.you && g.log.some((l) => l[1] === 'you' && l[2] === 'show')) out.push('You showed the body its shape.');
  if (you.length) out.push({ call: 'You called white cells down on it.', warm: 'You turned the heat on it.', phage: 'You set phages on it.', prune: 'You cut the ground from under it.', shed: 'You had the plate throw it off.' }[you[you.length - 1][2]] ?? '');
  out.push(`${ENDING[CAUSES[g.by]]} It had lasted ${span(g.t1 - g.t0)}.`);
  if (g.back) out.push(`Its shape has come back${many(g.back) || ' once'} since.`);
  return out.filter(Boolean);
}
export const placeOf = (g) => `${HOST[g.w]}, ${clock(g.t0)}`;

// ---- hands ----
const HANDS = {
  call: { name: 'Call', does: 'White cells hurry to where you paint. They also hurt the tissue.', where: 'world' },
  feed: { name: 'Feed', does: 'Fibre only the friendly microbes can eat. A fed mat feeds the cells. Paint inside a crypt.', where: 'world' },
  show: { name: 'Show', does: 'Show B cells a harmless copy of a shape, before the real one comes. It also strips a borrowed coat.', where: 'chart' },
  soothe: { name: 'Soothe', does: 'Quiets the alarm. Healing speeds up; so do invaders.', where: 'world' },
  warm: { name: 'Warm', does: 'Local fever. Invaders feed badly, and macrophages digest what they could not. Cells burn oxygen.', where: 'world' },
  sprout: { name: 'Sprout', does: 'Drag from a vessel to where oxygen is short. Unused vessels wither.', where: 'drag' },
  phage: { name: 'Phage', does: 'Viruses that burst the commonest swarmers and waxcoats. In time a strain learns to shut them out.', where: 'world' },
  follicle: { name: 'Follicle', does: 'A nest where B cells learn faster and remember more. Hungry for oxygen.', where: 'world' },
  prune: { name: 'Prune', does: 'Cut a patch of cells away, and whatever is on it. A blight cannot cross a gap.', where: 'world' },
  shed: { name: 'Shed', does: 'The plate throws off its slime, with everything stuck in it. Cells breathe freely after.', where: 'world' },
  vial: { name: 'Vial', does: 'Draw a remembered shape into glass, to carry to another body. This one forgets it.', where: 'chart' },
};
const HANDS_AT = {
  leaf: {
    call: { name: 'Warn', does: 'Cells here thicken their walls and look harder at what touches them. They stop growing.' },
    feed: { does: 'Sugar for the friendly microbes. Paint inside an air space.' },
    show: { does: 'Teach a dozen cells, here and there, to watch for a shape. It also strips a borrowed coat.' },
    soothe: { does: 'Ends the warning here. Cells grow again; invaders eat again.' },
    warm: { does: 'A hot noon. Invaders feed badly.' },
    sprout: { name: 'Vein', does: 'Drag from the vein. A side vein brings sap to weak cells, and carries the warning.' },
  },
  gill: { feed: { does: 'Fibre for the friendly slime. Paint along a plate. Thick slime keeps the oxygen out.' } },
};
export const TOOL = new Proxy(HANDS, { get: (t, id) => (Object.hasOwn(t, id) ? { ...t[id], ...HANDS_AT[hostNow()]?.[id] } : undefined) });
export const RESIDENT = {
  sentry: { name: 'Sentries', does: 'Star-armed cells that carry a taste of each invader home. Learning starts early, and no borrowed coat gets past them.' },
  weaver: { name: 'Weave', does: 'Friendly mats learn to spin a film that slows invaders.' },
  killer: { name: 'Killers', does: 'Cells that find a hijacked cell, or a macrophage with something alive inside, and shut it down before it bursts.' },
};

// ---- asking ----
const WHITE = [
  ['Macrophage', 'Eats invaders and rot, slowly and for hours. Shows what it ate to the B cells.'],
  ['Neutrophil', 'Fast, short-lived, careless. Harms the tissue it defends.'],
  ['B cell', 'Wears one shape. Multiplies when that shape turns up, and pours out antibody.'],
  ['Regulatory cell', 'Quiets the alarm so tissue can heal.'],
  ['Sentry', 'Tastes an invader, then carries its shape back to the blood.'],
  ['Killer cell', 'Looks for hijacked cells and shuts them down.'],
  ['Phage', 'A virus of microbes. Harmless to cells.'],
];
const FRIENDS = {
  home: [['Sage rods', 'the mustard cocci', 'the celery threads'], ['Mustard cocci', 'the celery threads', 'the sage rods'], ['Celery threads', 'the sage rods', 'the mustard cocci']],
  leaf: [['Blue rods', 'the amber cocci', 'the pink threads'], ['Amber cocci', 'the pink threads', 'the blue rods'], ['Pink threads', 'the blue rods', 'the amber cocci']],
  gill: [['Straw rods', 'the amber cocci', 'the pink threads'], ['Amber cocci', 'the pink threads', 'the straw rods'], ['Pink threads', 'the straw rods', 'the amber cocci']],
};
const friend = (k) => FRIENDS[hostNow()][k];
const pc = (x) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
const leaf = () => hostNow() === 'leaf';
const air = (o) => (leaf() ? (o < .3 ? 'It is in deep shade.' : o < .5 ? 'Light is thin here.' : 'It stands in good light.') : o < .12 ? 'It is suffocating.' : o < .25 ? 'Oxygen is short here.' : 'Oxygen is good here.');

// → { title, sub, what, now, strain }
export function describe(sim, l) {
  const st = l.strain ? sim.strain(l.strain) : null, L = leaf();
  switch (l.what) {
    case 'invader': {
      const c = sim.cover(l.sx, l.sy), masked = l.tr & MASK && !l.bare, coat = l.kind ? 'mustard coccus' : 'sage rod';
      const now = l.asleep ? 'Asleep inside a cell, out of reach. It will wake.'
        : masked ? 'White cells pass it by. Only its keys are its own: show that shape on the chart and the coat is known.'
        : L ? (c > .3 ? 'Several cells watch for its shape. One of them will die to stop it.' : c > .12 ? 'A few cells would know it.' : 'No cell here knows its shape.')
        : l.coat > .35 ? `Coated in antibody (${pc(l.coat)}). Easy to eat.` : c > .4 ? 'Antibody for its shape exists. It will be marked soon.' : c > .12 ? 'A few antibodies half fit it.' : 'No antibody fits it.';
      const what = masked ? `Wears the coat of a friendly ${coat}.` : (l.tr & STOW ? 'Macrophages can swallow it but not digest it. ' : '') + (L ? HABIT_LEAF : HABIT)[l.kind];
      return { title: nameOf(st), sub: COMMON[l.kind] + (l.tr & MASK ? (l.bare ? ', unmasked' : ', in disguise') : ''), what, now: now + (!l.asleep && l.hunger > .7 ? ' It is starving.' : ''), strain: st, sx: l.sx, sy: l.sy };
    }
    case 'white': {
      const [title, what] = WHITE[l.type], left = `${span(Math.max(0, l.life / PACE))} to live.`;
      if (l.load > 0) return { title, sub: 'white cell, and passengers', what: `It swallowed ${nameOf(st)} and cannot digest it.`, now: `${Math.ceil(l.load)} alive inside. At five it bursts. Warm it, or hope a killer cell finds it first.`, strain: st };
      const doing = l.type === 2 ? '' : l.type === 4 ? (l.busy ? 'Carrying a shape home. ' : 'Searching. ') : l.busy ? (l.type === 5 ? 'Shutting a cell down. ' : 'Digesting. ') : 'Hunting. ';
      return { title, sub: 'white cell', what, now: `${doing}${l.fed && l.type !== 4 && l.type !== 6 ? `Took ${l.fed} so far. ` : ''}${left}`, sx: l.type === 2 ? l.sx : -1, sy: l.sy, shape: l.type === 2 };
    }
    case 'granuloma': return { title: 'Granuloma', sub: 'walled in', what: 'Macrophages packed around waxcoats they cannot digest.', now: `${l.held} held. Wall ${l.wall > .6 ? 'sound' : l.wall > .3 ? 'thinning' : 'about to give'}.`, strain: st };
    case 'follicle': return { title: 'Follicle', sub: 'B cell nest', what: 'B cells trade shapes here, and learn and remember faster.', now: `${pc(l.grow)} grown. It uses oxygen; alarm shrinks it.` };
    case 'blood': return L ? { title: 'Vein', sub: 'sap', what: 'Carries sugar out and warnings everywhere.', now: l.alarm > .12 ? 'The warning is running.' : 'Quiet.' }
      : { title: 'Vessel', sub: 'blood', what: 'Red cells bring oxygen. White cells leave through its wall when the alarm sounds.', now: `Blood ${pc(l.blood)} full. ${l.alarm > .3 ? 'The wall is letting white cells out.' : 'The wall is quiet.'}` };
    case 'friends': {
      const sea = hostNow() === 'gill';
      if (sea && l.hold < .3) return { title: 'Open water', sub: 'sea', what: 'Breath and strangers both come in with it.', now: l.tide > .9 ? 'The tide is running hard. Little can settle.' : l.tide < .35 ? 'Slack water. Whatever drifts in may stay.' : 'The tide runs.' };
      if (l.cover < .06) return { title: L ? 'Air space' : sea ? 'Bare plate' : 'Bare lining', sub: L ? 'inside the leaf' : sea ? 'open to the sea' : 'crypt', what: 'Open to the outside. Friendly microbes would keep invaders off it.', now: l.food > .25 ? 'There is food here for whoever comes first.' : 'Little food left.' };
      const [title, beats, loses] = friend(l.friend);
      return { title, sub: 'friendly microbe', what: `Holds the ground so invaders cannot. Poisons ${beats}; poisoned by ${loses}.`, now: `Mat ${pc(l.cover)} thick${l.weave > .2 ? ', under a woven film' : ''}. ${l.alarm > .3 ? 'The alarm is killing it.' : l.food < .08 ? 'Hungry.' : 'Fed.'}` };
    }
    case 'gap': return { title: 'Gap', sub: 'a cell died here', what: L ? 'It died to stop what was eating it, or of the eating.' : 'Neighbours divide to fill it once the rot is cleared.', now: l.rot > .35 ? (L ? 'Dry and sealed. Nothing lives long here.' : 'Rot still in the way. Macrophages clear it.') : l.alarm > .4 ? 'Too inflamed to heal.' : l.o2 < .15 ? 'Too little to grow on.' : 'Ready to be filled.' };
    case 'tissue': {
      const taken = l.vir > 0, state = taken && !l.lat ? `Hijacked by ${st ? nameOf(st) : 'something'}. Bursts in about ${span((1 - l.vir) / .0125 / PACE * (1 + 1.2 * l.alarm))}.` : L && l.sus > .3 ? 'It knows what is touching it, and is about to die to stop it.' : l.size < 1 ? 'Newly divided, still growing.' : l.hp < .35 ? `Dying. ${!L && l.alarm > .3 ? 'The alarm is burning it.' : air(l.o2)}` : l.hp < .7 ? `Hurt. ${!L && l.alarm > .3 ? 'The alarm is burning it.' : air(l.o2)}` : `Healthy. ${air(l.o2)}`;
      if (L) return { title: 'Leaf cell', sub: `${span(Math.max(0, l.age))} old`, what: 'Lives on light. Watches for one shape, and dies to stop whatever wears it.', now: state, strain: taken && !l.lat ? st : null, sx: l.rx, sy: l.ry, shape: !(taken && !l.lat) };
      return { title: hostNow() === 'gill' ? 'Gill cell' : 'Tissue cell', sub: `${span(Math.max(0, l.age))} old`, what: 'Lives on oxygen, seals the drop, and calls for help when hurt.', now: state, strain: taken && !l.lat ? st : null };
    }
    default: return L ? { title: 'Cell wall', sub: 'between cells', what: 'Cellulose. Threads grow along it.', now: l.alarm > .12 ? 'Thickened: the leaf is warned.' : 'Thin and damp.' } : { title: 'Matrix', sub: 'between cells', what: 'Collagen and sugar. Everything crawls through it.', now: l.alarm > .3 ? 'Inflamed: loud with signals.' : air(l.o2) };
  }
}

// Notes pinned to the picture. null = not worth saying.
export function note(sim, e) {
  const st = e.strain ? sim.strain(e.strain) : null, n = st && nameOf(st);
  switch (e.type) {
    case 'arrival': return st && { t: `${n}, a ${COMMON[e.kind]}, has come in`, w: 1 };
    case 'heir': return st && { t: `${called(st.heir)} is gone. ${n} moves in`, w: 3 };
    case 'foothold': return st && { t: `${n} has a foothold`, w: 2 };
    case 'escape': return st && { t: `${n}: its parent's antibodies no longer fit it`, w: 3 };
    case 'return': return st && { t: `An old shape is back: ${n}`, w: 3 };
    case 'relapse': return st && { t: e.slept > 600 ? `${n} wakes after ${span(e.slept)}` : `${n} wakes`, w: e.slept > 1800 ? 2 : 1 };
    case 'granuloma': return { t: 'Macrophages wall in a waxcoat', w: 2 };
    case 'recognised': return st && { t: `B cells have the shape of ${n}`, w: 2 };
    case 'burst': return st && { t: `A macrophage bursts. ${n} was alive inside`, w: 3 };
    case 'swap': return st && { t: `Two strains trade parts: ${n}`, w: 3 };
    case 'bare': return st && { t: `Not a friend: ${n} in a borrowed coat`, w: 3 };
    case 'sacrifice': return { t: 'A cell dies to stop a blight', w: 2 };
    case 'warned': return { t: 'The warning runs through every vein', w: 3 };
    case 'fever': return { t: 'Fever. The whole drop runs hot', w: 3 };
    case 'run': return { t: 'The tide runs', w: 2 };
    case 'slack': return { t: 'Slack water. Strangers settle', w: 3 };
    case 'storm': return { t: 'The alarm is feeding itself. Tissue burns.', w: 3 };
    case 'quiet': return { t: leaf() ? 'The warning fades. Cells grow again' : 'The alarm dies down', w: 2 };
    case 'outbreak': return { t: 'Invaders are everywhere', w: 3 };
    case 'cleared': return { t: 'The worst is over', w: 2 };
    case 'bloom': return { t: `${friend(e.friend)[0]} take the ${{ home: 'crypts', leaf: 'air spaces', gill: 'plates' }[hostNow()]}`, w: 1 };
    case 'meal': return leaf() || hostNow() === 'gill' ? null : { t: `A meal that suits the ${friend(e.friend)[0].toLowerCase()}`, w: 1 };
    default: return null;
  }
}

// left, right, what it means, and what to say where each side is winning
const ESC = ['escape', 'antibody', 'Invaders change shape when they divide. Antibody covers only shapes already met.', 'nothing fits this one', 'antibody has this one'];
const HEAL = ['loss', 'healing', 'Cells die of harm, alarm and age. Neighbours divide into the gaps.', 'a cell died here', 'a new cell is growing'];
const CALM = ['alarm', 'calm', 'Alarm calls white cells and burns tissue. Regulatory cells quiet it.', 'the alarm is loudest here', 'calm is holding here'];
const SIDE = {
  home: [ESC, CALM, ['invaders', 'friends', 'Both want the crypts. Each poisons the other.', 'invaders hold this', 'friends hold this'], HEAL, ['forgetting', 'memory', 'Memory cells die slowly. An old shape can come back unknown.', 'forgotten', 'remembered']],
  leaf: [['escape', 'watching', 'Invaders change shape. Each cell watches for only one.', 'no cell knows this one', 'cells know this one'], ['warning', 'growth', 'A warned leaf is hard to eat, and stops growing.', 'the warning is loudest here', 'a cell is growing'], ['invaders', 'friends', 'Both want the air spaces. Each poisons the other.', 'invaders hold this', 'friends hold this'], ['loss', 'healing', 'Cells die to stop a blight. Neighbours grow into the gaps.', 'a cell died here', 'a new cell is growing'], ['shade', 'light', 'Shade drifts over the leaf. Cells live on light.', 'deepest shade', 'best light']],
  gill: [ESC, CALM, ['slime', 'breath', 'Friendly slime keeps invaders off, and oxygen out.', 'slime lies thickest here', 'water reaches this'], HEAL, ['slack', 'tide', 'A running tide brings oxygen and sweeps strangers off. Slack water lets them settle.', 'still water', 'the current is fastest here']],
};
export const sides = (host = hostNow()) => SIDE[host] ?? SIDE.home;
export const HELP = { look: 'Drag to move. Scroll or pinch to look closer. Tap anything to ask what it is.' };
export const TRIP = {
  lead: `A drop can be carried to another body. It meets other strangers there, and other defenders. Up to ${VIALS} vials go with it: what is in them, the next body will know from the start.`,
  home: 'Crypts, one big vessel, white cells that hunt. Memory lives in the blood and fades.',
  leaf: 'No white cells. Every cell watches for one shape and dies to stop it. A blight spreads as a ring; a warning runs down the vein.',
  gill: 'Thin plates in the sea. The tide brings breath and strangers, then sweeps them off. Slack water is the danger.',
};
