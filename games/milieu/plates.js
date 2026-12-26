// Field guide plates, painted once each on a 2D canvas. Everything follows from the guide entry.
import { makeRng } from '../../shared/rng.js';
import { CAUSES, MASK } from './sim.js';
import { SPRITE, LOBES } from './atlas.js';
import { css, setHost, hostNow, PAPER, INK } from './palette.js';

const TAU = Math.PI * 2;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const memo = new Map();
export function mix(a, b, t) {
  const k = `${a}${b}${t * 50 | 0}`;
  let v = memo.get(k);
  if (!v) { const p = rgb(a), q = rgb(b); memo.set(k, v = '#' + p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('')); }
  return v;
}

// The shape antibodies must fit; the same rule the world view uses.
export const keyForm = (x, y) => ({ gap: .17 + .15 * x, len: .07 + .17 * y, r: .035 + .04 * x, fork: Math.min(1, Math.max(0, (((x * 3.7 + y * 2.3) % 1) - .35) / .4)) * .07, flat: (x * 5.3 + y * 1.9) % 1 > .62 });

let grain = null;
export function paperGrain() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const c = grain.getContext('2d'), d = c.createImageData(256, 256), r = makeRng(5), g = new Float32Array(65536).map(() => r.next());
  for (let i = 0; i < 65536; i++) {
    const x = i & 255, y = i >> 8, n = (g[i] + g[y * 256 + (x + 1 & 255)] + g[(y + 1 & 255) * 256 + x] + g[(y + 1 & 255) * 256 + (x + 1 & 255)]) / 4, v = 236 + (n - .5) * 58;
    d.data.set([v + 4, v, v - 6, 255], i * 4);
  }
  c.putImageData(d, 0, 0);
  return grain;
}

const capsuleSd = (x, y, cx, cy, a, h, r) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = -dx * s + dy * c, k = Math.max(-h, Math.min(h, u)); return Math.hypot(u - k, v) - r; };
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };

// Marching squares, linked into polylines.
function trace(sd, w, h, step = 5) {
  const nx = Math.ceil(w / step) + 5, ny = Math.ceil(h / step) + 5, v = new Float32Array(nx * ny), X = (i) => (i - 2) * step - w / 2, Y = (j) => (j - 2) * step - h / 2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = !i || !j || i === nx - 1 || j === ny - 1 ? 1 : sd(X(i), Y(j)) || 1e-6; // the rim closes every loop
  const next = new Map(), pt = new Map();
  const edge = (i, j, d) => { const k = (j * nx + i) * 2 + d; if (!pt.has(k)) { const a = v[j * nx + i], b = v[d ? (j + 1) * nx + i : j * nx + i + 1], t = a / (a - b); pt.set(k, d ? [X(i), Y(j) + t * step] : [X(i) + t * step, Y(j)]); } return k; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = (v[j * nx + i] < 0) | (v[j * nx + i + 1] < 0) << 1 | (v[(j + 1) * nx + i + 1] < 0) << 2 | (v[(j + 1) * nx + i] < 0) << 3;
    if (!c || c === 15) continue;
    const T = [i, j, 0], R = [i + 1, j, 1], B = [i, j + 1, 0], L = [i, j, 1];
    const segs = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] }[c];
    for (const [a, b] of segs) next.set(edge(...a), edge(...b));
  }
  const heads = new Set(next.keys()); for (const b of next.values()) heads.delete(b);
  const out = [], used = new Set();
  for (const s of [...heads, ...next.keys()]) { if (used.has(s)) continue; const line = []; let k = s; while (k !== undefined && !used.has(k)) { used.add(k); line.push(pt.get(k)); k = next.get(k); } if (k === s) line.push(pt.get(s)); if (line.length > 5) out.push(line); }
  return out;
}
// Walk a polyline at even steps: [x, y, nx, ny, s]
function walk(line, gap) {
  const out = []; let need = 0, s = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], L = Math.hypot(bx - ax, by - ay); if (!L) continue;
    while (need <= L) { const t = need / L; out.push([ax + (bx - ax) * t, ay + (by - ay) * t, (ay - by) / L, (bx - ax) / L, s + need]); need += gap; }
    need -= L; s += L;
  }
  return out;
}

