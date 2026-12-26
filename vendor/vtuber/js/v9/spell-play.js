// Paints the two spells the performer plays with: Ribbons and Space.
// It gets one finished picture of where everything is and turns it into light
// and cloth. No camera, audio, storage, network or saved state of its own.
// The graphics card does the work. Without one a plainer 2D version is drawn.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellPlay=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const W=360,H=640,LEVELS=5,CUT=64,STARS=190,real=Number.isFinite;
  const {min,max,hypot,sin,cos,abs,floor,PI}=Math;
  const num=(v,d=0)=>real(v)?v:d,unit=(v,d=0)=>max(0,min(1,num(v,d)));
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

  // --- cloth --------------------------------------------------------------
  // Every point knows its place along and across the band, the direction of
  // the band on screen and how far the cloth is turned out of the picture.
  const BAND=HEAD+`layout(location=0) in vec4 aP;layout(location=1) in vec4 aT;uniform vec2 uStage,uShift;uniform float uGrow,uPix;
out vec2 vS;out vec3 vT;out vec2 vP;void main(){vec2 n=vec2(-aT.y,aT.x);vec2 p=aP.xy+uShift+n*aP.w*max(aT.w*uGrow,1.1*uPix);
 vS=vec2(aP.z,aP.w);vT=aT.xyz;vP=p;gl_Position=vec4(p.x/uStage.x*2.-1.,1.-p.y/uStage.y*2.,0.,1.);}`;
  const SHADE=HEAD+`in vec2 vS;in vec3 vT;in vec2 vP;out vec4 o;uniform float uK;
void main(){float v=1.-vS.y*vS.y;o=vec4(0.,0.,0.,v*v*.42*uK*smoothstep(0.,.10,vS.x)*smoothstep(1.,.86,vS.x));}`;
  const SATIN=HEAD+`in vec2 vS;in vec3 vT;in vec2 vP;out vec4 o;uniform vec3 uDeep,uLight,uHem;uniform float uK,uT,uSeed,uWave,uBeat,uLen;
`+NOISE+`
void main(){
 float s=vS.x,v=vS.y,phi=vT.z;vec2 t=normalize(vT.xy);vec3 T=vec3(t,0.),A=vec3(-t.y,t.x,0.);
 // The cloth cups a little across its width, so it never shades flat.
 float c=phi+v*.62;vec3 N=-A*sin(c)+vec3(0.,0.,1.)*cos(c);float side=sign(cos(phi));N*=side;
 float puck=n3(vec3(s*uLen*.055,v*1.7,uSeed))-.5;N=normalize(N+T*puck*.55+A*(n3(vec3(s*uLen*.028,v*.8,uSeed+7.))-.5)*.5);
 vec3 L=normalize(vec3(-.46,-.62,.64)),V=vec3(0.,0.,1.),Hv=normalize(L+V);
 float d=dot(N,L),wrap=clamp(d*.6+.4,0.,1.);
 // Threads run along the band: satin shines in a bar across its bends.
 float th=dot(normalize(T+N*puck*.35),Hv),bar=pow(sqrt(max(0.,1.-th*th)),26.)*smoothstep(-.1,.75,d);
 float hot=pow(max(dot(N,Hv),0.),54.),rim=pow(1.-abs(N.z),3.);
 // Where the band is only a few pixels wide its finest threads become an even
 // tone. Drawn on, they would turn into dots on a small picture.
 float px=fwidth(v),wide=.5*max(0.,px-.06),fine=clamp(1.5-px*10.,0.,1.);
 float thread=.93+.07*fine*sin(v*46.+puck*6.);
 vec3 deep=side>0.?uDeep:uHem*.40,light=side>0.?uLight:uHem*1.08;
 vec3 col=deep*(.16+1.06*wrap*wrap)*thread;
 col+=light*(bar*.62+rim*.16)+mix(light,vec3(1.,.97,.92),.7)*hot*.72;
 // A rolled gold edge with fine twisted thread.
 float e=abs(v),hem=smoothstep(.80-wide,.865+wide,e);float twist=.72+.28*fine*sin(s*uLen*1.35+v*9.);float roll=(1.-abs(e-.925)/(.085+wide))*.085/(.085+wide);
 col=mix(col,uHem*(.34+.95*max(roll,0.)*twist*(.45+.75*wrap))+vec3(1.,.93,.78)*pow(max(roll,0.),5.)*hot*.9,hem);
 // The kick runs down the cloth as light inside the weave.
 float w=exp(-pow((s-uWave)*7.5,2.))*uBeat;col+=(light*.75+vec3(.30,.18,.10))*w*(1.-e*.55);
 float a=smoothstep(1.,1.-max(.10,1.4*px),e)*smoothstep(0.,.02,s);
 // The cut end is a clean swallowtail.
 float end=1.-.055*(1.-e);a*=smoothstep(end+.004,end-.012,s);
 // Loose silk comes apart along its own threads.
 if(uK<1.){float n=fbm(vec3(s*uLen*.06,v*2.4,uSeed*3.));float q=smoothstep(uK*1.25-.02,uK*1.25-.16,n);col+=vec3(2.4,1.1,.3)*smoothstep(.16,.0,abs(n-uK*1.25+.09))*(1.-uK);a*=q;}
 o=vec4(col*a,a);}`;

  // --- the universe -------------------------------------------------------
  // A crystal ball with a galaxy turning in it, inside two engraved rings.
  const WORLD=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt,uLean;uniform float uR,uT,uSpin,uRich,uK,uBeat,uCall;
`+NOISE+`
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 spark(vec3 d,float n,float keep){vec2 g=vec2(atan(d.z,d.x)*n*.318,d.y*n*.62);vec2 i=floor(g),f=fract(g)-.5;float r=h2(i);if(r<keep)return vec3(0.);
 vec2 j=vec2(h2(i+3.),h2(i+9.))-.5;float q=length(f-j*.6);float tw=.6+.4*sin(uT*(2.+5.*h2(i+5.))+r*40.);return mix(vec3(1.,.86,.62),vec3(.78,.90,1.),h2(i+17.))*exp(-q*q*170.)*tw*(.5+2.*h2(i+1.));}
void ring(vec2 p,vec3 n,float R,float w,float seed,inout vec4 back,inout vec4 front){
 float nz=abs(n.z)<.05?(n.z<0.?-.05:.05):n.z;float z=-dot(p,n.xy)/nz;vec3 q=vec3(p,z);float rho=length(q);
 float slope=length(vec2(p.x-z*n.x/nz,p.y-z*n.y/nz))/max(rho,.001);float px=1.6/uR*max(slope,.35);
 float cov=smoothstep(w+px,w-px,abs(rho-R));if(cov<=.001)return;
 vec3 e=q/rho,u=normalize(cross(n,vec3(.3,.9,.2))),v=cross(n,u);float a=atan(dot(e,v),dot(e,u));float x=(rho-R)/w;
 vec3 N=normalize(n*sign(n.z)*(1.-.55*x*x)+e*x*1.05);vec3 L=normalize(vec3(-.5,-.62,.62));
 float d=max(dot(N,L),0.),sp=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),34.);
 float turn=a*6.3662+seed;float tick=smoothstep(.10,.05,abs(fract(turn*2.)-.5))*step(abs(x),.46);float major=smoothstep(.055,.02,abs(fract(turn*.5)-.5))*step(abs(x),.80);
 float lip=smoothstep(.62,.72,abs(x))*smoothstep(1.,.9,abs(x));
 vec3 c=vec3(.62,.36,.11)*(.16+.95*d)+vec3(1.,.72,.34)*lip*(.25+.6*d)+vec3(1.25,1.05,.72)*sp*.95+vec3(.42,.20,.06)*pow(max(-e.y,0.),2.)*.5;
 c*=1.-.72*max(tick,major);c+=vec3(1.5,.22,.12)*max(tick,major)*(.10+.75*uBeat+.35*uRich);
 // Light from the core falls on the inner edge.
 c+=vec3(1.1,.34,.16)*smoothstep(.4,-1.,x)*(.10+.22*uRich+.3*uBeat);
 vec4 s=vec4(c*cov,cov);if(z>0.)front=s+front*(1.-s.a);else back=s+back*(1.-s.a);}
