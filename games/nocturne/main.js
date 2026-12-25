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
    const say = audio.on && h.speed < 5 ? audio.engine : null, at = audio.at();
    for (const e of ev) {
      const x = e.x * W, z = e.y * D;
      if (e.type === 'bat') { view.bat(x, z, e.hit); say?.bat(x, z, at + 0.35, audio.ear, e.hit); }
      if (e.type === 'owl') say?.owl(x, at, audio.ear);
      if (e.type === 'heron') say?.heron(x, at + 0.4, audio.ear);
      if (e.type === 'taken') { view.splash(x, z, 2); say?.splash(x, z, at, audio.ear); }
      if (e.type === 'song') say?.chime(at, 3);
    }
    ui.events(ev);
  },
});
