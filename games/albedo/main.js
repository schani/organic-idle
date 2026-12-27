import { startHost } from '../../shared/host.js';
import * as sim from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

let view, ui, since = 0;
startHost({
  module: sim,
  frame(h, { dt, alpha }) {
    const canvas = document.getElementById('world');
    view ??= createView(canvas, h);
    since += dt;
    if (!ui?.reading() || since > 0.06) { view.frame(since, alpha); since = 0; } // behind the open herbarium the world is a slow blur
    ui ??= createUI(h, view, canvas);
    ui.frame(dt);
    window.__view = view;
  },
  onEvents(ev) { ui?.events(ev); },
});
