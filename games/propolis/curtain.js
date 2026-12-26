// Life in the open: no walls, so the bees are the wall. A bee who sees her neighbour flip flips too,
// then must rest: the hanging curtain is an excitable sheet, and waves run over it. Hornets hunt along it.
import { N, W, PX, PY, SPAN_X, SPAN_Y } from './lands.js';

export const REST = 5;           // seconds before a bee can flip again
const SUB = 5;                   // rings a wave crosses in one tick
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function makeCurtain({ s, wt, bees, who, crowd, geo, rng, die, say, DT }) {
  const { OPEN, NB } = geo, { crop, st, kind } = bees, rnd = rng.next;
  s.hornets ??= []; s.prey ??= 0.4; s.flips ??= 0; s.front ??= []; s.wave ??= 0; s.big ??= 500; s.taken ??= 0; s.gust ??= 0; s.shim ??= 1000; let was = s.flips;
  const hop = () => clamp(0.40 + 0.20 * (s.genes.bold - 1), 0.2, 0.62) * (1 - 0.75 * Math.min(1, s.smoke * 1.4));

  function flip(c, at) {
    wt[c] = at; s.wave++; s.flips++;
    const i = who[c]; if (i >= 0 && kind[i] === 0) crop[i] = Math.max(0, crop[i] - 0.004);
  }
  const ready = (c, now) => OPEN[c] && crowd[c] > 0.24 && now - wt[c] > REST;
  function spread() {
    const p = hop();
    for (let k = 0; k < SUB && s.front.length; k++) {
      const now = s.t + (k + 1) * DT / SUB, next = [];
      for (const c of s.front) for (let e = 0; e < 6; e++) { const n = NB[c * 6 + e]; if (ready(n, now) && rnd() < p * Math.min(1.25, 0.45 + crowd[n])) { flip(n, now); next.push(n); } }
      s.front = next;
    }
    if (!s.front.length && s.wave) { if (s.wave > s.big * 1.03) { s.big = s.wave; say('shimmer', { n: s.wave }); } s.wave = 0; }
  }
  function startle(x, y, r, p) {
    for (let c = W; c < N - W; c++) { const dx = PX[c] - x, dy = PY[c] - y; if (dx * dx + dy * dy < r * r && ready(c, s.t) && rnd() < p) { flip(c, s.t); s.front.push(c); } }
  }
  const spot = () => { let c; do c = rng.int(N); while (!OPEN[c]); return [PX[c], PY[c]]; };

  function hornets(p) {
    const fly = s.air > 10 && s.rain < 0.35, ripe = clamp(1.25 - Math.abs(p - 0.60) / 0.26, 0.16, 1); // their nests are largest in autumn
    s.prey += (0.25 + 0.5 * ripe - s.prey) * 0.00025;
    if (fly && s.hornets.length < 6 && rnd() < 0.04 * (0.25 + s.prey) * ripe) {
      const side = rnd() < 0.5 ? -3 : SPAN_X + 3, [tx, ty] = spot();
      s.hornets.push({ x: side, y: rng.range(4, SPAN_Y), tx, ty, fear: 0, t: 0, gone: 0, id: s.serial++ });
      if (!s.flags.yhornet) { s.flags.yhornet = 1; say('hornet', {}); }
    }
    for (let k = s.hornets.length - 1; k >= 0; k--) {
      const h = s.hornets[k]; h.t += DT;
      if (h.gone) { h.x += h.vx; h.y += h.vy; if (h.x < -5 || h.x > SPAN_X + 5 || h.y < -5) s.hornets.splice(k, 1); continue; }
      const d = Math.hypot(h.tx - h.x, h.ty - h.y), v = Math.min(1.1, d * 0.4) / (d || 1); h.x += (h.tx - h.x) * v + 0.12 * rng.gauss(); h.y += (h.ty - h.y) * v + 0.12 * rng.gauss();
      if (d < 1 && rnd() < 0.05) [h.tx, h.ty] = spot();
      // she sees the ground light up under her
      let lit = 0, near = -1, still = 0;
      const c0 = Math.round(h.y / 0.866) * W + W + Math.round(h.x);
      for (let r = -3; r <= 3; r++) for (let q = -3; q <= 3; q++) { const c = c0 + r * W + q; if (c < 0 || c >= N || !OPEN[c]) continue; if (s.t - wt[c] < 0.8) lit++; else if (who[c] >= 0 && kind[who[c]] === 0 && s.t - wt[c] > REST + 2) { still++; if (rnd() < 1 / still) near = who[c]; } }
      h.fear += 0.010 * lit - 0.012;
      if (h.fear < 0) h.fear = 0;
      if (h.t > 3 && rnd() < 0.30) startle(h.x, h.y, 2.4, 0.30 * s.genes.bold);
      const leave = () => { h.gone = 1; const a = rng.range(-2.6, -0.5); h.vx = Math.cos(a) * 1.6; h.vy = Math.sin(a) * 1.6; };
      if (h.fear > 2.4) { s.prey = Math.max(0, s.prey - 0.07); s.scared = (s.scared ?? 0) + 1; leave(); }
      else if (d < 2 && still > 5 && rnd() < 0.10) {
        for (let n = 0; n < 3 && near >= 0; n++) { die(near, 'taken by a hornet'); s.taken++; const c = bees.c[near]; near = -1; for (let e = 0; e < 6; e++) { const j = who[NB[c * 6 + e]]; if (j >= 0 && kind[j] === 0 && rnd() < 0.4) near = j; } }
        s.prey = Math.min(3, s.prey + 0.22); s.alarm = Math.min(1, s.alarm + 0.02); leave(); h.fed = 1;
        if ((s.taken % 40) < 3 && !s.flags.ytaken) { s.flags.ytaken = 1; say('taken', { n: s.taken }); }
      } else if (h.t > 60) leave();
    }
  }
  // the monsoon wind tears at comb no bee is holding
  function wind(p, cells, clear) {
    s.gust += (Math.max(0, s.rain - 0.25) * 1.6 - s.gust) * 0.02;
    if (s.gust < 0.1 || rnd() > 0.45 * s.gust) return;
    for (let tries = 0; tries < 14; tries++) {
      const c = rng.int(N); if (!OPEN[c] || cells.wax[c] <= 0 || crowd[c] >= 0.7 || PY[c] < 9 + 12 * rnd()) continue; // the overhang shelters the top
      let edge = 0; for (let e = 0; e < 6; e++) if (cells.wax[NB[c * 6 + e]] < 0.3 && PY[NB[c * 6 + e]] > 3) edge++;
      if (!edge) continue;
      // a flap comes away: heavy with honey, more of it
      let n = c, left = 7 + 10 * rnd(); while (left > 0 && n >= 0) { left -= cells.kind[n] === 2 ? 0.6 : 1; clear(n, 0); cells.wax[n] = 0; cells.old[n] = 0; let o = -1; for (let e = 0; e < 9 && o < 0; e++) { const x = NB[n * 6 + rng.int(6)]; if (OPEN[x] && cells.wax[x] > 0 && crowd[x] < 0.6) o = x; } n = o; }
      s.loose = 1; if (!s.flags.ytorn) { s.flags.ytorn = 1; say('torn', { x: PX[c] / SPAN_X, y: PY[c] / SPAN_Y }); }
      return;
    }
  }
  return {
    tick(p, cells, clear) {
      hornets(p);
      if (rnd() < 0.012) { const [x, y] = spot(); startle(x, y, 1.6, 0.7); } // a leaf, a bird, a gust
      spread(); wind(p, cells, clear);
      s.shim += ((s.flips - was) / DT * 60 - s.shim) * 0.002; was = s.flips;
    },
    shoo(x, y) { let hit = 0; for (const h of s.hornets) if (!h.gone && Math.hypot(h.x - x, h.y - y) < 4) { h.gone = 1; h.vx = h.x > x ? 1.8 : -1.8; h.vy = -0.9; hit = 1; } if (hit) startle(x, y, 4, 0.9); return !!hit; },
  };
}
