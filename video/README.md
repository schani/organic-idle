# The film

A chapter of at most a minute for each game, for someone who knows nothing about rivers, brains or galaxies.

    script.md      what is said: three parts per chapter (what it is, what pushes, what emerges); `...2.0` is a pause
    voice.py       says it and times every word        → out/voice/<chapter>.wav .json
    scenes/<id>.js what is shown
    film.mjs       films it, frame by frame           → out/shots/<chapter>-<n>.mp4
    listen.mjs     records the game's own sound        → out/sound/<chapter>-<n>.wav
    build.mjs      cuts it together                    → out/vivarium.mp4 .srt

`stage.html` holds the game in a frame, with the words on top. `clock.js` stops time and lets it move one film frame at a time, so a slow machine films the same thing as a fast one.

## Making it

Needs Chrome, ffmpeg and a Mac (its video encoder).

    uv venv --python 3.12 <models>/venv && uv pip install --python <models>/venv/bin/python kokoro-onnx soundfile faster-whisper
    # kokoro-v1.0.onnx and voices-v1.0.bin into <models>, from github.com/thewh1teagle/kokoro-onnx/releases
    <models>/venv/bin/python video/voice.py <models> [chapter…]
    node video/film.mjs albedo --sheet 2 --dpr 1 --out shots/film   # two stills of each shot
    node video/film.mjs albedo --stills 12.5,30 --shot 3            # stills at these seconds
    node video/film.mjs albedo --shot 3 --dpr 1                     # one shot, as a draft
    node video/film.mjs albedo && node video/listen.mjs albedo && node video/build.mjs

The site takes a smaller copy from the `film` release:

    ffmpeg -i video/out/vivarium.mp4 -map 0:v -map 0:a -vf scale=1920:-2 -c:v libx264 -preset slow -crf 27 -maxrate 6M -bufsize 12M -g 90 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart film/vivarium.mp4
    gh release upload film film/vivarium.mp4 --clobber && gh workflow run pages.yml

## A scene

`scenes/albedo.js` is the model. A scene is `({ at, end, beats, duration }) => ({ … })`. `at('some words', d)` is when those words start in the narration, `end(…)` when they stop, in seconds of the chapter, plus `d`. Words that are not in the script throw.

- `theme`: `paper` (haze behind text), `ink` (text), `accent` (beads, bars), all from the game's own colours; text must read on the haze. `mark` if the accent is too weak for small text.
- `tugs`: three to five balances, shown while the forces are named. `{ t, left, right, value(g) }`, 0 = left is winning, 1 = right. Take it from the simulation, scaled to its usual range, so that the bead really moves.
- `found`: `{ t, until, text }`, shown under "Not in the code:". One or two. It must be true: look in the code.
- `sound(g)`: turns the game's own sound on.
- `shots`: each lasts until the next one's `t`, plus half a second of dissolve.
  - `query`: the game's page parameters (`seed=1&warp=9000&world=…`), or `games: [query, query]` for two side by side
  - `setup(g)`: once, may be async. `frame(g, t, s)`: before each frame; `t` chapter time, `s` time in the shot. Move the camera here.
  - `pins`: `{ t, until, text, to(g, t) → [x, y] | null, off: [dx, dy], bare }`, a label with a line to a thing on screen
  - `chart`: `{ lines: [{ name, color, lo, hi, value(g) }], w, h, room, t, until }`, grows with the shot, bottom right
  - `rate`: how fast time runs, when it is not the game's own pace. `shift`: moves the middle of the picture right by this much, to make room for the tugs. `settle`: seconds run before the shot. `steps`: game frames per film frame. `over(el, t, g)`: draw anything else.
- `g`: `h` (host: `h.speed`, `h.act`), `sim`, `view`, `win`, `$`, `key('h')`, `point('pointerdown', x, y)`, `css(text)`, `load('file.js')` (a module of the game), `swap({ seed, ablate: ['force'] }, warp, speed)` (another run of the simulation, for example with a force switched off).

The stage is 1280 × 720. The head is top left, the tugs below it (to x = 380), the title and `found` bottom left.
