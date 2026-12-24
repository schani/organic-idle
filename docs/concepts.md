# Concepts

Picked so no two share a kind of dynamics, a point of view, or a look.

| | Game | You watch | Dynamics | Look |
|---|---|---|---|---|
| 1 | Oxbow | a river redraw its valley | curve evolution, cutoffs | 1940s survey map |
| 2 | Hanga | a forest evolve | morphogenesis, light race | woodblock print |
| 3 | Albedo | a flower planet regulate its climate | climate feedback on a sphere | sunlit toy planet |
| 4 | Pinwheel | a galaxy breathe | percolation on a rotating disc | long-exposure photograph |
| 5 | Reverie | a mind sleep and wake | spiking network near criticality | gold leaf on lacquer |
| 6 | Nocturne | a pond sing itself in and out of time | evolving coupled oscillators, audible | moonlit water |
| 7 | Propolis | a hive organise | stigmergy, division of labour | backlit amber wax |
| 8 | Selvedge | a carpet weave its own history | 1D ecology of motifs | knotted wool |
| 9 | Milieu | a drop of tissue defend itself | antigen arms race | gouache cell painting |
| 10 | Erg | dunes bury and return towns | sand transport, wells, trade | low sun on sand |

Cut: starling murmuration (one force pair, thin as a game), tide pool (too near Milieu), night city (third black background),
kelp and otters (too near Hanga), window frost (nothing pushes back), lava lamp (no ecology), deep-sea column (too near Nocturne).

---

## 1. Oxbow — `oxbow`
A cartographer watches one river for ten thousand years. A second is about a year.
- **Sim.** Centreline polyline migrates by upstream-weighted curvature (Howard–Knutson / Ikeda–Parker). Loops tighten until necks meet and cut off, leaving oxbow lakes that silt up: lake → marsh → meadow → forest. Bank erodibility is a grid field: roots harden it, clearing softens it, old clay plugs resist. Random floods deposit fertile silt, trigger avulsions and chute cutoffs. Villages settle fertile high ground near water, grow, clear forest, and so speed up the river that takes them; abandoned land regrows.
- **Opposition.** curvature growth ↔ cutoffs; clearing ↔ regrowth; settlement ↔ flood and erosion; clay plugs ↔ migration; silt ↔ fertility loss.
- **Hands.** Plant willows on a bank, dig a cut through a neck, build a levee (safe here, worse downstream, decays), found a ferry town.
- **Long tail.** An atlas: every so often the map is engraved as a dated plate with its own title. Named oxbows, named drowned villages.
- **Look.** Harold Fisk's 1944 Mississippi maps: every past channel stays as a translucent ribbon in chalky pastel, newest on top, faint scroll bars, ink hachures, hand-lettered curved labels, paper grain, neatline, legend, compass rose. The map *is* the HUD: all interface is cartouche, legend, scale bar. Light background.

## 2. Hanga — `hanga`
A side-on forest whose trees evolve, printed fresh each moment as a woodblock.
- **Sim.** A strip of ground with 60–150 plants. Each has a heritable genome (branching angle, apical dominance, leaf size, wood density, root depth, bark, seed mass, leafing dates) and really grows as a branching skeleton. Leaves cast shade; light received pays for wood, leaves and seed. Fallen wood feeds soil. Species-specific blight builds up under common kinds. Dry litter carries fire. Deer eat what they reach; wolves move deer.
- **Opposition.** height race ↔ cost of wood and windthrow; shade ↔ gaps opened by falls; abundance ↔ blight; litter ↔ fire ↔ bark; deer ↔ wolves; growth ↔ soil depletion.
- **Hands.** Scatter seed from a chosen tree, tie a sacred rope on one tree, fell a tree, set a small ground fire, set a stone lantern or shrine that animals avoid or seek.
- **Long tail.** A print album: the game notices moments (first snow on the tallest tree, a lone survivor of fire, a new form dominating) and pulls a captioned, numbered print.
- **Look.** Edo landscape print: keyblock ink line of varying weight, flat colour with bokashi gradients, visible wood grain and slight misregistration, washi texture, bands of mist, layered far mountains, diagonal rain lines, snow as bare paper. Four strong seasons, dawn to dusk. Interface as vertical cartouches and red seals.

