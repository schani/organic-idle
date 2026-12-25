import * as sim from './sim.js';
import { startHost } from '../../shared/host.js';
import { makeView } from './view.js';
import { makeUI } from './ui.js';

let view, ui;
startHost({
  module: sim,
  frame(h, f) { if (!view) { view = window.__view = makeView(document.getElementById('view'), h); ui = makeUI(h, view); } if (ui.frame(f.dt)) view.frame(f); },
  onEvents(ev) { ui?.events(ev); },
});