void main(){
 vec2 p=(vP-uAt)/uR;float r=length(p);vec4 back=vec4(0.),front=vec4(0.);
 float open=smoothstep(.2,1.,uK);
 mat3 A=rz(.42+.10*sin(uT*.5))*rx(1.16+.10*sin(uT*.41)+uLean.y*.5),B=rz(-.62-uLean.x*.6)*rx(-1.02+.22*sin(uT*.33));
 ring(p,A*vec3(0.,0.,1.),1.36+.04*uBeat,.062,uT*.9,back,front);
 ring(p,B*vec3(0.,0.,1.),1.60+.05*uBeat,.046,-uT*.7,back,front);
 vec4 ball=vec4(0.);
 if(r<1.03){
  float zz=sqrt(max(0.,1.-r*r));vec3 col=vec3(0.);float tr=1.;
  mat3 D=rx(1.02+uLean.y*.35+.08*sin(uT*.6))*rz(.34+uLean.x*.4);
  // Depth behind the galaxy: gas and two layers of stars.
  vec3 far=normalize(vec3(p*1.25,-zz-.3));float ca=cos(uT*.05),sa=sin(uT*.05);far.xz=mat2(ca,-sa,sa,ca)*far.xz;
  float gas=fbm(far*2.1+vec3(uT*.03,3.,uSpin*.06));float dust=fbm(far*4.6+9.);
  col+=mix(vec3(.050,.008,.016),vec3(.52,.050,.085),pow(clamp(gas*1.5-.42,0.,1.),1.6))*(.65+.7*uRich);
  col+=vec3(.10,.17,.30)*pow(clamp(dust*1.7-.72,0.,1.),2.)*.75;
  col+=spark(far,34.,.80)+spark(far.yxz+.7,58.,.72)*.6;
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 gold=vec3(1.75,1.05,.46),ruby=vec3(1.35,.13,.17);
  for(int i=0;i<16;i++){
   float z=mix(-zz,zz,(float(i)+jit)/16.);vec3 q=vec3(p,z)*D;q/=.93;float rho=length(q.xy),flat_=q.z;
   float an=atan(q.y,q.x)-2.55*log(rho+.10)-uSpin;float n=n3(vec3(q.xy*7.5,uT*.12+3.)),m=n3(vec3(q.xy*16.,7.));
   float arm=pow(.5+.5*cos(an*2.+(n-.5)*1.4),2.6);float thick=.055+.05*exp(-rho*5.);
   float disc=exp(-flat_*flat_/(thick*thick))*smoothstep(1.,.55,rho);
   float den=disc*(arm*(.35+1.4*n)+.10)*exp(-rho*1.15);
   float lane=smoothstep(.50,.70,m)*arm*disc*.7;
   vec3 ink=mix(gold,ruby,smoothstep(.08,.52,rho));ink=mix(ink,vec3(.95,1.05,1.3),smoothstep(.66,.9,n)*arm*.75);
   float core=exp(-dot(q,q)*34.);
   col+=tr*(ink*den*(.62+.5*uRich)+vec3(2.1,1.55,.9)*core*(.33+.24*uBeat+.12*uRich));tr*=1.-clamp(den*.10+lane*.16,0.,.7);
  }
  // Polished crystal: a bright edge, a window light and its echo below.
  float edge=pow(1.-zz,3.2);vec3 N=vec3(p,zz);
  col+=vec3(.95,.30,.26)*edge*.62+vec3(1.1,1.02,.95)*pow(1.-zz,9.)*.55;
  float win=smoothstep(.30,.16,length((p-vec2(-.40,-.50))*mat2(.86,.5,-.5,.86)*vec2(.75,1.5)));col+=vec3(.92,.95,1.)*win*.34;
  col+=vec3(1.,.50,.34)*smoothstep(.10,.0,abs(length(p-vec2(-.05,-.08))-.84))*smoothstep(.25,.95,p.y*.8+p.x*.45)*.42;
  float a=smoothstep(1.012,.985,r);ball=vec4(col*a,a*.965);
 }
 // The light it throws on what is near.
 float halo=exp(-max(r-1.,0.)*2.7)*smoothstep(.9,1.05,r);vec3 aura=vec3(.85,.13,.10)*halo*(.26+.24*uRich+.42*uBeat);
 aura+=vec3(1.2,.75,.3)*exp(-pow((r-1.9+.5*uCall)*4.,2.))*uCall*.22;
 vec4 c=vec4(aura,halo*.24);
 c=back+c*(1.-back.a);c=ball+c*(1.-ball.a);c=front+c*(1.-front.a);
 o=c*open;}`;

  // Fire that starts a universe, and the one that ends it. A real volume, at
  // half size. uKind 0 is the bang, 1 the burst.
  const CLOUD=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uT,uU,uK,uKind;
`+NOISE+`
void main(){vec2 d=(vP-uAt)/uR;float r0=length(d);if(r0>1.7){o=vec4(0.);return;}
 float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 sum=vec3(0.);float tr=1.;
 float shell=mix(.10,.98,smoothstep(0.,.55,uU));float wide=mix(.34,.30,uU);
 for(int i=0;i<18;i++){float z=(float(i)+jit)/18.*2.6-1.3;vec3 p=vec3(d,z);float r=length(p);vec3 e=p/max(r,.01);
  float n=fbm(e*2.3+vec3(0.,0.,r*1.3-uU*1.1)+uT*.02),f=fbm(p*3.1+vec3(uT*.05,n*2.2,5.));
  // Rays are pulled out of the cloud, longer where the noise is thin.
  float reach=shell*(.70+.75*n);float vein=1.-abs(2.*n3(p*4.3+vec3(n*3.,uT*.07,1.))-1.);float den=exp(-pow((r-reach)/wide,2.))*smoothstep(.40+.30*uU,.74+.12*uU,f*.72+vein*.30);den+=exp(-r*r*9.)*(1.-smoothstep(0.,.35,uU))*1.4;
  if(den>.01){float heat=clamp(1.18-uU*1.35+(f-.5)*2.1+(vein-.6)*.75-(r-reach)*1.3,0.,1.5);
   vec3 hot=vec3(2.5,1.75,1.05),mid=vec3(1.35,.13,.15),low=vec3(.34,.012,.045),ash=vec3(.030,.008,.016);
   vec3 c=mix(ash,low,smoothstep(0.,.3,heat));c=mix(c,mid,smoothstep(.3,.80,heat));c=mix(c,vec3(1.9,.80,.28),smoothstep(.80,1.05,heat));c=mix(c,hot,smoothstep(1.14,1.5,heat));c=mix(c,vec3(.42,.60,1.)*(.35+heat*.5),smoothstep(.60,.86,n)*smoothstep(.95,.4,heat)*.42);
   if(uKind>.5)c=mix(c,vec3(.55,.75,1.25)*heat,smoothstep(.62,.86,n)*.55);
   float a=1.-exp(-den*.46);sum+=tr*a*c;tr*=1.-a*.86;if(tr<.03)break;}
 }
 float fade=1.-smoothstep(.55,1.,uU);o=vec4(sum*fade*uK,(1.-tr)*fade*uK*.86);}`;
  // The thin front of the blast, leaning in space, with light bent along it.
  const FRONT=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uT,uU,uK,uTilt,uFlat;
