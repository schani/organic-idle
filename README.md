# Vivarium

[![Ten worlds side by side](film/poster.jpg)](https://schani.github.io/organic-idle/film/)

Ten idle worlds. Each runs by itself; you nudge it.

**[Play](https://schani.github.io/organic-idle/)** · **[Watch the film](https://schani.github.io/organic-idle/film/)**, a minute on each world

    npm start        # prints the address, nothing to install or build

`stability.html` shows the benchmark results.

    node bench/bench.mjs <game> [quick|full|soak]   # 4 hours, 24 hours, 14 days
    node bench/selftest.mjs                             # does the bench catch broken worlds?
    node tools/report.mjs                               # results → stability.html
    node tools/shot.mjs <game> --at 7200 --bot greedy   # screenshot after two hours; needs npm install
    node tools/perf.mjs <game> --hours 2                # what a frame costs, and what grows while the page stays open

Page parameters: `?seed= &warp=<seconds> &bot=greedy &speed= &world=<id> &fresh`

- `CONTRACT.md`: what a game must provide
- `docs/concepts.md`: the ideas, including the ones cut
- `games/<id>/NOTES.md`: how each world holds together
- `video/README.md`: how the film is made
