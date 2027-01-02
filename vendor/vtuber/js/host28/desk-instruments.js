window.RVInstruments=function RVInstruments(spec){
  'use strict';
  const {root,v,content,select,feedback,graphic}=spec;
  const board=window.VTBoardLogic, audio=window.RVStageAudio, bunnies=window.RVMochiBus;
  const favorites=['applause','cheer','airhorn','laugh','rimshot','buzzer'];
  const hues={crowd:'#5ee6cd',radio:'#ffb867',funny:'#d095ff',drop:'#63baff',hello:'#5ee6cd',notes:'#ffb867',breaks:'#63baff'};
  // Review mirrors six pads and advances through [data-fx] in DOM order.
  // Keep the bank controls mounted so its Next key also reaches page two.
  const sections=[
    ['show','Show',favorites],
    ['hello','Hello',['doorbell','island','sunbeam','woodwave','porchjam','glimmer']],
    ['notes','Notes',['headnod','doubletap','ponder','waitup','rewind','fives']],
    ['breaks','Breaks',['beatcut','tapebrake','bluehour','jumpcut','neonlift','drumbreak']],
    ['crowd','Crowd',['ooh','gasp','aww','boo','crickets','trombone']],
    ['radio','Studio',['ding','scratch','drumroll','kaching','slide','boing']],
    ['funny','Comedy',['goat','scream','squeak','fart1','fart2','fart3']],
    ['drop','Drops',['impact','revcym','bassdrop','whoosh','explosion','fall']]
  ];
  const perPage=4;
  let bank='show',fired='',ticket=0,off=false,level=.48;
  function sound(id){
    const s=board.soundOf(id),shape=window.RVSoundShapes?.[id]||[];
    return wavePad('play',id,s.label,s.dur,hues[s.cat],shape);
  }
  function voicePad(id,label,dur,hue){
    return wavePad('sample',id,label,dur,hue,window.RVSoundShapes?.['mochi-'+id]||[]);
  }
  function wavePad(type,id,label,dur,hue,shape){
    const path=shape.map((a,i)=>`M${1+3*i},${15-a*.132}v${Math.max(1,a*.264)}`).join('');
    return `<button type="button" class="mx-sound" style="--led:${hue}" data-${type}="${id}" aria-pressed="false" title="${label} · ${dur} seconds"><span><i></i>${label}</span><svg viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"></path></svg><small>${dur.toFixed(1)}s</small></button>`;
  }
  const fastRow=()=>`<div class="mx-sampler">${favorites.map(sound).join('')}</div>`;
  const bus=document.createElement('div');
  bus.className='mx-audio';
  bus.innerHTML=`<div class="mx-routes">${sections.map(([id,text])=>`<button type="button" data-fx="${id}">${text}</button>`).join('')}<button data-sfx-page type="button">More ›</button><button data-cut type="button">${graphic('square')} Stop</button></div><div class="mx-cart"></div>`;
  function loadPads(){
    const index=sections.findIndex(([id])=>id===bank);
    const page=Math.floor(index/perPage),next=(page+1)*perPage%sections.length;
    bus.querySelector('.mx-cart').innerHTML=sections[index][2].map(sound).join('');
    for(const [i,b] of [...bus.querySelectorAll('[data-fx]')].entries()){
      b.hidden=Math.floor(i/perPage)!==page;
      b.style.display=b.hidden?'none':'';
      select(b,b.dataset.fx===bank);
    }
    const more=bus.querySelector('[data-sfx-page]');
    more.dataset.sfxPage=sections[next][0];
    content(more,next?'More ›':'‹ Back');
    more.title='Sound banks · '+sections.slice(next,next+perPage).map(s=>s[1]).join(', ');
    more.setAttribute('aria-label',more.title);
  }
  loadPads();
  const cc=document.createElement('div');
  cc.className='mx-instruments';
  const ranges={zoom:[.5,2,1,'Zoom'],x:[-.5,.5,0,'Left/right'],y:[-.5,.5,0,'Up/down']};
  const knobs=Object.entries(ranges).map(([k,[min,max,zero,name]],i)=>`<label class="mx-knob" style="--led:${['#ffac66','#6cdbf4','#ada3ff'][i]}" title="${name} · Drag up or down. Double-click to reset."><span>${name}</span><div class="mx-bezel"><div class="mx-scale"></div><div class="mx-dial"><u></u></div><input type="range" aria-label="${name}" min="${min}" max="${max}" step=".005" value="${zero}" data-adjust="${k}"></div><output></output></label>`).join('');
  const fader=(key,label,led)=>`<div class="mx-channel" style="--led:${led}"><span>${label}</span><output></output><div class="mx-throw"><span class="mx-fret"></span><input type="range" aria-label="${label} volume" class="mx-fader" min="0" max="100" step="1" data-volume="${key}"></div><button type="button" ${key==='mochi'?'id="mxStartVoices"':''} data-quiet="${key}">Mute</button></div>`;
  cc.innerHTML=`<div class="mx-placement">${knobs}</div><div class="mx-center"><button type="button" data-snap-view="home" title="Puts size and place back. Undo stays for 4 seconds.">${graphic('undo')} <span>Reset</span></button><button type="button" data-snap-view="mirror" aria-pressed="false">${graphic('swap')} <span>Mirror</span> <b>Off</b></button><button type="button" data-snap-view="setup" title="Your camera, microphone and face scan.">${graphic('camera')} Setup</button></div>${fader('sfx','Sounds','#ffbd63')}${fader('mochi','Mochi','#5edfc1')}`;
  // The private display sends an edge at the physical release. Never infer
  // a pop from a lower number of gifts or the Stop / switch-host controls.
  const popButton=root.querySelector('#mxStartPop');
  let popOn=false,popWaiting=false,popToken=0,lastPop='',popAt=-Infinity,startedAt=0;
  const burstSound=()=>popOn&&!off&&level>0;
  function popPaint(){
    popButton.disabled=!audio?.armPop||popWaiting;
    select(popButton,popOn);
    const name=popWaiting?'Loading…':popOn?(burstSound()?'Sound on':'Sounds muted'):'Burst sound';
    content(popButton.querySelector('span'),name);
    popButton.title=popWaiting?'The sound is loading. One moment.':!audio?.armPop?'Sounds need the LIVE Link desktop app.':popOn?'Switch off the party horn and balloon squeak':'Enable the party horn and balloon squeak on both hosts for this session. Uses the Sounds volume.';
    popButton.setAttribute('aria-label',popOn?'Turn off burst sound':'Turn on burst sound');
    soundPaint();
  }
  function resetPop(){
    popOn=false;popWaiting=false;popToken++;popPaint();
  }
  function mixPop(){
    mixPicture();
    if(!popOn)return;
    if(!burstSound())audio.popQuiet();
    audio.popLevel(off?0:level);
    popPaint();
  }
  // Arming Burst sound, shared by its own key and the one-click "Sound on" key (SHOW 3.1, 12-19). audio.armPop() is called
  // before any await, inside the real click (the private app only arms it on a real press of one of those two keys).
  // -> {ok} | {ok:false,note} | {ok:false,stale:true} (a newer press or an off took over)
  async function armPop(){
    if(popOn)return {ok:true};
    if(popWaiting)return {ok:false,note:'Burst sound is still loading. Wait a second.'};
    if(!audio?.armPop)return {ok:false,note:'Open the private app to use Burst sound.'};
    const token=++popToken;
    const opening=audio.armPop();
    popWaiting=true;popPaint();
    const reply=await opening.catch(()=>null);
    if(token!==popToken)return {ok:false,stale:true};
    popWaiting=false;popOn=!!reply?.ok;
    startedAt=Date.now();popPaint();
    if(!popOn)return {ok:false,note:reply?.note||'Could not load burst sound.'};
    mixPop();
    return {ok:true};
  }
  popButton.addEventListener('click',async e=>{
    if(!e.isTrusted||popWaiting||!audio?.armPop)return;
    if(popOn){resetPop();audio.popOff();feedback('Burst sound off.');return;}
    const r=await armPop();
    if(r.stale)return;
    if(!r.ok){feedback(r.note);return;}
    feedback(!burstSound()?'Turn Sounds on in the mixer and raise it to hear the burst.':'Party horn and balloon squeak ready. Turn on Gift burst and press Test burst to hear it.');
  });
  // the Pads channel back on (its own On key's unmute, shared with "Sound on"): unmuted, and at the usual level if it was at 0
  function padsUp(){off=false;if(!level)level=.48;audio?.level(level);mixPop();}
  // SHOW 3.1 ONE-CLICK SOUND (#rdSoundOn, beside Start portrait): one real click enables the local effects channels (owner, 12-19):
  // arms Burst sound, unmutes the Pads, arms the Mochi voices and preserves the separate card switches.
  // It only calls each key's own step; pressing it again changes nothing. Never pressed for him (Windows needs his click).
  const soundButton=root.querySelector('#rdSoundOn');
  const soundReady=()=>popOn&&!off&&level>0;
  // The picture's own sounds: Golden Buzzer, card music, boss music, gifts and the timer. The picture is muted; LIVE Link's
  // main window plays them, on this desk's Sounds fader and Mute (Dec 25).
  let pictureOn=false,pictureWaiting=null;
  const pictureReady=()=>!audio?.armPicture||pictureOn;
  const showSound=()=>!!audio?.armPicture&&pictureOn&&!off&&level>0;
  function mixPicture(){if(pictureOn)audio.pictureLevel(off?0:level);}
  function armPicture(){
    if(pictureReady())return Promise.resolve({ok:true});
    if(pictureWaiting)return pictureWaiting;
    const reply=audio.armPicture();
    return pictureWaiting=Promise.resolve(reply).catch(()=>null).then(r=>{
      pictureWaiting=null;pictureOn=!!r?.ok;mixPicture();soundPaint();
      return pictureOn?{ok:true}:{ok:false,note:r?.note||'The show sounds did not start.'};
    });
  }
  // Mochi: the private app arms it only inside a real press (src/private-lens-port.js lets #rdSoundOn through). No channel here = nothing to arm.
  const mochiBus=()=>window.RVMochiBus||bunnies;
  const mochiReady=()=>{const b=mochiBus();return !b?.arm||!audio?.armMochi||b.active();};
  const zeroMochi=()=>mochiBus()?.level?.()===0;
  const allReady=()=>soundReady()&&pictureReady()&&mochiReady()&&!zeroMochi();
  // Card preferences belong to the host and never change here.
  let soundBusy=false;
  function soundPaint(){
    if(!soundButton)return;
    const on=allReady(),busy=soundBusy||popWaiting;
    soundButton.dataset.busy=String(!!busy);
    soundButton.dataset.on=String(on);soundButton.setAttribute('aria-pressed',String(on));
    content(soundButton.querySelector('b'),busy?'Loading…':on?'Sound on ✓':'Sound on');
    content(soundButton.querySelector('small'),on?'Sounds play on this PC':zeroMochi()?'Raise Mochi volume':'Press to hear sounds here');
    soundButton.title='Sound effects, Golden Buzzer, boss music, gift sounds, Burst sound and Mochi voices play on this PC. Check OBS audio separately. Card and countdown settings stay unchanged.';
  }
  async function soundOn(e){
    if(!e?.isTrusted||soundBusy)return;
    if(allReady()){feedback('Sound is already on.');soundPaint();return;}
    soundBusy=true;
    try{
      if(off||!level)padsUp();
      // both arms start here, synchronously, inside this one real click (each private-app channel takes the same press)
      const b=mochiBus(),mochi=mochiReady()?Promise.resolve({ok:true,already:true}):b.arm().catch(()=>({ok:false}));
      const pop=armPop(),show=armPicture();
      const [r,m,p]=await Promise.all([pop,mochi,show]);
      paint();
      if(!p.ok){feedback('Golden Buzzer, boss music and gift sounds did not start. '+p.note+' Press Sound on again.');return;}
      if(r.stale)return;
      const said=zeroMochi()?' Raise Mochi volume in the mixer to hear voices.':m.stale||m.already?'':m.ok?' Mochi voices on. They talk between songs.':' Mochi voices did not start'+(m.note?': '+m.note:'.')+' Press Start Mochi voices in the Crowd bank.';
      if(!r.ok){feedback('Sound effects are on, but Burst sound did not start. '+r.note+said);return;}
      feedback((soundReady()?'Sound on: sound effects and Burst sound are ready.':'Burst sound is ready, but Sounds is still muted. Press its On key in the mixer.')+said);
    }finally{soundBusy=false;soundPaint();}
  }
  soundButton?.addEventListener('click',soundOn);
  audio?.onPopOff?.(resetPop);
  audio?.onPictureOff?.(()=>{pictureOn=false;soundPaint();});
  // js/host28/buzzer-sound.js asks this at the Golden Buzzer: are the big sounds on, and if not, one press puts them on.
  if(typeof window==='object'&&audio?.armPicture)window.RVDeskSound=Object.freeze({on:showSound,busy:()=>soundBusy,press:soundOn});
  function burst(id,cueId){
    if(!burstSound()||v.settings.mask||!v.live.on||id!==v.settings.character||
      !v.settings[id==='cat07'?'burst07':'burst15']||!(id==='cat07'||id==='hatter15')||
      typeof cueId!=='string'||!cueId.startsWith(id+'-')||cueId===lastPop||
      parseInt(cueId.split('-')[1],36)<startedAt||performance.now()-popAt<1700)return;
    lastPop=cueId;popAt=performance.now();
    const token=popToken;
    audio.popPlay(cueId,level).then(reply=>{
      if(token===popToken&&!reply?.ok&&burstSound())feedback(reply?.note||'Burst sound was unavailable.');
    }).catch(()=>{if(token===popToken)resetPop();});
  }
  popPaint();
  let loadingPad=false;
  function padEnded(id,token){
    if(typeof window.dispatchEvent==='function')window.dispatchEvent(new CustomEvent('rv-pad-ended',{detail:{id,token}}));
  }
  async function stop(){
    const token=++ticket;
    fired='';loadingPad=false;
    const stopped=audio?.stop();
    padEnded('',token);paint();
    const reply=await Promise.resolve(stopped).catch(()=>null);
    if(!reply?.ok){
      const note=reply?.note||'Could not confirm the pad stopped.';
      if(token===ticket)feedback(note);
      return {ok:false,note,token};
    }
    return {ok:true,token};
  }
  audio?.onEnded(id=>{
    if(fired!==id)return;
    fired='';padEnded(id,ticket);paint();
  });
  async function play(id){
    function fail(note){feedback(note);return {ok:false,note};}
    if(!audio?.play)return fail('Open the private app to use sound pads.');
    if(off||!level)return fail('Sounds is muted or turned down in the mixer. Turn it on to play a sound.');
    // Release the old light immediately. The controller may announce the
    // previous clip ending while decoding a new clip with the very same ID.
    if(fired)padEnded(fired,ticket);
    const token=++ticket;
    fired='';loadingPad=true;
    const event=audio.play(id,level);
    paint();
    const result=await event.catch(()=>null);
    if(token!==ticket)return {ok:false,token};
    loadingPad=false;fired=result?.ok?id:'';paint();
    return result?.ok?{ok:true,id,token}:fail(result?.note||'The sound pad could not play.');
  }
  // Both surfaces use the exact same synchronous press and controller receipt.
  // No extra click or second request from the shadow review board.
  bus.rvPadMixer=Object.freeze({play,stop});
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    const d=b.dataset;
    if(d.fx||d.sfxPage){
      const next=d.fx||d.sfxPage;
      if(!sections.some(([id])=>id===next))return;
      bank=next;loadPads();
    }
    else if(d.play){play(d.play);return;}
    else if('cut' in d)stop();
    else if(d.quiet==='sfx'){
      if(off)padsUp();else{off=true;stop();mixPop();}
    }else if(d.quiet==='mochi')bunnies?.mute();
    else if(d.snapView==='home'){
      // Reset keeps the previous zoom / pan / height for 4 seconds; a second press inside that time puts them back.
      if(undo&&performance.now()<undo.until&&undo.who===v.who()){v.setPlace(undo.place,true);undo=null;}
      else{const p=v.placeNow();undo={place:{zoom:p.zoom,x:p.x,y:p.y},who:v.who(),until:performance.now()+UNDO_MS};v.resetPlace();}
    }
    else if(d.snapView==='mirror')v.setMirror(!v.settings.mirror);
    else if(d.snapView==='setup')root.querySelector('nav [data-do="setup"]').click();
    else return;
    paint();
  });
  const sliders=[...cc.querySelectorAll('[data-volume]')];
  for(const f of sliders)f.oninput=()=>{
    if(f.dataset.volume==='sfx'){level=+f.value/100;audio?.level(off?0:level);mixPop();}
    else bunnies?.volume(+f.value/100);
    paint();
  };
  const UNDO_MS=4000;let undo=null;
  const controls=[...cc.querySelectorAll('[data-adjust]')];
  const voiceButton=cc.querySelector('#mxStartVoices');
  controls.forEach(slider=>{
    const key=slider.dataset.adjust,[min,max,zero]=ranges[key];
    const send=value=>{undo=null;v.setPlace({[key]:Math.max(min,Math.min(max,Math.round(value*200)/200))},true);paint();};
    let drag=null;
    slider.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag)return;
      e.preventDefault();slider.focus({preventScroll:true});slider.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,value:+slider.value,id:e.pointerId};
    });
    slider.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      send(drag.value+((drag.y-e.clientY)+.35*(e.clientX-drag.x))*(max-min)/(e.shiftKey?650:165));
    });
    slider.onlostpointercapture=slider.onpointercancel=()=>{drag=null;};
    slider.addEventListener('dblclick',e=>{e.preventDefault();send(zero);});
    slider.oninput=()=>{if(!drag)send(+slider.value);};
    slider.addEventListener('wheel',e=>{
      if(document.activeElement!==slider)return;
      e.preventDefault();send(+slider.value-Math.sign(e.deltaY)*(e.shiftKey?.005:.025));
    },{passive:false});
    slider.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send(zero);}});
  });
  // Isolated from the song player and "Sound on". The owner can opt in
  // only during a fresh, acknowledged visual countdown, never on setup.
  if(window.RVOpeningAudio){
    const api=window.RVOpeningAudio;
    let bound=null,active=false,seq=0,until=0;
    function left(){
      if(!v.live.on||root.hidden||document.hidden)return 0;
      const mask=v.settings.mask,st=v.st,ack=mask?st.maskAck:st.heroAck;
      const age=performance.now()-(mask?st.maskAckAt:st.heroAckAt);
      if(!ack||!(age>=0&&age<2200)||(!mask&&ack.character!==v.settings.character))return 0;
      const card=ack.showAny?.state==='card'?ack.showAny:mask?ack.show:null;
      // `rest` is the same time to the millisecond: a song's drop has to land on the zero, not up to a second beside it.
      const time=card?.state!=='card'?0:card.rest>0&&Math.abs(card.rest-card.left)<=1?card.rest:card.left;
      return Number.isFinite(time)?Math.max(0,time-age/1000):0;
    }
    function pump(op='status'){
      const sh=root.querySelector('#rvBoard3')?.shadowRoot;
      const button=sh?.getElementById('rdOpeningAudio'),volume=sh?.getElementById('rdOpeningLevel');
      const group=sh?.getElementById('rdOpeningMix'),key=sh?.getElementById('showStartKey');
      const status=sh?.getElementById('rdOpeningStatus');
      if(!button||!group||!key||!volume||!status)return;
      if(bound!==button){
        bound=button;
        button.addEventListener('click',e=>{if(e.isTrusted)pump(active?'stop':'start')});
        volume.addEventListener('input',()=>pump());
      }
      const ticket=++seq;
      api[op](left(),Number(volume.value)).then(r=>{
        if(ticket!==seq)return;
        active=!!r?.active;
        group.hidden=!r?.eligible||!!window.RVOpeningSong;   // the song panel below plays the same track
        if(group.hidden){delete key.dataset.music;return;}
        button.setAttribute('aria-pressed',String(!!r.playing));
        key.dataset.music=r.playing?'playing':'available';
        button.disabled=!active&&(!r.ready||!Number(volume.value));
        if(button.disabled)button.dataset.why=!Number(volume.value)?'Turn the music volume up first.':left()>0?'The music is not ready yet. One moment.':'Press Opening first. The music plays under the countdown.';else delete button.dataset.why;
        content(button,active?'Stop music':'Play opening music');
        content(status,r.active?(r.playing?'Playing on PC audio. Check OBS separately.':'Starting music...'):r.note||'Off. Stops at zero or on song selection.');
      }).catch(()=>{if(seq===ticket){group.hidden=true;delete key.dataset.music;}});
    }
    window.setInterval(()=>{if(active||performance.now()>=until){until=performance.now()+1000;pump();}},400);
    document.getElementById('showStart')?.addEventListener('click',()=>{if(active)pump('stop');},true);
    document.addEventListener('visibilitychange',()=>{if(active&&document.hidden)pump('stop');});
    if(window.RVOpeningSong)ownSong(window.RVOpeningSong,left);
  }
  // The countdown song (the app keeps it, core/opening-song.js): the show's own until a host chooses one. It plays when Opening is pressed.
  function ownSong(api,left){
    let at=null,s=null,box=null,waiting=0,busy=false,next=0;
    const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')+(n%1?'.'+String(Math.round(n%1*100)).padStart(2,'0').replace(/0$/,''):'');
    const parse=t=>{const m=/^(?:(\d{1,2}):)?(\d{1,3}(?:[.,]\d{1,2})?)$/.exec(t.trim());return m?(Number(m[1])||0)*60+Number(m[2].replace(',','.')):NaN;};
    const level=()=>Number(at?.level.value);
    function show(r){
      if(!r||!at)return;
      s=r;box.hidden=!r.allowed;at.open.hidden=!r.allowed;
      const any=!!r.name,mine=any&&!r.builtin;
      if(any)box.dataset.mine='';else delete box.dataset.mine;
      if(!r.allowed||!any)delete at.key.dataset.own;else at.key.dataset.own=r.playing?'playing':'ready';
      content(at.name,any?r.name:'No music');at.name.title=r.name||'';
      content(at.time,any?time(Math.floor(r.length)):'');
      content(at.pick,mine?'Choose another song':'Choose my song');
      at.clear.disabled=any&&!mine;at.off.disabled=!any;at.drop.disabled=!mine;at.level.disabled=!any;
      at.play.disabled=!any||!r.active&&!(left()>0&&level()>0);
      content(at.play,r.active?'Stop music':'Play on stream');at.play.setAttribute('aria-pressed',String(!!r.playing));
      at.hear.disabled=!any||!!r.active||left()>0;content(at.hear,r.listening?'Stop':'Listen on this PC');at.hear.setAttribute('aria-pressed',String(!!r.listening));
      const none=any?'':'Music is off. Choose a song first.';
      for(const [e,why] of [[at.clear,'It already plays the built-in song.'],[at.off,'The countdown already runs without music.'],[at.drop,none||'The built-in song already lands on zero by itself.'],[at.level,none],
        [at.play,none||(!(level()>0)?'Turn the song volume up first.':'Press Opening first. The song plays under the countdown.')],
        [at.hear,none||'The countdown is on, so viewers would hear it.']])if(e.disabled)e.dataset.why=why;else delete e.dataset.why;
      if(at.drop!==at.drop.getRootNode().activeElement)at.drop.value=r.drop===null?'':time(r.drop);
      content(at.note,r.note||(r.listening?'Twelve seconds, on this PC only. It stops by itself.':r.active?(r.playing?'Playing on PC audio. Check OBS separately.':'Starting music...'):!any?'The countdown runs without music.':!mine?'Plays when you press Opening. Its big moment lands on zero. You can choose your own mp3, wav or m4a; it is never uploaded.':
        r.drop===null?'Plays when you press Opening, from the start, and fades at zero.':'Plays when you press Opening. '+time(r.drop)+' in the song lands on zero.'));
    }
    async function ask(op,...a){
      // One question at a time, but the song under a countdown is kept going while the file window is open.
      const poll=op==='status'||op==='state';
      if(poll&&busy)return;
      if(poll)busy=true;
      try{show(await api[op](...a));}catch{}finally{if(poll)busy=false;}
    }
    function bind(){
      const sh=root.querySelector('#rvBoard3')?.shadowRoot,b=sh?.getElementById('ownSong');
      if(!b||b===box)return !!box;
      const q=id=>sh.getElementById(id);
      box=b;at={name:q('ownSongName'),time:q('ownSongTime'),pick:q('ownSongPick'),clear:q('ownSongClear'),off:q('ownSongOff'),play:q('ownSongPlay'),hear:q('ownSongHear'),open:q('openSong'),drop:q('ownSongDrop'),level:q('ownSongLevel'),note:q('ownSongNote'),key:q('showStartKey')};
      const press=(el,f)=>el.addEventListener('click',e=>{if(e.isTrusted)f();});
      press(at.pick,()=>ask('choose'));press(at.clear,()=>ask('clear'));press(at.off,()=>ask('off'));
      press(at.play,()=>{if(s?.active)ask('stop');else if(api.arm)Promise.resolve(api.arm()).then(()=>ask('start',left(),level()));});
      press(at.hear,()=>s?.listening?ask('stop'):ask('listen',level()));
      at.level.addEventListener('input',()=>ask('status',left(),level()));
      at.drop.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')at.drop.blur();});
      at.drop.addEventListener('change',()=>{const t=at.drop.value.trim();at.drop.blur();ask('drop',t?parse(t):null);});
      ask('state');
      return true;
    }
    document.getElementById('showStart')?.addEventListener('click',()=>{
      if(!s?.name)return;
      if(left()>0){waiting=0;ask('stop');return;}      // the same key cancels: the music goes with the wires
      waiting=performance.now()+9000;api.arm();
    },true);
    window.setInterval(()=>{
      const now=performance.now();
      if(!bind())return;
      const l=left();
      if(waiting&&l>0){waiting=0;ask('start',l,level());return;}
      if(waiting&&now>waiting)waiting=0;
      if(now>=next){next=now+1000;ask(s?.active?'status':'state',l,level());}
    },200);
  }
  function paint(){
    const vals=v.placeNow();
    if(undo&&(performance.now()>=undo.until||undo.who!==v.who()))undo=null;
    const home=cc.querySelector('[data-snap-view="home"]');
    content(home.querySelector('span'),undo?'Undo':'Reset');home.toggleAttribute('data-undo',!!undo);
    const mirrorKey=cc.querySelector('[data-snap-view="mirror"]');
    content(mirrorKey.querySelector('b'),v.settings.mirror?'On':'Off');
    mirrorKey.title=v.settings.mirror?'Mirror is on: the picture is flipped left to right. Press to turn it off.':'Mirror is off. Press to flip the picture left to right.';
    for(const s of controls){
      const key=s.dataset.adjust,n=Number(vals[key]||0),[min,max]=ranges[key];
      const label=s.closest('.mx-knob'),pct=Math.round(n*100);
      const percent=`${key!=='zoom'&&pct>0?'+':''}${pct}%`;
      if(s.dataset.now!==String(n)){
        s.value=n;s.dataset.now=n;s.setAttribute('aria-valuetext',percent);
        label.style.setProperty('--arc',`${270*(n-min)/(max-min)}deg`);content(label.querySelector('output'),percent);
      }
    }
    select(cc.querySelector('[data-snap-view="mirror"]'),v.settings.mirror);
    for(const f of sliders){
      const ch=f.closest('.mx-channel'),btn=f.dataset.volume==='mochi'?voiceButton:ch.querySelector('button');
      const voice=f.dataset.volume==='mochi',muted=voice?!bunnies?.active():off;
      const pct=Math.round((voice?bunnies?.level()??.36:level)*100);
      const label=voice&&muted?(root.dataset.page==='review'?'Start Mochi voices':'Start'):muted?'On':'Mute';
      if(f.dataset.now!==`${pct}:${muted}:${label}`){
        f.value=pct;f.dataset.now=`${pct}:${muted}:${label}`;ch.dataset.muted=String(muted);
        ch.style.setProperty('--level',pct+'%');content(ch.querySelector('output'),pct+'%');
        content(btn,label);btn.disabled=voice?!audio?.armMochi:!audio?.play;
        btn.title=voice?(muted?'Turn on Mochi cheers, pickup squeals and chatter. They talk between songs.':'Mute all Mochi voices'):(muted?'Unmute sound pads':'Mute sound pads');
        btn.setAttribute('aria-label',btn.title);select(btn,!muted);
      }
    }
    for(const b of root.querySelectorAll('[data-play]')){
      select(b,b.dataset.play===fired);
      b.disabled=!audio?.play;
    }
    for(const b of root.querySelectorAll('[data-cut]')){b.disabled=!fired&&!loadingPad;if(b.disabled)b.dataset.why='No sound is playing';else delete b.dataset.why;}
    soundPaint();
  }
  return {bus,cc,fastRow,voicePad,paint,stop,burst,burstSound,undoMs:UNDO_MS};
};

