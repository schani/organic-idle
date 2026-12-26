// What is worth looking at just now, and from where.
const N = 256, toward = (a, b) => { const d = (((b - a) % N) + N) % N; return d > N / 2 ? d - N : d; };
const pick = (a) => a[Math.floor(Math.random() * a.length)], some = (a, b) => a + (b - a) * Math.random(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const GOODS = ['Salt', 'Dates', 'Cloth', 'Copper'];

export function makeScenes(h, view) {
  let last = [], news = [];
  const H = (x, z) => view.land.height(x, z), sun = () => { const s = view.U.uKeyDir.value; return Math.atan2(s.z, s.x); };

  // How good a picture is: the subject clear of dunes, the light from the side or behind it, a horizon in the upper third, something beyond.
  function judge(p, yaw, tilt, dist, s) {
    const c = Math.cos(yaw), n = Math.sin(yaw), y0 = H(p.x, p.z) + 0.45, cy = Math.max(y0 + Math.sin(tilt) * dist, 0), cx = p.x - c * Math.cos(tilt) * dist, cz = p.z - n * Math.cos(tilt) * dist; let v = 0;
    if (H(cx, cz) > cy - 0.6) return -9;
    for (let i = 1; i < 10; i++) { const t = i / 10, over = H(cx + (p.x - cx) * t, cz + (p.z - cz) * t) - (cy + (y0 - cy) * t); if (over > -0.12 * (1 - t) * 4) v -= 0.5 + Math.min(2, over + 0.5); }
    const off = Math.abs(((yaw - sun() + 9.42478) % 6.28319) - 3.14159); v += off < 0.35 ? 0.1 : off < 1.7 ? 1 : off < 2.4 ? 0.35 : -0.5; // 0 looks into the light
    let sky = -9, rise = 0; for (let d = 6; d < 130; d *= 1.35) { const e = (H(p.x + c * d, p.z + n * d) - cy) / (d + dist); if (e > sky) { if (sky > -8) rise += Math.min(0.2, e - sky); sky = e; } }
    const up = sky + tilt; v += 1 - 3.2 * Math.abs(up - 0.2); v += Math.min(1, rise * 2.2);
    for (const t of [...s.towns, ...s.caravans]) { const X = toward(p.x, t.x), Z = toward(p.z, t.y), a = X * c + Z * n, b = Math.abs(-X * n + Z * c); if (a > 8 && a < 90 && b < a * 0.4) v += t.n ? 0.12 : 0.35; }
    return v;
  }
  function frame(p, tilt, dist, keep) { // the best of a ring of views
    const s = h.sim.state; let best = null, top = -1e9;
    for (let k = 0; k < 24; k++) { const yaw = (keep ?? Math.random() * 6.283) + (k * 6.28319) / 24, t = some(...tilt), d = some(...dist), v = judge(p, yaw, t, d, s) + 0.35 * Math.random(); if (v > top) { top = v; best = { yaw, tilt: t, dist: d }; } }
    return { eye: best, worth: top };
  }
  const shot = (p, tilt, dist, more) => { const f = frame(p, tilt, dist); return { ...p, ...f, secs: 24, yaw: some(0.010, 0.024) * pick([-1, 1]), tilt: 0, zoom: -0.003, ...more }; };
  const mid = (t) => ({ x: t.x + 0.5, z: t.y + 0.5 }), string = (c) => { const at = () => { const q = view.things.strings.get(c.id); return q && { x: q.x, z: q.z }; }; return at() ? { ...at(), at } : null; };
  const line = (c) => (c.kind === 'folk' ? `People of ${c.homeName}, looking for water.` : c.kind === 'dig' ? `Diggers, on their way to ${c.to.name}.` : c.load > 0 ? `${GOODS[c.good]} for ${c.to.name}.` : `Going home to ${c.to.name}, unladen.`);
  const follow = (c, say) => { const p = string(c); return p && shot(p, [0.1, 0.3], [6, 12], { at: p.at, say: say ?? line(c), of: c }); };

  const kinds = {
    caravan: (s) => { const c = pick(s.caravans.filter((c) => c.n > 5 && c.rest === 0 && c.path.length - c.k > 7)); return c && follow(c); },
    road: (s) => { const c = pick(s.caravans.filter((c) => c.n > 5 && c.rest === 0)); return c && shot({ x: c.x, z: c.y }, [0.2, 0.42], [22, 40], { say: line(c), yaw: some(-0.01, 0.01), zoom: 0.003 }); },
    town: (s) => { const t = pick(s.towns.filter((t) => t.pop > 70)); return t && shot(mid(t), [0.14, 0.4], [10, 21], { say: `${t.name}, ${Math.round(t.pop)} people.` }); },
    crest: () => { let best = null; for (let k = 0; k < 5; k++) { const v = shot(crest(), [0.08, 0.3], [9, 30], { zoom: 0.005, say: '' }); if (!best || v.worth > best.worth) best = v; } return best; },
    wide: (s) => { const t = pick(s.towns); return t && shot(mid(t), [0.32, 0.6], [55, 95], { say: '', yaw: some(0.005, 0.010) * pick([-1, 1]), secs: 28 }); },
    ruin: (s) => { const r = pick(s.ruins.filter((r) => r.kind === 'town' && !r.hidden && r.load < 1.2)); return r && shot(mid(r), [0.12, 0.3], [8, 16], { say: `${r.name}, empty these ${Math.round((s.t - r.lost) / 60)} years.` }); },
    camp: (s) => { const b = pick(s.bands.filter((b) => !b.moving)); return b && shot({ x: b.x, z: b.y }, [0.1, 0.25], [7, 12], { say: `Herders, with ${Math.round(b.herd)} goats.` }); },
    dig: (s) => { const c = pick(s.caravans.filter((c) => c.digging)); return c && shot({ x: c.x, z: c.y }, [0.2, 0.35], [9, 14], { say: `Diggers from ${c.homeName} at ${c.to.name}.` }); },
    peril: (s) => { const t = s.towns.slice().sort((a, b) => b.load - a.load)[0]; return t?.load > 0.45 && shot(mid(t), [0.16, 0.34], [10, 17], { say: `${t.name}. The sand is over the thresholds.` }); },
    crew: (s) => { const c = pick(s.crews); return c && shot({ x: c.x + c.dx / 2, z: c.y + c.dy / 2 }, [0.2, 0.4], [12, 18], { say: 'Men with baskets, against the wind.' }); },
    lake: (s) => { const o = []; for (let k = 0; k < 4096; k += 3) { const x = (k & 63) * 4 + 2, z = (k >> 6) * 4 + 2; if (s.T[k] - s.H[z * N + x] > 0.25) o.push({ x, z }); } const p = pick(o); return p && shot(p, [0.1, 0.3], [16, 34], { say: '' }); },
  };
  function crest() { // climbs from a random point; tall ones likelier
    const h0 = view.land.shown; let b = 0, t = -1; for (let i = 0; i < 24; i++) { const k = (Math.random() * N * N) | 0; if (h0[k] > t) { t = h0[k]; b = k; } }
    for (let k = 0; k < 40; k++) { let m = b; for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const q = (b + d + N * N) % (N * N); if (h0[q] > h0[m]) m = q; } if (m === b) break; b = m; } return { x: (b % N) + 0.5, z: (b / N | 0) + 0.5 };
  }

  // ——— things that happen, in the order one would run to see them
  const RANK = { buried: 6, drowned: 6, moving: 6, arrival: 7, homecoming: 7, return: 5, found: 5, leaving: 5, ask: 5, fever: 4, locusts: 4, storm: 3, lost: 3, rain: 3, relic: 2, founded: 2, moved: 4, forsaken: 4, season: 3 };
  const next = () => {
    const s = h.sim.state, now = performance.now(); news = news.filter((e) => now - e.at < 45000 && !e.shown);
    const e = news.sort((a, b) => RANK[b.type] - RANK[a.type] || b.at - a.at)[0];
    if (e && RANK[e.type] > 2 + Math.random() * 2) {
      e.shown = true; const p = { x: e.x * N, z: e.y * N }, c = ['leaving', 'moving', 'buried', 'forsaken', 'drowned'].includes(e.type) && s.caravans.filter((c) => c.kind === 'folk' && c.k < 6 && Math.hypot(toward(c.x, p.x), toward(c.y, p.z)) < 26)[0];
      const v = e.type === 'season' || e.type === 'storm' ? kinds.wide(s) : e.type === 'locusts' && s.swarm ? shot({ x: s.swarm.x, z: s.swarm.y }, [0.14, 0.3], [18, 28]) : c && Math.random() < 0.6 ? follow(c) : shot(p, e.type === 'ask' ? [0.24, 0.4] : [0.14, 0.32], e.type === 'ask' ? [24, 34] : [10, 18]);
      if (v) { last = [e.type, ...last].slice(0, 3); return { ...v, say: e.text, name: e.type }; }
    }
    const bag = ['caravan', 'caravan', 'town', 'town', 'crest', 'crest', 'road', 'wide', 'ruin', 'camp', 'dig', 'peril', 'crew', 'lake'];
    let best = null; for (let i = 0; i < 24 && (!best || i < 8); i++) { const k = pick(bag); if (last.includes(k)) continue; const v = kinds[k](s); if (v && (!best || v.worth > best.worth)) best = { ...v, name: k }; }
    best ??= { ...kinds.crest(), name: 'crest' }; last = [best.name, ...last].slice(0, 3); return best;
  };
  next.opening = () => { // a town with sand behind it and a caravan near
    const s = h.sim.state, near = (t) => Math.min(40, ...s.caravans.filter((c) => c.n > 5).map((c) => Math.hypot(toward(t.x, c.x), toward(t.y, c.y)))); let best = null;
    for (const t of s.towns) { const v = shot(mid(t), [0.16, 0.28], [14, 19]); v.worth += Math.min(200, t.pop) / 120 - near(t) / 40; if (!best || v.worth > best.worth) best = v; }
    return best ?? kinds.crest();
  };
  next.view = (x, z, dist, high) => frame({ x, z }, high ? [0.55, 0.72] : dist > 28 ? [0.36, 0.5] : [0.24, 0.42], [dist * 0.9, dist * 1.1]).eye;
  next.heard = (ev) => { const at = performance.now(); let stir = false; for (const e of ev) if (RANK[e.type]) { news.push({ ...e, at }); if (RANK[e.type] >= 5) stir = true; } if (news.length > 24) news.splice(0, 12); return stir; };
  return next;
}
