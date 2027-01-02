// The performance around a spell: smoke that follows the finger, energy that
// leaves the body and eyes while it charges, and the circle that folds down
// over the performer before the costume arrives. One look for Face Cam, masks
// and hosts. Paint only. Reads the spell picture, a measured face and the music
// envelope it is handed. No camera, audio, storage, network or hand decisions.
// Units: the 360 x 640 stage.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellRite=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const W=360,H=640,{sin,cos,PI,min,max,abs,hypot,floor}=Math,tau=PI*2,ok=Number.isFinite;
  const unit=x=>x>0?x<1?x:1:0,ss=(a,b,x)=>{x=unit((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}
  // --- the order of a success, in seconds after the cast --------------------
  // The line closes. The circle writes itself behind the performer and folds
  // down over them. The eyes light as its edge passes them. Then the armor.
  const TIME=Object.freeze({close:.30,circle:.34,written:.88,fold:.92,eyes:1.26,down:1.62,armor:1.52,lock:3.62,gone:4.30});
  const phase=age=>!(age>=0)?'none':age<TIME.circle?'line':age<TIME.eyes?'circle':age<TIME.armor?'eyes':age<TIME.lock?'armor':'worn';
  const after=(age,start,reduced)=>reduced?age:age-start;

  // Light, enamel and hot colours. Gold and near-black stay the same for all.
  const RAW={ink:[2.5,.42,.16],hot:[3.3,1.9,.62],wide:[.30,.015,.025],enamel:[.34,.012,.03],css:['255,60,30','255,210,130']};
  const LOOK={
    fire:{ink:[3.1,.78,.10],hot:[3.4,2.2,.8],wide:[1.1,.14,.03],enamel:[.42,.03,.012],css:['255,92,10','255,206,96']},
    lightning:{ink:[.35,1.45,3.3],hot:[2.1,3.0,3.6],wide:[.08,.24,1.2],enamel:[.03,.04,.20],css:['30,120,255','176,240,255']},
    void:{ink:[1.7,.34,3.2],hot:[2.8,1.9,3.5],wide:[.42,.05,1.0],enamel:[.13,.012,.24],css:['142,36,255','226,176,255']},
    star:{ink:[3.0,.30,.52],hot:[3.4,2.4,1.5],wide:[1.0,.05,.13],enamel:[.38,.012,.045],css:['255,34,70','255,214,180']},
    mech:{ink:[3.2,.34,.09],hot:[3.4,1.9,.7],wide:[1.1,.05,.03],enamel:[.38,.01,.02],css:['255,40,12','255,204,120']}
  };
  // The shape that sits in the middle of each circle, as it is drawn by hand.
  const GLYPH={
    fire:[[0,-.44],[.42,.30],[-.42,.30],[0,-.44]],
    lightning:[[.16,-.48],[-.24,.04],[.08,.02],[-.16,.48],[.27,-.09],[-.04,-.07],[.16,-.48]],
    void:[[-.34,-.42],[.34,-.42],[-.34,.42],[.34,.42],[-.34,-.42]],
    star:Array.from({length:6},(_,i)=>[sin(i*2*tau/5)*.48,-cos(i*2*tau/5)*.48]),
    mech:[[0,-.46],[.38,-.32],[.36,.08],[0,.48],[-.36,.08],[-.38,-.32],[0,-.46]]
  };

  // --- shaders --------------------------------------------------------------
  const HEAD=`#version 300 es
precision highp float;precision highp sampler2D;
`;
  const NOISE=`uniform sampler2D uNoise;
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 u=(i.xy+vec2(37.,17.)*i.z)+f.xy;vec2 g=textureLod(uNoise,(u+.5)/256.,0.).yx;return mix(g.x,g.y,f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s/.9375;}
`;
  // The smoke is a small fluid: carried by a curling wind, drawn toward a
  // charging hand, thinning as it goes. r: smoke, g: heat, b: spell colour.
  const FLOW=HEAD+`in vec2 vP;out vec4 o;uniform sampler2D uField;uniform float uT,uDt,uWind;uniform vec4 uPull,uBox;uniform vec2 uStage;
`+NOISE+`
float psi(vec2 p,float s,float z){return n3(vec3(p*s,z));}
vec2 curl(vec2 p,float s,float z){float e=1.4;return vec2(psi(p+vec2(0.,e),s,z)-psi(p-vec2(0.,e),s,z),psi(p-vec2(e,0.),s,z)-psi(p+vec2(e,0.),s,z))/(2.*e*s);}
void main(){vec2 p=vP;
 vec2 v=vec2(0.,-15.)+curl(p+vec2(0.,uT*9.),.017,uT*.21)*31.*uWind+curl(p+vec2(0.,uT*17.),.052,uT*.5+7.)*21.*uWind;
 vec2 d=uPull.xy-p;float r=length(d)+4.;v+=(d/r*62.+vec2(-d.y,d.x)/r*54.)*uPull.z*exp(-r/uPull.w);
 vec2 q=p-v*uDt;vec4 s=textureLod(uField,vec2(q.x/360.,1.-q.y/640.),0.);
 s.r=max(0.,s.r*exp(-uDt*1.02)-uDt*.035);s.g=max(0.,s.g*exp(-uDt*3.1)-uDt*.02);s.b=clamp(s.b,0.,1.);
 // Only the part of the picture that has smoke is worked on. What reaches its
 // border thins out there, so it can never end in a straight edge.
 vec4 m=vec4(p-uBox.xy,uBox.zw-p)+vec4(lessThan(vec4(uBox.xy,uStage-uBox.zw),vec4(.5)))*99.;o=s*smoothstep(0.,12.,min(min(m.x,m.y),min(m.z,m.w)));}`;
  const SEG=HEAD+`layout(location=0) in vec4 aL;layout(location=1) in vec2 aW;uniform vec2 uStage;uniform float uGrow;out vec2 vP;flat out vec4 vL;flat out vec2 vW;flat out float vSort;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 d=aL.zw-aL.xy;float l=max(length(d),.001);d/=l;vec2 n=vec2(-d.y,d.x);float w=abs(aW.x),m=w*uGrow+1.;
 vP=mix(aL.xy,aL.zw,c.x*.5+.5)+d*c.x*m+n*c.y*m;vL=aL;vW=vec2(w,aW.y);vSort=aW.x<0.?1.:0.;gl_Position=vec4(vP.x/uStage.x*2.-1.,1.-vP.y/uStage.y*2.,0.,1.);}`;
  // Two sorts share one draw, told apart by the sign of the width: smoke and
  // hot smoke here, burning threads and sparks below.
  const SOOT=HEAD+`in vec2 vP;flat in vec4 vL;flat in vec2 vW;flat in float vSort;out vec4 o;uniform float uTint,uT;
`+NOISE+`
void main(){vec2 a=vP-vL.xy,b=vL.zw-vL.xy;float h=clamp(dot(a,b)/max(dot(b,b),1e-4),0.,1.);float n=n3(vec3(vP*.13,uT*2.4));
 float d=length(a-b*h)/(vW.x*(.55+.9*n));float k=exp(-d*d*.8)*vW.y;o=vec4(k*(.45+.8*n),k*mix(.10,1.,vSort)*(.35+.9*n),k*uTint,0.);}`;
  // A burning thread: white-gold heart, uneven glow, never one flat stroke.
  const THREAD=HEAD+`in vec2 vP;flat in vec4 vL;flat in vec2 vW;flat in float vSort;out vec4 o;uniform vec3 uCore,uInk,uHot,uWide;uniform float uT,uFray,uGrow;
`+NOISE+`
void main(){float fray=uFray*(1.-vSort);vec2 w=vec2(n3(vec3(vP*.16,uT*2.1))-.5,n3(vec3(vP*.16+31.,uT*2.1))-.5)*fray;vec2 a=vP+w-vL.xy,b=vL.zw-vL.xy;
 float h=clamp(dot(a,b)/max(dot(b,b),1e-4),0.,1.);float n=n3(vec3(vP*.085-vec2(0.,uT*.6),uT*1.7));float d=length(a-b*h)/(vW.x*(.62+.8*n));
 float core=exp(-d*d*1.7),mid=exp(-d*.95),wide=exp(-d*.36);vec3 heart=mix(uCore,uHot,vSort),body=mix(mix(uInk,uHot,.35),uInk,vSort),haze=uWide*(1.-.3*vSort);
 o=vec4((heart*core*core*(.45+1.1*n)+body*mid*(.35+.9*n)+haze*wide*.6)*vW.y*(1.-smoothstep(uGrow*.6,uGrow,length(a-b*h)/vW.x)),0.);}`;
  const QUAD=HEAD+`uniform vec4 uBox;uniform vec2 uStage;out vec2 vP;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vP=mix(uBox.xy,uBox.zw,c);gl_Position=vec4(vP.x/uStage.x*2.-1.,1.-vP.y/uStage.y*2.,0.,1.);}`;
  const SCREEN=HEAD+`out vec2 vUV;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=c;gl_Position=vec4(c*2.-1.,0.,1.);}`;
  // Whatever passes in front, both eyes and the mouth stay clear. Nothing else
  // of the face is held back, so a line looks as rich there as beside it.
  const KEEP=`uniform vec4 uEyes,uSafe;
float keep(vec2 p){if(uSafe.z<=0.)return 1.;vec2 e=vec2(1.25,1.)*uSafe.z,m=vec2(1.3,1.)*uSafe.w;float d=min(min(length((p-uEyes.xy)/e),length((p-uEyes.zw)/e)),length((p-uSafe.xy)/m));return mix(.10,1.,smoothstep(.70,1.25,d));}
`;
  // Lit as a volume: the field is pulled apart by finer noise at several depths,
  // each layer shades the one behind it, and hot smoke lights its neighbours.
  // Painted at half size: smoke has no hard edge to lose.
  const SMOKE=HEAD+`in vec2 vP;out vec4 o;uniform sampler2D uField;uniform float uT,uK,uBeat,uTurn;uniform int uDeep;uniform vec3 uInk,uHot;
`+NOISE+KEEP+`
vec2 n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).xy-.5;}
vec4 at(vec2 p){return textureLod(uField,vec2(p.x/360.,1.-p.y/640.),0.);}
void main(){if(at(vP).r+at(vP+vec2(6.,5.)).r+at(vP-vec2(6.,-5.)).r<.012)discard;
 vec3 lit=vec3(0.);float tr=1.;
 for(int i=0;i<uDeep;i++){float z=float(i);
  vec2 w=n2(vP*.055+vec2(z*19.+uT*.23,z*7.-uT*.41))*(6.+z*4.)+n2(vP*.17+vec2(z*5.-uT*.6,uT*.9))*4.5;
  vec4 s=at(vP+w);vec3 q=vec3(vP*.075+w*.05+vec2(0.,uT*.55),z*2.7+uT*.24);float grain=n3(q)*.56+n3(q*2.03+vec3(1.7,9.2,3.1))*.29;if(uDeep>2)grain+=n3(q*4.1+vec3(5.2,1.3,8.4))*.15;else grain+=.075;
  float den=max(0.,s.r*2.3*smoothstep(.22,.80,grain+s.r*.34));if(den<.004)continue;
  float up=at(vP+w+vec2(-5.,-8.)).r,dn=at(vP+w+vec2(5.,8.)).r,rim=clamp((dn-up)*1.4+.32,0.,1.);
  float a=1.-exp(-den*.95);vec3 tint=mix(vec3(2.1,.12,.14),uInk,clamp(max(s.b/max(s.r,.06)*1.2,uTurn),0.,1.));
  float heat=clamp(s.g*(.5+1.1*grain),0.,1.2);
  vec3 c=vec3(.020,.004,.010)+tint*(.055+.36*rim*rim*(.4+grain))+tint*heat*.85+uHot*pow(heat,2.4)*.9;
  lit+=tr*a*c;tr*=1.-a*.78;}
 o=vec4(lit*(1.+.45*uBeat),(1.-tr)*.80)*uK*keep(vP);}`;
  const LAY=HEAD+`in vec2 vP;out vec4 o;uniform sampler2D uSmoke;void main(){o=textureLod(uSmoke,vec2(vP.x/360.,1.-vP.y/640.),0.);}`;
  // The circle. A flat engraved disc held in real perspective, in two layers.
  // The far half is hidden by the head and shoulders. Of the near half only the
  // written band may cross the figure, and it runs below the chin.
  const DISC=HEAD+`in vec2 vP;out vec4 o;uniform sampler2D uArt;uniform vec2 uC,uLean,uEdge;uniform float uR,uPhi,uSway,uT,uK,uOpen,uFrom,uBurn,uBeat,uWall,uGap,uHeart;uniform int uRelief;uniform vec3 uInk,uHot,uEnamel;uniform vec4 uFace;uniform vec4 uBody;
`+NOISE+KEEP+`
float inFace(vec2 p){vec2 q=p-uFace.xy;return length(vec2(q.x*uLean.x+q.y*uLean.y,q.y*uLean.x-q.x*uLean.y)/max(uFace.zw,vec2(1.)));}
float person(vec2 p){if(uFace.z<=0.)return 0.;float head=1.-smoothstep(.90,1.06,inFace(p));if(uBody.z<=0.)return head;
 float y=(p.y-uBody.y)/uBody.w,wide=uBody.z*(mix(.30,1.,smoothstep(-.10,.34,y))+.10*smoothstep(.3,1.6,y));float trunk=smoothstep(-.16,.02,y)*(1.-smoothstep(wide-5.,wide+5.,abs(p.x-uBody.x)));return max(head,trunk);}
vec4 pick(vec2 q,float a,vec2 dx,vec2 dy){mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));return textureGrad(uArt,.5+m*q*.488,m*dx*.488,m*dy*.488);}
vec4 band(vec2 q,float r,vec2 dx,vec2 dy,int layer){if(layer==1)return r<.568?pick(q,uT*.10,dx,dy):vec4(0.);
 return r>.945?pick(q,uT*.16,dx,dy):r>.795?pick(q,-uT*.26,dx,dy):r>.572?pick(q,uT*.20,dx,dy):vec4(0.);}
void main(){vec3 cam=vec3(0.,-96.,700.),ray=vec3(vP-uC,0.)-cam;vec3 U=normalize(vec3(1.,uSway,0.)),V=vec3(-uSway*cos(uPhi),cos(uPhi),-sin(uPhi));V=normalize(V-U*dot(U,V));vec3 N=cross(U,V);
 vec3 col=vec3(0.);float cover=0.;float who=person(vP);float shield=uFace.z>0.?mix(.06,1.,smoothstep(.60,.89,inFace(vP))):1.;float clear=keep(vP);
 for(int i=0;i<2;i++){float h=i==0?0.:uGap;float den=dot(ray,N);if(abs(den)<1e-3)continue;float s=(h-dot(cam,N))/den;if(s<=0.||s>3.)continue;
  vec3 X=cam+ray*s-N*h;vec2 q=vec2(dot(X,U),dot(X,V))/uR;vec2 dx=dFdx(q),dy=dFdy(q);float r=length(q);if(r>1.14)continue;
  float front=i==0?mix(shield,clear,smoothstep(.782,.798,r)):shield;
  float seen=mix(1.-who,front,smoothstep(-6.,16.,X.z-6.))*(i==1?uHeart:1.);if(seen<.004)continue;
  float a=atan(q.x,-q.y);float turn=abs(atan(sin(a-uFrom),cos(a-uFrom)))/3.14159;float n=fbm(vec3(q*4.5,uT*.35+float(i)));
  float write=uOpen*1.22-turn-.10*n+(i==1?.02:0.);float open=smoothstep(0.,.05,write),lead=exp(-pow(write/.045,2.))*step(uOpen,.999);
  float burn=smoothstep(uBurn*1.25-.16,uBurn*1.25+.02,n+.02),edge=uBurn>0.?exp(-pow((n-uBurn*1.25+.06)/.05,2.)):0.;open*=burn;
  vec4 t=band(q,r,dx,dy,i);vec2 g=vec2(dFdx(t.r),dFdy(t.r))*1.1;if(uRelief>0){float e=.0045+length(dx)*.6;g=2.*(vec2(band(q+vec2(e,0.),r,dx,dy,i).r,band(q+vec2(0.,e),r,dx,dy,i).r)-t.r);}
  float lamp=uT*.8;vec2 L=vec2(cos(lamp),sin(lamp));float lam=clamp(dot(normalize(vec3(-g*1.7,.55)),normalize(vec3(L,.75))),0.,1.);
  float sweep=pow(.5+.5*cos(a*2.-uT*1.9+r*5.),9.);
  vec3 gold=mix(vec3(.12,.030,.010),vec3(1.30,.70,.22),lam*lam)+vec3(2.6,2.1,1.35)*pow(lam,14.)*(.55+1.4*sweep)+uInk*.16;
  vec3 enamel=uEnamel*(.42+2.6*sweep)+vec3(1.,.8,.7)*pow(sweep,5.)*.10;
  vec3 light=(uInk*(1.15+.35*sin(uT*7.+a*9.))+uHot*(.35+1.1*uBeat)*t.b)*t.b;
  float metal=smoothstep(.12,.55,t.r),glass=t.g*(1.-metal);
  vec3 c=enamel*glass+gold*metal+light+uInk*exp(-abs(r-1.)*24.)*.34*(.6+uBeat)*float(1-i)+(uHot*1.5+uInk)*(lead+edge)*step(r,1.02)*(metal+glass*.4+t.b+.05);
  float solid=max(metal*.94,glass*.74)*open*seen;c*=mix(open,1.,clamp(lead+edge,0.,1.))*seen;
  col=col*(1.-solid)+c;cover=cover*(1.-solid)+solid;}
 // Light stands on the lying circle like a curtain, thicker with the bass.
 if(uWall>0.){vec2 d=vP-uC;float x=d.x/(uR*1.03);if(abs(x)<1.){float k=sqrt(1.-x*x),a=asin(x);
  for(int i=0;i<2;i++){float side=i==0?-1.:1.,up=(uC.y+(i==0?uEdge.x:uEdge.y)*k-vP.y)/(118.*(.75+.6*uBeat));if(up<0.||up>1.35)continue;
   float rays=pow(n3(vec3(a*7.*side+3.,uT*.7,side*4.)),2.)*1.5+pow(n3(vec3(a*23.*side,uT*1.8,side*9.)),4.)*2.2;
   float see=side<0.?1.-who:min(shield,clear)*.42;col+=(uInk*.20+uHot*.06)*rays*exp(-up*2.7)*(1.-smoothstep(.8,1.35,up))*uWall*see*(1.-pow(abs(x),6.));}}}
 o=vec4(col*uK,cover*uK);}`;
  // A performer's own hand, made of smoke and light. Used where the real hand
  // cannot be seen, which is every mask.
  const PALM=HEAD+`in vec2 vP;out vec4 o;uniform vec2 uJ[21];uniform float uL,uT,uK,uBeat,uHeat;uniform vec3 uInk,uHot;
`+NOISE+`
float cap(vec2 p,vec2 a,vec2 b,float ra,float rb){vec2 q=p-a,d=b-a;float h=clamp(dot(q,d)/max(dot(d,d),1e-3),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
float join(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
void main(){float L=uL;vec2 p=vP;vec2 w=vec2(n3(vec3(p*.11,uT*1.4))-.5,n3(vec3(p*.11+40.,uT*1.4))-.5)*L*.09;p+=w;
 float d=1e4,near=1e4;
 for(int f=0;f<5;f++){int b=1+f*4;float r=f==0?.115:f==4?.082:.098;
  for(int j=0;j<3;j++)d=join(d,cap(p,uJ[b+j],uJ[b+j+1],L*r*(1.-.13*float(j)),L*r*(1.-.13*float(j+1))),L*.05);
  d=join(d,cap(p,uJ[0],uJ[b],L*(f==0?.17:.15),L*(f==0?.13:.135)),L*.10);near=min(near,length(vP-uJ[b+3]));}
 d=join(d,cap(p,uJ[5],uJ[17],L*.15,L*.13),L*.10);
 vec2 up=normalize(uJ[9]-uJ[0]+vec2(.001,0.));float cuff=smoothstep(-.34,.10,dot(vP-uJ[0],up)/L);
 float q=clamp(-d/(L*.12),0.,1.),inside=smoothstep(L*.018,-L*.012,d);
 float n=fbm(vec3(vP*.085-up*uT*1.1,uT*.35)),vein=pow(1.-abs(n*2.-1.),9.);
 float rim=exp(-q*3.4)*inside,aura=exp(-max(d,0.)/(L*.085))*(1.-inside);
 float lick=aura*smoothstep(.35,.85,n3(vec3(vP*.12+vec2(0.,uT*2.6),uT)))*1.3;
 vec3 c=vec3(.030,.006,.012)*inside+uInk*(rim*(.55+.75*n)+vein*inside*(.55+.8*uBeat)+aura*.16+lick*.32)+uHot*(rim*rim*.42+vein*vein*inside*.6);
 c+=uHot*exp(-near*near/(L*L*.0045))*(.30+.55*uBeat+uHeat);
 o=vec4(c,(inside*(.50+.22*n)+aura*.10))*cuff*uK;}`;
  // --- the engraving --------------------------------------------------------
  // Drawn once for each spell. Red is gold relief, green is enamel, blue is
  // light. The same pictures for every host.
  function engrave(kind,size=1024){
    const c=typeof root.OffscreenCanvas==='function'?new root.OffscreenCanvas(size,size):null,g=c?.getContext('2d');if(!g)return null;
    const R=size*.488;g.fillStyle='#000';g.fillRect(0,0,size,size);g.translate(size/2,size/2);g.scale(R,R);g.lineJoin='miter';g.lineCap='butt';g.globalCompositeOperation='lighter';
    const GOLD='#f00',GLASS='#0f0',LIGHT='#00f';
    const ring=(r,w,col)=>{g.beginPath();g.arc(0,0,r,0,tau);g.strokeStyle=col;g.lineWidth=w;g.stroke();};
    const band=(a,b,col,k=1)=>{g.globalAlpha=k;ring((a+b)/2,b-a,col);g.globalAlpha=1;};
    const line=(p,w,col,shut)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(shut)g.closePath();g.strokeStyle=col;g.lineWidth=w;g.stroke();};
    const at=(a,r)=>[sin(a)*r,-cos(a)*r];
    const spin=(n,fn)=>{for(let i=0;i<n;i++){g.save();g.rotate(i*tau/n);fn(i);g.restore();}};
    const gem=(x,y,r)=>{const p=[[x,y-r],[x+r*.72,y],[x,y+r],[x-r*.72,y]];g.beginPath();p.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.fillStyle=GLASS;g.fill();line(p,.0085,GOLD,true);line([[x,y-r*.45],[x+r*.30,y],[x,y+r*.45],[x-r*.30,y]],.006,LIGHT,true);};
    // Outer gear and the written band
    band(.800,.985,GLASS,.92);spin(72,()=>line([[0,-.985],[0,-1.0]],.030,GOLD));ring(.975,.018,GOLD);ring(.948,.0055,GOLD);ring(.812,.0075,GOLD);ring(.800,.014,GOLD);ring(.880,.0028,LIGHT);
    const runes=24;
    spin(runes,i=>{
      // An angular mark on a staff. Seeded, so it never changes.
      const seed=i*41+kind.length*97+kind.charCodeAt(0),x=.030,y=[-.924,-.901,-.880,-.859,-.836],lines=[[[0,y[0]],[0,y[4]]]];
      for(let k=0;k<3;k++){const s=hash(seed+k)<.5?-1:1,a=floor(hash(seed+k*7+1)*4),b=max(0,min(4,a+(hash(seed+k*5+2)<.5?-1:1)));lines.push([[0,y[a]],[s*x,y[b]]]);if(hash(seed+k*9+4)>.62)lines.push([[s*x,y[b]],[s*x*.2,y[min(4,b+1)]]]);}
      for(const p of lines)line(p,.0105,LIGHT);
      g.rotate(PI/runes);line([[0,-.940],[0,-.820]],.0045,GOLD);g.beginPath();g.arc(0,-.880,.010,0,tau);g.fillStyle=GOLD;g.fill();
    });
    // Middle: stones in a woven gold chain
    const n={fire:9,lightning:8,void:12,star:10,mech:12}[kind]||9;
    band(.590,.785,GLASS,.42);ring(.785,.0065,GOLD);ring(.600,.012,GOLD);ring(.580,.005,GOLD);
    for(const s of [-1,1]){const p=[];for(let i=0;i<=n*40;i++){const a=i/(n*40)*tau,r=.690+s*.066*cos(a*n);p.push(at(a,r));}line(p,.0085,GOLD,true);}
    spin(n,()=>{gem(0,-.690,.046);g.rotate(PI/n);g.beginPath();g.arc(0,-.690,.013,0,tau);g.fillStyle=LIGHT;g.fill();});
    spin(n*8,()=>line([[0,-.770],[0,-.783]],.003,LIGHT));
    // Heart: a fine star polygon, then the drawn sign itself
    ring(.556,.010,GOLD);ring(.538,.0032,LIGHT);band(0,.550,GLASS,.20);
    const m=kind==='void'?12:kind==='star'?10:9;line(Array.from({length:m},(_,i)=>at(i*4*tau/m,.535)),.0034,GOLD,true);
    if(m%2===0)line(Array.from({length:m},(_,i)=>at((i*4+1)*tau/m,.535)),.0034,GOLD,true);
    const s=GLYPH[kind]||GLYPH.fire;g.globalCompositeOperation='source-over';line(s,.082,'#040300');g.globalCompositeOperation='lighter';
    line(s,.052,GOLD);g.globalCompositeOperation='source-over';line(s,.026,'#300');g.globalCompositeOperation='lighter';line(s,.014,LIGHT);
    for(const [x,y] of s.slice(0,-1))gem(x*1.0,y*1.0,.036);
    // The brand's atom under the sign
    for(let i=0;i<3;i++){g.beginPath();g.ellipse(0,0,.150,.052,i*PI/3,0,tau);g.strokeStyle=GOLD;g.lineWidth=.0062;g.stroke();}
    g.beginPath();g.arc(0,0,.024,0,tau);g.fillStyle=LIGHT;g.fill();
    return c;
  }

  // --- the graphics kit -----------------------------------------------------
  let gear=null;
  const ZERO=[0,0,0,0];
  // spell-gl.js owns the context. It calls this once while it compiles.
  function equip(k,{program,surface}){
    gear={k,surface,front:null,back:null,mist:null,at:-Infinity,live:-Infinity,fog:[],seal:null,ready:-Infinity,buf:new Float32Array(2400*6),
      flow:program(QUAD,FLOW),soot:program(SEG,SOOT),thread:program(SEG,THREAD),smoke:program(QUAD,SMOKE),lay:program(QUAD,LAY),disc:program(QUAD,DISC),palm:program(QUAD,PALM)};
    gear.front=surface(W,H);gear.back=surface(W,H);wipe();root.RVSpellFinger?.equip?.(k,{program});
  }
  function wipe(){
    const {gl}=gear.k;for(const s of [gear.front,gear.back]){gl.bindFramebuffer(gl.FRAMEBUFFER,s.fb);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
    gear.fog=[];
  }
  // The engraved circle of a spell is a small file. It is opened when its spell
  // is cast, a third of a second before it is seen, and let go afterwards.
  const files=new Map();
  function fetchSeal(kind){
    if(files.has(kind))return files.get(kind);const f={blob:null,failed:false,job:null};files.set(kind,f);
    if(typeof root.fetch!=='function'||typeof root.createImageBitmap!=='function'){f.failed=true;return f;}
    f.job=root.fetch('/assets/v9/spells/seal-'+kind+'.webp').then(r=>{if(!r.ok)throw Error(String(r.status));return r.blob();}).then(b=>{f.blob=b;},()=>{f.failed=true;});
    return f;
  }
  function open(kind){
    if(gear.seal?.kind===kind)return gear.seal;drop();const seal=gear.seal={kind,tex:null,made:false},f=fetchSeal(kind);
    const show=()=>f.blob&&root.createImageBitmap(f.blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'}).then(b=>{if(gear?.seal===seal&&!seal.tex)put(seal,b);b.close?.();}).catch(()=>{f.failed=true;});
    if(f.blob)show();else f.job?.then(show);
    return seal;
  }
  function put(seal,pic){
    const {gl}=gear.k,tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic);gl.generateMipmap(gl.TEXTURE_2D);
    for(const [a,b] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);
    const af=gl.getExtension('EXT_texture_filter_anisotropic');if(af)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,4);
    seal.tex=tex;
  }
  function drop(){if(gear?.seal?.tex)gear.k.gl.deleteTexture(gear.seal.tex);if(gear)gear.seal=null;}
  // The texture of the circle, or null while its file is still being opened. A
  // missing file is engraved on the spot, so a spell never goes without.
  function art(kind,late){
    const seal=open(kind);
    if(!seal.tex&&!seal.made&&(files.get(kind).failed||late)){seal.made=true;const pic=engrave(kind);if(pic)put(seal,pic);}
    return seal.tex;
  }
  // Two sorts in one draw. The second is told apart by a negative width.
  function trace(list,other,prog,values,use){
    const {k,buf}=gear,{gl}=k,room=buf.length/6,a=min(list.length,room),n=min(a+other.length,room);if(!n)return;let i=0;
    for(let j=0;j<n;j++){const s=j<a?list[j]:other[j-a];for(let q=0;q<4;q++)buf[i++]=s[q];buf[i++]=j<a?s[4]:-s[4];buf[i++]=s[5];}
    use(k,prog,{uStage:[W,H],uNoise:k.noise,...values});gl.bindVertexArray(k.segs);gl.bindBuffer(gl.ARRAY_BUFFER,k.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,buf,0,i);
    gl.blendEquation(gl.MAX);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);gl.blendEquation(gl.FUNC_ADD);
  }
  // Where there can be smoke at all: everything laid lately, grown by as much
  // as the wind carries it. Mostly up, least of all down.
  const LINGER=1.4;
  function cloud(t,soot){
    const fog=gear.fog;
    if(soot.length){let last=fog.at(-1);if(!last||t-last.t>.2){last={t,b:[W,H,0,0]};fog.push(last);}const b=last.b;
      for(const s of soot){const m=abs(s[4])*3.2+4;b[0]=min(b[0],min(s[0],s[2])-m);b[1]=min(b[1],min(s[1],s[3])-m);b[2]=max(b[2],max(s[0],s[2])+m);b[3]=max(b[3],max(s[1],s[3])+m);}}
    while(fog.length&&t-fog[0].t>LINGER+.25)fog.shift();
    if(!fog.length)return null;const u=[W,H,0,0];
    for(const {t:at,b} of fog){const a=t-at,m=9+36*a;u[0]=min(u[0],b[0]-m);u[1]=min(u[1],b[1]-9-56*a);u[2]=max(u[2],b[2]+m);u[3]=max(u[3],b[3]+9+26*a);}
    const box=[max(0,floor(u[0]/8)*8),max(0,floor(u[1]/8)*8),min(W,Math.ceil(u[2]/8)*8),min(H,Math.ceil(u[3]/8)*8)];return box[2]>box[0]&&box[3]>box[1]?box:null;
  }

  // --- shapes ---------------------------------------------------------------
  function spread(points,n){
    const p=points.map(q=>({x:q.x??q[0],y:q.y??q[1]}));if(p.length<2)return Array.from({length:n},()=>({...(p[0]||{x:180,y:320})}));
    const far=[0];for(let i=1;i<p.length;i++)far.push(far[i-1]+hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y));
    const L=far.at(-1)||1,out=[];let j=1;
    for(let i=0;i<n;i++){const d=i/(n-1)*L;while(j<p.length-1&&far[j]<d)j++;const u=(d-far[j-1])/((far[j]-far[j-1])||1);out.push({x:mix(p[j-1].x,p[j].x,unit(u)),y:mix(p[j-1].y,p[j].y,unit(u))});}
    return out;
  }
  // Soften the turns that fifteen updates a second cut off, keep real corners.
  function curve(p){
    if(p.length<3)return p;const out=[p[0]];
    for(let i=0;i<p.length-1;i++){
      const a=p[max(0,i-1)],b=p[i],c=p[i+1],d=p[min(p.length-1,i+2)],L=hypot(c.x-b.x,c.y-b.y),n=min(6,max(1,floor(L/5)));
      const bend=(u,v,w)=>{const x=v.x-u.x,y=v.y-u.y,z=w.x-v.x,q=w.y-v.y,l=hypot(x,y)*hypot(z,q);return l>1e-3?(x*z+y*q)/l:1;};
      const s=bend(a,b,c)>.55?1:0,e=bend(b,c,d)>.55?1:0;
      for(let j=1;j<=n;j++){const u=j/n,h=u*u*(3-2*u),x0=b.x+(c.x-a.x)*.5*u*s,y0=b.y+(c.y-a.y)*.5*u*s,x1=c.x-(d.x-b.x)*.5*(1-u)*e,y1=c.y-(d.y-b.y)*.5*(1-u)*e,l=(m,k)=>mix(m,k,u);
        out.push({x:mix(s?x0:l(b.x,c.x),e?x1:l(b.x,c.x),h),y:mix(s?y0:l(b.y,c.y),e?y1:l(b.y,c.y),h)});}
    }
    return out;
  }
  const chain=(list,p,w,light)=>{for(let i=1;i<p.length;i++){const u=i/(p.length-1);list.push([p[i-1].x,p[i-1].y,p[i].x,p[i].y,typeof w==='function'?w(u):w,typeof light==='function'?light(u):light]);}};

  // Smoke is wide. Half as many steps are enough for it.
  const every=p=>p.length<6?p:p.filter((q,i)=>i%2===0||i===p.length-1);

  // --- where the performer is ----------------------------------------------
  // A mask is a head of its own. All the drawn ones share one shape, measured
  // in units of its eye line: a wide head around the eyes, the chin close under
  // them. Three stand on a neck and shoulders. The others float.
  const BUST=new Set(['quantum','matrix','ethereal']);
  // The performer, in stage units. head is an ellipse: centre and half sizes.
  // body is the outline below it: middle, top, half width and how fast it grows.
  function figure(h,mask=null){
    if(!h)return {known:false,mask:null,x:180,eye:250,w:114,h:150,bw:114,bh:150,sx:98,sy:455,chin:328,gap:22,tilt:0,head:ZERO,body:[180,470,0,0],face:ZERO,eyes:ZERO,safe:ZERO};
    const tilt=h.tilt||0,c=cos(tilt),s=sin(tilt),{x,eye}=h;
    if(mask){
      const u=h.faceW/2.4,g=.47*u,chin=eye+.96*u,bust=BUST.has(mask),up=.47*u,cy=eye-up;
      return {known:true,mask,x,eye,w:h.faceW,h:h.faceH,bw:h.faceW,bh:h.faceH,sx:min(138,bust?1.95*u:1.45*u),sy:chin+(bust?1.35:1.0)*u,chin,gap:g,tilt,
        head:[x+up*s,cy,1.58*u,1.43*u],body:bust?[x,chin+.2*u,2.6*u,4.5*u]:[x,H+200,0,0],face:[x,cy,h.faceW,h.faceH],
        eyes:[x-c*g,eye-s*g,x+c*g,eye+s*g],safe:[x-s*.40*u,eye+c*.40*u,.37*u,.40*u]};
    }
    const w=h.faceW,hh=h.faceH,bw=h.bodyW||w,bh=h.bodyH||hh,chin=eye+.52*hh,g=(h.gap>8&&h.gap<90?h.gap:39)*w/200;
    return {known:true,mask:null,x,eye,w,h:hh,bw,bh,sx:.86*bw,sy:chin+.36*bh,chin,gap:g,tilt,
      head:[x,eye+.03*hh,.60*w,.67*hh],body:[x,chin-.02*bh,1.04*bw,.72*bh],face:[x,eye+.03*hh,w,hh],
      eyes:[x-c*g,eye-s*g,x+c*g,eye+s*g],safe:[x-s*.38*hh,eye+c*.38*hh,.155*w,.21*w]};
  }
  // The same two outlines as in the shader: 1 where the performer stands, and
  // how much may be shown over the eyes and the mouth.
  function inside(q,f){
    if(!f.known)return 0;const [cx,cy,hx,hy]=f.head,c=cos(f.tilt),s=sin(f.tilt),x=q.x-cx,y=q.y-cy,head=1-ss(.90,1.06,hypot((x*c+y*s)/hx,(y*c-x*s)/hy)),[bx,by,bz,bw]=f.body;
    if(!(bz>0))return head;const k=(q.y-by)/bw,wide=bz*(mix(.30,1,ss(-.10,.34,k))+.10*ss(.3,1.6,k));
    return max(head,ss(-.16,.02,k)*(1-ss(wide-5,wide+5,abs(q.x-bx))));
  }
  function keep(q,f){
    const [ax,ay,bx,by]=f.eyes,[mx,my,e,m]=f.safe;if(!(e>0))return 1;
    return mix(.10,1,ss(.70,1.25,min(hypot((q.x-ax)/(e*1.25),(q.y-ay)/e),hypot((q.x-bx)/(e*1.25),(q.y-by)/e),hypot((q.x-mx)/(m*1.3),(q.y-my)/m))));
  }
  // The circle at one moment: place, size, lean and how much is written. The
  // lower edge is always the near one. It is written in front of the chest,
  // under the chin, so its front is one unbroken curve on every face and never
  // has to cross it. Dec 24 evening rule: it faces the screen for as long as it
  // is there, like a gate behind the head, and never lies down round the body.
  function circle(age,h,mask=null){
    const f=figure(h,mask),R=max(118,min(168,1.36*f.w)),down=ss(TIME.fold,TIME.down,age);
    const wide=1.03*R,x=f.x+max(-.4*f.w,min(.4*f.w,max(4+wide,min(W-4-wide,f.x))-f.x));
    const high=max(f.eye+.02*f.h,f.chin+24-1.066*R,f.safe[1]+1.25*f.safe[3]-.68*R);
    const settle=age>TIME.down?1+.018*sin((age-TIME.down)*9)*Math.exp(-(age-TIME.down)*3):1;
    return {x,y:high,R:R*(.90+.10*ss(TIME.circle,TIME.written,age))*settle,phi:mix(-.16,-.30,ss(TIME.circle,TIME.written,age)),sway:.055*sin(age*1.7+1)*(1-down*.4),
      open:unit((age-TIME.circle)/(TIME.written-TIME.circle)),burn:ss(TIME.lock,TIME.gone,age),wall:0,gap:15,k:ss(TIME.circle,TIME.circle+.08,age)};
  }
  // A point of the disc (unit radius) on the stage, and how near it is.
  function seat(o,u,v,h=0){
    let Ux=1,Uy=o.sway,Vx=-o.sway*cos(o.phi),Vy=cos(o.phi),Vz=-sin(o.phi);const l=hypot(Ux,Uy);Ux/=l;Uy/=l;const d=Ux*Vx+Uy*Vy;Vx-=Ux*d;Vy-=Uy*d;const m=hypot(Vx,Vy,Vz);Vx/=m;Vy/=m;Vz/=m;
    const Nx=Uy*Vz,Ny=-Ux*Vz,Nz=Ux*Vy-Uy*Vx,X=(Ux*u+Vx*v)*o.R+Nx*h,Y=(Uy*u+Vy*v)*o.R+Ny*h,Z=Vz*v*o.R+Nz*h,s=700/(700-Z);
    return {x:o.x+X*s,y:o.y-96+(Y+96)*s,z:Z,s};
  }

  // --- memory between frames ------------------------------------------------
  let setAt=null,mine=null,pen=null,last=0,palms=[],charge=0,aim=null,single=false,news=null,newsAt=0;
  // A new camera, host or crop, or the end of a spell. Nothing of the last
  // line, not even its smoke, may show up in the next picture.
  function rest(){mine=null;pen=null;charge=0;setAt=null;aim=null;if(gear){gear.live=gear.at=-Infinity;drop();}}
  function clear(){rest();palms=[];single=false;root.RVSpellFinger?.clear?.();}
  // Landmarks of the performer's own hands in stage units. Eased here, so
  // fifteen readings a second still move like sixty.
  function hands({t,list}){
    if(!ok(t))return;
    for(const l of list||[]){
      if(l?.length!==21||!l.every(p=>ok(p.x)&&ok(p.y)))continue;
      let near=null,d=150;for(const p of palms)if(p.at!==t){const q=hypot(p.to[9].x-l[9].x,p.to[9].y-l[9].y);if(q<d){d=q;near=p;}}
      if(near){const dt=max(.016,t-near.at);near.v=l.map((p,i)=>{const cap=520,x=(p.x-near.to[i].x)/dt,y=(p.y-near.to[i].y)/dt,s=min(1,cap/(hypot(x,y)||1));return dt<.2?{x:x*s,y:y*s}:{x:0,y:0};});near.to=l.map(p=>({...p}));near.at=t;}
      else if(palms.length<4)palms.push({to:l.map(p=>({...p})),now:l.map(p=>({...p})),v:l.map(()=>({x:0,y:0})),at:t,k:0});
    }
    // The stage sleeps until something asks for a picture.
    if(palms.some(p=>p.at===t))root.RVStage?.redraw?.();
  }
  function settle(t,dt){
    for(const p of palms){const age=t-p.at,lead=min(.07,max(0,age)),e=1-Math.exp(-dt*24);p.now=p.now.map((q,i)=>({x:q.x+(p.to[i].x+p.v[i].x*lead*.6-q.x)*e,y:q.y+(p.to[i].y+p.v[i].y*lead*.6-q.y)*e}));
      p.k+=((age<.30?1:0)-p.k)*(1-Math.exp(-dt*(age<.30?13:9)));}
    palms=palms.filter(p=>p.k>.02||t-p.at<.3);
  }
  // The face has to be measured before the spell owns the hands, so the first
  // spark can already come from the performer.
  const wants=()=>{const p=root.RVHandSpells?.picture?.();return !!(p&&(p.trace||p.element));};

  // --- layers ---------------------------------------------------------------
  // Energy out of the air round a hand that gathers in it. Dec 24 evening rule:
  // nothing is pulled out of the eyes or the body. Strands, not a dial: more of them, faster and hotter, as it fills.
  function streams(f,to,power,t,beat,only=0){
    const threads=[],soot=[],far=[];if(!(power>.01))return {threads,soot,far};
    const many=only?4:6,fx=to.x-f.x,fy=to.y-f.eye,close=f.known&&hypot(fx,fy)<270,from=Array.from({length:many},(_,i)=>{
      // A hand beside the face is fed from the side that looks away from it.
      const spin=(i+.35+.4*hash(i+5))/many,a=close?Math.atan2(fy,fx)+(spin-.5)*2.7:spin*tau+(only>0?.5:0),R=96+54*hash(i+11)+46*power;return [to.x+cos(a)*R,to.y+sin(a)*R,i%2?1:-1,.85];});
    from.forEach(([x,y,side,weight],i)=>{
      const start=ss(.04*i,.04*i+.30,power);if(start<=0)return;const dx=to.x-x,dy=to.y-y,L=hypot(dx,dy)||1,nx=-dy/L,ny=dx/L,way=(nx*side>=0?1:-1);
      const strands=3;
      for(let s=0;s<strands;s++){
        const id=i*17+s*5,sway=(L*(.16+.14*hash(id))+14)*way*(1+.22*sin(t*1.7+id)),n=20,p=[];
        const ax=x+(hash(id+1)-.5)*16*weight,ay=y+(hash(id+2)-.5)*14*weight;
        for(let j=0;j<=n;j++){const u=j/n,b=4*u*(1-u),w=sin(u*9+t*(5+2*hash(id))+id)*3.6*b+sin(u*21-t*9+id*2)*1.6*b;
          p.push({x:mix(ax,to.x,u*u*(3-2*u)*.4+u*.6)+nx*(sway*b+w),y:mix(ay,to.y,u)+ny*(sway*b+w)-b*9});}
        const speed=.9+1.3*power,k=weight*start*(s?.62:1),clear=f.mask?p.map(q=>keep(q,f)):f.known?p.map(q=>{const d=hypot((q.x-f.x)/(f.w*.5),(q.y-f.eye-.16*f.h)/(f.h*.5));return .10+.90*ss(.78,1.15,d);}):null,open=u=>clear?clear[min(n,floor(u*n+.5))]:1;
        chain(threads,p,u=>(.34+.62*power)*(.5+.8*u),u=>{const z=((u*1.5-t*speed+hash(id+4))%1+1)%1;return k*(.16+.30*power+(.9+.7*beat)*Math.pow(1-z,5))*ss(0,.10,u)*open(u);});
        // Smoke only on the last half of the way: it is the dearest thing to paint.
        if(s<2)chain(soot,p.slice(12),u=>2.2+1.2*(1-u)*weight,u=>k*(.20+.34*power)*ss(0,.16,u)*open(.6+.4*u));
      }
      // Loose sparks ride the same way in.
      for(let s=0;s<5+floor(9*power);s++){const id=i*131+s*7,u=((t*(.55+.7*hash(id))*(.8+power)+hash(id+3))%1+1)%1,b=4*u*(1-u),off=(L*.2*way+(hash(id+5)-.5)*46)*b;
        const at=v=>({x:mix(x,to.x,v)+nx*off,y:mix(y,to.y,v)+ny*off-b*9}),a=at(u),q=at(max(0,u-.018-.02*power));if(f.known&&hypot((a.x-f.x)/(f.w*.5),(a.y-f.eye-.16*f.h)/(f.h*.5))<1.1)continue;far.push([q.x,q.y,a.x,a.y,.34+.5*hash(id+8),start*ss(0,.12,u)*(1-ss(.9,1,u))*(.5+.8*power)]);}
    });
    return {threads,soot,far};
  }
  // Everything that bursts or drips is solved from a number and the clock.
  function spray(list,{x,y,n,age,life,seed,speed,lift=70,cone,dir=0,k=1,size=1}){
    for(let i=0;i<n;i++){const id=seed+i*13,L=life*(.45+.75*hash(id)),u=age/L;if(u<=0||u>=1)continue;
      const a=cone?dir+(hash(id+1)-.5)*cone:hash(id+1)*tau,v=speed*(.25+hash(id+2)**2*1.1),drag=z=>(1-Math.exp(-z*4.2))/4.2,pos=z=>[x+cos(a)*v*drag(z)+sin(z*9+id)*2,y+sin(a)*v*drag(z)+lift*z*z],p=pos(age),q=pos(max(0,age-.028));
      list.push([q[0],q[1],p[0],p[1],(.30+.62*hash(id+4))*size,k*(1-u*u)*(.5+.9*hash(id+5))]);}
  }
  function drops(list,pts,t,{rate,k,rise=-1,size=1,spreadX=26}){
    const n=min(150,rate|0);for(let i=0;i<n;i++){const life=.45+.75*hash(i+9),c=t/life+hash(i+71),u=c-floor(c),gen=floor(c)*61+i*7,p=pts[floor(hash(gen)*pts.length)];if(!p)continue;
      const at=z=>[p.x+(hash(gen+1)-.5)*spreadX*z+sin(z*6+gen)*3*z,p.y+rise*(16+44*hash(gen+2))*z+(rise>0?34*z*z:0)],a=at(u),b=at(max(0,u-.05));
      list.push([b[0],b[1],a[0],a[1],(.26+.5*hash(gen+3)**2)*size,k*ss(0,.08,u)*(1-u)**1.4*(.5+.9*hash(gen+4))]);}
  }
  // Nothing is worn any more: a power shows in the hands and in its circle, so no pieces fly in and none leave a wake.
  const worn=()=>[];
  // The pieces of armor leave a wake of smoke, and sparks where they strap on.
  function wakes(f,age,fly){
    const soot=[],hot=[];if(!fly?.length||!f.known)return {soot,hot};
    const place=(x,y)=>{const head=y>-60?0:1,sx=(y>95?f.bw:f.w)/200,sy=(y>95?f.bh:f.h)/250,c=cos(f.tilt),s=sin(f.tilt);return [f.x+(x*sx)*c-(y*sy)*s,f.eye+(x*sx)*s+(y*sy)*c,head];};
    // A suit of many small plates shares the smoke of twelve, so the pieces stay
    // in plain view: a few carry a plume, every one keeps a fine bright streak.
    const n=fly.length,every=max(1,Math.ceil(n/10)),thin=min(1,12/n);
    fly.forEach(([t0,d,x0,y0,x1,y1],i)=>{
      const at=a=>{const u=unit((a-t0)/d),m=(1-min(1,u/.8))**1.55;return place(mix(x1,x0,m),mix(y1,y0,m)-55*sin(PI*m));};
      if(age>t0&&age<t0+d*.9){const p=at(age),q=at(age-.05);if(i%every===0)soot.push([q[0],q[1],p[0],p[1],mix(3.4,5.2,thin),mix(.30,.62,thin)]);const r=at(age-.10);hot.push([r[0],r[1],p[0],p[1],mix(.24,.42,thin),mix(.16,.34,thin)]);}
      const z=age-t0-d*.985;if(z>0&&z<.55&&i%max(2,every)===0){const p=place(x1,y1);spray(hot,{x:p[0],y:p[1],n:9,age:z,life:.5,seed:i*331,speed:150,k:.95,size:.8});}
    });
    return {soot,hot};
  }

  // --- one frame ------------------------------------------------------------
  function plan(p,head,t){
    // Note what is happening, once a frame, whoever paints it.
    const line=p?.trace||null;
    if(p?.element){
      const began=t-p.age;
      if(!mine||mine.element!==p.element||abs(mine.at-began)>.4){
        const drawn=p.resolve?.points?.length>1?p.resolve.points.map(q=>({x:q.x,y:q.y})):null;mine={element:p.element,at:began,line:drawn?spread(drawn,72):null,from:0,way:1,seed:floor(began*10)%997,rim:null,seen:null};
        if(mine.line){
          // The way round the hand drew it, so the line can open into the rim.
          const l=mine.line,m=l.reduce((a,q)=>({x:a.x+q.x/l.length,y:a.y+q.y/l.length}),{x:0,y:0});let turn=0;for(let i=1;i<l.length;i++)turn+=(l[i-1].x-m.x)*(l[i].y-m.y)-(l[i].x-m.x)*(l[i-1].y-m.y);
          mine.from=Math.atan2(l[0].x-m.x,m.y-l[0].y);mine.way=turn<0?-1:1;
        }
        if(gear&&t-began<TIME.lock)open(p.element);
      }
    }else mine=null;
    if(line&&line.points?.length){
      const to={x:line.x??line.points.at(-1).x,y:line.y??line.points.at(-1).y};
      if(!pen||hypot(pen.x-to.x,pen.y-to.y)>170)pen={...to};
    }else if(!p?.trace)pen=null;
    return line;
  }
  // With no spell and no line only the hands of light on a mask are left, and
  // what a finger gathered until it has drifted off.
  const live=()=>palms.length>0||!!root.RVSpellFinger?.live?.();
  // A single raised finger is painted by spell-finger.js. It reads the line and
  // answers whether it is there at all. The line waits longer for a lost hand
  // than light should hang in empty air, so without news it lets go earlier.
  function finger(t,line,f,beat,reduced){
    const own=root.RVSpellFinger;if(!own?.step)return null;
    const id=line?line.at:null;if(id!==news||t<newsAt){news=id;newsAt=t;}
    own.step(t,line&&pen&&(line.state!=='arming'||id==null||t-newsAt<.36)?line.state:'',line?.progress||0,pen?.x,pen?.y,line?.lit??1,f,beat,reduced);return own;
  }
  // Smoke off the near half of the rim, in wisps of their own length, width and
  // strength that thin out to nothing at both ends. Each is laid along the whole
  // way it came since the last picture, side by side, so no picture rate and no
  // speed can draw it in stripes, and it has no straight edge to show.
  const WISPS=11;
  function wisps(a0,a1,h,mask,{t=0,bass=0}={}){
    const out=[],was=circle(a0,h,mask),is=circle(a1,h,mask),far=hypot(is.x-was.x,is.y-was.y)+abs(is.phi-was.phi)*is.R,n=max(1,min(4,Math.ceil(far/16)));
    for(let s=0;s<n;s++){
      const from=s?circle(mix(a0,a1,s/n),h,mask):was,to=s===n-1?is:circle(mix(a0,a1,(s+1)/n),h,mask),on=to.k*(1-to.burn);if(on<=.01)continue;
      for(let i=0;i<WISPS;i++){
        const id=i*37+5,place=((i+.7*hash(id))/WISPS+t*.045*(.6+.8*hash(id+1)))%1,mid=PI+(place-.5)*2.5,half=.17+.21*hash(id+2),w=5+4*hash(id+3),m=max(5,Math.ceil(2*half*to.R/(w*.9)));
        const near=ss(0,.16,place)*(1-ss(.84,1,place));if(near<=.02)continue;
        for(let j=0;j<=m;j++){
          const u=j/m,a=mid+(u-.5)*2*half,q=seat(from,sin(a),-cos(a)),p=seat(to,sin(a),-cos(a)),v=p.y/24+t*1.3+id*3.7,f=floor(v),torn=mix(hash(f*13+id),hash(f*13+13+id),ss(0,1,v-f));
          const k=Math.pow(sin(PI*u),1.3)*near*(1-ss(.62,1.18,abs(a-PI)))*on*(.10+.90*ss(.25,.8,torn))*(.50+.35*bass);
          out.push([q.x,q.y,p.x,p.y,w,k]);
        }
      }
    }
    return out;
  }

  function draw(c,{t,p=null,head,mask=null,wings=null,cast=null,beat=0,bass=0,reduced=false,alpha=1}){
    if(!ok(t))return false;
    if(!p&&!wings)rest();const dt=max(0,min(.12,t-last)),jump=t-last>.6||t<last;last=t;const line=plan(p,head,t);if(jump){palms=palms.filter(p=>t-p.at>=0&&t-p.at<.3);pen=line?{x:line.x??line.points.at(-1)?.x,y:line.y??line.points.at(-1)?.y}:null;}
    settle(t,dt);
    const f=figure(head,mask),age=mine?t-mine.at:Infinity,rite=age<TIME.gone,look=LOOK[mine?.element]||RAW,show=palms.filter(q=>q.k>.02),still=reduced,whole=wings?unit(wings.k??1):1;
    if(gear?.seal&&!rite)drop();
    // A hand that gathers power: the finger before a line, a fist after it, and
    // both palms while the wings are held.
    let to=null,power=0;
    if(line&&pen){const e=1-Math.exp(-dt*26);pen.x+=(( line.x??pen.x)-pen.x)*e;pen.y+=((line.y??pen.y)-pen.y)*e;to=pen;power=line.state==='arming'?.10+.55*unit(line.progress):.30;}
    const fists=(p?.hands||[]).filter(h=>ok(h.x)&&ok(h.y));if(line)single=true;if(fists.length){single=false;to=fists[0];power=.22+.78*unit(max(...fists.map(h=>h.charge||0)));}
    const pair=wings?show.slice(0,2).map(q=>({x:mix(q.now[0].x,q.now[9].x,.72),y:mix(q.now[0].y,q.now[9].y,.72)})).sort((a,b)=>a.x-b.x):[];if(pair.length){single=false;to={x:pair.reduce((a,q)=>a+q.x,0)/pair.length,y:pair.reduce((a,q)=>a+q.y,0)/pair.length};power=unit(wings.power);}
    charge+=(power-charge)*(1-Math.exp(-dt*(power>charge?14:5)));if(to)aim={x:to.x,y:to.y};
    // Ready is one clear moment: eyes, streams and fingertip jump to full.
    const set=line?.state==='arming'&&line.progress>=1;if(set){charge=power=1;setAt??=t;}else if(line?.state!=='drawing')setAt=null;
    const tip=finger(t,line,f,beat,still);
    // The eyes fill either way. The rest needs the graphics card.
    if(!root.RVSpellGL?.layer)return false;
    const flowing=charge>.015&&aim&&!(tip&&single);
    if(!line&&!p?.miss&&!rite&&!flowing&&!tip?.live()&&!show.length&&!(gear&&!still&&t-gear.live<LINGER))return false;
    return root.RVSpellGL.layer(c,{alpha,bloom:.42+.16*beat,cast},(k,{use,patch,over,level})=>{
      // With less motion the clock stands still: the same smoke, line, hands and
      // circle, held like a picture. Nothing flickers, flies or falls.
      const {gl}=k,g=gear,clock=still?11.3:((t%600)+600)%600,soot=[],heat=[],threads=[],sparks=[];
      // 1. What the hand has drawn so far.
      if(line&&line.points?.length){
        const pts=line.points.length>1?curve([...line.points.slice(0,-1),pen]):[pen,pen];
        if(line.state==='drawing'||pts.length>2){const lit=.26+.74*unit(line.lit??1);chain(threads,pts,u=>.62+.62*ss(.72,1,u)+.25*beat,u=>lit*(.62+.5*ss(.6,1,u)));chain(soot,every(pts),u=>7.6+2.6*bass+3*sin(u*17+clock*2),1.35*lit);chain(heat,pts,2.4,u=>lit*(.40+.6*ss(.6,1,u)));drops(sparks,pts,clock,{rate:lit*(26+34*min(1,pts.length/30)+50*beat),k:.85*lit});}
        if(!tip)spray(sparks,{x:pen.x,y:pen.y,n:16,age:(clock*1.9)%1*.5,life:.5,seed:floor(clock*1.9)*47,speed:75+60*beat,lift:46,k:.9});
        if(!tip&&setAt!==null&&t-setAt<.6)spray(sparks,{x:pen.x,y:pen.y,n:46,age:t-setAt,life:.55,seed:floor(setAt*7)*47,speed:190,lift:20,k:1.2});
        if(!tip||line.state==='drawing'){soot.push([pen.x,pen.y,pen.x+.1,pen.y,5+4*power,.9]);heat.push([pen.x,pen.y,pen.x+.1,pen.y,3+4*power,.7+.3*power]);}
        if(!tip)threads.push([pen.x,pen.y,pen.x+.1,pen.y,1.7+2.3*power+.8*beat,1.05+.25*power]);
      }
      // 2. A line that was not a spell lets go, in full view, as grey ash.
      if(p?.miss?.points?.length>1){const u=unit((t-p.miss.at)/(p.miss.until-p.miss.at)),pts=curve(p.miss.points),lit=.26+.74*unit(p.miss.lit??1);if(u<.4)chain(threads,pts.map(q=>({x:q.x,y:q.y+30*u*u})),.7,.55*lit*(1-u/.4));drops(sparks,pts.map(q=>({x:q.x,y:q.y+30*u*u})),clock,{rate:90*lit*(1-u),k:.55*lit*(1-u),rise:1,size:.8});}
      // 3. Power on its way to the hand, or to both.
      if(flowing)for(const [q,side] of pair.length>1?[[pair[0],-1],[pair[1],1]]:[[aim,0]]){
        const s=streams(f,q,charge,clock,beat,side),dim=v=>whole<1?v.map(z=>[z[0],z[1],z[2],z[3],z[4],z[5]*whole]):v;
        threads.push(...dim(s.threads));soot.push(...dim(s.soot));heat.push(...dim(s.soot).map(v=>[v[0],v[1],v[2],v[3],v[4]*.6,v[5]*.7]));sparks.push(...dim(s.far));}
      // 4. Success.
      let o=null;
      if(rite&&still){
        // The line rests, the circle appears where it would have landed.
        o={...circle(TIME.down+3,head,mask),sway:0,burn:0,k:ss(.12,.42,age)*(1-ss(TIME.lock,TIME.gone,age))};
        const rest=1-ss(.16,.46,age);if(mine.line&&rest>0){chain(threads,mine.line,1.3,.95*rest);chain(soot,every(mine.line),7,1.2*rest);chain(heat,mine.line,2.2,.6*rest);}
      }else if(rite){
        o=circle(age,head,mask);
        if(mine.line){
          // The finished line flares, lets go of the hand and opens into the rim.
          const shut=ss(0,.16,age),n=mine.line.length,a=mine.line[0],b=mine.line[n-1],same=hypot(a.x-b.x,a.y-b.y)<90&&mine.element!=='lightning',m={x:(a.x+b.x)/2,y:(a.y+b.y)/2},gone=1-ss(TIME.written-.08,TIME.written+.14,age);
          if(gone>0){
            const pts=mine.line.map((q,i)=>{const u=i/(n-1),e=same?shut*max(0,1-min(u,1-u)*7):0,x=mix(q.x,m.x,e),y=mix(q.y,m.y,e),w=mine.from+mine.way*tau*u,s=seat(o,sin(w),-cos(w)),fly=ss(TIME.close+.10*u,TIME.written-.14+.10*u,age),lift=sin(fly*PI);
              return {x:mix(x,s.x,fly)+lift*sin(w)*16,y:mix(y,s.y,fly)-lift*(9+cos(w)*10),fly,z:s.z};});
            const run=age/.26,light=u=>gone*(.80+1.7*Math.exp(-(((u-run)*7)**2))+1.1*ss(.18,.30,age)*(1-ss(.32,.6,age))),veil=q=>min(shade(q,f,q.fly),q.z<0?1-.9*ss(.5,1,q.fly)*inside(q,f):1),calm=1-ss(TIME.close,TIME.close+.12,age);
            // The two ends stay together as the ring opens.
            chain(threads,pts,1.25+.9*ss(.16,.28,age)*(1-ss(.4,.8,age)*.5),u=>light(u)*veil(pts[floor(u*(n-1)+.5)]));
            if(calm>0){chain(soot,every(pts),mix(3,5.5,calm),gone*calm);chain(heat,pts,mix(1.2,2.4,calm),.5*gone*calm);}
            drops(sparks,pts.filter(q=>veil(q)>.6),clock,{rate:140*gone,k:1.1*gone,spreadX:60});
            const v=age-.20;if(v>0&&v<.7)for(let i=0;i<n;i+=9)spray(sparks,{x:pts[i].x,y:pts[i].y,n:7,age:v,life:.6,seed:mine.seed+i*17,speed:150,k:1.1*veil(pts[i])});
          }
        }
        // The rim sheds sparks and smoke. It starts at the front, under the chin,
        // and closes behind the head.
        const rim=[],N=40,part=o.open*PI;for(let i=0;i<=N;i++){const a=PI+mix(-part,part,i/N),q=seat(o,sin(a),-cos(a));rim.push({...q,behind:q.z<4&&inside(q,f)>.3});}
        const old=mine.rim&&t-mine.rim.t<=.25&&t>=mine.rim.t?mine.rim:{t,open:o.open};
        soot.push(...wisps(max(0,age-(t-old.t)),age,head,mask,{t:clock,bass}));
        if(o.open<1&&o.k>0)for(const s of [-1,1]){const tip=[];for(let j=0;j<=4;j++){const a=PI+s*PI*mix(max(0,old.open-.03),o.open,j/4);tip.push(seat(o,sin(a),-cos(a)));}const seen=o.k*(1-.9*(tip[4].z<4?inside(tip[4],f):0));chain(soot,tip,4.6,.8*seen);chain(heat,tip,2.4,.55*seen);
          // They light up with the circle, not before it.
          if(seen>.3)spray(sparks,{x:tip[4].x,y:tip[4].y,n:15,age:(clock*4)%1*.28,life:.34,seed:floor(clock*4)*31+s,speed:120,k:1.1*o.k});}
        mine.rim={t,open:o.open};
        drops(sparks,rim.filter(q=>!q.behind),clock,{rate:(60+90*o.wall+80*o.burn+60*beat)*o.k,k:o.k*(.9+.5*o.burn)*(1-ss(.8,1,o.burn)),spreadX:34,size:1.05});
        // The moment it lands
        const land=age-TIME.down+.04;if(land>0&&land<.8)for(let i=0;i<12;i++){const a=i*tau/12,q=seat(o,sin(a),-cos(a));if(q.z>0||inside(q,f)<.3)spray(sparks,{x:q.x,y:q.y,n:7,age:land,life:.7,seed:mine.seed+i*59,speed:170,cone:1.5,dir:-PI/2+(q.x-o.x)/o.R*.9,lift:150,k:1.1});}
        const w=wakes(f,age-TIME.armor,worn(mine.element));soot.push(...w.soot);sparks.push(...w.hot);
      }
      if(still)sparks.length=0;
      // --- the smoke moves
      const tint=mine?1:0,own=level?[180,320]:[W,H];if(soot.length||heat.length)g.live=t;
      const left=t-g.live,box=left<LINGER?cloud(t,soot.concat(heat)):null;
      gl.disable(gl.BLEND);
      if(still||jump||t-g.at>.8)wipe();
      if(box){
        if(g.mist?.w!==own[0]){k.drop?.(g.mist);g.mist=g.surface(...own);}
        const on=(s,wide)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,s.fb);gl.viewport(0,0,s.w,s.h);if(wide){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}};
        const pull=flowing&&pair.length<2?[aim.x,aim.y,charge*1.15,74]:o&&o.open<1?[o.x,o.y,.55,150]:[0,0,0,1],steps=still?0:level?1:max(1,min(3,Math.ceil(dt/.034)));
        for(let i=0;i<steps;i++){on(g.back,true);patch(k,g.flow,box,{uField:g.front.tex,uT:clock,uDt:dt/steps,uWind:1+.9*bass+.5*beat,uPull:pull});[g.front,g.back]=[g.back,g.front];}
        on(g.front);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);trace(soot,heat,g.soot,{uGrow:3.2,uTint:tint,uT:clock},use);g.at=t;
        gl.disable(gl.BLEND);on(g.mist,true);
        patch(k,g.smoke,box,{uField:g.front.tex,uT:clock,uK:whole*(1-ss(.95,LINGER,left))*(mine&&age<TIME.gone+LINGER+.3&&!line&&!flowing&&!show.length?1-ss(TIME.armor+.7,TIME.lock-.5,age):1)*(p?.miss?1-ss(.35,1,(t-p.miss.at)/(p.miss.until-p.miss.at)):1),uBeat:beat,uTurn:mine?ss(0,.40,age):0,uDeep:level?2:3,uInk:look.ink,uHot:look.hot,uEyes:f.eyes,uSafe:f.safe});
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,k.main.fb);gl.viewport(0,0,k.main.w,k.main.h);
      // --- back to front
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      const tex=o&&o.k>0?art(mine.element,age>.72):null;
      if(tex){
        mine.seen??=t;const near=seat(o,0,1),far=seat(o,0,-1),b=[W,H,0,0],tall=118*1.35*(.75+.6*beat)*(o.wall>0?1:0);
        for(let i=0;i<20;i++){const a=i*tau/20,q=seat(o,1.15*sin(a),-1.15*cos(a),i%2?o.gap:0);b[0]=min(b[0],q.x);b[1]=min(b[1],q.y);b[2]=max(b[2],q.x);b[3]=max(b[3],q.y);}
        patch(k,g.disc,[b[0]-4,min(b[1]-4,o.wall>0?far.y-tall:H),b[2]+4,b[3]+4],{uArt:tex,uC:[o.x,o.y],uR:o.R,uPhi:o.phi,uSway:o.sway,uT:clock,uOpen:o.open,uFrom:PI,uBurn:o.burn,uBeat:beat*ss(TIME.circle+1,TIME.circle+1.6,age)*(1-ss(TIME.lock-.6,TIME.lock,age)),uWall:o.wall,uGap:o.gap,uHeart:f.body[2]>0?1-ss(1.0,1.42,abs(o.phi)):1,
          uRelief:level?0:1,uEdge:[far.y-o.y,near.y-o.y],uLean:[cos(f.tilt),sin(f.tilt)],uK:o.k*(mine.seen-mine.at>TIME.circle+.03?ss(-.02,.14,t-mine.seen):1),uInk:look.ink,uHot:look.hot,uEnamel:look.enamel,uFace:f.head,uBody:f.body,uEyes:f.eyes,uSafe:f.safe});
      }
      if(box)patch(k,g.lay,box,{uSmoke:g.mist.tex});
      for(const q of show){
        const L=hypot(q.now[9].x-q.now[0].x,q.now[9].y-q.now[0].y);if(!(L>9))continue;const xs=q.now.map(v=>v.x),ys=q.now.map(v=>v.y),pad=L*.42;
        const close=pair.length?1:charge>.015&&aim?unit(1-hypot(q.now[8].x-aim.x,q.now[8].y-aim.y)/40):0,prog=g.palm;use(k,prog,{});const u=prog.at['uJ[0]'];if(u)gl.uniform2fv(u[0],new Float32Array(q.now.flatMap(v=>[v.x,v.y])));
        patch(k,prog,[min(...xs)-pad,min(...ys)-pad*1.2,max(...xs)+pad,max(...ys)+pad],{uL:max(L,.62*hypot(q.now[5].x-q.now[17].x,q.now[5].y-q.now[17].y)*1.5),uT:clock,uK:q.k*whole,uBeat:beat,uHeat:(pair.length?.95:.5)*close*charge,uInk:look.ink.map(v=>v*.62),uHot:look.hot.map(v=>v*.55)});
      }
      over();
      trace(threads,sparks,g.thread,{uGrow:7,uCore:mine?look.hot.map(v=>min(4,v*1.08+.25)):[3.5,3.0,2.1],uInk:look.ink,uHot:look.hot,uWide:look.wide,uT:clock,uFray:1.5},use);
      tip?.light(k,use);
    });
  }

  const soft=(c,pts,w,col,a)=>{c.globalAlpha=a;c.lineWidth=w;c.strokeStyle=col;c.beginPath();pts.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.stroke();};
  // --- the plain painter ----------------------------------------------------
  // For a computer without a usable graphics card, and for the moment before
  // the card is ready. The same order and the same light, stamped from a few
  // small pictures of torn smoke, one glow and the gilded engraving.
  let shapes;const tints=new Map(),arts=new Map();
  function cloth(){
    if(shapes!==undefined)return shapes;shapes=null;
    try{
      const N=72,v=(x,y,s)=>{const i=floor(x),j=floor(y),a=x-i,b=y-j,p=a*a*(3-2*a),q=b*b*(3-2*b),h=(m,n)=>hash(m*157+n*311+s);return mix(mix(h(i,j),h(i+1,j),p),mix(h(i,j+1),h(i+1,j+1),p),q);};
      const list=[0,1,2].map(id=>{
        const den=new Float32Array(N*N),pics=[0,1].map(()=>new root.OffscreenCanvas(N,N)),ink=pics.map(p=>p.getContext('2d')),data=ink.map(g=>g.createImageData(N,N));
        for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N*2-1,y=j/N*2-1,s=id*991,w=v(x*2+9,y*2+9,s)-.5,n=v(x*2.6+w+5,y*2.6-w+5,s+7)*.55+v(x*5.6+3,y*5.6+w*2+3,s+13)*.30+v(x*12+1,y*12+1,s+29)*.15;den[j*N+i]=ss(.10,.62,n*1.25-hypot(x,y)*.92+.22)*(1-ss(.78,.98,hypot(x,y)));}
        for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=(j*N+i)*4,d=den[j*N+i],up=den[max(0,j-5)*N+max(0,i-3)],low=den[min(N-1,j+5)*N+min(N-1,i+3)];data[0].data[o+3]=255*d*.86;data[1].data[o+3]=255*unit(d*(.16+1.5*max(0,low-up)));for(const q of data)q.data[o]=q.data[o+1]=q.data[o+2]=255;}
        ink.forEach((g,i)=>g.putImageData(data[i],0,0));return pics;
      });
      shapes=list;
    }catch{/* only the glow is left */}
    return shapes;
  }
  // The same smoke in the colours of one spell.
  function tint([deep,hot]){
    if(tints.has(deep))return tints.get(deep);const made={body:[],rim:[],glow:null};
    try{
      const paint=(pic,col)=>{const c=new root.OffscreenCanvas(pic.width,pic.height),g=c.getContext('2d');g.drawImage(pic,0,0);g.globalCompositeOperation='source-in';g.fillStyle=col;g.fillRect(0,0,c.width,c.height);return c;};
      const dark=deep.split(',').map(v=>floor(v*.10+4)).join(',');for(const [body,rim] of cloth()||[]){made.body.push(paint(body,`rgb(${dark})`));made.rim.push(paint(rim,`rgb(${deep})`));}
      const c=new root.OffscreenCanvas(48,48),g=c.getContext('2d'),r=g.createRadialGradient(24,24,0,24,24,24);for(const [at,col] of [[0,'255,250,236,1'],[.14,hot+',.95'],[.40,deep+',.36'],[1,deep+',0']])r.addColorStop(at,`rgba(${col})`);g.fillStyle=r;g.fillRect(0,0,48,48);made.glow=c;
    }catch{/* gradients below */}
    tints.set(deep,made);return made;
  }
  function plain(c,{t,p=null,head,mask=null,wings=null,beat=0,reduced=false,alpha=1}){
    const whole=wings?unit(wings.k??1):1,show=palms.filter(q=>q.k>.02);const f=figure(head,mask),tip=finger(t,p?.trace?.points?.length?p.trace:null,f,beat,reduced);if(!c||!p&&!show.length&&!tip?.live())return false;p||={};
    const base=c.globalAlpha*alpha,look=LOOK[p.element]||RAW,[deep,hot]=look.css,set=tint(look.css),clock=reduced?11.3:((t%600)+600)%600;let any=false;
    c.save();c.lineCap=c.lineJoin='round';
    const over=()=>{c.globalCompositeOperation='source-over';},add=()=>{c.globalCompositeOperation='lighter';};
    const stamp=(pic,x,y,r,k,turn)=>{if(!pic||!(k>.012)||!(r>.2)||!ok(x+y))return;c.globalAlpha=base*unit(k);if(turn===undefined)c.drawImage(pic,x-r,y-r,2*r,2*r);else{c.save();c.translate(x,y);c.rotate(turn);c.drawImage(pic,-r,-r,2*r,2*r);c.restore();}any=true;};
    const glow=(x,y,r,k)=>{if(set.glow)return stamp(set.glow,x,y,r,k);if(!(k>.012)||!ok(x+y))return;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${hot},.95)`);g.addColorStop(.35,`rgba(${deep},.4)`);g.addColorStop(1,`rgba(${deep},0)`);c.globalAlpha=base*unit(k);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);any=true;};
    // Puffs that rise, open and thin out. Bodies first, then their lit edges.
    const smoke=list=>{for(const lit of [0,1]){lit?add():over();for(const [x,y,r,k,id] of list){const u=reduced?.3+.4*hash(id+3):(clock*(.30+.25*hash(id+4))+hash(id+3))%1,s=ss(0,.22,u)*(1-u)**1.2*1.5;stamp((lit?set.rim:set.body)[floor(hash(id)*3)],x+(hash(id+5)-.5)*r*.7+sin(u*5+id)*r*.25,y-r*1.5*u,r*(.75+.75*u),k*s*(lit?1:.8),hash(id+1)*tau+(hash(id+2)-.5)*u*2);}}};
    // A burning thread: small lights of uneven size, never one flat stroke.
    const burn=(pts,k,size=1,step=2.6)=>{let L=0;for(let i=1;i<pts.length;i++)L+=hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);const n=min(240,max(2,Math.ceil(L/step))),q=spread(pts,n);add();q.forEach((v,i)=>{const z=.5+.5*sin(i*.9+clock*5+3*sin(i*.23-clock*2));glow(v.x+sin(i*.7+clock*3)*.5,v.y+cos(i*.53+clock*2.6)*.5,(3.1+2.3*z)*size,k*(.42+.5*z));});return L;};
    const cloudy=(pts,k,r=12)=>{const list=[];let L=0;for(let i=1;i<pts.length;i++)L+=hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);const n=min(90,max(1,Math.ceil(L/6.5)));spread(pts,max(2,n)).forEach((v,i)=>list.push([v.x,v.y,r*(.8+.5*hash(i+40)),k,i*7+3]));smoke(list);};
    // Without the small pictures the line itself still has to be readable.
    const rich=!!(set.glow&&set.body.length),bare=(q,k)=>{if(q.length<2)return;over();soft(c,q,15,'rgba(20,3,8,1)',base*.20*k);soft(c,q,8,`rgb(${deep})`,base*.34*k);add();soft(c,q,4.2,`rgb(${deep})`,base*.75*k);soft(c,q,1.5,`rgb(${hot})`,base*k);any=true;};
    const embers=list=>{add();for(const [, ,x,y,w,k] of list)glow(x,y,w*5.2,k*.9);};
    try{
      // A mask covers the camera, so its wearer's hands are shown: a body of
      // smoke round every finger, a warm palm and five lit fingertips.
      for(const q of show){const w=q.now,L=hypot(w[9].x-w[0].x,w[9].y-w[0].y),k=q.k*whole;if(!(L>9))continue;const near=wings?unit(wings.power):charge,list=[];
        for(let b=1;b<21;b+=4)for(let j=0;j<4;j++){const a=w[j?b+j-1:0],z=w[b+j],r=L*(b===17?.15:.18)*(1-.10*j);for(const m of j?[.5,1]:[.45,.8,1])list.push([mix(a.x,z.x,m),mix(a.y,z.y,m),r*(j?1:1.35),.62*k,b*11+j*5+floor(m*3)]);}
        smoke(list);add();glow((w[0].x+w[9].x)/2,(w[0].y+w[9].y)/2,L*(.62+.12*beat),k*(.34+.30*near));for(const i of [4,8,12,16,20])glow(w[i].x,w[i].y,L*(.24+.08*near),k*(.72+.28*near));}
      if(p.miss?.points?.length>1){const u=unit((t-p.miss.at)/(p.miss.until-p.miss.at));const lit=.26+.74*unit(p.miss.lit??1);if(!rich)bare(p.miss.points,lit*(1-u));else{cloudy(p.miss.points,.7*lit*(1-u));if(u<.4)burn(p.miss.points,.6*lit*(1-u/.4),.7,4);}}
      const l=p.trace;
      if(l){const q=l.points.at(-1)||l,x=l.x??q.x,y=l.y??q.y,k=l.state==='arming'?(l.progress>=1?1:.62*unit(l.progress)):.7;
        const lit=l.state==='drawing'?.26+.74*unit(l.lit??1):1;
        if(!rich)bare(l.points,lit);else if(l.points.length>1){const pts=curve(l.points);cloudy(pts,.85*lit);burn(pts,lit);}
        if(ok(x+y)&&!tip){if(rich)smoke([0,1,2,3].map(i=>[x,y,9+6*k,.7,i*13+90]));add();glow(x,y,11+15*k,.95);}
        // Light climbs from the shoulders and heart to the finger.
        add();if(f.known&&!tip&&ok(x+y))for(const [a,b] of [[f.x-f.sx,f.sy],[f.x+f.sx,f.sy],[f.x,min(H-6,f.sy+f.bh*.4)]]){const mx=(a+x)/2+(b-y)*.22*Math.sign(a-f.x||1),my=(b+y)/2,at=u=>{const v=1-u;return {x:v*v*a+2*v*u*mx+u*u*x,y:v*v*b+2*v*u*my+u*u*y};},q=Array.from({length:13},(_,i)=>at(i/12*k));
          if(rich){cloudy(q,.30*k,6);burn(q,.42*k,.62,4.6);add();}else{soft(c,q,6,`rgb(${deep})`,base*.16*k);soft(c,q,1.1,`rgb(${hot})`,base*.42*k);any=true;}for(let i=0;i<9;i++){const u=(i/9+clock*.55)%1,v=at(u*k);glow(v.x,v.y,3.5+4*u,.7*k*ss(0,.15,u));}}
      }
      if(tip?.plain(c,base))any=true;
      if(p.element&&p.age<TIME.gone){
        const o=reduced?{...circle(TIME.down+3,head,mask),sway:0}:circle(p.age,head,mask),k=reduced?ss(.12,.42,p.age)*(1-ss(TIME.lock,TIME.gone,p.age)):o.k*(1-o.burn);
        if(p.resolve?.points?.length>1&&p.age<.32){const q=p.resolve.points,left=1-ss(.12,.32,p.age);if(!rich)bare(q,left);else{cloudy(q,.8*left);burn(q,left,1.25);}if(p.age<.32){const e=q.at(-1);glow(e.x,e.y,26,1-p.age/.32);}}
        if(k>0&&c.drawImage){let pic=arts.get(p.element);if(pic===undefined){pic=null;try{pic=gild(p.element,look);}catch{/* the line and the light stay */}arts.set(p.element,pic);}
          const top=seat(o,0,-1).y,low=seat(o,0,1).y,cy=(top+low)/2,ry=max(3,(low-top)/2),rx=o.R*1.03,rows=reduced?1:o.open;
          if(pic){
            // Behind the head and shoulders, and only its written band in front.
            const area=(...cuts)=>{c.save();for(const cut of cuts){c.beginPath();c.clip(cut()||'nonzero');}over();c.globalAlpha=base*k;c.translate(o.x,cy);c.scale(rx,ry);if(!reduced)c.rotate(clock*.16);c.drawImage(pic,-1/.976,-1/.976,2/.976,2/.976);c.restore();};
            const all=()=>c.rect(-W,-H,3*W,3*H),half=far=>()=>{c.rect(-W,far?-H:cy,3*W,far?cy+H:2*H);},written=()=>{c.rect(-W,low+6-(2*ry+12)*rows,3*W,2*H);},inner=out=>()=>{if(out)all();c.ellipse(o.x,cy,rx*.79,ry*.79,0,0,tau);return 'evenodd';};
            const skull=()=>{all();if(f.known)c.ellipse(f.head[0],f.head[1],f.head[2],f.head[3],f.tilt,0,tau);return 'evenodd';};
            const trunk=()=>{all();const [x,y,z,w]=f.body;if(f.known&&z>0){const side=Array.from({length:9},(_,i)=>{const v=-.10+i*.17;return [z*(mix(.30,1,ss(-.10,.34,v))+.10*ss(.3,1.6,v)),y+v*w];});side.forEach(([a,b],i)=>i?c.lineTo(x+a,b):c.moveTo(x+a,b));for(const [a,b] of side.reverse())c.lineTo(x-a,b);c.closePath();}return 'evenodd';};
            area(written,half(true),skull,trunk);area(written,half(false),inner(false),skull,trunk);area(written,half(false),inner(true));any=true;
          }
          if(!reduced){const rim=[];for(let i=0;i<=30;i++){const a=PI+mix(-1,1,i/30)*PI*o.open,q=seat(o,sin(a),-cos(a));if(q.z>0||inside(q,f)<.3)rim.push(q);}const list=[];drops(list,rim,clock,{rate:44*o.k,k:k*.9,spreadX:34});embers(list);smoke(rim.filter((q,i)=>q.z>0&&i%3===0).map((q,i)=>[q.x,q.y,11,.42*k,i*17+7]));}}
      }
    }finally{c.restore();}
    return any;
  }
  // The engraving as an ordinary picture, for the plain painter.
  function gild(kind,look){
    const a=engrave(kind,512);if(!a)return null;const g=a.getContext('2d'),d=g.getImageData(0,0,512,512),v=d.data,[deep,hot]=look.css.map(s=>s.split(',').map(Number)),en=look.enamel;
    for(let i=0;i<v.length;i+=4){const m=v[i]/255,e=v[i+1]/255*(1-m),l=v[i+2]/255,y=(i/4/512|0)/512,s=.62+.38*sin(y*19);v[i]=min(255,m*246*s+e*en[0]*330+l*hot[0]);v[i+1]=min(255,m*176*s+e*en[1]*330+l*hot[1]*.9);v[i+2]=min(255,m*84*s+e*en[2]*330+l*hot[2]*.8);v[i+3]=min(255,255*max(m,e*.72,l));}
    g.setTransform(1,0,0,1,0,0);g.putImageData(d,0,0);return a;
  }
  // How strongly the eyes glow while power gathers. Nothing before it starts.
  // How much of the flying line shows at a place: almost nothing over the face.
  const shade=(q,f,fly)=>{if(!f.known)return 1;const [x,y,a,b]=f.mask?f.head:[f.x,f.face[1],f.w*.56,f.h*.60];return 1-.96*ss(.06,.34,fly)*(1-ss(.92,1.18,hypot((q.x-x)/a,(q.y-y)/b)));};
  const gaze=()=>charge;
  // While nobody casts: fetch the small files of the engravings, or gild them
  // where the plain painter has to do the work. One each time it is asked.
  function warm(free=true){
    if(gear){for(const kind of Object.keys(LOOK))if(!files.has(kind)){fetchSeal(kind);return false;}return true;}
    if(!root.OffscreenCanvas||root.RVSpellGL?.status?.().off===false)return true;
    if(!free)return false;
    if(shapes===undefined){cloth();return false;}
    for(const kind of Object.keys(LOOK))if(!arts.has(kind)){let pic=null;try{tint(LOOK[kind].css);pic=gild(kind,LOOK[kind]);}catch{/* drawn without it */}arts.set(kind,pic);return false;}
    return true;
  }
  return Object.freeze({TIME,LOOK,GLYPH,phase,after,equip,draw,plain,hands,wants,live,gaze,warm,clear,figure,circle,seat,inside,keep,wisps,shade,engrave,spread});
});
