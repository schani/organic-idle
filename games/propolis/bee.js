// One honeybee as geometry, drawn many times. Body space: x forward, y to her left, z away from the comb; length 1.
import { makeRng } from '../../shared/rng.js';

const PART = { abdomen: 1, thorax: 2, head: 3, eye: 4, leg: 5, antenna: 6, wing: 7, hair: 8, pollen: 9, mite: 10 };

class Mesh {
  constructor(coarse = 1) { this.v = []; this.i = []; this.coarse = coarse; this.round = coarse > 2 ? coarse : 1; } // round: the same for parts whose outline shows
  add(p, n, part, u, w, bone = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], part, u, w, bone); return this.v.length / 10 - 1; }
  grid(nu, nv, f, round = this.coarse) {
    nu = Math.max(4, Math.round(nu / this.coarse)); nv = Math.max(4, Math.round(nv / round));
    const base = this.v.length / 10;
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) f(a / nu, b / nv);
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const k = base + a * (nv + 1) + b; this.i.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
  }
  ellipsoid(c, r, nu, nv, part, bone = 0, warp = (p) => p, round) {
    this.grid(nu, nv, (a, b) => {
      const t = Math.PI * a, f = 2 * Math.PI * b, n = [Math.cos(t), Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f)];
      const p = warp([n[0] * r[0], n[1] * r[1], n[2] * r[2]]);
      const m = [n[0] / r[0], n[1] / r[1], n[2] / r[2]], l = Math.hypot(...m);
      this.add([c[0] + p[0], c[1] + p[1], c[2] + p[2]], m.map((x) => x / l), part, a, b, bone);
    }, round);
  }
  arrays() { return [new Float32Array(this.v), new Uint16Array(this.i)]; }
}

const ABD = [[0, 0.012], [0.05, 0.05], [0.13, 0.098], [0.26, 0.133], [0.42, 0.146], [0.58, 0.138], [0.74, 0.116], [0.88, 0.080], [0.96, 0.044], [1, 0.002]];
export function profile(s) {
  for (let k = 1; k < ABD.length; k++) if (s <= ABD[k][0]) { const [a, x] = ABD[k - 1], [b, y] = ABD[k]; let t = (s - a) / (b - a); t = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return x + (y - x) * t; }
  return 0;
}
const SEG = [0.0, 0.17, 0.33, 0.49, 0.65, 0.81, 1];

