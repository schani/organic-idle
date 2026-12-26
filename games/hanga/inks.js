// The ink shelf: every colour in a print comes from here, chosen by season, hour and weather.
const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// hour: 0 dawn, 0.25 noon, 0.55 dusk, 0.78 midnight
export const HOURS = [
  { at: 0.0, name: 'dawn', ji: '暁' }, { at: 0.12, name: 'morning', ji: '朝' }, { at: 0.26, name: 'noon', ji: '昼' },
  { at: 0.5, name: 'dusk', ji: '夕' }, { at: 0.66, name: 'night', ji: '夜' }, { at: 0.95, name: 'dawn', ji: '暁' },
];
export const SEASONS = [{ name: 'spring', ji: '春' }, { name: 'summer', ji: '夏' }, { name: 'autumn', ji: '秋' }, { name: 'winter', ji: '冬' }];
export const hourName = (h) => { let r = HOURS[0]; for (const q of HOURS) if (h >= q.at) r = q; return r; };
export const seasonOf = (ph) => SEASONS[Math.min(3, Math.floor(ph * 4))];

const K = {
  //        top band        middle          low sky         horizon glow    water far       water near      mountain        hills dark      hills light     light on things      sun
  dawn:  { top: [72, 104, 142], mid: [206, 208, 200], low: [246, 214, 186], glow: [240, 168, 138], far: [240, 206, 184], near: [92, 132, 156], mount: [118, 128, 154], hill: [92, 118, 118], pale: [206, 198, 184], light: [0.98, 0.93, 0.9] },
  day:   { top: [32, 84, 146], mid: [174, 202, 210], low: [240, 232, 210], glow: [244, 234, 208], far: [206, 222, 218], near: [40, 102, 150], mount: [88, 122, 158], hill: [78, 112, 84], pale: [196, 206, 168], light: [1, 1, 1] },
  dusk:  { top: [44, 54, 104], mid: [206, 142, 120], low: [246, 172, 96], glow: [226, 88, 48], far: [240, 176, 120], near: [70, 70, 112], mount: [88, 74, 108], hill: [72, 72, 82], pale: [208, 150, 118], light: [0.98, 0.8, 0.7] },
  night: { top: [12, 22, 56], mid: [28, 56, 100], low: [70, 108, 144], glow: [98, 134, 160], far: [84, 122, 154], near: [18, 38, 78], mount: [36, 60, 100], hill: [22, 42, 66], pale: [58, 92, 124], light: [0.36, 0.47, 0.7] },
};
const blend = (a, b, t) => { const o = {}; for (const k in a) o[k] = mix(a[k], b[k], t); return o; };

