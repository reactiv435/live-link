(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  function text(id,s){const el=$(id);if(el.textContent!==s)el.textContent=s;}
  function meter(id,s,tone){text(id,s);$(id).dataset.tone=tone;}
  // Original signal artwork. Draw once, independent of audio, hardware and user data.
  function spectrum(canvas){
    const c=canvas.getContext('2d');if(!c)return;
    const W=canvas.width,H=canvas.height;
    c.save();c.scale(W/500,H/256);
    const glow=c.createRadialGradient(398,137,1,398,137,188);
    glow.addColorStop(0,'#b0092f66');glow.addColorStop(.67,'#90052130');glow.addColorStop(1,'#72051f00');
    c.fillStyle=glow;c.fillRect(0,0,500,256);
    c.translate(419,128);c.rotate(-.43);
    for(let j=0;j<5;j++){
      c.beginPath();c.arc(0,0,75+j*18,0,Math.PI*2);c.strokeStyle=j===2?'#fc314e50':'#fec8cf13';c.lineWidth=1;c.stroke();
    }
    for(let i=0;i<230;i++){
      const a=i*Math.PI*2/230;
      const t=.48+.22*Math.sin(a*8)+.12*Math.cos(a*23)+.16*Math.sin(a*39);
      const amp=Math.pow(Math.max(.07,t),1.7)*78;
      const x=Math.cos(a),y=Math.sin(a),r=86-(amp*.4);
      c.beginPath();c.moveTo(x*r,y*r);c.lineTo(x*(90+amp),y*(90+amp));
      c.strokeStyle=i%8===0?'#ffafaf':i%4===0?'#f85b72':'#ff153e';c.lineWidth=1.55;c.stroke();
      c.fillStyle='#f2365599';c.fillRect(x*159,y*159,1.6,1.6);
    }
    c.shadowColor='#f40a2f';c.shadowBlur=12;
    for(let i=0;i<3;i++){
      c.beginPath();c.ellipse(0,0,59,20,i*Math.PI/3,0,2*Math.PI);c.lineWidth=2;c.strokeStyle='#fb6676';c.stroke();
    }
    const ball=c.createRadialGradient(-6,-6,1,0,0,17);
    ball.addColorStop(0,'#fffdf5');ball.addColorStop(.35,'#ff7b87');ball.addColorStop(.7,'#fa1036');ball.addColorStop(1,'#880928');
    c.fillStyle=ball;c.beginPath();c.arc(0,0,17,0,Math.PI*2);c.fill();c.restore();
  }
  function mount(api){
    const model=root.RVSetup;
    const clone=document.querySelector('.brand .mark').cloneNode(true);
    clone.querySelector('defs')?.remove();
    $('setup-mark').appendChild(clone);
    spectrum($('setup-spectrum'));
    let session={},active=false,busy=false,currentKey='',lastState='',lastFocus=null,launchPending=false;
    // A different verified host on the same computer starts with a private
    // check. Persist only the preference and the confirmed OBS fingerprint.
    const account=v=>String(v.current?.tiktokUsername||'').trim().replace(/^@/,'').toLowerCase();
    const prefKey=()=>'rv28.restore-obs.'+encodeURIComponent(session.owner);
    function loadPreference(v){
      const owner=account(v);
      if(session.owner!==owner)session={owner};
      confirmRestore=true;session.saved='';
      if(!owner||v.current?.dryRun||v.current?.private29)return;
      try{
        const value=root.localStorage.getItem(prefKey())||'';
        confirmRestore=!value.startsWith('off');
        const fingerprint=value.replace(/^off:/,'');
        if(/^[0-9a-f]{64}$/.test(fingerprint))session.saved=fingerprint;
      }catch{}
    }
    function remember(on){
      const v=api.state(),a=v.vt;
      if(v.current?.dryRun||v.current?.private29||!session.owner||session.owner!==account(v))return;
      const signature=a?.delivery?.signature||'';
      const checked=!!(signature&&a?.delivery?.pictureReady&&a.fitted&&a.tracking&&
        (session.sound||session.saved===signature));
      if(on&&!checked)return;
      try{
        const approved=checked?signature:session.saved;
        root.localStorage.setItem(prefKey(),on?approved:'off:'+approved);
        session.saved=approved;
      }catch{}
    }
    let pendingAt=0,returnRequested=false,prepared=false,confirmRestore=true,timeout=0;
    function endLaunch(){launchPending=false;root.clearTimeout(timeout);timeout=0;}
    function autoCheck(v,m,a){
      if(!returnRequested||busy||launchPending||m.live||v.current?.dryRun||v.current?.paused||v.site?.state==='problem'||v.show?.recording?.recording)return;
      if(!session.owner||session.owner!==account(v)||a.stage==='back'){returnRequested=false;return;}
      if(m.next&&/^(account|link|pause|lost|update)/.test(m.next.key))return;
      if(!a.open){
        if(prepared||v.cap?.vt===false)return;
        prepared=true;void act('returning');return;
      }
      if(!prepared||a.stage==='launched'||!a.restoredFit||!a.delivery?.idle||!a.delivery?.sceneReady||!m.ready||!m.reused||!m.fit)return;
      returnRequested=false;
      void act('restore');
    }
    function fold(id,btn,open){
      $(id).hidden=!open;$(btn).setAttribute('aria-expanded',String(open));
      if(id==='guide-steps')text(btn,open?'Hide checks':'See all checks');
    }
    function reveal(id){
      requestAnimationFrame(()=>{if(active&&!$(id).hidden)$(id).scrollIntoView({block:'nearest'});});
    }
    function render(){
      if(!active)return;
      const v=api.state(),a=v.vt||{},f=v.phone||{};
      const private29=v.current?.private29===true;
      if(session.owner!==account(v)){
        returnRequested=false;endLaunch();loadPreference(v);
      }
      const source=a.delivery?.signature||'';
      if(!a.open||session.source!==source){session.source=source;session.sound=false;}
      session.known=!!(confirmRestore&&source&&session.saved===source);
      const m=model.plan(v,session);
      if(!m.connected)session.sound=false;
      if(!f.on||!f.stats||!model.powerNote(f.stats))session.power=null;
      if(launchPending&&a.stage==='launched'&&a.active&&a.delivery?.pictureReady){
        endLaunch();remember(confirmRestore);
        if(a.delivery.virtual===true){api.close();return;}
      }
      const timedOut=launchPending&&Date.now()-pendingAt>=15000;
      if(timedOut)endLaunch();
      const sending=!private29&&a.active&&a.delivery?.pictureReady&&a.delivery?.idle&&a.delivery?.virtual===false;
      const n=private29 ? (m.next||{key:'private',title:'You’re ready.',text:'Inspire the future of creation. Get your vibe on!',
        label:a.stage==='launched'?'Show controls':'Open Show',action:'launch'}) : launchPending?
        {key:'handoff',title:'Restoring your show',text:'We’re checking that your show picture appears in OBS. Leave Virtual Camera off for now.',label:'Waiting for OBS…'}:
        m.next||(sending?
        {key:'send',title:'Start Virtual Camera in OBS',text:'Your show is in OBS. Check your voice and music meters, then press Start Virtual Camera. In TikTok, choose OBS Virtual Camera.',label:'Show controls',action:'launch'}:
        a.active&&!a.delivery?.pictureReady?
        {key:'waiting',title:'Check the OBS picture',text:'Wait for the show to appear in your OBS scene before starting Virtual Camera.',label:'Show controls',action:'launch'}:
        {key:'ready',title:'You’re ready.',text:'Inspire the future of creation. Get your vibe on!',label:a.stage==='launched'?'Show controls':m.reused?'Restore my show':'Use this setup',action:'launch'});
      if(currentKey!==n.key){
        currentKey=n.key;$('setup-error').hidden=true;
        if($('guide-steps').hidden&&$('setup-help').hidden)$('guide').scrollTop=0;
      }
      if(timedOut){text('setup-error','The OBS picture hasn’t come through. Check the private camera window and your scene.');$('setup-error').hidden=false;}
      $('guide').dataset.ready=String(m.ready&&!launchPending);
      $('guide').dataset.step=n.key;
      const show31=v.current?.show31===true;
      text('guide-title',v.current?.hardware31?'Phone and OBS check':show31?'Show 3.1 setup':private29?'Private fitting':m.reused?'Welcome back':'Show check');
      if(private29)text('setup-kicker',v.current?.hardware31?'PRIVATE · RECORDING OFF':show31?'SHOW 3.1':'PRIVATE 2.9');
      $('guide').dataset.saved=String(!!m.reused);
      text('setup-label',n.key==='send'?'Last step':launchPending?'OBS handoff':m.ready&&n.key!=='waiting'?'Checks passed':'Up next');
      text('setup-fix',n.title);text('setup-how',n.text||'');
      text('guide-btn',busy?'Checking…':n.label||'Check again');
      $('guide-btn').disabled=busy||launchPending;
      text('setup-tally',m.count+' of '+m.rows.length+' checks');
      const linkGood=v.current?.phase==='ready'&&!v.paused&&!v.current?.lost&&m.rows.find(x=>x.key==='link')?.ok;
      meter('meter-link',!linkGood?v.paused?'Paused':'Check link':m.live?'LIVE':'Linked',linkGood?'ok':'err');
      if(private29)meter('meter-obs',m.obs?'Found':'Optional',m.obs?'ok':'wait');
      else meter('meter-obs',sending?'In OBS':a.delivery?.waiting?'Checking':m.obs?'Connected':a.open&&a.tone==='fix'?'Check OBS':'Waiting',a.delivery?.waiting?'wait':m.obs?'ok':a.open&&a.tone==='fix'?'err':'wait');
      meter('meter-rec',m.rec.short,m.rec.name==='saving'?'rec':m.rec.ok?'ok':m.rec.name==='waiting'?'wait':'err');
      text('setup-note',private29?(v.current?.hardware31||v.current?.preview31?'Private check. Keep all OBS outputs off, including Virtual Camera.'+(v.current?.hardware31?' TikTok, your website and recording are off here on purpose. In the start file with website, LIVE Link looks for your TikTok LIVE by itself.':''):'Use Connect OBS in Show to link the portrait. Check it in OBS, then press Start Virtual Camera yourself.'):m.rec.name==='saving'?'Your LIVE video is being saved.':m.rec.name==='armed'?'Recording starts when TikTok connects to your LIVE.':m.live?'Check the recorder in LIVE Link.':'You decide when to go LIVE.');
      const key=JSON.stringify(m.rows.map(x=>[x.key,x.ok,x.title,x.text]));
      if(key!==lastState){
        lastState=key;
        const bars=[],list=[];
        for(const x of m.rows){
          const bar=document.createElement('i'),row=document.createElement('li'),symbol=document.createElement('span');
          row.dataset.tone=bar.dataset.tone=x.ok?'ok':x===m.next?'current':'wait';
          symbol.textContent=x.ok?'✓':x===m.next?'→':'·';const done={account0:'Computer linked',account1:'TikTok verified',account2:'Signed in to TikTok',link:'Audience activity linked',obs:'OBS connected',camera:'Camera detected',fit:'Face & hands calibrated',sound:m.reused?'Saved sound check · watch OBS meters':'Picture & sound confirmed',clips:'Manual clip markers',power:'Phone power checked'};
          if(private29)Object.assign(done,{link:'Host account verified',board:'Private controls open',camera:a.delivery?.phoneOnly?'Phone tracking connected':'OBS camera found',picture:'Portrait open'});
          row.append(symbol,document.createTextNode(x.ok&&done[x.key]||x.title));
          if(x===m.next)row.setAttribute('aria-current','step');
          bars.push(bar);list.push(row);
        }
        $('setup-bars').replaceChildren(...bars);$('guide-steps').replaceChildren(...list);
      }
      $('setup-redo').hidden=launchPending||!m.connected||n.action==='fit';
      $('setup-phone').hidden=!v.cap?.phone||!f.show;
      if($('setup-phone').hidden)fold('setup-help','setup-phone',false);
      text('setup-phone',m.usePhone?'Phone details':m.trackingOnly?'Add phone tracking':'Using RV Tracker?');
      const p=f.stats || {};
      const info=[p.battery!=null?p.battery+'%':'',p.power,p.tempC!=null?Math.round(p.tempC)+' °C':'',p.profile,p.stale?'Readings stopped':''].filter(Boolean).join(' · ');
      const pairing=m.trackingOnly?(p.face>0?'RV Tracker follows your face. The selected OBS camera can track your body on supported avatars.':'For phone face tracking, connect RV Tracker by USB. Keep the current OBS camera selected.'):'';
      if(private29){
        const help=$('setup-help'),title=help.querySelector?.('b'),steps=help.querySelectorAll?.('ol li');
        const label=p.trackerVersion?'RV Tracker '+p.trackerVersion:'RV Tracker on Android';
        if(title&&title.textContent!==label)title.textContent=label;
        if(steps?.length>=3&&!help.dataset.privateTracker){
          steps[0].textContent='For video standby, use the separate RV Tracker 2.9 app. Tap Stop in the regular tracker first.';
          steps[2].textContent='Connect a USB data cable and open just one tracker. Approve only your own computer.';
          help.dataset.privateTracker='1';
        }
        // A face packet can contain zero detections. Only the camera check
        // knows which tracker is actually following the host.
        const hint=!f.on?'Connect a USB data cable and open RV Tracker.':
          !f.stats?f.text||'Waiting for RV Tracker.':
          p.face>0?'Phone connected. The camera check shows whether it can see your face.':
          'Keep RV Tracker open and look at the phone.';
        text('setup-phone-info',[hint,info,f.notice].filter(Boolean).join('  '));
      }else text('setup-phone-info',!m.trackingOnly&&session.copied&&f.obs?.url===session.copied?'Address copied. In OBS, add a Browser source named Phone Camera. Paste the address and set it to 1080 × 1920.':[pairing,info,f.notice||f.text].filter(Boolean).join('  '));
      text('setup-start',!f.on?'Start Phone Link':private29||m.trackingOnly?'Check again':!f.obs?.url?'Check OBS':'Copy camera address');
      $('setup-start').disabled=busy||launchPending;
      $('setup-remember').disabled=busy||launchPending;
      $('setup-remember').hidden=private29||!session.owner||!!v.current?.dryRun;
      text('setup-remember',confirmRestore?'Restore on open · On':'Restore on open · Off');
      $('setup-remember').setAttribute('aria-pressed',String(confirmRestore));
      if(!busy&&returnRequested)queueMicrotask(()=>{ if(active&&returnRequested){const s=api.state();autoCheck(s,model.plan(s,session),s.vt||{})} });
    }
    async function act(action){
      if(busy||launchPending||!active)return;
      if(action==='phone')session.phone=true;
      if(['fit','setup','launch','board'].includes(action))returnRequested=false;
      if(action==='power'){session.power=model.powerNote(api.state().phone?.stats);render();return;}
      if(action==='sound'||action==='manualClips'){session[action]=true;render();return;}
      $('setup-error').hidden=true;busy=true;render();
      try{
        const result=await api.act(action);
        if(action==='copy'){
          if(result===false)throw Error();
          session.copied=api.state().phone?.obs?.url;fold('setup-help','setup-phone',true);reveal('setup-help');
        }
        if(action==='launch'||action==='restore'){
          if(!result?.open||!result.fitted||!result.tracking)throw Error();
          if(!active)return;
          if(api.state().current?.private29){
            if(!result.delivery?.privatePreview||!result.delivery?.sceneReady||!result.picture)throw Error();
            api.close();return;
          }
          if(result.stage==='launched'&&result.active){api.close();return;}
          launchPending=true;pendingAt=Date.now();
          root.clearTimeout(timeout);timeout=root.setTimeout(render,15050);
        }
      }catch{
        text('setup-error','That check didn’t finish. Check the connection and try again.');$('setup-error').hidden=false;
      }finally{busy=false;render();}
    }
    $('setup-remember').onclick=()=>{
      confirmRestore=!confirmRestore;
      if(!confirmRestore){returnRequested=false;session.known=false;remember(false);}
      else if(api.state().vt?.active)remember(true);
      render();
    };
    $('setup-start').onclick=()=>{const v=api.state(),f=v.phone;act(!f?.on?'phone':v.current?.private29||model.plan(v,session).trackingOnly?'refresh':f.obs?.url?'copy':'setup');};
    $('guide-btn').onclick=()=>act(model.plan(api.state(),session).next?.action||'launch');
    $('setup-redo').onclick=()=>act('fit');
    $('guide-close').onclick=api.close;
    for(const [id,btn] of [['setup-help','setup-phone'],['guide-steps','setup-expand']]){
      $(btn).onclick=()=>{const show=$(id).hidden;fold(id,btn,show);if(show)reveal(id);else $('guide').scrollTop=0;};
    }
    $('guide').addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.stopPropagation();api.close();}
      if(e.key==='Tab'){
        const buttons=[...$('guide').querySelectorAll('button')].filter(b=>!b.disabled&&b.getClientRects().length);
        const el=e.shiftKey?buttons[0]:buttons.at(-1);
        if(document.activeElement===el){e.preventDefault();(e.shiftKey?buttons.at(-1):buttons[0]).focus();}
      }
    });
    return {
      render,
      reset(){session={};lastState='';currentKey='';returnRequested=false;endLaunch();},
      open(auto=false){
        if(!active)lastFocus=document.activeElement;
        active=true;endLaunch();
        prepared=false;loadPreference(api.state());
        returnRequested=auto&&confirmRestore&&!!session.saved;
        fold('setup-help','setup-phone',false);fold('guide-steps','setup-expand',false);
        render();$('guide').scrollTop=0;$('guide-title').focus({preventScroll:true});
      },
      close(){active=false;returnRequested=false;endLaunch();lastFocus?.focus?.();}
    };
  }
  root.RVSetupView={mount};
})(globalThis);
