import { startHost } from '../../shared/host.js';
import * as sim from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('world');
const view = createView(canvas);
let ui, dpr = 1;
const h = startHost({
  module: sim,
  frame(h, { dt, alpha, now }) { ui.frame({ dt, now }); view.draw(h.sim, { alpha, now, dpr, edge: 9, dt }); },
  onEvents: (events) => ui.events(events),
});
ui = createUI(h, view, canvas);
function size() {
  dpr = Math.min(2, devicePixelRatio || 1);
  view.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr));
  ui.resize(innerWidth, innerHeight, dpr);
}
addEventListener('resize', size); size();
window.__view = view; window.__ui = ui;
