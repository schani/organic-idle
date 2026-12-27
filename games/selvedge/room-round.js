// The winter room: a ring of needles, two strands running to it, balls of wool in bowls, snow at the window.
import * as THREE from 'three';
import { boards, wood, yarn, ballGeometry, metal, enamel, timber } from './room.js';
import { patch } from './light.js';
import { TUBE } from './wool.js';
import { mesh, uniforms, empty, CORNERS } from './room-home.js';

const N = TUBE.n, R = TUBE.r, TAU = Math.PI * 2, HOOKS = 120, BITS = 26;
const PINE = [0.42, 0.29, 0.17], DARK = [0.17, 0.10, 0.06];
const mod = (a, n) => ((a % n) + n) % n;

const snow = () => patch(new THREE.MeshBasicMaterial(), {
  key: 'snow', vertHead: 'varying vec2 vU2;', vert: 'vU2 = uv;',
  fragHead: `varying vec2 vU2; float flakes(vec2 p, float s, float v) { p = p * s + vec2(sin(uNow * .3 + p.y * 3.) * .4, uNow * v); vec2 i = floor(p), f = fract(p) - .5, r = h22(i); f -= (r - .5) * .7; return smoothstep(.11, .03, length(f)) * step(.45, h21(i + 9.)); }`,
  colour: /* glsl */`
    vec2 p = vU2 * vec2(.62, .74);
    float hill = .20 + .05 * sin(p.x * 9. + 1.) + .02 * sin(p.x * 23.), far = .30 + .06 * sin(p.x * 6. + 4.) + .015 * vn(vec2(p.x * 60., 1.));
    vec3 c = mix(vec3(.55, .64, .76), vec3(.36, .46, .62), smoothstep(.2, .74, p.y));
    c = mix(c, vec3(.38, .47, .58), smoothstep(.006, -.006, p.y - far));
    float firs = 0.; for (int i = 0; i < 6; i++) { float x = .05 + float(i) * .105 + .03 * h21(vec2(float(i), 6.)), hh = .10 + .07 * h21(vec2(float(i), 8.)), y = (p.y - hill + .02) / hh; if (y > 0. && y < 1.) firs = max(firs, smoothstep(.004, -.004, abs(p.x - x) - (1. - y) * hh * .30 * (.75 + .25 * fract(y * -5.)))); }
    c = mix(c, vec3(.10, .15, .18), firs * .85);
    c = mix(c, vec3(.74, .81, .90), smoothstep(.006, -.006, p.y - hill));
    c += vec3(.9, .95, 1.) * (flakes(p, 34., .9) * .55 + flakes(p + 3., 22., .9) * .75 + flakes(p + 7., 13., .8) * .8);
    vec2 pane = abs(fract(vU2 * 2.) - .5) * 2.; float frost = smoothstep(.55, 1.05, max(pane.x, pane.y) + .35 * fbm(vU2 * 26.));
    diffuseColor.rgb = mix(c, vec3(.80, .87, .95), frost * .7) * .62;`,
});

