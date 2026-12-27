// The valley's water: one channel that bends, cuts itself off, and now and then leaves its bed altogether.
import { makeRiver, W, DS, X0, X1 } from './river.js';
import { MX, MY, NX, NC } from './valley.js';
import { route, round, coarse, CX, CY } from './route.js';
import { boatName } from './names.js';
import { M, RIBBONS, RUN, clamp, cellAt, ribX, ribY } from './field.js';

export function makeBends({ s, f, rng, valley, off, give, emit, note, flowIn, addLake, survey, terrain, fresh, has, price, mean }) {
  const { rise } = f, river = makeRiver(), { upland } = valley;

  // Floodwater takes a short way across a point bar if nothing holds it.
  function chute(mag) {
    if (off.cutoffs) return;
    const slack = river.length / (X1 - X0); // a long river falls slowly, and stands higher in flood
    for (let tries = 0; tries < 9; tries++) {
      const i = 6 + rng.int(river.n - 40);
      let best = null;
      for (let j = i + 14; j < Math.min(river.n - 6, i + 64); j++) {
        const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]), q = ((j - i) * DS) / d;
        if (d < 5.5 * W && q > 3.1 && (!best || q > best.q)) best = { j, d, q };
      }
      if (!best) continue;
      let hold = 0, n = 0;
      for (let q = 0.15; q < 0.9; q += 0.15) { hold += 1 - Math.min(1, give(river.x[i] + (river.x[best.j] - river.x[i]) * q, river.y[i] + (river.y[best.j] - river.y[i]) * q)); n++; }
      if (rng.next() < 0.5 * (mag - 1) * (1 - hold / n) * (slack / 2.6) ** 2) { cutoff(i, best.j, 'chute'); return; }
    }
  }

  function lineBetween(i, j) {
    const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]), m = Math.max(1, Math.round(d / DS)), pts = [];
    for (let q = 1; q < m; q++) pts.push([river.x[i] + ((river.x[j] - river.x[i]) * q) / m, river.y[i] + ((river.y[j] - river.y[i]) * q) / m]);
    return pts;
  }

  function cutoff(i, j, cause, pts = lineBetween(i, j)) {
    const before = river.length, arc0 = i * DS;
    if (j - i > 26 && s.t - (s.ribbons.at(-1)?.t ?? -1e9) > 14) stage();
    const lost = river.splice(i, j, pts);
    const gone = before - river.length;
    flowIn('cut', Math.max(0, gone));
    for (const b of s.boats) {
      if (b.u > arc0 && b.u < arc0 + gone && gone > 200 && rng.chance(0.4)) {
        const q = clamp(Math.round((b.u / before) * (lost.x.length)), 1, lost.x.length - 2), m = lost.x.length >> 1;
        s.wrecks.push({ name: b.name, x: lost.x[m] ?? lost.x[q], y: lost.y[m] ?? lost.y[q], t: s.t });
        if (s.wrecks.length > 4) s.wrecks.shift();
        b.dead = true; s.count.wrecks++;
        emit('wreck', { x: lost.x[m], y: lost.y[m], name: b.name });
        note(`The ${b.name} was above the cut, and is there still.`);
      } else if (b.u > arc0) b.u = b.pu = Math.max(0, b.u - gone);
    }
    s.boats = s.boats.filter((b) => !b.dead);
    if (gone > 11 * W) {
      const l = addLake(lost, cause);
      if (l) {
        s.count.cutoffs++; s.lastCut = s.t;
        emit(cause === 'chute' ? 'chute' : cause === 'spade' ? 'spade' : 'cutoff', { x: (lost.x[0] + lost.x.at(-1)) / 2, y: (lost.y[0] + lost.y.at(-1)) / 2, lake: l.id });
        note(cause === 'chute' ? `High water broke across a point. ${l.name} is left behind.` : cause === 'spade' ? `Your cut ran by nightfall. ${l.name} is left behind.` : `A neck gave way. ${l.name} is left behind.`);
      }
    }
    return true;
  }

  function avulse() {
    const p = perch();
    if (!rng.chance(clamp((p - 0.26) * 4, 0, 0.7))) return;
    let i = -1;
    for (let n = 0; n < 12; n++) { const j = 5 + rng.int(river.n - 60); if (river.x[j] > 60 && river.x[j] < 950 && (i < 0 || river.x[j] < river.x[i])) i = j; }
    if (i < 0) return;
    const goal = new Int32Array(CX * CY).fill(-1);
    for (let j = i + 90; j < river.n - 4; j++) if (river.x[j] > river.x[i] + 420 && river.x[j] < MX - 10) goal[coarse(river.x[j], river.y[j])] = j;
    const way = route(terrain(7, 1.5, 2.2, 0.5), coarse(river.x[i], river.y[i]), (c, cx) => (goal[c] >= 0 && rng.chance(0.45)) || cx === CX - 1);
    if (!way) return;
    const pts = way.pts.filter((p, k) => k > 1 && k % 3 === 2);
    let j = goal[way.end];
    if (j < 0) { // leaves by the edge of the sheet
      if (!pts.length) return;
      j = river.n - 2;
      s.out = pts.at(-1)[1];
      pts.push([(MX + X1) / 2, s.out]);
      river.y[river.n - 1] = river.y[river.n - 2] = s.out; river.x[river.n - 2] = X1 - DS;
    }
    newCourse(i, j, pts, 'avulsion');
  }

  function newCourse(i, j, pts, cause) {
    stage();
    const old = { x: Array.from(river.x.subarray(i, j)), y: Array.from(river.y.subarray(i, j)) };
    const even = round([[river.x[i], river.y[i]], ...pts, [river.x[j], river.y[j]]], DS);
    const before = river.length;
    river.splice(i, j, even, 0.8);
    flowIn('cut', Math.max(0, before - river.length));
    s.boats = [];
    // what is left of the old course: a few long lakes
    const span = 75, parts = clamp(Math.round(old.x.length / 110), 1, 4);
    for (let q = 0; q < parts; q++) { const a = Math.round((old.x.length * (q + 0.5)) / parts) - (span >> 1); if (a >= 0 && a + span < old.x.length) addLake({ x: old.x.slice(a, a + span), y: old.y.slice(a, a + span) }, cause); }
    s.count.avulsions++; s.lastCut = s.t;
    survey();
    emit(cause, { x: river.x[i], y: river.y[i] });
    note(cause === 'avulsion' ? 'The river left its bed for lower ground. The old course is a string of lakes.' : 'The river has taken the line you drew.');
  }

  function flow() {
    s.ph += 0.021 + 0.012 * rng.gauss();
    s.yc += 0.45 * rng.gauss() + (valley.axis(0) - s.yc) * 0.0006;
    const n = river.n;
    river.y[0] = s.yc + 46 * Math.sin(s.ph);
    river.y[1] += (river.y[0] - river.y[1]) * 0.12; river.y[2] += (river.y[1] - river.y[2]) * 0.12;
    s.out += clamp(river.y[n - 14] - s.out, -0.4, 0.4);
    s.out = clamp(s.out, valley.top(MX) + 40, valley.bottom(MX) - 40);
    river.y[n - 1] += (s.out - river.y[n - 1]) * 0.05; river.y[n - 2] += (river.y[n - 1] - river.y[n - 2]) * 0.12;
    river.step(give, !off.curvature);
    if (!off.cutoffs && !(s.t & 3)) {
      let nk;
      for (let g = 0; g < 6 && (nk = river.neck(1.12 * W, 8)); g++) cutoff(nk[0], nk[1], 'neck');
    }
      }

  function packets() {
    const ports = s.towns.filter((t) => t.near < 5 * W && t.pop > 40);
    if (s.boats.length < Math.min(5, ports.length >> 1) && rng.chance(0.02)) {
      const p = rng.pick(ports), u = river.nearest(p.x, p.y).i * (river.length / river.n);
      s.boats.push({ id: s.id++, name: fresh(boatName, s.boats.concat(s.wrecks)), u, pu: u, to: 0, born: s.t, trips: 0 });
    }
    for (const b of s.boats) {
      b.pu = b.u;
      let to = s.towns.find((t) => t.id === b.to);
      if (!to || to.near > 5 * W) { if (!ports.length) continue; to = rng.pick(ports); b.to = to.id; }
      if (b.wait > 0) { b.wait--; continue; }
      const goal = river.nearest(to.x, to.y).i * (river.length / river.n), d = goal - b.u;
      b.u += clamp(d, -15, 22);
      if (Math.abs(d) < 22) { to.trade += 0.42; to.pop += 0.4; b.trips++; b.wait = 3; b.to = 0; }
    }
  }

  // What a cut from here to there would do; the same answer serves the preview and the deed.
  function planCut(x, y, x2, y2) {
    const a = river.nearest(x, y), b = river.nearest(x2, y2);
    if (a.d > 34 || b.d > 34) return { ok: false, why: 'Begin and end on the river.' };
    const i = Math.min(a.i, b.i), j = Math.max(a.i, b.i), d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]);
    const plan = { i, j, d, ax: river.x[i], ay: river.y[i], bx: river.x[j], by: river.y[j], saved: (j - i) * DS - d, ok: true };
    if (j - i < 14 || (j - i) * DS < 2.2 * d) return { ...plan, ok: false, why: 'Too little loop to cut.' };
    if (d > 11 * W) return { ...plan, ok: false, why: 'Too far to dig.' };
    if (i < 5 || j > river.n - 6) return { ...plan, ok: false, why: 'Off the sheet.' };
    for (const [px, py] of lineBetween(i, j)) if (valley.rock(px, py) > 0.6) return { ...plan, ok: false, why: 'Rock.' };
    plan.cost = price.cut() * (0.5 + d / 60);
    return plan;
  }

  function unloop() {
    for (let i = 6; i < river.n - 30; i++) for (let j = Math.min(river.n - 6, i + 220); j > i + 16; j--) {
      const d = Math.hypot(river.x[j] - river.x[i], river.y[j] - river.y[i]);
      if ((j - i) * DS < 1.3 * d || lineBetween(i, j).some(([x, y]) => valley.rock(x, y) > 0.6)) continue;
      cutoff(i, j, 'shock');
      return true;
    }
    return false;
  }

  function planLine(raw) {
    if (!Array.isArray(raw) || raw.length < 2 || !raw.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return { ok: false, why: '' };
    let pts = raw.slice(0, 200).map(([x, y]) => [x * MX, y * MY]);
    const a = river.nearest(...pts[0]), b = river.nearest(...pts.at(-1));
    if (a.d > 40 || b.d > 40) return { ok: false, why: 'Begin and end on the river.' };
    if (a.i > b.i) pts = pts.reverse();
    const i = Math.min(a.i, b.i), j = Math.max(a.i, b.i);
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (i < 5 || j > river.n - 6 || j - i < 12) return { ok: false, why: 'The line must rejoin the river lower down.' };
    if (len < 60) return { ok: false, why: 'Longer.' };
    for (const [x, y] of pts) if (valley.rock(x, y) > 0.6 || x < 5 || x > MX - 5) return { ok: false, why: 'Rock.' };
    return { ok: true, i, j, pts: pts.slice(1, -1), len, cost: price.divert() * (0.4 + len / 700) };
  }

  // The loop a node belongs to: the pair of points round it with the most river for the least ground.
  function bend(i, reach = 100) {
    const { x, y } = river;
    let best = null;
    for (let a = Math.max(1, i - reach); a < i - 4; a += 2) for (let b = i + 5; b < Math.min(river.n - 1, i + reach); b += 2) {
      if (b - a > reach) break;
      const dx = x[b] - x[a], dy = y[b] - y[a];
      if (best && Math.sqrt(dx * dx + dy * dy) > ((b - a) * DS) / best.q - W + 1e-6) continue; // too far apart to be better; the exact measure is slow
      const d = Math.hypot(dx, dy), q = ((b - a) * DS) / (d + W);
      if (!best || q > best.q) best = { a, b, d, q };
    }
    if (best) {
      const { a, b, d } = best;
      best.arc = (b - a) * DS;
      best.closing = Math.hypot(river.ox[b] - river.ox[a], river.oy[b] - river.oy[a]) - d;
    }
    return best;
  }

  function bedHeight() {
    let a = 0, n = 0;
    for (let i = 0; i < river.n; i += 3) { const c = cellAt(river.x[i], river.y[i]); if (c >= 0) { a += rise[c]; n++; } }
    return a / Math.max(1, n) / M;
  }

  // The bed stands above the plain: in a flood the river may leave for lower ground.
  function perch() {
    let b = 0;
    for (let c = 5; c < NC; c += 37) if (!upland[c]) b += rise[c];
    return bedHeight() - (b * 37) / valley.floor / M;
  }

  function stage() { // record the present course as a ribbon
    const p = [];
    let lx = -1e9, ly = 0;
    for (let i = 0; i < river.n; i++) {
      const x = river.x[i], y = river.y[i];
      if (x < -45 || x > MX + 45) { if (p.length && x > MX) break; continue; }
      if ((x - lx) ** 2 + (y - ly) ** 2 < 150 && i < river.n - 1) continue;
      p.push(ribX(x), ribY(y)); lx = x; ly = y;
    }
    s.ribbons.push({ t: s.t, k: s.stage++, p: Uint16Array.from(p) });
    if (s.ribbons.length > RIBBONS) s.ribbons.splice(spare(), 1);
  }

  // Old courses are kept in runs of six, so they still nest as scroll bars; the gaps between runs grow with age.
  function spare() {
    const runs = [], old = s.ribbons.length - 18;
    for (let i = 0; i < old; i++) { const g = (s.ribbons[i].k / RUN) | 0, r = runs.at(-1); if (r?.g === g) r.n++; else runs.push({ g, i, n: 1, t: s.ribbons[i].t }); }
    if (((s.ribbons[old].k / RUN) | 0) === runs.at(-1).g) runs.pop();
    let best = runs[0], low = Infinity;
    for (let q = 0; q < runs.length; q++) {
      const to = runs[q + 1]?.t ?? s.ribbons[old].t, from = runs[q - 1]?.t ?? 2 * runs[q].t - to;
      const v = runs[q].n < RUN ? runs[q].n / 1e6 : (to - from) / (s.t - runs[q].t + 90);
      if (v < low) { low = v; best = runs[q]; }
    }
    return best.i;
  }

  // What follows high water.
  function flood(mag) {
    // Bare ground washes into the river: the less wood, the faster the bed and its banks climb.
    const wash = 1250 * (1 - mean(f.veg)) ** 2, lift = (c, k) => { if (c >= 0 && c < NC) rise[c] += (k * wash * (1 - rise[c] / M)) | 0; };
    for (let i = 0; i < river.n; i += 2) { const c = cellAt(river.x[i], river.y[i]); if (c >= 0) { lift(c, 1); lift(c - 1, 0.5); lift(c + 1, 0.5); lift(c - NX, 0.5); lift(c + NX, 0.5); } }
  }
  function burst(mag) { chute(mag); if (!off.avulsion && mag > 1.8 && (s.t <= 0 || s.t > 130)) avulse(); }

  return {
    river, flow, stage, flood, burst, perch, bend, unloop, planCut, planLine, packets, neck: 13,
    begin() {
      s.yc = valley.axis(0); s.out = valley.axis(MX);
      const xs = [], ys = [];
      for (let x = X0; x <= X1; x += DS) { xs.push(x); ys.push(valley.axis(clamp(x, 0, MX)) + 22 * Math.sin(x / 41 + s.seed) + 15 * Math.sin(x / 23.3)); }
      river.set(xs, ys);
    },
    cut: (p) => cutoff(p.i, p.j, 'spade'),
    divert: (p) => { newCourse(p.i, p.j, p.pts, 'diversion'); return true; },
    each(fn) { for (let i = 0; i < river.n; i++) fn(river.x[i], river.y[i], 1); },
    near(x, y) {
      const n = river.nearest(x, y), i = clamp(n.i, 1, river.n - 2), tx = river.x[i + 1] - river.x[i - 1], ty = river.y[i + 1] - river.y[i - 1], l = Math.hypot(tx, ty) || 1;
      return { i, d: n.d, x: river.x[i], y: river.y[i], tx: tx / l, ty: ty / l, w: W, q: 1 };
    },
    get length() { return river.length / (X1 - X0); },
    get moved() { return river.moved; }, get grew() { return river.grew; },
    covers: () => false, streams: () => [],
    dump: (rough) => river.dump(rough), load: (o) => river.load(o),
  };
}
