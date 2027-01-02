// Private desk only. The board, tracker and OBS handlers own all state and authorization.
// These views read their latest reports and route operator clicks. Viewing a page never starts capture.
(function(w){
  'use strict';
  if(!['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host)||!/^\?private29=[a-f0-9]{64}$/.test(location.search))return;
  const $=id=>document.getElementById(id);
  const headings={
    camera:'No camera picture',arms:'Hands on the wrong side',magic:'Gestures & powers',legs:'Legs aren’t moving',
    face:'Face looks frozen',speed:'Picture is stuttering',output:'OBS is black',guests:'Missing Mochis',sound:'Can’t hear effects'
  };
  const glyphs={
    magic:'M4 21 17 8l-2-2L2 19ZM9 12l2 2M6 2v6M3 5h6M18 14v6M15 17h6M19 2v4M17 4h4',
    camera:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M12 7a5 5 0 1 0 .01 0Z',
    arms:'M5 12V6a1.4 1.4 0 0 1 2.8 0v5V4a1.4 1.4 0 0 1 2.8 0v7-8a1.4 1.4 0 0 1 2.8 0v8-6a1.4 1.4 0 0 1 2.8 0v8l2-2.2c1.6-1.5 3.6.3 2.3 2.1l-5.2 7a4 4 0 0 1-3.2 1.5H10a5 5 0 0 1-5-5Z',
    legs:'M12 2a2 2 0 1 0 .01 0M3 10l5-2 4 1 4-1 5 2M12 9v5m-5 8 2-5 3-3 3 3 2 5',
    speed:'M3 17a9 9 0 1 1 18 0M5 13l-2-1m4-4L6 6m6 0V4m7 9 2-1M12 16l5-8m-5 7a1.5 1.5 0 1 0 .01 0',
    keys:'M2 5h20v14H2zM6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8',
    sign:'M2 5h20v13H2zM10 9l5 2.5-5 2.5ZM9 21h6',
    colors:'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3-1-1 0-3 2-3h3c5 0 4-12-6-12Zm-5 9h.5m1.5-4h.5m3.5-1h.5m3 3h.5',
    timer:'M12 5a8 8 0 1 0 .01 0M9 2h6m-3 0v3m0 4v4l3 2m3-8 2-2',
    layers:'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
    log:'M5 2h9l5 5v15H5zM14 2v5h5M9 12h6M9 16h6',
    fit:'M2 12h5l3-8 4 16 3-8h5',
    audio:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8'
  };
  // A stopped USB worker cannot be repaired by reloading a tracker frame.
  // Poll only when its help is visible. Never retake a healthy input.
  function phoneRecovery({link,visible,fresh,notify,repaint,now}){
    let current=null,reading=false,pending=false,next=0,generation=0;
    const paused=x=>x?.on===false&&x.ownerPaused===true;
    function hide(){++generation;current=null;reading=false;next=0;}
    async function poll(){
      if(!link?.status||!visible()||pending||reading||now()<next)return;
      const id=++generation;
      reading=true;next=now()+1400;
      let status=null;
      try{status=await link.status();}catch{}
      if(id!==generation)return;
      reading=false;
      if(!visible())return;
      const changed=paused(status)!==paused(current);
      current=status;
      if(changed)repaint();
    }
    async function retry(event){
      if(!event?.isTrusted||event.button!==0||event.metaKey||event.altKey||event.ctrlKey||
          pending||!visible()||!paused(current)||fresh())return;
      const id=++generation;pending=true;reading=false;repaint();
      try{
        // The user may have reconnected or disabled USB in another window.
        current=await link.status();
        if(id!==generation||!visible()||!paused(current)||fresh())return;
        const result=await link.connect();
        if(id!==generation||!visible())return;
        current=result;
        notify(result?.on?'USB tracking started. Check for moving frames in Camera check.':
          result?.note||'Could not restart USB tracking. Open Camera check.');
      }catch{current=null;if(id===generation)notify('Phone link unavailable. Open Camera check.');}
      finally{pending=false;next=0;if(visible())repaint();}
    }
    return {poll,hide,retry,busy:()=>pending,paused:()=>paused(current)};
  }
  // Keep exactly one real audio control and its original trusted press.
  function dockSound(root){
    const key=root.querySelector('#rdSoundOn'),gap=root.querySelector('.rd-main .rd-spacer');
    const home=key?.parentElement,anchor=key?.nextSibling;
    return page=>{
      if(!home||!gap)return;
      if(page==='review'||page==='repair'||page==='setup')gap.after(key);
      else if(key.parentElement!==home)home.insertBefore(key,anchor?.parentElement===home?anchor:null);
    };
  }
  function guestAdvice(data){
    if(!data)return ['No live guest data','This check needs a connected TikTok room. A private preview cannot read attendance.','perform'];
    if(data.state==='idle')return ['Waiting for TikTok LIVE','Check the host and room in LIVE Link. Guests appear as soon as they join or say anything.','perform'];
    const walked=data.walkIns>0?data.walkIns+' walked in from chat. ':'Anything a viewer says or does brings their Mochi in. ';
    const inLine=data.line>0?data.line+' waiting for a place. ':'';
    if(data.state==='walk')return [(data.walkIns||0)+' of '+data.capacity+' Mochis on stage',inLine+walked+'Website looks are off, so everyone wears a starter look.','perform'];
    if(data.state==='disabled')return ['Guest lookup is off','Check this host’s access to Mochi on the website. The show can keep running.','perform'];
    if(data.state==='paused')return ['Room connection paused','Wait for the room to reconnect. Current guests are held while the link recovers.','perform'];
    const title=(data.seated+(data.walkIns||0))+' of '+data.capacity+' places assigned';
    const waiting=inLine+(data.waiting?data.waiting+' being looked up. ':'');
    const retry=data.wait?' Rechecking in '+data.wait+' s.':'';
    const status={'rate limited':'Website is busy. Keep the desk open.','waiting for LIVE heartbeat':'Waiting for the site to see this show.',
      'account refused':'Check your host pairing in LIVE Link.','endpoint unavailable':'Mochi lookup unavailable on the site.',
      'unexpected response':'The site sent an unreadable look.','unreachable':'Cannot reach the wardrobe.'}[data.issue];
    if(status)return [title,waiting+status+retry,'perform'];
    const b=data.last;
    if(!b)return [title,waiting+(data.walkIns===undefined?'Waiting for verified guests. ':walked)+'For their own look, viewers link TikTok and turn on Show on stream in their wardrobe.','perform'];
    const detail=['Last lookup · '+b.eligible+' of '+b.requested+' eligible',
      b.unavailable&&b.unavailable+' without a public look',b.invalid&&b.invalid+' unsupported',b.ambiguous&&b.ambiguous+' ambiguous'].filter(Boolean).join(' · ');
    const action=data.seated>=data.capacity?'The front row is full.':b.unavailable?'Check TikTok linking and Show on stream in the wardrobe.':'Confirm visible guests in the audience window.';
    return [title,waiting+detail+'. '+action,'perform'];
  }
  function mount({root,v,ui,graphic,content,select,advanced,feedback,expression}){
    const panel=document.createElement('section');
    panel.className='mx-care';panel.hidden=true;
    panel.setAttribute('aria-label','Host setup and settings');
    const icon=k=>glyphs[k]?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>':graphic(k);
    const btn=(a,k,s,cl='')=>'<button type="button" data-care="'+a+'" class="'+cl+'">'+(k?icon(k):'')+'<span>'+s+'</span></button>';
    // A reference pose, deliberately illustrated rather than a second camera.
    // The dot pattern is a calibration grid. It does not show face landmarks.
    const guide='<div class="mx-guide"><svg viewBox="0 0 155 93" aria-hidden="true">'+
      '<path class="mx-marks" d="M4 24V9h16M135 9h16v15M4 69v15h16m115 0h16V69M78 5v6m0 70v6M5 46h6m133 0h6"/>'+
      '<path d="M57 31Q54 10 78 10t20 21c-1 16-8 28-20 28S58 47 57 31ZM65 52v8L47 67q-8 4-9 13m53-28v8l18 7q8 4 9 13M65 60q13 18 26 0"/>'+
      '<path class="mx-aim" d="M64 30q5-3 9 0m10 0q5-3 9 0M68 35h3m14 0h3m-15 12q5 3 10 0"/>'+
      [0,1].map(i=>'<path transform="'+(i?'translate(156 0) scale(-1 1)':'')+'" d="M23 73v-8q-5-6-5-11V35a2 2 0 0 1 4 0v11-16a2 2 0 0 1 4 0v16-20a2.3 2.3 0 0 1 4.6 0v20-16a2.2 2.2 0 0 1 4.4 0v20l5-6q4-3 4 2l-5 11q-1 4-5 8v8"/>').join('')+
      '</svg><span><b data-out="direction"></b><small data-out="how"></small></span></div>';
    const rack=(name,rows)=>'<section class="mx-rack rd-tile"><h2>'+name+'</h2>'+rows.map(([key,g,label,detail])=>
      '<button type="button" data-care="'+key+'">'+icon(g)+'<span><b>'+label+'</b><small>'+detail+'</small></span>'+icon('arrow')+'</button>').join('')+'</section>';
    const routes={
      theme:'#rvColors details',timer:'#rvStreamTimer details',sign:'#rvEditSign',keys:'deck:keys',overlay:'deck:overlay',
      gifts:'deck:gifts',wardrobe:'#rvWardrobe',meter:'#rvHypeBar'
    };
    // Only the troubleshooting pane contains gesture instructions. Never emit
    // these into feedback or an audience window.
    const shapes=[
      ['Fire · 60 seconds','M34 9 9 53H59Z',34,9,'Point and hold until your eyes glow. Start at the top and draw a closed triangle. Pause, then open your palm.'],
      ['Lightning · 60 seconds','M49 7 18 35 46 32 20 57',49,7,'Point and hold until your eyes glow. Draw down left, across, then down left again. Pause, then open your palm.']
    ].map(([title,path,x,y,hint])=>'<div class="mx-draw">'+
      '<svg aria-hidden="true" viewBox="0 0 68 64"><g fill="none" stroke-linejoin="round" stroke-linecap="round">'+
      '<path stroke="#9897ac" opacity=".5" stroke-width="1.8" d="'+path+'"/>'+
      '<path stroke="currentColor" pathLength="100" class="trace" stroke-width="3.4" d="'+path+'"/></g>'+
      '<circle cx="'+x+'" cy="'+y+'" r="4.2" fill="currentColor" stroke="#fff"/></svg><b>'+title+'</b><span>'+hint+'</span></div>').join('');
    const moves=[
      ['Charge & release','Make a fist for half a second. Aim and open your palm. Bring two charged fists together to merge.'],
      ['Dragon','In drawn Fire, wait for full charge. Throw as you open. A wrist turn alone will not launch a dragon.'],
      ['End a spell','Press End on your portrait. Drawn spells also end after a minute. Space lasts until you end it. Vanish ends when you bring your hands together, or after 30 seconds with no hands in view.'],
      ['Flow','Hands are ready and nothing is drawn. Make a sign from the Spellbook, or pick up a Mochi.'],
      ['Space','Pinch to open a small universe and move it. Throw your other hand at it, push the falling stars, then throw it up. Every next move shows under Hand effects.'],
      ['Off','Stop hand effects. Mochi pickup has its own switch in Crowd.'],
      ['Mochi','Open your hand over a guest. When it lights up, pinch thumb and index together. Carry to your open mouth to take a bite.'],
      ['Squeeze','Close the hand holding Mochi for a squeak. Open to release or flick to throw.'],
      ['Mochi out of my head','Look up and lift both eyebrows for half a second. Or tap Mochi out of my head in Face Cam.'],
      ['Expressions','Frown with raised inner brows for tears. Smirk and lift one brow for horns. Squint with low brows for steam.'],
      ['Two hands','Put your wrists together with both palms open to vanish. Bring your hands together again to come back. Keep a pinch for picking up Mochi.']
    ];
    const moveGuide='<div class="mx-moves" hidden aria-label="Gesture guide">'+shapes+moves.map(([k,t])=>'<div><b>'+k+'</b><span>'+t+'</span></div>').join('')+'</div>';
    const faults=Object.entries(headings).map(([key,name])=>btn('problem-'+key,{output:'screen',face:'smile',guests:'bunny',magic:'magic',sound:'speaker'}[key]||key,name)).join('');
    const readouts=[['signal','Source'],['faceFps','Face'],['handFps','Hands'],['poses','Legs'],['delay','Delay'],['render','Portrait']];
    panel.innerHTML=
      '<section data-care-page="setup" aria-label="Show setup">'+
        '<header class="mx-next" role="status"><div class="mx-path" aria-hidden="true">'+
        ['camera','fit','screen'].map(k=>'<i>'+icon(k)+'</i>').join('')+'</div>'+
        '<div><h3 data-out="next"></h3><p data-out="hint"></p><small id="rdAutoRecordNote">Checking recording settings…</small></div>'+btn('next','arrow','','rd-primary')+'</header>'+
        '<div class="mx-first"><div class="rd-tile" id="rdPeople"></div><div class="rd-tile" id="rdCameraSlot"></div><div class="rd-tile" id="rdMyShow"></div></div>'+
        '<div class="mx-engine">'+
          '<section class="rd-tile mx-cam"><h2>Camera input <small data-out="app"></small></h2>'+
            '<div class="mx-feed">'+icon('camera')+'<span><b data-out="source"></b><small data-out="feed"></small></span>'+
            btn('mirror','camera','Open check')+'</div>'+guide+
            '<div class="mx-controls">'+btn('calibrate','fit','Calibrate face &amp; hands')+btn('express','smile','Face check')+'</div>'+
          '</section><div class="mx-motion"></div>'+
        '</div>'+
        '<div class="rd-tile" id="rdVoiceSlot"></div>'+
        '<section class="mx-send rd-tile"><div>'+icon('screen')+'<h2>OBS output</h2><b data-out="obsLabel"></b></div>'+
          '<p data-out="obsNote"></p>'+btn('obs','screen','Connect OBS')+'</section>'+
      '</section>'+
      '<section data-care-page="repair" hidden aria-label="Troubleshoot your show">'+
        '<div class="mx-status rd-tile"><h2>Signal check <small data-out="status"></small></h2><div class="mx-readings">'+
          readouts.map(([key,title])=>'<div><span>'+title+'</span><b data-out="'+key+'">—</b></div>').join('')+
        '</div></div>'+
        '<div class="mx-help">'+
          '<div class="mx-problems rd-tile"><h2>What’s wrong?</h2>'+faults+'</div>'+
          '<div class="mx-advice rd-tile"><div class="mx-fault"><span data-out="indicator"></span><strong data-out="diagnosis"></strong></div>'+
            '<p data-out="advice"></p><div class="mx-remedy">'+btn('first','arrow','','rd-primary')+btn('second','','')+'</div>'+
            moveGuide+'<div class="mx-trace"><div><span>Portrait · last minute</span><b data-out="low"></b></div>'+
            '<canvas width="600" height="88" aria-label="Recent avatar frame rate"></canvas></div></div>'+
        '</div>'+
        '<div class="rd-tile mx-safe"><div><h2>Safe mode</h2><p data-out="safety"></p></div>'+
          '<div class="mx-switches">'+btn('safe','','Lighter effects')+btn('auto','','Auto if choppy')+'</div>'+
          btn('log','log','Save show log')+'</div>'+
      '</section>'+
      '<section data-care-page="settings" hidden aria-label="Show settings">'+
        '<div class="mx-settings">'+
          rack('On screen',[
            ['myshow','layers','What is on my show','Simple, standard or full show'],
            ['theme','colors','Theme &amp; colors','Pick a theme and add your sign'],
            ['sign','sign','Show sign','Video, size and position'],
            ['overlay','layers','Live overlay','Connect and position the overlay'],
            ['timer','timer','Stream timer','Countdown, placement and finish sound'],
            ['meter','fit','Hype bar &amp; Now Playing','Choose the song and tap source']
          ])+
          rack('Host controls',[
            ['venueMeter','fit','Music for venues','Waiting for show'],
            ['gifts','gift','Gifts &amp; greetings','Sounds, cannon and roll call'],
            ['wardrobe','smile','Avatar controls','Glasses, clothing and signature effects'],
            ['people','arms','Who is hosting','Each person has their own face scan'],
            ['keys','keys','Keyboard shortcuts','Change your performance keys'],
            ['advanced','gear','All controls','Open the full Show board']
          ])+
        '</div>'+
        '<div class="mx-strip rd-tile"><span>'+icon('camera')+'<b data-out="current"></b></span>'+
          '<div>'+btn('setup','audio','Camera &amp; mic')+btn('repair','speed','Troubleshoot')+'</div></div>'+
      '</section>';
    const q=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
    const out=(k,x)=>content(q('[data-out="'+k+'"]'),x||'—');
    const button=k=>q('[data-care="'+k+'"]');
    const identity=w.RVShowIdentity?.mount({root,panel,v,advanced,feedback});
    // An older desk has no theme tile. Its keys then open the color editor of the Show board.
    if(!identity)root.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest?.('[data-make-yours]'))advanced(routes.theme);});
    const rig=root.querySelector('.rd-rig');
    if(rig){
      q('.mx-motion').appendChild(rig);
      const row=rig.querySelector('#rdPostures');
      if(row){
        row.insertAdjacentHTML('afterbegin',btn('bodyOff','stop','Off'));
        // A separate toggle, never a fifth mutually exclusive posture.
        row.insertAdjacentHTML('afterend','<button type="button" class="mx-lean" data-care="lean" aria-label="Lean assist" hidden disabled>'+
          '<span>Lean assist</span><b aria-hidden="true">Waiting</b></button>');
      }
      for(const cell of rig.querySelectorAll('.rd-stats>div')){
        // Real update rates only. The calibrated scale ends at 30 Hz.
        const ticks=Array.from({length:21},(_,i)=>'<path transform="rotate('+(-120+i*12)+' 50 50)" d="M50 7v'+(i%5===0?'8':'4')+'"/>').join('');
        cell.insertAdjacentHTML('afterbegin','<div class="mx-hz-meter" aria-hidden="true">'+
          '<svg viewBox="0 0 100 81"><g class="mx-ticks">'+ticks+'</g>'+
          '<path class="mx-rail" pathLength="100" d="M20 67.32a34.64 34.64 0 1 1 60 0"/>'+
          '<path class="mx-rate" pathLength="100" d="M20 67.32a34.64 34.64 0 1 1 60 0"/></svg><b></b><small></small></div>');
      }
    }
    root.querySelector('.rd-book').appendChild(panel);
    w.RVCameraDesk?.mount($('rdCameraSlot'),v);
    w.RVVoiceDesk?.mount($('rdVoiceSlot'),v);
    w.RVHostPeople?.mount($('rdPeople'),v,{ready:()=>readings().fresh,scan:()=>{if(!ui.calibrate())feedback?.('Close the rehearsal before calibration.');}});
    w.RVMyShow?.mount($('rdMyShow'),v);
    const pages=all('[data-care-page]');
    let page='',problem='camera',decision=null,repair=null,waitUntil=0,lastFrame=-1;
    const original=id=>$(id)&&!$(id).hidden&&!$(id).disabled;
    const dock=dockSound(root);
    const usb=phoneRecovery({link:w.RVPhoneLink,visible:()=>!root.hidden&&!panel.hidden&&
      (page==='setup'||page==='repair'&&['camera','magic','face','arms','legs'].includes(problem)),
      fresh:()=>readings().fresh,notify:t=>feedback?.(t),repaint:paint,now:()=>performance.now()});
    const pausedHelp=['Phone paused · two apps detected','Turn off Phone Link in the other LIVE Link. Keep RV Tracker open on your phone, then reconnect here.','phoneRetry'];
    function show(name){
      if(name===page)return;
      if(name!=='repair'){guestRead=null;guestRefresh=0;++guestTicket;}
      usb.hide();dock(name);
      page=name;
      panel.hidden=!pages.some(p=>p.dataset.carePage===name);
      for(const p of pages)p.hidden=p.dataset.carePage!==name;
      if(!panel.hidden){panel.scrollTop=0;paint();}
    }
    // Never derive tracking quality from a selected device or a cached thumbnail.
    function readings(){
      const t=v.tracker?.(),s=t?.stats,p=s?.phone,b=s?.lowerBody;
      const now=performance.now(),tt=performance.timeOrigin+now-s?.now;
      const st=v.st,srv=st.srv,live=v.live.on,mask=v.settings.mask;
      const native=!mask&&({cat07:'07',hatter15:'15'})[v.settings.character];
      const mode=native&&v.settings['fullBody'+native]?ui.posture(native):'off';
      const age=now-(mask?st.maskAckAt:st.heroAckAt);
      const ack=live&&age>=0&&age<2400?(mask?st.maskAck:st.heroAck):null;
      const reading=v.deskTracking?.(ack,s);
      // maskAck is the inner status, which has no top-level avatar on flag.
      const target=mask?(v.settings.camMode?'camera':'mask:'+(v.settings.maskStyle||'classic')):v.settings.character;
      const ready=!!((!reading||reading.ready)&&st.relay!==false&&ack&&(!ack.stageLook||ack.stageLook===target)&&(mask
        ?ack.ok&&ack.drawn&&!!ack.cam?.on===!!v.settings.camMode&&(!ack.prepare||ack.prepare.moving||
            (reading?.ready&&!v.settings.camMode&&ack.stageLook===target&&ack.prepare.presenting===true))
        :ack.on&&ack.ready&&ack.character===v.settings.character&&(!native||ack.hostModel==='ready')));
      const fps=live&&now-st.ackAt<2400&&st.ackFps>0?Math.round(st.ackFps):0;
      const fresh=reading?reading.fresh:tt>=-2&&tt<1400&&s?.lastFrameAgo>=0&&s.lastFrameAgo+tt<(p?.live?1100:1420);
      const phone=fresh&&p?.live,face=fresh&&s?.faceFound;
      const legs=!!(fresh&&b?.active&&b?.host===v.settings.character&&b.confidence>0);
      const heat=phone&&!p.stale&&(p.thermal>=3||p.heatLevel>0);
      const group=!!reading?.group;
      const calibrated=(w.RVHostCheck?.pulse?.()||'').includes('&fitted=1');
      const count=reading?reading.hands:ready&&Number.isInteger(ack.trackedHands)?ack.trackedHands:0;
      // Recheck the visible window when rendering advice. It can change
      // independently of the Show tab's last linked state.
      const pp=srv?.privatePicture;
      const obs=$('rvObsGo')?.dataset.linked==='yes'&&!!pp&&!pp.issue&&!pp.busy&&(!pp.outputs||pp.outputs==='clear')&&
        srv?.privateOutputKnown===true&&srv?.privateOutput===false&&w.RVPictureCondition?.()==='visible'&&
        pp.capture===(pp.preview?'preview':'signal');
      const name=phone?(p.device||'RV Tracker'):fresh?(w.RVCameraDesk?.status?.().name||srv?.camera||'Desktop camera'):srv?.delivery?.phoneOnly?'RV Tracker':'Camera input';
      const source=phone?b?.paired?'Phone + PC':'Phone':fresh?s?.source==='obs'?'OBS':'Desktop':'Offline';
      const lean=t?.settings?.naturalBody;
      const waitingFace=!!(mask&&ready&&face&&reading&&!reading.face);
      return {link:st.relay,group,faceCam:!!(mask&&v.settings.camMode&&!group),fresh,live,ready,native,phone,mode,face,waitingFace,calibrated,legs,heat,count,obs,name,source,fps,p,b,s,ack,srv,lean};
    }
    function faceDelay(s){
      return [s.faceCam?'Face Cam is waiting for tracking':'Mask is waiting for tracking',
        'The tracker sees your face. Turn your head slowly and check that the picture follows. If it stays still, open Camera check.','mirror','repair'];
    }
    function paintLean(s){
      const b=button('lean');
      if(!b)return;
      b.hidden=!s.native||!!rig?.querySelector('#rdPostures')?.hidden;
      b.disabled=b.hidden||typeof v.setLeanAssist!=='function'||!['on','off'].includes(s.lean);
      if(b.disabled)b.removeAttribute('aria-pressed');
      else select(b,s.lean==='on');
      content(b.querySelector('b'),b.disabled?'Waiting':s.lean==='on'?'On':'Off');
      b.title=b.disabled?'Waiting for the tracker':'Steadier hands when you lean on phone tracking, with a relaxed arm rest for both 3D hosts.';
    }
    function next(s){
      if(s.group){
        if(!s.fresh)return ['Choose your camera','Group camera shows everybody in one picture. Pick a camera of this PC below, or connect your phone with RV Tracker.','mirror','Camera check'];
        if(!s.live)return ['Start your portrait','Your group camera is ready. Nobody is scanned. Look at the picture here before sending it to OBS.','resume','Start portrait'];
        if(!s.ready)return ['Waiting for your camera picture','Keep the private picture open. Check your camera if it stays blank.','repair','Troubleshoot'];
        return ['Your group camera is ready',s.obs?'The OBS scene is linked. Start Virtual Camera in OBS when you’re ready.':'Everybody in the camera is on the show. Connect OBS below when you want the scene.','perform','Performance'];
      }
      if(!s.fresh&&usb.paused())return [...pausedHelp,usb.busy()?'Checking…':'Reconnect phone'];
      if(!s.fresh)return ['Choose your camera','Pick a camera of this PC below, connect RV Tracker by USB, or use the camera in OBS.','ownCamera','Choose camera'];
      if(s.heat&&(!s.native||s.mode==='seated'||s.mode==='off'))return ['Phone heat guard is on','Check the phone temperature and input rates before continuing.','repair','Troubleshoot'];
      if(s.heat)return ['Phone heat guard is on','Choose Seated to stop using phone video for leg tracking while reviewing.','position','See tracking'];
      if(!s.face&&!(s.calibrated&&s.legs))return ['Bring your face into view','Move in close and check that your image is upright before calibration.','mirror','Check framing'];
      if(!s.calibrated)return s.native&&!['off','seated'].includes(s.mode)?
        ['Calibrate face, hands and legs','Start close to the lens for your face and palms. Then stand back until the camera sees your shoes.','calibrate','Calibrate']:
        ['Calibrate face and hands','Start close to the lens. Follow the face guide, then show both palms.','calibrate','Calibrate'];
      if(!s.live)return ['Start your portrait','Your camera is connected. Preview your movements here before sending a picture to OBS.','resume','Start portrait'];
      if(!s.ready)return ['Waiting for your portrait','Keep the private picture open. Check the source if the portrait stays blank.','repair','Troubleshoot'];
      if(s.waitingFace)return faceDelay(s);
      if(s.native&&s.mode==='standing'&&!s.legs)return ['Bring both shoes into view','Step back until the camera can see your hips, knees and feet.','mirror','Check framing'];
      if($('rdVoiceSlot')?.dataset.voice==='check')return ['Check your microphone','Choose the PC or headset mic you use for this show, or leave voice tracking off.','microphone','See microphone'];
      return ['Your portrait is ready',s.obs?($('rdRecorder')?.dataset?.session==='connected'?'The OBS scene is linked. Start Virtual Camera in OBS when you’re ready.':'Keep all OBS outputs off. Wave and compare the pop-out with OBS.'):'Check your motion privately. Connect OBS below when you want the scene.','perform','Performance'];
    }
    function status(s){
      const {p,phone,fresh,name,live,ready,srv,obs}=s;
      const nextFix=next(s);decision=nextFix[2];button('next').disabled=decision==='phoneRetry'&&usb.busy();
      if(button('next').disabled)button('next').dataset.why='Checking the phone now. One moment.';else delete button('next').dataset.why;
      out('next',nextFix[0]);out('hint',nextFix[1]);content(button('next').querySelector('span'),nextFix[3]);
      q('.mx-next').dataset.ready=String(decision==='perform');
      const path=[fresh,ready,obs];all('.mx-path i').forEach((n,i)=>n.dataset.lit=String(!!path[i]));
      if(s.group)out('app',!fresh?'Waiting':phone?'RV Tracker':'Group camera');else out('app',phone?'RV Tracker'+(p.app?' '+p.app:''):fresh?'Desktop':'Waiting');
      out('source',name);
      const metrics=phone&&!p.stale?[Number.isFinite(p.battery)?p.battery+'%':null,
        Number.isFinite(p.batteryC)?Math.round(p.batteryC)+' °C':null]:[];
      out('feed',!fresh?'No recent frames':[v.settings.mirror?'Mirrored':'Camera view',
        ...(p?.live&&p.faceFps>0?[Math.round(p.faceFps)+' Hz']:[]),...metrics].filter(Boolean).join(' · '));
      q('.mx-feed').dataset.live=String(!!fresh);
      const classic=!s.native&&!v.settings.mask;
      button('express').disabled=!s.native&&!classic;
      button('express').title=s.native?'Compare your expression with the avatar':classic?'Open the character’s face presets and return to live tracking':'Select a character to check expressions';
      content(button('express').querySelector('span'),classic?'Reactions':'Face check');
      content(button('calibrate').querySelector('span'),s.native&&!['off','seated'].includes(s.mode)?'Calibrate face, hands & legs':'Calibrate face & hands');
      out('direction',v.settings.mirror?'Your right moves right':'Your right moves left');
      out('how','Keep your face centered and show both palms. Use Swap sides to reverse the view.');
      const scan=button('calibrate');scan.disabled=s.group;
      if(s.group){scan.dataset.why='Group camera scans nobody, so there is nothing to calibrate.';
        out('direction','Nobody is scanned');out('how','Everybody in the camera picture is on the show. Mirror, Zoom and Turn picture are under Your camera.');}
      else delete scan.dataset.why;
      paintLean(s);
      const poseOff=button('bodyOff');
      if(poseOff){
        select(poseOff,s.mode==='off');poseOff.disabled=!s.native||s.mode!=='off'&&!original('rvFullBody');
        poseOff.title=!poseOff.disabled?'Pause leg tracking. Face and hands stay active.':s.native?'Waiting for your host to appear.':'Legs need a 3D host. Choose Melanie or Scientist first.';
      }
      const rates=[phone?p.faceFps:s.s?.faceFps,phone&&!s.b?.paired?p.handFps:s.s?.bodyFps,
        ['off','seated'].includes(s.mode)?0:s.b?.phonePose?s.b.poseFps:s.b?.active?s.s?.bodyFps:0];
      all('.mx-hz-meter').forEach((dial,i)=>{
        const rate=fresh&&rates[i]>0?Math.round(rates[i]):0;
        const use=i===2&&['off','seated'].includes(s.mode);
        content(dial.querySelector('b'),rate||'–');
        content(dial.querySelector('small'),use&&lampNow?.dial!==lampNow?.text?lampNow?.dial||'Idle':'per sec');
        dial.querySelector('.mx-rate').style.strokeDasharray=Math.min(100,rate/30*100)+' 100';
        dial.dataset.idle=String(!rate);
        dial.parentElement.title=i===2&&lampNow?.title?lampNow.title:['Face','Hand','Pose'][i]+' analysis updates per second';
      });
      const swap=rig?.querySelector('[data-do=swap]');
      if(swap){select(swap,v.settings.mirror);swap.title=v.settings.mirror?'Your right hand moves screen right':'Your right hand moves screen left';}
      const go=$('rvObsLink'),hasGo=go&&!go.hidden&&!$('rvObsGo')?.hidden;
      out('obsLabel',obs?'Linked':srv?.obs==='ok'?'OBS detected':'Not linked');
      q('[data-out=obsLabel]').dataset.on=obs?'yes':'no';
      out('obsNote',$('rvObsNote')?.textContent||(!live?'Start your private portrait first.':'Open OBS to add a dedicated LIVE Link scene.'));
      button('obs').hidden=!hasGo;
      button('obs').disabled=!hasGo||go.disabled;
      button('obs').title=$('rvObsNote')?.textContent||(!live?'Start the portrait first.':'');
      if(hasGo)content(button('obs').querySelector('span'),go.textContent||'Connect OBS');
    }
    const labels={facePoints:'Enable face points',restartPicture:'Restart picture',restorePicture:'Restore picture',mirror:'Camera check',calibrate:'Calibrate',express:'Face check',position:'Body controls',
      phoneRetry:'Reconnect phone',reconnect:'Reload tracker view',resume:'Start portrait',swap:'Swap sides',setup:'Open Setup',repair:'Troubleshoot',
      log:'Save show log',safe:'Safe mode',obs:'Connect OBS',perform:'Performance',danceStop:'Stop dance'};
    let guestRead=null,guestRefresh=0,guestTicket=0;
    async function refreshGuests(){
      const now=performance.now();
      if(guestRefresh>now)return;
      guestRefresh=now+2000;
      const ticket=++guestTicket;
      let data=null;
      try {data=await w.RVGuestStatus?.();}catch{}
      if(ticket!==guestTicket||page!=='repair'||problem!=='guests'||panel.hidden)return;
      guestRead=data;paint();
    }
    function gestureAdvice(s){
      if (!s.live) return ['Start the portrait first','Open your private picture. This page will show how many hands reach it.','resume','setup'];
      if (!s.fresh) return ['No recent camera frames','Check your camera in Setup. The S26 needs RV Tracker open, camera access and a working connection.','mirror','reconnect'];
      if (!s.ready) return ['Waiting for the picture','Tracking is arriving. The correct avatar or mask still needs to finish drawing.','mirror','setup'];
      if(s.waitingFace)return faceDelay(s);
      const ack=s.ack,fire=ack?.fireState,held=ack?.mochi?.held;
      const pick=v.settings.mochiPickup!==false;
      const mode=v.handMode?.() || (v.settings.handFx?'custom':'off');
      if (ack?.dance?.handsBlocked||['playing','ending'].includes(ack?.dance?.state)) return ['Dance is leading the arms','Stop the dance to blend back into live tracking.','danceStop','mirror'];
      if (held) return ['Holding Mochi','It stays with your hand. Bring it to your mouth and open wide to eat it, rest it on a shoulder or your head and let go to seat it, or flick to throw.','perform'];
      if(pick&&ack?.mochi?.stale)return ['The crowd is reconnecting','Pickup resumes when the current viewer list arrives.','perform'];
      if(pick&&ack?.mochi?.error)return ['Mochi did not load','Check the picture and restore it if the guests are missing.','perform'];
      if(pick&&ack?.mochi?.pickupEnabled===false){
        if(mode==='custom'||(v.settings.handFx&&v.settings.handFxKind==='particle'))
          return ['Pickup paused','Custom hand effects are using your hands. Choose Off, Fire or Space in Performance.','perform'];
        return ['Pickup paused','Finish the camera check or calibration, then return to Performance.','setup','perform'];
      }
      if (v.handsPending?.())return ['Waiting for tracking','Automatic hand effects resume when the current picture has a steady signal. Choose Off in Performance to keep them off.','mirror','perform'];
      // A video stream or a high packet rate can still contain zero hands.
      // Check the measured path for pickup even when all effects are off.
      const touch=ack?.mochi?.touch,check=ack?.handCheck;
      if((pick||mode!=='off')&&check){
        if(check==='face')return ['Face Cam lost its anchor','Keep your face in the same picture as the hand. Check the face and wrist markers together.','mirror','calibrate'];
        if(check==='failed'||check==='invalid')return ['Hand reader stopped','Reload the tracker view, then check both wrist markers.','reconnect','mirror'];
        if(check==='late')return ['Hand frames arriving late','Check phone heat and reconnect the tracker. Old frames cannot grab a guest.','mirror','reconnect'];
        if(check==='menu'||check==='busy')return ['Another effect has the hands','Close the gesture menu or finish the effect before trying pickup.','perform'];
        if(check==='waiting'&&s.phone&&s.p?.handCount>0)return ['Hand data stopped at the picture','The phone sees a hand. Check the picture connection and reload tracking.','reconnect','mirror'];
        if(check==='empty'&&!s.p?.handCount)return ['No fingers detected','The tracker is updating. Show your open palm and wrist next to your face and check for the two wrist markers.','mirror','calibrate'];
        if(check==='weak'||check==='edge')return check==='weak'?
          ['Hand position uncertain','Turn your palm toward the lens. Separate both hands and check for a steady wrist marker.','mirror','calibrate']:
          ['Hand partly out of frame',pick&&ack?.mochi?.visible?
            'Keep your index over the guest and hold still until its ring fills, or pinch. Angle your wrist inward if the hand drops out.':
            'Bring your whole hand and wrist into view. Move back a little if needed.','mirror','perform'];
        if(pick&&touch==='ready')return ['Mochi in reach','Hold your open hand still until the ring around it fills, or pinch it. Hit down to squish it.','perform'];
        if(pick&&touch==='pinching')return ['Pinch detected','Keep the tips touching for a moment and lift when the guest moves with you.','perform'];
        if(pick&&check==='closed'&&['open','show_hand','aim'].includes(touch))return ['Fingertips touching','Open over the guest first. When its ring shows, hold still or pinch.','perform','mirror'];
        if(pick&&touch==='aim'&&(mode==='off'||mode==='flow')&&ack?.mochi?.visible)
          return ['Open hand detected','Move your hand closer to a Mochi. A ring shows around it. Then hold still or pinch.','perform','mirror'];
      }
      if (mode==='off') return ['Hand effects are off',pick?'Pickup is separate and stays on. Hold an open hand still over a Mochi until its ring fills, or pinch it.':'Enable Pickup in Crowd or select a hand effect in Performance.','perform','mirror'];
      if(!s.face) return ['Face out of view','Keep your face and wrists in the picture at the same time. Check camera rotation in the mirror.','mirror','calibrate'];
      const known=Number.isInteger(ack?.trackedHands) || Number.isInteger(fire?.hands);
      const hands=Number.isInteger(ack?.trackedHands)?s.count:fire?.hands;
      if(s.phone && s.p?.handCount===0&&(!known||!hands))return ['Phone sees no hands','Hold one open hand next to your face, with the wrist in view. Check the phone framing and the mirror.','mirror','setup'];
      if(s.phone && s.p?.handCount>0&&known&&!hands)return ['Phone sees a hand, picture does not','Keep one open hand in view. If the picture stays still, check the camera connection.','mirror','reconnect'];
      if(known && !hands) return ['No hands on the picture','Hold one open hand beside your face. Look for the wrist marker in Camera check. If it stays missing, recalibrate.','mirror','calibrate'];
      // Only a page from before the drawn spells still draws this Fire. An answer from while hand effects were off names no spell either, but its Fire is disabled.
      const old=mode==='fire'&&!(ack&&'spell' in ack)&&!!fire?.phase&&fire.phase!=='disabled';
      const space=mode==='space'&&!(ack&&'spell' in ack&&ack.spell?.kind!=='space');      // the hand mode stays Space after the spell has ended
      const stage=mode==='custom'?'Custom':mode==='flow'?'Flow':space?'Space':!old?'Hand magic':fire?.phase==='charging'?'Charging'+(Number.isFinite(fire.charge)?' '+Math.round(Math.min(1,Math.max(0,fire.charge))*100)+'%':''):'Fire';
      const who=known?stage+' · '+String(hands)+(hands===1?' hand':' hands'):stage+' · tracking check';
      const advice=space&&known?'Pinch your thumb and finger to open a small universe. The next move shows under Hand effects.':
        old&&fire?.phase==='unavailable'?'Fire is waiting for a usable hand signal. Check your wrists in the mirror.':
        old&&fire?.phase==='blocked'?'Finish the current move and relax your hands to rearm Fire.':
        old&&fire?.phase==='loaded'?'Fully charged. Open flat above a guest to shoot down, or flick as you open to throw.':
        old&&fire?.phase==='lit'?'Your palm is lit. Thrust it forward for a cast.':
        old&&fire?.phase==='charging'?'Hold to 100% for a shot. Open early for a burst in place.':
        !pick?'Mochi pickup is off. Enable Pickup under Crowd in Performance.':
        !known?'Open Camera check to verify both wrist markers. This picture has no live hand count.':
        !s.calibrated?'Wrist tracking is reaching the picture. Calibrate if the reach feels wrong.':
        hands===1?'One hand is enough to cast.':'Both wrists are reaching the picture. Start each move from relaxed hands.';
      return [who,advice,'mirror',!s.calibrated?'calibrate':'perform'];
    }
    function advice(s){
      if(s.group&&['magic','face','arms','legs'].includes(problem))
        return ['Group camera does not scan anyone','Faces, hands and legs are not read, so no effect can start by accident. Choose Face Cam, a host or a mask when one person wants effects.','mirror','perform'];
      if(problem==='sound'){
        const key=$('rdSoundOn');
        if(!key)return ['Sound controls unavailable','Open Performance and check the mixer.','perform'];
        const armed=key.dataset.on==='true',zero=w.RVMochiBus?.level?.()===0;
        return [zero?'Mochi volume is at zero':armed?'Sounds are on':'Turn sounds on',
          (zero?'Raise Mochi in the Performance mixer. ':armed?'Check the PC output and OBS mixer separately. ':'Press Sound on at the top for Burst, Pads and Mochi. ')+
          'Check Chatter in Crowd between songs. Sound on does not enable a microphone or change OBS.','perform'];
      }
      if(!s.fresh&&usb.paused()&&['camera','magic','face','arms','legs'].includes(problem))return [...pausedHelp,'mirror'];
      if(s.link===false&&['camera','magic','face','arms','legs'].includes(problem))
        return ['Desk reconnecting','The desk cannot reach the picture. Wait for it to reconnect before restarting the tracker.','setup'];
      if(s.faceCam&&s.fresh&&s.phone&&s.p?.faceDetail==='scores'&&['camera','magic','face'].includes(problem))
        return s.p.canEnablePoints===true?['Face Cam needs face points','Enable the 478 face points for Face Cam. RV Tracker saves the setting on this phone.','facePoints','mirror']:
          ['Face Cam needs face points','Check RV Tracker on the phone. Turn on the face mesh, then check your face in the mirror.','mirror','setup'];
      if(problem==='magic')return gestureAdvice(s);
      if(problem==='guests'){
        refreshGuests();return guestAdvice(guestRead);
      }
      if(problem==='output'){
        const condition=w.RVPictureCondition?.();
        if(s.srv?.privatePicture?.capture==='wrong')return ['Wrong window in OBS','The controls may be visible. Check the source in OBS before continuing.','setup','mirror'];
        if(condition==='hung')return ['Audience picture stopped responding','Restart just the picture window. OBS may briefly lose the picture. Your desk stays open.','restartPicture','setup'];
        if(condition==='aside')return ['Your backup is on screen','The picture stopped, so viewers see your backup. When it is ready, press Bring LIVE Link back under the OBS badge.','setup','mirror'];
        if(['minimized','closed','hidden'].includes(condition))return ['Audience picture '+condition,'Restore the window and check that your movements appear in OBS. This does not switch cameras.','restorePicture','setup'];
        if(!s.live)return ['Start your portrait first','Check that the picture is moving in Preview, then connect OBS from Setup.','resume','setup'];
        if(s.srv?.privatePicture?.capture==='layers')return ['Check all visible sources','The LIVE Link scene has extra layers. Confirm the audience picture is visible and your controls are hidden.','setup','mirror'];
        if(s.srv?.privatePicture?.capture==='missing')return ['LIVE Link scene missing','Open Setup with all OBS outputs off and link the dedicated scene.','setup','mirror'];
        if(s.srv?.privatePicture?.capture==='inactive')return ['OBS has no visible picture','Check the source eye and fit the picture inside the OBS canvas. A cropped or off-screen source can still be active.','restorePicture','setup'];
        if(s.srv?.privatePicture?.capture==='hidden')return ['OBS source hidden','Check the eye beside the audience picture in OBS. Keep any capture of the desk hidden.','setup','restorePicture'];
        if(['active','unknown'].includes(s.srv?.privatePicture?.outputs))return ['Check OBS outputs','Check Replay Buffer and all outputs in OBS before linking.','setup','mirror'];
        if(s.srv?.privatePicture)return ['Check your pop-out picture','Restore the audience window, then check that it moves in OBS. Your camera and OBS settings stay unchanged.','restorePicture','setup'];
        if(s.obs)return ['OBS scene linked',($('rdRecorder')?.dataset?.session==='connected'?'Look for LIVE Link in OBS and check the source eye. Start Virtual Camera in OBS when you’re ready.':'Keep all OBS outputs off. Wave and compare the pop-out with OBS.'),'setup','mirror'];
        return ['Check the output path',$('rvObsNote')?.textContent||'Open OBS with outputs stopped. You can add the LIVE Link scene from Setup.',original('rvObsLink')?'obs':'setup','mirror'];
      }
      if(problem==='speed')return [s.heat?'Phone heat guard is active':'Reduce renderer load',
        s.heat?'Choose Seated while at your desk to stop using phone video for legs. Safe mode reduces the graphics load on the PC.':
        'Press Lighter effects. Press Restore look to go back. With Auto if choppy on, the desk does this for you.',
        'safe','setup'];
      if(!s.fresh)return ['No recent camera frames','Check the USB cable, Android camera permission and RV Tracker, or select your OBS camera. Reload the tracker view if connected but frozen.','mirror','reconnect'];
      if(problem==='camera')return [s.name,'The tracker is receiving frames. Check rotation and framing privately. Reload only if the tracker view freezes.','mirror','reconnect'];
      if(problem==='face'&&s.phone){
        if(s.p.faceDetail==='scores'&&s.p.canEnablePoints===true)return ['Face scores only',
          'Masks can move with scores. Enable the 478 face points for Face Cam and lip detail. Your phone saves this setting.','facePoints','mirror'];
        if(s.p.faceDetail==='scores')return ['Face scores only',
          'Masks can move with scores. Face Cam and fine lip detail need 478 points. Check RV Tracker and your framing.','setup','mirror'];
        if(s.p.faceDetail==='none')return ['No face in the phone frame',
          'Open Camera check. Turn the picture upright and bring your whole face into view.','mirror','setup'];
        if(s.p.faceDetail==='unknown')return ['Face detail unavailable',
          'Check the phone picture. If the feed is stuck, reload the tracker view.','mirror','reconnect'];
      }
      if(problem==='face'&&s.waitingFace)return faceDelay(s);
      if(problem==='face')return [s.face?'Face in view':'Move closer to the lens',
        s.native?'Compare the face and avatar. If a relaxed mouth looks open, rerun calibration facing forward.':'Check framing in the mirror. Calibrate with a relaxed mouth before trying facial gestures.',s.native?'express':'mirror','calibrate'];
      if(s.ack?.dance?.state==='playing')return ['Dance is controlling movement','Stop the dance to blend back to your tracked arms and legs.','danceStop','mirror'];
      if(problem==='arms')return [v.settings.mirror?'Mirrored direction':'Camera direction',
        'Raise your right hand in the private mirror. If it moves the wrong way, swap sides once. Recalibrate with both palms in frame if needed.','mirror','swap'];
      if(!s.native)return ['Select a 3D host','Choose Scientist or Melanie in Performance to use full body tracking.','perform','mirror'];
      if(['off','seated'].includes(s.mode))return [s.mode==='seated'?'Seated is selected':'Leg tracking is off',
        'Choose Auto or Standing in Setup, then step back into view. Keep both shoes visible.','position','mirror'];
      if(s.phone&&!s.b?.paired&&!s.b?.phonePose)return ['Waiting for phone video',
        'Full body needs a moving phone picture. Check it here, then reload the tracker view if it stays frozen.','mirror','reconnect'];
      return [s.legs?'Leg movement detected':'Keep both shoes in view',
        'Use portrait framing to fit your full body. Keep knees and feet clear of the desk. Stand still for a moment to find the floor.','mirror','position'];
    }
    // Only the operator sees these labels. A phone packet can arrive
    // with no face and a running pose worker can still be missing feet.
    function phoneReadout(s){
      if (!s.fresh || !s.phone) return '';
      const {p,b}=s;
      const version=typeof p.app==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(p.app)?p.app:'RV Tracker';
      const face=p.faceDetail==='points'?'478 points':p.faceDetail==='scores'?'Scores only':
        p.faceDetail==='none'?'No face':'Detail unknown';
      const pose=['off','seated'].includes(s.mode)?'':b?.paired?'PC pose selected':
        b?.phonePose?'Phone video':'Waiting for pose';
      return [version,face,pose].filter(Boolean).join(' · ');
    }
    function repairView(s){
      const {p,b,phone,fresh,fps}=s;
      const hz=x=>fresh&&x>0?Math.round(x)+' Hz':'—';
      out('signal',s.source);out('faceFps',hz(phone?p.faceFps:s.s?.faceFps));
      const count=phone&&!b?.paired?p.handCount:null;
      out('handFps',fresh&&[0,1,2].includes(count)?(count+' seen'):hz(phone&&!b?.paired?p.handFps:s.s?.bodyFps));
      out('poses',s.mode==='off'?'Off':s.mode==='seated'?'Seated':hz(b?.phonePose?b.poseFps:b?.active?s.s?.bodyFps:0));
      const latency=phone?p.latencyMs:s.s?.delay?.med;
      out('delay',fresh&&latency>0?Math.round(latency)+' ms':'—');
      out('render',fps?fps+' FPS':'—');
      if(problem==='guests')out('status','Guest list · verify visibility on the picture');
      else out('status',fresh?phoneReadout(s)||$('shTrk2')?.textContent||s.name:'Waiting for camera');
      all('.mx-problems button').forEach(b=>select(b,b.dataset.care==='problem-'+problem));
      const detail=advice(s);
      const moves=q('.mx-moves'),graph=q('.mx-trace'),card=q('.mx-advice');
      if(moves) moves.hidden=problem!=='magic';
      if(graph) graph.hidden=problem==='magic';
      if(card)card.dataset.moves=String(problem==='magic');
      out('indicator',({camera:'Input',arms:'Hands',magic:'Gestures & powers',legs:'Posture',face:'Tracking',speed:'Performance',output:'OBS',guests:'Mochi guests',sound:'Desktop audio'})[problem]);
      out('diagnosis',detail[0]);out('advice',detail[1]);
      repair=detail.slice(2);
      const safe=$('shSafe')?.classList.contains('on'),auto=$('shAuto')?.getAttribute('aria-checked')==='true';
      for(const [n,key] of ['first','second'].entries()){
        const b=button(key),act=repair[n];
        b.hidden=!act;
        b.dataset.restorePicture=act==='restorePicture'||act==='restartPicture'?'yes':'no';
        b.dataset.restartPicture=act==='restartPicture'?'yes':'no';
        b.dataset.facePoints=act==='facePoints'?'yes':'no';
        const requested=act==='facePoints'&&Number(b.dataset.faceRequest)>0&&Date.now()-Number(b.dataset.faceRequest)<5000;
        if(requested)out('advice',b.dataset.pointReply==='missed'
          ?'No change confirmed. Check USB, keep your face in view and try again.'
          :'Watching for 478 points in Signal check. Keep your face in view.');
        b.disabled=requested||act==='phoneRetry'&&usb.busy()||act==='obs'&&!original('rvObsLink')||act==='reconnect'&&performance.now()<waitUntil;
        if(b.disabled)b.dataset.why=requested?'Watching for the face points now. It takes five seconds.':act==='phoneRetry'?'Checking the phone now. One moment.':
          act==='reconnect'?'Reconnecting now. One moment.':$('rvObsNote')?.textContent.trim()||'The show has not reached OBS yet. Open OBS and wait a moment.';
        else delete b.dataset.why;
        content(b.querySelector('span'),act==='safe'&&safe?'Restore look':act==='phoneRetry'&&b.disabled?'Checking…':act==='reconnect'&&b.disabled?'Reconnecting…':labels[act]||'');
      }
      select(button('safe'),safe);select(button('auto'),auto);
      content(button('safe').querySelector('span'),safe?'Restore look':'Lighter effects');
      out('safety',safe?'Lighter effects active. Your previous look is saved.':'If the picture is choppy for five seconds, effects get lighter by themselves.');
      const src=$('shMeter');
      if(src&&performance.now()-lastFrame>550){
        lastFrame=performance.now();
        const canvas=q('.mx-trace canvas'),context=canvas.getContext('2d');
        if(context&&src.width&&src.height)context.drawImage(src,0,0,canvas.width,canvas.height);
        out('low',fps?$('shPerfTag')?.textContent||'Target 30 FPS':'Waiting for frames');
      }
    }
    // SHOW 3.1 LAMP TRUTH (js/host28/calib-scan.js): the Legs lamp says in plain words why it is off, in the same words
    // on the monitor header lamp, the Body tracking tile and its dial. Runs after the desk wrote its own reading and
    // before the monitor lamps copy it. A reading only: no setting is changed here.
    let lampNow=null;
    function lamps(){
      const lib=w.RVCalibScan,dest=$('rdLegs');
      if(!lib||!dest)return null;
      const cell=dest.parentElement;
      // live-desk.js asks this with its own reading, so the words are written once instead of twice.
      if(!cell.__lamp)cell.__lamp=base=>{
        const a=v.settings,native=!a.mask&&({cat07:'07',hatter15:'15'})[a.character]||'';
        return lib.legsLamp({on:!!v.live.on,native,fullBody:!!native&&a['fullBody'+native]===true,posture:native?ui.posture(native):'',base});
      };
      const lamp=cell.__lamp(cell.__base||{signal:cell.dataset.signal||'',text:dest.textContent});
      content(dest,lamp.text);
      if(cell.dataset.signal!==lamp.signal)cell.dataset.signal=lamp.signal;
      if(cell.title!==lamp.title)cell.title=lamp.title;
      if(lamp.head)content($('rdPoseState'),lamp.head);
      for(const k of ['Face','Hands']){
        const other=$('rd'+k)?.parentElement;
        if(other&&!other.dataset.signal)other.dataset.signal='idle';
      }
      const el=root.querySelector('.mx-lamps [data-lamp=Legs]');
      if(el){
        if(el.getAttribute('role')!=='button'){el.setAttribute('role','button');el.tabIndex=0;}
        if(el.title!==lamp.title)el.title=lamp.title;
      }
      return lampNow=lamp;
    }
    // One click on the Legs lamp opens Setup at the body step. "Off · tap to turn on" also presses the existing Auto button.
    function lampClick(e){
      const hit=e.target.closest?.('.mx-lamps [data-lamp=Legs]');
      if(!hit||!root.contains(hit)||!e.isTrusted)return;
      if(e.type==='keydown'){
        if(e.code!=='Enter'&&e.code!=='Space')return;
        e.preventDefault();e.stopPropagation();
      }
      const lamp=lamps();
      root.querySelector('nav [data-do=setup]')?.click();
      if(lamp?.action==='on'){
        const auto=[...(rig?.querySelectorAll('#rdPostures button')||[])].find(b=>b.textContent.trim()==='Auto'&&!b.disabled);
        auto?.click();
        feedback?.(auto?'Full body on · Auto. Stand back until the camera sees your shoes.':'Choose Auto or Standing here to turn legs on.');
      }else if(lamp?.action==='why')feedback?.('Legs need a 3D host: Melanie (3D) or Scientist. Pick one in On stage › Hosts.');
      requestAnimationFrame(()=>{rig?.scrollIntoView({block:'center'});rig?.querySelector('#rdPostures button[aria-pressed=true]')?.focus({preventScroll:true});});
      paint();
    }
    root.addEventListener('click',lampClick);root.addEventListener('keydown',lampClick);
    function paint(){
      if(root.hidden)return;
      lamps();
      identity?.poll();
      if(panel.hidden)return;
      const s=readings();
      if(!s.fresh)usb.poll();
      if(page==='setup'){status(s);identity?.paint();}
      if(page==='repair')repairView(s);
      if(page==='settings'){
        out('current',s.native==='15'?'Scientist':s.native==='07'?'Melanie':v.settings.mask?(v.settings.camMode?'Face Cam':'Mask'):v.settings.character==='ryo'?'Ryo':'Melanie Classic');
        button('sign').disabled=!original('rvEditSign')||$('rvSignTools')?.hidden;
        button('wardrobe').disabled=!s.native;
        button('wardrobe').title=s.native?'Open avatar controls':'Select Scientist or Melanie in Performance';
        button('sign').title=button('sign').disabled?'The show sign is not available right now.':'';
        const note=(k,str)=>content(button(k).querySelector('small'),str);
        const vm=s.srv?.venueMusic;
        button('venueMeter').hidden=!vm;
        if(vm){
          const name={desktop:'Desktop',app:'App audio',off:'Off'}[vm.mode];
          const state={off:'Tap for Desktop',missing:'Source missing in OBS',paused:'Start a reactive scene',disconnected:'Open OBS',error:'OBS list failed. Cycle source to retry',
            waiting:'Waiting for OBS levels',quiet:'Silent',signal:vm.level+'% level'}[vm.status]||'Checking levels';
          note('venueMeter',name+' · '+state);
          button('venueMeter').title='Cycle OBS levels for this session: Desktop → App audio → Off. Desktop includes other PC sounds.';
        }
        note('sign',$('rvSignName')?.textContent||'Video, size and position');
        note('wardrobe',s.native?'Glasses, clothing and signature effects':'Choose Melanie or Scientist first');
        note('people',(ui.hostName?.()||'Host 1')+' is hosting · Each person has their own face scan');
        if(w.RVMyShow)note('myshow',({simple:'Simple show',standard:'Standard show',full:'Full show'})[w.RVMyShow.now()]||'Your own mix');
        note('theme',($('rvColors')?.querySelector('[data-face]')?.textContent||'Pick a theme')+' · Theme and show sign');
        const timer=$('rvStreamTimer')?.querySelector('[data-digit]')?.textContent;
        note('timer',timer?timer+' · Countdown and finish sound':'Countdown, placement and finish sound');
      }
    }
    function run(a,e){
      if(!a||!e.isTrusted)return;
      const tell=text=>feedback?.(text);
      if(a==='facePoints')return; // trusted preload handles this button
      if(a==='phoneRetry'){usb.retry(e);return;}
      if(a==='lean'){
        if(page!=='setup'||panel.hidden)return;
        const s=readings(),b=button('lean');
        paintLean(s);
        if(!b||b.disabled||b.hidden)return;
        if(!v.setLeanAssist(s.lean==='off'))tell('Lean assist did not update. Check your tracker in Troubleshoot.');
        paintLean(readings());
        return;
      }
      if(a==='venueMeter'){
        const srv=v.st.srv,vm=srv?.venueMusic;
        if(!vm||!srv.lookScope||button(a).disabled)return;
        const mode={desktop:'app',app:'off',off:'desktop'}[vm.mode];
        button(a).disabled=true;
        fetch('/api/vt/venue-meter',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({mode,lookScope:srv.lookScope})}).then(r=>{
            if(!r.ok)throw Error();
            tell({app:'Using OBS application audio levels.',off:'Venue music response off.',desktop:'Using OBS desktop audio levels.'}[mode]);
          }).catch(()=>tell('Music source unchanged. Check the connection.')).finally(()=>{button(a).disabled=false;});
        return;
      }
      if(a==='restartPicture'){tell('Check that the audience window returns, then verify motion in OBS.');return;}
      if(a==='restorePicture'){tell('Check the pop-out picture and OBS preview.');return;}
      if(a.startsWith('problem-')){
        guestRead=null;guestRefresh=0;++guestTicket;
        usb.hide();problem=a.slice(8);paint();return;
      }
      if(a==='theme'&&identity){identity.go();return;}
      if(routes[a]){
        advanced(routes[a],a==='sign'&&$('rvEditSign')?.getAttribute('aria-expanded')!=='true');return;
      }
      if(a==='advanced'){advanced();return;}
      if(a==='mirror'){
        const top=root.querySelector('[data-do=mirror]');
        if(top&&!top.disabled)top.click();
        else if(!w.RVHostCheck?.openMirror?.())tell('Camera check is unavailable. Finish the current calibration first.');
      }else if(a==='calibrate'){
        if(v.settings.mask&&v.settings.camMode&&v.settings.groupCam)tell('Group camera scans nobody, so there is nothing to calibrate.');
        else if(!ui.calibrate())tell('Close the rehearsal before calibration.');
      }else if(a==='express'){
        if(readings().native)expression.start();
        else if(!v.settings.mask){
          root.querySelector('nav [data-do=perform]')?.click();
          root.querySelector('[data-shelf=hosts]')?.click();
          root.querySelector('[data-bank=look]')?.click();
        }else tell('Face check compares you with a 3D host. Choose Melanie or Scientist first.');
      }
      else if(a==='resume'){if(window.RVDeskHold?.noCamera?.(v))root.querySelector('nav button[data-do="setup"]')?.click();else v.setOn(true);}
      else if(a==='bodyOff'){
        if(readings().mode!=='off'&&original('rvFullBody'))$('rvFullBody').click();
        else tell(readings().mode==='off'?'Body tracking is already off.':'Body tracking cannot be changed yet. Wait for your host to appear.');
      }
      else if(a==='obs'){
        const src=$('rvObsLink');
        if(src&&!src.hidden&&!src.disabled&&!$('rvObsGo')?.hidden)src.onclick?.(e);
        else tell($('rvObsNote')?.textContent.trim()||'The show has not reached OBS yet. Open OBS and wait a moment.');
      }else if(a==='swap'){
        v.setMirror(!v.settings.mirror);
        tell(v.settings.mirror?'Mirror on. Your right moves screen right.':'Camera view. Your right moves screen left.');
      }else if(a==='danceStop'){
        const stop=root.querySelector('[data-do=dance-stop]');
        if(stop&&!stop.disabled)stop.click();else tell('No dance is running.');
      }
      else if(a==='microphone')$('rdVoiceSlot')?.scrollIntoView({block:'center'});
      else if(a==='ownCamera'||a==='people'||a==='myshow'){
        root.querySelector('nav [data-do=setup]')?.click();
        const box=$(a==='people'?'rdPeople':a==='myshow'?'rdMyShow':'rdCameraSlot'),key=()=>a==='people'?box?.querySelector('[aria-pressed=true]'):a==='myshow'?box?.querySelector('[aria-pressed=true]')||box?.querySelector('button'):box?.querySelector('#rdCamUse:not([hidden])')||box?.querySelector('#rdCamList');
        requestAnimationFrame(()=>{if(!box)return;box.scrollIntoView({block:'nearest'});key()?.focus({preventScroll:true});box.classList.add('rd-found');setTimeout(()=>box.classList.remove('rd-found'),4000);});
      }
      else if(a==='position'){
        root.querySelector('nav [data-do=setup]')?.click();
        requestAnimationFrame(()=>{rig?.scrollIntoView({block:'center'});rig?.querySelector('#rdPostures button[aria-pressed=true]')?.focus({preventScroll:true});});
      }else if(['setup','repair','perform'].includes(a))root.querySelector('nav [data-do="'+a+'"]')?.click();
      else{
        const id=({safe:'shSafe',auto:'shAuto',reconnect:'shReconnect',log:'rvExport'})[a];
        if(!id)return;
        if(!original(id)){tell('That is not ready yet. Wait a moment, then press it again.');return;}
        if(a==='reconnect')waitUntil=performance.now()+3900;
        $(id).click();
        if(a==='log'||a==='reconnect')tell($('shSay')?.textContent||'Check show status.');
      }
      paint();
    }
    panel.addEventListener('click',e=>{
      const b=e.target.closest('button[data-care]');
      if(!b||b.disabled||panel.hidden||!panel.contains(b))return;
      const key=b.dataset.care;
      run(key==='next'?decision:key==='first'?repair?.[0]:key==='second'?repair?.[1]:key,e);
    });
    // A focused control owns Space here. Do not toggle the portrait while operating a button.
    for(const k of ['keydown','keyup'])panel.addEventListener(k,e=>{
      if(e.code==='Space'&&e.target.closest('button,input,select,summary'))e.stopPropagation();
    });
    // Read-only summary for the Show 3.1 setup reminder: the same readings and the same "next step" this tab shows.
    function pending(){
      const s=readings(),step=next(s);
      return {done:step[2]==='perform',next:step[0],camera:!!s.fresh,calibrated:!!s.calibrated,portrait:!!(s.live&&s.ready),look:identity?.todo()===true};
    }
    // Navigation is separate from trusted control actions. Do not
    // manufacture a click on a button that can reconnect a real device.
    function openOutput(){
      if(page!=='repair'||panel.hidden)return;
      problem='output';panel.scrollTop=0;paint();
    }
    function openGestures(){
      if(page!=='repair'||panel.hidden)return;
      problem='magic';panel.scrollTop=0;paint();
      button('problem-magic')?.focus({preventScroll:true});
    }
    return {show,paint,pending,openOutput,openGestures,offerIdentity:(first,guide)=>identity?.request(first,guide),openTheme:()=>identity?.go()};
  }
  w.RVDeskCare=Object.freeze({mount});
})(window);
