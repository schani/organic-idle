# Pinwheel

A disc of 56 rings (about 10,700 cells) turning at constant speed, so inner rings lap outer ones. Stars ignite, explode, and light the gas next door. Shear draws the chains into arms. No arm is ever drawn: arms are percolation (Gerola and Seiden) seen through rotation.

## What pushes against what
- Gravity gathers gas until it can catch; explosions sweep it away and heat it.
- Halo rain feeds the disc; blast heat and the quasar's wind hold the rain up. Hot halo, less rain, fewer stars, cooler halo.
- Gas sinking to the core lights the quasar at 60; its wind empties the inner disc and starves it at 5. A limit cycle.
- Stars leave metals, metals speed cooling; fresh rain thins them.
- Worlds need quiet, metal-rich places; nearby explosions sterilise them.
- Bars, dwarfs and companions raise a two-armed wave in each ring. It only squeezes gas; ignition still has to follow it, and shear winds it up.

## Controls
Hold on disc: pour gas. Tap: what is this, and what can be done. Double-tap: ignite. Hold in sky, drag, let go: send a dwarf.
Drag: tilt and turn. Shift-drag or two-finger twist: roll. Wheel or pinch: zoom. Tap a scale: what it means.
Space pause, 1/2/3 speed, V next plate, E elements, A atlas, H hide notes, 0 reset view, Esc close.

## Unlocks
Each comes with an element: ignite O, infrared C, radio Ar, dwarf Al, core Fe, globular Ba, worlds P, X-ray Cr, bar K, collide Os, ark Mo, companion F.

## Tuning
- `stim` x gas x `squeeze` sets the percolation threshold. Too high: starburst rings. Too low: silence.
- `crest` is how strongly a wave shows.
- `spont` ends silences. Too low and births stop for minutes after a quasar.
- `vent`: overlapping blasts lose their metals to the halo and beyond. Without it, pouring gas pushes metals up for hours.
- A bar cannot form again for 25 minutes after the last one fades.
- `press` and `infall` set how fast the halo recovers from a drought.
- Gravity acts along rings only; across rings there is plain diffusion. Radial gravity made odd and even rings alternate.
- A tick updates each ring's flows every fourth tick; young and metal decay lazily. About 0.15 ms.

## View
Cells, then a polar map, then a face-on plate at screen resolution (light and dust, detail from noise carried by the rotation and renewed before it winds up), then a ray march through old stars, bulge, bar, plate and dust, then stars as points dimmed by the same dust, then asinh tone curve and grain. The bar's shape and dust lanes are drawn from `bar.a` and `bar.ph`.
Seen from the side, dust is thickened and made ragged.
Font: Routed Gothic (OFL).
