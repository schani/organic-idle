# Hanga

A strip of ground, wrapped end to end, 240 paces. Trees grow joint by joint from inherited habit; the view prints them.

## What pushes against what
- Height wins light; height costs wood and catches wind. A strong leader (cedar) grows taller and sheds wind and snow, but carries fewer leaves.
- Shade kills what is below; falls open gaps. Sun leaves earn more in the open, shade leaves in the dark.
- Any common leaf chemistry breeds its own blight. Seedlings fail near their own kind.
- Litter feeds soil through rot, and feeds fire. Storms drop litter. Bark or resprouting survives fire; both cost growth.
- Deer eat grass and anything below 3.6, and strip bark when snow hides the grass; wolves come where deer are many. Bitter leaves cost growth.
- Fallen trunks keep deer and grass off, so a storm shelters what replaces its dead. Without this, storms and deer together empty the wood.
- Knolls are dry and thin, hollows wet and rich.
- Evergreens earn all year and break under snow; deciduous trees drop out of winter and risk late frost.

## Controls
- Drag, wheel, arrows: walk. Tap: ask. Red seals: tools; sow and graft are drags, the rest taps.
- Outlined seals are carved with ink. Ink comes from prints and from a tall, varied wood. Each use of a tool dries it for a while.
- `Space` `1` `2` `3` pace, `A` album, `B` balance, `H` hide (double tap brings it back), `M` sound, `Esc` put down.

## Files
`sim.js` the wood. `inks.js` colour by season, hour, weather. `blocks.js` cuts the stamps at load. `press.js` shaders. `view.js` composes. `ui.js` `book.js` `ranks.js` `sound.js` `names.js`.

## Tuning
- One tick a second; a year is 180, a day 130, so hours drift through the seasons.
- Trees grow every fifth tick, in turn.
- `grow`: `amax`, `ks`, `resp` set the crossing between sun and shade leaves; `tax` prices bark, tannin, roots, sprouting. Cheap sprouting turns everything into thicket.
- `extend`: `19 + 22 * api` is the height a habit can reach. Equal ceilings lose the cedars.
- `blow` and `gale`: swath 20–50 paces, so no storm takes the whole wood.
- `kinds` splits at 0.135 mean gene distance.
- The album keeps 53 sheets, then gives away the commonest.
- Fonts are subset to the characters used: Yuji Syuku, Shippori Mincho, IM Fell DW Pica (SIL OFL 1.1).
