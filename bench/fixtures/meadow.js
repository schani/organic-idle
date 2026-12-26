// Small reference sim: shows the contract, and proves the harness catches what it should.
import { makeRng } from '../../shared/rng.js';

export function meadow(flaw = null) {
  const meta = {
    id: `meadow${flaw ? '-' + flaw : ''}`, title: 'Meadow', ticksPerSecond: 1, warmup: 1800, botEvery: 5, offlineCap: 8 * 3600,
    vitals: {
      grass: { lo: 0.4, hi: 100, desc: 'standing grass' },
      hares: { lo: 0.5, hi: 90, desc: 'hares' },
      foxes: { lo: 0.1, hi: 20, desc: 'foxes' },
      rain: { lo: 0.2, hi: 1.8, desc: 'rainfall' },
    },
    forces: { grazing: 'hares eat grass', predation: 'foxes eat hares', crowding: 'foxes fight for dens', wilting: 'grass shades itself' },
    shocks: { cull: 'nearly all hares die', drought: 'grass dies back' },
  };

  function createSim({ seed = 1, ablate = [] } = {}) {
    return wrap({ t: 0, rng: makeRng(seed).state(), grass: 40, hares: 8, foxes: 2, rain: 1, seeds: 0, life: 0, owned: [], found: 0, last: '', ablate });
  }
  const loadSim = (s) => wrap(JSON.parse(s));

  function wrap(s) {
    const rng = makeRng(s.rng);
    const off = (f) => s.ablate.includes(f);
    let events = [];
    const cost = () => 20 * 2.2 ** s.owned.length;
    return {
      tick() {
        s.t++;
        if (flaw === 'frozen') return;
        if (flaw === 'hoarding') s.junk = `${s.junk ?? ''}acorn `;
        if (flaw === 'slowing') for (let i = 3 * s.t; i > 0; i--) s.toil = Math.sqrt(i + (s.toil ?? 0));
        if (flaw === 'clock') {
          const p = s.t / 600;
          s.grass = 40 + 20 * Math.sin(p); s.hares = 20 + 8 * Math.cos(p); s.foxes = 5 + 2 * Math.sin(p + 1); s.rain = 1 + 0.4 * Math.cos(p + 2);
        } else {
          const h = 0.02;
          s.rain += (1 + (flaw === 'ageing' ? s.t / 240000 : flaw === 'creeping' ? s.t / 6e6 : 0) - s.rain) * 0.003 + rng.gauss() * 0.016;
          s.rain = Math.max(0.05, s.rain);
          const eat = off('grazing') ? 0 : (0.05 * s.grass * s.hares) / (1 + 0.03 * s.grass);
          const kill = off('predation') ? 0 : (0.3 * s.hares ** 2 * s.foxes) / (40 + s.hares ** 2);
          const fert = 1 + 0.03 * s.owned.length;
          s.grass += h * (0.9 * s.rain * fert * s.grass * (off('wilting') ? 1 : 1 - s.grass / 90) - eat);
          s.hares += h * (0.45 * eat - kill * 2.2 - 0.25 * s.hares) + 0.03 * Math.sqrt(s.hares * h) * rng.gauss() * 3;
          s.foxes += h * (0.9 * kill - 0.12 * s.foxes - (off('crowding') ? 0 : 0.03 * s.foxes ** 2)) + 0.02 * Math.sqrt(Math.max(0, s.foxes) * h) * rng.gauss() * 3;
          if (flaw === 'blowup') s.grass += 1e-4 * s.t;
          if (flaw === 'clamped') { s.grass = Math.min(60, Math.max(20, s.grass)); s.hares = Math.min(20, Math.max(5, s.hares)); s.foxes = Math.min(6, Math.max(1, s.foxes)); }
          s.hares = Math.max(1e-3, s.hares); s.foxes = Math.max(1e-3, s.foxes);
        }
        s.seeds += 0.01 * s.grass; s.life += 0.01 * s.grass;
        const now = s.rain > 1.15 ? 'downpour' : s.rain < 0.85 ? 'drought' : s.hares > 11 ? 'hare boom' : s.foxes > 3 ? 'fox year' : s.grass < 15 ? 'bare ground' : '';
        if (now && now !== s.last) { events.push({ type: now, t: s.t }); s.found++; }
        s.last = now;
      },
      metrics: () => ({ grass: s.grass, hares: s.hares, foxes: s.foxes, rain: s.rain }),
      drainEvents() { const e = events; events = []; return e; },
      actions: () => [{ id: 'manure', label: 'Spread manure', cost: cost(), ready: s.owned.length < 14 && s.seeds >= cost() }],
      act(id) {
        if (id !== 'manure' || s.owned.length >= 14 || s.seeds < cost()) return false;
        s.seeds -= cost(); s.owned.push(`manure${s.owned.length + 1}`); s.life += 40 * 2 ** s.owned.length;
        return true;
      },
      shock(k) { if (k === 'cull') s.hares *= 0.01; if (k === 'drought') s.grass *= 0.05; },
      progress: () => ({ score: s.life, unlocks: s.owned, collection: s.found }),
      save: () => JSON.stringify({ ...s, rng: rng.state() }),
    };
  }
  const bots = { greedy: (sim) => sim.act('manure'), griefer: (sim) => sim.act('manure') };
  return { meta, createSim, loadSim, bots };
}
