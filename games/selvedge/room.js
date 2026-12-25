// Plaster, wood, copper and wool: everything in the room that is not the cloth itself.
import * as THREE from 'three';
import { patch, NOISE } from './light.js';

const std = (o) => new THREE.MeshStandardMaterial(o);

export function plaster() {
  return patch(std({ color: 0xffffff, roughness: 0.95 }), {
    key: 'plaster', uniforms: { uLoom: (plaster.loom = { value: new THREE.Vector4(-1.5, 1.5, 0, 2.3) }) },
    fragHead: 'uniform vec4 uLoom; float hgt(vec2 p) { return fbm(p * 1.7) * .6 + fbm(p * vec2(5., 7.) + 3.) * .28 + vn(p * 90.) * .018; }',
    colour: /* glsl */`
      vec2 p = vWP.xy;
      float a = fbm(p * .9), b = fbm(p * 3.1 + 8.);
      diffuseColor.rgb = mix(vec3(.80, .735, .635), vec3(.90, .855, .775), smoothstep(.25, .7, a));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .60, .48), smoothstep(.56, .82, b) * .35);
      diffuseColor.rgb *= .97 + .06 * vn(p * 140.);
      // damp and scuffs near the floor, and the loom keeps light off the wall behind it
      diffuseColor.rgb *= mix(.80, 1., smoothstep(-.45, .5, p.y + .12 * b));
      vec2 q = max(vec2(uLoom.x - p.x, uLoom.z - p.y), vec2(p.x - uLoom.y, p.y - uLoom.w));
      float o = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
      diffuseColor.rgb *= mix(.60, 1., smoothstep(-.30, .75, o));`,
    normal: `{ vec2 p = vWP.xy; float e = .004, h = hgt(p); normal = normalize(normal + vec3(h - hgt(p + vec2(e, 0.)), h - hgt(p + vec2(0., e)), 0.) * 2.6); }`,
  });
}

/** Old turned wood. axis: 'x' or 'y' is the way the grain runs. */
export function wood(axis = 'y', tone = [0.36, 0.215, 0.12], seed = 0) {
  const u = axis === 'y' ? 'vec2(q.x + q.z * .7, q.y)' : 'vec2(q.y + q.z * .7, q.x)';
  return patch(std({ color: 0xffffff, roughness: 0.62 }), {
    key: `wood${axis}${tone}${seed}`, vertHead: 'varying vec3 vOP;', vert: 'vOP = position;',
    fragHead: `varying vec3 vOP; float grain(vec3 q) { vec2 p = ${u} + ${seed.toFixed(1)}; p.x += (fbm(p * vec2(2., .35)) - .5) * .10; float r = vn(vec2(p.x * 90., p.y * 1.3)); return r * .55 + vn(vec2(p.x * 260., p.y * 5.)) * .3 + fbm(p * vec2(9., 1.2)) * .35; }`,
    colour: /* glsl */`
      float g = grain(vOP);
      diffuseColor.rgb = vec3(${tone.map((v) => v.toFixed(3))}) * mix(.70, 1.22, smoothstep(.2, .95, g));
      diffuseColor.rgb *= 1. - .22 * smoothstep(.62, .85, g);
      float worn = fbm(vOP.xy * 3.4 + ${seed.toFixed(1)});
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.25, 1.06, .86), smoothstep(.40, .70, worn) * .55);`,
    rough: 'roughnessFactor = mix(.78, .42, smoothstep(.4, .75, fbm(vOP.xy * 4.)));',
    normal: `{ float g = grain(vOP); vec3 e = vec3(.0015, 0., 0.); normal = normalize(normal + vec3(grain(vOP + e) - g, grain(vOP + e.yxz) - g, 0.) * -.55); }`,
  });
}

