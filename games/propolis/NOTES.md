# Propolis

A bee colony on one comb, 62×38 cells, up to 1200 bees. Every bee acts on her own cell and the six around it; brood centre, pollen ring and honey arch are nowhere in the code.

## What pushes against what
- Brood wants 34°: heat costs honey, honey needs foragers, foragers come from brood.
- Queen fills warm empty cells; nectar and pollen want the same cells. Bees clear honey out of the nest.
- Foragers carry a scent that keeps house bees young. Too many foragers: none mature. Too few: they mature faster.
- Dances pull foragers to good flowers; flowers run dry; an unvisited patch sets less seed.
- Queen's scent thins in a crowd → queen cells → half the hive swarms. It thins with her age → supersedure.
- Mites breed in capped brood; grooming and hygiene are inherited, so bad mite years select queens.
- Winter: no brood, tight cluster, stores burn. Dearth: nurses eat brood; robbers come.
- Knife: honey now against winter stores, wax and temper.
- Low stores make bees cross, more so toward winter; past the mark the knife stays out. Smoke needs honey to work.
- A passing swarm takes only a hive that is queenless without brood, or under 110 bees, 160 in autumn: about 1 in 200 years untended, 1 in 30 under a griefer.
- Comb that no longer reaches the frame falls.

## Controls
Tap anything: what it is. Knife: draw through capped honey. Tools and seed: pick, then tap comb or meadow. Fork: drag comb. Beads (top right): show that tension on the comb. Wheel/pinch zoom, drag pan. Space, 1 2 3, H, M, Esc, ?.

## Files
`sim.js` all rules; constants in `K` came from an evolutionary search over whole years, then hand changes. `flora.js` flowers, honey names. `view.js` passes: cells → shadow → comb → bees (MSAA) → focus → frame. `comb.glsl.js` traces each pixel into its hexagonal cell. `bee.js` the bee mesh, posed in the vertex shader. `meadow.js` the slit. `ui.js`, `icons.js`, `jar.js`, `sound.js`.

## Tuning
- Year 1440 s, 2 ticks/s. Bee ages are shown as seconds / 8.
- `K.nectar`, `FILL`, `K.load`: how rich the meadow is. `K.burn`: how dear winter is. `K.eo`: share of foragers. `K.crowd`: swarming.
- Mite strength: chance to enter a cell and young per founder in `body` and `emerge`.
- Check over years, not hours: colonies fail in the second or third winter.
