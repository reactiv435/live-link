// A single consumer of the host's already-validated play. No second counter,
// socket, storage, website request or microphone. Hype belongs to LIVE Link.
// A raw like can illuminate a fixture but can never add points to a song.
(function (root) {
  'use strict';
  const art=root.RVHypeArt;
  if(!art)return;
  const now=()=>performance.now(),clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  const vote=root.RVRoomVote?.create();
  const media=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const paint=()=>root.RVStage?.redraw?.();
  const clip=(s,n)=>root.RV27Review?.clean?.(s,n)||'';
  const stamp=(at,t)=>Number.isFinite(at)&&at>0&&t-at>=-1500&&t-at<15000;
  const profile={on:false,native:true,off:false,mask:false,theme:'crimson',always:true};
  // 19 Dec OWNER DECISION: the bar stays on stream for the whole song (GPT's look, ranks and flares unchanged). It still
  // steps aside for a card, a gift or a question, and is gone between songs. Hidden switch: avatar message hypeAlways:false.
  let record=null,previous=null,breakCard=null,turn=0,lastTip=-Infinity;
  let blocked=false,occupied=false,takeover=false,clockHandle=0,wakeAt=Infinity;
  let poll=null,acted=false,tipIndex=0,roomWave=-Infinity;
  // The website can play while the TikTok connector is down. Its play state
  // must never be used as proof that anybody can answer a room question.
  let audienceRoom=0,audienceWall=0,finalPoll=null;
  let idle=null,roomReady=false,wardrobe=false,giftAt=-Infinity;
  // Only a completed, displayed 1-10 poll for this exact play can follow
  // a site verdict. No voter identity, comment, or website update escapes.
  function chatPoll(scope){
    const p=finalPoll,t=now();
    if(!scope||!p||!enabled()||!linkedRoom()||p.room!==audienceRoom||
       p.serial!==scope.serial||p.cardSerial!==scope.cardSerial||p.playSerial!==scope.playSerial||
       p.id!==scope.id||t<p.at||t-p.at>=240000)return null;
    if(record?!open(record,t)||record.id!==p.playKey:!(p.until>t))return null;
    return {mean:p.mean,votes:p.votes};
  }
  function retireRelay(){
    if(record)record.relayRoom=0;
    root.RVMochiLive?.endRelay?.();
  }
  function linkedRoom(wall=Date.now()){
    return audienceRoom>0&&audienceWall>0&&wall>=audienceWall-1500&&wall-audienceWall<10000;
  }
  function audience(e){
    const wall=Date.now();
    const fresh=e&&!e.reset&&e.connected===true&&Number.isSafeInteger(e.voteRoom)&&e.voteRoom>0&&
      Number.isSafeInteger(e.voteAt)&&wall>=e.voteAt-1500&&wall-e.voteAt<10000;
    const next=fresh?e.voteRoom:0;
    if(!next||next!==audienceRoom||!linkedRoom(wall)){
      endBreak();root.RVMochiJoined?.clearSongs?.();finalPoll=null;
      retireRelay();
      if(poll){finishPoll();paint()}
    }
    audienceRoom=next;audienceWall=next?e.voteAt:0;
    roomReady=!!next&&e.stale!==true;
    wardrobe=roomReady&&e.lookup===true;
    if(!wardrobe)root.RVMochiJoined?.clearSongs?.();
    if(!roomReady)endBreak();
    else if(breakCard?.kind==='mochi'&&!wardrobe)endBreak();
  }
  function disconnect(){
    audience(null);flush();
  }
  // A confirmed break needs both clocks: a live room heartbeat and a
  // fresh website report with no song. A pause or an old player is not idle.
  const TIP_GAP=225000,TIP_TIME=5800;
  const TIPS=[
    {kind:'mochi',name:'MOCHI',title:'Say anything in chat',sub:'Your Mochi jumps on stage.'},
    {kind:'heart',name:'FINGER HEART',title:'A shower of hearts',sub:'Hearts rain down around the host.'},
    {kind:'galaxy',name:'GALAXY',title:'A comet lands on stage',sub:'Watch the five-second countdown.'}
  ];
  function endBreak(){
    idle=null;
    if(breakCard){breakCard=null;paint();}
  }
  function hearBreak(s,rx,ctx,t,wall,afterSong){
    if(!profile.guides||!profile.native||!roomReady||!linkedRoom(wall)||
       s.onAir!==false||s.song?.id||ctx?.playState!=='none'||!Number.isSafeInteger(ctx.serial)){
      endBreak();return;
    }
    if(!idle||t>=idle.expires||ctx.serial!==idle.serial||idle.room!==audienceRoom){
      endBreak();
      idle={serial:ctx.serial,room:audienceRoom,due:t+(afterSong?8500:18000)};
    }
    idle.rx=rx;
    idle.expires=t+15000-Math.max(0,wall-rx,wall-ctx.checkedAt);
    if(!breakCard)arm(Math.max(idle.due,lastTip+TIP_GAP,giftAt+15000));
  }
  function guide(c,t){
    if(!idle)return false;
    if(t>=idle.expires||!roomReady||!linkedRoom()||!profile.guides||!profile.native){
      endBreak();return false;
    }
    const due=Math.max(idle.due,lastTip+TIP_GAP,giftAt+15000);
    if(!breakCard&&t<due){arm(due);return false;}
    if(breakCard&&t>=breakCard.end){breakCard=null;arm(due);return false;}
    const stage=root.RVStage,crowd=root.RVMochiLive?.status?.();
    const allowed=tip=>tip.kind==='mochi'?
      wardrobe&&crowd?.lookup===true&&!crowd.error&&!crowd.stale:stage?.giftAvailable?.(tip.kind);
    const busy=occupied||root.RVMochiJoined?.busy?.()||!!stage?.step?.()||crowd?.busy||
      crowd?.playing===true||crowd?.test||crowd?.prop||root.document?.hidden||!root.RVRoomArt?.guide||
      root.RVShowBanner?.stage?.teaching?.();   // quiet while one of the viewer banner's cards is on screen
    const y=busy?null:stage?.audienceRow?.(89,false);
    if(!Number.isFinite(y)||breakCard&&!allowed(breakCard)){
      breakCard=null;idle.due=t+6000;arm(Math.max(idle.due,lastTip+TIP_GAP));return false;
    }
    if(!breakCard){
      for(let i=0;i<TIPS.length;i++){
        const n=(tipIndex+i)%TIPS.length,tip=TIPS[n];
        if(!allowed(tip))continue;
        tipIndex=(n+1)%TIPS.length;
        breakCard={...tip,at:t,end:t+TIP_TIME};lastTip=t;break;
      }
      if(!breakCard){idle.due=t+15000;arm(idle.due);return false;}
    }
    painted={x:40,y,w:576,h:89};
    const a=media?.matches?1:ease((t-breakCard.at)/260)*ease((breakCard.end-t)/360);
    root.RVRoomArt.guide(c,breakCard,painted,a);
    if(a<1)return true;
    arm(Math.min(t+250,breakCard.end,idle.expires));return false;
  }
  function arm(at) {
    if(!Number.isFinite(at)||!profile.on||at>=wakeAt-2)return;
    clearTimeout(clockHandle);wakeAt=at;
    clockHandle=setTimeout(()=>{wakeAt=Infinity;clockHandle=0;paint()},Math.max(15,at-now()));
  }
  function finishPoll(){
    vote?.close();poll=null;acted=false;
  }
  function flush(){
    finalPoll=null;retireRelay();
    painted=null;place=null;
    if(!record&&!poll&&!breakCard&&!idle&&clockHandle===0)return;
    if(record){
      const r=record;
      previous={id:r.id,stop:now(),age:(r.holdAt??now())-r.start,choice:r.choice,prompt:r.prompt,lastBar:r.lastBar,
        lastPrompt:r.lastPrompt,lastRank:r.lastRank,high:r.high,near:r.near};
    }
    record=null;roomWave=-Infinity;idle=null;breakCard=null;finishPoll();
    clearTimeout(clockHandle);clockHandle=0;wakeAt=Infinity;paint();
  }
  function enabled(){
    return profile.on&&!root.VTBoot?.MANUAL&&!root.__videoStepped&&!root.RVStudioCue?.current?.();
  }
  function open(r,t){
    return !!(r&&r.holdAt==null&&t<r.expires&&enabled());
  }
  function configure(m){
    const on=m?.on===true,mask=!!m?.mask;
    const url=mask&&m.overlay?.show!==false&&m.overlay?.url;
    const web=url&&(root.VTSign?.overlayUrl?root.VTSign.overlayUrl(url,root.location?.host):true);
    const off=m?.hypeBar==='off',native=!off&&(m?.hypeBar==='stage'||(m?.hypeBar!=='external'&&!web));      // off: no bar and no flames
    const guides=m?.audienceCards?.enabled!==false&&root.location?.host!=='127.0.0.1:18791';
    if(!guides)endBreak();
    const change=profile.on!==on||profile.native!==!!native||profile.off!==off||profile.mask!==mask;
    const hostChanged=profile.mask!==mask;
    const theme=root.RVColours?.panels()||'crimson',newPalette=theme!==profile.theme;
    Object.assign(profile,{on,mask,guides,native:!!native,off,theme,always:m?.hypeAlways!==false,host:mask?'':String(m?.character||'')});
    if(change){
      if(!on)blocked=false;
      if(hostChanged||!on){finishPoll();retireRelay();}
      endBreak();
      if(!on)flush();
      else if(record){record.riseAt=-Infinity;roomWave=-Infinity;record.show=poll?null:tickWindow(now(),4000,'intro');}
      paint();
    }else if(newPalette&&on)paint();
  }
  function tickWindow(t,span,reason){return {at:t,end:t+span,reason};}
  function spotlight(r,t,span,reason){
    if(r.show&&r.show.end>t){
      if(reason!=='rank')return;
      r.show.end=Math.max(r.show.end,t+span);r.show.idleAt=0;r.show.reason=reason;r.show.leaving=false;      // FIX-F: a flare re-arms the relay fade
    }else r.show=tickWindow(t,span,reason);
    r.flareEnd=Math.max(r.flareEnd||0,t+span);      // FIX-F: a real rank / near / taps moment (not the always-on bar)
    r.lastBar=t;paint();
  }
  // FIX-F (19 Dec): the Legendary/Mythic crowd relay is a rare 22 s moment. The always-on bar steps aside for it exactly as
  // for a card (drawn again, fading in, when it ends); only a real rank flare keeps the picture first.
  const relayOn=()=>!!root.RVMochiLive?.relayActive?.();
  function artCover(r,s){
    const W=root.VTMaskWire,src=s.cover&&W?.picUrl?.(s.cover,W.COVER_HOSTS);
    if(src===r.src)return;
    r.src=src;r.img=null;
    if(!src||!profile.native||!enabled()){r.src=null;return}
    // Same bounded, allow-listed, same-origin image proxy used by the show.
    const img=new Image();
    img.onload=()=>{if(record===r&&r.src===src){r.img=img;if(r.show)paint()}};
    if(root.RVPrivateSongArt){
      root.RVPrivateSongArt(s.id).then(data=>{
        if(record===r&&r.src===src&&typeof data==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(data))img.src=data;
      }).catch(()=>{});
    }else img.src='/api/pic?u='+encodeURIComponent(src);
  }
  // Where the strip asks for taps it says in turn what this is: four seconds of twelve, and first of all.
  const tells=(r,t)=>(t-r.start)%12000<4000;
  function shown(r,t){
    return Math.round(r.from+(r.taps-r.from)*ease((t-r.changed)/365));
  }
  function observe(s,rx){
    const t=now(),wall=Date.now(),ctx=s?.context,song=s?.song;
    if(!stamp(rx,wall)||!s||(ctx&&(ctx.state!=='ready'||!stamp(ctx.checkedAt,wall)))||!enabled()){
      flush();return;
    }
    const cardSerial=Number.isSafeInteger(ctx?.cardSerial)?ctx.cardSerial:0;
    if(finalPoll&&(finalPoll.serial!==ctx?.serial||finalPoll.cardSerial!==cardSerial||
      song?.playerOnly||song?.id&&finalPoll.id!==song.id))finalPoll=null;
    const h=s.hype,ended=ctx?.playState==='closed'||(!s.onAir&&!song?.playerOnly);
    const valid=s.onAir===true&&song?.id&&!song.playerOnly&&h&&song.playback?.playing!==false&&
      (ctx?.playState===undefined||(ctx.playState==='open'&&Number.isSafeInteger(ctx.playSerial)&&ctx.playSerial>0));
    if(record&&rx<record.rx||idle&&rx<idle.rx)return;
    if(!valid){
      const old=record;
      // Retain the published play and vote for a brief, explicit pause.
      // We never keep a drawable card, a running vote or a light on screen.
      if(old&&!ended&&s.onAir&&old.songId===song?.id&&old.serial===(ctx?.serial||0)&&
         (ctx?.playState==='suspended'||song?.playback?.playing===false)){
        retireRelay();
        old.rx=rx;old.holdAt??=t;old.riseAt=-Infinity;old.show=null;
        old.expires=t+Math.min(15000,15000-(wall-rx),ctx?15000-(wall-ctx.checkedAt):15000);
        roomWave=-Infinity;breakCard=null;
        pauseQuestion(t);arm(old.expires);paint();return;
      }
      if(old){
        // A site alert can arrive just after the exact song finishes.
        // Preserve only its aggregate briefly, never the open ballot.
        const keep=ended&&finalPoll&&finalPoll.playKey===old.id&&t<old.expires&&
          (song?.id===old.songId||s.finish?.id===old.songId)?finalPoll:null;
        flush();
        if(keep)finalPoll={...keep,until:t+22000};
      }
      hearBreak(s,rx,ctx,t,wall,!!old);
      return;
    }
    const taps=h.taps;
    if(!Number.isSafeInteger(taps)||taps<0||taps>1e9){flush();return}
    const level=art.tier(taps);
    if(level.rank!==h.rank||Math.min(level.mythic,9999)!==(h.mythic||0)){flush();return}
    const id=JSON.stringify([ctx?.serial||0,cardSerial,ctx?.playSerial||0,song.id]);
    const seed=!record||record.id!==id||t>=record.expires;
    if(seed){
      flush();
      const keep=previous?.id===id&&(ctx?.playSerial||t-previous.stop<90000)?previous:null;
      const round=keep?keep.choice:turn++%2;
      record={id,songId:song.id,playSerial:ctx?.playSerial||0,cardSerial,start:t,rx,taps,from:taps,changed:t,holdAt:null,ratios:[],playhead:null,positionAt:0,riseAt:-Infinity,beats:0,burstAt:-Infinity,
        high:level.rank+level.mythic,near:-1,lastBar:t,lastGift:-Infinity,lastRank:-Infinity,
        show:tickWindow(t,5100,'intro'),lastPrompt:-Infinity,prompt:0,choice:round,serial:ctx?.serial||0};
      if(keep){
        record.start=t-keep.age;record.high=Math.max(keep.high,record.high);
        for(const k of ['prompt','lastBar','lastPrompt','lastRank','near'])record[k]=keep[k];
        if(t-keep.lastBar<12000)record.show=null;
      }
    }
    const r=record;
    // A continuous verified room AND a witnessed change within this open
    // play are both required. The first receipt after a pause, page reload,
    // stale heartbeat, new audience or reconnection is baseline only.
    const scope=linkedRoom(wall)&&ctx?.playState==='open'?audienceRoom:0;
    const continuous=scope>0&&!seed&&r.holdAt===null&&r.relayRoom===scope;
    r.relayRoom=scope;
    // Keepalives may share the poll's receipt. Accept a new visible count
    // for that poll, never an earlier receipt or a repeated cue.
    if(rx<r.rx)return;
    r.rx=rx;r.expires=t+Math.min(15000,15000-(wall-rx),ctx?15000-(wall-ctx.checkedAt):15000);
    if(r.holdAt!==null){
      const held=t-r.holdAt;
      r.start+=held;r.lastPrompt+=held;
      if(r.waitAt!=null)r.waitAt+=held;
      r.holdAt=null;r.positionAt=0;
      if(poll)pauseQuestion(t);
      paint();
    }
    r.title=clip(song.title,80);r.artist=clip(song.artist,36);
    position(r,song.playback,wall,t);
    artCover(r,song);
    if(!seed&&taps!==r.taps){
      const prev=r.taps,step=level.rank+level.mythic;
      r.from=step>r.high||taps<prev?taps:shown(r,t);
      r.taps=taps;r.changed=t;
      if(step>r.high){
        // Use the validated song threshold, never a chat/tap packet or
        // render sample. A later multiplier or score correction is not a
        // new rank. A skipped tier earns the higher relay once.
        const earned=continuous&&level.rank>=5&&level.rank>r.high;
        r.high=step;
        // A Mask rank banner can own the words without swallowing the light.
        r.riseAt=t;r.lastRank=t;
        if(profile.native)spotlight(r,t,3820,'rank');
        if(earned)root.RVMochiLive?.offerRelay?.(level.rank===6?'mythic':'legendary',
          ()=>record===r&&open(r,now())&&linkedRoom()&&audienceRoom===scope&&r.relayRoom===scope);
      }else if(taps>prev&&level.progress>=.83&&r.near!==step&&t-r.lastBar>12400&&
               t-r.lastPrompt>13500&&!poll&&!blocked&&!occupied){
        r.near=step;spotlight(r,t,4620,'near');
      }
    }
    arm(r.expires);
    if(seed||r.show)paint();
  }
  // Never use audience.taps for a second lighting hit. The like channel
  // already combines real batches, including anonymous room bursts.
  function event(e){
    const r=record,t=now();
    if(e?.type==='gift'){giftAt=t;if(breakCard){breakCard=null;paint();}}
    if(!e||!open(r,t))return false;
    if(e.type==='gift'){r.lastGift=t;return false}
    if(e.type==='like'&&Number.isSafeInteger(e.count)&&e.count>0){
      if(t-r.burstAt>1100){r.burstAt=t;r.beats=0}
      r.beats+=Math.min(80,e.count);
      if(r.beats>=8&&t-roomWave>2450){
        r.beats=0;r.burstAt=t;roomWave=t;
        if(!blocked&&roomFree()&&!poll&&!occupied&&t-r.lastBar>27800&&t-r.lastPrompt>19500&&t-r.lastGift>4100)
          spotlight(r,t,3590,'taps');
        else if(r.show)paint();
      }
      return false;
    }
    if(e.type!=='comment'||!poll||!vote)return false;
    // A late, occluded or repeated FIRE answer must not operate a Mask power.
    const reserved=poll.kind==='fire'&&(root.VTShow?.chatWord?.(e.text)==='fire'||
      /^fire$/i.test(String(e.text||'').normalize('NFKC').trim().replace(/^[!#]+/,'').replace(/[.!?]+$/,'').trim()));
    const wall=Date.now();
    if(!linkedRoom(wall)){finishPoll();paint();return reserved}
    if(!poll.visible||occupied||blocked||!roomFree()||e.voteRoom!==audienceRoom||
       !Number.isSafeInteger(e.voteAt)||e.voteAt<poll.openedWall||wall<e.voteAt-1500||
       wall-e.voteAt>2000)return reserved;
    const yes=vote.cast(e,t-poll.paused);
    if(yes){poll.replyAt=t-poll.paused;paint();return true}
    return reserved;
  }
  function sample(t=now()){
    const r=record;
    if(!open(r,t))return null;
    const taps=shown(r,t),level=art.tier(taps);
    const phase=clamp((t-r.riseAt)/2600),wavePhase=clamp((t-roomWave)/1450);
    const rise=ease(phase/.105)*ease((1-phase)/.25);
    const wave=ease(wavePhase/.17)*ease((1-wavePhase)/.3);
    const power=clamp((Math.max(0,level.rank-1)+level.progress)/5);
    return Object.freeze({...level,taps,power,wave,wavePhase,rise,phase,
      finale:level.rank===6&&rise>0,time:t/1000});
  }
  function roomFree(){
    const stage=root.RVStage;
    if(stage?.textBusy?.()||['grade','call','reveal','review','boss'].includes(stage?.step?.()))return false;
    return !root.VTMaskPage?.roomQuestionBusy?.();
  }
  // Fractions are the site's only clock with known units. Preserve the
  // fallback cadence on older hosts without ever inventing a play position.
  const due=[22800,73500,132500];
  function position(r,p,wall,t){
    if(!p||!stamp(p.at,wall)||!Number.isFinite(p.progress))return;
    if(r.positionAt&&p.at<=r.positionAt)return;
    const delta=r.playhead===null?0:p.progress-r.playhead;
    const dt=r.positionAt?p.at-r.positionAt:0;
    // Use several consistent advances only to avoid asking a question too
    // near the end. Rewinds, jumps and a paused player aren't a song length.
    const jumped=delta<-.013||delta>.1&&dt<6000||
      (dt>0&&r.lengthMs&&Math.abs(delta-dt/r.lengthMs)>.06);
    if(jumped){
      finishPoll();place=null;r.waitAt=null;
    }else if(dt>=900&&dt<12500&&delta>=.001){
      const span=dt/delta;
      if(span>=24000&&span<=1800000){
        r.ratios.push(span);if(r.ratios.length>5)r.ratios.shift();
        const sorted=r.ratios.slice().sort((a,b)=>a-b),mid=sorted[Math.floor(sorted.length/2)];
        if(sorted.filter(n=>Math.abs(n-mid)<mid*.23).length>=2)r.lengthMs=mid;
      }
    }
    r.playhead=p.progress;r.positionAt=p.at;
    if(p.progress>=.99&&poll){finishPoll();place=null;}
    // Invalidate the layout when the site jumps from one window to another.
    if(jumped||p.progress>=.99)paint();
    if(!poll&&r.prompt<due.length)arm(t+18);
  }
  function advance(r,t){
    r.prompt++;r.waitAt=null;
    if(r.prompt<due.length)arm(r.playhead===null?r.start+due[r.prompt]:t+45);
  }
  function tryPrompt(r,t,args){
    if(!vote||poll||r.prompt>=due.length)return;
    // Existing questions retain priority. Never open a second audience
    // game in the middle of a running group performance.
    if(root.RVMochiLive?.relayActive?.()){arm(t+850);return;}
    const slot=r.prompt,nominal=due[slot],tracked=r.playhead!==null;
    // Never use a stale progress to open a poll. Ended slots stay consumed
    // through seeks, layout changes and a pause in this particular play.
    if(tracked&&!stamp(r.positionAt,Date.now()))return;
    const elapsed=tracked?r.playhead*180000:t-r.start;
    if(elapsed<nominal){
      if(!tracked)arm(r.start+nominal);
      return;
    }
    r.waitAt??=t;
    const short=tracked&&r.lengthMs<125000;
    if(t-r.waitAt>17800||elapsed>nominal+17800||
       (tracked&&(r.playhead>.91||(r.lengthMs&&(1-r.playhead)*r.lengthMs<21000)))||
       (short&&slot===2)){
      advance(r,t);return;
    }
    if(t-r.start<9000){arm(r.start+9000);return}
    const current=art.tier(r.taps),near=current.progress>.86&&t-r.changed<3000;
    // The always-on meter is the idle layer. It yields to a real prompt,
    // while a rank flare or a tap burst keeps priority.
    if(!linkedRoom()||!root.RVRoomArt?.graph||occupied||(r.show&&r.show.reason!=='always'&&profile.native)||near||
       t-r.lastRank<7300||t-r.lastGift<3500||t-r.lastPrompt<(short?29000:35500)){
      arm(t+900);return;
    }
    const kind=r.prompt===1?'stunt':(r.prompt===0)===(r.choice===0)?'fire':'rate';
    if(kind==='stunt'&&!root.RVMochiLive?.roomReady?.()){
      arm(t+1300);return;
    }
    if(!lane(args,false,123)){arm(t+350);return}
    if(!vote.open(kind,t))return;
    if(r.show?.reason==='always')r.show=null;
    poll={kind,visible:false,openedWall:Date.now(),replyAt:-Infinity,paused:0,hiddenAt:null,resultSeen:null};
    advance(r,t);r.lastPrompt=t;acted=false;
  }
  function intersects(box,a){
    return a&&box.x<a.x+a.w+7&&box.x+box.w>a.x-7&&box.y<a.y+a.h+7&&box.y+box.h>a.y-7;
  }
  // In 720 x 1280 picture coordinates. Preserve the welcome area at 780,
  // right control rail, faces, host video, overlay, and other active copy.
  let place=null,painted=null,flare={at:0,side:'',gone:0};
  const TOP_BAND=198,CHAT_TOP=800;      // under the waveform strip (y 160-192); TikTok's chat from ~64% (GPT)
  // The bar and, for its moment, the rank banner beside it. Others keep clear of both.
  function whole(){
    const p=painted,b=p?.banner;
    return b?{x:p.x,y:Math.min(p.y,b.y),w:p.w,h:p.h+b.h}:p;
  }
  function layoutChanged(head,sign,overlay){
    if(!painted||painted.forced)return false;      // FIX-F: a last-resort bar is re-placed on the next redraw anyway
    const all=whole();
    if(painted.hair&&head&&Number.isFinite(head.eye))return painted.y+painted.h>head.eye-.45*Math.max(48,head.faceH||117);
    if(head&&Number.isFinite(head.eye)){
      const w=Math.max(41,head.faceW||96),z=Math.max(48,head.faceH||117);
      const b={x:head.x-w,y:head.eye-.67*z-11,w:w*2,h:z*1.85+15};
      if(intersects(all,b))return true;
    }
    for(const r of [sign,overlay]){
      if(r&&intersects(all,{x:r.x/1.5,y:r.y/1.5,w:r.w/1.5,h:r.h/1.5}))return true;
    }
    return false;
  }
  function lane(args,celebrate,h,must=false){
    const {head,sign,overlay,copy}=args;
    const taken=[sign,overlay].filter(Boolean).map(r=>({x:r.x/1.5,y:r.y/1.5,w:r.w/1.5,h:r.h/1.5}));
    if(copy)taken.push(copy);
    // 19 Dec owner review (TikTok LIVE): the bottom third of the portrait is TikTok's chat, gift bar and comment box, the
    // top ~12% its host badge / viewers / close (GPT's audience monitor, Studio-31 audience.css). So the bar's FIRST home
    // is the TOP BAND: right under the waveform strip (js/v9/stage-wave.js, y 160-192), above the head, never over the
    // face. Dec 31: a rank-up never moves the bar. Its banner takes the free place over the bar, else the one under it, else
    // the bar says the rank by itself. Only when the face is too high for the band does the bar go to mid-chest (half a face height under the chin, the cards' rule), and
    // never below CHAT_TOP 800. No face = the band, then the rows as before.
    let faceLow=null,chest=null;
    if(head&&Number.isFinite(head.eye)){
      const w=Math.max(41,head.faceW||96),z=Math.max(48,head.faceH||117);
      const f={x:head.x-w,y:head.eye-.67*z-11,w:w*2,h:z*1.85+15};
      taken.push(f);faceLow=f.y+f.h;chest=head.eye+(.68+1.75)*z;      // mid-chest: the cards' centre (review-moments.js CHEST)
    }
    // A film plays (Dec 25): the row right under it, over the small host's hair at most, else under a card, else under the chin.
    // Never on the film: with no room the bar rests, and comes back with the next free picture.
    if(args.film){
      const height=must?58:h,low=args.film.y+args.film.h+8,eye=Number.isFinite(head?.eye)?head.eye:0,z=Number.isFinite(head?.faceH)?head.faceH:47;
      const brow=eye?eye-.45*z:Infinity,chin=faceLow===null?Infinity:Math.ceil(faceLow+8);
      for(const y of [low,copy&&Math.ceil(copy.y+copy.h+6),chin].filter(Number.isFinite)){
        const box={x:40,y,w:576,h:height};
        if(y<low||y+height>CHAT_TOP||y+height>brow&&y<chin||taken.some(a=>intersects(box,a)))continue;
        painted={...box,forced:true};return place={x:40,y,w:576,calm:!!media?.matches,quiet:true,small:must};
      }
      return place=null;
    }
    // FIX-F item 5 (19 Dec, REVIEW-E): the default host sign now holds the top band (198-333). Then the bar's next home is
    // UNDER THE SIGN (compact, 58 px, e.g. 341-399), allowed over the hair down to the brow line (eye - .45 face height);
    // the chest fallback ends by 717 (56 %, above TikTok's chat), and while a song is on air the bar never vanishes.
    const boards=taken.slice(0,[sign,overlay].filter(Boolean).length);
    const topBox={x:40,y:TOP_BAND,w:576,h:58};
    const signUp=boards.some(a=>intersects(topBox,a));
    const under=signUp?Math.ceil(Math.max(...boards.filter(a=>intersects(topBox,a)).map(a=>a.y+a.h))+8):null;
    const brow=head&&Number.isFinite(head.eye)?head.eye-.45*Math.max(48,head.faceH||117):Infinity;
    const eyeLine=head&&Number.isFinite(head.eye)?head.eye-.2*Math.max(48,head.faceH||117):Infinity;
    const clearOf=(box,list)=>!list.some(a=>intersects(box,a));
    const others=copy?[...boards,copy]:boards;
    // FIX-F (lane E, 19 Dec): the Hatter's hat (crown, band and its Atom emblem) sits between the sign and his brows, so
    // nothing of the bar goes over his head above the brow line; he takes the collar row instead (still above TikTok's chat).
    const hat=profile.host==='hatter15'&&head&&Number.isFinite(head.eye)?{x:head.x-1.6*Math.max(41,head.faceW||96),y:0,
      w:3.2*Math.max(41,head.faceW||96),h:head.eye-.3*Math.max(48,head.faceH||117)}:null;
    if(hat&&signUp){others.push(hat);taken.push(hat);}
    const compact=(y,mark={})=>{const box={x:40,y,w:576,h:58,...mark};painted=box;return place={x:40,y,w:576,calm:!!media?.matches,quiet:true,small:true};};
    if(signUp&&Number.isFinite(under)){
      const box={x:40,y:under,w:576,h:58};
      if(box.y+box.h<=brow&&box.y+box.h<=CHAT_TOP&&clearOf(box,others))return compact(under,{hair:true});
    }
    for(const small of [false,true])for(const pass of faceLow===null?['top','old']:['top','chest','old']){
      const height=small?58:h,bottom=Math.min(pass==='old'?748:CHAT_TOP,signUp?717:Infinity)-height;      // FIX-F: <=56 % with the sign up
      {
        const rows=pass==='top'?[TOP_BAND]:pass==='chest'?[place?.y,Math.round(chest-height/2),Math.ceil(faceLow+8),...taken.map(a=>Math.ceil(a.y+a.h+8))]:
          [place?.y,Math.min(626,bottom),bottom,314,420,518,258,...taken.flatMap(a=>[Math.ceil(a.y+a.h+8),Math.floor(a.y-height-8)])];
        for(const edge of rows){
          if(!Number.isFinite(edge))continue;
          const y=Math.round(edge),box={x:40,y,w:576,h:height};
          if(y<TOP_BAND||y>bottom||(pass==='chest'&&y<faceLow)||taken.some(a=>intersects(box,a)))continue;
          // Where the banner goes is decided once for each rank-up, with a little room to spare. If a face or a sign needs
          // the place later, it fades and stays away until the next rank-up. A nod never makes it blink.
          const spots={over:{x:40,y:y-107,w:576,h:107},below:{x:40,y:y+height,w:576,h:101}};
          const fits=(b,spare)=>b.y>=TOP_BAND-6&&b.y+b.h<=(signUp?717:CHAT_TOP)&&clearOf({x:b.x,w:b.w,y:b.y-spare,h:b.h+2*spare},taken);
          if(celebrate&&flare.at!==celebrate.at)
            flare={at:celebrate.at,side:small?'':fits(spots.over,8)?'over':fits(spots.below,8)?'below':'',gone:0};
          if(celebrate&&flare.side&&!flare.gone&&(small||!fits(spots[flare.side],0)))flare.gone=celebrate.now;
          const fade=celebrate&&!small&&flare.side?flare.gone?1-ease((celebrate.now-flare.gone)/260):1:0,banner=fade>0?spots[flare.side]:null;
          painted=banner?{...box,banner}:box;
          return place={x:40,y,w:576,calm:!!media?.matches,quiet:!banner,small,below:!!banner&&flare.side==='below',fade};
        }
      }
    }
    if(!must)return null;
    // Last resort for the song bar only (it may shrink, never vanish): under the sign if that stays above the eyes,
    // else the top band (over the sign's top edge, never over the face).
    if(signUp&&Number.isFinite(under)&&under+58<=eyeLine&&under+58<=CHAT_TOP&&!(hat&&intersects({x:40,y:under,w:576,h:58},hat)))
      return compact(under,{forced:true});
    if(Number.isFinite(faceLow)&&Math.ceil(faceLow+8)+58<=CHAT_TOP&&clearOf({x:40,y:Math.ceil(faceLow+8),w:576,h:58},others))
      return compact(Math.ceil(faceLow+8),{forced:true});      // under the chin, never into TikTok's chat
    return compact(TOP_BAND,{forced:true});
  }
  function pauseQuestion(t){
    if(!poll)return;
    poll.visible=false;
    if(poll.hiddenAt===null)poll.hiddenAt=t;
    const gap=t-poll.hiddenAt;
    // Hold the clock through a brief gift or rank cue. Never carry a stale
    // question into another scene or return from a long camera obstruction.
    if(acted||gap>6000||gap+poll.paused>8000||!linkedRoom()){
      finishPoll();place=null;
    }else arm(t+225);
  }
  // The host's own forms (hype-forms.js), on every look, bar or no bar. The stage paints them before the
  // names of a gift and before the bar, so a giver's thank-you is never under the flames.
  function flames(c,{blocked=false}={}){
    const forms=root.RVHypeForms;if(!forms?.paint)return false;
    try{return forms.paint(c,{hype:enabled()&&!profile.off?sample():null,blocked:!!blocked,box:whole()})===true}catch{return false/* the bar goes on without them */}
  }
  function project(c,args){
    const t=now(),r=record;
    const active=open(r,t);
    painted=null;
    takeover=!!args.blocked&&!args.onlyHype;
    blocked=!!args.blocked||!roomFree();
    const relay=relayOn();
    occupied=!!args.occupied||relay;
    if(r&&t>=r.expires){flush();return false}
    if(blocked||!enabled()){
      if(active)arm(Math.min(t+900,r.expires));
      if(poll){
        if(active&&args.onlyHype)pauseQuestion(t);
        else finishPoll();
      }
      if(idle)idle.due=Math.max(idle.due,t+6000);
      breakCard=null;return false;
    }
    if(!active)return guide(c,t);
    arm(r.expires);
    if(r.show&&t>=r.show.end){r.show=null;place=null}
    if(profile.always&&profile.native&&!poll&&!occupied){
      if(!r.show)r.show=tickWindow(t,1500,'always');           // fades in once
      else {
        // Extend the meter's opacity, never its priority. Otherwise the
        // initial five-second intro silently blocks every later poll.
        if(r.show.idleAt&&t>=r.show.idleAt)r.show.reason='always';
        if(r.show.end-t<900&&!r.show.leaving){
          if(!r.show.idleAt)r.show.idleAt=r.show.end;
          r.show.end=t+1500;
        }
      }
    }
    if(poll&&!linkedRoom())finishPoll();
    tryPrompt(r,t,args);
    const f=sample(t);
    if(!f)return false;
    let anim=false;
    if(poll&&(occupied||(r.show&&profile.native)))pauseQuestion(t);
    const flaring=t<(r.flareEnd||0);
    if(relay){
      arm(t+400);                                              // FIX-F: wake to come back when the relay ends
      if(r.show&&!flaring&&!r.show.leaving){r.show.end=Math.min(r.show.end,t+420);r.show.leaving=true}   // fade out, don't blink
    }
    if(r.show&&profile.native&&(!occupied||r.show.reason==='rank'&&(!relay||flaring)||relay&&r.show.leaving)){
      const where=lane(args,f.rise>.001&&{at:r.riseAt,now:t},106,true);      // which rank-up it is, and when
      if(f.rise>.001&&flare.at!==r.riseAt)flare={at:r.riseAt,side:'',gone:0};      // it began on a small bar: that one has no banner
      if(where){
        let a=ease((t-r.show.at)/235)*ease((r.show.end-t)/420);
        c.save();c.globalAlpha*=a;
        art.draw(c,{...f,cover:r.img,title:r.title,artist:r.artist,tell:tells(r,t)},where);
        let live=false;try{live=root.RVHypeForms?.bar?.(c,f,painted)===true}catch{/* no sparks */}
        c.restore();
        anim=a<1||f.rise>0||f.phase<1||f.wavePhase<1||t-r.changed<380||live;
        if(!anim)arm(r.show.end-414);
      }else arm(t+170);
    }else if(poll&&!occupied){
      const where=lane(args,false,123);
      if(!where||!root.RVRoomArt?.graph)pauseQuestion(t);
      else{
        if(poll.hiddenAt!==null){
          pauseQuestion(t);
          if(poll){
            poll.paused+=t-poll.hiddenAt;
            poll.hiddenAt=null;
            poll.openedWall=Date.now();
          }
        }
        if(poll){
          const clock=t-poll.paused,v=vote.snapshot(clock);
          if(!v){finishPoll();place=null}
          else{
            poll.visible=false;
            const wasDrawn=poll.resultSeen!==null;
            const held=wasDrawn?clock-poll.resultSeen:0;
            if(acted&&v.winner&&held>=770){finishPoll();place=null}
            else{
              c.save();
              try{
                if(acted&&v.winner)c.globalAlpha*=ease((770-held)/290);
                root.RVRoomArt.graph(c,v,where,clock,poll.replyAt);
              }finally{c.restore()}
              poll.visible=v.phase==='open';
              if(v.phase==='result'&&!wasDrawn){
                poll.resultSeen=clock;
                if(v.kind==='rate'&&v.count>0&&Number.isFinite(v.mean)&&v.mean>=1&&v.mean<=10&&
                   Number.isSafeInteger(r.playSerial)&&r.playSerial>0&&linkedRoom()){
                  finalPoll={mean:Math.round(v.mean*10)/10,votes:v.count,at:t,room:audienceRoom,
                    id:r.songId,playKey:r.id,serial:r.serial,cardSerial:r.cardSerial,playSerial:r.playSerial};
                }
              }
              // A result must be on screen before a stunt can run. Recheck
              // the free crowd so a recently held guest is never stolen.
              if(v.kind==='stunt'&&v.winner&&!acted&&wasDrawn&&held>=360&&
                 root.RVMochiLive?.roomReady?.())
                acted=!!root.RVMochiLive.roomAction(v.winner.toLowerCase());
              if(clock-poll.replyAt<440||clock-v.startedAt<390||v.remainingMs<500||
                 (v.phase==='result'&&held<(acted&&v.winner?780:540)))anim=true;
              else arm(t+(v.kind==='fire'?140:190));
              arm(v.expiresAt+poll.paused);
            }
          }
        }
      }
    }
    if(!poll&&r.prompt<due.length&&!r.show&&!anim&&r.playhead===null)arm(Math.max(t+260,r.start+due[r.prompt]));
    if(r.show)arm(r.show.end);
    return anim;
  }
  root.RVSongHype=Object.freeze({configure,observe,event,audience,disconnect,sample,flames,project,flush,layoutChanged,
    linkedRoom,chatPoll,arrivalReady:()=>wardrobe&&linkedRoom(),occupiedBox:()=>whole(),takeover:()=>takeover,
    flaring:()=>!!record&&open(record,now())&&now()<(record.flareEnd||0),
    active:()=>open(record,now()),
    native:()=>profile.native&&open(record,now()),
    clearNameTop:y=>{const b=whole();return b&&intersects(b,{x:40,y,w:576,h:48})?Math.ceil(b.y+b.h+8):y;},
    questionBusy:()=>!!poll,
    guiding:()=>!!breakCard,
    isVoting:()=>!!poll?.visible});
})(globalThis);
