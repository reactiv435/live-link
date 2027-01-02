// Host-side switches. Demonstrations exist only on the disconnected 2.9
// private portrait. No local control can issue an award or submit a review.
(function(root){
'use strict';
const sets=[['arrive','Submissions'],['intro','Artist greeting'],['award','Award & grade'],['pass','Pass card'],['gold','Golden Buzzer'],
  ['boost','Boosts & tips'],['placed','AI Radio & AIflix']];
const OBS_HINT='If the website\'s alert page is visible in OBS, switch this off.';
const css='#rvCards{color:#f8ebdf;background:linear-gradient(111deg,#24171e,#161218 50%,#281b16);border:1px solid #593640;border-radius:7px;margin:8px 0;padding:0 12px;line-height:1.42} #rvCards summary{list-style:revert;cursor:pointer;padding:9px 0;font:700 14px/1.4 "DK Chakra Petch",Bahnschrift,sans-serif;color:#fff2e3} #rvCards summary span{font:normal 12px "Segoe UI",sans-serif;color:#ebbe88;float:right;letter-spacing:0} #rvCards p{margin:4px 0;color:#d2c3bd;font-size:12px} #rvCards label{display:flex;align-items:center;gap:6px;font:600 13px "Segoe UI",sans-serif;cursor:pointer} #rvCards input{accent-color:#f44b62;width:17px;height:17px;flex:none} #rvCards .rvCardsRail{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(137px,100%),1fr));gap:6px;margin:9px 0} #rvCards .rvCardsRail>*{min-height:40px;border:1px solid #665056;padding:6px 8px;border-radius:4px;background:linear-gradient(#3c3036,#1e161e);color:#fff5e5;font:600 13px "Segoe UI",sans-serif;text-align:center} #rvCards .rvCardsRail .rvGoldCard{color:#ffe0a0;border-color:#c18a39;background:linear-gradient(110deg,#583110,#2a170b)} #rvCards .rvCardsRail button:hover{border-color:#ffcab7} #rvCards .rvCardsChecks{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;border-top:1px solid #ffffff20;margin-top:8px;padding:7px 0 10px} #rvCards .rvCardsChecks label{font-size:12px} #rvCards .rvCardsChecks button{margin-left:auto;background:#2d191e;color:#ffd8d8;min-height:31px;border:1px solid #80535b;padding:4px 10px;font-size:12px;border-radius:4px} #rvCards button:disabled{opacity:.46}';
let el,host,local=false;
// 19 Dec playtest: ON by default (the owner never found the switch, so no card ever showed). Cards still fire only
// from the paired site feed; this file still issues no award or verdict. The Studio desk mirrors these switches.
const state={enabled:true,sound:false,landing:false,chat:true,arrive:true,intro:true,pass:true,gold:true,award:true,boost:true,placed:true};
// Jan 1: a switch stays as the host left it, also after a restart. Only the switches above, only on or off.
const KEPT='rv-audience-cards';
try{const was=JSON.parse(root.localStorage.getItem(KEPT));if(was&&typeof was==='object'&&!Array.isArray(was))for(const k of Object.keys(state))if(Object.hasOwn(was,k)&&typeof was[k]==='boolean')state[k]=was[k]}catch{}
const keep=()=>{if(!local)try{root.localStorage.setItem(KEPT,JSON.stringify(state))}catch{}};
const put=(s,v)=>{if(s.textContent!==v)s.textContent=v};
const opts=(k,title)=>'<label><input type="checkbox" data-card-setting="'+k+'" '+(state[k]?'checked':'')+'>'+title+'</label>';
// Sample cards and stale acknowledgments cannot substantiate a public
// result. Only read the active portrait, even if the control panel is shut.
function portrait(v){
 const mask=!!v?.settings?.mask;
 const a=mask?v?.st?.maskAck:v?.st?.heroAck;
 const when=mask?v?.st?.maskAckAt:v?.st?.heroAckAt;
 const age=performance.now()-when;
 const ready=!!v?.live?.on&&(mask?a?.ok===true&&!!a?.drawn&&!!a.cam?.on===!!v.settings.camMode:!!a?.on&&a.ready!==false&&a?.character===v.settings.character)&&age>=0&&age<3600;
 const info=ready?a?.reviewMoment:null;
 const receipts=[];
 if(!local&&Array.isArray(info?.receipts)){
   const now=Date.now();
   for(const r of info.receipts.slice(-8)){
     if(!['intro','arrive','pass','award','gold','badge','boost','placed'].includes(r?.kind)||
         !Number.isSafeInteger(r.at)||r.at>now||now-r.at>=15000||
         !Number.isSafeInteger(r.requestAt)||r.requestAt<0)continue;
     receipts.push({kind:r.kind,at:r.at,requestAt:r.requestAt});
   }
 }
 return {ready,info,receipts};
}
function paint(v){
 if(!el||!v)return;
 const {ready,info}=portrait(v);
 const line=local?'':root.RVLinkLine?.words?.();       // one honest line about the website link (js/host28/link-line.js)
 let badge=local?'Private samples':line||(state.enabled?'Waiting for a live room':'Off');
 if(ready&&(local||state.enabled)){
   if(info?.busy)badge='On screen';
   else if(info?.waiting)badge='Waiting for space';
   else if(!local&&!line)badge='Enabled'
 }
 put(el.querySelector('summary span'),badge);
 for(const b of el.querySelectorAll('[data-preview]'))b.disabled=!ready;
 el.querySelector('[data-remove]').disabled=!ready;
 if(!local){
   for(const b of el.querySelectorAll('input:not([data-card-setting="enabled"])'))b.disabled=!state.enabled;
 }
 const landing=el.querySelector('[data-card-setting="landing"]');if(landing)landing.disabled=!state.sound||!state.enabled;
 if(local)put(el.querySelector('p'),ready?'Try a card with sample names and grades. The private portrait is muted.':'Open your private portrait to preview the cards.')
}
function mount(target,read,privateMode){
 if(el||!target)return;
 el=target;host=read;local=privateMode===true;
 const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
 el.innerHTML='<details><summary>Audience cards<span></span></summary>'+
   (local?'<p></p>':opts('enabled','Show cards in LIVE Link')+'<p>Use a single alert source for these cards. Existing OBS sources stay as you set them.</p>')+
   '<div class="rvCardsRail">'+sets.map(([id,name])=>local?'<button type="button" data-preview="'+id+'" class="'+(id==='gold'?'rvGoldCard':'')+'">'+name+'</button>':opts(id,name)).join('')+'</div>'+(local?'':'<p>Boosts &amp; tips: '+OBS_HINT+'</p>')+
   '<div class="rvCardsChecks">'+opts('chat','Show chat after verdict')+(local?'':opts('sound','Award sounds')+opts('landing','Submission sound'))+
   '<button type="button" data-remove>Clear cards</button></div></details>';
 el.addEventListener('change',e=>{
   const key=e.target.dataset.cardSetting;
   if(!Object.hasOwn(state,key)||key==='enabled'&&local)return;
   state[key]=e.target.checked===true;keep();const v=host();if(!v)return;v.claim();v.sendAvatar();paint(v)
 });
 el.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||b.disabled)return;
   const kind=b.hasAttribute('data-remove')?'clear':local?b.dataset.preview:'';
   const v=host();if(kind&&v?.live.on)v.v8Cmd({action:'review-card',kind,at:Date.now()})
 });
 paint(host())
}
// Studio mirror (review-board.js #showRun): read the switches, flip one, clear the stage. Same rules as the panel.
const KEYS=['enabled',...sets.map(s=>s[0])];
function set(key,on){
 if(!KEYS.includes(key)||local)return false;
 state[key]=on===true;keep();
 const box=el?.querySelector('[data-card-setting="'+key+'"]');if(box)box.checked=state[key];
 const v=host?.();if(v){v.claim();v.sendAvatar();paint(v)}
 return true
}
function clearStage(){const v=host?.();if(!v?.live?.on)return false;v.v8Cmd({action:'review-card',kind:'clear',at:Date.now()});return true}
function view(){
 const {info,receipts}=portrait(host?.());
 const badge=info?.busy?'On screen':info?.waiting?'Waiting for space':
   local?'Private samples':state.enabled?(info?'Enabled':'Waiting for portrait'):'Off';
 return {state:{...state},badge,receipts,receipt:receipts[receipts.length-1]||null,
   mounted:!!el,local,sets:sets.map(([id,name])=>({id,name,on:state[id]}))};
}
function fields(m){
 if(!m?.on)return;
 // Restore before the first show observation, not on the desk's ten-second
 // keepalive. Omit this optional setting if the browser cannot read it.
 let auto;
 try{auto=root.localStorage.getItem('rv-present-auto')!=='0'}catch{}
 // Even with result cards disabled, restore BOTH settings of the independent banner switch.
 if(!state.enabled&&!local&&auto==null)return;
 m.audienceCards={...state,enabled:!local&&state.enabled,...(auto==null?{}:{auto})}
}
// ---- the Studio desk (review-board.js) paints the switches above by itself. Two things are added to its panel here: when
// to switch the boost card off, and in practice one key for each card. A sample wears the word PRACTICE and never touches
// the website; the app refuses it outside practice (server.js), and in the connected show these keys do not exist.
const SAMPLES=[['arrive','New submission'],['intro','Now playing'],['boost','Boost'],['award','Grade'],['badge','Badge'],
  ['pass','Pass'],['gold','Golden Buzzer'],['placed','AI Radio'],['placed','AIflix','film']];
