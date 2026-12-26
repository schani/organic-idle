// Plays one shot of a chapter: the game underneath, the explanation on top. Everything on top is a function of
// chapter time `t`, so any frame can be drawn on its own. Scenes are described in README.md.
import { GAMES } from '../hub/games.js';

const $ = (q) => document.querySelector(q), W = 1280, H = 720;
export const FADE = 0.5; // shots overlap by this much
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (t, a, b, s = 0.35) => ease((t - a) / s) * ease((b - t) / s); // in at a, gone at b
const plain = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '');

let voice, scene, shot, games = [], live = {};

export function cues({ words, duration, beats }) {
  const find = (phrase) => {
    const p = phrase.split(/\s+/).map(plain).filter(Boolean), i = words.findIndex((_, i) => p.every((w, k) => plain(words[i + k]?.w ?? '') === w));
    if (i < 0) throw Error(`not in the narration: "${phrase}"`);
    return [words[i].start, words[i + p.length - 1].end];
  };
  return { at: (p, d = 0) => find(p)[0] + d, end: (p, d = 0) => find(p)[1] + d, beats, duration };
}

const make = (parent, tag, text = '') => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e; };

/** Loads chapter `id` and gets its shot `n` ready to roll. Returns the times of all shots. */
async function load(id, n) {
  voice = await (await fetch(`out/voice/${id}.json`)).json();
  scene = (await import(`./scenes/${id}.js`)).default(cues(voice));
  const game = GAMES.find((g) => g.id === id), { paper, ink, accent, on = '#fff' } = scene.theme;
  for (const [k, v] of Object.entries({ paper, ink, accent, on })) document.documentElement.style.setProperty(`--${k}`, v);
  scene.shots.forEach((s, i) => { s.until = (scene.shots[i + 1]?.t ?? voice.duration) + FADE; });
  $('#head b').textContent = game?.title ?? '';
  $('#title h1').textContent = game?.title ?? ''; $('#title p').textContent = game?.line ?? '';
  for (const g of scene.tugs ?? []) { const d = make($('#tugs'), 'div'); make(d, 'span', g.left); make(d, 'span', g.right); make(d, 'i'); g.el = d; }
  for (const f of scene.found ?? []) { f.el = make($('#found'), 'p'); make(f.el, 'small', 'Not in the code:'); f.el.append(f.text); }
  await document.fonts.load('600 20px Schibsted'); await document.fonts.load('400 20px Schibsted');
  const times = scene.shots.map((s) => [s.t, s.until]);
  if (n === undefined) return times;

  shot = scene.shots[n];
  for (const p of shot.pins ?? []) { p.el = make($('#pins'), 'div', p.text); p.line = document.createElementNS('http://www.w3.org/2000/svg', 'g'); p.line.innerHTML = '<line/><circle r="6"/>'; $('#lines').append(p.line); }
  if (shot.build) await shot.build($('#games')); // a shot without a game
  games = await Promise.all((shot.games ?? (shot.query !== undefined ? [shot.query] : [])).map((q) => open(shot.game ?? id, q)));
  await shot.setup?.(...games);
  if (window.__ear) for (const g of games) await scene.sound?.(g);
  const steps = Math.round((shot.settle ?? 1) * 30);
  for (let i = 0; i < steps; i++) { shot.frame?.(...games, shot.t, 0); tick(1000 / 30); await hear(); if (i % 10 === 0) await sleep(4); }
  return times;
}

const sleep = (ms) => window.__clock.sleep(ms);
const hear = () => window.__ear && Promise.all(games.map((g) => g.win.__ear.listen(1 / 30)));
const tick = (ms) => {
  for (const g of games) {
    if (g.own) for (g.owed += (ms / 1000) * g.speed * g.tps; g.owed >= 1; g.owed--) { g.own.tick(); g.own.drainEvents(); }
    for (let i = 0; i < (shot.steps ?? 1); i++) g.win.__clock.step(ms / (shot.steps ?? 1));
  }
};

async function open(id, query) {
  const f = document.createElement('iframe'); f.allow = 'autoplay'; f.src = `../games/${id}/?nosave&${query}`;
  if (shot.shift) f.style.cssText = `flex: none; width: ${W + 2 * shot.shift}px`;
  $('#games').append(f);
  await new Promise((ok) => { f.onload = ok; });
  const win = f.contentWindow;
  if (win.__ear) win.__ear.seconds = shot.until - shot.t + (shot.settle ?? 1) + 1;
  while (!win.__game) { win.__clock.step(1000 / 30); await sleep(5); }
  Object.defineProperty(win.__game.stats, 'fps', { get: () => 60, set() {} }); // or the games save pixels
  while (!win.__game.ready || (win.__game.catchup)) { win.__clock.step(1000 / 30); await sleep(5); }
  return {
    win, h: win.__game, get sim() { return win.__game.sim; }, get view() { return win.__view; }, $: (q) => win.document.querySelector(q),
    key(key, code = `Key${key.toUpperCase()}`) { for (const type of ['keydown', 'keyup']) win.dispatchEvent(new win.KeyboardEvent(type, { key, code, bubbles: true })); },
    point(type, x, y, more = {}) { const el = more.on ?? win.document.elementFromPoint(x, y); el?.dispatchEvent(new win.PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...more })); },
    load: (file) => win.eval(`import('/games/${id}/${file}')`), // a module of the game
    /** Shows another run of the simulation: `options` go to createSim (as in `ablate`), `warp` is its age in seconds. */
    async swap(options, warp, speed = 1) {
      const { createSim, meta } = await this.load('sim.js'), sim = createSim(options);
      for (let i = 0; i < warp * meta.ticksPerSecond; i++) { sim.tick(); if (i % 1000 === 0) sim.drainEvents(); }
      win.__game.speed = 0; Object.defineProperty(win.__game, 'sim', { value: sim, configurable: true }); Object.assign(this, { own: sim, owed: 0, speed, tps: meta.ticksPerSecond });
    },
    css(text) { win.document.head.append(Object.assign(win.document.createElement('style'), { textContent: text })); },
  };
}

