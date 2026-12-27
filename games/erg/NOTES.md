# Erg

A sand sea on a torus (256², one cell = 8 m), the water under it, and towns between the two. Sand is conserved. One year = 60 ticks = 30 s.

## What pushes against what
- Wind heaps sand ↔ avalanches, creep and a wandering wind pull it down. Tall crests also lose sand to the air (`lift`, `far` in sand.js); without that one dune eats the rest.
- Roots pin sand and still the ground beside them ↔ thirst, goats, burial, and flying sand, which cuts down whatever stands alone. Locusts come when there is most to eat. Herds grow with the leaf and starve without it (`leaf` in worlds.js is the cover they are used to), and old roots sprout when the country is bare, so green has a ceiling and a floor.
- Towns drink wells down ↔ water seeps back towards rest level `Z`. A falling well kills palms, then trade, then the town.
- Shovels and tamarisk ↔ a dune at the door. A house with `C.door` of sand over its floor is shut: nobody lives, works or lights a lamp there. With `C.bury` of its houses shut the town is lost, floor and all, and its houses reappear in the same places when the dune has passed.
- People breed and found towns ↔ fever, which travels with the caravans, so it finds the busiest years.
- Want raises prices ↔ caravans level them. Each caravan carries prices it has heard; stale news makes bad bargains. Tolls on the gain are the player's silver.
- Sand covers ruins and keeps them ↔ open air wears them away.

## Deserts (worlds.js)
- **Sand Sea** (home): seasons of one, two or three winds, so waves, ridges and half-made stars. **Black Plain** (`reg`): one wind, thin sand on rock, barchans that walk through towns. **Swords** (`seif`): two winds, blades with lanes between. **Star Basin** (`stars`): three winds; dunes stand, lakes rise and fall by `tide`, drown towns and give them back. Dunes rarely bury a town here, so watered ground salts up (`salt`) and ends towns instead.
- The last charter opens `act('travel', { world, relic | custom })`, which costs `FARE`. A custom spreads from the new town; a made relic sets its trade; a keepsake brings its people back to a lost town. The desert left behind is parked coarsely and played 1800 ticks forward on return.

## Hands
- One matter at a time (asks.js): a dune on its way to a town, a lost road, a failing well. Help pays five years' income; letting go is free, and the ruin is worth digging later.
- Eleven charters in order. Baskets and cairns are free to learn.
- `Space` `1` `2` `3` pace, `A` annals, `C` cabinet, `R` reckoning, `W` water table, `V` wandering eye, `M` mute, `H` hide.

## Tuning
- `standing` is the harmonic mean age of the towns: low when they are lost too fast, high when nothing is ever lost.
- `crew` (worlds.js) is what a town of any size can shovel. The founders dig nearly twice as hard as their great-grandchildren (`spade`), which keeps new towns alive and lets old ones end; without it `standing` runs through its ceiling in quiet centuries. Too little and `standing` falls through its floor; too much and towns never end. `spades`, by head, feeds on itself: raise it and big towns are permanent. Sand has to be strewn well out in the lee, or it blows straight back and no crew is enough. Long settled towns send out colonies, which keeps `standing` from running away in quiet times; the first families out of a sanded-up town join kin, and so do most refugees while the country is full, or every bad year would end in a dozen hamlets that die at once.
- `P.flux` sets the pace of everything human: towns live 100–400 years. Double it and nobody stays.
- The front carries its sand along when the wind changes quarter, and gusts rise slowly (`turn`, `force` in sand.js). Anything done all at once where a sweep begins shows as a straight ridge along the edge of the map. Digging and heaping must fade out the same way (`mound`, `shovel`, `yard` in people.js), or cells show as tiles.
- `lee`/`reach` shape horns; `keen`, `sat` set the smallest dune. `far` spreads what big crests lose: lower it and dunes coarsen for days.
- Seasons (`era`) are dealt from a shuffled hand, and every desert begins part-way through it. Longer ones make everything drift.
- Roots and the wandering wind only shift the balance; the other five forces break it. Green swings fivefold with the wells.
- Own expeditions pay 25 + 0.6/year lost, at most 225; finds by passers-by 6. That and the asks make the player matter.

## View
three.js for plumbing, own shaders. Height → smoothed along crests → sharpened to 2048² → normals, doubling-max sun shadows, one bounce of light (gl/terrain.js), refreshed over eight frames; each new shadow map is eased in. Leaves cast into a map of their own that holds cover and is averaged over a tenth of a second (`settle`), and the texels of both are pinned to the ground: anything else flickers. The ground is shaded once per pixel, before the scene, and laid on its mesh there. That mesh spreads from under the camera and slides over the land with it, so each pixel looks for the true surface along its ray, and no shading may depend on where its rows lie. Its vertex shader must stay small: with an array in it, quads went missing at random on an Apple GPU under Mesa. look.js and gl/houses.js dress each desert. scenes.js judges a ring of views before it cuts, and goes where the news is. Render scale follows `h.quality`.

Type: Aref Ruqaa (hand) and Amiri (print), both OFL. URL: `?world=` and `?x=&z=&yaw=&tilt=&dist=&hour=&res=` pose the camera.
