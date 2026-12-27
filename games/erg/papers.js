// Two papers of their own: the letter a town sends, and the orders for the Long Road.
import { WORLDS, CUSTOMS, FARE } from './sim.js';
import { RELIC, mark } from './marks.js';
import { num, M } from './describe.js';

const YEAR = 60, el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const put = (e, html) => { if (e.last !== html) { e.innerHTML = html; e.last = html; } };
const ten = (v) => Math.max(10, Math.round((v * M) / 10) * 10);

export function makeLetter(h, view, paper, { arm, armed, tell, select }) {
  const words = el('div'), go = el('button', { className: 'link' }), no = el('button', { className: 'link', textContent: 'Let it go' }), box = paper('ask', words, el('div', { className: 'do' }, go, no));
  let shown = null, near = false; box.classList.add('off');
  const tool = (a) => (a.kind === 'well' ? (h.sim.state.charters.includes('rain') ? 'rain' : 'qanat') : 'clear');
  const verb = { clear: 'Call the baskets', rain: 'Pray for rain', qanat: 'Cut a qanat' };
  go.onclick = () => { const a = h.sim.state.ask; if (!a) return; select(null); if (near) return arm(tool(a)); view.visit(a.x, a.y, a.kind === 'road' ? 24 : 34, true); tell(a.kind === 'town' ? 'The dune comes from upwind. Clear it, plant it, or wall it off.' : a.kind === 'road' ? 'Clear a way through, or raise a cairn to show it.' : 'Send rain, or bring water from wetter ground.', 9); };
  no.onclick = () => { h.act('refuse'); tell('Then the sand may have it. It will keep what it covers.', 6); };
  return {
    box,
    draw() {
      const s = h.sim.state, a = s.ask, t = a && a.kind !== 'road' ? s.towns.find((o) => o.id === a.town) : null, on = a && (a.kind === 'road' || t); box.classList.toggle('off', !on); box.parentNode?.classList.toggle('asked', !!on); if (!on) { shown = null; return; }
      if (shown !== a) { shown = a; box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh'); }
      const e = view.eye, w = (p, q) => Math.abs(((p - q + 384) % 256) - 128); near = Math.hypot(w(e.x, a.x), w(e.z, a.y)) < 26 && e.dist < 90;
      const left = Math.max(0, Math.round((a.due - s.t) / YEAR)), bar = (v) => `<span class="bar"><span style="width:${(Math.min(1, Math.max(0.02, v)) * 100).toFixed(0)}%"></span></span>`; let title, text, v;
      if (a.kind === 'town') { const at = t.under > 0, door = a.far < 1.5; title = `${a.name} is ${at ? 'going under' : 'in danger'}`; text = at ? `Sand has shut ${Math.max(1, Math.round(t.under * 100))} houses in a hundred. At fifty the town is lost.` : a.years > 40 ? 'The dune has turned aside, for now.' : `A dune ${ten(a.high)} m high stands ${door ? 'at its doors' : `${ten(a.far)} m off`}. ${door ? 'The baskets are out.' : a.years < 2 ? 'It is a year away.' : `It will be there in ${Math.min(30, a.years)} years.`}`; v = at ? t.under / 0.5 : 1 - Math.min(1, a.far / 26); }
      else if (a.kind === 'well') { title = `${a.name} is running dry`; text = `The well is ${((a.deep ?? 3) * M).toFixed(0)} m down, and the brine is just below.`; v = (a.deep ?? 3) / 4.6; }
      else { title = 'A road is lost'; text = `Sand lies across the way from ${a.name}. ${left < 2 ? 'Soon' : `In ${left} years`} nobody will remember it.`; v = 1 - left / 14; }
      put(words, `<h3>${title}</h3><p>${text}</p>${bar(v)}<p class="s">${a.help ? 'Your help is on its way.' : `Worth ${num(a.worth ?? 14)} silver to them.`}</p>`);
      const say = near ? verb[tool(a)] : 'Go there'; if (go.textContent !== say) go.textContent = say; go.classList.toggle('on', armed() === tool(a)); box.classList.toggle('helped', !!a.help);
    },
  };
}

export function makeRoad(h, leave) { // the sheet on which the long caravan is ordered
  let to = null, what = null;
  const body = el('div', { className: 'body road' });
  function draw() {
    const s = h.sim.state, ids = Object.keys(WORLDS).filter((k) => k !== s.world); to = ids.includes(to) ? to : ids.find((k) => !s.parked[k]) ?? ids[0];
    const ways = Object.keys(CUSTOMS).filter((k) => s.towns.some((t) => t.customs.includes(k))), best = {}; for (const r of s.relics) if (!best[r.what] || r.years > best[r.what].years) best[r.what] = r;
    const things = Object.values(best).sort((a, b) => b.years - a.years).slice(0, 10), pick = (kind, id) => what?.kind === kind && what.id === id; if (what && !(what.kind === 'custom' ? ways.includes(what.id) : things.some((r) => r.n === what.id))) what = null;
    body.replaceChildren(el('h3', { textContent: 'Where to' }), ...ids.map((k) => { const b = el('button', { className: 'way' + (k === to ? ' on' : ''), innerHTML: `<b>${WORLDS[k].title}</b>${s.parked[k] ? '<i>you have towns there</i>' : ''}<span>${WORLDS[k].desc}</span>` }); b.onclick = () => { to = k; draw(); }; return b; }),
      el('h3', { textContent: 'What it carries' }), el('p', { className: 'lead', textContent: 'One thing. A way of living spreads from town to town. A made thing sets the trade of the town that keeps it; a keepsake makes people who always come back.' }),
      el('div', { className: 'cargo' }, ...ways.map((k) => { const b = el('button', { className: pick('custom', k) ? 'on' : '', innerHTML: `<b>${CUSTOMS[k].name}</b><span>${CUSTOMS[k].note}</span>` }); b.onclick = () => { what = { kind: 'custom', id: k }; draw(); }; return b; })),
      el('div', { className: 'shelf' }, ...things.map((r) => { const b = el('button', { className: pick('relic', r.n) ? 'on' : '', title: `${r.what}, from ${r.at}`, innerHTML: mark(RELIC[r.what], 1.25) }); b.onclick = () => { what = { kind: 'relic', id: r.n }; draw(); }; return b; })),
      el('p', { className: 'lead', textContent: what?.kind === 'relic' ? (() => { const r = s.relics.find((q) => q.n === what.id); return `${r.what[0].toUpperCase() + r.what.slice(1)}, lost at ${r.at} for ${r.years} years. ${r.good >= 0 ? `Its keepers will make ${['salt', 'dates', 'cloth', 'copper'][r.good]} better than anyone.` : 'Its keepers will not give up their town for good.'}`; })() : what ? '' : 'Nothing chosen yet.' }));
    const poor = s.silver < FARE, send = el('button', { className: 'send', disabled: poor || !what, innerHTML: `<b>${poor ? `${num(FARE)} silver to send it` : 'Seal the orders'}</b><span>${poor ? `You have ${num(Math.floor(s.silver))}.` : `${num(FARE)} silver. This desert goes on without you, and you can come back.`}</span>` });
    send.onclick = () => { const a = { world: to, [what.kind]: what.id }; what = null; leave(() => h.act('travel', a)); }; body.append(send);
  }
  return { body, draw };
}
