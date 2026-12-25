# Erg

A sand sea on a torus (256², one cell = 8 m), the water under it, and towns between the two. Sand is conserved. One year = 60 ticks = 30 s.

## What pushes against what
- Wind heaps sand ↔ avalanches, creep and a wandering wind pull it down. Tall crests also lose sand to the air (`lift`, `far` in sand.js); without that one dune eats the rest.
- Roots pin sand and still the ground beside them ↔ thirst, goats, burial. Locusts come when there is most to eat.
- Towns drink wells down ↔ water seeps back towards rest level `Z`. A falling well kills palms, then trade, then the town.
- Shovels and tamarisk ↔ a dune at the door. Over `C.bury` the town is lost, floor and all, and its houses reappear in the same places when the dune has passed.
- People breed and found towns ↔ fever, which travels with the caravans, so it finds the busiest years. Locusts and fever keep the long averages steady; without them the world drifts.
- Want raises prices ↔ caravans level them. Each caravan carries prices it has heard; stale news makes bad bargains. Tolls on the gain are the player's silver.
- Sand covers ruins and keeps them ↔ open air wears them away. Relics are things a real town was holding when it died.

## Hands
Ten charters, bought in order: tamarisk, well, expedition, wall, guest-right, caravanserai, qanat, fair, rain, wind. A cairn is free to learn.
- Drag orbit, scroll/pinch zoom, right-drag, two fingers or arrows travel, double-click go there. Tap anything for its tag; tap a tool, then tap or drag on the sand.
- `Space` `1` `2` `3` pace, `A` annals, `C` cabinet, `R` reckoning, `W` water table, `V` wandering eye, `M` mute, `H` hide.
- Left alone 38 s the camera cuts between caravans, towns, crests, ruins and camps (scenes.js).

## Tuning
- `P.flux` sets the pace of everything human: towns live 100–400 years. Double it and nobody stays.
- `lee`/`reach` shape horns; `keen`, `sat` set the smallest dune. `far` spreads what big crests lose: lower it and dunes coarsen for days.
- The wind has three moods (one-way: barchans, two-way: ridges, confused: stars) dealt in shuffled hands. Longer or unshuffled moods make everything drift.
- `C.draw` against recharge (land.js) sets how many people the basin can hold.
- Relics from own expeditions are worth 25 + 0.6/year lost, at most 225; finds by passers-by 6. That gap is most of what makes the player matter.
- Each sweep is 22 lines a tick, so the wind crosses the world in about six seconds.

## View
three.js for plumbing, own shaders. Height → smoothed along crests → sharpened to 2048² → normals, doubling-max sun shadows, one bounce of light (gl/terrain.js), refreshed over eight frames. The ground is a fan of quads under the camera; the torus repeats into the haze. Render scale adapts between 0.75 and device pixels to hold 60 fps.

URL: `?x=&z=&yaw=&tilt=&dist=&hour=&res=` pose the camera.
