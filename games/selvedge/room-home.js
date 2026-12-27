// The carpet workshop: a carved upright loom, copper vats, hanks on a pole.
import * as THREE from 'three';
import { plaster, wood, copper, yarn, liquid, skeinGeometry, potGeometry, timber } from './room.js';
import { warpMesh } from './wool.js';

const DARK = [0.175, 0.098, 0.056], MID = [0.25, 0.15, 0.085], PALE = [0.40, 0.28, 0.17];
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
/** Takes everything off a stand that is about to be set up again. */
export const empty = (o) => { o.traverse((m) => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); o.clear(); };
export const uniforms = (d) => ({ d, open: false, level: 0.8, stir: { value: 0 }, bath: { value: new THREE.Color() }, wool: { value: new THREE.Color() } });

/** Vats that hold their dye, with a stick that goes round, and where they show on the screen. */
export function vats(kit, potGeo, mats, trim) {
  const group = new THREE.Group(), disc = new THREE.CircleGeometry(0.153, 48).rotateX(-Math.PI / 2), hanks = [skeinGeometry(kit.rng, { length: 0.44 }), skeinGeometry(kit.rng, { length: 0.44 })], v = new THREE.Vector3();
  const dyes = Array.from({ length: 8 }, (_, d) => {
    const o = uniforms(d);
    if (d) {
      o.vat = new THREE.Group();
      const pot = mesh(potGeo, mats[d % mats.length]); pot.rotation.y = d * 1.7;
      o.pool = new THREE.Mesh(disc, liquid({ uDye: o.bath, uStir: o.stir })); o.pool.receiveShadow = true;
      o.stick = mesh(new THREE.CylinderGeometry(0.0085, 0.011, 0.40, 9), wood('y', [0.40, 0.29, 0.19], 7));
      o.vat.add(pot, o.pool, o.stick); if (trim) o.vat.add(...trim());
      group.add(o.vat);
    }
    o.hank = mesh(hanks[d % 2], yarn({ uDye: o.wool })); o.hank.rotation.y = d * 2.1;
    group.add(o.hank);
    return o;
  });
  return {
    group, dyes, alive: dyes.flatMap((o) => (o.vat ? [o.pool, o.stick] : [])),
    stir(d) { dyes[d].stir.value = 1; },
    stores: (onScreen) => dyes.filter((o) => o.vat && o.open).map((o) => { const [x, y] = onScreen(o.vat.localToWorld(v.set(0, 0.12, 0))), [e] = onScreen(o.vat.localToWorld(v.set(0, 0.12, 0)).add({ x: 0.18 * o.vat.scale.x, y: 0, z: 0 })); return [o.d, x, y, e - x]; }),
    hankAt(x, y) { const o = dyes.find((q) => q.hank.visible && Math.abs(x - q.hank.position.x) < 0.062 && y < q.hank.position.y + 0.03 && y > q.hank.position.y - 0.46); return o ? o.d : -1; },
    draw(now, dt, tall) {
      for (const o of dyes) {
        const D = o.d ? o.level : 1;
        if (o.vat) {
          o.vat.visible = o.open;
          o.pool.position.y = 0.105 + 0.08 * Math.min(1.1, D); o.pool.scale.setScalar(0.94 + 0.1 * Math.min(1, D));
          const a = now * 0.25 + o.d * 2 + o.stir.value * Math.sin(now * 5) * 0.8;
          o.stick.position.set(Math.cos(a) * 0.075, 0.2, Math.sin(a) * 0.05); o.stick.rotation.set(0.42 * Math.sin(a), 0, -0.55 * Math.cos(a));
        }
        o.hank.visible = o.open && !tall; kit.wake(o.hank, o.pouring);
        const w = 0.44 + 0.40 * Math.min(1, D); o.hank.scale.set(w, 0.9 + 0.1 * Math.min(1, D), w);
      }
    },
  };
}
/** Which corner each vat stands in, on two steps either side. The last is for whatever else the room keeps there. */
export const CORNERS = [[1.87, 1], [-1.61, 0], [1.61, 0], [-1.59, 1], [1.59, 1], [-1.87, 0], [1.87, 0], [-1.87, 1]];

