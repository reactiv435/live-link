// The countdown belongs to this host. A restored run always needs an explicit
// Resume. Only the active board with a current picture can signal a finish.
(function(root){
  'use strict';
  const T=root.RVStreamTime;if(!T)return;
  const valid=k=>typeof k==='string'&&/^[0-9a-f]{32}$/.test(k);
  const ready=k=>valid(k)||k==='local';
  const localKey='rv-stream-countdown-1',gap=4000;
  // 3.1 marathon: a RUNNING clock rides out a short board / picture hitch (measured: 1 s hitches, a 20 s cold start) instead of
  // pausing itself until a manual Resume. Starting and resuming keep the strict 4 s proof; the finish still needs a fresh tick.
  const ride=20000,hold=()=>s.state==='running'?ride:gap;
  let s=T.clean(),scope=null,post=null,ui=null,syncing=true,version=0,queue=null,writing=false,retry=null,flight=null;
  let message='Waiting for the board',reason='',lastGood=0,beat=0,ack=0,pictureAt=0,obsSeen=false,room=false,followRoom=false;
  let lastWall=0,lastMono=0,near=0,done=null,stopFinishUntil=0,savedAt=0,lastStamp='';
  const now=()=>Date.now(),board=()=>root.__vt;
  const record=value=>followRoom&&value.state!=='idle'?{...value,roomRequired:true}:{...value};
  function blocked(t){
    const v=board();
    if(!v?.panel.active)return 'Another board is in control. Click here to take over.';
    if(syncing)return 'Checking the current timer…';
    if(!ready(scope))return 'Sign in to LIVE Link to use this host’s timer.';
    if(!v.st.relay||!beat||t<beat||t-beat>=hold())return 'The board disconnected.';
    if(obsSeen&&v.st.srv?.obs!=='ok')return 'OBS disconnected.';
    if(followRoom&&!room)return 'Reconnect TikTok before resuming.';
    if(!v.live.on||!ack||t<ack||t-ack>=hold())return 'Turn on the show picture to start or resume.';
    // A short scene change may interrupt delivery. Never count an old OBS
    // browser source as confirmation once the server knows the real picture.
    if(v.st.srv?.delivery?.pictureReady===false&&
       (!pictureAt||s.state!=='running'||t<pictureAt||t-pictureAt>=hold()))return 'Waiting for the show picture.';
    return '';
  }
  function paint(force=false){
    if(!ui)return;
    const t=now(),ms=T.remaining(s,t),ended=done&&t-done.at<5260;
    const lock=blocked(t),why=s.state==='running'?'':lock||reason;
    const token=[s.id,s.state,s.duration,s.show,s.sound,s.position,s.x,s.y,s.cue,Math.ceil(ms/1000),!!ended,message,why].join('/');
    if(!force&&lastStamp===token)return;
    lastStamp=token;
    ui.draw(s,ms,{why,locked:!!lock,done:!!ended,storage:message},force);
  }
  function onAir(){
    if(!board()?.panel.active)return {};
    if(syncing||!ready(scope))return stopFinishUntil>now()?{timerDismiss:true}:{};
    const t=now(),fin=done&&t-done.at>=0&&t-done.at<1400;
    const shared=fin?{...done,sound:s.sound&&done.sound}:s;
    const view=s.show&&T.screen(shared,t);
    return {...(view?{streamTimer:view}:{}),
      ...(!s.sound?{timerQuiet:true}:{}),...(stopFinishUntil>t?{timerDismiss:true}:{})};
  }
  function send(){
    const v=board();if(v?.panel.active&&v.st.relay)v.sendAvatar();
  }
  function note(str){message=str;paint()}
  function cancelWrites(){
    version++;queue=retry=null;flight?.abort();
  }
  const current=request=>request.version===version&&request.scope===scope&&valid(scope)&&!syncing&&board()?.panel.active;
  async function drain(){
    if(writing)return;
    writing=true;
    try{
      while(queue){
        const request=queue;queue=null;
        if(!current(request)||(request.s.state==='running'&&request.s.end<=now()))continue;
        let result=null;
        const controller=new AbortController(),cut=setTimeout(()=>controller.abort(),5000);
        flight=controller;
        try{result=await post('stream-timer',{lookScope:scope,timer:request.s},controller.signal)}catch{}
        finally{clearTimeout(cut);flight=null}
        if(!current(request))continue;
        if(result?.ok){note('Saved for this host on this computer');continue}
        if(request.attempt<4){
          retry={...request,at:now()+1000*2**request.attempt,attempt:request.attempt+1};
          note('Waiting to save this timer…');
        }else note('Active here. Recovery could not be saved.');
      }
    }finally{writing=false}
  }
  function save(){
    if(syncing||!board()?.panel.active||!ready(scope))return;
    version++;savedAt=now();retry=null;
    if(valid(scope)){
      // The desktop checkpoints a paused copy. A new command always supersedes
      // retries, including one queued before a manual Resume or Reset.
      queue={scope,version,s:record(s),attempt:0};note('Saving timer…');drain();
    }else{
      try{
        localStorage.setItem(localKey,JSON.stringify(record(T.freeze(s,lastGood||savedAt))));
        note('Saved in this browser');
      }catch{note('Session only. Local storage is unavailable.')}
    }
  }
  function replace(next){
    s=T.clean(next);clearTimeout(near);near=0;lastStamp='';
  }
  function check(t){
    return blocked(t)||(lastWall&&(t<lastWall||t-lastWall>=hold()||Math.abs((performance.now()-lastMono)-(t-lastWall))>1600)
      ?'The computer went to sleep or its time changed.':'');
  }
  function checkpoint(){
    if(s.state!=='running'||!valid(scope)||!lastGood||check(now()))return '';
    return '&timerRun='+s.id+'&timerAt='+lastGood;
  }
  function pause(why,at,notify=true){
    if(s.state!=='running')return;
    const left=Math.max(1,Math.min(s.duration,s.end-at));
    replace({...s,state:'paused',end:0,left});done=null;
    reason=why?'Paused. '+why+' Press Resume to continue.':'';
    save();if(notify)send();paint();
  }
  function lost(why='The board disconnected.'){
    beat=ack=0;room=false;
    if(s.state==='running')pause(why,lastGood||now());
    if(done){done=null;stopFinishUntil=now()+2250;send()}
    paint();
  }
  function control(taking){
    // Never send the losing board's stale pause over a new owner's commands.
    // On takeover, wait for a fresh private read before accepting edits.
    cancelWrites();syncing=true;done=null;
    replace(T.freeze(s,lastGood||now()));
    beat=ack=lastWall=lastGood=0;room=false;
    note(taking?'Reading this host’s timer…':'Another board is in control');
  }
  function pulse(){
    const t=now();
    if(s.state!=='running'){
      if(done&&t-done.at>5400)done=null;
      paint();return;
    }
    const why=check(t);
    if(why){pause(why,lastGood||t);return}
    lastWall=t;lastMono=performance.now();
    if(room&&!followRoom){followRoom=true;if(t<s.end)save()}
    const confirmed=Math.min(t,beat,ack,pictureAt||t);
    if(t>=s.end){
      // Wait at most one picture/board cycle after zero. Do not celebrate
      // on an old acknowledgement or replay an interrupted final tick.
      if(t-s.end>=1500){pause('The final tick was interrupted.',lastGood||s.end-1);return}
      if(confirmed<s.end){lastGood=Math.max(lastGood,confirmed);paint();return}
      done={...s,state:'finish',at:t,end:0,left:0};reason='';
      replace({...s,state:'idle',end:0,left:0,id:''});
      followRoom=false;save();send();paint();return;
    }
    lastGood=Math.max(lastGood,confirmed);
    if(scope==='local'&&t-savedAt>=8000)save();
    if(!near&&s.end-t<=1750){
      const expect=s.id;
      near=setTimeout(()=>{near=0;if(s.id===expect)pulse()},Math.max(5,s.end-t+1));
    }
    paint();
  }
  function heartbeat(srv,sender){
    const t=now(),prior=beat;
    if(!srv){lost();return}
    post=sender;beat=t;
    const target=valid(srv.lookScope)?srv.lookScope:
      (srv.embedded||Object.prototype.hasOwnProperty.call(srv,'lookScope')?'':'local');
    const changed=scope!==target,passive=!board()?.panel.active;
    if(changed||syncing||passive){
      if(changed&&scope!==null){ack=0;room=false}
      const had=!!(done||s.state!=='idle'),refresh=changed||syncing;
      cancelWrites();scope=target;syncing=false;done=null;lastGood=lastWall=0;
      reason='';obsSeen=srv.obs==='ok';pictureAt=srv.delivery?.pictureReady?t:0;
      let value=null;
      if(valid(scope))value=srv.savedTimer;
      else if(scope==='local'){
        try{value=JSON.parse(localStorage.getItem(localKey)||'null')}catch{}
      }
      replace(T.freeze(T.clean(value),t));
      followRoom=s.state==='paused'&&value?.roomRequired===true;
      if(had)stopFinishUntil=t+2300;
      message=passive?'Another board is in control':ready(scope)?scope==='local'?'Saved in this browser':'Timer settings stay with this host':'Waiting for LIVE Link to confirm the host';
      if(s.state==='paused')reason='Restored on pause. Press Resume to continue.';
      if(had||s.state!=='idle')send();
      paint(refresh);return;
    }
    if(srv.obs==='ok')obsSeen=true;
    if(srv.delivery?.pictureReady)pictureAt=t;
    if(s.state==='running'&&prior&&(t-prior>=ride||t<prior)){
      pause('The host disconnected.',Math.min(lastGood||prior,prior));return;
    }
    pulse();
    if(retry&&current(retry)&&t>=retry.at&&board().st.relay&&
       (s.state!=='running'||(s.end>t&&!check(t)))){
      queue=retry;retry=null;drain();
    }
  }
  function picture(m,drawn){
    const t=now();
    if(!m?.on||!drawn||!Number.isSafeInteger(m.at)||t-m.at>=gap||m.at>t+500||(m.at<ack&&ack<=t))return;
    if(s.state==='running'&&ack&&(t<ack||t-ack>=ride))pause('The picture disconnected.',lastGood||ack);
    ack=Math.min(t,m.at);
    if(typeof m.clockLinked==='boolean')room=m.clockLinked;
    if(s.state==='running'&&(t>=s.end||room!==followRoom))pulse();
    else if(s.state!=='running')paint();
  }
  function run(duration){
    const v=board(),t=now();
    if(blocked(t)){paint();return}
    const resume=s.state==='paused';
    if(!resume&&(!Number.isInteger(duration)||duration<1000||duration>T.MAX))return;
    const id=resume?s.id:Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
    done=null;lastGood=lastWall=t;lastMono=performance.now();followRoom=room;
    obsSeen=v.st.srv?.obs==='ok';reason='';stopFinishUntil=0;
    replace({...s,id,duration:resume?s.duration:duration,state:'running',end:t+(resume?s.left:duration),left:0});
    save();send();pulse();
  }
  function act(what,data){
    const v=board();if(!v)return;
    if(!v.panel.active)v.claim();
    if(syncing||!ready(scope)){paint(true);return}
    if(s.state==='running')pulse();
    if(what==='start'&&s.state==='idle'){run(data);return}
    if(what==='resume'&&s.state==='paused'){run(s.duration);return}
    if(what==='pause'){pause('',now());return}
    if(what==='reset'||what==='duration'&&s.state==='idle'){
      done=null;followRoom=false;reason='';stopFinishUntil=now()+2250;
      const duration=what==='duration'?data:s.duration;
      replace({...s,id:'',left:0,end:0,state:'idle',duration});
    }else if(what==='options'){
      if(data.show===false){done=null;stopFinishUntil=now()+2250}
      if(data.show===true)stopFinishUntil=0;
      replace({...s,...data});
    }else return;
    save();send();pulse();
  }
  function mount(node){
    if(!node||ui)return;
    ui=root.RVTimerControls?.mount(node,{act,thumb:()=>board()?.st.pvImg,refresh:()=>board()?.touchCard(),
      accent:()=>root.RVColorDesk?.onAir()?.panelTheme||'crimson'});
    paint(true);
  }
  root.addEventListener('pagehide',()=>{
    if(syncing||!board()?.panel.active||!(s.state==='running'||retry||queue||flight))return;
    const closed=record(T.freeze(s,lastGood||now()));
    if(valid(scope)){
      try{navigator.sendBeacon('/api/vt/stream-timer',new Blob([JSON.stringify({lookScope:scope,timer:closed})],{type:'application/json'}))}catch{}
    }else if(scope==='local'){
      try{localStorage.setItem(localKey,JSON.stringify(closed))}catch{}
    }
    replace(closed);
  });
  root.RVTimerDesk=Object.freeze({mount,heartbeat,pulse,act,picture,lost,onAir,control,checkpoint});
})(globalThis);
