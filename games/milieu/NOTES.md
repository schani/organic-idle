# Milieu

A 48 × 30 sheet of living tissue, 3 ticks a second. Tap anything to ask what it is. Alegreya is this game's own face.

## What pushes against what
- **Escape ↔ antibody.** Every invader is a point in a 24 × 24 shape space. Clones that fit multiply and leave antibody there; mutants step outside it. Hills are shapes that grip the host, so escape costs grip.
- **Strength is answered.** The more shapes a body knows, the more arrivals carry a trick: *masks* (friends' coat: antibody and mats barely see it, white cells unmask it, showing its shape unmasks it and hurts the friends it copies) and *stowaways* (swallowed, not digested: they ride the macrophage and burst it). Two lines side by side swap parts. Fewer lines bring the next arrival sooner; too many and the sleepers die off.
- **Forgetting ↔ memory.** Memory cells die over hours, faster when crowded.
- **Alarm ↔ calm.** Alarm feeds itself, calls white cells, burns tissue; regulatory cells quiet it. Many awake invaders bring a fever.
- **Invaders ↔ friends.** They want the same food and poison each other. Three friendly kinds beat each other in a circle; each has a refuge when rare, and each meal suits one of them.
- **Hiding.** Swarmers and waxcoats sleep in cells, hijackers lie latent, granulomas hold and leak.

## Bodies (`hosts.js`), reached by `travel` with up to three vials
- **Gut wall** (home): crypts, one vessel, hunting white cells.
- **Leaf**: no white cells, no blood. Each cell watches for one shape, warns its neighbours, and dies to stop a blight. A warning runs down the vein, then the sap is spent for a while. Shape knowledge spreads cell to cell, and the worst shapes are bred in. Pore, light and shade. Own hand: Prune.
- **Gill**: thin plates in a tide of wandering period. Running water brings breath and strangers and sweeps off what does not hold on; slack water is the danger. Own hand: Shed.

A **vial** takes a remembered shape out of this body and gives it to the next. Three hills are the same everywhere, three are local. Bodies left behind wait on `S.shelf`.

## Plates
A strain earns a plate by a deed (`DEEDS`). The bar rises with each plate and sinks over a day: about 20 in the first four hours, then one or two an hour. The words come from the strain's log.

## Hands
Pans thin with use and refill. Phages find the common strains, and a strain learns to shut them out. A shape the body already knows cannot be shown again. Vigour comes from tissue with oxygen, thick mats, and what they ferment.
Keys: `Space` `1` `2` `3` `H` `M`, `C` chart, `G` guide, `T` elsewhere, `Esc` rinse. Tap a balance bar to see where it is being decided.

## Files
`sim.js` rules · `hosts.js` geometry · `words.js` text · `plates.js` guide pictures · `chart.js` shape space · `bodies.js` travel cards · `sound.js` · `view.js` `shaders.js` `atlas.js` `anatomy.js` `gl.js` `palette.js` the picture, raw WebGL2.

## Tuning
- Calm must win above alarm ≈ .4 or a storm never ends.
- Antibody width (`REACH`) against the mutation step sets the length of the chase.
- Cells divide beside living ones; a gap with none reseeds slowly, or a lost island stays bare for good.
- White cell girth keeps them from stacking.
- Leaf: friends need the wider refuge from poison, or the air spaces fall to invaders for good.
- Shaders index families by number: append to `palette.js`, never reorder.

## Painting
- A still eye from afar: the tissue goes on a sheet of its own, a third or a half a frame in turn, and each frame lays blood, germs and white cells over a copy. A moving or close eye: everything straight into the scene, every frame.
- The sheet's alpha says how much shows of what runs beneath the linings (sap, sea). Depth lets the front hide the back: cells before ground, white cells before all else.
- Static molecules are sorted by height, so a band can be drawn alone. White cells' filling hangs from their outlines in the vertex shader; it is sent only when one comes or goes.
- What belongs to one body is made between `G.hold(list)` and `G.hold(null)`, and `G.drop(list)` frees it on travel.
