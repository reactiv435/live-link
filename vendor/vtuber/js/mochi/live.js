// ReactivVibeAI • Mochi F2 audience. Only private, verified room events enter
// this layer. The private fitting can display one local prop without a viewer.
// Nothing here listens to chat, awards XP or grants an entitlement.
(function(root){
'use strict';
const M=root.MochiPerformance,D=root.MochiDoll,taps=root.RVMochiCheers?.create?.();
const mischief=root.RVMochiMischief?.create?.()||null;   // what the crowd does when nobody asked (mochi-mischief.js)
const MAX=30,stamp=()=>performance.now()*.001,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const num=(v,defaultValue=0)=>Number.isFinite(v)?v:defaultValue;
const guests=new Map(),people=[],handsById=new Map();
const fitting=root.location?.host==='127.0.0.1:18791'&&root.location?.pathname==='/avatar.html'&&
  /^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search);
let prop=null;
// SHOW 3.1 TEST MOCHIS. The rule is the condition, not the port: a test Mochi is a prop of this renderer only. It has
// no viewer id, never enters the guest map, the cheer roster, the audience count or any message, and it is refused
// while the room is live or a real linked viewer is on stage. Every one is drawn with a TEST tag.
const practice=root.location?.host==='127.0.0.1:8797'&&root.location?.pathname==='/avatar.html'&&
  /^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search);
const TEST_MAX=12,TEST_LOOKS=Object.freeze([
  {coat:'moon',eyes:'cocoa'},{coat:'rose',eyes:'ocean',head:'crown'},{coat:'velvet',eyes:'laser',head:'cyber',neck:'studs'},
  {coat:'pinto',eyes:'amber',head:'stetson',neck:'bolo'},{coat:'frost',eyes:'ice',head:'orbit',mark:'star'},
  {coat:'pulse',eyes:'garnet',head:'decks',wrists:'kandi'},{coat:'lilac',eyes:'grape',head:'ramen',mark:'heart'},
  {coat:'wild',eyes:'sage',head:'trooper',neck:'gold'},{coat:'rose',eyes:'cocoa',head:'horns',mark:'bolt'},
  {coat:'moon',eyes:'ocean',head:'snap',neck:'sky'},{coat:'velvet',eyes:'amber',head:'ruby',wrists:'volt'},
  {coat:'frost',eyes:'garnet',head:'den',neck:'berry',mark:'crescent'}]);
let tests=0,roomLive=false,testWhy='';
// Anonymous edges live for this renderer, including through withdrawals, cuts,
// prop toggles and host switches. Polling a held grip never retriggers audio.
let pickups=0,squeezes=0;
let programAt=-Infinity,programPlaying=null;
let canvas,ctx,art,loading=false,frame=0,issue='',retryAfter=0;
// Keep all seats on one layout until the last guest leaves. A repeated
// settings message must never swap a guest in a pinch or disturb a perch.
let requestedLayout='wide',activeLayout='wide',layoutSet=false;
function guestSeat(i){
  if(!people.length)activeLayout=requestedLayout;
  return M.seat(i,MAX,activeLayout);
}
let viewport={stage:false,shown:false,cam:false,mirror:false,mode:'off'};
let lookup=false,looks=true,stale=false,focus=null,carry=null,chewing=null,power=null,mouth=null;
let armedUntil=0,armedSince=0,nextPick=0,nextPress=0,nextBeam=0,plannedShot=null;
let last=-1,latestSeat=0,point=null,laser=null;
let contact=null,aim=null,occupiedUntil=0;
let fingertip=null,indexLock=null,streak=null;
let perch=null,perched=null;const sitters=new Set();
// LIVE Link repeats the authoritative displayed roster every eight seconds.
// A lost final withdrawal must time out even if chat and cheers keep arriving.
const rosterGrace=28,consentGrace=90;
let rosterUntil=0,staleUntil=Infinity;
// A squeeze belongs only to the first unambiguous person it touched.
// Recovering tracking or replacing the roster cannot retarget that squeeze.
const gripAt={l:null,r:null};
const music={playing:false,level:0,bass:0,kick:0,bpm:0,phase:0,freq:2,blend:0,at:-10,last:-10,lock:0,gaps:[]};
const visible=()=>!!(viewport.shown&&people.length);
const powers=()=>['flow','fire','space'].includes(viewport.mode);
const enabled=()=>visible()&&!stale&&viewport.stage&&(powers()||viewport.pickup===true)&&!!art&&!issue;
const pickup=()=>viewport.pickup!==false;
const reopen=new Set(),opened=new Map(),precision=new Map();
function observeOpen(list,t){
  for(const [id,{at}] of opened)if(t-at>=1.5||t<at)opened.delete(id);
  for(const h of list)if(h.whole&&h.measuredOpen!==false&&h.pose!=='pinch'&&(viewport.pickup!==true||h.score>=.62&&h.inPicture!==false)&&shape(h)?.open){
    reopen.delete(h.id);opened.set(h.id,{at:t,side:h.measuredSide});
  }
}
function waitForOpen(id){if(viewport.host)reopen.add(id);opened.delete(id);}
const active=()=>!!(visible()&&art&&!issue);
const blocked=()=>!!(root.RVStageHands?.blocked?.()||root.RVRealCamera?.open?.());
const sits=p=>p===perched||sitters.has(p);
const movable=p=>p&&!p.roomCue&&!(p.hit?.under&&plannedShot?.p!==p)&&(!p.action||p.action.kind==='enter'&&p.action.at+.87<stamp());
const fresh=t=>mouth&&t-mouth.t<.21?mouth:null;
const activated=t=>armedUntil>t;
const busy=()=>!!(enabled()&&(contact||carry||chewing||plannedShot||streak?.pulse||activated(stamp())||stamp()<occupiedUntil));
// One brief room gag can run on the existing audience surface. The clock
// is intentionally separate from hand ownership. The rest of a large room
// remains available to the host while these few guests are airborne.
let room=null,finishWave=null;
let relay=null;
const lessMotion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
function finishRoom(){
  if(!room)return;
  for(const p of people)if(p.roomCue){
    p.roomCue=null;
    // The previous hit area might still be over a shoulder until next paint.
    p.hit=null;
  }
  room=null;
}
function freeGuest(p,t){
  return guests.get(p.uid)===p&&p.hit?.visible&&!p.action&&!p.roomCue&&!p.antic?.magic&&
    p!==perched&&p!==carry?.p&&p!==chewing&&p!==plannedShot?.p&&
    p!==contact?.p&&p!==aim?.p&&p!==streak?.p&&p!==point?.p&&
    !(focus?.i===p.i&&focus.until>t)&&!(p.cheerUntil>t)&&!(p.beamUntil>t);
}
// Only the audience already in the picture at zero can cheer. This cue
// never creates a viewer, claims a seat, queues taps or locks a gesture.
function finishVisible(t){
  return !fitting&&!prop&&active()&&lookup&&!stale&&t<Math.min(rosterUntil,staleUntil)&&
    !root.document?.hidden&&canvas&&!canvas.hidden&&last>=0&&t-last<.4;
}
function finishGuest(p,t){
  if(!freeGuest(p,t)||(fingertip?.p===p&&t-fingertip.last<=.21)||
      (laser?.p===p&&t-laser.last<=.115))return false;
  for(const hand of handsById.values())if(hand.guest===p&&t-hand.t<.19)return false;
  return true;
}
// A relay belongs to one accepted song edge and one visible room. Its
// authority lives in song-hype's record, not in a second timer or tap log.
function endRelay(){
  const old=relay;relay=null;
  if(!old?.plan)return;
  for(const p of people)if(!p.action&&old.plan.position(p))p.hit=null;
}
function offerRelay(tier,proof){
  const t=stamp();
  if(!root.MochiPanic||!['legendary','mythic'].includes(tier)||typeof proof!=='function'||
      !proof()||!finishVisible(t))return;
  if(relay&&relay.proof()){
    // A fast Mythic promotion intensifies this running wave. Never clone
    // the audience or save up an encore to fire behind a different song.
    if(tier==='mythic'){relay.tier=tier;relay.plan?.promote();}
    return;
  }
  endRelay();
  // Keep only the linked guest objects that existed at the earned edge.
  // A newly admitted viewer or recycled seat number cannot take their place.
  const pool=people.filter(p=>guests.get(p.uid)===p&&p.hit?.visible&&!p.action&&!p.roomCue);
  if(pool.length)relay={tier,proof,pool,at:t,plan:null};
}
function relayFrame(t){
  const a=relay;
  if(!a)return;
  const stage=root.RVStage,hype=root.RVSongHype;
  if(!a.proof()||!finishVisible(t)||t<a.at||a.plan&&t-a.start>=a.plan.duration){
    endRelay();return;
  }
  const busyStage=room||finishWave||blocked()||root.RVHostDance?.status?.()?.handsBlocked||
    root.VTMaskPage?.roomQuestionBusy?.()||hype?.questionBusy?.()||hype?.takeover?.()||
    ['call','grade','reveal','review','boss'].includes(stage?.step?.())||!!stage?.fight?.()||      // FIX-F: any boss fight (Mask or host) holds/ends it
    stage?.scoresUp?.()||stage?.stats?.()?.age!=null;
  // The original rank banner gets first use of the picture. Let a
  // current game or named gift finish, but never start a late replay.
  if(!a.plan){
    if(t-a.at>8){endRelay();return;}
    // FIX-F (19 Dec): the hype bar is on all song now, so wait only for a real rank flare; the bar steps aside for the relay.
    if(t-a.at<.24||busyStage||stage?.reserve?.()||(hype?.flaring?hype.flaring():hype?.occupiedBox?.()))return;
    const pool=a.pool.filter(p=>guests.get(p.uid)===p&&p.hit?.visible&&!p.action&&!p.roomCue&&
      p!==plannedShot?.p&&p!==contact?.p&&p!==aim?.p&&p!==point?.p&&p!==streak?.p&&
      p!==laser?.p&&p!==fingertip?.p&&!(p.beamUntil>t)&&!(focus?.i===p.i&&focus.until>t));
    if(!pool.length)return;
    a.start=t;a.pool=null;
    a.plan=root.MochiPanic.create(pool,{duration:22,tier:a.tier,reduced:!!lessMotion?.matches});
    if(!a.plan){endRelay();return;}
  }else if(busyStage){
    endRelay();return;
  }
  // Keep real hand acquisition possible while a runner moves. Remove it
  // on the actual action, not when the first approaching hand is seen.
  // A live like still gets the usual heart and a highlighted name.
  const available=people.filter(p=>guests.get(p.uid)===p&&!p.action&&!p.roomCue&&
    p!==perched&&p!==carry?.p&&p!==chewing);
  const panel=hype?.occupiedBox?.();
  // 360-wide canvas. Keep the run right of comments and below the face.
  const motion=a.plan.frame(t-a.start,music.phase,{left:236,right:313,top:424,bottom:552,panel,
    face:stage?.focus?.(),reduced:!!lessMotion?.matches},available);
  if(!motion)endRelay();
  return motion;
}
// Celebrate with the currently visible, free audience. A grade cannot
// summon an unlinked viewer or interrupt a guest in the host's hand.
root.addEventListener?.('rv:host-award',()=>{
  const t=stamp();
  if(mischief?.party())return;            // the golden moment is bigger
  if(!M?.finishWave||!finishVisible(t)||finishWave?.until>t||room||relay?.plan)return;
  const cast=people.filter(p=>finishGuest(p,t));
  if(cast.length)finishWave=M.finishWave(cast,t,!!lessMotion?.matches);
});
root.addEventListener?.('rv:timer-finish',()=>{
  const t=stamp();
  if(!M?.finishWave||finishWave?.until>t||!finishVisible(t))return;
  const cast=people.filter(p=>finishGuest(p,t));
  endRelay();
  finishWave=M.finishWave(cast,t,!!lessMotion?.matches);
});
function moveFinish(t){
  if(!finishWave)return;
  if(t>=finishWave.until||t<finishWave.at||!finishVisible(t)){
    finishWave=null;return;
  }
  if(lessMotion?.matches)finishWave.reduced=true;
  // A real interaction wins even if it starts halfway through the ripple.
  for(const p of people)if(finishWave.starts.has(p)&&!finishGuest(p,t))finishWave.starts.delete(p);
}
function roomWindow(t){
  if(fitting||prop||!active()||!lookup||stale||t>=Math.min(rosterUntil,staleUntil)||
    root.document?.hidden||!canvas||canvas.hidden||last<0||t-last>.4||!M?.roomPlan)return false;
  if(room&&t>=room.until)finishRoom();
  // A laser which only crossed the crowd on one frame leaves a sample
  // behind. It ceases to be a hand lock when its own recognition window ends.
  if(room||busy()||blocked()||power||aim||(laser&&t-laser.last<=.115)||streak||point||
    (fingertip&&t-fingertip.last<=.21)||
    root.RVStage?.reserve?.()||root.RVHostDance?.status?.()?.handsBlocked)return false;
  // A pending flat-palm pickup has not become a formal hand hold yet.
  for(const hand of handsById.values())if(hand.guest!=null&&t-hand.t<.19)return false;
  return true;
}
function roomReady(){
  const t=stamp();
  if(mischief){roomWhy=roomRefusal(t);return !roomWhy;}
  return roomWindow(t)&&people.some(p=>freeGuest(p,t))&&M.roomFits(root.RVStage?.focus?.());
}
// ---- magic: every spell can hit the crowd, and the golden moment (mochi-magic.js)
// A Mochi the host holds, wears, chews or is closing a hand on is left alone.
const struck=p=>!!p?.hit?.visible&&!p.roomCue&&!sits(p)&&p!==carry?.p&&p!==chewing&&p!==plannedShot?.p&&p!==contact?.p&&p!==streak?.p&&
  (!p.action||p.action.kind==='retort'||p.action.kind==='enter'&&p.action.at+.87<stamp());
let hits=[];
// {x,y,r,element,power} in 360 x 640 picture units. Everybody in reach reacts; returns how many. Cheap enough for every drop of a rain.
function magicHit(q){
  try{
    if(!mischief?.magic()||!q||!SPELLS.has(q.element)||!Number.isFinite(q.x)||!Number.isFinite(q.y))return 0;
    const t=stamp(),r=clamp(Number.isFinite(q.r)?q.r:60,0,420),power=clamp(Number.isFinite(q.power)?q.power:1,0,2);
    hits=hits.filter(at=>t-at<1&&at<=t);if(hits.length>=30||!active()||stale||last<0||t-last>.4)return 0;
    const near=people.filter(p=>struck(p)&&Math.hypot(p.hit.x-q.x,p.hit.y-q.y)<=r+.5*p.hit.h);if(!near.length)return 0;
    const s=scene(t);if(!s.spell)return 0;hits.push(t);
    for(const p of near){if(p.action?.kind==='retort')p.action=null;p.replyHelp=null;p.ticket=null;p.beamUntil=Math.max(p.beamUntil||0,t+.4);finishWave?.starts.delete(p);}
    return mischief.strike(near,{x:q.x,y:q.y,element:q.element,power},s,t);
  }catch(_){return 0;}
}
root.addEventListener?.('rv-golden-moment',e=>{
  const t=stamp();if(!mischief?.magic()||!visible()||fitting)return;
  // Nothing smaller runs beside it. A held Mochi stays held.
  endRelay();finishWave=null;if(room)finishRoom();
  for(const p of people)if(p.action?.kind==='retort'){p.action=null;p.replyHelp=null;}
  mischief.golden(Number(e?.detail?.seconds),scene(t),t);
});
function roomAction(kind){
  if(kind!=='pile'&&kind!=='pop')return false;
  const t=stamp();
  if(mischief){
    roomWhy=roomRefusal(t);
    if(!roomWhy){const from=comeDown(t);roomWhy=mischief.room(kind,scene(t),t,from);}
    if(!roomWhy)padAt=t;
    return !roomWhy;
  }
  if(!roomWindow(t))return false;
  const cast=people.filter(p=>freeGuest(p,t));
  if(!cast.length)return false;
  room=M.roomPlan(kind,cast,t,root.RVStage?.focus?.(),!!lessMotion?.matches);
  if(room)endRelay();
  return !!room;
}
// ---- mischief: Mochis act by themselves (mochi-mischief.js holds the acts)
let roomWhy='',padAt=-Infinity;
const resting=(p,t)=>!p.action&&!p.roomCue&&!p.replyHelp&&p!==perched&&p!==carry?.p&&p!==chewing;
// A hand that is already reaching for a guest keeps that guest where it is.
const wanted=(p,t)=>p===plannedShot?.p||p===contact?.p||p===aim?.p||p===streak?.p||p===point?.p||p.cheerUntil>t||p.beamUntil>t||
  focus?.i===p.i&&focus.until>t||hover?.p===p&&t-hover.last<.21||!!easy?.near?.(p,t);
