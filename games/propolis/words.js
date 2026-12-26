// What the game says: hints, what a bee is doing, and notices.
import * as S from './sim.js';
import { FLORA } from './flora.js';

export const MONTH = ['March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February'];
const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
export const nth = (n) => ORD[n - 1] ?? `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;
export const PAINTS = ['', 'white', 'yellow', 'red', 'green', 'blue'];
const month = (v) => MONTH[Math.floor((v % 1) * 12)];
export const when = (f) => `${month(f.from)} to ${month(f.to)}`;

export const HELP = {
  harvest: ['Knife', 'Draw it through pale capped honey. Twelve cells fill a jar.'],
  smoke: ['Smoker', 'Puff it at roused bees. They gorge on honey and forget you; a poor hive will not.'],
  paint: ['Marking paint', 'Touch a bee to mark her, then follow her life.'],
  sheet: ['Wax foundation', 'Press a sheet of wax against the edge of the comb, or over a hole. 1 jar.'],
  lift: ['Comb fork', 'Drag a piece of comb somewhere else. The two places swap. The bees need a week to fix it.'],
  block: ['Entrance block', 'Narrows the door: robbers find it harder, so do foragers. Tap the landing board.'],
  trap: ['Drone foundation', 'Wide cells. Mites love drone brood: cut it out once capped. 1 jar. Tap the sheet again to change back.'],
  wrap: ['Straw wrap', 'Keeps the hive warm for five months. 2 jars.'],
  queen: ['Queen cage', 'Bring back a daughter of a line that swarmed. Under Queens. 4 jars.'],
  seed: ['Seed tin', 'Pick a packet, then tap the meadow.'],
};
for (const f of FLORA) HELP['sow:' + f.id] = [f.name, `Sow it in the meadow below. In flower ${when(f)}. ${f.note[0].toUpperCase() + f.note.slice(1)}.`];
export const AWAY = {
  cliff: { harvest: ['Knife', 'Draw it through the capped honey at the shoulder of the comb. The bees above you are awake.'], idle: ['Honey cliff', 'Tap a hornet to wave it off.'] },
  hollow: { harvest: ['Knife', 'Open the round amber pots. Drawn through brood, it breaks a spiral; both ends curl up again.'], sheet: ['Wax foundation', 'Press a few closed cells into bare ground in the middle. The comb begins to turn about them. 1 jar.'], idle: ['Hollow gum', 'Pale pots hold honey, bright ones pollen, dark ones resin. Tap a beetle to pick it off.'] },
};

export const GAUGES = {
  stores: { lens: 'stores', a: 'Brood', b: 'Stores', v: (m) => m.honey / (m.honey + 2.6 * m.brood + 40), help: ['Brood and stores', 'Both want the same warm cells. Too much brood starves in winter; too much honey leaves the queen nowhere to lay.'] },
  heat: { lens: 'heat', a: 'Cold', b: 'Warm', v: (m) => (m.warmth - 12) / 26, help: ['Warmth', 'Bees shiver to heat the nest and fan to cool it. Brood needs 34°. Each degree is paid for in honey.'] },
  mites: { lens: 'mites', a: 'Clean', b: 'Mites', v: (m) => m.mites / 45, help: ['Mites', 'Varroa breeds under brood cappings. Bees groom, and pull sick brood; some lines do it better.'] },
  scent: { lens: 'scent', a: 'Room', b: 'Swarm', v: (m) => m.itch, help: ['Queen’s scent', 'It passes from bee to bee. In a crowd it runs thin, and the hive raises a new queen and splits.'] },
  hornets: { lens: 'crowd', a: 'Safe', b: 'Hunted', v: (m, s) => (s.prey ?? 0) * 0.8 + 0.12 * s.hornets.length, help: ['Hornets', 'A bee who sees her neighbour flip flips too: the wave scares hornets. A hornet that feeds brings others; one that is scared stays away.'] },
  pots: { lens: 'stores', a: 'Brood', b: 'Pots', v: (m) => m.honey / (m.honey + m.brood + 20), help: ['Brood and pots', 'Each brood cell is filled once, closed, and never fed again. No pollen, no new cells: the spiral stops turning.'] },
  beetles: { lens: 'mites', a: 'Clean', b: 'Beetles', v: (m) => m.mites / 12, help: ['Beetles', 'They creep to the pollen and foul it. The bees bury them alive, if there is resin to do it with.'] },
  resin: { lens: 'resin', a: 'Bare', b: 'Resin', v: (m) => m.resin / 180, help: ['Resin', 'It builds every wall and stops every beetle. Bees who fetch it bring no honey.'] },
};
export const SHOWN = { home: ['stores', 'heat', 'mites', 'scent'], cliff: ['stores', 'hornets', 'mites', 'scent'], hollow: ['pots', 'heat', 'beetles', 'resin'] };

export const DOES = { [S.IDLE]: 'Resting', [S.PATROL]: 'Looking for work', [S.FEED]: 'Feeding a larva', [S.CLEAN]: 'Cleaning a cell', [S.BUILD]: 'Drawing out wax', [S.CAP]: 'Capping honey', [S.HEAT]: 'Shivering to keep warm', [S.FAN]: 'Fanning the hive cool', [S.STORE]: 'Looking for a cell for her nectar', [S.EXIT]: 'On her way out', [S.UNLOAD]: 'Home with nectar, looking for a taker', [S.POLLENIN]: 'Bringing pollen to the nest', [S.DANCE]: 'Dancing', [S.FOLLOW]: 'Reading a dance', [S.GUARD]: 'Guarding the door', [S.EAT]: 'Eating', [S.RETINUE]: 'Attending the queen', [S.SWARM]: 'Leaving with the swarm', [S.SHARE]: 'Sharing food', [S.FIGHT]: 'Fighting a robber', [S.GORGE]: 'Gorging on honey', [S.LAY]: 'Laying', [S.HANG]: 'Hanging in a chain, sweating wax', [S.RESININ]: 'Bringing resin' };
export const DOES_HOLLOW = { ...DOES, [S.FEED]: 'Filling a brood cell', [S.BUILD]: 'Building a brood cell', [S.FIGHT]: 'Gluing a beetle down', [S.SWARM]: 'Leaving for the daughter nest', [S.STORE]: 'Looking for a pot for her nectar' };

const flower = (e) => FLORA[e.sp]?.name ?? '';
export const SAYS = {
  bloom: (e) => (FLORA[e.sp].id === 'honeydew' ? 'Aphids on the firs: honeydew is dripping.' : `${flower(e)} is in flower.`),
  seedling: (e) => `${flower(e)} has seeded itself.`, faded: (e) => `The last of the ${flower(e).toLowerCase()} is gone.`,
  'queen-cells': (e) => ({ crowded: 'The hive is crowded. Queen cells hang on the comb.', failing: 'The queen’s scent is failing. Her daughters are being raised.', queenless: 'No queen. The nurses are making one from a worker’s egg.' })[e.why],
  swarm: (e) => `${e.name} leaves with ${e.bees} bees. The swarm is in the air.`, 'queen-born': (e) => `A new queen, ${e.name}. Listen: she is piping.`, duel: (e) => `${e.name} finds a rival, and stings first.`, mated: (e) => `${e.name} is back from her mating flight.`,
  'queen-gone': (e) => `${e.name ?? 'The queen'} is gone: ${e.how}.`, 'queen-caged': (e) => `${e.name} walks out of her cage.`, newcomers: (e) => `A passing swarm finds the empty comb. Its queen is ${e.name}.`,
  jar: (e) => (e.jar.fresh ? `A honey never bottled here before: ${e.jar.name.toLowerCase()}.` : null), cluster: () => 'The bees draw together for winter.', 'first-frost': () => 'First frost.', 'drones-out': () => 'The drones are being turned out.',
  flow: () => 'Nectar is pouring in.', dearth: () => 'Nothing left in the flowers.', robbers: () => 'Strange bees at the door. Robbers.', 'robbers-gone': () => 'The robbers have given up.', moth: () => 'Wax moth in the comb nobody walks on.', cannibal: () => 'No pollen: the nurses are eating brood.',
  mites: (e) => `${e.per} mites to every hundred bees.`, 'mites-down': () => 'The mites are beaten back.', record: (e) => `${e.bees} bees, the most yet.`, 'marked-end': (e) => `The bee marked ${PAINTS[e.paint]} died ${e.how}, ${e.days} days old.`,
  year: () => 'March again.', bear: () => 'A bear!', spray: () => 'Something was sprayed. The foragers are not coming home.', frost: () => 'A hard frost in the wrong month.',
  fed: () => 'They find the honey you poured, and carry it about.', field: (e) => `The farmer sows a field of ${flower(e).toLowerCase()} for you.`, 'farmer-sprayed': (e) => (e.n ? `The farmer sprayed the ${flower(e).toLowerCase()}. ${plural(e.n, 'bee')} will not come home.` : 'The farmer sprayed at night. Lucky.'),
  arrived: (e) => ({ home: 'Back at the hive in the garden.', cliff: `The honey cliff. You look for a colony with ${e.name}’s temper, and find one.`, hollow: `The hollow gum. You look for a nest with ${e.name}’s temper, and find one.` })[e.world],
  hornet: () => 'Hornets are hunting along the cliff.', shimmer: (e) => `A wave of ${e.n} bees, the largest yet.`, taken: () => 'A hornet carries bees off. It will be back.', torn: () => 'The wind tears off comb that no bee was holding.',
  beetle: () => 'A beetle has crept in at the door.', stuck: () => 'A beetle, buried alive in resin.', slime: () => 'Beetle grubs in the pollen. It is turning to slime.', rot: (e) => `${e.n} cells fouled. They need more bees, or more resin.`, gum: () => 'The resin is gone. Nothing holds the beetles now.', cold: () => 'Too cold for brood. The comb stops turning.',
  bud: (e) => `${plural(e.bees, 'bee')} leave with a daughter of ${e.name} for a hollow they have stocked.`, help: () => 'Bees come over from the mother nest to help.',
};
