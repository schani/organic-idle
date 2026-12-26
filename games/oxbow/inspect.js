// What is at a point, and what is happening to it.
import { SEA } from './mouths.js';

const yds = (mu) => Math.round(mu * 58);          // one map unit is about 58 yards
const miles = (mu) => (mu / 30).toFixed(mu < 100 ? 1 : 0);
const far = (mu) => (mu < 34 ? `${Math.round(yds(mu) / 10) * 10} yards` : `${miles(mu)} miles`);
const yr = (n) => Math.round(n).toLocaleString('en-US');
const inYear = (t) => (t > 0 ? `in the year ${yr(t)}` : t > -20 ? 'in the first survey' : `${yr(-t)} years before the survey`);

// id: insist on this town or lake, whatever lies over it
export function inspect(api, x, y, id) {
  const { s, f, river, valley, W } = api, M = 4095;
  const c = api.cellAt(x, y);
  if (c < 0) return null;
  const near = (list, r) => { let b = null, bd = r * r; for (const q of list) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; b = q; } } return b; };

  const own = id && s.lakes.find((l) => l.id === id);
  if (own) return lakeNote(s, own);
  for (const b of river ? s.boats : []) { const i = Math.min(river.n - 1, Math.round(b.u / (river.length / river.n))); if (Math.hypot(river.x[i] - x, river.y[i] - y) < 16) return { kind: 'boat', x: river.x[i], y: river.y[i], name: b.name, lines: [`A packet, ${yr(s.t - b.born)} years on the river, ${b.trips} landings made.`, 'If a loop is cut with it inside, it stays there.'] }; }
  const t = near(s.towns, 26);
  if (t) {
    const c0 = api.cellAt(t.x, t.y), d = f.dist[c0], soil = t.area ? t.cap / Math.max(1, t.area) : 0;
    const lines = [`${yr(t.pop)} souls, founded ${inYear(t.born)}.`];
    lines.push(d < 30 ? 'The river is at the doorstep.' : d < 4 * W ? `The landing is ${far(d)} off.` : `The river has moved off, ${far(d)} away. Trade is failing.`);
    lines.push(t.pop > t.cap * 1.05 ? 'More mouths than the fields can feed.' : soil < 7 ? 'The soil is wearing thin; it needs a flood.' : 'The fields bear well.');
    return { kind: 'town', x: t.x, y: t.y, id: t.id, known: t.known, name: t.name, lines };
  }
  const br = near(s.bridges, 26);
  if (br) return { kind: 'bridge', x: br.x, y: br.y, name: 'Stone bridge', lines: [`Built ${inYear(br.t)}.`, br.dry ? 'It crosses a field. The river went round.' : 'It pins the channel here; the bends above and below it do the moving.'] };
  const w = near(s.wrecks, 20);
  if (w) return { kind: 'wreck', x: w.x, y: w.y, name: `Wreck of the ${w.name}`, lines: [`Cut off with the loop ${inYear(w.t)}.`] };

  const n = river ? river.nearest(x, y) : api.near(x, y);
  if (!river && s.kind === 'forks' && api.water.covers(c)) return { kind: 'ice', x, y, name: 'The ice', lines: [`Its edge lies ${far(api.water.front(y))} into the sheet.`, s.climate > 0.15 ? 'It is drawing back. Wet years are warm ones here.' : s.climate < -0.15 ? 'It is coming down the valley.' : 'It stands where it stood.', 'Every stone on the gravels came out from under it.'] };
  if (!river && n.d < Math.max(10, n.w * 0.95)) return threadNote(api, n);
  if (river && n.d < W * 0.95) {
    const i = n.i, b = api.bend(i), v = Math.hypot(river.x[i] - river.ox[i], river.y[i] - river.oy[i]);
    const g = api.cellAt(river.x[i] + (river.x[i] - river.ox[i]) * 40, river.y[i] + (river.y[i] - river.oy[i]) * 40);
    const why = g < 0 ? '' : f.willow[g] > 900 ? 'Willows hold it.' : f.clay[g] > 1800 ? 'It has met an old clay plug.' : valley.upland[g] ? 'It is against the bluff.' : f.levee[g] > 900 ? 'A levee stands there.' : f.veg[g] > 2300 ? 'Standing timber slows it.' : f.farm[g] > 600 ? 'Ploughed ground gives way fast.' : 'Open ground; nothing holds it.';
    const lines = [`The bank gives ${yds(v) === 1 ? '1 yard' : `${yr(yds(v))} yards`} a year. ${why}`];
    let name = `The ${s.name}`;
    if (b && b.q > 2.6) {
      name = b.q > 5 ? 'A closing loop' : 'A bend';
      lines.push(`${miles(b.arc)} miles of river round a neck of ${far(b.d)}.`);
      if (b.d < 160) lines.push(b.closing > 0.02 ? `At this rate the neck goes in about ${yr(Math.max(1, (b.d - W) / b.closing / 5) * 5)} years.` : 'The neck is not closing.');
    }
    return { kind: 'river', x: river.x[i], y: river.y[i], i, bend: b, name, lines };
  }

  if (s.kind === 'mouths' && api.water.covers(c)) return seaNote(api, c, x, y);

  let lake = null, ld = 13 * 13;
  for (const l of s.lakes) for (let k = 0; k < l.p.length; k += 2) { const d = (l.p[k] - x) ** 2 + (l.p[k + 1] - y) ** 2; if (d < ld) { ld = d; lake = l; } }
  if (lake) return lakeNote(s, lake);
  const site = near(s.sites, 24);
  if (site) return { kind: 'site', x: site.x, y: site.y, name: `Site of ${site.name}`, lines: [`${yr(site.pop)} souls. The river took it ${inYear(site.t)}, ${yr(site.t - site.born)} years after it was founded.`] };
  const grove = s.groves.find((g) => Math.hypot(g.x - x, g.y - y) < g.r * 12.5);
  if (grove) return { kind: 'grove', x, y, name: grove.name, lines: [`Parish wood since the year ${yr(grove.t)}. No axe enters; the roots make the river slow here.`] };

  if (valley.upland[c]) return { kind: 'bluff', x, y, name: s.kind === 'forks' ? 'The valley wall' : 'The bluffs', lines: ['Old ground above any flood. The river can lean on it, not cut it.'] };
  const lines = [];
  if (f.levee[c] > 400) lines.push(`Levee, ${Math.round((100 * f.levee[c]) / M)} parts in a hundred of its height. It sends high water on to the next bend.`);
  if (s.kind === 'mouths') { const up = (f.rise[c] - SEA) / 110; lines.push(up < 1 ? 'Barely clear of the tide.' : `${up.toFixed(0)} feet above the tide, and sinking. Only silt keeps it up.`); }
  if (s.kind === 'forks' && f.rise[c] > 700) lines.push('High gravel. The water left it here and will not climb it again soon.');
  if (f.willow[c] > 400) lines.push(`Planted willow, good for ${yr((420 * f.willow[c]) / M)} years yet.`);
  if (f.farm[c] > 600) lines.push(`Ploughland. ${f.fert[c] > 2000 ? 'Black flood silt, good for a crop.' : f.fert[c] > 1100 ? 'Fair soil, wearing down.' : 'Worn out. Only a flood mends it.'}`);
  else lines.push(f.veg[c] > 2900 ? 'High timber. Its roots slow the river.' : f.veg[c] > 1300 ? 'Young wood, closing over.' : f.veg[c] > 300 ? 'Cane and sapling.' : 'Bare silt.');
  if (f.clay[c] > 1800) lines.push('Under it, the clay of a lost lake.');
  const rib = ribbonAt(s, x, y, W);
  if (rib) lines.unshift(`The river ran here ${inYear(rib.t)}.`);
  return { kind: rib ? 'course' : 'ground', x, y, k: rib?.k, name: rib ? `Course no. ${rib.k + 1}` : api.ground.floor, lines };
}

