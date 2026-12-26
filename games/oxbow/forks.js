// The Forks: meltwater over loose gravel. Every thread raises its own bed until the water finds a lower one.
import { makeThreads, YEARS } from './threads.js';
import { strands } from './strands.js';
import { DS } from './river.js';
import { route, coarse, CX, CY } from './route.js';
import { MX, NX, NY, NC, CELL } from './valley.js';
import { M, clamp, cellAt } from './field.js';
import { branchName } from './names.js';

const X0 = -70, X1 = MX + 70, AROUND = [0, -1, 1, -NX, NX];
export const girth = (q) => clamp(24 * Math.sqrt(q), 4, 20);

export function makeForks(ctx) {
  const { s, f, rng, valley, give, terrain, emit, note, mean, off, flowIn } = ctx, { rise, veg } = f;
  const net = makeThreads({ girth, rate: 3.4, stiff: 0.16 });
  const front = (y) => s.ice + valley.snout(y); // where the ice ends
  const snout = Float32Array.from({ length: NY }, (_, j) => valley.snout((j + 0.5) * CELL));

  const bed = (t) => { let a = 0, n = 0; for (let i = 0; i < t.r.n; i += 3) if (!t.held[i]) { const c = cellAt(t.r.x[i], t.r.y[i]); if (c >= 0) { a += rise[c]; n++; } } return n ? a / n / M : null; };
  // Downhill across the stream: away from what the water has piled up.
  const push = (x, y, nx, ny) => {
    const a = cellAt(x + nx * 15, y + ny * 15), b = cellAt(x - nx * 15, y - ny * 15);
    if (a < 0 || b < 0) return 0;
    return clamp((rise[b] - rise[a]) / M, -0.5, 0.5) * 1.6 * YEARS * give(x + nx * 8, y + ny * 8);
  };

  function share() { // water goes where the bed is low and the way short
    let floor = 0, w = 0, best = Infinity;
    for (const t of net.list) { t.bed = bed(t); if (t.bed !== null) { floor += t.bed * t.q; w += t.q; } best = Math.min(best, t.r.length); }
    floor /= w || 1;
    let avg = 0, sum = 0;
    for (const t of net.list) { t.lean = 2.2 * t.q - 7 * ((t.bed ?? floor) - floor) - 1.6 * (t.r.length / best - 1); avg += t.lean * t.q; } // the fuller thread scours deeper
    for (const t of net.list) { t.q *= Math.exp(clamp(0.05 * (t.lean - avg) - 0.004, -0.08, 0.05)); t.q = Math.max(t.q, 0.03); sum += t.q; }
    for (const t of net.list) t.q /= sum;
    for (const t of net.list.slice()) {
      if (net.list.length < 4) break;
      const lost = t.q < 0.04;
      if (!lost && t.free > 10) continue;
      if (lost) {
        for (const [a, b] of net.reaches(t, 10)) kit.strand(t.r, a, b, t.w);
        s.count.dried++; flowIn('sunk', 1); emit('dried', { x: t.x ?? 0, y: t.y ?? 0 });
        if (t.name) note(`${t.name} has choked on its own gravel.`);
      }
      net.list.find((o) => o !== t).q += t.q; net.drop(t);
    }
  }

  function step() {
    net.step(give, push);
    for (const t of net.list) { // the ends wander with their neighbours
      const { y } = t.r, n = t.r.n;
      for (const [e, i] of [[0, 9], [n - 1, n - 10]]) y[e] += (y[i] - y[e]) * 0.09;
      for (let g = 0; g < YEARS; g++) { y[1] += (y[0] + y[3] - 2 * y[1]) * 0.1; y[2] += (y[1] + y[3] - 2 * y[2]) * 0.1; y[n - 2] += (y[n - 1] + y[n - 4] - 2 * y[n - 2]) * 0.1; y[n - 3] += (y[n - 2] + y[n - 4] - 2 * y[n - 3]) * 0.1; }
    }
    if (!off.cutoffs) {
      const left = (t, a, b) => { if (b - a > 20) { kit.strand(t.r, a, b, t.w); if (b - a > 32 && t.r.x[a] > 40 && t.r.x[a] < MX - 40) { s.count.cutoffs++; emit('cutoff', { x: t.r.x[a], y: t.r.y[a] }); } } };
      net.necks(left);
      for (let g = 0; g < YEARS; g++) net.chutes(left, 1.42, s.t + g);
    }
    net.bind();
    share();
    net.look();
  }

  // Downhill from a point until the way meets another thread or the edge of the sheet.
  function lead(x, y, drawn) {
    const reach = drawn ? 30 : rng.range(130, 620), goal = new Int32Array(CX * CY).fill(-1);
    for (let j = 0; j < net.m; j++) if (net.gx[j] > x + reach) goal[coarse(net.gx[j], net.gy[j])] = j;
    const step = terrain(16, 0.5, 5, 1.2);
    for (let k = 0; k < net.m; k++) step[coarse(net.gx[k], net.gy[k])] += 3.2;
    const way = route(step, coarse(x, y), (c, cx) => (goal[c] >= 0 && rng.chance(0.6)) || cx === CX - 1);
    if (!way || (!drawn && way.pts.length < 5)) return null;
    const j = goal[way.end], pts = way.pts.filter((p, k) => k > 0 && k % 2 === 1);
    if (j < 0) return { pts: [...pts, [X1, way.pts.at(-1)?.[1] ?? y]], tail: null };
    const tail = net.nearest(net.gx[j], net.gy[j]);
    return { pts: [...pts, [tail.x, tail.y]], tail };
  }

  const kit = strands(net, ctx, { lead, naming: branchName, keep: 21, share, front });

  return {
    ...kit, get length() { return kit.length; }, get moved() { return kit.moved; }, get grew() { return kit.grew; }, girth, front,
    covers: (c) => ((c % NX) + 0.5) * CELL < s.ice + snout[(c / NX) | 0],
    begin() {
      s.ice = 150;
      for (let k = 0; k < 3; k++) {
        const xs = [], ys = [];
        for (let x = X0; x <= X1; x += DS) { const u = clamp(x, 0, MX); xs.push(x); ys.push(valley.top(u) + (valley.bottom(u) - valley.top(u)) * (0.3 + 0.2 * k) + 18 * Math.sin(x / 47 + k * 2) + 10 * Math.sin(x / 21 + k)); }
        net.add(xs, ys, 1 / 3, s.id++, s.t);
      }
      net.bind(0);
    },
    flow() {
      s.ice += clamp(150 - 70 * s.climate - s.ice, -0.25, 0.25);
      if (s.t % YEARS === 0) step();
      for (let k = s.t & 3; k < net.m; k += 4) { // gravel comes to rest
        const c = cellAt(net.gx[k], net.gy[k]);
        if (c < 0) continue;
        const v = 26 * Math.sqrt(net.gq[k]);
        for (let g = 0; g < 5; g++) { const e = c + AROUND[g]; if (e >= 0 && e < NC) rise[e] += (v * (g ? 0.4 : 1) * (1 - rise[e] / M)) | 0; }
      }
      if (!(s.t & 15)) kit.christen();
    },
    // High water leaves the most crowded thread for lower ground, and comes back to the river further down.
    flood(mag) {
      if (off.avulsion || net.list.length >= 13 || !rng.chance(0.75 * (mag - 1))) return;
      let pick = -1, pv = 0;
      for (let k = 0; k < 10; k++) {
        const j = rng.int(net.m), v = net.gq[j] * (0.4 + rng.next());
        if (net.gx[j] > front(net.gy[j]) + 10 && net.gx[j] < MX * 0.86 && v > pv) { pv = v; pick = j; }
      }
      if (pick < 0 || net.gq[pick] * mag < 0.75) return;
      const at = net.nearest(net.gx[pick], net.gy[pick]);
      if (!kit.branch(at, [], 0.03 + 0.2 * net.gq[pick] * rng.next())) return;
      s.count.avulsions++; flowIn('built', 1); emit('fork', { x: at.x, y: at.y });
      if (mag > 2.4) note('High water has cut a new thread across the gravels.');
    },
    perch() {
      let a = 0, n = 0;
      for (let k = 0; k < net.m; k += 3) { const c = cellAt(net.gx[k], net.gy[k]); if (c >= 0) { a += rise[c]; n++; } }
      return a / Math.max(1, n) / M - mean(rise);
    },
    vitals: () => ({ threads: net.list.length }),
    dump: (rough) => net.dump(rough), load: (o) => net.load(o),
  };
}
