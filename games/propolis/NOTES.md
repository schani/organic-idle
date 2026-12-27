# Propolis

Three nests, up to 1200 bees each on 62×38 cells. Every bee acts on her own cell and the six around it; brood centre, pollen ring, honey arch, waves and spirals are nowhere in the code.

## What pushes against what
- **Home** (`sim.js`). Brood wants 34°: heat costs honey, honey needs foragers, foragers come from brood. Foragers' scent keeps house bees young; with hardly any young left, old bees nurse again (`lift`). Brood, nectar and pollen want the same cells. Dances pull bees to flowers (one idle forager in four scouts, the rest wait to be told); flowers run dry; sow one flower only and spring is empty until the wind reseeds. Queen's scent thins in a crowd → swarm; with age → supersedure. Mites breed in capped brood; a packed hive sickens; hygiene is inherited. Winter burns stores; low stores make bees cross.
- **Honey cliff** (`curtain.js`). No walls: bees are the wall. A bee flips when a neighbour flips, then rests: an excitable sheet. Waves frighten hornets; gaps feed them. Monsoon wind tears comb no bee holds. Swarms yearly.
- **Hollow gum** (`hollow.js`). Brood is built beside cells sealed 34–235 s ago and stays taken for 420 s: spirals and rings that turn. Pots of honey, pollen, resin crowd it. Beetles foul pollen; resin buries them. Scent trails pick one tree at a time.
- Queen line chosen at the signpost carries its temper: bold → longer waves and trails; fertile → faster spiral; clean → fewer beetles and mites.
- Jars buy tools, seed, the road (20), a sown field (8), or feed bees.
- A passing swarm takes a hive only when it is queenless without brood, or nearly empty.

## Controls
Tap anything: what it is. Knife: drag through capped honey, or tap a closed pot. Tools lie on the frame; price tag = next one. Jar off the shelf: onto comb feeds, onto meadow sows a field. Signpost: other nests. Landing board: narrow the door. Tap a hornet or beetle: chase it. Beads, top right: show that tension on the comb. Wheel/pinch zoom, drag pan. Space, 1 2 3, H, M, Esc, ?.

## Files
`sim.js` home and cliff, travel shell, `meta`. `lands.js` shape, weather, constants per nest. `country.js` weather, flowers, twelve-month means. `kin.js` queens. `cellar.js` jars, tools. `state.js` arrays, saves. `flora.js` flowers, honey names.
`view.js` passes: cells → shadow → comb or log, unshaded, an eighth a frame unless the camera moves → bees over it with their shadows (MSAA) → focus → frame. `comb.glsl.js` traces each pixel into its cell; `hollow.glsl.js` a lit height field; `bee.js` one mesh posed in the vertex shader. `meadow.js` the slit and postcards. `ui.js`, `words.js`, `objects.js`, `jar.js`, `icons.js`, `sound.js`.

## Tuning
- Year 1440 s, 2 ticks/s. Bee ages are shown as seconds / 8.
- Brood, pollen, nectar, mites and the queen are judged by their mean over the last twelve months (`makeAlmanac`), so a winter without brood is honest and a year without is not. Nectar is how full the open flowers stand, in %.
- `TUNE` in `sim.js`, `k` in `lands.js`, `K` in `hollow.js`: `nectar`, `load`, `burn` = how rich, how dear. `press`: sickness in a packed hive; above .0004 home collapses yearly.
- Spiral or rings: `FRESH0/1` against `LIFE`. Too narrow a window and one ring is all there is.
- A hive can lock itself out of spring: no brood, so no heat, so no brood. Three rules prevent it: `s.full` (a queen with eggs and no warm cell is warmed, and walks on when she sits among full cells), `s.lift` (old bees nurse), and nectar foragers stop when nurses are few. Remove one and check brood over sixty years.
- `fert`, `groom`, `stray`: raise all three and mites come and go faster at the same level; with few strays they vanish for years.
- Comb hangs only from cells with more wax than `FIRM`; what moths leave dangling falls.
- Mites wander: twelve-month means forget themselves in five years, so quarters of one 60-year run may differ by 1.5 sd.
- Check over years, not hours.