const STUDIO='#boostHint{margin:-8px 0 18px!important;font-size:13px!important}#practiceCards .practiceKeys{display:flex;flex-wrap:wrap;gap:7px;'+
  'margin:10px 0 18px;padding-bottom:18px;border-bottom:1px solid #ffffff20}#practiceCards .practiceKeys button{flex:1 1 30%}#practiceCards small{color:#c3bdc5;font-size:13px}';
const practising=()=>document.getElementById('rdLink')?.dataset.hardware==='yes'&&!document.querySelector('.rv31-preview');
function sample(key){
 const v=host?.(),list=key==='all'?SAMPLES:SAMPLES.slice(Number(key),Number(key)+1);
 if(!v?.live?.on||!practising())return;
 list.forEach(([kind,,media],i)=>v.v8Cmd({action:'review-card',kind,practice:true,at:Date.now(),...(media?{media}:{}),...(i?{more:true}:{})}))
}
// The practice review (js/host28/review-practice.js) on the picture. It names a made-up song by its number; the picture
// has the titles. Both refuse outside practice, and the app refuses them again (server.js, one-click.js).
let carded=0,told='',toldAt=0,toldPos=0;
const opened=()=>!local&&practising()&&host?.()?.live?.on===true;
/** the cards of one decision, in order; an empty list takes practice's own cards off. false = the picture is closed. */
function evaluate(cards){
 if(!opened())return false;
 if(!cards.length){if(carded&&Date.now()-carded<60000)clearStage();carded=0;return true}
 const v=host();
 cards.forEach(({kind,song,grade,grades,quote,media},i)=>v.v8Cmd({action:'review-card',kind,practice:true,at:Date.now(),song,
   ...(grades?{grade,grades}:{}),...(quote?{quote}:{}),...(media?{media}:{}),...(i?{more:true}:{})}));
 carded=Date.now();return true
}
/** the song that is live in practice: { id, playing, position, duration, peaks }, or null when there is none */
function practiceSong(s){
 const on=opened()&&!!s,now=Date.now();
 root.RVStageWave?.desk?.practice?.(on?s:null);
 if(!on){if(told&&host?.()?.live?.on)host().v8Cmd({action:'practice-song',on:false,at:now});told='';return false}
 const key=s.id+'/'+s.playing,due=toldPos+(s.playing?(now-toldAt)/1000:0);
 if(key!==told||now-toldAt>=1000||Math.abs(due-s.position)>.6){
   told=key;toldAt=now;toldPos=s.position;
   host().v8Cmd({action:'practice-song',on:true,song:s.id,pos:Math.round(s.position*100)/100,playing:s.playing===true,at:now})
 }
 return true
}
function studio(){
 const panel=document.getElementById('rvBoard3')?.shadowRoot?.getElementById('audienceOptions'),kinds=panel?.querySelector('#cardKinds');
 if(!kinds||local)return;
 let hint=panel.querySelector('#boostHint'),box=panel.querySelector('#practiceCards');
 if(!hint){
   const style=document.createElement('style');style.textContent=STUDIO;
   hint=document.createElement('p');hint.id='boostHint';hint.textContent='Boosts & tips: '+OBS_HINT;kinds.after(style,hint)
 }
 if(!practising()){box?.remove();return}
 if(!box){
   box=document.createElement('div');box.id='practiceCards';box.setAttribute('role','group');box.setAttribute('aria-label','Practice cards');
   box.innerHTML='<div class="cardGroup"><span class="srCap">PRACTICE CARDS</span><button type="button" class="srPreview" data-practice="all">Play all</button><small></small></div>'+
     '<div class="practiceKeys">'+SAMPLES.map(([,name],i)=>'<button type="button" data-practice="'+i+'">'+name+'</button>').join('')+'</div>';
   box.addEventListener('click',e=>{
     const b=e.target.closest('[data-practice]');if(!b||b.disabled)return;
     e.stopPropagation();sample(b.dataset.practice);
     if(panel.matches(':popover-open'))panel.hidePopover()                 // the card is on the picture, behind this panel
   });
   hint.after(box)
 }
 const open=host?.()?.live?.on===true;
 for(const b of box.querySelectorAll('[data-practice]'))if(b.disabled===open)b.disabled=!open;
 put(box.querySelector('small'),open?'Made-up names, on your picture.':'Open the picture first.')
}
root.setInterval?.(()=>{try{studio()}catch{/* the desk is still opening */}},1000);
/** the song that has just gone live: its card stays on the picture until the host presses Play (js/v9/review-moments.js) */
function introduce(song){
 const v=host?.();if(local||!song||!v?.live?.on)return false;
 v.v8Cmd({action:'review-card',kind:'present',ready:true,song:String(song),at:Date.now()});return true
}
root.RVCardDesk=Object.freeze({introduce,mount,fields,paint,set,clearStage,view,evaluate,practiceSong})
})(window);
