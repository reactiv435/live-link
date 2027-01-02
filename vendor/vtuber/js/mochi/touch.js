// Easy hands for the Mochis (playtest 22, items 12-15, 38, 39). One small reader for every host: Face Cam, painted
// masks and the 3D hosts. It works from the bare measured points at 15 updates a second with shaky numbers, missed
// frames and a wrist below the picture. mochi/live.js owns the guests, the grip, the flight and the room rules; this
// file only decides what a hand means. Without it live.js keeps its older, stricter touch.
(function(root){
'use strict';
const HOLD=.5;                 // s an open, still hand waits over a Mochi (the light round it fills in this time)
const KEEP=.9;                 // s a held Mochi waits for a hand the camera lost on its way out, or beside a seat
const LONG=2.2;                // s it waits for a hand that was still and well inside the picture (see patience)
const NOTICE=.25;              // s an open hand stays with a busy Mochi before that one stops and looks
const LATE=.3;                 // s a hand may lag behind a Mochi that moves by itself
const REST=.8;                 // s a flat palm rests at a shoulder or on the head to set one down
// Real speeds in meters a second. The hand's own size is the ruler, so they are the same close to the camera and far away.
const SLAP=.8;                 // a hand that goes right through a group clears it from here on
const SWAT=1.55;               // nobody reaches this fast: whoever it passes flies at once
const HIT=.66;                 // from above. A hand that is only set down is slower
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// The camera's own 21 points, before the pose reader asks for a complete, settled hand. A hand reaching down to the
// front row loses its wrist first, and a big hand at the edge its outer half: the index finger and two knuckles do.
function fromRaw(raw,aspect,sample,map){
  const read=root.VTHandGestures?.measure,out=[];
  if(!read||!raw)return out;
  for(const h of raw){
    if(!h||h.coasting||h.held||h.ambiguous||h.moving||h.seen===false)continue;
    const m=read(h,aspect);
    if(!m||!(m.score>=.5&&m.score<=1)||m.size<.05)continue;
    const P=m.P,inside=i=>P[i][0]>0&&P[i][0]<aspect&&P[i][1]>0&&P[i][1]<1;
    const seen=[5,9,13,17].filter(inside).length;if(!inside(8)||seen<2)continue;
    const at=(x,y)=>map(x/aspect,y),mean=m.straight.reduce((a,b)=>a+b,0)/4,rest=(m.straight[1]+m.straight[2]+m.straight[3])/3;
    const root0=at(P[0][0],P[0][1]),key=at(P[9][0],P[9][1]),bone=Math.hypot(P[9][0]-P[0][0],P[9][1]-P[0][1]);
    const palm=at((P[0][0]+P[5][0]+P[9][0]+P[17][0])/4,(P[0][1]+P[5][1]+P[9][1]+P[17][1])/4);
    const tip=at(P[8][0],P[8][1]),pin=at((P[4][0]+P[8][0])/2,(P[4][1]+P[8][1])/2),reach=at(P[12][0],P[12][1]);
    if(!palm||!tip||!pin||!reach)continue;
    const spread=clamp((mean-.36)/.55);
    out.push({side:m.label,sample,palm,tip,pin,reach,gap:m.gap,spread,fist:spread<.34,point:m.straight[0]>.8&&rest<.62,
      score:m.score,whole:P.every((_,i)=>inside(i)),thumb:inside(4),part:seen<3,
      size:root0&&key&&bone>.004?m.size*far(root0,key)/bone:0});       // wrist to middle fingertip, also of a fist
  }
  return out;
}
function create(d){
  let tracks=[],shown=null,queue=[],serial=0,done=null;
  const hit=p=>p.hit?.visible&&p.hit.h>0;
  // A squished one keeps its place under the hand. The place counts, not the hop with which it comes up again.
  const flat=p=>p.action?.kind==='press',where=p=>flat(p)?{x:p.seat.x,y:p.seat.y-.53*p.seat.h,h:p.seat.h}:p.hit;
  const ready=p=>d.free(p)||d.sits(p),wanted=p=>hit(p)&&(ready(p)||flat(p));
  const reachOf=p=>clamp(1.2*where(p).h,44,62);
  function gapTo(h,p){
    const g=where(p),mid={x:(h.palm.x+h.tip.x)/2,y:(h.palm.y+h.tip.y)/2};
    return Math.min(far(h.tip,g),far(h.pin,g),far(mid,g),far(h.palm,g)+8);
  }
  // A small one right behind a big one cannot be seen, so no hand can mean it.
  const hidden=p=>{const g=where(p);return d.people.some(q=>q!==p&&hit(q)&&g.h<.8*q.hit.h&&q.hit.feet>g.y+.53*g.h&&Math.hypot((g.x-q.hit.x)/.34,(g.y-q.hit.y)/.44)<q.hit.h);};
  // Which of two neighbours is meant: a pinch points with its two tips, an open hand with its fingers and palm.
  // The empty space beside an open thumb never chooses.
  // The hand is always a little late: its picture is about a tenth of a second old and a person needs a moment as well.
  // So it is compared with the places a Mochi was in just now, not only with the one it has hopped to since.
  const trail=new WeakMap();
  function track(t){
    for(const p of d.people)if(hit(p)){
      const g=where(p),l=trail.get(p)||[];if(!l.length)trail.set(p,l);
      if(!l.length||t-l.at(-1).t>=.03)l.push({x:g.x,y:g.y,t});
      while(t-l[0].t>LATE)l.shift();
    }
  }
  const aimAt=(h,p)=>Math.min(aimOn(h,where(p)),...(trail.get(p)||[]).map(g=>aimOn(h,g)));
  function aimOn(h,g){
    if(h.gap<.42)return far(h.pin,g);
    const mid={x:(h.palm.x+h.tip.x)/2,y:(h.palm.y+h.tip.y)/2};
    return Math.min(far(h.tip,g),far(mid,g)+3,far(h.palm,g)+8);
  }
  function begin(h){
    return {n:++serial,side:h.side,id:h.id,sample:-Infinity,seen:-Infinity,hist:[],h,open:false,openN:0,openAt:-Infinity,closeN:0,wide:0,
      p:null,since:0,fill:0,still:false,speed:Infinity,vx:0,vy:0,size:0,left:null,peak:null,sweep:null,jump:null,before:null,rest:null,q:null};
  }
  function advance(tr,h,t){
    const at=h.sample*.001,dt=tr.sample>-Infinity?clamp(at-tr.sample*.001,0,.25):0,gone=t-tr.seen>.34,was=tr.h,lost=at-tr.sample*.001;
    // Back in the same place after a gap: it never left. The missed readings are no reason to call it moving.
    tr.before=null;
    if(gone){tr.closeN=0;tr.sweep=null;if(far(h.palm,was.palm)>1.6*room(h)){tr.before=tr.hist.at(-1)||null;tr.hist.length=0;}}
    // The other hand never inherits this hand's opening. A held Mochi does survive a side label that flips.
    if(!tr.q&&h.side&&tr.side&&h.side!==tr.side){tr.openN=tr.closeN=0;tr.openAt=-Infinity;tr.fill*=.5;}
    tr.side=h.side||tr.side;tr.id=h.id;tr.sample=h.sample;tr.seen=t;tr.h=h;
    const long=h.size>0?h.size:h.fist?0:1.57*sizeOf(h);if(long)tr.size=tr.size?tr.size+(long-tr.size)*.3:long;
    const H=tr.hist;H.push({at,x:h.palm.x,y:h.palm.y,tip:h.tip});
    while(H.length>2&&H[0].at<at-.7)H.shift();
    // Stillness is distance over a quarter second. Speed from one pair of samples is mostly camera noise.
    let i=H.length-1;while(i>0&&at-H[i].at<.24)i--;
    const span=at-H[i].at;tr.speed=span>=.11?far(h.palm,H[i])/span:Infinity;
    // Shake is not movement. While the hand is slow, aim and spot follow a smoothed hand; at speed they follow the real one.
    const o=tr.aim?.palm,k=!o||tr.speed===Infinity||far(o,h.palm)>2.4*room(h)?1:1-(1-clamp(.3+tr.speed/400))**(dt/.067);
    const ox=o?(o.x-h.palm.x)*(1-k):0,oy=o?(o.y-h.palm.y)*(1-k):0,by=p=>({x:p.x+ox,y:p.y+oy});
    tr.aim={gap:h.gap,palm:by(h.palm),tip:by(h.tip),pin:by(h.pin)};
    let b=H[H.length-3]||H[0],bt=at-b.at;if(bt>=.26&&H.length>1){b=H[H.length-2];bt=at-b.at;}   // with missed readings the last two are far enough apart
    if(H.length>1&&bt>.02&&bt<.26){
      tr.vx=(h.palm.x-b.x)/bt;tr.vy=(h.palm.y-b.y)/bt;
      const v=Math.hypot(tr.vx,tr.vy),way=far(h.palm,b);
      if(H.length>2&&(!tr.peak||t-tr.peak.at>.62||v>tr.peak.v))tr.peak={vx:tr.vx,vy:tr.vy,v,way,at:t};
    }else tr.vx=tr.vy=0;
    // A camera often loses a hand just as it throws. Closed before, open and far away after: the throw was in between.
    if(tr.q&&lost>.2&&lost<.75&&was.gap<.42&&h.gap>.48&&!h.fist){
      const way=far(h.palm,was.palm),T=.55*lost;
      if(way>Math.max(96,1.1*sizeOf(h)))tr.peak={vx:(h.palm.x-was.palm.x)/T,vy:(h.palm.y-was.palm.y)/T,v:way/T,way,at:t,blind:true};
    }
    tr.open=!h.fist&&!h.point&&h.gap>(tr.open?.34:.42)&&h.spread>(tr.open?.38:.48);
    if(tr.open){tr.openN++;if(tr.openN>1)tr.openAt=t;}else tr.openN=0;
    if(h.gap<.36)tr.grip={x:h.pin.x-h.tip.x,y:h.pin.y-h.tip.y};
    if(h.gap>.48&&!h.fist&&h.score>=.6){if(!tr.wide++)tr.wideAt=t;}else if(h.gap<.42||h.fist)tr.wide=0;
    if(h.gap<.36&&!h.fist&&h.spread>.30&&h.score>=.62&&h.thumb!==false)tr.closeN++;else if(h.gap>.40||h.fist)tr.closeN=0;
    return dt;
  }
  // One that fights, runs or climbs does not wait for a hand. A hand that goes along with it is as good as a still one:
  // its speed and its spot are then read from the Mochi, not from the picture. A talking hand does not go along.
  function follow(tr,p,t){
    const g=where(p),o={x:tr.aim.palm.x-g.x,y:tr.aim.palm.y-g.y,t},R=tr.ride?.p===p&&t-tr.ride.list.at(-1).t<.35?tr.ride:tr.ride={p,list:[]};
    R.list.push(o);while(R.list.length>2&&R.list[0].t<t-.5)R.list.shift();
    let i=R.list.length-1;while(i>0&&t-R.list[i].t<.24)i--;
    const span=t-R.list[i].t;o.speed=span>=.11?far(o,R.list[i])/span:Infinity;
    return o;
  }
  // The nearest guest is lit at once and stays lit between two neighbours. A tie never turns the light off.
  const sizeOf=h=>far(h.palm,h.tip);                                    // palm to fingertip in the picture
  const room=h=>9+.07*sizeOf(h);                                        // a hold may shake this much
  const inSpot=tr=>!!tr.spot&&far(tr.spot,tr.aim.palm)<=1.5*room(tr.h);
  // Fingers are open after three wide readings in a row, or two that lie as far apart.
  const opened=tr=>tr.wide>=3||tr.wide===2&&tr.seen-tr.wideAt>=.13;
  function target(tr,t,ok){
    // A big hand shakes by more pixels. It must not flicker between two neighbours.
    const hold=clamp(sizeOf(tr.h)/60,1,2.2);
    let best=null,score=Infinity;
    if(ok)for(const p of d.people){
      if(!wanted(p))continue;
      const g=gapTo(tr.aim,p);if(g>reachOf(p)+(p===tr.p?9:0)||hidden(p))continue;
      const rank=aimAt(tr.aim,p)-(p===tr.p?hold*(4+9*tr.fill):0)-(tr.meant?.p===p&&t<tr.meant.until?40:0);   // easy to change while coming in, steady once the ring fills
      if(rank<score){score=rank;best=p;}
    }
    if(best!==tr.p){if(tr.p)tr.left={p:tr.p,at:t};tr.p=best;tr.since=t;tr.fill*=best?inSpot(tr)?.85:.5:0;}
  }
  function resting(tr,t){
    const r=tr.rest;
    if(r&&t>r.until&&far(r,tr.h.palm)>36)tr.rest=null;
    return !!tr.rest;
  }
  function charge(tr,dt,t){
    const h=tr.h,p=tr.p,rest=resting(tr,t);
    tr.still=false;
    if(!p){tr.fill=0;tr.ride=null;tr.mind=0;return;}
    const ride=p.antic?follow(tr,p,t):tr.ride=null,drift=Math.min(tr.speed,ride?ride.speed:Infinity);
    // Only a hand that has slowed down over it is noticed. One that is still arriving would only chase it away.
    tr.mind=ride&&tr.open&&!rest&&drift<170?(tr.mind||0)+dt:Math.max(0,(tr.mind||0)-.5*dt);
    if(tr.mind>=NOTICE)tr.meant={p,until:t+2};
    // The calmer the hand, the faster it fills. A talking hand that slows down for a moment does not get there, and
    // one that drifts slowly over the crowd starts again: a hold stays in one spot. A hand close to the camera covers
    // half the crowd all the time, so it waits a little longer.
    // A palm that only hovers over the heads while the host talks fills it slowly. Fingers that reach up to one do not wait.
    const size=sizeOf(h),calm=clamp((115-drift)/60),gap=gapTo(tr.aim,p),over=where(p).y>tr.aim.palm.y+14?clamp((50-gap)/20,.35,1):1;
    if(tr.open&&!rest&&calm>0&&gap<=clamp(1.05*where(p).h,38,54)){
      const s=tr.spot,at=tr.aim.palm,by=tr.by,off=s?Math.min(far(s,at),ride&&by?.p===p?far(by,ride):Infinity)/room(h):9;tr.off=off>1?(tr.off||0)+1:0;
      if(!tr.fill||off>1.6||tr.off>1){if(s&&tr.fill)tr.fill*=.3;tr.spot={x:at.x,y:at.y};tr.by=ride&&{p,x:ride.x,y:ride.y};tr.off=0;}
      else if(!tr.off){s.x+=(at.x-s.x)*.12;s.y+=(at.y-s.y)*.12;}
      // One in the middle of an act of its own hangs where hands talk, so it takes twice as long.
      if(h.score>=.62&&!tr.off){tr.fill=Math.min(1,tr.fill+calm*over*dt/(HOLD*clamp(size/90,1,1.35)*(p.antic?2:1)));tr.still=calm>.8;}
    }else if(tr.speed<Infinity||!tr.open||rest)tr.fill=Math.max(0,tr.fill-dt/(tr.open&&!rest?.7:.3));   // speed not known yet: wait
  }
  // A slap and a hit are meant. A hand that only reaches for one Mochi is slower, and it stops on top of it. So a slap
  // has to go right through the row and out, or be quicker than any reach. Speeds are real ones, see SLAP, SWAT and HIT.
  const pace=(tr,v)=>Math.abs(v)*.195/Math.max(50,tr.size||90);
  const small=tr=>clamp((tr.size||90)/136,.62);                         // the small hand of a 3D host or a host far away
  const swat=(tr,v)=>v>900*small(tr)&&pace(tr,v)>=SWAT;
  const inRow=(h,g)=>h.palm.y>=g.y-.42*g.h&&Math.min(h.tip.y,h.reach?.y??h.tip.y)<=g.y+.45*g.h;
  // v is a speed over two steps or one long one. One short step alone is too shaky to go by (last).
  const sweepOf=(dir,v,last,until)=>({dir,v,last,until,done:new Set(),list:[],flew:false});
  function pass(tr,s,from,to){
    for(const p of d.people){
      const g=p.hit;if(!hit(p)||!d.free(p)||s.done.has(p)||!inRow(tr.h,g))continue;
      if(g.x<Math.min(from.x,to.x)-.45*g.h||g.x>Math.max(from.x,to.x)+.45*g.h||(to.x-g.x)*s.dir<.3*g.h)continue;
      s.done.add(p);s.list.push(p);
    }
  }
  // Through is through with the whole hand. Fingers that come to rest on the last one in the row were reaching for it.
  function through(h,dir){
    const rear=dir>0?Math.min(h.palm.x,h.tip.x):Math.max(h.palm.x,h.tip.x);
    return !d.people.some(p=>hit(p)&&d.free(p)&&inRow(h,p.hit)&&(p.hit.x-rear)*dir>-.3*p.hit.h);
  }
  // They fly one after the other, in the order in which the hand met them.
  function fling(s,t){
    if(!s.list.length)return;
    if(!s.flew){s.flew=true;d.struck(t,'slap');}
    const from=s.dir*Math.min(...s.list.map(p=>p.hit.x*s.dir));
    for(const p of s.list)queue.push({p,at:t+Math.min(.09,Math.abs(p.hit.x-from)/1600),vx:s.dir*clamp(s.v*.62,300,520),vy:-150-90*((p.i*7)%5)/4});
    s.list=[];
  }
  function strike(tr,t){
    const H=tr.hist,n=H.length,h=tr.h,jump=tr.jump;tr.jump=null;
    const c=H[n-1],b=H[n-2]||tr.before,a=n>2?H[n-3]:null,t2=b?c.at-b.at:0,k=small(tr);
    if(!(t2>.004)||tr.closeN>1){tr.sweep=null;return false;}
    const dx=c.x-b.x,side=dx/Math.max(.06,t2),two=a&&c.at-a.at<.3&&(b.x-a.x)*dx>.2*dx*dx;   // not from a resting reading
    const v=t2>.1?side:two?(c.x-a.x)/Math.max(.11,c.at-a.at):0;
    if(tr.sweep){
      const s=tr.sweep,now=side*s.dir;
      if(t>s.until||now<60||tr.speed<240*k)tr.sweep=null;               // it stopped or turned round: whoever it passed stays
      else{
        s.last=now;s.v=Math.max(s.v,v*s.dir);
        if(now>=300*k&&pace(tr,now)>=.55)pass(tr,s,b,c);
        // Still at speed behind the last one. A hand that slows down there wants that one.
        if(swat(tr,s.v)||pace(tr,s.v)>=SLAP&&now>=.6*s.v&&through(h,s.dir))fling(s,t);
        return s.flew;
      }
    }
    if(h.point||!d.mayHit(t))return false;
    // A camera often loses a quick hand and finds it again on the other side. The next reading there makes it certain.
    if(jump&&t-jump.t<.45&&side*jump.dir>-600&&Math.abs(c.y-b.y)<60){
      const s=sweepOf(jump.dir,jump.v,jump.v,t+.3);pass(tr,s,jump.from,b);
      if(swat(tr,jump.v)||jump.past)fling(s,t);
      if(s.flew){tr.sweep=s;return true;}
    }
    if(Math.abs(dx)>1.5*Math.abs(c.y-b.y)){
      const dir=Math.sign(dx);
      if(t2>.1&&t2<(pace(tr,v)>=SLAP?.6:.5)&&Math.abs(dx)>110&&pace(tr,v)>=.5)tr.jump={from:b,dir,v:Math.abs(v),t,past:through(h,dir)};
      if(t2<.2&&Math.abs(dx)>34*k&&(Math.abs(v)>600*k&&pace(tr,v)>=SLAP||Math.abs(side)>800*k&&pace(tr,side)>=1.2)){
        const s=tr.sweep=sweepOf(dir,Math.abs(v),Math.abs(side),t+.6);pass(tr,s,two?a:b,c);
        if(swat(tr,s.v)||pace(tr,s.v)>=SLAP&&through(h,dir))fling(s,t);
        return s.flew;           // else the first guest may be one reading further on
      }
    }
    if(!a)return false;
    const t1=b.at-a.at,T=c.at-a.at;
    if(!(t1>.004&&T<.52&&T>.055))return false;
    const wide=c.x-a.x,dy=c.y-a.y,vy=dy/T;
    // With missed readings a whole blow can lie between two of them. A third one in the same place makes it certain.
    const down=(b.y-a.y)/t1,blow=b.y-a.y>70*k&&down>330*k&&pace(tr,down)>=HIT&&c.y-b.y>-40;
    if(!h.point&&(blow||vy>330*k&&dy>40*k&&b.y-a.y>.2*dy&&c.y-b.y>.2*dy)&&Math.abs(wide)<.6*dy){
      // How quick: the last steps, and the whole way down. A hand that is only set down starts slowly.
      let i=n-1;while(i>0&&H[i].y-H[i-1].y>5&&c.at-H[i-1].at<.6)i--;
      if(!blow&&pace(tr,(vy+(c.y-H[i].y)/Math.max(.05,c.at-H[i].at))/2)<HIT)return false;
      // Everyone under the hand, as wide as it really is. It came from above them; a quick fist may already be past.
      const half=.2*tr.size,mid=(h.palm.x+h.tip.x)/2,flat=d.people.filter(p=>{
        const g=p.hit;if(!hit(p)||!d.free(p))return false;const r=Math.max(30,.64*g.h),e=.4*g.h;
        return g.x>=Math.min(mid-r,h.palm.x-half,h.tip.x-e)&&g.x<=Math.max(mid+r,h.palm.x+half,h.tip.x+e)&&h.palm.y+22>=g.y-.45*g.h&&a.y+14<=g.y-.10*g.h;
      });
      if(flat.length){d.press(flat,t);return true;}
    }
    return false;
  }
  function pair(list,t){
    const free=tracks.slice(),out=[];
    const pairs=[],alone=list.length===1&&free.length===1&&!free[0].q; // one empty hand, seen before: it may have been quick
    for(const h of list)for(const tr of free){
      const away=far(h.palm,tr.h.palm)+(h.id!=null&&h.id!==tr.id?400:h.side&&h.side!==tr.side?40:0);
      if(away<=78+(alone&&h.side===tr.side?1900:720)*Math.min(.62,Math.max(0,t-tr.seen)))pairs.push({away,h,tr});
    }
    pairs.sort((a,b)=>a.away-b.away);
    const used=new Set();
    for(const {h,tr} of pairs)if(!used.has(h)&&!used.has(tr)){used.add(h);used.add(tr);out.push([tr,h]);}
    for(const h of list)if(!used.has(h)&&tracks.length<3){const tr=begin(h);tracks.push(tr);out.push([tr,h]);}
    return out;
  }
  // One tracker exposure. Returns true when this hand is busy with a Mochi, so no spell reads the same movement.
  function see(list,t){
    track(t);
    tracks=tracks.filter(tr=>t-tr.seen<(tr.q?LONG+.1:.8));
    const ok=d.mayPick(t),q=d.carry();let busy=false,claim=null;
    for(const tr of tracks){
      // The guest left the room, or the grip ended for another reason. This hand must open again before it takes anyone.
      if(tr.q&&tr.q!==q||tr.p&&!d.people.includes(tr.p)){if(tr.q)rest(tr,t);tr.p=null;tr.fill=0;tr.openN=tr.closeN=0;tr.openAt=-Infinity;}
    }
    // A fist or a drawing finger that works on a spell keeps it. The other hand may still pinch a Mochi.
    const casting=list.length>1&&d.casting?.()===true;
    for(const [tr,h] of pair(list,t)){
      if(!(h.sample>tr.sample))continue;
      const dt=advance(tr,h,t);
      if(q){if(tr.q!==q){tr.p=null;tr.fill=0;}continue;}
      if(strike(tr,t)){tr.fill=0;tr.p=null;tr.closeN=0;busy=true;continue;}
      target(tr,t,ok);
      if(casting&&list.some(o=>o!==h&&(o.fist||o.point))){tr.fill=0;tr.still=false;}else charge(tr,dt,t);
      if(!tr.p)continue;
      const asked=t-tr.openAt<1.6&&!tr.rest;
      const pinch=tr.closeN>=2&&asked&&tr.speed<420&&Math.min(far(h.pin,where(tr.p)),far(h.tip,where(tr.p)))<=reachOf(tr.p);
      const kind=pinch?'pinch':tr.fill>=1?'palm':'';
      if(kind&&ready(tr.p)&&(!claim||kind==='pinch'))claim={tr,p:tr.p,kind};
      if(tr.fill>.3||tr.closeN&&asked)busy=true;
    }
    if(claim){
      const {tr,p,kind}=claim,h=tr.h,at={x:p.hit.x,y:p.hit.feet??p.seat.y,h:p.seat.h,at:t};
      d.take(p,h,kind==='pinch'?h.pin:h.palm,t,kind);
      const now=d.carry();
      if(now){now.byHand=true;done=at;shown=null;for(const o of tracks){o.q=null;o.fill=0;o.p=null;}tr.q=now;tr.closeN=0;}
      busy=true;
    }
    return busy;
  }
  function holder(q,t){
    let tr=tracks.find(v=>v.q===q);
    if(tr&&tr.seen>=t-.001)return tr;
    // The same hand can come back with another number, or as the other side after it turned.
    let best=null,score=110+520*Math.min(.6,Math.max(0,t-q.seen));
    for(const v of tracks)if(v.seen>=t-.001&&(!v.q||v.q===q)){
      const w=Math.min(far(v.h.palm,q.tip),far(v.h.pin,q.tip))+(v.side&&q.side&&v.side!==q.side?25:0);
      if(w<score){score=w;best=v;}
    }
    if(best){if(tr)tr.q=null;best.q=q;return best;}
    return tr||null;
  }
  // Fingers that open swing the thumb away, and the middle between the two tips goes with it. On a big hand the Mochi
  // slid off its place just as the host let go. From the first gap on it stays with the index finger.
  function steady(q,pt,t){
    const tr=tracks.find(v=>v.q===q);
    return tr?.grip&&tr.h.gap>=.36&&t-tr.seen<.2?{x:tr.h.tip.x+tr.grip.x,y:tr.h.tip.y+tr.grip.y}:pt;
  }
  // The strict grip reader lost this hand but its points are still there. Move the Mochi with them.
  function carryOn(q,t){
    const tr=holder(q,t);
    if(!tr||tr.seen<t-.001||tr.h.sample<=q.sample)return null;
    if(q.p.action?.kind==='pinch'&&opened(tr))return {tr,open:true};
    return {tr,pt:q.p.action?.kind==='pinch'?steady(q,tr.h.pin,t):tr.h.palm};
  }
  function adopt(q,list,t,where){
    const tr=holder(q,t);if(!tr||tr.seen<t-.001)return null;
    let best=null,score=48;
    for(const h of list){const w=where(h);if(!w)continue;const z=far(w,tr.h.palm);if(z<score){score=z;best=h;}}
    return best;
  }
  // What a held Mochi is being brought to: the mouth, a shoulder, the head, or a throw.
  function bring(q,t){
    const tr=holder(q,t);
    if(!tr||tr.seen<t-.001||tr.lastBring===tr.sample||t<q.landed)return;
    const dt=Math.min(.16,Math.max(0,t-(tr.broughtAt??t)));tr.lastBring=tr.sample;tr.broughtAt=t;
    // Open fingers let go, also when the strict reader missed the moment.
    if(q.p.action.kind==='pinch'&&opened(tr)&&t-q.since>(q.wasPalm?.5:.3)){d.loosen(q,t);return;}
    const p=q.p,a=p.action,h=p.seat.h,body={x:a.x,y:a.y-(a.kind==='palm'?.5:.55)*h};
    const m=d.mouth(t);
    if(m&&t-q.since>.26){
      const z=Math.min(far(body,m),far(q.tip,m),a.kind==='palm'?far(tr.h.tip,m)+4:Infinity),near=clamp(.55*m.unit+.30*h,30,54);
      if(z<=near&&tr.speed<300&&Math.hypot(tr.vx,tr.vy)<330){
        if(m.hidden){
          q.dark=(q.dark||0)+dt;
          if(tr.speed<170&&q.dark>=(m.open>=.22?.6:1.05)){d.eat(p,m,t);return;}
        }else if(m.live){
          q.dark=0;
          if(m.open>=.32){
            if(m.sample!==q.munch?.sample)q.munch={n:(q.munch?.n||0)+1,sample:m.sample,at:q.munch?.at??t};
            if(q.munch.n>=2&&t-q.munch.at>=.05){d.eat(p,m,t);return;}
          }else if(m.open<.2)q.munch=null;
        }
      }else{q.munch=null;if(z>near+14)q.dark=0;}
      if(z<=near+8){q.nest=0;return;}
    }
    q.finger=a.kind==='palm'?tr.h.tip:null;       // on a palm the fingertip may point at the seat as well
    const slot=d.slot(q,t),z=slot?d.slotGap(q,slot):Infinity;
    // Only a flat palm sets one down by resting there. Pinched fingers have to open first. The ring fills with it and
    // empties again when the hand moves on: turning round beside a shoulder is not letting go.
    if(a.kind==='palm'&&z<1.5&&tr.speed<(q.nest?90:70)&&t-q.since>.35){
      q.nest=(q.nestAt===slot.shoulder?q.nest||0:0)+dt/REST;q.nestAt=slot.shoulder;
      if(q.nest>=1){rest(tr,t);d.sit(p,slot,t);return;}
    }else q.nest=z>2?0:Math.max(0,(q.nest||0)-1.5*dt);
    const v=tr.peak;
    if(a.kind==='palm'&&v&&v.v>900&&v.way>84&&v.vy<260&&t-v.at<.3&&t-v.at>.04&&t-q.since>.4&&
        Math.hypot(tr.vx,tr.vy)<.55*v.v&&z>2){rest(tr,t);d.toss(p,v,t);}
  }
  // The time between the quickest moment and the opening fingers decides, not when the opening was seen for sure.
  const flick=(q,t)=>{const tr=tracks.find(v=>v.q===q),v=tr?.peak,open=tr?.wide?tr.wideAt:t;return v&&v.v>430&&v.way>40&&open-v.at<(v.v>700?.6:.34)&&t-v.at<.9&&t-q.since>.2?v:null;};
  // How long a held Mochi waits for a hand the camera lost. Nearly still and well inside the picture, the hand is still
  // there: a flat palm seen from its edge gives the camera nothing to read. On its way out, or beside a seat: shorter.
  function patience(q,t){
    const tr=tracks.find(v=>v.q===q),s=d.slot(q,t);if(!tr||tr.h.part||s&&d.slotGap(q,s)<1.75)return KEEP;
    const x=tr.h.palm.x+.25*tr.vx,y=tr.h.palm.y+.25*tr.vy,v=Math.hypot(tr.vx,tr.vy);
    return x<16||x>344||y<10||y>612?KEEP:v<220?LONG:1.4;
  }
  // The hand flew out of the picture at full speed with its Mochi: that is a throw. Carrying one past the edge, a short
  // loss inside the picture, or a hand that simply drops out at the bottom is not.
  function left(q,t){
    const tr=tracks.find(v=>v.q===q),v=tr?.peak,away=tr?t-tr.seen:0;
    if(!v||away<.36||away>.7||v.v<800||v.way<84||Math.hypot(tr.vx,tr.vy)<800||t-q.since<.3||v.vy>60+.5*Math.abs(v.vx))return false;
    const x=tr.h.palm.x+.08*v.vx,y=tr.h.palm.y+.08*v.vy;
    if(!tr.h.part&&x>10&&x<350&&y>10)return false;
    rest(tr,t);d.toss(q.p,v,t);return true;
  }
  function rest(tr,t){tr.rest={x:tr.h.palm.x,y:tr.h.palm.y,until:t+.5};tr.q=null;tr.fill=0;tr.closeN=0;tr.peak=null;}
  function freed(q,t){const tr=tracks.find(v=>v.q===q);if(tr)rest(tr,t);}
  // Lost at full speed and not seen again: by now that hand is out of the picture. It went through everyone on its way.
  function gone(tr,t){
    const lost=t-tr.seen,j=tr.sweep?null:tr.jump,s=tr.sweep||sweepOf(j.dir,j.v,j.v,0);if(s.flew||lost<.1)return;
    const v=pace(tr,s.v||.8*s.last),out=T=>{const x=tr.h.palm.x+s.dir*s.last*T;return x<6||x>354;};
    if(d.mayHit(t)&&(v>=1&&(out(.16)||lost>.22&&out(lost+.06))||lost>.3&&(j?j.past&&v>=.6:v>=SLAP)&&out(.2))){
      if(j)pass(tr,s,j.from,tr.h.palm);
      pass(tr,s,tr.h.palm,{x:180+400*s.dir});s.v=s.v||s.last;
      fling(s,t);tr.jump=null;
    }else if(lost>.45)tr.sweep=tr.jump=null;
  }
  // Slaps land as the hand passes, not all in one frame.
  function tick(t){
    if(tracks.length)track(t);
    for(const tr of tracks)if(tr.sweep||tr.jump)gone(tr,t);
    if(!queue.length)return;
    const due=queue.filter(e=>t>=e.at);queue=queue.filter(e=>t<e.at&&t-e.at<.2);
    for(const e of due)if(d.free(e.p))d.slap(e.p,t,e.vx,e.vy);
  }
  // What the picture shows: which Mochi, how lit, how far the timer is.
  function light(t,dt=.016){
    let tr=null;
    if(!d.carry()&&d.mayPick(t))for(const v of tracks)if(v.p&&wanted(v.p)&&t-v.seen<.45&&!v.rest&&(!tr||v.fill>tr.fill))tr=v;
    if(tr){
      if(shown?.p!==tr.p)shown={p:tr.p,amount:shown?.p?.35*shown.amount:0,hold:0};
      const goal=clamp(tr.fill+(tr.still?Math.min(.13,(t-tr.seen)/HOLD):0));
      shown.hold+=(goal-shown.hold)*(1-Math.exp(-dt/.045));shown.pinch=tr.closeN>0;shown.near=true;
      shown.amount=Math.min(1,shown.amount+dt/.10);
    }else if(shown){shown.near=false;shown.amount-=dt/.16;shown.hold*=Math.exp(-dt/.08);if(shown.amount<=0)shown=null;}
    if(done&&t-done.at>.34)done=null;
    return shown?Object.assign(shown,{done}):done?{p:null,amount:0,hold:0,done}:null;
  }
  const state=t=>{const tr=tracks.find(v=>v.p&&t-v.seen<.3&&!v.rest);return tr?{fill:tr.fill}:null;};
  const seen=t=>tracks.some(v=>t-v.seen<.3);
  // The Mochi a hand is over, through a short dropout, and the one it left just now: it may come back. A crowd that
  // moves about by itself leaves both where they are.
  const near=(p,t)=>tracks.some(v=>v.p===p&&t-v.seen<.62||v.left?.p===p&&t-v.left.at<.4);
  // An open hand that has stayed with this one for a moment. It notices, stops what it does and can be taken.
  const caught=(p,t)=>tracks.some(v=>v.p===p&&!v.rest&&t-v.seen<.2&&(v.mind>=NOTICE||v.meant?.p===p&&t<v.meant.until&&v.open));
  return {see,holder,steady,carryOn,adopt,bring,flick,left,patience,freed,tick,light,state,seen,near,caught,
    reset(){tracks=[];queue=[];shown=done=null;},settle(){for(const tr of tracks){tr.fill=0;tr.p=null;tr.closeN=0;}}};
}
root.RVMochiTouch={create,fromRaw,HOLD,KEEP};
})(globalThis);
