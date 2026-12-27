# Selvedge

A loom weaves one row a second. The row is shared out between motif houses; the cloth is the record of who held what.

## What pushes against what (`rules.js`, `sim.js`)
- **Strength** of a house = charm + ink in its vats − boredom − fatigue with its shape + how far its ground stands out − tension × width − moth wear + allies. A border moves toward the weaker side.
- **Boredom** rises with width and age, and makes the loom itch for something new: a child, a wedding on an old border, a remembered ruler, or a crowned medallion set in the middle of a wide field.
- **Scarcity**: a colour that wins empties its vat, pales, and loses. A brimming vat goes off.
- **Contrast**: like grounds do not hold a border. **Guards**: a border that stands grows wider and harder.
- **Tension**: width pulls the warp until a thread snaps and something new opens there.
- **Moths** breed in pale wool; **alum** keeps them off, and dyeing uses it up.
- Against a house with half the loom the next two make a **pact**. What is **sold** is copied elsewhere and comes back changed, from the selvedge.

## Three looms
| | home | ikat, the bound warp | round, in the round |
|---|---|---|---|
| Borders | step and stand; medallions close | slide; each dye runs over the three before it on a wheel (`RANK`) | slide on a ring, all turned by one shared twist |
| Colours | vats | dyed 56 rows ahead of the shuttle (`BOUND`), so hands act on the future | two yarns a round, swapped when a ball runs low |
| Moths | eat | spin: too few and the warp is weak; the herb feeds them | eat |

After the last unlock the caravan takes you along (`act('travel', { world, pack })`). Up to three kept motifs, 3000 silver each, found the houses there; or the silver buys a nail. The loom you leave is stashed and resumes where it stood. `?world=ikat`, `?world=round`.

## Hands
Tap warp or needle: pluck (on a border, the neighbours marry). Tap cloth, beam, rod, store, moth: a ticket. Tap a store twice to pour, a hole to darn. Shears, or a drag across the warp: cut. Drag samples and herbs onto the loom, shift or low for the great knot; drag a border near the edge with the comb. Drag the tube to turn it. Wheel, pinch, double-click: zoom. `Space` `1` `2` `3` `H` `M` `Esc`.

## Tuning
- `strength()` against `hold` in `steer()` sets how long borders stand; `sow()` sets how often something opens.
- A piece's price is the product of `appraise().parts`; the ticket shows the same factors, so change both or neither.
- The beam holds 480 rows; past that it binds itself off and is sold at half price.

## Cloth and pictures
- A piece is its event log (`cloth.js`), about 1 kB; `Cloth.load` weaves it again. Change a gene range or an event and old saves break.
- Borders are planned 6 rows ahead so guard stripes can be mitred along their curve.
- `view.js` is camera, light and time; `room-*.js` is the furniture of one loom; `wool.js` has a shader per fabric (pile, silk, knit).
- `still.js` paints what stands still once and only relights it. A thing of a room that moves belongs in its `alive` list, or calls `kit.touch(o)` after it has changed; else it stays as it was for up to four seconds.
- Fonts: SIL OFL, `fonts/OFL.txt`.
