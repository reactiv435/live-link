// One composited spell surface. The hands own activation, aim and timing.
// A fresh playing envelope can change glow only. No independent audio source.
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports={create:factory};
  else root.RVSpellStage=factory(root);
})(globalThis,function(root){
  'use strict';
  const finite=Number.isFinite;
  const unit=x=>finite(x)?Math.max(0,Math.min(1,x)):0;
  const tau=Math.PI*2;
  let at=-Infinity,kick=0,low=0,waiting=false;
  function audio(a,t){
    if(!finite(t)||t<at)return;
    at=t;kick=a?.playing===true?unit(a.beat):0;low=a?.playing===true?unit(a.bass):0;
  }
  // The drawn line, its charge and the spell circle are painted by
  // spell-rite.js: on the graphics card, or plainly when there is none.
  function rite(c,p,h,{t,beat,bass,reduced,alpha=1,cast=null,wings=null}){
    const own=root.RVSpellRite;if(!own)return false;
    const at={t,p,head:h,mask:look,beat,bass,reduced,alpha,cast,wings};
    try{if(own.draw(c,at)===true)return true;}catch{/* the plain painter below */}
    try{return own.plain(c,at)===true;}catch{return false;}
  }
  // Warm the individual brush caches on separate idle turns. No stage pixels,
  // virtual hands, recognition frames or projectile contacts are produced.
  let warmed=false;
  function warm(){
    if(warmed||typeof root.requestIdleCallback!=='function'||!root.OffscreenCanvas)return;
    warmed=true;
    // The graphics come first. They need no quiet moment and are never given
    // up on: until the card has them, a spell can only be painted plainly.
    const jobs=['light','vanish','play','fire','lightning','dragon','wear'];
    let waits=0,polls=0;
    function prepare(idle){
      if(!root.RVHandSpells?.enabled?.()){warmed=false;return;}
      const busy=idle.timeRemaining()<10||root.RVHandSpells.owns(),first=jobs.indexOf('light');
      if(busy&&first<0){
        if(++waits>7||idle.didTimeout){warmed=false;return;}
        root.requestIdleCallback(prepare,{timeout:3300});return;
      }
      const kind=jobs.splice(busy?first:0,1)[0];
      // The driver compiles beside the page. Ask, never wait for it.
      if(kind==='vanish'){
        let ready=true;
        try{ready=root.RVSpellVanish?.warm()!==false;}catch{/* made on first use */}
        if(!ready&&++polls<900)jobs.push('vanish');
      }
      else if(kind==='play'){
        let ready=true;
        try{ready=!root.RVSpellPlay||root.RVSpellPlay.warm()||root.RVSpellPlay.status().off;}catch{/* 2D stays */}
        if(!ready&&++polls<900)jobs.push('play');
      }
      else if(kind==='wear')try{root.RVSpellWear?.warm?.();}catch{/* drawn on first use */}
      else if(kind==='light'){
        let ready=true;
        try{ready=(!root.RVSpellGL||root.RVSpellGL.status().off||root.RVSpellGL.warm())&&root.RVSpellRite?.warm?.(!busy)!==false;}catch{/* 2D stays */}
        if(!ready)jobs.splice(Math.min(1,jobs.length),0,'light');
      }else try{
        const c=new root.OffscreenCanvas(160,108).getContext('2d');
        const q={x:95,y:54,t:1,age:.42,angle:0,charge:.7,power:1};
        if(kind==='dragon')root.RVFlameDragon?.draw(c,q);
        else root.RVSpellParticles?.draw(c,{t:1,element:kind,hands:[q]});
      }catch{/* The first visible stroke can build its own brushes. */}
      if(jobs.length)root.requestIdleCallback(prepare,{timeout:jobs.includes('light')?250:3300});
    }
    root.requestIdleCallback(prepare,{timeout:250});
  }
  // A frame on the host canvas does not cover a stopped camera. Only attach
  // plates to a currently measured head. If one returns, ask for one redraw.
  let head=null,key='',framing='',look=null;
  // A raised hand or a turned head can hide the face in the middle of an
  // arrival. Its last place is kept for as long as the circle, the lit eyes and
  // the flying armor need it, and when it returns it is reached in a third of
  // a second, not in one jump.
  // The same goes for the whole spell: the hands fight in front of the face, and
  // the costume must not blink off each time (Ryan, December 25).
  const HOLD=2.5,WORN=6,EASE=.30;
  let kept=null,shown=null,from=null,back=-Infinity;
  function remember(q){
    const now=root.performance.now();
    if(!q)return;
    if(kept&&shown&&now-kept.at>180&&now*.001-shown.t<.15){from=shown.h;back=now*.001;}
    kept={...q,at:now};
  }
  function between(a,b,k){
    const o={...b};
    for(const n in b)if(n!=='at'&&finite(b[n])&&finite(a[n]))o[n]=a[n]+(b[n]-a[n])*k;
    if(b.iris?.length===2&&a.iris?.length===2)o.iris=b.iris.map((q,i)=>q&&a.iris[i]?{...q,x:a.iris[i].x+(q.x-a.iris[i].x)*k,y:a.iris[i].y+(q.y-a.iris[i].y)*k}:q);
    return o;
  }
  // The face to paint on, and how strongly: h and k.
  function place(t,p){
    const h=kept,since=t-h?.at*.001,GONE=root.RVSpellRite?.TIME?.gone||0;
    if(!h||!(since>=-.01)||![h.x,h.eye,h.faceW,h.faceH].every(finite)||!(h.faceW>2&&h.faceH>2)){shown=null;return null;}
    const rite=p?.element&&p.age<GONE&&since<p.age+HOLD?unit((GONE-p.age)/.3):0,line=p?.trace&&GONE?unit((HOLD-since)/.3):0;
    const worn=p?.element&&!p.toy?unit((WORN-since)/.6):0;
    const k=Math.max(head?unit((.27-since)/.06):0,rite,line,worn);
    if(!(k>0)){shown=null;return null;}
    const u=unit((t-back)/EASE),now=from&&u<1?between(from,h,u*u*(3-2*u)):h;
    if(u>=1)from=null;
    shown={h:now,t};return {h:now,k};
  }
  root.document?.addEventListener?.('visibilitychange',()=>{
    if(root.document.hidden){root.RVHandSpells?.dropInk?.();root.RVSpellRite?.clear?.();}
  });
  function anchor(q){
    if(!root.RVHandSpells?.enabled?.())return;
    remember(q);
    head=q?{...q,at:root.performance.now()}:null;
    if(q)root.RVSpellVanish?.seen?.(q);
    if(waiting&&head){waiting=false;root.RVStage?.redraw?.();}
  }
  function configure(m){
    const api=root.RVHandSpells;
    if(!api)return;
    // Never carry an in-flight contact, drawing or projected face across a
    // switch. The selected minute keeps counting across supported views.
    const kind=m?.mask?m.camMode?'cam':'mask.'+(m.maskStyle||'classic'):m?.character;
    const next=m?.on&&m?.drawSpells?kind+'.'+!!m.mirror:'';
    const changed=key!==next;
    // The camera can flip or recrop without changing the chosen host.
    // A name-lane adjustment does not move the hand's drawing surface.
    const crop=m?.camMode?m.camAlign:null,shot=m?.camMode?m.camFrame:null;
    const view=[m?.zoom??1,m?.offsetX??0,m?.offsetY??0,m?.maskCam||'',m?.hostFraming||'auto',
      !!crop?.flip,crop?.dx??0,crop?.dy??0,crop?.zoom??1,
      !!shot?.mirror,shot?.room===true,shot?.zoom??1,shot?.x??0,shot?.y??0,m?.camMode?m.deskCam?.turn??0:0].join('/');
    try{root.RVSpellVanish?.view(next?kind:'');root.RVSpellVanish?.configure(m);}catch{/* the host stays visible */}
    api.configure(m);
    if(next&&!changed&&view!==framing)api.dropInk?.();
    if(changed||view!==framing)try{root.RVSpellRite?.clear?.();}catch{/* cleared on the next cast */}
    // No face of the last host or crop may be kept either.
    if(changed||view!==framing)kept=shown=from=null;
    look=m?.on&&m?.mask&&!m.camMode?m.maskStyle||'classic':null;
    framing=view;
    if(changed){
      head=null;waiting=false;key=next;
      if(next)api.frame({source:'switch',reset:true,blocked:true,t:root.performance.now()/1000});
      root.RVStage?.redraw?.();
    }
    if(next&&api.enabled())warm();
  }
  const headOnly=()=>true;   // Dec 24 evening rule: face and eyes only, on every host. No neck, shoulder or chest pieces anywhere
  // The camera picture bends around a black hole. Anything else, including
  // a pause or a failure, lets go of the picture in the same frame.
  function bend(hole,t){
    const beat=finite(t)&&t>=at?kick*unit((.45-(t-at))/.24):0;
    try{root.RVSpellVanish?.bend?.(hole||null,t,beat);}catch{/* the picture stays as it is */}
  }
  // The two classic hosts have tall hair and a face much wider than the body.
  // The helmet follows the pupils and the painted face, the armor the neck.
  function fitted(h){
    const [l,r]=h.iris||[];if(!l||!r||!(h.wide>8)||!(h.chin>4))return h;
    const a=finite(h.tilt)?h.tilt:0,x=(l.x+r.x)/2,eye=(l.y+r.y)/2,low=(eye-h.eye)*Math.cos(a)-(x-h.x)*Math.sin(a),chin=Math.max(4,h.chin-low);
    return {...h,x,eye,faceW:h.wide,faceH:2.7*chin,gap:100*Math.hypot(r.x-l.x,r.y-l.y)/h.wide,lift:.35*chin,
      bodyW:1.83*h.chin,bodyH:2.23*h.chin,bodyUp:low+.12*h.chin};
  }
  const sized=(h,k)=>h.bodyW?{gap:h.gap,lift:h.lift*k,bodyW:h.bodyW*k,bodyH:h.bodyH*k,bodyUp:h.bodyUp*k}:{gap:h.gap};
  // Both eyes are looked up in the bent picture. They give the new place,
  // angle and size of everything worn on the face.
  function follow(h){
    const a=finite(h.tilt)?h.tilt:0,s=(h.gap>8&&h.gap<90?h.gap:39)*h.faceW/200,x=Math.cos(a)*s,y=Math.sin(a)*s,van=root.RVSpellVanish;
    const yaw=finite(h.yaw)?h.yaw:0,plain={x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:a,yaw,...sized(h,1),clear:1};
    const l=van?.through?.(h.x-x,h.eye-y),r=van?.through?.(h.x+x,h.eye+y);
    if(!l||!r)return plain;
    const dx=r.x-l.x,dy=r.y-l.y,k=Math.max(.6,Math.min(1.7,Math.hypot(dx,dy)/(2*s)));
    return {x:(l.x+r.x)/2,eye:(l.y+r.y)/2,faceW:h.faceW*k,faceH:h.faceH*k,tilt:Math.atan2(dy,dx),yaw,...sized(h,k),clear:Math.min(l.clear,r.clear)};
  }
  // The hands in the Vanish pose: how much power they hold and how much of them
  // is left. From .85 s after the crows start nobody is there any more.
  function gather(p,t){
    if(!p.veil)return {power:.25+.75*unit(p.fold?.progress),k:1};
    const u=unit((t-p.veil.at-.30)/.55),k=1-u*u*(3-2*u);
    return k>.01?{power:1,k}:null;
  }
  // What a power does to its host: one soft light behind and around the body (body-glow.js, shared with the hype), in the
  // power's own colour. Ryan, Dec 30: "the powers can also be integrated into that. Because I don't like the face mask."
  // No costume, helmet, mark or flame touches the face, on any host.
  function shine(p,h,{age,alpha,reduced,beat=null,gather=false}){
    if(!(alpha>.005))return;
    const w=p.power,last=w?.supers?.at(-1),burst=last&&last.age<1.1?last.age/1.1:-1;
    try{root.RVBodyGlow?.power?.({element:gather?'raw':p.element==='space'?'star':p.element,k:alpha,age,gather,reduced,beat,
      charge:w?Math.max(w.k||0,burst>=0?last.k*unit((.55-burst)/.35):0):0,burst,force:last?.k||0,
      head:h?{x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:finite(h.tilt)?h.tilt:0}:null});}catch{/* one frame */}
  }
  // Face Cam with Eye color switched on, and only then: the eyes take the light, as before.
  function eyes(c,p,h,k,{t,beat,reduced}){
    const cam=root.RVRealCamera;if(!h||!(k>.03)||!/^cam\b/.test(key)||!cam?.ownEyes||cam.ownEyes())return;
    try{root.RVSpellWear?.gaze?.(c,{x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:finite(h.tilt)?h.tilt:0,gap:h.gap,t,beat,reduced,...(p.element?{element:p.element}:null)},k);}catch{/* one frame */}
  }
  // What is left of the circle. A power that is on, with no hand in the picture, showed nothing at all once its circle had gone: now its heat
  // stays low before the chest, soft uneven smoke lit in the power's colour with a few embers that rise slowly and fade. No line and no edge
  // anywhere. A 3D host is small under a large head, so there it lies before the chest, where the necklace is, and never on the belt. A held power is the light in the hand, so it steps back for that. At the very end it flares up once and is gone. Never on the
  // face, and the music does not move it.
  const hash=n=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x);},soft=(a,b,x)=>{const u=unit((x-a)/(b-a));return u*u*(3-2*u);};
  let left=0,leftAt=-Infinity,puffs={ink:'',list:[]},row=0;
  // Four small pictures: a plain soft glow, then three of smoke, hotter where it is thick. Every edge fades to nothing. Their shape is worked out
  // once, a few rows a frame while the circle is still there, and only the colour is new for another power. No frame waits for it.
  const PUFF=80,thick=new Float32Array(4*PUFF*PUFF),dice=Float32Array.from({length:4096},(_,i)=>hash(i));
  function shape(rows){
    const grid=(x,y,n)=>{const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b),at=n*289+i+j*57;return (dice[at&4095]*(1-u)+dice[at+1&4095]*u)*(1-v)+(dice[at+57&4095]*(1-u)+dice[at+58&4095]*u)*v;};
    for(const last=Math.min(4*PUFF,row+rows);row<last;row++)for(let x=0;x<PUFF;x++){
      const k=Math.floor(row/PUFF),X=(x+.5)/PUFF*2-1,Y=(row%PUFF+.5)/PUFF*2-1,R=Math.hypot(X,Y);let d=0;
      if(R<1&&!k){d=soft(1,0,R);d*=d;}
      else if(R<1){const n=k*7,wx=X+.5*(grid(X*2+9,Y*2+9,n+1)-.5),wy=Y+.5*(grid(X*2+9,Y*2+9,n+2)-.5);
        d=soft(1,.1,Math.hypot(wx,wy))*soft(1,.75,R)*soft(.16,.82,.55*grid(wx*2.2+9,wy*2.2+9,n+3)+.3*grid(wx*4.6+19,wy*4.6+19,n+4)+.15*grid(wx*9+29,wy*9+29,n+5));}
      thick[row*PUFF+x]=d;
    }
    return row>=4*PUFF;
  }
  function puff(ink,deep,hot){
    if(puffs.ink!==ink)puffs={ink,list:[]};
    const list=puffs.list,k=list.length;if(k>3||!shape(8)||typeof root.OffscreenCanvas!=='function')return list;
    try{
      const cv=new root.OffscreenCanvas(PUFF,PUFF),g=cv.getContext('2d'),im=g.createImageData(PUFF,PUFF),A=deep.split(',').map(Number),B=hot.split(',').map(Number);
      for(let i=0;i<PUFF*PUFF;i++){const d=thick[k*PUFF*PUFF+i],h=k?.6*d*d:0;for(let j=0;j<3;j++)im.data[i*4+j]=A[j]+(B[j]-A[j])*h;im.data[i*4+3]=255*d;}
      g.putImageData(im,0,0);list.push(cv);
    }catch{/* the embers alone */}
    return list;
  }
  function remains(c,p,h,{t,reduced,alpha,busy}){
    const own=root.RVSpellRite,T=own?.TIME;if(!T||!own.circle||!own.figure)return;
    const dt=t-leftAt>.5||t<leftAt?0:t-leftAt,end=p.toy?0:1-unit(p.remain/.95),to=p.age<T.lock||busy&&!end?0:1;leftAt=t;
    left+=(to-left)*(1-Math.exp(-dt*(to<left?6:end?9:3)));if(p.age<T.lock)left=0;
    const [deep,hot]=(own.LOOK?.[p.element]||own.LOOK?.[p.element==='space'?'star':'fire'])?.css||['255,92,10','255,206,96'],list=puff(p.element+deep,deep,hot);
    const flare=soft(0,.4,end),K=left*alpha*(1-soft(.5,1,end));if(!h||!(K>.01))return;
    const f=own.figure(h,look),clock=reduced?7.3:t,o={...own.circle(T.down+3,h,look),sway:0};
    const solid=!look&&!/^cam\b/.test(key),[hx,hy,ha,hb]=f.head;
    let seat=own.seat(o,Math.sin(Math.PI),-Math.cos(Math.PI)),chin=Math.max(hb,h.eye+.62*h.faceH-hy),wide=1,tall=1,bed=1,rise=1;
    if(solid){const jaw=h.bodyW?h.eye+.37*h.faceH:f.chin;seat={x:f.x,y:jaw+.50*f.bh};chin=jaw+13-hy;wide=Math.max(.6,Math.min(1,.8*f.bw/100));tall=1.35;bed=.62;rise=1.35;}
    // a light of radius r stays off the head altogether
    const clear=(x,y,r)=>soft(1.0,1.18,Math.hypot((x-hx)/(ha+r),(y-hy)/((y>hy?chin:hb)+r)));
    c.save();
    try{
      const now=c.globalAlpha,cloud=(i,x,y,r,flat,k)=>{const s=i<0?list[0]:list[1+i%3]||list[0];k*=clear(x,y,r*.55);if(!s||!(k>.004))return;c.globalAlpha=now*unit(k);c.drawImage(s,x-r,y-r*flat,2*r,2*r*flat);};
      // the heat that stays where the front of the circle was
      cloud(-1,seat.x-26*wide,seat.y+6,92*wide,.62*tall,K*bed*(.44+.3*flare));cloud(-1,seat.x+52*wide,seat.y-2,74*wide,.7*tall,K*bed*(.36+.3*flare));
      for(let i=0;i<5;i++){const v=clock*.22+i*3.7,n=Math.floor(v),w=hash(n+i*31)+(hash(n+1+i*31)-hash(n+i*31))*soft(0,1,v-n);
        cloud(i,seat.x+((i-2)*34+16*hash(i+5)-8)*wide,seat.y+4+34*(hash(i+11)-.5)*tall-10*flare,(38+34*hash(i+17))*wide*(1+.2*flare),.66*tall,K*bed*(.40+.52*w)*(1+.6*flare));}
      // smoke that comes off it, every wisp from its own place and at its own pace
      for(let i=0;i<9;i++){const life=3.6+2*hash(i+23),v=clock/life+hash(i+60),n=Math.floor(v),u=v-n,side=hash(n*17+i*5)*2-1;
        cloud(i+n,seat.x+(96*side+(14*hash(n+i*3)-7+10*side)*u)*wide,seat.y+(tall>1?26*hash(n*7+i)-2:8)-(40+30*hash(n*3+i)+16*flare)*u,(13+27*u)*wide,1.15,K*.86*rise*Math.sin(Math.PI*Math.pow(u,.7))*(1+.7*flare));}
      for(let i=0;i<(reduced?0:13);i++){
        const life=2.4+1.4*hash(i+3),v=clock/life+hash(i+40),n=Math.floor(v),u=v-n,side=hash(n*13+i*7)*2-1,X=seat.x+(88+13*u)*side*wide+3.5*Math.sin(clock*1.1+i*2),Y=seat.y+16*hash(n+i*9)-(44+34*hash(n*5+i)+46*flare)*u,size=(1+1.0*hash(i*3+n))*(1-.45*u),k=K*Math.sin(Math.PI*Math.pow(u,.6))*clear(X,Y,size*4);
        for(const [r,ink,s] of [[4.5,deep,.12],[2.3,deep,.34],[1,hot,1]]){c.globalAlpha=now*unit(k*s);c.fillStyle=`rgb(${ink})`;c.beginPath();c.arc(X,Y,size*r,0,tau);c.fill();}
      }
    }catch{/* one frame */}finally{c.restore();}
  }
  // The gathered power beside a spell that paints itself, such as Space.
  function power(c,p,o,host){
    let done=false;
    try{done=root.RVSpellGL?.draw(c,{element:'star',hands:[],shots:[],impacts:[],power:p.power,...(host?{face:host}:null),...o})===true;}catch{/* plain below */}
    if(!done)plain(c,p,o);
  }
  // Without a graphics card, or with less motion: the same three layers as
  // rings that hold still, and one wide ring when it is released.
  function plain(c,p,{t,beat,reduced,alpha}){
    const ink={fire:'255,150,40',lightning:'120,200,255',void:'180,90,255',star:'255,90,150',mech:'255,80,30'}[p.element]||'255,90,150';
    c.save();c.globalAlpha*=alpha;
    const ring=(x,y,r,w,a)=>{c.globalAlpha=alpha*a;c.strokeStyle=`rgba(${ink},1)`;c.lineWidth=w;c.beginPath();c.arc(x,y,Math.max(.1,r),0,tau);c.stroke();};
    try{
      for(const h of p.power.hands)for(let i=0;i<h.layer;i++)ring(h.x,h.y,24+17*i+(reduced?0:5*beat),2+i,.85-.15*i);
      for(const s of p.power.supers){const u=Math.min(1,s.age/.8);if(u<1)ring(s.x,s.y,30+(110+200*s.k)*(1-(1-u)**3),2+10*(1-u),.8*(1-u));}
    }finally{c.restore();}
  }
  function draw(c,{t,blocked=false,reduced=false}){
    const api=root.RVHandSpells;
    if(!api?.enabled?.()||!finite(t)||!c){bend(null,t);waiting=false;return false;}
    // The opening cover, or the cover of a change of look, hides the host. A
    // spell on top of it would hang in the air, so nothing is painted until it opens.
    if(root.VTBoot?.covered===true){bend(null,t);root.RVSpellVanish?.stop?.();waiting=true;return false;}
    const p=api.picture(t);
    // No spell means a visible host, whatever was running before.
    const vanish=root.RVSpellVanish;
    if(!p?.veil||blocked)vanish?.stop();
    bend(blocked||reduced?null:p?.hole,t);
    const stamp=t-at,decay=reduced||stamp<0?0:unit((.45-stamp)/.24);
    const beat=kick*decay,bass=low*decay;
    const near=place(t,p),hasHead=!!near,host=near?.h||null,there=near?.k||0;
    // Smoke outlives the line, and a mask keeps its hands of light.
    if(!p&&(blocked||!root.RVSpellRite?.live?.())){waiting=false;return false;}
    if(!p){
      c.save();
      try{c.scale(2,2);rite(c,p,host,{t,beat,bass,reduced});}catch{/* nothing left to show */}
      finally{c.restore();}
      waiting=false;return true;
    }
    const drawing=p.trace||p.miss||p.resolve;
    if(blocked||drawing&&(root.document?.hidden||root.VTBoot?.MANUAL||
      root.document?.getElementById?.('rvRelayStandby')?.hidden===false||
      (root.RVStageHands?.halted||root.RVStageHands?.blocked)?.()||root.RVRealCamera?.open?.())){
      api.dropInk?.();waiting=true;return false;
    }
    c.save();
    try{
      c.scale(2,2);
      // A mask covers the camera, so its wearer's hands stay visible as light
      // while they play or hold the wings. Power gathers in them for Vanish and
      // they go with their owner. A host who is gone has none.
      let glow=false;
      const wings=p.veil||p.fold?gather(p,t):null;
      if(wings&&!blocked&&!reduced&&root.RVSpellRite?.live?.())glow=rite(c,null,host,{t,beat,bass,reduced,wings});
      else if(p.toy&&!reduced&&root.RVSpellRite?.live?.())try{glow=root.RVSpellRite.draw(c,{t,p:null,head:hasHead?head:null,beat,bass,reduced})===true;}catch{/* the spell goes on without them */}
      if(p.veil||p.fold){
        if(blocked)return false;
        const h=head&&t-head.at*.001<.5?head:null;
        try{return vanish?.draw(c,{t,veil:p.veil,fold:p.fold,head:h,hands:p.veil?.hands,reduced,beat:reduced||t<at?0:kick*unit((.45-(t-at))/.24)})===true||glow;}
        catch{vanish?.stop();return glow;}
      }
      // Ribbons and Space: played by the hands for as long as the host likes.
      if(p.toy){
        const h=head&&t-head.at*.001<.5?{...head,k:unit((.5-(t-head.at*.001))/.2),bare:/^(cam|mask)\./.test(key)}:null;
        waiting=false;
        const shown=root.RVSpellPlay?.draw(c,{element:p.element,toy:p.toy,t,reduced,face:h,beat:reduced||t<at?0:kick*unit((.45-(t-at))/.24)})===true;
        const on=p.power&&(p.power.k>.02||p.power.supers.length);
        if(host)shine(p,fitted(host),{age:p.age,alpha:there*unit(p.remain/.32),reduced,beat});
        if(on)power(c,p,{t,beat,bass,reduced,alpha:1},host);
        remains(c,p,host?fitted(host):null,{t,reduced,alpha:there,busy:shown||!!on||!!root.RVSpellRite?.live?.()});
        return shown||glow||!!on||left>.01;
      }
      if(p.trace||p.miss){
        const h=host?fitted(host):null,at={t,beat,bass,reduced};
        rite(c,p,h,at);
        // While the power gathers, a first quiet light in the brand's own gold comes up behind the host.
        const k=p.trace?root.RVSpellRite?.gaze?.()||0:0;
        if(h&&k>.03){shine(p,h,{age:0,alpha:.34*k*there,reduced,gather:true});eyes(c,p,h,k*.85*there,at);}
        return true;
      }
      const alpha=unit(p.remain/.32);
      // Line, circle, light. The hands may fight from the first moment.
      const show=root.RVSpellRite,later=show&&!reduced;
      const lit=later?p.age-show.TIME.eyes:p.age;
      if(hasHead&&lit>=0){
        const h=fitted(host),f=p.hole?follow(h):{...h,clear:1},rise=reduced?1:unit(lit/1.2);
        shine(p,f,{age:lit,alpha:alpha*there*f.clear*(rise*rise*(3-2*rise)),reduced,beat});
        eyes(c,p,f,alpha*there*f.clear*unit(lit/.4)*.9,{t,beat,reduced});
      }
      const charge=p.power&&(p.power.hands.length||p.power.supers.length);
      const flight=p.hands.length||p.shots.length||p.impacts.length||p.bursts?.length||!!p.hole||!!charge;
      const cast=flight?{...p,t,beat,bass,reduced,alpha,...(host?{face:host}:null),
        ...(p.element==='mech'&&hasHead&&!headOnly()?{muzzles:root.RVSpellWear?.muzzles(fitted(host))}:null)}:null;
      const fresh=show?rite(c,p,host?fitted(host):null,{t,beat,bass,reduced,alpha,cast:reduced?null:cast}):false;
      if(flight){
        // The graphics card paints the whole cast or none of it. Any refusal
        // shows the 2D spell in this same frame, so a cast is never blank.
        // Mostly the circle and the smoke have already taken it along.
        const own=p.element!=='fire'&&p.element!=='lightning';
        let bright=cast.painted===true;
        if(!bright)try{bright=root.RVSpellGL?.draw(c,cast)===true;}catch{/* 2D below */}
        if(own)try{root.RVSpellWear?.[bright?'trim':'cast'](c,cast);}catch{/* one frame */}
        else if(!bright)root.RVSpellParticles?.draw(c,cast);
        if(!bright&&charge)plain(c,p,{t,beat,reduced,alpha});
        if(!bright&&p.element==='fire')for(const s of p.shots)if(s.dragon){
          const was=c.globalAlpha;
          c.globalAlpha*=unit(s.alpha)*alpha;
          root.RVFlameDragon?.draw(c,{...s,t,beat,reduced});
          c.globalAlpha=was;
        }
      }
      if(show&&!p.hole)remains(c,p,host?fitted(host):null,{t,reduced,alpha:alpha*there,busy:flight});
      waiting=!hasHead&&!flight&&!fresh;
      return !waiting;
    }finally{c.restore();}
  }
  return Object.freeze({audio,configure,anchor,draw});
});
