// The silk court: whitewash, vine shade, glazed bowls, and a warp that is already dyed when the shuttle comes to it.
import * as THREE from 'three';
import { limewash, wood, glaze, timber, vineGeometry, metal, merge } from './room.js';
import { patch } from './light.js';
import { warpMesh } from './wool.js';
import { mesh, vats, empty, CORNERS } from './room-home.js';

const BLUE = [0.10, 0.36, 0.40], WALNUT = [0.20, 0.12, 0.075], BOX = [0.52, 0.38, 0.22];

function bowlGeometry(r = 0.17, h = 0.2) {
  const p = [[0.0, 0.02], [0.44, 0.0], [0.47, 0.06], [0.50, 0.10], [0.78, 0.26], [0.96, 0.52], [1.03, 0.80], [1.06, 0.98], [1.08, 1.0], [1.05, 1.02], [1.0, 0.98], [0.95, 0.80], [0.90, 0.6]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x * r, y * h)), 56);
}
/** A flat willow basket. */
function basketGeometry() {
  const g = [];
  for (let j = 0; j < 6; j++) g.push(new THREE.TorusGeometry(0.13 + j * 0.009, 0.010, 6, 40).rotateX(Math.PI / 2).translate(0, 0.012 + j * 0.017, 0));
  for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; g.push(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 5).rotateZ(-0.4).translate(0.155, 0.055, 0).rotateY(a)); }
  g.push(new THREE.CylinderGeometry(0.14, 0.13, 0.02, 30).translate(0, 0.02, 0));
  return merge(g);
}

