// The opened log: a height field of brood cells, pots and wood, lit from the upper left. Newest brood stands highest.
export const HOLLOW_FS = `
in vec2 uv;out vec4 o;
uniform vec2 uRes;uniform vec4 uCam;uniform vec2 uGrid;uniform vec2 uSpan;
uniform sampler2D uD0,uD1,uD2,uShadow,uNoise;
uniform vec3 uLight,uFront;uniform float uTime,uLens;
const float HY=.8660254;
ivec2 cellOf(vec2 p,out vec2 c){
  vec2 s=vec2(1.,HY*2.);p.y-=.57735;p.x-=1.;vec2 a=round(p/s)*s,b=(round((p-s*.5)/s))*s+s*.5;vec2 da=p-a,db=p-b;c=dot(da,da)<dot(db,db)?a:b;
  float r=round(c.y/HY);int ri=int(r);int q=int(round(c.x+.5*float(ri&1)));c+=vec2(1.,.57735);return ivec2(q+1,ri+1);
}
vec4 D0(ivec2 c){return texelFetch(uD0,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D1(ivec2 c){return texelFetch(uD1,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D2(ivec2 c){return texelFetch(uD2,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 lin(vec3 c){return c*c;}
// how far inside the log, negative in the wood
float cave(vec2 p){vec2 u=vec2((p.x-uSpan.x*.5)/31.4,(p.y-16.2)/16.4);float a=atan(u.y,u.x);float r=pow(pow(abs(u.x),2.7)+pow(abs(u.y),2.7),1./2.7);
  float d=(.985+.045*sin(5.*a+1.)+.03*sin(9.*a)-r)*15.+.55*(texture(uNoise,p*.021).x-.5)*3.;float hole=min(2.4-abs(p.x-uSpan.x*.5),p.y-25.);return max(d,hole)+.25;}
// the ground a cell stands on: x height, y which kind
float tall(vec4 d,float seed){int k=int(d.r*255.+.5);if(k==1)return .95+.55*d.b;if(k==2)return .55+1.25*(1.-d.g)+.05*seed;return 0.;}
struct Hit{float h;int k;ivec2 id;vec2 q;float big;};
Hit field(vec2 p){
  Hit t;vec2 c;t.id=cellOf(p,c);t.q=p-c;t.big=0.;vec4 d=D0(t.id);t.k=int(d.r*255.+.5);float seed=hash(vec2(t.id));t.h=0.;
  float fl=.10*texture(uNoise,p*.05).x;
  if(t.k==1||t.k==2){float r=length(t.q);float b=tall(d,seed);float dome=sqrt(max(0.,1.-pow(r/.545,2.4)));t.h=t.k==2?b*(.55+.45*dome)*smoothstep(.57,.50,r):b*smoothstep(.55,.49,r)*(1.-.42*smoothstep(.36,.27,r));}
  else if(t.k>=3&&t.k<=6){vec2 of=(D2(t.id).gb*255.-128.)/80.;vec2 q=t.q-of;float th=atan(q.y,q.x);vec2 hb=p-q;float R=1.175-.16*(texture(uNoise,hb*.13+vec2(cos(th),sin(th))*.03).x-.35);float r=length(q)/R;t.q=q;t.big=1.;
    float dome=sqrt(max(0.,1.-r*r));float full=t.k==6?.35:.55+.45*d.g;t.h=dome*1.75*full;
    if(t.k==5)t.h=dome*(1.1+.5*texture(uNoise,p*.09).x)*(.5+.5*d.g);
    float op=t.k==4?.46:t.k==6?.78:(1.-d.b)*.50;if(t.k!=5&&r<op)t.h=t.h*.99-(.62*smoothstep(op,op-.16,r));if(r>1.){t.k=0;t.h=0.;}}
  t.h=max(t.h,fl);return t;
}
vec3 heat(float t){t=clamp(t,0.,1.);return mix(mix(vec3(.02,.03,.16),vec3(.42,.05,.36),smoothstep(0.,.45,t)),mix(vec3(.95,.32,.06),vec3(1.,.95,.62),smoothstep(.72,1.,t)),smoothstep(.4,.78,t));}
void main(){
  vec2 sp=(uv-.5)*uRes*vec2(1.,-1.),p=uCam.xy+sp/uCam.z;float px=1./uCam.z;
  float in_=cave(p);vec2 lit=normalize(vec2(-.55,-.83));vec3 F=uFront,Lb=uLight;vec3 col;
  if(in_<0.){
    // wood split along the grain, dark where the cavity has worn it
    vec2 g=p*vec2(.012,.16)+vec2(0.,.9*texture(uNoise,p*vec2(.004,.016)).x);vec4 a=texture(uNoise,g),b=texture(uNoise,g*vec2(2.3,3.1)+.4);
    float ring=.5+.5*sin((p.y+3.*texture(uNoise,p*vec2(.006,.02)).x*3.)*2.6);vec3 w=mix(vec3(.40,.21,.11),vec3(.66,.42,.25),a.x*.8+.3*ring*b.x);w*=.72+.5*b.y;w*=1.-.5*smoothstep(.62,.75,b.x);
    float rim=exp(in_*1.6);w=mix(w,vec3(.12,.055,.028),rim*.85);
    vec2 dg=vec2(cave(p+vec2(.25,0.))-in_,cave(p+vec2(0.,.25))-in_);float lam=.62+.9*dot(normalize(dg+1e-4),-lit)*rim;
    col=w*w*1.9*F*(1.15+.5*a.y)*max(lam,.12);
    float bark=smoothstep(4.6,6.2,-in_);col=mix(col,vec3(.10,.075,.06)*F*(.5+1.1*texture(uNoise,p*.05).x),bark);
  }else{
    Hit t=field(p);float e=max(.045,px*1.2);float hx=field(p+vec2(e,0.)).h,hy=field(p+vec2(0.,e)).h;
    vec3 n=normalize(vec3(-(hx-t.h)/e*.62,-(hy-t.h)/e*.62,1.));n.xy=clamp(n.xy,-.95,.95);
    vec3 K=normalize(vec3(lit*.86,.62));
    // shade thrown by whatever stands higher toward the window
    float sh=1.,ao=0.;for(int k=1;k<9;k++){float s=float(k)*.17;float h=field(p+lit*s).h;sh=min(sh,1.-smoothstep(0.,.5,(h-t.h-s*.78)*2.2));if(k<6)ao+=max(0.,h-t.h)*.10;}
    float bee=texture(uShadow,uv).r;vec4 d0=D0(t.id),d1=D1(t.id);float seed=hash(vec2(t.id));vec4 nz=texture(uNoise,p*.11),nf=texture(uNoise,p*.47+.3);
    float dif=max(0.,dot(n,K))*sh;vec3 H=normalize(K+vec3(0,0,1));float sp_=max(0.,dot(n,H));float gl=.10;vec3 alb=vec3(.10,.052,.028)*(.6+.9*nz.x),glow=vec3(0.);
    if(t.k==0||t.k==8){ // the floor: sheets of dark cerumen, props and strands
      float s1=smoothstep(.06,.0,abs(texture(uNoise,p*.024+.2).x-.5)),s2=smoothstep(.05,.0,abs(texture(uNoise,p*.041+.6).x-.5));alb=mix(alb,vec3(.30,.155,.075),.65*s1+.45*s2);if(t.k==8)alb=mix(alb,vec3(.42,.29,.17),.5*smoothstep(.5,.3,length(t.q))*(.4+nf.x));gl=.18;
    }else if(t.k==2){
      float u=d0.g;vec3 young=vec3(.225,.092,.036),mid=vec3(.50,.255,.10),pale=vec3(.88,.68,.40);alb=u<.45?mix(young,mid,u/.45):mix(mid,pale,smoothstep(.45,.95,u));alb*=.80+.34*seed+.18*(nf.x-.5);
      gl=mix(.55,.10,u);glow=alb*vec3(1.1,.62,.28)*.20*(1.-u)*(1.-n.z*.6);
    }else if(t.k==1){
      float r=length(t.q);alb=mix(vec3(.30,.13,.052),vec3(.46,.23,.10),nf.x);if(r<.30){float f=d1.a;alb=mix(vec3(.05,.02,.01),mix(vec3(.80,.52,.16),vec3(.97,.83,.44),f),smoothstep(.02,.25,f));gl=.7;if(f>.96){vec2 q=t.q-vec2(.03,-.02);float an=seed*6.;vec2 ax=vec2(cos(an),sin(an));float m=smoothstep(.052,.034,length(q-ax*clamp(dot(q,ax),-.07,.07)));alb=mix(alb,vec3(.98,.97,.92),m);}}
      glow=alb*.10;
    }else{
      float R=length(t.q)/1.19;vec3 wax=mix(vec3(.44,.215,.085),vec3(.26,.115,.05),nz.x);vec3 fc=lin(d1.rgb);float open=t.k==4?.46:t.k==6?.78:(1.-d0.b)*.50;
      if(t.k==5){alb=mix(vec3(.17,.035,.018),vec3(.42,.12,.035),nz.y*nf.x*1.6);gl=1.5;glow=vec3(.55,.13,.02)*.22*pow(1.-n.z,1.5)*Lb;}
      else if(R<open){float dp=smoothstep(open,open-.15,R);if(t.k==3){alb=mix(wax*.35,fc*vec3(.9,.72,.42),dp*step(.03,d0.g));gl=1.9;glow=fc*vec3(1.,.72,.36)*.34*dp*d0.g;}else if(t.k==4){alb=mix(wax*.4,fc*(.72+.6*nf.x)*(.75+.5*texture(uNoise,p*.7).z),dp*step(.02,d0.g));gl=.03;}else{alb=wax*.22;}}
      else{alb=wax*(.8+.4*nf.y);gl=.55;
        if(t.k==3){float th=pow(clamp(1.-R,0.,1.),.5);vec3 through=pow(max(fc,vec3(.004)),vec3(.75))*vec3(1.05,.72,.36);glow=through*(.16+.50*pow(1.-n.z,1.2)+.25*d0.b*(1.-th))*d0.g*(.6+.4*Lb);alb=mix(alb,through*.85,.62*d0.g);gl=.9;}
        if(t.k==4)alb=mix(alb,fc*.55,.34*d0.g);}
    }
    if(d0.a>.01){float m=d0.a*smoothstep(.25,.65,nz.x+.35);alb=mix(alb,vec3(.23,.20,.10),m);gl=mix(gl,2.4,m);glow*=1.-m;}
    float occ=1./(1.+2.2*ao);
    col=alb*(F*(.40+.10*n.y)*occ+F*1.75*dif*vec3(1.,.93,.80)+Lb*.10*occ)+glow*(.55+.45*sh);
    col+=F*(pow(sp_,30.)*.20+pow(sp_,160.)*1.1*gl)*gl*sh;
    col*=1.-.55*bee;
    // the lip of the log shades what lies under it, most on the side the light comes from
    float lip=exp(-in_*.55);col*=1.-.72*lip;float open_=smoothstep(0.,3.2,cave(p+lit*2.6));col*=mix(.42,1.,open_);
  }
  vec2 gp=(p/uSpan-vec2(.40,.34))*vec2(1.,.72);col*=.62+.62*exp(-dot(gp,gp)*2.6);
  o=vec4(col,1.);
  if(uLens>.01&&in_>0.){vec2 cl;float val=D2(cellOf(p,cl)).r;float lum=dot(o.rgb,vec3(.3,.55,.15));o.rgb=mix(o.rgb,heat(val)*(.30+1.5*lum),uLens*.84);}
}`;
