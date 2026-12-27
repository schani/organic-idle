import { startHost } from '../../shared/host.js';
import * as sim from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('world');
const view = createView(canvas);
let ui, dpr = 1, scale = 1; // pixels per point: on the paper, in the picture
const h = startHost({
  module: sim,
  frame(h, { dt, alpha, now }) { if (scale !== dpr * h.quality) soften(); ui.frame({ dt, now }); view.draw(h.sim, { alpha, now, dpr: scale, edge: 9, dt }); },
  onEvents: (events) => ui.events(events),
});
ui = createUI(h, view, canvas);
function soften() { scale = dpr * h.quality; view.resize(Math.round(innerWidth * scale), Math.round(innerHeight * scale)); }
function size() {
  dpr = Math.min(2, devicePixelRatio || 1); soften();
  ui.resize(innerWidth, innerHeight, dpr);
}
addEventListener('resize', size); size();
window.__view = view; window.__ui = ui;
