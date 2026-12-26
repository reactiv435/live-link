// Spell light on the graphics card. Same input as RVSpellParticles.draw and no
// input of its own: no camera, audio, storage, network or saved state. Every
// frame is a function of the picture it is given. If WebGL is missing, slow
// (software) or lost, draw() returns false and the 2D painter takes over.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellGL=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const W=360,H=640,MAXSEG=2400,real=Number.isFinite;
  const num=(v,d=0)=>real(v)?v:d,unit=(v,d=0)=>Math.max(0,Math.min(1,num(v,d)));
  const mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(a,b,x)=>{x=unit((x-a)/(b-a));return x*x*(3-2*x);};
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}

  const HEAD=`#version 300 es
precision highp float;precision highp sampler2D;
`;
  const NOISE=`uniform sampler2D uNoise;
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 u=(i.xy+vec2(37.,17.)*i.z)+f.xy;vec2 g=textureLod(uNoise,(u+.5)/256.,0.).yx;return mix(g.x,g.y,f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s/.9375;}
`;
  const QUAD=HEAD+`uniform vec4 uBox;uniform vec2 uStage;out vec2 vP;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vP=mix(uBox.xy,uBox.zw,c);gl_Position=vec4(vP.x/uStage.x*2.-1.,1.-vP.y/uStage.y*2.,0.,1.);}`;
  const SCREEN=HEAD+`out vec2 vUV;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=c;gl_Position=vec4(c*2.-1.,0.,1.);}`;

  // One flame volume for the charge, the throw and the explosion. uTail is
  // where the fire streams to: up while held, backward in flight.
  const FIRE=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt,uTail;uniform float uR,uStretch,uT,uSpeed,uK,uHeat,uBurst;uniform int uSteps;uniform vec4 uFace;float bare(vec2 p){return uFace.z<=0.?1.:smoothstep(.86,1.3,length((p-uFace.xy)/uFace.zw));}
`+NOISE+`
vec3 ramp(float h){h=clamp(h,0.,1.4);return vec3(1.6*smoothstep(.02,.5,h),1.32*pow(h,1.95),.5*pow(h,5.))*(.22+1.25*h);}
void main(){
 vec2 d=(vP-uAt)/uR;vec2 q=vec2(dot(d,uTail),dot(d,vec2(-uTail.y,uTail.x)));
 float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 sum=vec3(0.);float tr=1.;int N=uSteps;
 for(int i=0;i<N;i++){
  float z=(float(i)+jit)/float(N)*3.-1.5;vec3 p=vec3(q,z);
  float back=max(p.x,0.),along=back/uStretch;
  vec3 e=vec3(p.x>0.?p.x/uStretch:p.x,p.yz*(1.+.55*along));
  vec3 flow=vec3(p.x*mix(.78,1.3,uBurst)-uT*uSpeed,p.yz*mix(1.55,1.3,uBurst));
  float w=n3(flow*.9+vec3(0.,uT*.31,4.));
  float n=fbm(flow*1.75+vec3(w*1.9,w*1.3-uT*.23,uT*.37));n=clamp((n-.5)*1.45+.5,0.,1.);
  float shape=1.-length(e)+(n-.52)*(1.05+1.5*along+1.35*uBurst);
  float hole=uBurst*(1.-smoothstep(.15,.85,length(p)))*1.25;
  float den=smoothstep(.02,.52,shape-hole);
  if(den>.003){
   float heat=clamp(shape*.72+.2+(n-.5)*1.3-along*.26-.34*uBurst*length(p),0.,1.4)*uHeat;
   float a=1.-exp(-den*13./float(N));
   sum+=tr*a*ramp(heat);tr*=1.-a*.82;
   if(tr<.02)break;
  }
 }
 float r=length(d);sum+=vec3(1.2,.3,.03)*exp(-r*r*.6)*.09*uHeat;
 o=vec4(sum*uK,(1.-tr)*uK*.42)*bare(vP);
}`;
  // Plasma held in a fist: ridged filaments wrapped on a sphere.
  const PLASMA=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uT,uK,uHeat,uBurst;
`+NOISE+`
void main(){
 vec2 d=(vP-uAt)/uR;float r=length(d);vec3 c=vec3(0.);
 if(r<1.){
  float z=sqrt(1.-r*r);
  for(int s=0;s<2;s++){
   vec3 p=vec3(d,s==0?z:-z);float a=uT*(s==0?.9:-.6);p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
   vec3 w=vec3(n3(p*2.3+uT*.7),n3(p*2.3+7.-uT*.6),n3(p*2.3+13.));
   float f=abs(fbm(p*2.1+w*1.9+vec3(0.,uT*.4,0.))-.5)*2.;
   float line=pow(max(0.,1.-f*2.9),7.);
   c+=(vec3(.05,.16,.95)*pow(max(0.,1.-f*1.5),2.)*.5+vec3(1.,1.9,2.6)*line)*(s==0?1.:.38);
  }
  float edge=pow(1.-z,2.4);c+=vec3(.12,.3,1.5)*edge*.9;
 }
 float core=exp(-r*r*9.);c+=vec3(1.9,2.4,2.9)*core*core*(.75+.35*sin(uT*31.)*sin(uT*17.));
 c+=vec3(.06,.13,.8)*exp(-r*1.9)*.6;
 c*=mix(1.,smoothstep(1.7,.2,r),.5);
 o=vec4(c*uK*uHeat,0.);
}`;
  // The same held energy in any colour, for the newer powers.
  const ORB=[['vec3(.05,.16,.95)','uInk*.38'],['vec3(1.,1.9,2.6)','(uInk*.62+vec3(.55))'],['vec3(.12,.3,1.5)','uInk*.62'],
    ['vec3(1.9,2.4,2.9)','(uInk*.55+vec3(1.25))'],['vec3(.06,.13,.8)','uInk*.30'],['uHeat,uBurst;','uHeat,uBurst;uniform vec3 uInk;'],
    ['float edge=pow(1.-z,2.4);','c*=.55+.45*smoothstep(1.,.80,r);float edge=pow(1.-z,2.4)*smoothstep(1.,.955,r);'],
    [' c*=mix(1.,smoothstep(1.7,.2,r),.5);',` if(r>.72&&r<3.2){vec2 e=d/r;float n=fbm(vec3(e*1.9,r*1.15-uT*1.1))*.75+n3(vec3(e*5.2,r*2.6-uT*2.3))*.45;
  float reach=1.+1.55*pow(clamp(n,0.,1.),2.2);float lick=smoothstep(reach,.86,r)*smoothstep(.72,1.02,r);
  c+=uInk*lick*lick*(.75+1.5*n*n)+(uInk*.45+vec3(.5))*pow(lick,4.)*.55*n;}
 c*=mix(1.,smoothstep(2.6,.2,r),.5);`]]
    .reduce((src,[from,to])=>src.replace(from,to),PLASMA);
  // A cutting beam: a gold-white wire inside a ruby sheath that streams, two
  // strands wound round it, and bright knots that race to the target.
  const BEAM=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt,uTo;uniform float uR,uT,uK,uBeat;uniform vec3 uInk,uHot;
`+NOISE+`
void main(){
 vec2 ab=uTo-uAt;float L=max(length(ab),1.);vec2 x=ab/L,p=vP-uAt;float u=dot(p,x),v=dot(p,vec2(-x.y,x.x))/uR;
 float over=max(max(-u,u-L),0.)/uR;float q=length(vec2(v,over));if(q>9.)discard;
 float s=u/uR;float n=n3(vec3(s*.55-uT*16.,v*1.3,uT*2.)),m=n3(vec3(s*1.7-uT*27.,v*2.6+7.,uT*3.));
 float taper=.72+.28*smoothstep(0.,uR*7.,u)+.35*uBeat*exp(-pow(fract(s*.045-uT*1.9)*4.-2.,2.));
 float w=q/taper;
 float wire=exp(-w*w*5.5),sheath=exp(-pow(max(w-.34,0.)*1.55,1.4))*(.45+.95*n);
 float hel=0.;for(int i=0;i<2;i++){float a=s*.62-uT*19.+float(i)*3.1416;float y=sin(a)*1.55;float z=.5+.5*cos(a);hel+=exp(-pow((v-y)/.17,2.))*(.18+.82*z);}
 float knot=exp(-pow((fract(s*.052-uT*3.1)-.5)*9.,2.))*exp(-w*w*1.1);
 float spit=smoothstep(.70,.98,m)*exp(-q*.85);
 float ends=1.-smoothstep(0.,1.6,over);
 vec3 c=uHot*wire*2.2+uInk*sheath*1.05+(uInk*.75+uHot*.18)*hel*.85*step(over,.001)+uHot*knot*1.2+(uInk+uHot*.2)*spit*.55+uInk*exp(-q*.62)*.16;
 o=vec4(c*ends*uK,0.);}`;
  // A black hole with a tilted disc. The far side of the disc is bent up
  // over the shadow, the near side crosses in front of it. Red falls in on
  // one side and blue on the other, and both turn violet on the way.
  const HOLE=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uT,uK,uTilt,uBeat,uOpen;
`+NOISE+`
void main(){
 vec2 d=(vP-uAt)/uR;float cs=cos(uTilt),sn=sin(uTilt);d=vec2(d.x*cs+d.y*sn,-d.x*sn+d.y*cs);float r=length(d);
 vec2 q=vec2(d.x,d.y/.27);float rho=max(length(q),.001),ang=atan(q.y,q.x)+log(rho)*2.7-uT*1.5;
 vec3 sp=vec3(cos(ang),sin(ang),log(rho)*2.6+uT*.55);
 float n=fbm(sp*vec3(2.1,2.1,2.4)+3.),m=n3(sp*vec3(5.5,5.5,9.)+11.);
 float band=smoothstep(1.22,1.62,rho)*(1.-smoothstep(2.3,4.3+.5*uBeat,rho));
 float den=band*(.10+2.7*pow(clamp(n*.72+m*.42-.1,0.,1.),2.6));
 float side=d.x/max(rho,1.);float dop=pow(clamp(1.-.62*side,.3,1.7),1.6);
 vec3 hot=vec3(2.7,2.,3.3),mid=vec3(1.35,.22,2.9);
 vec3 fall=mix(vec3(3.1,.20,.42),vec3(.18,.62,3.3),smoothstep(-.35,.35,side));
 vec3 ink=mix(hot,mid,smoothstep(1.3,2.1,rho));ink=mix(ink,fall,smoothstep(2.05,3.5,rho)*.92);
 float shadow=1.-smoothstep(.96,1.03,r);float front=smoothstep(-.02,.05,d.y);
 vec3 disc=ink*den*dop*(1.15+1.1*uBeat);
 vec3 c=disc*mix(1.-shadow,1.,front);
 float a2=atan(d.y,d.x);float hn=.55+.9*fbm(vec3(cos(a2)*2.4,sin(a2)*2.4,uT*.9));
 float arc=exp(-pow((r-1.27)/.15,2.))*(.30+.95*smoothstep(.35,-.75,d.y))*hn;
 c+=mix(vec3(1.7,.5,3.),hot,.35)*arc*dop*(.8+.7*uBeat)*(1.-front*shadow);
 c+=vec3(2.9,2.3,3.4)*exp(-pow((r-1.045)/.028,2.))*(.8+.6*uBeat);
 float wave=1.55+2.5*(1.-uBeat);c+=vec3(1.1,.25,2.4)*exp(-pow((r-wave)/.10,2.))*uBeat*uBeat*.85*(.5+n);
 c+=vec3(.42,.08,.95)*exp(-r*1.05)*(1.-shadow)*(.55+.45*uBeat);
 float dark=shadow+(1.-shadow)*.62*exp(-pow(max(r-1.,0.)/.55,2.));
 o=vec4(c*uK*uOpen,clamp(dark+den*.22,0.,1.)*uK);}`;
  // Pressure ring and flash of a hit.
  const RING=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uT,uK,uHeat,uBurst;uniform vec3 uInk;uniform vec4 uFace;float bare(vec2 p){return uFace.z<=0.?1.:smoothstep(.86,1.3,length((p-uFace.xy)/uFace.zw));}
