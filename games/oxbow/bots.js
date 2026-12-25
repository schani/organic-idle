// Players for the bench. They look, but touch the world only through act().
const at = (q, extra) => ({ x: q.x / 1600, y: q.y / 1000, ...extra });

export function greedy(sim, rng) {
  const { s, river, W } = sim;
  for (const a of sim.actions()) if (a.ready && a.id.startsWith('unlock:')) sim.act(a.id);
  sim.act('engrave');
  if (s.want && s.t - s.want.t > 700) sim.act('decline');
  const q = sim.unknown()[0];
  if (q) sim.act('name', at(q));
  const y = sim.yields(), income = y.lakes + y.towns + y.course + y.plates;
  // about a third of the income goes on tools, the rest on the legend
  const cheap = (id, share = 1) => { const a = sim.actions().find((b) => b.id === id); return a && a.ready && rng.chance((share * 0.33 * 5 * income) / a.cost); };
  const want = s.want?.kind;
  // hold the bank under a threatened town
  if (cheap('willow', 0.3)) for (const t of s.towns) if (t.near < 45) {
    const n = river.nearest(t.x, t.y), ux = t.x - river.x[n.i], uy = t.y - river.y[n.i], l = Math.hypot(ux, uy) || 1;
    const bx = river.x[n.i] + (ux / l) * 20, by = river.y[n.i] + (uy / l) * 20;
    sim.act('willow', { x: (bx - (uy / l) * 40) / 1600, y: (by + (ux / l) * 40) / 1000, x2: (bx + (uy / l) * 40) / 1600, y2: (by - (ux / l) * 40) / 1000 });
    break;
  }
  if (cheap('ferry', want === 'towns' ? 1 : 0.2)) {
    let best = null, bv = 0.2;
    for (let k = 0; k < 30; k++) { const x = rng.next() * 1600, y = rng.next() * 1000, v = sim.siteScore(x, y); if (v > bv) { bv = v; best = { x, y }; } }
    if (best) sim.act('ferry', at(best));
  }
  if (want !== 'winding' && want !== 'quiet' && want !== 'loop' && cheap('cut', want === 'straight' || want === 'lakes' ? 1.5 : 0.3)) {
    const b = sim.bend(20 + rng.int(river.n - 40));
    if (b && b.q > 3 && b.d < 9 * W) sim.act('cut', { x: river.x[b.a] / 1600, y: river.y[b.a] / 1000, x2: river.x[b.b] / 1600, y2: river.y[b.b] / 1000 });
  }
  const lake = s.lakes.length ? rng.pick(s.lakes) : null;
  if (lake && s.lakes.filter((l) => l.beaver).length < 3 && cheap('beaver')) sim.act('beaver', at(lake));
  if (lake && lake.fill > 0.5 && cheap('sluice')) sim.act('sluice', at(lake));
  if (cheap('bridge')) sim.act('bridge', at({ x: river.x[(river.n * 0.6) | 0], y: river.y[(river.n * 0.6) | 0] }));
  if (cheap('divert', 0.6)) {
    const i = (river.n * (0.25 + 0.3 * rng.next())) | 0, j = Math.min(river.n - 8, i + 150 + rng.int(80));
    const ax = river.x[i] / 1600, ay = river.y[i] / 1000, bx = river.x[j] / 1600, by = river.y[j] / 1000, bow = rng.range(-0.12, 0.12);
    sim.act('divert', { pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => [ax + (bx - ax) * f, ay + (by - ay) * f + bow * Math.sin(Math.PI * f)]) });
  }
  if (cheap('grove')) sim.act('grove', { x: rng.next(), y: rng.next() });
}

export function griefer(sim, rng) {
  const { s, river, W } = sim;
  for (const a of sim.actions()) if (a.ready && a.id.startsWith('unlock:') && rng.chance(0.2)) sim.act(a.id);
  for (let k = 0; k < 6; k++) {
    const b = sim.bend(20 + rng.int(river.n - 40));
    if (b) sim.act('cut', { x: river.x[b.a] / 1600, y: river.y[b.a] / 1000, x2: river.x[b.b] / 1600, y2: river.y[b.b] / 1000 });
  }
  const i = 10 + rng.int(river.n - 20), sx = rng.chance(0.5) ? 22 : -22;
  sim.act(rng.chance(0.5) ? 'levee' : 'willow', { x: (river.x[i] + sx) / 1600, y: river.y[i] / 1000, x2: (river.x[i] + sx) / 1600, y2: (river.y[i] + 90) / 1000 });
  sim.act('bridge', { x: river.x[i] / 1600, y: river.y[i] / 1000 });
  sim.act('ferry', { x: rng.next(), y: rng.next() });
  if (rng.chance(0.2)) { const e = Math.min(river.n - 8, i + 160); sim.act('divert', { x: river.x[i] / 1600, y: river.y[i] / 1000, x2: river.x[e] / 1600, y2: river.y[e] / 1000 }); }
}