function threadNote(api, n) {
  const { s, net } = api, { t } = n, part = Math.max(1, Math.round(100 * n.q)), lines = [`${part} parts in a hundred of the water pass here.`];
  if (s.kind === 'forks') lines.push((t.lean ?? 0) < -0.5 ? 'Its bed stands high on its own gravel. It is losing water to the others.' : (t.lean ?? 0) > 0.4 ? 'Its bed is low. It is drawing water from the others.' : 'It holds its share for now.');
  else { const [x, y] = api.water.tip(t), out = x - api.valley.coast(y); lines.push(out > 0 ? `It meets the sea ${far(out)} beyond the old shore.` : 'It meets the sea at the old shore.', (t.lean ?? 0) < -0.3 ? 'It has grown long and slack. High water will look for a shorter way.' : 'It is short and quick, and still building.'); }
  if (t.born > 0) lines.push(`It broke out ${inYear(t.born)}.`);
  return { kind: 'river', x: n.x, y: n.y, name: t.name ?? (net.list.length > 1 ? 'A thread without a name' : `The ${s.name}`), lines };
}
function seaNote(api, c, x, y) {
  const deep = (SEA - api.f.rise[c]) / 190;
  return { kind: 'sea', x, y, name: deep < 1 ? 'The shoals' : 'The sea', lines: [deep < 1 ? 'Under a fathom at low water.' : `${deep.toFixed(0)} fathoms.`, deep < 1 ? 'A mat laid here would catch silt, and be land.' : 'The passes have not reached it yet.'] };
}

function lakeNote(s, l) {
  const how = { neck: 'left when its neck gave way', chute: 'left when a flood cut across', spade: 'cut off by your spade', shift: 'left dry when the thread moved over', avulsion: 'part of a bed the river deserted', diversion: 'part of the bed you emptied' }[l.cause] ?? 'cut off';
  const stage = l.fill < 0.45 ? 'Open water' : l.fill < 0.8 ? 'Marsh now' : 'Wet meadow now';
  return { kind: 'lake', x: l.x, y: l.y, id: l.id, known: l.known, name: l.name, lines: [`Once the river; ${how} ${inYear(l.born)}.`, `${stage}, ${Math.round(l.fill * 100)} parts in a hundred silted.${l.beaver ? ' Beavers keep it.' : ''}`, 'What is left will be clay, and the river cannot cut clay.'] };
}

function ribbonAt(s, x, y, W) {
  for (let r = s.ribbons.length - 1; r >= 0; r--) {
    const p = s.ribbons[r].p;
    for (let k = 0; k < p.length; k += 2) { const dx = p[k] / 32 - 60 - x, dy = p[k + 1] / 32 - 60 - y; if (dx * dx + dy * dy < W * W * 0.36) return s.ribbons[r]; }
  }
  return null;
}
