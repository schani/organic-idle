// Conservative sand transport on a torus. The wind is swept across the grid as a front, a few lines per call.
export const N = 256, M = N - 1;

export const P = {
  flux: 0.25,   // sand carried by unit wind, cells² per sweep
  gust: 1.4,    // extra load per cell of height above the smoothed upwind ground
  full: 1.0,    // height at which that gain is half spent
  reach: 4,     // smoothing length of the upwind ground
  sat: 1.3,     // distance over which the wind picks up its load
  fall: 1.2,    // distance over which sand drops in still air
  lee: 0.24,    // slope of the sheltered zone
  hard: 1.5,    // bare rock carries this much more before dropping any
  keen: 0.85,   // crests higher than this above the ground upwind smoke:
  lift: 0.4,    //   sand goes into the air
  far: 80,      //   and comes down this much later. This is what limits the size of dunes
  repose: 0.62, creep: 0.01,
};

export function makeSand(s, off = {}) {
  // s: { H, B, air, front, axis, cos, sin, power }; air holds, for each line of the front: shelter, upwind ground, load, dust
  const { H, B, air } = s;
  const spare = new Float64Array(N * 4);
  let moved = 0;

  function geometry() {
    const xm = Math.abs(s.cos) >= Math.abs(s.sin);
    const maj = xm ? s.cos : s.sin, min = xm ? s.sin : s.cos, dir = maj > 0 ? 1 : -1, sl = min / Math.abs(maj);
    const jo = Math.floor(-sl);
    return { dir, L: Math.hypot(1, sl), st: xm ? 1 : N, sj: xm ? N : 1, jo, f: -sl - jo, axis: (xm ? 0 : 2) + (dir > 0 ? 0 : 1) };
  }

  function turn(cos, sin, power) { // only between sweeps
    s.cos = cos; s.sin = sin; s.power = power;
    const g = geometry();
    if (g.axis === s.axis) return;
    // the wind has swung to another quarter: what is in the air settles, and the front starts afresh
    if (s.axis >= 0) {
      const xm = s.axis < 2, st = xm ? 1 : N, sj = xm ? N : 1, d = s.axis % 2 ? M : 0;
      for (let j = 0; j < N; j++) { H[d * st + j * sj] += air[j * 4 + 2] + air[j * 4 + 3]; air[j * 4 + 2] = air[j * 4 + 3] = 0; }
    }
    s.axis = g.axis;
    const { L, st, sj, jo, f, dir } = g, start = dir > 0 ? 0 : M;
    for (let j = 0; j < N; j++) air[j * 4] = air[j * 4 + 1] = H[((start - dir * 60) & M) * st + j * sj];
    for (let k = 59; k > 0; k--) {
      const I = ((start - dir * k) & M) * st;
      for (let j = 0; j < N; j++) {
        const a = ((j + jo) & M) * 4, b = ((j + jo + 1) & M) * 4, su = air[a] * (1 - f) + air[b] * f - P.lee * L, h = H[I + j * sj], e = h > su ? h : su;
        const w = air[a + 1] * (1 - f) + air[b + 1] * f; spare[j * 4] = e; spare[j * 4 + 1] = w + ((e - w) * L) / P.reach;
      }
      for (let j = 0; j < N * 4; j += 4) { air[j] = spare[j]; air[j + 1] = spare[j + 1]; }
    }
  }

  function blow(lines, hold) {
    const { L, st, sj, jo, f, dir } = geometry(), f1 = 1 - f, start = dir > 0 ? 0 : M;
    const drop = P.lee * L, kw = L / P.reach, ks = L / P.sat, F = P.flux * s.power, A = P.gust, full = 1 / P.full, hard = P.hard, fall = Math.min(1, L / P.fall);
    const lift = off.smoke ? 0 : P.lift * F * L, keen = P.keen, stay = 1 - L / P.far, h0 = H, b0 = B;
    let from = air, to = spare, sum = 0;
    for (let n = 0; n < lines; n++) {
      let i = ((start + dir * s.front) & M) * st, b = (jo & M) * 4;
      let s0 = from[b], w0 = from[b + 1], q0 = from[b + 2], v0 = from[b + 3];
      for (let j = 0; j < N * 4; j += 4, i += sj) {
        b = (j + (jo + 1) * 4) & (N * 4 - 1);
        const s1 = from[b], w1 = from[b + 1], q1 = from[b + 2], v1 = from[b + 3];
        const su = s0 * f1 + s1 * f - drop, w = w0 * f1 + w1 * f, v = v0 * f1 + v1 * f; let q = q0 * f1 + q1 * f, d = v * stay;
        s0 = s1; w0 = w1; q0 = q1; v0 = v1;
        const rock = b0[i]; let h = h0[i] + (v - d);
        sum += q;
        if (su > h + 0.03) { // sheltered: it all comes down
          to[j] = su; to[j + 1] = w + (su - w) * kw; h += q * fall; q -= q * fall;
        } else {
          const x = h - w, grip = 1 - hold[i]; let deep = h - rock;
          to[j] = h; to[j + 1] = w + x * kw;
          if (x > keen) { let a = lift * (x - keen) * grip; if (a > deep) a = deep; h -= a; deep -= a; d += a; }
          let u = x > 0 ? 1 + (A * x) / (1 + x * full) : 1 + A * x; if (u < 0) u = 0;
          u *= F * grip;
          if (deep < 0.04 && q > u) { u *= hard; if (q < u) u = q; }
          u = (u - q) * ks; if (u > deep) u = deep;
          h -= u; q += u;
        }
        h0[i] = h; to[j + 2] = q; to[j + 3] = d;
      }
      const t = from; from = to; to = t;
      s.front = (s.front + 1) & M;
    }
    if (from !== air) air.set(from);
    moved += sum;
  }

  // slides anything steeper than the angle of repose; rows [y0, y1)
  function slide(y0, y1) {
    const T = P.repose, D = T * Math.SQRT2, creep = P.creep, h0 = H, b0 = B;
    for (let y = y0; y < y1; y++) {
      const r = y * N, dn = ((y + 1) & M) * N;
      let h = h0[r];
      for (let x = 0; x < N; x++) {
        const i = r + x, j = r + ((x + 1) & M), k = dn + x; let e = h0[j], c = h0[k];
        let g = h - e, m = g > T ? (g - T) * 0.35 : g < -T ? (g + T) * 0.35 : g * creep;
        if (m > 0) { const a = h - b0[i]; if (m > a) m = a > 0 ? a : 0; } else { const a = b0[j] - e; if (m < a) m = a < 0 ? a : 0; }
        h -= m; e += m;
        g = h - c; m = g > T ? (g - T) * 0.35 : g < -T ? (g + T) * 0.35 : g * creep;
        if (m > 0) { const a = h - b0[i]; if (m > a) m = a > 0 ? a : 0; } else { const a = b0[k] - c; if (m < a) m = a < 0 ? a : 0; }
        h -= m; c += m; h0[k] = c;
        const l = dn + ((x + 1) & M), n = dn + ((x - 1) & M);
        g = h - h0[l]; if (g > D || g < -D) h -= roll(i, l, h, g > 0 ? (g - D) * 0.35 : (g + D) * 0.35);
        g = h - h0[n]; if (g > D || g < -D) h -= roll(i, n, h, g > 0 ? (g - D) * 0.35 : (g + D) * 0.35);
        h0[i] = h; h0[j] = e; h = e;
      }
    }
  }
  function roll(i, j, h, m) {
    if (m > 0) { const a = h - B[i]; if (m > a) m = a > 0 ? a : 0; } else { const a = B[j] - H[j]; if (m < a) m = a < 0 ? a : 0; }
    H[j] += m;
    return m;
  }
  return { turn, blow, slide, takeMoved() { const m = moved; moved = 0; return m; } };
}
