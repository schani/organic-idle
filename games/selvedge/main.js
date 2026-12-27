import { startHost } from '../../shared/host.js';
import * as module from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

const view = createView(document.getElementById('scene'));
const ui = createUI(view);
window.__view = view;
startHost({
  module,
  frame(h, f) { ui.before(h, f); view.draw(h.sim, f, h); ui.after(h, f); },
  onEvents: (events, h) => ui.events(events, h),
});
