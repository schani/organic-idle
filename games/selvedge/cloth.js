// One carpet on the loom. The knots are a pure function of a short event log, so a whole carpet saves as ~1 kB.
import { tile, great, borderTile, palette, strip, decode, zip, unzip, ZIPPED, BAND, O, P } from './motif.js';

export const W = 256;              // knots across
export const FIELD = W - 2 * BAND; // knots between the two side borders
export const LONGEST = 480;        // rows the cloth beam can hold before it must be cut
export const KILIM = 4, BARE = 6, END = BAND + KILIM + BARE;
const CAP = LONGEST + 2 * END + 8;
// cell value: dye 0..7, or one of these
export const PLAIN = 16, WARP = 32, SILK = 64;

const GUARDS = [0, 1, 2, 3, 4, 6];
const SPEEDS = [0, 1, 2, 3, 4, 6, 8, 12]; // rows per step

const mod = (a, n) => ((a % n) + n) % n;
const pack = (a) => { let s = ''; for (const v of a) s += String.fromCharCode(v + 40); return s; };
const unpack = (s) => Array.from(s, (c) => c.charCodeAt(0) - 40);

// The log as saved: rows since the last event and type in one character, then the arguments, folded into one where they are small.
const ARGS = [3, 4, 6, 4, 3, 2, 3, 0, 1, 7, 2, 6], FOLD = { 1: [64, 3, 8, 8], 4: [64, 8, 8], 5: [8, 16] };
function squeeze(log) {
  const out = [];
  for (let i = 0, row = 0; i < log.length; i += 2 + log[i + 1]) {
    const type = log[i + 2], args = log.slice(i + 3, i + 2 + log[i + 1]), f = FOLD[type];
    out.push((log[i] - row) * 12 + type); row = log[i];
    if (f) out.push(args.reduceRight((v, a, k) => v * f[k] + a, 0)); else out.push(...args);
  }
  return out;
}
function unfold(ev) {
  const log = [];
  for (let i = 0, row = 0; i < ev.length;) {
    const type = ev[i] % 12, f = FOLD[type]; let args;
    row += (ev[i++] - type) / 12;
    if (f) { let v = ev[i++]; args = f.map((n) => { const a = v % n; v = (v - a) / n; return a; }); } else { args = ev.slice(i, i + ARGS[type]); i += ARGS[type]; }
    log.push(row, args.length + 1, type, ...args);
  }
  return log;
}

export class Cloth {
  constructor(border) {
    this.border = border.slice();
    this.motifs = [];   // { g, par, gen, tile, pal, id }
    this.log = [];
    this.rows = 0;
    this.clock = 0;     // rows of field woven; stands still while the end borders are made
    this.endAt = 0;     // row where the closing border finishes; 0 while open
    this.seats = [];    // territories left to right: { m, ax, ay }
    this.fronts = [];   // between them: { x, dir, every, step, t0, gw, style, pal }
    this.tone = new Uint8Array(8).fill(12);
    this.holes = [];
    this.silk = 0;      // bitmask of motifs worked in silk
    this.cells = new Uint8Array(W * CAP);
    this.tones = new Uint8Array(8 * CAP);
    this.owner = new Uint8Array(W * CAP); // motif under each knot; 255 = guard or border
    this.band = borderTile(this.border);
  }

  // ----- events: [type, ...args]; every one is logged with its row -----
  do(...e) { this.log.push(this.rows, e.length, ...e); this.apply(e); }
  apply([type, a, b, c, d, e, f, g, h]) {
    switch (type) {
      case 0: this.seats.push({ m: a, ax: b, ay: c }); break;                                            // open the first seat
      case 1: { const q = this.fronts[a]; q.dir = b - 1; q.every = SPEEDS[c]; q.step = d; q.t0 = this.clock; break; }  // steer a front
      case 2: { // a motif m opens inside seat a at knot b; guards take two palettes
        const host = this.seats[a], other = { ...host };
        this.seats.splice(a, 1, host, { m: c, ax: b, ay: this.clock + d }, other);
        const pal = [e & 7, (e >> 3) & 7, (e >> 6) & 7];
        this.fronts.splice(a, 0, this.front(b, -1, pal, f), this.front(b, 1, pal, f));
        break;
      }
      case 3: { // seat a closes; b=1 when its neighbours are the same cloth and heal together
        const x = a === 0 ? 0 : a === this.seats.length - 1 ? FIELD : (this.fronts[a - 1].x + this.fronts[a].x) >> 1;
        this.seats.splice(a, 1);
        if (a === 0) this.fronts.shift();
        else if (a > this.fronts.length - 1) this.fronts.pop();
        else if (b) { this.fronts.splice(a - 1, 2); this.seats.splice(a, 1); }
        else { const n = this.front(x, 0, [c & 7, (c >> 3) & 7, (c >> 6) & 7], d); this.fronts.splice(a - 1, 2, n); }
        break;
      }
      case 4: this.fronts[a].gw = b; this.fronts[a].style = c; break;
      case 5: this.tone[a] = b; break;
      case 6: this.hole(a, b, c); this.holes.push([a, b, c]); break;
      case 7: this.endAt = this.rows + BAND; break;
      case 8: this.silk ^= 1 << a; break;
      case 9: this.seats.push({ m: a, ax: b, ay: c }); this.fronts.push({ ...this.front(d, 0, [e & 7, (e >> 3) & 7, (e >> 6) & 7], g), gw: f }); break; // a further seat to the right, knot d on
      case 11: { // motif b opens on front a, between two rivals
        const x = this.fronts[a].x, pl = [d & 7, (d >> 3) & 7, (d >> 6) & 7], pr = [e & 7, (e >> 3) & 7, (e >> 6) & 7];
        this.seats.splice(a + 1, 0, { m: b, ax: x, ay: this.clock + c });
        this.fronts.splice(a, 1, this.front(x, -1, pl, f), this.front(x, 1, pr, f));
        break;
      }
      case 10: { const i = this.holes.findIndex((q) => q[0] === a && q[1] === b); if (i >= 0) this.darn(...this.holes.splice(i, 1)[0]); break; }
    }
  }
  front(x, dir, pal, style) { return { x, dir, every: dir ? 1 : 0, step: 1, t0: this.clock, gw: 1, style, pal, from: x, leapt: -99 }; }

