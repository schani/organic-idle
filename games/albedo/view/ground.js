// Fine terrain mesh and height field, derived from the sim's coarse cells.
import { grid, icosphere, noise3 } from '../globe.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeGround(sim) {
  const g = grid(), N = g.n, P = g.pos, elev = sim.world.elev, raft = sim.world.raft, sites = raft ? [] : sim.state.sites;
  const n1 = noise3(sim.state.seed + 101), n2 = noise3(sim.state.seed + 202);
  const fbm = (x, y, z, k, o) => { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n1(x * k + i * 7.1, y * k, z * k); t += a; a *= 0.5; k *= 2.1; } return s / t; };

  const faceOf = Array.from({ length: N }, () => []);
  for (let i = 0; i < g.faces.length; i += 3) for (let k = 0; k < 3; k++) faceOf[g.faces[i + k]].push(i);
  const nearest = (x, y, z, c = 0) => {
    let d = P[c * 3] * x + P[c * 3 + 1] * y + P[c * 3 + 2] * z;
    for (;;) {
      let b = c;
      for (let k = 0; k < 6; k++) { const j = g.nb[c * 6 + k], e = P[j * 3] * x + P[j * 3 + 1] * y + P[j * 3 + 2] * z; if (e > d) { d = e; b = j; } }
      if (b === c) return c;
      c = b;
    }
  };
  const bary = new Float64Array(6); // three cells, three weights
  const locate = (x, y, z, hint) => {
    const c = nearest(x, y, z, hint);
    let best = -1e9;
    for (const f of faceOf[c]) {
      const a = g.faces[f] * 3, b = g.faces[f + 1] * 3, d = g.faces[f + 2] * 3;
      const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[d], cy = P[d + 1], cz = P[d + 2];
      let w0 = x * (by * cz - bz * cy) + y * (bz * cx - bx * cz) + z * (bx * cy - by * cx);
      let w1 = x * (cy * az - cz * ay) + y * (cz * ax - cx * az) + z * (cx * ay - cy * ax);
      let w2 = x * (ay * bz - az * by) + y * (az * bx - ax * bz) + z * (ax * by - ay * bx);
      const s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s;
      const m = Math.min(w0, w1, w2);
      if (m > best) { best = m; bary[0] = a / 3; bary[1] = b / 3; bary[2] = d / 3; bary[3] = Math.max(0, w0); bary[4] = Math.max(0, w1); bary[5] = Math.max(0, w2); if (m >= 0) break; }
    }
    return c;
  };

  // Second ring, for a kernel wide enough to hide the coarse triangles.
  const ring = Array.from({ length: N }, (_, c) => { const s = new Set([c]); for (let k = 0; k < 6; k++) { const j = g.nb[c * 6 + k]; s.add(j); for (let m = 0; m < 6; m++) s.add(g.nb[j * 6 + m]); } return [...s]; });
  const elevAt = (x, y, z, c) => {
    let s = 0, t = 0;
    for (const j of ring[c]) { const dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z, w = Math.exp(-(dx * dx + dy * dy + dz * dz) * 420); s += w * elev[j]; t += w; }
    return s / t;
  };
  // Cells are read a little to one side, so no edge follows the grid.
  const [a1, k1, a2] = raft ? [0.05, 11, 0.02] : [0.03, 9, 0.012];
  const weigh = (x, y, z, hint) => {
    const wx = x + a1 * n1(x * k1, y * k1, z * k1) + a2 * n2(x * 31, y * 31, z * 31), wy = y + a1 * n1(x * k1 + 40, y * k1, z * k1) + a2 * n2(x * 31, y * 31 + 9, z * 31), wz = z + a1 * n1(x * k1, y * k1 + 40, z * k1), l = Math.hypot(wx, wy, wz);
    return locate(wx / l, wy / l, wz / l, hint);
  };
  const siteDir = sites.map((v) => [P[v.c * 3], P[v.c * 3 + 1], P[v.c * 3 + 2]]);
  const amp = new Float32Array(sites.length);
  const CONE = 0.2;
  const coneShape = (i, x, y, z) => { // of a cone one unit high
    const s = siteDir[i], d = Math.acos(Math.max(-1, Math.min(1, s[0] * x + s[1] * y + s[2] * z)));
    if (d > CONE) return 0;
    const w = 1 + 0.16 * n2(x * 22, y * 22, z * 22), u = Math.min(1, (d * w) / CONE);
    const ribs = 1 + 0.10 * Math.sin(Math.atan2(n1(x * 9, y * 9, z * 9), n1(x * 9 + 5, y * 9, z * 9)) * 3) * u;
    return Math.max(0, ribs * (((1 - u) ** 1.75) * 1.05 - 0.75 * Math.max(0, 1 - u / 0.17) ** 1.2));
  };
  const coneAt = (x, y, z) => { let h = 0; for (let i = 0; i < sites.length; i++) h = Math.max(h, amp[i] * coneShape(i, x, y, z)); return h; };
  // Elevation to radius: shelf, beach or cliff, terraces, peaks.
  const staticR = (x, y, z, c) => {
    if (raft) return 0.952 + 0.022 * fbm(x, y, z, 2.6, 3) + 0.008 * n2(x * 9, y * 9, z * 9);
    const e = elevAt(x, y, z, c) + 0.035 * fbm(x, y, z, 7, 3);
    if (e < 0) return 1 - 0.055 * (-e) ** 0.75;
    const m = smooth(-0.12, 0.22, n2(x * 2.6, y * 2.6, z * 2.6)); // cliff coast or beach coast
    const lift = smooth(0.012 + 0.02 * m, 0.045 + 0.2 * m, e) * (0.034 - 0.012 * m);
    const t = e + 0.09 * n2(x * 6 + 3, y * 6, z * 6);
    const step = smooth(0.27, 0.32, t) * 0.02 + smooth(0.45, 0.5, t) * 0.018;
    const ridge = Math.max(0, 1 - Math.abs(fbm(x + 4, y, z, 7.5, 3)) * 3) ** 1.6, spur = Math.max(0, 1 - Math.abs(n2(x * 19, y * 19, z * 19)) * 2.4);
    const peak = smooth(0.4, 1, e) * (0.012 + 0.052 * ridge + 0.016 * spur * (0.4 + ridge));
    return 1 + 0.0035 * smooth(0, 0.03, e) + lift + 0.03 * e + step + peak + 0.005 * fbm(x, y, z, 13, 2) * smooth(0.05, 0.2, e);
  };

  // Floating turf: how much of it lies in each cell as shown, and how high it stands.
  const turf = new Float32Array(raft ? N * 4 : 0), seaR = { value: 1 };
  const turfAt = (m) => seaR.value - 0.004 + 0.021 * smooth(0.4, 0.62, m) + 0.006 * smooth(0.6, 1.05, m);
  const surface = (x, y, z, c) => {
    const r = staticR(x, y, z, c) + coneAt(x, y, z);
    if (!raft) return r;
    weigh(x, y, z, c); const m = turf[bary[0] * 4] * bary[3] + turf[bary[1] * 4] * bary[4] + turf[bary[2] * 4] * bary[5];
    return m > 0.45 ? turfAt(m) : r;
  };

  const { pos: dir, faces, n } = icosphere(7);
  const cells = new Float32Array(n * 3), weights = new Float32Array(n * 3), base = new Float32Array(n), radius = new Float32Array(n);
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), info = new Float32Array(n * 2);
  let hint = 0;
  for (let i = 0; i < n; i++) {
    const x = dir[i * 3], y = dir[i * 3 + 1], z = dir[i * 3 + 2];
    const c = (hint = nearest(x, y, z, hint));
    base[i] = staticR(x, y, z, c);
    weigh(x, y, z, c);
    for (let q = 0; q < 3; q++) { cells[i * 3 + q] = bary[q]; weights[i * 3 + q] = bary[q + 3]; }
  }
  const near = siteDir.map(() => []), nearFaces = siteDir.map(() => []), mark = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let s = 0; s < siteDir.length; s++) if (siteDir[s][0] * dir[i * 3] + siteDir[s][1] * dir[i * 3 + 1] + siteDir[s][2] * dir[i * 3 + 2] > Math.cos(CONE * 1.15)) { near[s].push(i); mark[i] = s; }
  for (let f = 0; f < faces.length; f += 3) { const s = Math.max(mark[faces[f]], mark[faces[f + 1]], mark[faces[f + 2]]); if (s >= 0) nearFaces[s].push(f); }

  const nearShape = near.map((list, s) => Float32Array.from(list, (i) => coneShape(s, dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2])));
  // Runs of neighbouring numbers among the vertices of each cone: what goes to the graphics card when it changes.
  const runs = near.map((list) => { const out = []; for (const i of list) { const r = out.at(-1); if (r && i - r[1] < 64) r[1] = i + 1; else out.push([i, i + 1]); } return out; });
  const setR = (i, cone) => { const r = (radius[i] = base[i] + cone); position[i * 3] = dir[i * 3] * r; position[i * 3 + 1] = dir[i * 3 + 1] * r; position[i * 3 + 2] = dir[i * 3 + 2] * r; };
  const addFace = (f, only) => {
    const a = faces[f] * 3, b = faces[f + 1] * 3, c = faces[f + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2], vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) if (only === undefined || mark[i / 3] === only) { normal[i] += nx; normal[i + 1] += ny; normal[i + 2] += nz; }
  };
  const unit = (i) => { const l = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1; normal[i * 3] /= l; normal[i * 3 + 1] /= l; normal[i * 3 + 2] /= l; };
  const readAmp = (s) => 0.125 * Math.min(1.1, Math.max(0, sim.world.cone[sites[s].c])) ** 0.8;
  for (let s = 0; s < amp.length; s++) amp[s] = readAmp(s);
  for (let i = 0; i < n; i++) setR(i, coneAt(dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]));
  for (let f = 0; f < faces.length; f += 3) addFace(f);
  for (let i = 0; i < n; i++) unit(i);
  // Hollows and brows: height against a blurred copy of itself.
  let blur = Float32Array.from(radius), acc = new Float32Array(n), cnt = new Float32Array(n);
  for (let pass = 0; pass < 7; pass++) {
    acc.fill(0); cnt.fill(0);
    for (let f = 0; f < faces.length; f += 3) { const a = faces[f], b = faces[f + 1], c = faces[f + 2], s = blur[a] + blur[b] + blur[c]; acc[a] += s; acc[b] += s; acc[c] += s; cnt[a] += 3; cnt[b] += 3; cnt[c] += 3; }
    for (let i = 0; i < n; i++) blur[i] = acc[i] / cnt[i];
  }
  for (let i = 0; i < n; i++) { info[i * 2] = radius[i]; info[i * 2 + 1] = (radius[i] - blur[i]) * 160; }

  // The globe in 80 pieces, each one run of faces: where it is, how far it reaches to the side and up, and the cells it shows.
  const ico = icosphere(1), SPAN = faces.length / 80, pieces = [];
  for (let k = 0; k < 80; k++) {
    const d = [0, 1, 2].map((q) => ico.pos[ico.faces[k * 3] * 3 + q] + ico.pos[ico.faces[k * 3 + 1] * 3 + q] + ico.pos[ico.faces[k * 3 + 2] * 3 + q]), l = Math.hypot(...d), [x, y, z] = d.map((v) => v / l), has = new Uint8Array(N);
    let cos = 1, high = 1;
    for (let f = k * SPAN; f < (k + 1) * SPAN; f++) {
      const i = faces[f]; cos = Math.min(cos, x * dir[i * 3] + y * dir[i * 3 + 1] + z * dir[i * 3 + 2]); high = Math.max(high, base[i] + (mark[i] < 0 ? 0 : 0.15));
      for (let q = 0; q < 3; q++) has[cells[i * 3 + q]] = 1;
    }
    pieces.push({ dir: [x, y, z], reach: Math.acos(cos), high: high + 0.04, cells: Uint16Array.from(has.keys()).filter((c) => has[c]) }); // ice may lie .04 thick
  }

  return {
    pieces, runs, coneShape,
    n, dir, faces, cells, weights, position, normal, info, radius, weigh, bary, nearest, siteDir, amp, raft, turf, turfAt, seaR,
    heightAt: surface,
    seaRadius: () => 1 - 0.055 * Math.max(0, -sim.world.seaLevel()) ** 0.75,
    // Grow or wear down cones; returns the sites that changed enough to redraw.
    updateCones(dt) {
      const changed = [];
      for (let s = 0; s < amp.length; s++) {
        const want = readAmp(s), d = want - amp[s];
        if (Math.abs(d) < 0.002) continue;
        amp[s] += d * Math.min(1, dt * 1.5); changed.push(s);
        for (let k = 0; k < near[s].length; k++) { const i = near[s][k]; if (mark[i] !== s) continue; setR(i, amp[s] * nearShape[s][k]); normal[i * 3] = normal[i * 3 + 1] = normal[i * 3 + 2] = 0; info[i * 2] = radius[i]; }
        for (const f of nearFaces[s]) addFace(f, s);
        for (const i of near[s]) if (mark[i] === s) unit(i);
      }
      return changed;
    },
  };
}