## 3. Albedo — `albedo`
A planet small enough to hold, covered in flowers whose colour sets its temperature.
- **Sim.** Cells on a sphere (≈3–10k) with temperature, moisture, ice, soil, elevation; air with CO₂; ocean with plankton. Flowers carry heritable colour (albedo) and preferred warmth. Star brightness and axial tilt wander quasi-periodically. Dark flowers warm, pale ones cool. Volcanoes add CO₂; warm rain weathers it away. Plankton seed clouds. Grazers follow bloom.
- **Opposition.** ice–albedo runaway ↔ CO₂ build-up under ice; dark ↔ pale flowers; volcano ↔ weathering; plankton cloud ↔ plankton light; grazers ↔ bloom; forest dryness ↔ rain it makes.
- **Hands.** Brush a hue of seed onto the ground by dragging, wake a volcano, drop an ice comet, spin the tilt, release grazers.
- **Long tail.** A pressed-flower herbarium: every distinct lineage that takes hold gets a specimen, a name and a parent.
- **Look.** A tactile little world floating in soft daylit sky, not black space. Tens of thousands of instanced flowers and tufts standing out from the curve, real terrain relief, glassy sea with sun glint, ice that glitters, small volumetric-looking clouds casting shadow, day and night sides, tilt-shift focus. Drag to turn it with weight and inertia. Three.js.

## 4. Pinwheel — `pinwheel`
Tend a galaxy. Too quiet and it fades, too bright and it blows itself apart.
- **Sim.** Rings of cells in differential rotation. Gas cools and collects; a cell with enough gas can ignite; its massive stars set off neighbours a moment later (stochastic self-propagating star formation), so shear winds the chain reaction into spiral arms that keep dissolving and reforming. Supernovae heat gas out to a halo that rains back. Metals build up and speed cooling. A central black hole feeds on inflow and heats the halo. Dwarf galaxies fall in. Quiet metal-rich cells may light up with life; nearby supernovae put it out.
- **Opposition.** gravity ↔ stellar feedback; cooling ↔ heating; ignition ↔ gas exhaustion and recovery time; black-hole feeding ↔ its own wind; metals ↔ dilution by infall; life ↔ supernovae.
- **Hands.** Pour a cloud of gas, pinch a region to ignite it, stir with a passing dwarf, feed or starve the core.
- **Long tail.** The elements: each is made by a real process (big stars, white dwarfs, neutron-star mergers) and unlocks something. A star atlas of named remnants and living worlds.
- **Look.** Deep-sky photography, honest colour: warm old core, blue-white young arms, pink H II knots, brown dust lanes that really occlude, teal shells around remnants, faint background galaxies. HDR accumulation, bloom, fine grain. 60k+ particles, free tilt and zoom from whole disc down to one cluster. Minimal UI like plate annotations.

