// Matter that is free of the rings: the loose outer stars of a disc, as a sheet of test particles
// under every mass nearby (Toomre & Toomre 1972). Tails and bridges are what tides do to the sheet.
export const SJ = 14, SI = 72, NS = SJ * SI, SF = 7; // rings, places around, floats each: position, velocity, gas
export const restAt = (j, [lo, hi]) => lo + ((hi - lo) * (j + 0.5)) / SJ;

const spun = (r, V, T) => (V * r) / Math.sqrt(r * r + T * T);
// Puts ring j of a sheet back on circular orbits. `about` is a centre with its own tilt, or null for the main disc.
export function lay(f, j, rest, spin, about) {
  const r = restAt(j, rest), v = about ? Math.sqrt((about.M * r * r) / (r * r + about.s2) ** 1.5) * about.turn : spun(r, ...spin);
  const ci = about ? Math.cos(about.inc) : 1, si = about ? Math.sin(about.inc) : 0, cn = about ? Math.cos(about.node) : 1, sn = about ? Math.sin(about.node) : 0;
  for (let i = 0; i < SI; i++) {
    const a = (2 * Math.PI * (i + (j & 1) * 0.5)) / SI, c = Math.cos(a), q = Math.sin(a), o = (j * SI + i) * SF;
    const put = (x, y, at, home) => { f[at] = home[0] + cn * x - sn * y * ci; f[at + 1] = home[1] + sn * x + cn * y * ci; f[at + 2] = home[2] + y * si; };
    put(r * c, r * q, o, about ? [about.x, about.y, about.z] : [0, 0, 0]);
    put(-v * q, v * c, o + 3, about ? [about.vx, about.vy, about.vz] : [0, 0, 0]);
    f[o + 6] = 1;
  }
}
export function sheet(rest, spin, about) { const f = new Float32Array(NS * SF); for (let j = 0; j < SJ; j++) lay(f, j, rest, spin, about); return f; }

// One second of free fall. The frame rides with the main galaxy, so its own fall towards the visitors is subtracted.
export function swing(f, spin, masses, about, fell) {
  const V2 = spin[0] ** 2, T2 = spin[1] ** 2, n = masses.length;
  let ix = 0, iy = 0, iz = 0;
  for (const m of masses) { const d2 = m.x * m.x + m.y * m.y + m.z * m.z + 900, a = m.M / (d2 * Math.sqrt(d2)); ix += a * m.x; iy += a * m.y; iz += a * m.z; }
  for (let o = 0; o < f.length; o += SF) {
    let x = f[o], y = f[o + 1], z = f[o + 2], vx = f[o + 3], vy = f[o + 4], vz = f[o + 5];
    const R2 = x * x + y * y + z * z, g = V2 / (R2 + T2);
    let ax = -x * g - ix, ay = -y * g - iy, az = -z * g - iz;
    for (let q = 0; q < n; q++) {
      const m = masses[q], dx = m.x - x, dy = m.y - y, dz = m.z - z, d2 = dx * dx + dy * dy + dz * dz + m.s2, a = m.M / (d2 * Math.sqrt(d2));
      ax += a * dx; ay += a * dy; az += a * dz;
    }
    if (about) {
      const dx = x - about.x, dy = y - about.y, dz = z - about.z, d2 = dx * dx + dy * dy + dz * dz + 1;
      if (d2 < 1600) { const k = (((vx - about.vx) * dx + (vy - about.vy) * dy + (vz - about.vz) * dz) / d2) * 0.0015; ax -= dx * k; ay -= dy * k; az -= dz * k; }
    } else if (R2 < 8100) { // gas in the plane rubs out radial motion and settles
      const r2 = x * x + y * y + 1, k = ((vx * x + vy * y) / r2) * 0.0016; ax -= x * k; ay -= y * k; az -= vz * 0.003 + z * 0.0006;
    }
    vx += ax; vy += ay; vz += az; x += vx; y += vy; z += vz;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = vx; f[o + 4] = vy; f[o + 5] = vz;
    if (fell) fell(o, x, y, z);
  }
}
