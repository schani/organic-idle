const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
const NOISE = `
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+17.7)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

export const quadVS = HEAD + `
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;

// strokes laid into the relief: rgb0 = direction (doubled angle) and cross-section, rgb1 = tone, -, etching angle
export const strokeVS = HEAD + `
layout(location=0) in vec2 a_p; layout(location=1) in vec2 a_n; layout(location=2) in vec2 a_h; layout(location=3) in float a_id; layout(location=4) in vec4 a_m;
uniform vec4 u_xf; uniform float u_px,u_gap,u_grow;
flat out vec4 m; out vec2 v_n; out float v_d,v_h;
void main(){
  float side=(gl_VertexID&1)==1?1.:-1., h=a_h.x*u_px;
  float e=a_h.x>0.&&a_h.y<u_grow?max(h,.5)+.75+u_gap:0.;
  vec2 p=a_p+a_n*side*e/u_px;
  v_d=side*e*length(a_n); v_h=h+u_gap; v_n=a_n; m=vec4(a_m.x/255.,a_m.y,a_m.zw/255.);
  gl_Position=vec4(p*u_xf.xy+u_xf.zw,0,1);
}`;
export const strokeFS = HEAD + `
flat in vec4 m; in vec2 v_n; in float v_d,v_h; uniform float u_gap,u_tone;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  float w=max(v_h,.5), c=u_gap>0.?smoothstep(w+.7,w-1.2*u_gap*.5,abs(v_d)):clamp(w+.5-abs(v_d),0.,1.)*min(1.,v_h*2.+.15);
  vec2 t=normalize(vec2(v_n.y,-v_n.x)); vec2 d=vec2(t.x*t.x-t.y*t.y,2.*t.x*t.y);
  o0=vec4(d*.5+.5,clamp(v_d/w,-1.,1.)*.5+.5,c);
  o1=vec4(m.x*u_tone*mod(m.y,128.)/127.,m.w>.75&&m.w<.85?u_tone:0.,m.z,o0.a);
}`;

// the same strokes, lit from inside while a spike runs through them
export const sparkVS = HEAD + `
layout(location=0) in vec2 a_p; layout(location=1) in vec2 a_n; layout(location=2) in vec2 a_h; layout(location=3) in float a_id; layout(location=4) in vec4 a_m;
uniform vec4 u_xf; uniform float u_px,u_now,u_sel,u_hush; uniform vec3 u_e0,u_e1,u_i0,u_i1,u_ember; uniform sampler2D u_spk;
out vec3 v_c; out float v_d,v_h;
void main(){
  int id=int(a_id+.5); vec4 age=u_now-texelFetch(u_spk,ivec2(id%40,id/40),0);
  vec4 m=vec4(a_m.x/255.,a_m.y,a_m.zw/255.); bool axon=m.w>.75, soma=m.w<.1; float sel=abs(a_id-u_sel)<.5?1.:0.;
  float near=min(min(age.x,age.y),min(age.z,age.w));
  if(near>60.&&sel<.5){ gl_Position=vec4(2.,2.,2.,1.); v_c=vec3(0); v_d=0.; v_h=0.; return; }
  float tau=a_h.y*(axon?1.:.2), k=axon?.95:soma?3.6:2.4, g=0.;
  vec4 a=age-tau; vec4 lit=smoothstep(vec4(-.3),vec4(.12),a)*exp(-max(a,0.)/k);
  g=dot(lit,vec4(1)); g=g/(1.+.22*g);
  g*=axon?1.7:soma?2.3:.72*exp(-a_h.y*.10);
  // metal stays warm for a while
  g+=(soma?.17:axon?.014:.035)*exp(-near/(soma?13.:20.));
  g+=sel*(axon?.8:.7);
  float w=smoothstep(.05,.9,g); vec3 hot=m.y>127.5?mix(u_i0,u_i1,w):mix(u_e0,u_e1,w);
  hot=mix(hot,u_ember,.85*smoothstep(3.,11.,near)*(1.-sel));   // white at the front, embers behind: it shows which way it ran
  v_c=mix(hot,mix(vec3(1.),u_e1,.35),clamp(g*.3-.15,0.,.75))*max(g-.02,0.)*(.18+.82*max(m.x,sel))*2.2*(1.-.72*u_hush*(1.-sel));
  float side=(gl_VertexID&1)==1?1.:-1., h=a_h.x*u_px, e=a_h.x>0.?max(h,.35)+.75:0.;
  v_d=side*e; v_h=h;
  gl_Position=vec4((a_p+a_n*side*e/u_px)*u_xf.xy+u_xf.zw,0,1);
}`;
export const sparkFS = HEAD + `
in vec3 v_c; in float v_d,v_h; out vec4 o;
void main(){ float w=max(v_h,.35); o=vec4(v_c*clamp(w+.4-abs(v_d),0.,1.)*min(1.,v_h*1.5+.3),1.); }`;

