import { makeRng } from '../../shared/rng.js';
import { W, H, KINDS, MASK, MACRO, NEUTRO, BCELL, TREG, SENTRY, KILLER, PHAGE } from './sim.js';
import { makeGL } from './gl.js';
import { paintAtlas, SPRITE, SIZE, LAYERS } from './atlas.js';
import { anatomy, RAYS } from './anatomy.js';
import { FAM, palOf } from './palette.js';
import * as SH from './shaders.js';

const MAXW = 420;       // rows for bodies that move
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
// How alarm stains each body, and the shade that falls where breath (in a leaf, light) runs short.
const MOOD = {
  home: { hot: [1.06, .74, .64, 1], shade: [.55, .5, .55], dim: [.3, .1, .4] },
  leaf: { hot: [1.32, 1.02, .42, 2.6], shade: [.16, .3, .36], dim: [.62, .16, .62] },
  gill: { hot: [1.08, .72, .62, 1], shade: [.42, .4, .56], dim: [.62, .25, .5] },
};

const BODY = {
  [MACRO]: { r: 1.28, fam: 'macro', nuc: .4, core: 'core', dots: 74, hw: .06 },
  [NEUTRO]: { r: .78, fam: 'neutro', nuc: .52, core: 'core', dots: 30, hw: .052 },
  [BCELL]: { r: .72, fam: 'bcell', nuc: .66, core: 'core', dots: 26, hw: .05 },
  [TREG]: { r: .66, fam: 'treg', nuc: .62, core: 'macro', dots: 20, hw: .048 },
  [SENTRY]: { r: 1.5, fam: 'treg', nuc: .24, core: 'core', dots: 46, hw: .05 },
  [KILLER]: { r: .74, fam: 'killer', nuc: .55, core: 'core', dots: 28, hw: .052 },
};

// Tileable fractal noise: r,g wobble, b wash, a grain.
function noiseTile(n) {
  const rng = makeRng(77), out = new Uint8Array(n * n * 4);
  const layer = (cells) => {
    const g = new Float32Array(cells * cells).map(() => rng.next());
    return (x, y) => { const u = x * cells / n, v = y * cells / n, a = u | 0, b = v | 0; let s = u - a, t = v - b; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t); const A = a % cells, B = b % cells, A1 = (A + 1) % cells, B1 = (B + 1) % cells; return (g[B * cells + A] * (1 - s) + g[B * cells + A1] * s) * (1 - t) + (g[B1 * cells + A] * (1 - s) + g[B1 * cells + A1] * s) * t; };
  };
  const mk = (cs, ws) => { const ls = cs.map(layer), W0 = ws.reduce((a, b) => a + b); return (x, y) => ls.reduce((s, f, i) => s + f(x, y) * ws[i], 0) / W0; };
  const ch = [mk([32, 64], [1, .6]), mk([32, 64], [1, .6]), mk([6, 14, 40], [1, .7, .35]), mk([128, 256, 512], [.5, .8, 1])];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) ch.forEach((f, c) => { const v = f(x, y); out[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, ((v - .5) * (c === 3 ? 2.1 : 1.7) + .5) * 255)); });
  return out;
}

// A set sorted by height, drawn a band at a time. `first`: where each height begins; `reach`: how far a molecule may lie from the height it is sorted by.
function banded(set, first, reach) {
  const at = (y) => first[Math.max(0, Math.min(H + 8, Math.floor(y) + 4))];
  set.band = (y0, y1) => { const a = at(y0 - reach); set.range(a, at(y1 + reach + 1) - a); };
  return set;
}