// How much room the show leaves them. 'card': something to read is up, so only
// low acts under it. 'small': a short full-picture moment, faces only.
// Listening has no card. The world and the lights go quiet then, the Mochis do not.
function stageGate(t,wave=false){
  // A camera host's face that is lost for a moment blocks the hands, not the acts. Only what happens on that face ends.
  const s=root.RVStage,step=s?.step?.(),lens=root.RVRealCamera,lost=viewport.cam&&lens?.tracking?.()===false;
  if(!active()||stale||fitting||root.document?.hidden||!lost&&root.RVStageHands?.blocked?.()||room||!wave&&finishWave||relay?.plan||
    root.RVWatchParty?.stage?.status?.()?.on)return 'off';
  // The hype bar also calls it a takeover when it only makes way for one of these cards.
  const card=['call','grade','reveal','review'].includes(step)||!!root.VTRollcall?.boardUp?.();   // roll call: names to read, the host in a small window
  if(step==='boss'||s?.fight?.()||lens?.open?.()||!card&&root.RVSongHype?.takeover?.())return 'small';
  if(card||s?.scoresUp?.()||root.RVReviewMoments?.active?.()||root.RVSongHype?.questionBusy?.())return 'card';
  return s?.textBusy?.()||step!=='listen'&&s?.quiet?.()?'small':'full';
}
// The only guest in the room may be up on the host's shoulder when Pile or Pop
// is pressed, or on its way down. Call it back; the act starts from that very spot.
const lone=()=>people.length!==1||carry?null:perched||(people[0].action?.kind==='drop'?people[0]:null);
function comeDown(t){
  const p=lone();if(!p)return null;
  const at=current(p,t);if(p===perched)unseat();else p.action=null;
  if(contact?.p===p)contact=null;
  for(const [id,q] of precision)if(q.p===p)precision.delete(id);
  p.hit={x:p.seat.x,y:p.seat.y-.53*p.seat.h,h:p.seat.h,visible:true};
  return {p,x:at.x,y:at.y,h:at.h||p.seat.h};
}
let slips=0;
function scene(t){
  // A 3D host stands on stage all show. The acts need only where it is drawn,
  // also while the phone drops out or an expression pad is held.
  const drawn=viewport.host?fresh(t):null,seen=drawn&&drawn.x>2&&drawn.x<358&&drawn.y>2&&drawn.y<638&&drawn.unit>0;
  const m=liveMouth(t)||(seen?drawn:null),dancing=!!root.RVHostDance?.status?.()?.handsBlocked;
  const gate=stageGate(t);
  return {people,gate,spell:gate!=='off'||!!finishWave&&stageGate(t,true)!=='off',still:!!lessMotion?.matches,face:m,host:!!m&&!dancing&&!carry&&!root.RVStage?.reserve?.(),hostNow:!carry&&!chewing,
    taken:side=>people.some(p=>sits(p)&&(!p.action?.shoulder||p.action.shoulder===(side<0?'l':'r'))),
    door:turns.length>0||!!wave,keep:[half(root.RVSongHype?.occupiedBox?.())],
    idle:(p,own)=>resting(p,t)&&(own||!!p.hit?.visible&&!wanted(p,t)),
    caught:p=>!!easy?.caught?.(p,t),
    music:{playing:music.playing,level:music.level,bass:music.bass,bpm:music.bpm,freq:music.freq,drop:reactionSection(t)==='drop'}};
}
const half=b=>b&&b.w>0&&b.h>0?{x:b.x*.5,y:b.y*.5,w:b.w*.5,h:b.h*.5}:null;
// '' when Pile or Pop can start, otherwise words for the desk.
function roomRefusal(t){
  if(viewport.off)return 'The Mochis are off. Turn them on under Setup, What is on my show.';
  if(!viewport.shown||!viewport.stage)return 'Start the portrait first.';
  if(!people.length)return 'No Mochi on stage yet.';
  if(!art||last<0||t-last>.4)return 'The Mochis are still loading.';
  if(stageGate(t)!=='full')return 'Finish the current moment first.';
  if(carry||chewing||t-padAt<2.4)return 'The Mochis are busy. Try again in a moment.';
  return lone()||people.some(p=>resting(p,t)&&p.hit?.visible)?'':'The Mochis are busy. Try again in a moment.';
}
function moveRoom(t,dt){
  if(!room)return;
  if(t>=room.until||stale||blocked()||root.document?.hidden||
    (!room.reduced&&lessMotion?.matches)||root.RVStage?.reserve?.()){
    finishRoom();return;
  }
  let any=false;
  for(const p of people){
    const cue=p.roomCue;
    if(!cue)continue;
    if(t>=cue.end||p.action){p.roomCue=null;continue;}
    any=true;
  }
  if(!any){finishRoom();return;}
  M.roomTarget(room,root.RVStage?.focus?.(),dt);
}
// Anonymous, short-lived contact feedback. No names, positions or viewer IDs
// leave this layer. Only trusted measurements may illuminate a target.
let touchAt=-Infinity,touchState='',hover=null,faceSample=null,faceAt=-Infinity,rewind=null;
// Camera and Mask send epoch milliseconds, while the rig can use its own
// monotonic clock. A new draw is never evidence of a new exposure.
function currentExposure(sample,clock){
  if(!Number.isFinite(sample)||sample<=0)return false;
  if(sample<1e12)return true;
  if(clock!=='performance')return Math.abs(Date.now()-sample)<=420;
  const age=performance.timeOrigin+performance.now()-sample;
  return age>=-5&&age<=420;
}
function mouthFrame(m,t){
  faceGone=!m;mouth=m;
  if(!m||!currentExposure(m.sample,m.captureClock)){faceAt=-Infinity;return;}
  if(m.sample===faceSample)return;
  if(faceSample!=null&&m.sample<faceSample){
    // A single late packet cannot restart the camera's clock.
    const resumed=t-faceAt>.32&&rewind&&m.sample>rewind.sample&&m.sample-rewind.sample<340&&t-rewind.t<.34;
    rewind={sample:m.sample,t};
    if(!resumed)return;
  }
  rewind=null;faceSample=m.sample;faceAt=t;
}
function liveMouth(t){
  const m=fresh(t);
  return m&&currentExposure(m.sample,m.captureClock)&&m.sample===faceSample&&t>=faceAt&&t-faceAt<.21&&
    m.x>2&&m.x<358&&m.y>2&&m.y<638&&m.unit>0?m:null;
}
function touchStatus(t){
  if(!viewport.pickup||!viewport.stage||!viewport.shown)return 'off';
  if(stale||issue||root.document?.hidden||blocked())return 'paused';
  if(!people.length||!art)return 'waiting';
  if(carry)return carry.pressed?'squeezed':'held';
  if(chewing&&t-chewing.action.at<M.spitAt)return 'chewing';
  if(people.some(p=>p.action?.kind==='eat'))return 'spit';
  if(people.some(p=>p.action?.kind==='slap'||p.action?.kind==='press'))return 'hit';
  if(contact||precision.size)return 'pinching';
  const near=easy?.state(t);
  if(near)return 'ready';
  if(sitters.size||perched)return 'perched';
  return t-touchAt<.25?touchState:easy?.seen(t)?'aim':'show_hand';
}
function status(){
  const t=stamp();expire(t);
  const seat=perched?.action;
  // Report only sustained clipping to the board. A paused renderer cannot
  // turn a single missing projection into a request to change the framing.
  const perchHidden=!!(seat?.kind==='perch'&&seat.missingSince!=null&&!stale&&!issue&&
    seat.lastMiss-seat.missingSince>=2&&t-seat.lastMiss<.4&&!root.RVHostDance?.status?.()?.handsBlocked);
  // Count sprites with a current on-screen hit area, not merely roster seats.
  // A carried guest may be hidden during a lens cut or leave the shot on a throw.
  let visibleCount=0;
  if(active()&&canvas&&!canvas.hidden&&!stale&&last>=0&&t>=last&&t-last<.4&&
      (fitting||!root.document?.hidden)){
    for(const p of people){
      const h=p.hit;
      if(h?.visible&&!(carry?.cut&&carry.p===p)&&h.x>=0&&h.x<=360&&h.y>=0&&h.y<=640)visibleCount++;
    }
  }
  // A studio lighting cue and a stale audio stream are not evidence of a song.
  const playing=t>=programAt&&t-programAt<=.45?programPlaying:null;
  return {pickups,squeezes,visibleCount,visible:visibleCount>0,playing,
    ...(typeof viewport.pickup==='boolean'?{pickupEnabled:viewport.shown&&viewport.stage&&viewport.pickup,touch:touchStatus(t),biteReady:!!biteTarget(t)}:{}),
    ...(layoutSet?{layout:people.length&&(!prop||tests)?activeLayout:requestedLayout}:{}),
    n:visible()&&!prop?people.length:0,...(fitting?{prop:!!prop}:{}),...(practice?{test:tests,testLive:roomLive,testWhy}:{}),held:!!carry,perched:!!perched||sitters.size>0,
    ...(mischief?{mood:mischief.mood(),mischief:mischief.status(),roomWhy,actFault:mischief.status().fault}:{}),
    perchHidden,busy:busy(),squeezed:!!carry?.pressed,armed:activated(t),lookup,...(looks?{}:{looks:false}),stale,error:!!issue};
}

