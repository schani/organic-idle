import { grid } from './globe.js';
import { UNLOCKS, YEAR, REC } from './sim.js';
import { latin, genusName } from './names.js';
import { petal, oklch, css } from './view/palette.js';
import { bloom, specimen, paper, VIGNETTE, CHARM, INK } from './press.js';

const $ = (s, e = document) => e.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const DPR = Math.min(3, devicePixelRatio || 1);
const fit = (c, w, h) => { c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); const x = c.getContext('2d'); x.setTransform(DPR, 0, 0, DPR, 0, 0); return x; };
const fmt = (n) => Math.floor(n).toLocaleString('en');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const TOOLS = {
  sow: { say: 'drag to sow. Tap a flower first to choose whose seed', brush: 0.11, drag: true },
  herd: { say: 'tap a meadow to let the flock down', brush: 0.12 },
  acorn: { say: 'tap damp ground. Trees drink it, and make rain', brush: 0.12 },
  wake: { say: 'tap a mountain that smokes', brush: 0.17 },
  whale: { say: 'tap open water', brush: 0.05 },
  comet: { say: 'tap where the ice should fall', brush: 0.2 },
  moth: { say: 'tap a field. They will carry its seed over the sea, and mix it', brush: 0.05 },
  tilt: { say: 'drag the axis. More lean, harder seasons' },
  glass: { say: 'hold sunlight on one place', brush: 0.09, drag: true },
};
const CHARMS = {
  glare: ['ice', 'throws sunlight back', 14], cloud: ['cloud', 'shades the ground', 32], pale: ['pale flowers', 'refuse the sun', 4], haze: ['ash', 'dims the day', 6],
  carbon: ['carbon', 'holds the warmth in', 8], star: ['the star', 'burns brighter', 10], dark: ['dark flowers', 'soak up the sun', 5],
};
const WANING = { carbon: ['thin air', 'lets the warmth out'], star: ['the star', 'has dimmed'] };

