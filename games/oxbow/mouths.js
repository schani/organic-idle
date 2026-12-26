// The Mouths: passes build land out into the sea. A longer pass runs flatter, so high water finds a shorter way;
// ground the river no longer feeds sinks, and the sea has it back.
import { makeThreads, YEARS } from './threads.js';
import { DS } from './river.js';
import { strands } from './strands.js';
import { route, coarse, CX, CY } from './route.js';
import { MX, NX, NC, CELL } from './valley.js';
import { M, clamp, cellAt } from './field.js';
import { passName } from './names.js';

const X0 = -70, AROUND = [0, -1, 1, -NX, NX];
export const SEA = 1400;                     // height of the tide, in field units
export const girth = (q) => clamp(21 * Math.sqrt(q), 3.6, 19);

export function makeMouths(ctx) {
  const { s, f, rng, valley, give, terrain, emit, note, off, flowIn } = ctx, { rise, veg, willow, levee, dist } = f;
  const net = makeThreads({ girth, rate: 1.5, stiff: 0.08 });
  const keel = new Float32Array(NC); // where the ground would lie if the river had never come
  for (let c = 0; c < NC; c++) { const x = (c % NX + 0.5) * CELL, y = (((c / NX) | 0) + 0.5) * CELL, out = x - valley.coast(y); keel[c] = out < 0 ? SEA + 420 : Math.max(100, SEA - 70 - out * 0.95); }
  const isSea = (c) => rise[c] < SEA;
  const landShare = () => { let n = 0; for (let c = 0; c < NC; c += 3) n += rise[c] >= SEA; return (3 * n) / NC; };
  const tip = (t) => { const n = t.r.n - 1; return [t.r.x[n], t.r.y[n]]; };

  function share() { // a short pass is a steep one
    let best = Infinity, avg = 0, sum = 0;
    for (const t of net.list) best = Math.min(best, t.r.length);
    for (const t of net.list) { t.lean = 1.5 * t.q - 2.6 * (t.r.length / best - 1); avg += t.lean * t.q; }
    const strife = 0.0033 * net.list.length; // the more mouths, the harder they take from each other
    for (const t of net.list) { t.q *= Math.exp(clamp(strife * (t.lean - avg) - 0.0012, -0.05, 0.03)); t.q = Math.max(t.q, 0.03); sum += t.q; }
    for (const t of net.list) t.q /= sum;
    for (const t of net.list.slice()) {
      if (net.list.length < 4) break;
      const lost = t.q < 0.04;
      if (!lost && t.free > 6) continue;
      if (lost) {
        for (const [a, b] of net.reaches(t, 10)) kit.strand(t.r, a, b, t.w);
        s.count.dried++; emit('dried', { x: tip(t)[0], y: tip(t)[1] });
        if (t.name) note(`${t.name} has silted shut. The sea will have its land.`);
      }
      net.list.find((o) => o !== t).q += t.q; net.drop(t);
    }
  }

  // What a pass carries comes to rest where it meets still water; the pass then runs on across it.
  function build() {
    let laid = 0;
    const spare = clamp(1 + 6 * (0.55 - landShare()), 0.4, 1.7); // a wide plain keeps the silt; little is left for the tips
    for (const t of net.list) {
      const { r } = t, n = r.n - 1, x = r.x[n], y = r.y[n];
      let load = 750 * YEARS * t.q * (s.load ?? 1) * spare;
      const hx = x - r.x[n - 6], hy = y - r.y[n - 6], l = Math.hypot(hx, hy) || 1, ux = hx / l, uy = hy / l;
      for (let k = 0; k < 9 && load > 1; k++) {
        const a = rng.range(-1.25, 1.25), d = rng.range(4, 30), c = cellAt(x + (ux * Math.cos(a) - uy * Math.sin(a)) * d, y + (uy * Math.cos(a) + ux * Math.sin(a)) * d);
        if (c < 0 || rise[c] > SEA + 160) continue;
        const v = Math.min(load, 150, SEA + 170 - rise[c]) | 0;
        rise[c] += v; load -= v; laid += v;
      }
      const c = cellAt(x + ux * 10, y + uy * 10);
      if (c >= 0 && rise[c] > SEA - 90 && x < MX - 60) { // run on, towards the deepest water ahead
        let bx = 0, by = 0, bv = -1e9;
        for (let k = -3; k <= 3; k++) { const a = k * 0.21, px = ux * Math.cos(a) - uy * Math.sin(a), py = uy * Math.cos(a) + ux * Math.sin(a); let v = 0.5 * rng.next() - 0.12 * Math.abs(k); for (const d of [20, 38, 60]) { const e = cellAt(x + px * d, y + py * d); v -= e < 0 ? 2 : clamp((rise[e] - SEA) / 700, -0.6, 0.6) + (dist[e] < 26 && d > 30 ? 0.35 : 0); } if (v > bv) { bv = v; bx = px; by = py; } }
        r.grow(x + bx * DS, y + by * DS);
      }
    }
    flowIn('built', laid / M);
  }

  // The ground settles; the sea works at every open edge.
  function sink() {
    let gone = 0;
    for (let c = s.t & 31; c < NC; c += 32) {
      const was = rise[c], over = was - keel[c];
      if (over > 0) rise[c] -= Math.min(over, Math.floor((over * 32) / 3000 + rng.next()));
      else if (over < 0) rise[c] += Math.min(-over, Math.floor(6 * rng.next()));
      if (rise[c] >= SEA - 30 && rise[c] <= SEA + 500) {
        const x = c % NX;
        let open = 0;
        if (x > 0 && rise[c - 1] < SEA - 60) open++;
        if (x < NX - 1 && rise[c + 1] < SEA - 60) open++;
        if (c >= NX && rise[c - NX] < SEA - 60) open++;
        if (c < NC - NX && rise[c + NX] < SEA - 60) open++;
        if (open) rise[c] -= (open * 4 * (1 - 0.7 * veg[c] / M) * (1 - 0.8 * willow[c] / M) * (1 - 0.7 * levee[c] / M) + rng.next()) | 0;
      }
      gone += was - rise[c];
    }
    flowIn('sunk', Math.max(0, gone) / M);
  }

  // The shortest way from a point to open water.
  function lead(x, y, drawn) {
    const step = terrain(4, 0.5, 6, 0.5);
    for (let k = 0; k < net.m; k++) step[coarse(net.gx[k], net.gy[k])] += 5;
    const src = coarse(x, y), way = route(step, src, (c, cx) => { const g = ((c / CX) | 0) * 2 * NX + cx * 2; return rise[g] < SEA - 20 && (dist[g] > 45 || (drawn && c === src)); });
    if (!way || (!drawn && way.pts.length < 3)) return null;
    return { pts: way.pts.length ? [...way.pts.filter((p, k) => k % 2 === 1), way.pts.at(-1)] : [], tail: null };
  }

  const kit = strands(net, ctx, { lead, naming: passName, keep: 24, share });

  return {
    ...kit, get length() { return kit.length; }, get moved() { return kit.moved; }, get grew() { return kit.grew; }, girth, tip,
    covers: isSea,
    begin() {
      for (let c = 0; c < NC; c++) rise[c] = keel[c];
      const xs = [], ys = [], y0 = valley.axis(0);
      for (let x = X0; x < valley.coast(y0) + 20; x += DS) { xs.push(x); ys.push(y0 + 12 * Math.sin(x / 50) + 7 * Math.sin(x / 23)); }
      net.add(xs, ys, 1, s.id++, s.t);
      net.bind(0);
    },
    flow() {
      if (s.t % YEARS === 0) {
        net.step(give, null);
        if (!off.cutoffs) net.necks((t, a, b) => { if (b - a > 14) { kit.strand(t.r, a, b, t.w); s.count.cutoffs++; emit('cutoff', { x: t.r.x[a], y: t.r.y[a] }); } });
        net.bind();
        build(); share();
        net.look();
      }
      for (let k = s.t & 7; k < net.m; k += 8) { // and drops its coarse silt along the banks
        const c = cellAt(net.gx[k], net.gy[k]), v = 34 * Math.sqrt(net.gq[k]);
        if (c > NX && c < NC - NX) for (let g = 0; g < 5; g++) { const e = c + AROUND[g]; if (rise[e] < SEA + (g ? 120 : 60)) rise[e] += v * (g ? 0.7 : 1); }
      }
      sink();
      if (!(s.t & 15)) kit.christen();
    },
    // High water breaks through the bank of the fullest pass and runs the short way to the sea.
    flood(mag) {
      if (off.avulsion || net.list.length >= 11 || !rng.chance(0.55 * (mag - 1))) return;
      let pick = -1, pv = 0;
      for (let k = 0; k < 10; k++) {
        const j = rng.int(net.m), v = net.gq[j] * (0.4 + rng.next()), c = cellAt(net.gx[j], net.gy[j]);
        if (net.gx[j] > 60 && c >= 0 && !isSea(c) && levee[c] < 900 && v > pv) { pv = v; pick = j; }
      }
      if (pick < 0 || net.gq[pick] * mag < 0.6) return;
      const at = net.nearest(net.gx[pick], net.gy[pick]);
      if (!kit.branch(at, [], 0.05 + 0.3 * net.gq[pick] * rng.next())) return;
      s.count.avulsions++; emit('crevasse', { x: at.x, y: at.y }); note('The bank has gone. A new pass runs for the sea.');
    },
    perch() { let b = 0, m = 0; for (let c = 1; c < NC; c += 7) if (!isSea(c)) { b += rise[c] - SEA; m++; } return b / Math.max(1, m) / M; }, // the land's height above the tide
    vitals: () => ({ land: landShare() }),
    dump: (rough) => net.dump(rough), load: (o) => net.load(o),
  };
}