export function roundRoom(kit) {
  const { L, chalk, stand, rng } = kit, group = new THREE.Group(), frame = new THREE.Group(), spin = new THREE.Group(), bench = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), boards()); wall.receiveShadow = true;
  const flurry = snow(), iron = enamel(), brass = metal(0xc89a4a), steel = metal(0xb9bfc4, 0.28);
  const balls = [ballGeometry(rng), ballGeometry(rng)], bowl = wood('x', PINE, 5), bowlGeo = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.10, 0.012], [0.155, 0.055], [0.178, 0.115], [0.184, 0.12], [0.174, 0.118], [0.150, 0.062], [0.09, 0.02], [0, 0.018]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const dyes = Array.from({ length: 8 }, (_, d) => {
    const o = uniforms(d); o.set = new THREE.Group(); o.ball = mesh(balls[d % 2], yarn({ uDye: o.wool })); o.ball.rotation.set(d, d * 2, 0);
    o.set.add(mesh(bowlGeo, bowl), o.ball); group.add(o.set);
    return o;
  });
  // the ring: a black band with brass edges, a hook for every other stitch, a carriage that runs round it
  const hookGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.12, 0], [0, 0.02, 0], [0, -0.004, 0.004], [0, -0.008, 0.012], [0, 0.002, 0.017], [0, 0.012, 0.014]].map((p) => new THREE.Vector3(...p))), 18, 0.0032, 5);
  const hooks = new THREE.InstancedMesh(hookGeo, steel, HOOKS); hooks.castShadow = true; hooks.frustumCulled = false;
  const carriage = new THREE.Group(), feed = new THREE.Object3D();
  carriage.add(mesh(timber(0.17, 0.115, 0.05, 0.02, 1), iron, 0, 0, 0), mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.03, 24).rotateX(Math.PI / 2), brass, 0, 0.062, 0.036), mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.15, 10).rotateZ(0.5), brass, 0.035, -0.02, 0.045), mesh(new THREE.TorusGeometry(0.011, 0.0035, 8, 18), brass, 0.072, -0.088, 0.045)); feed.position.set(0.072, -0.085, 0.048); carriage.add(feed);
  const strands = [0, 1].map(() => { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0062, 0.0062, 1, 6), patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), { key: 'strand', colour: 'diffuseColor.rgb *= .7 + .5 * abs(fract((vWP.x - vWP.y) * 90.) - .5) * 2.;' }), BITS); m.castShadow = true; m.frustumCulled = false; return m; });
  const lampOil = new THREE.Group(); let glass, flame, halo, pane;
  { const p = (l) => l.map(([x, y]) => new THREE.Vector2(x, y));
    lampOil.add(mesh(new THREE.LatheGeometry(p([[0, 0], [0.06, 0], [0.062, 0.012], [0.03, 0.03], [0.055, 0.05], [0.066, 0.075], [0.05, 0.1], [0.026, 0.11], [0.03, 0.125]]), 36), brass));
    glass = new THREE.Mesh(new THREE.LatheGeometry(p([[0.030, 0.12], [0.050, 0.16], [0.052, 0.19], [0.032, 0.25], [0.024, 0.31]]), 36), new THREE.MeshBasicMaterial({ color: 0x5a3514, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.012, 0.030, 0.012).translate(0, 0.172, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.75) }));
    halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).translate(0, 0.17, 0.03), patch(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), { key: 'halo', vertHead: 'varying vec2 vU2;', vert: 'vU2 = uv;', fragHead: 'varying vec2 vU2;', colour: 'float r = length(vU2 - .5) * 2.; diffuseColor = vec4(vec3(1., .55, .18) * (.42 * exp(-r * 6.5) + .10 * exp(-r * 2.6)) * smoothstep(1., .6, r), 1.);' }));
    lampOil.add(glass, flame, halo); }
  group.add(wall, frame, spin, bench, hooks, carriage, ...strands, lampOil);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), a3 = new THREE.Vector3(), prev = new THREE.Vector3(), mid = new THREE.Vector3(), long = new THREE.Vector3(1, 1, 1), b3 = new THREE.Vector3(), tmpC = new THREE.Vector3(), eye = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const jump = { a: -99, b: -99, y: 0 }; let hot = -9, drift = 1;
  const phi = (k) => ((k - room.front) / N) * TAU;
  const room = {
    group, get alive() { return [spin, hooks, carriage, ...strands, flame, glass, halo, pane]; }, dyes, front: 60, lamp: [1.75, 1.6, 0.55],
    layout(a) {
      const t = L.tall, h = t ? Math.max(2.36 / a, 2.4) : Math.max(2.40, 4.05 / a);
      Object.assign(L, { h, beamR: t ? 0.10 : 0.066, tan: 0, floor: -2, bottom: t ? -h * 0.30 : -0.25, reach: R * 0.7 });
      L.beam = L.bottom + h - (t ? h * 0.078 + 0.10 : 0.235);
      L.rest = L.beam - L.beamR - (t ? 0.17 : 0.125);
      wall.position.z = -2 * R - 0.12;
      room.lamp = [t ? 0.95 : 1.62, L.beam - 0.1, 0.75];
    },
    build() {
      empty(frame); empty(spin); empty(bench);
      const H = 2 * L.beamR, ring = (r, tube, y, m) => { const o = mesh(new THREE.TorusGeometry(r, tube, 10, 120).rotateX(Math.PI / 2), m, 0, y, -R); frame.add(o); };
      const band = mesh(new THREE.CylinderGeometry(R + 0.030, R + 0.030, H, 120, 1, true), iron, 0, L.beam, -R); frame.add(band);
      frame.add(mesh(new THREE.RingGeometry(R - 0.10, R + 0.03, 120).rotateX(-Math.PI / 2), iron, 0, L.beam + L.beamR, -R));
      ring(R + 0.032, 0.0075, L.beam + L.beamR, brass); ring(R + 0.032, 0.0055, L.beam - L.beamR, brass);
      const names = mesh(new THREE.CylinderGeometry(R + 0.0315, R + 0.0315, H * 0.92, 120, 1, true), chalk.mat); names.castShadow = false; spin.add(names); spin.position.set(0, L.beam, -R);
      // the stand behind, an arm over the top, and the eyes the strands run through
      const w = wood('y', DARK, 2), arm = L.beam + (L.tall ? 0.40 : 0.20);
      for (const s of [-1, 1]) frame.add(mesh(new THREE.CylinderGeometry(0.030, 0.036, 6, 16), w, s * (R * 0.72), arm - 3, -2 * R + 0.05));
      frame.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.58, 14).rotateZ(Math.PI / 2), brass, 0, arm, -0.55));
      for (const [i, x] of [-1.24, -1.12, 1.24, 1.12].entries()) { const e = eye[i].set(x, arm - 0.03, -0.55); frame.add(mesh(new THREE.TorusGeometry(0.020, 0.005, 8, 20), brass, e.x, e.y, e.z)); }
      const window_ = new THREE.Group(); pane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.74), flurry); const sash = wood('y', PINE, 7), sx = wood('x', PINE, 8); window_.add(pane);
      for (const x of [-0.33, 0, 0.33]) window_.add(mesh(new THREE.BoxGeometry(x ? 0.07 : 0.022, 0.86, 0.05), sash, x, 0, 0.02)); for (const y of [-0.39, 0, 0.39]) window_.add(mesh(new THREE.BoxGeometry(0.72, y ? 0.07 : 0.022, 0.05), sx, 0, y, 0.02)); window_.add(mesh(new THREE.BoxGeometry(0.86, 0.035, 0.14), sx, 0, -0.44, 0.05));
      window_.scale.setScalar(L.tall ? 1.25 : 1.15);
      stand(window_, L.tall ? -0.62 : -1.60, L.bottom + L.h - (L.tall ? 0.62 : 0.53), wall.position.z + 0.06); bench.add(window_);
      const m = wood('x', PINE, 9), plank = (x, y, z, w_, d, seed) => { const o = mesh(timber(0.040, w_, d, 0.01, seed).rotateZ(Math.PI / 2).translate(w_ / 2, 0, 0), m); stand(o, x, y, z); o.position.y -= 0.021; bench.add(o); };
      lampOil.scale.setScalar(L.tall ? 1.3 : 1);
      if (L.tall) {
        const y = L.bottom + L.h * 0.024, up_ = L.bottom + L.h * 0.076;
        for (const o of dyes) { const back = o.d % 2 === 1; stand(o.set, -1.0 + o.d * 0.286, back ? up_ : y, back ? 0.35 : 0.62); o.set.scale.setScalar(0.88); }
        plank(0, y, 0.62, 3.4, 0.36, 3); plank(0, up_, 0.35, 3.4, 0.3, 5);
        stand(lampOil, 0.86, L.beam + 0.04, -0.9);
        return;
      }
      const steps = [[L.bottom + 0.09, 0.50], [L.bottom + 0.36, 0.22]];
      for (const o of dyes) { const [x, r] = CORNERS[o.d]; stand(o.set, Math.sign(x) * (Math.abs(x) - 0.12) * 1.02, ...steps[r]); o.set.scale.setScalar(0.86); }
      for (const s of [-1, 1]) { plank(s * 1.80, ...steps[0], 1.10, 0.36, 3 + s); plank(s * 1.80, ...steps[1], 1.10, 0.30, 6 + s); }
      plank(1.80, L.beam - 0.42, -0.35, 0.95, 0.26, 4); stand(lampOil, 1.50, L.beam - 0.42, -0.35);
    },
    stir(d) { dyes[d].stir.value = 1; },
    stores: (onScreen) => dyes.filter((o) => o.open).map((o) => { const [x, y] = onScreen(o.set.localToWorld(v.set(0, 0.12, 0))), [e] = onScreen(o.set.localToWorld(v.set(0, 0.12, 0)).add({ x: 0.17, y: 0, z: 0 })); return [o.d, x, y, e - x]; }),
    /** A line of sight meets the tube. */
    hit(x, y, eyeAt, edge) {
      const dx = x - eyeAt.x, dy = y - eyeAt.y, dz = -eyeAt.z, cz = eyeAt.z + R, a = dx * dx + dz * dz, b = eyeAt.x * dx + cz * dz, c = eyeAt.x ** 2 + cz * cz - R * R, disc = b * b - a * c;
      if (disc < 0) return { k: -1, s: 0, y };
      const t = (-b - Math.sqrt(disc)) / a, X = eyeAt.x + dx * t, Y = eyeAt.y + dy * t, Z = eyeAt.z + dz * t + R;
      return { k: mod(room.front + (Math.atan2(X, Z) / TAU) * N, N), s: (edge - Y) / TUBE.row, y: Y };
    },
    point(k, s, edge, out) { const p = phi(k); return out.set(Math.sin(p) * R, edge - s * TUBE.row, Math.cos(p) * R - R); },
    /** Stitches from the front of the tube, negative to the left. */
    away: (k) => mod(k - room.front + N / 2, N) - N / 2,
    zone: (p, view) => (p.y > L.beam + L.beamR + 0.02 ? 'room' : p.y > L.beam - L.beamR ? 'beam' : p.s < 0.6 ? 'warp' : p.s < view.shown ? 'cloth' : 'room'),
    spin(dx) { room.front = mod(room.front - (dx / (R * TAU)) * N, N); drift = 0; },
    hook(x, out) { const p = phi(x * 256); out.set(Math.sin(p) * (R + 0.05), L.beam - L.beamR - 0.01, Math.cos(p) * (R + 0.05) - R); },
    pluck(a, b) { jump.a = a; jump.b = b; jump.y = 1; },
    hover(k) { hot = k; },
    draw({ c, dt, now, phase, edge, still }) {
      drift += ((still ? 0 : 1) - drift) * (1 - Math.exp(-dt * 0.5)); room.front = mod(room.front + dt * 1.6 * drift, N);
      spin.rotation.y = -(room.front / N) * TAU;
      jump.y *= Math.exp(-dt * 3.2);
      const at = phase * N;
      for (let i = 0; i < HOOKS; i++) {
        const k = i * 2 + 1, p = phi(k), d = mod(k - at + N / 2, N) - N / 2; // hooks rise ahead of the carriage and draw the loop as it passes
        const lift = 0.030 * Math.exp(-(((d - 7) / 5) ** 2)) - 0.012 * Math.exp(-(((d + 3) / 3) ** 2));
        const n = (j) => Math.abs(mod(k - j + N / 2, N) - N / 2), poke = jump.y * 0.05 * Math.sin(now * 40) * ((jump.a >= 0 && n(jump.a) < 3) || (jump.b >= 0 && n(jump.b) < 3)) + (hot >= 0 && n(hot) < 1.6 ? 0.022 : 0);
        m4.compose(v.set(Math.sin(p) * (R + 0.004), edge + 0.004 + lift + poke, Math.cos(p) * (R + 0.004) - R), q.setFromAxisAngle(up, p), one); hooks.setMatrixAt(i, m4);
      }
      hooks.instanceMatrix.needsUpdate = true;
      const p = phi(at); carriage.position.set(Math.sin(p) * (R + 0.055), L.beam - 0.005, Math.cos(p) * (R + 0.055) - R); carriage.rotation.y = p; carriage.updateMatrixWorld();
      for (const o of dyes) {
        o.set.visible = o.open; const r = (o.d ? 0.42 + 0.58 * Math.min(1, o.level) : 1) * (1 + 0.05 * o.stir.value * Math.sin(now * 20));
        o.ball.scale.setScalar(r); o.ball.position.y = 0.03 + 0.142 * r;
        const run = c.pair.indexOf(o.d); if (run >= 0) o.ball.rotation.x += dt * 1.1;
        kit.wake(o.ball, run >= 0 || o.pouring || o.stir.value > 0.01);
      }
      // each strand climbs from its ball to an eye, over, and down to the carriage
      c.pair.forEach((d, i) => {
        const e = eye[(dyes[d].set.position.x > 0 ? 2 : 0) + i], from = dyes[d].set.localToWorld(a3.set(0, 0.17, 0.05)), to = feed.getWorldPosition(b3), m = strands[i];
        m.material.color.copy(dyes[d].wool.value);
        const along = (t, out) => { if (t < 0.5) { out.lerpVectors(from, e, t * 2); out.x += Math.sin(t * TAU) * 0.05 * Math.sin(now * 2.3 + i); out.y -= Math.sin(t * TAU) * 0.03; } else { const u = t * 2 - 1; out.lerpVectors(e, to, u); out.y -= Math.sin(u * Math.PI) * 0.045; } return out; };
        along(0, prev);
        for (let j = 0; j < BITS; j++) { const next = along((j + 1) / BITS, tmpC), len = prev.distanceTo(next); q.setFromUnitVectors(up, v.subVectors(next, prev).normalize()); long.y = len * 1.04; m4.compose(mid.addVectors(prev, next).multiplyScalar(0.5), q, long); m.setMatrixAt(j, m4); prev.copy(next); }
        m.instanceMatrix.needsUpdate = true;
      });
    },
  };
  return room;
}
