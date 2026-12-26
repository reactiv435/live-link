// The controller owns a single, opt-in voice channel for all guests.
window.RVCreateMochiVoices=function makeMochiVoices({v,feedback},audio=window.RVStageAudio){
  const now=()=>performance.now();
  const length={cheer:5500,gold:7080,pick1:1137,pick2:1357,squeeze:580,chat1:1971,chat2:2621,chat3:2267,chat4:2189,chat5:2049,chat6:2246,chat7:2238,chat8:2053,chat9:2246,chat10:2139};
  const playlist=Array.from({length:10},(_,i)=>'chat'+(i+1));
  const seen=new Set();
  let pendingCheer=null,showScope='',lastTake='';
  let audition=false,on=false,vol=.35,starting=false,epoch=0,authority=0,between=false,signalAt=-Infinity;
  let lastCue='',seq=0,until=0,next=Infinity,lastChat='',bag=[],previous=null,guests=0,stagePlaying=null;
  let nextPick='pick1',pickAllowed=0,currentKey='',voiceMode='often',talking=true,gestureUntil=0,armedAt=0;
  // What the crowd is up to by itself (a fight, a bite, a dogpile) gets a voice as it happens.
  let prank=null,prankAt=-Infinity,prankKind='',prankNext=0;
  // Show 3.1 test Mochis (ack.mochi.test > 0): local practice props may chatter without a website song signal. Sound on this PC only.
  let activation=null,testing=false,portraitDeadline=0,latestReading=-Infinity;
  try{
    const last=localStorage.getItem('rv-mochi-tempo');
    if(['busy','rare','often'].includes(last))voiceMode=last;
    talking=localStorage.getItem('rv-mochi-talk')!=='off';
  }catch{}
  // A disconnected app gets neither recycled celebrations nor automatic room noise.
  // Briefly unconfirmed song state pauses the chatter clock. It never authorizes sound.
  // A track, disconnect or stale signal discards the remaining time.
  let heldClock=null;
  function wait(){
    heldClock=null;
    const [lo,hi]=voiceMode==='often'?[8,15]:voiceMode==='busy'?[4,8]:[25,45];
    next=now()+1000*(lo+Math.random()*(hi-lo));
  }
  function quiet(){
    pendingCheer=null;
    ++seq;
    if(lastCue)audio?.mochiQuiet?.();
    until=0;lastCue='';audition=false;
  }
  function reset(){
    ++epoch;on=false;starting=false;activation=null;between=false;signalAt=-Infinity;previous=null;guests=0;
    lastCue='';++seq;authority=0;next=Infinity;until=0;seen.clear();
    showScope='';lastTake='';heldClock=null;pendingCheer=null;music=false;stagePlaying=null;audition=false;
    pickAllowed=0;gestureUntil=0;currentKey='';testing=false;portraitDeadline=0;latestReading=-Infinity;
    prank=null;prankAt=-Infinity;
  }
  function disarm(){reset();audio?.mochiOff?.();}
  // Arms the channel only (never mutes). audio.armMochi() is called before any await, so it runs inside the real click.
  // Shared by the Start key (mute below) and the desk's one-click "Sound on" (SHOW 3.1, 12-19). -> {ok} | {ok:false,note} | {ok:false,stale:true}
  function arm(){
    if(activation)return activation;
    const job=start();
    activation=job;
    const clear=()=>{if(activation===job)activation=null;};
    job.then(clear,clear);
    return job;
  }
  async function start(){
    if(on)return {ok:true};
    if(starting)return {ok:false,note:'Mochi voices are still starting.'};
    if(!audio?.armMochi)return {ok:false,note:'Use the private app to hear Mochi.'};
    const token=++epoch;starting=true;
    const reply=await audio.armMochi().catch(()=>null);
    if(token!==epoch)return {ok:false,stale:true};
    starting=false;
    if(!reply?.ok)return {ok:false,note:reply?.note||'Could not turn on Mochi voices.'};
    on=true;armedAt=Date.now();wait();
    // Sound on sits beside Start portrait. Give that second click a short window.
    // A stopped picture after startup still requires a new, deliberate press.
    portraitDeadline=v.live.on?0:now()+20000;
    audio.mochiLevel(vol);
    return {ok:true};
  }
  async function mute(){
    if(on||starting){disarm();feedback('Mochi voices muted.');return;}
    const r=await arm();
    if(r.stale)return;
    if(!r.ok){feedback(r.note);return;}
    feedback(talking?'Mochi voices on. They talk between songs. Choose Crowd to hear a sample.':'Mochi cheers and pickups on. Chatter is off.');
  }
  function volume(value){
    if(!Number.isFinite(value))return;
    vol=Math.max(0,Math.min(value,1));if(on)audio?.mochiLevel(vol);
    if(!vol){heldClock=null;quiet();}
  }
  function talk(value){
    talking=!!value;
    try{localStorage.setItem('rv-mochi-talk',talking?'on':'off');}catch{}
    if(!talking&&lastCue.startsWith('chat'))quiet();
    wait();
  }
  function rate(value){
    if(!['often','busy','rare'].includes(value))return;
    voiceMode=value;wait();
    try{localStorage.setItem('rv-mochi-tempo',value);}catch{}
  }
  function allowed(){
    return on&&vol>0&&v.live.on&&stagePlaying!==true&&(testing&&!music||between&&now()-signalAt<5500);
  }
  function play(id,priority,preview=false,cueId){
    if(!length[id]||!on||!vol||!v.live.on||!audio?.mochiPlay)return false;
    if(!preview&&until>now()&&priority<=authority)return false;
    const ticket=++seq;
    audition=preview;lastCue=id;authority=priority;until=now()+length[id];wait();next+=length[id];
    const level=vol*(id.startsWith('chat')?.73:id==='gold'?.93:1);
    (cueId?audio.mochiPlay(id,level,cueId):audio.mochiPlay(id,level)).then(result=>{
      if(ticket===seq&&!result?.ok){
        quiet();
        // A delayed, single-use award may time out. Never replay it or take
        // down the separate pickup/chatter channel because of that one miss.
        if(cueId&&result?.expired===true)return;
        feedback(result?.note||'The Mochi channel stopped. Turn it back on to retry.');
        disarm();
      }
    }).catch(()=>{if(ticket===seq)disarm();});
    return true;
  }
  function sample(id){
    if(!on){feedback('Press Start Mochi voices first.');return;}
    if(!vol||!v.live.on){feedback('Raise the Mochi volume and start the portrait.');return;}
    if(!['gold','cheer','chat1','pick1','squeeze'].includes(id))return;
    if(playing()){feedback('Wait until the song stops to audition a voice.');return;}
    play(id,2,true);
  }
  function line(){
    if(!bag.length){
      bag=[...playlist];
      for(let i=bag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[bag[j],bag[i]]=[bag[i],bag[j]];}
      if(bag[bag.length-1]===lastChat)bag.unshift(bag.pop());
    }
    return bag.pop();
  }
  let music=false;
  const playing=()=>music||stagePlaying===true;
  function feed(info){
    if(!on)return;
    const was=allowed();
    // Cached snapshots carry the original observation time. Re-reading a
    // snapshot cannot extend the permission to interrupt a quiet interval.
    const stamp=Number.isFinite(info?.at)?info.at:Date.now();
    const age=Date.now()-stamp;
    const valid=info?.state==='ready'&&age>=-1000&&age<5500&&stamp>=latestReading;
    if(valid)latestReading=stamp;
    // A stage acknowledgement can arrive behind the site. A stopped song
    // can disappear before that acknowledgement, but the next selection,
    // including a replay under the same title, must end the old celebration.
    const scope=info?.draftScope||'';
    const take=info?.song?.id ? info.song.id+'/'+(info.song.started??'') : '';
    const changed=!!showScope && showScope!==scope;
    const moved=!!take && !!lastTake && take!==lastTake;
    if(!valid || changed || moved || info.streamLive===false){
      pendingCheer=null;
      if(!audition&&(lastCue==='cheer'||lastCue==='gold'))quiet();
    }
    if(valid){
      if(changed||info.streamLive===false)lastTake='';
      showScope=scope;
      if(take)lastTake=take;
    }
    const gap=now()-signalAt;signalAt=valid?now()-Math.max(0,age):-Infinity;
    music=valid&&(info.playerPlaying===true||info.song?.playback?.playing===true);
    between=valid&&!music&&info.betweenSongs===true;
    if(!valid||music||gap>=5500||info.betweenSongs===false||stagePlaying===true)heldClock=null;
    else if(was&&!allowed()&&guests&&talking&&!testing&&info.betweenSongs===null){
      heldClock={remaining:Math.max(350,next-now()),at:now()};
    }
    if(!was&&allowed()){
      if(heldClock&&now()-heldClock.at<5500)next=now()+heldClock.remaining;
      else wait();
      heldClock=null;
    }
    if(lastCue&&((!between&&!testing&&authority<3&&!audition)||(playing()&&(lastCue==='cheer'||audition))))quiet();
    if(!valid||music)pendingCheer=null;
    if(!valid||info.streamLive===false||!Array.isArray(info.mochi))return;
    const recent=[];
    for(const e of info.mochi.slice(-12)){
      if(!e||!['played','gold'].includes(e.kind)||typeof e.id!=='string'||!e.id||e.id.length>300||
         !Number.isFinite(e.at)||e.at<armedAt||Date.now()-e.at>11000||Date.now()-e.at< -1000)continue;
      const key=e.kind+':'+e.id;
      if(seen.has(key))continue;
      seen.add(key);if(seen.size>90)seen.delete(seen.values().next().value);
      if(!changed && !(moved&&e.kind==='played'))recent.push(e);
    }
    // One mixed celebration if the host completes and awards a song together.
    const gold=recent.find(e=>e.kind==='gold'),played=recent.find(e=>e.kind==='played');
    if(gold){
      pendingCheer=null;play('gold',4,false,gold.id);
    }else if(played&&!music&&vol>0&&v.live.on){
      // The website can finish just ahead of the stage's 1 Hz acknowledgement.
      // Wait for one newer quiet reading. Never carry a cheer over to a new track.
      if(stagePlaying===true)pendingCheer={id:played.id,at:played.at,until:now()+1550};
      else play('cheer',3,false,played.id);
    }
  }
  function refresh(){
    if(!on)return;
    if(!v.live.on){
      if(now()<portraitDeadline)return;
      disarm();return;
    }
    portraitDeadline=0;
    const st=v.st,mask=!!v.settings.mask,key=mask?'mask':v.settings.character;
    const ack=mask?st.maskAck:st.heroAck, stamp=mask?st.maskAckAt:st.heroAckAt;
    const prop=ack?.mochi;
    if(now()>=until){lastCue='';authority=0;audition=false;}
    if(pendingCheer&&(now()>=pendingCheer.until||Date.now()-pendingCheer.at>=11200||music))pendingCheer=null;
    if(!prop||!Number.isFinite(stamp)||now()-stamp>3000||(!mask&&ack.character!==key)){
      heldClock=null;previous=null;guests=0;stagePlaying=null;testing=false;
      if(authority<3&&lastCue&&!audition)quiet();return;
    }
    const before=allowed();stagePlaying=typeof prop.playing==='boolean'?prop.playing:null;testing=prop.test>0&&prop.testLive!==true;
    if(pendingCheer&&stagePlaying===false&&now()-signalAt<2000){
      const cue=pendingCheer;pendingCheer=null;
      play('cheer',3,false,cue.id);
    }
    const count=prop.visibleCount||+!!prop.visible;
    if(!count||stagePlaying===true)heldClock=null;
    if((!guests&&count)||(!before&&allowed()))wait();
    guests=count;
    const first=currentKey!==key||!previous||prop.pickups<previous.pickups||prop.squeezes<previous.squeezes;
    currentKey=key;
    const lifted=!first&&prop.pickups>previous.pickups,pressed=!first&&prop.squeezes>previous.squeezes;
    previous={pickups:prop.pickups,squeezes:prop.squeezes};
    const acts=prop.mischief?.n;
    if(Number.isFinite(acts)){
      if(!first&&prank!==null&&acts>prank&&/^(?:fight|bite|tackle|throw|climb|pop|catch|duo)$/.test(prop.mischief.kind)){prankAt=now();prankKind=prop.mischief.kind;}
      prank=acts;
    }
    if(!allowed()||!guests){
      if(lastCue&&((authority<3&&!audition)||(playing()&&(lastCue==='cheer'||audition))))quiet();
      return;
    }
    if(pressed||lifted)gestureUntil=now()+3000;
    if(pressed&&now()>=pickAllowed){
      if(play('squeeze',2))pickAllowed=now()+510;
    }else if(lifted&&now()>=pickAllowed){
      if(play(nextPick,1.5)){nextPick=nextPick==='pick1'?'pick2':'pick1';pickAllowed=now()+285;}
    }else if(talking&&now()-prankAt<900&&now()>=prankNext&&now()>gestureUntil&&now()>=until){
      // One squeal or line per caper, with room to breathe after it.
      prankAt=-Infinity;const yelp=/^(?:tackle|pop|bite)$/.test(prankKind),id=yelp?nextPick:line();
      if(play(id,1)){prankNext=now()+3600;if(yelp)nextPick=nextPick==='pick1'?'pick2':'pick1';else lastChat=id;}
    }else if(talking&&now()>=next&&now()>gestureUntil&&now()>=until){
      const nextChat=line();
      if(play(nextChat,1))lastChat=nextChat;
    }
  }
  window.addEventListener('rv-site-monitor',event=>feed(event.detail));
  window.addEventListener('pagehide',disarm,{once:true});
  audio?.onMochiOff?.(reset);
  return Object.freeze({level:()=>vol,volume,active:()=>on,mute,arm,disarm,talk,talking:()=>talking,quiet,sample,refresh,rate,pace:()=>voiceMode,
    status:()=>({on,rate:voiceMode,cue:lastCue,playing:playing(),guests,waiting:!allowed(),between:between&&now()-signalAt<5500,testing})});
};

