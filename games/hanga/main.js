import * as module from './sim.js';
import { startHost } from '../../shared/host.js';
import { createView } from './view.js';
import { createUi } from './ui.js';
import { createSound } from './sound.js';

const view = createView(document.getElementById('sheet'));
let ui = null;
window.__view = view;
startHost({
  module,
  frame(h, f) { ui ??= createUi(h, view, createSound()); view.draw(h.sim, { ...f, speed: h.speed, quality: h.quality }); ui.frame(h, f); },
  onEvents(ev) { ui?.events(ev); },
});
