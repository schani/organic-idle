# Nocturne

Frogs are heritable pulse-coupled oscillators. `sim.js` is the water, `view.js` the picture (`gl`, `backdrop`, `water`; `look.js` colours of hour, moon, season and voice; `paint.js` far shores; `figures.js` the ray-marched atlas), `audio.js` the sound, `ui.js` hands and words.

## What pushes against what

- Listening pulls near neighbours into step, far ones into waves or gaps. Wind and rain drown the beat; a chorus long in step grows deaf to itself.
- Exact unison fuses, near misses mask, so a common pitch pays for being common.
- Calling together hides a frog; calling alone draws the hunter. Each strike sends a fright outward at 7 m/s: that is the hush.
- Calling and eggs burn fat; only insects restore it, and hungry frogs fall silent. The fat hold the best spots, so in a famine a few still breed. After loud nights all tire sooner.
- Females take the loud, clear, unusual voice near their own pitch, mostly on humid nights.
- Tadpoles share one algae bed, which pads shade. Koi eat them in open water, then leave hungry.
- Mould follows the square of a kind's numbers. Strangers come most nights, more to an empty water or one ruled by a single kind.
- Warmth sets the tempo and which kinds sing tonight. A year is 12 nights, a moon 29.
- Dew above what the leaves hold is halved each morning, so a night away does not buy everything. Late uses: a new water (4000), singing a leaf back (900).

## Worlds

One water is awake; the others wait as they were left. The paper boat (last unlock) founds a new one from a songbook leaf: its voices, pitch, rhythm and listening, sing there first. Tools, dew, book and score travel. Same law, other `LANDS` numbers.
- Tarn: ice grows and breaks into drifting floes; aurora silences the chorus and lights it for the owl; low pitches, long reach. A crowded register silences itself (`few`): two or three voices at once, five kinds at most in a full water.
- Cave: no moon, almost no weather. Calls return after 1.9 s and pull on the beat; bats feed the pool at dawn; olms hunt under water, stones are safe.

## Reading it

- Sky: the score. Height is pitch, colour is kind, hollow is masked, hooks are strikes. A unison stands upright, a wave slants. Three dots by a name: mould.
- Colour of throat, ring and note are the same six hues. Body shape is the voice family: peep, hum, knock, croak, pipe.
- Tap a frog: amber lines are voices he follows, blue those he answers, dashed red those that mask him. Tap the hour for the balances.

## Sound

`makeFollower(eng, ear)` turns the sim into notes and knows nothing of the browser, so it renders offline. Pitch snaps to a just pentatonic (scale by moon quarter, key by season); a chord lasts 21 s and voices lean to it. With each chord another family steps forward, every fourth is for all. A drone holds the root and stops with the hush. Each world has its own room.

## Tuning

- One night is 360 s; a frog lives 2.4–5 nights at home. Times are rebased every 100 nights so 32-bit seconds stay exact; floats are saved as 15 bits.
- `hears(i)` repeats the coupling formula of `call()`; change both.
- `accord` is the slowest vital: it follows the genes of the leading kind. It is what fails first in a drift check.
