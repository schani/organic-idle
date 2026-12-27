// The comb: every pixel is traced into its hexagonal cell. Light comes from behind.
// It is drawn without the bees' shadows, and beside it (oS) what they take: rgb the share of light a shadow robs,
// a how many cells away toward the window whoever throws it stands; 0 for right above. LAY_FS puts the two together.
export const NOISE_FS = `
in vec2 uv;out vec4 o;
float h(vec2 p,float w){p=mod(p,w);vec3 q=fract(vec3(p.xyx)*.1031+.07);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i,w),h(i+vec2(1,0),w),f.x),mix(h(i+vec2(0,1),w),h(i+vec2(1,1),w),f.x),f.y);}
float fbm(vec2 p,float w){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p,w);p=p*2.+17.;w*=2.;a*=.5;}return s;}
float cellular(vec2 p,float w){vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 q=g+vec2(h(i+g,w),h(i+g+31.7,w))-f;d=min(d,dot(q,q));}return sqrt(d);}
void main(){vec2 p=uv;o=vec4(fbm(p*8.,8.),fbm(p*32.+3.,32.),cellular(p*48.,48.),h(floor(p*512.),512.));}`;

const CELLS = `
uniform vec2 uRes;uniform vec4 uCam;uniform vec2 uGrid;uniform sampler2D uD0,uD1,uD2;
const float HY=.8660254,D=1.75;
ivec2 cellOf(vec2 p,out vec2 c){
  vec2 s=vec2(1.,HY*2.);p.y-=.57735;p.x-=1.;
  vec2 a=round(p/s)*s,b=(round((p-s*.5)/s))*s+s*.5;
  vec2 da=p-a,db=p-b;c=dot(da,da)<dot(db,db)?a:b;
  float r=round(c.y/HY);int ri=int(r);
  int q=int(round(c.x+.5*float(ri&1)));
  c+=vec2(1.,.57735);return ivec2(q+1,ri+1);
}
vec4 D0(ivec2 c){return texelFetch(uD0,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D1(ivec2 c){return texelFetch(uD1,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D2(ivec2 c){return texelFetch(uD2,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
`;
const LIGHT = `
uniform vec2 uSpan,uSun;uniform sampler2D uNoise;uniform vec3 uFront,uSeasonA,uSeasonB,uSeasonC,uLight,uSkyT,uSkyH;uniform float uTime,uLand;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// light behind the comb: strongest where the sun stands, dappled by the garden
float beamAt(vec2 p){vec2 gp=(p/uSpan-uSun)*vec2(1.,.62);return .48+.80*exp(-dot(gp,gp)*4.2)+1.1*(texture(uNoise,p*.0085+vec2(uTime*.0006,0.)).x-.5)+.5*(texture(uNoise,p*.021+.4).x-.5);}
`;