// a memory running: bright at the head, warm behind it
export const flareVS = HEAD + `
layout(location=0) in vec2 a_p; layout(location=1) in vec2 a_n; layout(location=2) in vec2 a_h;
uniform vec4 u_xf; uniform float u_px; out float v_d,v_h,v_f;
void main(){ float side=(gl_VertexID&1)==1?1.:-1., h=a_h.x*u_px, e=a_h.x>0.?h+1.5:0.; v_d=side*e; v_h=h; v_f=a_h.y; gl_Position=vec4((a_p+a_n*side*e/u_px)*u_xf.xy+u_xf.zw,0,1); }`;
export const flareFS = HEAD + `
in float v_d,v_h,v_f; uniform vec4 u_run; uniform vec3 u_hot; out vec4 o;
void main(){ float back=(u_run.y-v_f)*u_run.z, in0=(v_f-u_run.x)*u_run.z; if(back<-.03||in0<-.01) discard;
  float head=exp(-max(back,0.)*16.), core=exp(-v_d*v_d/(v_h*v_h+.01)*1.6)*smoothstep(v_h+1.5,v_h,abs(v_d));
  o=vec4(u_hot*core*(.62+2.3*head)*smoothstep(-.03,0.,back)*u_run.w,1.); }`;

// gold dust: what is remembered, and what the hand has just laid
export const dustVS = HEAD + `
layout(location=0) in vec4 a_p; layout(location=1) in vec4 a_c;
uniform vec4 u_xf,u_lamp; uniform float u_dpr,u_cool; uniform vec3 u_gold,u_moon;
out vec3 v_c;
void main(){
  gl_Position=vec4(a_p.xy*u_xf.xy+u_xf.zw,0,1);
  vec3 L=vec3(u_lamp.xy-a_p.xy,u_lamp.z), H=normalize(normalize(L)+vec3(0,0,1));
  float an=a_p.w*6.2832; vec3 n=normalize(vec3(cos(an),sin(an),1.9));
  float s=pow(max(dot(n,H),0.),40.)*1.6/(1.+dot(L,L)*1.2);
  vec3 gold=mix(u_gold*vec3(1.,1.1,1.35),u_moon,u_cool*.75);
  v_c=gold*(a_c.x*(.16+s)+a_c.y*1.4);
  gl_PointSize=a_p.z*u_dpr;
}`;
export const dustFS = HEAD + `
in vec3 v_c; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=max(abs(q.x)+abs(q.y)*.6,abs(q.y)); o=vec4(v_c*smoothstep(1.,.55,d),0.); }`;

