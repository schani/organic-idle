// Groundwater, plants and the going underfoot. Everything is updated a row at a time.
import { N, M } from './sand.js';

export const G = 64, GM = 63, K = N / G;       // water, tracks and routes: 4-cell squares
export const F = 128, FM = 127;                // plants: 2-cell squares

export const L = {
  refill: 1 / 55,   // share of the missing water that seeps back each year
  spring: 8,        // lakes are fed from below
  seep: 0.16,       // spread sideways each pass
  tamReach: 3.3, palmReach: 2.9,   // how deep their roots find water
  tamDrink: 0.06, palmDrink: 0.14,
  climb: 2.4, lee: 0.32, scour: 4, // a thicket stills the sand beside it; a lone seedling is dug out
};

export function makeLand(s, rng, off, lakes, leaf) {
  const { H, B, T, Z, tam, palm, seen, pin, hold, wear, cost } = s;

  function water(r) { // one row a tick: a pass takes about a year
    const up = ((r - 1) & GM) * G, dn = ((r + 1) & GM) * G, o = r * G;
    const refill = off.recharge ? 0 : L.refill * s.rain;
    for (let x = 0; x < G; x++) {
      const i = o + x, t = T[i];
      const lap = T[o + ((x + 1) & GM)] + T[o + ((x - 1) & GM)] + T[up + x] + T[dn + x] - 4 * t;
      T[i] = t + (lakes && Z[i] > B[r * K * N + N + x * K + 1] ? L.spring * refill : refill) * (Z[i] - t) + L.seep * lap;
    }
  }

  function plants(r) { // one row a tick: a pass takes about two years
    const o = r * F, y = r * 2, cover = (100 * s.leaves[1]) / (F * F), sow = off.roots ? 1 : 1 + 8 * Math.max(0, 1 - cover); let sum = 0; // old roots wait in the sand: the barer the country, the more of them sprout
    const graze = Math.min(1.6, Math.max(off.roots ? 1 : 0.5, Math.pow(cover / leaf, 0.3))); // herds grow with the leaf and starve without it; a browsed bush comes again from the root
    for (let x = 0; x < F; x++) {
      const i = o + x, X = x * 2, a = y * N + X, b = a + 1, c = a + N, d = c + 1;
      const h = (H[a] + H[b] + H[c] + H[d]) * 0.25, g = (r >> 1) * G + (x >> 1), deep = h - T[g];
      const rise = h - seen[i]; seen[i] = h;
      let q = tam[i], p = palm[i];
      if (q > 0 || p > 0 || deep < 3) {
        const l = o + ((x - 1) & FM), e = o + ((x + 1) & FM), u = ((r - 1) & FM) * F + x, w = ((r + 1) & FM) * F + x;
        const wet = 0.4 + 0.6 * s.rain, old = off.roots ? 0 : q, reach = L.tamReach + L.climb * old; // an old bush climbs through its own mound
        const open = 1 - pin[i]; // flying sand cuts down whatever stands alone; a thicket breaks the wind for itself
        if (deep < reach) {
          const near = tam[l] + tam[e] + tam[u] + tam[w], fit = Math.min(1, (reach - deep) / 2);
          if (q === 0 && near > 0.6 && rng.next() < 0.035 * near * wet * fit) q = 0.05;
          q += q * (0.78 * wet * fit * (1 - q - p * 0.6) - (0.05 + 0.38 * open) * graze);
        } else q *= 0.8;
        if (deep < L.palmReach) {
          const near = palm[l] + palm[e] + palm[u] + palm[w];
          if (p === 0 && near > 0.6 && rng.next() < 0.015 * near) p = 0.05;
          p += p * (0.32 * (1 - p) - (0.03 + 0.19 * open) * graze);
        } else p *= off.burial ? 1 : 0.72;
        if (!off.burial) {
          if (rise > 0.2 + 1.8 * old) q *= 0.55; else if (rise < -0.03) q *= Math.max(0.3, 1 + L.scour * rise);
          if (rise > 0.16) p *= 0.5;
        }
        if (deep < 3 && q === 0 && rng.next() < (deep < 1.6 ? 0.007 : 0.0012) * wet * sow) q = 0.06; // seed on the wind
        if (deep < 1.6 && p === 0 && rng.next() < 0.00005 * wet * sow) p = 0.06;
        if (deep < -0.1) { q *= 0.5; p *= 0.5; } // under water
        if (q < 0.02) q = 0;
        if (p < 0.02) p = 0;
        T[g] -= (q * L.tamDrink + p * L.palmDrink) * 0.25;
        tam[i] = q; palm[i] = p; sum += q + p;
      }
      const near = tam[o + ((x - 1) & FM)] + tam[o + ((x + 1) & FM)] + tam[((r - 1) & FM) * F + x] + tam[((r + 1) & FM) * F + x];
      const k = off.roots ? 0 : Math.fround(0.96 * Math.min(1, q * q * 1.3 + p * 1.1 + near * L.lee));
      if (pin[i] !== k) { pin[i] = k; pinDown(i); }
    }
    s.leaves[0] += sum; if (r === FM) { s.leaves[1] = s.leaves[0]; s.leaves[0] = 0; }
  }

  function pinDown(i) { const a = ((i / F) | 0) * 2 * N + (i % F) * 2; hold[a] = hold[a + 1] = hold[a + N] = hold[a + N + 1] = pin[i]; }

  function footing(r) { // how hard each square is to cross
    const o = r * G;
    for (let x = 0; x < G; x++) {
      const i = o + x, a = r * K * N + x * K, m = H[a + N + 1];
      const e = H[r * K * N + ((x * K + 5) & M)], w = H[((r * K + 5) & M) * N + x * K + 1];
      const steep = Math.abs(e - m) + Math.abs(w - m) + 0.6 * Math.abs(H[a + 3 * N + 3] - m), soft = Math.min(1, m - B[a + N + 1]);
      wear[i] *= 0.955 - 0.03 * soft;
      if (wear[i] < 0.01) wear[i] = 0;
      cost[i] = (1 + 0.5 * soft + 0.9 * steep) * (1 - 0.55 * wear[i] / (wear[i] + 1.5));
    }
  }
  return { water, plants, footing, pinDown };
}