`+NOISE+`
void main(){vec2 d=vP-uAt;float c=cos(uTilt),s=sin(uTilt);d=vec2(d.x*c+d.y*s,(-d.x*s+d.y*c)/uFlat);float r=length(d),a=atan(d.y,d.x);
 float n=fbm(vec3(cos(a)*3.1,sin(a)*3.1,uT*.6)),m=n3(vec3(cos(a)*26.,sin(a)*26.,uT*2.));
 float R=uR*(.95+.10*n),w=mix(1.9,.6,uU)+uR*.007;float line=exp(-pow((r-R)/w,2.));float skirt=exp(-max(R-r,0.)/(uR*.17))*step(r,R);
 float torn=smoothstep(.30+.28*uU,.62+.20*uU,n);vec3 col=vec3(2.6,1.75,.95)*line*(.25+1.3*m)*torn+vec3(1.25,.22,.10)*skirt*(.20+.65*n*m);
 float near=mix(.42,1.,smoothstep(-.5,.7,d.y/uR));o=vec4(col*near*uK*pow(1.-uU,2.1),0.);}`;
  const GLOW=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uAt;uniform float uR,uK;uniform vec3 uInk;
void main(){float r=length(vP-uAt)/uR;if(r>1.)discard;float a=pow(1.-r,2.6);o=vec4(uInk*a*uK,0.);}`;
  // Cut stones and gold stars, each one lit as a solid thing as it tumbles.
  const GEM=HEAD+`layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;uniform vec2 uStage;out vec2 vQ;flat out vec4 vB;flat out vec2 vD;flat out float vR;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float sp=length(aA.zw);vec2 d=sp>1.?aA.zw/sp:vec2(0.,1.);float tail=clamp(sp*.030,0.,15.)*step(1.5,aB.z)+0.;
 float m=aB.x*2.6;vec2 p=aA.xy+d*(c.x*(m+tail*.5)-tail*.5)+vec2(-d.y,d.x)*c.y*m;vQ=p-aA.xy;vB=aB;vD=d;vR=tail;gl_Position=vec4(p.x/uStage.x*2.-1.,1.-p.y/uStage.y*2.,0.,1.);}`;
  const CUTS=HEAD+`in vec2 vQ;flat in vec4 vB;flat in vec2 vD;flat in float vR;out vec4 o;uniform float uT,uBeat;
float star(vec2 p,float n,float m){float an=3.14159/n,en=3.14159/m;vec2 acs=vec2(cos(an),sin(an)),ecs=vec2(cos(en),sin(en));float bn=mod(atan(p.x,p.y),2.*an)-an;p=length(p)*vec2(cos(bn),abs(sin(bn)));p-=acs;p+=ecs*clamp(-dot(p,ecs),0.,acs.y/ecs.y);return length(p)*sign(p.x);}
void main(){float R=vB.x,ro=vB.y;int kind=int(vB.z+.5);float lit=fract(vB.w)*1.25,k=floor(vB.w)/100.;
 float ca=cos(ro),sa=sin(ro);vec2 q=mat2(ca,-sa,sa,ca)*vQ/R;float px=.55/R;vec3 L=normalize(vec3(-.5,-.62,.62));vec4 c=vec4(0.);float r=length(vQ)/R;
 float flip=ro*1.7;
 if(kind==0){ // an octahedral ruby or clear crystal
  vec2 e=q*vec2(1.28,.92);float man=abs(e.x)+abs(e.y);float a=smoothstep(1.+px,1.-px,man);if(a>0.){
   vec3 N=normalize(vec3(sign(e.x)*1.05,sign(e.y)*.85,.78));float cy=cos(flip),sy=sin(flip);N.xz=mat2(cy,-sy,sy,cy)*N.xz;N.z=abs(N.z);
   float table=smoothstep(.44+px,.44-px,man);N=normalize(mix(N,vec3(.15*sin(flip),-.12,1.),table));
   float d=max(dot(N,L),0.),s=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),22.);bool ice=vB.x>7.9;
   vec3 deep=ice?vec3(.13,.17,.24):vec3(.44,.012,.040),lite=ice?vec3(.95,1.02,1.12):vec3(1.28,.10,.14);
   vec3 col=deep*(.35+.65*(1.-man))+lite*d*.85+vec3(1.3,1.12,1.)*s*1.1;col+=lite*.5*smoothstep(.10,.0,abs(man-.44))+vec3(1.,.72,.40)*smoothstep(.12,.0,abs(man-.94))*.55;
   c=vec4(col*a,a);}
 }else if(kind==1){ // a solid gold star with raised arms
  vec2 e=q;e.x/=max(.28,abs(cos(flip)));float sd=star(e,5.,3.1);float a=smoothstep(px,-px,sd);if(a>0.){
   float an=atan(e.x,e.y),b=mod(an,1.25664)-.62832;float s0=b>0.?1.:-1.;float base=an-b+s0*.31;vec3 N=normalize(vec3(sin(base)*.75,cos(base)*.75,.86));
   float d=max(dot(N,L),0.),s=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),16.);
   vec3 col=vec3(.56,.30,.075)*(.35+1.1*d)+vec3(1.35,.98,.46)*s*.95+vec3(1.,.74,.32)*smoothstep(-.16,.0,sd)*.42;c=vec4(col*a,a);}
 }else{ // a spark, stretched by its own speed
  float al=dot(vQ,vD),ac=dot(vQ,vec2(-vD.y,vD.x));float back=al<0.?-al/(R*.55+vR):al/(R*.55);float g=exp(-pow(ac/(R*.34),2.)-back*back*2.4);c=vec4(vec3(2.1,1.35,.62)*g,g*.35);}
 // A four point glint when a face catches the light.
 float glint=pow(max(0.,sin(uT*2.1+ro*3.)),18.)*.9+lit*.9+uBeat*.28;vec2 z=vQ/R;float cross_=exp(-abs(z.x)*5.5-abs(z.y)*1.15)+exp(-abs(z.y)*5.5-abs(z.x)*1.15);
 vec3 add=vec3(1.35,1.05,.72)*cross_*glint*.62*smoothstep(2.5,1.4,r)+(kind==0?vec3(.9,.10,.09):vec3(.95,.52,.16))*exp(-r*1.7)*(.13+.5*lit)*smoothstep(2.5,1.2,r);
 o=vec4(c.rgb*(1.+lit*.9)+add,c.a)*k;}`;
  // Layered fireworks: fine gold everywhere and arcs of embers that twinkle out. Each particle is solved from its number and its age.
  const RAIN=HEAD+`uniform vec2 uStage,uAt;uniform float uAge,uSeed,uK;uniform int uLayer;out vec2 vQ;out vec3 vC;out float vK;flat out float vSoft;
float h(float n){return fract(sin(n*12.9898+uSeed*.071)*43758.5453);}
vec3 solve(float id,float t){float a=h(id),b=h(id+91.7),c=h(id+233.1),e=h(id+517.3);
 if(uLayer==0){ // fine gold, everywhere at once
  float life=.8+1.1*b,u=t/life;if(u>=1.)return vec3(-999.,-999.,0.);float an=6.2832*a,z=e*2.-1.,q=sqrt(1.-z*z);float v=430.*pow(c,.45),g=(1.-exp(-t*3.1))/3.1;
  return vec3(uAt+vec2(cos(an),sin(an))*q*v*g+vec2(sin(t*3.+a*30.)*4.,46.*t*t),(1.-u)*(1.-u));}
 if(uLayer==1){ // willows: a few arcs, each drawn by many embers
  float arm=mod(id,26.),w=floor(id/26.)/30.*(1.-.55*min(1.,t/1.4));float an=6.2832*(arm+.7*h(arm*3.1))/26.,v=250.+210.*h(arm*7.7);float s=max(0.,t-w*.42);float life=1.9+.7*h(arm);float u=t/life;if(u>=1.||t<w*.42)return vec3(-999.,-999.,0.);
  float g=(1.-exp(-s*2.35))/2.35;return vec3(uAt+vec2(cos(an),sin(an)*.92)*v*g+vec2(0.,64.*s*s)+vec2(h(id*1.7)-.5,h(id*2.9)-.5)*(3.+w*15.)*min(1.,s),(1.-w)*(1.-u)*(1.-u)*(.25+.75*step(.45,fract(h(id*5.1)+t*(3.+5.*h(id*6.3))))));}
 // close to the lens: slow, large and soft
 float life=1.5+1.4*b,u=t/life;if(u>=1.)return vec3(-999.,-999.,0.);float an=6.2832*a,v=330.*(.35+c),g=(1.-exp(-t*1.9))/1.9;
 return vec3(uAt+vec2(cos(an),sin(an))*v*g+vec2(0.,30.*t*t),sin(3.1416*min(1.,u*1.05))*(1.-u));}
void main(){float id=float(gl_InstanceID)+1.;vec3 p=solve(id,uAge),q=solve(id,max(0.,uAge-.026));vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 v=p.xy-q.xy;float l=length(v);if(q.z<=0.||l>60.){v=vec2(0.);l=0.;}
 vec2 d=l>.02?v/l:vec2(1.,0.);float s=uLayer==2?mix(5.,15.,h(id+7.7)):uLayer==1?1.75:mix(.7,1.9,pow(h(id+7.7),3.));vec2 at=p.xy-v*.5+d*c.x*(s*1.6+l*.6)+vec2(-d.y,d.x)*c.y*s*1.6;
 vQ=c;vK=p.z*uK;vSoft=uLayer==2?1.:0.;float w=h(id+3.3);vC=uLayer==0?mix(vec3(1.9,1.05,.34),vec3(2.2,1.85,1.35),w):uLayer==1?mix(vec3(2.1,.30,.10),vec3(2.4,1.35,.5),p.z):(w<.5?vec3(.62,.07,.06):vec3(.60,.33,.12));
 if(p.z<=0.)at=vec2(-99.);gl_Position=vec4(at.x/uStage.x*2.-1.,1.-at.y/uStage.y*2.,0.,1.);}`;
  const DOT=HEAD+`in vec2 vQ;in vec3 vC;in float vK;flat in float vSoft;out vec4 o;void main(){float r=dot(vQ,vQ);if(r>1.)discard;float a=vSoft>.5?smoothstep(1.,.72,r)*(.42+.58*smoothstep(.35,.95,r)):exp(-r*4.6)-.01;o=vec4(vC*a*vK,0.);}`;
  const DOWN=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uKnee;
