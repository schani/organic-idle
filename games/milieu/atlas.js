// Molecule shapes as signed distance sprites, built from overlapping lobes.
// R: distance to the outline, G: distance to the seam between lobes, B: tint of the lobe.
import { makeRng } from '../../shared/rng.js';

export const SIZE = 128, REACH = .28;
export const SPRITE = {};

const names = [];
const shapes = [];
const add = (name, make, variants = 1) => {
  SPRITE[name] = { at: shapes.length, n: variants };
  for (let v = 0; v < variants; v++) { names.push(name); shapes.push(make(makeRng(shapes.length * 97 + 11), v)); }
};
// A lobe is [ax, ay, bx, by, radius, tint]; a dot when a = b. Space is −1..1.
const dot = (x, y, r, t) => [x, y, x, y, r, t];

const clump = (n, spread, r0, r1) => (r) => {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r.range(-.4, .4), d = spread * r.range(.7, 1.1); out.push(dot(Math.cos(a) * d, Math.sin(a) * d, r.range(r0, r1), r.next())); }
  if (n > 3) out.push(dot(0, 0, r1 * .9, r.next()));
  return out;
};
add('pair', clump(2, .3, .4, .52), 3);
add('trio', clump(3, .38, .32, .44), 4);
add('knob', clump(4, .45, .24, .36), 4);
add('lump', clump(6, .5, .2, .34), 4);
add('ring', (r) => { const n = 6, o = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283; o.push(dot(Math.cos(a) * .58, Math.sin(a) * .58, .3, (i % 2) * .6 + r.next() * .3)); } return o; }, 2);
add('barrel', (r) => { const o = []; for (let j = -1.5; j <= 1.5; j++) for (let i = -1; i <= 1; i++) o.push(dot(i * .3, j * .36, .22, (Math.abs(j) > 1 ? .2 : .8) + r.range(-.15, .15))); return o; }, 2);
add('ribosome', (r) => { const o = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; o.push(dot(-.12 + Math.cos(a) * .42, .16 + Math.sin(a) * .36, r.range(.2, .28), .65 + r.range(-.2, .3))); } o.push(dot(-.1, .15, .4, .8)); for (let i = 0; i < 5; i++) o.push(dot(-.3 + i * .16, -.5 + r.range(-.08, .08), r.range(.16, .23), r.range(0, .35))); return o; }, 3);
add('cleft', (r) => [dot(-.34, .1, .42, .3), dot(.1, .42, .36, .7), dot(.12, -.36, .36, .5), dot(.46, .5, .2, .9), dot(.5, -.42, .2, .2)], 2);
add('seed', () => [dot(-.18, 0, .5, .4), dot(.3, .08, .4, .7)], 1);
add('bean', (r) => [dot(-.36, .12, .36, .3), dot(0, -.1, .36, .5), dot(.38, .1, .36, .8)], 2);
add('trefoil', () => [0, 1, 2].map((i) => { const a = i * 2.094 - 1.57; return dot(Math.cos(a) * .4, Math.sin(a) * .4, .42, i / 3); }), 1);
// Antibody: two arms and a stem, each split into its two domains.
add('why', (r, v) => {
  const w = .78 + v * .1, S = Math.sin(w), C = -Math.cos(w), o = [[0, .1, 0, .34, .2, .3], [0, .5, 0, .74, .18, .55]];
  for (const q of [-1, 1]) o.push([q * S * .16, C * .16, q * S * .42, C * .42, .185, .45], [q * S * .62, C * .62, q * S * .86, C * .86, .17, .92]);
  return o;
}, 3);
add('fibrinogen', () => [dot(-.82, 0, .16, .3), dot(-.66, .1, .14, .6), dot(0, .02, .17, .2), dot(.05, -.1, .12, .7), dot(.82, 0, .16, .3), dot(.66, -.1, .14, .6), [-.6, .02, -.1, .02, .055, .8], [.1, 0, .6, 0, .055, .8]], 1);
add('rope', (r) => { const o = []; for (let i = 0; i < 11; i++) { const x = -.95 + i * .19; o.push([x - .07, -.09, x + .07, .09, .075, (i % 3) / 3 + .1]); } return o; }, 1);
add('actin', (r) => { const o = []; for (let i = 0; i < 9; i++) o.push(dot(-.88 + i * .22, i % 2 ? .08 : -.08, .15, i % 2 ? .2 : .75)); return o; }, 1);
add('hook', () => [[-.5, -.5, .1, -.42, .16, .3], [.1, -.42, .28, 0, .15, .5], [.28, 0, .1, .62, .15, .7], dot(-.5, -.5, .2, .1)], 1);
add('sugar', (r) => { const o = []; let x = -.7, y = 0; for (let i = 0; i < 5; i++) { o.push(dot(x, y, .19, i / 5)); x += .34; y = r.range(-.22, .22); } return o; }, 3);
add('nucleosome', (r) => [dot(-.18, -.18, .34, .6), dot(.2, -.16, .34, .8), dot(-.18, .2, .34, .75), dot(.2, .2, .34, .55), [-.62, -.3, .5, -.62, .09, 0], [-.6, .02, .62, -.24, .09, .05], [-.5, .5, .62, .2, .09, 0]], 2);
add('mito', (r, v) => { const o = [[-.5, 0, .5, 0, .42, .15]]; for (let i = 0; i < 6; i++) { const x = -.62 + i * .25, q = i % 2 ? 1 : -1; o.push([x, q * .32, x + r.range(-.05, .05), q * r.range(-.2, -.05), .062, .95, 1]); } return o; }, 3);
add('channel', () => [[-.17, -.6, -.2, .6, .17, .3], [.17, -.6, .2, .6, .17, .7], dot(-.2, -.66, .24, .5), dot(.2, -.66, .24, .8)], 1);
add('spike', () => [[0, .8, 0, -.1, .09, .5], dot(-.16, -.4, .24, .3), dot(.16, -.4, .24, .8), dot(0, -.62, .2, .55)], 1);
add('star', (r) => { const o = [dot(0, 0, .32, .6)]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .3; o.push([0, 0, Math.cos(a) * .62, Math.sin(a) * .62, .11, .3]); o.push(dot(Math.cos(a) * .66, Math.sin(a) * .66, .17, .8)); } return o; }, 1);
add('stroke', () => { const o = []; for (let i = 0; i < 9; i++) { const a = -.9 + i * .2, w = .035 + .115 * Math.sin((i + .5) / 9 * 3.1416); o.push([a, .05 * Math.sin(i * .7), a + .2, .05 * Math.sin(i * .7 + .7), w, .7]); } return o; }, 1);

