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
    const jobs=['light','vanish','play','forms','fire','lightning','dragon','wear'];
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
      else if(kind==='forms'){
        let ready=true;
        try{ready=root.RVSpellForms?.warm()!==false;}catch{/* the outlines need no texture */}
        if(!ready&&++polls<900)jobs.push('forms');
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
  // The measured edge of the performer's own face, in stage units. Only Face Cam
  // has one. A mask or a hero gets the shape of its measured size.
  const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
  function contour(){
    if(!/^cam\b/.test(key))return null;
    try{
      const a=root.RVRealCamera?.anchor?.(),lm=root.RVFacePose?.sample?.(root.performance.now())?.lm;if(!a?.to||!lm)return null;
      const w=root.innerWidth||360,h=root.innerHeight||640,k=Math.min(w/360,h/640),W=a.W||720,H=a.H||1280,flat=finite(lm[0]);
      const out=OVAL.map(i=>{const q=flat?a.to(lm[i*3],lm[i*3+1]):a.to(lm[i][0]??lm[i].x,lm[i][1]??lm[i].y);return [180+(q[0]/W-.5)*w/k,320+(q[1]/H-.5)*h/k];});
      return out.every(q=>finite(q[0])&&finite(q[1]))?out:null;
    }catch{return null;}
  }
  // The supercharge on the face: the shared forms, and their burst on release.
  function evolve(c,p,h,o){
    const w=p.power;if(!w||!h||!root.RVSpellForms)return;
    const last=w.supers?.at(-1),burst=last&&last.age<1.1?last.age/1.1:-1,k=Math.max(w.k,burst>=0?last.k*unit((.55-burst)/.35):0);
    if(!(k>.02)&&burst<0)return;
    const element=p.element==='space'?'star':p.element;
    try{root.RVSpellForms.level(k,{c,x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:h.tilt,gap:h.gap,outline:p.hole?null:contour(),element,burst,...o});}catch{/* one frame */}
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
        if(on&&host)evolve(c,p,fitted(host),{t,beat,reduced,alpha:there});
        if(on)power(c,p,{t,beat,bass,reduced,alpha:1},host);
        return shown||glow||!!on;
      }
      if(p.trace||p.miss){
        const h=host?fitted(host):null,at={t,beat,bass,reduced};
        rite(c,p,h,at);
        // The eyes fill with light while the power gathers.
        const k=p.trace?root.RVSpellRite?.gaze?.()||0:0;
        if(h&&k>.03)try{root.RVSpellWear?.gaze?.(c,{x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:finite(h.tilt)?h.tilt:0,gap:h.gap,t,beat,reduced},k*.85*there);}catch{/* one frame */}
        return true;
      }
      const alpha=unit(p.remain/.32);
      // Line, circle, eyes, armor. The hands may fight from the first moment.
      const show=root.RVSpellRite,later=show&&!reduced;
      const lit=later?p.age-show.TIME.eyes:p.age,worn=later?p.age-show.TIME.armor:p.age;
      if(hasHead&&lit>=0){
        const h=host;
        root.RVSpellFace?.draw(c,{x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,
          tilt:finite(h.tilt)?h.tilt:0,t,age:lit,remain:p.remain,
          beat,reduced,element:p.element,alpha:alpha*there});
        try{
          const h=fitted(host);
          const f=p.hole?follow(h):{x:h.x,eye:h.eye,faceW:h.faceW,faceH:h.faceH,tilt:finite(h.tilt)?h.tilt:0,yaw:finite(h.yaw)?h.yaw:0,...sized(h,1),clear:1};
          root.RVSpellWear?.draw(c,{...p,...f,bare:headOnly(),age:lit,suitAge:worn,t,beat,reduced,alpha:alpha*there*f.clear});
          evolve(c,p,f,{t,beat,reduced,alpha:alpha*there*f.clear});
        }catch{/* the spell goes on without it */}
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
      waiting=!hasHead&&!flight&&!fresh;
      return !waiting;
    }finally{c.restore();}
  }
  return Object.freeze({audio,configure,anchor,draw});
});