export function copper(dark = 0) {
  return patch(std({ color: 0xffffff, roughness: 0.38, metalness: 0.85 }), {
    key: `copper${dark}`, vertHead: 'varying vec3 vOP; varying vec2 vU2;', vert: 'vOP = position; vU2 = uv;',
    fragHead: `varying vec3 vOP; varying vec2 vU2;
      float hammer(vec2 p) { vec2 i = floor(p), f = fract(p); float d = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = h22(i + g) * .8; d = min(d, dot(g + o - f, g + o - f)); } return d; }`,
    colour: /* glsl */`
      float soot = smoothstep(.62, .05, vU2.y) + fbm(vOP.xy * 14.) * .7 - .45 + ${dark.toFixed(2)};
      vec3 cu = mix(vec3(.86, .47, .29), vec3(.62, .30, .17), fbm(vOP.xy * 6. + 3.));
      cu = mix(cu, vec3(.42, .55, .46), smoothstep(.66, .85, fbm(vOP.xz * 9. + vOP.y * 4.)) * .5);
      diffuseColor.rgb = mix(cu, vec3(.10, .075, .06), clamp(soot, 0., .92));`,
    rough: 'roughnessFactor = mix(.30, .85, clamp(soot + .1, 0., 1.)); ',
    normal: `{ vec2 p = vec2(atan(vOP.x, vOP.z) * 7., vU2.y * 13.); float h = hammer(p); vec2 e = vec2(.06, 0.); normal = normalize(normal + (vec3(1., 0., 0.) * (hammer(p + e) - h) + vec3(0., 1., 0.) * (hammer(p + e.yx) - h)) * .55); }`,
  });
}

export function yarn(uniforms) {
  return patch(std({ color: 0xffffff, roughness: 0.95 }), {
    key: 'yarn', uniforms, vertHead: 'varying vec2 vU2; attribute float aS; varying float vS;', vert: 'vU2 = uv; vS = aS;',
    fragHead: 'varying vec2 vU2; varying float vS; uniform vec3 uDye;',
    colour: /* glsl */`
      float tw = fract(vU2.x * 90. + vU2.y * 1.);
      diffuseColor.rgb = uDye * (.62 + .55 * smoothstep(0., .5, tw) * smoothstep(1., .5, tw)) * (.72 + .56 * h21(vec2(vS, 3.))) * (.9 + .2 * vn(vec2(vU2.x * 40., vS * 9.)));
      diffuseColor.rgb *= mix(.55, 1., smoothstep(0., .5, h21(vec2(vS, 8.)) + .3));`,
    after: 'outgoingLight += uDye * .10 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.) * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 6.;',
  });
}

export function liquid(uniforms) {
  return patch(std({ color: 0xffffff, roughness: 0.08, metalness: 0 }), {
    key: 'liquid', uniforms, vertHead: 'varying vec2 vU2;', vert: 'vU2 = uv;',
    fragHead: 'varying vec2 vU2; uniform vec3 uDye; uniform float uStir; float wave(vec2 p) { return vn(p * 7. + uNow * .25) + .5 * vn(p * 15. - uNow * .31) + uStir * sin(length(p - 1.) * 34. - uNow * 9.) * exp(-length(p - 1.) * 2.); }',
    colour: /* glsl */`
      vec2 p = vU2 * 2.; float r = length(vU2 - .5) * 2.;
      float foam = smoothstep(.80, .97, r + (fbm(p * 9. + uNow * .01) - .5) * .30);
      diffuseColor.rgb = uDye * mix(1.0, .62, smoothstep(.2, .9, r));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(uDye, vec3(.95, .9, .82), .55) * (.8 + .4 * vn(p * 60.)), foam * .75);`,
    normal: '{ vec2 p = vU2 * 2.; float e = .02, h = wave(p); normal = normalize(normal + vec3(h - wave(p + vec2(e, 0.)), 0., h - wave(p + vec2(0., e))) * .55); }',
  });
}

