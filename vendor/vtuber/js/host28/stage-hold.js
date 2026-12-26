// NO BLACK SCREENS (playtest22 items 16 to 19), audience page only.
// A change of look used to reach the page at once, so viewers saw whatever was not ready yet: black, a blank page, a camera
// that had not started. Now the change is held for a quarter of a second while a cover closes over the still-moving old look,
// the new look loads behind it, and the cover opens only once the new look has drawn steadily.
//   take(m,next)  every message, before the page hears it. true = it is delivered here, a moment later
//   heard(m)      every message the page really got (a lost cast or link skips take)
//   drew(key,layers)  a finished frame. key = cam | mask:<style> | hero:<id>
//   camera(missing)   Face Cam has lost or regained its video. true = this layer covers for it
(function(root){
  'use strict';
  const CLOSE=260,MIN=900,STEADY=8,CAP=1200,STALL=4000,BLIP=2000,GAP=120,HUNG=400;   // Dec 24: a hiccup keeps the last picture; the loading screen is for a picture that is really gone
  const UNDER=2600,FRESH=4000;   // a camera lies ready below the picture; how long a new look or world may keep the page busy
  const sceneOf=(key,m)=>[key,m.bg,m.hostWorld,m.hostViz,m.hostVisual,m.maskBg,m.maskMode,m.maskViz,m.maskVisual,m.hostProfile,m.fullBody,JSON.stringify(m.deskCam||'')].join('|');
  const keyOf=m=>!m||m.on!==true?'off':m.mask?(m.camMode?'cam':'mask:'+(m.maskStyle||'classic')):'hero:'+(m.character||'ryo');
  function create({now,later,cancel,view,own}){
    const s={mode:'idle',cur:null,target:null,at:0,flushAt:0,queued:null,timer:null,first:0,last:0,run:0,missing:false,seen:0,count:0,longest:0,
      frames:0,looks:0,why:'',scene:'',newAt:-1e9,stall:STALL,blip:BLIP};      // read by js/host28/picture-beat.js
    let watcher=null;const tell=()=>watcher?.();
    const pick=(key,m)=>{s.scene=sceneOf(key,m);s.newAt=now();s.why='look';s.looks++;tell();};
    const show=(mode,info)=>{if(s.mode===mode)return;s.mode=mode;if(mode!=='freeze')s.gone=false;view.show(mode,{key:s.target||'',...info});tell();};
    const fresh=()=>{s.first=s.last=s.run=0;};
    const forget=()=>{cancel(s.timer);s.timer=s.queued=null;};
    function off(){
      forget();s.cur=s.target='off';fresh();s.missing=false;
      if(s.mode!=='idle')show('idle');view.drop();
    }
    function flush(){
      const q=s.queued;s.timer=s.queued=null;if(!q)return;
      s.flushAt=now();fresh();s.target=keyOf(q.m);s.mode='wait';
      q.next(q.m);
    }
    function take(m,next){
      if(!m||m.t!=='avatar')return false;
      const key=keyOf(m);
      if(key==='off'){off();return false;}
      if(s.queued){s.queued={m,next};if(s.target!==key){s.target=key;pick(key,m);view.show('cover',{key});}return true;}
      if(key===s.target)return false;
      pick(key,m);
      const was=s.target;
      if(!was||was==='off'){s.target=key;s.at=s.flushAt=now();fresh();if(s.mode!=='wait')show('wait');return false;}
      if(s.mode==='clear'&&own?.(was,key,m)){s.target=s.cur=key;s.last=now();return false;}
      s.target=key;s.count++;
      if(s.mode==='clear'){s.at=now();show('cover');s.queued={m,next};s.timer=later(flush,CLOSE);return true;}
      // The cover is already closed (or closing over a frozen look): change straight away behind it.
      s.flushAt=now();fresh();if(s.mode!=='wait')show('wait');return false;
    }
    function heard(m){
      if(!m||m.t!=='avatar')return;
      const key=keyOf(m);
      if(key==='off'){if(s.target!=='off')off();return;}
      if(!s.queued&&sceneOf(key,m)!==s.scene)pick(key,m);
      if(s.queued||key===s.target)return;
      const first=!s.target||s.target==='off';
      s.target=key;s.at=s.flushAt=now();fresh();if(!first||s.mode!=='wait')show('wait');
    }
    function drew(key,layers){
      const t=now();
      if(!s.target){           // a look that was already on the page before the first message
        if(++s.seen<STEADY)return;s.target=s.cur=key;s.at=s.flushAt=t;
      }
      if(key!==s.target||s.queued){if(s.queued&&key===s.cur)view.still(layers,t);return;}
      s.frames++;
      const gap=t-s.last;s.run=s.last&&gap<GAP?s.run+1:0;s.last=t;if(!s.first)s.first=t;
      if(s.mode==='clear')view.still(layers,t);
    }
    function camera(missing){
      s.missing=!!missing;
      if(!missing){if(s.target==='cam'&&s.mode==='wait')open(now());return false;}   // the very frame that has a picture opens it
      if(s.target==='cam'&&s.mode==='clear'){s.at=now();s.why='camera';show('freeze');}
      return s.mode!=='clear';
    }
    // The card took the drawing surface of the look on screen (js/mask-page.js, js/avatar.js). The last picture stays up at once,
    // instead of a dark page under the hands, until that surface is made again.
    function gone(key){
      if(key!==s.target||s.mode!=='clear')return;
      s.at=now();s.why='lost';s.gone=true;fresh();show('freeze');
    }
    const drawn=t=>!(s.target==='cam'&&s.missing)&&s.last&&t-s.last<600&&(s.run>=STEADY||t-s.first>=CAP);
    function open(t){
      if(!drawn(t)||t-s.at<MIN||t-s.flushAt<280)return;
      s.longest=Math.max(s.longest,t-s.at);s.cur=s.target;show('clear');
    }
    let ticked=0;
    function tick(){
      const t=now(),hung=ticked?t-ticked:0;ticked=t;
      // This page itself stood still (a busy computer). That time says nothing about the picture, so it does not count.
      if(hung>HUNG&&(s.mode==='clear'||s.mode==='freeze')){if(s.last)s.last=Math.min(t,s.last+hung);s.at+=hung;}
      if(s.mode==='idle'){view.tick?.(t);if(s.target&&s.target!=='off'&&s.run>=STEADY&&!(s.target==='cam'&&s.missing)){s.cur=s.target;show('clear');}return;}
      if(s.mode==='clear'){
        if(s.target&&s.target!=='off'&&s.last&&t-s.last>s.stall&&!root.document?.hidden){s.why='stall';s.at=t;s.flushAt=t;fresh();show('wait',{stall:true});}
        return;
      }
      if(s.mode==='freeze'){
        if(s.gone?s.run>=STEADY:!s.missing){s.cur=s.target;show('clear',{quick:true});return;}
        if(t-s.at>s.blip){s.flushAt=t;s.at=t;fresh();show('wait');}
        return;
      }
      if(s.mode==='wait')open(t);
    }
    return {take,heard,drew,camera,gone,tick,off,keyOf,watch:f=>{watcher=f;},backup(on,cam=on){s.stall=STALL;s.blip=cam?UNDER:BLIP;},
      status:()=>({mode:s.mode,look:s.target,on:s.cur,queued:!!s.queued,count:s.count,longest:Math.round(s.longest),missing:s.missing,
        frames:s.frames,looks:s.looks,since:now()-s.newAt,why:s.mode==='idle'?'':now()-s.newAt<FRESH?'look':s.mode==='clear'?'':s.why})};
  }

  // ------------------------------------------------------------------ never dark, always a way back (Dec 25 playtest)
  // A look that stays unfinished used to keep the cover up for ever. Two ways out, both said to the desk through status().late:
  //   plain  the look's own skin is late or has failed, but the page is drawing its plain stand-in: shown after LATE, and the
  //          real skin still comes in by itself if it gets ready
  //   other  nothing at all is drawn: the show moves to Ryo (from a mask) or the classic Mask (from a 3D host). Never to the
  //          real camera: a host who chose a mask did not choose to show their face.
  // A load that is really running is not a failure: the emblem stays for it (a 3D host gives itself 45 s, a skin 20 s a file).
  // The pick stays the host's. Another pick, or Try again on the desk, tries it again.
  const LATE=5000,NOTHING=12000,LOADS=60000,READS=25000,STYLED=['conjure','hatter','neoncat','toxiccat'];
  const standIn=m=>m.mask?{...m,standIn:true,mask:false,camMode:false,character:'ryo',face:'auto',faceHoldMs:0}:{...m,standIn:true,mask:true,camMode:false,maskStyle:'classic'};
  function guard({now,hold,stats,loading,ready=()=>false,route,again}){
    let last=null,late=null,from=0,seen=0,key='',opened=false,waited=0,loads=0,waitKey='',ticked=0;
    const same=m=>late?.kind==='other'&&keyOf(m)===late.look;
    function hears(m){
      if(m?.t!=='avatar'||m.standIn)return m;
      const k=keyOf(m);
      if(late&&k!==late.look)late=null;
      if(k==='off')opened=false;
      if(!same(m)){last=m;return m;}
      return standIn(m);
    }
    function styled(k){
      if(!k.startsWith('mask:'))return true;
      const q=stats(),t=now(),fine=!STYLED.includes(q?.style)||q.ready===true&&q.look===q.style;
      if(fine){from=0;if(late?.kind==='plain')late=null;return true;}
      if(!from||key!==k||t-seen>1000){from=t;key=k;}
      seen=t;
      if(!q.failed&&t-from<(q.busy?READS:LATE))return hold.status().mode==='clear';   // on screen already: its stand-in is a picture, not a stall
      if(!late)late={kind:'plain',look:k,why:q.failed?'failed':'slow'};
      return true;
    }
    function tick(){
      hold.tick();
      const t=now(),step=ticked?Math.min(250,t-ticked):0,q=hold.status();ticked=t;
      // It was only slow and it is here now: the host's own pick comes back by itself, once (why turns to 'nothing drawn' if it still draws nothing).
      if(late?.kind==='other'&&late.why==='slow'&&q.mode==='clear'&&ready(late.look)){retry();return;}
      if(q.mode==='clear')opened=true;
      if(q.mode!=='wait'||!opened||late?.kind==='other'||q.look==='cam'||q.look==='off'||!last){waited=loads=0;return;}
      if(waitKey!==q.look){waitKey=q.look;waited=loads=0;}
      const busy=loading(q.look)||from&&key===q.look&&t-seen<1000;      // or the page draws and styled() is still waiting for the skin
      if(busy)loads+=step;else waited+=step;      // counted apart: the end of a slow load is not the end of the patience
      if((busy?loads<LOADS:waited<NOTHING)||keyOf(last)!==q.look)return;
      waited=loads=0;late={kind:'other',look:q.look,why:busy?'slow':'nothing drawn'};
      route(standIn(last));
    }
    /** Try again on the desk: the late look is made anew, under the last picture */
    function retry(){
      if(!late||!last)return false;
      const was=late;late=null;from=0;waited=0;
      if(was.kind==='plain')hold.gone(was.look);
      again?.(was.look);
      if(was.kind==='other')route(last);
      return true;
    }
    return {
      take(m,next){const x=hears(m);if(x===m)return hold.take(m,next);if(!hold.take(x,next))next(x);return true;},
      heard(m){hold.heard(m);},
      drew(k,layers){if(styled(k))hold.drew(k,layers);},
      gone:k=>hold.gone(k),tick,retry,
      status:()=>({...hold.status(),late:late&&{kind:late.kind,look:late.look,why:late.why}}),
    };
  }

  // ------------------------------------------------------------------ what viewers see
  const CSS=`
#rvStageHold{position:fixed;inset:0;z-index:4;pointer-events:none;overflow:hidden;contain:strict;background:#0a0508;opacity:0;visibility:hidden}
#rvStageHold.up{visibility:visible;opacity:1}
#rvStageHold.close{transition:opacity .22s ease-in}
#rvStageHold canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#rvStageHold canvas.soft{filter:blur(11px) brightness(.74) saturate(1.2);transform:scale(1.08);transition:filter .45s ease-out,transform .45s ease-out}
#rvStageHold .rvh-air{position:absolute;inset:0;background:
  radial-gradient(52vmin 52vmin at 50% 46%,#4a0a1ab8 0,#4a0a1a70 58%,#3a081600 78%),
  radial-gradient(ellipse 100% 80% at 50% 46%,#0a050800 46%,#0a0508a6 100%);opacity:0;transition:opacity .3s}
#rvStageHold.brand .rvh-air{opacity:1}
#rvStageHold.solid .rvh-air{background:
  radial-gradient(64vmin 64vmin at 50% 46%,#7a1029 0,#3d0a18 38%,#16080d 70%,#0a0508 100%)}
#rvStageHold .rvh-mark{position:absolute;left:50%;top:46%;width:0;height:0;opacity:0;transform:scale(.72) rotate(-14deg);transition:opacity .2s ease-out,transform .42s cubic-bezier(.2,1.25,.35,1)}
#rvStageHold.brand .rvh-mark{opacity:1;transform:none}
#rvStageHold .rv-emblem{position:absolute;left:0;top:0;--em:44vmin;margin:-22vmin 0 0 -22vmin;filter:drop-shadow(0 2.4vmin 2.6vmin #000c)}
#rvStageHold svg{position:absolute;left:-37vmin;top:-37vmin;width:74vmin;height:74vmin;overflow:visible}
#rvStageHold svg .t{transform-origin:200px 200px;animation:rvhTurn 26s linear infinite}
#rvStageHold svg .u{transform-origin:200px 200px;animation:rvhTurn 2.6s cubic-bezier(.5,.08,.5,.92) infinite}
@keyframes rvhTurn{to{transform:rotate(360deg)}}
#rvStageHold .rvh-rim{position:absolute;inset:0;width:100%;height:100%;left:0;top:0;opacity:0}
@media(prefers-reduced-motion:reduce){#rvStageHold svg .t,#rvStageHold svg .u{animation:none}}`;
  const ring=()=>{
    let ticks='';
    for(let i=0;i<72;i++){const a=i*5*Math.PI/180,r=i%6?180:174;ticks+=`M${(200+r*Math.sin(a)).toFixed(1)} ${(200-r*Math.cos(a)).toFixed(1)}L${(200+186*Math.sin(a)).toFixed(1)} ${(200-186*Math.cos(a)).toFixed(1)}`;}
    return `<svg viewBox="0 0 400 400" fill="none" aria-hidden="true"><defs>
      <linearGradient id="rvhGold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c4"/><stop offset=".32" stop-color="#e0a544"/><stop offset=".58" stop-color="#7a4413"/><stop offset=".8" stop-color="#f3c56c"/><stop offset="1" stop-color="#8a4f17"/></linearGradient>
      <linearGradient id="rvhArc" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ff2646" stop-opacity="0"/><stop offset="1" stop-color="#ff4a5f"/></linearGradient></defs>
      <circle cx="200" cy="200" r="190" stroke="url(#rvhGold)" stroke-width="1.6"/><circle cx="200" cy="200" r="168" stroke="#e9b45a" stroke-opacity=".30"/>
      <g class="t"><path d="${ticks}" stroke="url(#rvhGold)" stroke-width="1.5"/></g>
      <g class="u"><path d="M200 21A179 179 0 0 1 379 200" stroke="url(#rvhArc)" stroke-width="4" stroke-linecap="round"/><circle cx="379" cy="200" r="5.5" fill="#ffe6d0"/></g></svg>`;
  };
  function screen(doc,E){
    const st=doc.createElement('style');st.textContent=CSS;doc.head.append(st);
    const el=doc.createElement('div');el.id='rvStageHold';el.setAttribute('aria-hidden','true');
    el.innerHTML=`<canvas width="360" height="640"></canvas><div class="rvh-air"></div><div class="rvh-mark">${ring()}${E.html()}</div>`;
    const rim=doc.createElementNS('http://www.w3.org/2000/svg','svg');rim.setAttribute('class','rvh-rim');
    rim.innerHTML='<path fill="none" stroke="#2a0d12" stroke-width="16"/><path fill="none" stroke="url(#rvhGold)" stroke-width="7"/><path fill="none" stroke="#fff3cf" stroke-width="1.4"/>';
    // the two older waiting screens (a model still loading, the link lost) wear the same moving emblem, never a flat drawing
    const model=doc.querySelector('#rvModelStandby svg');if(model)model.outerHTML=E.html('44vmin');
    const relay=doc.querySelector('#rvRelayStandby span');if(relay&&!relay.querySelector('.rv-emblem'))relay.insertAdjacentHTML('afterbegin',E.html('38vmin').replace('class="rv-emblem" style="','class="rv-emblem" style="margin:0 auto 4vmin;'));
    const cv=el.querySelector('canvas'),cx=cv.getContext('2d',{alpha:false}),mark=el.querySelector('.rvh-mark'),lines=[...rim.children];
    let have=false,took=-1e9,opening=0,mode='',emptyAt=0;
    const quiet=root.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
    doc.body.append(el);el.append(rim);
    const cls=(up,brand,solid,close)=>{el.classList.toggle('close',!!close);el.classList.toggle('up',up);el.classList.toggle('brand',brand);el.classList.toggle('solid',solid);cv.classList.toggle('soft',brand);cv.style.display=solid?'none':'';};
    const settle=()=>{opening=0;el.style.clipPath='';el.style.transition='';mark.style.cssText='';rim.style.opacity=0;};
    // The new picture arrives through the opening gear.
    function open(){
      const id=opening=performance.now(),W=el.clientWidth,H=el.clientHeight,x=W/2,y=H*.46,r0=Math.min(W,H)*.19,r1=Math.hypot(W/2,Math.max(y,H-y))*1.2;
      const step=()=>{
        if(opening!==id)return;
        const u=Math.min(1,(performance.now()-id)/520),e=u*u*(3-2*u),r=r0+(r1-r0)*e*e,turn=.9*e;
        const g=E.gearPath(r,x,y,turn);
        el.style.clipPath=`path(evenodd,"M0 0H${W}V${H}H0Z${E.gearPath(Math.max(1,r-4),x,y,turn)}")`;
        for(const l of lines)l.setAttribute('d',g);
        rim.style.opacity=u<.06?u/.06:1;
        mark.style.transition='none';mark.style.opacity=Math.max(0,1-u*3.4);mark.style.transform=`scale(${1+e*1.4})`;
        if(u<1)requestAnimationFrame(step);else{cls(false,false,false);settle();}
      };
      step();
    }
    function show(m,info){
      const was=mode;mode=m;
      if(m==='clear'){
        if(info?.quick||quiet||was==='freeze'){el.style.transition='opacity .16s';el.style.opacity='0';setTimeout(()=>{if(mode==='clear'){cls(false,false,false);el.style.opacity='';settle();}},180);return;}
        el.style.opacity='';open();return;
      }
      settle();el.style.opacity='';
      if(m==='freeze'){cls(have,false,false);return;}
      if(m==='cover'){took=-1e9;cls(true,true,!have,true);return;}
      cls(true,true,m==='idle'||!have);
    }
    const EVERY=()=>mode==='clear'?(cam?200:900):0;let cam=false;
    return {show,setCam(v){cam=v;},
      still(layers,t){
        if(!layers||t-took<EVERY())return;took=t;
        try{const l=typeof layers==='function'?layers():layers;if(!l)return;root.VTStage.compose(cx,{w:360,h:640},l);have=true;emptyAt=0;if(mode==='cover')cls(true,true,false,true);}catch{/* keep the last good one */}
      },
      // A paused or closed portrait keeps nothing of the host.
      drop(){have=false;cx.fillStyle='#0a0508';cx.fillRect(0,0,360,640);}
    };
  }
  if(typeof module==='object'&&module.exports){module.exports={create,keyOf,guard};return;}
  const L=root.location;
  if(!L||L.origin!=='http://127.0.0.1:8797'||L.pathname!=='/avatar.html'||!/^\?oneclick=1&run=[a-f0-9]{64}$/.test(L.search)||!root.document?.body||!root.RVEmblem)return;
  const v=screen(root.document,root.RVEmblem);
  const hold=create({now:()=>performance.now(),later:(f,ms)=>setTimeout(f,ms),cancel:q=>clearTimeout(q),view:v,
    // Two masks that are both ready keep the host's chosen Transform.
    own:(a,b)=>{if(!a.startsWith('mask:')||!b.startsWith('mask:'))return false;const s=root.VTFaceTfPage?.status?.();return !!s&&!s.failed&&s.layer==='made';}});
  const safe=guard({now:()=>performance.now(),hold,
    stats:()=>root.VTMaskPage?.showPack?.mask?.()?.styleStats?.(),
    loading:k=>k.startsWith('hero:')?!!root.__vt?.hostBusy?.(k.slice(5)):!!root.VTMaskPage?.busy?.(),
    ready:k=>k.startsWith('hero:')&&!!root.__vt?.hostHere?.(k.slice(5)),
    route:m=>root.VTBoot?.route?.(m),
    again:k=>{if(k.startsWith('mask:'))root.VTMaskPage?.again?.();else root.__vt?.hostAgain?.(k.slice(5));}});
  root.RVStageHold=Object.freeze({...hold,...safe,drew(k,layers){v.setCam(k==='cam');safe.drew(k,layers);}});
  v.show('idle');
  setInterval(safe.tick,60);
})(typeof window!=='undefined'?window:globalThis);
