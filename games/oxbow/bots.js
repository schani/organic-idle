// Players for the bench. They look, but touch the world only through act().
const MX = 1600, MY = 1000;
const at = (q, extra) => ({ x: q.x / MX, y: q.y / MY, ...extra });
const line = (x, y, x2, y2) => ({ x: x / MX, y: y / MY, x2: x2 / MX, y2: y2 / MY });
const across = (n, dx, dy) => { const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

// Somewhere on the water.
function spot(sim, rng) { let p = null; for (let k = 0; k < 6 && !p; k++) { const n = sim.near(60 + rng.next() * (MX - 120), 60 + rng.next() * (MY - 120)); if (n.x > 40 && n.x < MX - 40 && n.y > 30 && n.y < MY - 30) p = n; } return p; }
function dig(sim, rng) {
  const { river, W } = sim;
  if (river) { const b = sim.bend(20 + rng.int(river.n - 40)); return b && b.q > 3 && b.d < 9 * W ? line(river.x[b.a], river.y[b.a], river.x[b.b], river.y[b.b]) : null; }
  const n = spot(sim, rng), side = rng.chance(0.5) ? 1 : -1;
  return n && line(n.x, n.y, n.x + (n.tx * 0.5 - n.ty * side) * 90, n.y + (n.ty * 0.5 + n.tx * side) * 90);
}
function draw(sim, rng) {
  const { river } = sim, bow = rng.range(-0.12, 0.12), steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
  if (river) {
    const i = (river.n * (0.25 + 0.3 * rng.next())) | 0, j = Math.min(river.n - 8, i + 150 + rng.int(80));
    const ax = river.x[i] / MX, ay = river.y[i] / MY, bx = river.x[j] / MX, by = river.y[j] / MY;
    return { pts: steps.map((f) => [ax + (bx - ax) * f, ay + (by - ay) * f + bow * Math.sin(Math.PI * f)]) };
  }
  const n = spot(sim, rng), len = 0.15 + 0.2 * rng.next(), tilt = rng.range(-0.8, 0.8);
  return n && { pts: steps.map((f) => [n.x / MX + len * f, n.y / MY + tilt * len * f + 0.5 * bow * Math.sin(Math.PI * f)]) };
}

export function greedy(sim, rng) {
  const { s } = sim;
  for (const a of sim.actions()) if (a.ready && a.id.startsWith('unlock:')) sim.act(a.id);
  sim.act('engrave');
  if (s.want && s.t - s.want.t > 700) sim.act('decline');
  const q = sim.unknown()[0];
  if (q) sim.act('name', at(q));
  const y = sim.yields(), income = y.lakes + y.towns + y.course + y.plates, by = s.want?.by ?? [], hold = ['winding', 'loop', 'gathered'].includes(s.want?.kind);
  // about a third of the income goes on tools, the rest on the legend; more on what the atlas has asked for
  const cheap = (id, share = 0.3) => { const a = sim.actions().find((b) => b.id === id); return a && a.ready && rng.chance(((by.includes(id) ? 1 : 0.6 * share) * 0.33 * 5 * income) / a.cost); };
  if (cheap('willow')) { // hold the bank under a threatened town, or anywhere
    const t = s.towns.find((t) => t.near < 45), n = t ? sim.near(t.x, t.y) : spot(sim, rng);
    if (n) { const [ux, uy] = t ? across(n, t.x - n.x, t.y - n.y) : [-n.ty, n.tx], bx = n.x + ux * 20, by = n.y + uy * 20; sim.act('willow', line(bx - uy * 40, by + ux * 40, bx + uy * 40, by - ux * 40)); }
  }
  if (cheap('ferry', 0.2)) {
    let best = null, bv = 0.2;
    for (let k = 0; k < 30; k++) { const x = rng.next() * MX, y = rng.next() * MY, v = sim.siteScore(x, y); if (v > bv) { bv = v; best = { x, y }; } }
    if (best) sim.act('ferry', at(best));
  }
  if (!hold && cheap('cut')) { const c = dig(sim, rng); if (c) sim.act('cut', c); }
  if (cheap('levee', 0.1)) { const n = spot(sim, rng); if (n) sim.act('levee', line(n.x - n.ty * 21 - n.tx * 50, n.y + n.tx * 21 - n.ty * 50, n.x - n.ty * 21 + n.tx * 50, n.y + n.tx * 21 + n.ty * 50)); }
  const lake = s.lakes.length ? rng.pick(s.lakes) : null;
  if (lake && s.lakes.filter((l) => l.beaver).length < 3 && cheap('beaver', 1)) sim.act('beaver', at(lake));
  if (lake && lake.fill > 0.5 && cheap('sluice', 1)) sim.act('sluice', at(lake));
  if (cheap('bridge', 1)) { const n = spot(sim, rng); if (n) sim.act('bridge', at(n)); }
  if (!hold && cheap('divert', 0.6)) { const d = draw(sim, rng); if (d) sim.act('divert', d); }
  if (cheap('grove', 1)) sim.act('grove', { x: rng.next(), y: rng.next() });
}

export function griefer(sim, rng) {
  for (const a of sim.actions()) if (a.ready && a.id.startsWith('unlock:') && rng.chance(0.2)) sim.act(a.id);
  for (let k = 0; k < 6; k++) { const c = dig(sim, rng); if (c) sim.act('cut', c); }
  const n = spot(sim, rng), side = rng.chance(0.5) ? 22 : -22;
  if (!n) return;
  sim.act(rng.chance(0.5) ? 'levee' : 'willow', line(n.x + side, n.y, n.x + side, n.y + 90));
  sim.act('bridge', at(n));
  sim.act('ferry', { x: rng.next(), y: rng.next() });
  if (rng.chance(0.2)) { const d = draw(sim, rng); if (d) sim.act('divert', d); }
}
