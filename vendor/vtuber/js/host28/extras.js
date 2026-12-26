// Private host stage. Keep the optional costume gag, physical controls, music
// and deliberate hand powers separate from the live gift event dispatcher.
((G)=>{
'use strict';
const rigs=new WeakMap(), cap=x=>Number.isFinite(+x)?Math.min(1,Math.max(0,+x)):0;
const fade=x=>{x=cap(x);return x*x*(3-2*x);},clock=()=>performance.now()*.001;
const ease=(x,y,dt,tau)=>x+(y-x)*(-Math.expm1(-dt/tau));
let id='',props={},active=null,fit=null,enabled=false,show=true,mode='off';
let paper=null,ctx=null,fxFailed=false,wasRibbon=false,phosphor=null;
// One shared time sample for the physical costume, attached guests and overlay.
const cues={valid:false};
let projection=null;
const burst=G.RVGiftMotion.fresh();
const released=new WeakMap();
let drape=null;
const quietAir=G.matchMedia?.('(prefers-reduced-motion: reduce)');
const recoilRigs=new WeakMap();
// The incoming Chest and Neck are freshly posed on every avatar tick.
// Turn through the parent basis in the same model space as the tracked
// head. The hips, soles, gaze target, face channels and camera stay live.
function recoilRig(hero,B){
  const chest=hero.node('Chest'),neck=hero.node('Neck');
  if(!hero.root||!chest?.rotationQuaternion||!neck?.rotationQuaternion)return null;
  const inv=B.Matrix.Identity(),p=B.Matrix.Identity(),m=B.Matrix.Identity(),l=B.Matrix.Identity(),d=B.Matrix.Identity();
  const s=B.Vector3.Zero(),v=B.Vector3.Zero(),q=B.Quaternion.Identity();
  function pitch(node,angle){
    if(Math.abs(angle)<.0005)return;
    node.parent.computeWorldMatrix(true).multiplyToRef(inv,p);
    p.decompose(s,q,v);B.Matrix.FromQuaternionToRef(q,p);
    B.Matrix.FromQuaternionToRef(node.rotationQuaternion,l);
    B.Quaternion.RotationAxisToRef(B.Axis.X,-angle*Math.PI/180,q);
    B.Matrix.FromQuaternionToRef(q,d);
    l.multiplyToRef(p,m);m.multiplyToRef(d,l);
    p.invertToRef(m);l.multiplyToRef(m,d);
    B.Quaternion.FromRotationMatrixToRef(d,node.rotationQuaternion);
    node.markAsDirty?.('rotationQuaternion');
  }
  return (age,weight)=>{
    const curve=G.RVGiftMotion.recoil,k=curve(age)*weight;
    hero.root.computeWorldMatrix(true).invertToRef(inv);
    pitch(chest,k);
    // The head lags the shoulders briefly, then follows through.
    pitch(neck,-.57*k+.41*weight*curve(age-.056));
  };
}
// The paired fitting has a separate, disposable costume pose. Its score is
// the camera study in work/portraits/rose-score.cjs, never a list of gifts.
const fitting=G.location?.host==='127.0.0.1:18791'&&G.location.pathname==='/avatar.html'&&
  /^\?oneclick=1&run=[a-f0-9]{64}$/.test(G.location.search)&&G.VTBoot?.ONECLICK&&!G.VTBoot.MANUAL;
const score=[.52,1.11,1.43,1.69,1.87,2.09,2.31,2.78,3.04,3.26,3.86,4.03,4.25,4.45,4.63,4.91,5.19,5.43,5.78,6.08];
let preview=null,lastCommand=0;
function stopCostumePreview(){
  if(!preview)return false;
  preview=null;
  hide();
  fit?.pose(0,cues.lift||0,cues.signal||0);
  return true;
}
function previewCostume(msg,hero){
  if(!fitting||msg?.action!=='fitting-costume'||typeof msg.on!=='boolean'||msg.character!==id||
     !Number.isSafeInteger(msg.at)||msg.at<=lastCommand||Math.abs(Date.now()-msg.at)>1800)return false;
  lastCommand=msg.at;
  if(!msg.on)return stopCostumePreview();
  if(preview||!enabled||!fit?.ready||!hero?.presented||hero!==active||hero.id!==id||G.document.hidden)return false;
  const start=clock();
  preview={start,last:start,expires:Date.now()+9000,frame:0,units:0,body:G.RVGiftMotion.fresh()};
  return true;
}
function currentPreview(t){
  // A suspended window or sleeping computer must not replay the finale.
  if(preview&&(!enabled||!fit?.ready||t<preview.last||t-preview.last>1||t-preview.start>=9||
     Date.now()>=preview.expires||G.document.hidden))stopCostumePreview();
  return preview;
}
function sampleCostume(t){
  const p=currentPreview(t);
  if(!p)return burst;
  p.last=t;
  // Match the film's 48 Hz oscillator even on a slower portrait. No timers.
  const body=p.body,last=Math.floor((t-p.start)*48);
  for(;p.frame<=last;p.frame++){
    const age=p.frame/48;
    while(p.units<score.length&&age>=score[p.units]){p.units++;body.queued++;}
    G.RVGiftMotion.tick(body,1/48,p.start+age,true);
  }
  if(Number.isFinite(body.t)&&t-body.t>=1.82){stopCostumePreview();return burst;}
  return body;
}
if(fitting){
  G.addEventListener('pagehide',stopCostumePreview);
  G.document.addEventListener('visibilitychange',()=>{if(G.document.hidden)stopCostumePreview();});
}
const track={interval:1/30,playing:false,at:-Infinity,began:-Infinity,fast:0,slow:0,kick:0,beat:0,level:0,
  rise:-Infinity,hit:-Infinity,armed:false,marked:false,signal:0,samples:new Float32Array(91)};
function hide(){if(paper)paper.style.display='none';}
function resetBurst(){
  stopCostumePreview();
  Object.assign(burst,G.RVGiftMotion.fresh());
}
function resetAudio(){
  phosphor?.hide();
  Object.assign(track,{interval:1/30,playing:false,at:-Infinity,began:-Infinity,fast:0,slow:0,kick:0,beat:0,level:0,
    rise:-Infinity,hit:-Infinity,armed:false,marked:false,signal:0});track.samples.fill(0);
}
function clearSilk(){
  if(wasRibbon)G.RVWristSilk?.clear('hero');
  wasRibbon=false;
}
function reset(){
  cues.valid=false;cues.lift=0;cues.host=null;projection=null;drape=null;
  if(active)active.songSpace=0;
  resetBurst();resetAudio();hide();clearSilk();G.RVHeroFire?.clear();G.RVHostKiss?.clear();
  fit?.pose(0,0,0);
}
function close(){
  reset();
  phosphor?.dispose();phosphor=null;
  if(active)G.RVHeroFire?.dispose();
  G.RVHostKiss?.dispose();
  if(active?.id==='cat07')G.RVSignature07?.dispose();
  active=null;fit=null;fxFailed=false;
}
function bind(hero,scene,B){
  if(!rigs.has(hero))rigs.set(hero,G.RVHostFitted.bind(hero,B));
}
const classic=id=>id==='ryo'||id==='melanie';
function configure(a){
  const next=a?.on&&!a.mask&&['cat07','hatter15','ryo','melanie'].includes(a.character)?a.character:'';
  if(next!==id){close();id=next;}
  props=a||{};
  enabled=!!id&&!classic(id)&&(id==='cat07'?props.burst07:props.burst15)===true;
  if(!enabled)resetBurst();
  else G.RVHostLayers?.warmAir?.();
  const follow=!!id&&props.signature!==false;
  if(show!==follow){show=follow;resetAudio();}
  mode=props.guestHands&&['flow','fire','space'].includes(props.hostHandMode)?props.hostHandMode:'off';
  if(mode!=='flow')clearSilk();
  if(mode!=='fire'&&mode!=='space')G.RVHeroFire?.clear();
  fit?.configure(props);
}
function gift(value){
  // Count the cumulative-delta units supplied by LIVE Link exactly once.
  // A single scalar avoids one pending task per Rose even on a long streak.
  if(!enabled||!id||fit?.ready===false)return;
  const n=Math.floor(Number(value));if(!Number.isSafeInteger(n)||n<1)return;
  burst.queued=Math.min(Number.MAX_SAFE_INTEGER,burst.queued+n);
}
function swell(dt,t){
  if(!enabled||!fit.ready)return 0;
  return G.RVGiftMotion.tick(burst,dt,t,true);
}
function song(on){
  if(!on&&track.playing)resetAudio();
  if(on&&!track.playing&&id&&show){track.began=clock();track.playing=true;}
}
function music(f,playing){
  if(!id||!show||!f)return;
  song(!!playing);
  if(!track.playing)return;
  const t=clock(),m=track,last=m.at,dt=Math.min(.1,Math.max(.001,t-last));
  const bass=cap(f.bass),level=cap(f.level),beat=cap(f.beat),k=cap(f.kick),hit=cap(f.hit);
  const power=cap(.43*bass+.42*level+.15*Math.max(k,beat));
  if(t-last>.55){m.fast=m.slow=power;m.began=t;m.rise=-Infinity;m.armed=m.marked=false;m.samples.fill(0);}
  // Interpolate the history strip between audio packets. Never block or
  // delay the expression loop to wait for a second packet.
  m.interval=t-last>.55?1/30:ease(m.interval||dt,Math.max(1/120,dt),dt,.19);
  m.at=t;m.level=level;m.beat=beat;m.kick=Math.max(k,hit);
  m.fast=ease(m.fast,power,dt,.083);m.slow=ease(m.slow,power,dt,1.48);
  const d=m.fast-m.slow;
  if(d<.043)m.armed=true;
  if(d>.088&&power>.34&&m.armed&&m.rise<0)m.rise=t;
  if(d<.04||t-m.rise>.6)m.rise=-Infinity;
  // Contrast and a transient must coincide. Sustained loud sections, voice,
  // new connections and a stopped song cannot keep retriggering the hat.
  if(m.armed&&t-m.began>1.6&&t-m.hit>7.8&&m.rise>=0&&t-m.rise>.048&&
     d>.102&&level>.21&&bass>.27&&Math.max(k,hit,beat)>.48){
    m.hit=t;m.armed=false;m.marked=true;m.rise=-Infinity;
  }
  const s=m.samples;
  s.copyWithin(0,1);
  s[90]=Math.max(-1,Math.min(1,(power-m.slow)*2.35+(cap(f.high)-cap(f.mid))*.72+.23*(k-hit)));
}
function layer(scene){
  const engine=scene.getEngine(),w=engine.getRenderWidth(),h=engine.getRenderHeight();
  if(!w||!h)return false;
  if(!paper){
    paper=document.createElement('canvas');paper.setAttribute('aria-hidden','true');
    paper.style.cssText='display:none;position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    ctx=paper.getContext('2d',{alpha:true});document.body.appendChild(paper);
  }
  if(!ctx)return false;
  const k=Math.min(1,720/w,1280/h),fw=Math.round(w*k),fh=Math.round(h*k);
  if(paper.width!==fw||paper.height!==fh){paper.width=fw;paper.height=fh;}
  ctx.clearRect(0,0,fw,fh);
  return true;
}
// Resolve the geometry before the camera, spring chains and guest handoff.
function prepare(hero,scene,B,seconds,danceWeight=0){
  cues.valid=false;
  if(hero?.id!==id||!id){if(active)close();return;}
  if(classic(id)){
    // The painted hosts have no fitted costume. Their pose adapter runs
    // first so both Fire and Flow use the joints in this camera frame.
    if(!hero.presented||mode==='off'){clearSilk();G.RVHeroFire?.clear();return;}
    if(active&&active!==hero)close();
    active=hero;
    if((mode==='fire'||mode==='space')&&!G.RVHeroFire?.bind(hero,scene,B))return;
    const t=clock(),music=show&&track.playing&&t-track.at<.45;
    Object.assign(cues,{host:hero,t,dt:Math.max(0,Math.min(.1,seconds||0)),
      valid:true,level:music?track.level:0,beat:music?track.beat:0,bass:music?track.fast:0,drop:0,peak:false});
    return;
  }
  if(active!==hero){
    if(active)close();
    bind(hero,scene,B);fit=rigs.get(hero);active=hero;
    fit.configure(props);
    if(id==='hatter15')phosphor=G.RVHostLayers?.scope?.(hero,scene,B)||null;
    G.RVHeroFire?.bind(hero,scene,B);
    G.RVHostKiss?.bind(hero,scene,B);
    if(!fit.ready)resetBurst();
    if(id==='cat07')try{G.RVSignature07?.bind(hero,scene,B);}catch(_){fxFailed=true;}
  }
  const t=clock(),dt=Number.isFinite(seconds)?Math.max(0,Math.min(.1,seconds)):0,m=track;
  // The silent fitting card never writes the song clock or beat detector.
  const card=show&&G.RVStudioCue?.current(hero);
  const music=!!card||show&&m.playing&&t-m.at<.45;
  const motion=preview?sampleCostume(t):burst;
  const sw=motion===burst?swell(dt,t):motion.shape,age=card?card.age:t-m.hit;
  const peak=card?card.peak:music&&m.marked&&age<.18;m.marked=false;
  // Keep the peak clean and allow the ears to settle if the song cuts early.
  const drop=music?fade(age/.275)*(1-fade((age-.79)/.99)):0;
  if(id==='hatter15'){
    // Ease out once on a song, never once per beat. This precedes eligibility
    // for a drop by 1.6s and holds through brief gaps in spectrum packets.
    const wide=!!card||show&&m.playing&&t-m.at<1.1;
    hero.songSpace=ease(hero.songSpace||0,wide?1:0,dt,wide ? .34 : .51);
  }
  m.signal=ease(m.signal,card?card.signal:music?cap(m.fast*1.15+m.beat*.16):0,dt,.094);
  const signal=show&&m.signal>.005?m.signal:0;
  const level=card?card.venue.level:music?m.level:0,beat=card?card.venue.kick:music?m.beat:0;
  const bass=card?card.venue.bass:music?m.fast:0;
  const target=music?drop:Math.max(0,(cues.lift||0)-dt*2.45);
  cues.lift=active===cues.host?target:drop;
  const cloth=Math.min(1,sw*9);

  // Sample between the captured dance and the gift recoil, in the character's
  // own frame. Camera zoom, performer placement and idle drift must not feed back.
  let floatY=0,floatX=0;
  if(id==='cat07'||(id==='hatter15'&&enabled&&cloth>0)){
    if(!drape)drape={state:G.RVGiftMotion.hem(),chest:hero.node('Chest'),point:B.Vector3.Zero(),relative:B.Matrix.Identity(),inv:B.Matrix.Identity()};
    const rig=drape;
    let x,y;
    if(danceWeight>.001&&rig.chest&&hero.root&&!quietAir?.matches){
      hero.root.computeWorldMatrix(true).invertToRef(rig.inv);
      rig.chest.computeWorldMatrix(true).multiplyToRef(rig.inv,rig.relative);
      // Follow the bodice just forward of the sternum, including chest turns.
      B.Vector3.TransformCoordinatesFromFloatsToRef(0,.067,-.085,rig.relative,rig.point);
      x=rig.point.x;y=rig.point.y;
    }
    const f=G.RVGiftMotion.inertia(rig.state,dt,x,y,danceWeight,!!quietAir?.matches);
    const amplitude=id==='hatter15'?cloth:1;
    floatY=f.up*amplitude;floatX=f.side*amplitude;
  }
  const bounce=quietAir?.matches?0:cloth*motion.lift;
  const lean=quietAir?.matches?0:cloth*motion.lean;
  fit.pose(sw,cues.lift,signal,bounce+(1-Math.abs(bounce))*floatY,lean+(1-Math.abs(lean))*floatX);
  const air=enabled&&fit.ready?G.RVGiftMotion.airAge(motion,t):-Infinity;
  cues.air=air;
  // Follow the single poise-to-settle edge, even if a frame was missed.
  // Switching hosts, cancelling the preview, or clearing counters never fires it.
  if(air>=0&&air<.15&&released.get(motion)!==motion.t){
    released.set(motion,motion.t);
    G.RVPortraitMonitor?.burst?.(id);
  }
  if(air>=-.32&&air<1.64&&!quietAir?.matches){
    if(!recoilRigs.has(hero))recoilRigs.set(hero,recoilRig(hero,B));
    const busy=G.RVHostGuests?.busy?.()||G.RVHostDance?.status?.()?.handsBlocked;
    recoilRigs.get(hero)?.(air,busy?.25:1);
  }
  if(phosphor)phosphor.frame(signal,card?card.samples:m.samples,card?card.frac:cap((t-m.at)/(m.interval||1/30)));
  Object.assign(cues,{host:hero,t,dt,music,level,beat,bass,drop,peak,signal,valid:true});
}
function tick(hero,scene,B,perf){
  if(!cues.valid||cues.host!==hero||active!==hero)return;
  cues.valid=false;
  const {t,dt,level,beat,bass,drop,peak,signal}=cues;
  const pose=G.RVHostGuests,pair=pose?.poses()||[],face=pose?.face()||null,busy=!!pose?.busy();
  const revision=pose?.revision?.()??0,reframed=revision!==projection;
  projection=revision;
  const hands=pair.some(h=>h.ambiguous)?pair.filter(h=>!h.ambiguous):pair;
  // Pause only the hand effects. Preserve the selected mode, face cues,
  // body tracking and the guest handoff while a timed spell owns the hands.
  // The older Fire (palm flames, thrown fireballs, the finger butterfly) stays
  // silent for as long as drawn spells are on, not only while one is held.
  const current=G.RVHandSpells?.enabled?.()===true&&(mode==='fire'||G.RVHandSpells.owns?.())?'off':mode;
  // Ribbons are a spell of their own now (v9/spell-ribbons.js). Finger magic
  // only wears the old wrist silk on a page without that spell.
  if(current==='flow'&&!busy&&!G.RVSpellRibbons){
    G.RVWristSilk?.frame({source:'hero',t,hands:pose?.wrists?.()||hands,face,beat,level,ribbon:props.ribbon});wasRibbon=true;
  }else clearSilk();
  if(id==='cat07'&&!fxFailed)try{
    G.RVSignature07?.frame({t,dt,hands,face,busy,level,beat,drop,peak,reframed,mode:show?current:'off'});
  }catch(_){fxFailed=true;G.RVSignature07?.dispose();}
  G.RVHeroFire?.frame({t,dt,hands:pair,face,busy:busy||!!G.RVSignature07?.status?.().wings,level,beat,bass,drop,peak,mode:current,perf,reframed});
  if(classic(id))return;
  // Lose the unfinished pucker, never a heart already in flight.
  G.RVHostKiss?.frame({t,mode:show?mode:'off',busy,hands:reframed?[]:hands,
    perf:!reframed&&face?.tracked?perf:null,mirror:!!props.mirror});
  const showHat=id==='hatter15'&&drop>.004;
  const air=enabled&&fit.ready&&cues.air>=-.32&&cues.air<1.8;
  if(!(showHat||air)||!G.RVHostLayers||!layer(scene)){hide();return;}
  const a=fit.anchors(scene,paper.width,paper.height);
  if(!a){hide();return;}
  if(showHat)G.RVHostLayers.paint(ctx,t,a,a.size/156,a.tilt,signal,drop);
  if(air&&a.gift)G.RVHostLayers.burst(ctx,cues.air,a.gift[0],a.gift[1],a.size*.94,a.eyes,!!quietAir?.matches);
  if(paper.style.display!=='block')paper.style.display='block';
}
G.RVHostExtras={configure,bind,prepare,tick,gift,music,song,reset,get canvas(){return paper;},
  ...(fitting?{previewCostume,stopCostumePreview}:{}),
  status:()=>({id,ready:!!fit?.ready,on:enabled&&!!fit?.ready,count:burst.units,queued:burst.queued,kiss:G.RVHostKiss?.status(),
    ...(fitting?{preview:currentPreview(clock())?{units:preview.units}:null}:{}),
    ...fit?.visible(),earMotion:!!fit?.ears,signature:show&&!classic(id)&&!fxFailed,playing:track.playing&&clock()-track.at<.45})};
})(window);
