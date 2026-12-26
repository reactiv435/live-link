// Only the isolated OBS browser source uses this. Never enable output, preview, inputs,
// sound, transitions, gift logic or commands here. A warm frame is not a presentation.
(function(root,build){
  if(typeof module==='object' && module.exports) module.exports=build;
  else root.RVStandby=build;
})(globalThis,function create(o){
  'use strict';
  let timer=null,last=null,signature='',started=0,cost=0,paints=0,steady=0,
    step='',lastDraw=0,streak=0,best=0,reason='',wasLive=false;
  const now=o.now||(()=>performance.now());
  const later=o.later||((cb,delay)=>setTimeout(cb,delay));
  const cancel=o.cancel||(id=>clearTimeout(id));
  function schedule(wait){
    if(timer===null)timer=later(advance,wait);
  }
  let measured=null,camera=null;
  function changed(){
    const v=o.view();
    if(!v.live||!v.mask||v.camera||measured?.key!==v.key||measured?.instance!==v.instance)measured=null;
    const cam=!!(v.live&&v.mask&&v.camera);
    if(cam!==!!camera||cam&&(camera.key!==v.key||camera.instance!==v.instance)){
      camera=cam?{key:v.key,instance:v.instance,phone:null,video:null}:null;
      lastDraw=streak=best=0;
    }
    if(v.live||!v.mask||v.camera){
      if(timer!==null)cancel(timer);
      timer=null;
      if(!v.live||!wasLive||!v.mask){lastDraw=0;streak=0;best=0;}
      wasLive=!!(v.live&&v.mask);
      step=wasLive?'live':'';
      if(!wasLive){last=null;signature='';}
      return;
    }
    wasLive=false;
    if(!v.instance)return;
    if(last===v.instance&&signature===v.key&&step)return;
    last=v.instance;signature=v.key;started=now();
    step='scene';paints=0;steady=0;cost=0;reason='';streak=0;best=0;lastDraw=0;
    schedule(120);
  }
  function advance(){
    timer=null;
    const v=o.view();
    if(!last||v.live||!v.mask||v.camera||v.instance!==last||v.key!==signature)return;
    const t=now();
    if(t-started>60000){step='limited';reason='timeout';return;}
    try{
      if(step==='scene'){
        step='gifts';o.gifts();schedule(120);return;
      }
      if(step==='gifts'){
        step='transitions';o.transitions();schedule(100);return;
      }
      if(step==='transitions'){
        step='opening';o.opening();schedule(100);return;
      }
      if(step==='opening')step='hands';
      if(step==='hands'){
        if(o.hands&&o.hands(last)===false){schedule(55);return;}
        step='picture';
      }
      if(!v.face){step='face';schedule(300);return;}
      step='picture';
      const result=o.hiddenFrame(last);
      const ms=now()-t;cost=Math.max(cost,ms);
      if(result){paints++;steady=ms<34?steady+1:0;}
      if(result&&steady>=8&&paints>=12&&o.loaded()){
        step='ready';return;
      }
      schedule(result?55:180);
    }catch{
      step='limited';reason='unavailable';
    }
  }
  // A 15 Hz USB feed can skip a single paint. Keep evidence only when
  // the next draw carries a new, recent capture. Require a quiet interval
  // after that draw. A slow loop alone can never qualify a portrait.
  function bridgesGap(at,gap,prior,lastCapture,capture){
    if(gap<90||gap>110||at-(prior.late??-Infinity)<250)return false;
    return capture>lastCapture&&capture-lastCapture<160&&at-capture<210;
  }
  // Only the private mask monitor supplies this optional sample, after
  // the selected skin actually rendered. At 15 Hz eight good frames take
  // longer than the ordinary overlay allows. Require advancing exposures
  // and distinct measured turns too. A draw or heartbeat alone cannot pass.
  function measure(at,gap,sample){
    if(!sample||!Number.isFinite(sample.at)||sample.at>at+1||at-sample.at>=340||
        sample.R?.length!==9||!sample.R.every(Number.isFinite)) {measured=null;return;}
    const v=o.view(),continuous=sample.continuous===true;
    const late=continuous&&measured?.continuous&&bridgesGap(at,gap,measured,measured.at,sample.at);
    if(!measured||gap<=0||(gap>=90&&!late)||measured.style!==sample.style||measured.run!==sample.run||
        measured.instance!==v.instance||measured.key!==v.key||measured.continuous!==continuous||
        sample.at<measured.at||at-measured.advanced>=(late?175:160)||sample.at-measured.at>=260) {
      measured={key:v.key,instance:v.instance,style:sample.style,run:sample.run,at:sample.at,
        advanced:at,exposures:[],continuous,proved:false,
        frames:1,R:sample.R.slice(),turns:[],jaw:sample.speechJaw,articulation:[]};
      return;
    }
    const m=measured;
    // Only this paint can include a preceding 65 ms repeat and a 100 ms gap.
    if(late)m.late=at;
    m.frames++;
    if(sample.at>m.at){
      m.advanced=at;
      m.exposures.push(at);
      if(m.exposures.length>4)m.exposures.shift();
    }
    if(sample.at>m.at&&sample.R.some((v,i)=>Math.abs(v-m.R[i])>.002)){
      m.R=sample.R.slice();
      m.turns.push(at);
      if(m.turns.length>4)m.turns.shift();
    }
    // Keep actual speech on the monitor while a seated host holds their
    // head steady. Four distinct rises / falls require a changing input.
    // Track this separately from rotation. A decay, held vowel, calibration
    // or camera idle cannot earn a passing check.
    const jaw=sample.speechJaw;
    if(!Number.isFinite(jaw)||jaw<0||jaw>1){m.jaw=null;m.articulation.length=0;}
    else if(sample.at>m.at){
      if(Number.isFinite(m.jaw)&&Math.abs(jaw-m.jaw)>.035){
        m.articulation.push({t:at,rising:jaw>m.jaw});
        if(m.articulation.length>8)m.articulation.shift();
      }
      m.jaw=jaw;
    }
    m.at=sample.at;
    if(!continuous||!advancing(m.exposures,at)){
      if(m.proved){m.turns.length=m.articulation.length=0;}
      m.proved=false;
    }else if(measuredMotion(at))m.proved=true;
  }
  // A resting Face Cam does not need to turn. On the private phone Picture,
  // count advances of the decoder's actual canvas draw and of the face
  // capture clock independently. Neither clock nor any pixels leave the page.
  // null leaves other cameras and pages alone. A selected phone that
  // cannot show its picture must not borrow a fast effects-only redraw.
  const noVideo={drawn:0,advanced:-Infinity};
  function phonePicture(){
    try{
      const g=globalThis,b=g.VTBoot,l=g.location;
      if(!b?.ONECLICK||b.MANUAL||l?.origin!=='http://127.0.0.1:8797'||l.pathname!=='/avatar.html'||
          !/^[a-f0-9]{64}$/.test(b.RUN)||l.search!=='?oneclick=1&run='+b.RUN)return null;
      const a=b.latest?.('avatar'),host=g.__phoneCamHost,c=host?.canvas;
      if(!a?.on||!a.mask||!a.camMode)return null;
      if(!host?.active?.()){
        const info=g.RVRealCamera?.status?.();
        // The face reader forgets its input while a phone is disconnected.
        // Wait for a new picture or a positive switch back to the webcam.
        if(info?.input==='webcam'||info?.source==='obs')return null;
        return info?.input==='phone'||camera.video?noVideo:null;
      }
      if(g.document?.hidden||!c?.width||!c.height||c.hidden||c.isConnected===false||c.style?.opacity!=='1')return noVideo;
      const plugged=g.__phoneBg?.();
      const p=plugged?.direct?plugged:g.__phoneCam?.picture?.();
      if(!p?.live||!Number.isSafeInteger(p.drawn)||p.drawn<=0)return noVideo;
      return {run:b.RUN,canvas:c,drawn:p.drawn,preview:!!a.pv};
    }catch{return noVideo;}
  }
  function phoneSample(at,p){
    if(!p?.preview)return null;
    try{
      const fx=globalThis.RVRealCamera,capture=fx?.captureAt?.()-globalThis.performance.timeOrigin;
      if(!Number.isFinite(capture)||capture>at+1||at-capture>=340)return null;
      const info=fx.status();
      if((info.input!=='phone'||info.source!=='phone')&&info.source!=='camera')return null;
      return {...p,capture};
    }catch{return null;}
  }
  function sameVideo(m,p){
    return !!(m?.drawn&&p&&m.canvas===p.canvas&&m.run===p.run&&p.drawn>=m.drawn);
  }
  function samePhone(m,p){
    return sameVideo(m,p)&&p.capture>=m.capture;
  }
  function measurePhone(at,gap){
    const picture=phonePicture(),video=camera.video;
    if(!picture?.drawn)camera.video=picture;
    else if(gap<=0||gap>=90||!sameVideo(video,picture))camera.video={...picture,advanced:-Infinity};
    else if(picture.drawn>video.drawn){video.drawn=picture.drawn;video.advanced=at;}
    const p=phoneSample(at,picture),m=camera.phone;
    if(!p){camera.phone=null;return;}
    // A decoder repainting the last picture does not count.
    const late=m&&p.drawn>m.drawn&&bridgesGap(at,gap,m,m.capture,p.capture);
    if(!m||gap<=0||(gap>=90&&!late)||!samePhone(m,p)){
      camera.phone={...p,frames:1,video:[],face:[]};
      return;
    }
    if(late)m.late=at;
    m.frames++;
    if(p.drawn>m.drawn){m.video.push(at);if(m.video.length>4)m.video.shift();}
    if(p.capture>m.capture){m.face.push(at);if(m.face.length>4)m.face.shift();}
    m.drawn=p.drawn;m.capture=p.capture;
  }
  const advancing=(times,t)=>times.length===4&&t-times[0]<450&&t-times[3]<160;
  function phoneMoving(t){
    const m=camera?.phone;
    return !!(m&&m.frames>=8&&t>=lastDraw&&t-m.capture<340&&advancing(m.video,t)&&
      advancing(m.face,t)&&samePhone(m,phoneSample(t,phonePicture())));
  }
  // Allow brief decoder jitter independently of face tracking. A healthy
  // phone needs no additional warmup beyond the ordinary eight draws.
  function fastMoving(t){
    const v=camera?.video;
    return streak>=8&&(!v||(t>=lastDraw&&t-v.advanced<300&&sameVideo(v,phonePicture())));
  }
  function frame(at,sample){
    if(step!=='live')return;
    const gap=at-lastDraw;
    if(camera)measurePhone(at,gap);
    else measure(at,gap,sample);
    if(lastDraw&&gap>0&&gap<57)streak++;
    else streak=1;
    best=Math.max(best,streak);lastDraw=at;
  }
  function measuredMotion(t){
    const words=measured?.articulation;
    // A four-exposure-only comparison flickers on a single long vowel.
    // Collect evidence across the last syllable, and let it expire rapidly.
    if(words)while(words.length&&t-words[0].t>=450)words.shift();
    const speech=words?.length>=4&&t-words[words.length-1].t<160&&
      words.some(e=>e.rising!==words[0].rising);
    return !!measured&&measured.frames>=8&&t-measured.at<340&&
      (speech||(measured.turns.length===4&&t-measured.turns[0]<450&&t-measured.turns[3]<160));
  }
  function status(){
    const t=now(),motion=measuredMotion(t);
    // A quiet listener is not another head turn. The private desk can still
    // present this exact skin while both drawing and phone captures advance.
    const presenting=!!(measured?.proved&&step==='live'&&t>=lastDraw&&t-lastDraw<200&&
      t-measured.at<340&&advancing(measured.exposures,t));
    // Face Cam reports decoded motion directly. Only mask surfaces may
    // advertise a resting pose with fresh advances.
    return {step,reason,paints,...(camera ? {} : {presenting}),slowest:Math.round(cost),steady,ready:step==='ready',
      moving:step==='live'&&t-lastDraw<200&&(fastMoving(t)||!!motion||phoneMoving(t)),streak:Math.min(90,streak),started:best>=8};
  }
  // An acknowledgement may bridge a single late sample. A second
  // thumbnail of that sample may not renew the picture.
  const freshCapture=()=>!!measured&&measured.advanced===lastDraw;
  return {changed,frame,status,freshCapture};
});
