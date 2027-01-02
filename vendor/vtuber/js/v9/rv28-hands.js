// One gesture reader for the stage interactions, before hand-loss smoothing.
// The music, gift and show channels are independent of costume and menu input.
(function(root) {
  'use strict';
  let reader,mode='off',cam=false,stage=false,last=0,lock=0,blocked=false,paused=false;
  let revision=0,lastSample=null,maskStyle='';
  let pickup=false;
  const time=()=>performance.now()/1000;
  // Report only counts and the effect that actually ran. Neither the original
  // hand coordinates nor a guessed power is sent back to the controls.
  let seenAt=-Infinity,seenSample=null,seenClock=null,seenCount=0,castUntil=0,powerAt=-Infinity;
  let phase='ready',charge=0;
  // One short-lived reason for the private controls. Never include joints,
  // coordinates, identities, images or a video frame in a status message.
  let contactAt=-Infinity,contactState='waiting';
  function check(code){contactAt=time();contactState=code;}
  function fingersAtPicture(hands){
    let reason='settling';
    for(const h of hands||[]){
      if(!h.on||!h.seen||h.held||h.moving)continue;
      if(h.score<.62||h.ambiguous){reason='weak';continue;}
      if(!h.whole||h.inPicture===false){reason='edge';continue;}
      if(!h.pinchAt||!h.tip)continue;
      if(h.f?.gap<.32&&h.pose!=='fist')return 'closed';
      if(h.pose==='fist')return 'fist';
      return 'hand';
    }
    return reason;
  }
  // Show 3.1 only. A rate counter also counts empty packets. Confirm a stable
  // stream from actual in-frame measurements in capture and arrival time.
  let pace=null;
  // The tracker converts phone wall stamps to its performance epoch before
  // dispatch. Old relays supplied wall time or no epoch at all. Never pick a
  // clock by which one makes a late or replayed exposure look younger.
  function captureAge(sample,clock){
    if(clock!=='performance')return sample>1e12?Date.now()-sample:0;
    const age=performance.timeOrigin+performance.now()-sample;
    return Number.isFinite(sample)&&sample>1e12&&Number.isFinite(age)&&age>=-5?age:Infinity;
  }
  function measuredPace(raw,stamp,now,aspect,age){
    const prev=pace;pace=null;
    if(root.location?.host!=='127.0.0.1:8797'||!(stamp>1e12)||
       age>190||age< -5||!raw?.length||raw.length>2)return;
    const sides=new Set();
    let edge=false;
    for(const h of raw){
      const a=h?.lm;
      if(!(h?.score>=.62)||h.coasting||h.held||h.ambiguous||
         !['Left','Right'].includes(h.handed)||sides.has(h.handed)||a?.length!==63)return;
      for(let i=0;i<63;i++){
        if(!Number.isFinite(a[i]))return;
        if(i%3===2||a[i]>=.012&&a[i]<=.988)continue;
        // A seated wrist can be fully visible in the last few pixels.
        // Only a real phone-camera pinch may use this cadence. Fingers,
        // clipped wrists, other powers and the original inset stay strict.
        if(i!==1||a[i]<=.988||a[i]>=1||!cam||!pickup||h.score>1||h.moving||h.seen===false)return;
        const view=eyes()?.status?.();
        if(!['phone','camera'].includes(view?.source)||!view.lensReady)return;
        edge=true;
      }
      sides.add(h.handed);
    }
    const side=raw.length===2?'both':raw[0].handed;
    const gap=stamp-prev?.sample,passed=1000*(now-prev?.at);
    const steady=prev?.side===side&&prev.aspect===aspect&&gap>=145&&gap<=255&&
      passed>=145&&passed<=255&&Math.abs(gap-passed)<=55;
    pace={sample:stamp,at:now,aspect,side,count:steady?Math.min(4,prev.count+1):1,
      inset:edge?0:steady?Math.min(4,prev.inset+1):1};
  }
  function sparseSample(n=1,grip=false){
    return (grip===true?pace?.count:pace?.inset)===4&&stage&&!paused&&!blocked&&(pace.side==='both'?2:1)===n&&
      time()-pace.at<.255?pace.sample:null;
  }
  function resetReadout(){
    contactAt=-Infinity;
    seenAt=powerAt=-Infinity;seenSample=seenClock=null;seenCount=charge=castUntil=0;phase='ready';
    pace=null;
  }
  function noteHands(raw,sample,t,clock,age){
    const stamp=Number.isFinite(sample)&&sample>0?sample:null;
    if(stamp!==null&&stamp===seenSample)return;
    if(Math.abs(age)>390||clock==='performance'&&seenClock===clock&&stamp<seenSample)return;
    if(stamp!==null&&seenSample!==null&&stamp<seenSample)resetReadout();
    seenAt=t;seenSample=stamp;seenClock=clock;seenCount=0;
    for(let i=0;i<Math.min(raw?.length||0,2);i++){
      if(root.VTHandGestures?.hasPoints?.(raw[i]))seenCount++;
    }
    if(!seenCount&&t>=castUntil){powerAt=-Infinity;phase='ready';charge=0;}
    return true;
  }
  function countAt(t){
    return stage&&t-seenAt<.39&&Math.abs(captureAge(seenSample,seenClock))<=390?seenCount:0;
  }
  function observePower(current,value,direct){
    if(!stage||mode!=='fire'||!!direct!==cam)return;
    const t=time();
    if(!countAt(t)||exclusive())return;
    if(current==='released'||current==='clap')castUntil=t+(current==='clap'?1.25:.96);
    else if(t<castUntil&&!value)return;
    else castUntil=0;
    phase=current;charge=Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;powerAt=t;
  }
  function feedback(){
    if(!stage)return {};
    const t=time(),hands=countAt(t),out={trackedHands:hands};
    if(root.RVHandSpells?.enabled?.()){out.spell=root.RVHandSpells.hint();const news=root.RVHandSpells.news?.();if(news?.items.length)out.spellNews=news;}
    if(cam&&root.RVSpellVanish)out.room=root.RVSpellVanish.room();
    if(root.location?.host==='127.0.0.1:8797'){
      out.handCheck=t-contactAt>=.39?'waiting':contactState;
      if(!hands&&['closed','hand','fist','weak','edge','settling'].includes(out.handCheck))out.handCheck='waiting';
    }
    if(mode==='fire'){
      const state=exclusive()?'blocked':t<castUntil?phase:!hands?'unavailable':
        t-powerAt>=.39||phase==='released'||phase==='clap'?'ready':phase;
      out.fireState={phase:state,charge:state==='charging'||state==='loaded'?charge:0,hands};
    }
    return out;
  }
  const eyes=()=>root.RVRealCamera;
  const crowd=()=>root.RVMochiLive;
  // Custom is sent as Fire without the performance preset. Its bindings,
  // including pinch and clap, belong entirely to the host.
  function modeFor(a){
    if(!a?.on||!a.mask||!a.handFx||a.handFxKind==='particle')return 'off';
    const p=a.handPowers;
    return p?.mode==='space'?'space':p?.mode==='flow'?'flow':p?.mode==='fire'&&p.performance===true?'fire':'off';
  }
  function configure(a) {
    root.RVMagicAuto?.follow?.(a?.magicAuto===true,a?.magicLevel);   // SHOW 3.1 MAGIC AUTO: the stage follows the desk's master switch
    stage=!!(a?.on&&a.mask);
    const next=modeFor(a),camera=stage&&!!a.camMode,flip=!!a?.mirror;
    // A timed spell pauses the ordinary hand layer that supplies the
    // mask projection. Never apply the previous look's transform to a
    // new mask. Keep the same spell, grip reader and selected mode.
    const style=stage&&!camera?(a.maskStyle||'classic'):'';
    if(project&&style&&maskStyle&&style!==maskStyle&&root.RVHandSpells?.enabled?.())project.retired=true;
    maskStyle=style;
    const grab=stage&&a.mochiPickup===true&&!a.fitHands&&(!a.handFx||next!=='off'||a.handPowers?.mode==='off');
    if(pickup!==grab){resetReadout();reader?.reset();last=lock=0;lastSample=null;pickup=grab;}
    if(mode!==next||cam!==camera||mirror!==flip||!stage) {
      if(stage||mode!==next||cam!==camera||mirror!==flip)revision++;
      resetReadout();project=good=lens0=null;facedFor=-Infinity;reader?.reset();last=lock=0;lastSample=null;blocked=paused=false;
    }
    mode=next;cam=camera;mirror=flip;
    // Native hosts project animated joints in avatar.js. Repeated settings
    // messages must not reset their held viewer every second.
    // A camera change is not a room reset. configure releases the outgoing
    // host's held/perched guests and changes hands without emptying the seats.
    const hosted=!!root.RVHostGuests?.accepts?.(a);
    if(!hosted){
      crowd()?.configure?.({stage,shown:!!a?.on&&a?.mochisOn!==false,off:a?.mochisOn===false,cam,mirror:!!a?.mirror,mode,layout:a?.mochiLayout,mood:a?.mochiMood,pickup:a?.mochiPickup===undefined?undefined:pickup,sounds:a?.maskSounds!==false});
    }
    if(!cam)eyes()?.configure?.(null,null,null);
  }
  function route(raw,aspect,busy,sample,clock){
    const t=time(),room=crowd(),lens=eyes();
    const spells=stage&&mode!=='off'&&root.RVHandSpells?.enabled?.()&&root.RVSpellMasks;
    // Soft: a late packet or a lost face. A spell in play carries on through it.
    const cancelSpell=(why,soft)=>spells?.frame?.({t,sample,revision,cam,blocked:soft!==true,snap:null,why});
    if(project&&Math.abs(project.asp-aspect)>.04)project=null;
    // An idle wrist can be transmitted repeatedly during a phone stall.
    // It cannot keep renewing the hand over face veto on a fresh expression.
    const age=captureAge(sample,clock);
    const observed=stage&&noteHands(raw,sample,t,clock,age);
    if(observed)check(!raw?.length?'empty':!seenCount?'invalid':'hand');
    else if(Math.abs(age)>390)check('late');
    blocked=stage&&!!busy;
    if(observed&&cam)lens?.observeHands?.(raw,aspect,t);
    if(!stage||mode==='off'&&!pickup)return stage&&!observed&&clock==='performance'?[]:raw;
    if(spells){const out=faceGap(spells,raw,aspect,sample,age,t,observed);if(out)return out;}
    if(!root.VTHandGestures){check('failed');return raw;}
    // A hand on the way to the mouth covers the face. Face Cam then has no face for a moment. A Mochi already on the
    // hand stays there on the last picture transform. Nothing else may start in this time.
    const faced=!cam||!!lens?.tracking?.();
    if(faced)facedAt=t;
    const linger=lingering(t);
    const suspend=blocked||!faced&&!linger;
    if(suspend!==paused){
      reader?.reset();last=lock=0;lastSample=null;paused=suspend;
      if(paused){room?.cancel?.();lens?.cancelCheek?.();lens?.feed?.(null,true);}
    }
    if(paused){
      cancelSpell(blocked?'busy':'face',!blocked);check(blocked?'busy':'face');
      room?.disarm?.();
      pace=null;
      return raw;
    }
    if(linger&&!faced)cancelSpell('face',!room?.holding?.());
    const hasGuests=room?.active?.(),wantsCheek=mode!=='off'&&cam&&lens?.wantsCheek?.();
    const stamped=Number.isFinite(sample)&&sample>0;
    const privateStage=root.location?.host==='127.0.0.1:8797'&&(cam||pickup);
    // Validate the capture even if the room is empty: Fire still runs there.
    if(!observed&&(clock==='performance'||privateStage&&stamped)){
      pace=null;
      if(Math.abs(age)>390){
        spells?.frame?.({t,sample,age,cam,revision,aspect,raw,snap:{hands:[]},map,why:'late'});
        lens?.cancelCheek?.();
        if(hasGuests)room?.hands?.({hands:[]},t);
      }
      return [];
    }
    if(observed)measuredPace(raw,sample,t,aspect,age);
    if(!spells&&!hasGuests&&!wantsCheek&&!lens?.reservesClap())return raw;
    if(!reader)reader=root.VTHandGestures.create();
    // The same capture can arrive twice. It cannot confirm a second finger
    // position or add speed to a toss. Accept sources without a capture clock.
    if((cam||pickup)&&stamped&&Math.abs(age)>420){
      lens?.cancelCheek?.();
      if(hasGuests)room?.hands?.({hands:[]},t);
      return [];
    }
    if(stamped&&sample===lastSample)return [];
    const rewind=stamped&&lastSample!=null&&sample<lastSample;
    if(t-last>(spells&&root.RVHandSpells.hint()?.kind==='drawing'?.75:.37)||rewind){
      reader.reset();
      if(rewind){room?.cancel?.();lens?.cancelCheek?.();}
    }
    lastSample=stamped?sample:null;
    last=t;
    const guestWarm=!!(observed&&cam&&pickup&&hasGuests&&privateStage&&stamped&&
      !rewind&&age>=-5&&age<=190&&seenCount===1&&['phone','camera'].includes(lens?.status?.()?.source));
    const snap=reader.step(t,raw,{aspect,guestWarm});
    if(observed&&seenCount){
      let reason=fingersAtPicture(snap.hands);
      // A cropped wrist may be omitted before the pose reader starts a
      // track. Tell the host why. Never infer a fingertip or a missing grip.
      const lm=raw?.length===1&&raw[0]?.lm;
      if(cam&&pickup&&reason==='settling'&&lm?.length===63&&
         (lm[0]<=0||lm[0]>=1||lm[1]<=0||lm[1]>=1))reason='edge';
      check(reason);
    }
    if(stamped)for(const h of snap.hands)h.sample=sample;
    if(snap.pickupOpen)snap.pickupOpen.sample=sample;
    // A Mochi under the hand comes before a spell, a menu and every hand effect.
    // While magic is in the hands, a wild Mochi that hops past must not switch it
    // off. Only fingers that really close on one, or a Mochi already held, do.
    const nips=r=>{const p=r?.lm;if(p?.length!==63)return false;const d=(a,b)=>Math.hypot((p[a*3]-p[b*3])*aspect,p[a*3+1]-p[b*3+1]),s=d(0,9);return s>0&&d(4,8)<s*.42&&d(0,8)>s*1.15;};
    const art=spells&&root.RVHandSpells?.picture?.();
    const casting=!!(art?.element||art?.trace?.state==='drawing')&&!room?.holding?.()&&!raw.some(nips);
    const near=!!(hasGuests&&pickup&&room?.reach?.(raw,aspect,stamped?sample:null,t))&&!casting;
    if(near||linger&&!faced){
      cancelSpell('covered',!room?.holding?.());lens?.cancelCheek?.();   // only a real grab ends a spell, a hand on its way pauses it
      room?.hands?.(snap,t);lock=t+.14;return [];
    }
    const menu=mode!=='off'&&cam&&lens?.feed?.(snap,room?.busy?.()||room?.holding?.());
    if(menu){
      cancelSpell();check('menu');
      lens?.cancelCheek?.();
      room?.disarm?.();
      lock=t+.14;return [];
    }
    if(cam&&lens?.exclusive?.()){cancelSpell();check('busy');lens.cancelCheek?.();room?.disarm?.();return raw;}
    if(spells){
      const held=!!room?.holding?.(),ownsContact=!!(held||room?.busy?.()||lens?.pulling?.());
      const consumed=spells.frame({t,sample,age,cam,revision,aspect,raw,snap:ownsContact?null:snap,map:ownsContact?null:map,
        blocked:held||!!root.document?.hidden||!!root.VTBoot?.MANUAL,reset:rewind});
      if(consumed&&!ownsContact){
        if(hasGuests)room?.hands?.({hands:[],spellPair:snap.hands},t);
        // A finger that only points leaves the ribbons on his wrists.
        lens?.cancelCheek?.();return mode==='flow'&&!root.RVHandSpells.owns()?raw:[];
      }
    }
    if(hasGuests) {
      const report=cam&&pickup&&observed&&seenCount===2?h=>check(fingersAtPicture([h])):null;
      const catchNow=room?.hands?.(snap,t,report);
      if(catchNow)lock=t+.14;
      if(catchNow||room?.busy?.()||room?.holding?.()){lens?.cancelCheek?.();return [];}
    }
    // An armed, local cheek pull is last in line. An ordinary open hand
    // remains available to the show until the cheek contact is deliberate.
    if(wantsCheek&&lens?.pullCheek?.(snap,t)){lock=t+.14;return [];}
    if(t<lock)return [];
    return raw;
  }
  let facedAt=-Infinity,lens0=null;
  function lingering(t){
    const room=crowd();
    if(!cam||!pickup||blocked||eyes()?.tracking?.()||!lens0)return false;
    return !!room?.holding?.()&&t-facedAt<2.4||!!room?.busy?.()&&t-facedAt<1.2;
  }
  // Magic is made in front of the face, so a hand that hides it is the normal
  // case (Ryan, December 25). A covered or missed face never drops the hand.
  // On Face Cam only the place of the camera picture matters, and that is
  // known without a face. A look that saw no face at all starts nothing, and
  // a face gone for longer than this has left.
  const COVER=10;
  let live0=false;
  let facedFor=-Infinity;
  const covered=t=>cam&&!!lens0&&t-facedFor<COVER;
  const picturePlace=aspect=>{const v=lens0&&root.RVCameraView?.overlay?.(aspect,1,lens0.W,lens0.H);return typeof v?.to==='function'?v.to:null;};
  // Follow the camera picture as it is drawn now, but only where it gave the
  // same place while the face was seen. Otherwise keep the last place.
  function seePicture(aspect){
    const a=eyes()?.anchor?.();if(!a?.to||!(a.W>0&&a.H>0))return;
    lens0={to:a.to,W:a.W,H:a.H,aspect};
    const now=picturePlace(aspect);
    live0=!!now&&[[.2,.3],[.8,.7]].every(([u,v])=>{const p=a.to(u,v),q=now(u,v);return Math.hypot(p[0]-q[0],p[1]-q[1])<.01*a.W;});
  }
  function faceGap(spells,raw,aspect,sample,age,t,observed){
    if(!cam||blocked)return false;
    if(eyes()?.tracking?.()){facedFor=t;seePicture(aspect);return false;}
    // A Mochi on the hand keeps its own rules, below.
    if(!covered(t)||!root.VTHandGestures||crowd()?.holding?.()||crowd()?.busy?.()&&root.RVHandSpells.hint()?.kind!=='drawing')return false;
    const stamp=Number.isFinite(sample)&&sample>0?sample:null;
    if(observed&&(stamp===null||stamp!==lastSample)){
      if(!reader)reader=root.VTHandGestures.create();
      const back=stamp!==null&&lastSample!=null&&stamp<lastSample;
      if(back||t-last>(root.RVHandSpells.hint()?.kind==='drawing'?.75:.37))reader.reset();
      last=t;lastSample=stamp;
      const snap=reader.step(t,raw,{aspect});
      if(stamp!==null)for(const h of snap.hands)h.sample=stamp;
      const used=spells.frame({t,sample,age,cam,revision,aspect,raw,snap,map,blocked:!!root.document?.hidden||!!root.VTBoot?.MANUAL,reset:back,why:raw?.length?undefined:'face'});
      return used&&!(mode==='flow'&&!root.RVHandSpells.owns())?[]:raw;
    }
    if(!observed)spells.frame({t,sample,age,cam,revision,aspect,raw:[],snap:{hands:[]},map,why:'face'});
    return raw;
  }
  const halted=()=>blocked||cam&&!eyes()?.tracking?.()&&!covered(time())&&!lingering(time());
  function owns(){return !blocked&&stage&&(root.RVHandSpells?.owns?.()||time()<lock||!!crowd()?.busy?.()||!!crowd()?.holding?.()||!!eyes()?.open?.()||!!eyes()?.pulling?.());}
  let project=null, mirror=false;
  // A mask moves to its resting pose when the face is covered. The hand must
  // not go with it: it keeps its place, and eases to the new one afterwards.
  let maskFaceAt=-Infinity,good=null,kept=false,backAt=-Infinity;
  const ease=(from,to,k)=>{for(const n of ['mx','my','fx','fy','fw','s'])if(Number.isFinite(from[n])&&Number.isFinite(to[n]))to[n]=from[n]+(to[n]-from[n])*k;return to;};
  function projection(m,asp){
    if(cam || !m || !Number.isFinite(m.s))return;
    const t=time(),gone=t-maskFaceAt,same=project&&!project.retired&&Math.abs(project.asp-m.asp)<.04&&Math.abs(project.w-asp)<.04;
    if(same&&root.RVHandSpells?.enabled?.()&&gone>.25&&gone<COVER){
      // If the mask has begun to move already, go back to the place it had
      // with the last face.
      project=ease(project,{...project,...(good&&Math.abs(good.asp-m.asp)<.04&&Math.abs(good.w-asp)<.04?good:null),t},1-Math.exp(-Math.max(0,t-project.t)/.06));
      kept=true;return;
    }
    if(kept&&same)backAt=t;
    kept=false;
    const next={...m,w:asp,t};
    if(same&&good&&t-backAt<.9){
      const k=(t-backAt)/.9;ease(good,next,k*k*(3-2*k));
    }
    project=next;
  }
  // Hand effects off: nothing draws the hand layer that supplies the projection above, and a hand was read at the raw
  // camera place, beside the picture. The same sum from the drawn head and the raw face keeps it lined up.
  let rawFace=null;
  function faceSeen(lm,asp){
    if(!cam&&lm?.length>=1404){
      const t=time();
      if(project&&!project.retired&&!kept&&t-backAt>=.9&&t-maskFaceAt<.2)good={...project};
      maskFaceAt=t;
    }
    if(!pickup||cam||!lm||lm.length<1404||!(asp>0))return;
    const x=(lm[702]+lm[1362])/2,y=(lm[31]+lm[457])/2,w=Math.hypot((lm[1362]-lm[702])*asp,lm[1363]-lm[703]);
    if(!(w>.01)||!Number.isFinite(x+y+w))return;
    if(!rawFace||Math.abs(rawFace.asp-asp)>.04||time()-rawFace.t>1.5)rawFace={x,y,w,asp,t:time()};
    else{rawFace.x+=(x-rawFace.x)*.06;rawFace.y+=(y-rawFace.y)*.06;rawFace.w+=(w-rawFace.w)*.06;rawFace.t=time();}
  }
  function plainProjection(q,w,h){
    if(!wantsProjection()||!rawFace||!q?.ok||!(q.scale>0&&w>0&&h>0))return;
    const A=w/h,unit=2*q.scale/h;
    projection({fx:rawFace.x,fy:rawFace.y,fw:rawFace.w,asp:rawFace.asp,
      mx:(2*q.x/w-1)*A,my:1-2*q.y/h-.42*unit,s:2*.98*unit/rawFace.w*.80},A);
  }
  const wantsProjection=()=>stage&&pickup&&!cam&&(!project||time()-project.t>.03);
  // The foreground is a 360 by 640 logical picture centered inside the OBS canvas.
  function screen(x,y) {
    const k=Math.min(innerWidth/360,innerHeight/640)||1;
    return [180+(x-.5)*innerWidth/k,320+(y-.5)*innerHeight/k];
  }
  function map(u,v) {
    let a=cam&&eyes()?.anchor();
    if(a?.to)lens0={...lens0,to:a.to,W:a.W,H:a.H};
    else if(covered(time())||cam&&lingering(time()))a=lens0&&{...lens0,to:live0&&picturePlace(lens0.aspect)||lens0.to};
    if(a?.to){const q=a.to(u,v);return screen(q[0]/a.W,q[1]/a.H);}
    // Preserve a carried guest's grip until release or a fresh projection.
    if(project?.retired&&!crowd()?.holding?.())project=good=null;
    const m=project;
    if(!cam&&m&&(time()-m.t<(pickup?2.5:.48)||crowd()?.holding?.()||root.RVHandSpells?.owns?.())){
      const x=m.mx+(u-m.fx)*m.asp*m.s,y=m.my-(v-m.fy)*m.s;
      return screen(.5+(mirror?-x:x)*.5/m.w,.5-y*.5);
    }
    return screen(!cam&&mirror?1-u:u,v);
  }
  function pulseTarget(b,asp,direct){
    if(cam!==direct||blocked||!stage||mode==='off'||exclusive())return null;
    const sign=!cam&&mirror?-1:1;
    const p=screen(.5+sign*b.x*.5/asp,.5-b.y*.5);
    const q=screen(.5+sign*(b.x+b.dx)*.5/asp,.5-(b.y+b.dy)*.5);
    const dx=q[0]-p[0],dy=q[1]-p[1],size=Math.hypot(dx,dy);
    if(!(size>.0001))return null;
    const hit=crowd()?.pulseTarget?.(p[0],p[1],dx,dy);
    return hit?{range:hit.distance/size,arrive:hit.arrive}:null;
  }
  function laser(b,asp,direct){
    if(cam!==direct||blocked||!stage||mode==='off'||exclusive())return;
    const sign=!cam&&mirror?-1:1;
    const p=screen(.5+sign*b.x*.5/asp,.5-b.y*.5);
    const vx=sign*b.dx*innerWidth/asp,vy=-b.dy*innerHeight,d=Math.hypot(vx,vy);
    if(d>0)crowd()?.beam?.(p[0],p[1],vx/d,vy/d);
  }
  function exclusive(){
    return owns()||!!eyes()?.exclusive?.()||mode!=='off'&&(blocked||cam&&!eyes()?.tracking?.());
  }
  function projectileScreen(x,y,direct){
    if(!stage||blocked||cam!==!!direct||mode!=='fire'||exclusive()||!Number.isFinite(x)||!Number.isFinite(y))return null;
    return screen(!cam&&mirror?1-x:x,y);
  }
  root.RVStageHands={halted,failed:()=>check('failed'),sparseSample,feedback,observePower,projectileScreen,projection,wantsProjection,faceSeen,plainProjection,map,laser,pulseTarget,screen,modeFor,configure,route,owns,revision:()=>revision,
    blocked:()=>blocked||cam&&!eyes()?.tracking?.()&&!lingering(time()),exclusive};
})(window);
