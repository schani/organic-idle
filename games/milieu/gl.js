// Small WebGL2 helpers.
export function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is needed to paint this');
  gl.getExtension('EXT_color_buffer_float');
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;\n' + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 3} ${l}`).join('\n'));
    return s;
  };
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[q] = gl.getUniformLocation(p, q); }
    return { p, u };
  }
  // What is made while a list is held is noted there, to be dropped together.
  let kept = null;
  const hold = (list) => { kept = list; }, drop = (list) => { for (const [kind, o] of list) gl['delete' + kind](o); };
  const make = (kind) => { const o = gl['create' + kind](); kept?.push([kind, o]); return o; };
  // Instanced buffer of `stride` floats, laid out as vec4s at attributes 0..n.
  function instances(stride, max) {
    const vao = make('VertexArray'), buf = make('Buffer'), data = new Float32Array(stride * max);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let a = 0, o = 0; o < stride; a++, o += 4) {
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, Math.min(4, stride - o), gl.FLOAT, false, stride * 4, o * 4); gl.vertexAttribDivisor(a, 1);
    }
    gl.bindVertexArray(null);
    return {
      data, n: 0, stride, max,
      upload() { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * stride); },
      range(from, n) { // draw part of the buffer
        if (n <= 0) return;
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        const point = (first) => { for (let a = 0, o = 0; o < stride; a++, o += 4) gl.vertexAttribPointer(a, Math.min(4, stride - o), gl.FLOAT, false, stride * 4, (first * stride + o) * 4); };
        point(from); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); point(0);
      },
      draw(verts, mode = gl.TRIANGLE_STRIP) { if (!this.n) return; gl.bindVertexArray(vao); gl.drawArraysInstanced(mode, 0, verts, this.n); },
    };
  }
  function texture(w, h, internal, format, type, data, { linear = true, wrap = false, mips = 0 } = {}) {
    const t = make('Texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    const m = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m);
    if (mips) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, mips); gl.generateMipmap(gl.TEXTURE_2D); }
    return { t, w, h, internal, format, type, set(d) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, d); } };
  }
  const bind = (unit, t, target = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t.t ?? t); };
  return { gl, program, instances, texture, bind, hold, drop, make };
}