export function createView(canvas) {
  const G = makeGL(canvas), { gl } = G;
  const P = {
    ground: G.program(SH.groundVS, SH.groundFS), mol: G.program(SH.molVS, SH.molFS), sap: G.program(SH.molVS, SH.sapFS), fill: G.program(SH.fillVS, SH.fillFS), mask: G.program(SH.maskVS, SH.maskFS), ribbon: G.program(SH.ribbonVS, SH.beadFS),
    line: G.program(SH.lineVS, SH.beadFS), lining: G.program(SH.lineVS, SH.liningFS), crit: G.program(SH.critVS, SH.critFS), copy: G.program(SH.postVS, SH.copyFS), post: G.program(SH.postVS, SH.postFS),
  };
  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, SIZE, SIZE, LAYERS, 0, gl.RGBA, gl.UNSIGNED_BYTE, paintAtlas());
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const noise = G.texture(512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, noiseTile(512), { wrap: true, mips: 9 });
  const fa = new Float32Array(W * H * 4), fb = new Float32Array(W * H * 4);
  const texA = G.texture(W, H, gl.RGBA16F, gl.RGBA, gl.FLOAT, fa), texB = G.texture(W, H, gl.RGBA16F, gl.RGBA, gl.FLOAT, fb);
  const empty = gl.createVertexArray();

  // The tissue is painted on a sheet of its own, which lasts longer than a frame. The scene is that sheet and all that moves over it.
  let tissue = null, target = null;
  const sheet = (w, h, mips, z) => {
    const t = G.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { mips }), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    return { t, f, z, w, h };
  };
  function resize(w, h) {
    canvas.width = w; canvas.height = h;
    if (target) { for (const s of [tissue, target]) { gl.deleteTexture(s.t.t); gl.deleteFramebuffer(s.f); } gl.deleteRenderbuffer(target.z); }
    const z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    tissue = sheet(w, h, 0, z); target = sheet(w, h, 4, z); wet.dry = false;
  }

  let A = null, world = null, seenT = -1, tickAt = 0, own = [];
  let PALET, host, tone, plastids = [], sea = [], nudge = null, nc, ROWS, BASEW, rad, state, texR, texS, setGround, setCells, setNuclei, setOrg, setField, setLining, setRot, setRope, mats, reds, strips;
  const plast = G.instances(8, 2600), foam = G.instances(8, 700);
  const crit = G.instances(12, 4200), arms = G.instances(8, 9 * MAXW), bodyMols = G.instances(8, 24000), nucMols = G.instances(8, 6000);
  let shown;            // per cell: smoothed size, health, infection
  let bodies = new Map(), crowd = [], born = true, bugs = new Map(), ghosts = [], freeRows = [];
  const rng = makeRng(4242);

  const spr = (name, r = rng) => SPRITE[name].at + r.int(SPRITE[name].n);
  const Z = 1.42; // molecules are drawn far larger than life, or nobody would see them
  const PACK = {
    matrix: [['knob', 3, .12], ['pair', 3, .1], ['lump', 2.4, .16], ['trio', 2, .11], ['seed', 1.5, .08], ['ring', .8, .16], ['star', .5, .19], ['cleft', 1, .13]],
    plasma: [['pair', 4, .105], ['cleft', 2, .1], ['trefoil', 2, .1], ['why', 1.4, .2], ['fibrinogen', .5, .3], ['trio', 2, .1], ['seed', 2, .075]],
    mucus: [['sugar', 3, .2], ['seed', 2, .08], ['pair', 1, .09], ['hook', 1.2, .13], ['knob', 1, .1]],
    cell: [['knob', 3, .118], ['lump', 2.4, .13], ['pair', 2.6, .1], ['trio', 2, .108], ['cleft', 1.6, .115], ['ribosome', 1.7, .17], ['barrel', .5, .16], ['ring', .7, .13], ['bean', 1, .11], ['trefoil', 1, .11], ['seed', 1.5, .085]],
  };
  const pickOf = (list, r) => { let k = r.next() * list.reduce((s, q) => s + q[1], 0); for (const q of list) if ((k -= q[1]) <= 0) return q; return list[0]; };

  function build(sim) {
    G.drop(own); G.hold(own = []);
    world = sim.world; A = anatomy(world); nc = world.nc; host = world.host; PALET = palOf(host); tone = MOOD[host]; nudge = new Float32Array(nc * 2);
    const leaf = !!world.P.cells, water = !!world.P.water;
    const r = makeRng(world.seed ^ 0x9a11);
    ROWS = 2 * nc + 2 * MAXW; BASEW = 2 * nc;
    rad = new Float32Array(RAYS * ROWS * 2); state = new Float32Array(4 * ROWS * 4);
    texR = G.texture(RAYS, ROWS, gl.RG32F, gl.RG, gl.FLOAT, rad, { linear: false });
    texS = G.texture(4, ROWS, gl.RGBA32F, gl.RGBA, gl.FLOAT, state, { linear: false });
    const walls = G.texture(A.DW, A.DH, gl.RGBA16F, gl.RGBA, gl.FLOAT, A.walls);
    A.tex = walls;
    const fams = [FAM.rose, FAM.ochre, FAM.salmon];
    A.cells.forEach((c, i) => {
      // neighbours should differ: choose the family least used nearby
      const used = [0, 0, 0];
      for (const k of world.near[i]) if (A.cells[k].fam !== undefined) used[A.cells[k].fam]++;
      const w = used.map((u, k) => u * 1.1 + r.next() * 1.4 + (k === 1 ? .15 : 0));
      c.fam = w.indexOf(Math.min(...w)); const skinCell = leaf && c.row === 0;
      setRays(i, c.r); setRays(nc + i, c.nuc);
      put(i, c.x, c.y, 1, 0, skinCell ? FAM.nucleus : fams[c.fam], c.tone, 1, 1, 0, perimeter(i, 1), c.hue, 1);
      put(nc + i, c.x + c.nx, c.y + c.ny, 1, 0, FAM.nucleus, c.hue, 1, 1, 0, perimeter(nc + i, 1), c.tone, .85);
    });
    texR.set(rad);
    shown = A.cells.map((_, i) => ({ s: sim.state.c.size[i] > 0 ? 1 : 0, h: 1, v: 0, rot: 0 }));

    // ---- static molecules ----
    plastids = [];
    const ground = [], cells = [], nuclei = [], field = [], rot = [];
    const sp = .235;
    for (let y = -2, j = 0; y < H + 2; y += sp * .866, j++) for (let x = -2 + (j & 1) * sp / 2; x < W + 2; x += sp) {
      const px = x + r.range(-.055, .055), py = y + r.range(-.055, .055), [v, k] = A.wall(px, py);
      if (v < -.12) { const q = pickOf(leaf ? PACK.mucus : PACK.plasma, r); ground.push(px, py, q[2] * Z * r.range(.85, 1.2), r.next() * TAU, spr(q[0], r), q[0] === 'why' ? (r.chance(.5) ? FAM.teal : FAM.plasma) : r.chance(.08) ? FAM.honey : FAM.plasma, r.next(), -1); }
      else if (k < (leaf ? -.12 : -.55)) { const q = pickOf(PACK.mucus, r); if (r.chance(leaf ? .1 : water ? .035 : .8)) ground.push(px, py, q[2] * Z * r.range(.85, 1.2), r.next() * TAU, spr(q[0], r), r.chance(.14) ? FAM.honey : FAM.mucus, r.next(), -1); }
      else if (v > .2 && k > .2) { const q = pickOf(PACK.matrix, r); ground.push(px, py, q[2] * Z * r.range(.85, 1.25), r.next() * TAU, spr(q[0], r), r.chance(.16) ? FAM.ochre : r.chance(.06) ? FAM.umber : r.chance(.08) ? FAM.honey : FAM.matrix, r.next(), -1); }
    }
    const lining = [];
    for (let y = -2, j = 0; y < H + 2; y += .2, j++) for (let x = -2 + (j & 1) * .1; x < W + 2; x += .2) {
      const px = x + r.range(-.05, .05), py = y + r.range(-.05, .05), [v, k] = A.wall(px, py), onV = Math.abs(v) < .2, onK = !leaf && k > -.05 && k < .36;
      if ((onV || onK) && r.chance(.72)) { const q = pickOf(PACK.cell, r); lining.push(px, py, q[2] * 1.05 * r.range(.8, 1.15), r.next() * TAU, spr(q[0], r), onV ? FAM.wall : FAM.salmon, r.next(), -1); }
    }
    // collagen: ropes laid end to end in loose bundles
    const ropes = [];
    for (let b = 0; b < 190; b++) {
      const x0 = r.range(-1, W + 1), y0 = r.range(-1, H + 1), a0 = .5 * Math.sin(x0 * .21 + y0 * .13) + .7 * Math.cos(y0 * .3 - x0 * .08) + r.range(-.25, .25), n = 6 + r.int(12), wide = 1 + r.int(3);
      for (let q = 0; q < wide; q++) { let x = x0 - Math.sin(a0) * q * .26, y = y0 + Math.cos(a0) * q * .26, a = a0; const fam = r.chance(.3) ? FAM.ochre : FAM.matrix;
        for (let i = 0; i < n; i++) { const [v, k] = A.wall(x, y); if (v > .6 && k > .7) ropes.push(x, y, .46, a, SPRITE.rope.at, fam, .3 + r.next() * .7, -1); x += Math.cos(a) * .8; y += Math.sin(a) * .8; a += .09 * Math.sin(i * .9 + b); } }
    }
    const org = [];
    A.cells.forEach((c, i) => {
      const at = (x, y) => { const a = Math.atan2(y, x), f = ((a / TAU + 1) % 1) * RAYS, k = f | 0, t = f - k; return Math.hypot(x, y) / lerp(c.r[k], c.r[(k + 1) % RAYS], t); };
      const inNuc = (x, y, m) => { const dx = x - c.nx, dy = y - c.ny, a = Math.atan2(dy, dx), k = (((a / TAU + 1) % 1) * RAYS) | 0; return Math.hypot(dx, dy) < c.nuc[k] + m; };
      const own = fams[c.fam], alt = fams[(c.fam + 1 + r.int(2)) % 3], R = 3;
      const mitos = [];
      if (leaf) {
        const n = c.row ? Math.round(rad.per[i] / (c.row === 1 ? .66 : .84)) : 0;
        for (let k = 0; k < n; k++) plastids.push({ i, a: (k + r.range(-.25, .25)) / n, z: r.range(.27, .35), sp: spr('mito', r), rnd: r.next(), v: r.range(.6, 1.2) * (i % 2 ? 1 : -1) });
        for (let k = 0; k < 6; k++) { const R = lerp(c.r[(c.na / TAU * RAYS) | 0], 0, .27); org.push(Math.cos(c.na) * R + r.range(-.16, .16), Math.sin(c.na) * R + r.range(-.16, .16), .2, r.next() * TAU, spr('nucleosome', r), FAM.umber, r.next(), i); }
      }
      for (let t = 0; t < 60 && mitos.length < 3 && !leaf; t++) { const a = r.next() * TAU, d = r.range(.5, .8) * c.mean, x = Math.cos(a) * d, y = Math.sin(a) * d; if (at(x, y) < .74 && !inNuc(x, y, .3) && mitos.every((m) => Math.hypot(m[0] - x, m[1] - y) > .75)) { mitos.push([x, y, a + Math.PI / 2 + r.range(-.5, .5)]); org.push(x, y, .37 * r.range(.9, 1.15), mitos[mitos.length - 1][2], spr('mito', r), FAM.mito, r.next(), i); } }
      const inMito = (x, y) => mitos.some((m) => { const dx = x - m[0], dy = y - m[1], u = dx * Math.cos(m[2]) + dy * Math.sin(m[2]), w = -dx * Math.sin(m[2]) + dy * Math.cos(m[2]); return Math.abs(u) < .38 && Math.abs(w) < .19; });
      for (let y = -R, j = 0; y < R; y += sp * .866, j++) for (let x = -R + (j & 1) * sp / 2; x < R; x += sp) {
        const px = x + r.range(-.05, .05), py = y + r.range(-.05, .05), f = at(px, py);
        if (f > .95) continue;
        if (leaf && inNuc(px, py, -.05)) { if (r.chance(.26)) { const q = pickOf(PACK.mucus, r); nuclei.push(px, py, q[2] * 1.2, r.next() * TAU, spr(q[0], r), FAM.chromatin, r.next(), i); } continue; }
        if (inNuc(px, py, -.05)) { const n = r.chance(.42); nuclei.push(px, py, (n ? .185 : .14) * r.range(.9, 1.2), r.next() * TAU, n ? spr('nucleosome', r) : spr(r.chance(.5) ? 'knob' : 'trio', r), n ? FAM.chromatin : FAM.nucleus, r.next(), i); continue; }
        if (inNuc(px, py, .1) || inMito(px, py)) continue;
        const q = pickOf(PACK.cell, r), rib = q[0] === 'ribosome' || q[0] === 'barrel';
        cells.push(px, py, q[2] * Z * r.range(.85, 1.2), r.next() * TAU, spr(q[0], r), rib && !leaf ? FAM.mito : leaf && c.row === 0 ? FAM.nucleus : r.chance(.13) ? alt : r.chance(.06) ? FAM.matrix : own, r.next(), i);
      }
      for (let k = 0; k < 46; k++) { const a = r.next() * TAU, f = Math.sqrt(r.next()) * .92, R2 = lerp(c.r[(a / TAU * RAYS) | 0], c.r[((a / TAU * RAYS) | 0) + 1 & 63], .5) * f; rot.push(Math.cos(a) * R2, Math.sin(a) * R2, r.range(.14, .3), r.next() * TAU, spr(r.pick(['lump', 'cleft', 'ribosome', 'hook', 'pair', 'bean']), r), r.chance(.6) ? FAM.umber : r.chance(.5) ? own : FAM.nucleus, r.next(), i); }
      // actin just under the skin
      for (let k = 0; k < RAYS; k += 3) if (r.chance(.55)) { const a = k / RAYS * TAU, a2 = (k + 1) / RAYS * TAU, q = c.r[k] - .2; org.push(Math.cos(a) * q, Math.sin(a) * q, .24, Math.atan2(Math.sin(a2) * c.r[(k + 1) % 64] - Math.sin(a) * c.r[k], Math.cos(a2) * c.r[(k + 1) % 64] - Math.cos(a) * c.r[k]), SPRITE.actin.at, own, r.next(), i); }
    });
    // Signals and food: seeds of every field, lying in wait until the field is strong enough.
    for (let y = -.5; y < H + .5; y += .42) for (let x = -.5; x < W + .5; x += .42) {
      const px = x + r.range(-.2, .2), py = y + r.range(-.2, .2), [v, k] = A.wall(px, py);
      if (k > -.3 && r.chance(.8)) field.push(px, py, r.range(.11, .15), r.next() * TAU, spr(r.chance(.5) ? 'bean' : 'trefoil', r), FAM.alarm, .08 + r.next(), -2);
      if (k > -.3 && r.chance(.4)) field.push(px + .2, py + .1, r.range(.09, .12), r.next() * TAU, SPRITE.seed.at, FAM.treg, .12 + r.next(), -3);
      if (k < -.4) field.push(px, py, r.range(.18, .25), r.next() * TAU, spr('sugar', r), FAM.honey, .16 + r.next(), -4);
      if (v > 0 && k > .2 && r.chance(.55)) field.push(px + .1, py - .2, .25, r.next() * TAU, spr('why', r), FAM.teal, .1 + r.next(), -5);
      if (k < -.15 && k > -1.6) field.push(px, py, .34, r.next() * TAU, SPRITE.rope.at, FAM.celery, .03 + r.next() * .8, -6);
    }
    const load = (arr, reach, yOf = (o) => arr[o + 1]) => {
      const n = arr.length / 8, s = G.instances(8, n), bin = Uint8Array.from({ length: n }, (_, i) => Math.max(0, Math.min(H + 7, Math.floor(yOf(i * 8)) + 4))), first = new Uint32Array(H + 9);
      for (const b of bin) first[b + 1]++; for (let b = 0; b < H + 8; b++) first[b + 1] += first[b];
      const next = first.slice(); for (let i = 0; i < n; i++) { const o = next[bin[i]]++ * 8; for (let k = 0; k < 8; k++) s.data[o + k] = arr[i * 8 + k]; }
      s.n = n; s.upload(); s.data = null;
      return banded(s, first, reach);
    };
    const cellY = (list) => (o) => A.cells[list[o + 7]].y, load2 = (list) => load(list, 4, cellY(list));
    setGround = load(ground, 1); setCells = load2(cells); setNuclei = load2(nuclei); setOrg = load2(org); setField = load(field, 1); setLining = load(lining, 1); setRot = load2(rot); setRope = load(ropes, 99, () => 0); // ropes cross in the order they were laid

    // ---- mats of friends: fixed seats, changing occupants ----
    mats = [];
    for (let y = -1.5, j = 0; y < H + 1.5; y += .5, j++) for (let x = -1.5 + (j & 1) * .3; x < W + 1.5; x += .6) {
      const px = x + r.range(-.1, .1), py = y + r.range(-.08, .08), [v, k] = A.wall(px, py);
      if (k < (leaf ? -.3 : -.62) && (!water || k > -1.75) && (!leaf || r.chance(.75))) { const c = [...world.crypts, ...world.plates].reduce((b, q) => { const d = Math.min(...q.pts.map((p) => (p[0] - px) ** 2 + (p[1] - py) ** 2)); return d < b[0] ? [d, q] : b; }, [1e9, null])[1]; mats.push({ x: px, y: py, a: A.flowDir(px, py, c.pts) + r.range(-.5, .5), r: r.next(), kind: -1, g: 0, seed: r.next(), i: Math.max(0, Math.min(H - 1, py | 0)) * W + Math.max(0, Math.min(W - 1, px | 0)) }); }
    }
    // ---- what the vessels carry: red cells, or a leaf's sugar ----
    reds = [];
    A.vesselLines.forEach((L, v) => {
      const wide = world.vessels[v].r > 1.5, [x, y, tx, ty] = L.at(L.total / 2), g = Math.max(0, Math.min(H - 1, (y - 3.6) | 0)) * W + Math.max(0, Math.min(W - 1, x | 0));
      const way = water && world.flow.u[g] * tx + world.flow.v[g] * ty > 0 ? -1 : 1; // gill blood runs against the sea
      for (let lane = wide ? -1 : 0; lane <= (wide ? 1 : 0); lane++) for (let s = lane * .3 + 1; s < L.total; s += leaf ? .62 : wide ? 1.46 : 1.3) reds.push({ L, way, sap: leaf, s: s + r.range(-.12, .12), o: leaf ? r.range(-.75, .75) : lane * 1.16 + r.range(-.1, .1), z: leaf ? r.range(.14, .3) : wide ? r.range(.62, .7) : r.range(.52, .57), a: r.next() * TAU, w: r.range(-.4, .4), tilt: r.chance(.25) ? r.range(.6, 1) : r.range(0, .25), seed: r.next(), show: r.next() });
    });
    sea = water ? Array.from({ length: 520 }, () => ({ x: 0, y: 0, a: 0, life: 0, seed: r.next(), z: r.range(.5, 1.5) })) : [];

    // ---- wall strips ----
    strips = A.lines.map((L) => {
      const n = L.pts.length, buf = G.make('Buffer'), vao = G.make('VertexArray'), d = new Float32Array(n * 2 * 8), crypt = L.kind === 'crypt';
      let s = 0;
      for (let i = 0; i < n; i++) {
        const p = L.pts[i], a = L.pts[Math.max(0, i - 1)], b = L.pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        if (i) s += Math.hypot(p[0] - L.pts[i - 1][0], p[1] - L.pts[i - 1][1]);
        const t = Math.floor(Math.max(0, i) / 1);
        for (let e = 0; e < 2; e++) d.set([p[0], p[1], -dy / l, dx / l, s, e * 2 - 1, crypt ? .46 : .3, crypt ? FAM.salmon : FAM.wall], (i * 2 + e) * 8);
      }
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); }
      gl.bindVertexArray(null);
      return { vao, n: n * 2, crypt };
    });
    G.hold(null); sweepCaps([]); wet.dry = false;
    bodies = new Map(); born = true; bugs = new Map(); ghosts = []; freeRows = Array.from({ length: MAXW }, (_, i) => MAXW - 1 - i); seenT = -1;
  }
  const setRays = (row, r) => { let s = 0; const o = row * RAYS * 2; for (let k = 0; k < RAYS; k++) { rad[o + k * 2] = r[k]; const q = r[(k + 1) & 63]; rad[o + k * 2 + 1] = s; s += Math.sqrt(r[k] * r[k] + q * q - 2 * r[k] * q * .99518); } for (let k = 0; k < RAYS; k++) rad[o + k * 2 + 1] /= s; rad.per ??= []; rad.per[row] = s; };
  const perimeter = (row) => rad.per[row];
  function put(row, x, y, scale, rot, fam, tone, health, alpha, vir, per, hue, hw) {
    const o = row * 16;
    state[o] = x; state[o + 1] = y; state[o + 2] = scale; state[o + 3] = rot;
    state[o + 4] = fam; state[o + 5] = tone; state[o + 6] = health; state[o + 7] = alpha;
    state[o + 8] = vir; state[o + 9] = per; state[o + 10] = hue; state[o + 11] = hw;
  }

  // The sines that outlines are made of, once for every ray.
  const S1 = [], C1 = [], S2 = [], C2 = [], S3 = [], C3 = [], S5 = [], C5 = [], S8 = [], C8 = [];
  for (let k = 0; k < RAYS; k++) [[S1, C1, 1], [S2, C2, 2], [S3, C3, 3], [S5, C5, 5], [S8, C8, 8]].forEach(([s, c, m]) => { s[k] = Math.sin(m * k / RAYS * TAU); c[k] = Math.cos(m * k / RAYS * TAU); });

  // ---- once per sim tick ----
  function observe(sim, now) {
    const S = sim.state, first = seenT < 0 || Math.abs(S.t - seenT) > 40;
    seenT = S.t; tickAt = now;
    const k = first ? 1 : .3;
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      fa[o] += (S.alarm[i] - fa[o]) * k; fa[o + 1] += (S.heat[i] - fa[o + 1]) * k; fa[o + 2] += (S.o2[i] - fa[o + 2]) * k; fa[o + 3] += (S.calm[i] - fa[o + 3]) * k;
      fb[o] += (S.food[i] * .7 + S.fibre[i] - fb[o]) * k; fb[o + 1] += (S.serum[i] - fb[o + 1]) * k; fb[o + 2] += (S.weave[i] - fb[o + 2]) * k; fb[o + 3] += (S.scent[i] - fb[o + 3]) * k;
    }
    texA.set(fa); texB.set(fb);
    const { p, m } = S, seen = seenT;
    const ate = [];
    for (let i = 0; i < S.mn; i++) {
      if (m.type[i] === PHAGE) {
        let q = bugs.get(-m.id[i]);
        if (!q) bugs.set(-m.id[i], q = { x0: m.x[i], y0: m.y[i], x: m.x[i], y: m.y[i], kind: 8, born: now, seed: h1(m.id[i]), a: h1(m.id[i] + 3) * TAU });
        q.x0 = q.x; q.y0 = q.y; q.x = m.x[i]; q.y = m.y[i]; q.vx = m.vx[i]; q.vy = m.vy[i]; q.seen = seen; q.coat = 0; q.st = 0; q.sx = q.sy = .5;
        continue;
      }
      let b = bodies.get(m.id[i]);
      if (!b) { if (!freeRows.length) continue; b = makeBody(m.id[i], m.type[i], m.x[i], m.y[i], first ? now - 10 : now); bodies.set(m.id[i], b); born = true; }
      b.x0 = b.x; b.y0 = b.y; b.x = m.x[i]; b.y = m.y[i]; b.vx = m.vx[i]; b.vy = m.vy[i]; b.seen = seen; b.busy = m.busy[i]; b.sx = m.sx[i]; b.sy = m.sy[i]; b.load = m.load[i]; b.prey = b.load > 0 ? S.strains[m.ls[i]] : null;
      if (m.fed[i] > b.fed) ate.push(b);
      b.fed = m.fed[i];
    }
    S.lumps.forEach((g, j) => { for (let q = 0; q < 9; q++) { const id = `g${g.t}_${q}`; let b = bodies.get(id); if (!b) { if (!freeRows.length) break; b = makeBody(id, MACRO, g.x, g.y, now); b.guard = q; bodies.set(id, b); born = true; } const a = q / 9 * TAU + g.t, R = 1.02 + .1 * Math.sqrt(g.held); b.x0 = b.x = g.x + Math.cos(a) * R; b.y0 = b.y = g.y + Math.sin(a) * R; b.vx = -Math.sin(a) * .1; b.vy = Math.cos(a) * .1; b.k = .3 + .32 * g.wall; b.seen = seen; b.fed = 0; b.busy = 0; } });
    S.nodes.forEach((g) => { const n = Math.round(4 + 15 * g.grow); for (let q = 0; q < n; q++) { const id = `n${g.t}_${q}`; let b = bodies.get(id); if (!b) { if (!freeRows.length) break; b = makeBody(id, BCELL, g.x, g.y, now); bodies.set(id, b); born = true; } const a = q * 2.39996, R = .78 * Math.sqrt(q + .4); b.x0 = b.x = g.x + Math.cos(a) * R; b.y0 = b.y = g.y + Math.sin(a) * R; b.vx = Math.cos(a) * .02; b.vy = Math.sin(a) * .02; b.k = .82; b.seen = seen; b.fed = 0; b.busy = 0; } });
    for (const [id, b] of bodies) if (b.seen !== seen) { if (!b.gone) b.gone = now; if (first || now - b.gone > 1.6) { freeRows.push(b.row); bodies.delete(id); born = true; } }
    if (born) crew();
    sweepCaps(S.caps);

    for (let i = 0; i < S.pn; i++) {
      let q = bugs.get(p.id[i]);
      if (!q) bugs.set(p.id[i], q = { x0: p.x[i], y0: p.y[i], x: p.x[i], y: p.y[i], born: first ? now - 9 : now, seed: h1(p.id[i]), a: h1(p.id[i] + 7) * TAU });
      q.x0 = q.x; q.y0 = q.y; q.x = p.x[i]; q.y = p.y[i]; q.vx = p.vx[i]; q.vy = p.vy[i]; q.kind = 4 + p.kind[i]; q.coat = p.coat[i]; q.st = p.st[i]; q.sx = p.sx[i]; q.sy = p.sy[i]; q.seen = seen; const own = S.strains[p.strain[i]]; q.strain = own?.id; q.mask = own && own.tr & MASK && !own.bare;
    }
    for (const [id, q] of bugs) if (q.seen !== seen) {
      bugs.delete(id);
      if (first || ghosts.length > 160) continue;
      let to = null, bd = 6;
      if (q.kind !== 8) for (const b of ate) { const d = (b.x - q.x) ** 2 + (b.y - q.y) ** 2; if (d < bd) { bd = d; to = b; } }
      if (to && !to.gone) { to.meals.push({ q, at: now, dx: (q.px ?? q.x) - (to.px ?? to.x), dy: (q.py ?? q.y) - (to.py ?? to.y), slot: to.bites++ }); if (to.meals.length > 5) to.meals.shift(); } else ghosts.push({ ...q, at: now });
    }
    ghosts = ghosts.filter((g) => now - g.at < 1.8);
  }
  const h1 = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

  // What white cells are filled with hangs from their outlines, so it only changes when one comes or goes.
  function crew() {
    born = false; crowd = [...bodies.values()];
    for (const [set, key] of [[bodyMols, 'dots'], [nucMols, 'chrom']]) { set.n = 0; for (const b of crowd) { const n = Math.min(b[key].length / 8, set.max - set.n); set.data.set(b[key].subarray(0, n * 8), set.n * 8); set.n += n; } set.upload(); }
  }
  function makeBody(id, type, x, y, born) {
    const row = freeRows.pop(), n = typeof id === 'number' ? id : [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) >>> 0, r = makeRng(n), T = BODY[type];
    const dots = [], chrom = [], gap = .2, plasma = type === BCELL, tag = -600 - row;
    const fam = FAM[T.fam], core = FAM[T.core];
    for (let y = -1, q = 0; y < 1; y += gap * .866 / T.r, q++) for (let x = -1 + (q & 1) * gap / 2 / T.r; x < 1; x += gap / T.r) {
      const u = x + r.range(-.05, .05) / T.r, w = y + r.range(-.05, .05) / T.r, f = Math.hypot(u, w), a = Math.atan2(w, u), t = (((a / TAU) + 1) % 1) * RAYS;
      if (f < .92) {
        const kind = type === NEUTRO ? pickOf([['seed', 4, .1], ['lump', 2, .11], ['pair', 2, .1]], r) : plasma ? pickOf([['ribosome', 3, .13], ['why', .8, .17], ['knob', 2, .1]], r) : pickOf(PACK.cell, r);
        dots.push(t, f, kind[2] * 1.22 * r.range(.85, 1.15), r.next() * TAU, spr(kind[0], r), kind[0] === 'why' ? FAM.teal : type === NEUTRO && kind[0] === 'seed' && r.chance(.3) ? FAM.honey : r.chance(.05) ? FAM.treg : fam, r.next(), tag);
      }
      if (f < .9 && T.nuc * T.r * .99 > f * T.r * .001) { const g = f / T.nuc; if (g < .9) chrom.push(t, g, .13 * r.range(.85, 1.15), r.next() * TAU, spr(r.chance(.45) ? 'nucleosome' : 'knob', r), core, r.next(), tag); }
    }
    return { id, type, row, x0: x, y0: y, x, y, vx: 0, vy: 0, dots: new Float32Array(dots), chrom: new Float32Array(chrom), born, gone: 0, fed: 0, busy: 0, k: 1, meals: [], bites: 0, load: 0, ph: r.next() * TAU, ph2: r.next() * TAU, size: r.range(.9, 1.12), dir: r.next() * TAU, arms: type === SENTRY ? 5 + r.int(3) : 0, seen: 0, sx: -1, sy: -1, rays: new Float32Array(RAYS), nuc: new Float32Array(RAYS), tone: r.next() };
  }

  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function pose(b, x, y, now, dt) {
    const T = BODY[b.type], sp = Math.hypot(b.vx, b.vy), age = Math.min(1, (now - b.born) / 1.1), bye = b.gone ? Math.max(0, 1 - (now - b.gone) / 1.5) : 1;
    if (sp > .02) b.dir += wrapA(Math.atan2(b.vy, b.vx) - b.dir) * Math.min(1, dt * 1.5);
    const bite = b.meals.length ? b.meals[b.meals.length - 1] : null, cup = bite && now - bite.at < 1.3 ? Math.sin(Math.PI * Math.min(1, (now - bite.at + .15) / 1.45)) : 0, to = cup ? Math.atan2(bite.dy, bite.dx) : 0;
    const R = T.r * b.size * b.k * (1 + .035 * Math.min(5, b.load)), lean = Math.min(1, sp / .35), t = now;
    const r = b.rays, n = b.nuc, nr = T.r * b.size * b.k * T.nuc, sd = Math.sin(b.dir), cd = Math.cos(b.dir), sp1 = Math.sin(b.ph), cp1 = Math.cos(b.ph);
    const u3 = b.ph + t * .31, u5 = b.ph2 - t * .43, u8 = b.ph + t * .37, s3 = Math.sin(u3), c3 = Math.cos(u3), s5 = Math.sin(u5), c5 = Math.cos(u5), s8 = Math.sin(u8), c8 = Math.cos(u8);
    for (let k = 0; k < RAYS; k++) {
      const a = k / RAYS * TAU;
      let q;
      if (b.guard !== undefined) { const d = C1[k] * cd + S1[k] * sd; q = R * (.62 + .62 * d * d) * (1 + .05 * (S3[k] * cp1 + C3[k] * sp1)); }
      else if (b.type === SENTRY) { const w = Math.cos((a - b.ph - .12 * Math.sin(t * .35 + b.ph2)) * b.arms / 2), arm = Math.pow(w * w, 5); q = R * (.36 + (.62 + .22 * Math.sin(b.ph2 + Math.floor((a - b.ph + 7) * b.arms / TAU) * 2.4 + t * .3)) * arm + .03 * Math.sin(5 * a + t)); }
      else {
        const front = C1[k] * cd + S1[k] * sd, amp = b.type === MACRO ? 1 : b.type === NEUTRO ? .8 : .3;
        q = R * (1 + amp * (.10 * (S3[k] * c3 + C3[k] * s3) + .075 * (S5[k] * c5 + C5[k] * s5) + .05 * (S8[k] * c8 + C8[k] * s8)) + lean * amp * (.30 * (front > 0 ? front * front * front : 0) - .10 * Math.max(0, -front)));
        if (cup) { const d = Math.abs(wrapA(a - to)); q += R * cup * (.5 * Math.exp(-(((d - .52) / .21) ** 2)) - .16 * Math.exp(-((d / .26) ** 2))); } // two arms close round a meal
      }
      r[k] = q;
      const c2 = C2[k] * cp1 - S2[k] * sp1;
      n[k] = b.type === NEUTRO ? nr * (.72 + .36 * (C3[k] * cp1 - S3[k] * sp1)) : b.type === MACRO ? nr * (1 - .28 * (C1[k] * cd + S1[k] * sd) + .08 * c2) : nr * (1 + .05 * c2);
    }
    const s = age * age * (3 - 2 * age) * (.25 + .75 * bye), row = BASEW + b.row, off = b.type === MACRO || b.type === NEUTRO ? -.2 * R * lean : 0;
    setRays(row, r); setRays(row + MAXW, n);
    b.px = x; b.py = y; b.s = s;
    const f = FAM[T.fam];
    put(row, x, y, s, 0, f, b.tone, 1, bye, 0, rad.per[row], b.tone, T.hw / .1);
    put(row + MAXW, x + Math.cos(b.dir) * off, y + Math.sin(b.dir) * off, s, 0, FAM[T.core], b.tone, 1, bye, 0, rad.per[row + MAXW], b.tone, .55);
    const o = row * 16 + 12, o2 = o + MAXW * 16; // what the filling hangs from: its size, and a place kept free for the nucleus
    state[o] = state[o2] = Math.min(1, b.k * 1.15); state[o + 1] = cd * off; state[o + 2] = sd * off; state[o + 3] = nr * .8;
  }
  const rayAt = (r, a) => { const f = (((a / TAU) % 1) + 1) % 1 * RAYS, k = f | 0; return lerp(r[k], r[(k + 1) & 63], f - k); };

  // Ticks are coarse; the eye should see a curve, not a corner.
  const seat = [0, 0];
  function glide(q, x, y, dt) {
    const far = q.px === undefined || (x - q.px) ** 2 + (y - q.py) ** 2 > 6, k = far ? 1 : 1 - Math.exp(-dt * 9);
    seat[0] = far ? x : q.px + (x - q.px) * k; seat[1] = far ? y : q.py + (y - q.py) * k;
    q.px = seat[0]; q.py = seat[1];
    return seat;
  }

  // ---- drawing ----
  const cam = { x: W / 2, y: H / 2, s: 30, jig: 1 };
  let beatNo = 0; // frames drawn; what all draws of a frame share is set once for each program
  function common(prog, dpr, now) {
    gl.useProgram(prog.p);
    const u = prog.u;
    if (u.uBodies) gl.uniform1f(u.uBodies, layered);
    if (prog.at === beatNo) return u;
    prog.at = beatNo;
    if (u.uC) gl.uniform2f(u.uC, cam.x, cam.y);
    if (u.uS) gl.uniform1f(u.uS, cam.s * dpr);
    if (u.uR) gl.uniform2f(u.uR, canvas.width, canvas.height);
    if (u.uT) gl.uniform1f(u.uT, now % 4000);
    if (u.uPal) gl.uniform3fv(u.uPal, PALET);
    if (u.uHot) { gl.uniform4fv(u.uHot, tone.hot); gl.uniform3fv(u.uShade, tone.shade); gl.uniform3fv(u.uDim, tone.dim); }
    if (u.uFa) { G.bind(0, texA); gl.uniform1i(u.uFa, 0); }
    if (u.uFb) { G.bind(1, texB); gl.uniform1i(u.uFb, 1); }
    if (u.uNoise) { G.bind(2, noise); gl.uniform1i(u.uNoise, 2); }
    if (u.uRad) { G.bind(3, texR); gl.uniform1i(u.uRad, 3); }
    if (u.uState) { G.bind(4, texS); gl.uniform1i(u.uState, 4); }
    if (u.uAtlas) { G.bind(5, atlas, gl.TEXTURE_2D_ARRAY); gl.uniform1i(u.uAtlas, 5); }
    return u;
  }

  let layered = 0;
  const wet = { x: 0, y: 0, s: 0, part: 0, dry: false }; // where the eye was in the last frame, the part of the tissue painted then, and whether its sheet is whole
  function draw(sim, { alpha, now, dpr, edge = 0, rest = 0, dt }) {
    if (!world || sim.world !== world) build(sim);
    const S = sim.state;
    if (S.t !== seenT) observe(sim, now);
    beatNo++;
    // Tissue only trembles. Unless the eye is close or moves, it is painted on its sheet, a part a frame, in turn; else straight into the scene.
    const parts = cam.s * dpr < 130 ? 3 : cam.s * dpr < 300 ? 2 : 1, straight = parts === 1 || cam.x !== wet.x || cam.y !== wet.y || cam.s !== wet.s, whole = straight || !wet.dry;
    wet.x = cam.x; wet.y = cam.y; wet.s = cam.s; wet.part = whole ? 0 : (wet.part + 1) % parts; wet.dry = !straight;
    // tissue: it breathes, and gives way to whoever pushes through
    const settle = 1 - Math.exp(-dt * 3.2);
    for (let i = 0; i < nc; i++) {
      const c = A.cells[i]; let ax = Math.sin(now * .31 + c.hue * 40) * .035, ay = Math.cos(now * .27 + c.tone * 40) * .035;
      for (const b of crowd) if (b.px !== undefined && !b.gone) { const dx = c.x - b.px, dy = c.y - b.py, dd = dx * dx + dy * dy, R = c.mean + BODY[b.type].r * .95; if (dd < R * R && dd > 1e-4) { const d = Math.sqrt(dd), w = .42 * (1 - d / R) / d; ax += dx * w; ay += dy * w; } }
      const L = Math.hypot(ax, ay), m = L > .3 ? .3 / L : 1;
      nudge[i * 2] += (ax * m - nudge[i * 2]) * settle; nudge[i * 2 + 1] += (ay * m - nudge[i * 2 + 1]) * settle;
    }
    for (let i = 0; i < nc; i++) {
      const q = shown[i], size = S.c.size[i], live = size > 0, target = live ? .55 + .45 * size : 0, k = 1 - Math.exp(-dt * (live ? 1.2 : 1.6));
      q.s += (target - q.s) * k; if (q.s < .02) q.s = 0;
      q.h += ((live ? Math.min(1, .15 + S.c.hp[i]) : .15) - q.h) * k;
      q.v += ((live && S.c.vst[i] >= 0 && !S.c.lat[i] ? S.c.vir[i] : 0) - q.v) * k;
      const c = A.cells[i];
      const X = c.x + nudge[i * 2], Y = c.y + nudge[i * 2 + 1];
      put(i, X, Y, q.s * (1 + .008 * Math.sin(now * .8 + c.hue * 30)), 0, state[i * 16 + 4], c.tone, q.h, 1, q.v, rad.per[i], c.hue, 1);
      q.rot += ((live ? 0 : S.c.rot[i]) - q.rot) * k; state[i * 16 + 12] = q.rot;
      put(nc + i, X + c.nx * q.s, Y + c.ny * q.s, q.s * (1 - .25 * q.v), 0, FAM.nucleus, c.hue, q.h, 1, q.v * .8, rad.per[nc + i], c.tone, .85);
    }
    // white cells
    let used = 0;
    arms.n = 0; crit.n = 0; foam.n = 0;
    const sprite = (set, x, y, size, rot, sp, fam, rnd, row) => { if (set.n >= set.max) return; const o = set.n++ * 8, d = set.data; d[o] = x; d[o + 1] = y; d[o + 2] = size; d[o + 3] = rot; d[o + 4] = sp; d[o + 5] = fam; d[o + 6] = rnd; d[o + 7] = row; };
    const critter = (x, y, size, a, kind, fam, seed, fade, coat, asleep, sx, sy) => { if (crit.n >= crit.max) return; const o = crit.n++ * 12, d = crit.data; d[o] = x; d[o + 1] = y; d[o + 2] = size; d[o + 3] = a; d[o + 4] = kind; d[o + 5] = fam; d[o + 6] = seed; d[o + 7] = fade; d[o + 8] = coat; d[o + 9] = asleep; d[o + 10] = sx; d[o + 11] = sy; };
    for (let r2 = 0; r2 < 2 * MAXW; r2++) state[(BASEW + r2) * 16 + 2] = 0;
    if (!wet.part) plast.n = 0;
    if (!wet.part) for (const q of plastids) if (shown[q.i].s > .2) { // sap carries the green bodies slowly round each cell
      const a = (((q.a + now * .0026 * q.v) % 1) + 1) % 1 * TAU, r = A.cells[q.i].r, R = rayAt(r, a) - .27, e = .12, R2 = rayAt(r, a + e) - .27;
      sprite(plast, Math.cos(a) * R, Math.sin(a) * R, q.z, Math.atan2(Math.sin(a + e) * R2 - Math.sin(a) * R, Math.cos(a + e) * R2 - Math.cos(a) * R), q.sp, FAM.mito, q.rnd, q.i);
    }
    const drift = 2.25 * S.tide * dt;
    for (const q of sea) {
      const x = q.x | 0, y = q.y | 0, i = Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x));
      if ((q.life -= dt) <= 0 || q.x < -1 || q.x > W + 1 || world.lum[i] < .6) { const j = rng.pick(world.lcells); q.x = j % W + rng.next(); q.y = (j / W | 0) + rng.next(); q.full = q.life = rng.range(1.5, 5); q.a = Math.atan2(world.flow.v[j], world.flow.u[j]); continue; }
      const u = world.flow.u[i], v = world.flow.v[i], sp = Math.hypot(u, v);
      q.x += u * drift; q.y += v * drift; if (sp > .02) q.a += wrapA(Math.atan2(v, u) - q.a) * Math.min(1, dt * 3);
      sprite(foam, q.x, q.y, (q.seed < .93 ? q.z : .16) * (.45 + .75 * Math.min(1, sp * S.tide * 1.4)) * Math.min(1, q.life * 1.5, (q.full - q.life) * 2), q.a, q.seed < .93 ? SPRITE.stroke.at : SPRITE.star.at, FAM.honey, q.seed, -1);
    }
    for (const b of crowd) {
      const [x, y] = glide(b, lerp(b.x0, b.x, alpha), lerp(b.y0, b.y, alpha), dt);
      pose(b, x, y, now, dt); used = Math.max(used, b.row + 1);
      if (b.type === BCELL && b.guard === undefined) for (let k = 0; k < 9; k++) { const a = b.ph + k * .698 + .1 * Math.sin(now * .4 + k), R = rayAt(b.rays, a) * b.s + .13; sprite(arms, x + Math.cos(a) * R, y + Math.sin(a) * R, .19 * b.s, a + Math.PI / 2, SPRITE.why.at + k % 3, FAM.teal, h1(k + b.ph), -100 - b.row); }
    }
    // friends
    for (const s of mats) {
      const a = S.f0[s.i], b = S.f1[s.i], c = S.f2[s.i], q = s.r * Math.max(.74, a + b + c), want = q < a ? 0 : q - a < b ? 1 : q - a - b < c ? 2 : -1;
      if (want !== s.kind) { s.g -= dt * 1.4; if (s.g <= 0) { s.kind = want; s.g = 0; } } else if (want >= 0) s.g = Math.min(1, s.g + dt * .8);
      if (s.kind >= 0 && s.g > 0) { const w = now * .5 + s.seed * 60; critter(s.x + Math.sin(w) * .05, s.y + Math.cos(w * 1.2) * .05, [.41, .34, .43][s.kind] * (.9 + .2 * s.seed), s.a + Math.sin(w * .7) * .12, 1 + s.kind, [FAM.sage, FAM.mustard, FAM.celery][s.kind], s.seed, s.g, 0, 0, .5, .5); }
    }
    // blood
    const beat = Math.pow(Math.max(0, Math.sin(now * 4.1)), 3), rush = (world.P.cells ? .28 + .5 * S.sap : (.9 + 1.9 * beat) * (world.P.water ? .8 : 1)) * S.flow;
    for (const c of reds) {
      const L = c.L; c.s = (c.s + c.way * rush * dt + L.total) % L.total;
      const [x, y, tx, ty] = L.at(c.s), o = c.o + .06 * Math.sin(now * .8 + c.seed * 40), end = Math.min(1, (L.total - c.s) * 1.2);
      c.a += c.w * dt * (.4 + rush);
      if (c.sap) { if (c.seed < .4) sprite(foam, x - ty * o, y + tx * o, (.5 + c.seed) * end * Math.min(1, rush * 1.6), Math.atan2(ty, tx), SPRITE.stroke.at, FAM.brick, c.seed, -1); else critter(x - ty * o, y + tx * o, c.z * end, c.a, 9, c.seed < .5 ? FAM.brick : FAM.plasma, c.seed, 1, 0, 0, 0, 0); continue; }
      const f = Math.min(end, Math.max(0, (S.blood * 1.04 - c.show) * 8));
      if (f > 0) critter(x - ty * o, y + tx * o, c.z, Math.atan2(ty, tx) + (c.tilt > .5 ? .5 * Math.sin(c.a) : c.a), 0, FAM.brick, c.seed, f, c.tilt, 0, 0, 0);
      else if (c.show > .9) critter(x - ty * o, y + tx * o, .3, c.a, 9, FAM.plasma, c.seed, 1, 0, 0, 0, 0);
    }
    // capillaries carry red cells in single file
    for (const q of S.caps) { const n = capAt(q); const N = Math.floor(n.len / 1.1); for (let k = 0; k < N; k++) { const t = ((k + now * .55 * S.flow) % N) / N, [x, y, a] = n.at(t); const z = n.girth(t); critter(x, y, .43 * Math.min(1, .3 + q.flow) * Math.min(1, z), a, 0, FAM.brick, h1(k + q.t), Math.min(1, z * 2 - .5), .8, 0, 0, 0); } }
    // hijackers growing inside cells
    const firstBug = crit.n;
    for (let i = 0; i < nc; i++) if (S.c.vst[i] >= 0 && shown[i].s > .3) {
      const c = A.cells[i], n = S.c.lat[i] ? 1 : Math.ceil(shown[i].v * 22);
      for (let k = 0; k < n; k++) {
        const a = h1(i * 31 + k) * TAU, f = S.c.lat[i] ? .2 : .30 + .52 * h1(i * 17 + k * 3), R = rayAt(c.r, a) * f * shown[i].s, z = S.c.lat[i] ? .16 : .19 * Math.min(1, shown[i].v * 24 - k + .3);
        if (S.c.lat[i]) critter(c.x + c.nx + Math.cos(a) * c.nr * .4, c.y + c.ny + Math.sin(a) * c.nr * .4, .26, a, 7, FAM.vermilion, h1(i + k), 1, 0, 1, 0, 0);
        else critter(c.x + nudge[i * 2] + Math.cos(a) * R + .02 * Math.sin(now + k), c.y + nudge[i * 2 + 1] + Math.sin(a) * R + .02 * Math.cos(now * 1.2 + k), z, a, 6, FAM.vermilion, h1(i * 3 + k), 1, 0, 0, S.c.vsx[i], S.c.vsy[i]);
      }
    }
    // invaders
    const KF = [FAM.plum, FAM.aubergine, FAM.vermilion], KS = [.46, .44, .26];
    const bug = (q, x, y, fade) => {
      const sp = Math.hypot(q.vx ?? 0, q.vy ?? 0);
      if (q.kind === 8) { if (sp > .01) q.a += wrapA(Math.atan2(q.vy, q.vx) - q.a) * Math.min(1, dt * 3); critter(x, y, .2, q.a, 8, FAM.killer, q.seed, fade, 0, 0, .5, .5); return; }
      const k = q.kind - 4;
      if (q.st) { critter(x, y, .3, q.a, 7, KF[k], q.seed, fade, 0, 1, 0, 0); return; }
      if (k === 1 && world.P.cells) { critter(x, y, .43, Math.atan2(q.vy, q.vx) + .1 * Math.sin(now * .5 + q.seed * 50), 11, FAM.aubergine, q.seed, fade, 0, 0, q.sx, q.sy); return; }
      if (k === 0 && sp > .015) q.a += wrapA(Math.atan2(q.vy, q.vx) - q.a) * Math.min(1, dt * 2.2); else q.a += Math.sin(now * .7 + q.seed * 50) * dt * .25;
      const z = KS[k] * (.92 + .16 * q.seed);
      critter(x, y, z, q.a, q.kind, q.mask ? (k ? FAM.mustard : FAM.sage) : KF[k], q.seed, fade, q.coat, q.mask ? 2 : 0, q.sx, q.sy);
      const n = Math.round(q.coat * 10);
      for (let i = 0; i < n; i++) { // antibodies hold on by both arms
        const a = i / 10 * TAU + q.seed * 9, ca = Math.cos(a), sa = Math.sin(a), h = k === 0 ? .62 : k === 1 ? .3 : 0, R = k === 0 ? .34 : k === 1 ? .56 : .74, lx = (Math.sign(ca) * h * Math.min(1, Math.abs(ca) * 1.6) + ca * (R + .42)) * z, ly = sa * (R + .42) * z, c = Math.cos(q.a), s = Math.sin(q.a);
        sprite(after, x + lx * c - ly * s, y + lx * s + ly * c, .18 * fade, a + q.a + Math.PI / 2 + Math.PI, SPRITE.why.at + i % 3, FAM.teal, h1(i + q.seed), -1);
      }
    };
    after.n = 0;
    for (const q of bugs.values()) { const [x, y] = glide(q, lerp(q.x0, q.x, alpha), lerp(q.y0, q.y, alpha), dt); bug(q, x, y, Math.min(1, (now - q.born) * 1.4 + .05)); }
    for (const g of ghosts) bug({ ...g, coat: 0, vx: 0, vy: 0 }, g.x, g.y, Math.max(0, 1 - (now - g.at) / 1.7));

    const held = crit.n; // what a granuloma holds shows through its guards
    for (const g of S.lumps) for (let k = 0; k < g.held; k++) { const a = k * 2.4, R = .23 * Math.sqrt(k + .3) * 1.15; critter(g.x + Math.cos(a) * R, g.y + Math.sin(a) * R, .27, a * 3, 5, FAM.aubergine, h1(k + g.t), 1, 0, 0, g.sx, g.sy); }

    // meals: pulled in between two arms, then a bubble that shrinks as it is digested
    for (const b of crowd) {
      const R = BODY[b.type].r * b.size * b.k, full = b.type === MACRO ? 9 : 5;
      if (b.meals.length && now - b.meals[0].at > full) b.meals.shift();
      for (const f of b.meals) {
        const t = now - f.at, e = Math.min(1, t / 1.1), k = e * e * (3 - 2 * e), a = f.slot * 2.4 + b.ph, x = b.px + lerp(f.dx, Math.cos(a) * R * .46, k), y = b.py + lerp(f.dy, Math.sin(a) * R * .46, k), left = 1 - Math.max(0, t - 1.5) / (full - 1.5);
        const z = [.46, .44, .26][f.q.kind - 4] ?? .3, shut = Math.min(1, Math.max(0, t - .6) * 2.4);
        if (shut > 0) critter(x, y, (.2 + z * .92 * Math.sqrt(left)) * shut * b.s, 0, 10, FAM.macro, f.q.seed, 1, 0, 0, 0, 0);
        bug({ ...f.q, st: 0, mask: 0, coat: f.q.coat * (1 - e), vx: 0, vy: 0 }, x, y, (1 - .28 * k) * (.35 + .65 * left) * Math.min(1, left * 4) * b.s);
      }
      if (b.load > 0 && b.prey) { // passengers it swallowed and could not kill
        const n = Math.ceil(b.load), K = b.prey.kind;
        critter(b.px, b.py, (.3 + .13 * n) * b.s, 0, 10, FAM.macro, .3, 1, 0, 0, 0, 0);
        for (let k = 0; k < n; k++) { const a = k * 2.4 + now * .22, d = .19 * Math.sqrt(k + .2); critter(b.px + Math.cos(a) * d, b.py + Math.sin(a) * d, .3 * b.s, a * 1.7 + now * .4, 4 + K, KF[K], h1(k + b.row), 1, 0, 0, b.sx, b.sy); }
      }
    }

    const guts = BASEW + MAXW;
    gl.bindTexture(gl.TEXTURE_2D, texR.t); if (used) for (const row of [BASEW, guts]) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, RAYS, used, gl.RG, gl.FLOAT, rad, row * RAYS * 2);
    gl.bindTexture(gl.TEXTURE_2D, texS.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, BASEW + used, gl.RGBA, gl.FLOAT, state); if (used) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, guts, 4, used, gl.RGBA, gl.FLOAT, state, guts * 16);
    crit.upload(); after.upload(); arms.upload(); foam.upload(); if (!wet.part) plast.upload();

    let u, top = -9, low = H + 9; // the band of the sheet that is being painted
    const mol = (set, f, jig = 1, rot = 0, base = 0, prog = P.mol) => { u = common(prog, dpr, now); gl.uniform1i(u.uBase, base); if (u.uTissue) gl.uniform1i(u.uTissue, 7); gl.uniform1f(u.uRot, rot); gl.uniform1f(u.uFlush, f); gl.uniform1f(u.uJig, jig * cam.jig); set.band ? set.band(top, low) : set.draw(4); };
    const fill = (base, n, f, prog = P.fill) => { u = common(prog, dpr, now); gl.uniform1i(u.uBase, base); if (u.uFlush) gl.uniform1f(u.uFlush, f); gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 192, n); };
    const skin = (base, n, hw, f) => { u = common(P.ribbon, dpr, now); gl.uniform1i(u.uBase, base); gl.uniform1f(u.uHw, hw); gl.uniform1f(u.uFlush, f); gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 130, n); };
    const drawCrit = (from, n) => { common(P.crit, dpr, now); crit.range(from, n); };

    // ---- tissue ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, (straight ? target : tissue).f); gl.viewport(0, 0, tissue.w, tissue.h);
    const h = tissue.h, y0 = whole ? 0 : Math.round(h * wet.part / parts), y1 = whole ? h : Math.round(h * (wet.part + 1) / parts);
    gl.clear(whole ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.DEPTH_BUFFER_BIT);
    if (!whole) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, h - y1, tissue.w, y1 - y0); }
    top = cam.y + (y0 - h / 2) / (cam.s * dpr); low = cam.y + (y1 - h / 2) / (cam.s * dpr);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ZERO, gl.ZERO, gl.ZERO);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); fill(0, nc, 1); // cells first: nothing is painted beneath them
    gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.depthMask(false);
    u = common(P.ground, dpr, now); G.bind(6, A.tex); gl.uniform1i(u.uWalls, 6); gl.uniform4f(u.uBox, A.X0, A.Y0, W + 8, H + 8);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    mol(setGround, 1); if (straight) mol(foam, .3, .4); mol(setRope, 1, .3); mol(setRot, .8, .6, 1);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); // from here on, alpha keeps what still shows of the depth
    mol(setCells, 1); if (!world.P.cells) mol(setOrg, 1, .6);
    fill(nc, nc, .7); if (world.P.cells) { mol(plast, .8, .5); mol(setOrg, 1, .6); } mol(setNuclei, .7); skin(nc, nc, .055, .7); skin(0, nc, .1, 1);
    mol(setField, .3, 1.4);
    for (const s of strips) { u = common(P.lining, dpr, now); gl.uniform1f(u.uHw, 1); gl.uniform1f(u.uFlush, .8); gl.bindVertexArray(s.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, s.n); }
    mol(setLining, .8, .5);
    drawCaps(S, dpr, now);

    // ---- what moves over it ----
    if (!straight) {
      gl.disable(gl.SCISSOR_TEST); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      u = common(P.copy, dpr, now); G.bind(7, tissue.t); gl.uniform1i(u.uTissue, 7); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      mol(foam, .3, .4, 0, 0, P.sap);
    } else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (used) { // each white cell hides what lies behind it
      layered = 1; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.colorMask(false, false, false, false); fill(BASEW, used, 0, P.mask);
      layered = 0; gl.colorMask(true, true, true, true); gl.depthMask(false);
    }
    drawCrit(0, firstBug);
    drawCrit(firstBug, held - firstBug);
    if (used) {
      layered = 1; gl.depthMask(true);
      fill(BASEW, used, .25);
      gl.depthMask(false);
      mol(bodyMols, .2, 1, 0, BASEW); mol(arms, .2); fill(guts, used, .1); mol(nucMols, .1, 1, 0, guts); skin(guts, used, .1, .1); skin(BASEW, used, .1, .2);
      gl.depthMask(true); gl.disable(gl.DEPTH_TEST); layered = 0;
    }
    if (crit.n > held) drawCrit(held, crit.n - held);
    mol(after, 0);

    gl.disable(gl.BLEND); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    G.bind(7, target.t); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    u = common(P.post, dpr, now); gl.uniform1i(u.uScene, 7);
    gl.uniform1f(u.uD, dpr); gl.uniform1f(u.uEdge, edge); gl.uniform1f(u.uRest, rest);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const after = G.instances(8, 6000);

  // ---- capillaries: a tube ribbon rebuilt when the set changes ----
  const caps = new Map();
  const girth = (t, L) => { const a = t * L, b = (1 - t) * L; return (1 + .7 * Math.exp(-a * 1.6)) * Math.sqrt(Math.min(1, .02 + b / 1.5)) * (.8 + .2 * Math.min(1, b / 4)); };
  function capAt(q) {
    let c = caps.get(q.t);
    if (c) return c;
    const dx = q.x2 - q.x, dy = q.y2 - q.y, L = Math.hypot(dx, dy), b = q.bend * .16 * L, nx = -dy / L, ny = dx / L;
    const at = (t) => { const s = Math.sin(Math.PI * t) * b + Math.sin(t * 11) * .16, ds = Math.PI * Math.cos(Math.PI * t) * b / L + Math.cos(t * 11) * 1.76 / L; return [q.x + dx * t + nx * s, q.y + dy * t + ny * s, Math.atan2(dy / L + ny * ds, dx / L + nx * ds)]; };
    const n = 60, vao = gl.createVertexArray(), buf = gl.createBuffer(), d = new Float32Array(n * 16); let s = 0, px, py;
    for (let i = 0; i < n; i++) { const [x, y, a] = at(i / (n - 1)); if (i) s += Math.hypot(x - px, y - py); px = x; py = y; const z = girth(i / (n - 1), L); for (let e = 0; e < 2; e++) d.set([x, y, -Math.sin(a) * z, Math.cos(a) * z, s, e * 2 - 1, 1, FAM.wall], (i * 2 + e) * 8); }
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); }
    caps.set(q.t, c = { at, len: s, vao, buf, n: n * 2, girth: (t) => girth(t, L) });
    return c;
  }
  function sweepCaps(live) { for (const [t, c] of caps) if (!live.some((q) => q.t === t)) { gl.deleteVertexArray(c.vao); gl.deleteBuffer(c.buf); caps.delete(t); } }
  function drawCaps(S, dpr, now) {
    for (const q of S.caps) { const c = capAt(q), u = common(P.tube, dpr, now); gl.uniform1f(u.uHw, .62 * Math.min(1, .35 + q.flow)); gl.uniform1f(u.uFlush, .5); gl.bindVertexArray(c.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, c.n); }
  }
  P.tube = G.program(SH.lineVS, SH.tubeFS);

  return { cam, draw, resize, get anatomy() { return A; }, bodies: () => bodies, bugs: () => bugs, pos: (id) => { const q = bugs.get(id) ?? bugs.get(-id) ?? bodies.get(id); return q?.px === undefined ? null : [q.px, q.py]; }, rebuild: () => { world = null; } };
}
