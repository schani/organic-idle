// Just enough WebGL2.
export function program(gl, vs, fs, attribs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp int;\n${src}`);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + src.split('\n').map((l, i) => `${i + 4}: ${l}`).join('\n'));
    gl.attachShader(p, s);
  }
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

// A vertex array over one interleaved float buffer. sizes: components per attribute; divisor 1 for instancing.
// With `watch`, set() says whether anything is different, and uploads only then.
export function mesh(gl, sizes, { divisor = 0, usage = gl.STATIC_DRAW, watch = false } = {}) {
  const vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b, 0);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  let o = 0;
  sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4); gl.vertexAttribDivisor(i, divisor); o += n; });
  gl.bindVertexArray(null);
  let room = 0, was = null;
  const same = (data, floats) => { for (let i = 0; i < floats; i++) if (data[i] !== was[i]) return false; return true; };
  return {
    count: 0, stride,
    set(data, floats = data.length) {
      if (watch && this.count * stride === floats && (!floats || same(data, floats))) return false;
      this.count = floats / stride;
      if (!floats) return true;
      if (watch) { if (!was || was.length < floats) was = new Float32Array(floats * 1.5); was.set(data.subarray(0, floats)); }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (floats > room) { gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, floats), usage); room = floats; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, floats);
      return true;
    },
    strip() { if (this.count > 2) { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.count); } },
    triangles() { if (this.count) { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, this.count); } },
    quads() { if (this.count) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count); } },
    free() { gl.deleteBuffer(buf); gl.deleteVertexArray(vao); },
  };
}

export function texture(gl, { wrap = gl.CLAMP_TO_EDGE, min = gl.LINEAR, mag = gl.LINEAR } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}

// Two colour attachments: tints and lines. With `mask`, a stencil too.
export function plates(gl, mask) {
  const fb = gl.createFramebuffer(), tex = [texture(gl), texture(gl)], sten = mask && gl.createRenderbuffer();
  let w = 0, h = 0;
  return {
    fb, tex,
    size(W, H) {
      if (W === w && H === h) return;
      w = W; h = H;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      tex.forEach((t, i) => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      });
      if (mask) { gl.bindRenderbuffer(gl.RENDERBUFFER, sten); gl.renderbufferStorage(gl.RENDERBUFFER, gl.STENCIL_INDEX8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, sten); }
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    },
  };
}
