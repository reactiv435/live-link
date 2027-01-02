// WORLDS PANEL (Show 3.1 playtest fix, 18 Dec): every world, background, venue and visualizer this build has, in one
// place: the ON STAGE > Worlds tab (a short view) and the "All worlds" drawer (everything at once, grouped).
//
// It adds NO renderer. A pick calls the window's own functions (js/vtuber.js setBg / setMaskBg / setMaskViz / setMode /
// setCharacter, the Journey pads of js/v9-journey-deck.js), so the picture is exactly what the old Show Board made.
//
// WHERE A WORLD CAN PLAY:
//   3D and classic hosts (Melanie, Scientist, Ryo ...) : the three venues, the plain plates and the three game arenas
//       (VTLogic.BACKGROUNDS, drawn by the host's own picture) AND, since 18 Dec (HOST WORLDS, js/host28/host-world.js),
//       every Mask world, Visualizer and Journey visual as the layer behind the host (v.setHostWorld). Nobody is
//       switched: the host stays on stage.
//   the Mask                                : the venues + every Mask world, background and visualizer (VTLogic.MASK_*)
// The old "this plays behind the Mask, so the Mask is on stage now" switch is kept only for a world that has no host
// layer in this build (VTLogic.hostWorldKnown says no, or an older window without v.setHostWorld): none today.
//
// AUTO WORLDS (one rotation, this file): Off / Every song / Every 2 min / Every 5 min / On the beat.
//   - cycles only the worlds he has ticked that can play behind whoever is on stage (never changes who is on stage)
//   - his own pick always wins and pauses the rotation until the next song (or six minutes)
//   - "On the beat" IS the window's own Shuffle to the beat (v.setShuffle): the Mask only, its own list of looks
//   - while Auto worlds is on, the older "Change venue" timer (js/v9/scene-desk.js) is held at Manually; while the
//     Shuffle runs from another card, the timers here wait. The three never change the world at the same time.
// Saved in localStorage 'rv-worlds-auto-1': { mode, picks: { key: true|false } }.
window.RVWorldsPanel=function RVWorldsPanel({root,v,L,isCam,notify,select,content}){
  const $=id=>document.getElementById(id);
  const T='assets/ui/thumbs/bg-';
  // [group id, title, sub line, auto by default, collapsed]
  const GROUPS=[
    ['venues','Venues','Real-time 3D stages · hosts and the Mask',true],
    ['fly','Worlds · 3D flythroughs','Real-time 3D, flown to the music · hosts and the Mask',true],
    ['viz','Visualizers','The music as a shape of light · behind a host, or the Mask\u2019s own face',true],
    ['live','Live worlds','Drawn live, moved by the kick and the bass · hosts and the Mask',false],
    ['scenes','Scenes','Painted places in depth layers · hosts and the Mask',false],
    ['extras','Extras · video loops','Rendered loops, relit by the music · hosts and the Mask',false],
    ['plain','Plain','Green for a key, black, or clear for OBS',false],
    ['arenas','Game arenas','From the Reactive Bomber game · hosts only',false,true]
  ];
  const sw=css=>({swatch:css});
  // [group, type, id, name, extra]   type: bg = a background, viz = a visualizer style, jr = a Journey visual
  const RAW=[
    ['venues','bg','foundry3d','The Foundry',{tag:'Rave'}],['venues','bg','willow3d','Willow Farm',{tag:'Country'}],      // Echo Gorge rests for now (Dec 24): a saved choice of it plays The Foundry (js/v9/world3d-host.js stand())

    ['fly','bg','helix3d','Chrome Helix'],['fly','bg','subway3d','Subway Beneath the Sea'],['fly','bg','fractal3d','Fractal Cathedral'],['fly','bg','drive3d','Night Drive'],
    ['viz','viz','orb','Orb',sw('radial-gradient(circle at 50% 46%,#fff3d6 0 7%,#ff5b3c 16%,#7a1018 36%,#120706 62%)')],
    ['viz','viz','tunnel','Tunnel',sw('repeating-radial-gradient(circle at 50% 50%,#1a0807 0 7px,#d8362f 8px 10px,#1a0807 11px 17px)')],
    ['viz','viz','yinyang','Yin-yang',sw('conic-gradient(from 40deg at 50% 50%,#f4e9dd 0 50%,#170908 50% 100%)')],
    ['viz','viz','ridges','Ridges',sw('repeating-linear-gradient(172deg,#130807 0 6px,#e0462f 7px 8px,#3a0d0c 9px 15px)')],
    ['viz','viz','blackhole','Black hole',sw('radial-gradient(circle at 50% 50%,#000 0 16%,#ffd9a0 18% 21%,#e2472a 26%,#3b0c0a 44%,#0b0504 70%)')],
    ['viz','viz','helix','Helix',sw('repeating-linear-gradient(118deg,#150807 0 9px,#d9d0c8 10px 12px,#150807 13px 20px,#e2382f 21px 23px)')],
    ['viz','jr','wormhole','Wormhole',sw('repeating-conic-gradient(from 0deg at 50% 50%,#e2382f 0 12deg,#170706 12deg 30deg)')],
    ['viz','jr','ember','Ember nebula',sw('radial-gradient(circle at 34% 40%,#ffd27a 0 6%,#ff7a2e 14%,transparent 40%),radial-gradient(circle at 70% 64%,#e2472a 0 10%,#2a0b08 46%),#120605')],
    ['viz','jr','chrome','Liquid chrome',sw('linear-gradient(160deg,#f2ebe4,#8d8581 28%,#e2382f 46%,#2a2422 62%,#d9d0c8 84%)')],
    ['live','bg','storm','Crimson Storm'],['live','bg','neon-city','Neon City'],['live','bg','aurora','Ember Aurora'],['live','bg','matrix','Crimson Matrix'],
    ['live','bg','circuit','Crimson Circuit'],['live','bg','shrine','Crimson Shrine'],['live','bg','hall','Ember Hall'],['live','bg','face-world','Face\u2019s World'],
    ['live','bg','summer','Summer'],['live','bg','ice','Ice'],['live','bg','forge','Forge'],['live','bg','nebula','Nebula'],['live','bg','studio','Studio'],['live','bg','street','Street'],
    ['scenes','bg','heaven','Heaven'],['scenes','bg','hell','Hell'],['scenes','bg','ocean','Open Ocean'],['scenes','bg','hurricane','Hurricane'],['scenes','bg','twister','Twister'],
    ['scenes','bg','beach','Sunset Beach'],['scenes','bg','arctic','Arctic'],['scenes','bg','storm-throne','Storm Throne'],
    ['extras','bg','abyss-club','Abyss Club'],['extras','bg','leviathan-sea','Leviathan Sea'],['extras','bg','helix-tunnel','Helix Tunnel'],['extras','bg','code-hallway','Code Hallway'],
    ['plain','bg','green','Green',sw('#12a53a')],['plain','bg','black','Black',sw('#050404')],
    ['plain','bg','transparent','Clear',sw('repeating-conic-gradient(#3a3432 0 25%,#1c1817 0 50%) 0 0/16px 16px')],
    ['arenas','bg','preset:courtyard','Courtyard',{img:'assets/bg/courtyard.webp'}],['arenas','bg','preset:grove','Grove',{img:'assets/bg/grove.webp'}],['arenas','bg','preset:frostkeep','Frostkeep',{img:'assets/bg/frostkeep.webp'}]
  ];
  const HW=typeof v.setHostWorld==='function'&&typeof L.hostWorldKnown==='function';      // HOST WORLDS: this window can put a Mask world behind a host
  const ITEMS=RAW.map(([group,type,id,name,x={}])=>{
    const hero=type==='bg'&&L.BACKGROUNDS.includes(id);
    const mask=type==='bg'?L.maskBgKnown(id):type==='viz'?L.MASK_VISUALIZERS.includes(id):(L.MASK_VISUALS||[]).includes(id);
    // HOST WORLDS: behind a host through the world layer (a world that is not one of the host's own plates / venues; every Visualizer and Journey visual)
    const layer=!!HW&&mask&&!hero&&(type==='bg'?L.hostWorldKnown(id):true);
    return {group,type,id,name,key:type+':'+id,hero,mask,layer,tag:x.tag||'',swatch:x.swatch||'',img:x.swatch?'':x.img||T+id+'.webp'};
  }).filter(w=>w.hero||w.mask);
  const BY=new Map(ITEMS.map(w=>[w.key,w]));
  const groupOf=id=>GROUPS.find(g=>g[0]===id);
  const MODES=[['off','Off'],['song','Every song'],['2','Every 2 min'],['5','Every 5 min'],['beat','On the beat']];

  // ---------------------------------------------------------------- what he saved
  const KEY='rv-worlds-auto-1';
  let mode='off',picks={};
  try{const s=JSON.parse(localStorage.getItem(KEY)||'{}')||{};
    if(MODES.some(m=>m[0]===s.mode))mode=s.mode;
    if(s.picks&&typeof s.picks==='object')for(const k of Object.keys(s.picks))if(BY.has(k))picks[k]=s.picks[k]===true;
  }catch{/* nothing saved */}
  if(mode==='beat'&&!v.settings.shuffle)mode='off';      // the Shuffle is the window's own setting: never armed from here at start
  const store=()=>{try{localStorage.setItem(KEY,JSON.stringify({mode,picks}));}catch{/* this session only */}};
  const canTick=w=>w.type!=='jr';
  const ticked=w=>canTick(w)&&(w.key in picks?picks[w.key]:!!groupOf(w.group)[3]);

  // ---------------------------------------------------------------- what is on now
  const cam=()=>!!isCam();
  const onMask=()=>!!v.settings.mask;
  function nowState(){
    const s=v.settings;let sh=null;
    try{sh=v.shown?.()||null;}catch{sh=null;}
    const m=onMask();
    const hw=!m&&HW?s.hostWorld||'':'';      // HOST WORLDS: the layer behind the host ('' = his own plate / venue)
    const bg=m?(sh?.maskBg||s.maskBg):hw||(sh?.bg||s.bg);
    return {m,hw,hwViz:hw?s.hostViz||'':'',hwJr:hw?s.hostVisual||'':'',bg:bg==='echo3d'?'foundry3d':bg,vizOn:m?(sh?.mode||v.live.mode)==='visualizer':!!(hw&&s.hostViz),viz:m?sh?.viz||s.maskViz:s.hostViz||''};
  }
  const jrOn=id=>!!$('dkJr-'+id)?.classList.contains('on');
  function isOn(w,st){
    if(cam())return false;
    if(w.type==='bg')return w.id===st.bg;
    if(w.type==='viz')return st.vizOn&&w.id===st.viz;
    return st.m?jrOn(w.id):st.hwJr===w.id;
  }
  const plays=w=>onMask()?w.mask:(w.hero||w.layer);      // can play behind whoever is on stage, without changing who that is

  // ---------------------------------------------------------------- a pick
  let holdUntil=0,nextAt=0,songKey='',due=false;
  const song=()=>{const t=($('rdSong')?.textContent||'').trim();return t&&t!=='No track selected'?t:'';};
  const period=()=>mode==='2'?120000:mode==='5'?300000:0;
  const arm=()=>{nextAt=performance.now()+period();};
  function apply(w){
    if(w.type==='bg'){
      if(onMask()){v.setMaskBg(w.id);if(v.live.mode==='visualizer'&&!hand)v.setMode('face');}
      else if(w.hero)v.setBg(w.id);      // the host's own plate / venue (this clears the world layer)
      else return v.setHostWorld(w.id,'','')!==false;      // HOST WORLDS: the world alone behind the host
    }else if(!onMask()&&w.layer){      // HOST WORLDS: a Visualizer / Journey visual behind the host, over the world that is on (black when none is)
      const under=v.settings.hostWorld||'black';
      return v.setHostWorld(under,w.type==='viz'?w.id:'',w.type==='jr'?w.id:'')!==false;
    }else if(w.type==='viz'){v.setMaskViz(w.id);v.setMode('visualizer');}
    else{const pad=$('dkJr-'+w.id);if(!pad||pad.disabled){notify(pad?.querySelector('small')?.textContent||'Journey visuals need the Mask on stage and the portrait started.');return false;}pad.click();}
    return true;
  }
  let hand=false;
  function pick(key){
    const w=BY.get(key);if(!w)return;
    if(cam()){notify('Face Cam shows your camera picture. Choose a host or a mask, then a world.');return;}
    hand=true;
    try{
      window.RVSceneDesk?.touched();
      if(!plays(w)){
        if(onMask()){notify(w.name+' is a plate for the 3D hosts. Choose a host first.');return;}
        // a Mask world while a host is on stage: the Mask goes on stage in that world (the hosts stand in the venues)
        v.setCharacter('mask');
        if(!apply(w))return;
        notify(w.name+' plays behind the Mask, so the Mask is on stage now. The Hosts tab brings your host back.');
      }else if(!apply(w))return;
      holdUntil=performance.now()+360000;songKey=song();due=false;arm();      // his pick wins: the rotation waits for the next song
    }finally{hand=false;}
    paint();
  }

  // ---------------------------------------------------------------- the rotation
  let status='';
  const pool=()=>ITEMS.filter(w=>ticked(w)&&plays(w));
  function holdVenueTimer(){      // the older "Change venue" timer never runs beside this one
    const old=document.querySelector('#rvSceneDesk select');
    if(old&&old.value!=='0'){old.value='0';old.dispatchEvent(new Event('change',{bubbles:true}));}
  }
  function setMode(next){
    if(!MODES.some(m=>m[0]===next))return;
    const was=mode;mode=next;
    if(mode==='beat'){
      if(!onMask()){mode=was==='beat'?'off':was;notify('On the beat is the Mask\u2019s Shuffle. Choose a mask first, or use Every song.');paint();return;}
      v.setShuffle(true);
    }else if(was==='beat'&&v.settings.shuffle)v.setShuffle(false);
    if(mode!=='off'){holdVenueTimer();try{v.claim();}catch{/* the next press claims */}}
    holdUntil=0;due=false;songKey=song();arm();store();paint();
  }
  function step(){
    const st=nowState(),list=pool();
    if(list.length<2)return false;
    let i=st.vizOn?list.findIndex(w=>w.type==='viz'&&isOn(w,st)):-1;      // a visualizer that is on is where the turn stands
    if(i<0)i=list.findIndex(w=>isOn(w,st));
    const next=()=>apply(list[(i+1)%list.length]);return v.byItself?v.byItself(next):next();      // no pick of the host
  }
  function tick(){
    const now=performance.now(),s=v.settings;
    if(mode==='beat'&&!s.shuffle){mode='off';store();}      // he switched the Shuffle off on its own card
    const sk=song();
    if(sk!==songKey){songKey=sk;if(sk){holdUntil=0;if(mode==='song')due=true;}}
    status='';
    if(mode==='off')return;
    holdVenueTimer();
    if(mode==='beat'){status=onMask()?'Shuffle to the beat is changing the Mask\u2019s looks.':'On the beat waits for the Mask.';return;}
    const list=pool();
    if(cam()){status='Paused in Face Cam.';if(period())arm();return;}
    if(s.shuffle&&onMask()){status='Shuffle to the beat is on: the timer waits.';if(period())arm();return;}
    if(list.length<2){status='Tick two or more worlds that play behind '+(onMask()?'the Mask':'this host')+'.';return;}
    if(now<holdUntil){status='Your pick stays for this song.';if(period())arm();return;}
    if(period()&&now>=nextAt)due=true;
    if(!due){status=mode==='song'?'Next world when the next song starts · '+list.length+' ticked.':'Next world in '+Math.max(1,Math.ceil((nextAt-now)/60000))+' min · '+list.length+' ticked.';return;}
    const ack=s.mask?v.st?.maskAck:v.st?.heroAck,stamp=s.mask?v.st?.maskAckAt:v.st?.heroAckAt;
    if(!(v.panel?.active&&v.live?.on&&ack&&now-stamp<3700)){status='Waiting for the portrait.';return;}
    const orb=ack.galaxy;
    const busy=!!(ack.reviewMoment?.busy||ack.mochi?.busy||ack.mochi?.held||ack.mochi?.squeezed||orb?.held||orb?.flying||orb?.leaving||
      (orb?.phase&&!['none','hold'].includes(orb.phase))||ack.costume?.kiss?.active||(ack.missiles?.flying||0)>0||ack.v8?.fight||ack.venue?.changing);
    if(busy){status='Waiting for the current effect.';return;}
    due=false;arm();step();
  }

  // ---------------------------------------------------------------- the markup
  const tile=(w,tick)=>`<div class="wp-tile" data-wkey="${w.key}"${w.swatch?` style="--wp-art:${w.swatch.replace(/"/g,'&quot;')}"`:''}>
    <button type="button" data-world="${w.key}" aria-pressed="false" title="${w.name}">${w.swatch?'<i class="wp-art"></i>':`<img draggable="false" alt="" src="${w.img}">`}<span>${w.tag?`<small>${w.tag}</small>`:''}${w.name}</span><em>On now</em><u>Mask</u></button>
    ${tick&&canTick(w)?`<label class="wp-tick" title="Tick to include ${w.name} in Auto worlds"><input type="checkbox" data-wtick="${w.key}" aria-label="${w.name} in Auto worlds"><b></b></label>`:''}</div>`;
  const options=MODES.map(([k,n])=>`<option value="${k}">${n}</option>`).join('');
  const quick=ITEMS.filter(w=>['venues','fly'].includes(w.group));
  const html=`<div class="wp" id="wpRoot">
    <div class="wp-now"><div class="wp-nowart" id="wpNowArt"></div><div class="wp-nowtext"><small>World on now</small><b id="wpNowName">-</b><em id="wpNowKind"></em></div>
      <button type="button" class="wp-open" data-wact="open" title="Every world, background and visualizer">All worlds<b>${ITEMS.length}</b></button></div>
    <label class="wp-auto">Auto worlds<select id="wpAuto" aria-label="Change the world automatically">${options}</select></label>
    <p class="wp-note" id="wpNote" role="status"></p>
    <div class="wp-grid wp-quick">${quick.map(w=>tile(w,false)).join('')}</div>
    <select id="mxAuto" hidden aria-hidden="true" tabindex="-1"><option value="0">Manual</option><option value="5">5 minutes</option><option value="10">10 minutes</option></select>
  </div>`;
  const drawer=document.createElement('aside');
  drawer.className='wp-drawer';drawer.id='wpDrawer';drawer.hidden=true;drawer.setAttribute('aria-label','All worlds');
  drawer.innerHTML=`<header><h2>All worlds <small>${ITEMS.length} · press one to put it on stage</small></h2>
      <label class="wp-auto">Auto worlds<select id="wpAuto2" aria-label="Change the world automatically">${options}</select></label>
      <span class="wp-legend"><b></b>ticked = in Auto worlds</span>
      <p class="wp-note" id="wpNote2" role="status"></p>
      <button type="button" class="wp-close" data-wact="close">Close</button></header>
    <div class="wp-body">${GROUPS.map(([id,title,sub,,closed])=>{
      const list=ITEMS.filter(w=>w.group===id);if(!list.length)return '';
      const grid=`<div class="wp-grid">${list.map(w=>tile(w,true)).join('')}</div>`;
      return closed?`<details class="wp-group" data-wgroup="${id}"><summary><h3>${title}<small>${list.length} · ${sub}</small></h3></summary>${grid}</details>`:
        `<section class="wp-group" data-wgroup="${id}"><h3>${title}<small>${list.length} · ${sub}</small></h3>${grid}</section>`;
    }).join('')}</div>`;
  root.append(drawer);

  function place(){      // beside the portrait when it sits at the right, so he sees the stage change
    const r=root.getBoundingClientRect(),head=root.querySelector('.rd-main')?.getBoundingClientRect(),mon=root.querySelector('.rd-monitor')?.getBoundingClientRect();
    const foot=root.querySelector('.rd-bottom')?.getBoundingClientRect();
    drawer.style.top=Math.round((head?head.bottom-r.top:0)+6)+'px';
    drawer.style.bottom=Math.round((foot&&foot.height?r.bottom-foot.top:0)+6)+'px';
    const beside=mon&&mon.width>0&&mon.left-r.left>r.width*.5;
    drawer.style.right=(beside?Math.round(r.right-mon.left+6):8)+'px';
  }
  function open(on){
    if(on)place();
    drawer.hidden=!on;
    if(on){paint();drawer.querySelector('.wp-close')?.focus({preventScroll:true});}
  }
  root.addEventListener('click',e=>{
    const act=e.target.closest('[data-wact]');
    if(act){open(act.dataset.wact==='open');return;}
    const b=e.target.closest('button[data-world]');
    if(b&&!b.disabled)pick(b.dataset.world);
  });
  root.addEventListener('change',e=>{
    const t=e.target;
    if(t.id==='wpAuto'||t.id==='wpAuto2')setMode(t.value);
    else if(t.dataset?.wtick&&BY.has(t.dataset.wtick)){picks[t.dataset.wtick]=!!t.checked;store();paint();}
  });
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!drawer.hidden){e.stopPropagation();open(false);}});
  root.addEventListener('rdpage',()=>open(false));
  window.addEventListener('resize',()=>{if(!drawer.hidden)place();});

  // ---------------------------------------------------------------- paint
  let artKey='';
  function paint(){
    const box=$('wpRoot');if(!box)return;
    const st=nowState(),c=cam(),m=st.m;
    let on=null;
    for(const el of root.querySelectorAll('.wp-tile')){
      const w=BY.get(el.dataset.wkey),b=el.firstElementChild,is=isOn(w,st);
      if(is&&(!on||w.type!=='bg'))on=w;
      select(b,is);
      const other=!c&&!plays(w);      // plays behind the other kind of host
      if(el.dataset.other!==String(other))el.dataset.other=String(other);
      const off=c||(m&&!w.mask);
      if(b.disabled!==off)b.disabled=off;
      const box2=el.querySelector('input');
      if(box2){const t=ticked(w);if(box2.checked!==t)box2.checked=t;}
    }
    content($('wpNowName'),c?'Your camera':on?on.name:'-');
    content($('wpNowKind'),c?'Face Cam':on?groupOf(on.group)[1]:'');
    const key=c?'cam':on?on.key:'';
    if(artKey!==key){artKey=key;const a=$('wpNowArt');a.style.background=on&&!c?(on.swatch||`center/cover url("${on.img}")`):'#1a1514';}
    const beatOk=m&&!c;
    for(const id of ['wpAuto','wpAuto2']){
      const sel=$(id);if(!sel)continue;
      if(document.activeElement!==sel&&sel.value!==mode)sel.value=mode;
      const o=sel.querySelector('option[value=beat]');
      if(o.disabled!==!beatOk&&mode!=='beat')o.disabled=!beatOk;
      content(o,beatOk||mode==='beat'?'On the beat':'On the beat (Mask)');
    }
    const note=status||(mode==='off'?'Pick a world, or let Auto worlds change it for you.':'');
    content($('wpNote'),note);content($('wpNote2'),note);
    box.dataset.auto=mode;drawer.dataset.auto=mode;
  }
  setInterval(()=>{try{tick();if(!root.hidden)paint();}catch(e){console.warn('[worlds] the rotation skipped a turn',e);}},1000);
  return Object.freeze({html,paint,open,pick,setMode,state:()=>({mode,ticked:ITEMS.filter(ticked).map(w=>w.key),count:ITEMS.length,status,items:ITEMS.map(w=>({key:w.key,name:w.name,group:w.group,hero:w.hero,mask:w.mask}))})});
};
