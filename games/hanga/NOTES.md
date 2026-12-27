# Hanga

A strip of ground, wrapped end to end, 240 paces. Trees grow joint by joint from inherited habit; the view prints them.

## What pushes against what
- Height wins light, costs wood, catches wind. Shade kills what is below; falls open gaps, where full sun withers shade-bred seedlings and pines come first.
- Common leaf chemistry breeds its own blight. Seedlings fail near their own kind. Mice eat the commonest shape's seed; birds bring what is missing.
- Litter feeds soil through rot, faster the deeper it lies, and feeds fire. A burn carries little fire for two or three years. Bark, girth or resprouting survives fire.
- Deer eat grass and anything below 3.6; wolves come where deer are many. Fallen trunks keep deer off seedlings.
- Eras of 8–17 years bias gales, rain, snow and lightning, and so which habits win. The Era seal names the next one.

## Grounds (`GROUNDS` in `sim.js`, `?world=`)
- `home` the lake. `iso` salt blows in from the sea; hard leaves at the front shelter the rest; typhoons bring surges.
- `kazan` pressure builds and lava resets patches to bare rock. `take` bamboo clones close the light, flower once, and die whole.
- The Boat seal opens `travel`. Seed of up to three roped trees goes along. A wood left behind dozes up to ten years on return.

## Controls
- Drag, wheel, arrows: walk. Tap: ask. Red seals: tools; sow and graft are drags, the rest taps.
- `Space` `1` `2` `3` pace, `A` album, `B` balance, `J` journey, `H` hide, `M` sound, `Esc` put down.

## Files
`sim.js` the wood. `view.js` composes from `scenery.js` (backdrops, sky), `ground.js`, `trees.js`, through `brush.js` and the shaders in `press.js`. `blocks.js` cuts stamps at load. `inks.js` colour. `ui.js` `journey.js` `book.js` `ranks.js` `sound.js` `names.js`.

## Drawing
Left alone, or walking evenly, the picture is printed 30 times a second and its backdrop 10. Each bank is laid out some four times a second, as it is and as it will be the next time; the ink shader blends the two. What cannot be blended (beasts, flames, surf, a falling tree) is marked `live` in `things` and laid out for every print. Both layouts must place the same quads in the same order: choose what to draw from `sc.from`, not `sc.cam`. Dragging draws everything, every frame.

## Tuning
- One tick a second; a year is 180, a day 130, so hours drift through the seasons. Trees grow every fifth tick, in turn.
- `PLAIN` holds the shared constants; each ground overrides a few.
- Vitals are one-year averages. `forms` counts silhouettes among grown trees.
- `grow`: `amax`, `ks`, `resp` set the crossing between sun and shade leaves; `tax` prices bark, tannin, roots, sprouting.
- `extend`: `24 + 26 * api` is the height a habit can reach. Equal ceilings lose the cedars.
- `kinds` splits at 0.135 mean gene distance.
- `RARE` weights the 24 sheets of the Series; each comes once, and the wait between them grows by 1.3 per sheet.
- Backdrops: four stations per ground in `VIEWS`, blended as you walk.
- Fonts are subset to the characters used: Yuji Syuku, Shippori Mincho, Grenze (SIL OFL 1.1).
