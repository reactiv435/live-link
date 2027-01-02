// The light that gathers round a raised finger. Fine motes come in from every
// side, bend round the fingertip and write three crossed orbits there, tighter
// and brighter as the charge fills. At full charge everything falls into the
// tip, flashes once and stays on it as the pen. A finger that goes away early
// lets the motes drift off. Paint only: spell-trace.js decides what a finger,
// a charge and a line are, and this only ever reads its answer.
// The number of motes is fixed and nothing is made anew for a picture.
// Units: the 360 x 640 stage.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellFinger=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,PI,min,max,abs,sqrt,exp,floor}=Math,tau=PI*2,ok=Number.isFinite;
  const unit=x=>x>0?x<1?x:1:0,ss=(a,b,x)=>{x=unit((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}

  // --- the motes --------------------------------------------------------------
  // The first 54 write the orbits and stay. The next 150 stream in and are
  // taken up by the tip. The last 48 are thrown when it is ready.
  const RINGS=3,SEATS=18,ORBIT=RINGS*SEATS,FEED=150,SPARK=48,N=ORBIT+FEED+SPARK,ROW=12,ROOM=N+2;
  const ARMS=9,GONE=0,IN=1,LOOSE=2,CHARGE=.25;
  const f32=()=>new Float32Array(N);
  const X=f32(),Y=f32(),T1X=f32(),T1Y=f32(),T2X=f32(),T2Y=f32(),T3X=f32(),T3Y=f32(),AX=f32(),AY=f32(),VX=f32(),VY=f32();
  const U=f32(),R0=f32(),STEP=f32(),A0=f32(),BEND=f32(),PACE=f32(),LIT=f32(),NEAR=f32(),AGE=f32(),LIFE=f32(),SIZE=f32(),HUE=f32(),H1=f32(),H2=f32(),MODE=new Uint8Array(N);
  const data=new Float32Array(ROOM*ROW),view={data,n:0};
  // Few large cut stones, many fine grains. The same for every host.
  for(let i=0;i<N;i++){
    const h=hash(i*7+3),g=hash(i*11+5);H1[i]=hash(i*13+1);H2[i]=hash(i*17+9);
    SIZE[i]=i<ORBIT?(i%6===0?2.5:1.2+.6*h):h>.84?2.9+1.4*g:1.0+1.15*g*g;
    HUE[i]=i<ORBIT?.42+.5*g:g<.42?.05+.2*h:g<.74?.4+.2*h:.8+.2*h;
  }
  const FLAT=.36,TILT=[-.18,-.18+PI/3,-.18+2*PI/3],TC=TILT.map(cos),TS=TILT.map(sin),SPIN=[1,-1.16,1.07],turn=[0,2.1,4.2];
  let last=-Infinity,x=0,y=0,on=false,was='',q=0,aim=0,moved=0,full=false,flashes=0,flashAt=-Infinity,flash=0,wide=30,push=0,core=0,seed=0,alive=0,leap=0,clock=0,still=false,pulse=0;

  function clear(){MODE.fill(GONE);LIT.fill(0);on=full=false;was='';q=aim=core=flash=push=0;wide=30;alive=0;leap=0;view.n=0;last=flashAt=-Infinity;}
  // A mote sets off from where it is, so taking one up again is never a jump.
  function enter(i,px,py,wait){
    const dx=px-x,dy=py-y;MODE[i]=IN;U[i]=wait;STEP[i]=0;AX[i]=x;AY[i]=y;R0[i]=sqrt(dx*dx+dy*dy);A0[i]=Math.atan2(dy,dx);
    if(LIT[i]<.02){LIT[i]=0;put(i,px,py);VX[i]=VY[i]=0;}
  }
  function put(i,px,py){X[i]=T1X[i]=T2X[i]=T3X[i]=px;Y[i]=T1Y[i]=T2Y[i]=T3Y[i]=py;}
  // Nine bent arms, one from each side, and stray grains between them.
  function outside(i,near,wait){
    const n=++seed,a=(hash(n*3+i)<.24?hash(n*5+i)*tau:((i%ARMS)+.5+(hash(n*7+i)-.5)*.62)/ARMS*tau)+clock*.22,r=near?17+20*hash(n*9+i):i<ORBIT?42+24*hash(n*9+i):(74+78*hash(n*9+i))*(1-.38*q);
    PACE[i]=.75+.4*hash(n*11+i);BEND[i]=(i%ARMS===4||i%ARMS===7?-1:1)*(1.15+.95*hash(n*13+i));enter(i,x+cos(a)*r,y+sin(a)*r,wait);
  }
  function loose(i,life){MODE[i]=LOOSE;AGE[i]=0;LIFE[i]=life;const v=sqrt(VX[i]*VX[i]+VY[i]*VY[i]),k=v>105?105/v:1;VX[i]*=k;VY[i]*=k;}

  // One picture. state is '' (no finger), 'arming' or 'drawing'. f is the
  // measured face of spell-rite.js, so its eyes and mouth can be left free.
  function step(t,state,progress,px,py,lit,f,beat,reduced){
    if(!ok(t))return;if(t===last)return;
    if(t<last||t-last>.6)clear();
    const first=last===-Infinity,dt=first?1/60:min(.1,t-last);last=t;clock=((t%600)+600)%600;still=!!reduced;pulse=unit(beat);
    const here=(state==='arming'||state==='drawing')&&ok(px)&&ok(py);
    if(!here&&!alive&&!(core>.004)){on=false;was='';q=aim=0;full=false;view.n=0;return;}
    if(here){
      // A new finger somewhere else starts there. What is left of the old one drifts off.
      const dx=px-x,dy=py-y,e=sqrt(dx*dx+dy*dy);
      if(!on||e>170){if(on)for(let i=0;i<N;i++)if(MODE[i]===IN)loose(i,.5+.4*H1[i]);x=px;y=py;q=aim=0;moved=t;full=false;wide=30;push=0;on=false;core=min(core,.1);}
      // Small shakes are smoothed away, a real move is followed closely.
      else{const k=1-exp(-dt*(state==='drawing'?24+e*9:7+e*5));x+=dx*k;y+=dy*k;}
    }
    const set=here&&(state==='drawing'||progress>=1),want=!here?0:set?1:unit(progress);
    // The charge is told fifteen times a second. Between two answers it is
    // carried on at its own speed, but it is never shown full before it is,
    // and an answer that stays the same is soon shown as it is.
    if(want!==aim){aim=want;moved=t;}
    if(here){
      const wait=t-moved,guess=set?1:want>0?min(.96,want+min(.26,wait/CHARGE)*(1-ss(.09,.2,wait))):0;
      q+=(guess-q)*(1-exp(-dt*(set?46:guess>q?32:7)));if(!set)q=min(q,.965);
    }
    // Ready. At most two flashes a second, however nervous the finger is.
    if(set&&!full&&state==='arming'&&!still){push=-330;if(t-flashAt>=.55){flashAt=t;flashes++;burst();}}
    full=set;
    const since=t-flashAt;flash=here&&since<.5&&!still?ss(-.005,.035,since)*exp(-max(0,since-.03)*8.5):flash*exp(-dt*14);if(flash<.003)flash=0;
    // The orbits: wide while they fill, then pulled in and let go like a spring.
    const goal=(state==='drawing'?11:full?20:mix(44,24,q))*(1+.07*pulse);
    if(still){wide=goal;push=0;}else{let w=wide,v=push;for(let s=dt;s>1e-5;s-=1/120){const d=min(s,1/120);v+=((goal-w)*(full?620:260)-v*(full?26:30))*d;w=max(2.6,w+v*d);}wide=w;push=v;}
    const wind=still?0:dt*(state==='drawing'?8.5:full?5.6:2.6+6.4*q);for(let j=0;j<RINGS;j++)turn[j]=(turn[j]+wind*SPIN[j])%tau;
    core+=((!here?0:set?(state==='drawing'?.72+.2*unit(lit):1):.10+.55*q)-core)*(1-exp(-dt*(here?set?34:14:5.5)));
    const fresh=here&&!on;on=here;was=state;

    const e1=still?1:1-exp(-dt*52),e2=still?1:1-exp(-dt*30),e3=still?1:1-exp(-dt*15),ev=1-exp(-dt*26),drag=exp(-dt*2.3);
    let count=0,most=0;
    for(let i=0;i<N;i++){
      const ring=i<ORBIT;let ox=X[i],oy=Y[i],goalLit=0,k=24;
      if(MODE[i]!==IN&&here&&i<ORBIT+FEED&&!(still&&!ring)){
        // Take it up: from outside, or from wherever it is drifting.
        if(ring){if(MODE[i]===LOOSE){PACE[i]=1;BEND[i]=1.6;enter(i,X[i],Y[i],0);}else outside(i,false,0);}
        else if(MODE[i]===GONE){const some=state==='drawing'?i<ORBIT+22:full?i<ORBIT+34:true;if(some)outside(i,full,fresh?(i%5<3?0:-.5*H1[i]):-.22*H2[i]);if(fresh&&i%5<3)STEP[i]=.62+.38*H1[i];}
        ox=X[i];oy=Y[i];   // set down in the dark, so that is no way it went
      }
      if(MODE[i]===IN){
        if(!here){loose(i,ring?.55+.55*H1[i]:.40+.55*H1[i]);}
        else{
          let r,a,px1,py1;
          if(ring){
            const j=i%RINGS,n=floor(i/RINGS),order=(j*SEATS+n)/ORBIT,to=full?1:max(.40-.22*order,unit((q-.50*order)/.42)),u=U[i];
            U[i]=still?to:to>u?min(to,u+dt*(full?6.5:5.2)):max(to,u-dt*2.4);
            const v=U[i],e=v*v*(3-2*v);r=R0[i]*(1-e);a=A0[i]+BEND[i]*e*.9;
            const phase=n/SEATS*tau+turn[j],c=cos(phase)*wide,s=sin(phase)*wide*FLAT,z=sin(phase);
            px1=cos(a)*r+e*(c*TC[j]-s*TS[j]);py1=sin(a)*r+e*(c*TS[j]+s*TC[j]);NEAR[i]=z*e;
            // Each orbit runs behind one bright head, so it reads as a comet, not as a string of beads.
            const tail=((n/SEATS+(SPIN[j]>0?0:.5))%1),run=SPIN[j]>0?tail:1-tail;
            goalLit=(.22+.78*e)*(.34+.66*run*run)*(1+.30*z)*(.50+.62*q+(full?.25:0))*(state==='drawing'?.70+.3*unit(lit):1)*(1+.25*pulse);
          }else{
            U[i]+=dt*PACE[i]*(full&&state==='arming'&&since<.3?2.7:state==='drawing'?2.1:mix(1.05,2.35,q));
            // The first wave keeps step with the charge: when it is full, they are there.
            if(STEP[i]>0){const to=(.30+.70*q)*STEP[i];if(to>U[i])U[i]=min(to,U[i]+dt*3.1);}
            const u=U[i];if(u>=1){MODE[i]=GONE;LIT[i]=0;continue;}
            const v=max(0,u),e=v*(.42+.58*v);r=R0[i]*(1-e)+1.6;a=A0[i]+BEND[i]*(e*.75+.25*v);px1=cos(a)*r;py1=sin(a)*r;NEAR[i]=.75*sin(a*1.7+H1[i]*tau)*(1-e);
            goalLit=u<=0?0:ss(0,.12,u)*(1-ss(.93,1,u))*(.52+.18*q+.75*q*e)*(state==='drawing'?.55:full?.6:1);k=32;
          }
          // Near the tip it holds on tightly, far out it lags behind a moving hand.
          const hold=still?1:1-exp(-dt*mix(5+6*H2[i],46,unit(1.12-r/62)));AX[i]+=(x-AX[i])*hold;AY[i]+=(y-AY[i])*hold;
          X[i]=AX[i]+px1;Y[i]=AY[i]+py1;
          if(dt>.001){VX[i]+=((X[i]-ox)/dt-VX[i])*ev;VY[i]+=((Y[i]-oy)/dt-VY[i])*ev;}
        }
      }
      if(MODE[i]===LOOSE){
        AGE[i]+=dt;const u=AGE[i]/LIFE[i];if(u>=1){MODE[i]=GONE;LIT[i]=0;continue;}
        // Soft air: it slows down, rises a little and curls.
        const w=clock*1.7+H1[i]*9;VX[i]=VX[i]*drag+(sin(Y[i]*.045+w)*46+cos(X[i]*.031-w*.7)*22)*dt;VY[i]=VY[i]*drag+(cos(X[i]*.043+w)*40-26)*dt;
        if(!still){X[i]+=VX[i]*dt;Y[i]+=VY[i]*dt;}NEAR[i]*=drag;
        const left=(1-u)*(1-u)*(1+2*u);LIT[i]=min(LIT[i],LIT[i]*max(0,1-dt*1.1))*1;goalLit=-left;
      }
      if(MODE[i]===GONE)continue;
      if(goalLit>=0)LIT[i]+=(goalLit-LIT[i])*(still?1:1-exp(-dt*k));
      if(still){put(i,X[i],Y[i]);}
      else{T1X[i]+=(X[i]-T1X[i])*e1;T1Y[i]+=(Y[i]-T1Y[i])*e1;T2X[i]+=(T1X[i]-T2X[i])*e2;T2Y[i]+=(T1Y[i]-T2Y[i])*e2;T3X[i]+=(T2X[i]-T3X[i])*e3;T3Y[i]+=(T2Y[i]-T3Y[i])*e3;}
      count++;if(LIT[i]>.05){const dx=X[i]-ox,dy=Y[i]-oy,d=dx*dx+dy*dy;if(d>most)most=d;}
    }
    alive=count;leap=sqrt(most);pack(f,state);
  }
  // The gathered light answers: 48 sparks out of the tip, slowed by the air.
  function burst(){
    for(let j=0;j<SPARK;j++){const i=ORBIT+FEED+j,n=++seed,a=(j+.8*hash(n))/SPARK*tau*5,v=120+330*hash(n*3)*hash(n*5+1);MODE[i]=LOOSE;AGE[i]=0;LIFE[i]=.34+.44*hash(n*7);LIT[i]=1.15;put(i,x,y);VX[i]=cos(a)*v;VY[i]=sin(a)*v;NEAR[i]=hash(n*9)*2-1;}
  }
  // How much may show at a place: nearly nothing over the eyes and the mouth.
  function free(px,py,f){
    if(!f||!f.safe||!(f.safe[2]>0))return 1;const eyes=f.eyes,safe=f.safe,e=safe[2],m=safe[3];
    let a=(px-eyes[0])/(e*1.25),b=(py-eyes[1])/e,d=a*a+b*b;a=(px-eyes[2])/(e*1.25);b=(py-eyes[3])/e;d=min(d,a*a+b*b);a=(px-safe[0])/(m*1.3);b=(py-safe[1])/m;d=min(d,a*a+b*b);
    return d>=1.5625?1:mix(.08,1,ss(.70,1.25,sqrt(d)));
  }
  // 0 on the face, 1 beside it. A long red tail on skin looks like a scratch,
  // so there only short golden grains pass. Close to the tip the finger is in
  // front of the face and everything shows.
  function beside(px,py,f){
    const z=f?.face;if(!z||!(z[2]>0))return 1;
    const u=(px-z[0])/(z[2]*(f.mask?.56:.74)),v=(py-z[1])/(z[3]*.56),e=u*u+v*v;if(e>=1.26)return 1;
    const a=px-x,b=py-y;return max(ss(.82,1.12,sqrt(e)),1-ss(26,54,sqrt(a*a+b*b)));
  }
  // The list for the painters: head, three points of the tail, size, light,
  // colour, sort. Sort 0 is a mote, 1 the pen, 2 the flash.
  function pack(f,state){
    let n=0;
    for(let i=0;i<N;i++){
      if(MODE[i]===GONE)continue;let k=LIT[i];
      if(MODE[i]===LOOSE){const u=AGE[i]/LIFE[i];k*=(1-u)*(1-u)*(1+2*u);}
      if(!(k>.012))continue;const g=beside(X[i],Y[i],f),w=.30+.70*g;k*=free(X[i],Y[i],f)*(.38+.62*g);const o=n++*ROW,z=1+.34*NEAR[i],px=X[i],py=Y[i];
      data[o]=X[i];data[o+1]=Y[i];data[o+2]=px+(T1X[i]-px)*w;data[o+3]=py+(T1Y[i]-py)*w;data[o+4]=px+(T2X[i]-px)*w;data[o+5]=py+(T2Y[i]-py)*w;data[o+6]=px+(T3X[i]-px)*w;data[o+7]=py+(T3Y[i]-py)*w;
      data[o+8]=SIZE[i]*z;data[o+9]=k*1.4;data[o+10]=min(1,HUE[i]*.72+.36*q+.6*(1-g));data[o+11]=0;
    }
    const own=max(.6,free(x,y,f));
    if(core>.01)n=mark(n,2.8+3.4*core,core*own,state==='drawing'?1:q,1);
    if(flash>.01)n=mark(n,46+58*(1-exp(-(last-flashAt)*16)),flash*own,last-flashAt,2);
    view.n=n;
  }
  function mark(n,size,light,hue,sort){const o=n*ROW;for(let j=0;j<8;j+=2){data[o+j]=x;data[o+j+1]=y;}data[o+8]=size;data[o+9]=light;data[o+10]=hue;data[o+11]=sort;return n+1;}

  // --- on the graphics card ---------------------------------------------------
  const HEADER=`#version 300 es
precision highp float;precision highp sampler2D;
`;
  // A mote is a strip along its own way: a cut grain in front, a tail behind.
  const VERT=HEADER+`layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;layout(location=2) in vec4 aC;uniform vec2 uStage;
out vec2 vQ;out float vV;flat out vec4 vC;
vec2 way(float v){float w=1.-v;return aA.xy*w*w*w+aA.zw*3.*w*w*v+aB.xy*3.*w*v*v+aB.zw*v*v*v;}
void main(){float side=float(gl_VertexID&1)*2.-1.,s=aC.x;int j=gl_VertexID>>1;vec2 at;vC=aC;
 if(aC.w>.5){float m=aC.w<1.5?s*5.:s;vQ=vec2(side,j==0?-1.:1.)*m;if(j>1)vQ.y=m;at=aA.xy+vQ;vV=0.;}
 else{float v=max(0.,float(j-1)/8.),L=length(aB.zw-aA.xy);vec2 d=way(min(1.,v+.06))-way(max(0.,v-.06));float l=length(d);
  vec2 dir=L<.4||l<1e-4?vec2(0.,1.):d/l;float w=s*2.7;at=way(v);if(j==0)at-=dir*w;at+=vec2(-dir.y,dir.x)*side*w;if(j==9)at+=dir*w*step(L,.4);
  vQ=vec2(side*w,j==0?w:-v*L-(j==9?w*step(L,.4):0.));vV=v;}
 gl_Position=vec4(at.x/uStage.x*2.-1.,1.-at.y/uStage.y*2.,0.,1.);}`;
  const FRAG=HEADER+`in vec2 vQ;in float vV;flat in vec4 vC;out vec4 o;uniform float uT;
const vec3 RUBY=vec3(2.7,.07,.17),CRIMSON=vec3(3.3,.40,.16),GOLD=vec3(3.4,1.95,.55),WHITE=vec3(3.7,3.2,2.35);
vec3 ink(float h){return h<.5?mix(RUBY,CRIMSON,h*2.):mix(CRIMSON,GOLD,h*2.-1.);}
void main(){float s=vC.x,k=vC.y,h=vC.z;
 if(vC.w<.5){
  float r2=dot(vQ,vQ)/(s*s),cut=abs(vQ.x)*1.25+abs(vQ.y)*.8;float big=smoothstep(1.1,1.7,s);
  float grain=exp(-r2*2.6),stone=smoothstep(s*1.15,s*.75,cut)*(.55+.6*step(0.,vQ.x*vQ.y)),head=mix(grain,max(grain*.9,stone),big);
  float w=s*mix(.62,.16,vV),t=exp(-vQ.x*vQ.x/(w*w))*pow(1.-vV,1.8)*step(vQ.y,0.);
  vec3 c=mix(ink(h),WHITE,clamp(grain*grain*1.1,0.,.9))*head*1.15+ink(min(1.,h*.62+.34))*t*.60;
  float shade=max(exp(-r2*.5)*.62,t*.22)*min(1.,k*1.2);
  o=vec4(c*k,shade*smoothstep(2.7,2.1,abs(vQ.x)/s));return;}
 if(vC.w<1.5){
  // The pen: a ruby cut like a drop of light, a gold edge, a white heart.
  vec2 p=vQ/s;float d=abs(p.x)*1.32+abs(p.y)*.86,in1=smoothstep(1.28,1.12,d),table=smoothstep(.66,.56,d);
  float a=uT*1.3,f=.5+.5*sin(a+(p.x>0.?1.6:0.)+(p.y>0.?2.9:.4)),edge=exp(-pow((d-1.14)/.13,2.)),ridge=exp(-abs(p.x)*9.)+exp(-abs(p.y)*9.);
  float full=smoothstep(.75,1.,h),heart=exp(-dot(p,p)*2.4),ray=exp(-abs(p.x)*7.-abs(p.y)*.85)+exp(-abs(p.y)*7.-abs(p.x)*1.05);
  vec3 gem=RUBY*(.34+.50*f)*in1+CRIMSON*table*.20*(1.-f)+GOLD*edge*.62+GOLD*ridge*in1*.16;
  vec3 c=gem*full+WHITE*heart*mix(.60,.20,full)+mix(GOLD,CRIMSON,full*.5)*ray*mix(.42,.26,full)*(1.-smoothstep(3.2,5.,max(abs(p.x),abs(p.y))));
  o=vec4(c*k,max(in1*.92*full,exp(-dot(p,p)*.32)*.40)*min(1.,k*1.3));return;}
 // Ready: long thin blades of light, once.
 float a=.35+h*.5;vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*vQ/s;vec2 q=abs(p),e=abs(mat2(.7071,.7071,-.7071,.7071)*p);
 float b=pow(max(0.,1.-q.x),2.4)*exp(-q.y*mix(24.,70.,q.x))+pow(max(0.,1.-q.y),2.4)*exp(-q.x*mix(24.,70.,q.y));
 b+=.55*(pow(max(0.,1.-e.x*1.7),2.2)*exp(-e.y*60.)+pow(max(0.,1.-e.y*1.7),2.2)*exp(-e.x*60.));
 float heart=exp(-dot(p,p)*150.);vec3 c=mix(CRIMSON,mix(GOLD,WHITE,clamp(b*1.1-.35,0.,1.)),clamp(b*2.2,0.,1.))*b*.95+WHITE*heart*.40;o=vec4(c*k,0.);}`;
  let gear=null;
  function equip(k,{program}){
    const {gl}=k,vao=gl.createVertexArray(),buf=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,ROW*4,i*16);gl.vertexAttribDivisor(i,1);}
    gl.bindVertexArray(null);gear={k,vao,buf,prog:program(VERT,FRAG),values:{uStage:[360,640],uT:0}};
  }
  // Into the picture that is being painted. One call for everything.
  function light(k,use){
    if(!gear||gear.k!==k||!view.n)return false;const {gl}=k;gear.values.uT=still?1:clock;use(k,gear.prog,gear.values);
    gl.bindVertexArray(gear.vao);gl.bindBuffer(gl.ARRAY_BUFFER,gear.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,view.n*ROW);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,20,view.n);return true;
  }
  // --- without one ------------------------------------------------------------
  const INK=['rgb(236,28,60)','rgb(255,92,44)','rgb(255,190,92)'];
  function plain(c,alpha=1){
    if(!view.n||!c)return false;c.save();c.lineCap='round';
    try{
      for(let i=0;i<view.n;i++){
        const o=i*ROW,s=data[o+8],k=unit(data[o+9])*alpha,h=data[o+10],sort=data[o+11],px=data[o],py=data[o+1];
        if(sort===0){
          c.globalCompositeOperation='source-over';c.globalAlpha=k*.8;c.strokeStyle=INK[min(2,floor(h*3))];c.lineWidth=s*1.1;c.beginPath();c.moveTo(data[o+6],data[o+7]);c.quadraticCurveTo(data[o+4],data[o+5],px,py);c.stroke();
          c.globalCompositeOperation='lighter';c.globalAlpha=k;c.strokeStyle='rgb(255,232,196)';c.lineWidth=s*1.5;c.beginPath();c.moveTo(px,py);c.lineTo(px+.01,py);c.stroke();
        }else{
          const m=sort===1?s*2.1:s;c.globalCompositeOperation='lighter';c.globalAlpha=k;
          for(let j=0;j<2;j++){c.strokeStyle=j?'rgb(255,240,214)':INK[1];c.lineWidth=j?.9:2.6;c.beginPath();c.moveTo(px-m*.8,py);c.lineTo(px+m*.8,py);c.moveTo(px,py-m);c.lineTo(px,py+m);c.stroke();}
        }
      }
    }finally{c.restore();}
    return true;
  }
  return Object.freeze({step,equip,light,plain,clear,look:()=>view,live:()=>alive>0||core>.02,
    stats:()=>({x,y,q,ready:full,flash,flashes,core,wide,alive,leap,state:was})});
});
