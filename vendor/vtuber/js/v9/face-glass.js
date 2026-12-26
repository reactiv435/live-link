// Face Cam pieces that need the graphics card: real tears, the forehead that
// opens, and eye colour. Everything is placed by measured face points.
// With the phone as the camera the picture is on this page, so tears bend the
// real skin behind them, the forehead doors carry the real forehead, and eye
// colour looks for the real iris in the frame that is on screen. Over an OBS
// webcam there are no pixels here: the same shapes are drawn on the see-through
// layer.
// Without WebGL the same tears are painted by hand here, the forehead call answers
// false so the drawn hatch takes over, and eye colour stays off: the desk says so.
// No camera access, network, storage or sound.
(function(root){
'use strict';
const {abs,min,max,sin,cos,exp,hypot,round,ceil,floor,PI}=Math,ok=Number.isFinite;
const sat=x=>x>0?x<1?x:1:0,ease=x=>(x=sat(x),x*x*(3-2*x)),mix=(a,b,k)=>a+(b-a)*k,clock=()=>root.performance?.now?.()??Date.now();
const HEAD='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
const NOISE='float h1(float n){return fract(sin(n*127.1)*43758.545);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}\n';
// ---------------------------------------------------------------- tears
// Thin strips laid along the measured cheek and one small square per drop. A
// track is mostly not seen: wet skin is a little darker and richer, and catches
// the light here and there. Only a drop stands up and bends what is behind it.
const TEARV=HEAD+`layout(location=0) in vec4 aP;layout(location=1) in vec4 aQ;layout(location=2) in vec4 aD;
uniform vec4 uBox;out vec2 vP;out vec4 vA,vD;out vec3 vB;
// aP: page x y, how far along, how far across. aQ: size in page px, wetness, seed, kind. aD: direction, stretch.
void main(){vP=aP.xy;vA=vec4(aP.zw,aQ.xy);vB=vec3(aQ.zw,aD.w);vD=aD;gl_Position=vec4((aP.x-uBox.x)/uBox.z*2.-1.,1.-(aP.y-uBox.y)/uBox.w*2.,0.,1.);}`;
const TEARF=HEAD+NOISE+`in vec2 vP;in vec4 vA,vD;in vec3 vB;out vec4 o;
uniform sampler2D uPic;uniform vec2 uPage;uniform vec4 uSee;uniform float uU;
// uSee: strength, has picture, where a track catches the light, drawn px in one page px.
const vec3 WET=vec3(.19,.066,.050),SHINE=vec3(.95,.985,1.),ICE=vec3(.40,.77,1.);
void main(){
 float size=vA.z,k=uSee.x,e=vB.x,px=1.1/max(size*uSee.w,.6);
 // His own skin under it, and how bright the room is. Water is only as light as that.
 bool live=uSee.y>.5;vec3 here=live?textureLod(uPic,clamp(vP/uPage,.001,.999),0.).rgb:vec3(.60,.44,.36);
 float room=clamp(dot(here,vec3(.30,.59,.11))*1.75+.34,.62,1.);vec3 sheen=SHINE*room;
 // Wet skin is the same skin, darker and richer.
 vec3 soak=live?mix(here*.60,here*here*vec3(1.10,.98,.94),.5):WET;
 if(vB.y<.5){ // the track a drop leaves on the cheek
  // The film wanders, swells and thins. It has no edge: it soaks out into dry skin.
  float s=vA.x,wet=vA.w,off=(n1(s*6.+e)-.5)*.46+(n1(s*19.+e*2.)-.5)*.20,wide=(.56+.50*n1(s*8.+e*3.))*mix(.45,1.,wet),d=(vA.y-off)/wide;
  float damp=smoothstep(.04,.60,wet)*(.62+.38*n1(s*13.+e*7.)),a=exp(-d*d*1.7)*(1.-smoothstep(1.4,2.,abs(vA.y)))*(live?.25:.14)*damp;
  // Where the film is thick it catches the light: one thin line on the side the
  // light comes from, that swells, thins out and is gone again, broken by pores.
  float n=n1(s*8.+e*5.)*.60+n1(s*21.+e*2.7)*.40,run=smoothstep(.14,.58,n)*mix(.7,1.,n1(s*70.+e*9.)),soft=.50/uSee.w+.22;
  float w=uU*(.0018+.0062*run)*mix(.5,1.,wet),far=abs(vA.y-off-wide*uSee.z*.9-(n1(s*15.+e*4.)-.5)*.30)*size;
  float lit=(1.-smoothstep(w-soft*.6,w+soft,far))*run*(.44+.46*run)*smoothstep(.08,.55,wet);
  // The far side of the film is a shade darker, so it has a little body.
  a+=exp(-pow((d+uSee.z*1.6)*2.2,2.))*(live?.10:.06)*damp;
  // What stays behind when it dries: a few very small beads.
  float cell=floor(s*12.),f=fract(s*12.),pick=step(.76,h1(cell+e*3.1)),r=uU*(.0036+.0044*h1(cell*1.9+e));
  vec2 b=vec2((f-.25-.5*h1(cell*2.3+e))*uU/12.,(vA.y-(h1(cell*3.7+e)-.5)*.6)*size)/r;float l=length(b),bead=pick*(1.-smoothstep(.62,1.25,l))*smoothstep(.10,.35,wet);
  float glow=bead*(1.-smoothstep(.10,.40,length(b+vec2(.34,.30)))),low=bead*smoothstep(-.1,.9,dot(b,vec2(.7,.7)))*.34;
  a=max(a,bead*(live?.30:.10));lit=max(lit,max(glow*.70,low));
  // Seen on a phone: a clear blue stream, bright along both sides.
  float flow=smoothstep(.05,.42,wet),deep=(1.-smoothstep(.72,1.06,abs(d)))*flow,side=exp(-pow((abs(d)-.80)*6.5,2.))*flow*(.66+.34*n1(s*17.+e*4.));
  float inner=exp(-pow((d+.28)*6.,2.))*flow*smoothstep(.36,.66,n);
  vec3 blue=(live?mix(here,ICE,.84):ICE*.92)*mix(.80,1.06,n1(s*11.+e));
  o=vec4(soak*a,a);o=o*(1.-deep*.66)+vec4(blue*mix(room,1.,.5),1.)*deep*.66;lit=max(lit*.6,max(side*.86,inner*.80));
  o=(o*(1.-lit)+vec4(sheen,1.)*lit)*k;return;}
 if(vB.y<1.5){ // water standing along the lower lid
  float s=vA.x,wet=vA.w,wide=.72+.30*n1(s*26.+e),d=vA.y/wide,edge=px/wide;
  float body=(1.-smoothstep(.45,1.05+edge,abs(d)))*wet,a=body*(live?.20:.10);
  float lit=(1.-smoothstep(.10,.30+edge,abs(d+.16)))*wet*(.62+.38*smoothstep(.30,.62,n1(s*33.+e*2.)));
  a=max(a,body*.46);o=vec4(mix(soak,ICE*room,.72)*a,a);o=(o*(1.-lit*.95)+vec4(sheen,1.)*lit*.95)*k;return;}
 // A drop. x runs the way it hangs, y across, in its own radius.
 vec2 l=vec2(vA.x/(vA.x>0.?1.:vD.z),vA.y);l.y*=1.+.26*max(-l.x,0.)*max(-l.x,0.);
 float th=atan(l.y,l.x),rim=1.+.045*sin(3.*th+e)+.03*sin(5.*th+e*2.3),len=length(l)/rim;
 float body=1.-smoothstep(1.-1.6*px,1.+.6*px,len);
 vec2 at=vD.xy*l.x+vec2(-vD.y,vD.x)*l.y,sun=vec2(-.503,-.864);
 float top=max(0.,dot(at,sun)),low=max(0.,-dot(at,sun)),bend=len*len;
 float spot=1.-smoothstep(.10,.21+px,length(at-sun*.50)),kick=(1.-smoothstep(.05,.15+px,length(at+sun*.60)))*.42,k2=k*vA.w;
 // The lit edge: a bright crescent along the side away from the light, thin on the near side.
 float brim=smoothstep(.60,.86,len)*(1.-smoothstep(.93,1.03,len))*(.42+.58*smoothstep(-.35,.75,-dot(at,sun)));
 float shade=(1.-smoothstep(.62,1.42,length(at+sun*.26)))*.26*(1.-body);
 if(uSee.y>.5){
  vec3 c=textureLod(uPic,clamp((vP-at*size*(.55+.85*bend))/uPage,.001,.999),0.).rgb;
  c=mix(c,ICE*mix(room,1.,.5)*(.76+.42*low),.58+.16*bend);c=c*(1.05-.34*top*top-.18*bend*bend*bend)+ICE*room*low*low*.30;
  c+=sheen*(spot*1.1+kick*.9+low*low*bend*.20+brim*.80);
  o=vec4(min(c,1.)*body,body);
 }else{
  float a=(.52+.20*bend)*body,lit=clamp(spot*.95+kick+low*low*.40+brim*.62,0.,1.)*body;
  o=vec4(ICE*(.70+.35*low-.25*top)*a,a)*(1.-lit)+vec4(SHINE,1.)*lit;
 }
 o=(o+vec4(0.,0.,0.,shade))*k2;
}`;
// ---------------------------------------------------------------- eyes
// His own iris is the thing to look for. Every shown frame leaves two small crops
// of his eyes on the card. When the numbers for that very frame arrive, a moment
// later, the place of the iris in the crop is known, and the frames after it are
// searched for the same iris. Each point votes for itself, so a lid or a corner
// that covers a part takes only that part's votes. Two crops are remembered for
// each eye: the best one (0, 1) and a fresh one that turns with the head (2, 3).
const CW=54,CH=36,ROWS=14,KX=3.6,KY=2.4,TAP=(()=>{const o=[[0,0,1]];for(const [r,n,a,w] of [[.40,8,0,1],[.75,12,.2,1.2]])for(let i=0;i<n;i++)o.push([r*cos(a+2*PI*i/n),r*sin(a+2*PI*i/n),w]);const all=o.reduce((s,q)=>s+q[2],0);return new Float32Array(o.flatMap(([x,y,w])=>[x,y,w/all]));})();
const EYE=`uniform sampler2D uPic;uniform vec2 uPage;uniform vec4 uEye[2];uniform vec4 uAxis[2];
vec3 pic(vec2 p){return textureLod(uPic,p/uPage,0.).rgb;}
`;
const LOOK=EYE+`uniform sampler2D uBest;uniform sampler2D uMem;uniform sampler2D uFix;uniform vec4 uRef[4];uniform vec4 uTurn[4];uniform vec3 uTap[21];
// An answer: where, and how well it fits.
vec3 found(vec4 c){c=floor(c*255.+.5);return vec3((vec2(c.x*16.+floor(c.z/16.),c.y*16.+mod(c.z,16.))/4095.-.5)*12.,c.w/255.);}
// uRef: where his iris is in its crop, which crop, and 1 if the numbers say so or
// 2 if the search itself found it there.
vec3 fix(int m){return uRef[m].w>1.5?found(texelFetch(uFix,ivec2(m&1,int(uRef[m].z+.5)),0)):vec3(0.,0.,uRef[m].w);}
vec3 mem(int m,vec2 t){
 vec2 q=clamp(uRef[m].xy+uTurn[m].xy*t.x+uTurn[m].zw*t.y,vec2(-3.52,-2.32),vec2(3.52,2.32))/vec2(7.2,4.8)+.5;
 return textureLod(uMem,vec2((float(m&1)+q.x)*.5,(uRef[m].z+q.y)/14.),0.).rgb;
}
float like(int j,vec2 g){
 vec2 X=uAxis[j].xy,Y=uAxis[j].zw,c=uEye[j].xy+X*g.x+Y*g.y,s=vec2(0.);vec3 a=fix(j),b=fix(j+2);
 for(int i=0;i<21;i++){vec3 t=uTap[i],p=pic(c+X*t.x+Y*t.y),d=p-mem(j,t.xy+a.xy),e=p-mem(j+2,t.xy+b.xy);s+=t.z*exp(-vec2(dot(d,d),dot(e,e))*35.);}
 s*=vec2(step(.5,a.z),smoothstep(.36,.44,b.z));return max(s.x,s.y);
}
`;
const KEEPV=HEAD+EYE+`uniform float uRow;out vec2 vP;flat out vec4 vD;
void main(){
 int j=gl_InstanceID;vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1),e=(q*2.-1.)*vec2(3.6,2.4);
 vP=uEye[j].xy+uAxis[j].xy*e.x+uAxis[j].zw*e.y;vD=uAxis[j]*.034;
 gl_Position=uEye[j].z>.5?vec4((float(j)+q.x)-1.,(uRow+q.y)/7.-1.,0.,1.):vec4(2.,2.,0.,1.);
}`;
const KEEPF=HEAD+`in vec2 vP;flat in vec4 vD;out vec4 o;uniform sampler2D uPic;uniform vec2 uPage;
void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=textureLod(uPic,(vP+vD.xy*k.x+vD.zw*k.y)/uPage,0.).rgb;}o=vec4(c*.25,1.);}`;
// Every place it could be is one tiny triangle on the same pixel. The depth test
// keeps the best, so the answer never has to leave the graphics card. A place far
// from where the numbers have it must fit clearly better, but it can win: that is
// a glance the numbers do not know of yet.
const FINDV=HEAD+LOOK+`uniform vec4 uGrid;uniform int uOnly;uniform float uPull;flat out vec3 vG;
void main(){
 float i=float(gl_InstanceID);vec2 g=(vec2(mod(i,uGrid.x),floor(i/uGrid.x))-(uGrid.xy-1.)*.5)*uGrid.z;
 float far=dot(g,g);if(uGrid.w>.5)g+=found(texelFetch(uBest,ivec2(0,0),0)).xy;
 bool one=uOnly!=1&&uEye[0].w>.5,two=uOnly!=0&&uEye[1].w>.5;
 float a=one?like(0,g):0.,b=two?like(1,g):0.;
 float s=one&&two?min(a,b)*.65+(a+b)*.175:a+b;vG=vec3(g,s);s-=min(far*uPull,.12);
 gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,1.-2.*clamp(s*.5+.5,.001,.999),1.);
}`;
const FINDF=HEAD+`flat in vec3 vG;out vec4 o;void main(){vec2 q=floor(clamp(vG.xy/12.+.5,0.,1.)*4095.+.5),h=floor(q/16.),l=q-h*16.;o=vec4(h,l.x*16.+l.y,floor(clamp(vG.z,0.,1.)*255.+.5))/255.;}`;
const TINTV=HEAD+LOOK+`uniform vec4 uBox;uniform vec2 uK;uniform float uLive,uRush;
out vec2 q;out vec2 vP;flat out vec3 vI,vS,vW;flat out vec4 vD;flat out vec3 vY;flat out int vE;
float lum(vec3 c){return dot(c,vec3(.30,.56,.14));}
// The body of his iris: five points low in it, without the brightest (a light)
// and the darkest (a lash).
vec3 body(int m,vec2 f){
 vec3 sum=vec3(0.),hi=vec3(0.),lo=vec3(1.);
 for(int i=0;i<5;i++){float a=float(i)*.785;vec3 c=mem(m,f+vec2(cos(a),.10+sin(a)*.90)*.62);sum+=c;hi=lum(c)>lum(hi)?c:hi;lo=lum(c)<lum(lo)?c:lo;}
 return (sum-hi-lo)/3.;
}
void main(){
 int j=gl_InstanceID;vec4 e=uEye[j],a=uAxis[j];vec2 X=a.xy,Y=a.zw;vec3 g=vec3(0.);vE=j;
 if(uLive>.5)g=found(texelFetch(uBest,ivec2(j,0),0));
 vec2 c=e.xy+X*g.x+Y*g.y;q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.3;vP=c+X*q.x+Y*q.y;
 float k=e.z>.5?uK[j]:0.;vI=vec3(.2);vS=vec3(.6);vW=vec3(.8);
 if(uLive>.5&&k>0.){
  // It has to fit. A place far from the numbers has to fit better, in a fast turn
  // better still, and one of the two eyes well, or this frame goes without colour.
  float away=smoothstep(.6,1.2,length(g.xy)),pair=max(g.z,found(texelFetch(uBest,ivec2(1-j,0),0)).z);
  k*=e.w*smoothstep(0.,.07,g.z-.34-(.08+.09*uRush)*away)*mix(1.,smoothstep(.49,.55,pair),away);int m=uRef[j].w>.5?j:j+2;vec2 f=fix(m).xy;
  // Fits well: the lids are where they were (vY.z). If not, one may be coming down.
  // The colour of his iris, the white beside it and the skin below, from the
  // frame where their place is certain.
  // Both eyes share one iris colour, or one of them would take the ink better.
  vI=body(m,f);int m2=uRef[1-j].w>.5?1-j:3-j;if(uRef[m2].w>.5){vec3 b=body(m2,fix(m2).xy);vI=mix(vI,b,.5*(1.-smoothstep(.10,.20,distance(vI,b))));}
  vec3 l=(mem(m,f+vec2(-1.34,.10))+mem(m,f+vec2(-1.24,-.24)))*.5,r=(mem(m,f+vec2(1.34,.10))+mem(m,f+vec2(1.24,-.24)))*.5;
  vW=lum(l)>lum(r)?l:r;vS=(mem(m,f+vec2(-.5,2.))+mem(m,f+vec2(.5,2.)))*.5;
  // The same colour has to be there now, in at least two of seven places, and skin
  // below it: a dark wall beside the face is no eye.
  float n=0.;for(int i=0;i<7;i++){float a=float(i)*.62-.29;n+=1.-smoothstep(.10,.17,distance(vI,pic(c+(X*cos(a)+Y*sin(a))*.62)));}
  k*=smoothstep(.5,1.5,n)*(1.-smoothstep(.17,.30,min(distance(vS,pic(c-X*.6+Y*2.)),distance(vS,pic(c+X*.6+Y*2.)))));
  k*=smoothstep(.055,.12,distance(vI,vS))*smoothstep(.05,.11,distance(vI,vW));
 }
 vY=vec3(Y,1.-smoothstep(.58,.74,g.z));vD=vec4(k,max(lum(vW),.18),lum(vI),uBox.z);
 gl_Position=vec4((vP.x-uBox.x)/uBox.z*2.-1.,1.-(vP.y-uBox.y)/uBox.w*2.,0.,1.);
}`;
const TINTF=HEAD+NOISE+`in vec2 q;in vec2 vP;flat in vec3 vI,vS,vW;flat in vec4 vD;flat in vec3 vY;flat in int vE;out vec4 o;
uniform sampler2D uPic;uniform vec2 uPage;uniform float uLive,uSwirl;uniform vec3 uInk,uUp[2],uLow[2];uniform vec2 uEdge;
float lum(vec3 c){return dot(c,vec3(.30,.56,.14));}
void main(){
 float r=length(q),px=uEdge[vE],rim=uLive>.5?1.05:1.,k=vD.x*(1.-smoothstep(rim-1.1*px-.05,rim+.9*px,r));
 vec3 x=vec3(1.,q.x,q.x*q.x);float loose=uLive>.5?.10:0.;
 // The lids: the picture has the last word, this only keeps the colour off lashes and rims.
 k*=smoothstep(-.08-loose,.24-loose,q.y-dot(uUp[vE],x))*smoothstep(-.10,.14,dot(uLow[vE],x)-q.y);
 if(k<.004){o=vec4(0.);return;}
 float a=atan(q.y,q.x);
 // Fibres, the lighter ring near the pupil and the dark ring at the edge.
 float fib=.5+.5*mix(n1(a*9.+sin(r*7.)*1.4+40.),n1(a*21.+r*5.+90.),.45),inner=smoothstep(.62,.34,r),edge=smoothstep(.72,1.,r);
 vec3 ink=uInk*mix(.78,1.22,fib);ink=mix(ink,ink*1.22+vec3(.10,.07,.02),inner*.55);if(uSwirl>.5){float w=clamp(px*5.5/max(r,.25),.14,.9);ink=mix(vec3(.50,.02,.05),vec3(1.12,.94,.66),smoothstep(-w,w,sin(a*2.+log(max(r,.12))*5.5+uSwirl-1.)));}ink*=1.-.58*edge;
 if(uLive>.5){
  vec3 c=textureLod(uPic,vP/uPage,0.).rgb;float y=lum(c),white=vD.y,mid=vD.z;
  // What share of this pixel is skin or white, or a light on the eye: that share
  // stays. Only the iris in it changes, with its own shading, focus and grain.
  vec3 s=vS-vI,w=vW-vI;float skin=dot(c-vI,s)/max(dot(s,s),.002),pale=dot(c-vI,w)/max(dot(w,w),.002),keep=clamp((max(skin,pale)-.14)/.62,0.,1.);
  // The first thing under the skin of a lid on its way down is lashes, dark as they are.
  if(vY.z>.01&&q.y<.35){vec3 b=textureLod(uPic,(vP-vY.xy*.15)/uPage,0.).rgb,d=textureLod(uPic,(vP-vY.xy*.27)/uPage,0.).rgb;float m=max(dot(b-vI,s)*step(distance(b,vS),distance(b,vW)),dot(d-vI,s)*.9*step(distance(d,vS),distance(d,vW)))/max(dot(s,s),.002);k*=1.-vY.z*smoothstep(.34,.62,m)*smoothstep(.35,.10,q.y);}
  // Darker than his iris: a shadow or a corner. They stay what they are.
  k*=mix(1.,1.-smoothstep(.34,.66,(mid-y)/max(mid,.14)),smoothstep(.30,.50,r));
  float pupil=(1.-smoothstep(.30,.44,r))*(1.-smoothstep(.55*mid,1.05*mid,y)*.55);
  float form=clamp(mix((y+.04)/(mid+.04),1.,keep),0.,1.6),level=mix(white*.46,mid,.30);
  vec3 t=c+(1.-keep)*(1.-clamp(pupil,0.,1.))*form*(ink*level*1.95-vI);
  o=vec4(clamp(t,0.,1.)*k,k);
 }else{
  float pupil=1.-smoothstep(.34,.50,r),shine=smoothstep(.20,.10,length(q-vec2(-.24,-.30)));
  // The lid comes down before the numbers say so. It covers the lower part last.
  k*=(1.-pupil)*(1.-shine)*.38*smoothstep(-1.,-.10,q.y);
  o=vec4(ink*.96*k,k);
 }
}`;
// ---------------------------------------------------------------- forehead
const MESHV=HEAD+`layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aT;
uniform mat3 uR;uniform vec3 uAt;uniform float uS,uFlip;uniform vec4 uBox;uniform vec4 uHinge;
out vec3 vH,vN,vT;out vec2 vRest;out float vClose;
vec2 page(vec3 v){vec3 c=uAt+uS*(uR*v);return vec2(c.x*uFlip,-c.y);}
void main(){
 vec3 p=aP,n=aN;vRest=page(aP);vClose=(uR*aN).z;
 if(uHinge.w>.5){float a=uHinge.z,c=cos(a),s=sin(a);p.xz-=uHinge.xy;p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);p.xz+=uHinge.xy;n.xz=vec2(c*n.x+s*n.z,-s*n.x+c*n.z);}
 vH=p;vT=aT;vN=uR*n;vN.x*=uFlip;vec2 g=page(p);float z=(uR*p).z;
 gl_Position=vec4((g.x-uBox.x)/uBox.z*2.-1.,1.-(g.y-uBox.y)/uBox.w*2.,-z*.25,1.);
}`;
const STUDIO=`
vec3 env(vec3 d){
 vec3 c=mix(vec3(.030,.014,.016),vec3(.20,.17,.18),smoothstep(-.5,1.,d.y));
 c+=vec3(2.7,2.45,2.15)*smoothstep(.80,.92,dot(d,normalize(vec3(-.52,.62,.58))));
 c+=vec3(1.15,.95,.8)*smoothstep(.05,.0,abs(d.y-.12-.2*d.x)-.05)*smoothstep(-.6,.2,d.z);
 c+=vec3(1.3,.36,.22)*smoothstep(.72,.94,dot(d,normalize(vec3(.86,-.10,.42))));
 return c;}
vec3 metal(vec3 n,vec3 tint){n=normalize(n);vec3 r=2.*n.z*n-vec3(0.,0.,1.);float f=pow(1.-max(n.z,0.),4.);return env(r)*mix(tint,vec3(1.,.93,.8),f)+tint*.10*max(0.,n.y*.6+.5);}
vec3 film(vec3 c){c*=1.05;return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);}
const vec3 GOLD=vec3(1.,.60,.20);
`;
const MESHF=HEAD+NOISE+STUDIO+`in vec3 vH,vN,vT;in vec2 vRest;in float vClose;out vec4 o;
uniform int uKind;uniform mat3 uR;uniform vec4 uBox;uniform vec4 uCrop;uniform sampler2D uPic;uniform vec4 uShow;uniform float uFlip,uTime;uniform vec2 uHalf;uniform float uMid;
// uShow: seam light, open, has picture, whole thing.
vec3 tuft(vec2 g,out float gold){
 vec2 a=vec2(g.x+g.y,g.x-g.y),f=abs(fract(a)-.5);float crease=min(f.x,f.y);gold=smoothstep(.115,.085,length(fract(a+.5)-.5));
 float puff=pow(max(0.,sin(3.1416*fract(a.x))*sin(3.1416*fract(a.y))),.55);
 vec2 s=vec2(cos(3.1416*fract(a.x)),cos(3.1416*fract(a.y)));return vec3(s.x+s.y,s.x-s.y,puff);}
void main(){
 float rho=pow(pow(abs(vT.x),2.6)+pow(abs(vT.y),2.6),1./2.6);
 vec3 n=normalize(vN);
 if(uKind==0){
  // The skin around the opening: a soft contact shadow and the warm light that spills out.
  float d=max(rho-1.,0.);float sh=exp(-d*7.)*step(1.,rho)*.42*uShow.y*(.62-.38*vT.y);
  float sp=exp(-d*4.2)*step(1.,rho)*(.20*uShow.y+.22*uShow.x)*(.75+.35*max(0.,-vT.y));
  o=vec4(vec3(1.,.42,.13)*sp,sh)*uShow.w;return;}
 if(uKind==1){
  // Inside the head: the wall the eye really lands on, from any angle.
  vec3 v=transpose(uR)*vec3(0.,0.,-1.),C=vec3(0.,uMid+.03,-.23),A=vec3(uHalf.x*1.22,uHalf.y*1.42,.50),p=(vH-C)/A,k=v/A;
  float b=dot(p,k),c=dot(p,p)-1.,a=dot(k,k),D=max(b*b-a*c,0.),t=(-b+sqrt(D))/a;vec3 h=vH+v*t,m=normalize(-(h-C)/(A*A));
  vec3 e=normalize((h-C)/A);float el=asin(clamp(e.y,-1.,1.)),az=atan(e.x,-e.z);float knob;
  vec3 q=tuft(vec2(az*1.75,el*2.3),knob);vec3 X=normalize(vec3(-e.z,0.,-e.x)+1e-4),Y=normalize(cross(m,X));
  vec3 w=normalize(m-(X*q.x*.30+Y*q.y*.30)*(1.-knob));
  vec3 lamp=vec3(0.,uMid+uHalf.y*1.05,.02),l=lamp-h;float r=length(l);l/=r;
  float key=max(dot(w,l),0.)/(1.+14.*r*r)*2.1;
  vec3 sun=transpose(uR)*normalize(vec3(-.35*uFlip,.35,1.));float day=max(dot(w,sun),0.)*smoothstep(.62,.05,t)*.42;
  vec3 hv=normalize(l-v);float gl=pow(max(dot(w,hv),0.),22.);
  float back=exp(-dot(h.xy-vec2(0.,uMid+.02),h.xy-vec2(0.,uMid+.02))*13.)*smoothstep(-.35,-.62,h.z);
  float ray=.6+.4*sin(atan(h.y-uMid,h.x)*14.+uTime*.7);
  vec3 col=vec3(.62,.018,.045)*(key+day+.035)*(.30+.85*q.z)*mix(.35,1.,smoothstep(-.75,.55,e.y))+vec3(1.,.36,.22)*gl*key*.55;
  col=mix(col,GOLD*(.25+2.4*key)+vec3(1.,.8,.5)*gl,knob);
  col+=vec3(1.,.30,.06)*back*back*(.55+.30*ray);
  col*=mix(.42,1.,smoothstep(1.,.80,rho));
  o=vec4(film(col*1.30),1.)*uShow.w;return;}
 if(uKind==2){
  float bead=sin(vT.z*2.);vec3 m=normalize(n+vec3(0.,bead*.16,0.));vec3 c=metal(m,GOLD);
  c+=vec3(1.,.36,.10)*max(0.,-n.y)*.0+vec3(1.,.4,.12)*uShow.y*.22*max(0.,1.-abs(n.z));
  o=vec4(film(c),1.)*uShow.w;return;}
 if(uKind==5){o=vec4(film(metal(n,GOLD)*1.1),1.)*uShow.w;return;}
 float seam=exp(-abs(vT.x)*uHalf.x*70.)+exp(-abs(rho-1.)*uHalf.y*62.);
 float beat=.8+.2*sin(uTime*9.);
 if(uKind==3){
  if(!gl_FrontFacing)discard;
  float face=n.z,lit=clamp(1.+(face-vClose)*.55+.30*(n.y-.2)*uShow.y*0.-.32*(1.-face)*uShow.y,.22,1.25);
  vec3 c;float a=1.;
  if(uShow.z>.5){c=texture(uPic,clamp((vRest-uCrop.xy)/uCrop.zw,.002,.998)).rgb*lit;c+=vec3(1.,.36,.10)*uShow.y*.20*smoothstep(.5,0.,abs(vT.x))*(1.-face);}
  else{ // Enamel doors with a gold edge, grown out of the seam light.
   float trim=smoothstep(.80,.84,rho)+smoothstep(.10,.075,abs(vT.x));// The atom of the show, engraved across both doors.
   vec2 g=vec2(vT.x*1.45,vT.y);float ring=0.;for(int i=0;i<3;i++){float a=float(i)*1.0472+.5236;vec2 b=vec2(cos(a)*g.x+sin(a)*g.y,-sin(a)*g.x+cos(a)*g.y)/vec2(.66,.235);ring=max(ring,smoothstep(.105,.045,abs(length(b)-1.)*mix(.42,1.,abs(b.y)/(length(b)+.01))));}
   float dot_=smoothstep(.135,.10,length(g));
   vec3 m=normalize(n+vec3(vT.x*.22,vT.y*.30,0.));vec3 r=2.*m.z*m-vec3(0.,0.,1.);
   c=vec3(.36,.006,.020)*(.35+.9*max(0.,dot(m,normalize(vec3(-.4,.6,.7)))))+env(r)*.13;c=mix(c,metal(n,GOLD),clamp(trim+ring+dot_,0.,1.));c=film(c*1.15);
   a=smoothstep(.0,.6,uShow.x*1.6-abs(vT.x)*.6+uShow.y*2.);}
  vec3 hot=mix(vec3(1.,.38,.08),vec3(1.,.90,.66),smoothstep(.4,1.,seam))*seam*uShow.x*beat*1.25;
  hot*=smoothstep(uShow.x*1.35,uShow.x*1.35-.35,abs(vT.y)*.8+abs(vT.x)*.25);
  float glow=clamp(max(hot.r,hot.g),0.,1.);
  o=(vec4(c*a,a)*(1.-glow*.85)+vec4(hot,glow*.6))*uShow.w;o=clamp(o,0.,1.);return;}
 if(uKind==4){
  if(!gl_FrontFacing)discard;
  float knob;vec3 q=tuft(vec2(vT.x*2.05,vT.y*1.55),knob);float trim=smoothstep(.86,.90,rho)+smoothstep(.09,.06,abs(vT.x));
  vec3 m=normalize(n-vec3(q.x*.26,q.y*.26,0.)*(1.-knob));float d=max(0.,dot(m,normalize(vec3(-.45,.62,.64))));
  float inner=max(0.,dot(m,normalize(vec3(vT.x>0.?-1.:1.,.05,.35))));
  vec3 c=vec3(.52,.014,.036)*(.10+.95*d+.42*inner)*(.45+.75*q.z)+vec3(1.,.42,.3)*pow(d,18.)*.35;
  c=mix(c,metal(n,GOLD),clamp(trim+knob,0.,1.));
  o=vec4(film(c*1.35),1.)*uShow.w;return;}
 o=vec4(0.);
}`;
// Mochi stands inside: darker low down where the head shades him, warm light on
// the edge that faces the lamp, and cut off by the front lip.
const DOLLV=HEAD+'uniform vec4 uBox,uQuad;uniform vec2 uAxis;uniform float uZ;out vec2 q,g;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);q=c;vec2 d=(c-vec2(.5,1.))*uQuad.zw;g=uQuad.xy+uAxis*d.x+vec2(-uAxis.y,uAxis.x)*d.y;gl_Position=vec4((g.x-uBox.x)/uBox.z*2.-1.,1.-(g.y-uBox.y)/uBox.w*2.,0.,1.);}';
const DOLLF=HEAD+`in vec2 q,g;out vec4 o;uniform sampler2D uDoll;uniform mat2 uPlane;uniform vec2 uO,uHalf;uniform vec3 uShow;
void main(){vec2 m=uPlane*(g-uO)/uHalf;float rho=pow(pow(abs(m.x),2.6)+pow(abs(m.y),2.6),1./2.6);
 if(rho>1.02&&m.y<.10+.0*uShow.x)discard;if(rho>1.&&abs(m.x)>1.02)discard;
 vec4 c=texture(uDoll,q);if(c.a<.004)discard;
 float up=texture(uDoll,q+vec2(0.,-.030)).a,l=texture(uDoll,q+vec2(-.022,-.010)).a,r=texture(uDoll,q+vec2(.022,-.010)).a;
 float low=smoothstep(-1.05,.55,m.y),lip=smoothstep(1.,.70,rho);
 vec3 t=c.rgb*mix(vec3(.50,.27,.26),vec3(1.),max(low,.0))*mix(1.,.86,(1.-lip)*step(rho,1.)*(1.-low));
 float rim=clamp(3.*c.a-up-l-r,0.,1.)*c.a;t+=vec3(1.,.55,.22)*rim*.42*(1.-.5*low);
 o=vec4(min(t,vec3(c.a)),c.a)*uShow.z;}`;

// --- the forehead, in head units (see face-pose.js)
const HALF=[.43,.285],MIDY=.595,DEEP=(x,y)=>.215-.92*x*x-1.6*max(0,y-.45)**2+.012;
const TILT=(x,y)=>{const a=1.84*x,b=3.2*max(0,y-.45),l=hypot(a,b,1);return [a/l,b/l,1/l];};
const ring=a=>{const c=cos(a),s=sin(a),r=(abs(c)**2.6+abs(s)**2.6)**(-1/2.6);return [c*r,s*r];};
function meshes(){
 const parts={},data=[];let n=0;
 const add=(name,rows,cols,f,flip)=>{const first=n;const P=[];for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++)P.push(f(i/rows,j/cols));
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+1,c=a+cols+1,d=c+1;for(const k of flip?[a,b,c,b,d,c]:[a,c,b,b,c,d]){data.push(...P[k]);n++;}}
  parts[name]=[first,n-first];};
 const skin=(x,y,dz=0)=>{const X=x*HALF[0],Y=MIDY+y*HALF[1],N=TILT(X,Y);return [X+N[0]*dz,Y+N[1]*dz,DEEP(X,Y)+N[2]*dz,...N,x,y,0];};
 add('decal',10,56,(i,j)=>{const [c,s]=ring(j*2*PI),r=.97+.62*i;return skin(c*r,s*r,.004);});
 add('hole',14,56,(i,j)=>{const [c,s]=ring(j*2*PI);return skin(c*i,s*i,0);});
 const tube=(from,to)=>(i,j)=>{const a=mix(from,to,i),[c,s]=ring(a),[c2,s2]=ring(a+.01),o=skin(c,s,.004),e=skin(c2,s2,.004),N=[o[3],o[4],o[5]],T=[e[0]-o[0],e[1]-o[1],e[2]-o[2]],l=hypot(...T),X=T.map(v=>v/l),B=[X[1]*N[2]-X[2]*N[1],X[2]*N[0]-X[0]*N[2],X[0]*N[1]-X[1]*N[0]],b=j*2*PI,m=N.map((v,k)=>v*sin(b)+B[k]*cos(b)),w=.027;return [o[0]+m[0]*w,o[1]+m[1]*w,o[2]+m[2]*w*.9,...m,c,s,a*46];};
 add('rimTop',40,10,tube(-.10,PI+.10));add('rimLow',40,10,tube(PI-.02,2*PI+.02));
 for(const s of [1,-1]){
  const cell=(i,j)=>{const y=mix(-1,1,i),x=(1-abs(y)**2.6)**(1/2.6);return [s*x*j,y];},T=.034;
  add('front'+s,18,12,(i,j)=>skin(...cell(i,j),0),s>0);
  add('back'+s,18,12,(i,j)=>{const p=skin(...cell(i,j),-T);p[3]*=-1;p[4]*=-1;p[5]*=-1;return p;},s<0);
  add('edge'+s,60,2,(i,j)=>{const a=i*2;let x,y,N;if(a<1){y=mix(-1,1,a);x=(1-abs(y)**2.6)**(1/2.6);const l=hypot(x**1.6,abs(y)**1.6)||1;N=[s*x**1.6/l,Math.sign(y)*abs(y)**1.6/l,0];}else{y=mix(1,-1,a-1);x=0;N=[-s,0,0];}const p=skin(s*x,y,-T*j);p[3]=N[0];p[4]=N[1];p[5]=N[2]+(j<.5?.45:-.45);return p;});
 }
 return {parts,data:new Float32Array(data)};
}
// ---------------------------------------------------------------- the graphics card
// One drawing surface that never changes size, one copy of the live picture that
// every piece shares, and five small programs. They are built when Face Cam goes
// on, one short step at a time, and each is drawn once where nobody sees it. No
// piece ever builds anything in the middle of a show frame.
const SIDE=1024,ROOM=768,DOLL=384,PACE=60;
const CODE={tear:[TEARV,TEARF],keep:[KEEPV,KEEPF],find:[FINDV,FINDF],tint:[TINTV,TINTF],mesh:[MESHV,MESHF],doll:[DOLLV,DOLLF]};
const GROUP={tear:['tear'],eye:['keep','find','tint'],mesh:['mesh','doll']};
let G=null,dead=false,again=0,falls=0,timer=0;
function start(){
 if(G||dead||clock()<again)return G;
 try{
  if(typeof OffscreenCanvas!=='function'||typeof document==='undefined')throw Error('none');
  const surface=new OffscreenCanvas(SIDE,SIDE),gl=surface.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:!root.RV_SOFT_GL});
  if(!gl)throw Error('none');
  const g={surface,gl,lost:false,prog:{},wait:{},seen:{},par:gl.getExtension?.('KHR_parallel_shader_compile'),todo:Object.keys(JOBS),began:clock(),readyAt:0,pw:0,ph:0,shot:NaN};
  surface.addEventListener?.('webglcontextlost',e=>{e.preventDefault?.();g.lost=true;if(G===g)G=null;if(++falls>3)dead=true;again=clock()+4000;});
  gl.disable(gl.DITHER);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  g.texture=(w,h,how=gl.LINEAR)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const [a,b] of [[gl.TEXTURE_MIN_FILTER,how],[gl.TEXTURE_MAG_FILTER,how],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);return t;};
  G=g;
 }catch(_){dead=true;}
 return G;
}
// Ask the card for a program. It works on it beside the show; asking whether it
// is done costs nothing, asking for the result before that would stop everything.
function ask(g,k){
 const gl=g.gl,p=gl.createProgram(),parts=CODE[k].map((s,i)=>{const h=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);return h;});
 gl.linkProgram(p);gl.flush();return g.wait[k]={p,parts,at:clock()};
}
function take(g,k,now){
 if(g.prog[k])return true;const gl=g.gl,w=g.wait[k];if(!w){ask(g,k);if(!now)return false;}
 const {p,parts,at}=g.wait[k];
 if(!now&&!(g.par?gl.getProgramParameter(p,g.par.COMPLETION_STATUS_KHR):clock()-at>420)){if(clock()-at>25000&&!g.lost)throw Error('slow');return false;}
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){if(gl.isContextLost())return false;throw Error(k+' '+parts.map(h=>gl.getShaderInfoLog(h)||'').join(' ')+(gl.getProgramInfoLog(p)||''));}
 for(const h of parts)gl.deleteShader(h);
 const at2={};g.prog[k]={p,u:n=>at2[n]===undefined?at2[n]=gl.getUniformLocation(p,n):at2[n]};delete g.wait[k];return true;
}
// Everything that takes room on the card, made once.
const MAKE={
 rest(g){
  if(g.stage)return;const gl=g.gl,cv=n=>{const e=document.createElement('canvas');e.width=e.height=n;return e;};
  g.stage=cv(DOLL);g.sc=g.stage.getContext('2d');g.dollTex=g.texture(DOLL,DOLL);g.none=gl.createVertexArray();
  // Two answers the size of one or two pixels: where the iris is, roughly and exactly.
  g.spot=[0,1].map(()=>{const t=g.texture(2,1,gl.NEAREST),d=gl.createRenderbuffer(),f=gl.createFramebuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,2,1);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);return {t,f};});
  g.film=g.texture(CW*2,CH*ROWS);g.fix=g.texture(2,ROWS,gl.NEAREST);g.filmTo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,g.filmTo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,g.film,0);
  g.strip=gl.createVertexArray();g.stripBuf=gl.createBuffer();gl.bindVertexArray(g.strip);gl.bindBuffer(gl.ARRAY_BUFFER,g.stripBuf);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,i*16);}
  gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 },
 head(g){
  if(g.va)return;const gl=g.gl,m=meshes(),va=gl.createVertexArray();gl.bindVertexArray(va);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,m.data,gl.STATIC_DRAW);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);}
  gl.bindVertexArray(null);g.parts=m.parts;g.va=va;
 },
 room(g){ // smooth edges for the forehead only
  if(g.ms)return;const gl=g.gl,n=min(4,gl.getParameter(gl.MAX_SAMPLES)||0),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  for(const [format,at] of [[gl.RGBA8,gl.COLOR_ATTACHMENT0],[gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,format,ROOM,ROOM);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r);}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);g.ms=f;
 }
};
// The first real draw of a program costs too. Do it on a few empty pixels.
function rehearse(g,k){
 const gl=g.gl;MAKE.rest(g);gl.useProgram(g.prog[k].p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,g.pic||g.dollTex);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.spot[1].t);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,k==='keep'?null:g.film);
 const U=g.prog[k].u;if(k!=='doll')gl.uniform1i(U('uPic'),0);if(k==='doll')gl.uniform1i(U('uDoll'),1);if(k==='find'||k==='tint'){gl.uniform1i(U('uBest'),1);gl.uniform1i(U('uMem'),2);gl.uniform1i(U('uFix'),3);}
 if(k==='tear'){page(g,8,8);gl.bindVertexArray(g.strip);gl.bindBuffer(gl.ARRAY_BUFFER,g.stripBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(36),gl.DYNAMIC_DRAW);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,3);}
 else if(k==='keep'){gl.bindVertexArray(g.none);gl.bindFramebuffer(gl.FRAMEBUFFER,g.filmTo);gl.viewport(0,0,CW*2,CH*ROWS);gl.disable(gl.BLEND);gl.uniform2f(U('uPage'),1,1);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2);}
 else if(k==='find'){gl.bindVertexArray(g.none);gl.bindFramebuffer(gl.FRAMEBUFFER,g.spot[0].f);gl.viewport(0,0,1,1);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.disable(gl.BLEND);gl.uniform4f(U('uGrid'),1,1,0,0);gl.uniform2f(U('uPage'),1,1);gl.drawArraysInstanced(gl.TRIANGLES,0,3,2);}
 else if(k==='tint'){page(g,8,8);gl.bindVertexArray(g.none);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform4f(U('uBox'),0,0,8,8);gl.uniform2f(U('uPage'),8,8);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2);}
 else{MAKE.head(g);MAKE.room(g);gl.bindFramebuffer(gl.FRAMEBUFFER,g.ms);gl.viewport(0,0,8,8);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);gl.uniform4f(U('uBox'),0,0,8,8);gl.bindVertexArray(k==='doll'?g.none:g.va);if(k==='doll')gl.drawArrays(gl.TRIANGLE_STRIP,0,4);else gl.drawArrays(gl.TRIANGLES,0,6);show(g,8,8);}
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.flush();g.seen[k]=true;
}
// One short job per step. A job that answers false is asked again next step.
const JOBS={rest:g=>MAKE.rest(g),picture:g=>{if(!picture(g)){const gl=g.gl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.dollTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,g.stage);}},head:g=>MAKE.head(g),room:g=>MAKE.room(g)};
for(const k of ['keep','tint','find','tear','mesh','doll']){JOBS['build '+k]=g=>take(g,k,false);JOBS['draw '+k]=g=>rehearse(g,k);}
JOBS.copy=g=>{g.sc.drawImage(g.surface,0,SIDE-8,8,8,0,0,8,8);g.sc.clearRect(0,0,DOLL,DOLL);};
function step(){
 timer=0;const g=start();if(!g)return dead?undefined:later(max(PACE,again-clock()));
 if(g.lost)return later(PACE);
 try{if(g.todo.length&&JOBS[g.todo[0]](g)!==false)g.todo.shift();}
 catch(e){if(root.RV_SOFT_GL)root.console?.log?.('face-glass '+e);dead=true;G=null;return;}
 if(g.todo.length)later(PACE);else g.readyAt=clock();
}
function later(ms){if(!timer&&typeof root.setTimeout==='function')timer=root.setTimeout(step,ms);}
// warm() gets everything ready beside the show. warm('tear'), warm('eye') and
// warm('mesh') do one piece at once and stop the page meanwhile: for tests.
function warm(k){
 if(!k){if(!dead&&!(G&&!G.todo.length))later(0);return !dead;}
 const g=start();if(!g||g.lost||!GROUP[k])return false;
 try{MAKE.rest(g);for(const n of GROUP[k]){take(g,n,true);if(!g.seen[n])rehearse(g,n);}return true;}
 catch(e){if(root.RV_SOFT_GL)root.console?.log?.('face-glass '+e);dead=true;G=null;return false;}
}
const state=()=>dead?'none':G&&!G.todo.length?'ready':'warming',warming=()=>!dead&&!!(timer||G?.todo.length);
// The drawing kit for one piece. null: draw it by hand. 'wait': it is nearly
// ready, so show nothing yet instead of one look first and another after.
function kit(k){
 const g=start();if(!g||g.lost){if(!dead)later(max(PACE,again-clock()));return null;}
 if(GROUP[k].every(n=>g.prog[n]&&g.seen[n]))return g;
 warm();return clock()-g.began<2600?'wait':null;
}
const fadeIn=g=>g.readyAt?ease((clock()-g.readyAt)/260):1;
const phone=()=>{const h=root.__phoneCamHost?.canvas;return h?.width>1&&h.height>1&&root.__phoneBg?.()?.live?h:null;};
// The live picture, on the card once per shown frame.
function picture(g){
 const src=phone();if(!src)return false;const gl=g.gl,direct=!!root.__phoneBg?.()?.direct;let n=NaN;
 try{n=direct?NaN:root.__phoneCam?.picture?.()?.drawn;}catch(_){/* send it again */}
 gl.activeTexture(gl.TEXTURE0);
 if(g.pw!==src.width||g.ph!==src.height){if(g.pic)gl.deleteTexture(g.pic);g.pic=g.texture(g.pw=src.width,g.ph=src.height);g.shot=NaN;}
 else gl.bindTexture(gl.TEXTURE_2D,g.pic);
 if(!(ok(n)&&n===g.shot)){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,src);g.shot=n;}
 return true;
}
// A clean corner of the surface, w by h.
function page(g,w,h){
 const gl=g.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
}
function show(g,w,h){const gl=g.gl;gl.bindFramebuffer(gl.READ_FRAMEBUFFER,g.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
function put(g,c,x,y,w,h,tw,th){
 if(g.lost||g.gl.isContextLost())return false;
 c.save();try{c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.drawImage(g.surface,0,SIDE-th,tw,th,x,y,w,h);}finally{c.restore();}
 return true;
}
// --- tears
// Where water runs on a cheek: from the lid, out over the cheekbone, down to the
// jaw. Measured skin, so the track bends with a smile and turns with the head. A
// pair of numbers is the place halfway between two points.
const RUN=[[[145,230,119,101,205,[207,216],[212,214],169,150],[374,450,348,330,425,[427,436],[432,434],394,379]],
 [[163,229,118,50,187,192,[135,138],136],[390,449,347,280,411,416,[364,367],365]]],
 // Which way that skin faces: out to the side, and up or down, in degrees.
 FACES=[[[12,2],[14,2],[17,2],[22,0],[28,-4],[33,-8],[37,-10],[42,-26],[48,-44]],[[20,2],[23,2],[29,0],[37,-2],[46,-6],[52,-9],[56,-16],[60,-38]]].map(r=>r.map(([a,b])=>[sin(a*PI/180)*cos(b*PI/180),sin(b*PI/180),cos(a*PI/180)*cos(b*PI/180)])),
 LIDS=[[33,7,163,144,145,153,154,155,133],[263,249,390,373,374,380,381,382,362]],
 EDGE=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,50,187,147,123,117,111,101,205,207,192,213,138,280,411,376,352,346,340,330,425,427,416,433,367,1,4,5,195],
 NOSE=[168,6,197,195,5,4,1,2,98,327,129,358,49,279,48,278,115,344];
function hull(P){
 const p=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=q=>{const o=[];for(const v of q){while(o.length>1&&(o.at(-1)[0]-o.at(-2)[0])*(v[1]-o.at(-2)[1])-(o.at(-1)[1]-o.at(-2)[1])*(v[0]-o.at(-2)[0])<=0)o.pop();o.push(v);}o.pop();return o;};
 return [...half(p),...half(p.reverse())];
}
// How deep inside the face a page point is, in px. Below zero is air.
function depth(H,x,y){let m=1e9;for(let i=0,j=H.length-1;i<H.length;j=i++){const a=H[j],b=H[i],dx=b[0]-a[0],dy=b[1]-a[1],l=hypot(dx,dy);if(l>1e-6)m=min(m,(dx*(y-a[1])-dy*(x-a[0]))/l);}return m;}
function spline(P,n){
 const L=[0],D=P[0].length;for(let i=1;i<P.length;i++)L.push(L[i-1]+hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
 const all=L.at(-1),out=[];let i=0;
 for(let k=0;k<n;k++){const d=all*k/(n-1);while(i<P.length-2&&d>L[i+1])i++;const t=(d-L[i])/max(1e-6,L[i+1]-L[i]),a=P[max(0,i-1)],b=P[i],c=P[i+1],e=P[min(P.length-1,i+2)],q=[];
  for(let v=0;v<D;v++)q.push(v>1?mix(b[v],c[v],t):.5*(2*b[v]+(c[v]-a[v])*t+(2*a[v]-5*b[v]+4*c[v]-e[v])*t*t+(3*b[v]-a[v]-3*c[v]+e[v])*t*t*t));out.push(q);}
 out.len=all;return out;
}
const along=(p,s)=>{const x=sat(s)*(p.length-1),i=min(p.length-2,x|0),k=x-i;return [mix(p[i][0],p[i+1][0],k),mix(p[i][1],p[i+1][1],k),p[i+1][0]-p[i][0],p[i+1][1]-p[i][1],mix(p[i][2]??1,p[i+1][2]??1,k)];};
// A drop swells on the lid, lets go, catches, and runs on. Later drops find the
// track already wet and go faster. No two are the same size.
const swell=.62,slide=(x,seed)=>{x=sat(x);return x*x*.35+x*.65+.034*sin(x*19+seed)*sat(x*5)*sat((1-x)*5);};
function drops(j,t,heavy){
 const list=[],first=j?.14:.06,gap=heavy?1.12:1.7;
 for(let i=max(0,floor((t-first)/gap)-4);;i++){
  const born=first+gap*i+.23*sin(i*7.1+j*2);if(born>t)break;
  const T=(i?1.75:2.5)*(1+.22*sin(i*3.7+j*5)),a=t-born;if(a>T+swell+5)continue;
  list.push({i,a,T,size:.0640+.0380*abs(sin(i*2.3+j*3+.7)),s:a<swell?0:slide((a-swell)/T,i*2+j),out:a-swell-T});
 }
 return list;
}
// When did each drop pass each part of its track? Worked out once per drop.
const passed=new Map();
function pass(q,j,n){
 const id=j*1e5+q.i*2+(n===26?0:1);let r=passed.get(id);if(r)return r;
 r=new Float32Array(n);let k=0;for(let x=0;x<=60&&k<n;x++){const s=slide(x/60,q.i*2+j);while(k<n&&s>=k/(n-1)-1e-4)r[k++]=swell+q.T*x/60;}
 while(k<n)r[k++]=swell+q.T;if(passed.size>40)passed.clear();passed.set(id,r);return r;
}
const ROW=12,verts=new Float32Array(1500*ROW);let used=0;
function corner(x,y,s,v,size,wet,seed,kind,dx,dy,st){const i=used*ROW;if(i+ROW>verts.length)return;verts[i]=x;verts[i+1]=y;verts[i+2]=s;verts[i+3]=v;verts[i+4]=size;verts[i+5]=wet;verts[i+6]=seed;verts[i+7]=kind;verts[i+8]=dx;verts[i+9]=dy;verts[i+10]=st;verts[i+11]=0;used++;}
// A soft band along p. wet[i] is 0 where the skin is dry.
function band(p,u,size,wet,seed,kind){
 // Across always grows toward the picture's right, on a lid downward, so the
 // light is on the same side of every band.
 const n=p.length,R=2,A=p[0],Z=p[n-1],f=kind?(Z[0]<A[0]?-1:1):(Z[1]>A[1]?-1:1);let s=0,last=null;
 for(let i=0;i<n;i++){
  const a=p[max(0,i-1)],b=p[min(n-1,i+1)],l=hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l;
  if(i)s+=hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])/u;
  const h=size(i/(n-1)),e=[p[i][0],p[i][1],nx*f*h*R,ny*f*h*R,s,h,wet[i]];
  if(last&&(last[6]>.004||e[6]>.004)){
   const put=(q,k)=>corner(q[0]+q[2]*k,q[1]+q[3]*k,q[4],R*k,q[5],q[6],seed,kind,0,1,1);
   put(last,-1);put(last,1);put(e,-1);put(e,-1);put(last,1);put(e,1);
  }
  last=e;
 }
}
function bead(x,y,r,k,seed,dx,dy,st){
 const l=hypot(dx,dy)||1;dx/=l;dy/=l;
 const at=(a,b)=>corner(x+(dx*a-dy*b)*r,y+(dy*a+dx*b)*r,a,b,r,k,seed,2,dx,dy,st),A=2.1,B=2.1+st;
 at(-B,-A);at(-B,A);at(A,-A);at(A,-A);at(-B,A);at(A,A);
}
// A drop that let go of the jaw. It falls the way anything falls, so it is gone
// in a third of a second, drawn long by its own speed. No picture needed.
const air=new Map();let cried=0;
function fall(c,x,y,r,v,k){
 const L=r*1.2+v/60*.8;if(!(k>.01&&ok(x+y+L)))return;
 c.save();c.lineCap='round';c.globalAlpha*=k;
 let g=c.createLinearGradient(x,y-L,x,y+r);g.addColorStop(0,'rgba(206,202,198,0)');g.addColorStop(.7,'rgba(206,202,198,.28)');g.addColorStop(1,'rgba(242,238,234,.50)');
 c.strokeStyle=g;c.lineWidth=r*1.55;c.beginPath();c.moveTo(x,y-L);c.lineTo(x,y);c.stroke();
 g=c.createLinearGradient(x,y-L*.7,x,y+r*.4);g.addColorStop(0,'rgba(255,253,248,0)');g.addColorStop(1,'rgba(255,253,248,.80)');
 c.strokeStyle=g;c.lineWidth=max(.5,r*.42);c.beginPath();c.moveTo(x-r*.28,y-L*.6);c.lineTo(x-r*.28,y);c.stroke();c.restore();
}
// Where the water is this moment: tracks, lids and drops, all in page px. The
// painter without a graphics card uses the same list.
function water(f,d){
 const lm=f?.lm,{W,H}=f||{};if(!lm||!(W>1&&H>1)||!(d?.level>0))return null;
 const P=i=>typeof i==='number'?f.to(lm[i*3],lm[i*3+1]):(a=>[(a[0][0]+a[1][0])/2,(a[0][1]+a[1][1])/2])(i.map(P)),a=P(33),b=P(263),u=hypot(b[0]-a[0],b[1]-a[1]);if(!(u<W*1.5))return null;
 const pose=f.pose||root.RVFacePose?.fit?.(lm,f.to),t=max(0,d.age),heavy=!!d.heavy,out={u,t,heavy,tracks:[],lids:[],drops:[],falls:[]};
 if(u<22)return out; // too far away, or seen from the side: no water to see
 if(t<cried)air.clear();cried=t;
 // Past the edge of the face there is nothing to run on: back onto the skin.
 const inward=(q,least)=>{const d=depth(shape,q[0],q[1]);if(d<least){const x=depth(shape,q[0]+1,q[1])-d,y=depth(shape,q[0],q[1]+1)-d;q[0]+=x*(least-d);q[1]+=y*(least-d);}return q;};
 const shape=hull(EDGE.map(P)),nose=hull(NOSE.map(P)),flip=pose?.flip||1,turn=pose?.dir||(v=>v);
 // Down is down on the page, whatever the head does. Skin holds water back, so
 // a tilted head bends the track only part of the way.
 const top=P(10),chin=P(152),len=hypot(chin[0]-top[0],chin[1]-top[1])||1,lean=(top[0]-chin[0])/len;
 for(let j=0;j<2;j++){
  const start=P(RUN[0][j][0]),seen=(list,k)=>{let far=1;return list.map((i,n)=>{
    const q=P(i),e=max(0,(q[1]-start[1])/u);q[0]+=max(-.10,min(.10,lean*e*.42))*u;
    const v=FACES[k][n],z=turn([v[0]*(j?1:-1),v[1],v[2]])[2];let s=ease((z-.24)/.26);
    // Toward the edge of a turned face there is only air behind the skin. Only at
    // the jaw may water come to the very edge: there it lets go.
    const deep=depth(shape,q[0],q[1])/u;s*=n<6?ease((deep-.02)/.055):ease((deep+.03)/.04);far=min(far,s+.15);return [q[0],q[1],min(s,far)];});};
  const main=spline(seen(RUN[0][j],0),26),wide=spline(seen(RUN[1][j],1),20);
  // A cheek that has turned behind the nose is out of sight, and so is its water.
  for(const p of [main,wide]){let k=1;for(const q of p){inward(q,u*.010);k=min(k+.12,ease(-depth(nose,q[0],q[1])/u/.03));q[2]*=k;}}
  const list=drops(j,t,heavy),wet=(p,mine)=>{const w=new Float32Array(p.length);for(const q of mine){const r=pass(q,j,p.length);for(let i=0;i<p.length;i++){const s=i/(p.length-1),e=q.a-r[i];if(e>0)w[i]=max(w[i],exp(-e/(2.1+2.3*s)));}}for(let i=0;i<p.length;i++)w[i]*=ease(w[i]*1.6)*p[i][2]*ease((1-i/(p.length-1))/.12)*d.level;return w;};
  // In a hard cry every third drop runs from the outer lid.
  const side=q=>heavy&&q.i>1&&q.i%3===2,A=list.filter(q=>!side(q)),B=list.filter(side);
  out.tracks.push({p:main,wet:wet(main,A),half:s=>u*(.0540-.0080*s)*(heavy?1.12:1),seed:3+j*11});
  if(B.length)out.tracks.push({p:wide,wet:wet(wide,B),half:s=>u*.0430,seed:23+j*7});
  const well=ease((t-(j?.12:0))/.7),lid=spline(LIDS[j].map(P),18),open=main[0][2];
  lid.forEach((q,i)=>{const s=i/17;q[1]-=u*.005;q[2]=well*open*d.level*ease(s/.16)*ease((1-s)/.12)*(heavy?1:.86);});
  out.lids.push({p:lid,wet:lid.map(q=>q[2]),half:()=>u*.0155,seed:41+j*5});
  for(const q of list){
   const p=side(q)?wide:main,at=along(p,q.s),grow=ease(q.a/swell);let r=u*q.size*(.30+.70*grow)*(1-.10*q.s),[x,y]=inward([at[0],at[1]],0);
   if(q.out>0){
    const id=j*1e5+q.i;let g=air.get(id);if(!g)air.set(id,g={x,y,k:at[4]*d.level});
    if(q.out<.42&&g.k>.3)out.falls.push({x:g.x,y:g.y+32*u*q.out*q.out,r:r*.55,v:64*u*q.out,k:g.k*ease((.42-q.out)/.12)});
    continue;
   }
   y+=r*1.16*(1.10+.78*ease((q.a-swell)/.3))*(1-ease((q.s-.10)/.32)); // it hangs under the lid, tail and all: the eye stays clear
   const k=min(at[4],p[0][2])*d.level*ease(q.a/.18);if(k<.02||r<.35)continue;
   out.drops.push({x,y,r,k,seed:q.i*1.7+j*4,dx:q.a<swell?at[2]*.3:at[2],dy:q.a<swell?max(at[3],1):at[3],st:1.10+.78*ease((q.a-swell)/.3)*(1-.4*q.s)});
  }
 }
 if(air.size>30)air.clear();
 return out;
}
// No graphics card: the same water by hand. A darker film without an edge, a
// broken light on it, and clear drops. No lines around anything, no colour.
const hash=v=>{const q=sin(v*127.1)*43758.5453;return q-floor(q);},rough=x=>{const i=floor(x);return mix(hash(i),hash(i+1),ease(x-i));};
function painted(c,w,k){
 const base=c.globalAlpha??1,{u}=w;
 const line=(p,wet,dx,width,rgb,a,f)=>{
  const n=p.length,A=p[0],Z=p[n-1],x=Z[0]-A[0],y=Z[1]-A[1],L=x*x+y*y;if(!(L>1&&n>1))return;
  const g=c.createLinearGradient(A[0],A[1],Z[0],Z[1]);let last=-1;
  for(let i=0;i<n;i++){const at=sat(((p[i][0]-A[0])*x+(p[i][1]-A[1])*y)/L);if(at<=last)continue;last=at;g.addColorStop(at,'rgba('+rgb+','+sat(wet[i]*(f?f(i/(n-1)):1)).toFixed(3)+')');}
  c.strokeStyle=g;c.globalAlpha=base*k*a;c.lineWidth=max(.5,width);c.beginPath();c.moveTo(p[0][0]+dx,p[0][1]);for(let i=1;i<n;i++)c.lineTo(p[i][0]+dx,p[i][1]);c.stroke();
 };
 const glow=(x,y,rx,ry,rgb,a)=>{c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(.45,'rgba('+rgb+','+(a*.62).toFixed(3)+')');g.addColorStop(1,'rgba('+rgb+',0)');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();};
 c.save();c.lineCap='butt';c.lineJoin='round';
 for(const t of w.tracks){
  const h=t.half(.5),catches=s=>ease((rough(s*13+t.seed)*.6+rough(s*31+t.seed*2)*.4-.34)/.36);
  line(t.p,t.wet,0,h*2.0,'74,40,31',.10);line(t.p,t.wet,0,h*1.5,'255,246,238',.30);line(t.p,t.wet,-h*.5,h*.30,'255,250,244',.50,catches);
  line(t.p,t.wet,-h*.5,u*.0100,'255,250,244',.42,catches);line(t.p,t.wet,-h*.5,u*.0050,'255,252,248',.66,catches);
 }
 for(const t of w.lids){line(t.p,t.wet,0,u*.016,'74,40,31',.10);line(t.p,t.wet,0,u*.0105,'255,250,244',.74,s=>.6+.4*rough(s*12+t.seed));}
 for(const q of w.drops){
  c.save();c.translate(q.x,q.y);c.rotate(Math.atan2(q.dy,q.dx)-PI/2);c.scale(q.r,q.r*q.st);c.globalAlpha=base*k*q.k;
  glow(.10,.30,1.35,1.30,'58,28,20',.26);
  const g=c.createRadialGradient(0,.12,.05,0,0,1);g.addColorStop(0,'rgba(255,243,234,.30)');g.addColorStop(.5,'rgba(236,214,200,.26)');g.addColorStop(.84,'rgba(74,42,33,.34)');g.addColorStop(1,'rgba(74,42,33,0)');
  c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,PI*2);c.fill();
  glow(.16,.44,.70,.50,'255,244,234',.78);glow(-.30,-.40,.27,.34,'255,255,255',.98);
  c.restore();
 }
 c.restore();
}
// Water belongs to skin, and a drop beside the face is worse than none. The more
// of a fast turn has to be guessed, or when the numbers stop in the middle of it,
// the more it lets go. It comes back when the head is calm.
let firm=1,firmAt=0;
function grip(f){
 const t=clock(),dt=max(0,min(.1,(t-firmAt)/1000)),v=f.speed||0,want=1-ease((max(v*(f.past||0),v*max(0,(f.late||0)-.13)*1.4)-.17)/.19);
 if(t-firmAt>500)firm=want;firmAt=t;firm+=(want-firm)*(want<firm?1-exp(-dt/.03):1-exp(-dt/.16));return firm;
}
function tears(c,f,d){
 const g=kit('tear');if(g==='wait')return true;
 const w=water(f,d);if(!w)return false;const {W,H}=f,k=sat(d.alpha??1)*grip(f)*(g?fadeIn(g):1);
 if(!g){if(k>.01){painted(c,w,k);for(const q of w.falls)fall(c,q.x,q.y,q.r,q.v,q.k*k);}return true;}
 used=0;for(const s of w.tracks)band(s.p,w.u,s.half,s.wet,s.seed,0);for(const s of w.lids)band(s.p,w.u,s.half,s.wet,s.seed,1);for(const q of w.drops)bead(q.x,q.y,q.r,q.k,q.seed,q.dx,q.dy,q.st);
 if(used){
  let x0=W,y0=H,x1=0,y1=0;for(let i=0;i<used*ROW;i+=ROW){x0=min(x0,verts[i]);x1=max(x1,verts[i]);y0=min(y0,verts[i+1]);y1=max(y1,verts[i+1]);}
  x0=max(0,floor(x0));y0=max(0,floor(y0));x1=min(W,ceil(x1));y1=min(H,ceil(y1));const bw=x1-x0,bh=y1-y0;
  if(bw>2&&bh>2){
   const z=min(2,(SIDE-4)/max(bw,bh)),tw=ceil(bw*z),th=ceil(bh*z),gl=g.gl,pr=g.prog.tear,U=pr.u,live=picture(g);
   page(g,tw,th);gl.useProgram(pr.p);gl.bindVertexArray(g.strip);gl.bindBuffer(gl.ARRAY_BUFFER,g.stripBuf);gl.bufferData(gl.ARRAY_BUFFER,verts,gl.DYNAMIC_DRAW,0,used*ROW);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   // As the head turns, the light slides across the wet skin.
   const yaw=f.pose?f.pose.yaw*f.pose.flip:0;
   gl.uniform1i(U('uPic'),0);gl.uniform2f(U('uPage'),W,H);gl.uniform4f(U('uBox'),x0,y0,tw/z,th/z);gl.uniform4f(U('uSee'),k,live?1:0,max(-.6,min(.6,-.30-yaw*.8)),z);gl.uniform1f(U('uU'),w.u);
   gl.drawArrays(gl.TRIANGLES,0,used);gl.disable(gl.BLEND);gl.bindVertexArray(null);
   if(!put(g,c,x0,y0,tw/z,th/z,tw,th))return false;
  }
 }
 for(const q of w.falls)fall(c,q.x,q.y,q.r,q.v,q.k*k);
 return true;
}
// --- eye colour
const RING=[[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],[263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249]],IRIS=[468,473];
const INKS={blue:[.36,.55,.82],ice:[.62,.79,.92],green:[.42,.62,.37],hazel:[.70,.52,.27],honey:[.90,.60,.22],violet:[.56,.42,.80],grey:[.62,.67,.71],ruby:[.80,.14,.17],static:[.80,.82,.85],spiral:[.86,.62,.44]};
let look=[null,null];
// A lid is a shallow bow. y = a + bx + cx² through its points, in iris radii.
function bow(Q){
 let n=0,x1=0,x2=0,x3=0,x4=0,y=0,xy=0,x2y=0;
 for(const [a,b] of Q){const w=exp(-a*a/5),s=a*a;n+=w;x1+=w*a;x2+=w*s;x3+=w*s*a;x4+=w*s*s;y+=w*b;xy+=w*a*b;x2y+=w*s*b;}
 const A=x2*x4-x3*x3,B=x1*x4-x2*x3,C=x1*x3-x2*x2,D=n*A-x1*B+x2*C;if(!(abs(D)>1e-9))return [y/max(n,1e-6),0,0];
 return [(y*A-x1*(xy*x4-x3*x2y)+x2*(xy*x3-x2*x2y))/D,(n*(xy*x4-x3*x2y)-y*B+x2*(x1*x2y-xy*x2))/D,(n*(x2*x2y-xy*x3)-x1*(x1*x2y-xy*x2)+y*C)/D];
}
// One eye, as the numbers have it: where, how big, which way, how open.
// u: how far apart the outer corners really are, so a turned head keeps its lids.
function eye(j,P,W,u){
 const ring=RING[j].map(P),i=IRIS[j],o=P(i),q=[1,2,3,4].map(k=>P(i+k)),outer=ring[0],inner=ring[8],w=hypot(outer[0]-inner[0],outer[1]-inner[1]);
 let X=[(q[0][0]-q[2][0])/2,(q[0][1]-q[2][1])/2],Y=[(q[3][0]-q[1][0])/2,(q[3][1]-q[1][1])/2];
 const e=P(33),f=P(263),ex=[f[0]-e[0],f[1]-e[1]],l=hypot(...ex)||1;let ey=[-ex[1]/l,ex[0]/l];const t=P(10),c=P(152);if(ey[0]*(c[0]-t[0])+ey[1]*(c[1]-t[1])<0)ey=ey.map(v=>-v);
 if(X[0]*ex[0]+X[1]*ex[1]<0)X=X.map(v=>-v);if(Y[0]*ey[0]+Y[1]*ey[1]<0)Y=Y.map(v=>-v);
 const a=hypot(...X),b=hypot(...Y),R=max(a,b);if(!(R>1.6&&R<w*.48&&w<W*.4)||!ok(o[0]+o[1]+w))return null;
 const full=(v,n,base)=>n<R*.6?base.map(z=>z*R*.6):v;X=full(X,a,ex.map(v=>v/l));Y=full(Y,b,ey);
 const D=X[0]*Y[1]-X[1]*Y[0];if(!(abs(D)>1e-6))return null;
 const own=p=>{const dx=p[0]-o[0],dy=p[1]-o[1];return [(dx*Y[1]-dy*Y[0])/D,(X[0]*dy-X[1]*dx)/D];},N=ring.map(own);
 const open=(hypot(ring[4][0]-ring[12][0],ring[4][1]-ring[12][1])+hypot(ring[3][0]-ring[13][0],ring[3][1]-ring[13][1]))/2/(u?u/3:w);
 const room=min(hypot(o[0]-outer[0],o[1]-outer[1]),hypot(o[0]-inner[0],o[1]-inner[1]))/R;
 return {o,X,Y,R,w,open,room,rel:(o[0]-(outer[0]+inner[0])/2)/w,up:bow(N.slice(0,9)),low:bow([...N.slice(8),N[0]])};
}
// How much colour one eye may carry now, and which lids to use.
// On the phone the picture decides what is iris, so a blink only keeps the last
// open lids. On a webcam nothing can be checked: colour waits for a still eye.
function allow(j,e,t,live,f,u){
 const last=look[j],dt=last?t-last.t:9,old=last&&dt>=0&&dt<.4?last:null,s=look[j]={t,rel:e.rel,open:e.open,top:max(e.open,(old?.top??e.open)-dt*.02),calm:old?.calm||0,still:old?.still||0,shape:old?.shape,at:old?.at??-9,since:old&&abs(e.rel-old.rel)<.012&&(f.speed||0)<.5?old.since:t};
 const wide=e.open>max(.10,s.top*.70);if(wide||!s.shape){s.shape={up:e.up,low:e.low};if(wide)s.at=t;}
 if(live)return ease((1.9-(t-s.at))/.5);
 // Moving pictures and late numbers: a wrong place is worse than no colour.
 const step=min(.1,max(.001,dt)),glance=old?abs(e.rel-old.rel)/step*e.w/e.R:0,shut=old?(old.open-e.open)/step:0,off=((f.miss||0)*1.25+(f.speed||0)*.035)*u/e.R;
 s.still=!old||glance>2.4||shut>.55||!wide||off>.52||(f.late||0)>.24?0:s.still+step;
 const want=s.still>.12&&wide?1-ease((off-.24)/.28):0;s.calm+=(want-s.calm)*(want<s.calm?1:1-exp(-step/.09));return s.calm;
}
// The crops of the last frames, and what is remembered of them. The best one shows
// the eye wide open and settled, looking ahead, lately, with the head turned as it
// is now; the readings say where the iris is in it. The fresh one is the newest
// with open lids around it; in a turn the search itself says where the iris is.
// Neither is written over while it is in use.
let film=[],kept=0,mind=[null,null,null,null];
const inner=(e,x,y)=>{const D=e.X[0]*e.Y[1]-e.X[1]*e.Y[0];return [(x*e.Y[1]-y*e.Y[0])/D,(e.X[0]*y-e.X[1]*x)/D];};
const worth=(m,at,p)=>m.good-(at-m.t)/9000-(p&&m.p?(abs(p.yaw-m.p.yaw)+abs(p.pitch-m.p.pitch))*1.1:0);
function remember(f,W,at,span){
 const see=root.RVFacePose?.seen;if(!see)return;const on=lm=>i=>f.to(lm[i*3],lm[i*3+1]),wide=(j,near)=>min(...near.map(lm=>eye(j,on(lm),W,span(lm))?.open||0))/(look[j]?.top||9);
 for(const s of film){
  if(!s.fresh){const was=see(s.t,true);if(was){s.fresh=true;for(let j=0;j<2;j++){const m=mind[j+2];if(s.hit[j]&&!(m&&(m.t>=s.t||m.mode===1&&was.speed<.5&&s.t-m.t<300))&&wide(j,was.near)>.8)mind[j+2]={row:s.row,t:s.t,ref:[0,0],turn:[1,0,0,1],mode:2};}}}
  if(s.done)continue;const was=see(s.t);if(!was)continue;s.done=true;const P=on(was.lm);
  for(let j=0;j<2;j++){
   const c=s.e[j],e=c&&eye(j,P,W,span(was.lm)),open=e?wide(j,was.near):0;if(!(open>.8))continue;
   const old=mind[j],r=inner(c,e.o[0]-c.o[0],e.o[1]-c.o[1]);if(abs(r[0])>KX-1.1||abs(r[1])>KY-1.1||(was.speed>.5&&old&&at-old.t<2500))continue;
   const m={row:s.row,t:s.t,ref:r,turn:[...inner(c,...e.X),...inner(c,...e.Y)],mode:1,p:s.p,good:1-.6*max(0,2-e.room)-max(0,1-open)-(was.speed>.5?.4:0)};
   if(!old||worth(m,s.t,s.p)>=worth(old,s.t,s.p))mind[j]=m;
   // A calm head: the numbers are right, the search may have drifted.
   if(was.speed<.5&&!(mind[j+2]?.t-s.t>250))mind[j+2]=m;
  }
 }
 for(let j=0;j<4;j++)if(mind[j]&&!(at-mind[j].t<(j<2?6000:450)&&at>mind[j].t-50))mind[j]=null;
}
// A new picture: cut out both eyes, write down where the search found the iris.
function keep(g,E,f,W,H,hit){
 const t=f.want,last=film.at(-1);if(last&&(t<last.t-2||t-last.t>1500)){film=[];mind=[null,null,null,null];}else if(last&&t-last.t<24)return;
 let row=kept;do row=(row+1)%ROWS;while(mind.some(m=>m?.row===row));kept=row;film=film.filter(s=>s.row!==row);
 const gl=g.gl,pr=g.prog.keep,U=pr.u;gl.useProgram(pr.p);gl.uniform1i(U('uPic'),0);gl.uniform2f(U('uPage'),W,H);gl.uniform4fv(U('uEye'),new Float32Array(E.flatMap(e=>e?[...e.o,1,1]:[0,0,0,0])));gl.uniform4fv(U('uAxis'),new Float32Array(E.flatMap(e=>e?[...e.X,...e.Y]:[1,0,0,1])));gl.uniform1f(U('uRow'),row);
 if(hit){gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,g.fix);gl.bindFramebuffer(gl.FRAMEBUFFER,g.spot[1].f);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,row,0,0,2,1);}
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,g.filmTo);gl.viewport(0,0,CW*2,CH*ROWS);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2);
 film.push({row,t,p:f.pose&&{yaw:f.pose.yaw,pitch:f.pose.pitch},hit:hit||[0,0],e:E.map(e=>e&&{o:e.o,X:e.X,Y:e.Y})});
}
// Look in every place of a grid; the best one stays in one pixel of an answer.
function seek(g,U,from,to,x,grid,fine,pull){
 const gl=g.gl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.spot[from].t);gl.bindFramebuffer(gl.FRAMEBUFFER,g.spot[to].f);gl.viewport(x,0,1,1);
 gl.uniform4f(U('uGrid'),...grid,fine);gl.uniform1f(U('uPull'),pull);gl.drawArraysInstanced(gl.TRIANGLES,0,3,grid[0]*grid[1]);
}
const wipe=(g,n)=>{const gl=g.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,g.spot[n].f);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);};
const GRID=[27,19,.25],FINE=[17,17,.045];
function eyes(c,f,d){
 const lm=f?.now||f?.lm,ink=INKS[d?.color],{W,H}=f||{};if(!ink||!lm||lm.length<478*3||!(W>1&&H>1))return false;
 const g=kit('eye');if(!g||g==='wait')return false;
 const P=i=>f.to(lm[i*3],lm[i*3+1]),a=P(33),b=P(263),u=hypot(b[0]-a[0],b[1]-a[1]),live=!!phone(),alpha=sat(d.alpha??1)*fadeIn(g);
 const span=lm=>{const A=f.to(lm[99],lm[100]),B=f.to(lm[789],lm[790]),x=lm[789]-lm[99],d=hypot(B[0]-A[0],B[1]-A[1]);return hypot(d,abs(x)>1e-4?(lm[791]-lm[101])/x*(B[0]-A[0]):0);};
 const E=[0,1].map(j=>{const e=eye(j,P,W,span(lm));if(!e){look[j]=null;return null;}e.k=alpha*allow(j,e,d.now,live,f,u);return e;}),pic=live&&ok(f.want)&&picture(g);
 if(live&&!pic)return false;
 if(pic){g.gl.bindVertexArray(g.none);g.gl.disable(g.gl.BLEND);g.gl.disable(g.gl.CULL_FACE);g.gl.disable(g.gl.DEPTH_TEST);remember(f,W,f.want,span);for(let j=0;j<2;j++)if(E[j]&&!mind[j]&&!mind[j+2])E[j].k=0;}
 const on=E.filter(e=>e&&e.k>.01);if(!on.length){if(pic)keep(g,E,f,W,H);return false;}
 // Room for the search: the head may have moved on since the numbers were taken.
 const reach=live?[4.9,4.0]:[1.4,1.4];let x0=W,y0=H,x1=0,y1=0;for(const e of on){const rx=e.R*reach[0],ry=e.R*reach[1];x0=min(x0,e.o[0]-rx);x1=max(x1,e.o[0]+rx);y0=min(y0,e.o[1]-ry);y1=max(y1,e.o[1]+ry);}
 x0=max(0,floor(x0));y0=max(0,floor(y0));x1=min(W,ceil(x1));y1=min(H,ceil(y1));const w=x1-x0,h=y1-y0;if(w<4||h<4)return false;
 const z=min(3,(SIDE-4)/max(w,h)),tw=ceil(w*z),th=ceil(h*z),gl=g.gl;
 const at=new Float32Array(E.flatMap(e=>e?[e.o[0],e.o[1],e.k>.01?1:0,e.k>.01&&e.w>u*.17?1:0]:[0,0,0,0])),ax=new Float32Array(E.flatMap(e=>e?[...e.X,...e.Y]:[1,0,0,1])),both=U=>{gl.uniform1i(U('uPic'),0);gl.uniform1i(U('uBest'),1);gl.uniform1i(U('uMem'),2);gl.uniform2f(U('uPage'),W,H);if(pic){gl.uniform4fv(U('uRef'),new Float32Array(mind.flatMap(m=>m?[...m.ref,m.row,m.mode]:[0,0,0,0])));gl.uniform4fv(U('uTurn'),new Float32Array(mind.flatMap(m=>m?m.turn:[1,0,0,1])));gl.uniform3fv(U('uTap'),TAP);gl.uniform1i(U('uFix'),3);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,g.film);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,g.fix);}gl.uniform4fv(U('uEye'),at);gl.uniform4fv(U('uAxis'),ax);},best=n=>{gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.spot[n].t);};
 gl.bindVertexArray(g.none);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
 if(pic){
  const pr=g.prog.find,U=pr.u;gl.useProgram(pr.p);both(U);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);gl.clearColor(0,0,0,0);
  // Once the eye has settled, the numbers have the better guess.
  const sure=min(...[0,1].map(j=>E[j]?ease((d.now-look[j].since-.05)/.08):1));
  gl.uniform1i(U('uOnly'),-1);wipe(g,0);seek(g,U,1,0,0,GRID,0,.004+.12*sure);wipe(g,1);
  for(let j=0;j<2;j++)if(at[j*4+3]>.5){gl.uniform1i(U('uOnly'),j);seek(g,U,0,1,j,FINE,1,.02);}
  gl.disable(gl.DEPTH_TEST);keep(g,E,f,W,H,[at[3],at[7]]);
 }
 best(1);page(g,tw,th);const pr=g.prog.tint,U=pr.u;gl.useProgram(pr.p);both(U);
 const lids=k=>new Float32Array(E.flatMap((e,j)=>e?(pic&&look[j]?.shape||e)[k]:[0,0,0]));
 gl.uniform4f(U('uBox'),x0,y0,tw/z,th/z);gl.uniform2f(U('uK'),E[0]?.k||0,E[1]?.k||0);gl.uniform1f(U('uLive'),pic?1:0);gl.uniform1f(U('uRush'),ease(((f.speed||0)-1.6)/1.2));gl.uniform3f(U('uInk'),...ink);gl.uniform1f(U('uSwirl'),d.color==='spiral'?1+(d.now*2.6)%(2*PI):0);gl.uniform3fv(U('uUp'),lids('up'));gl.uniform3fv(U('uLow'),lids('low'));gl.uniform2f(U('uEdge'),E[0]?1/(E[0].R*z):1,E[1]?1/(E[1].R*z):1);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2);gl.disable(gl.BLEND);gl.bindVertexArray(null);
 return put(g,c,x0,y0,tw/z,th/z,tw,th);
}
// --- the forehead opens
const back=x=>{x=sat(x);const q=x-1;return 1+q*q*(2.6*q+1.6);};
const plan=t=>({seam:ease(t/.40)*(1-ease((t-.72)/.45)*.75)*(1-ease((t-3.28)/.25)),open:t<2.9?back((t-.42)/.46):1-ease((t-2.96)/.30),up:t<2.4?back((t-.66)/.50):1-ease((t-2.62)/.32),show:ease((3.58-t)/.14)});
// In a strong turn the middle of the forehead looks away. The opening gives back
// what is more than 24 degrees: it slides around the skull, about a line inside
// the head, and stays on the part of the forehead the camera can see.
const MOST=.42,CORE=-.32;
function facing(pose){
 const over=pose.yaw>MOST?pose.yaw-MOST:pose.yaw<-MOST?pose.yaw+MOST:0;if(!over)return pose;
 const c=cos(over),s=sin(over),R=pose.R,turn=v=>{const z=v[2]-CORE;return [c*v[0]-s*z,v[1],s*v[0]+c*z+CORE];};
 return {...pose,yaw:pose.yaw-over,R:[0,3,6].flatMap(i=>[R[i]*c+R[i+2]*s,R[i+1],-R[i]*s+R[i+2]*c]),at:v=>pose.at(turn(v)),dir:v=>pose.dir([c*v[0]-s*v[2],v[1],s*v[0]+c*v[2]])};
}
// How far each door swings. Turned away, the far one stays half shut, so it is
// seen from its edge and never hangs in the air beside the head. The near one
// opens wider.
const swings=yaw=>{const k=sat(abs(yaw)/MOST),far=mix(2.18,.76,k),near=2.18+.46*k;return yaw>0?{1:far,'-1':near}:{1:near,'-1':far};};
function hatch(c,f,t,guest){
 const {W,H}=f||{};if(!f?.pose||!(W>1&&H>1)||!ok(t))return false;
 const face=f.pose.dir([0,.25,.97])[2];if(face<.22)return true;
 const g=kit('mesh');if(!g)return false;if(g==='wait')return true;
 const pose=facing(f.pose),gl=g.gl,pr=g.prog.mesh,s=pose.s,p=plan(t),shown=p.show*ease((face-.22)/.15)*fadeIn(g);
 if(shown<.01)return true;
 const mid=pose.at([0,MIDY+.18,.1]),hw=s*1.16,hh=s*1.10,x0=floor(mid[0]-hw),y0=floor(mid[1]-hh),w=ceil(hw*2),h=ceil(hh*2),z=min(2.2,(ROOM-4)/max(w,h)),tw=round(w*z),th=round(h*z);
 // Mochi first: his own small picture.
 const tall=s*.78;let doll=false;
 if(p.up>.02&&guest){
  g.sc.setTransform(1,0,0,1,0,0);g.sc.clearRect(0,0,DOLL,DOLL);
  g.sc.save();try{g.sc.translate(DOLL/2,DOLL*.93);doll=guest(g.sc,0,DOLL/1.45)!==false;}finally{g.sc.restore();}
 }
 const live=picture(g);
 if(doll){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.dollTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,g.stage);gl.activeTexture(gl.TEXTURE0);}
 page(g,tw,th);gl.bindFramebuffer(gl.FRAMEBUFFER,g.ms);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,tw,th);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const U=pr.u,R=pose.R,use=()=>{gl.useProgram(pr.p);gl.bindVertexArray(g.va);};
 // at() may be pinned to measured skin, so read the origin back from it.
 const o=pose.at([0,0,0]);use();
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.uniform1i(U('uPic'),0);gl.uniformMatrix3fv(U('uR'),false,[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]]);gl.uniform3f(U('uAt'),o[0]*pose.flip,-o[1],o[2]);gl.uniform1f(U('uS'),s);gl.uniform1f(U('uFlip'),pose.flip);
 gl.uniform4f(U('uBox'),x0,y0,w,h);gl.uniform4f(U('uCrop'),0,0,W,H);gl.uniform4f(U('uShow'),p.seam,sat(p.open),live?1:0,shown);gl.uniform1f(U('uTime'),t);gl.uniform2f(U('uHalf'),...HALF);gl.uniform1f(U('uMid'),MIDY);
 const none=()=>gl.uniform4f(U('uHinge'),0,0,0,0),draw=(k,n)=>{gl.uniform1i(U('uKind'),k);gl.drawArrays(gl.TRIANGLES,...g.parts[n]);};
 none();draw(0,'decal');
 if(p.open>.004){
  draw(1,'hole');gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);draw(2,'rimTop');gl.disable(gl.DEPTH_TEST);
  if(doll){
   // He stands back in the head and leans out over the lip as he rises.
   const q=g.prog.doll,V=q.u,a=pose.at([0,MIDY-HALF[1]*1.02,DEEP(0,MIDY-HALF[1])]),l=pose.at([-HALF[0],MIDY,DEEP(HALF[0],MIDY)]),r=pose.at([HALF[0],MIDY,DEEP(HALF[0],MIDY)]),b=pose.at([0,MIDY+HALF[1],DEEP(0,MIDY+HALF[1])]);
   const ox=(l[0]+r[0]+a[0]+b[0])/4,oy=(l[1]+r[1]+a[1]+b[1])/4,xx=(r[0]-l[0])/2/HALF[0],xy=(r[1]-l[1])/2/HALF[0],yx=(b[0]-a[0])/2/HALF[1],yy=(b[1]-a[1])/2/HALF[1],D=xx*yy-xy*yx;
   if(abs(D)>1e-3){
    const foot=pose.at([.018*sin(t*3.1),MIDY-HALF[1]*.98-(1-p.up)*.86,-.10+.14*p.up]),turnN=max(.74,cos(pose.yaw*.7)),rl=pose.roll*pose.flip*.92-.05*sin(t*2.3);
    gl.useProgram(q.p);gl.bindVertexArray(g.none);gl.uniform4f(V('uBox'),x0,y0,w,h);gl.uniform4f(V('uQuad'),foot[0],foot[1]+tall*1.45*.07,tall*1.45*turnN,tall*1.45);gl.uniform2f(V('uAxis'),cos(-rl),sin(-rl));
    gl.uniform1i(V('uDoll'),1);gl.uniformMatrix2fv(V('uPlane'),false,[yy/D,-xy/D,-yx/D,xx/D]);gl.uniform2f(V('uO'),ox,oy);gl.uniform2f(V('uHalf'),...HALF);gl.uniform3f(V('uShow'),1,1,shown);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);use();
   }
  }
  gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);draw(2,'rimLow');
 }
 gl.enable(gl.DEPTH_TEST);
 const hinge=[HALF[0],DEEP(HALF[0],MIDY)],swing=swings(pose.yaw),crack=.10*ease((t-.30)/.12)*(1-sat(p.open*3));
 for(const e of [1,-1]){
  gl.uniform4f(U('uHinge'),e*hinge[0],hinge[1],e*(swing[e]*p.open+crack),1);
  gl.frontFace(pose.flip>0?gl.CCW:gl.CW);draw(3,'front'+e);if(p.open>.004){draw(4,'back'+e);draw(5,'edge'+e);}gl.frontFace(gl.CCW);
 }
 none();gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(null);show(g,tw,th);
 return put(g,c,x0,y0,w,h,tw,th);
}
root.RVFaceGlass=Object.freeze({tears,eyes,hatch,plan,drops,water,fall,facing,swings,ready:()=>!!start(),warm,warming,state,live:()=>!!phone(),colors:Object.freeze(Object.keys(INKS))});
if(typeof module==='object'&&module.exports)module.exports=root.RVFaceGlass;
})(typeof window==='object'?window:globalThis);
