// The camera: a point on the sand it looks at, a bearing, a tilt and a distance. Left alone it wanders.
import * as THREE from 'three';

const N = 256, PI = Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
const turn = (a, b) => { const d = (b - a) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeRig(eye, cam, land, scenes) {
  const go = { yaw: 0, tilt: 0, x: 0, z: 0, dist: 0 }; // speeds
  let want = eye.dist, flight = null, lift = 0, quiet = 0, act = null, cut = () => {}, wander = true, due = false;
  const p = V(), q = V(); let moved = 0; const beat = () => { const t = performance.now(), e = clamp((t - moved) / 1000, 0.008, 0.1); moved = t; return e; };

  function place(dt) {
    const k = 1 - Math.exp(-dt * 3), ground = land.height(eye.x, eye.z); eye.y += (ground + (eye.up ?? 0) - eye.y) * k;
    const low = mix(-0.12, 0.55, smooth(70, 210, eye.dist)); eye.tilt = clamp(eye.tilt, low, 1.5);
    // look over whatever dune stands in between
    let need = 0; const ax = -Math.cos(eye.yaw), az = -Math.sin(eye.yaw), c0 = Math.cos(eye.tilt) * eye.dist, aim = eye.y + 0.45;
    for (let i = 2; i <= 18; i++) { const d = (c0 * i) / 18; need = Math.max(need, Math.atan2(land.height(eye.x + ax * d, eye.z + az * d) + 0.25 + 0.02 * d - aim, d)); }
    const over = clamp(need - eye.tilt, 0, 1.2); lift += (over - lift) * (1 - Math.exp(-dt * (over > lift ? 5 : 1.6)));
    const t = Math.min(1.52, eye.tilt + lift), c = Math.cos(t), x = eye.x + ax * c * eye.dist, z = eye.z + az * c * eye.dist; let y = eye.y + 0.45 + Math.sin(t) * eye.dist;
    const floor = Math.max(land.height(x, z), land.height(x + 0.5, z), land.height(x, z + 0.5), land.height(x - 0.5, z), land.height(x, z - 0.5)) + 0.2; if (y < floor) y = floor;
    cam.position.set(x, y, z); cam.lookAt(eye.x, eye.y + 0.45, eye.z); if (t > 1.5) cam.up.set(Math.cos(eye.yaw), 0, Math.sin(eye.yaw)); else cam.up.set(0, 1, 0);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  }

  function pick(sx, sy) { // where on the sand a point of the screen lies
    q.set(sx * 2 - 1, 1 - sy * 2, 0.5).unproject(cam).sub(cam.position).normalize(); p.copy(cam.position); let d = 0, last = 0;
    for (let i = 0; i < 260; i++) {
      const X = p.x + q.x * d, Y = p.y + q.y * d, Z = p.z + q.z * d, gap = Y - land.height(X, Z);
      if (gap < 0.01) { let a = last, b = d; for (let j = 0; j < 14; j++) { const m = (a + b) / 2; if (p.y + q.y * m - land.height(p.x + q.x * m, p.z + q.z * m) > 0) a = m; else b = m; } return { x: p.x + q.x * b, z: p.z + q.z * b, d: b }; }
      last = d; d += Math.max(0.05, gap * 0.45, d * 0.004); if (d > 900) return null;
    }
    return null;
  }
  function project(x, y, z) { p.set(cam.position.x + toward(cam.position.x, x), y, cam.position.z + toward(cam.position.z, z)); const d = p.distanceTo(cam.position); p.project(cam); return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, d, seen: p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 }; }
  function hidden(x, y, z) { // is a dune in the way
    const c = cam.position, dx = toward(c.x, x), dz = toward(c.z, z), dy = y - c.y; for (let i = 1; i < 24; i++) { const t = i / 24; if (land.height(c.x + dx * t, c.z + dz * t) > c.y + dy * t + 0.1) return true; } return false;
  }

  const rig = {
    pick, project, hidden, get quiet() { return quiet; }, get showing() { return act; }, get wandering() { return wander; }, set wandering(v) { wander = v; if (!v) act = null; }, onCut(f) { cut = f; },
    touch() { quiet = 0; if (act || flight) want = eye.dist; act = null; flight = null; eye.up = 0; },
    held: false, release() { rig.held = false; if (performance.now() - moved > 90) go.yaw = go.tilt = go.x = go.z = 0; },
    orbit(dx, dy) { rig.touch(); const e = beat(); go.yaw = clamp(mix(go.yaw, -dx / e, 0.4), -2.5, 2.5); go.tilt = clamp(mix(go.tilt, dy / e, 0.4), -1.2, 1.2); go.x = go.z = 0; eye.yaw -= dx; eye.tilt += dy; },
    pan(dx, dy) { rig.touch(); rig.follow = null; const e = beat(), k = eye.dist * 0.9, c = Math.cos(eye.yaw), s = Math.sin(eye.yaw), f = 1 / Math.max(0.35, Math.sin(Math.max(eye.tilt, 0.2))), mx = (s * dx + c * dy * f) * k, mz = (-c * dx + s * dy * f) * k, top = eye.dist * 1.6; eye.x += mx; eye.z += mz; go.x = clamp(mix(go.x, mx / e, 0.4), -top, top); go.z = clamp(mix(go.z, mz / e, 0.4), -top, top); go.yaw = go.tilt = 0; },
    zoom(k, sx = 0.5, sy = 0.5) { const w = want; rig.touch(); want = clamp(w * k, 1.6, 250); if (!rig.follow && k < 1) { const g = pick(sx, sy); if (g && g.d < 500) { const m = (1 - want / w) * 0.8; rig.pull = { x: eye.x + toward(eye.x, g.x) * m, z: eye.z + toward(eye.z, g.z) * m }; } } },
    fly(to, secs = 2.6) { rig.touch(); rig.follow = to.follow ?? null; flight = { t: 0, secs, a: { ...eye }, b: { dist: eye.dist, tilt: eye.tilt, yaw: eye.yaw, ...to } }; },
    follow: null, pull: null,
    update(dt, busy) {
      quiet += dt; if (busy) quiet = Math.min(quiet, 5);
      const drag = Math.exp(-dt * 4.2);
      if (flight) {
        const f = flight; f.t += dt / f.secs; const t = smooth(0, 1, Math.min(1, f.t)), goal = rig.follow?.() ?? f.b, far = Math.hypot(toward(f.a.x, goal.x), toward(f.a.z, goal.z)), hop = Math.sin(Math.min(1, f.t) * PI) * clamp(far - 20, 0, 90) * 0.55;
        eye.x = f.a.x + toward(f.a.x, goal.x) * t; eye.z = f.a.z + toward(f.a.z, goal.z) * t; eye.dist = want = mix(f.a.dist, f.b.dist, t) + hop; eye.tilt = mix(f.a.tilt, f.b.tilt, t) + hop * 0.006; eye.yaw = f.a.yaw + turn(f.a.yaw, f.b.yaw) * t;
        if (f.t >= 1) { flight = null; want = eye.dist = f.b.dist; }
      } else if (act) {
        act.t += dt; const a = act, at = a.at?.(); if (a.at && !at) act = null; else { if (at) { const k = 1 - Math.exp(-dt * 1.6); eye.x += toward(eye.x, at.x) * k; eye.z += toward(eye.z, at.z) * k; } eye.yaw += a.yaw * dt; eye.tilt += a.tilt * dt; eye.dist = want = eye.dist * Math.exp(a.zoom * dt); eye.x += (a.dx ?? 0) * dt; eye.z += (a.dz ?? 0) * dt; if (a.t > a.secs) due = true; }
      } else {
        if (!rig.held) { eye.yaw += go.yaw * dt; eye.tilt += go.tilt * dt; eye.x += go.x * dt; eye.z += go.z * dt; go.yaw *= drag; go.tilt *= drag; go.x *= drag; go.z *= drag; }
        const k = 1 - Math.exp(-dt * 9), gap = Math.abs(Math.log(want / eye.dist)); eye.dist *= Math.exp(Math.log(want / eye.dist) * k); if (rig.pull) { eye.x += toward(eye.x, rig.pull.x) * k; eye.z += toward(eye.z, rig.pull.z) * k; if (gap < 0.01) rig.pull = null; }
        const at = rig.follow?.(); if (rig.follow && !at) rig.follow = null; if (at) { const k = 1 - Math.exp(-dt * 3); eye.x += toward(eye.x, at.x) * k; eye.z += toward(eye.z, at.z) * k; }
        eye.yaw += 0.010 * smooth(2.5, 7, quiet) * dt; // a slow drift
        if (wander && quiet > 38) due = true;
      }
      eye.x = ((eye.x % N) + N) % N; eye.z = ((eye.z % N) + N) % N;
      if (dt > 0 || !rig.placed) { place(rig.placed ? dt : 1e9); rig.placed = true; }
    },
    begin(shot) { Object.assign(eye, { x: shot.x, z: shot.z, yaw: shot.eye.yaw, tilt: shot.eye.tilt, dist: shot.eye.dist, up: 0 }); want = eye.dist; eye.y = land.height(eye.x, eye.z); lift = 0; rig.placed = false; },
    leave() { quiet = 1e3; }, hurry() { if (act && act.t > 7) due = true; }, stir() { if (quiet > 1) quiet = 1; }, turnPage() { if (due) { due = false; cut(); next(); } },
  };
  function next() { const s = scenes(act?.name); if (!s) return; rig.begin(s); act = { ...s, t: 0 }; rig.follow = null; flight = null; }
  return rig;
}
