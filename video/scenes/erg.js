const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const line = (keys, t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]]; return mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
const blend = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, mix(a[n], b[n], k)]));
const YEAR = 60, N = 256;

// The camera looks at (x, y, z) from `dist` away; y is above the ground there unless `sea`.
function hold(g) {
  g.key('h'); const { rig, eye, cam, land, light } = g.view; let p; rig.wandering = false;
  rig.update = () => {
    light.jump = true; if (!p) return; const c = Math.cos(p.tilt) * p.dist, y = p.y + (p.sea ? 0 : land.height(p.x, p.z));
    Object.assign(eye, p, { y }); cam.position.set(p.x - Math.cos(p.yaw) * c, y + Math.sin(p.tilt) * p.dist, p.z - Math.sin(p.yaw) * c);
    cam.up.set(0, 1, 0); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  };
  return (q) => { p = q; };
}
// For a time-lapse: the land, which the game redraws in strips, and all that stands on it drawn whole each frame; travellers left out.
function smooth(g) {
  const { things, land } = g.view, up = things.update, lay = land.update, none = { caravans: [], bands: [], crews: [] };
  land.update = (dt) => { lay(dt); for (let i = 0; i < 15; i++) lay(0); };
  things.update = (o) => { const s = g.sim.state, kept = {}; for (const k in none) { kept[k] = s[k]; s[k] = none[k]; } up({ ...o, dt: 0.51 }); Object.assign(s, kept); };
}
const spot = (g, x, y, z) => { const p = g.view.rig.project(x, y, z); return p && [p.x * g.win.innerWidth, p.y * g.win.innerHeight]; };
const town = (g, name) => g.sim.state.towns.find((t) => t.name === name) ?? g.sim.state.ruins.find((r) => r.name === name);
const under = (s, x, y) => { const at = (i, j) => s.T[(j & 63) * 64 + (i & 63)], a = (x - 2) / 4, b = (y - 2) / 4, i = Math.floor(a), j = Math.floor(b); return mix(mix(at(i, j), at(i + 1, j), a - i), mix(at(i, j + 1), at(i + 1, j + 1), a - i), b - j); };
const depth = (g, t) => t.floor - under(g.sim.state, t.x, t.y);

// The ground under a town, cut open: x across, true to scale.
function cut(el, g, t, a, named) {
  const s = g.sim.state, PX = 19, X0 = 830, Y0 = 582, W = 1280, xs = [], row = Math.round(t.y) & 255;
  const X = (c) => X0 + c * PX, Y = (h) => Y0 - (h - t.floor) * PX, cell = (c) => row * N + ((Math.round(t.x + c) % N) + N) % N;
  for (let c = -44; c <= 24; c++) xs.push(c);
  const path = (f, down) => `M${xs.map((c) => `${X(c)} ${Y(f(c)).toFixed(1)}`).join('L')}L${W} ${down}L0 ${down}Z`;
  const H = (c) => s.H[cell(c)], B = (c) => s.B[cell(c)], T = (c) => under(s, t.x + c, t.y);
  let palms = '';
  for (let c = -16; c <= 16; c += 2) {
    const p = Math.max(...[-2, -1, 0, 1, 2].map((d) => s.palm[(((t.y >> 1) + d) & 127) * 128 + (((t.x + c) >> 1) & 127)])); if (p < 0.12) continue;
    const x = X(c) + 9, y = Y(H(c)), h = 24 + 18 * Math.min(1, p), r = 2.9 * PX;
    palms += `<path d="M${x} ${y}q2 ${-h / 2} 0 ${-h}" stroke="#4d3a28" stroke-width="2.5"/><path d="M${x} ${y - h}q-7 -7 -12 2m12 -2q7 -7 12 2m-12 -2q-3 -9 -9 -7m9 7q3 -9 9 -7" stroke="#48663a" stroke-width="3"/><path d="M${x} ${y}q-4 ${r / 2} -5 ${r}m5 ${-r}q5 ${r / 2} 4 ${r * 0.94}M${x} ${y}q-9 ${r / 3} -10 ${r * 0.7}m10 ${-r * 0.7}q8 ${r / 3} 11 ${r * 0.66}" stroke="#e9d9b4" stroke-width="1.6"/>`;
  }
  const w = Y(T(0)), f = Y(t.floor), homes = [-3, 2, 4, -6, 6].slice(0, 2 + t.pop / 60).map((c) => `<path d="M${X(c) - 9} ${f}v-16h18v16z" fill="#a8744c" stroke="none"/><path d="M${X(c) - 2} ${f}v-8h5v8z" fill="#4d3a28" stroke="none"/>`).join('');
  const tag = (x, y, text) => `<rect x="${x - 6 - text.length * 5.6}" y="${y - 16}" width="${12 + text.length * 11.2}" height="32" rx="4" fill="#f8ecd6"/><text x="${x}" y="${y + 6.5}" text-anchor="middle" fill="#35251a" font-weight="600" font-size="19">${text}</text>`;
  el.innerHTML = `<svg width="1280" height="720" style="opacity:${a}" fill="none" stroke-linecap="round">
    <path d="${path(H, 720)}" fill="#dfae74"/><path d="${path(B, 720)}" fill="#8d6248"/>
    <path d="${path((c) => Math.min(T(c), H(c)), 720)}" fill="#2f86ac" fill-opacity=".86"/><path d="${path(H, 900)}" stroke="#fbe9c6" stroke-width="2.5"/>${palms}${homes}
    <path d="M${X0} ${f - 12}V${w + 12}" stroke="#2b1c12" stroke-width="6"/><path d="M${X0} ${w}v12" stroke="#8fd3ee" stroke-width="6"/>
    <g opacity="${named}">${tag(X0 - 180, 690, 'Water')}${tag(X0 - 330, f + 22, 'Rock')}${tag(X0, f - 66, 'Well')}${tag(X0 + 250, f + 34, 'Palm roots')}</g></svg>`;
}