/** coarse: how many times fewer facets, for bees drawn small. */
export function buildBee(coarse = 1) {
  const body = new Mesh(coarse), rng = makeRng(5), hair = [];
  const X0 = -0.035, LEN = 0.475;
  // abdomen: six overlapping plates
  body.grid(34, 16, (s, b) => {
    const f = 2 * Math.PI * b;
    let k = 0; while (k < 5 && s > SEG[k + 1]) k++;
    const u = (s - SEG[k]) / (SEG[k + 1] - SEG[k]);
    const r = profile(s) * (0.965 + 0.05 * u), e = 0.004, dr = (profile(Math.min(1, s + e)) - profile(Math.max(0, s - e))) / (2 * e * LEN) - 0.22;
    const n = [dr, Math.cos(f), Math.sin(f)], l = Math.hypot(...n);
    body.add([X0 - s * LEN, r * Math.cos(f), r * 0.9 * Math.sin(f) - 0.05 * s * s - 0.005], [n[0] / l, n[1] / l, n[2] / l], PART.abdomen, s, b, 20);
  }, body.round);
  body.ellipsoid([0.085, 0, 0.018], [0.128, 0.122, 0.112], 10, 14, PART.thorax);
  body.ellipsoid([0.265, 0, -0.022], [0.062, 0.096, 0.078], 9, 12, PART.head, 0, ([x, y, z]) => [x * (1 - 0.35 * Math.abs(y) / 0.096) - 0.16 * Math.abs(y), y, z], body.round);
  for (const s of [1, -1]) body.ellipsoid([0.258, s * 0.076, -0.018], [0.047, 0.027, 0.06], 7, 8, PART.eye, 0, undefined, body.round);
  // legs: the shader poses them. Here only distance along, and angle round, the limb.
  for (let leg = 0; leg < 6; leg++) body.grid(12, 5, (a, b) => {
    const f = 2 * Math.PI * b, j = a * 3, hind = leg >= 4;
    let r = j < 1 ? 0.0185 - 0.004 * j : j < 2 ? 0.0135 + (hind ? 0.0155 : 0.004) * Math.sin(Math.PI * Math.min(1, (j - 1) * 0.72 + 0.12)) : 0.0105 - 0.005 * (j - 2);
    if (j > 1.999 && hind && j < 2.4) r = 0.0145;
    if (a === 1) r = 0.002;
    body.add([j, Math.cos(f), Math.sin(f)], [r, 0, 0], PART.leg, a, b, 1 + leg);
  });
  for (let k = 0; k < 2; k++) body.grid(8, 4, (a, b) => { const f = 2 * Math.PI * b, j = a * 2; body.add([j, Math.cos(f), Math.sin(f)], [j < 1 ? 0.0068 : 0.0085 - 0.0015 * (j - 1), 0, 0], PART.antenna, a, b, 7 + k); });
  for (let k = 0; k < 2; k++) body.ellipsoid([0, 0, 0], [0.052, 0.034, 0.036], 7, 8, PART.pollen, 11 + k, (p) => p);
  body.ellipsoid([0.0, 0.066, 0.118], [0.026, 0.036, 0.013], 5, 8, PART.mite, 13);

  const strand = (p, n, len, w, part) => hair.push([p, n, len, w, part]);
  const on = (c, r, count, len, zmin, back) => {
    for (let k = 0; k < count;) {
      const a = rng.range(-1, 1), f = rng.range(0, 2 * Math.PI), q = Math.sqrt(1 - a * a), n = [a, q * Math.cos(f), q * Math.sin(f)];
      if (n[2] < zmin) continue;
      const bare = n[2] > 0.94 ? 0.6 : 1;
      if (rng.next() > bare) { k++; continue; }
      const d = [n[0] - back + rng.range(-0.3, 0.3), n[1] + rng.range(-0.3, 0.3), n[2] * 0.9 + rng.range(-0.2, 0.35)], l = Math.hypot(...d);
      strand([c[0] + n[0] * r[0] * 0.97, c[1] + n[1] * r[1] * 0.97, c[2] + n[2] * r[2] * 0.97], d.map((x) => x / l), len * rng.range(0.6, 1.25), rng.next(), 1); k++;
    }
  };
  on([0.085, 0, 0.018], [0.128, 0.122, 0.112], 1000, 0.044, -0.15, 0.25);
  on([0.262, 0, -0.018], [0.055, 0.075, 0.075], 130, 0.026, 0.1, -0.2);
  // pale felt at the front of each plate
  for (let k = 0; k < 560; k++) {
    const seg = Math.min(4, (rng.next() * rng.next() * 6) | 0), s = SEG[seg] + (seg ? 0.012 : 0.03) + rng.next() * (seg ? 0.035 : 0.10), f = rng.range(-0.15, Math.PI + 0.15), r = profile(s);
    strand([X0 - s * LEN, r * Math.cos(f), r * 0.9 * Math.sin(f) - 0.05 * s * s], [-0.85, Math.cos(f) * 0.5, Math.sin(f) * 0.5], (seg ? 0.020 : 0.036) * rng.range(0.6, 1.3), rng.next(), 2);
  }
  // shuffle so that fewer can be drawn when bees are small
  for (let k = hair.length - 1; k > 0; k--) { const j = rng.int(k + 1); [hair[k], hair[j]] = [hair[j], hair[k]]; }
  const H = [];
  for (const [p, n, len, r, part] of hair) for (const [t, side] of [[0, -1], [0, 1], [1, 0]]) H.push(p[0], p[1], p[2], n[0] * len, n[1] * len, n[2] * len, t, side, r, part);

  // wings: fore and hind on each side, a gently cambered sheet
  const wing = new Mesh();
  for (let w = 0; w < 4; w++) wing.grid(8, 4, (a, b) => wing.add([a, b, 0], [0, 0, 1], PART.wing, a, b, w));
  const [bv, bi] = body.arrays(), [wv, wi] = wing.arrays();
  return { body: [bv, bi], hair: new Float32Array(H), wing: [wv, wi] };
}

