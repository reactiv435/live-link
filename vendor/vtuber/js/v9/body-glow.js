// THE AURA (Ryan, Dec 30: "that should be how the hype bar kind of works ... the powers can also be integrated into that. Because I don't like the
// face mask". Ryan, Dec 31, on the first pictures: "we just want subtle kind of aura, not an outline like thick overlay ... just a slight aura
// kind of flickering off him or fluttering off of him"). Thin wisps come loose from a few changing places of the host, rise, flutter and vanish.
// No line, rim or halo follows the body, on any host. The hype bar and the powers both feed it, so there is never more than one aura. Nothing
// is painted on the host, and the room is not darkened: between two wisps the picture is the picture. Their movement is in aura-wisps.js.
//   RVBodyGlow.hype({level,progress,burst,form,show})          each stage picture, from hype-forms.js
//   RVBodyGlow.power({element,k,age,charge,burst,force,head})  each stage picture, from spell-stage.js
//   RVBodyGlow.hands([{wrist:[x,y],palm:[x,y],r}])             Face Cam only, from spell-masks.js: the wisps keep clear of them
//   RVBodyGlow.wants()                                         is there an aura? Only then is an outline taken
//   RVBodyGlow.cut(engine,room,paint)                          a 3D host is drawn, and its outline is taken from it
//   RVBodyGlow.mask(G,scene,canvas)                            the same for a Mask: what is drawn after its room
//   RVBodyGlow.take(canvas,'a'|'r')                            the outline itself, in that channel of a finished canvas
// The outline is only used to know where the wisps start and to keep them off the host. It is laid once for each finished picture of the host
// (RVStageHold.drew), so it never lags behind the body. A real person on Face Cam has no outline: there it is a wide soft shape round the
// measured face, on purpose larger than a head with hair and shoulders. No cut-out is asked for.
// No files, network, storage, camera or sound. One small drawing surface, made in quiet moments and given back after use.
(function(root,make){
  'use strict';
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.RVBodyGlow=api.create(root);root.RVBodyGlow.install();}
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const ok=Number.isFinite,clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  const INK=['deep','mid','hot'],NUM=['many','reach','life','flutter','motes','grace','glow','rise','lick','sink','thread','glint','dash','least'];

  // ---- the stages of the hype. Numbers only: colour (deep, middle, hot), then the life in it. Never a thicker or brighter edge
  // many: how full of small wisps the air is, about four for each 1   reach: how high they get, in face widths   life: seconds   flutter: how much they sway   motes: lit dust that drifts along
  // grace: how often a long slow one is let go   glow: how clear a wisp is   least: how many are always alive, so that no rank has an empty moment
  const S=(deep,mid,hot,many,reach,life,flutter,motes,grace,glow,least=0)=>({deep,mid,hot,many,reach,life,flutter,motes,grace,glow,least,rise:many?1:0,lick:0,sink:0,thread:0,glint:0,dash:0});
  const STAGES=[
    S([.46,.003,.022],[.80,.040,.050],[1.00,.26,.15],  0, .25,1.1,.40, 0, 0,.88),
    S([.54,.004,.028],[.88,.050,.056],[1.04,.30,.17],.36, .28,1.1,.50, 1, 0,1.06,2),      // 1 one ruby wisp now and then
    S([.62,.008,.032],[.96,.075,.052],[1.10,.42,.20],.80, .33,1.1,.58,2.5,0,1.04,3),      // 2 crimson, a second one answers
    S([.68,.014,.026],[1.02,.130,.048],[1.14,.60,.26],1.25, .39,1.1,.68, 5, 0,1.00,4),      // 3 warmer and livelier, the first motes
    S([.72,.026,.016],[1.06,.260,.050],[1.18,.80,.34],1.65, .46,1.1,.76, 9,.09,.98,5),      // 4 amber and restless
    S([.92,.100,.022],[1.06,.500,.090],[1.18,.98,.52],2.3, .53,1.3,.70,14,.24,.96,7),      // 5 gold, calmer again, a long one at times
    S([1.0,.130,.030],[1.10,.725,.215],[1.24,1.12,.80],3.7, .61,1.5,.64,21,.38,.95,10)];    // 6 white gold: a few long graceful ones and fine gold dust
  const between=(a,b,k)=>{const o={};for(const n of INK)o[n]=a[n].map((v,i)=>mix(v,b[n][i],k));for(const n of NUM)o[n]=mix(a[n],b[n],k);return o;};
  /** the light of a hype level, also between two ranks */
  function stage(level){const x=clamp(+level||0,0,6),i=Math.min(5,Math.floor(x));return between(STAGES[i],STAGES[i+1],x-i);}

  // ---- the powers: the same slight aura, each with a movement of its own, so they are told apart without their colour
  // fire licks upward   lightning is two or three hair-thin threads that cling to the body and die softly   void sinks and curls inward   star is a rose breath that carries slow glinting points   mech throws short tidy sparks
  const E=(deep,mid,hot,more)=>({deep,mid,hot,least:0,many:0,reach:1,life:2,flutter:.5,motes:0,grace:0,glow:.8,rise:0,lick:0,sink:0,thread:0,glint:0,dash:0,...more});
  const POWERS={
    fire:E([.62,.030,.006],[1.10,.260,.030],[1.20,.86,.36],{lick:1,motes:5}),
    lightning:E([.035,.10,.75],[.22,.50,1.15],[.86,1.02,1.20],{thread:1}),
    void:E([.17,.015,.50],[.50,.110,1.00],[.86,.60,1.14],{sink:1,motes:2}),
    star:E([.42,.030,.20],[1.00,.36,.52],[1.18,1.00,.94],{glint:1}),
    mech:E([.72,.006,.006],[1.14,.110,.040],[1.20,.84,.60],{dash:1})};
  POWERS.space=POWERS.star;POWERS.raw=stage(3);
  const element=k=>POWERS[k]||POWERS.raw,OWN=['lick','sink','thread','glint','dash'],HOW=['reach','life','flutter','grace','glow'];
  /** hype and power are one aura. The power leads it: its movement and its colour, and the wisps of the hype become few */
  function blend(h,H,p,P){
    const on=H>.001&&h?h:null,own=P>.001&&p?p:null,a={},b={},o={a,b},hh=on?H:0,pp=own?P:0,lead=own?on?ease(P/(P+.35*H*(1-P)+1e-6)):1:0,x=on||own||STAGES[0],y=own||on||STAGES[0];
    for(const n of INK){a[n]=x[n].map((v,i)=>mix(v,y[n][i],lead));b[n]=x[n].slice();}
    for(const n of HOW)o[n]=mix(x[n],y[n],own&&!own.many&&on?0:lead);
    for(const n of OWN)o[n]=own?own[n]*pp:0;
    o.many=(on?on.many*hh*(1-(own?.72*pp:0)):0)+(own?own.many*pp:0);o.motes=(on?on.motes*hh*(1-.6*pp):0)+(own?own.motes*pp:0);o.rise=o.many>0?1:0;o.least=on?on.least*hh*(1-.72*pp):0;
    o.amount=.30*o.many+.02*o.motes+.75*(own?pp:0);
    return o;
  }

  /** Core is gold itself: gold wisps are lost on it. There they keep their ranks but burn in ruby and rose */
  const onGold=l=>{const a={};const to={deep:[.66,.004,.100],mid:[1.08,.030,.200],hot:[1.20,.16,.36]};for(const n of INK)a[n]=l.a[n].map((v,i)=>mix(v,to[n][i],l.many>0||l.motes>0?.82*Math.min(1,l.own??1):0));return{...l,a};};

  // ---- drawing
  const VS=`#version 300 es
out vec2 vU;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const HEAD=`#version 300 es
precision highp float;precision highp int;in vec2 vU;out vec4 o;uniform float uASP;uniform vec4 uFace;uniform float uTilt;
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
vec2 up(vec2 u){vec2 p=(u-uFace.xy)*vec2(uASP,1.);float c=cos(uTilt),s=sin(uTilt);return vec2(p.x*c+p.y*s,p.y*c-p.x*s);}
`;
  // four slow noises that repeat, made once
  const NOISE=HEAD+`float h(vec2 p,float n,float s){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*.1031+s);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float v(vec2 p,float n,float s){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i,n,s),h(i+vec2(1.,0.),n,s),f.x),mix(h(i+vec2(0.,1.),n,s),h(i+vec2(1.),n,s),f.x),f.y);}
