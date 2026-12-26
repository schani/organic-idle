// What the two many-threaded sheets share: names, old beds, soundings and the opening of new ones.
import { DS } from './river.js';
import { MX, MY } from './valley.js';
import { round } from './route.js';
import { RIBBONS, ribX, ribY } from './field.js';

export function strands(net, { s, valley, note, emit, addLake, fresh, price }, { lead, naming, keep, share, front }) {
  function ribbon(r, a, b, w) {
    const p = [];
    let lx = -1e9, ly = 0;
    for (let i = a; i <= b; i++) {
      const x = r.x[i], y = r.y[i];
      if (x < -45 || x > MX + 45 || ((x - lx) ** 2 + (y - ly) ** 2 < 150 && i < b)) continue;
      p.push(ribX(x), ribY(y)); lx = x; ly = y;
    }
    if (p.length < 10) return;
    s.ribbons.push({ t: s.t, k: s.stage++, w: Math.round(w * 10) / 10, p: Uint16Array.from(p) });
    if (s.ribbons.length > RIBBONS) s.ribbons.shift();
  }
  // From a place on a thread, along the points drawn, then on by itself.
  function branch(at, via, q) {
    const from = via.at(-1) ?? [at.x, at.y], way = lead(from[0], from[1], via.length > 0);
    if (!way) return null;
    const { t, i } = at, xs = [], ys = [];
    for (let k = 0; k <= i; k++) { xs.push(t.r.x[k]); ys.push(t.r.y[k]); }
    for (const [a, b] of round([[at.x, at.y], ...via, ...way.pts], DS)) { xs.push(a); ys.push(b); }
    if (xs.length - i < 8) return null;
    if (way.tail) for (let k = way.tail.i; k < way.tail.t.r.n; k++) { xs.push(way.tail.t.r.x[k]); ys.push(way.tail.t.r.y[k]); }
    if (xs.length > 860) return null;
    const take = Math.min(0.7 * t.q, q);
    t.q -= take;
    const made = net.add(xs, ys, take, s.id++, s.t);
    net.look();
    return made;
  }
  function plan(pts, dear, longest) {
    const at = net.nearest(...pts[0]);
    if (!at || at.d > 34) return { ok: false, why: 'Begin on the water.' };
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    const end = pts.at(-1), out = { at, pts: pts.slice(1), len, ax: at.x, ay: at.y, bx: end[0], by: end[1] };
    if (len < 40) return { ...out, ok: false, why: 'Longer.' };
    if (len > longest) return { ...out, ok: false, why: 'Too far to dig.' };
    if (net.list.length >= 14) return { ...out, ok: false, why: 'The water is spread too thin already.' };
    for (const [x, y] of pts.slice(1)) if (valley.rock(x, y) > 0.6 || x < 5 || x > MX - 5 || y < 5 || y > MY - 5) return { ...out, ok: false, why: 'Rock.' };
    return { ...out, ok: true, cost: dear * (0.4 + len / 300) };
  }
  const open = (p, q, cause) => {
    const t = branch(p.at, p.pts, q);
    if (!t) return false;
    t.made = s.t;
    emit(cause, { x: p.ax, y: p.ay });
    note(cause === 'spade' ? 'The water is through your cut.' : 'The river has taken the line you drew.');
    return true;
  };

  return {
    net, share, ribbon, branch,
    // a reach the water has left: a ribbon on the map, and sometimes a pool
    strand(r, a, b, w) {
      ribbon(r, a, b, w);
      if (b - a > keep) addLake({ x: Array.from(r.x.subarray(a, b + 1)), y: Array.from(r.y.subarray(a, b + 1)) }, 'shift', w);
    },
    stage() { // in turn, one thread at a time
      const t = net.list[s.stage % net.list.length];
      const best = net.reaches(t, 14).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
      if (best) ribbon(t.r, best[0], best[1], t.w); else s.stage++;
    },
    christen() {
      for (const t of net.list) {
        const best = net.reaches(t, 16).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
        if (!best) continue;
        if (!t.name) { if (s.t - t.born < 150 || t.q < 0.06) continue; t.name = fresh(naming, net.list); t.known = s.t <= 0; }
        const p = [], step = Math.max(1, Math.ceil((best[1] - best[0]) / 40));
        for (let i = best[0]; i <= best[1]; i += step) if (t.r.x[i] > 6 && t.r.x[i] < MX - 6 && !(front && t.r.x[i] < front(t.r.y[i]) + 12)) p.push(Math.round(t.r.x[i]), Math.round(t.r.y[i]));
        if (p.length < 12) continue;
        const m = (p.length >> 2) << 1;
        t.p = p; t.x = p[m]; t.y = p[m + 1];
      }
    },
    // the larger threads as they run today, for a plate
    portrait() {
      const out = [];
      for (const t of net.list) for (const [a, b] of net.reaches(t, 8)) {
        const p = [], step = Math.max(2, Math.ceil((b - a) / 26));
        for (let i = Math.max(0, a - 1); i < b + 1; i += step) p.push(ribX(t.r.x[i]), ribY(t.r.y[i]));
        const e = Math.min(t.r.n - 1, b + 1); p.push(ribX(t.r.x[e]), ribY(t.r.y[e]));
        out.push({ k: -1, w: Math.round(t.w), p });
      }
      return out.sort((a, b) => b.w * b.p.length - a.w * a.p.length).slice(0, 18);
    },
    streams: () => net.list.filter((t) => t.name && t.p),
    planCut: (x, y, x2, y2) => plan([[x, y], [x2, y2]], price.cut(), 150),
    planLine(raw) {
      if (!Array.isArray(raw) || raw.length < 2 || !raw.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return { ok: false, why: '' };
      return plan(raw.slice(0, 200).map(([x, y]) => [x * MX, y * MY]), price.divert() / 2, 900);
    },
    cut: (p) => open(p, 0.14, 'spade'), divert: (p) => open(p, 0.34, 'diversion'),
    each(fn) { for (let k = 0; k < net.m; k++) fn(net.gx[k], net.gy[k], net.gq[k]); },
    near(x, y) {
      const n = net.nearest(x, y), { r } = n.t, i = Math.max(1, Math.min(r.n - 2, n.i)), tx = r.x[i + 1] - r.x[i - 1], ty = r.y[i + 1] - r.y[i - 1], l = Math.hypot(tx, ty) || 1;
      return { ...n, tx: tx / l, ty: ty / l, w: n.t.w };
    },
    get length() { return net.length / (MX + 140); },
    get moved() { return net.moved; }, get grew() { return 0; },
    packets() {}, burst() {},
    unloop() { for (const t of net.list.slice(2)) net.drop(t); let q = 0; for (const t of net.list) q += t.q; for (const t of net.list) t.q /= q; net.look(); return false; },
  };
}
