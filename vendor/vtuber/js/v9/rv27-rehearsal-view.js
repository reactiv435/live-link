// Separate host-initiated numeric rehearsal. Stops on a hidden page or a change to camera/output.
// A rehearsal is always silent. It cannot put the avatar on air or turn on hand powers.
(function(w){
  'use strict';
  const M=w.RVRehearsal;
  if(!M)return;
  const fmt=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
  function mount(vt,span){
    const $=id=>document.getElementById('rvTake'+id);
    const text=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
    const el=document.createElement('dialog');el.id='rvTake';el.setAttribute('aria-labelledby','rvTakeTitle');
    el.innerHTML=`<header><b>ReactivVibe<span>AI</span></b><i>PRIVATE REHEARSAL</i><button id="rvTakeX" type="button" aria-label="Close rehearsal">Close ×</button></header>
    <div class="runBody"><div class="runStrip"><span id="rvTakePhase">GESTURE CHECK</span><span id="rvTakeClock">30:00</span></div>
    <progress id="rvTakeProgress" max="1800000" value="0" aria-label="Rehearsal progress"></progress>
    <div aria-live="polite"><h2 id="rvTakeTitle"></h2><p id="rvTakeHow"></p></div>
    <p id="rvTakeNotice"></p><div id="rvTakeStatus"><span id="rvTakeFace"></span><span id="rvTakeHands"></span><span id="rvTakePhone"></span></div>
    <div class="runActions"><button type="button" id="rvTakeMain"></button><button type="button" id="rvTakeOther" hidden></button></div>
    <p class="runData" id="rvTakeData">Records hand positions, expression scores, head movement and performance readings. No pictures, audio or chat. Results stay in this window until you save or discard them.</p></div>`;
    document.body.appendChild(el);
    let take=null,active=false,timer=null,fresh=0,identity='',reader=null,handCount=0,lastHand=-Infinity;
    let confirm=false,session=0,saved=false;
    const key=()=>[vt()?.st.srv?.camera,!!vt()?.tracker()?.stats?.phone?.live,w.VTShowTab.hostSlot()].join('|');
    const canRun=()=>!vt()?.live?.on&&w.RVHostCheck?.tracking()&&!w.VTShowTab?.calibrating?.()&&!w.VTShowTab?.fitting?.();
    function release(){
      active=false;session++;try{reader?.rehearse?.(null);}catch{}
      reader=null;clearInterval(timer);timer=null;
      vt().sendAvatar();
    }
    function stop(why){
      if(!active)return;
      take.stop(why);release();confirm=false;paint();
    }
    function paint(){
      if(!el.open)return;
      const now=performance.now(),status=vt().tracker()?.stats||{},phone=M.health(status);
      if(active){
        if(vt().live.on)return stop('output');
        if(!w.RVHostCheck?.connected())return stop('offline');
        if(key()!==identity)return stop('changed');
        take.tick(status);
        if(take.status().stopped)return stop('end');
        if(now-fresh>8000){
          const t=document.getElementById('trk')?.contentWindow?.__tracker;
          if(t!==reader)return stop('changed');
          reader.renewRehearsal?.();fresh=now;
        }
      }
      const s=take?.status(),q=s?.q;
      const showCount=active&&q.kind==='cue',due=showCount?q.go-s.t:0;
      text('Clock',fmt(s?M.END-s.t:M.END));
      $('Progress').value=s?.t||0;
      text('Phase',!s?'GESTURE CHECK':!active?'SESSION SUMMARY':showCount?'CUE '+(q.i+1)+' / 60':'FREE MOVEMENT   '+(q.i+1)+' / 4');
      $('Main').disabled=!s&&!canRun();
      $('X').hidden=active;
      $('Other').hidden=!s||active&&!showCount;
      $('Other').disabled=showCount&&s.missed;
      text('Other',active?s.missed?'Skipped':'Skip this cue':confirm?'Confirm discard':'Discard');
      if(!s){
        text('Title','Test your tracking');
        text('How','Move naturally for 20 minutes, then follow ten minutes of short cues. This checks for accidental effects and missed gestures. Keep this window visible.');
        text('Notice',vt().live.on?'Turn the avatar Off before starting a private rehearsal.':canRun()?'Your camera is ready. Hand effects stay Off.':'Connect OBS and look into the camera. Calibrate first for the most useful results.');
        text('Main','Start 30-minute rehearsal');
      }else if(active){
        const next=showCount&&due>0?'Get ready · '+Math.ceil(due/1000):showCount?(due>=-3300?'Now':'Rest'):'Next in '+fmt(q.until-s.t);
        text('Title',showCount&&due<-3300?'Relax your hands':q.title);
        text('How',showCount&&due<-3300?'Reset before the next cue. Mark this one skipped if you didn’t do it.':q.note);
        text('Notice',next);
        text('Main','Stop & review');
      }else{
        const why={limit:'Memory limit reached',hidden:'Window hidden',changed:'Camera or host changed',output:'Output switched on',offline:'Connection interrupted'};
        text('Title',s.reason==='end'?'Rehearsal complete':why[s.reason]||'Rehearsal stopped');
        text('How',fmt(s.t)+' recorded. '+s.counts.faces.toLocaleString()+' face samples, '+s.counts.visible.toLocaleString()+' frames with hands and '+s.skipped+' skipped cues.');
        text('Notice',confirm?'Discard this session permanently?':saved?'Save requested. Check your Downloads folder.':'Save the numbers for timing review. Cues still need a person to verify the actual start of each gesture.');
        text('Main',confirm?'Keep results':'Save rehearsal data');
      }
      text('Face',status.faceFound?'Face found':'Face missing');
      text('Hands',active?(now-lastHand<650?handCount+' hands visible':'No hand feed'):span()?'Hand size set':'Default hand size');
      text('Phone',!phone.live?'OBS camera':phone.stale?'Phone readings paused':[phone.battery!=null?phone.battery+'%':null,phone.temperature!=null?phone.temperature+' °C':null,phone.charging?'Charging':phone.plugged===false?'Unplugged':phone.plugged?'Plugged in':null].filter(Boolean).join(' · ')||'Phone');
    }
    function start(){
      if(!canRun()||take)return;
      const t=document.getElementById('trk')?.contentWindow?.__tracker;
      if(!t?.rehearse){text('Notice','Reconnect the tracker, then try again.');return;}
      vt().chooseHandMode('off');
      const run=++session;
      reader=t;fresh=performance.now();identity=key();lastHand=-Infinity;saved=false;
      take=M.create(()=>performance.now(),span());
      active=true;
      reader.rehearse(m=>{if(active&&session===run)take.face(m);});
      vt().sendAvatar();paint();
    }
    function onHand(m){
      if(!active)return;
      take.hand(m);lastHand=performance.now();handCount=m?.hands?.length||0;
    }
    function close(){
      if(active){stop('manual');return;}
      clearInterval(timer);timer=null;el.close();
    }
    function open(){
      if(el.open||active||w.VTShowTab?.calibrating?.())return;
      el.showModal();confirm=false;timer=setInterval(paint,160);paint();
    }
    $('Main').onclick=()=>{
      if(!take)return start();
      if(active)return stop('manual');
      if(confirm){confirm=false;paint();return;}
      const data=take.file();if(!data)return;
      const a=document.createElement('a');a.href=URL.createObjectURL(data);
      a.download='ReactivVibe-rehearsal-'+Date.now()+'.jsonl';
      document.body.appendChild(a);a.click();a.remove();saved=true;paint();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    $('Other').onclick=()=>{
      if(active){take.miss();paint();return;}
      if(confirm){take?.discard();take=null;confirm=false;close();return;}
      confirm=true;paint();
    };
    $('X').onclick=close;
    el.addEventListener('cancel',e=>{e.preventDefault();close();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('hidden');});
    w.addEventListener('pagehide',()=>{if(active)stop('hidden');take?.discard();take=null;});
    for(const type of ['keydown','keyup'])w.addEventListener(type,e=>{
      if(el.open){if(type==='keydown'&&e.key==='Escape'){e.preventDefault();if(!e.repeat)close();}e.stopImmediatePropagation();}
    },true);
    return {open,close,onHand,active:()=>active,visible:()=>el.open,stop};
  }
  w.RVRehearsalView={mount};
})(window);
