// Android is a first-class source in the paired private board. No preview is sent to the portrait.
(function(w,d){
'use strict';
if(w!==w.top || !['http://127.0.0.1:18791','http://127.0.0.1:8797'].includes(location.origin) || location.pathname!=='/vtuber.html')return;
const by=id=>d.getElementById(id), page=w.RVPhoneLink;
let state=null,decoder=null,socket=null,attemptAt=0,last=-1,owner=null,error='',pending=false,waiting=false,pollAt=-Infinity,sequence=0;
let requested=-1,seen=false,turnError=0,asked=false;
const frame=d.createElement('canvas'),ink=frame.getContext('2d',{alpha:false});
let correction={turn:0,ready:false,mode:'auto'},changing=false;
function angle(){
 const reading=w.__vt?.st?.srv?.phoneUpright;
 if(reading&&!changing)correction=reading;
 return correction;
}
function oriented(info){
 const t=angle().turn;
 return t?{rotation:(info.rotation+t)%360,width:t%180?info.height:info.width,height:t%180?info.width:info.height}:info;
}
async function adjust(turn){
 if(changing)return;
 changing=true;
 try{
  const r=await fetch('/api/vt/phone-turn',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({turn})});
  if(!r.ok)throw Error();
  correction=(await r.json()).phoneUpright;
  if(w.__vt?.st?.srv)w.__vt.st.srv.phoneUpright=correction;
  turnError=0;wipe();
 }catch{turnError=performance.now()+4200}
 finally{changing=false}
}
const fresh=()=>last>=0&&performance.now()-last<610;
const eligible=()=>!d.hidden&&w.__vt?.st?.srv?.delivery?.privatePreview===true&&(
  owner==='expressions'? by('rdExpressionFit')?.open&&by('rdShowSelf')?.checked&&!by('rvPre')?.open&&!by('rvFitGuide')?.open&&stats()?.phone?.live===true :
  owner==='guide' ? by('rvFitGuide')?.open&&by('rvFitVideo')?.checked :
  owner==='setup'&&by('rvPre')?.open&&!by('rvFitGuide')?.open&&!!state?.on&&by('rvOwnPreview')?.checked);
// A dropped cable packet or a busy PC keeps the last picture, dimmed, for a moment. Closing, hiding or disconnecting clears it at once.
const HOLD=3000;
let shownAt=-Infinity,usedAt=-Infinity;
const holding=()=>performance.now()-shownAt<HOLD;
function wipe(soft){
 last=-1;
 if(soft===true&&owner==='setup'&&holding()){const f=by('rvOwnFilm');if(f)f.dataset.held='true';return}
 ink.clearRect(0,0,frame.width,frame.height);clearFilm();
}
function stop(who,soft){
 if(who&&owner!==who)return;
 const ws=socket,old=decoder;socket=decoder=null;
 if(ws){ws.onmessage=ws.onerror=ws.onclose=null;try{ws.close()}catch{}}
 old?.stop();wipe(soft);owner=null;attemptAt=0;
}
function image(who){
 if(owner&&owner!==who)stop();
 owner=who;
 if(!eligible()){stop();return null}
 if(!socket&&performance.now()>=attemptAt){
  attemptAt=performance.now()+1200;
  try{
   if(!w.RVPhoneMonitor){error='unavailable';attemptAt=Infinity;return null}
   const ws=socket=new WebSocket('ws://'+location.host+'/phone-video?fit=1');
   const valid=()=>socket===ws&&!!eligible();
   ws.binaryType='arraybuffer';
   decoder=w.RVPhoneMonitor.create({active:valid,requestKey:()=>{if(valid()&&ws.readyState===1)ws.send('k')},
    onClear:()=>wipe(true),onError:reason=>{if(socket===ws){error=reason;stop(null,true);attemptAt=reason==='unavailable'?Infinity:performance.now()+1200}},
    onFrame:(f,info)=>{if(valid()){
     w.RVPhoneMonitor.paint(ink,f,oriented(info),false);last=performance.now();error='';
     // Keep the monitor at the decoder's capped rate. The slower setup
     // status refresh must not turn a moving picture into a slideshow.
     if(owner==='setup'){seen=true;drawFilm()}
    }}
   });
   ws.onmessage=e=>{if(valid())decoder?.push(e.data);else if(socket===ws)stop()};
   ws.onclose=()=>{if(socket===ws){stop(null,true);attemptAt=performance.now()+950;error='closed'}};
   ws.onerror=()=>ws.close();
  }catch{stop();attemptAt=performance.now()+1400;error='closed'}
 }
 return fresh()?frame:null;
}
const say=(id,label)=>{const el=by(id);if(el&&el.textContent!==label)el.textContent=label};
const stats=()=>w.__vt?.tracker?.()?.stats;
async function read(op='status'){
 if(!page||pending||op==='status'&&(waiting||performance.now()-pollAt<640))return;
 const k=++sequence;waiting=true;pending=op!=='status';pollAt=performance.now();
 if(pending){by('rvPickPhone').disabled=true;say('rvPhoneStatus',op==='connect'?'Connecting over USB…':'Disconnecting…');}
 try{const r=await page[op]();if(sequence===k)state=r}
 catch{if(k===sequence)state={on:false,note:'Reopen this LIVE Link build to connect your phone.'}}
 finally{if(k===sequence){waiting=pending=false;by('rvPickPhone').disabled=false}}
}
let selecting=false,sourceError=0;
function waitingBody(srv=w.__vt?.st?.srv){
 const route=srv?.delivery;
 return !!(route?.phoneSelected&&route.bodyRequested&&route.phoneOnly);
}
async function chooseSource(mode){
 const v=w.__vt,s=v?.st?.srv;
 if(selecting||pending||v?.live?.on||!s?.delivery?.phoneSelected||s.delivery.bodyRequested===(mode==='paired'))return;
 const pair=mode==='paired';
 selecting=true;sourceError=0;
 for(const id of ['rvPhoneOnly','rvPhonePair','rvPreStart','rvPreRepeat','rvPickPhone'])by(id).disabled=true;
 say('rvSourceHint',pair?'Checking your OBS camera…':'Returning both hands to your phone…');
 try{
  const r=await fetch('/api/vt/phone-source',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({mode,camera:s.camera||''})});
  if(!r.ok)throw Error();
  const p=await r.json();
  if(!p.ok||p.delivery?.bodyRequested!==pair)throw Error();
  if(v.st.srv===s)s.delivery=p.delivery;
  by('rvOtherCamera').open=pair&&p.delivery.phoneOnly;
 }catch{sourceError=performance.now()+5000}
 finally{selecting=false}
}
function setup(){
 if(!page||by('rvPickPhone'))return;
 const panel=d.createElement('div');panel.id='rvSourceStrip';
 panel.innerHTML=`<button type="button" id="rvPickPhone" aria-pressed="false"><svg width="27" height="39" aria-hidden="true" viewBox="0 0 27 39" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="1" width="21" height="37" rx="5"/><path d="M10 5h7m-7 28h7"/><circle cx="13.5" cy="16" r="3"/><path d="M7 26q7-9 13 0"/></svg><span><strong id="rvPhoneName">Android phone · RV Tracker</strong><small id="rvPhoneStatus">Face, hands and video over USB</small></span><b id="rvPhoneVerb">Connect</b></button>
 <div id="rvTrackingRoute" hidden>
  <div role="group" aria-label="Tracking cameras" aria-describedby="rvSourceHint">
   <button type="button" id="rvPhoneOnly" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="2" width="13" height="20" rx="3"/><path d="M10 5h4m-3 14h2"/></svg>Phone only</button>
   <button type="button" id="rvPhonePair" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="6" width="9" height="16" rx="2"/><path d="M5 19h2m6-3h6v2m-6-6h9V3h-15v1"/></svg>Phone + OBS</button>
  </div>
  <p id="rvSourceHint" role="status"></p>
 </div>
 <p id="rvVideoHelp" role="status" hidden></p>
 <details id="rvOtherCamera"><summary id="rvOtherLabel">Use an OBS camera</summary><p id="rvOtherHelp"></p></details>`;
 const box=by('rvPreInputs');box.before(panel);
 by('rvOtherCamera').append(box,by('rvPrePicker'));
 by('rvPhoneOnly').onclick=()=>chooseSource('phone');
 by('rvPhonePair').onclick=()=>chooseSource('paired');
 const rail=d.createElement('div');rail.id='rvPhoneDock';rail.hidden=true;
 rail.innerHTML=`<div class="rvPocket">
   <canvas id="rvOwnFilm" width="360" height="640" hidden></canvas>
   <div id="rvOwnBlank"><svg viewBox="0 0 58 41" aria-hidden="true">
    <path d="M2 13V3h10m34 0h10v10m0 15v10H46m-34 0H2V28"/>
    <rect x="14" y="12" width="21" height="17" rx="4"/><path d="m35 18 9-5v15l-9-5"/>
   </svg><span id="rvOwnMsg"></span><button type="button" id="rvTryVideo" hidden>Retry preview</button></div>
   <i>PRIVATE</i></div>
   <section id="rvMirrorCheck" aria-label="Check which hand moves" hidden>
    <div id="rvWristStatus" aria-label="Wrist signals"><span id="rvLeftWrist">Left</span><span id="rvRightWrist">Right</span></div>
    <button type="button" id="rvSwapWrists" aria-describedby="rvMirrorHint">
      <svg width="19" height="16" viewBox="0 0 19 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="M1 5h16l-4-4M18 11H2l4 4"/></svg>
      Swap sides <b id="rvMirrorLabel">Mirror</b>
    </button>
    <p id="rvMirrorHint">Raise your right hand. Check the R marker.</p>
   </section>
   <label><input type="checkbox" id="rvOwnPreview" checked> Show phone preview</label>
   <div id="rvTurnRow"><button type="button" id="rvQuarter">Rotate 90°</button><button type="button" id="rvTurnAuto" aria-pressed="true">Auto</button></div><span id="rvTurnStatus" role="status"></span>`;
 by('rvPreObs').parentElement.prepend(rail);
 by('rvSwapWrists').onclick=()=>{
  const v=w.__vt;
  if(!v?.setMirror||!wantsWrists())return;
  v.setMirror(!v.settings.mirror);
  syncMirror();
  drawFilm();
 };
 by('rvQuarter').onclick=()=>adjust((angle().turn+90)%360);
 by('rvTurnAuto').onclick=()=>adjust('auto');
 by('rvOwnPreview').onchange=()=>{resetMonitor();if(by('rvFitVideo'))by('rvFitVideo').checked=by('rvOwnPreview').checked};
 by('rvTryVideo').onclick=()=>{
  if(!state?.connected||!by('rvOwnPreview').checked||!by('rvPre').open||pending)return;
  resetMonitor();by('rvTryVideo').hidden=true;say('rvOwnMsg','Opening preview…');image('setup');
 };
 by('rvPickPhone').onclick=()=>{if(pending)return;const off=state?.on;resetMonitor();if(!off)by('rvOtherCamera').open=false;read(off?'disconnect':'connect')};
 read();
}
function clearFilm(){
 shownAt=-Infinity;
 const f=by('rvOwnFilm');
 if(f&&!f.hidden){f.hidden=true;f.getContext('2d').clearRect(0,0,f.width,f.height);by('rvOwnBlank').hidden=false}
}
function resetMonitor(){
 stop('setup');requested=-1;seen=false;error='';attemptAt=0;
}
function mirrorOn(){return w.__vt?.settings?.mirror!==false}
function wantsWrists(includeWaiting=false){
 const s=w.__vt?.st?.srv, a=w.__vt?.settings;
 return !!(s?.delivery?.privatePreview&&!s.delivery.direct&&(s.delivery.phoneOnly||includeWaiting&&s.delivery.phoneSelected)&&!s.delivery.bodyRequested&&
  !a?.mask&&['cat07','hatter15'].includes(a?.character)&&
  !d.hidden&&by('rvPre')?.open&&!by('rvFitGuide')?.open&&by('rvOwnPreview')?.checked&&
  !by('rvPhoneDock')?.hidden);
}
function wristCheck(){
 if(!wantsWrists()||!fresh())return null;
 const sample=by('trk')?.contentWindow?.__tracker?.wristCheck?.();
 if(!sample||sample.turn!==angle().turn)return null;
 // CameraX may send 4:3 tracking beside a 16:9 video. The seen/edge
 // signal is valid across crops, but the centroids cannot be overlaid.
 return Math.abs(sample.w*frame.height/(sample.h*frame.width)-1)>.04?
  {...sample,lightsOnly:true}:sample;
}
function syncMirror(){
 const strip=by('rvMirrorCheck');
 if(!strip)return;
 // A cable loss clears samples immediately but leaves the wrist controls in place.
 const show=wantsWrists(true), mirror=mirrorOn();
 strip.hidden=!show;
 if(!show)return;
 const button=by('rvSwapWrists');
 button.disabled=!wantsWrists()||!w.__vt?.setMirror||selecting||pending||changing;
 say('rvMirrorLabel',mirror?'Mirror':'Camera');
 by('rvWristStatus').dataset.mirror=String(mirror);
 const sample=wristCheck();
 for(const [key,id] of [['left','rvLeftWrist'],['right','rvRightWrist']]){
  const p=sample?.[key], value=p?(p[2]?'seen':'edge'):'missing';
  const node=by(id);
  if(node.dataset.state!==value){
   node.dataset.state=value;
   node.setAttribute('aria-label',key+' wrist '+(p?p[2]?'in view':'partly in view':'out of view'));
  }
 }
 say('rvMirrorHint',!fresh()?'Waiting for your phone picture.':
  !sample?.right?(sample?.lightsOnly?'Raise your right hand. Watch Right.':'Raise your right hand. Look for R.'):
  !sample?.left?'Right wrist found. Raise your left.':
  !sample.left[2]||!sample.right[2]?'Keep your fingertips in view.':
  mirror?'Your right moves screen right.':'Your right moves screen left.');
 return sample?.lightsOnly?null:sample;
}
// Draw labels only on the private view, after rotation + mirror. Never
// paint onto the source that supplies the calibration or the portrait.
function drawWrist(c,f,p,letter,colour){
 if(!p)return;
 const x=(mirrorOn()?1-p[0]:p[0])*f.width,y=p[1]*f.height;
 const r=Math.max(12,Math.min(20,f.height*.038));
 const a=Math.max(r+3,Math.min(f.width-r-3,x+(x<f.width/2?-1:1)*r*1.5));
 const b=Math.max(r+3,Math.min(f.height-r-3,y+r*1.38));
 c.save();
 c.strokeStyle='#0b070d';c.lineWidth=r*.36;
 c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
 c.strokeStyle=colour;c.lineWidth=r*.17;c.stroke();
 c.fillStyle=colour;c.beginPath();c.arc(x,y,r*.31,0,Math.PI*2);c.fill();
 c.fillStyle='#0d0911';c.beginPath();c.arc(a,b,r,0,Math.PI*2);c.fill();
 if(!p[2])c.setLineDash([r*.5,r*.28]);
 c.stroke();
 c.fillStyle=colour;c.textBaseline='middle';c.textAlign='center';
 c.font='700 '+Math.round(r*1.3)+'px RVHeading, "Segoe UI", sans-serif';
 c.fillText(letter,a,b+1);c.restore();
}
function drawFilm(){
 const f=by('rvOwnFilm');
 if(!f||!fresh()||!eligible()||owner!=='setup')return;
 // One rotation in phone-monitor, then one mirror in this private view.
 // Use the decoded aspect ratio. A fixed portrait surface clipped wide
 // cameras to a small strip inside a second layer of letterboxing.
 if(f.width!==frame.width)f.width=frame.width;
 if(f.height!==frame.height)f.height=frame.height;
 const c=f.getContext('2d');c.save();if(mirrorOn())c.setTransform(-1,0,0,1,f.width,0);
 c.drawImage(frame,0,0);c.restore();
 const wrists=syncMirror();
 drawWrist(c,f,wrists?.left,'L','#ffb26e');
 drawWrist(c,f,wrists?.right,'R','#74e6ef');
 f.hidden=false;f.dataset.held='false';by('rvOwnBlank').hidden=true;shownAt=performance.now();
}
function preview(live,using,face,proceeding){
 const show=by('rvOwnPreview').checked;
 const want=show&&live&&!pending&&!d.hidden;
 if(want){
  if(requested<0)requested=performance.now();
  image('setup');
 }else if(!(show&&!d.hidden&&holding()))resetMonitor();
 const film=by('rvOwnFilm');
 if(!film.hidden&&!holding())clearFilm();
 // The dimmed last picture counts as visible: the words, the hint and the retry key wait until the gap is real.
 const visible=!film.hidden;
 if(visible&&!fresh())film.dataset.held='true';
 const age=performance.now()-requested;
 const retry=want&&!visible&&(seen||error==='unavailable'||age>=2600);
 const tracking=using&&face;
 // Transport activity is not evidence that a camera image is visible.
 const video=visible?'Preview ready':!show?'Preview hidden':!live?'Phone offline':
  retry?tracking?'Tracking only':'No picture':state.videoStandby?'Waking video…':'Opening preview…';
 say('rvOwnMsg',!live?'Connect RV Tracker':!show?'Preview hidden':retry?
  error==='unavailable'?'Decoder unavailable':seen?'Picture paused':'No video yet':video);
 by('rvTryVideo').hidden=!retry;
 by('rvTryVideo').disabled=proceeding;
 const hint=!retry?'':
  error==='unavailable'?'This window cannot decode phone video. Use the tracking guide or choose an OBS camera below.':
  state.videoStandby?'Phone video is asleep. Keep RV Tracker open and choose Retry preview.':
  state.videoHz>0?'Video is arriving without a usable picture. Retry the preview. If it stays blank, reopen RV Tracker.':
  'Keep RV Tracker open on your phone and choose Retry preview. If the picture stays blank, reconnect the USB cable.';
 say('rvVideoHelp',hint);by('rvVideoHelp').hidden=!hint;
 say('rvPreObs',visible?'Phone picture visible':!show?'Preview hidden':!live?'USB connection':retry?'No phone picture':'Starting preview');
 by('rvPreObs').dataset.ok=String(visible);
 return {video,visible,retry,show};
}
function paint({face,fit,local,ok,busy,proceeding,input,canStart,body,group=false}){
 if(!page||!local||!by('rvPickPhone'))return;
 if(busy){stop('setup');clearFilm();requested=-1;return}
 read();
 const live=!!state?.connected,on=!!state?.on,using=!!input.phone;
 const obs=!!(!using&&input.desktop&&input.feed);
 const model=state?.model||'';
 const label=/SM-S948/i.test(model)?'Galaxy S26 Ultra':model||'Android phone';
 by('rvPickPhone').setAttribute('aria-pressed',String(on));
 by('rvPickPhone').disabled=proceeding||pending||selecting;
 if(using)usedAt=performance.now();
 const dock=on&&(!obs||performance.now()-usedAt<HOLD);
 by('rvPhoneDock').hidden=!dock;
 const previewState=dock?preview(live,using,face,proceeding):null;
 syncMirror();
 if(!pending){
  say('rvPhoneName',(live?label:'Android phone')+' · RV Tracker'+(live&&state.version?' '+state.version:''));
  const source=group?'Camera picture only. Nobody is scanned.':obs?'OBS is tracking':!using?'Waiting for phone tracking':face?'Face found':'Looking for face';
  say('rvPhoneStatus',!on?state?.note&&state.note!=='Android tracking is off.'?state.note:'Connect by USB for face, hands and optional video':
    !live?state?.note||'Connecting…':previewState?source+'  ·  '+previewState.video:source);
  say('rvPhoneVerb',on?'Disconnect':'Connect');
 }
 const camera=input.camera?.name,srv=w.__vt?.st?.srv;
 const route=srv?.delivery,selected=on&&route?.phoneSelected===true,pair=!!route?.bodyRequested;
 const missing=selected&&waitingBody(srv),locked=!!w.__vt?.live?.on;
 by('rvTrackingRoute').hidden=!selected;
 by('rvPhoneOnly').setAttribute('aria-pressed',String(!pair));
 by('rvPhonePair').setAttribute('aria-pressed',String(pair));
 by('rvPhoneOnly').disabled=by('rvPhonePair').disabled=selecting||locked||pending||proceeding;
 if(!selecting)say('rvSourceHint',performance.now()<sourceError?'The camera changed. Check your selection and try again.':
  locked?'Turn off the avatar before changing tracking cameras.':
  !pair?'Use the phone for face, hands and full body. No OBS camera needed.':
  missing?'Keep the body camera visible on Program. Use Studio Mode when linking your portrait.':
  'Your phone tracks your face. OBS follows your hands and legs on 07 and 15.');
 by('rvOtherCamera').hidden=selected&&!pair;
 const choose=missing||!on&&srv?.obs==='ok'&&srv.cameraWhy==='ask'&&!camera;
 if(choose&&!asked){
  by('rvOtherCamera').open=true;
  if(missing&&srv.camera)by('rvPrePicker').open=true;
 }
 asked=choose;
 say('rvOtherLabel',route?.direct?'Use an OBS camera instead':camera?(obs?'Using OBS · ':input.desktopFit?'Body and hands · ':'OBS camera · ')+camera:
   on?'Use OBS instead or add a body camera':'Use an OBS camera');
 say('rvOtherHelp',camera?obs?'This camera is tracking you. The calibration guide shows the selected camera when its preview is available.':
   input.desktopFit?'Look at your phone. Show your hands and feet to this OBS camera. Disconnect RV Tracker above to use OBS alone.':
   on?'Disconnect RV Tracker above to use OBS alone. You can also use the phone alone for full body.':
   'Make this camera visible in the current OBS scene and stay in view.':
   srv?.obs&&srv.obs!=='ok'&&w.RVObsWords?.say(srv.obs)||
   'In OBS, open a scene with your camera visible. Pick it here if more than one appears.'+(on?' Disconnect RV Tracker above to use OBS alone.':''));
 if(missing){
  say('rvOtherLabel','Choose a body camera');
  say('rvOtherHelp',srv?.obs!=='ok'?'Open OBS and show the camera in your Program scene. Check its WebSocket connection.':
    'Choose the camera that shows your hands and both feet. It must be visible in the current Program scene.');
 }else if(selected&&pair&&camera&&input.desktopFit){
  say('rvOtherHelp','Keep this camera on Program. Use Studio Mode to link your portrait to Preview.');
 }
 if(!dock){
  resetMonitor();clearFilm();by('rvVideoHelp').hidden=true;
  // A waiting USB device cannot hide or disarm a working OBS camera.
  if(obs&&face&&!fit)return {title:'Ready to calibrate',detail:'Look '+(route?.direct?'into your camera':'at the OBS camera')+' and keep both hands in view. The guide will ask for your palms.'};
  if(!ok&&!proceeding){
   if(srv?.obs==='ok'&&(srv.camera||choose))return;
   return {title:'Choose your camera',detail:'Press Use a camera for a webcam, DroidCam or capture card. Press Connect for a phone with RV Tracker.'};
  }
  return;
 }
 const upright=angle(),auto=upright.mode==='auto';
 by('rvTurnAuto').setAttribute('aria-pressed',String(auto));
 by('rvTurnAuto').disabled=by('rvQuarter').disabled=!live||changing||locked;
 say('rvTurnStatus',!live?'':locked?'Turn off your avatar to rotate.':
  performance.now()<turnError?'Rotation failed. Try again before opening Show.':changing?'Rotating…':
  auto&&!upright.ready?'Face the phone for auto rotation.':
  (auto?'Auto':'Manual')+' · '+upright.turn+'°'+(previewState.visible?' · Sideways? Rotate 90°':''));
 if(group){say('rvPreTracker','No face tracking');by('rvPreTracker').dataset.ok='true';return}
 say('rvPreCamera',!live||!using?'Waiting for RV Tracker':face?'Face found':'Look at your phone');
 by('rvPreCamera').dataset.ok=String(live&&using&&face);
 const bodyHands=input.desktopFit===true;
 say('rvPreTracker',missing?'Waiting for body camera':body?.on?body.label:fit?'Hands calibrated':bodyHands?'Hands · OBS camera':'Hands · RV Tracker');
 by('rvPreTracker').dataset.ok=String(body?.on?body.measured===true:fit);
 if(proceeding)return;
 if(selecting||missing){
  by('rvPreStart').disabled=by('rvPreRepeat').disabled=true;
  by('rvPreStart').hidden=by('rvPreRepeat').hidden=true;
  if(selecting)return {title:'Changing cameras',detail:'Keep your face in view.'};
  return {title:'Add a body camera',detail:'Choose a full-length OBS camera below, or select Phone only to keep using your phone for both face and hands.'};
 }
 if(!fit&&(!ok||!using)){
  by('rvPreStart').disabled=true;
  say('rvPreStart','Waiting for your phone');
 }
 if(!live)return {title:'Connect your phone',detail:state?.note||'Open RV Tracker and connect over USB.'};
 if(using&&!face&&canStart&&body?.legs)return {title:'Body in view',detail:'Your face is too far away for fine expressions. Step closer to talk or open Show to dance.'};
 if(!using||!face)return {title:'Look at your phone',detail:'Center your face in the phone camera. Keep RV Tracker open.'};
 const {visible,show,retry}=previewState;
 if(fit){
  if(!visible)return {title:'Avatar tracking ready',detail:!show?
   'Your private preview is hidden. Open Show to animate your avatar.':
   'Face and hands are calibrated. Open Show for your avatar. Face Cam needs a camera picture.'};
  return;
 }
 const hands=bodyHands?'Show both palms to the OBS camera when prompted.':'Show both palms to your phone when prompted.';
 return {title:'Ready to calibrate',detail:!visible&&(retry||!show)?
    'Follow the tracking outlines. '+hands:
    'Look at your phone. '+hands};
}
function exit(who){
 stop(who);
 if(!who){requested=-1;seen=false;error='';asked=false}
}
d.addEventListener('visibilitychange',()=>{if(d.hidden)exit()});
w.addEventListener('pagehide',()=>exit());
w.RVPhoneFit=Object.freeze({setup,paint,image,stop:exit,wantsWrists,selecting:()=>selecting||waitingBody(),
 reason:()=>error==='unavailable'?'Guide · no video decoder':error?'Guide · tracking only':'Phone tracking guide',
 using:()=>stats()?.phone?.live===true});
})(window,document);
