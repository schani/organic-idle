// What the towns ask of you. One matter at a time: a dune on its way to a town, or a road the sand has closed.
import { YEAR, dist, wrap, radius, toward } from './people.js';

export function makeAsks(s, rng, folk, say) {
  // how far off the next dune is, and how many years it needs
  function threat(t, w = { x: s.push.x, y: s.push.y }) {
    const l = Math.hypot(w.x, w.y); if (l < 0.2) return null;
    const c = w.x / l, n = w.y / l, R = radius(t); let first = 0, top = 0;
    for (let d = Math.ceil(R); d < 38; d++) {
      let a = 0; for (const w of [-2, 0, 2]) a += Math.max(0, folk.sandAt(wrap(t.x - c * d - n * w), wrap(t.y - n * d + c * w), 1)) / 3;
      if (a > 1.1 && !first) first = d; if (first && d < first + 10) top = Math.max(top, a);
    }
    const risk = ((2 * R + 1) * 3.4 * l * Math.min(1, top / 3)) / (folk.spade(t) * 7.5); // what the wind brings in a year against what they can carry
    return first ? { wind: w, far: first - R, high: top, risk, years: Math.max(1, Math.round((first - R) / ((3.4 * l) / Math.max(1.5, top)))) } : null;
  }
  // a well that is about to give out
  function thirst() {
    if (!s.charters.includes('rain') && !s.charters.includes('qanat')) return null;
    let best = null, top = 0;
    for (const t of s.towns) { const deep = t.floor - s.T[folk.square(t.x, t.y)], v = t.pop < 60 || deep < folk.brine - 0.9 ? 0 : t.pop * (0.6 + 0.8 * rng.next()); if (v > top) { top = v; best = t; } }
    return best;
  }
  const metres = (v) => Math.round((v * 8) / 10) * 10;
  function look() { find(); if (s.ask) s.ask.worth = worth(); }
  function find() {
    let best = null, top = 0;
    for (const t of s.towns) {
      if (t.pop < 60 || t.under > 0.25) continue; const q = threat(t); if (!q || q.years > 26 || q.risk < 0.3) continue;
      const v = (t.pop ** 0.5) * Math.min(1, q.years / 4) / (4 + q.years) * Math.min(2, q.risk) * (0.6 + 0.8 * rng.next()); if (v > top) { top = v; best = { t, q }; }
    }
    const dry = !best || rng.chance(0.4) ? thirst() : null;
    if (dry) {
      s.ask = { kind: 'well', town: dry.id, name: dry.name, x: dry.x, y: dry.y, since: s.t, due: s.t + 12 * YEAR, help: 0 };
      say('ask', `The well of ${dry.name} is nearly down to the brine. Rain would save it, or a qanat.`, dry.x, dry.y); return;
    }
    if (!best) return; const { t, q } = best;
    s.ask = { kind: 'town', town: t.id, name: t.name, x: t.x, y: t.y, since: s.t, due: s.t + (q.years + 9) * YEAR, first: q.years, years: q.years, far: q.far, high: q.high, wind: q.wind, help: 0 };
    say('ask', `${t.name} sends a rider. A dune stands ${metres(q.far) < 20 ? 'at its doors' : `${metres(q.far)} m off`}, ${q.years < 3 ? 'and has begun to come in' : `and will be there in about ${q.years} years`}.`, t.x, t.y);
  }
  const prize = (a = s.ask) => a?.worth ?? worth(), worth = () => Math.round(16 + 5 * Math.max(0, s.gain));
  const thanks = (t) => { const v = prize(); s.silver += v; s.score += v; s.saved++; say('kept', `${t.name} still stands, and knows who to thank: ${v} silver.`, t.x, t.y); };
  function close(next) { s.ask = null; s.askNext = s.t + next * YEAR; }
  return {
    yearly() {
      const a = s.ask; if (!a) { if (s.t >= s.askNext) look(); return; }
      if (a.kind === 'road') { if (s.t > a.due) close(3); return; }
      const t = s.towns.find((o) => o.id === a.town);
      if (!t) { a.lost = true; return close(5); }
      if (a.kind === 'well') {
        a.deep = t.floor - s.T[folk.square(t.x, t.y)]; if (s.t < a.due && !(a.help && a.deep < folk.brine - 1.3)) return;
        if (a.help && t.water > 0.5) thanks(t); else say('stands', `${t.name} has got through the dry years on its own.`, t.x, t.y);
        return close(3 + rng.int(5));
      }
      const q = threat(t, a.wind); a.far = q?.far ?? 38; a.high = q?.high ?? a.high; a.years = q ? q.years : 99; a.load = t.load;
      if (s.t < a.due && !(a.help && !q && t.under < 0.1 && s.t - a.since > 4 * YEAR)) return;
      if (t.under > 0.25) { a.due += 4 * YEAR; return; }
      if (a.help) thanks(t);
      else say('stands', `The dune has gone by ${t.name}. Its own baskets were enough.`, t.x, t.y);
      close(3 + rng.int(5));
    },
    closed(x, y, a, b) { // a road has moved because of the sand
      if (s.ask || s.t < s.askNext || s.t < (s.roadNext ?? 0)) return;
      s.roadNext = s.t + 16 * YEAR; s.ask = { kind: 'road', a: a.id, b: b.id, name: `${a.name} to ${b.name}`, x, y, since: s.t, due: s.t + 14 * YEAR, help: 0, worth: worth() };
      say('ask', `Sand has closed the road from ${a.name} to ${b.name}. A cairn or a few baskets would bring it back.`, x, y);
    },
    passed(c) { // a caravan on the old line again
      const a = s.ask; if (a?.kind !== 'road' || !a.help || s.t - a.since < YEAR || dist(a, c.x, c.y) > 7) return;
      const v = prize(); s.silver += v; s.score += v; s.saved++; say('open', `Camels on the old road again, ${a.name}. It pays ${v} silver.`, a.x, a.y); close(3 + rng.int(4));
    },
    helped(id, x, y) { const a = s.ask; if (a && (id === 'rain' || id === 'qanat') === (a.kind === 'well') && Math.hypot(toward(a.x, x), toward(a.y, y)) < 24) a.help++; },
    refuse() { if (!s.ask) return false; s.ask.let = true; const t = s.towns.find((o) => o.id === s.ask.town); if (t) t.let = true; close(6); return true; },
  };
}
