// Local pre-show surface. Only the host's board loads this script.
// Private by default. A verified launch may restore our own overlay. OBS controls outputs.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else api.start(root);
})(globalThis,function(){
  'use strict';
  function camera(s){
    if(s?.delivery?.privatePreview)return s.delivery.sceneReady===true;
    return !!(s?.obs==='ok'&&s.camera&&!s.avatar?.problem&&!s.avatar?.removed&&s.delivery?.sceneReady!==false);
  }
  function found(s){
    return !!(s?.faceFound&&s.lastFrameAgo>=0&&s.lastFrameAgo<1200);
  }
  function diagnosis(s,face,input){
    if(s?.delivery?.privatePreview){
      if(!camera(s)){
        if(s.obs==='ok'&&s.cameraWhy==='ask')return ['Choose your camera','Pick the picture that shows you. For full body, choose a view that includes both feet.'];
        if(s.obs==='ok'&&s.camera)return ['Camera outside the scene','Choose a camera visible in the current OBS scene, or use RV Tracker for your face.'];
        if(s.obs==='ok')return ['Choose your camera','Press Use a camera for a webcam, DroidCam or capture card. Press Connect for a phone with RV Tracker.'];
        const hint=s.obs==='password'?'The OBS connection needs attention.':s.obs==='off'?'The OBS connection is disabled.':'Open OBS with your camera visible.';
        return ['Connect a camera or phone',hint+' To use your phone alone, choose Start Phone Link in LIVE Link and open RV Tracker.'];
      }
      if(input&&!input.feed)return [input.wasSending?'Tracking paused':'Connecting to your camera',
        s.delivery.direct?'The camera card says what your camera needs.':input.phone||input.only?'Keep RV Tracker open and check the phone connection.':'Check that your selected camera is showing a moving picture in OBS.'];
      if(s.delivery.direct)return face?['Camera connected','Sit or stand where you host. Face the lens and keep both hands in reach of the camera.']:['Look into your camera','Face your camera in good light. Keep your eyes and mouth visible.'];
      if(input?.phone&&!face)return ['Look at your phone','Keep your eyes and mouth in view of RV Tracker.'];
      if(s.delivery.phoneOnly&&s.delivery.phoneSelected)
        return ['RV Tracker connected','Your phone follows your face and hands. Choose Standing or Auto to use this same picture for your body.'];
      if(s.delivery.phoneOnly&&face&&s.cameraWhy==='ask')
        return ['RV Tracker connected','Calibrate close enough to see your eyes. Then step back until both shoes are in the picture.'];
      if(s.delivery.phoneOnly&&face&&s.camera&&s.cameras?.length>1)
        return ['RV Tracker connected','Your phone is the only camera in use. Select Auto or Standing for leg tracking.'];
      if(s.delivery.phoneOnly)return face?['RV Tracker connected','Look at the phone and relax your face. You can step back after calibration.']:['Look at your phone','Face the phone camera in good light while RV Tracker is open.'];
      if(input?.phone&&input.desktopFit)
        return ['Ready to calibrate','Keep looking at your phone. Show both open palms to your selected OBS camera.'];
      if(input?.phone&&!input.legs?.paired)
        return ['Ready to calibrate','Show your face and both open palms to RV Tracker.'];
      return face?['Ready to calibrate','Sit or stand where you host. Face the lens and keep both hands in reach of the camera.']:['Look into your camera','Face your camera or RV Tracker in good light. Keep your eyes and mouth visible.'];
    }
    if(!s)return ['Finding OBS','Keep OBS open on the same computer. This check reconnects automatically.'];
    if(s.obs==='closed')return ['Open OBS','Choose the scene you use for the show. We’ll connect as soon as OBS is ready.'];
    if(s.obs==='off')return ['Enable the OBS connection','In OBS open Tools → WebSocket Server Settings. Select Enable WebSocket server, then OK.'];
    if(s.obs==='password')return ['Connect this computer','In OBS open Tools → WebSocket Server Settings → Show Connect Info. Copy the server password into the box below.'];
    if(s.obs!=='ok')return ['Connecting to OBS','Waiting for OBS to respond.'];
    if(s.delivery?.waitingForIdle)return s.delivery.active?['OBS is already in use','The current picture stays as it is. Return to LIVE Link to continue your show.']:['Checking OBS outputs','Waiting for OBS to confirm the show can be restored.'];
    if(!s.camera)return s.cameraWhy==='ask'?['Which camera shows you?','Choose the picture you want. We’ll remember that source for your next show.']:['Add a camera to your show scene','In OBS, add a Video Capture Device or DroidCam. For RV Tracker, use Add Phone Camera here.'];
    if(s.avatar?.removed)return ['Restore the avatar source','Open the controls and choose Add VTuber to OBS under More.'];
    if(s.avatar?.problem==='not-visible')return ['Your camera is hidden','Show the camera source in the OBS scene you use for the show.'];
    if(s.avatar?.problem==='name-taken')return ['Check the OBS source name','Another source already uses the name “VTuber Avatar”. Give that source a different name and try again.'];
    if(s.avatar?.problem)return ['Check your OBS scene','Make sure your camera appears in OBS. If the connection still fails, close the check and reopen it from LIVE Link.'];
    if(s.delivery?.sceneReady===false)return ['Choose your show scene in OBS','Use a scene that shows your saved camera. We’ll follow the scene you select.'];
    if(!face)return ['Look into your camera','Use your usual show position. Check the lighting and make sure your face is inside the picture.'];
    return ['Camera connected','Sit or stand where you’ll host the show. Relax your face, then show both palms when prompted.'];
  }
  // Open Show with: the same looks the main page offers. L is VTLogic, and its isCharacter alone decides who is unlocked.
  const NAMES={cat07:['Melanie','3D host'],hatter15:['Scientist','3D host'],ryo:['Ryo','Classic'],melanie:['Melanie','Classic']};
  // melanie3d false (show31.config.json) = the 3D Melanie is not offered.
  function choices(L,settings,masks,melanie3d){
    const style=settings?.maskStyle||'classic',more=Object.keys(L?.CHARACTERS||{}).filter(id=>!NAMES[id]);
    return [{id:'camera',name:'Just my camera',kind:'Face Cam',ok:true,pic:''},
      {id:'group',name:'Group camera',kind:'Two or more',ok:true,pic:''},
      {id:'mask',name:masks?.find(m=>m.id===style)?.label||'Mask',kind:'Mask',ok:true,pic:'assets/ui/thumbs/style-'+style+'.webp'},
      ...[...Object.keys(NAMES),...more].filter(id=>id!=='cat07'||melanie3d!==false).map(id=>{
        const ok=L?.isCharacter?.(id)===true,[name,kind]=NAMES[id]||[L.CHARACTERS[id].label||'Host','Host'];
        return {id,name,kind:ok?kind:'Locked for now',ok,pic:ok?'assets/ui/'+id+'.jpg':''};
      })];
  }
  const chosen=v=>v.settings.mask?v.settings.camMode?v.settings.groupCam?'group':'camera':'mask':v.settings.character;
  // The page's own switches, so the pick is saved the way every other pick is.
  function choose(v,id,L){
    if(!id||chosen(v)===id)return false;
    if(id==='group'){
      if(!v.setGroupCam)return false;
      v.setGroupCam(true);
    }else if(id==='camera'){
      if(!v.setCamMode)return false;
      if(!v.settings.mask)v.setCharacter('mask');
      v.setCamMode(true);
    }else if(id==='mask'||L?.isCharacter?.(id)===true)v.setCharacter(id);
    else return false;
    return true;
  }
  function start(w){
    const d=w.document,$=id=>d.getElementById(id),vt=()=>w.__vt,ui=()=>w.VTShowTab;
    let curtain=null,refreshCast=null,castStyle='',active=false,queueFit=false,fitted=null,back=false,timer=null,launched=false,lastObs='';
    const homes=[];
    let phoneBusy=false,phoneScene='',phoneAdded=false;
    const srv=()=>vt()?.st.srv;
    const preview=()=>srv()?.delivery?.privatePreview===true||['127.0.0.1:18791','127.0.0.1:8797'].includes(w.location.host);
    const connected=()=>!!(camera(srv())&&(vt()?.st.srvFails||0)<2);
    // GROUP CAMERA: nobody is scanned and nothing is calibrated. Ready = the camera that goes on the show is really there:
    // one of this PC, held open by the desk, or the phone. A camera that is only inside OBS is no picture for this page.
    const group=()=>{const a=vt()?.settings;return !!(a?.mask&&a.camMode&&a.groupCam)};
    const groupReady=()=>{
      const q=srv()?.delivery;
      return !!(group()&&connected()&&(q?.direct?w.RVCameraDesk?.status?.().open===true:q?.phoneSelected===true||q?.phoneOnly===true));
    };
    // In the private fitting, a camera in the OBS scene is a choice, not
    // evidence of moving video. The worker publishes its own clock every
    // 500 ms. Age that sample here too, including while the board was hidden.
    let selectedName='',afterSelection=-Infinity;
    function privateInput(t){
      if(!preview())return null;
      const s=srv(),q=t?.stats,legs=q?.lowerBody;
      const age=w.performance.timeOrigin+w.performance.now()-q?.now;
      const current=connected()&&age>=-1&&age<1050;
      const phone=q?.phone?.live===true,only=s?.delivery?.phoneOnly===true;
      const camera=!only&&s?.delivery?.sceneReady&&s.obs==='ok'&&s.cameras?.find(c=>c.name===s.camera);
      // Settings change immediately. Don't relabel the previous camera's
      // last result while waiting for the next worker report.
      if(camera&&selectedName!==camera.name){
        if(selectedName&&Number.isFinite(q?.now))afterSelection=q.now;
        selectedName=camera.name;
      }
      const selected=current&&camera&&q.now>afterSelection&&t.settings?.sourceName===camera.name&&t.obs?.state==='connected';
      const frame=current&&q.lastFrameAgo>=0&&q.lastFrameAgo+age<(phone?700:1200);
      const direct=!!(current&&s.delivery.direct&&frame&&q.source==='cam');
      const desktop=direct||!!(selected&&(phone?legs?.paired&&legs.desktop:frame&&q.source==='obs'));
      return {phone,only,camera,direct,desktop,legs,desktopFit:desktopHands(),feed:phone?frame:desktop,
        fallback:!phone&&q?.phone?.faces>0,wasSending:q?.frames?.in>0};
    }
    let sample=-1,freshAt=-1,faceSource='',since=0;
    // A camera can come back while its last report is still in the window.
    // Require a completed detection beyond that report on this exact input.
    function suspendFace(){
      faceSource='';freshAt=-1;since=0;
    }
    const tracking=(t=vt()?.tracker?.(),input=privateInput(t))=>{
      const stats=t?.stats;
      if(!connected()||!found(stats)||(input&&!input.feed)){
        if(input)suspendFace();
        return false;
      }
      // A phone packet can arrive even when its face worker is stuck.
      // frames.face counts completed detections on either source.
      const now=w.performance.now(),frame=!input&&stats.phone?.live?stats.phone.faces:stats.frames?.face;
      if(!Number.isFinite(frame)){if(input)suspendFace();return false;}
      if(input){
        const source=key();
        if(source!==faceSource||frame<sample){
          faceSource=source;sample=frame;freshAt=-1;since=0;
          return false;
        }
      }
      if(sample!==frame){sample=frame;freshAt=now;}
      // A frozen worker can leave a convincing old "face found" result.
      if(input&&freshAt>=0&&now-freshAt>=1050)suspendFace();
      return freshAt>=0&&now-freshAt<1050;
    };
    // The calibration itself is already local. Store a matching stamp,
    // scoped to the selected profile, its actual camera and its orientation.
    const storageKey=()=>'rv28.fitting.'+ui()?.hostSlot?.();
    const key=()=>{
      const s=srv(),cam=s?.cameras?.find(c=>c.name===s.camera),phone=vt()?.tracker?.()?.stats?.phone;
      if(group())return JSON.stringify(['group camera',s?.delivery?.direct?w.RVCameraDesk?.status?.().name||'':'phone']);
      // Only actual lens/device changes advance this local counter. A new
      // connection or a repeated phone greeting is still the same fitting.
      const change=Number.isSafeInteger(phone?.revision)&&phone.revision>0?[phone.revision]:[];
      if(s?.delivery?.direct)return JSON.stringify(['desk camera',ui()?.hostSlot?.(),w.RVCameraDesk?.status?.().name||'',...(vt()?.tracker?.()?.stats?.src||[]),vt()?.tracker?.()?.settings?.turn||0]);
      if(s?.delivery?.privatePreview&&s.delivery.phoneOnly)return JSON.stringify(['phone only',ui()?.hostSlot?.(),phone?.pic?.[0],phone?.pic?.[1],...change]);
      return JSON.stringify([s?.camera,cam?.kind,s?.view?.turn||0,s?.view?.flip||'none',
        ui()?.hostSlot?.(),phone?.live?['phone',phone.pic?.[0],phone.pic?.[1],...change]:false,s?.delivery?.signature||'']);
    };
    // A guided scan must use one uninterrupted input. Keep the USB session
    // counter out of the saved fit so the same lens can resume after reconnect.
    function fitSource(){
      if(!connected())return null;
      const s=srv(),phone=vt()?.tracker?.()?.stats?.phone;
      if(s.delivery?.phoneOnly&&!s.delivery.direct&&!phone?.live)return null;
      if(!s.delivery?.phoneOnly&&!s.camera)return null;
      if(phone?.live&&!(phone.pic?.[0]>0&&phone.pic?.[1]>0))return null;
      return JSON.stringify([key(),phone?.live?phone.switches:0,phone?.live?phone.turn:0]);
    }
    function desktopHands(){
      const s=srv(),a=vt()?.settings;
      return !!(s?.delivery?.privatePreview&&connected()&&!s.delivery.phoneOnly&&s.obs==='ok'&&
        !a?.mask&&['cat07','hatter15'].includes(a?.character)&&
        s.cameras?.some(c=>c.name===s.camera&&c.kind&&c.kind!=='rv_phone'));
    }
    function phoneBody(){
      const s=srv(),a=vt()?.settings;
      return !!(s?.delivery?.privatePreview&&connected()&&s.delivery.phoneOnly&&!s.delivery.bodyRequested&&
        !a?.mask&&['cat07','hatter15'].includes(a?.character));
    }
    // The scan of the person who hosts now. Another person's new scan must not void this one (js/host28/host-scans.js).
    const faceStamp=()=>{const m=srv()?.mask,n=ui()?.hostSlot?.()||1;return m?.faces?m.faces.own?.[n]||m.faces.shared||0:m?.rest||0;};
    let localFit=null;
    function rememberFit(){
      const d=srv()?.delivery;
      localFit=preview()?{slot:ui()?.hostSlot?.(),rest:faceStamp(),span:ui()?.handSpan?.(),
        canResume:!!(d?.phoneOnly||d?.signature),
        phone:vt()?.tracker?.()?.stats?.phone?.live===true}:null;
    }
    let returning=false,restored=false,match='',ignoreSaved=false,proceeding=false,notice='';
    let intent=0;
    function savedFit(){
      try{
        const profile=JSON.parse(w.localStorage.getItem(storageKey())||'null');
        return !!(srv()?.delivery?.signature&&profile&&profile.key===key()&&profile.rest&&profile.rest===faceStamp()&&
          profile.span&&profile.span===ui()?.handSpan?.());
      }catch{return false}
    }
    function storeFit(){
      if(!valid()||!connected()||!srv()?.delivery?.signature||!ui()?.handSpan?.()||!faceStamp())return;
      try{w.localStorage.setItem(storageKey(),JSON.stringify({key:fitted,rest:faceStamp(),span:ui().handSpan()}));}catch{}
    }
    // Somebody else took the chair: their own saved setup may come back on the desk too, not only in this window.
    let chair,swapped=false;
    function valid(){
      const who=ui()?.hostSlot?.();
      if(who!==chair){if(chair!==undefined&&!active){swapped=true;ignoreSaved=false;}chair=who;}
      // A matched phone fit can resume if the host chooses Phone only.
      // While a requested body camera is missing, don't label it calibrated.
      if(preview()&&w.RVPhoneFit?.selecting?.())return false;
      // A private fit can wait for its own source, including an OBS body
      // camera while the phone is still live. Never relabel it for a fallback.
      if(fitted&&localFit){
        if(!connected())suspendFace();
        const paused=!connected()||key()!==fitted||localFit.phone!==(vt()?.tracker?.()?.stats?.phone?.live===true);
        const changedSlot=localFit.slot!==ui()?.hostSlot?.();
        if(paused&&!changedSlot&&localFit.canResume)return false;
        if(paused||changedSlot||localFit.rest!==faceStamp()||localFit.span!==ui()?.handSpan?.()){
          if(changedSlot)ignoreSaved=false;
          fitted=null;localFit=null;restored=false;since=0;
        }
      }else if(fitted&&(!connected()||key()!==fitted)){fitted=null;restored=false;since=0}
      if(!fitted&&!ignoreSaved&&(active||swapped)&&!queueFit&&!ui()?.calibrating?.()&&connected()&&tracking()&&savedFit()){
        const current=key(),now=w.performance.now();
        if(!since||current!==match){since=now;match=current}
        if(now-since>=1100){fitted=current;restored=true;rememberFit()}
      }else if(!fitted){since=0}
      if(restored&&!savedFit()){restored=false;fitted=null;localFit=null;since=0}
      return !!fitted;
    }
    const ready=()=>group()?groupReady():valid();          // GROUP CAMERA: nothing is calibrated, and the saved calibration is left alone
    const stage=()=>back?'back':ui()?.calibrating?.()?'fitting':!active?'launched':!connected()?'connect':ready()?'fitted':'ready';
    function pulse(){
      const fit=ready();
      return '&setup='+stage()+'&tracking='+(canAnimate()?1:0)+'&fitted='+(fit?1:0)+'&restoreFit='+(restored&&fit?1:0);
    }
    function text(id,t){const e=$(id);if(e.textContent!==t)e.textContent=t;}
    // While the check is idle, a new heading must hold for 800 ms before it is shown. A blinking signal then changes nothing on the page.
    const waitingWords={};
    function calm(id,t){
      const e=$(id),now=w.performance.now(),q=waitingWords[id];
      if(e.textContent===t||!e.textContent||proceeding){delete waitingWords[id];return text(id,t);}
      if(q?.t!==t){waitingWords[id]={t,at:now};return;}
      if(now-q.at>=800){delete waitingWords[id];text(id,t);}
    }
    function signal(id,label,pass){
      text(id,label);
      const e=$(id),ok=String(!!pass);
      if(e.dataset.ok!==ok)e.dataset.ok=ok;
    }
    let paintPosture=null;
    function bodyGuide(input=privateInput(vt()?.tracker?.())){
      const v=vt(),a=v?.settings,n=a?.character==='cat07'?'07':a?.character==='hatter15'?'15':'';
      if(!input||!n||a.mask)return null;
      if(a['fullBody'+n]!==true)return {on:false,label:'Full body · off',
        hint:phoneBody()?'Auto or Standing uses phone video for legs. Seated saves battery at your desk.':'Choose Auto to follow your posture, or Seated if a desk hides your feet.'};
      const {legs,desktop,feed,desktopFit}=input,choice=ui()?.posture?.(n)||'auto';
      const sit=choice==='seated',ack=v.st.heroAck;
      const mode=v.live.on&&ack?.on&&ack.character===a.character&&ack.ready&&
        w.performance.now()-v.st.heroAckAt<2000&&ack.lowerBody?.mode;
      const phone=phoneBody()&&input.phone;
      const reading=(phone?legs?.phonePose:desktopFit&&desktop)&&feed&&legs?.active&&legs.host===a.character;
      const age=w.performance.timeOrigin+w.performance.now()-legs?.floorAt;
      const tracked=reading&&mode==='tracking'&&ack.lowerBody.confidence>0&&legs.confidence>0;
      // A floor observation only describes the selected camera. Actual leg
      // tracking is confirmed separately by the active avatar.
      const floor=reading&&Number.isFinite(legs.floorAt)&&age>=-1&&age<700;
      if(phone){
        if(sit)return {on:true,label:'Seated portrait',hint:'Your face and hands stay active. Switch to Standing when you get up.'};
        const signal=legs?.poseState, unavailable=signal==='unavailable', lost=signal==='video';
        const label=tracked?'Legs in view':floor?'Floor found':unavailable?'Body video unavailable':
          lost?'Phone video paused':!legs?.phonePose?'Starting body tracking':legs?.confidence>0?'Legs found':'Finding your feet';
        const hint=tracked||floor?'Full body ready. Keep both shoes in view.':
          unavailable?'Video decoding is unavailable. You can still use Seated.':
          lost?'Check the phone picture. Keep RV Tracker open and reconnect the cable if needed.':
          !legs?.phonePose?'Opening your phone video on this PC for body tracking.':
          legs.confidence>0?'Stand still with both feet flat for a moment.':
          'Calibrate up close, then step back until your hips, knees and both shoes are in frame.';
        return {on:true,label,hint,measured:!!(floor||tracked),legs:!!(reading&&legs.confidence>0)};
      }
      const label=tracked?'Legs in view':floor?'Floor found':sit?'Seated portrait':
        !desktopFit?'Portrait · no body camera':!desktop?'Waiting for OBS':
        mode==='coasting'?'Body signal fading':'Finding the floor';
      const hint=input.only&&srv()?.delivery?.bodyRequested?'Keep your hips, knees and both feet visible to the body camera.':
        sit?'Sit comfortably. Your portrait works even if the desk hides your feet.':
        !desktopFit?(input.only?'Keep RV Tracker open on your phone. Choose Auto or Standing for legs.':'A portrait works here. Choose a full-length OBS camera to track your legs.'):
        !desktop?'Check your selected OBS camera. Face and hand calibration can continue when it returns.':
        tracked||floor?(choice==='auto'?'Sit or stand naturally. The framing follows your posture.':'Stand naturally. Keep both shoes in view.'):
        choice==='standing'?'Face the camera with both feet flat. You can continue in portrait.':
        'Let the OBS camera see your hips, knees and both feet. At a desk, choose Seated.';
      return {on:true,label,hint,measured:!!(floor||tracked)};
    }
    function privateLabels(input,face,body,fit){
      const {phone,only,camera,direct,desktop,legs,feed,fallback,wasSending}=input;
      const scan=body?.label||(fit?'Face scan done':'Face scan · last step'),name=w.RVCameraDesk?.status?.().name;
      if(srv()?.delivery?.direct||direct){
        signal('rvPreObs','Camera · '+(name||'on this PC'),feed);
        signal('rvPreCamera',!feed?'Waiting for the picture':face?'Face found':'Looking for your face',face);
        signal('rvPreTracker',scan,body?body.measured===true:fit);
        return;
      }
      const source=phone||only||(!camera&&fallback)?'Phone':'OBS';
      const standby=phone&&!legs?.paired&&camera;
      signal('rvPreObs',camera?(standby?'OBS on standby · ':'OBS · ')+camera.name:
        source==='Phone'&&feed?'RV Tracker':'Camera · choose one',camera?desktop:feed);
      signal('rvPreCamera',!feed?(wasSending?source+' signal paused':'Face · after the camera'):
        !face?source+(sample>=0?' · face lost':' · looking for face'):fallback?'Phone paused · using OBS':source+' · face found',face);
      signal('rvPreTracker',scan,body?body.measured===true:fit);
    }
    // The face must be calibrated up close. After a valid fit, a step back
    // may leave a perfectly good skeleton and a face too small to resolve.
    // This can launch the private portrait, never complete face calibration.
    function canAnimate(){
      if(group())return groupReady();
      return tracking() || (phoneBody() && !!fitted && bodyGuide()?.legs===true);
    }
    function restore(){
      w.RVPhoneFit?.stop();
      for(const [node,place] of homes.splice(0))place.replaceWith(node);
      if(curtain?.open)curtain.close();
      clearInterval(timer);timer=null;
      delete d.documentElement.dataset.rvPreparing;
    }
    async function launch(bypass,auto=false,show=false){
      if(proceeding)return;
      const version=++intent, startKey=key(), s=srv(), v=vt();
      const validHere=()=>!!(v&&(w.RVHostCheck?.ready?.()??valid())&&canAnimate()&&key()===startKey&&!ui()?.calibrating?.()&&!w.RVPhoneFit?.selecting?.());
      if(!v||(!bypass&&!validHere())){w.history.replaceState(null,'','#setup');return;}
      if(auto&&(preview()||!returning||!active||!restored||!s?.delivery?.idle||!s?.delivery?.sceneReady)){
        w.history.replaceState(null,'','#setup');return;
      }
      notice='';proceeding=true;paint();
      try {
        if(s?.embedded&&!v.live.on&&(!bypass||s.delivery?.pending)){
          const op=bypass?'manual-controls':'prepare-overlay';
          const req=await w.fetch('/api/vt/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({auto,camera:s.camera,signature:s.delivery?.signature||''})});
          if(!req.ok||!(await req.json()).ok)throw Error();
        }
        if(version!==intent)return;
        if(!bypass&&!validHere())throw Error();
        if(!bypass&&!w.RVHostCheck?.group?.())storeFit();
        // Skip never borrows an old armed choice from a disconnected camera.
        if(bypass&&active&&v.resumeHands&&v.resumeHands()!=='off'&&!canAnimate()){
          if(v.deferHands)v.deferHands();else v.chooseHandMode?.('off');
        }
        back=false;queueFit=false;active=false;launched=true;
        ui()?.cancelCalibration?.();
        restore();w.history.replaceState(null,'',w.location.pathname+w.location.search);
        if(!bypass){
          if(!v.live.on){if(v.handsHold)v.handsHold(true);else v.chooseHandMode?.('off');}      // (sweep B1: a pause; opening the desk gives his hand powers back)
          ui()?.open();
          v.handsHold?.(false);      // (REVIEW-B: the desk may already be open, so its own release never runs; give them back here)
          if(!v.live.on&&s?.embedded&&connected()&&canAnimate())v.setOn(true);
        }else {
          if(w.location.host==='127.0.0.1:8797')ui()?.open();
          v.handsHold?.(false);
          if(show&&!v.live.on&&connected())v.setOn(true);      // Just my camera: the picture starts, as after a scan
        }
        // The optional color step must never decide the outcome of calibration.
        try{
          const step=$('rvPreIdentity'),guide=!!step&&!step.hidden&&step.dataset.next==='yes';
          w.RVLiveDesk?.offerIdentity?.(!bypass&&!auto&&(!guide||$('rvChooseIdentity').checked),guide);
        }catch{}
      }catch{
        if(version!==intent)return;
        returning=false;
        notice=preview()?'The camera changed or tracking paused. Check your picture, then return to LIVE Link.':
          srv()?.delivery?.active?'OBS is already in use. Leave your current output running.':
          'The saved picture could not be confirmed. Choose your camera, then finish setup in LIVE Link.';
        w.history.replaceState(null,'','#setup');
      }finally{proceeding=false;paint();}
    }
    function finish(open=false){
      if(open&&preview()&&active&&ready()&&canAnimate())return launch(false);
      if(active&&!proceeding){
        returning=false;
        back=true;queueFit=false;paint();
        if(w.location.hash!=='#setup')w.history.replaceState(null,'','#setup');
      }
    }
    // The camera card of Setup stands in this window while it is open: the same key, the same list, one place that opens a camera.
    function adopt(){
      const card=$('rdCameraSlot'),strip=$('rvSourceStrip');
      if(!card?.firstChild||!strip||homes.some(([n])=>n===card))return;
      const place=d.createComment('rdCameraSlot');
      card.before(place);homes.push([card,place]);strip.prepend(card);
    }
    let cameraOnly=false;
    function paint(){
      if(!curtain?.open||!active)return;
      if(preview())adopt();
      const s=srv(),ok=connected(),t=vt()?.tracker?.(),input=privateInput(t),face=tracking(t,input),fit=ready(),busy=ui()?.calibrating?.();
      // Wait for the first server snapshot so the pause belongs to the selected account.
      if(s)vt()?.handsHold?.(true);
      if(busy){
        w.RVPhoneFit?.paint({local:!!input,busy:true});
        if(!ok||lastObs&&lastObs!==key()){
          lastObs=ok?key():'';
          if(ui()?.pauseCalibration)ui().pauseCalibration();
          else ui().cancelCalibration();
        }
        return;
      }
      if(ok)lastObs=key();
      const [title,detail]=diagnosis(s,face,input);
      const saved=restored&&fit&&face;
      const local=!!input;
      const many=group(),there=many&&groupReady();
      const heading=proceeding?(local?'Opening your private picture':'Preparing your show'):many?(there?'Group camera ready':'Pick your camera'):saved?'Your camera is back':fit&&face?'Face & hands calibrated':since&&face?'Checking saved calibration':local&&!s?'Finding your camera':title;
      const instruction=many?(proceeding?'Checking your camera one more time.':there?'Everybody in the camera picture will be on the show. Nobody is scanned and there is nothing to calibrate.':
          'Press Use a camera, or connect your phone with RV Tracker. A camera that is only inside OBS cannot be shown here.'):
        local?(proceeding?'Checking your tracking one more time.':fit&&face?'Open your private picture here. Audio starts off.':s?detail:'Use an existing OBS camera or RV Tracker.'):
        proceeding?'Checking the selected scene and your camera one last time.':
        saved?(returning?'We’ll restore your show if the remaining LIVE Link checks pass.':'You can use the saved calibration or run it again.'):
        fit&&face?'Return to LIVE Link for the final picture and sound check.':detail;
      text('rvPreNotice',notice);$('rvPreNotice').hidden=!notice;
      $('rvPreSkip').disabled=proceeding;$('rvPreRepeat').disabled=proceeding;
      if(local){
        const body=bodyGuide(input);
        if(many){
          const q=s?.delivery;
          signal('rvPreObs',q?.direct?w.RVCameraDesk?.status?.().name||'Your camera':q?.phoneSelected||q?.phoneOnly?'RV Tracker':'Waiting for camera',there);
          signal('rvPreCamera',there?'Camera picture ready':'Waiting for camera',there);
          signal('rvPreTracker','No face tracking',true);
        }else privateLabels(input,face,body,fit);
        const cast=$('rvPreCast'),v=vt();
        if(cast){
          cast.hidden=!s?.delivery?.privatePreview||!v?.setCharacter||!!v.live?.on;
          if(!paintPosture&&ui()?.mountPosture)paintPosture=ui().mountPosture($('rvPrePosture'),true,paint);
          $('rvPreBody').hidden=cast.hidden||!body||!paintPosture;
          if(!$('rvPreBody').hidden){
            paintPosture(v,proceeding);
            text('rvPreBodyHelp',body.hint);
          }
          if(!cast.hidden&&castStyle!==(v.settings.maskStyle||''))refreshCast?.();
          if(!cast.hidden)for(const b of cast.querySelectorAll('[data-pre-host]')){
            b.disabled=proceeding||b.dataset.locked==='yes';
            const selected=chosen(v)===b.dataset.preHost?'true':'false';
            if(b.getAttribute('aria-pressed')!==selected)b.setAttribute('aria-pressed',selected);
          }
        }
        text('rvPreSkip',vt()?.live?.on?'Back to controls':'Open controls without finishing');
      }
      else{
        signal('rvPreCamera',ok?s.camera:'Waiting for camera',ok);
        signal('rvPreObs',s?.obs==='ok'?'OBS connected':'Checking OBS',s?.obs==='ok');
        signal('rvPreTracker',t?.stats?.phone?.live?(face?'Phone · face found':'Look at your phone'):face?'Face found':'Waiting for face',face);
      }
      const allowed=s?.phoneScene&&!s?.cameras?.some(c=>c.kind==='rv_phone')&&!w.__vt?.live?.on&&!s.delivery?.waitingForIdle&&!proceeding;
      $('rvPhoneStep').hidden=!allowed||phoneAdded;
      if(allowed&&!phoneBusy){
        if(phoneScene!==s.phoneScene)text('rvPhoneHint','');
        phoneScene=s.phoneScene;
        text('rvPhoneAdd','Add Phone Camera to OBS');
        text('rvPhoneExplain','This will show your phone picture in “'+phoneScene+'”.');
      }
      const canStart=fit&&(many||face||local&&canAnimate());
      const b=$('rvPreStart');b.hidden=!local&&!ok;b.disabled=!ok||many&&!there||(local&&fit&&!canStart)||proceeding||!vt()||!ui()?.calibrate;
      text('rvPreStart',many?(there?'Open private Show':'Waiting for your camera'):local&&!ok?'Choose a camera first':local&&fit&&!canStart?'Waiting for your face':canStart?(local?'Open private Show':'Back to LIVE Link'):'Calibrate face & hands');
      $('rvPreRepeat').hidden=!fit||many;text('rvPreRepeat','Recalibrate');
      const idStep=$('rvPreIdentity');
      if(idStep){
        const show=!!(local&&fit&&!vt()?.live?.on&&!launched&&w.RVShowIdentity?.newHost?.(s)&&
          !w.VTSignCard?.identity?.(s?.lookScope)?.stored);
        idStep.hidden=!show;
        idStep.dataset.next=show?'yes':'no';
      }
      const needBody=!!(local&&s?.delivery?.phoneOnly&&s.delivery.bodyRequested);
      $('rvPrePicker').hidden=proceeding||!s?.camera||s.delivery?.waitingForIdle||!(s?.cameras?.length>1||needBody);
      // Write the live region only once. A USB connection, tracking and
      // a visible picture are independent and can arrive in any order.
      const phone=w.RVPhoneFit?.paint({face,fit,local,ok,busy,proceeding,input,canStart,group:many,body:local?bodyGuide(input):null});
      // Just my camera shows the real face: no scan is needed. Masks, 3D hosts and hand magic need one.
      cameraOnly=!!(local&&ok&&!fit&&!proceeding&&input.feed&&vt()&&chosen(vt())==='camera'&&!vt().live?.on&&
        (!input.phone||$('rvOwnFilm')?.hidden===false)&&!w.RVPhoneFit?.selecting?.());
      if(cameraOnly){
        b.hidden=b.disabled=false;text('rvPreStart','Open Show');
        $('rvPreRepeat').hidden=false;text('rvPreRepeat','Calibrate face & hands');
      }
      const words=cameraOnly?{title:'Your camera is ready',detail:'Just my camera needs no face scan. Calibrate too if you want masks or hand magic.'}:phone;
      const who=$('rvPreWho');
      if(who){
        who.hidden=!(!many&&local&&ok&&ui()?.chooseHost);
        if(!who.hidden){
          const pick=$('rvPreWhoPick');pick.disabled=proceeding;
          for(const o of pick.options){const t=ui().hostName(Number(o.value));if(o.textContent!==t)o.textContent=t;}
          if(d.activeElement!==pick&&pick.value!==String(ui().hostSlot()))pick.value=String(ui().hostSlot());
        }
      }
      calm('rvPreTitle',!many&&words?.title||heading);
      const news=ui()?.hostNews?.();
      if(news)text('rvPreDetail',news);else calm('rvPreDetail',!many&&words?.detail||instruction);
      if(many)queueFit=false;
      if(queueFit&&ok&&!busy&&!w.RVPhoneFit?.selecting?.()&&ui()?.calibrate?.()){back=false;queueFit=false;}
    }
    function begin(){
      if(!curtain){
        curtain=d.createElement('dialog');curtain.id='rvPre';curtain.setAttribute('aria-labelledby','rvPreTitle');
        curtain.innerHTML=`<div class="rvPreFrame"><header><b>ReactivVibe<span>AI</span></b><em>LIVE LINK</em><strong>PRIVATE CHECK</strong></header>
        <section><ol><li id="rvPreObs"></li><li id="rvPreCamera"></li><li id="rvPreTracker"></li></ol>
        <div class="rvPreMain"><small>OBS &amp; CAMERA</small><div aria-live="polite"><h1 id="rvPreTitle" tabindex="-1">Finding OBS</h1><p id="rvPreDetail"></p></div>
        <p id="rvPreNotice" hidden role="alert"></p>
        <div id="rvPreInputs"></div>
        <div id="rvPhoneStep" hidden><button id="rvPhoneAdd" type="button"></button><p id="rvPhoneExplain"></p><p id="rvPhoneHint" role="status"></p></div>
        <details id="rvPrePicker"><summary>Change camera</summary></details>
        <label id="rvPreIdentity" hidden><input id="rvChooseIdentity" type="checkbox" checked>Next: pick your theme and add your sign. You can skip this.</label>
        <label id="rvPreWho" hidden><span>Who is hosting?</span><select id="rvPreWhoPick"><option value="1">Host 1</option><option value="2">Host 2</option><option value="3">Host 3</option></select></label>
        <div class="rvPreActions"><button type="button" id="rvPreStart" hidden></button><button type="button" id="rvPreRepeat" hidden>Recalibrate</button></div>
        </div></section>
        <footer><p id="rvPreNote"></p><button id="rvPreSkip" type="button">Open controls without finishing</button></footer></div>`;
        d.body.appendChild(curtain);
        if(preview()){
          curtain.querySelector('header strong').textContent='PRIVATE FITTING';
          curtain.querySelector('.rvPreMain small').textContent='CAMERA & TRACKING';
          w.RVPhoneFit?.setup();
          text('rvPreTitle','Finding your camera');
          const choice=d.createElement('fieldset');
          choice.id='rvPreCast';
          choice.hidden=true;
          choice.innerHTML='<legend>Open Show with</legend><p hidden>Locked hosts open once this PC is paired and the website allows them.</p>';
          refreshCast=()=>{
            castStyle=vt()?.settings?.maskStyle||'';
            const list=choices(w.VTLogic,vt()?.settings,w.VTShowTabLogic?.MASKS,vt()?.st?.srv?.melanie3d),note=choice.querySelector('p');
            for(const b of choice.querySelectorAll('[data-pre-host]'))if(!list.some(c=>c.id===b.dataset.preHost))b.remove();
            for(const {id,name,kind,ok,pic} of list){
              let b=choice.querySelector('[data-pre-host="'+id+'"]');
              if(!b){
                b=d.createElement('button');b.type='button';b.dataset.preHost=id;b.setAttribute('aria-pressed','false');
                b.innerHTML=(id==='group'?'<svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true"><rect x="7" y="13" width="46" height="34" rx="4"/><circle cx="22" cy="26" r="5"/><circle cx="38" cy="26" r="5"/><path d="M13 41c1-10 17-10 18 0M29 41c1-10 17-10 18 0"/></svg>':id==='camera'?'<svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true"><rect x="13" y="19" width="24" height="22" rx="4"/><path d="M37 27l10-6v18l-10-6z"/></svg>':
                  '<img hidden alt="" width="60" height="60">')+'<span><small></small><b></b></span>';
                note.before(b);
              }
              b.dataset.locked=ok?'':'yes';b.disabled=proceeding||!ok;
              b.querySelector('small').textContent=kind;b.querySelector('b').textContent=name;
              b.title=ok?'':'Unlocks by itself once this PC is paired and the website allows it.';
              const img=b.querySelector('img');
              if(!img||pic&&img.getAttribute('src')===pic)continue;
              img.hidden=true;img.removeAttribute('src');
              if(pic) {
                img.onload=()=>{ if(b.dataset.locked!=='yes')img.hidden=false; };
                img.onerror=()=>{ img.hidden=true; if(id==='mask'&&!img.src.endsWith('mask.svg'))img.src='assets/ui/mask.svg'; };
                img.src=pic;
              }
            }
            note.hidden=list.every(c=>c.ok);
          };
          refreshCast();
          w.RVCast?.subscribe(refreshCast);w.addEventListener?.('rv-host-switch',refreshCast);
          curtain.querySelector('.rvPreActions').before(choice);
          const body=d.createElement('fieldset');
          body.id='rvPreBody';body.hidden=true;
          body.innerHTML=`<legend>Full body <span>Optional</span></legend>
            <div id="rvPrePosture" class="rv-posture" role="group" aria-label="Full body posture" aria-describedby="rvPreBodyHelp"></div>
            <p id="rvPreBodyHelp"></p>`;
          choice.after(body);
          choice.addEventListener('click',e=>{
            const id=e.target.closest('[data-pre-host]')?.dataset.preHost,v=vt();
            if(!active||proceeding||ui()?.calibrating?.()||!v||v.live?.on||
                !srv()?.delivery?.privatePreview||!choose(v,id,w.VTLogic))return;
            refreshCast();paint();
          });
        }
        curtain.addEventListener('cancel',e=>{e.preventDefault();finish();});
        $('rvPhoneAdd').onclick=async()=>{
          if(phoneBusy||!phoneScene||phoneScene!==srv()?.phoneScene)return;
          const button=$('rvPhoneAdd');
          phoneBusy=button.disabled=true;
          text('rvPhoneHint','Checking the scene…');
          try{
            const response=await w.fetch('/api/vt/add-phone',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scene:phoneScene})});
            const result=response.ok?(await response.json()).result:'manual';
            const notes={offline:'Wait for the phone picture and reconnect.',scene:'The OBS scene changed. Check the scene name and try again.',
              live:'OBS is already sending or recording video. Add the camera before the show.',exists:'A source named Phone Camera already exists. Use the camera address in LIVE Link to check its URL.'};
            phoneAdded=result==='added';
            text('rvPhoneHint',phoneAdded?'Camera added.':notes[result]||'In LIVE Link, copy the camera address. In OBS, add a Browser source named Phone Camera at 1080 × 1920.');
          }catch{text('rvPhoneHint','Check the OBS connection.');}
          finally{phoneBusy=button.disabled=false;paint();}
        };
        $('rvPreWhoPick').onchange=e=>{ui()?.chooseHost?.(Number(e.target.value));e.target.value=String(ui()?.hostSlot?.()||1);e.target.blur();paint();};
        $('rvPreStart').onclick=()=>{if(cameraOnly)launch(true,false,true);else if(ready()&&canAnimate())finish(true);else if(!group()){ignoreSaved=true;returning=false;queueFit=true;back=false;paint();}};
        $('rvPreRepeat').onclick=()=>{ignoreSaved=true;returning=false;queueFit=true;back=false;paint();};
        $('rvPreSkip').onclick=()=>launch(true);
      }
      if(!curtain.open){
        for(const id of ['pwbox','camAsk','cams']){
          const node=$(id);if(!node)continue;
          const place=d.createComment(id);
          node.before(place);homes.push([node,place]);
          $(id==='cams'?'rvPrePicker':'rvPreInputs').appendChild(node);
        }
        text('rvPreNote',preview()?'Only you see this window, without sound. Keep OBS outputs off until your picture looks right.':
          vt()?.live.on?'Your current output stays on during this check.':'Your avatar stays off. This guide saves calibration numbers on this computer.');
        curtain.showModal();$('rvPreTitle').focus();timer=w.setInterval(paint,260);
      }
      paint();
    }
    function route(){
      const hash=w.location.hash;
      if(hash==='#launch'||hash==='#restore'){launch(false,hash==='#restore');return;}
      if(!['#setup','#fit','#returning'].includes(hash))return;
      intent++;returning=hash==='#returning';notice='';
      if(hash==='#fit')ignoreSaved=true;
      if(!preview()&&launched&&hash==='#setup'&&connected())return;
      active=true;back=false;queueFit=hash==='#fit';
      d.documentElement.dataset.rvPreparing='true';
      if(d.readyState!=='loading')begin();
    }
    function openMirror(){
      if(!preview()||proceeding||ui()?.calibrating?.())return false;
      if(!active){intent++;queueFit=returning=back=false;notice='';active=true;}
      d.documentElement.dataset.rvPreparing='true';
      begin();
      if($('rvOwnPreview'))$('rvOwnPreview').checked=true;
      vt()?.sendAvatar?.();
      return true;
    }
    w.RVHostCheck={pulse,connected,group,groupReady,ready,tracking,canAnimate,desktopHands,phoneBody,bodyGuide,openMirror,active:()=>active,finish,fitSource,
      handCameraReady:t=>!!(desktopHands()&&privateInput(t)?.desktop&&
        t?.settings?.source==='obs'&&!t?.obs?.sourceError),
      completed(slot){if(connected()&&slot===ui()?.hostSlot?.()){
        restored=false;ignoreSaved=true;fitted=key();back=false;
        rememberFit();
        if(!group())storeFit();
      }}};
    w.addEventListener('hashchange',route);
    w.addEventListener('focus',()=>{if(back&&active)back=false;});
    for(const event of ['keydown','keyup'])w.addEventListener(event,e=>{
      if(!active||ui()?.calibrating?.())return;
      // Keep show hotkeys out of private setup. Native controls retain typing, tab and click.
      if(event==='keydown'&&e.key==='Enter'&&e.target===$('pw')){e.preventDefault();$('pwgo')?.click();}
      e.stopImmediatePropagation();
    },true);
    d.addEventListener('DOMContentLoaded',()=>{if(active)begin();},{once:true});
    route();
  }
  return {start,camera,found,diagnosis,choices,chosen,choose};
});
