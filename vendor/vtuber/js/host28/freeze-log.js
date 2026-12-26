// THE FREEZE RECORDER, page side (desk and audience page). It watches the page's own clock. When the page stood still for a
// quarter of a second or more it says how long and what was going on, in one short line that the app keeps on this PC
// (src/core/freeze-watch.js). It measures only: one number per picture, no reading of files, nothing about viewers.
(function(root){
  'use strict';
  const GAP=250,LOOK=4000;
  const clean=s=>String(s||'').toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,36);
  /** a file of the show by its bare name. Viewer pictures, covers and addresses are never named. */
  function fileName(url,origin){
    try{const u=new URL(url,origin);if(u.origin!==origin||!/^\/(?:js|mask|assets|tracking|vendor)\//.test(u.pathname))return '';return clean(u.pathname.split('/').pop());}catch{return '';}
  }
  /** a: {gap, busy (ms of page code in the gap), script, files [], marks []} -> the line after the length */
  function words(a){
    const out=[];
    out.push(a.busy>=a.gap*.5?'page busy':a.busy>=a.gap*.2?'page part busy':'page waiting for the pc');
    if(a.script)out.push('in '+a.script);
    if(a.files?.length)out.push('loading '+a.files.slice(0,2).join(' ')+(a.files.length>2?' +'+(a.files.length-2):''));
    for(const m of (a.marks||[]).slice(-2))out.push(m);
    return out.join(' + ').slice(0,120);
  }
  // Only which kind of thing changed, never its content.
  function changes(before,now){const r=[];for(const k of Object.keys(now))if(before&&before[k]!==now[k])r.push(k+' change');return r;}
  // What the show is doing, for the minute line (src/core/memory-watch.js). Compared here; only notes() leaves the page.
  function now(root,L){
    const v=root.__vt,s=v?.settings||v?.state?.avatar,o={},ask=f=>{try{return f();}catch{return undefined;}};
    if(s){o.host=s.camMode?'cam':s.mask?'mask':String(s.character||'');o.world=String((s.mask?s.maskBg:0)||s.world||s.bg||'');}
    const cast=ask(()=>root.RVHandSpells?.news?.().items.filter(r=>r[1]!=='miss').pop());if(cast)o.spell=String(cast[0]);
    const song=ask(()=>root.RVSongDrive?.status?.());if(song)o.song=song.live?'on:'+song.key:'off';
    const crowd=ask(()=>root.RVMochiLive?.status?.());if(crowd)o.mochis=String(crowd.n||0);
    return o;
  }
  // Fixed words. A host or world is named only when it is in the show's own list.
  function notes(before,o,L){
    const out=[],known=(k,x)=>k==='host'?['cam','mask'].includes(x)||!!L?.CHARACTERS&&Object.hasOwn(L.CHARACTERS,x):k==='world'&&[...(L?.BACKGROUNDS||[]),...(L?.MASK_BACKGROUNDS||[]),...(L?.MASK_WORLDS||[])].includes(x);
    if(before)for(const k of Object.keys(o))if(before[k]!==o[k]&&(k!=='spell'||o[k]))out.push(known(k,o[k])?k+' '+o[k]:k);
    return out;
  }
  // THE ACTION LOG (src/core/action-log.js): what was switched, how long until the new picture stood, and the rate just after.
  // Only the show's own words are named; anything else is its kind alone.
  function acting(root,L){
    const o={},v=root.__vt,s=v?.settings||v?.state?.avatar,hold=root.RVStageHold?.status?.(),ask=f=>{try{return f();}catch{return undefined;}};
    const own=x=>[...(L?.BACKGROUNDS||[]),...(L?.MASK_BACKGROUNDS||[]),...(L?.MASK_WORLDS||[])].includes(x);
    if(hold&&s){
      const k=s.on===false?'off':s.mask?(s.camMode?'cam':'mask:'+(s.maskStyle||'classic')):'hero:'+(s.character||'ryo'),id=k.split(':')[1];
      o.look=!id||(L?.MASK_STYLES_ALL||[]).includes(id)||(root.RVCast?.ids||[]).includes(id)||Object.hasOwn(L?.CHARACTERS||{},id)?k:'';
      const w=String((s.mask?s.maskBg:0)||s.hostWorld||s.bg||'');o.world=own(w)?w:'';o.worldKey=w;o.lookKey=k;
      const cast=ask(()=>root.RVHandSpells.news().items.filter(r=>r[1]!=='miss').pop());o.spell=cast&&/^[a-z][a-z-]{0,19}$/.test(cast[3])?cast[3]:'';o.spellKey=cast?String(cast[0]):'';
      const song=ask(()=>root.RVSongDrive.status());o.song=song?.live?'on':'off';o.songKey=song?.live?'on:'+song.key:'off';
      o.film=o.filmKey=ask(()=>root.RVWatchParty.stage.status().on)?'on':'off';
    }else if(v?.settings){o.calibration=o.calibrationKey=root.VTShowTab?.calibrating?.()?'on':'off';}
    return o;
  }
  const LATE=25000,AFTER=3000,KINDS=['look','world','spell','film','song','calibration'];
  /** now(), say(line), read() -> acting(), hold() -> the stage's own status or null, busy() -> a world still loads */
  function actions({now,say,read,hold,busy}){
    let was=null;const open=new Map();
    return function tick(){
      const o=read(),t=now(),q=hold();
      if(was)for(const k of KINDS){
        const key=k+'Key';
        if(o[key]===undefined||was[key]===undefined||o[key]===was[key]||(k==='spell'&&!o[key]))continue;
        const word=k+(o[k]?' '+o[k]:''),before=open.get(k);
        if(before&&!before.ready)say(before.word+' = replaced');
        say(word);
        if(k==='calibration')continue;            // the desk draws no show picture: the app adds the rate
        if(o.lookKey==='off'){open.clear();continue;}      // off: there is no picture to wait for
        // a new look or world knows the moment it was asked for
        const at=(k==='look'||k==='world')&&q&&q.since<1500?t-q.since:t;
        open.set(k,{word,at,seen:t,frames:q?.frames||0,ready:0});
      }
      was={...was,...o};
      for(const [k,a] of open){
        if(!a.ready){
          const drawn=q&&q.frames-a.frames>=(k==='look'||k==='world'?8:2);
          if(drawn&&q.mode==='clear'&&!((k==='look'||k==='world')&&busy())){a.ready=t;a.took=Math.round(t-a.at);a.from=q.frames;}
          else if(t-a.seen>LATE){say(a.word+' = late');open.delete(k);}
        }else if(t-a.ready>=AFTER){say(a.word+' = '+a.took+' '+Math.max(0,Math.min(999,Math.round((q.frames-a.from)*1000/(t-a.ready))))+' fps');open.delete(k);}
      }
    };
  }
  const api={words,fileName,changes,now,notes,acting,actions};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const d=root.document,perf=root.performance;if(!d||!perf)return;
  const long=[],files=[],marks=[];let seen=null,last=perf.now(),skip=true,told=0;
  const recent=(list,now)=>{while(list.length&&now-list[0].at>LOOK)list.shift();return list;};
  const watch=(type,fn)=>{try{if(root.PerformanceObserver?.supportedEntryTypes?.includes(type))new root.PerformanceObserver(l=>{for(const e of l.getEntries())fn(e);}).observe({type});}catch{}};
  const frames=root.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame');
  watch(frames?'long-animation-frame':'longtask',e=>{
    const s=(e.scripts||[]).slice().sort((a,b)=>b.duration-a.duration)[0];
    const from=s?fileName(s.sourceURL||s.name||'',root.location.origin):'',f=s?clean(s.sourceFunctionName):'';
    long.push({at:e.startTime+e.duration,start:e.startTime,ms:e.duration,script:from?from+(f?'-'+f:''):''});if(long.length>40)long.shift();
  });
  watch('resource',e=>{const n=fileName(e.name,root.location.origin);if(n&&e.duration>30){files.push({at:e.responseEnd,name:n});if(files.length>60)files.shift();}});
  function state(){
    const v=root.__vt,s=v?.settings;
    if(!s)return {};
    return {host:[s.mask,s.character,s.camMode].join(),mask:s.maskStyle,world:[s.bg,s.world,s.maskBg].join(),hand:v.handMode?.()||'',calibration:!!root.VTShowTab?.calibrating?.(),portrait:!!v.live?.on};
  }
  let was=null;
  const tell=()=>{const o=now(root,root.VTLogic);for(const n of notes(was,o,root.VTLogic)){root.console.info('[change] '+n);marks.push({at:perf.now(),name:clean(n)});}was={...was,...o};};
  root.setInterval(()=>{try{root.console.info('[size] heap '+Math.round((perf.memory?.usedJSHeapSize||0)/1048576)+' dom '+d.getElementsByTagName('*').length+' pictures '+(d.images.length+d.getElementsByTagName('canvas').length+d.getElementsByTagName('video').length));}catch{}},60000);
  root.setInterval(()=>{tell();const n=state();for(const m of changes(seen,n))marks.push({at:perf.now(),name:m});seen=n;if(marks.length>20)marks.splice(0,10);},500);
  const act=actions({now:()=>perf.now(),say:x=>root.console.info('[action] '+x),read:()=>acting(root,root.VTLogic),
    hold:()=>root.RVStageHold?.status?.()||null,
    busy:()=>{try{const w=root.RVHostWorld?.status?.();return w?w.state==='loading':root.VTMaskPage?.showPack?.mask?.()?.backgroundBusy?.()===true;}catch{return false;}}});
  root.setInterval(()=>{try{act();}catch{/* a log can never stop the show */}},120);
  /** other show parts may say what they are doing: RVFreeze.mark('spell'). Fixed words only. */
  const mark=k=>{const n=clean(k);if(n)marks.push({at:perf.now(),name:n});};
  d.addEventListener('visibilitychange',()=>{skip=true;});
  function frame(){
    const now=perf.now(),gap=now-last,from=last;last=now;
    if(d.hidden)skip=true;
    else if(skip)skip=false;
    else if(gap>=GAP&&gap<120000&&now-told>1000){
      told=now;
      // One moment later, so the browser's own note about this gap has arrived.
      root.setTimeout(()=>{
        const inGap=long.filter(l=>l.at>from&&l.start<now),busy=inGap.reduce((s,l)=>s+Math.min(l.at,now)-Math.max(l.start,from),0),top=inGap.sort((a,b)=>b.ms-a.ms)[0];
        root.console.info('[freeze] '+Math.round(gap)+'ms '+words({gap,busy,script:top?.script,files:[...new Set(recent(files,now).map(f=>f.name))],marks:recent(marks,now).map(m=>m.name)}));
      },300);
    }
    root.requestAnimationFrame(frame);
  }
  root.requestAnimationFrame(frame);
  root.RVFreeze=Object.freeze({...api,mark});
})(typeof window!=='undefined'?window:globalThis);