  addMotif(g, par = -1, gen = 0, id = 0, big = 0) {
    const genes = typeof g === 'string' ? decode(g) : g;
    this.motifs.push({ g: genes, par, gen, id, big, tile: big ? great(tile(genes)) : tile(genes), pal: palette(genes) });
    return this.motifs.length - 1;
  }

  // ----- weaving -----
  weave() {
    const r = this.rows, end = this.endAt ? this.endAt - 1 - r : 1e9, start = r - BARE - KILIM;
    const field = start >= BAND && end >= BAND;
    if (field) {
      this.clock++;
      for (const q of this.fronts) if (q.every && (this.clock - q.t0) % (q.every * q.step) === 0) {
        q.from = q.x; q.x += q.dir * q.step; q.leapt = this.clock;
      }
    }
    this.paint(r, start, end);
    this.tones.set(this.tone, r * 8);
    this.rows++;
    return field;
  }
  paint(r, start, end) {
    const { cells, owner, band, border } = this, o = r * W, last = -1 - end;
    if (start < 0 || end < 0) {
      const k = end < 0 ? last : -1 - start, v = k >= KILIM ? WARP : PLAIN | border[k === 1 || k === 2 ? 3 : 4];
      cells.fill(v, o, o + W); owner.fill(255, o, o + W);
      return;
    }
    const dy = Math.min(start, end);
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x);
      if (dx < BAND || dy < BAND) {
        const side = dx <= dy, u = side ? start : x < W / 2 ? x : W - 1 - x;
        cells[o + x] = border[3 + band.get(side ? dx : dy, u)];
        owner[o + x] = 255;
      }
    }
    if (dy < BAND) return;
    const y = this.clock, { seats, fronts } = this, n = fronts.length;
    for (let i = 0; i < seats.length; i++) {
      const a = i ? fronts[i - 1].x : 0, b = i < n ? fronts[i].x : FIELD, s = seats[i], m = this.motifs[s.m], t = m.tile, sheen = (this.silk >> s.m) & 1 ? SILK : 0;
      const line = mod(y - s.ay, t.h) * t.w;
      for (let x = Math.max(0, a), to = Math.min(FIELD, b); x < to; x++) { const v = t.px[line + mod(x - s.ax, t.w)]; cells[o + BAND + x] = m.pal[v] | (v ? sheen : 0); owner[o + BAND + x] = s.m; }
    }
    for (const q of fronts) {
      const w = 2 * q.gw + 1;
      const guard = (x, u, v) => {
        if (x < 0 || x >= FIELD) return;
        let role;
        if (q.gw === 1) role = v === 1 ? P : O;
        else if (v === 0 || v === w - 1) role = O;
        else role = strip(GUARDS[q.style], u, v - 1, w - 2);
        cells[o + BAND + x] = [q.pal[2], q.pal[0], q.pal[1], q.pal[2], q.pal[0]][role];
        owner[o + BAND + x] = 255;
      };
      const since = y - q.leapt; // a big step leaves a ledge; the guard runs along it
      if (q.step > 1 && since < w) for (let x = Math.min(q.from, q.x) - q.gw; x <= Math.max(q.from, q.x) + q.gw; x++) guard(x, x, since);
      for (let v = 0; v < w; v++) guard(q.x - q.gw + v, y, v);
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
    return [this.border.map((v) => v.toString(36)).join(''), ms, pack(squeeze(this.log)), pack([this.rows])].join('!');
  }
  static load(str) {
    const [b, ms, log, rows] = str.split('!'), GL = ZIPPED + 4;
    const c = new Cloth(decode(b)), n = unpack(rows)[0], ev = unfold(unpack(log));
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