export function paintScene(c, w, h, g, detail = 1) { // in the colours of the body it was found in
  const here = hostNow(); setHost(g.w); try { scene(c, w, h, g, detail); } finally { setHost(here); }
}
function scene(c, w, h, g, detail) {
  const r = makeRng(g.id * 7919 + 13), cause = CAUSES[g.by], U = Math.max(w, h) / 560, pw = w / U, ph = h / U;
  const place = { blood: 'plasma', lumen: 'mucus', tissue: 'matrix' }[g.at] ?? 'matrix', coat = g.tr & MASK ? (g.kind ? 'mustard' : 'sage') : null, hot = cause === 'heat', thin = cause === 'starved' ? .5 : 1;
  c.save(); c.translate(w / 2, h / 2); c.scale(U, U); c.lineJoin = c.lineCap = 'round';

  // ---- brushes ----
  const thinLine = 1 / Math.max(.5, U);
  const blob = (list, x, y, z, a, fam, tone, fade = 0, over = null) => {
    const ink = fade ? mix(css(fam, 3), over, fade * .8) : css(fam, 3), A = css(fam, 0), B = css(fam, 1), C = css(fam, 2);
    c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z);
    const path = (l, e) => { c.beginPath(); if (l[0] === l[2] && l[1] === l[3]) c.arc(l[0], l[1], l[4] + e, 0, TAU); else { const q = Math.atan2(l[3] - l[1], l[2] - l[0]); c.arc(l[2], l[3], l[4] + e, q - Math.PI / 2, q + Math.PI / 2); c.arc(l[0], l[1], l[4] + e, q + Math.PI / 2, q - Math.PI / 2 + TAU); c.closePath(); } };
    c.fillStyle = ink; for (const l of list) { path(l, Math.max(.9, thinLine) / z); c.fill(); }
    c.lineWidth = .55 * Math.max(1, thinLine) / z; c.strokeStyle = mix(ink, A, .35);
    for (const l of list) { const t = Math.min(1, Math.max(0, l[5] * .75 + tone * .45 - .1)), q = t < .5 ? mix(A, B, t * 2) : mix(B, C, t * 2 - 1); c.fillStyle = fade ? mix(q, over, fade) : q; path(l, 0); c.fill(); if (!l[6]) c.stroke(); }
    c.restore();
  };
  const mol = (name, ...a) => blob(LOBES[SPRITE[name].at + r.int(SPRITE[name].n)], ...a);
  const cord = (pts, wd, fam, tone = 1) => { const p = new Path2D(); p.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.strokeStyle = css(fam, 3); c.lineWidth = wd + 1.9; c.stroke(p); c.strokeStyle = css(fam, tone); c.lineWidth = wd; c.stroke(p); };
  const twist = (pts, wd, fam) => { cord(pts, wd, fam); c.strokeStyle = css(fam, 0); c.lineWidth = 1.1; for (const q of walk(pts, wd * 1.05)) { c.beginPath(); c.moveTo(q[0] + q[2] * wd * .42 - q[3] * wd * .25, q[1] + q[3] * wd * .42 + q[2] * wd * .25); c.lineTo(q[0] - q[2] * wd * .42 + q[3] * wd * .25, q[1] - q[3] * wd * .42 - q[2] * wd * .25); c.stroke(); } };

  // ---- room taken, so molecules pack without overlap ----
  const CELL = 26, hash = new Map(), key = (x, y) => Math.floor(x / CELL) * 1000 + Math.floor(y / CELL);
  const take = (x, y, z) => { const k = key(x, y); (hash.get(k) ?? hash.set(k, []).get(k)).push([x, y, z]); };
  const free = (x, y, z) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of hash.get(key(x + i * CELL, y + j * CELL)) ?? []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < (q[2] + z) ** 2 * .82) return false; return true; };
  const reserve = (pts, z) => { for (const q of walk(pts, z)) take(q[0], q[1], z); };

  const regions = []; // front to back
  const add = (R) => { regions.push(R); return R; };
  const wobble = (amp, k) => { const a = r.range(0, 9), b = r.range(0, 9); return (x, y) => amp * (Math.sin(x * k + a) + Math.sin(y * k * 1.13 + b) + .5 * Math.sin((x + y) * k * 1.9 + a)); };

  const ang = r.range(-1.05, -.55) + (r.chance(.5) ? Math.PI / 2 * .9 : 0), F = keyForm(g.x, g.y);
  const fam = ['plum', 'aubergine', 'vermilion'][g.kind], KS = [.46, .44, .26][g.kind];
  const wob = wobble(cause === 'starved' ? 5 : 2.2, .03), later = [];
  let spec, keyScale = 150, keyLight = 2;

  // ---- the specimen: the genus sets the body plan ----
  const ax = Math.cos(ang), ay = Math.sin(ang), plan = g.ge ?? 0, accent = ['honey', 'salmon', 'celery', 'plasma', 'mustard', 'treg'][plan];
  const along = (u, v = 0) => [ax * u - ay * v, ay * u + ax * v];
  const disc = ([cx, cy], R) => (x, y) => Math.hypot(x - cx, y - cy) - R;
  const rod = ([cx, cy], hl, R) => (x, y) => capsuleSd(x, y, cx, cy, ang, hl, R);
  const arc = (Q, half, R) => { const [cx, cy] = along(0, -Q); return (x, y) => { const m = ang + Math.PI / 2, d = Math.atan2(y - cy, x - cx) - m, t = m + Math.max(-half, Math.min(half, Math.atan2(Math.sin(d), Math.cos(d)))); return Math.hypot(x - cx - Q * Math.cos(t), y - cy - Q * Math.sin(t)) - R; }; };
  const both = (f, q, k = 0) => (x, y) => (k ? smin(f(x, y), q(x, y), k) : Math.min(f(x, y), q(x, y)));
  const hexAt = ([cx, cy], R, spin) => (x, y) => { const a = Math.atan2(y - cy, x - cx) + spin, d = Math.hypot(x - cx, y - cy), s = ((a % (TAU / 6)) + TAU / 6) % (TAU / 6) - TAU / 12; return d * Math.cos(s) * .55 + d * .45 - R; };
  const inside = (sd, m) => { for (let k = 0; k < 400; k++) { const x = r.range(-pw / 2, pw / 2), y = r.range(-ph / 2, ph / 2); if (sd(x, y) < -m) return [x, y]; } return null; };
  const tangle = (sd, n, len, wd, col, edge = 7) => { const L = []; for (let k = 0; k < n; k++) { const at = inside(sd, edge + 1); if (!at) continue; let [x, y] = at, a = r.range(0, 6); const pts = []; for (let i = 0; i < len; i++) { pts.push([x, y]); a += r.range(-.55, .55); let nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9; for (let t = 0; t < 12 && sd(nx, ny) > -edge; t++) { a += .55; nx = x + Math.cos(a) * 9; ny = y + Math.sin(a) * 9; } x = nx; y = ny; } L.push({ pts, wd, fam: col, twist: 1 }); } return L; };
  if (g.kind === 0) {
    const R = [112, 98, 82, 70, 168, 520][plan] * r.range(.96, 1.05), one = plan % 2 ? 'aubergine' : 'plum', two = plan % 2 ? 'plum' : 'aubergine';
    const body = [() => rod(along(-62), 176, R), () => both(rod(along(-150), 52, R), rod(along(96), 52, R), 46), () => arc(230, .82, R), () => both(rod(along(-90, R + 14), 130, R), rod(along(40, -R - 14), 110, R)), () => disc([r.range(-14, 14), r.range(-14, 14)], R), () => disc(along(-R + r.range(50, 90)), R)][plan]();
    spec = (x, y) => body(x, y) + wob(x, y);
    const nu = wobble(9, .035), deep = [.6 * R, .56 * R, .6 * R, .56 * R, .5 * R, 190][plan], nucleoid = (x, y) => body(x, y) + deep + nu(x, y);
    add({ name: 'nucleoid', sd: nucleoid, wash: mix(css(one, 2), css('plasma', 1), .55), pack: [['nucleosome', 9, 'chromatin', 2], ['knob', 7, one, 1.4], ['pair', 5.5, 'wax', 2], ['seed', 4, 'wax', 1]] });
    add({ name: 'cytoplasm', sd: (x, y) => spec(x, y) + 30, wash: css(one, 1), pack: [['ribosome', 14.5, one, cause === 'phage' ? .5 : 5], ['barrel', 13, two, .8], ['ring', 11, 'wax', .8], ['lump', 10, one, 3], ['cleft', 9, 'wax', 1.5], ['trio', 8, one, 3], ['knob', 7, two, 2], ['pair', 5.6, one, 4], ['bean', 5, 'wax', 1.5], ['seed', 4, one, 5]], skin: { fam: one, hw: 5 } });
    add({ name: 'periplasm', sd: spec, wash: coat ? css(coat, 1) : mix(css(one, 2), css('wax', 2), .5), pack: [['pair', 5, coat ?? 'wax', 3], ['trefoil', 5, coat ?? one, 1.5], ['seed', 3.6, coat ?? 'wax', 4]], skin: { fam: coat ?? one, hw: 5.5, ports: 1 }, keys: 1 });
    later.push(() => { // flagella: a tuft behind, or all around
      const rim = trace(spec, pw + 40, ph + 40).flatMap((L) => walk(L, 9)).filter((q) => Math.abs(q[0]) < pw / 2 && Math.abs(q[1]) < ph / 2), out = [], round = plan >= 4, picked = [], want = [4, 3, 1, 5, 7, 5][plan];
      for (let k = 0; k < 300 && picked.length < want && rim.length; k++) { const q = r.pick(rim), back = q[2] * ax + q[3] * ay; if ((round || back > (plan === 2 ? .97 : .82)) && picked.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > (round ? 80 : 30))) picked.push(q); }
      for (const [bx, by, nx, ny] of picked) { const da = Math.atan2(ny, nx) * (round ? 1 : .5) + (round ? 0 : ang * .5), phase = r.range(0, 6), pts = []; const dir = round ? da : ang + Math.max(-.3, Math.min(.3, Math.atan2(Math.sin(Math.atan2(ny, nx) - ang), Math.cos(Math.atan2(ny, nx) - ang)) * .5)); for (let t = 0; t < 460; t += 7) { const o = Math.sin(t * .038 + phase) * Math.min(24, t * .3) - Math.sin(phase) * Math.min(24, t * .3) * Math.max(0, 1 - t / 90); pts.push([bx + Math.cos(dir) * t - Math.sin(dir) * o, by + Math.sin(dir) * t + Math.cos(dir) * o]); } out.push({ pts, wd: plan === 2 ? 12 : 8, fam: two, twist: 1, motor: [bx, by, Math.atan2(ny, nx)] }); }
      return out;
    });
    later.push(() => tangle(nucleoid, plan === 3 ? 6 : 5, 130, 5, accent));
  } else if (g.kind === 1) {
    const R = [158, 120, 178, 84, 98, 430][plan] * r.range(.97, 1.04), T = [74, 62, 112, 52, 54, 96][plan], tri = r.range(0, 2);
    const body = [() => rod([r.range(-14, 14), r.range(-14, 14)], 52, R), () => both(disc(along(-R * .9), R), disc(along(R * .9), R), 34), () => disc([r.range(-12, 12), r.range(-12, 12)], R), () => arc(260, .74, R), () => { const at = (k) => disc([Math.cos(tri + k * TAU / 3) * R * 1.08, Math.sin(tri + k * TAU / 3) * R * 1.08], R); return both(both(at(0), at(1), 26), at(2), 26); }, () => disc(along(-R + r.range(70, 110)), R)][plan]();
    spec = (x, y) => body(x, y) + wob(x, y);
    const nu = wobble(8, .04), cyto = (x, y) => spec(x, y) + T, nucleoid = (x, y) => body(x, y) + T + [52, 30, 34, 14, 22, 130][plan] + nu(x, y);
    const drops = []; for (let k = 0; k < 40 && drops.length < 3 + (plan === 4 ? 2 : 0); k++) { const z = r.range(13, 24) * (plan === 3 || plan === 4 ? .7 : 1), at = inside(cyto, z + 9); if (at && drops.every((d) => Math.hypot(d[0] - at[0], d[1] - at[1]) > d[2] + z + 6)) drops.push([...at, z]); }
    later.push(() => drops.map((d) => ({ drop: d, fam: ['honey', 'mustard', 'honey', 'salmon', 'celery', 'honey'][plan] })), () => tangle(nucleoid, plan === 4 ? 3 : 2, 60, 4.4, accent, 5));
    add({ name: 'nucleoid', sd: nucleoid, wash: mix(css('aubergine', 2), css('plasma', 1), .5), pack: [['nucleosome', 9, 'chromatin', 2], ['knob', 7, 'wax', 1.4], ['seed', 4, 'aubergine', 2]] });
    add({ name: 'cytoplasm', sd: cyto, wash: css('aubergine', 1), pack: [['ribosome', 14, 'aubergine', 4], ['ring', 11, 'plum', 1], ['lump', 10, 'aubergine', 3], ['trio', 8, 'plum', 2.4], ['cleft', 8, 'wax', 1.6], ['pair', 5.6, 'aubergine', 4], ['seed', 4, 'aubergine', 5]], skin: { fam: 'aubergine', hw: 5 } });
    add({ name: 'wax', sd: (x, y) => spec(x, y) + 14, wash: css('wax', 1), pack: [], skin: { fam: 'wax', hw: 6 }, hairs: T - 21 });
    add({ name: 'capsule', sd: spec, wash: css(coat ?? 'wax', 2), pack: [['sugar', 9, coat ?? 'wax', 3], ['seed', 4, coat ?? 'mucus', 4], ['pair', 5, coat ?? 'wax', 2]], keys: 1, edge: coat ?? 'wax' });
    keyScale = 175; keyLight = 1;
  } else {
    const c0 = [r.range(-10, 10), cause === 'killer' ? 34 : -34], spin = r.range(0, 1), off = ([u, v]) => [c0[0] + u, c0[1] + v];
    const two = [off(along(-104)), off(along(104))], R = [138, 140, 47, 152, 112, 94][plan];
    const outer = [() => hexAt(c0, R, spin), () => disc(c0, R), () => rod(c0, 420, R), () => hexAt(c0, R, spin), () => rod(c0, 58, R), () => both(hexAt(two[0], R, spin), hexAt(two[1], R, spin + .4))][plan]();
    const crack = cause === 'spent' ? r.range(0, TAU) : null, round = plan === 1 || plan === 4;
    spec = round ? (x, y) => outer(x, y) + wob(x, y) * .6 : outer;
    const heart = [null, () => rod(c0, 44, 38), null, () => both(disc(off(along(-44)), 50), disc(off(along(44)), 50), 60), () => (x, y) => { const u = (x - c0[0]) * ax + (y - c0[1]) * ay, v = -(x - c0[0]) * ay + (y - c0[1]) * ax; return Math.max(capsuleSd(u, v, 0, 0, 0, 76, 52), 34 - Math.hypot(u, (Math.abs(v) - 66) * 1.1)); }, null][plan]?.();
    if (heart) add({ name: 'heart', sd: heart, wash: mix(css('vermilion', 2), css('plasma', 1), .5), pack: [['knob', 6.5, 'vermilion', 2], ['pair', 5, 'salmon', 3], ['seed', 3.8, 'plasma', 4]], skin: { fam: 'alarm', hw: 3.5 } });
    add({ name: 'core', sd: (x, y) => outer(x, y) + (round ? 18 : plan === 2 ? 16 : 34), wash: heart ? css('alarm', 1) : mix(css('vermilion', 2), css('plasma', 1), .45), pack: heart ? [['lump', 10, 'vermilion', 3], ['trio', 8, 'alarm', 3], ['cleft', 9, 'salmon', 1.4], ['pair', 5.5, 'vermilion', 4], ['seed', 4, 'alarm', 5]] : [['knob', 6.5, 'vermilion', 2], ['pair', 5, 'salmon', 3], ['seed', 3.8, 'plasma', 4]] });
    add(round ? { name: 'shell', sd: spec, wash: css('salmon', 1), pack: [], skin: { fam: 'salmon', hw: 6, ports: 1 }, keys: 1 } : { name: 'shell', sd: spec, wash: css('vermilion', 0), pack: [], shell: { cx: c0[0], cy: c0[1], crack, slim: plan === 2 }, keys: 1 });
    later.push(() => {
      const L = [], coil = ([cx, cy], z) => { const pts = []; for (let t = 0; t < 1; t += .004) { const a = t * TAU * z / 16.3 + spin, d = z * Math.sqrt(1 - t) + 5 * Math.sin(a * 5); pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]); } L.push({ pts, wd: 6.5, fam: accent, twist: 1, beads: 'vermilion' }); };
      if (heart) L.push(...tangle(heart, plan === 3 ? 3 : 2, 90, 5.5, accent, 8)); else if (plan === 2) { const pts = []; for (let u = -440; u < 440; u += 3) pts.push(off(along(u, 19 * Math.sin(u * .21)))); L.push({ pts, wd: 6.5, fam: accent, twist: 1, beads: 'vermilion' }); } else if (plan === 5) { coil(two[0], 50); coil(two[1], 50); } else coil(c0, 88);
      if (crack !== null) { const out = []; let a = crack, x = c0[0] + Math.cos(a) * 96, y = c0[1] + Math.sin(a) * 96; for (let i = 0; i < 60; i++) { out.push([x, y]); a += r.range(-.4, .4) + (i < 14 ? 0 : .05); x += Math.cos(a) * 9; y += Math.sin(a) * 9; } L.unshift({ pts: out, wd: 6.5, fam: accent, twist: 1 }); }
      return L;
    });
    keyScale = 190; keyLight = 2;
  }

  // ---- what stopped it ----
  const side = ang + Math.PI / 2 * (r.chance(.5) ? 1 : -1), sx = Math.cos(side), sy = Math.sin(side);
  const kin = { cell: [['ribosome', 14, 'mito', 2], ['ring', 11, 'rose', .8], ['lump', 10, 'rose', 3], ['barrel', 12, 'salmon', .7], ['trio', 8, 'rose', 3], ['cleft', 8, 'ochre', 1.5], ['pair', 5.6, 'rose', 4], ['seed', 4, 'salmon', 5]] };
  const whitePack = (a, b, gran) => [['ribosome', 14, a, 2.4], ['lump', 10.5, a, 3], ['barrel', 12, b, .7], ['ring', 11, b, .8], ['trio', 8, a, 3], ['cleft', 8, b, 1.6], ['knob', 7.5, gran, 1.2], ['pair', 5.6, a, 4], ['seed', 4, b, 5]];
  const wrap = (away, thick, spread) => { const wb = wobble(6, .024); return (x, y) => { const s = spec(x, y), plane = away - (x * sx + y * sy) + wb(x, y), d = Math.hypot(x, y) || 1, toward = (x * sx + y * sy) / d, band = Math.max(s - thick + wb(y, x) * .8, (spread - toward) * 130); return Math.max(smin(plane, band, 60), 25 - s); }; };
  if (cause === 'engulfed' || cause === 'swarmed' || g.deed === 'stowaway') {
    const big = cause !== 'swarmed';
    const m = wrap(big ? 128 : 150, big ? 92 : 66, big ? -.35 : .1);
    if (big) { const lx = sx * 236 + r.range(-40, 40), ly = sy * 236 + r.range(-40, 40); add({ sd: (x, y) => Math.max(Math.hypot(x - lx, y - ly) - 58 + wob(x, y), m(x, y) + 24), wash: css('honey', 1), pack: [['cleft', 9, 'honey', 2], ['trio', 8, 'mustard', 2], ['pair', 5.5, 'honey', 4], ['seed', 4, 'mustard', 3]], skin: { fam: 'macro', hw: 4.5 } }); }
    add({ sd: m, wash: css(big ? 'macro' : 'neutro', 1), pack: whitePack(big ? 'macro' : 'neutro', big ? 'core' : 'macro', big ? 'teal' : 'honey'), skin: { fam: big ? 'macro' : 'neutro', hw: 5.5, ports: 1 } });
    if (!big) later.push(() => Array.from({ length: 5 }, () => { const pts = []; let x = sx * 190 + r.range(-150, 150), y = sy * 190 + r.range(-150, 150), a = Math.atan2(-y, -x) + r.range(-.3, .3); for (let i = 0; i < 44; i++) { pts.push([x, y]); a += r.range(-.3, .3); x += Math.cos(a) * 11; y += Math.sin(a) * 11; } return { pts, wd: 4, fam: 'neutro', twist: 1, top: 1 }; }));
  }
  if (cause === 'sacrifice') add({ sd: wrap(96, 74, -.1), wash: css('umber', 1), pack: [['lump', 10, 'umber', 3], ['hook', 9, 'umber', 2], ['cleft', 8, 'rose', 1], ['pair', 5.5, 'umber', 4], ['seed', 4, 'ochre', 4]], skin: { fam: 'umber', hw: 5.5 } });
  if (cause === 'swept') later.push(() => Array.from({ length: 6 }, (_, k) => { const pts = [], b = ang + .5; let x = -Math.cos(b) * 420 - Math.sin(b) * (k - 2.5) * 105, y = -Math.sin(b) * 420 + Math.cos(b) * (k - 2.5) * 105; for (let i = 0; i < 90; i++) { const d = spec(x, y), push = d < 60 ? (60 - d) * .1 : 0, l = Math.hypot(x, y) || 1; pts.push([x, y]); x += Math.cos(b) * 10 + x / l * push; y += Math.sin(b) * 10 + y / l * push + Math.sin(i * .2 + k) * 1.5; } return { pts, wd: 4.5, fam: 'honey' }; }));
  if (cause === 'crowded') for (let k = 0, n = 0; k < 40 && n < 6; k++) {
    const a = r.range(0, TAU), f = r.int(2), hl = f ? 0 : r.range(40, 70), R = f ? r.range(44, 58) : r.range(38, 50), b = a + Math.PI / 2 + r.range(-.5, .5);
    let d = 60; while (d < 420 && Math.min(...Array.from({ length: 9 }, (_, i) => spec(Math.cos(a) * d + Math.cos(b) * hl * (i / 4 - 1), Math.sin(a) * d + Math.sin(b) * hl * (i / 4 - 1)))) < R + 24) d += 6;
    const x0 = Math.cos(a) * d, y0 = Math.sin(a) * d;
    if (Math.abs(x0) > pw / 2 + 30 || Math.abs(y0) > ph / 2 + 30 || regions.some((q) => q.friend && [-1, 0, 1].some((i) => q.sd(x0 + Math.cos(b) * hl * i, y0 + Math.sin(b) * hl * i) < R + 10))) continue;
    const F2 = f ? 'mustard' : 'sage', wf = wobble(2, .05);
    n++; add({ friend: 1, sd: (x, y) => capsuleSd(x, y, x0, y0, b, hl, R) + wf(x, y), wash: css(F2, 1), pack: [['ribosome', 12, F2, 3], ['lump', 9, F2, 3], ['trio', 7.5, 'celery', 2], ['nucleosome', 8, 'chromatin', .5], ['pair', 5.4, F2, 4], ['seed', 4, 'celery', 5]], skin: { fam: F2, hw: 5 } });
  }
  if (cause === 'killer' || (g.kind === 2 && cause !== 'spent' && cause !== 'engulfed' && cause !== 'swarmed')) {
    const wb = wobble(5, .02), y0 = cause === 'killer' ? -112 : 150, tilt = r.range(-.12, .12);
    if (cause === 'killer') {
      add({ sd: (x, y) => y - (y0 - 40) + x * tilt + wb(x, y), wash: css('killer', 1), pack: whitePack('killer', 'core', 'vermilion'), skin: { fam: 'killer', hw: 5.5, ports: 1 } });
      later.push(() => Array.from({ length: 7 }, (_, i) => ({ pore: [(i - 3) * 62 + r.range(-10, 10), y0 - ((i - 3) * 62) * tilt - 18] })));
    }
    add({ sd: (x, y) => Math.max(y0 - y - x * tilt + wb(x, y) * .7, cause === 'killer' ? 22 - spec(x, y) : -99), wash: css('rose', 1), pack: kin.cell, skin: { fam: 'rose', hw: 5.5, ports: 1 } });
  }
  if (g.kind === 2) for (let k = 0, n = 0; k < 60 && n < (cause === 'killer' ? 4 : 3); k++) {
    const x0 = r.range(-pw / 2, pw / 2), y0 = r.range(-ph / 2, ph / 2), R = 37;
    if (spec(x0, y0) < R + 34 || regions.some((q) => q.mini && Math.hypot(q.mini[0] - x0, q.mini[1] - y0) < 2 * R + 26) || regions.some((q) => q.skin && Math.abs(q.sd(x0, y0)) < R + 22) || (cause !== 'killer' && regions.some((q) => q.skin && q.sd(x0, y0) < 0))) continue;
    n++; regions.unshift({ mini: [x0, y0], sd: (x, y) => Math.hypot(x - x0, y - y0) - R, wash: css('vermilion', 0), pack: [], shell: { cx: x0, cy: y0, R, mini: 1 }, keys: 1 });
  }

  const PL = { plasma: [['fibrinogen', 24, 'plasma', .5], ['why', 19, 'teal', .22], ['star', 12, 'plasma', .5], ['cleft', 11, 'plasma', 2], ['pair', 9.5, 'plasma', 4], ['trefoil', 8, 'honey', .7], ['trio', 7, 'ochre', 1.4], ['pair', 5.5, 'plasma', 4], ['seed', 4, 'matrix', 5]], mucus: [['sugar', 17, 'mucus', 3], ['sugar', 12, 'celery', 1.5], ['hook', 10, 'mucus', 1.5], ['knob', 8, 'mucus', 2], ['trio', 7, 'honey', .8], ['pair', 5.5, 'mucus', 4], ['seed', 4, 'mucus', 5]], matrix: [['rope', 24, 'matrix', 2.4], ['rope', 18, 'ochre', .8], ['star', 13, 'matrix', 1], ['ring', 11, 'matrix', 1], ['lump', 9, 'matrix', 3], ['trio', 7.5, 'ochre', 1.6], ['pair', 5.5, 'matrix', 4], ['seed', 4, 'honey', 4]] }[place];
  if (hot) { PL.push(['trefoil', 8, 'alarm', 3], ['pair', 5.5, 'alarm', 3], ['hook', 10, 'salmon', 2]); }
  if (cause === 'antibody') PL.unshift(['why', 21, 'teal', 1.1]);
  add({ sd: () => -99, wash: hot ? mix(css('salmon', 2), css('alarm', 2), .5) : css({ plasma: 'plasma', mucus: 'mucus', matrix: 'matrix' }[place], 2), pack: PL, back: 1 });

  // ---- washes, back to front, each with a ghost layer behind ----
  const where = (x, y) => { for (const q of regions) if (q.sd(x, y) < 0) return q; };
  const lines = new Map();
  for (const q of regions.slice().reverse()) {
    if (q.back) { c.fillStyle = q.wash; c.fillRect(-pw, -ph, pw * 2, ph * 2); continue; }
    const L = trace(q.sd, pw + 40, ph + 40); lines.set(q, L);
    c.fillStyle = q.wash; c.beginPath(); for (const l of L) { l.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.closePath(); } c.fill('evenodd');
  }
  const ghostN = 330 * detail;
  for (let k = 0; k < ghostN; k++) { const x = r.range(-pw / 2 - 9, pw / 2 + 9), y = r.range(-ph / 2 - 9, ph / 2 + 9), q = where(x, y); if (!q.pack.length || q.sd(x, y) > -9) continue; const s = r.pick(q.pack); mol(s[0], x, y, Math.min(15, s[1] * 1.15), r.range(0, TAU), s[2], r.next(), .62, q.wash); }

  // ---- long things ----
  const strands = later.flatMap((f) => f()), top = [];
  for (const s of strands) {
    if (s.drop) { const [x, y, z] = s.drop; c.fillStyle = css(s.fam, 3); c.beginPath(); c.arc(x, y, z + 1.6, 0, TAU); c.fill(); c.fillStyle = css(s.fam, 2); c.beginPath(); c.arc(x, y, z, 0, TAU); c.fill(); for (let k = 0; k < 34; k++) { const a = k * 2.4, d = z * .92 * Math.sqrt(k / 34); mol('seed', x + Math.cos(a) * d, y + Math.sin(a) * d, 3.6, a, s.fam, r.next()); } take(x, y, z + 3); for (let k = 0; k < 14; k++) take(x + Math.cos(k * .45) * z * .8, y + Math.sin(k * .45) * z * .8, 6); continue; }
    if (s.pore || s.top) { top.push(s); continue; }
    if (s.motor) { const k = s.pts.findIndex((p, i) => i > 4 && !where(...p).back); if (k > 0) s.pts.length = k; }
    reserve(s.pts, s.wd * .62); if (s.twist) twist(s.pts, s.wd, s.fam); else cord(s.pts, s.wd, s.fam);
    if (s.beads) for (const q of walk(s.pts, 23)) mol('knob', q[0] + q[2] * 5, q[1] + q[3] * 5, 6.4, r.range(0, 6), s.beads, r.next());
    if (s.motor) { const [x, y, a] = s.motor; top.push({ motor: [x, y, a] }); }
  }
  if (cause === 'phage' && g.kind < 2) { const inner = regions.find((q) => q.name === 'cytoplasm'); for (let k = 0, n = 0; k < 400 && n < 34; k++) { const x = r.range(-pw / 2, pw / 2), y = r.range(-ph / 2, ph / 2); if (inner.sd(x, y) > -20 || !free(x, y, 15)) continue; n++; take(x, y, 15); hexHead(x, y, 13, r.range(0, 1)); } }

  // ---- skins ----
  for (const q of regions.slice().reverse()) for (const L of lines.get(q) ?? []) {
    if (q.hairs) { c.lineWidth = 1.5; for (const p of walk(L, 4.6)) { const D = q.hairs + r.range(-3, 3); if (q.sd(p[0] - p[2] * D * .5, p[1] - p[3] * D * .5) > 0) continue; c.strokeStyle = r.chance(.5) ? css('wax', 0) : r.chance(.5) ? css('wax', 3) : css('mucus', 2); c.beginPath(); for (let e = 7; e < D; e += 6) { const o = Math.sin(e * .42 + p[4] * .05) * 1.7; c[e === 7 ? 'moveTo' : 'lineTo'](p[0] - p[2] * e - p[3] * o, p[1] - p[3] * e + p[2] * o); } c.stroke(); } }
    if (q.edge) { c.strokeStyle = css(q.edge, 3); c.lineWidth = 1.6; c.beginPath(); L.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.stroke(); }
    if (q.skin) {
      const { fam: f, hw } = q.skin, broken = hot && q.name === 'periplasm';
      const pts = walk(L, 6.3).filter((p) => !broken || Math.sin(p[4] * .021 + g.id) < .62);
      c.lineCap = 'butt'; c.strokeStyle = css(f, 3); c.lineWidth = hw * 2 + 6.5; const band = () => { c.beginPath(); let last = -99; for (const p of pts) { c[p[4] - last > 9 ? 'moveTo' : 'lineTo'](p[0], p[1]); last = p[4]; } c.stroke(); };
      band(); c.strokeStyle = mix(css(f, 2), PAPER, .35); c.lineWidth = hw * 2 + 3; band(); c.lineCap = 'round';
      c.lineWidth = 1; c.strokeStyle = mix(css(f, 0), css(f, 2), .4); c.beginPath(); for (const p of walk(L, 3.1)) if (!broken || Math.sin(p[4] * .021 + g.id) < .62) { c.moveTo(p[0] + p[2] * hw * .7, p[1] + p[3] * hw * .7); c.lineTo(p[0] - p[2] * hw * .7, p[1] - p[3] * hw * .7); } c.stroke();
      for (const e of [-1, 1]) for (const p of pts) { const x = p[0] + p[2] * hw * e, y = p[1] + p[3] * hw * e; c.fillStyle = css(f, 3); c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill(); c.fillStyle = css(f, r.chance(.6) ? 1 : 2); c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); }
      if (q.skin.ports) for (const p of walk(L, 58)) if (r.chance(.75)) { const o = r.range(-9, 9), x = p[0] - p[3] * o, y = p[1] + p[2] * o; mol(r.chance(.6) ? 'channel' : 'lump', x, y, 14, Math.atan2(p[3], p[2]) + Math.PI / 2, f, r.next()); take(x, y, 13); }
      for (const p of pts) take(p[0], p[1], hw + 3.5);
    }
    if (q.shell) {
      const { cx, cy, crack, mini, slim } = q.shell, gap = mini ? 13 : slim ? 17 : 25, rows = mini || slim ? 1 : 2;
      for (let row = rows - 1; row >= 0; row--) for (const p of walk(L, gap)) {
        const a = Math.atan2(p[1] - cy, p[0] - cx); if (crack != null && Math.abs(Math.atan2(Math.sin(a - crack), Math.cos(a - crack))) < .42) continue;
        const D = mini ? 5 : slim ? 6 : 9 + row * 17, x = p[0] - p[2] * D + p[3] * row * gap / 2, y = p[1] - p[3] * D - p[2] * row * gap / 2;
        mol(row ? 'pair' : 'trio', x, y, mini ? 7.5 : slim ? 10 : row ? 9 : 14, Math.atan2(p[3], p[2]) + Math.PI / 2, row ? 'alarm' : 'vermilion', r.next()); take(x, y, mini ? 7 : slim ? 8 : 11);
      }
      if (mini) { c.fillStyle = mix(css('vermilion', 2), css('plasma', 1), .4); c.beginPath(); c.arc(cx, cy, 25, 0, TAU); c.fill(); const pts = []; for (let t = 0; t < 1; t += .015) { const a = t * 17, d = 20 * Math.sqrt(1 - t); pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]); } twist(pts, 4, 'honey'); }
      if (crack != null) for (let k = 0; k < 9; k++) { const a = crack + r.range(-.5, .5), d = r.range(150, 235), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; mol('trio', x, y, 13, r.range(0, 6), 'vermilion', r.next()); take(x, y, 12); }
    }
  }

  // ---- surface keys, and what has hold of them ----
  function key1(p, scale, tone) {
    const L = F.len * scale, R = F.r * scale, fk = F.fork * scale, tip = [p[0] + p[2] * L, p[1] + p[3] * L];
    for (const pass of [0, 1]) {
      const e = pass ? 0 : 1.5; c.strokeStyle = c.fillStyle = pass ? css(fam, tone) : css(fam, 3);
      c.lineWidth = 4.4 + 2 * e; c.beginPath();
      if (fk > 2) { c.moveTo(p[0], p[1]); const mx = p[0] + p[2] * L * .5, my = p[1] + p[3] * L * .5; c.lineTo(mx, my); for (const s of [-1, 1]) { c.moveTo(mx, my); c.lineTo(tip[0] - p[3] * fk * s, tip[1] + p[2] * fk * s); } } else { c.moveTo(p[0], p[1]); c.lineTo(...tip); }
      c.stroke();
      if (F.flat) { c.lineWidth = 6 + 2 * e; c.beginPath(); c.moveTo(tip[0] - p[3] * R * 1.5, tip[1] + p[2] * R * 1.5); c.lineTo(tip[0] + p[3] * R * 1.5, tip[1] - p[2] * R * 1.5); c.stroke(); }
      else for (const s of fk > 2 ? [-1, 1] : [0]) { c.beginPath(); c.arc(tip[0] - p[3] * fk * s, tip[1] + p[2] * fk * s, R + e, 0, TAU); c.fill(); }
    }
    for (const s of fk > 2 ? [-1, 1] : F.flat ? [-1, 0, 1] : [0]) take(tip[0] - p[3] * (fk || R) * s, tip[1] + p[2] * (fk || R) * s, R + 6);
    for (let e = 0; e < L; e += 7) take(p[0] + p[2] * e, p[1] + p[3] * e, 6);
    return L + R;
  }
  for (const q of regions) if (q.keys) for (const L of lines.get(q) ?? []) {
    const mini = q.mini, sc = mini ? 74 : keyScale, even = L.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0), want = F.gap * sc * (mini ? 1.2 : 1.15) + 4, gap = even / Math.round(even / want) + .001, pts = walk(L, gap), held = [];
    pts.forEach((p, i) => {
      if (Math.abs(p[0]) > pw / 2 + 30 || Math.abs(p[1]) > ph / 2 + 30) return;
      const cr = q.shell?.crack; if (cr != null && Math.abs(Math.atan2(Math.sin(Math.atan2(p[1] - q.shell.cy, p[0] - q.shell.cx) - cr), Math.cos(Math.atan2(p[1] - q.shell.cy, p[0] - q.shell.cx) - cr))) < .42) return;
      const reach = key1(p, sc, keyLight); held.push([p[0] + p[2] * reach, p[1] + p[3] * reach, p[2], p[3]]);
      if (cause === 'phage' && g.kind < 2 && i % 4 === 1) { const D = reach + 34; phage(p[0] + p[2] * D, p[1] + p[3] * D, Math.atan2(p[3], p[2]), 17); }
    });
    // an antibody holds two neighbouring keys, one in each hand
    if (!mini && (cause === 'antibody' || g.show)) for (let i = 0; i + 1 < held.length; i += cause === 'antibody' ? 2 : 6) {
      const [ax, ay, nx, ny] = held[i], [bx, by, mx, my] = held[i + 1], D = Math.hypot(bx - ax, by - ay), z = Math.max(21, Math.min(38, D / 1.24)); if (D > 70 || r.chance(.1)) continue;
      const ux = nx + mx, uy = ny + my, l = Math.hypot(ux, uy) || 1, x0 = (ax + bx) / 2 + ux / l * z * .6, y0 = (ay + by) / 2 + uy / l * z * .6;
      if (!free(x0 + ux / l * 14, y0 + uy / l * 14, 9)) continue;
      blob(LOBES[SPRITE.why.at], x0, y0, z, Math.atan2(-ux, uy), 'teal', r.range(.1, .7));
      for (const [u, v, q] of [[0, 0, .34], [0, .6, .28], [-.4, -.4, .3], [.4, -.4, .3]]) take(x0 + (ux * v + uy * u) / l * z, y0 + (uy * v - ux * u) / l * z, q * z);
    }
  }
  function hexHead(x, y, z, a) { c.fillStyle = css('killer', 3); hexPath(x, y, z + 1.5, a); c.fill(); c.fillStyle = css('killer', 1); hexPath(x, y, z, a); c.fill(); c.strokeStyle = css('killer', 3); c.lineWidth = 1; for (let k = 0; k < 3; k++) { const b = a + k * TAU / 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * z, y + Math.sin(b) * z); c.stroke(); } c.fillStyle = css('killer', 2); hexPath(x, y, z * .45, a); c.fill(); c.stroke(); }
  function hexPath(x, y, z, a) { c.beginPath(); for (let k = 0; k < 6; k++) { const b = a + k * TAU / 6; c[k ? 'lineTo' : 'moveTo'](x + Math.cos(b) * z, y + Math.sin(b) * z); } c.closePath(); }
  function phage(x, y, a, z) {
    const dx = Math.cos(a), dy = Math.sin(a), foot = [x - dx * z * 1.9, y - dy * z * 1.9];
    for (const s of [-1, 1]) for (const j of [.6, 1.25]) for (const e of [1, 0]) { c.strokeStyle = css('killer', e ? 3 : 1); c.lineWidth = e ? 4 : 1.8; c.beginPath(); c.moveTo(...foot); c.lineTo(foot[0] - dy * s * z * j + dx * z * .75, foot[1] + dx * s * z * j + dy * z * .75); c.lineTo(foot[0] - dy * s * z * (j + .55) - dx * z * .2, foot[1] + dx * s * z * (j + .55) - dy * z * .2); c.stroke(); }
    for (let k = 7; k >= 0; k--) { const t = k / 7, u = x - dx * z * (.75 + 1.15 * t), v = y - dy * z * (.75 + 1.15 * t); for (const e of [1, 0]) { c.strokeStyle = css('killer', e ? 3 : k % 2 ? 1 : 2); c.lineWidth = e ? 5.6 : 3.6; c.beginPath(); c.moveTo(u - dy * z * .3, v + dx * z * .3); c.lineTo(u + dy * z * .3, v - dx * z * .3); c.stroke(); } }
    hexHead(x, y, z, a); take(x, y, z + 2); for (const [u, v] of [[0, 1], [0, .5], [1, .85], [-1, .85], [1.6, 1], [-1.6, 1]]) take(x + (foot[0] - x) * v - dy * z * u, y + (foot[1] - y) * v + dx * z * u, 9);
  }
  for (const s of top) if (s.motor) { const [x, y, a] = s.motor; for (const [d, z] of [[-27, 9], [-19, 12], [0, 9], [8, 6]]) for (const e of [1, 0]) { c.strokeStyle = css('plum', e ? 3 : 2); c.lineWidth = e ? 6.4 : 4; c.beginPath(); const u = x + Math.cos(a) * d, v = y + Math.sin(a) * d; c.moveTo(u - Math.sin(a) * z, v + Math.cos(a) * z); c.lineTo(u + Math.sin(a) * z, v - Math.cos(a) * z); c.stroke(); take(u, v, 12); } }

  // ---- everything else, large to small ----
  const sizes = [[17, 99, 26], [12.5, 17, 9], [9.4, 12.5, 7], [7.2, 9.4, 7], [5.3, 7.2, 8], [3, 5.3, 9]];
  for (const [lo, hi, tries] of sizes) {
    const n = pw * ph / (((lo + Math.min(hi, 24)) / 2) ** 2 * 3.1) * tries * .6 * Math.min(1, detail + .15);
    for (let k = 0; k < n; k++) {
      const x = r.range(-pw / 2 - 12, pw / 2 + 12), y = r.range(-ph / 2 - 12, ph / 2 + 12), q = where(x, y), list = q.pack.filter((s) => s[1] >= lo && s[1] < hi);
      if (!list.length) continue;
      let w0 = r.next() * q.pack.reduce((s, p) => s + p[3], 0) * (lo > 12 ? .5 : lo > 9 ? .32 : .2), s = null; for (const p of list) if ((w0 -= p[3]) <= 0) { s = p; break; }
      if (!s || (thin < 1 && r.chance(.45))) continue;
      const long = s[0] === 'rope' || s[0] === 'fibrinogen', z = s[1] * r.range(.92, 1.1), body = long ? z * .4 : z * .86;
      if (q.sd(x, y) > -body * .8 || !free(x, y, body)) continue;
      const a = long ? .4 * Math.sin(x * .01 + g.id) + r.range(-.3, .3) : r.range(0, TAU);
      if (long) { const dx = Math.cos(a) * z * .7, dy = Math.sin(a) * z * .7; if (!free(x + dx, y + dy, 5) || !free(x - dx, y - dy, 5) || q.sd(x + dx, y + dy) > -5 || q.sd(x - dx, y - dy) > -5) continue; take(x + dx, y + dy, 6); take(x - dx, y - dy, 6); }
      take(x, y, body); mol(s[0], x, y, z, a, s[2], r.next());
    }
  }
  for (const s of top) {
    if (s.pore) { const [x, y] = s.pore; for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; mol('seed', x + Math.cos(a) * 11, y + Math.sin(a) * 6.5, 5.4, a, 'killer', .9); } c.fillStyle = css('killer', 3); c.beginPath(); c.ellipse(x, y, 6.5, 3, 0, 0, TAU); c.fill(); }
    if (s.top) { twist(s.pts, s.wd, s.fam); for (const q of walk(s.pts, 46)) mol('nucleosome', q[0], q[1], 9, r.range(0, 6), 'macro', r.next()); }
  }
  c.restore();
  // pigment settles unevenly
  c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = c.createPattern(paperGrain(), 'repeat'); c.globalAlpha = .75; c.fillRect(0, 0, w, h);
  c.globalAlpha = .05; for (let k = 0; k < 14; k++) { c.fillStyle = r.pick(['#8a5a3a', '#6d6a4a', '#7a4a55']); c.beginPath(); const x = r.range(0, w), y = r.range(0, h), z = r.range(.1, .3) * w; for (let a = 0; a < TAU; a += .3) c.lineTo(x + Math.cos(a) * z * (1 + .2 * Math.sin(a * 3 + k)), y + Math.sin(a) * z * (1 + .2 * Math.cos(a * 2 + k))); c.fill(); }
  c.restore();
}

