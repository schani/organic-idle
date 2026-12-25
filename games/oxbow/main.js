import * as game from './sim.js';
import { startHost } from '../../shared/host.js';
import { makeView } from './view.js';
import { makeUI } from './ui.js';
import { makeSound } from './sound.js';

const canvas = document.getElementById('map');
const view = makeView(canvas, document.getElementById('letters')), sound = makeSound();
let ui = null;
const h = startHost({
  module: game,
  frame(h, t) { if (!ui) return; view.draw(h, t); ui.frame(t.dt, t.now); },
  onEvents(events) { for (const e of events) { if (e.type === 'plate') sound.stamp(0.7); if (e.type === 'cutoff' || e.type === 'avulsion') sound.splash(0.25); } },
});
window.__view = view;
ui = makeUI(document.getElementById('ui'), canvas, view, h, sound);
Promise.all(['12px "Ox Roman"', 'italic 12px "Ox Roman"', '700 12px "Ox Roman"', '12px "Ox Gothic"'].map((f) => document.fonts.load(f))).then(() => { view.labels.fonts(); ui.place(); });