`+NOISE+`
void main(){vec2 d=vP-uAt;float r=length(d),a=atan(d.y,d.x);
 float n=n3(vec3(cos(a)*4.2+9.,sin(a)*4.2+9.,uT*2.));
 float R=uR*(.97+.06*n),w=max(.9,uR*.05*(1.-uBurst)+.5);
 float ring=exp(-pow((r-R)/w,2.))*smoothstep(.3,.85,n)*1.25+.1*exp(-pow(max(0.,R-r)/(uR*.24),1.3))*step(r,R);
 float flash=exp(-r*r/(uHeat*uHeat+.01));
 o=vec4(uInk*ring*uK*(1.-uBurst)+(uInk*.55+vec3(.35))*flash*uK*pow(max(0.,1.-uBurst*3.4),2.)*.8,0.)*bare(vP);}`;
  const SEG=HEAD+`layout(location=0) in vec4 aL;layout(location=1) in vec2 aW;uniform vec2 uStage;out vec2 vP;flat out vec4 vL;flat out vec2 vW;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 d=aL.zw-aL.xy;float l=max(length(d),.001);d/=l;vec2 n=vec2(-d.y,d.x);float m=aW.x*7.+2.;
 vP=mix(aL.xy,aL.zw,c.x*.5+.5)+d*c.x*m+n*c.y*m;vL=aL;vW=aW;gl_Position=vec4(vP.x/uStage.x*2.-1.,1.-vP.y/uStage.y*2.,0.,1.);}`;
  const ARC=HEAD+`in vec2 vP;flat in vec4 vL;flat in vec2 vW;out vec4 o;uniform vec3 uMid,uWide,uCore;
void main(){vec2 a=vP-vL.xy,b=vL.zw-vL.xy;float h=clamp(dot(a,b)/max(dot(b,b),1e-4),0.,1.);float d=length(a-b*h)/vW.x;
 float core=exp(-d*d*1.9),mid=exp(-d*1.05),wide=exp(-d*.42);
 o=vec4((uCore*core*core+uMid*mid+uWide*wide*.5)*vW.y*smoothstep(7.,4.5,d),0.);}`;
  // Embers and ions. Position is solved from the particle number and age.
  const MOTE=HEAD+`uniform vec2 uStage,uAt,uDir;uniform float uR,uT,uAge,uSeed,uSpan,uPower;uniform int uMode;uniform vec3 uHot,uCool;out vec2 vQ;out vec3 vC;out float vK;
float h(float n){return fract(sin(n*12.9898+uSeed*.071)*43758.5453);}
vec2 rot(vec2 v,float a){return vec2(v.x*cos(a)-v.y*sin(a),v.x*sin(a)+v.y*cos(a));}
vec3 solve(float id,float t){float a=h(id),b=h(id+91.7),c=h(id+233.1),e=h(id+517.3);
 vec2 wob=vec2(sin(t*(5.+6.*b)+a*40.),cos(t*(4.+7.*c)+b*40.));
 if(uMode==0){float u=fract(a*7.+t*(.5+.55*b));float ang=6.2832*c+u*(2.4+2.*b)+t*.4;float d=uR*mix(2.7+1.1*b,.7,u*u*(3.-2.*u));
  return vec3(uAt+vec2(cos(ang),sin(ang)*(.55+.45*e))*d+wob*1.2*(1.-u),sin(3.1416*u)*smoothstep(1.,.86,u));}
 if(uMode==1){float life=.24+.5*b,u=fract(a*13.+t/life),age=u*life;float d=uSpan*age;if(d>uPower)return vec3(-999.,-999.,0.);
  vec2 n=vec2(-uDir.y,uDir.x);float sp=(c-.5)*2.;return vec3(uAt-uDir*(d+uR*.4)+n*sp*(uR*.55+age*46.)+wob*3.*u+vec2(0.,-34.*age*age*2.),(1.-u)*(1.-u)*smoothstep(0.,.08,u));}
 if(uMode==2){float life=.2+.34*b;float u=t/life;if(u>=1.)return vec3(-999.,-999.,0.);float ang=6.2832*a;float sp=(50.+230.*c*c)*uSpan;float drag=(1.-exp(-t*5.2))/5.2;
  vec2 v=vec2(cos(ang),sin(ang))*sp+uDir*sp*.42*e;return vec3(uAt+v*drag+wob*2.4*u+vec2(0.,uPower*t*t),(1.-u*u)*smoothstep(0.,.03,t+.012));}
 float u=fract(a*5.+t*(.55+.6*b));return vec3(uAt+vec2((c-.5)*uR*1.7,-uR*(.3+u*(2.6+1.8*e)))+wob*uR*.13*(.3+u),(1.-u)*smoothstep(0.,.12,u)*.9);}
void main(){float id=float(gl_InstanceID)+1.;vec3 p=solve(id,uT),q=solve(id,uT-.021);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 vec2 v=p.xy-q.xy;float l=length(v);if(q.z<=0.||l>40.){v=vec2(0.);l=0.;}vec2 d=l>.02?v/l:vec2(1.,0.);
 float s=mix(.42,1.25,pow(h(id+7.7),3.))*(uMode==2?1.15:1.);float tw=.6+.4*sin(uT*(18.+30.*h(id+3.3))+id);
 vec2 at=p.xy-v*.5*step(.02,l)+d*c.x*(s*2.3+l*.62)+vec2(-d.y,d.x)*c.y*s*2.3;vQ=c;vK=p.z*tw*uAge;vC=mix(uCool,uHot,clamp(p.z*1.25,0.,1.));
 if(p.z<=0.)at=vec2(-99.);gl_Position=vec4(at.x/uStage.x*2.-1.,1.-at.y/uStage.y*2.,0.,1.);}`;
  const DOT=HEAD+`in vec2 vQ;in vec3 vC;in float vK;out vec4 o;void main(){float r=dot(vQ,vQ);if(r>1.)discard;float a=exp(-r*5.)-.0067;o=vec4(vC*a*vK,0.);}`;
  // The dragon's own drawing becomes a heat source. Fire is pulled out of its
  // outline along the flight, so it reads as living flame and keeps its face.
  const BEAST=HEAD+`in vec2 vP;out vec4 o;uniform sampler2D uArt;uniform vec4 uArtBox;uniform vec2 uTail;uniform float uT,uK;uniform int uSteps;
`+NOISE+`
vec3 ramp(float h){h=clamp(h,0.,1.4);return vec3(1.6*smoothstep(.02,.5,h),1.32*pow(h,1.95),.5*pow(h,5.))*(.22+1.25*h);}
vec4 art(vec2 p){vec2 u=(p-uArtBox.xy)/(uArtBox.zw-uArtBox.xy);if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec4(0.);return textureLod(uArt,u,0.);}
void main(){float lick=0.;vec2 side=vec2(-uTail.y,uTail.x);
 for(int i=0;i<uSteps;i++){float k=float(i)/float(uSteps-1),l=k*k*62.;vec2 p=vP-uTail*l;
  float n=fbm(vec3(vP*.052-uTail*uT*3.6,uT*.6+k*.4))-.5,m=n3(vec3(vP*.11-uTail*uT*6.,3.+uT))-.5;
  p+=side*(n*34.+m*9.)*k-vec2(0.,-1.)*l*.12;lick=max(lick,art(p).a*(1.-k)*(.35+1.9*smoothstep(.02,.4,k)*(.62+n)));}
 vec2 wob=vec2(n3(vec3(vP*.13,uT*4.))-.5,n3(vec3(vP*.13+9.,uT*4.))-.5)*1.7;
 vec4 a=art(vP+wob);vec3 raw=a.a>.001?a.rgb/a.a:vec3(0.);float lum=dot(raw,vec3(.35,.5,.15));
 float grain=fbm(vec3(vP*.09-uTail*uT*1.7,uT*.8));float cool=max(0.,raw.b-raw.r);
 vec3 body=mix(raw*raw*2.1,ramp(clamp(lum*1.25-.12+(grain-.5)*.55,0.,1.25)),.4)*(.7+.9*grain);body=mix(body,vec3(.25,1.6,2.)*(.4+lum),smoothstep(.1,.35,cool));
 vec3 c=ramp(lick*.95)*(1.-a.a)+body*a.a;o=vec4(c*uK,max(a.a*.97,lick*.3)*uK);}`;
  const DOWN=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uKnee;
void main(){vec4 s=textureLod(uTex,vUV,0.)*4.;s+=textureLod(uTex,vUV+uPx*vec2(1.,1.),0.);s+=textureLod(uTex,vUV+uPx*vec2(-1.,1.),0.);s+=textureLod(uTex,vUV+uPx*vec2(1.,-1.),0.);s+=textureLod(uTex,vUV-uPx,0.);s/=8.;
 if(uKnee>0.){float m=max(s.r,max(s.g,s.b));s.rgb*=smoothstep(uKnee*.3,uKnee*2.2,m);}o=vec4(min(s.rgb,vec3(24.)),0.);}`;
  const UP=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uGain;
