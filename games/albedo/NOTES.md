# Albedo

A planet whose flowers set its weather. Dark petals soak up the sun and warm the ground, pale ones cool it; each only thrives where its own colour keeps it comfortable.

## What pushes against what
- **Ice** reflects, so cold makes ice makes cold. What stops it is petals: a long cold selects dark kinds, and past a third of the globe their `litter` stains the ice.
- **Carbon** warms. Warm rain on bare rock removes it, volcanoes return it, so cold worlds slowly thaw and hot ones cool.
- **Petal colour** spreads where it suits: a warm age selects pale flowers, which end it. A cold one selects dark. Without it the star's swings freeze and scorch the globe.
- **Blight** knows a hue, not a kind: the more of the ground is one colour, the likelier and wider the outbreak. Survivors are immune for a while. Bees pass over the common hue too (`RARE`), so an odd one spreads.
- **Grazers and krill** boom after their food and starve after it.
- **Plankton and forests** make cloud; cloud shades the sea that fed the plankton. Forests burn when dry.
- **Ice sheets** lower the sea, open land bridges, and press on volcanoes. Meltwater leaves fresh soil.
- The star and the axis wander on beats that do not line up.
- **Steeples** (last unlock, `steeples()`) are what the planet never raises by itself: one seed grown as tall as a hill. Their pollen is the only income that has to be kept up. Weather that turns, blight of their hue, grazers and age bring them down; on Driftmead they sail with their raft. The bees are shared, so each further one adds less.

## Worlds
One planet is awake; the others keep as they were left (`state.other`). A pod (300 pollen a flight) carries three kinds of your choice, your packet, herbarium, pollen and tools.
- **Everdawn**: the star hangs still and rocks. Light is scarce (`thirst`), so near-black petals win toward the dark and pale ones toward the glare; the ring of life moves with the star.
- **Driftmead**: all sea. `cone` is the thickness of floating turf: it grows where it is alive, feeds from one shared `broth`, moves with `currents()`, meets and tears. Gales cut it, vents throw up pumice.

## Controls
Drag to turn, wheel or pinch to zoom, double-click to approach. Tap anything for its label; *take its seed* loads the packet; a herbarium sheet can be crossed with the packet. Tray below: tap a tool, tap or drag the world. The dashed packet is the next thing to buy. Tap a world in the sky to fly there. Space pauses, 1/2/3 set pace, B opens the herbarium, H hides everything, Esc puts the tool down. `?world=everdawn` or `driftmead` starts there.

Twig, top right: what cools and what warms, sized by watts; point at a charm for its number. Ribbon, below: north to south against time, four hours wide.

## Tuning
- `sweep()` in `sim.js` updates a quarter of the 2562 cells a tick and does global things once a second (`second()`). A year is 180 s. `WORLDS` holds what differs between worlds.
- Weathering against outgassing sets the mean temperature, the star's amplitudes (`sway`) the swing, `KW` how much a petal's colour matters to it.
- Without `litter`, or with stronger land-ice albedo, a cold line-up of the star's beats gives a snowball it needs hours to leave. Test with `phase` set so that they meet. The ring's shadow does too, above about .15.
- Pollen income follows bloom, so prices are in minutes of a flowering world. Repeating a tool raises its price; it relaxes with time.
- A steeple lives an hour in a chance spot, two to five in a good one, less on a raft, and gives up to 15 pollen a minute. `s.bees` sets how much a tended world outdoes an untended one.
- New kinds arise faster when few are left (`settle()`); without that their number wanders for hours.

## View
`view/ground.js` holds the height field everything stands on. `view/flora.js` draws petals from genes: albedo is lightness; only a sixth of the flowers are drawn from afar, the rest come in on approach. `view/steeples.js` draws the tall ones from the same genes. `view/palette.js` keeps hues off leaf green and brown. `view/glsl.js` has one light and one air per world (`WORLD`). The globe comes in 80 pieces (`ground.pieces`), for the ground and what grows on it alike; only pieces in sight are drawn, and only plants that changed are sent (`muster()`). Shader noise costs most of the frame: branch around it where it shows nothing, and pick from uniform arrays in the vertex shader. A slow machine loses pixels, not frames (`h.quality`).
