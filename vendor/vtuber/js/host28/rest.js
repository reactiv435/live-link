// One accepted guided capture serves the classical Mask and both native hosts.
// No images or extra landmark sets. Store only the 52 rest values, robust
// noise floors and a few dimensionless facial proportions per input.
((G,factory)=>{
  const moduleApi=factory();
  if(typeof module==='object'&&module.exports)module.exports=moduleApi;
  else G.RVHostRest=moduleApi;
})(typeof window==='undefined'?globalThis:window,()=>{
'use strict';
const median=row=>{const a=row.slice().sort((x,y)=>x-y),i=a.length>>1;return a.length%2?a[i]:.5*(a[i-1]+a[i])};
const round=x=>Math.round(x*1e6)/1e6;
const kind=x=>x==='webcam'||x==='phone',slot=n=>n===1||n===2||n===3;
const key=(id,camera)=>slot(id)&&kind(camera)?id+'-'+camera:null;
const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const mm=['puff','sneerL','sneerR'];
const metrics=m=>!!m&&mm.every(k=>finite(m[k],0,8));
const lips=['width','upper','thickness'];
const validMouth=m=>!!m&&finite(m.width,.25,1.12)&&finite(m.upper,.055,.52)&&finite(m.thickness,.04,.46);
// Ratios relative to the outer eye distance, with the depth component
// restored before comparing a side view to a front-facing neutral.
function mouthShape(lm,w,h){
  if(lm?.length!==1434||!(w>0&&h>0))return null;
  const distance=(a,b)=>Math.hypot((lm[3*b]-lm[3*a])*w,(lm[3*b+1]-lm[3*a+1])*h,(lm[3*b+2]-lm[3*a+2])*w);
  const span=distance(33,263);
  if(!(span>22))return null;
  const m={width:distance(61,291)/span,upper:distance(2,13)/span,thickness:(distance(0,13)+distance(14,17))/span};
  return validMouth(m)?m:null;
}
// The scan asks for a relaxed face looking ahead. A host who glanced aside in it left a one-sided look as
// their rest, and that side was then lost to them for good. A small lean stays, more than .12 is a glance.
// MediaPipe order without _neutral: in left, in right, out left, out right.
function ahead(rest){
  const [inL,inR,outL,outR]=[12,13,14,15];
  for(const [a,b,c,d] of [[outL,inR,inL,outR],[inL,outR,outL,inR]]){
    const one=(rest[a]+rest[b])/2,most=(rest[c]+rest[d])/2+.12;
    if(one>most){rest[a]*=most/one;rest[b]*=most/one;}
  }
}
function clean(cal){
  if(cal?.v!==1||!Array.isArray(cal.rest)||cal.rest.length!==52||
     !Array.isArray(cal.sigma)||cal.sigma.length!==52)return null;
  const rest=Array.from(cal.rest),sigma=Array.from(cal.sigma);
  if(!rest.every(v=>finite(v,0,1))||!sigma.every(v=>finite(v,.0029,.061)))return null;
  ahead(rest);
  const mesh=metrics(cal.mesh)?Object.fromEntries(mm.map(k=>[k,round(cal.mesh[k])])):null;
  return {v:1,rest:rest.map(round),sigma:sigma.map(round),mesh,
    ...(validMouth(cal.oral)?{oral:Object.fromEntries(lips.map(k=>[k,round(cal.oral[k])]))}:null),
    ...(typeof cal.reflected==='boolean'?{reflected:cal.reflected}:null),
    ...(['phone','cam','display','obs','file'].includes(cal.family)?{family:cal.family}:null)};
}
function measure(id,frames,Fid,reflected,family){
  if(!slot(id)||!Array.isArray(frames)||frames.length<12||!Fid?.meshMetrics)return null;
  const source=frames[0]?.source;
  if(!kind(source)||frames.some(f=>f.source!==source))return null;
  const rows=frames.filter(f=>f?.bs?.length===52&&f.bs.every(x=>finite(x,0,1)));
  if(rows.length<12)return null;
  const rest=[],sigma=[];
  // VTM1 slot 0 is _neutral. The optional final tongue control defaults to 0.
  for(let i=1;i<=51;i++){
    const scores=rows.map(f=>f.bs[i]),centre=median(scores);
    rest.push(centre);
    sigma.push(Math.max(.003,Math.min(.06,1.4826*median(scores.map(x=>Math.abs(x-centre))))));
  }
  rest.push(0);sigma.push(.008);
  const sizes=rows.map(f=>Fid.meshMetrics(f.lm,f.w,f.h)).filter(metrics);
  const mesh=sizes.length>=8?Object.fromEntries(mm.map(k=>[k,median(sizes.map(s=>s[k]))])):null;
  const proportions=rows.map(f=>mouthShape(f.lm,f.w,f.h)).filter(validMouth);
  const oral=proportions.length>=8?Object.fromEntries(lips.map(k=>[k,median(proportions.map(m=>m[k]))])):null;
  const fit=clean({v:1,rest,sigma,mesh,oral,reflected,family});
  return fit?{id,source,fit}:null;
}
function merge(prior,next){
  const sets={};
  for(const id of [1,2,3])for(const camera of ['phone','webcam']){
    const k=key(id,camera),v=clean(prior?.[k]);if(v)sets[k]=v;
  }
  const k=key(next?.id,next?.source),f=clean(next?.fit);
  if(k&&f)sets[k]=f;
  return sets;
}
// One shared local read per revision for all native models. Avoid carrying
// the Mask's neutral mesh into the portrait renderer.
let requested=-1,loaded=-1,profiles={},retryAt=0,pending=false,revision=0;
function read(stamp){
  const r=Number.isSafeInteger(stamp)&&stamp>0?stamp:0;
  if(r!==requested){requested=r;loaded=-1;profiles={};pending=false;retryAt=0;revision++}
  if(!r||pending||loaded===r||performance.now()<retryAt)return;
  const ticket=revision;
  pending=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3600);
  fetch('/api/vt/mask-rest?native=1',{cache:'no-store',signal:controller.signal})
    .then(reply=>{if(!reply.ok)throw Error('Local calibration unavailable');return reply.json()})
    .then(sets=>{
      if(ticket!==revision)return;
      profiles=merge(sets,null);loaded=r;
    }).catch(()=>{if(ticket===revision)retryAt=performance.now()+12500})
    .finally(()=>{clearTimeout(timer);if(ticket===revision)pending=false});
}
function get(id,source){return profiles[key(id,source)]||null}

// Native face timing is private to each selected portrait. The worker sends
// a named sample (at, sent) immediately before its matching VTM1 (at). Both
// are in the hub epoch, including phone captures converted by phone-hub.
// The renderer ages everything on performance.now(), never on frame counts.
function faceClock(){
  const maxAge=340, pairSlop=.11; // named stamps are rounded to 0.1ms
  let pair=null,latest=null,lastRaw=-Infinity,lastSource='',lastHand=-Infinity;
  let rawStamp=-Infinity,handStamp=-Infinity;
  let offset=null,lastSent=-Infinity,observedAt=-Infinity;
  function reset(){
    pair=latest=null;lastSource='';offset=null;
    rawStamp=handStamp=lastRaw=lastHand=lastSent=observedAt=-Infinity;
  }
  function localTime(stamp,t,withSender,clock){
    if(stamp>=1e12){
      // Desktop and phone relay share a machine with OBS. A long-lived
      // renderer can retain an earlier timeOrigin after a wall clock change.
      const d=performance.timeOrigin+t-stamp,wall=Date.now()-stamp;
      const age=clock==='performance'||Math.abs(d)<=Math.abs(wall)+1?d:wall;
      if(age < -1 || age>maxAge)return null;
      return t-Math.max(0,age);
    }
    // An older remote bridge may send its own monotonic timestamps. Use
    // relative transit only when both sender times are present. Its clock
    // must never be compared directly with the renderer's local clock.
    if(!withSender)return null;
    const next=t-stamp;
    if(t-observedAt>620 || offset===null)offset=next;
    if(stamp<=lastSent && t-observedAt<=620)return null;
    if(next < offset-100 && t-observedAt<=620)return null;
    offset=Math.min(offset,next);
    lastSent=stamp;observedAt=t;
    return Math.min(t,stamp+offset);
  }
  function performanceSample(packet,t){
    const at=packet?.at,validSent=Number.isFinite(packet?.sent),sent=validSent?packet.sent:at;
    // The hub sends a housekeeping notice while it has no exposures.
    // Its wall time is not a capture. Never let it replace the current
    // named/raw pair, train a remote clock or reject an in-flight frame.
    // A genuine detector miss still goes through the normal path below.
    if(packet?.idle===true){
      if(!Number.isFinite(t)||!Number.isFinite(at)||at<0||packet.face!=null||
        latest&&t-latest.captured<maxAge||t-lastRaw<220)return null;
      return {idle:true,captured:t,arrived:t,handAt:null,covered:false,face:null};
    }
    pair={at,sample:null};
    if(!Number.isFinite(at)||at<0||at>sent||sent-at>maxAge)return null;
    const sentHere=localTime(sent,t,validSent,packet.captureClock);
    if(sentHere===null)return null;
    const captured=sentHere-(sent-at);
    if(t-captured>maxAge || captured>t || (latest && captured<=latest.captured))return null;
    if(latest&&t-latest.arrived<=620&&at<=latest.stamp)return null;
    const hand=packet.hands;
    // Current native packets distinguish a hand-model observation from the
    // enclosing pose clock. Null explicitly means the detector did not run.
    const observed=hand&&Object.hasOwn(hand,'observedAt')?hand.observedAt:hand?.at;
    let handAt=null;
    if(Number.isFinite(observed) && observed<=sent && observed-at<=150 &&
       (observed>handStamp||t-lastHand>620)){
      const candidate=sentHere-(sent-observed);
      if(candidate>lastHand && t-candidate<=295){
        lastHand=handAt=candidate;handStamp=observed;
      }
    }
    return pair.sample=latest={stamp:at,captured,arrived:t,handAt,covered:hand?.overFace===true,
      face:packet.face && typeof packet.face==='object'?packet.face:null};
  }
  function rawSample(f,t){
    const at=f?.at;
    if(!Number.isFinite(at)||at<0)return null;
    const paired=!!pair&&Math.abs(pair.at-at)<=pairSlop;
    // A rejected named sample cannot sneak in as an unpaired raw packet.
    // Current raw camera source tags originate in the worker after clock normalization.
    const clock=f.source==='phone'||f.source==='webcam'?'performance':f.captureClock;
    const captured=paired?pair.sample?.captured:localTime(at,t,false,clock);
    if(!Number.isFinite(captured)||captured>t||t-captured>maxAge||captured<=lastRaw)return null;
    if(!paired&&latest&&captured<latest.captured-pairSlop)return null;
    if(at<=rawStamp&&t-lastRaw<=620&&lastSource===(f.source||'legacy'))return null;
    const restart=captured-lastRaw>260 || lastSource!==(f.source||'legacy');
    lastRaw=captured;rawStamp=at;lastSource=f.source||'legacy';
    return {captured,restart};
  }
  const performanceAt=t=>latest&&t>=latest.captured&&t-latest.captured<maxAge?latest:null;
  return {performanceSample,rawSample,performanceAt,reset};
}
return {measure,merge,read,get,faceClock,mouthShape};
});