/** Wing membranes with their veins: R vein, G membrane shape, for fore (left half) and hind (right half). */
export function wingTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256);
  const outline = (x0, pts) => { g.beginPath(); g.moveTo(x0 + pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i += 3) g.bezierCurveTo(x0 + pts[i][0], pts[i][1], x0 + pts[i + 1][0], pts[i + 1][1], x0 + pts[i + 2][0], pts[i + 2][1]); g.closePath(); };
  const fore = [[6, 60], [120, 30], [260, 22], [400, 34], [470, 42], [506, 74], [498, 118], [486, 178], [420, 222], [330, 226], [230, 226], [120, 150], [6, 84]];
  const hind = [[8, 60], [110, 28], [240, 30], [360, 52], [430, 66], [440, 110], [410, 150], [370, 200], [280, 214], [200, 200], [120, 180], [60, 130], [8, 90]];
  g.fillStyle = 'rgb(0,255,0)'; outline(0, fore); g.fill(); outline(512, hind); g.fill();
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgb(255,0,0)'; g.lineCap = 'round';
  const line = (x0, w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0 + p[0], p[1]); if (p.length === 8) g.bezierCurveTo(x0 + p[2], p[3], x0 + p[4], p[5], x0 + p[6], p[7]); else for (let i = 2; i < p.length; i += 2) g.lineTo(x0 + p[i], p[i + 1]); g.stroke(); };
  line(0, 9, 6, 62, 120, 34, 260, 26, 400, 38); line(0, 6, 8, 70, 130, 58, 230, 62, 300, 66); line(0, 5, 10, 76, 120, 100, 210, 130, 300, 134);
  line(0, 5, 10, 80, 110, 130, 190, 190, 300, 222); line(0, 5, 300, 66, 350, 58, 390, 52, 425, 44); line(0, 4, 300, 134, 360, 140, 420, 150, 488, 156);
  line(0, 4, 170, 58, 178, 90, 182, 118); line(0, 4, 238, 62, 228, 90, 244, 132); line(0, 4, 300, 66, 288, 92, 312, 134); line(0, 4, 352, 58, 362, 88, 344, 104, 372, 142);
  line(0, 4, 228, 92, 288, 92); line(0, 4, 288, 92, 362, 88); line(0, 4, 236, 134, 226, 170, 214, 200); line(0, 4, 326, 136, 332, 180, 340, 224); line(0, 3, 362, 88, 430, 92, 500, 104); line(0, 3, 372, 142, 420, 190, 440, 206);
  line(512, 8, 8, 64, 110, 34, 240, 38, 350, 58); line(512, 5, 10, 74, 120, 88, 230, 100, 420, 122); line(512, 4, 10, 80, 90, 130, 170, 160, 260, 206); line(512, 4, 190, 96, 184, 130, 200, 176); line(512, 4, 220, 40, 226, 70, 240, 100);
  return c;
}

