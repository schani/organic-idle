# Albedo

A planet whose flowers set its weather. Dark petals soak up the sun and warm the ground, pale ones cool it; each only thrives where its own colour keeps it comfortable.

## What pushes against what
- **Ice** reflects, so cold makes ice makes cold. Bare blue ice in the dry belts is darker, which stops the runaway short of a snowball.
- **Carbon** warms. Warm rain on bare rock removes it, volcanoes return it, so cold worlds slowly thaw and hot ones cool.
- **Petal colour** spreads where it suits: a warm age selects pale flowers, which end it. A cold one selects dark.
- **Blight** breeds with how common one kind is. Survivors are immune for a while, then not.
- **Grazers and krill** boom after their food and starve after it.
- **Plankton and forests** make cloud; cloud shades the sea that fed the plankton. Forests burn when dry.
- **Ice sheets** lower the sea, open land bridges, and press on volcanoes. Meltwater leaves fresh soil.
- The star and the axis wander on beats that do not line up.

## Controls
Drag to turn, wheel or pinch to zoom, double-click to approach. Tap anything for its label; *take its seed* loads the packet. Tray below: tap a tool, tap or drag the world. The dashed packet is the next thing to buy. Space pauses, 1/2/3 set pace, B opens the herbarium, H hides everything, Esc puts the tool down.

Twig, top right: what cools and what warms, sized by watts; point at a charm for its number. Ribbon, below: north to south against time, four hours wide.

Unlocks: herd, acorns, volcano, whales, comet, moths, axis, glass, moon, ring.

## Tuning
- `sim.js` updates a quarter of the 2562 cells a tick and does global things once a second (`second()`). A year is 180 s.
- Climate lives in `cell()` and at the top of `second()`: ice albedo .67 land and .55 sea, greenhouse `17 ln C`, weathering .0048, outgassing .0012, eruption .38. Weathering against outgassing sets the mean; the star's amplitudes (.085, .05, .014) set the swing.
- Stronger land-ice albedo or narrower heat transport gives a snowball it needs hours to leave. The ring's shadow does too, above about .15.
- Pollen income follows bloom, so prices are in minutes of a flowering world.
- New kinds arise faster when few are left (`settle()`); without that their number wanders for hours.
- Repeating a tool raises its price; it relaxes with time.

## View
`view/ground.js` holds the height field everything stands on. `view/flora.js` draws petals from genes: albedo is lightness. `view/palette.js` keeps hues off leaf green. A slow machine loses pixels, not frames (`pace()` in `view.js`).