export function homeRoom(kit) {
  const { L, HALF, K, chalk, stand } = kit, group = new THREE.Group(), loom = new THREE.Group(), bench = new THREE.Group(), warp = warpMesh(), parts = {};
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), plaster()); wall.position.z = -0.62; wall.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), wood('x', [0.33, 0.235, 0.155], 4)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const metals = [copper(0), copper(0.18)];
  const dye = vats(kit, potGeometry(), metals, () => { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 24), metals[1]); ring.position.set(0, 0.125, 0.168); ring.rotation.x = 0.25; const lug = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), metals[1]); lug.position.set(0, 0.168, 0.164); return [ring, lug]; });
  group.add(wall, floor, loom, bench, dye.group);

  const room = {
    group, get alive() { return [...dye.alive, parts.batten, parts.slate, warp.mesh]; }, dyes: dye.dyes, stir: dye.stir, stores: dye.stores, hankAt: dye.hankAt,
    layout(a) {
      const t = L.tall, h = t ? Math.max(2.74 / a, 2.4) : Math.max(2.40, 4.05 / a);
      Object.assign(L, { h, beamR: t ? 0.115 : 0.072, tan: 0, floor: t ? -h * 0.30 - 0.3 : -0.40, bottom: t ? -h * 0.30 : -0.25, reach: HALF * 0.95 });
      L.beam = L.bottom + h - (t ? h * 0.078 : 0.105);
      L.rest = L.beam - (t ? 0.62 : 0.37);
      floor.position.set(0, L.floor, 2);
    },
    build() {
      empty(loom); empty(bench);
      const R = L.beamR, top = L.bottom + L.h + 0.3, w2 = wood('x', MID, 2), w3 = wood('x', PALE, 3), post = 0.185, turn = (r, l, m, x, y, z, n = 28) => { const o = mesh(new THREE.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2), m, x, y, z); loom.add(o); return o; };
      plaster.loom.value.set(-HALF - 0.15, HALF + 0.15, L.floor, top);
      for (const s of [-1, 1]) {
        loom.add(mesh(timber(post, top - L.floor, 0.16, 0.014, s + 2), wood('y', DARK, 1, { carve: [post / 2, 0.262] }), s * (HALF + post / 2 + 0.025), L.floor, -0.10));
        for (const y of [L.tan + 0.02, L.beam]) { // turned bosses where beam and post meet
          const p = [[0, 0.075], [0.016, 0.074], [0.026, 0.066], [0.030, 0.052], [0.046, 0.046], [0.052, 0.036], [0.052, 0.026], [0.066, 0.018], [0.070, 0.006], [0.070, 0]].map(([r, z]) => new THREE.Vector2(r, z));
          loom.add(mesh(new THREE.LatheGeometry(p.reverse(), 32).rotateX(Math.PI / 2), wood('x', MID, 11), s * (HALF + post / 2 + 0.025), y, -0.02));
        }
      }
      turn(R, 2 * HALF + 0.05, w2, 0, L.beam, -R + 0.016, 36);
      const slate = parts.slate = mesh(new THREE.PlaneGeometry(2 * HALF, 1.8 * R, 1, 16), chalk.mat, 0, L.beam, -R + 0.016);
      { const a = slate.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sqrt(R * R - a.getY(i) ** 2) + 0.0012); slate.geometry.computeVertexNormals(); }
      slate.castShadow = false; loom.add(slate);
      for (const s of [-1, 1]) for (const [x, r] of [[0.012, 0.010], [0.034, 0.005], [0.052, 0.008]]) turn(R + r, 0.013, w3, s * (HALF - x), L.beam, -R + 0.016);
      parts.roll = turn(1, 2 * HALF + 0.03, w2, 0, L.tan, -0.12, 40);
      for (const s of [-1, 1]) turn(0.07, 0.12, w3, s * (HALF + 0.07), L.tan, -0.12, 24);
      turn(0.014, 2 * HALF + 0.16, w3, 0, L.beam - R - 0.068, 0, 12); // lease rods
      turn(0.011, 2 * HALF + 0.12, w3, 0, L.beam - R - 0.108, -0.02, 12);
      const batten = parts.batten = new THREE.Group();
      const bar = new THREE.Mesh(timber(0.052, 2 * HALF + 0.10, 0.04, 0.012, 5).rotateZ(Math.PI / 2), wood('x', [0.32, 0.185, 0.10], 6, { carve: [0.026, 0.052] })); bar.position.set(HALF + 0.05, 0.085, 0.045);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 2 * HALF + 0.05, 8).rotateZ(Math.PI / 2), w3); lip.position.set(0, 0.004, 0.03);
      const reed = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0032, 0.07, 0.012), new THREE.MeshStandardMaterial({ color: 0x8a6a3c, roughness: 0.5 }), 128), m4 = new THREE.Matrix4();
      for (let i = 0; i < 128; i++) reed.setMatrixAt(i, m4.makeTranslation(-HALF + (i + 0.5) * 2 * K, 0.035, 0.035));
      batten.add(bar, lip, reed); batten.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      loom.add(batten, warp.mesh);

      const m = wood('x', [0.30, 0.205, 0.13], 9), front = wood('x', DARK, 8, { carve: [0.05, 0.10] });
      const plank = (x, y, z, w, d, seed, apron) => {
        const o = mesh(timber(0.040, w, d, 0.01, seed).rotateZ(Math.PI / 2).translate(w / 2, 0, 0), m); stand(o, x, y, z); o.position.y -= 0.021; bench.add(o);
        if (apron) { const f = mesh(timber(0.10, w * 0.97, 0.02, 0.004, seed).rotateZ(Math.PI / 2).translate(w * 0.485, 0, 0), front); f.position.copy(o.position).add({ x: 0, y: -0.07, z: d / 2 - 0.03 }); bench.add(f); }
      };
      if (L.tall) {
        const y = L.bottom + L.h * 0.024, up = L.bottom + L.h * 0.076;
        for (const o of dye.dyes) if (o.vat) { const back = o.d % 2 === 0; stand(o.vat, -1.14 + (o.d - 1) * 0.38, back ? up : y, back ? 0.35 : 0.62); o.vat.scale.setScalar(1.16); }
        plank(0, y, 0.62, 3.4, 0.36, 3); plank(0, up, 0.35, 3.4, 0.3, 5);
        return;
      }
      const steps = [[L.bottom + 0.10, 0.50], [L.bottom + 0.35, 0.22]];
      for (const o of dye.dyes) {
        if (o.vat) { const [x, r] = CORNERS[o.d]; stand(o.vat, x, ...steps[r]); o.vat.scale.setScalar(0.76); }
        const side = [1, -1, 1, -1, 1, 1, -1, -1][o.d], n = [0, 0, 1, 1, 2, 3, 2, 3][o.d];
        o.hank.position.set(side * (1.555 + n * 0.121), L.beam - 0.235, (n % 2) * 0.03);
      }
      for (const s of [-1, 1]) {
        bench.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 14).rotateZ(Math.PI / 2), wood('x', PALE, 8), s * 2.10, L.beam - 0.242, 0));
        plank(s * 1.96, ...steps[0], 0.94, 0.34, 3 + s, true); plank(s * 1.96, ...steps[1], 0.94, 0.28, 6 + s, true);
      }
    },
    hook(x, out) { out.set((x - 0.5) * 2 * HALF, L.beam - L.beamR - 0.05, 0.05); },
    pluck(a, b) { warp.u.uPluck.value.set(a, 2.4, 0, b); },
    hover(k) { warp.u.uHover.value = k; },
    draw({ dt, now, phase, edge, R }) {
      parts.roll.scale.set(1, R - 0.006, R - 0.006); parts.roll.position.z = -R;
      const wt = L.beam - L.beamR * 0.8, pl = warp.u.uPluck.value;
      warp.mesh.position.set(0, (edge + wt) / 2, -0.004); warp.mesh.scale.set(1, wt - edge, 1);
      pl.z += dt; pl.y *= Math.exp(-dt * 2.6);
      warp.u.uBuzz.value = phase > 0.88 ? Math.exp(-(phase - 0.88) * 40) : 0; warp.u.uShed.value = 0.8;
      const sat = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t); // the beater lifts away, then lands
      const lift = phase < 0.08 ? ease(phase / 0.08) : phase < 0.8 ? 1 + 0.12 * Math.sin(phase * 3) : phase < 0.86 ? 1.2 * (1 - sat((phase - 0.8) / 0.06) ** 2) : 0;
      parts.batten.position.set(0, edge + 0.012 + lift * 0.105, 0.012 + lift * 0.02); parts.batten.rotation.x = -0.10 * lift;
      dye.draw(now, dt, L.tall);
    },
  };
  return room;
}
