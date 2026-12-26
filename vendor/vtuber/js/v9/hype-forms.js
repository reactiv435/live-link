// HYPE EVOLUTION (Ryan, Dec 24 evening, 93 and 99): as the hype bar fills, the host changes form. One form per level:
//   1 FIRST LIGHT  a thin glowing line closes round the edge of the host's own face as the bar fills
//   2 EYES AWAKE   a bright line, light inside the eyes, energy creeping in from the edge
//   3 FIRE SKIN    flames on the line, energy across the skin
//   4 WILDFIRE     the same fire, a step brighter
//   5 RUBY CRYSTAL the skin of a mask is cut into crystal with gold seams (a 3D host keeps its own skin)
//   6 FINAL FORM   a big burst, then white gold, rays and a second ring for as long as the hype holds
// The same on every look: the camera face (its landmarks), a mask (its own face mesh or head) and a 3D host (its head).
// Face and eyes only. Eyes and mouth stay clear. Falling hype steps down slowly, without a burst.
//   RVHypeForms.paint(c,{hype,t,blocked,box})   every stage frame, from song-hype.js, 720 x 1280 units -> still moving?
//   RVHypeForms.bar(c,hype,box,t)               the sparks of the bar
//   RVHypeForms.force({rank,progress}|null)     tests and pictures only
// The first two forms are the supercharge's own (js/v9/spell-forms.js), so hype and magic look like one thing. The skin forms above
// them are painted here. Without a graphics card the shared ones do all of it; without that file this one does.
// No network, files, storage, camera or sound. The one drawing program is asked for in quiet moments, long before it is needed.
(function(root,make){
  'use strict';
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.RVHypeForms=api.create(root);root.RVHypeForms.install();}
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const TAU=Math.PI*2,N=64,ok=Number.isFinite;
  const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const NAMES=['','FIRST LIGHT','EYES AWAKE','FIRE SKIN','WILDFIRE','RUBY CRYSTAL','FINAL FORM'];
  const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
  const PROFILE=[10,151,9,8,168,6,197,195,5,4,1,2,164,0,17,18,200,199,175,152];
  const LIDS=[[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]];
  const hash=(a,b)=>{let k=Math.imul((a|0)+101,0x45d9f3b)^Math.imul((b|0)+7,0x119de1f3);k=Math.imul(k^(k>>>16),0x45d9f3b);return((k^(k>>>15))>>>0)/4294967296;};

  // ---- the ladder: hype in, form out. Numbers only.
  function ladder(){
    const s={form:0,level:0,from:0,burst:-1,title:0,name:'',close:0,show:1};
    let rise=-99,long=1.05,low=null,last=null,asked=0;
    return{state:()=>s,
      /** another look: it starts in the form the room has now, not in what the last look still wore */
      fit(){s.form=s.level=s.from=asked;s.burst=-1;s.title=0;s.show=1;s.name=NAMES[asked];rise=-99;low=null;},
      step(t,hype){
      const want=hype?clamp(Math.round(hype.rank)||0,0,6):0,dt=last===null?0:clamp(t-last,0,.1);last=t;
      if(want>s.form&&t-rise>=Math.max(long,1.15)){
        s.from=s.show<.5?0:s.level;s.show=1;s.form=want;rise=t;low=null;long=want===6?2.3:1.05;s.name=NAMES[want];
      }
      else if(want>s.form&&t-rise<.55){s.form=want;s.name=NAMES[want];if(want===6)long=2.3;}      // the count is still climbing: one change, with the right name
      asked=want;
      const u=(t-rise)/long;
      if(u<1){s.burst=u;s.level=s.from+(s.form-s.from)*ease(u);}
      else{
        s.burst=-1;
        if(want<s.form){
          if(low===null)low=t;
          // the song has ended or a new one begins: the whole form goes out at once and softly. It never walks back through the others
          if(want===0||want<s.form-1.5||s.show<1){if(t-low>.8){s.show=1-ease((t-low-.8)/.6);if(!(s.show>.001)){s.form=s.level=s.from=want;s.show=want?0:1;s.name=NAMES[want];low=null;}}}
          else if(t-low>1.2){s.level=Math.max(want,s.level-.55*dt);s.form=Math.max(want,Math.ceil(s.level-.02));}
        }else{low=null;s.show=Math.min(1,s.show+dt*2);s.level=Math.min(s.form,s.level+.8*dt);}
      }
      const age=t-rise;s.title=s.form&&age<2.6?ease(age/.22)*ease((2.6-age)/.4):0;
      const full=want===1?.3+.7*clamp(hype.progress||0):want?1:s.close;
      s.close+=(full-s.close)*(1-Math.exp(-dt*3));
      return s;
    }};
  }

  // ---- the edge of a face as 64 distances from its middle, whatever the points are: a ring of landmarks or a cloud
  const raw=new Float32Array(N);
  function contour(points,cx,cy,out=new Float32Array(N)){
    raw.fill(0);let seen=0;
    for(const p of points){
      const x=p[0]-cx,y=p[1]-cy,r=Math.hypot(x,y);if(!(r>0)||!ok(r))continue;
      const i=Math.round((Math.atan2(y,x)/TAU+.5)*N)%N;if(!raw[i])seen++;if(r>raw[i])raw[i]=r;
    }
    if(seen<5)return null;
    let a=0;while(!raw[a])a++;
    for(let n=0,i=a;n<N;){let g=1;while(!raw[(i+g)%N])g++;const p=raw[i%N],q=raw[(i+g)%N];for(let k=1;k<g;k++)out[(i+k)%N]=p+(q-p)*k/g;out[i%N]=p;n+=g;i+=g;}
    const at=i=>out[(i+N)%N];
    for(let i=0;i<N;i++){const p=at(i-1),q=at(i),r=at(i+1);raw[i]=Math.max(Math.min(p,q),Math.min(Math.max(p,q),r));}
    for(let i=0;i<N;i++)out[i]=.25*raw[(i+N-1)%N]+.5*raw[i]+.25*raw[(i+1)%N];
    return out;
  }

  /** the same for a closed ring in order, and the profile line of a turned head: the farthest crossing of every ray. Nothing bows outward */
  function trace(ring,line,cx,cy,out=new Float32Array(N)){
    for(let i=0;i<N;i++){
      const a=(i/N-.5)*TAU,ux=Math.cos(a),uy=Math.sin(a);let best=0;
      for(let l=0;l<2;l++){const L=l?line:ring;if(!L)continue;
        for(let n=l?1:0;n<L.length;n++){
          const p=L[n?n-1:L.length-1],q=L[n],x=p[0]-cx,y=p[1]-cy,vx=q[0]-p[0],vy=q[1]-p[1],den=ux*vy-uy*vx;if(Math.abs(den)<1e-9)continue;
          const far=(x*vy-y*vx)/den,s=(x*uy-y*ux)/den;if(s>=0&&s<=1&&far>best)best=far;
        }}
      if(!(best>0))return null;raw[i]=best;
    }
    for(let i=0;i<N;i++)out[i]=.18*raw[(i+N-1)%N]+.64*raw[i]+.18*raw[(i+1)%N];
    return out;
  }
  /** what stands out of the edge on the far side of a turned head belongs inside it: nose, lips, cheek. One soft line round them, no notch */
  function wrap(out,all,cx,cy,turn){
    const far=Math.atan2(turn[1],turn[0]);
    for(const p of all){const x=p[0]-cx,y=p[1]-cy,r=Math.hypot(x,y)*1.02,b=Math.atan2(y,x);if(Math.cos(b-far)<.1)continue;
      const i=Math.round((b/TAU+.5)*N);for(let j=-1;j<=1;j++){const n=(i+j+N)%N;if(r>out[n])out[n]=r;}}
    // a dent between two parts that stand out is filled: the straight line between its shoulders
    const at=(n,r)=>{const b=(n/N-.5)*TAU;return[Math.cos(b)*r,Math.sin(b)*r];},was=out.slice();
    for(let i=0;i<N;i++){const b=(i/N-.5)*TAU;if(Math.cos(b-far)<.1)continue;let best=was[i];
      for(let l=1;l<=5;l++)for(let r=1;r<=5;r++){const p=at((i-l+N)%N,was[(i-l+N)%N]),q=at((i+r)%N,was[(i+r)%N]),vx=q[0]-p[0],vy=q[1]-p[1],den=Math.cos(b)*vy-Math.sin(b)*vx;if(Math.abs(den)<1e-9)continue;const v=(p[0]*vy-p[1]*vx)/den;if(v>best)best=v;}
      out[i]=best;}
    for(let k=0;k<2;k++){for(let i=0;i<N;i++)raw[i]=.22*out[(i+N-1)%N]+.56*out[i]+.22*out[(i+1)%N];out.set(raw);}
    return out;
  }
  /** where the name of a form stands, in stage units: under the chin, else over the bar, else nowhere. Never on the face */
  function nameAt(top,low,box,size){
    const hit=v=>box&&v+size*.8>box.y-8&&v-size*.8<box.y+box.h+8,y=low+34+size*.6;
    if(y<=1060&&!hit(y))return y;
    const over=Math.min(box?box.y:1e4,top)-24-size*.6;return over>=70?over:null;
  }
  const glow=form=>[0,0,.8,1.02,1.57,2.27,3.07][form]||.4*(form>0);      // how bright the eyes are: the numbers in the shader

  // ---- the bar: sparks thrown from the place it is filled to. A function of the time only.
  const MANY=[0,4,6,9,12,16,50];
  function track(box){const u=box.w/576;return box.small||box.h<80?{x:box.x+176*u,y:box.y+32*u,w:379*u,h:14*u}:{x:box.x+226*u,y:box.y+73*u,w:329*u,h:18*u};}
  function sparks(f,box,t,beat=0){
    const rank=clamp(f?.rank|0,0,6);if(!rank||!box)return[];
    const b=track(box),fill=b.w*(rank===6?1:clamp((rank-1+(f.progress||0))/5)),tip=b.x+Math.max(3,fill),n=MANY[rank]+Math.round(20*clamp(f.wave||0)),list=[];
    for(let i=0;i<n;i++){
      const life=.75+.85*hash(i,1),c=t/life+hash(i,2),g=Math.floor(c),k=c-g,h=q=>hash(i*31+q,g),front=i%5<3;
      const x=(front?tip-4*h(3):b.x+fill*h(3))+(h(4)-(front?.62:.5))*(front?92:30)*k*(1+.35*beat),lift=rank<6?6+13*h(5):(front?22:10)+(front?52:30)*h(5);      // below MYTHIC they stay under the words
      const y=b.y+(front?b.h*h(6):0)-lift*k*(1.25+.25*beat)+(front?30:8)*k*k;
      list.push({x:clamp(x,24,656),y,s:(1.1+2.7*h(7)*(front?1:.7))*(1-.55*k)*(1+.35*beat),a:Math.pow(Math.sin(Math.PI*Math.min(1,k*1.02)),.7)*(.55+.45*Math.sin(t*(9+9*h(8))+i)),hot:h(9)*(1-k*.7),front});
    }
    for(const p of list)p.a=clamp(p.a);
    return list;
  }

  // The heavy part is a picture of its own: smaller, and new at most 15 times a second. The light, the line and the sparks run over it.
  const VS=`#version 300 es
out vec2 vP;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=vec2(c.x,-c.y);gl_Position=vec4(c,0.,1.);}`;
  const SETTING=`float arc(int i){i&=63;return uA[i>>2][i&3];}
float lit(vec3 n){return room(vec3(2.*n.z*n.xy,2.*n.z*n.z-1.));}
// cut ruby: what it mirrors, what comes back through it, and the light that burns behind it
vec3 cutRuby(vec3 n,float fire){float s1=lit(n),s2=lit(normalize(vec3(-n.xy*1.5,n.z)));
 return mix(vec3(.055,0.,.008),vec3(1.05,.012,.055),smoothstep(.10,.74,.42*s1+.55*s2))+vec3(1.15,.30,.05)*fire+vec3(.85,.50,.12)*fire*fire+vec3(1.,.80,.66)*min(pow(max(s1-.44,0.)*1.6,3.),.8);}
// THE SETTING: a jeweller's frame that is built up round the face, one part with every level. It never lies on the face.
//   1 an engraved gold wire   2 a black chrome band of cut rubies   3 a fire of ruby crystal behind it   4 a gear rim, and the fire stands tall   5 gold blades
vec4 setting(vec2 p,float r,float a,float s,float d,float far,float bare,float l1,float l2,float l3,float w4,float l5){
 float deep=1.-.45*smoothstep(.12,.92,far),e=d/deep;if(e>1.02||d<-.26)return vec4(0.);
 float f=(a/6.2831853+.5)*64.;int i=int(floor(f));float x0=arc(i),x1=arc(i+1);x1+=step(x1,x0-.5);float u=fract(mix(x0,x1,fract(f))-uChin);
 bool one=u<uTop;float t=one?u/uTop:(1.-u)/(1.-uTop),len=one?uLen.x:uLen.y,px=.0056/uU;
 float q=1./sqrt(1.+s*s);vec2 ur=p/r,ua=vec2(-ur.y,ur.x),out2=(ur-s*ua)*q,up2=(ua+s*ur)*q*(one?1.:-1.);
 // open at the crown for the Masks with a brain, a halo over the ears for a 3D host, else closed
 float hi=mix(1.02,.735,uCrown),lo=mix(-1.,.395,bare),end=mix(hi,hi*min(uClose,1.),step(uClose,.995)),on=smoothstep(px,-px,(t-end)*len)*mix(smoothstep(-px,px,(t-lo)*len),smoothstep(lo,lo+.20,t),bare);
 float beat=.70+.45*uBeat,chase=exp(-pow((fract(t*.9-uT*.30)-.5)/.085,2.));
 vec3 au=vec3(1.,.61,.24),col=vec3(0.);float cov=0.;
 // the light behind the head
 float back=l1*(d>0.?exp(-e*mix(9.,3.6,l3)):exp(d*22.)*.55)*mix(1.,.55,uCrown*smoothstep(.72,.95,t))*mix(1.,smoothstep(lo-.14,lo+.05,t),bare)*mix(1.,smoothstep(end+.02,end-.26,t),step(uClose,.995));
 vec3 add=mix(vec3(.70,.16,.05),vec3(1.,.13,.05),l2)*back*(.72+.04*l2+.12*l3+.10*w4)*(.8+.5*uBeat);
 // the crystal fire: tiers of cut tongues that lean up toward the crown, hot at the root
 if(l3>0.&&e>.05){
  float n=9.,w=len/n,env=(.42+.58*smoothstep(0.,.62,t))*mix(1.,smoothstep(hi+.03,hi-.13,t)*.55+.45,uCrown);
  for(int j=2;j>=0;j--){float z=float(j);if(j==2&&w4<=0.)continue;
   float y0=e-.13,x=t*n+z*.5-.17*step(1.5,z)-(y0*(.30+.12*z)+y0*y0*.75)/w*smoothstep(0.,.12,t),k=floor(x),id=h1(vec2(k,z*7.+(one?1.:9.)));
   float sh=.30+.12*z+1.5*max(y0,0.),grow=j==2?w4:l3,H=env*grow*(.17+.10*z+w4*(.07+.075*z)+.03*l5)*(.74+.52*id)*(1.+.07*sin(uT*(1.3+id)+id*40.)+.09*uBass);if(H<.01)continue;
   float y=y0/H;if(y<-.5||y>1.)continue;float yy=max(y,0.),lx=(x-k-.5)*w,hw=.52*w*pow(1.-yy,.80)*(.80+.55*yy),seam=hw-abs(lx),side=lx>0.?1.:-1.,sl=sh*side*smoothstep(0.,.12,t)+.52*w*(.55*pow(1.-yy,.80)-.80*(.80+.55*yy)*pow(max(1.-yy,.02),-.20))/H*step(0.,y),ps=px*sqrt(1.+sl*sl),m=smoothstep(-ps*.55,ps*.95,seam)*on;if(m<=0.)continue;
   float rimF=step(seam,hw*.36),nick=step(.42+.2*id,yy);
   vec3 N=normalize(vec3(up2*side*(.42+.62*rimF)+out2*(mix(-.34,.44,nick)+.25*rimF),.80));
   float hot=exp(-max(e-.062-.105*l2-.02*w4,0.)*mix(9.,6.,w4))*(1.05+.25*w4)*(beat+.5*chase)*(1.-.12*z)*(.72+.28*side*(rimF>.5?-1.:1.));
   hot+=(.30+.45*w4)*smoothstep(.15,.95,yy)*pow(.5+.5*sin(yy*5.-uT*4.2+id*40.),2.)*(1.-.2*l5);      // heat that runs up the blade and leaves it at the tip
   vec3 g=cutRuby(N,hot)*(1.-.20*z);
   g+=mix(vec3(1.,.36,.14),vec3(1.,.80,.42),max(1.-yy,l5))*exp(-pow((seam-ps*.7)/ps,2.))*(.45+.35*l5)*(1.-.25*z);      // the lit edge of the cut
   g+=vec3(1.,.50,.18)*exp(-pow(lx/(px*.9),2.))*.40*(1.-yy);
   if(bare*l5>0.)g=mix(g,polished(lit(N)*1.25+.30,vec3(1.,.70,.26))+vec3(1.,.62,.20)*.18*beat,bare*l5*smoothstep(.34,.56,yy));      // a 3D host has no plates on the skin: its crown is tipped with gold
   col=mix(col*(1.-.35*smoothstep(-.05,0.,seam)*on),g,m);cov=max(cov,m*.96);
  }
 }
 // the fire itself: light that licks off the tips and runs away upward
 if(l3>0.&&e>.09){float reach=(.34+.46*w4)*(.45+.55*smoothstep(0.,.60,t))*mix(1.,smoothstep(hi+.05,hi-.12,t),uCrown)*(.9+.25*uBass),x=(e-.09)/reach;
  if(x<1.3){vec2 q=vec2((t*len-e*.55)*5.6+(one?0.:31.),e*2.1-uT*1.75);q.x+=.55*sin(e*5.5-uT*2.6+q.x*.7);float f=.62*n2(q)+.38*n2(q*vec2(2.2,1.7)+vec2(3.1,-uT*1.2)),v=smoothstep(.0,.40,f-.19-.39*x)*smoothstep(.09,.20,e)*smoothstep(px,-.06,(t-hi)*len)*mix(1.,smoothstep(lo+.02,lo+.24,t),bare);
   vec3 fl=heat(v*(1.30-.62*x))*v*(.85+.3*uBeat)*(1.-.40*l5);add+=fl*(.85+.55*w4);col=mix(col,fl*1.25,cov*v*smoothstep(.12,.55,x)*(.45+.30*w4)*(1.-.5*l5));}}
 // the gear rim
 float band=.062+.105*l2;
 if(w4>0.&&e>band-.02&&e<band+.10){float n=16.,w=len/n,x=abs(fract(t*n)-.5)*w,lo2=band+w4*.026-e,up3=band+w4*.060-e,fl=(w*.27-x-(e-band)*.35)*.94,ed=max(lo2,.012-length(max(vec2(.012-up3,.012-fl),0.))),m=smoothstep(-px*.7,px*.7,ed)*on;
  if(m>0.){vec3 N=normalize(vec3(out2*mix(.75,.05,smoothstep(0.,.016,ed)),.8));vec3 g=vec3(.020,.017,.022)+vec3(.62,.60,.66)*pow(lit(N),1.6)*.55;g=mix(g,polished(lit(N)+.38,au),smoothstep(.013+px*.7,.013-px*.7,ed));col=mix(col,g,m);cov=max(cov,m);}}
 // the band of rubies
 if(l2>0.&&e>.03&&e<band+px*2.){
  float m=smoothstep(px*.6,-px*.6,e-band)*on,mid=.062+.0525*l2,hb=.0525*l2,y=(e-mid),n=10.,w=len/n,x=t*n,k=floor(x),lx=(fract(x)-.5)*w,id=h1(vec2(k,one?3.:4.));
  vec3 N=normalize(vec3(out2*(y/max(hb,.001))*.5,.8));vec3 g=vec3(.016,.012,.016)+vec3(.55,.52,.58)*pow(lit(N),2.)*.35;
  float wire=abs(abs(y)-hb+.009)/.009;if(wire<1.){vec3 W=normalize(vec3(out2*sign(y)*(abs(y)-hb+.009)/.009*.9,.6));g=polished(lit(W)*1.2+.18,au);}
  vec2 b=vec2(w*.41,hb*.60),v=vec2(abs(lx),abs(y))/b;float st=max(max(v.x,v.y),(v.x*b.x+v.y*b.y)/(b.x+b.y)*1.34),aa=px/b.y;
  float claw=smoothstep(1.26+aa,1.26,st);g=mix(g,polished(lit(normalize(vec3((up2*lx/b.x+out2*y/b.y)*.55,.7)))+.10,au),claw);
  float stone=smoothstep(1.02+aa*.5,1.02-aa*.5,st);
  if(stone>0.){vec2 to=v.x>v.y?up2*sign(lx):out2*sign(y);float tb=step(st,.52);vec3 S=normalize(vec3(to*(1.-tb)*(st>.80?.95:.55)+(h2(vec2(k,2.))-.5)*.28,.75));
   vec3 j=cutRuby(S,(.10+.46*l2*exp(-st*st*1.6))*(.50+.95*chase+.45*uBeat+.35*l3));j=j*1.30+vec3(.62,.015,.05)*(1.-.55*st)*(1.-.35*l3);j+=vec3(1.,.95,.9)*pow(.5+.5*sin(uT*(.9+1.7*id)+40.*id),36.)*exp(-dot(v-.25,v-.25)*7.)*1.4;g=mix(g,j,stone);}
  col=mix(col,g,m);cov=max(cov,m);
 }
 // the engraved wire on the edge itself
 {float mid=.030,melt=mix(smoothstep(end,end-.24,t),1.,max(l2,step(1.,end))),hw=(.0290-.0010*l2)*smoothstep(0.,.5,l1)*mix(.55,1.,melt),x=(e-mid)/max(hw,.001);
  if(abs(x)<1.4){float rope=sin(t*len*62.+x*1.5),m=smoothstep(1.+px/hw*.6,1.-px/hw*.6,abs(x))*on*melt;vec3 N=normalize(vec3(out2*x*1.05+up2*rope*.34*(1.-x*x),.85));
   vec3 g=polished(lit(N)*1.25+.20-.05*l2,au);g+=vec3(1.,.72,.34)*(chase*(.55+.25*uBeat)+.16*(1.-l2))*(1.-x*x);col=mix(col,g,m);cov=max(cov,m);}
  // where it lies on the skin it throws a small shadow, and its light
  float sh=(1.-smoothstep(0.,.05,-(d-.006)))*step(d,.012)*on*l1*melt;cov=max(cov,sh*.42);}
 // an end with a stone of its own, and one stone under the chin
 {vec2 v=vec2((t-end)*len,e-.055-.03*l2);float R1=.074*l2,z=length(v)/max(R1,.001);if(end<1.&&z<1.15&&bare<.5){
   float m=smoothstep(1.+px/R1,1.-px/R1,z);vec3 N=vec3((up2*v.x+out2*v.y)/R1,0.);N.z=sqrt(max(1.-dot(N.xy,N.xy),.02));vec3 g=polished(lit(normalize(N*vec3(.9,.9,1.)))+.06,au);
   float in1=smoothstep(.64+px/R1,.64,z);g=mix(g,cutRuby(normalize(vec3(N.xy*1.1,.8)),.30+.5*uBeat*l1+.35*step(uClose,.995)),in1);col=mix(col,g,m);cov=max(cov,m);}
  float jewel=mix(l2,l5,bare);if(jewel>0.){vec2 g2=vec2(bare>.5?(fract(t*6.+.5)-.5)*len/6.:t*len,e-(.085+.045*l2));vec2 b=vec2(.088,.112)*jewel*(1.+.18*w4)*(1.+.25*bare);float st=abs(g2.x)/b.x+abs(g2.y)/b.y,aa=px/b.x;if(st<1.4){
   vec2 dir=normalize(up2*b.y+out2*sign(g2.y)*b.x);float tb=step(st,.40);vec3 N=normalize(vec3(dir*(1.-tb)*.62,.75)),G=normalize(vec3(dir*(st-1.15)*3.2,.75));
   vec3 g=mix(polished(lit(G)+.10,au),cutRuby(N,(.22+.45*exp(-st*st*3.))*beat),smoothstep(1.+aa,1.,st));g*=1.-.6*exp(-pow((st-1.02)/.035,2.));float m=smoothstep(1.32+aa,1.32-aa,st)*mix(1.,on,bare);col=mix(col,g,m);cov=max(cov,m);}}}
 return vec4(col+add*(1.-.85*cov),cov);
}
`;
  // p: the square round the face, -1..1, y down. d: distance to the edge in half face widths, minus = inside.
  const FS=`#version 300 es
precision highp float;precision highp int;in vec2 vP;out vec4 o;
uniform vec4 uR[16],uEye[2],uMouth;uniform vec2 uIris[2];uniform sampler2D uSkin,uPour;uniform float uFit;
uniform float uU,uTilt,uFrom,uTo,uLine,uSweep,uBurst,uClose,uT,uBeat,uBass,uK,uHas,uIrisR,uEyes,uMetal,uE,uCrown,uLips;uniform vec2 uMid,uTurn,uLen;uniform vec4 uA[16];uniform float uChin,uTop;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return .54*n2(p)+.29*n2(p*2.03+7.1)+.17*n2(p*4.1+3.7);}
float at(int i){i&=63;return uR[i>>2][i&3];}
float edge(float a){float f=(a/6.2831853+.5)*64.;int i=int(floor(f));return mix(at(i),at(i+1),fract(f));}
float lum(vec2 u){return dot(texture(uSkin,u).rgb,vec3(.3,.59,.11));}
vec3 heat(float x){x=clamp(x,0.,1.3);return vec3(1.25*smoothstep(0.,.42,x),.95*pow(x,1.9),.62*pow(x,4.6));}
// slow liquid: broad folds that drift down the face
float pour(vec2 q){vec2 w=vec2(n2(q*1.25+vec2(0.,uT*.11)),n2(q*1.25+vec2(5.2,-uT*.09)));return n2(q*vec2(1.55,1.10)+w*2.3+vec2(uT*.03,-uT*.13));}
// the relief of a face, in half eye distances: brow, nose, cheeks, sockets, chin. It gives the metal something to shine on
float relief(vec2 f,float nx){vec2 g=vec2(abs(f.x),f.y);float n=f.x-nx*smoothstep(-.6,1.1,f.y);
 return .62*exp(-n*n*8.)*smoothstep(-.7,1.05,f.y)*smoothstep(1.70,1.15,f.y)+.24*exp(-pow((f.y+.62-.10*g.x*g.x)/.26,2.))+.34*exp(-dot(g-vec2(1.05,1.0),g-vec2(1.05,1.0))*1.5)-.34*exp(-dot(g-vec2(1.,.02),g-vec2(1.,.02))*3.2)+.24*exp(-dot(f-vec2(nx*.5,2.75),f-vec2(nx*.5,2.75))*2.2);}
// the room in the metal: a big light from the upper left, a dark horizon, a warm floor, a strip of light that travels
float room(vec3 R){float y=-R.y,k=max(dot(R,normalize(vec3(-.52,-.62,.58))),0.),strip=exp(-pow((R.x*.80+R.y*.45-1.25*sin(uT*.42))/.085,2.));
 return .05+.46*smoothstep(-.05,.62,y)+.20*smoothstep(-.18,-.75,y)+1.05*pow(k,16.)+.62*strip*(.75+.5*uBeat)+.30*smoothstep(.55,.95,R.x);}
vec3 polished(float e,vec3 t){return mix(t*t*.75,t,clamp(e*1.5,0.,1.))*e*1.35+vec3(1.,.95,.84)*max(e-.80,0.)*.95;}
${SETTING}void main(){
 vec2 p=vP;float r=length(p)+1e-5,a=atan(p.y,p.x),R=edge(a),s=(edge(a+.07)-edge(a-.07))/.14/max(R,.05);
 float d=(r-R)/sqrt(1.+s*s)/uU,up=.5-.5*p.y/r;
 if(d>1.15){o=vec4(0.);return;}
 float row=p.y/uU,done=smoothstep(uSweep-.10,uSweep+.10,row),L=mix(uFrom,uTo,done);
 float l1=clamp(L,0.,1.),l2=clamp(L-1.,0.,1.),l3=clamp(L-2.,0.,1.),w4=clamp(L-3.,0.,1.),l4=clamp(L-4.,0.,1.),l5=l4,l6=clamp(L-5.,0.,1.);
 vec3 ruby=vec3(.95,.02,.09),gold=vec3(1.,.60,.15),white=vec3(1.,.93,.76),c=vec3(0.);float cover=0.;
 // what stays the host's own: eyes and mouth
 float guard=1.;float ct=cos(uTilt),st=sin(uTilt);mat2 back=mat2(ct,-st,st,ct);
 float eyeD=9.,lipD=9.;
 for(int i=0;i<2;i++){vec4 e=uEye[i];if(e.z>0.){vec2 q=back*(p-e.xy)/vec2(e.z*1.12,max(e.w*1.30,e.z*.34));eyeD=min(eyeD,length(q));}}
 guard=smoothstep(.92,1.26,eyeD);
 float lips=1.;if(uMouth.z>0.){vec2 q=back*(p-uMouth.xy)/(1.+.16*uLips*l6)*vec2(uMouth.z*.80,max(uMouth.w*.74,uMouth.z*.12)),q5=back*(p-uMouth.xy)/vec2(uMouth.z*.92,max(uMouth.w*.98,uMouth.z*.30));lipD=mix(length(q5),length(q),l6);lips=smoothstep(.86,1.10,lipD);}
 float inside=smoothstep(.010,-.030,d),skin=inside*guard;
 float far=max(dot(p/r,uTurn),0.);
 if(l4>0.&&skin>.002){
  vec2 u=p*.5+.5;float b=.45;if(uHas>.5)b=lum(u);
  vec4 m4=texture(uPour,p*uFit*vec2(.5,-.5)+.5);vec3 m=m4.rgb;m*=m*2.;
  m*=mix(1.,.90+.55*b,uHas*.6)*1.12;m*=1.-.45*smoothstep(-.10,0.,d);
  float k=skin*lips*l4*uMetal*(uHas>.5?1.15:1.)*m4.a;c=m*k;cover=k;
  // round the eyes and the lips the metal thins out into the skin; a breath of its own colour stays, never a dark hole
  float soft=max(smoothstep(.70,1.05,eyeD)*(1.-guard),smoothstep(.78,1.02,lipD)*(1.-lips));c+=mix(vec3(.62,.27,.09),vec3(.60,.07,.07),l5*(1.-l6))*(.55+.5*b)*soft*l4*step(.1,uMetal)*inside*.34*l6;cover=max(cover,soft*l4*step(.1,uMetal)*inside*.30*l6);
  // Core's last form: lit lips, clear of the metal
  c+=mix(gold,white,.45)*exp(-pow((lipD-.86)/.13,2.))*l6*uLips*inside*(.75+.35*uBeat);
 }
 // a 3D host keeps skin and hair as they are: only the glow round the head, ending beside the ears, never over mouth or chin
 float bare=1.-step(.1,uMetal),crown=mix(1.,1.-smoothstep(.10,.80,(back*(p-uMid)).y/max(uE,.01)),bare);
 // up to the fifth form the skin only takes the light of the setting round it. Nothing is painted over a face
 if(l2>0.&&bare<.5&&skin>.002&&l6<1.){float u=exp(d*mix(9.,6.,l3));c+=(1.-cover*.6)*mix(vec3(1.,.34,.10),vec3(1.,.12,.05),.5+.5*sin(a*2.+uT*.7))*u*skin*lips*(.16*l2+.12*l3+.10*w4)*(.75+.45*uBeat)*(1.-l6);}
 // embers: few, small and sharp, they rise from the fire
 if(l3>0.&&l6<1.&&d>.0&&d<.95){for(int i=0;i<2;i++){float z=float(i);vec2 g=p/uU*(6.5+4.*z);g.y+=uT*(1.2+.8*z);g.x+=.30*sin(g.y*.6+z*3.);vec2 q=floor(g),k=h2(q+z*17.);
  float on=step(.90-.07*w4,h1(q+z*5.+2.));vec2 w=(fract(g)-.2-.6*k)*vec2(1.25,.72);float v=dot(w,w);c+=(heat(1.05-.5*d)*exp(-v*420.)*2.2+vec3(1.,.30,.06)*exp(-v*60.)*.30)*on*exp(-d*1.6)*smoothstep(.04,.14,d)*l3*(1.-l6)*(.7+.5*uBeat);}}
 // FINAL FORM keeps its own light: the line, the flames, the sparks, the rays and the second ring
 if(l6>0.){vec3 keep=c;c=vec3(0.);
 // the line on the edge of the face
 float turn=abs(atan(p.x,p.y))/3.14159265,open=1.-smoothstep(uClose-.012,uClose+.012,turn);
 float wob=(n2(vec2(a*4.+9.,uT*.9))-.5)*.014*l2,taper=1.-.82*smoothstep(.08,.85,far),wide=mix(.0085,.0125,l2)*(1.+.22*uBeat)*mix(.55,1.,taper);
 float x=d-.010-wob,line=exp(-x*x/(wide*wide))*mix(.45,1.,taper),halo=exp(-abs(x)/mix(.034,.056,l2))*taper;
 float run=pow(.5+.5*cos(a*2.-uT*2.4),10.)+.7*pow(.5+.5*cos(a*3.+uT*1.7+1.),16.);
 c+=(line*mix(gold,white,clamp(.42+.5*run+.2*l6,0.,1.))*(1.05+.45*l2)+halo*mix(mix(gold,ruby,.45),mix(ruby,gold,.35),l2)*mix(.34,.44,l2)*(.8+.5*uBeat+.6*run))*l1*open;
 c+=white*exp(-pow((turn-uClose)/.016,2.))*exp(-x*x/.0045)*l1*(1.-l2)*step(uClose,.985)*1.4;
 // flames on the line, longest at the top
 if(l3>0.&&d>-.05&&d<.9){
  float h=(.09+.34*up*up)*taper*l3*mix(1.,.45,uCrown*up)*(.85+.40*uBass+.25*uBeat)*(1.+.22*w4+.10*l6),f=fbm(vec2(a*4.6+.6*sin(uT*.6),d*3.1-uT*1.75))*.72+.28*n2(vec2(a*13.,d*7.-uT*3.1));
  float v=smoothstep(0.,.36,f-.30-.60*max(d,0.)/h)*smoothstep(-.005,.05,d);c+=heat(v*1.15*(1.-.55*max(d,0.)/h))*v*.82;
 }
 // sparks that rise from the head
 if(l2>0.&&d>.0&&d<.95){for(int i=0;i<2;i++){float z=float(i);vec2 g=p/uU*(5.5+3.5*z);g.y+=uT*(1.3+.8*z);g.x+=.35*sin(g.y*.7+z*3.);vec2 q=floor(g),k=h2(q+z*17.);
  float on=step(.80-.16*l3-.10*l6,h1(q+z*5.+2.)),v=length(fract(g)-.2-.6*k);c+=heat(.95-.6*d)*on*exp(-v*v*mix(170.,90.,l3))*(1.5+.8*uBeat)*exp(-d*2.6)*smoothstep(0.,.07,d)*l2;}}
 // final form: slow rays and a second, engraved ring
 if(l6>0.&&d>0.){float ray=pow(.5+.5*sin(a*9.+uT*.35+1.6*sin(a*4.-uT*.2)),7.)+.6*pow(.5+.5*sin(a*14.-uT*.5),12.);
  c+=mix(gold,white,.25)*ray*exp(-d*2.4)*smoothstep(1.15,.70,d)*1.75*l6*(.85+.35*uBass)*smoothstep(0.,.06,d);c+=mix(gold,vec3(1.,.34,.08),.45)*(exp(-d*3.2)*.50+exp(-d*9.)*.35)*smoothstep(1.15,.60,d)*l6*(.90+.20*uBeat);
  float ring=exp(-pow((d-.205)/.0085,2.)),cut=smoothstep(.10,.16,abs(fract(a*30./6.2831853+uT*.16)-.5));c+=mix(gold,white,.5)*ring*mix(.65,1.9,cut)*l6;
  c+=gold*exp(-pow((d-.255)/.006,2.))*step(.62,fract(a*7./6.2831853-uT*.09))*l6;}
 c=keep+c*l6;}
 c*=crown;
 if(l6<1.){vec4 j=setting(p,r,a,s,d,far,bare,l1,l2,l3,w4,l4)*(1.-l6);c=c*(1.-j.a)+j.rgb;cover=cover*(1.-j.a)+j.a;}
 // light inside the eyes: it lives in the iris, between the lids, and the pupil stays dark
 if(l2>0.&&uEyes>0.)for(int i=0;i<2;i++){vec4 e=uEye[i];if(e.z<=0.)continue;
  vec2 q=back*(p-e.xy);float ex=q.x/e.z,lid=e.w*max(1.-ex*ex,0.),in1=smoothstep(0.,max(e.w*.30,.002),lid-abs(q.y))*step(abs(ex),1.)*smoothstep(.06,.16,e.w/e.z);
  vec2 z=(p-uIris[i])/uIrisR;float v=length(z),b=atan(z.y,z.x),fib=.62+.38*sin(b*17.+3.*sin(b*5.+uT*1.3)),iris=smoothstep(1.06,.90,v)*smoothstep(.30,.46,v);
  vec3 q3=mix(mix(ruby*1.2,gold,smoothstep(1.,.45,v)),white,.25+.55*l4*smoothstep(.9,.4,v));
  c+=q3*iris*fib*in1*l2*uEyes*(1.05+.55*uBeat)*(.80+.22*l3+.55*w4+1.55*l5+.60*l6);cover=max(cover,iris*in1*l2*uEyes*.45);
  c+=mix(ruby,gold,.4)*exp(-v*v*.55)*in1*(.24+.10*w4+.10*l5+.16*l6)*l2*uEyes;c+=mix(ruby,gold,.45)*exp(-dot(q,q)/(e.z*e.z)*1.1)*(.17*l3+.10*w4+.26*l5+.30*l6)*uEyes*(1.-in1);}
 // the change itself: a line of light climbs the face and leaves the next form behind it; a ring runs outward
 float front=exp(-pow((row-uSweep)/.045,2.))+.35*exp(-abs(row-uSweep)/.14);c+=mix(gold,white,.55)*front*smoothstep(.06,-.02,d)*mix(.35,1.,guard)*uLine*.85*crown*mix(.38,1.,step(5.5,uTo));
 if(uBurst>=0.){float at=uBurst*1.05,w=.035+.05*uBurst,big=.55+.45*step(5.5,uTo);c+=mix(gold,white,.45)*exp(-pow((d-at)/w,2.))*pow(1.-uBurst,1.4)*step(0.,d)*1.3*big*mix(.22,1.,step(5.5,uTo));
  float ray=pow(n2(vec2(a*11.,uTo*3.)),5.)*3.2;c+=heat(1.05-.5*uBurst)*ray*smoothstep(at,at*.45,d)*step(0.,d)*exp(-d*1.6)*pow(1.-uBurst,1.6)*big;}
 float rim=1.-smoothstep(.86,1.,max(abs(p.x),abs(p.y)));c=1.-exp(-c*1.25);float peak=max(c.r,max(c.g,c.b));
 if(cover>0.)c=mix(c,c*1.12,cover);cover=clamp(max(cover,peak*.42),0.,1.);o=vec4(min(c,vec3(1.)),cover)*rim*uK;
}`;
  const POURS=FS.replace(SETTING,'').slice(0,FS.replace(SETTING,'').indexOf(' // what stays the host'))+`
 mat2 back=mat2(cos(uTilt),-sin(uTilt),sin(uTilt),cos(uTilt));if(l4<=0.||d>.03){o=vec4(0.);return;}{
  vec2 u=p*.5+.5,q=back*(p-uMid)/uU;float E=max(uE/uU,.2),e=.022,nx=(back*uTurn).x*.75;vec2 f=q/E;
  float b=.45;vec2 g=vec2(0.);if(uHas>.5){float x1=lum(u+vec2(e,0.)),x0=lum(u-vec2(e,0.)),y1=lum(u+vec2(0.,e)),y0=lum(u-vec2(0.,e));b=(x1+x0+y1+y0)*.25;g=vec2(x1-x0,y1-y0);}
  float A=relief(f,nx);vec2 dA=vec2(relief(f+vec2(.05,0.),nx)-A,relief(f+vec2(0.,.05),nx)-A)/.05;
  float bend=smoothstep(-.85,0.,d);vec2 slope=back*(p/r)*bend*bend*1.15-dA*.80-g*.55;
  vec3 R=reflect(vec3(0.,0.,-1.),normalize(vec3(slope,.80)));
  vec3 au=vec3(1.,.63,.19),m=vec3(0.);float whole=1.;
  // RUBY CRYSTAL: the skin breaks into cut stones, deep red, set in thin gold
  if(l6<1.){float ax=q.x-nx*E*.30*smoothstep(-.6,1.1,f.y);vec2 mq=vec2(abs(ax)+.02,q.y),mir=vec2(ax<0.?-1.:1.,1.);vec2 cell=mq*vec2(3.1,2.75)+vec2(.12,.40),ic=floor(cell),fc=fract(cell);float f1=9.,f2=9.;vec2 id=vec2(0.),to=vec2(0.),t2=vec2(0.);
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o2=vec2(x,y),k=h2(ic+o2),w=o2+k-fc;float l=length(w);if(l<f1){f2=f1;t2=to;f1=l;id=ic+o2;to=w;}else if(l<f2){f2=l;t2=w;}}
   vec2 over=normalize(t2-to+1e-4);float rimD=dot(.5*(to+t2),over),cutE=smoothstep(.25,.23,rimD),cutI=smoothstep(.135,.12,rimD);      // a flat top, two rows of cut edges round it
   vec2 tip=(h2(id+9.)-.5)*.42+over*(.55*cutE+.55*cutI);
   tip*=mir;to*=mir;vec3 C=normalize(vec3(slope*.75+tip,.72));float s1=room(reflect(vec3(0.,0.,-1.),C)),s2=room(reflect(vec3(0.,0.,-1.),normalize(vec3(-tip*1.6+slope*.3,.6))));
   vec3 gem=mix(vec3(.07,0.,.010),vec3(1.05,.014,.060),smoothstep(.10,.72,.50*s1+.50*s2))+vec3(1.,.16,.10)*pow(s2,2.)*.26+vec3(1.,.90,.84)*min(pow(max(s1-.42,0.)*1.7,3.),1.3);
   gem+=vec3(1.,.95,.9)*pow(.5+.5*sin(uT*(1.+2.*h1(id))+40.*h1(id+3.)),40.)*smoothstep(.26,.05,f1)*1.2;
   gem+=vec3(1.,.22,.08)*exp(-f1*f1*7.)*(.10+.22*uBeat);float w2=rimD;gem*=smoothstep(.030,.085,w2);gem=mix(gem,polished(room(normalize(vec3(R.xy*.6+over*mir*(w2-.02)*26.,.75)))*1.1+.16,au)*1.15,1.-smoothstep(.024,.050,w2));vec2 pc=transpose(back)*((q+vec2(to.x/3.1,to.y/2.75))*uU)+uMid;float rc=length(pc)+1e-5,dc=(rc-edge(atan(pc.y,pc.x)))/uU;float lim=mix(-.33,-.02,smoothstep(.10,.75,max(dot(pc/rc,uTurn),0.)));whole=smoothstep(lim-.01,lim+.01,dc);{float low=mix(1.12,.45,smoothstep(.05,.30,dot(pc/rc,uTurn)));whole*=smoothstep(low+.02,low-.02,(back*(pc-uMid)).y/uE);}
   if(uMouth.z>0.)whole*=smoothstep(.98,1.02,length(back*(pc-uMouth.xy)/vec2(uMouth.z*1.2+uE*.62,uMouth.w+uE*.60)));
   for(int i=0;i<2;i++)if(uEye[i].z>0.)whole*=smoothstep(.98,1.02,length((back*(pc-uEye[i].xy)-vec2(0.,-.22*uE))/(uE*vec2(.86,.74))));m=gem;}
  // FINAL FORM: a crest of petals round the bridge of the nose, engraved gold and ruby in black chrome, with a stone on the brow
  if(l6>0.){vec2 o2=f-vec2(nx*.12,-1.18);float len=length(o2),A0=atan(o2.x,-o2.y)/6.2831853*14.,tier=0.,lx=0.,id=0.,along2=0.;
   for(float n=3.;n>=0.;n-=1.){float a1=A0+.5*mod(n,2.),i1=floor(a1+.5),x1=a1-i1,q1=len-(.62+n*.92)-.62*(1.-pow(abs(x1)*2.,1.6));if(q1<0.||n==3.){tier=n;lx=x1;id=i1;along2=q1;}}
   float petal=(.5-abs(lx))*6.2831853/14.*max(len,.35);if(len<.62)petal=1.;
   float end=abs(along2)*.80,seam=min(petal,end),red=step(.5,mod(tier,2.))*step(.62,len);if(tier>.5)seam=min(seam,max(petal,0.));
   vec2 out2=o2/max(len,.01),side=vec2(-out2.y,out2.x);float cut=sin(len*30.-abs(lx)*22.);
   vec3 P=normalize(vec3(slope*.85+side*lx*2.1+out2*clamp(along2+.45,-.5,.5)*.75+out2*cut*.13*(1.-red)*smoothstep(.10,.18,seam),.74));float s1=room(reflect(vec3(0.,0.,-1.),P));
   float pulse=exp(-pow((fract(len*.30-uT*.38)-.5)/.075,2.))*(.55+.65*uBeat);
   vec3 metal=polished(s1*1.12+.05,vec3(1.,.74,.36))*(.88+.12*cut),glass=mix(vec3(.16,0.,.018),vec3(1.05,.02,.09),smoothstep(.05,.60,s1+.22*(1.-abs(lx)*2.)))+vec3(1.,.86,.82)*max(s1-.60,0.)*1.5;
   vec3 k=mix(metal,glass,red);k+=mix(vec3(1.,.70,.28),vec3(1.,.95,.82),.6)*pulse*.40;
   vec3 chrome=vec3(.012,.010,.014)+vec3(.55,.56,.62)*pow(s1,2.2)*.5;k=mix(chrome,k,smoothstep(.026,.046,seam));k+=polished(s1+.35,au)*exp(-pow((seam-.060)/.016,2.))*1.1;k+=vec3(1.,.93,.72)*exp(-seam*seam/.0003)*(.25+1.5*pulse);
   vec2 s=f-vec2(nx*.12,-1.18);float st1=abs(s.x)*1.5+abs(s.y)*.92,set=smoothstep(.56,.53,st1);
   if(set>0.){float in1=smoothstep(.45,.43,st1),table=step(st1,.22);vec2 n=table>.5?vec2(0.):vec2(sign(s.x)*.62,sign(s.y)*.50);float s3=room(reflect(vec3(0.,0.,-1.),normalize(vec3(n+slope*.4,.7))));
    vec3 jewel=vec3(.34,0.,.03)+vec3(1.15,.03,.12)*(.35+.8*s3+.5*uBeat)+vec3(1.,.9,.85)*(max(s3-.5,0.)*1.6+pow(max(1.-st1*2.6,0.),2.)*(.7+.6*uBeat));k=mix(k,mix(polished(room(R)+.3,au),jewel,in1),set);}
   k+=vec3(1.,.42,.18)*exp(-dot(s,s)*3.)*.30*(1.-set);float no=f.x-nx*smoothstep(-.6,1.1,f.y),len2=smoothstep(-.35,.25,f.y)*smoothstep(1.55,1.20,f.y);k*=1.-.55*len2*exp(-pow((abs(no)-.17-.20*smoothstep(.2,1.1,f.y))/.10,2.));k=mix(k,polished(room(R)*.8+.42,au),.72*len2*exp(-no*no/mix(.004,.018,smoothstep(.3,1.2,f.y))));
   m=mix(m,k,smoothstep(.40,.60,l6));}
  o=vec4(sqrt(clamp(m*.5,0.,1.)),whole);}
}`;
  const SIZE=448,POUR=352,SKIN=160,SLOW=1/15,LIGHT=1/31;

  /** a 3D head: its own points down to the chin and no further (neck, collar), a soft jaw under the mouth. No points yet: an oval that fits */
  function jaw(list,eye,chin,W){
    const dx=chin[0]-eye[0],dy=chin[1]-eye[1],e=Math.hypot(dx,dy)||1,u=[dx/e,dy/e],s=[u[1],-u[0]],low=e*1.16,out=[];
    if(list?.length)for(const p of list){if((p[0]-eye[0])*u[0]+(p[1]-eye[1])*u[1]<e*.92)out.push(p);}
    else for(let i=0;i<24;i++){const a=i/24*Math.PI,x=-.5*W*Math.cos(a),y=-.60*W*Math.sin(a);out.push([eye[0]+s[0]*x+u[0]*y,eye[1]+s[1]*x+u[1]*y]);}
    for(let i=0;i<=12;i++){const a=i/12*Math.PI,x=-.44*W*Math.cos(a),y=low*(.45+.55*Math.sin(a));out.push([eye[0]+s[0]*x+u[0]*y,eye[1]+s[1]*x+u[1]*y]);}
    return out;
  }
  function create(root){
    const clock=()=>(root.performance?.now?.()??Date.now())/1000;
    const line=ladder();let hype=null,forced=null,face=null,rimAt=-9,seen=-9,pts=null,eyes=null,mouth=null,kind='',shape=null,centre=null,size=0,k=0,last=null,music={beat:0,bass:0,at:-9},gl=null,dead=false,fresh=false,cut=null,installed=false,moving=false,told=false;
    const active=()=>!!(forced||hype?.rank)||line.state().level>0;
    const asked=()=>{const a=root.RVHandSpells?.owns?.(),b=rite0?.wants?.();return !!(a||b);};
    let rite0=null,stage0=null,hold0=null;
    /** see each measured face, picture and beat; each goes on to its owner exactly as before */
    function install(){
      if(installed)return;installed=true;
      if(root.RVSpellRite){rite0=root.RVSpellRite;root.RVSpellRite=Object.freeze({...rite0,wants:()=>!!rite0.wants?.()||active()});}
      if(root.RVSpellStage){stage0=root.RVSpellStage;root.RVSpellStage=Object.freeze({...stage0,
        anchor(q,...more){if(active())measured(q);if(asked())return stage0.anchor?.(q,...more);},
        audio(a,...more){if(a?.playing===true)music={beat:clamp(+a.beat||0),bass:clamp(+a.bass||0),at:clock()};return stage0.audio?.(a,...more);}});}
      if(!root.document)return;
      const late=()=>{
        if(!hold0&&root.RVStageHold?.drew){hold0=root.RVStageHold;root.RVStageHold=Object.freeze({...hold0,drew(key,layers){try{if(active())picture(key,layers);}catch{/* the picture is never held up */}return hold0.drew(key,layers);}});}
      };
      late();if(!hold0)root.addEventListener?.('load',late,{once:true});
      quiet();
    }
    // the drawing program is asked for in a quiet moment and never waited for
    function quiet(){
      const idle=root.requestIdleCallback||(f=>root.setTimeout?.(f,400));let tries=0;
      const go=()=>{if(dead)return;try{if(warm())return;}catch(e){lost(e);return;}if(++tries<600)idle(go,{timeout:900});};
      idle(go,{timeout:2500});
    }
    const lost=e=>{dead=true;gl=null;root.console?.warn?.('hype forms: plain lines are drawn: '+String(e&&e.message||e).slice(0,200));};
    function warm(){
      if(dead)return true;if(gl)return gl.ready||settle();
      const canvas=root.document?.createElement?.('canvas');if(!canvas){dead=true;return true;}canvas.width=canvas.height=SIZE;
      const g=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
      if(!g){dead=true;return true;}
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;dead=true;});
      canvas.addEventListener('webglcontextrestored',()=>{gl=null;dead=false;quiet();});
      const side=g.getExtension('KHR_parallel_shader_compile'),make=(t,s)=>{const q=g.createShader(t);g.shaderSource(q,s);g.compileShader(q);return q;};
      const both=[FS,POURS].map(text=>{const p=g.createProgram(),v=make(g.VERTEX_SHADER,VS),f=make(g.FRAGMENT_SHADER,text);g.attachShader(p,v);g.attachShader(p,f);g.linkProgram(p);return{p,f,v,at:{}};});
      gl={canvas,g,side,both,ready:false,p:both[0].p,at:both[0].at};return false;
    }
    function settle(){
      const {g,side,both}=gl;if(side&&both.some(q=>!g.getProgramParameter(q.p,side.COMPLETION_STATUS_KHR)))return false;
      for(const {p,f,v,at} of both){
        if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getShaderInfoLog(f)||g.getShaderInfoLog(v)||g.getProgramInfoLog(p));
        for(let i=0,n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<n;i++){const u=g.getActiveUniform(p,i),name=u.name.replace('[0]','');at[name]=g.getUniformLocation(p,u.name);}
      }
      gl.vao=g.createVertexArray();gl.tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,gl.tex);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,SKIN,SKIN);
      gl.pour=g.createTexture();gl.buf=g.createFramebuffer();const smooth=()=>{      for(const [q,w] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,q,w);};
      smooth();g.bindTexture(g.TEXTURE_2D,gl.pour);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,POUR,POUR);smooth();g.bindFramebuffer(g.FRAMEBUFFER,gl.buf);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,gl.pour,0);g.bindFramebuffer(g.FRAMEBUFFER,null);
      const c=root.document.createElement('canvas');c.width=c.height=SKIN;cut=c.getContext('2d',{alpha:false});
      gl.ready=true;draw(null);return true;
    }

    function measured(q){
      if(!q||![q.x,q.eye,q.faceW,q.faceH].every(ok)||!(q.faceW>8))return;
      const t=clock();if(t-seen>.4)shape=null;face=q;seen=t;
    }
    const page=()=>{const w=root.innerWidth,h=root.innerHeight;return{w,h,k:Math.min(w/360,h/640)};};
    /** right after a finished picture: the points of this face in it, and its skin */
    let skinAt=-9;
    function picture(key,layers){
      if(key.startsWith('hero:')){const h=root.__vt?.heroes?.[key.slice(5)];if(h?.node&&h.meshes?.length)try{skull(h);}catch{/* the oval stays */}}      // picked once, before anybody taps
      const t=clock();if(!face||t-seen>.1||film(t))return;
      if(kind&&key!==kind){line.fit();shape=shown=null;k=0;}
      kind=key;pts=eyes=mouth=null;
      try{if(key==='cam')cameraFace();else if(key.startsWith('mask:'))maskFace(key.slice(5));else if(key.startsWith('hero:'))heroFace(key.slice(5));}catch{pts=eyes=mouth=null;}
      place(t);
      if((line.state().level>4.02||line.state().form>4)&&!kind.startsWith('hero:')&&!(t-skinAt<SLOW)){skinAt=t;skin(layers);}
    }
    // a set of landmarks, 360 x 640: the ring of the face, both openings, the lips
    function landmarks(P,iris){
      const c=[face.x,face.eye],lift=1.05;const ring=OVAL.map(i=>{const p=P(i);return p[1]<c[1]?[c[0]+(p[0]-c[0])*1.02,c[1]+(p[1]-c[1])*lift]:p;});
      const a=face.tilt||0,ct=Math.cos(a),st=Math.sin(a);
      const A=P(234),B=P(454),half=Math.hypot(B[0]-A[0],B[1]-A[1])/2||1,n=P(1),t=((n[0]-(A[0]+B[0])/2)*ct+(n[1]-(A[1]+B[1])/2)*st)/half,much=Math.sign(t)*clamp((Math.abs(t)-.16)/.75);
      pts={ring,all:Array.from({length:117},(_,i)=>P(i*4+1)).concat(PROFILE.map(P)),line:PROFILE.map(P),turn:[much*ct,much*st],length:36};
      eyes=LIDS.map((ring,n)=>{let x=0,y=0;const q=ring.map(P);for(const p of q){x+=p[0]/16;y+=p[1]/16;}let w=0,h=0;for(const p of q){const dx=p[0]-x,dy=p[1]-y;w=Math.max(w,Math.abs(dx*ct+dy*st));h=Math.max(h,Math.abs(dy*ct-dx*st));}
        const i=iris?.[n]||[x,y];return{x,y,w,h,ix:i[0],iy:i[1]};});
      const l=P(61),r=P(291),top=P(0),low=P(17);mouth={x:(l[0]+r[0]+top[0]+low[0])/4,y:(l[1]+r[1]+top[1]+low[1])/4,w:.62*Math.hypot(l[0]-r[0],l[1]-r[1]),h:.62*Math.hypot(top[0]-low[0],top[1]-low[1])};
    }
    function cameraFace(){
      const A=root.RVRealCamera?.anchor?.(),f=root.RVFacePose?.sample?.();if(!A?.to||!f?.lm)return;
      const v=page(),lm=f.lm,P=i=>{const p=A.to(lm[i*3],lm[i*3+1]);return[180+(p[0]/A.W-.5)*v.w/v.k,320+(p[1]/A.H-.5)*v.h/v.k];};
      landmarks(P,lm.length>=1434?[P(473),P(468)].sort((a,b)=>Math.hypot(a[0]-P(33)[0],a[1]-P(33)[1])-Math.hypot(b[0]-P(33)[0],b[1]-P(33)[1])):null);
    }
    function maskFace(style){
      const m=root.VTMaskPage?.debug?.mask,mirror=!!root.VTMaskPage?.debug?.S?.a?.mirror,o=m?.outline?.({mirror});if(!o)return;
      const v=page(),to=p=>[180+(p[0]-v.w/2)/v.k,320+(p[1]-v.h/2)/v.k];landmarks(i=>to(o.at(i)),o.iris?.map(to));
      if(o.rim)pts=head(o.rim.map(to));
    }
    // a whole head: no neck, no hat brim across the picture
    function head(list){
      const a=face.tilt||0,ct=Math.cos(a),st=Math.sin(a),H=face.faceH,W=face.faceW;
      return list.filter(p=>{const x=p[0]-face.x,y=p[1]-face.eye,u=x*ct+y*st,d=y*ct-x*st;return d<.62*H&&d>-1.05*H&&Math.abs(u)<.92*W;});
    }
    // 3D hosts: the outermost points of the skull, in its own space, picked once and then only turned with it
    const skulls=new WeakMap();
    function skull(hero){
      let s=skulls.get(hero);if(s)return s;s={list:null,node:null};skulls.set(hero,s);
      const bones=hero.skeleton?.bones||[],marker=hero.node('RV_Eyes');let bone=null;
      for(let n=marker;n&&!bone;n=n.parent)bone=bones.find(b=>b.getTransformNode?.()===n)||null;
      bone||=bones.find(b=>/^head$/i.test(b.name));if(!bone)return s;
      s.node=bone.getTransformNode?.()||null;const inv=(bone.getAbsoluteInverseBindMatrix||bone.getInvertedAbsoluteTransform)?.call(bone)?.m;if(!s.node||!inv)return s;
      const own=new Set([bone]);for(let more=true;more;){more=false;for(const b of bones)if(!own.has(b)&&own.has(b.getParent?.())){own.add(b);more=true;}}
      const mine=new Set([...own].map(b=>b.getIndex?.()??bones.indexOf(b))),meshes=[...hero.meshes],far=new Map(),mid=[0,0,0];let n=0,job=0,v=0,data=null,pass=0;
      const step=()=>{                                                   // small slices between pictures, never one long job
        const end=clock()+.003;
        while(clock()<end){
          if(!data){if(job>=meshes.length){if(pass++){s.list=[...far.values()].map(q=>q.p);return;}for(let i=0;i<3;i++)mid[i]/=n||1;job=0;if(!n)return;continue;}
            const m=meshes[job++],p=m.getVerticesData?.('position'),i=m.getVerticesData?.('matricesIndices'),w=m.getVerticesData?.('matricesWeights');if(!p||!i||!w||m.skeleton&&m.skeleton!==hero.skeleton)continue;data={p,i,w};v=0;}
          const {p,i,w}=data,stop=Math.min(p.length/3,v+400);
          for(;v<stop;v+=pass?1:5){
            let g=0;for(let q=0;q<4;q++)if(mine.has(i[v*4+q]))g+=w[v*4+q];if(g<.6)continue;
            const x=p[v*3],y=p[v*3+1],z=p[v*3+2],a=x*inv[0]+y*inv[4]+z*inv[8]+inv[12],b=x*inv[1]+y*inv[5]+z*inv[9]+inv[13],c=x*inv[2]+y*inv[6]+z*inv[10]+inv[14];
            if(!pass){mid[0]+=a;mid[1]+=b;mid[2]+=c;n++;continue;}
            const e=a-mid[0],f=b-mid[1],h=c-mid[2],r=Math.hypot(e,f,h)||1,cell=Math.round(Math.acos(f/r)/Math.PI*18)*64+Math.round((Math.atan2(h,e)/TAU+.5)*36),o=far.get(cell);
            if(!o||r>o.r)far.set(cell,{r,p:[a,b,c]});
          }
          if(v>=p.length/3)data=null;
        }
        root.setTimeout(step,12);
      };
      root.setTimeout(step,0);return s;
    }
    function heroFace(id){
      const hero=root.__vt?.heroes?.[id],scene=hero?.meshes?.[0]?.getScene?.();if(!scene)return;
      if(face.iris?.length===2||face.gap>0){const a=face.tilt||0,g=.005*(face.gap||40)*face.faceW;eyes=[-1,1].map((s,i)=>{const x=face.iris?.[i]?.x??face.x+s*g*Math.cos(a),y=face.iris?.[i]?.y??face.eye+s*g*Math.sin(a);return{x,y,w:.62*g,h:.44*g,ix:x,iy:y,soft:true};});}
      const s=skull(hero),pair=eyes&&Math.hypot(eyes[1].x-eyes[0].x,eyes[1].y-eyes[0].y),m=s.list?.length?s.node.getWorldMatrix().m:null,q=scene.getTransformMatrix().m,e=scene.getEngine(),v=scene.activeCamera.viewport,aspect=e.getRenderWidth()/Math.max(1,e.getRenderHeight()),span=Math.max(1280,720/aspect),out=[];
      const look=(x,y,z)=>{const w=x*q[3]+y*q[7]+z*q[11]+q[15];if(!(w>0))return null;
        const nx=(x*q[0]+y*q[4]+z*q[8]+q[12])/w,ny=(x*q[1]+y*q[5]+z*q[9]+q[13])/w,sx=v.x+v.width*(nx*.5+.5),sy=1-v.y-v.height+v.height*(.5-ny*.5);
        return[180+(sx-.5)*span*aspect*.5,320+(sy-.5)*span*.5];
      };
      if(m)for(const [a,b,c] of s.list){const p=look(a*m[0]+b*m[4]+c*m[8]+m[12],a*m[1]+b*m[5]+c*m[9]+m[13],a*m[2]+b*m[6]+c*m[10]+m[14]);if(p)out.push(p);}
      const mark=n=>{const q=hero.node?.(n)?.getAbsolutePosition?.();return q?look(q.x,q.y,q.z):null;},chin=mark('RV_Chin'),lips=mark('RV_Mouth'),own=out.length>40?head(out):null;
      // a host without marks for chin and mouth (Ryo, Melanie): both are found from the eyes
      if(!chin&&pair>4){const a=face.tilt||0,dn=k=>[face.x-Math.sin(a)*k*pair,face.eye+Math.cos(a)*k*pair],l=dn(.50);pts=jaw(own,[face.x,face.eye],dn(.70),Math.min(face.faceW,2.1*pair));mouth={x:l[0],y:l[1],w:.27*pair,h:.14*pair};return;}
      if(chin&&Math.hypot(chin[0]-face.x,chin[1]-face.eye)>4)pts=jaw(own,[face.x,face.eye],chin,face.faceW);else if(own)pts=own;
      if(lips)mouth={x:lips[0],y:lips[1],w:.21*face.faceW,h:.11*face.faceW};
    }
    /** the edge for this picture, and the square round it */
    function place(t){
      const q=face,a=q.tilt||0,down=.10*q.faceH;let x=q.x-Math.sin(a)*down,y=q.eye+Math.cos(a)*down;let list=pts;turn[0]=turn[1]=0;let now=null;
      if(list?.ring){turn[0]=list.turn[0];turn[1]=list.turn[1];let mx=0,my=0;for(const p of list.ring){mx+=p[0];my+=p[1];}x=mx/list.ring.length;y=my/list.ring.length;now=trace(list.ring,list.line,x,y);if(now&&Math.hypot(turn[0],turn[1])>.05)now=wrap(now,list.all,x,y,turn);list=list.ring;}
      if(!list||list.length<5){list=[];for(let i=0;i<32;i++){const b=i/32*TAU,u=.5*q.faceW*Math.cos(b),v=.5*q.faceH*Math.sin(b);list.push([x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)]);}}
      now=now||contour(list,x,y);if(!now)return;
      if(kind.startsWith('hero:')){raw.set(now);for(let i=0;i<N;i++)now[i]=1.03*Math.max(raw[(i+N-1)%N],raw[i],raw[(i+1)%N]);}      // round the tips of the hair, not through them
      if(eyes)for(const e of eyes)if(!e.soft)for(const [u,v] of [[1,0],[-1,0],[.7,1],[-.7,1],[.7,-1.4],[-.7,-1.4]]){      // never through an eye, however far the head turns
        const dx=e.x+u*e.w-x,dy=e.y+v*e.h-y,r=Math.hypot(dx,dy)+.045*q.faceW,i=Math.round((Math.atan2(dy,dx)/TAU+.5)*N);for(let j=-2;j<=2;j++){const n=(i+j+N)%N;now[n]=Math.max(now[n],r*(1-.02*j*j));}}
      if(shape&&shape.length===N){const g=1-Math.exp(-clamp(t-rimAt,0,.2)*22);for(let i=0;i<N;i++)shape[i]+=(now[i]-shape[i])*g;}else shape=now;
      let far=0;for(const r of shape)far=Math.max(far,r);
      const want=Math.min(330,far+.52*q.faceW);size=size&&Math.abs(want/size-1)<.25?size+(want-size)*.12:want;size=Math.max(size,far+.30*q.faceW);
      centre=[x,y];rimAt=t;
    }
    function skin(layers){
      if(!cut||!gl?.ready||!centre)return;const l=typeof layers==='function'?layers():layers;if(!l)return;
      const v=page(),W=v.w/v.k,H=v.h/v.k,x0=(centre[0]-size-180)/W+.5,y0=(centre[1]-size-320)/H+.5,w=2*size/W,h=2*size/H;
      cut.setTransform(1,0,0,1,0,0);cut.fillStyle='#120609';cut.fillRect(0,0,SKIN,SKIN);let any=false;
      for(const q of l){const c=q?.canvas;if(!(c&&(c.width>1||c.videoWidth>1)))continue;const cw=c.videoWidth||c.width,ch=c.videoHeight||c.height;
        if(q.mirror)cut.setTransform(-1,0,0,1,SKIN,0);cut.drawImage(c,(q.mirror?1-x0-w:x0)*cw,y0*ch,w*cw,h*ch,0,0,SKIN,SKIN);cut.setTransform(1,0,0,1,0,0);any=true;}
      if(any)fresh=cut.canvas;
    }

    let eyeInk='';const turn=[0,0],flat=new Float32Array(N),four=new Float32Array(8),two=new Float32Array(4);let has=0;
    let pourAt=-9,lightAt=-9,pourSize=1,shown=null;
    /** one picture of the forms: the metal when its time has come, then the light over it. Between two of them the last one is reused */
    function draw(s,t=0,alpha=1){
      const {g}=gl;
      if(!s){for(const n of [1,0])run(n,null,0,0);return;}                       // once, unseen: the first real one is not the first
      if(t-lightAt<LIGHT&&t>=lightAt&&shown)return;
      const metal=Math.max(s.level,s.burst>=0?s.form:0)>4&&!kind.startsWith('hero:');
      if(metal&&(t-pourAt>=SLOW||t<pourAt)){pourAt=t;pourSize=size;run(1,s,t,alpha);if(shown)return;}      // one of the two in a step, never both
      lightAt=t;shown={size};run(0,s,t,alpha);
    }
    // how far along the edge each of its 64 points lies, 0 to 1, so that every stone and tooth has its true size and both sides mirror each other
    const along=new Float32Array(N);
    function measure(tilt){
      let sum=0;for(let i=0;i<N;i++){along[i]=sum;const j=(i+1)%N,w=TAU/N,p=shape[i],q=shape[j];sum+=Math.sqrt(Math.max(0,p*p+q*q-2*p*q*Math.cos(w)));}
      for(let i=0;i<N;i++)along[i]/=sum||1;
      const at=x=>{x=(x%N+N)%N;const i=Math.floor(x),a=along[i],b=i===N-1?1:along[i+1];return a+(b-a)*(x-i);},chin=at(48+tilt/TAU*N);
      return{sum,chin,top:((at(16+tilt/TAU*N)-chin)%1+1)%1};
    }
    function run(n,s,t,alpha){
      const {g}=gl,{p:prog,at}=gl.both[n],F=(n,v)=>at[n]&&g.uniform1f(at[n],v),q=face,z=size;
      const side=n?POUR:SIZE;g.bindFramebuffer(g.FRAMEBUFFER,n?gl.buf:null);g.viewport(0,0,side,side);g.useProgram(prog);g.bindVertexArray(gl.vao);g.disable(g.BLEND);
      g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,n?null:gl.pour);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,gl.tex);if(at.uSkin)g.uniform1i(at.uSkin,0);if(at.uPour)g.uniform1i(at.uPour,1);
      if(!s){F('uK',0);g.drawArrays(g.TRIANGLE_STRIP,0,4);return;}
      F('uFit',size/pourSize);
      if(fresh){g.texSubImage2D(g.TEXTURE_2D,0,0,0,g.RGBA,g.UNSIGNED_BYTE,fresh);fresh=false;has=t;}
      for(let i=0;i<N;i++)flat[i]=shape[i]/z;g.uniform4fv(at.uR,flat);
      if(!n){const m=measure(q.tilt||0),l=m.sum/(.5*q.faceW);g.uniform4fv(at.uA||null,along);F('uChin',m.chin);F('uTop',m.top);g.uniform2f(at.uLen||null,m.top*l,(1-m.top)*l);}
      four.fill(0);two.fill(0);let iris=.05,power=kind.startsWith('mask:')?.62:1;
      if(eyes){eyes.forEach((e,i)=>{four.set([(e.x-centre[0])/z,(e.y-centre[1])/z,e.w/z,e.h/z],i*4);two.set([(e.ix-centre[0])/z,(e.iy-centre[1])/z],i*2);});iris=(eyes[0].soft?.36:.43)*Math.max(eyes[0].w,eyes[1].w)/z;if(eyes[0].soft)power=.55;}
      g.uniform4fv(at.uEye||null,four);g.uniform2fv(at.uIris||null,two);const m=mouth;g.uniform4f(at.uMouth||null,m?(m.x-centre[0])/z:0,m?(m.y-centre[1])/z:0,m?Math.max(m.w,1)/z:0,m?Math.max(m.h,1)/z:1);
      const live=t-music.at<.5,beat=live?music.beat:.25+.25*Math.sin(t*3.1),b=s.burst;
      F('uU',.5*q.faceW/z);{const on=eyes&&eyes[0].w>0,mx=on?(eyes[0].x+eyes[1].x)/2:q.x,my=on?(eyes[0].y+eyes[1].y)/2:q.eye;g.uniform2f(at.uMid,(mx-centre[0])/z,(my-centre[1])/z);g.uniform2f(at.uTurn,turn[0],turn[1]);F('uE',(on?Math.max(Math.hypot(eyes[1].x-eyes[0].x,eyes[1].y-eyes[0].y)/2,.13*q.faceW):.2*q.faceW)/z);}F('uTilt',q.tilt||0);F('uCrown',/^mask:(core|classic)$/.test(kind)?1:0);F('uIrisR',iris);F('uEyes',eyes?power:0);F('uMetal',kind.startsWith('hero:')?0:.80);F('uLips',kind==='mask:core'?1:0);
      F('uFrom',b>=0?s.from:s.level);F('uTo',b>=0?s.form:s.level);{const w=s.form<6?.50:.78;F('uSweep',b>=0?1.9-3.9*ease(clamp(b/w)):-9);F('uLine',b>=0?ease(b/.08)*ease((w+.08-b)/.12):0);}F('uBurst',b>=0?clamp((b-.12)/.88):-1);
      F('uClose',s.form<=1&&s.level<=1.001?s.close:1.1);F('uT',t%600);F('uBeat',beat);F('uBass',live?music.bass:.3);F('uK',alpha);F('uHas',t-has<.35?1:0);
      g.drawArrays(g.TRIANGLE_STRIP,0,4);
    }
    // no graphics card: the same edge in plain light
    function plain(c,s,alpha){
      c.save();c.globalCompositeOperation='lighter';c.lineJoin='round';const l=s.level;
      const path=(o)=>{c.beginPath();for(let i=0;i<=N;i++){const a=(i%N/N-.5)*TAU,r=shape[i%N]+o;c.lineTo(2*(centre[0]+Math.cos(a)*r),2*(centre[1]+Math.sin(a)*r));}};
      for(const [w,col,k] of [[22,'255,40,40',.16],[10,'255,150,40',.28],[3.4,'255,236,190',.9]]){path(2);c.lineWidth=w*(l>1?1.4:1);c.strokeStyle='rgba('+col+','+(k*alpha*Math.min(1,l))+')';c.stroke();}
      if(l>3&&!eyes){/* nothing over eyes that are not measured */}else if(l>3){path(-2);c.fillStyle='rgba(180,40,10,'+.16*alpha+')';c.fill();}
      c.restore();
    }
    function title(c,s,box){
      if(!(s.title>.01)||!s.name)return;
      const top=centre?2*(centre[1]-Math.max(...[14,16,18].map(i=>shape[i]))):0,low=centre?2*(centre[1]+shape[48])+(s.form>1&&s.form<6&&face?.28*face.faceW:0):0,size=s.form===6?58:42;
      const y=centre?nameAt(top,low,box,size):(box?box.y+box.h:300)+58;if(y===null)return;
      const x=clamp(centre?2*centre[0]:330,235,425),grow=1+.16*(1-ease(clamp(s.burst<0?1:s.burst*3)));
      c.save();c.globalAlpha*=s.title;c.translate(x,y);c.scale(grow,grow);c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
      let f=size;const set=()=>c.font='800 '+f+'px RVLabel,"Segoe UI",Arial,sans-serif';set();while(f>26&&c.measureText(s.name).width>400){f-=2;set();}
      if(s.form<6){      // engraved gold on black chrome, a fine line and a cut ruby on each side
        const w=Math.min(400,c.measureText(s.name).width)/2,g=c.createLinearGradient(0,-f*.40,0,f*.40);
        for(const [k,q] of [[0,'#fff7de'],[.40,'#f7cf7c'],[.50,'#a8662c'],[.56,'#d99a48'],[1,'#ffe9b0']])g.addColorStop(k,q);
        c.lineWidth=f*.17;c.strokeStyle='#080407f2';c.strokeText(s.name,0,0);c.fillStyle=g;c.fillText(s.name,0,0);
        for(const side of [-1,1]){const a=side*(w+15),b=side*(w+22+44),l=c.createLinearGradient(a,0,b,0);l.addColorStop(0,'#ffdf9c');l.addColorStop(1,'#c9862f00');c.fillStyle='#080407c0';c.fillRect(Math.min(a,b),-2.6,51,5.2);c.fillStyle=l;c.fillRect(Math.min(a,b),-1.2,51,2.4);
          for(const [r,q] of [[9,'#080407'],[7.6,'#e8b860'],[5.6,'#c40e2c']]){c.fillStyle=q;c.beginPath();c.moveTo(a-r,0);c.lineTo(a,-r);c.lineTo(a+r,0);c.lineTo(a,r);c.closePath();c.fill();}
          c.fillStyle='#ffb3a4';c.beginPath();c.moveTo(a-5,0);c.lineTo(a,-5);c.lineTo(a,-1.8);c.lineTo(a-1.8,0);c.closePath();c.fill();}
        c.restore();return;
      }
      const g=c.createLinearGradient(0,-f*.5,0,f*.5);g.addColorStop(0,'#fffbe9');g.addColorStop(.46,'#ffd873');g.addColorStop(.54,'#f39a2c');g.addColorStop(1,'#ffe9a8');
      c.lineWidth=f*.2;c.strokeStyle='#1a060bf2';c.strokeText(s.name,0,0);c.lineWidth=f*.08;c.strokeStyle='#a30f2a';c.strokeText(s.name,0,0);c.fillStyle=g;c.fillText(s.name,0,0);
      c.restore();
    }
    /** the forms that magic uses too, along the same measured edge */
    function shared(c,s,t){
      const F=root.RVSpellForms;if(!F?.level)return false;
      const q=face,edge=[];for(let i=0;i<N;i+=2){const a=(i/N-.5)*TAU;edge.push([2*(centre[0]+Math.cos(a)*shape[i]),2*(centre[1]+Math.sin(a)*shape[i])]);}
      const l=s.level,level=l<=1?.02+.18*l:l<=2?.20+.30*(l-1):l<=3?.50+.14*(l-2):.70+.10*(l-3);
      return F.level(level,{c,x:2*q.x,eye:2*q.eye,faceW:2*q.faceW,faceH:2*q.faceH,tilt:q.tilt||0,gap:q.gap,outline:edge,element:'gold',t,beat:t-music.at<.5?music.beat:.2,eyes:!kind.startsWith('hero:'),burst:s.burst,alpha:k,reduced:!!still?.matches})===true;
    }
    // a video is on the stage: the host is small in its corner and these forms are drawn on the whole picture, so they rest
    let filmAt=-9;
    function film(t){try{if(root.RVWatchParty?.stage?.status?.()?.on)filmAt=t;}catch{/* no video */}return t-filmAt<1;}
    let still=null;
    function paint(c,{hype:h=null,blocked=false,box=null}={}){
      const t=clock(),dt=last===null?0:clamp(t-last,0,.1);last=t;hype=h;
      const eye=root.VTMaskPage?.debug?.S?.a?.eyeColor,ink=['static','spiral'].includes(eye)?eye:'';if(ink!==eyeInk&&root.VTMaskEyes?.choose){eyeInk=ink;root.VTMaskEyes.choose(ink);}      // the desk's eye choice, for the Masks
      const s=line.step(t,forced||h);if(!(s.level>0)){k=0;return moving=false;}
      still??=root.matchMedia?.('(prefers-reduced-motion: reduce)')||{};
      if(film(t)){k=0;return moving=false;}
      const there=face&&t-seen<.45,spell=asked()?.42:1,to=there&&!blocked?spell:0;
      k+=(to-k)*(1-Math.exp(-dt*(to>k?14:8)));if(to===0&&k<.01)k=0;
      if(there&&!(t-rimAt<.12)){pts=eyes=mouth=null;place(t);}      // a picture without its own signal: the measured oval
      if(k>.01&&shape&&centre){
        const q=still.matches&&s.burst>=0?{...s,burst:-1}:s;
        try{
          if(!gl?.ready&&shared(c,q,t))told=true;
          else if(gl?.ready){draw(q,t,1);const z=shown.size,a=c.globalAlpha;c.globalAlpha=a*k*s.show;c.drawImage(gl.canvas,2*(centre[0]-z),2*(centre[1]-z),4*z,4*z);c.globalAlpha=a;}else plain(c,q,k*s.show);
        }catch(e){lost(e);}
      }
      if(!blocked)title(c,s,box);
      return moving=true;
    }

    // ---- the bar
    const dots=[];
    function dot(i){
      if(dots[i])return dots[i];const c=root.document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16),q=['255,252,236','255,206,96','255,92,34'][i];
      r.addColorStop(0,'rgba(255,253,240,1)');r.addColorStop(.16,'rgba('+q+',.95)');r.addColorStop(.42,'rgba('+q+',.30)');r.addColorStop(1,'rgba('+q+',0)');g.fillStyle=r;g.fillRect(0,0,32,32);return dots[i]=c;
    }
    function bar(c,f,box,t=clock()){
      if(!f?.rank||!box||!root.document)return false;
      still??=root.matchMedia?.('(prefers-reduced-motion: reduce)')||{};if(still.matches)return false;
      const beat=clock()-music.at<.5?music.beat:0,list=sparks(f,box,t,beat),b=track(box),fill=b.w*(f.rank===6?1:clamp((f.rank-1+(f.progress||0))/5)),tip=b.x+fill,y=b.y+b.h/2,a0=c.globalAlpha;
      c.save();c.globalCompositeOperation='lighter';
      const run=(t*.55)%1;if(fill>40){c.globalAlpha=a0*.55*Math.sin(Math.PI*run);c.drawImage(dot(0),b.x+fill*run-34,y-b.h*.8,68,b.h*1.6);}        // light runs along what the room has filled
      c.globalAlpha=a0*(.65+.35*beat);const top=f.rank===6,z=(top?38:15+2*f.rank)*(1+.4*beat+.5*(f.wave||0));if(!top)c.globalAlpha*=.55;c.drawImage(dot(1),tip-z,y-z,z*2,z*2);if(top)c.drawImage(dot(0),tip-z*.4,y-z*.4,z*.8,z*.8);      // below MYTHIC the tip is a cut stone (song-art.js) and this is only its light
      for(const p of list){const r=p.s*3.1;c.globalAlpha=a0*p.a;c.drawImage(dot(p.hot>.62?0:p.hot>.28?1:2),p.x-r,p.y-r,r*2,r*2);}
      c.restore();return true;
    }
    return Object.freeze({NAMES,install,paint,bar,warm,level:()=>line.state().level,force(h,progress){forced=h&&typeof h==='object'?h:h?{rank:h,progress}:null;},wants:active,
      glass:()=>gl?.g||null,
      stats:()=>({...line.state(),k,kind,dead,ready:!!gl?.ready,rim:pts?pts.length:0,eyes:!!eyes,face:!!face&&clock()-seen<.45,moving,skin:has,told})});
  }
  return{create,ladder,contour,trace,wrap,nameAt,glow,jaw,sparks,track,NAMES,FS,POURS,VS};
});
