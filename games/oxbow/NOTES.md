# Oxbow

A meandering river, its abandoned courses, and the towns, woods and fields that live on what it leaves.
1 tick = 1 s = 1 year. The map is 1600 × 1000 units, the ground 128 × 80 cells.

## What pushes against what

- **Curvature** feeds bends; **cutoffs** (necks, flood chutes, the spade) shorten them again.
- **Roots** slow the banks; the **axe**, **fire** and the river itself open them. Nobody fells scrub.
- **Floods** spread silt near the channel; ploughing and years **wear** it out. Towns follow the silt, and so stand where the river will come.
- An oxbow fills, turns marsh, then **clay**, which the river must go round.
- Silt raises the bed (**ridge**) until a flood **avulses** the whole course; the old bed then sinks.
- Crowded towns breed fever, trade carries it. Towns the river leaves lose their trade; towns it reaches drown.

## Playing

- Tap a red flag to letter a feature. Tap anything else to ask what it is.
- "Wanted for the atlas" names a state of the valley. Bend the river towards it, then press the stamp. Each ordered plate pays, and adds ink for good.
- Legend = tools, prices, and the five balances. Its heading folds it. Tools unlock in order: willows, spade, ferry towns, field party, levees, packet boats, parish woods, beavers, bridges, sluices, the long line.
- Willows and levees: drag, they keep to the bank. Spade: drag across a neck, or tap a red mark. Long line: draw a new course from river to river.
- Scale bar = speed. Space pause, 1/2/3 speed, H hide, M mute, Esc put down or zoom out, wheel or pinch to zoom, double click to look closer.
- Portrait phones turn the map a quarter.

## Files

`river` centreline, `valley` the fixed ground, `sim` everything that changes, `subjects` commissions, `names`, `inspect`, `bots`.
`gl` buffers, `print` the plates and shaders, `geometry`, `glyphs`, `labels` lettering, `view` composes them. `ui` furniture and pen, `sound`.

## Tuning

- `RATE`, `STIFF`, `LAG` in `river.js` set the shape of the bends. Raise `RATE` without more smoothing and it kinks.
- 74 ribbons at most, one every 80 years. Old ones survive in runs of six, so they still nest; the gaps between runs grow with age.
- `perch()` over 0.2 makes avulsion possible; expect about two an hour. Slower decay of `rise` means more of them.
- `clay` must decay slowly (8000 years) to matter, but plugs that last longer choke off the lakes.
- Settlers arrive at 0.0026 a year plus an empty-valley bonus, which keeps an idle valley from going bare.