void main(){vec4 s=textureLod(uTex,vUV,0.)*4.;s+=textureLod(uTex,vUV+uPx*vec2(1.,1.),0.);s+=textureLod(uTex,vUV+uPx*vec2(-1.,1.),0.);s+=textureLod(uTex,vUV+uPx*vec2(1.,-1.),0.);s+=textureLod(uTex,vUV-uPx,0.);s/=8.;
 if(uKnee>0.){float m=max(s.r,max(s.g,s.b));s.rgb*=smoothstep(uKnee*.6,uKnee*2.2,m);}o=vec4(min(s.rgb,vec3(16.)),0.);}`;
  const UP=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uGain;
void main(){vec3 s=vec3(0.);s+=textureLod(uTex,vUV+uPx*vec2(-1.,0.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(1.,0.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(0.,1.)*2.,0.).rgb+textureLod(uTex,vUV+uPx*vec2(0.,-1.)*2.,0.).rgb;
 s+=2.*(textureLod(uTex,vUV+uPx,0.).rgb+textureLod(uTex,vUV-uPx,0.).rgb+textureLod(uTex,vUV+uPx*vec2(1.,-1.),0.).rgb+textureLod(uTex,vUV+uPx*vec2(-1.,1.),0.).rgb);o=vec4(s/12.*uGain,0.);}`;
  // Nine looks at the half-size gas take out the grain of its few steps.
  const SMOOTH=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform vec4 uFace;uniform vec2 uTurn;uniform float uGuard;void main(){vec4 s=vec4(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)s+=textureLod(uTex,vUV+vec2(x,y)*uPx,0.);o=s/9.;
 if(uGuard>0.){vec2 p=vec2(vUV.x*360.,(1.-vUV.y)*640.)-uFace.xy;p=vec2(p.x*uTurn.x+p.y*uTurn.y,-p.x*uTurn.y+p.y*uTurn.x)/uFace.zw;o*=1.-uGuard*smoothstep(1.2,.6,length(p));}}`;
  // Solid things keep their own colour, light only ever adds. Eyes and mouth
  // stay readable: whatever crosses them is thinned out softly.
  const FINISH=HEAD+`in vec2 vUV;out vec4 o;uniform sampler2D uTex,uGlow;uniform float uBloom;uniform vec4 uFace;uniform vec2 uTurn;uniform float uGuard;
