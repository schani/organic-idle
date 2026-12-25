# Selvedge

A loom weaves one row a second. The row is shared out between motif houses; the cloth is the record of who held what.

## What pushes against what
- **Strength** of a house = charm + ink in its vats − boredom + how far its ground stands out − tension × width − moth wear. The border between two houses moves toward the weaker one, one knot every 1–4 rows.
- **Boredom** rises with width and age. A bored house splits: a child opens inside it. The child is loved for about 75 rows, then is a surfeit, and the host closes over it: a medallion.
- **Scarcity**: a colour that wins empties its vat, pales, and loses. Plants regrow from what is left of them. A brimming vat goes off.
- **Contrast**: a ground that is everywhere stops standing out, and like grounds do not hold a border.
- **Tension**: width pulls the warp together until a thread snaps and something new opens there.
- **Moths** breed in ivory and pale wool; **alum** in the dye bath keeps them off, and dyeing uses it up.
- **Guards**: a border that stands grows a wider stripe and is harder to move. Beside a narrow house there is no room for a wide one.

## Hands
- Click the warp: pluck (a child opens; on a border, the neighbours marry). Pulls the warp.
- Click cloth, beam, rod, vat, hank, moth: a ticket says what it is and how it fares. Click a vat twice to pour, a hole to darn.
- Shears, or a drag across the warp: bind off and cut. Drag samples and lavender onto the loom. Shift-drag a sample for the great knot. Drag a border near the working edge with the comb.
- Wheel, pinch, double-click: zoom. `Space` `1` `2` `3` `H` `M` `Esc`.

## Unlocks
Shears 8, sample book 60, lavender 160, green vat 420, second weaver 1000, caravan 2200, comb 4200, iron black 7500, silk 12000, great knot 20000. Then nails, from 4000 and doubling, each one more hook on the wall (15 to 21). What hangs there earns wages.

## Tuning
- `strength()` and `steer()` set how wars go; `hold` against `boredom` sets how long borders stand.
- Mean 3–4 houses. More plucking raises tension, so more snaps and holes.
- The beam holds 480 rows; past that it binds itself off, and is sold to a middleman at half value unless the shears claim it first.
- Slash and pluck go through the same `snap` and `mutate` as the loom's own accidents.

## Cloth
- A carpet is its event log (`cloth.js`), 0.2–1 kB; `Cloth.load` weaves it again. Genes are packed by mixed radix. Change a gene range and old saves break.
- `wool.js`: under 0.3 knots a pixel the pile is marched strand by strand, above that knots are filtered.
- Fonts: SIL OFL, see `fonts/OFL.txt`.
