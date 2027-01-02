// WHAT IS ON MY SHOW: one box on Setup (Jan 1). Three keys set everything at once, and every part has its own row.
// It owns no setting. A row reads the real switch and presses the real switch, so it can never say something else than
// the desk does. A part that has not opened yet reads null: it is shown as waiting, never guessed and never pressed.
// It never changes the look, the picture source, the background, the song or who is on stage.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  if(root.top!==root)return;
  root.RVMyShow=Object.freeze({mount(host,v){if(host&&v)api.mount(root,host);},now:()=>api.which(root)});
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  const set=w=>w.__vt?.settings,bool=x=>typeof x==='boolean'?x:null;
  const dir=w=>w.RVShowDirector?.desk?.choose?w.RVShowDirector.desk:null;
  // plan: what Simple, Standard and Full show set. A list = the first is set, any of them counts.
  const ROWS=Object.freeze([
    {id:'cards',name:'Song cards and grades',note:'Now playing, grades, passes and thank-you cards',plan:[true,true,true],
      get:w=>bool(w.RVCardDesk?.view?.().state?.enabled),set:(w,x)=>w.RVCardDesk.set('enabled',x)},
    {id:'hype',name:'Hype bar',note:'The bar and the flames around you',plan:[true,true,true],
      get:w=>set(w)?set(w).hypeBar!=='off':null,set:(w,x)=>w.__vt.showPart('hype',x)},
    {id:'mochis',name:'Mochis',note:'The little viewers on your stream',plan:[true,true,true],
      get:w=>set(w)?set(w).mochisOn!==false:null,set:(w,x)=>w.__vt.showPart('mochis',x)},
    {id:'names',name:'Names and roll call',note:'Viewer names, new links and the roll call board',plan:[true,true,true],
      get:w=>set(w)?set(w).rollcall!==false:null,set:(w,x)=>w.__vt.showPart('names',x)},
    {id:'banner',name:'Viewer banner',note:'Up next, and how it works',plan:[true,true,true],
      get:w=>bool(w.RVShowBanner?.desk?.on?.()),set:(w,x)=>{if(w.RVShowBanner.desk.on()!==x)w.RVShowBanner.desk.toggle();}},
    {id:'wave',name:'Waveform',note:'The sound wave of the song',plan:[false,true,true],
      get:w=>bool(w.RVStageWave?.desk?.on?.()),set:(w,x)=>w.RVStageWave.desk.set(x)},
    {id:'lights',name:'Back lights',note:'Lamps, beams, lasers and fire behind you',plan:[false,true,true],
      get:w=>set(w)?set(w).backLights!==false:null,set:(w,x)=>w.__vt.setBackLights(x)},
    {id:'face',name:'Effects by themselves',note:'Your face and hands start effects without a key',plan:[false,true,true],
      get:w=>bool(w.RVMagicAuto?.on),set:(w,x)=>w.RVMagicAuto.set(x)},
    {id:'hands',name:'Hand magic',note:'Spells and effects from your hands',plan:[false,true,true],
      get:w=>set(w)?set(w).handsOff!==true:null,set:(w,x)=>w.__vt.pickHands(x?(w.RVMagicAuto?.on===true?'fire':'flow'):'off')},
    {id:'auto',name:'Auto moments',note:'The show picks small moments for you',plan:['off','chill',['show','chaos']],levels:{off:'Off',chill:'Chill',show:'Show',chaos:'Chaos'},
      get:w=>{const d=dir(w);return d?d.on?d.energy:'off':null;},
      set:(w,x)=>{const d=dir(w);if(x!=='off')d.choose({energy:x});d.choose({run:x!=='off'});},flip:(w,x)=>x==='off'?(dir(w).energy||'show'):'off'},
    {id:'jokes',name:'Mochi talk',note:'What the Mochis say',plan:['off','mild',['spicy','mild+']],levels:{off:'Off',mild:'Mild','mild+':'Mild+',spicy:'Spicy'},
      get:w=>{const d=dir(w);return d?d.allowed?.chatter===false?'off':({1:'mild',2:'mild+'})[d.spice]||'spicy':null;},
      set:(w,x)=>{const d=dir(w);if(x!=='off')d.choose({spice:({mild:1,'mild+':2})[x]||3});d.choose({cat:'chatter',on:x!=='off'});},flip:(w,x)=>x==='off'?({1:'mild',2:'mild+'})[dir(w).spice]||'spicy':'off'},
    {id:'cannon',name:'Gift cannon',note:'Gifts are shot at you',plan:[false,true,true],
      get:w=>set(w)?set(w).msl!==false:null,set:(w,x)=>w.__vt.showPart('cannon',x)},
    {id:'tricks',name:'Chat tricks',note:'Words in chat set off mask tricks',plan:[false,true,true],
      get:w=>bool(set(w)?.v8?.chat),set:(w,x)=>w.__vt.v8Set({chat:x})},
    {id:'votes',name:'Surprise votes',note:'A vote can start by itself',plan:[false,false,[false,true]],
      get:w=>bool(set(w)?.v8?.rand),set:(w,x)=>w.__vt.v8Set({rand:x})},
  ].map(Object.freeze));
  const MIXES=Object.freeze([['simple','Simple show','You, the song, the names and the Mochis. Nothing else moves by itself.'],
    ['standard','Standard show','Lights, hand magic and a few calm moments.'],['full','Full show','Everything.']]);
  const row=id=>ROWS.find(r=>r.id===id);
  function value(w,id){try{const x=row(id)?.get(w);return x===undefined?null:x;}catch{return null;}}
  function put(w,id,x){if(x===null||x===undefined||value(w,id)===null||value(w,id)===x)return false;try{row(id).set(w,x);return true;}catch{return false;}}
  const fits=(want,x)=>Array.isArray(want)?want.includes(x):want===x;
  function which(w){
    const known=ROWS.map(r=>[r,value(w,r.id)]).filter(([,x])=>x!==null);if(!known.length)return '';
    const i=MIXES.findIndex((m,n)=>known.every(([r,x])=>fits(r.plan[n],x)));return i<0?'':MIXES[i][0];
  }
  const words=w=>{const m=MIXES.find(m=>m[0]===which(w));return 'You are on: '+(m?m[1]:'your own mix');};
  function press(w,id){const x=value(w,id),r=row(id);return x===null?false:put(w,id,r.flip?r.flip(w,x):!x);}
  const mix=w=>Object.fromEntries(ROWS.map(r=>[r.id,value(w,r.id)]));
  /** sets one of the three, only where it differs; returns the mix from before (for Undo) */
  function apply(w,name){
    const n=MIXES.findIndex(m=>m[0]===name),was=mix(w);if(n<0)return null;
    for(const r of ROWS)if(!fits(r.plan[n],was[r.id]))put(w,r.id,Array.isArray(r.plan[n])?r.plan[n][0]:r.plan[n]);
    return was;
  }
  function restore(w,was){for(const r of ROWS)put(w,r.id,was?.[r.id]);}

  function mount(w,host){
    const d=w.document;let back=null;
    host.innerHTML='<header class="rd-my-head"><h2>What is on my show</h2><p id="rdMyNow" role="status"></p></header>'+
      '<div class="rd-my-mixes" role="group" aria-label="What is on my show">'+MIXES.map(([id,name,note])=>
        '<button type="button" id="rdMyMix-'+id+'" data-my-mix="'+id+'" aria-pressed="false"><b>'+name+'</b><small>'+note+'</small></button>').join('')+
      '<button type="button" id="rdMyUndo" disabled><b>Undo</b><small>Back to your mix from before.</small></button></div>'+
      '<details class="rd-my-more"><summary>Switch single parts on or off</summary><div class="rd-my-rows">'+ROWS.map(r=>
        '<button type="button" role="switch" id="rdMyRow-'+r.id+'" data-my-row="'+r.id+'" aria-checked="false" aria-label="'+r.name+'"><span><b>'+r.name+'</b><small>'+r.note+'</small></span><i></i></button>').join('')+'</div></details>';
    const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;},attr=(e,k,x)=>{if(e.getAttribute(k)!==x)e.setAttribute(k,x);};
    function paint(){
      const now=which(w);text(d.getElementById('rdMyNow'),words(w));
      for(const b of host.querySelectorAll('[data-my-mix]'))attr(b,'aria-pressed',String(b.dataset.myMix===now));
      const u=d.getElementById('rdMyUndo');if(u.disabled!==!back)u.disabled=!back;
      for(const b of host.querySelectorAll('[data-my-row]')){
        const r=row(b.dataset.myRow),x=value(w,r.id),on=x!==null&&x!==false&&x!=='off';
        attr(b,'aria-checked',String(on));if(b.disabled!==(x===null))b.disabled=x===null;
        text(b.querySelector('i'),x===null?'Opening':r.levels?r.levels[x]||'On':on?'On':'Off');
      }
    }
    host.addEventListener('click',e=>{
      const b=e.target.closest?.('button');if(!b||b.disabled)return;
      if(b.dataset.myMix){const was=mix(w),had=which(w);apply(w,b.dataset.myMix);if(had!==which(w)||!had)back=was;}
      else if(b.dataset.myRow)press(w,b.dataset.myRow);
      else if(b.id==='rdMyUndo'){const was=back;back=null;restore(w,was);}
      paint();
    });
    paint();w.setInterval(()=>{if(host.getClientRects().length)paint();},500);
  }
  return {ROWS,MIXES,value,which,words,press,apply,restore,mix,mount};
});
