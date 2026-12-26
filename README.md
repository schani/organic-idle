# Vivarium

Ten idle worlds. Each runs by itself; you nudge it.

    npm start        # http://localhost:4173, nothing to install or build

`stability.html` shows the benchmark results.

    node bench/bench.mjs <game> [quick|full|soak]   # 4 hours, 24 hours, 14 days
    node bench/selftest.mjs                             # does the bench catch broken worlds?
    node tools/report.mjs                               # results → stability.html
    node tools/shot.mjs <game> --at 7200 --bot greedy   # screenshot after two hours; needs npm install

Page parameters: `?seed= &warp=<seconds> &bot=greedy &speed= &world=<id> &fresh`

- `CONTRACT.md`: what a game must provide
- `docs/concepts.md`: the ideas, including the ones cut
- `games/<id>/NOTES.md`: how each world holds together