// Shortest way over the squares, for a caravan that knows the country.
export function makeRouter(cost) {
  const n = G * G, best = new Float64Array(n), from = new Int32Array(n), mark = new Int32Array(n), heap = new Int32Array(n * 8), key = new Float64Array(n * 8);
  let stamp = 0;
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
  const gap = (d) => { d = Math.abs(d); return d > G / 2 ? G - d : d; };
  return function route(a, b, ease) {
    stamp++;
    const bx = b % G, by = (b / G) | 0;
    let size = 0;
    const push = (i, k) => { let c = size++; while (c) { const p = (c - 1) >> 1; if (key[p] <= k) break; key[c] = key[p]; heap[c] = heap[p]; c = p; } key[c] = k; heap[c] = i; };
    const h = (i) => { const x = gap(i % G - bx), y = gap(((i / G) | 0) - by); return 0.45 * Math.max(x, y); };
    best[a] = 0; from[a] = -1; mark[a] = stamp; push(a, h(a));
    while (size) {
      const i = heap[0], k0 = key[0]; size--;
      if (size) { const k = key[size], v = heap[size]; let c = 0; for (;;) { let l = 2 * c + 1; if (l >= size) break; if (l + 1 < size && key[l + 1] < key[l]) l++; if (key[l] >= k) break; key[c] = key[l]; heap[c] = heap[l]; c = l; } key[c] = k; heap[c] = v; }
      if (i === b) break;
      if (k0 > best[i] + h(i) + 1e-9) continue;
      const x = i % G, y = (i / G) | 0;
      for (let d = 0; d < 8; d++) {
        const j = ((y + DY[d]) & GM) * G + ((x + DX[d]) & GM);
        const c = best[i] + DL[d] * 0.5 * (cost[i] * ease[i] + cost[j] * ease[j]);
        if (mark[j] === stamp && best[j] <= c) continue;
        mark[j] = stamp; best[j] = c; from[j] = i; push(j, c + h(j));
      }
    }
    const out = [];
    for (let i = b; i >= 0; i = from[i]) out.push(i);
    return { path: out.reverse(), cost: best[b] };
  };
}
