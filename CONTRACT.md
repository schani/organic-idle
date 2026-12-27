# Contract

Plain ES modules. No build step, no network at runtime, no dependencies except `vendor/`.

```
games/<id>/
  sim.js      model: runs in Node and browser, no DOM, no Date, no Math.random
  view.js     drawing: reads the sim, never writes to it
  ui.js       interface: input and HUD, changes the sim only through h.act()
  main.js     wires the three to shared/host.js
  index.html
  NOTES.md    under 40 lines: what pushes against what, controls, tuning notes
```

Layers talk only to their neighbour: ui → host → sim. Decorative motion (ripples, dust, grain) lives in the view and never feeds back.

## sim.js

Working example: `bench/fixtures/meadow.js`.

```js
export const meta = {
  id, title, tagline,
  ticksPerSecond,          // low is good; the view interpolates
  warmup,                  // sim seconds before the bands apply
  botEvery,                // sim seconds between bot decisions
  offlineCap,              // sim seconds of catch-up after time away (it must run in well under 30 s)
  cycle,                   // optional: length in sim seconds of a forced day or year
  vitals: { name: { lo, hi, desc } },   // 5–8 numbers that say whether the world is well
  forces: { name: 'what it does' },     // 5–8 opposing mechanisms, each removable. Or { desc, policy: 'greedy' } if it needs unlocks
  shocks: { name: 'what it does' },     // 2–4 disasters
  worlds: { id: { title, desc, vitals } },  // other grounds to move to; vitals overrides bands where they differ
};
export function createSim({ seed, ablate = [], world }) → sim   // ablate: names of forces to switch off
export function loadSim(string) → sim
export const bots = { greedy(sim, rng), griefer(sim, rng) }  // play well; try to wreck it. Only through actions()/act()

sim.tick()
sim.metrics()        // { vital: number }; pure
sim.drainEvents()    // [{ type, ... }] since last call; notable moments only
sim.actions()        // [{ id, label, cost, ready }]; pure
sim.act(id, { x, y, x2, y2, ... })   // world coordinates 0..1; returns true if it happened. Must accept any values
sim.act('travel', { world })         // move to another ground. Not listed in actions(): bots stay where they are
sim.shock(name)
sim.progress()       // { score, unlocks: [ids], collection: number }
sim.save()           // string; loadSim(save()) must continue bit-for-bit
```

Use `shared/rng.js` for all randomness and keep its state in the save.

## Balance

Stability must come from the mechanisms: conservation, density dependence, refuges, cyclic advantage, scarcity, delay.
Not from clamps, scripted rescues, respawn timers or resetting. Rare immigration (a seed on the wind) is fine if the world would do it.
The bench removes each force in turn; if nothing breaks, the balance was fake.

## Game

- Watchable for an hour with no input, and different when you come back.
- Something visible happens within 5 seconds. First unlock within a couple of minutes, the last after hours, then an endless collection.
- Unlocks add a thing that behaves, or a new way to touch the world. No "+10%".
- When the last unlock lands, new ground opens: other worlds with different dynamics and a different look, and something carried between them.
- The player matters but cannot kill it. Overdoing anything has a natural cost.
- Touch the world itself, not a panel of buttons.
- Tapping a thing says what it is and what is happening to it.
- The player can see what is pushing against what, shown in the game's own idiom.
- `Space` pause, `1` `2` `3` speed, `H` hide interface, `M` mute if there is sound.

## Bar

- 60 fps at 1440×900, dpr 2, on an M-series laptop. Sim ≤ 0.2 ms per tick average, and ≥ 1000× real time headless.
- Works at 390×844 with touch.
- `node bench/bench.mjs <id> full` passes. Thresholds are in `bench/checks.mjs` and are not negotiable.
- `node tools/shot.mjs <id>` reports no errors.
- `node tools/perf.mjs <id>`: GPU about 3 ms a frame, script p99 under 4 ms, and nothing grows. Upload and redraw only what changed.
- Draw at `h.quality` of the full resolution; the host lowers it on slow machines.
- Suspend the AudioContext while muted or hidden.
- `three` needs an import map: `{"imports":{"three":"../../vendor/three.module.js","three/addons/":"../../vendor/three-addons/"}}`.
- Fonts: vendor OFL `.woff2` files in `games/<id>/fonts/`, or draw the letters.
