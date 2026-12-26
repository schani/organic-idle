// One piece on the loom. The knots are a pure function of a short event log, so a whole carpet saves as ~1 kB.
import { tile, great, borderTile, palette, strip, decode, zip, unzip, ZIPPED, BAND, F, O, P, S, A } from './motif.js';
import { silkTile, knitTile } from './abroad.js';

export const W = 256;       // knots across
export const LONGEST = 480; // rows the cloth beam can hold before it must be cut
export const AHEAD = 6;     // rows of the future a border already knows, so its outline can turn a corner
/** side, end: border width; flat, bare: flat-woven end and open warp; lead: rows until a new motif shows; ring: worked round, no edges. */
export const FORMS = {
  home: { field: W - 2 * BAND, side: BAND, end: BAND, flat: 4, bare: 6, lead: 2 },
  ikat: { field: W - 12, side: 6, end: 12, flat: 0, bare: 6, lead: AHEAD },
  round: { field: 240, side: 0, end: 14, flat: 0, bare: 3, lead: 2, ring: true },
};
const CAP = LONGEST + 2 * 30 + 8;
// cell value: dye 0..15, or one of these
export const PLAIN = 16, WARP = 32, SILK = 64;

const GUARDS = [0, 1, 2, 3, 4, 6];
const SPEEDS = [0, 1, 2, 3, 4, 6, 8, 12]; // rows per step

const mod = (a, n) => ((a % n) + n) % n;
const pack = (a) => { let s = ''; for (const v of a) s += String.fromCharCode(v + 40); return s; };
const unpack = (s) => Array.from(s, (c) => c.charCodeAt(0) - 40);
const three = (e) => [e & 7, (e >> 3) & 7, (e >> 6) & 7];

// The log as saved: rows since the last event and type in one character, then the arguments, folded into one where they are small.
const TYPES = 18, ARGS = [3, 4, 6, 4, 3, 2, 3, 0, 1, 7, 2, 6, 7, 5, 2, 2, 4, 4], FOLD = { 1: [64, 3, 8, 8], 3: [64, 2, 512], 4: [64, 8, 8], 5: [8, 16], 14: [8, 8], 15: [64, 64], 16: [64, 3, 8, 8] };
function squeeze(log) {
  const out = [];
  for (let i = 0, row = 0; i < log.length; i += 2 + log[i + 1]) {
    const type = log[i + 2], args = log.slice(i + 3, i + 2 + log[i + 1]), f = FOLD[type];
    out.push((log[i] - row) * TYPES + type); row = log[i];
    if (f) { out.push(f.reduceRight((v, n, k) => v * n + args[k], 0)); out.push(...args.slice(f.length)); } else out.push(...args);
  }
  return out;
}
function unfold(ev) {
  const log = [];
  for (let i = 0, row = 0; i < ev.length;) {
    const type = ev[i] % TYPES, f = FOLD[type], n = ARGS[type]; let args = [];
    row += (ev[i++] - type) / TYPES;
    if (f) { let v = ev[i++]; args = f.map((m) => { const a = v % m; v = (v - a) / m; return a; }); }
    while (args.length < n) args.push(ev[i++]);
    log.push(row, args.length + 1, type, ...args);
  }
  return log;
}

/** Outlines of a great medallion: half width at row t of T, at most A. */
export const LOBES = 4;
function lobe(t, T, A, form) {
  const q = form === 0 ? 3 : 2, s = 1 - Math.abs((2 * (Math.floor(t / q) * q + q / 2)) / T - 1);
  if (s <= 0) return 0;
  let w;
  if (form === 0) w = A * s;                                                             // stepped diamond
  else if (form === 1) w = A * (0.86 * s ** 0.62 + 0.14 * Math.abs(Math.sin(s * 9.42))); // lobed
  else if (form === 2) w = s < 0.24 ? A * 0.30 * (1 - Math.abs(s / 0.12 - 1)) + 3 : A * Math.min(1, 0.16 + (s - 0.24) * 1.9); // pendant above and below
  else w = A * Math.min(1, 0.34 + s * 1.5) * (s < 0.08 ? s / 0.08 : 1);                  // cartouche
  return Math.round(w / q) * q;
}

