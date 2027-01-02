// YOUR CAMERA, the card in Setup. Any camera of this PC (webcam, capture card, virtual camera) or the phone becomes a
// full 9:16 shot: it follows his face, can show more of the room, can be turned, mirrored, zoomed and moved, and every
// camera remembers its own framing. One press on Use a camera allows it; unplugged, it comes back by itself.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  if(root.top!==root||root.location?.origin!=='http://127.0.0.1:8797')return;
  let desk=null;
  root.RVCameraDesk=Object.freeze({
    mount(host,v){if(host&&!desk)desk=api.mount(root,host,v);return desk;},
    onAir:()=>desk?.onAir()||{},holds:()=>desk?.holds()===true,status:()=>desk?.status()||{name:''},
  });
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  const ITSELF=/^OBS Virtual Camera/i;                    // shows OBS itself: never chosen for him
  const plain=n=>n.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)(?=$| \(\d+\)$)/i,'');      // Windows adds a device code to some names
  const SAY={
    off:'Pick any camera on this PC. It becomes a full TikTok picture that follows your face.',
    none:'No camera was found on this PC. Plug one in, then press Use a camera.',
    choose:'Choose the camera that shows you.',
    opening:'Opening your camera…',
    looking:'Finding which way up your camera is. Look at it for a moment.',
    missing:'Your camera is not connected. Plug it back in and it returns by itself.',
    busy:'Another program is using this camera. Close it there, or hide this camera in OBS, and it returns by itself.',
    permission:'The app may not use cameras yet. Press Use a camera.',
    hidden:'The app was not allowed to see your cameras. Press Use a camera again. If nothing changes, open Windows Settings, Privacy, Camera, and allow desktop apps.',
    frozen:'Your camera stopped sending pictures. Opening it again…',
    outside:'Open Setup inside LIVE Link to use a camera on this PC.',
    phone:'Your phone is the camera. This framing is for your phone.',
    phoneOver:'Your phone is connected, so it is the camera now. Disconnect it to go back to this PC’s camera.',
    itself:'This one shows OBS itself, so you may see your own show twice.',
    groupOff:'Pick the camera that shows everybody. Your phone works too. A camera that is only inside OBS cannot be shown here.',
    group:'Everybody in the camera picture is on the show. Nobody is scanned.',
  };

  /** everything but the drawing. io: {F, open, facts(), post(what,body), send(), link(), tracker()} */
  function createDesk(root,io){
    const {F}=io,now=()=>root.performance.now(),turner=F.createTurn();
    let name='',cameras=[],asking=false,choosing=false,note='',mine={},dirty='',saveAt=0,beatAt=-1e9,given='',stream=null,openedAt=0,lastKey='',lastTurn='';
    let count=null,fps=0,use=false,chosen='';               // chosen: picked in the list while off; only the button may open it
    let tookAt=-1e9,flowed=false,held='',shut=0;           // held: the camera that was found upright and is only plugged in again
    const before={};                                       // his own zoom and place, from before Show more of the room
    const camera=io.open(root,{
      open(s){stream=s;openedAt=now();given='';flowed=false;if(held!==name){turner.start(startTurn());held=name;}else turner.start(upNow(),true);},
      close(){stream=null;given='';try{io.tracker()?.useCamera?.(null);}catch{}},
    });
    const phone=f=>f.srv?.delivery?.phoneSelected===true||f.stats?.phone?.live===true;
    // save: the name this framing is kept under. Group camera keeps its own, so two people and one person never share a zoom.
    function which(f=io.facts()){
      const w=phone(f)?{kind:'phone',key:'Phone: '+(f.stats?.phone?.device||'RV Tracker')}:name?{kind:'pc',key:name}:null;
      return w&&{...w,save:(f.group?'Group: ':'')+w.key};
    }
    const book=()=>({...io.facts().srv?.deskCamera?.frames,...mine});
    const frame=()=>F.pick(book(),which()?.save||'');
    /** Group camera never looks for a face, so nothing searches: the turn set here, else the one this camera already stands at */
    function groupTurn(){const g=F.pick(book(),'Group: '+name).turn,own=F.pick(book(),name);return g!=='auto'?g:own.turn!=='auto'?own.turn:own.up||0;}
    // Where the picture starts: the turn he set, else the one this camera was found at before. A new camera: nobody knows yet.
    function startTurn(){const f=F.pick(book(),name);turner.choose(f.turn);return f.turn==='auto'?f.up:f.turn;}
    const upNow=()=>turner.known()?turner.tick(now()/1000,null).turn:undefined;
    function found(turn){                                  // kept with this camera, so it stands upright from the first picture on
      const f=F.pick(book(),name);if(f.turn!=='auto'||f.up===turn)return;
      if(dirty&&dirty!==name)flush();mine=F.keep(mine,name,{...f,up:turn});dirty=name;saveAt=now()+450;
    }
    /** true while a new camera is looked at for the first time. It always ends: at the latest after 12 seconds, or after 5 when
        nothing is looking. */
    const checking=()=>!!name&&!turner.known()&&now()-Math.max(tookAt,openedAt)<(flowed?12000:5000);
    function flush(){if(!dirty)return;const key=dirty;dirty='';io.post('camera-frame',{name:key,frame:F.pick(mine,key)});}
    function change(patch){
      const w=which();if(!w)return;
      mine=F.keep(mine,w.save,{...frame(),...patch});
      if(dirty&&dirty!==w.save)flush();
      dirty=w.save;saveAt=now()+450;
      if('turn' in patch&&w.kind==='pc'&&w.save===w.key)turner.choose(F.pick(mine,w.key).turn);
      io.send();
    }
    async function use1(){                                  // the one he chose, else the last one, else the only one
      const link=io.link();note='';
      if(!link){note=SAY.outside;return;}
      asking=true;
      const ok=await Promise.resolve(link.arm()).catch(()=>null);
      asking=false;
      if(!ok?.ok){note=ok?.note||SAY.permission;return;}
      if(await names()){note=SAY.hidden;return;}
      const own=cameras.filter(n=>!ITSELF.test(n)),last=io.facts().srv?.deskCamera?.last;
      const pick=cameras.includes(chosen)&&chosen||(cameras.includes(last)&&last)||(own.length===1?own[0]:'');
      if(!cameras.length){note=SAY.none;return;}
      if(!pick){choosing=true;return;}
      take(pick);
    }
    /** true = there are cameras, but the app may not see what they are called */
    async function names(){
      try{const {named,hidden}=await camera.list();if(!hidden)cameras=named.map(d=>d.key).sort((a,b)=>ITSELF.test(a)-ITSELF.test(b));return hidden;}catch{return false;/* keep the last list */}
    }
    function take(n){
      flush();choosing=false;note='';chosen='';name=n;use=true;beatAt=-1e9;count=null;fps=0;tookAt=now();held='';shut=0;
      camera.want(n);io.send();tick();
    }
    function stop(){
      flush();name='';held='';choosing=false;note='';camera.want('');io.link()?.stop?.();io.post('desk-camera',{name:''});io.send();
    }
    function measure(f){
      const shot=f.ack?.shot,t=now();
      if(!shot?.live||!Number.isFinite(shot.drawn)){count=null;return;}
      if(!count||shot.drawn<count.n||which(f)?.key!==count.key){count={key:which(f)?.key,n:shot.drawn,t,last:shot.drawn};fps=0;return;}
      if(shot.drawn!==count.last){count.last=shot.drawn;if(t-count.t>=4000){fps=(shot.drawn-count.n)*1000/(t-count.t);count={key:count.key,n:shot.drawn,t,last:shot.drawn};}}
    }
    function tick(){
      const f=io.facts(),t=now(),w=which(f);
      if(dirty&&t>=saveAt)flush();
      measure(f);
      if(name){
        camera.tick();
        if(t-beatAt>=950){beatAt=t;io.post('desk-camera',use?{name,use:true}:{name});use=false;}
        if(f.group){                                       // nobody is scanned: no search, no waiting, and the readers get no picture
          given='';if(stream)camera.good();
        }else{
        const s=f.stats,flowing=!!(stream&&w?.kind==='pc'&&s?.lastFrameAgo>=0&&s.lastFrameAgo<900);
        if(flowing){camera.good();flowed=true;}
        else if(stream&&w?.kind==='pc'&&s&&t-openedAt>6000&&!(s.lastFrameAgo>=0&&s.lastFrameAgo<3500))camera.again();
        const q=turner.tick(t/1000,{flowing,found:!!s?.faceFound,turnBy:q0(f)});
        // The tracker gets the same picture from here; its own window may never open a camera.
        if(stream&&w?.kind==='pc'&&given!==String(q.looking)){try{if(io.tracker()?.useCamera?.(stream,q.looking))given=String(q.looking);}catch{}}
        if(turner.sure()&&q.looking===q.turn)found(q.turn);
        const at=q.turn+'|'+q.looking+checking();if(at!==lastTurn){lastTurn=at;io.send();}
        }
        // Windows or the app says no, for good: then only a new press helps, so the key he has to press has to be there.
        if(stream||camera.problem()!=='permission')shut=0;else if(!shut)shut=t;else if(t-shut>4000)return refused(SAY.hidden);
      }
      const key=(w?.kind||'')+(w?.save||'');if(key!==lastKey){lastKey=key;if(w?.kind==='phone')given='';io.send();}
    }
    function refused(why){if(!name)return;name='';held='';camera.want('');note=why||SAY.permission;io.post('desk-camera',{name:''});io.send();}
    const q0=f=>which(f)?.kind==='pc'&&f.ack?.shot?.live?f.ack.shot.turnBy||0:0;
    function view(){
      const f=io.facts(),w=which(f),shot=f.ack?.shot,problem=name&&!stream?camera.problem():'';
      const state=w?.kind==='phone'?'phone':asking?'opening':choosing?'choose':note&&!name?'check':!name?'off':!stream?(problem==='opening'?'opening':'check'):'on';
      const words={phone:name?SAY.phoneOver:SAY.phone,opening:SAY.opening,choose:SAY.choose,off:chosen?'Press Use a camera to start '+plain(chosen)+'.':f.group?SAY.groupOff:SAY.off,check:note||SAY[problem]||SAY.missing,
        on:ITSELF.test(name)?SAY.itself:f.group?SAY.group:checking()&&now()-openedAt>900?SAY.looking:!f.camMode?'Ready. Choose Face Cam or Group camera to put it on the show.':turner.look()!==0&&f.stats&&!f.stats.faceFound?'Looking for your face…':'Framing is saved for '+plain(name)+'.'};
      const fresh=!!(shot?.live&&w&&shot.w>0),own=cameras.filter(n=>!ITSELF.test(n));
      return {state,group:!!f.group,note:words[state],name,chosen,cameras,pick:!!name||choosing||own.length>1,frame:frame(),can:!!w,kind:w?.kind||'',roomy:!fresh||shot.roomy!==false,
        size:fresh?[shot.w,shot.h]:null,warning:fresh?!f.group&&F.framing(shot)||F.advice({w:shot.w,h:shot.h,fps,ready:true}):null};
    }
    return {use:()=>use1(),choose:n=>name||choosing?(cameras.includes(n)?take(n):undefined):void(chosen=n,note=''),stop,change,tick,view,
      turn(){const w=which();if(!w)return;const at=w.kind==='pc'&&w.save!==w.key?groupTurn():w.kind==='pc'?turner.tick(now()/1000,null).turn:frame().turn==='auto'?0:frame().turn;change({turn:(at+90)%360});tick();},
      /** the picture stays the way up it is now, and nothing turns it any more; pressed again it looks for his face again */
      upright(on){const w=which();if(w?.kind!=='pc'||w.save!==w.key)return;change({turn:on?'auto':turner.tick(now()/1000,null).turn});tick();},
      /** the first press shows the whole camera picture. Off again: his own zoom and place are back. */
      room(on){
        const w=which();if(!w)return;const {zoom,x,y}=frame();
        if(on){before[w.save]={zoom,x,y};change({room:true,zoom:1,x:0,y:0});}else{change({room:false,zoom:1,x:0,y:0,...before[w.save]});delete before[w.save];}
      },
      // As it started. A phone picture is left alone, and a camera that was found on its side stays upright.
      reset(){const w=which();if(!w)return;change(F.pick(null,w.save));tick();},names,refused,
      holds:()=>which()?.kind==='pc',
      onAir(){
        const w=which();if(!w)return {};
        if(w.save!==w.key){const {room,mirror,zoom,x,y}=frame(),turn=groupTurn();return {camFrame:{follow:false,room,mirror,zoom,x,y},...(w.kind==='pc'?{deskCam:{name,turn,look:turn}}:null)};}
        const {follow,room,mirror,zoom,x,y}=frame(),q=turner.tick(now()/1000,null);
        return {camFrame:{follow,room,mirror,zoom,x,y},...(w.kind==='pc'?{deskCam:{name,turn:q.turn,look:q.looking,...(checking()?{wait:true}:null)}}:null)};
      },
      status:()=>({name:which()?.kind==='pc'?name:'',open:!!stream}),
    };
  }

  const ICON='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" d="M4 7h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm12 4 6-3v8l-6-3"/></svg>';
  /** FACE EFFECTS FOR TWO, a trial: what its key says. s = the Picture page's own report, null while the portrait is off */
  const FEEL={off:'Off',opening:'Opening',choose:'Choose',on:'On',check:'Check camera',phone:'Phone'};
  function mount(w,host,v){
    const d=w.document,$=id=>d.getElementById(id);
    const post=(what,body)=>w.fetch('/api/vt/'+what,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.ok?r.json():null,()=>null);
    const T=()=>$('trk')?.contentWindow?.__tracker;
    const desk=createDesk(w,{F:w.RVCameraFrame,open:w.RVCameraOpen,post,send:()=>v.sendAvatar?.(),link:()=>w.RVCameraLink,tracker:T,
      facts:()=>({srv:v.st?.srv,stats:v.tracker?.()?.stats,ack:v.st?.ack?.mask,camMode:!!(v.settings?.mask&&v.settings.camMode),group:!!(v.settings?.mask&&v.settings.camMode&&v.settings.groupCam),on:!!v.live?.on})});
    const knob=(id,label,title)=>'<button type="button" id="'+id+'" aria-pressed="false" title="'+title+'">'+label+'</button>';
    const slide=(id,label,min,max)=>'<label class="rd-cam-slide"><span>'+label+'</span><input type="range" id="'+id+'" aria-label="'+label+'" min="'+min+'" max="'+max+'" step="1"><output id="'+id+'Out"></output></label>';
    host.innerHTML='<div class="rd-cam-title">'+ICON+'<label for="rdCamList">Your camera</label><span id="rdCamState"></span></div>'+
      '<div class="rd-cam-pick"><select id="rdCamList" aria-label="Your camera" aria-describedby="rdCamNote"></select><button type="button" id="rdCamUse"></button></div>'+
      '<button type="button" id="rdCamGroup" aria-pressed="false" aria-describedby="rdCamGroupHint"><b>Group camera</b><span id="rdCamGroupHint">Two or more people. No face tracking.</span><i id="rdCamGroupState"></i></button>'+
      '<p id="rdCamNote" role="status"></p><p id="rdCamWarn" hidden><b></b><span></span></p>'+
      '<div class="rd-cam-look"><div class="rd-cam-keys">'+
        knob('rdCamFollow','Follow my face','The shot moves calmly with you')+
        knob('rdCamRoom','Show more of the room','The whole camera picture in a frame, on a backdrop made from it')+
        knob('rdCamMirror','Mirror','Left and right change places')+
        '<button type="button" id="rdCamTurn" title="Each press is a quarter turn, for a camera fixed on its side">Turn picture</button>'+
        knob('rdCamAuto','Keep me upright','Finds which way up your camera is and turns the picture for you. Press again to keep it as it is')+
        '<button type="button" id="rdCamReset" title="Back to how it started, for this camera">Reset</button></div>'+
      '<div class="rd-cam-slides">'+slide('rdCamZoom','Zoom',100,200)+slide('rdCamX','Left and right',-100,100)+slide('rdCamY','Up and down',-100,100)+'</div></div>';
    const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;},press=(e,on)=>e.setAttribute('aria-pressed',String(!!on));
    let listed='';
    function paint(){
      const q=desk.view(),f=q.frame,phone=q.kind==='phone';
      host.dataset.camera=q.state;text($('rdCamState'),FEEL[q.state]);text($('rdCamNote'),q.note);
      const list=$('rdCamList'),key=JSON.stringify([q.cameras,q.name,q.chosen,q.state==='choose']);
      if(key!==listed&&d.activeElement!==list){
        listed=key;
        const rows=q.cameras.length?q.cameras:q.name?[q.name]:[];
        list.replaceChildren(...(q.name&&rows.length?[]:[new w.Option(rows.length?'Choose a camera':'Cameras on this PC','')]),...rows.map(n=>new w.Option(plain(n),n)));
        list.value=q.name||q.chosen||'';
      }
      list.disabled=!q.cameras.length||!q.pick;list.dataset.why=!list.disabled?'':q.name?'No camera is plugged in right now. Plug yours back in.':'Press Use a camera first. Your cameras then show here.';
      const use=$('rdCamUse');use.hidden=q.state==='choose';use.disabled=q.state==='opening'&&!q.name;use.dataset.on=q.name?'yes':'no';text(use,q.name?'Stop using it':'Use a camera');
      const warn=$('rdCamWarn');warn.hidden=!q.warning;if(q.warning){text(warn.firstChild,q.warning.text);text(warn.lastChild,q.warning.fix);}
      host.querySelector('.rd-cam-look').dataset.ready=String(q.can);
      for(const e of host.querySelectorAll('.rd-cam-look button,.rd-cam-look input')){e.disabled=!q.can;e.dataset.why=q.can?'':'Choose your camera first.';}
      press($('rdCamGroup'),q.group);text($('rdCamGroupState'),q.group?'On':'Off');$('rdCamGroup').title=q.group?'Press again to go back to what you had before':'The whole camera picture with your full show on top. Nobody is scanned';
      if(q.group)for(const id of ['rdCamFollow','rdCamAuto']){$(id).disabled=true;$(id).dataset.why='Group camera does not look for faces. Use Zoom, Left and right, or Turn picture.';}
      press($('rdCamFollow'),f.follow&&!q.group);press($('rdCamRoom'),f.room&&q.roomy);press($('rdCamMirror'),f.mirror);
      const turn=phone?v.st?.srv?.phoneUpright:null;
      press($('rdCamAuto'),!q.group&&(phone?turn?.mode==='auto':f.turn==='auto'));
      if(phone&&v.live?.on)for(const id of ['rdCamTurn','rdCamAuto']){$(id).disabled=true;$(id).dataset.why='This works only while your portrait is off. Set it before you press Start portrait.';}
      if(!q.roomy){$('rdCamRoom').disabled=true;$('rdCamRoom').dataset.why='This camera already fills the whole screen.';}
      const zoom=Math.max(100,Math.round(f.zoom*100));      // 100% is the whole picture, with and without the frame
      for(const [id,val,out] of [['rdCamZoom',zoom,zoom+'%'],['rdCamX',Math.round(f.x*100),''],['rdCamY',Math.round(f.y*100),'']]){
        const e=$(id);if(d.activeElement!==e||!e.matches(':active'))e.value=val;
        e.style.setProperty('--at',(e.value-e.min)/(e.max-e.min)*100+'%');
        text($(id+'Out'),out||(val===0?'Middle':id==='rdCamX'?(val<0?'Left ':'Right ')+Math.abs(val):(val<0?'Down ':'Up ')+Math.abs(val)));
      }
    }
    const act=(id,f)=>$(id).addEventListener('click',()=>{f();paint();});
    $('rdCamUse').addEventListener('click',()=>{if(desk.view().name)desk.stop();else desk.use().then(paint);paint();});
    $('rdCamList').addEventListener('change',e=>{listed='';const n=e.target.value;e.target.blur();if(n)Promise.resolve(desk.choose(n)).then(paint);paint();});
    act('rdCamGroup',()=>v.setGroupCam?.(!desk.view().group));
    act('rdCamFollow',()=>desk.change({follow:!desk.view().frame.follow}));
    act('rdCamRoom',()=>desk.room(!desk.view().frame.room));
    act('rdCamMirror',()=>desk.change({mirror:!desk.view().frame.mirror}));
    act('rdCamReset',()=>desk.reset());
    act('rdCamTurn',()=>{if(desk.view().kind==='phone')phoneTurn(((v.st?.srv?.phoneUpright?.turn||0)+90)%360);else desk.turn();});
    act('rdCamAuto',()=>{const q=desk.view(),p=v.st?.srv?.phoneUpright;if(q.kind==='phone')phoneTurn(p?.mode==='auto'?p.turn||0:'auto');else desk.upright(q.frame.turn!=='auto');});
    const phoneTurn=turn=>post('phone-turn',{turn}).then(r=>{if(r&&v.st?.srv)v.st.srv.phoneUpright=r.phoneUpright;paint();});
    for(const [id,k] of [['rdCamZoom','zoom'],['rdCamX','x'],['rdCamY','y']])$(id).addEventListener('input',e=>{
      let n=Number(e.target.value)/100;if(k!=='zoom'&&Math.abs(n)<.05)n=0;desk.change({[k]:n});paint();});
    w.RVCameraLink?.onStop?.(()=>{desk.refused();paint();});
    w.navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(desk.view().cameras.length)desk.names().then(paint);});
    w.setInterval(()=>{desk.tick();if(host.getClientRects().length)paint();},250);
    paint();
    return desk;
  }
  return {createDesk,mount};
});
