// LIVE Link's one pre-show check. Actual devices and recorder state always win over saved preferences.
(function(root){
  'use strict';
  function recording(s={},live=false){
    const r=s.recording||{};
    const state=(name,short,ok,title,text,action='refresh',label='Check again')=>({key:'record',name,short,ok,title,text,action,label});
    if(s.ffmpegOk===false)return state('error','Unavailable',false,'Repair review recording','Install the latest LIVE Link to restore the recorder.','update','Get the update');
    if(!live&&!s.live&&!r.recording&&s.enabled&&s.directOnly&&!r.failure){
      const drive=({low:['Low space','Less than 2 GB free. Choose another folder in Settings.'],
        folder:['Check folder','Open Settings and choose an available recording folder.'],
        unknown:['Check space','Cannot verify free space. Check your recording drive.']})[s.storage?.destination];
      if(drive)return state('drive',drive[0],false,drive[0],drive[1]);
    }
    if(r.failure)return state('error','Interrupted',false,'Video isn’t saving',r.failure.text||'Check the LIVE picture and reconnect the recorder.','board','Show recorder');
    if(r.error==='disk_full'||r.error==='folder')return state('error','Check drive',false,'Check the recordings folder',r.error==='disk_full'?'Less than 2 GB free. Choose another folder in Settings.':'LIVE Link can’t write to that folder. Pick another one in Settings.','board','Back to LIVE Link');
    if(s.hostStopped&&live)return state('off','Stopped',false,'Recording stopped','Press Record in LIVE Link to resume this show.','board','Show recorder');
    if(r.recording&&r.lastWriteAt>0&&Date.now()-r.lastWriteAt>=15000)return state('waiting','Checking video',false,'Checking the recording','The recording hasn’t grown in 15 seconds. Waiting for new video.','board','Show recorder');
    if(r.recording&&r.video&&(r.capture?r.capture.bytes>0:r.bytes>0))return state('saving','Recording now',true,'Recording now','LIVE Link is saving video for review clips.');
    if(s.enabled===false&&!r.recording)return state('off','Off',false,'Turn on review recording','LIVE Link can save your show when TikTok connects. This does not start your LIVE.','record','Enable recording');
    if(r.recording||live||s.live)return state('waiting','No video yet',false,'Waiting for the first video','The recorder has no current video to save. Check the LIVE picture and recorder status.','board','Show recorder');
    if(s.enabled!==true||s.ffmpegOk!==true)return state('waiting','Checking…',false,'Checking the recorder','Waiting for the recording tools.');
    return state('armed','Armed',true,'Ready to record','Recording starts with your TikTok LIVE. No video is being saved yet.');
  }
  function phoneFix(f,trackingOnly=false){
    if(!f?.on)return ['Connect RV Tracker','With the phone unlocked, connect its USB data cable and open RV Tracker.','phone','Start Phone Link'];
    const s=f.stats;
    const missing=trackingOnly?!(s?.face>0):!(s?.video>0);
    if(!s||s.stale||s.error||s.thermal>=2||missing||s.camFps===0)return ['Check RV Tracker',s?.stale?'Phone updates stopped. Check the cable and keep RV Tracker open.':f.notice||f.text||(trackingOnly?'Check face tracking on the phone.':'Check your phone picture.'),'refresh','Check again'];
    if(!trackingOnly&&!f.obs?.url)return ['Connect OBS','Open OBS first. The private check will prepare your phone camera source.','setup','Check OBS'];
    return null;
  }
  function powerNote(s={}){
    const low=s.battery!=null&&s.battery<=20;
    const issue=s.plugged===false?'The phone is running on battery.':s.plugged&&!s.full&&s.charging===false?'Power is connected but charging is paused.':'';
    return [low?s.battery<=10?'Battery very low.':'Battery low.':'',issue].filter(Boolean).join(' ');
  }
  function plan(v={},session={}){
    const s=v.current||{},a=v.vt||{},f=v.phone,st=v.show||{},live=!!(s.connected||s.tiktok?.status==='live'||st.live);
    const rows=[];
    const add=(key,ok,title,text='',action='refresh',label='Check again')=>rows.push({key,ok:!!ok,title,text,action,label});
    // This fitting uses a separate local portrait. Only a fresh signal
    // from the worker counts. The optional OBS scene is linked in Show.
    if(s.private29){
      const d=a.delivery||{},board=!!(a.open&&a.page&&d.privatePreview);
      const obs=board&&a.obs==='ok',connected=board&&d.sceneReady===true;
      const usePhone=!!(d.phoneOnly||f?.on),trackingOnly=!!(connected&&!d.phoneOnly);
      const fit=!!(connected&&a.fitted&&a.tracking);
      add('link',s.privateReady,'Check your account','Confirm this private pairing on your host dashboard.','dashboard','Open dashboard');
      add('board',board,a.open?'Opening your controls':'Choose a camera',
        a.open?'Waiting for the private controls.':a.tone==='fix'?'The controls couldn’t open. Close any other VTuber session, then try again.':
        'Press Use a camera there for a webcam or DroidCam. A phone with RV Tracker or a camera in OBS works too.',
        'setup',a.open?'Show camera check':'Open camera check');
      add('camera',connected,a.cameraAsk?'Choose your camera':d.phoneOnly?'Phone tracking':'Find your camera',
        a.cameraAsk?'Select the camera that shows you.':a.obs==='password'?'OBS refused the password. In OBS: Tools, WebSocket Server Settings, press OK. Then close OBS and open it again.':
        'Press Use a camera in the camera check, or open RV Tracker on your phone.',
        'setup','Show camera check');
      if(usePhone&&f?.stats){
        const power=powerNote(f.stats);
        if(power)add('power',session.power===power,'Check phone power',power,'power','I’ve checked power');
      }
      // A brief loss of face detection does not invalidate a matching fit.
      const resume=connected&&a.fitted&&!a.tracking&&a.stage!=='fitting';
      add('fit',fit,resume?'Find your face again':'Calibrate face & hands',
        resume?'Your calibration is still set. Check which camera is tracking your face and move back into view.':
        'Sit or stand where you host. Follow the face and palm guide. The floor check is optional.',
        resume?'setup':'fit',resume?'Show camera check':a.stage==='fitting'?'Show calibration':'Calibrate face & hands');
      add('picture',board&&a.picture,'Reopen your portrait','The picture opens beside your controls on this computer.','picture','Reopen picture');
      const next=rows.find(x=>!x.ok);
      return {rows,next,count:rows.filter(x=>x.ok).length,live:false,rec:{name:'off',short:'Off',ok:true},
        obs,connected,usePhone,trackingOnly,fit,reused:false,ready:!next};
    }
    for(const item of v.account||[])if(item.action!=='finish')add('account'+rows.length,item.state==='done',item.title,item.text,item.action,item.label);
    const site=v.site,issue=v.taps?.state==='off'||v.taps?.state==='problem';
    if(s.phase==='update_required')add('update',false,'Update LIVE Link','This version needs an update before it can connect.','update','Get the update');
    if(v.paused||s.paused)add('pause',false,'Resume LIVE Link','LIVE Link is paused. Resume it so it can watch for your show.','board','Back to LIVE Link');
    if(s.lost)add('lost',false,'Reconnect your LIVE','Check your internet connection. LIVE Link will try to reconnect.','check','Try again');
    add('link',s.phase==='ready'&&site?.state!=='problem'&&site?.state!=='todo'&&!issue,issue?'Reconnect audience activity':site?.state==='problem'?'Reconnect LIVE Link':'LIVE Link connection',
      issue?v.taps.text||'Check audience settings on the dashboard.':site?.text||'Check your connection to ReactivVibeAI.',issue?'dashboard':'check',issue?'Open dashboard':'Check again');
    const rec=recording(st,live);
    rows.push(rec);
    if(st.clipsOn===false)add('clips',session.manualClips||(a.restoredFit&&session.known),'Automatic review clips are off','You can mark clips by hand for this show.','manualClips','I’ll mark my clips');
    // An idle phone service is not evidence of a missing camera when
    // the host has a working webcam. Keep the optional phone help available.
    // A desktop camera can already be the OBS picture. The phone's face
    // tracker then needs no video encoder, browser source or copied address.
    const trackingOnly=!!(a.camera&&!a.phoneCamera);
    const usePhone=!!(a.phoneCamera||session.phone&&!trackingOnly||f?.on&&(f.stats?.face>0||!a.camera&&f.stats?.video>0));
    // Let OBS identify the saved camera before asking a tracking-only
    // phone for a picture. An idle USB service must never block a webcam.
    const findingCamera=!a.camera&&!a.phoneCamera&&(!a.open||a.obs!=='ok'||a.cameraAsk);
    const fix=usePhone&&phoneFix(f,trackingOnly||findingCamera&&f?.stats?.face>0);
    if(fix&&fix[2]!=='setup')add('phone',false,...fix);
    else if(usePhone&&f?.stats){
      const power=powerNote(f.stats);
      if(power)add('power',session.power===power,'Check phone power',power,'power','I’ve checked power');
    }
    const obs=!!(a.open&&a.obs==='ok'&&a.page);
    const blocked=!!(obs&&!a.active&&a.delivery&&(a.delivery.waiting||!a.delivery.idle));
    const connected=!!(obs&&!blocked&&a.camera&&a.tone!=='fix'&&a.delivery?.sceneReady!==false);
    const opened=a.open&&a.tone==='wait';
    const otherScene=!!(a.camera&&a.delivery?.sceneReady===false&&!blocked&&a.tone!=='fix');
    const missing=a.show===false||v.cap?.vt===false;
    add('obs',obs,missing?'VTuber is unavailable':opened?'Connecting to OBS':a.open&&a.tone==='fix'?'Check OBS':'Connect to OBS',
      missing?'Check the VTuber setting on this computer.':a.open&&a.text?a.text:'Open OBS with your usual show scene. We’ll find the camera you used last time and open a private check.',
      missing?'board':'setup',missing?'Back to LIVE Link':a.open?'Show OBS check':'Check OBS & camera');
    const phone=!!(usePhone&&f?.obs?.url&&(!a.camera||a.phoneCamera)&&!connected);
    add('camera',connected,blocked?(a.delivery.active?'OBS is already in use':'Checking OBS outputs'):a.cameraAsk?'Choose your camera':otherScene?'Choose your show scene':phone?'Add Phone Camera to OBS':'Check your camera',
      blocked?(a.delivery.active?'Your current picture stays as it is. Finish using the current output before you restore this show.':'We’ll continue when OBS confirms streaming, recording and Virtual Camera are off.'):
      a.cameraAsk?'Choose the picture that shows you in the private camera check. We’ll remember your choice.':
      otherScene?'Select the OBS scene that shows your saved camera. We’ll follow your selection.':
      phone?'Use Add Phone Camera in the private check. No address to type.':a.open&&a.text&&a.tone==='fix'?a.text:'Make your camera visible in your show scene.',
      blocked&&a.delivery.active?'board':'setup',blocked&&a.delivery.active?'Back to LIVE Link':phone&&!a.cameraAsk?'Show Add Phone Camera':a.cameraAsk?'Choose camera':'Show camera check');
    // A valid calibration for another account still needs this host's own check.
    const personal=!a.restoredFit||!!(session.saved&&a.delivery?.signature===session.saved);
    const fit=connected&&personal&&a.fitted===true&&a.tracking===true;
    const changed=!!(session.saved&&a.delivery?.signature&&session.saved!==a.delivery.signature);
    add('fit',fit,a.fitted&&!a.tracking?'Find your face again':changed?'Calibrate this camera':'Calibrate face & hands',
      a.fitted&&!a.tracking?'Look into your camera and check the picture. Tracking will update automatically.':changed?'The camera or scene has changed. The private guide checks your face and both palms before using this picture.':'Sit or stand where you host. The guide checks your resting face and both palms privately.',
      'fit',a.stage==='fitting'?'Show calibration':'Calibrate face & hands');
    // One explicit sound check per setup. A stored fit is no claim that audio is flowing right now.
    const reused=fit&&a.restoredFit===true&&session.known===true&&!!a.delivery?.signature&&session.saved===a.delivery.signature;
    add('sound',connected&&(session.sound===true||reused),reused?'Saved sound check · watch OBS meters':'Check picture & sound',
      'Check your framing in OBS. Speak and play a little music. Look for movement on both meters.','sound','Picture & sound look good');
    const next=rows.find(x=>!x.ok);
    return {rows,next,count:rows.filter(x=>x.ok).length,live,rec,obs,connected,usePhone,trackingOnly,fit,reused,ready:!next};
  }
  const api={plan,recording,phoneFix,powerNote};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVSetup=api;
})(globalThis);