void main(){vec4 s=textureLod(uTex,vUV,0.);vec3 g=textureLod(uGlow,vUV,0.).rgb*uBloom;vec3 c=s.rgb+g;
 float peak=max(c.r,max(c.g,c.b));vec3 keep=c*(1.-exp(-peak*1.45))/max(peak,1e-4),film=1.-exp(-c*1.45);vec3 m=clamp(mix(keep,film,.55),0.,1.);
 float a=clamp(max(max(m.r,max(m.g,m.b)),s.a),0.,1.);vec4 r=vec4(m,a);
 if(uGuard>0.){vec2 p=vec2(vUV.x*360.,(1.-vUV.y)*640.)-uFace.xy;p=vec2(p.x*uTurn.x+p.y*uTurn.y,-p.x*uTurn.y+p.y*uTurn.x)/uFace.zw;r*=1.-uGuard*smoothstep(1.12,.72,length(p));}
 o=r.a<.004?vec4(0.):r;}`;

  let kit=null,dead=false,allowSoftware=false;
  // --- weaker graphics cards ------------------------------------------------
  // The same spell on a smaller picture, never a slower show. The card's own
  // clock decides, read a few pictures later so the page never waits for it.
  // Without that clock only a page that really crawls counts. After a whole
  // cast with room to spare the next one is tried one step finer.
  const SIZES=[2,1.5,1],LIMIT=5.5,CRAWL=.05;
  const plan={space:{size:0,peak:0,full:false},ribbons:{size:0,peak:0,full:false}};
  let last=-1,who='',cost=0;
  const middle=a=>a.slice().sort((p,q)=>p-q)[a.length>>1],finer=(ms,i)=>ms*(SIZES[i-1]/SIZES[i])**2;
  function resize(k,to){
    const {gl}=k,s=SIZES[to];
    for(const q of k.asked)gl.deleteQuery(q);k.asked=[];k.taken=[];k.pace=[];
    if(k.size===to)return;
    for(const [q,d] of [['main',1],['half',2]]){gl.deleteFramebuffer(k[q].fb);gl.deleteTexture(k[q].tex);k[q]=k.surface(W*s/d,H*s/d);}
    k.canvas.width=W*s;k.canvas.height=H*s;k.size=to;
  }
  function clocked(k,paint){
    const {gl,clock}=k,q=clock&&k.asked.length<4&&k.turn++%3===0?gl.createQuery():null;
    if(q)gl.beginQuery(clock.TIME_ELAPSED_EXT,q);
    try{paint();}finally{if(q){gl.endQuery(clock.TIME_ELAPSED_EXT);k.asked.push(q);}}
  }
  // The oldest answer of the card in ms, or null while there is none.
  function answer(k){
    const {gl,clock,asked}=k;if(!asked.length||!gl.getQueryParameter(asked[0],gl.QUERY_RESULT_AVAILABLE))return null;
    const q=asked.shift(),ms=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q);
    return gl.getParameter(clock.GPU_DISJOINT_EXT)?null:ms;
  }
  function heed(k,kind,t,full){
    const p=plan[kind],gap=t-last;last=t;
    if(kind!==who||!(gap>=0&&gap<3)){
      who=kind;if(p.size&&p.full&&p.peak&&finer(p.peak,p.size)<LIMIT*.8)p.size--;
      p.peak=0;p.full=false;resize(k,p.size);
    }else{
      const ms=answer(k),{taken,pace}=k;let slow=false;
      if(ms!==null&&taken.push(ms)>=9){cost=middle(taken);taken.shift();p.peak=max(p.peak,cost);slow=cost>LIMIT;}
      if(!k.clock){if(pace.push(gap)>40)pace.shift();slow=pace.length===40&&middle(pace)>CRAWL;}
      if(slow&&p.size<SIZES.length-1){p.peak=0;resize(k,++p.size);}
    }
    p.full||=full;
  }
  function build(){
    if(typeof root.OffscreenCanvas!=='function')return null;
    const S=SIZES[0],canvas=new root.OffscreenCanvas(W*S,H*S);
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!allowSoftware});
    if(!gl||!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))return null;
    const info=gl.getExtension('WEBGL_debug_renderer_info'),name=info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):'';
    if(!allowSoftware&&/swiftshader|llvmpipe|basic render/i.test(name))return null;
    canvas.addEventListener?.('webglcontextlost',e=>{e.preventDefault();kit=null;dead=true;});
    canvas.addEventListener?.('webglcontextrestored',()=>{dead=false;});
    const side=gl.getExtension('KHR_parallel_shader_compile'),waiting=[];if(!side)return null;
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;};
    function program(vs,fs){
      const p=gl.createProgram(),a=shader(gl.VERTEX_SHADER,vs),b=shader(gl.FRAGMENT_SHADER,fs),made={p,at:{}};
      gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
      waiting.push(()=>{
        if(!gl.getProgramParameter(p,side.COMPLETION_STATUS_KHR))return false;
        if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('spell play: '+(gl.getShaderInfoLog(a)||gl.getShaderInfoLog(b)||gl.getProgramInfoLog(p)));
        for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const u=gl.getActiveUniform(p,i);made.at[u.name]=[gl.getUniformLocation(p,u.name),u.type];}
        return true;
      });
      return made;
    }
    const soft=(wrap)=>{for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,wrap],[gl.TEXTURE_WRAP_T,wrap]])gl.texParameteri(gl.TEXTURE_2D,k,v);};
    function surface(w,h){
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h);soft(gl.CLAMP_TO_EDGE);
      const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('spell play: surface');
      return {tex,fb,w,h};
    }
    const raw=new Float32Array(65536);for(let i=0;i<65536;i++)raw[i]=hash(i*7+3);
    const pair=new Float32Array(131072);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=y*256+x;pair[i*2]=raw[i];pair[i*2+1]=raw[((y-17)&255)*256+((x-37)&255)];}
    const noise=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,noise);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,256,256,0,gl.RG,gl.FLOAT,pair);soft(gl.REPEAT);
    const empty=gl.createVertexArray(),strips=gl.createVertexArray(),strip=gl.createBuffer(),mesh=new Float32Array(CUT*2*8);
    gl.bindVertexArray(strips);gl.bindBuffer(gl.ARRAY_BUFFER,strip);gl.bufferData(gl.ARRAY_BUFFER,mesh.byteLength,gl.DYNAMIC_DRAW);
    for(const i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);}
    const gems=gl.createVertexArray(),gem=gl.createBuffer(),cuts=new Float32Array(STARS*8);
    gl.bindVertexArray(gems);gl.bindBuffer(gl.ARRAY_BUFFER,gem);gl.bufferData(gl.ARRAY_BUFFER,cuts.byteLength,gl.DYNAMIC_DRAW);
    for(const i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1);}
    const main=surface(W*S,H*S),half=surface(W*S/2,H*S/2),chain=[];for(let i=1;i<=LEVELS;i++)chain.push(surface(max(1,(W*S)>>i),max(1,(H*S)>>i)));
    return {waiting,canvas,gl,name,noise,empty,strips,strip,mesh,gems,gem,cuts,main,half,chain,surface,size:0,turn:0,asked:[],taken:[],pace:[],proof:{n:0,polls:0,asked:[],sync:null,done:false},clock:gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      shade:program(BAND,SHADE),satin:program(BAND,SATIN),world:program(QUAD,WORLD),cloud:program(QUAD,CLOUD),front:program(QUAD,FRONT),glow:program(QUAD,GLOW),
      cut:program(GEM,CUTS),rain:program(RAIN,DOT),down:program(SCREEN,DOWN),up:program(SCREEN,UP),smooth:program(SCREEN,SMOOTH),finish:program(SCREEN,FINISH)};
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
  function patch(k,prog,x,y,r,values){
    const {gl}=k,b=[max(0,x-r),max(0,y-r),min(W,x+r),min(H,y+r)];
    if(b[2]<=b[0]||b[3]<=b[1])return;
    use(k,prog,{uNoise:k.noise,uStage:[W,H],uBox:b,uAt:[x,y],...values});gl.bindVertexArray(k.empty);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  // Solid paint covers, light adds. One blend does both: light has no alpha.
  const lay=gl=>{gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);};

  // --- ribbons ------------------------------------------------------------
  // Cloth colours are the host's own choice from the shared list.
  const FALLBACK={left:'crimson',right:'crimson'},GOLD=[.98,.68,.30];
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  function dye(side,finger){
    const c=root.RVColours,pick=c?.ribbons?.()||FALLBACK,key=side==='l'?pick.left:pick.right,row=c?.cloth?.[c.shade?.(key)||key]||[,'#c3112c','#ff9548'];
    let deep=rgb(row[1]),light=rgb(row[2]);
    // Crimson is the house cloth: ruby, not orange.
    if(key==='crimson')light=[1,.24,.22];
    if(key==='gradient'||key==='aurora'){const q=finger/4,m=deep.map((v,i)=>v+(light[i]-v)*q);deep=m;light=m.map(v=>min(1,v*.7+.42));}
    return {deep,light};
  }
  // One smooth line through the simulated nodes, and how the cloth turns.
  const line=new Float64Array(CUT*5);
  function trace(b,t){
    const n=b.x.length,at=(a,i)=>a[max(0,min(n-1,i))];let run=0;
    for(let i=0;i<CUT;i++){
      const u=i/(CUT-1)*(n-1),j=min(n-2,floor(u)),f=u-j,o=i*5;
      for(let q=0;q<2;q++){
        const a=q?b.y:b.x,p0=at(a,j-1),p1=a[j],p2=a[j+1],p3=at(a,j+2);
        line[o+q]=.5*(2*p1+(p2-p0)*f+(2*p0-5*p1+4*p2-p3)*f*f+(3*p1-p0-3*p2+p3)*f*f*f);
        line[o+2+q]=.5*((p2-p0)+2*(2*p0-5*p1+4*p2-p3)*f+3*(3*p1-p0-3*p2+p3)*f*f);
      }
      if(i)run+=hypot(line[o]-line[o-5],line[o+1]-line[o-4]);line[o+4]=run;
      const d=hypot(line[o+2],line[o+3]);
      if(d>1e-4){line[o+2]/=d;line[o+3]/=d;}else if(i){line[o+2]=line[o-3];line[o+3]=line[o-2];}else{line[o+2]=0;line[o+3]=1;}
    }
    return run;
  }
  function weave(k,b,t){
    const long=trace(b,t),m=k.mesh,seed=hash(b.serial*13)*6.283,w=num(b.wide,7);if(long<4)return 0;
    let bend=0;
    for(let i=0;i<CUT;i++){
      const s=i/(CUT-1),o=i*5,p=line[o+4]*.020;
      if(i)bend+=(line[o-3]*line[o+3]-line[o-2]*line[o+2])*.55;
      // Slow turns travel from the finger to the tail. A sharp bend turns it too.
      const phi=(.72*sin(p*2.05-t*1.35+seed)+1.02*sin(p*.92+t*.62+seed*2.3))*smooth(0,.22,s)+bend*.55*smooth(.1,.5,s);
      const c=cos(phi),show=max(.14,abs(c));
      const grown=w*(.20+.80*smooth(0,.17,s))*(1-.18*smooth(.6,1,s))*min(1,long/55);
      for(const v of [0,1]){const q=(i*2+v)*8;m[q]=line[o];m[q+1]=line[o+1];m[q+2]=s;m[q+3]=v*2-1;m[q+4]=line[o+2];m[q+5]=line[o+3];m[q+6]=phi;m[q+7]=grown*show;}
    }
    return long;
  }
  function silk(k,p,o){
    const {gl}=k;
    // Short outer bands lie behind the long middle ones.
    const list=p.bands.slice().sort((a,b)=>abs(b.finger-2)-abs(a.finger-2)||a.finger-b.finger);
    for(const b of list){
      if(!real(b.x[0]+b.y[0]))continue;
      const long=weave(k,b,o.t);if(!long)continue;const c=dye(b.side,b.finger),K=unit(b.k,1);
      gl.bindVertexArray(k.strips);gl.bindBuffer(gl.ARRAY_BUFFER,k.strip);gl.bufferSubData(gl.ARRAY_BUFFER,0,k.mesh);
      use(k,k.shade,{uStage:[W,H],uShift:[2.6,5.2],uGrow:1.75,uPix:W/k.main.w,uK:K*K});gl.drawArrays(gl.TRIANGLE_STRIP,0,CUT*2);
      use(k,k.satin,{uNoise:k.noise,uStage:[W,H],uShift:[0,0],uGrow:1,uPix:W/k.main.w,uDeep:c.deep,uLight:c.light,uHem:GOLD,uK:K,uT:o.t,uSeed:b.serial%97,uWave:(1-o.beat)*1.15,uBeat:o.beat*.95,uLen:long});
      gl.drawArrays(gl.TRIANGLE_STRIP,0,CUT*2);
    }
    // A cut stone in gold sits where each ribbon starts.
    const gem=[];for(const b of p.bands)if(b.held&&gem.length<10)gem.push({x:b.x[0],y:b.y[0],vx:0,vy:0,size:2.5+.8*min(1,b.age*2),rot:.2,kind:0,a:min(1,b.age*3),lit:.10+.55*o.beat});
    for(const g of gem)patch(k,k.glow,g.x,g.y,9,{uR:9,uK:g.a*(.42+.5*o.beat),uInk:[1.5,.62,.25]});
    stones(k,gem,o);
  }

  // --- space --------------------------------------------------------------
  function stones(k,list,o){
    const {gl,cuts}=k;let n=0;
    for(const s of list){if(n>=STARS)break;if(!real(s.x+s.y)||!(s.a>.01))continue;const i=n++*8;
      cuts[i]=s.x;cuts[i+1]=s.y;cuts[i+2]=s.vx;cuts[i+3]=s.vy;cuts[i+4]=s.size;cuts[i+5]=s.rot;cuts[i+6]=s.kind;cuts[i+7]=floor(unit(s.a)*100)+unit(s.lit)*.79;}
    if(!n)return;
    use(k,k.cut,{uStage:[W,H],uT:o.t,uBeat:o.beat});gl.bindVertexArray(k.gems);gl.bindBuffer(gl.ARRAY_BUFFER,k.gem);gl.bufferSubData(gl.ARRAY_BUFFER,0,cuts,0,n*8);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
  }
  const drawn=s=>({x:s.x,y:s.y,vx:s.vx,vy:s.vy,size:s.kind===2?s.size*.55:s.size*1.12,rot:s.rot,kind:s.kind,a:min(1,s.age*6+.25)*smooth(0,1.1,s.life-s.age),lit:num(s.lit)});
  function layer(k,n,x,y,age,seed,which,K){const {gl}=k;use(k,k.rain,{uStage:[W,H],uAt:[x,y],uAge:age,uSeed:seed%997,uLayer:which,uK:K});gl.bindVertexArray(k.empty);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);}
  function clouds(k,p,o){
    const {gl,bang,burst}={gl:k.gl,bang:p.bang,burst:p.burst},jobs=[];
    if(bang&&bang.age<2.4)jobs.push([bang.x,bang.y,218,bang.age/2.4,0,bang.seed]);
    if(burst&&burst.age<2.7)jobs.push([burst.x,burst.y,268,burst.age/2.7,1,burst.seed]);
    if(!jobs.length)return;
    gl.bindFramebuffer(gl.FRAMEBUFFER,k.half.fb);gl.viewport(0,0,k.half.w,k.half.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);lay(gl);
    for(const [x,y,size,u,kind,seed] of jobs){const grow=1-Math.pow(1-u,3.4),R=size*(.24+.62*grow);patch(k,k.cloud,x,y,R*1.7,{uR:R,uT:o.t+seed%50,uU:u,uK:1,uKind:kind});}
    gl.bindFramebuffer(gl.FRAMEBUFFER,k.main.fb);gl.viewport(0,0,k.main.w,k.main.h);lay(gl);
    use(k,k.smooth,{uTex:k.half.tex,uPx:[1/k.half.w,1/k.half.h],...behind(o.face)});gl.bindVertexArray(k.empty);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function space(k,p,o){
    const {orb,bang,burst,comet,spark}=p,still=o.reduced;
    clouds(k,p,o);
    for(const [q,big] of [[bang,1],[burst,1.3]])if(q){
      const a=q.age;
      if(!still&&a<.34)patch(k,k.glow,q.x,q.y,170*big,{uR:170*big,uK:Math.pow(1-a/.34,2)*1.15,uInk:[1.5,1.05,.62]});
      for(const [d,tilt,flat,w] of [[0,.32,.40,1],[.10,-.85,.62,.72]]){const u=(a-d)/1.15;if(u>0&&u<1){const R=(34+250*(1-Math.pow(1-u,2.6)))*big*w;patch(k,k.front,q.x,q.y,R*1.3,{uR:R,uT:o.t+d*40,uU:u,uK:1,uTilt:tilt,uFlat:flat});}}
    }
    if(burst){layer(k,900,burst.x,burst.y,burst.age,burst.seed,0,1);layer(k,780,burst.x,burst.y,burst.age,burst.seed+3,1,1);}
    if(bang)layer(k,460,bang.x,bang.y,bang.age,bang.seed,0,.9);
    const all=p.stars.map(drawn),near=[];
    // Some stones fall in front of the universe, the rest behind it.
    stones(k,all.filter((s,i)=>{const f=hash(p.stars[i].seed+9)>.62;if(f)near.push(s);return !f;}),o);
    if(orb){
      const v=hypot(orb.vx,orb.vy),lean=[max(-1,min(1,orb.vx/420)),max(-1,min(1,orb.vy/420))],call=spark?unit(spark.k)*(.5+.5*sin(o.t*4.4)):0;
      if(orb.fly)for(let i=1;i<=5;i++)patch(k,k.glow,orb.x-orb.vx*.013*i,orb.y-orb.vy*.013*i,orb.r*(1.5-.16*i),{uR:orb.r*(1.5-.16*i),uK:.34*(1-i/6),uInk:[1.6,.62,.24]});
      patch(k,k.world,orb.x,orb.y,orb.r*2.15,{uR:max(1,orb.r),uT:o.t+orb.seed%60,uSpin:orb.spin,uRich:unit(orb.rich),uK:unit(orb.open*1.6),uBeat:o.beat,uLean:lean,uCall:call+min(.6,v*0)});
      // It opens out of the pinch in a small ring of light.
      if(orb.age<.55){const u=orb.age/.55,R=14+66*(1-Math.pow(1-u,2.4));patch(k,k.front,orb.x,orb.y,R*1.3,{uR:R,uT:o.t,uU:u,uK:.9,uTilt:.3,uFlat:.8});}
    }
    stones(k,near,o);
    // The spark in the free hand, and its flight.
    const seed=(x,y,K,vx,vy)=>{patch(k,k.glow,x,y,30,{uR:30,uK:K*.85,uInk:[1.7,.58,.18]});stones(k,[{x,y,vx,vy,size:9.5,rot:.18+o.t*.55,kind:1,a:K,lit:.42}],o);};
    if(spark)seed(spark.x,spark.y+2*sin(o.t*3.1),unit(spark.k),0,0);
    if(comet){
      const q=comet.trail,n=q.length/2;
      for(let i=0;i<n;i++){const u=(i+1)/n,r=3+11*u;patch(k,k.glow,q[i*2],q[i*2+1],r*1.7,{uR:r*1.7,uK:.30*u*u,uInk:[2,.62+.5*u,.16+.3*u]});}
      seed(comet.x,comet.y,1,comet.vx,comet.vy);
    }
  }
  function finish(k,face,bloom){
    const {gl,main,chain}=k;gl.disable(gl.BLEND);gl.bindVertexArray(k.empty);let from=main;
    chain.forEach((s,i)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,s.fb);gl.viewport(0,0,s.w,s.h);use(k,k.down,{uTex:from.tex,uPx:[1/from.w,1/from.h],uKnee:i?0:.95});gl.drawArrays(gl.TRIANGLES,0,3);from=s;});
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    for(let i=LEVELS-1;i>0;i--){const s=chain[i],d=chain[i-1];gl.bindFramebuffer(gl.FRAMEBUFFER,d.fb);gl.viewport(0,0,d.w,d.h);use(k,k.up,{uTex:s.tex,uPx:[.5/s.w,.5/s.h],uGain:.84});gl.drawArrays(gl.TRIANGLES,0,3);}
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,main.w,main.h);
    use(k,k.finish,{uTex:main.tex,uGlow:chain[0].tex,uBloom:bloom,...guard(face)});gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // From the brows to the chin.
  function guard(f){
    if(!f||![f.x,f.eye,f.faceW,f.faceH].every(real)||!(f.faceW>8))return {uGuard:0,uFace:[0,0,1,1],uTurn:[1,0]};
    const a=num(f.tilt),down=.20*f.faceH;
    return {uGuard:.80*unit(f.k,1),uFace:[f.x-sin(a)*down,f.eye+cos(a)*down,f.faceW*.46,f.faceH*.46],uTurn:[cos(a),sin(a)]};
  }
  // The whole head with its hair. The fire burns behind it, only the thin
  // front, the sparks and the stones pass before it. A drawn host has tall
  // hair, ears or a hat. A real face and a mask (bare) have the eyes in the
  // middle, and too much room above them would be a hole in the fire.
  function behind(f){
    const g=guard(f);if(!g.uGuard)return g;
    const a=num(f.tilt),[lift,w,h]=f.bare?[.02,.64,.66]:[.38,.62,.78],up=lift*f.faceH;
    return {uGuard:.82*unit(f.k,1),uFace:[f.x+sin(a)*up,f.eye-cos(a)*up,f.faceW*w,f.faceH*h],uTurn:g.uTurn};
  }
  // A driver only finishes a program when something is drawn with it, and that
  // can hold the whole picture up. So everything is drawn unseen before the
  // first cast, one picture a turn. Then twice more by the card's clock, which
  // says how finely it can draw each spell at its fullest. The quicker one
  // counts, so a busy moment does not make the first cast coarser.
  const stars=Array.from({length:24},(_,i)=>({x:20+i*37%320,y:120+i*61%420,vx:20,vy:90,size:5+i%5,rot:i,kind:i%3,age:1,life:6,lit:.3,seed:i}));
  const SHOW=[['space',{orb:{x:180,y:330,vx:0,vy:0,r:42,age:.3,spin:1,rich:1,open:1,seed:3},bang:{x:180,y:300,age:.9,seed:5},burst:null,comet:{x:120,y:300,vx:300,vy:-60,trail:[60,330,90,315,120,300]},spark:{x:90,y:420,k:1},stars}],
    ['space',{orb:null,bang:null,burst:{x:180,y:260,age:.9,seed:9},comet:null,spark:null,stars}],
    ['ribbons',{bands:Array.from({length:10},(_,i)=>({x:Array.from({length:12},(_,j)=>60+i*24+9*sin(j)),y:Array.from({length:12},(_,j)=>520-j*26),serial:i,wide:9,k:1,side:i<5?'l':'r',finger:i%5,held:true,age:1}))}]];
  function unseen(k,n,asked){
    const {gl,clock}=k,i=n%SHOW.length,q=clock&&asked?gl.createQuery():null;
    if(q)gl.beginQuery(clock.TIME_ELAPSED_EXT,q);
    try{picture(k,...SHOW[i],{t:1,beat:1,reduced:false,face:{x:180,eye:250,faceW:110,faceH:150,k:1}});}
    finally{if(q){gl.endQuery(clock.TIME_ELAPSED_EXT);asked.push([i,q,(SIZES[0]/SIZES[k.size])**2]);}}
  }
  // How coarse each spell has to be, or null if the answers are worthless.
  function verdict(k,asked){
    const {gl,clock}=k,off=!asked.length||gl.getParameter(clock.GPU_DISJOINT_EXT),best=SHOW.map(()=>1e9),need={space:0,ribbons:0};
    for(const [i,q,more] of asked){best[i]=min(best[i],gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6*more);gl.deleteQuery(q);}
    if(off)return null;
    for(const [i,ms] of best.entries()){let n=0;while(n<SIZES.length-1&&ms*(SIZES[n]/SIZES[0])**2>LIMIT)n++;need[SHOW[i][0]]=max(need[SHOW[i][0]],n);}
    cost=max(...best);return need;
  }
  // The card is busiest while the page loads, which is just when it was asked.
  // So a coarse answer is checked again a little later with the same unseen
  // pictures, one at a time and never while a spell shows. It only gets finer.
  let shown=-1e9;
  function recheck(k,[wait,...later]=[5,15,40]){
    if(!wait||!k.clock||!plan.space.size&&!plan.ribbons.size)return;
    const {gl}=k,asked=[];let polls=0;
    const next=ms=>root.setTimeout?.(()=>{try{turn();}catch{/* it stays as it is */}},ms);
    function turn(){
      if(kit!==k||gl.isContextLost())return;
      if(root.performance.now()-shown<3000)return next(3000);
      if(asked.length<SHOW.length*2){unseen(k,asked.length,asked);return next(50);}
      if(!gl.getQueryParameter(asked.at(-1)[1],gl.QUERY_RESULT_AVAILABLE)&&++polls<200)return next(50);
      const need=polls<200?verdict(k,asked):asked.forEach(([,q])=>gl.deleteQuery(q));
      for(const kind in need||{})if(need[kind]<plan[kind].size)Object.assign(plan[kind],{size:need[kind],peak:0});
      recheck(k,later);
    }
    next(wait*1000);
  }
  function rehearse(k){
    const {gl}=k,p=k.proof;if(p.done)return true;
    if(p.n<SHOW.length*3){
      unseen(k,p.n,p.n>=SHOW.length?p.asked:null);
      if(++p.n===SHOW.length*3){new root.OffscreenCanvas(8,8).getContext('2d')?.drawImage(k.canvas,0,0,8,8);p.sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
      return false;
    }
    // Asked, never waited for. A card that does not answer is not held against it.
    if(++p.polls<600){
      if(gl.getSyncParameter(p.sync,gl.SYNC_STATUS)!==gl.SIGNALED)return false;
      if(p.asked.length&&!gl.getQueryParameter(p.asked.at(-1)[1],gl.QUERY_RESULT_AVAILABLE))return false;
      const need=k.clock?verdict(k,p.asked):null;p.asked=[];
      for(const kind in need||{})plan[kind].size=max(plan[kind].size,need[kind]);
    }
    for(const [,q] of p.asked)gl.deleteQuery(q);
    gl.deleteSync(p.sync);p.asked=[];p.sync=null;resize(k,plan.space.size);recheck(k);
    return p.done=true;
  }
  // Starts the compile or asks if it is done. Never waits for the driver.
  function warm(){
    if(dead)return false;
    try{
      if(!kit)kit=build();
      if(!kit||kit.gl.isContextLost()){kit=null;dead=true;return false;}
      while(kit.waiting.length){if(!kit.waiting[0]())return false;kit.waiting.shift();}
      return rehearse(kit);
    }catch(e){root.console?.warn?.(String(e.message||e).slice(0,400));kit=null;dead=true;return false;}
  }
  function picture(k,kind,toy,o){
    const {gl}=k;gl.bindFramebuffer(gl.FRAMEBUFFER,k.main.fb);gl.viewport(0,0,k.main.w,k.main.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);lay(gl);
    (kind==='ribbons'?silk:space)(k,toy,o);
    finish(k,o.face,kind==='ribbons'?.20+.10*o.beat:.34+.10*o.beat);
  }
  const busy=(kind,p)=>kind==='ribbons'?p.bands?.length>0:!!(p.orb||p.bang||p.burst||p.comet||p.spark||p.stars?.length);
  function draw(c,{element,toy,t,beat=0,reduced=false,face=null}){
    if(!c||!toy||!real(t)||element!=='ribbons'&&element!=='space'||!busy(element,toy))return false;
    const o={t:((t%1200)+1200)%1200,beat:reduced?0:unit(beat),reduced,face};
    if(!warm())return plain(c,element,toy,o,face);
    const k=kit;shown=root.performance.now();heed(k,element,t,element==='ribbons'||!!(toy.bang||toy.burst));
    clocked(k,()=>picture(k,element,toy,o));
    c.save();
    try{c.globalCompositeOperation='source-over';c.shadowColor='transparent';c.shadowBlur=0;if('filter' in c)c.filter='none';c.drawImage(k.canvas,0,0,k.main.w,k.main.h,0,0,W,H);}
    finally{c.restore();}
    return true;
  }

  // --- without a graphics card ---------------------------------------------
  const css=(c,a=1)=>'rgba('+c.map(v=>Math.round(unit(v)*255)).join(',')+','+a+')';
  function plain(c,element,p,o,face){
    c.save();
    try{
      if(face&&[face.x,face.eye,face.faceW,face.faceH].every(real)&&face.faceW>8&&c.clip&&c.ellipse){
        c.beginPath();c.rect(0,0,W,H);c.ellipse(face.x,face.eye+.2*face.faceH,face.faceW*.42,face.faceH*.42,num(face.tilt),0,2*PI,true);c.clip('evenodd');}
      if(element==='ribbons')for(const b of p.bands){
        if(!real(b.x[0]+b.y[0]))continue;const n=b.x.length,{deep,light}=dye(b.side,b.finger);c.globalAlpha=unit(b.k,1);c.lineCap='round';c.lineJoin='round';
        for(const [w,col,dx] of [[2.3,'rgba(0,0,0,.28)',3],[2.05,css(GOLD),0],[1.65,css(deep),0],[.55,css(light,.75),-1.4]]){c.lineWidth=max(1,b.wide*w);c.strokeStyle=col;c.beginPath();c.moveTo(b.x[0]+dx,b.y[0]+dx);for(let i=1;i<n-1;i++)c.quadraticCurveTo(b.x[i]+dx,b.y[i]+dx,(b.x[i]+b.x[i+1])/2+dx,(b.y[i]+b.y[i+1])/2+dx);c.stroke();}
      }else{
        const ball=(x,y,r,stops,a=1)=>{const g=c.createRadialGradient(x-r*.3,y-r*.35,r*.05,x,y,r);for(const [q,col] of stops)g.addColorStop(q,col);c.globalAlpha=unit(a);c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,2*PI);c.fill();};
        for(const [q,life,size] of [[p.bang,1.6,190],[p.burst,2,240]])if(q&&q.age<life){const u=q.age/life,r=20+size*(1-Math.pow(1-u,3));ball(q.x,q.y,r,[[0,'rgba(255,214,140,.55)'],[.45,'rgba(214,42,38,.42)'],[.8,'rgba(90,8,20,.30)'],[1,'rgba(40,2,8,0)']],1-u);}
        if(p.orb&&p.orb.r>1){const b=p.orb;ball(b.x,b.y,b.r,[[0,'#fff1d6'],[.12,'#f0a24a'],[.38,'#8e1422'],[.8,'#17060a'],[1,'#e8c07a']],.97);c.globalAlpha=1;for(const [r,a] of [[1.36,.4],[1.6,-.6]]){c.lineWidth=3;c.strokeStyle='#c98f3f';c.beginPath();c.ellipse(b.x,b.y,b.r*r,b.r*r*.36,a,0,2*PI);c.stroke();}}
        for(const s of p.stars){const q=drawn(s);c.globalAlpha=unit(q.a);c.fillStyle=s.kind===0?'#d11f36':'#f0b957';c.beginPath();for(let i=0;i<8;i++){const a=q.rot+i*PI/4,r=q.size*(i%2?.42:1);c[i?'lineTo':'moveTo'](q.x+cos(a)*r,q.y+sin(a)*r);}c.closePath();c.fill();}
        for(const q of [p.spark&&{...p.spark,a:p.spark.k},p.comet&&{...p.comet,a:1}])if(q)ball(q.x,q.y,13,[[0,'#fff6dc'],[.3,'#ffbe5c'],[1,'rgba(200,40,20,0)']],q.a);
      }
    }finally{c.restore();}
    return true;
  }
  return Object.freeze({draw,warm,behind,status:()=>({ready:!!kit?.proof.done,off:dead,renderer:kit?.name||'',scale:SIZES[kit?.size||0],ms:cost}),software(v){allowSoftware=v===true;dead=false;}});
});
