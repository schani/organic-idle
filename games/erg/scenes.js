// What is worth looking at just now, and from where.
const N = 256, toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
const pick = (a) => a[Math.floor(Math.random() * a.length)], some = (a, b) => a + (b - a) * Math.random();

export function makeScenes(h, view) {
  let last = [];
  const sunny = (off) => { const s = view.U.uKeyDir.value; return Math.atan2(s.z, s.x) + off; }; // yaw that looks into the light, plus off
  const side = () => sunny(pick([-1, 1]) * some(0.7, 1.5)), into = () => sunny(some(-0.55, 0.55));
  function crest() { // the tallest of a few random points, and which way its edge runs
    const H = view.land.shown; let b = 0, t = -1; for (let i = 0; i < 160; i++) { const k = (Math.random() * N * N) | 0; if (H[k] > t) { t = H[k]; b = k; } }
    for (let k = 0; k < 40; k++) { let m = b; for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const q = (b + d + N * N) % (N * N); if (H[q] > H[m]) m = q; } if (m === b) break; b = m; } return { x: (b % N) + 0.5, z: (b / N | 0) + 0.5 };
  }
  const kinds = {
    caravan(s) { const c = pick(s.caravans.filter((c) => c.n > 5 && c.rest === 0 && c.path.length - c.k > 7)); if (!c) return null; const at = () => { const q = view.things.strings.get(c.id); return q && { x: q.x, z: q.z }; }, o = at(); return o && { ...o, at, secs: 26, yaw: some(0.012, 0.03) * pick([-1, 1]), tilt: 0, zoom: -0.004, eye: { yaw: Math.random() < 0.6 ? into() : side(), tilt: some(0.1, 0.32), dist: some(7, 13) }, say: caravanLine(c), of: c }; },
    road(s) { const c = pick(s.caravans.filter((c) => c.n > 5 && c.rest === 0)); if (!c) return null; return { x: c.x, z: c.y, secs: 24, yaw: some(-0.012, 0.012), tilt: 0, zoom: 0.004, eye: { yaw: side(), tilt: some(0.28, 0.5), dist: some(24, 40) }, say: caravanLine(c) }; },
    town(s) { const t = pick(s.towns.filter((t) => t.pop > 70)); if (!t) return null; return { x: t.x + 0.5, z: t.y + 0.5, secs: 26, yaw: some(0.015, 0.03) * pick([-1, 1]), tilt: 0.0015, zoom: -0.004, eye: { yaw: Math.random() < 0.5 ? into() : side(), tilt: some(0.16, 0.42), dist: some(11, 22) }, say: `${t.name}, ${Math.round(t.pop)} people.` }; },
    crest() { const c = crest(); return { ...c, secs: 22, yaw: some(0.008, 0.02) * pick([-1, 1]), tilt: -0.001, zoom: 0.006, eye: { yaw: pick([into, side])(), tilt: some(0.05, 0.22), dist: some(8, 26) }, say: '' }; },
    sweep() { return { x: Math.random() * N, z: Math.random() * N, secs: 30, yaw: some(0.006, 0.014) * pick([-1, 1]), tilt: 0, zoom: -0.003, dx: some(-0.5, 0.5), dz: some(-0.5, 0.5), eye: { yaw: side(), tilt: some(0.55, 1.1), dist: some(70, 150) }, say: '' }; },
    ruin(s) { const r = pick(s.ruins.filter((r) => r.kind === 'town' && !r.hidden && r.load < 1.2)); if (!r) return null; const y = Math.round((s.t - r.lost) / 60); return { x: r.x + 0.5, z: r.y + 0.5, secs: 24, yaw: some(0.01, 0.025) * pick([-1, 1]), tilt: 0, zoom: -0.003, eye: { yaw: into(), tilt: some(0.12, 0.3), dist: some(8, 16) }, say: `${r.name}, empty these ${y} years.` }; },
    camp(s) { const b = pick(s.bands.filter((b) => !b.moving)); if (!b) return null; return { x: b.x, z: b.y, secs: 24, yaw: some(0.01, 0.03), tilt: 0, zoom: -0.003, eye: { yaw: into(), tilt: some(0.1, 0.25), dist: some(7, 12) }, say: `Herders, with ${Math.round(b.herd)} goats.` }; },
    dig(s) { const c = pick(s.caravans.filter((c) => c.digging)); if (!c) return null; return { x: c.x, z: c.y, secs: 24, yaw: 0.02, tilt: 0, zoom: -0.003, eye: { yaw: side(), tilt: some(0.2, 0.35), dist: some(9, 14) }, say: `Diggers from ${c.homeName} at ${c.to.name}.` }; },
  };
  const GOODS = ['salt', 'dates', 'cloth', 'copper'];
  function caravanLine(c) { return c.kind === 'folk' ? `People of ${c.homeName}, looking for water.` : c.kind === 'dig' ? `Diggers, on their way to ${c.to.name}.` : c.load > 0 ? `${GOODS[c.good][0].toUpperCase() + GOODS[c.good].slice(1)} for ${c.to.name}.` : `Going home to ${c.to.name}, unladen.`; }
  const bag = ['caravan', 'caravan', 'town', 'town', 'crest', 'crest', 'road', 'sweep', 'ruin', 'camp', 'dig'];
  const next = () => {
    const s = h.sim.state; for (let i = 0; i < 20; i++) { const k = pick(bag); if (last.includes(k)) continue; const v = kinds[k](s); if (v) { last = [k, ...last].slice(0, 2); return { ...v, name: k }; } } return { ...kinds.crest(), name: 'crest' };
  };
  next.opening = () => { // a town with a caravan near it, against the light
    const s = h.sim.state, best = s.towns.map((t) => [Math.min(200, t.pop) - 3 * Math.min(40, ...s.caravans.filter((c) => c.n > 5).map((c) => Math.hypot(toward(t.x, c.x), toward(t.y, c.y)))), t]).sort((a, b) => b[0] - a[0])[0]?.[1]; if (!best) return { ...kinds.crest(), name: 'crest' };
    let yaw = 0, top = 1e9; for (let k = -4; k <= 4; k++) { const a = sunny(k * 0.22), c = Math.cos(a), z = Math.sin(a); let up = 0; for (let d = 3; d < 20; d += 1.5) up = Math.max(up, (view.land.height(best.x - c * d, best.y - z * d) - best.floor - 0.8) / d); const v = up + Math.abs(Math.abs(k) - 2) * 0.05; if (v < top) { top = v; yaw = a; } }
    return { x: best.x + 0.5, z: best.y + 0.5, eye: { yaw, tilt: 0.2, dist: 17 } };
  };
  return next;
}
