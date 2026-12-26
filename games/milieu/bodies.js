// Small painted maps of the bodies a drop can live in, for choosing where to carry it.
import { W, H, makeWorld, hillsOf, gripOf } from './hosts.js';
import { css } from './palette.js';
import { drawChart } from './chart.js';
import { deckle, paperGrain } from './plates.js';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function paintBody(cv, seed, host) {
  const w = 360, h = 225, c = cv.getContext('2d'), world = makeWorld(seed, host), img = new ImageData(w, h), C = (f, t = 1) => rgb(css(f, t, host));
  const fams = ['rose', 'ochre', 'salmon'].map((f) => [C(f, 0), C(f, 1), C(f, 2)]), wall = C('matrix', 1), wet = C('mucus', 1), sap = C('plasma', 1), ink = C('rose', 3), vein = C('wall', 1), slime = [C('sage'), C('mustard'), C('celery')], skin = C('nucleus', 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = (x + .5) / w * W, Y = (y + .5) / h * H, v = world.vd(X, Y), k = world.cd(X, Y);
    let q;
    if (v < 0) q = lerp(sap, C2(X, Y, sap), .5); else if (v < .45) q = vein; else if (k < 0) q = k > -.5 && host !== 'leaf' ? lerp(C('salmon', 2), wet, .25) : k > (host === 'leaf' ? -.55 : -1.4) ? lerp(wet, slime[Math.floor(Math.abs(Math.sin(X * .35 + Y * .5)) * 2.99)], .75) : wet;
    else {
      let a = 1e9, b = 1e9, i = 0; for (let s = 0; s < world.nc; s++) { const d = (world.slots[s][0] - X) ** 2 + (world.slots[s][1] - Y) ** 2; if (d < a) { b = a; a = d; i = s; } else if (d < b) b = d; }
      const gap = Math.sqrt(b) - Math.sqrt(a), f = fams[(i * 7 + (i >> 2)) % 3], pale = host === 'leaf' && world.slots[i][1] < 2;
      q = gap < .3 ? wall : gap < .5 ? lerp(ink, f[0], .35) : pale ? skin : host === 'leaf' ? (gap < 1.3 ? lerp(C('mito', 1), f[1], .25 + .75 * (Math.sin(X * 5) * Math.sin(Y * 5) > .1)) : lerp(f[2], skin, .5)) : a < .42 ? C('nucleus', 1) : lerp(f[1], f[2], ((i * .618) % 1) * .8);
    }
    const o = (y * w + x) * 4; img.data[o] = q[0]; img.data[o + 1] = q[1]; img.data[o + 2] = q[2]; img.data[o + 3] = 255;
  }
  function C2(X, Y, base) { return host === 'leaf' ? base : (Math.floor(X * 1.1) + Math.floor(Y * 1.1)) % 2 ? C('brick', 1) : base; }
  const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(img, 0, 0);
  cv.width = w * 2; cv.height = h * 2; c.save(); deckle(c, 8, 8, w * 2 - 16, h * 2 - 16, seed % 97 + host.length, 5); c.clip(); c.imageSmoothingQuality = 'high'; c.drawImage(t, 0, 0, w * 2, h * 2);
  c.globalCompositeOperation = 'multiply'; c.fillStyle = c.createPattern(paperGrain(), 'repeat'); c.fillRect(0, 0, w * 2, h * 2); c.restore();
}

// Only the land, and what you would bring to it.
export const paintLand = (c, n, seed, host, bottles = []) => drawChart(c, n, n, { world: { grip: gripOf(hillsOf(seed, host)) }, state: { strains: [], clones: [] }, mem: new Float32Array(576), cover: () => 0, strain: () => null }, { bottles });