/** Moves the shot to chapter time `t` and draws it. */
function frame(t, dt = 1000 / 30) {
  shot.frame?.(...games, t, t - shot.t);
  tick(dt);
  const { beats, duration } = voice, g = games, show = (e, a) => { e.style.opacity = a; };
  const ends = [beats.systems, beats.emerges, duration], starts = [0, beats.systems, beats.emerges];
  const titled = scene.title !== false, gone = scene.titleUntil ?? beats.systems - 0.5;
  show($('#title'), titled ? span(t, 0.3, gone, 0.5) : 0);
  show($('#head'), titled ? ease((t - gone) / 0.4) : 0);
  document.querySelectorAll('#head i').forEach((e, i) => e.style.setProperty('--full', `${100 * clamp((t - starts[i]) / (ends[i] - starts[i]))}%`));

  // The balances: each arrives with its words, and its bead follows the simulation.
  (scene.tugs ?? []).forEach((b, i) => {
    const a = span(t, b.t, scene.tugsUntil ?? beats.emerges - 0.1, 0.4);
    show(b.el, a); b.el.style.transform = `translate(${-24 * (1 - a)}px, ${i * 82}px)`;
    if (g.length && a) { const v = clamp(b.value(...g)); live[i] = live[i] === undefined ? v : live[i] + (v - live[i]) * 0.12; b.el.lastChild.style.setProperty('--at', `${4 + 92 * live[i]}%`); }
  });

  for (const f of scene.found ?? []) {
    const a = span(t, f.t, f.until, 0.35);
    show(f.el, a); f.el.style.transform = `translateY(${672 - f.el.offsetHeight + 14 * (1 - a)}px)`;
  }
  const most = (l) => Math.max(0, ...l.map((e) => +e.style.opacity));
  show($('#side'), most((scene.tugs ?? []).map((b) => b.el)));
  show($('#floor'), most([$('#title'), ...(scene.found ?? []).map((f) => f.el)]));

  for (const p of shot.pins ?? []) {
    const to = p.to(...g, t), a = to ? span(t, p.t, p.until, 0.3) : 0, [dx, dy] = p.off ?? (p.bare ? [0, 0] : [90, -70]);
    show(p.el, a); p.line.style.opacity = p.bare ? 0 : a;
    if (!to) continue;
    const [x, y] = to, w = p.el.offsetWidth / 2 + 8, lx = clamp(x + dx, w, W - w), ly = clamp(y + dy, 24, H - 24);
    p.el.style.left = `${lx}px`; p.el.style.top = `${ly}px`;
    const [line, dot] = p.line.children;
    for (const [k, v] of Object.entries({ x1: lx, y1: ly, x2: x, y2: y })) line.setAttribute(k, v);
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
  }

  shot.over?.($('#extra'), t, ...games);

  const c = shot.chart, box = $('#chart');
  show(box, c ? span(t, c.t ?? shot.t, c.until ?? shot.until, 0.4) : 0);
  if (c) draw(c, box, t);
  $('#rate').textContent = shot.rate ?? '';
  show($('#rate'), shot.rate ? ease((t - gone) / 0.4) : 0);
}

// A small chart that grows with the shot. Each line is scaled to its own range and named at its end.
function draw(c, box, t) {
  const w = c.w ?? 330, h = c.h ?? 150, a = c.t ?? shot.t, b = c.until ?? shot.until;
  if (!c.svg) {
    Object.assign(box.style, { right: '28px', bottom: '28px', ...c.style });
    box.innerHTML = `<svg width="${w + (c.room ?? 120)}" height="${h}">${c.lines.map((l) => `<path stroke="${l.color}"/><text>${l.name}</text>`).join('')}</svg>`;
    c.svg = box.firstChild; c.data = c.lines.map(() => []);
  }
  if (t < a) return;
  const ends = c.lines.map((l, i) => {
    const v = clamp((l.value(...games) - l.lo) / (l.hi - l.lo));
    c.data[i].push([((t - a) / (b - a)) * w, h - v * h]);
    c.svg.children[i * 2].setAttribute('d', 'M' + c.data[i].map((p) => p.map((x) => x.toFixed(1)).join()).join('L'));
    return { i, x: c.data[i].at(-1)[0], y: h - v * h };
  }).sort((p, q) => p.y - q.y);
  ends.forEach((e, k) => { if (k) e.y = Math.max(e.y, ends[k - 1].y + 19); const s = c.svg.children[e.i * 2 + 1]; s.setAttribute('x', e.x + 8); s.setAttribute('y', e.y + 5); });
}

window.stage = { load, frame, hear, get games() { return games; } };
