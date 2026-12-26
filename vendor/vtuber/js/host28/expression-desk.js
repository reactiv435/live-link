// The comparison is mounted only inside the paired private host desk.
window.RVExpressionDesk=function(root,services){
  'use strict';
  const {v,nativeId,visible,web,select,content,graphic:g}=services;
  const $=id=>document.getElementById(id);
  const gauges=[['mouth','Speech'],['smile','Smile'],['frown','Frown'],['brow','Brows'],['blink','Blink'],['gaze','Gaze']];
  const opts=(field,labels)=>labels.map(pair=>`<button type="button" data-${field}="${pair[0]}" aria-pressed="false">${pair[1]}</button>`).join('');
  const framers=()=>opts('frame',[['talk','Talk'],['auto','Auto'],['dance','Dance']]);
  const frameBar=document.createElement('div');
  frameBar.className='rd-frame';frameBar.setAttribute('role','group');frameBar.setAttribute('aria-label','On-air framing');
  frameBar.innerHTML=framers();
  root.querySelector('.rd-stage').after(frameBar);
  const box=document.createElement('dialog');
  box.id='rdExpressionFit';box.setAttribute('aria-labelledby','rdCheckLabel');
  box.innerHTML=`<div class="rx-top"><div><small>PRIVATE MIRROR</small><h3 id="rdCheckLabel">Face check</h3></div>
    <div id="rdSensor" class="rd-chip">Checking face</div><button type="button" id="rdEndFit" autofocus>${g('check')} Done</button></div>
    <div class="rx-row">
      <section><div class="rx-caption"><span id="rdSelfName">Camera</span><label><input type="checkbox" id="rdShowSelf" checked> Show me</label></div>
        <div class="rx-picture"><canvas id="rdSelf" hidden></canvas><p id="rdSelfNote">Waiting for a picture…</p></div></section>
      <section><div class="rx-caption"><span id="rdActor"></span><small>Show picture</small></div>
        <div class="rx-picture"><canvas id="rdDouble" hidden></canvas><p id="rdDoubleNote">Loading avatar…</p></div></section>
      <aside><h4>Expression range</h4>
      <div class="rd-frame" role="group" aria-label="Expression range">${opts('range',[['natural','Natural'],['stage','Stage'],['bold','Bold']])}</div>
      <p id="rdDialText"></p>
      <label class="rx-soft"><input type="checkbox" id="rdSoftSmile"> Gentler smile <small id="rdSoftWhy" hidden>· works with Stage or Bold</small></label>
      <h4>Speech size</h4>
      <div class="rd-frame" role="group" aria-label="Speech size">${opts('speech',[['natural','Normal'],['clear','Clear'],['big','Big']])}</div>
      <p id="rdSpeechText"></p>
      <h4>Show framing <small>Same setting as under the stage</small></h4>
      <div class="rd-frame" role="group" aria-label="On-air framing, same setting as under the stage">${framers()}</div>
      <p>Talk brings you close. Auto follows movement. Dance shows the whole body.</p>
      <h4>Eyes</h4>
      <div class="rd-frame rx-eyes" role="group" aria-label="Where to look">${opts('eyes',[['track','Follow my eyes'],['lens','Look at camera']])}</div>
      <h4>Avatar movement</h4>
      <div class="rx-read">${gauges.map(([id,title])=>`<label>${title}<meter id="rdGauge-${id}" min="0" max="1" value="0"></meter></label>`).join('')}</div>
      <p id="rdFaceMeterHelp">Waiting for facial movement</p></aside>
    </div>
    <div class="rx-foot"><div><strong>Say: “Bob bought my map” · “Five very fine” · “Oh you too”</strong> Lips close on B, M and P, the lower lip meets the teeth on F and V, and the lips round on O and U.</div>
      <small>Only you see the camera comparison. Range and framing change the show.</small></div>`;
  root.append(box);
  const me=$('rdSelf'),actor=$('rdDouble'),self=$('rdShowSelf'),photo=$('rdPhoto');
  let handle=null,last=-1e4,character='',lastObs=null,lastObsTime=-Infinity;
  let readings=null,measured=-Infinity,playing=false;
  const open=()=>box.open&&visible()&&!!nativeId()&&nativeId()===character;
  const frame=()=>v.settings['framing'+nativeId()]||'auto';
  const speech=()=>['clear','big'].includes(v.settings['speechSize'+nativeId()])?v.settings['speechSize'+nativeId()]:'natural';
  const range=()=>v.settings['expressionStage'+nativeId()]===false?'natural':v.settings['expressionBold'+nativeId()]?'bold':'stage';
  function refresh(){
    const id=nativeId(),mode=range();
    frameBar.hidden=!id;
    if(box.open&&!open())box.close();
    for(const b of root.querySelectorAll('button[data-frame]')){b.disabled=!id;if(id)delete b.dataset.why;else b.dataset.why='Choose Melanie or Scientist first.';select(b,b.dataset.frame===frame());}
    if(!box.open)return;
    for(const b of box.querySelectorAll('button[data-eyes]'))select(b,(b.dataset.eyes==='lens')===!!v.settings.eyes);
    for(const b of box.querySelectorAll('button[data-range]'))select(b,b.dataset.range===mode);
    for(const b of box.querySelectorAll('button[data-speech]'))select(b,b.dataset.speech===speech());
    content($('rdSpeechText'),{natural:'Your mouth opens as far as you open it.',clear:'Opens wider while you talk, so quiet speech shows on a phone.',big:'The widest speech. Smiles and a closed mouth stay as they are.'}[speech()]);
    $('rdSoftSmile').checked=v.settings['smileSoft'+id]===true;$('rdSoftSmile').disabled=mode==='natural';$('rdSoftWhy').hidden=mode!=='natural';
    $('rdSoftSmile').parentElement.title=mode==='natural'?'Gentler smile works with the Stage or Bold range. Natural is selected.':'';
    content($('rdDialText'),{natural:'Small, close-to-camera movements.',stage:'Stronger smiles, brows and frowns while you talk.',bold:'The widest reactions, including one-sided smiles and raised brows.'}[mode]);
  }
  function setting(e){
    const b=e.target.closest('button[data-range],button[data-eyes],button[data-frame],button[data-speech]');
    const id=nativeId();
    if(!b||!id||!visible()||b.disabled||!e.isTrusted)return;
    const r=b.dataset.range,x=b.dataset.frame;
    const stage=r!=='natural',bold=r==='bold';
    if(b.dataset.speech&&open()&&['natural','clear','big'].includes(b.dataset.speech)){
      v.settings['speechSize'+id]=b.dataset.speech;
    }else if(b.dataset.eyes&&open()){
      v.settings.eyeChoice=true;v.settings.eyes=b.dataset.eyes==='lens';
    }else if(r&&open()&&['natural','stage','bold'].includes(r)){
      v.settings['expressionStage'+id]=stage;
      v.settings['expressionBold'+id]=bold;
    }else if(['auto','talk','dance'].includes(x)){
      v.settings['framing'+id]=x;
    }else return;
    v.claim();v.save();v.sendAvatar();
    refresh();
  }
  function meters(m){
    if(open()){readings=m;measured=performance.now()}
  }
  function clearSelf(){
    window.RVPhoneFit?.stop('expressions');
    me.width=1;me.height=1;me.hidden=true;
    lastObs=null;lastObsTime=-Infinity;
  }
  function copy(src,dst,mirror){
    const w=src.videoWidth||src.width,h=src.videoHeight||src.height;
    if(!(w>1&&h>1))return false;
    const scale=Math.min(1,960/Math.max(w,h));
    if(dst.width!==Math.round(w*scale))dst.width=Math.round(w*scale);
    if(dst.height!==Math.round(h*scale))dst.height=Math.round(h*scale);
    const c=dst.getContext('2d',{alpha:false});
    c.setTransform(mirror?-1:1,0,0,1,mirror?dst.width:0,0);
    c.drawImage(src,0,0,dst.width,dst.height);return true;
  }
  function mirror(t){
    if(!open()){if(box.open)box.close();return;}
    handle=requestAnimationFrame(mirror);
    if(t-last<31)return;
    last=t;
    const tracker=v.tracker(),st=tracker?.stats,phone=st?.phone?.live===true;
    const signal=!!(v.live.on&&st?.faceFound&&st.lastFrameAgo>=0&&st.lastFrameAgo<520);
    const sensor=$('rdSensor');
    sensor.dataset.on=signal?'yes':'no';
    content(sensor,signal?'Face tracked':'Find your face');
    content($('rdSelfName'),phone?'RV Tracker':'Camera');
    let src=null,has=false;
    try{
      if(self.checked&&v.st.srv?.delivery?.privatePreview){
        if(phone)src=window.RVPhoneFit?.image('expressions');
        else{
          window.RVPhoneFit?.stop('expressions');
          if(st?.lastFrameAgo>=0&&st.lastFrameAgo<500&&tracker.settings?.pv!=='off'){
            const pic=$('trk')?.contentWindow?.__tracker?.picture?.();
            if(pic!==lastObs){lastObs=pic;lastObsTime=t;}
            if(t-lastObsTime<540)src=pic;
          }
        }
      }
      has=src&&copy(src,me,!!v.settings.mirror);
    }catch{}
    me.hidden=!has;
    $('rdSelfNote').hidden=!!has;
    if(!has)content($('rdSelfNote'),!self.checked?'Camera hidden':signal?'Tracking received. Waiting for video.':phone?'Keep RV Tracker open and face the camera.':'Check your selected camera in Setup.');
    actor.hidden=photo.hidden||!copy(photo,actor,false);
    $('rdDoubleNote').hidden=!actor.hidden;
    if(actor.hidden)content($('rdDoubleNote'),v.live.on?'Waiting for the avatar…':'Start the portrait to see your avatar.');
    const ack=v.st.heroAck;
    const m=signal&&(t-measured<230?readings:t-v.st.heroAckAt<660&&ack?.character===v.settings.character?ack.expressionMeters:null);
    let valid=false;
    for(const [k]of gauges){
      const value=m?.[k];valid||=Number.isFinite(value);
      $('rdGauge-'+k).value=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
    }
    content($('rdFaceMeterHelp'),valid?'These bars show the movements applied to the avatar.':signal?'Waiting for movement data from the avatar.':'Face tracking paused. Bring your face into view.');
  }
  function start(){
    const id=nativeId();
    if(box.open||!visible()||!id)return;
    character=id;last=-1e4;measured=-Infinity;readings=null;
    content($('rdActor'),id==='07'?'Melanie':'Scientist');
    web.hide();box.showModal();refresh();playing=true;
    v.sendAvatar();window.RVPortraitMonitor?.request();handle=requestAnimationFrame(mirror);
  }
  function stop(){
    if(!playing)return;
    playing=false;cancelAnimationFrame(handle);handle=null;
    clearSelf();actor.width=1;actor.height=1;actor.hidden=true;
    readings=null;measured=-Infinity;
    v.sendAvatar();window.RVPortraitMonitor?.request();
    if(visible()&&root.dataset.page==='review')web.action('review');
  }
  box.addEventListener('close',stop);
  $('rdEndFit').onclick=()=>box.close();
  self.onchange=()=>{if(!self.checked)clearSelf()};
  root.addEventListener('click',setting);
  $('rdSoftSmile').addEventListener('change',e=>{
    const id=nativeId();
    if(id&&open()&&e.isTrusted){
      v.settings['smileSoft'+id]=e.target.checked;
      v.claim();v.save();v.sendAvatar();
    }
    refresh();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&box.open){box.close();stop()}});
  window.addEventListener('pagehide',()=>{if(box.open)box.close();stop()});
  return {start,open,meters,refresh};
};