export class Cloth {
  constructor(border, world = 'home') {
    Object.assign(this, { border: border.slice(), world, form: FORMS[world] });
    this.field = this.form.field; this.side = this.form.side; this.ring = !!this.form.ring;
    this.margin = this.form.end + this.form.flat + this.form.bare;
    this.motifs = [];   // { g, par, gen, tile, pal, id }
    this.log = [];
    this.rows = 0;
    this.clock = 0;     // rows of field woven; stands still while the end borders are made
    this.endAt = 0;     // row where the closing border finishes; 0 while open
    this.seats = [];    // territories left to right: { m, ax, ay }
    this.fronts = [];   // the borders between them, as they will stand AHEAD rows from now
    this.past = [];     // borders that have ended but still show
    this.tone = new Uint8Array(8).fill(12);
    this.pair = [0, 2]; // the two yarns in hand, for work in the round
    this.holes = [];
    this.silk = 0;      // bitmask of motifs worked in silk
    this.cells = new Uint8Array(W * CAP);
    this.tones = new Uint8Array(8 * CAP);
    this.owner = new Uint8Array(W * CAP); // motif under each knot; 255 = guard or border
    if (world === 'home') this.band = borderTile(this.border);
    if (world === 'ikat') {
      this.dyed = Array.from({ length: 2 * AHEAD + 2 }, () => new Uint8Array(W)); this.whose = this.dyed.map(() => new Uint8Array(W));
      let z = border.reduce((a, b) => a * 9 + b, 7), slip = 0;
      const next = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; };
      this.slip = Int8Array.from({ length: W }, (_, x) => { if (x % 4 === 0) slip = next() * 5 - 2.5; return Math.max(-4, Math.min(4, Math.round(slip + next() * 2.6 - 1.3))); });
    }
  }
  get total() { return this.endAt ? this.endAt + this.form.flat + this.form.bare : Infinity; }

  // ----- events: [type, ...args]; every one is logged with its row -----
  do(...e) { this.log.push(this.rows, e.length, ...e); this.apply(e); }
  apply([type, a, b, c, d, e, f, g]) {
    const { seats, fronts, clock } = this, soon = clock + this.form.lead;
    switch (type) {
      case 0: seats.push({ m: a, ax: b, ay: c }); break;                                             // open the first seat
      case 1: this.steer(fronts[a], { dir: b - 1, every: SPEEDS[c], step: d }); break;               // steer a border
      case 16: this.steer(fronts[a], { dir: b - 1, every: SPEEDS[c], step: d }, clock + 2); break;   // and at once
      case 2: this.split(a, b, { m: c, ax: b, ay: soon + d }, three(e), f, [{ dir: -1, every: 1, step: 1 }, { dir: 1, every: 1, step: 1 }]); break; // motif c opens inside seat a at knot b
      case 12: { // motif b opens in the middle of seat a as a great medallion, f rows tall and g knots to each side
        const [T, form] = [f >> 2, f & 3], law = (dir) => ({ dir, c: e, T, A: g, form });
        this.split(a, e, { m: b, ax: e, ay: soon + (T >> 1) + c }, three(d), 1, [law(-1), law(1)]);
        break;
      }
      case 3: this.close(a, b, three(c), d); break;
      case 4: fronts[a].gw = b; fronts[a].style = c; break;
      case 5: this.tone[a] = b; break;
      case 6: this.hole(a, b, c); this.holes.push([a, b, c]); break;
      case 7: this.endAt = this.rows + this.form.end; break;
      case 8: this.silk ^= 1 << a; break;
      case 9: { // a further seat to the right, from knot d on
        const s = { m: a, ax: b, ay: c }, q = this.front(d, seats.at(-1), s, three(e), g, clock - AHEAD, f);
        seats.push(s); fronts.push(q);
        break;
      }
      case 17: fronts.push(this.front(a, seats.at(-1), seats[0], three(b), d, clock - AHEAD, c)); break; // the last seat meets the first
      case 10: { const i = this.holes.findIndex((q) => q[0] === a && q[1] === b); if (i >= 0) this.darn(...this.holes.splice(i, 1)[0]); break; }
      case 11: { // motif b opens on border a, between two rivals
        const old = fronts[a], x = this.at(old, soon), s = { m: b, ax: x, ay: soon + c };
        this.stop(old, soon);
        const l = this.front(x, old.left, s, three(d), f, soon, 1, { dir: -1, every: 1, step: 1 }), r = this.front(x, s, old.right, three(e), f, soon, 1, { dir: 1, every: 1, step: 1 });
        seats.splice(a + 1, 0, s); fronts.splice(a, 1, l, r);
        break;
      }
      case 13: { // motif b comes in from the selvedge, a = 0 left, 1 right
        const x = a ? this.field : 0, s = { m: b, ax: x + (a ? -1 : 1) * d, ay: soon + c }, law = { dir: a ? -1 : 1, every: 1, step: 1 };
        if (a) { fronts.push(this.front(x, seats.at(-1), s, three(e), 1, soon, 1, law)); seats.push(s); } else { fronts.unshift(this.front(x, s, seats[0], three(e), 1, soon, 1, law)); seats.unshift(s); }
        break;
      }
      case 14: this.pair = [a, b]; break;
      case 15: this.steer(fronts[a], { v: (b - 32) / 12 }); break;                                   // lean a border, knots a row
    }
  }
  /** A border: where it stands row by row, already worked out AHEAD rows on. */
  front(x, left, right, pal, style, t0, gw, law = { dir: 0, every: 0, step: 1 }) {
    const q = { x, f: x, v: law.dir * 0.8, left, right, pal, style, gw, t0, end: Infinity, xs: [x], ws: [gw], law: { ...law, at: t0 } };
    this.extend(q);
    return q;
  }
  at(q, t) { return q.xs[Math.max(0, Math.min(q.xs.length - 1, t - q.t0))]; }
  extend(q) {
    for (let t = q.t0 + q.xs.length; t <= this.clock + AHEAD; t++) {
      const l = q.law;
      if (l.T) q.x = l.c + l.dir * lobe(t - l.at, l.T, l.A, l.form);
      else if (l.v !== undefined) { q.v += (l.v - q.v) * 0.08; q.f += q.v; q.x = Math.round(q.f); }
      else if (l.every && (t - l.at) % (l.every * l.step) === 0) q.x += l.dir * l.step;
      q.xs.push(q.x); q.ws.push(q.gw);
    }
  }
  steer(q, law, from) {
    if (from) { q.xs.length = q.ws.length = Math.max(1, from - q.t0); q.x = q.xs.at(-1); }
    if (law.v !== undefined && q.law.v === undefined) { q.f = q.x; q.v = q.law.every ? q.law.dir / q.law.every : 0; }
    q.law = { ...law, at: q.t0 + q.xs.length - 1 };
    if (from) this.extend(q);
  }
  /** The border shows no further than row t. */
  stop(q, t) { q.end = Math.min(q.end, t); this.past.push(q); }
  split(a, x, s, pal, style, laws) {
    const { seats, fronts } = this, soon = this.clock + this.form.lead, host = seats[a], other = this.ring && !fronts.length ? host : { ...host };
    fronts.splice(a, 0, this.front(x, host, s, pal, style, soon, 1, laws[0]), this.front(x, s, other, pal, style, soon, 1, laws[1]));
    if (fronts[a + 2]) fronts[a + 2].left = other; else if (this.ring && fronts.length > 2) fronts[0].left = other;
    seats.splice(a + 1, 0, s, ...(other === host ? [] : [other]));
  }
  /** Work in the round has no first seat: bring seat a away from the join. */
  turn() {
    const q = this.fronts.shift(); this.seats.push(this.seats.shift());
    q.x += this.field; q.f += this.field; if (q.law.T) q.law.c += this.field;
    for (let i = 0; i < q.xs.length; i++) q.xs[i] += this.field;
    this.fronts.push(q);
  }
  close(a, heal, pal, style) {
    const t = this.clock + AHEAD;
    if (this.ring && this.seats.length === 2) { for (const q of this.fronts) this.stop(q, t); this.fronts = []; this.seats.splice(a, 1); return; }
    if (this.ring) while (a === 0 || a === this.seats.length - 1) { this.turn(); a = (a + this.seats.length - 1) % this.seats.length; }
    const { seats, fronts } = this;
    if (a === 0 || a === seats.length - 1) { this.stop(a ? fronts.pop() : fronts.shift(), t); seats.splice(a, 1); return; }
    const [l, r] = [fronts[a - 1], fronts[a]], L = seats[a - 1], R = seats[a + 1];
    this.stop(l, t); this.stop(r, t);
    if (heal) { seats.splice(a, 2); fronts.splice(a - 1, 2); const q = fronts[a - 1] ?? (this.ring ? fronts[0] : null); if (q) q.left = L; } // the same cloth on both sides grows together
    else { seats.splice(a, 1); fronts.splice(a - 1, 2, this.front((l.x + r.x) >> 1, L, R, pal, style, t, 1)); }
  }

  addMotif(g, par = -1, gen = 0, id = 0, big = 0) {
    const genes = typeof g === 'string' ? decode(g) : g;
    let t = (this.world === 'ikat' ? silkTile : this.world === 'round' ? knitTile : tile)(genes);
    if (big && (!this.ring || this.field % (2 * t.w) === 0)) t = great(t);
    this.motifs.push({ g: genes, par, gen, id, big, tile: t, pal: palette(genes) });
    return this.motifs.length - 1;
  }

  // ----- weaving -----
  weave() {
    const { form } = this, r = this.rows, end = this.endAt ? this.endAt - 1 - r : 1e9, start = r - form.bare - form.flat;
    const field = start >= form.end && end >= form.end;
    if (field) {
      this.clock++;
      for (const q of this.fronts) this.extend(q);
      if (this.past.length) this.past = this.past.filter((q) => q.end + AHEAD >= this.clock);
    }
    this.paint(r, start, end, field);
    this.tones.set(this.tone, r * 8);
    this.rows++;
    return field;
  }
  paint(r, start, end, field) {
    const { cells, owner, border, form } = this, o = r * W;
    owner.fill(255, o, o + W);
    if (start < 0 || end < 0) {
      const k = end < 0 ? -1 - end : -1 - start;
      cells.fill(k >= form.flat ? WARP : PLAIN | border[k === 1 || k === 2 ? 3 : 4], o, o + W);
      return;
    }
    if (this.world === 'home') this.edge(o, start, end);
    if (this.world === 'round') { for (let x = 0; x < W; x++) cells[o + x] = PLAIN | this.pair[x % 4 < 2 ? 1 : 0]; if (field) this.line(this.clock, cells.subarray(o, o + W), owner.subarray(o, o + W)); }
    if (this.world === 'ikat') this.bound(r, o, start, end, field);
    if (this.world === 'home' && field) this.line(this.clock, cells.subarray(o + this.side, o + this.side + this.field), owner.subarray(o + this.side, o + this.side + this.field));
  }
  edge(o, start, end) {
    const { cells, border, band } = this, dy = Math.min(start, end);
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x);
      if (dx >= BAND && dy >= BAND) { x = W - 1 - BAND; continue; }
      const side = dx <= dy, u = side ? start : x < W / 2 ? x : W - 1 - x;
      cells[o + x] = border[3 + band.get(side ? dx : dy, u)];
    }
  }
  /** Bound silk: every thread has slipped a little along the warp, and where two colours meet they run together. */
  bound(r, o, start, end, field) {
    const { cells, owner, slip, side, border, dyed } = this, n = dyed.length;
    if (field) {
      if (this.clock === 1) for (let t = 1 - AHEAD; t < 1 + AHEAD; t++) this.line(t, dyed[mod(t, n)].subarray(side), this.whose[mod(t, n)].subarray(side));
      const t = this.clock + AHEAD; this.line(t, dyed[mod(t, n)].subarray(side), this.whose[mod(t, n)].subarray(side));
    }
    const depth = Math.min(start, end), away = this.form.end - depth;
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x), j = slip[x];
      if (dx < side) { cells[o + x] = border[dx < 2 ? 4 : dx < 5 ? 3 : 5]; continue; }
      const rows = depth - (j + 4) * 0.8;
      if (away > 0 && (!this.clock || rows < this.form.end * 0.45)) { cells[o + x] = border[rows < 3 ? 4 : 3]; continue; }
      const a = dyed[mod(this.clock + j, n)][x], b = dyed[mod(this.clock + j + 2, n)][x];
      cells[o + x] = a === b ? a : RUN[a & 15][b & 15];
      if (field) owner[o + x] = a === b ? this.whose[mod(this.clock + j, n)][x] : 255;
    }
  }

  /** One row of the field at row y of the clock: grounds first, then the borders between them. */
  line(y, cells, owner) {
    const { seats, motifs, field: N, ring, pair } = this, two = this.world === 'round';
    const near = this.fronts.concat(this.past).filter((q) => q.t0 <= y + AHEAD && q.end > y - AHEAD), here = near.filter((q) => q.t0 <= y && q.end > y);
    here.sort(ring ? (a, b) => mod(this.at(a, y), N) - mod(this.at(b, y), N) : (a, b) => this.at(a, y) - this.at(b, y));
    const n = here.length;
    for (let i = 0; i <= n; i++) {
      const a = i ? this.at(here[i - 1], y) : 0, b = i < n ? this.at(here[i], y) : N, s = i ? here[i - 1].right : ring && n ? here[n - 1].right : n ? here[0].left : seats[0];
      const from = Math.max(0, i && ring ? mod(a, N) : a), to = Math.min(N, i < n && ring ? mod(b, N) : b), m = motifs[s.m], t = m.tile, sheen = !two && (this.silk >> s.m) & 1 ? SILK : 0, row = mod(y - s.ay, t.h) * t.w;
      for (let x = from; x < to; x++) { const v = t.px[row + mod(x - s.ax, t.w)]; cells[x] = two ? pair[v] : m.pal[v] | (v ? sheen : 0); owner[x] = s.m; }
    }
    if (!near.length) return;
    const best = this.best ??= new Float32Array(W), pick = this.pick ??= new Int32Array(W);
    best.fill(two ? 2.3 : 1.01); pick.fill(-1);
    near.forEach((q, i) => {
      const crisp = q.law.step > 1 || q.law.T, t1 = Math.min(y + AHEAD, q.end - 1, q.t0 + q.xs.length - 1);
      for (let t = Math.max(q.t0, y - AHEAD); t <= t1; t++) {
        const p = q.xs[t - q.t0], was = t > q.t0 ? q.xs[t - q.t0 - 1] : p, w = q.ws[t - q.t0], k = Math.abs(t - y), clear = two ? 2 : 1;
        if (k > w + clear) continue;
        const lo = Math.min(p, was + Math.sign(p - was)), hi = Math.max(p, was + Math.sign(p - was)); // a wide step leaves a ledge; the outline runs along it
        for (let x = lo - w - clear; x <= hi + w + clear; x++) {
          if (!ring && (x < 0 || x >= N)) continue;
          const dx = x < lo ? lo - x : x > hi ? x - hi : 0, d = (crisp ? Math.max(dx, k) : Math.hypot(dx, k)) - w, c = ring ? mod(x, N) : x;
          if (d < best[c] - 1e-6) { best[c] = d; pick[c] = i * 16384 + (t - q.t0) * 16 + (x < p ? 0 : 8); }
        }
      }
    });
    for (let x = 0; x < N; x++) {
      if (pick[x] < 0) continue;
      const q = near[pick[x] >> 14], i = (pick[x] >> 4) & 1023, w = q.ws[i], d = best[x], right = pick[x] & 8, u = i + q.t0;
      if (d > 0.5) { // a line of clear ground, so that cut motifs do not run into the outline
        if (this.world !== 'ikat' && owner[x] < 255 && gene8(motifs[owner[x]])) cells[x] = two ? pair[0] : motifs[owner[x]].pal[F];
        continue;
      }
      const depth = -d, v = Math.round(right ? 2 * w - 1 - depth : depth - 1); // depth 0 at the rim, w along the middle
      let role;
      if (this.world === 'ikat') role = O;
      else if (two) role = w > 1 && depth > w - 0.5 && u % 6 < 3 ? S : O;
      else if (w === 1) role = depth > 0.5 ? (u & 3) < 2 ? P : A : O;
      else if (depth < 0.5) role = O;
      else if (Math.abs(q.xs[Math.min(q.xs.length - 1, i + 2)] - q.xs[Math.max(0, i - 2)]) > 1) role = depth < 1.5 ? S : (u >> 1) % 3 ? P : O; // on the move: plain bands and beads
      else role = strip(GUARDS[q.style], u, Math.max(0, Math.min(2 * w - 2, v)), 2 * w - 1);
      cells[x] = two ? pair[role === O || role === P ? 1 : 0] : [q.pal[2], q.pal[0], q.pal[1], q.pal[2], w === 1 ? q.pal[1] : q.pal[0]][role];
      owner[x] = 255;
    }
  }
  hole(r, x, s) { this.disc(r, x, s, (i) => { this.cells[i] |= 128; }); }
  darn(r, x, s) { this.disc(r, x, s, (i) => { this.cells[i] &= 127; }); }
  disc(r, x, s, f) {
    for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) {
      const y = r + j, u = x + i;
      if (i * i + j * j <= s * s + ((x * 7 + j * 3 + i * 5) % 3) - 1 && y >= 0 && y < this.rows && u >= 0 && u < W) f(y * W + u);
    }
  }

  // ----- the log as a string -----
  save() {
    const ms = this.motifs.map((m) => `${zip(m.g)}${pack([m.par + 1, m.gen, m.id % 40000, m.big])}`).join('');
    return [this.world[0] + this.border.map((v) => v.toString(36)).join(''), ms, pack(squeeze(this.log)), pack([this.rows])].join('!');
  }
  static load(str) {
    const [b, ms, log, rows] = str.split('!'), GL = ZIPPED + 4;
    const c = new Cloth(decode(b.slice(1)), Object.keys(FORMS).find((k) => k[0] === b[0])), n = unpack(rows)[0], ev = unfold(unpack(log));
    for (let i = 0; i < ms.length; i += GL) { const [par, gen, id, big] = unpack(ms.slice(i + GL - 4, i + GL)); c.addMotif(unzip(ms.slice(i, i + GL - 4)), par - 1, gen, id, big); }
    let i = 0;
    while (c.rows < n || i < ev.length) {
      while (i < ev.length && ev[i] <= c.rows) { c.apply(ev.slice(i + 2, i + 2 + ev[i + 1])); i += 2 + ev[i + 1]; }
      if (c.rows < n) c.weave(); else break;
    }
    c.log = ev;
    return c;
  }
}
/** Dazzlers and stripes have no ground to clear. */
const gene8 = (m) => m.g[0] < 8;
/** What two dyes make where they run into each other. */
const RUN = (() => {
  const name = { '0,1': 11, '0,6': 11, '0,2': 12, '0,3': 13, '0,5': 15, '1,3': 8, '3,6': 8, '1,2': 9, '2,6': 9, '1,6': 6, '2,3': 10, '3,5': 10, '2,5': 5, '1,5': 14, '5,6': 14, '3,4': 8, '0,4': 11, '0,7': 12 };
  return Array.from({ length: 16 }, (_, a) => Array.from({ length: 16 }, (_, b) => name[[Math.min(a, b), Math.max(a, b)]] ?? (a > 7 ? a : b > 7 ? b : 14)));
})();
