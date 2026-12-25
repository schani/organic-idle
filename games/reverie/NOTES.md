# Reverie

1200 spiking cells held just below criticality. A tick is ~10 ms of its time, 10 ticks a second.

## What pushes against what
- Spark ↔ hush: excitation spreads, basket and fan cells stop it. Spikes lit per spike hover near .97, so waves come in every size.
- Use ↔ blood: firing spends sugar per patch; blood follows use, but the total is fixed.
- Waking ↔ sleep: pressure builds with firing. Deep sleep shrinks weights, dreams replay what was learned.
- Learning ↔ forgetting: order of firing binds; decay, sleep and new strokes wear it away.
- Sprouting ↔ withering: busy cells grow branches, idle ones die back.
- The one ↔ its own pace: each cell scales its inputs toward about one spike a second.

## Controls
- Drag: draw. Repeat a stroke ~5 times and its opening alone recalls the rest; asleep, it is replayed and blended.
- Tap a cell, the Lamplighter, the Pendulum, the moon or the trace: what it is, what it is doing.
- Tools by the moon: Soothe, Hum, Lull, Blood, Graft, Whisper, Tract, bought with leaf that waves and dreams shed.
- Balance (B): the six pairs above. Journal (J): every dream; tap one to whisper it.
- Space pause, 1 2 3 speed (1×, 3×, 10×), H hide, M sound, Esc close.

## Tuning
- Replay is measured, not scripted: a dream counts when an impression's segments fire in order, on its path `CLEAR` times more than beside it.
- Synapses driven by the hand learn `heed` times faster, visitors a quarter of that. Without it, learning has no direction and visitors erase the hand.
- `worn` makes a cell that fired often this minute harder to fire. Without it a learned ring can run for many minutes.
- `sharp` makes dreams supralinear; that is what lets a learned chain run without a cue.
- `long`, `wither`, `reach` set the branch count. Raise `long` and strokes jump the sheet.
- `jit` lets branches onto basket cells waver by chance. Without it their number creeps for days. `ki` starts basket cells full; they fill anyway.
- Homeostasis saturates at `wtop`, and inhibitory plasticity acts on excitatory targets only; without either, weights diverge after ~10 h.
- `createSim` runs 35 minutes before handing over, so the first view is already alive.

## View
- Strokes go once into a relief buffer (direction, cross-section, tone) and are lit per pixel. It is recarved only when branches change.
- Light on axons comes from a texture of the last four spike times per cell and the arrival time stored per vertex.
- Silver means asleep or soothed; red lacquer means blood.
