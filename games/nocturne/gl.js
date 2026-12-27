// Thin WebGL2 helpers.
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const n = Number(/0:(\d+)/.exec(log)?.[1] ?? 0), lines = (HEAD + src).split('\n');
      throw new Error(`${log}\n${lines.slice(Math.max(0, n - 3), n + 2).join('\n')}`);
    }
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(p, i);
    u[name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, name), type };
  }
  return {
    p, u,
    // set({ uTex: texture, uV: [..], uF: 1 }); textures get units in order
    use(vals = {}) {
      gl.useProgram(p);
      let unit = 0;
      for (const k in vals) {
        const q = u[k];
        if (!q) continue;
        const v = vals[k];
        switch (q.type) {
          case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex ?? v); gl.uniform1i(q.loc, unit++); break;
          case gl.FLOAT: v.length ? gl.uniform1fv(q.loc, v) : gl.uniform1f(q.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(q.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(q.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(q.loc, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(q.loc, false, v); break;
          default: gl.uniform1i(q.loc, v);
        }
      }
    },
  };
}

export const FULL = `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

// mips: true for all levels, or how many
export function target(gl, w, h, { format = gl.RGBA16F, linear = true, mips = false, wrap = gl.CLAMP_TO_EDGE, data = null, fbo = true } = {}) {
  const [f, t] = { [gl.RGBA16F]: [gl.RGBA, gl.HALF_FLOAT], [gl.R11F_G11F_B10F]: [gl.RGB, gl.HALF_FLOAT], [gl.RGBA8]: [gl.RGBA, gl.UNSIGNED_BYTE], [gl.RG32F]: [gl.RG, gl.FLOAT], [gl.R32F]: [gl.RED, gl.FLOAT], [gl.RGBA32F]: [gl.RGBA, gl.FLOAT] }[format];
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const levels = mips ? Math.min(mips === true ? 99 : mips, Math.floor(Math.log2(Math.max(w, h))) + 1) : 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
  if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, t, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  let fb = null;
  if (fbo) {
    fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  return {
    tex, fb, w, h,
    // to be drawn anew: what was there is not needed
    bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); },
    mip() { gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); },
    drop() { gl.deleteTexture(tex); if (fb) gl.deleteFramebuffer(fb); },
  };
}

export function canvasTexture(gl, canvas, { mips = true, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return tex;
}

// Instanced geometry: `geo` per vertex, `inst` a dynamic interleaved float buffer.
export function mesh(gl, geo, instLayout, maxInst, index) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  let n = 0;
  for (const [loc, size, data] of geo) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    n = data.length / size;
  }
  if (index) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  }
  const stride = instLayout.reduce((s, [, k]) => s + k, 0);
  const data = new Float32Array(maxInst * stride), buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  let off = 0;
  for (const [loc, k] of instLayout) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, k, gl.FLOAT, false, stride * 4, off * 4);
    gl.vertexAttribDivisor(loc, 1);
    off += k;
  }
  gl.bindVertexArray(null);
  return {
    data, stride, count: 0,
    upload() { if (!this.count) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.count * stride); },
    draw(mode = gl.TRIANGLES, first = 0, count = this.count) {
      if (count <= 0) return;
      gl.bindVertexArray(vao);
      if (first) {          // rebind the instance pointers to start at `first`
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        let o = first * stride;
        for (const [loc, k] of instLayout) { gl.vertexAttribPointer(loc, k, gl.FLOAT, false, stride * 4, o * 4); o += k; }
      }
      if (index) gl.drawElementsInstanced(mode, index.length, gl.UNSIGNED_SHORT, 0, count);
      else gl.drawArraysInstanced(mode, 0, n, count);
      if (first) {
        let o = 0;
        for (const [loc, k] of instLayout) { gl.vertexAttribPointer(loc, k, gl.FLOAT, false, stride * 4, o * 4); o += k; }
      }
      gl.bindVertexArray(null);
    },
  };
}

// Column-major 4×4.
export const mat = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  apply(m, x, y, z) { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w]; },
};
