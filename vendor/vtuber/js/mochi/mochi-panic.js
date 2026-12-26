/* ReactivVibeAI · Mochi F2 · hot potato
 * A temporary performance on the existing 360 x 640 audience canvas.
 * The caller owns permission, the roster, elapsed seconds and cancellation.
 * No timers, listeners, persistent viewer fields or duplicate puppets.
 */
(function (root) {
'use strict';
const TAU = 2*Math.PI, {sin,cos,abs,max,min} = Math;
const clamp = (v,a=0,b=1) => max(a,min(b,v));
const ease = v => (v=clamp(v),v*v*(3-2*v));
const mix = (a,b,f) => a+(b-a)*f;
const frac = v => v-Math.floor(v);
const bump = v => (v=clamp(v),4*v*(1-v));
const bell = (v,w) => Math.exp(-(v*v)/(w*w));
const finite = Number.isFinite;
const number = (v,d) => finite(v) ? v : d;
const up = (t,a,b) => ease((t-a)/(b-a));
const envelope = (t,a,b,c,d) => up(t,a,b)*(1-up(t,c,d));
const START=1.50, LEG=3, RUNS=6;

// One tiny reusable light/smoke atlas. Tongues and floating cinders use
// continuous curves, never a stepped flipbook or full-canvas post effect.
let atlas;
function lights() {
  if (atlas !== undefined) return atlas;
  const sheet = root.document?.createElement?.('canvas') ||
    (typeof root.OffscreenCanvas==='function' && new root.OffscreenCanvas(320,64));
  if (!sheet) return atlas=null;
  sheet.width=320; sheet.height=64;
  const g=sheet.getContext('2d');
  if (!g) return atlas=null;
  const colours=[
    ['#ffb021f5','#ff4b1abd','#ef161b60','#cc001400'],
    ['#fffcd6ff','#ffcd64e3','#ffa42d65','#f83b0100'],
    ['#392033dc','#4e3654b0','#86657574','#dda28a00'],
    ['#fffef5ff','#d4ecfbf0','#a1cce2aa','#76a8e000'],
    ['#0e0711ff','#0d0615db','#0b060d70','#05021100']
  ];
  colours.forEach((swatch,i)=>{
    const a=i*64, d=g.createRadialGradient(a+32,32,0,a+32,32,32);
    swatch.forEach((color,j)=>d.addColorStop([0,.23,.57,1][j],color));
    g.fillStyle=d;g.fillRect(a,0,64,64);
  });
  return atlas=sheet;
}
function glow(c,key,x,y,rx,ry,alpha) {
  if (alpha<.006 || rx<=0 || ry<=0) return;
  const tex=lights();if(!tex)return;
  const a=c.globalAlpha;
  c.globalAlpha=a*clamp(alpha);
  c.drawImage(tex,key*64,0,64,64,x-rx,y-ry,rx*2,ry*2);
  c.globalAlpha=a;
}
function guard(c,box) {
  c.save();
  c.beginPath();
  c.rect(box.left,box.ceil,box.right-box.left,box.bottom-box.ceil);
  c.clip();
  if(box.face){
    const {x,y,w,h}=box.face;
    c.beginPath();c.rect(-1,-1,362,642);
    c.moveTo(x+w,y);c.ellipse(x,y,w,h,0,0,TAU,true);c.clip('evenodd');
  }
}
function bounds(input) {
  const left=clamp(number(input.left,8),0,236);
  const right=clamp(number(input.right,314),left+77,360);
  const bottom=clamp(number(input.bottom,582),345,640);
  const line=clamp(number(input.top,393),286,bottom-29);
  const f=input.face;
  // The projected host is in the 720 px stage, already mirrored.
  const face=finite(f?.x)&&finite(f?.eye) ? {x:f.x*.5,y:f.eye*.5,
    w:max(22,number(f.faceW,147)*.5)+8,h:max(24,number(f.faceH,169)*.53)+7} : null;
  return {left,right,bottom,line,ceil:max(105,line-144),face};
}

// A hollow returning curl and two unequal shoulders give each blade a
// folded edge. Negative local y points up, local x follows the wind.
function blade(c,x,y,w,h,wind,phase,core) {
  const bow=.24*sin(phase)+.075*sin(phase*2.1);
  const tip=bow+.13*cos(phase*.73);
  c.save();c.transform(w,0,-wind,h,x,y);
  for(let i=0;i<4;++i) {
    const color=core ? ['#e51b21','#ff7213','#ffda64','#fffde4'][i] :
      ['#bd072b','#fa2515','#ff9e1f','#fff194'][i];
    if(i===0||i===2){
      const light=c.createLinearGradient(0,-1.11,0,-.06);
      light.addColorStop(0,i?'#ff7828':'#d5162a99');
      light.addColorStop(.36,color);light.addColorStop(1,i?'#fff9a7':'#ff8a16');
      c.fillStyle=light;
    }else c.fillStyle=color;
    c.beginPath();c.moveTo(-.46,.02);
    c.bezierCurveTo(-.94,-.37,-.31+bow,-.43,-.52+.17*bow,-.69);
    c.quadraticCurveTo(-.34,-.63,-.285+bow,-.49);
    c.bezierCurveTo(-.40+bow,-.76,.20+tip,-.78,tip,-1.08);
    c.bezierCurveTo(.55+tip,-.78,-.01+bow,-.50,.37+bow,-.41);
    c.quadraticCurveTo(.54+bow,-.54,.49,-.66);
    c.bezierCurveTo(.91,-.49,.58,-.33,.57,-.19);
    c.quadraticCurveTo(.40,.065,-.46,.02);c.fill();
    c.translate(.006,-.01);c.scale(.746,i===1?.83:.78);
  }
  c.restore();
}
function cinder(c,x,y,len,angle,k) {
  if(k<.02)return;
  c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=clamp(k);
  glow(c,1,0,0,len*1.63,len*1.13,.54);
  c.fillStyle='#ff7914';c.beginPath();c.moveTo(-len,0);c.lineTo(.1,-.91);
  c.lineTo(.59*len,0);c.lineTo(0,.95);c.fill();
  c.fillStyle='#fff2a6';c.fillRect(-.15*len,-.45,.65*len,.92);c.restore();
}
function plume(c,q,t,beat,rich,box) {
  const {x,y,h}=q.r,k=q.heat;
  if(k<.01)return;
  const f=q.phase+6.1*t,d=q.dir,run=q.run;
  const bright=.94+.045*cos(TAU*beat-q.phase)+.035*sin(f*.7);
  const large=q.lead, size=(large?1:.58)*h*(.40+.60*k)*bright;
  const origin=x-d*h*(large?.22:.28),base=y-h*(large?.46:.61)-q.bob*h*.01;
  const room=d>0?origin-box.left:box.right-origin;
  const stream=ease((room/size-.39)/1.04);
  const curl=(run*.52+.193+.054*sin(f))*stream;
  c.save();c.globalAlpha*=k;
  glow(c,0,origin-d*size*.21,base-size*.36,size*1.12,size*1.05,.78);
  if(large){
    const n=rich?7:5;
    for(let j=0;j<n;++j){
      const a=frac(t*1.12+q.phase+j/n),s=size*(.18+.34*a);
      const xx=origin-d*size*(.21+curl*(.94+1.12*a)+.14*sin(j+5*a));
      const yy=base-size*(.39+.84*a+.18*sin(j*.9+3*a));
      const open=up(min(box.right-xx,xx-box.left),0,s);
      glow(c,2,xx,yy,s,s*.92,.81*bump(a)*open);
      glow(c,0,xx+d*s*.4,yy+s*.37,s*.85,s*.57,.42*(1-a)*bump(a)*open);
    }
    // A separate rolling tongue trails each sprinting paw near the ground.
    blade(c,x-d*.24*h,y-.135*h,.27*size,.33*size,-d*size*(.18+run*.67),f*1.22,true);
  }
  blade(c,origin-d*.16*size,base,.49*size,size*(.75+.081*sin(f*.87)),
    -d*size*(curl+.23*stream),f,false);
  blade(c,origin+d*.37*size,base,.51*size,size*(.89+.082*cos(f+.22)),
    -d*size*(curl*.64-.14),f+.86,false);
  blade(c,origin,base,.58*size,size*(1.03+.119*sin(f*1.13)),
    -d*size*curl,f+3.16,true);
  if(large) {
    blade(c,origin-d*.285*size,base-.07*size,.28*size,size*(.59+.115*cos(f*1.47)),
      -d*size*(curl*.62+.11),f+1.49,true);
    glow(c,1,origin-d*size*.37,base-.27*size,size*.48,size*.43,.58);
    // White-hot filament on the pressure side of the trailing fold.
    c.save();c.translate(origin,base);c.scale(-d*size,size);
    c.beginPath();c.moveTo(.13,-.085);
    c.bezierCurveTo(.35,-.36,curl+.08,-.63,curl+.05*sin(f),-.94);
    c.bezierCurveTo(curl+.21,-.58,.38,-.29,.38,-.105);
    c.quadraticCurveTo(.28,-.20,.13,-.085);
    c.fillStyle='#fff5c6df';c.fill();c.restore();
  }
  const count=large ? (rich?13:9) : 3;
  for(let j=0;j<count;++j){
    const z=frac(.38*q.phase+(j+1)*.618),u=frac(t*(1.18+z*.87)+j*.76);
    const xx=origin-d*size*(.13+z*.60+u*(.43+run*1.01));
    const yy=base-size*(.38+.42*z+.94*u-(j%3===0?2.06:.43)*u*u+.06*sin(f+4*j));
    cinder(c,xx,yy,size*(.033+.058*z),d*(.56-u*(j%3===0?1.7:.5)),bump(u)*up(min(box.right-xx,xx-box.left),0,8));
  }
  c.restore();
}
function steam(c,r,q) {
  const age=q.u-2;
  if(age<0||age>.84)return;
  const h=r.h,d=q.dir;
  for(let j=0;j<9;++j){
    const u=clamp((age-.022*j)/.63);
    const a=j*2.4+q.phase;
    const x=r.x+h*(cos(a)*(.23+.39*u)-d*(.21+.26*u));
    const y=r.y-h*(.99+.25*sin(a)+u*(.70+.25*cos(2*a)));
    const radius=h*(.09+.205*u+.062*sin(a));
    glow(c,2,x,y+radius*.34,radius*1.3,radius*1.15,bump(u)*.65);
    glow(c,3,x,y,radius*1.29,radius,bump(u)*.93);
    glow(c,3,x-.28*radius,y-.33*radius,radius*.85,radius*.7,bump(u)*.72);
  }
}
function drop(c,x,y,r,alpha) {
  if(alpha<.02||r<.07)return;
  const a=c.globalAlpha;c.globalAlpha*=clamp(alpha);
  c.fillStyle='#197baa';c.beginPath();c.ellipse(x,y,r*.75,r*1.17,.36,0,TAU);c.fill();
  c.fillStyle='#6fe4ff';c.beginPath();c.ellipse(x,y-r*.18,r*.67,r*.9,.36,0,TAU);c.fill();
  c.fillStyle='#fff';c.beginPath();c.arc(x-r*.2,y-r*.48,r*.31,0,TAU);c.fill();
  c.globalAlpha=a;
}
function rescue(c,q,hose) {
  const victim=q.r,u=q.u-1.815;
  if(u<-.125||u>.96)return;
  const d=q.dir,h=victim.h;
  // The stream starts on the rescuing paw. When a real hand has picked
  // up that guest, the runner pats its own fire out with its spare paw.
  const nozzle=hose?.panic?.nozzle;
  const fromX=nozzle?.x??victim.x+d*h*.36;
  const fromY=nozzle?.y??victim.y-h*.62;
  const reach=envelope(u,-.125,.008,.43,.57);
  const x=fromX-d*h*.095,y=fromY-h*.183;
  const targetX=victim.x-d*h*.29,targetY=victim.y-h*1.16;
  const head=up(u,0,.208),tail=up(u,.338,.54);
  const point=(v,n)=>[mix(x,targetX,v*v*.61+v*.39),mix(y,targetY,v)-h*bump(v)*(.42+n*.014)+
    .67*sin(11*v-q.u*27+n)*v];
  if(nozzle&&head>tail) {
    glow(c,3,x,y,6,6,bump((u+.04)/.58));
    for(let j=0;j<3;++j){
      c.lineWidth=[3.95,2.8,1.06][j];c.strokeStyle=['#165080ce','#4ad4ff','#f8ffff'][j];
      c.beginPath();
      for(let i=0;i<=13;++i){
        const p=point(mix(tail,head,i/13),j);
        if(i)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1]);
      }
      c.stroke();
    }
    for(let j=0;j<5;++j){
      const v=frac(u*3.43+j/5);if(v<head&&v>tail){
        const p=point(v,.5);
        drop(c,p[0]-d*3.2,p[1]-sin(Math.PI*v)*3,1.35,bump(v));
      }
    }
  }
  if(nozzle&&reach>.01){
    c.save();c.translate(fromX,fromY);c.scale(-d*h*reach*.01,h*reach*.01);c.rotate(.435);
    function part(x,y,w,h,r,color) {
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
    }
    part(-4,-16,8,8,2,'#274766');part(-6,-20.4,12,5.8,1.7,'#111d30');
    part(-4.9,-20,9.8,2.6,1,'#a7eafa');
    part(-8.4,-10.7,16.8,23,6.7,'#0d254b');part(-7.3,-9.4,14.6,20.5,6,'#107fbd');
    part(-6,-8.5,10,17,5,'#29d7f8');part(-4.1,-7.1,3.1,8,1.43,'#dcffff');
    part(-8.1,1.6,16.2,4.35,1.15,'#f6d369');part(-5.7,2.15,6.1,1.3,.63,'#fff8cf');
    c.restore();
  }
  for(let j=0;j<11;++j){
    const z=frac(j*.61),p=clamp((u-.14-.019*j)/(.43+.14*z)),side=j%3===1?d:-d;
    const xx=targetX+side*h*(.13+p*(.31+.49*z));
    const yy=targetY+h*(1.78*p*p-p*(1.22+.66*z));
    drop(c,xx,yy,h*(.021+.033*z)*(1-.5*p),ease(bump(p)*2));
  }
}
function pass(c,q,helper,time) {
  if(!helper)return;
  const a=up(q.u,2.27,2.73);
  if(a<=0||a>=1)return;
  // A lone hot coal arcs clear of the rescuer's head. It lands on the
  // far ear just as both faces relax, starting the next leg of the relay.
  for(let j=5;j>=0;--j){
    const v=max(0,a-j*.043),h=q.r.h;
    const x=mix(q.r.x-q.dir*h*.32,helper.x+q.dir*h*.24,v);
    const y=mix(q.r.y-h*1.21,helper.y-helper.h*1.07,v)-h*.65*bump(v);
    const k=(1-j/7)*ease(bump(v)*2.9);
    glow(c,0,x,y,9.5,9.5,k*.95);
    cinder(c,x,y,j?2:4.7,8*time+j*.2,k);
  }
}