// One soft rubber chirp. Render a short pitch glide once per page, then only
// create a single source on an actual squeeze edge. An autoplay-blocked page
// must never save up sounds and play them when the room becomes audible.
const squeak=(()=>{
  let ctx,clip,source,waiting=false,serial=0,obsVisible=true,obsActive=true;
  const audible=()=>!fitting&&viewport.sounds&&enabled()&&!root.VTBoot?.MANUAL&&
    !root.document?.hidden&&obsVisible&&obsActive;
  function stop(){
    serial++;
    if(source){try{source.stop();source.disconnect();}catch{}source=null;}
  }
  function synth(c){
    const n=Math.ceil(.161*c.sampleRate),buf=c.createBuffer(1,n,c.sampleRate),samples=buf.getChannelData(0);
    let phase=0;
    for(let i=0;i<n;i++){
      const u=i/n;
      const hz=764+684*Math.exp(-((u-.32)**2)/.063)+88*u+24*Math.sin(u*22);
      phase+=2*Math.PI*hz/c.sampleRate;
      const envelope=M.ease(u/.07)*M.ease((1-u)/.51)*(1-.46*u);
      samples[i]=envelope*(.81*Math.sin(phase)+.135*Math.sin(2*phase+.3)+.042*Math.sin(3*phase));
    }
    return buf;
  }
  function play(){
    if(!audible())return;
    // This page is muted in LIVE Link. The main window plays it, one at a time (core/private-picture-audio.js).
    root.RVPictureSound?.play('squeak',{gain:root.RVStage?.quiet?.() ? .05 : .14});
    if(waiting)return;
    const Audio=root.AudioContext||root.webkitAudioContext;
    if(!Audio)return;
    const token=++serial,at=stamp();
    function start(){
      if(token!==serial||!audible()||stamp()-at>.13||ctx?.state!=='running')return;
      clip??=synth(ctx);
      const out=ctx.createGain(),voice=ctx.createBufferSource();
      out.gain.value=root.RVStage?.quiet?.() ? .045 : .125;
      voice.buffer=clip;voice.connect(out);out.connect(ctx.destination);
      voice.onended=()=>{voice.disconnect();out.disconnect();if(source===voice)source=null;};
      voice.start();source=voice;
    }
    try{
      ctx??=new Audio();
      if(ctx.state==='running'){start();return;}
      waiting=true;
      ctx.resume().then(start).catch(()=>{}).finally(()=>{waiting=false;});
    }catch{waiting=false;}
  }
  root.addEventListener?.('obsSourceVisibleChanged',e=>{obsVisible=e.detail?.visible!==false;if(!obsVisible)stop();});
  root.addEventListener?.('obsSourceActiveChanged',e=>{obsActive=e.detail?.active!==false;if(!obsActive)stop();});
  root.document?.addEventListener?.('visibilitychange',()=>{if(root.document.hidden)stop();});
  root.addEventListener?.('pagehide',()=>{stop();ctx?.close()?.catch(()=>{});ctx=clip=null;});
  return {play,stop};
})();
function disarm(){armedUntil=0;power=point=null;}
function arm(on){
  const t=stamp();
  if(on!==true){disarm();return false;}
  // The board can still have a pre-pad tracking acknowledgement. Reject
  // a late request here so it never waits for hands to reappear.
  if(viewport.host&&root.RVHostDance?.status?.()?.handsBlocked){disarm();return false;}
  if(!powers()||!enabled()||blocked()||carry||chewing||plannedShot)return false;
  armedSince=t;armedUntil=t+9;point=power=laser=contact=aim=fingertip=streak=null;
  return true;
}
function cancel(keepRoom=false){
  shotGeneration++;forgetSection();
  touchAt=faceAt=-Infinity;faceSample=hover=rewind=null;
  idleFrom=null;
  if(perched?.action?.visitUntil)unseat();
  if(keepRoom!==true){finishRoom();endRelay();}
  precision.clear();opened.clear();warmTarget=null;if(carry){waitForOpen(carry.id);carry.p.action=null;}
  if(chewing)chewing.action=null;
  easy?.reset();
  carry=chewing=mouth=plannedShot=focus=laser=contact=aim=null;
  fingertip=indexLock=streak=null;
  disarm();handsById.clear();squeak.stop();occupiedUntil=0;
  for(const p of people){
    p.replyHelp=null;
    if(sits(p)||!p.action)continue;
    if(p.action.kind!=='enter'||p.action.emerge){p.action=null;p.hit=null;}
    else{delete p.action.offer;delete p.action.awaitingFace;}
  }
  perch=null;
  nextPick=nextPress=nextBeam=0;
}
function hide(){
  endRelay();mischief?.clear();
  if(frame)root.cancelAnimationFrame(frame);
  frame=0;last=-1;finishWave=null;
  if(canvas){canvas.hidden=true;ctx?.clearRect(0,0,canvas.width,canvas.height);}
}
function reset(){
  try{root.RVMochiJoined?.withdraw?.();}catch{}
  hide();cancel();unseat();standUp();prop=null;tests=0;guests.clear();people.length=0;taps?.clear();
  turns=[];wave=null;called.clear();greeted.clear();
  palmRest.clear();nextVisit=visitTurn=0;latestSeat=rosterUntil=0;staleUntil=Infinity;lookup=stale=false;
}
function expire(t){
  if(prop||!people.length||t<Math.min(rosterUntil,staleUntil))return false;
  const connected=lookup;
  reset();lookup=connected;stale=true;
  return true;
}
// A hand-sized, local stage prop in the dedicated private fitting portrait.
// It has no account or viewer ID, never enters the guest map or the cheer
// roster, and does not fire a room event. It is gone on a host change.
const performerForPicture=()=>viewport.host||(viewport.cam?'camera':'mask');
function fittedMochi(id,on){
  const performer=performerForPicture();
  if(!fitting||!id||id!==performer||!viewport.shown||!viewport.stage)return;
  if(!on){if(prop)reset();return;}
  if(prop||lookup||stale||people.length||guests.size||!M||!D||!taps)return;
  const t=stamp();
  prop={name:'Mochi',i:0,seat:M.seat(0,1),front:true,look:{coat:'moon',eyes:'cocoa'},
    action:{kind:'enter',at:t},hit:null};
  people.push(prop);focusFor(prop,t,1.25,false);
  if(ctx)M.tags(ctx,people);
  wake();
}
// Test Mochis: add one (cap 12), clear them, or play a local reaction. Returns '' when done, or why not.
function testMochi(m){
  if(!practice||!m||!M||!D||!taps)return 'off';
  const t=stamp();
  if(m.op==='live'){roomLive=m.live===true;if(roomLive&&tests)reset();return '';}
  if(m.op==='clear'){if(tests)reset();return testWhy='';}
  if(m.op==='add'){
    if(roomLive)return testWhy='live';
    if(guests.size||stale||(people.length&&!tests))return testWhy='guests';
    if(!viewport.shown||!viewport.stage)return testWhy='stage';
    if(tests>=TEST_MAX)return testWhy='full';
    const i=tests;
    latestSeat=Math.max(t,latestSeat+.057);
    const p={test:true,name:'TEST '+(i+1),i,seat:guestSeat(i),front:true,look:{...TEST_LOOKS[i%TEST_LOOKS.length]},
      action:{kind:'enter',at:latestSeat},hit:null};
    people.push(p);prop=people[0];tests=people.length;
    offerEntrance(p,t);
    focusFor(p,t,1.6,true);
    if(ctx)M.tags(ctx,people);
    wake();return testWhy='';
  }
  if(m.op==='cue'&&tests){
    const free=people.filter(p=>p.test&&movable(p)&&p!==carry?.p&&p!==chewing&&p!==perched&&p!==contact?.p);
    if(!free.length)return '';
    if(m.kind==='cheer'||m.kind==='gold'){
      let d=0;for(const p of free){p.action={kind:'enter',at:t+d};p.hit=null;d+=m.kind==='gold'?.035:.07;}
    }else{
      const p=free[Math.floor(Math.random()*free.length)];
      p.action={kind:m.kind==='squeeze'?'press':'enter',at:t};
      focusFor(p,t,1.6,true);
    }
    wake();
  }
  return '';
}
// The TEST tag is painted on the stage itself: one over every test Mochi and one banner, so nobody can take them for viewers.
function testMarks(c){
  c.save();c.setTransform(2,0,0,2,0,0);c.textAlign='center';c.textBaseline='middle';
  c.font='800 9px system-ui,sans-serif';
  for(const p of people){
    const h=p.hit;if(!p.test||!h?.visible)continue;
    const y=h.y-h.h*.5-9;
    c.fillStyle='#ffd400';c.fillRect(h.x-15,y-6,30,12);c.fillStyle='#141210';c.fillText('TEST',h.x,y+.5);
  }
  const label='TEST MOCHIS \u00b7 NOT VIEWERS';c.font='800 11px system-ui,sans-serif';
  const w=c.measureText(label).width+18;
  c.fillStyle='#ffd400';c.fillRect(180-w/2,610,w,18);c.fillStyle='#141210';c.fillText(label,180,619.5);
  c.restore();
}
function syncCheers(){
  if(prop)return;
  taps?.roster(people.map(p=>({uid:p.uid,slot:p.i,linked:true,visible:true,entered:true})));
}
function configure(next){
  expire(stamp());
  const before=viewport;
  if(next?.shown&&next.stage){
    mischief?.setMood(next.mood,stamp());
    requestedLayout=next.layout==='clear'?'clear':'wide';
    layoutSet=next.layout==='wide'||next.layout==='clear';
    // A private roster may arrive before the first portrait settings.
    // Assign its seats before the portrait is shown, never while visible.
    if(!before.shown&&people.length&&!prop&&activeLayout!==requestedLayout){
      activeLayout=requestedLayout;
      for(const p of people){p.seat=M.seat(p.i,MAX,activeLayout);p.hit=null;}
    }
  }
  viewport={off:!!next?.off,shown:!!next?.shown,stage:!!next?.stage,cam:!!next?.cam,mirror:!!next?.mirror,
    host:['cat07','hatter15','ryo','melanie'].includes(next?.host)?next.host:'',
    pickup:next?.pickup,mode:next?.mode==='space'?'space':next?.mode==='flow'?'flow':next?.mode==='fire'?'fire':'off',sounds:next?.sounds!==false};
  // While the picture is off the transport can discard a room reset. Never
  // put cached names back on air until this room sends its own roster.
  if(before.shown&&!viewport.shown||prop&&(!viewport.stage||viewport.host!==before.host||viewport.cam!==before.cam)){reset();return;}
  if(before.sounds&&!viewport.sounds)squeak.stop();
  if(!viewport.shown||!viewport.stage||viewport.host!==before.host||viewport.cam!==before.cam||
    (perched?.action?.shoulder||sitters.size)&&(viewport.pickup===false||before.mirror!==viewport.mirror)){unseat();standUp();}
  const changed=viewport.stage!==before.stage||viewport.shown!==before.shown||viewport.mode!==before.mode||viewport.pickup!==before.pickup||
    viewport.host!==before.host||viewport.cam!==before.cam||viewport.mirror!==before.mirror;
  // A painted host sends an ordinary off-stage hand heartbeat every second.
  // Preserve an ongoing room animation through those identical settings.
  if(!viewport.stage||!viewport.shown||changed)cancel(!changed&&viewport.shown);
  if(before.shown!==viewport.shown){taps?.clear();syncCheers();}
  if(!visible()){hide();if(viewport.shown&&viewport.stage)loadArt();return;}   // ready before the first viewer comes in
  wake();
}
// One guest can pop out on a new, acknowledged arrival. Keep a first
// cold start on the ordinary path if the art takes too long to decode.
// Do not animate initial roster replays or queued guests after a host cut.
let lastEntrance=-Infinity;
function offerEntrance(p,t){
  if(p?.action?.kind!=='enter'||t-lastEntrance<3.6||p.action.at>t+.11||
     !viewport.shown||!viewport.stage||lessMotion?.matches||blocked()||busy()||
     stale||room||finishWave||relay||fitting||root.document?.hidden)return;
  p.action.offer=t;
}
function chooseEntrance(p,a,t){
  const since=t-a.offer;
  const m=liveMouth(t);
  if(since>=0&&since<=.68&&t>=a.at&&t-a.at<=.16&&!stale&&viewport.shown&&viewport.stage&&
     !lessMotion?.matches&&!blocked()&&!busy()&&!room&&!finishWave&&!relay&&!root.document?.hidden&&
     !root.RVStage?.reserve?.()&&!root.RVStage?.quiet?.()&&!root.RVHostDance?.status?.()?.handsBlocked&&t-lastEntrance>=3.6){
    // The first face after an empty room can arrive one phone frame
    // behind the roster. Wait at most a tenth of a second, off screen.
    if(!m&&t-a.at<.105){a.awaitingFace=true;return;}
    if(m&&Number.isFinite(m.x+m.y+m.unit)&&m.x>=26&&m.x<=334&&m.y>=89&&
       m.unit>=7&&m.unit<=160&&m.y+85<p.seat.y){
      a.at=t;
      a.emerge={x:m.x,y:m.y,size:clamp(.36*m.unit,9,23)};
      lastEntrance=t;
    }
  }
  delete a.awaitingFace;delete a.offer;
}
function focusFor(p,t,duration=2.25,title=true){
  focus={i:p.i,at:t,until:t+duration,title};
}
// The starter bodies a walk-in can wear are dyed ahead, one small piece at a time, so nobody's arrival has to wait for it.
function warmUp(items){
  if(!D.warm||!root.setTimeout)return;const jobs=D.warm(items);
  const one=()=>{if(art!==items)return;if(!turns.length&&!wave)try{if(jobs.next().done)return;}catch(_){return;}root.setTimeout(one,30);};
  root.setTimeout(one,200);
}
function loadArt(){
  if(art||loading||typeof D?.prepare!=='function'||issue&&stamp()<retryAfter)return;
    loading=true;
    for(const load of [root.MochiFaces?.prepare,root.RVMochiMischief?.prepareProps])load?.('assets/mochi/')?.catch(()=>{});
    D.prepare('assets/mochi/',168).then(items=>{
      art=items;issue='';warmUp(items);
      // Keep a first comment visible even if the PNG decoder had to wake.
      const since=stamp();
      if(people.length){
        latestSeat=since;
        for(const p of people)if(p.action?.kind==='enter'){
          p.action.at=latestSeat;latestSeat+=.057;
        }
        if(focus&&focus.until<since+.86)focusFor(people[0],since,1.8,people.length<=2);
      }
    }).catch(()=>{issue='art';retryAfter=stamp()+10;}).finally(()=>{
      loading=false;if(!issue)wake();
    });
}
function wake(){
  if(!visible()||loading||frame)return;
  const t=stamp();
  if(issue&&t<retryAfter)return;
  if(!M||!D||!taps||!root.document){issue='missing';return;}
  if(!art){loadArt();return;}
  try{
    if(!canvas){
      canvas=document.createElement('canvas');
      canvas.id='rv-mochi-crowd';canvas.setAttribute('aria-hidden','true');
      // One shared portrait surface. Letterboxing, positions and hit tests
      // use the exact same 9:16 center fit as the show signs.
      canvas.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100vw,56.25vh);height:min(177.7777778vw,100vh);pointer-events:none;z-index:4';
      canvas.width=720;canvas.height=1280;ctx=canvas.getContext('2d',{alpha:true});
      if(!ctx)throw Error('No audience drawing surface');
      document.body.appendChild(canvas);
    }
    if(!ctx)throw Error('No audience drawing surface');
    if(!people[0]?.tag)M.tags(ctx,people);
    canvas.hidden=false;issue='';frame=root.requestAnimationFrame(paint);
  }catch(_){issue='canvas';retryAfter=t+10;hide();}
}
// ---- the door: whoever says HERE or walks in gets one turn big in front, on the left or the right landing place.
// One timer for everything: the big Mochi, its name and the "is HERE" banner (rollcall-board.js) all read this wave.
let turns=[],wave=null,waves=0;
const called=new Map(),greeted=new Map(),HOLD=2.1,SHRINK=.45;
const mine=p=>!!wave&&p.action?.wave===wave;
function wantTurn(p,t){if(!wave?.list.includes(p)&&!turns.some(q=>q.p===p))turns.push({p,at:t});}
// A viewer said HERE. Its Mochi may still be on its way.
function greet(uid){
  uid=String(uid??'');if(!uid)return false;const t=stamp(),p=guests.get(uid);
  if(p)wantTurn(p,t);else{for(const [k,at] of called)if(t-at>8)called.delete(k);if(called.size<256)called.set(uid,t);}
  return !!p;
}
function land(t,s){
  const i=turns.findIndex(q=>{const p=q.p,a=p.action;return !p.roomCue&&!p.replyHelp&&!p.antic?.magic&&(!a||a.kind==='enter'&&!a.emerge)&&(a||s.idle(p,true));});
  if(i<0)return false;
  const p=turns[i].p,side=wave?.list.length?-wave.list[0].action.big.side:p.seat.x<180?-1:1;let spot=null;
  for(const k of wave?.list.length?[side]:[side,-side])if(spot=mischief.door(p,k,s,t))break;
  if(!spot)return false;
  turns.splice(i,1);const again=!!p.action&&t-p.action.at>.1||!p.action;
  if(!wave)wave={id:++waves,at:t,end:t+HOLD,list:[],more:[]};else wave.end=Math.max(wave.end,t+1.15);
  p.antic=null;p.hit=null;p.nameAt=t;p.action={kind:'enter',at:t,big:spot,wave,again};wave.list.push(p);greeted.set(p.uid,t);return true;
}
function doorStep(t){
  if(wave){
    if(t>=wave.end+SHRINK||!wave.list.some(mine))wave=null;
    else if(turns.length)wave.end=Math.min(wave.end,Math.max(t,wave.at+(wave.more.length?1.5:turns.length>4?.95:turns.length>2?1.15:1.6)));
  }
  if(wave)for(const p of people)if(wave.more.includes(p.uid))p.waitAt=t;
  if(!turns.length)return;
  turns=turns.filter(q=>people.includes(q.p)&&t-q.at<9);for(const q of turns)q.p.waitAt=t;
  if(fitting||!mischief||wave&&(wave.list.length>1||t>=wave.end))return;
  const s={...scene(t),gate:art?stageGate(t):'full'};if(s.gate!=='full'||s.still)return;
  // A full room: the newest come first. A long queue is said in one go, so nobody is greeted late.
  if(people.length>12)turns.sort((a,b)=>b.at-a.at);
  const fresh=!wave;if(land(t,s)){if(fresh)land(t,s);
    if(turns.length>6)for(const q of turns.splice(6)){wave.more.push(q.p.uid);greeted.set(q.p.uid,t);q.p.nameAt=t-.01;}}
}
// For the banner: null when no Mochi can come forward now (it then works by itself).
function arrival(){
  const t=stamp();if(!visible()||!art||!mischief||lessMotion?.matches||stageGate(t)!=='full')return null;
  const up=wave&&t<wave.end+.15?wave:null;
  return {id:up?.id||0,age:up?1000*(t-up.at):0,left:up?1000*(up.end+.15-t):0,
    state:uid=>{const p=guests.get(uid);return up&&p&&mine(p)?t-p.action.at>(p.action.again?.19:.03)?'big':'wait':up?.more.includes(uid)?'more':p&&turns.some(q=>q.p===p)?'wait':t-(greeted.get(uid)??-99)<60?'done':'none';}};
}
function receive(e){
  if(fitting||!e||!M||!taps)return;
  if(e.reset||e.lookup===false){reset();return;}
  // Test Mochis never share the stage with a viewer: the first real linked guest in any packet removes them all.
  if(tests){
    if(!(Array.isArray(e.viewers)&&e.viewers.some(x=>x&&(x.linked===true||x.guest===true)&&x.visible===true))){if(e.lookup===true)lookup=true;return;}
    reset();
  }
  const t=stamp(),valid=v=>typeof v==='string'&&/^[1-9]\d{0,31}$/.test(v);
  expire(t);
  if(e.lookup===true){
    lookup=true;looks=e.looks!==false;
    // A reconnect hold (LIVE Link's suspend, HOLD_MS 20 s) can begin up to 8 s after the last full roster.
    // Count the roster grace from the drop too, so a held crowd is not expired (and re-entered) at the hold's end.
    if(!stale&&e.stale===true){cancel();staleUntil=t+consentGrace;if(people.length)rosterUntil=Math.max(rosterUntil,t+rosterGrace);}
    stale=e.stale===true;
    if(!stale)staleUntil=Infinity;
  }
  // A walk-in (guest) said HERE or sent an emoji just now. No website answer is involved, so a stale one never blocks them.
  const entries=Array.isArray(e.viewers)?e.viewers:[];
  if(!lookup||stale&&!people.length&&!entries.some(x=>x?.guest===true))return;
  const full=e.roster===true;
  let retag=false,removed=false;
  const incoming=new Map();
  for(const item of entries.slice(0,MAX)){
    if(!item||!valid(item.uid)||typeof item.name!=='string'||(item.linked!==true&&item.guest!==true)||item.visible!==true||
      !item.look||typeof item.look!=='object'||Array.isArray(item.look))continue;
    // A replayed stale roster can withdraw a viewer but cannot admit anyone.
    if(stale&&!guests.has(item.uid)&&item.guest!==true)continue;
    const name=Array.from(item.name.trim().replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,40).join('');
    if(name)incoming.set(item.uid,{name,look:item.look,songs:item.songs,guest:item.guest===true});
  }
  // Only a full, private room snapshot can remove a seat. A tap packet
  // or an empty delta cannot clear the room. Tear down a removed guest's
  // active cue immediately, including any pending hand or beam interaction.
  if(full){
    for(let i=people.length-1;i>=0;i--){
      const p=people[i];if(incoming.has(p.uid))continue;
      p.roomCue=null;
      if(relay?.pool)relay.pool=relay.pool.filter(guest=>guest!==p);
      relay?.plan?.withdraw(p);
      if(contact?.p===p){waitForOpen(contact.id);contact=null;}
      if(hover?.p===p){opened.delete(hover.id);hover=null;touchAt=-Infinity;}
      if(warmTarget?.p===p)warmTarget=null;
      for(const [id,q] of opened)if(q.lit===p)opened.delete(id);
      for(const [handId,q] of precision)if(q.p===p){precision.delete(handId);opened.delete(handId);}
      if(aim?.p===p)aim=null;
      if(carry?.p===p){waitForOpen(carry.id);carry=null;squeak.stop();occupiedUntil=t+.18;}
      if(perched===p)unseat();
      sitters.delete(p);
      if(chewing===p)chewing=null;
      if(focus?.i===p.i)focus=null;
      if(laser?.p===p)laser=null;
      if(fingertip?.p===p)fingertip=null;
      if(streak?.p===p)streak=null;
      if(point?.p===p||plannedShot?.p===p){plannedShot=null;disarm();}
      for(const [id,hand] of handsById)if(hand.guest===p)handsById.delete(id);
      try{root.RVMochiJoined?.withdraw?.(p.uid);}catch{}
      guests.delete(p.uid);people.splice(i,1);removed=true;
    }
    if(!people.length){
      cancel();latestSeat=0;
      if(!incoming.size){taps.clear();hide();return;}
    }
  }
  const before=people.length,occupied=incoming.size?new Set(people.map(p=>p.i)):null;
  // Make the seat number independent of arrival order after a removal.
  // Repeated snapshots replace a look in place without repeating its entrance.
  for(const [uid,item] of incoming){
    let p=guests.get(uid);
    if(p&&!stale&&!fitting)try{
      if(p.name!==item.name||item.songs)root.RVMochiJoined?.refreshName?.(uid,item.name);
      if(item.songs)root.RVMochiJoined?.attachSongs?.(uid,item.songs,e.voteAt);
    }catch{}
    if(!p){
      if(people.length>=MAX)continue;
      let i=0;while(occupied.has(i))i++;occupied.add(i);
      latestSeat=Math.max(t,latestSeat+.057);if(item.guest)latestSeat=Math.min(latestSeat,t+.3);   // nobody is missing, not for a second
      p={uid,i,name:item.name,seat:guestSeat(i),action:{kind:'enter',at:latestSeat},hit:null,nameAt:t,cameAt:t};
      guests.set(uid,p);people.push(p);
    }
    const look=item.look;
    retag||=p.name!==item.name||p.look?.head!==look.head||p.look?.species!==look.species;
    p.name=item.name;p.look=look;
    // A viewer wearing a paw accessory must face the lens.
    p.front||=!!(['head','neck','wrists','prop','mark','mask'].some(k=>look[k]&&look[k]!=='none')||look.eyes&&look.eyes!=='cocoa');
  }
  const added=people.length-before;
  // Everybody goes straight to a seat with the name up. Walk-ins, and whoever just said HERE, get their turn big in front.
  const walked=people.slice(before).filter(p=>incoming.get(p.uid)?.guest||t-(called.get(p.uid)??-99)<8);
  if(!fitting&&walked.length){for(const p of walked){called.delete(p.uid);wantTurn(p,t);}try{doorStep(t);}catch(_){turns=[];}}
  // SHOW 3.1 MOCHI JOINED (js/v9/mochi-joined.js): only guests just given a seat here; it alone decides if a pill shows.
  // A walk-in already has its name on the Mochi, so no pill says it again.
  if(added>walked.length&&!fitting&&!stale)try{
    const welcomed=root.RVMochiJoined?.admit?.(people.slice(before).filter(p=>!walked.includes(p)).map(p=>({uid:p.uid,name:p.name,look:p.look,...(incoming.get(p.uid)?.songs?{songs:incoming.get(p.uid).songs}:{})})),{roster:full,before,n:people.length,voteAt:e.voteAt});
    if(welcomed===1&&added===1)offerEntrance(people[before],t);
  }catch(_){}
  if(full||!before&&added)rosterUntil=t+rosterGrace;
  if(added||removed){
    syncCheers();
    if(added>walked.length&&(!focus||focus.until<t||(!carry&&!chewing&&focus.entry))){
      focusFor(people.slice(before).find(p=>!walked.includes(p)),t,1.83,added<=2);focus.entry=true;
    }
  }
  if(ctx&&(added||removed||retag))M.tags(ctx,people);
  if(!stale&&viewport.shown&&Array.isArray(e.taps))for(const x of e.taps.slice(0,MAX)){
    const p=x&&valid(x.uid)&&guests.get(x.uid);
    if(!p||!(num(x.count)>0))continue;
    if(taps.like({uid:x.uid,count:Math.min(99,x.count)},t))p.cheerUntil=t+1.25;
    // On the brim or neckline there is no permanent tag. Give an attributed
    // cheer a short introduction without covering another host interaction.
    if(p===perched&&p.hit?.visible&&!focus&&!carry&&!chewing&&t>=p.action.nextTitle){
      focusFor(p,t,1.5);p.action.nextTitle=t+8;
    }
  }
  wake();
}
// Reuse the stage's song-relative break/build detector. A transient, a
// held beat, a gift, the first frame of a song or a broken stream cannot
// open a head visit. A return must have both attack and sustained energy.
let detector=null,heardFrom=null,gapFrom=null,attackAt=-Infinity;
let dropEdge=-Infinity,bigDrop=-Infinity,lastRoll=-Infinity,nextRevolt=0,nextPrank=0;
function forgetSection(){
  detector=null;heardFrom=gapFrom=null;attackAt=dropEdge=bigDrop=-Infinity;
}
function gapOpen(){
  return !root.RVSongHype?.active?.()&&!root.RVStage?.step?.()&&!root.VTMaskPage?.heroAudioHeld?.();
}
function programSection(a,t){
  const dt=t-programAt;
  if(dt<0||dt>.45||a.playing!==programPlaying)forgetSection();
  if(!visible()||!viewport.stage||stale||fitting||root.document?.hidden||
     root.VTMaskPage?.venueHold?.()||root.RVStage?.impactPlaying?.()||root.RVStage?.reserve?.()){
    forgetSection();return;
  }
  if(!a.playing){
    if(gapOpen())gapFrom??=t;else gapFrom=null;
    return;
  }
  if(!Number.isFinite(a.level)||!Number.isFinite(a.bass)||!Number.isFinite(a.beat)){
    forgetSection();return;
  }
  heardFrom??=t;
  detector??=root.VTGalaxyMusic?.create?.();
  if(!detector||dt<=0)return;
  const level=clamp(a.level),bass=clamp(a.bass),beat=clamp(a.beat);
  const result=detector.step(t,t===heardFrom?0:dt,{level,bass,kickNow:beat});
  if(beat>.26&&beat-music.kick>.07)attackAt=t;
  if(t-heardFrom>=6&&result?.drop===1&&level>=.44&&bass>=.42)dropEdge=t;
  if(t-dropEdge>.04&&t-dropEdge<.26&&attackAt>=dropEdge-.08&&t-attackAt<.24&&level>.32&&bass>.26){
    bigDrop=dropEdge;dropEdge=-Infinity;
  }
}
function reactionSection(t){
  if(t<programAt||t-programAt>.45||root.VTMaskPage?.venueHold?.())return '';
  if(programPlaying===true&&music.playing&&t>=bigDrop&&t-bigDrop<5)return 'drop';
  if(programPlaying===false&&!music.playing&&gapFrom!=null&&t-gapFrom>=1.2&&gapOpen())return 'gap';
  return '';
}
function audio(a,internal=false){
  const t=stamp();
  root.RVSpellStage?.audio?.(a,t);
  if(!internal&&typeof a?.playing==='boolean'){
    try{programSection(a,t);}catch(_){forgetSection();}
    programAt=t;programPlaying=a.playing;
  }
  const beat=clamp(num(a?.beat)),lastBeat=music.kick;
  music.playing=!!a?.playing;music.level=clamp(num(a?.level));music.bass=clamp(num(a?.bass));music.kick=beat;music.at=t;
  music.bpm=a?.bpm>=58&&a.bpm<=200?+a.bpm:0;
  if(!music.playing){music.last=-10;music.gaps.length=0;music.lock=0;return;}
  // The host sends an onset envelope, not a beat counter. Correct the dance
  // clock gradually. Resetting it on every kick produces visible frame jumps.
  if(beat>.12&&beat-lastBeat>.065&&t-music.last>.276){
    const d=t-music.last;
    if(d>.31&&d<.93){
      music.gaps.push(d);if(music.gaps.length>8)music.gaps.shift();
    }
    music.lock=clamp(Math.round(music.phase)-music.phase,-.36,.36);
    music.last=t;
  }
}
function dance(t,dt){
  if(prop&&fitting){
    const card=root.RVStudioCue?.current()?.venue;
    if(card)audio({playing:true,beat:card.kick,level:card.level,bass:card.bass,bpm:card.bpm},true);
    else if(music.playing)audio({playing:false},true);
  }
  // Drop the old beat if desktop audio stops arriving, in sync with the host.
  if(music.playing&&t-music.at>.45)audio({playing:false},true);
  const a=music,playing=a.playing;
  let rate=2;
  if(a.bpm)rate=a.bpm/60;
  else if(a.gaps.length>=3){
    const ordered=a.gaps.slice().sort((x,y)=>x-y);rate=1/ordered[Math.floor(ordered.length*.5)];
  }
  a.freq+=(rate-a.freq)*(1-Math.exp(-dt*2.7));
  const nudge=clamp(a.lock*3,-.38,.38);
  a.phase+=dt*(a.freq+nudge);a.lock-=dt*nudge;
  a.blend+=((playing?clamp(.52+.25*a.bass+.38*a.level+.16*a.kick):0)-a.blend)*(1-Math.exp(-dt*(playing?6.2:3.2)));
}
function mapped(u,v){
  if(!Number.isFinite(u+v))return null;
  const pt=root.RVStageHands?.map?.(u,v);
  return pt&&Number.isFinite(pt[0]+pt[1])?{x:pt[0],y:pt[1]}:null;
}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
// An explicit pickup includes the top of the head, independent of body
// lean. Still require one visible, unambiguous nearest guest.
const pickReach=()=>viewport.pickup===true ? .80 : .65;
function closest(pt,scale=.54,margin=0,locked=null,pad=0){
  let best=null,score=Infinity,next=Infinity;
  // In Keep chat clear, the front row's forehead can sit directly over a
  // neighbour's belly. Only break that overlap for measured Face Cam grips.
  // Other layouts, swipes, palm offers, 3D hands and powers keep their radii.
  const crowded=viewport.cam&&activeLayout==='clear'&&viewport.pickup===true&&scale===pickReach();
  for(const p of people){
    if(!movable(p)||!p.hit?.visible||plannedShot?.p===p)continue;
    // A few pixels of hysteresis only for the original guest, after a
    // unique first hit. Their own bounce should not break a deliberate grip.
    const z=p.hit,d=distance(pt,z),bias=p===locked?4:0;
    if(d>Math.max(17,z.h*scale)+bias+pad)continue;
    // Bound the bonus to the upper oval shared by the two species. Do
    // this after the reach check, so a head cannot attract a distant hand.
    const up=z.y-pt.y;
    const overFace=crowded&&up>0&&Math.hypot((pt.x-z.x)/.36,(up-.115*z.h)/.315)<z.h;
    // A guest in the middle of an act is drawn big and in front of the row.
    // Inside its body it is what the host sees, whoever sits behind it.
    const front=p.antic&&Math.hypot((pt.x-z.x)/.36,(pt.y-z.y)/.46)<z.h;
    const rank=(overFace?Math.max(d*.1,d-.30*z.h):d)-.0001*z.feet-bias-(front?60:0);
    if(rank<score){next=score;score=rank;best=p;}
    else if(rank<next)next=rank;
  }
  // Two fighters in one tangle are both right, so take the nearer one.
  return best&&(best.antic||next-score>=margin)?best:null;
}
function firstHit(x,y,dx,dy){
  let best=null,nearest=Infinity;
  for(const p of people){
    const h=p.hit;if(!h?.visible||!movable(p)||plannedShot?.p===p)continue;
    const ax=h.x-x,ay=h.y-y,along=ax*dx+ay*dy,cross=Math.abs(ax*dy-ay*dx);
    const radius=.395*h.h;
    if(along<4||cross>=radius)continue;
    const edge=along-Math.sqrt(radius*radius-cross*cross);
    if(edge<nearest){best=p;nearest=edge;}
  }
  return best;
}
function current(p,t){
  const runner=relay?.plan?.position(p);
  if(runner&&!p.action&&!p.roomCue)return runner;
  const q=M.cue(p,t,music.phase);
  return {x:q.x,y:q.y,h:q.h,bank:q.bank-.21*(q.echo||0),weight:q.weight,squeeze:q.squeeze||0,eyes:q.eyes||0,
    seated:q.seated||0,roll:q.roll||0,pocket:q.pocket||0,grip:q.grip||0,cord:q.cord||0};
}
function launch(p,t,kind,vx,vy,float=false){
  const from=current(p,t),g=float?565:830;
  const top=Math.min(84,from.y);
  const rise=Math.max(0,from.y-top);
  vy=clamp(vy,-Math.sqrt(2*g*rise),225);
  // The arc leaves the frame, then the same guest pops up back in place.
  // Bound its duration so no guest is hidden for a long flight.
  const end=(Math.sqrt(Math.max(0,vy*vy+2*g*(677-from.y)))-vy)/g;
  const edge=vx>0?(402-from.x)/vx:vx<0?(-42-from.x)/vx:Infinity;
  const duration=clamp(Math.min(end,edge),.29,1.37);
  p.front=true;
  p.action={kind,at:t,from,gravity:g,vx,vy,float,duration};
  focusFor(p,t,duration+1.34);nextPick=t+.29;
}
// A pulse has a finite journey. Bind the first visible guest privately at
// departure, then check the same person is still there at arrival. No uid,
// name, slot or incoming event leaves this module.
function pulseTarget(x,y,dx,dy){
  const at=stamp(),norm=Math.hypot(dx,dy);
  const allowed=t=>powers()&&enabled()&&!stale&&!blocked()&&!activated(t)&&!carry&&!chewing&&!plannedShot&&t>=nextBeam;
  if(!allowed(at)||!Number.isFinite(x+y+norm)||norm<.001)return null;
  dx/=norm;dy/=norm;
  const p=firstHit(x,y,dx,dy);
  if(!p||p.ticket&&p.beamUntil>at)return null;
  p.ticket=null;
  const hit=p.hit,dist=(hit.x-x)*dx+(hit.y-y)*dy;
  p.beamUntil=at+.43;
  let spent=false;
  return {distance:dist,arrive(){
    if(spent)return false;
    spent=true;
    const t=stamp();
    if(t-at>.43||!allowed(t)||!p.hit?.visible||firstHit(x,y,dx,dy)!==p)return false;
    if(Math.abs((p.hit.x-x)*dx+(p.hit.y-y)*dy-dist)>p.hit.h*.65)return false;
    launch(p,t,'beam',clamp(dx*152,-140,140),-240);
    laser=null;nextBeam=t+.79;return true;
  }};
}
// A reply is local to the guest already selected by a valid shot. Only a
// real room member or an explicitly displayed private TEST prop can answer.
function canReply(p,t){
  const here=p.test?practice&&tests&&!roomLive&&!guests.size&&people.includes(p):
    lookup&&guests.get(p.uid)===p&&t<Math.min(rosterUntil,staleUntil);
  return here&&!fitting&&!stale&&enabled()&&!blocked()&&canvas&&!canvas.hidden&&!root.document?.hidden&&
    last>=0&&t>=last&&t-last<.39&&!room&&!relay&&!finishWave&&!p.roomCue&&!(p.cheerUntil>t)&&
    !root.RVStage?.reserve?.()&&!root.RVStage?.impactPlaying?.()&&!root.RVHostDance?.status?.()?.handsBlocked&&
    !root.VTMaskPage?.roomQuestionBusy?.()&&!root.RVSongHype?.takeover?.()&&!root.RVSongHype?.questionBusy?.()&&
    !root.RVWatchParty?.stage?.status?.()?.on;
}
function replyGuard(m){
  // Already mirrored, in the same half-resolution coordinates as the guest.
  const h=root.RVStage?.focus?.();
  let l=Infinity,r=-Infinity,top=Infinity,bottom=-Infinity;
  function box(x,y,w,d){
    if(!Number.isFinite(x+y+w+d)||w<=0||d<=0)return;
    l=Math.min(l,x-w);r=Math.max(r,x+w);top=Math.min(top,y-d);bottom=Math.max(bottom,y+d);
  }
  if(h)box(h.x*.5,h.eye*.5,h.faceW*.5+6,h.faceH*.56+6);
  if(m){
    const u=Math.max(m.unit,num(m.eyeScale),12);
    box(m.x,m.y,u*.85+8,u*.58+7);
    box(num(m.eyes?.x,m.x),num(m.eyes?.y,m.y-.84*u),u*1.26+9,u*.70+8);
  }
  return l<r?{l,r,top,bottom}:{l:50,r:310,top:76,bottom:387};
}
function besideHead(p,m,g){
  if(!m||!Number.isFinite(m.x+m.y+m.unit)||m.unit<8||m.unit>135)return null;
  const seat=p.seat,h=clamp(.7*m.unit,25,33),y=clamp((num(m.eyes?.y,m.y-.84*m.unit))+h*.24,106,335);
  if(seat.y-seat.h*1.59-(p.test?13:0)-18<g.bottom||y>seat.y-87)return null;
  const first=seat.x<m.x?-1:1;
  for(const side of [first,-first]){
    const x=(side<0?g.l:g.r)+side*(h*.86+11);
    if(x>h*.78+4&&x<356-h*.78)return {side,x,y,h,startX:m.x,startY:m.y};
  }
  return null;
}
function answer(p,t,element,x,y){
  const calm=!!lessMotion?.matches,section=reactionSection(t);
  const m=liveMouth(t),guard=replyGuard(m),drop=section==='drop'&&t-bigDrop<1.5;
  const special=!calm&&!perched&&t>=nextPrank&&(section==='gap'||drop);
  const head=special?besideHead(p,m,guard):null;
  const a=p.action={kind:'retort',element,at:t,calm,guard,head,section,
    sign:x<p.seat.x?-1:1,targetX:clamp(x,26,334),targetY:clamp(y,432,536),end:head?2.23:1.65};
  if(head){
    a.sign=-head.side;nextPrank=t+8;
    a.targetX=clamp(head.x+head.side*6,21,339);a.targetY=head.y+52;
  }
  // One roll per fresh drop, 90 s between successful revolts. Helpers
  // throw from their own seats. They never become held or lose a hit area.
  if(!calm&&drop&&!p.test&&lastRoll!==bigDrop){
    lastRoll=bigDrop;
    if(t>=nextRevolt&&Math.random()<.10){
      let n=0;
      for(const guest of people){
        if(guest===p||!finishGuest(guest,t)||guest.replyHelp)continue;
        const sign=guest.seat.x<180?1:-1;
        guest.replyHelp={owner:p,action:a,at:t+.09+(n*.14),sign,
          targetX:clamp(guest.seat.x+sign*65,28,332),targetY:454+n*24,guard};
        if(++n===2)break;
      }
      if(n)nextRevolt=t+90;
    }
  }
  p.beamUntil=t+a.end+.18;
}
function replyTick(p,t){
  const a=p.action,q=p.replyHelp;
  if(q){
    if(q.owner.action!==q.action||!canReply(q.owner,t)||!finishGuest(p,t)||t-q.at>1.25||
       lessMotion?.matches||reactionSection(t)!=='drop'||!people.includes(q.owner)){
      p.replyHelp=null;
    }else q.guard=replyGuard(liveMouth(t));
  }
  if(a?.kind!=='retort')return;
  const age=t-a.at;
  let stop=age<0||age>=a.end||!canReply(p,t);
  if(!stop){
    const m=liveMouth(t);
    a.guard=replyGuard(m);
    if(lessMotion?.matches)a.calm=true;
    if(a.head){
      const h=a.head,g=a.guard;
      stop=!m||a.calm||a.section!==reactionSection(t)||perched||carry||chewing||
        m.unit<8||m.unit>135||Math.hypot(m.x-h.startX,m.y-h.startY)>Math.max(20,.61*m.unit)||
        (h.x-h.h*.78<g.r&&h.x+h.h*.78>g.l)||
        p.seat.y-p.seat.h*1.54-(p.test?13:0)-10<g.bottom;
    }
  }
  if(stop){p.action=null;p.hit=null;}
}
// One anonymous ticket per visible target. Query in 360x640 picture units,
// once for each straight segment. A later hit cannot substitute another viewer.
let shotGeneration=0;
const SPELLS=new Set(['fire','lightning','void','star','mech']);
// A show of magic: up to four Mochis may be flying from hits at the same time.
const reeling=()=>people.reduce((n,q)=>n+(q.action?.kind==='retort'?1:0),0)>=4;
let nextSpell=0;
function projectileTarget(x,y,dx,dy,maxDistance=Infinity,element){
  const spell=SPELLS.has(element);
  if(element!==undefined&&!spell)return null;
  const at=stamp(),norm=Math.hypot(dx,dy),generation=shotGeneration;
  const allowed=t=>!expire(t)&&generation===shotGeneration&&powers()&&enabled()&&!blocked()&&!busy()&&!precision.size&&
    !relay&&!room&&(spell?t>=nextSpell:t>=nextBeam);
  if(!allowed(at)||!Number.isFinite(x+y+norm)||norm<.001||
    !(maxDistance>0&&(maxDistance===Infinity||Number.isFinite(maxDistance))))return null;
  dx/=norm;dy/=norm;
  const p=firstHit(x,y,dx,dy);
  if(!p||p.beamUntil>at&&!(spell&&p.antic?.magic)||p===aim?.p||p===fingertip?.p||p===perched||p.action)return null;
  if(spell&&(!canReply(p,at)||reeling()))return null;
  const hit=p.hit,dist=(hit.x-x)*dx+(hit.y-y)*dy;
  if(hit.x<0||hit.x>360||hit.y<0||hit.y>640)return null;
  const edge=dist-Math.sqrt(Math.max(0,(hit.h*.395)**2-((hit.x-x)*dy-(hit.y-y)*dx)**2));
  if(edge<0||edge>maxDistance)return null;
  const token={};p.ticket=token;p.beamUntil=at+1.2;
  let spent=false;
  return {distance:edge,arrive(){
    if(spent)return false;
    spent=true;
    const t=stamp();
    // The blast of the same spell got there first.
    if(spell&&p.antic?.magic&&!p.action&&t>=at&&t-at<=1.2)return true;
    if(t<at||t-at>1.2||p.ticket!==token||!allowed(t)||p.action||!p.hit?.visible||
      p.hit.x<0||p.hit.x>360||p.hit.y<0||p.hit.y>640||
      !spell&&firstHit(x,y,dx,dy)!==p||p===aim?.p||p===fingertip?.p||
      // A wild Mochi keeps hopping while the shot is on its way. Close still counts.
      Math.hypot(p.hit.x-x-dx*edge,p.hit.y-y-dy*edge)>p.hit.h*(spell?1.25:.58))return false;
    if(spell){
      if(!canReply(p,t)||reeling())return false;
      p.ticket=null;if(!magicHit({x:p.hit.x,y:p.hit.y,r:0,element}))answer(p,t,element,x,y);nextBeam=t+.79;nextSpell=t+.12;laser=null;return true;
    }
    const from=current(p,t);
    p.action={kind:'faint',at:t,from,sign:dx<0?-1:1,calm:!!lessMotion?.matches};
    p.front=true;p.beamUntil=t+2.1;nextBeam=t+.79;laser=null;
    focusFor(p,t,1.4,false);
    return true;
  }};
}
function beam(x,y,dx,dy){
  const t=stamp();
  if(!powers()||!enabled()||blocked()||activated(t)||carry||chewing||plannedShot||t<nextBeam||!Number.isFinite(x+y+dx+dy))return;
  const norm=Math.hypot(dx,dy);if(norm<.001)return;
  const p=firstHit(x,y,dx/norm,dy/norm);
  if(!p||p.ticket&&p.beamUntil>t)return;
  p.ticket=null;
  if(!laser||laser.p!==p||t-laser.last>.115){laser={p,at:t,last:t};return;}
  laser.last=t;
  if(t-laser.at<.072)return;
  launch(p,t,'beam',clamp(dx/norm*152,-140,140),-240);
  laser=null;nextBeam=t+.79;
}
// On a fitted host the index is a bone in the rendered hand. A downward
// point can send one pulse to the first visible Mochi. A raised index is
// free for Mel's butterfly. Sampling here, after the pickup decision, keeps
// the same frame from claiming both a guest and another hand effect.
function lockIndex(h){
  indexLock={id:h.id,sample:h.sample,relax:null};
}
function releaseIndex(list){
  if(!indexLock)return;
  const h=list.find(q=>q.id===indexLock.id);
  if(!h||!h.whole||!h.inPicture||!Number.isFinite(h.sample)||h.sample<=indexLock.sample)return;
  if(h.sample-indexLock.sample>315)indexLock.relax=null;
  indexLock.sample=h.sample;
  if(h.pose==='point'||!(h.spread>.48||h.pose==='fist')){indexLock.relax=null;return;}
  indexLock.relax??=h.sample;
  if(h.sample-indexLock.relax>=62)indexLock=null;
}
function fingerPulse(list,head,t){
  if(t<nextBeam||t<occupiedUntil||indexLock||streak||!head?.eyes||root.RVHostDance?.status?.()?.handsBlocked){
    fingertip=null;return;
  }
  let hand;
  for(const h of list){
    if(h.pose!=='point'||h.point<=.55||!h.whole||!h.inPicture||h.pinch||h.closing||
        !(h.score>=.68)||!Number.isFinite(h.sample))continue;
    if(hand){fingertip=null;return;}
    hand=h;
  }
  if(!hand){fingertip=null;return;}
  const {tip,base,id,sample}=hand;
  const d=distance(tip,base),dx=(tip.x-base.x)/d,dy=(tip.y-base.y)/d;
  // The ray must start below the eye line and travel further down-screen.
  if(!(d>=7&&tip.x>2&&tip.x<358&&tip.y<620&&tip.y>head.eyes.y+Math.max(18,.81*head.unit)&&
       tip.y-base.y>4&&dy>.42)){
    fingertip=null;return;
  }
  const p=firstHit(tip.x,tip.y,dx,dy);
  if(!p||distance(tip,p.hit)<Math.max(26,p.hit.h*.57)){fingertip=null;return;}
  const grace=Math.min(.265,gripGrace(hand));
  if(!fingertip||fingertip.id!==id||fingertip.p!==p||t-fingertip.last>grace||
     sample-fingertip.sample>grace*1000||sample<fingertip.sample){
    fingertip={id,p,start:sample,sample,count:1,last:t};return;
  }
  if(sample===fingertip.sample)return;
  fingertip.sample=sample;fingertip.last=t;fingertip.count++;
  if(fingertip.count<3||sample-fingertip.start<96)return;
  const pulse=pulseTarget(tip.x,tip.y,dx,dy);
  fingertip=null;
  if(!pulse||!(pulse.distance>=24))return;
  const travel=clamp(.072+pulse.distance*.00027,.09,.17);
  streak={p,pulse,art:{x:tip.x,y:tip.y,dx,dy,distance:pulse.distance,at:t,travel,rose:viewport.host==='cat07'}};
  lockIndex(hand);
}
function driftPulse(t){
  if(!streak)return;
  const {art:a,pulse}=streak,age=t-a.at;
  if(!powers()||!enabled()||blocked()||contact||carry||aim||plannedShot||chewing||activated(t)||
      root.RVHostDance?.status?.()?.handsBlocked||age>a.travel+.157){
    streak=null;return;
  }
  if(pulse&&age>=a.travel){
    streak.pulse=null;
    // A moved or withdrawn guest never gives their interaction to a neighbor.
    if(!pulse.arrive())streak=null;
  }
}
function pointAt(h,q,t){
  if(h.pose!=='point'||h.poseFor<.14||!h.whole)return false;
  const tip=mapped(h.tip[0],h.tip[1]),base=mapped(h.pts[10]/q.aspect,h.pts[11]);
  return pointFrom(h,tip,base,t);
}
function pointFrom(h,tip,base,t){
  if(!tip||!base)return false;
  const d=distance(tip,base);
  if(d<7)return false;
  const dx=(tip.x-base.x)/d,dy=(tip.y-base.y)/d;
  const target=firstHit(tip.x,tip.y,dx,dy);
  power={x:tip.x,y:tip.y,dx,dy,at:t};
  if(!target){point=null;return true;}
  const wait=viewport.host?gripGrace(h):.14;
  if(!point||point.id!==h.id||point.p!==target||t-point.last>wait||
    viewport.host&&h.sample-point.sample>336){
    point={id:h.id,p:target,at:t,last:t,n:1,sample:h.sample,start:h.sample};return true;
  }
  if(h.sample!=null&&point.sample>=h.sample)return true;
  point.sample=h.sample;point.n++;point.last=t;
  if((viewport.host?h.sample-point.start>=160:t-point.at>=.16)&&t-armedSince>.32&&point.n>=3){
    if(viewport.host)lockIndex(h);
    power.fired=true;power.hitX=target.hit.x;power.hitY=target.hit.y;
    plannedShot={p:target,at:t+.2,vx:dx*223};
    armedUntil=0;nextBeam=t+.96;point=null;
  }
  return true;
}
// Native rigs report mean finger extension from world-space curls. Mask and
// camera use straightness from the same four fingers. Thumb distance alone
// cannot tell a fist from a pinch.
function shape(h){
  const native=!!viewport.host,straight=h.f?.straight;
  const mean=straight?.length===4?(straight[0]+straight[1]+straight[2]+straight[3])*.25:0;
  const spread=native?h.spread:clamp((mean-.36)/.55);
  const gap=native?h.gap:h.f?.gap;
  if(!h.whole||!Number.isFinite(spread)||!Number.isFinite(gap)||(!native&&!straight))return null;
  const palm=native?h.palm:mapped(h.x,h.y);
  if(!palm)return null;
  const closed=h.pose==='fist'&&spread<.47;
  const open=native?h.open:gap>.45&&h.pose!=='fist'&&spread>.52;
  return {palm,closed,open,relaxed:!open&&!closed&&gap<.41&&spread>.54,
    curl:clamp((.61-spread)/.38),flat:h.pose==='open'&&spread>.65&&gap>.46};
}
// One viewer can leave their original seat for a host's pocket or brim.
// The marker is transient. The seated viewer is the actual roster object,
// so neither a reused slot nor a repeat snapshot can replace or clone them.
function standUp(){for(const p of sitters){p.action=null;p.hit=null;}sitters.clear();}
function unseat(){
  if(perched){perched.action=null;perched.hit=null;}
  perched=null;perch=null;
}
// A broken host surface has no hand or brim left to hold anyone.
// Keep real viewers and their tap state in the front row.
function retireHost(id){
  if(!id||viewport.host!==id)return;
  if(prop){reset();return;}
  cancel();unseat();standUp();
}
function perchFrame(id,m,t){
  if(!id||id!==viewport.host||!Number.isFinite(t))return;
  perch=m&&Number.isFinite(m.x+m.y+m.h+m.angle)&&m.h>0?{...m,t}:null;
  if(!perched||perched.action?.shoulder)return;
  const a=perched.action;
  if(!perch){
    // Keep this timer on the seated guest. A new occupant, a visible
    // marker or a scripted camera move starts the observation over.
    if(a.missingSince==null||t-a.lastMiss>.4||t<a.lastMiss||stale||issue||root.RVHostDance?.active?.())
      a.missingSince=t;
    a.lastMiss=t;a.seen=-Infinity;perched.hit=null;return;
  }
  a.missingSince=null;
  // A borderline turn must not make the guest blink on and off. After an
  // absence, require a stable visible marker and ease back into view.
  if(t-a.seen>.21)a.backAt=t;
  a.mount=perch;a.seen=t;
}
// Only a deliberate, slow release on the same shoulder may mount a guest.
// A camera or a painted mask has no shoulder bones, so use a face-relative ledge.
function shoulderAt(side,t){
  if(side==='h')return headAt(t);
  const m=fresh(t);
  if(!m||!(m.unit>0)||!Number.isFinite(m.x+m.y+m.unit))return null;
  const sign=side==='l'?-1:1,h=clamp(m.unit*.83,24,39);
  const span=clamp(m.unit*1.58,44,106);
  const point=m.shoulders?.[side];
  if(viewport.host&&!point&&['cat07','hatter15'].includes(viewport.host))return null;
  let x=point?point.x:m.x+sign*span,y=point?point.y-h*.16:m.y+span*.82;
  // Easy hands: on the shoulder itself, not beside the neck. A face close to the camera has its shoulders at the edge
  // of the picture or behind the crowd: the seat then stays on the visible part, where a big hand still fits. A
  // painted mask has no shoulders. Its guests sit against the lower edge of the mask, above the crowd.
  if(easy&&!point&&!viewport.host){
    const u=m.unit,out=viewport.cam?clamp(1.70*u,44,106):clamp(1.25*u,72,106);
    x=clamp(m.x+sign*out,1.15*h,360-1.15*h);y=Math.min(m.y+(viewport.cam?1.26*u+.32*out:.50*u),476);
  }
  if(x<h*.75||x>360-h*.75||y<h*1.2||y>493||Math.abs(x-m.x)<clamp(m.unit*.87,22,68))return null;
  return {x,y,h,t,shoulder:side,angle:0,pocket:false,titleFloor:y+16};
}
// The top of the head, above the hairline on every face. Never over the eyes: without room above it is no seat.
function headAt(t){
  const m=fresh(t);
  if(!easy||!m||!(m.unit>0)||!Number.isFinite(m.x+m.y+m.unit)||viewport.host==='hatter15'&&!m.top)return null;
  const h=clamp(m.unit*.80,24,40),u=m.unit,roll=clamp(num(m.roll,0),-.5,.5),up=(m.eyes?m.y-m.eyes.y:.85*u)+(viewport.host?1.10:viewport.cam?1.72:1.32)*u;   // a mask measures from its middle
  // A 3D host knows its own crown, or the top of its hat.
  const own=m.top&&m.eyes&&m.top.y<m.eyes.y-.7*u?m.top:null;
  const x=own?own.x:m.x+Math.sin(roll)*up,top=own?own.y+.05*h:m.y-Math.cos(roll)*up;
  // A face close to the top of the picture: sit a little lower, as long as the eyes stay clear.
  const y=Math.max(top,Math.min(h*1.2,m.y-(up-.62*u)));
  if(x<h*.75||x>360-h*.75||y<h*1.16)return null;
  return {x,y,h,t,shoulder:'h',angle:roll*.8,pocket:false,titleFloor:NaN};
}
// A short, reversible shoulder visit between songs. A host's own placement
// stays put. A lounge visit yields to music, takes, other bits and lost
// tracking, and never creates a second guest or a new viewer event.
let idleFrom=null,nextVisit=0,visitTurn=0;
function safeVisit(p,slot,m){
  if(!slot||!m)return false;
  // Check both the climb and return arc. Allow for ears, the TEST label,
  // a little sideways walk and the projected eyes of a turned head.
  const from=p.seat,u=m.unit,eyes=m.eyes||{x:m.x,y:m.y-.80*u};
  for(let i=0;i<=8;i++){
    const w=i/8,h=M.mix(from.h,slot.h,w),x=M.mix(from.x,slot.x,w);
    const y=M.mix(from.y,slot.y,w)-48*w*(1-w),top=y-h*1.22-(p.test?13:0);
    const half=.65*h+5;
    if(top<m.y+.4*u&&y>m.y-.4*u&&Math.abs(x-m.x)<.53*u+half)return false;
    if(top<eyes.y+.40*u&&y>eyes.y-.40*u&&Math.abs(x-eyes.x)<u+half)return false;
  }
  return true;
}
function visitShoulder(t){
  const a=perched?.action,m=liveMouth(t);
  const calm=m&&viewport.pickup===true&&enabled()&&!fitting&&!lessMotion?.matches&&!root.document?.hidden&&
    !music.playing&&programPlaying===false&&t>=programAt&&t-programAt<=.45&&!blocked()&&
    !room&&!relay&&!finishWave&&!root.RVHostDance?.active?.()&&!root.RVStage?.quiet?.()&&!root.RVStage?.reserve?.()&&
    !root.VTMaskPage?.roomQuestionBusy?.()&&!root.RVSongHype?.questionBusy?.()&&!root.RVSongHype?.takeover?.()&&
    !root.RVWatchParty?.stage?.status?.()?.on;
  if(a?.visitUntil){
    const p=perched,safe=safeVisit(p,shoulderAt(a.shoulder,t),m);
    const retrieving=contact?.p===p||precision.size&&Array.from(precision.values()).some(q=>q.p===p);
    if(!safe||!calm||t>=a.visitUntil&&!retrieving){
      const from=current(p,t);unseat();
      if(contact?.p===p)contact=null;
      for(const [id,q] of precision)if(q.p===p)precision.delete(id);
      p.action=safe?{kind:'drop',at:t,from,bank:from.bank,duration:.52,lob:12}:{kind:'enter',at:t};
    }
  }
  if(!calm||perched||sitters.size||busy()||focus||aim||precision.size||t<nextVisit||t-touchAt<1.8){idleFrom=null;return;}
  idleFrom??=t;
  if(t-idleFrom<6)return;
  const left=visitTurn%2===0;
  const first=shoulderAt(left?'l':'r',t),second=shoulderAt(left?'r':'l',t);
  for(let n=0;n<people.length;n++){
    const p=people[(visitTurn+n)%people.length];
    if(!movable(p)||!p.hit?.visible||p.action||p.antic?.magic||p.beamUntil>t||p.cheerUntil>t)continue;
    const slot=safeVisit(p,first,m)?first:safeVisit(p,second,m)?second:null;
    if(!slot)continue;
    p.action={kind:'perch',at:t,from:current(p,t),mount:slot,seen:t,nextTitle:t+8,
      shoulder:slot.shoulder,nextWalk:t+1,visitUntil:t+4.8};
    for(const o of people){const a=o.antic;if(o!==p&&a&&!a.quit&&['bite','climb','tackle'].includes(a.kind)&&!a.ground&&a.side===(slot.shoulder==='l'?-1:1))a.quit=t;}
    perched=p;p.hit=null;idleFrom=null;visitTurn++;nextVisit=t+34+(visitTurn%4)*4;
    return;
  }
}
// Everyone else who was put on the host. The first one keeps the older perch rules below.
function sitMove(t){
  if(!perched&&sitters.size){perched=[...sitters][0];sitters.delete(perched);}
  for(const p of sitters){
    const a=p.action;
    if(a?.kind!=='perch'||p===perched||!people.includes(p)){sitters.delete(p);continue;}
    const m=a.shoulder?shoulderAt(a.shoulder,t):perch&&t-perch.t<.2?perch:null;
    if(m){if(t-a.seen>.21)a.backAt=t;a.seen=t;a.mount=m;continue;}
    p.hit=null;
    if(t-a.seen>1.2){sitters.delete(p);p.action={kind:'enter',at:t};}
  }
}
const seatOf=p=>p.action?.kind==='perch'?p.action.shoulder||'perch':'';
// Every free or taken place on this host, nearest first. A new guest nudges the old one off.
function bestSlot(q,t){
  let best=null,score=Infinity;
  const own=viewport.host&&perch&&t-perch.t<.2?perch:null;
  for(const m of [own,shoulderAt('l',t),shoulderAt('r',t),shoulderAt('h',t)]){
    if(!m)continue;
    const z=slotDistance(q,m);if(z<score){score=z;best=m;}
  }
  return best;
}
function sitDown(p,slot,t){
  const from=current(p,t),key=slot.shoulder||'perch';
  for(const o of people)if(o!==p&&sits(o)&&seatOf(o)===key){
    const at=current(o,t);sitters.delete(o);if(perched===o)perched=null;
    o.action={kind:'drop',at:t,from:at,bank:at.bank,duration:.52,lob:14};
  }
  if(key!=='h')for(const o of people){const a=o.antic;if(a&&!a.quit&&['bite','climb','tackle'].includes(a.kind)&&!a.ground&&(key==='perch'||a.side===(key==='l'?-1:1)))a.quit=t;}
  if(perched)sitters.add(p);else perched=p;
  p.action={kind:'perch',at:t,from,mount:slot,seen:t,nextTitle:t+6,shoulder:slot.shoulder,nextWalk:t+10+(p.i%4)};
  p.hit=null;focusFor(p,t+.16,1.56);
  if(carry?.p===p){carry=null;nextPick=t+.33;nextPress=t+.38;occupiedUntil=t+.17;}
}
function shoulderMove(t){
  const a=perched?.action;if(!a?.shoulder)return;
  const m=shoulderAt(a.shoulder,t);
  if(!m){
    perched.hit=null;
    if(t-a.seen>.62){
      const p=perched;unseat();p.action={kind:'enter',at:t};
    }
    return;
  }
  if(t-a.seen>.21)a.backAt=t;
  a.seen=t;
  const lull=!lessMotion?.matches&&!music.playing&&!room&&!relay&&!finishWave&&!focus&&!blocked()&&
    !precision.size&&!(hover?.p===perched&&t-hover.last<.21)&&
    !busy()&&!stale&&!root.RVHostDance?.active?.()&&!root.RVStage?.quiet?.();
  if(t>=a.nextWalk&&lull){a.walk=t;a.nextWalk=t+18+(perched.i%5)*2;}
  if(a.walk!=null){
    const v=(t-a.walk)/1.7;
    if(v<0||v>=1||!lull)a.walk=null;
    else{
      const steps=Math.sin(v*Math.PI);
      m.x=clamp(m.x+(m.x<mouth.x?-1:1)*.23*m.h*steps*steps,.75*m.h,360-.75*m.h);
      m.y-=.10*m.h*Math.abs(Math.sin(4*Math.PI*v));
      m.angle=.105*Math.sin(8*Math.PI*v)*steps;
    }
  }
  a.mount=m;
}
function marker(t,q=null){
  if((!easy||!q||viewport.pickup!==true)&&perched?.action?.shoulder)return t-perched.action.seen<.2?perched.action.mount:null;
  const original=viewport.host&&perch&&t-perch.t<.20&&t-perch.t>-.04?perch:null;
  if(easy&&q&&viewport.pickup===true)return bestSlot(q,t);
  if(!q||perched)return original;
  let candidate=original,best=original?slotDistance(q,original):Infinity;
  if(best<=1.25)return original;
  for(const side of ['l','r']){
    const m=shoulderAt(side,t);if(!m)continue;
    const d=slotDistance(q,m);
    if(d<best){best=d;candidate=m;}
  }
  return candidate;
}
function seatTarget(m){
  const rise=m.h*(m.pocket ? .245 : .55);
  return {x:m.x+rise*Math.sin(m.angle),y:m.y-rise*Math.cos(m.angle)};
}
function slotReach(q,t){return slotDistance(q,marker(t,q));}
function slotDistance(q,m){
  if(!m)return Infinity;
  const {x,y}=seatTarget(m);
  const d=(px,py)=>Math.hypot(px-x,py-y);
  // In a small portrait frame the host may line up the pinch, the
  // rabbit's face or the fabric itself. All three denote the same spot.
  const a=q.direct||q.p.action;
  const distance=Math.min(d(q.tip.x,q.tip.y),d(a.x,a.y-.61*q.p.seat.h),
    .93*Math.hypot(q.tip.x-m.x,q.tip.y-m.y),q.finger?d(q.finger.x,q.finger.y):Infinity);
  return distance/clamp(m.h*.60,14,25);
}
function guide(t){
  if(!carry||carry.cut||!carry.palm&&!easy||t<carry.landed||perched&&!easy||t-carry.seen>Math.max(.145,carry.grace-.06)||!marker(t,carry)||blocked())return null;
  const d=slotReach(carry,t);
  if(d>3.25)return null;
  const ready=M.ease((1.23-d)/.37);
  // Pinched: all stones light when letting go seats it. On a palm they fill while it rests there.
  return {...marker(t,carry),amount:M.ease((3.25-d)/1.7),ready,fill:easy&&carry.p.action?.kind==='palm'?clamp(carry.nest||0):ready};
}
function atPerch(pt,t){
  const h=perched?.hit,m=marker(t);
  if(!h?.visible||!m||distance(h,pt)>=clamp(h.h*.55,13,24))return null;
  // After a quick head turn, require contact with both the last painted
  // guest and the moving perch. Allow for the guest's small idle motion.
  return distance(seatTarget(m),pt)<clamp(m.h*.55,13,24)+4?perched:null;
}
// Limit low-rate grace to the guest already chosen. A gap can keep that
// guest on screen briefly but can never advance a gesture or launch one.
// Only the very capture that proved a sustained lower cadence can qualify.
const pairedHands=new WeakSet();
function separateHands(list){
  const [a,b]=list;
  return list.length===2&&a.id!==b.id&&a.sample===b.sample&&Number.isFinite(a.sample)&&
    list.every(h=>{
      const tip=mapped(...h.tip);
      return h.whole&&h.score>=.62&&h.score<=1&&!h.ambiguous&&h.inPicture!==false&&h.wrist&&h.size>0&&
        tip&&tip.x>=0&&tip.x<=360&&tip.y>=0&&tip.y<=640;
    })&&
    Math.hypot(a.wrist[0]-b.wrist[0],a.wrist[1]-b.wrist[1])>Math.max(a.size,b.size);
}
const sparseHand=h=>!viewport.host&&viewport.pickup===true&&h?.whole&&h.score>=.62&&
  h.seen&&!h.held&&!h.moving&&!h.ambiguous&&h.inPicture!==false&&Number.isFinite(h.sample)&&
  root.RVStageHands?.sparseSample?.(pairedHands.has(h)?2:1,
    viewport.cam&&h.f?.gap<.32&&['open','relaxed','pinch'].includes(h.pose))===h.sample;