// Each ground has its own air: what its colours lean to by day, and how far.
const AIR = {
  iso: { low: [[232, 238, 234], 0.45], mid: [[176, 210, 218], 0.35], far: [[158, 204, 208], 0.7], near: [[16, 82, 122], 0.75], hill: [[86, 120, 104], 0.4] },
  kazan: { top: [[84, 72, 92], 0.4], mid: [[206, 190, 176], 0.5], low: [[240, 204, 154], 0.5], glow: [[232, 130, 76], 0.35], mount: [[74, 60, 68], 0.85], hill: [[74, 68, 70], 0.75], pale: [[176, 158, 142], 0.6], far: [[214, 196, 176], 0.6], near: [[88, 84, 96], 0.6] },
  take: { top: [[58, 106, 112], 0.55], mid: [[190, 214, 194], 0.6], low: [[236, 238, 214], 0.6], glow: [[240, 226, 176], 0.4], mount: [[72, 116, 98], 0.75], hill: [[52, 100, 78], 0.8], pale: [[176, 200, 154], 0.6], far: [[206, 222, 202], 0.6], near: [[62, 124, 112], 0.7] },
};
export function skyInks(hour, ph, wet, snowing, snow, world) {
  let c;
  if (hour < 0.12) c = blend(K.dawn, K.day, smooth(0.045, 0.12, hour));
  else if (hour < 0.54) c = blend(K.day, K.dusk, smooth(0.42, 0.52, hour));
  else if (hour < 0.72) c = blend(K.dusk, K.night, smooth(0.58, 0.68, hour));
  else c = blend(K.night, K.dawn, smooth(0.9, 0.985, hour));
  const night = hour > 0.56 ? smooth(0.58, 0.68, hour) * (1 - smooth(0.9, 0.985, hour)) : 0;
  const tint = (k, col, t) => { c[k] = mix(c[k], col, t); };
  const sp = Math.max(0, 1 - Math.abs(ph - 0.1) / 0.16), au = Math.max(0, 1 - Math.abs(ph - 0.62) / 0.16), wi = ph > 0.72 || ph < 0.04 ? 1 : 0;
  if (!night) { tint('low', [248, 214, 204], 0.4 * sp); tint('low', [246, 214, 150], 0.35 * au); }
  if (wi) { tint('mid', [168, 182, 190], 0.45 * (1 - night)); tint('top', [58, 84, 112], 0.35 * (1 - night)); }
  const g = (v) => mix(v, [26, 40, 66], night * 0.78);
  for (const k in AIR[world]) tint(k, g(AIR[world][k][0]), AIR[world][k][1] * (1 - 0.35 * night) * (k === 'glow' || k === 'low' ? 1 - 0.5 * smooth(0.4, 0.5, hour) * (1 - night) : 1));
  tint('hill', g([142, 90, 62]), 0.42 * au); tint('pale', g([226, 190, 130]), 0.4 * au); tint('hill', g([118, 134, 144]), 0.75 * Math.min(1, snow * 1.2)); tint('pale', g([236, 238, 236]), 0.85 * Math.min(1, snow * 1.4));
  c.white = mix([250, 248, 242], [128, 152, 186], night);
  if (wet) { tint('top', g(snowing ? [92, 106, 124] : [58, 70, 84]), 0.8 * wet); tint('mid', g(snowing ? [178, 186, 190] : [150, 160, 162]), 0.8 * wet); tint('low', g([208, 206, 194]), 0.7 * wet); tint('glow', g([206, 200, 186]), 0.8 * wet); tint('far', g([190, 196, 192]), 0.75 * wet); tint('near', g([84, 106, 118]), 0.6 * wet); tint('mount', g([130, 142, 152]), 0.6 * wet); tint('light', mix([0.86, 0.88, 0.9], [0.36, 0.44, 0.62], night), 0.7 * wet); }
  c.night = night; c.ink = mix([34, 34, 44], [14, 18, 34], night);
  return c;
}