// Flat middle speed and a long easing brake. Distance, not frame count,
// controls foot contact. The runner leans back into a short skid.
function lap(u) {
  const t=clamp((u-.125)/1.77),a=.128,b=.23,n=1-(a+b)*.5;
  if(t<a)return t*t/(2*a*n);
  if(t>1-b)return 1-(1-t)**2/(2*b*n);
  return (t-a*.5)/n;
}
function ready(p){return !!p?.seat&&!p.action&&!p.roomCue&&finite(p.seat.x+p.seat.y+p.seat.h);}
function choose(pool,dir,used,last) {
  let pick=null,best=Infinity;
  for(const p of pool) {
    if(p===last&&pool.length>1)continue;
    const cost=abs(p.seat.x-(dir>0?59:268))+.52*abs(p.seat.y-512)+
      (p.look?.prop&&p.look.prop!=='none'?29:0)+1770*(used.get(p)||0);
    if(cost<best){pick=p;best=cost;}
  }
  if(pick)used.set(pick,1+(used.get(pick)||0));
  return pick;
}
function floorAt(box,x,h) {
  const a=box.face;
  if(!a)return box.line;
  const side=clamp((abs(x-a.x)-h*.55)/a.w);
  const avoid=a.y+a.h*Math.sqrt(max(0,1-side*side))+h*1.34;
  return mix(box.line,max(box.line,avoid),1-ease((side-.72)/.28));
}
function runner(r,q,box) {
  const {u,dir:d,leg}=q,first=leg===0,last=leg===RUNS;
  const narrow=box.right-box.left<126;
  const h=narrow?24:clamp((box.right-box.left)/6.4,33,48);
  const inset=h*(narrow?.75:.99),left=box.left+inset,right=box.right-inset;
  const dock=d>0?left:right,end=(d>0?right:left)-d*h*1.17;
  const progress=last?0:lap(u);
  const start=first?-1.33:-2.05,back=last?1.33:2.64;
  const enter=clamp((u-start)/.56),leave=clamp((u-back)/.62);
  const away=ease(enter)*(1-ease(leave));
  const roll=last?0:bell(u-1.807,.162);
  const stamp=last?0:bell(u-1.91,.103);
  const race=last?0:envelope(u,.115,.42,1.52,1.86);
  const x=mix(dock,end,progress)+d*(h*.103*roll-h*.043*bell(u-.15,.083));
  const wave=sin(Math.PI*progress);
  // The short portrait lane doubles back in depth. Both actors meet at
  // the same end of the lane, with room for a one-body-length handoff.
  const depth=narrow?min(74,max(0,box.bottom-box.line-19)):0;
  const baseline=max(floorAt(box,x,h),box.line+depth*(d>0?progress:1-progress))+9.3*wave+(leg%2?2:-1.5);
  const launch=bump(enter),land=bump(leave);
  r.x=mix(r.x,x,away);
  r.h=mix(r.h,h,away);
  // Keep spring arcs below the current face, including a sudden camera cut.
  const ceiling=floorAt(box,r.x,r.h);
  const y=mix(r.y,baseline,away)-11*launch-15*land;
  r.y=max(y,mix(r.y,ceiling-4,away));
  if(r.y>box.bottom-3 && away>.65)return false;
  q.flight=launch+land;
  q.skid=roll;
  q.gasp=last?bell(u+.213,.213):bell(u+.223,.145)+.54*bell(u-.067,.105);
  q.reach=first?0:envelope(u,-1.335,-1.12,-.61,-.38);
  q.pat=last?bell(u-.37,.14):bell(u-2.133,.14);
  q.elated=last?envelope(u,.28,.51,1.35,1.96):envelope(u,2.20,2.41,2.73,3.19);
  q.heat=last?0:envelope(u,-.396,-.083,2.018,2.255);
  q.fidget=last?envelope(u,-.32,-.13,.11,.54):0;
  q.run=race;
  q.away=away;
  q.stride=frac(q.phase+Math.hypot(end-dock,depth)*progress/(.94*h));
  q.bob=race*(.65+5.5*sin(TAU*q.stride)**2)+q.gasp*8.5+q.elated*3.2;
  r.squash+=.13*stamp-.08*q.gasp+.09*q.pat-.062*q.flight+.095*bell(u-start-.54,.083)+.09*bell(u-back-.61,.08);
  r.stage=away>.013?.64+wave*.084:0;
  r.lit=mix(r.lit,1.13,away);
  r.hot=away>.19;
  if(away>.08)r.faceView=q.pat>.68?5:0;
  r.eyes=.46*q.gasp+.16*q.heat;
  return true;
}
function onlooker(r,q,t,n,rich,calm) {
  // Each audience member gets one close call. Interleaved neighbors
  // react on opposite sides of the same wave, retaining their own seats.
  const wave=q.rank%RUNS,dir=wave%2?-1:1;
  const x=clamp((r.x-28)/267),at=START+wave*LEG+.24+1.53*(dir>0?x:1-x);
  const a=t-at,first=t-.15-1.04*x-.24*frac(q.phase);
  const end=t-20.06-.42*frac(q.phase)-.37*(1-x);
  const crowd=envelope(a,-.21,.08,.74,1.28);
  q.gasp=bell(a-.05,.14)+.56*bell(first-.23,.138);
  q.elated=envelope(end,.02,.31,.67,1.11);
  q.run=q.skid=q.reach=q.pat=q.fidget=q.flight=0;
  q.bob=5.5*q.gasp+4.5*q.elated;
  q.away=max(q.gasp,crowd,q.elated);
  q.heat=(rich||q.rank%4<2||n<10)?envelope(a,.024,.28,.52,.83)*.89:0;
  q.dir=dir;
  if(q.away<.013)return false;
  if(calm)return true;
  if(q.away>.45)r.faceView=0;
  r.hot=q.heat>.2;
  return true;
}
function animate(r,rig,t,reduce) {
  const q=r.panic;
  if(!q)return;
  const {away:k,dir:d,gasp,run,skid,pat,elated,reach,flight}=q;
  const v=TAU*(q.stride||0),phase=TAU*q.phase;
  const hurry=sin(13*t+phase);
  if(reduce){
    for(let j=0;j<2;j++)rig.arms[j].y-=k*(j===1?9:4);
    return;
  }
  const lively=q.lead?k:.41*k;
  rig.torsoSide=mix(rig.torsoSide,d*(2.8*run*cos(v)+2*reach-3*skid)+1.38*hurry*elated,lively);
  rig.rise=mix(rig.rise,1.6+q.bob-1.35*pat+1.9*elated*cos(13*t),lively);
  rig.dx=rig.torsoSide*r.h*.01;rig.lift=rig.rise*r.h*.01;
  rig.lean=mix(rig.lean,d*(.21*run-.34*skid-.111*gasp+.123*reach)+
    .067*sin(v-.3)*run+.145*flight*d+.131*q.fidget*hurry+.074*elated*hurry,lively);
  for(let j=0;j<2;++j){
    const side=j?1:-1,paw=rig.arms[j],foot=rig.feet[j],near=side===d;
    const stride=frac(q.stride+(j?.5:0));
    const contact=.36,air=clamp((stride-contact)/(1-contact));
    const lift=sin(Math.PI*air);
    // During support, dx/d(distance) is exactly -1, canceling the
    // runner's travel. The toes lead the return arc of the free foot.
    const strideX=stride<contact?contact*.5-stride:contact*(ease(air)-.5);
    const pump=sin(v-.57)*side*d,help=near?reach:0;
    const shake=sin(t*18.2+phase+j*.85);
    const upPaw=max(gasp,.81*elated,q.heat*(.68+.22*shake)*(1-run));
    foot.x=mix(foot.x,side*(15.2-4.5*run)+d*(94*strideX*run+8.2*skid),lively);
    foot.y=mix(foot.y,-5.65-13.45*lift*run-.75*flight*(4+3.4*side)-q.gasp*7.2-3.6*elated,lively);
    foot.a=mix(foot.a,-d*(.58*lift*run+.36*skid)+side*(.37*flight+.19*gasp),lively);
    const tucked=near&&pat>.05?pat:0;
    const fx=side*(16.8+13*upPaw+7.3*run+10*flight+5.3*skid+10*tucked)+d*(6.2*pump*run);
    const fy=-33-27*upPaw-10*flight-(12+15*pump)*run-20*skid-21*tucked;
    paw.x=mix(paw.x,mix(fx,36*d,help),k);
    paw.y=mix(paw.y,mix(fy,-55-1.7*shake,help),k);
    paw.a=mix(paw.a,-side*(.77*upPaw+.55*flight+.39*skid+.67*help)+.58*pump*run,k);
    paw.z+=.12*k*max(help,gasp,elated);
    rig.ears[j]=mix(rig.ears[j],d*(.68*run-.43*skid+.17*flight)+
      .136*run*sin(2*v-1.16+j*.22)+.075*hurry*k-side*(.18+.27*gasp+.18*pat+.22*elated),k);
  }
}

