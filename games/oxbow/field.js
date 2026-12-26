// What every sheet's ground is made of: eight fields of 12-bit integers, and how they are written down.
import { MX, MY, CELL, NX, NC } from './valley.js';
import { unbytes } from './river.js';

export const M = 4095;
export const FIELDS = ['veg', 'fert', 'clay', 'rise', 'farm', 'willow', 'levee', 'dist'];
export const RIBBONS = 74, RUN = 6;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const cellAt = (x, y) => (x < 0 || y < 0 || x >= MX || y >= MY ? -1 : ((y / CELL) | 0) * NX + ((x / CELL) | 0));
export const makeFields = () => Object.fromEntries(FIELDS.map((k) => [k, new Uint16Array(NC)]));

// 12-bit packing: three bytes, that is four base64 characters, per two cells.
export function pack(a) {
  const u = new Uint8Array((a.length * 3) / 2);
  for (let i = 0, j = 0; i < a.length; i += 2, j += 3) { u[j] = a[i] >> 4; u[j + 1] = ((a[i] & 15) << 4) | (a[i + 1] >> 8); u[j + 2] = a[i + 1] & 255; }
  return u;
}
export function unpack(u) {
  const a = new Uint16Array((u.length * 2) / 3);
  for (let i = 0, j = 0; j < u.length; i += 2, j += 3) { a[i] = (u[j] << 4) | (u[j + 1] >> 4); a[i + 1] = ((u[j + 1] & 15) << 8) | u[j + 2]; }
  return a;
}
// Empty ground is most of a field: a zero is followed by how many.
export function squeeze(u) {
  const o = [];
  for (let i = 0; i < u.length; i++) { if (u[i]) { o.push(u[i]); continue; } let n = 1; while (n < 255 && u[i + n] === 0) n++; o.push(0, n); i += n - 1; }
  return Uint8Array.from(o);
}
export function unsqueeze(u) {
  const o = new Uint8Array((NC * 3) / 2);
  for (let i = 0, j = 0; i < u.length; i++) if (u[i]) o[j++] = u[i]; else j += u[++i];
  return o;
}
// Old courses keep their points as 1/32 of a map unit.
export const ribX = (x) => clamp(Math.round((x + 60) * 32), 0, 65535), ribY = ribX;
export const RIB = (v) => v / 32 - 60;
export const artPoints = (str) => Array.from(unpack(unbytes(str)), (v) => v / 2 - 60);
