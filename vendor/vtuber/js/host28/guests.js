// Guest interaction on the 3D hosts. Work in the rendered
// picture, never in the capture camera. perf already maps picture sides.
(function(root){
  'use strict';
  const now=()=>performance.now(), unit=x=>Math.max(0,Math.min(1,x));
  const accepts=a=>!!(a?.on&&!a.mask&&['cat07','hatter15','ryo','melanie'].includes(a.character));
  const modeFor=a=>a?.guestHands===true&&['flow','fire','space'].includes(a.hostHandMode)?a.hostHandMode:'off';
  const wantsHands=a=>modeFor(a)!=="off"||a?.guestHands===true&&a.mochiPickup===true;
  const crowd=()=>root.RVMochiLive;
  const maxAge=225;
  const capture=(perf,sample,arrival)=>root.VTBody?.captureTime?.(perf,sample,arrival)??-Infinity;
  const observed=hands=>hands&&Object.hasOwn(hands,'observedAt')?hands.observedAt:hands?.at;
  let selected='',enabled=false,mirror=false,lastTick=-Infinity,ready=false,reason='off';
  let revision=0,handMode='off';
  let rig=null,poses=[],ellipse=null,reaction=null,character=null;
  const readers=new Map(),motion=new Map();
  let flow=[];
  function reframe(){
    // A closed hand may continue carrying its own guest. Its previous
    // open/pinch pair cannot claim a new guest exposed by a lens change.
    revision++;motion.clear();
    for(const [side,r] of readers){
      if(r.imageOnly)readers.delete(side);
      else {r.open=-Infinity;r.pointAt=null;}
    }
  }
  function clear(){
    poses=[];ellipse=null;readers.clear();reaction=null;rig=character=null;flow=[];reframe();
    lastTick=-Infinity;ready=false;
  }
  function configure(a){
    const id=accepts(a)?a.character:'',mode=modeFor(a),on=!!id&&wantsHands(a);
    if(id!==selected||on!==enabled||mirror!==!!a?.mirror){
      clear();selected=id;enabled=on;mirror=!!a?.mirror;
      reason=enabled?'model':'off';
    }else if(mode!==handMode)reframe();
    handMode=mode;
    if(mode!=='flow'){flow=[];motion.clear();}
    if(id)crowd()?.configure?.({shown:a.mochisOn!==false,off:a.mochisOn===false,stage:true,host:id,mode,layout:a.mochiLayout,mood:a.mochiMood,pickup:a.mochiPickup,mirror,sounds:a.sounds!==false});
  }
  // Classic portraits draw their mouths from a face atlas. Their fingertips
  // are the ends of articulated capsules, not part of the imported skeleton.
  // Use those actual local landmarks so the hit follows zoom, turn and bend.
  function bindPainted(hero,B){
    const head=hero.node('Head'),face=hero.face,arms=[];
    function local(node,point){
      if(!node||!point)return null;
      const p=new B.Vector3();
      return {
        computeWorldMatrix(){node.computeWorldMatrix(true);},
        getAbsolutePosition(){
          B.Vector3.TransformCoordinatesToRef(point,node.getWorldMatrix(),p);
          return p;
        }
      };
    }
    function tip(mid){
      const half=mid?.getChildMeshes()[0]?.position?.y;
      return half>0?local(mid,new B.Vector3(0,2*half,0)):null;
    }
    for(const screen of ['l','r']){
      const sideRig=hero.hands3d?.sides?.[screen],hand=sideRig?.hand;
      if(!hand)continue;
      const wrist=sideRig.node,base=hand.fingers[0].base;
      const index=tip(hand.fingers[0].mid),thumb=tip(hand.thumb.mid);
      if(!wrist||!base||!index||!thumb)continue;
      // Fire follows the same rounded capsules as pickup. A missing digit
      // invalidates only that side's fire projection, never its other gestures.
      const joints=[wrist];
      for(const digit of [hand.thumb,...hand.fingers]){
        const half=digit?.mid?.getChildMeshes()[0]?.position?.y;
        if(!(half>0))break;
        joints.push(digit.base,digit.mid,local(digit.mid,new B.Vector3(0,half,0)),tip(digit.mid));
      }
      arms.push({painted:true,tips:[thumb,...hand.fingers.map(q=>q?.mid?tip(q.mid):null)],joints,screen,side:screen==='l'?'right':'left',
        wrist,base,index,thumb,palm:hand.parts[0],little:hand.fingers[3].base,
        middle:hand.fingers[1].base,elbow:wrist.parent,upper:wrist.parent?.parent});
    }
    const lips=face.painter.s.mouth.M,range=face.data.depthRange;
    const mouth=B.Vector3.TransformCoordinates(
      new B.Vector3(lips[0]/face.parts.cell,lips[1]/face.parts.cell,(range[0]+range[1])*.5),
      face.cropFromHead.clone().invert());
    // The outer corners of the painted eyes. Wide eyes over a small mouth reach much further than the mouth suggests.
    const rims=(face.parts.eyes||[]).map(e=>e.keys?.neutral).filter(k=>k?.x?.length),xs=rims.flatMap(k=>[...k.x]),ys=rims.flatMap(k=>[k.top[0],k.bot[0]]);
    const corner=x=>local(head,B.Vector3.TransformCoordinates(new B.Vector3(x/face.parts.cell,ys.reduce((a,b)=>a+b,0)/ys.length/face.parts.cell,(range[0]+range[1])*.5),
      face.cropFromHead.clone().invert()));
    return {painted:true,arms,head,identity:B.Matrix.Identity(),corners:xs.length?[corner(Math.min(...xs)),corner(Math.max(...xs))]:null,
      eyes:local(head,hero.faceLocal),lips:local(head,mouth)};
  }
  function bind(hero,B){
    if(!hero.spec.faceit)return bindPainted(hero,B);
    const node=name=>hero.node(name), arms=[];
    const head=node('Head');
    function under(parent,...labels){
      for(const name of labels){
        const n=node(name);
        if(n&&parent&&n.isDescendantOf(parent))return n;
      }
      return null;
    }
    for(const screen of ['l','r']){
      const wrist=hero.body?.hands?.[screen]?.node;
      if(!wrist||!['RightHand','LeftHand'].includes(wrist.name))continue;
      const side=wrist.name==='RightHand'?'right':'left',suffix=side==='left'?'.L':'.R';
      const finger=name=>under(wrist,'RV_'+name+'Tip'+suffix,wrist.name+name+'4',wrist.name+name+'3');
      const index=finger('Index'),thumb=finger('Thumb'),base=under(wrist,wrist.name+'Index1');
      if(!index||!thumb||!base)continue;
      arms.push({screen,side,wrist,index,thumb,base,tips:['Thumb','Index','Middle','Ring','Pinky'].map(finger),palm:under(wrist,'RV_Palm'+suffix),
        upper:node(wrist.name.replace('Hand','Arm')),elbow:node(wrist.name.replace('Hand','ForeArm')),
        little:under(wrist,wrist.name+'Pinky1'),middle:under(wrist,wrist.name+'Middle1')});
    }
    const support=hero.id==='cat07'?node('Chest'):head;
    return {arms,head,identity:B.Matrix.Identity(),eyes:under(head,'RV_Eyes'),lips:under(head,'RV_Mouth'),
      chin:under(head,'RV_Chin'),crown:under(head,'RV_Crown'),atom:node('RV_Atom'),
      top:under(head,selected==='hatter15'?'RV_Top':'RV_Crown'),perch:under(support,'RV_Perch'),right:under(support,'RV_PerchRight')};
  }
  function projection(scene,B,camera){
    const matrix=scene.getTransformMatrix(),v=camera.viewport;
    const viewport={x:v.x,y:1-v.y-v.height,width:v.width,height:v.height};
    return (n,drop=0)=>{
      if(!n)return null;
      n.computeWorldMatrix(true);
      const world=n.getAbsolutePosition();
      const at=drop?new B.Vector3(world.x,world.y-drop,world.z):world;
      const p=B.Vector3.Project(at,rig.identity,matrix,viewport);
      return Number.isFinite(p.x+p.y+p.z)&&p.z>=0&&p.z<=1?[p.x,p.y]:null;
    };
  }
  const visible=p=>!!p&&p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1;
  function stage(p){
    const v=p&&root.RVStageHands?.screen?.(p[0],p[1]);
    return v&&Number.isFinite(v[0]+v[1])?{x:v[0],y:v[1]}:null;
  }
  const length=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const midpoint=(p,q)=>[(p[0]+q[0])*.5,(p[1]+q[1])*.5];
  function headPosition(project,perf,live){
    const eyes=stage(project(rig.eyes)),mouth=stage(project(rig.lips));
    if(!eyes||!mouth)return null;
    const crown=stage(project(rig.crown)),chin=stage(project(rig.chin));
    const size=crown&&chin?length(chin,crown)*.33:length(eyes,mouth)*1.25;
    if(!(size>6&&size<180))return null;
    const w=root.innerWidth||360,h=root.innerHeight||640,k=Math.min(w/360,h/640);
    const x=(eyes.x*.8+mouth.x*.2-180)*k/w+.5,y=(eyes.y*.8+mouth.y*.2-320)*k/h+.5;
    ellipse={x,y,rx:size*1.14*k/w,ry:size*1.52*k/h,tracked:!!(live&&perf?.face&&perf.face.ok!==false)};
    // A repeated frame, manual expression or occluded face is never a bite.
    const observed=live&&!perf.hands?.overFace&&perf.face?.ok!==false&&Number.isFinite(perf.face?.bs?.jawOpen);
    // A host can lower the jaw with lips touching. Use only the measured
    // signal here, never the gift, chatter or chew pose visible on the rig.
    let opening=0;
    if(observed){
      const bs=perf.face.bs,gap=perf.face.lm?.mouthOpen;
      opening=unit(bs.jawOpen-(Number.isFinite(bs.mouthClose)?unit(bs.mouthClose):0));
      if(Number.isFinite(gap))opening*=unit((gap-.055)/.125);
    }
    // The chin and eyes are at nearly the same depth on both rigs. The
    // crown is further back and would add a false roll on a sideways look.
    const down=chin||mouth,roll=Math.atan2(eyes.x-down.x,down.y-eyes.y);
    const eyeScale=chin?Math.max(size,.74*length(eyes,chin)):size;
    const rims=(rig.corners||[]).map(n=>stage(project(n)));
    if(rims[0]&&rims[1])mouth.eyeWide=Math.max(...rims.map(q=>Math.abs(q.x-eyes.x)));
    // Project the dressed shoulder line through the same lens as the fingers.
    // Keep the side key stable through a crop or a change of mirror setting.
    const shoulders={};
    for(const a of rig.arms)if(a.upper){
      const p=project(a.upper);
      if(visible(p))shoulders[a.screen]=stage(p);
    }
    return {...mouth,eyes,roll,eyeScale,shoulders,unit:size,top:stage(project(rig.top)),sample:observed?perf.at:null,
      captureClock:perf?.captureClock,
      // A hand in front of the face, not a slow or missing picture.
      hidden:!!live&&(perf.hands?.overFace===true||perf.face?.ok===false),
      // Mark this as a covered exposure, never as a new jaw measurement.
      covered:live&&perf?.hands?.overFace===true&&perf.face?.ok!==false&&
        Number.isFinite(perf.face?.bs?.jawOpen)&&Number.isFinite(perf.at)?perf.at:null,
      open:opening,
      smile:observed?unit(((+perf.face.bs.mouthSmileLeft||0)+(+perf.face.bs.mouthSmileRight||0))*.5):0};
  }
  // The lip and its partner travel together on the host's rig. Their 16-unit
  // model-space separation gives us screen scale and roll without assuming
  // the current framing, scene zoom or whether the host is dancing.
  function perchPosition(project,face){
    const seat=stage(project(rig.perch)),right=stage(project(rig.right));
    if(!seat||!right||!face)return null;
    const dx=right.x-seat.x,dy=right.y-seat.y,span=Math.hypot(dx,dy);
    if(span<2.8||Math.abs(dx)<.57*span||span<face.unit*.165)return null;
    const pocket=selected==='cat07',x=seat.x,y=seat.y;
    const tilt=Math.atan(dy/dx),angle=Math.max(-.61,Math.min(.61,tilt));
    let h=pocket?Math.min(47,Math.max(24,span*1.56)):Math.min(39,Math.max(18,span*1.50));
    if(pocket){
      // The tallest head accessory, both ears and the placement cue stay
      // below the host's chin even on a deep forward nod.
      const chin=stage(project(rig.chin));
      const floor=Math.max(chin?.y??face.y+face.unit*.48,face.eyes.y+face.unit*.95);
      h=Math.min(h,(y-floor-2)*1.05);
    }else{
      // 15's book is on the opposite side. Allow for both ears and hat
      // accessories when reserving the central 50.6-unit Atom badge.
      const center=stage(project(rig.atom))||stage(project(rig.crown));
      if(!center)return null;
      const space=((x-center.x)*dx+(y-center.y)*dy)/span;
      h=Math.min(h,(space-span*1.64-1)/.71,(y-1)/1.41);
      if(y+.48*h>face.eyes.y-face.unit*.43)return null;
    }
    if(h<(pocket?18:13)||x<.43*h||x>360-.43*h||y>638||y<1)return null;
    // Keep the brief viewer name under both the moving lip and the host's
    // face, even when hands are Off and the gesture mouth cue is unavailable.
    const titleFloor=Math.max(face.y+face.unit*.78+15,y+17+Math.abs(Math.sin(angle))*.47*h);
    return {x,y,h,angle,pocket,titleFloor};
  }
  // A 5 Hz phone can leave a few render ticks between the expiry of a
  // picture and its replacement. Remember gesture order only for adjacent,
  // independently fresh exposures. maxAge still gates every visible hand.
  const imageGap=r=>r?.cadence>=120?265:maxAge;
  function handState(s,h,sample,t,at,imageOnly,viewRun){
    let r=readers.get(s);
    if(r&&sample<r.sample&&t-r.arrived<=620)return null;
    if(!r||r.imageOnly!==imageOnly||imageOnly&&r.viewRun!==viewRun||t-r.arrived>620||sample-r.sample>(imageOnly?imageGap(r):318)){
      r={imageOnly,viewRun,lastOpen:-Infinity,sample:null,arrived:at,open:-Infinity,closing:false,pointAt:null,cadence:42};
      readers.set(s,r);
    }
    if(sample!==r.sample){
      if(r.sample!=null){
        const gap=sample-r.sample;
        r.cadence=Math.max(gap*.85,.68*r.cadence+.32*gap);
      }
      r.arrived=at;r.sample=sample;
      if(imageOnly)r.readAt=t;
      const gap=h.gap;
      if(h.ambiguous){
        r.open=-Infinity;r.pointAt=null;r.closing=false;
      }else{
        const opened=h.pose!=='fist'&&gap>.54&&h.open>.46;
        if(imageOnly){
          // An image-space pinch can also be a turned palm. Require two
          // distinct open observations before the projected fingers close.
          if(opened&&h.pose==='open'&&h.open>.70){
            if(sample-r.lastOpen<=imageGap(r))r.open=sample;
            r.lastOpen=sample;r.closing=false;
          }else r.lastOpen=-Infinity;
        }else if(opened){r.open=sample;r.closing=false;}
        if(!r.closing&&gap<(imageOnly?.30:.32)&&h.pose!=='fist'&&h.open>(imageOnly?.60:.46)&&
           sample-r.open<(imageOnly?550:1550)){
          r.closing=true;r.closeAt=sample;r.closeView=revision;r.open=-Infinity;
        }
        if(gap>.44||h.pose==='fist')r.closing=false;
        if(h.pose==='point'&&!r.closing)r.pointAt??=sample;else r.pointAt=null;
      }
    }
    return r;
  }
  // In a full-length shot the nearest viewer is often below the avatar's
  // maximum physical reach. Aim along a lowered forearm. The fraction of a
  // whole arm lowered selects depth, independently of the model and zoom.
  // This ray is used only to invite a guest, never to move a hand or a prop.
  function downward(arm,project,wrist){
    const shoulder=project(arm.upper),elbow=project(arm.elbow);
    if(!visible(shoulder)||!visible(elbow))return null;
    const base=stage(shoulder),fore=stage(elbow),at=stage(wrist);
    if(!base||!fore||!at)return null;
    const span=(a,b)=>{
      const u=a.getAbsolutePosition(),v=b.getAbsolutePosition();
      return Math.hypot(u.x-v.x,u.y-v.y,u.z-v.z);
    };
    const extent=stage(project(arm.upper,span(arm.upper,arm.elbow)+span(arm.elbow,arm.wrist)));
    if(!extent)return null;
    const full=extent.y-base.y,dy=at.y-base.y,fy=at.y-fore.y;
    if(!(full>38&&dy>.37*full&&fy>.12*full&&at.y<430))return null;
    const slope=(.68*(at.x-fore.x)+.16*(at.x-base.x))/(.68*fy+.16*dy);
    if(Math.abs(slope)>1.28)return null;
    return {x:at.x,y:at.y,k:.66*slope,depth:unit((dy/full-.42)/.54)};
  }
  function projectHand(hero,arm,project,perf,arrival,t,full,allowImage){
    const s=arm.screen,h=perf.hands?.[s],sample=h?.at??perf.hands?.at;
    const source=perf.body?.arms?.[s],driven=hero.body?.debug?.arms?.[s];
    const conf=h?.conf??h?.score,at=capture(perf,sample,arrival);
    // Preserve the native whole-hand contract. A fully observed phone
    // contour can only pick a guest under the visible finger pads.
    const imageOnly=allowImage&&!arm.painted&&h?.whole===false&&h.guest2d===true&&
      !h.ambiguous&&conf>=.82&&driven?.handLive===true&&h.at===sample&&sample===perf.hands.observedAt&&
      perf.face?.viewKind==='phone'&&perf.face.ok!==false;
    if(!h||h.whole!==true&&!imageOnly||!Number.isFinite(conf)||conf<.62||!Number.isFinite(h.gap)||h.gap<0||
      !Number.isFinite(sample)||Math.abs(perf.at-sample)>maxAge||t-at>maxAge||
      source?.src!=='hand'||(!arm.painted&&(driven?.sample!==perf.body.at||driven.handSample!==sample))){
      const prior=readers.get(s);
      if(prior?.imageOnly)readers.delete(s);
      else if(prior&&observed(perf.hands)>prior.sample){
        // A real miss invalidates a pending gesture. A skipped detector
        // pass supplies no new evidence either way.
        prior.open=-Infinity;prior.pointAt=null;prior.closing=false;
      }
      return null;
    }
    // Observe the open palm during the arm's entrance. Only the physical
    // hand, after the blend away from a talk gesture, can make contact.
    const r=handState(s,h,sample,t,at,imageOnly,perf.face?.viewRun);
    const miss=()=>{if(imageOnly)readers.delete(s);return null;};
    if(!r||t-r.arrived>maxAge||driven?.src!=='real'||driven.edge||
      !(driven.w>=.62&&driven.hand>=.38&&driven.mix>=.8))return miss();
    const wrist=project(arm.wrist),index=project(arm.index),thumb=project(arm.thumb),base=project(arm.base);
    if(![wrist,index,thumb,base].every(visible))return miss();
    const actualPalm=project(arm.palm),palm=actualPalm||midpoint(wrist,midpoint(base,project(arm.little)||project(arm.middle)||base));
    if(!visible(palm))return miss();
    const pin=stage(midpoint(index,thumb)),tip=stage(index),key=stage(base),pad=stage(palm),th=stage(thumb);
    if(!pin||!tip||!key||!pad||!th)return miss();
    // A landscape preview can show a hand in the wings. The audience
    // can only travel within the centered 360 × 640 portrait surface.
    const inPicture=pin.x>=0&&pin.x<=360&&pin.y>=0&&pin.y<=640;
    if(imageOnly&&![tip,th,key,pad,stage(wrist)].every(p=>p&&p.x>=0&&p.x<=360&&p.y>=0&&p.y<=640))return miss();
    // A fist can also put thumb and index together. Gate pickup on the other
    // fingers being relaxed, then pass the measured curl through for squeezing.
    const spread=Number.isFinite(h.open)?unit(h.open):null;
    const relaxed=spread!=null&&spread>.46&&h.pose!=='fist'&&h.pose!=='thumb';
    const pinch=r.closing&&relaxed&&(!imageOnly||h.gap<.30&&spread>.60)&&length(tip,th)<Math.min(43,Math.max(19,1.15*length(tip,pad)));
    const point=imageOnly||r.pointAt==null?0:unit((sample-r.pointAt)/160)*unit(conf);
    // Keep an existing cue while the thumb crosses the gap between an
    // open hand and a pinch. This intermediate shape cannot start either.
    const closing=!r.closing&&sample-r.open<Math.max(145,r.cadence*1.38)&&h.gap<=.54&&h.gap>=.32&&(h.pose==='open'||!h.pose);
    const ray=!imageOnly&&full&&inPicture&&relaxed&&(pinch||closing||h.gap>.54&&h.pose==='open')?downward(arm,project,wrist):null;
    return {
      actualPalm:!!actualPalm,
      visual:{...(imageOnly?{guestOnly:true}:null),side:arm.side,screen:s,wrist,index,thumb,palm,point,confidence:unit(conf),fresh:true,ambiguous:h.ambiguous===true,
        sample,ageMs:t-r.arrived,pinching:pinch,inPicture},
      touch:h.ambiguous?null:{id:s,sample,measured:source.wrist,cadence:r.cadence,pin,inPicture,tip,base:key,palm:pad,pinch,ray,closing,grip:r.closeAt,
        // A classic hand has a broad rounded tip on each side of the
        // pinch. Count contact on the finger pads, not just in the air
        // between them. Keep the nearest-viewer and repeat checks intact.
        padRadius:arm.painted?Math.min(15,.5*length(tip,th)+.25*length(tip,pad)):0,
        canPick:inPicture&&pinch&&r.closeView===revision&&sample-r.closeAt<=Math.max(510,2.35*r.cadence),
        gap:h.gap,open:h.gap>.54&&relaxed,pose:imageOnly?null:h.pose,spread,whole:true,point,score:conf}
    };
  }
  // Easy touch: the same dressed hand, without the whole-hand rule. Reaching for the front row puts the wrist below the
  // camera picture, so the pads alone may light, lift and keep a Mochi. Spells and powers never see this list.
  function nearHand(hero,arm,project,perf,arrival,t){
    const s=arm.screen,h=perf.hands?.[s],driven=hero.body?.debug?.arms?.[s],source=perf.body?.arms?.[s];
    const sample=h?.at??perf.hands?.at,score=h?.conf??h?.score;
    if(!h||h.ambiguous||!(score>=.5&&score<=1)||!Number.isFinite(sample)||!Number.isFinite(h.gap)||t-capture(perf,sample,arrival)>300||
      !['hand','edge'].includes(source?.src)||driven?.src!=='real'||driven.handLive===false||!(driven.w>=.45&&driven.mix>=.6))return null;
    const index=project(arm.index),thumb=project(arm.thumb),base=project(arm.base);
    if(!visible(index)||!thumb||!base)return null;
    const seen=visible(thumb),tip=stage(index),pin=seen?stage(midpoint(index,thumb)):tip;
    const palm=stage(project(arm.palm)||midpoint(project(arm.wrist)||base,base));
    if(!tip||!pin||!palm)return null;
    const spread=Number.isFinite(h.open)?unit(h.open):.6,fist=h.pose==='fist'||h.pose==='thumb'||spread<.22;
    return {id:s,side:s,sample,tip,pin,palm,reach:tip,gap:h.gap,spread,fist,point:h.pose==='point',score,thumb:!!seen,whole:h.whole===true,measured:source.wrist,
      size:2.8*length(stage(project(arm.wrist)||base),stage(base))};       // about the whole hand, for its real speed
  }
  // One already-carried guest may keep following its dressed fingers while
  // the hand detector misses them. This never enters poses or touches. Ask
  // for the exact side only after the crowd has invalidated gesture evidence.
  function heldPicture(hero,project,perf,arrival,t,face,key,last){
    const body=perf.body,src=body.arms[key],model=hero.body?.debug?.arms?.[key];
    if(!face||src?.src!=='pose'||!(src.conf>=.405)||perf.hands?.[key]?.ambiguous||
      model?.src!=='real'||model.edge||model.sample!==body.at||!(model.w>=.62&&model.mix>=.8)||
      !(body.at>last&&body.at-last<=180)||t-capture(perf,body.at,arrival)>140)return null;
    const arm=rig.arms.find(a=>a.screen===key);
    if(!arm?.palm)return null;
    const index=project(arm.index),thumb=project(arm.thumb),pad=project(arm.palm);
    if(![index,thumb,pad,project(arm.wrist)].every(visible))return null;
    const pin=stage(midpoint(index,thumb)),palm=stage(pad);
    const inside=p=>p&&p.x>=0&&p.x<=360&&p.y>=0&&p.y<=640;
    if(!inside(pin)||!inside(palm))return null;
    // The camera looks down -Z. Do not paint a guest across the face
    // from a hand curling behind it. The normal eye mask stays in place.
    const near=p=>Math.hypot(p.x-face.eyes.x,.78*(p.y-face.eyes.y))<face.unit*1.35;
    if(near(pin)||near(palm)){
      const front=Math.min(rig.eyes.getAbsolutePosition().z,rig.lips.getAbsolutePosition().z);
      if(![arm.index,arm.thumb,arm.palm,arm.wrist].every(n=>n.getAbsolutePosition().z>=front))return null;
    }
    return {pin,palm,measured:src.wrist,sample:body.at};
  }
  // Only Flow consumes these projected wrists. A closed fist needs no
  // fingertips. A floor-verified wrist can also start silk at dance range.
  // Neither it nor a brief pose bridge can authorize a contact or a power.
  function flowWrist(hero,arm,project,perf,arrival,hand,t){
    const body=perf.body,key=arm.screen,src=body.arms[key],model=hero.body?.debug?.arms?.[key];
    if(!src||!Number.isFinite(src.conf)||model?.src!=='real'||model.edge||
      (arm.painted?!hand:model.sample!==body.at)||!(model.w>=.57&&model.mix>=.8))return;
    if (perf.hands?.[key]?.ambiguous) return;
    const chain=src.src==='pose' && src.conf>=.5 && Number.isFinite(src.poseAt) &&
      Math.abs(src.poseAt-body.at)<=160 && Math.abs(src.poseAt-perf.lowerBody?.at)<1;
    const direct=chain || (src.src==='hand'&&src.conf>=.47);
    const time=arm.painted?hand.sample:chain?src.poseAt:direct?model.handSample:body.at;
    if(!Number.isFinite(time))return;
    // BodySignal slots are screen-relative. Undo its display mirror, then
    // undo a reflected detector input only if it is the same desktop view.
    // The phone can supply a face while a different camera measures arms.
    const view=perf.face,display=typeof view?.mirror==='boolean'?view.mirror:mirror;
    const reflected=!!view?.viewKind&&view.viewKind!=='phone'&&view.reflected===true;
    const side=(key==='l')===(display!==reflected)?'left':'right';
    let prev=motion.get(key);
    // The remote monotonic clock may start over after a camera change.
    // A held pose can bridge a live trail but cannot seed its replacement.
    if(prev&&(prev.side!==side||t-prev.arrived>620)){motion.delete(key);prev=null;}
    if(prev&&time<prev.sample)return;
    const last=prev?.sample===time?prev.arrived:capture(perf,time,arrival);
    const handRaw=perf.hands?.[key];
    const phoneHand=!!(hero.spec.faceit&&view?.viewKind==='phone'&&view.ok!==false&&src.src==='hand'&&
      model.handLive&&src.conf>=.62&&handRaw?.conf>=.62&&handRaw?.at===time&&observed(perf.hands)===time);
    if(t<last||t-last>(phoneHand?160:140))return;
    if(!direct){
      if(src.src!=='pose'||src.conf<.405||!prev||time-prev.direct>260||
        t-prev.at>270||time-prev.sample>168||t-prev.arrived>174)return;
    }
    const wrist=hand?.wrist||project(arm.wrist);
    if(!visible(wrist))return;
    if(!direct){
      const aspect=(root.innerWidth||360)/(root.innerHeight||640);
      const speed=Math.hypot((wrist[0]-prev.wrist[0])*aspect,wrist[1]-prev.wrist[1]);
      if(speed>Math.min(.28,.075+.0035*(time-prev.sample)))return;
    }
    const palm=hand?.palm||project(arm.palm);
    if(!prev||time!==prev.sample)motion.set(key,{sample:time,side,wrist,arrived:last,
      direct:direct?time:prev.direct,at:direct?last:prev.at});
    // A new camera starts a new strip. The previous silk and its embers
    // may finish without drawing a line through the camera move.
    const lens=hero.hostShot?.lens;
    flow.push({id:'hero.'+revision+'.'+key+'.'+side,screen:key,side,wrist,palm:visible(palm)?palm:null,
      ...(lens?{lens,depth:arm.wrist.getAbsolutePosition().z}:{}),
      ...(phoneHand?{phoneHand:true}:null),
      anchor:wrist,sample:time,ageMs:t-last,confidence:unit(src.conf),fresh:true});
  }
  // Only the measured hand behind this projection may contribute a stroke.
  // In particular, idle fingers, a guest-only 2D pinch and a substitute palm
  // can never become a spell. Screen side is already in the rendered mirror.
  const inPortrait=p=>!!p&&p.x>=0&&p.x<=360&&p.y>=0&&p.y<=640;
  // A spell may use an older hand than a guest pickup may. The relay often
  // sends the previous hand with a new face, and that one is still in order.
  const spellAge=330,handed=new Map(),placed=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  let nearly=null,tardy=null;
  // From the glow on only the place of the finger counts. A blurred, half open
  // or pinched reading carries the line on (Ryan, December 25).
  const penAge=700;
  // Where the host's own finger is in the phone picture. The arm of a character
  // cannot follow it in front of the face, so its fingertip draws another shape.
  const realPen=h=>{
    const p=h.pen;
    return Array.isArray(p)&&p.length===6&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=360&&p[1]>=0&&p[1]<=640?
      {real:{tip:{x:p[0],y:p[1]},palm:{x:p[2],y:p[3]},wrist:{x:p[4],y:p[5]}}}:null;
  };
  const edge=p=>({x:Math.max(0,Math.min(360,p.x)),y:Math.max(0,Math.min(640,p.y))});
  const penDown=()=>{const h=root.RVHandSpells?.hint?.();return h?.kind==='drawing'||h?.kind==='pointing'&&h.ready===true;};
  const nipping=h=>!!h&&h.gap<.24&&h.pose!=='fist'&&h.pose!=='point'&&!(Array.isArray(h.curl)&&h.curl[1]<.12&&Math.min(h.curl[2],h.curl[3],h.curl[4])>.4);
  function penHand(hero,arm,project,perf,arrival,t){
    const s=arm.screen,h=perf?.hands?.[s],driven=hero.body?.debug?.arms?.[s],c=h?.curl,sample=h?.at;
    // Not a rest pose, a pickup outline, or two hands that cannot be told
    // apart: the line would run to the other hand.
    if(!h||h.ambiguous||h.guestOnly||h.guest2d||!['hand','edge'].includes(perf.body?.arms?.[s]?.src)||!(h.conf>=.4)||!Number.isFinite(sample)||sample!==perf.hands.observedAt||!Array.isArray(c)||c.length!==5||!c.every(Number.isFinite)||
      !(t-capture(perf,sample,arrival)<=penAge)||driven?.src!=='real'||driven.handLive===false||!(driven.w>=.45&&driven.mix>=.6))return null;
    const [tip,palm,wrist]=[arm.index,arm.palm||arm.base,arm.wrist].map(n=>{const q=n&&project(n);return q&&stage(q);});
    if(![tip,palm,wrist].every(placed)||!inPortrait(tip)&&!h.pen)return null;
    if(handed.get(s)?.sample===sample&&handed.get(s).sent!==perf.sent)return null;
    handed.set(s,{sample,sent:perf.sent});
    const [,i,m,r,l]=c,pinch=nipping(h),point=!pinch&&(h.aim===true||i<.5&&(m+r+l)/3-i>.12);
    const fist=!pinch&&!point&&i>.55&&m>.55&&r>.55;
    // Two or three fingers up are a number, not a pen.
    const many=!pinch&&h.whole===true&&i<.2&&m<.2&&l>.4,low=Math.min(m,r,l),weak=point&&h.aim!==true&&!(i<.4&&low>.34&&low-i>.2);
    return {id:s,tip:edge(tip),palm,wrist,...realPen(h),...(many?{many:true}:null),...(weak?{weak:true}:null),point,fist,pinch,open:!pinch&&!point&&h.gap>.5&&i<.35&&m<.3&&r<.3&&l<.35};
  }
  // A hand that the edge of the camera picture cuts may start a line, when
  // the fingers that are seen point. BodySignal has checked those.
  const readable=h=>h.whole===true||h.aim===true&&root.RVHandSpells?.sketching?.()===true;
  function spellHand(hero,perf,p){
    const v=p.visual,d=p.touch,id=v.screen,sample=v.sample;
    if(!d||!p.actualPalm||!v.inPicture||v.guestOnly||v.ambiguous||
        !(v.ageMs>=0&&v.ageMs<=spellAge)||sample!==perf.hands.observedAt)return null;
    const h=perf.hands[id],arm=perf.body.arms[id],c=h.curl;
    const driven=rig.painted?hero.hands3d.debug?.[id]?.present:hero.body.debug.arms[id]?.handLive;
    if(driven!==true||h.at!==sample||!readable(h)||h.guest2d||h.guestOnly||h.ambiguous||
        !Number.isFinite(arm.conf)||!(h.conf>=.62&&h.conf<=1&&arm.conf>=.62&&arm.conf<=1)||
        sample<=0||!Number.isFinite(perf.sent)||perf.sent<sample||perf.sent-sample>spellAge||
        !Array.isArray(arm.wrist)||arm.wrist.length!==3||!arm.wrist.every(Number.isFinite)||
        !Array.isArray(c)||c.length!==5||!c.every(k=>Number.isFinite(k)&&k>=0&&k<=1))return null;
    const wrist=stage(v.wrist),{tip,palm}=d;
    // A spell in play reads the fingers as they are now. The guests' pinch
    // must be seen closing, and one missed look would drop what is held.
    const pinch=d.pinch||root.RVHandSpells?.playing?.()===true&&h.gap<.32&&d.spread>.46&&h.pose!=='fist'&&h.pose!=='thumb';
    // While nothing runs only the fingertip has to be in the picture. The
    // knuckles leave it long before the finger does.
    const free=root.RVHandSpells?.sketching?.()===true,parts=[tip,palm,wrist,d.base,stage(v.thumb)];
    if(!parts.every(inPortrait)&&(!free||pinch||!inPortrait(tip)||!parts.every(placed)))return null;
    // The same hand picture can come again with the next face. It adds nothing.
    if(handed.get(id)?.sample===sample&&handed.get(id).sent!==perf.sent)return null;
    handed.set(id,{sample,sent:perf.sent});
    // BodySignal's pose label waits for three samples, so it can still say
    // point after a 5 Hz hand opens. Apply its curl rules to this exposure.
    const [thumb,i,m,r,l]=c;
    // While nothing runs, three fingers that are only loosely bent will do.
    // Nobody keeps them tight for a whole drawing.
    const rest=Math.min(m,r,l);
    const point=!pinch&&(h.whole!==true||i<.3&&rest>.5||free&&h.gap>=.22&&i<.4&&rest>.34&&rest-i>.2);
    if(free&&!pinch&&!point&&h.gap>=.22&&i<.2&&rest>.2&&(m+r+l)/3-i>.15)nearly={x:tip.x,y:tip.y};
    const fist=!pinch&&i>.55&&m>.55&&r>.55&&l>.5&&
      (thumb>=.35||Number.isFinite(h.thumbOut)&&h.thumbOut<=.6);
    const open=!pinch&&!point&&h.gap>.54&&d.spread>.6&&i<.35&&m<.35&&r<.4&&l<.45;
    return {id,tip,palm,wrist,...realPen(h),point,fist,open,pinch};
  }
  // The measured hand of an answer that is too late for a guest and not too
  // late for a spell. It never reaches poses, touches or the grip readers.
  function lateHand(hero,arm,project,perf,arrival,t){
    const s=arm.screen,h=perf?.hands?.[s],sample=h?.at,driven=hero.body?.debug?.arms?.[s];
    const age=t-capture(perf,sample,arrival);
    if(!h||!readable(h)||h.ambiguous||!(h.gap>=0)||!Number.isFinite(h.open)||!(age>0&&age<=spellAge)||
       perf.body?.arms?.[s]?.src!=='hand'||!arm.painted&&(driven?.sample!==perf.body.at||driven.handSample!==sample)||
       driven?.src!=='real'||driven.edge||!(driven.w>=.62&&driven.hand>=.38&&driven.mix>=.8))return null;
    const seen=[arm.wrist,arm.index,arm.thumb,arm.base,arm.palm].map(n=>n&&project(n));
    if(!visible(seen[1])||!seen.every(q=>q&&Number.isFinite(q[0])&&Number.isFinite(q[1])))return null;
    const [wrist,index,thumb,base,palm]=seen,spread=unit(h.open);
    return spellHand(hero,perf,{actualPalm:true,visual:{screen:s,sample,ageMs:age,inPicture:true,wrist,thumb},
      touch:{tip:stage(index),palm:stage(palm),base:stage(base),spread,
        pinch:h.whole===true&&h.gap<.32&&spread>.46&&h.pose!=='fist'&&h.pose!=='thumb'}});
  }
  // A whole hand that is only too old, or a pointing hand that is cut by the
  // edge. Neither can draw, so the desk gets the reason.
  function whyNoHand(hero,perf,arrival,t,project){
    let out='';
    for(const s of ['l','r']){
      const h=perf?.hands?.[s],age=t-capture(perf,h?.at,arrival);
      if(!h||h.ambiguous||!(h.conf>=.62)||!(age>0&&age<1500))continue;
      const c=h.curl,aim=h.pose==='point'||h.gap>=.22&&Array.isArray(c)&&c[1]<.4&&Math.min(c[2],c[3],c[4])>.34;
      if(age>spellAge){
        if(h.whole!==true)return '';
        // Each late hand is counted once, so the desk knows how many there are.
        if(handed.get(s)?.sample!==h.at)tardy={sample:h.at,late:true,point:aim};
        return 'late';
      }
      if(!aim)continue;
      // The fingertip itself is out of the picture. That pauses a line.
      const node=rig.arms.find(a=>a.screen===s)?.index,at=node&&project(node),tip=at&&stage(at),left=!!at&&(!visible(at)||placed(tip)&&!inPortrait(tip));
      if(left||!readable(h)||hero.body?.debug?.arms?.[s]?.edge)nearly={x:0,y:0,why:'edge'};
      if(left)out='edge';
    }
    return out;
  }
  // The face is lost for a moment many times in a show. For spells only, the
  // last face and its camera stay good for this long.
  const faceHold=750;
  // Magic is made in front of the face, so the hand often hides it. The hand
  // still counts for this long, as it does on Face Cam and on masks.
  const penFace=10000;
  let faceWait=faceHold;
  // The page itself stood still for a moment (this PC is busy). The line the
  // same host is drawing goes on.
  const napMax=750;
  let nap=false;
  let spellSource='',spellRevision=-1,seenTail='none',seenAt=-Infinity,trackAt=-Infinity,trackBy=false;
  function spellFrame(api,a,t,perf,blocked=true,hands=[],pinch=false,penRoom=false,lost=false,cut=false,why=blocked?'view':''){
    const view=perf?.face,kind=view?.viewKind,run=view?.viewRun;
    const really=['phone','cam','display','file','obs'].includes(kind)&&
      Number.isSafeInteger(run)&&run>=0&&typeof view.mirror==='boolean';
    if(really){seenTail=[kind,run,Number(view.mirror),Number(!!view.reflected)].join('.');seenAt=t;}
    const gone=!!perf&&!view,known=really||gone&&t-seenAt<faceWait;
    const menu=root.RVStageHands?.blocked?.()||root.RVRealCamera?.open?.();
    // A lost face or an unknown view is a gap, not a decision to stop.
    const stop=blocked||modeFor(a)==='off'||a.fitHands||a.fitWrists||
      a.fitFloor||a.fitExpressions||a.camMode||root.VTBoot?.MANUAL||
      root.location?.host==='127.0.0.1:18791'||root.document?.hidden||
      root.document?.getElementById?.('rvRelayStandby')?.hidden===false||menu,pause=stop||cut||lost||!known;
    const host=selected+'.'+Number(mirror)+'.';
    const source=really||gone?host+seenTail:!stop&&spellSource.startsWith(host)?spellSource:host+'none';
    const reset=spellRevision!==revision||spellSource!==source;
    // The same host after a reconnect, a camera cut or a stalled page.
    const same=!spellSource||spellSource.startsWith(host);
    spellRevision=revision;spellSource=source;
    if(pause)hands=[];
    why||=!known?gone?'face':'view':menu?'covered':pause?'view':pinch?'pinch':'';
    const sample=hands.length?perf.hands.observedAt:null;
    // Only the same phone exposure that passed every projection gate
    // may help identify an arm arc. Keep this local to the spell reader.
    // No landmarks or new fields go to the audience, guest or effects.
    let measured;
    if(!pause&&!pinch&&hands.length&&kind==='phone'&&(selected==='cat07'||selected==='hatter15')&&
        perf.body?.at===sample){
      for(const h of hands){
        const arm=perf.body.arms[h.id];
        if(arm.src!=='hand'||!h.point||h.fist||h.open)continue;
        const [x,y]=arm.wrist;
        if(Math.abs(x)>2.5||Math.abs(y)>2.5)continue;
        (measured||(measured={}))[h.id]={x,y:-y};
      }
    }
    return api.frame({t:t*.001,sample,hands,source,reset,blocked:!!(pause||pinch),soft:!stop,...(same?{same}:null),...(same&&nap?{stalled:true}:null),measured,penRoom,why,close:nearly,arrived:tardy??undefined})===true;
  }
  function tick(hero,scene,B,camera,perf,perfAt,t,a,manual=false){
    if(!accepts(a)||hero?.id!==a.character)return;
    if(selected!==hero.id||enabled!==wantsHands(a))configure(a);
    const audience=crowd(),mount=audience?.perched?.()||audience?.holding?.();
    const spells=root.RVHandSpells?.enabled?.()===true?root.RVHandSpells:null;
    if(!spells)spellRevision=-1;
    if(!enabled&&!mount){if(spells)spellFrame(spells,a,t,perf);return;}
    nap=hero===character&&t-lastTick>400&&t-lastTick<napMax;
    if(hero!==character||t-lastTick>400){
      clear();rig=bind(hero,B);character=hero;crowd()?.cancel?.();
    }
    const elapsed=Math.max(0,Math.min(100,t-lastTick));
    lastTick=t;
    ready=!!(enabled&&rig.arms.length&&rig.head&&hero.hands3d&&hero.body);
    reason=ready?'body':'joints';poses=[];ellipse=null;flow=[];
    if(!ready&&spells)spellFrame(spells,a,t,perf);
    if(!ready&&!mount)return;
    const project=projection(scene,B,camera),touches=[];
    // Face and body can be different cameras. A delayed phone may no
    // longer authorize a mouth gesture while the desktop wrists are live.
    const recent=!!perf&&Number.isFinite(perf.at)&&t>=perfAt&&t-perfAt<=maxAge;
    const live=recent&&t-capture(perf,perf.at,perfAt)<=maxAge;
    const face=headPosition(project,perf,live&&!manual);
    // Losing hand tracking, disabling hand effects and changing songs must
    // never evict a guest. Marker visibility and pickup are independent.
    if(mount)audience.perchFrame?.(selected,perchPosition(project,face),t*.001);
    if(!ready)return;
    // Compare the settings of two rendered pictures, not incoming settings
    // messages. A cut can arrive between hand captures. Do not mistake a
    // moving head, a song pullback or a scripted pose for an operator cut.
    const an=hero.anchor,floor=hero.lowerBody?.floorY;
    // Only extend a reach into the crowd in a real wide shot. Use separate
    // entry and exit points so a camera reversal cannot chatter at the edge.
    const shot=hero.hostShot;
    const wide=(shot?.wide??hero.lowerBody?.status?.frameMix ?? 1) >= (rig.full ? .80 : .94);
    const full=!!((shot||a.fullBody===true)&&wide&&Number.isFinite(floor)&&an&&floor<an.chin-(an.crown-an.chin));
    const zoom=a.zoom??1,x=a.offsetX??0,y=a.offsetY??0;
    // The host picture fills the browser, the audience fits a centered
    // portrait. Resizing to a different aspect changes their registration
    // even with the same horizontal slider. A resolution-only change does not.
    const aspect=(root.innerWidth||360)/(root.innerHeight||640);
    const pad=!!root.RVHostDance?.blocksHands?.(hero,t);
    const cut=rig.full!==undefined&&(rig.full!==full||rig.zoom!==zoom||rig.x!==x||rig.y!==y||rig.pad!==pad||rig.aspect!==aspect||
      rig.mode!==shot?.mode||rig.moving!==shot?.moving);
    rig.mode=shot?.mode;rig.moving=shot?.moving;
    rig.full=full;rig.zoom=zoom;rig.x=x;rig.y=y;rig.pad=pad;rig.aspect=aspect;
    if(cut)reframe();
    const pen=!!spells&&penDown();
    faceWait=spells?penFace:faceHold;
    const measured=spells?[]:null;nearly=tardy=null;
    // A named expression paints the face. It cannot supply a jaw sample,
    // guest grip or wrist. Require the live face and measured hands for
    // spells even while this expression is visible.
    const preset=!!(manual&&spells&&face&&live&&perf.face?.bs&&perf.face.ok!==false&&
      !perf.hands?.overFace&&root.VTLogic?.isCharacter?.(hero.id)&&root.VTLogic.validFace?.(hero.id,a.face));
    let presetPinch=false;
    let picture=null;
    const nearby=[];
    if(recent&&perf.body?.arms&&Number.isFinite(perf.body.at)&&Math.abs(perf.at-perf.body.at)<=maxAge&&t-capture(perf,perf.body.at,perfAt)<=maxAge){
      reason='hand';
      if(!pad&&!cut&&audience?.holding?.())picture=(key,last)=>heldPicture(hero,project,perf,perfAt,t,face,key,last);
      for(const arm of rig.arms){
        // A finger that draws past a guest does not reach for it.
        const n=a.mochiPickup===true&&!manual&&!pad&&!cut&&(!pen||nipping(perf.hands?.[arm.screen]))&&nearHand(hero,arm,project,perf,perfAt,t);
        if(n)nearby.push(n);
        const p=projectHand(hero,arm,project,perf,perfAt,t,full,a.mochiPickup===true&&!manual&&!pad&&!cut);
        if(p){
          poses.push(p.visual);
          if(p.touch&&!pad&&(!manual||preset)){
            if(!manual)touches.push(p.touch);
            else if(p.touch.pinch)presetPinch=true;
            if(measured&&!pen){const h=spellHand(hero,perf,p);if(h){if(spells.playing?.()){h.pin=p.touch.pin;h.tips=(arm.tips||[]).map(n=>n?stage(project(n)):null);h.arm=perf.body.arms[h.id].wrist;}measured.push(h);}}
          }
        }
        if(modeFor(a)==='flow')flowWrist(hero,arm,project,perf,perfAt,p?.visual,t);
      }
    }else{
      // After body loss, a newly pinched hand has to open again. Do not
      // treat an ordinary gap between two slow body checks as a new hand.
      if(!perf||recent&&!perf.body?.arms)readers.clear();
        else for(const [side,r] of readers)if(r.imageOnly){
          const h=perf.hands?.[side],view=perf.face;
          // Keep only an already validated phone contour waiting on
          // the same detector stamp. A miss, a cut or a new camera
          // interrupts the sequence. This branch emits no contact.
          if(manual||pad||cut||a.mochiPickup!==true||t-r.readAt>imageGap(r)||
             view?.viewKind!=='phone'||view.ok===false||view.viewRun!==r.viewRun||
             !h?.guest2d||h.whole!==false||h.ambiguous||h.at!==r.sample||
             observed(perf.hands)!==r.sample||perf.body?.arms?.[side]?.src!=='hand')
            readers.delete(side);
        }
      motion.clear();
      // The wave pad can paint Flow with no input camera. Project only
      // the two dressed wrists. No synthetic hand enters poses, touches,
      // tracking status, face gestures or Mochi. Each performance owns
      // separate strips so returning to a live hand never joins the paths.
      // With no performer driving the rig, use the actual avatar bone side.
      const cue=!perf&&modeFor(a)==='flow'&&root.RVHostDance?.silkCue?.(hero);
      if(cue){
        for(const arm of rig.arms){
          const wrist=project(arm.wrist),palm=project(arm.palm);
          if(!visible(wrist))continue;
          flow.push({id:'wave.'+cue+'.'+revision+'.'+arm.side,side:arm.side,screen:arm.screen,
            wrist,anchor:wrist,palm:visible(palm)?palm:null,sample:t,
            ageMs:0,confidence:1,fresh:true});
        }
      }
    }
    if(touches.length)reason='ready';
    const easy=nearby.length&&audience?.hostReach?.(selected,nearby,t*.001)===true;
    const handAt=recent ? observed(perf.hands) : null;
    const mark=Number.isFinite(handAt)&&t-capture(perf,handAt,perfAt)<=maxAge ? handAt : null;
    let contacts=touches;
    if(spells){
      const held=!!audience?.holding?.(),pinch=presetPinch||touches.some(h=>h.pinch);
      const seen=manual?preset:ellipse?.tracked||!!perf?.face&&perf.face.ok!==false&&t-capture(perf,perf.at,perfAt)<=spellAge;
      if(seen){trackAt=t;trackBy=manual;}
      // Only a face that is missing or late is remembered. One the tracker
      // refused, or a face the host has just taken over by hand, is not.
      const tracked=seen||!!perf&&perf.face?.ok!==false&&trackBy===manual&&!(manual&&perf.hands?.overFace)&&t-trackAt<faceWait;
      if(!pad&&!cut&&(!manual||preset)&&!spells.playing?.())for(const arm of rig.arms)if(!measured.some(h=>h.id===arm.screen)){
        const h=pen?penHand(hero,arm,project,perf,perfAt,t):lateHand(hero,arm,project,perf,perfAt,t);if(h)measured.push(h);
      }
      const lost=pinch||measured.some(h=>h.point)?'':whyNoHand(hero,perf,perfAt,t,project);
      // A whole answer that is too late is a missing hand, not a lost face.
      const why=held||easy?'covered':pad?'busy':cut||hero.presented!==true?'view':!perf?'late':!tracked&&live?'face':
        lost&&(lost==='edge'||!measured.length)?lost:measured.length||pinch||seen||!live?'':'face';
      const consumed=spellFrame(spells,a,t,perf,held||hero.presented!==true,tracked?measured:[],pinch,hero.hostShot?.penRoom===true,!tracked&&live,cut||pad||easy,why);
      // A stroke cannot double as a laser or swat. Keep the original grip
      // checks, face and exact projected pinch, including image-only pickup.
      if(consumed&&!held&&!easy)contacts=touches.filter(h=>h.pinch);
    }
    const next=audience?.hostFrame?.(selected,contacts,face,t*.001,mark,cut,picture);
    // Filter only the social glance. Never slow the actor's own eyelids,
    // speech or a gift response, and drift back on release instead of cutting.
    if(next?.look&&reaction?.look){
      const k=1-Math.exp(-elapsed/49);
      next.dx=reaction.dx+(next.dx-reaction.dx)*k;
      next.dy=reaction.dy+(next.dy-reaction.dy)*k;
    }else if(!next&&reaction?.look>.012){
      reaction.look*=Math.exp(-elapsed/72);return;
    }else if(!next&&Number.isFinite(reaction?.chewAt)){
      // The launch has already freed the hand and fixed the flight path.
      // Only the expression clock survives the release, never a hand lock.
      const m=root.MochiPerformance,age=t*.001-reaction.chewAt;
      if(age>=m.spitAt&&age<m.chewEnd)return;
    }
    reaction=next||null;
  }
  function paintedFace(hero,p,t){
    if(!enabled||hero!==character||!reaction||t-lastTick>maxAge)return p;
    const chew=Number.isFinite(reaction.chewAt)?
      root.MochiPerformance.chewing(t*.001-reaction.chewAt):null;
    if(chew){
      const live=1-Math.max(chew.active,chew.push);
      return {...p,mouthOpen:unit(p.mouthOpen*live+chew.jaw*1.32),
        mouthX:p.mouthX*live+.31*chew.side,mouthPress:p.mouthPress*live,
        mouthRound:unit(p.mouthRound*live+chew.push*.85),
        mouthWide:p.mouthWide*live+.28*chew.puff-.56*chew.push,
        mouthTeeth:unit(p.mouthTeeth*live+.52*chew.active)};
    }
    if(!reaction.look)return p;
    const k=reaction.look,smile=unit((.25-p.mouthOpen)*4)*reaction.smile*k;
    return {...p,gazeX:p.gazeX+(reaction.dx*.42-p.gazeX)*k,
      gazeY:p.gazeY+(-reaction.dy*.43-p.gazeY)*k,
      mouthCornerL:Math.max(p.mouthCornerL,smile),mouthCornerR:Math.max(p.mouthCornerR,smile)};
  }
  function expression(hero,bs,I,manual){
    const t=now();
    if(!enabled||!reaction||manual||hero!==character||t-lastTick>maxAge)return bs;
    const out=bs.slice(),q=reaction;
    const set=(key,amount)=>{const i=I[key];if(i!=null)out[i]=unit(Math.max(bs[i],amount));};
    if(q.chew){
      // The face draws before the next hand projection. Sample the current
      // instant so a slow frame never holds a full pucker past its release.
      const chew=Number.isFinite(q.chewAt)?root.MochiPerformance.chewing(t*.001-q.chewAt):q.chew;
      if(!chew.active&&!chew.push)return bs;
      const live=1-Math.max(chew.active,chew.push);
      out[I.jawOpen]=unit(bs[I.jawOpen]*live+chew.jaw);
      set('cheekPuff',chew.puff);set('mouthPucker',chew.push*.47);
      // Close on the low beat of the chomp. A tracked lip press cannot
      // lock the scripted jaw closed during the spit or stay after release.
      out[I.mouthClose]=Math.min(out[I.jawOpen],bs[I.mouthClose]*live+.085*chew.active*(1-chew.push));
      for(const k of [I.mouthPressLeft,I.mouthPressRight,I.mouthLowerDownLeft,I.mouthLowerDownRight,
                       I.mouthUpperUpLeft,I.mouthUpperUpRight,I.mouthFunnel])out[k]*=live;
    }else if(q.look){
      // Catch the guest's eye gently. Keep the host's own blinks and speech.
      const conflict=Math.max(bs[I.mouthFrownLeft],bs[I.mouthFrownRight],bs[I.mouthPucker],
        bs[I.mouthFunnel],bs[I.mouthPressLeft],bs[I.mouthPressRight]);
      const strength=q.look,smile=q.smile*strength*unit((.44-conflict)/.34);
      // Fade only the guest's added smile as the host parts their lips.
      const gap=unit(bs[I.jawOpen]-bs[I.mouthClose]);
      const mouthSmile=smile*(1-bs[I.jawOpen])*unit((.16-gap)/.13);
      const x=q.dx*.34,y=-q.dy*.43;
      for(const side of ['Left','Right']){
        const gaze=(pos,neg,value)=>{
          const a=I['eyeLook'+pos+side],b=I['eyeLook'+neg+side];
          const original=bs[a]-bs[b],k=.8*strength*unit(1-bs[I['eyeBlink'+side]]);
          const v=original+(value-original)*k;
          out[a]=unit(v);out[b]=unit(-v);
        };
        gaze('Out','In',side==='Left'?x:-x);
        gaze('Up','Down',y);
        set('mouthSmile'+side,mouthSmile);
        set('cheekSquint'+side,smile*.35);
      }
      set('browInnerUp',strength*q.brow);
    }
    return out;
  }
  function current(){return enabled&&ready&&now()-lastTick<=maxAge;}
  function visibleHands(includeGuests=false){
    if(!current())return [];
    const elapsed=Math.max(0,now()-lastTick);
    return poses.filter(p=>(includeGuests||!p.guestOnly)&&p.ageMs+elapsed<=maxAge).map(p=>({...p,ageMs:p.ageMs+elapsed}));
  }
  const busy=()=>!!(current()&&crowd()?.hostBusy?.(selected));
  root.RVHostGuests={accepts,configure,tick,expression,paintedFace,poses:()=>visibleHands(),busy,revision:()=>revision,
    classicLandmarks(hero){
      if(!current()||hero!==character||!rig?.painted||selected!==hero.id)return null;
      const arms=new Map();
      for(const a of rig.arms)if(a.joints.length===21&&a.joints.every(Boolean))arms.set(a.screen,a.joints);
      return {arms,mouth:rig.lips};
    },
    wrists:()=>current()?flow:[],
    face:()=>current()&&ellipse?{...ellipse}:null,
    status(){const visible=visibleHands(true),tracking=visible.some(h=>!h.ambiguous);
      const inFrame=visible.reduce((n,h)=>n+(!h.ambiguous&&h.inPicture?1:0),0);
      return {on:enabled,ready:current(),tracking,inFrame,busy:busy(),
        reason:!enabled?'off':!current()&&reason!=='joints'?'model':reason==='ready'&&!tracking?'hand':reason};}};
})(window);