float f(vec2 u,float s){float r=0.,a=.5,n=4.;for(int i=0;i<5;i++){r+=a*v(u*n,n,s);a*=.5;n*=2.;}return r/.96875;}
void main(){o=vec4(f(vU,.11),f(vU,.37),f(vU,.59),f(vU,.83));}`;
  // where the host is: from a finished picture, or on Face Cam a wide soft shape round a measured face, with room for hair, shoulders, arms and hands
  const SHAPE=`uniform float uBody,uTurn;uniform vec4 uH0,uH1;uniform vec2 uHr;
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float oval(vec2 p,vec2 r){float k=length(p/r);return (k-1.)*min(r.x,r.y)*(.6+.4*k);}
float limb(vec2 p,vec2 a,vec2 b,float r0,float r1){vec2 d=b-a;float k=clamp(dot(p-a,d)/max(dot(d,d),1e-5),0.,1.);return length(p-a-d*k)-mix(r0,r1,k);}
float person(vec2 v){
 // a real person: an oval of thick hair, the oval of the face, the neck, then sloping shoulders and arms that hang. Fitted to 17 turned poses of a stand-in and
 // their mirror pictures, with a margin of about a tenth of a face: tight, so that a wisp is seen to come off the body, and never on it
 // a turned head: the face looks to one side and gets narrower, the skull, the hair and the shoulders stay behind it (measured: a third of the turn)
 float w=max(uFace.z*2.*uASP,.02);vec2 p=up(v)/w,q=(v-uFace.xy)*vec2(uASP,1.)/w;float e=1.+.11*uTurn*uTurn;w*=e;p/=e;q/=e;float z=.33*uTurn/e;p.x+=z;q+=z*vec2(cos(uTilt),sin(uTilt));
 vec2 h=abs(p-vec2(0.,-.26))/vec2(.90,p.y<-.26?.845:.60);float d=(pow(h.x*h.x*h.x+h.y*h.y*h.y,1./3.)-1.)*.90;d=sm(d,(length((p-vec2(0.,.425))/vec2(.69,.616))-1.)*.69,.08);
 vec2 t=vec2(q.x-uBody,q.y);t.y-=t.x*sin(uTilt)*.75;float a=abs(t.x),f=min(a/1.30,1.);      // a host who leans tips the shoulders too
 d=sm(d,max(abs(mix(p.x,t.x,ss(.6,1.5,q.y)))-.46,abs(q.y-1.)-.7),.12);
 d=sm(d,length(vec2(max(a-1.66-.3*max(t.y-1.5,0.),0.),max(1.72+.24*f*f-t.y,0.)))-.685,.14);
 vec2 g=v*vec2(uASP,1.);if(uHr.x>0.)d=min(d,limb(g,uH0.xy,uH0.zw,uHr.x,uHr.x*.62)/w);if(uHr.y>0.)d=min(d,limb(g,uH1.xy,uH1.zw,uHr.y,uHr.y*.62)/w);
 return d;}`;
  const MATTE=HEAD+SHAPE+`uniform sampler2D uSrc,uOpen;uniform float uMode,uFlip,uHair,uGrow;uniform vec2 uTexel;
void main(){vec2 u=vU;float body=0.;if(uMode<1.5){if(uFlip>.5)u.x=1.-u.x;float a=0.;
  if(uMode>.5){float s=texture(uSrc,u).r;for(int i=0;i<16;i++){float k=float(i)*2.3999632,r=.024*sqrt((float(i)+.7)/16.);s+=texture(uSrc,u+vec2(cos(k),sin(k)*uASP)*r).r;}body=ss(.42,.76,s/17.);o=vec4(body);if(uHair<.5)return;}
  for(int i=0;i<4;i++){vec4 c=texture(uSrc,u+uTexel*(vec2(float(i&1),float(i>>1))-.5)*2.);a+=c.a*.25;}if(uMode<.5){o=vec4(a);return;}}
 float w=max(uFace.z*2.*uASP,.02);vec2 p=up(vU)/w,q=(vU-uFace.xy)*vec2(uASP,1.)/w;
 if(uMode<1.5){q.x+=sin(uTilt)*.55;float d=oval(p-vec2(0.,.06),vec2(.62,.94));float n=max(abs(q.x)-.34,abs(q.y-1.0)-.60);d=sm(d,n,.24);
  vec2 s=vec2(max(abs(q.x)-.14,0.),max(2.16-q.y,0.));float b=length(s*vec2(1.,.95))-.66;d=sm(d,b,.34);o=vec4(max(body,ss(.16,-.20,d)));return;}
 o=vec4(ss(.06,-.06,person(vU)-uGrow)*(1.-texture(uOpen,vU).r));}`;
  // Face Cam has no cut-out of the person, only the guessed shape above, which is larger than most people. Where the picture itself shows the edge beyond doubt the
  // free room reaches up to it: seen from outside nothing changes until, inside the guess, one clear step comes that is not skin. A wall that is not calm, dark
  // hair before a dark wall, a bare neck: all of that is doubt, and there the guessed shape stays as it is. uPic is a small copy of the camera picture of this moment
  const SEEK=HEAD+SHAPE+`uniform sampler2D uPic,uWas;uniform float uGrow,uKeepOld;uniform vec2 uGo;