export function ikatRoom(kit) {
  const { L, HALF, K, chalk, stand, rng } = kit, group = new THREE.Group(), loom = new THREE.Group(), bench = new THREE.Group(), warp = warpMesh([0.93, 0.90, 0.82]), parts = {};
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), limewash()); wall.position.z = -0.62; wall.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), limewash()); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const dye = vats(kit, bowlGeometry(), [glaze()]);
  const basket = new THREE.Group(), cocoons = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8).scale(0.034, 0.022, 0.022), patch(new THREE.MeshStandardMaterial({ color: 0xf6eed8, roughness: 0.8 }), { key: 'cocoon', colour: 'diffuseColor.rgb *= .84 + .2 * vn(vWP.xy * 260.);' }), 46);
  cocoons.castShadow = cocoons.receiveShadow = true;
  const nest = Array.from({ length: 46 }, (_, i) => { const a = rng.next() * 6.283, r = 0.12 * Math.sqrt(rng.next()) * (1 - i / 90); return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 0.05 + i * 0.0022 + 0.01 * rng.next(), Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-0.4, 0.4), rng.next() * 6.283, rng.range(-0.3, 0.3))), new THREE.Vector3(1, 1, 1)); });
  nest.forEach((m, i) => cocoons.setMatrixAt(i, m));
  basket.add(mesh(basketGeometry(), wood('x', [0.50, 0.36, 0.20], 12)), cocoons);
  const vineMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { key: 'vine', vert: 'transformed.xz += vec2(sin(uNow * .9 + position.x * 9.), cos(uNow * .7 + position.x * 7.)) * .010 * (.2 - position.y) * 2.;', vertHead: 'uniform float uNow;', after: 'outgoingLight += diffuseColor.rgb * vec3(1.1, 1.3, .3) * .30 * max(0., -dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), vec3(0., 0., 1.)) + .5);' });
  const vines = [vineGeometry(rng, 0.95, 0.40, 90), vineGeometry(rng, 0.95, 0.34, 80)].map((g) => mesh(g, vineMat));
  group.add(wall, floor, loom, bench, dye.group, basket, ...vines);

  return {
    group, get alive() { return [...dye.alive, parts.batten, parts.shuttle, parts.line, parts.slate, warp.mesh, ...vines]; }, dyes: dye.dyes, stir: dye.stir, stores: dye.stores, hankAt: dye.hankAt,
    layout(a) {
      const t = L.tall, h = t ? Math.max(2.74 / a, 2.4) : Math.max(2.40, 4.05 / a);
      Object.assign(L, { h, beamR: t ? 0.105 : 0.060, tan: 0, floor: t ? -h * 0.30 - 0.3 : -0.40, bottom: t ? -h * 0.30 : -0.25, reach: HALF * 0.95 });
      L.beam = L.bottom + h - (t ? h * 0.078 : 0.095);
      L.rest = L.beam - (t ? 1.25 : 0.86);
      floor.position.set(0, L.floor, 2);
    },
    build() {
      empty(loom); empty(bench);
      const R = L.beamR, top = L.bottom + L.h + 0.3, blue = wood('y', WALNUT, 1, { coat: BLUE }), dark = wood('x', WALNUT, 2), pale = wood('x', BOX, 3), brass = metal(0xc79a4e), px = HALF + 0.095;
      const turn = (r, l, m, x, y, z, n = 28) => { const o = mesh(new THREE.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2), m, x, y, z); loom.add(o); return o; };
      // slim turned posts
      const H = top - L.floor, prof = [], every = 0.56, bump = (u, c, w, h) => h * Math.max(0, 1 - ((u - c) / w) ** 2) ** 0.5;
      for (let i = 0; i <= 420; i++) { const y = (i / 420) * H, u = ((y - L.tan + L.floor + 40 * every) % every) / every; prof.push(new THREE.Vector2(0.036 + 0.012 * Math.sin(Math.PI * Math.min(1, u / 0.78)) + bump(u, 0.89, 0.055, 0.030) + bump(u, 0.80, 0.014, 0.018) + bump(u, 0.98, 0.014, 0.018), y)); }
      for (const s of [-1, 1]) loom.add(mesh(new THREE.LatheGeometry(prof, 28), blue, s * px, L.floor, -0.08));
      turn(R, 2 * px + 0.10, dark, 0, L.beam, -R + 0.016, 36);
      const slate = parts.slate = mesh(new THREE.PlaneGeometry(2 * HALF, 1.9 * R, 1, 16), chalk.mat, 0, L.beam, -R + 0.016);
      { const a = slate.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sqrt(R * R - a.getY(i) ** 2) + 0.0012); slate.geometry.computeVertexNormals(); }
      slate.castShadow = false; loom.add(slate);
      for (const s of [-1, 1]) turn(R + 0.008, 0.016, brass, s * (HALF + 0.012), L.beam, -R + 0.016);
      parts.roll = turn(1, 2 * HALF + 0.03, dark, 0, L.tan, -0.12, 40);
      turn(0.010, 2 * HALF + 0.14, pale, 0, L.beam - R - 0.055, 0, 12);
      parts.line = turn(0.0045, 2 * HALF + 0.05, brass, 0, 0, 0.012, 8); // the wire that marks how far the dyer has come
      const batten = parts.batten = new THREE.Group(), bar = new THREE.Mesh(timber(0.036, 2 * HALF + 0.12, 0.03, 0.01, 5).rotateZ(Math.PI / 2), wood('x', WALNUT, 6)); bar.position.set(HALF + 0.06, 0.078, 0.04);
      const reed = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0022, 0.066, 0.010), new THREE.MeshStandardMaterial({ color: 0xc9ad78, roughness: 0.45 }), 170), m4 = new THREE.Matrix4();
      for (let i = 0; i < 170; i++) reed.setMatrixAt(i, m4.makeTranslation(-HALF + ((i + 0.5) * 2 * HALF) / 170, 0.032, 0.032));
      batten.add(bar, reed); batten.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      const hull = new THREE.SphereGeometry(1, 28, 14).scale(0.15, 0.020, 0.026); { const a = hull.attributes.position; for (let i = 0; i < a.count; i++) { const f = Math.abs(a.getX(i)) / 0.15; a.setY(i, a.getY(i) * (1 - 0.35 * f)); a.setZ(i, a.getZ(i) * (1 - 0.35 * f)); } hull.computeVertexNormals(); }
      const shuttle = parts.shuttle = new THREE.Group(); shuttle.add(mesh(hull, pale), mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.10, 12).rotateZ(Math.PI / 2), patch(new THREE.MeshStandardMaterial({ color: 0xb5302e, roughness: 0.5 }), { key: 'plain' }), 0, 0.004, 0.020));
      for (const s of [-1, 1]) shuttle.add(mesh(new THREE.ConeGeometry(0.010, 0.034, 12).rotateZ(-s * Math.PI / 2), brass, s * 0.152));
      loom.add(batten, shuttle, warp.mesh);

      const step = (x, y, z, w, d) => { const o = mesh(new THREE.BoxGeometry(w, 0.5, d, 1, 1, 1), limewash()); stand(o, x, y, z); o.position.y -= 0.25; bench.add(o); };
      vines.forEach((v, i) => { v.position.set((i ? 1 : -1) * (L.tall ? 1.42 : 2.10), L.bottom + L.h + 0.03, 0.16); v.scale.set(i ? -1 : 1, 1, 1); });
      if (L.tall) {
        const y = L.bottom + L.h * 0.024, up = L.bottom + L.h * 0.076;
        for (const o of dye.dyes) if (o.vat) { const back = o.d % 2 === 0; stand(o.vat, -1.14 + (o.d - 1) * 0.38, back ? up : y, back ? 0.35 : 0.62); o.vat.scale.setScalar(1.10); }
        basket.visible = false;
        step(0, y, 0.62, 3.4, 0.36); step(0, up, 0.35, 3.4, 0.3);
        return;
      }
      const steps = [[L.bottom + 0.10, 0.50], [L.bottom + 0.35, 0.22]];
      for (const o of dye.dyes) {
        if (o.vat) { const [x, r] = CORNERS[o.d]; stand(o.vat, x, ...steps[r]); o.vat.scale.setScalar(0.74); }
        const side = [1, -1, 1, -1, 1, 1, -1, -1][o.d], n = [0, 0, 1, 1, 2, 3, 2, 3][o.d];
        o.hank.position.set(side * (1.50 + n * 0.121), L.beam - 0.235, (n % 2) * 0.03);
      }
      basket.visible = true; stand(basket, CORNERS[0][0], ...steps[1]); basket.scale.setScalar(0.80);
      for (const s of [-1, 1]) { bench.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 14).rotateZ(Math.PI / 2), wood('x', BOX, 8), s * 2.05, L.beam - 0.242, 0)); step(s * 2.02, ...steps[0], 1.06, 0.36); step(s * 2.02, ...steps[1], 1.06, 0.30); }
    },
    hook(x, out) { out.set((x - 0.5) * 2 * HALF, L.beam - L.beamR - 0.05, 0.05); },
    pluck(a, b) { warp.u.uPluck.value.set(a, 2.4, 0, b); },
    hover(k) { warp.u.uHover.value = k; },
    draw({ s, dt, now, phase, edge, R, dir, painted }) {
      parts.roll.scale.set(1, R - 0.006, R - 0.006); parts.roll.position.z = -R;
      const wt = L.beam - L.beamR * 0.8, pl = warp.u.uPluck.value;
      warp.mesh.position.set(0, (painted + wt) / 2, -0.004); warp.mesh.scale.set(1, wt - painted, 1); parts.line.position.y = painted + 0.004;
      pl.z += dt; pl.y *= Math.exp(-dt * 2.6); warp.u.uShed.value = 0.5;
      const sat = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
      const lift = phase < 0.10 ? ease(phase / 0.10) : phase < 0.78 ? 1 : phase < 0.86 ? 1 - ease(sat((phase - 0.78) / 0.08)) : 0;
      parts.batten.position.set(0, edge + 0.006 + lift * 0.14, 0.012 + lift * 0.03); parts.batten.rotation.x = -0.12 * lift;
      const f = ease(sat((phase - 0.10) / 0.56)); // thrown across once a row
      parts.shuttle.position.set(dir * (-1 + 2 * f) * (HALF + 0.045), edge + 0.035, 0.055); parts.shuttle.visible = phase < 0.72 || !L.tall;
      const n = Math.max(3, Math.round(46 * Math.min(1, s.moths))); if (n !== cocoons.count) { cocoons.count = n; kit.touch(cocoons); }
      dye.draw(now, dt, L.tall);
    },
  };
}