void main(){vec3 s=vec3(0.);s+=textureLod(uTex,vUV+uPx*vec2(-1.,0.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(1.,0.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(0.,1.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(0.,-1.)*2.,0.).rgb;
 s+=2.*(textureLod(uTex,vUV+uPx,0.).rgb+textureLod(uTex,vUV-uPx,0.).rgb+textureLod(uTex,vUV+uPx*vec2(1.,-1.),0.).rgb+textureLod(uTex,vUV+uPx*vec2(-1.,1.),0.).rgb);o=vec4(s/12.*uGain,0.);}`;
  // Alpha covers the brightest channel, so the result is a valid picture on a
  // camera, a dark world and a light one.
  const FINISH=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex,uGlow;uniform float uBloom;
void main(){vec4 s=textureLod(uTex,vUV,0.);vec3 g=textureLod(uGlow,vUV,0.).rgb*uBloom;vec3 c=s.rgb+g;
 float peak=max(c.r,max(c.g,c.b));vec3 keep=c*(1.-exp(-peak*1.15))/max(peak,1e-4);vec3 film=1.-exp(-c*1.3);vec3 m=clamp(mix(keep,film,.82),0.,1.);
 float a=clamp(max(max(m.r,max(m.g,m.b)),s.a),0.,1.);o=vec4(m,a);if(a<.004)o=vec4(0.);}`;

  // The size of the picture and of its glow, for every step of spell-pace.js.
  // Whole sizes, so a step never lands between two pixels.
  const FULL={w:720,h:1280,glow:[[360,640],[180,320],[90,160],[45,80],[22,40]],gain:1},LIGHT={w:540,h:960,glow:[[180,320],[90,160],[45,80]],gain:1.3};
  const SIZE=[FULL,FULL,LIGHT];
  let kit=null,dead=false,allowSoftware=false,level=0,fixed=null,heard=false;
  const pace=root.RVSpellPace?.create?.()||null;
  function build(){
    if(typeof root.OffscreenCanvas!=='function')return null;
    const canvas=new root.OffscreenCanvas(FULL.w,FULL.h);
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!allowSoftware});
    if(!gl||!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))return null;
    const info=gl.getExtension('WEBGL_debug_renderer_info'),name=info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):'';
    if(!allowSoftware&&/swiftshader|llvmpipe|basic render/i.test(name))return null;
    canvas.addEventListener?.('webglcontextlost',e=>{e.preventDefault();kit=null;dead=true;});
    canvas.addEventListener?.('webglcontextrestored',()=>{dead=false;});
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;};
    const side=gl.getExtension('KHR_parallel_shader_compile'),waiting=[],all=[];
    if(!side)return null;
    function program(vs,fs){
      const p=gl.createProgram(),a=shader(gl.VERTEX_SHADER,vs),b=shader(gl.FRAGMENT_SHADER,fs),made={p,at:{}};all.push(made);
      gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
      waiting.push(()=>{
        if(!gl.getProgramParameter(p,side.COMPLETION_STATUS_KHR))return false;
        if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('spell light: '+(gl.getShaderInfoLog(a)||gl.getShaderInfoLog(b)||gl.getProgramInfoLog(p)));
        for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const u=gl.getActiveUniform(p,i);made.at[u.name]=[gl.getUniformLocation(p,u.name),u.type];}
        return true;
      });
      return made;
    }
    function surface(w,h){
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h);
      for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
      const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('spell light: surface');
      return {tex,fb,w,h};
    }
    // Two channels hold neighbouring depth slices, so one read gives 3D noise.
    const raw=new Float32Array(65536);for(let i=0;i<65536;i++)raw[i]=hash(i*7+3);
    const pair=new Float32Array(131072);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=y*256+x;pair[i*2]=raw[i];pair[i*2+1]=raw[((y-17)&255)*256+((x-37)&255)];}
    const noise=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,noise);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,256,256,0,gl.RG,gl.FLOAT,pair);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.REPEAT]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    const empty=gl.createVertexArray(),segs=gl.createVertexArray(),buf=gl.createBuffer(),data=new Float32Array(MAXSEG*6);
    gl.bindVertexArray(segs);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,24,0);gl.vertexAttribDivisor(0,1);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,24,16);gl.vertexAttribDivisor(1,1);
    const art=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,art);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    const drop=s=>{if(s){gl.deleteTexture(s.tex);gl.deleteFramebuffer(s.fb);}};
    const made={waiting,canvas,gl,name,noise,empty,segs,buf,data,art,surface,drop,size:null,main:null,chain:[],paper:null,
      fire:program(QUAD,FIRE),plasma:program(QUAD,PLASMA),orb:program(QUAD,ORB),hole:program(QUAD,HOLE),ring:program(QUAD,RING),beam:program(QUAD,BEAM),arc:program(SEG,ARC),mote:program(MOTE,DOT),beast:program(QUAD,BEAST),
      down:program(SCREEN,DOWN),up:program(SCREEN,UP),finish:program(SCREEN,FINISH)};
    // Smoke, body energy and the spell circle share this one context.
    root.RVSpellRite?.equip?.(made,{program,surface});
    fit(made,SIZE[level]);
    // The driver finishes a program on its first draw, and for the circle that
    // can take a second. So each is used once on a scrap, one at a time, while
    // the page is getting ready and nobody is casting.
    const scrap=surface(8,8);
    for(const prog of all){let used=false;waiting.push(()=>{if(used)return true;used=true;first(made,prog,scrap);return false;});}
    waiting.push(()=>{drop(scrap);return true;});
    return made;
  }
  function first(k,prog,scrap){
    const {gl}=k,values={uStage:[W,H],uBox:[0,0,W,H],uGrow:1};for(const name in prog.at)if(prog.at[name][1]===gl.SAMPLER_2D)values[name]=k.noise;
    gl.bindFramebuffer(gl.FRAMEBUFFER,scrap.fb);gl.viewport(0,0,scrap.w,scrap.h);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    use(k,prog,values);gl.bindVertexArray(k.segs);gl.bindBuffer(gl.ARRAY_BUFFER,k.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array([0,H/2,W,H/2,4,1]),0,6);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,1);
  }
  // New surfaces when the step changes. The old ones are given back first.
  function fit(k,size){
    if(k.size===size)return;k.drop(k.main);for(const s of k.chain)k.drop(s);
    k.size=size;k.canvas.width=size.w;k.canvas.height=size.h;k.main=k.surface(size.w,size.h);k.chain=size.glow.map(([w,h])=>k.surface(w,h));
  }
  function use(k,prog,values){
    const {gl}=k;gl.useProgram(prog.p);let slot=0;
    for(const name in values){
      const u=prog.at[name];if(!u)continue;const [loc,type]=u,v=values[name];
      if(type===gl.SAMPLER_2D){gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,v);gl.uniform1i(loc,slot++);}
      else if(type===gl.INT)gl.uniform1i(loc,v);
      else if(type===gl.FLOAT)gl.uniform1f(loc,v);
      else if(type===gl.FLOAT_VEC2)gl.uniform2f(loc,v[0],v[1]);
      else if(type===gl.FLOAT_VEC3)gl.uniform3f(loc,v[0],v[1],v[2]);
      else gl.uniform4f(loc,v[0],v[1],v[2],v[3]);
    }
  }
  function patch(k,prog,box,values){
    const {gl}=k,b=[Math.max(0,box[0]),Math.max(0,box[1]),Math.min(W,box[2]),Math.min(H,box[3])];
    if(b[2]<=b[0]||b[3]<=b[1])return;
    use(k,prog,{uNoise:k.noise,uSteps:prog===k.beast?18:22,uFace:[0,0,0,0],uStage:[W,H],uBox:b,...values});gl.bindVertexArray(k.empty);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  function motes(k,count,values){
    const {gl}=k;use(k,k.mote,{uStage:[W,H],...values});gl.bindVertexArray(k.empty);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
  }
  // Real channel growth: halve the span, push the middle aside, fork at a kink.
  function bolt(list,x0,y0,x1,y1,seed,width,light,rough,depth,forks){
    let pts=[[x0,y0],[x1,y1]],n=seed|0;
    const L=Math.hypot(x1-x0,y1-y0);if(L<.5)return;
    let amp=L*rough;
    for(let d=0;d<depth;d++){
      const next=[pts[0]];
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,o=(hash(++n*31+d)-.5)*2*amp,m=.5+(hash(n*17+5)-.5)*.3;
        next.push([a[0]+dx*m-dy/l*o,a[1]+dy*m+dx/l*o],b);
      }
      pts=next;amp*=.53;
    }
    const N=pts.length-1;
    for(let i=1;i<=N;i++){
      const u=i/N,taper=forks<0?1-u*.92:1;
      if(list.length<MAXSEG)list.push([pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1],width*taper,light*(forks<0?1-u*.7:1)]);
    }
    for(let f=0;f<forks;f++){
      const i=1+Math.floor((.08+.84*(f+hash(n+f*71))/forks)*(N-2)),p=pts[i],q=pts[Math.min(N,i+2)];
      const base=Math.atan2(q[1]-p[1],q[0]-p[0])+(hash(n+f*13)<.5?-1:1)*(.35+.6*hash(n+f*29)),l=Math.min(L*.42,14+68*hash(n+f*43));
      const ex=p[0]+Math.cos(base)*l,ey=p[1]+Math.sin(base)*l;
      bolt(list,p[0],p[1],ex,ey,n+f*977+11,width*.55,light*.6,.17,Math.max(2,depth-2),-1);
      if(hash(n+f*7)>.45)bolt(list,(p[0]+ex)/2,(p[1]+ey)/2,(p[0]+ex)/2+Math.cos(base+.8)*l*.4,(p[1]+ey)/2+Math.sin(base+.8)*l*.4,n+f*613+5,width*.36,light*.42,.2,2,-1);
    }
  }
  const BLUE=[[.1,.55,2],[.06,.06,.5]];
  // Light never crosses the eyes or the mouth: every piece of it that would is
  // left out, and it comes back softly at the edge of the face.
  function shy(list,o){
    const f=o.face;if(!(f?.faceW>0))return list;
    // Most pieces are nowhere near the face. They cost two comparisons.
    const cx=f.x,cy=f.eye+.1*f.faceH,ax=2/f.faceW,ay=1/(f.faceH*.55),bx=1.22/ax,by=1.22/ay;
    for(let n=0;n<list.length;n++){const s=list[n],x0=s[0]-cx,x1=s[2]-cx;if(x0>bx&&x1>bx||x0<-bx&&x1<-bx)continue;const y0=s[1]-cy,y1=s[3]-cy;if(y0>by&&y1>by||y0<-by&&y1<-by)continue;
      // The nearest point of the piece to the middle of the face.
      const X=x0*ax,Y=y0*ay,dx=x1*ax-X,dy=y1*ay-Y,l=dx*dx+dy*dy,u=l>0?Math.max(0,Math.min(1,-(X*dx+Y*dy)/l)):0,px=X+dx*u,py=Y+dy*u;s[5]*=smooth(.86,1.22,Math.sqrt(px*px+py*py));}
    return list;
  }
  // A ray with a point: broad and bright where it starts, nothing where it ends.
  function ray(list,x0,y0,x1,y1,w,light){const n=6;for(let i=0;i<n;i++){const u=i/n,v=(i+1)/n,m=(u+v)/2;if(list.length<MAXSEG)list.push([mix(x0,x1,u),mix(y0,y1,u),mix(x0,x1,v),mix(y0,y1,v),w*(1-m),light*(1-m)]);}}
  // A tongue of flame: it sways, curls upward and thins out to nothing.
  function lick(list,x,y,a,l,w,light,sway,lift){const n=8;let px=x,py=y;for(let i=0;i<n;i++){const v=(i+1)/n,m=(i+.5)/n,b=Math.sin(v*3.6+sway)*l*.11*v,c=Math.cos(a),q=Math.sin(a),nx=x+c*l*v-q*b,ny=y+q*l*v+c*b-lift*v*v;
    if(list.length<MAXSEG)list.push([px,py,nx,ny,w*Math.pow(1-m,1.15)*(.75+.9*m),light*(1-m)]);px=nx;py=ny;}}
  function strokes(k,list,ink=BLUE){
    if(!list.length)return;const {gl,data}=k;let i=0;for(const s of list)for(const v of s)data[i++]=v;
    use(k,k.arc,{uStage:[W,H],uMid:ink[0],uWide:ink[1],uCore:ink[2]||[3.2,3.6,4]});gl.bindVertexArray(k.segs);gl.bindBuffer(gl.ARRAY_BUFFER,k.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,i);
    gl.blendEquation(gl.MAX);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,list.length);gl.blendEquation(gl.FUNC_ADD);
  }
  const HOT=[2.8,1.7,.42],WARM=[1.7,.34,.02],ION=[1.9,2.6,3.2],COLD=[.12,.36,1.9];
  // Restrike about twenty times a second. Each stroke dims, the next is new.
  const strike=t=>{const q=t*21,i=Math.floor(q);return {i,glow:1.12-.5*(q-i)};};

  function hold(k,h,o){
    const q=unit(h.charge),r=(7.5+15*Math.pow(q,.8))*(h.merged?1.28:1)*(1+.05*o.beat+.03*o.bass),t=o.t+hash(num(h.seed))*40;
    const grow=smooth(0,.22,num(h.age,1)),K=o.k*(.25+.75*grow);
    if(o.fire){
      patch(k,k.fire,[h.x-r*3.1,h.y-r*5,h.x+r*3.1,h.y+r*2.6],{uAt:[h.x,h.y],uTail:[0,-1],uR:r*1.18,uStretch:1.9+.7*q,uT:t,uSpeed:1.7,uK:K,uHeat:.86+.22*q+.16*o.beat,uBurst:0});
      motes(k,Math.round(70+150*q),{uMode:3,uAt:[h.x,h.y],uDir:[0,-1],uR:r*1.05,uT:t,uAge:K,uSeed:num(h.seed),uSpan:0,uPower:0,uHot:HOT,uCool:WARM});
      motes(k,Math.round(40+130*q),{uMode:0,uAt:[h.x,h.y],uDir:[0,-1],uR:r,uT:t,uAge:K*.9,uSeed:num(h.seed)+3,uSpan:0,uPower:0,uHot:HOT,uCool:WARM});
    }else{
      patch(k,k.plasma,[h.x-r*3.4,h.y-r*3.4,h.x+r*3.4,h.y+r*3.4],{uAt:[h.x,h.y],uR:r*1.12,uT:t*1.6,uK:K,uHeat:.8+.3*q+.25*o.beat,uBurst:0});
      const list=[],s=strike(t),n=4+Math.round(7*q);
      for(let i=0;i<n;i++){
        const slot=Math.floor(t*(7+4*hash(i+3)))+i*97,a=hash(slot*13+i)*6.2832,b=a+(hash(slot+5)-.5)*1.5,l=r*(1.35+1.5*hash(slot+9)*q+.35*o.beat);
        bolt(list,h.x+Math.cos(a)*r*.3,h.y+Math.sin(a)*r*.3,h.x+Math.cos(b)*l,h.y+Math.sin(b)*l,slot*7+s.i,.5+.42*q,K*s.glow*(.45+.6*hash(slot+1)),.2,4,q>.6&&i%3===0?2:-1);
      }
      strokes(k,list);
      motes(k,Math.round(40+140*q),{uMode:0,uAt:[h.x,h.y],uDir:[0,-1],uR:r,uT:t*1.35,uAge:K,uSeed:num(h.seed),uSpan:0,uPower:0,uHot:ION,uCool:COLD});
    }
  }
  function fly(k,s,o){
    const p=unit(s.power,.5),age=Math.max(0,num(s.age)),dx=s.x-num(s.ox,s.x),dy=s.y-num(s.oy,s.y),L=Math.hypot(dx,dy);
    const a=L>1?Math.atan2(dy,dx):num(s.angle),dir=[Math.cos(a),Math.sin(a)],tail=[-dir[0],-dir[1]],K=o.k*unit(s.alpha,1),t=o.t+hash(num(s.seed))*40;
    if(K<=.003)return;
    if(!o.fire){
      // A bolt into the sky does not stop at the burst. It goes on to the top.
      const up=dir[1]<-.5&&s.y<126?(s.y+14)/-dir[1]:0,list=[],z=strike(t),ends=[num(s.ox,s.x),num(s.oy,s.y),s.x+dir[0]*up,s.y+dir[1]*up];
      bolt(list,...ends,num(s.seed)*13+z.i*101,1.15+1.25*p,K*z.glow*1.15,.085,7,Math.min(11,3+Math.round(L/42)));
      bolt(list,...ends,num(s.seed)*29+z.i*211+7,.55+.4*p,K*.72,.12,6,2);
      if(p>.5)bolt(list,...ends,num(s.seed)*41+z.i*307+3,.45+.3*p,K*.5,.16,6,1);
      strokes(k,list);
      for(const [x,y,r] of [[ends[0],ends[1],9+7*p],[s.x,s.y,12+13*p]])patch(k,k.plasma,[x-r*3.4,y-r*3.4,x+r*3.4,y+r*3.4],{uAt:[x,y],uR:r,uT:t*2,uK:K*z.glow,uHeat:.85,uBurst:0});
      motes(k,Math.round(60+120*p),{uMode:2,uAt:[s.x,s.y],uDir:tail,uR:6,uT:(age*1.7)%.42,uAge:K,uSeed:num(s.seed)+z.i,uSpan:.5+.4*p,uPower:60,uHot:ION,uCool:COLD});
      return;
    }
    const r=(9+11*p)*(1+.05*o.beat),speed=age>.01?Math.max(L/age,120):320;
    if(!s.dragon){
      const len=r*7.2,x1=s.x+tail[0]*len,y1=s.y+tail[1]*len,m=r*2.9;
      patch(k,k.fire,[Math.min(s.x,x1)-m,Math.min(s.y,y1)-m,Math.max(s.x,x1)+m,Math.max(s.y,y1)+m],{uAt:[s.x,s.y],uTail:tail,uR:r,uStretch:1.5+4*smooth(0,.16,age),uT:t,uSpeed:4.6,uK:K,uHeat:1.06+.12*o.beat,uBurst:0});
    }
    motes(k,Math.round(s.dragon?420:180+200*p),{uMode:1,uAt:[s.x,s.y],uDir:dir,uR:s.dragon?26:r,uT:t,uAge:K,uSeed:num(s.seed),uSpan:Math.min(speed,460),uPower:Math.max(8,L),uHot:HOT,uCool:WARM});
  }
  function hit(k,i,o){
    const age=num(i.age),u=unit(age/.52),p=unit(i.power,.5),K=o.k*(1-smooth(.36,.52,age)),a=num(i.angle),dir=[Math.cos(a),Math.sin(a)],t=o.t+hash(num(i.seed))*40;
    if(age<0||age>=.52||K<=.003)return;
    const R=(26+44*p)*(1-Math.pow(1-u,3));
    const wide=R*1.35+12;
    if(o.fire){
      const r=(16+22*p)*(.6+1.25*(1-Math.pow(1-u,2.4)));
      patch(k,k.fire,[i.x-r*3.1,i.y-r*4.2,i.x+r*3.1,i.y+r*3.1],{uAt:[i.x,i.y],uTail:[0,-1],uR:r,uStretch:1.02+.4*u,uT:t*1.2,uSpeed:.9,uK:K*(1-smooth(.45,1,u)*.75),uHeat:1.3-.78*u,uBurst:smooth(.1,.8,u)});
    }else{
      const list=[],z=strike(t),n=7+Math.round(7*p);
      for(let j=0;j<n;j++){const b=(j+hash(z.i*7+j)*.8)/n*6.2832,l=(16+46*p)*(.35+.65*Math.min(1,u*3))*(.5+.7*hash(z.i+j*5));
        bolt(list,i.x,i.y,i.x+Math.cos(b)*l,i.y+Math.sin(b)*l,z.i*19+j*53+num(i.seed),.55+.6*p,K*z.glow*(1-u*.75),.17,4,j%3===0?2:-1);}
      strokes(k,list);
      const r=(11+15*p)*(1-u*.55);patch(k,k.plasma,[i.x-r*3.4,i.y-r*3.4,i.x+r*3.4,i.y+r*3.4],{uAt:[i.x,i.y],uR:r,uT:t*2,uK:K*(1-u),uHeat:1.25,uBurst:0});
    }
    patch(k,k.ring,[i.x-wide-70,i.y-wide-70,i.x+wide+70,i.y+wide+70],{uAt:[i.x,i.y],uR:R,uT:t,uK:K,uHeat:20+16*p,uBurst:u,uInk:o.fire?[2.6,.95,.2]:[.5,1.4,3.6]});
    motes(k,Math.round(180+260*p),{uMode:2,uAt:[i.x,i.y],uDir:dir,uR:6,uT:age,uAge:K*1.15,uSeed:num(i.seed),uSpan:.75+.75*p,uPower:o.fire?95:30,uHot:o.fire?HOT:ION,uCool:o.fire?WARM:COLD});
  }
  // --- Orbs, Transform and Robot ---------------------------------------
  const TINT={red:[3.1,.24,.34],blue:[.16,.62,3.3],void:[1.5,.24,3.1],star:[3.1,.46,1.15],mech:[3.2,.36,.06]};
  const tone=(o,h)=>TINT[h?.side]||TINT[o.kind],pale=c=>c[0]>3&&c[2]<.2?[3.1,2.,.8]:c.map(v=>.9+v*.62);
  function orb(k,x,y,r,ink,o,K,heat,t){patch(k,k.orb,[x-r*3.6,y-r*3.6,x+r*3.6,y+r*3.6],{uAt:[x,y],uR:r,uT:t,uK:K,uHeat:heat,uBurst:0,uInk:ink});}
  function hold2(k,h,o){
    const q=unit(h.charge),ink=tone(o,h),r=(o.kind==='mech'?5+9*q:8.5+15*Math.pow(q,.8))*(h.merged?1.25:1)*(1+.09*o.beat+.05*o.bass),t=o.t+hash(num(h.seed))*40,K=o.k*(.25+.75*smooth(0,.22,num(h.age,1)));
    orb(k,h.x,h.y,r*1.12,ink,o,K,.85+.3*q+.35*o.beat,t*(h.side==='blue'?-1.3:1.3)+60);
    motes(k,Math.round(o.kind==='mech'?24+30*q:60+190*q),{uMode:0,uAt:[h.x,h.y],uDir:[0,-1],uR:r,uT:t*1.2,uAge:K,uSeed:num(h.seed),uSpan:0,uPower:0,uHot:pale(ink),uCool:ink});
    if(o.kind==='star')motes(k,Math.round(40+90*q),{uMode:3,uAt:[h.x,h.y],uDir:[0,-1],uR:r,uT:t,uAge:K,uSeed:num(h.seed)+9,uSpan:0,uPower:0,uHot:[3,2.7,1.5],uCool:[2.3,1.1,.2]});
    if(o.kind==='mech'){
      // One crisp sight: a thin whole ring and four marks that close in on it.
      const list=[],R=r*2.1,line=K*(.45+.5*q),shut=R*(1.75-.45*q);
      for(let j=0;j<36;j++){const a=j*.17453,b=a+.17453;list.push([h.x+Math.cos(a)*R,h.y+Math.sin(a)*R,h.x+Math.cos(b)*R,h.y+Math.sin(b)*R,.55,line]);}
      for(let j=0;j<4;j++){const a=j*1.5708+.7854+t*.8;list.push([h.x+Math.cos(a)*shut,h.y+Math.sin(a)*shut,h.x+Math.cos(a)*(shut+5+4*q),h.y+Math.sin(a)*(shut+5+4*q),1.1,K]);}
      strokes(k,list,[[2.8,.62,.08],[.42,.03,.01]]);
    }
    if(o.kind==='void'){
      const list=[],z=strike(t);for(let i=0;i<3+4*q;i++){const a=hash(z.i*3+i*17)*6.2832,l=r*(1.5+1.1*hash(z.i+i*5));bolt(list,h.x+Math.cos(a)*r*.5,h.y+Math.sin(a)*r*.5,h.x+Math.cos(a+.7)*l,h.y+Math.sin(a+.7)*l,z.i*7+i,.42+.3*q,K*z.glow*.7,.2,4,-1);}
      strokes(k,list,[ink,ink.map(v=>v*.16)]);
    }
  }
  // The two held orbs reach for each other before they touch.
  function pull(k,hands,o){
    if(o.kind!=='void'||hands.length!==2)return;
    const [a,b]=hands,L=Math.hypot(a.x-b.x,a.y-b.y),p=1-smooth(70,190,L);if(p<=.02)return;
    const list=[],z=strike(o.t);for(let i=0;i<3;i++)bolt(list,a.x,a.y,b.x,b.y,z.i*31+i*101,.6+.5*p,o.k*z.glow*p*.9,.17,6,1);
    strokes(k,list,[TINT.void,[.24,.04,.5]]);
    motes(k,Math.round(160*p),{uMode:0,uAt:[(a.x+b.x)/2,(a.y+b.y)/2],uDir:[0,-1],uR:L*.32,uT:o.t*1.5,uAge:o.k*p,uSeed:5,uSpan:0,uPower:0,uHot:[2.9,2,3.2],uCool:TINT.void});
  }
  function abyss(k,h,o){
    const born=smooth(0,.5,num(h.age,1)),end=smooth(0,.35,num(h.remain,1)),R=23*num(h.size,1)*(.12+.88*born)*(.25+.75*end)*(1+.10*o.beat+.05*o.bass),t=o.t+num(h.spin)*.3;
    const flash=1-smooth(0,.45,num(h.age,1)),hole=()=>patch(k,k.hole,[h.x-R*4.9,h.y-R*4.9,h.x+R*4.9,h.y+R*4.9],{uAt:[h.x,h.y],uR:R,uT:t,uK:o.k*end,uTilt:num(h.tilt),uBeat:o.beat,uOpen:.5+.5*born});
    if(o.dark){hole();return;}
    motes(k,430,{uMode:0,uAt:[h.x,h.y],uDir:[0,-1],uR:R*1.5,uT:t*.9,uAge:o.k*end,uSeed:num(h.seed),uSpan:0,uPower:0,uHot:[2.5,1.7,3.2],uCool:TINT.void});
    for(const [x,ink,seed] of [[-1,TINT.red,31],[1,TINT.blue,77]])motes(k,130,{uMode:0,uAt:[h.x+x*R*.5,h.y],uDir:[0,-1],uR:R*1.9,uT:t*.7,uAge:o.k*end,uSeed:num(h.seed)+seed,uSpan:0,uPower:0,uHot:pale(ink),uCool:ink});
    hole();
    const list=[],z=strike(t),near=o.palms||[];
    for(const p of near){const d=Math.hypot(p.x-h.x,p.y-h.y);if(d>30&&d<230)for(let i=0;i<2;i++)bolt(list,p.x,p.y,h.x+(p.x-h.x)/d*R*1.1,h.y+(p.y-h.y)/d*R*1.1,z.i*23+i*61+Math.round(p.x),.6+.3*o.beat,o.k*z.glow*(.55+.6*o.beat)*(1-d/250),.13,6,2);}
    for(let i=0;i<2+Math.round(6*o.beat);i++){const a=hash(z.i*11+i*7)*6.2832;bolt(list,h.x+Math.cos(a)*R*1.1,h.y+Math.sin(a)*R*1.1,h.x+Math.cos(a+.35)*R*(2.2+1.5*hash(z.i+i)),h.y+Math.sin(a+.35)*R*(2.2+1.5*hash(z.i+i)),z.i*17+i,.45+.4*o.beat,o.k*z.glow*(.3+.7*o.beat),.18,5,1);}
    strokes(k,list,[TINT.void,[.24,.04,.5]]);
    if(flash>.01)patch(k,k.ring,[h.x-160,h.y-160,h.x+160,h.y+160],{uAt:[h.x,h.y],uR:30+130*(1-flash),uT:t,uK:o.k,uHeat:44,uBurst:1-flash,uInk:[2.2,.7,3.6]});
  }
  function fly2(k,s,o){
    const p=unit(s.power,.5),age=Math.max(0,num(s.age)),ox=num(s.ox,s.x),oy=num(s.oy,s.y),dx=s.x-ox,dy=s.y-oy,L=Math.hypot(dx,dy),a=L>1?Math.atan2(dy,dx):num(s.angle),dir=[Math.cos(a),Math.sin(a)],K=o.k*unit(s.alpha,1),t=o.t+hash(num(s.seed))*40,ink=TINT[o.kind];
    if(K<=.003)return;
    if(o.kind==='mech'){
      const from=[[ox,oy,1],...(o.muzzles||[]).map(m=>[m.x,m.y,.82])],snap=1+.9*(1-smooth(0,.09,age));
      for(const [x,y,w] of from){
        const R=(1.9+2.*p)*w*snap,m=R*9;
        patch(k,k.beam,[Math.min(x,s.x)-m,Math.min(y,s.y)-m,Math.max(x,s.x)+m,Math.max(y,s.y)+m],{uAt:[x,y],uTo:[s.x,s.y],uR:R,uT:t+w*3,uK:K,uBeat:o.beat,uInk:[3.1,.13,.05],uHot:[3.2,2.1,.95]});
      }
      for(const [x,y,w] of from)orb(k,x,y,(6+5*p)*w*snap,ink,o,K,.95,t*2);
      motes(k,Math.round(34+40*p),{uMode:2,uAt:[s.x,s.y],uDir:[-dir[0],-dir[1]],uR:6,uT:(age*1.9)%.42,uAge:K,uSeed:num(s.seed),uSpan:.6+.5*p,uPower:80,uHot:[3.2,2.2,.8],uCool:[2.6,.30,.04]});return;
    }
    const r=(9+9*p)*(1+.08*o.beat);
    orb(k,s.x,s.y,r,ink,o,K,1.05+.2*o.beat,t*2.4);
    for(const [hot,cool,seed,n] of o.kind==='star'?[[[3,2.7,1.5],[2.4,1.2,.2],0,200],[pale(ink),ink,50,180]]:[[pale(ink),ink,0,200],[pale(TINT.red),TINT.red,40,90],[pale(TINT.blue),TINT.blue,80,90]])
      motes(k,Math.round(n*(.5+.6*p)),{uMode:1,uAt:[s.x,s.y],uDir:dir,uR:r*1.25,uT:t,uAge:K,uSeed:num(s.seed)+seed,uSpan:Math.min(460,age>.01?Math.max(L/age,140):320),uPower:Math.max(8,L),uHot:hot,uCool:cool});
  }
  function hit2(k,i,o){
    const age=num(i.age),u=unit(age/.52),p=unit(i.power,.5),K=o.k*(1-smooth(.36,.52,age)),t=o.t+hash(num(i.seed))*40,ink=TINT[o.kind],big=i.rip?2.1:1;
    if(age<0||age>=.52||K<=.003)return;
    const R=(28+46*p)*big*(1-Math.pow(1-u,3)),wide=R*1.35+80;
    if(i.rip){const q=1-smooth(0,.4,u);if(q>.01)patch(k,k.hole,[i.x-150,i.y-150,i.x+150,i.y+150],{uAt:[i.x,i.y],uR:30*q+1,uT:t*3,uK:K*q,uTilt:u*3,uBeat:1,uOpen:1});}
    else orb(k,i.x,i.y,(13+15*p)*(1-u*.5),ink,o,K*(1-u),1.35,t*2);
    patch(k,k.ring,[i.x-wide,i.y-wide,i.x+wide,i.y+wide],{uAt:[i.x,i.y],uR:R,uT:t,uK:K*1.1,uHeat:(20+16*p)*big,uBurst:u,uInk:ink.map(v=>v*1.1+.25)});
    if(big>1)patch(k,k.ring,[i.x-wide,i.y-wide,i.x+wide,i.y+wide],{uAt:[i.x,i.y],uR:R*.62,uT:t+9,uK:K,uHeat:4,uBurst:u,uInk:TINT.red});
    motes(k,Math.round((190+260*p)*big),{uMode:2,uAt:[i.x,i.y],uDir:[Math.cos(num(i.angle)),Math.sin(num(i.angle))],uR:6,uT:age,uAge:K*1.15,uSeed:num(i.seed),uSpan:(.8+.75*p)*big,uPower:o.kind==='mech'?120:20,uHot:o.kind==='star'?[3,2.7,1.5]:pale(ink),uCool:ink});
  }
  // --- the blast at the hand, the burst in the sky and what comes down ----
  const BLAZE=[[HOT,WARM]],STORM=[[ION,COLD]],hues=o=>o.fire?BLAZE:!o.kind?STORM:o.kind==='star'?[[[3,2.7,1.5],[2.4,1.2,.2]],[pale(TINT.star),TINT.star]]:
    o.kind==='void'?[[pale(TINT.red),TINT.red],[pale(TINT.blue),TINT.blue],[pale(TINT.void),TINT.void]]:[[[3.2,2.2,.8],[2.6,.30,.04]]];
  const rim=o=>o.fire?[2.6,.95,.2]:!o.kind?[.5,1.4,3.6]:TINT[o.kind].map(v=>v*1.1+.2);
  function blast(k,b,o){
    const u=unit(num(b.age)/num(b.life,.62)),p=unit(b.power,.5),out=1-Math.pow(1-u,3),K=o.k*(1-smooth(.35,1,u)),t=o.t+hash(num(b.seed))*40;if(K<=.003)return;
    for(const [r,w,q] of [[24+(92+70*p)*out,14+12*p,1],[12+(48+40*p)*out,5+5*p,.7]]){const m=r*1.35+90;
      patch(k,k.ring,[b.x-m,b.y-m,b.x+m,b.y+m],{uAt:[b.x,b.y],uR:r,uT:t*q,uK:K*q,uHeat:w,uBurst:u,uInk:rim(o)});}
  }
  // Every drop has its own start, place and fall, all worked out from its
  // number and the age of the burst. Nothing is kept between two pictures.
  // The beat makes the whole rain flare and fall wider.
  const place=(j,h2)=>180+(j%2?1:-1)*(62+112*h2),fallX=(b,tx,q)=>b.x+(tx-b.x)*(1-Math.exp(-2.1*q)),fallY=(b,h3,q)=>b.y-24*Math.sin(Math.min(1,q*1.6)*Math.PI)*h3+(74+60*h3)*q+92*q*q;
  // Where a falling piece is, for whoever stands under it.
  function drop(b,j,age){
    const n=num(b?.seed),q=num(age)-.18-1.45*hash(n*3+j*17);if(!(q>0)||!real(b.x)||!real(b.y)||j>=Math.round(22+16*unit(b.power,.5)))return null;
    return {x:fallX(b,place(j,hash(n*5+j*31)),q),y:fallY(b,hash(n*7+j*43),q)};
  }
  function sky(k,b,o){
    const age=num(b.age),life=num(b.life,3.4),p=unit(b.power,.5),n=num(b.seed),t=o.t+hash(n)*40,ink=hues(o),lean=level?1/(1+level):1;
    if(age<0||age>=life)return;
    const u=unit(age/.9),out=1-Math.pow(1-u,3),K=o.k*(1-smooth(.45,.9,age));
    if(K>.003){
      const R=(70+95*p)*out+8;
      for(let j=0;j<3;j++){const m=R*1.4+100,q=1-j*.27;patch(k,k.ring,[b.x-m,b.y-m,b.x+m,b.y+m],{uAt:[b.x,b.y],uR:R*q,uT:t+j*9,uK:K*(1-j*.22),uHeat:26-6*j+16*p,uBurst:u,uInk:rim(o)});}
      if(o.fire)for(let j=0;j<5;j++){const a=j*1.2566+hash(n+j)*.9,d=(18+44*p)*out,r=(24+16*p)*(.55+.8*out)*(.8+.4*hash(n+j*7)),x=b.x+Math.cos(a)*d,y=b.y+Math.sin(a)*d*.8;
        patch(k,k.fire,[x-r*3.1,y-r*4.2,x+r*3.1,y+r*3.1],{uAt:[x,y],uTail:[Math.cos(a)*.5,-.86],uR:r,uStretch:1.1+.5*u,uT:t*1.2+j*7,uSpeed:1.1,uK:K,uHeat:1.3-.7*u,uBurst:smooth(.25,1,u)});}
      else if(o.kind)orb(k,b.x,b.y,(24+22*p)*(1-u*.55),TINT[o.kind],o,K*(1-u*.6),1.35,t*2);
      ink.forEach(([hot,cool],j)=>motes(k,Math.round((420+380*p)*lean/ink.length),{uMode:2,uAt:[b.x,b.y],uDir:[0,-1],uR:9,uT:age*.62,uAge:K*1.2,uSeed:n+j*37,uSpan:2.1+1.1*p,uPower:60,uHot:hot,uCool:cool}));
    }
    // Lightning answers from the sky: new strokes on every beat.
    if(!o.fire&&!o.kind){
      const list=[],z=strike(t),dim=smooth(.1,.3,age)*(1-smooth(life-.7,life,age));
      for(let j=0;j<4;j++){const slot=Math.floor(age*3.1+j*.27)+j*131,part=(age*3.1+j*.27)%1,on=dim*Math.max(0,1-part*2.6)*(.7+.8*o.beat);if(on<.03)continue;
        const side=j%2?1:-1,x=180+side*(78+94*hash(slot+n)),y=430+170*hash(slot*3+n);
        bolt(list,x+side*(hash(slot+n+9)-.6)*60,-14,x,y,slot*17+z.i*3,.95+.8*p,o.k*z.glow*on,.13,7,5);
        patch(k,k.plasma,[x-46,y-46,x+46,y+46],{uAt:[x,y],uR:12+7*o.beat,uT:t*2,uK:o.k*on,uHeat:1,uBurst:0});}
      strokes(k,list);
    }
    const drops=Math.round((22+16*p)*lean),glow=1+.55*o.beat;
    for(let j=0;j<drops;j++){
      const h1=hash(n*3+j*17),h2=hash(n*5+j*31),h3=hash(n*7+j*43),start=.18+1.45*h1,q=age-start;if(q<=0)continue;
      // To both sides of the host. The face stays clear.
      const tx=place(j,h2),x=fallX(b,tx,q)+Math.sin(q*2.6+h3*6)*7*(1+o.beat),y=fallY(b,h3,q);
      if(y>650)continue;
      const vx=(tx-b.x)*2.1*Math.exp(-2.1*q),vy=74+184*q,v=Math.hypot(vx,vy),d=[vx/v,vy/v],r=(3.1+4.2*h2*(.5+.5*p))*glow,K2=o.k*smooth(0,.14,q)*(1-smooth(life-.55,life,age));if(K2<.01)continue;
      const [hot,cool]=ink[j%ink.length],len=r*7;
      if(o.fire)patch(k,k.fire,[Math.min(x,x-d[0]*len)-r*3,Math.min(y,y-d[1]*len)-r*3,Math.max(x,x-d[0]*len)+r*3,Math.max(y,y-d[1]*len)+r*3],{uAt:[x,y],uTail:[-d[0],-d[1]],uR:r,uStretch:4.4,uT:t+j*3,uSpeed:3.4,uK:K2,uHeat:1.05+.25*o.beat,uBurst:0});
      else if(o.kind)orb(k,x,y,r*.95,cool,o,K2,1+.4*o.beat,t*2+j);
      motes(k,Math.round(26*glow),{uMode:1,uAt:[x,y],uDir:d,uR:r*1.1,uT:t+j,uAge:K2,uSeed:n+j*13,uSpan:Math.min(v,300),uPower:Math.min(70,Math.max(8,v*q*.5)),uHot:hot,uCool:cool});
    }
  }
  // The approved dragon drawing is the heat source for its living flame.
  function beast(k,s,o){
    const art=root.RVFlameDragon;if(!art?.draw)return false;
    const X=230,Z=1.35,{gl}=k;
    if(!k.paper){const c=new root.OffscreenCanvas(X*2,X*2);k.paper={c,x:c.getContext('2d',{willReadFrequently:false})};}
    const x=k.paper.x;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,X*2,X*2);x.setTransform(2,0,0,2,X-s.x*2,X-s.y*2);x.globalAlpha=1;
    art.draw(x,{...s,t:o.t,beat:o.beat,reduced:false,alpha:1});
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,k.art);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,k.paper.c);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    const h=X/2*Z,a=num(s.angle),box=[s.x-h,s.y-h,s.x+h,s.y+h];
    gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    patch(k,k.beast,[box[0]-50,box[1]-50,box[2]+50,box[3]+50],{uArt:k.art,uArtBox:box,uTail:[-Math.cos(a),-Math.sin(a)],uT:o.t,uK:o.k*unit(s.alpha,1)});
    return true;
  }
  function finish(k,bloom){
    const {gl,main,chain,size}=k;gl.disable(gl.BLEND);gl.bindVertexArray(k.empty);
    let from=main;
    chain.forEach((s,i)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,s.fb);gl.viewport(0,0,s.w,s.h);use(k,k.down,{uTex:from.tex,uPx:[1/from.w,1/from.h],uKnee:i?0:.55});gl.drawArrays(gl.TRIANGLES,0,3);from=s;});
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    for(let i=chain.length-1;i>0;i--){const s=chain[i],d=chain[i-1];gl.bindFramebuffer(gl.FRAMEBUFFER,d.fb);gl.viewport(0,0,d.w,d.h);use(k,k.up,{uTex:s.tex,uPx:[.5/s.w,.5/s.h],uGain:.86});gl.drawArrays(gl.TRIANGLES,0,3);}
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,size.w,size.h);
    use(k,k.finish,{uTex:main.tex,uGlow:chain[0].tex,uBloom:bloom*size.gain});gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // Starts the compile or asks if it is done. Never waits for the driver.
  function warm(){
    if(dead)return false;
    try{
      if(!kit)kit=build();
      if(!kit||kit.gl.isContextLost()){kit=null;dead=true;return false;}
      while(kit.waiting.length){if(!kit.waiting[0]())return false;kit.waiting.shift();}
      listen();return true;
    }catch(e){root.console?.warn?.(String(e.message||e).slice(0,300));kit=null;dead=true;return false;}
  }
  // How often does this page get a picture while nobody casts? Asked once.
  function listen(){
    if(!pace||heard||typeof root.requestAnimationFrame!=='function')return;heard=true;
    const gaps=[];let last=0;
    const tick=now=>{if(last)gaps.push((now-last)/1000);last=now;if(gaps.length<48)root.requestAnimationFrame(tick);else pace.page(gaps);};
    root.requestAnimationFrame(tick);
  }
  // A clean picture at the size this computer keeps up with.
  function open(k){
    const {gl}=k;level=fixed??(pace?pace.frame((root.performance?.now?.()??NaN)/1000):0);fit(k,SIZE[level]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,k.main.fb);gl.viewport(0,0,k.size.w,k.size.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
  }
  function show(ctx,k,alpha){
    ctx.save();
    try{ctx.globalCompositeOperation='source-over';ctx.globalAlpha*=alpha;ctx.shadowColor='transparent';ctx.shadowBlur=0;if('filter' in ctx)ctx.filter='none';
      ctx.drawImage(k.canvas,0,0,k.size.w,k.size.h,0,0,W,H);}
    finally{ctx.restore();}
  }
  const light=k=>()=>k.gl.blendFuncSeparate(k.gl.ONE,k.gl.ONE,k.gl.ONE,k.gl.ONE_MINUS_SRC_ALPHA);
  // Lets spell-rite.js paint into the same light, then lays it on the stage.
  // What the hands hold and throw goes into the same picture, if it is given:
  // one glow and one copy for both. It is marked as painted.
  function layer(ctx,{alpha=1,bloom=.4,cast=null},paint){
    if(dead||!ctx||ctx.globalAlpha===0||!warm())return false;
    const k=kit;open(k);
    paint(k,{use,patch,over:light(k),level});
    const s=cast&&read(cast);if(s){scene(k,s,true);cast.painted=true;}
    finish(k,bloom);show(ctx,k,unit(alpha,1));
    return true;
  }
  // What a spell throws, checked. Nothing to paint is null.
  function read(opts){
    if(!opts||opts.reduced===true)return null;
    const fire=opts.element==='fire',kind=TINT[opts.element]&&opts.element!=='red'&&opts.element!=='blue'?opts.element:null;if(!fire&&!kind&&opts.element!=='lightning')return null;
    const ok=v=>v&&real(v.x)&&real(v.y),pick=l=>Array.isArray(l)?l.filter(ok).slice(0,4):[];
    const hands=pick(opts.hands),shots=pick(opts.shots),hits=pick(opts.impacts),bursts=pick(opts.bursts),hole=kind==='void'&&ok(opts.hole)?opts.hole:null,k0=unit(opts.alpha,1);
    const power=pick(opts.power?.hands).filter(q=>q.k>.02).slice(0,2),supers=pick(opts.power?.supers).slice(-2);
    if(!k0||!hole&&!hands.length&&!shots.length&&!hits.length&&!bursts.length&&!power.length&&!supers.length)return null;
    // Wrap long clocks. Shader sine and noise lose precision after hours.
    const o={fire,kind,palms:pick(opts.palms),muzzles:pick(opts.muzzles),t:((num(opts.t)%1200)+1200)%1200,beat:unit(opts.beat),bass:unit(opts.bass),k:1,face:ok(opts.face&&{x:opts.face.x,y:opts.face.eye})?opts.face:null};
    return {o,fire,kind,hands,shots,hits,bursts,hole,power,supers,k0};
  }
  // --- the supercharge -----------------------------------------------------
  // How much of a light may stand on the face: the eyes and the mouth stay clear.
  const off=(x,y,o)=>{const f=o.face;return f?.faceW>0?.22+.78*smooth(.55,1.25,Math.hypot((x-f.x)/(f.faceW*.5),(y-f.eye-.1*f.faceH)/(f.faceH*.6))):1;};
  const heart=(k,x,y,r,o,K,heat,t)=>{
    if(o.fire)patch(k,k.fire,[x-r*3.1,y-r*5,x+r*3.1,y+r*2.8],{uAt:[x,y],uTail:[0,-1],uR:r,uStretch:2,uT:t,uSpeed:1.9,uK:K,uHeat:heat,uBurst:0});
    else if(o.kind)orb(k,x,y,r,TINT[o.kind],o,K,heat,t*1.4);
    else patch(k,k.plasma,[x-r*3.4,y-r*3.4,x+r*3.4,y+r*3.4],{uAt:[x,y],uR:r,uT:t*1.7,uK:K,uHeat:heat,uBurst:0});
  };
  const ember=o=>o.fire?[[2.6,1.0,.16],[.55,.07,.01]]:!o.kind?BLUE:[TINT[o.kind],TINT[o.kind].map(v=>v*.16)];
  // A ring in perspective, drawn as short strokes so all of them are one draw.
  function orbit(list,x,y,R,flat,lean,a0,part,w,light){const n=30,c=Math.cos(lean),s=Math.sin(lean),at=a=>{const u=Math.cos(a)*R,v=Math.sin(a)*R*flat;return [x+u*c-v*s,y+u*s+v*c];};
    for(let i=0;i<n;i++){const u=i/n,p=at(a0+u*part*6.2832),q=at(a0+(i+1)/n*part*6.2832);if(list.length<MAXSEG)list.push([...p,...q,w*(.35+.65*u),light*(.15+.85*u*u)]);}}
  const EMBER=[3.4,2.0,.5],FLAME=[3.8,3.0,1.2];
  // The colour of each layer: deep, then the colour of the element, then white hot.
  const steps=o=>{const v=o.fire?[2.6,1.0,.16]:!o.kind?BLUE[0]:TINT[o.kind];if(o.fire)return [[[1.6,.5,.06],[.18,.05,.01],EMBER],[[2.6,.95,.12],[.5,.15,.02],EMBER],[[3.0,1.35,.2],[.95,.3,.03],FLAME]];return [[v.map(q=>q*.62),v.map(q=>q*.07)],[v.map(q=>q*1.05+.12),v.map(q=>q*.20)],[v.map(q=>q*.55+1.55),v.map(q=>q*.42)]];};
  // Three layers, each a shape and a size of its own, to be told apart on a phone.
  // 1: a small deep glow with one thin ring, no bigger than the hand.
  // 2: twice the size and in full colour, inside a wide cage of crossed rings.
  // 3: a white hot sun with a crown of rays, and light streams in from every edge.
  // A step up is a ring that leaves the hand, once.
  function surge(k,q,o){
    const one=smooth(.03,.12,q.k),two=smooth(.38,.46,q.k),three=smooth(.72,.80,q.k),both=q.pose==='both'?1.25:1,t=o.t,pulse=1+.13*o.beat+.05*o.bass,K=o.k*one,clear=off(q.x,q.y,o),z=strike(t),ink=steps(o),clean=o.kind==='mech';
    if(K<.01)return;
    const r=(10+6*Math.min(1,q.k/.38)+9*two+11*three)*both*pulse,list=[],hot=[];
    heart(k,q.x,q.y,r,o,K*clear*(.86+.14*two),(o.fire?.52:.74)+(o.fire?.38:.24)*two+.62*three+.3*o.beat,t);
    orbit(list,q.x,q.y,r*2.0,clean?1:.36,.3+t*.4,t*3.1,.8,.7+.5*two,K*(.65+.4*o.beat));
    if(two>0){
      const R=r*(1.2+1.55*two),turn=t*.9;
      for(let i=0;i<3;i++)orbit(list,q.x,q.y,R*(1+.10*i),clean?1:.34,turn+i*1.0472,(i%2?-1:1)*t*2.4+i*2.1,clean?.24:.92,1.7+.5*o.beat,K*two*(1+.5*o.beat));
      if(!clean)for(let i=0;i<5;i++){const a=hash(z.i*3+i*19)*6.2832,l=R*(1.05+.35*hash(z.i+i*7));bolt(hot,q.x+Math.cos(a)*r*.8,q.y+Math.sin(a)*r*.8,q.x+Math.cos(a+.4)*l,q.y+Math.sin(a+.4)*l,z.i*11+i*37,1.1,K*two*z.glow*.9,.2,4,i%2?1:-1);}
      else for(let i=0;i<4;i++){const a=i*1.5708+turn;hot.push([q.x+Math.cos(a)*R*1.12,q.y+Math.sin(a)*R*1.12,q.x+Math.cos(a)*R*1.42,q.y+Math.sin(a)*R*1.42,1.8,K*two]);}
    }
    // The step itself. It runs with the charge, so it happens once.
    for(const s of [two,three])if(s>.01&&s<.99&&!o.busy){const R=r*(1.5+4.5*s),m=R*1.2+8;patch(k,k.ring,[q.x-m,q.y-m,q.x+m,q.y+m],{uAt:[q.x,q.y],uR:R,uT:t,uK:K*1.5*Math.sin(s*3.1416),uHeat:4,uBurst:s*.5,uInk:rim(o),uFace:guard(o)});}
    if(three>0){
      // A crown: long and short rays in turn, each with a point.
      for(let i=0;i<22;i++){const a=i*.2856+t*.3,s=r*1.55,l=s+r*((i%2?.55:1.5)+.5*hash(i+7)+1.0*o.beat+.22*Math.sin(t*3+i*2.1)),c=Math.cos(a),n=Math.sin(a);if(o.fire)lick(hot,q.x+c*s*.8,q.y+n*s*.8,a,(l-s*.8)*1.15,i%2?3.0:4.4,K*three*1.1,t*7+i*1.9,r*(.5+.4*hash(i)));else ray(hot,q.x+c*s*.8,q.y+n*s*.8,q.x+c*l*1.1,q.y+n*l*1.1,i%2?1.3:1.9,K*three*1.15);}
      // Light from every edge of the picture runs into the hand.
      if(!o.busy&&(o.fire||o.kind))for(let i=0;i<(level?12:20);i++){const id=i*17+q.seed,v=t*(.7+.5*hash(id))+hash(id+3),u=v%1,a=hash(id+Math.floor(v)*31)*6.2832,far=330+(r*2.4-330)*u*u,x=q.x+Math.cos(a)*far,y=q.y+Math.sin(a)*far,l=30+54*u;
        if(o.fire)lick(hot,x,y,a,l,1+1.1*u,K*three*.8*Math.sin(u*3.1416),id+t*5,0);else ray(hot,x,y,x+Math.cos(a)*l,y+Math.sin(a)*l,.6+.7*u,K*three*.8*Math.sin(u*3.1416));}
      // Two thin bright circles close the sun in.
      if(!o.busy)for(let j=0;j<2;j++)orbit(hot,q.x,q.y,r*(3.05+.22*j+.25*o.beat),1,j*2+t*(j?-.8:.8),0,.86-.2*j,1.5-.5*j,K*three*(1-.35*j));
    }
    strokes(k,shy(list,o),two>0?ink[1]:ink[0]);if(hot.length)strokes(k,shy(hot,o),three>0?ink[2]:ink[1]);
    motes(k,Math.round((40+120*two+260*three)/(1+.8*level)),{uMode:0,uAt:[q.x,q.y],uDir:[0,-1],uR:o.fire||o.kind?r*(1.4+.9*two+.5*three):r*(1.1-.15*three),uT:t*1.2,uAge:K,uSeed:q.seed,uSpan:0,uPower:0,uHot:hues(o).at(-1)[0],uCool:hues(o).at(-1)[1]});
  }
  // The part of the face that big shapes leave free.
  const guard=o=>{const f=o.face;return f?.faceW>0?[f.x,f.eye+.1*f.faceH,f.faceW*.5,f.faceH*.55]:[0,0,0,0];};
  // Fire. The charge blows up into one ball of fire that fills most of the
  // picture for a moment, then burning pieces rain down on every side of the
  // host. The ball has no rings and fewer steps, so it costs less than they did.
  function inferno(k,s,o){
    const age=num(s.age),life=num(s.life,2.4),p=unit(s.k,.5),n=num(s.seed),t=o.t+hash(n)*40,face=guard(o);
    const grow=1-Math.pow(1-unit(age/.26),3),body=1-smooth(.26,.72,age),x=mix(s.x,180,.6*grow),y=mix(s.y,H*.52,.6*grow),list=[];
    if(body>.01){const R=16+(70+165*p)*grow;
      patch(k,k.fire,[x-R*1.5,y-R*2.2,x+R*1.5,y+R*1.5],{uAt:[x,y],uTail:[0,-1],uR:R,uStretch:1.45,uT:t*.9,uSpeed:1.2+1.6*p,uK:o.k*body*smooth(-.03,.04,age),uHeat:1.1-.35*smooth(.1,.6,age),uBurst:.75*smooth(.2,.7,age),uSteps:level?7:11,uFace:face});
      const m=R*1.75+8,u=unit(age/.8);if(age<.55)patch(k,k.ring,[s.x-m,s.y-m,s.x+m,s.y+m],{uAt:[s.x,s.y],uR:R*1.4,uT:t,uK:o.k*(1-smooth(.2,.55,age)),uHeat:8,uBurst:u,uInk:rim(o),uFace:face});
      const many=12+Math.round(10*p),dim=1-smooth(.18,.6,age);
      for(let j=0;j<many;j++){const a=(j+.7*hash(n+j))/many*6.2832,l=(40+125*p*(.55+.45*hash(n+j*5)))*grow;lick(list,x+Math.cos(a)*R*.55,y+Math.sin(a)*R*.55,a,l,3.2+2.4*p,o.k*dim,j*1.7+t*5,26);}
    }
    // The rain. Each piece has its own place, start and speed, and falls once.
    const N=Math.round((14+26*p)/(1+.5*level)),end=1-smooth(life*.86,life,age);let flames=0;
    for(let j=0;j<N&&end>.01;j++){const q=age-.2-.95*hash(n*3+j*17);if(q<=0)continue;
      const to=8+344*((j*.618+hash(n+j*7)*.2)%1),fx=mix(s.x,to,1-Math.exp(-5*q)),fy=Math.max(14,s.y-190-170*hash(n+j*43))-34*Math.sin(Math.min(1,q*2)*Math.PI)+70*q+430*q*q;
      if(fy>H+70)continue;const near=smooth(0,.12,q)*end*o.k,l=Math.min(fy-8,20+46*Math.min(1,q)+10*hash(j));
      lick(list,fx,fy,-1.5708+(s.x-to)*.0006,l,2.6+1.5*hash(j+3),near,j+t*6,0);
      // The nearest pieces are real little flames.
      if(j%5===0&&flames<(level?3:6)){flames++;const z=7+5*hash(j+9);patch(k,k.fire,[fx-z*2.6,fy-z*5.5,fx+z*2.6,fy+z*2],{uAt:[fx,fy],uTail:[0,-1],uR:z,uStretch:2.4,uT:t+j,uSpeed:2.2,uK:near,uHeat:1.1,uBurst:0,uSteps:10,uFace:face});}
    }
    if(list.length)strokes(k,shy(list,o),[[2.6,.95,.12],[.7,.2,.02],FLAME]);
    if(age<1)motes(k,Math.round((260+420*p)/(1+level)),{uMode:2,uAt:[x,y],uDir:[0,-1],uR:9,uT:age*.5,uAge:o.k*1.2*(1-smooth(.6,1,age)),uSeed:n,uSpan:2+2.2*p,uPower:190,uHot:HOT,uCool:WARM});
  }
  // The release. A full charge goes off in three waves and stands to the top of
  // the picture. One rise of light, then only falling: it never flickers.
  // Lightning. It strikes on both sides of the host and behind the head at once,
  // from the top of the picture to the ground, and jumps from the hand to every
  // edge. A bolt keeps its shape and only dims: nothing in it flickers. Then blue
  // sparks rain down. One ring, where three stood before, pays for the rest.
  function storm(k,s,o){
    const age=num(s.age),life=num(s.life,2.4),p=unit(s.k,.5),n=num(s.seed),t=o.t+hash(n)*40,big=smooth(.5,.8,p),list=[],f=o.face;
    // Behind the head: hair and crown are left free as well as the face.
    const back=f?.faceW>0?{...o,face:{...f,eye:f.eye-.42*f.faceH,faceW:f.faceW*1.5,faceH:f.faceH*1.75}}:o;
    const dim=o.k*(1-smooth(.2,.85,age)),q=1-smooth(.05,.5,age);
    if(q>.01)heart(k,s.x,s.y,(20+22*p)*(1+.6*smooth(0,.25,age)),o,o.k*q*off(s.x,s.y,o),1.25,t);
    if(age<.8){const g=1-Math.pow(1-unit(age/.5),3),x=mix(s.x,180,.6*g),y=mix(s.y,H*.55,.6*g),R=20+(90+200*p)*g,m=R*1.12+8;
      patch(k,k.ring,[x-m,y-m,x+m,y+m],{uAt:[x,y],uR:R,uT:t,uK:o.k*(1-smooth(.25,.8,age)),uHeat:12,uBurst:unit(age/.95),uInk:rim(o),uFace:guard(o)});}
    if(dim>.02){
      const go=smooth(-.02,.10,age);
      // [top, ground, how far down, width]
      if(big>0)for(const [j,[a,b,d,w]] of [[14,34,.97,2.6],[74,52,.82,1.8],[128,84,.9,2.1],[232,276,.9,2.1],[290,308,.82,1.8],[346,326,.97,2.6]].entries())
        bolt(list,a+10*(hash(n+j)-.5),-14,b+14*(hash(n+j*5)-.5),-14+(H*d+14)*go,n*7+j*83,w,dim*big,.075,level?5:6,level?2:3);
      const many=6+Math.round(5*p);
      for(let j=0;j<many;j++){const a=(j+.6*hash(n+j))/many*6.2832,l=(60+(170+90*hash(n+j*5))*p)*go;bolt(list,s.x,s.y,s.x+Math.cos(a)*l,s.y+Math.sin(a)*l,n*3+j*41,1.1+.9*p,dim*.9,.14,5,j%3===0?1:-1);}
      strokes(k,shy(list,back),ember(o));
    }
    // The rain: small sparks with a tail, each falls once.
    const N=Math.round((16+30*p)/(1+.5*level)),end=1-smooth(life*.84,life*.99,age),rain=[];
    for(let j=0;j<N&&end>.01;j++){const u=age-.25-.95*hash(n*3+j*17);if(u<=0)continue;
      const to=6+348*((j*.618+hash(n+j*7)*.2)%1),x=mix(s.x,to,1-Math.exp(-6*u)),y=Math.max(14,s.y-210-170*hash(n+j*43))+60*u+430*u*u;if(y>H+40)continue;
      const l=Math.min(y-6,14+34*Math.min(1,u)),g=smooth(0,.12,u)*end*o.k,w=1.5+1.1*hash(j+3);ray(rain,x,y,x+(s.x-to)*.03,y-l,w,g);
      // Every third one spits a short fork.
      if(j%3===0)bolt(rain,x,y,x+(hash(j)<.5?-1:1)*(9+8*hash(j+1)),y+5-10*hash(j+2),n+j*29,w*.5,g*.85,.25,2,-1);
    }
    if(rain.length)strokes(k,shy(rain,o),ember(o));
    if(age<1)hues(o).forEach(([hot,cool],j,all)=>motes(k,Math.round((240+380*p)/all.length/(1+level)),{uMode:2,uAt:[s.x,s.y],uDir:[0,-1],uR:9,uT:age*.5,uAge:o.k*1.2*(1-smooth(.6,1,age)),uSeed:n+j*37,uSpan:1.8+2.2*p,uPower:190,uHot:hot,uCool:cool}));
  }
  function supernova(k,s,o){
    const age=num(s.age),life=num(s.life,1.6),p=unit(s.k,.5),n=num(s.seed);if(age<0||age>=life)return;
    if(o.fire){inferno(k,s,o);return;}if(!o.kind){storm(k,s,o);return;}
    const t=o.t+hash(n)*40,fade=o.k*(1-smooth(life*.45,life,age)),clear=off(s.x,s.y,o),big=smooth(.66,.80,p),list=[],z=strike(t);
    const q=1-smooth(0,.55,age);if(q>.01)heart(k,s.x,s.y,(20+30*p)*(1+.9*smooth(0,.3,age)),o,fade*q*clear,1.35,t);
    for(let j=0;j<(level?1:p>=.72?3:2);j++){const a=age-j*.16,u=unit(a/(life*.72));if(a<=0||u>=1)continue;const R=(80+215*p)*(1-Math.pow(1-u,3))*(1-.12*j)+8,m=Math.max(R*1.2+8,2*(24+24*p));
      patch(k,k.ring,[s.x-m,s.y-m,s.x+m,s.y+m],{uAt:[s.x,s.y],uR:R,uT:t+j*9,uK:fade*(1-j*.2)*(1-u*.6),uHeat:13+12*p-4*j,uBurst:u,uInk:j===1&&o.kind==='void'?TINT.red:rim(o),uFace:guard(o)});}
    const out=1-Math.pow(1-unit(age/.5),3),dim=1-smooth(.12,.75,age);
    if(dim>.02){const many=10+Math.round(10*p),keep=!!o.kind;
      for(let j=0;j<many;j++){const a=(j+.7*hash(n+j))/many*6.2832,l=(60+210*p*(.55+.45*hash(n+j*5)))*out,x=s.x+Math.cos(a)*l,y=s.y+Math.sin(a)*l,w=.9+1.1*p;
        if(keep)ray(list,s.x+Math.cos(a)*l*.3,s.y+Math.sin(a)*l*.3,x,y,w*1.35,fade*dim);else bolt(list,s.x,s.y,x,y,z.i*13+j*41+n,w,fade*dim*z.glow*.8,.14,5,p>.6&&j%3===0?1:-1);}
      // Lightning strikes up to the very top. Bolts are its own; the other
      // spells send up a beam that thins out.
      if(big>0)for(let j=-1;j<2;j++)if(o.kind)ray(list,s.x+j*9,s.y,s.x+j*46,-40,3.2-1.2*Math.abs(j),fade*dim*big*1.3);
        else bolt(list,s.x+j*9,s.y,s.x+j*46,-14,n*7+j*83+z.i*17,2.0-.6*Math.abs(j),fade*dim*big,.075,6,3);
      strokes(k,shy(list,o),ember(o));}
    hues(o).forEach(([hot,cool],j,all)=>motes(k,Math.round((320+620*p)/all.length/(1+level)),{uMode:2,uAt:[s.x,s.y],uDir:[0,-1],uR:9,uT:age*.62,uAge:fade*1.2,uSeed:n+j*37,uSpan:1.5+2.2*p,uPower:70,uHot:hot,uCool:cool}));
  }
  function scene(k,{o,fire,kind,hands,shots,hits,bursts,hole,power,supers},shared){
    const {gl}=k,over=light(k);
    over();for(const b of bursts)(b.kind==='sky'?sky:blast)(k,b,o);
    for(const i of hits)(kind?hit2:hit)(k,i,o);
    // Nothing of the smoke and light behind it may shine through a black hole.
    if(hole&&shared){gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_ALPHA);abyss(k,hole,{...o,dark:true});over();}
    if(hole)abyss(k,hole,o);
    for(const s of shots){if(num(s.age)<0)continue;(kind?fly2:fly)(k,s,o);if(fire&&s.dragon){beast(k,s,o);over();}}
    // From the second layer on the gathered power is the light in that hand. It
    // is not painted twice, and it rests while an explosion fills the picture.
    for(const h of hands)if(!power.some(q=>q.k>=.46&&Math.hypot(q.x-h.x,q.y-h.y)<60))(kind?hold2:hold)(k,h,o);
    if(kind)pull(k,hands,o);for(const q of power)surge(k,q,{...o,busy:supers.some(s=>num(s.age)<.6)});for(const s of supers)supernova(k,s,o);
  }
  function draw(ctx,opts){
    if(dead||!ctx||ctx.globalAlpha===0)return false;
    const s=read(opts);if(!s||!warm())return false;
    const k=kit;open(k);scene(k,s,false);
    finish(k,.4+.12*s.o.beat);show(ctx,k,s.k0);
    return true;
  }
  // A fixed step for pictures and measurements. null hands it back.
  function quality(n){fixed=real(n)?Math.max(0,Math.min(SIZE.length-1,Math.round(n))):null;}
  return Object.freeze({draw,layer,warm,quality,drop,status:()=>({ready:!!kit&&!kit.waiting.length,off:dead,renderer:kit?.name||'',level}),software(v){allowSoftware=v===true;dead=false;}});
});
