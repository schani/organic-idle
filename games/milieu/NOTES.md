# Milieu

A 48 × 30 sheet of tissue, one vessel, two crypts. 3 ticks a second. Tap anything to ask what it is.

## What pushes against what
- **Escape ↔ antibody.** Every invader carries a point in a 24 × 24 shape space. B cell clones that fit multiply, spread to near shapes and leave antibody there; mutants step outside it. Hills are shapes that grip the host, so escape is not free.
- **Forgetting ↔ memory.** Clones shrink to memory cells that die over hours, faster when crowded. Old shapes return.
- **Alarm ↔ calm.** Hurt tissue raises alarm; alarm feeds itself, calls white cells and burns tissue. Regulatory cells follow it and quiet it.
- **Invaders ↔ friends.** Mats eat the food and poison invaders; invaders foul the mats. Three friendly kinds beat each other in a circle.
- **Loss ↔ healing.** Neighbours divide into gaps if there is oxygen, no rot and little alarm.
- **Reservoirs.** Swarmers and waxcoats sleep in cells, hijackers lie latent, granulomas hold waxcoats and leak when the wall thins. The fewer sleepers left, the deeper they sleep. New arrivals come by vessel or crypt every ~7 minutes, each kind and each hill in turn.

## Hands
Pans of paint: dip, then paint on the picture. Each use thins the pan; it refills in under a minute.
Call, Feed, Show (on the chart, or touch an invader to copy it), Soothe, Warm, Sprout (drag from the vessel), Phage, Follicle. Sentries, Weave and Killers move in and act alone.
Vigour comes from tissue with oxygen, thick mats and fibre they ferment. A plate pays a prize.

Keys: `Space` `1` `2` `3` `H`, `C` chart, `G` guide, `Esc` rinse. Right-drag pans while a brush is wet. Left alone for 75 s, the view wanders.

## Files
`words.js` text and names · `plates.js` guide plates, 2D canvas, all from the guide entry · `chart.js` shape space · `view.js` `shaders.js` `atlas.js` `anatomy.js` `gl.js` `palette.js` the picture, raw WebGL2.

## Tuning
- Calm must win above alarm ≈ .4 or a storm never ends (`fieldsA`).
- `REACH` (antibody width) against `rng.gauss() * .058` (mutation step) sets the length of the chase.
- Memory life (2400) and time between arrivals (400–800) set how often an old shape is a surprise.
- White cell girth keeps them from stacking; lower it and sieges collapse into dots.
- Shaders index families by number (`pal(6.,…)`): append to `palette.js`, never reorder.