export const LAYERS = shapes.length;
export const LOBES = shapes;

export function paintAtlas() {
  const out = new Uint8Array(SIZE * SIZE * 4 * LAYERS);
  shapes.forEach((lobes, layer) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = ((i + .5) / SIZE * 2 - 1) * 1.12, y = ((j + .5) / SIZE * 2 - 1) * 1.12;
      let d1 = 9, d2 = 9, tint = 0, fold = 9;
      for (const [ax, ay, bx, by, r, t, inner] of lobes) {
        const ux = bx - ax, uy = by - ay, L = ux * ux + uy * uy;
        let k = L ? ((x - ax) * ux + (y - ay) * uy) / L : 0;
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        const d = Math.hypot(x - ax - ux * k, y - ay - uy * k) - r;
        if (inner) { fold = Math.min(fold, d); continue; }
        if (d < d1) { d2 = d1; d1 = d; tint = t; } else if (d < d2) d2 = d;
      }
      if (fold < 9) { d2 = d1 + Math.abs(fold) * 1.6; if (fold < 0) tint = .95; }
      const o = (layer * SIZE * SIZE + j * SIZE + i) * 4;
      out[o] = Math.max(0, Math.min(255, 128 + d1 / REACH * 127));
      out[o + 1] = Math.max(0, Math.min(255, (d2 - d1) / .3 * 255));
      out[o + 2] = Math.max(0, Math.min(255, tint * 255));
      out[o + 3] = 255;
    }
  });
  return out;
}
