// The press: takes flat ink shapes, prints them on paper with grain, bokashi and a slightly loose register.
import { carveFoliage, carveBeasts, carveMountain, carveRange, carveHills, carveShore, carveWood, carveCone, carveGorge, carveStacks } from './blocks.js';

const VS_FULL = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }`;

// Plank grain, paper fibre, blotch and baren speckle, baked once.
const FS_BAKE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; ${NOISE}
void main(){
  vec2 q=uv*vec2(5.,16.);
  float warp=fbm(vec2(q.x*.55,q.y*.22))*5.+fbm(q*vec2(.9,.35)+9.)*1.4;
  float d=1e3; for(int i=0;i<3;i++){ vec2 c=vec2(.9+float(i)*1.7,3.5+float(i)*4.6); vec2 e=(q-c)*vec2(.55,1.5); d=min(d,length(e)); }
  float rings=q.y*2.4+warp+3.2*exp(-d*.75);
  float g=.5+.5*sin(rings*6.283); g=pow(g,1.6)*.75+.25*vn(uv*vec2(26.,900.));
  float fib=0.; for(int i=0;i<4;i++){ float a=float(i)*.83+.2; vec2 r=mat2(cos(a),-sin(a),sin(a),cos(a))*uv; float n=vn(vec2(r.x*26.+float(i)*7.,r.y*520.)); fib=max(fib,smoothstep(.83,1.,n)*vn(r*40.+float(i))); }
  float blot=fbm(uv*7.);
  float sp=vn(uv*620.)*.6+vn(uv*310.+3.)*.4;
  o=vec4(g,fib,blot,sp);
}`;

