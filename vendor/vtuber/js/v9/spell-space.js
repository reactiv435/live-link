// Space, a spell played in steps. A pinch opens a small universe. It is held
// and moved. The other hand throws a spark in and it goes off as a big bang.
// Stars rain down and hands push them. Thrown upward, it explodes.
// Motion only: no canvas, camera, sound, storage or network. RVSpellCast gives
// it fresh hands in 360 x 640 stage points, RVSpellPlay paints what it returns.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellSpace=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const {min,max,hypot,exp,sin,cos,abs,PI}=Math,real=Number.isFinite;
  const clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,k)=>a+(b-a)*k;
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}
  const R0=43,R1=60,STARS=190,TOP=128;
  function create(){
    let at=null,serial=0,orb=null,comet=null,bang=null,burst=null,stars=[],hands=[],rain=0;
    const size=()=>orb?mix(R0,R1,orb.rich)*orb.open:R0;
    // Hands are followed by where they are, not by their label. Two hands that
    // cross often swap labels for a moment.
    function follow(t,list){
      const left=hands.filter(h=>t-h.seen<.75),next=[];
      const pairs=[];
      list.forEach((p,i)=>left.forEach(h=>{const d=hypot(p.palm.x-h.x,p.palm.y-h.y)+(p.id===h.id?0:30);if(d<190)pairs.push([d,i,h]);}));
      pairs.sort((a,b)=>a[0]-b[0]);const took=new Map(),used=new Set();
      for(const [,i,h] of pairs)if(!took.has(i)&&!used.has(h)){took.set(i,h);used.add(h);}
      list.forEach((p,i)=>{
        const h=took.get(i)||{px:p.palm.x,py:p.palm.y,log:[],pinch:false,shut:0,wide:0,ready:false,vx:0,vy:0,up:0,made:t};
        const pin=p.pin&&real(p.pin.x)&&real(p.pin.y)?p.pin:p.tip;
        Object.assign(h,{id:p.id,x:p.palm.x,y:p.palm.y,pin:{x:pin.x,y:pin.y},open:p.open,seen:t});
        h.log.push({t,x:h.x,y:h.y,arm:Array.isArray(p.arm)&&real(p.arm[0])&&real(p.arm[1])?p.arm:null});while(h.log.length>2&&t-h.log[0].t>.36)h.log.shift();
        // Speed over about a fifth of a second, so one jumpy reading is not a throw.
        const near=h.log.find(q=>t-q.t<=.22)||h.log[0],dt=t-near.t;
        h.vx=dt>.03?(h.x-near.x)/dt:0;h.vy=dt>.03?(h.y-near.y)/dt:0;
        h.up=0;for(let a=0;a<h.log.length;a++)for(let b=a+1;b<h.log.length;b++){const q=h.log[b].t-h.log[a].t;if(q>.08)h.up=max(h.up,(h.log[a].y-h.log[b].y)/q);}
        // A throw is quick for its size and goes up more than sideways. A
        // hero's drawn arm is short, so the distance alone says little.
        const low=h.log.reduce((m,q)=>q.y>m.y?q:m),rise=low.y-h.y;
        h.lift=rise>30&&h.up>140&&rise>1.1*abs(low.x-h.x)?rise:0;
        // On a hero the tracker also gives the performer's own wrist, in
        // shoulder widths. That is the throw. The drawn arm only follows it.
        const arms=h.log.filter(q=>q.arm);
        if(arms.length>1){
          const end=arms.at(-1),from=arms.reduce((m,q)=>q.arm[1]<m.arm[1]?q:m);let fast=0;
          for(let a=0;a<arms.length;a++)for(let b=a+1;b<arms.length;b++){const q=arms[b].t-arms[a].t;if(q>.08)fast=max(fast,(arms[b].arm[1]-arms[a].arm[1])/q);}
          const up=end.arm[1]-from.arm[1];
          if(up>.32&&fast>1.15&&up>1.1*abs(end.arm[0]-from.arm[0]))h.lift=max(h.lift,up*110);
          else if(up<.12)h.lift=0;
        }
        // The first pinch counts at once. Letting go needs two readings, or a third of a second.
        if(p.pinch){h.wide=0;h.loose=null;h.shut++;h.pinch=true;}
        else{h.shut=0;h.loose??=t;h.wide=p.open?h.wide+1:h.wide;if(h.pinch&&(h.wide>1||t-h.loose>.34&&!p.fist)){h.pinch=false;h.dropped=t;}}
        next.push(h);
      });
      hands=[...next,...left.filter(h=>!used.has(h))];
    }
    function launch(t,h){
      orb.by=null;orb.fly=t;orb.vx=clamp((h?.vx||0)*.4,-170,170);orb.vy=-clamp(max(h?.up||400,(h?.lift||0)*5),430,760);comet=null;
    }
    function step(t,list){
      advance(t);follow(t,list);
      const live=hands.filter(h=>h.seen===t);
      if(orb&&!orb.fly){
        const h=orb.by;
        if(h&&h.seen===t){
          const travel=h.log.length?h.log[0].y-h.y:0;
          if(!h.pinch){
            // Judge the throw by its fastest part: the open hand is seen late.
            if(h.lift&&t-orb.born>.45)launch(t,h);else{orb.by=null;orb.freed=t;orb.vx=clamp(h.vx*.35,-120,120);orb.vy=clamp(h.vy*.3,-90,90);}
          }else if(h.up>560&&travel>95&&t-orb.born>.7)launch(t,h);
        }
        if(!orb.by&&!orb.fly){
          // Any new pinch takes it. It comes to the hand from wherever it is.
          const p=live.filter(q=>q.pinch&&q!==orb.last).sort((a,b)=>hypot(a.x-orb.x,a.y-orb.y)-hypot(b.x-orb.x,b.y-orb.y))[0];
          if(p){orb.by=p;orb.last=p;}
          for(const q of live)if(!q.pinch&&q===orb.last)orb.last=null;
        }
      }
      if(!orb&&!(burst&&t-burst.at<1.1)){
        const h=live.find(q=>q.pinch);
        if(h)orb={x:h.pin.x,y:h.pin.y-6,vx:0,vy:0,born:t,open:0,rich:0,spin:hash(++serial)*6,by:h,last:h,seed:serial*37+11,bangAt:-9};
      }
      if(orb&&!orb.fly&&!comet&&t-orb.born>.75&&t-orb.bangAt>2.4)for(const h of live){
        if(h===orb.by||h.pinch)continue;
        const dx=orb.x-h.x,dy=orb.y-h.y,d=hypot(dx,dy)||1,r=size();
        // It has to come from outside, so two close hands do not set it off.
        if(d>r+48)h.ready=true;
        const from=h.log[0],travel=((h.x-from.x)*dx+(h.y-from.y)*dy)/d,speed=(h.vx*dx+h.vy*dy)/d,side=abs(h.vx*dy-h.vy*dx)/d;
        if(h.ready&&(speed>205&&travel>44&&speed>side*1.1||d<r+16)){
          h.ready=false;comet={x:h.x,y:h.y,vx:h.vx,vy:h.vy,at:t,trail:[],seed:++serial};break;
        }
      }
    }
    function explode(t){
      bang={x:orb.x,y:orb.y,at:t,seed:++serial};orb.bangAt=t;orb.full=true;comet=null;rain=0;
      for(let i=0;i<120;i++){
        const a=hash(serial*131+i)*2*PI,v=70+350*Math.sqrt(hash(serial*17+i*3));
        star(orb.x+cos(a)*18,orb.y+sin(a)*18,cos(a)*v,sin(a)*v-70,i+serial*200);
      }
    }
    function finale(t){
      burst={x:orb.x,y:orb.y,at:t,seed:++serial,rich:orb.rich,k:clamp(.45+.05*(orb.hits||0),0,1)};
      for(const s of stars){const dx=s.x-orb.x,dy=s.y-orb.y,d=hypot(dx,dy)||1,k=max(0,1-d/330)*300;s.vx+=dx/d*k;s.vy+=dy/d*k;}
      for(let i=0;i<70;i++){const a=hash(serial*71+i)*2*PI,v=60+300*hash(serial*19+i*5);star(orb.x,orb.y,cos(a)*v,sin(a)*v-40,i+serial*300);}
      orb=null;comet=null;
    }
    function star(x,y,vx,vy,seed){
      if(stars.length>=STARS)stars.shift();
      stars.push({x,y,vx,vy,seed,kind:hash(seed)<.42?0:hash(seed+1)<.62?1:2,size:3.1+5.6*Math.pow(hash(seed+2),2.2),rot:hash(seed+3)*6.28,turn:(hash(seed+4)-.5)*5,age:0,life:7+6*hash(seed+5)});
    }
    function advance(t){
      if(at===null){at=t;return;}
      let gap=t-at;if(!(gap>0))return;
      if(gap>1.2){at=t-1.2;gap=1.2;}
      while(at<t-1e-9){const dt=min(1/60,t-at);at+=dt;move(at,dt);}
    }
    function move(t,dt){
      for(const h of hands){
        // Smooth and lead a little, so a hand seen 15 times a second glides.
        const lead=min(.075,t-h.seen),k=1-exp(-19*dt);
        h.px+=(h.x+h.vx*lead-h.px)*k;h.py+=(h.y+h.vy*lead-h.py)*k;
      }
      if(orb){
        const age=t-orb.born;orb.open=1-exp(-age*4.6)*cos(age*8.5);
        orb.rich+=((orb.full?1:0)-orb.rich)*(1-exp(-2.2*dt));orb.spin+=dt*(.55+.5*orb.rich+min(1.4,hypot(orb.vx,orb.vy)/260));
        const h=orb.by;
        if(orb.fly){
          orb.vy+=(orb.vy<-150?430:0)*dt;orb.x=clamp(orb.x+orb.vx*dt,54,306);orb.y+=orb.vy*dt;
          if(orb.y<=TOP||t-orb.fly>.62)finale(t);
        }else if(h){
          const quiet=t-h.seen;
          if(quiet>.2&&quiet<.7&&h.lift>38&&h.y<400&&t-orb.born>.7)launch(t,h);
          else if(quiet>.7){orb.by=orb.last=null;orb.freed=t;}
          else{
            const lead=min(.075,quiet),tx=clamp(h.pin.x+h.vx*lead,20,340),ty=clamp(h.pin.y+h.vy*lead-size()*.42,34,606),w=15;
            orb.vx+=((tx-orb.x)*w*w-2*w*orb.vx)*dt;orb.vy+=((ty-orb.y)*w*w-2*w*orb.vy)*dt;
            orb.x+=orb.vx*dt;orb.y+=orb.vy*dt;
          }
        }else{
          // Weightless: it keeps a little of the push and bobs in place.
          const k=exp(-1.6*dt);orb.vx=orb.vx*k+sin(t*.7+orb.seed)*5*dt;orb.vy=orb.vy*k+cos(t*1.1)*13*dt;
          const m=size()+8;orb.vx+=(max(0,m-orb.x)-max(0,orb.x-360+m))*9*dt;orb.vy+=(max(0,120-orb.y)-max(0,orb.y-520))*9*dt;
          // An open palm under it makes it a ball: it drops and bounces off the
          // hand, higher when the hand comes up to meet it. It never bursts here.
          const r=size(),palm=t-(orb.freed??t)>.45?hands.find(q=>q.open&&!q.pinch&&t-q.seen<.25&&abs(q.px-orb.x)<r+34&&q.py>orb.y-6):null;
          if(palm||orb.play>0){
            if(palm)orb.play=.9;else orb.play-=dt;
            orb.vy+=560*dt;if(palm)orb.vx+=(palm.px-orb.x)*7*dt;
            const top=palm?palm.py-r-10:Infinity;
            if(orb.y>top&&orb.vy>-40){
              const lift=clamp(-palm.vy,0,420);orb.y=Math.max(top,orb.y-420*dt);
              if(orb.y<=top+14){orb.vy=-clamp(170+.35*abs(orb.vy)+.6*lift,190,470);orb.hits=(orb.hits||0)+1;orb.hitAt=t;}
            }
            if(orb.y<r+26&&orb.vy<0)orb.vy*=-.4;
          }
          orb.x+=orb.vx*dt;orb.y+=orb.vy*dt;
        }
      }
      if(comet&&orb&&!orb.fly){
        const dx=orb.x-comet.x,dy=orb.y-comet.y,d=hypot(dx,dy)||1,v=clamp(330+900*(t-comet.at),330,980),k=1-exp(-(9+30*(t-comet.at))*dt);
        comet.vx+=(dx/d*v-comet.vx)*k;comet.vy+=(dy/d*v-comet.vy)*k;comet.x+=comet.vx*dt;comet.y+=comet.vy*dt;
        comet.trail.push(comet.x,comet.y);if(comet.trail.length>44)comet.trail.splice(0,2);
        if(d<size()*.55||d<v*dt||t-comet.at>1.1)explode(t);
      }else comet=null;
      if(bang&&t-bang.at>2.6)bang=null;
      if(burst&&t-burst.at>3.4)burst=null;
      if(orb?.full&&!orb.fly&&t-orb.bangAt>.8){
        rain+=dt*(t-orb.bangAt<9?17:9);
        while(rain>1){rain--;const s=++serial;star(12+336*hash(s*7),-14,(hash(s+5)-.5)*34,46+50*hash(s+9),s*3);}
      }
      const near=hands.filter(h=>t-h.seen<.3&&h!==orb?.by);
      for(const s of stars){
        s.age+=dt;s.rot+=s.turn*dt;
        const drag=exp(-(s.age<.9?2.1:.75)*dt);
        s.vx=s.vx*drag+sin(t*1.3+s.seed)*9*dt;s.vy=s.vy*drag+(88+7*s.size)*dt;
        for(const h of near){
          const dx=s.x-h.px,dy=s.y-h.py,d=hypot(dx,dy)||1;
          if(d<62){
            const k=1-d/62,push=1500*k*dt;
            s.vx+=dx/d*push+(h.vx-s.vx)*k*7*dt;s.vy+=dy/d*push+(h.vy-s.vy)*k*5*dt;
            if(d<26){s.x+=dx/d*(26-d);s.y+=dy/d*(26-d);}
            s.lit=1;
          }
        }
        if(s.lit)s.lit=max(0,s.lit-dt*1.6);
        const v=hypot(s.vx,s.vy);if(v>620){s.vx*=620/v;s.vy*=620/v;}
        s.x+=s.vx*dt;s.y+=s.vy*dt;
      }
      stars=stars.filter(s=>s.age<s.life&&s.y<662&&s.x>-30&&s.x<390);
    }
    // Tracking stopped for a reason of its own. A pinch that has only just
    // opened something was meant for a Mochi, so that universe never was.
    function pause(t){
      if(real(t))advance(t);
      if(orb&&!orb.full&&orb.by&&orb.by.pinch&&t-orb.born<.55)orb=null;
      if(orb&&!orb.fly){orb.by=orb.last=null;orb.freed=t;}
      hands=[];comet=null;
    }
    function hint(t){
      if(burst&&!orb)return {step:t-burst.at<2.2?'burst':'pinch'};
      if(!orb)return {step:'pinch'};
      if(orb.fly)return {step:'burst'};
      if(!orb.by)return {step:'catch'};
      if(!orb.full)return {step:t-orb.born<1.3?'move':'throw'};
      return {step:t-orb.bangAt<4.5?'stars':'up'};
    }
    function picture(t){
      advance(t);
      const r=size(),h=orb&&!orb.fly?hands.find(q=>q!==orb.by&&t-q.seen<.3&&!q.pinch&&q.ready&&t-orb.bangAt>2.4):null;
      return {t,
        orb:orb?{x:orb.x,y:orb.y,r,age:t-orb.born,open:orb.open,rich:orb.rich,spin:orb.spin,vx:orb.vx,vy:orb.vy,held:!!orb.by,fly:!!orb.fly,seed:orb.seed,hits:orb.hits||0,hitAge:orb.hitAt?t-orb.hitAt:9}:null,
        // The spark waiting in the other hand. It is the cue for the throw.
        spark:h&&!comet?{x:h.px,y:h.py-8,k:clamp((t-orb.born-.9)/.6,0,1),d:hypot(h.px-orb.x,h.py-orb.y)}:null,
        comet:comet?{x:comet.x,y:comet.y,vx:comet.vx,vy:comet.vy,age:t-comet.at,trail:comet.trail,seed:comet.seed}:null,
        bang:bang?{x:bang.x,y:bang.y,age:t-bang.at,seed:bang.seed}:null,
        burst:burst?{x:burst.x,y:burst.y,age:t-burst.at,seed:burst.seed,rich:burst.rich,k:burst.k}:null,stars};
    }
    return {step,pause,picture,hint};
  }
  return Object.freeze({create});
});
