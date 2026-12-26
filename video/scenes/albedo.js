const mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// The fullest patch of flowers whose paleness is nearest to `a`.
function patch(g, nb, a) {
  const { lin, B, lineages } = g.sim.world;
  let best = 0, bs = -1;
  for (let c = 0; c < lin.length; c++) {
    if (lin[c] < 0) continue;
    let s = 0;
    for (const d of [c, ...nb.subarray(c * 6, c * 6 + 6)]) if (lin[d] >= 0) s += B[d] * Math.max(0, 1 - 3 * Math.abs(lineages[lin[d]].a - a));
    s *= B[c];
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
const look = (g, zoom) => { const { cam } = g.view; cam.zoom = cam.zoomTo = zoom; cam.vLon = cam.vLat = cam.idle = 0; };
const spot = (g, c) => { const p = g.view.project(c); return p.front ? [p.x, p.y] : null; };

export default ({ at, end, beats }) => {
  const star = { name: 'Star', color: '#d8931f', lo: 0.75, hi: 1.25, value: (g) => g.sim.state.S };
  const petals = { name: 'Pale petals', color: '#b8472a', lo: 0.05, hi: 0.6, value: (g) => g.sim.metrics().paleness };
  let dark, pale, nb, pos;
  return {
    theme: { paper: '#f6f1e6', ink: '#2c2a25', accent: '#b8472a' },
    tugs: [
      { t: at('Dark petals'), left: 'Dark petals', right: 'Pale petals', value: (g) => (g.sim.metrics().paleness - 0.09) / 0.53 },
      { t: at('Ice reflects'), left: 'Ice', right: 'Open ground', value: (g) => 1 - g.sim.metrics().ice / 0.56 },
      { t: at('Volcanoes'), left: 'Rain', right: 'Volcanoes', value: (g) => Math.log(g.sim.metrics().carbon / 0.15) / Math.log(4 / 0.15) },
    ],
    found: [{ t: at('No flower knows'), until: end('hold it steady', 0.6), text: 'a thermostat made of flowers' }],
    shots: [
      {
        t: 0, query: 'seed=1&warp=9500',
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.view.goto(patch(g, nb, 0.4)); },
        frame(g, t, s) { look(g, mix(0.62, 0, ease(s / 6))); g.view.cam.lon += 0.0006; },
      },
      {
        t: at('Dark petals', -0.3), query: 'seed=1&warp=10700', shift: 170,
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.view.goto(dark = patch(g, nb, 0.12)); },
        frame(g, t, s) { look(g, 0.66 + s * 0.008); },
        pins: [{ t: at('soak up'), until: at('Pale petals'), text: 'Dark: warms the ground', to: (g) => spot(g, dark) }],
      },
      {
        t: at('Pale petals', -0.3), query: 'seed=1&warp=12000', shift: 170,
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.view.goto(pale = patch(g, nb, 0.75)); },
        frame(g, t, s) { look(g, 0.66 + s * 0.006); },
        pins: [{ t: at('reflect it'), until: at('Each flower'), text: 'Pale: cools it', to: (g) => spot(g, pale) }],
      },
      {
        t: at('Ice reflects', -0.3), query: 'seed=1&warp=10700', shift: 170,
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.h.speed = 6; g.view.cam.lat = 1.0; },
        frame(g, t, s) { look(g, 0.12 + s * 0.012); g.view.cam.lat = 1.0; },
      },
      {
        t: at('Volcanoes', -0.3), query: 'seed=1&warp=9500', shift: 170,
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid());
          g.key('h');
          const s = g.sim.state; s.owned.push('wake'); s.pollen = 1e4;
          const v = s.sites.find((v) => g.sim.world.dry(v.c)), [x, y, z] = [0, 1, 2].map((k) => pos[v.c * 3 + k]);
          g.view.goto(v.c); g.sim.act('wake', { x: (Math.atan2(x, z) / (2 * Math.PI) + 1) % 1, y: Math.acos(y) / Math.PI });
        },
        frame(g, t, s) { look(g, 0.62 - s * 0.014); },
      },
      {
        t: at('And the star', -0.3), query: 'seed=1&warp=9000', shift: 170, rate: 'One second is about half a year',
        async setup(g) {
          ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.h.speed = 100; }, frame(g) { look(g, 0); },
        chart: { w: 260, h: 110, room: 60, lines: [star] },
      },
      {
        t: at('Under a star', -0.3), games: ['seed=3', 'seed=3'], rate: 'One second is about a year',
        async setup(a, b) {
          for (const g of [a, b]) { g.key('h'); g.view.cam.lon = 2; }
          await Promise.all([a.swap({ seed: 3, ablate: ['colour'] }, 18700, 170), b.swap({ seed: 3 }, 18700, 170)]);
        },
        frame(a, b) { for (const g of [a, b]) { look(g, 0); g.view.cam.lat = 0.35; } },
        pins: [
          { t: at('if you switch off'), until: at('But with it on', 0.4), text: 'Petal colour does nothing', to: () => [320, 660], bare: true },
          { t: at('if you switch off'), until: at('But with it on', 0.4), text: 'As it should be', to: () => [960, 660], bare: true },
        ],
      },
      {
        t: at('But with it on', -0.3), query: 'seed=1&warp=10020', rate: 'One second is about a year',
        setup(g) { g.key('h'); g.h.speed = 165; }, frame(g, t, s) { look(g, 0.07 + s * 0.006); },
        chart: { w: 380, h: 190, room: 110, lines: [star, petals], until: end('hold it steady', 0.6) },
      },
      {
        t: at('Albedo is the word', -0.3), query: 'seed=1&warp=12600',
        async setup(g) { ({ nb, pos } = (await g.load('globe.js')).grid()); g.key('h'); g.view.goto(patch(g, nb, 0.5)); },
        frame(g, t, s) { look(g, 0.5 - s * 0.03); g.view.cam.lon += 0.0008; },
      },
    ],
  };
};
