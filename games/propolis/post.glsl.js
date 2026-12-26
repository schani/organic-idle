// Depth of field, bloom, film response, and the wooden window everything is seen through.
export const POST = {
  copy: `in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){o=vec4(texture(uT,uv).rgb,1.);}`,
  down: `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;void main(){vec3 s=vec3(0);s+=texture(uT,uv+uPx*vec2(-1,-1)).rgb+texture(uT,uv+uPx*vec2(1,-1)).rgb+texture(uT,uv+uPx*vec2(-1,1)).rgb+texture(uT,uv+uPx*vec2(1,1)).rgb;o=vec4(min(s*.25,vec3(8.)),1.);}`,
  blur: `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uD;void main(){vec3 s=texture(uT,uv).rgb*.28;s+=(texture(uT,uv+uD).rgb+texture(uT,uv-uD).rgb)*.23;s+=(texture(uT,uv+uD*2.2).rgb+texture(uT,uv-uD*2.2).rgb)*.13;o=vec4(s,1.);}`,
  dof: `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uRes,uFocus;uniform float uDof,uDpr;
float coc(vec2 u){vec2 d=(u-uFocus)*vec2(1.72,1.9);return smoothstep(.62,1.28,length(d))*uDof;}
void main(){float c=coc(uv);if(c<.01){o=texture(uT,uv);return;}float r=c*8.5*uDpr;vec3 s=vec3(0);float w=0.;
for(int i=0;i<22;i++){float f=float(i)+.5;float a=f*2.39996;vec2 q=vec2(cos(a),sin(a))*sqrt(f/22.)*r;vec3 t=texture(uT,uv+q/uRes).rgb;float k=1.+dot(t,vec3(.35))*1.2;s+=t*k;w+=k;}o=vec4(s/w,1.);}`,
  final: `in vec2 uv;out vec4 o;uniform sampler2D uT,uDofT,uB2,uB3,uB4,uB5,uNoise,uSlitT;uniform vec2 uRes,uFocus;uniform float uDof,uDpr,uTime,uChrome,uLand;uniform vec4 uFrame,uSlit;uniform vec3 uFront;
float coc(vec2 u){vec2 d=(u-uFocus)*vec2(1.72,1.9);return smoothstep(.62,1.28,length(d))*uDof;}
vec3 film(vec3 x){float l=dot(x,vec3(.3,.6,.1));x=max(mix(vec3(l),x,.94),0.);x*=.90*mix(.72,1.12,smoothstep(0.,.55,l));return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// rope and split bamboo, as the honey hunters carry them
vec3 cane(vec2 p,bool across,out float relief){
  vec2 g=across?p.yx:p;float w=19.,k=floor(g.y/w),v=fract(g.y/w)*2.-1.,at=g.x/210.+fract(k*.618)*1.7;float node=abs(fract(at)-.5)*210.;
  float fib=texture(uNoise,vec2(g.x*.0012+k*.13,g.y*.10)).y,blot=texture(uNoise,g*vec2(.0016,.006)+k*.21).x;
  vec3 c=mix(vec3(.205,.122,.044),vec3(.098,.050,.019),smoothstep(.40,.66,blot));c*=.72+.55*fib;
  float r=sqrt(max(0.,1.-v*v));c*=.18+.92*r*(1.-.35*v);c*=1.-.62*smoothstep(3.2,1.,node)+.22*smoothstep(7.,3.5,node);
  relief=fib+.35*r;return c;
}
// silver-grey timber that has stood dead a long while
vec3 grey(vec2 p,bool across,out float relief){
  vec2 g=across?p.yx:p;float y=g.y+34.*(texture(uNoise,vec2(g.x*.0009,g.y*.0016)).x-.5);float a=texture(uNoise,vec2(g.x*.0007,y*.020)).x,b=texture(uNoise,vec2(g.x*.0022,y*.13)).y,f=texture(uNoise,vec2(g.x*.004,y*.5)).y;
  vec3 c=mix(vec3(.150,.105,.075),vec3(.070,.044,.030),smoothstep(.35,.65,a));c*=.55+.85*b;float crack=smoothstep(.60,.74,f)*smoothstep(.4,.6,a);c*=1.-.6*crack;relief=b-.7*crack;return c;
}
vec3 wood(vec2 p,bool across,out float relief){ // p in css px
  if(uLand>1.5)return grey(p,across,relief);if(uLand>.5)return cane(p,across,relief);
  vec2 g=across?p.yx:p;float seed=across?.37:0.;
  float bow=(texture(uNoise,vec2(g.x*.00035+seed,g.y*.0011)).x-.5);
  float y=g.y+bow*62.+4.*sin(g.x*.006+seed*9.);
  float board=texture(uNoise,vec2(g.x*.00012+seed,y*.0052)).x;
  float ring=texture(uNoise,vec2(g.x*.00022+seed+.3,y*.030)).y;
  float late=smoothstep(.40,.68,ring);
  float fib=texture(uNoise,vec2(g.x*.0016+seed,y*.17)).y,fine=texture(uNoise,vec2(g.x*.0052+seed,y*.55)).y;
  vec3 c=mix(vec3(.205,.112,.055),vec3(.092,.045,.022),late*.8);
  c*=.70+.75*board;c*=.66+.68*fib;
  float pore=smoothstep(.56,.72,fine);c*=1.-.42*pore;
  relief=fib-.6*pore-.3*late;return c;
}
void main(){
  vec2 f=vec2(uv.x,1.-uv.y)*uRes;
  float c=coc(uv);
  vec3 s=mix(texture(uT,uv).rgb,texture(uDofT,uv).rgb,smoothstep(.04,.35,c));
  vec3 bl=texture(uB2,uv).rgb*.16+texture(uB3,uv).rgb*.22+texture(uB4,uv).rgb*.30+texture(uB5,uv).rgb*.32;
  s=mix(s,bl,.055)+max(bl-.62,0.)*.30;
  vec2 v=(uv-uFocus)*vec2(1.15,1.2);s*=1.-.42*smoothstep(.25,1.05,dot(v,v)*1.9);
  // hive frame
  float L=f.x-uFrame.x,Ri=uRes.x-uFrame.z-f.x,To=f.y-uFrame.y,Bo=uRes.y-uFrame.w-f.y;
  float in_=min(min(L,Ri),min(To,Bo))/uDpr;
  vec3 col=film(s);
  if(uChrome>.5){
    // the rail throws its shade a little way onto the glass
    col*=mix(.42,1.,smoothstep(-2.,16.,To/uDpr))*mix(.62,1.,smoothstep(-2.,11.,L/uDpr))*mix(.72,1.,smoothstep(-1.,8.,Bo/uDpr))*mix(.80,1.,smoothstep(-1.,7.,Ri/uDpr));
    if(in_<0.){
      vec2 p=f/uDpr;bool side=(L<0.||Ri<0.)&&To>0.&&Bo>0.;float rel;vec3 w=wood(p,side,rel);
      float e=-in_;vec3 g=texture(uB4,clamp(uv+vec2(L<0.?1.:Ri<0.?-1.:0.,To<0.?-1.:Bo<0.?1.:0.)*vec2(14.,14.)*uDpr/uRes,0.,1.)).rgb;
      vec3 lit=uFront*(1.25+.55*rel);
      lit*=1.-.30*smoothstep(0.,60.,To<0.?e:0.);
      vec3 wc=w*lit;
      float bev=smoothstep(7.,0.,e);
      // chamfer catches the glow of the comb
      wc=mix(wc,w*(uFront*.35+g*1.7),bev*.9);wc*=1.-.55*smoothstep(1.4,.0,e);
      float out_=min(min(p.x,uRes.x/uDpr-p.x),min(p.y,uRes.y/uDpr-p.y));wc*=.62+.38*smoothstep(0.,9.,out_);
      col=film(wc*1.25);
      // the meadow slit
      vec4 S=uSlit;vec2 d=max(S.xy-f,f-S.zw)/uDpr;float sd=max(d.x,d.y);
      float rd=length(max(d+5.,0.))+min(max(d.x,d.y)+5.,0.)-5.;
      col*=mix(1.,.55,smoothstep(5.,0.,rd))*(1.+.5*smoothstep(2.6,1.2,rd)*step(0.,rd)*step(f.y/uDpr,S.w/uDpr+3.)*.6);
      if(rd<0.){vec2 su=(f-S.xy)/(S.zw-S.xy);vec3 m=texture(uSlitT,vec2(su.x,1.-su.y)).rgb;
        float sh=mix(.35,1.,smoothstep(0.,11.,(f.y-S.y)/uDpr))*mix(.5,1.,smoothstep(0.,8.,(f.x-S.x)/uDpr))*mix(.7,1.,smoothstep(0.,6.,(S.z-f.x)/uDpr));
        col=mix(col,m*sh,smoothstep(0.,-1.2,rd));}
    }
  }
  col+=(hash(f+fract(uTime)*91.)-.5)*.028*sqrt(dot(max(col,0.),vec3(.33))+.0003);
  o=vec4(pow(max(col,0.),vec3(1./2.2)),1.);
}`,
};
