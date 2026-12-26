// 2.8 / Fire for hosts 07 and 15. The controls use measured palm normals,
// curls and arm depth. The light uses the actual animated joints in view.
// No body solve, no cue. Nothing here opens a camera or starts a timer.
(function(root){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),unit=x=>clamp(x,0,1);
  const mix=(a,b,k)=>a+(b-a)*k;
  const point=p=>!!p&&Number.isFinite(p[0]+p[1])&&p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1;
  let rig=null,canvas=null,renderer=null,target=null,failed=false,lost=false;
  let failures=0,retryAt=0;   // 3.1 bounded retry
  let at=-Infinity,beatAt=-Infinity,lastBeat=0,latest=-Infinity,awake=false;
  const samples=new Map();
  let phase='disabled',charge=0,counted=0;
  function hide(){if(canvas&&canvas.style.display!=='none')canvas.style.display='none';}
  function clear(){
    if(awake)renderer?.reset();
    phase='disabled';charge=counted=0;
    awake=false;hide();samples.clear();lastBeat=0;at=beatAt=latest=-Infinity;
  }
  function dispose(){
    clear();rig=null;
    const old=canvas;
    canvas=renderer=target=null;failed=lost=false;failures=0;retryAt=0;
    if(old)old.remove();
  }
  function bind(hero,scene,B){
    if(rig&&rig.hero===hero&&rig.scene===scene)return true;
    clear();rig=null;
    if(!hero?.spec?.faceit&&['ryo','melanie'].includes(hero?.id)&&hero.hands3d&&hero.body&&scene&&B){
      const points=root.RVHostGuests?.classicLandmarks?.(hero);
      if(!points?.arms?.size)return false;
      rig={hero,scene,B,identity:B.Matrix.Identity(),...points};
      return true;
    }
    if(!hero?.spec?.faceit||!['cat07','hatter15'].includes(hero.id)||!hero.hands3d||!hero.body||!scene||!B)return false;
    const arms=new Map();
    for(const side of ['l','r']){
      const wrist=hero.body.hands?.[side]?.node;
      if(!wrist)continue;
      const suffix=wrist.name==='LeftHand'?'.L':'.R';
      const joint=name=>{
        const n=hero.node(name);return n?.isDescendantOf(wrist)?n:null;
      };
      const joints=[wrist];
      for(const finger of ['Thumb','Index','Middle','Ring','Pinky']){
        const base=wrist.name+finger,distal=joint(base+'3');
        // When there is no end marker, the last rigged joint is the anchor.
        // Never invent a finger beyond the visible mesh.
        joints.push(joint(base+'1'),joint(base+'2'),distal,
          joint('RV_'+finger+'Tip'+suffix)||joint(base+'4')||distal);
      }
      if(joints.every(Boolean))arms.set(side,joints);
    }
    if(!arms.size)return false;
    const marker=hero.node('RV_Mouth'),head=hero.node('Head');
    rig={hero,scene,B,arms,identity:B.Matrix.Identity(),
      mouth:marker&&head&&marker.isDescendantOf(head)?marker:null};
    return true;
  }
  function mount(){
    if(!rig||failed||lost||!root.document?.body||!root.VTMaskGL?.create||!root.VTHandPowersFx?.nativeFire)return false;
    if(!canvas){
      const engine=rig.scene.getEngine(),w=engine.getRenderWidth(),h=engine.getRenderHeight();
      if(!(w>0&&h>0))return false;
      const scale=Math.min(1,1380/Math.max(w,h),Math.sqrt(945000/(w*h)));
      const layer=canvas=root.document.createElement('canvas');
      layer.width=Math.max(2,Math.round(w*scale));layer.height=Math.max(2,Math.round(h*scale));
      layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:2';
      layer.setAttribute('aria-hidden','true');
      layer.addEventListener('webglcontextlost',event=>{
        if(layer!==canvas)return;
        event.preventDefault();lost=true;hide();awake=false;renderer=target=null;clear();
      });
      layer.addEventListener('webglcontextrestored',()=>{if(layer===canvas)lost=failed=false;});
      root.document.body.appendChild(layer);
    }
    target=root.VTMaskGL.create(canvas,{alpha:true,msaa:1});
    target.handPowerTier='med';
    renderer=root.VTHandPowersFx.nativeFire(target);
    return true;
  }
  function projectAt(){
    const {scene,B,identity}=rig,matrix=scene.getTransformMatrix(),v=scene.activeCamera.viewport;
    const viewport={x:v.x,y:1-v.y-v.height,width:v.width,height:v.height};
    return n=>{
      if(!n)return null;
      n.computeWorldMatrix();
      const p=B.Vector3.Project(n.getAbsolutePosition(),identity,matrix,viewport);
      return Number.isFinite(p.x+p.y+p.z)&&p.z>=0&&p.z<=1?[p.x,p.y]:null;
    };
  }
  function mouthOf(perf,project,A){
    if(!rig.mouth||perf?.hands?.overFace||!perf?.face||perf.face.ok===false)return null;
    const pucker=perf.face.bs?.mouthPucker,jaw=perf.face.bs?.jawOpen,seq=perf.seq??perf.at;
    if(![pucker,jaw,seq].every(Number.isFinite)||pucker<0||pucker>1||jaw<0||jaw>1)return null;
    const p=project(rig.mouth);
    return point(p)?{x:p[0],y:p[1],aspect:A,pucker,jaw,seq}:null;
  }
  function handOf(p,perf,project,A,t){
    const s=p.screen,nodes=rig.arms.get(s),raw=perf?.hands?.[s],arm=perf?.body?.arms?.[s];
    const stamp=raw?.at??perf?.hands?.at,z=arm?.wrist?.[2],up=raw?.palm?.[1];
    let q=samples.get(s);
    const repeat=stamp===latest,ambiguous=!!(raw?.ambiguous||p.ambiguous);
    // Between desktop captures the phone can deliver several faces. Only
    // an already accepted hand can remain on screen past first admission.
    // A later empty detection, an ambiguous change or a cut ends that wait.
    if(!nodes||!raw?.whole||arm?.src!=='hand'||!p.fresh||!Number.isFinite(p.ageMs)||!(p.confidence>=.62)||
        stamp<latest||p.ageMs>(repeat?225:166)||
        (repeat&&(!q||q.sample!==stamp||q.control.ambiguous!==ambiguous||t-q.at>.20))||
        (Object.hasOwn(perf.hands,'observedAt')&&perf.hands.observedAt!==stamp)||
        ![z,stamp,up].every(Number.isFinite)||stamp!==p.sample||!Number.isFinite(perf.at)||Math.abs(perf.at-stamp)>200||
        !raw.curl||raw.curl.length!==5||!raw.curl.every(Number.isFinite)||!Number.isFinite(raw.gap))return null;
    const now=p.palm;
    if(!point(p.wrist)||!point(now)||!point(p.index)||!point(p.thumb))return null;
    const real=new Float32Array(42);
    for(let i=0;i<21;i++){
      const xy=i===0?p.wrist:i===4?p.thumb:i===8?p.index:nodes[i]===nodes[i-1]?null:project(nodes[i]);
      if(!xy&&nodes[i]===nodes[i-1]){real[2*i]=real[2*i-2];real[2*i+1]=real[2*i-1];continue;}
      // The detector must still see a complete hand, and the projected
      // wrist, palm, thumb and index stay on screen. A distal joint of the
      // decorative outer fingers can graze the avatar crop during a lift.
      if(!point(xy)){
        const edge=i>=11&&((i%4)===3||(i%4)===0);
        if(!edge||!xy||!Number.isFinite(xy[0]+xy[1])||
           xy[0]<-.04||xy[0]>1.04||xy[1]<-.04||xy[1]>1.04)return null;
      }
      real[i*2]=(2*xy[0]-1)*A;real[i*2+1]=1-2*xy[1];
    }
    const length=(i,j)=>Math.hypot(real[i*2]-real[j*2],real[i*2+1]-real[j*2+1]);
    const L=length(0,9);
    const id=s==='l'?1:2,side=s==='l'?-1:1;
    if(!q||q.sample!==stamp){
      const x=now[0],y=now[1],delta=q?(stamp-q.sample)*.001:0;
      // Uncertain identity still gives a pair distance at contact. Never
      // carry per-side speeds through a crossing or use one for a push.
      const prev=q?.control,continued=prev&&!ambiguous&&!prev.ambiguous&&delta>=.008&&delta<=.18&&t-q.at<.205;
      const ease=1-Math.exp(-delta*18);
      const vx=continued?mix(prev.vx,clamp((x-prev.x)/delta,-5,5),ease):0;
      const vy=continued?mix(prev.vy,clamp((y-prev.y)/delta,-4,4),ease):0;
      const forward=continued?mix(prev.forward,clamp((z-prev.depth)/delta,-5,5),ease):0;
      const straight=Array.from(raw.curl).slice(1).map(c=>1-unit(c));
      const palmup=up>.43&&Math.min(...straight)>.59&&raw.gap>.42;
      const pose=raw.pose==='fist'?'fist':p.pinching?'pinch':palmup?'palmup':raw.pose||'relaxed';
      const size=clamp(.28125*(L+length(0,5)+length(0,17)+length(5,17)),.055,.34);
      // Wrist movement in shoulder widths comes from the tracker. A moving
      // virtual camera, the avatar settling into pose or a change in zoom
      // must not substitute for the host's lift, clap or gather.
      const mx=arm.wrist[0]+(arm.shoulder?.[0]??side*.5),my=arm.wrist[1]+(arm.shoulder?.[1]??0);
      if(!Number.isFinite(mx+my))return null;
      const control={id,side,x,y,mx,my,vx,vy,size,depth:z,forward,rate:0,ambiguous,
        k:1,on:true,whole:true,seen:true,held:false,moving:false,pose,
        f:{up,straight,gap:raw.gap},score:p.confidence};
      const view=perf.face,phone=!!(rig.hero.spec.faceit&&view?.viewKind==='phone'&&view.ok!==false&&
        !ambiguous&&raw.conf>=.62&&raw.at===stamp&&perf.hands.observedAt===stamp&&arm.conf>=.62&&stamp===perf.body?.at&&
        Number.isFinite(perf.sent)&&perf.sent>=stamp&&perf.sent-stamp<=166);
      const onTime=phone&&q?.phone&&q.run===view.viewRun&&q.mirror===view.mirror&&
        delta>=.11&&delta<=.255&&t-q.at<=.275&&Math.abs(t-q.at-delta)<.075;
      q={at:t,sample:stamp,control,phone,run:view?.viewRun,mirror:view?.mirror,age:p.ageMs,
        slow:onTime?Math.min(2,q.slow+1):0};
      samples.set(s,q);
    }
    const h=q.control,dx=real[16]-real[10],dy=real[17]-real[11],n=Math.hypot(dx,dy)||1;
    return {control:h,rendered:{id,side,k:1,on:true,held:false,moving:false,pts:real,L,
      x:(2*now[0]-1)*A,y:1-2*now[1],vx:h.vx*2*A,vy:-2*h.vy,pose:h.pose,
      size:h.size*2,wrist:[real[0],real[1]],dir:[dx/n,dy/n]}};
  }

  // A queued face can reference the last accepted hand after its picture
  // expires. Only a display tick awaiting that same exposure can pause a
  // charge. A new hand check, camera cut or lost point ends this wait.
  function betweenPhoneChecks(perf,t,project){
    const view=perf?.face;
    if(!samples.size||!rig.hero.spec.faceit||view?.viewKind!=='phone'||view.ok===false||
       perf.hands?.observedAt!==latest||perf.body?.at!==latest)return false;
    for(const [s,q] of samples){
      const h=perf.hands[s],arm=perf.body?.arms?.[s],elapsed=t-q.at;
      if(!q.phone||q.sample!==latest||q.run!==view.viewRun||q.mirror!==view.mirror||
          !(elapsed>=0&&elapsed<=.255&&elapsed*1000+q.age>225)||
          h?.at!==latest||!h.whole||h.ambiguous||!(h.conf>=.62)||
          arm?.src!=='hand'||!(arm.conf>=.62))return false;
      const joints=rig.arms.get(s);
      if(![0,4,5,8,9].every(i=>point(project(joints[i]))))return false;
    }
    return true;
  }
  function frame(input){
    const {mode,t,dt,perf,face,hands,busy}=input||{};
    if(failed&&!lost&&failures<=3&&Number.isFinite(t)&&(t>=retryAt||t<retryAt-8))failed=false;
    if(!rig||(mode!=='fire'&&mode!=='space')||busy||failed||lost||!Number.isFinite(t)||!Array.isArray(hands)||
      !rig.scene.activeCamera||!face||!Number.isFinite(face.x+face.y+face.rx+face.ry)||
      !(face.rx>0&&face.ry>0)||(mode!=='space'&&hands.some(h=>h.pinching))){
      clear();
      if(mode==='fire'||mode==='space')phase=!rig||failed||lost?'unavailable':'blocked';
      return false;
    }
    const prior=samples.get('l')||samples.get('r'),view=perf?.face;
    if(t<at||t-at>.27||prior?.phone&&(view?.viewKind!=='phone'||view.ok===false||
       view.viewRun!==prior.run||view.mirror!==prior.mirror))clear();
    phase='ready';charge=counted=0;
    if(input.reframed){
      // Start both velocities and measured dwell in the new projection.
      // A film cut cannot raise a palm, bring hands together or push.
      // Retain the watermark so the pre-cut exposure cannot seed a gesture.
      samples.clear();
      renderer?.resetMeasurements();
    }
    if(!hands.length&&!renderer?.alive()&&!samples.size){hide();return false;}
    try{
      if(!renderer&&!mount()){phase='unavailable';return false;}
      const A=target.W/target.H,project=projectAt(),display=[],control=[];
      const count=samples.size;
      for(const h of hands){
        const pair=handOf(h,perf,project,A,t);
        if(!pair)continue;
        display.push(pair.rendered);control.push(pair.control);
      }
      // Repaint the previous state only. No visible hand, velocity,
      // mouth evidence or new exposure is supplied in the gap.
      const waiting=!hands.length&&!input.reframed&&betweenPhoneChecks(perf,t,project);
      if(waiting)for(const q of samples.values())control.push(q.control);
      else for(const [s] of samples)if(!control.some(h=>h.id===(s==='l'?1:2)))samples.delete(s);
      // A hand exposure has one timestamp, independent of display order
      // and the phone's face cadence. Losing a side while reprojecting
      // cannot turn an existing pair into a newly observed single hand.
      const left=samples.get('l'),right=samples.get('r'),stamp=left?.sample??right?.sample;
      const repeated=stamp===latest;
      if((left&&right&&left.sample!==right.sample)||(repeated&&samples.size!==count)){
        samples.clear();control.length=display.length=0;
      }
      const observed=perf?.hands?.observedAt;
      if(Number.isFinite(observed))latest=Math.max(latest,observed);
      if(Number.isFinite(stamp))latest=Math.max(latest,stamp,right?.sample??stamp);
      const kick=unit(+input.beat||0),accent=kick>.37&&lastBeat<.34&&t-beatAt>.2;
      if(accent)beatAt=t;
      lastBeat=kick;
      const au={bass:unit(+input.bass||0),level:unit(+input.level||0),kick,
        high:unit(+input.drop||0),mid:0,kickNow:accent?kick:0,hitNow:input.peak?1:0};
      const F={mode,t,dt:clamp(Number.isFinite(dt)?dt:t-at,0,.055),A,au,
        snap:{projected:true,t:Number.isFinite(latest)?latest*.001:t,repeated:repeated&&control.length>0,
          sparsePhone:!!samples.size&&(!left||left.slow>=2)&&(!right||right.slow>=2),aspect:A,hands:control,events:[]},hands:display,
        face:{x:(2*face.x-1)*A,y:1-2*face.y,w:2*A*face.rx/.62,height:2*face.ry/.61},
        mouth:!repeated&&display.length&&face.tracked!==false?mouthOf(perf,project,A):null,
        map:{asp:A,s:2,sign:1,x:u=>2*u-A,y:v=>1-2*v}};
      awake=true;at=t;
      const visible=renderer.render(F),status=renderer.status?.();
      counted=display.length;phase=status?.phase||'ready';charge=status?.charge||0;
      if(visible)canvas.style.display='block';else hide();
      if(failures&&t-retryAt>10)failures=0;
      return visible;
    }catch(_){
      failures++;retryAt=t+4;
      failed=true;hide();awake=false;renderer=target=null;clear();return false;
    }
  }
  root.RVHeroFire={bind,frame,clear,dispose,get canvas(){return canvas;},
    reservesKiss:()=>awake&&!!renderer?.reservesKiss?.(),
    status:()=>({bound:!!rig,failed:failed||lost,active:canvas?.style.display==='block',
      phase:failed||lost?'unavailable':phase,charge,hands:counted})};
})(window);
