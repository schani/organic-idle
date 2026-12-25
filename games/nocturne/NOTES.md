# Nocturne

Frogs are heritable pulse-coupled oscillators. `sim.js` is the pond, `view.js` (with `gl`, `backdrop`, `water`, `figures`) the picture, `audio.js` the sound, `ui.js` hands and words.

## What pushes against what

- Listening pulls neighbours into step (`listen` > 0) or into the gaps (< 0). Exact unison fuses, near misses mask, so a common pitch pays for being common.
- Calling together hides a frog from bats; calling alone draws them. Bats eat insects too, and starve without them.
- Calling and eggs burn fat; only insects restore it, and hungry frogs fall silent.
- Females take the loud, clear, unusual voice near their own pitch, and wait when few are on offer.
- Tadpoles share one algae bed, which pads shade. Koi eat them in open water, then leave hungry.
- Mould follows the square of a kind's numbers, so the commonest falls. Strangers arrive most nights.
- Warmth sets the tempo and which kinds sing tonight. Wind and rain drown the beat, and locks fall apart.
- Heron at dawn: takes thin, exposed frogs; returns after a good morning.

## Reading it

- Sky: the score. Height is pitch, colour is kind, hollow is masked, red hooks are bats. Within a kind, height is place in the pond, so a unison stands upright and a wave slants. Three dots by a name: mould.
- Tap a frog: amber lines are voices he follows, blue those he answers, dashed red those that mask him.
- Tap the hour or the bank for the balances. Dew comes from voices × kinds × clarity × form.

## Controls

Tap water for a pebble (its ring restarts every beat it crosses, until they are used to it). Drag a pad. Take a tool, then tap; draw the whistle (height is pitch, width is pace). Drag sideways to look along the bank, wheel or pinch to come closer. `B` songbook, `Space`, `1 2 3` (×1, ×3, ×10), `H`, `M`, `Esc`.

## Tuning

- One night is 360 s; a frog lives 2.4–5 nights; a moon is 29 nights and turns the scale.
- Pitch is continuous in the sim and snaps to a just pentatonic in `audio.js`; loudness per frog falls with the size of the chorus; 26 voices at most.
- Slow drift in `voices` comes from kinds living long. Short weather (380 s) and frequent strangers keep it down.
- `hears(i)` repeats the coupling formula of `call()`; change both.
- Times are rebased every 100 nights so 32-bit seconds stay exact. Floats are saved as 15 bits per character.
- The picture's fireflies are oscillators of their own; their number follows the insects.
