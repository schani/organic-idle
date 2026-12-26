import { startHost } from '../../shared/host.js';
import * as module from './sim.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';

const { W, D } = module;
let view;
try { view = createView(document.getElementById('pond')); } catch (e) { document.body.append(Object.assign(document.createElement('p'), { className: 'veil on', textContent: e.message })); throw e; }
const audio = createAudio(), ui = createUI({ view, audio, game: module });
Object.assign(window, { __view: view, __audio: audio });

startHost({
  module,
  frame(h, t) {
    const calls = view.frame(h, t);
    ui.frame(h, calls, t);
    audio.frame(h, calls, view.focus, 9 + view.cam.pan);
  },
  onEvents(ev, h) {
    for (const e of ev) {
      const x = e.x * W, z = e.y * D;
      if (e.type === 'bat') view.strike(x, z, e.hit);
      if (e.type === 'taken') view.splash(x, z, 2);
      if (e.type === 'roost') view.roost();
    }
    audio.events(ev, h, W, D);
    ui.events(ev);
  },
});
