// Seeded, serialisable PRNG (sfc32). The only randomness a sim may use.
export function makeRng(seed) {
  let a, b, c, d;
  if (Array.isArray(seed)) [a, b, c, d] = seed;
  else {
    let h = (Number(seed) ^ 0x9e3779b9) >>> 0;
    const mix = () => {
      h = (h + 0x6d2b79f5) >>> 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
    a = mix(); b = mix(); c = mix(); d = mix();
  }
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (n) => (next() * n) | 0,
    chance: (p) => next() < p,
    pick: (arr) => arr[(next() * arr.length) | 0],
    gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
    state: () => [a | 0, b | 0, c | 0, d | 0],
  };
}
