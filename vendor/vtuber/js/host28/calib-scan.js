// SHOW 3.1 calibration scan + tracking lamp truth. Private host board only.
// Everything here is a READING: lamp words come from the same settings and signals the desk already has, and the scan
// line / fill / ticks advance only with measured calibration progress. Nothing is timed, nothing free-runs: when the
// measurement stalls the scan stalls and says what it needs.
// Privacy: draws on the guide's own live preview canvas. Stores nothing, sends nothing, never reads a camera frame.
(function(root){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const num=x=>typeof x==='number'&&Number.isFinite(x);

  // ---------------------------------------------------------------- lamps
  // signal: 'ok' teal (tracking), 'find' amber (trying / needs attention), 'idle' grey (off, standby, not available).
  const WHY_3D='Legs follow you on Melanie (3D) or Scientist with Full body on Auto or Standing. Face Cam, masks and Classic hosts are upper body only.';
  const FIND={Framing:'Stand back: show head to feet',Finding:'Stand back: show head to feet',Portrait:'Stand back: show head to feet',
    Starting:'Starting body video','No video':'No phone video',Offline:'Pose reader offline',Waiting:'Waiting for body video','Brief gap':'Brief gap · hold on'};
  /** s: {on (portrait on), native ('07'|'15'|''), fullBody, posture, base:{signal,text}} */
  function legsLamp(s){
    const base=s&&s.base||{};
    if(!s||!s.native)return {signal:'idle',text:'3D hosts only',dial:'3D hosts only',head:'3D hosts only',action:'why',title:WHY_3D};
    if(s.fullBody!==true)return {signal:'idle',text:'Off · tap to turn on',dial:'Off',head:'Off · tap to turn on',action:'on',
      title:'Leg tracking is off. Click to turn Full body on (Auto) and open the body step in Setup.'};
    if(s.posture==='seated')return {signal:'idle',text:'Seated · auto legs',dial:'Seated',head:'Seated · auto legs',action:'setup',
      title:'Seated: your legs are animated for you, not tracked. Choose Auto or Standing in Setup to track them.'};
    if(!s.on)return {signal:'idle',text:'Ready · portrait off',dial:'Standby',head:'',action:'setup',
      title:'Full body is on. Legs start when the portrait starts and the camera sees you head to feet.'};
    if(base.signal==='ok')return {signal:'ok',text:base.text||'Tracked',dial:'',head:'',action:'setup',title:'Your legs are tracked.'};
    if(base.signal==='find'){
      const text=FIND[base.text]||base.text||'Stand back: show head to feet';
      return {signal:'find',text,dial:'',head:'',action:'setup',
        title:text+'. Put the phone where it sees you head to shoes, feet flat, and hold still for a second. Click for the body step in Setup.'};
    }
    return {signal:'idle',text:base.text||'Standby',dial:'',head:'',action:'setup',title:'Click for the body step in Setup.'};
  }
  /** Face / Hands lamps keep their words. Only the colour state is made truthful: unknown or off is grey, never amber. */
  const lampState=signal=>signal==='ok'?'ok':signal==='find'?'find':'idle';

  // ---------------------------------------------------------------- body step progress (measured, not timed)
  const NEED={
    off:'Full body is off.',
    unavailable:'Body video can’t be decoded on this PC. Skip legs for now.',
    video:'Phone video paused. Keep RV Tracker open and check the cable.',
    starting:'Starting body tracking. Keep RV Tracker open.',
    finding:'Stand back until I can see your shoes.',
    feet:'Feet flat. Hold still.',
    hold:'Hold still…',
    done:'Legs measured'
  };
  /** guide: RVHostCheck.bodyGuide() ({on,label,measured,legs}); lower: tracker stats.lowerBody; heldMs: how long `measured` has held. */
  function bodyProgress(guide,lower,heldMs){
    if(!guide||guide.on!==true)return {p:0,state:'off',need:NEED.off};
    const signal=lower&&lower.poseState;
    if(signal==='unavailable')return {p:0,state:'blocked',need:NEED.unavailable};
    if(signal==='video')return {p:10,state:'blocked',need:NEED.video};
    if(guide.measured===true){
      const p=Math.round(clamp(85+15*(Math.max(0,heldMs||0)/600),85,100));
      return {p,state:p>=100?'done':'floor',need:p>=100?NEED.done:NEED.hold};
    }
    if(!lower||lower.active!==true)return {p:10,state:'starting',need:NEED.starting};
    if(!(lower.confidence>0)&&guide.legs!==true)return {p:30,state:'finding',need:NEED.finding};
    const L=lower.legs&&lower.legs.l,R=lower.legs&&lower.legs.r;
    const planted=(L&&L.plant===true?1:0)+(R&&R.plant===true?1:0);
    return {p:60+planted*10,state:'legs',need:planted<2?NEED.feet:NEED.hold};
  }

  // ---------------------------------------------------------------- scan position = measured progress
  const pct=x=>clamp(Math.round(Number(x)||0),0,100);
  /** in: {phase, face, hands, body (each the step's own measured 0..100), bodyStep, skipped}
   *  out: {part, y (0..1 sweep of the current step = its measured progress), total (0..1 of the whole scan), parts} */
  function scanProgress(i){
    const phase=String(i&&i.phase||''),body=!!(i&&i.bodyStep);
    const w=body?[.3,.3,.4]:[.5,.5,0];
    const part=phase==='done'?'done':phase.startsWith('body')?'body':phase.startsWith('hands')?'hands':
      phase==='face'||phase==='faceRetry'?'face':'wait';
    const retry=phase.endsWith('Retry');
    const f=part==='face'?(retry?0:pct(i.face)):part==='wait'?0:100;
    const h=part==='hands'?(retry?0:pct(i.hands)):['body','done'].includes(part)?100:0;
    const b=!body?0:part==='body'?(retry?0:pct(i.body)):part==='done'?100:0;
    const y=part==='face'?f/100:part==='hands'?h/100:part==='body'?b/100:part==='done'?1:0;
    const total=part==='done'?1:(f*w[0]+h*w[1]+b*w[2])/100;
    const state=(v,here)=>v>=100?'done':here?(retry?'retry':'active'):'todo';
    return {part,y,total,parts:{face:state(f,part==='face'),hands:state(h,part==='hands'),
      body:i&&i.skipped?'skipped':!body?null:state(b,part==='body')}};
  }
  /** Stall detector. The line only moves when the measured value moved. */
  function tracker(){
    let last=null,movedAt=0,key='';
    return {step(y,now,part){
      if(last===null||part!==key||Math.abs(y-last)>1e-4){
        const first=last===null||part!==key;
        last=y;key=part;movedAt=now;
        return {y,moving:!first,stalledMs:0};
      }
      return {y:last,moving:false,stalledMs:now-movedAt};
    },reset(){last=null;key='';}};
  }

  // ---------------------------------------------------------------- "Scan complete" card (measured values only)
  /** r: {faceSize (% of frame height, from the measured face box), span (saved hand span), body:{state:'measured'|'seated'|'off'|'none'|'skipped',
   *      l,r (per-leg confidence), hz}} */
  function summary(r){
    const rows=[];
    rows.push({k:'Face',ok:true,v:'Resting face captured',n:num(r.faceSize)&&r.faceSize>0?'Face box '+Math.round(r.faceSize)+'% of frame':''});
    rows.push({k:'Hands',ok:num(r.span)&&r.span>0,v:num(r.span)&&r.span>0?'Hand span '+r.span.toFixed(3):'Measured for this session',
      n:num(r.span)&&r.span>0?'× picture height':''});
    const b=r.body||{state:'none'};
    if(b.state==='measured')rows.push({k:'Legs',ok:true,v:'Floor found · both feet',
      n:[num(b.l)?'L '+b.l.toFixed(2):'',num(b.r)?'R '+b.r.toFixed(2):'',b.hz>0?Math.round(b.hz)+' Hz':''].filter(Boolean).join(' · ')});
    else if(b.state==='seated')rows.push({k:'Legs',ok:null,v:'Seated · auto-animated',n:'Not tracked. Choose Standing in Setup to track.'});
    else if(b.state==='skipped')rows.push({k:'Legs',ok:null,v:'Skipped',n:'Open Setup › Body tracking when you want legs.'});
    else if(b.state==='off')rows.push({k:'Legs',ok:null,v:'Off',n:'Turn on Auto in Setup › Body tracking.'});
    else if(b.state==='none')rows.push({k:'Legs',ok:null,v:'3D hosts only',n:'Melanie (3D) or Scientist.'});
    return rows;
  }

  // ---------------------------------------------------------------- drawing
  const CRIMSON='#e7203b',HOT='#ff5567',CHROME='#f3f5f9',STEEL='#aab1bd',GOLD='#ffcf7f',DIM='rgba(255,236,220,.26)',AMBER='#ffb04a';
  function figurePath(c){
    c.beginPath();
    c.arc(0,13,11,0,Math.PI*2);
    c.moveTo(0,24);c.lineTo(0,31);
    c.moveTo(-23,35);c.lineTo(23,35);
    c.moveTo(-23,35);c.lineTo(-30,58);c.lineTo(-27,81);
    c.moveTo(23,35);c.lineTo(30,58);c.lineTo(27,81);
    c.moveTo(-14,35);c.lineTo(-12,78);c.moveTo(14,35);c.lineTo(12,78);
    c.moveTo(-13,78);c.lineTo(13,78);
    c.moveTo(-9,78);c.lineTo(-12,112);c.lineTo(-11,144);c.lineTo(-21,147);
    c.moveTo(9,78);c.lineTo(12,112);c.lineTo(11,144);c.lineTo(21,147);
  }
  /** A standing outline, top at (x,y), height h. `fill` 0..1 = how much is scanned (from the top). */
  function figure(c,x,y,h,fill,width){
    const s=h/150;
    c.save();c.translate(x,y);c.scale(s,s);c.lineCap='round';c.lineJoin='round';
    c.lineWidth=(width||3)/s;c.strokeStyle=DIM;c.setLineDash([5/s,4/s]);figurePath(c);c.stroke();c.setLineDash([]);
    if(fill>0){
      c.save();c.beginPath();c.rect(-40,-2,80,2+152*clamp(fill,0,1));c.clip();
      const g=c.createLinearGradient(0,0,0,150);g.addColorStop(0,CHROME);g.addColorStop(.55,GOLD);g.addColorStop(1,HOT);
      c.strokeStyle=g;c.shadowColor='#ff2d4a';c.shadowBlur=8;figurePath(c);c.stroke();
      c.restore();
    }
    c.restore();
  }
  function chip(c,x,y,text,color,bg,align){
    c.font='700 10.5px "Segoe UI",Arial,sans-serif';
    const w=Math.ceil(c.measureText(text).width)+14,h=19,x0=align==='right'?x-w:align==='center'?x-w/2:x;
    c.fillStyle=bg||'rgba(14,9,8,.82)';c.beginPath();c.roundRect?c.roundRect(x0,y,w,h,5):c.rect(x0,y,w,h);c.fill();
    c.strokeStyle=color+'66';c.lineWidth=1;c.stroke();
    c.fillStyle=color;c.textBaseline='middle';c.textAlign='left';c.fillText(text,x0+7,y+h/2+.5);
    return w;
  }
  const NAME={face:'FACE',hands:'HANDS',body:'BODY'};
  /** v: {W,H,part,y,total,moving,stalledMs,parts,pct,video,face:{x,y,a,b,eyes,mouth},hands:[{x,y,a,b,size}],body:{p,conf,l,r,measured},mirror} */
  function draw(c,v){
    const W=v.W,H=v.H,part=v.part;
    if(!(W>0&&H>0))return;
    const active=['face','hands','body'].includes(part),done=part==='done';
    const stalled=active&&v.stalledMs>900;
    let yy=clamp(v.y,0,1)*(H-3)+1.5;
    c.save();c.lineCap='round';c.lineJoin='round';c.setLineDash([]);c.shadowBlur=0;
    const look=root.RVScanLook&&root.RVScanLook.ready()?root.RVScanLook:null;
    if(look)yy=look.cut??(part==='body'&&!v.video?H*(.1+.68*clamp(v.y,0,1)):yy);   // the line sits where the sculpture's light ends
    // 1. what has been scanned in this step: a crimson wash and hairlines above the line
    if(active&&v.y>0){
      const g=c.createLinearGradient(0,Math.max(0,yy-H*.45),0,yy);
      g.addColorStop(0,'rgba(231,32,59,0)');g.addColorStop(1,'rgba(231,32,59,'+(v.video?.11:.2)+')');
      c.fillStyle=g;c.fillRect(0,0,W,yy);
      c.fillStyle='rgba(255,226,208,'+(v.video?.03:.05)+')';
      if(!look)for(let k=yy-4;k>0;k-=4)c.fillRect(0,k,W,1);
    }
    // 2. edge rulers: lit above the line (the drawn guide only; the premium look leaves the picture clean)
    if(!look&&(active||done)){
      for(let i=1;i<24;i++){
        const y=i*H/24,lit=done||y<=yy,len=i%4===0?11:6;
        c.fillStyle=lit?(i%4===0?CHROME:STEEL):'rgba(255,240,230,.16)';
        c.fillRect(0,y-.5,len,1);c.fillRect(W-len,y-.5,len,1);
      }
    }
    // 3. captured ranges, drawn as they lock
    if(look&&part==='body'&&v.body){
      const b=v.body,f=(x,leg)=>{const ok=!!(leg&&leg.plant),seen=!!(leg&&leg.c>0);chip(c,x,H-62,ok?'Shoe found ✓':seen?'Hold it flat':'Looking for a shoe',ok?GOLD:seen?CHROME:'#b3a7a2',null,'center');};
      if(!v.video){look.body(c,W/2,H*.1,H*.68,b.p/100,v.turn||0);yy=look.cut??yy;}
      f(W*.27,b.l);f(W*.73,b.r);
    }
    if(!look&&part==='face'&&v.face){
      const f=v.face,dot=(x,y,ok)=>{
        c.beginPath();c.arc(x,y,5.5,0,Math.PI*2);c.strokeStyle=ok?GOLD:DIM;c.lineWidth=1.6;c.stroke();
        c.beginPath();c.arc(x,y,1.7,0,Math.PI*2);c.fillStyle=ok?CHROME:DIM;c.fill();
      };
      // Eye and mouth checks sit inside the measured face box. Lit only while that check passes.
      dot(f.x-f.a*.42,f.y-f.b*.16,f.eyes);dot(f.x+f.a*.42,f.y-f.b*.16,f.eyes);
      c.beginPath();c.moveTo(f.x-f.a*.3,f.y+f.b*.46);c.lineTo(f.x+f.a*.3,f.y+f.b*.46);
      c.strokeStyle=f.mouth?GOLD:DIM;c.lineWidth=2;c.stroke();
      c.beginPath();c.moveTo(f.x-f.a,f.y+f.b+9);c.lineTo(f.x+f.a,f.y+f.b+9);c.strokeStyle=STEEL;c.lineWidth=1;c.stroke();
      for(const z of [-1,1]){c.beginPath();c.moveTo(f.x+z*f.a,f.y+f.b+5);c.lineTo(f.x+z*f.a,f.y+f.b+13);c.stroke();}
      if(num(f.size))chip(c,f.x,Math.min(H-56,f.y+f.b+16),'FACE BOX '+Math.round(f.size)+'%',CHROME,null,'center');
    }
    if(!look&&part==='hands'&&Array.isArray(v.hands)){
      for(const h of v.hands){
        const y=Math.min(H-50,h.y+h.b+8);
        c.beginPath();c.moveTo(h.x-h.a,y-5);c.lineTo(h.x-h.a,y);c.lineTo(h.x+h.a,y);c.lineTo(h.x+h.a,y-5);
        c.strokeStyle=v.moving||v.y>0?GOLD:STEEL;c.lineWidth=1.8;c.stroke();
        if(num(h.size))chip(c,h.x,y+5,'SPAN '+h.size.toFixed(3),GOLD,null,'center');
      }
    }
    if(!look&&part==='body'&&v.body){
      const b=v.body;
      if(!v.video)figure(c,W/2,H*.12,H*.7,b.p/100,3.4);
      const pad=(x,leg,label,align)=>{
        const ok=!!(leg&&leg.plant),seen=!!(leg&&leg.c>0);
        chip(c,x,H-78,label+(seen?' '+leg.c.toFixed(2):' —')+(ok?' ✓':''),ok?GOLD:seen?CHROME:'#9c8f89',null,align);
      };
      // lower-signal reports l / r as screen sides, so the left pad is the foot on the left of this preview.
      pad(14,b.l,'FOOT','left');pad(W-14,b.r,'FOOT','right');
      chip(c,W/2,H-78,b.conf>0?'HIPS · KNEES '+b.conf.toFixed(2):'HIPS · KNEES —',b.conf>0?GOLD:'#9c8f89',null,'center');
    }
    // 4. the scan map: a small standing outline that fills with the whole scan, with a tick per part
    if(!look&&(active||done)){
      const px=W-76,py=12,pw=64,ph=150;
      c.fillStyle='rgba(14,9,8,.78)';c.beginPath();c.roundRect?c.roundRect(px,py,pw,ph,8):c.rect(px,py,pw,ph);c.fill();
      c.strokeStyle='rgba(255,227,189,.22)';c.lineWidth=1;c.stroke();
      figure(c,px+pw/2,py+10,ph-40,done?1:v.total,2.4);
      c.font='700 11px "Segoe UI",Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=done?GOLD:CHROME;c.fillText(done?'COMPLETE':Math.round(v.total*100)+'%',px+pw/2,py+ph-14);
      let y=50;
      for(const k of ['face','hands','body']){
        const s=v.parts&&v.parts[k];
        if(!s)continue;
        const here=k===part;
        const text=(s==='done'?'✓ ':s==='skipped'?'– ':here?'● ':'○ ')+NAME[k]+(s==='skipped'?' SKIPPED':here&&s!=='done'?' '+Math.round(v.y*100)+'%':'');
        chip(c,14,y,text,s==='done'?GOLD:here?(stalled||s==='retry'?AMBER:HOT):'#a2948d');
        y+=24;
      }
    }
    // 5. the scan line itself: position = this step's measured progress. Nothing measured yet = no line and no "paused".
    if(active&&(!look||v.y>0)){
      c.save();
      if(stalled){
        c.setLineDash([9,7]);c.strokeStyle=AMBER;c.lineWidth=1.6;c.shadowColor=AMBER;c.shadowBlur=5;
        c.beginPath();c.moveTo(0,yy);c.lineTo(W,yy);c.stroke();
      }else{
        const g=c.createLinearGradient(0,0,W,0);
        g.addColorStop(0,'rgba(231,32,59,0)');g.addColorStop(.1,CRIMSON);g.addColorStop(.5,CHROME);g.addColorStop(.9,CRIMSON);g.addColorStop(1,'rgba(231,32,59,0)');
        c.shadowColor='#ff2d4a';c.shadowBlur=v.moving?22:13;c.fillStyle=g;c.fillRect(0,yy-1.4,W,2.8);
        c.shadowBlur=0;c.fillStyle='rgba(255,255,255,.9)';c.fillRect(W*.2,yy-.5,W*.6,1);
      }
      c.restore();
      const label=stalled?'PAUSED':NAME[part]+' '+Math.round(v.y*100)+'%';
      const mid=look&&part==='hands'&&!v.video;      // between the two hands, not over a thumb
      chip(c,mid?W/2:W-88,clamp(yy-23,4,H-52),label,stalled?AMBER:CHROME,stalled?'rgba(40,22,6,.9)':'rgba(120,12,28,.9)',mid?'center':'right');
    }
    c.restore();
  }

  const api={legsLamp,lampState,bodyProgress,scanProgress,tracker,summary,draw,figure,NEED,WHY_3D};
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.RVCalibScan=api;
})(typeof window!=='undefined'?window:globalThis);
