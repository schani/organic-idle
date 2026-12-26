import { startHost } from '../../shared/host.js';
import * as sim from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

let view, ui, n = 0;
startHost({
  module: sim,
  frame(h, { dt, alpha }) {
    if (ui && h.catchup && n++ % 4) return; // years go by faster when few of them are drawn
    const canvas = document.getElementById('world');
    view ??= createView(canvas, h);
    view.frame(dt, alpha);
    ui ??= createUI(h, view, canvas);
    ui.frame(dt);
    window.__view = view;
  },
  onEvents(ev) { ui?.events(ev); },
});
