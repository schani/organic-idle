// Small WebGL2 helpers.
export function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n' + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 3}: ${l}`).join('\n'));
    return s;
  };
  const program = (vs, fs, attribs = {}) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    for (const [k, i] of Object.entries(attribs)) gl.bindAttribLocation(p, i, k);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', ''); u[name] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
    return { p, u };
  };
  const F = {
    [gl.FLOAT]: 'uniform1f', [gl.FLOAT_VEC2]: 'uniform2fv', [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv', [gl.INT]: 'uniform1i', [gl.SAMPLER_2D]: 'uniform1i',
  };
  const use = (pr, values) => {
    gl.useProgram(pr.p);
    let unit = 0;
    for (const k in values) {
      const u = pr.u[k]; if (!u) continue;
      const v = values[k];
      if (u.t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex ?? v); gl.uniform1i(u.l, unit++); }
      else if (u.t === gl.FLOAT && typeof v !== 'number') gl.uniform1fv(u.l, v);
      else gl[F[u.t]](u.l, v);
    }
  };
  const texture = (w, h, { ifmt = gl.RGBA8, fmt = gl.RGBA, type = gl.UNSIGNED_BYTE, min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, data = null } = {}) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (min === gl.LINEAR_MIPMAP_LINEAR) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex: t, w, h };
  };
  const HDR = { ifmt: gl.R11F_G11F_B10F, fmt: gl.RGB, type: gl.HALF_FLOAT };
  const target = (w, h, opts = HDR) => {
    const t = texture(w, h, opts), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    return { ...t, fb, free() { gl.deleteTexture(t.tex); gl.deleteFramebuffer(fb); } };
  };
  // a target with a second picture beside the first
  const twin = (w, h) => {
    const a = target(w, h), b = texture(w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b.tex, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return { ...a, beside: b, free() { a.free(); gl.deleteTexture(b.tex); } };
  };
  const msaa = (w, h, samples = 4) => {
    const fb = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, HDR.ifmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { fb, w, h, free() { gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(fb); } };
  };
  const empty = gl.createVertexArray();
  const full = (pr, values, t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    if (t) gl.viewport(0, 0, t.w, t.h); else gl.viewport(0, 0, canvas.width, canvas.height);
    use(pr, values); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const FULL_VS = 'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
  const buffer = (data, usage = gl.STATIC_DRAW, target_ = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target_, b); gl.bufferData(target_, data, usage); return b; };
  return { gl, program, use, texture, target, twin, msaa, full, buffer, FULL_VS, empty };
}