function create(people,options={}) {
  const pool=Array.isArray(people)?people.filter(ready).slice(0,30):[];
  if(!pool.length)return null;
  const solo=pool.length===1;
  const duration=clamp(number(options.duration,22),18,30);
  let rich=String(options.tier).toLowerCase()==='mythic';
  const members=new Map(),used=new Map(),legs=[],active=[];
  const allowed=new Set();
  let t=0,beat=0,box=bounds({}),reduced=!!options.reduced,offset=0;
  for(let i=0;i<pool.length;++i){
    const p=pool[i];
    members.set(p,{rank:i,phase:frac(.618*(i+1)),stride:0,r:null,slots:[]});
  }
  for(let j=0;j<=RUNS;++j){
    const d=j%2?-1:1;
    const p=choose(pool,d,used,legs[j-1]);
    if(solo&&j%2){legs.push(null);continue;}
    legs.push(p);members.get(p).slots.push(j);
  }
  pool.length=0;used.clear();
  function withdraw(p) {
    const q=members.get(p);
    if(!q)return;
    for(const j of q.slots){legs[j]=null;active[j]=null;}
    q.r=null;
    members.delete(p);
  }
  function frame(elapsed,clock,limits={},available) {
    if(!finite(elapsed)||elapsed<0||elapsed>=duration||!Array.isArray(available))return null;
    const prev=t;
    t=22*elapsed/duration;beat=number(clock,0);box=bounds(limits);
    // A second rank can arrive while the first relay is in flight.
    // Ease below its banner without teleporting or spawning new runners.
    const panel=limits.panel;
    const reserve=panel&&finite(panel.y+panel.h)?(panel.y+panel.h)*.5:0;
    offset=mix(offset,clamp(reserve+72-box.line,0,64),1-Math.exp(-8*clamp(t-prev,0,.1)));
    box.line+=offset;
    box.ceil=max(box.ceil,reserve);
    reduced ||= !!limits.reduced;
    allowed.clear();
    for(const p of available)if(ready(p))allowed.add(p);
    for(const [p,q] of members){
      q.r=null;
      if(!allowed.has(p))withdraw(p);
    }
    allowed.clear();
    return members.size?api:null;
  }
  function prepare(c,states) {
    active.fill(null);
    for(const r of states){
      const q=members.get(r.p);
      if(!q||!ready(r.p)||r.room||r.kind||r.carried||r.seated||r.vis<.82)continue;
      q.lead=false;q.r=r;q.nozzle=null;
      for(const j of q.slots){
        const u=t-START-j*LEG;
        if(u<(j===0?-1.33:-2.05)||u>(j===RUNS?1.95:3.26))continue;
        q.u=u;q.leg=j;q.dir=(solo?j%4:j%2)?-1:1;q.lead=true;
        break;
      }
      if(q.lead&&!reduced){
        const x=r.x,y=r.y,h=r.h;
        if(!runner(r,q,box)){r.x=x;r.y=y;r.h=h;q.r=null;continue;}
        active[q.leg]=q;
      }else if(!onlooker(r,q,t,members.size,rich,reduced)){
        q.r=null;continue;
      }
      r.panic=q;
    }
    if(reduced)return;
    // At a low camera angle the runner can cross the name band. Let
    // nearby labels rise gently over the passing ears, keeping their x
    // positions and never changing the underlying seat, tap or action.
    for(const q of active){
      if(!q||q.away<.12||q.r.y<408)continue;
      const runner=q.r,eye=runner.y-runner.h*(.65+q.bob*.01);
      for(const r of states){
        const a=r.p.tag;
        if(!a||r.kind||r.room||r.carried||r.seated||r.tap>.11)continue;
        const x=clamp(r.seat.x+a.dx,a.w*.5+4,356-a.w*.5);
        const dx=abs(x-runner.x)-a.w*.5-runner.h*.21;
        if(dx>=14)continue;
        const dy=r.seat.top+a.dy-5-eye;
        const shift=15*envelope(dy,-19,-6,8,22)*(1-ease(dx/14))*ease((q.away-.12)/.52);
        if(shift>.04)r.panicTag=min(r.panicTag||0,-shift);
      }
    }
    guard(c,box);
    for(const q of members.values()){
      const r=q.r;if(!r)continue;
      if(q.lead){
        glow(c,4,r.x,r.y-.36,r.h*.76,r.h*.116,.84*q.away);
        if(q.heat>.01)glow(c,0,r.x-q.dir*r.h*.17,r.y-1.2,r.h*.9,r.h*.165,.76*q.heat);
      }
      if(q.heat>.01)plume(c,q,t,beat,rich,box);
      if(q.lead)steam(c,r,q);
    }
    c.restore();
  }
  function pose(r,rig) {
    animate(r,rig,t,reduced);
    const q=r.panic;
    if(!q?.lead||reduced||q.reach<=.005)return;
    const arm=rig.arms[q.dir>0?1:0],co=cos(rig.lean),si=sin(rig.lean);
    const x=rig.torsoSide+arm.x*co-(arm.y+48)*si;
    const y=-48-rig.rise+arm.x*si+(arm.y+48)*co;
    q.nozzle={x:r.x+x*r.h*.01*(1+.6*r.squash),y:r.y+y*r.h*.01*(1-r.squash)};
  }
  function front(c,r) {
    const q=r.panic;
    if(!q?.lead||reduced||q.u<1.48&&q.leg!==RUNS)return;
    guard(c,box);
    const h=r.h,d=q.dir;
    if(q.skid>.12){
      for(let j=0;j<4;++j){
        const a=frac(j*.25+q.u*2.75);
        const x=r.x-d*h*(.17+a*.77),y=r.y-h*(.05+.06*sin(a*3+j));
        glow(c,3,x,y,5+4*a,3+2*a,.64*q.skid*bump(a));
        cinder(c,x,y,2.1+.4*j,.08*d,q.skid*bump(a));
      }
    }
    const next=active[q.leg+1]?.r;
    if(q.leg!==RUNS){
      rescue(c,q,next);pass(c,q,next,t);
    }else if(q.u>-.24&&q.u<.59) {
      // Last helper checks both ears, then a single stray drop lands.
      const a=clamp((q.u+.24)/.48);
      drop(c,r.x-d*h*.18,r.y-h*(1.94-.88*a*a),3.6,ease(4*bump(a)));
      for(let j=0;j<6;++j){
        const k=clamp((q.u-.205-j*.006)/.35);
        drop(c,r.x-d*h*.18+h*.37*cos(j)*k,r.y-h*(1.06+.21*bump(k)+.11*k*sin(j)),1.8,bump(k));
      }
    }
    c.restore();
  }
  function position(p) {
    const q=members.get(p),r=q?.r;
    if(!r||!q.lead||!ready(p)||reduced)return null;
    return {x:r.x,y:r.y,h:r.h,bank:0,weight:r.weight||0,squeeze:0,eyes:r.eyes||0,
      seated:0,roll:0,pocket:0,grip:0,cord:0};
  }
  const api=Object.freeze({frame,prepare,pose,front,position,withdraw,duration,promote(){rich=true;}});
  return api;
}
root.MochiPanic=Object.freeze({create});
if(typeof module==='object'&&module.exports)module.exports=root.MochiPanic;
})(globalThis);

