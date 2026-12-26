// What is kept: the arrays for cells and bees, the names of their states, and how they are packed into a save.
export const MAXB = 1200, YEAR = 1440, TPS = 2, DT = 1 / TPS;

// what a cell holds
export const EMPTY = 0, BROOD = 1, HONEY = 2, POLLEN = 3, RESIN = 4, WALL = 9;
// what a bee is
export const WORKER = 0, DRONE = 1, QUEEN = 2, ROBBER = 3, NOBEE = 255;
// what a bee is doing
export const IDLE = 0, PATROL = 1, FEED = 2, CLEAN = 3, BUILD = 4, CAP = 5, HEAT = 6, FAN = 7, STORE = 8, EXIT = 9, OUT = 10,
  UNLOAD = 11, POLLENIN = 12, DANCE = 13, FOLLOW = 14, GUARD = 15, EAT = 16, RETINUE = 17, SWARM = 18, SHARE = 19, FIGHT = 20, GORGE = 21, LAY = 22, HANG = 23, RESININ = 24;
// brood timing by caste: hatch, capped, emerges
export const STAGE = [[24, 72, 168], [24, 80, 192], [24, 64, 128]];

export const CELLF = { wax: Float32Array, amt: Float32Array, age: Float32Array, food: Float32Array, T: Float32Array, sc: Float32Array, hs: Float32Array, ps: Float32Array, kind: Uint8Array, flora: Uint8Array, cap: Uint8Array, caste: Uint8Array, cmite: Uint8Array, old: Uint8Array, dirty: Uint8Array, big: Uint8Array };
export const BEEF = { crop: Float32Array, load: Float32Array, fat: Float32Array, prot: Float32Array, dev: Float32Array, qmp: Float32Array, eo: Float32Array, wx: Float32Array, q: Float32Array, v: Float32Array, born: Float32Array, serial: Int32Array, c: Int16Array, pc: Int16Array, tm: Int16Array, wait: Int16Array, dir: Uint8Array, st: Uint8Array, kind: Uint8Array, lk: Uint8Array, mite: Uint8Array, hue: Uint8Array, paint: Uint8Array, patch: Int8Array };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64I = new Uint8Array(128); for (let i = 0; i < 64; i++) B64I[B64.charCodeAt(i)] = i;
export function enc(a) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const out = [];
  for (let i = 0; i < u.length; i += 3) {
    const n = (u[i] << 16) | ((u[i + 1] ?? 0) << 8) | (u[i + 2] ?? 0);
    out.push(B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]);
  }
  return out.join('');
}
export function dec(s, Type, len) {
  const bytes = len * Type.BYTES_PER_ELEMENT, u = new Uint8Array(Math.ceil(bytes / 3) * 3);
  for (let i = 0, j = 0; i < s.length; i += 4, j += 3) {
    const n = (B64I[s.charCodeAt(i)] << 18) | (B64I[s.charCodeAt(i + 1)] << 12) | (B64I[s.charCodeAt(i + 2)] << 6) | B64I[s.charCodeAt(i + 3)];
    u[j] = n >> 16; u[j + 1] = (n >> 8) & 255; u[j + 2] = n & 255;
  }
  return new Type(u.buffer.slice(0, bytes));
}
export const pack = (F, o) => Object.fromEntries(Object.keys(F).map((k) => [k, enc(o[k])]));
export const unpack = (F, o, len) => Object.fromEntries(Object.entries(F).map(([k, T]) => [k, dec(o[k], T, len)]));
export const blank = (F, len) => Object.fromEntries(Object.entries(F).map(([k, T]) => [k, new T(len)]));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