const FS_SKY = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 c0; layout(location=1) out vec4 c1;
uniform vec3 top,mid,low,glow,sunCol; uniform vec4 sun; uniform float hz,asp,stars,band,phase,halo,seed; ${NOISE}
void main(){
  float y=(1.-uv.y)/hz; vec2 q=vec2(uv.x*asp,1.-uv.y);
  float wob=(vn(vec2(uv.x*5.+seed,2.))-.5)*.05;
  vec3 c=mix(mid,low,smoothstep(.35,.86,y+wob*.5)); c=mix(c,glow,smoothstep(.78,1.02,y+wob*.4)*.85);
  float t=1.-smoothstep(.03,.40,y+wob); c=mix(c,top,t*t*.96);
  float ed=1.-smoothstep(.0,.075,y+wob*1.4); c=mix(c,top*.62,ed*band);
  float lit=1.;
  float d=length(q-sun.xy)-sun.z; float aa=fwidth(d);
  float disc=smoothstep(aa,-aa,d);
  // phase runs -1..1: the shadow slides off one side and on again from the other
  float shade=smoothstep(-aa,aa,sun.z-length((q-sun.xy)-vec2(phase*2.05*sun.z,0.)));
  c+=(sunCol-c)*halo*sun.w*smoothstep(-.012,.0,d)*(.34*exp(-max(d,0.)/(sun.z*.9))+.16*exp(-max(d,0.)/(sun.z*3.4)));
  if(abs(phase)<1.) c=mix(c,mix(c,sunCol,.07),disc*sun.w);
  disc*=abs(phase)<1.?1.-shade:1.;
  c=mix(c,sunCol,disc*sun.w);
  if(stars>.01){ vec2 g=q*26.; vec2 id=floor(g); float r=h21(id+seed); vec2 o=fract(g)-.5-.35*(vec2(h21(id+3.),h21(id+7.))-.5)*2.; float s=smoothstep(.05,.02,length(o))*step(.86,r)*(1.-smoothstep(.3,.75,y)); c=mix(c,vec3(.93,.92,.84),s*stars*(1.-disc)); }
  // the river of heaven shows when the moon does not
  if(stars>.7){ vec2 e=q-vec2(asp*.5,.2); float a=e.x*.42+e.y+.05*sin(q.x*3.+seed)+(vn(q*7.+seed)-.5)*.1, w=exp(-a*a*150.), n=.6*vn(q*vec2(9.,13.)+seed)+.4*vn(q*vec2(26.,34.)+seed);
    float cloud=w*.5+.5*smoothstep(.62,.75,n+w*.45)*w; cloud*=1.-.75*exp(-pow((a+.012)*40.,2.))*smoothstep(.35,.6,vn(q*6.+seed*2.));
    float m=(stars-.7)*2.*(1.-smoothstep(.45,.9,y)); c=mix(c,vec3(.56,.68,.76),cloud*m*.44);
    vec2 g=q*70.; vec2 id=floor(g); float r=h21(id+seed+9.); c=mix(c,vec3(.93,.92,.84),smoothstep(.13,.04,length(fract(g)-.5-.3*(vec2(h21(id+3.),h21(id+7.))-.5)))*step(1.-.22*w,r)*m*.8); }
  c0=vec4(c,1.); c1=vec4(0.,.95*(1.-disc*.7),lit,1.);
}`;

const VS_SHEET = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec2 res; out vec2 q; out vec2 px;
void main(){ q=p*.5+.5; px=box.xy+vec2(q.x,1.-q.y)*box.zw; gl_Position=vec4(px/res*vec2(2,-2)+vec2(-1,1),0,1); }`;
// One long block of scenery, upright or as its reflection.
const FS_SHEET = `#version 300 es
precision highp float; in vec2 q; in vec2 px; layout(location=0) out vec4 c0; layout(location=1) out vec4 c1;
uniform sampler2D tex; uniform vec4 map; uniform vec3 dark,pale,foot,cap,light; uniform vec4 opt; uniform vec2 res; uniform float time,grain,fade;
// opt: cap amount, foot fade start, line, reflect
void main(){
  vec2 u=vec2(q.x*map.x+map.y,1.-q.y);
  float a=1.;
  if(opt.w>0.){ u.y=1.-u.y; float d=u.y; u.x+=(sin(px.y*.32+time*.9)*.5+sin(px.y*.11-time*.5))*map.x*2.4/res.x*(1.+(1.-d)*2.); a=opt.w*smoothstep(0.02,.35,u.y)*(.75+.25*step(0.,sin(px.y*.55+sin(px.x*.012)*3.))); if(u.y>1.)discard; }
  vec4 s=texture(tex,u); if(map.z>0.&&(u.x<0.||u.x>1.)) s=vec4(0);
  vec3 c=mix(dark,pale,s.r); c=mix(c,foot,smoothstep(opt.y,1.,u.y)); c=mix(c,cap,s.b*opt.x);
  a*=s.a*fade; c0=vec4(c*light*a,a); c1=vec4(s.g*opt.z*a*(1.-smoothstep(opt.y,1.,u.y)*.8),grain*a,0.,a);
}`;

const FS_WATER = `#version 300 es
precision highp float; in vec2 q; in vec2 px; layout(location=0) out vec4 c0; layout(location=1) out vec4 c1;
uniform vec3 far,near,glow; uniform vec4 sun; uniform vec2 res; uniform float time,cam,wind; ${NOISE}
void main(){
  float y=1.-q.y; vec3 c=mix(far,near,smoothstep(.0,.62,y)); c=mix(c,near*.8,smoothstep(.75,1.,y)*.5);
  float x=px.x+cam;
  float dx=abs(px.x-sun.x*res.y); float path=smoothstep(sun.z*res.y*(1.+y*.8),0.,dx)*(.5+.5*step(.0,sin(px.y*.42+vn(vec2(px.x*.02,px.y*.3))*6.)));
  c=mix(c,glow,path*sun.w*.8*(1.-y*.6));
  float n=vn(vec2(x*.006,px.y*.34+time*.12)); float n2=vn(vec2(x*.018+4.,px.y*.62-time*.16));
  float l=smoothstep(.72+.1*(1.-y),.8,n*.62+n2*.5)*(.2+.8*y);
  c=mix(c,mix(c,vec3(1.),.42),l*.6);
  c0=vec4(c,1.); c1=vec4(0.,.8,1.,1.);
}`;

