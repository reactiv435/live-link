// SHOW 3.1 PERFORM PADS (window.RVPerformPads). GPT's Studio-31 pad pieces inside the twin deck:
//   * Hand effects as picture pads with a lit timer (they press the desk's own Off / Flow / Fire keys)
//   * Worlds: ON SCREEN / NEXT cards, a transition select and one Take key (tapping a room chooses NEXT, it does not switch)
//   * Mochi front row pads (Cheer, Pile on me, Jump at me, test Mochi, Quick bite, Let go), practice gifts + Host wave / Hold pose
//   * the tier, taps and chat line under the stage monitor
// Every pad presses a control that already exists. A pad with nothing real behind it is shown calm and disabled with a
// plain reason; it never pretends. Nothing here switches an avatar, and nothing starts by itself.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module&&module.exports)module.exports=api;
  else{root.RVPerformPads=api;try{api.boot(root)}catch(e){/* the desk works without these pads */}}
})(typeof self!=='undefined'?self:globalThis,function(){
'use strict';
const ROOMS=[['foundry3d','Foundry'],['willow3d','Willow']];
const FILMS=[['prism','Prism sweep'],['velvet','Velvet fade'],['atom','Atom iris']];
const TIERS=['','Warming up','Heating up','On fire','Epic','Legendary','Mythic'];
const LOAD_MS=9000;

// ---- pure rules (node-tested) ----
/** which hand-effect pad is lit: 'fire' | 'space' | 'flow' (hands ready, no pad) | '' */
function fxLit(mode){return mode==='fire'||mode==='space'||mode==='flow'?mode:'';}
/** the hand effects switch: what it shows, and what a press does. On brings back the effect that was on last. */
function fxPower({mode,last,on,group}){
  if(group)return {on:false,next:'off',why:'Off in Group camera'};
  if(mode&&mode!=='off')return {on:true,next:'off'};
  const next=['flow','fire','space','custom'].includes(last)?last:'fire';
  return on?{on:false,next}:{on:false,next,why:'Start the portrait first, then switch hand effects on.'};
}
/** the Take key: its label and whether it may be pressed */
function siteBeat(snapshot,now=Date.now()){
  const song=snapshot?.song,p=song?.playback;
  const fresh=(at,max)=>Number.isFinite(at)&&at<=now+1000&&now-at<max;
  // The top-level player can also be radio or a different submission.
  // Only the exact current project carries a server-matched playback clock.
  return snapshot?.state==='ready'&&snapshot.streamLive===true&&snapshot.playerPlaying===true&&
    fresh(snapshot.at,5500)&&!!song?.id&&Number.isFinite(song.started)&&song.started>0&&
    ['song','audio','video'].includes(song.type)&&song.stage==='playing'&&
    p?.playing===true&&!p.observedOnly&&fresh(p.at,12000);
}
function takeRule({current,next,playing,busy,blocked}){
  const label=playing?'Take on beat':'Take now';
  if(busy)return {label,can:false,why:'Changing rooms.'};
  if(!next)return {label,can:false,why:'Tap a room to line it up as NEXT.'};
  if(next===current)return {label,can:false,why:'That room is already on screen.'};
  if(blocked)return {label,can:false,why:blocked};
  return {label,can:true,why:''};
}
const roomName=k=>(ROOMS.find(r=>r[0]===k)||[])[1]||'';
/** header: "FOUNDRY → WILLOW" */
function route(current,next){const a=roomName(current)||'',b=next&&next!==current?roomName(next):'';return (a&&b?a+' → '+b:b?'Next: '+b:a||'Room change').toUpperCase()}
/** after a Take: 'wait' | 'done' | 'failed' | 'unknown' (no stage answer, so nothing is claimed) */
function takeState({want,venue,fresh,elapsed}){
  if(fresh&&venue&&venue.id===want&&venue.state==='ready'&&!venue.changing)return 'done';
  if(elapsed<LOAD_MS)return 'wait';
  return fresh&&venue?'failed':'unknown';
}
/** Front row actions follow the stage, including real and practice guests. */
function mochiRule(id,s){
  const none='No Mochi on stage yet. They arrive with your viewers.';
  if(id==='cheer')return s.cheer?{can:true,why:''}:{can:false,why:s.cheerWhy||'Press Start Mochi voices on the Crowd bank first.'};
  if(id==='pile'||id==='pop'){            // busy is no refusal: the press waits for its turn
    if(!s.on)return {can:false,why:'Start the portrait first.'};
    if(!s.link)return {can:false,why:'The stage is not connected yet.'};
    if(!s.n)return {can:false,why:none};
    if(s.held)return {can:false,why:'Put the Mochi you hold back first.'};
    return {can:true,why:''};
  }
  if(id==='guest')return s.practiceCan?{can:true,why:'',practice:true}:{can:false,why:s.practiceWhy||'Practice guests are refused while your room is live.',practice:true};
  if(id==='bite'){
    if(!s.on)return {can:false,why:'Start the portrait first.'};
    if(!(s.controlLink??s.link))return {can:false,why:'The stage is not connected yet.'};
    if(s.responding===false)return {can:false,why:'Waiting for the stage to confirm the guest and your face.'};
    if(!s.n)return {can:false,why:s.practiceCan?'Bring out a test Mochi first.':none};
    if(s.touch==='off')return {can:false,why:'Turn on pickup in the Mochi header.'};
    if(s.biteReady!==true)return {can:false,why:s.busy||s.touch==='paused'?'Finish the current move first.':'Keep your face in view with a free or held Mochi.'};
    return {can:true,why:''};
  }
  // Release the held guest first, then a perched guest on the next press.
  if(id==='release'){
    if(!s.held&&!s.perched)return {can:false,why:'Nothing is held. Pick a Mochi up first; this drops it back to its seat.'};
    if(!s.link)return {can:false,why:'The stage is not connected yet.'};
    return {can:true,why:''};
  }
  if(id==='rose'||id==='heart'||id==='galaxy'){
    if(!s.on)return {can:false,why:'Start the portrait first.'};
    if(s.roomLive)return {can:false,why:'Off while your room is live. Real gifts only.'};
    return s.giftKey?{can:true,why:'',practice:true}:{can:false,why:'Test gifts are not loaded on this desk.',practice:true};
  }
  if(id==='here'||id==='emoji'||id==='roll'||id==='bye'){
    if(!s.on)return {can:false,why:'Start the portrait first.'};
    if(s.roomLive)return {can:false,why:'Off while your room is live. Real viewers only.'};
    return s.viewerKey?{can:true,why:'',practice:true}:{can:false,why:'Practice only.',practice:true};
  }
  if(id==='wave'||id==='hold')return {can:false,why:'Not recorded yet for your hosts. The six dance pads above are the fitted moves.'};
  return {can:false,why:''};
}
/** a pressed Pile or Mochi jump, until the stage has answered: 'wait' | 'done' | 'again' (ask once more) | 'refused' */
function pressState({why,fresh,since,sent}){
  if(!fresh)return sent>3500?'refused':'wait';
  if(!why)return 'done';
  return since>9000?'refused':sent>=1000?'again':'wait';
}
const clock=s=>s<60?s+'s':Math.floor(s/60)+':'+String(s%60).padStart(2,'0');

// ---- pictures (inline, no new asset files) ----
const fireArt='<svg viewBox="0 0 96 44" aria-hidden="true"><defs><linearGradient id="ppg-fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3b1f"/><stop offset="1" stop-color="#ffd24a"/></linearGradient></defs><path d="M48 3c3 9 14 12 14 24a14 14 0 0 1-28 0c0-6 4-9 6-13 1 4 3 6 5 6 2-5 1-11 3-17Z" fill="url(#ppg-fire)"/><path d="M48 24c2 4 6 5 6 10a6 6 0 0 1-12 0c0-4 4-6 6-10Z" fill="#fff3c4"/></svg>';
const spaceArt='<svg viewBox="0 0 96 44" aria-hidden="true"><g transform="rotate(-25 48 22)"><ellipse cx="48" cy="22" rx="34" ry="10" fill="none" stroke="#80d8ff" stroke-width="2.4"/><circle cx="48" cy="22" r="14" fill="#5542b8"/><path d="M14 22a34 10 0 0 0 68 0" fill="none" stroke="#c0f4ff" stroke-width="3.5"/><circle cx="45" cy="17" r="7" fill="#a3abff"/><circle cx="76" cy="16" r="3" fill="#fff"/></g></svg>';
const offArt='<svg viewBox="0 0 96 44" aria-hidden="true"><circle cx="48" cy="22" r="15" fill="none" stroke="currentColor" stroke-width="4"/><path d="M38 12 58 32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
const mochi=(extra='')=>`<svg viewBox="0 0 96 44" aria-hidden="true"><ellipse cx="40" cy="12" rx="4.5" ry="9" fill="#fff" transform="rotate(-12 40 12)"/><ellipse cx="56" cy="12" rx="4.5" ry="9" fill="#fff" transform="rotate(12 56 12)"/><ellipse cx="48" cy="29" rx="19" ry="14" fill="#fff"/><circle cx="41" cy="27" r="2.2" fill="#2a1d24"/><circle cx="55" cy="27" r="2.2" fill="#2a1d24"/><ellipse cx="37" cy="32" rx="3" ry="1.8" fill="#ff9dbb"/><ellipse cx="59" cy="32" rx="3" ry="1.8" fill="#ff9dbb"/>${extra}</svg>`;
const gem=d=>'<svg viewBox="0 0 96 44" aria-hidden="true">'+d+'</svg>';
const GIFTS=[
  ['rose','Test Rose',gem('<path d="M48 24v17M48 34l10-5" stroke="#4fbf6b" stroke-width="3.4" stroke-linecap="round"/><path d="M48 26c-11 0-14-8-11-17 3 3 5 3 6 1 2-5 8-5 10 0 1 2 3 2 6-1 3 9 0 17-11 17Z" fill="#e0193a"/><path d="M43 14c3 5 8 5 11 0" fill="none" stroke="#ff9aa8" stroke-width="2"/>'),'#ff5d7a'],
  ['heart','Test Heart',gem('<path d="M48 40C22 24 29 5 41 8c4 1 7 5 7 8 0-3 3-7 7-8 12-3 19 16-7 32Z" fill="#ff3f6e"/><path d="M36 14q3-4 6-2" fill="none" stroke="#ffd3df" stroke-width="3" stroke-linecap="round"/>'),'#ff7fa6'],
  ['galaxy','Test Galaxy',gem('<g transform="rotate(-18 48 22)"><ellipse cx="48" cy="22" rx="33" ry="11" fill="#3b1f86"/><ellipse cx="48" cy="22" rx="21" ry="6.5" fill="#a45cff"/><ellipse cx="48" cy="22" rx="8" ry="4" fill="#fff0ff"/></g><circle cx="22" cy="9" r="1.8" fill="#fff"/><circle cx="77" cy="34" r="2" fill="#ffd98a"/>'),'#a98bff']];
const VIEWERS=[['here','Comment'],['emoji','Emoji'],['roll','Roll call'],['bye','Bye']];
const MOCHI=[
  ['guest','Bring out a test Mochi',mochi('<rect x="62" y="4" width="30" height="12" rx="6" fill="#ffd24a"/><text x="77" y="13" font-size="8" font-weight="800" text-anchor="middle" fill="#2a1d24">TEST</text>')],
  ['release','Let go',mochi('<path d="M76 34V14M68 22l8-8 8 8" fill="none" stroke="#8fd2ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>')],
  ['cheer','Cheer',mochi('<path d="M14 10l3 6M82 10l-3 6M10 22h6M80 22h6" stroke="#ffd24a" stroke-width="3" stroke-linecap="round"/>')],
  ['pile','Pile on me',mochi('<ellipse cx="22" cy="34" rx="11" ry="8" fill="#ffe3ee"/><ellipse cx="74" cy="34" rx="11" ry="8" fill="#e3f1ff"/>')],
  ['pop','Jump at me',mochi('<path d="M18 8l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1ZM78 6l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z" fill="#ffd24a"/>')],
  ['bite','Bite',mochi('<path d="M70 14a10 10 0 1 1 0 18l5-4-5-5 5-5Z" fill="#ff5d7a"/>')]];
const figure=(arm)=>`<svg viewBox="0 0 96 44" aria-hidden="true"><g stroke="currentColor" stroke-width="5" stroke-linecap="round" fill="none"><circle cx="48" cy="9" r="5" fill="currentColor" stroke="none"/><path d="M48 16v14M48 30l-7 12M48 30l7 12M48 20l-12 6"/>${arm}</g></svg>`;
const pad=(group,id,name,art,hue)=>`<button type="button" class="pp-pad" data-pp="${group}:${id}" style="--hue:${hue}" aria-pressed="false"><span class="pp-art">${art}</span><span class="pp-name">${name}</span><b class="pp-sec" hidden></b><small class="pp-why"></small><i class="pp-bar" aria-hidden="true"></i></button>`;

// This setting belongs to the paired host on this computer. A missing
// account scope permits a temporary preview, never a shared saved setting.
const layouts=new WeakMap();
function crowdLayout(win,change){
  if(!win)return 'wide';
  const id=win.__vt?.st?.srv?.lookScope;
  const scope=typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)?id:'';
  const key=scope&&'rv.mochi.layout.v1.'+scope;
  let state=layouts.get(win);
  if(!state||state.key!==key){
    state={key,choice:'wide',saved:false};layouts.set(win,state);
    if(key)try{
      const saved=win.localStorage.getItem(key);
      if(saved==='clear'||saved==='wide'){state.choice=saved;state.saved=true}
      else state.fresh=true;
    }catch{}
  }
  if(change==='wide'||change==='clear'){
    state.choice=change;state.saved=false;state.fresh=false;
    if(key)try{win.localStorage.setItem(key,change);state.saved=true}catch{}
  }
  return state.choice;
}
function crowdChoice(win,select,feedback){
  const chosen=crowdLayout(win),live=feedback?.layout;
  const pending=(feedback?.n>0||feedback?.test>0)&&(live==='wide'||live==='clear')&&chosen!==live;
  const suffix=pending?' · next':'';
  for(const o of select.options){
    const text=(o.value==='wide'?'Wide crowd':'Keep chat clear')+(o.value===chosen?suffix:'');
    if(o.textContent!==text)o.textContent=text;
  }
  if(select.value!==chosen)select.value=chosen;
  const tip=(pending?'Queued until the crowd clears. ':'Choose where guests stand. Changes wait until the crowd clears. ')+
    (layouts.get(win)?.saved?'Saved on this PC for this host.':layouts.get(win)?.fresh?'Wide crowd is the default.':'This session only.');
  if(select.title!==tip)select.title=tip;
}
// The guest must advertise a fresh anchored mouth. A Mask's song-cover
// command is independent and never substitutes for the selected creature.
const TOUCH_TEXT={off:'Pickup off',paused:'Paused',waiting:'Pickup on',show_hand:'No hand',open:'Hand seen',aim:'Aiming',ready:'In reach',pinching:'Pinching',held:'Held',squeezed:'Squeezed',hit:'Bopped',chewing:'Chewing',spit:'Released',perched:'Perched'};
function touchText(grip,touch){
  return grip==='on'&&(Object.hasOwn(TOUCH_TEXT,touch))?TOUCH_TEXT[touch]:({group:'Not in Group camera',off:'Pickup off',set:'Pickup on',paused:'Paused',on:'Pickup on'}[grip]||'Waiting');
}
// One empty reading is not "No hand": the label waits a moment, as the Hands label does.
const steadyHand=(v,ack)=>{const n=ack?.trackedHands===0?v.handsShown?.(0):0;return n>0?{...ack,trackedHands:n}:ack;};
function handReadout(mode,ack,fast){
  if(!mode||mode==='off')return 'Off';
  if(!ack)return 'Waiting';
  if(ack.dance?.handsBlocked)return 'Dancing';
  const fire=fast||ack.fireState;
  const n=Number.isInteger(ack.trackedHands)?ack.trackedHands:fire?.hands;
  if(ack.mochi?.held)return 'Holding';
  if(ack.mochi?.busy)return 'Mochi';
  if(ack.spell?.kind==='drawing')return 'Drawing';
  if(ack.spell?.kind==='pointing')return ack.spell.ready===true?'Draw now':'Hold still';
  if(ack.spell?.kind==='fire')return 'Fire';
  if(ack.spell?.kind==='lightning')return 'Lightning';
  if(ack.spell?.kind==='void')return 'Orbs';
  if(ack.spell?.kind==='star')return 'Transform';
  if(ack.spell?.kind==='mech')return 'Robot';
  if(ack.spell?.kind==='vanish')return 'Vanished';
  if(ack.spell?.kind==='space')return 'Space';
  if(ack.spell?.kind==='wings')return 'Hold wings';
  if(mode==='fire'&&['clap','released'].includes(fire?.phase))return fire.phase==='clap'?'Clap':'Cast';
  if(ack.cameraFx?.on&&!ack.cameraFx?.tracking)return 'No face';
  if(n===0)return 'No hand';
  if(mode==='fire'){
    if(fire?.phase==='charging')return 'Fire '+Math.round(100*Math.max(0,Math.min(1,Number(fire.charge)||0)))+'%';
    if(fire?.phase==='loaded')return 'Charged';
    if(fire?.phase==='blocked')return 'Paused';
    if(fire?.phase==='unavailable')return 'Waiting';
    if(fire?.phase==='lit')return 'Palm lit';
    if(fire?.phase==='lift')return 'Lifting';
  }
  return n===1?'1 hand':n===2?'2 hands':'Check';
}
const CUE_NAMES={peek:'Mochi out of my head',heat:'Steam',huh:'Confused',sly:'Horns',glee:'Sparkle',laugh:'Laugh',shock:'Shock',tears:'Tears',wink:'Wink',joy:'Smile',wow:'Surprise',sad:'Frown',puff:'Puff'};
const FACE_KEYS=[
  ['peek','#ff9abb','M4 21V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v14M7 19v-3a5 5 0 0 1 1-3c-3-7 2-7 3-1h2c1-6 6-6 3 1a5 5 0 0 1 1 3v3M10 16v.3M14 16v.3M3 21h18'],
  ['tears','#62c7ff','M8 3Q2 11 2 14a6 6 0 0 0 12 0Q14 11 8 3ZM5 14q0 3 3 3M18 2q-3 5-3 7a3 3 0 0 0 6 0q0-2-3-7Z'],
  ['sly','#cc9fff','M2 4q0 6 2 9a8 8 0 1 0 16 0q2-3 2-9l-5 5a10 10 0 0 0-10 0ZM7 13l2 1m8-1-2 1m-6 3q3 2 6 0'],
  ['heat','#ff8558','M3 17q9 6 18 0M5 14c-4-5 4-6 0-10M12 14c-4-5 4-6 0-12M19 14c-4-5 4-6 0-10'],
  ['huh','#ffca61','M6 7a5.5 5.5 0 1 1 9 4c-2 1-4 2-4 5M11 20v.4M19 12q5 0 2 3l-2 2M19 20v.4'],
  ['glee','#71ebcb','M10 2q0 9 8 10-8 1-8 10 0-9-8-10 8-1 8-10ZM19 2v6m-3-3h6m-3 11v5m-2-2.5h4'],
  ['laugh','#ffd079','M3 4v16M3 12h7M10 4v16M14 20l4-16 4 16M15.4 14.5h5.2'],
  ['shock','#ff5b6e','M12 7v6M12 16.4v.4M12 1v2.4M12 20.6V23M1 12h2.4M20.6 12H23M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M19.8 4.2l-1.7 1.7M5.9 18.1l-1.7 1.7']
];
function cameraRule(id,cam,on){
 const stopping=id==='tears'&&cam?.tearsLeft>0;
 const active=!!(stopping||cam?.cue===id);
 const label=stopping?'Stop '+cam.tearsLeft+'s':CUE_NAMES[id];
 const why=!on?'Start the portrait first.':!cam?.on?'Waiting for Face Cam.':stopping?'':cam.waiting?'Waiting for tracking.':!cam.tracking?'Bring your face into view.':
   !cam.reaction||!cam.boost?'Turn on Stage faces above the pads.':
   (!(['peek','glee','laugh','shock'].includes(id)?cam.peekReady:cam.stageReady)?'Finish the current move first.':'');
 return {can:!why,on:active,why,label};
}
function pictureTarget(s) {
  return !s.mask?s.character:s.camMode?'camera':'mask:'+(s.maskStyle||'classic');
}
// Buttons follow the receiving picture, including transitions between masks.
// The crowd monitor has a separate socket. Its latency says nothing about
// commands on the host link, so the latter is checked independently.
function pictureAck(v,now) {
  const st=v.st||{},s=v.settings,k=s.mask?'maskAck':'heroAck',ack=st[k];
  const age=now-st[k+'At'];
  if(!v.live.on||!st.relay||!ack||!(age>=0&&age<2200))return null;
  const target=pictureTarget(s);
  if(s.mask){
    const still=!s.camMode&&ack.prepare?.presenting===true&&ack.prepare.step==='live'&&
      v.deskTracking?.(ack,v.tracker?.()?.stats)?.ready;
    if(ack.stageLook!==target||!ack.ok||!ack.drawn||(ack.prepare?.moving===false&&!still))return null;
  }else if(!ack.on||!ack.ready||ack.character!==target)return null;
  return ack;
}
const groupCam=v=>!!(v.settings?.mask&&v.settings.camMode&&v.settings.groupCam);
function pickupState(v,ack){
  if(groupCam(v))return 'group';                           // nobody's hands are read
  if(v.settings.mochiPickup===false)return 'off';
  if(!v.live?.on)return 'set';
  const painted=v.settings.mask?ack?.ok&&ack.drawn:
    ack?.on&&ack.ready&&ack.character===v.settings.character;
  if(!painted)return 'set';
  const m=ack.mochi;
  if(ack.dance?.handsBlocked||['playing','ending'].includes(ack.dance?.state)||
      m?.pickupEnabled===false||m?.stale||m?.error)return 'paused';
  return m?.pickupEnabled===true&&(m.n>0||m.test>0)?'on':'set';
}
function boot(win){
  const doc=win.document;if(!doc)return;
  let tries=0;
  const wait=win.setInterval(()=>{
    const root=doc.getElementById('rdLive'),v=win.__vt;
    if(root&&v&&root.querySelector('.rd-short .rd-modes')&&root.querySelector('[data-bankbody=dance]')){win.clearInterval(wait);try{mount(win,root,v)}catch(e){win.console?.error?.('perform-pads',e)}}
    else if(++tries>150)win.clearInterval(wait);
  },200);
}

function mount(win,root,v){
  const doc=win.document,q=(s,el=root)=>el.querySelector(s);
  const say=m=>{const h=doc.getElementById('rdHelp');if(h){h.textContent=m;h.dataset.pp=String(Date.now())}try{root.__rvNotify?.(m)}catch(e){}};
  root.classList.add('pp-on');

  // ---- hand effects (monitor column) ----
  const fx=doc.createElement('div');fx.className='pp-group pp-fx';fx.setAttribute('role','group');fx.setAttribute('aria-label','Hand effects');
  fx.innerHTML='<h3>Hand effects <button type="button" class="pp-signal" title="Open Gestures &amp; powers in Troubleshoot">Check</button><button type="button" class="pp-switch" role="switch" data-pp="fx:power" aria-checked="false" aria-label="Hand effects"><i aria-hidden="true"></i><b>Off</b></button></h3><div class="pp-grid"><button type="button" class="rb-open" data-book><svg class="rb-logo" viewBox="0 0 34 28" aria-hidden="true"><path d="M17 8Q11 4 2 6v17q9-2 15 2 6-4 15-2V6q-9-2-15 2Zm0 0v17"/><path d="m9 10-4 8h8zM27 9l-5 5h5l-5 6"/></svg><b>Spellbook</b><span class="rb-brief">Learn</span><span aria-hidden="true">›</span></button>'+pad('fx','fire','Fire',fireArt,'#ff8a2a')+pad('fx','space','Space',spaceArt,'#84dcff')+'</div>';
  // PLAYTEST 22 item 20: one plain switch. Off stops every hand effect, On brings back the last one used.
  let fxLast='fire';try{fxLast=win.localStorage.getItem('rv-hand-effects-last')||'fire'}catch(e){}
  const power=()=>fxPower({mode:v.handsPending?.()?'pending':v.handMode(),last:fxLast,on:!!v.live.on,group:groupCam(v)});
  const pressPower=()=>{
    const p=power(),key=k=>q('.rd-short [data-do="'+k+'"]');
    if(p.why){say(p.why);return;}
    if(p.on)win.RVSpellDesk?.end?.(v);   // a spell from the field guide stops with the switch too
    // The picture may still think Space is up from last time, so ask for it by name.
    else if(p.next==='space'&&key('space')?.disabled===false)win.RVSpellDesk?.cast?.(v,'space');
    if(p.on){if(v.handsPending?.())v.pickHands('off');else key('off')?.click();say('Hand effects off. Mochi pickup has its own switch.');paint();return;}
    if(p.next==='custom')v.chooseHandMode('custom');else key(p.next)?.click();
    say(v.handMode()==='off'?(key(p.next)?.title||'Hand effects need a host, a mask or Face Cam on stage.'):p.next==='space'?'Hand effects on. Pinch to open Space.':'Hand effects on. Draw a spell, or press Fire or Space.');
    paint();
  };
  const paintPower=(b,mode)=>{
    if(mode!=='off'&&mode!==fxLast){fxLast=mode;try{win.localStorage.setItem('rv-hand-effects-last',mode)}catch(e){}}
    const p=power(),t=p.on?'On':'Off',word=b.querySelector('b');
    if(b.getAttribute('aria-checked')!==String(p.on))b.setAttribute('aria-checked',String(p.on));
    if(word.textContent!==t)word.textContent=t;
    const tip=p.on?'Hand effects are on. Press to switch them off. Mochi pickup has its own switch.':p.why||'Hand effects are off. Press to switch them back on.';
    if(b.title!==tip)b.title=tip;
  };
  const book=win.RVSpellDesk?.bindBook?.({desk:root,fx});
  if(!book)q('[data-book]',fx)?.remove();
  // The next move of a spell the hands are playing. On the desk only.
  const coach=doc.createElement('div');coach.className='pp-coach';coach.hidden=true;coach.setAttribute('role','status');
  coach.innerHTML='<b></b><span class="pp-pips" aria-hidden="true"></span><p></p><button type="button" class="pp-save" hidden>Save empty room</button>';
  fx.append(coach);
  q('.pp-save',coach).addEventListener('click',e=>{if(e.isTrusted&&win.RVSpellDesk?.keepRoom?.(v))coachRoom=Date.now();});
  const offNote=doc.createElement('div');offNote.className='pp-coach pp-off';offNote.hidden=true;offNote.setAttribute('role','status');
  offNote.innerHTML='<b></b><button type="button" class="pp-save"></button>';
  fx.append(offNote);
  offNote.lastElementChild?.addEventListener('click',e=>{if(!e.isTrusted)return;v.drawingOff?.()?.fix();paint();});
  let coachRoom=0,fitting=false,roomAsk=0;
  function paintCoach(ack){
    const s=ack?.room?.state,saving=s==='waiting'||coachRoom&&Date.now()-coachRoom<45000&&s;
    const g=ack?.spell?win.RVSpellDesk?.guide?.(ack.spell):null;
    if(s==='saved'&&coachRoom&&Date.now()-coachRoom>9000)coachRoom=0;
    const invite=!g&&!saving&&s==='none'&&roomAsk>0&&Date.now()-roomAsk<120000;
    const text=v.live.on?g&&ack.spell.kind!=='room'?g.text:saving?win.RVSpellDesk?.saving?.(ack.room):g?.text||(invite?'Save a photo of your empty room for the Vanish spell. Press the key, then step fully out. It counts 3, 2, 1 and stays only in this computer’s memory.':''):'';
    if(coach.hidden===!!text)coach.hidden=!text;
    if(!text)return;
    const name=q('b',coach),line=q('p',coach),pips=q('.pp-pips',coach),save=q('.pp-save',coach),of=g?.of||0,key=of+'/'+(g?.at||0);
    const title=g&&g.of?g.name+' · '+g.at+' of '+g.of:'Vanish';
    if(name.textContent!==title)name.textContent=title;
    if(line.textContent!==text)line.textContent=text;
    if(pips.dataset.at!==key){pips.dataset.at=key;pips.innerHTML=Array.from({length:of},(_,i)=>'<i'+(i<g.at?' class="on"':'')+'></i>').join('');}
    const ask=!saving&&!!g?.save||saving&&s==='none'||invite;if(save.hidden===ask)save.hidden=!ask;
  }
  const signal=fx.querySelector('.pp-signal');
  signal.onclick=()=>root.dispatchEvent(new win.CustomEvent('rv-gesture-guide'));
  q('.rd-short .rd-modes').before(fx);

  // ---- tier / taps / chat (under the stage picture) ----
  const score=doc.createElement('div');score.className='pp-score';score.setAttribute('role','status');
  score.innerHTML='<b data-pp-tier>—</b><span><i data-pp-taps>—</i> taps</span><span><i data-pp-chat>—</i> chat</span>';
  q('.rd-monitor .rd-stage')?.after(score);

  // ---- why the phone is slow (beside the picture, which the Studio layout never shrinks) ----
  const slowNote=doc.createElement('p'),slowWatch=win.RVPhoneRate?.watch?.();
  slowNote.className='pp-rate';slowNote.hidden=true;slowNote.setAttribute('role','status');
  q('.rd-monitor .rd-stage')?.before(slowNote);

  // ---- worlds: ON SCREEN / NEXT + Take (venue tile) ----
  const venue=q('.rd-venue'),places=venue?[...venue.querySelectorAll('.rd-place')]:[];
  let take=null,next='',passing=false,pending=null,site=null;
  if(venue&&places.length){
    venue.classList.add('pp-worlds');

    for(const p of places){const b=doc.createElement('em');b.className='pp-badge';p.append(b)}
    take=doc.createElement('div');take.className='pp-take';
    take.innerHTML='<b class="pp-route"></b><select aria-label="Transition">'+FILMS.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')+'</select><button type="button" data-pp="take">Take now</button><p role="status"></p>';
    venue.append(take);
    // tapping a room lines it up; only Take switches
    root.addEventListener('click',e=>{
      const p=e.target.closest?.('.rd-venue .rd-place');
      if(!p||passing)return;
      e.stopPropagation();e.preventDefault();
      if(p.disabled)return;
      const k=p.dataset.do.slice(6);
      next=k===onScreen()?'':k;note('');paint();
    },true);
    take.querySelector('select').addEventListener('change',e=>{const b=doc.querySelector('#rvSceneDesk [data-switch="'+e.target.value+'"]');if(b)b.click();});
  }
  const film=()=>doc.querySelector('#rvSceneDesk [data-switch][aria-pressed="true"]')?.dataset.switch||'';
  const snap=()=>doc.querySelector('#rvSceneDesk [data-snap]');
  const onScreen=()=>{const s=v.settings,k=s.mask?s.maskBg:s.bg;return ROOMS.some(r=>r[0]===k)?k:''};
  const place=k=>places.find(p=>p.dataset.do==='world-'+k);
  const press=p=>{passing=true;try{p.click()}finally{passing=false}};
  const note=m=>{const p=take?.querySelector('p');if(p&&p.textContent!==m)p.textContent=m};
  function doTake(){
    const playing=siteBeat(site),cur=onScreen(),rule=takeRule({current:cur,next,playing,busy:!!pending,blocked:place(next)?.disabled?(place(next).title||'That room is not available right now.'):''});
    if(!rule.can){note(rule.why);return}
    const s=snap();if(s&&(s.getAttribute('aria-pressed')==='true')!==playing)s.click();   // on the beat only while a song plays
    pending={want:next,prev:cur,at:win.performance.now()};
    press(place(next));next='';note(playing?'Requested on beat.':'');paint();
  }
  win.addEventListener('rv-site-monitor',e=>{site=e.detail||null});

  // ---- Mochi front row + the two host pads (dance bank) ----
  const front=doc.createElement('div');front.className='pp-group pp-mochi';front.setAttribute('role','group');front.setAttribute('aria-label','Mochi front row');
  front.innerHTML='<h3>Mochi <small>front row</small><small class="pp-h-host">host moves</small></h3><div class="pp-grid">'+MOCHI.map(([id,n,art])=>pad('mochi',id,n,art,'#ff9dbb')).join('')+
    pad('host','wave','Host wave',figure('<path d="M48 20l12-6 4-10"/>'),'#39d0c0')+pad('host','hold','Hold pose',figure('<path d="M48 20l14 0"/>'),'#39d0c0')+'</div>'+
    (win.location?.host==='127.0.0.1:8797'?'<div class="pp-grid pp-gifts" role="group" aria-label="Test gifts, practice only">'+GIFTS.map(([id,n,art,h])=>pad('gift',id,n,art,h)).join('')+'</div><div class="pp-grid pp-gifts pp-viewers" role="group" aria-label="Try a viewer, practice only" hidden><b>Try a viewer</b>'+VIEWERS.map(([id,n])=>pad('viewer',id,n,'','#8fd2ff')).join('')+'</div>':'')+'<p class="pp-note" role="status"></p>';
  const pickup=win.location?.host==='127.0.0.1:8797'?doc.createElement('button'):null;
  const layout=pickup?doc.createElement('select'):null;
  const mood=pickup&&win.RVMochiMood?doc.createElement('select'):null;
  if(pickup){
    layout.className='pp-layout';
    layout.setAttribute('aria-label','Mochi crowd layout');
    layout.innerHTML='<option value="wide">Wide crowd</option><option value="clear">Keep chat clear</option>';
    crowdChoice(win,layout);
    front.querySelector('h3 small').replaceWith(layout);
    layout.addEventListener('change',()=>{
      v.claim();crowdLayout(win,layout.value);v.sendAvatar();paint();
      const current=ackNow()?.mochi;
      if((current?.n>0||current?.test>0)&&current.layout&&current.layout!==layout.value)say('New layout starts when the crowd clears.');
    });
    if(mood){
      // Their own control. The gesture sensitivity key says Low, Normal, High.
      mood.className='pp-layout pp-mood';mood.setAttribute('aria-label','Mochi mood');
      mood.title='How much mischief the Mochis make by themselves. Saved for this host.';
      mood.innerHTML='<option value="calm">Calm Mochis</option><option value="lively">Lively Mochis</option><option value="wild">Wild Mochis</option>';
      mood.value=win.RVMochiMood.choice(win);layout.after(mood);
      mood.addEventListener('change',()=>{
        v.claim();win.RVMochiMood.choice(win,mood.value);v.sendAvatar();paint();
        say({calm:'Calm: they sway, smile and stay in their seats.',lively:'Lively: faces, dances, little fights and tomatoes.',wild:'Wild: they bite, climb, fight and throw all show.'}[mood.value]);
      });
    }
    pickup.type='button';pickup.className='pp-pickup';
    pickup.setAttribute('aria-label','Mochi pickup');
    front.querySelector('h3').append(pickup);
    pickup.addEventListener('click',()=>{
      v.claim();v.settings.mochiPickup=v.settings.mochiPickup===false;
      v.save();v.sendAvatar();paint();
    });
  }
  const host=front,frontPads=[...front.querySelectorAll('[data-pp]')];   // kept by reference: the studio layout moves the two host pads beside the dance pads
  // 19 Dec sweep 2 (E5): Host wave / Hold pose have no recorded move on any host, so they could never do anything on a
  // live show. They stay in the page (the studio layout looks them up) but are hidden, with their "host moves" label.
  for(const b of front.querySelectorAll('[data-pp^="host:"]')){b.hidden=true;b.style.display='none';b.setAttribute('aria-hidden','true')}
  {const h=front.querySelector('.pp-h-host');if(h){h.hidden=true;h.style.display='none'}}
  const bank=q('[data-bankbody=dance]');bank.classList.add('pp-bank');bank.append(front);

  // ---- the stage link: the same relayed message the show director sends ({t:'rv-director',do:'mochi'}) and the show state ----
  let sock=null,show=null,showAt=0,retry=0;
  const connect=()=>{retry=0;
    try{sock=new win.WebSocket('ws://'+win.location.host+'/ws')}catch(e){sock=null;retry=win.setTimeout(connect,2500);return}
    sock.onmessage=ev=>{let m;try{m=JSON.parse(ev.data)}catch(e){return}if(m&&m.t==='v8-show'&&m.s&&typeof m.s==='object'){show=m.s;showAt=Date.now()}};
    sock.onclose=()=>{sock=null;if(!retry)retry=win.setTimeout(connect,2500)};
    sock.onerror=()=>{};
  };
  if(win.WebSocket&&/^https?:$/.test(win.location.protocol))connect();
  const tell=m=>{if(!sock||sock.readyState!==1)return false;try{sock.send(JSON.stringify(m));return true}catch(e){return false}};

  const ackNow=()=>pictureAck(v,win.performance.now());
  // The picture can keep drawing an idle pose after the tracker stops.
  // Preserve its controls (especially Stop and Release), but do not start
  // face-driven cues or report a live hand from that older sample.
  const tracking=ack=>v.deskTracking?.(ack,v.tracker?.()?.stats);
  const onPicture=(command)=>{
    if(!ackNow()||typeof v.v8Cmd!=='function'){say('Waiting for the current picture.');return;}
    v.v8Cmd({...command,target:pictureTarget(v.settings),at:Date.now()});
  };
  const state=()=>{
    const ack=ackNow(),m=ack&&ack.mochi||{},t=doc.getElementById('rdTestMochi'),cheer=q('[data-sample="cheer"]');
    const proof=tracking(ack);
    const biteReady=m.biteReady===true&&typeof v.v8Cmd==='function'&&proof?.face!==false;
    return {on:!!v.live.on,mask:!!v.settings.mask,responding:!!ack&&proof?.current!==false,controlLink:!!v.st?.relay,link:!!(sock&&sock.readyState===1),n:m.n||m.test||0,biteReady,touch:m.touch,busy:!!m.busy,held:!!m.held,perched:!!m.perched,cheer:!!cheer&&!cheer.disabled,cheerWhy:'',
      practiceCan:!!t&&!t.disabled&&t.getAttribute?.('aria-disabled')!=='true',practiceWhy:t&&t.disabled?t.title:'',
      roomLive:testRoom()?.roomLive===true,giftKey:!!giftCall(),viewerKey:viewers()};
  };
  const testRoom=()=>{try{return win.RVTestMochi?.state?.()||null}catch(e){return null}};
  // Made-up viewers (src/core/practice-room.js): the app answers with the line to show, and refuses outside practice.
  const viewers=()=>typeof win.RVPracticeViewers?.press==='function'&&doc.getElementById('rdLink')?.dataset.hardware==='yes';
  const viewer=async id=>{let r=null;try{r=await win.RVPracticeViewers.press(id)}catch(e){r=null}
    const text=r?.text||'The app did not answer. Try again.';tellOn('viewer:'+id,text);say(text);};
  // window.RVTestGift: a function, or an object with send(). Practice only, never a real gift.
  const giftCall=()=>{const g=win.RVTestGift;return typeof g==='function'?g:typeof g?.send==='function'?k=>g.send(k):null};
  // Why a press did nothing, written on the key itself for a few seconds.
  const told=new Map(),noteLine=front.querySelector('.pp-note');let noteKey='';
  function tellOn(key,why,ms=4600){
    const b=[...root.querySelectorAll('[data-pp]')].find(n=>n.dataset.pp===key),line=b?.querySelector('.pp-why');if(!line)return;
    if(noteLine&&/^(mochi|gift|viewer):/.test(key)){noteKey=why?key:'';if(noteLine.textContent!==why)noteLine.textContent=why;noteLine.dataset.told=why?'yes':'';}
    win.clearTimeout(told.get(key));if(line.textContent!==why)line.textContent=why;
    if(!why){delete b.dataset.told;return;}
    b.dataset.told='yes';told.set(key,win.setTimeout(()=>{if(noteKey===key)noteKey='';delete b.dataset.told;line.textContent=b.getAttribute('aria-disabled')==='true'?b.dataset.why||'':'';},ms));
  }
  // Pile and Jump wait for a short moment on stage to end instead of vanishing. The stage's own reason (roomWhy) stands on the key meanwhile.
  let wish=null;
  const ask=kind=>{
    if(!tell({t:'rv-director',do:'mochi',kind,pad:true,at:Date.now()})){wish=null;tellOn('mochi:'+kind,'The stage is not connected yet.');say('The stage is not connected yet.');return false;}
    return true;
  };
  const order=kind=>{if(wish?.kind===kind&&!wish.over)return;const now=win.performance.now();if(!ask(kind))return;wish={kind,since:now,sent:now};win.setTimeout(follow,350);};
  function follow(){
    const w=wish;if(!w)return;const now=win.performance.now(),ack=ackNow(),at=v.st?.[v.settings.mask?'maskAckAt':'heroAckAt'],key='mochi:'+w.kind;
    const why=typeof ack?.mochi?.roomWhy==='string'?ack.mochi.roomWhy.slice(0,90):'';
    const step=pressState({why,fresh:!!ack&&at>w.sent+250,since:now-w.since,sent:now-w.sent});
    if(step==='done'){wish=null;tellOn(key,'');return;}
    if(step==='refused'){wish=null;const text=why||(ack?.mochi?.busy?'The Mochis are busy. Try again in a moment.':'The picture did not answer. Press again.');tellOn(key,text);say(text);return;}
    if(why&&now-w.sent>500)tellOn(key,'Waiting: '+why,1600);
    if(step==='again'){w.sent=now;if(!ask(w.kind))return;}
    win.setTimeout(follow,350);
  }
  // The test Mochi: its answer comes from the stage too.
  const bring=()=>{
    doc.getElementById('rdTestMochi')?.click();const before=testRoom()?.count||0;
    win.setTimeout(()=>{const s=testRoom();if(!s||s.count>before)return;tellOn('mochi:guest',!s.portrait?'Start the portrait first.':s.roomLive?'Off while your room is live.':s.output?'Your picture is going out live. Press again to bring one anyway.':s.why||'Still loading. Give it a moment.');},1500);
  };
  const gift=id=>{
    const call=giftCall();if(!call)return;let r;try{r=call(id)}catch(e){r=false}
    if(r===false||typeof r==='string'&&r){const text=typeof r==='string'?r:'Practice only: needs the picture on and no real show feeding it.';tellOn('gift:'+id,text);say(text);}
    else say('Test '+id[0].toUpperCase()+id.slice(1)+' sent. Practice only, it counts for nothing.');
  };
  const act={
    cheer:()=>q('[data-sample="cheer"]')?.click(),
    pile:()=>order('pile'),
    pop:()=>order('pop'),
    guest:bring,
    bite:()=>{const r=mochiRule('bite',state());if(r.can)onPicture({action:'mochi-bite'});else{say(r.why);tellOn('mochi:bite',r.why);}},
    release:()=>tell({t:'rv-director',do:'mochi',kind:'release',at:Date.now()})||say('The stage is not connected yet.')};
  // The same tile moves between Studio and the twin desk. On real camera
  // there is no 3D dance to drive. Keep preview, music and guests in place.
  const dance=q('.rd-dance'),face=doc.createElement('section');
  face.className='pp-face';face.hidden=true;face.setAttribute('aria-label','Face Cam reactions');
  face.innerHTML='<h3>Face Cam <small data-face-state></small><button type="button" class="pp-enable" data-rearm-face>Stage faces</button></h3><div class="pp-grid">'+
    FACE_KEYS.map(([k,h,d])=>pad('face',k,CUE_NAMES[k],'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>',h)).join('')+'</div>';
  dance?.append(face);
  const faceDesk=win.RVFaceDesk?.mount(face,v);      // Eye color, and how to set off each reaction (js/host28/face-desk.js)
  const isCam=()=>!!(v.settings.mask&&v.settings.camMode);
  const camera=()=>{
    const ack=isCam()&&ackNow(),c=ack?.cameraFx,proof=c&&tracking(ack);
    return proof&&!proof.face?{...c,tracking:false,waiting:!proof.current}:c;
  };
  const faceKey=face.querySelector('[data-rearm-face]'),faceState=face.querySelector('[data-face-state]');
  faceKey.onclick=()=>{
    const c=camera();if(!v.live.on||!c?.on)return;
    const armed=!!(c.boost&&c.reaction);
    if(!armed){if(win.RVMagicAuto?.on===false)win.RVMagicAuto.set(true);
      onPicture({action:'camera-reactions',on:true});onPicture({action:'camera-boost',on:true});
    }else onPicture({action:'camera-reactions',on:false});
  };
  function paintFace(){
    if(!dance)return;
    const live=isCam()&&!groupCam(v);                      // (no faces in Group camera, so no face pads)
    if(live===face.hidden){
      dance.dataset.face=live?'on':'off';face.hidden=!live;
      dance.closest('.sp-dance')?.setAttribute('aria-label',live?'Face Cam reactions':'Dance pads');
    }
    if(!live)return;
    faceDesk?.sync(camera());
    const c=camera(),armed=!!(c?.reaction&&c.boost),up=!!(v.live.on&&c?.on);
    const label=!up||c.waiting?'Waiting':!c.tracking?'No face':CUE_NAMES[c.cue]||'Tracking';
    if(faceState.textContent!==label)faceState.textContent=label;
    faceKey.disabled=!up;
    const name=armed?'Faces on':'Faces off';
    if(faceKey.textContent!==name)faceKey.textContent=name;
    faceKey.setAttribute('aria-pressed',String(armed));
    faceKey.title=armed?'Turn Stage faces off':'Enable automatic faces and manual controls';
    for(const b of face.querySelectorAll('[data-pp]')){
      const id=b.dataset.pp.slice(5);
      setPad(b,cameraRule(id,c,v.live.on));
    }
  }


  const lit={};
  root.addEventListener('click',e=>{
    const b=e.target.closest?.('button[data-pp]');if(!b||!root.contains(b))return;
    const [group,id]=b.dataset.pp.split(':');
    if(group==='take'){doTake();return}
    if(b.dataset.pp==='fx:power'){pressPower();return}
    if(b.getAttribute('aria-disabled')==='true'){say(b.dataset.why||'');tellOn(b.dataset.pp,b.dataset.why||'Not available right now.');return}
    if(group==='fx'){
      // Another effect puts the running spell away.
      // Where Fire and Space are spells of their own, play() already does it.
      if(!win.RVSpellDesk?.play)win.RVSpellDesk?.end?.(v);
      const key=k=>q('.rd-short [data-do="'+k+'"]');
      if(id==='off'){if(v.handsPending?.())v.pickHands('off');else key('off')?.click();}
      else if((id==='space'||id==='fire')&&win.RVSpellDesk?.play){
        const now=ackNow()?.spell;      // a second press on Fire ends it, as it does for Space
        if(id==='fire'&&now?.kind==='fire')win.RVSpellDesk.end(v,now.token);
        else win.RVSpellDesk?.play?.(v,id,()=>key('flow')?.click());
      }
      else if(id==='fire'||id==='space')key(id)?.click();
    }else if(group==='face'){
      if(isCam()&&FACE_KEYS.some(([k])=>k===id)){
        const r=cameraRule(id,camera(),v.live.on);
        if(r.can)onPicture({action:'camera-'+id});else{say(r.why);tellOn('face:'+id,r.why);}
      }
    }else if(group==='gift')gift(id);
    else if(group==='viewer')void viewer(id);
    else if(group==='mochi')act[id]?.();
    paint();
  });

  function setPad(b,{can,why,on,label}){
    const dis=!can;
    if((b.getAttribute('aria-disabled')==='true')!==dis)b.setAttribute('aria-disabled',String(dis));
    if((b.dataset.why||'')!==(why||''))b.dataset.why=why||'';
    const line=b.querySelector('.pp-why');if(line&&!b.dataset.told&&line.textContent!==(dis?why||'':''))line.textContent=dis?why||'':'';
    const title=dis?why:'';if(b.title!==title)b.title=title;
    if((b.getAttribute('aria-pressed')==='true')!==!!on)b.setAttribute('aria-pressed',String(!!on));
    const k=b.dataset.pp,sec=b.querySelector('.pp-sec');
    if(on){if(!lit[k])lit[k]=Date.now();const t=clock(Math.floor((Date.now()-lit[k])/1000));if(sec.textContent!==t)sec.textContent=t;if(sec.hidden)sec.hidden=false}
    else{delete lit[k];if(sec&&!sec.hidden)sec.hidden=true}
    if(label){const n=b.querySelector('.pp-name');if(n.textContent!==label)n.textContent=label}
  }
  function paint(){
    // Right after calibration is the moment for the picture of the empty room.
    const measuring=!!(win.VTShowTab?.calibrating?.()||win.RVHostCheck?.active?.());
    if(fitting&&!measuring)roomAsk=Date.now();
    fitting=measuring;
    if(root.hidden||root.dataset.page!=='perform')return;
    paintFace();
    // hand effects mirror the desk's own keys
    const mode=v.handMode(),now=fxLit(mode);
    const running=v.live.on?ackNow()?.spell:null,playing=running?.open===true||running?.kind==='fire'?running.kind:'';
    win.RVSpellDesk?.flush?.(v);
    const flow=q('.rd-short [data-do="flow"]'),fire=q('.rd-short [data-do="fire"]');
    for(const b of [...fx.querySelectorAll('[data-pp]'),...(book?.colors||[])]){
      if(b.dataset.pp==='fx:power'){paintPower(b,mode);continue}
      const id=b.dataset.pp.slice(3);
      if(id==='off')setPad(b,{can:!!v.handsPending?.()||mode!=='off',why:'No hand effect is on.',on:false});
      else{const src=id==='space'?q('.rd-short [data-do="space"]'):id==='fire'?fire:flow;setPad(b,{can:!src?.disabled,why:src?.title||'Start the portrait first.',on:id==='space'||id==='fire'&&win.RVSpellDesk?.play?playing===id:now===id})}
    }
    fx.dataset.lit=now?'yes':'no';
    const handAck=ackNow(),input=tracking(handAck);
    const readout=v.handsPending?.()?'Waiting':v.live.on?handReadout(mode,input&&!input.current?null:steadyHand(v,handAck),root.__rvFastFire?.()):'Paused';
    book?.sync({mode,v,room:handAck?.room,active:handAck?.spell,readout,on:v.live.on,
      pending:v.handsPending?.(),available:!!flow&&!flow.disabled});
    if(signal.textContent!==readout){
      signal.textContent=readout;
      signal.setAttribute('aria-label','Gestures and powers · '+readout+' · Open Troubleshoot');
      signal.dataset.level=['No hand','No face','Waiting','Paused'].includes(readout)?'waiting':readout==='Off'||readout==='Check'?'off':'on';
    }
    // Never a silent Off: say why nothing can be drawn, with the one key that helps.
    const off=v.drawingOff?.()||null;
    if(offNote.hidden!==!off)offNote.hidden=!off;
    if(off){const [b,k]=offNote.children;if(b.textContent!==off.why)b.textContent=off.why;if(k.textContent!==off.key)k.textContent=off.key;if(k.hidden!==!off.key)k.hidden=!off.key;}
    paintCoach(handAck);
    // Drawing feels late when the hands come half as often. Say why. Without
    // a phone this computer reads the camera, so the advice is another one.
    if(slowWatch){
      const st=v.tracker?.()?.stats,p=st?.phone,pc=st&&(!p?.live||st.lowerBody?.paired===true);
      const seen=!pc?p?.live?{...p,face:p.faceFps,hands:p.handFps}:null:
        v.live.on&&st.lastFrameAgo>=0&&st.lastFrameAgo<1400&&input?.current!==false?{computer:true,face:st.faceFps,hands:st.bodyFps,camera:st.inFps}:null;
      const slow=slowWatch(Date.now(),seen),said=slow?slow.short:'';
      if(slowNote.textContent!==said)slowNote.textContent=said;
      if(slowNote.hidden!==!said)slowNote.hidden=!said;
    }
    // Mochi + host pads
    const s=state();
    if(pickup){
      const current=ackNow();
      crowdChoice(win,layout,current?.mochi);
      if(mood&&doc.activeElement!==mood){const m=win.RVMochiMood.choice(win);if(mood.value!==m)mood.value=m;}
      const on=v.settings.mochiPickup!==false;
      const pickupMode=pickupState(v,current);
      const grip=pickupMode==='on'&&tracking(current)?.current===false?'paused':pickupMode;
      const touch=current?.mochi?.touch,check=current?.handCheck;
      const seeking=grip==='on'&&['show_hand','aim','open','ready'].includes(touch);
      const limited=!seeking?null:
        check==='empty'?'No hand':check==='edge'&&touch!=='ready'?'Cropped':
        check==='closed'&&touch==='open'?'Open first':
        touch==='show_hand'?({weak:'Unclear',face:'No face',settling:'Hand seen',closed:'Pinched',fist:'Fist',hand:'Hand seen',failed:'Check',late:'Delay',menu:'Menu',busy:'Busy'})[check]:null;
      const text=typeof limited==='string'?limited:touchText(grip,touch);
      if(pickup.dataset.grip!==grip||pickup.textContent!==text){
        pickup.setAttribute('aria-pressed',String(on));
        pickup.setAttribute('aria-label','Mochi pickup '+(on?'on':'off')+' · '+text);
        pickup.dataset.grip=grip;
        pickup.textContent=text;
        pickup.title=on?'Pickup enabled. Click to turn off. Hand checks are in Troubleshoot.':'Turn on Mochi pickup';
      }
    }
    if(noteLine&&!noteKey){const pop=mochiRule('pop',s),line=pop.can?'':pop.why;if(noteLine.textContent!==line)noteLine.textContent=line;if(noteLine.dataset.told)noteLine.dataset.told='';}
    const guests=q('.pp-viewers',front);if(guests&&guests.hidden===!!(s.viewerKey&&!s.roomLive))guests.hidden=!guests.hidden;   // practice only
    const gifts=q('.pp-gifts',front);if(gifts&&gifts.hidden!==!!s.roomLive)gifts.hidden=!!s.roomLive;   // a live room has real gifts
    for(const b of frontPads){
      const id=b.dataset.pp.split(':')[1],r=mochiRule(id,s);
      setPad(b,{can:r.can,why:r.why,on:id==='bite'?['chewing','spit'].includes(s.touch):id==='release'&&!!(s.held||s.perched),label:id==='guest'?(testRoom()?.count?'Another test Mochi ('+testRoom().count+' out)':'Bring out a test Mochi'):''});
    }
    // worlds
    if(take){
      const cur=onScreen(),ack=ackNow();
      if(next===cur)next='';
      for(const p of places){const k=p.dataset.do.slice(6),tag=k===cur?'on':k===next?'next':'';if((p.dataset.ppTag||'')!==tag)p.dataset.ppTag=tag;const b=p.querySelector('.pp-badge'),t=tag==='on'?'On screen':tag==='next'?'Next':'';if(b.textContent!==t)b.textContent=t}
      const r=venue.querySelector('.pp-route'),rt=route(cur,next);if(r.textContent!==rt)r.textContent=rt;
      if(pending){
        const st=takeState({want:pending.want,venue:ack&&ack.venue,fresh:!!ack,elapsed:win.performance.now()-pending.at});
        if(st==='done'||st==='unknown'){pending=null;note('')}
        else if(st==='failed'){const prev=pending.prev;pending=null;if(prev&&place(prev)&&!place(prev).disabled)press(place(prev));note('The new room hasn’t loaded. Keeping '+(roomName(prev)||'this room')+'.')}
      }
      const rule=takeRule({current:cur,next,playing:siteBeat(site),busy:!!pending});
      const btn=take.querySelector('button');if(btn.textContent!==rule.label)btn.textContent=rule.label;
      if((btn.getAttribute('aria-disabled')==='true')===rule.can)btn.setAttribute('aria-disabled',String(!rule.can));
      btn.title=rule.can?'':rule.why;
      const sel=take.querySelector('select'),f=film();if(sel.hidden!==!f)sel.hidden=!f;if(f&&doc.activeElement!==sel&&sel.value!==f)sel.value=f;
    }
    // tier, taps, chat: only what the app really received; a dash otherwise
    const h=show&&Date.now()-showAt<20000&&show.hype||null,set=(sel,t)=>{const e=score.querySelector(sel);if(e&&e.textContent!==t)e.textContent=t};
    set('[data-pp-tier]',h&&h.rank>0?(TIERS[h.rank]||'Tier '+h.rank):'—');
    set('[data-pp-taps]',h&&Number.isFinite(h.taps)?Number(h.taps).toLocaleString('en-US'):'—');
    const chat=show&&Date.now()-showAt<20000&&show.chat;
    set('[data-pp-chat]',chat&&Number.isFinite(chat.score)?chat.score.toFixed(1)+' / 10':'—');
    score.title=h?'':'The website has not sent hype for this song yet.';
  }
  win.setInterval(paint,300);paint();
  api.state=()=>({next,pending:!!pending,playing:siteBeat(site),lit:Object.keys(lit)});
}
const api={boot,pictureTarget,pictureAck,cameraRule,handReadout,touchText,pickupState,crowdLayout,crowdChoice,pressState,fxLit,siteBeat,takeRule,takeState,mochiRule,route,roomName,clock,fxPower,LOAD_MS,ROOMS:ROOMS.map(r=>r[0]),FILMS:FILMS.map(f=>f[0])};
return api;
});