export const downFS = HEAD + `
in vec2 uv; uniform sampler2D u_a; uniform vec2 u_t; out vec4 o;
void main(){ vec4 s=texture(u_a,uv)*4.; s+=texture(u_a,uv+u_t*vec2(1,1))+texture(u_a,uv+u_t*vec2(-1,1))+texture(u_a,uv+u_t*vec2(1,-1))+texture(u_a,uv+u_t*vec2(-1,-1)); o=s/8.; }`;
export const upFS = HEAD + `
in vec2 uv; uniform sampler2D u_a; uniform vec2 u_t; uniform float u_k; out vec4 o;
void main(){ vec4 s=vec4(0); s+=texture(u_a,uv+u_t*vec2(-2,0))+texture(u_a,uv+u_t*vec2(2,0))+texture(u_a,uv+u_t*vec2(0,2))+texture(u_a,uv+u_t*vec2(0,-2));
  s+=2.*(texture(u_a,uv+u_t*vec2(-1,1))+texture(u_a,uv+u_t*vec2(1,1))+texture(u_a,uv+u_t*vec2(1,-1))+texture(u_a,uv+u_t*vec2(-1,-1))); o=vec4(s.rgb/12.*u_k,1.); }`;

// the lacquer itself, painted once: r worn red, g cracks, b flake direction (on the gold screen, its grain), a flake
export const groundFS = HEAD + NOISE + `
in vec2 uv; uniform vec4 u_wo; uniform vec2 u_wh; uniform float u_px,u_day; out vec4 o;
vec2 vor(vec2 p){ vec2 n=floor(p),f=fract(p); vec2 mg,mr; float md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),r=g+h2(n+g)-f; float d=dot(r,r); if(d<md){ md=d;mr=r;mg=g; } }
  float e=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),r=g+h2(n+g)-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); } return vec2(e,h1(n+mg)); }
void main(){
  vec2 p=uv*u_wo.xy+u_wo.zw; 
  vec2 rp=mat2(.80,.60,-.60,.80)*p; vec2 wr=vec2(fbm(rp*2.3+1.),fbm(rp*2.3+8.))-.5;
  float a=fbm(rp*1.9+wr*2.2+3.), b=fbm(rp*vec2(5.,12.)+a*2.), c=fbm(rp*30.);
  float wear=smoothstep(.44,.74,a+.32*(b-.5)); wear*=.55+.45*smoothstep(.3,.62,c+.25*b);
  // hand of the brush that laid the lacquer
  wear+=.10*(fbm(p*vec2(2.,170.)+b)-.4);
  vec2 q=p+.03*vec2(fbm(p*9.),fbm(p*9.+7.)); vec2 v=vor(q*3.1);
  float thick=smoothstep(.35,.75,fbm(p*2.7+11.));
  float cr=(1.-smoothstep(.0,.0045,v.x))*thick; vec2 v2=vor(q*11.+4.); cr=max(cr,(1.-smoothstep(.0,.014,v2.x))*thick*thick*.55*step(.5,v.y));
  // sprinkled flakes, thicker in drifts
  float fl=0.,an=0.; float drift=smoothstep(.42,.78,fbm(p*1.7+20.)+.18*vn(p*6.));
  for(int k=0;k<2;k++){ float s=u_px/(k==0?3.2:5.5); vec2 g=p*s,i=floor(g); vec2 r=h2(i+float(k)*31.); float on=step(1.-(k==0?.10:.035)*drift-.0025,r.x);
    vec2 d=fract(g)-.5-(h2(i+9.)-.5)*.5; float th=r.y*6.28; d=mat2(cos(th),-sin(th),sin(th),cos(th))*d; float m=on*smoothstep(.36,.2,max(abs(d.x),abs(d.y)*1.5)); if(m>fl){ fl=m; an=h1(i+3.3); } }
  if(u_day>.5) an=vn(p*u_px*.45)*.5+vn(p*u_px*vec2(.09,.5))*.5;
  o=vec4(clamp(wear,0.,1.),cr,an,fl);
}`;
// its slow unevenness, small and once: rg crumpled leaf, b where hands have rubbed, a where the leaf is dull
export const roughFS = HEAD + NOISE + `
in vec2 uv; uniform vec4 u_wo,u_frame; uniform float u_px,u_day; out vec4 o;
void main(){
  vec2 p=uv*u_wo.xy+u_wo.zw, c=p*u_px, e=vec2(.6,0); bool mount=c.x<u_frame.x||c.y<u_frame.y||c.x>u_frame.z||c.y>u_frame.w;
  vec2 cg=vec2(vn(c*.05+e)-vn(c*.05-e),vn(c*.05+e.yx)-vn(c*.05-e.yx));
  o=vec4(cg*.5+.5,vn(p*(mount?70.:u_day>.5?40.:46.)),vn(p*7.+9.));
}`;