// The rig has its own measured capture cadence. Only real open hands can
// invite a guest across a rendering gap, never the image-only fallback.
const slowPalm=h=>!!viewport.host&&viewport.pickup===true&&h.pose==='open'&&h.open===true&&
  !h.canPick&&!h.pinch&&h.cadence>=120&&h.cadence<=255&&realWrist(h.measured);
const gripGrace=h=>viewport.host?clamp(.052+.00136*num(h.cadence,42),.225,.336):sparseHand(h) ? .255 : .225;
const keeps=(q,t)=>easy&&viewport.pickup===true?Math.max(q.grace,easy.patience(q,t)):q.grace;
const wristTravel=(a,b)=>a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0;
function hold(p,h,pt,t,kind,distant=false){
  // Re-gripping a guest from an offered palm into a pinch is one pickup.
  if(carry?.p!==p)pickups++;
  aim=null;
  const from=current(p,t),hop=distant?clamp(.165+.00047*distance(from,pt),.224,.333):0;
  if(p===perched)perched=null;
  sitters.delete(p);
  const carryOffset=kind==='pinch'?p.seat.h*M.grip:-1;
  // An invited guest travels to the real pinch. All subsequent motion
  // and the release use the physical hand, never the invitation point.
  p.action={kind,at:t,from,hop,x:pt.x,y:pt.y+carryOffset,vx:0,echo:0,reach:0,squeeze:0,eyes:0};
  p.front=true;
  carry={id:h.id,side:h.measuredSide,p,last:t,seen:t,sample:h.sample??t,offset:carryOffset,since:t,tip:pt,vx:0,vy:0,path:[],
    palm:shape(h)?.palm,throwX:0,throwY:0,steps:0,safeUntil:t+Math.max(.18,hop+.08),
    grace:gripGrace(h),measured:h.measured,sweep:-Infinity,
    landed:t+hop,openAt:null,biteAt:null,bites:0,
    byPerch:-Infinity,placing:false,
    pressed:false,closing:null,relax:null,pressAt:-Infinity,target:0,bodySpeed:0,eyeSpeed:0};
  handsById.clear();
  focusFor(p,t,2.34);
  if(viewport.host){
    focus.greeting=true;p.action.host=viewport.host;
    // A detector miss can arrive on the first frame of a hop or retrieval.
    carry.drawPalm=carry.palm;
    carry.direct={x:p.action.x,y:p.action.y};
  }
  disarm();nextBeam=t+.75;
}
function release(t,fling,explicit=false){
  const q=carry;if(!q)return;
  if(!explicit)waitForOpen(q.id);
  // The hand that opened to put a guest down is not a second invitation.
  // A new pinch still works immediately after the ordinary release guard.
  if(q.byPalm||viewport.pickup===true&&q.palm){
    const r=palmRest.get(q.id);
    palmRest.set(q.id,{until:Math.max(r?.until??0,t+(q.byPalm?6:.60)),need:true,origin:q.palm});
  }
  const p=q.p,flick=easy&&explicit&&!q.cut&&!q.pressed?easy.flick(q,t):null;
  if(easy&&viewport.pickup===true){
    // Fingers that open at a seat, or a hand the camera lost while it was there.
    const s=(explicit||t-q.seen>.5)&&!q.cut&&!q.pressed&&(!flick||flick.blind)&&t>=q.landed?bestSlot(q,t):null;
    easy.freed(q,t);
    if(s&&slotDistance(q,s)<1.75&&Math.hypot(q.openX||0,q.openY||0)<175&&t-q.since>=.105){sitDown(p,s,t);return;}
  }
  const from=current(p,t);
  const first=q.openAt!=null;
  const x=first?q.openX:q.throwX,y=first?q.openY:q.throwY;
  const slot=marker(t,q);
  if(q.cut){
    // No valid hand in the new picture. Return the same viewer to their
    // own seat, never drop or fling from coordinates in the old frame.
    p.action={kind:'enter',at:t};p.hit=null;
    focusFor(p,t,1.25,false);
  }else if(explicit&&q.placing&&slot&&!perched&&slot.shoulder===q.placeSide&&slotReach(q,t)<1.54){
    sitDown(p,slot,t);
  }else if(flick){
    launch(p,t,'toss',clamp(flick.vx*.72,-510,510),clamp(flick.vy*.68-69,-550,205),flick.vy<-375&&Math.abs(flick.vy)>Math.abs(flick.vx)*1.15);
  }else if(fling&&q.throwReady&&(!viewport.host||t-q.sweep<.165)&&q.openAt>=q.landed&&t-q.byPerch>.22&&t>q.safeUntil&&q.steps>=2&&!q.pressed&&Math.hypot(x,y)>318){
    const big=y<-375&&Math.abs(y)>Math.abs(x)*1.15;
    launch(p,t,'toss',clamp(x*.82,-510,510),clamp(y*.77-69,-550,205),big);
  }else{
    const d=Math.hypot(from.x-p.seat.x,from.y-p.seat.y);
    p.action={kind:'drop',at:t,from,bank:from.bank,duration:clamp(.215+.00115*d,.235,.61),lob:Math.min(18,d*.088)};
    focusFor(p,t,1.28);
  }
  nextPick=t+.33;nextPress=t+.38;occupiedUntil=t+.17;carry=null;
}
// Fingers at the lips can block the final face samples. A covered frame
// cannot arm a bite. Only complete a strong open-jaw approach already
// measured just below the mouth, with two new pinched hand observations.
function committedBite(q,m,d,near,t,passing){
  if(!viewport.host||!q.tipPinch||d>near+22||t-q.since<.2||Math.hypot(q.vx,q.vy)>310){
    q.approach=null;return false;
  }
  let r=q.approach;
  if(Number.isFinite(m.sample)&&m.open>=.62){
    if(!r||r.contact!=null||m.sample<r.last||m.sample-r.last>161)
      q.approach=r={first:m.sample,last:m.sample,n:0,hand:q.sample,started:t};
    if(!r.n||m.sample>r.last){r.distance??=d;r.n++;r.last=m.sample;r.at=t;r.held=q.sample;}
    return false;
  }
  if(!r||!Number.isFinite(m.covered)||m.covered<=r.last||m.covered-r.last>225||
      t-r.at>.225||r.n<3||r.last-r.first<150||r.at-r.started<.11||r.held<=r.hand){
    q.approach=null;return false;
  }
  if(passing||d>near||q.sample<=r.held||r.distance-d<7){r.contact=null;return false;}
  if(r.contact==null){r.contact=q.sample;r.cover=m.covered;}
  return q.sample-r.contact>=39&&m.covered>r.cover;
}
// Compact tracking supplies painted mask coordinates only to the held
// guest. It cannot renew liveMouth, enable Quick Bite, or drive Face Cam.
function forgetCompactBite(q){
  if(!q?.compact)return;
  q.compact=null;q.biteAt=null;q.bites=0;
}
function freshCompact(ms){
  const age=performance.timeOrigin+performance.now()-ms;
  return Number.isFinite(ms)&&ms>1e12&&age>=-1&&age<=210;
}
function compactMouth(m){
  const q=carry;
  if(viewport.host||viewport.cam)return;
  if(mouth)mouthFrame(null,stamp());
  if(!q)return;
  if(!m||!freshCompact(m.sample)||!Number.isFinite(m.x+m.y+m.unit)||m.unit<=0||
     m.x<=2||m.x>=358||m.y<=2||m.y>=638||!Number.isFinite(m.open)||m.open<0||m.open>1||
     !m.run||!m.style){forgetCompactBite(q);return;}
  if(m.sample<=q.compactAt)return;
  if(q.compact?.run!==m.run){q.biteAt=null;q.bites=0;}
  q.compactAt=m.sample;
  const t=stamp();
  q.compact={...m,t};
  tryCompactBite(q,t);
}
// The drawn face and the independently sampled hand can arrive in either
// order. Each measured pair may count once. Never use a frozen grip.
function tryCompactBite(q,t){
  const m=q.compact;
  if(!m)return;
  if(!enabled()||viewport.pickup!==true||fitting||blocked()||root.document?.hidden||
     root.RVHostDance?.status?.()?.handsBlocked||!root.VTHostMasks?.NAMES?.includes(m.style)||
     !root.RVCast?.allows?.(m.style)||
     !q.p.hit?.visible||!q.palm||q.cut||q.p.action?.kind!=='pinch'){
    forgetCompactBite(q);return;
  }
  if(m.used||!freshCompact(m.sample)||!freshCompact(q.sample)||t-q.seen>.21||
     Math.abs(q.sample-m.sample)>110||q.sample<=q.compactHand)return;
  q.compactHand=q.sample;m.used=true;
  chew(q,t,m);
}
function chew(q,t,compact=null){
  // The rig can finish an already measured approach through brief finger
  // occlusion. It cannot start one from a covered, stale or replayed face.
  const face=fresh(t),p=q.p;
  const covered=viewport.host&&currentExposure(face?.covered,face?.captureClock);
  const legacy=viewport.pickup!==true&&!Number.isFinite(face?.sample);
  const m=compact||(covered||legacy ? face : liveMouth(t));
  if(t-q.byPerch<.22||!m||!p.action||p.action.kind!=='pinch'||q.openAt!=null||q.pressed||q.closing!=null||q.target>.15){
    q.approach=null;q.biteAt=null;q.bites=0;return;
  }
  const a=q.direct||p.action;
  // A host aims the physical pinch at the lips. The drawing lags behind
  // camera samples. Either aim is valid while measured motion has settled.
  const d=Math.min(Math.hypot(a.x-m.x,a.y-.55*p.seat.h-m.y),distance(q.tip,m));
  // The classic heads have oversized faces and a painted lip line. The
  // lip anchor is the upper seam, so allow the lower half of an open
  // mouth to meet a held guest. Require the same measured, sustained bite.
  const classic=viewport.host==='ryo'||viewport.host==='melanie';
  const near=clamp(classic?p.seat.h*.40+m.unit*.33:p.seat.h*.34+m.unit*.28,18,34);
  // A raised hand can pass the mouth on the way up to the brim.
  const measured=!!(viewport.host||viewport.cam||Number.isFinite(m.sample));
  const passing=measured&&Math.hypot(q.vx,q.vy)>177;
  if(!committedBite(q,m,d,near,t,passing)){
    if(passing||t-q.since<.2||d>near||m.open<.49){q.biteAt=null;q.bites=0;return;}
    const sample=m.sample??m.t;
    if(measured&&(!Number.isFinite(m.sample)||sample<=q.biteLast))return;
    if(q.biteAt==null||measured&&sample-q.biteLast>240){
      q.biteAt=m.t;q.biteStart=sample;q.biteHand=q.sample;q.bites=0;
    }
    if(q.biteLast!==sample){q.biteLast=sample;q.bites++;}
    if(q.bites<3||(measured?sample-q.biteStart<150||q.sample<=q.biteHand||((viewport.cam||compact)&&m.t-q.biteAt<.11):m.t-q.biteAt<.15))return;
  }
  startBite(p,m,t);
}
// A host's one-press cue is intentional. It skips the physical approach,
// never the current face, visibility, room boundary or ownership checks.
function biteTarget(t){
  if(viewport.pickup!==true||!enabled()||fitting||blocked()||root.document?.hidden||room||relay||
      finishWave||chewing||plannedShot||activated(t)||t<nextPick||root.RVHostDance?.status?.()?.handsBlocked||
      !canvas||canvas.hidden||last<0||t<last||t-last>=.4)return null;
  const m=liveMouth(t);
  if(!m)return null;
  const shown=p=>p.hit?.visible&&p.hit.x>=0&&p.hit.x<=360&&p.hit.y>=0&&p.hit.y<=640;
  if(carry)return !carry.cut&&shown(carry.p)&&t-carry.seen<carry.grace?carry.p:null;
  if(contact||precision.size||streak?.pulse||t<occupiedUntil)return null;
  for(const hand of handsById.values())if(hand.guest&&t-hand.t<.19)return null;
  let guest=null,nearest=Infinity;
  for(const p of people){
    if(!shown(p)||(!movable(p)&&!(p===perched&&p.action?.visitUntil))||p.beamUntil>t)continue;
    const d=distance(p.hit,m);
    if(d<nearest){nearest=d;guest=p;}
  }
  // The only Mochi may be in the air, on its way up to the shoulder or down again.
  const q=lone();return guest||(q?.hit&&q.hit.x>=0&&q.hit.x<=360&&q.hit.y>=0&&q.hit.y<=640?q:null);
}
function quickBite(){
  const t=stamp();
  if(expire(t))return false;
  const p=biteTarget(t);
  if(!p)return false;
  startBite(p,mouth,t);
  return true;
}
function startBite(p,m,t){
  const sign=m.x<175?1:-1,endX=sign>0?409:-49;
  // A guest fed by hand is at the lips already: only a short panic, then the bite.
  const skip=carry?.p===p?.34:0;
  p.action={kind:'eat',at:t-skip,skip,x:m.x,y:m.y,unit:m.unit,sign,endX,
    sculpted:viewport.host==='cat07'||viewport.host==='hatter15'||!!(viewport.cam&&root.RVRealCamera),
    travel:clamp(Math.abs(endX-m.x)/389,.53,.95),from:current(p,t)};
  if(carry)waitForOpen(carry.id);
  if(p===perched)perched=null;
  sitters.delete(p);
  precision.clear();handsById.clear();hover=aim=contact=null;
  easy?.settle();
  chewing=p;carry=null;nextPick=t+1.57;nextBeam=t+1.72;
  // The carry greeting belongs to the visible guest. Never leave a name
  // pinned to the host's chest during chewing, flight or re-entry.
  focusFor(p,t,M.spitAt+p.action.travel+1.32,false);
}
function locateBite(a,m,t,cut=false){
  // During the short hand-to-mouth move, the start point is also in
  // picture space. Keep its offset from the lips through a lens change.
  if(cut&&t-a.at<M.chewIn){
    a.from.x+=m.x-a.x;a.from.y+=m.y-a.y;
  }
  a.x=m.x;a.y=m.y;a.unit=m.unit;a.roll=m.roll||0;
}
function forgetMotion(q,t){
  q.steps=0;q.vx=q.vy=q.throwX=q.throwY=q.openX=q.openY=0;
  q.sweep=-Infinity;q.throwReady=false;
  q.safeUntil=Math.max(q.safeUntil,t+.19);
}
function lostGrip(q,t){
  q.regrip=q.openAt=q.biteAt=q.relax=q.closing=null;q.bites=0;
  q.approach=null;q.placing=false;q.palm=null;
  // Even when the whole arm drops out, freeze the last drawing. Ease
  // from that same spot if real contact returns before the normal expiry.
  if(q.direct&&!q.cut&&!q.picture)q.picture={pin:q.tip,at:q.last,sample:q.sample};
  if(q.picture)q.picture.back=null;
  if(easy&&!q.cut&&easy.left(q,t))return;
  forgetMotion(q,t);
  if(t-q.seen>keeps(q,t))release(t,false);
}
// A new lens invalidates picture-space velocities, not the guest or hand.
// Keep the original capture stamp and expiry even if the hand is out of view.
function reframeGrip(q,t){
  q.cut=true;q.p.hit=null;
  lostGrip(q,t);
  if(carry!==q)return;
  q.drawPalm=q.direct=q.picture=null;q.goalX=q.goalY=q.cx=q.cy=null;q.path.length=0;
  const a=q.p.action;
  a.vx=a.echo=a.reach=0;
}
const realWrist=p=>p?.length===3&&p.every(Number.isFinite);
// A confirmed miss has already cleared the mouth, release and motion
// evidence. Only move the painted silhouette, never the grip or its expiry.
// With no trustworthy projection, leave it exactly where it was last drawn.
function followPicture(q,t,project){
  if(!project||q.cut||q.palm||!q.direct||t-q.seen>.18||!realWrist(q.measured))return;
  const pose=project(q.id,q.sample);
  if(!pose||!realWrist(pose.measured)||wristTravel(pose.measured,q.measured)>.62||
    distance(pose.pin,q.tip)>110)return;
  const prev=q.picture;
  if(prev&&pose.sample<prev.sample)return;
  const dt=t-(prev?.at??q.last);
  if(dt<=0||distance(pose.pin,prev?.pin||q.tip)>Math.min(85,12+dt*1650))return;
  q.picture={pin:pose.pin,at:t,sample:pose.sample};
  const a=q.p.action,k=clamp(a.squeeze)*.83;
  a.x=M.mix(pose.pin.x,pose.palm.x,k);
  a.y=M.mix(pose.pin.y,pose.palm.y,k)+q.offset;
}
// The dressed hand is already smoothed. Only remove the residual offset
// after a miss. The exact contact still governs the mouth, gaze and perch.
function placeAtHand(q,a,t){
  if(q.picture&&!q.palm)return;
  const p=q.tip,m=q.drawPalm,k=clamp(a.squeeze)*.83;
  const d=(q.direct??={});
  d.x=clamp(M.mix(p.x,m.x,k),0,360);
  d.y=clamp(M.mix(p.y,m.y,k),0,640)+q.offset;
  const v=q.picture;
  if(!v){a.x=d.x;a.y=d.y;return;}
  if(v.back==null){v.back=t;v.dx=a.x-d.x;v.dy=a.y-d.y;}
  const fade=1-M.ease((t-v.back)/.064);
  a.x=clamp(d.x+v.dx*fade,0,360);
  a.y=clamp(d.y+v.dy*fade,q.offset,640+q.offset);
  if(!fade)q.picture=null;
}
function pressure(q,s,t,at){
  if(s.closed){
    q.closing??=at;
    if(!q.pressed&&t-q.since>=.16&&at-q.closing>=.084&&t-q.pressAt>.30){
      q.pressed=true;q.pressAt=t;squeezes++;
      // Fitting audio belongs to the private desk only. Never double it in
      // a hidden portrait or an OBS preview of the same private output.
      if(!fitting)squeak.play();
    }
  }else q.closing=null;
  if(s.relaxed){
    q.relax??=at;
    if(q.pressed&&at-q.relax>=.108){q.pressed=false;q.safeUntil=Math.max(q.safeUntil,t+.105);}
  }else q.relax=null;
  // A held fist stays latched through noisy labels. Relaxing toward a pinch
  // releases the rubber gradually before it can make another sound.
  q.target=q.pressed?(s.relaxed||s.open?0:1):.34*s.curl;
}
function follow(h,t){
  const q=carry,a=q.p.action,isPinch=a.kind==='pinch';
  const native=!!viewport.host;
  let releaseNow=false;
  if(easy&&isPinch&&q.wasPalm&&t-q.since<.4&&shape(h)?.open){const pt=shape(h).palm;hold(q.p,h,pt,t,'palm');carry.byHand=carry.byPalm=true;return;}
  if(native&&h.inPicture===false){
    if(!q.cut)reframeGrip(q,t);else lostGrip(q,t);
    return;
  }
  // A repeated pre-miss hand is not a return to measured contact.
  if(native&&q.picture&&!q.palm&&!(h.sample>q.sample))return;
  const s=shape(h);
  if(!s){lostGrip(q,t);return;}
  let pt=viewport.host?(isPinch?h.pin:s.palm):isPinch?mapped(...h.pinchAt):s.palm;
  if(!pt){lostGrip(q,t);return;}
  if(easy&&isPinch&&!q.cut)pt=easy.steady(q,pt,t);
  const dt=t-q.last,cut=viewport.host&&q.cut;
  if(dt<=0)return;
  const lasting=keeps(q,t),sure=lasting>q.grace;
  if(t-q.seen>lasting||dt>lasting||(!cut&&distance(pt,q.tip)>115+(sure?620:160)*dt)){
    // One wild point is a camera slip. The same place seen three times is where the hand is.
    if(sure&&t-q.seen<=lasting&&(q.slip=(q.slip||0)+1)<3){lostGrip(q,t);return;}
    if(!sure||t-q.seen>lasting){release(t,false);return;}
    q.palm=null;
  }
  q.slip=0;
  // A cut can only reproject the held side. Require its measured wrist,
  // including for a fresh capture reused on the next render. New samples
  // still pass through the normal physical displacement checks below.
  if(cut&&(h.inPicture===false||!Number.isFinite(h.sample)||h.sample<q.sample||!realWrist(h.measured)||!realWrist(q.measured)||
    (h.sample===q.sample&&wristTravel(h.measured,q.measured)>.225)||
    (!h.pinch&&!s.relaxed&&!s.closed&&!s.open))){
    lostGrip(q,t);return;
  }
  q.last=t;
  if(isPinch){
    // Reserve a short quiet zone during a placement. A fast head tilt,
    // jaw movement or noisy open must not turn a release into a toss or bite.
    const slot=cut?null:marker(t,q),near=slotDistance(q,slot);
    if(near<1.55&&!slot?.shoulder)q.byPerch=t;
    // The render loop can reuse one tracked hand for several frames. Only a
    // distinct observation may advance grip timers or establish toss velocity.
    const sample=h.sample??t;
    if(sample!==q.sample){
      const at=native?sample*.001:t;
      const gap=t-q.seen,elapsed=native?(sample-q.sample)*.001:gap;
      if(elapsed<=0)return;
      if(native&&elapsed>.336){if(!sure){release(t,false);return;}q.palm=null;}
      const travel=q.palm?distance(s.palm,q.palm):0;
      const measured=wristTravel(h.measured,q.measured);
      if(native&&q.palm&&sure&&measured>Math.min(1.26,.225+elapsed*13)){lostGrip(q,t);q.measured=h.measured;return;}
      if(native&&!sure&&measured>Math.min(q.palm?1.26:.68,.225+elapsed*13)){
        // An implausible jump or a changed arm assignment is never a toss.
        release(t,false);return;
      }
      // Sparse real samples still describe a deliberate fist or open hand.
      // Only an actual miss or implausible jump cancels their dwell evidence.
      if(q.palm&&travel>Math.min(114,11+elapsed*1750))lostGrip(q,t);
      // Two measured samples 150-250 ms apart can confirm a squeeze or open,
      // but cannot establish safe throw velocity. A detector miss clears
      // all edge timers above, separately from this motion-only reset.
      if(!q.palm||elapsed>.145||gap>.145||Math.abs(elapsed-gap)>.080)forgetMotion(q,t);
      else if(elapsed>.005){
        const k=1-Math.exp(-elapsed/.057);
        q.throwX=M.mix(q.throwX,(s.palm.x-q.palm.x)/elapsed,k);
        q.throwY=M.mix(q.throwY,(s.palm.y-q.palm.y)/elapsed,k);
        q.steps++;
        if(measured/elapsed>.72)q.sweep=t;
      }
      const resumed=!q.palm;
      q.seen=t;q.sample=sample;q.palm=s.palm;q.measured=h.measured;q.grace=gripGrace(h);
      if(t>=q.landed)pressure(q,s,t,at);
      if(s.open){
        if(q.openAt==null){
          q.openAt=t;q.openSample=at;q.openX=q.throwX;q.openY=q.throwY;
          q.placeSide=slot?.shoulder;
          q.placing=!resumed&&t>=q.landed&&near<=1&&!perched&&t-q.since>=.105&&
            (!q.placeSide||Math.hypot(q.openX,q.openY)<175&&!q.pressed);
          // The delay below confirms release. Movement after the fingers
          // open must never turn an ordinary drop into a throw.
          q.throwReady=!resumed&&t>q.safeUntil&&q.steps>=2&&!q.pressed&&(!native||t-q.sweep<.165);
        }
        // A fist naturally opens partway on the way back to a pinch.
        const delay=q.pressed ? .115 : sure&&!q.throwReady&&at-q.openSample<.1&&h.score<.75 ? .1 : .046;
        if(at-q.openSample>=delay){
          if(!native){release(t,h.score>=.5,true);return;}
          releaseNow=true;
        }
      }else if(q.openAt!=null){
        q.openAt=null;q.placing=false;
        forgetMotion(q,t);
      }
    }
    if(q.openAt!=null){
      q.approach=null;q.bites=0;q.biteAt=null;
      if(!native)return;
    }
  }else{
    if(h.sample==null||h.sample>q.sample){q.seen=t;q.sample=h.sample??t;}
    // It stays on the palm while the hand is there. Only closing the fingers round it changes the grip.
    if(sure){if(q.palm==null)q.palm=s.palm;q.since=Math.max(q.since,t-4.5);q.shut=t;}
    if(native){
      // A 3D host's touch list has no pinchAt/poseFor: a real pinch re-grips at the pinch, a hand that stays closed
      // for a quarter second (or 4.6 s on the palm) lets the guest hop back down.
      if(h.canPick){hold(q.p,h,h.pin,t,'pinch');carry.wasPalm=true;return;}
      if(h.open)q.shut=null;else q.shut??=t;
      if(q.shut!=null&&t-q.shut>.25||t-q.since>4.6){release(t,false);return;}
    }else{
      // Closing around a guest on a palm changes the grip, not the owner.
      if(closeTips(h)){
        if(q.regrip==null||h.sample<q.regrip.last||h.sample-q.regrip.last>225)q.regrip={first:h.sample,last:h.sample,n:1};
        else if(h.sample>q.regrip.last){q.regrip.last=h.sample;q.regrip.n++;}
      }else q.regrip=null;
      if(h.pose==='pinch'&&h.poseFor>.075||q.regrip?.n>=3&&h.sample-q.regrip.first>=120){
        hold(q.p,h,mapped(...h.pinchAt)||pt,t,'pinch');carry.wasPalm=true;return;
      }
      if(!sure&&((h.pose!=='palmup'&&h.pose!=='open'&&h.poseFor>.18)||t-q.since>4.6)){release(t,false);return;}
    }
  }
  if(cut)q.tip=pt;
  const coef=1-Math.exp(-dt/.069);
  q.vx+=((pt.x-q.tip.x)/dt-q.vx)*coef;
  q.vy+=((pt.y-q.tip.y)/dt-q.vy)*coef;
  q.tip=pt;
  if(native){
    q.drawPalm=s.palm;
    placeAtHand(q,a,t);
    // Follow through the last frame of a confirmed open. Use that same
    // silhouette for the start of the throw, drop or seat transition.
    if(releaseNow){release(t,h.score>=.68,true);return;}
  }else{
    // Mask and real camera receive discrete observations. Preserve the
    // short prediction between their tracking and display frames.
    const snug=clamp(a.squeeze)*.83;
    q.goalX=clamp(M.mix(pt.x,s.palm.x,snug),10,350);
    q.goalY=clamp(M.mix(pt.y,s.palm.y,snug)+q.offset,q.p.seat.h*.52,635);
  }
  if(cut){
    // Snap the visual to the newly framed pinch. Never sweep through the
    // mouth or the perch, or echo the camera move as a dance on the next beat.
    if(a.from.seated)a.aligned=true;
    q.biteLast=fresh(t)?.sample??q.biteLast;
    q.cut=false;return;
  }
  if(!isPinch||viewport.host){
    // Echo a complete beat behind the host. A slowly moving neutral point
    // keeps the dance readable even when a palm has crossed the whole screen.
    const drift=1-Math.exp(-dt/.41);
    q.cx=M.mix(q.cx??pt.x,pt.x,drift);q.cy=M.mix(q.cy??pt.y,pt.y,drift);
    if(!q.path.length||t-q.path[q.path.length-1].t>.014)
      q.path.push({t,x:clamp((pt.x-q.cx)/26,-1,1),y:clamp((q.cy-pt.y)/26,-1,1)});
    const then=t-1/music.freq;
    while(q.path.length>1&&q.path[1].t<then)q.path.shift();
    while(q.path.length>84)q.path.shift();
    const v=q.path[0],w=q.path[1]||v,f=clamp((then-v.t)/Math.max(.001,w.t-v.t));
    if(then>=v.t){
      a.echo=M.mix(a.echo,M.mix(v.x,w.x,f),coef);
      a.reach=M.mix(a.reach,M.mix(v.y,w.y,f),coef);
    }
  }
  if(isPinch&&t>=q.landed){
    q.tipPinch=h.pinch===true;
    if(q.compact)tryCompactBite(q,t);else chew(q,t);
  }
}
// Sweep the palm between observations rather than testing only the last pixel.
// A fast hand can cross more than one seat. Choose the first actual contact.
function sweptSeat(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(d<1)return null;
  let winner=null,best=Infinity;
  for(const p of people){
    const h=p.hit;if(!h?.visible||!movable(p)||plannedShot?.p===p)continue;
    const x=h.x-a.x,y=h.y-a.y,r=clamp(.43*h.h,12,22);
    const along=(x*dx+y*dy)/d,cross=Math.abs(x*dy-y*dx)/d;
    if(cross>r||along<0||along>d+r)continue;
    const contact=along-Math.sqrt(Math.max(0,r*r-cross*cross));
    if(contact<=d&&contact<best){best=contact;winner=p;}
  }
  return winner;
}
// Review M2 (19 Dec): per-hand hop cooldown on a 3D host (see palmPass).
const palmRest=new Map();
// The shared powers reader is deliberately strict about pinch. Over a
// visible guest only, use the same .32 palm closure as the native hosts.
// This is contact with one visible guest, never a spell. Three distinct
// closed samples after an open hand are required. A host can either fan
// their spare fingers or curl them around the thumb/index grip.
function closeTips(h){
  const f=h.f?.straight,gap=h.f?.gap;
  if(viewport.pickup!==true||!(h.score>=.62)||!h.whole||h.inPicture===false||
    h.ambiguous||!Number.isFinite(h.sample)||!['open','relaxed'].includes(h.pose)||
    !(gap>=0&&gap<.32)||f?.length!==4||!(f[0]>.48))return false;
  if(f[1]>.69&&f[2]>.69&&f[3]>.69)return true;
  // Stronger tip closure and a visibly extended index distinguish a
  // relaxed grip from a fist. Do not infer the intent from curl alone.
  return gap<.255&&f[0]>.59&&f[1]>.33&&f[2]>.33&&f[3]>.33&&
    f[0]+f[1]+f[2]+f[3]>2.10;
}
function indicate(list,t,observedAt){
  if(viewport.pickup!==true||carry||chewing||plannedShot||activated(t)){hover=null;return;}
  if(viewport.host&&!list.length&&observedAt==null&&hover?.sparse&&t-hover.last<=.255){
    hover.hidden=true;return;
  }
  let found=null,state='open',on=false;
  for(const h of list){
    const s=shape(h);
    if(!s||h.score<.62||h.inPicture===false||!Number.isFinite(h.sample))continue;
    on=true;
    if(reopen.has(h.id)||!opened.has(h.id)||!s.open)continue;
    state='aim';
    const tip=viewport.host?h.tip:mapped(...h.tip);
    const steady=!viewport.host&&tip&&hover?.id===h.id&&hover.index&&hover.n>=2&&
      t>=hover.last&&t-hover.last<.21&&h.sample>hover.sample&&h.sample-hover.sample<=210&&
      closest(tip,pickReach(),3,hover.p)===hover.p;
    const p=tip&&(atPerch(tip,t)||closest(tip,pickReach(),3))||(steady&&hover.p)||closest(s.palm,.84,3);
    if(!p&&!viewport.host&&hover?.id===h.id)hover=null;
    if(p){
      const index=!!tip&&closest(tip,pickReach(),3,p)===p;
      // When another seat overlaps an ambiguous fingertip, an unrelated
      // palm highlight would promise the wrong guest. Wait for a clear aim.
      if(!viewport.host&&tip&&!index&&closest(tip,pickReach())&&p!==perched){
        if(hover?.id===h.id)hover=null;
        continue;
      }
      found={id:h.id,p,sample:h.sample,sparse:sparseHand(h)||slowPalm(h),index,tip};state='ready';break;
    }
  }
  if(found){
    const held=found.id===hover?.id&&found.p===hover.p&&found.sample>=hover.sample&&
      t-hover.last<(found.sparse&&hover.sparse ? .255 : .19);
    if(!held)hover={...found,at:t,last:t,n:1};
    else if(found.sample!==hover.sample){Object.assign(hover,found,{last:t,hidden:false});hover.n++;}
    // A clear palm can settle a tie between two seats under one index.
    // Keep the four-pixel stability margin only if that same guest also
    // wins under the finger. A distant palm hint never binds a pinch.
    const invite=opened.get(found.id);
    if(!viewport.host&&invite&&hover.n>=2&&found.index&&invite.at===t){
      invite.lit=found.p;invite.sample=found.sample;
      if(viewport.cam&&activeLayout==='clear'){
        invite.tip=found.tip;invite.hit=found.p.hit;
      }
    }
  }else if(!list.length||!hover||t-hover.last>.21)hover=null;
  if(on){touchAt=t;touchState=state;}
}
function palmPass(list,t,observedAt){
  for(const [id,r] of palmRest)if(!list.some(h=>h.id===id)){
    r.need=false;
    if(t>=r.until)palmRest.delete(id);
  }
  for(const [id,v] of handsById){
    // A skipped detector pass may bridge one short interval. A measured
    // miss, block or camera cut must discard the dwell immediately.
    const pending=viewport.host&&v.restOnly&&observedAt==null;
    if(t-v.t>(v.sparse ? .255 : .168)||!pending&&!list.some(h=>h.id===id))handsById.delete(id);
  }
  for(const h of list){
    const s=shape(h);
    const explicit=viewport.pickup===true;
    if(!s||h.inPicture===false||explicit&&!(h.score>=.62&&Number.isFinite(h.sample))){
      handsById.delete(h.id);continue;
    }
    const sample=h.sample??t,prev=handsById.get(h.id);
    if(prev?.sample===sample)continue;
    const tip=viewport.host?h.tip:h.tip&&mapped(...h.tip);
    // A pointed finger taps at its tip. A broad slap or invitation still
    // uses the palm. Start a fresh path when changing contact surfaces.
    const pointing=!!(explicit&&tip&&h.pose==='point'&&!h.pinch&&!h.closing);
    const pt=pointing?tip:s.palm;
    const d=tip&&distance(tip,pt),k=d>0?Math.min(.60,24/d):0;
    const pad=k?{x:pt.x+(tip.x-pt.x)*k,y:pt.y+(tip.y-pt.y)*k}:pt;
    const sparse=sparseHand(h)||slowPalm(h),slow=sparse&&prev?.sparse,limit=slow ? .255 : .145;
    const restOnly=sparse&&(!!viewport.host||pairedHands.has(h));
    const q={...pt,pad,t,sample,sparse,restOnly,side:h.measuredSide,measured:h.measured,flat:s.flat,pointing,trail:[]};handsById.set(h.id,q);
    if(!prev||prev.side!==h.measuredSide||prev.pointing!==pointing||t-prev.t>limit||t<=prev.t)continue;
    const dt=(viewport.host||slow)?(sample-prev.sample)*.001:t-prev.t,dy=pt.y-prev.y,dx=pt.x-prev.x;
    if(dt<.005||dt>limit||Math.hypot(dx,dy)>Math.min(114,11+dt*1750))continue;
    if(viewport.host&&wristTravel(prev.measured,h.measured)>Math.min(1.26,.225+dt*13))continue;
    // Pair and rig grace is for still contact only. Never stitch together a
    // fast swipe or a tap across skipped observations.
    const extended=(restOnly||prev.restOnly)&&(dt>.145||t-prev.t>.145);
    if(extended&&Math.abs(dt-(t-prev.t))>.055)continue;
    if(!extended&&(pointing||s.flat&&prev.flat)){
      const trail=q.trail=prev.trail;
      trail.push({x:prev.x,y:prev.y,pad:prev.pad,t:prev.t,sample:prev.sample,measured:prev.measured});
      while(trail.length>2&&(trail[0].t<t-.14||trail.length>18))trail.shift();
      const start=trail[0],elapsed=(viewport.host||slow)?(sample-start.sample)*.001:t-start.t,vx=pt.x-start.x,vy=pt.y-start.y;
      // The portrait is taller than it is wide. A measured downward tap
      // crosses less of the wrist's normalized range than a side swipe.
      const vertical=vy>Math.abs(vx)*.93;
      // Two distinct, similarly-sized steps in the same direction. A
      // single bad falling sample or a hand reappearing cannot make a hit.
      const part=vertical?dy/vy:dx/vx;
      const deliberate=!slow||part>=.25&&part<=.75&&elapsed<=.51;
      // Easy touch reads slaps and hits itself, at real speeds. Here a pointed finger may still tap.
      if(deliberate&&t>nextPress&&elapsed>=.070&&trail.length>=2&&(pointing||!easy||!explicit)&&
        (!viewport.host||elapsed<.29&&wristTravel(start.measured,h.measured)>(vertical ? .32 : .46)*elapsed)){
        const speed=vx/elapsed;
        if(!pointing&&Math.abs(speed)>340&&Math.abs(vx)>Math.abs(vy)*1.32&&dx*vx>0){
          const p=sweptSeat(start,pt)||sweptSeat(start.pad,pad);
          if(p){
            launch(p,t,'slap',clamp(speed*.78,-520,520),clamp(vy/elapsed*.3-213,-350,-132));
            nextPress=t+.84;occupiedUntil=t+.22;handsById.clear();return true;
          }
        }
        if(vy/elapsed>181&&vertical&&dy>0){
          const p=closest({x:pt.x,y:pt.y+(pointing?0:7)},.54,explicit?3:0)||(dy>32&&sweptSeat(prev,pt));
          if(p&&start.y<p.hit.y-.15*p.hit.h&&pt.y>p.hit.y-.37*p.hit.h){
            p.front=true;p.action={kind:'press',at:t};focusFor(p,t,1.85);
            nextPick=t+.34;nextPress=t+.94;occupiedUntil=t+.22;handsById.clear();return true;
          }
        }
      }
    }
    // 19 Dec (L4, owner: "if I hold down open palm next to the Mochis one of them will jump on my hand"): on a 3D host
    // too. Only an OPEN, STILL palm resting ON a guest (the same contact and speed test as the camera path), held 0.5 s
    // of continuous samples, invites that guest to hop onto it. A moving palm (a power, a wave, a slap) never does.
    // Review M1: on a 3D host the hop takes the hand-gestures 'open' pose ONLY, never 'palmup'. 'palmup' (palm to the
    // ceiling) is the flame / "lift" power's own gesture (v9/hand-powers.js:454 reads nothing else), so the two never
    // fire together. Review M2: one hop per rest. After a hop, and again when the guest leaves that hand, the same hand
    // must leave the pose or move off the crowd, and 6 s must pass, before it can invite again.
    if(pointing||!powers()&&!explicit||easy&&explicit)continue;
    const still=Math.hypot(dx,dy)/dt<95;
    const offered=viewport.host?h.open===true&&!h.canPick&&!h.pinch&&h.pose==='open':
      h.pose==='palmup'&&h.poseFor>.22||explicit&&s.flat&&s.open&&h.pose==='open';
    const rest=palmRest.get(h.id);
    const p=offered&&still&&closest({x:pt.x,y:pt.y+(explicit?6:16)},.84,explicit?3:0);
    if(rest?.need&&(rest.origin ? !offered||distance(rest.origin,pt)>30 : !p))rest.need=false;
    if(p&&!(rest&&(rest.need||t<rest.until))){
      q.guest=p;q.start=prev.guest===p?prev.start:t;
      if(t-q.start>(viewport.host||explicit ? .50 : .34)){
        hold(p,h,pt,t,'palm',!!viewport.host);
        if(viewport.host||explicit){palmRest.set(h.id,{until:t+6,need:true});carry.byPalm=true;}
        return true;
      }
    }
  }
  return false;
}
let lastPickupAt=-Infinity,warmTarget=null;
// Easy touch (js/mochi/touch.js). The rules above still own every guest. This is only a kinder pair of eyes.
const mayPick=t=>viewport.pickup===true&&enabled()&&!blocked()&&!fitting&&!carry&&!chewing&&!plannedShot&&!activated(t)&&
  t>=nextPick&&!root.document?.hidden&&!root.RVHostDance?.status?.()?.handsBlocked;