const PAIRS = {
  matsu: [[[28, 60, 52], [92, 134, 96]], [[30, 66, 44], [116, 142, 84]], [[26, 54, 62], [84, 122, 116]]],
  sugi: [[[24, 52, 54], [70, 108, 94]], [[34, 60, 46], [92, 120, 84]], [[24, 48, 62], [68, 100, 112]]],
  hinoki: [[[36, 70, 54], [112, 144, 98]], [[50, 76, 46], [138, 154, 88]], [[30, 62, 62], [92, 128, 116]]],
  kashi: [[[46, 72, 38], [132, 148, 74]], [[38, 64, 46], [104, 132, 86]], [[60, 74, 36], [152, 150, 72]]],
  tsubaki: [[[32, 64, 46], [96, 134, 86]], [[36, 58, 42], [110, 132, 80]], [[28, 58, 54], [84, 122, 100]]],
  yanagi: [[[88, 118, 54], [164, 184, 96]], [[104, 128, 56], [186, 196, 104]], [[74, 112, 66], [146, 176, 112]]],
  kaede: [[[56, 92, 50], [130, 156, 82]], [[70, 100, 48], [150, 166, 82]], [[50, 84, 58], [116, 146, 96]]],
  sakura: [[[62, 94, 56], [132, 156, 92]], [[72, 98, 50], [146, 160, 86]], [[56, 88, 62], [120, 148, 100]]],
  ume: [[[76, 102, 52], [152, 166, 88]], [[62, 94, 58], [132, 156, 94]], [[86, 104, 50], [164, 170, 88]]],
};
const YOUNG = [[122, 150, 62], [194, 208, 112]];
const TURN = {
  yanagi: [[[182, 150, 48], [230, 206, 104]], [[196, 164, 56], [238, 216, 124]], [[166, 142, 60], [216, 198, 110]]],
  kaede: [[[164, 38, 32], [220, 92, 56]], [[204, 82, 34], [240, 156, 72]], [[204, 146, 36], [242, 204, 96]]],
  sakura: [[[172, 74, 46], [224, 142, 84]], [[186, 104, 44], [232, 170, 92]], [[158, 58, 50], [212, 116, 84]]],
  ume: [[[186, 138, 50], [230, 192, 102]], [[172, 104, 50], [222, 160, 92]], [[196, 156, 58], [238, 210, 118]]],
};
const BLOOM = {
  sakura: [[[214, 146, 158], [252, 232, 226]], [[222, 170, 172], [253, 243, 236]], [[206, 122, 144], [248, 206, 208]]],
  ume: [[[190, 70, 98], [238, 150, 162]], [[206, 186, 186], [251, 246, 238]], [[202, 98, 116], [246, 192, 194]]],
};
const BARK = { matsu: [[112, 74, 54], [176, 122, 88]], sugi: [[92, 62, 50], [150, 108, 82]], hinoki: [[106, 78, 62], [164, 130, 104]], yanagi: [[84, 78, 64], [142, 134, 108]], kaede: [[92, 84, 76], [152, 142, 126]], sakura: [[88, 66, 68], [150, 116, 112]], ume: [[70, 60, 58], [128, 110, 98]], kashi: [[82, 76, 66], [138, 130, 110]], tsubaki: [[110, 98, 84], [168, 154, 132]] };

export const third = (h) => Math.min(2, Math.floor(h * 3));
// Two inks for a crown: what lies in shade, and what catches light.
export function leafInks(form, hue, ph, turn, bloom, sick, evergreen) {
  const k = third(hue);
  let [a, b] = PAIRS[form][k];
  if (!evergreen) { const y = 1 - smooth(0.1, 0.24, ph); if (y > 0 && ph < 0.4) { a = mix(a, YOUNG[0], y * 0.8); b = mix(b, YOUNG[1], y * 0.8); } }
  else { const w = ph > 0.75 || ph < 0.05 ? 0.25 : 0; a = mix(a, [36, 52, 56], w); b = mix(b, [104, 118, 104], w); }
  if (turn > 0 && TURN[form]) { a = mix(a, TURN[form][k][0], turn); b = mix(b, TURN[form][k][1], turn); }
  if (bloom > 0 && BLOOM[form]) { a = BLOOM[form][k][0]; b = BLOOM[form][k][1]; }
  if (sick > 0.12) { const s = clamp01((sick - 0.12) * 1.5); a = mix(a, [96, 78, 44], s * 0.8); b = mix(b, [196, 150, 70], s); }
  return [a, b];
}
export const barkInks = (form) => BARK[form];
export function groundInks(ph, snow) {
  const spring = [[126, 146, 78], [186, 196, 124]], summer = [[72, 108, 66], [140, 164, 96]], autumn = [[156, 124, 66], [212, 184, 116]], winter = [[132, 122, 96], [190, 178, 146]];
  const S = [spring, summer, autumn, winter], x = ((ph * 4 - 0.35) % 4 + 4) % 4, i = Math.floor(x), t = smooth(0.4, 1, x - i);
  let a = mix(S[i][0], S[(i + 1) % 4][0], t), b = mix(S[i][1], S[(i + 1) % 4][1], t);
  const s = clamp01(snow * 2.2);
  a = mix(a, [206, 214, 218], s); b = mix(b, [248, 246, 240], s);
  return [a, b];
}
