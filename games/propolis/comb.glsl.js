// The comb: every pixel is traced into its hexagonal cell. Light comes from behind.
export const NOISE_FS = `
in vec2 uv;out vec4 o;
float h(vec2 p,float w){p=mod(p,w);vec3 q=fract(vec3(p.xyx)*.1031+.07);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i,w),h(i+vec2(1,0),w),f.x),mix(h(i+vec2(0,1),w),h(i+vec2(1,1),w),f.x),f.y);}
float fbm(vec2 p,float w){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p,w);p=p*2.+17.;w*=2.;a*=.5;}return s;}
float cellular(vec2 p,float w){vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 q=g+vec2(h(i+g,w),h(i+g+31.7,w))-f;d=min(d,dot(q,q));}return sqrt(d);}
void main(){vec2 p=uv;o=vec4(fbm(p*8.,8.),fbm(p*32.+3.,32.),cellular(p*48.,48.),h(floor(p*512.),512.));}`;

export const COMB_FS = `
in vec2 uv;out vec4 o;
uniform vec2 uRes;uniform vec4 uCam;uniform vec2 uGrid;uniform vec2 uSpan;
uniform sampler2D uD0,uD1,uD2,uShadow,uNoise;
uniform vec3 uLight,uFront,uSeasonA,uSeasonB,uSeasonC;uniform float uTime,uLens,uCold;uniform vec2 uSun;
const float HY=.8660254,D=1.75;
ivec2 cellOf(vec2 p,out vec2 c){
  vec2 s=vec2(1.,HY*2.);p.y-=.57735;p.x-=.5;
  vec2 a=round(p/s)*s,b=(round((p-s*.5)/s))*s+s*.5;
  vec2 da=p-a,db=p-b;c=dot(da,da)<dot(db,db)?a:b;
  float r=round(c.y/HY);int ri=int(r);
  int q=int(round(c.x-.5*float(ri&1)));
  c+=vec2(.5,.57735);return ivec2(q+1,ri+1);
}
vec4 D0(ivec2 c){return texelFetch(uD0,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D1(ivec2 c){return texelFetch(uD1,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
vec4 D2(ivec2 c){return texelFetch(uD2,clamp(c,ivec2(0),ivec2(uGrid)-1),0);}
float hx(vec2 q){q=abs(q);return max(q.x,dot(q,vec2(.5,HY)));}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 toLin(vec3 c){return c*c;}

// the garden outside the back pane, far out of focus
vec3 garden(vec2 p){
  vec2 g=p/uSpan;
  vec3 c=mix(uSeasonA,uSeasonB,smoothstep(-.1,1.05,g.y+.12*sin(g.x*5.+1.)));
  for(int k=0;k<2;k++){
    float s=k==0?7.5:4.2;vec2 q=p/s+float(k)*vec2(3.7,1.9)+vec2(uTime*.004,0.);vec2 i=floor(q);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=i+vec2(x,y);float h=hash(n+float(k)*9.);vec2 ce=n+.5+.42*(vec2(hash(n+3.),hash(n+7.))-.5);
      float r=.3+.38*h,d=length(q-ce);float m=smoothstep(r,r-.09,d)*(.7+.4*smoothstep(r*.5,r,d));
      c=mix(c,mix(uSeasonC,uSeasonA*1.25,hash(n+13.)),m*(k==0?.20:.15)*step(.35,hash(n+21.)));}
  }
  return c*uLight;
}
// what shines through wax of a given thickness and age
vec3 wax(float t,float old){return exp(-t*(vec3(.17,.74,2.35)+old*vec3(1.1,1.9,2.6)));}
vec3 heat(float t){t=clamp(t,0.,1.);return mix(mix(vec3(.02,.03,.16),vec3(.42,.05,.36),smoothstep(0.,.45,t)),mix(vec3(.95,.32,.06),vec3(1.,.95,.62),smoothstep(.72,1.,t)),smoothstep(.4,.78,t));}

void main(){
  vec2 sp=(uv-.5)*uRes*vec2(1.,-1.);
  vec2 p=uCam.xy+sp/uCam.z;vec2 v=(p-uCam.xy)/uCam.w; // sideways drift of the sight line per unit of depth
  float px=1./uCam.z;
  // light behind the comb: strongest where the sun stands, dappled by the garden
  vec2 gp=(p/uSpan-uSun)*vec2(1.,.62);vec4 dap=texture(uNoise,p*.0085+vec2(uTime*.0006,0.));
  float beam=.48+.80*exp(-dot(gp,gp)*4.2)+1.1*(dap.x-.5)+.5*(texture(uNoise,p*.021+.4).x-.5);
  vec3 Lb=uLight*max(beam,.22)*mix(vec3(1.05,.86,.66),vec3(1.),clamp(beam,0.,1.));
  vec2 c;ivec2 id=cellOf(p,c);vec4 d0=D0(id);
  vec3 bg=garden(p+v*9.)*(.07+.17*clamp(beam,0.,1.4));
  float w0=d0.g;vec2 pp=p;float z0=0.;
  // unfinished walls stand lower: walk the sight line down to them
  if(w0<.985){float z=(1.-w0)*D*.86;vec2 p2=p+v*z;vec2 c2;ivec2 i2=cellOf(p2,c2);vec4 e=D0(i2);if(e.g>.02){pp=p2;z0=(1.-e.g)*D*.86;id=i2;c=c2;d0=e;w0=e.g;}else{id=i2;c=c2;d0=e;w0=0.;pp=p2;}}
  vec2 q=pp-c;
  if(w0<.02){
    // open space: the outer faces of neighbouring walls still show at a slant
    vec2 pb=p+v*D;vec2 cb;ivec2 ib=cellOf(pb,cb);float nb=D0(ib).g;
    vec3 col=bg;float sh=texture(uShadow,uv).r;
    if(nb>.5&&D0(cellOf(p,cb)).g<.02){vec3 w=wax(1.5,D1(ib).a);col=w*Lb*.75;}
    // the wall next door is as thick on this side as on the other
    vec2 q0=p-c;float m=0.;vec3 rc=vec3(0);
    for(int k=0;k<6;k++){float an=float(k)*1.0471976;vec2 n=vec2(cos(an),sin(an));vec2 cn;ivec2 in_=cellOf(c+n,cn);float w=D0(in_).g;if(w<.8)continue;
      vec2 t=vec2(-n.y,n.x);float along=clamp(dot(q0,t),-.2887,.2887);float d=length(q0-n*.5-t*along);
      float rw=(.050+.055*texture(uNoise,p*.11).x)*smoothstep(.8,.97,w);float mm=1.-smoothstep(rw-px*.75,rw+px*.75,d);
      if(mm>m){m=mm;vec2 dn=normalize(q0-n*.5-t*along+1e-5);float lam=max(0.,dot(normalize(vec3(dn*pow(d/rw,2.)*1.1,1.)),normalize(vec3(-.55,-.83,.95))));
        rc=wax(.95,D1(in_).a)*Lb*(1.05-.35*d/rw)+uFront*mix(vec3(1.,.84,.55),vec3(.55,.36,.20),D1(in_).a)*(.10+.36*lam);if(w<.985)rc=mix(rc,vec3(1.,.90,.68)*(Lb*.62+uFront*.35),.5*(1.-w));}}
    col=mix(col*(1.-.0*m),rc,m);
    o=vec4(col*(1.-.72*sh),1.);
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
  vec3 col;vec3 L=Lb;
  // light inside this neighbourhood: cooler rim, bright heart
  float dep=min(tw,zc);vec2 hp=q+v2*dep;
  vec2 lit=normalize(vec2(-.55,-.83)); // window light, from upper left
  float sh0=texture(uShadow,uv).r;
  vec2 shOff=(lit*-(.35+dep*.35))*uCam.z/uRes*vec2(1.,-1.);
  float sh=max(texture(uShadow,uv+shOff*-1.).r,sh0*.55);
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
      spec=win*.42+cres*1.1;spec*=(1.-.8*sh)*(.55+.45*amt);
    }
  }
  if(pollen&&!onWall){
    vec2 s=q+v2*zc;vec4 g=texture(uNoise,s*.42+seed*3.);vec4 g2=texture(uNoise,s*.16+seed);
    float lay=.8+.35*g2.x;vec3 pc=toLin(mix(d1.rgb,d1.gbr,.10*g2.y));
    pc*=mix(vec3(1.),vec3(.72,.62,.9),step(.62,g2.y)*.35);
    float bump=smoothstep(.75,.1,g.z);float nd=.62+.5*bump+.6*dot(s,lit);
    col=pc*(front*.72*nd*lay*(1.-.7*sh)+L*.30*(1.-.4*smoothstep(.2,.45,hx(s))));
    col*=.55+.45*smoothstep(.0,.10,a-hx(s));
  }
  if(kind==1){ // an egg, stood on the floor of the cell
    float z=depth-.18;vec2 s=q+v2*z;float t=(seed-.5)*1.6;vec2 ax=vec2(cos(t),sin(t));float u=clamp(dot(s,ax),-.075,.075);float r=length(s-ax*u)-.034;
    float m=smoothstep(px*.8,-px*.8,r);float hl=clamp(1.-length(s-ax*u-lit*.012)/.04,0.,1.);
    if(tw>z)col=mix(col*(1.-.4*smoothstep(.06,.0,r)),vec3(.92,.90,.84)*(front*.75+L*.36)*(.7+.5*hl),m);
  }
  if(kind==2){ // larva
    float g=smoothstep(0.,1.,prog);float z=mix(depth-.10,.55,g*g);vec2 s=q+v2*z;
    float R=mix(.07,.205,g),wd=mix(.032,.175,g);float t=seed*6.283;mat2 M=mat2(cos(t),sin(t),-sin(t),cos(t));vec2 k=M*s;
    float an2=atan(k.y,k.x);float open=mix(2.2,.52,g);
    float aa=clamp(an2,-3.14159+open*.5,3.14159-open*.5);vec2 cc=vec2(cos(aa),sin(aa))*R;
    float taper=mix(.62,1.,smoothstep(0.,.9,3.14159-open*.5-abs(aa)));
    float seg=aa*(9.+4.*g);float ring=.5+.5*cos(seg*2.);float wd2=wd*taper*(1.-.055*ring*g);
    vec2 of=k-cc;float r=length(of);float m=smoothstep(px*.8,-px*.8,r-wd2);
    vec2 of2=transpose(M)*of/max(wd2,.001);float nzv=sqrt(max(0.,1.-dot(of2,of2)));
    vec3 base=vec3(.90,.875,.80);
    float dif=.52+.42*dot(of2,lit)+.30*nzv;float trans=.55+.45*(1.-nzv);
    vec3 lc=base*(front*.95*dif*(1.-.65*sh)+L*vec3(1.,.80,.52)*.36*trans);
    lc*=1.-.17*ring*g*(.4+.6*nzv);
    lc+=front*.55*pow(max(0.,dot(normalize(vec3(of2,nzv+.001)),normalize(vec3(lit*.75,.66)))),34.)*(1.-sh);
    vec3 jelly=mix(col,vec3(.93,.90,.80)*(front*.5+L*.42),.55*smoothstep(.40,.12,hx(s))*(1.-g*.4));
    if(tw>z||g>.6){col=mix(jelly*(1.-.42*smoothstep(.10,.0,r-wd2)),lc,m);}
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
    vec3 cc2;
    if(br){
      float hgt=big>.5?1.45:.95;vec2 n=q*2.05*hgt*(.6+.8*smoothstep(.1,.45,hxq))+ng*1.5;float nd=.60+.62*dot(n,lit);
      float pore=smoothstep(.34,.10,fB.z)*.5+.5*smoothstep(.62,.40,fA.x);
      vec3 cw=mix(vec3(.60,.37,.17),vec3(.34,.19,.085),clamp(old*.9+.35*fA.x-.1,0.,1.));
      cw*=1.-.30*pore;
      cc2=cw*(front*nd*(1.-.72*sh)*1.02+L*vec3(1.,.62,.28)*(.20+.42*(1.-ed))*(1.-.5*old));
      cc2+=front*.05*pow(max(0.,nd-.5),2.);
    }else{
      vec3 hc=toLin(d1.rgb);vec2 dap2=vec2(texture(uNoise,p*.12+.1).x,texture(uNoise,p*.12+.6).x);
      vec2 n=q*1.15+q*1.5*smoothstep(.26,.46,hxq)+ng*1.5+(dap2-.5)*1.5;float nd=.70+.55*dot(n,lit);
      float wet=smoothstep(.50,.66,fA.x+.32*(seed-.5));
      vec3 cw=mix(vec3(1.,.77,.47),vec3(.84,.50,.19),.55*fA.x+.35*old);
      vec3 thr=pow(max(hc,vec3(.003)),vec3(.62))*L*mix(.26,.60,wet)*(1.-.35*fB.x);
      cc2=cw*(front*nd*(1.-.74*sh)*mix(1.,.55,wet)+L*vec3(.30,.20,.085)*(1.-.5*wet)*(.7+.6*fA.y))+thr*.85;cc2*=mix(vec3(1.),vec3(.66,.50,.34),smoothstep(.40,.49,hxq+.05*(nf.x-.5)));
      cc2*=1.-.05*smoothstep(.6,.25,fB.z);
    }
    col=mix(col*(1.-.3*cv),cc2,cv);spec*=1.-cv;dome=cv;
  }
  // the rim: a bead of wax that glows from inside and takes the window light on its shoulder
  vec2 en=q/max(length(q),1e-4);
  {vec2 aq=abs(q);if(aq.x>dot(aq,vec2(.5,HY)))en=vec2(sign(q.x),0.);else en=vec2(.5*sign(q.x),HY*sign(q.y));}
  float bead=clamp(er/rimW,0.,1.);vec3 bn=normalize(vec3(-en*(bead*bead)*1.1,1.));
  float lam=max(0.,dot(bn,normalize(vec3(lit,.95))));
  float rs=texture(uShadow,uv-lit*vec2(1.,-1.)*-.16*uCam.z/uRes).r;rs=max(rs,sh0*.7);
  vec3 rc=wax(.80+.4*nf.x,old*.85)*L*(.86+.30*bead)+front*mix(vec3(1.,.86,.58),vec3(.55,.36,.20),old)*(.10+.36*lam)*(1.-.75*rs);
  rc+=front*.35*pow(lam,22.)*(1.-rs);
  if(w0<.985)rc=mix(rc,vec3(1.,.93,.74)*(L*.62+front*.35),.55*(1.-w0));
  float rk=rim*(1.-dome*.62);
  col=mix(col,rc,rk);
  spec*=1.-rim;
  // contact shade where bees stand
  col*=1.-.42*sh0;
  col+=spec*front*1.35;
  if(kind!=0&&d2.b>0.&&d2.b<.4&&kind==3){} 
  o=vec4(col,1.);
  }
  // the edge of comb throws a little shade on what is behind
  if(uLens>.01){
    vec2 cl;ivec2 il=cellOf(p,cl);vec2 fr=p-cl;
    vec4 t=D2(il);float val=t.r;
    vec4 t1=D2(il+ivec2(fr.x>0.?1:-1,0));val=mix(val,t1.r,min(.5,abs(fr.x)));
    vec3 hv=heat(val);float lum=dot(o.rgb,vec3(.3,.55,.15));
    o.rgb=mix(o.rgb,hv*(.35+.9*lum),uLens*.86);
  }
}`;