/** What lies behind the comb, all of it out of focus. */
export const FAR_FS = LIGHT + `
in vec2 uv;out vec4 o;uniform vec2 uRes;uniform vec4 uCam;uniform vec3 uSunC,uBloom;uniform float uSnow,uBloomN;
// the garden outside the back pane, far out of focus
vec3 garden(vec2 p){
  vec2 g=p/uSpan;float hz=.40+.05*sin(g.x*4.+1.)+.03*sin(g.x*9.4);
  vec3 sky=mix(uSkyT,uSkyH,smoothstep(-.25,hz,g.y)),c=mix(sky,mix(uSeasonA,uSeasonB,smoothstep(hz,1.15,g.y)),smoothstep(hz-.17,hz+.15,g.y));
  vec2 sd=(g-uSun)*vec2(uSpan.x/uSpan.y,1.);float sr=length(sd);c+=uSunC*(.55*exp(-sr*sr*9.)+1.6*smoothstep(.115,.085,sr));
  for(int k=0;k<3;k++){
    float s=k==0?8.5:k==1?5.2:3.1;vec2 q=p/s+float(k)*vec2(3.7,1.9)+vec2(uTime*(.003+.002*float(k)),uSnow*uTime*-.05*float(k+1));vec2 i=floor(q);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=i+vec2(x,y);float h=hash(n+float(k)*9.);vec2 ce=n+.5+.5*(vec2(hash(n+3.),hash(n+7.))-.5);
      float r=.20+.26*h,d=length(q-ce);float m=smoothstep(r,r-.10,d)*(.82+.22*smoothstep(r*.4,r,d));
      float low=smoothstep(hz-.1,hz+.25,g.y);vec3 b=mix(uSkyH*1.15,mix(uBloom,uSeasonC,step(uBloomN,hash(n+13.))),max(low,.25));
      c=mix(c,mix(b,vec3(1.1,1.12,1.15),uSnow*.8),m*(k==0?.16:k==1?.26:.40)*smoothstep(hz-.12,hz+.30,g.y+.5*uSnow)*step(.46-.24*uSnow,hash(n+21.)));}
  }
  // tree heads along the hedge, no more than soft lumps of shade
  float tr=hz-.17*smoothstep(.40,.66,texture(uNoise,vec2(g.x*.21+.13,.37)).x)-.02;c=mix(c,mix(uSeasonB*.62,uSkyH,.22),smoothstep(tr-.035,tr+.035,g.y)*smoothstep(hz+.16,hz-.02,g.y)*.85);
  return max(mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.22),0.);
}
// the valley below the cliff: ridge behind ridge, each paler, with mist lying between
vec3 valley(vec2 p){
  vec2 g=p/uSpan;vec3 c=mix(uSkyT,uSkyH*1.05,smoothstep(-.15,.62,g.y));vec2 sd=(g-uSun)*vec2(uSpan.x/uSpan.y,1.);float sr=dot(sd,sd);c+=uSunC*(.45*exp(-sr*7.)+1.3*smoothstep(.013,.007,sr));
  float cl=smoothstep(.44,.70,texture(uNoise,g*vec2(.10,.24)+vec2(uTime*.0007,.1)).x);c=mix(c,uSeasonC*1.05,cl*.45*smoothstep(.7,.1,g.y));
  for(int k=0;k<4;k++){float f=float(k),b=.37+f*.165;float n=texture(uNoise,vec2(g.x*(.095+.03*f)+f*.37+.05,.13+f*.2)).x,e=texture(uNoise,vec2(g.x*(.30+.1*f)+f*.21,.53)).x;
    float r=b-(k==0?.62:.34)*(1.-sqrt(pow((n-.5)*3.6,2.)+.012))-.10*(e-.5)+.16;float s=.008+.009*f;float m=smoothstep(r-s,r+s,g.y),dn=g.y-r;
    float lee=smoothstep(.30,.70,texture(uNoise,vec2(g.x*.55+f+g.y*.35,g.y*.45-g.x*.2)).x);vec3 h=mix(mix(uSkyT*.75,uSeasonA*.8,.5),uSeasonB*(.34+.10*f)*vec3(.80,1.05,.85),(f+.2)/3.4);h*=.62+.62*lee;
    if(k==0)h=mix(h,vec3(1.,.97,.93)*uLight*mix(.45,1.05,lee),smoothstep(.20,.03,dn+.12*(e-.4)));
    vec3 mist=mix(uSkyH,uSeasonC,.55)*1.05;h=mix(h,mist,(.86-.13*f)*smoothstep(.02,.24,dn)*(.35+1.1*texture(uNoise,vec2(g.x*.12+uTime*.0006*(f+1.),f*.3+g.y*.2)).x));c=mix(c,h,m);}
  // the face across the gorge, where others hang
  float w=.205-.26*(g.y-.55)*(g.y-.55)-.10*(texture(uNoise,vec2(.21,g.y*.13)).x-.5)-.02*texture(uNoise,vec2(.7,g.y*.6)).x;float m=smoothstep(w+.008,w-.008,g.x);
  if(m>0.){vec4 a=texture(uNoise,g*vec2(.62,.17)+.2);vec3 h=mix(vec3(.13,.115,.10),vec3(.56,.47,.35),smoothstep(.36,.62,a.x+.45*(a.y-.5)))*(uFront*.9+uSkyH*.25);
    for(int k=0;k<4;k++){vec2 q=g-vec2(.055+.062*float(k%2)+.01*float(k),.50+.115*float(k));float r=.030+.008*float((k*7)%3);q.y*=.62;float d=length(q);float in_=smoothstep(r,r-.007,d)*smoothstep(-.004,.003,q.y);h*=1.-.45*smoothstep(r*1.6,r*.6,length(q-vec2(.012,.008)))*step(0.,q.y+.004);h=mix(h,mix(vec3(.10,.050,.020),vec3(.52,.33,.10),smoothstep(r*.55,r,d))*(uFront+.25*uLight),in_);}
    c=mix(c,mix(h,uSkyH,.16),m);}
  return c;
}
void main(){
  vec2 p=uCam.xy+(uv-.5)*uRes*vec2(1.,-1.)/uCam.z,v=(p-uCam.xy)/uCam.w;float beam=beamAt(p);
  o=vec4(uLand>.5?valley(p+v*6.)*(.62+.08*clamp(beam,0.,1.4)):garden(p+v*9.)*(.47+.10*clamp(beam,0.,1.4)),1.);
}`;

