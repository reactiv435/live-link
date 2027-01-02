// SHOW 3.1 STUDIO PERFORM (window.RVStudioPerform). GPT's Studio-31 "Perform" layout (13-Perform.png) for the Performance tab:
//   LEFT  the UP NEXT rail          TOP    the song header            RIGHT  SHOW PREVIEW (the desk's own stage monitor)
//   CENTRE four picture-pad groups in a 2x2: DANCE PADS · WORLDS · HAND EFFECTS · MOCHI      BOTTOM the transport
// How it is built, and the rules that bind this file:
//  * The rail, song header, transport and footer are NOT copies. They are the Review board's own live components
//    (review-board.js, window.RVGradingDesk): the board is switched to its "perform" mode and only its centre pane swaps
//    to the pad grid, which is slotted into it. Flipping Review <-> Performance keeps the song, the clock and the queue.
//  * The four groups are the desk's REAL tiles, moved (never cloned): the dance tile, the venue tile with ON SCREEN / NEXT
//    + Take, the hand-effect pads and the Mochi pads (perform-pads.js). Every key keeps its own handler and its own state.
//  * Nothing is lost. The whole classic deck (On stage picker, every bank with search + favourites, the mixer, the sound
//    pads) is the "More" drawer, with Test Mochi, Kiss, Auto effects beside it. Every bank and tray has a one-click opener.
//    The show cues and the "Run my show" strip stay on screen in the footer.
//  * Safety net: the classic twin deck is untouched behind LAYOUT > Split (and #perform=twin). If anything here throws,
//    every moved tile is put back, the desk falls back to the twin deck by itself and the reason is logged.
//  * No keyboard shortcut is added, changed or removed, except Esc also closes the More drawer when it is open.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module&&module.exports)module.exports=api;
  else{root.RVStudioPerform=api;try{api.boot(root)}catch(e){api.fail(e,root)}}
})(typeof self!=='undefined'?self:globalThis,function(){
'use strict';
// One opener per place a control can live, so nothing is more than: opener, then the control itself.
// [id, label, kind, target]   kind: bank = a pad bank · shelf = an On stage tray · part = a block of the drawer
const OPENERS=[['all','More','bank','all'],['hosts','Hosts','shelf','hosts'],['masks','Masks','shelf','masks'],['worlds','Worlds','shelf','worlds'],['camera','Face Cam','shelf','camera'],
  ['hands','Hands','bank','hands'],['look','Reactions','bank','look'],['lights','Lights','bank','lights'],['crowd','Crowd','bank','crowd'],['show','Show','bank','show'],['boss','Boss','bank','boss'],['sounds','Sounds','bank','sounds'],['mix','Mix','part','mix']];
const TRANSPORT=[['play','button[do=rvn-player.toggle,wired=true]'],['back','button[do=rvn-player.back10,wired=true]'],['forward','button[do=rvn-player.fwd10,wired=true]']];
const QUICK={mochi:'crowd',world:'worlds',effects:'hands'};   // the three keys under the preview
const NEEDS=[['board','#rvBoard3'],['dance','.rd-dance'],['venue','.rd-venue'],['fx','.pp-fx'],['mochi','.pp-mochi'],['short','.rd-short'],['cues','.bk-cues'],['deck','.rd-deck'],['bottom','.rd-bottom'],['monitor','.rd-monitor'],['site','.rd-site'],['book','.rd-book'],['director','#rvDirector'],['stop','.rd-dance [data-do="dance-stop"]'],['pads','.rd-dance .rd-pads']];

// ---- pure rules (node-tested) ----
/** the grid. The four trays that change the picture stand in "Your look" above the pads (playtest of Dec 24, notes 24 and 43); the strip keeps the rest. */
const LOOKS=[['camera','My camera'],['masks','Masks'],['hosts','Hosts'],['worlds','Worlds']];
function markup(){
  const key=(id,label,kind,title)=>'<button type="button" data-sp-open="'+id+'" data-sp-kind="'+kind+'" title="'+title+'"><i></i><span>'+label+'</span></button>';
  return '<nav class="sp-look" aria-label="Your look"><strong>Your look<small data-sp-now></small></strong>'+LOOKS.map(([id,label])=>key(id,label,'shelf','Open '+label)).join('')+
    '<button type="button" data-make-yours title="Your theme and show sign"><span>Theme &amp; colors</span><small><i></i><span data-yours-name>Checking host</span></small></button></nav>'+
    '<div class="sp-grid"><section class="sp-group sp-dance" aria-label="Dance pads"></section><section class="sp-group sp-worlds" aria-label="Worlds"></section>'+
    '<section class="sp-group sp-fx" aria-label="Hand effects"></section><section class="sp-group sp-mochi" aria-label="Mochi"></section></div>'+
    '<nav class="sp-more" aria-label="More controls">'+OPENERS.filter(o=>o[2]!=='shelf').map(([id,label,kind])=>key(id,label,kind,id==='all'?'Every other control: On stage, banks, mixer, sound pads, Test Mochi, Kiss, Auto effects':'Open '+label)).join('')+'</nav>';
}
/** what is on camera now, from the desk's own On stage heading */
const lookName=t=>{t=String(t||'').trim();return t&&t!=='Choose a host'?t:'Nothing picked yet'};
/** which layout the desk uses. Mirrors control-room.js chooseLayout + its start-up pick. */
const DEFAULT_LAYOUT='studio';   // keep equal to control-room.js DEFAULT_LAYOUT
function pickLayout({stored,href,compact,ready}){
  const ok=x=>x==='twin'||x==='rack'||x==='studio';
  let want=ok(stored)?stored:DEFAULT_LAYOUT;   // the pre-Studio key is not read: an old 'twin' does not hide the new desk
  if(/[?&#]perform=twin\b/.test(String(href||'')))want='twin';
  if(compact)want='rack';
  return want==='studio'?(ready?'studio':'twin'):want;
}
/** split a selector list on its top-level commas */
function splitSelectors(text){
  const out=[];let depth=0,from=0;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='('||c==='[')depth++;else if(c===')'||c===']')depth--;else if(c===','&&!depth){out.push(text.slice(from,i).trim());from=i+1}}
  out.push(text.slice(from).trim());return out.filter(Boolean);
}
/** a Review-frame rule rewritten for the Studio Performance page ('' when the rule is not about the Review frame) */
function frameSelector(text){
  const page=/\[data-page=("?)review\1\]/g,pic=/\[data-review-picture=("?)yes\1\]/g;
  return splitSelectors(text).filter(s=>{page.lastIndex=0;return page.test(s)}).map(s=>s.replace(page,'[data-page="perform"][data-layout="studio"]').replace(pic,'[data-studio="on"]')).join(',');
}
/** a stable name for one control, so two layouts can be compared. rec = {tag,id,data:{...},label} */
const VOLATILE=new Set(['why','whyauto','ppTag','art','state','held','live','title0','site','sig','nudge','pp','mxHit','lit','ok','signal','empty','playing','on','kind','armed','fav','spOpen']);
function controlKey(rec){
  const data=Object.keys(rec.data||{}).filter(k=>!VOLATILE.has(k)).sort().map(k=>k+'='+rec.data[k]).join(',');
  if(!rec.id&&!data)return rec.tag+'~'+String(rec.label||'').replace(/\s+/g,' ').trim().slice(0,40);
  return rec.tag+(rec.id?'#'+rec.id:'')+(data?'['+data+']':'');
}
/** every control of `before` that `after` cannot reach. Each side: {key: clicks} */
function inventoryDiff(before,after){return Object.keys(before).filter(k=>!(k in after)).sort()}
/** run a step; on a throw hand the error to onFail and report false */
function guard(fn,onFail){try{fn();return true}catch(e){onFail(e);return false}}

const state={ok:false,failed:'',active:false,log:[]};
function fail(e,win){
  const why=String(e&&e.message||e||'unknown');
  state.ok=false;state.failed=why;state.log.push({at:Date.now(),why});
  try{(win&&win.console||console).warn('[studio-perform] Studio layout is off; the classic twin deck is used. Reason: '+why)}catch(x){}
  try{const r=win&&win.document&&win.document.getElementById('rdLive');if(r){r.dataset.studioFailed=why;const b=r.querySelector('[data-layout="studio"]');if(b)b.title='Studio layout is off on this run ('+why+'). The classic deck is in use.'}}catch(x){}
  try{win&&win.dispatchEvent&&win.dispatchEvent(new win.CustomEvent('rv-studio-perform',{detail:{ok:false,why}}))}catch(x){}
  return why;
}

function boot(win){
  const doc=win.document;if(!doc)return;
  let tries=0;
  const wait=win.setInterval(()=>{
    const root=doc.getElementById('rdLive');
    const missing=root?NEEDS.filter(([,sel])=>!root.querySelector(sel)).map(n=>n[0]):['desk'];
    if(root&&!missing.length&&win.RVGradingDesk&&win.RVGradingDesk.board()&&root.querySelector('[data-layout="studio"]')){
      win.clearInterval(wait);
      if(guard(()=>mount(win,root),e=>fail(e,win))){state.ok=true;win.dispatchEvent(new win.CustomEvent('rv-studio-perform',{detail:{ok:true}}))}
    }else if(++tries>150){win.clearInterval(wait);fail(new Error('the desk never finished loading: '+(missing.join(', ')||'review board')),win)}
  },200);
}

function mount(win,root){
  const doc=win.document,q=(s,el=root)=>el.querySelector(s);
  const el={};for(const [k,sel] of NEEDS){el[k]=q(sel);if(!el[k])throw new Error('missing '+k)}
  const board=()=>win.RVGradingDesk.board();
  if(!board()||typeof board().mode!=='function'||!el.board.shadowRoot)throw new Error('the review board has no perform mode');
  if(win.RV_STUDIO_FAULT)throw new Error(String(win.RV_STUDIO_FAULT));   // test hook: prove the fallback (never set by the app)
  const make=(tag,cls,html)=>{const n=doc.createElement(tag);n.className=cls;if(html)n.innerHTML=html;return n};

  // ---- the Review frame's page rules, re-used for this page (read from the loaded style sheets; nothing is copied by hand) ----
  const frame=doc.createElement('style');frame.id='spFrame';
  const rules=[];
  const walk=(list,wrap)=>{for(const r of list){
    if(r.selectorText!==undefined&&r.style){const sel=r.selectorText.includes('data-page')?frameSelector(r.selectorText):'';if(sel)rules.push(wrap(sel+'{'+r.style.cssText+'}'))}
    else if(r.cssRules&&r.conditionText!==undefined&&r.media)walk(r.cssRules,t=>wrap('@media '+r.conditionText+'{'+t+'}'));
  }};
  for(const sheet of doc.styleSheets){if(/studio-perform\.css/.test(sheet.href||''))continue;   // never re-use this file's own Review rules (they hide the footer cues on Review)
    let list=null;try{list=sheet.cssRules}catch(e){}if(list)walk(list,t=>t)}
  if(rules.length<8)throw new Error('the Review frame styles were not found');
  frame.textContent=rules.join('\n');
  const link=doc.querySelector('link[href*="studio-perform.css"]');
  if(!link)throw new Error('studio-perform.css is not loaded');
  link.before(frame);

  // ---- the pad grid (slotted into the board's centre pane) ----
  const studio=make('div','sp-studio');studio.id='rvStudio';studio.slot='perform';
  studio.innerHTML=markup();
  const cell=k=>q('.sp-'+k,studio);
  // the board is zoomed to fit the window; stage-ui.css divides by --k so its words stay 12px or more on the glass
  if(win.ResizeObserver)new win.ResizeObserver(()=>studio.style.setProperty('--k',String(studio.currentCSSZoom||1))).observe(studio);
  // ---- the More drawer chrome (lives in the classic deck; hidden outside the Studio layout) ----
  const head=make('header','sp-head','<b>More controls</b><small>Everything that is not on the main desk. Press Close to go back.</small><span class="sp-head-keys"></span><button type="button" data-sp-close title="Close (Esc)">Close</button>');
  head.querySelector('.sp-head-keys').innerHTML=OPENERS.filter(o=>o[2]!=='bank').map(([id,label])=>'<button type="button" data-sp-open="'+id+'">'+label+'</button>').join('');
  const extra=make('section','sp-extra rd-tile','<h2>Stage extras <small>Test Mochi · Kiss · Auto effects</small></h2>');
  const shade=make('div','sp-shade');shade.dataset.spClose='';

  // ---- moving the real tiles in, and back ----
  const homes=[];
  const move=(node,to,before=null)=>{homes.push([node,node.parentNode,node.nextSibling]);to.insertBefore(node,before)};
  const hostPads=[...el.mochi.querySelectorAll('[data-pp^="host:"]')];
  let venueTitle=null;
  function enter(){
    if(state.active)return;
    el.board.append(studio);
    el.deck.prepend(head);el.deck.append(extra);el.book.append(shade);
    move(el.dance,cell('dance'));
    for(const p of hostPads)move(p,el.pads);
    move(el.stop,el.pads);
    move(el.venue,cell('worlds'));
    move(el.fx,cell('fx'));
    move(el.mochi,cell('mochi'));
    move(el.short,extra);
    move(el.cues,el.bottom,el.director.nextSibling);
    const t=el.venue.querySelector('h2')?.firstChild;
    if(t&&t.nodeType===3){venueTitle=[t,t.textContent];t.textContent='Worlds '}
    root.dataset.studio='on';state.active=true;
    sync();
  }
  function leave(){
    if(!state.active)return;
    state.active=false;
    more(false);
    while(homes.length){const [node,parent,next]=homes.pop();parent.insertBefore(node,next&&next.parentNode===parent?next:null)}
    if(venueTitle){venueTitle[0].textContent=venueTitle[1];venueTitle=null}
    studio.remove();head.remove();extra.remove();shade.remove();
    delete root.dataset.studio;
    board().mode('review');
    el.site.hidden=root.dataset.page!=='review';
  }
  // ---- the page: Performance shows the board's frame in perform mode; Review is the board as it always was ----
  function sync(){
    if(!state.active)return;
    const perform=root.dataset.page==='perform';
    if(perform)el.site.hidden=false;
    board().mode(perform?'perform':'review');
    if(!perform)more(false);
  }
  // ---- "Your look": the name of what is on camera. The theme key always shows; show-identity.js writes its words ----
  const nowName=q('#mxActive');
  const paintLook=()=>{const n=q('[data-sp-now]',studio),t=lookName(nowName?.textContent);if(n.textContent!==t)n.textContent=t};
  if(win.MutationObserver&&nowName)new win.MutationObserver(paintLook).observe(nowName,{childList:true,characterData:true,subtree:true});
  paintLook();
  // ---- the More drawer ----
  function more(open,at){
    if(!open){if(root.dataset.more){delete root.dataset.more;delete root.dataset.moreAt}return}
    const o=OPENERS.find(x=>x[0]===at)||OPENERS[0];
    root.dataset.more='open';root.dataset.moreAt=o[0];
    if(o[2]==='bank')q('.mx-tabs [data-bank="'+o[3]+'"]')?.click();
    else if(o[2]==='shelf')q('[data-shelf="'+o[3]+'"]')?.click();
    const spot=o[2]==='shelf'?q('.mx-picker'):o[2]==='part'?q('.mx-console'):q('.mx-performance');
    spot?.scrollIntoView?.({block:'nearest'});
    for(const b of studio.querySelectorAll('[data-sp-open]'))b.setAttribute('aria-pressed',String(b.dataset.spOpen===o[0]));
  }
  const live=()=>state.active&&root.dataset.page==='perform';
  const safe=fn=>e=>{try{fn(e)}catch(x){collapse(x)}};
  function collapse(e){guard(leave,()=>{});fail(e,win)}
  root.addEventListener('click',safe(e=>{
    if(!live())return;
    const t=e.target.closest?.('[data-sp-open],[data-sp-close],[data-jumpto],.rd-main [data-do="advanced"]');
    if(!t)return;
    if(t.dataset.spOpen){const same=root.dataset.more==='open'&&root.dataset.moreAt===t.dataset.spOpen&&!!t.closest('.sp-more,.sp-look');more(!same,t.dataset.spOpen)}
    else if('spClose' in t.dataset)more(false);
    else if(t.dataset.jumpto){root.dataset.more='open';root.dataset.moreAt=t.dataset.jumpto}   // control-room.js has already switched the bank
    else {root.dataset.more='open';root.dataset.moreAt='all'}                                    // header "All controls"
  }));
  // the three keys under the preview: on this page they open the matching part of the drawer
  el.monitor.addEventListener('click',safe(e=>{
    const b=e.target.closest?.('.rvb-quick [data-rvb]');
    if(!b||!live())return;
    e.stopPropagation();more(true,QUICK[b.dataset.rvb]||'all');
  }),true);
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&root.dataset.more==='open')more(false)});
  root.addEventListener('rdlayout',e=>{if(!guard(()=>{if(e.detail==='studio')enter();else leave()},collapse)){/* collapsed to the twin deck */}});
  root.addEventListener('rdpage',safe(sync));
  api.more=(open,at)=>more(open!==false,at);
  api.leave=leave;
}