const VS_INK = `#version 300 es
in vec2 pos,uv,posN,uvN; in vec4 a0,a1,a2,mi,b0,b1,b2; uniform vec2 res; uniform float on; out vec2 q; out vec4 c0i,c1i,cap,misc; out vec2 px;
// Every corner comes as it is and as it will be in a moment; \`on\` is how far that moment has gone.
void main(){ q=mix(uv,uvN,on); px=mix(pos,posN,on); c0i=mix(a0,b0,on); c1i=mix(a1,b1,on); cap=mix(a2,b2,on); misc=mi*vec4(255.,1.,1.,1.); gl_Position=vec4(px/res*vec2(2,-2)+vec2(-1,1),0,1); }`;
// kind 0 foliage, 1 beast, 2 limb, 3 ground, 4 mist, 5 disc
const FS_INK = `#version 300 es
precision highp float; in vec2 q; in vec4 c0i,c1i,cap,misc; in vec2 px; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2D leaves,beasts; uniform vec3 light; uniform float dpr,time; ${NOISE}
void main(){
  int k=int(misc.x+.5); vec3 c; float a,l=0.; float grain=c1i.a; float self=misc.z;
  if(k<=1){
    vec4 s=k==0?texture(leaves,q):texture(beasts,q); if(s.a<.01) discard;
    a=s.a; c=mix(c0i.rgb,c1i.rgb,s.r); float m=s.b*cap.a; c=mix(c,cap.rgb,m); l=s.g*misc.y*(1.-m*.85); if(k==1) self=max(self,s.b*misc.w);
  } else if(k==2){
    float w=1./max(fwidth(q.y),1e-4); float v=abs(q.y); a=smoothstep(0.,1.2,(1.-v)*w+.6);
    float half_=w; float side=q.y*.5+.5;
    float n=vn(vec2(q.x*2.1,1.)); float lw=(.75+.8*n+.55*side)*dpr; l=1.-smoothstep(lw-.7,lw+.7,(1.-v)*w);
    c=mix(c1i.rgb,c0i.rgb,smoothstep(.40,.44,side+.22*(vn(vec2(q.x*1.7,side*2.))-.5)));
    if(w>5.*dpr){ int b=int(misc.w*255.+.5); float t=0.;
      if(b==0){ vec2 g=vec2(q.x*1.15,q.y*1.6); g.x+=floor(g.y)*.5; vec2 f=fract(g)-.5; float r=length(f*vec2(1.,1.15)+.12*(vec2(vn(g*3.),vn(g*3.+5.))-.5)); t=smoothstep(.36,.42,r)*smoothstep(.62,.5,r); }
      else if(b==1){ t=smoothstep(.66,.8,vn(vec2(q.x*.55,q.y*7.+vn(vec2(q.x*.7,3.))*1.5))); }
      else if(b==4){ t=0.; }
      else if(b==2){ t=smoothstep(.7,.8,vn(vec2(q.x*7.,q.y*1.3+4.)))*smoothstep(.45,.6,vn(vec2(q.x*2.2,q.y*3.))); }
      else { t=smoothstep(.72,.84,vn(vec2(q.x*2.2,q.y*3.2))); }
      l=max(l,t*.55*smoothstep(5.*dpr,11.*dpr,w)); }
    if(int(misc.w*255.+.5)==4){ float f=fract(q.x/2.3); l=max(l,(1.-smoothstep(.0,.05,f))*.9); c=mix(c,c1i.rgb,smoothstep(.93,.98,f)*.8); }
    if(w<2.4*dpr) l=max(l,1.-smoothstep(1.2*dpr,2.4*dpr,w));
    float sn=cap.a*smoothstep(.2,-.35,q.y+.5*(vn(vec2(q.x*1.6,7.))-.5)); 
    c=mix(c,cap.rgb,sn); l*=1.-sn*.75*step(q.y,.4); l*=misc.y;
  } else if(k==3){
    float d=q.y; float aa=1.; a=smoothstep(-aa,aa,d+.5);
    float dd=d+16.*dpr*(vn(vec2(q.x*.008/dpr,2.))-.5); c=mix(c0i.rgb,c1i.rgb,smoothstep(0.,58.*dpr,dd)); c=mix(c,c0i.rgb*.92,smoothstep(80.*dpr,200.*dpr,d)*.8);
    c=mix(c,cap.rgb,cap.a*(.55+.45*smoothstep(.35,.6,vn(px*.05/dpr))));
    float lw=(.35+2.1*vn(vec2(q.x*.009/dpr,9.)))*dpr; l=(1.-smoothstep(lw-.6,lw+.6,d))*misc.y;
    // short cuts of the knife, for turf
    vec2 tk=vec2(q.x/(17.*dpr),d/(10.*dpr)); float rw=floor(tk.y); tk.x+=rw*.47+vn(vec2(rw,3.))*4.; vec2 ti=vec2(floor(tk.x),rw); float th=h21(ti); vec2 tf=fract(tk)-vec2(.5,.5); tf.x+=tf.y*(th-.5)*1.4;
    float cut=smoothstep(.09,.03,abs(tf.x))*smoothstep(.5,.1,abs(tf.y))*step(.72,th*(.6+.8*vn(vec2(q.x*.004/dpr,d*.02/dpr)))+.12)*step(1.,rw);
    c=mix(c,c0i.rgb*.8,cut*.55*misc.w*(1.-cap.a*.7));
  } else if(k==4){
    // q.x -1..1 along, q.y -1..1 across; misc.y = end roundness in units of half height
    float asp=misc.w*255.; vec2 e=vec2(max(abs(q.x)*asp-(asp-1.),0.),q.y); float r=length(e); float w=fwidth(q.y);
    a=misc.y>.5?smoothstep(1.,1.-1.5*w,r)*mix(.12,1.,smoothstep(.95,-.5,q.y)):(1.-smoothstep(0.,1.,abs(q.y)))*(1.-smoothstep(.75,1.,abs(q.x))); a*=a>0.?1.:0.; c=c0i.rgb; a*=c0i.a; self=1.; o0=vec4(c*a,a); o1=vec4(0.,grain*a,a,a); return;
  } else if(k==6){ float r=length(q); a=max(0.,1.-r); a*=a*c0i.a; o0=vec4(c0i.rgb*a,a*.25); o1=vec4(0.,0.,a*.5,0.); return;
  } else if(k==7){ float r=length(q); if(q.y>0.||r>1.||r<.84) discard; int b=int((1.-r)/.16*6.); c=b==0?vec3(.80,.33,.27):b==1?vec3(.90,.60,.32):b==2?vec3(.94,.85,.52):b==3?vec3(.50,.68,.48):b==4?vec3(.36,.53,.72):vec3(.50,.42,.64); a=smoothstep(1.,.985,r)*smoothstep(.84,.86,r)*(.35+.65*smoothstep(0.,-.55,q.y)); self=1.;
  } else { float r=length(q); float w=fwidth(r); a=smoothstep(1.,1.-w*1.5,r); c=c0i.rgb; }
  a*=c0i.a; if(a<.004) discard;
  c*=mix(light,vec3(1.),self);
  o0=vec4(c*a,a); o1=vec4(clamp(l,0.,1.)*a,grain*a,self*a,a);
}`;