export default ({ at, end, beats, duration }) => {
  const SAND = '#b5542a', WATER = '#2a7fa6', who = 'In Aroudan';
  const t1 = beats.systems - 0.35, t2 = at('Plants hold', -0.3), t3 = at('So do towns', -0.3), t4 = at('Caravans carry', -0.3), t5 = beats.emerges - 0.35, t6 = at('Nobody wrote', -0.6);
  let cam, y0, c0, wet, seat = {};
  // The town's years, laid along the words.
  const years = [[t5, 2], [at('It grows so'), 44], [end('give back'), 78], [end('any more'), 101], [at('and buries'), 104], [end('buries the town'), 109], [at('nobody'), 115], [at('The dune moves', 0.2), 119], [end('come out again'), 128], [end('they stood'), 143], [at('people come'), 148], [t6 + 0.5, 164]];
  const old = (g) => (g.sim.state.t - y0) / YEAR;
  const life = { hour: 15, x: 237.5, z: 97, y: 0, sea: 1, yaw: 2.21, tilt: 0.46, dist: 27 };
  return {
    theme: { paper: '#f8ecd6', ink: '#35251a', accent: SAND },
    sound(g) { g.point('pointerdown', 640, 300); g.point('pointerup', 640, 300); },
    tugs: [
      { t: beats.systems, left: 'Wind', right: 'Roots', value: (g) => g.sim.state.vitals.green / 5 },
      { t: at('So do towns'), left: 'Drinking', right: 'Rain', value: (g) => 1 - (depth(g, town(g, 'Ksar Regdel')) - 2) / 3.4 },
      { t: at('Caravans carry'), left: 'Trade', right: 'Fever', value: (g) => { const { caravans: c } = g.sim.state; return (4 * c.filter((q) => q.sick).length) / c.length; } },
    ],
    found: [{ t: at('Nobody wrote', 0.2), until: duration - 0.2, text: 'a thirsty town lets the dune in' }],
    shots: [
      { // sand coming off a crest at dawn, then the waves behind it
        t: 0, query: 'seed=5&warp=9600&world=home',
        setup(g) { cam = hold(g); },
        frame(g, t) { cam(blend({ hour: 6.9, x: 6, z: 239, y: 0.6, yaw: 0.35, tilt: 0.09, dist: 14 }, { hour: 6.95, x: 6, z: 239, y: -3, yaw: 0.28, tilt: 0.36, dist: 85 }, ease((t - 1.2) / 6.6))); },
      },
      { // dunes on the march
        t: t1, query: 'seed=5&warp=8200&world=home', shift: 150, rate: 'One second is about ten years',
        setup(g) { cam = hold(g); smooth(g); },
        frame(g, t, s) { g.h.speed = 300; cam({ hour: 7.8, x: 60, z: 60, y: 0, sea: 1, yaw: 2.12, tilt: 0.5, dist: 80 - s }); },
      },
      { // bushes on a crest above a town
        t: t2, query: 'seed=12&warp=39720&world=home', shift: 150,
        setup(g) { cam = hold(g); },
        frame(g, t, s) { cam({ hour: 16.5, x: 119, z: 123, y: 0.5, yaw: 2.5 + 0.02 * s, tilt: 0.2, dist: 12 - 0.3 * s }); },
        pins: [{ t: at('hold the sand'), until: at('but their roots', 0.4), text: 'Roots hold this sand', to: (g) => spot(g, 117.9, g.view.land.height(117.9, 123.5) + 0.3, 123.5) }],
      },
      { // a town, its well and the water under both
        t: t3, query: 'seed=12&warp=39000&world=home', shift: 150, rate: 'One second is about two years',
        setup(g) { cam = hold(g); smooth(g); },
        frame(g, t, s) { g.h.speed = 60; cam({ hour: 16.5, x: 65.6, z: 223.2, y: -1.5, yaw: 2.21 + 0.015 * s, tilt: 0.24, dist: 14 }); },
        over(el, t, g) { cut(el, g, town(g, 'Ksar Regdel'), ease((t - t3) / 0.6), ease((t - at('both drink', -0.3)) / 0.4)); },
      },
      { // a caravan with cloth, and fever
        t: t4, query: 'seed=12&warp=39720&world=home', shift: 150,
        setup(g) { cam = hold(g); c0 = g.sim.state.caravans.find((c) => c.id === 9883); },
        frame(g, t, s) { const q = g.view.things.strings.get(c0.id); if (q) seat = { x: q.x, z: q.z }; if (seat.x) cam({ hour: 16.6, x: seat.x + 1.2, z: seat.z + 1.6, y: 0.4, yaw: 2.2 + 0.03 * s, tilt: 0.17, dist: 7.5 }); },
        pins: [
          { t: at('carry goods'), until: end('town to town', 0.3), text: `Cloth, for Ksar Regdel`, to: (g) => seat.x && spot(g, seat.x, g.view.land.height(seat.x, seat.z) + 0.5, seat.z) },
          { t: at('they carry fever'), until: t5 + 0.4, text: 'Fever, from the last town', to: (g) => seat.x && spot(g, seat.x, g.view.land.height(seat.x, seat.z) + 0.5, seat.z) },
        ],
      },
      { // one town, one camera, a hundred and sixty years
        t: t5, query: 'seed=12&warp=37920&world=home', get rate() { return `Year ${Math.max(1, Math.round(this.year))}`; }, year: 2,
        setup(g) { cam = hold(g); smooth(g); y0 = g.sim.state.t; life.y = town(g, who).floor; },
        frame(g, t) { cam(life); this.year = old(g); g.h.speed = clamp((line(years, t + 1 / 30) - this.year) * YEAR * 15, 0, 1500); },
        pins: [{ t: at('Follow one town', 0.2), until: at('so it grows', 0.3), text: who, to: (g) => spot(g, 237.5, life.y + 0.8, 96.5), off: [130, -90] }],
        chart: { w: 270, h: 90, room: 70, lines: [
          { name: 'People', color: SAND, lo: 0, hi: 270, value: (g) => town(g, who)?.pop ?? 0 },
          { name: 'Water', color: WATER, lo: -4.6, hi: -1.7, value: (g) => { const d = -depth(g, town(g, who)); wet ??= d; return (wet += (d - wet) * 0.12); } },
        ], style: { background: 'color-mix(in srgb, var(--paper) 90%, transparent)', padding: '12px 14px', borderRadius: '4px' } },
      },
      { // the same town at nightfall
        t: t6, query: 'seed=12&warp=43020&world=home', settle: 2,
        setup(g) { cam = hold(g); y0 = town(g, who).floor; },
        frame(g, t, s) { cam({ hour: 18.55 + 0.1 * s, x: 237.5, z: 96.5, y: y0 - 1.2, sea: 1, yaw: 2.3 + 0.02 * s, tilt: mix(0.2, 0.3, ease(s / 5)), dist: mix(12, 20, ease(s / 5)) }); },
      },
    ],
  };
};