/** In-page inventory for the "nothing was lost" check: every control the Performance page can show after at most one
 *  navigation press. navs = selectors of the keys that only reveal controls (bank tabs, tray tabs, drawer openers). */
async function inventory(win,navs,reset){
  const doc=win.document,root=doc.getElementById('rdLive'),pause=ms=>new Promise(r=>win.setTimeout(r,ms));
  const shown=n=>n.getClientRects().length>0&&win.getComputedStyle(n).visibility!=='hidden';
  const scan=()=>{const out=[];for(const n of root.querySelectorAll('button,input,select,textarea,[role=slider]')){
    if(n.closest('nav[aria-label="Show workspace"],.sp-more,.sp-look,.sp-head,.mx-layout'))continue;
    if(!shown(n))continue;
    out.push(controlKey({tag:n.tagName.toLowerCase(),id:n.id,data:{...n.dataset},label:n.getAttribute('aria-label')||n.textContent}))}
    // the board's transport keys press the SAME site-player actions as the footer strip (review-board.js CONTROL_ACTIONS)
    const sh=doc.getElementById('rvBoard3')?.shadowRoot;
    if(sh)for(const [act,key] of TRANSPORT){const b=sh.querySelector('#transport [data-action="'+act+'"]');if(b&&shown(b))out.push(key)}
    return out};
  const found={};
  for(const k of scan())found[k]=0;
  for(const sel of navs){
    for(const nav of root.querySelectorAll(sel)){
      if(!shown(nav)||nav.disabled)continue;
      nav.click();await pause(120);
      for(const k of scan())if(!(k in found))found[k]=1;
      if(reset){reset();await pause(60)}
    }
  }
  return found;
}

const api={boot,fail,markup,lookName,pickLayout,DEFAULT_LAYOUT,frameSelector,splitSelectors,controlKey,inventoryDiff,guard,inventory,OPENERS:OPENERS.map(o=>o.slice()),NEEDS:NEEDS.map(n=>n[0]),
  ready:()=>state.ok,active:()=>state.active,failed:()=>state.failed,log:()=>state.log.slice(),mount};
return api;
});
