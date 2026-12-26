// A monitor on the host deck only. Reuse the existing low-rate preview.
// No camera access, capture requests, settings writes or new socket messages.
(function(root){
  'use strict';
  if(!root.document)return;
  const $=id=>document.getElementById(id);
  let dialog,tick=0,touch=0,last=null;
  const guides=`
<svg viewBox="0 0 360 640" aria-hidden="true" id="rvSimUI">
 <defs>
  <linearGradient id="rvTopShade" x2="0" y2="1"><stop stop-color="#120c0c" stop-opacity=".76"/><stop offset="1" stop-color="#120c0c" stop-opacity=".57"/></linearGradient>
  <linearGradient id="rvLowShade" x2="0" y2="1"><stop stop-color="#120b0b" stop-opacity=".06"/><stop offset="1" stop-color="#120b0b" stop-opacity=".85"/></linearGradient>
  <g id="rvSimLine"><circle cx="0" cy="0" r="12" fill="#cfb9a9" fill-opacity=".65"/><rect x="20" y="-10" width="47" height="6" rx="3" fill="#ead4c2" fill-opacity=".75"/><rect x="20" y="3" width="132" height="8" rx="4" fill="#fff" fill-opacity=".85"/></g>
 </defs>
 <path d="M0 0H360V83H0Z" fill="url(#rvTopShade)"/>
 <rect x="10" y="10" width="179" height="38" rx="19" fill="#1e1213" fill-opacity=".85"/>
 <circle cx="30" cy="29" r="16" fill="#9b1024" stroke="#f99382"/>
 <text x="30" y="33" text-anchor="middle" font-size="12">RV</text><text x="52" y="33" font-size="13">ReactivVibeAI</text>
 <rect x="149" y="17" width="32" height="24" rx="12" fill="#f4334b"/><text x="165" y="35" font-size="20" text-anchor="middle">+</text>
 <g fill="#eac9ad" fill-opacity=".65"><circle cx="261" cy="29" r="12"/><circle cx="281" cy="29" r="12"/><circle cx="301" cy="29" r="12"/></g>
 <path d="M332 22l14 14m-14 0 14-14" stroke="white" stroke-width="2"/>
 <rect x="10" y="54" width="98" height="21" rx="10" fill="#170c0b" fill-opacity=".85"/><text x="22" y="69" font-size="12">LIVE goal</text>
 <rect x="115" y="54" width="69" height="21" rx="10" fill="#513327" fill-opacity=".85"/>
 <path d="M0 396H360V640H0Z" fill="url(#rvLowShade)"/>
 <rect x="9" y="345" width="145" height="41" rx="20" fill="#1a0e0b" fill-opacity=".82" stroke="#f0c38e" stroke-opacity=".55"/>
 <circle cx="30" cy="365" r="15" fill="#c53e35"/><path d="M30 373Q13 358 25 358Q29 358 30 362Q31 358 35 358Q47 358 30 373" fill="white"/>
 <text x="53" y="370" font-size="13">Gift alert</text>
 <use href="#rvSimLine" x="22" y="422" opacity=".45"/><use href="#rvSimLine" x="22" y="459" opacity=".6"/>
 <use href="#rvSimLine" x="22" y="496" opacity=".75"/><use href="#rvSimLine" x="22" y="533"/><use href="#rvSimLine" x="22" y="570"/>
 <path d="M332 423Q305 401 324 401Q330 401 332 406Q341 395 346 406Q348 410 332 423M323 470Q303 453 318 453Q322 453 323 457Q333 449 333 458Q333 461 323 470M335 526Q308 504 327 504Q333 504 335 509Q344 498 349 509Q351 513 335 526" fill="#ff485e" opacity=".87"/>
 <rect x="9" y="596" width="183" height="34" rx="17" fill="#2d2020"/><text x="25" y="618" fill-opacity=".8" font-size="13">Add comment…</text>
 <g fill="#ede0d5" fill-opacity=".57"><circle cx="217" cy="613" r="16"/><circle cx="256" cy="613" r="16"/><circle cx="295" cy="613" r="16"/><circle cx="334" cy="613" r="16"/></g>
 <g id="rvSimBrackets" stroke="#ffcd84" stroke-width="1.4" fill="none"/>
</svg>`;
  const keys=['sign','overlay'];
  let active='sign',draft=null,base=null;
  function buildPlacement(){
    const card=root.VTSignCard?.placement;if(!card)return;
    const cv=$('rvLayerEdit');
    card.dragOn(cv,()=>draft||card.current(),()=>[active,active==='sign'?'overlay':'sign'],move);
    for(const key of keys)$('rvPick'+key).onclick=()=>{active=key;paintPlacement();cv.focus({preventScroll:true});};
    $('rvArrange').onclick=()=>startPlacement();
    $('rvFitOne').onclick=()=>move(active,card.fitLayer(active,draft));
    $('rvArrangeCancel').onclick=()=>stopPlacement();
    $('rvArrangeApply').onclick=()=>{
      if(!draft)return;
      const changes={};
      for(const key of keys){
        const patch={};
        for(const k of ['frame','x','y','h']){
          if(draft[key][k]!==base[key][k])patch[k]=draft[key][k];
        }
        if(Object.keys(patch).length)changes[key]=patch;
      }
      if(!card.apply(changes,base)){
        $('rvPositionRisk').textContent='The layer changed in another window. Cancel and open it again.';
        return;
      }
      stopPlacement();
    };
  }
  function move(key,patch){
    if(!draft)return;
    active=key;
    Object.assign(draft[key],patch);paintPlacement();
  }
  function startPlacement(key){
    const card=root.VTSignCard?.placement;if(!card?.available())return;
    const read=()=>{const s=card.current();return {sign:{...s.sign},overlay:{...s.overlay}};};
    base=read();draft=read();
    active=keys.includes(key)&&card.configured(key,draft)?key:card.configured('sign',draft)?'sign':'overlay';
    $('rvControlView').hidden=true;$('rvPlacement').hidden=false;
    $('rvSimUI').style.display='block';
    $('rvLayerEdit').style.pointerEvents='auto';
    $('rvLayerEdit').tabIndex=0;
    $('rvLayerEdit').focus({preventScroll:true});card.touch();paintPlacement();
  }
  function stopPlacement(){
    draft=base=null;
    $('rvControlView').hidden=false;$('rvPlacement').hidden=true;
    $('rvShotTitle').textContent='TikTok view';
    $('rvLayerEdit').style.pointerEvents='none';
    $('rvLayerEdit').tabIndex=-1;
    $('rvSimUI').style.display=$('rvSimOn').getAttribute('aria-pressed')==='true'?'block':'none';
    paintPlacement();
    if(dialog?.open)$('rvSimClose').focus({preventScroll:true});
  }
  function paintPlacement(){
    const card=root.VTSignCard?.placement,cv=$('rvLayerEdit'),ready=card?.available();
    $('rvArrange').hidden=!ready;
    const placed=ready?keys.filter(k=>card.configured(k,card.current())):[];
    const web=placed.includes('overlay'),both=placed.length===2;
    const title=both?'Arrange both':web?'Place overlay':'Place sign';
    $('rvPageHint').hidden=!web;
    cv.hidden=!ready;
    if(draft&&!placed.includes(active)){stopPlacement();return;}
    if(!ready)return;
    if($('rvArrange').textContent!==title)$('rvArrange').textContent=title;
    const s=draft||card.current();
    if(draft){
      if($('rvShotTitle').textContent!==title)$('rvShotTitle').textContent=title;
      $('rvLayerPicker').hidden=!both;
      $('rvLayerPageNote').hidden=!web;
    }
    if(draft)for(const key of keys){
      const b=$('rvPick'+key);b.disabled=!card.configured(key,draft);
      b.setAttribute('aria-pressed',String(key===active));
    }
    card.drawStage(cv,draft?active:'',s,true);
    if(!draft)return;
    const info=card.placeInfo(active,s),r=info.r,el=$('rvPositionRisk');
    const pos='X  '+r.x+'     Y  '+r.y+'    ·    '+r.w+' × '+r.h;
    if($('rvPosition').textContent!==pos)$('rvPosition').textContent=pos;
    const other=active==='sign'?'overlay':'sign';
    const another=card.enabled(other,s)&&card.placeInfo(other,s).alert;
    const note=info.alert?info.description:another?'Selected layer fits. Check the '+(other==='sign'?'show sign.':'live overlay.'):info.description;
    if(el.textContent!==note)el.textContent=note;
    el.dataset.warn=String(info.alert||!!another);
  }
  function build(){
    const d=document.createElement('dialog');d.id='rvMonitor';d.setAttribute('aria-labelledby','rvShotTitle');
    d.innerHTML=`<div class="rm-shell">
      <div class="rm-portrait">
        <div id="rvSimScreen"><img id="rvSimFrame" alt="Your avatar source" hidden>
          <div id="rvSimWait" role="status"></div>
          <canvas id="rvLayerEdit" width="540" height="960" hidden tabindex="-1" aria-label="Drag to place. Arrow keys move one pixel, Shift moves ten."></canvas>${guides}
        </div>
      </div>
      <div class="rm-body">
        <div class="rm-kicker"><i></i> HOST MONITOR</div>
        <h2 id="rvShotTitle">TikTok view</h2>
        <div id="rvSimState" role="status"></div>
        <div id="rvControlView">
        <div class="rm-mode" role="group"  aria-label="Preview type">
         <button id="rvSimOn" aria-pressed="true">With guides</button>
         <button id="rvSimOff" aria-pressed="false">Clean feed</button>
        </div>
        <div class="rm-check"><strong>Check the name and eyes</strong>
          <p>Keep names inside the gold corners. Leave room for gift alerts below the face and reactions on the right.</p></div>
        <button id="rvArrange" hidden>Arrange both</button>
        <div class="rm-note"><b>Only you see these guides.</b> The layout is an estimate. Check the crop and camera layers in OBS.<span id="rvPageHint" hidden> The web overlay is shown as a guide.</span></div>
        <button id="rvSimClose" autofocus>Back to Show <span aria-hidden="true">↵</span></button>
        </div>
        <div id="rvPlacement" hidden>
          <div class="rm-mode" id="rvLayerPicker" role="group" aria-label="Layer to move">
            <button id="rvPicksign">Show sign</button><button id="rvPickoverlay">Live overlay</button>
          </div>
          <p>Drag to place. Use the arrows for fine moves. Hold Shift to move ten pixels.</p>
          <div id="rvPosition"></div>
          <div class="rv-risk" id="rvPositionRisk" role="status"></div>
          <button id="rvFitOne">Fit to TikTok</button>
          <div class="rm-note"><b>Private until you apply.</b><span id="rvLayerPageNote"> The box marks the web overlay’s position. Check the page in OBS.</span></div>
          <div class="rm-actions"><button id="rvArrangeCancel">Cancel</button><button id="rvArrangeApply">Apply to Show</button></div>
        </div>
      </div></div>`;
    document.body.appendChild(d);buildPlacement();
    const l=root.RV27Review.LIVE;
    const q=$('rvSimBrackets');
    for(const [x,h] of [[l.left,1],[l.right,-1]])for(const [y,v] of [[l.top,1],[l.bottom,-1]]){
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d','M'+(x/2+h*12)+' '+y/2+'h'+(-h*12)+'v'+v*12);q.appendChild(path);
    }
    function compare(on){
      $('rvSimUI').style.display=on?'block':'none';
      $('rvSimOn').setAttribute('aria-pressed',String(on));
      $('rvSimOff').setAttribute('aria-pressed',String(!on));
    }
    $('rvSimOn').onclick=()=>compare(true);$('rvSimOff').onclick=()=>compare(false);
    $('rvSimClose').onclick=()=>d.close();
    for(const type of ['keydown','keyup'])d.addEventListener(type,e=>e.stopPropagation());
    d.onclose=()=>{
      if(draft)stopPlacement();
      clearInterval(tick);clearInterval(touch);tick=touch=0;last=null;
      $('rvSimFrame').removeAttribute('src');$('rvSimFrame').hidden=true;
      compare(true);
    };
    return d;
  }
  function refresh(){
    const v=root.__vt;if(!v||!dialog.open||document.hidden)return;
    const s=v.st,st=$('rvSimState'),img=$('rvSimFrame'),cover=$('rvSimWait');
    const fresh=!!(v.live.on&&s.pvImg&&s.pvWho===v.who()&&performance.now()-s.pvAt<1650);
    const label=fresh?'Preview updating':v.live.on?'Waiting for a picture':'Avatar off';
    if(st.textContent!==label){st.textContent=label;st.dataset.fresh=String(fresh);}
    const hint=fresh?'':v.live.on?'Check that the avatar source is visible in OBS.':'Turn on the avatar in Show to check your framing.';
    if(cover.textContent!==hint)cover.textContent=hint;
    cover.hidden=fresh;img.hidden=!fresh;
    paintPlacement();
    if(fresh&&last!==s.pvImg){img.src=s.pvImg.src;last=s.pvImg;}
  }
  // Full-screen Mask is read-only. No guide canvas, camera preview, placement
  // controls or cached frame. The board hands us its already decoded JPEG.
  let mask=null,returning=false;
  function reason(){
    const v=root.__vt,t=root.VTShowTab;
    if(!v||v.KILL?.place||document.hidden||$('shTab')?.hidden!==false)return 'Open Show to preview';
    if(!v.settings.mask||v.settings.camMode)return 'Select a Mask first';
    if(!v.panel.active)return 'Use the active board';
    if(!v.live.on)return 'Avatar off';
    if(root.RVHostCheck?.active()||t?.fitting()||t?.calibrating()||t?.rehearsing())return 'Finish setup first';
    return '';
  }
  const wanted=()=>!!mask&&!reason();
  function closeMask(){
    const s=mask;if(!s)return;
    mask=null;
    clearInterval(s.timer);
    s.image.replaceChildren();
    if(document.fullscreenElement===s.shell){
      try{document.exitFullscreen().catch(()=>{});}catch{/* removing our shell also ends its fullscreen */}
    }
    if(s.el.open)s.el.close();
    s.el.remove();
    if(!document.hidden&&!$('shTab')?.hidden)$('rvMaskSee')?.focus({preventScroll:true});
  }
  function updateMask(){
    const s=mask;if(!s)return;
    if(!wanted()){closeMask();return;}
    const fresh=!!root.__vt.st.relay && s.at>0 && Math.abs(Date.now()-s.at)<1600;
    const state=fresh?'Picture updating':s.at?'Preview paused':'Waiting for picture';
    if(s.state.textContent!==state){
      s.state.textContent=state;s.state.dataset.fresh=String(fresh);
      s.wait.hidden=fresh;
      if(!fresh)s.image.replaceChildren();
    }
    if(!fresh){
      const hint=!root.__vt.st.relay?'Waiting for the board to reconnect.':
        !s.at&&Date.now()-s.since<3200?'Looking for the Mask…':'Check that the avatar source is visible in OBS.';
      if(s.wait.textContent!==hint)s.wait.textContent=hint;
    }
  }
  const label=(list,id)=>list?.find(item=>item.id===id)?.label;
  function picture(im,seq,frame){
    const s=mask;
    if(!s||!wanted()||!root.__vt.st.relay||seq<=s.after||!Number.isFinite(frame.at)||frame.at<s.since||
       frame.at<s.at||Math.abs(Date.now()-frame.at)>=1600||im.naturalWidth!==270||im.naturalHeight!==480)return;
    s.at=frame.at;
    const k=root.VTShowTabLogic;
    const name=frame.mode==='visualizer'?'Visualizer':label(k?.MASKS,frame.style||root.__vt.settings.maskStyle)||'Mask';
    const world=label(k?.WORLDS,frame.bg)||'';
    if(s.name.textContent!==name)s.name.textContent=name;
    if(s.world.textContent!==world)s.world.textContent=world;
    im.alt='';im.draggable=false;
    s.image.replaceChildren(im);
    updateMask();
  }
  function openMask(){
    if(mask||reason()||dialog?.open||document.querySelector('dialog[open]'))return;
    const el=document.createElement('dialog');el.id='rvMaskRoom';el.setAttribute('aria-labelledby','rvMaskName');
    el.innerHTML=`<section class="rm-full">
      <header>
        <button type="button" id="rvMaskBack" autofocus>
          <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3 2 10l7 7M2 10h16"/></svg>
          Back to Show <kbd>Esc</kbd>
        </button>
        <div class="rm-id">
          <div class="rm-private"><i></i> Private Mask preview</div>
          <h2 id="rvMaskName">Mask</h2><div id="rvMaskWorld"></div>
        </div>
      </header>
      <div class="rm-viewport">
        <div id="rvMaskFrame" role="img" aria-label="Mask in the portrait frame"></div>
        <div id="rvMaskWait" role="status"></div>
      </div>
      <footer>
        <div id="rvMaskState" role="status"></div>
        <div class="rm-rate">270 × 480 · Up to 5 fps</div>
        <div class="rm-info">For framing only. The camera, calibration and OBS layers stay out of this view.</div>
      </footer>
    </section>`;
    document.body.appendChild(el);
    const shell=el.firstElementChild;
    const s=mask={el,shell,since:Date.now(),at:0,after:root.__vt.st.pvCount||0,native:false,
      image:$('rvMaskFrame'),state:$('rvMaskState'),name:$('rvMaskName'),world:$('rvMaskWorld'),wait:$('rvMaskWait')};
    $('rvMaskBack').onclick=closeMask;
    el.oncancel=e=>{e.preventDefault();if(mask===s)closeMask();};
    el.onclose=()=>{if(mask===s)closeMask();};
    try{el.showModal();}catch{closeMask();return;}
    s.timer=setInterval(updateMask,250);updateMask();
    // A dialog cannot request native fullscreen itself. Its child can. A
    // denied request in a dock simply keeps the viewport-sized modal.
    if(!document.fullscreenElement&&document.fullscreenEnabled&&shell.requestFullscreen){
      try{shell.requestFullscreen().catch(()=>{});}catch{/* in-window view */}
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    if(!mask)return;
    if(document.fullscreenElement===mask.shell)mask.native=true;
    else if(mask.native){returning=true;closeMask();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)closeMask();});
  root.addEventListener('pagehide',closeMask);
  // Register before the deck's capture shortcuts. Space on these buttons is
  // a button press, never an on-air toggle. Preserve releases of held effects.
  root.addEventListener('keydown',e=>{
    if(returning&&e.key==='Escape'&&e.repeat){e.preventDefault();e.stopImmediatePropagation();return;}
    returning=false;
    if(!mask && !(e.target?.id==='rvMaskSee' && ['Enter',' '].includes(e.key)))return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();returning=true;closeMask();}
    else if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault();
  },true);
  root.addEventListener('keyup',e=>{
    if(e.key==='Escape')returning=false;
    if((mask||e.target?.id==='rvMaskSee')&&['Enter',' '].includes(e.key))e.stopImmediatePropagation();
  },true);
  root.addEventListener('pointerdown',e=>{
    if((mask||e.target?.closest?.('#rvMaskSee'))&&!root.__vt?.panel.active)e.stopImmediatePropagation();
  },true);
  root.RVMonitor={mask:{open:openMask,close:closeMask,reason,wanted,picture},open(key){
    const v=root.__vt;if(!v||v.KILL?.place||mask)return;
    if(!dialog)dialog=build();if(dialog.open)return;
    dialog.showModal();
    if(keys.includes(key))startPlacement(key);
    const ask=()=>{
      if(!dialog.open||document.hidden)return;
      if(v.live.on)v.touchCard();
      if(root.VTSignCard?.placement?.available())root.VTSignCard.placement.touch();
    };
    ask();refresh();tick=setInterval(refresh,180);touch=setInterval(ask,2900);
  }};
})(globalThis);
