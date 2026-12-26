// Four galaxies. Each has its own rotation, supply, depth of gravity and neighbours.
// spin [V, T]: a ring at radius r turns at V / sqrt(r*r + T*T); a huge T turns it like a solid plate.
const KINDS = {
  gas: 'cold gas per cell',
  births: 'clusters born per second',
  halo: 'temperature of the halo',
  arms: 'how much of the young light lies along spiral arms',
  core: 'fuel around the black hole',
  metals: 'metals in newborn clusters, sun = 1',
  worlds: 'living worlds',
};
export const bands = (b) => Object.fromEntries(Object.entries(b).map(([id, [lo, hi]]) => [id, { lo, hi, desc: KINDS[id] }]));
export const GROUNDS = {
  home: {
    title: 'Pinwheel', desc: 'A spiral in a quiet field. Shear draws every chain of new stars into an arm.',
    spin: [2, 5], profile: (r) => Math.exp(-r / 34) + 0.35 * Math.exp(-(((r - 38) / 14) ** 2)),
    old: (r) => 1.6 * Math.exp(-r / 13), elder: () => 0, Z: 0.5, fringe: [38, 74],
    K: { dwarfs: 1500, graze: 0.15, aim: 0.35, tide: 0.024 },
  },
  ragged: {
    title: 'The Ragged One', desc: 'A small galaxy that turns like a plate. No arms: rings of fire cross it, and when it bursts it loses its gas and has to wait for it.',
    spin: [150, 1e4], lumpy: true, profile: () => 1,
    old: (r) => 0.22 * Math.exp(-r / 24), elder: () => 0, Z: 0.12, fringe: [44, 76], pull: 0.3,
    K: {
      cool: 0.0042, hot: 0.40, warm: 0.30, sweep: 0.24, heat: 12, stim: 2.6, gStim: 1.0, spont: 0.025, gSpont: 1.2,
      infall: 5.2, press: 3600, wet: 1500, escape: 0.0018, vent: 260, metal: 0.75, clump: 0.012, spread: 0.012, along: 0.5, lifeZ: 0.03, lump: 0.5,
      core: [16, 22], quasar: 25, web: 3, red: 4, tide: 0.012,
    },
    vitals: bands({ gas: [0.17, 0.85], births: [0.3, 80], halo: [0.75, 2.8], arms: [0.15, 0.97], core: [3.5, 60], metals: [0.07, 0.45], worlds: [2, 130] }),
  },
  windward: {
    title: 'Windward', desc: 'An old smooth disc falling through the hot gas of a cluster. The wind strips it, and stars are born in what it tears off.',
    spin: [2, 5], profile: (r) => Math.exp(-r / 26),
    old: (r) => 2.2 * Math.exp(-r / 15), elder: (r) => 2.6 * Math.exp(-r / 17), Z: 0.9, fringe: [38, 66], wind: true,
    K: { infall: 3.2, web: 2.2, red: 6, shed: 1 / 900, press: 3000, dwarfs: 1300, lump: 0.25, spont: 0.03, settle: 0.022, lifeZ: 0.18 },
    vitals: bands({ gas: [0.01, 0.75], births: [0.1, 110], halo: [0.65, 8.5], arms: [0.09, 0.97], core: [3.5, 200], metals: [0.18, 2.2], worlds: [0.5, 150] }),
  },
  pair: {
    title: 'The Pair', desc: 'Two galaxies on one orbit. Each pass draws out bridges and tails and drives gas to the core. In the end they are one, until the next arrives.',
    spin: [2, 5], profile: (r) => Math.exp(-r / 32) + 0.3 * Math.exp(-(((r - 36) / 13) ** 2)),
    old: (r) => 1.9 * Math.exp(-r / 12), elder: () => 0, Z: 0.5, fringe: [26, 70], mates: true,
    K: { dwarfs: 9e9, infall: 6.4, torque: 0.035, mate: 900 },
    vitals: bands({ gas: [0.35, 0.85], births: [0.8, 150], halo: [0.75, 6], arms: [0.08, 0.97], core: [3.5, 220], metals: [0.27, 1.4], worlds: [0.7, 160] }),
  },
};
export const HOME = 'home';