## 5. Reverie — `reverie`
A small mind in gold. Touch it and it remembers.
- **Sim.** 1–3k spiking neurons on a sheet, about one in five inhibitory, distance-biased wiring. Short-term depression, spike-timing plasticity, slow homeostatic scaling, inhibitory plasticity, limited local energy fed by blood flow that follows use. Sleep pressure builds awake and drains asleep; sleep replays and downscales. Unused branches are pruned, busy ones sprout.
- **Opposition.** excitation ↔ inhibition; learning ↔ homeostasis; activity ↔ energy; wake ↔ sleep pressure; sprouting ↔ pruning; memory ↔ interference.
- **Emergent.** Avalanches of all sizes, travelling and spiral waves, up and down states, spontaneous replay of what you showed it, brief seizures that inhibition closes down.
- **Hands.** Draw a stroke: an impression it may learn and later dream. Soothe a region, hum (rhythmic drive), feed blood to a place, let it sleep.
- **Long tail.** A dream journal: recognised replays and new blends of old impressions become entries with a small etched figure and a title.
- **Look.** Neurons as branching gold leaf and ink on aged black-red lacquer, with thousands of fine tapering dendrites. The metal is anisotropic: light rakes across it as the pointer moves. Spikes run along axons as hot light. Leaf cracks, dust, brush-ink background trees of far neurons. Sleep dims to moon-silver. Not neon, not a node graph.

## 6. Nocturne — `nocturne`
A pond at night that writes its own music.
- **Sim.** 80–200 frogs of several evolving species. Each is an oscillator with heritable pitch, tempo, call pattern and willingness to listen; neighbours pull or push its phase. Females choose loud, leading, distinct callers. Calling burns fat; insects restore it. Bats home in on lone callers, so unison is safety; but callers on the same pitch at the same time mask each other. Tadpoles compete in the water; herons come at dawn. Fireflies flash on their own coupled clock.
- **Opposition.** synchrony ↔ masking; loudness ↔ predation and exhaustion; attraction ↔ crowding; insects ↔ frogs ↔ bats; pitch convergence ↔ niche partition; warm fast nights ↔ cold slow ones.
- **Emergent.** Duets, waves of call and answer, sudden silences, chimera states, pitch niches drifting over generations.
- **Hands.** Drop a pebble (resets phases as the ring passes), move lily pads and reeds, hang a lantern (insects, then bats), whistle a phrase they may pick up.
- **Long tail.** A songbook: distinct choruses are notated as small graphic scores, named, and can be played back.
- **Look and sound.** Real water: a height-field where every call sends a ring and rings interfere, refracting the moon, reeds and fireflies. Deep blue-green, ink silhouettes, mist, breath of light at each call. Sound is the point: soft synthesised voices tuned to a scale, spatial, never harsh, with room reverb. Must be beautiful muted too; sound starts on first touch.

## 7. Propolis — `propolis`
Behind the glass of an observation hive.
- **Sim.** A comb of ≈2–3k hexagons and 400–1200 bees as agents. No planner: each bee has thresholds for jobs and answers local cues (heat, hunger of larvae, empty cells, nectar queue, dances). The queen lays where it is warm and clean. Brood centre, pollen ring and honey arch must form by themselves. Foragers dance for flower patches that bloom and run dry through a year. Comb is built as a growing front. Mites ride brood; robbers smell weakness. A crowded strong hive swarms, and the daughter line inherits thresholds with variation.
- **Opposition.** brood ↔ stores; foraging ↔ house work; warming ↔ cooling; growth ↔ mites; swarming ↔ strength; plenty ↔ winter; dance recruitment ↔ patch exhaustion.
- **Hands.** Harvest capped honey (greed has a price), sow a flower patch, smoke, give a frame, move a frame of brood.
- **Long tail.** Honeys: each harvest is a jar whose colour, name and tasting note come from the flowers actually visited. A pedigree of swarms.
- **Look.** Macro photography of comb lit from behind: wax that glows and thickens at edges, honey with depth and meniscus, capped cells matte, larvae pearly, hundreds of legible furry bees that crawl, fan, dance and cluster. Warm amber, no black outlines, shallow focus. A slit of weather and meadow at the entrance shows the season.

