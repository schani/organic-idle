import * as module from './sim.js';
import { startHost } from '../../shared/host.js';
import { createView } from './view.js';
import { createUI } from './ui.js';

const fail = (e) => { document.getElementById('fail').textContent = e.message; throw e; };
let view;
try { view = createView(document.getElementById('panel')); view.layout(); } catch (e) { fail(e); }
await Promise.allSettled([document.fonts.load('16px Fell'), document.fonts.load('italic 16px Fell')]);
const ui = createUI(view);
const h = startHost({
  module,
  frame(h, t) { ui.frame(h, t); view.frame(h, t); },
  onEvents(ev, h) { ui.events(ev, h); },
});
ui.bind(h);
const panel = document.getElementById('panel');
panel.addEventListener('webglcontextlost', (e) => e.preventDefault());
panel.addEventListener('webglcontextrestored', () => location.reload());