export const COMB_FS = LIGHT + CELLS + `
in vec2 uv;layout(location=0) out vec4 o;layout(location=1) out vec4 oS;uniform sampler2D uFar;
float hx(vec2 q){q=abs(q);return max(q.x,dot(q,vec2(.5,HY)));}
vec3 toLin(vec3 c){return c*c;}

// the overhang the comb hangs from
float ledge(vec2 p){float x=p.x*.02;return .75+3.4*pow(abs(p.x/uSpan.x-.5)*2.,3.2)+2.2*(texture(uNoise,vec2(x*.8,.31)).x-.42)+.7*(texture(uNoise,vec2(x*3.,.6)).x-.5)-p.y;}
vec3 rock(vec2 p,float in_){
  vec4 a=texture(uNoise,p*vec2(.018,.034)),b=texture(uNoise,p*vec2(.06,.14)+.3);float h=a.x*1.5+b.x*.7+.3*b.y;float hx=texture(uNoise,(p+vec2(.22,.0))*vec2(.018,.034)).x*1.5+texture(uNoise,(p+vec2(.22,.0))*vec2(.06,.14)+.3).x*.7,hy=texture(uNoise,(p+vec2(0.,.22))*vec2(.018,.034)).x*1.5+texture(uNoise,(p+vec2(0.,.22))*vec2(.06,.14)+.3).x*.7;
  vec2 d=vec2(hx,hy)-(h-.3*b.y);float lam=clamp(.62+3.6*dot(d,vec2(.55,.83)),.12,1.6);float crack=smoothstep(.035,.0,abs(a.y-.5))*.5;
  vec3 c=mix(vec3(.30,.27,.24),vec3(.52,.47,.40),b.x);c=mix(c,vec3(.55,.50,.22),smoothstep(.60,.70,texture(uNoise,p*.045+.7).x)*.55);c=mix(c,vec3(.75,.74,.66),smoothstep(.62,.68,texture(uNoise,p*.075+.2).x)*.5);
  return c*c*(uFront*1.5*lam+uSkyH*.18)*(1.-crack)*mix(1.,.28,exp(-in_*1.1));
}
// what shines through wax of a given thickness and age
vec3 wax(float t,float old){return exp(-t*(vec3(.17,.74,2.35)+old*vec3(1.1,1.9,2.6)));}

void main(){
  vec2 sp=(uv-.5)*uRes*vec2(1.,-1.);
  vec2 p=uCam.xy+sp/uCam.z;vec2 v=(p-uCam.xy)/uCam.w; // sideways drift of the sight line per unit of depth
  float px=1./uCam.z;
  float beam=beamAt(p);
  vec3 Lb=uLight*max(beam,.22)*mix(vec3(1.05,.86,.66),vec3(1.),clamp(beam,0.,1.));
  vec2 c;ivec2 id=cellOf(p,c);vec4 d0=D0(id);
  float w0=d0.g;vec2 pp=p;float z0=0.;
  // unfinished walls stand lower: walk the sight line down to them
  if(w0<.985){float z=(1.-w0)*D*.86;vec2 p2=p+v*z;vec2 c2;ivec2 i2=cellOf(p2,c2);vec4 e=D0(i2);if(e.g>.02){pp=p2;z0=(1.-e.g)*D*.86;id=i2;c=c2;d0=e;w0=e.g;}else{id=i2;c=c2;d0=e;w0=0.;pp=p2;}}
  vec2 q=pp-c;
  if(w0<.02){
    // open space: the outer faces of neighbouring walls still show at a slant
    vec2 pb=p+v*D;vec2 cb;ivec2 ib=cellOf(pb,cb);float nb=D0(ib).g;
    vec3 col=texture(uFar,uv).rgb;
    if(nb>.5&&D0(cellOf(p,cb)).g<.02){vec3 w=wax(1.5,D1(ib).a);col=w*Lb*.75;}
    // the wall next door is as thick on this side as on the other
    vec2 q0=p-c;float m=0.;vec3 rc=vec3(0);
    for(int k=0;k<6;k++){float an=float(k)*1.0471976;vec2 n=vec2(cos(an),sin(an));vec2 cn;ivec2 in_=cellOf(c+n,cn);float w=D0(in_).g;if(w<.8)continue;
      vec2 t=vec2(-n.y,n.x);float along=clamp(dot(q0,t),-.2887,.2887);float d=length(q0-n*.5-t*along);
      float rw=max(.001,(.050+.055*texture(uNoise,p*.11).x)*smoothstep(.8,.97,w));float mm=1.-smoothstep(rw-px*.75,rw+px*.75,d);
      if(mm>m){m=mm;vec2 dn=normalize(q0-n*.5-t*along+1e-5);float lam=max(0.,dot(normalize(vec3(dn*pow(d/rw,2.)*1.1,1.)),normalize(vec3(-.55,-.83,.95))));
        rc=wax(.95,D1(in_).a)*Lb*(1.05-.35*d/rw)+uFront*mix(vec3(1.,.84,.55),vec3(.55,.36,.20),D1(in_).a)*(.10+.36*lam);if(w<.985)rc=mix(rc,vec3(1.,.90,.68)*(Lb*.62+uFront*.35),.5*(1.-w));}}
    col=mix(col*(1.-.0*m),rc,m);
    o=vec4(col,1.);oS=vec4(vec3(.72),0.);
  }else{
  vec4 d1=D1(id),d2=D2(id);
  int kind=int(d0.r*255.+.5);float amt=d0.b,prog=d0.a,old=d1.a,capT=d2.a;
  vec4 nz=texture(uNoise,p*.11);vec4 nf=texture(uNoise,p*.47+.3);float seed=hash(vec2(id));
  float rimW=.052+.03*nz.x+.012*old,e=.5-hx(q);
  // corners of the mouth are rounded with wax
  float er=min(e,.5-mix(hx(q),length(q)*.925,.55));
  float rim=1.-smoothstep(rimW-px*.75,rimW+px*.75,er);
  float a=.5-.03-.012*old;
  vec2 v2=v;
  float tw=1e3;vec2 wn=vec2(1,0);
  for(int k=0;k<3;k++){vec2 n=k==0?vec2(1,0):k==1?vec2(.5,HY):vec2(-.5,HY);float dd=dot(q,n),s=dot(v2,n);float t=s>0.?(a-dd)/max(s,1e-4):(-a-dd)/min(s,-1e-4);if(t<tw){tw=t;wn=n*(s>0.?1.:-1.);}}
  tw=max(tw,0.);
  float depth=D-z0;
  bool honey=kind==4||kind==5,pollen=kind==6;
  float zc=depth;if(honey)zc=mix(depth,.10,pow(amt,.8));if(pollen)zc=mix(depth*.95,.42,amt);
  vec3 front=uFront;
  vec3 col,lost=vec3(0);vec3 L=Lb;
  // light inside this neighbourhood: cooler rim, bright heart
  float dep=min(tw,zc);vec2 hp=q+v2*dep;
  vec2 lit=normalize(vec2(-.55,-.83)); // window light, from upper left
  // floor: three rhombs, and the shadow of the cells on the far side
  float an=atan(q.y+v2.y*depth,q.x+v2.x*depth);vec2 fq=q+v2*depth;
  float sector=floor((an+1.5708)/2.0944);float facet=.86+.16*fract(sector*.61+.2);
  float y1=abs(fq.x)+step(0.,fq.y)*9.,y2=abs(dot(fq,vec2(.5,HY)))+step(fq.x,0.)*9.,y3=abs(dot(fq,vec2(-.5,HY)))+step(0.,fq.x)*9.;
  float ridge=min(abs(fq.x)+(fq.y>0.?0.:9.),min(abs(dot(fq,vec2(.5,HY)))+(fq.x>0.?0.:9.),abs(dot(fq,vec2(-.5,HY)))+(fq.x<0.?0.:9.)));
  // which way the rib lies follows the cell below; keep it fixed: down, upper right, upper left
  float rib=1.-.5*exp(-ridge*ridge*180.)-.22*exp(-ridge*ridge*18.);
  // ribs and corners are thicker wax: they redden rather than grey
  float thick=.36+.55*nf.x+(.35+.7*seed)*(1.-rib)+1.25*smoothstep(.16,.52,hx(fq))+.35*(hash(vec2(id)+2.)-.5);
  vec3 floorC=wax(thick,old)*L*mix(1.,facet,.7)*1.12*(1.-.38*(1.-rib));
  if(kind==0)floorC*=.92+.16*nz.y;
  if(d2.g>.5&&kind==0)floorC*=mix(vec3(1.),vec3(.62,.5,.4),.5*nf.y+.2);
  // wall, seen along its length: long path through wax, so deep orange
  float dl=clamp(dep/depth,0.,1.);
  float side=dot(wn,-lit);
  vec3 wallC=wax(2.05-1.25*dl+.35*nf.y,old)*L*(.70+.45*dl)*(1.+.22*side)+front*vec3(.9,.72,.42)*(.16+.12*side)*(1.-dl)*(1.-.8*old);
  bool onWall=tw<zc;
  col=onWall?wallC:floorC;
  col*=1.-.35*smoothstep(.16,.0,abs(tw-depth))*step(tw,depth);
  float spec=0.;
  if(honey){
    vec3 hc=toLin(d1.rgb)*vec3(1.,.86,.55);
    float seen=min(tw,zc);
    if(!onWall||zc<.2){
      vec2 s=q+v2*zc;float eh=a-hx(s);
      float men=exp(-eh*13.);vec2 gd=normalize(s+1e-5);
      vec2 wob=(texture(uNoise,p*.16+seed+uTime*.003).xy-.5)*.35;
      vec2 nn=gd*men*.95+wob*.22;
      vec2 vr=v2*.62-nn*.5;
      float path=max(.05,depth-zc);
      // walls and floor again, through the bent ray
      float t2=1e3;for(int k=0;k<3;k++){vec2 n=k==0?vec2(1,0):k==1?vec2(.5,HY):vec2(-.5,HY);float dd=dot(s,n),q2=dot(vr,n);t2=min(t2,q2>0.?(a-dd)/max(q2,1e-4):(-a-dd)/min(q2,-1e-4));}
      t2=max(t2,0.);float pl=min(t2,path);vec2 fs=s+vr*path;
      float rd=min(abs(fs.x)+(fs.y>0.?0.:9.),min(abs(dot(fs,vec2(.5,HY)))+(fs.x>0.?0.:9.),abs(dot(fs,vec2(-.5,HY)))+(fs.x<0.?0.:9.)));
      vec3 under=t2<path?wax(.95-.5*t2/path,old)*L*1.02:wax(.5,old)*L*(1.22-.3*smoothstep(.2,.5,hx(fs)))*(1.-.34*exp(-rd*rd*70.));
      vec3 T=pow(max(hc,vec3(.012)),vec3(.25+.95*pl/D*(.5+.8*amt)))*mix(.62,1.,smoothstep(.05,.45,hc.g));
      float pool=smoothstep(.02,.30,eh);
      col=under*T*mix(.46,1.55,pool*(.35+.65*smoothstep(-.34,.34,dot(s,-lit)+.18*(wob.x+wob.y))));
      // light gathers in the lens of the meniscus, away from the window
      float ring=smoothstep(.012,.045,eh)*smoothstep(.16,.055,eh);
      col+=pow(hc,vec3(.6))*L*(.85*pow(max(0.,dot(gd,-lit)),1.6)*ring+.12*ring);
      col*=1.-.62*exp(-eh*38.);
      // the window, mirrored
      vec2 r=v2*1.3+nn*1.15+vec2(.0,.0);vec2 wv=r-lit*-.0;
      vec2 wp=s-lit*.19+nn*.34+vec2(hash(vec2(id)+5.)-.5,seed-.5)*.09+v*.35+wob*.12;wp.x+=wp.y*.18;
      float win=smoothstep(.105,.060,abs(wp.x+.02))*smoothstep(.080,.040,abs(wp.y))*(1.-.6*smoothstep(.016,.004,abs(wp.x+.02)))*(.25+.75*smoothstep(.40,.62,texture(uNoise,p*.028+.2).x))*(.6+.4*seed);
      float cres=pow(max(0.,dot(gd,lit)),5.)*smoothstep(.10,.03,eh)*smoothstep(-.005,.02,eh);
      spec=win*.42+cres*1.1;spec*=.55+.45*amt;
    }
  }
  if(pollen&&!onWall){
    vec2 s=q+v2*zc;vec4 g=texture(uNoise,s*.42+seed*3.);vec4 g2=texture(uNoise,s*.16+seed);
    float lay=.8+.35*g2.x;vec3 pc=toLin(mix(d1.rgb,d1.gbr,.10*g2.y));
    pc*=mix(vec3(1.),vec3(.72,.62,.9),step(.62,g2.y)*.35);
    float bump=smoothstep(.75,.1,g.z);float nd=.62+.5*bump+.6*dot(s,lit);
    float brink=.55+.45*smoothstep(.0,.10,a-hx(s));lost=pc*front*.69*nd*lay*brink;
    col=pc*(front*1.15*nd*lay+L*.50*(1.-.4*smoothstep(.2,.45,hx(s))))*brink;
  }
  if(kind==1){ // an egg, stood on the floor of the cell
    float z=depth-.18;vec2 s=q+v2*z;float t=(seed-.5)*1.6;vec2 ax=vec2(cos(t),sin(t));float u=clamp(dot(s,ax),-.075,.075);float r=length(s-ax*u)-.034;
    float m=smoothstep(px*.8,-px*.8,r);float hl=clamp(1.-length(s-ax*u-lit*.012)/.04,0.,1.);
    if(tw>z)col=mix(col*(1.-.4*smoothstep(.06,.0,r)),vec3(.92,.90,.84)*(front*.75+L*.36)*(.7+.5*hl),m);
  }
  if(kind==2){ // larva
    float g=smoothstep(0.,1.,prog);float z=mix(depth-.10,.55,g*g);vec2 s=q+v2*z;
    float R=mix(.10,.225,g),wd=mix(.050,.190,g);float t=seed*6.283;mat2 M=mat2(cos(t),sin(t),-sin(t),cos(t));vec2 k=M*s;
    float an2=atan(k.y,k.x);float open=mix(2.2,.52,g);
    float aa=clamp(an2,-3.14159+open*.5,3.14159-open*.5);vec2 cc=vec2(cos(aa),sin(aa))*R;
    float taper=mix(.62,1.,smoothstep(0.,.9,3.14159-open*.5-abs(aa)));
    float seg=aa*(9.+4.*g);float ring=.5+.5*cos(seg*2.);float wd2=wd*taper*(1.-.055*ring*g);
    vec2 of=k-cc;float r=length(of);float m=smoothstep(px*.8,-px*.8,r-wd2);
    vec2 of2=transpose(M)*of/max(wd2,.001);float nzv=sqrt(max(0.,1.-dot(of2,of2)));
    vec3 base=vec3(.90,.875,.80);
    float dif=.52+.42*dot(of2,lit)+.30*nzv;float trans=.55+.45*(1.-nzv);
    float fold=1.-.17*ring*g*(.4+.6*nzv);vec3 shine=front*.55*pow(max(0.,dot(normalize(vec3(of2,nzv+.001)),normalize(vec3(lit*.75,.66)))),34.);
    vec3 lc=base*(front*.95*dif+L*vec3(1.,.80,.52)*.36*trans)*fold+shine;
    vec3 jelly=mix(col,vec3(.93,.90,.80)*(front*.5+L*.42),.55*smoothstep(.40,.12,hx(s))*(1.-g*.4));
    if(tw>z||g>.6){col=mix(jelly*(1.-.42*smoothstep(.10,.0,r-wd2)),lc,m);lost=(base*front*.6175*dif*fold+shine)*m;}
  }
  // cappings
  float dome=0.;
  if(kind==3||kind==5){
    bool br=kind==3;float hxq=hx(q);
    float rr=length(q);float close=mix(-.05,.62,capT)+.08*(nf.x-.5);
    float cv=smoothstep(close-.04,close+.02,.5-hxq+(1.-capT)*0.);cv=1.-smoothstep(close-.03,close+.03,.5-hxq);
    if(capT>.985)cv=1.;
    vec2 cp=q+v*-.04;
    float big=step(.5,d2.b);
    vec4 fA=texture(uNoise,p*.33+seed*.7),fB=texture(uNoise,p*.9+seed);
    vec2 ng=vec2(texture(uNoise,p*.33+seed*.7+vec2(.008,0.)).y-fA.y,texture(uNoise,p*.33+seed*.7+vec2(0.,.008)).y-fA.y)*2.2;
    float ed=smoothstep(.0,.13,.5-hxq);
    vec3 cc2,ccl;
    if(br){
      float hgt=big>.5?1.45:.95;vec2 n=q*2.05*hgt*(.6+.8*smoothstep(.1,.45,hxq))+ng*1.5;float nd=.60+.62*dot(n,lit);
      float pore=smoothstep(.34,.10,fB.z)*.5+.5*smoothstep(.62,.40,fA.x);
      vec3 cw=mix(vec3(.84,.54,.25),vec3(.55,.31,.13),clamp(old*.9+.35*fA.x-.1,0.,1.));
      cw*=1.-.24*pore;
      ccl=cw*front*nd*.7344;cc2=cw*(front*nd*1.02+L*vec3(1.,.62,.28)*(.20+.42*(1.-ed))*(1.-.5*old));
      cc2+=front*.05*pow(max(0.,nd-.5),2.);
    }else{
      vec3 hc=toLin(d1.rgb);vec2 dap2=vec2(texture(uNoise,p*.12+.1).x,texture(uNoise,p*.12+.6).x);
      vec2 n=q*1.15+q*1.5*smoothstep(.26,.46,hxq)+ng*1.5+(dap2-.5)*1.5;float nd=.70+.55*dot(n,lit);
      float wet=smoothstep(.50,.66,fA.x+.32*(seed-.5));
      vec3 cw=mix(vec3(1.,.77,.47),vec3(.84,.50,.19),.55*fA.x+.35*old);
      vec3 thr=pow(max(hc,vec3(.003)),vec3(.62))*L*mix(.26,.60,wet)*(1.-.35*fB.x);
      ccl=cw*front*nd*.74*mix(1.,.55,wet);cc2=cw*(front*nd*mix(1.,.55,wet)+L*vec3(.30,.20,.085)*(1.-.5*wet)*(.7+.6*fA.y))+thr*.85;
      vec3 rand=mix(vec3(1.),vec3(.66,.50,.34),smoothstep(.40,.49,hxq+.05*(nf.x-.5)))*(1.-.05*smoothstep(.6,.25,fB.z));cc2*=rand;ccl*=rand;
    }
    col=mix(col*(1.-.3*cv),cc2,cv);lost=mix(lost,ccl,cv);spec*=1.-cv;dome=cv;
  }
  // the rim: a bead of wax that glows from inside and takes the window light on its shoulder
  vec2 en=q/max(length(q),1e-4);
  {vec2 aq=abs(q);if(aq.x>dot(aq,vec2(.5,HY)))en=vec2(sign(q.x),0.);else en=vec2(.5*sign(q.x),HY*sign(q.y));}
  float bead=clamp(er/rimW,0.,1.);vec3 bn=normalize(vec3(-en*(bead*bead)*1.1,1.));
  float lam=max(0.,dot(bn,normalize(vec3(lit,.95))));
  vec3 matt=front*mix(vec3(1.,.86,.58),vec3(.55,.36,.20),old)*(.10+.36*lam),shiny=front*.35*pow(lam,22.);
  vec3 rc=wax(.80+.4*nf.x,old*.85)*L*(.86+.30*bead)+matt+shiny,rcl=matt*.75+shiny;
  if(w0<.985){float raw=.55*(1.-w0);rc=mix(rc,vec3(1.,.93,.74)*(L*.62+front*.35),raw);rcl*=1.-raw;}
  float rk=rim*(1.-dome*.62);
  col=mix(col,rc,rk);lost=mix(lost,rcl,rk);
  spec*=1.-rim;
  spec*=1.35;col+=spec*front;lost+=.8*spec*front;
  o=vec4(col,1.);oS=vec4(lost/max(col,1e-3),rk>.5?.16:.35+dep*.35);
  }
  if(uLand>.5){float in_=ledge(p);float m=smoothstep(-px,px,in_);o.rgb*=mix(1.,.45,smoothstep(-1.6,0.,in_));if(m>0.)o.rgb=mix(o.rgb,rock(p,max(in_,0.)),m);if(m>.5)oS=vec4(vec3(.6),0.);}
}`;

