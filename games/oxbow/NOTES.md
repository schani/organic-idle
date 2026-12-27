# Oxbow

A river, its abandoned courses, and the towns, woods and fields that live on what it leaves. Three sheets of one river.
1 tick = 1 s = 1 year. A sheet is 1600 × 1000 units, its ground 128 × 80 cells.

## What pushes against what

- **II, The Bottoms** (home). **Curvature** feeds bends; **cutoffs** shorten them, sooner on a long river. **Roots** slow the banks; the **axe** and fire open them. **Floods** lay silt and drown towns; ploughing **wears** the silt out. Dead loops turn to **clay** the river must go round. Bare ground washes in and lifts the bed (`ridge`) until the river **avulses**.
- **III, The Forks** (upstream, ice). Every thread buries its own bed in gravel, loses water to lower ones and chokes; floods split the fullest. The ice moves with the climate.
- **I, The Mouths** (downstream, sea). Passes build land at their tips, grow long and slack, and lose to shorter ones that floods break open; the more there are, the faster. The wider the land, the less silt reaches the tips. Unfed ground sinks; waves take bare shore, not willow or levee.
- Empty country draws settlers; crowded towns breed fever and trade carries it. Towns the water leaves fail; towns it reaches drown.

## Playing

- Red flag: tap to letter it. Anything else: tap to ask. The pencil marks the next loop to go.
- "Wanted for the atlas" names a state to bring about and shows the tools that do it. The stamp engraves it. A plate goes out of date and sells less (`STALE`), so ink levels off, and with it the planting and digging.
- Legend: tools and prices; its heading folds it. Tap a balance to have it read out.
- Willows, levees: drag beside the water. Spade: across a neck, or out from a thread. Long line: draw a course.
- "Adjoining sheets" opens the margins. One trunk goes along (`TRUNKS` in `grounds.js`) and changes how that sheet behaves; how bare the Bottoms are sets how much silt reaches the Mouths. Sheets wait while you are away.
- Space, 1/2/3 speed, H hide, M mute, Esc back, wheel or pinch zoom. Portrait phones turn the map.

## Files

`sim` atlas, purse, travel · `sheet` one ground, its people, office and tools · `bends` home water · `threads`, `strands`, `forks`, `mouths` many-threaded water · `river` centreline · `route`, `field`, `valley`, `grounds` · `subjects`, `inspect`, `names`, `unlocks`, `bots`
`print` shaders, `gl`, `geometry`, `glyphs`, `palettes`, `labels`, `view` · `ui`, `sound`

## Drawing

- Three plates: the still sheet (ground, old courses, wood), the wet one over it, the print. `stale` in `view.js` asks for the still one again, `all` for the whole wet one; otherwise only the water, boats and party are printed again, and only once they have moved half a pixel. What changes on the sheet must set one of the two.
- The river is uploaded once a year, as it starts and as it ends; the shader goes between. Letters are placed two a frame.

## Tuning

- `RATE`, `STIFF`, `LAG` in `river.js` shape the bends. More `RATE` without more smoothing kinks.
- `wash` in `bends.js` against the 0.26 in `avulse()` sets how often the river leaves: about every 500 years.
- Threads: `share()` decides how many live. A larger gain on `t.q` gathers them. They step every `YEARS`.
- The opening is searched for: a loop in plain view that goes within 105 years, up to 3600 years on; no avulsion for the first 130.
- `lean`, `silt` in `grounds.js`: soil without floods, and what a flood adds.
