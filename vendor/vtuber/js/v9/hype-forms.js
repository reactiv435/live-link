// HYPE EVOLUTION (Ryan, Dec 24 evening, 93 and 99; the look is Ryan's pick of Dec 30: "the soft body glow may be the one ... that should be how the
// hype bar kind of works ... it can go through different stages ... as it reaches different ranks ... I don't like the face mask"). As the hype bar
// fills, a slight aura wakes round the host. Ryan, Dec 31, on the first pictures: "not an outline like thick overlay ... just a slight aura kind of
// flickering off him or fluttering off of him". This file keeps the count (the ladder), the names, the sparks of the bar and the measured face;
// the aura itself is js/v9/body-glow.js. Every rank has more life in it, never a thicker light:
//   1 FIRST LIGHT  one ruby wisp now and then         2 RUBY GLOW    crimson, a second one answers
//   3 RISING HEAT  livelier, the first lit dust       4 WILDFIRE     amber and restless
//   5 GOLDEN HOUR  gold and calmer, at times a long one   6 FINAL FORM   white gold: a few long graceful wisps and fine dust
// Nothing is painted on the face: not a line, not a skin, not a ring. Falling hype steps down slowly, without a swell.
//   RVHypeForms.paint(c,{hype,t,blocked,box})   every stage frame, from song-hype.js, 720 x 1280 units -> still moving?
//   RVHypeForms.level()                         0 to 6, read by the Masks (mask-brain.js, mask-eyes.js)
//   RVHypeForms.bar(c,hype,box,t)               the sparks of the bar
//   RVHypeForms.force({rank,progress}|null)     tests and pictures only
// No network, files, storage, camera, sound or drawing program of its own.
(function(root,make){
  'use strict';
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.RVHypeForms=api.create(root);root.RVHypeForms.install();}
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const TAU=Math.PI*2,N=64,ok=Number.isFinite;
  const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const NAMES=['','FIRST LIGHT','RUBY GLOW','RISING HEAT','WILDFIRE','GOLDEN HOUR','FINAL FORM'];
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
    const line=ladder();let hype=null,forced=null,face=null,rimAt=-9,seen=-9,pts=null,eyes=null,mouth=null,kind='',shape=null,centre=null,size=0,k=0,last=null,music={beat:0,bass:0,at:-9},dead=false,installed=false,moving=false,told=false;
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
        if(!hold0&&root.RVStageHold?.drew){hold0=root.RVStageHold;root.RVStageHold=Object.freeze({...hold0,drew(key,layers){try{if(active())picture(key);}catch{/* the picture is never held up */}return hold0.drew(key,layers);}});}
      };
      late();if(!hold0)root.addEventListener?.('load',late,{once:true});
    }
    const lost=e=>{if(!dead)root.console?.warn?.('hype forms: '+String(e&&e.message||e).slice(0,200));dead=true;};
    const warm=()=>root.RVBodyGlow?.warm?.()!==false;

    function measured(q){
      if(!q||![q.x,q.eye,q.faceW,q.faceH].every(ok)||!(q.faceW>8))return;
      const t=clock();if(t-seen>.4)shape=null;face=q;seen=t;
    }
    const page=()=>{const w=root.innerWidth,h=root.innerHeight;return{w,h,k:Math.min(w/360,h/640)};};
    /** right after a finished picture: the points of this face in it */
    function picture(key){
      if(key.startsWith('hero:')){const h=root.__vt?.heroes?.[key.slice(5)];if(h?.node&&h.meshes?.length)try{skull(h);}catch{/* the oval stays */}}      // picked once, before anybody taps
      const t=clock();if(!face||t-seen>.1||film(t))return;
      if(kind&&key!==kind){line.fit();shape=shown=null;k=0;}
      kind=key;pts=eyes=mouth=null;
      try{if(key==='cam')cameraFace();else if(key.startsWith('mask:'))maskFace(key.slice(5));else if(key.startsWith('hero:'))heroFace(key.slice(5));}catch{pts=eyes=mouth=null;}
      place(t);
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
    const turn=[0,0];let eyeInk='';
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
    // a video is on the stage: the host is small in its corner and the light is as big as the whole picture, so it rests
    let filmAt=-9;
    function film(t){try{if(root.RVWatchParty?.stage?.status?.()?.on)filmAt=t;}catch{/* no video */}return t-filmAt<1;}
    // Face Cam with Eye color off (js/v9/rv28-camera.js): the host's own eyes stay as the camera sees them
    const ownEyes=()=>kind==='cam'&&!!root.RVRealCamera?.ownEyes?.();
    let still=null;
    function paint(c,{hype:h=null,blocked=false,box=null}={}){
      const t=clock(),dt=last===null?0:clamp(t-last,0,.1);last=t;hype=h;
      const eye=root.VTMaskPage?.debug?.S?.a?.eyeColor,ink=['static','spiral'].includes(eye)?eye:'';if(ink!==eyeInk&&root.VTMaskEyes?.choose){eyeInk=ink;root.VTMaskEyes.choose(ink);}      // the desk's eye choice, for the Masks
      const s=line.step(t,forced||h);if(!(s.level>0)){k=0;return moving=false;}
      still??=root.matchMedia?.('(prefers-reduced-motion: reduce)')||{};
      if(film(t)){k=0;return moving=false;}
      const there=face&&t-seen<.45,to=blocked?0:1;
      k+=(to-k)*(1-Math.exp(-dt*(to>k?14:8)));if(to===0&&k<.01)k=0;
      if(there&&!(t-rimAt<.12)){pts=eyes=mouth=null;place(t);}      // a picture without its own signal: the measured oval
      if(k>.01)try{
        root.RVBodyGlow?.hype?.({level:s.level,progress:(forced||h)?.progress||0,burst:still.matches?-1:s.burst,form:s.form,show:k*s.show,beat:t-music.at<.5?music.beat:null,head:there?face:null});told=true;
        // Face Cam with Eye color switched on, and only then: the eyes take the light as they did
        if(there&&kind==='cam'&&s.level>1&&root.RVRealCamera?.ownEyes&&!ownEyes())root.RVSpellWear?.gaze?.(c,{x:2*face.x,eye:2*face.eye,faceW:2*face.faceW,faceH:2*face.faceH,tilt:face.tilt||0,gap:face.gap,element:'fire',t,beat:0,reduced:true},k*s.show*clamp(.12+.09*s.level));
      }catch(e){lost(e);}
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
      const top=f.rank===6,z=(top?39*(1+.12*beat+.5*(f.wave||0)):(15+2*f.rank)*(1+.4*beat+.5*(f.wave||0)));c.globalAlpha=a0*(top?.74+.10*beat:.65+.35*beat);if(!top)c.globalAlpha*=.55;c.drawImage(dot(1),tip-z,y-z,z*2,z*2);if(top)c.drawImage(dot(0),tip-z*.4,y-z*.4,z*.8,z*.8);      // below MYTHIC the tip is a cut stone (song-art.js) and this is only its light
      for(const p of list){const r=p.s*3.1;c.globalAlpha=a0*p.a;c.drawImage(dot(p.hot>.62?0:p.hot>.28?1:2),p.x-r,p.y-r,r*2,r*2);}
      c.restore();return true;
    }
    return Object.freeze({NAMES,install,paint,bar,warm,level:()=>line.state().level,force(h,progress){forced=h&&typeof h==='object'?h:h?{rank:h,progress}:null;},wants:active,
      glass:()=>root.RVBodyGlow?.glass?.()||null,
      stats:()=>({...line.state(),k,kind,dead,ready:!!root.RVBodyGlow?.stats?.().ready,rim:pts?pts.length:0,eyes:!!eyes,face:!!face&&clock()-seen<.45,moving,told})});
  }
  return{create,ladder,contour,trace,wrap,nameAt,jaw,sparks,track,NAMES};
});
