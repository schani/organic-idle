// Conservative sand transport on a torus. The wind is swept across the grid as a front, a few lines per call.
export const N = 256, M = N - 1;

export const SAND = {
  flux: 0.36,   // sand carried by unit wind, cells² per sweep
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

export function makeSand(s, off = {}, own = {}) { // own: what is particular to this desert
  // s: { H, B, air, front, axis, cos, sin, power, lean }; air holds, for each line of the front: shelter, upwind ground, load, dust
  const { H, B, air } = s, P = { ...SAND, ...own };
  const spare = new Float64Array(N * 4);
  s.force ??= s.power;

  function geometry() {
    const xm = Math.abs(s.cos) >= Math.abs(s.sin);
    const maj = xm ? s.cos : s.sin, min = xm ? s.sin : s.cos, dir = maj > 0 ? 1 : -1, sl = min / Math.abs(maj);
    const jo = Math.floor(-sl);
    return { dir, L: Math.hypot(1, sl), st: xm ? 1 : N, sj: xm ? N : 1, jo, f: -sl - jo, axis: (xm ? 0 : 2) + (dir > 0 ? 0 : 1) };
  }

  function turn(cos, sin, power, hold) { // only between sweeps
    s.cos = cos; s.sin = sin; s.power = power;
    const g = geometry();
    if (g.axis === s.axis) return;
    // The wind has swung to another quarter, and the front starts from another edge of the map with the same sand in the air.
    // It comes in loaded as if it had blown there all along: were the sand dropped here and picked up anew there, every swing would draw the edge of the map on the ground.
    let all = 0, load = 0; for (let j = 0; j < N * 4; j += 4) all += air[j + 2] + air[j + 3];
    s.axis = g.axis;
    const { L, st, sj, jo, f, dir } = g, start = dir > 0 ? 0 : M;
    for (let j = 0; j < N; j++) { air[j * 4] = air[j * 4 + 1] = H[((start - dir * 60) & M) * st + j * sj]; air[j * 4 + 2] = 0; }
    const F = P.flux * s.force, fall = Math.min(1, L / P.fall);
    for (let k = 59; k > 0; k--) {
      const I = ((start - dir * k) & M) * st;
      for (let j = 0; j < N; j++) {
        const a = ((j + jo) & M) * 4, b = ((j + jo + 1) & M) * 4, su = air[a] * (1 - f) + air[b] * f - P.lee * L, h = H[I + j * sj], e = h > su ? h : su;
        const w = air[a + 1] * (1 - f) + air[b + 1] * f; spare[j * 4] = e; spare[j * 4 + 1] = w + ((e - w) * L) / P.reach;
        let q = air[a + 2] * (1 - f) + air[b + 2] * f; // as in blow, but the ground is left alone
        if (su > h + 0.03) q -= q * fall;
        else {
          const x = h - w, i = I + j * sj, deep = Math.max(0, h - B[i]); let u = Math.max(0, x > 0 ? 1 + (P.gust * x) / (1 + x / P.full) : 1 + P.gust * x) * F * (1 - hold[i]);
          if (deep < 0.04 && q > u) u = Math.min(q, u * P.hard);
          q += Math.min(deep, ((u - q) * L) / P.sat);
        }
        spare[j * 4 + 2] = q;
      }
      for (let j = 0; j < N * 4; j += 4) { air[j] = spare[j]; air[j + 1] = spare[j + 1]; air[j + 2] = spare[j + 2]; }
    }
    for (let j = 0; j < N * 4; j += 4) load += air[j + 2];
    const k = load > all ? all / load : 1, rest = (all - load * k) / N; for (let j = 0; j < N * 4; j += 4) { air[j + 2] *= k; air[j + 3] = rest; } // what is over goes with the dust
  }

  function blow(lines, hold) {
    const { L, st, sj, jo, f, dir } = geometry(), f1 = 1 - f, start = dir > 0 ? 0 : M;
    const drop = P.lee * L, kw = L / P.reach, ks = L / P.sat, A = P.gust, full = 1 / P.full, hard = P.hard, fall = Math.min(1, L / P.fall);
    const smoke = off.smoke ? 0 : P.lift * L, keen = P.keen, stay = 1 - L / P.far, h0 = H, b0 = B;
    let from = air, to = spare;
    for (let n = 0; n < lines; n++) {
      s.force += (s.power - s.force) / 32; const F = P.flux * s.force, lift = smoke * F; // a gust rises over some distance, or it would leave a step where it began
      let i = ((start + dir * s.front) & M) * st, b = (jo & M) * 4;
      let s0 = from[b], w0 = from[b + 1], q0 = from[b + 2], v0 = from[b + 3];
      for (let j = 0; j < N * 4; j += 4, i += sj) {
        b = (j + (jo + 1) * 4) & (N * 4 - 1);
        const s1 = from[b], w1 = from[b + 1], q1 = from[b + 2], v1 = from[b + 3];
        const su = s0 * f1 + s1 * f - drop, w = w0 * f1 + w1 * f, v = v0 * f1 + v1 * f; let q = q0 * f1 + q1 * f, d = v * stay;
        s0 = s1; w0 = w1; q0 = q1; v0 = v1;
        const rock = b0[i]; let h = h0[i] + (v - d);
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
  }

  // slides anything steeper than the angle of repose; rows [y0, y1)
  function slide(y0, y1) {
    const T = P.repose, D = T * Math.SQRT2, creep = s.lean ? P.creep * 2 : 0, h0 = H, b0 = B;
    for (let y = y0; y < y1; y++) {
      const r = y * N, dn = ((y + 1) & M) * N, lean = s.lean;
      let h = h0[r], a = h - b0[r];
      for (let x = 0; x < N; x++) {
        const i = r + x, xr = (x + 1) & M, j = r + xr, k = dn + x; let e = h0[j], c = h0[k]; const ae = e - b0[j], ac = c - b0[k];
        if (a <= 0.001 && ae <= 0.001 && ac <= 0.001) { h = e; a = ae; continue; }
        const l = dn + (lean ? xr : (x - 1) & M); // one diagonal this pass, the other the next
        let g = h - e;
        if (!creep && g <= T && g >= -T) { const u = h - c, v = h - h0[l]; if (u <= T && u >= -T && v <= D && v >= -D) { h = e; a = ae; continue; } }
        let m = g > T ? (g - T) * 0.4 : g < -T ? (g + T) * 0.4 : g * creep;
        if (m > 0) { if (m > a) m = a > 0 ? a : 0; } else if (m < -ae) m = ae > 0 ? -ae : 0;
        h -= m; a -= m; e += m;
        g = h - c; m = g > T ? (g - T) * 0.4 : g < -T ? (g + T) * 0.4 : g * creep;
        if (m > 0) { if (m > a) m = a > 0 ? a : 0; } else if (m < -ac) m = ac > 0 ? -ac : 0;
        h -= m; h0[k] = c + m;
        g = h - h0[l];
        if (g > D || g < -D) {
          m = (g > 0 ? g - D : g + D) * 0.4;
          if (m > 0) { const q = h - b0[i]; if (m > q) m = q > 0 ? q : 0; } else { const q = b0[l] - h0[l]; if (m < q) m = q < 0 ? q : 0; }
          h -= m; h0[l] += m;
        }
        h0[i] = h; h0[j] = e; h = e; a = e - b0[j];
      }
    }
    if (y1 === N) s.lean ^= 1;
  }
  return { turn, blow, slide };
}