/** A hank of yarn hung over a pole: a few dozen loops, some twisted. */
export function skeinGeometry(rng, { strands = 46, length = 0.62, width = 0.075 } = {}) {
  const geos = [];
  for (let s = 0; s < strands; s++) {
    const a = rng.next() * 6.283, r = Math.sqrt(rng.next()), sx = Math.cos(a) * r, sz = Math.sin(a) * r, len = length * (1 + rng.gauss() * 0.022), ph = rng.next() * 6.28;
    const pts = [], N = 22, wob = 0.006;
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = t * Math.PI * 2, front = Math.sin(ang), y = -(1 - Math.cos(ang)) * 0.5 * len; // a loop hanging from the top
      const waist = 1 - 0.42 * Math.sin(Math.min(1, -y / len) * Math.PI) + 0.1 * (y < -0.85 * len);
      const tw = (-y / len) * 2.6 + (front > 0 ? 0 : Math.PI);
      const x = sx * width * waist, z = (front * 0.03 + sz * width * 0.5) * waist;
      pts.push(new THREE.Vector3(x * Math.cos(tw * 0.25) - z * Math.sin(tw * 0.25) + Math.sin(t * 9 + ph) * wob, y, z + Math.cos(t * 7 + ph) * wob));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 44, 0.0062, 5, true);
    g.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(s + 1), 1));
    geos.push(g);
  }
  return merge(geos);
}
export function merge(geos) {
  const out = new THREE.BufferGeometry(), names = Object.keys(geos[0].attributes), idx = [];
  let base = 0;
  for (const g of geos) { for (const i of g.index.array) idx.push(i + base); base += g.attributes.position.count; }
  for (const n of names) {
    const size = geos[0].attributes[n].itemSize, a = new Float32Array(base * size);
    let o = 0;
    for (const g of geos) { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(a, size));
  }
  out.setIndex(idx);
  return out;
}

/** Lavender tied head down. */
export function lavenderGeometry(rng) {
  const geos = [], tint = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); geos.push(g); };
  for (let s = 0; s < 30; s++) {
    const a = rng.next() * 6.283, r = Math.sqrt(rng.next()), len = 0.27 + 0.05 * rng.next(), at = (t) => { const w = 0.012 + 0.062 * Math.max(0, t - 0.18) ** 1.2 + 0.03 * Math.max(0, 0.18 - t); return new THREE.Vector3(Math.cos(a) * r * w * 1.5, -t * len, Math.sin(a) * r * w); };
    tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.18, 0.5, 1].map(at)), 8, 0.0016, 4), [0.24, 0.29, 0.16]);
    for (let j = 0; j < 9; j++) {
      const q = at(0.62 + j * 0.045), k = 0.0075 * (1 - j * 0.05), v = 0.8 + 0.4 * rng.next();
      tint(new THREE.SphereGeometry(1, 6, 4).scale(k, k * 1.25, k).translate(q.x + rng.range(-1, 1) * 0.004, q.y, q.z + rng.range(-1, 1) * 0.004), [0.27 * v, 0.17 * v, 0.46 * v]);
    }
  }
  for (const y of [-0.046, -0.052, -0.058]) tint(new THREE.TorusGeometry(0.0165, 0.0028, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0), [0.55, 0.40, 0.22]);
  return merge(geos);
}

export function potGeometry(r = 0.17, h = 0.2) {
  const p = [[0.0, 0], [0.62, 0.005], [0.86, 0.12], [0.99, 0.36], [1.0, 0.6], [0.93, 0.82], [0.88, 0.92], [0.94, 0.97], [1.02, 1.0], [1.03, 1.03], [0.97, 1.045], [0.9, 1.0], [0.85, 0.92], [0.9, 0.7], [0.92, 0.5]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x * r, y * h)), 56);
}

/** A squared post with softened, slightly uneven edges. */
export function timber(w, h, d, wear = 0.012, seed = 1) {
  const s = new THREE.Shape(), b = wear, x = w / 2, y = d / 2;
  s.moveTo(-x + b, -y); s.lineTo(x - b, -y); s.quadraticCurveTo(x, -y, x, -y + b); s.lineTo(x, y - b); s.quadraticCurveTo(x, y, x - b, y);
  s.lineTo(-x + b, y); s.quadraticCurveTo(-x, y, -x, y - b); s.lineTo(-x, -y + b); s.quadraticCurveTo(-x, -y, -x + b, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, steps: 24, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const t = a.getY(i);
    a.setX(i, a.getX(i) * (1 + 0.035 * Math.sin(t * 5 + seed) + 0.02 * Math.sin(t * 13 + seed * 3)) + 0.006 * Math.sin(t * 2.3 + seed));
  }
  g.computeVertexNormals();
  return g;
}
export { NOISE };