export function createUI(h, view, canvas) {
  const over = $('#over'), tray = $('#tray'), tag = $('#tag'), notes = $('#notes'), hint = $('#hint'), g = grid();
  let tool = null, octx, cursor = null, tagAt = null, hidden = false;
  const lin = (l) => ({ uid: l.uid, a: l.a, w: l.w, hue: l.hue, f: l.f, g: l.g, x: l.x });

  // --- tray
  let trayKey = '', packets = {};
  const drawPacket = (c, id, l, next) => {
    const W = c.clientWidth || 58, H = c.clientHeight || 76, x = fit(c, W, H);
    if (next) { x.setLineDash([3, 3]); x.strokeStyle = 'rgba(38,50,47,.55)'; x.strokeRect(1.5, 1.5, W - 3, H - 3); x.setLineDash([]); x.fillStyle = 'rgba(246,238,219,.34)'; x.fillRect(2, 2, W - 4, H - 4); x.fillStyle = 'rgba(232,182,84,.5)'; const f = clamp(next.f, 0, 1) * (H - 4); x.fillRect(2, H - 2 - f, W - 4, f); }
    else {
      x.save(); paper(x, W, H, [246, 238, 219], id.length * 7); x.restore();
      x.strokeStyle = 'rgba(38,50,47,.3)'; x.lineWidth = 0.8; x.strokeRect(3.5, 3.5, W - 7, H - 7);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(W / 2, 9); x.lineTo(W, 0); x.fillStyle = 'rgba(120,96,56,.14)'; x.fill(); x.stroke();
    }
    x.save(); x.translate(W / 2, H * 0.44); x.scale(W * 0.36, W * 0.36); if (next && next.f < 1) x.globalAlpha = 0.6; VIGNETTE[id]?.(x, l); x.restore();
  };
  function buildTray() {
    const s = h.sim, list = s.actions(), p = s.state.packet, key = list.map((a) => a.id + (a.unlock ?? '')).join() + (p?.uid ?? '');
    if (key !== trayKey) {
      trayKey = key; tray.textContent = ''; packets = {};
      for (const a of list) {
        const b = el('button', `packet${a.unlock ? ' next' : ''}`), c = el('canvas'), n = el('span'); b.append(c, n); b.title = a.label; tray.append(b);
        b.onclick = () => (a.unlock ? unlock(a) : choose(tool === a.id ? null : a.id));
        b.onpointerenter = () => a.unlock && whisper(`${a.label}, for ${fmt(a.cost)} pollen`, 2500);
        packets[a.unlock ? 'unlock' : a.id] = { b, c, n };
        if (!a.unlock) drawPacket(c, a.id, a.id === 'sow' ? p ?? firstKind() : null);
      }
    }
    for (const a of list) {
      const k = packets[a.unlock ? 'unlock' : a.id]; if (!k) continue;
      k.b.classList.toggle('on', tool === a.id); k.b.classList.toggle('dear', !a.unlock && !a.ready); k.b.classList.toggle('ripe', !!a.unlock && a.ready);
      const t = fmt(a.cost); if (k.n.textContent !== t) k.n.textContent = t;
      if (a.unlock) { const f = s.state.pollen / a.cost, q = Math.floor(f * 60) + a.unlock; if (k.q !== q) { k.q = q; drawPacket(k.c, a.unlock, null, { f }); } }
    }
  }
  const firstKind = () => h.sim.state.L.find((l) => l && l.n > 20) ?? h.sim.state.L.find(Boolean);
  function unlock(a) { if (h.act('unlock')) { choose(TOOLS[a.unlock] ? a.unlock : null); } else whisper(`${a.label}: ${fmt(a.cost - h.sim.state.pollen)} pollen short`, 2500); }
  function choose(id) { tool = id; canvas.style.cursor = id ? 'crosshair' : 'grab'; close(); if (id) whisper(TOOLS[id].say, 6000); else hint.classList.remove('show'); buildTray(); }
  let hintOff = 0; const whisper = (t, ms = 4000) => { hint.textContent = t; hint.classList.add('show'); hintOff = performance.now() + ms; };

  // --- use a tool on the world
  let lastDab = 0;
  function use(p, now) {
    const t = TOOLS[tool]; if (!p || !t || tool === 'tilt') return;
    if (t.drag && now - lastDab < 110) return; lastDab = now;
    const list = h.sim.actions(), a = list.find((x) => x.id === tool);
    if (a && !a.ready) { whisper(`${fmt(a.cost)} pollen needed. It gathers while things bloom`, 2200); return; }
    if (h.act(tool, { x: p.x, y: p.y })) view.touched(tool, p.cell, h.sim.state.packet ?? firstKind());
    else whisper({ sow: 'nothing roots in water or ice', wake: 'no mountain here is ready to wake', herd: 'they cannot graze the sea', acorn: 'no tree grows here', moth: 'the sky is full of moths', whale: 'the sea holds enough whales' }[tool] ?? 'not here', 2200);
    buildTray();
  }

  // One drag is one act: the lean is previewed, and paid for on release.
  const leanBy = (by) => clamp(h.sim.state.lean + by, -0.33, 0.33), degrees = (lean) => `${Math.round(((h.sim.state.tilt + lean) * 180) / Math.PI)}°`;
  function leanAxis(by) {
    if (Math.abs(by) < 0.02) return;
    const a = h.sim.actions().find((x) => x.id === 'tilt');
    if (Math.abs(leanBy(by) - h.sim.state.lean) < 0.01) whisper('it will lean no further', 2200);
    else if (!a?.ready) whisper(`${fmt(a?.cost ?? 0)} pollen needed. It gathers while things bloom`, 2200);
    else if (h.act('tilt', { by })) whisper(`the axis leans ${degrees(h.sim.state.lean)}`, 2500);
    buildTray();
  }

  // --- pointer
  const touches = new Map(); let drag = null, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (drag) drag.moved = 99; return; }
    const p = view.pick(e.clientX, e.clientY), t = tool && TOOLS[tool];
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), at: performance.now(), moved: 0, brush: !!(t?.drag && p && e.button === 0), tilt: tool === 'tilt' && e.button === 0, by: 0 };
    view.cam.held = true; view.cam.vLon = view.cam.vLat = 0;
    if (drag.brush) use(p, performance.now());
  });
  canvas.addEventListener('pointermove', (e) => {
    cursor = { x: e.clientX, y: e.clientY, type: e.pointerType };
    if (!touches.has(e.pointerId)) return;
    const was = touches.get(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); view.zoom((d - pinch) / 420); pinch = d; view.turn((e.clientX - was.x) / 2, (e.clientY - was.y) / 2, 0); return; }
    if (!drag) return;
    const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.hypot(dx, dy);
    if (drag.brush) use(view.pick(e.clientX, e.clientY), now);
    else if (drag.tilt) { drag.by = clamp(drag.by + dx / 700, -0.2, 0.2); whisper(`let go to lean the axis to ${degrees(leanBy(-drag.by))}`, 2500); }
    else if (drag.moved > 5) { view.turn(dx, dy, Math.max(0.004, (now - drag.t) / 1000)); if (drag.moved > 30) close(); }
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
  });
  const up = (e) => {
    touches.delete(e.pointerId);
    if (!touches.size) view.cam.held = false;
    if (!drag || touches.size) { if (!touches.size) drag = null; return; }
    const now = performance.now(); if (now - drag.t > 80) view.cam.vLon = view.cam.vLat = 0;
    if (drag.moved < 8 && now - drag.at < 500 && !drag.brush && !drag.tilt && e.type === 'pointerup') { const p = view.pick(e.clientX, e.clientY); if (tool && !TOOLS[tool].drag) use(p, now + 1e4); else p ? inspect(p, e.clientX, e.clientY) : (close(), choose(null)); }
    if (drag.tilt && e.type === 'pointerup') leanAxis(-drag.by);
    drag = null; lastDab = 0;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => (cursor = null));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom(-clamp(e.deltaY, -80, 80) * 0.0022); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { const p = view.pick(e.clientX, e.clientY); if (p && !tool) { view.face(p.cell); view.zoom(view.cam.zoomTo > 0.5 ? -1 : 0.62); } });
  canvas.style.cursor = 'grab';

  // --- the tag tied to whatever you touched
  function inspect(p, x, y) {
    tagAt = { cell: p.cell, x: p.x, y: p.y, next: 0, sx: x, sy: y }; tag.hidden = false; fillTag();
  }
  const close = () => { tag.hidden = true; tagAt = null; };
  function fillTag() {
    const o = h.sim.look(tagAt.x, tagAt.y), deg = `${Math.abs(o.lat)}° ${o.lat < 0 ? 'S' : 'N'}`, T = Math.round(o.temp);
    let no = '', name = '', by = '', body = '', act = '';
    if (o.volcano) {
      name = `Mount ${o.place}`; no = 'mountain'; const v = o.volcano;
      body = v.on ? 'In full voice: ash on the wind, carbon in the air.' : v.p > 1 ? 'Swollen and restless. It will speak soon.' : v.p > 0.35 ? 'Smoking. Something is gathering under it.' : 'Spent. Rain is wearing it down.';
    } else if (!o.land) {
      name = o.ice > 0.1 ? 'Pack ice' : `Sea of ${o.place}`; no = o.ice > 0.1 ? 'ice' : 'open water';
      body = o.ice > 0.1 ? 'It throws the sun back, and so keeps itself cold.' : o.cover > 0.25 ? `Plankton in full bloom, making cloud overhead. ${o.herd > 0.06 ? 'The krill are catching up.' : 'The krill have not noticed yet.'}` : o.soil < 0.25 ? 'Clear and hungry. Little rises from below.' : 'Clear water with food in it. A warm spell would set it off.';
    } else if (o.ice > 0.12) { name = o.ice > 0.6 ? 'Ice sheet' : 'Lying snow'; no = 'ice'; body = o.temp > 0 ? 'Melting. The ground beneath is freshly milled and rich.' : 'Growing. It grinds the rock below into new soil.'; if (o.lineage) body += ` ${o.lineage.name} waits under it.`; }
    else if (o.fire) { name = 'Wildfire'; no = 'fire'; body = 'Dry wood burning. The ash will feed what comes next.'; }
    else if (o.lineage) {
      const l = o.lineage, hot = l.leaf - l.w, st = [];
      name = l.name; no = l.no ? `sheet ${l.no}` : 'not yet pressed'; by = l.pn ? `${l.x ? 'a cross of' : 'sprung from'} ${l.pn}` : 'came on the wind';
      if (o.rot > 0) st.push('Dying of a blight that knows its kind.'); else if (o.rot < -0.2) st.push('Survivors of a blight, immune for now.');
      if (hot > 8) st.push(`Too hot by ${Math.round(hot)}°.${l.a < 0.4 ? ' Its dark petals make it worse.' : ''}`); else if (hot < -8) st.push(`Too cold by ${Math.round(-hot)}°.${l.a > 0.5 ? ' Its pale petals throw away what sun there is.' : ''}`);
      if (o.wet < 0.12) st.push('Thirsty.'); if (o.soil < 0.2) st.push('The soil is nearly spent.'); if (o.herd > 0.12) st.push('Being eaten faster than it grows.');
      if (l.share > 0.2 && o.rot <= 0) st.push(`It holds ${Math.round(l.share * 100)}% of all land. Blight likes that.`);
      if (!st.length) st.push(o.cover > 0.6 ? 'Thriving.' : 'Spreading into open ground.');
      body = st.slice(0, 3).join(' '); act = 'take its seed';
      if (o.wood > 0.35) by += o.wood > 0.7 ? ', under old trees' : ', among young trees';
    } else { name = o.wet < 0.12 ? 'Desert' : 'Bare ground'; no = 'ground'; body = o.rot < -0.1 ? 'Emptied by blight.' : o.wet < 0.12 ? 'The air sinks here and brings no rain.' : 'Open to the first seed that lands.'; }
    const html = `<div class="no"><span>${no}</span><span>${o.place} ${deg}</span></div><h3>${name}</h3>${by ? `<div class="ty">${by}</div>` : ''}<p>${body}</p><p class="ty">${T}° · ${o.land ? `${o.wet > 0.5 ? 'wet' : o.wet > 0.2 ? 'damp' : 'dry'} · ` : ''}${o.cloud > 0.42 ? 'overcast' : o.cloud > 0.22 ? 'some cloud' : 'clear'}${o.land && o.herd > 0.03 ? ' · grazers' : ''}</p>${act ? `<button>${act}</button>` : ''}`;
    if (tag.dataset.h !== html) { tag.dataset.h = html; tag.innerHTML = html; const b = $('button', tag); if (b) b.onclick = () => { if (h.act('gather', { x: tagAt.x, y: tagAt.y })) { close(); choose('sow'); } }; }
  }
  function placeTag() {
    if (!tagAt) return; view.cam.idle = 0;
    const now = performance.now(); if (now > tagAt.next) { fillTag(); tagAt.next = now + 700; }
    const p = view.project(tagAt.cell); if (!p.front) return close();
    const w = tag.offsetWidth, H = tag.offsetHeight, W = innerWidth, right = p.x < W * 0.55, x = clamp(right ? p.x + 60 : p.x - w - 60, 10, W - w - 10), y = clamp(p.y - H - 22, 12, innerHeight - H - 150);
    tag.style.left = `${x}px`; tag.style.top = `${y}px`;
    octx.strokeStyle = 'rgba(38,50,47,.7)'; octx.lineWidth = 1; octx.beginPath(); octx.moveTo(p.x, p.y); octx.quadraticCurveTo((p.x + x + w / 2) / 2, p.y + 6, clamp(p.x, x + 14, x + w - 14), clamp(p.y, y, y + H + 4)); octx.stroke();
    octx.fillStyle = INK; octx.beginPath(); octx.arc(p.x, p.y, 2.6, 0, 7); octx.fill();
  }

  // --- moments
  const GIVEN = {
    herd: 'A woolly herd comes down to graze.', acorn: 'Acorns. Forests hold rain, and burn.', wake: 'You may wake a mountain once it smokes.', whale: 'Whales. Where they feed, the sea is fed.', comet: 'Ice from above, wherever you point.',
    moth: 'Lantern moths. They carry seed across the sea, and cross it.', tilt: 'The axis is yours to lean.', glass: 'A burning glass, to melt or to scorch.', moon: 'A moon. Its tide stirs up the sea below it.', ring: 'A ring. It lays a shadow on the winter side.',
  };
  const SAY = {
    eruption: (e) => `${e.woken ? 'You woke Mount' : 'Mount'} ${e.place}${e.woken ? '' : ' erupts'}. Carbon pours out.`, island: (e) => `A new island, ${e.place}, breaks the water.`, pressed: (e) => `<i>${e.name}</i> takes hold in ${e.place}. Sheet ${e.no}.`, extinct: (e) => `The last <i>${e.name}</i> is gone.`,
    blight: (e) => `Blight in the <i>${e.name}</i> of ${e.place}.`, glacial: () => 'The ice is coming down from the poles.', thaw: () => 'The ice lets go.', hothouse: () => 'A greenhouse summer. Pale flowers have the advantage.', landbridge: () => 'The sea has fallen. There is a way across on foot.',
    seabloom: () => 'The sea is in flower, and clouds follow.', highbloom: () => 'The whole world is in flower.', famine: () => 'A lean year. Little is in flower.', wildfire: (e) => `Wildfire has crossed ${e.place}.`, hybrid: (e) => `The moths have made a cross: <i>${e.name}</i>.`, comet: (e) => `Ice falls on ${e.place}.`, unlock: (e) => GIVEN[e.id],
  };
  const RANK = { unlock: 9, glacial: 8, thaw: 8, hothouse: 7, landbridge: 7, island: 6, eruption: 5, wildfire: 5, hybrid: 4, seabloom: 4, comet: 3, highbloom: 4, famine: 4, extinct: 2, blight: 2, pressed: 3 };
  let quiet = 0;
  function note(e) {
    const now = performance.now(); if (!SAY[e.type] || (e.type === 'famine' && h.sim.state.t < 3600) || (now < quiet && (RANK[e.type] ?? 0) < 5)) return; quiet = now + 2600;
    const b = el('button', '', SAY[e.type](e)); if (e.c >= 0) b.onclick = () => view.face(e.c); notes.append(b);
    while (notes.children.length > 3) notes.firstChild.remove();
    setTimeout(() => b.classList.add('gone'), 9000); setTimeout(() => b.remove(), 10300);
  }

  // --- the balance: a twig with everything that pushes on the warmth, turning as the world warms or cools
  const bal = $('#balance'), bcan = $('canvas', bal), bcap = $('p', bal); let bctx, bw, bh, lastT = null, trend = 0, lean = 0, charms = [], pointed = null;
  function balance(dt, time) {
    const s = h.sim.state, b = s.budget, T = s.stat.temperature; if (T === undefined || b.glare === undefined) return;
    if (lastT === null) lastT = T;
    if (h.speed > 0 && dt > 0) { trend += (((T - lastT) / dt / h.speed) * 60 - trend) * Math.min(1, dt * 0.25); lastT = T; }
    lean += (clamp(trend / 4, -1, 1) * 0.2 - lean) * Math.min(1, dt * 1.5);
    const x = bctx, k = bw / 236, L = 92 * k, px = bw / 2, py = 46 * k; x.clearRect(0, 0, bw, bh);
    x.strokeStyle = 'rgba(38,50,47,.6)'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(px, -2); x.lineTo(px, py); x.stroke();
    x.save(); x.translate(px, py); x.rotate(lean); x.lineCap = 'round'; x.strokeStyle = '#5b4a35'; x.lineWidth = 3 * k; x.beginPath(); x.moveTo(-L, 3); x.bezierCurveTo(-L * 0.4, -4, L * 0.3, 4, L, -2); x.stroke(); x.lineWidth = 1.5 * k; x.beginPath(); x.moveTo(L * 0.5, 0); x.lineTo(L * 0.66, -11 * k); x.moveTo(-L * 0.62, 0); x.lineTo(-L * 0.76, -9 * k); x.stroke();
    for (const [lx, ly, a] of [[L * 0.66, -11 * k, 0.6], [-L * 0.76, -9 * k, -0.7], [L, -2, 1.3]]) { x.save(); x.translate(lx, ly); x.rotate(a); x.fillStyle = '#7f8f5c'; x.beginPath(); x.ellipse(0, -6 * k, 2.6 * k, 6.5 * k, 0, 0, 7); x.fill(); x.restore(); }
    x.restore();
    const want = { glare: b.glare, cloud: b.cloud, pale: b.pale, haze: b.haze, carbon: b.carbon, star: b.star, dark: b.dark }, dom = domKinds();
    const sides = [[], []]; for (const id in want) { const c = (charms[id] ??= { v: 0 }); c.v += (want[id] - c.v) * Math.min(1, dt * 1.2); if (Math.abs(c.v) > 0.5) sides[c.v > 0 ? 1 : 0].push([id, c.v]); }
    const list = [];
    sides.forEach((side, si) => side.forEach(([id, v], i) => {
      const n = side.length, u = (si ? 1 : -1) * L * (n === 1 ? 0.62 : 0.2 + (0.76 * i) / (n - 1)), hx = px + Math.cos(lean) * u, hy = py + Math.sin(lean) * u + 1, len = [[36, 78, 50, 86, 42], [44, 74, 34, 62, 80]][si][i % 5] * k, sw = Math.sin(time * 1.1 + i * 2 + si) * 0.045 - lean * 0.3, r = clamp(5 + 8.5 * Math.sqrt(Math.abs(v) / CHARMS[id][2]), 5, 19) * k, ex = hx + Math.sin(sw) * len, ey = hy + Math.cos(sw) * len;
      x.strokeStyle = 'rgba(38,50,47,.55)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(hx, hy); x.lineTo(ex, ey - r * 0.6); x.stroke();
      x.save(); x.translate(ex, ey); if (id === 'pale' || id === 'dark') { const l = dom[id]; if (l) bloom(x, l, 0, 0, r * 1.08, { turn: sw * 2 }); } else { x.scale(r, r); if (id === 'star' && v < 0) x.globalAlpha = 0.5; CHARM[id](x); } x.restore();
      list.push({ id, v, x: ex, y: ey, r });
    }));
    x.font = `italic ${13 * k}px Fell`; x.fillStyle = 'rgba(38,50,47,.62)'; x.textAlign = 'left'; x.fillText('cools', px - L - 12 * k, 15 * k); x.textAlign = 'right'; x.fillText('warms', px + L + 12 * k, 15 * k);
    bal.list = list;
    const hit = pointed && list.find((c) => c.id === pointed), txt = hit ? `${(hit.v < 0 && WANING[hit.id] ? WANING : CHARMS)[hit.id].slice(0, 2).join(' ')}, ${hit.v > 0 ? '+' : '−'}${Math.abs(hit.v).toFixed(0)} W/m²` : `${T.toFixed(1)}°, ${trend > 0.35 ? 'warming' : trend < -0.35 ? 'cooling' : 'holding steady'}`;
    if (bcap.textContent !== txt) bcap.textContent = txt;
  }
  let domAt = 0, dom = {}; function domKinds() { const now = performance.now(); if (now > domAt) { domAt = now + 5000; const L = h.sim.state.L.filter((l) => l && l.n > 3); dom = { pale: L.reduce((a, b) => ((b.a - 0.3) * b.n > ((a?.a ?? 0) - 0.3) * (a?.n ?? 0) ? b : a), L[0]), dark: L.reduce((a, b) => ((0.3 - b.a) * b.n > (0.3 - (a?.a ?? 1)) * (a?.n ?? 1) ? b : a), L[0]) }; } return dom; }
  const point = (e) => { const r = bcan.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 26; for (const c of bal.list ?? []) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; b = c.id; } } pointed = b; };
  bal.addEventListener('pointermove', point); bal.addEventListener('pointerdown', point); bal.addEventListener('pointerleave', () => (pointed = null));

  // --- the record: latitude against time
  const rib = $('#ribbon'), rcan = $('canvas', rib), rspan = $('span', rib); let drawn = -1, rw = 0;
  function ribbon() {
    const s = h.sim.state; if (s.rec === drawn && rw === rib.clientWidth) return; drawn = s.rec; rw = rib.clientWidth;
    const rec = h.sim.world.record, n = Math.min(s.rec, REC.cols), H = REC.bands, hh = rib.clientHeight, x = fit(rcan, rw, hh), cw = rw / REC.cols, bh = (hh - 5) / H, memo = {};
    const dye = (o) => (memo[rec[o] * 256 + rec[o + 1]] ??= (() => { const p = petal({ a: rec[o + 1] / 255, hue: rec[o] / 255 }); return css(oklch(p.L, p.C, (p.h * Math.PI) / 180)); })());
    for (let i = n - 1; i >= 0; i--) {
      const at = ((s.rec - 1 - i) % REC.cols) * H; x.globalAlpha = clamp((n - i) / 14, 0, 1);
      for (let b = 0; b < H; b++) {
        const o = (at + b) * 3, v = rec[o + 2], ice = (v >> 4) / 15, cov = (v & 15) / 15, px = rw - (i + 1) * cw, py = 2 + b * bh;
        x.fillStyle = 'rgba(52,92,98,.30)'; x.fillRect(px, py + bh * 0.42, cw + 0.4, bh * 0.16);
        if (rec[o + 1] && ice < 0.6) { const t = bh * (0.28 + 0.72 * Math.min(1, cov * 1.5)); x.fillStyle = dye(o); x.fillRect(px, py + (bh - t) / 2, cw + 0.4, t); }
        if (ice > 0.15) { const t = bh * Math.min(1, ice * 1.3); x.fillStyle = '#fbfdfc'; x.fillRect(px, py + (bh - t) / 2, cw + 0.4, t); }
      }
    }
    x.globalAlpha = 1;
  }
  rib.addEventListener('pointermove', (e) => { const f = 1 - e.clientX / rw, t = h.sim.state.t / 4 - f * REC.cols * REC.every; rspan.style.opacity = t > 0 ? 1 : 0; rspan.style.left = `${clamp(e.clientX, 60, rw - 60)}px`; rspan.textContent = `year ${Math.floor(t / YEAR)}`; });
  rib.addEventListener('pointerleave', () => (rspan.style.opacity = 0));

  // --- herbarium
  const herb = $('#herbarium'), sheets = $('.sheets', herb), plate = $('.plate', herb), book = $('#book');
  const year = (t) => Math.floor(t / YEAR);
  function drawSheet(c, l, w, H) {
    const x = fit(c, w, H); paper(x, w, H, [246, 238, 219], l.uid); x.save(); x.translate(w * 0.06, 0); specimen(x, l, w * 0.88, H * 0.8); x.restore();
    const lh = H * 0.2, ly = H - lh - w * 0.05, lw = w * 0.9; x.fillStyle = '#fbf6e8'; x.fillRect(w * 0.05, ly, lw, lh); x.strokeStyle = 'rgba(38,50,47,.4)'; x.lineWidth = w * 0.004; x.strokeRect(w * 0.05 + 2, ly + 2, lw - 4, lh - 4);
    const u = w / 146; x.fillStyle = INK; x.textAlign = 'center'; let fs = 12.5 * u; x.font = `italic ${fs}px Fell`; const nm = latin(l); while (x.measureText(nm).width > lw - 12 * u && fs > 5) { fs *= 0.95; x.font = `italic ${fs}px Fell`; } x.fillText(nm, w / 2, ly + lh * 0.42);
    x.font = `${6.6 * u}px Typed`; x.fillStyle = 'rgba(38,50,47,.75)'; x.fillText(`${l.place} ${Math.abs(l.lat)}°${l.lat < 0 ? 'S' : 'N'} · yr ${year(l.at)}`, w / 2, ly + lh * 0.72); x.textAlign = 'right'; x.fillText(`${l.no}`, w * 0.95, 11 * u);
    if (l.died) { x.textAlign = 'left'; x.fillStyle = 'rgba(150,50,34,.8)'; x.fillText('extinct', w * 0.06, 11 * u); }
  }
  let shown = 0;
  function openBook() {
    close(); herb.hidden = false; plate.hidden = true; sheets.textContent = ''; const s = h.sim.state, list = s.sheets.slice().reverse(), alive = s.sheets.filter((x) => !x.died).length;
    $('.sub', herb).textContent = `${s.pressed} lineage${s.pressed === 1 ? ' has' : 's have'} taken hold since the first day. ${alive} still grow${alive === 1 ? 's' : ''} somewhere.`;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); const c = $('canvas', e.target); drawSheet(c, e.target.sheet, c.clientWidth, c.clientWidth * (200 / 146)); } }), { root: $('.shelf', herb), rootMargin: '300px' });
    for (const l of list) { const b = el('button', 'sheet'); b.sheet = l; b.append(el('canvas')); b.onclick = () => openPlate(l); sheets.append(b); io.observe(b); }
  }
  function openPlate(l) {
    plate.hidden = false; plate.textContent = ''; const H = Math.min(innerHeight * 0.88, innerWidth * 1.2), w = H * 0.73, d = el('div'), c = el('canvas'); c.style.width = `${w}px`; c.style.height = `${H}px`; d.append(c); plate.append(d); const x = fit(c, w, H);
    paper(x, w, H, [246, 238, 219], l.uid); x.save(); x.translate(w * 0.05, H * 0.01); specimen(x, l, w * 0.9, H * 0.72); x.restore();
    const u = w / 440, ly = H * 0.755; x.fillStyle = '#fbf6e8'; x.fillRect(w * 0.07, ly, w * 0.86, H * 0.205); x.strokeStyle = 'rgba(38,50,47,.45)'; x.lineWidth = 1; x.strokeRect(w * 0.07 + 4, ly + 4, w * 0.86 - 8, H * 0.205 - 8);
    x.fillStyle = INK; x.font = `italic ${27 * u}px Fell`; x.fillText(latin(l), w * 0.105, ly + 37 * u); x.font = `${11.5 * u}px Typed`; x.fillStyle = 'rgba(38,50,47,.85)';
    const tone = l.a > 0.6 ? 'pale, throws light back' : l.a > 0.36 ? 'middling in tone' : 'dark, drinks light', home = l.w < 12 ? 'cold ground' : l.w > 20 ? 'heat' : 'mild air', wet = l.d > 0.6 ? 'wet' : l.d < 0.3 ? 'dry' : 'damp';
    [`sheet ${l.no}. ${l.place}, ${Math.abs(l.lat)}°${l.lat < 0 ? 'S' : 'N'}, year ${year(l.at)}`, l.pn ? `${l.x ? 'cross with' : 'from'} ${l.pn}` : 'parent unknown, came on the wind', `${tone}; likes ${home}, ${wet} soil`, l.died ? `last seen year ${year(l.died)}; at its height held ${l.peak} fields` : 'still growing'].forEach((t, i) => x.fillText(t, w * 0.105, ly + (59 + i * 17) * u));
    const b = el('button', '', 'take its seed'); b.style.cssText = `right:${w * 0.105}px;top:${ly + 17 * u}px;font-size:${16 * u}px`; b.onclick = (e) => { e.stopPropagation(); if (h.act('gather', { sheet: l.no })) { herb.hidden = true; trayKey = ''; choose('sow'); } }; d.append(b); plate.onclick = () => (plate.hidden = true); d.onclick = (e) => e.stopPropagation();
  }
  book.onclick = openBook; $('.close', herb).onclick = () => (herb.hidden = true);
  function bookFace() { const s = h.sim.state; if (s.pressed === shown) return; shown = s.pressed; book.style.visibility = shown ? '' : 'hidden'; const l = s.sheets[s.sheets.length - 1], c = $('canvas', book); if (l) { const x = fit(c, c.clientWidth, c.clientHeight); paper(x, c.clientWidth, c.clientHeight, [246, 238, 219], l.uid); specimen(x, l, c.clientWidth, c.clientHeight); } $('span', book).textContent = `Herbarium, ${s.pressed} sheet${s.pressed === 1 ? '' : 's'}`; }

  // --- pace, keys, title
  const pace = $('#pace'), SP = [[0, '‖'], [1, '1×'], [4, '4×'], [16, '16×']]; let resume = 1;
  const setSpeed = (v) => { if (v) resume = v; h.setSpeed(v); [...pace.children].forEach((b, i) => b.classList.toggle('on', SP[i][0] === h.speed)); };
  for (const [v, t] of SP) { const b = el('button', '', t); b.onclick = () => setSpeed(v); pace.append(b); } setSpeed(h.speed);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    if (e.code === 'Space') { e.preventDefault(); setSpeed(h.speed ? 0 : resume); } else if (e.key === '1' || e.key === '2' || e.key === '3') setSpeed(SP[+e.key][0]);
    else if (e.key === 'h' || e.key === 'H') { hidden = !hidden; $('#ui').classList.toggle('off', hidden); if (hidden) close(); } else if (e.key === 'b' || e.key === 'B') herb.hidden ? openBook() : (herb.hidden = true); else if (e.key === 'Escape') { if (!plate.hidden) plate.hidden = true; else if (!herb.hidden) herb.hidden = true; else choose(null); }
  });
  const when = $('#when'), pollen = $('#pollen');
  const season = (t) => { const p = (t / YEAR) % 1; return p < 0.25 ? 'spring' : p < 0.5 ? 'summer' : p < 0.75 ? 'autumn' : 'winter'; };

  const away = $('#away'); let gone = null;
  function catchup() {
    if (h.catchup && !gone) gone = { y: year(h.sim.state.t / 4), p: h.sim.state.pressed, total: h.catchup.total };
    if (h.catchup) { away.hidden = false; away.innerHTML = `<div>the years go by<small>year ${year(h.sim.state.t / 4)}</small></div>`; }
    else if (gone) { const s = h.sim.state, n = s.pressed - gone.p; away.hidden = false; away.innerHTML = `<div>${year(s.t / 4) - gone.y} years passed<small>${n} new sheet${n === 1 ? '' : 's'} in the herbarium</small></div>`; gone = null; setTimeout(() => (away.hidden = true), 5000); }
  }

  function resize() { octx = fit(over, innerWidth, innerHeight); bw = bcan.clientWidth; bh = bcan.clientHeight; bctx = fit(bcan, bw, bh); drawn = -1; trayKey = ''; shown = -1; }
  addEventListener('resize', resize); resize();
  document.fonts?.ready.then(() => { shown = -1; });

  let slow = 0, greeted = 0;
  return {
    events(list) { for (const e of list.sort((a, b) => (RANK[b.type] ?? 0) - (RANK[a.type] ?? 0))) { note(e); view.moment(e); } },
    frame(dt) {
      const now = performance.now(), s = h.sim.state; catchup();
      octx.clearRect(0, 0, innerWidth, innerHeight);
      if (hidden) return;
      balance(dt, now / 1000);
      if ((slow -= dt) < 0) { slow = 0.25; buildTray(); ribbon(); bookFace(); const t = s.t / 4; when.textContent = `year ${year(t)}, ${season(t)} in the north`; pollen.innerHTML = `<b>${fmt(s.pollen)}</b> pollen, ${((s.income ?? 0) * 60).toFixed(0)} a minute`; }
      if (hintOff && now > hintOff) { hint.classList.remove('show'); hintOff = 0; }
      if (h.ready && s.t < 2400 && !s.owned.length) {
        if (greeted === 0) { greeted = 1; whisper('turn it, or tap anything', 7000); }
        else if (greeted === 1 && s.t > 90 && s.pollen >= 14 && !tool && !tagAt) { greeted = 2; whisper('blossoms give pollen. Spend it on seed, down here', 8000); }
        else if (greeted === 2 && s.pollen >= 45 && !tool && !tagAt) { greeted = 3; whisper('something new can be yours', 8000); }
      }
      placeTag();
      if (tool && cursor && cursor.type !== 'touch' && herb.hidden) {
        const t = TOOLS[tool];
        if (tool === 'tilt') { const a = view.axis(drag?.tilt ? drag.by : 0); octx.strokeStyle = 'rgba(38,50,47,.75)'; octx.lineWidth = 1.4; octx.beginPath(); octx.moveTo(a[0].x, a[0].y); octx.lineTo(a[1].x, a[1].y); octx.moveTo(a[2].x, a[2].y); octx.lineTo(a[3].x, a[3].y); octx.stroke(); octx.fillStyle = INK; for (const q of [a[0], a[3]]) { octx.beginPath(); octx.arc(q.x, q.y, 4, 0, 7); octx.fill(); } }
        else { const p = view.pick(cursor.x, cursor.y); if (p) { const ring = view.circle(p, t.brush); octx.beginPath(); ring.forEach((q, i) => (i ? octx.lineTo(q.x, q.y) : octx.moveTo(q.x, q.y))); octx.closePath(); octx.strokeStyle = 'rgba(255,250,236,.95)'; octx.lineWidth = 2.6; octx.stroke(); octx.strokeStyle = 'rgba(38,50,47,.8)'; octx.lineWidth = 1; octx.setLineDash([4, 4]); octx.stroke(); octx.setLineDash([]); } }
      }
    },
    choose, inspect, openBook,
  };
}
