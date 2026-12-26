// WHEN THE PICTURE STOPS (playtest, item 93), the host's side on the desk. Two things, nothing else:
//   the key under the OBS badge: shows his camera, or brings LIVE Link back. Its words come from the watch in the main app
//   (src/core/picture-guard.js). The page only paints it: the press is taken by the window itself, and only a real one.
//   the card "Camera backup" in Setup: puts his own camera under the show (obs-backup.js). One press, never by itself.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  if(root.top!==root||root.location?.origin!=='http://127.0.0.1:8797')return;
  api.start(root);
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  const STOP='Stop your stream and recording in OBS first.',MINE='OBS shows a capture you added.';
  /** a press that was refused, in one plain line */
  const SAY={
    active:STOP,busy:'One moment, then press again.',changed:'OBS changed meanwhile. Press again.',waiting:'OBS has not answered yet. Press again.',
    connection:'OBS is not connected. Open OBS first.',connect:'Connect OBS first.',custom:MINE,studio:'Turn off Studio Mode in OBS first.',
    picture:'Start your show first, then press again.',shape:'Press Connect OBS first. The show is too small.',size:'OBS has an unusual picture size.',
    gone:'That camera is no longer in OBS.',loop:'That one shows OBS itself. Choose another.',occupied:'OBS already uses this name.',
    dark:'That camera sends no picture. Check it.',still:'That camera picture stands still. Check it.',
    choose:'Choose the camera that shows you.',nocam:'No camera found. Plug one in.',last:'OBS would forget this camera. Use it elsewhere first.',
    files:'This could not be saved. Press again.',version:'Update OBS, then try again.',off:'Camera backup is switched off.',
    action:'That did not work. Press again.',account:'Sign in on the desk first.',
  };
  const CARE={
    order:'Your camera lies over the show.',hidden:'Your camera is hidden in OBS.',gone:'Your camera is missing in OBS.',card:'Your brand card is missing in OBS.',
    moved:'Your camera was moved in OBS.',dark:'Your camera sends no picture.',still:'Your camera picture stands still.',
    shape:'The show is too small in OBS.',size:'OBS has an unusual picture size.',
  };
  const quote=a=>a.map(n=>'“'+n+'”').join(' and ')||'the other capture';

  /** the key under the OBS badge, from the watch's own words. `press` is what the window sends for a real press. */
  function keyView(v){
    const s=v?.state;if(!s||s==='off')return null;
    return {tone:s==='live'||s==='none'&&!v.title?'quiet':s==='ready'?'ready':s==='camera'||s==='coming'?'wait':'stop',
      title:v.title||'',line:v.line||'',why:v.why||'',key:v.key||'',
      press:{live:'camera',camera:'back',ready:'back',again:'again'}[s]||'',open:s==='none'};
  }

  /** the card in Setup. `b` = what obs-backup.js found in OBS. `x` = {obs, live, steps, note, wide} from this page. */
  function cardView(b,x){
    if(!b||b.state==='off')return null;
    const why=b.state==='care'?b.why:b.state,v={state:why==='extra'?'extra':b.state,chip:'',line:'',key:'',act:'',steps:[],foot:'',warn:'',locked:!!x.live,controls:false,show:b.show||'camera'};
    const to=(chip,line,key='',act='')=>Object.assign(v,{chip,line,key,act});
    if(why==='extra'){
      to('One step left',MINE,x.steps?'Hide the steps':'Show me how','steps');
      if(x.steps)Object.assign(v,{foot:'LIVE Link never changes what you added.',steps:['In OBS, open the scene “LIVE Link · Show 3.1”.',
        'Remove '+quote(b.names||[])+' from it. To keep it, copy it to another scene first.','Come back here, press Connect OBS, then Add my camera.']});
      return v;                                                              // reading the steps is always possible
    }
    if(b.state==='connect'||why==='connect')x.obs==='ok'?to('Connect OBS','Connect OBS first.','Connect OBS','connect'):to('OBS is closed','Open OBS first.');
    else if(b.state==='busy')to('Working','Checking your camera in OBS…');
    else if(b.state==='checking')to('Checking','Checking OBS…');
    else if(b.state==='empty')to('Not set up','If LIVE Link stops, viewers see your camera.','Add my camera under the show','add');
    else if(b.state==='ready')to('Ready',b.kind==='card'?'If LIVE Link stops, viewers see your brand card.':'If LIVE Link stops, viewers see your camera.');
    else if(why==='shape')to('Needs a look',CARE.shape,'Connect OBS','connect');
    else to('Needs a look',CARE[why]||'Something changed in OBS.',['dark','still'].includes(why)?'Try again':'Put it right','add');
    v.controls=b.state==='ready'||b.state==='care';
    if(x.live&&b.state!=='ready')v.line=STOP;
    if(x.note)v.line=x.note;
    if(v.show==='camera'&&v.controls)v.warn=b.sound?'This camera has sound. Mute it in OBS.':x.wide>1.34?'Stand in the middle. The sides are cut.':'';
    return v;
  }

  /** the camera a press is about. Only the list changes the camera that is already under the show. */
  const which=(b,{value='',devices=[],pick=false})=>devices.length?{camera:'',device:value}:!pick&&(b.camera||b.device)?{camera:b.camera||''}:{camera:value};
  /** the name OBS knows it by: LIVE Link's own camera has a name of its own there */
  const shotName=(b,value)=>b.device?'LIVE Link · Backup camera':b.camera||value;

  // ------------------------------------------------------------------ the page
  const CSS=`
#rdLive #rdRescue{flex:none;grid-column:1/-1;display:grid;gap:3px;width:100%;font:600 12px/1.3 "Segoe UI",sans-serif;color:#d9dbe6}
#rdLive #rdRescue b{font:700 14px/1.2 RDHead,"Segoe UI",sans-serif;color:#fff}
#rdLive #rdRescue button{width:100%;min-height:26px;padding:2px 8px;font-size:12px;color:#d6d8e4;background:#1a1b23;border-color:#3a3d4b}
#rdLive #rdRescue:not([data-tone=quiet]){gap:6px;padding:10px;border:1px solid #a9843f;border-radius:6px;background:radial-gradient(130% 120% at 50% -10%,#4d1020,#1b0c13 62%,#121016)}
#rdLive #rdRescue:not([data-tone=quiet]) button{min-height:42px;font-size:15px;color:#fff3dc;background:linear-gradient(#2c2e39,#17181f);border-color:#7d6a45}
#rdLive #rdRescue[data-tone=ready] button{border-color:#ffd58a;background:linear-gradient(#c02645,#7c1229 58%,#5a0c1d);box-shadow:inset 0 1px #ffd9a588,0 0 0 1px #2a0710,0 0 16px #d2304f66}
#rdLive #rdRescue[data-tone=ready] span{color:#8ff0d6}
#rdLive #rdRescue[data-float=yes]{position:absolute;top:calc(clamp(52px,6.7vh,76px) + 8px);left:50%;width:min(330px,92%);transform:translateX(-50%);z-index:60;box-shadow:0 10px 34px #000c}
#rdLive #rdBackup h2 small{margin-left:auto;color:var(--dim);display:flex;align-items:center;gap:.5em}
#rdLive #rdBackup h2 small:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
#rdLive #rdBackup[data-state=ready] h2 small{color:var(--teal)}
#rdLive #rdBackup:is([data-state=care],[data-state=extra]) h2 small{color:var(--gold)}
#rdLive .rd-bk{display:grid;grid-template-columns:clamp(104px,9.4vw,150px) minmax(0,1fr);gap:16px;align-items:start}
#rdLive .rd-bk figure{margin:0;display:grid;gap:5px;text-align:center;color:var(--dim);font:600 12px/1.25 "Segoe UI",sans-serif}
#rdLive .rd-bk-view{position:relative;display:block;width:100%;aspect-ratio:9/16;overflow:hidden;border:1px solid #8a6b35;border-radius:5px;background:#0a0508;box-shadow:0 0 0 1px #000,inset 0 0 18px #000}
#rdLive .rd-bk-view img{position:absolute;left:50%;top:50%;width:100%;height:100%;max-width:none;object-fit:cover;transform:translate(-50%,-50%) var(--turn,rotate(0deg)) var(--flip,scale(1))}
#rdLive .rd-bk-view img[data-side=yes]{width:177.78%;height:56.25%}
#rdLive #rdBackup:is([data-state=extra],[data-state=connect],[data-state=empty]) .rd-bk-view img:not([data-live=yes]){opacity:.42}
#rdLive .rd-bk-side{display:grid;gap:10px;align-content:start}
#rdLive .rd-bk-side p{margin:0;color:#e6e7ef;font-size:1.02em}
#rdLive #rdBackupWarn{color:var(--gold)}
#rdLive .rd-bk-side ol{margin:0;padding:0 0 0 1.35em;display:grid;gap:6px;color:#e6e7ef;list-style:decimal}
#rdLive .rd-bk-side select{width:100%;min-height:38px;padding:0 .6em;color:#f4f5fb;background:#0c0d12;border:1px solid #505467;border-radius:4px;font:500 1em "Segoe UI",sans-serif}
#rdLive #rdBackupKey{min-height:44px;font-size:1.06em;color:#fff3dc;border-color:#d9a94f;background:linear-gradient(#8f1c31,#5c0f1f 55%,#470a17)}
#rdLive .rd-bk-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#rdLive .rd-bk-row>span{flex:1 0 100%;color:var(--dim);font:600 .92em "Segoe UI",sans-serif}
#rdLive .rd-bk-row button{flex:1 1 120px;min-height:38px}`;

  function start(w){
    const d=w.document,root=d.getElementById('rdLive'),air=d.getElementById('rdAir'),send=root?.querySelector('.mx-send');
    if(!root||!air||!send||!w.__vt)return void w.setTimeout(()=>start(w),250);
    const v=w.__vt,style=d.createElement('style');style.textContent=CSS;d.head.append(style);
    const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;},show=(e,on)=>{if(e.hidden===on)e.hidden=!on;};

    // ---- the key
    const box=d.createElement('div');box.id='rdRescue';box.hidden=true;box.setAttribute('role','status');
    box.innerHTML='<b></b><span></span><button type="button"></button>';air.after(box);
    const [title,line,key]=box.children;let opened=false;
    key.addEventListener('click',()=>{if(key.dataset.open==='yes')setup();});
    function setup(){root.querySelector('nav [data-do="setup"]')?.click();w.requestAnimationFrame(()=>card.scrollIntoView({block:'center'}));}
    let told='';
    function paintKey(){
      const raw=w.RVPictureRescue?.(),k=keyView(raw);
      if(raw?.reopened&&!opened&&w.VTShowTab?.state){opened=true;if(!w.VTShowTab.state()?.open)w.VTShowTab.open?.();}   // the desk closed by itself and was loaded again
      show(box,!!k);if(!k){told='';return;}
      // A stopped picture is told on every page, also where the picture tile is not shown.
      // It goes to the top at once, but back home only with new words: never away from under his finger.
      const says=[k.tone,k.title,k.key].join('|'),away=!air.getClientRects().length;
      const float=k.tone!=='quiet'&&(away||box.dataset.float==='yes'&&says===told);told=says;
      if(float!==(box.dataset.float==='yes')){box.dataset.float=float?'yes':'no';if(float)root.append(box);else air.after(box);}
      if(box.dataset.tone!==k.tone)box.dataset.tone=k.tone;
      show(title,!!k.title);text(title,k.title);show(line,!!k.line&&k.tone!=='quiet');text(line,k.line);
      show(key,!!k.key);text(key,k.key);key.title=k.tone==='quiet'?k.line:k.why;key.disabled=!k.press&&!k.open;
      if(k.press)key.dataset.pictureKey=k.press;else delete key.dataset.pictureKey;
      key.dataset.open=k.open?'yes':'no';
    }

    // ---- the card
    const card=d.createElement('section');card.className='rd-tile';card.id='rdBackup';card.hidden=true;card.setAttribute('aria-label','Camera backup');
    card.innerHTML='<h2>Camera backup <small></small></h2><div class="rd-bk"><figure><span class="rd-bk-view"><img alt=""></span><figcaption>What viewers would see</figcaption></figure>'+
      '<div class="rd-bk-side"><p id="rdBackupLine" role="status"></p><ol hidden></ol><p class="rd-bk-foot" hidden></p><select id="rdBackupCam" aria-label="Your camera" hidden></select>'+
      '<button type="button" id="rdBackupKey"></button>'+
      '<div class="rd-bk-row" id="rdBackupShow" role="group" aria-label="If LIVE Link stops, show"><span>If LIVE Link stops, show</span><button type="button" data-show="camera">My camera</button><button type="button" data-show="card">My brand card</button></div>'+
      '<div class="rd-bk-row" id="rdBackupMore"><button type="button" data-more="turn">Turn picture</button><button type="button" data-more="remove">Remove</button></div>'+
      '<p id="rdBackupWarn" hidden></p></div></div>';
    send.after(card);
    const q=s=>card.querySelector(s),img=q('img'),list=q('select'),main=q('#rdBackupKey'),BRAND='assets/ui/backup-card.png';
    let steps=false,note='',noteTill=0,busy=false,devices=[],wide=0,listed='',shotAt=0,loading=false;
    const srv=()=>v.st?.srv,found=()=>srv()?.privatePicture?.backup,live=()=>srv()?.privateOutput===true||srv()?.privatePicture?.outputs==='active';
    async function ask(body){
      const s=srv();if(busy||!s?.lookScope)return;
      busy=true;note='';paintCard();
      let r=null;
      try{r=await (await w.fetch('/api/vt/obs-backup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lookScope:s.lookScope,...body})})).json();}catch{}
      busy=false;devices=r?.devices||(r?.ok?[]:devices);
      note=r?.ok?'':SAY[r?.reason]||SAY.action;noteTill=w.performance.now()+12000;
      if(r?.ok)steps=false;paintCard();
    }
    const add=(more,pick)=>{const b=found()||{};return ask({action:'add',...which(b,{value:list.value,devices,pick}),show:b.show||'camera',at:Number.isFinite(b.at)?b.at:.5,...(Number.isFinite(b.turn)&&b.state!=='empty'?{turn:b.turn}:{}),...more});};
    main.addEventListener('click',()=>{const a=main.dataset.act;if(a==='steps'){steps=!steps;paintCard();}else if(a==='connect')root.querySelector('[data-care="obs"]')?.click();else if(a==='add')add();});
    list.addEventListener('change',()=>{wide=0;shotAt=0;if(found()?.state==='ready')add({},true);});
    q('#rdBackupShow').addEventListener('click',e=>{const s=e.target.dataset?.show;if(s&&s!==found()?.show)add({show:s});});
    q('#rdBackupMore').addEventListener('click',e=>{const m=e.target.dataset?.more;if(m==='turn')add({turn:((found()?.turn||0)+90)%360});else if(m==='remove')ask({action:'remove'});});
    img.addEventListener('load',()=>{loading=false;if(img.dataset.live==='yes'){const s=img.dataset.side==='yes';wide=s?img.naturalHeight/img.naturalWidth:img.naturalWidth/img.naturalHeight;}});
    img.addEventListener('error',()=>{loading=false;if(img.dataset.live==='yes')brand();});
    const brand=()=>{if(img.dataset.live!=='no'||!img.src.endsWith(BRAND)){img.dataset.live='no';img.dataset.side='no';img.style.cssText='';img.src=BRAND;}};
    /** his camera, about once a second while Setup is open and OBS is idle; the same cut viewers would see */
    function look(b,c){
      const name=devices.length?'':shotName(b,list.value),now=w.performance.now();
      if(!name||c.show==='card'||['extra','connect'].includes(c.state)||c.state==='care'&&['dark','gone','card'].includes(b.why))return brand();
      if(live()||loading||now-shotAt<1000)return;
      const from=b.cameras?.find(k=>k.name===name),turn=b.state==='ready'||b.state==='care'?b.turn||0:from?.turn||0;
      shotAt=now;loading=true;img.dataset.live='yes';img.dataset.side=turn%180?'yes':'no';img.style.setProperty('--turn','rotate('+turn+'deg)');img.style.setProperty('--flip',from?.flip==='h'?'scaleX(-1)':from?.flip==='v'?'scaleY(-1)':'scale(1)');
      img.src='/api/vt/shot?large=1&name='+encodeURIComponent(name)+'&t='+Math.round(now);
    }
    function paintCard(){
      const b=found();if(note&&w.performance.now()>noteTill)note='';
      const c=cardView(busy?{...b,state:'busy'}:b,{obs:srv()?.obs,live:live(),steps,note,wide});
      show(card,!!c);if(!c)return;
      if(card.dataset.state!==c.state)card.dataset.state=c.state;
      text(q('h2 small'),c.chip);text(q('#rdBackupLine'),c.line);
      const ol=q('ol');show(ol,c.steps.length>0);if(ol.dataset.now!==c.steps.join('|')){ol.dataset.now=c.steps.join('|');ol.replaceChildren(...c.steps.map(s=>Object.assign(d.createElement('li'),{textContent:s})));}
      show(q('.rd-bk-foot'),!!c.foot);text(q('.rd-bk-foot'),c.foot);
      const names=devices.length?devices:(b?.cameras||[]).map(k=>k.name),menu=JSON.stringify([names,b?.camera]);
      show(list,['empty','ready','care'].includes(c.state)&&c.show==='camera'&&(names.length>1||devices.length>0));
      if(menu!==listed&&d.activeElement!==list){listed=menu;const keep=list.value;list.replaceChildren(...names.map(n=>new w.Option(n,n)));list.value=names.includes(b?.camera)?b.camera:names.includes(keep)?keep:names[0]||'';}
      const wait=busy||c.locked;list.disabled=wait;
      show(main,!!c.key);text(main,c.key);main.dataset.act=c.act;main.disabled=busy||c.locked&&c.act!=='steps';
      show(q('#rdBackupShow'),c.controls);show(q('#rdBackupMore'),c.controls);
      for(const e of card.querySelectorAll('.rd-bk-row button')){e.disabled=wait;e.title=c.locked?STOP:'';if(e.dataset.show)e.setAttribute('aria-pressed',String(e.dataset.show===c.show));}
      show(q('[data-more=turn]'),c.show==='camera');show(q('#rdBackupWarn'),!!c.warn);text(q('#rdBackupWarn'),c.warn);
      if(card.getClientRects().length)look(b||{},c);
    }
    w.setInterval(paintKey,200);w.setInterval(paintCard,500);paintKey();paintCard();
  }
  return {keyView,cardView,which,shotName,SAY,start};
});
