# Pinwheel

A disc of 56 rings (about 10,700 cells) turning at constant speed, so inner rings lap outer ones. Stars ignite, explode, and light the gas next door; shear draws the chains into arms (Gerola and Seiden). No arm is ever drawn.

## What pushes against what
- Gravity gathers gas until it can catch; explosions sweep it away and heat it.
- Rain from the halo feeds the disc; blast heat and the quasar's wind hold it up.
- Gas sinking to the core lights the quasar at a threshold drawn afresh each time (`core.need`), and its wind starves it. A core that hoards for long lights as a great quasar, with jets.
- The thread that brings fresh gas swells and thins over about an hour and a half (`web`). Its slow swing carries the disc between bursts, quiet spells and red ones.
- Stars leave metals, metals speed cooling; fresh gas thins them. Worlds need quiet, metal-rich places; explosions sterilise them.
- Dwarfs raise two-armed waves; one straight through the core sends out a ring. At home some visitors come to stay (`graze`) or fall straight in (`aim`). A companion sinks faster the deeper it is; circling long inside the disc, its tide would burn the gas away. The loose outer stars are test particles, so tails are real tides (`bodies.js`).

## Worlds (`worlds.js`), reached by ark, with one thing carried
- The Ragged One: turns like a plate, so chains grow into rings of fire; weak gravity, so a burst blows its gas out and it waits.
- Windward: falls to and fro through a cluster. The wind strips the rim when it beats the pull of the old stars; stars are born in the tail; what is not lost falls back.
- The Pair: a neighbour half as heavy passes, tears, comes back closer and merges; another arrives later.
- A galaxy left behind keeps its rings, halo, metals and age, and hangs in the new sky.

## Controls
Hold and draw on the disc: pour. Hold on the core: feed. Double-tap a dark cloud: light it. Hold in the sky, draw, let go: send a dwarf. Tap: what is this. Tap a faint galaxy: its name, and later the way there.
Drag tilts, shift-drag or twist rolls, wheel or pinch zooms. Space pause, 1 2 3 speed, M sound, V next light, F forms, A places, E elements, H hide, 0 reset view, Esc close.

## Tuning
- `stim` x gas x `squeeze` sets the percolation threshold; `spont` ends silences, and rises when no explosion stirs the disc; `along` is how much of a push stays in its ring (1/2 or more makes radial fingers in a disc without shear).
- `vent`: overlapping blasts lose their metals. Without it, pouring pushes metals up for hours.
- `settle` caps how fast worlds spread. `press` and `infall` set how fast the halo recovers.
- Gravity acts along rings only; radial gravity makes odd and even rings alternate.
- A torn ring of the loose sheet is laid afresh only after a long calm, one ring at a time, while it is faded out.

## View
Cells, polar map, face-on plate at screen resolution, ray march through stars, bulge and dust, then stars as points, tone curve, grain. Map, plate and march take turns (`TURNS`), a part per frame, a dozen frames for all; in between the disc is turned on by `uLag`, and a camera that moves far has it drawn at once. Above zoom 2 finer stars and filaments fade in. The atlas pictures are cut from the running view (`view.snap`) and kept in IndexedDB (`album.js`). Sound is generated from births, halo and core, off until asked for.
Font: Jost (OFL).