const FS_COPY = `#version 300 es
precision highp float; layout(location=0) out vec4 c0; layout(location=1) out vec4 c1; uniform sampler2D C0,C1;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); c0=texelFetch(C0,p,0); c1=texelFetch(C1,p,0); }`;

const FS_PRESS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D C0,C1,tex; uniform vec2 res,off; uniform vec4 pic; uniform vec3 ink,paper; uniform float dpr,time,rain,snowing,slant,flash,night,seed,edge; ${NOISE}
float streaks(vec2 p,float ang,float w,float sp,float dens,float s){
  float c=cos(ang),sn=sin(ang); vec2 r=vec2(p.x*c+p.y*sn,-p.x*sn+p.y*c); r/=dpr; float col=floor(r.x/w); float h=h21(vec2(col,s)); float x=(fract(r.x/w)-.5-.5*(h-.5))*w;
  float len=190.+260.*h21(vec2(col,s+3.)); float y=r.y-time*sp*(.8+.4*h); float cell=floor(y/len+h*7.); float on=step(h21(vec2(col,cell+s)),dens); float f=fract(y/len+h*7.);
  return on*smoothstep(.75,.25,abs(x))*smoothstep(0.,.08,f)*smoothstep(1.,.7,f); }
float flakes(vec2 p,float sz,float sp,float s){
  p/=dpr; p.x+=slant*60.*sin(time*.21+s)+p.y*slant*.5+sin(p.y*.012+time*.6+s)*14.; p.y-=time*sp; vec2 g=p/sz; vec2 id=floor(g); float h=h21(id+s); vec2 c=vec2(.25+.5*h,.25+.5*h21(id+s+9.)); vec2 d=(fract(g)-c)*sz; float r=(1.1+2.6*h21(id+s+4.))*sz/64.*1.15; float an=atan(d.y,d.x); r*=1.+.12*sin(an*5.+h*20.); return smoothstep(r+.6,r-.4,length(d))*step(.32,h); }
