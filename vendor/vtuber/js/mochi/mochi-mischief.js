/* Mochi mischief: what the crowd does when nobody asked. Biting the host's
 * neck, climbing, little fights, tomatoes, faces at the chat, dancing.
 *
 * Rules kept here:
 *  - An act lives in p.antic, never in p.action. A hand, a bite, a tap reply or
 *    a room cue always wins and the act is dropped on that same frame.
 *  - Host acts hang beside the neck and shoulders. They need a live face.
 *  - Beside a card or the grade only low acts run, all of them under the card.
 *  - One guest's mistake sends that guest home and nobody else.
 *  - At most three impacts in any one second, whoever asks for them.
 *  - Nobody is created, renamed or counted. No song is ever judged in words.
 * Units are the crowd's own 360 x 640 picture.
 */
(function(root){
'use strict';
const tau=Math.PI*2,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,k)=>a+(b-a)*k;
const ease=v=>{v=clamp(v);return v*v*(3-2*v);},bell=v=>4*clamp(v)*(1-clamp(v)),hit=u=>Math.exp(-u*u);
const back=v=>{v=clamp(v);const c=1.9;return 1+(c+1)*(v-1)**3+c*(v-1)**2;};
const HOST=new Set(['bite','climb','tackle']);
const LOW=new Set(['mug','fight','duo','solo']);        // may go on beside a card or the grade
const ASKED=new Set(['splat','catch','pop','spit']);    // started by something else, so no mood lists them
const ROOF=404;                                         // every card ends above this line
// The last mistake an act made. The desk reads it, the crowd plays on.
const trouble={text:'',at:-99,n:0};
function fault(p,e,t){
  if(p)p.antic=p.vibe=null;trouble.text=String(e?.message||e||'unknown').slice(0,160);trouble.at=t;
  if(trouble.n++<3)root.console?.warn?.('Mochi act skipped:',trouble.text);
}
const WORDS=Object.freeze({bite:['nom nom','mine!','tasty!','CHOMP'],fight:['oh yeah?','bonk!','come here!','ow!'],throw:['catch!','incoming!','heads up!'],
  climb:['top spot!','nice view','hehehe'],tackle:['DOGPILE!','CHARGE!','PILE ON!'],mug:['hehehe','psst, chat','gotcha!'],
  duo:['up top!','woo!'],solo:['watch this!'],catch:['for me?','got it!'],pop:['SURPRISE!'],spit:['BLEH!','I LIVE!','ta-da!']});
// These could be heard as a verdict, so they are never said while a song plays.
const UNSAID=new Set(['BLEH!','ow!','oh yeah?','so pretty!','marry me!','RUDE!']);
// ------------------------------------------------------------------ poses
// Every pose is a plain function of the act's own clock, so a cut, a slow
// frame or a grab halfway through always sees the same drawing.
const seatOf=r=>r.s;
function hop(r,to,v,arc,h){
  const s=seatOf(r);
  r.x=mix(s.x,to.x,ease(v));r.y=mix(s.y,to.y,ease(v))-arc*bell(v);r.h=mix(s.h,h??s.h,ease(v));
}
function spring(u,at,k=.2){return k*hit((u-at)/.05)-.55*k*hit((u-at-.12)/.06);}
// A quick turn on the spot. It goes from one side to the other, so nobody shows a bare back.
const VIEWS=[0,6,7,7,6,0],turned=f=>VIEWS[Math.min(5,Math.floor(clamp(f)*6))];
const POSE={
  // A face pulled right at the chat. While a song plays it is the guest's own
  // feeling about it, acted out with the whole body and never put in words.
  mug(r,a,u,beat){
    const s=seatOf(r),end=a.dur-u,k=back((u-.09)/.30)*ease(end/.26);
    r.x=mix(s.x,a.x,k);r.y=mix(s.y,a.y,k)-15*bell((u-.10)/.30)-9*bell(1-end/.26);r.h=mix(s.h,a.h,k);
    r.squash=spring(u,.06,.22)+spring(u,.42,.17)+spring(-end,-.04,.14);
    if(k<.3)return;
    const n=u-.45;
    if(a.peek&&n<a.dur*.34){
      // Peekaboo: both paws over the eyes, then the face.
      const on=ease((n+.12)/.10)*ease((a.dur*.34-n)/.08);r.hide=on;face(r,'wow');r.turn=.06*Math.sin(n*11);r.squash+=.10*on;return;
    }
    const m=a.peek?'silly':a.mugs[Math.min(a.mugs.length-1,Math.floor(clamp(u/a.dur)*a.mugs.length))];
    face(r,m);
    if(a.feel){
      const b=beat>=0?beat:u*2,sway=Math.sin(b*Math.PI*.5),down=Math.abs(Math.sin(b*Math.PI));
      if(a.feel==='love'){r.y-=.19*r.h*down*k;r.squash+=.13*(1-down)*k;r.turn=.15*sway*k;r.pump=k;}
      else if(a.feel==='like'){r.y-=.07*r.h*down*k;r.squash+=.10*(1-down)*k;r.turn=.10*sway*k;r.clapping=k;}
      else if(a.feel==='nope'){r.cover=k;r.turn=.13*Math.sin(b*Math.PI)*k;r.squash+=.05*k;r.x+=.6*Math.sin(n*37)*k;}
      else{r.fold=k;r.turn=.05*sway*k;r.squash+=.06*k;}
      return;
    }
    if(m==='evil'){r.y-=.9*Math.abs(Math.sin(n*15));r.turn=.06*Math.sin(n*5);r.rub=1;}
    else if(m==='mad'){r.x+=1.0*Math.sin(n*41);r.squash+=.03;}
    else if(m==='silly'){r.turn=.19*Math.sin(n*8.2);r.y-=3*Math.abs(Math.sin(n*8.2));r.wave=.5;}
    else if(m==='wow'){r.y-=2.2*hit((n%.9-.1)/.09);r.wave=.75;}
    else if(m==='laugh'){r.y-=2.6*Math.abs(Math.sin(n*13));r.turn=.05*Math.sin(n*13);r.wave=.35;}
    else if(m==='bored')r.turn=.07;
    else if(m==='cool')r.turn=.10*Math.sin(n*4.2);
  },
  // Two guests, one grudge. Hits come in turn, then both go flying.
  fight(r,a,u){
    const b=a.bout,s=seatOf(r),side=a.side,end=a.dur-u,k=ease((u-.05)/.30)*ease(end/.34);
    r.x=mix(s.x,b.x+side*.50*b.h,k);r.y=mix(s.y,b.y,k)-12*bell((u-.05)/.30)-14*bell(1-end/.34);r.h=mix(s.h,b.h,k);
    r.squash=spring(u,.05,.18)+spring(u,.38,.14);
    face(r,'mad');r.turn=-side*.13*k+.02*Math.sin(u*39)*k;r.x+=.7*Math.sin(u*43+side)*k;
    b.hits.forEach((at,j)=>{
      const w=u-at,last=j===b.hits.length-1,mine=!last&&(j%2?1:-1)===side;
      if(mine){const l=bell((w+.15)/.30);r.x-=side*.42*b.h*l;r.turn-=side*.34*l;r.punch=Math.max(r.punch||0,l);r.y-=5*l;r.squash+=.15*hit((w-.03)/.06);}
      else if(w>0&&w<.62){
        const f=ease(w/.045)*Math.exp(-w*4.6);r.x+=side*(last?.86:.34)*b.h*f;r.turn+=side*(last?1.15:.62)*f;r.y-=(last?a.roof||b.low?.16:.55:.20)*b.h*bell(w/.42);
        r.squash+=.26*hit((w-.03)/.05);if(f>.16)face(r,'wow');r.eyes=Math.max(r.eyes||0,.42*f);
      }
    });
    const after=u-b.hits[b.hits.length-1]-.62;
    if(after>0)face(r,a.wins?'evil':'bored');
    r.wave=a.wins&&after>0?.9:0;
  },
  // Wind up, throw, enjoy it.
  throw(r,a,u){
    const s=seatOf(r),end=a.dur-u,k=back((u-.03)/.22)*ease(end/.26),dir=a.dir;
    r.x=mix(s.x,a.x,k);r.y=mix(s.y,a.y,k)-10*bell((u-.03)/.22)-7*bell(1-end/.26);r.h=mix(s.h,a.h,k);
    const wind=ease((u-.24)/.26)*(1-ease((u-a.release+.05)/.05)),snap=ease((u-a.release+.05)/.05)*ease((a.release+.34-u)/.28);
    r.turn=-dir*.30*wind+dir*.42*snap;r.squash=spring(u,.03,.15)+.13*wind-.14*snap;r.wind=wind;r.snap=snap;r.throwing=dir;
    r.x+=dir*.24*r.h*snap;face(r,u<a.release+.5?'evil':'laugh');
    if(u>a.release+.5){r.y-=2.4*Math.abs(Math.sin(u*13));r.wave=.6*ease(end/.26);}
  },
  // Hit in the face by a tomato.
  splat(r,a,u){
    // Big enough to read on a phone: it swells with the hit, reels back, then wipes its own face.
    const s=seatOf(r),end=a.dur-u,k=ease(u/.09)*ease(end/.28),reel=ease(u/.05)*Math.exp(-u*3.1),wipe=ease((u-1.02)/.14)*ease((1.92-u)/.14);
    r.stage=.8;r.h=mix(s.h,a.h,k);r.x=mix(s.x,a.x,k)+a.dir*.30*r.h*reel;r.y=mix(s.y,a.y,k)-9*bell(1-end/.28);
    r.squash=.38*hit((u-.05)/.06)-.14*hit((u-.19)/.07)+spring(-end,-.04,.13);r.turn=a.dir*.60*reel+(u>1.92&&end>.2?.17*Math.sin(u*47)*ease((end-.2)/.2):0);
    r.wipe=wipe;if(wipe>.02){r.turn+=.10*Math.sin(u*21)*wipe;}
    face(r,u<.62?'wow':u<1.92?'bored':'mad');if(u<.62)r.eyes=.6*hit((u-.12)/.2);r.splat=1-ease((u-1.10)/.72);
  },
  // Jump on, clamp the teeth on the side of the neck and shake it like a chew
  // toy. Then let go, grin at the chat beside the fresh mark, and in again.
  bite(r,a,u){
    const at=spot('neck',a),side=a.side,v=(u-.10)/.52,out=(u-(a.dur-.66))/.66,lean=CLAMP*side;
    r.h=at.h;r.hot=true;r.facing=-side;r.jaw=side;
    if(v<1){flight(r,at,v,a);r.squash=spring(u,.07,.24)-.12*bell(v);r.turn=mix(side*-.30*bell(v),lean,ease((v-.6)/.4));face(r,v>.6?'chomp':'evil');r.wave=.9*bell(v);return;}
    if(out>0){
      flight(r,at,1-out,a);r.turn=mix(lean,side*tau,ease(out));face(r,out<.86?'silly':'laugh');r.wave=.8*(1-out);r.squash=spring(out,.97,.2);return;
    }
    // The body swings round the teeth: they stay on the skin.
    const hang=(mx,my,q)=>{const f=feet(mx,my,q,side,r.h,a.jaw);r.turn=q;r.x=f.x;r.y=f.y;};
    const n=u-.62,left=a.dur-.66-u,q=n%2.0,g=left>.2?ease((q-1.30)/.12)*ease((2.0-q)/.14):0;
    r.cling=1;
    if(g>.02){
      hang(at.mx+side*.42*r.h*g,at.my-.03*r.h*g,mix(lean,.05*side,g));face(r,g>.35?'evil':'chomp');r.y-=1.5*Math.abs(Math.sin(n*15))*g;r.wave=.7*g;r.gloat=g;return;
    }
    const shut=hit((q-.05)/.06),shake=ease((q-.18)/.10)*ease((.90-q)/.10),tug=ease((q-.90)/.14)*ease((1.32-q)/.08),w=Math.sin(n*27);
    hang(at.mx+side*.035*r.h*tug,at.my+.01*r.h*w*shake,lean+side*(.15*w*shake+.16*tug));
    r.squash=.17*shut+.05*w*shake-.13*tug;face(r,'chomp');r.latched=1;r.fold=ease(q/.05);r.tug=tug;
  },
  // Runs up the host, plants itself on the shoulder and shows off.
  climb(r,a,u){
    const top=spot('shoulder',a),low=spot('waist',a),s=seatOf(r),side=a.side,t1=.44,t2=t1+a.up,out=(u-(a.dur-.70))/.70;
    r.h=top.h;r.hot=true;
    if(u<t1){const v=(u-.06)/(t1-.06);r.x=mix(s.x,low.x,ease(v));r.y=mix(s.y,low.y,ease(v))-26*bell(v);r.h=mix(s.h,top.h,ease(v));r.squash=spring(u,.05,.2);face(r,'evil');return;}
    if(u<t2){
      // Paw over paw. The body moves in pulls, not on a rail.
      const v=(u-t1)/a.up,n=v*5,p=(Math.floor(n)+ease((n%1)*1.5))/5;
      r.x=mix(low.x,top.x,ease(p))+side*1.6*Math.sin(n*Math.PI);r.y=mix(low.y,top.y,p);r.faceView=Math.floor(n)%3===2?6:7;r.facing=-side;r.turn=side*-.09+.13*Math.sin(n*Math.PI);r.reachUp=n;r.squash=.05*Math.cos(n*tau);r.mug=r.look?.species==='rocker'?'evil':null;r.cling=.7;return;
    }
    if(out>0){flight(r,top,1-out,a);r.turn=side*tau*ease(out);face(r,'silly');r.squash=spring(out,.97,.2);r.wave=.9;return;}
    const n=u-t2;r.x=top.x;r.y=top.y-.20*r.h*bell(n/.24);r.squash=spring(n,.25,.19);r.sit=ease((n-.2)/.12);
    const m=a.mugs[Math.floor(n/.85)%a.mugs.length];face(r,m);r.turn=.07*Math.sin(n*5.4);r.y-=1.3*Math.abs(Math.sin(n*10.8));r.wave=m==='bored'?0:.7*ease((n-.3)/.15);
  },
  // Everybody on the host at once.
  tackle(r,a,u){
    const at=a.ground?ground(a):spot(a.slot,a),s=seatOf(r),v=(u-a.wait)/.50,out=(u-(a.dur-.72))/.72;r.hot=true;r.h=at.h;
    if(v<0){r.h=s.h;r.x+=.9*Math.sin(u*37);r.squash=.16*ease(u/.12);face(r,'evil');return;}
    if(v<1){flight(r,at,v,a);r.y-=16*bell(v);r.turn=(at.x>s.x?1:-1)*.36*bell(v);r.squash=-.15*bell(v);face(r,'mad');r.wave=1;return;}
    if(out>0){flight(r,at,1-out,a);r.turn=(a.side||1)*tau*ease(out)*(r.i%2?1:-1);face(r,'laugh');r.squash=spring(out,.97,.2);r.wave=.8;return;}
    const n=u-a.wait-.5;let jolt=0;for(const w of a.jolts){const d=u-w;if(d>0&&d<.5)jolt+=Math.exp(-d*9)*Math.sin(d*34);}
    r.x=at.x+1.1*Math.sin(u*9+r.i*2);r.y=at.y-2.4*jolt-1.5*Math.abs(Math.sin(u*8.5+r.i));r.squash=spring(n,.03,.25)+.09*jolt;r.turn=(at.lean||0)+.10*Math.sin(u*7.3+r.i*1.7);
    face(r,a.mugs[Math.floor(u/.8+r.i)%a.mugs.length]);r.wave=.55+.4*Math.sin(u*8+r.i);r.cling=.5;
  },
  // Jack-in-the-box. The whole row ducks, then bursts up at the lens.
  pop(r,a,u){
    const s=seatOf(r),w=u-a.wait,v=w/.94;r.hot=w>0;
    if(w<0){r.squash=.42*ease(u/.13);r.y+=1;face(r,'evil');return;}
    const k=ease(w/.17)*ease((1.34-w)/.30);r.h=mix(s.h,a.h,k);r.x=mix(s.x,a.x,k);
    r.y=s.y-a.lift*bell(v)-6*bell((w-.94)/.2);r.squash=-.24*hit((w-.10)/.09)+spring(w,.96,.27);r.turn=a.spin?a.spin*tau*ease(clamp((w-.06)/.80)):.10*Math.sin(w*9);
    face(r,v<.3?'wow':a.mug);r.wave=ease(w/.12);r.eyes=.55*hit((w-.13)/.10);
  },
  // Dives into the host's mouth and bursts back out at the chat.
  spit(r,a,u){
    const s=seatOf(r),f=a.anchor,small=.62*f.unit,my=f.y+.52*small,side=a.side;r.hot=u>.2;
    if(u<.22){r.squash=.40*ease(u/.12);face(r,'evil');return;}
    if(u<.46){const v=(u-.22)/.24;r.x=mix(s.x,f.x,ease(v));r.y=mix(s.y,my,v*v*(3-2*v))-12*bell(v);r.h=mix(s.h,.42*small,ease(v));r.turn=side*-.5*bell(v);r.squash=-.18*bell(v);face(r,'wow');r.wave=1;r.vis=ease((1-v)/.18);return;}
    if(u<.66){r.x=f.x;r.y=my;r.h=.42*small;r.vis=0;return;}
    const n=u-.66,v=n/.60,end=a.dur-u;
    if(v<1){
      // Squeezed out like toothpaste: its head stays at the lip while the body fills the drop below it.
      r.x=mix(f.x,a.x,v*v*(3-2*v));r.y=mix(my,a.y,v*(1.45-.45*v));r.h=clamp(r.y-f.y-.10*f.unit,.42*small,a.h);
      r.turn=side*tau*ease((v-.34)/.66);r.squash=-.16*hit((n-.05)/.06);face(r,v<.4?'wow':'silly');r.wave=ease(v/.2);r.eyes=.5*hit((n-.08)/.1);return;
    }
    const k=ease(end/.28),d=n-.60;r.h=mix(s.h,a.h,k);r.x=mix(s.x,a.x,k);r.y=mix(s.y,a.y,k)-9*bell(1-end/.28)-3*Math.abs(Math.sin(d*11))*k;
    r.squash=spring(d,.04,.28)+spring(-end,-.04,.14);face(r,d<.8?'laugh':'silly');r.turn=.10*Math.sin(d*9)*k;r.wave=.9*k;
  },
  duo(r,a,u){
    const b=a.bout,s=seatOf(r),side=a.side,end=a.dur-u,k=ease((u-.04)/.30)*ease(end/.32),beat=(u-.4)/b.beat,n=Math.max(0,beat),h=Math.abs(Math.sin(n*Math.PI));
    r.x=mix(s.x,b.x+side*.56*b.h,k);r.y=mix(s.y,b.y,k)-13*bell((u-.04)/.30)-12*bell(1-end/.32)-.20*b.h*h*k;r.h=mix(s.h,b.h,k);
    r.squash=(.12*(1-h)-.05*h)*k;const spinning=n%8>=6;
    if(spinning){const f=(n%8-6)/2;r.faceView=turned(f);r.facing=f<.5?side:-side;r.mug=null;}else face(r,(Math.floor(n/2)+(side>0?1:0))%2?'laugh':'cool');
    const clap=hit((n%2-1)/.22)*(spinning?0:1);r.turn=-side*(.10+.13*clap)*k;r.clap=clap*k;r.wave=.3*k;
  },
  solo(r,a,u){
    const s=seatOf(r),end=a.dur-u,k=back((u-.05)/.30)*ease(end/.3),n=Math.max(0,(u-.36)/a.beat),h=Math.abs(Math.sin(n*Math.PI)),turn=Math.floor(n/4)%3,part=(a.roof||a.low)&&turn===2?0:turn;
    r.x=mix(s.x,a.x,k)+(part===0?.24*a.h*Math.sin(n*Math.PI*.5)*k:0);r.y=mix(s.y,a.y,k)-13*bell((u-.05)/.30)-11*bell(1-end/.3);r.h=mix(s.h,a.h,k);
    if(part===1){const f=(n%4)/4,q=(f*2)%1;r.faceView=turned(q);r.facing=q<.5?1:-1;r.y-=.12*a.h*h*k;r.mug=null;r.wave=.8;}
    else if(part===2){const f=(n%4)/4;r.y-=.62*a.h*bell(f*1.35)*k;r.turn=tau*ease(clamp((f-.06)/.62));face(r,'silly');r.squash=spring(f,.76,.24);}
    else{r.y-=.16*a.h*h*k;r.turn=.20*Math.sin(n*Math.PI)*k;r.squash=.10*(1-h)*k;face(r,'cool');r.wave=.5;r.pump=1;}
  },
  // A viewer launched an emoji. The guest jumps for it and reacts.
  catch(r,a,u){
    const s=seatOf(r),end=a.dur-u,k=ease(u/.25)*ease(end/.28),n=u-a.fly;r.h=mix(s.h,a.h,k);r.x=mix(s.x,a.x,k);
    r.y=mix(s.y,a.y,k)-(n<0?14*bell((u-a.fly+.34)/.68):14*bell((u-a.fly+.34)/.68));
    if(n<0){face(r,'wow');r.turn=a.dir*-.12;r.wave=.9*ease(u/.2);r.eyes=.28;return;}
    r.squash=spring(n,.30,.20);r.hold=ease(n/.08)*ease((end-.18)/.14);face(r,a.mug);
    r.turn=.13*Math.sin(n*8.4)*k;r.y-=3.2*Math.abs(Math.sin(n*8.4))*k;r.wave=.3;
    if(a.mug==='evil')r.y-=.8*Math.abs(Math.sin(n*17));
  }
};
function face(r,name){if(name==='laugh'){r.mug=null;r.faceView=5;}else{r.mug=name;r.faceView=0;}}
const CLAMP=.30;        // it hangs from its teeth: head up and out, clear of the host's mouth and eyes
// The painted fangs, counted from the middle of the feet in body heights:
// how far to the side and how high.
const JAW={rabbit:[.335,.529],rocker:[.342,.455]};
// Where the feet go when the fangs are on (mx,my) and the body leans by q.
function feet(mx,my,q,side,h,jaw=JAW.rabbit){
  const x=-side*jaw[0]*h,y=(.51-jaw[1])*h,s=Math.sin(q),c=Math.cos(q);return {x:mx-x*c+y*s,y:my-x*s-y*c+.51*h};
}
// The skin at the side of the host's neck, a little in from its edge. 3D hosts
// send their shoulders: the neck stands between them and the mouth. A camera
// host only has a face, so there it is measured down from the lips.
function nape(f,side){
  const u=f.unit,l=f.shoulders?.l,r=f.shoulders?.r,mid=l&&r&&(l.y+r.y)/2;
  const n=mid>f.y+.5*u?{x:mix(f.x,(l.x+r.x)/2,.65),y:mix(f.y,mid,.55),w:clamp(.126*Math.abs(r.x-l.x),.30*u,.62*u)}:{x:f.x,y:f.y+.90*u,w:.56*u};
  return {x:n.x+side*.55*n.w,y:n.y,w:n.w};
}
// Where a host act may hang, from the live mouth and the real shoulders.
function spot(name,a){
  const f=a.anchor,u=f.unit,side=a.side||1,h=a.h,bone=f.shoulders?.[side<0?'l':'r'];
  if(name==='neck'){
    // The teeth sit in the edge of the neck; the body hangs outward from them.
    const n=nape(f,side);return {...feet(n.x,n.y,CLAMP*side,side,h,a.jaw),h,mx:n.x,my:n.y};
  }
  if(name==='shoulder')return {x:bone?f.x+side*Math.max(Math.abs(bone.x-f.x),.98*u+.42*h):f.x+side*(1.12*u+.46*h),y:bone?bone.y-.03*h:f.y+1.62*u,h};
  if(name==='waist')return {x:f.x+side*(1.12*u+.56*h),y:Math.min(516,f.y+3.1*u+.5*h),h};
  const [x,y,lean]=PILE[name];return {x:f.x+x*(.42*u+.58*h),y:f.y+.98*u+y*h,h,lean};
}
// Side and height in Mochi sizes, counted from just under the chin: two on the
// shoulders, two on the chest, three holding on below them.
const PILE=[[-1.18,.52,.16],[1.18,.52,-.16],[-.40,1.04,.12],[.42,1.08,-.14],[0,1.72,.05],[-.78,1.66,.20],[.80,1.70,-.20]];
const HEAP=[[0,0,0],[-.62,.05,.25],[.62,.05,-.25],[-.32,-.55,-.14],[.32,-.55,.14],[0,-1.05,.1],[-1.12,.08,.35],[1.12,.08,-.35],[.05,-1.5,-.12]];
const ground=a=>{const [x,y,lean]=HEAP[a.slot];return {x:a.gx+x*a.h,y:a.gy+y*a.h,h:a.h,lean};};
// Up from the seat and round the outside of the face, never across it.
function flight(r,to,v,a){
  const s=seatOf(r),f=a.anchor,w=ease(v),side=a.side||(to.x<s.x?-1:1);
  const wide=f&&!a.ground?Math.max(0,1.05*f.unit+.5*r.h-Math.abs(mix(s.x,to.x,.5)-f.x))*.55:0;
  r.x=mix(s.x,to.x,w)+side*wide*bell(v);r.h=mix(s.h,to.h,w);r.y=mix(s.y,to.y,w)-(a.ground?26:13)*bell(v);
}
// ------------------------------------------------------------------ at the seat
const PHRASE={love:['cool','laugh',null,'cool','silly','laugh'],like:[null,'cool',null,'laugh'],meh:['bored','bored',null,'bored'],nope:['bored','mad','bored','bored']};
function vibe(r,p,t,beat){
  const q=p.vibe;if(!q)return;
  const who=q.who;
  if(q.state){
    const n=Math.max(0,beat)+Math.floor(who.seed*16),bar=Math.floor(n/8),m=PHRASE[q.state][(bar+Math.floor(who.seed*97))%PHRASE[q.state].length],k=q.still?0:q.level;
    // Every eight bars of their own steps the whole room moves as one: arms up and sway, then a wave from left to right, then all jump and clap.
    const part=Math.floor(Math.max(0,beat)/4)%8,share={love:1,like:.92,meh:.62,nope:.42}[q.state]*k;
    if(part>=5&&share>.02){
      r.together=part;const b=Math.max(0,beat),d=Math.abs(Math.sin(b*Math.PI)),lean=Math.sin(b*Math.PI*.5);
      if(q.state==='love'||q.state==='like')face(r,part===7?'laugh':'cool');else if(m)face(r,m);
      if(part===5){r.x+=.30*r.h*lean*share;r.turn+=.22*lean*share;r.jump+=12*d*share;r.squash+=.10*(1-d)*share;r.arms=share;}
      else if(part===6){const w=((b%2)/2-r.s.x/360*.75+1)%1,up=bell(w/.42)*(w<.42?1:0);r.jump+=46*up*share;r.squash+=(.14*hit((w-.47)/.05)-.07*up)*share;r.wave=Math.max(r.wave,up*share);r.turn+=.06*lean*share;}
      else{r.jump+=34*d*share;r.squash+=.17*(1-d)*share;r.clapping=share;r.turn+=.05*lean*share;}
      return;
    }
    if(m)face(r,m);else r.faceView=0;
    const swing=Math.sin(n*Math.PI),down=Math.abs(Math.sin(n*Math.PI)),h=r.h;
    if(q.state==='love'||q.state==='like'){
      const g=k*(q.state==='love'?1:.8);r.groove=g;
      if(who.step===0){r.jump+=38*down*g;r.squash+=.18*(1-down)*g;r.turn+=.07*swing*g;r.pump=g;}
      else if(who.step===1){r.squash+=.25*(1-down)*g;r.turn+=.12*swing*g;r.bang=g*(1-down);r.jump+=16*down*g;}
      else if(who.step===2){
        r.jump+=28*down*g;r.squash+=.14*(1-down)*g;r.turn+=.12*Math.sin(n*Math.PI*.5)*g;const f=(n%8-4)/4;
        if(f>0&&g>.4){r.faceView=turned(f);r.facing=f<.5?1:-1;r.mug=null;}
      }else if(who.step===3){r.x+=.34*h*Math.sin(n*Math.PI*.5)*g;r.turn+=.22*Math.cos(n*Math.PI*.5)*g;r.jump+=20*down*g;r.squash+=.12*(1-down)*g;}
      else if(who.step===4){
        r.jump+=26*down*g;r.squash+=.13*(1-down)*g;const f=(n%8-5)/2.4;
        if(f>0&&f<1&&g>.4){r.jump+=72*bell(f);r.turn+=tau*ease(f);r.squash-=.08*bell(f);}
      }else{r.turn+=.27*Math.sin(n*Math.PI*.5)*g;r.x+=.20*h*Math.sin(n*Math.PI*.5)*g;r.arms=g;r.jump+=15*down*g;r.squash+=.12*(1-down)*g;}
    }else if(q.state==='nope'){
      // Paws over the ears and a slow shake of the head.
      const on=k*(bar%2?1:.35);r.cover=on;r.turn+=.16*Math.sin(n*Math.PI*.5)*on;r.jump+=6*down*k;r.squash+=.09*(1-down)*k;r.weight=.5;
    }else{r.weight=.45;r.turn+=.10*Math.sin(n*Math.PI*.5)*k;r.jump+=11*down*k;r.squash+=.12*(1-down)*k;r.fold=k;}
    return;
  }
  // Between songs every face keeps living on its own slow clock.
  const c=t/(5.3+4.6*who.seed)+who.seed*13,n=Math.floor(c),f=(c-n)*(5.3+4.6*who.seed),pick=root.RVMochiMood?.hash?.(n,Math.floor(who.seed*1e6))??0;
  if(pick<q.idle&&f<1.9){
    const m=who.spice>.55?['evil','silly','evil','mad']:['silly','laugh','cool','wow'];
    face(r,m[Math.floor(pick/q.idle*3.99)]);if(!q.still){r.squash+=spring(f,.03,.10);r.turn+=.05*Math.sin(f*7);}
  }else if(r.p.front!==true&&q.idle>.2)r.faceView=pick<.5?0:6;
}
function pose(r,p,t,beat){
  try{act(r,p,t,beat);}catch(e){fault(p,e,t);}
}
function act(r,p,t,beat){
  const a=p.antic;r.own=1;
  if(!a){vibe(r,p,t,beat);return;}
  const s=r.s,u=(t-a.at)*(a.pace||1),o=a.from,far=o?1-ease((t-o.at)/o.for):0;
  // Started from the middle of another act: glide on from that spot, also while it waits for its turn.
  const glide=()=>{if(far>0){r.x=mix(r.x,o.x,far);r.y=mix(r.y,o.y,far);r.h=mix(r.h,o.h,far);r.stage=.6;}};
  if(u<0){vibe(r,p,t,beat);glide();return;}
  if(a.still){face(r,a.mugs?.[0]||a.mug||'evil');r.antic=a;return;}
  r.stage=.6;r.weight=.75;r.tilt=0;r.lit=mix(r.lit,1.12,ease(u/.2));r.antic=a;r.act=u;
  if(a.kind==='catch'){r.stage=.85;}
  if(a.magic)root.RVMochiMagic.pose(r,a,u,beat,t);else POSE[a.kind](r,a,u,beat);
  glide();
  if(a.kind==='catch')r.star=clamp((r.h/r.seat.h-1.15)/.3);   // the sender's name, large and in front
  if(a.quit){
    // Called home early. Blend the picture, never cut it.
    const k=1-ease((t-a.quit)/.30);r.x=mix(s.x,r.x,k);r.y=mix(s.y,r.y,k);r.h=mix(s.h,r.h,k);
    for(const n of ['turn','squash','wave','cling','punch','wind','snap','hold','eyes','hide','wipe','pump','clapping','cover','fold','splat'])if(r[n])r[n]*=k;
  }
  if(a.roof){const over=a.roof+1.04*r.h-r.y;if(over>0)r.y+=over;}
}
// Paws, ears and feet on the doll's own skeleton.
function rig(g,r){
  const paw=(j,x,y,a,k)=>{const p=g.arms[j];p.x=mix(p.x,x,k);p.y=mix(p.y,y,k);p.a=mix(p.a,a,k);};
  const u=r.act||0;
  if(r.magic)root.RVMochiMagic?.rig(g,r);
  if(r.punch){const s=-r.antic.side,j=s>0?1:0;paw(j,s*47,-49,s*1.2,r.punch);g.arms[j].z=1+.35*r.punch;}
  if(r.wind||r.snap){
    const s=r.throwing,j=s>0?1:0;if(r.wind)paw(j,-s*16,-92,-s*.8,r.wind);if(r.snap)paw(j,s*46,-56,s*1.3,r.snap);
    paw(1-j,-s*28,-44,-s*.5,Math.max(r.wind||0,r.snap||0));
  }
  if(r.hide)for(const j of [0,1])paw(j,(j?1:-1)*13.5,-71,(j?-1:1)*.55,r.hide);
  if(r.wipe)for(const j of [0,1]){const w=Math.sin(u*21+j*.5);paw(j,(j?1:-1)*15+9*w,-62+7*Math.cos(u*21+j),(j?-1:1)*.7+.4*w,r.wipe);}
  if(r.clapping){const w=Math.pow(Math.abs(Math.cos((r.beat||0)*Math.PI*.5)),3);for(const j of [0,1])paw(j,(j?1:-1)*(23-17*w),-47-7*w,(j?-1:1)*(.3+.6*w),.95*r.clapping);}
  if(r.rub)for(const j of [0,1])paw(j,(j?1:-1)*(7+2.4*Math.sin(u*21+j*Math.PI)),-37+2.2*Math.cos(u*21),(j?-1:1)*.7,.95);
  if(r.latched){
    // Both paws hold on to the host, the legs kick, the near ear folds out of the way.
    const f=r.facing,near=f<0?0:1;
    paw(near,f*35,-25,f*.9,1);paw(1-near,f*17,-21,f*.8,1);
    for(const j of [0,1]){const b=g.feet[j];b.x+=-f*5+3*Math.sin(u*17+j*3);b.y-=5+7*Math.abs(Math.sin(u*13+j*1.6))+4*(r.tug||0);b.a+=-f*.5*Math.sin(u*13+j*1.6);}
    g.ears[near]+=f*.55;g.ears[1-near]-=f*(.35+.25*Math.sin(u*27));
  }
  else if(r.cling&&r.reachUp==null)for(const j of [0,1]){const f=g.feet[j];f.x+=(j?1:-1)*3.5;f.y-=2+2.6*Math.sin(u*14+j*2.6);}
  if(r.reachUp!=null)for(const j of [0,1]){const w=.5+.5*Math.sin(r.reachUp*Math.PI+j*Math.PI),s=j?1:-1;paw(j,s*17,-58-34*w,s*.2,1);const f=g.feet[j];f.y-=12*(1-w);f.x+=s*3;}
  if(r.sit)for(const j of [0,1]){const s=j?1:-1,f=g.feet[j];f.x+=s*4*r.sit;f.y+=(3+2.5*Math.sin(u*8+j*2))*r.sit;f.a+=s*.34*r.sit;}
  if(r.cover)for(const j of [0,1]){const s=j?1:-1;paw(j,s*29,-86,-s*.75,r.cover);g.ears[j]-=s*-.55*r.cover;}
  if(r.fold)for(const j of [0,1])paw(j,(j?-1:1)*5,-33-(j?3:0),(j?-1:1)*.9,.85*r.fold);
  if(r.pump){const w=r.antic?.5+.5*Math.sin(u*12):.5+.5*Math.sin((r.beat||0)*Math.PI);paw(0,-31,-60-26*w,.5,.85*r.pump);paw(1,31,-86+26*w,-.5,.85*r.pump);}
  if(r.arms){const w=Math.sin((r.beat||0)*Math.PI*.5);for(const j of [0,1])paw(j,(j?1:-1)*24+11*w,-88,(j?-1:1)*.4+.3*w,.9*r.arms);}
  if(r.bang)for(const j of [0,1])g.ears[j]+=(j?-1:1)*.62*r.bang;
  if(r.clap){const s=-r.antic.side,j=s>0?1:0;paw(j,s*41,-76,s*.9,r.clap);}
  if(r.hold!=null){for(const j of [0,1])paw(j,(j?1:-1)*20,-96,(j?-1:1)*.3,r.hold);}
  if(r.antic?.kind==='catch'&&r.hold==null)for(const j of [0,1])paw(j,(j?1:-1)*25,-94+4*Math.sin(u*17+j),(j?-1:1)*.4,ease(u/.2));
}
// ------------------------------------------------------------------ pictures
const glyphs=new Map();
function glyph(text){
  let art=glyphs.get(text);
  if(!art){
    // The viewer's own emoji, given weight: soft shadow below, light on top.
    art=document.createElement('canvas');art.width=art.height=128;const g=art.getContext('2d');
    g.textAlign='center';g.textBaseline='middle';g.font='84px "Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.shadowColor='#1a0410c0';g.shadowBlur=11;g.shadowOffsetY=6;g.fillText(text,64,66);g.shadowColor='transparent';
    g.globalCompositeOperation='source-atop';const l=g.createRadialGradient(44,32,2,60,60,66);l.addColorStop(0,'#ffffffa0');l.addColorStop(.4,'#ffffff18');l.addColorStop(1,'#2a001238');
    g.fillStyle=l;g.fillRect(0,0,128,128);if(glyphs.size>40)glyphs.delete(glyphs.keys().next().value);glyphs.set(text,art);
  }
  return art;
}
const treat=h=>clamp(.88*h,46,88);   // how large a viewer's emoji is
function emojiAt(c,text,x,y,size,angle,alpha=1){
  c.save();c.globalAlpha*=alpha;c.translate(x,y);c.rotate(angle);c.drawImage(glyph(text),-size/2,-size/2,size,size);c.restore();
}
function shout(c,x,y,text,k,alpha){
  // Black enamel with an engraved gold edge, sized for a phone.
  c.save();c.globalAlpha*=alpha;c.translate(x,y);c.scale(k,k);c.rotate(-.05);c.font='800 11.5px "Chakra Petch","Segoe UI",sans-serif';
  const w=c.measureText(text).width+17,h=19;c.beginPath();c.roundRect(-w/2,-h/2,w,h,7);
  const f=c.createLinearGradient(0,-h/2,0,h/2);f.addColorStop(0,'#3a1724');f.addColorStop(.48,'#1b0a13');f.addColorStop(1,'#0c0509');c.fillStyle=f;
  c.shadowColor='#000000a0';c.shadowBlur=9;c.shadowOffsetY=4;c.fill();c.shadowColor='transparent';
  const e=c.createLinearGradient(-w/2,-h/2,w/2,h/2);for(const [p,q] of [[0,'#8d551c'],[.3,'#ffe7a2'],[.52,'#c98a34'],[.78,'#fff3c9'],[1,'#7a4413']])e.addColorStop(p,q);
  c.strokeStyle=e;c.lineWidth=1.5;c.stroke();c.fillStyle='#fff4e2';c.textAlign='center';c.textBaseline='middle';c.fillText(text,0,.8);c.restore();
}
// ------------------------------------------------------------------ emoji
const CODES={sticker:'💖',smile:'😊',happy:'😄',angry:'😡',cry:'😭',laughcry:'😂',laugh:'😆',wow:'😮',loveface:'😍',cool:'😎',evil:'😈',rose:'🌹',heart:'❤️',yummy:'😋',shock:'😱',scream:'😱',rage:'😡',devil:'😈',greedy:'🤑',wicked:'😈',proud:'😌',drool:'🤤',nap:'😴',flushed:'😳',kiss:'😘',funnyface:'😜'};
const PICT=/(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic}\uFE0F?)*)/u;
function pick(text){
  if(typeof text!=='string'||text.length>300)return '';
  const m=PICT.exec(text);if(m)return m[0].slice(0,16);
  const code=/\[([a-z]{2,12})\]/i.exec(text)?.[1]?.toLowerCase();return code&&Object.hasOwn(CODES,code)?CODES[code]:'';
}
const MUGS=[[/[😂🤣😆😹😄😁😃😀]/u,'laugh'],[/[😈👿💀☠👹🔪🧛]/u,'evil'],[/[😡😠🤬👎]/u,'mad'],[/[😱😮😲🤯😳👀⚡💥]/u,'wow'],[/[😜🤪😝😛🤡💩👅]/u,'silly'],[/[😴🥱😑😐🙄]/u,'bored'],[/[🔥😎🎸🎵🎶🕺💃🎧]/u,'cool']];
// How a song feels, in faces only.
const REACT={love:[['laugh','cool','laugh'],['cool','laugh'],['laugh','silly']],like:[['cool'],['cool','laugh']],meh:[['bored'],['bored','silly']],nope:[['bored','mad'],['mad','bored']]};
const mugFor=g=>MUGS.find(([re])=>re.test(g))?.[1]||'laugh';
// ------------------------------------------------------------------ who does what, when
function create({rand=Math.random}={}){
  const Mood=root.RVMochiMood;if(!Mood)return null;
  let mood='lively',next=0,count=0,lastKind='',mercy=null,lastTreat=-9,gate='full',music=false,lift=null;
  const cool={},folk=new WeakMap(),rested=new WeakMap(),mail=[];
  let flights=[],stains=[],pows=[],talk=[],shots=[];
  const ear={bass:.5,drive:.5,pace:.5,lift:0,heard:0,quiet:9},anchor={x:0,y:0,unit:0,shoulders:null,eyes:null,seen:-9,ok:false};
  const between=(a,b)=>a+(b-a)*rand(),any=l=>l[Math.min(l.length-1,Math.floor(rand()*l.length))];
  function person(p){
    const rocker=p.look?.species==='rocker',key=(p.uid||p.name||'')+(rocker?'r':'');let q=folk.get(p);
    if(!q||q.key!==key){q={key,who:Mood.person(key,rocker)};folk.set(p,q);}
    return q.who;
  }
  function drop(p){p.antic=null;}
  function home(p,t){const a=p.antic;if(a&&!a.quit)a.quit=t;}
  function clear(p){if(!p)magic?.clear();if(p){drop(p);p.vibe=null;}flights=p?flights.filter(f=>f.to!==p&&f.by!==p):[];if(!p){stains=[];pows=[];talk=[];mail.length=0;mercy=null;}}
  function setMood(v,t){
    v=Mood.clean(v);if(v===mood)return;mood=v;next=Math.min(next,t+between(...Mood.MOODS[v].first));
    return true;
  }
  function begin(p,a,t){
    const old=p.antic;p.antic={at:t,pace:1,...a};if(gate!=='full')p.antic.roof=ROOF;rested.set(p,t);
    // Never cut a picture: start from wherever this guest is drawn right now.
    if(lift&&lift.p===p)p.antic.from={x:lift.x,y:lift.y,h:lift.h,for:.46,at:t0};
    else if(old?.X!=null&&old.seen>t0-.12)p.antic.from={x:old.X,y:old.Y,h:old.H,for:t>t0+.5?.5:.26,at:t0};
    return p.antic;
  }
  function note(kind){count++;lastKind=kind;}
  function say(p,kind,t,wait=0,always=false){
    if(talk.length<2&&(always||rand()<.55))talk.push({p,text:any(WORDS[kind].filter(w=>!music||!UNSAID.has(w))),at:t+wait,for:1.15});
  }
  // The one place an impact can start. Three in any one second is the limit for
  // the pads, the mood and the viewers together. Without one, bodies still
  // squash and land on time.
  function burst(x){
    shots=shots.filter(q=>q.at>t0-3&&(q.at<=t0||pows.includes(q)));
    const times=shots.map(q=>q.at).concat(x.at).sort((a,b)=>a-b);
    for(let i=0;i+3<times.length;i++)if(times[i+3]-times[i]<1.07)return false;
    shots.push(x);pows.push(x);return true;
  }
  // A guest thrown about by something other than an act lands just as heavily.
  function thump(p,at,x,y,size){return burst({kind:'land',at,for:.5,p,act:null,x,y,size,rot:rand()});}
  // Room in the front for a bigger drawing: clear of the host's face, the
  // right-hand buttons, the gift bar and any card that is up.
  function front(p,h,s,wide=1){
    const seat=p.seat;h=Math.min(h,!s.door&&s.people.length>12?Math.max(1.75*seat.h,70):158);let y=Math.min(560,seat.y+.40*(h-seat.h)),x=clamp(seat.x,h*.55+8,322-h*.45);
    if(gate!=='full')h=Math.min(h,(y-ROOF)/1.24);
    for(const q of s.people){const a=q.action?.big&&q.action.kind==='enter'?q.action.big:q.antic;if(q!==p&&a?.x!=null&&a.h>q.seat.h*1.3&&!a.quit&&Math.abs(a.x-x)<.36*(a.h+h*wide))return null;}
    // `low`: the host's face is right above, so no flips and no flying.
    let low=false;
    if(anchor.ok&&Math.abs(x-anchor.x)<.9*anchor.unit+.45*h*wide){const top=anchor.y+.95*anchor.unit;h=Math.min(h,(y-top)/1.05);low=y-top<1.75*h;}
    return h>seat.h*1.12?{x,y,h,low}:null;
  }
  // Where a new viewer bursts in: about twice its seat, clear of the face and of anybody else who is big. null: no room now.
  // Two fixed landing places, left (-1) and right (1), low in front of everybody.
  function door(p,side,s,t){
    t0=t;gate=s.gate;if(gate!=='full'||s.still)return null;look(s,t,0);
    const h=s.people.length>12?clamp(1.7*p.seat.h,52,66):Math.max(2.05*p.seat.h,84),x=side<0?80:264;
    // An act that stands in the way goes home. Only another viewer's own moment, or a spell, may stay.
    for(const q of s.people){const a=q.antic;if(q!==p&&a?.x!=null&&!a.quit&&!a.magic&&a.kind!=='catch'&&(a.h>1.3*q.seat.h||Math.abs(a.x-x)<.36*(a.h+h)+6)){home(q,t);if(a.bout&&a.mate)home(a.mate,t);}}
    const f=front({...p,seat:{...p.seat,x,y:560}},h,{...s,people:s.people.filter(q=>q!==p&&!q.action?.wave),door:true});
    return f&&f.h>1.45*p.seat.h&&Math.abs(f.x-x)<14?{...f,side}:null;
  }
  // In front on its own side, or beside whoever is big already.
  function aside(p,h,s){
    for(const x of [...(s.door?[172]:[]),p.seat.x,p.seat.x-70,p.seat.x+70,75,255,165]){const f=front({...p,seat:{...p.seat,x:clamp(x,40,300)}},h,{...s,people:s.people.filter(q=>q!==p)});if(f)return f;}
    return null;
  }
  // Everybody whose moment this is: just come in, or catching their own emoji.
  const hello=(s,t)=>s.people.map(p=>p.action?.kind==='enter'&&p.action.big&&t<p.action.wave.end+.5?p.action.big:p.antic?.kind==='catch'&&!p.antic.quit?p.antic:null).filter(Boolean);
  // No room to come forward: a little bigger on its own seat, as long as that stays under the host's lips.
  function inPlace(p,k){
    const q=p.seat;let h=q.h*k;if(anchor.ok&&Math.abs(q.x-anchor.x)<.95*anchor.unit+.45*h)h=clamp((q.y-anchor.y-.55*anchor.unit)/1.1,q.h,h);
    return {x:q.x,y:q.y,h};
  }
  const boxed=(x,y,r,s)=>(s.keep||[]).some(b=>b&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h);
  // The host from the brows to just under the lips. No splat and no impact goes there.
  function onFace(x,y,r){
    if(!anchor.ok)return false;const u=anchor.unit,e=anchor.eyes,near=(cx,w,top,low)=>Math.hypot(Math.max(0,Math.abs(x-cx)-w),Math.max(0,top-y,y-low))<r;
    return near(anchor.x,.95*u,anchor.y-1.5*u,anchor.y+.5*u)||!!e&&near(e.x,e.w,e.y-.45*e.s,e.y+.40*e.s);
  }
  // The same for a word: from the brows to under the lips, and a 3D host has big eyes.
  function overFace(x,y,half){
    if(!anchor.ok)return false;const u=anchor.unit,e=anchor.eyes,top=e?Math.min(e.y-.45*e.s,anchor.y-1.35*u):anchor.y-1.35*u,wide=(e?Math.max(e.w,1.1*u):1.1*u)+half;
    return Math.abs(x-(e?.5*(e.x+anchor.x):anchor.x))<wide&&y+11>top&&y-11<anchor.y+.45*u;
  }
  // Spells and the golden moment (mochi-magic.js). Its acts are kept, dropped and drawn like all the others.
  const magic=root.RVMochiMagic?.create?.({begin,burst,onFace,rand,anchor:()=>anchor,people:()=>cast,
    say(p,words,t,wait=0,always=false,alone=false){if(alone&&talk.some(w=>t+wait<w.at+w.for+.05&&w.at<t+wait+1.2))return;if(talk.length<4&&(always||rand()<.55))talk.push({p,text:any(words.filter(w=>!music||!UNSAID.has(w))),at:t+wait,for:1.15});}})||null;
  // Returns how many react.
  function strike(list,q,s,t){
    if(!magic)return 0;t0=t;cast=s.people;gate=s.gate;music=!!s.music.playing;look(s,t,0);return magic.strike(list,{...q,calm:!!s.still},t);
  }
  function golden(seconds,s,t){
    if(!magic)return false;t0=t;cast=s.people;gate=s.gate;music=!!s.music.playing;look(s,t,0);
    flights=[];mercy=null;magic.golden(seconds,t,!!s.still);return true;
  }
  function hostSize(k=1){return clamp(1.22*k*anchor.unit,34,76);}
  function hostRoom(slot,side,h,s){
    if(!anchor.ok||t0-anchor.seen>.12)return false;
    const at=spot(slot,{anchor,side,h});
    return at.x>h*.44&&at.x<360-h*.44&&at.y<530&&at.y-h>16&&!boxed(at.x,at.y-h*.5,h*.45,s);
  }
  let t0=0,cast=[];
  const free=(s)=>s.people.filter(p=>!p.antic&&s.idle(p));
  const ready=(p,s)=>s.people.includes(p)&&s.idle(p)&&(!p.antic||p.antic.kind==='mug'&&!p.antic.quit);
  const rank=(list,evil)=>list.map(p=>[p,rand()*1.1+(evil?person(p).spice:person(p).goof)*.5+Math.min(1,(t0-(rested.get(p)??-60))/40)]).sort((a,b)=>b[1]-a[1]).map(q=>q[0]);
  function pair(s,evil){
    const list=rank(free(s),evil);
    for(const a of list.slice(0,5)){
      let best=null,near=120;for(const b of list)if(b!==a){const d=Math.hypot(a.seat.x-b.seat.x,(a.seat.y-b.seat.y)*1.3);if(d<near){near=d;best=b;}}
      if(best)return a.seat.x<best.seat.x?[a,best]:[best,a];
    }
    return null;
  }
  // Where a tomato may hit the lens: a third of the picture wide, never on the
  // host's eyes or mouth, never on a card.
  function glass(p,s){
    const size=between(142,164),r=size*.52;      // the wet edge, a little past the pulp
    for(let i=0;i<30;i++){
      const x=between(r+2,354-r),y=between(296,512);
      if(!onFace(x,y,r+8)&&!boxed(x,y,r,s)&&Math.abs(x-p.seat.x)>20)return {lens:true,x,y,size};
    }
    return null;
  }
  function chest(s){
    if(!anchor.ok)return null;
    const side=rand()<.5?-1:1,dx=side*between(.85,1.35),dy=between(2.1,2.6),x=anchor.x+dx*anchor.unit,y=anchor.y+dy*anchor.unit;
    return y<476&&Math.abs(x-180)<165&&!boxed(x,y,.7*anchor.unit,s)&&!onFace(x,y,.8*anchor.unit)?{host:true,dx,dy,size:1.6}:null;
  }
  const START={
    mug(s,t,M){
      const p=rank(free(s),rand()<.5)[0];if(!p)return false;
      const f=front(p,p.seat.h*(gate==='small'?1.5:music?1.55+.2*rand():(2.6+.6*rand())*M.size),s);if(!f)return false;
      const who=person(p),nice=mood==='calm',feel=music&&p.vibe?.state||'',peek=!feel&&!nice&&rand()<.2;
      const set=feel?REACT[feel]:nice?[['laugh'],['cool'],['wow','laugh']]:who.spice>.55?[['evil'],['mad','evil'],['silly','evil'],['evil','laugh']]:[['silly'],['wow','silly'],['silly','laugh'],['bored','silly'],['cool','silly']];
      begin(p,{kind:'mug',...f,mugs:any(set),feel,peek,dur:(feel?between(2.7,3.7):between(1.9,2.8))/M.tempo,still:s.still},t);
      if(!feel)say(p,'mug',t,.55);return true;
    },
    fight(s,t,M){
      const two=pair(s,true);if(!two)return false;
      const [l,r]=two,h=Math.max(l.seat.h,r.seat.h)*2.25*M.size,seat={h:Math.max(l.seat.h,r.seat.h),x:(l.seat.x+r.seat.x)/2,y:Math.max(l.seat.y,r.seat.y)};
      const f=front({seat},h,s,2);if(!f)return false;
      f.x=clamp(f.x,f.h*1.0+6,316-f.h*.95);const n=mood==='wild'?5:3,hits=Array.from({length:n},(_,i)=>.80+i*.46);
      const bout={...f,hits,at:t,l,r},wins=rand()<.5?-1:1,dur=hits[n-1]+1.5,pace=1;
      for(const [p,side] of [[l,-1],[r,1]])begin(p,{kind:'fight',bout,side,wins:side===wins,dur,pace,mugs:['mad'],still:s.still,mate:side<0?r:l},t);
      // Fur flies from the belly that takes the punch, well under both faces.
      if(!s.still)hits.forEach((at,j)=>{const last=j===n-1,side=j%2?-1:1,p=side<0?l:r;
        burst({kind:'hit',at:t+at,for:.52,p,act:p.antic,x:f.x+(last?0:side*.16*f.h),y:f.y-.33*f.h,size:(last?.66:.5)*f.h,dir:last?0:side,rot:rand()});});
      say(any(two),'fight',t,.4);return true;
    },
    // `aim` asks for a target first; `by` and `at` name who throws and who gets it.
    throw(s,t,M,aim,by,at){
      if(!by&&hello(s,t).length)return false;                        // a newcomer or a viewer's emoji has the front
      const list=rank(free(s),true).filter(q=>q!==by),p=by||list.shift();if(!p)return false;
      const f=front(p,p.seat.h*2.1*M.size,s)||inPlace(p,1.15);
      const roll=rand();let to=null;
      for(const want of new Set([aim||(roll<.42?'lens':roll<.62?'host':'mate'),'mate','lens','host'])){
        if(want==='mate'){const mate=at||list.find(q=>Math.abs(q.seat.x-p.seat.x)>34)||by&&list[0];if(mate)to={mate};}
        else to=want==='lens'?glass(p,s):s.host?chest(s):null;
        if(to)break;
      }
      if(!to)return false;
      const tx=to.lens?to.x:to.host?anchor.x+to.dx*anchor.unit:to.mate.seat.x,dir=tx<f.x?-1:1,release=.62;
      begin(p,{kind:'throw',...f,dir,release,dur:1.75,mugs:['evil'],asked:!!by,still:s.still},t);
      if(!s.still)flights.push({kind:'tomato',by:p,act:p.antic,to:to.mate||null,aim:to,at:t+release,for:to.lens?.40:.48,x:f.x+dir*.40*f.h,y:f.y-.62*f.h,size:.46*f.h,dir});
      say(p,'throw',t,.1);return true;},
    bite(s,t,M){
      if(!s.host)return false;const h=clamp(Math.max(1.62*anchor.unit,4.4*nape(anchor,1).w*(anchor.shoulders?1:0)),52,104),sides=(rand()<.5?[-1,1]:[1,-1]).filter(q=>!taken(s,q)&&hostRoom('neck',q,h,s));if(!sides.length)return false;
      const side=sides[0],p=rank(free(s),true).slice(0,6).sort((a,b)=>side*(b.seat.x-a.seat.x))[0];if(!p)return false;
      const dur=between(3.9,5.2)+(mood==='wild'?1.0:0),jaw=JAW[p.look?.species==='rocker'?'rocker':'rabbit'],e=anchor.eyes,hat=p.look?.head&&p.look.head!=='none';
      // A hat adds a head of its own. On a host with big, low eyes it stops just below them.
      const size=e&&hat?clamp((nape(anchor,side).y-e.y-.34*e.s)/(1.20-jaw[1]),.74*h,h):h;
      begin(p,{kind:'bite',side,h:size,anchor,dur,jaw,mugs:['evil'],still:s.still},t);
      if(!s.still)stains.push({bite:true,p,act:p.antic,side,at:t+.66,for:dur+2});
      say(p,'bite',t,.95,rand()<.6);return true;
    },
    climb(s,t,M){
      if(!s.host)return false;const h=hostSize(),sides=(rand()<.5?[-1,1]:[1,-1]).filter(q=>!taken(s,q)&&hostRoom('shoulder',q,h,s)&&hostRoom('waist',q,h,{keep:null}));if(!sides.length)return false;
      const side=sides[0],p=rank(free(s),false).slice(0,6).sort((a,b)=>side*(b.seat.x-a.seat.x))[0];if(!p)return false;const who=person(p);
      begin(p,{kind:'climb',side,h,anchor,up:.95/M.tempo,dur:between(4.2,5.8),mugs:who.spice>.55?['evil','silly','mad','evil']:['silly','laugh','wow','cool'],still:s.still},t);
      say(p,'climb',t,1.7);return true;
    },
    tackle(s,t){
      const list=rank(free(s),true);if(list.length<3)return false;return pile(list,s,t,mood==='wild'?6:5);
    },
    duo(s,t,M){
      const two=pair(s,false);if(!two)return false;const [l,r]=two,h=Math.max(l.seat.h,r.seat.h)*(music?1.6:2.05*M.size);
      const f=front({seat:{h:Math.max(l.seat.h,r.seat.h),x:(l.seat.x+r.seat.x)/2,y:Math.max(l.seat.y,r.seat.y)}},h,s,2);if(!f)return false;f.x=clamp(f.x,f.h+6,316-f.h);
      const beat=music?60/clamp((s.music.freq||2)*60,76,150):.5,bout={...f,beat},dur=.75+beat*12;
      for(const [p,side] of [[l,-1],[r,1]])begin(p,{kind:'duo',bout,side,dur,mugs:['cool'],still:s.still,mate:side<0?r:l},t);say(l,'duo',t,.6);return true;
    },
    solo(s,t,M){
      const p=rank(free(s),false)[0];if(!p)return false;const f=front(p,p.seat.h*(music?1.6:2.35*M.size),s);if(!f)return false;   // one dancer never hides the others
      f.x=clamp(f.x,f.h*.85,322-f.h*.85);const beat=music?60/clamp((s.music.freq||2)*60,76,150):.5;
      begin(p,{kind:'solo',...f,beat,dur:.75+beat*12,mugs:['cool'],still:s.still},t);say(p,'solo',t,.1);return true;
    }
  };
  START.spit=(s,t,M,by,late=0)=>{
    if(!anchor.ok||s.still||s.hostNow===false||t0-anchor.seen>.12)return false;
    const p=by||rank(free(s),true).sort((a,b)=>Math.abs(a.seat.x-anchor.x)-Math.abs(b.seat.x-anchor.x))[0];if(!p)return false;
    const H=Math.min(p.seat.h*2.2*(M?.size||1),150),top=anchor.y+.95*anchor.unit,y=Math.min(556,p.seat.y+.4*(H-p.seat.h)),h=Math.max(p.seat.h,Math.min(H,(y-top)/1.05));
    const a=begin(p,{kind:'spit',anchor,x:clamp(p.seat.x,h*.55+8,322-h*.45),y,h,side:p.seat.x<anchor.x?-1:1,dur:2.75,mugs:['silly']},t+late);
    // The thump is where it lands in front, never on the host's mouth.
    burst({kind:'land',at:a.at+1.28,for:.5,p,act:a,x:a.x,y:a.y-.10*h,size:.62*h,rot:rand()});
    say(p,'spit',t,late+1.35,true);return true;
  };
  const taken=(s,side)=>s.taken?.(side)||s.people.some(p=>p.antic&&HOST.has(p.antic.kind)&&(p.antic.side===side||p.antic.kind==='tackle'));
  function pile(list,s,t,most=6,pad=false){
    const cast=list.slice(0,most),h=hostSize(.95);let slots=anchor.ok&&s.hostNow!==false?PILE.map((_,i)=>i).filter(i=>(i>1||!s.taken?.(PILE[i][0]<0?-1:1))&&hostRoom(i,PILE[i][0]<0?-1:1,h,s)):[];
    const onHost=slots.length>=Math.min(3,cast.length);let g=null;
    if(!onHost){
      const victim=cast[0],big=victim.seat.h*1.28;g={gx:clamp(victim.seat.x,big*1.7,318-big*1.5),gy:Math.min(550,victim.seat.y+4),h:big};
      if(anchor.ok&&Math.abs(g.gx-anchor.x)<anchor.unit+1.5*big){
        // No room for a heap under a low face: it goes up beside it, where it can stay big.
        const room=(g.gy-anchor.y-.95*anchor.unit)/2.4,out=.55*anchor.unit+1.75*big+6;
        const aside=room<victim.seat.h?[-1,1].map(q=>clamp(anchor.x+q*out,big*1.7,318-big*1.5)).filter(x=>Math.abs(x-anchor.x)>.45*anchor.unit+1.62*big).sort((a,b)=>Math.abs(a-g.gx)-Math.abs(b-g.gx))[0]:null;
        if(aside!=null)g.gx=aside;else g.h=Math.min(big,Math.max(victim.seat.h*.8,room));
      }
      slots=HEAP.map((_,i)=>i);
    }
    // One or two take the shoulders on their own side.
    else if(cast.length<3)slots.sort((a,b)=>Math.abs(anchor.x+PILE[a][0]*60-cast[0].seat.x)+90*(a>1)-Math.abs(anchor.x+PILE[b][0]*60-cast[0].seat.x)-90*(b>1));
    const crew=cast.slice(0,slots.length),jolts=crew.map((_,i)=>.30+.13*i+.5);
    // Whoever sits on that side takes that side, so nobody crosses the face.
    const order=crew.slice().sort((a,b)=>a.seat.x-b.seat.x),seats=slots.slice(0,crew.length).sort((a,b)=>(onHost?PILE:HEAP)[a][0]-(onHost?PILE:HEAP)[b][0]);
    order.forEach((p,i)=>{const slot=seats[i],x=(onHost?PILE:HEAP)[slot][0],n=crew.indexOf(p);
      begin(p,{kind:'tackle',slot,side:x<0?-1:x>0?1:0,anchor:onHost?anchor:null,ground:!onHost,h,...(g||{}),wait:.30+.13*n,jolts,dur:4.5+.10*n,pad,mugs:['laugh','mad','evil','silly'],still:s.still},t);});
    if(!s.still)for(const i of new Set([0,crew.length>>1,crew.length-1]))
      burst({kind:'land',at:t+jolts[i],for:.5,p:crew[i],act:crew[i].antic,x:0,y:0,size:.62*(onHost?h:g.h),low:true,rot:rand()});
    say(order[0],'tackle',t,.05,true);return true;
  }
  // The desk's own two pads. '' when it started, otherwise a plain reason.
  // `from` is a guest just called back from the host's shoulder, and where it was.
  function room(kind,s,t,from=null){
    t0=t;gate=s.gate;music=!!s.music.playing;look(s,t,0);
    const list=s.people.filter(p=>s.idle(p,true)&&s.idle(p));if(!list.length)return 'The Mochis are busy. Try again in a moment.';
    flights=[];pows=[];mercy=null;lift=from;
    if(kind==='pile'){pile(rank(list,true),s,t,Math.min(7,list.length),true);note('tackle');}
    else{
      const row=list.slice(0,14).sort((a,b)=>a.seat.x-b.seat.x);
      // Once the row has landed, one of them comes out of the host's mouth.
      const star=row.length>1&&row.slice().sort((a,b)=>b.seat.y-a.seat.y||Math.abs(a.seat.x-anchor.x)-Math.abs(b.seat.x-anchor.x))[0];
      if(star&&START.spit(s,t,null,star,1.15))row.splice(row.indexOf(star),1);
      const big=row.length<4?2.35:1.85,ups=[];
      row.forEach((p,i)=>{
        const wait=.30+.055*((i*5)%row.length);let H=p.seat.h*big,lift=H*1.35;const x=clamp(p.seat.x+(p.seat.x-180)*.10,H*.5,322-H*.4);
        // Under the host's face the jump takes the room there is: first a little smaller, then lower.
        if(anchor.ok&&Math.abs(x-anchor.x)<1.05*anchor.unit+.45*H){const room=p.seat.y-anchor.y-.55*anchor.unit;H=clamp((room-.6*p.seat.h)/1.1,p.seat.h,H);lift=clamp(room-1.1*H,.12*p.seat.h,lift);}
        begin(p,{kind:'pop',x,h:H,lift,wait,dur:wait+1.45,mug:any(['silly','laugh','evil','silly']),spin:i%3===1?(i%2?1:-1):0,mugs:['wow'],still:s.still},t);ups.push([wait,p]);
      });
      ups.sort((a,b)=>a[0]-b[0]);
      if(!s.still)for(const i of new Set([0,ups.length>>1,ups.length-1]))if(ups[i]){const [w,p]=ups[i];
        burst({kind:'jump',at:t+w+.03,for:.46,p,act:p.antic,fixed:true,x:p.seat.x,y:p.seat.y-.08*p.seat.h,size:.95*p.seat.h,rot:rand()});}
      if(row.length)say(row[Math.floor(row.length/2)],'pop',t,.45,true);note('pop');
    }
    lift=null;next=Math.max(next,t+3);return '';
  }
  // ---- one viewer's emoji. It waits through a card and goes to that viewer's own guest.
  function emoji(text,uid,s,t){
    const g=pick(text);if(!g||s.gate==='off')return false;
    if(mail.length>=6||mail.some(m=>m.uid===uid))return false;
    mail.push({g,uid,left:14});return true;
  }
  function post(s,t,dt){
    for(let i=mail.length;i--;)if((mail[i].left-=dt)<=0)mail.splice(i,1);
    if(!mail.length||t-lastTreat<.75||s.people.filter(p=>p.antic?.kind==='catch').length>=(s.people.length>12?2:3))return;
    for(const m of mail){
      const own=m.uid?s.people.find(p=>p.uid===m.uid):null;
      // The emoji may be what lets its sender in. Give their own Mochi time to arrive before anyone else catches it.
      if(m.uid&&!own&&m.left>11.4)continue;
      // Its sender has just burst in: it catches the emoji right there, still big.
      const in0=own?.action?.kind==='enter'&&own.action.big&&t-own.action.at>.5&&t<own.action.wave.end&&s.gate==='full'?own.action.big:null;
      const p=own?(in0||ready(own,s)?own:null):rank(free(s),false)[0];
      if(!p)continue;
      // No room beside the others yet: it waits a moment, so two big ones never stand in each other.
      const spot=in0||(m.g==='🍅'?null:aside(p,Math.max(p.seat.h*2.0,84),s));if(!spot&&m.g!=='🍅'&&m.left>8)continue;
      mail.splice(mail.indexOf(m),1);lastTreat=t;
      if(m.g==='🍅'&&!s.still&&START.throw(s,t,Mood.MOODS[mood],mood==='calm'?'mate':undefined,p)){note('throw');return;}
      if(in0)p.action=null;
      const f=spot||aside(p,Math.max(p.seat.h*2.0,84),s)||inPlace(p,1.15),fly=.62,mug=mugFor(m.g),from=f.x>150?-1:1;
      begin(p,{kind:'catch',glyph:m.g,...f,fly,dir:from,mug,mugs:[mug],dur:fly+2.1,still:s.still},t);if(in0)p.antic.from={x:in0.x,y:in0.y,h:in0.h,for:.4,at:t};
      if(!s.still)flights.push({kind:'emoji',glyph:m.g,by:p,to:p,at:t,for:fly,x:f.x+from*92,y:f.y-1.1*f.h,ex:f.x,ey:f.y-f.h-.4*treat(f.h),size:treat(f.h),dir:from});
      if(own)say(p,'catch',t,.75);note('catch');return;
    }
  }
  function listen(s,t,dt){
    const m=s.music;
    if(!m.playing){ear.quiet+=dt;if(ear.quiet>1.4){ear.heard=0;}}
    else{
      if(!ear.heard){ear.bass=m.bass;ear.drive=m.level;}
      ear.quiet=0;ear.heard+=dt;const k=1-Math.exp(-dt/3.4);ear.bass=mix(ear.bass,m.bass,k);ear.drive=mix(ear.drive,m.level,k);ear.pace=mix(ear.pace,clamp(((m.bpm||(m.freq||2)*60)-66)/94),k);
    }
    ear.lift=mix(ear.lift,m.drop?.55:0,1-Math.exp(-dt/(m.drop?.12:1.6)));
    // A loud or fast room is catching: most of them dance along, and only a few stay grumpy.
    const hall={...ear,lift:ear.lift+.32*clamp((.5*(ear.bass+ear.drive)-.45)/.4)+.14*clamp((ear.pace-.45)/.4)};
    for(const p of s.people){
      const who=person(p),q=p.vibe||(p.vibe={who,state:'',level:0});q.who=who;q.idle=Mood.MOODS[mood].idle;q.still=!!s.still;
      if(ear.heard>2.2){const f=Mood.feeling(who,hall);q.state=Mood.settle(f,q.state);}
      else if(!ear.heard)q.state='';
      q.level=mix(q.level,m.playing&&q.state?1:0,1-Math.exp(-dt/.45));
    }
  }
  function look(s,t,dt){
    const f=s.face;
    if(f&&f.unit>0){
      const jump=!anchor.ok||Math.hypot(f.x-anchor.x,f.y-anchor.y)>74||t-anchor.seen>.6,k=jump?1:1-Math.exp(-dt/.075);
      anchor.x=mix(anchor.x,f.x,k);anchor.y=mix(anchor.y,f.y,k);anchor.unit=mix(anchor.unit,f.unit,k);
      const w=f.shoulders,o=jump?null:anchor.shoulders,near=q=>({x:mix(o?.[q].x??w[q].x,w[q].x,k),y:mix(o?.[q].y??w[q].y,w[q].y,k)});
      anchor.shoulders=w&&w.l&&w.r?{l:near('l'),r:near('r')}:null;
      const e=f.eyes,b=jump?null:anchor.eyes;anchor.eyes=e&&f.eyeScale>0&&Number.isFinite(e.x+e.y)?{x:mix(b?.x??e.x,e.x,k),y:mix(b?.y??e.y,e.y,k),s:f.eyeScale,w:Math.max(1.05*f.eyeScale,1.06*(f.eyeWide||0))}:null;
      anchor.seen=t;anchor.ok=true;
    }else if(t-anchor.seen>.75)anchor.ok=false;
  }
  function land(f,s,t){
    if(f.kind==='emoji')return;
    const a=f.aim;
    if(a.lens){if(!onFace(a.x,a.y,.50*a.size))stains.push({lens:true,x:a.x,y:a.y,size:a.size,at:t,for:mood==='wild'?3.0:3.8,rot:between(-.3,.3),seed:rand()});}
    else if(a.host)stains.push({host:true,dx:a.dx,dy:a.dy,size:a.size,at:t,for:4.2,rot:between(-.35,.35),seed:rand()});
    else if(f.to&&ready(f.to,s)){
      const q=f.to,g=front(q,q.seat.h*1.95,s)||inPlace(q,1.25);
      begin(q,{kind:'splat',...g,dir:f.dir,dur:2.6,mugs:['mad'],seed:rand(),rot:between(-.4,.4),still:s.still},t);
      if(mood==='wild'&&rand()<.6)mercy={p:q,to:f.by,at:t+2.65};
    }
    if(stains.length>6)stains.shift();
  }
  const roomy=a=>{const h=a.h??a.bout?.h,y=a.y??a.bout?.y;return a.roof||y-1.28*h>=ROOF;};
  // One guest's act on this frame: carry on, go home, or let go at once.
  function keep(p,s,t,M,off){
    const a=p.antic;if(!a)return;
    const u=(t-a.at)*(a.pace||1),mate=a.mate?.antic;
    if(p.action||p.roomCue||p.replyHelp||!s.idle(p,true)){drop(p);if(a.bout&&mate?.bout===a.bout)home(a.mate,t);return;}
    // A hand has settled on it: it stops dead where it is, with whoever it fights, until it is taken or the hand goes.
    if(!a.quit&&a.held!==t&&(a.froze||0)<2.5&&s.caught?.(p))for(const o of a.bout&&mate?.bout===a.bout?[a,mate]:[a]){o.at+=s.dt||0;o.froze=(o.froze||0)+(s.dt||0);o.held=t;}
    if(u>=a.dur||a.quit&&t-a.quit>.30){drop(p);return;}
    if(a.quit)return;
    const lost=a.anchor&&(!anchor.ok||s.host===false&&gate!=='full'||anchor.x<a.h*.2);
    const fits=a.magic||(gate==='full'?a.pad||a.asked||ASKED.has(a.kind)||a.kind==='mug'||!!M.acts[a.kind]:(gate==='card'?LOW.has(a.kind):a.kind==='mug')&&roomy(a));
    if(off&&!(a.magic&&s.spell)||lost||!fits)home(p,t);else if(gate!=='full')a.roof=ROOF;
  }
  // The caught emoji: large over the head, but never up to the host's lips.
  function held(c,a,r,h){
    let size=treat(h),x=r.X+Math.sin(r.turn||0)*1.2*h,y=r.Y-h-.38*size;
    if(anchor.ok&&Math.abs(x-anchor.x)<anchor.unit+.45*size){const lip=anchor.y+.62*anchor.unit;if(y-.45*size<lip){size=clamp((r.Y-.72*h-lip)*1.05,27,size);y=lip+.5*size;}}
    emojiAt(c,a.glyph,x,y,size*(1+.16*hit((r.act-a.fly-.06)/.08)),(r.turn||0)*1.2,r.hold);
  }
  function tick(t,dt,s){
    t0=t;s.dt=dt;cast=s.people;gate=s.gate;music=!!s.music.playing;look(s,t,dt);
    try{listen(s,t,dt);}catch(e){fault(null,e,t);}
    const M=Mood.MOODS[mood],off=gate==='off',full=gate==='full';
    for(const p of s.people)try{keep(p,s,t,M,off);}catch(e){fault(p,e,t);}
    if(magic&&(!off||s.spell))try{magic.tick(t,dt,s);}catch(e){fault(null,e,t);}
    if(off){flights=[];stains=stains.filter(x=>!x.lens);mail.length=0;mercy=null;next=Math.max(next,t+1);return;}
    flights=flights.filter(f=>{
      if(t<f.at&&f.act&&(f.by.antic!==f.act||f.act.quit))return false;
      if(t<f.at+f.for)return true;
      try{land(f,s,t);}catch(e){fault(f.to,e,t);}
      return false;
    });
    stains=stains.filter(x=>{
      if(x.bite&&t<x.at&&x.p.antic!==x.act)return false;
      if(x.lens&&!x.wiped&&(!full||onFace(x.x,x.y,.46*x.size))){x.wiped=true;x.for=Math.min(x.for,t-x.at+.3);}
      return t<x.at+x.for;
    });
    pows=pows.filter(x=>t<x.at+x.for&&(x.p.antic||null)===x.act&&!x.act?.quit);talk=talk.filter(x=>t<x.at+x.for&&x.p.antic);
    if(full){
      try{post(s,t,dt);}catch(e){mail.shift();fault(null,e,t);}
      if(mercy&&t>=mercy.at&&!hello(s,t).length){const m=mercy;mercy=null;if(!s.still&&ready(m.p,s)&&s.people.includes(m.to)&&START.throw(s,t,M,'mate',m.p,m.to))note('throw');}
    }
    // A splat on the glass in front of them is wiped off at once.
    if(stains.length)for(const a of hello(s,t))for(const x of stains)if(x.lens&&!x.wiped&&Math.abs(x.x-a.x)<.5*x.size+.45*a.h&&Math.abs(x.y-(a.y-.6*a.h))<.5*x.size+.8*a.h){x.wiped=true;x.for=Math.min(x.for,Math.max(0,t-x.at)+.3);}
    if(t<next||s.door)return;                       // somebody is coming in: the front is theirs
    const running=new Set();for(const p of s.people)if(p.antic)running.add(p.antic.bout||(p.antic.kind==='tackle'?'pile':p.antic));
    const most=full?M.most:gate==='card'?Math.min(M.most,mood==='wild'?3:2):1;
    if(running.size>=most||running.has('pile')){next=t+.25;return;}
    let pot=Object.entries(M.acts).filter(([k])=>(full||(gate==='card'?LOW.has(k):k==='mug'))&&t-(cool[k]??-99)>=M.cool[k]&&(!s.still||k==='mug'))
      .map(([k,w])=>[k,w*(music?k==='duo'||k==='solo'?2.6:k==='mug'?1.7:k==='fight'||k==='tackle'?.9:1:1)*(k===lastKind?.35:1)]);
    while(pot.length){
      let roll=rand()*pot.reduce((n,q)=>n+q[1],0),i=0;while(i<pot.length-1&&(roll-=pot[i][1])>0)i++;
      const k=pot[i][0];let ok=false;try{ok=START[k](s,t,M);}catch(e){fault(null,e,t);}
      if(ok){cool[k]=t;note(k);break;}
      cool[k]=t-M.cool[k]+Math.min(1.5,M.cool[k]);pot.splice(i,1);
    }
    next=t+between(...M.gap);
  }
  // ---------------------------------------------------------------- drawing
  const art=()=>root.RVMochiImpact;
  // Marks on the host go under the crowd.
  function behind(c,t){
    magic?.behind(c,t);
    if(!anchor.ok||!art())return;
    for(const x of stains){
      const u=t-x.at,k=ease((x.for-u)/.6);if(u<0)continue;
      if(x.bite){const n=nape(anchor,x.side);art().mark(c,n.x,n.y,n.w,x.side,.96*k*ease(u/.10),u);}
      else if(x.host)art().splat(c,x.seed,anchor.x+x.dx*anchor.unit,anchor.y+x.dy*anchor.unit,x.size*anchor.unit,u,x.rot,k);
    }
  }
  // Things a guest holds or wears, straight after that guest is drawn.
  function after(c,r,t){
    const a=r.antic;if(r.magic){root.RVMochiMagic?.after(c,r,t);return;}
    if(!a||a.still||!Number.isFinite(r.X+r.Y))return;const h=r.h;
    if(a.kind==='throw'&&r.act<a.release){
      const w=r.wind||0,k=ease((r.act-.16)/.14);if(k>0)art()?.tomato(c,r.X-r.throwing*.10*h*w+r.throwing*.36*h*(1-w),r.Y-h*mix(.62,1.02,w),.46*h*k,r.act*2);
    }else if(r.splat>0){
      // It slides down the face, so the furious eyes come out above it.
      const slip=ease((r.act-.25)/.8);c.save();c.translate(r.X,r.Y-.51*h);c.rotate(r.turn||0);
      art()?.splat(c,a.seed,0,(-.15+.17*slip)*h,.80*h,r.act,a.rot,r.splat,true);c.restore();
    }else if(a.kind==='catch'&&r.hold>0)held(c,a,r,h);
    r.p.antic&&(a.X=r.X,a.Y=r.Y,a.H=h,a.seen=t);
  }
  function final(c,t){
    magic?.final(c,t);
    for(const x of pows){
      const u=t-x.at;if(u<0)continue;const a=x.p.antic||null;let px=x.x,py=x.y;
      if(a!==x.act||a?.quit)continue;
      if(x.low){if(a?.X==null)continue;px=a.X;py=a.Y-.10*a.H;}
      if(onFace(px,py,.5*x.size))continue;
      // Looked up by name on purpose, so a missing picture never stops an act.
      root.RVMochiImpact?.draw(c,x,px,py,x.size,u,x.p.look);
    }
    for(const f of flights){
      const v=(t-f.at)/f.for;if(v<0)continue;
      if(f.kind==='emoji'){emojiAt(c,f.glyph,mix(f.x,f.ex,v),mix(f.y,f.ey,v)-58*bell(v),f.size*mix(1.3,1,v),f.dir*(1-v)*2.6,ease(v/.12));continue;}
      const a=f.aim,m=f.to?.antic,to=a.lens?a:a.host?{x:anchor.x+a.dx*anchor.unit,y:anchor.y+a.dy*anchor.unit}:{x:m?.X??f.to.seat.x,y:(m?.Y??f.to.seat.y)-.62*f.to.seat.h};
      const arc=a.lens?34:46,size=w=>mix(f.size,a.lens?104:a.host?.5*anchor.unit:f.size*.9,w*w);
      for(let i=2;i>0;i--){const w=v-i*.06;if(w>0)art()?.tomato(c,mix(f.x,to.x,w),mix(f.y,to.y,w)-arc*bell(w),size(w),f.dir*w*9,.16*(3-i));}
      art()?.tomato(c,mix(f.x,to.x,v),mix(f.y,to.y,v)-arc*bell(v),size(v),f.dir*v*9);
    }
    for(const x of stains)if(x.lens){const u=t-x.at;art()?.splat(c,x.seed,x.x,x.y,x.size,u,x.rot,.97*ease((x.for-u)/(x.wiped?.3:.7)));}
    for(const w of talk){
      const u=t-w.at,a=w.p.antic;if(u<0||!a||a.X==null||a.still)continue;
      const k=back(u/.16),dir=a.side||(a.X>180?1:-1),half=8.5+3.4*w.text.length;let x=clamp(a.X+dir*.35*a.H,Math.max(38,half+4),Math.min(318,356-half)),y=a.Y-1.42*a.H-17;
      // Above every head that is up there with the speaker, never on a face or a card.
      if(HOST.has(a.kind)||a.kind==='pop'||a.kind==='spit')for(const p of cast){const b=p.antic;if(b?.X!=null&&b.seen>t-.1&&Math.abs(b.X-x)<34+.45*b.H)y=Math.min(y,b.Y-1.36*b.H-13);}
      y-=4*ease(u);
      // No room over its head without touching the host's eyes or lips: then beside its belly, on the far side.
      if(overFace(x,y,half)){x=clamp(a.X+dir*(.42*a.H+half),half+4,352-half);y=a.Y-.30*a.H;}
      if(y<18||gate!=='full'&&y-12<ROOF||overFace(x,y,half))continue;
      shout(c,x,y,w.text,Math.max(.01,k),ease((w.for-u)/.2));
    }
  }
  return {tick,door,setMood,room,strike,golden,magic:()=>!!magic,party:()=>magic?.party()||null,emoji,clear,thump,behind,after,final,mood:()=>mood,anchor:()=>anchor,
    slip:(e,t)=>fault(null,e,t),stop:t=>{next=Math.max(next,t+1.2);},status:()=>({n:count,kind:lastKind,fault:trouble.text,faults:trouble.n})};
}
root.RVMochiMischief=Object.freeze({create,pose,rig,prepareProps:path=>{try{root.RVMochiMagic?.prepare();}catch(_){}return root.RVMochiImpact?.prepare(path);},pick,mugFor,shout,WORDS});
if(typeof module==='object'&&module.exports)module.exports=root.RVMochiMischief;
})(globalThis);
