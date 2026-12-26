/* Mochi magic: what the host's spells do to the crowd, and the golden moment.
 *
 *  fire       burning fur, a panic run that can pass the fire on, a roll, then sooty and furious
 *  lightning  zapped stiff with the fur on end, then smoking and stumbling
 *  void       pulled in, spun round the hole and dropped dizzy
 *  star       dusted in glitter and hopelessly in love with the host
 *  mech       knocked flying, off the wall and into a skid
 *  gold       the golden moment: everybody loses their mind
 *
 * These are acts like the ones in mochi-mischief.js. They live in p.antic, so a
 * hand, a bite or a room cue always wins and ends them on that same frame.
 * The first eight are drawn in full, any more get a cheaper picture. Every
 * picture is made ahead of time in prepare(); nothing is loaded or built live.
 * Units are the crowd's own 360 x 640 picture.
 */
(function(root){
'use strict';
const tau=Math.PI*2,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,k)=>a+(b-a)*k;
const ease=v=>{v=clamp(v);return v*v*(3-2*v);},bell=v=>4*clamp(v)*(1-clamp(v)),hit=u=>Math.exp(-u*u);
const lot=(seed,i)=>{const v=Math.sin(seed*127.1+i*311.7+4.7)*43758.5453;return v-Math.floor(v);};
const ELEMENTS=Object.freeze(['fire','lightning','void','star','mech']);
const LAST={fire:6.3,lightning:3.9,void:3.9,star:4.2,mech:3.6},GENTLE=2.4;
const FULL=8;                    // this many at once get every effect
const RUN=.30,ROLL=3.05,PUFF=3.85;     // the beats of a fire
const LEFT=30,RIGHT=314,FLOOR=562;     // where a Mochi may run: clear of the picture's edge and the gift bar
const WORDS=Object.freeze({fire:['HOT HOT HOT!','AAAH!','MY FUR!','PUT IT OUT!'],angry:['HEY!','RUDE!','I SAW THAT!'],lightning:['BZZZT!','zzzap!'],void:['WHOAAA!','wheee?'],
  star:['ooooh!','so pretty!','marry me!'],mech:['WAAAH!','bonk!'],gold:['YEEEE!','OH MY GOD!',"LET'S GOOO!",'GOLD!!!','AAAAAH!']});
function face(r,name){if(name==='laugh'){r.mug=null;r.faceView=5;}else{r.mug=name;r.faceView=0;}}
// ------------------------------------------------------------------ poses
function home(r,s,end,k=.34){const w=ease(end/k);r.x=mix(s.x,r.x,w);r.y=mix(s.y,r.y,w)-8*bell(1-end/k)*(end<k?1:0);r.h=mix(s.h,r.h,w);r.turn*=w;return w;}
// Along a zigzag: where it is and which way it is going.
function along(path,v){
  const n=path.length-1,q=clamp(v)*n,i=Math.min(n-1,Math.floor(q)),f=ease(q-i),a=path[i],b=path[i+1];
  return {x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),dir:b.x<a.x?-1:1,go:bell(q-i)};
}
// Two that run into each other bounce off.
function knock(r,a,t){
  const w=t-(a.bump??-9);if(w<0||w>.5)return;
  r.x+=a.bumpTo*.30*r.h*bell(w/.5);r.y-=.22*r.h*bell(w/.42);r.turn+=a.bumpTo*.55*bell(w/.45);r.squash+=.24*hit((w-.03)/.05);
}
const POSE={
  fire(r,a,u,m,t){
    const s=r.s,end=a.dur-u;r.h=mix(s.h,a.h,ease(u/.18));m.heat=ease(u/.14)*(1-ease((u-ROLL-.15)/.62));m.soot=ease((u-.5)/2.2)*ease(end/.7);
    if(u<RUN){
      // It looks down, sees it, and leaves the ground.
      r.y-=.50*r.h*bell(u/RUN);r.squash=.22*hit((u-.03)/.05)-.16*hit((u-.15)/.08);face(r,'wow');r.eyes=.55;m.flail=1;return;
    }
    if(u<ROLL){
      const q=along(a.path,(u-RUN)/(ROLL-RUN)),n=u*a.beat;
      r.x=q.x;r.y=q.y-.17*r.h*Math.abs(Math.sin(n));r.turn=q.dir*(.10+.13*q.go)+.10*Math.sin(n*2);r.squash=.10*Math.cos(n*2);m.go=q.dir*q.go;
      r.facing=q.dir;face(r,Math.floor(u*1.7+a.seed*3)%3===1?'silly':'wow');r.eyes=.35;m.flail=1;m.run=n;knock(r,a,t);return;
    }
    const e=a.path[a.path.length-1];
    if(u<PUFF){
      // Stop, drop and roll. The other half shakes it off like a wet dog.
      const v=(u-ROLL)/(PUFF-ROLL);r.x=e.x;r.y=e.y;
      if(a.shake){r.x+=2.6*Math.sin(u*74);r.turn=.26*Math.sin(u*52);r.squash=.10*Math.sin(u*61);face(r,'mad');}
      else{const d=e.x<180?1:-1;r.x+=d*.95*r.h*bell(v);r.turn=d*2*tau*ease(v);r.squash=.18*bell(v);r.y-=.05*r.h*Math.abs(Math.sin(v*9));face(r,'wow');}
      return;
    }
    // Black as a boot and staring at whoever did this.
    const n=u-PUFF;r.x=e.x;r.y=e.y;r.squash=.24*hit((n-.04)/.05);m.smoke=1-ease(n/2.3);
    if(n<.55){face(r,'bored');r.eyes=.5*hit((n-.3)/.2);r.turn=.05*Math.sin(n*9);}
    else{face(r,'mad');const st=Math.abs(Math.sin(n*9.5));r.y-=.10*r.h*st;r.squash+=.10*(1-st);r.turn=.07*Math.sin(n*9.5);r.x+=.8*Math.sin(n*47);m.fist=ease((n-.55)/.15)*ease(end/.4);}
    home(r,s,end);
  },
  lightning(r,a,u,m){
    const s=r.s,end=a.dur-u,jolt=1.15;r.h=mix(s.h,a.h,ease(u/.10));r.y=mix(s.y,a.y,ease(u/.2));r.x=mix(s.x,a.x,ease(u/.3));
    m.fluff=ease(u/.05)*(1-.55*ease((u-jolt)/.5))*ease(end/.5);m.soot=.42*ease((u-.7)/.4)*ease(end/.6);
    // The shock comes back twice, weaker each time.
    const again=.55*bell((u-1.95)/.22)+.4*bell((u-2.75)/.2),zap=u<jolt?1:again;m.zap=zap;
    if(u<jolt){
      r.y-=.34*r.h*ease(u/.07)*ease((jolt-u)/.16);r.x+=2.3*Math.sin(u*171)*(1-.3*u);r.y+=1.5*Math.sin(u*139);r.squash=-.15+.05*Math.sin(u*120);r.turn=.05*Math.sin(u*97);
      face(r,'wow');r.eyes=.7;m.stiff=1;return;
    }
    const n=u-jolt;r.squash=.27*hit((n-.05)/.06)-.12*again;m.smoke=ease(n/.2)*ease(end/.8);m.stiff=again;m.dizzy=ease((n-.1)/.2)*ease(end/.4);
    r.x+=.26*r.h*Math.sin(n*3.4+a.seed*6)*ease(n/.3)+1.6*Math.sin(u*151)*again;r.turn=.24*Math.sin(n*3.4+a.seed*6+.7);r.y-=.10*r.h*Math.abs(Math.sin(n*6.8))+.20*r.h*again;
    face(r,again>.15?'wow':'silly');r.x=clamp(r.x,LEFT,RIGHT);home(r,s,end);
  },
  void(r,a,u,m){
    const s=r.s,end=a.dur-u,c=a.hole,in0=.34,out=1.95;m.hole=ease(u/.3)*(1-ease((u-out)/.3));m.dark=.8*ease(u/.4)*(1-ease((u-out)/.9));
    const spin=v=>a.way*(1.2*v+2.6*v*v)*tau,R=mix(a.reach,.30*a.h,ease((u-in0)/(out-in0)));
    if(u<out){
      const w=ease(u/in0),v=clamp((u-in0)/(out-in0)),q=a.start+spin(v),x=c.x+Math.cos(q)*R,y=c.y+Math.sin(q)*R*.62+.5*a.h;
      r.x=mix(s.x,x,w);r.y=mix(s.y,y,w);r.h=mix(s.h,a.h*mix(1,.70,v),w);r.turn=a.way*(1-w)*-.5*bell(w)+spin(v)*.8;r.squash=-.24*bell(w)-.10*v;
      face(r,Math.floor(u*3)%2?'wow':'silly');r.eyes=.5;m.flail=w;return;
    }
    // Spat out on its head, up again, and the room keeps turning.
    const n=u-out,fall=clamp(n/.34),down=a.land;r.h=a.h;r.x=mix(c.x+Math.cos(a.start+spin(1))*.3*a.h,down.x,ease(fall));r.y=mix(c.y,down.y,fall*fall)-.16*r.h*bell((n-.34)/.22);
    r.turn=a.way*(n<.56?Math.PI*(1-ease((n-.36)/.20)):0);r.squash=.34*hit((n-.37)/.05)+.12*hit((n-.60)/.06);m.dizzy=ease((n-.5)/.2)*ease(end/.35);
    if(n>.56){const k=ease((n-.56)/.2);r.turn+=.26*Math.sin(n*4.1)*k;r.x+=.22*r.h*Math.sin(n*2.05)*k;r.squash+=.05*Math.sin(n*8.2)*k;}
    face(r,n<.5?'wow':'silly');home(r,s,end);
  },
  star(r,a,u,m){
    const s=r.s,end=a.dur-u,k=ease(u/.25);r.x=mix(s.x,a.x,k);r.y=mix(s.y,a.y,k);r.h=mix(s.h,a.h,k);m.glitter=ease(u/.25)*ease(end/.6);m.love=ease((u-.9)/.3)*ease(end/.5);
    if(u<.9){
      const v=(u-.08)/.82;r.y-=.55*r.h*bell(v);r.squash=-.10*bell(v)+.22*hit((u-.05)/.05);const f=clamp(v)*2%1;r.faceView=[0,6,7,7,6,0][Math.min(5,Math.floor(f*6))];r.facing=f<.5?1:-1;r.wave=1;r.mug=null;return;
    }
    // Paws on its cheeks, swaying, now and then a little faint.
    const n=u-.9,b=Math.sin(n*5.2);m.cheeks=m.love;r.turn=.17*b;r.x+=.10*r.h*b;r.y-=.09*r.h*Math.abs(Math.cos(n*5.2));r.squash=.22*hit((n-.03)/.05)+.06*Math.abs(b);
    const swoon=bell((n-1.5)/.8);r.turn+=a.way*.62*swoon;r.y+=.03*r.h*swoon;face(r,swoon>.3?'silly':'laugh');home(r,s,end);
  },
  mech(r,a,u,m,t){
    const s=r.s,end=a.dur-u,fly=.82,w=a.wall,h=a.h;r.h=mix(s.h,h,ease(u/.12));
    if(u<.05){r.squash=.42;face(r,'wow');return;}
    if(u<fly){
      const v=(u-.05)/(fly-.05);r.x=mix(s.x,w.x,1-(1-v)*(1-v));r.y=mix(s.y,w.y,v)-a.lift*bell(v);r.turn=a.way*a.spins*tau*v;r.squash=-.20*hit((v-.06)/.1);face(r,'wow');r.eyes=.6;m.flail=1;m.speed=1-v;return;
    }
    // Flat against the edge of the picture for a moment, then down and along the floor on its belly.
    const n=u-fly,stick=.20,e=a.land;
    if(n<stick){r.x=w.x+a.way*1.5;r.y=w.y;r.turn=a.way*(a.spins%1?0:.12);r.squash=-.30*ease(n/.04)*(1-.3*n/stick);face(r,'silly');r.eyes=.7;return;}
    const q=n-stick,v=clamp(q/.62);r.x=mix(w.x,e.x,1-(1-v)**2.4);r.y=mix(w.y,e.y,ease(q/.22))-.16*h*bell((q-.24)/.24);
    const lie=ease(q/.12)*(1-ease((q-1.0)/.18));r.turn=-a.way*1.45*lie;r.squash=.26*hit((q-.23)/.05)+.16*hit((q-1.2)/.05);m.skid=ease(q/.2)*(1-v);m.dust=.7*ease(q/.2)*ease(end/.6);
    if(q<1.0)face(r,q<.3?'wow':'silly');else{m.dizzy=ease((q-1.0)/.2)*ease(end/.4);r.turn+=.15*Math.sin(q*6);face(r,q<1.55?'silly':'mad');}
    r.y+=.12*h*lie;home(r,s,end);
  },
  // Seconds of pure joy. Everybody has their own order of moves, partners meet for the hug.
  gold(r,a,u,m,t){
    const s=r.s,end=a.dur-u,k=ease(u/.22),n=u/a.step,i=Math.floor(n),f=n-i,go=a.moves[i%a.moves.length],h=a.h;m.gold=k*ease(end/.6);
    r.h=mix(s.h,h,k);r.x=mix(s.x,a.x,k);r.y=mix(s.y,a.y,k);const up=Math.abs(Math.sin(u*a.beat));
    if(go==='hug'&&a.mate?.antic?.party===a.party){
      const w=ease(f/.16)*ease((1-f)/.14);r.x=mix(r.x,a.meet.x+a.side*.30*h,w);r.y=mix(r.y,a.meet.y,w)-.16*h*Math.abs(Math.sin(u*14))*w;r.turn=-a.side*.20*w+.08*Math.sin(u*14)*w;r.squash=.10*w;m.hug=w;m.hugTo=-a.side;face(r,'laugh');
    }else if(go==='tumble'){
      const w=bell(f);r.x+=a.way*.85*h*Math.sin(f*Math.PI);r.y-=.55*h*w;r.turn=a.way*2*tau*ease(f);r.squash=.2*hit((f-.96)/.05);face(r,'silly');m.flail=.6;
    }else if(go==='flip'){
      r.y-=1.35*h*bell(f*1.12);r.turn=a.way*tau*ease((f-.10)/.66);r.squash=.26*hit((f-.92)/.05)-.16*bell(f);face(r,f<.5?'wow':'laugh');r.wave=1;
    }else if(go==='throw'){
      r.y-=.28*h*up;r.turn=.16*Math.sin(u*a.beat);r.squash=.12*(1-up);m.fling=1;face(r,'laugh');
    }else{
      // Screaming straight up and down.
      r.y-=.62*h*up;r.squash=.18*(1-up)-.08*up;r.turn=.12*Math.sin(u*a.beat*.5+a.seed*5);m.scream=1;m.flail=.9;face(r,'wow');r.eyes=.6*up;
    }
    r.x=clamp(r.x,LEFT-6,RIGHT+8);home(r,s,end);
  }
};
// The version for people who asked for less motion: it stays on its seat, no flicker, no flying.
function gentle(r,a,u,m){
  const e=a.element,k=ease(u/.4)*ease((a.dur-u)/.5);r.y-=1.5*Math.sin(u*2.2)*k;
  if(e==='fire'){m.soot=.8*k;m.smoke=.7*k;face(r,u<.7?'wow':'mad');}
  else if(e==='lightning'){m.fluff=.7*k;m.soot=.3*k;face(r,u<1?'wow':'silly');}
  else if(e==='void'){m.dark=.6*k;m.dizzy=k;face(r,'silly');}
  else if(e==='star'){m.glitter=k;m.love=k;m.cheeks=k;face(r,'laugh');}
  else if(e==='gold'){m.gold=k;r.wave=.6*k;face(r,'laugh');}
  else{m.dust=.6*k;m.dizzy=k;face(r,'bored');}
}
function pose(r,a,u,beat,t){
  const m=r.magic={element:a.element,u,seed:a.seed,cheap:a.cheap,calm:a.calm};
  if(a.calm)gentle(r,a,u,m);else POSE[a.element](r,a,u,m,t);
  tuck(r,a);
}
// Keep a big one off the host's face: lower first, then smaller. It fades in from the side, so nobody jumps.
function tuck(r,a){
  const f=a.host?.();if(!f?.ok)return;
  const near=ease((1.05*f.unit+.62*r.h-Math.abs(r.x-f.x))/(.40*f.unit));if(!(near>0))return;
  const top=f.y+.62*f.unit,over=top+1.12*r.h-r.y;if(over<=0)return;
  const y=Math.min(Math.max(FLOOR,r.s.y),r.y+over),h=clamp((y-top)/1.12,.55*r.s.h,r.h);r.y=mix(r.y,y,near);r.h=mix(r.h,h,near);
}
// Paws, ears and feet.
function rig(g,r){
  const m=r.magic;if(!m)return;const u=m.u,paw=(j,x,y,a,k)=>{const p=g.arms[j];p.x=mix(p.x,x,k);p.y=mix(p.y,y,k);p.a=mix(p.a,a,k);};
  if(m.flail)for(const j of [0,1]){const s=j?1:-1,w=Math.sin(u*31+j*2.4);paw(j,s*(31+7*w),-82+13*Math.cos(u*31+j*2.4),s*(.7+.6*w),m.flail);g.ears[j]+=.28*Math.sin(u*27+j)*m.flail;}
  if(m.run!=null)for(const j of [0,1]){const f=g.feet[j],w=Math.sin(m.run*1+j*Math.PI);f.x+=8*w;f.y-=7*Math.max(0,Math.cos(m.run+j*Math.PI));f.a+=.4*w;}
  if(m.stiff)for(const j of [0,1]){const s=j?1:-1;paw(j,s*45,-52,s*1.45,m.stiff);g.ears[j]+=s*(.55+.06*Math.sin(u*150))*m.stiff;const f=g.feet[j];f.x+=s*7*m.stiff;f.a+=s*.4*m.stiff;}
  if(m.fist){paw(1,28,-86+9*Math.sin(u*24),.3,m.fist);paw(0,-24,-34,-.6,m.fist);}
  if(m.cheeks)for(const j of [0,1])paw(j,(j?1:-1)*22,-60,(j?-1:1)*.7,m.cheeks);
  if(m.hug){const j=m.hugTo>0?1:0;paw(j,m.hugTo*40,-50,m.hugTo*1.2,m.hug);paw(1-j,m.hugTo*18,-44,m.hugTo*.9,m.hug);}
  if(m.fling)for(const j of [0,1]){const w=.5+.5*Math.sin(u*9+j*Math.PI);paw(j,(j?1:-1)*mix(20,34,w),mix(-44,-98,w),(j?1:-1)*.4,1);}
}
// ------------------------------------------------------------------ pictures, all made ahead
let art=null,pad=null;
function sheet(w,h,draw){const c=root.document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));return c;}
function prepare(){
  if(art||!root.document?.createElement)return !!art;
  const glow=(g,x,y,r,stops)=>{const q=g.createRadialGradient(x,y,0,x,y,r);for(const [p,k] of stops)q.addColorStop(p,k);g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r);};
  const tongue=(g,w,top,lean)=>{g.beginPath();g.moveTo(48,top);g.bezierCurveTo(48+lean,top+34,48+w,72,48+w*.92,100);g.bezierCurveTo(48+w*.8,122,48-w*.8,122,48-w*.92,100);g.bezierCurveTo(48-w,74,48-w*.2+lean,top+44,48,top);g.fill();};
  const flame=lean=>sheet(96,128,g=>{
    // Ruby at the rim, gold in the heart.
    for(const [w,top,l,a,b,blur] of [[30,8,lean,'#ff8a1e','#c3101f',9],[21,34,-lean*.7,'#ffd54a','#ff6a12',5],[11,64,lean*.5,'#fffbe2','#ffd863',4]]){
      const q=g.createLinearGradient(0,top,0,122);q.addColorStop(0,b);q.addColorStop(1,a);g.fillStyle=q;g.shadowColor=b;g.shadowBlur=blur;tongue(g,w,top,l);
    }
    // The foot of a flame melts into the fur; a hard round foot looks like a drop stuck on.
    const f=g.createLinearGradient(0,70,0,124);f.addColorStop(0,'#000f');f.addColorStop(.55,'#0009');f.addColorStop(1,'#0000');g.globalCompositeOperation='destination-in';g.shadowColor='transparent';g.fillStyle=f;g.fillRect(0,0,96,128);
  });
  art={flames:[flame(16),flame(-13),flame(5)],
    smoke:sheet(96,96,g=>{for(const [x,y,r,k] of [[40,54,34,.55],[60,42,28,.5],[52,62,26,.45]])glow(g,x,y,r,[[0,`rgba(74,60,66,${k})`],[.6,`rgba(46,34,40,${k*.7})`],[1,'rgba(30,20,26,0)']]);}),
    heat:sheet(128,128,g=>glow(g,64,64,64,[[0,'#ff9a2ecc'],[.4,'#f2451a70'],[1,'#a0001000']])),
    volt:sheet(128,128,g=>glow(g,64,64,64,[[0,'#e8f8ffcc'],[.35,'#58b9ff66'],[1,'#1b3cff00']])),
    hole:sheet(192,192,g=>{
      glow(g,96,96,96,[[0,'#050008ff'],[.30,'#12031ef2'],[.46,'#7a2bdccc'],[.62,'#c14bff66'],[1,'#3a008800']]);
      g.lineCap='round';for(let i=0;i<5;i++){g.beginPath();for(let j=0;j<=18;j++){const q=i*tau/5+j*.16,r=30+j*3.1;g[j?'lineTo':'moveTo'](96+Math.cos(q)*r,96+Math.sin(q)*r);}g.strokeStyle=i%2?'#ffd98ab0':'#d58bffb0';g.lineWidth=3;g.stroke();}
    }),
    glint:sheet(48,48,g=>{glow(g,24,24,20,[[0,'#fff3c8'],[.3,'#ffcf5a90'],[1,'#ff9f2000']]);g.fillStyle='#fffdf0';g.beginPath();for(let i=0;i<8;i++){const q=i*Math.PI/4,r=i%2?3.4:22;g[i?'lineTo':'moveTo'](24+Math.cos(q)*r,24+Math.sin(q)*r);}g.closePath();g.fill();}),
    heart:sheet(64,64,g=>{const q=g.createLinearGradient(0,8,0,58);q.addColorStop(0,'#ff8fa6');q.addColorStop(.45,'#e4173f');q.addColorStop(1,'#7d0420');g.beginPath();g.moveTo(32,57);g.bezierCurveTo(-4,32,8,6,24,10);g.bezierCurveTo(29,11,32,16,32,19);g.bezierCurveTo(32,16,35,11,40,10);g.bezierCurveTo(56,6,68,32,32,57);
      g.shadowColor='#3a000cb0';g.shadowBlur=6;g.fillStyle=q;g.fill();g.shadowColor='transparent';g.strokeStyle='#ffd98a';g.lineWidth=2.6;g.stroke();g.fillStyle='#ffffffb0';g.beginPath();g.ellipse(22,21,6,3.6,-.6,0,tau);g.fill();}),
    coin:sheet(64,64,g=>{const q=g.createLinearGradient(8,4,56,60);for(const [p,k] of [[0,'#fff6c9'],[.35,'#ffc93f'],[.62,'#b06a14'],[1,'#ffe48c']])q.addColorStop(p,k);g.fillStyle=q;g.beginPath();g.arc(32,32,28,0,tau);g.fill();g.strokeStyle='#7a3f08';g.lineWidth=2;g.stroke();g.beginPath();g.arc(32,32,20.5,0,tau);g.strokeStyle='#fff0b0';g.lineWidth=2.4;g.stroke();
      g.fillStyle='#a3122d';g.beginPath();g.moveTo(32,17);g.lineTo(44,32);g.lineTo(32,47);g.lineTo(20,32);g.closePath();g.fill();g.strokeStyle='#ffe9a8';g.lineWidth=1.8;g.stroke();})};
  pad=root.document.createElement('canvas');pad.width=pad.height=480;pad.getContext?.('2d');
  return true;
}
function pic(c,im,x,y,w,h=w,angle=0,alpha=1){if(!(alpha>.01)||!(w>0))return;c.save();c.globalAlpha*=Math.min(1,alpha);c.translate(x,y);if(angle)c.rotate(angle);c.drawImage(im,-w/2,-h/2,w,h);c.restore();}
// Smoke, flames and hearts never go over the host's eyes or mouth.
const clear=(r,x,y,q)=>!r.antic?.shy?.(x,y,q);
function blaze(c,r,m,list){
  const h=r.h,cy=r.Y-.48*h,q=r.turn||0,co=Math.cos(q),si=Math.sin(q);
  for(const i of list){
    // Around the body, always burning straight up and trailing behind a runner.
    const [dx,dy,w]=[[-.34,.22,.40],[.34,.18,.42],[-.20,-.30,.44],[.21,-.32,.46],[0,-.42,.56],[-.40,-.04,.36],[.40,-.06,.36],[0,.30,.42]][i];
    const x=r.X+(dx*co-dy*si)*h,y=cy+(dx*si+dy*co)*h,f=1+.20*Math.sin(m.u*23+i*2.1)+.10*Math.sin(m.u*41+i),s=w*h*m.heat*f;
    if(clear(r,x,y-.4*s,.45*s))pic(c,art.flames[(Math.floor(m.u*11)+i)%3],x,y-.45*s,s,s*1.42,-.42*(m.go||0)+.10*Math.sin(m.u*13+i),.95);
  }
}
// Straight before the doll is drawn: everything behind it.
function under(c,r,t){
  const m=r.magic,a=r.antic;if(!m||!art||!a)return;const h=r.h,X=r.X,Y=r.Y,cy=Y-.5*h;
  if(m.heat>.02){pic(c,art.heat,X,cy,2.5*h,2.5*h,0,.62*m.heat);if(!m.cheap)blaze(c,r,m,[5,6,2,3,4]);}
  if(m.fluff>.02&&!m.cheap){
    // Every hair on end, in its own coat.
    const I=root.RVMochiImpact;for(let i=0;i<11;i++){const q=-Math.PI*(1.12-1.24*i/10)+.05*Math.sin(m.u*90+i*2)*(m.zap||0),R=(.43+.05*(i%2))*h;I?.tuft?.(c,r.look,i%3,X+Math.cos(q)*R,cy+Math.sin(q)*R*1.02,.36*h*m.fluff,q+Math.PI/2,.96);}
  }
  if(m.zap>.05)pic(c,art.volt,X,cy,2.4*h,2.4*h,0,.55*m.zap);
  if(m.glitter>.02)pic(c,art.heat,X,cy,2.2*h,2.2*h,0,.26*m.glitter);
  if(m.gold>.02&&!m.cheap)pic(c,art.heat,X,cy,2.1*h,2.1*h,0,.07*m.gold);
  if(m.dizzy>.02)root.RVMochiImpact?.dizzy(c,X,Y-.97*h,h,m.calm?0:m.u,m.dizzy,false);
}
// The doll itself, dyed. It is drawn on its own small canvas first, so the soot stays on the fur.
function body(c,r,t,draw){
  const m=r.magic,a=r.antic,flash=m.zap>0&&!m.calm&&a?.flash?.some(q=>t>=q&&t<q+.085)?1:0;
  const dye=Math.max(m.soot||0,m.heat||0,m.dark||0,m.glitter||0,m.gold||0,m.dust||0,m.zap||0);
  if(!art||m.cheap||!(dye>.02)){draw(c);return;}
  const h=r.h,k=clamp((c.canvas?.width||720)/360,1,2.5),w=2.5*h,up=1.85*h,tall=2.25*h,W=Math.ceil(w*k),H=Math.ceil(tall*k);
  if(pad.width<W||pad.height<H){pad.width=Math.max(pad.width,W);pad.height=Math.max(pad.height,H);}
  const g=pad.getContext('2d');g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,W+4,H+4);
  g.setTransform(k,0,0,k,k*(.5*w-r.x),k*(up-r.y));g.imageSmoothingEnabled=true;draw(g);
  g.globalCompositeOperation='source-atop';g.globalAlpha=1;const x=r.x,cy=r.y-.55*h,over=(style,alpha)=>{if(!(alpha>.01))return;g.globalAlpha=Math.min(1,alpha);g.fillStyle=style;g.fillRect(x-.5*w,r.y-up,w,tall);};
  if(m.heat>.02){const q=g.createLinearGradient(0,r.y,0,r.y-h);q.addColorStop(0,'#ff5a10');q.addColorStop(.6,'#ff9a2a70');q.addColorStop(1,'#ff7a1810');over(q,.72*m.heat);}
  if(m.soot>.02){
    // Lighter round the eyes, so the look on its face still reads.
    const q=g.createRadialGradient(x,cy-.03*h,.08*h,x,cy,.78*h);q.addColorStop(0,'#241a1c70');q.addColorStop(.42,'#1c1315c0');q.addColorStop(1,'#0c0709f0');over(q,.92*m.soot);
    g.globalAlpha=.75*m.soot;g.fillStyle='#070405';for(let i=0;i<7;i++){const v=lot(m.seed,i)*tau,R=(.26+.20*lot(m.seed,i+9))*h;g.beginPath();g.ellipse(x+Math.cos(v)*R,cy+Math.sin(v)*R*1.15,.10*h,.065*h,v,0,tau);g.fill();}
    // A few hairs still glow.
    if(m.smoke>.1){g.globalAlpha=.8*m.smoke;g.fillStyle='#ff6a1c';for(let i=0;i<9;i++){const v=lot(m.seed,i+20)*tau,R=(.30+.18*lot(m.seed,i+30))*h;g.fillRect(x+Math.cos(v)*R,cy+Math.sin(v)*R*1.1,.022*h,.022*h);}}
  }
  if(m.dark>.02){const q=g.createRadialGradient(x,cy,.1*h,x,cy,.8*h);q.addColorStop(0,'#8b3bff40');q.addColorStop(1,'#1c0038e0');over(q,.8*m.dark);}
  if(m.dust>.02)over('#8a7a74',.34*m.dust);
  if(m.zap>.05){over('#7fd0ff',.26*m.zap);if(flash)over('#f4fbff',.72);}
  if(m.glitter>.02||m.gold>.02){
    const v=m.glitter||0,o=m.gold||0,pos=(m.u*.8)%1.6-.3,q=g.createLinearGradient(x-.6*h,r.y-1.1*h,x+.6*h,r.y),band=[[0,v?'#ff5fa8':'#ffb52e'],[clamp(pos-.14),v?'#ff8fd0':'#ffc648'],[clamp(pos),v?'#fff8dc':'#ffe07a'],[clamp(pos+.14),v?'#ffc56a':'#ffb52e'],[1,v?'#c65bff':'#ff9a1a']];
    for(const [p,s] of band)q.addColorStop(p,s);over(q,v?.42*v:.15*o);   // gold shines on the fur, it never washes it out
  }
  g.globalAlpha=1;g.globalCompositeOperation='source-over';
  c.drawImage(pad,0,0,W,H,r.x-.5*w,r.y-up,W/k,H/k);
}
// Straight after the doll: what sticks to it and what comes off it.
function after(c,r,t){
  const m=r.magic,a=r.antic;if(!m||!art||!a)return;const h=r.h,X=r.X,Y=r.Y,cy=Y-.5*h;a.X=X;a.Y=Y;a.H=h;a.seen=t;
  if(m.heat>.02)blaze(c,r,m,m.cheap?[4]:[0,1,7]);
  const smoky=Math.max(m.smoke||0,.8*(m.heat||0));
  if(smoky>.04){
    // Puffs stay where they were let go and rise from there.
    const trail=a.trail||(a.trail=[]);if(!trail.length||t-trail[trail.length-1].t>(m.cheap?.34:.15)){trail.push({t,x:X,y:Y-.95*h,k:smoky});if(trail.length>7)trail.shift();}
  }
  if(a.trail)for(const [i,q] of a.trail.entries()){const v=(t-q.t)/1.0;if(v>=1)continue;const y=q.y-.85*h*v,w=h*mix(.34,.92,v);if(clear(r,q.x,y,.36*w))pic(c,art.smoke,q.x+.14*h*Math.sin(v*4+i),y,w,w,v+i,.85*q.k*(1-v)*ease(v/.12));}
  if(m.zap>.05&&!m.cheap&&!m.calm){
    // Three short arcs, redrawn fifteen times a second.
    const n=Math.floor(m.u*15);c.save();c.lineCap='round';c.lineJoin='round';
    for(let j=0;j<3;j++){
      // Short jagged forks that spit outwards from the fur.
      const q=lot(m.seed+n,j)*tau,w=(j%2?-1:1)*(.55+.5*lot(m.seed+n,j+5)),fork=()=>{c.beginPath();for(let i=0;i<=7;i++){const v=i/7,p=q+w*v,R=(.42+.34*v+(i%2?.07:-.05)*(.6+lot(m.seed+n,j*9+i)))*h;c[i?'lineTo':'moveTo'](X+Math.cos(p)*R,cy+Math.sin(p)*R);}c.stroke();};
      c.globalAlpha=.7*m.zap;c.strokeStyle='#3d9bff';c.lineWidth=j?2.6:3.6;fork();c.globalAlpha=m.zap;c.strokeStyle='#f2fbff';c.lineWidth=j?.9:1.3;fork();
    }
    c.restore();
  }
  if(m.glitter>.02)for(let i=0;i<(m.cheap?3:9);i++){const v=(m.u*.55+lot(m.seed,i))%1,q=lot(m.seed,i+12)*tau,R=(.34+.30*v)*h;pic(c,art.glint,X+Math.cos(q)*R,cy+Math.sin(q)*R+.22*h*v,h*mix(.17,.32,lot(m.seed,i+3)),undefined,m.u+i,m.glitter*bell(v));}
  if(m.love>.02)for(let i=0;i<(m.cheap?2:4);i++){const v=(m.u*.62+i/4)%1,s=i%2?-1:1,x=X+s*h*(.40+.16*Math.sin(v*6+i)),y=Y-h*(.72+.80*v),w=h*mix(.20,.34,ease(v*3));if(clear(r,x,y,.6*w))pic(c,art.heart,x,y,w,w,s*.25*Math.sin(v*5),m.love*Math.min(1,v*7,(1-v)*3));}
  if(m.speed>.05&&!m.cheap)for(let i=1;i<4;i++)pic(c,art.smoke,X-a.way*i*.34*h,cy+.05*h*i,.5*h,.36*h,0,.45*m.speed);
  if(m.skid>.05)for(let i=0;i<3;i++)pic(c,art.smoke,X+a.way*h*(.4+.25*i),Y-.08*h,h*(.34+.1*i),h*.26,0,.7*m.skid);
  if(m.dizzy>.02)root.RVMochiImpact?.dizzy(c,X,Y-.97*h,h,m.calm?0:m.u,m.dizzy,true);
  if(m.scream&&!m.cheap&&!m.calm)for(const s of [-1,1])for(let i=0;i<2;i++){const q=(s<0?Math.PI:0)-s*(.35+.38*i),R=.62*h+3*Math.sin(m.u*22);c.save();c.globalAlpha*=.85;c.strokeStyle='#ffd86a';c.lineWidth=.045*h;c.lineCap='round';c.beginPath();c.moveTo(X+Math.cos(q)*R,cy-.12*h+Math.sin(q)*R);c.lineTo(X+Math.cos(q)*(R+.17*h),cy-.12*h+Math.sin(q)*(R+.17*h));c.stroke();c.restore();}
}
// ------------------------------------------------------------------ who gets what
// api: {begin, burst, say, onFace, anchor, idle, rand}. mochi-mischief.js makes one per crowd.
function create(api){
  const rand=api.rand||Math.random,between=(a,b)=>a+(b-a)*rand();
  let flashes=[],party=null,coins=[],holes=[],now=0;
  const spell=p=>p.antic?.magic&&!p.antic.quit?p.antic:null;
  const floor=(p,h)=>clamp(p.seat.y+.22*(h-p.seat.h),430,Math.max(FLOOR,p.seat.y));
  // At most three bright flashes in any second for the whole picture. Mochis hit together flash together.
  function flash(at){
    const same=flashes.find(q=>Math.abs(q-at)<.02);if(same!=null)return same;
    flashes=flashes.filter(q=>q>now-1.5);if(flashes.some(q=>Math.abs(q-at)<.36))return null;flashes.push(at);return at;
  }
  function start(p,element,t,o={}){
    const calm=!!o.calm,busy=api.people().filter(q=>q!==p&&spell(q)).length,seat=p.seat,seed=rand(),way=o.way||(rand()<.5?-1:1);
    const h=calm?seat.h:clamp(seat.h*(busy<2?1.75:busy<5?1.5:1.25)*mix(.92,1.12,clamp((o.power??1)/2)),seat.h,140),y=floor(p,h),x=clamp(seat.x,LEFT,RIGHT);
    const a={kind:'magic',magic:true,element,seed,way,calm,cheap:busy>=FULL,h,x,y,dur:calm?GENTLE:LAST[element],mugs:['wow'],wave:o.wave||{left:3},gen:o.gen||0,host:api.anchor,shy:api.onFace};
    if(!calm&&element==='fire'){
      // Mostly away from where it burned, then anywhere.
      const n=5,path=[{x:seat.x,y:seat.y}];let last=seat.x,d=way;for(let i=1;i<n;i++){let to=last+d*between(70,150);if(to<LEFT||to>RIGHT){d=-d;to=last+d*between(80,150);}last=clamp(to,LEFT,RIGHT);d=-d;path.push({x:last,y:clamp(y+between(-26,16),430,Math.max(FLOOR,seat.y))});}
      Object.assign(a,{path,beat:between(17,21),shake:rand()<.4});
    }else if(!calm&&element==='lightning')a.flash=[.03,.47].map(q=>flash((o.at??t)+q)).filter(q=>q!=null);
    else if(!calm&&element==='void'){
      const f=api.anchor();let hx=clamp(o.x??seat.x,70,290),hy=clamp(o.y??seat.y-40,440,510);if(f.ok&&Math.abs(hx-f.x)<f.unit+40)hy=clamp(f.y+1.5*f.unit+40,hy,520);
      Object.assign(a,{hole:{x:hx,y:hy},reach:clamp(Math.hypot(seat.x-hx,seat.y-hy),34,92),start:Math.atan2(seat.y-.5*seat.h-hy,seat.x-hx),land:{x:clamp(seat.x+between(-30,30),LEFT,RIGHT),y}});
      if(!holes.some(q=>q.at>t-.4&&Math.hypot(q.x-hx,q.y-hy)<60)){holes.push({x:hx,y:hy,at:t,size:1.7*h});if(holes.length>3)holes.shift();}
    }else if(!calm&&element==='mech'){
      const wall={x:way<0?LEFT-8:RIGHT+12,y:clamp(y-between(20,70),430,FLOOR)};Object.assign(a,{wall,lift:between(.7,1.3)*h,spins:2+Math.floor(rand()*2),land:{x:clamp(wall.x-way*between(70,140),LEFT,RIGHT),y}});
    }
    a.pad=true;                                     // asked for by the host: the mood does not cancel it
    api.begin(p,a,t+(o.delay||0));
    if(!calm&&element==='mech')api.burst({kind:'land',at:t+(o.delay||0)+.82,for:.5,p,act:p.antic,x:a.wall.x-way*10,y:a.wall.y-.2*h,size:.62*h,rot:rand()});
    return p.antic;
  }
  // Everybody in reach. Returns how many are reacting to this element now.
  function strike(list,{x,y,element,power,calm},t){
    now=t;const near=list.map(p=>[p,Math.hypot(p.hit.x-x,p.hit.y-y)]).sort((a,b)=>a[1]-b[1]),wave={left:3};let n=0,fresh=0;
    for(const [p,d] of near){
      const old=spell(p);
      if(old&&(old.element===element&&t-old.at<(old.dur)*.62||old.element!==element&&t-old.at<.45)){n++;continue;}
      start(p,element,t,{x,y,power,calm,wave,at:t,delay:calm?0:Math.min(.22,d/900),way:Math.abs(p.hit.x-x)>4?Math.sign(p.hit.x-x):0});n++;
      if(!calm&&fresh<2)api.say(p,WORDS[element],t,element==='fire'?.32+.5*fresh:.14+.4*fresh,fresh===0,element!=='fire');
      if(!calm&&element==='fire'&&fresh===0)api.say(p,WORDS.angry,t,PUFF+.7,true);
      fresh++;
    }
    return n;
  }
  // Fire jumps to whoever is touched, up to three more for one spell. Runners bounce off each other.
  function spread(people,t,s){
    const lit=people.filter(p=>{const a=spell(p),u=a?t-a.at:0;return a?.element==='fire'&&!a.calm&&a.X!=null&&u>RUN&&u<ROLL;});
    for(const p of lit){
      const a=p.antic;
      for(const q of people){
        if(q===p||!q.hit?.visible)continue;const b=q.antic,x=b?.X??q.seat.x,y=b?.Y??q.seat.y;
        if(Math.abs(a.X-x)>.42*(a.H+q.seat.h)||Math.abs(a.Y-y)>.62*a.H)continue;
        if(spell(q)){if(b.element==='fire'&&t-(a.bump??-9)>.9&&t-(b.bump??-9)>.9){a.bump=b.bump=t;a.bumpTo=a.X<x?-1:1;b.bumpTo=-a.bumpTo;}continue;}
        if(a.gen||a.wave.left<=0||t-a.at<.7||b?.gold||!s.idle(q,true)||!s.idle(q))continue;
        a.wave.left--;a.bump=t;a.bumpTo=a.X<x?-1:1;start(q,'fire',t,{gen:1,wave:a.wave,way:-a.bumpTo});
        api.burst({kind:'hit',at:t,for:.5,p,act:a,x:(a.X+x)/2,y:Math.max(a.Y,y)-.3*a.H,size:.5*a.H,rot:rand()});
      }
    }
  }
  // ---- the golden moment
  const MOVES=['scream','flip','throw','tumble'];
  function golden(seconds,t,calm){party={at:t,until:t+clamp(Number.isFinite(seconds)?seconds:8,3,20),calm:!!calm,shout:t+.1,n:0};coins=[];}
  function join(people,s,t){
    const left=party.until-t;if(left<1.1)return;
    const free=people.filter(p=>!(p.antic?.magic)&&s.idle(p,true)&&!s.caught?.(p)).sort((a,b)=>a.seat.x-b.seat.x);
    for(let i=0;i<free.length;i++){
      const p=free[i],h=party.calm?p.seat.h:p.seat.h*(people.length<4?1.7:people.length<8?1.4:1.2),order=MOVES.slice();for(let j=3;j>0;j--){const k=Math.floor(rand()*(j+1));[order[j],order[k]]=[order[k],order[j]];}
      api.begin(p,{kind:'magic',magic:true,gold:true,element:'gold',party,pad:true,calm:party.calm,cheap:i>=12,seed:rand(),way:i%2?1:-1,h,x:clamp(p.seat.x,LEFT,RIGHT),y:floor(p,h),beat:between(10,13),step:1.12,moves:[order[0],'hug',order[1],order[2],'hug',order[3]],dur:left,mugs:['laugh'],host:api.anchor,shy:api.onFace},t);
    }
    for(let i=0;i+1<free.length;i+=2){
      const p=free[i],q=free[i+1];if(Math.abs(p.seat.x-q.seat.x)>150)continue;const meet={x:clamp((p.seat.x+q.seat.x)/2,LEFT+20,RIGHT-20),y:Math.max(p.antic.y,q.antic.y)};
      Object.assign(p.antic,{mate:q,side:-1,meet});Object.assign(q.antic,{mate:p,side:1,meet});
    }
  }
  function celebrate(people,s,t){
    if(!party)return;if(t>=party.until){party=null;return;}
    join(people,s,t);if(party.calm)return;
    const gold=people.filter(p=>p.antic?.gold&&p.antic.X!=null&&!p.antic.quit);if(!gold.length)return;
    if(t>=party.shout){party.shout=t+1.25;api.say(gold[Math.floor(rand()*gold.length)],WORDS.gold,t,0,true,true);}
    for(const p of gold){
      const a=p.antic,u=t-a.at,go=a.moves[Math.floor(u/a.step)%a.moves.length];
      if((go==='throw'?t-(a.coin??-9)>.16:go!=='hug'&&t-(a.coin??-9)>.62)&&coins.length<90){a.coin=t;coins.push({at:t,x:a.X+between(-.2,.2)*a.H,y:a.Y-1.0*a.H,vx:between(-80,80),vy:between(-215,-120),w:between(8,14),s:rand()});}
    }
  }
  function tick(t,dt,s){now=t;coins=coins.filter(q=>t-q.at<1.5);holes=holes.filter(q=>t-q.at<2.3);celebrate(s.people,s,t);spread(s.people,t,s);}
  function behind(c,t){
    if(!art)return;for(const q of holes){const u=t-q.at,k=ease(u/.3)*(1-ease((u-1.95)/.3));pic(c,art.hole,q.x,q.y,q.size*k*1.5,q.size*k*.98,0,.95*k);if(k>.1)pic(c,art.hole,q.x,q.y,q.size*k*.9,q.size*k*.9,-u*5,.8*k);}
  }
  function final(c,t){
    if(!art)return;for(const q of coins){const u=t-q.at,x=q.x+q.vx*u,y=q.y+q.vy*u+250*u*u,w=q.w*Math.max(.16,Math.abs(Math.cos(u*9+q.s*6)));if(y<640&&!api.onFace(x,y,q.w*.6))pic(c,art.coin,x,y,w,q.w,.3*Math.sin(u*5+q.s*9),ease((1.5-u)/.3));}
  }
  return {strike,start,golden,tick,behind,final,party:()=>party,clear(){party=null;coins=[];holes=[];},count:()=>api.people().filter(spell).length};
}
root.RVMochiMagic=Object.freeze({ELEMENTS,WORDS,LAST,FULL,prepare,create,pose,rig,under,body,after,ready:()=>!!art});
if(typeof module==='object'&&module.exports)module.exports=root.RVMochiMagic;
})(globalThis);
