/* ReactivVibeAI 2.8 • local audience study.
   Each instance lives for one host show. Pass monotonic seconds and only the
   verified, visible viewers already admitted by the host. No network or storage.
   Likes are positive per-viewer deltas, never a running room total. */
(function(root){
'use strict';
function idOf(x) {
  // Keep the same uncoerced 1–32 digit identity as the site and live roster.
  return typeof x==='string' && /^[1-9][0-9]{0,31}$/.test(x)?x:null;
}
function create(){
 const joined=new Map(),pending=new Map(),active=new Map();
 let crowd=0,last=-Infinity,ambient=-Infinity,focus=null;
 function roster(viewers){
   joined.clear();
   for(const v of viewers){
     const uid=idOf(v.uid);
     if(uid&&v.linked===true&&v.visible===true&&v.entered===true&&v.removed!==true)joined.set(uid,v.slot);
   }
   for(const table of [pending,active])for(const uid of table.keys())if(!joined.has(uid))table.delete(uid);
   if(focus&&!joined.has(focus.uid))focus=null;
 }
 function like(ev,now){
   if(!Number.isFinite(now)||!ev||ev.type&&ev.type!=='like')return false;
   const n=Math.floor(Number(ev.count ?? ev.likeCount));
   if(!Number.isFinite(n)||n<1)return false;
   const raw=ev.userId??ev.uid,uid=idOf(raw);
   if(raw==null){crowd=Math.min(32,crowd+n);return true}
   if(!uid)return false;
   if(!joined.has(uid))return false;
   pending.set(uid,Math.min(32,n+(pending.get(uid)||0)));
   return true;
 }
 function greet(raw,t){
   const uid=idOf(raw);if(!joined.has(uid)||!Number.isFinite(t))return false;
   focus={uid,start:t,until:t+2.4};return true;
 }
 function frame(t){
   if(!Number.isFinite(t))return {responses:new Map(),wave:-1,focus:null};
   if((pending.size||crowd)&&t-last>=.08){
     last=t;
     for(const [uid,n]of pending){
       const prev=active.get(uid),extend=prev&&t<=prev.end;
       const energy=Math.min(1,(extend?Math.max(0,prev.energy-.6*(t-prev.last)):0)+.25+.19*Math.log2(n));
       active.set(uid,{start:extend?prev.start:t,last:t,end:t+.78+.42*energy,energy});
     }
     pending.clear();
     if(crowd&&t-ambient>1.1)ambient=t;
     crowd=0;
   }
   if(focus&&t>focus.until)focus=null;
   const responses=new Map();
   for(const [uid,v] of active){
     if(t>v.end||!joined.has(uid)){active.delete(uid);continue}
     responses.set(joined.get(uid),{age:t-v.start,pulse:t-v.last,energy:v.energy,left:v.end-t});
   }
   return {responses,wave:t-ambient<1.35?t-ambient:-1,focus:focus?{slot:joined.get(focus.uid),age:t-focus.start}:null};
 }
 function clear(){joined.clear();pending.clear();active.clear();focus=null;crowd=0;last=ambient=-Infinity}
 return {roster,like,greet,frame,clear};
}
root.RVMochiCheers={create};
})(typeof globalThis!=='undefined'?globalThis:this);
