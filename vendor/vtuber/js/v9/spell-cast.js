// Hand drawing and launches are measured in portrait coordinates (360 × 640).
// This module has no room, music, device, network, storage or gift listener.
// Render time can finish a shot or expire a skill. Only fresh hands can start one.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else if(root.RVSpellTrace)root.RVHandSpells=api.create({
    recognizer:root.RVSpellTrace.create(),clock:()=>root.performance.now()/1000,
    wake:()=>root.RVStage?.redraw?.(),
    target:(x,y,dx,dy,length,element)=>root.RVMochiLive?.projectileTarget?.(x,y,dx,dy,length,element),
    // Vanish asks first whether it can really hide this host.
    gate:()=>root.RVSpellVanish?.gate?.()??null,
    toys:{space:()=>root.RVSpellSpace?.create()},
    log:(action,reason,ms,samples)=>root.rv27Trace?.add?.('spell',action,reason,0,ms,samples),
    // The app keeps the last 20 of these on this PC (src/core/draw-log.js).
    trail:text=>root.console?.info?.(text)
  });
})(globalThis,function(){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y);
  const inside=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=360&&p.y>=0&&p.y<=640;
  const valid=h=>h&&(Number.isSafeInteger(h.id)&&h.id>=0||typeof h.id==='string'&&h.id.length>0&&h.id.length<8)&&
    inside(h.palm)&&inside(h.tip)&&inside(h.wrist)&&['point','open','fist','pinch'].every(k=>typeof h[k]==='boolean');
  const centre=(u,v)=>({x:(u.x+v.x)*.5,y:(u.y+v.y)*.5});
  const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
  const ADOPT=96, GRACE=.292, FULL=1.55, HOLD=.32, ACTIVE=60;
  // A worn spell lives in the hands. It waits KEEP seconds for a hand that drops
  // out, and after a throw the next one needs AGAIN seconds.
  const KEEP=.85, AGAIN=.45;
  // A blast leaves a ring at the hand. Shot upward it bursts over the host and
  // comes down around them. Seconds, and the height of the burst.
  const LIFE={blast:.62,sky:3.4}, SKY=112;
  const SEAL=.62, UPRIGHT=.9, REST=1.2;
  // Talking hands look like Vanish for a moment (Dec 31). They beat time, and they face each other. A meant one
  // shows its palms, or their backs, and does not beat. It may sway to the song. STILL is how far it may shake off a straight
  // way, in palm lengths (of a hand no smaller than SMALL, for a host far back). Up and down counts BEAT times, and more than
  // QUICK palm lengths a second up or down is never a hold: talk beats that way.
  // EDGE is how much of the palm the camera sees (0 its edge, .65 all of it): below it the hold takes longer, never no.
  const STILL=.7, SMALL=40, BEAT=1.5, QUICK=2, EDGE=.44, LONGER=2.6;
  // Vanish lasts until the hands come together again. LOST is the way back
  // when no hand is seen at all, HOME is how long the crows take to rebuild.
  const LOST=30, HOME=1.7, CALL=.34;
  // Spells the performer plays with until they are ended. Each keeps its own
  // motion in its own file and gets the same fresh hands as everything else.
  const OPEN=36000;
  // Void is Orbs, star is Transform, mech is Robot.
  const POWERS=['fire','lightning','void','star','mech'], BLINK=.2;
  const HOLE=11, RIP=245;
  // Words for the log and the desk. Why a drawing ended, never where it was.
  // Where it was goes to one small file on this PC, as numbers (Dec 25).
  const PLAIN={fire:'fire',lightning:'lightning',void:'orbs',star:'transform',mech:'robot',vanish:'vanish',space:'space'};
  // A hand the tracker loses for less than this keeps its line.
  // A line that is being drawn waits longer, because a finger that moves is
  // often lost or read as a pinch for a moment (Ryan, December 25).
  const MISSING=.75, BRIDGE=1.1, PINCH=.5, TOLD=8;
  // A finger or a late hand that gets nowhere is explained after this long.
  // Then the desk stays calm for a while.
  const TRY=3, STALL=2, CALM=8, SLIP=150, BACK=1;
  // Late hands are counted over this many seconds. A host who only talks
  // hears about them seldom.
  const RECENT=3, HUSH=30;
  function create({recognizer,clock,wake=()=>{},target=()=>null,wall=Date.now,gate=()=>null,toys={},log=()=>{},trail=()=>{}}){
    let strip=[],drew=false;
    const tenth=v=>Math.round(v*10)/10;
    function remember(t,id,p,point,unsure,real){
      const a=strip[0];if(a&&(t-a.t>45||a.real!==real||strip.length>=880))strip=t-a.t>45||a.real!==real?[]:strip.slice(80);
      strip.push({t,real,row:[id,p.tip.x,p.tip.y,p.palm.x,p.palm.y,p.wrist.x,p.wrist.y].map(tenth).concat((point?1:0)|(unsure?2:0))});
    }
    // The readings of one drawing, once, when it is over.
    function tellStrip(what,why){
      const list=strip;strip=[];if(!drew||list.length<6)return;drew=false;
      const a=list[0].t;trail('[draw] '+(list[0].real||!avatar()?'direct ':'avatar ')+what+' '+why+' '+list.map(q=>[Math.round((q.t-a)*100)/100,...q.row].join(',')).join(';'));
    }
    let notes=[],told=0,strokeAt=0,strokeSeen=0,pen=null;
    let flowing=false,excuse=null,saidAt=-Infinity,readyAt=null,near=null,lateAt=null,lockAt=null,ghost=null;
    let gone=null,slipAt=-Infinity,hushAt=-Infinity;
    let lately=[],heardAt=-Infinity,aimAt=-Infinity,slowAt=-Infinity,warned=null;
    const from=Math.max(1,Math.round(wall()));
    let live=false,source='',watermark=-Infinity,at=-Infinity,owner=null,releaseFor=null;
    let active=null,serial=0,sequence=0,consume=false,trace=null,releaseUntil=0;
    let armed=new Map(),shots=[],impacts=[],miss=null,resolve=null,rejoin=false,joined=false,threwAt=-Infinity,bursts=[];
    let fold=null,veil=null,parted=true,restUntil=0,pressed=0,hole=null,touch=0;
    let bright=0,nipAt=null,nips=0;
    let inked=null,toy=null,call=null,apart=0,refused=null,standing=false;
    const playful=k=>typeof k==='string'&&Object.hasOwn(toys,k);
    // Vanish. Wrists side by side, both palms open and fanned like wings. Or
    // simply both palms upright next to each other, thumbs facing. That is how
    // most people do it. It is also nearer to talk, so it is held a bit longer.
    // It never starts during a Fire or Lightning minute, whose merged
    // charge also ends with two open hands close together.
    function winged(hands){
      if(hands.length!==2)return null;
      const [l,r]=hands[0].wrist.x<=hands[1].wrist.x?hands:[hands[1],hands[0]];
      if(![l,r].every(h=>h.open&&!h.point&&!h.fist&&!h.pinch))return null;
      const a=dist(l.palm,l.wrist),b=dist(r.palm,r.wrist),s=(a+b)/2;
      if(!(s>=14&&s<=130)||Math.min(a,b)<.5*Math.max(a,b))return null;
      const flat=Math.min(l.flat??1,r.flat??1);
      const gap=dist(l.wrist,r.wrist);
      if(gap>2.3*s||Math.abs(l.wrist.y-r.wrist.y)>.8*s)return null;
      if(l.wrist.y-l.palm.y<.35*s||r.wrist.y-r.palm.y<.35*s)return null;
      const c=centre(l.palm,r.palm),wide=r.tip.x-l.tip.x;
      if(gap<=1.75*s&&wide>=gap+.3*s)return {x:c.x,y:c.y,size:s,flat,hold:SEAL};
      // Upright: fingers above the palm, neither hand leaning over the other,
      // both at the same height and about as large.
      const up=h=>h.palm.y-h.tip.y>=.45*s&&Math.abs(h.tip.x-h.wrist.x)<=.45*(h.wrist.y-h.tip.y);
      if(!up(l)||!up(r)||gap<.5*s||wide<gap-.35*s||Math.abs(l.palm.y-r.palm.y)>.45*s||Math.min(a,b)<.68*Math.max(a,b))return null;
      return {x:c.x,y:c.y,size:s,flat,hold:UPRIGHT};
    }
    // How much of the hold is done, 0 to 1. Only the last stretch counts in which the hands did not beat: they may drift or
    // sway along, so what is measured is how far they leave the best straight and even way through that stretch.
    let poses=[];
    function steady(){
      const e=poses[poses.length-1],size=Math.max(e.size,SMALL);
      let i=poses.length,f=i,n=0,T=0,TT=0,X=0,Y=0,TX=0,TY=0,flat=0,hold=0;
      while(i>0){
        const p=poses[i-1],u=p.t-e.t;
        while(f>i&&poses[f-1].t-p.t>=.24)f--;
        if(f<poses.length&&Math.abs(poses[f].y-p.y)>QUICK*size*(poses[f].t-p.t))break;
        n++;T+=u;TT+=u*u;X+=p.x;Y+=p.y;TX+=u*p.x;TY+=u*p.y;
        const k=n*TT-T*T,vx=k>1e-9?(n*TX-T*X)/k:0,vy=k>1e-9?(n*TY-T*Y)/k:0;
        let a=1e9,b=-1e9,c=1e9,d=-1e9;
        for(let j=i-1;j<poses.length;j++){
          const q=poses[j],w=q.t-e.t,x=q.x-vx*w,y=q.y-vy*w;a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y);
        }
        if(Math.hypot(b-a,(d-c)*BEAT)>STILL*size)break;
        flat+=p.flat;hold+=p.hold;i--;
      }
      if(i>0)poses=poses.slice(i);
      n=poses.length;flat/=n;hold/=n;
      const done=(e.t-poses[0].t)/(hold*(1+(LONGER-1)*clamp((EDGE-flat)/.14,0,1)));
      return n<3?Math.min(.9,done):done;      // two readings can fill it, not finish it
    }
    function note(what,why,kind='',ms=0,samples=0,show=true){
      const t=clock();if(what==='miss'&&show)saidAt=t;
      const row={id:++told,what,why,kind,show,at:t};
      notes.push(row);if(notes.length>6)notes.shift();
      try{log(what,kind&&kind!==why?kind+'-'+why:why,ms,samples);}catch{/* a full log never stops a spell */}
      if(show&&samples&&(what==='cast'||what==='miss'&&warned!==strokeAt))try{tellStrip(what,why);}catch{/* same */}
      return row;
    }
    // The last few casts and misses, for the desk and the private log.
    function news(){
      const t=clock();
      // A fifth 0 is for the log only. A talking hand is no news to the host.
      return {from,items:notes.filter(n=>t-n.at>=0&&t-n.at<TOLD).map(n=>[n.id,n.what,n.why,n.kind||n.guess?.join('+')||'',...(n.show?[]:[0])])};
    }
    // A line that was really being drawn ended. Say why, once. A finger that
    // was ready and waiting deserves the same answer.
    function missed(why){
      const t=clock(),wait=readyAt===null?0:at-readyAt,line=trace?.state==='drawing';why=because(why);
      if(why==='lost')slipped(t,line,line?t-strokeAt:wait);
      else if(line)note('miss',why,'',(t-strokeAt)*1000,strokeSeen,meant(trace)&&!(why==='edge'&&warned===strokeAt));
      else if(trace&&wait>=1&&why!=='off'&&why!=='button')tell(why,'',wait*1000);
    }
    // The hand went out of sight. A host who talks drops his hand the same
    // way, so the desk says it once in a while and the log keeps the rest. A
    // finger that is back and pointing at once is still trying. Then the
    // newest line of the log becomes a message as well.
    // A few small taps in the air while talking are not a drawing either.
    function extent(p){
      let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of p||[]){a=Math.min(a,q.x);b=Math.max(b,q.x);c=Math.min(c,q.y);d=Math.max(d,q.y);}
      return Math.hypot(b-a,d-c);
    }
    function slipped(t,line,seconds){
      const real=line?meant(trace)&&seconds>=1&&extent(trace.points)>=(avatar()?30:60):!!trace&&seconds>=.12&&t-hushAt>=CALM;
      if(!line&&!real)return;
      const show=real&&t-slipAt>=SLIP&&(line||t-saidAt>=CALM);
      const row=note('miss','lost','',seconds*1000,line?strokeSeen:0,show);
      if(real){hushAt=t;gone=show?null:row;if(show)slipAt=t;}
    }
    function returned(t,hands){
      if(!gone||!hands.some(z=>z.point&&!z.fist&&!z.open))return;
      if(t-gone.at<=BACK){gone.show=true;saidAt=slipAt=t;}
      gone=null;
    }
    // A third of the last hands came too late to use. Then a line that falls
    // apart has one true reason, whatever the reader saw.
    function behind(t){
      lately=lately.filter(q=>t-q[0]<=RECENT);
      return lately.length>=8&&t-lately[0][0]>=1.5&&lately.filter(q=>q[1]).length*3>=lately.length;
    }
    const because=why=>['lost','jump','late'].includes(why)&&behind(clock())?'slow':why;
    // While he draws only the fingertip has to be in the picture. The rest of
    // the hand is moved to the edge. A hand without its tip counts as a
    // missing hand: it pauses a line and never wipes it.
    const known=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
    const clip=p=>({x:clamp(p.x,0,360),y:clamp(p.y,0,640)});
    const AWAY={};
    // While a film plays the camera picture is small (camera-view.js). The hand
    // is read at its full size, and the line is shown at the small place.
    let film=null;
    const lift=p=>film&&p?{x:(p.x-film.x*360)/film.s,y:(p.y-film.y*640)/film.s}:p;
    const lower=out=>film&&out?.points?{...out,points:out.points.map(p=>({x:film.x*360+film.s*p.x,y:film.y*640+film.s*p.y}))}:out;
    const finger=h=>h.real||(film?{tip:lift(h.tip),palm:lift(h.palm),wrist:lift(h.wrist)}:h);
    let reads=false;
    let room4=null;   // how far a glowing finger has moved
    function fit(h){
      const parts=h&&[h.tip,h.palm,h.wrist];
      if(!h||h.pinch||!parts.every(known)||parts.every(inside))return h;
      return inside(h.tip)&&(h.point||trace?.state==='drawing')?{...h,palm:clip(h.palm),wrist:clip(h.wrist)}:AWAY;
    }
    // Nobody waits for the glow and then draws on by accident. A talking hand
    // sets off at once or is soon done. The log still gets every line.
    function meant(line){return line.waited>=.3&&line.ran>=90;}
    // Something stops a try before there is a line to lose. Say it once and
    // then keep calm, so a talking host is never nagged.
    function tell(why,kind='',ms=0){
      if(clock()-saidAt>=CALM)note('miss',why,kind,ms);
    }
    // What the camera route knows and the reader never sees: hands that come
    // too late to use, a lost face, and a finger that almost points.
    function watch(t,why,close,arrived){
      if(arrived&&arrived.sample>heardAt){heardAt=arrived.sample;lately.push([t,arrived.late===true]);}
      if(arrived?.point)aimAt=t;
      if(why)excuse=why;
      if(why!=='late')lateAt=null;else lateAt??=t;
      if(trace?.state!=='drawing'&&(lateAt!==null&&t-lateAt>=STALL||behind(t))&&t-saidAt>=CALM&&t-slowAt>=(t-aimAt<2?CALM:HUSH)){
        slowAt=t;tell('slow','',lateAt===null?RECENT*1000:(t-lateAt)*1000);
      }
      // The fingertip left in the middle of a line. Say so while there is
      // still time to come back.
      if(why==='edge'&&trace?.state==='drawing'&&warned!==strokeAt&&t-trace.at>=.1&&meant(trace)){
        warned=strokeAt;note('miss','edge','',(t-strokeAt)*1000,strokeSeen);
      }
      if(!close||active||veil){if(near&&t-near.seen>MISSING)near=null;return;}
      if(!near||t-near.seen>MISSING||dist(near,close)>44)near={x:close.x,y:close.y,since:t};
      near.seen=t;
      if(t-near.since>=(close.why==='edge'?1:TRY)&&t-saidAt>=CALM){
        tell(close.why||'curl','',(t-near.since)*1000);if(close.why==='edge')near.since=t+HUSH;
      }
    }
    // A VTuber's own picture. Its name starts with the character, not the camera.
    const avatar=()=>/^(?!cam\.|mask\.)[^.]+\.[01]\./.test(source);
    // Another shape is drawn while a spell runs. The spell stays, but say
    // why nothing happened. The idle reader may look. It cannot cast here.
    function again(t,sample,hands){
      const h=hands.find(z=>z.id===ghost)||hands.find(z=>z.point&&!z.fist&&!z.open);
      if(!h)return;
      const point=h.point&&!h.fist&&!h.open,q=finger(h),out=recognizer.step(t,{id:h.id,x:q.tip.x,y:q.tip.y,palm:q.palm,wrist:q.wrist,avatar:avatar()&&!h.real,point,unsure:!point&&!h.open,sample});
      ghost=out.state==='arming'||out.state==='drawing'?h.id:null;
      if(out.state==='cast')tell('running',PLAIN[active.element]);
    }
    function ended(why){
      if(active)note('end',why,PLAIN[active.element],(clock()-active.began)*1000);
      else if(veil)note('end',why,'vanish',(clock()-veil.at)*1000);
    }
    function begin(element,t){
      toy=playful(element)?toys[element]()||null:null;
      if(playful(element)&&!toy)return;
      active={element,began:t,beganWall:wall(),until:t+(toy?OPEN:ACTIVE),token:Math.round(t*1000)*100+(++serial%99)+1};
      clearHands();releaseUntil=t+.21;wake();
    }
    // The black hole. Two orbs that touch become one. Both hands steer and
    // stretch it, a palm pushes it, a fist pulls it, a wide rip ends it.
    function merge(t,a,b){
      const c=centre(a,b);
      hole={x:c.x,y:c.y,size:1,tilt:0,spin:0,at:t,until:Math.min(t+HOLE,active.until),seen:t,seed:++sequence%10000,wide:0};
      armed.clear();joined=false;touch=0;wake();
    }
    function steer(t,hands){
      const h=hole,dt=clamp(t-h.seen,0,.2);h.seen=t;h.palms=hands.map(p=>({x:p.palm.x,y:p.palm.y}));
      let x=h.x,y=h.y,size=h.size;
      if(hands.length===2){
        const [l,r]=hands[0].palm.x<=hands[1].palm.x?hands:[hands[1],hands[0]],gap=dist(l.palm,r.palm),c=centre(l.palm,r.palm);
        x=c.x;y=c.y;size=clamp(gap/105,.55,2);
        h.tilt+=(clamp(Math.atan2(r.palm.y-l.palm.y,r.palm.x-l.palm.x),-1.1,1.1)-h.tilt)*(1-Math.exp(-6*dt));
        h.wide=gap>RIP&&l.open&&r.open?h.wide+1:0;
        if(h.wide>1){rip(t);return true;}
      }else if(hands.length){
        const p=hands[0].palm,dx=h.x-p.x,dy=h.y-p.y,d=Math.hypot(dx,dy)||1;
        if(d<170){const push=(hands[0].open?1:hands[0].fist?-1:0)*(1-d/170)*430*dt;x+=dx/d*push;y+=dy/d*push;h.spin+=dt*2;}
      }
      const k=1-Math.exp(-(hands.length===2?9:60)*dt);
      h.x=clamp(h.x+(x-h.x)*k,24,336);h.y=clamp(h.y+(y-h.y)*k,40,600);h.size+=(size-h.size)*(1-Math.exp(-7*dt));
      wake();return true;
    }
    // It tears open. One beam looks for the nearest visible Mochi below.
    function rip(t){
      const h=hole;hole=null;releaseUntil=t+.6;armed.clear();
      impacts.push({x:h.x,y:h.y,angle:-Math.PI/2,at:t,seed:h.seed,power:1,rip:true});
      let best=null;
      for(let i=0;i<13&&!best;i++){
        const a=Math.PI/2+(i%2?1:-1)*Math.ceil(i/2)*.19,dx=Math.cos(a),dy=Math.sin(a);
        const edge=Math.min(Math.abs(dx)<1e-4?Infinity:(dx>0?360-h.x:-h.x)/dx,(640-h.y)/dy);
        const ticket=target(h.x,h.y,dx,dy,edge,'void');
        if(ticket&&Number.isFinite(ticket.distance)&&ticket.distance>=0&&ticket.distance<=edge&&typeof ticket.arrive==='function')best={a,dx,dy,ticket};
      }
      if(best){
        const length=best.ticket.distance;
        shots.push({ox:h.x,oy:h.y,angle:best.a,dx:best.dx,dy:best.dy,power:1,seed:++sequence%10000,dragon:false,at:t,length,duration:clamp(length/520,.12,.9),ticket:best.ticket});
      }
      wake();
    }
    function conjure(t){
      clearHands();fold=null;parted=false;call=null;apart=0;refused=null;
      veil={at:t,until:t+LOST,beganWall:wall(),home:false,call:0,seed:++sequence%10000,token:Math.round(t*1000)*100+(++serial%99)+1};
      wake();
    }
    // Refused before anything shows on the stream. The desk says what to do.
    function refuse(t){
      const why=gate();if(!why)return false;
      refused={why,until:t+9};parted=false;fold=null;wake();return true;
    }
    // The crows bring the host back. The same way for a sign, End and time.
    function recall(t,why='wings'){
      if(!veil||veil.home)return;
      ended(why);
      veil.home=true;veil.call=1;veil.until=t+HOME;restUntil=veil.until+REST;parted=false;call=null;wake();
    }
    // Any two hands brought together. The host cannot see themselves now, so
    // this is looser than the wings. Pressed palms often read as one hand, so
    // a hand lost while they touch keeps the sign going.
    function summon(t,hands){
      veil.hands=hands.map(h=>({x:h.palm.x,y:h.palm.y}));
      if(veil.home)return;
      veil.until=Math.max(veil.until,t+LOST);
      let near=false;
      if(hands.length===2){
        const [a,b]=hands,s=clamp((dist(a.palm,a.wrist)+dist(b.palm,b.wrist))/2,16,90);
        near=Math.min(dist(a.palm,b.palm),dist(a.wrist,b.wrist))<1.55*s||!!winged(hands);
      }
      if(near){
        apart=0;
        if(!parted)return;
        if(!call||t-call.seen>.6)call={since:t,seen:t,n:0};
        call.seen=t;call.n++;
      }else if(hands.length===2){
        call=null;if(++apart>1)parted=true;
      }else if(!call&&!parted){
        // One hand resting out of view long enough is also hands apart.
        apart+=.12;if(apart>1)parted=true;
      }
    }
    function answer(t){
      if(!veil||veil.home)return;
      if(call&&t-call.seen>.6)call=null;
      veil.call=call?clamp((t-call.since)/CALL,0,1):0;
      if(call){if(veil.call===1&&call.n>1)recall(t);wake();}
      if(veil&&!veil.home&&t>=veil.until-HOME){const end=veil.until;recall(t,'time');veil.until=Math.min(veil.until,Math.max(end,t));}
    }
    function reveal(){
      if(fold||veil)wake();
      fold=veil=null;
    }
    function seal(t,hands){
      if(veil){summon(t,hands);answer(t);return true;}
      const w=winged(hands);
      if(!w){
        if(!parted&&(hands.length<2||dist(hands[0].wrist,hands[1].wrist)>95||!hands.every(h=>h.open)))parted=true;
        // A missing or blurred hand gets a moment. Hands seen apart do not.
        const apart=hands.length===2&&dist(hands[0].wrist,hands[1].wrist)>95;
        if(fold&&(apart||t-fold.seen>.24)){fold=null;wake();}
        return !!fold&&fold.progress>.3;
      }
      if(!parted||t<restUntil||refuse(t))return false;
      // A pass or a wave is not a held shape.
      if(!fold||t-fold.seen>GRACE||Math.hypot(w.x-fold.x,w.y-fold.y)>22){fold={...w};poses=[];}
      poses.push({t,...w});
      const held=steady(),shown=fold.progress||0;
      fold={x:fold.x+(w.x-fold.x)*.3,y:fold.y+(w.y-fold.y)*.3,size:w.size,since:poses[0].t,seen:t,
        // What was gathered drains away when the hands begin to move. It does not blink.
        progress:held>=1?1:Math.min(.98,Math.max(held,shown-Math.max(0,t-(fold.seen??t))*2.5))};
      if(trace)dropInk('wings');
      if(fold.progress===1){conjure(t);note('cast','wings','vanish');}else wake();
      return true;
    }
    function clearHands(){
      fold=null;recognizer.reset();trace=null;owner=releaseFor=pen=null;consume=false;
      readyAt=near=lockAt=ghost=null;
      armed.clear();joined=false;miss=resolve=null;
    }
    // These paths are paint only. They own no hand, cannot add a sample,
    // and never renew the selected minute or a projectile ticket.
    function fade(points,t,lit){
      if(points?.length>1)miss={points,at:t,until:t+.70,lit};
    }
    // How bright the line is, 0 to 1. A finger that only talks leaves a faint
    // trail: it hardly waits, or it goes back and forth on the same spot. A
    // finger that waited has a bright line from its first movement (Ryan,
    // December 24). Only a line that goes over itself again and again dims.
    function light(q){
      if(!(q?.waited>=.4)||!q.points?.length)return 0;
      let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
      for(const p of q.points){a=Math.min(a,p.x);b=Math.max(b,p.x);c=Math.min(c,p.y);d=Math.max(d,p.y);}
      const w=b-a,h=d-c;
      return q.ran<(avatar()?3.6:2.6)*Math.max(40,w+h)?clamp((Math.max(w,h)-3)/7,0,1):0;
    }
    // From the glow on the pen is down.
    const drawing=()=>(trace?.state==='drawing'||trace?.state==='arming'&&trace.progress===1)&&!active&&!veil&&!toy;
    // A finger that hardly waited is mostly talk. It keeps the shorter time.
    // A hand that was put down is not lost. It takes its line along.
    const DOWN=.4,down=()=>trace?.state==='drawing'&&recognizer.dropped?.()===true;
    const waits=()=>down()?DOWN:trace?.state==='drawing'&&trace.waited>=.3?BRIDGE:MISSING;
    // While the pen is down only its place counts, not what the other fingers
    // do. A pinch is a pose nobody can read, until it lasts.
    function loosely(h){
      if(!h||![h.tip,h.palm,h.wrist].every(known))return h;
      if(!inside(h.tip))return AWAY;
      return {...h,palm:clip(h.palm),wrist:clip(h.wrist),...(h.pinch?{pinch:false,point:false,open:false,fist:false,nip:true}:null)};
    }
    function abandon(t){
      const points=trace?.points,lit=trace?.lit;
      missed(excuse||'lost');clearHands();fade(points,t,lit);wake();
    }
    function dropInk(why='view'){
      if(!trace&&!miss&&!resolve)return;
      if(trace){missed(why);recognizer.reset();trace=null;owner=pen=null;consume=false;}
      miss=resolve=null;wake();
    }
    function cease(){
      clearHands();active=toy=null;shots=[];impacts=[];bursts=[];rejoin=clock()+1;releaseUntil=0;veil=call=refused=null;hole=null;touch=0;
    }
    function expire(t){
      if(active&&t>=active.until){ended('time');cease();wake();}
      answer(t);
      if(veil&&t>=veil.until){veil=null;wake();}
      if(refused&&t>=refused.until)refused=null;
      if(fold&&t-fold.seen>.46){fold=null;wake();}
      if(hole&&t>=hole.until){impacts.push({x:hole.x,y:hole.y,angle:-Math.PI/2,at:hole.until,seed:hole.seed,power:.7,rip:true});hole=null;wake();}
      for(const [id,a] of armed)if(t-a.at>KEEP){armed.delete(id);joined=false;}
      if(t-at>GRACE){
        if(t-at>waits()&&trace)abandon(at+waits());
        consume=false;
      }
      if(miss&&t>=miss.until)miss=null;
      if(resolve&&t>=resolve.until)resolve=null;
    }
    // The clear button echoes the exact current session. A queued press from
    // an earlier power must not end the next one, even after changing views.
    function configure(m){
      const wanted=m?.drawSpells===true&&m.on===true;
      if(!wanted){
        if(live){missed('off');ended('off');cease();at=watermark=-Infinity;source='';wake();}
        live=false;return;
      }
      if(!live){live=true;rejoin=false;}
      flowing=(m.mask?m.handPowers?.mode:m.hostHandMode)==='flow';
      expire(clock());
      // The desk button. One press, valid briefly, never replayed.
      const ask=m.castAt,late=wall()-ask;
      if(Number.isSafeInteger(ask)&&ask>pressed&&late>=0&&late<2400&&(m.cast==='vanish'||POWERS.includes(m.cast)||playful(m.cast))){
        pressed=ask;
        // The same button again ends what it started.
        if(m.cast==='vanish'&&veil)recall(clock(),'stopped');
        else if(active?.element===m.cast){ended('stopped');cease();wake();}
        else if(m.cast!=='vanish'||!refuse(clock())){
          missed('button');ended('replaced');cease();rejoin=false;
          if(m.cast==='vanish')conjure(clock());else begin(m.cast,clock());
          note('cast','button',PLAIN[m.cast]);
        }
      }
      // Choosing Space as the hand effect plays the same spell.
      const space=(m.mask?m.handPowers?.mode:m.hostHandMode)==='space';
      if(space&&!standing&&!active&&!veil)begin('space',clock());
      else if(!space&&standing&&active?.element==='space'){cease();wake();}
      standing=space;
      if(veil&&!veil.home){
        const end=m.endSpellAt,lag=wall()-end;
        if(m.endSpell===veil.token||Number.isSafeInteger(end)&&end>0&&lag>=0&&lag<2400&&veil.beganWall<=end)recall(clock(),'stopped');
      }
      if(active){
        // Simultaneous portrait windows see the same samples on independent
        // frame clocks. Apply the host's End to a cast that existed at that
        // instant only, including replicas whose local token differs.
        const end=m.endSpellAt,lag=wall()-end;
        if(m.endSpell===active.token||Number.isSafeInteger(end)&&end>0&&
          lag>=0&&lag<2400&&active.beganWall<=end){ended('stopped');cease();wake();}
      }
    }
    function hint(){
      const t=clock();expire(t);
      if(!live)return null;
      if(veil)return {kind:'vanish',open:true,step:veil.home?'home':'gone',token:veil.token};
      if(refused)return {kind:'room',why:refused.why};
      if(fold)return {kind:'wings',ready:fold.progress>.6};
      if(toy)return {kind:active.element,open:true,token:active.token,...toy.hint?.(t)};
      if(active)return {kind:active.element,seconds:clamp(Math.ceil(active.until-t),1,ACTIVE),token:active.token};
      return trace?.state==='drawing'?{kind:'drawing'}:trace?.state==='arming'?{kind:'pointing',ready:trace.progress===1}:null;
    }
    function owns(){
      const t=clock();expire(t);
      // This hand look is the one he chose. It steps aside for a drawing that is
      // meant, never for a finger that points while he talks. One line that goes
      // on for ten seconds is talk as well. It stays on screen, the look comes back.
      if(flowing&&!active&&!veil&&!fold)return live&&trace?.state==='drawing'&&meant(trace)&&trace.ran>=130&&t-strokeAt<10;
      return live&&(!!active||!!veil||!!fold||trace?.state==='drawing'||trace?.state==='arming'&&trace.progress>=.65);
    }
    function launch(out,t,pen=null){
      note('cast',out.reason,PLAIN[out.element],(t-strokeAt)*1000,strokeSeen);
      begin(out.element,t);inked=pen;
      if(out.points?.length>1)resolve={points:out.points,at:t,until:t+.32};
      wake();return true;
    }
    // Many people end a drawing by dropping the hand, or open the palm right
    // at the edge of the picture. A finished shape still counts.
    function landed(t){
      const out=!active&&!veil&&trace?.state==='drawing'&&t-trace.at>=.2&&lower(recognizer.away?.(down()&&t-trace.at>=.25?1:t-trace.at));
      return !!out&&launch(out,t);
    }
    function classify(t,sample,hands,measured,penRoom){
      returned(t,hands);
      if(rejoin){
        if(!hands.some(z=>z.point)){rejoin=false;recognizer.reset();}
        return false;
      }
      // A held, unfinished stroke locks until release. Acknowledge only
      // that hand's open, even if the other index is still pointing.
      // Neither hand may start a new stroke on this same observation.
      if(releaseFor!==null){
        const open=hands.find(z=>z.id===releaseFor&&z.open&&!z.point&&!z.fist);
        if(open){
          recognizer.step(t,{id:open.id,...lift(open.tip),point:false,sample});
          releaseFor=null;return false;
        }
      }
      // The tracker can rename a hand while it draws. If the drawing hand is
      // gone and a pointing finger is where the line stopped, it is the pen.
      let h=owner===null?hands.find(z=>z.point&&!z.fist&&!z.open):hands.find(z=>z.id===owner);
      if(!h&&trace){
        const line=trace.state==='drawing',near=hands.filter(z=>(line||z.point&&!z.fist&&!z.open)&&Math.hypot(z.tip.x-trace.x,z.tip.y-trace.y)<(line?Math.min(200,70+300*(t-trace.at)):70));
        if(near.length===1&&t-trace.at<waits()){h=near[0];owner=h.id;}
      }
      if(!h){
        // The other hand is still seen. The pen gets the same short grace.
        if(landed(t))return true;
        if(owner!==null&&!(trace&&t-trace.at<waits()))abandon(t);
        return owner!==null&&consume;
      }
      if(pen===null)pen=h.id;
      const projected=/^(?:cat07|hatter15)\./.test(source);
      const arm=projected&&/^(?:cat07|hatter15)\.[01]\.phone\./.test(source)?measured?.[h.id]:null;
      const point=h.point&&!h.fist&&!h.open,q=finger(h);
      if(film&&!h.real&&!inside(q.tip))return consume;
      // One line is read in one way. A picture without the real finger is a gap.
      if(trace&&reads!==!!h.real&&trace.state==='drawing')return consume;
      reads=!!h.real;
      const code=Number(pen)===pen?pen:String(pen)==='r'?1:0;
      remember(t,code,q,point,!point&&!h.open,!!h.real);
      const out=lower(recognizer.step(t,{id:pen,...(h.fist&&!h.point?{track:false}:null),x:q.tip.x,y:q.tip.y,palm:q.palm,wrist:q.wrist,...(h.real?{draw:h.tip}:{projected,arm}),avatar:avatar()&&!h.real,penRoom,point,...(h.many===true?{many:true}:null),...(h.weak===true?{weak:true}:null),unsure:!point&&!h.open,sample}));
      if(out.state==='drawing')drew=true;
      if(out.state==='cast')return launch(out,t,point?h.id:null);
      if(out.state==='miss'||out.state==='idle'){
        if(out.state==='miss'){
          fade(out.points,t,light(out));
          if(out.drew||out.reason==='still')note('miss',because(out.fault||out.reason),'',(t-strokeAt)*1000,strokeSeen,out.tried??(!out.drew||out.reason==='timeout'||meant(out))).guess=out.guess;
          releaseFor=h.point&&!h.open&&!h.fist&&['still','shape','long','timeout'].includes(out.reason)?h.id:null;
        }
        // Still held up after the last line ended, and nothing happens.
        if(out.reason!=='release'||!point)lockAt=null;
        else if(t-(lockAt??=t)>=TRY)tell('lower','',(t-lockAt)*1000);
        owner=pen=readyAt=null;trace=null;strip=[];drew=false;wake();return false;
      }
      // A finger that was away for a moment starts its three seconds again.
      if(trace?.state!==out.state||out.state==='arming'&&t-trace.at>.35){strokeAt=t;strokeSeen=0;}
      strokeSeen++;releaseFor=null;owner=h.id;lockAt=null;
      if(out.state!=='arming'||out.progress<1)readyAt=room4=null;else readyAt??=t;
      // An avatar's arm shrinks a small move until it cannot start a line. The
      // finger glows and does move, so say what helps instead of nothing.
      if(readyAt!==null&&avatar()){
        room4=room4?[Math.min(room4[0],h.tip.x),Math.max(room4[1],h.tip.x),Math.min(room4[2],h.tip.y),Math.max(room4[3],h.tip.y)]:[h.tip.x,h.tip.x,h.tip.y,h.tip.y];
        if(t-readyAt>=1.5&&Math.hypot(room4[1]-room4[0],room4[3]-room4[2])>=9)tell('small','',(t-readyAt)*1000);
      }
      if(out.state==='arming'&&out.progress<1&&t-strokeAt>=TRY)tell('steady','',(t-strokeAt)*1000,strokeSeen);
      if(out.state==='drawing')miss=null;
      // One indistinct pose is tolerated by the recognizer. Keep the pen
      // at the last pointing observation, never on the moving open hand.
      // A line that was bright once stays bright until it ends.
      if(out.state!=='drawing')bright=0;else bright=Math.max(bright,light(out));
      if(out.reason!=='resume')trace={state:out.state,points:out.points,progress:out.progress,at:t,x:h.tip.x,y:h.tip.y,waited:out.waited,ran:out.ran,lit:bright};
      else if(trace&&out.state==='drawing'&&out.points.length){const end=out.points[out.points.length-1];trace={...trace,points:out.points,at:t,x:end.x,y:end.y,lit:bright};}
      wake();return out.state==='drawing'||out.progress>=.65;
    }
    const reach=(x,y,dx,dy)=>Math.min(Math.abs(dx)<1e-4?Infinity:(dx>0?360-x:-x)/dx,
      Math.abs(dy)<1e-4?Infinity:(dy>0?640-y:-y)/dy);
    const good=(q,edge)=>q&&Number.isFinite(q.distance)&&q.distance>=0&&q.distance<=edge&&typeof q.arrive==='function';
    function shot(t,h,a,other,how=''){
      const x=h.palm.x,y=h.palm.y;
      const last=a.track.find(p=>t-p.t<=.344)||a.track[a.track.length-1];
      const d=delta(lift(h.palm),last),travel=Math.hypot(d.x,d.y);
      const thrust=travel>=31&&t-last.t>.005&&travel/(t-last.t)>=123;
      const fore=delta(h.palm,h.wrist);
      const aim=thrust?d:Math.hypot(fore.x,fore.y)>3?fore:{x:x>180?-1:1,y:-.28};
      const held=other?Math.min(a.hold,other.hold):a.hold;
      const power=clamp(held/FULL,0,1);
      const dragon=active.element==='fire'&&power>=.999&&thrust;
      // The published photo is the arena. Never invite an offscreen hit. A push
      // looks for a guest all around, a throw a little to both sides, and a
      // shot into the sky goes where it was sent.
      const first=Math.atan2(aim.y,aim.x),push=how==='push',wide=push?Math.PI:-Math.sin(first)>.7?0:.42;
      let angle=first,dx=Math.cos(first),dy=Math.sin(first),edge=reach(x,y,dx,dy);
      let ticket=target(x,y,dx,dy,edge,active.element);
      for(let i=1;i<=24&&!good(ticket,edge);i++){
        const turn=Math.ceil(i/2)*.262;if(turn>wide+.01)break;
        const b=first+(i%2?turn:-turn),bx=Math.cos(b),by=Math.sin(b),e=reach(x,y,bx,by),q=target(x,y,bx,by,e,active.element);
        if(good(q,e)){ticket=q;angle=b;dx=bx;dy=by;edge=e;}
      }
      const strike=good(ticket,edge),sky=!strike&&dy<-.5&&y-SKY>40;
      const length=strike?ticket.distance:sky?Math.min(edge,(y-SKY)/-dy):edge,seed=++sequence%10000;
      const speed=quick()?1230:dragon?407:457+power*96;
      const duration=clamp(length/speed,.058,quick()?.34:.99);
      shots.push({ox:x,oy:y,angle,dx,dy,power,seed,dragon,at:t,length,duration,ticket:strike?ticket:null,...(sky?{sky}:null)});
      bursts.push({kind:'blast',x,y,at:t,seed,power});
      if(shots.length>4)shots.shift();
      releaseUntil=t+(active.element==='mech'?.14:.32);threwAt=t;joined=false;
      for(const q of armed.values())if(q===a||q===other){q.hold=q.shut=0;q.track=[];}
    }
    // A big quick move, and no small one: the hand crosses a fifth of the
    // picture, or grows by a quarter, in under half a second.
    function bold(h,a,t){
      const now=lift(h.palm);
      for(const p of a.track){
        const dt=t-p.t;if(!(dt>.03&&dt<=.4))continue;
        const far=Math.hypot(now.x-p.x,now.y-p.y);
        // A hand that only goes back down to rest is no throw.
        if(far>=62&&far/dt>=190&&(now.y-p.y)/far<.7)return 'swing';
        if(h.size>0&&p.size>0&&h.size/p.size>=1.24&&(h.size/p.size-1)/dt>=.75)return 'push';
      }
      return '';
    }
    // Bolts and blaster beams cross the picture at once. The rest fly.
    const quick=()=>active.element==='lightning'||active.element==='mech';
    function charge(t,hands){
      if(hole)return steer(t,hands);
      // The spell may start before the finger is done. The rest of that line is
      // no charge and no throw.
      if(inked!==null){if(hands.some(h=>h.id===inked&&h.point&&!h.fist&&!h.open))hands=hands.filter(h=>h.id!==inked);else if(hands.length){inked=null;releaseUntil=Math.max(releaseUntil,t+.21);}}
      if(t<releaseUntil)return true;
      let release=null;
      for(const h of hands){
        let a=armed.get(h.id);
        // The reader sometimes gives the same hand a new number.
        if(!a){
          const lost=[...armed].filter(([id,b])=>!hands.some(z=>z.id===id)&&dist(b,h.palm)<=ADOPT);
          if(lost.length===1){a=lost[0][1];armed.delete(lost[0][0]);armed.set(h.id,a);}
        }
        if(!a){
          a={at:t,x:h.palm.x,y:h.palm.y,hold:0,shut:0,track:[],seed:++sequence%10000};
          if(active.element==='void'){
            const other=[...armed.values()][0];
            a.side=other?other.side==='red'?'blue':'red':a.x<180?'red':'blue';
          }
          armed.set(h.id,a);
        }
        const dt=Math.min(.22,Math.max(0,t-a.at)),fist=h.fist&&!h.point&&!h.open;
        a.hold=Math.min(FULL,a.hold+dt);
        if(fist)a.shut+=dt;
        a.nip=null;a.at=t;a.x=h.palm.x;a.y=h.palm.y;
        a.track=a.track.filter(p=>t-p.t<.46);
        // A fist that opens, a push at the camera, a hand shot out.
        const need=active.element==='mech'?BLINK:HOLD;
        const opened=a.shut>=need&&(h.open||h.point)&&!fist;
        const how=a.hold>=need&&t-threwAt>=AGAIN?bold(h,a,t):'';
        if((opened||how)&&(!release||a.hold>release.a.hold))release={a,h,how};
        a.track.push({...lift(h.palm),t,size:h.size});
        if(a.track.length>24)a.track.shift();
      }
      const ready=[...armed.values()].filter(a=>a.hold>=HOLD);
      joined=ready.length===2&&dist(ready[0],ready[1])<=(joined?82:61)*(film?.s??1);
      if(joined&&active.element==='void'){
        // Two samples in a row, so one jumpy reading cannot merge them.
        if(++touch>1){merge(t,ready[0],ready[1]);return true;}
      }else touch=0;
      if(release){
        const {a,h}=release;
        shot(t,h,a,joined?ready.find(b=>b!==a):null,release.how);wake();return true;
      }
      if(armed.size)wake();
      // An open or pointing hand stays free for a guest. A fist is a charge.
      return [...armed.values()].some(a=>a.shut>0&&t-a.at<=GRACE);
    }
    function frame({t,source:src,hands=[],sample,reset=false,blocked=false,soft=false,same=false,stalled=false,measured,penRoom=false,why,close,arrived,film:view=null}={}){
      if(!live)return false;
      film=view&&view.s>.05&&Number.isFinite(view.x+view.y)?view:null;
      if(!Number.isFinite(t)){dropInk('late');return false;}
      expire(t);
      // Soft means a late packet, a lost face or a pinch, never a grab, a menu
      // or a new host. A vanished host and a spell in play carry on through it.
      const change=source!==src;
      // same: this host is still the one on stage. The phone came back, the
      // camera cut or the page paused. None of that ends what they started.
      const keep=same&&!!(veil||toy);
      const steady=soft&&(active||veil||toy)&&(keep||!reset&&!change);
      if(steady&&blocked&&!change&&!reset&&(!Array.isArray(hands)||hands.length>2||!hands.every(valid)))return false;
      // The page itself stood still for a moment and nothing else changed. The
      // line he is drawing goes on, like a hand that was out of sight.
      const nap=stalled===true&&same&&!change&&!blocked&&!!trace&&t-at<waits();
      if(change||reset&&!nap){
        missed(blocked&&why||'view');clearHands();source=src;watermark=-Infinity;at=-Infinity;lately=[];heardAt=-Infinity;
        shots=[];impacts=[];bursts=[];releaseUntil=0;hole=null;if(!keep)reveal();toy?.pause?.(t);
      }
      // Something unclear for a moment, never a grab or a menu. The line waits.
      const pen=soft&&!change&&(!reset||nap)&&drawing();
      if(pen&&Array.isArray(hands)){
        hands=hands.slice(0,2).map(loosely).filter(h=>h!==AWAY);
        // Only time in which the hand was really seen pinching counts.
        if(hands.length){
          const nip=hands.every(h=>h.nip);
          nips=nip&&nipAt!==null?nips+Math.min(.16,t-nipAt):0;nipAt=nip?t:null;
        }
        if(nipAt!==null&&nips<PINCH&&why==='pinch')blocked=false;
        else if(blocked&&nipAt===null){watch(t,why,close,arrived);if(landed(t))return true;return false;}
      }else nipAt=null;
      if(blocked&&!steady||typeof src!=='string'||!src.length||!Array.isArray(hands)||hands.length>2){
        missed(why||'covered');clearHands();shots=[];impacts=[];bursts=[];hole=null;reveal();toy?.pause?.(t);
        if(Number.isFinite(sample))watermark=Math.max(watermark,sample);
        return false;
      }
      arrived??=hands.length&&Number.isFinite(sample)?{sample,late:false,point:hands.some(h=>h?.point)}:null;
      if(!active&&!veil&&!toy&&hands.length){
        const all=hands;hands=all.map(fit).filter(h=>h!==AWAY);
        if(!hands.length)why||='edge';
      }
      watch(t,why,close,arrived);
      // Answers can overtake each other. An older one adds nothing and takes
      // nothing away.
      if(hands.length&&sample<watermark&&watermark-sample<600&&t>=at)return consume;
      // A detector skip has no sample and no hands. An invalid measured
      // packet must not leave ink behind. Keep the original charge gates.
      if(hands.length&&(!Number.isFinite(sample)||sample<watermark||t<at))dropInk('late');
      if(!hands.length&&(!why||why==='edge')&&landed(t))return true;
      if(!Number.isFinite(sample)||sample<=watermark||t<=at)return consume;
      watermark=sample;
      if(!hands.length)return consume;
      if(toy&&hands.every(valid)&&new Set(hands.map(h=>h.id)).size===hands.length){
        // Never consumed, so a pinch or a palm still reaches a Mochi first.
        at=t;consume=false;excuse=null;again(t,sample,hands);toy.step(t,hands);wake();return false;
      }
      // A pinching hand belongs to a guest. It lets go of its own magic only,
      // and not at once: every opening fist looks like a pinch for a moment.
      let pinching=false;
      if(active&&hands.every(valid)&&hands.some(h=>h.pinch)){
        for(const h of hands){const a=h.pinch&&armed.get(h.id);if(a){a.nip??=t;a.at=t;if(t-a.nip>=.25)armed.delete(h.id);}}
        hands=hands.filter(h=>!h.pinch);pinching=true;miss=resolve=null;
        if(!hands.length){at=t;consume=false;return false;}
      }
      if(!hands.every(valid)||new Set(hands.map(h=>h.id)).size!==hands.length||hands.some(h=>h.pinch)&&!veil){
        missed(hands.some(h=>h?.pinch)?'pinch':'edge');clearHands();return false;
      }
      // A hand that left and came back is a new drawing, even if it returns
      // already pointing. So is one still pointing a second after the end.
      if(rejoin!==false&&(t-at>.3||t>=rejoin))rejoin=false;
      at=t;excuse=why==='edge'?why:null;
      if(active)again(t,sample,hands);
      consume=!active&&seal(t,hands)?true:active?charge(t,hands):classify(t,sample,hands,measured,penRoom);
      return consume&&!pinching&&!(pen&&nipAt!==null);
    }
    // It bursts over the host. What comes down also finds one guest below.
    function burst(s,x,y){
      let ticket=null;
      for(let i=0;i<9&&!ticket;i++){
        const a=Math.PI/2+(i%2?1:-1)*Math.ceil(i/2)*.21,dx=Math.cos(a),dy=Math.sin(a),e=reach(x,y,dx,dy),q=target(x,y,dx,dy,e,active.element);
        if(good(q,e))ticket=q;
      }
      bursts.push({kind:'sky',x,y,at:s.at+s.duration,seed:s.seed,power:s.power,ticket,lands:.85});
    }
    // Never expose a target ticket outside the flight. A missed, moved or
    // retired guest cannot be traded for another at impact.
    function project(t){
      const frames=[];
      const keep=[];
      for(const s of shots){
        const age=Math.max(0,t-s.at),done=age>=s.duration;
        const d=s.length*Math.min(1,age/s.duration);
        const {angle,seed,dragon,power,ox,oy}=s;
        const x=ox+s.dx*d,y=oy+s.dy*d;
        if(done){
          if(!s.hit){
            s.hit=true;
            if(s.ticket&&age<=s.duration+.2){
              try{s.ticket.arrive();}catch{}
            }
            if(s.sky&&age<s.duration+.52)burst(s,x,y);
            if(age<s.duration+.52)impacts.push({x,y,angle,at:t-(age-s.duration),seed,power});
          }
          if(!dragon&&!quick()||age>s.duration+.15)continue;
        }
        keep.push(s);
        frames.push({x,y,ox,oy,angle,age,seed,dragon,power,alpha:clamp(1-(age-s.duration)/.15,0,1)});
      }
      shots=keep;
      impacts=impacts.filter(p=>t-p.at<.52).slice(-4);
      bursts=bursts.filter(p=>t-p.at<LIFE[p.kind]).slice(-5);
      for(const p of bursts)if(p.ticket&&t-p.at>=p.lands){try{p.ticket.arrive();}catch{}p.ticket=null;}
      return frames;
    }
    function picture(t=clock()){
      if(!live||!Number.isFinite(t))return null;
      expire(t);
      if(!active){
        if(veil||fold)return {...(veil?{veil:{...veil}}:{fold:{...fold}}),...(miss?{miss}:null)};
        return trace?{trace,...(miss?{miss}:null)}:miss?{miss}:null;
      }
      if(toy)return {element:active.element,toy:toy.picture(t),age:Math.max(0,t-active.began),remain:1,hands:[],shots:[],impacts:[]};
      const list=[...armed.values()];
      const show=a=>({x:a.x,y:a.y,seed:a.seed,age:a.hold,angle:0,charge:clamp(a.hold/FULL,0,1),merged:false,...(a.side?{side:a.side}:null)});
      let hands=list.map(show);
      if(list.length===2&&joined){
        const [l,r]=list;
        hands=[{...show(l.hold<=r.hold?l:r),...centre(l,r),merged:true}];
      }
      return {element:active.element,age:Math.max(0,t-active.began),remain:Math.min(ACTIVE,active.until-t),...(resolve?{resolve}:null),
        ...(hole?{hole:{x:hole.x,y:hole.y,size:hole.size,tilt:hole.tilt,spin:hole.spin,seed:hole.seed,age:t-hole.at,remain:hole.until-t,until:hole.until},palms:t-hole.seen<.3&&hole.palms||[]}:null),
        hands,shots:project(t),impacts:impacts.map(({at,...p})=>({...p,age:t-at})),
        bursts:bursts.map(({kind,x,y,at,seed,power})=>({kind,x,y,seed,power,age:t-at,life:LIFE[kind]}))};
    }
    return Object.freeze({configure,enabled:()=>live,playing:()=>live&&!!toy,owns,frame,hint,news,sketching:()=>live&&!active&&!veil,picture,dropInk});
  }
  return Object.freeze({create});
});
