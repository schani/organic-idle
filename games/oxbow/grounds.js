// Three sheets of one river: where it leaves the ice, where it wanders, where it meets the sea.
// grow: speed of the woods; lakeLife: years to fill a lake; fade: years for a raised bed to settle; lay: height a flood leaves;
// silt: richness a flood leaves; loam: soil in a fresh bed; lean: soil that no flood has reached; pre: years run before the survey; stage: years between ribbons.
export const GROUNDS = {
  forks: {
    no: 'III', side: -1, name: 'The Forks', survey: 'Survey of the ice country', sub: 'and its many beds', floor: 'The gravels',
    about: 'Upstream, where the river leaves the ice. It runs in many threads over loose gravel, and buries each one under its own load.', first: 'No bed here lasts a lifetime.', ices: ['Harrow', 'Loomis', 'Verity', 'Osk', 'Dunmore'],
    grow: 1.1, lakeLife: 1100, fade: 700, lay: 0, silt: 0.05, loam: 1500, lean: 0.14, strip: 0.03, pre: 1500, stage: 30,
    tools: ['willow', 'cut', 'ferry', 'party', 'levee', 'grove', 'beaver', 'bridge', 'divert'],
    what: {
      willow: 'Drag over a bar. Roots stop the gravel, and the threads must go round.',
      cut: 'Drag from a thread out over the gravel. The water finds its own way on.',
      levee: 'Drag. A stone bank here is a deeper thread somewhere else.',
      divert: 'Draw a bed from any thread. The water will try it.',
    },
  },
  valley: {
    no: 'II', side: 0, name: 'The Bottoms', survey: 'Survey of the alluvial valley', sub: 'and its ancient courses', floor: 'The bottoms',
    about: 'The middle of the river, as you left it.', first: 'The river has not moved while you were away.',
    grow: 1, lakeLife: 4400, fade: 9000, lay: 70, silt: 0.12, loam: 1400, lean: 0.04, strip: 0.015, pre: 4200, stage: 80,
    tools: ['willow', 'cut', 'ferry', 'party', 'levee', 'packets', 'grove', 'beaver', 'bridge', 'sluice', 'divert'],
    what: {},
  },
  mouths: {
    no: 'I', side: 1, name: 'The Mouths', survey: 'Survey of the coast', sub: 'and its drowned lands', floor: 'The marsh',
    about: 'Downstream, where the river meets the sea. Its passes build land out into the water, and what they stop feeding sinks.', first: 'All of this was sea.', seas: ['The Slow Sea', 'Calloway Bight', 'The Lantern Sea', 'Bight of Pell', 'The Quiet Sea'],
    grow: 1.5, lakeLife: 2100, fade: 0, lay: 22, silt: 0.07, loam: 2600, lean: 0.14, strip: 0.02, pre: 3200, stage: 70,
    tools: ['willow', 'cut', 'ferry', 'party', 'levee', 'grove', 'sluice', 'divert'],
    what: {
      willow: 'Drag over shallows or shore. Brush mats catch silt, and make land.',
      cut: 'Drag from a pass out through its bank. The river makes a new mouth there.',
      levee: 'Drag along a pass. It runs further out, and the marsh behind it starves.',
      divert: 'Draw a pass from the river towards the sea.',
    },
  },
};
export const PLACES = Object.keys(GROUNDS);

// One trunk to a sheet. What is in it changes how that ground behaves.
export const TRUNKS = {
  slips: { label: 'Willow slips', what: 'Willow there will root itself along the banks.' },
  families: { label: 'Twelve families', what: 'They found a town, and more follow them.' },
  beavers: { label: 'Two pair of beavers', need: 'beaver', what: 'They dam what still water there is, and spread.' },
  mason: { label: 'The mason', need: 'levee', what: 'Banks and bridges there stand three times as long.' },
  flour: { label: 'Rock flour, forty sacks', from: 'forks', what: 'Every flood there leaves half as much soil again.' },
  cane: { label: 'Cane roots', from: 'mouths', what: 'Bare ground there greens twice as fast.' },
};
