import { startHost } from '../../shared/host.js';
import * as module from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';
import { createSound } from './sound.js';

const view = createView(document.getElementById('gl'));
if (!view) document.body.textContent = 'Propolis needs WebGL 2.';
else {
  const sound = createSound();
  let ui = null;
  startHost({
    module,
    frame(h, f) { ui ??= createUI(h, view, sound); view.render(h, f, ui.frame(h, f)); },
    onEvents(e) { ui?.events(e); },
  });
  window.__view = view;

}