void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*res; vec2 g=px/dpr/900.;
  vec4 t=texture(tex,g*vec2(.62,.62)+seed); vec4 t2=texture(tex,g*2.3+.37); 
  vec3 sheet=paper*(1.-.05*(t.b-.5))*(1.+.028*(t2.a-.5))+vec3(.045,.04,.03)*t2.g-vec3(.02,.03,.05)*texture(tex,g*1.7+.6).g*.8;
  vec2 lo=pic.xy, hi=pic.xy+pic.zw; float wob=(vn(px*.012/dpr)-.5)*2.4*dpr+(vn(px*.22/dpr)-.5)*.7*dpr;
  vec2 dd=min(px-lo,hi-px); float ins=min(dd.x,dd.y)+wob*edge;
  float inside=smoothstep(-.6,.6,ins);
  vec2 q=(px-pic.xy)/pic.zw; q.y=1.-q.y;
  vec3 col=sheet;
  if(inside>0.){
    vec2 one=1./pic.zw;
    vec4 a=texture(C0,q+off*one*dpr); vec4 b=texture(C1,q); vec4 b2=texture(C1,q+off*one*dpr);
    float gr=b2.g; 
    vec3 pig=a.rgb;
    float plank=t.r*.62+.38*texture(tex,g*vec2(1.3,1.9)+.13).r;
    gr*=1.-.45*night; float dens=1.-gr*(.17*(plank-.35)+.10*(t.b-.5)); dens-=.10*smoothstep(.62,.9,t2.a)*(.4+.6*gr);
    // ink gathers at the lip of a block
    vec4 n1=texture(C0,q+(off+vec2(1.6,0.))*one*dpr), n2=texture(C0,q+(off+vec2(0.,1.6))*one*dpr); float lip=clamp(length(a.rgb-n1.rgb)+length(a.rgb-n2.rgb),0.,1.);
    pig*=1.-.10*lip*(1.-b.r);
    vec3 lum=pig; vec3 pr=mix(vec3(1.),lum,clamp(dens,0.,1.08));
    col=pr*mix(vec3(1.),sheet/paper*vec3(1.,.985,.95),.9);
    float line=b.r*(.94-.25*smoothstep(.6,.95,t2.a)); col=mix(col,ink*(.9+.2*t2.a),line);
    if(rain>.01){ float an=.14+slant*.35; float r1=streaks(px,an,15.,900.,.62,1.),r2=streaks(px,an+.045,23.,760.,.5,7.); vec3 rc=mix(ink*1.3,vec3(.62,.70,.80),night); col=mix(col,rc,clamp(r1*.42+r2*.30,0.,1.)*rain); }
    if(snowing>.01){ float f=max(flakes(px,64.,34.,1.),max(flakes(px,96.,46.,5.),flakes(px,40.,22.,9.)*.9)); col=mix(col,sheet*mix(vec3(1.02),vec3(.72,.8,.95),night*.7),f*snowing); }
    col=mix(col,vec3(1.),flash);
    // a thin keyline frames the picture
    float fr=smoothstep(1.9*dpr,1.0*dpr,abs(ins-1.*dpr)); col=mix(col,ink,fr*.85*(.75+.25*t2.a));
    col=mix(sheet,col,inside);
  } else { // the block presses a faint hollow round itself
    col*=1.-.05*smoothstep(-7.*dpr,0.,ins); }
  o=vec4(pow(col,vec3(1.)),1.);
}`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1} ${l}`).slice(0, 30).join('\n'));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