let easy=null,shownFace=null;
try{
  easy=root.RVMochiTouch?.create?.({people,free:p=>(movable(p)||p.action?.kind==='press'&&p.action.at+.45<stamp())&&plannedShot?.p!==p,sits,carry:()=>carry,mayPick,
    mayHit:t=>mayPick(t)&&t>nextPress,
    casting:()=>!!(root.RVHandSpells?.owns?.()||root.RVHandSpells?.hint?.()||root.RVHandSpells?.picture?.()?.hands?.length),
    take(p,h,pt,t,kind){hold(p,{...h,id:h.id??'near',measuredSide:h.side,whole:false},pt,t,kind,true);carry.byPalm=kind==='palm';if(viewport.host)carry.drawPalm=h.palm;},
    struck(t){nextPress=t+.6;nextPick=t+.45;occupiedUntil=t+.22;handsById.clear();},
    slap:(p,t,vx,vy)=>{const wait=nextPick;launch(p,t,'slap',vx,vy);nextPick=Math.max(wait,t+.29);},
    press(list,t){for(const p of list){p.front=true;p.action={kind:'press',at:t};}focusFor(list[0],t,1.85);nextPick=t+.34;nextPress=t+.5;occupiedUntil=t+.22;handsById.clear();},
    loosen(q,t){if(carry===q&&!q.cut)release(t,true,true);},slot:bestSlot,slotGap:slotDistance,sit:sitDown,
    eat:(p,m,t)=>startBite(p,m,t),
    toss(p,v,t){launch(p,t,'toss',clamp(v.vx*.74,-510,510),clamp(v.vy*.7-90,-550,150),v.vy<-375&&Math.abs(v.vy)>Math.abs(v.vx)*1.15);nextPress=t+.38;occupiedUntil=t+.17;carry=null;},
    // The last lips the camera saw stay in place while a hand covers them.
    mouth(t){
      const m=fresh(t),live=liveMouth(t);
      if(live&&!live.hidden){shownFace={...live,t};return {...live,live:true};}
      if(m?.hidden||!m){const o=shownFace;if(!o||t-o.t>2.6)return null;return {...o,...(m?{x:m.x,y:m.y,unit:m.unit}:null),t,open:o.open,hidden:m?.hidden===true||faceGone,live:false};}
      return null;
    }})||null;
}catch(_){easy=null;}
let faceGone=false;
// Bare hand points, before any reader asks for a whole, settled hand. True: this hand is with the Mochis.
function reach(raw,aspect,sample,t){
  if(!easy||viewport.host||viewport.pickup!==true||!enabled()||blocked())return false;
  return easy.see(root.RVMochiTouch.fromRaw(raw,aspect,Number.isFinite(sample)&&sample>0?sample:t*1000,mapped),t);
}
function hostReach(id,list,t){
  if(!easy||!id||id!==viewport.host||viewport.pickup!==true||!enabled()||blocked()||stale)return false;
  return easy.see(list,t);
}
function keepGrip(t){
  const q=carry,go=q&&easy?.carryOn(q,t);
  if(!go||q.cut)return false;
  if(go.open){release(t,true,true);return true;}
  const h=go.tr.h,pt=go.pt,dt=Math.max(.016,t-q.last),k=1-Math.exp(-dt/.069);
  q.regrip=q.openAt=q.relax=q.closing=null;q.placing=false;forgetMotion(q,t);
  q.vx+=((pt.x-q.tip.x)/dt-q.vx)*k;q.vy+=((pt.y-q.tip.y)/dt-q.vy)*k;
  q.tip=pt;q.last=q.seen=t;q.sample=h.sample;q.palm=null;q.slip=0;
  if(viewport.host){q.drawPalm=h.palm;q.measured=h.measured||q.measured;placeAtHand(q,q.p.action,t);}
  else{
    q.goalX=clamp(pt.x,10,350);q.goalY=clamp(pt.y+q.offset,q.p.seat.h*.52,635);
  }
  return true;
}
function hands(snap,t,report){
  if(!enabled()||viewport.host)return false;
  if(blocked()){cancel();return false;}
  let clean=(snap?.spellPair||snap?.hands||[]).filter(h=>h?.on&&h.seen&&!h.held&&!h.moving&&h.score>=.48&&h.pinchAt&&h.tip);
  const pair=viewport.pickup===true&&separateHands(clean)?clean:null;
  if(pair)for(const h of pair)pairedHands.add(h);
  // Charging one fist must not erase a separate hand's measured open
  // before its pinch. An observation alone cannot grab, swat or aim.
  if(snap?.spellPair)clean=pair?.some(h=>h.pose==='fist'||h.pose==='point')?
    pair.filter(h=>h.pose==='open'&&h.f?.gap>.5):[];
  // Never lend a pre-gap open to a reacquired track (reader IDs can restart).
  if(viewport.pickup===true){
    if(t<=lastPickupAt||t-lastPickupAt>.255){opened.clear();precision.clear();handsById.clear();}
    lastPickupAt=t;
    // The visual reader deliberately retains an ID on brief hand changes.
    // Never transfer an invitation, swipe or unfinished pinch with that ID.
    for(const [id,q] of opened)if(!clean.some(h=>h.id===id&&h.measuredSide===q.side&&
        h.whole&&h.score>=.62&&!h.ambiguous&&h.inPicture!==false)){
      opened.delete(id);precision.delete(id);handsById.delete(id);
      if(hover?.id===id)hover=null;
    }
  }
  // Remember a measured open during appearance only over this guest.
  // The smoother may need a second sample to follow the closing fingers.
  // Carry this short credit through adjacent frames, never across gaps,
  // other tracks, palm hits, menu activity or a change of guest.
  const warm=snap?.pickupOpen,prior=warmTarget;
  warmTarget=null;
  if(viewport.cam&&viewport.pickup===true&&!snap?.spellPair&&!carry&&!chewing&&
      !plannedShot&&!activated(t)&&t>=nextPick){
    if(warm&&!clean.length&&!reopen.has(warm.id)){
      const tip=mapped(...warm.tip),p=tip&&closest(tip,pickReach(),3);
      if(p)warmTarget={p,id:warm.id,side:warm.measuredSide,at:t,last:t,sample:warm.sample};
    }else if(prior&&clean.length===1&&t>prior.last&&t-prior.last<=.255&&t-prior.at<.85){
      const h=clean[0];
      if(h.id===prior.id&&h.measuredSide===prior.side&&!reopen.has(h.id)&&!h.ambiguous&&h.whole&&h.score>=.75&&h.score<=1&&
          h.sample>prior.sample&&h.sample-prior.sample<=255&&h.inPicture!==false&&
          (closeTips(h)||h.pose==='pinch'&&h.f?.gap<=.375||
            t-prior.at<.18&&h.pose==='relaxed'&&h.f?.gap<.46)){
        const at=mapped(...h.pinchAt);
        if(at&&closest(at,pickReach(),3)===prior.p)warmTarget={...prior,last:t,sample:h.sample};
      }
    }
  }
  observeOpen(clean,t);
  if(snap?.spellPair){precision.clear();handsById.clear();hover=null;return false;}
  indicate(clean,t);
  // Two measured hands can disagree. Give the private hint to the one
  // holding or targeting a guest. Never choose a grip from this hint.
  if(typeof report==='function'&&pair&&viewport.cam&&!root.document?.hidden&&!chewing&&!plannedShot&&!activated(t)){
    const id=carry?.id??(hover?.sample===pair[0].sample?hover.id:null);
    const targets=pair.filter(h=>{
      if(id!=null)return id===h.id;
      const pt=mapped(...h.pinchAt);
      return pt&&(atPerch(pt,t)||closest(pt,pickReach(),3));
    });
    if(targets.length===1)report(targets[0]);
  }
  // A straight index touching the thumb may still read "open" on the
  // powers reader. A curved grip can read relaxed. Only the guest under the tips can accept it,
  // after a measured open then three fresh close samples on the same guest.
  // Leave the shared gesture vocabulary, powers and menus unchanged.
  for(const [id,q] of precision){
    if(carry||chewing||plannedShot||activated(t)||!clean.some(h=>h.id===id)||t-q.last>(q.sparse ? .255 : .225))precision.delete(id);
  }
  if(carry){
    if(focus?.i===carry.p.i)focus.until=Math.max(focus.until,t+.6);
    let hand=clean.find(h=>h.id===carry.id&&h.measuredSide===carry.side);
    if(easy&&viewport.pickup===true){
      if(!hand&&(hand=easy.adopt(carry,clean.filter(h=>h.whole),t,h=>mapped(h.x,h.y)))){carry.id=hand.id;carry.side=hand.measuredSide;carry.palm=null;}
      if(hand&&shape(hand))follow(hand,t);
      else if(!keepGrip(t))lostGrip(carry,t);
      if(carry)easy.bring(carry,t);
      return true;
    }
    if(hand)follow(hand,t);
    else lostGrip(carry,t);
    return true;
  }
  if(chewing||plannedShot)return true;
  if(activated(t)){
    for(const h of clean)if(pointAt(h,snap,t))break;
    return true;
  }
  if(!pickup()||t<nextPick)return false;
  const near=[];let reaching=false;
  for(const h of clean){
    const early=warmTarget?.id===h.id&&warmTarget.sample===h.sample;
    const allowed=!reopen.has(h.id)&&h.whole&&(viewport.pickup!==true||t-opened.get(h.id)?.at<1.5&&h.score>=.62||early);
    const regular=allowed&&h.pose==='pinch'&&h.f?.gap<=.375;
    const straight=allowed&&closeTips(h);
    if(!regular&&!straight){precision.delete(h.id);continue;}
    const pt=mapped(...h.pinchAt),perchTarget=pt&&atPerch(pt,t);
    let p=perchTarget||(pt&&closest(pt,pickReach(),3));
    // Closing a thumb moves the midpoint several pixels sideways even when
    // the index stays on the guest. Resolve a crowded row by the finger that
    // lit it. The measured midpoint must still be inside normal reach.
    const invite=opened.get(h.id),lit=invite?.lit;
    if(pt&&!perchTarget&&lit&&viewport.pickup===true&&h.sample>invite.sample&&
       h.sample-invite.sample<=850&&h.inPicture!==false&&!h.ambiguous&&
       lit.hit?.visible){
      const tip=mapped(...h.tip);
      // A stationary index can sit on a silhouette seam. Retain a
      // confirmed light only while both it and the guest stay within
      // the existing three-pixel ambiguity margin.
      const still=tip&&invite.tip&&distance(tip,invite.tip)<3&&distance(lit.hit,invite.hit)<3;
      if(tip&&(still||closest(tip,pickReach(),3,lit)===lit)){
        if(distance(pt,lit.hit)<=Math.max(17,lit.hit.h*pickReach()))p=lit;
        // The index still points at the lit guest but the thumb closed
        // across a gap. Wait for contact instead of lifting the neighbour.
        else if(viewport.cam&&activeLayout==='clear')p=null;
      }
    }
    if(!p||early&&p!==warmTarget.p){precision.delete(h.id);continue;}
    if(regular&&!(h.poseFor>=.08)){precision.delete(h.id);reaching=true;continue;}
    if(straight){
      const sparse=sparseHand(h);
      let q=precision.get(h.id);
      if(!q||q.p!==p||q.side!==h.measuredSide||h.sample<q.sample||h.sample-q.sample>(sparse&&q.sparse ? 255 : 225)){
        precision.set(h.id,{p,sparse,side:h.measuredSide,sample:h.sample,start:h.sample,last:t,at:t,count:1});continue;
      }
      if(h.sample===q.sample)continue;
      q.sparse=sparse;q.sample=h.sample;q.last=t;q.count++;
      if(q.count<3||h.sample-q.start<120||t-q.at<.11)continue;
    }
    precision.delete(h.id);
    near.push({h,p,pt,d:distance(pt,p.hit)});
  }
  if(near.length){
    const z=near.sort((a,b)=>a.d-b.d)[0];
    opened.delete(z.h.id);hold(z.p,z.h,z.pt,t,'pinch');return true;
  }
  if(reaching||precision.size)return true;
  return palmPass(clean.filter(h=>!reopen.has(h.id)&&(viewport.pickup!==true||opened.has(h.id)||h.pose==='point')),t);
}
// Identity stays in the verified roster. The 3D host receives only anonymous
// expression weights and the direction in which to look. A pending pickup
// holds the actual viewer object, never a seat number that can be reused.
function hostBusy(id){
  return !!(id&&viewport.host===id&&busy());
}
// The extension is available only on a full-body, tracked host. Work from
// stable seats, not the bounce of ears or the height of a tap celebration.
// Never send the selected seat index or any identity to the 3D host.
function invitation(h){
  const r=h.ray;
  if(!r||(!h.open&&!h.canPick&&!(h.closing&&aim?.id===h.id)))return null;
  if(h.canPick&&gripAt[h.id]===h.grip&&contact?.id!==h.id)return null;
  const available=p=>movable(p)&&p.hit?.visible&&p!==plannedShot?.p;
  // A guest that has left its seat for an act is aimed at where it is drawn.
  const place=p=>p.antic&&p.hit?p.hit:{x:p.seat.x,y:p.seat.y-.53*p.seat.h,h:p.seat.h};
  let low=Infinity,high=-Infinity;const seated=people.some(p=>available(p)&&!p.antic);
  for(const p of people)if(available(p)&&!(seated&&p.antic)){
    const y=place(p).y;
    low=Math.min(low,y);high=Math.max(high,y);
  }
  if(!Number.isFinite(low))return null;
  const y=M.mix(low,high,r.depth),x=r.x+(y-r.y)*r.k;
  if(x<-10||x>370)return null;
  let choice=null,best=Infinity,second=Infinity;
  for(const p of people){
    if(!available(p))continue;
    const c=place(p),dy=c.y-r.y;
    if(dy<29)continue;
    const keep=aim?.p===p&&aim.id===h.id;
    const d=Math.hypot(x-c.x,.87*(c.y-y))-(keep?5:0);
    if(d>clamp(.40*c.h+dy*.069,23,43))continue;
    if(d<best){second=best;best=d;choice=p;}else if(d<second)second=d;
  }
  if(h.closing&&choice!==aim?.p)return null;
  return choice&&second-best>=3.5?{h,p:choice,d:best,far:true}:null;
}
function hostFrame(id,list,head,t,observedAt,cut=false,picture=null){
  if(!id||id!==viewport.host||!enabled())return null;
  if(blocked()||stale){
    aim=fingertip=streak=null;
    if(hostBusy(id))cancel();
    return null;
  }
  mouthFrame(head?{...head,t}:null,t);
  releaseIndex(list);
  if(!cut){observeOpen(list,t);indicate(list,t,observedAt);}else hover=null;
  if(cut||!list.length)fingertip=streak=null;
  if(cut){
    // The hit area was painted under the last camera. Don't let that
    // rectangle finish a pickup, or a lens shift count as a palm sweep.
    handsById.clear();aim=contact=point=null;
    if(perched){perched.hit=null;perched.action.aligned=true;}
    if(chewing&&head)locateBite(chewing.action,head,t,true);
  }
  if(carry){
    if(cut){
      reframeGrip(carry,t);
      if(!carry)return null;
    }
    const hand=list.find(h=>h.id===carry.id);
    if(hand)follow(hand,t);
    else if(!keepGrip(t)){
      if(observedAt>carry.sample||t-carry.seen>carry.grace)lostGrip(carry,t);
      if(carry)followPicture(carry,t,picture);
    }
    if(carry&&easy&&!carry.cut)easy.bring(carry,t);
    if(carry){
      const q=carry,a=q.p.action;
      if(q.cut)return null;
      if(focus?.i===q.p.i)focus.until=Math.max(focus.until,t+.6);
      const age=t-q.since;
      const k=M.ease(age/.19),wave=Math.sin(2*Math.PI*(music.phase-.15));
      const eye=head?.eyes,d=q.direct||a;
      const dx=eye?clamp((d.x-eye.x)/Math.max(35,head.unit*1.85),-1,1):0;
      const dy=eye?clamp((d.y-.58*q.p.seat.h-eye.y)/Math.max(35,head.unit*2),-1,1):0;
      a.turnTo=dx;a.smile=head?.smile||0;
      const surprise=clamp(a.eyes||0);
      return {look:k,dx,dy,smile:.24+.085*music.blend*(1+wave)+.13*surprise,
        brow:.055+.18*Math.exp(-((age-.31)**2)/.042)+.21*surprise};
    }
  }
  // The native mouth may finish easing out after launch. Give it just the
  // motion clock, never a reference to the guest or its flight position.
  if(chewing?.action)return {chew:M.chewing(t-chewing.action.at),chewAt:chewing.action.at};
  if(plannedShot)return null;
  if(activated(t)){
    contact=null;
    const h=list.find(h=>h.point>.55);
    if(h)pointFrom(h,h.tip,h.base,t);
    else if(point&&observedAt>point.sample)point=null;
    return null;
  }
  if(!pickup()||t<nextPick)return null;
  list=list.filter(h=>!reopen.has(h.id));
  const near=[];
  for(const h of list){
    if(!h.canPick||gripAt[h.id]===h.grip&&contact?.id!==h.id)continue;
    const lock=contact?.id===h.id&&contact.grip===h.grip&&!contact.far?contact.p:null;
    // A fighter rolls on between two camera samples. Once touched it stays
    // the one being taken, as long as it is still within reach of the hand.
    const caught=lock?.antic&&movable(lock)&&lock.hit?.visible&&distance(h.pin,lock.hit)<Math.max(48,lock.hit.h)?lock:null;
    const p=caught||atPerch(h.pin,t)||closest(h.pin,pickReach(),3,lock,clamp(num(h.padRadius,0),0,15));
    if(p)near.push({h,p,d:distance(h.pin,p.hit)});
  }
  // An actual pinch on the crowd or perch outranks either arm's invitation.
  if(!near.length){
    for(const hand of list){
      const candidate=invitation(hand);
      if(candidate)near.push(candidate);
    }
  }
  if(near.length)fingertip=streak=null;
  near.sort((a,b)=>Number(b.h.canPick)-Number(a.h.canPick)||a.d-b.d);
  if(!near.length||near[1]&&near[1].h.canPick===near[0].h.canPick&&near[1].d-near[0].d<3){
    // A resting bob can briefly move the edge of a thumbnail outside the
    // pinch. Reserve only that person's existing contact while it settles.
    // Fresh evidence must start over. Never transfer the gesture to a
    // different guest, hand, or someone newly assigned to the same seat.
    if(contact){
      const hand=list.find(h=>h.id===contact.id);
      if(t-contact.last<=contact.grace&&(!hand||hand.pinch&&hand.grip===contact.grip)){
        if(observedAt>contact.sample)contact.retry=true;
        return null;
      }
    }
    contact=aim=null;
    if(!near.length){
      if(cut||palmPass(list,t,observedAt)||!powers())fingertip=streak=null;
      else fingerPulse(list,head,t);
    }
    return null;
  }
  const {h,p,far=false}=near[0];
  if(far){
    if(!aim||aim.id!==h.id||aim.p!==p||t-aim.last>aim.grace){
      aim={grace:gripGrace(h),id:h.id,p,at:t,last:t,sample:h.sample,count:1};
    }else if(aim.sample!==h.sample){
      aim.sample=h.sample;aim.last=t;aim.count++;
    }
    // A hover is visual only. It must not claim either hand or prevent FX.
    if(!h.canPick){contact=null;palmPass(list,t,observedAt);return null;}
  }else aim=null;
  if(gripAt[h.id]!==h.grip){
    gripAt[h.id]=h.grip;handsById.clear();
    contact={id:h.id,grip:h.grip,p,far,at:t,last:t,sample:h.sample,first:h.sample,count:1,grace:gripGrace(h)};return null;
  }
  if(!contact||contact.id!==h.id||contact.p!==p||contact.far!==far||t-contact.last>contact.grace||
    h.sample-contact.sample>336){
    contact=aim=null;return null;
  }
  if(contact.sample>=h.sample)return null;
  if(contact.retry){
    contact.retry=false;contact.first=h.sample;contact.at=t;contact.count=0;
  }
  contact.sample=h.sample;contact.last=t;contact.count++;
  if(contact.count>=(far?3:2)&&h.sample-contact.first>=(far?175:78)){
    hold(p,h,h.pin,t,'pinch',far);contact=null;
  }
  return null;
}
function face(f,names,m){
  if(carry?.compact)forgetCompactBite(carry);
  if(!visible()||!viewport.stage||viewport.host)return;
  if(!f?.lm||!m||!Number.isFinite(m.x+m.y+m.unit)||m.unit<=0){
    mouthFrame(null,stamp());
    if(carry){carry.biteAt=null;carry.bites=0;}
    return;
  }
  const open=clamp(num(m.open,num(f.bs?.[names?.indexOf('jawOpen')])));
  // A repeated sensor exposure is not another bite, even when reprojected by a mask.
  const t=stamp();
  // Source-tagged raw frames use the normalized worker epoch even on Face Cam.
  const captureClock=f.source==='phone'||f.source==='webcam'?'performance':f.captureClock;
  mouthFrame({x:m.x,y:m.y,unit:m.unit,open,t,captureClock,sample:viewport.cam?m.sample:f.at},t);
}
// A live picture can borrow the same performance curve as the two rigs.
// Keep the viewer, gesture state and raw camera measurements in their owners.
function cameraChew(){
  if(!viewport.cam||viewport.host||!enabled()||!chewing||blocked())return null;
  const a=chewing.action,t=stamp();
  if(a?.kind!=='eat'||!fresh(t)||t<a.at||t>=a.at+M.chewEnd)return null;
  return M.chewing(t-a.at);
}
// The procedural mask reads lip and cheek positions. Morph-capable avatars
// can also read the scores. Copy only the presentation frame. The originals
// must keep driving the user's mouth, Fire and expression recognition.
const lipIn=[95,88,178,87,14,317,402,318,324];
const lipOut=[146,91,181,84,17,314,405,321,375];
const cheekPairs=[[205,425],[187,411],[207,427],[216,436],[206,426],[36,266],[101,330],[50,280]];
function animateFace(f,names){
  const a=chewing?.action;
  if(!a||a.kind!=='eat'||viewport.cam||!f?.lm||!f.bs||!names)return f;
  const m=M.chewing(stamp()-a.at);
  if(!m.active&&!m.push)return f;
  const bs=f.bs.slice(),j=names.indexOf('jawOpen'),k=names.indexOf('cheekPuff');
  if(j>=0)bs[j]=clamp(M.mix(bs[j],m.jaw,Math.max(m.active,m.push)));
  if(k>=0)bs[k]=clamp(Math.max(bs[k],m.puff));
  const lm=f.lm.slice();
  if(lm.length<468*3)return {...f,bs};
  const width=f.w>0?f.w:1,height=f.h>0?f.h:1;
  const ux=(lm[263*3]-lm[33*3])*.635,uy=(lm[263*3+1]-lm[33*3+1])*.635;
  const axisX=ux*width,axisY=uy*height,span=Math.hypot(axisX,axisY);
  if(!Number.isFinite(span)||span<.01)return {...f,bs};
  const vx=-axisY/width,vy=axisX/height;
  const separation=(-(lm[42]-lm[39])*width*axisY+(lm[43]-lm[40])*height*axisX)/(span*span);
  const open=clamp((.012+.29*m.jaw-separation)*Math.max(m.active,m.push),-.084,.128);
  const lift=(i,w)=>{lm[i*3]+=w*vx;lm[i*3+1]+=w*vy;};
  for(let n=0;n<lipIn.length;n++){
    const w=open*Math.sin(Math.PI*(n+1)/(lipIn.length+1));
    lift(lipIn[n],w);lift(lipOut[n],w*.81);
  }
  for(const i of [18,175,199,200,152])lift(i,open*.39);
  for(let n=0;n<cheekPairs.length;n++)for(const side of [0,1]){
    const i=3*cheekPairs[n][side],sign=side?1:-1;
    const d=.09*m.puff*(1+.17*sign*m.side)*(1-n*.084);
    lm[i]+=ux*d*sign;lm[i+1]+=uy*d*sign;lm[i+2]-=d*span/width*.71;
  }
  return {...f,lm,bs};
}
// Two short damped springs, independent of the tracker frame rate. The eyes
// follow the body with a small lag, then settle as the ears spring back.
function compress(q,a,dt){
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
  for(let i=0;i<steps;i++){
    q.bodySpeed+=h*((q.target-a.squeeze)*1280-43*q.bodySpeed);
    a.squeeze=clamp(a.squeeze+q.bodySpeed*h,-.13,1.12);
    const goal=M.ease((a.squeeze-.23)/.73);
    q.eyeSpeed+=h*((goal-a.eyes)*1890-44*q.eyeSpeed);
    a.eyes=clamp(a.eyes+q.eyeSpeed*h,0,1.14);
  }
}
function move(t,dt){
  for(const [id,q] of precision)if(t-q.last>(q.sparse ? .255 : .225))precision.delete(id);
  visitShoulder(t);shoulderMove(t);sitMove(t);easy?.tick(t);
  if(contact&&t-contact.last>contact.grace)contact=null;
  if(aim&&(t-aim.last>aim.grace||!movable(aim.p)))aim=null;
  if(armedUntil&&armedUntil<=t)disarm();
  driftPulse(t);
  if(plannedShot&&t>=plannedShot.at){
    const {p,vx}=plannedShot,go=movable(p);plannedShot=null;
    if(go)launch(p,t,'pop',vx,-343);
  }
  if(power&&t-power.at>.45)power=null;
  if(focus&&t>=focus.until)focus=null;
  if(carry){
    const q=carry,a=q.p.action;
    if(t-q.seen>keeps(q,t))release(t,false);
    else if(q.drawPalm||q.goalX!=null){
      if(a.kind==='pinch')compress(q,a,dt);
      const f=1-Math.exp(-dt/.037);
      a.vx=M.mix(a.vx,q.vx,f);
      if(q.drawPalm)placeAtHand(q,a,t);
      else{
        const ahead=clamp(t-q.last,0,.044)*.69;
        a.x=M.mix(a.x,q.goalX+clamp(q.vx*ahead,-9,9),f);
        a.y=M.mix(a.y,q.goalY+clamp(q.vy*ahead,-9,9),f);
      }
    }
  }
  for(const p of people){
    if(p.replyHelp||p.action?.kind==='retort')replyTick(p,t);
    const a=p.action;if(!a)continue;
    if(a.kind==='enter'&&a.offer!=null&&t>=a.at)chooseEntrance(p,a,t);
    if(a.emerge&&(lessMotion?.matches||blocked())){p.action=null;p.hit=null;continue;}
    if(a.emerge&&t-a.at>.96)delete a.emerge;
    const age=t-a.at;
    if(a.kind==='eat'){
      const m=fresh(t);
      // Read the final projected mouth once on release, then leave the
      // flight in screen space even while the host keeps moving.
      if(m&&chewing===p&&!a.launched)locateBite(a,m,t);
      if(viewport.cam&&chewing===p&&age>=M.spitAt&&!a.launched){
        // Lock the launch in picture space. If the host crossed the frame
        // while chewing, send the guest across the longer side of the shot.
        a.launched=true;
        a.sign=a.x<165?1:a.x>195?-1:a.sign;
        a.endX=a.sign>0?409:-49;
        a.travel=clamp(Math.abs(a.endX-a.x)/389,.53,.95);
      }
      if(age>=M.spitAt&&!a.thump){
        // One soft thump where it lands, through the same three a second as all the others.
        a.thump=true;const to=M.landing(a,p.seat);mischief?.thump(p,a.at+M.spitAt+M.flyOut,to.x,to.y-.06*to.h,.62*to.h);
      }
      if(age>=(viewport.cam?M.chewEnd:M.spitAt)&&chewing===p)chewing=null;
      // The guest flies home to its own seat and lands there. Nothing re-enters.
      if(age>M.spitAt+a.travel+M.dizzy)p.action=null;
      continue;
    }
    if(a.kind==='faint'&&age>1.48){p.action=null;p.hit=null;}
    else if(['toss','beam','pop','slap'].includes(a.kind)&&age>a.duration+.075){
      p.action={kind:'enter',at:t};
    }else if((a.kind==='drop'&&age>a.duration+.19)||(a.kind==='enter'&&(a.big?t>a.wave.end+SHRINK+.1:age>1.69))||(a.kind==='press'&&age>.97)){
      p.action=null;
    }
  }
}
// The dressed skeleton and this layer used to submit two independent
// animation callbacks. On some loads the bunny drew before the wrist
// and kept that ordering all evening. A native host now paints the crowd
// immediately after its own picture. If that host stops, give the normal
// crowd loop its draw slot back on the following refresh.
let lastDisplay=null;
function resumeCrowd(){frame=root.requestAnimationFrame(paint);}
function afterHost(id){
  if(!id||viewport.host!==id||!viewport.stage||!frame||!visible()||!art||!ctx)return;
  root.cancelAnimationFrame(frame);
  const refresh=root.document?.timeline?.currentTime;
  if(refresh!=null&&lastDisplay===refresh){
    // A free-running draw already happened on this transition frame.
    frame=root.requestAnimationFrame(resumeCrowd);
    return;
  }
  paint(true);
}
// SHOW 3.1 (perf2): the crowd surface for the host's private stage monitor, only while test Mochis are on stage. Test
// Mochis never share the stage with a viewer (receive() removes them on the first real guest), so no viewer is copied.
function testPicture(id){
  return practice&&!roomLive&&tests>0&&!guests.size&&people.length>0&&people.every(p=>p.test)&&viewport.shown&&viewport.stage&&performerForPicture()===id&&canvas&&!canvas.hidden?canvas:null;
}
function fittedPicture(id){
  return fitting&&prop&&active()&&id===performerForPicture()&&canvas&&!canvas.hidden?canvas:null;
}
function paint(native){
  frame=0;if(!visible()||!ctx||!art){hide();return;}
  lastDisplay=root.document?.timeline?.currentTime??null;
  const t=stamp(),dt=last<0?1/60:clamp(t-last,0,.09);
  if(expire(t))return;
  if(last>0&&t-last>.68){finishWave=null;cancel();}
  last=t;
  try{
    if(blocked()&&(carry||plannedShot||chewing||armedUntil))cancel();
    move(t,dt);moveRoom(t,dt);moveFinish(t);dance(t,dt);
    // A slip here is noted and the acts go on. Only a second of them in a row clears the room.
    try{doorStep(t);}catch(_){turns=[];}
    if(mischief)try{mischief.tick(t,dt,scene(t));slips=0;}catch(e){mischief.slip(e,t);if(++slips>60){slips=0;for(const p of people)p.antic=p.vibe=null;mischief.clear();}}
    const step=taps.frame(t),cover=!!root.RVStage?.quiet?.();
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,360,640);
    const lit=hover&&!hover.hidden&&hover.n>=2&&t-hover.last<.20&&!carry&&!chewing&&!plannedShot&&!activated(t)&&
      enabled()&&!blocked()&&movable(hover.p)&&hover.p.hit?.visible;
    const hint=aim&&aim.count>=2&&enabled()&&!blocked()&&aim.p.hit?.visible?
      {p:aim.p,amount:M.ease((t-aim.at-.057)/.102),closing:contact?.far?M.ease((t-contact.at)/.175):0}:
      lit?{p:hover.p,amount:M.ease((t-hover.at)/.15),closing:precision.size||contact?1:0}:null;
    // Keep roster ownership and the original expiry while the new lens
    // cannot see the held hand. Suppress its old sprite AND its nameplate.
    const cast=carry?.cut?people.filter(p=>p!==carry.p):people;
    const draw={people:cast,t,beat:music.phase,bounce:music.blend,focus,power,streak:streak?.art,face:fresh(t),aim:easy&&viewport.pickup===true?null:hint,
      touch:easy?easy.light(t,dt):null,guide:guide(t),taps:step.responses,finishWave,quiet:cover&&!music.playing,mischief};
    // SHOW 3.1 WATCH PARTY: null (the crowd exactly as before) unless the stage is in a watch party
    try{draw.watch=root.RVWatchParty?.crowd?.(t,root.document)||null}catch(_){draw.watch=null}
    if(!relay)M.paint(ctx,art,draw);
    else{
      try{
        draw.panic=relayFrame(t);
        M.paint(ctx,art,draw);
      }catch(_){
        // A missing effect must not take the linked audience off screen.
        endRelay();draw.panic=null;
        canvas.width=720;ctx.setTransform(2,0,0,2,0,0);
        M.paint(ctx,art,draw);
      }
    }
    if(tests)try{testMarks(ctx);}catch(_){reset();return;}   // no TEST tag, no test Mochi
    frame=root.requestAnimationFrame(native===true?resumeCrowd:paint);
  }catch(_){
    issue='drawing';retryAfter=t+10;cancel();hide();
  }
}
// The dance count for a Mochi outside the crowd, like the one in the forehead: -1 when
// it is quiet. With nobody on stage the crowd's own loop sleeps, so keep counting here.
let countedAt=-1;
function songBeat(){
  const t=stamp();
  if(t-last>.12||t<last){dance(t,countedAt<0?0:clamp(t-countedAt,0,.09));countedAt=t;}else countedAt=-1;
  return music.playing?music.phase:-1;
}
root.RVMochiLive={receive,status,quickBite,configure,afterHost,retireHost,...(fitting?{fittedMochi,fittedPicture}:{}),...(practice?{testMochi,testPicture}:{}),active,busy,roomReady,roomAction,magicHit,
  greet,arrival,
  // This viewer just wrote something: their name comes up again in a full room.
  heard:uid=>{const p=guests.get(String(uid??''));if(p)p.nameAt=stamp();return !!p;},
  emoji:(text,uid)=>(guests.has(String(uid??''))&&(guests.get(String(uid)).nameAt=stamp()),!!mischief)&&stageGate(stamp())!=='off'&&mischief.emoji(text,String(uid??''),scene(stamp()),stamp()),
  offerRelay,endRelay,relayActive:()=>!!relay?.plan,holding:()=>!!carry,
  release:()=>{
    const t=stamp();
    if(carry){release(t,false);return true;}
    if(!perched)return false;
    const p=perched,from=current(p,t);
    unseat();contact=aim=hover=null;nextPick=t+.33;
    for(const [id,q] of precision)if(q.p===p)precision.delete(id);
    for(const id of ['l','r'])waitForOpen(id);
    p.action={kind:'drop',at:t,from,bank:from.bank,duration:.56,lob:12};
    focusFor(p,t,1.28);return true;
  },disarm,cancel,arm,hands,beam,pulseTarget,projectileTarget,face,reach,hostReach,compactMouth,animateFace,cameraChew,audio,hostFrame,hostBusy,perchFrame,perched:()=>!!perched||sitters.size>0,beat:songBeat};
})(globalThis);
