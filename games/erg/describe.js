// Says what a thing is and what is happening to it.
import { GOODS, CRAFT } from './names.js';
import { WORLDS, CUSTOMS } from './worlds.js';
import { layout } from './people.js';

const N = 256, G = 64, F = 128, YEAR = 60, START = 400, WORTH = [1.1, 0.8, 2.6, 3.6];
export const M = 8; // metres to a cell
export const toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
export const far = (p, x, y) => Math.hypot(toward(p.x, x), toward(p.y, y));
const cell = (x, y) => (Math.floor(y) & 255) * N + (Math.floor(x) & 255), square = (x, y) => (Math.floor(y / 4) & 63) * G + (Math.floor(x / 4) & 63), plot = (x, y) => (Math.floor(y / 2) & 127) * F + (Math.floor(x / 2) & 127);
const yr = (t) => START + Math.floor(t / YEAR), ago = (s, t) => Math.max(0, Math.round((s.t - t) / YEAR)), many = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`, cap = (t) => t[0].toUpperCase() + t.slice(1);
const m = (v) => (Math.abs(v * M) < 9.5 ? (v * M).toFixed(1) : Math.round(v * M)) + ' m', num = (v) => Math.round(v).toLocaleString('en-GB');
const from = (s, k) => (k === s.world ? 'here' : WORLDS[k].title.replace('The', 'the'));
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'], heading = (a) => COMPASS[((Math.round((a / (2 * Math.PI)) * 8) % 8) + 8) % 8];
export { num, yr, heading };

const find = { town: 'towns', caravan: 'caravans', ruin: 'ruins', band: 'bands', cairn: 'cairns', inn: 'inns', well: 'wells', qanat: 'qanats', wall: 'walls' };
export function locate(s, sel) { if (sel.kind === 'sand') return sel; return s[find[sel.kind]].find((o) => o.id === sel.id) ?? null; }

export function describe(sim, sel, past) {
  const s = sim.state, o = locate(s, sel); return o ? SAY[sel.kind](o, s, sim, past) : null;
}

const SAY = {
  town(t, s, sim) {
    const g = square(t.x, t.y), deep = t.floor - s.T[g], drawn = s.Z[g] - s.T[g], grow = 0.11 * (t.ease - 0.55) - (t.under ?? 0) * 0.35, shut = Math.round((t.under ?? 0) * (layout(t).length - 1));
    const short = t.sat.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])[0], why = t.ill > 0 ? 'fever' : t.under > 0.1 ? 'the sand is over their doors' : t.water < 0.75 ? 'the well is failing' : t.salt > 0.7 ? 'the gardens are white with salt' : short[0] < 0.6 ? `there is little ${GOODS[short[1]]}` : 'hard years';
    return {
      title: t.name, sub: `${cap(CRAFT[t.make])}, since ${yr(t.born)}${t.ill > 0 ? '. Fever is in the town' : ''}`,
      lines: [
        ['People', `${num(t.pop)}, ${grow > 0.003 ? 'and growing' : grow < -0.003 ? `fewer each year: ${why}` : 'holding'}`],
        ['Water', `${m(Math.max(0, deep))} down in a well of ${m(t.well)}. ${drawn > 0.5 ? `They have drunk it ${m(drawn)} lower` : 'It fills as fast as they drink'}`],
        ['Sand', shut ? `Over the doors of ${many(shut, 'house')}, which stand${shut === 1 ? 's' : ''} empty. If half go under, the town is lost` : t.load > 0.06 ? `${m(t.load)} against the walls. Baskets carry it off` : 'Swept clean, for now'],
        ...(t.salt > 0.35 ? [['Salt', `${t.salt > 0.7 ? 'White on the gardens. Little will grow' : 'Rising in the watered ground'}. Rain would wash it out`]] : []),
        ...(t.kin ? [['Kin', `Came by the Long Road from ${from(s, t.kin.from)}${t.kin.what ? `, with a ${t.kin.what}` : ''}${t.vow ? '. They always come back' : t.art ? '. Nobody makes it better' : ''}`]] : []),
        ...(t.customs.length ? [['Ways', t.customs.map((k) => CUSTOMS[k].note).join(' ')]] : []),
        ...(t.graves > 20 ? [['Dead', `${num(t.graves)} by fever, on the slope outside`]] : []),
        ...(t.relics?.length ? [['Below', `${many(t.relics.length, 'thing')} from the town that was here before`]] : []),
      ],
      prices: GOODS.map((n, i) => ({ n, v: sim.price(t, i) / WORTH[i], own: i === t.make })), r: 3.4, follow: false,
    };
  },
  caravan(c, s) {
    const left = (c.path.length - c.k) * 4 * M, way = `${left > 950 ? (left / 1000).toFixed(1) + ' km' : Math.round(left / 10) * 10 + ' m'} to go`;
    const rest = c.digging ? 'Digging' : c.rest > 0 ? 'Resting' : way;
    if (c.kind === 'folk') return { title: `People of ${c.homeName}`, sub: `${num(c.pop)} of them, with what they can carry`, lines: [['Going', `to ${c.to.name ? c.to.name : 'where the water is said to be near'}. ${rest}`]], r: 1.4, follow: true };
    if (c.kind === 'dig') return { title: 'Expedition', sub: `${c.homeName} to ${c.to.name}`, lines: [['Now', c.digging ? `Digging, a basket at a time${c.got ? `. ${cap(many(c.got, 'thing'))} found` : ''}` : rest]], r: 1.4, follow: true };
    const home = s.towns.find((t) => t.id === c.home), k = home?.know[c.toId];
    return { title: `${cap(many(c.n, 'camel'))}`, sub: `${c.back ? c.homeName : c.homeName} ${c.back ? '← ' : '→ '}${c.back ? 'homeward' : c.to.name}`, lines: [['Load', c.load > 0 ? `${GOODS[c.good]} from ${c.maker}, bought at ${(c.paid / c.load).toFixed(1)}${k && !c.back ? `. Last heard price ${k[c.good].toFixed(1)}` : ''}` : 'none'], ['Now', rest], ['Road', c.night ? 'They walk by night, and no storm loses them' : 'They step round high sand and keep to old tracks']], r: 1.4, follow: true };
  },
  ruin(r, s, sim) {
    const years = ago(s, r.lost), camp = r.kind === 'camp', gone = Math.round((r.whole * 260) / (r.relics.length ? 1 : 2.5));
    return { title: camp ? cap(r.name) : r.name, sub: camp ? `Lost in a storm, ${years} years ago` : `${{ thirst: 'Its wells failed', water: 'The lake took it', salt: 'Its gardens turned to salt', moved: 'Its people moved house' }[r.why] ?? 'Lost to the sand'} ${years} years ago`, lines: [[r.wade > 0.1 ? 'Water' : 'Sand', r.hidden ? `${m(Math.max(0, r.wade > 0.35 ? r.wade : r.load))} deep. It keeps what it covers` : 'None. The open air is wearing it away'], ['Holds', r.relics.length ? `${many(r.relics.length, 'thing')} nobody came back for` : 'nothing more'], ...(r.hidden ? [] : [['Left', `perhaps ${gone} years, unless sand covers it again`]])], r: camp ? 1.2 : 3.2, dig: r.relics.length > 0 };
  },
  band: (b) => ({ title: 'Herders', sub: `${num(b.herd)} goats, in the ${b.moving ? 'saddle' : 'camp'}`, lines: [['Now', b.moving ? 'following the green' : 'the goats are eating what holds the sand'], ['Herd', b.herd > 60 ? 'fat; it may split' : b.herd < 20 ? 'thin. They may leave' : 'steady']], r: 4, follow: true }),
  cairn: (c, s) => ({ title: 'Cairn', sub: `Raised ${ago(s, s.t - c.age * YEAR)} years ago`, lines: [['Now', c.up ? 'It stands clear. Caravans bend towards it' : 'Under the sand. Nobody sees it']], r: 0.8 }),
  inn: (i) => ({ title: 'Caravanserai', sub: `Open ${many(i.age, 'year')}`, lines: [['Guests', `${many(Math.round(i.traffic), 'caravan')} of late. They trade prices over supper`], ['Sand', i.sand > 0.3 ? `${m(i.sand)} in the yard. At ${m(1.6)} it is lost` : 'none in the yard']], r: 1.8 }),
  well: (w) => ({ title: 'New well', sub: w.age < 4 ? 'The diggers are still going down' : 'Sweet water, nobody yet', lines: [['Waits', w.age < 4 ? `for ${many(4 - w.age, 'more year', 'more years')} of digging` : 'for the sand to clear, and for people']], r: 1.4 }),
  qanat: (q) => ({ title: 'Qanat', sub: `${many(q.age, 'year')} old. It lasts about 300`, lines: [['Flow', !q.clear ? 'none: a dune is standing on the shafts' : q.flow > 0.02 ? `raises the far end ${m(q.flow)} a year, and lowers the near one` : 'none: the near end has run dry']], r: 1.4 }),
  wall: (w) => ({ title: 'Wall', sub: `${m(w.h)} of it left`, lines: [['Now', 'Sand banks up in front and starves behind. Wind wears the brick']], r: 1.2 }),
  sand(p, s, sim, past) {
    const i = cell(p.x, p.y), d = s.H[i] - s.B[i], g = square(p.x, p.y), q = plot(p.x, p.y), water = s.B[i] - s.T[g], tam = s.tam[q], palm = s.palm[q];
    const dry = ['Water', water < 0.6 ? 'at the surface when it rains' : `${m(water)} under the rock${water < 2.4 ? '. A town could live here' : water < 4.2 ? '. Roots can reach it, people barely' : '. Out of reach'}`];
    if (palm > 0.1 || tam > 0.1) return { title: palm > tam ? (s.world === 'stars' ? 'Red-date trees' : 'Date palms') : 'Tamarisk', sub: palm > tam ? 'A garden somebody waters' : 'Salt cedar, rooted to the water', lines: [['Roots', `hold the sand here${d > 0.5 ? `, and stand on ${m(d)} of it` : ''}`], dry, ['Against', s.wet[g] > 0.2 ? 'nothing just now. The ground is wet' : 'thirst, goats, and a dune coming over']], r: 1.6 };
    if (d < 0.12) return { title: water < 1 ? 'Salt pan' : s.B[i] > 4 ? 'Outcrop' : 'Bare rock', sub: 'Swept clean by the wind', lines: [dry, ['Next', 'sand will cross it']], r: 1 };
    if (water < -0.02 && s.T[g] > s.H[i]) return { title: 'Lake', sub: `${m(s.T[g] - s.H[i])} deep here`, lines: [['Level', `${Math.abs(s.tide) < 0.15 ? 'about where it rests' : `${m(Math.abs(s.tide))} ${s.tide > 0 ? 'above' : 'below'} its rest`}. It comes and goes over a lifetime`], ['Shore', 'Towns follow it in, and are caught when it turns']], r: 1.6 };
    const f = form(s, p.x, p.y), move = past?.(p.x, p.y);
    return { title: f.name, sub: `${m(f.top)} at the crest. ${f.why}`, lines: [['Here', `${m(d)} of sand over rock`], ['March', move ? (move.d < 0.8 ? 'it has stood still these ' + move.years + ' years' : `${Math.round(move.d * M)} m ${heading(move.a)} in ${move.years} years`) : `it leans ${heading(Math.atan2(s.sin, s.cos))} just now, before the ${s.windNow}`], dry], r: 1 };
  },
};

// Names the dune a point belongs to: climb to its crest, then see which ways its steep sides face.
const DUNE = {
  star: ['Star dune', 'Winds from three sides have piled it up'], seif: ['Seif', 'Two winds take turns along it'], barchan: ['Barchan', 'One wind drives it, horns first'],
  wave: ['Transverse dune', 'It lies square across the wind'], sheet: ['Sand sheet', 'Too thin to stand up yet'],
};
const named = new Map(); let namedAt = -1e9;
function form(s, x, y) {
  const deep = (u, v) => { const k = cell(u, v); return s.H[k] - s.B[k]; }, high = (u, v) => (deep(u, v) * 2 + deep(u + 1, v) + deep(u - 1, v) + deep(u, v + 1) + deep(u, v - 1)) / 6;
  let X = Math.floor(x), Y = Math.floor(y), top = high(X, Y); for (let k = 0; k < 24; k++) { let a = X, b = Y; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const h = high(X + i, Y + j); if (h > top) { top = h; a = X + i; b = Y + j; } } if (a === X && b === Y) break; X = a; Y = b; }
  if (Math.abs(s.t - namedAt) > 6 * YEAR) { named.clear(); namedAt = s.t; } for (const q of named.values()) if (Math.hypot(toward(q.X, X), toward(q.Y, Y)) < 5) return { ...q, top: Math.max(top, q.top) };
  const face = new Float32Array(12), R = 15, w = Math.atan2(s.push.y, s.push.x); let bare = 0, n = 0, steep = 0, xx = 0, yy = 0, xy = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (i * i + j * j > R * R) continue; n++; if (deep(X + i, Y + j) < 0.15) { bare++; continue; } const a = (high(X + i + 1, Y + j) - high(X + i - 1, Y + j)) / 2, b = (high(X + i, Y + j + 1) - high(X + i, Y + j - 1)) / 2, g = Math.hypot(a, b); xx += a * a; yy += b * b; xy += a * b; if (g > 0.36) { steep++; face[Math.floor((Math.atan2(b, a) / (2 * Math.PI) + 1) * 12) % 12]++; } }
  let sides = 0, run = 0; for (let k = 0; k < 12; k++) { const v = (face[k] + face[(k + 1) % 12]) / (steep || 1); if (v > 0.17 && run <= 0) { sides++; run = 3; } run--; }
  const across = 0.5 * Math.atan2(2 * xy, xx - yy), square = Math.abs(Math.cos(across - w)), long = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-6);
  const kind = top < 0.9 ? 'sheet' : sides >= 3 && top > 2.6 && long < 0.45 && s.wind.kind !== 'steady' ? 'star' : square < 0.6 && long > 0.15 ? 'seif' : bare / n > 0.3 ? 'barchan' : 'wave';
  const q = { X, Y, top, name: DUNE[kind][0], why: DUNE[kind][1] }; named.set(X + ',' + Y, q); return q;
}

export function makePast(sim) { // where the dunes were, to tell how far they have gone
  const seen = []; let last = -1e9;
  return {
    clear() { seen.length = 0; last = -1e9; },
    note() { const s = sim().state; if (s.t < last) seen.length = 0; if (s.t - last < 4 * YEAR && seen.length) return; last = s.t; const a = new Float32Array(64 * 64 * 4); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) a[y * 128 + x] = s.H[y * 2 * N + x * 2]; seen.push({ t: s.t, a }); if (seen.length > 4) seen.shift(); },
    moved(x, y) {
      const s = sim().state, old = seen.find((q) => s.t - q.t > 2 * YEAR); if (!old) return null; const X = Math.round(x / 2), Y = Math.round(y / 2); let best = 1e18, bi = 0, bj = 0;
      for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { let e = 0.002 * (i * i + j * j); for (let v = -8; v <= 8; v += 2) for (let u = -8; u <= 8; u += 2) { const d = s.H[(((Y + v) & 127) * 2) * N + ((X + u) & 127) * 2] - old.a[((Y + v - j) & 127) * 128 + ((X + u - i) & 127)]; e += d * d; } if (e < best) { best = e; bi = i; bj = j; } }
      return { d: Math.hypot(bi, bj) * 2, a: Math.atan2(bj, bi), years: Math.round((s.t - old.t) / YEAR) };
    },
  };
}