float far(vec3 a,vec3 b){vec3 d=abs(a-b);return max(d.r,max(d.g,d.b));}
vec3 at(vec2 u){return texture(uPic,clamp(u,vec2(.004),vec2(.996))).rgb;}
void main(){o=vec4(0.);float d=person(vU)-uGrow;if(d>.08||d<-.50)return;float w=max(uFace.z*2.*uASP,.02)*(1.+.11*uTurn*uTurn);vec2 h=vec2(.012/uASP,0.),k=vec2(0.,.012);
 vec2 n=vec2(person(vU+h)-person(vU-h),person(vU+k)-person(vU-k));float l=length(n);if(l<1e-4)return;n=n/l*vec2(1./uASP,1.)*w;      // one face width outwards
 float L=.10-d;vec3 r0=at(vU+n*(L+.03)),r1=at(vU+n*(L+.10)),r2=at(vU+n*(L+.17)),ref=(r0+r1+r2)/3.;float calm=max(far(r0,r1),max(far(r1,r2),far(r0,r2)));
 float jump=0.,all=0.;vec3 was=r0;for(int i=0;i<=11;i++){vec3 c=at(vU+n*mix(L,-.045,float(i)/11.));jump=max(jump,far(c,was));all=max(all,far(c,ref));was=c;}
 vec3 skin=(at(uFace.xy+vec2(-.45*uFace.z,.50*uFace.w))+at(uFace.xy+vec2(.45*uFace.z,.50*uFace.w)))*.5;float found=0.;
 for(int i=1;i<=13;i++){float z=float(i)*.036+.045;if(far(at(vU-n*z),ref)>.13){vec3 c=at(vU-n*(z+.06));found=ss(.10,.16,min(far(c,ref),far(c,skin)+.04))*step(d-z,-.02);break;}}
 float v=found*(1.-ss(.045,.075,calm))*(1.-ss(.022,.040,jump))*(1.-ss(.05,.08,all));o=vec4(min(v,mix(v,texture(uWas,vU-uGo).r,uKeepOld)));}`;      // it opens softly, shuts at once, and what was open goes along with the person
  const BLUR=HEAD+`uniform sampler2D uSrc,uSure;uniform vec2 uStep;
void main(){vec4 c=texture(uSrc,vU)*.1964825;const vec3 a=vec3(1.4117647,3.2941176,5.1764706),w=vec3(.2969069,.0944703,.0103814);
 for(int i=0;i<3;i++)c+=(texture(uSrc,vU+uStep*a[i])+texture(uSrc,vU-uStep*a[i]))*w[i];o=vec4(c.r,texture(uSure,vU).r,c.ba);}`;      // the second channel: where the camera picture itself has shown the edge
  // the wisps. s: across, -1 to 1   q: along, a length that stays with the light it belongs to   a: how clear   age: 0 to 1
  const WVS=`#version 300 es
layout(location=0) in vec4 A;layout(location=1) in vec4 B;layout(location=2) in float C;uniform float uASP;out vec4 vA;out vec4 vB;out float vC;out vec2 vP;
void main(){vP=vec2(A.x/uASP,A.y);vA=vec4(A.zw,B.x,B.y);vB=vec4(B.zw,0.,0.);vC=C;gl_Position=vec4(vP.x*2.-1.,1.-vP.y*2.,0.,1.);}`;
  const WISP=`#version 300 es
precision highp float;in vec4 vA;in vec4 vB;in float vC;in vec2 vP;out vec4 o;uniform sampler2D uNoise,uKeep,uSrc;uniform vec3 uA[3];uniform vec4 uFace;uniform float uASP,uTilt,uMode,uFlip,uK,uT;
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
void main(){float s=vA.x,q=vA.y,a=vA.z,age=vA.w,sd=vB.x,I=0.,H=0.;int kind=int(vB.y+.5);
 // nothing on the host
 float near=texture(uKeep,vP).r,keep=uMode<.5?1.-ss(.60,.90,near):uMode<1.5?1.-ss(.30,.62,near):1.-ss(.02,.45,near);      // a drawn host is known exactly, so a wisp comes out from behind its very edge; a Mask of dust has holes, there the filled shape counts too; a person is only guessed
 if(uMode<1.5){vec2 z=vec2(uFlip>.5?1.-vP.x:vP.x,vP.y);vec4 c=texture(uSrc,z);keep*=1.-(uMode<.5?c.a:c.r);}
 vec2 e=(vP-uFace.xy)*vec2(uASP,1.);e=vec2(e.x*cos(uTilt)+e.y*sin(uTilt),e.y*cos(uTilt)-e.x*sin(uTilt))-vec2(0.,uFace.w*.34);keep*=ss(.72,1.02,length(e/vec2(uFace.z*uASP*.8,uFace.w*.95)));
 if(keep*a<.002)discard;
 if(kind==0||kind==2){      // smoke: a hair-thin thread that splits, is torn into pieces as it ages, in a breath of haze
  vec4 n=texture(uNoise,vec2(q*2.4+sd,sd*.37+uT*.02)),m=texture(uNoise,vec2(s*.08+sd,q*3.6-uT*.03+sd*.7)),k=texture(uNoise,vec2(s*.2-sd,q*6.5+sd*1.9-uT*.05));
  float g=1.-s*s,z=s-(n.r-.5)*1.5,p=.06+.50*ss(.10,.85,age),a1=(z-p)/(.20+.24*age),a2=(z+p*.8)/(.15+.26*age);
  I=(exp(-a1*a1)*ss(.30,.62,m.g)+.70*exp(-a2*a2)*ss(.36,.62,k.g)+.42*ss(.26,.72,k.r))*g;I*=mix(1.,ss(.36,.56,m.a*.55+k.a*.45+.16*(1.-age)),ss(.05,.55,age));I=.92*(1.-exp(-I*1.7));H=I*I*1.25*(1.-ss(.0,.7,age));}
 else if(kind==1){      // a tongue of fire: hot and clear below, torn and red above
  vec4 m=texture(uNoise,vec2(q*4.6+sd,s*.09+sd*.7-uT*.20)),n=texture(uNoise,vec2(q*9.5-sd,s*.16+sd+uT*.15));float b=1.-abs(s+(m.g-.5)*1.1);I=ss(.12,.95,b+(n.r-.5)*.75)*(.42+.58*ss(.35,.65,m.b));H=ss(.35,1.,b)*(1.-age)*1.1;I*=.80;}
 else if(kind==3){float d=abs(s)*vC*1280.;I=exp(-d*d*.42)+.10*exp(-d*.34)*ss(1.,.6,abs(s));H=exp(-d*d*.8);}      // a hair of lightning
 else if(kind==4){float d=dot(vec2(s,q),vec2(s,q))*6.8;I=exp(-d*1.5)*.95+exp(-d*.62)*.12*ss(1.,.7,length(vec2(s,q)));H=exp(-d*2.);}
 else if(kind==5){vec2 p=abs(vec2(s,q));float r=length(p),c=exp(-r*r*70.);I=c+.62*(exp(-p.y*34.)*exp(-p.x*5.2)+exp(-p.x*34.)*exp(-p.y*4.))*ss(1.,.5,r)+.10*exp(-r*r*9.);H=c+.3;}      // a point that shines
 else{I=exp(-s*s*5.5)*ss(-1.,.55,q)*ss(1.,.86,q);H=I*ss(.1,.9,q);}      // a spark, brightest in front
 I*=a*keep*uK;I=min(I,.95);if(uMode<1.5&&kind<3)H+=.42*I;      // a lit stage behind a drawn host: a little more of the light colour
 vec3 c=mix(mix(uA[1],uA[0],kind==0?max(ss(.35,1.,age)*.55,.60*(1.-ss(.05,.50,I))):kind==1?ss(.35,1.,age)*.55:0.),uA[2],clamp(H,0.,1.));
 float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));o=max(vec4(c*I*.86,I*(kind==0||kind==2?.48:.74))+(d-.5)/255.*step(.004,I),0.);}`;
  const CUT=`#version 300 es