const QUADS = 36000, WORDS = 32; // 32-bit words to a quad
export function createPress(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is needed');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const texture = (img, wrap) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t, w: img.w, h: img.h, cols: img.cols, rows: img.rows };
  };
  const tex = { leaves: texture(carveFoliage()), beasts: texture(carveBeasts()), mount: texture(carveMountain()), cone: texture(carveCone()), wood: texture(carveWood(), true), gorge: texture(carveGorge(), true), stacks: texture(carveStacks(), true), range: texture(carveRange(), true), hills: texture(carveHills(), true), shore: texture(carveShore(), true) };
  const P = { sky: program(gl, VS_FULL, FS_SKY), sheet: program(gl, VS_SHEET, FS_SHEET), water: program(gl, VS_SHEET, FS_WATER), ink: program(gl, VS_INK, FS_INK), press: program(gl, VS_FULL, FS_PRESS), copy: program(gl, VS_FULL, FS_COPY), bake: program(gl, VS_FULL, FS_BAKE) };

  const full = gl.createVertexArray(); gl.bindVertexArray(full);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  for (const k of ['sky', 'sheet', 'water', 'press', 'copy', 'bake']) { const l = gl.getAttribLocation(P[k].p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }

  // Two sets of quads side by side: as things are, and as they will be.
  const NEXT = QUADS * WORDS, F = new Float32Array(NEXT * 2), U = new Uint32Array(F.buffer), corners = gl.createBuffer();
  const block = (is, will) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    for (const [vbo, names] of [[is, ['pos', 'uv', 'a0', 'a1', 'a2', 'mi']], [will, ['posN', 'uvN', 'b0', 'b1', 'b2']]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      names.forEach((name, i) => { const l = gl.getAttribLocation(P.ink.p, name); gl.enableVertexAttribArray(l); if (i < 2) gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 32, i * 8); else gl.vertexAttribPointer(l, 4, gl.UNSIGNED_BYTE, true, 32, 8 + i * 4); });
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners); gl.bindVertexArray(null); return { is, will, vao };
  };
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, NEXT * 4, gl.DYNAMIC_DRAW);
  const fresh = block(vbo, vbo), idx = new Uint32Array(QUADS * 6);
  for (let i = 0; i < QUADS; i++) idx.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
  gl.bindVertexArray(fresh.vao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);

  // The colours, and beside them how much line and how much grain.
  const target = (w, h, n = 2, mip = false) => {
    const fb = gl.createFramebuffer(), ts = []; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (let i = 0; i < n; i++) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(w)) : 1, i ? gl.RG8 : gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = mip ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); ts.push(t);
    }
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, ts, w, h, free() { gl.deleteFramebuffer(fb); ts.forEach((t) => gl.deleteTexture(t)); } };
  };
  const paper = target(1024, 1024, 1, true);
  gl.viewport(0, 0, 1024, 1024); gl.disable(gl.BLEND); gl.useProgram(P.bake.p); gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindTexture(gl.TEXTURE_2D, paper.ts[0]); gl.generateMipmap(gl.TEXTURE_2D);

  const set = (prog, vals) => { for (const k in vals) { const l = prog.u[k], v = vals[k]; if (l === undefined) continue; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); } };
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
  let cur = null, n = 0, side = 0;

  const press = {
    gl, tex, F, U, target,
    begin(t) { cur = t; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.disable(gl.BLEND); n = 0; },
    // Starts from a picture already printed.
    copy(t) { gl.useProgram(P.copy.p); bind(0, t.ts[0], P.copy.u.C0); bind(1, t.ts[1], P.copy.u.C1); gl.bindVertexArray(full); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
    sky(v) { gl.useProgram(P.sky.p); set(P.sky, v); gl.bindVertexArray(full); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
    sheet(t, v) { gl.useProgram(P.sheet.p); set(P.sheet, { ...v, res: [cur.w, cur.h] }); bind(0, t.t, P.sheet.u.tex); gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    water(v) { gl.useProgram(P.water.p); set(P.water, { ...v, res: [cur.w, cur.h] }); gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    get count() { return n; },
    // Reserves one quad; returns its offset in 32-bit words, or -1 when the block is full.
    quad() { return n < QUADS ? side + n++ * WORDS : -1; },
    // Lays one thing down as it is and as it will be. If that takes a different number of quads it does not move.
    twice(is, will) { const a = n; is(); const m = n; n = a; side = NEXT; will(); side = 0; if (n !== m) F.copyWithin(a * WORDS, NEXT + a * WORDS, NEXT + n * WORDS); },
    block: () => block(gl.createBuffer(), gl.createBuffer()),
    // Hands what was laid twice over to a block, to be printed until it is laid again.
    keep(b) { for (const [to, at] of [[b.is, 0], [b.will, NEXT]]) { gl.bindBuffer(gl.ARRAY_BUFFER, to); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(at, at + n * WORDS), gl.DYNAMIC_DRAW); } n = 0; },
    // Prints runs of quads, back to front: which block (none: those just laid), the first, how many, how far on.
    ink(v, runs = [[null, 0, n, 0]]) {
      if (!runs.length) return;
      gl.useProgram(P.ink.p); set(P.ink, { ...v, res: [cur.w, cur.h] }); bind(0, tex.leaves.t, P.ink.u.leaves); bind(1, tex.beasts.t, P.ink.u.beasts);
      if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, F.subarray(0, n * WORDS)); }
      for (const [b, from, count, on] of runs) if (count) { gl.bindVertexArray((b ?? fresh).vao); gl.uniform1f(P.ink.u.on, on); gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_INT, from * 24); }
      n = 0;
    },
    pull(t, out, v) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null); const w = out ? out.w : canvas.width, h = out ? out.h : canvas.height;
      gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(P.press.p); set(P.press, { ...v, res: [w, h] });
      bind(0, t.ts[0], P.press.u.C0); bind(1, t.ts[1], P.press.u.C1); bind(2, paper.ts[0], P.press.u.tex);
      gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    read(out) { const d = new Uint8ClampedArray(out.w * out.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.readPixels(0, 0, out.w, out.h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; },
    // The same without waiting for it.
    readSoon(out, done) {
      const b = gl.createBuffer(), d = new Uint8ClampedArray(out.w * out.h * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, d.length, gl.STREAM_READ);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.readPixels(0, 0, out.w, out.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const over = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      const look = () => {
        if (gl.clientWaitSync(over, 0, 0) === gl.TIMEOUT_EXPIRED) { setTimeout(look, 8); return; }
        gl.deleteSync(over); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); done(d);
      };
      setTimeout(look, 8);
    },
  };
  return press;
}
export const rgba = (c, a = 1) => (Math.max(0, Math.min(255, c[0])) | (Math.max(0, Math.min(255, c[1])) << 8) | (Math.max(0, Math.min(255, c[2])) << 16) | ((a < 0 ? 0 : a > 1 ? 255 : a * 255 | 0) << 24)) >>> 0;
export const raw = (a, b, c, d) => ((a | 0) | ((b * 255 | 0) << 8) | ((c * 255 | 0) << 16) | ((d | 0) << 24)) >>> 0;
