// Only the RV phone canvas supplies on-air pixels. A private fitting can
// temporarily borrow its selected OBS camera from the adjacent board.
(function (root) {
  'use strict';
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), now=()=>performance.now()/1000;
  const energy={joy:0,wow:0,sad:0,puff:0}, gates=Object.create(null);
  const dwell={joy:.18,wow:.16,sad:.26,puff:.23};
  let painted=-100, skin=null;
  let eyeInk='', live=null; // eye colour picked for this host, and the face for the picture on screen now
  function clearGates(){
    for(const k in energy){
      energy[k]=0;gates[k]={hold:null,count:0,off:null,target:0,on:false,start:0};
    }
    painted=-100;
  }
  clearGates();
  // Arming requires several different measured packets. Brief changes of
  // expression within a held look settle before it releases. Only painting
  // is interpolated between packets, no new expression is inferred there.
  // sure: the face reader has already waited for it to hold (js/v9/face-read.js).
  function measure(k,score,t,sure=false){
    // SHOW 3.1 MAGIC AUTO sensitivity (Calm = as made; Wild = a lower level and a shorter hold). The way out is unchanged.
    const eager=root.RVMagicAuto?.faceScale?.()||{level:1,dwell:1};
    const g=gates[k],start=(k==='sad'?.41:.46)*eager.level;
    if(!g.on&&sure){g.on=true;g.start=t;g.off=null;}
    if(!g.on){
      if(score<start){g.hold=null;g.count=0;return;}
      if(g.hold===null)g.hold=t;
      if(++g.count<3||t-g.hold<dwell[k]*eager.dwell)return;
      g.on=true;g.start=t;g.off=null;
    }
    if(score>.21){g.off=null;g.target=clamp(.16+score*.91);return;}
    if(g.off===null)g.off=t;
    if(t-g.off<(k==='sad'?.15:.105))return;
    g.hold=g.off=null;g.count=g.target=0;g.on=false;
  }
  function settle(t){
    const dt=clamp(t-painted,0,.085);painted=t;
    for(const k in energy){
      const g=gates[k],v=g.target*clamp(1+(holdEnd()-t)/.07);
      const tau=v>energy[k]?.083:k==='sad'?.155:.105;
      energy[k]+=(v-energy[k])*(1-Math.exp(-dt/tau));
      if(!v&&energy[k]<.012)energy[k]=0;
    }
  }
  let restPuff=0, restCount=0, A, camera, enabled=false, group=false, mode='off', menu=false, open=false, lens=false, reaction=false, choice='', biteAt=-10;
  let boost=false; // Strength belongs to this camera session. It never changes expression detection.
  let cheek=null,nearHandUntil=-1,pinchReserved=false,privateFaceUntil=-1,cardArming=false,lastTest=null,testUntil=-1;
  let roundMouth=0,tearsAt=-100;
  let seen=-100, lastRead=-100, jaw=0, points=null, select, timeOpen=-1, quiet=0, contact=null, hover=null, finger=null;
  let projected=-100, frameAspect=0, manual=false, input='', inputAt=-100, capture=0;
  // The camera this page draws itself: the phone, or a camera plugged into this PC (js/v9/camera-source.js).
  const phone=()=>{const p=root.__phoneBg?.();return !!p?.live&&(input==='phone'||p.direct===true&&input==='webcam');};
  const fresh=()=>enabled && !!points && goneAt<0 && now()-seen<.23;
  // A few lost numbers are not a face that left. What is already playing keeps
  // its last place for .40 s (.25 when the tracker says it sees nobody), then
  // closes over .20 s. Nothing new starts meanwhile: fresh() still says no.
  let goneAt=-1;
  const holdEnd=()=>Math.min(seen+.40,goneAt<0?Infinity:goneAt+.25);
  const stand=t=>enabled&&points?clamp(1+(holdEnd()-t)/.20):0;
  const playing=t=>!!eyeInk||tearLeft(t)>0||Object.values(energy).some(v=>v>.02)||
    !!root.RVCameraReacts?.busy?.(t)||!!root.RVFaceExtras?.active?.(t);
  function steady(){
    for(const k in gates)if(!gates[k].on){gates[k].hold=null;gates[k].count=0;}
    if(!autoTears){cryStart=-1;cryPackets=0;}
  }
  const tracking=()=>fresh()&&!!A?.to&&A.W>0&&A.H>0&&A.unit>0&&now()-projected<.32;
  const fitting=root.location?.host==='127.0.0.1:18791'&&root.location.pathname==='/avatar.html'&&
    /^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search);
  let localPort=null,preview=null,lastStopped=0;
  const localPicture=()=>!!(fitting&&preview&&input==='webcam'&&!document.hidden&&
    Math.abs(performance.timeOrigin+performance.now()-preview.at)<340);
  function lensReady(){
    if(localPicture())return tracking();
    const picture=root.__phoneBg?.();
    return !!(phone()&&tracking()&&Math.abs(picture.aspect/frameAspect-1)<=.055);
  }
  const occupied=()=>!!(root.RVMochiLive?.busy?.()||root.RVMochiLive?.holding?.()||root.RVStageHands?.blocked?.());
  // The hands layer also calls itself blocked when the face numbers stop. While
  // the last pose stands, only a Mochi in someone's hands ends what is playing.
  const taken=t=>tracking()||!(stand(t)>0)?occupied():!!(root.RVMochiLive?.busy?.()||root.RVMochiLive?.holding?.());
  const otherAct=t=>!!(open||contact||exclusive()||cheek||taken(t)||manual||cardArming||t<privateFaceUntil||t<nearHandUntil||t<testUntil);
  const TEAR_SECONDS=30;
  // A natural sad face cries for a few seconds and as long as it lasts. Only the
  // button and the big held stage cry get the full length at once.
  const SHORT_CRY=6;
  let tearSpan=TEAR_SECONDS;
  const tearLeft=t=>reaction&&boost&&t>=tearsAt?Math.max(0,tearSpan-(t-tearsAt)):0;
  // What this host's face does compared with how it rests. It keeps learning while
  // Faces is off, so the switch works the moment it goes on.
  const reader=root.RVFaceRead?.create?.()||null;
  let natural=null;
  // A measured frown still gets its brief reaction. Only an uninterrupted,
  // closed-mouth stage hold can promote that to a full-length performance.
  let cries=[],sadAt=-1;
  let autoTears=false,cryStart=-1,cryPackets=0,cryLock=false,relaxAt=-1,showSerial=null;
  function stopCry(lock=true){
    tearsAt=-100;tearSpan=TEAR_SECONDS;autoTears=false;cryStart=relaxAt=-1;cryPackets=0;cryLock=lock;
  }
  // The extras layer only sees the active, same-generation portrait. Never
  // retain pixels, listener handles or an identifier for the actual host.
  let generation=0,signals=null,glintAt=-100,glintColor='';
  function clearExtras(){
    generation++;signals=null;glintAt=-100;glintColor='';
    try{root.RVFaceExtras?.reset?.();}catch(_){/* optional layer */}
  }
  function glint(hex){
    const t=now();
    if(typeof hex!=='string'||!/^#[a-f\d]{6}$/i.test(hex)||t-glintAt<2.2||!canAct(t)||tearLeft(t)>0)return false;
    glintColor=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',');
    glintAt=t;return true;
  }
  function extras(c,a,t,k,values,tear){
    if(!boost||!signals||!root.RVFaceExtras?.paint)return;
    c.save();
    try{
      const act=root.RVCameraReacts?.active?.(t);
      const blocked=otherAct(t);
      const span=(i,j)=>Math.hypot((skin[3*i]-skin[3*j])*frameAspect,skin[3*i+1]-skin[3*j+1]);
      const reaction=tear?'tears':act?.kind||(values.sad>.22?'sad':values.wow>.22?'wow':values.joy>.22?'joy':'');
      root.RVFaceExtras.paint(c,{lm:skin,to:a.to,W:a.W,H:a.H,live},{
        now:t,seen,generation,blocked,busy:blocked||tear||!!act,reaction,manual:tear?!autoTears:!!act?.manual,
        auto:root.RVMagicAuto?.on===true,lens,alpha:k,natural,bs:signals,energy:{...values},
        eyeL:span(386,374)/Math.max(.0001,span(263,362)),eyeR:span(159,145)/Math.max(.0001,span(33,133)),
        gap:span(13,14)/Math.max(.0001,span(10,152)),stand:stand(t)
      });
    }catch(_){/* An optional performance layer must never blank the camera. */}
    finally{c.restore();}
  }
  function showContext(context){
    const serial=context?.state==='ready'&&Number.isSafeInteger(context.serial)?context.serial:null;
    if(serial!==showSerial){
      showSerial=serial;
      clearExtras();root.RVCameraReacts?.reset?.();
      if(autoTears||cryStart>=0)stopCry();
    }
  }
  const cryVeto=(t,held)=>(!held&&!tracking())||otherAct(t)||!reaction||!boost||root.RVMagicAuto?.on!==true||
    root.RVCameraReacts?.busy?.(t)||gates.joy.on||gates.wow.on;
  function readCry(f,t,stamp,grief,down,blink){
    if(autoTears&&(!tearLeft(t)||cryVeto(t)))stopCry();
    const sad=natural?.level.sad>0;
    if(cryLock){
      if(natural?.ready?natural.raw?.sad>.55:grief>.20)relaxAt=-1;
      else if(relaxAt<0)relaxAt=t;
      else if(t-relaxAt>.35)cryLock=false;
      return;
    }
    if(tearLeft(t)){
      if(autoTears&&sad&&tearSpan<TEAR_SECONDS&&tearLeft(t)<2)tearSpan=Math.min(TEAR_SECONDS,t-tearsAt+2);
      return;
    }
    // Dec 31: the third natural cry inside ninety seconds has to be held on purpose.
    while(cries.length&&t-cries[0]>90)cries.shift();
    if(!sad)sadAt=-1;else if(sadAt<0)sadAt=t;
    if(sad&&stamp&&!cryVeto(t)&&(cries.length<2||t-sadAt>=1.6)){cries.push(t);tearsAt=t;tearSpan=SHORT_CRY;autoTears=true;cryStart=-1;cryPackets=0;return;}
    const span=(i,j)=>Math.hypot((points[3*i]-points[3*j])*f.w,(points[3*i+1]-points[3*j+1])*f.h);
    const level=root.RVMagicAuto?.faceScale?.()?.level||1;
    const strong=Math.max(.52,.72*level);
    if(!stamp||grief<(cryStart<0?strong:strong*.82)||down>.36||blink>.68||jaw>.14||roundMouth>.22||
      !(span(13,14)<span(61,291)*.10)||cryVeto(t)){
      cryStart=-1;cryPackets=0;return;
    }
    if(cryStart<0)cryStart=t;
    if(++cryPackets>=6&&t-cryStart>=.75&&gates.sad.on){
      tearsAt=t;tearSpan=TEAR_SECONDS;autoTears=true;cryStart=-1;cryPackets=0;
    }
  }
  const stageBlocked=t=>otherAct(t)||(!autoTears&&tearLeft(t)>0);
  const canAct=t=>reaction&&boost&&tracking()&&!stageBlocked(t)&&!root.RVCameraReacts?.busy?.(t);
  const resetActs=()=>{clearExtras();stopCry(false);try{root.RVCameraReacts?.reset?.();}catch(_){/* optional layer */}};
  // Selecting Trails inside Fire must not leave the fire gestures armed or
  // stack the older ten fingertip trails on top of the new wrist material.
  const silkOnly=()=>!!(enabled&&menu&&!manual&&choice==='trails'&&mode!=='off'&&root.RVWristSilk);
  const exclusive=()=>enabled&&menu&&!!choice&&choice!=='hands'&&!silkOnly();
  // The raw camera packet may have no usable eyeWide or mouthFrown scores.
  // Measure the same landmarks as face-signal, relative to this face's own
  // neutral. These four small measurements never leave this camera session.
  let restProfile=0, restVersion=0;
  const rest={count:0,since:0,eyeR:0,eyeL:0,lipR:0,lipL:0};
  const detail={wide:0,sad:0};
  // A mild resting smile or narrowed lids can be normal for this person.
  // Keep a separate local reference for brow slope and lip movement. It is
  // never a substitute for measured action on a second region of the face.
  const shape={};
  let ref=null,lastMesh=null,meshAt=-100;
  function readShape(f,t,v,both,blink,round,eyeR,eyeL,lipR,lipL,opening,browR,browL){
    if(!Number.isFinite(browR+browL)||!(f.at>0))return;
    const pose=[eyeR,eyeL,lipR,lipL,browR,browL];
    // A replayed static mesh with a new arrival stamp cannot earn a hold.
    if(lastMesh&&pose.some((val,i)=>Math.abs(val-lastMesh[i])>.00008))meshAt=t;
    lastMesh=pose;
    const clear=blink<.39&&Math.min(eyeR,eyeL)>.155&&Math.max(eyeR,eyeL)<.52&&
      Math.min(eyeR,eyeL)>.61*Math.max(eyeR,eyeL)&&both('eyeLookDown')<.29&&
      round<.21&&v('cheekPuff')<.25;
    const closed=clear&&jaw<.12&&opening<.049;
    const smile=Math.max(v('mouthSmileLeft'),v('mouthSmileRight'));
    const roll=Math.max(v('mouthRollUpper'),v('mouthRollLower'));
    const up=Math.max(v('browOuterUpLeft'),v('browOuterUpRight'),v('browInnerUp'));
    const calm=closed&&blink<.19&&up<.24&&both('browDown')<.18&&
      both('mouthFrown')<.12&&roll<.18&&v('mouthShrugLower')<.27&&
      smile<.66&&Math.max(Math.abs(lipR),Math.abs(lipL))<.075&&
      Math.abs(lipR-lipL)<.044&&Math.abs(browL-browR)<.06;
    if(calm){
      if(!ref)ref={since:t,n:0,pose:pose.slice()};
      if(pose.every((val,i)=>Math.abs(val-ref.pose[i])<(i<2?.057:.032))){
        const a=1/Math.min(120,++ref.n);
        pose.forEach((val,i)=>{ref.pose[i]+=a*(val-ref.pose[i]);});
      }else if(ref.n<8)ref=null;
    }else if(ref&&ref.n<8)ref=null;
    if(!ref||ref.n<8||t-ref.since<.30)return;
    shape.rest=calm;
    const [er,el,mr,ml,br,bl]=ref.pose;
    const asym=Math.abs((lipR-mr)-(lipL-ml));
    const lift=Math.max(lipR-mr,lipL-ml),drop=Math.min(mr-lipR,ml-lipL);
    const skew=Math.abs(v('browOuterUpLeft')-v('browOuterUpRight'));
    const pull=Math.max(v('mouthLeft'),v('mouthRight'),both('mouthDimple'));
    shape.crooked=closed&&asym>.075&&lift>.054&&skew>.19&&smile>.19&&pull>.13;
    if(t-meshAt>.145)return;
    shape.wide=clear&&Math.min(eyeR/er,eyeL/el)>1.14&&
      Math.min(eyeL,eyeR)>.34&&up>.51&&both('browOuterUp')>.42;
    if(!closed)return;
    shape.sly=shape.crooked;
    if(smile>.2||asym>.075)return;
    // Reject a reading furrow. An inward plunging brow needs a braced
    // mouth; sorrow needs the reverse brow angle and both corners down.
    const angle=Math.min(browR-br,browL-bl),low=Math.min(br-browR,bl-browL);
    shape.hot=low>.072&&Math.max(browR,browL)<-.036&&both('browDown')>.19&&
      both('eyeSquint')>.28&&Math.max(roll,both('mouthPress'),both('noseSneer'))>.30;
    // Gentle, elevated inner brows with a soft downturn can get a wet
    // eyelid, never by themselves the thirty-second stage performance.
    shape.water=drop>.039&&Math.max(lipL,lipR)<0&&angle>.046&&v('browInnerUp')>.21;
    shape.sad=drop>.052&&Math.max(lipL,lipR)<-.034&&angle>.022&&
      (v('mouthShrugLower')>.37||v('browInnerUp')>.22||both('mouthFrown')>.18);
  }
  function readDetail(f,t,dt,quietFace,blink,round,v,both){
    shape.hot=shape.sad=shape.water=shape.sly=shape.wide=shape.crooked=shape.rest=false;
    detail.wide=detail.sad=0;
    const lm=f.lm, w=f.w, h=f.h, m=f.mat;
    const x=i=>lm[3*i]*w, y=i=>-lm[3*i+1]*h, z=i=>-lm[3*i+2]*w;
    const span=(i,j)=>Math.hypot(x(i)-x(j),y(i)-y(j),z(i)-z(j));
    const right=span(33,133), left=span(263,362);
    const dx=(x(263)+x(362)-x(33)-x(133))*.5, dy=(y(263)+y(362)-y(33)-y(133))*.5;
    const distance=Math.hypot(dx,dy);
    if(!(right>7&&left>7&&distance>18&&Math.min(right,left)>.68*Math.max(right,left)))return;
    // Project onto the head's own vertical axis. Older senders without the
    // transform still have an eye line, sufficient to remove picture roll.
    let ux=-dy/distance, uy=dx/distance, uz=0;
    if(m){
      const scale=Math.hypot(m[4],m[5],m[6]), depth=Math.hypot(m[8],m[9],m[10]);
      if(!(scale>0&&depth>0&&m[10]>.83*depth&&Math.abs(m[9])<.43*depth))return;
      ux=m[4]/scale;uy=m[5]/scale;uz=m[6]/scale;
    }
    const up=i=>x(i)*ux+y(i)*uy+z(i)*uz;
    const eyeR=(up(159)+up(158)+up(160)-up(145)-up(153)-up(144))/(3*right);
    const eyeL=(up(386)+up(385)+up(387)-up(374)-up(380)-up(373))/(3*left);
    // The lip line falls with the jaw. A vowel alone is not a frown.
    const top=up(13), opening=Math.max(0,top-up(14)), line=top-.42*opening;
    const lipR=(up(61)-line)/distance, lipL=(up(291)-line)/distance;
    if(!Number.isFinite(eyeR+eyeL+lipR+lipL)||Math.max(Math.abs(lipR),Math.abs(lipL))>.22)return;
    readShape(f,t,v,both,blink,round,eyeR,eyeL,lipR,lipL,opening/distance,
      (up(55)-up(46))/distance,(up(285)-up(276))/distance);
    const ready=rest.count>=8&&t-rest.since>=.24;
    if(ready){
      const spread=Math.min(eyeR/rest.eyeR,eyeL/rest.eyeL);
      const down=Math.min(rest.lipR-lipR,rest.lipL-lipL);
      detail.wide=clamp((spread-1.07)/.4)*clamp((.45-blink)/.3);
      detail.sad=clamp((down-.012)/.062)*clamp((.18-opening/distance)/.1)*
        clamp((.29-jaw)/.15)*clamp((.35-round)/.19);
    }
    // Learn from both eyes open, lips at rest and no raised brows. After
    // acquisition, only small offsets can move the reference, slowly.
    if(!quietFace||blink>.19||round>.24||jaw>.12||opening>.05*distance||
       Math.min(eyeR,eyeL)<.15||Math.max(eyeR,eyeL)>.48||
       Math.max(Math.abs(lipR),Math.abs(lipL))>.12)return;
    if(ready&&(Math.abs(eyeR-rest.eyeR)>.04||Math.abs(eyeL-rest.eyeL)>.04||
               Math.abs(lipR-rest.lipR)>.016||Math.abs(lipL-rest.lipL)>.016))return;
    if(!rest.count)rest.since=t;
    const a=ready ? 1-Math.exp(-dt*.24) : 1/(++rest.count);
    rest.eyeR+=(eyeR-rest.eyeR)*a;rest.eyeL+=(eyeL-rest.eyeL)*a;
    rest.lipR+=(lipR-rest.lipR)*a;rest.lipL+=(lipL-rest.lipL)*a;
  }
  let rewind=null;
  function loseFace(keepTimer=false){
    privateFaceUntil=-1;cardArming=false;
    if(preview)endPreview();
    releaseLensPixels();
    cheek=null;nearHandUntil=-1;roundMouth=0;
    const saved=autoTears?-100:tearsAt;
    resetActs();
    if(keepTimer)tearsAt=saved; // Only the clock survives. Never keep landmarks or pixels.
    // Keep only the timestamp across temporary loss. Disabling Face Cam
    // or transferring sources starts an independent capture clock.
    if(!keepTimer){capture=0;rewind=null;lastRead=-100;reader?.reset();}
    natural=null;
    points=skin=null;jaw=frameAspect=0;seen=projected=-100;goneAt=-1;A=null;
    live=null;root.RVFacePose?.reset?.();
    clearGates();
    ref=lastMesh=null;meshAt=-100;
    rest.count=rest.since=rest.eyeR=rest.eyeL=rest.lipR=rest.lipL=0;
    detail.wide=detail.sad=0;
    restCount=restPuff=0;biteAt=-10;
    contact=null;if(open)close();
  }
  const cardHolds=['browsDown','browsUp','roar'];
  let customMap=null;
  function face(f,names,feedCard){
    if(!enabled)return;
    const t=now(), source=f?.source||'legacy';
    if(input!==source){
      const attaching=!input;
      loseFace();lens=false;
      // Keep Stage selected while waiting for the first frame. Subsequent
      // source changes still disarm it unless Magic Auto explicitly owns it.
      if(!attaching)boost=false;
      input=source;autoArm();
    }
    inputAt=t;
    // Repeated camera packets cannot complete a facial hold or an album bite.
    const stamp=Number.isFinite(f?.at)&&f.at>0?f.at:0;
    if(stamp&&f.lm&&(stamp===capture||(stamp<capture&&t-lastRead<.32)))return;
    if(!f?.lm||!f.bs||!names||f.lm.length<468*3||!(f.w>0&&f.h>0)||
      (stamp>1e12&&Math.abs(performance.timeOrigin+performance.now()-stamp)>420)||
      !(Math.hypot((f.lm[99]-f.lm[789])*f.w/f.h,f.lm[100]-f.lm[790])>.012)){
      if(!(stand(t)>0&&playing(t))){loseFace(true);return false;}
      if(goneAt<0)goneAt=t;
      privateFaceUntil=nearHandUntil=-1;cardArming=false;roundMouth=jaw=0;
      if(preview)endPreview();
      releaseLensPixels();cheek=contact=null;if(open)close();
      steady();return false;
    }
    // A single out-of-order frame cannot revive the previous mouth.
    // Accept a restarted clock after two advancing samples following loss.
    if(stamp&&stamp<capture){
      const advancing=rewind&&stamp>rewind.at&&stamp-rewind.at<340&&t-rewind.time<.34;
      if(!advancing){rewind={at:stamp,time:t};return;}
    }
    rewind=null;
    const dt=clamp(t-lastRead,0,.12);
    if(t-seen>.23||goneAt>=0||Math.abs(frameAspect-f.w/f.h)>.035){
      if(stand(t)>0&&playing(t)&&Math.abs(frameAspect-f.w/f.h)<=.035)steady();else loseFace(true);
    }
    goneAt=-1;seen=t; lastRead=t; capture=stamp; points=f.lm;frameAspect=f.w/f.h;
    root.RVFacePose?.push?.(f,t*1000);
    // A saved binding is not a gesture. Ask the card's own detector so
    // its calibration, sensitivity, talking guard and cooldown all apply.
    // An arming pose yields immediately on cancellation. A held power gets
    // the short release tail used by the card art before Stage can resume.
    cardArming=false;
    try{
      const phases=feedCard?.(f,!!customMap);
      if(phases&&customMap)for(const key of cardHolds){
        const rule=customMap[key];
        if(!rule?.enabled||rule.fx==='none')continue;
        if(phases[key]==='arming')cardArming=true;
        if(phases[key]==='held')privateFaceUntil=Math.max(privateFaceUntil,t+.52);
      }
    }catch(_){/* a missing card must not interrupt tracked expressions */}
    const v=n=>clamp(+f.bs[names.indexOf(n)]||0);
    const both=k=>(v(k+'Left')+v(k+'Right'))*.5;
    const lesser=k=>Math.min(v(k+'Left'),v(k+'Right'));
    const happy=lesser('mouthSmile'), wide=lesser('eyeWide'), sad=lesser('mouthFrown'), up=v('browInnerUp');
    jaw=v('jawOpen');roundMouth=Math.max(v('mouthPucker'),v('mouthFunnel'));
    natural=reader?reader.read(t,v,f.lm,frameAspect):null;
    if(!reaction&&!lens)return true;
    if(reaction&&boost&&root.RVFaceExtras?.paint){
      signals=Object.create(null);
      for(let i=0;i<names.length;i++)signals[names[i]]=clamp(+f.bs[i]||0);
    }
    // Stabilise only the measured face detail. Rapid motion retains the new
    // location, while a quiet eye or cheek gets a little temporal smoothing.
    if(!skin||skin.length!==points.length)skin=Float32Array.from(points);
    else {
      const d=Math.hypot((points[99]-points[789])*frameAspect,points[100]-points[790]);
      for(let i=0;i<skin.length;i+=3){
        const dx=points[i]-skin[i],dy=points[i+1]-skin[i+1];
        const speed=Math.hypot(dx*frameAspect,dy)/d;
        const a=clamp(1-Math.exp(-dt/.033)+speed*6,.24,1);
        skin[i]=Number.isFinite(dx)?skin[i]+a*dx:points[i];
        skin[i+1]=Number.isFinite(dy)?skin[i+1]+a*dy:points[i+1];
      }
    }
    // A syllable, unilateral squint or isolated raised brow is insufficient.
    let puff=v('cheekPuff');
    if(lens&&jaw<.2&&happy<.33&&v('mouthPucker')<.27){
      const d=root.VTFaceFidelity?.meshMetrics?.(points,f.w,f.h)?.puff;
      if(d>0&&Number.isFinite(d)){
        if(restCount<18){restPuff+=(d-restPuff)/(++restCount);}
        else {
          const diff=d-restPuff;
          if(Math.abs(diff)<.026)restPuff+=diff*.021;
          puff=Math.max(puff,clamp(diff*9)*(1-jaw/.2));
        }
      }
    }
    const cheeks=both('cheekSquint'),brows=Math.max(up,both('browOuterUp'));
    const blink=Math.max(v('eyeBlinkLeft'),v('eyeBlinkRight'));
    const quietFace=brows<.25&&both('browDown')<.22&&both('mouthSmile')<.22&&
      wide<.18&&sad<.12&&both('eyeLookDown')<.3&&both('eyeLookUp')<.3;
    readDetail(f,t,dt,quietFace,blink,roundMouth,v,both);
    // Dec 31: every bare score is read against this host's own resting face, which the reader has learned.
    const own=natural?.ready&&reader?.rest?.()||null,past=(x,n)=>Math.max(0,x-Math.max(0,n-.12)),base=k=>own?Math.min(own[k+'Left'],own[k+'Right']):0;
    const glad=past(happy,base('mouthSmile')),open2=past(wide,base('eyeWide')),lifted=own?past(brows,Math.max(own.browInnerUp,base('browOuterUp'))):brows;
    const joy=clamp((glad-.37)*2.65)*clamp(.44+cheeks*1.8+glad*.34);
    const wow=clamp((Math.max(open2,detail.wide,shape.wide?.455:0)-.16)*3.1)*clamp((lifted-.14)*3.3)*(1-blink);
    // A held pout on a phone often has unequal corners. Require a real
    // downturn on BOTH sides and an inner brow lift. Never use jaw energy.
    const bend=sad>.15?Math.min(sad+.08,both('mouthFrown')):sad;
    // Dec 31: High brows and a low mouth are how some faces are built: only what goes past them is grief.
    const bent=own?past(bend,Math.min(own.mouthFrownLeft,own.mouthFrownRight)):bend,raised=own?past(up,own.browInnerUp):up;
    // The reader knows the resting face: when it says this is not yet sorrow, a gently raised brow does not wet the eyes.
    const grief=own&&!(natural.raw?.sad>=1)&&!natural.level.sad?0:Math.max(shape.sad?.92:shape.water?.54:0,clamp((Math.max(bent,detail.sad)-.09)*4.1)*clamp((raised-.105)*3.9)*(1-happy));
    const N=k=>natural?.level[k]||0;
    measure('joy',Math.max(joy,N('smile')),t,N('smile')>0);
    measure('wow',Math.max(wow,N('wow')),t,N('wow')>0);
    measure('sad',Math.max(grief*(1-joy)*(1-.8*wow),N('sad')),t,N('sad')>0);
    measure('puff',Math.max(N('puff'),lens?clamp((puff-.28)*1.84)*(1-jaw)*(1-happy):0),t,N('puff')>0);
    try{
      root.RVCameraReacts?.read?.(f,t,dt,{v,both,jaw,happy,blink,joy,wow,grief,puff,shape,natural,rest:own,
        boost,enabled:reaction,blocked:!tracking()||stageBlocked(t)});
    }catch(_){/* optional reactions cannot interrupt the tracker */}
    readCry(f,t,stamp,grief,both('eyeLookDown'),blink);
    return true;
  }
  function mouth(a=A){
    if(!tracking()||!a?.mouth||!a.H)return null;
    return {x:a.mouth[0]/a.H,y:a.mouth[1]/a.H,open:jaw,unit:a.unit/a.H,sample:seen};
  }
  // One cropped source and one inverse deformation. Overlapping areas add
  // displacement before sampling, so a cheek can only have one silhouette.
  let patch, pen, feather;
  let lensGPU, lensField, lensSource, hasLensPixels=false, lensLost=0, lensAgain=0;
  function releaseLensPixels(){
    if(!hasLensPixels)return;
    hasLensPixels=false;
    if(pen)pen.clearRect(0,0,patch.width,patch.height);
    if(feather)feather.fill(0);
    try{lensGPU?.clear();}catch(_){lensGPU=null;}
  }
  // This private surface never owns the phone canvas. Failed setup or a
  // lost context leaves the decoded picture untouched. No canvas readback
  // is needed on this path. There is at most one context per picture page.
  function createLensGPU(){
    if(typeof OffscreenCanvas!=='function')return null;
    const surface=new OffscreenCanvas(2,2);
    const gl=surface.getContext('webgl2',{alpha:true,premultipliedAlpha:true,
      antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,
      failIfMajorPerformanceCaveat:true});
    if(!gl)return null;
    let lost=false;
    surface.addEventListener?.('webglcontextlost',()=>{lost=true;lensLost++;lensAgain=performance.now()+Math.min(60000,3000*lensLost);});
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      void main(){
        vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
        gl_Position=vec4(p,0.,1.);
      }`);
    attach(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      uniform sampler2D picture;
      uniform vec2 tile, area, axis;
      uniform vec4 lens[14];
      uniform int count;
      out vec4 color;
      void main(){
        vec2 pixel=vec2(gl_FragCoord.x,tile.y-gl_FragCoord.y);
        mat2 turn=mat2(axis,vec2(-axis.y,axis.x));
        vec2 shift=vec2(0.);
        for(int j=0;j<7;j++){
          if(j>=count)break;
          vec4 footprint=lens[j*2], motion=lens[j*2+1];
          vec2 d=(pixel-footprint.xy)*turn, r=d*footprint.zw;
          float t=max(0.,1.-dot(r,r));
          shift+=(motion.xy+d*motion.zw)*(t*t);
        }
        vec2 sampleAt=clamp(pixel-turn*shift,vec2(.5),area-vec2(.5));
        color=texture(picture,sampleAt/tile);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    const uniform=name=>gl.getUniformLocation(program,name);
    const tile=uniform('tile'),area=uniform('area'),axis=uniform('axis'),
      list=uniform('lens[0]'),count=uniform('count');
    gl.useProgram(program);gl.disable(gl.DITHER);
    gl.uniform1i(uniform('picture'),0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    if(gl.getError()!==gl.NO_ERROR)return null;
    return {
      clear(){
        if(lost||gl.isContextLost())return;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      paint(c,x,y,w,h,co,si,data,n){
        if(lost||gl.isContextLost())return false;
        const tw=patch.width,th=patch.height;
        if(surface.width!==tw)surface.width=tw;
        if(surface.height!==th)surface.height=th;
        gl.viewport(0,th-h,w,h);
        // The input is the cropped local canvas, never the camera stream.
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,patch);
        gl.uniform2f(tile,tw,th);gl.uniform2f(area,w,h);gl.uniform2f(axis,co,si);
        gl.uniform1i(count,n);gl.uniform4fv(list,data);
        gl.drawArrays(gl.TRIANGLES,0,3);
        if(gl.getError()!==gl.NO_ERROR||lost||gl.isContextLost())return false;
        c.save();
        try{
          c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
          c.drawImage(surface,0,0,w,h,x,y,w,h);
        }finally{c.restore();}
        return true;
      }
    };
  }
  // The offline painter and devices without WebGL use the same compact
  // quadratic falloff. Read only the active tile, never the full phone
  // buffer. Accumulate shifts only inside each feature's bounding box.
  function softwareLens(c,x0,y0,w,h,co,si,data,n){
    const pixels=w*h;
    if(!lensField||lensField.length<2*pixels){
      const cap=Math.ceil(pixels/16384)*16384;
      lensField=new Float32Array(2*cap);lensSource=new Uint8ClampedArray(4*cap);
    }
    const field=lensField;field.fill(0,0,pixels*2);
    for(let i=0;i<8*n;i+=8){
      const cx=data[i]-.5,cy=data[i+1]-.5,ix=data[i+2],iy=data[i+3];
      const dx=data[i+4],dy=data[i+5],kx=data[i+6],ky=data[i+7];
      const rw=Math.hypot(co/ix,si/iy),rh=Math.hypot(si/ix,co/iy);
      const l=Math.max(0,Math.ceil(cx-rw)),r=Math.min(w-1,Math.floor(cx+rw));
      const top=Math.max(0,Math.ceil(cy-rh)),bottom=Math.min(h-1,Math.floor(cy+rh));
      for(let y=top;y<=bottom;y++){
        let u=(l-cx)*co+(y-cy)*si,v=(y-cy)*co-(l-cx)*si;
        for(let x=l,j=(y*w+l)*2;x<=r;x++,j+=2,u+=co,v-=si){
          const a=u*ix,b=v*iy,t=1-a*a-b*b;
          if(t<=0)continue;
          field[j]+=(dx+u*kx)*t*t;field[j+1]+=(dy+v*ky)*t*t;
        }
      }
    }
    const image=pen.getImageData(0,0,w,h),dst=image.data,src=lensSource;
    src.set(dst);
    try{
      for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=2){
        const dx=field[j],dy=field[j+1];
        if(!dx&&!dy)continue;
        const sx=Math.max(0,Math.min(w-1,x-co*dx+si*dy)),sy=Math.max(0,Math.min(h-1,y-si*dx-co*dy));
        const u=Math.min(w-2,sx|0),v=Math.min(h-2,sy|0),fx=sx-u,fy=sy-v;
        const p=(v*w+u)*4,q=p+w*4;
        for(let ch=0;ch<4;ch++){
          const a=src[p+ch],b=src[q+ch];
          dst[2*j+ch]=(a+(src[p+4+ch]-a)*fx)*(1-fy)+(b+(src[q+4+ch]-b)*fx)*fy;
        }
      }
      if(!pen.isContextLost?.()&&!c.isContextLost?.())c.putImageData(image,x0,y0);
    }finally{src.fill(0,0,pixels*4);}
  }
  function deformLens(c,x,y,w,h,co,si,data,n,make){
    if(lensGPU===null&&lensAgain&&performance.now()>lensAgain){lensAgain=0;lensGPU=undefined;}   // the card took it: a new one, not the slow way for the whole show
    if(lensGPU===undefined){
      try{lensGPU=createLensGPU();}catch(_){lensGPU=null;}
    }
    if(!patch)patch=make();
    if(!patch||patch===c.canvas||c.isContextLost?.())return;
    if(!pen||patch.width<w||patch.height<h){
      patch.width=Math.max(pen?patch.width:0,Math.ceil(w/64)*64);
      patch.height=Math.max(pen?patch.height:0,Math.ceil(h/64)*64);
      pen=patch.getContext('2d',{willReadFrequently:!lensGPU});
    }
    if(!pen||pen.isContextLost?.())return;
    hasLensPixels=true;
    pen.globalCompositeOperation='copy';
    pen.drawImage(c.canvas,x,y,w,h,0,0,w,h);
    if(pen.isContextLost?.())return;
    if(lensGPU){
      try{if(lensGPU.paint(c,x,y,w,h,co,si,data,n))return;}catch(_){/* use the untouched crop */}
      lensGPU=null;
    }
    softwareLens(c,x,y,w,h,co,si,data,n);
  }
  function warp(c,w,h,picture){
    if(!lens||!tracking()||!phone()||root.__phoneCamHost?.canvas!==c.canvas){releaseLensPixels();return;}
    // Use the decoded upright phone frame. A saved OBS crop, horizontal
    // flip or nudge changes overlay positions but not the pixels here.
    const pw=picture?.width||frameAspect,ph=picture?.height||1;
    if(!(pw>0&&ph>0)||Math.abs(pw/ph/frameAspect-1)>.055){releaseLensPixels();return;}
    const tick=now();settle(tick);
    try {
      const chew=root.RVMochiLive?.cameraChew?.(),pull=cheekOffset(tick);
      paintLens(c,w,h,pw,ph,picture?.mirror,skin||points,energy,makePatch,boost,{chew,pull,...(picture?.map?{map:picture.map}:null)});
    }
    catch(_){releaseLensPixels();lens=false;if(!reaction)boost=false;}
  }
  // This isolated port has no display, camera, phone, file or socket access.
  // Each clean OBS thumbnail is consumed once and never enters a stage ack.
  function endPreview(){
    const r=preview;
    if(!r)return;
    preview=null;lastStopped=Math.max(lastStopped,r.id);
    clearTimeout(r.expiry);
    r.el.width=0;r.el.height=0;r.el.remove();r.label.remove();
    lens=false;cheek=null;if(!reaction)boost=false;
    releaseLensPixels();
    try{localPort?.postMessage({id:r.id,stop:true});}catch(_){}
  }
  function previewFrame(id,at,bmp){
    if(!Number.isSafeInteger(id)||id<=lastStopped||!Number.isFinite(at)||
       !tracking()||input!=='webcam'||document.hidden||bmp.width!==360||bmp.height>960||
       !bmp.height||Math.abs(bmp.width/bmp.height/frameAspect-1)>.035||
       Math.abs(performance.timeOrigin+performance.now()-at)>260||
       Math.abs(capture-at)>215||preview&&preview.at>=at)return false;
    if(preview&&preview.id!==id)endPreview();
    if(!preview){
      const el=document.createElement('canvas');
      el.width=540;el.height=960;
      el.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
      const c=el.getContext('2d');if(!c)return false;
      const label=document.createElement('div');
      label.textContent='PRIVATE CAMERA';
      label.style.cssText='position:fixed;left:3.5%;top:2%;z-index:90;pointer-events:none;'+
        'padding:5px 8px;border-left:3px solid #62dfca;background:#061816e6;color:#d0fff8;'+
        'font:700 clamp(9px,2.9vw,13px)/1.1 "Segoe UI",sans-serif;letter-spacing:.1em';
      document.body.insertBefore(el,document.body.firstChild);
      document.body.appendChild(label);
      preview={id,el,c,label};
    }
    const {el,c}=preview,w=el.width,h=el.height;
    const a=A.to(0,0),b=A.to(1,1),x=a[0]*w/A.W,y=a[1]*h/A.H;
    const sx=(b[0]-a[0])*w/A.W,sy=(b[1]-a[1])*h/A.H;
    if(![x,y,sx,sy].every(Number.isFinite)||Math.abs(sx)<1||sy<1)return false;
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
    c.setTransform(sx/bmp.width,0,0,sy/bmp.height,x,y);
    c.drawImage(bmp,0,0);c.setTransform(1,0,0,1,0,0);
    preview.at=at;
    clearTimeout(preview.expiry);
    preview.expiry=setTimeout(endPreview,Math.max(1,340-(performance.timeOrigin+performance.now()-at)));
    if(lens){
      const tick=now();settle(tick);
      const chew=root.RVMochiLive?.cameraChew?.(),pull=cheekOffset(tick);
      paintLens(c,w,h,bmp.width,bmp.height,sx<0,skin||points,energy,makePatch,boost,{chew,pull,map:{x,y,sx,sy}});
    }
    return true;
  }
  if(fitting){
    root.addEventListener('message',e=>{
      if(e.source!==root||e.origin!==location.origin||e.data?.type!=='rv-private-lens'||
         e.data.role!=='picture'||e.ports.length!==1)return;
      endPreview();localPort?.close();lastStopped=0;
      const port=localPort=e.ports[0];
      port.onmessage=({data})=>{
        const {id,at,bmp,stop}=data||{};
        if(port!==localPort){bmp?.close?.();return;}
        if(Number.isSafeInteger(stop)){
          lastStopped=Math.max(lastStopped,stop);if(preview?.id===stop)endPreview();return;
        }
        let ok=false;
        try{ok=bmp instanceof ImageBitmap&&previewFrame(id,at,bmp);}
        catch(_){/* missing or stale frames leave a transparent screen */}
        finally{bmp?.close?.();}
        if(!ok){
          endPreview();
          if(Number.isSafeInteger(id))lastStopped=Math.max(lastStopped,id);
        }
        try{port.postMessage(ok?{id,at}:{id,stop:true});}catch(_){endPreview();}
      };
      port.onmessageerror=()=>{if(port===localPort)endPreview();};
    });
    root.addEventListener('pagehide',endPreview);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)endPreview();});
  }
  const makePatch=()=>document.createElement('canvas');
  // Local image compositor only. The source and consent guard is above.
  function paintLens(c,w,h,pw,ph,mirror,points,energy,make,boost=false,action=null){
    const unit=v=>Math.max(0,Math.min(1,+v||0));
    const chew=action?.chew,pull=action?.pull;
    const joy=chew||pull?0:unit(energy.joy),wow=chew||pull?0:unit(energy.wow);
    const puff=chew?unit(chew.puff):pull?0:unit(energy.puff);
    if(!pull&&Math.max(joy,wow,puff,unit(chew?.push))<.025){releaseLensPixels();return;}
    const scale=Math.max(w/pw,h/ph),sx=scale*pw*(mirror?-1:1),sy=scale*ph;
    const map=action?.map;
    const pixel=map?i=>[map.x+points[i*3]*map.sx,map.y+points[i*3+1]*map.sy]:
      i=>[w*.5+(points[i*3]-.5)*sx,h*.5+(points[i*3+1]-.5)*sy];
    const mix=(a,b,m)=>[a[0]+m*(b[0]-a[0]),a[1]+m*(b[1]-a[1])];
    const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    // Eye corners, rather than moving pupils, define the head's local axes.
    const left=pixel(33),right=pixel(263),li=pixel(133),ri=pixel(362);
    const eyeL=mix(left,li,.5),eyeR=mix(right,ri,.5),size=span(eyeL,eyeR);
    if(!(size>=38&&size<=h*.48)){releaseLensPixels();return;}
    const sign=Math.sign(right[0]-left[0]),co=(eyeR[0]-eyeL[0])*sign/size,si=(eyeR[1]-eyeL[1])*sign/size;
    const l=span(left,li),r=span(right,ri);
    const frontal=unit((Math.min(l,r)/Math.max(l,r)-.50)/.27)*unit((.52-Math.abs(si))/.16);
    if(!(co>.8&&frontal>0&&Math.min(l,r)>.15*size&&Math.max(l,r)<.83*size)){releaseLensPixels();return;}
    // Avoid carrying a previous wide expression into a blink. Restrict
    // magnification to the original eye sockets and the measured opening.
    const aperture=Math.min(span(pixel(159),pixel(145))/l,span(pixel(386),pixel(374))/r);
    const eye=frontal*Math.max(.174*wow,.066*joy)*(boost?1.27:1)*unit((aperture-.065)/.112);
    const swell=frontal*puff*(boost?.224:.15),lift=frontal*joy*(boost?.111:.075);
    const chin=frontal*.075*wow;
    // Each lobe stores the destination centre, inverse radii, local motion
    // and inverse stretch. Both displacement and slope vanish at the edge.
    if(!feather)feather=new Float32Array(7*8);
    let x0=w,y0=h,x1=0,y1=0,n=0;
    function lobe(p,rx,ry,xScale,yScale,dx=0,dy=0){
      dx*=size;dy*=size;rx*=size;ry*=size;
      const x=p[0]+co*dx-si*dy,y=p[1]+si*dx+co*dy;
      const rw=Math.hypot(co*rx,si*ry)+2,rh=Math.hypot(si*rx,co*ry)+2;
      if(!(x+rw>0&&y+rh>0&&x-rw<w&&y-rh<h))return;
      x0=Math.min(x0,x-rw);y0=Math.min(y0,y-rh);
      x1=Math.max(x1,x+rw);y1=Math.max(y1,y+rh);
      const i=n++*8;
      feather[i]=x;feather[i+1]=y;feather[i+2]=1/rx;feather[i+3]=1/ry;
      feather[i+4]=dx;feather[i+5]=dy;feather[i+6]=1-1/xScale;feather[i+7]=1-1/yScale;
    }
    if(eye>.004)for(const p of [eyeL,eyeR])lobe(p,.476,.355,1+eye*.78,1+eye);
    if(swell>.004||lift>.004||pull)for(const [dir,inside,ridge,jawline,apple,corner] of
      [[-sign,205,132,58,187,61],[sign,425,361,288,411,291]]){
      const inner=pixel(inside),outer=pixel(ridge),lip=pixel(corner);
      const breadth=dir*((outer[0]-inner[0])*co+(outer[1]-inner[1])*si)/size;
      const visible=unit((breadth-.14)/.24)*unit((.94-breadth)/.19);
      if(!(visible>0&&span(lip,outer)<1.28*size))continue;
      // Only the side of the measured, deliberately armed pinch can move.
      if(pull&&pull.side===dir*sign){
        const amount=unit(pull.out)*visible*frontal;
        const p=mix(inner,mix(outer,pixel(jawline),.18),.47);
        lobe(p,.68,.49,1+.38*amount,1-.18*amount,dir*amount,amount*pull.slope);
      }
      const volume=swell*visible*(chew?1+(dir*sign)*.22*chew.side:1);
      if(volume>.004){
        const p=mix(inner,mix(outer,pixel(jawline),.54),.67);
        lobe(p,.61,.585,1+volume*.65,1+volume*.45,dir*volume*(boost?.68:.49),volume*.042);
      }
      // Lift the actual lip corner and adjacent smile crease together. The
      // two kernels leave the middle of the mouth and the nose untouched.
      const smile=lift*visible*(1-puff);
      if(smile>.004){
        const p=mix(lip,pixel(apple),.16);
        lobe(p,.41,.442,1+smile*.47,1+smile*.22,dir*smile*.376,-smile*(boost?.685:.48));
      }
    }
    if(chew){
      // Animate only the presentation pixels. The real jaw measurement
      // remains available to the tracker. Follow the three actual chews.
      const phase=chew.jaw-.21*chew.active,side=sign*chew.side;
      const bob=(phase*.115+.013*chew.push)*frontal,press=unit(chew.push)*frontal;
      lobe(mix(pixel(13),pixel(14),.58),.56,.33,1-.086*press,1+phase*.34*frontal,side*.012*frontal,bob*.5);
      lobe(mix(pixel(14),pixel(152),.76),.57,.455,1-.035*press,1+phase*.12*frontal,side*.019*frontal,bob);
    }
    if(chin>.004)lobe(pixel(152),.44,.37,1-chin,1+chin*.24,0,chin*.24);
    x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));
    const tw=Math.min(w,Math.ceil(x1))-x0,th=Math.min(h,Math.ceil(y1))-y0;
    if(!n||tw<2||th<2||tw>2048||th>2048||tw*th>1700000){releaseLensPixels();return;}
    for(let i=0;i<n*8;i+=8){feather[i]-=x0;feather[i+1]-=y0;}
    deformLens(c,x0,y0,tw,th,co,si,feather,n,make);
  }
  const eyes=[
    // Inner and outer canthi, lids, tear duct, cheek, iris, hair line, full aperture.
    [133,33,159,145,153,205,123,468,103,54,127,[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7]],
    [362,263,386,374,380,425,352,473,332,284,356,[362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]]
  ];
  const dist=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
  // EYE COLOR OFF, the start for everyone (the switch: js/host28/face-desk.js): in Face Cam no
  // feature may color or light the host's own eyes. Whoever paints light over the face asks here.
  const ownEyes=()=>enabled&&!eyeInk;
  // Leaves both eye openings out of everything painted on c from now on, until its restore().
  // Without lm and to: the face on screen now. stage: c counts in stage units, 1 = 360 x 640, 2 = 720 x 1280.
  // via: where a bent picture shows a point. guess: the face of a spell, for a moment without a measured one.
  function spareEyes(c,{lm,to,stage=0,via,guess}={}){
    if(!ownEyes()||!c?.clip)return false;
    let at=to;
    if(!lm){lm=root.RVFacePose?.sample?.()?.lm;at=tracking()?A?.to:null;}
    if(stage&&at){
      const w=root.innerWidth||360,h=root.innerHeight||640,k=Math.min(w/360,h/640),W=A?.W||720,H=A?.H||1280,put=at;
      at=(x,y)=>{const p=put(x,y);let q={x:180+(p[0]/W-.5)*w/k,y:320+(p[1]/H-.5)*h/k};q=via?.(q.x,q.y)||q;return [q.x*stage,q.y*stage];};
    }
    let holes=[];
    if(lm?.length>=468*3&&typeof at==='function')holes=eyes.map(e=>{
      const ring=e[11].map(i=>at(lm[i*3],lm[i*3+1])),mid=[0,1].map(n=>ring.reduce((s,p)=>s+p[n],0)/ring.length);
      return ring.map(p=>[mid[0]+(p[0]-mid[0])*1.14,mid[1]+(p[1]-mid[1])*1.14]);
    }).filter(r=>r.every(p=>Number.isFinite(p[0]+p[1])));
    if(!holes.length&&guess&&[guess.x,guess.eye,guess.faceW,guess.faceH].every(Number.isFinite)){
      const q=guess,s=stage||1,a=q.tilt||0,g=(q.gap>8&&q.gap<90?q.gap:39)*q.faceW/200,co=Math.cos(a),si=Math.sin(a);
      holes=[-1,1].map(n=>Array.from({length:16},(_,i)=>{const u=i*Math.PI/8,x=n*g+.115*q.faceW*Math.cos(u),y=.052*q.faceH*Math.sin(u);return [s*(q.x+x*co-y*si),s*(q.eye+x*si+y*co)];}));
    }
    if(!holes.length)return false;
    c.beginPath();c.rect(-1e4,-1e4,3e4,3e4);
    for(const r of holes){c.moveTo(r[0][0],r[0][1]);for(let i=1;i<r.length;i++)c.lineTo(r[i][0],r[i][1]);c.closePath();}
    c.clip('evenodd');return true;
  }
  const blend=(p,q,k=.5)=>[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
  const heading=(p,q)=>Math.atan2(q[1]-p[1],q[0]-p[0]);
  const rise=x=>{const z=clamp(x);return z*z*(3-2*z);};
  // Spatially tapered light with no hard sprite edge. Work directly at output
  // size so a glint narrower than a pixel fades instead of jumping.
  function light(c,p,rx,ry,angle,rgb,k){
    if(!(k>.001&&rx>0&&ry>0&&Number.isFinite(p[0]+p[1]+angle+rx+ry)))return;
    c.save();c.translate(p[0],p[1]);c.rotate(angle);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba('+rgb+',1)');g.addColorStop(.34,'rgba('+rgb+',.62)');
    g.addColorStop(.68,'rgba('+rgb+',.17)');g.addColorStop(1,'rgba('+rgb+',0)');
    c.globalAlpha=clamp(k);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  // A curved wet line, dark on the side turned away from the key. Highlights
  // travel with the liquid instead of flashing on and off on a timer.
  function wet(c,p,q,r,w,k,gleam,lid=false){
    if(!(k>.002&&w>0&&dist(p,r)>.2&&Number.isFinite(p[0]+p[1]+q[0]+q[1]+r[0]+r[1])))return;
    const a=heading(p,r),dx=-Math.sin(a)*w,dy=Math.cos(a)*w;
    c.lineCap='round';
    for(const [offset,width,color,gain] of [[-.28,1.11,'58,30,23',.12],[0,.95,'86,48,38',.13],[.40,.20,'255,250,244',lid ? .50 : .42]]){
      const x=dx*offset,y=dy*offset,g=c.createLinearGradient(...p,...r);
      g.addColorStop(0,'rgba('+color+',0)');
      if(!lid && offset>0){
        // Two soft highlights separated by the darker bend of the cheek.
        // A long continuous white filament makes a drop look suspended.
        const peak=clamp(gleam,.59,.84);
        g.addColorStop(.21,'rgba('+color+',.57)');
        g.addColorStop(.40,'rgba('+color+',.045)');
        g.addColorStop(peak-.14,'rgba('+color+',.16)');
        g.addColorStop(peak,'rgba('+color+',.83)');
        g.addColorStop(peak+.12,'rgba('+color+',.21)');
      }else{
        g.addColorStop(.38,'rgba('+color+',.33)');
        g.addColorStop(clamp(gleam,.4,.91),'rgba('+color+',1)');
      }
      g.addColorStop(1,'rgba('+color+',.025)');
      c.globalAlpha=clamp(k*gain);c.strokeStyle=g;c.lineWidth=Math.max(.45,width*w);
      c.beginPath();c.moveTo(p[0]+x,p[1]+y);c.quadraticCurveTo(q[0]+x,q[1]+y,r[0]+x,r[1]+y);c.stroke();
    }
  }
  function tear(c,start,cheek,lower,u,k,age,side,weight=1){
    const t=age-(side?.34:.04);if(!(t>0))return;
    // One bead swells on the lower eyelid, then follows the cheek's own
    // contour. The two eyes shed at slightly different rates.
    const phase=(t/(side?2.68:2.33))%1;
    const alpha=k*rise(phase/.125)*rise((1-phase)/.21);
    if(alpha<.004)return;
    const q=clamp((phase-.15)/.79),f=q*(.23+.77*q);
    const mid=blend(start,cheek,.5),end=blend(cheek,lower,.58);
    // The upper part is attached to skin. The far end is pulled down by gravity.
    mid[0]+=Math.sign(cheek[0]-lower[0])*.087*u;
    mid[1]=Math.max(mid[1],start[1]+u*.18);
    end[0]=end[0]*.50+start[0]*.50;end[1]=Math.max(end[1],start[1]+u*.51)+.12*u;
    const ctrl=blend(start,mid,f),p=blend(ctrl,blend(mid,end,f),f);
    const angle=heading(ctrl,p);
    wet(c,start,ctrl,p,u*.034*weight,alpha*.82,.59+.23*q);
    const w=u*(.014+.018*rise(phase/.24))*(1-.16*f)*weight;
    if(!(w>.33&&Number.isFinite(p[0]+p[1]+angle)))return;
    c.save();c.translate(...p);c.rotate(angle-Math.PI*.5);c.scale(w,w*(1.04+.38*f));
    // A clear bead: light at the bottom, darker toward its soft rim, no line around it.
    const g=c.createRadialGradient(.22,.19,.03,.03,.05,1.09);
    g.addColorStop(0,'rgba(255,243,234,.10)');
    g.addColorStop(.50,'rgba(150,108,90,.12)');
    g.addColorStop(.84,'rgba(74,42,33,.32)');
    g.addColorStop(1,'rgba(74,42,33,0)');
    c.fillStyle=g;c.globalAlpha=alpha;c.beginPath();c.arc(0,0,1.06,0,Math.PI*2);c.fill();
    light(c,[-.32,-.40],.28,.36,.4,'255,255,255',alpha);
    light(c,[.18,.46],.62,.40,-.3,'255,244,234',alpha*.50);
    c.restore();
  }
  // Only a sustained stage cry owns these streams. The eyelid and the
  // first bend ride the cheek. Gravity progressively takes over below it.
  function river(c,start,cheek,jawLine,u,k,t,side,angle,j){
    const age=t-(j?.22:.11),grow=rise(age/.53);
    if(!(grow>.001&&k>.005&&Number.isFinite(angle)&&u>12))return;
    const co=Math.cos(angle),si=Math.sin(angle);
    const local=p=>[(co*(p[0]-start[0])+si*(p[1]-start[1]))/u*side,
      (co*(p[1]-start[1])-si*(p[0]-start[0]))/u];
    const q=local(cheek),r=local(jawLine);
    if(!Number.isFinite(q[0]+q[1]+r[0]+r[1]))return;
    const sway=age*(j?4.4:4.8)+j*1.33;
    const x1=clamp(q[0]*.73,.04,.24),x2=clamp(r[0]*.78,.14,.42),y=clamp(r[1],.79,1.31);
    const width=(.023+.017*rise((age-.18)/.77))*(1+.043*Math.sin(sway));
    const curve=(f,edge)=>{
      const m=1-f,val=Math.sin(10*f-sway);
      const dx=3*m*m*f*x1+3*m*f*f*(x2+.071)+f*f*f*(x2-.019);
      const w=width*(1.12-.58*f+.125*val+.15*Math.sin(17*f-sway))*(.7+.3*rise(f/.12));
      return [dx+.017*f*val+edge*w+side*si*.16*f*f*f,.018+f*(y+.048)];
    };
    c.save();c.translate(...start);c.rotate(angle);c.scale(u*side,u);
    c.lineCap='round';c.lineJoin='round';
    const band=(e,w,col,a,from=0,to=1)=>{
      if(to<=from||from>=grow)return;
      const n=Math.ceil(22*(to-from)),end=Math.min(grow,to);
      c.strokeStyle=col;c.globalAlpha=clamp(k*a);c.lineWidth=w*width;
      c.beginPath();c.moveTo(...curve(from,e));
      for(let i=1;i<=n;i++)c.lineTo(...curve(from+(end-from)*i/n,e));
      c.stroke();
    };
    const body=c.createLinearGradient(0,0,0,y);
    body.addColorStop(0,'rgba(86,48,38,.10)');body.addColorStop(.38,'rgba(86,48,38,.17)');
    body.addColorStop(1,'rgba(86,48,38,.13)');
    band(.12,2.13,'#4a2a20',.09);
    c.beginPath();
    for(let i=0;i<=22;i++){const p=curve(grow*i/22,-1);if(!i)c.moveTo(...p);else c.lineTo(...p);}
    for(let i=22;i>=0;i--)c.lineTo(...curve(grow*i/22,1));
    c.closePath();c.fillStyle=body;c.globalAlpha=k;c.fill();
    band(-.52,.13,'#fffaf4',.26);
    band(.67,.40,'#4a2a20',.12);
    for(let i=0;i<3;i++){
      const f=(age*.74+i/3)%1;
      const gain=rise(f/.09)*rise((1-f)/.24);
      band(-.50,.24,'#fffaf4',gain*.52,f,f+.12);
      band(-.50,.17,'#fffaf4',gain*.46,f+.15,f+.176);
    }
    const bead=(p,size,stretch,alpha)=>{
      if(alpha<.01)return;
      c.save();c.translate(...p);c.scale(size,size*stretch);
      const g=c.createRadialGradient(.16,.06,.02,0,0,1);
      g.addColorStop(0,'rgba(255,243,234,.10)');g.addColorStop(.52,'rgba(150,108,90,.14)');
      g.addColorStop(.86,'rgba(74,42,33,.36)');g.addColorStop(1,'rgba(74,42,33,0)');
      c.globalAlpha=alpha;c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,Math.PI*2);c.fill();
      light(c,[-.34,-.40],.28,.36,.5,'255,255,255',alpha);
      light(c,[.16,.48],.60,.34,-.4,'255,244,234',alpha*.52);
      c.restore();
    };
    const p=curve(grow,0),fall=Math.max(0,age-.61)/(j?1.27:1.09),phase=fall%1;
    bead(p,width*(.68+.39*phase),1.12+.47*phase,k);
    if(fall>=1){
      const f=phase*1.83;
      bead([p[0]+(si*side*.72-.14)*f*f,p[1]+.103+f*f*.96],width*.82,1.38,k*rise((1-f)/.36));
    }
    c.restore();
  }
  // Reusable on a live transparent canvas or a private frame with measured
  // MediaPipe xyz landmarks. to(u,v) must return a point in output pixels.
  // Gains are 0..1. seconds is elapsed time since onset, independent of fps.
  function drawAccents(c,a,values,seconds=0,boost=false){
    const lm=a?.lm,to=a?.to;
    if(!c||!lm||lm.length<468*3||typeof to!=='function')return false;
    const level=n=>clamp(Number(values?.[n])||0),joy=level('joy'),wow=level('wow'),sad=level('sad'),rim=level('rim');
    const sweep=level('sweep'),tint=values?.tint;
    const peak=Math.max(joy,wow,sweep);
    if(Math.max(peak,sad,rim)<.008)return false;
    const P=i=>to(lm[i*3],lm[i*3+1]),centers=[blend(P(33),P(133)),blend(P(263),P(362))];
    const u=dist(...centers);if(!(u>=13&&Number.isFinite(u)))return false;
    const age=Math.max(0,seconds||0),sway=Math.sin(age*1.57),op=c.globalAlpha??1;
    const own=ownEyes(),weight=boost?1.18:1,min=Math.max(.23,.66-u/190)*weight;
    c.save();
    try {
      c.globalCompositeOperation='source-over';
      for(let j=0;j<2;j++){
        const [inner,outer,hi,lo,duct,innerCheek,outerCheek,iris,brow,hair,ear,outline]=eyes[j];
        const o=P(outer),i=P(inner),top=P(hi),bottom=P(lo),w=dist(i,o),opening=dist(top,bottom);
        if(!(w>u*.13&&w<u*.91&&opening<w*.89))continue;
        const tilt=heading(i,o),left=o[0]<i[0],k=op*rise((w/u-.13)/.23);
        const cheek=blend(P(innerCheek),P(outerCheek),.49);
        if(own){c.save();spareEyes(c,{lm,to});}
        // Unequal key and fill at the actual hairline. Short tapered pools
        // at the temple and hair part leave forehead, eyes and background clear.
        if(rim>.008){
          const topHair=P(brow),temple=P(hair),side=P(ear);
          const key=left?'255,220,173':'201,225,255',r=rim*k*(left?1:.58);
          if(dist(topHair,side)<u*1.6&&dist(topHair,side)>.13*u){
            const q=blend(topHair,temple,.35+.06*sway);
            light(c,q,u*.46,u*.155,heading(topHair,temple),key,.33*r);
            light(c,q,u*.30,u*.041,heading(topHair,temple),'255,245,224',.41*r);
            light(c,blend(temple,side,.28),u*.34,u*.108,heading(temple,side),key,.28*r);
          }
        }
        if(joy>.008&&dist(cheek,bottom)<.95*u){
          const lift=blend(bottom,cheek,.84-.08*joy);
          const angle=tilt+(left?.31:-.31);
          light(c,lift,w*.86,w*.43,angle,'255,111,87',joy*k*(boost?.29:.19));
          light(c,blend(cheek,o,.46),w*.59,w*.18*weight,angle,'255,219,176',joy*k*(boost?.38:.24));
        }
        if(wow>.008&&opening>w*.12){
          const upper=blend(top,P(brow),.26);
          const cool=wow*k*rise((opening/w-.12)/.18);
          // Lift existing brow light opposite the soft lower-lid reflection.
          light(c,upper,w*.62,w*.147,tilt,'155,217,255',cool*(boost?.36:.24));
          light(c,bottom,w*.36,w*.055,tilt,'230,248,255',cool*.34);
        }
        if(own)c.restore();
        else if(peak>.008&&opening>w*.09){
          const gain=k*peak*rise((opening/w-.09)/.21);
          const eye=lm.length>(iris*3+1)?P(iris):centers[j];
          const glint=dist(eye,centers[j])<w*.43?eye:centers[j];
          // A diffused studio reflection clipped by both eyelids. A blink
          // occludes it naturally. No sparkle is allowed onto surrounding skin.
          c.save();
          const edge=outline.map(P);
          if(edge.every(p=>dist(p,centers[j])<.83*w)){
            c.beginPath();c.moveTo(...edge[0]);
            for(let m=1;m<edge.length;m++)c.lineTo(...edge[m]);
            c.closePath();c.clip();
            const pos=[glint[0]-w*(.053+.008*sway),glint[1]-opening*.16];
            if(sweep>0&&tint){
              const power=k*sweep*rise((opening/w-.09)/.21);
              const spot=[glint[0]+w*.43*(values.phase-.5),glint[1]-opening*.07];
              light(c,glint,w*.255,opening*.72,tilt,tint,power*.55);
              light(c,spot,w*.049,opening*.56,.38,tint,power*.92);
              light(c,spot,w*.017,opening*.22,.38,'255,245,232',power*.83);
            }
            light(c,glint,w*.29,opening*.54,tilt,(wow>joy?'156,219,255':'255,208,153'),gain*.14);
            light(c,pos,w*.111*weight,opening*.21*weight,-.37,'245,253,255',gain*.37*weight);
            light(c,pos,Math.max(min,w*.055*weight),Math.max(min,opening*.11*weight),-.34,'255,255,255',gain*.94);
            light(c,[glint[0]+.064*w,glint[1]+.16*opening],w*.036,opening*.06,-.48,'246,252,255',gain*.75);
          }
          c.restore();
        }
        if(sad>.008&&dist(cheek,bottom)<.94*u){
          const alpha=sad*k,start=blend(bottom,P(duct),.52);
          const outerLid=blend(bottom,o,.66);
          wet(c,P(duct),[bottom[0],bottom[1]+.042*u],outerLid,Math.max(.8,u*.031)*weight,alpha,.61+.1*sway,true);
          light(c,[start[0],start[1]+.009*u],w*.09,w*.028,tilt,'255,250,244',alpha*.55);
          if(values.stageCry&&boost){
            const theta=left?heading(centers[j],centers[1-j]):heading(centers[1-j],centers[j]);
            river(c,blend(bottom,o,.13),cheek,P(j?365:136),u,alpha,age,left?-1:1,theta,j);
          }else tear(c,start,blend(P(innerCheek),cheek,.53),P(j?291:61),u,alpha,age,j,weight);
        }
      }
    } finally {c.restore();}
    return true;
  }
  function expression(c,a,t,k,meal){
    if(!points)return;
    if(reaction&&skin){
      const tick=now();settle(tick);
      c.globalAlpha=k;
      // Hands yield automatic tears immediately, even between camera packets.
      if(autoTears&&cryVeto(tick,true))stopCry();
      const age=tick-tearsAt,tear=tearLeft(tick)>0;
      const values=tear?{...energy,stageCry:true,sad:Math.max(energy.sad,rise(age/.16)*rise(tearLeft(tick)/.31))}:cryLock?{...energy,sad:0}:energy;
      const since=tear?age:tick-(energy.sad>.008?gates.sad.start:Math.max(gates.joy.start,gates.wow.start));
      const phase=(tick-glintAt)/.8;
      if(phase>=0&&phase<1&&(!canAct(tick)||tear))glintColor='';
      const sweep=glintColor&&phase>=0&&phase<1?rise(phase/.23)*rise((1-phase)/.45):0;
      // Real water when the graphics card can draw it. The painted tears stay for the rest.
      const wet=values.sad>.008&&live&&root.RVFaceGlass?.tears?.(c,live,{level:values.sad,age:since,heavy:!!(values.stageCry&&boost),alpha:k});
      const shown=wet?{...values,sad:0}:values;
      drawAccents(c,{lm:skin,to:a.to},sweep?{...shown,sweep,phase,tint:glintColor}:shown,since,boost);
      if(a.W>0&&a.H>0&&a.unit>0){
        c.save();
        try{root.RVCameraReacts?.paint?.(c,{lm:skin,to:a.to,W:a.W,H:a.H,live},tick,{boost,enabled:reaction,blocked:stageBlocked(tick),stand:stand(tick)});}
        catch(_){/* the original camera and measured accents remain available */}
        finally{c.restore();}
        extras(c,a,tick,k,values,tear);
      }
    }
    if(meal&&!lens&&(meal.active>0||meal.push>0)){
      // A transparent OBS layer has no face pixels to pull. Follow each
      // chew with a short reflected highlight instead of drawing fake cheeks.
      const pt=i=>a.to(points[i*3],points[i*3+1]),u=dist(pt(33),pt(263))*.71;
      for(const [j,inner,outer,side] of [[-1,205,123,187],[1,425,352,411]]){
        const q=blend(pt(inner),pt(outer),.46),tip=pt(side);
        const phase=clamp(.67*meal.puff+.29*j*meal.side+.17*meal.push);
        const angle=heading(pt(inner),pt(outer));
        light(c,blend(q,tip,.31),u*.31,u*.137,angle,'255,120,78',k*phase*.42);
        light(c,q,u*.213,u*.053,angle,'255,222,168',k*phase*.63);
        if(phase>.035&&u>0){
          // A pair of short compression folds following the chewing side.
          // Angle points outwards, keeping the marks clear of eyes and lips.
          c.save();c.translate(q[0],q[1]);c.rotate(angle);
          c.lineCap='round';c.globalAlpha=k*clamp(phase*1.35);
          const x=u*(.08+.10*phase),d=u*(.074+.051*phase);
          c.beginPath();c.moveTo(x,-d);c.quadraticCurveTo(x+d*.66,0,x,d);
          c.strokeStyle='rgba(102,31,33,.60)';c.lineWidth=.038*u;c.stroke();
          c.strokeStyle='#ffe7bc';c.lineWidth=.018*u;c.stroke();
          if(meal.push>.12){
            c.globalAlpha=k*meal.push;c.beginPath();
            for(const r of [-1,0,1]){
              c.moveTo(x+.103*u,r*.067*u);
              c.lineTo(x+u*(.12+.13*meal.push),r*.134*u);
            }
            c.stroke();
          }
          c.restore();
        }
      }
    }
    // A deliberate album bite leaves brief reflected light on the lips.
    const age=t-biteAt;
    if(age>=0&&age<.47) {
      const pt=i=>a.to(points[i*3],points[i*3+1]);
      const l=pt(61),r=pt(291),d=dist(l,r),gain=k*rise(age/.07)*rise((.47-age)/.35);
      if(d>a.unit*.18&&d<a.unit*1.34){
        light(c,pt(14),d*.72,d*.26,heading(l,r),'242,95,57',.32*gain);
        light(c,blend(l,r,.33+age),d*.25,d*.092,heading(l,r),'255,231,177',.51*gain);
      }
    }
  }
  // Stage reactions observe existing packets only. They never request
  // hand tracking, change the selected power, or consume a gesture.
  function observeHands(raw,aspect,t){
    if(!tracking()||!reaction||!boost||!raw?.length)return;
    if(mode==='fire'&&root.RVMagicAuto?.on!==true){nearHandUntil=t+.27;return;}
    if(!(aspect>0)||Math.abs(aspect/frameAspect-1)>.055)return;
    const cx=points[3],cy=points[4];
    const radius=Math.hypot((points[99]-points[789])*aspect,points[100]-points[790])*.89;
    for(const hand of raw){
      const lm=hand?.lm;if(!lm||lm.length<63)continue;
      for(let i=0;i<63;i+=3)if(Math.hypot((lm[i]-cx)*aspect,lm[i+1]-cy)<radius){
        nearHandUntil=t+.29;return;
      }
    }
  }
  // One manual pull. Require an open thumb and index before closing them
  // on the outside of a cheek. A closed hand arriving at the face, a cup
  // near the mouth and a head turn past a stationary hand cannot arm it.
  function cheekReady(){
    return enabled&&lens&&mode==='flow'&&lensReady()&&!manual&&!reservedPinch()&&
      !open&&!contact&&!occupied();
  }
  function reservedPinch(){
    return exclusive()||(!choice&&pinchReserved);
  }
  function dropCheek(t,immediate=false){
    if(!immediate&&cheek?.held&&cheek.amount>.004){
      cheek.release=t;cheek.held=false;cheek.target=0;
    }else cheek=null;
  }
  function checkCheek(t){
    const q=cheek;
    if(!q)return false;
    if(!cheekReady()){cheek=null;return false;}
    if(q.release!=null){
      if(t-q.release>.19)cheek=null;
    }else if(t>=q.until||q.held&&t-q.last>.20)dropCheek(t);
    return !!cheek;
  }
  function cheekOffset(t){
    if(!checkCheek(t))return null;
    const q=cheek;
    if(!q.held&&q.release==null)return null;
    const k=1-Math.exp(-clamp(t-q.tick,0,.08)/(q.held?.043:.049));
    q.tick=t;q.amount+=(q.target-q.amount)*k;q.slope+=(q.angle-q.slope)*k;
    return q.amount>.002?{side:q.side,out:q.amount,slope:q.slope}:null;
  }
  function pullCheek(snap,t){
    if(!checkCheek(t))return false;
    const q=cheek;
    if(q.release!=null)return true;
    if(!snap||Math.abs(snap.aspect/frameAspect-1)>.055){cheek=null;return false;}
    const hands=snap.hands.filter(h=>h.on&&h.seen&&!h.held&&!h.moving&&h.whole&&h.score>=.58&&h.pinchAt);
    const h=hands.length===1?hands[0]:null;
    if(!h||jaw>.30||roundMouth>.35||!Number.isFinite(h.f?.gap)){
      if(q.held){dropCheek(t);return true;}
      q.id=null;q.started=null;return false;
    }
    const lm=skin||points;
    const P=i=>[lm[3*i]*frameAspect,lm[3*i+1]];
    const left=blend(P(33),P(133)),right=blend(P(263),P(362)),u=dist(left,right);
    if(!(u>.015&&u<.5)){cheek=null;return false;}
    const ax=(right[0]-left[0])/u,ay=(right[1]-left[1])/u;
    if(ax<.83||Math.abs(ay)>.39){cheek=null;return false;}
    const pin=[h.pinchAt[0]*frameAspect,h.pinchAt[1]],centre=blend(left,right);
    const across=(p,r)=>((p[0]-r[0])*ax+(p[1]-r[1])*ay)/u;
    const down=(p,r)=>((p[1]-r[1])*ax-(p[0]-r[0])*ay)/u;
    const x=across(pin,centre),y=down(pin,centre),side=x<0?-1:1;
    if(!Number.isFinite(x+y)){cheek=null;return false;}
    const onCheek=side<0?blend(P(205),blend(P(132),P(58),.18),.47):
      blend(P(425),blend(P(361),P(288),.18),.47);
    const near=dist(pin,onCheek)/u;
    if(q.held){
      if(h.id!==q.id||side!==q.side||h.f.gap>.41||h.pose==='fist'||Math.abs(y-q.y)>.39||
        Math.abs(x-q.x)>.94||Math.abs(x-q.prev)>.42){
        dropCheek(t);return true;
      }
      const displacement=Math.min(side*(x-q.x),side*across(pin,q.pin));
      q.target=.25*rise((displacement-.047)/.405);
      q.angle=clamp((y-q.y)*1.52,-.32,.32);
      q.prev=x;q.last=t;
      return true;
    }
    if(h.f.gap>.46&&h.pose!=='fist'&&near<.87){
      q.id=h.id;q.spread=t;q.started=null;
      return false;
    }
    if(q.id!==h.id||t-q.spread>1.28||h.pose!=='pinch'||h.poseFor<.064||h.f.gap>.32||
      !(near<.255&&Math.abs(x)>.61&&y>.38&&y<1.07)){
      q.started=null;return false;
    }
    if(q.started==null||q.side!==side||t-q.last>.18){
      q.side=side;q.started=t;q.samples=0;
    }
    q.last=t;
    if(++q.samples<2||t-q.started<.075)return true;
    Object.assign(q,{held:true,x,y,pin,prev:x,tick:t,target:0,amount:0,slope:0,angle:0,until:t+4});
    return true;
  }
  // The six invisible hit targets live in camera space. Only the private
  // Show board draws the corresponding buttons and hold feedback.
  const targets=['album','viz','hole','trails','hands',''];
  let rects=[],sentAt=-10;
  const privateMenu=()=>root.VTBoot?.ONECLICK===true&&typeof root.VTBoot.send==='function';
  function layout(a){
    const w=Math.min(a.W,a.H*9/16), u=w/360,left=(a.W-w)/2;
    const y=clamp(a.mouth[1]+a.unit*.74+31*u,a.H*.39,a.H*.565);
    return targets.map((id,i)=>({id,
      x:left+u*(64+(i%3)*100),y:y+Math.floor(i/3)*62*u,w:92*u,h:55*u,u}));
  }
  function close(){
    if(open)root.VTBoot?.send?.({t:'camera-menu',open:false});
    open=false;hover=finger=contact=null;quiet=now()+.52;sentAt=-10;
  }
  // SHOW 3.1 MAGIC AUTO: with the master on, the expression reactions (tears, highlights) and Stage strength (heat,
  // question marks) are armed whenever the camera is, and come back by themselves after a camera, source or profile
  // change. One he switches off by hand stays off until he switches it on again or presses the master again.
  const declined={reaction:false,boost:false};
  let autoWas=false;
  function autoArm(){
    const auto=root.RVMagicAuto?.on===true;
    if(auto&&!autoWas)declined.reaction=declined.boost=false;
    autoWas=auto;
    if(!auto||!enabled)return;
    if(!reaction&&!declined.reaction){if(!lens){skin=null;clearGates();}reaction=true;}
    if(!boost&&!declined.boost&&(reaction||lens))boost=true;
  }
  function switchOn(action,on) {
    if(action==='camera-reactions')declined.reaction=!on;
    else if(action==='camera-boost')declined.boost=!on;
    switch(action){
      case 'camera-reactions':
        if(!lens){skin=null;clearGates();}
        reaction=enabled&&!!on;
        if(!reaction)resetActs();
        else autoArm(); // A host can switch reactions back on without a new camera configuration.
        break;
      case 'camera-lens':restPuff=restCount=0;lens=enabled&&!!on&&lensReady();
        if(!reaction){skin=null;clearGates();}
        if(!lens){cheek=null;releaseLensPixels();}
        break;
      case 'camera-boost':
        boost=enabled&&(reaction||lens)&&!!on;
        if(!boost)resetActs();
        break;
      case 'camera-cheek':
        cheek=on&&cheekReady()?{until:now()+10,id:null,held:false}:null;
        break;
      case 'camera-glee':
      case 'camera-laugh':
      case 'camera-shock':
      case 'camera-peek':{
        const t=now();
        if(canAct(t)&&signals&&root.RVFaceExtras?.trigger?.(action.slice(7),t,seen,generation)){
          if(autoTears||cryStart>=0)stopCry();
        }
        break;
      }
      case 'camera-sly':
      case 'camera-heat':
      case 'camera-huh':
      case 'camera-tears':{
        const t=now();
        if(action==='camera-tears'&&tearLeft(t)>0){stopCry();break;}
        if(canAct(t)){
          if(autoTears||cryStart>=0)stopCry();
          if(root.RVFaceExtras?.active?.(t))root.RVFaceExtras.reset?.();
          if(action==='camera-tears'){tearsAt=t;tearSpan=TEAR_SECONDS;}
          else try{root.RVCameraReacts?.manual?.(action.slice(7),t);}catch(_){/* leave the camera untouched */}
        }
        break;
      }
      case 'camera-shelf':menu=enabled&&privateMenu()&&mode!=='off'&&!!on;
        close();if(!menu){choice='';select?.();}break;
      default:return false;
    }
    if(!lens&&!reaction)boost=false;
    return true;
  }
  function feed(snap,blocked){
    const t=now();
    if(!menu||mode==='off'||!tracking()||blocked||!snap?.hands){if(open)close();contact=null;return false;}
    const hands=snap.hands.filter(h=>h.seen&&!h.held&&h.on&&h.whole&&!h.moving&&h.score>=.52);
    if(open){
      if(t-timeOpen>9){close();return true;}
      const tips=hands.filter(h=>h.pose==='point'&&h.poseFor>.09).map(h=>({id:h.id,pt:A.to(...h.tip)}));
      const tip=tips.find(q=>q.id===hover?.hand)||tips[0];
      if(!tip){hover=finger=null;return true;}
      const [x,y]=tip.pt;
      finger={x,y,t};
      const hit=rects.find(b=>Math.abs(x-b.x)<b.w*.51&&Math.abs(y-b.y)<b.h*.55);
      if(!hit || t-timeOpen<.3){hover=null;return true;}
      if(hover?.id!==hit.id||hover?.hand!==tip.id||t-hover.last>.17){
        hover={id:hit.id,hand:tip.id,t,last:t,n:1};return true;
      }
      hover.n++;hover.last=t;
      if(t-hover.t>=.39&&hover.n>=4){
        if(hit.id){choice=hit.id;select?.();}
        close();
      }
      return true;
    }
    if(t<quiet)return true;
    const extended=h=>h.f?.straight?.filter(n=>n>.55).length>=3 && (h.f.gap==null||h.f.gap>.38);
    if(hands.length!==2){
      // A real clap can briefly hide a hand. Accept only a measured,
      // two-sided approach followed by one of those palms at its midpoint.
      const h=hands[0],q=contact?.toward;
      if(q&&h&&extended(h)&&t-q.t<.13&&q.ids.includes(h.id)&&
        Math.hypot((h.x-q.x)*snap.aspect,h.y-q.y)<q.radius){
        rects=layout(A);contact=null;open=true;timeOpen=t;finger=hover=null;
        sendMenu();return true;
      }
      if(contact&&t-contact.t>.135)contact=null;return false;
    }
    const [a,b]=hands.sort((a,b)=>a.id-b.id),id=a.id+'-'+b.id;
    const d=Math.hypot((a.x-b.x)*snap.aspect,a.y-b.y),size=clamp((a.size+b.size)*.5,.038,.135);
    const prev=(contact&&contact.id===id&&t-contact.t<.19)?contact:null, near=clamp(size*1.36,.065,.138);
    const approach=prev&&t>prev.t?(prev.d-d)/(t-prev.t):0;
    // Two lifted palms cupping a flame, a drink or one hand passing a
    // stationary hand should never open the controls.
    const lifted=Math.min(a.f?.up,b.f?.up)>.16&&a.f.up+b.f.up>.7;
    const palms=extended(a)&&extended(b)&&!lifted;
    const armed=palms&&d>near+.099?t:prev?.armed;
    const dx=(a.x-b.x)*snap.aspect,dy=a.y-b.y;
    const along=h=>(h.vx*snap.aspect*dx+h.vy*dy)/(d||1);
    const meeting=palms&&t-armed<.91&&approach>.62&&along(a)<-.08&&along(b)>.08&&Math.abs(dy)<near;
    const toward=meeting&&d<near+.09&&d-approach*.13<near?
      {ids:[a.id,b.id],t,x:(a.x+b.x)/2,y:(a.y+b.y)/2,radius:Math.min(.4*size,d*.32)}:prev?.toward;
    contact={id,t,d,armed,toward:palms?toward:null};
    if(palms&&toward&&t-toward.t<.13&&d<=near&&prev&&d<prev.d&&Math.abs(dy)<near*.83){
      rects=layout(A);contact=null;open=true;timeOpen=t;finger=hover=null;
      sendMenu();return true;
    }
    return false;
  }
  function sendMenu(){
    if(!open)return;
    const t=now();
    if(t-timeOpen>9||!menu||!tracking()){close();return;}
    if(t-sentAt<.045)return;
    sentAt=t;
    if(finger&&t-finger.t>.18)finger=hover=null;
    const base=rects[0];
    root.VTBoot.send({t:'camera-menu',open:true,fire:mode==='fire',
      x:finger?Math.round(clamp((finger.x-base.x)/base.u+64,0,328)):-1,
      y:finger?Math.round(clamp((finger.y-base.y)/base.u+41,0,144)):-1,
      hot:hover?targets.indexOf(hover.id):-1,selected:targets.indexOf(choice||'hands'),
      fill:hover?Math.round(100*clamp((hover.last-hover.t)/.39)):0});
  }
  function hook(c,a,t,k){
    if(!enabled||!a||k<.015)return;
    const tick=now(),still=stand(tick);
    if(!fresh()&&!(still>0&&playing(tick))){if(points||A||open)loseFace(true);return;}
    root.__phoneCam?.refresh?.(); // first the newest frame, then what belongs on it
    A=a;projected=now();k*=still;
    if(!phone()&&!localPicture()&&lens){
      lens=false;cheek=null;if(!reaction)boost=false;
      releaseLensPixels();
    }
    if(open)sendMenu();
    if(cheek)checkCheek(now());
    live=null;
    if((reaction||eyeInk)&&a.to)try{const f=root.RVFacePose?.sample?.(projected*1000);if(f)live={lm:f.lm,now:f.now,to:a.to,W:a.W,H:a.H,stand:still,late:tick-seen,miss:f.miss,speed:f.speed,past:f.past,want:f.want,pose:root.RVFacePose.fit(f.lm,a.to)};}catch(_){live=null;}
    if(eyeInk&&live)try{root.RVFaceGlass?.eyes?.(c,live,{color:eyeInk,alpha:k,now:projected});}catch(_){/* his own eyes stay */}
    const meal=root.RVMochiLive?.cameraChew?.();
    if(!reaction&&!meal&&t-biteAt>.55)return;
    c.save();
    try {c.globalCompositeOperation='source-over';expression(c,a,t,k,meal);}
    finally {c.restore();}
  }
  function configure(a,cam,apply){
    group=!!(a?.on&&a.camMode&&a.groupCam&&cam);          // GROUP CAMERA: the picture only. No face, no gesture, no effect on anybody.
    enabled=!!(a?.on&&a.camMode&&!a.groupCam&&cam);
    if(enabled)for(const n of ['RVFaceGlass','RVFaceExtras','RVFaceProps','RVCameraReacts'])root[n]?.warm?.(); // got ready beside the show, never in the middle of it
    eyeInk=enabled&&typeof a.eyeColor==='string'&&a.eyeColor!=='natural'?a.eyeColor:'';
    const next=enabled?root.RVStageHands?.modeFor?.(a)||'off':'off';
    manual=enabled&&a.handFx&&a.handFxKind!=='particle'&&a.handPowers?.mode==='fire'&&!a.handPowers.performance;
    pinchReserved=manual&&!!(a?.camHands?.album||a?.camHands?.hole||a?.camHands?.viz);
    const custom=enabled&&a.faceCam?.on===true?a.faceCam:null;
    customMap=cardHolds.some(key=>custom?.map?.[key]?.enabled===true&&custom.map[key].fx!=='none')?custom.map:null;
    if(!customMap){privateFaceUntil=-1;cardArming=false;}
    if(custom?.test&&custom.test.n!==lastTest){lastTest=custom.test.n;testUntil=now()+3.1;}
    select=apply;
    if(mode!==next||camera!==cam||!enabled){
      if(menu||open)close();
      menu=false;choice='';contact=null;cheek=null;quiet=0;biteAt=-10;
    }
    if(camera===cam&&enabled&&mode!==next&&restProfile===(a.hostProfile||0)){
      const hue={fire:'#ff7626',flow:'#ec49aa',space:'#64e2ff'}[next];
      if(hue)glint(hue);
    }
    mode=next;
    const profile=a?.hostProfile||0, version=a?.maskRest||0;
    if(profile!==restProfile||camera!==cam)boost=false;
    if(camera!==cam||profile!==restProfile||version!==restVersion){
      const i=camera?.hooks?.indexOf(hook);if(i>=0)camera.hooks.splice(i,1);
      restProfile=profile;restVersion=version;camera=cam;loseFace();
    }
    if(!enabled){reaction=lens=boost=false;input='';inputAt=-100;loseFace();}
    autoArm();
    if(camera?.hooks&&!camera.hooks.includes(hook))camera.hooks.push(hook);
  }
  function options(v){
    if(manual)return v;
    if(!enabled||mode==='off')return null;
    if(choice==='hands'||silkOnly())return {};
    if(choice)return {[choice]:true};
    // The dedicated powers renderer owns wrist trails and flame gestures.
    // An old Camera Hands preset must not arm a second fire engine in Flow.
    return null; // Saved Camera Hands belong to Custom. The clap menu may take explicit control above.
  }
  function currentCue(){
    const t=now();
    if(!(tracking()||stand(t)>0)||!reaction)return '';
    return tearLeft(t)?'tears':root.RVCameraReacts?.active?.(t)?.kind||
      root.RVFaceExtras?.active?.(t)||(gates.sad.on?'sad':gates.wow.on?'wow':gates.joy.on?'joy':gates.puff.on?'puff':'');
  }
  root.RVRealCamera={
    face,warp,feed,configure,showContext,glint,options,mouth,drawAccents,ownEyes,spareEyes,command:switchOn,bite(t){biteAt=t;},
    observeHands,pullCheek,wantsCheek:()=>checkCheek(now()),cancelCheek(){cheek=null;},
    pulling:()=>!!(cheek?.held||cheek?.release!=null),
    anchor:()=>tracking()?A:null, reservesClap:()=>enabled&&menu, open:()=>open,
    exclusive,tracking,silkOnly,captureAt:()=>tracking()?capture:0,
    status:()=>({on:enabled,group,source:(enabled||group)&&root.__phoneBg?.()?.live?root.__phoneBg().direct?'camera':'phone':input!=='phone'&&fresh()?'obs':'',
      input:enabled&&now()-inputAt<.8?input:'',lensReady:lensReady(),lens,reaction,boost,open,menu,choice,
      cheekReady:cheekReady(),cheekArmed:!!cheek,cheekHeld:!!cheek?.held,
      tearsLeft:Math.ceil(tearLeft(now())),eyes:enabled?root.RVFaceGlass?.state?.()||'none':'',
      cue:currentCue(),peekReady:!!(signals&&root.RVFaceExtras?.trigger&&now()-seen<=.21&&canAct(now())),
      stageReady:!!(root.RVCameraReacts?.manual&&canAct(now())),
      privateMenu:privateMenu(),tracking:tracking(),exclusive:exclusive()})
  };
})(window);
