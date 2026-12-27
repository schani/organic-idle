// What stands still is painted once, tile by tile, and only lit afresh every frame: sun, leaves, shadows and lamp move over a finished picture.
import * as THREE from 'three';
import { light, stillOf, NOISE, SUN, SHADE, BRIGHT, RELIGHT } from './light.js';

const LIVE = 0, STILL = 1, CLOTH = 2; // camera layers
const SIDE = 4;                       // tiles each way
const TURN = 15;                      // frames from one tile to the next: the picture is never older than four seconds, in which the day hardly moves. Starting to paint costs more than painting
const TEN = { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', count: 3 };
const FLAT = 0.012;                   // how far the cloth stands before the warp
const quad = (m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; return o; };
const depth = (w, h) => new THREE.DepthTexture(w, h, THREE.UnsignedIntType);

export function createStill(gl, scene, cam, sun, lamp) {
  const size = { w: 0, h: 0 }, eye = new THREE.Camera(), flat = new THREE.Camera(), crop = new THREE.Matrix4(), v = new THREE.Vector3(), box = new THREE.Box3();
  eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  scene.matrixWorldAutoUpdate = false;
  for (const o of scene.children) if (o.isLight) o.layers.enableAll();
  gl.setClearAlpha(0);
  let picture = null, pad = null, wide = null, idle = 0, next = 0, due = 0, dirty = new Set();

  // ----- shadows: what stands still throws them into a map of its own, on top of which the rest is drawn -----
  const map = () => new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: depth(2048, 2048) }), kept = map(), shade = sun.shadow.map = map(), drawShadows = gl.shadowMap.render.bind(gl.shadowMap), aim = new THREE.Vector3();
  let stale = true;
  Object.assign(sun.shadow, SHADE);
  Object.assign(shade.depthTexture, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); light.tShade.value = shade.depthTexture;
  function lay() {
    const c = gl.getContext(), fb = (t) => gl.properties.get(t).__webglFramebuffer;
    gl.state.bindFramebuffer(c.READ_FRAMEBUFFER, fb(kept)); gl.state.bindFramebuffer(c.DRAW_FRAMEBUFFER, fb(shade));
    c.blitFramebuffer(0, 0, 2048, 2048, 0, 0, 2048, 2048, c.DEPTH_BUFFER_BIT, c.NEAREST);
    gl.state.bindFramebuffer(c.READ_FRAMEBUFFER, null);
  }
  gl.shadowMap.render = (lights, s, c) => {
    if (c !== cam) return;
    if (stale) { stale = false; sun.shadow.map = kept; c.layers.set(STILL); drawShadows(lights, s, c); sun.shadow.map = shade; c.layers.set(LIVE); }
    const clear = gl.clear; gl.clear = lay; drawShadows(lights, s, c); gl.clear = clear;
  };

  // ----- the picture -----
  const lit = { ...light, uShade: { value: sun.shadow.matrix }, uDay: { value: new THREE.Color() }, uLamp: { value: 1 } };
  const copy = quad(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthFunc: THREE.AlwaysDepth, uniforms: { tLit: {}, tDark: {}, tForm: {}, tDepth: {}, uPart: { value: new THREE.Vector2() } },
    vertexShader: 'uniform vec2 uPart; out vec2 vU; void main() { vU = uv * uPart; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D tLit, tDark, tForm; uniform highp sampler2D tDepth; in vec2 vU; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c; void main() { a = texture(tLit, vU); b = texture(tDark, vU); c = texture(tForm, vU); gl_FragDepth = texture(tDepth, vU).r; }',
  }));
  const roll = { tFull: {}, tBare: {}, uAt: { value: new THREE.Vector4() }, uRow: { value: new THREE.Vector2() }, uHung: { value: new THREE.Vector4() } }; // the cloth, painted on its bolt: first column, columns, height; texel row under a row of the screen; where it hangs, in screen rows
  const ROLL = 'uniform sampler2D tFull, tBare; uniform vec4 uAt, uHung; uniform vec2 uRow; ivec2 onRoll(float i) { return ivec2(int(gl_FragCoord.x) - int(uAt.x), int(mod(i, uAt.z))); }';
  const wall = quad(new THREE.ShaderMaterial({
    depthFunc: THREE.AlwaysDepth, uniforms: { ...lit, ...roll, tLit: {}, tDark: {}, tForm: {}, tDepth: {}, uBack: { value: new THREE.Matrix4() } },
    vertexShader: 'varying vec2 vU; varying vec3 vWP; void main() { vU = uv; vWP = position; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`#include <common>\n${BRIGHT}\n${NOISE}\n${SUN}\n${RELIGHT}\n${ROLL}
      uniform sampler2D tLit, tDark, tForm; uniform highp sampler2D tDepth; uniform mat4 uBack; varying vec2 vU;
      void main() {
        if (gl_FragCoord.x > uAt.x && gl_FragCoord.x < uAt.x + uAt.y && ((gl_FragCoord.y > uHung.x && gl_FragCoord.y < uHung.y) || (gl_FragCoord.y > uHung.z && gl_FragCoord.y < uHung.w))) { // behind the cloth
          float i = floor(gl_FragCoord.y * uRow.x + uRow.y);
          if (min(texelFetch(tFull, onRoll(i), 0).a, texelFetch(tFull, onRoll(i + 1.), 0).a) > .995) discard;
        }
        float d = texture2D(tDepth, vU).r;
        if (d == 1.) discard;
        vec4 p = uBack * vec4(vec3(vU, d) * 2. - 1., 1.);
        vec3 f = texture2D(tForm, vU).xyz, n = vec3(f.xy * 2. - 1., 0.); n.z = 1. - abs(n.x) - abs(n.y); n.xy += vec2(n.x < 0. ? 1. : -1., n.y < 0. ? 1. : -1.) * max(-n.z, 0.);
        gl_FragColor = vec4(relight(texture2D(tLit, vU).rgb, texture2D(tDark, vU).rgb, f.z, p.xyz / p.w, normalize(n)), 1.);
        gl_FragDepth = d;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  wall.renderOrder = -1; scene.add(wall);
  const show = (m, t) => { [m.uniforms.tLit.value, m.uniforms.tDark.value, m.uniforms.tForm.value] = t.textures; m.uniforms.tDepth.value = t.depthTexture; };

  function resize(w, h) {
    if (size.w === w && size.h === h) return;
    Object.assign(size, { w, h });
    for (const t of [picture, pad, wide]) t?.dispose();
    wide = null; const a = Math.ceil(w / SIDE), b = Math.ceil(h / SIDE);
    picture = new THREE.WebGLRenderTarget(w, h, { ...TEN, depthTexture: depth(w, h) });
    pad = new THREE.WebGLRenderTarget(a, b, { ...TEN, samples: 4, depthTexture: depth(a, b) });
    show(wall.material, picture); bolt.resize(); fresh = false;
  }
  /** Points the eye at a part of the view, x and y from -1 to 1. */
  function look(x0, y0, x1, y1, layer) {
    const a = 2 / (x1 - x0), b = 2 / (y1 - y0);
    crop.set(a, 0, 0, -(x0 + x1) / (x1 - x0), 0, b, 0, -(y0 + y1) / (y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1);
    eye.projectionMatrix.multiplyMatrices(crop, cam.projectionMatrix); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.matrixWorld.copy(cam.matrixWorld); eye.matrixWorldInverse.copy(cam.matrixWorldInverse); eye.layers.set(layer);
  }
  /** Paints into t what the eye sees, then puts it into the picture at x, y. */
  function paint(t, x, y, w, h) {
    gl.setRenderTarget(t); gl.render(scene, eye);
    show(copy.material, t); picture.viewport.set(x, y, w, h);
    gl.setRenderTarget(picture); gl.autoClear = false; gl.render(copy, flat); gl.autoClear = true;
  }
  copy.material.uniforms.uPart.value.set(1, 1);
  function tile(i) {
    const w = pad.width, h = pad.height, x = (i % SIDE) * w, y = Math.floor(i / SIDE) * h;
    look((2 * x) / size.w - 1, (2 * y) / size.h - 1, (2 * (x + w)) / size.w - 1, (2 * (y + h)) / size.h - 1, STILL);
    paint(pad, x, y, w, h); dirty.delete(i);
  }
  /** Paints everything at once, a share of its sharpness. */
  function whole(k) {
    const w = Math.ceil(size.w * k), h = Math.ceil(size.h * k);
    if (wide?.width !== w || wide.height !== h) { wide?.dispose(); wide = new THREE.WebGLRenderTarget(w, h, { ...TEN, samples: 4, depthTexture: depth(w, h) }); }
    look(-1, -1, 1, 1, STILL); paint(wide, 0, 0, size.w, size.h);
  }

  // ----- the cloth: painted row by row on a bolt that turns with it -----
  const bolt = (() => {
    const at = { x: 0, w: 0, n: 0, rows: 0, on: [] }, u = { ...lit, ...roll };
    const mat = new THREE.ShaderMaterial({
      transparent: true, uniforms: u, vertexShader: 'varying vec3 vWP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vWP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */`#include <common>\n${BRIGHT}\n${NOISE}\n${SUN}\n${RELIGHT}\n${ROLL}
        void main() {
          float t = gl_FragCoord.y * uRow.x + uRow.y, i = floor(t), f = t - i; vec4 lit = vec4(0.), dark = vec4(0.);
          vec4 w = vec4(f * (-.5 + f * (1. - .5 * f)), 1. + f * f * (-2.5 + 1.5 * f), f * (.5 + f * (2. - 1.5 * f)), f * f * (-.5 + .5 * f));
          for (int k = 0; k < 4; k++) { ivec2 c = onRoll(i + float(k) - 1.); lit += w[k] * texelFetch(tFull, c, 0); dark += w[k] * texelFetch(tBare, c, 0); }
          float a = min(lit.a, 1.);
          if (a < .02) discard;
          gl_FragColor = vec4(relight(max(lit.rgb / a, 0.), max(dark.rgb / a, 0.), clamp(dark.a / a, 0., 1.), vWP, vec3(0., 0., 1.)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sheets = [0, 1].map(() => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0, FLAT), mat); o.frustumCulled = false; scene.add(o); return o; });
    let t = null, turn = 0, soon = 0.5;
    const px = (x, y) => { v.set(x, y, FLAT).project(cam); return [((v.x + 1) / 2) * size.w, ((v.y + 1) / 2) * size.h]; };
    /** Rows a to b, counted from the first of the piece on the loom. */
    function weave(a, b, top, edge, unit, tag) {
      for (let r = a; r < b;) {
        const slot = ((r % at.rows) + at.rows) % at.rows, n = Math.min(b - r, at.rows - slot), y = (q) => px(0, edge - (top - q) * unit)[1];
        look((2 * at.x) / size.w - 1, (2 * y(r)) / size.h - 1, (2 * (at.x + at.w)) / size.w - 1, (2 * y(r + n)) / size.h - 1, CLOTH);
        t.viewport.set(0, slot * at.n, at.w, n * at.n); t.scissor.copy(t.viewport); t.scissorTest = true;
        gl.setRenderTarget(t); gl.render(scene, eye);
        for (let i = 0; i < n; i++) at.on[slot + i] = r + i + tag;
        r += n;
      }
    }
    return {
      sheets,
      resize() { t?.dispose(); t = null; },
      /** Rows a to b are out of date. */
      spoil(a = -Infinity, b = Infinity) { for (let i = 0; i < at.on.length; i++) if (at.on[i] >= a && at.on[i] < b) at.on[i] = NaN; },
      /** parts: [from, to] in rows below the edge; the rows between them are drawn by the cloth itself. */
      draw(parts, { top, edge, unit, half, pace, rows }) {
        if (!t) {
          const [l, y0] = px(-half, 0), [r, y1] = px(half, unit);
          at.x = Math.max(0, Math.floor(l) - 1); at.w = Math.min(size.w, Math.ceil(r) + 1) - at.x; at.n = Math.max(1, Math.ceil(y1 - y0 - 0.001)); at.rows = Math.ceil(rows) + 6; at.on = new Array(at.rows).fill(NaN);
          t = new THREE.WebGLRenderTarget(at.w, at.rows * at.n, { count: 2, depthBuffer: false }); [u.tFull.value, u.tBare.value] = t.textures; u.uAt.value.set(at.x, at.w, at.rows * at.n, 0);
        }
        const low = px(0, edge)[1], tall = low - px(0, edge - unit)[1]; let seen = 0; // of a row on the screen
        soon = Math.min(2, soon + pace / TURN);
        u.uRow.value.set(at.n / tall, (top - low / tall) * at.n - 0.5); u.uHung.value.set(0, 0, 0, 0);
        parts.forEach(([a, b], j) => { // what is out of date, and now and then a few rows more to keep up with the light
          const from = Math.floor(top - b) - 1, to = Math.ceil(top - a) + 1, tag = a < 0 ? 0.5 : 0, o = sheets[j], old = (r) => at.on[((r % at.rows) + at.rows) % at.rows] !== r + tag;
          for (let r = from; r < to; r++) if (old(r)) { let q = r; while (q < to && old(q)) q++; weave(r, q, top, edge, unit, tag); r = q; }
          if (soon >= 1) { const i = from + Math.floor(turn * (to - from)); weave(i, Math.min(to, i + Math.ceil((to - from) / 16)), top, edge, unit, tag); }
          o.visible = b > a; o.scale.set(2 * half, (b - a) * unit, 1); o.position.set(0, edge - ((a + b) / 2) * unit, 0); o.updateMatrixWorld(); seen++;
          u.uHung.value.setComponent(2 * j, low - b * tall + 1).setComponent(2 * j + 1, low - a * tall - 1);
        });
        if (soon >= 1) { soon -= 1; turn = (turn + 1 / 16) % 1; }
        for (let j = seen; j < 2; j++) sheets[j].visible = false;
      },
    };
  })();

  const was = new THREE.Matrix4(), now = new THREE.Matrix4(); let fresh = false;
  /** Everything the picture shows of o is out of date. */
  function touch(o) {
    stale = true; if (!picture || !fresh) return;
    box.setFromObject(o); let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const at = (q, px, all) => Math.min(SIDE - 1, Math.max(0, Math.floor(((q + 1) / 2) * (all / px))));
    for (let y = at(y0, pad.height, size.h); y <= at(y1, pad.height, size.h); y++) for (let x = at(x0, pad.width, size.w); x <= at(x1, pad.width, size.w); x++) dirty.add(y * SIDE + x);
  }
  const awake = new WeakMap();
  return {
    resize, bolt, touch,
    /** Moves o, and all that hangs on it, among what moves or what stands still. */
    wake(o, on) {
      o.traverse((m) => {
        if (!m.isMesh || (m.layers.mask === 1) === on) return;
        if (on) m.material = awake.get(m); else { awake.set(m, m.material); m.material = stillOf(m.material); }
        m.layers.set(on ? LIVE : STILL); touch(m);
      });
    },
    /** Another room, or the same one built anew. */
    clear() { fresh = false; stale = true; bolt.resize(); },
    /** Has the view changed since the last frame? */
    moved() { now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); return !now.equals(was); },
    /** day: the sun now; best: at its strongest, as the picture is painted. glow: the lamp, but for its flicker. sharp: paint all of it, always. */
    draw({ day, best, glow, flicker, pace, sharp, cloth }) {
      if (light.uSun.value.angleTo(aim) > 5e-4) { aim.copy(light.uSun.value); stale = true; }
      sun.position.copy(aim).multiplyScalar(6).add(sun.target.position); sun.updateMatrixWorld();
      const wallpaper = scene.background; scene.background = null; wall.visible = false;
      sun.color.setRGB(...best).multiplyScalar(1 / sun.intensity); lamp.intensity = glow;
      if (this.moved() || !fresh) { // roughly while it moves, tile by tile once it rests
        was.copy(now); wall.material.uniforms.uBack.value.copy(now).invert(); bolt.resize(); whole(sharp ? 1 : 0.6); idle = 0; fresh = true;
        for (let i = 0; i < SIDE * SIDE; i++) if (sharp) dirty.delete(i); else dirty.add(i);
      } else {
        if (wide && ++idle > 30) { wide.dispose(); wide = null; }
        due = Math.min(2, due + pace / TURN);
        if (dirty.size) for (const i of [...dirty].slice(0, 3)) tile(i);
        else if (due >= 1) { due -= 1; next = (next + 1) % (SIDE * SIDE); tile(next); }
      }
      if (cloth) bolt.draw(...cloth); else { for (const o of bolt.sheets) o.visible = false; roll.uHung.value.set(0, 0, 0, 0); }
      scene.background = wallpaper; wall.visible = true;
      sun.color.setRGB(...day).multiplyScalar(1 / sun.intensity); lamp.intensity = glow * flicker;
      lit.uDay.value.setRGB(...day.map((x, i) => x / best[i])); lit.uLamp.value = flicker;
      gl.setRenderTarget(null); gl.render(scene, cam);
    },
  };
}