/** The layer above with the shadows bees throw on it now, and the glass that shows a tension. uWide: how far apart it looks, in pixels, when drawn small. */
export const LAY_FS = CELLS + `
in vec2 uv;out vec4 o;uniform sampler2D uComb,uRobs,uShadow;uniform float uLens,uLand;uniform vec2 uWide;
vec3 heat(float t){t=clamp(t,0.,1.);return mix(mix(vec3(.02,.03,.16),vec3(.42,.05,.36),smoothstep(0.,.45,t)),mix(vec3(.95,.32,.06),vec3(1.,.95,.62),smoothstep(.72,1.,t)),smoothstep(.4,.78,t));}

vec3 lay(vec4 c,vec4 r){
  float s=texture(uShadow,uv).r;if(r.a<.1)return c.rgb*(1.-r.rgb*s);
  float t=max(texture(uShadow,uv+normalize(vec2(-.55,.83))*r.a*uCam.z/uRes).r,s*(r.a<.25?.7:.55));return c.rgb*(1.-r.rgb*t)*(1.-.42*s);
}
void main(){
  vec4 r;
  if(uWide.x>0.){vec4 c=vec4(0);r=vec4(0);for(int i=0;i<4;i++){vec2 u=uv+uWide*(vec2(i&1,i>>1)*2.-1.);c+=texture(uComb,u)*.25;r+=texture(uRobs,u)*.25;}o=vec4(lay(c,r),1.);}
  else{ivec2 i=ivec2(gl_FragCoord.xy);r=texelFetch(uRobs,i,0);o=vec4(lay(texelFetch(uComb,i,0),r),1.);}
  if(uLens>.01&&(uLand<2.||r.r>.3)){
    vec2 p=uCam.xy+(uv-.5)*uRes*vec2(1.,-1.)/uCam.z,cl;ivec2 il=cellOf(p,cl);vec2 fr=p-cl;float val=D2(il).r,lum=dot(o.rgb,vec3(.3,.55,.15));
    if(uLand<2.)val=mix(val,D2(il+ivec2(fr.x>0.?1:-1,0)).r,min(.5,abs(fr.x)));
    o.rgb=mix(o.rgb,heat(val)*(uLand<2.?.35+.9*lum:.30+1.5*lum),uLens*(uLand<2.?.86:.84));
  }
}`;
