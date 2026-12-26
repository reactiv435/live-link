(function(root){
  'use strict';
  // Only fixed event fields travel over the avatar heartbeat. Never send the incoming event or landmarks.
  const token = x => typeof x === 'string' && /^[a-z0-9_-]{1,40}$/i.test(x) ? x : '-';
  const integer = n => Number.isFinite(n) ? Math.max(0,Math.min(Math.round(n),1e9)) : 0;
  function create(clock=Date.now){
    const start=clock(), tail=[];
    let seq=0, world='', mode='off', segment='free', announced=false;
    // Quality is the tracker's handedness score, never the fade of an effect.
    function add(kind, action, reason, hand=0, ms=0, samples=0, detail={}){
      if(kind==='segment')segment=token(action);
      if(kind==='mode')mode=token(action);
      if(kind==='world')world=token(action);
      const q=detail.score;
      const score=Number.isFinite(q)&&q>=0&&q<=1 ? Math.round(q*1000) : -1;
      tail.push([++seq, integer(clock()-start), token(kind), token(action), token(reason),integer(hand),integer(ms),integer(samples),
        token(mode),token(segment),token(world),token(detail.pose),score,integer(detail.cooldown)]);
      if(tail.length>32) tail.shift();
    }
    function scene(next, bg){
      if(!announced||next!==mode){ announced=true; mode=next; add('mode',next,'board'); }
      if(bg && bg!==world){ world=bg; add('world',world,'scene'); }
    }
    function observer(){
      let prev=new Set(), last='';
      return function(frame,result){
        const next=new Set();
        const d=result.decision;
        const hands=Array.isArray(frame?.hands)?frame.hands:[];
        const info=(id,pose)=>{
          const h=hands.find(v=>v.id===id)||hands.find(v=>v.seen!==false);
          return {pose:pose||h?.pose,score:h?.score,cooldown:result.cooldownMs};
        };
        for(const f of result.fired) add('shot',f.action,f.gesture,f.id,d?.ms,d?.samples,info(f.id,f.gesture));
        for(const [action,items] of Object.entries(result.held)){
          if(action==='trails') continue;
          for(const h of items) if(h.on){
            const key=action+'/'+h.id;
            if(!prev.has(key)) add('hold',action,h.gesture,h.id,d?.ms,d?.samples,info(h.id,h.gesture));
            next.add(key);
          }
        }
        prev=next;
        const key=d?d.intent+'/'+d.reason:'';
        if(d && key!==last) {
          const cool=d.reason==='cooldown';
          const detail=info(d.id,d.intent);
          if(cool)detail.cooldown=d.ms;
          add('gate',d.intent,d.reason,d.id,cool?0:d.ms,d.samples,detail);
        }
        last=key;
      };
    }
    return {add,scene,observer,packet:()=>({start,tail:tail.slice()})};
  }
  function receiver(){
    const events=[], sources=new Map();
    let missed=0, fires=0, gifts=0;
    function accept(p){
      if(!Number.isSafeInteger(p?.start)||p.start<=0||!Array.isArray(p.tail))return;
      let last=sources.get(p.start)||0;
      for(const row of p.tail.slice(-32)){
        if(!Array.isArray(row))continue;
        const [id,t,k,a,r,h,ms,n,mode,segment,world,pose,score,cooldown]=row;
        if(!Number.isSafeInteger(id)||id<=last||id>1e9||!['shot','hold','mode','world','gift','gift-fx','gate','segment','marker','face','calibration','spell'].includes(k))continue;
        missed+=id-last-1; last=id;
        if(k==='shot'||k==='hold') fires++;
        if(k==='gift') gifts+=Math.min(9999,integer(n)||1);
        events.push({start:p.start,id,elapsedMs:integer(t),kind:k,action:token(a),reason:token(r),hand:integer(h),heldMs:integer(ms),samples:integer(n),
          mode:token(mode),segment:token(segment),world:token(world),pose:token(pose),
          handednessScore:Number.isInteger(score)&&score>=0&&score<=1000?score/1000:null,cooldownMs:integer(cooldown)});
        if(events.length>100000){events.splice(0,1000);missed+=1000;}
      }
      sources.set(p.start,last);
      if(sources.size>64)sources.delete(sources.keys().next().value);
    }
    return {accept,summary:()=>({fires,gifts,missed,rows:events.length}),exportData:()=>{
      const byKind={},byAction={},byWorld={};
      for(const e of events){
        const count=e.kind==='gift'?e.samples||1:1;
        byKind[e.kind]=(byKind[e.kind]||0)+count;
        const key=e.kind+'/'+e.action; byAction[key]=(byAction[key]||0)+count;
        if(e.kind==='world')byWorld['world/'+e.action]=(byWorld['world/'+e.action]||0)+1;
      }
      return {version:2,fires,gifts,missed,byKind,byAction,byWorld,events:events.slice()};
    }};
  }
  const api={create,receiver};
  if(typeof module==='object' && module.exports)module.exports=api;
  else { root.RV27Log=api; root.rv27Trace=create(); root.rv27Report=receiver(); }
})(globalThis);