const COMMON = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aK;
layout(location=3) in vec4 iA;layout(location=4) in vec4 iB;layout(location=5) in vec4 iC;layout(location=6) in vec4 iD;
uniform vec2 uRes;uniform vec4 uCam;uniform float uTime,uFlat;
// iD.w: whole part how far she is flipped over, in 63rds; fraction, whether she carries a mite
// iA x,y,heading,size  iB gait,stride,type,fan  iC load rgb,amount  iD hue,layer,paint,mite+alarm
const vec3 HIP[3]=vec3[3](vec3(.15,.062,-.055),vec3(.085,.08,-.065),vec3(.02,.072,-.055));
const vec3 FOOT[3]=vec3[3](vec3(.315,.155,-.17),vec3(.10,.265,-.17),vec3(-.235,.235,-.17));
const float KN[3]=float[3](.075,.10,.12);
void legPose(int leg,out vec3 h,out vec3 k,out vec3 a,out vec3 f){
  int i=leg/2;float sd=(leg&1)==0?1.:-1.;vec3 s=vec3(1.,sd,1.);
  h=HIP[i]*s;f=FOOT[i]*s;
  float ph=fract(iB.x+(((i+(leg&1))&1)==0?0.:.5));float st=.21*iB.y;
  float lift=0.;float dx;
  if(ph<.58){dx=mix(.5,-.5,ph/.58);}else{float u=(ph-.58)/.42;dx=mix(-.5,.5,u*u*(3.-2.*u));lift=sin(u*3.1416);}
  f.x+=dx*st;f.z+=lift*.07*min(1.,iB.y*3.);
  if(iB.z==2.){f.xy*=1.12;}
  k=mix(h,f,.40)+vec3(0.,.028*sd,KN[i]);
  a=mix(k,f,.66);a.z=f.z+.028;if(i==2)a.x+=.012;
}
vec3 bez(vec3 a,vec3 b,vec3 c,vec3 d,float j){return j<1.?mix(a,b,j):j<2.?mix(b,c,j-1.):mix(c,d,j-2.);}
void tube(vec3 a,vec3 b,vec3 c,vec3 d,out vec3 p,out vec3 n){
  float j=min(aP.x,2.9999);vec3 ce=bez(a,b,c,d,aP.x);vec3 t=j<1.?b-a:j<2.?c-b:d-c;float fr=fract(j);
  t=normalize(t);vec3 s=normalize(cross(t,vec3(0,0,1)));vec3 u=cross(s,t);
  n=s*aP.y+u*aP.z;p=ce+n*aN.x;
}
vec3 bodyShape(vec3 p,float part){
  if(iB.z==4.){if(part==1.){p.x=-.035+(p.x+.035)*1.08;p.yz*=.98;}if(part==3.||part==4.){p.x=.26+(p.x-.26)*1.25;p.yz*=1.34;}}
  if(iB.z==5.){if(part==1.){p.x=(p.x+.24)*(.74+.5*iC.w);p.yz*=1.5+.9*iC.w;}else{p.x-=.16;p*=.72;}}
  if(part==1.&&iD.w>=1.){float a=floor(iD.w)/63.*1.2,x=p.x+.035,c=cos(a),s=sin(a);p.x=-.035+x*c+p.z*s;p.z=p.z*c-x*s;}
  if(iB.z==2.&&part==1.){p.x=-.035+(p.x+.035)*1.42;p.yz*=.94;} // the queen is all abdomen
  if(iB.z==1.){if(part==1.){p.x=-.035+(p.x+.035)*.92;p.yz*=1.24;p.y*=1.08;}if(part==2.){p-=vec3(.085,0,.018);p*=1.16;p+=vec3(.085,0,.018);}if(part==4.){p.y*=.72;p.z+=.028;p*=vec3(1.02,1.35,1.25);}}
  return p;
}
vec3 place(vec3 b){
  float c=cos(iA.z),s=sin(iA.z);
  return vec3(iA.x+(b.x*c-b.y*s)*iA.w,iA.y+(b.x*s+b.y*c)*iA.w,(b.z+.17)*iA.w+iD.y);
}
vec3 turn(vec3 b){float c=cos(iA.z),s=sin(iA.z);return vec3(b.x*c-b.y*s,b.x*s+b.y*c,b.z);}
vec4 project(vec3 w){float q=1.-w.z/uCam.w;vec2 n=(w.xy-uCam.xy)*uCam.z/(uRes*.5)*vec2(1.,-1.);return vec4(n,-w.z*.12*q,q);}
`;

export const BODY_VS = COMMON + `
out vec3 vN;out vec3 vB;out float vAlong;flat out float vPart;flat out vec4 vC;flat out vec4 vD;out vec3 vW;flat out float vType;
void main(){
  float part=aK.x;int bone=int(aK.w+.5);vec3 p,n;bool hide=false;
  if(bone>=1&&bone<=6){vec3 a,b,c,d;legPose(bone-1,a,b,c,d);tube(a,b,c,d,p,n);}
  else if(bone==7||bone==8){
    float sd=bone==7?1.:-1.;float w=sin(uTime*(2.3+iD.x)+iD.x*40.+sd*1.3),w2=sin(uTime*3.7+iD.x*70.+sd);
    vec3 a=vec3(.315,.022*sd,.012),b=a+vec3(.052+.008*w,(.052+.01*w2)*sd,.035);vec3 c=b+vec3(.085,(.022+.022*w)*sd,-.052+.018*w2);
    float len=iB.z==1.?1.25:1.;c=b+(c-b)*len;tube(a,b,c,c+vec3(.01,0,-.01),p,n);
  }
  else if(bone==11||bone==12){vec3 a,b,c,d;legPose(bone==11?4:5,a,b,c,d);p=mix(b,c,.55)+aP*(.45+.75*iC.w)+vec3(0.,bone==11?.016:-.016,.012);n=aN;hide=iC.w<.02;}
  else if(bone==13){p=aP;n=aN;hide=fract(iD.w)<.25||iB.z>3.;}
  else{p=bodyShape(aP,part);n=aN;if(part==1.)p.yz*=1.+.018*sin(uTime*(3.+3.*iB.w)+iD.x*50.);}
  if(iB.z==5.&&part==6.)hide=true;
  vB=p;vAlong=aK.y;vPart=part;vC=iC;vD=iD;vType=iB.z;
  vec3 w=place(p);vN=turn(n);vW=w;
  if(uFlat>.5)w.z*=.2;
  gl_Position=hide?vec4(2.,2.,2.,1.):project(w);
}`;

const LIGHT = `
uniform sampler2D uGlow;uniform vec3 uFront,uLight;
vec3 glowAt(vec3 w){vec2 s=(w.xy-uCam.xy)*uCam.z/uRes*vec2(1.,-1.)+.5;return texture(uGlow,s).rgb;}
const vec3 KEY=normalize(vec3(-.50,-.62,.62));
vec3 toLin(vec3 c){return c*c;}
`;

// a hair is a pixel wide: its colour is found at its ends
export const HAIR_VS = COMMON + LIGHT + `
out vec3 vC;uniform float uPx,uThick,uLand;
vec3 colour(vec3 n,vec3 w,float t){
  vec3 G=glowAt(w);float edge=1.-max(0.,n.z),r=aK.z;
  vec3 a=mix(vec3(.55,.30,.08),vec3(1.,.69,.27),r*.6+.4*t);a=mix(a,vec3(.50,.31,.13),(1.-iD.x)*.4);if(aK.w>1.5)a=mix(a,vec3(.92,.70,.38),.6);
  if(uLand==1.&&aK.w<1.5)a=mix(vec3(.80,.50,.16),vec3(1.,.82,.44),r);if(uLand==2.)a=vec3(.20,.17,.14)*(.6+.8*r);if(iB.z==4.)a*=.4;
  if(iB.z==2.)a*=.62;if(iB.z==3.)a*=.35;
  float d=.42+.75*max(0.,dot(n,KEY));
  return a*(uFront*d*(.55+.55*t)+G*(.30+1.9*edge*edge*(.4+.6*t)));
}
void main(){
  if(iB.z==5.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 b=bodyShape(aP,aK.w>1.5?1.:2.);vec3 d=aN*(iB.z==2.?.5:1.);
  d.xy+=.10*length(d)*vec2(sin(uTime*2.+aK.z*30.),cos(uTime*1.7+aK.z*20.));
  vec3 q=b+d*aK.x+vec3(0,0,-.012*aK.x);
  vec3 w=place(q),td=turn(d);vec3 side=normalize(cross(td,vec3(0,0,1)));
  float wd=max((aK.w>1.5?.0026:.0034)*iA.w,.36*uPx)*uThick;w+=side*aK.y*wd*(1.-aK.x);
  vC=colour(normalize(turn(aP-(aK.w>1.5?vec3(aP.x,0,0):vec3(.085,0,.018)))),w,aK.x);
  gl_Position=project(w);
}`;

export const BODY_FS = 'uniform vec2 uRes;uniform vec4 uCam;' + LIGHT + `
in vec3 vN;in vec3 vB;in float vAlong;flat in float vPart;flat in vec4 vC;flat in vec4 vD;in vec3 vW;flat in float vType;out vec4 o;uniform sampler2D uNoise;uniform float uFlat,uLand,uTime;
const float SEG[7]=float[7](0.,.17,.33,.49,.65,.81,1.);
const vec3 PAINT[6]=vec3[6](vec3(0),vec3(.95,.95,.92),vec3(.95,.72,.04),vec3(.80,.06,.05),vec3(.10,.55,.22),vec3(.08,.30,.80));
void main(){
  if(uFlat>.5){o=vec4(1);return;}
  vec3 n=normalize(vN);vec3 G=glowAt(vW);float part=vPart;
  float nz=max(0.,n.z);float dif=max(0.,dot(n,KEY));float edge=1.-nz;
  float under=smoothstep(.12,-.16,vB.z);
  vec3 H=normalize(KEY+vec3(0,0,1));float sp=max(0.,dot(n,H));
  vec3 alb,c;float gloss=0.,trans=0.;
  float gold=vD.x; // pale Italian to nearly black
  vec4 t=texture(uNoise,vB.xy*1.7+vD.x*7.);
  if(part==1.){
    float s=vAlong;int k=0;for(int i=1;i<6;i++)if(s>SEG[i])k=i;float u=(s-SEG[k])/(SEG[k+1]-SEG[k]);
    float dark=smoothstep(.50,.62,u+.10*(t.x-.5)+(float(k)-2.)*.11*(1.4-gold)+(.30-gold*.62));
    if(k==0)dark=mix(.85,dark,.3);if(k>=4)dark=1.;
    if(vType==2.)dark=mix(.10,.55,smoothstep(.6,.9,u))*(1.2-gold*.6);if(vType==1.)dark=mix(.72,1.,smoothstep(.2,.4,u));if(vType==3.)dark=max(dark,.86);
    vec3 am=mix(vec3(.50,.20,.045),vec3(.86,.44,.10),gold);if(vType==2.)am=mix(vec3(.42,.13,.04),vec3(.66,.28,.07),gold);
    if(uLand==1.&&vType<2.){dark=k==0?.35:1.;am=vec3(.80,.42,.10);}
    if(uLand==2.&&vType<4.)dark=vType==2.?.35:1.;
    if(vType==4.){dark=smoothstep(.40,.48,u)*(1.-smoothstep(.90,.96,u));am=vec3(.95,.40,.03);}
    alb=mix(am,uLand==2.?vec3(.050,.036,.028):vec3(.070,.032,.014),dark);
    float felt=smoothstep(.0,.06,u)*smoothstep(.30,.10,u)*(k>0&&k<5?1.:0.)*(vType==2.?.12:1.);
    if(uLand==1.&&vType<2.)felt=smoothstep(.10,.16,u)*smoothstep(.44,.34,u)*(k>0?1.4:0.);if(vType>3.)felt=0.;alb=mix(alb,uLand>0.?vec3(.86,.80,.68):vec3(.80,.56,.26),(uLand==2.?.10:.40)*felt*(.5+.7*t.w));
    alb*=1.-.55*smoothstep(.96,1.,u)-.35*smoothstep(.05,.0,u);
    gloss=vType==2.?.55:.40;trans=mix(1.9,.22,dark)*(1.-.4*felt);
  }else if(part==2.){alb=mix(vec3(.30,.17,.06),vec3(.56,.34,.12),smoothstep(.98,.5,n.z)*.7+.3*t.x);if(vType==3.)alb*=.6;gloss=.05;}
  else if(part==3.){alb=mix(vec3(.05,.035,.025),vec3(.30,.21,.11),.5*t.x+.25*smoothstep(.26,.30,vB.x));gloss=.12;}
  else if(part==4.){alb=vType==1.?vec3(.055,.035,.03):vec3(.022,.015,.014);gloss=.9;}
  else if(part==5.){float j=vAlong*3.;alb=mix(vec3(.085,.045,.022),vec3(.22,.11,.045),smoothstep(1.8,2.8,j)*.7+.25*gold);if(vType==2.)alb=mix(alb,vec3(.42,.19,.06),.65);gloss=.30;trans=.32*smoothstep(1.2,2.6,j);}
  else if(part==6.){alb=vec3(.05,.03,.02);gloss=.2;}
  else if(part==9.){alb=vC.rgb*vC.rgb*(.75+.5*t.w);trans=.10;}
  else{alb=vec3(.34,.09,.035);gloss=.8;}
  if(vType==4.){if(part==2.)alb=vec3(.10,.035,.012);if(part==3.)alb=vec3(.92,.36,.03);if(part==5.)alb=vec3(.42,.13,.02);gloss=max(gloss,.45);}
  if(vType==5.){alb=part==1.?mix(vec3(.050,.022,.012),vec3(.62,.20,.035),vC.w):vec3(.045,.02,.012);gloss=part==1.?.8+.8*vC.w:.4;trans=part==1.?1.4*vC.w:0.;}
  if(part==2.&&vD.z>.5){float r=length(vB.xy-vec2(.085,0.));float m=smoothstep(.062,.052,r+.008*(t.x-.5))*step(0.,vB.z);alb=mix(alb,PAINT[int(vD.z+.5)],m);gloss=mix(gloss,.6,m);}
  c=alb*(uFront*(.34*(.35+.65*nz)+1.05*dif)*(1.-.55*under)+G*(.20+.55*edge*edge));
  // amber plates let the comb light through where they are thin
  c+=trans*alb*G*(1.35*pow(edge,1.4)+.50);
  c+=gloss*uFront*(pow(sp,26.)*.62+pow(sp,140.)*1.6*gloss);
  c+=G*vec3(1.,.72,.36)*pow(edge,3.)*.55*(part==4.?.3:1.);
  if(vD.w>=1.)c+=floor(vD.w)/63.*(part==1.?1.:.25)*(uFront*vec3(.78,.62,.38)*(.35+.9*dif)+G*.35); // the pale underside, shown for a moment
  o=vec4(c,1.);
}`;

export const HAIR_FS = 'in vec3 vC;out vec4 o;void main(){o=vec4(vC,1.);}';

export const WING_VS = COMMON + `
out vec2 vU;out vec3 vW;out vec3 vN;out float vHind;out float vFan;out float vHue;out float vBlur;uniform float uPass;
void main(){
  if(iB.z==5.){gl_Position=vec4(2.,2.,2.,1.);return;}
  int w=int(aK.w+.5);float sd=(w&1)==0?1.:-1.;bool hd=w>=2;
  float a=aK.y,b=aK.z;
  vec2 sz=hd?vec2(.36,.13):vec2(.50,.165);if(iB.z==1.)sz*=1.16;
  float fan=iB.w;
  // folded: laid back along the abdomen; fanning: held out and beating
  float rest=hd?.20:.235;float beat=fract(sin(dot(vec2(uTime*60.+uPass*7.,iD.x*91.),vec2(12.99,78.2)))*43758.5);
  float ang=mix(rest+.03*sin(iD.x*77.),1.05+.55*(beat-.5)+(hd?-.32:0.),fan);
  vec2 d=vec2(-cos(ang),sin(ang)*sd),e=vec2(sin(ang),cos(ang)*sd);
  vec3 p=vec3(.105,.058*sd,.108-(hd?.008:0.));if(hd)p.x-=.05;
  float ch=(b-.30)*sz.y;
  p.xy+=d*a*sz.x-e*ch*-1.*-1.;
  p.z+=floor(iD.w)/63.*.34*a+.035*a-.060*a*a+.012*sin(a*9.)*(b-.3)-(hd?.006:0.)+fan*.10*a*(beat-.5)*2.+.012*sin(b*3.14)*(1.-fan);
  if(sd<0.)p.z+=.007;
  vU=vec2((hd?.5:0.)+a*.498,b);vec3 n=normalize(vec3(-.08*cos(a*9.+b*4.)-.10,(.22*(b-.4)+.05*sin(a*13.))*sd,1.));vN=turn(n);
  vHind=hd?1.:0.;vFan=fan;vHue=iD.x;vec3 wp=place(p);vW=wp;gl_Position=project(wp);
}`;

export const WING_FS = 'uniform vec2 uRes;uniform vec4 uCam;' + LIGHT + `
in vec2 vU;in vec3 vW;in vec3 vN;in float vHind;in float vFan;in float vHue;uniform sampler2D uWing;out vec4 o;
void main(){
  vec4 t=texture(uWing,vU);float m=smoothstep(.35,.65,t.g);if(m<.02)discard;
  float vein=smoothstep(.25,.7,t.r);vec3 n=normalize(vN);vec3 G=glowAt(vW);
  vec3 H=normalize(KEY+vec3(0,0,1));float s=max(0.,dot(n,H));float sheen=pow(s,60.);
  float ph=dot(vU,vec2(9.,5.))+n.x*8.+vHue*6.;vec3 iri=.5+.5*cos(ph+vec3(0.,2.1,4.2));
  float gr=pow(1.-max(0.,n.z),2.);
  vec3 c=uFront*vec3(1.,.86,.62)*(.06+.16*gr+1.2*sheen*mix(vec3(1.),iri,.45))+G*.08;
  float al=.09+.30*sheen+.14*gr;
  vec3 vc=vec3(.16,.085,.035)*(uFront*.5+G*.6);
  c=mix(c,vc,vein*.85);al=mix(al,.55,vein);
  float bl=mix(1.,.34,vFan);
  o=vec4(c*m*bl,al*m*bl);
}`;