precision highp float;precision highp sampler2D;uniform sampler2D uSrc,uDepth;in vec2 vU;out vec4 o;void main(){float a=smoothstep(.05,.45,texture(uSrc,vU).a)*step(texture(uDepth,vU).r,.999999);o=vec4(a,a,a,1.);}`;
  const SIZES=[1,.75,.75],REST=20,LEASE=.40,LOW=[72,128],LOOK=.075;      // LOOK: how often the outline is read, in seconds

  // Which kinds of host have the aura. All off: the look is parked (Jan 1), a power shows in the hands and the circle. Off means nothing is made,
  // copied, drawn or kept. On again: here, or RVBodyGlow.allow({camera:true}) while the page runs. host: the 3D hosts.
  const AURA=Object.freeze({camera:false,host:false,mask:false});
  const kindIs=key=>key==='cam'?'camera':String(key).startsWith('mask:')?'mask':'host';
  const WAIT=20,LONGEST=320;      // after an error: seconds until the next try, twice as long each time

  function create(root){
    const W=root.RVAuraWisps||(typeof require==='function'?require('./aura-wisps.js'):null),air=W.create();
    const clock=()=>(root.performance?.now?.()??Date.now())/1000;
    let el=null,g=null,P=null,setup=null,off=false,T=null,kindOf=new WeakMap(),pace=null,shown=false,watching=false,installed=false,usedAt=-99,renewed=-99,gone=0;
    let hy={on:0,level:0,progress:0,burst:-1,form:0,beat:0,at:-99},pw={on:0,at:-99},face=null,seen=-99,taken=null,still=null;
    let last=null,HK=0,PK=0,K=0,fill=0,own=null,name='',swell=0,from='',look=blend(null,0,null,0),light=0,bent=0,pal=[],reading=null,readAt=-9,slow=null,drew=0,turn=0,grow=0,trail=null,rush=0,went=null;const gaps=[];let drewAt=null;
    const music={beat:0,at:-99};
    const on={...AURA},any=()=>on.camera||on.host||on.mask,cuts=new Set();let wait=WAIT,again=Infinity,good=0;      // cuts: the Masks that hold something of ours
    function allow(q){
      const had=any();for(const k in on)if(typeof q?.[k]==='boolean')on[k]=q[k];
      if(!on.mask)for(const m of [...cuts])release(m,true);
      if(!any()){if(had)close();}else if(!had&&installed){wait=WAIT;again=Infinity;off=false;quiet();}
      return{...on};
    }

    let pin=null;const force=q=>{pin=q;};      // tests and pictures only: one size, whatever the computer does
    // ---- what the light is told
    function hype(q){if(!any())return;const t=clock();if(!q||!(q.level>0)||!(q.show>0)){hy.on=0;return;}hy={on:clamp(q.show),level:q.level,progress:clamp(+q.progress||0),burst:ok(q.burst)?q.burst:-1,form:q.form||0,at:t};if(q.head)head(q.head);tune(q,t);renewed=t;}
    const tune=(q,t)=>{if(ok(q.beat)){music.beat=clamp(q.beat);music.at=t;}};
    function power(q){if(!any())return;const t=clock();if(!q||!(q.k>0)){pw.on=0;return;}pw={on:clamp(q.k),element:q.element||'raw',age:ok(q.age)?q.age:9,charge:clamp(+q.charge||0),burst:ok(q.burst)?q.burst:-1,force:clamp(+q.force||0),gather:!!q.gather,at:t};
      if(q.head)head(q.head);tune(q,t);renewed=t;}
    /** the hands of a real person, in the units of the face: nothing is drawn over them or over the arm behind them */
    function hands(list){if(!on.camera)return;const t=clock();pal=(list||[]).slice(0,2).filter(h=>[...(h.wrist||[]),...(h.palm||[]),h.r].every(ok)&&h.r>0).map(h=>({...h,at:t}));}
    function head(q){if([q.x,q.eye,q.faceW,q.faceH].every(ok)&&q.faceW>8&&q.faceH>8){face=fit(q);seen=clock();}}
    // a 3D host is measured with its hair: the eyes and the chin give the face itself (as in spell-stage.js)
    function fit(q){const [l,r]=q.iris||[];if(!l||!r||!(q.wide>8)||!(q.chin>4))return q;const a=ok(q.tilt)?q.tilt:0,x=(l.x+r.x)/2,eye=(l.y+r.y)/2,low=(eye-q.eye)*Math.cos(a)-(x-q.x)*Math.sin(a);return{x,eye,tilt:a,faceW:q.wide,faceH:2.7*Math.max(4,q.chin-low)};}
    const live=(q,t)=>q.on>0&&t-q.at<LEASE?q.on:0;
    const open=()=>root.VTBoot?.covered!==true&&!root.document?.hidden;
    const wants=kind=>{if(kind?!on[kind]:!any())return false;const t=clock();return !!P&&!g.isContextLost()&&open()&&(live(hy,t)>0||live(pw,t)>0||K*(HK+PK)>.006);};

    // ---- one step in time: what is asked for is reached softly
    function step(t,key){
      const dt=last===null?0:clamp(t-last,0,.1);last=t;const to=(a,b,up,down)=>a+(b-a)*(1-Math.exp(-dt/(b>a?up:down)));
      still??=root.matchMedia?.('(prefers-reduced-motion: reduce)')||{};const quiet=!!still.matches;
      const h=live(hy,t),p=live(pw,t),away=clamp(+root.RVSpellVanish?.away?.()||0);
      HK=to(HK,h,.16,.14);PK=to(PK,p,.24,.16);if(HK<.002&&!h)HK=0;if(PK<.002&&!p)PK=0;
      fill=to(fill,hy.progress,.5,hy.burst>=0?.35:1.8);      // a new rank starts with an empty bar: the step up is far bigger than that
      if(PK>0&&pw.element){const e=element(pw.element);if(!own||name===''||PK<.02)own=e;else if(own!==e){own=between(own,e,1-Math.exp(-dt/.22));if(name!==pw.element)bent=t;if(t-bent>1.4)own=e;}name=pw.element;}else{own=null;name='';}
      const lead=PK*(h||HK?1:1),charge=lead*(pw.charge||0);
      look=blend(HK>0?stage(clamp(hy.level+.50*fill*Math.min(1,hy.level),0,6)):null,HK,own,PK);
      let s=0;if(!quiet){if(h&&hy.burst>=0)s=(hy.form===6?.46:.36)*Math.sin(Math.PI*Math.pow(clamp(hy.burst),.55));
        if(p&&!pw.gather&&pw.age<1.2)s=Math.max(s,.34*Math.sin(Math.PI*clamp(pw.age/1.2)));if(p&&pw.burst>=0)s=Math.max(s,(.25+.45*pw.force)*(1-ease(pw.burst)));}
      swell=to(swell,s,.16,.46);
      look.charge=charge;look.many*=1+.35*charge;for(const n of OWN)look[n]*=1+.6*charge+.5*(p&&pw.burst>=0?1-ease(pw.burst):0);
      look.beat=quiet?0:t-music.at<.5?music.beat:0;light=look.amount*(1+.35*swell);
      const there=key!=='cam'||t-seen<.45;K=to(K,open()&&there&&!film()?1-away:0,.12,.12);if(key==='cam'&&!there)light*=K;
      return quiet;
    }
    const film=()=>{try{return root.RVWatchParty?.stage?.status?.()?.on===true;}catch{return false;}};

    // ---- the surface
    function warm(){
      if(off||P||!any())return true;
      try{return setup?settle():begin();}catch(e){fail(e);return true;}
    }
    // one error never ends it for the show: everything is given back, and it is tried again later
    function fail(e){off=true;again=clock()+wait;root.console?.warn?.('body glow: next try in '+wait+' s. '+String(e&&e.message||e).slice(0,200));wait=Math.min(LONGEST,wait*2);close();}
    function close(){
      hide();const card=g,box=el,made=P||setup?.all;
      try{if(card&&!card.isContextLost()){drop();if(eye){card.deleteTexture(eye.x);card.deleteFramebuffer(eye.fb);}if(zero){card.deleteTexture(zero.x);card.deleteFramebuffer(zero.fb);}
        for(const q of Object.values(made||{}))if(q?.p)card.deleteProgram(q.p);if(P)for(const b of [P.box,P.read])card.deleteBuffer(b);}}catch{/* it goes with its surface */}
      el=g=P=setup=T=src=taken=reading=eye=zero=pen=null;seenPic=-1;K=HK=PK=swell=light=0;last=null;box?.remove?.();try{card?.getExtension('WEBGL_lose_context')?.loseContext();}catch{/* already gone */}
    }
    function begin(){
      const doc=root.document;if(!doc?.createElement||!doc.body)return !doc;
      if(!el){
        const mine=el=doc.createElement('canvas');el.id='rvBodyGlow';el.width=el.height=4;el.setAttribute?.('aria-hidden','true');
        el.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;display:none';el.style.display='none';
        el.addEventListener('webglcontextlost',e=>{if(el!==mine)return;e.preventDefault();P=setup=T=src=taken=reading=eye=zero=null;air.clear();hide();});
        el.addEventListener('webglcontextrestored',()=>{if(el!==mine)return;off=false;quiet();});
        const s=styled?null:doc.createElement('style');styled=true;if(s)s.textContent='#rvBodyGlow{transition:opacity .35s}body.rv-watch #rvBodyGlow,html.rc-aside #rvBodyGlow,html.rc-back2 #rvBodyGlow{opacity:0!important}';if(s)(doc.head||doc.body).appendChild(s);
        const below=doc.getElementById?.('maskc');if(below?.after)below.after(el);else doc.body.appendChild(el);      // over the host, under gifts, names and Mochis
        g=el.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true,powerPreference:'high-performance'});
        if(!g)throw Error('no graphics card');
      }
      if(g.isContextLost())return false;
      const side=g.getExtension('KHR_parallel_shader_compile');
      const make=(k,s)=>{const x=g.createShader(k);g.shaderSource(x,s);g.compileShader(x);return x;},v=make(g.VERTEX_SHADER,VS),v2=make(g.VERTEX_SHADER,WVS),all={};
      for(const [n,s] of Object.entries({noise:NOISE,matte:MATTE,blur:BLUR,seek:SEEK,wisp:WISP})){const p=g.createProgram();g.attachShader(p,n==='wisp'?v2:v);g.attachShader(p,make(g.FRAGMENT_SHADER,s));g.linkProgram(p);all[n]={p,at:{}};}
      setup={side,all};return false;
    }
    function settle(){
      const {side,all}=setup;if(g.isContextLost()){setup=null;return false;}
      if(side)for(const q of Object.values(all))if(!g.getProgramParameter(q.p,side.COMPLETION_STATUS_KHR))return false;
      for(const [n,q] of Object.entries(all))if(!g.getProgramParameter(q.p,g.LINK_STATUS))throw Error(n+' '+g.getProgramInfoLog(q.p));
      P={...all,vao:g.createVertexArray(),air:g.createVertexArray(),box:g.createBuffer(),list:new Float32Array(W.CORNERS*W.NINE),read:g.createBuffer(),low:new Uint8Array(LOW[0]*LOW[1]*4)};setup=null;
      g.bindVertexArray(P.air);g.bindBuffer(g.ARRAY_BUFFER,P.box);g.bufferData(g.ARRAY_BUFFER,P.list.byteLength,g.DYNAMIC_DRAW);for(const [i,n,o] of [[0,4,0],[1,4,16],[2,1,32]]){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,g.FLOAT,false,W.NINE*4,o);}
      g.bindVertexArray(null);g.bindBuffer(g.PIXEL_PACK_BUFFER,P.read);g.bufferData(g.PIXEL_PACK_BUFFER,P.low.length,g.STREAM_READ);g.bindBuffer(g.PIXEL_PACK_BUFFER,null);pace??=root.RVSpellPace?.create?.()||null;return true;
    }
    let styled=false;const renew=()=>quiet();
    function quiet(){
      const idle=root.requestIdleCallback||(f=>root.setTimeout?.(f,400));let n=0;
      const go=()=>{if(!warm()&&++n<900)idle(go,{timeout:900});};idle(go,{timeout:2500});
    }
    function tex(w,h,f,data){const x=g.createTexture();g.bindTexture(g.TEXTURE_2D,x);g.texStorage2D(g.TEXTURE_2D,1,f,w,h);const wrap=data?g.REPEAT:g.CLAMP_TO_EDGE;
      for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,wrap],[g.TEXTURE_WRAP_T,wrap]])g.texParameteri(g.TEXTURE_2D,k,v);
      const fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,x,0);return{x,fb,w,h};}
    function pass(q,to,uni,...pics){prepare(q,to,uni,pics);g.drawArrays(g.TRIANGLES,0,3);}
    function prepare(q,to,uni,pics){
      g.bindFramebuffer(g.FRAMEBUFFER,to?to.fb:null);g.viewport(0,0,to?to.w:el.width,to?to.h:el.height);g.useProgram(q.p);
      const at=n=>n in q.at?q.at[n]:(q.at[n]=g.getUniformLocation(q.p,n));
      pics.forEach(([n,x],i)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,x);g.uniform1i(at(n),i);});
      for(const n in uni){const l=at(n),v=uni[n];if(l===null)continue;if(typeof v==='number')g.uniform1f(l,v);else if(v.length===2)g.uniform2f(l,v[0],v[1]);else if(v.length===4)g.uniform4f(l,v[0],v[1],v[2],v[3]);else g.uniform3fv(l,v);}
    }
    function drop(){if(T&&!g.isContextLost()){for(const q of Object.values(T))if(q?.x){g.deleteTexture(q.x);g.deleteFramebuffer(q.fb);}}T=null;if(src&&!g.isContextLost())g.deleteTexture(src.x);if(reading?.sync&&!g.isContextLost())g.deleteSync(reading.sync);reading=null;air.clear();air.blank();src=null;taken=null;if(el)el.width=el.height=4;}
    function room(){
      const w=root.innerWidth||360,h=root.innerHeight||640,k=SIZES[pin??pace?.level?.()??0],s=Math.min(720/w,1280/h)*k,X=Math.max(16,Math.round(w*s/8)*8),H=Math.max(16,Math.round(h*s/8)*8);
      if(T&&T.W===X&&T.H===H)return;
      const noise=T?.noise,d=n=>[Math.max(8,Math.round(X/n)),Math.max(8,Math.round(H/n))];
      if(T)for(const [n,q] of Object.entries(T))if(n!=='noise'&&q?.x){g.deleteTexture(q.x);g.deleteFramebuffer(q.fb);}
      T={W:X,H,noise:noise||null,m:tex(...d(8/3),g.R8),a:tex(...d(5.4),g.R8),b:tex(...d(5.4),g.R8),s0:tex(...d(5.4),g.R8),s1:tex(...d(5.4),g.R8),low:tex(LOW[0],LOW[1],g.RGBA8)};
      if(!T.noise){T.noise=tex(256,256,g.RGBA8,true);pass(P.noise,T.noise,{});}
      el.width=X;el.height=H;
    }

    // ---- the outline
    let src=null;
    /** a finished canvas whose alpha ('a') or red ('r') is the host. Copied on the card, in the same moment */
    function take(canvas,how='a'){
      if(!P||!canvas||!(canvas.width>1))return false;
      try{
        g.activeTexture(g.TEXTURE0);const w=canvas.width,h=canvas.height;
        if(!src||src.w!==w||src.h!==h){if(src)g.deleteTexture(src.x);const x=g.createTexture();g.bindTexture(g.TEXTURE_2D,x);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,w,h);
          for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);src={x,w,h};}
        g.bindTexture(g.TEXTURE_2D,src.x);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);g.texSubImage2D(g.TEXTURE_2D,0,0,0,g.RGBA,g.UNSIGNED_BYTE,canvas);
        taken={t:clock(),mode:how==='r'?1:0,flip:!!canvas.classList?.contains?.('rvFlip')};return true;
      }catch(e){taken=null;return false;}
    }
    /** a 3D host: in a room its picture is solid everywhere, so for this one moment only the host is */
    function cut(engine,solid,paint){
      const gl=engine?._gl;if(!gl||!wants('host'))return paint();
      const alpha=v=>{engine.restoreDefaultFramebuffer?.();gl.colorMask(false,false,false,true);gl.clearColor(0,0,0,v);gl.clear(gl.COLOR_BUFFER_BIT);gl.colorMask(true,true,true,true);};
      if(solid)alpha(0);
      let done=false;try{paint();done=true;}finally{try{if(done)take(engine.getRenderingCanvas(),'a');}finally{if(solid)alpha(1);}}
    }
    /** a Mask: its scene is solid too. What is drawn after the room (scene.roomFrame) is the Mask */
    function mask(G,scene,canvas){
      let m=G?kindOf.get(G):null;if(m)m.armed=false;      // a picture that broke off half way marks nothing for the next one
      if(!G?.gl||!scene||!wants('mask')||G.gl.isContextLost())return false;const gl=G.gl,t=clock();
      if(m&&t<m.again)return false;
      if(!m){const own=G.endScene;m={G,armed:false,ready:false,p:null,wait:WAIT,again:-Infinity,used:t,own};m.last=G.endScene=function(...a){if(m.armed){m.armed=false;try{lift(G,m);}catch(e){broken(m,e);}}return own.apply(this,a);};kindOf.set(G,m);}
      if(!m.p){
        const make=(k,s)=>{const x=gl.createShader(k);gl.shaderSource(x,s);gl.compileShader(x);return x;},p=gl.createProgram();gl.attachShader(p,make(gl.VERTEX_SHADER,VS));gl.attachShader(p,make(gl.FRAGMENT_SHADER,CUT));gl.linkProgram(p);
        m.p=p;m.side=gl.getExtension('KHR_parallel_shader_compile');
        cuts.add(m);
      }
      if(!m.ready){if(m.side&&!gl.getProgramParameter(m.p,m.side.COMPLETION_STATUS_KHR))return false;if(!gl.getProgramParameter(m.p,gl.LINK_STATUS)){broken(m,gl.getProgramInfoLog(m.p));return false;}m.at=gl.getUniformLocation(m.p,'uSrc');m.deep=gl.getUniformLocation(m.p,'uDepth');m.ready=true;}
      m.canvas=canvas;m.used=t;watch();const was=scene.roomFrame;
      scene.roomFrame=r=>{was?.(r);G.bindScene();gl.colorMask(false,false,false,true);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.colorMask(true,true,true,true);m.armed=true;};
      return true;
    }
    /** what a Mask holds of ours: two pictures of its size, about 11 MB. all: the program and our step in its drawing too */
    function release(m,all=false){
      const gl=m.G.gl;m.armed=false;try{if(!gl.isContextLost()){for(const x of [m.x,m.z])if(x)gl.deleteTexture(x);if(m.fb)gl.deleteFramebuffer(m.fb);if(all&&m.p)gl.deleteProgram(m.p);}}catch{/* it goes with the Mask */}
      m.fb=m.x=m.z=null;if(all){m.p=null;m.ready=false;cuts.delete(m);if(m.G.endScene===m.last){m.G.endScene=m.own;kindOf.delete(m.G);}}
    }
    function broken(m,e){
      const gl=m.G.gl;m.again=clock()+m.wait;root.console?.warn?.('body glow on a mask: next try in '+m.wait+' s. '+String(e&&e.message||e).slice(0,160));m.wait=Math.min(LONGEST,m.wait*2);release(m);
      try{if(m.p)gl.deleteProgram(m.p);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.colorMask(true,true,true,true);}catch{/* the mask sets its own */}
      m.p=null;m.ready=false;
    }
    function lift(G,m){
      const gl=G.gl;gl.activeTexture(gl.TEXTURE0);
      if(m.fb&&(m.w!==G.W||m.h!==G.H))release(m);
      if(!m.fb){
        for(let i=0;i<8&&gl.getError?.()>0;i++);      // an older fault of somebody else is not ours
        G.bindScene();m.from=gl.getParameter(gl.FRAMEBUFFER_BINDING);const f=gl.createFramebuffer(),pic=(kind,to)=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texStorage2D(gl.TEXTURE_2D,1,kind,G.W,G.H);
          for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
          gl.framebufferTexture2D(gl.FRAMEBUFFER,to,gl.TEXTURE_2D,x,0);return x;};
        gl.bindFramebuffer(gl.FRAMEBUFFER,f);m.x=pic(gl.RGBA16F,gl.COLOR_ATTACHMENT0);m.z=pic(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT);m.fb=f;m.w=G.W;m.h=G.H;
        if(gl.getError?.()>0||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('no room for the outline');}
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.depthMask(false);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,m.from);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,m.fb);gl.blitFramebuffer(0,0,G.W,G.H,0,0,G.W,G.H,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,G.W,G.H);gl.useProgram(m.p);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,m.z);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.x);gl.uniform1i(m.at,0);gl.uniform1i(m.deep,1);G.fsTri();
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
      take(m.canvas,'r');if(m.wait>WAIT&&clock()-m.again>60)m.wait=WAIT;
    }

    // ---- Face Cam: a small copy of the picture the page shows at this moment. It stays on this computer's graphics card
    let eye=null,pen=null,seenPic=-1,zero=null,sure=false;
    const none=()=>(zero??=tex(1,1,g.R8)).x;
    function camera(){
      try{
        const c=root.document?.getElementById?.('phonebg');if(!c||!(c.width>1)||!(+c.style.opacity>.5)||c.style.transform)return false;
        const drawnAt=root.__phoneBg?.()?.drawn;if(eye&&ok(drawnAt)&&drawnAt===seenPic)return true;seenPic=drawnAt;
        if(!pen){const k=root.document.createElement('canvas');k.width=136;k.height=240;pen=k.getContext('2d',{alpha:false});if(!pen)return false;pen.imageSmoothingQuality='medium';}
        pen.drawImage(c,0,0,136,240);eye??=tex(136,240,g.RGBA8);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,eye.x);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);g.texSubImage2D(g.TEXTURE_2D,0,0,0,g.RGBA,g.UNSIGNED_BYTE,pen.canvas);return true;
      }catch{return false;}
    }

    // ---- where the edge is, for the start of new wisps: a very small picture, fetched a moment later so that nobody waits for it
    function read(t,asp,free){
      if(reading){if(g.getSyncParameter(reading.sync,g.SYNC_STATUS)!==g.SIGNALED)return;g.deleteSync(reading.sync);g.bindBuffer(g.PIXEL_PACK_BUFFER,P.read);g.getBufferSubData(g.PIXEL_PACK_BUFFER,0,P.low);g.bindBuffer(g.PIXEL_PACK_BUFFER,null);reading=null;air.outline(P.low,LOW[0],LOW[1],4,asp);}
      if(t-readAt<LOOK)return;readAt=t;pass(P.blur,T.low,{uStep:[0,0]},['uSrc',T.m.x],['uSure',free||none()]);g.bindBuffer(g.PIXEL_PACK_BUFFER,P.read);g.bufferData(g.PIXEL_PACK_BUFFER,P.low.length,g.STREAM_READ);g.readPixels(0,0,LOW[0],LOW[1],g.RGBA,g.UNSIGNED_BYTE,0);g.bindBuffer(g.PIXEL_PACK_BUFFER,null);reading={sync:g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0)};g.flush();
    }

    // ---- one picture
    function hide(){air.clear();if(el&&el.style.display!=='none')el.style.display='none';shown=false;gone=clock();}
    function watch(){
      if(watching)return;watching=true;
      const look=()=>{const t=clock();if(shown&&t-renewed>LEASE)hide();if(!shown&&T&&t-gone>REST&&P)drop();for(const m of [...cuts])if(m.fb&&t-m.used>REST)release(m);if(shown||T||[...cuts].some(m=>m.fb))root.setTimeout?.(look,700);else watching=false;};root.setTimeout?.(look,700);
    }
    const at=q=>{const w=root.innerWidth||360,h=root.innerHeight||640,k=Math.min(w/360,h/640);return{x:.5+(q.x-180)*k/w,y:.5+(q.eye-320)*k/h,w:.5*q.faceW*k/w,h:.5*q.faceH*k/h};};
    function turned(){
      try{const A=root.RVRealCamera?.anchor?.(),l=root.RVFacePose?.sample?.()?.lm;if(!A?.to||!l)return 0;const p=i=>A.to(l[i*3],l[i*3+1]),a=p(234),b=p(454),n=p(1),x=b[0]-a[0],y=b[1]-a[1],k=x*x+y*y;
        return k>16?clamp(2*((n[0]-(a[0]+b[0])/2)*x+(n[1]-(a[1]+b[1])/2)*y)/k*Math.sign(x||1),-2,2):0;}catch{return 0;}
    }
    function present(key){
      if(!on[kindIs(key)]){if(shown)hide();K=0;last=drewAt=taken=null;return;}
      const t=clock();if(off&&t>again){off=false;again=Infinity;renew();}if(drewAt!==null){gaps.push(t-drewAt);if(gaps.length>40)gaps.shift();}drewAt=t;
      if(!P||g.isContextLost()){last=t;return;}
      const quiet=step(t,key);
      if(!open()){K=0;if(shown)hide();return;}
      if(!(K*light>.004)){if(shown)hide();return;}
      if(!shown)pace?.page?.(gaps);else pace?.frame?.(t);
      const cut=key!=='cam'&&taken&&t-taken.t<.25?taken:null,drawn=!!cut,mode=drawn?cut.mode:2;taken=null;
      if(!drawn&&!(key==='cam'&&face&&t-seen<.6)){if(shown)hide();return;}      // a drawn host is only ever lit by its own outline
      from=drawn?'drawn':'face';
      room();const f=face&&t-seen<6?at(face):{x:.5,y:.42,w:.16,h:.12},asp=T.W/T.H,u=2*f.w*asp,tilt=face?.tilt||0,flip=drawn&&cut.flip?1:0,base={uASP:asp,uFace:[f.x,f.y,f.w,f.h],uTilt:tilt};
      // how far a real head is turned: the nose between the cheeks, about -2 to 2 (0: straight ahead)
      turn+=((drawn?0:turned())-turn)*(1-Math.exp(-clamp(t-drew,0,.2)/.07));const mid=f.x-.33*turn*u/asp,wide=u*(1+.11*turn*turn);
      // the numbers of a face arrive a moment after its picture: while it moves fast the free space round it is wider
      // the true speed, in face widths a second, over about an eighth of a second: the phone sends steps, and a step is not a rush. A wisp fades while a real person rushes
      {const q=[f.x*asp/Math.max(u,.02),f.y/Math.max(u,.02),.33*turn],gone=t-drew,k=1-Math.exp(-clamp(gone,0,.2)/.125);if(!trail||gone>.2)trail=q;else trail=trail.map((v,i)=>mix(v,q[i],k));rush=drawn?0:Math.hypot(...trail.map((v,i)=>q[i]-v))/.125;
        const far=drawn?0:clamp(rush*.15-.01,0,.12);grow=drawn?0:grow+(far-grow)*(1-Math.exp(-clamp(gone,0,.2)/(far>grow?.03:.28)));}      // .15: how old, in seconds, the numbers of a face are at worst (sent 15 times a second, 60 ms on the way)
      // shoulders follow a leaning head later and less
      const dt=clamp(t-drew,0,.2);drew=t;if(slow===null||!drawn&&Math.abs(slow-mid)>.4)slow=mid;slow+=(mid-slow)*(1-Math.exp(-dt/1.6));const side=clamp((slow-mid)*asp/Math.max(wide,.02)*.5+Math.sin(tilt)*-.95,-.6,.6);
      const arm=pal.filter(h=>t-h.at<.4).map(h=>{const p=at({x:h.palm[0],eye:h.palm[1],faceW:1,faceH:1}),v=at({x:h.wrist[0],eye:h.wrist[1],faceW:1,faceH:1}),k=at({x:180+h.r,eye:320,faceW:1,faceH:1}).x-.5;
        const px=p.x*asp,py=p.y,wx=v.x*asp,wy=v.y,hang=(px>f.x*asp?1:-1);return{c:[px,py,mix(wx,f.x*asp+hang*1.5*u,.72),mix(wy,f.y+2.7*u,.72)],r:k*asp*1.35};});
      g.disable(g.BLEND);g.bindVertexArray(P.vao);const man={uBody:side,uTurn:turn,uGrow:grow,uH0:arm[0]?.c||[0,0,0,0],uH1:arm[1]?.c||[0,0,0,0],uHr:[arm[0]?.r||0,arm[1]?.r||0]};let free=null;
      if(!drawn&&camera()){pass(P.seek,T.s1,{...base,...man,uKeepOld:Math.exp(-dt/.07),uGo:went&&Math.hypot(f.x-went[0],f.y-went[1])<.2?[f.x-went[0],f.y-went[1]]:[0,0]},['uPic',eye.x],['uWas',T.s0.x]);[T.s0,T.s1]=[T.s1,T.s0];free=T.s0.x;went=[f.x,f.y];}else went=null;sure=!!free;
      pass(P.matte,T.m,{...base,...man,uMode:mode,uFlip:flip,uHair:key==='mask:scarecrow'?1:0,uTexel:drawn?[1.2/T.m.w,1.2/T.m.h]:[0,0]},['uSrc',drawn?src.x:T.noise.x],['uOpen',free||none()]);
      pass(P.blur,T.a,{uStep:[1/T.a.w,0]},['uSrc',T.m.x]);pass(P.blur,T.b,{uStep:[0,1/T.b.h]},['uSrc',T.a.x]);read(t,asp,free);
      air.step(dt,{look:drawn?{...look,many:look.many*1.3+.7*Math.min(1,look.many)}:look,face:{x:f.x*asp,y:f.y,u:drawn?u*1.3:u},deep:drawn?.045:.03,guess:!drawn,on:rush>1.8?0:Math.min(1,HK+PK)*K,quiet,swell,beat:look.beat});const n=air.mesh(P.list);
      const L=key==='mask:core'?onGold(look):look,ink=[...L.a.deep,...L.a.mid,...L.a.hot],time=(quiet?t*.15:t)%4000;
      g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,T.W,T.H);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
      if(n){g.bindVertexArray(P.air);g.bindBuffer(g.ARRAY_BUFFER,P.box);g.bufferSubData(g.ARRAY_BUFFER,0,P.list,0,n*W.NINE);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
        prepare(P.wisp,null,{...base,uA:ink,uMode:mode,uFlip:flip,uK:K*Math.min(1,HK+PK)*(key==='mask:core'?2.7:drawn?1.75:1-.9*ease((rush-1)/.9)),uT:time},[['uNoise',T.noise.x],['uKeep',drawn?T.b.x:T.m.x],['uSrc',drawn?src.x:T.noise.x]]);g.drawArrays(g.TRIANGLES,0,n);g.disable(g.BLEND);}
      g.bindVertexArray(null);
      if(!shown){el.style.display='block';shown=true;}usedAt=t;if(wait>WAIT&&++good>1800){wait=WAIT;good=0;}watch();
    }
    function install(){
      if(installed)return;installed=true;
      const wrap=()=>{
        const h=root.RVStageHold;if(h?.drew&&!wrap.h){wrap.h=true;root.RVStageHold=Object.freeze({...h,drew(key,layers){try{present(key);}catch(e){fail(e);}return h.drew(key,layers);}});}
      };
      wrap();if(!wrap.h)root.addEventListener?.('load',wrap,{once:true});
      if(any())quiet();
    }
    return Object.freeze({install,allow,warm,hype,power,hands,wants,take,cut,mask,force,air:()=>air,glass:()=>g||null,
      stats:()=>({on:{...on},ready:!!P,off,shown,light:light*Math.min(1,K),hype:HK,power:PK,swell,near:look.a.mid.slice(),far:look.b.mid.slice(),many:look.many,wisps:air.trails().length,motes:air.bits().length,lit:air.lit(),from,edge:sure?'picture':'shape',grow,rush,quality:pace?.level?.()||0,size:T?[T.W,T.H]:null,used:usedAt})});
  }
  return{create,SEEK,onGold,stage,element,blend,STAGES,POWERS,VS,MATTE,BLUR,WVS,WISP};
});