// The picture in two halves: the panel in its light, then what is inlaid in it and how the eye takes it.
// One pass does both, unless the panel is drawn with fewer pixels than the lettering.
const SCENE = HEAD + NOISE + `
in vec2 uv; out vec4 o;
uniform sampler2D u_g0,u_g1,u_gr,u_rough,u_e,u_b,u_b2,u_hud,u_trace,u_cap,u_body,u_panel;
uniform vec4 u_wo,u_lamp,u_frame,u_hdr,u_trc,u_cpr; uniform float u_cpa; uniform vec2 u_res; uniform float u_px,u_cool,u_dpr,u_time,u_hush,u_day,u_dim; uniform vec4 u_sheet; uniform vec3 u_gold,u_pale,u_bole,u_moon,u_under,u_worn,u_lampc,u_inkc,u_fire;
#define GOLD u_gold
#define PALE u_pale
#define BOLE u_bole
#define MOON u_moon
float an(vec2 T,vec3 H,float e){ float d=dot(T,H.xy); return pow(max(1.-d*d*1.9,0.),e); }
void main(){
  vec2 fc=vec2(uv.x,1.-uv.y)*u_res; // device px, y down
  vec2 p=uv*u_wo.xy+u_wo.zw;
  vec4 fr=vec4(fc.x-u_frame.x,fc.y-u_frame.y,u_frame.z-fc.x,u_frame.w-fc.y);
  float inside=min(min(fr.x,fr.y),min(fr.z,fr.w));
  bool mount=inside<0.;

  vec4 bd=texture(u_body,(p-u_sheet.xy)/u_sheet.zw); float blood=bd.r, calm=bd.g, flush=bd.b;
  float cool=mount?u_cool:max(max(u_cool,bd.a),smoothstep(.04,.55,calm));   // a soothed place goes silver, as sleep does

  // lights: a lamp that follows the hand, and what comes through a window
  vec3 L=vec3(u_lamp.xy-p,u_lamp.z); float d2=dot(L.xy,L.xy); vec3 l=normalize(L), H=normalize(l+vec3(0,0,1));
  vec3 lampC=mix(u_lampc,vec3(.62,.74,1.),cool)*u_lamp.w/(1.+d2*2.1)*(1.-.5*u_hush);

  // beaten leaf: squares with their own tilt, joined by seams
  vec2 lp=mat2(.998,-.06,.06,.998)*p*(mount?13.:8.5)+vec2(0.,.37*floor(p.x*3.)); vec2 li=floor(lp), lf=fract(lp); float lt=h1(li+5.);
  vec3 col;
`;
const PANEL = `
  vec4 g0=texture(u_g0,uv), g1=texture(u_g1,uv), gr=texture(u_gr,uv), rough=texture(u_rough,uv);
  vec3 l2=normalize(vec3(-.75,-.55,.62)), H2=normalize(l2+vec3(0,0,1)); vec3 winC=mix(mix(u_lampc,vec3(.45),.25)*.53,vec3(.26,.34,.52),cool)*(1.-.45*u_hush);

  vec2 tilt=(h2(li)-.5); float se=min(min(lf.x,1.-lf.x),min(lf.y,1.-lf.y))/(mount?13.:8.5)*u_px; 
  vec2 cg=rough.rg*2.-1.;

  vec3 glow=texture(u_b,uv).rgb*.5, wide=texture(u_b2,uv).rgb*.42;
  vec2 px2=vec2(18.)/u_res*u_dpr; float gx=dot(texture(u_b2,uv+vec2(px2.x,0)).rgb-texture(u_b2,uv-vec2(px2.x,0)).rgb,vec3(.4)), gy=-dot(texture(u_b2,uv+vec2(0,px2.y)).rgb-texture(u_b2,uv-vec2(0,px2.y)).rgb,vec3(.4));
  vec2 gd=vec2(gx,gy); float gm=length(gd); vec2 gn=gm>1e-5?gd/gm:vec2(1,0);

  if(!mount&&u_day>.5){
    // a gold screen: leaf laid in squares, worn to the red beneath, drawn on in ink
    float night=max(cool,.65*u_hush); vec3 N=normalize(vec3(tilt*.16+cg*.11,1.));
    float s3=pow(max(dot(N,H),0.),26.), w3=pow(max(dot(N,H2),0.),14.), df=max(dot(N,l),0.), wf=max(dot(N,l2),0.);
    float rub=smoothstep(.66,.95,gr.r+.22*rough.b); vec3 leaf=mix(u_under*(.88+.20*lt),u_worn,rub*.62);
    leaf*=(.90+.20*gr.b)*(1.-.24*smoothstep(1.3*u_dpr,0.,se)); leaf=mix(leaf,u_pale*.86,.25*smoothstep(.5,.9,gr.a));
    col=leaf*(lampC*(.40*df+1.05*s3)+winC*(1.05*wf+.45*w3)+.16)*mix(vec3(1.),vec3(.23,.29,.47),night);
    col*=1.-.30*gr.g; col+=u_worn*flush*.5;
    float inkb=g0.a*(1.-smoothstep(.05,.2,g1.r)); col=mix(col,col*vec3(.60,.56,.50),inkb*.8);
    float dark=smoothstep(.04,.16,g1.r)*g0.a, tone=g1.r/max(g0.a,.35);
    vec3 ink=mix(u_inkc*4.+col*.20,u_inkc,smoothstep(.35,.8,tone)); ink+=vec3(.05,.035,.02)*pow(max(H.z,0.),30.)*tone;
    float seam=step(.5,g1.g); ink=mix(ink,mix(vec3(.012,.055,.17),vec3(.42,.50,.66),night*.8)*(.5+.6*df)*(.7+.5*vn(p*u_px*.12/u_dpr)),seam);
    col=mix(col,ink,dark*(.35+.62*smoothstep(.12,.55,tone))*(1.-.5*u_hush*(1.-seam)));
    vec3 e=texture(u_e,uv).rgb; float f=max(e.r,max(e.g,e.b)); float warm=dot(glow+wide*.7,vec3(.4));
    col=mix(col,u_fire*mix(vec3(1.),vec3(.55,.75,1.6),night*.25)*(.55+.5*df+.8*night),clamp(1.-exp(-f*f*3.2),0.,.97));
    col=mix(col,col*vec3(1.05,.62,.42)+u_fire*.10,clamp(warm*1.1,0.,.65));
    col+=u_fire*night*(glow+wide*.5)*.6;
    float sh=smoothstep(0.,16.*u_dpr,min(fr.x,fr.y)); col*=.45+.55*sh; col*=.7+.3*smoothstep(0.,6.*u_dpr,inside);
    vec2 vg=(fc-u_res*.5)/u_res; col*=1.-.42*smoothstep(.10,.62,dot(vg,vg)*1.3);
  } else if(!mount){
    // lacquer: black over red, the red coming through where hands have rubbed it
    float worn=min(gr.r*(.25+1.05*blood)+flush*.7,1.4)*(1.-.75*calm);
    vec3 base=mix(u_under,mix(u_worn,vec3(.022,.014,.024),cool*.72),worn*.85);
    float ink=g0.a*(1.-smoothstep(.05,.2,g1.r)); base*=1.-.86*ink;
    float gloss=pow(max(H.z,0.),34.)*.05+pow(max(H.z,0.),260.)*.10;
    base+=u_worn*2.1*flush*(.45+.8*gr.r);
    col=base*(lampC*1.6+winC*.55+.18)+lampC*gloss*(.65+.5*gr.r*.6)*(1.-.5*ink);
    // light of the cells on the lacquer
    col+=wide*(u_worn*.9+.008+base*1.8);
    // sprinkled flakes
    float fa=gr.b*6.2832; vec3 fn=normalize(vec3(cos(fa),sin(fa),2.1)); float fs=pow(max(dot(fn,H),0.),46.);
    vec3 fg=mix(GOLD,MOON,cool*.8); col+=gr.a*(1.-g0.a)*fg*(.035+lampC*fs*.85+wide*.5);
    // gold
    float metal=smoothstep(.07,.20,g1.r+step(.5,g1.g)*.05)*g0.a, tone=g1.r/max(g0.a,.35);
    if(metal>.002){
      float th=.5*atan(g0.g*2.-1.,g0.r*2.-1.); vec2 T=vec2(cos(th),sin(th)), Nn=vec2(-T.y,T.x); float pr=g0.b*2.-1.;
      float ea=g1.b*3.14159; vec2 E=vec2(cos(ea),sin(ea));
      vec3 N=normalize(vec3(Nn*pr*.95+tilt*.30+cg*.35,1.));
      float hatch=.5+.5*sin(dot(fc,vec2(-E.y,E.x))*(2.1/u_dpr)); float etched=mix(1.,.62+.55*hatch,smoothstep(.45,.9,tone));
      float rub=smoothstep(.60,.80,rough.b+.35*gr.r+.18*(1.-tone))*.75; rub=max(rub,smoothstep(1.6*u_dpr,.0,se)*step(.55,lt)*.55);
      float body=.07+.98*tone*tone; vec3 leaf=mix(GOLD*vec3(.95,.82,.9),mix(GOLD,PALE,.2*lt),smoothstep(.2,.8,tone))*body; leaf=mix(leaf,GOLD*vec3(.52,.62,.75)*body,.42*smoothstep(.45,.8,rough.a));
      float seam=step(.5,g1.g); leaf=mix(leaf,PALE*(.35+.75*tone),seam);
      leaf=mix(leaf,MOON*dot(leaf,vec3(.4,.45,.15))*1.25,cool*.78*(1.-.55*seam)); rub*=1.-.8*seam;
      vec3 alb=mix(leaf,BOLE*(.15+.75*tone*tone),rub);
      float s1=an(normalize(T+tilt*.22),H,9.), s2=an(normalize(E+tilt*.3),H,22.), s3=pow(max(dot(N,H),0.),70.), df=max(dot(N,l),0.);
      float w1=an(T,H2,7.), w3=pow(max(dot(N,H2),0.),30.), wf=max(dot(N,l2),0.);
      vec3 lit=lampC*(.16*df+.62*s1*s1+.55*s2)*1.45+winC*(.10+.34*wf*wf+.30*w1);
      vec3 m=alb*lit*etched+mix(PALE,MOON,cool)*(lampC*s3*.85+winC*w3*.32)*(1.-rub)*tone*tone;
      // neighbours firing: the strokes that face them catch it
      float c1=1.-.8*pow(abs(dot(T,gn)),2.); float side=max(dot(normalize(vec3(Nn*pr*1.2,.8)),normalize(vec3(gn,.45))),0.);
      m+=alb*(wide*(.25+1.1*c1*side)*2.2+glow*.45);
      m*=(1.-.35*calm)*(1.+vec3(.5,.1,0.)*flush)*(1.+.9*seam*u_hush);
      col=mix(col,m,metal*(1.-.8*gr.g));
    }
    col*=1.-.65*gr.g*(1.-.3*metal);
    vec3 e=texture(u_e,uv).rgb; e/=1.+.45*max(e.r,max(e.g,e.b));
    col+=e*(.5+.9*metal)+glow*.20+wide*.03;
    // the mount throws a shadow on the panel
    float sh=smoothstep(0.,16.*u_dpr,min(fr.x,fr.y)); col*=.35+.65*sh; col*=.6+.4*smoothstep(0.,6.*u_dpr,inside);
    vec2 vg=(fc-u_res*.5)/u_res; col*=1.-.55*smoothstep(.12,.62,dot(vg,vg)*1.35);
  } else {
    float dpx=-inside/u_dpr;
    float gloss=pow(max(H.z,0.),40.)*.030+pow(max(H.z,0.),300.)*.06;
    col=mix(vec3(.0060,.0030,.0025),mix(vec3(.024,.0036,.0026),u_worn*.45,1.-u_day),gr.r*.6*(1.-cool*.6))*(lampC*1.4+winC+.3)+lampC*gloss+wide*.03;
    float line=smoothstep(.2,.9,dpx-1.2)*smoothstep(4.4,3.7,dpx)+.7*smoothstep(.4,0.,abs(dpx-7.)-.35);
    vec3 N=normalize(vec3(tilt*.5+cg*.7,1.)); float s3=pow(max(dot(N,H),0.),40.), w3=pow(max(dot(N,H2),0.),20.), df=max(dot(N,l),0.);
    float rub=smoothstep(.56,.76,rough.b+.35*gr.r); vec3 leaf=mix(mix(GOLD,PALE,.3*lt),MOON,cool*.78);
    col=mix(col,mix(leaf,BOLE*.6,rub)*(lampC*(.14*df+.5*s3)+winC*(.16+.3*w3)+.03),line*.9);
    col*=1.-.5*gr.g;
  }

  if(!mount) col*=u_dim*u_dim;
`;
const INLAY = `
  // inlay (r), cuts (g) and veil (b)
  vec3 hud=vec3(0); vec2 q=(fc-u_hdr.xy)/u_hdr.zw;
  if(q.y>0.) hud=texture(u_hud,vec2(q.x,1.-q.y)).rgb;
  q=(fc-u_trc.xy)/u_trc.zw;
  if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) hud=max(hud,texture(u_trace,vec2(q.x,1.-q.y)).rgb*(1.-hud.b));
  q=(fc-u_cpr.xy)/u_cpr.zw; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) hud=max(hud,texture(u_cap,vec2(q.x,1.-q.y)).rgb*u_cpa);
  vec3 ui=mix(GOLD,MOON,cool*.8);
  col=mix(col,col*.03+vec3(.0060,.0035,.0032),hud.b*.98);
  col*=1.-.9*hud.g;
  if(hud.r>.002){ float gl=an(vec2(.94,.34),H,8.)*.5+pow(max(H.z,0.),14.)*.5; vec3 it=ui*(.50+.60*gl*lampC+.10*lt); col=mix(col,it*(.86+.28*vn(p*u_px*.22/u_dpr)),hud.r); }

  col*=1.25; float mx=max(col.r,max(col.g,col.b)); vec3 hue=col/max(mx,1e-5); float y=1.-exp(-mx*1.35-.8*mx*mx); col=mix(hue*y,1.-exp(-col*1.35-.8*col*col),.7); 
  col=pow(max(col,0.),vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.45);
  col+=(h1(fc+fract(u_time)*61.)-.5)*.012;
  o=vec4(col,1.);
}`;
export const composeFS = SCENE + PANEL + INLAY, panelFS = SCENE + PANEL + 'o=vec4(col,1.);}', inlayFS = SCENE + 'col=texture(u_panel,uv).rgb;' + INLAY;
