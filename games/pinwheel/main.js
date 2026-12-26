import * as module from './sim.js';
import { startHost } from '../../shared/host.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

const view = createView(document.getElementById('sky'));
let host;
const ui = createUI(view, () => host);
host = startHost({
  module,
  frame(h, f) { host = h; view.frame(h, f); ui.frame(); },
  onEvents(events, h) { host = h; for (const e of events) view.event(e, h.sim); ui.events(events); },
});
window.__view = view; window.__ui = ui;
