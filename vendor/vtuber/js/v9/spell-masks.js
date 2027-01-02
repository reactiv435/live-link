// Uses the same reader as guest contact. Drawing uses this exposure's index,
// never the eased tip, a recovered hand, a forearm or a synthetic wrist.
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports={create:factory};
  else root.RVSpellMasks=factory(root);
})(globalThis,function(root){
  'use strict';
  // An answer may be this many milliseconds old and still count for a spell.
  // A guest pickup keeps its own, shorter limit.
  const LATE=330;
  // A line that is already being drawn takes a slower answer too. It is still
  // in order, and a line that lags is better than one with a hole.
  const SLOW=700;
  // Nobody curls three fingers tight for a whole drawing. One clearly
  // straight finger beside three bent ones points, as long as the thumb is
  // away from it and the hand is neither a pinch nor a fist.
  function loose(f,pose){
    const rest=Math.max(...f.straight.slice(1));
    return pose!=='pinch'&&pose!=='fist'&&f.gap>=.22&&f.straight[0]>.8&&rest<.74&&f.straight[0]-rest>.12;
  }
  // Almost a pointing finger: the others stand half open. Only used to say so.
  function almost(f,pose){
    const [i,...rest]=f.straight,open=Math.max(...rest);
    return pose!=='pinch'&&pose!=='fist'&&f.gap>=.22&&i>.86&&open>=.74&&open<.93&&i-(rest[0]+rest[1]+rest[2])/3>.1;
  }
  // One finger held up the way people do it (Ryan, December 31: "by holding up
  // my finger so it feels natural"): the others are only loosely bent. It has
  // to stand clearly above them, point up, and stay there for a moment. A hand
  // that rests or talks has all its tips together, or moves on.
  const EASY={index:.955,most:.91,lead:.08,lift:.30,up:-.55,hold:.2,roam:22,gone:.35};
  let held=new Map();
  function easy(f,pose){
    if(pose!=='relaxed'&&pose!=='open'||f.gap<.3)return false;
    const [i,...rest]=f.straight,most=Math.max(...rest),palm=f.size/2.25,P=f.P;
    return i>EASY.index&&most<EASY.most&&i-most>EASY.lead&&f.dir[1]<EASY.up&&
      Math.min(P[12][1],P[16][1],P[20][1])-P[8][1]>EASY.lift*palm;
  }
  // Has this loosely held finger been up long enough, in one place?
  function kept(id,yes,tip,t){
    const was=held.get(id);
    // One shaky picture is no lowered finger.
    if(!yes){if(was&&t>=was.last&&t-was.last<=.16)return was.on;held.delete(id);return false;}
    if(!was||t-was.last>EASY.gone||t<was.last||Math.hypot(tip.x-was.x,tip.y-was.y)>EASY.roam&&!was.on){held.set(id,{x:tip.x,y:tip.y,from:t,last:t,on:false});return false;}
    was.last=t;was.on=was.on||t-was.from>=EASY.hold;return was.on;
  }
  // Two or three fingers up are a number or a V. Nobody draws like that, and
  // no drawing begins like that. A whole open hand is something else.
  const counts=f=>f.straight[0]>.9&&f.straight[1]>.9&&f.straight[3]<.8;
  // Does a hand that came too late point? Then he is trying to draw.
  function aims(raw,aspect){
    const g=root.VTHandGestures;
    return !!g?.poseOf&&!!g.measure&&raw.some(r=>{
      const f=r?.lm?.length===63?g.measure(r,aspect):null;
      return !!f&&g.poseOf(f,'relaxed',g.DEFAULTS)==='point';
    });
  }
  function decode({h,raw,aspect,map,free,hint,t}){
    if(!h?.seen||!(h.whole||free&&h.aim)||!h.on||h.held||h.moving||h.ambiguous||
       h.inPicture===false||!(h.score>=.5&&h.score<=1)||!h.wrist)return null;
    const g=root.VTHandGestures;
    if(!g?.poseOf||!g?.measure||!g.DEFAULTS)return null;
    const match=raw.filter(r=>r?.lm?.length===63&&
      Math.abs(r.lm[0]*aspect-h.wrist[0])<1e-5&&Math.abs(r.lm[1]-h.wrist[1])<1e-5);
    const arr=match[0];
    if(match.length!==1||!(arr.score>=.5&&arr.score<=1)||
       arr.held||arr.coasting||arr.moving||arr.ambiguous||arr.seen===false)return null;
    const f=g.measure(arr,aspect);
    if(!f||![...f.straight,f.gap,...f.palm].every(Number.isFinite)||!(f.size>=g.DEFAULTS.minSize))return null;
    const pose=g.poseOf(f,'relaxed',g.DEFAULTS),cut=!h.whole,clear=cut||pose==='point'||free&&loose(f,pose),
      up=map(arr.lm[24],arr.lm[25]),point=clear||free&&kept(h.id,easy(f,pose),{x:up[0],y:up[1]},t);
    // While nothing is running, a clear pointing finger with its thumb close
    // is still a pointing finger. A measured pinch always wins.
    const pin=!cut&&(pose==='pinch'||(pose!=='fist'&&f.gap<.32&&!(free&&point)));
    const place=(a,b)=>{const [x,y]=map(a,b);return {x,y};};
    const tip=place(arr.lm[24],arr.lm[25]),palm=place(...f.palm),wrist=place(arr.lm[0],arr.lm[1]);
    // The same exposure's five fingertips and pinch point, thumb first.
    const tips=root.RVHandSpells?.playing?.()?[4,8,12,16,20].map(i=>place(arr.lm[i*3],arr.lm[i*3+1])):null;
    if(free&&!pin&&!point&&almost(f,pose))hint.close=tip;
    return {id:h.id,tip,palm,wrist,size:f.size,flat:Math.abs(f.wind),...(tips?{tips,pin:{x:(tips[0].x+tips[1].x)/2,y:(tips[0].y+tips[1].y)/2}}:null),pinch:pin,point,fist:pose==='fist',
      open:!point&&(pose==='open'||pose==='palmup')&&f.gap>.5};
  }
  // While the line is being drawn, "the pose check belongs to starting": every
  // hand the camera really saw may carry it on. Only a clearly open hand ends it.
  function follow(raw,snap,aspect,map){
    const g=root.VTHandGestures,out=[];
    if(!g?.measure||!g.poseOf)return out;
    for(const r of raw){
      if(r?.lm?.length!==63||!(r.score>=.4)||r.held||r.coasting||r.seen===false)continue;
      const f=g.measure(r,aspect);
      if(!f||![...f.straight,f.gap,...f.palm].every(Number.isFinite)||!(f.size>=g.DEFAULTS.minSize))continue;
      const h=snap.hands.find(q=>q.seen&&q.wrist&&Math.abs(r.lm[0]*aspect-q.wrist[0])<1e-5&&Math.abs(r.lm[1]-q.wrist[1])<1e-5);
      const pose=g.poseOf(f,'relaxed',g.DEFAULTS),place=(a,b)=>{const [x,y]=map(a,b);return {x,y};},rest=f.straight.slice(1);
      const pin=pose==='pinch',point=!pin&&pose!=='fist'&&f.straight[0]>.72&&f.straight[0]-(rest[0]+rest[1]+rest[2])/3>.07;
      out.push({id:h?.id??'raw'+out.length,tip:place(r.lm[24],r.lm[25]),palm:place(...f.palm),wrist:place(r.lm[0],r.lm[1]),size:f.size,pinch:pin,point,...(!pin&&counts(f)?{many:true}:null),...(point&&pose!=='point'&&!loose(f,pose)?{weak:true}:null),
        fist:pose==='fist',open:!point&&(pose==='open'||pose==='palmup')&&f.gap>.5});
    }
    return out;
  }
  let shown=null;
  function frame({t,sample,aspect,raw,snap,age,cam,revision,blocked,reset,map,why}){
    const api=root.RVHandSpells;
    if(!api?.enabled?.())return false;
    const source=(cam?'cam.':'mask.')+revision;
    // The same look, even if the phone came back with a new clock.
    const same=shown===source;shown=source;
    const film=cam?root.RVCameraView?.film?.()??null:null;
    // A mask covers the camera, so its wearer sees no hands. Show them as light.
    if(!cam&&!blocked&&map&&Array.isArray(raw)&&age>=-5&&age<=LATE)try{
      root.RVSpellRite?.hands?.({t,list:raw.filter(r=>r?.lm?.length===63&&r.score>=.5&&r.seen!==false).map(r=>
        Array.from({length:21},(_,i)=>{const [x,y]=map(r.lm[i*3],r.lm[i*3+1]);return {x,y};}))});
    }catch{/* the spells work without it */}
    // On Face Cam the hands are a real picture: the aura keeps clear of them (body-glow.js). Nothing here changes.
    if(cam&&map&&Array.isArray(raw)&&age>=-5&&age<=LATE)try{
      root.RVBodyGlow?.hands?.(raw.filter(r=>r?.lm?.length===63).map(r=>{const p=i=>map(r.lm[i*3],r.lm[i*3+1]),palm=p(9);
        return {palm,wrist:p(0),r:Math.max(...[4,8,12,16,20,0].map(i=>{const q=p(i);return Math.hypot(q[0]-palm[0],q[1]-palm[1]);}))};}));
    }catch{/* the aura works without it */}
    if(blocked||!Number.isFinite(sample)||sample<=0||!Number.isFinite(age)||age< -5||
       !(aspect>=.18&&aspect<=5)||!Array.isArray(raw)||raw.length>2||!Array.isArray(snap?.hands)){
      api.frame({t,sample,source,film,reset,same,blocked:true,soft:!blocked,why});return false;
    }
    const hands=[],free=api.sketching?.()===true,hint={};
    // A hand that comes too late is a missing hand, not another control. The
    // line waits for the next one, like it does for any short dropout.
    const hint0=free&&api.hint?.(),pen=hint0?.kind==='drawing'||hint0?.kind==='pointing'&&hint0.ready,follows=pen&&map?follow(raw,snap,aspect,map):null;
    if(follows?.length&&age<=SLOW)return api.frame({t,sample,source,hands:follows,film,reset,same,blocked:follows.every(h=>h.pinch),soft:true,why:follows.every(h=>h.pinch)?'pinch':why==='late'?undefined:why,
      arrived:{sample,late:age>LATE,point:true}})===true;
    if(age>LATE)return api.frame({t,sample:null,source,hands,film,reset,same,why:raw.length?'late':why,
      arrived:raw.length?{sample,late:true,point:aims(raw,aspect)}:null})===true;
    let veto=false;
    for(const h of snap.hands){
      if(!h.seen||h.held)continue;
      const p=decode({h,raw,aspect,map,free,hint,t});
      // One unreadable moment, or a resting second hand at the edge, must not
      // wipe a line. It only pauses it. A charged throw still needs both clear.
      if(!p){
        if(h.on&&!free)veto=true;
        // A pointing hand that is cut by the edge never charges. Say so.
        if(free&&h.on&&h.pose==='point'&&(!h.whole||h.inPicture===false))hint.close??={x:0,y:0,why:'edge'};
        continue;
      }
      hands.push(p);
    }
    // The other hand may rest with its thumb on a finger while this one points.
    // Without a spell it holds nothing, so it must not stop the drawing.
    if(free&&hands.some(h=>h.point&&!h.pinch))for(let i=hands.length;i--;)if(hands[i].pinch)hands.splice(i,1);
    if(hands.some(h=>h.pinch))veto=true;
    // A real pinch always gets first chance at a guest, even with another
    // fully charged hand. No automatic projectile while changing grips.
    return api.frame({t,sample:hands.length?sample:null,source,hands,film,reset,same,blocked:veto,soft:true,
      arrived:raw.length?{sample,late:false,point:hands.some(h=>h.point)}:null,
      why:hands.some(h=>h.pinch)?'pinch':why||(!hands.length&&hint.close?.why==='edge'?'edge':why),close:hint.close})===true;
  }
  return Object.freeze({frame,LATE});
});