// Ragged brushed border, as a clip.
export function deckle(c, x, y, w, h, seed, amp = 2.6) {
  const r = makeRng(seed + 1), f = [r.range(0, 9), r.range(0, 9), r.range(0, 9)], n = (s) => amp * (.6 * Math.sin(s * .031 + f[0]) + .5 * Math.sin(s * .097 + f[1]) + .45 * Math.sin(s * .31 + f[2]) + r.range(-.35, .35));
  c.beginPath(); let s = 0; const go = (ax, ay, bx, by, nx, ny) => { const L = Math.hypot(bx - ax, by - ay); for (let t = 0; t < L; t += 3, s += 3) { const o = n(s); c.lineTo(ax + (bx - ax) * t / L + nx * o, ay + (by - ay) * t / L + ny * o); } };
  go(x, y, x + w, y, 0, -1); go(x + w, y, x + w, y + h, 1, 0); go(x + w, y + h, x, y + h, 0, 1); go(x, y + h, x, y, -1, 0); c.closePath();
}

export function paintKey(c, x, y, z, g, fam = ['plum', 'aubergine', 'vermilion'][g.kind]) { // key above, fitting antibody below
  const F = keyForm(g.x, g.y), k = z * 2.1, L = F.len * k + z * .1, R = F.r * k * 1.25, fk = F.fork * k * 1.2;
  c.save(); c.translate(x, y); c.lineCap = c.lineJoin = 'round';
  const head = (e, col) => { c.fillStyle = c.strokeStyle = col; c.lineWidth = z * .11 + 2 * e; c.beginPath(); if (fk > 1.5) { c.moveTo(0, 0); c.lineTo(0, L * .5); for (const s of [-1, 1]) { c.moveTo(0, L * .5); c.lineTo(fk * s, L); } } else { c.moveTo(0, 0); c.lineTo(0, L); } c.stroke(); if (F.flat) { c.lineWidth = z * .13 + 2 * e; c.beginPath(); c.moveTo(-R * 1.5, L); c.lineTo(R * 1.5, L); c.stroke(); } else for (const s of fk > 1.5 ? [-1, 1] : [0]) { c.beginPath(); c.arc(fk * s, L, R + e, 0, TAU); c.fill(); } };
  // the pocket is cut from the antibody's tip
  const T = L * .42, wide = z * .34, tall = z * .62;
  for (const [e, col] of [[1.3, css('teal', 3)], [0, css('teal', 1)]]) { c.fillStyle = col; c.beginPath(); c.roundRect(-wide - e, T - e, 2 * wide + 2 * e, tall + 2 * e, z * .12); c.fill(); }
  c.fillStyle = css('teal', 2); c.beginPath(); c.roundRect(-wide + 1, T + tall * .62, 2 * wide - 2, tall * .34, z * .1); c.fill();
  c.lineWidth = z * .16 + 2.6; c.strokeStyle = css('teal', 3); c.beginPath(); c.moveTo(0, T + tall); c.lineTo(z * .16, T + tall + z * .5); c.stroke(); c.lineWidth = z * .16; c.strokeStyle = css('teal', 1); c.stroke();
  head(3.6, css('teal', 3)); head(2.4, PAPER);
  head(1.2, css(fam, 3)); head(0, css(fam, 2));
  c.fillStyle = css(fam, 3); c.fillRect(-z * .55, -z * .2, z * 1.1, z * .21); c.fillStyle = css(fam, 1); c.fillRect(-z * .55 + 1.2, -z * .2 + 1.2, z * 1.1 - 2.4, z * .21 - 2.4);
  c.restore();
}
export { trace, TAU, INK };