## 8. Selvedge — `selvedge`
A loom that never stops. The cloth is the history of a war between patterns.
- **Sim.** One dimension, one row at a time: 160–320 knots wide. Each territory along the row belongs to a motif lineage: a small heritable tile plus rules (symmetry, repeat, border habit, palette). Territories push at their edges; who wins depends on hardness, contrast with the neighbour, dye supply and wear. Dyes come from vats refilled by plants and drained by use, so popular colours grow scarce and pale. Long rule by one motif bores the weaver and weakens it. Mutation makes variants; borders between old rivals become ornamental guard stripes. Moths eat undyed wool. Tension: wide territories pull the cloth.
- **Opposition.** expansion ↔ dye scarcity; fashion ↔ boredom; copying ↔ mutation; tension ↔ width; moths ↔ mordant; symmetry ↔ damage.
- **Hands.** Pluck a warp thread (local mutation), pour dye into a vat, tie in a knot of a saved motif, cut the finished cloth: a carpet to keep or sell.
- **Long tail.** A wall of cut carpets, each unique, named and valued for age, rarity and wholeness; lineages of motifs traceable back through the cloth.
- **Look.** You can feel the wool: each knot shaded with pile direction, sheen, slight dye variation (abrash), worn ridges, real fringe, taut warp, a beater that lands. Natural dyes: madder, indigo, weld, walnut, undyed ivory. Must read as a rich, *designed* carpet with borders and field and medallions, never as noise. Daylight room.

## 9. Milieu — `milieu`
A crowded drop of living tissue, and everything trying to live in it.
- **Sim.** A sheet of tissue cells crossed by a vessel. Red cells carry oxygen. Several kinds of friendly microbe hold ground and compete. Pathogen lineages arrive and mutate in a 2D space of shapes. Macrophages and neutrophils chase chemical trails; B cells whose shape fits multiply, mutate and release antibody; memory lingers then fades. Inflammation kills invaders and tissue alike; regulatory cells calm it.
- **Opposition.** invader escape ↔ antibody chase; inflammation ↔ regulation; pathogens ↔ friendly microbes; immunity ↔ self-damage; memory ↔ decay; growth ↔ oxygen.
- **Emergent.** Waves of strains circling shape space, swarming, walled-off granulomas, friendly mats, relapses.
- **Hands.** Show a harmless shape (vaccine), feed the friendly microbes, warm to fever, call cells to a place, rest.
- **Long tail.** A field guide: each strain that made a mark is painted as a plate with its shape, story, and what finally stopped it.
- **Look.** David Goodsell-like scientific gouache: packed to the edges, flat muted colour families with thin darker outlines, soft paper, no glow, no black, no gradients. Knobbly proteins, Y-shaped antibodies, dished red cells, membranes as beaded double lines. Everything jostles gently. Light, warm background. Zoom from tissue to molecules.

## 10. Erg — `erg`
A sand sea, a few wells, and the towns between them.
- **Sim.** Toroidal height-field (≈192–256²) with slab sand transport, wind shadow and avalanches under a wandering wind: barchans, seifs and star dunes form and march. Bedrock basins hold groundwater. Tamarisk and palms root where it is reachable and pin sand. Towns grow on wells and trade salt, dates, cloth and copper; caravans choose routes around dunes, wear tracks, and carry prices. Wells lower the water; palms die; sand wakes and buries the town; unused water returns. Dunes move on and buried towns come back as ruins.
- **Opposition.** wind ↔ roots; wells ↔ recharge; town growth ↔ water; dune march ↔ caravan tracks and walls; price gaps ↔ trade; burial ↔ exhumation.
- **Hands.** Dig a well, plant a tamarisk line, raise a cairn to bend caravan routes, raise a wall, send an expedition to a ruin.
- **Long tail.** Relics: things actually lost with buried towns (whose goods, which century) found again when the dune passes, building a chronicle.
- **Look.** 3D landscape under a low sun: long soft shadows, sharp slipface crests, wind ripples that shift with the light, blown sand off crests, heat haze, palms and small mud-brick towns, strings of camels leaving tracks. Full days: rose dawn, white noon, copper dusk, star-heavy night with cooking fires. Free camera with a slow drift. Three.js or raw WebGL2.
