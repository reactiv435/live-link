// Private, opt-in rehearsal. The only retained items are numeric samples and fixed cue names.
// No pictures, mesh, microphone, usernames, messages, links or device identifiers.
(function(root,factory){
  const model=factory();
  if(typeof module==='object'&&module.exports)module.exports=model;
  else root.RVRehearsal=model;
})(globalThis,function(){
  'use strict';
  const FREE=20*60*1000, END=FREE+10*60*1000;
  const warm=[
    ['talk','Talk as you would during a review','Use your hands naturally. No intentional effects.'],
    ['drink','Talk and take a few sips','Move a cup to your mouth the way you normally do.'],
    ['dance','Dance to a song','Move freely, including turns and arm sweeps.'],
    ['poi','Move as if you’re spinning poi','Use both wrists and change pace. Keep enough space around you.']
  ];
  const cues=[
    ['flame','Raise one palm','Bring one open hand up and hold it flat for one second.'],
    ['snap','Clap once','Start with hands apart. Clap once, then separate your hands.'],
    ['fireball','Charge, then push','Cup both hands for one second. Push them forward together.']
  ];
  const bounds=(t,a,b)=>Math.min(b,Math.max(a,t));
  const rounded=(v,k=10000)=>Math.round(v*k)/k;
  function task(ms){
    const t=bounds(Math.floor(ms),0,END);
    if(t>=END)return {kind:'end',at:END,until:END,title:'Rehearsal complete',note:''};
    if(t<FREE){
      const i=Math.floor(t/300000),[name,title,note]=warm[i];
      return {kind:'free',i,name,title,note,at:i*300000,until:(i+1)*300000};
    }
    const i=Math.floor((t-FREE)/10000),at=FREE+i*10000;
    const [name,title,note]=cues[i%cues.length];
    return {kind:'cue',i,name,title,note,at,go:at+3000,until:at+10000};
  }
  function compact(a,n){
    if(!a||a.length!==n)return null;
    const out=[];
    for(const v of a){
      if(!Number.isFinite(v)||Math.abs(v)>10000)return null;
      out.push(rounded(v));
    }
    return out;
  }
  function hand(h){
    const lm=compact(h?.lm,63),wd=compact(h?.world,63);
    if(!lm)return null;
    return {s:h.handed==='Right'||h.handed===1?'Right':'Left',p:Number.isFinite(h.score)?rounded(bounds(h.score,0,1),1000):0,lm,wd};
  }
  const finite=n=>Number.isFinite(n)?rounded(bounds(n,-9999,9999),10):null;
  const bool=x=>typeof x==='boolean'?x:null;
  function health(stats){
    const p=stats?.phone;
    if(!p?.live)return {live:false};
    return {live:true,temperature:finite(p.batteryC),battery:finite(p.battery),thermal:finite(p.thermal),charging:bool(p.charging),
      plugged:bool(p.plugged),stale:!!p.stale,saver:bool(p.saver),level:finite(p.heatLevel),
      face:finite(p.faceFps),hands:finite(p.handFps),camera:finite(p.camFps),delay:finite(p.delay?.p95)};
  }
  function create(now,span){
    const start=now(),packets=[],counts={h:0,f:0,readings:0,visible:0,two:0,faces:0,dropped:0};
    const encoder=new TextEncoder();
    let stopped=false,duration=0,curr=[],bytes=0,reason='',current=-1,last={h:-Infinity,f:-Infinity,health:-Infinity};
    let sourceTime={h:-Infinity,f:-Infinity},truncated=false;
    const skip=new Set();
    const elapsed=()=>stopped?duration:bounds(Math.floor(now()-start),0,END);
    function flush(){
      if(!curr.length)return;
      const part=encoder.encode(curr.join(''));bytes+=part.byteLength;packets.push(part);curr=[];
      if(bytes>160*1024*1024)truncated=true;
    }
    function add(r){
      curr.push(JSON.stringify(r)+'\n');if(curr.length>=180)flush();
    }
    add({k:'meta',version:1,duration:END,free:FREE,span:span>=.07&&span<=.45?rounded(span):null});
    function tick(stats){
      if(stopped)return;
      const t=elapsed(),q=task(t);
      if(q.kind==='end'||truncated){stop(truncated?'limit':'end');return;}
      if(q.at!==current){current=q.at;add({k:q.kind,t:q.at,go:q.go,name:q.name,i:q.i});}
      if(t-last.health>=1000){
        last.health=t;counts.readings++;
        add({k:'health',t,...health(stats)});
      }
    }
    function push(k,m){
      if(stopped||truncated||(k!=='h'&&k!=='f'))return;
      const t=elapsed();if(t>=END)return;
      if(!m||!Number.isFinite(m.at)||m.at<=sourceTime[k]||t<=last[k]||!(m.w>=1&&m.w<=16000&&m.h>=1&&m.h<=16000)){
        counts.dropped++;return;
      }
      // Keep at most 30 distinct samples/s from each stream. Never turn duplicates into evidence.
      if(Math.floor(t*.03)===Math.floor(last[k]*.03))return;
      sourceTime[k]=m.at;last[k]=t;
      const header={k,t,w:Math.round(m.w),h:Math.round(m.h)};
      if(k==='h'){
        const hands=Array.isArray(m.hands)?m.hands.slice(0,2).map(hand).filter(Boolean):[];
        add({...header,hands});
        if(hands.length)counts.visible++;
        if(hands.length===2)counts.two++;
      }else{
        const bs=compact(m.bs,52),mat=compact(m.mat,16);
        if(bs&&mat){counts.faces++;add({...header,ok:true,bs,m:mat});}
        else add({...header,ok:false});
      }
      counts[k]++;
    }
    function miss(){
      const q=task(elapsed());
      if(!stopped&&q.kind==='cue'&&!skip.has(q.i)){
        skip.add(q.i);add({k:'skip',i:q.i,t:elapsed()});
      }
    }
    function stop(why){
      if(stopped)return;
      duration=elapsed();stopped=true;
      reason=['end','limit','manual','hidden','output','offline','changed'].includes(why)?why:'manual';
      add({k:'end',t:duration,reason,counts,skipped:skip.size});flush();
    }
    function status(){
      const t=elapsed(),q=task(t);
      return {q,t,stopped,reason,counts:{...counts},skipped:skip.size,missed:skip.has(q.i),bytes};
    }
    function discard(){stop('manual');packets.length=0;bytes=0;curr=[];}
    return {tick,hand:m=>push('h',m),face:m=>push('f',m),miss,stop,status,discard,
      file:()=>stopped&&packets.length?new Blob(packets,{type:'application/x-ndjson'}):null};
  }
  return {task,create,health,FREE,END};
});
