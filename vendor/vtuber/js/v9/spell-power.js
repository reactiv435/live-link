// The supercharge. It stands in front of the spell engine (spell-cast.js) and
// gives every spell the same clear hand rules, without its own camera or loop:
//   hold    a fist, an open hand, a raised finger or both hands together
//           gather power for as long as they are held, through three layers
//   release open the fist or the finger, push a palm forward, throw, aim the
//           finger to the side, or fling both hands apart. The longer it was
//           held, the bigger the explosion
//   clap    one clap ends the Orbs
// It also tells the Mochis about every blast, explosion and falling piece.
// Reads fresh hands only. No pixels, sound, storage, network or gift listener.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else if(root.RVHandSpells)root.RVHandSpells=api.create({engine:root.RVHandSpells,clock:()=>root.performance.now()/1000,
    wake:()=>root.RVStage?.redraw?.(),hit:o=>root.RVMochiLive?.magicHit?.(o),drop:(b,i,age)=>root.RVSpellGL?.drop?.(b,i,age)});
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const {hypot,min,max,abs}=Math,ok=Number.isFinite,unit=x=>x>0?x<1?x:1:0,dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
  const POWERS=new Set(['fire','lightning','void','star','mech']);
  // Seconds to a full charge, and where each layer begins (part of the whole).
  const FULL=4.2,LAYERS=Object.freeze([.10,.38,.72]),SUPER=.30,LIFE=1.6,RAIN=2.4,lasts=s=>s.element==='fire'||s.element==='lightning'?RAIN:LIFE;   // fire and sparks rain down a little longer
  // How long a hand may drop out, and the time between two shots.
  const KEEP=.85,AGAIN=.5,NEAR=95,ENDING=.95;
  const layer=k=>k>=LAYERS[2]?3:k>=LAYERS[1]?2:k>=LAYERS[0]?1:0;
  const pose=h=>h.pinch?'pinch':h.fist?'fist':h.point?'point':h.open?'open':'';
  // The picture is 360 x 640. A wrist outside it would make the hand invalid.
  const inside=(x,y)=>x>=1&&x<=359&&y>=1&&y<=639;
  function create({engine,clock=()=>0,wake=()=>{},hit=()=>0,drop=()=>null}){
    let hands=[],pair=null,gaps=[],last=-Infinity,seen=-Infinity,from='',settings=null,firedAt=-Infinity,supers=[],closing=null,drawn=null,serial=0;
    // What was already told to the Mochis, by shot.
    let told=new Map(),toy={bang:0,burst:0,stars:new Set(),at:-Infinity};
    function clear(){hands=[];pair=null;gaps=[];}
    function follow(t,list){
      const free=hands.filter(h=>t-h.at<=KEEP),next=[];
      for(const p of list){
        let i=free.findIndex(h=>h.id===p.id);
        if(i<0){let d=NEAR;free.forEach((h,j)=>{const q=dist(h,p.palm);if(q<d&&!list.some(z=>z.id===h.id)){d=q;i=j;}});}
        const h=i<0?{x:p.palm.x,y:p.palm.y,px:p.palm.x,py:p.palm.y,hold:0,rate:0,at:t,log:[],raised:0,other:0,side:0}:free.splice(i,1)[0];
        const kind=pose(p),dt=min(.2,max(0,t-h.at)),sz=p.size>0?p.size:0;
        h.log=h.log.filter(q=>t-q.t<.5);h.log.push({t,x:p.palm.x,y:p.palm.y,size:sz});
        const was=h.log.find(q=>t-q.t<=.24),far=was&&t-was.t>.03?dist(was,p.palm)/(t-was.t):0;
        h.id=p.id;h.x=p.palm.x;h.y=p.palm.y;h.at=t;
        // A hand that waves about gathers nothing, and loses nothing.
        h.rate=kind&&kind!=='pinch'&&far<165?1:0;
        if(kind==='pinch'){h.nip??=t;if(t-h.nip>=.25)h.hold=h.raised=0;}else h.nip=null;
        h.hold=min(FULL,h.hold+dt*h.rate*(pair?1.35:1));
        const fx=p.tip.x-p.palm.x,fy=p.tip.y-p.palm.y,fl=hypot(fx,fy)||1;
        if(kind==='point'){h.raised+=dt;h.other=0;h.dir=[fx/fl,fy/fl];h.side=abs(fx)>1.15*abs(fy)&&fl>12?h.side+1:0;}
        else{h.side=0;h.other=kind==='open'?h.other+1:0;if(kind==='fist')h.raised=0;}
        h.kind=kind;next.push(h);
      }
      hands=[...next,...free];return next;
    }
    // Both hands together. Pressed palms often read as one hand, so a hand that
    // is lost while they touch does not end it.
    function together(t,now){
      if(now.length===2){
        const d=dist(now[0],now[1]);gaps=gaps.filter(q=>t-q.t<.55);gaps.push({t,d,open:now.every(h=>h.kind==='open'||h.kind==='')});
        if(d<(pair?NEAR+20:NEAR)&&now.every(h=>h.kind!=='pinch'))pair={at:t,x:(now[0].x+now[1].x)/2,y:(now[0].y+now[1].y)/2,ids:now.map(h=>h.id),px:pair?.px??(now[0].x+now[1].x)/2,py:pair?.py??(now[0].y+now[1].y)/2};
        else if(pair&&t-pair.at>.5)pair=null;
      }else if(pair){if(now[0]&&dist(now[0],pair)<NEAR){pair.at=t;pair.x=now[0].x;pair.y=now[0].y;}else if(t-pair.at>KEEP)pair=null;}
      if(pair){const own=hands.filter(h=>pair.ids.includes(h.id)||dist(h,pair)<NEAR),most=max(0,...own.map(h=>h.hold));for(const h of own)h.hold=most;}
    }
    // Two open hands that were apart meet fast.
    function clapped(t,now){
      if(gaps.length<2)return false;const end=gaps.at(-1);if(t-end.t>.2)return false;
      const start=gaps.filter(q=>end.t-q.t<=.36).reduce((a,q)=>q.d>a.d?q:a,end),dt=end.t-start.t,drop=start.d-end.d;
      if(!(dt>.03&&start.open&&drop/dt>=360))return false;
      return now.length===2?end.d<=66&&drop>=60:now.length===1&&end.d<=125&&drop>=60;
    }
    function meeting(t,now){
      if(now.length!==2||gaps.length<2)return false;const [a,b]=gaps.slice(-2);
      return b.t===t&&b.open&&b.d<230&&(a.d-b.d)/max(.03,b.t-a.t)>=360;
    }
    // A palm that comes at the camera grows. Two readings on each side, so one
    // jumpy size is no push.
    function pushed(t,h){
      const l=h.log.filter(q=>q.size>0);if(l.length<4||h.kind!=='open')return false;
      const b=(l.at(-1).size+l.at(-2).size)/2;
      for(let i=0;i+3<l.length;i++){const a=(l[i].size+l[i+1].size)/2,dt=t-l[i].t;if(dt>=.12&&dt<=.48&&b/a>=1.13&&(b/a-1)/dt>=.34)return true;}
      return false;
    }
    const strength=h=>unit(h.hold/FULL);
    // The engine throws when a hand suddenly grows. That is how it is told to.
    function throwing(h,dir){
      let [x,y]=dir,k=40;while(k>6&&!inside(h.palm.x-x*k,h.palm.y-y*k))k*=.7;
      const size=(h.size>0?h.size:.1)*1.7,wrist={x:h.palm.x-x*k,y:h.palm.y-y*k};
      return {...h,size,wrist,point:false,open:true,fist:false};
    }
    // The hand reader of a 3D host gives no size. The engine needs one to compare.
    const sized=h=>h.size>0?h:{...h,size:.1};
    function explode(t,x,y,k,seed,element){
      supers=supers.filter(s=>t-s.at<lasts(s)).slice(-2);supers.push({x,y,k,seed,at:t,element});
      tell('shot'+seed,{x,y,r:70+190*k,element,power:k});wake();
    }
    // One shot never reaches the same place twice: a second circle that touches
    // one that already hit somebody stays silent.
    function tell(id,o){
      const was=told.get(id)||[];if(was.some(q=>hypot(q.x-o.x,q.y-o.y)<q.r+o.r))return 0;
      let n=0;try{n=hit({...o,shot:id})||0;}catch{/* a missing crowd never stops a spell */}
      if(n>0||o.once){told.set(id,[...was,{x:o.x,y:o.y,r:o.r}]);if(told.size>40)told.delete(told.keys().next().value);}
      return n;
    }
    function charged(p){
      if(pair&&dist(pair,p)<130)return {k:max(0,...hands.map(strength)),own:hands.slice(),x:pair.x,y:pair.y};
      const h=hands.filter(q=>dist(q,p)<130).sort((a,b)=>dist(a,p)-dist(b,p))[0];return h?{k:strength(h),own:[h],x:h.x,y:h.y}:null;
    }
    const spend=q=>{for(const h of q.own){h.hold=h.raised=0;h.log=[];h.side=0;}pair=null;};
    // New shots, impacts and bursts since the last look.
    function watch(t,p){
      if(!p?.element||!POWERS.has(p.element))return;
      const element=p.element;drawn=p;
      // A torn black hole sends a beam of its own. That is one explosion, not two.
      for(const i of p.impacts||[]){
        const id='i'+i.seed;if(!i.rip||told.has(id))continue;told.set(id,[]);for(const s of p.shots||[])if(!told.has('s'+s.seed))told.set('s'+s.seed,[]);
        firedAt=t;const q=charged(i)||{k:0,own:hands};explode(t,i.x,i.y,max(.5,q.k),i.seed,element);spend(q);
      }
      for(const s of p.shots||[]){
        const id='s'+s.seed;if(told.has(id))continue;told.set(id,[]);firedAt=t;
        const q=charged({x:s.ox,y:s.oy}),k=q?.k||0;
        if(k>=SUPER)explode(t,q.x,q.y,k,s.seed,element);
        else tell('shot'+s.seed,{x:s.ox,y:s.oy,r:34+26*unit(s.power),element,power:max(.15,.3*unit(s.power))});
        if(q)spend(q);
      }
      for(const i of p.impacts||[]){
        const id='i'+i.seed;if(told.has(id))continue;told.set(id,[]);
        // A shot that ends inside the picture was aimed at one Mochi, and the
        // engine has already told that one.
        const sky=(p.bursts||[]).some(b=>b.kind==='sky'&&b.seed===i.seed),out=i.x<6||i.x>354||i.y<6||i.y>634;
        if(sky||out)tell('shot'+i.seed,{x:i.x,y:i.y,r:40+50*unit(i.power),element,power:unit(i.power)});
      }
      for(const b of p.bursts||[])if(b.kind==='sky')for(let j=0;j<16;j++){
        const id='r'+b.seed+'.'+j;if(told.has(id))continue;const d=drop(b,j,b.age);if(!d)continue;
        if(d.y>=430){told.set(id,[]);tell('shot'+b.seed,{x:d.x,y:d.y,r:24+10*unit(b.power),element,power:.35+.4*unit(b.power)});}
      }
      while(told.size>240)told.delete(told.keys().next().value);
    }
    // Space plays its own steps. Its explosions and falling stars count too.
    function play(t,p){
      const q=p?.toy;if(!q||p.element!=='space')return;
      if(q.bang&&q.bang.seed!==toy.bang){toy.bang=q.bang.seed;tell('b'+q.bang.seed+'.'+floorT(t),{x:q.bang.x,y:q.bang.y,r:120,element:'star',power:.7});}
      if(q.burst&&q.burst.seed!==toy.burst){
        toy.burst=q.burst.seed;const k=max(.45,unit(q.burst.k??0),...hands.map(strength));explode(t,q.burst.x,q.burst.y,k,90000+q.burst.seed,'star');for(const h of hands)h.hold=0;
      }
      if(t-toy.at>.15)for(const s of q.stars||[])if(s.y>440&&s.y<610&&s.vy>0&&!toy.stars.has(s.seed)){
        toy.stars.add(s.seed);if(toy.stars.size>400)toy.stars.clear();toy.at=t;tell('d'+s.seed+'.'+floorT(t),{x:s.x,y:s.y,r:20,element:'star',power:.25});break;
      }
    }
    const floorT=t=>Math.floor(t*10);
    function finish(t){
      if(!closing||t-closing.at<ENDING)return;
      const c=closing;closing=null;clear();supers=[];
      if(settings&&engine.hint?.()?.token===c.token)engine.configure({...settings,castAt:undefined,endSpell:c.token});
      wake();
    }
    function frame(o={}){
      const t=o.t;if(!ok(t))return engine.frame(o);
      finish(t);
      if(o.source!==from||o.reset||o.blocked&&!o.soft){if(o.source!==from||o.reset)supers=[];from=o.source;clear();closing=o.blocked&&!o.soft?null:closing;last=-Infinity;}
      const list=Array.isArray(o.hands)?o.hands:[],fresh=!o.blocked&&list.length&&list.length<3&&ok(o.sample)&&o.sample>last&&list.every(h=>h?.palm&&h.tip&&h.wrist&&ok(h.palm.x+h.palm.y+h.tip.x+h.tip.y));
      const now=engine.hint?.(),kind=now?.kind,spell=POWERS.has(kind),space=kind==='space';
      if(!spell&&!space){if(hands.length)clear();return engine.frame(o);}
      if(o.blocked&&list.some(h=>h?.pinch))for(const h of hands){h.rate=0;if(list.some(q=>q.pinch&&q.id===h.id)){h.nip??=t;if(t-h.nip>=.25)h.hold=0;}}
      if(!fresh)return closing?true:engine.frame({...o,hands:list.map(sized)});
      last=o.sample;seen=t;
      const live=follow(t,list);together(t,live);
      if(closing)return true;
      if(space){
        // The other hand, or the orb itself, gathers power as well. Opening a
        // fist or a finger lets it go.
        for(const h of live){if(h.kind==='pinch'){h.hold=min(FULL,h.hold+.066);h.nip=null;}
          if((h.kind==='fist'||h.kind==='point')){h.shut=(h.shut||0)+1;}
          else if(h.kind==='open'&&h.shut>3&&strength(h)>=SUPER&&t-firedAt>=AGAIN){firedAt=t;h.shut=0;explode(t,h.x,h.y,strength(h),80000+(++serial%9000),'star');h.hold=0;}
          else if(h.kind==='open'&&h.other>2)h.shut=0;}
        return engine.frame({...o,hands:list.map(sized)});
      }
      const hole=!!drawn?.hole;
      if(kind==='void'&&clapped(t,live)){
        const x=drawn?.hole?.x??live.reduce((a,h)=>a+h.x,0)/live.length,y=drawn?.hole?.y??live.reduce((a,h)=>a+h.y,0)/live.length;
        closing={at:t,token:now.token};explode(t,x,y,max(.5,...hands.map(strength)),70000+(++serial%9000),'void');clear();return true;
      }
      // On the way to a clap the hands are quick, but nothing is thrown.
      if(kind==='void'&&meeting(t,live))return true;
      let send=list.map(sized),shoot=null;
      if(!hole&&t-firedAt>=AGAIN)for(const h of live){
        const p=send.find(q=>q.id===h.id),held=h.hold>=.32;if(!p||!held)continue;
        // Aim the finger to the side and it fires, small at first, big when it
        // was held up before. A raised finger that opens lets everything go.
        if(h.kind==='point'&&h.side>1)shoot={p,dir:h.dir,h};
        else if(h.kind==='open'&&h.raised>=.45&&h.other>1)shoot={p,dir:h.dir||[0,-1],h};
        else if(pushed(t,h))shoot={p,dir:away(p),h};
        if(shoot)break;
      }
      // Both hands flung apart.
      if(!shoot&&!hole&&live.length===2&&pair&&t-pair.at<.45&&t-firedAt>=AGAIN&&strength(live[0])>=LAYERS[0]&&dist(live[0],live[1])>140&&dist(live[0],live[1])-min(...gaps.filter(q=>t-q.t<=.36).map(q=>q.d))>=85)shoot={p:send[0],dir:[0,-1],h:live[0]};
      if(shoot)send=send.map(q=>q===shoot.p?throwing(q,shoot.dir):q);
      const took=engine.frame({...o,hands:send});
      watch(t,engine.picture(t));
      // The hand was measured as a pointing or an open one: free for a Mochi.
      return took;
    }
    const away=p=>{const x=p.palm.x-p.wrist.x,y=p.palm.y-p.wrist.y,l=hypot(x,y);return l>3?[x/l,y/l]:[0,-1];};
    let painted=-Infinity;
    function picture(t=clock()){
      finish(t);const p=engine.picture(t);drawn=p;
      if(!p?.element){if(p===null&&supers.length)supers=[];painted=t;return p;}
      watch(t,p);play(t,p);
      const dt=ok(painted)?min(.1,max(0,t-painted)):0;painted=t;const e=1-Math.exp(-dt*22);
      const at=(h,k=1)=>{h.px+=(h.x-h.px)*e*k;h.py+=(h.y-h.py)*e*k;if(dist(h,{x:h.px,y:h.py})>150){h.px=h.x;h.py=h.y;}return h;};
      hands=hands.filter(h=>t-h.at<=KEEP);if(pair&&t-pair.at>KEEP)pair=null;
      supers=supers.filter(s=>t-s.at<lasts(s));
      const live=h=>unit((h.hold+min(.12,max(0,t-h.at))*h.rate)/FULL)*unit((KEEP-(t-h.at))/.25);
      hands.forEach(h=>at(h));let list=hands.map(h=>({x:h.px,y:h.py,k:live(h),pose:h.kind,seed:7}));
      if(pair){at(pair);const k=max(0,...list.map(q=>q.k));list=[{x:pair.px,y:pair.py,k,pose:'both',seed:7}];}
      list=list.filter(q=>q.k>=.03).map(q=>({...q,layer:layer(q.k)}));
      if(closing)list=[];
      const k=max(0,...list.map(q=>q.k)),power={k,layer:layer(k),both:!!pair,hands:list,supers:supers.map(({at:s,...q})=>({...q,age:t-s,life:lasts(q)}))};
      const out={...p,power};
      // The engine's own hands jump at every reading. Show them where they glide.
      if(out.hands?.length&&!closing)out.hands=out.hands.map(h=>{const q=h.merged&&pair?{px:pair.px,py:pair.py,x:pair.x,y:pair.y}:hands.find(z=>abs(z.x-h.x)<1&&abs(z.y-h.y)<1);return q?{...h,x:q.px,y:q.py}:h;});
      if(closing){out.hands=[];out.shots=[];out.impacts=[];out.bursts=[];out.palms=[];out.hole=null;out.remain=min(p.remain,max(.01,ENDING-(t-closing.at)));}
      return out;
    }
    function configure(m){settings=m;if(!(m?.on===true&&m.drawSpells===true)){clear();supers=[];closing=null;}return engine.configure(m);}
    return Object.freeze({...engine,configure,frame,picture});
  }
  return Object.freeze({create,FULL,LAYERS,SUPER,LIFE,layer});
});
